#!/usr/bin/env node
// Score milestones from a playtest JSON: score after L1 / loop 1 / loop 2 / loop 3 and score percentiles.
//   node tests/sim/milestones.js tests/sim/results/playtest_<tag>.json [models] [diffs]
'use strict';
const fs = require('fs');
const J = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const models = process.argv[3] ? process.argv[3].split(',') : null, diffs = process.argv[4] ? process.argv[4].split(',') : null;
const q = (a, p) => { a = a.filter(v => v != null && isFinite(v)).sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : NaN; };
const cells = {};
for (const r of J.runs) { if (models && !models.includes(r.model)) continue; if (diffs && !diffs.includes(r.diff)) continue; (cells[r.model + '|' + r.diff] = cells[r.model + '|' + r.diff] || []).push(r); }
console.log('| Model | Diff | Score med after L1 / L4 (loop 1) / L8 (loop 2) / L12 (loop 3) | Final score p20/p50/p80/p95 | Survival min p50 |');
console.log('|---|---|---|---|---|');
for (const k in cells) {
  const rs = cells[k], [m, d] = k.split('|');
  const at = L => q(rs.map(r => r.lvScore && r.lvScore[L] != null ? r.lvScore[L] : null), 0.5);
  const sc = rs.map(r => r.score);
  console.log(`| ${m} | ${d} | ${[0, 3, 7, 11].map(L => isFinite(at(L)) ? at(L) : '–').join(' / ')} | ${[0.2, 0.5, 0.8, 0.95].map(p => q(sc, p)).join(' / ')} | ${(q(rs.map(r => r.t), 0.5) / 60).toFixed(1)} |`);
}
