// Pim's Leaf Factory — high-speed playtest v2 (QA, 2026-12-17): per-shift survival, score percentiles, time to
// first point, shift pacing, how often / how big Pim grows (time at each size), exploits; before/after variants.
//
//   node tests/sim/hispeed.js [--runs 60] [--variants baseline,proposed] [--cells core|camper|all]
//
// Writes tests/sim/results/hispeed-<variant>.json and prints compact tables. Never touches game code:
// a variant is { easy:{}, normal:{}, hard:{} } overrides applied on top of PB.DIFFICULTY.
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const { load } = require('../unit/load.js');
const { makePlayer } = require('./players.js');

const DT = 1 / 60, MAXL = 8;

const VARIANTS = {
  baseline: { easy: {}, normal: {}, hard: {} },
  // playtest proposal (see docs/reports/playtest.md): Easy grows every 5 in a row (toddlers see the twist)
  proposed: { easy: { comboStep: 4 }, normal: {}, hard: {} },
  easyStep4: { easy: { comboStep: 4 }, normal: {}, hard: {} },
  easyStep5: { easy: { comboStep: 5 }, normal: {}, hard: {} },
  normalStep6: { easy: {}, normal: { comboStep: 6 }, hard: {} },
  // camper-fix alternatives (evaluated; see the report)
  camperMul65: { easy: {}, normal: { firstLevelCostMul: 0.65 }, hard: {} },
  camperMul70: { easy: {}, normal: { firstLevelCostMul: 0.7 }, hard: {} },
  camperMul80: { easy: {}, normal: { firstLevelCostMul: 0.8 }, hard: {} },
  hardStep8: { easy: {}, normal: {}, hard: { comboStep: 8 } },
  // CODE-LEVEL idea, prototyped here only (patchShrink below): Easy shrinks one size only every 2nd miss in a row
  easyStep4Shrink2: { easy: { comboStep: 4, shrinkAfter: 2 }, normal: {}, hard: {} }
};

/* Prototype of a rule that is NOT in the game: cfg.shrinkAfter = k → a miss shrinks Pim only on the k-th miss in a
 * row (a catch resets the count). Only active when a variant sets shrinkAfter. */
function patchShrink(PB) {
  const W = PB.World.prototype, m0 = W._miss, s0 = W._setSize, h0 = W._hit;
  W._miss = function (n, e, t) {
    const k = this.cfg.shrinkAfter || 1; this._mr = (this._mr || 0) + 1; this._noShrink = this._mr % k !== 0;
    try { return m0.call(this, n, e, t); } finally { this._noShrink = false; }
  };
  W._setSize = function (sz) { if (this._noShrink && sz < this.pim.size) return; return s0.call(this, sz); };
  W._hit = function () { this._mr = 0; return h0.apply(this, arguments); };
}

function cellList(which) {
  const out = [];
  const add = (diff, kind, runs) => out.push({ diff, kind, runs });
  if (which === 'core' || which === 'all') {
    for (const d of ['easy', 'normal', 'hard']) for (const s of [0.5, 0.7, 0.85, 1]) add(d, 'bot:' + s);
    for (const k of ['toddler3', 'toddler', 'kid4', 'kid']) add('easy', k);
    for (const k of ['kid', 'kid6', 'kid6n', 'casual', 'veteran']) add('normal', k);
    for (const k of ['casual', 'veteran']) add('hard', k);
    // exploits
    for (const k of ['spamFast', 'mashSlow', 'beatOne', 'puffOne', 'idle']) add('easy', k);
    for (const k of ['spamBoth', 'spamAlt', 'mashSlowBoth', 'beatBoth', 'beatOne', 'camper', 'puffAll', 'puffLane', 'idle']) add('normal', k);
    for (const k of ['spamBoth', 'beatBoth', 'camper', 'puffAll', 'puffLane', 'idle']) add('hard', k);
  }
  if (which === 'camper') {
    for (const k of ['camper', 'kid', 'kid6', 'kid6n', 'beatOne', 'casual']) add('normal', k);
    for (const s of [0.3, 0.5]) add('normal', 'bot:' + s);
  }
  if (which === 'grow') {
    for (const k of ['toddler3', 'toddler', 'kid4', 'kid', 'mashSlow', 'beatOne']) add('easy', k);
    for (const k of ['kid', 'kid6', 'kid6n', 'casual', 'veteran']) add('normal', k);
    for (const k of ['casual', 'veteran']) add('hard', k);
  }
  return out;
}

/* ===================== one run ===================== */
function simRun(PB, diff, kind, seed, over) {
  const cfg = Object.assign({}, PB.DIFFICULTY[diff], over || {});
  const w = new PB.World({ seed, config: cfg });
  const p = makePlayer(PB, w, kind, seed);
  const r = { lv: [], firstPoint: null, firstPointSong: null, firstGrow: null, sizeTime: [0, 0, 0, 0], playTime: 0 };
  let cur = null;
  const newLevel = (e) => { cur = { L: e.level, cleared: false, t0: w.time, wall: 0, hit: 0, miss: 0, grows: 0, shrinks: 0, sizeT: [0, 0, 0, 0], maxSize: w.pim.size, score0: w.score }; r.lv.push(cur); };
  w.drainEvents().forEach(e => { if (e.type === 'level') newLevel(e); });
  while (w.time < 200 * MAXL) {
    p.step(DT); w.update(DT);
    if (w.state === 'playing') { r.playTime += DT; r.sizeTime[w.pim.size - 1] += DT; cur.sizeT[w.pim.size - 1] += DT; }
    for (const e of w.drainEvents()) {
      switch (e.type) {
        case 'level': newLevel(e); break;
        case 'hit': cur.hit++; if (r.firstPoint === null) { r.firstPoint = w.time; r.firstPointSong = w.level === 0 ? w.songTime : null; } break;
        case 'miss': cur.miss++; break;
        case 'grow': cur.grows++; cur.maxSize = Math.max(cur.maxSize, e.size); if (r.firstGrow === null) r.firstGrow = w.time; break;
        case 'shrink': cur.shrinks++; break;
        case 'cleared': cur.cleared = true; cur.wall = w.time - cur.t0; cur.score1 = w.score; break;
        case 'dead': cur.wall = w.time - cur.t0; cur.score1 = w.score; break;
      }
    }
    if (w.state === 'dead' || w.levelsCleared >= MAXL) break;
  }
  const s = w.stats, tot = s.perfect + s.good + s.miss;
  return Object.assign(r, { score: w.score, cleared: w.levelsCleared, acc: tot ? (s.perfect + s.good) / tot : 0,
    grows: s.grows, shrinks: s.shrinks, maxSize: s.maxSize, maxCombo: w.maxCombo, gameTime: w.time });
}

if (!isMainThread) {
  const PB = load();
  const { jobs, over } = workerData;
  if (Object.values(over).some(o => o && o.shrinkAfter)) patchShrink(PB);
  parentPort.postMessage(jobs.map(j => { const r = simRun(PB, j.diff, j.kind, j.seed, over[j.diff]); r.cell = j.cell; return r; }));
  return;
}

function runAll(cl, over, runs) {
  const jobs = [];
  cl.forEach((c, ci) => { for (let s = 1; s <= (c.runs || runs); s++) jobs.push({ cell: ci, diff: c.diff, kind: c.kind, seed: s * 7919 + ci * 104729 + 3 }); });
  const nW = Math.max(1, Math.min(os.cpus().length, 8)), parts = Array.from({ length: nW }, () => []);
  jobs.forEach((j, i) => parts[i % nW].push(j));
  return Promise.all(parts.map(p => new Promise((res, rej) => {
    const wk = new Worker(__filename, { workerData: { jobs: p, over } }); wk.on('message', res); wk.on('error', rej);
  }))).then(rs => { const by = cl.map(() => []); rs.flat().forEach(r => by[r.cell].push(r)); return by; });
}

const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
const pctl = (a, q) => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };

function summarize(c, runs) {
  const n = runs.length, reach = L => runs.filter(r => r.cleared >= L).length / n;
  const lv = runs.flatMap(r => r.lv);
  const fp = runs.filter(r => r.firstPoint !== null);
  const totPlay = runs.reduce((a, r) => a + r.playTime, 0);
  const sizeShare = [0, 1, 2, 3].map(i => runs.reduce((a, r) => a + r.sizeTime[i], 0) / Math.max(1e-9, totPlay));
  return {
    label: `${c.diff} · ${c.kind}`, diff: c.diff, kind: c.kind, n,
    reach: Array.from({ length: MAXL + 1 }, (_, L) => reach(L)),
    surv: Array.from({ length: MAXL }, (_, L) => { const at = lv.filter(l => l.L === L); return { n: at.length, clear: at.length ? at.filter(l => l.cleared).length / at.length : null }; }),
    medShifts: pctl(runs.map(r => r.cleared), 0.5),
    acc: mean(runs.map(r => r.acc)),
    score: [0.1, 0.5, 0.9].map(q => pctl(runs.map(r => r.score), q)),
    scores: runs.map(r => r.score), clearedN: runs.map(r => r.cleared),
    // first point: wall time from pressing Play (incl. count-in) and song time after "Go!" (negative = during the count-in)
    fp: pctl(fp.map(r => r.firstPoint), 0.5), fpSong: pctl(fp.filter(r => r.firstPointSong !== null).map(r => r.firstPointSong), 0.5), noPoint: 1 - fp.length / n,
    firstGrow: pctl(runs.map(r => r.firstGrow === null ? Infinity : r.firstGrow), 0.5), neverGrow: runs.filter(r => r.firstGrow === null).length / n,
    wallBy: Array.from({ length: MAXL }, (_, L) => mean(lv.filter(l => l.L === L && l.cleared).map(l => l.wall))),
    wallAll: mean(lv.filter(l => l.cleared).map(l => l.wall)),
    deathWall: mean(lv.filter(l => !l.cleared).map(l => l.wall)),
    growsPerShift: mean(lv.filter(l => l.cleared).map(l => l.grows)),
    growsBy: Array.from({ length: MAXL }, (_, L) => mean(lv.filter(l => l.L === L).map(l => l.grows))),
    shiftWithGrow: mean(lv.filter(l => l.cleared).map(l => l.grows > 0 ? 1 : 0)),
    sizeShare, meanSize: sizeShare.reduce((a, x, i) => a + x * (i + 1), 0),
    maxSize: mean(runs.map(r => r.maxSize)), grows: mean(runs.map(r => r.grows)), shrinks: mean(runs.map(r => r.shrinks)),
    maxCombo: pctl(runs.map(r => r.maxCombo), 0.5),
    // score at the end of shift k (for medals): cumulative score per run when it cleared k shifts
    scoreAt: Array.from({ length: MAXL }, (_, L) => pctl(runs.map(r => r.lv[L]).filter(l => l && l.cleared).map(l => l.score1), 0.5))
  };
}

const P = x => x == null || isNaN(x) ? '–' : (100 * x).toFixed(0) + '%';
const F = (x, d = 1) => x == null || isNaN(x) || !isFinite(x) ? '–' : x.toFixed(d);
const K = x => x == null || isNaN(x) ? '–' : (x >= 1000 ? (x / 1000).toFixed(1) + 'k' : x.toFixed(0));

function tables(S) {
  let md = '| cell | n | clear S1 | S2 | S4 (day) | S8 | med | acc | score p10 / p50 / p90 | 1st point s (song s) | s / cleared shift | grows / shift | shifts with a grow | time at size 1/2/3/4 | max size | 1st grow s |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|\n';
  for (const s of S) md += `| ${s.label} | ${s.n} | ${P(s.reach[1])} | ${P(s.reach[2])} | ${P(s.reach[4])} | ${P(s.reach[8])} | ${s.medShifts} | ${P(s.acc)} | ${s.score.map(K).join(' / ')} | ${s.noPoint > 0.5 ? 'never' : F(s.fp) + ' (' + F(s.fpSong) + ')'} | ${F(s.wallAll)} | ${F(s.growsPerShift, 2)} | ${P(s.shiftWithGrow)} | ${s.sizeShare.map(x => (100 * x).toFixed(0)).join('/')} % | ${F(s.maxSize, 1)} | ${s.neverGrow > 0.5 ? 'never' : F(s.firstGrow, 0)} |\n`;
  return md;
}
function survTable(S) {
  let md = '| cell | ' + Array.from({ length: MAXL }, (_, i) => 'S' + (i + 1)).join(' | ') + ' |\n|---|' + '---|'.repeat(MAXL) + '\n';
  for (const s of S) md += `| ${s.label} | ` + s.surv.map(x => x.n ? `${P(x.clear)} (${x.n})` : '–').join(' | ') + ' |\n';
  return md;
}
function paceTable(S) {
  let md = '| cell | ' + Array.from({ length: MAXL }, (_, i) => 'S' + (i + 1)).join(' | ') + ' | grows per shift S1..S8 |\n|---|' + '---|'.repeat(MAXL + 1) + '\n';
  for (const s of S) md += `| ${s.label} | ` + s.wallBy.map(x => F(x, 0)).join(' | ') + ' | ' + s.growsBy.map(x => F(x, 1)).join(' ') + ' |\n';
  return md;
}

async function main() {
  const a = process.argv.slice(2), arg = (k, d) => a.includes(k) ? a[a.indexOf(k) + 1] : d;
  const runs = +arg('--runs', 60), vs = arg('--variants', 'baseline').split(','), which = arg('--cells', 'core');
  const out = path.join(__dirname, 'results'); fs.mkdirSync(out, { recursive: true });
  const cl = cellList(which);
  for (const v of vs) {
    const t0 = Date.now();
    const by = await runAll(cl, VARIANTS[v], runs);
    const S = cl.map((c, i) => summarize(c, by[i]));
    fs.writeFileSync(path.join(out, `hispeed-${which}-${v}.json`), JSON.stringify({ variant: v, over: VARIANTS[v], runs, S }));
    console.log(`\n## ${v} (${which}, ${by.flat().length} runs, ${((Date.now() - t0) / 1000).toFixed(0)} s) ${JSON.stringify(VARIANTS[v])}\n`);
    console.log(tables(S)); console.log(survTable(S)); console.log(paceTable(S));
  }
}
module.exports = { simRun, VARIANTS };
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
