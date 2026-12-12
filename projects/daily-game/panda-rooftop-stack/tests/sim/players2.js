// Extra player models for the 2026-12-12 high-speed playtest (tests/sim/playtest.js). Report-only.
// Each model: { name, stats, attach?(w), step(dt, w, t) } and taps through world.drop() (the real input path).
'use strict';
const M = Math;
const P = require('./players');

/** Replay a release now (plain fall, same integrator as predictLanding) → does the box touch a floating magnet? */
function releaseCatchesMagnet(w) {
  const c = w.held; if (!c) return false;
  const mags = (w.magnetList || []).filter(m => m.state === 'float');
  if (!mags.length) return false;
  const top = w._top(), P0 = w.planet, h = w.constructor.CONFIG.step, K = w.constructor.CONFIG.apples, u = w.layout.unit;
  const b = { x: c.x, y: c.y, vx: P0.inherit * w.saucer.vx, vy: 0 };
  let tt = 0;
  for (let n = 0; n < 4000; n++) {
    const prevBottom = b.y + c.h / 2;
    w._ballistic(b, h); tt += h;
    for (const m of mags) {
      const my = m.baseY + K.bob * u * M.sin(m.ph + (m.t + tt) * K.bobW);
      const nx = M.max(b.x - c.w / 2, M.min(m.x, b.x + c.w / 2)), ny = M.max(b.y - c.h / 2, M.min(my, b.y + c.h / 2));
      if ((m.x - nx) ** 2 + (my - ny) ** 2 <= m.r * m.r) return true;
    }
    if (prevBottom <= top.y + 1e-9 && b.y + c.h / 2 >= top.y) return false;
  }
  return false;
}

/**
 * "Magnet hunter" (the player who plays for the magnet): an adult whose only goal is the magnet.
 *  - magnet floating → waits (frame-perfect oracle, patience s) for a release that catches it AND stays (ok);
 *  - magnet charges  → doesn't bother aiming: taps at a random moment of the swing (lazy), trusting the pull;
 *  - otherwise       → casual adult timing.
 */
function magnetHunter(TCS, seed, o) {
  o = o || {};
  const patience = o.patience === undefined ? 8 : o.patience;
  const rng = new TCS.RNG(seed * 41 + 9);
  const adult = P.adultPlayer(TCS, seed);
  const stats = { taps: 0, hunts: 0, huntHits: 0, lazy: 0 };
  let crate = null, tw = 0, lazyT = -1;
  return {
    name: 'magnetHunter', stats,
    step(dt, w, t) {
      if (w.phase !== 'swing' || !w.held) { crate = null; adult.step(dt, w, t); return; }
      if (crate !== w.held) {
        crate = w.held; tw = 0; lazyT = -1;
        if (w.magnet.charges > 0) lazyT = rng.range(0.25, 0.25 + 2 * M.PI / w.planet.swingW);
      }
      tw += dt;
      if (lazyT >= 0) { if (tw >= lazyT) { stats.taps++; stats.lazy++; w.drop(); crate = null; } return; }
      const floating = (w.magnetList || []).some(m => m.state === 'float');
      if (floating && tw < patience) {
        const p = w.predictLanding();
        if (p && p.ok && releaseCatchesMagnet(w)) { stats.taps++; stats.hunts++; w.drop(); crate = null; }
        return;
      }
      adult.step(dt, w, t);
    }
  };
}

/** "Magnet waiter": stalls on every box hoping a magnet shows up (up to `stall` s), then plays like the adult. */
function magnetWaiter(TCS, seed, o) {
  o = o || {}; const stall = o.stall === undefined ? 6 : o.stall;
  const adult = P.adultPlayer(TCS, seed);
  const stats = { stalls: 0 };
  let crate = null, tw = 0;
  return {
    name: 'magnetWaiter', stats,
    step(dt, w, t) {
      if (w.phase === 'swing' && w.held) {
        if (crate !== w.held) { crate = w.held; tw = 0; }
        tw += dt;
        const floating = (w.magnetList || []).some(m => m.state === 'float');
        if (!floating && w.magnet.charges === 0 && tw < stall) { if (tw <= dt) stats.stalls++; return; }
      } else crate = null;
      adult.step(dt, w, t);
    }
  };
}

/** Uniform-random tapper (never looks): one tap at a uniformly random moment of each swing period. */
function randomTapper(TCS, seed) {
  const rng = new TCS.RNG(seed * 53 + 1); const stats = { taps: 0 };
  let crate = null, tw = 0, at = 0;
  return {
    name: 'random', stats,
    step(dt, w) {
      if (w.phase !== 'swing' || !w.held) { crate = null; return; }
      if (crate !== w.held) { crate = w.held; tw = 0; at = rng.range(0.2, 0.2 + 2 * M.PI / w.planet.swingW); }
      tw += dt; if (tw >= at) { stats.taps++; w.drop(); crate = null; }
    }
  };
}

module.exports = { magnetHunter, magnetWaiter, randomTapper, releaseCatchesMagnet };
