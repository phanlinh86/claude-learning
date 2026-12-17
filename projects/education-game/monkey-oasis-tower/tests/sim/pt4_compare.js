#!/usr/bin/env node
// Compare hs_pt4 runs: node tests/sim/pt4_compare.js tagA tagB … [--models typical,slow3] → one markdown table of the key numbers.
'use strict';
const fs = require('fs'), path = require('path');
const args = process.argv.slice(2), mi = args.indexOf('--models');
const MOD = mi >= 0 ? args[mi + 1].split(',') : null, tags = args.filter((a, i) => !a.startsWith('--') && (mi < 0 || i !== mi + 1));
const f1 = x => (+x).toFixed(1), f2 = x => (+x).toFixed(2), p0 = x => (+x).toFixed(0);
let md = '| run | age | model | chapter mean / p90 / max s | 4th tower cut % | session mean / p90 / max s | tower mean s | tap→land mean / p90 s | peak swing mean (long runs) rad | <0.05 / >0.25 % | timeout % | prompts fully heard % | final count heard % | gate wait s |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|\n';
for (const t of tags) {
  const rows = JSON.parse(fs.readFileSync(path.join(__dirname, 'out', 'pt4_' + t + '.json'), 'utf8'));
  for (const r of rows) {
    if (MOD && !MOD.includes(r.model)) continue;
    md += `| ${t} | ${r.age} | ${r.model} | ${f1(r.chap)} / ${f1(r.chapP90)} / ${p0(r.chapMax)} | ${p0(r.cut)} | ${p0(r.ses)} / ${p0(r.sesP90)} / ${p0(r.sesMax)} | ${f1(r.round)} | ${f2(r.tapLand)} / ${f2(r.tapLandP90)} | ${f2(r.peak)} (${f2(r.peakLong)}) | ${p0(r.calm)} / ${f1(r.wild)} | ${f1(r.timeout)} | ${r.pr.n ? p0(100 * r.pr.heard / r.pr.n) : '–'} | ${r.tdN ? p0(100 * r.tdHeard / r.tdN) : '–'} | ${f2(r.gate)} |\n`;
  }
}
console.log(md);
