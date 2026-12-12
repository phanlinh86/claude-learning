// Tofu's Cupcake Skyline — high-speed playtest 2026-12-12 (headless, report-only: never edits game/).
//   node tests/sim/playtest.js                     baseline grid → results/playtest-base.json
//   node tests/sim/playtest.js --variant NAME      same grid with a CONFIG variant (see VARIANTS) patched in memory
//   node tests/sim/playtest.js --report            build results/playtest-tables.md from every results/playtest-*.json
//   --seeds N (default 40)  --time S (default 600)  --jobs J (default = CPUs)  --only regexp (row filter)
// Rows = difficulty × player model; every game records per-level pacing, heart economy, magnet and cupcake data.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process');
const L = require('./lib');
const P = require('./players');
const P2 = require('./players2');

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const SEEDS = +opt('--seeds', 40), TIME = +opt('--time', 600), JOBS = +opt('--jobs', os.cpus().length);
const VARIANT = opt('--variant', 'base'), ONLY = opt('--only', null);
const OUT = path.join(__dirname, 'results');
const ZN = ['moon', 'mars', 'saturn', 'neptune'];

// ---------- CONFIG variants (deep-merged into a fresh copy of world.js CONFIG; the file is never touched) ----------
const VARIANTS = require('./playtest-variants');

// ---------- player models ----------
const kidOpts = { name: 'kid', react: [0.45, 0.95], k: 0.8, kSd: 0.13, aimSd: 0.24, random: 0.1, late: 0.15, pass: 0.25, double: 0.12, distract: 0.1 };
const PLAYERS = {
  'bot0.35': (TCS) => P.botPlayer(TCS, 0.35),
  'bot0.5': (TCS) => P.botPlayer(TCS, 0.5),
  'bot0.7': (TCS) => P.botPlayer(TCS, 0.7),
  'bot0.9': (TCS) => P.botPlayer(TCS, 0.9),
  kid: (TCS, s) => P.kidPlayer(TCS, s, kidOpts),                    // 4–6 y: late, noisy, random + double taps, distracted
  kid6: (TCS, s) => P.kidPlayer(TCS, s, { name: 'kid6', react: [0.35, 0.65], k: 0.86, kSd: 0.1, aimSd: 0.16, random: 0.05, late: 0.08, distract: 0.05 }),
  adult: (TCS, s) => P.adultPlayer(TCS, s),
  spam: (TCS, s) => P.spamPlayer(TCS, s),
  random: (TCS, s) => P2.randomTapper(TCS, s),
  magnetHunter: (TCS, s) => P2.magnetHunter(TCS, s),
  magnetWaiter: (TCS, s) => P2.magnetWaiter(TCS, s),
  appleGreed: (TCS, s) => P.appleGreed(TCS, s),
  'adult-noCupcakes': (TCS, s) => P.adultPlayer(TCS, s),         // same adult, cupcakes never spawn (ignores them entirely)
  'adult-noMagnet': (TCS, s) => P.adultPlayer(TCS, s),           // counterfactual: magnets never spawn
  'kid-noMagnet': (TCS, s) => P.kidPlayer(TCS, s, kidOpts)
};
const ROWS = [];
for (const d of ['easy', 'normal', 'hard']) for (const p of Object.keys(PLAYERS)) {
  if (d === 'hard' && /kid|bot0.35/.test(p)) continue;
  if (d !== 'easy' && p === 'kid6') continue;
  ROWS.push([d, p]);
}
ROWS.push(['easy', 'kid@iphonePortrait'], ['normal', 'adult@iphonePortrait'], ['normal', 'adult@ipadPortrait']);
const LAYOUT = { iphonePortrait: [390, 844], ipadPortrait: [820, 1180] };

// ---------- one game ----------
function play(TCS, diff, pname, seed, maxTime) {
  const [base, lay] = pname.split('@');
  const [W, H] = lay ? LAYOUT[lay] : [960, 540];
  const w = new TCS.World({ seed, difficulty: diff, width: W, height: H });
  const pl = PLAYERS[base](TCS, seed); if (pl.attach) pl.attach(w, seed);
  const noApples = base === 'adult-noCupcakes', noMag = /noMagnet/.test(base);
  const patchPlanet = () => { if (noApples) w.planet.appleChance = 0; if (noMag) w.planet.magnetEvery = 1e9; };
  patchPlanet();
  const CFG = TCS.World.CONFIG;
  const g = { over: false, t: 0, score: 0, firstPt: null, levels: [], heartLoss: 0, heartPie: 0, heartLevel: 0, pies: 0, piesWasted: 0,
    minHearts: w.hearts, magDrops: [], scoreAt: {}, drops: 0 };
  const newLv = (t) => ({ zone: w.zone, loop: w.loop, t0: t, t: null, cleared: false, drops: 0, placed: 0, perfect: 0, miss: 0, topple: 0,
    magSpawn: 0, magCaught: 0, magGoneLife: 0, magGoneTower: 0, magGoneGoal: 0, magDrops: 0, magPerf: 0, magMiss: 0, plainDrops: 0, plainPerf: 0,
    apples: 0, magApples: 0, sinceSpawn: 0, maxGap: 0, blocked: 0 });
  let lv = newLv(0), t = 0, dt = 1 / 60; const h0 = w.hearts;
  for (const mk of [30, 60, 120, 300]) g.scoreAt[mk] = null;
  while (t < maxTime) {
    pl.step(dt, w, t); w.update(dt); t += dt;
    for (const e of w.drainEvents()) {
      switch (e.type) {
        case 'drop': lv.drops++; g.drops++; break;
        case 'magnetDrop': {
          const top = w._top(), target = w._magnetTarget(top, w.tower.sway);
          e.crate._rec = { e: Math.abs(target - e.crate.mag.land) / e.crate.w, out: null, z: w.zone };
          g.magDrops.push(e.crate._rec); break;
        }
        case 'spawn':
          if (w._magN >= w.planet.magnetEvery && w._magnetFree()) lv.blocked++;
          break;
        case 'land':
          lv.placed++; lv.sinceSpawn++; lv.maxGap = Math.max(lv.maxGap, lv.sinceSpawn);
          if (g.firstPt === null) g.firstPt = t;
          if (e.perfect) lv.perfect++;
          if (e.crate.magnetic) { lv.magDrops++; if (e.perfect) lv.magPerf++; if (e.crate._rec) e.crate._rec.out = e.perfect ? 'perfect' : 'edge'; }
          else { lv.plainDrops++; if (e.perfect) lv.plainPerf++; }
          break;
        case 'miss':
          lv.miss++;
          if (e.crate.magnetic) { lv.magDrops++; lv.magMiss++; if (e.crate._rec) e.crate._rec.out = 'miss'; } else lv.plainDrops++;
          break;
        case 'topple': lv.topple++; break;
        case 'heartLost': g.heartLoss++; break;
        case 'pie': g.pies++; if (e.gained) g.heartPie++; else g.piesWasted++; break;
        case 'apple': lv.apples++; if (e.magnet) lv.magApples++; break;
        case 'magnetSpawn': lv.magSpawn++; lv.sinceSpawn = 0; break;
        case 'magnet': if (e.magnet) lv.magCaught++; break;
        case 'magnetGone':
          if (w.phase === 'goal' || w.phase === 'travel') lv.magGoneGoal++;
          else if (e.magnet.life >= CFG.magnet.life) lv.magGoneLife++; else lv.magGoneTower++;
          break;
        case 'goal': lv.t = t - lv.t0; lv.cleared = true; break;
        case 'levelUp': g.levels.push(lv); lv = newLv(t); patchPlanet(); break;
        case 'gameOver': g.over = true; break;
      }
    }
    if (w.hearts < g.minHearts) g.minHearts = w.hearts;
    for (const mk of [30, 60, 120, 300]) if (g.scoreAt[mk] === null && t >= mk) g.scoreAt[mk] = w.score;
    if (w.phase === 'over') break;
  }
  if (lv.drops) { lv.t = lv.cleared ? lv.t : null; g.levels.push(lv); }
  g.t = t; g.score = w.score; g.heartLevel = g.heartLoss + w.hearts - h0 - g.heartPie;
  return g;
}

// ---------- parallel driver ----------
function runRows(rows, variant) {
  const V = VARIANTS[variant] || {};
  const TCS = L.makeAC({ overrides: V.overrides || {}, worldSrc: V.worldSrc ? V.worldSrc() : undefined });
  const out = {};
  for (const [d, p] of rows) {
    const games = [];
    for (let s = 1; s <= SEEDS; s++) games.push(play(TCS, d, p, s, TIME));
    out[d + ' ' + p] = games;
  }
  return out;
}

if (args.includes('--worker')) {
  process.on('message', (m) => { process.send(runRows(m.rows, m.variant), () => process.exit(0)); });
} else if (args.includes('--report')) {
  require('./playtest-report').build(OUT);
} else {
  if (!VARIANTS[VARIANT] && VARIANT !== 'base') { console.error('unknown variant', VARIANT, Object.keys(VARIANTS)); process.exit(1); }
  const rows = ROWS.filter(([d, p]) => !ONLY || new RegExp(ONLY).test(d + ' ' + p));
  const t0 = Date.now();
  const chunks = Array.from({ length: JOBS }, () => []);
  rows.forEach((r, i) => chunks[i % JOBS].push(r));
  Promise.all(chunks.filter(c => c.length).map(c => new Promise((res, rej) => {
    const ch = cp.fork(__filename, ['--worker', '--seeds', SEEDS, '--time', TIME]);
    ch.on('message', res); ch.on('error', rej);
    ch.send({ rows: c, variant: VARIANT });
  }))).then(parts => {
    const all = Object.assign({}, ...parts);
    fs.mkdirSync(OUT, { recursive: true });
    const file = path.join(OUT, 'playtest-' + VARIANT + (ONLY ? '-partial' : '') + '.json');
    // keep per-game data compact
    fs.writeFileSync(file, JSON.stringify({ variant: VARIANT, seeds: SEEDS, time: TIME, rows: all }));
    const games = Object.values(all).reduce((a, g) => a + g.length, 0);
    console.log(`${VARIANT}: ${games} games, ${rows.length} rows in ${((Date.now() - t0) / 1000).toFixed(0)} s → ${path.relative(process.cwd(), file)}`);
    const R = require('./playtest-report');
    console.log(R.mainTable(all));
  });
}
module.exports = { play, PLAYERS, ROWS };
