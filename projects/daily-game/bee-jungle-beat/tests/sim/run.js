// Zuzu's Treehouse Beat — high-speed playtest: thousands of headless rounds, bots + human-like models.
//
//   node tests/sim/run.js                 # all cells, 40 runs per cell (≈ 1–3 min on 2 cores)
//   node tests/sim/run.js --runs 15       # fewer runs per cell (quick look)
//   node tests/sim/run.js --only baseline # or --only noChords
//
// Variants: 'baseline' = current JB.DIFFICULTY; 'noChords' = same players without chords (chordsFrom 99),
// to measure what the two-coin chords cost. Writes tests/sim/results/{baseline,noChords}.{md,json},
// compare.md and summary.md. Never touches game code: variants are config overrides to new JB.World.
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const { load } = require('../unit/load.js');
const { makePlayer } = require('./players.js');

const DT = 1 / 60;            // frame dt; the world sub-steps at 1/120 s and players fire with exact offsets
const MAX_LEVELS = 8;         // two full climbs of the treehouse (Root Hollow → Moon Lookout ×2)
const NAMES = ['Root Hollow', 'Vine Lounge', 'Rain Deck', 'Moon Lookout'];
const NO_CHORDS = { chordsFrom: 99 };
const VARIANTS = { baseline: {}, noChords: NO_CHORDS };

/* ===================== one run ===================== */
function simRun(JB, diff, kind, seed, over) {
  const cfg = Object.assign({}, JB.DIFFICULTY[diff], over || {});
  const w = new JB.World({ seed, config: cfg });
  const p = makePlayer(JB, w, kind, seed);
  const rec = { diff, kind, seed, levels: [], firstCatch: null, deathCause: null, dead: false, playTime: 0, chordMiss: 0 };
  let cur = null, lastNeg = null;
  const newLevel = (e) => { cur = { level: e.level, cleared: false, songLen: w.songLen, t0: w.time, wall: 0, notes: w.notes.length, hit: 0, miss: 0, early: 0, minG: w.groove, endG: 0 }; rec.levels.push(cur); };
  w.drainEvents().forEach(e => { if (e.type === 'level') newLevel(e); });
  const tCap = 200 * MAX_LEVELS;
  while (w.time < tCap) {
    p.step(DT); w.update(DT);
    if (w.state === 'playing') rec.playTime += DT;
    for (const e of w.drainEvents()) {
      switch (e.type) {
        case 'level': newLevel(e); break;
        case 'hit': cur.hit++; if (rec.firstCatch === null) rec.firstCatch = w.time; break;
        case 'miss': { cur.miss++; if (e.early) cur.early++; lastNeg = e.early ? 'early miss' : 'miss'; const n = w._noteById(e.id); if (n && n.chord) rec.chordMiss++; break; }
        case 'cleared': cur.cleared = true; cur.wall = w.time - cur.t0; cur.endG = w.groove; break;
        case 'dead': rec.dead = true; rec.deathCause = lastNeg; cur.wall = w.time - cur.t0; break;
      }
    }
    if (cur) cur.minG = Math.min(cur.minG, w.groove);
    if (w.state === 'dead') break;
    if (w.levelsCleared >= MAX_LEVELS) break;
  }
  const s = w.stats;
  Object.assign(rec, { score: w.score, cleared: w.levelsCleared, taps: s.taps, perfect: s.perfect, good: s.good, miss: s.miss,
    early: s.early, sun: s.sun, chords: s.chords, maxCombo: w.maxCombo, player: p.desc && p.desc.name });
  return rec;
}

/* ===================== cells ===================== */
const BOT_SKILLS = [0.2, 0.4, 0.6, 0.8, 1];
function cells(runs) {
  const out = [];
  for (const d of ['easy', 'normal', 'hard'])
    for (const s of BOT_SKILLS) out.push({ diff: d, kind: 'bot:' + s, runs: s === 1 ? Math.min(10, runs) : runs });
  const H = [
    ['easy', 'toddler'], ['easy', 'kid'], ['normal', 'kid'],
    ['easy', 'casual'], ['normal', 'casual'], ['hard', 'casual'],
    ['easy', 'camper'], ['normal', 'camper'], ['hard', 'camper'],
    ['easy', 'spamOne'], ['easy', 'spamFast'],
    ['normal', 'spamBoth'], ['normal', 'spamAlt'], ['normal', 'spamOne'], ['normal', 'spamFast'],
    ['hard', 'spamBoth'], ['hard', 'spamAlt'],
    ['easy', 'mashSlow'], ['easy', 'beatOne'],
    ['normal', 'mashSlowBoth'], ['normal', 'beatBoth'], ['hard', 'beatBoth'],
    ['easy', 'idle'], ['normal', 'idle']
  ];
  for (const [d, k] of H) out.push({ diff: d, kind: k, runs: k === 'idle' ? Math.min(20, runs) : runs });
  return out;
}

/* ===================== workers ===================== */
if (!isMainThread) {
  const JB = load();
  const { jobs, over } = workerData;
  parentPort.postMessage(jobs.map(j => { const r = simRun(JB, j.diff, j.kind, j.seed, over); r.cell = j.cell; return r; }));
  return;
}

function runAll(cellList, over) {
  const jobs = [];
  cellList.forEach((c, ci) => { for (let s = 1; s <= c.runs; s++) jobs.push({ cell: ci, diff: c.diff, kind: c.kind, seed: s * 101 + ci * 7 }); });
  const nW = Math.max(1, Math.min(os.cpus().length, 8));
  const parts = Array.from({ length: nW }, () => []);
  jobs.forEach((j, i) => parts[i % nW].push(j));              // interleave so workers get similar loads
  return Promise.all(parts.map(p => new Promise((res, rej) => {
    const wk = new Worker(__filename, { workerData: { jobs: p, over } });
    wk.on('message', res); wk.on('error', rej);
  }))).then(rs => {
    const by = cellList.map(() => []);
    rs.flat().forEach(r => by[r.cell].push(r));
    return by;
  });
}

/* ===================== stats ===================== */
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
const pctl = (a, q) => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
const P = (x) => isNaN(x) ? '–' : (100 * x).toFixed(0) + ' %';
const F = (x, d = 1) => isNaN(x) ? '–' : x.toFixed(d);
const K = (x) => isNaN(x) ? '–' : (x >= 1000 ? (x / 1000).toFixed(1) + 'k' : x.toFixed(0));

function summarize(c, runs) {
  const n = runs.length;
  const reach = (L) => runs.filter(r => r.cleared >= L).length / n;
  const acc = runs.map(r => { const tot = r.perfect + r.good + r.miss; return tot ? (r.perfect + r.good) / tot : 0; });
  const perLevel = [];
  for (let L = 0; L < MAX_LEVELS; L++) {
    const at = runs.map(r => r.levels[L]).filter(Boolean);
    perLevel.push({ reached: at.length, clear: at.length ? at.filter(x => x.cleared).length / at.length : NaN,
      acc: mean(at.map(x => x.hit / Math.max(1, x.hit + x.miss))) });
  }
  const hist = Array(MAX_LEVELS + 1).fill(0); runs.forEach(r => hist[r.cleared]++);
  const deaths = runs.filter(r => r.dead);
  return {
    label: `${c.diff} · ${c.kind}`, n,
    clearL1: reach(1), reachL3: reach(2), reachL5: reach(4), all: reach(MAX_LEVELS),
    medLv: pctl(runs.map(r => r.cleared), 0.5), meanLv: mean(runs.map(r => r.cleared)),
    score: mean(runs.map(r => r.score)), s10: pctl(runs.map(r => r.score), 0.1), s50: pctl(runs.map(r => r.score), 0.5), s90: pctl(runs.map(r => r.score), 0.9),
    acc: mean(acc), early: mean(runs.map(r => r.early / Math.max(1, r.miss))),
    firstCatch: pctl(runs.filter(r => r.firstCatch !== null).map(r => r.firstCatch), 0.5),
    noCatch: runs.filter(r => r.firstCatch === null).length / n,
    chordsPerSong: mean(runs.map(r => r.chords / Math.max(1, r.levels.length))),
    chordMissPerSong: mean(runs.map(r => r.chordMiss / Math.max(1, r.levels.length))),
    dead: deaths.length / n,
    perLevel, hist
  };
}

const LVN = Array.from({ length: MAX_LEVELS }, (_, i) => NAMES[i % 4] + (i >= 4 ? '²' : ''));
function tables(S, title) {
  let md = `## ${title}\n\n`;
  md += '### Overview\n\n| cell | runs | clear L1 | reach L3 | reach L5 (lap 2) | clear all 8 | median levels | accuracy | early share of misses | score p10 / p50 / p90 | first catch (s) | chords caught / song | chord coins missed / song |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|\n';
  for (const s of S) md += `| ${s.label} | ${s.n} | ${P(s.clearL1)} | ${P(s.reachL3)} | ${P(s.reachL5)} | ${P(s.all)} | ${s.medLv} | ${P(s.acc)} | ${P(s.early)} | ${K(s.s10)} / ${K(s.s50)} / ${K(s.s90)} | ${s.noCatch > 0.5 ? 'never' : F(s.firstCatch, 1)} | ${F(s.chordsPerSong, 2)} | ${F(s.chordMissPerSong, 2)} |\n`;
  md += '\n### Survival per level (clear rate of the runs that reached it; n reached in brackets)\n\n| cell | ' + LVN.join(' | ') + ' |\n|---|' + '---|'.repeat(MAX_LEVELS) + '\n';
  for (const s of S) md += `| ${s.label} | ` + s.perLevel.map(l => l.reached ? `${P(l.clear)} (${l.reached})` : '–').join(' | ') + ' |\n';
  md += '\n### Levels cleared: distribution (% of runs)\n\n| cell | ' + Array.from({ length: MAX_LEVELS + 1 }, (_, i) => i).join(' | ') + ' |\n|---|' + '---|'.repeat(MAX_LEVELS + 1) + '\n';
  for (const s of S) md += `| ${s.label} | ` + s.hist.map(h => h ? (100 * h / s.n).toFixed(0) : '·').join(' | ') + ' |\n';
  return md + '\n';
}

/* ===================== chart analysis (no player needed) ===================== */
function chartAnalysis(JB) {
  let md = '## Chart analysis (30 seeds per difficulty)\n\n| diff | level | bpm | song s | coins | coins/s | sun | chords | eighth-gap drum jumps | gravity | flight s (beats) | apex y |\n|---|---|---|---|---|---|---|---|---|---|---|---|\n';
  for (const d of ['easy', 'normal', 'hard']) for (let L = 0; L < MAX_LEVELS; L++) {
    let notes = 0, song = 0, gold = 0, ej = 0, bpm = 0, ch = 0, wref = null; const SEEDS = 30;
    for (let s = 1; s <= SEEDS; s++) {
      const w = new JB.World({ seed: s * 13, config: JB.DIFFICULTY[d] }); w.startLevel(L);
      const ns = w.notes; bpm = w.bpm; wref = w; notes += ns.length; song += w.songLen;
      gold += ns.filter(n => n.kind === 'sun').length; ch += ns.filter(n => n.chord).length / 2;
      for (let i = 1; i < ns.length; i++) if (ns[i].lane !== ns[i - 1].lane && ns[i].beat > ns[i - 1].beat && ns[i].beat - ns[i - 1].beat <= 0.5 + 1e-9) ej++;
    }
    md += `| ${d} | ${L + 1} ${LVN[L]} | ${bpm} | ${F(song / SEEDS)} | ${F(notes / SEEDS)} | ${F(notes / song, 2)} | ${F(gold / SEEDS, 1)} | ${F(ch / SEEDS, 1)} | ${F(ej / SEEDS, 2)} | ${wref.gravKind} ${F(wref.grav, 2)} | ${F(wref.flight, 2)} (${wref.flightBeats}) | ${F(wref.apexY, 2)} |\n`;
  }
  return md + '\n';
}

/* ===================== main ===================== */
async function main() {
  const args = process.argv.slice(2);
  const runs = args.includes('--runs') ? +args[args.indexOf('--runs') + 1] : 40;
  const only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : Object.keys(VARIANTS);
  const JB = load();
  const outDir = path.join(__dirname, 'results');
  fs.mkdirSync(outDir, { recursive: true });
  const cl = cells(runs);
  const hdr = (t) => `# Zuzu's Treehouse Beat — ${t}\n\nGenerated by \`node tests/sim/run.js --runs ${runs}\` on ${new Date().toISOString().slice(0, 10)} (dt ${DT.toFixed(4)} s, max ${MAX_LEVELS} levels per run, deterministic seeds).\n\n`;
  const t0 = Date.now(), res = {};
  for (const v of only) {
    const over = VARIANTS[v];
    const by = await runAll(cl, over);
    const S = cl.map((c, i) => summarize(c, by[i]));
    res[v] = S;
    const cfgTxt = Object.keys(over).length ? 'Overrides on top of `JB.DIFFICULTY`:\n```js\n' + JSON.stringify(over) + '\n```\n\n' : 'Current `JB.DIFFICULTY` (no overrides).\n\n';
    fs.writeFileSync(path.join(outDir, v + '.md'), hdr(v) + cfgTxt + tables(S, v) + (v === 'baseline' ? chartAnalysis(JB) : ''));
    fs.writeFileSync(path.join(outDir, v + '.json'), JSON.stringify(S));
    console.log(v, 'done', ((Date.now() - t0) / 1000).toFixed(0) + ' s');
    S.forEach(s => console.log(s.label.padEnd(24), 'L1', P(s.clearL1).padStart(5), 'L3', P(s.reachL3).padStart(5), 'L5', P(s.reachL5).padStart(5), 'all', P(s.all).padStart(5), 'acc', P(s.acc).padStart(5), 'p50', K(s.s50).padStart(6), 'chords/song', F(s.chordsPerSong, 2)));
  }
  // compare + summary from whatever JSONs exist
  const J = {};
  for (const v of Object.keys(VARIANTS)) { const f = path.join(outDir, v + '.json'); if (fs.existsSync(f)) J[v] = JSON.parse(fs.readFileSync(f, 'utf8')); }
  if (J.baseline && J.noChords) {
    let md = hdr('with chords vs without chords') + 'Each cell: **with chords** (baseline) vs without (`chordsFrom: 99`).\n\n| cell | clear L1 | reach L3 | reach L5 | median levels | accuracy | score p50 |\n|---|---|---|---|---|---|---|\n';
    J.baseline.forEach((b, i) => {
      const o = J.noChords[i], c = (f) => `**${f(b)}** / ${f(o)}`;
      md += `| ${b.label} | ${c(s => P(s.clearL1))} | ${c(s => P(s.reachL3))} | ${c(s => P(s.reachL5))} | ${c(s => String(s.medLv))} | ${c(s => P(s.acc))} | ${c(s => K(s.s50))} |\n`;
    });
    fs.writeFileSync(path.join(outDir, 'compare.md'), md);
  }
  if (J.baseline) {
    const B = J.baseline, by = l => B.find(s => s.label === l) || {};
    const pick = ['easy · toddler', 'easy · kid', 'normal · kid', 'normal · casual', 'hard · casual', 'easy · bot:0.2', 'normal · bot:0.4', 'normal · bot:0.6', 'hard · bot:0.6', 'normal · spamBoth', 'normal · beatBoth', 'hard · spamBoth', 'easy · spamFast', 'easy · idle', 'normal · idle'];
    let md = hdr('summary (headline numbers)') + '| player | clear L1 | reach L3 | reach L5 | median levels | accuracy | score p50 | chords caught / song |' + (J.noChords ? ' reach L5 without chords |' : '') + '\n|---|---|---|---|---|---|---|---|' + (J.noChords ? '---|' : '') + '\n';
    for (const l of pick) {
      const s = by(l); if (!s.label) continue;
      const o = J.noChords && J.noChords.find(x => x.label === l);
      md += `| ${l} | ${P(s.clearL1)} | ${P(s.reachL3)} | ${P(s.reachL5)} | ${s.medLv} | ${P(s.acc)} | ${K(s.s50)} | ${F(s.chordsPerSong, 2)} |` + (o ? ` ${P(o.reachL5)} |` : '') + '\n';
    }
    md += '\nFull tables: `baseline.md`, `noChords.md`, `compare.md`.\n';
    fs.writeFileSync(path.join(outDir, 'summary.md'), md);
    console.log('summary.md written');
  }
}
module.exports = { simRun, summarize, MAX_LEVELS };
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
