/* Coco's Oasis Dots — OD.Bot (autoplay for tests / demo / ?bot=1; DESIGN §5.4)
 *
 *   const bot = new OD.Bot(world, { skill: 0.8, seed: 1, drawRate: 0.3 });
 *   bot.step(dt);        // call every frame BEFORE world.update(dt) (same dt)
 *   bot.stats            // { taps, drags, connect, wrong, notYet, already, dragCancel, talks, talkRight, pigeon, bug, poke }
 *   bot.finger           // { x, y, down } virtual finger (debug overlay)
 *
 * Plays ONLY through the input API: a tap = world.pointerDown + world.pointerUp at real logical coordinates; a drawing =
 * pointerDown on the pen dot, pointerMove along a path at ≈ 900 px/s (one move per frame), pointerUp at the end — in seq
 * mode a drawing may chain 1–3 dots; world.talkAnswer for Talk time.
 *   Waits 1.0–2.4 s × (1.3 − 0.5·skill) after an `ask` and between taps (seq mode × 0.6: counting goes quicker), then aims
 *   at world.answer() with p = skill, else a plausible wrong dot (pick: a decoy of the step; seq: another number / letter).
 *   With p = drawRate it draws instead of tapping (never through another live dot when it means to be right).
 *   A glowing hint is always followed. Talk: answers after 1.0–2.4 s, right with p = skill (always when the answer glows).
 *   Surprises: taps the owl (w.pigeon) / the squirrel (w.bug) once with p = 0.6.
 */
(function (OD) {
  'use strict';

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hyp(x, y) { return Math.sqrt(x * x + y * y); }
  function segDist(px, py, ax, ay, bx, by) {
    var dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, u = L ? clamp(((px - ax) * dx + (py - ay) * dy) / L, 0, 1) : 0;
    return hyp(px - ax - u * dx, py - ay - u * dy);
  }

  function Bot(world, opts) {
    opts = opts || {};
    this.world = world;
    this.skill = clamp(opts.skill !== undefined && opts.skill !== null ? +opts.skill : 0.8, 0, 1);
    this.drawRate = clamp(opts.drawRate !== undefined ? +opts.drawRate : 0.3, 0, 1);
    this.speed = opts.speed || 900;
    this.rng = new OD.RNG(opts.seed !== undefined ? opts.seed : 99);
    this.enabled = true;
    this.stats = { taps: 0, drags: 0, connect: 0, wrong: 0, notYet: 0, already: 0, dragCancel: 0, assist: 0, talks: 0, talkRight: 0, pigeon: 0, bug: 0, poke: 0 };
    this.finger = { x: world.layout.W / 2, y: world.layout.H / 2, down: false };
    this._t = -1; this._key = ''; this._talkT = -1; this._surp = {}; this._job = null;
  }
  var P = Bot.prototype;

  P._delay = function () {
    var w = this.world, k = w.cur && w.cur.mode === 'seq' ? 0.6 : 1;
    return this.rng.float(1.0, 2.4) * (1.3 - 0.5 * this.skill) * k;
  };
  P._count = function (res) { if (res === 'pokeCoco') this.stats.poke++; else if (res && this.stats[res] !== undefined) this.stats[res]++; };
  /** A tap through the real input API at (x, y). → the world's answer string */
  P.tapAt = function (x, y) {
    var w = this.world;
    this.finger.x = x; this.finger.y = y;
    var d = w.pointerDown(x, y), r = w.pointerUp(x, y);
    var res = r || (d === 'pigeon' || d === 'bug' ? d : null);
    this.stats.taps++;
    this._count(res);
    return res;
  };
  /** Live dots (active / decoy) other than `except` ids. */
  P._live = function (except) {
    return this.world.dots.filter(function (d) { return (d.state === 'active' || d.state === 'decoy') && except.indexOf(d.id) < 0; });
  };
  /** true when the straight path a → b stays clear of every live dot except `except` ids (no accidental entering). */
  P._clear = function (a, b, except) {
    var w = this.world, R = (w.cfg.dotHitR + 6) * w.layout.canvas.s, live = this._live(except);
    for (var i = 0; i < live.length; i++) { var p = w.dotScreen(live[i].id); if (segDist(p.x, p.y, a.x, a.y, b.x, b.y) < R) return false; }
    return true;
  };
  /** The dot to aim at now: {id, right}. */
  P._choose = function () {
    var w = this.world, r = this.rng, a = w.answer();
    if (!a) return null;
    if (w.hintHand || r.chance(this.skill)) return { id: a.dot, right: true };
    var wrong = this._live([a.dot]);
    if (wrong.length) return { id: r.pick(wrong).id, right: false };
    return { id: a.dot, right: true };
  };

  P._startDrag = function (ids) {
    var w = this.world, pen = w.penScreen();
    if (!pen) return false;
    var pts = [{ x: pen.x, y: pen.y }];
    for (var i = 0; i < ids.length; i++) { var p = w.dotScreen(ids[i]); pts.push({ x: p.x, y: p.y }); }
    var d = w.pointerDown(pen.x, pen.y);
    if (d !== 'press') { this._count(d); return false; }
    this.finger.x = pen.x; this.finger.y = pen.y; this.finger.down = true;
    this._job = { pts: pts, i: 1, x: pen.x, y: pen.y };
    this.stats.drags++;
    return true;
  };
  P._stepDrag = function (dt) {
    var J = this._job, w = this.world, T = J.pts[J.i], dx = T.x - J.x, dy = T.y - J.y, D = hyp(dx, dy), step = this.speed * dt;
    if (D <= step) { J.x = T.x; J.y = T.y; J.i++; }
    else { J.x += dx / D * step; J.y += dy / D * step; }
    this.finger.x = J.x; this.finger.y = J.y;
    var before = w.events.length;
    w.pointerMove(J.x, J.y);
    if (J.i >= J.pts.length || !w._press) {
      var r = w.pointerUp(J.x, J.y);
      if (r === 'dragCancel') this.stats.dragCancel++;
      this.finger.down = false;
      this._job = null;
    }
    for (var k = before; k < w.events.length; k++) { var t = w.events[k].type; if (t === 'connect' || t === 'wrong') this.stats[t]++; }
  };

  P.step = function (dt) {
    if (!this.enabled || !(dt > 0)) return;
    var w = this.world, r = this.rng;
    if (this._job) { if (w.state === 'round') this._stepDrag(dt); else this._job = null; return; }
    if (w.state === 'talk') {
      if (w.talkAnswered || !w.talk) return;
      if (this._talkT < 0) this._talkT = r.float(1.0, 2.4);
      this._talkT -= dt;
      if (this._talkT <= 0) {
        this._talkT = -1;
        var t = w.talk, pick = t.answer;
        if (!t.glowAnswer && !r.chance(this.skill)) {
          var wrong = t.choices.filter(function (c) { return c.id !== t.answer; });
          if (wrong.length) pick = r.pick(wrong).id;
        }
        this.stats.talks++;
        if (w.talkAnswer(pick)) this.stats.talkRight++;
      }
      return;
    }
    this._talkT = -1;
    if (w.state !== 'round') { this._t = -1; return; }
    var key = w.level + ':' + w.round;
    if (this._key !== key) { this._key = key; this._surp = { pigeon: r.chance(0.6), bug: r.chance(0.6) }; this._t = -1; }
    var fh = w.pigeonHit();
    if (this._surp.pigeon && fh) { this._surp.pigeon = false; this.tapAt(fh.x, fh.y); return; }
    var bh = w.bugHit();
    if (this._surp.bug && bh && w.phase === 'draw' && r.chance(0.01)) { this._surp.bug = false; this.tapAt(bh.x, bh.y); return; }
    if (!w.interactive) { if (w.phase !== 'draw') this._t = -1; return; }
    if (this._t < 0) this._t = this._delay();
    this._t -= dt;
    if (this._t > 0) return;
    this._t = this._delay() * 0.7;
    var c = this._choose();
    if (!c) return;
    var p = w.dotScreen(c.id);
    if (r.chance(this.drawRate)) {
      var ids = [c.id], pen = w.penScreen(), except = [w.pen, c.id];
      if (c.right && w.cur.mode === 'seq' && r.chance(0.5)) {   // chain a few more numbers / letters in one stroke
        var more = r.int(1, 2), s = w.step;
        for (var k = 1; k <= more && s + k < w.cur.steps.length; k++) {
          var nid = w.cur.steps[s + k].target, a = w.dotScreen(ids[ids.length - 1]), b = w.dotScreen(nid);
          if (!this._clear(a, b, except.concat([nid]))) break;
          ids.push(nid); except.push(nid);
        }
      }
      if (!c.right || this._clear(pen, p, [w.pen, c.id])) { if (this._startDrag(ids)) return; }
    }
    this.tapAt(p.x, p.y);
  };

  OD.Bot = Bot;
})(window.OD = window.OD || {});
