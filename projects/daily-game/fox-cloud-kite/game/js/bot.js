/* Fen's Kite Kingdom — FK.Bot (autoplay / tests / demo / high-speed playtest)
 *
 *   const bot = new FK.Bot(world, { skill: 0.8, seed: 1 });
 *   bot.step(dt);      // call every frame BEFORE world.update(dt)
 *   bot.stats          // { thinks, flips, trailFlips, notes, bonks, regrabs, gusts, levels, maxLevel }
 *
 * Plays only through the public input API (setDir / action). Strategy (docs/MECHANICS.md §8):
 *  1. Target: the gem with the lowest travel-time estimate d / v + |Δθ| / turnRate (loose gems count ×0.6 and are
 *     skipped if they would vanish first); the gem's own wind drift (idle 0.25×, loose 1×) and Fen's drift are
 *     folded in by aiming at where it will be relative to her. A little hysteresis so it doesn't dither.
 *     A gem inside the current turning circle is unreachable by turning → the eta adds a loop.
 *  2. Steering: 7 candidate turn rates (−max … +max). Each is rolled out over a look-ahead (0.35 + 0.45·skill s) with
 *     the world's own eased-turn dynamics, bank reflection AND the wind drift (the current wind, eased toward the
 *     target / the announced next gust). A rollout that touches the tail (index ≥ safeNeck) is dangerous (cost ≫ any
 *     distance, earlier = worse); otherwise cost = closest approach to the target.
 *  3. Hop: when the best rollout still bonks within ~0.32 s and the hop is charged (and hopping clears it).
 *  skill < 1: slower thinking (reaction delay), shorter look-ahead, aim noise, sometimes misses a hop.
 */
(function (FK) {
  'use strict';

  var TAU = Math.PI * 2;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function wrap(a) { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; }
  var FRACS = [-1, -0.6, -0.25, 0, 0.25, 0.6, 1];

  function Bot(world, opts) {
    opts = opts || {};
    this.world = world;
    this.skill = opts.skill !== undefined ? clamp(opts.skill, 0, 1) : 0.8;
    this.rng = new FK.RNG(opts.seed !== undefined ? opts.seed : 99);
    this.enabled = true;
    this.stats = { thinks: 0, flips: 0, trailFlips: 0, notes: 0, bonks: 0, regrabs: 0, gusts: 0, levels: 0, maxLevel: 0 };
    this._wait = 0;
    this._targetId = -1;
    this._aim = { x: 0, y: 0 };
    this.debug = { target: null, best: 0, danger: 0 };
  }

  Bot.prototype._sync = function () {
    var w = this.world, s = this.stats;
    s.notes = w.notesTotal; s.bonks = w.bonks; s.regrabs = w.regrabs; s.gusts = w.gusts;
    s.levels = w.levelsCleared; s.maxLevel = Math.max(s.maxLevel, w.level);
  };

  Bot.prototype.step = function (dt) {
    if (!this.enabled) return;
    var w = this.world;
    this._sync();
    if (w.state === 'dead') { w.setDir(0, 0); return; }
    this._wait -= dt;
    if (this._wait > 0) return;
    var sk = this.skill;
    this._wait = 0.05 + (1 - sk) * 0.25 * (0.6 + 0.8 * this.rng.next());
    this._think();
  };

  /* Roll out a constant commanded turn rate; returns { danger time or -1, minD to target, x, y at the end }.
   * The wind is modelled as the world does it: w.wind eases (windEase) toward its target — the announced
   * next gust if it lands inside the look-ahead. */
  Bot.prototype._rollout = function (wCmd, T, tgt, out) {
    var w = this.world, c = w.cfg, s = w.hero, A = w.arena, r = c.heroR;
    var lock = s.lock, x = s.x, y = s.y, hd = s.heading, om = s.turn, v = s.speed, h = 1 / 30, n = Math.ceil(T / h);
    var air0 = s.jump > 0 ? (c.jumpTime - s.jump) : 0;            // still up high for this long
    var trail = w.trail, k, i, t = 0, minD = 1e9, danger = -1;
    var br = c.bonkR + 5 + 4 * this.skill, br2 = br * br;
    var wnx = w.wind.x, wny = w.wind.y, tX = w._windT.x, tY = w._windT.y;
    var gustAt = w.gustWarn > 0 ? w.gustWarn : -1, we = 1 - Math.exp(-c.windEase * h);
    var ease = 1 - Math.exp(-c.turnEase * h);
    if (tgt) minD = Math.hypot(tgt.x - x, tgt.y - y);
    for (k = 0; k < n; k++) {
      if (gustAt >= 0 && t >= gustAt) { tX = w.windNext.x; tY = w.windNext.y; gustAt = -1; }
      wnx += (tX - wnx) * we; wny += (tY - wny) * we;
      if (lock > 0) { lock -= h; om += (0 - om) * ease; } else om += (wCmd - om) * ease;
      hd += om * h;
      x += Math.cos(hd) * v * h; y += Math.sin(hd) * v * h;
      var wx = 0, wy = 0;
      if (x < A.x0 + r) { x = 2 * (A.x0 + r) - x; wx = -1; } else if (x > A.x1 - r) { x = 2 * (A.x1 - r) - x; wx = 1; }
      if (y < A.y0 + r) { y = 2 * (A.y0 + r) - y; wy = -1; } else if (y > A.y1 - r) { y = 2 * (A.y1 - r) - y; wy = 1; }
      if (wx || wy) { hd = w.bounceHeading(hd, wx, wy, wCmd, x, y); om = -om * 0.5; lock = c.bounceLock; }
      x = clamp(x + wnx * h, A.x0 + r, A.x1 - r); y = clamp(y + wny * h, A.y0 + r, A.y1 - r);   // the drift
      t += h;
      if (tgt) {
        var tx = tgt.x + (tgt.vx || 0) * t, ty = tgt.y + (tgt.vy || 0) * t;
        var dd = Math.hypot(tx - x, ty - y); if (dd < minD) minD = dd;
      }
      if (danger >= 0) continue;
      var airborne = t < air0 - 0.05 || (out.flipAt >= 0 && t > out.flipAt + 0.05 && t < out.flipAt + c.jumpTime - 0.05);
      if (!airborne && !(s.invuln > t) && !w.inEdgeZone(x, y)) {
        for (i = c.safeNeck; i < trail.length; i++) {
          var dx = trail[i].x - x, dy = trail[i].y - y;
          if (dx * dx + dy * dy < br2) { danger = t; break; }
        }
      }
    }
    out.danger = danger; out.minD = minD; out.x = x; out.y = y; out.hd = hd;
    return out;
  };

  /* Travel-time estimate to (x, y): straight distance + heading change + a loop if inside the turning circle. */
  Bot.prototype._eta = function (x, y) {
    var w = this.world, c = w.cfg, s = w.hero, v = Math.max(60, s.speed), R = v / c.turnRate;
    var dx = x - s.x, dy = y - s.y, d = Math.sqrt(dx * dx + dy * dy), ang = wrap(Math.atan2(dy, dx) - s.heading);
    var side = ang > 0 ? 1 : -1;
    var ccx = s.x + Math.cos(s.heading + side * Math.PI / 2) * R, ccy = s.y + Math.sin(s.heading + side * Math.PI / 2) * R;
    var inside = Math.hypot(x - ccx, y - ccy) < R * 0.95;
    return d / v + Math.abs(ang) / c.turnRate + (inside ? TAU * R / v * 0.6 : 0);
  };

  Bot.prototype._pickTarget = function () {
    var w = this.world, best = null, bestCost = 1e9, cur = null, curCost = 1e9;
    for (var i = 0; i < w.notes.length; i++) {
      var n = w.notes[i], eta = this._eta(n.x, n.y), cost;
      if (n.state === 'loose' && n.life < eta + 0.25) continue;
      cost = eta * (n.state === 'loose' ? 0.6 : 1);
      if (cost < bestCost) { bestCost = cost; best = n; }
      if (n.id === this._targetId) { cur = n; curCost = cost; }
    }
    if (cur && curCost < bestCost * 1.25 + 0.15) best = cur;
    this._targetId = best ? best.id : -1;
    return best;
  };

  Bot.prototype._think = function () {
    var w = this.world, c = w.cfg, s = w.hero, sk = this.skill, r = this.rng, A = w.arena, st = this.stats;
    st.thinks++;
    var n = this._pickTarget(), tgt = this._aim;
    if (!n) { tgt.x = (A.x0 + A.x1) / 2; tgt.y = (A.y0 + A.y1) / 2; tgt.vx = 0; tgt.vy = 0; }
    else {
      // the gem drifts with mul × wind (idle 0.25×, loose 1×); the rollouts move Fen with the full wind, so the
      // target gets its own drift velocity (world frame) and both are compared at the same time t
      var mul = n.state === 'loose' ? 1 : c.windStarMul;
      tgt.x = n.x; tgt.y = n.y; tgt.vx = w.wind.x * mul; tgt.vy = w.wind.y * mul;
    }
    this.debug.target = tgt;
    var T = 0.35 + 0.45 * sk;
    var o = this._o || (this._o = { flipAt: -1 }), bestF = 0, bestCost = 1e18, bestDanger = -1, k;
    o.flipAt = -1;
    var R = Math.max(60, s.speed) / c.turnRate;
    for (k = 0; k < FRACS.length; k++) {
      this._rollout(FRACS[k] * c.turnRate, T, tgt, o);
      var cost = o.minD + 0.15 * Math.abs(FRACS[k]) * R;            // mild preference for gentle lines
      if (o.danger >= 0) cost += 1e5 + 1e4 * (1 - o.danger / T);
      if (cost < bestCost) { bestCost = cost; bestF = FRACS[k]; bestDanger = o.danger; }
    }
    this.debug.best = bestF; this.debug.danger = bestDanger;
    // hop over the tail when the best line still bonks soon
    if (s.flip >= 1 && s.jump <= 0 && w.state === 'playing' && bestDanger >= 0 && bestDanger < 0.32 && r.next() < 0.55 + 0.45 * sk) {
      o.flipAt = 0; this._rollout(bestF * c.turnRate, Math.min(T, c.jumpTime * 0.9), null, o); o.flipAt = -1;
      if (o.danger < 0 || o.danger > bestDanger + 0.2) { if (w.action()) { st.flips++; st.trailFlips++; } }
    }
    // command the chosen turn: desired heading = heading + ω / gain (saturated → a big error)
    var wCmd = bestF * c.turnRate;
    var dH = Math.abs(bestF) >= 1 ? Math.sign(bestF) * 1.2 : wCmd / c.turnGain;
    dH += r.gauss() * (1 - sk) * 0.3;
    var hd = s.heading + dH;
    w.setDir(Math.cos(hd), Math.sin(hd));
  };

  FK.Bot = Bot;
})(window.FK = window.FK || {});
