// Zuzu's Treehouse Beat — per-floor difficulty study (the gravity twist): every floor played in ISOLATION
// (fresh buzz meter 0.6, as if the player had just arrived), so a spike shows up even when the run-based
// sim never reaches that floor.
//
//   node tests/sim/gravity.js                      # baseline + proposed, 60 runs per (model, diff, floor)
//   node tests/sim/gravity.js --runs 30 --only baseline
//
// Models: beatReader (gravity-blind control), floatyReader (error grows with flight length),
// heavyReader (error grows when the flight is short), kid6n (6-year-old: arcs + chords), kid4 (Easy), casual.
// Writes tests/sim/results/gravity-{variant}.json and gravity.md. Never touches game code.
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const { load } = require('../unit/load.js');
const { makePlayer } = require('./players.js');

const DT = 1 / 60;
function applyLevels(JB, lv) {      // same as playtest.js (kept local: requiring playtest.js in a worker runs its worker code)
  if (!lv) return;
  for (const i of Object.keys(lv)) Object.assign(JB.LEVELS[i], lv[i]);
  JB.LEVELS.forEach((L, i) => { const p = JB.World.physics(i, 0); L.grav = +p.grav.toFixed(4); L.flight = +p.flight.toFixed(4); });
}
const FLOORS = 8;                                      // lap 0 and lap 1 of the four floors
const NAMES = ['Root Hollow', 'Vine Lounge', 'Rain Deck', 'Moon Lookout'];
// playtest.js runs worker code at load inside a worker, so its PROPOSED is only required on the main thread
const VARIANTS = isMainThread ? { baseline: { easy: {}, normal: {}, hard: {} }, proposed: require('./playtest.js').PROPOSED } : {};

function floorRun(JB, diff, kind, L, seed, over) {
  const cfg = Object.assign({}, JB.DIFFICULTY[diff], over || {});
  const w = new JB.World({ seed, config: cfg });
  if (L > 0) w.startLevel(L);
  w.drainEvents();
  const p = makePlayer(JB, w, kind, seed);
  const rec = { cleared: false, hit: 0, miss: 0, early: 0, chordCoins: 0, chordMiss: 0, minG: w.groove, notes: w.notes.length,
    flight: w.flight, grav: w.grav, bpm: w.bpm, wall: 0, firstPoint: null };
  rec.chordCoins = w.notes.filter(n => n.chord).length;
  const t0 = w.time;
  while (w.time - t0 < 200) {
    p.step(DT); w.update(DT);
    for (const e of w.drainEvents()) {
      if (e.type === 'hit') { rec.hit++; if (rec.firstPoint === null) rec.firstPoint = w.time - t0; }
      else if (e.type === 'miss') { rec.miss++; if (e.early) rec.early++; const n = w._noteById(e.id); if (n && n.chord) rec.chordMiss++; }
      else if (e.type === 'cleared') rec.cleared = true;
    }
    rec.minG = Math.min(rec.minG, w.groove);
    if (rec.cleared || w.state === 'dead' || w.level !== L) break;
  }
  rec.wall = w.time - t0;
  return rec;
}

const CELLS = [
  ['normal', 'beatReader'], ['normal', 'floatyReader'], ['normal', 'heavyReader'], ['normal', 'kid6n'], ['normal', 'kid6'], ['normal', 'casual'],
  ['easy', 'kid4'], ['easy', 'toddler3'], ['easy', 'floatyReader'], ['easy', 'heavyReader'],
  ['hard', 'casual'], ['hard', 'floatyReader'], ['hard', 'heavyReader'], ['hard', 'veteran']
];

if (!isMainThread) {
  const JB = load();
  const { jobs, over } = workerData;
  applyLevels(JB, over.levels);
  parentPort.postMessage(jobs.map(j => Object.assign(floorRun(JB, j.diff, j.kind, j.L, j.seed, over[j.diff]), { cell: j.cell, L: j.L })));
  return;
}

function runAll(runs, over) {
  const jobs = [];
  CELLS.forEach(([diff, kind], ci) => { for (let L = 0; L < FLOORS; L++) for (let s = 1; s <= runs; s++) jobs.push({ cell: ci, diff, kind, L, seed: s * 977 + L * 31 + ci }); });
  const nW = Math.max(1, Math.min(os.cpus().length, 8)), parts = Array.from({ length: nW }, () => []);
  jobs.forEach((j, i) => parts[i % nW].push(j));
  return Promise.all(parts.map(p => new Promise((res, rej) => {
    const wk = new Worker(__filename, { workerData: { jobs: p, over } }); wk.on('message', res); wk.on('error', rej);
  }))).then(rs => rs.flat());
}

const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
const P = x => isNaN(x) ? '–' : (100 * x).toFixed(0) + ' %';
const F = (x, d = 1) => isNaN(x) ? '–' : x.toFixed(d);

function summarize(all) {
  return CELLS.map(([diff, kind], ci) => ({
    label: `${diff} · ${kind}`, diff, kind,
    floors: Array.from({ length: FLOORS }, (_, L) => {
      const rs = all.filter(r => r.cell === ci && r.L === L);
      const cc = rs.reduce((a, r) => a + r.chordCoins, 0);
      return { clear: mean(rs.map(r => r.cleared ? 1 : 0)), acc: mean(rs.map(r => r.hit / Math.max(1, r.hit + r.miss))),
        miss: mean(rs.map(r => r.miss)), chordMissRate: cc ? rs.reduce((a, r) => a + r.chordMiss, 0) / cc : NaN,
        chordShare: mean(rs.map(r => r.chordMiss / Math.max(1, r.miss))), minG: mean(rs.map(r => r.minG)),
        flight: rs[0].flight, grav: rs[0].grav, bpm: rs[0].bpm };
    })
  }));
}

function table(S, key, fmt) {
  const LV = Array.from({ length: FLOORS }, (_, i) => NAMES[i % 4] + (i >= 4 ? ' ²' : ''));
  let md = '| cell | ' + LV.join(' | ') + ' |\n|---|' + '---|'.repeat(FLOORS) + '\n';
  for (const s of S) md += `| ${s.label} | ` + s.floors.map(f => fmt(f[key])).join(' | ') + ' |\n';
  return md;
}

async function main() {
  const a = process.argv.slice(2);
  const runs = a.includes('--runs') ? +a[a.indexOf('--runs') + 1] : 60;
  const only = a.includes('--only') ? a[a.indexOf('--only') + 1].split(',') : Object.keys(VARIANTS);
  const out = path.join(__dirname, 'results'); fs.mkdirSync(out, { recursive: true });
  const t0 = Date.now();
  for (const v of only) {
    const all = await runAll(runs, VARIANTS[v]);
    fs.writeFileSync(path.join(out, `gravity-${v}.json`), JSON.stringify({ over: VARIANTS[v], runs, S: summarize(all) }));
    console.log(v, 'done', ((Date.now() - t0) / 1000).toFixed(0) + ' s,', all.length, 'floor runs');
  }
  let md = `# Zuzu's Treehouse Beat — per-floor (isolated) study, \`node tests/sim/gravity.js --runs ${runs}\`\n\nEach floor started fresh (buzz 0.6). ² = lap 1 (+8 BPM, same apex, heavier g).\n\n`;
  for (const v of Object.keys(VARIANTS)) {
    const f = path.join(out, `gravity-${v}.json`); if (!fs.existsSync(f)) continue;
    const J = JSON.parse(fs.readFileSync(f, 'utf8'));
    const n0 = J.S.find(s => s.diff === 'normal');
    md += `## ${v}\n\nOverrides: \`${JSON.stringify(J.over)}\`\n\nNormal physics: ` + n0.floors.map((f, i) => `F${i + 1} ${f.bpm} BPM, flight ${F(f.flight, 2)} s, g ${F(f.grav, 2)}`).join(' · ') + '\n\n';
    md += '### clear rate\n\n' + table(J.S, 'clear', P) + '\n### accuracy\n\n' + table(J.S, 'acc', P) + '\n### chord coins missed (share of chord coins)\n\n' + table(J.S.filter(s => s.diff !== 'easy'), 'chordMissRate', P) + '\n### share of all misses that are chord coins\n\n' + table(J.S.filter(s => s.diff !== 'easy'), 'chordShare', P) + '\n';
  }
  fs.writeFileSync(path.join(out, 'gravity.md'), md);
  console.log('gravity.md written');
}
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
