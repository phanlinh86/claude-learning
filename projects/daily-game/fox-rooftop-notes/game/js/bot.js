/* Juni's Rooftop Serenade — FRN.Bot (a human-like player for the title demo, autoplay and tests). No DOM.
 *
 *   const bot = new FRN.Bot(world, { skill: 0.8, seed: 1 });
 *   bot.step(dt);    // call every frame BEFORE world.update(dt); it calls world.setTarget()/clearTarget()
 *   bot.stats        // { plans, levels, overs, goals }                                         (added)
 *
 * Model (skill 0..1):
 *  - Re-plans every `react` s = 0.05 (skill 1) … 0.6 s (skill 0), ±20 %. Between plans it acts on what it
 *    saw at the last plan (soot positions are a stale snapshot) — that is the reaction delay.
 *  - Goal = the best note: short flight, far from soots, not about to sink; flying notes count at
 *    their landing spot (a player reads the shadow; the note is catchable on the way down). A cocoa slice wins
 *    when a heart is missing.
 *  - Danger: every harmful soot (chase/wander, and entering ones a little) within dangerR pushes the
 *    steering direction away. dangerR 60 → 130 px and weight 0.15 → 2.4 with skill.
 *  - Aim noise up to 24 px at skill 0 (a sloppy finger).
 *  - Hoot: a note Hoot has claimed (`claim === 'hoot'`) is left to her, unless Juni is clearly closer to it
 *    (less than half of Hoot's distance). With nothing else to do it waits in open space near where it is.
 */
(function (FRN) {
  'use strict';

  function hyp(x, y) { return Math.sqrt(x * x + y * y); }

  function Bot(world, opts) {
    opts = opts || {};
    this.world = world;
    this.skill = opts.skill !== undefined ? Math.max(0, Math.min(1, +opts.skill)) : 0.8;
    this.rng = FRN.RNG(opts.seed !== undefined ? opts.seed : 99);
    this.enabled = true;
    var s = this.skill;
    this.react = 0.05 + (1 - s) * 0.55;
    this.dangerR = 60 + 70 * s;
    this.avoidW = 0.15 + 2.25 * s;
    this.noise = (1 - s) * 24;
    this.stats = { plans: 0, levels: 0, overs: 0, goals: 0 };
    this._think = 0;
    this._goal = null;           // { x, y, id }
    this._snap = [];             // soot snapshot at plan time
    this._phase = null;
    this._ox = 0; this._oy = 0;  // aim noise for this plan
  }

  Bot.prototype._harm = function (k) {
    if (k.state === 'chase' || k.state === 'wander') return 1;
    if (k.state === 'enter') return 0.5;
    return 0;
  };

  Bot.prototype._plan = function () {
    var w = this.world, T = w.juni, i, j, s = this.skill;
    this.stats.plans++;
    this._snap = [];
    for (i = 0; i < w.soots.length; i++) {
      var k = w.soots[i], h = this._harm(k);
      if (h > 0) this._snap.push({ x: k.x, y: k.y, vx: k.vx, vy: k.vy, h: h });
    }
    var best = null, bestC = Infinity, H = w.hoot;
    for (i = 0; i < w.notes.length; i++) {
      var n = w.notes[i];
      var px = n.state === 'fly' && n.landX !== undefined ? n.landX : n.x;
      var py = n.state === 'fly' && n.landY !== undefined ? n.landY : n.y;
      var d = hyp(px - T.x, py - T.y), cost = d;
      if (n.claim === 'hoot' && H && !(d < 0.5 * hyp(px - H.x, py - H.y))) continue;   // Hoot is fetching it
      // soots near the note make it less attractive (better players weigh this more)
      for (j = 0; j < this._snap.length; j++) {
        var cd = hyp(px - this._snap[j].x, py - this._snap[j].y);
        if (cd < 110) cost += (110 - cd) * 3 * s * this._snap[j].h;
      }
      var left = n.life - n.age;
      if (left < d / w.diff.speed + 0.3) cost += 400;          // will sink before we get there
      if (this._goal && this._goal.id === n.id) cost -= 30;     // commitment: do not dither
      if (cost < bestC) { bestC = cost; best = { x: px, y: py, id: n.id }; }
    }
    if (w.cocoa && w.hearts < w.maxHearts) {
      var md = hyp(w.cocoa.x - T.x, w.cocoa.y - T.y) - 120;
      if (md < bestC) best = { x: w.cocoa.x, y: w.cocoa.y, id: -1 };
    }
    if (!best && H && H.state !== 'off') best = this._openSpot();   // Hoot is fetching: wait in open space
    if (!best) {
      // nothing to grab: trot to the open roof below Grammo
      best = { x: 480 + (T.x < 480 ? -120 : 120), y: 460, id: 0 };
    }
    if (!this._goal || this._goal.id !== best.id) {
      this.stats.goals++;
      this._ox = this.rng.range(-1, 1) * this.noise; this._oy = this.rng.range(-1, 1) * this.noise;
    }
    this._goal = best;
  };

  /* Open space near Juni: a few candidate spots, scored by distance to soots minus travel. */
  Bot.prototype._openSpot = function () {
    var w = this.world, T = w.juni, A = FRN.ARENA, best = null, bs = -Infinity;
    for (var a = 0; a < 8; a++) for (var rr = 0; rr <= 120; rr += 60) {
      var x = Math.max(A.x + 40, Math.min(A.x + A.w - 40, T.x + Math.cos(a * Math.PI / 4) * rr));
      var y = Math.max(A.y + 40, Math.min(A.y + A.h - 40, T.y + Math.sin(a * Math.PI / 4) * rr));
      var ok = true;
      for (var o = 0; o < w.obstacles.length; o++) if (hyp(x - w.obstacles[o].cx, y - w.obstacles[o].cy) < w.obstacles[o].r + 30) ok = false;
      if (!ok) continue;
      var m = 400;
      for (var j = 0; j < this._snap.length; j++) m = Math.min(m, hyp(x - this._snap[j].x, y - this._snap[j].y));
      var sc = m - 0.4 * rr;
      if (sc > bs) { bs = sc; best = { x: x, y: y, id: -3 }; }
    }
    if (best && this._goal && this._goal.id === -3 && hyp(this._goal.x - best.x, this._goal.y - best.y) < 70) return this._goal;
    return best;
  };

  Bot.prototype.step = function (dt) {
    var w = this.world;
    if (!this.enabled || !(dt > 0)) return;
    if (w.phase !== this._phase) {
      if (w.phase === 'clear') this.stats.levels++;
      if (w.phase === 'over') this.stats.overs++;
      this._phase = w.phase;
    }
    if (w.phase !== 'playing' && w.phase !== 'intro') { w.clearTarget(); this._goal = null; return; }
    if (w.phase === 'intro') { w.clearTarget(); return; }
    this._think -= dt;
    if (this._think <= 0) { this._think = this.react * this.rng.range(0.8, 1.2); this._plan(); }
    var g = this._goal;
    if (!g) { w.clearTarget(); return; }
    var T = w.juni, gx = g.x + this._ox, gy = g.y + this._oy;
    var dx = gx - T.x, dy = gy - T.y, d = hyp(dx, dy);
    // danger push from the (stale) soot snapshot; brave while blinking safe
    var rx = 0, ry = 0, any = false;
    if (w.invulnT < 0.4) {
      for (var i = 0; i < this._snap.length; i++) {
        var c = this._snap[i], cx = T.x - c.x, cy = T.y - c.y, cd = hyp(cx, cy);
        if (cd < this.dangerR && cd > 1e-6) {
          var f = (1 - cd / this.dangerR) * this.avoidW * c.h;
          rx += cx / cd * f; ry += cy / cd * f; any = true;
        }
      }
    }
    if (!any || d < 1e-6) { w.setTarget(gx, gy); return; }
    var ux = dx / d + rx, uy = dy / d + ry, ul = hyp(ux, uy) || 1;
    var look = Math.min(80, Math.max(30, d));
    w.setTarget(T.x + ux / ul * look, T.y + uy / ul * look);
  };

  FRN.Bot = Bot;
})(window.FRN = window.FRN || {});
