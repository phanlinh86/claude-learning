// Tofu's Cupcake Skyline — quick balance sim for the magnet + pacing (headless, report-only).
//   node tests/sim/magnet.js                 → prints the tables and writes tests/sim/results/magnet.md
//   --seeds N (default 16)  --time S (default 480)
// Per difficulty × player: survival, time per level, magnet pickups per level, Perfect rate on magnetic vs plain
// drops, and the same players with the magnet switched off (magnetEvery = ∞) for comparison.
'use strict';
const fs = require('fs');
const path = require('path');
const L = require('./lib');
const P = require('./players');

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? +args[i + 1] : d; };
const SEEDS = opt('--seeds', 16), TIME = opt('--time', 480);
const OUT = path.join(__dirname, 'results');

const PLAYERS = {
  'bot0.35': (TCS) => P.botPlayer(TCS, 0.35),
  'bot0.5': (TCS) => P.botPlayer(TCS, 0.5),
  'bot0.7': (TCS) => P.botPlayer(TCS, 0.7),
  'bot0.9': (TCS) => P.botPlayer(TCS, 0.9),
  kid6: (TCS, s) => P.kidPlayer(TCS, s, { name: 'kid6', react: [0.35, 0.65], k: 0.86, kSd: 0.1, aimSd: 0.16, random: 0.05, late: 0.08, distract: 0.05 }),
  adult: (TCS, s) => P.adultPlayer(TCS, s)
};

function play(TCS, mk, diff, seed, noMagnet) {
  const w = new TCS.World({ seed, difficulty: diff, width: 960, height: 540 });
  const pl = mk(TCS, seed); if (pl.attach) pl.attach(w, seed);
  const off = () => { if (noMagnet) w.planet.magnetEvery = 1e9; };
  off();
  const m = { t: 0, over: false, levels: 0, levelT: [], moonT: null, magnets: 0, spawns: 0, magDrops: 0, magPerf: 0, magStay: 0,
    plainDrops: 0, plainPerf: 0, perfect: 0, drops: 0, magApples: 0, apples: 0, score: 0 };
  let t = 0, lastLv = 0;
  while (t < TIME && w.phase !== 'over') {
    pl.step(1 / 60, w, t); w.update(1 / 60); t += 1 / 60;
    for (const e of w.drainEvents()) {
      if (e.type === 'levelUp') { off(); m.levels++; m.levelT.push(t - lastLv); if (m.moonT === null) m.moonT = t; lastLv = t; }
      else if (e.type === 'magnet') m.magnets++;
      else if (e.type === 'magnetSpawn') m.spawns++;
      else if (e.type === 'drop') m.drops++;
      else if (e.type === 'apple') { m.apples++; if (e.magnet) m.magApples++; }
      else if (e.type === 'land' || e.type === 'miss') {
        const c = e.crate; if (e.type === 'miss' && e.crate.state !== 'toppling') continue;
        if (e.type === 'land') {
          if (c.magnetic) { m.magDrops++; if (e.perfect) m.magPerf++; if (Math.abs(e.dx) <= w._top().w) m.magStay++; }
          else { m.plainDrops++; if (e.perfect) m.plainPerf++; }
          if (e.perfect) m.perfect++;
        }
      }
    }
  }
  m.t = t; m.over = w.phase === 'over'; m.score = w.score;
  return m;
}

function row(ms) {
  const n = ms.length, sum = k => ms.reduce((a, m) => a + m[k], 0);
  const lvT = [].concat(...ms.map(m => m.levelT)), moon = ms.filter(m => m.moonT !== null).map(m => m.moonT);
  const levels = sum('levels') || 1;
  return {
    over: 100 * ms.filter(m => m.over).length / n, surv: L.q(ms.map(m => m.t), 0.5), lv: L.q(ms.map(m => m.levels), 0.5),
    moonClear: 100 * moon.length / n, moonT: L.q(moon, 0.5), lvT: L.q(lvT, 0.5),
    spawnsPerLv: sum('spawns') / levels, magPerLv: sum('magnets') / levels,
    magPerf: 100 * sum('magPerf') / (sum('magDrops') || 1), plainPerf: 100 * sum('plainPerf') / (sum('plainDrops') || 1),
    perf: 100 * sum('perfect') / (sum('drops') || 1), magShare: 100 * sum('magDrops') / (sum('drops') || 1),
    magApplesPct: 100 * sum('magApples') / (sum('apples') || 1), score: L.q(ms.map(m => m.score), 0.5)
  };
}

const f = L.f, t0 = Date.now(), TCS = L.makeAC({}), lines = [];
lines.push(`# Magnet + pacing sim (${SEEDS} seeds × ${TIME} s cap, 960×540, 1/60 frames)`, '',
  '| diff / player | game over % | survival p50 s | levels p50 | moon clear % | moon time p50 s | level time p50 s | magnets spawned / level | magnets caught / level | Perfect % magnetic drops | Perfect % plain drops | Perfect % all | Perfect % all, magnet OFF | level time p50, OFF | survival p50, OFF | magnet cupcakes % |',
  '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const d of ['easy', 'normal', 'hard']) for (const [name, mk] of Object.entries(PLAYERS)) {
  if (d === 'hard' && (name === 'bot0.35' || name === 'kid6')) continue;
  const on = [], offR = [];
  for (let s = 1; s <= SEEDS; s++) { on.push(play(TCS, mk, d, s, false)); offR.push(play(TCS, mk, d, s, true)); }
  const a = row(on), b = row(offR);
  lines.push(`| ${d} ${name} | ${f(a.over, 0)} | ${f(a.surv, 0)} | ${f(a.lv, 0)} | ${f(a.moonClear, 0)} | ${f(a.moonT, 0)} | ${f(a.lvT, 0)} | ${f(a.spawnsPerLv, 2)} | ${f(a.magPerLv, 2)} | ${f(a.magPerf, 0)} | ${f(a.plainPerf, 0)} | ${f(a.perf, 0)} | ${f(b.perf, 0)} | ${f(b.lvT, 0)} | ${f(b.surv, 0)} | ${f(a.magApplesPct, 0)} |`);
  console.log(lines[lines.length - 1]);
}
lines.push('', `(${((Date.now() - t0) / 1000).toFixed(0)} s wall)`);
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'magnet.md'), lines.join('\n') + '\n');
console.log('wrote tests/sim/results/magnet.md');
