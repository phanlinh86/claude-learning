// Zuzu's Treehouse Beat — candidate sweep used to pick the playtest proposal (docs/reports/playtest.md §7).
//
//   node tests/sim/sweep.js [runs=40]
//
// Each candidate = { easy:{}, normal:{}, hard:{}, levels:{} } (levels patches JB.LEVELS by floor index).
// Prints, per candidate, full-run survival (8 floors max) for the key cells and isolated per-floor clear rates
// for the gravity-sensitive readers. Never touches game code.
'use strict';
const os = require('os');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const { load } = require('../unit/load.js');
const { makePlayer } = require('./players.js');

const DT = 1 / 60, MAXL = 8;
function applyLevels(JB, lv) {
  if (!lv) return;
  for (const i of Object.keys(lv)) Object.assign(JB.LEVELS[i], lv[i]);
}

const CANDIDATES = {
  baseline: {},
  A_chords4: { normal: { chordsFrom: 4 } },
  B_dens: { normal: { densStart: [1.5, 1.8, 2.1, 2.4] } },
  C_miss07: { normal: { missCost: 0.07 } },
  D_rain96: { levels: { 2: { bpm: 96 } } },
  E_win18: { normal: { goodWin: 0.18 } },
  AB: { normal: { chordsFrom: 4, densStart: [1.5, 1.8, 2.1, 2.4] } },
  ABC: { normal: { chordsFrom: 4, densStart: [1.5, 1.8, 2.1, 2.4], missCost: 0.07 } },
  ABCD: { normal: { chordsFrom: 4, densStart: [1.5, 1.8, 2.1, 2.4], missCost: 0.07 }, levels: { 2: { bpm: 96 } } },
  // round 2
  F: { normal: { chordsFrom: 4, densStart: [1.5, 1.8, 2.1, 2.4], missCost: 0.07, firstLevelCostMul: 0.57 } },
  F_e03: { easy: { missCost: 0.03 }, normal: { chordsFrom: 4, densStart: [1.5, 1.8, 2.1, 2.4], missCost: 0.07, firstLevelCostMul: 0.57 } },
  F_e035d: { easy: { missCost: 0.035, densStart: [1.2, 1.4, 1.8, 2.2] }, normal: { chordsFrom: 4, densStart: [1.5, 1.8, 2.1, 2.4], missCost: 0.07, firstLevelCostMul: 0.57 } },
  F_e04d: { easy: { densStart: [1.2, 1.4, 1.8, 2.2] }, normal: { chordsFrom: 4, densStart: [1.5, 1.8, 2.1, 2.4], missCost: 0.07, firstLevelCostMul: 0.57 } },
  F_e03d: { easy: { missCost: 0.03, densStart: [1.2, 1.4, 1.8, 2.2] }, normal: { chordsFrom: 4, densStart: [1.5, 1.8, 2.1, 2.4], missCost: 0.07, firstLevelCostMul: 0.57 } }
};
const FULL = [['easy', 'idle'], ['easy', 'mashSlow'], ['easy', 'tossOne'], ['easy', 'camper'], ['easy', 'toddler3'], ['easy', 'toddler'], ['easy', 'kid4'], ['normal', 'kid'], ['normal', 'kid6'], ['normal', 'kid6n'],
  ['normal', 'floatyReader'], ['normal', 'heavyReader'], ['normal', 'beatReader'], ['normal', 'casual'], ['hard', 'casual'],
  ['normal', 'camper'], ['normal', 'tossLane'], ['normal', 'beatBoth'], ['normal', 'spamAlt'], ['normal', 'idle']];
const ISO = [['normal', 'kid6n'], ['normal', 'floatyReader'], ['normal', 'heavyReader'], ['normal', 'beatReader']];

function run(JB, j, cand) {
  const cfg = Object.assign({}, JB.DIFFICULTY[j.diff], cand[j.diff] || {});
  const w = new JB.World({ seed: j.seed, config: cfg });
  if (j.L) w.startLevel(j.L);
  w.drainEvents();
  const p = makePlayer(JB, w, j.kind, j.seed);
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
  const JB = load(); applyLevels(JB, workerData.cand.levels);
  parentPort.postMessage(workerData.jobs.map(j => run(JB, j, workerData.cand)));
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
