// High-speed playtest player models (report-only; never loaded by the game).
// Each model: make(world, rng, opts) → { step(dt) } called every frame BEFORE world.update(dt).
'use strict';

/** Good single-hop moments on platform A, as offsets τ (s) from now, sampled every 1/30 s until the
 *  edge + coyote. Plats are shifted by the scroll of the wait; the wind forecast is shifted by τ
 *  (aware) or the flight is simulated in calm air (unaware). Returns [{a, b}] intervals. */
function windows(w, A, aware) {
  const c = w.cfg, p = w.frog, S = { x: 0, y: 0, vx: 0, vy: 0, aimed: false };
  const out = []; let cur = null;
  let x = p.x, d = 0, tau = 0;
  const h = 1 / 30, orig = w.windAt, plats = w.plats;
  const saved = plats.map(P => P.x), ax = A.x;
  const fx = {};
  try {
    for (let i = 0; i < 120; i++) {
      // where are we τ from now?
      const edge = ax - d + A.halfW + c.footSlack;
      if (x > edge) break;                                   // walked off: coyote handled by the world
      for (let k = 0; k < plats.length; k++) plats[k].x = saved[k] - d;
      S.x = x; S.y = A.top; S.vx = 0; S.vy = -c.hopV; S.aimed = false;
      const t0 = tau;
      if (aware) w.windAt = function (t, o) { return orig.call(w, t + t0, o); };
      const r = w.simulate(S, aware ? { plats: true, exclude: A.id, maxT: 3 } : { plats: true, exclude: A.id, maxT: 3, wind: '' });
      w.windAt = orig;
      const good = !!(r && r.plat && r.plat.x > ax - d && Math.abs(r.relPlat) <= r.plat.halfW);
      if (good) { if (!cur) { cur = { a: tau, b: tau }; out.push(cur); } else cur.b = tau; } else cur = null;
      // advance τ
      const sm = aware ? orig.call(w, tau, fx).smul : 1;
      d += w.baseSpeed * sm * h;
      x += Math.max(-c.groundReturnMax, Math.min(c.groundReturnMax, (c.frogX - x) * c.groundReturn)) * h;
      tau += h;
    }
  } finally {
    for (let k = 0; k < plats.length; k++) plats[k].x = saved[k];
    w.windAt = orig;
  }
  return { wins: out, tEdge: tau };
}

/** Human-like timing player.
 *  jitter: uniform ± s around the middle of the best window; aware: P(uses the wind forecast);
 *  dbl: P(accidental double tap per platform); forget: P(forgets to tap for forgetMin..forgetMax s);
 *  save: 'kid' (taps when visibly falling below take-off, P = saveP) | 'adult' (sees the splash coming, P = saveP) */
function human(w, rng, o) {
  let plat = -2, tTap = 1e9, tOn = 0, tDbl = -1, airT = 0, saveAt = -1, savedThisFlight = false, takeoffY = 0;
  const st = { taps: 0, forgets: 0, dbls: 0, saves: 0 };
  function tap() { st.taps++; w.hop(); }
  return {
    stats: st,
    step(dt) {
      const p = w.frog;
      if (w.phase === 'ready') { tap(); return; }
      if (w.phase !== 'playing') return;
      if (tDbl >= 0) { tDbl -= dt; if (tDbl < 0) tap(); }
      if (p.onGround) {
        savedThisFlight = false; saveAt = -1;
        if (p.plat !== plat) {
          plat = p.plat; tOn = 0;
          const A = w.platById(plat);
          const aware = rng.next() < o.aware;
          const { wins, tEdge } = windows(w, A, aware);
          let best = null;
          for (const W of wins) if (!best || W.b - W.a > best.b - best.a) best = W;
          const ideal = best ? (best.a + best.b) / 2 : Math.max(0, tEdge - 0.1);
          tTap = Math.max(0, ideal + rng.range(-o.jitter, o.jitter) + (o.bias || 0));
          if (rng.next() < o.forget) { tTap += rng.range(o.forgetMin || 1, o.forgetMax || 2); st.forgets++; }
          if (rng.next() < o.dbl) { st.dbls++; tDbl = -2; }   // armed: fires after the hop
          else tDbl = -1;
        }
        tOn += dt;
        if (tOn >= tTap) {
          tTap = 1e9; takeoffY = p.y; tap();
          if (tDbl === -2) tDbl = rng.range(0.1, 0.3);
        }
        return;
      }
      // airborne
      plat = -2;
      if (p.rescue || savedThisFlight) return;
      if (tTap < 1e9) {                                       // walked off before the planned tap: it still comes
        tOn += dt;
        if (tOn >= tTap) { tTap = 1e9; tap(); if (tDbl === -2) tDbl = rng.range(0.1, 0.3); }
        return;
      }
      if (p.airHops !== 1) return;
      if (saveAt < 0) {
        let danger = false;
        if (o.save === 'kid') danger = p.vy > 0 && p.y > takeoffY + 40;
        else if (o.save === 'adult') {
          const r = w.simulate({ x: p.x, y: p.y, vx: p.vx, vy: p.vy, aimed: p.aimed }, { plats: true, maxT: 3 });
          danger = !!(r && r.splash);
        }
        if (danger) {
          if (rng.next() < o.saveP) saveAt = rng.range(o.react[0], o.react[1]);
          else savedThisFlight = true;
        }
      } else {
        saveAt -= dt;
        if (saveAt < 0) { savedThisFlight = true; st.saves++; tap(); }
      }
    }
  };
}

function spam(w, rng, o) {
  let t = 0; const st = { taps: 0 };
  return { stats: st, step(dt) { t -= dt; if (t <= 0) { t += o.period * (1 + rng.range(-o.wobble || 0, o.wobble || 0)); st.taps++; w.hop(); } } };
}

function idle(w) {
  let started = false; const st = { taps: 0 };
  return { stats: st, step() { if (!started) { started = true; st.taps++; w.hop(); } } };
}

const MODELS = {
  // a 4-year-old: knows roughly where to hop but taps ±0.25 s off, 12 % double taps, 7 % "forgets" 1–2 s,
  // sometimes taps again when visibly falling (late, 35 %), never reads the windsock
  kid4: (w, rng) => human(w, rng, { jitter: 0.25, aware: 0, dbl: 0.12, forget: 0.07, forgetMin: 1, forgetMax: 2, save: 'kid', saveP: 0.35, react: [0.2, 0.45] }),
  // a casual adult: ±0.08 s, reads the wind half the time, saves a bad hop 60 % of the time
  adult: (w, rng) => human(w, rng, { jitter: 0.08, aware: 0.5, dbl: 0.02, forget: 0.01, save: 'adult', saveP: 0.6, react: [0.2, 0.35] }),
  // sensitivity: a sloppier casual adult (±0.12 s)
  adult12: (w, rng) => human(w, rng, { jitter: 0.12, aware: 0.5, dbl: 0.03, forget: 0.02, save: 'adult', saveP: 0.5, react: [0.25, 0.4] }),
  adultW: (w, rng) => human(w, rng, { jitter: 0.08, aware: 1, dbl: 0.02, forget: 0.01, save: 'adult', saveP: 0.6, react: [0.2, 0.35] }),
  adultN: (w, rng) => human(w, rng, { jitter: 0.08, aware: 0, dbl: 0.02, forget: 0.01, save: 'adult', saveP: 0.6, react: [0.2, 0.35] }),
  spam15: (w, rng) => spam(w, rng, { period: 0.15 }),
  spam30: (w, rng) => spam(w, rng, { period: 0.30, wobble: 0.1 }),
  rhythm60: (w, rng) => spam(w, rng, { period: 0.60, wobble: 0.05 }),
  idle: (w) => idle(w)
};

module.exports = { MODELS, windows };
