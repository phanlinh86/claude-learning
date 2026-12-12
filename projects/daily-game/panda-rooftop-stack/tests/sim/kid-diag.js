// Where do the 4–6-year-old's hearts go on Easy? Losses by tap mode (time / late / random) and miss vs topple.
//   node tests/sim/kid-diag.js [--variant NAME] [--seeds N]
'use strict';
const L = require('./lib'), P = require('./players'), VARIANTS = require('./playtest-variants');
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; };
const V = VARIANTS[opt('--variant', 'base')] || {}, SEEDS = +opt('--seeds', 200);
const TCS = L.makeAC({ overrides: V.overrides || {}, worldSrc: V.worldSrc ? V.worldSrc() : undefined });
const kidOpts = { name: 'kid', react: [0.45, 0.95], k: 0.8, kSd: 0.13, aimSd: 0.24, random: 0.1, late: 0.15, pass: 0.25, double: 0.12, distract: 0.1 };
const tot = { drops: 0, miss: 0, topple: 0, perfect: 0, edge: 0, mode: {}, magDrops: 0, magLoss: 0, hearts: 0, pieH: 0 };
for (let s = 1; s <= SEEDS; s++) {
  const w = new TCS.World({ seed: s, difficulty: 'easy', width: 960, height: 540 });
  const pl = P.kidPlayer(TCS, s, kidOpts);
  let t = 0, mode = null, mag = false;
  while (t < 300 && w.phase !== 'over' && w.level === 0) {
    pl.step(1 / 60, w, t); w.update(1 / 60); t += 1 / 60;
    for (const e of w.drainEvents()) {
      if (e.type === 'drop') { tot.drops++; mode = pl.stats.random + pl.stats.late; mode = pl._m; }
      if (e.type === 'magnetDrop') { tot.magDrops++; }
      if (e.type === 'miss' || e.type === 'topple') { tot[e.type]++; }
      if (e.type === 'perfect') tot.perfect++;
      if (e.type === 'edge') tot.edge++;
      if (e.type === 'pie' && e.gained) tot.pieH++;
    }
  }
  for (const [k, b] of Object.entries(pl.stats.byMode)) { const m = tot.mode[k] || (tot.mode[k] = { n: 0, miss: 0 }); m.n += b.n; m.miss += b.miss; }
}
console.log('Easy Moon, kid 4–6, ' + SEEDS + ' games (first planet only)');
console.log(`drops ${tot.drops}: perfect ${(100 * tot.perfect / tot.drops).toFixed(0)}%, edge ${(100 * tot.edge / tot.drops).toFixed(0)}%, miss ${(100 * tot.miss / tot.drops).toFixed(1)}%, topple ${(100 * tot.topple / tot.drops).toFixed(1)}% · magnetic drops ${(100 * tot.magDrops / tot.drops).toFixed(0)}%`);
for (const [k, m] of Object.entries(tot.mode)) console.log(`  tap mode ${k}: ${m.n} taps (${(100 * m.n / tot.drops).toFixed(0)}%), miss ${(100 * m.miss / m.n).toFixed(0)}%, share of misses ${(100 * m.miss / tot.miss).toFixed(0)}%`);
