#!/usr/bin/env node
// Quill's Toy Tower — per-floor pacing + gravity fairness sweep (REPORT-ONLY: never edits game/js).
// Every cell starts a fresh game ON that floor (level = zone, loop 0) and stops when the floor is cleared (or the cap).
// Compares named CONFIG/gravity variants side by side, so the twist's cost can be read directly:
//   flat   = World.GRAVITY [1,1,1,1]        (the fork without the twist: the control)
//   noComp = the real gravities, UP_GRAV_K 0 (the twist with no fairness help)
//   base   = the shipped CONFIG (real gravities + UP_GRAV_K)
// Run from projects/daily-game/hedgehog-toy-tower:
//   node tests/sim/floors.js                 → flat noComp base
//   node tests/sim/floors.js base k08        → chosen variants      (--quick = ¼ seeds)
'use strict';
const H = require('./harness');
const { pct, mean, f0, f1 } = H;

const VARIANTS = {
  flat: { WORLD_GRAVITY: [1, 1, 1, 1] },
  noComp: { UP_GRAV_K: 0 },
  base: null,
  k04: { UP_GRAV_K: 0.4 },
  k06: { UP_GRAV_K: 0.6 },
  k08: { UP_GRAV_K: 0.8 },
  k10: { UP_GRAV_K: 1.0 },
  // pacing candidates (aim ≈ 45–90 s per floor). Measured 2026-12-13: spawn interval / fireflyP barely move the clear
  // time (pops are gated by maxUp and up time); only the coin goal does → recommendation, not shipped (DESIGN fixes 15).
  pA: { DIFFICULTY: { normal: { interval: 2.1 }, hard: { interval: 1.55 } } },
  pB: { DIFFICULTY: { normal: { fireflyP: 0.52 }, hard: { fireflyP: 0.45 } } },
  goal18: { LEVEL_GOAL: 18 },
  goal20: { LEVEL_GOAL: 20 },
};
const QUICK = process.argv.includes('--quick');
const N = QUICK ? 40 : 160;
const MODELS = [['kid3'], ['kid4'], ['kid5'], ['parent'], ['bot', 0.5]];
const DIFFS = ['easy', 'normal', 'hard'];

function floorCell(Z, model, skill, diff, zone) {
  const times = []; let ok = 0, lost = 0;
  for (let s = 1; s <= N; s++) {
    const r = H.run(Z, { model, skill, diff, seed: 5000 + s, level: zone, stopAtLevel: zone + 1, cap: 300 });
    if (r.level > zone) { ok++; times.push(r.levelTimes[0]); }
    lost += r.leavesLost;
  }
  return { rate: ok / N, p50: pct(times, 0.5), p10: pct(times, 0.1), p90: pct(times, 0.9), mean: mean(times), lost: lost / N };
}

function sweep(name) {
  const Z = H.load(VARIANTS[name]);
  const out = {};
  for (const d of DIFFS) for (const [m, sk] of MODELS) for (let z = 0; z < 4; z++) out[[d, m + (sk ? ' ' + sk : ''), z]] = floorCell(Z, m, sk, d, z);
  return out;
}

const which = process.argv.slice(2).filter(a => !a.startsWith('--'));
const names = which.length ? which : ['flat', 'noComp', 'base'];
const t0 = Date.now();
const res = {}; for (const n of names) res[n] = sweep(n);
const lab = (m, sk) => m + (sk ? ' ' + sk : '');
const G = ['1×', '0.7×', '1.3×', '0.5×'];
console.log(`\nPer-floor clear time p50 (s) / cleared % / hearts lost per floor — N = ${N} seeds, 300 s cap; ${((Date.now() - t0) / 1000).toFixed(0)} s CPU`);
for (const d of DIFFS) {
  console.log(`\n**${d}**\n`);
  console.log('| player | variant | ' + [0, 1, 2, 3].map(z => `F${z + 1} ${G[z]}`).join(' | ') + ' | slowest/fastest floor |');
  console.log('|---|---|' + '---|'.repeat(4) + '---|');
  for (const [m, sk] of MODELS) for (const n of names) {
    const cs = [0, 1, 2, 3].map(z => res[n][[d, lab(m, sk), z]]);
    const ps = cs.map(c => c.p50);
    console.log(`| ${lab(m, sk)} | ${n} | ` + cs.map(c => `${f0(c.p50)} / ${f0(100 * c.rate)}% / ${f1(c.lost)}`).join(' | ') + ` | ${f1(Math.max(...ps) / Math.min(...ps))} |`);
  }
}
if (res.flat) {
  console.log('\nGravity cost vs the flat control on the SAME floor: Δ cleared (points of %) / Δ hearts lost per floor / time ratio (1.00 = no cost)\n');
  console.log('| diff | player | variant | F2 0.7× | F3 1.3× | F4 0.5× |'); console.log('|---|---|---|---|---|---|');
  const sum = {};
  for (const d of DIFFS) for (const [m, sk] of MODELS) for (const n of names) {
    if (n === 'flat') continue;
    const cellTxt = z => {
      const a = res[n][[d, lab(m, sk), z]], b = res.flat[[d, lab(m, sk), z]];
      const k = n + z; sum[k] = sum[k] || { dc: 0, dl: 0, n: 0 }; sum[k].dc += a.rate - b.rate; sum[k].dl += a.lost - b.lost; sum[k].n++;
      return `${(100 * (a.rate - b.rate) >= 0 ? '+' : '') + f0(100 * (a.rate - b.rate))} / ${(a.lost - b.lost >= 0 ? '+' : '') + f1(a.lost - b.lost)} / ${isFinite(a.p50 / b.p50) ? (a.p50 / b.p50).toFixed(2) : '–'}`;
    };
    console.log(`| ${d} | ${lab(m, sk)} | ${n} | ${[1, 2, 3].map(cellTxt).join(' | ')} |`);
  }
  console.log('\nMean over all players and difficulties: Δ cleared %-points / Δ hearts lost\n');
  console.log('| variant | F2 0.7× | F3 1.3× | F4 0.5× |'); console.log('|---|---|---|---|');
  for (const n of names) if (n !== 'flat') console.log(`| ${n} | ` + [1, 2, 3].map(z => { const q = sum[n + z]; return `${(100 * q.dc / q.n).toFixed(1)} / ${(q.dl / q.n).toFixed(2)}`; }).join(' | ') + ' |');
}
