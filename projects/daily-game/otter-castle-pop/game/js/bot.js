/* Tilly's Firefly Tower — TFT.Bot (autoplay / tests / title demo / high-speed playtest)
 *
 *   const bot = new TFT.Bot(world, { skill: 0.8, seed: 1 });
 *   bot.step(dt);      // call every frame BEFORE world.update(dt)
 *   bot.stats          // { decisions, pops, airPops, chains, bestChain, escapes, bonks, jumps, magnets, levels, deaths, maxLevel }
 *
 * Plays only through the public input API (setTarget / setMove / action).
 * Strategy (docs/MECHANICS.md §10):
 *  1. Predict every bubble with world.bubbleAt() — the exact closed form of the rise (drag, sway, the remaining
 *     puff time). While the magnet is on, pulled bubbles are predicted with world.bubbleTrack() instead (the world's
 *     own magnet model integrated forward, with Tilly where she is now / on her current arc); refreshed every decision.
 *  2. On the floor, for each bubble build plans:
 *       ground — skate under it while it is still low (y > 400) → tier 1;
 *       jump   — for sample hit times τ: the jump arc meets the bubble's height on the way up (or at the apex),
 *                jump time = τ − rise time ≥ reaction delay, and she can skate there in time → tier by height.
 *     Utility = points / (time + 0.6) (+ streak rescue for bubbles about to escape,
 *     + chain potential: other bubbles near the hit point that a pop-bounce can reach,
 *     + a big bonus for a magnet bubble: magnet time is worth far more than one pop).
 *     With the magnet on, a skilled bot jumps into the cloud of bubbles gathering over her (chain potential counts
 *     the bubbles the pull will bring to her arc).
 *  3. In the air: simulate the remaining arc and steer to the bubble the arc can touch (chains).
 *  4. Pumpkins: every plan's path (skate + arc) is checked against the predicted pumpkin path (world.pumpkinAt);
 *     unsafe plans are dropped; with no safe plan she moves to the nearest safe spot. A less skilled bot
 *     overlooks some pumpkins and reacts later, aims with noise and mistimes jumps a little.
 *  5. Idle: wait near the middle of the vents.
 */
(function (TFT) {
  'use strict';

  var MAG_BONUS = 60;        // utility points for a magnet bubble (7 s of magnet ≈ several pops)

  function Bot(world, opts) {
    opts = opts || {};
    this.world = world;
    this.skill = opts.skill !== undefined ? Math.max(0, Math.min(1, opts.skill)) : 0.8;
    this.rng = new TFT.RNG(opts.seed !== undefined ? opts.seed : 99);
    this.enabled = true;
    this.stats = { decisions: 0, pops: 0, airPops: 0, chains: 0, bestChain: 0, escapes: 0, bonks: 0, jumps: 0, magnets: 0, levels: 0, deaths: 0, maxLevel: 0 };
    this._tracks = null;     // magnet-on predictions for this decision: id → world.bubbleTrack()
    this._wait = 0; this._tx = null; this._noise = 0; this._last = null;
    this._jumpAt = null; this._seen = {}; this._seenN = 0;
    this.plan = null;        // debug: { kind, id, x, t, jumpAt }
  }

  Bot.prototype._sync = function () {
    var w = this.world, l = this._last, s = this.stats;
    if (l && l.world === w && w.time >= l.time) {
      s.pops += Math.max(0, w.popsTotal - l.p);
      s.airPops += Math.max(0, w.airPops - l.a);
      s.escapes += Math.max(0, w.escaped - l.e);
      s.bonks += Math.max(0, w.bonks - l.b);
      s.jumps += Math.max(0, w.jumps - l.j);
      s.magnets += Math.max(0, (w.magnets || 0) - l.m);
      s.levels += Math.max(0, w.levelsCleared - l.lv);
      if (w.chain >= 2 && l.chain < 2) s.chains++;
      if (w.state === 'dead' && l.state !== 'dead') s.deaths++;
    }
    s.bestChain = Math.max(s.bestChain, w.bestChain || 0);
    s.maxLevel = Math.max(s.maxLevel, w.level);
    this._last = { world: w, time: w.time, p: w.popsTotal, a: w.airPops, e: w.escaped, b: w.bonks, j: w.jumps, m: w.magnets || 0, lv: w.levelsCleared, chain: w.chain, state: w.state };
  };

  // a less skilled player overlooks some pumpkins (decided once per pumpkin)
  Bot.prototype._sees = function (it) {
    if (this._seen[it.id] === undefined) {
      if (++this._seenN > 256) { this._seen = {}; this._seenN = 0; }
      this._seen[it.id] = !this.rng.chance((1 - this.skill) * 0.35);
    }
    return this._seen[it.id];
  };

  /* Otter x after τ s skating from x0 toward tx at speed v (after a reaction delay). */
  function moveX(x0, tx, v, tau) {
    var d = tx - x0, m = v * Math.max(0, tau);
    return Math.abs(d) <= m ? tx : x0 + (d > 0 ? m : -m);
  }

  /* Is a path safe from pumpkins?  path(τ) → {x, y}; checks τ ∈ [0, T]. */
  Bot.prototype._safe = function (pebs, path, T, pad) { return this._clear(pebs, path, T) >= pad; };
  /* smallest (distance − hit distance) between the path and any seen pumpkin over τ ∈ [0, T] */
  Bot.prototype._clear = function (pebs, path, T) {
    var w = this.world, c = w.cfg, lim = c.pumpkinR + c.otterBallR * c.pumpkinHitK, m = 1e9;
    if (w.otter.invuln > 0.4 || !pebs.length) return m;
    for (var tau = 0; tau <= T; tau += 0.05) {
      var p = path(tau);
      for (var k = 0; k < pebs.length; k++) {
        var it = pebs[k];
        if (tau > it._tl) continue;
        var q = w.pumpkinAt(it, tau), dx = q.x - p.x, dy = q.y - p.y, d = Math.sqrt(dx * dx + dy * dy) - lim;
        if (d < m) m = d;
      }
    }
    return m;
  };

  /* bubble position τ s from now: the magnet track when there is one, else the closed form */
  Bot.prototype._at = function (it, tau) {
    var tr = this._tracks && this._tracks[it.id];
    if (!tr) return this.world.bubbleAt(it, tau);
    var u = tau / tr.dt, k = Math.floor(u), n = tr.xs.length - 1;
    if (k >= n) {                                        // past the end of the track: carry on rising from its end
      var e = n * tr.dt;
      return { x: tr.xs[n], y: tr.ys[n] - this.world._info.rise * (tau - e) };
    }
    var f = u - k;
    return { x: tr.xs[k] + (tr.xs[k + 1] - tr.xs[k]) * f, y: tr.ys[k] + (tr.ys[k + 1] - tr.ys[k]) * f };
  };
  Bot.prototype._escIn = function (it) {
    var tr = this._tracks && this._tracks[it.id], w = this.world;
    if (!tr) return w.bubbleEscapeIn(it);
    for (var k = 0; k < tr.ys.length; k++) if (tr.ys[k] < w.cfg.escapeY) return k * tr.dt;
    var n = tr.ys.length - 1;
    return n * tr.dt + Math.max(0, tr.ys[n] - w.cfg.escapeY) / w._info.rise;
  };
  /* magnet on: predict every firefly bubble near the field with the world's own pull model */
  Bot.prototype._buildTracks = function () {
    var w = this.world, M = w.magnet, s = w.otter, c = w.cfg;
    this._tracks = null;
    if (!M || !(M.t > 0) || !w.bubbleTrack) return;
    var x0 = s.x, y0 = s.y, vy0 = s.vy, air = s.air, g = c.gravity, rest = c.otterRestY;
    var at = function (tau) {
      if (!air) return { x: x0, y: rest };
      var y = y0 + vy0 * tau + 0.5 * g * tau * tau;
      return { x: x0, y: y > rest ? rest : y };
    };
    this._tracks = {};
    for (var i = 0; i < w.items.length; i++) {
      var it = w.items[i];
      if (it.kind !== 'firefly' || (it.state !== 'rise' && it.state !== 'puff')) continue;
      if (Math.abs(it.x - s.x) > M.r + 150) continue;
      this._tracks[it.id] = w.bubbleTrack(it, 4.6, 1 / 30, at);
    }
  };

  Bot.prototype._decide = function () {
    var w = this.world, c = w.cfg, s = w.otter, sk = this.skill, i, it, k;
    this.stats.decisions++;
    var notice = (1 - sk) * 0.5, react = 0.06 + (1 - sk) * 0.35;
    var v = c.maxSpeed * (0.8 + 0.1 * sk), reachG = c.bubbleR + c.otterR - 8, reachA = c.bubbleR + c.otterBallR - 8;
    var rest = c.otterRestY, g = c.gravity, J = c.jumpV, mult = w.mult;
    var bubbles = [], pebs = [], self = this;
    this._buildTracks();
    var magOn = w.magnet && w.magnet.t > 0;
    for (i = 0; i < w.items.length; i++) {
      it = w.items[i];
      if (it.kind === 'pumpkin') {
        if (it.state === 'fall' && !it.harmless && this._sees(it) && it.t >= notice * 0.6) {
          it._tl = w.pumpkinTimeTo(it, rest + 30); pebs.push(it);
        }
        continue;
      }
      var age = it.state === 'puff' ? it.t : it.state === 'rise' ? it._puff + it.t : -1;
      if (age < notice) continue;
      bubbles.push(it);
    }
    // patience: a skilled player waits for high pops (×2, ×3) when nothing is urgent; a weak one grabs low ones
    var pad = 6 + 10 * sk, plans = [], patience = 0.6 + 1.8 * sk, jumpK = 0.6 + 0.4 * sk;
    var playing = w.state === 'playing' || w.state === 'ready';
    var mid = 0; for (i = 0; i < w.vents.length; i++) mid += w.vents[i].x; mid = w.vents.length ? mid / w.vents.length : 480;

    if (s.air) {
      // ---- in the air: which bubble can the remaining arc touch? ----
      var best = null, bestU = -1;
      var vyNow = s.vy, yNow = s.y;
      for (i = 0; i < bubbles.length; i++) {
        it = bubbles[i];
        if (it.state !== 'rise') continue;
        for (var ta = 0; ta <= 1.6; ta += 1 / 30) {
          var hy = yNow + vyNow * ta + 0.5 * g * ta * ta;
          if (hy > rest) break;
          var bp = this._at(it, ta);
          if (Math.abs(bp.y - hy) > reachA) continue;
          var hx = moveX(s.x, bp.x, c.maxSpeed * 0.8, ta - 0.05);
          if (Math.abs(hx - bp.x) > reachA * 0.8) continue;
          var tier = bp.y > c.tierY[0] ? 1 : bp.y > c.tierY[1] ? 2 : 3;
          var u = (tier * 10 + (it.kind === 'magnet' ? MAG_BONUS : 0) + 10 * w.chain) / (ta + 0.4);
          if (u > bestU && this._safe(pebs, this._airPath(bp.x, react * 0.5), 1.6, pad)) { bestU = u; best = { kind: 'air', id: it.id, x: bp.x, t: ta }; }
          break;
        }
      }
      this.plan = best;
      this._jumpAt = null;
      var txA = best ? best.x : s.x;
      if (!best) {   // nothing up here: drift toward the next ground plan (the middle of the vents), safely
        var wantA = s.x + (mid - s.x) * 0.3, bdA = 1e9;
        txA = wantA;
        for (k = -8; k <= 8; k++) {
          var xa = Math.max(c.xMin, Math.min(c.xMax, wantA + k * 45));
          if (Math.abs(xa - wantA) < bdA && this._safe(pebs, this._airPath(xa, react * 0.5), 1.6, pad)) { bdA = Math.abs(xa - wantA); txA = xa; }
        }
      }
      this._setTarget(txA);
      return;
    }

    // ---- on the floor ----
    for (i = 0; i < bubbles.length; i++) {
      it = bubbles[i];
      var esc = this._escIn(it), wait = it.state === 'puff' ? Math.max(0, it._puff - it.t) : 0;
      var magB = it.kind === 'magnet' ? MAG_BONUS : 0;
      var rescue = 0;
      // ground plan: be under it while it is still low
      var tLow = 0, lowEnd = -1;
      for (tLow = wait; tLow < 4; tLow += 0.05) { if (this._at(it, tLow).y < rest - reachG * 0.85) break; lowEnd = tLow; }
      if (lowEnd >= 0) {
        var p0 = this._at(it, Math.max(wait, Math.min(lowEnd, wait + 0.2)));
        var arrive = react + Math.abs(p0.x - s.x) / v;
        if (arrive <= lowEnd) {
          var tHit = Math.max(arrive, wait);
          rescue = esc < 2.5 ? 8 : 0;
          plans.push({ kind: 'ground', id: it.id, x: this._at(it, tHit).x, t: tHit, jumpAt: null,
            u: (10 * mult + magB + rescue) / (tHit + patience), it: it });
        }
      }
      // jump plans
      var bestJ = null;
      // a jump already committed to keeps its hit time (re-planning would postpone it forever) and has already reacted
      var mine = this.plan && this.plan.kind === 'jump' && this.plan.id === it.id && this.plan.hitAt > w.time;
      var reactJ = mine ? 0 : react, tb0 = Math.max(wait, reactJ + 0.15), tb1 = Math.min(esc, 4.5), tbStep = 0.08;
      if (mine) { tb0 = this.plan.hitAt - w.time; tb1 = tb0 + 1e-6; tbStep = 1; }
      for (var tb = tb0; tb < tb1; tb += tbStep) {
        var b = this._at(it, tb), dy = rest - b.y;
        if (dy < reachG * 0.85) continue;                     // still low: ground plan
        var tau;
        var disc = J * J - 2 * g * dy;
        if (disc >= 0) tau = (J - Math.sqrt(disc)) / g;
        else if (dy - J * J / (2 * g) < reachA * 0.8) tau = J / g;   // at the apex, her body (a ball) reaches it
        else break;                                            // too high (and only getting higher)
        var jt = tb - tau;
        if (jt < reactJ) continue;
        if (Math.abs(b.x - s.x) > v * (tb - reactJ) + reachA * 0.5) continue;
        var tierJ = b.y > c.tierY[0] ? 1 : b.y > c.tierY[1] ? 2 : 3;
        // chain potential: other bubbles a pop-bounce can reach from here
        var chainB = 0;
        if (tierJ >= 2) for (k = 0; k < bubbles.length; k++) {
          var o = bubbles[k]; if (o === it || o.state !== 'rise') continue;
          var op = this._at(o, tb + 0.4);
          if (Math.abs(op.x - b.x) < 130 && op.y < b.y + 40 && op.y > b.y - 120) chainB += 12;
          // magnet on: bubbles in the field follow her up, so the whole cloud is chain material
          else if (magOn && w.magnet.t > tb + 0.5 && Math.hypot(op.x - b.x, op.y - b.y) < w.magnet.r * 0.7) chainB += 10;
        }
        rescue = esc - tb < 1.5 ? 8 : 0;
        var uJ = (10 * tierJ * mult + magB + chainB * sk + rescue) / (tb + patience) * jumpK;
        if (mine) uJ *= 1.25;                                  // commitment: no dithering between plans
        if (!bestJ || uJ > bestJ.u) bestJ = { kind: 'jump', id: it.id, x: b.x, t: tb, jumpAt: jt, u: uJ, it: it };
      }
      if (bestJ) plans.push(bestJ);
    }
    // magnet on: jump into the gathering cloud when the joint simulation says it beats waiting on the floor
    if (magOn && playing) {
      var keepC = this.plan && this.plan.kind === 'cloud' && this.plan.jumpAbs > w.time;
      var base = this._cloudSim(1e9), bestC = null;
      var jts = keepC ? [this.plan.jumpAbs - w.time] : [react, react + 0.2, react + 0.4, react + 0.7, react + 1.0];
      for (k = 0; k < jts.length; k++) {
        var pc = this._cloudSim(jts[k]);
        if (!bestC || pc > bestC.pts) bestC = { pts: pc, jt: jts[k] };
      }
      if (bestC && bestC.pts > base * (keepC ? 1.0 : 1.15) + 5)
        plans.push({ kind: 'cloud', id: -1, x: s.x, t: bestC.jt + 0.4, jumpAt: bestC.jt, u: 1e6 + bestC.pts, it: null });
    }
    plans.sort(function (a, b) { return b.u - a.u; });
    var chosen = null;
    for (i = 0; i < plans.length && i < 8; i++) {
      var P = plans[i];
      P.wx = null; P.wUntil = 0;
      if (P.kind === 'jump') {
        // wait beside its path while it is still low enough to pop from the floor, step under it just in time
        var bn = P.it.state === 'puff' ? { x: P.it.x, y: c.ventY } : P.it;
        var lowNow = bn.y > rest - (c.bubbleR + c.otterR) - 6, side = s.x >= bn.x ? 1 : -1, off = c.bubbleR + c.otterR + 20;
        var need = (Math.abs(P.x - bn.x) + off) / v + 0.15;
        if (lowNow && P.jumpAt > need) {
          P.wx = bn.x + side * off;
          if (P.wx < c.xMin || P.wx > c.xMax) P.wx = bn.x - side * off;
          P.wUntil = P.jumpAt - need;
        }
      }
      var path = this._path(P, react, v);
      // a jump is checked over its whole arc (she cannot stop in the air)
      var T = P.kind === 'jump' ? Math.min(3.2, P.jumpAt + 2 * J / g + 0.1) : Math.min(2.6, P.t + 0.4);
      if (this._safe(pebs, path, T, pad)) { chosen = P; break; }
    }
    if (chosen) {
      var keep = this.plan && this.plan.kind === chosen.kind && (chosen.kind === 'jump' || chosen.kind === 'cloud') && this.plan.id === chosen.id;
      if (!keep) this._jerr = (this.rng.next() * 2 - 1) * (1 - sk) * 0.08;     // timing error, once per jump
      this.plan = { kind: chosen.kind, id: chosen.id, x: chosen.x, t: chosen.t, jumpAt: chosen.jumpAt, hitAt: w.time + chosen.t,
        jumpAbs: chosen.jumpAt !== null ? w.time + chosen.jumpAt : null };
      this._jumpAt = chosen.jumpAt !== null ? w.time + chosen.jumpAt + (this._jerr || 0) : null;
      this._setTarget(chosen.wx !== null ? chosen.wx : chosen.x, true);
      return;
    }
    this.plan = null; this._jumpAt = null;
    // idle / dodge: the nearest safe spot to the middle of the vents
    var want = s.x + (mid - s.x) * 0.5, bestX = null, bestD = 1e9, maxC = -1e9, maxX = want;
    for (k = -12; k <= 12; k++) {
      var xx = Math.max(c.xMin, Math.min(c.xMax, want + k * 40));
      var cl = this._clear(pebs, function (tau) { return { x: moveX(s.x, xx, v, tau - react), y: rest }; }, 2.6);
      if (cl >= pad + 6 && Math.abs(xx - want) < bestD) { bestD = Math.abs(xx - want); bestX = xx; }
      if (cl > maxC) { maxC = cl; maxX = xx; }
    }
    this._setTarget(bestX !== null ? bestX : maxX, false);
  };

  /* Magnet on, Tilly on the floor at x: points the next ≈ 3 s bring if she jumps in `jt` s (1e9 = stays on the floor).
   * Joint forward simulation of her arc (with the pop bounce) and the pulled bubbles (the world's own magnet model). */
  Bot.prototype._cloudSim = function (jt) {
    var w = this.world, c = w.cfg, s = w.otter, M = w.magnet, dt = 1 / 30;
    var horizon = Math.min(M.t + 0.4, 3.2), rest = c.otterRestY, g = c.gravity;
    var B = [], i, it, acc = [0, 0, 0, 0], v = [0, 0];
    for (i = 0; i < w.items.length; i++) {
      it = w.items[i];
      if (it.kind !== 'firefly' || (it.state !== 'rise' && it.state !== 'puff')) continue;
      if (Math.abs(it.x - s.x) > M.r + 100) continue;
      B.push({ x: it.x, y: it.y, vx: it.vx, vy: it.vy, sw: it._sw, k: it._k, buoy: it._vR * it._k, R: it._R,
        wait: it.state === 'puff' ? Math.max(0, it._puff - it.t) : 0, evx: it._evx, done: false });
    }
    if (!B.length) return 0;
    var hx = s.x, hy = rest, vy = 0, air = false, jumped = false, chain = 0, combo = w.combo, pts = 0, th = c.multThresholds;
    var lo = c.xMin - c.wallPad, hi = c.xMax + c.wallPad;
    for (var t = dt; t <= horizon; t += dt) {
      if (!air && !jumped && t >= jt) { air = true; jumped = true; vy = -c.jumpV; }
      if (air) {
        var vy0 = vy; vy += g * dt; hy += 0.5 * (vy0 + vy) * dt;
        if (hy < c.ceilY) { hy = c.ceilY; if (vy < 0) vy = 0; }
        if (hy >= rest) { hy = rest; vy = 0; air = false; chain = 0; }
      }
      var hr = air ? c.otterBallR : c.otterR;
      for (i = 0; i < B.length; i++) {
        var b = B[i];
        if (b.done) continue;
        if (t <= b.wait) continue;
        if (t - dt < b.wait) { b.vx = b.evx; b.vy = -c.emergeV; }
        acc[0] = -c.dragX * b.vx; acc[1] = -b.buoy - b.k * b.vy;
        if (b.x < lo) acc[0] += c.wallK * (lo - b.x); else if (b.x > hi) acc[0] += c.wallK * (hi - b.x);
        var d = M.t > t ? w._magnetForce(b.x, b.y, b.vx, b.vy, hx, hy, b.buoy, b.R + hr, acc) : -1;
        v[0] = b.vx + acc[0] * dt; v[1] = b.vy + acc[1] * dt;
        if (d >= 0) w._magnetCap(v, acc[2], acc[3], d, b.R + hr);
        b.vx = v[0]; b.vy = v[1]; b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.y < c.escapeY) { b.done = true; combo = 0; continue; }
        var dx = b.x - hx, dy = b.y - hy;
        if (dx * dx + dy * dy < (b.R + hr) * (b.R + hr)) {
          b.done = true; combo++;
          var m = 1; for (var q = th.length - 1; q >= 0; q--) if (combo >= th[q]) { m = q + 1; break; }
          var tier = b.y > c.tierY[0] ? 1 : b.y > c.tierY[1] ? 2 : 3;
          if (air) { chain++; if (vy > -c.popBounce) vy = -c.popBounce; }
          pts += c.basePoints * tier * m + (air ? c.chainPoints * Math.max(0, chain - 1) : 0);
        }
      }
    }
    return pts;
  };

  /* the rest of the current arc while steering to tx (air control: a bit slower than skating) */
  Bot.prototype._airPath = function (tx, react) {
    var w = this.world, c = w.cfg, s = w.otter, x0 = s.x, y0 = s.y, vy0 = s.vy, g = c.gravity, rest = c.otterRestY, v = c.maxSpeed * 0.75;
    return function (tau) {
      var y = y0 + vy0 * tau + 0.5 * g * tau * tau;
      return { x: moveX(x0, tx, v, tau - react), y: y > rest ? rest : y };
    };
  };

  Bot.prototype._path = function (P, react, v) {
    var w = this.world, c = w.cfg, s = w.otter, x0 = s.x, rest = c.otterRestY, g = c.gravity, J = c.jumpV;
    var wx = P.wx, wu = P.wUntil;
    return function (tau) {
      var x, y = rest;
      if (wx === null || wx === undefined) x = moveX(x0, P.x, v, tau - react);
      else if (tau <= wu) x = moveX(x0, wx, v, tau - react);
      else x = moveX(moveX(x0, wx, v, wu - react), P.x, v, tau - wu);
      if (P.jumpAt !== null && tau > P.jumpAt) {
        var ta = tau - P.jumpAt;
        y = rest - J * ta + 0.5 * g * ta * ta;
        if (y > rest) y = rest;
      }
      return { x: x, y: y };
    };
  };

  Bot.prototype._setTarget = function (tx, refreshNoise) {
    var w = this.world, c = w.cfg, sk = this.skill;
    if (sk < 1) {
      if (refreshNoise || Math.abs(this._noise) < 1e-9) this._noise += (this.rng.gauss() * 22 * (1 - sk) - this._noise) * 0.35;
      tx += this._noise;
    }
    this._tx = Math.max(c.xMin, Math.min(c.xMax, tx));
  };

  Bot.prototype.step = function (dt) {
    var w = this.world;
    this._sync();
    if (!this.enabled) return;
    if (w.state === 'dead') { w.setTarget(null); w.setMove(0); this._wait = 0; this._jumpAt = null; return; }
    this._wait -= dt;
    if (this._wait <= 0) {
      this._decide();
      this._wait = 0.05 + (1 - this.skill) * 0.15 + this.rng.range(0, 0.02 + (1 - this.skill) * 0.08);
    }
    if (this._jumpAt !== null && w.time >= this._jumpAt && !w.otter.air) { w.action(); this._jumpAt = null; }
    w.setMove(0);
    w.setTarget(this._tx);
  };

  TFT.Bot = Bot;
})(window.TFT = window.TFT || {});
