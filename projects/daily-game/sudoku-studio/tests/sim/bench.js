#!/usr/bin/env node
// Sudoku Studio — generator benchmark + difficulty report (node, no deps).
//   node tests/sim/bench.js [seedsPerCell=30] [WxH ...]
// Prints the timing table (p50/p95/max ms per size x difficulty) and the difficulty table (givens %,
// hardest-technique mix, level hit rate, uniqueness) as markdown, and writes tests/sim/results/bench.json.
'use strict';
const fs = require('fs');
const path = require('path');
const { load } = require('../unit/load');

const S = load(['rng.js', 'sudoku.js']).Sudoku;
const N = +process.argv[2] || 30;
const only = process.argv.slice(3).map(s => s.split('x').map(Number));
const sizes = only.length ? only : S.SIZES.map(s => [s[0], s[1]]);
const q = (arr, p) => arr[Math.min(arr.length - 1, Math.floor(p * arr.length))];

const rows = [];
for (const [bw, bh] of sizes) {
  const n = bw * bh, cells = n * n;
  for (const d of S.LEVELS) {
    const ts = [], gv = [], tiers = [0, 0, 0, 0, 0], tech = {};
    let hit = 0, unique = 0, score = 0;
    for (let s = 1; s <= N; s++) {
      const t0 = performance.now();
      const p = S.generateSync({ bw, bh, difficulty: d, seed: 1000 + s });
      ts.push(performance.now() - t0);
      gv.push(p.givens);
      if (p.grade.level === d) hit++;
      if (S.solve(p.puzzle, bw, bh, 2).count === 1) unique++;
      score += p.grade.score;
      let top = 0;
      for (const k in p.grade.techniques) { top = Math.max(top, S.TIER[k]); tech[k] = (tech[k] || 0) + p.grade.techniques[k]; }
      tiers[top]++;
    }
    ts.sort((a, b) => a - b); gv.sort((a, b) => a - b);
    const row = {
      size: `${bw}x${bh}`, n, level: d, band: S.bands(n)[S.LEVELS.indexOf(d)],
      p50: q(ts, 0.5), p95: q(ts, 0.95), max: ts[ts.length - 1],
      givensMin: gv[0], givensMax: gv[gv.length - 1], givensAvg: gv.reduce((a, b) => a + b, 0) / N,
      pctMin: 100 * gv[0] / cells, pctMax: 100 * gv[gv.length - 1] / cells,
      tiers: tiers.map(t => Math.round(100 * t / N)), hit: hit / N, unique: unique / N, score: score / N,
      tech: Object.fromEntries(Object.entries(tech).map(([k, v]) => [k, +(v / N).toFixed(1)]))
    };
    rows.push(row);
    process.stderr.write(`${row.size} ${d} p50 ${row.p50.toFixed(1)} p95 ${row.p95.toFixed(1)} ms\n`);
  }
}

const f0 = x => x.toFixed(0), f1 = x => x.toFixed(1);
let out = `### Generation time (node ${process.version}, ${N} seeds per cell, ms)\n\n| Box | Grid | Easy p50 / p95 | Medium p50 / p95 | Hard p50 / p95 | Expert p50 / p95 | worst |\n|---|---|---|---|---|---|---|\n`;
for (const [bw, bh] of sizes) {
  const r = rows.filter(x => x.size === `${bw}x${bh}`);
  out += `| ${bw}×${bh} | ${bw * bh}×${bw * bh} | ${r.map(x => `${f1(x.p50)} / ${f1(x.p95)}`).join(' | ')} | ${f0(Math.max(...r.map(x => x.max)))} |\n`;
}
out += `\n### Difficulty (givens, hardest technique needed, % of puzzles)\n\n| Box | Level | Band (givens) | Givens % | Singles | Intersect. | Pairs | Triples/X-wing | Score | Level hit | Unique |\n|---|---|---|---|---|---|---|---|---|---|---|\n`;
for (const r of rows) {
  out += `| ${r.size} | ${r.level} | ${r.band[0]}–${r.band[1]} | ${f0(r.pctMin)}–${f0(r.pctMax)} | ${r.tiers[0]} | ${r.tiers[1]} | ${r.tiers[2]} | ${r.tiers[3]} | ${f0(r.score)} | ${f0(100 * r.hit)} % | ${f0(100 * r.unique)} % |\n`;
}
console.log(out);
const dir = path.join(__dirname, 'results');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'bench.json'), JSON.stringify({ node: process.version, seeds: N, rows }, null, 1));
fs.writeFileSync(path.join(dir, 'bench.md'), out);
