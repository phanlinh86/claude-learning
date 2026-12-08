/* Coco's Coconut Rocket — CR.Bot (autoplay for tests / demo / ?bot=1; DESIGN §5.4)
 *
 *   const bot = new CR.Bot(world, { skill: 0.8, seed: 1, pace: 'quick'|'toddler', sling: 0.5, correct: 0.9 });
 *   bot.step(dt);        // call every frame BEFORE world.update(dt) (same dt)
 *   bot.onEvent(e)       // feed the world's events (drainEvents): counts right / wrong, reacts to `ask` / `next`
 *   bot.stats            // { taps, pulls, right, wrong, plops, fixes, soft, talks, talkRight, toucan, gibbon, fireflies, poke }
 *   bot.finger           // { x, y, down } virtual finger (debug overlay)
 *
 * Plays ONLY through world.pointerDown / pointerMove / pointerUp (real logical coordinates) and world.talkAnswer:
 *   play: after an `ask` / `next` it waits a human-ish delay (quick: 0.6–2.0 s; toddler: listens 2.6 s to the question, then 1.4–3.2 s),
 *   then picks the target island with p = skill (always while a hint glows / the assist is armed), else a random other island of this
 *   flight, and with p = `sling` (0.5) PULLS the slingshot: presses the rocket's centre (± 12 px), drags in 4–8 moves (one every
 *   1/30 s) to a point opposite the island's bearing (± 15°, 60–140 px; the world shortens it at the screen edge) and lets go after
 *   0.05–0.2 s — when the arc snapped to another island it slides on to the right pull first with p = `correct` (0.5 + 0.5·skill), as a child
 *   watching the golden arc would; else TAPS the island (± 0.3 × hitR around its CURRENT hit point, held 0.06–0.16 s).
 *   Talk: answers after 1.0–2.4 s (toddler 3–6 s), right with p = skill (always when the answer glows). Surprises: taps the parrot /
 *   dolphin / fish with p = 0.5 per round.
 */
(function (CR) {
  'use strict';

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  var PACE = {
    quick: { ask: [0.6, 2.0], between: [0.6, 2.0], listen: 0, talk: [1.0, 2.4] },
    toddler: { ask: [1.4, 3.2], between: [1.2, 2.6], listen: 2.6, talk: [3, 6] }
  };
  var SURPRISES = ['toucan', 'gibbon', 'fireflies'];

  function Bot(world, opts) {
    opts = opts || {};
    this.world = world;
    this.skill = clamp(opts.skill !== undefined && opts.skill !== null ? +opts.skill : 0.8, 0, 1);
    this.sling = clamp(opts.sling !== undefined && opts.sling !== null ? +opts.sling : 0.5, 0, 1);
    this.correct = clamp(opts.correct !== undefined && opts.correct !== null ? +opts.correct : 0.5 + 0.5 * this.skill, 0, 1);
    this.rng = new CR.RNG(opts.seed !== undefined ? opts.seed : 99);
    this.pace = PACE[opts.pace] || PACE.quick;
    this.enabled = true;
    this.stats = { taps: 0, pulls: 0, right: 0, wrong: 0, plops: 0, fixes: 0, soft: 0, talks: 0, talkRight: 0, toucan: 0, gibbon: 0, fireflies: 0, poke: 0 };
    this.finger = { x: world.layout.W / 2, y: world.layout.H / 2, down: false };
    this._t = -1; this._key = ''; this._talkT = -1; this._surp = {}; this.g = null;
  }
  Bot.PACE = PACE;
  var P = Bot.prototype;

  P._rf = function (a) { return this.rng.float(a[0], a[1]); };
  P.onEvent = function (e) {
    if (e.type === 'right') this.stats.right++;
    else if (e.type === 'wrong') { this.stats.wrong++; this._t = this._rf(this.pace.between); }
    else if (e.type === 'plop') { this.stats.plops++; this._t = this._rf(this.pace.between); }
    else if (e.type === 'soft') this.stats.soft++;
    else if (e.type === 'ask') this._t = this.pace.listen + this._rf(this.pace.ask);
    else if (e.type === 'next') this._t = this._rf(this.pace.between);
  };

  /** A quick tap at (x, y): press now, lift after 0.06–0.16 s. */
  P.tapAt = function (x, y) {
    var w = this.world;
    this.finger.x = x; this.finger.y = y; this.finger.down = true;
    var d = w.pointerDown(x, y);
    if (SURPRISES.indexOf(d) >= 0) this.stats[d]++;
    this.g = { t: 0, T: this.rng.float(0.06, 0.16), path: null };
    return d;
  };
  /** A slingshot pull: press (x0, y0), slide to (x1, y1) in n moves (1/30 s apart), hold, let go. */
  P.dragAt = function (x0, y0, x1, y1, n, hold) {
    var w = this.world;
    this.finger.x = x0; this.finger.y = y0; this.finger.down = true;
    var d = w.pointerDown(x0, y0);
    this.g = { t: 0, T: n / 30 + hold, path: { x0: x0, y0: y0, x1: x1, y1: y1, n: n, i: 0, mt: 0 } };
    return d;
  };
  P._stepGesture = function (dt) {
    var g = this.g, p = g.path;
    g.t += dt;
    if (p && p.i >= p.n && !p.checked) {   // watching the arc: it snapped to another island → slide on towards the right pull (p = correct)
      p.checked = true;
      var w = this.world;
      if (p.want && w.sling && w.sling.grab && w.sling.aimId !== p.want && this.rng.chance(this.correct)) {
        var f = w.pullFor(p.want), c0 = { x: p.x0, y: p.y0 }, len = Math.max(50, Math.hypot(p.x1 - p.x0, p.y1 - p.y0)), fl = Math.hypot(f.px, f.py) || 1;
        var tx = c0.x + f.px / fl * len, ty = c0.y + f.py / fl * len;
        g.path = p = { x0: this.finger.x, y0: this.finger.y, x1: tx, y1: ty, n: 3, i: 0, mt: 0, checked: true };
        g.T = g.t + 3 / 30 + this.rng.float(0.1, 0.25); this.stats.fixes++;
      }
    }
    if (p && p.i < p.n) {
      p.mt += dt;
      while (p.mt >= 1 / 30 - 1e-9 && p.i < p.n) {
        p.mt -= 1 / 30; p.i++;
        var u = p.i / p.n;
        this.finger.x = p.x0 + (p.x1 - p.x0) * u; this.finger.y = p.y0 + (p.y1 - p.y0) * u;
        this.world.pointerMove(this.finger.x, this.finger.y);
      }
    }
    if (g.t < g.T) return;
    this.g = null; this.finger.down = false;
    var r = this.world.pointerUp(this.finger.x, this.finger.y);
    if (r === 'pokeBobo') this.stats.poke++;
  };
  P.cancel = function () { if (this.g) { this.world.cancelDrag(); this.g = null; this.finger.down = false; } };

  /** Tap island `id` where it is now (± 0.3 × hitR around its hit point, never outside its own body). */
  P._tapIsle = function (id) {
    var w = this.world, r = this.rng, h = w.isleHit(id);
    if (!h) return;
    this.stats.taps++;
    var a = r.float(0, Math.PI * 2), d = 0.3 * Math.min(h.r, h.own) * Math.sqrt(r.next());
    this.tapAt(h.x + Math.cos(a) * d, h.y + Math.sin(a) * d);
  };
  /** Pull the slingshot towards island `id`: opposite its bearing ± 15°, 60–140 px. */
  P._pullIsle = function (id) {
    var w = this.world, r = this.rng, f = w.pullFor(id), c = w.rocketHit();
    if (!f || !c) return;
    var n0 = Math.hypot(f.px, f.py) || 1, ang = Math.atan2(f.py, f.px) + r.float(-15, 15) * Math.PI / 180, len = r.float(60, 140);
    var gx = c.x + r.float(-12, 12), gy = c.y + r.float(-12, 12);
    this.stats.pulls++;
    this.dragAt(gx, gy, gx + Math.cos(ang) * len, gy + Math.sin(ang) * len, r.int(4, 8), r.float(0.05, 0.2));
    this.g.path.want = id;
    void n0;
  };

  P.step = function (dt) {
    if (!this.enabled || !(dt > 0)) return;
    var w = this.world, r = this.rng;
    if (w.state === 'talk') {
      this.cancel();
      if (w.talkAnswered || !w.talk) return;
      if (this._talkT < 0) this._talkT = this._rf(this.pace.talk);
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
    if (w.state !== 'round' && w.state !== 'roundDone') { this.cancel(); this._t = -1; return; }
    if (this.g) { this._stepGesture(dt); return; }
    var key = w.level + ':' + w.round;
    if (this._key !== key) { this._key = key; this._surp = { toucan: r.chance(0.5), gibbon: r.chance(0.5), fireflies: r.chance(0.5) }; this._t = -1; }
    var hits = { toucan: w.toucanHit(), gibbon: w.gibbonHit(), fireflies: w.firefliesHit() };
    for (var s in hits) if (this._surp[s] && hits[s] && r.chance(0.03)) { this._surp[s] = false; this.tapAt(hits[s].x, hits[s].y); return; }
    if (!w.interactive) return;
    if (this._t < 0) this._t = this._rf(this.pace.between);
    this._t -= dt;
    if (this._t > 0) return;
    this._t = this._rf(this.pace.between) + 1.0;   // when nothing happens (e.g. a wrong tap), look again a little later
    var ans = w.answer();
    if (!ans || !ans.isle) return;
    var right = !!(w.hintHand && !w.hintHand.drag) || !!w.assistId || r.chance(this.skill), id = ans.isle;
    if (!right) {
      var j = w.flight, others = w.isles.filter(function (q) { return q.flight === j && q.state === 'rest' && !q.target && !q.visited; });
      if (others.length) id = r.pick(others).id;
    }
    if (r.chance(this.sling)) this._pullIsle(id); else this._tapIsle(id);
  };

  CR.Bot = Bot;
})(window.CR = window.CR || {});
