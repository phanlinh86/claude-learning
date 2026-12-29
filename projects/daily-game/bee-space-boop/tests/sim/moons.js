#!/usr/bin/env node
// Hum's Cupcake Moons — growth + pacing sweep (REPORT-ONLY: never edits game/js). Tunes the twist (DESIGN §4b).
// For each player model × difficulty × CONFIG variant, full games from moon 1 (600 s cap) report:
//   moon 1 cleared %, moons cleared p50, survival p50, hearts lost per moon, and WHEN Hum reaches size 3 and size 5
//   (as "moon progress": 1.5 = halfway through moon 2; and in seconds), plus Big Buzz catches per game.
// Aim (DESIGN brief): size 3 ≈ the middle of moon 1–2, size 5 ≈ moon 3 for a decent player; moon 1 on Easy easy for a 4-year-old.
// Run from projects/daily-game/bee-space-boop:
//   node tests/sim/moons.js                 → base only           (--quick = ¼ seeds)
//   node tests/sim/moons.js base g4 g6      → named variants side by side
'use strict';
const H = require('./harness');
const { pct, mean, f0, f1 } = H;

const VARIANTS = {
  base: null,
  g4: { GROW_EVERY: 4 },
  g6: { GROW_EVERY: 6 },
  g7: { GROW_EVERY: 7 },
  noBuzzGrow: { BUZZ_GROWS: false },
  g4noBuzz: { GROW_EVERY: 4, BUZZ_GROWS: false },
  noSlow: { SIZE_SLOW: 0 },
  slow12: { SIZE_SLOW: 0.12 },
};
const QUICK = process.argv.includes('--quick');
const N = QUICK ? 40 : 160;
const MODELS = [['kid3'], ['kid4'], ['kid5'], ['parent'], ['bot', 0.3], ['bot', 0.5], ['bot', 0.8]];
const DIFFS = ['easy', 'normal', 'hard'];

function cell(Z, model, skill, diff) {
  const rs = [];
  for (let s = 1; s <= N; s++) rs.push(H.run(Z, { model, skill, diff, seed: 9000 + s, cap: 600 }));
  const at = k => rs.filter(r => r.sizeAt[k]);
  return {
    l0: rs.filter(r => r.level >= 1).length / N,
    levels: pct(rs.map(r => r.level), 0.5),
    surv: pct(rs.map(r => r.t), 0.5),
    lostPerMoon: mean(rs.map(r => r.leavesLost / Math.max(1, r.level + 1))),
    r3: at(3).length / N, m3: pct(at(3).map(r => r.sizeAt[3].moon), 0.5), t3: pct(at(3).map(r => r.sizeAt[3].t), 0.5),
    r5: at(5).length / N, m5: pct(at(5).map(r => r.sizeAt[5].moon), 0.5), t5: pct(at(5).map(r => r.sizeAt[5].t), 0.5),
    buzz: mean(rs.map(r => r.buzzes)), endSize: pct(rs.map(r => r.size), 0.5),
  };
}

const which = process.argv.slice(2).filter(a => !a.startsWith('--'));
const names = which.length ? which : ['base'];
const t0 = Date.now();
const lab = (m, sk) => m + (sk !== undefined ? ' ' + sk : '');
console.log(`\nFull games from moon 1, 600 s cap, N = ${N} seeds per cell. size@ = moon progress (1.5 = halfway through moon 2) p50 / seconds p50 / share of games that got there`);
for (const d of DIFFS) {
  console.log(`\n**${d}**\n`);
  console.log('| player | variant | moon 1 cleared | moons p50 | survival p50 s | hearts lost/moon | size 3 @ moon / s / reached | size 5 @ moon / s / reached | end size p50 | Big Buzz catches/game |');
  console.log('|---|---|---|---|---|---|---|---|---|---|');
  for (const [m, sk] of MODELS) for (const n of names) {
    const c = cell(H.load(VARIANTS[n]), m, sk, d);
    console.log(`| ${lab(m, sk)} | ${n} | ${f0(100 * c.l0)}% | ${c.levels} | ${f0(c.surv)} | ${f1(c.lostPerMoon)} | ${f1(c.m3)} / ${f0(c.t3)} / ${f0(100 * c.r3)}% | ${f1(c.m5)} / ${f0(c.t5)} / ${f0(100 * c.r5)}% | ${c.endSize} | ${f1(c.buzz)} |`);
  }
}
console.log(`\n_${((Date.now() - t0) / 1000).toFixed(0)} s CPU_`);
