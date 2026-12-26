/* Pip's Windy Treasure — PWT.Bot: autopilot for tests, the title demo and the high-speed playtest (DESIGN §5)
 *
 *   var bot = new PWT.Bot(world, { skill: 0.8, seed: 3 });
 *   bot.step(dt);   // call once per frame before world.update(dt); uses only world.setPaddleTarget() / world.serve()
 *                   // (and reads world.previewArc() to aim, world.wind to predict)
 *
 * How it plays:
 *  - every `react` seconds it re-plans (skill 1: 0.04 s, skill 0: 0.44 s — a late, slow young child);
 *  - it predicts where the ball's centre comes down to the bounce line (y 1.35 + r) by integrating the wind-bent
 *    parabola (gravity down, wind.ax sideways — the current ease, then the pending wind once `next` runs out), with
 *    wall/ceiling bounces and the first block it would bounce off (once nothing is left to hit, the landing time is
 *    closed-form — the wind does not change it — and x is stepped with the walls);
 *  - on each new descent it picks a target block (the lowest living block of a column) and tries hit offsets: for each
 *    one it asks world.previewArc() where the launch from the landing point would go and keeps the offset whose arc
 *    meets a block closest to the target (scaled by skill), plus a hand error σ that grows as skill drops;
 *  - while the ball is far away it grabs falling coins and compasses it can reach and come back from in time
 *    (compasses first);
 *  - while the ball is held (compass) or waiting to be served, it slides Pip to where the previewed arc for the
 *    held offset hits a target block, then taps — after a short skill-based pause, always before the auto-release.
 * Deterministic: its own PWT.RNG, never the global random source.
 */
(function (PWT) {
  'use strict';
  var M = Math;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function Bot(world, opts) {
    opts = opts || {};
    this.world = world;
    this.skill = clamp(opts.skill === undefined ? 0.8 : +opts.skill, 0, 1);
    this.rng = new PWT.RNG(opts.seed === undefined ? 99 : opts.seed);
    this.t = 0; this.nextPlan = 0; this.serveWait = -1;
    this.err = 0; this.lastVySign = 0; this.targetBrick = null;
    this.aim = null;                       // while held / serving: { x: paddle goal, at: tap time }
    this.offPlan = null;                   // { predX, off } — the hit offset chosen for this descent
    this.planX = world.paddle.x; this.mode = 'idle';
  }

  Bot.prototype.react = function () { return 0.04 + 0.4 * (1 - this.skill); };
  Bot.prototype.jitter = function () { return 0.04 + 0.9 * M.pow(1 - this.skill, 1.3); };

  function fold(x, a, b) {
    var L = b - a, u = (x - a) % (2 * L);
    if (u < 0) u += 2 * L;
    return a + (u <= L ? u : 2 * L - u);
  }
  Bot.fold = fold;

  /** the wind the world will blow t seconds from now, from its public state (u/s²): the current ease to `target`,
   *  then — if a change is due within t (`next`) — the ease to `pending` (or, not rolled yet, the current target).
   *  wd = world.wind, E = WIND_EASE. */
  function windAt(wd, t, E) {
    if (!wd) return 0;
    var sm = function (u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
    if (t < wd.next || !wd.pending) {
      var e = wd.easeT + t;
      return e >= E ? wd.target : wd.from + (wd.target - wd.from) * sm(e / E);
    }
    var ax0 = windAt({ from: wd.from, target: wd.target, easeT: wd.easeT, next: 1e9 }, wd.next, E);
    return ax0 + (wd.pending.ax - ax0) * sm((t - wd.next) / E);
  }
  Bot.windAt = windAt;

  /** landing of the ball (x, y, vx, vy) under gravity g and the wind (function of time `wf`, or a constant) on
   *  y = line: { x, t }. The vertical motion does not feel the wind, so the landing time is closed-form (ceiling
   *  bounce included); x is integrated with exact constant-acceleration steps of ≤ 1/120 s, walls reflected. */
  function land(x, y, vx, vy, g, C, wf, t0) {
    var r = C.BALL_R, line = C.PADDLE_Y + r, top = C.CEIL - r, R = C.FIELD_W - r, T = 0, tt = t0 || 0;
    var axf = typeof wf === 'function' ? wf : function () { return wf || 0; };
    var segs = [];
    if (vy > 0 && y + vy * vy / (2 * g) > top && y < top) {
      var t1 = (vy - M.sqrt(M.max(0, vy * vy - 2 * g * (top - y)))) / g;
      T += t1; y = top; vy = -(vy - g * t1);
    }
    if (y < line && vy <= 0) return { x: clamp(x, r, R), t: 0 };
    T += (vy + M.sqrt(M.max(0, vy * vy + 2 * g * (y - line)))) / g;
    var n = M.max(1, M.ceil(T * 120)), h = T / n;
    for (var i = 0; i < n; i++) {
      var ax = axf(tt + (i + 0.5) * h);
      x += vx * h + 0.5 * ax * h * h; vx += ax * h;
      if (x < r && vx < 0) { x = 2 * r - x; vx = -vx; }
      if (x > R && vx > 0) { x = 2 * R - x; vx = -vx; }
      x = clamp(x, r, R);
    }
    return { x: x, t: T };
  }
  Bot.land = land;

  /** landing like land(), but integrating the whole flight step by step (exact steps of ≤ 1/120 s and ≤ 0.12 u,
   *  wind included) with the living blocks too: the first block it meets turns it back (reflect on the axis of least
   *  penetration, as the world does), so a ball about to bounce off a low block is predicted to come back early. */
  function landBlocks(x, y, vx, vy, g, C, bricks, wf) {
    var r = C.BALL_R, line = C.PADDLE_Y + r, top = C.CEIL - r, R = C.FIELD_W - r, t = 0, dt = 1 / 120;
    var axf = typeof wf === 'function' ? wf : function () { return wf || 0; };
    var low = 1e9, list = [];
    for (var i = 0; i < bricks.length; i++) if (bricks[i].alive) { list.push(bricks[i]); low = M.min(low, bricks[i].y - bricks[i].h / 2 - r); }
    for (var n = 0; n < 1200; n++) {
      if (vy < 0 && y < low) { var L = land(x, y, vx, vy, g, C, axf, t); return { x: L.x, t: t + L.t }; }   // nothing left to hit
      var h = dt, sp = M.abs(vx) + M.abs(vy);
      if (sp * h > 0.12) h = 0.12 / sp;
      var ax = axf(t + h / 2);
      x += vx * h + 0.5 * ax * h * h; vx += ax * h; y += vy * h - 0.5 * g * h * h; vy -= g * h; t += h;
      if (x < r && vx < 0) { x = 2 * r - x; vx = -vx; }
      if (x > R && vx > 0) { x = 2 * R - x; vx = -vx; }
      if (y > top && vy > 0) { y = 2 * top - y; vy = -vy; }
      if (y > low - 0.01) {
        for (var j = 0; j < list.length; j++) {
          var k = list[j], hw = k.w / 2, hh = k.h / 2, dxc = x - k.x, dyc = y - k.y;
          if (M.abs(dxc) > hw + r || M.abs(dyc) > hh + r) continue;
          var qx = clamp(x, k.x - hw, k.x + hw), qy = clamp(y, k.y - hh, k.y + hh);
          if ((x - qx) * (x - qx) + (y - qy) * (y - qy) >= r * r) continue;
          var intoX = vx * dxc < 0, intoY = vy * dyc < 0;
          if (!intoX && !intoY) continue;
          var penX = hw + r - M.abs(dxc), penY = hh + r - M.abs(dyc);
          if (intoX && (!intoY || penX < penY)) { vx = -vx; x += (dxc < 0 ? -1 : 1) * penX; }
          else { vy = -vy; y += (dyc < 0 ? -1 : 1) * penY; if (dyc > 0 && vy < C.MIN_TOP_VY) vy = C.MIN_TOP_VY; }
          break;
        }
      }
      if (vy < 0 && y <= line) return { x: x, t: t };
    }
    var L2 = land(x, y, vx, vy, g, C, axf, t); return { x: L2.x, t: t + L2.t };
  }
  Bot.landBlocks = landBlocks;

  /** where (x) and when (t, s) the ball centre comes down to the bounce line; null if not in flight */
  Bot.prototype.predict = function () {
    var w = this.world, b = w.ball, C = PWT.World.CONFIG, wd = w.wind;
    if (!b || b.onPaddle || w.phase !== 'play') return null;
    var E = C.WIND_EASE, wf = function (t) { return windAt(wd, t, E); };
    return landBlocks(b.x, b.y, b.vx, b.vy, w.gravity.g, C, w.bricks, wf);
  };

  Bot.prototype._pickTarget = function () {
    var w = this.world, low = {}, list = [];
    for (var i = 0; i < w.bricks.length; i++) {
      var k = w.bricks[i];
      if (!k.alive) continue;
      if (!low[k.col] || k.y < low[k.col].y) low[k.col] = k;
    }
    for (var c in low) list.push(low[c]);
    if (!list.length) return null;
    return this.rng.pick(list);
  };

  /** the living block the arc's last point touches (null: it ended on a wall, the ceiling or in the air) */
  Bot.prototype._contact = function (pts) {
    var w = this.world, q = pts[pts.length - 1], r = PWT.World.CONFIG.BALL_R + 0.03, best = null, bd = 1e9;
    for (var i = 0; i < w.bricks.length; i++) {
      var k = w.bricks[i];
      if (!k.alive) continue;
      var dx = M.abs(q.x - k.x) - k.w / 2, dy = M.abs(q.y - k.y) - k.h / 2;
      if (dx > r || dy > r) continue;
      var d = M.abs(q.x - k.x) + M.abs(q.y - k.y);
      if (d < bd) { bd = d; best = k; }
    }
    return best;
  };
  /** how good an arc is for target k: 0 = hits k, small = hits a block near it, big = hits nothing */
  Bot.prototype._score = function (pts, k) {
    var hit = this._contact(pts);
    if (!hit) return 100;
    if (!k || hit === k) return 0;
    return 1 + M.abs(hit.x - k.x) * 0.5 + M.abs(hit.y - k.y);
  };

  /** best hit offset (u from Pip's centre) for a ball landing at x on the way to block k */
  Bot.prototype._bestOff = function (x, k) {
    var w = this.world, C = PWT.World.CONFIG, reach = w.paddle.w / 2 + C.BALL_R, best = 0, bs = 1e9;
    var N = 9;
    for (var i = 0; i < N; i++) {
      var off = (-0.85 + 1.7 * i / (N - 1)) * reach;
      var s = this._score(w.previewArc(off, 1.6, x - off), k) + 0.15 * M.abs(off / reach);   // prefer the safer middle
      if (s < bs) { bs = s; best = off; }
    }
    return best;
  };

  /** paddle x that sends the held / waiting ball (offset b.stuckOff) into block k; null if no x does */
  Bot.prototype._aimFor = function (k) {
    var w = this.world, C = PWT.World.CONFIG, b = w.ball, p = w.paddle, hw = p.w / 2;
    var best = null, bs = 1e9;
    for (var x = hw; x <= C.FIELD_W - hw + 1e-9; x += 0.25) {
      var s = this._score(w.previewArc(b.stuckOff, 1.6, x), k);
      if (s >= 100) continue;
      s = s * 4 + M.abs(x - p.x) * 0.05;           // a hit on k first, then the closest such spot
      if (s < bs) { bs = s; best = x; }
    }
    return best;
  };

  Bot.prototype._travel = function (from, to) {
    return M.abs(to - from) / PWT.World.CONFIG.PADDLE_SPEED + 0.18;    // + the spring's settle time
  };

  /** time until an item's centre falls into the catch band (≈ y 1.0) at its terminal speed */
  function fallT(it, C) { return (it.y - 1.0) / (it.fall || C.GEM_FALL); }
  /** where an item will be when it reaches the catch band: it keeps drifting with the wind at its current vx */
  function itemX(it, C) { return clamp(it.x + it.vx * M.max(0, fallT(it, C)), 0.3, C.FIELD_W - 0.3); }

  Bot.prototype.step = function (dt) {
    var w = this.world, C = PWT.World.CONFIG, p = w.paddle, b = w.ball;
    this.t += dt;

    // ---- the ball sits on Pip (serve, or held by the compass): aim with the preview, then tap ----
    if (b && b.onPaddle && (w.phase === 'serve' || (b.stuck && w.phase === 'play'))) {
      if (!this.aim) {
        var x = null, tries = 0;
        while (x === null && tries++ < 4) { var k = this._pickTarget(); if (k) x = this._aimFor(k); }
        var lo = w.phase === 'serve' ? 0.25 : 0.15, hi = w.phase === 'serve' ? 0.5 + 1.2 * (1 - this.skill) : 0.3 + 0.6 * (1 - this.skill);
        this.aim = { x: x === null ? p.x : x + this.rng.gauss() * 0.5 * this.jitter(), at: this.t + this.rng.range(lo, hi) };
      }
      w.setPaddleTarget(this.aim.x); this.planX = this.aim.x; this.mode = 'aim';
      var there = M.abs(p.x - this.aim.x) < 0.15 && M.abs(p.vx) < 1.5;
      var late = b.stuck ? b.stuckT < 0.25 : this.t >= this.aim.at + 1.2;
      if ((there && this.t >= this.aim.at) || late) { w.serve(); this.aim = null; this.lastVySign = 1; this.offPlan = null; }
      return;
    }
    this.aim = null;

    if (this.t < this.nextPlan) return;
    this.nextPlan = this.t + this.react();

    var pred = this.predict(), reach = p.w / 2 + C.BALL_R, gx = this.planX;
    this.mode = 'idle';
    if (pred) {
      var sign = b.vy < 0 ? -1 : 1;
      if (sign !== this.lastVySign) {           // a new approach: new target, new hand error
        this.lastVySign = sign;
        if (sign < 0) {
          this.err = this.rng.gauss() * this.jitter();
          this.targetBrick = this._pickTarget();
          this.offPlan = null;
        }
      }
      var tb = this.targetBrick;
      if (!tb || !tb.alive) { tb = this.targetBrick = this._pickTarget(); this.offPlan = null; }
      var off = 0;
      if (w.magnet.t > C.STICK_MIN_T + 0.2) off = 0;   // it will be held anyway: just get under it, aim later
      else if (b.vy < 0 && tb) {
        if (!this.offPlan || M.abs(this.offPlan.predX - pred.x) > 0.3) {
          this.offPlan = { predX: pred.x, off: this._bestOff(pred.x, tb) * (0.3 + 0.7 * this.skill) };
        }
        off = this.offPlan.off;
      }
      gx = pred.x - off + this.err;
      this.mode = 'ball';
      var tBall = pred.t;                           // the prediction already includes the first block bounce
      // items: grab one if there is time to come back (compasses first, then the soonest coin)
      if (this.skill > 0.2) {
        var items = w.powerups.concat(w.gems);
        for (var i = 0; i < items.length; i++) {
          var it = items[i];
          if (it.pulled) continue;                  // the compass brings it anyway
          var ts = fallT(it, C);
          if (ts < 0) continue;
          var ix = itemX(it, C);
          if (this._travel(p.x, ix) < ts && ts + this._travel(ix, gx) < tBall - 0.15) { gx = ix; this.mode = 'item'; break; }
        }
      }
    } else {
      // clear / over: catch items, otherwise drift to the middle
      gx = C.FIELD_W / 2;
      var best = null, bt = 1e9, all = w.powerups.concat(w.gems);
      for (var j = 0; j < all.length; j++) {
        var st = all[j], tt = fallT(st, C);
        if (tt > -0.2 && tt < bt && this._travel(p.x, itemX(st, C)) < tt + 0.3) { bt = tt; best = st; }
      }
      if (best) { gx = itemX(best, C); this.mode = 'item'; }
    }
    this.planX = gx;
    w.setPaddleTarget(gx);
  };

  PWT.Bot = Bot;
})(window.PWT = window.PWT || {});
