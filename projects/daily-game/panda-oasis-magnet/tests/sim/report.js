#!/usr/bin/env node
// Tables for the playtest report from tests/sim/playtest.js result files.
//   node tests/sim/report.js <tag> results/pt/<x>-main.json [more.json …]   → markdown on stdout
'use strict';
const fs = require('fs');
const { summary, f, pc, sum, q } = require('./playtest.js');

const tag = process.argv[2];
const res = process.argv.slice(3).flatMap(p => JSON.parse(fs.readFileSync(p, 'utf8')).rounds);
const G = {};
for (const r of res) { const k = r.m + '|' + r.d + (r.ns ? '|ns' : '') + (r._kid ? '|z0' : ''); (G[k] = G[k] || []).push(r); }
const S = {}; for (const k in G) S[k] = summary(G[k]);
const D3 = ['easy', 'normal', 'hard'];
const L = [];

const main = ['bot0', 'bot0.3', 'bot0.6', 'bot0.8', 'bot1', 'kid4lazy', 'kid4', 'kid6', 'adult'];
if (main.some(m => D3.some(d => S[m + '|' + d]))) {
  L.push(`#### ${tag} — players × difficulty (one loop = 4 chapters; a run stops at game over or after the loop)`);
  L.push('| player | diff | n | chapter clear % pa / ba / du / st | loop | s/chapter median pa / ba / du / st | 1st coin med (p90) s | dry spell med (p90) s | bump/min | magnets grabbed/chapter | magnets missed/min | sink % | air % | score p10 / med / p90 |');
  L.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const m of main) for (const d of D3) { const a = S[m + '|' + d]; if (!a) continue;
    L.push(`| ${m} | ${d} | ${a.n} | ${a.clear.map(x => isNaN(x) ? '–' : Math.round(x * 100)).join(' / ')} | ${pc(a.loop)} | ${a.tMed.map(x => f(x)).join(' / ')} | ${f(a.first, 1)} (${f(a.firstP90, 1)}) | ${f(a.gapMed, 1)} (${f(a.gapP90, 1)}) | ${f(a.pinchMin, 2)} | ${f(a.shZone, 2)} | ${f(a.blocksMin, 2)} | ${pc(a.melt)} | ${pc(a.air)} | ${a.score.map(x => f(x)).join(' / ')} |`); }
  L.push('');
}

// magnet counterfactual: same seeds, magnetEvery = ∞
const sh = Object.keys(S).filter(k => k.endsWith('|ns') && !k.includes('|z0'));
if (sh.length) {
  L.push(`#### ${tag} — magnet counterfactual (same seeds, magnet switched off)`);
  L.push('| player | diff | magnets grabbed/run | missed/run | loop with / without | game over with / without | palms clear with / without | median chapters cleared with / without |');
  L.push('|---|---|---|---|---|---|---|---|');
  for (const k of sh) { const a = S[k.replace('|ns', '')], b = S[k]; if (!a) continue; const [m, d] = k.split('|');
    L.push(`| ${m} | ${d} | ${f(a.shields, 2)} | ${f(a.blocks, 2)} | ${pc(a.loop)} / ${pc(b.loop)} | ${pc(a.over)} / ${pc(b.over)} | ${pc(a.clear[0])} / ${pc(b.clear[0])} | ${f(a.zonesMed)} / ${f(b.zonesMed)} |`); }
  L.push('');
}

// first chapter on Easy for small kids
const kz = ['kid4lazy', 'kid4', 'kid6'].filter(m => S[m + '|easy|z0']);
if (kz.length) {
  L.push(`#### ${tag} — first chapter (Palm Spring) on Easy, small kids (magnet on; "no magnet" = same seeds without it)`);
  L.push('| child | n | cleared ≤ 400 s | time p10 / med / p90 s | 1st coin med (p90) s | dry spell med (p90) s | bumps med (mean) | bump-free | hearts left min of 5 | sink % | cleared w/o magnet |');
  L.push('|---|---|---|---|---|---|---|---|---|---|---|');
  for (const m of kz) { const g = G[m + '|easy|z0'], a = S[m + '|easy|z0'], b = S[m + '|easy|ns|z0'];
    const zs = g.map(r => r.zones[0]); const minH = Math.min(...g.map(r => r.hearts));
    L.push(`| ${m} | ${a.n} | ${pc(a.clear[0])} | ${f(a.tP10[0])} / ${f(a.tMed[0])} / ${f(a.tP90[0])} | ${f(a.first, 1)} (${f(a.firstP90, 1)}) | ${f(a.gapMed, 1)} (${f(a.gapP90, 1)}) | ${f(a.z0pinch)} (${f(a.z0hearts, 2)}) | ${pc(a.z0pinchFree)} | ${minH} | ${pc(a.melt)} | ${b ? pc(b.clear[0]) : '–'} |`); }
  L.push('');
}

const ex = ['idle', 'corner', 'spout', 'hugRock', 'circleTight', 'circleWide', 'spam', 'zigzag', 'holdLeft', 'holdUp', 'holdDown', 'holdDiag', 'pingpong'];
if (ex.some(m => S[m + '|easy'])) {
  L.push(`#### ${tag} — exploit / spam players (300 s cap)`);
  L.push('| strategy | diff | n | palms clear | chapters cleared med | survival med s | game over | bump/min | score med | score/min |');
  L.push('|---|---|---|---|---|---|---|---|---|---|');
  for (const m of ex) for (const d of D3) { const a = S[m + '|' + d]; if (!a) continue;
    L.push(`| ${m} | ${d} | ${a.n} | ${pc(a.clear[0])} | ${f(a.zonesMed)} | ${f(a.survMed)} | ${pc(a.over)} | ${f(a.pinchMin, 2)} | ${f(a.score[1])} | ${f(a.scoreMin)} |`); }
  L.push('');
}
console.log(L.join('\n'));
