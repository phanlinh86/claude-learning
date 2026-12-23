#!/usr/bin/env node
// Medal shares for candidate thresholds, from a playtest JSON (report-only).
//   node tests/sim/medals.js tests/sim/results/playtest_<tag>.json "700,2500,8000,13000" "600,3000,8500,14000" [models] [diffs]
'use strict';
const fs = require('fs');
const J = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const sets = [], rest = [];
for (const a of process.argv.slice(3)) (/^\d+(,\d+){3}$/.test(a) ? sets : rest).push(a);
const models = rest[0] ? rest[0].split(',') : null, diffs = rest[1] ? rest[1].split(',') : null;
const names = ['none', 'bronze', 'silver', 'gold', 'plat'];
const medal = (s, th) => { let m = 0; th.forEach((v, i) => { if (s >= v) m = i + 1; }); return m; };
const cells = {};
for (const r of J.runs) {
  if (models && !models.includes(r.model)) continue; if (diffs && !diffs.includes(r.diff)) continue;
  (cells[r.model + '|' + r.diff] = cells[r.model + '|' + r.diff] || []).push(r.score);
}
let hdr = '| Model | Diff |', sep = '|---|---|';
for (const s of sets) { hdr += ` ${s}: none/bronze/silver/gold/plat |`; sep += '---|'; }
console.log(hdr); console.log(sep);
for (const k of Object.keys(cells)) {
  const [m, d] = k.split('|'), sc = cells[k];
  let row = `| ${m} | ${d} |`;
  for (const s of sets) {
    const th = s.split(',').map(Number), c = [0, 0, 0, 0, 0];
    for (const v of sc) c[medal(v, th)]++;
    row += ' ' + c.map(x => Math.round(100 * x / sc.length) + '%').join(' / ') + ' |';
  }
  console.log(row);
}
