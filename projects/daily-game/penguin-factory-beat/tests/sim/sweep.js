// Pim's Leaf Factory — candidate sweep (config / LEVELS proposals vs the current values).
//
//   node tests/sim/sweep.js [runs=40]
//
// Each candidate = { easy:{}, normal:{}, hard:{}, levels:{} } (levels patches PB.LEVELS by shift index).
// Prints, per candidate, full-run survival (8 shifts max) for the key cells and isolated per-shift clear rates
// for the fall-sensitive readers. Never touches game code.
'use strict';
const os = require('os');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const { load } = require('../unit/load.js');
const { makePlayer } = require('./players.js');

const DT = 1 / 60, MAXL = 8;
function applyLevels(PB, lv) {
  if (!lv) return;
  for (const i of Object.keys(lv)) Object.assign(PB.LEVELS[i], lv[i]);
}

const CANDIDATES = {
  baseline: {},
  // the twist's visibility for small kids (docs/MECHANICS.md §6): grow every 6 / 8 in a row instead of 10
  easyStep6: { easy: { comboStep: 6 } },
  allStep8: { easy: { comboStep: 8 }, normal: { comboStep: 8 }, hard: { comboStep: 8 } },
  // a calmer Sunset sway, a wider good window at size 1
  sunsetSway07: { levels: { 2: { sway: 0.07 } } },
  win18: { normal: { goodWin: 0.18 } }
};
const FULL = [['easy', 'idle'], ['easy', 'mashSlow'], ['easy', 'puffOne'], ['easy', 'camper'], ['easy', 'toddler3'], ['easy', 'toddler'], ['easy', 'kid4'], ['normal', 'kid'], ['normal', 'kid6'], ['normal', 'kid6n'],
  ['normal', 'floatyReader'], ['normal', 'heavyReader'], ['normal', 'beatReader'], ['normal', 'casual'], ['hard', 'casual'],
  ['normal', 'camper'], ['normal', 'puffLane'], ['normal', 'beatBoth'], ['normal', 'spamAlt'], ['normal', 'idle']];
const ISO = [['normal', 'kid6n'], ['normal', 'floatyReader'], ['normal', 'heavyReader'], ['normal', 'beatReader']];

function run(PB, j, cand) {
  const cfg = Object.assign({}, PB.DIFFICULTY[j.diff], cand[j.diff] || {});
  const w = new PB.World({ seed: j.seed, config: cfg });
  if (j.L) w.startLevel(j.L);
  w.drainEvents();
  const p = makePlayer(PB, w, j.kind, j.seed);
  const L0 = w.level; let reached = [L0];
  while (w.time < 200 * MAXL) {
    p.step(DT); w.update(DT); w.drainEvents();
    if (w.level !== reached[reached.length - 1]) reached.push(w.level);
    if (w.state === 'dead' || w.levelsCleared >= MAXL) break;
    if (j.iso && (w.levelsCleared >= 1)) break;
  }
  return { cell: j.cell, iso: !!j.iso, L: j.L || 0, cleared: w.levelsCleared, score: w.score };
}

if (!isMainThread) {
  const PB = load(); applyLevels(PB, workerData.cand.levels);
  parentPort.postMessage(workerData.jobs.map(j => run(PB, j, workerData.cand)));
  return;
}

async function evalCand(cand, runs) {
  const jobs = [];
  FULL.forEach((c, ci) => { for (let s = 1; s <= runs; s++) jobs.push({ cell: ci, diff: c[0], kind: c[1], seed: s * 131 + ci * 17 }); });
  ISO.forEach((c, ci) => { for (let L = 0; L < MAXL; L++) for (let s = 1; s <= runs; s++) jobs.push({ cell: ci, iso: true, L, diff: c[0], kind: c[1], seed: s * 977 + L * 31 + ci }); });
  const nW = Math.max(1, Math.min(os.cpus().length, 8)), parts = Array.from({ length: nW }, () => []);
  jobs.forEach((j, i) => parts[i % nW].push(j));
  const rs = (await Promise.all(parts.map(p => new Promise((res, rej) => {
    const wk = new Worker(__filename, { workerData: { jobs: p, cand } }); wk.on('message', res); wk.on('error', rej);
  })))).flat();
  return rs;
}
const P = x => (100 * x).toFixed(0).padStart(3) + '%';

async function main() {
  const runs = +(process.argv[2] || 40);
  const only = process.argv[3] ? process.argv[3].split(',') : Object.keys(CANDIDATES);
  for (const name of only) {
    const rs = await evalCand(CANDIDATES[name], runs);
    console.log(`\n== ${name} ${JSON.stringify(CANDIDATES[name])}`);
    FULL.forEach((c, ci) => {
      const r = rs.filter(x => !x.iso && x.cell === ci), n = r.length, at = k => r.filter(x => x.cleared >= k).length / n;
      const sc = r.map(x => x.score).sort((a, b) => a - b);
      console.log(`${(c[0] + ' · ' + c[1]).padEnd(22)} clear≥1 ${P(at(1))} ≥2 ${P(at(2))} ≥3 ${P(at(3))} ≥4 ${P(at(4))} ≥8 ${P(at(8))}  p50 ${sc[n >> 1]}`);
    });
    ISO.forEach((c, ci) => {
      const row = Array.from({ length: MAXL }, (_, L) => { const r = rs.filter(x => x.iso && x.cell === ci && x.L === L); return P(r.filter(x => x.cleared >= 1).length / r.length); });
      console.log(`iso ${(c[0] + ' · ' + c[1]).padEnd(20)} ${row.join(' ')}`);
    });
  }
}
main().catch(e => { console.error(e); process.exit(1); });
