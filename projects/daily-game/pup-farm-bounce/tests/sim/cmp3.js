#!/usr/bin/env node
// Before/after per-biome table from hispeed.js --out files:
//   node tests/sim/cmp3.js a.json b.json ... [--models kid4,adult] [--diffs easy] [--zones 2,3]
'use strict';
const fs = require('fs');
function arg(n) { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1].split(',') : null; }
const files = process.argv.slice(2).filter(a => a.endsWith('.json'));
const onlyM = arg('models'), onlyD = arg('diffs'), zones = (arg('zones') || ['0', '1', '2', '3']).map(Number);
const sets = files.map(f => JSON.parse(fs.readFileSync(f)));
const f0 = v => Number.isFinite(v) ? v.toFixed(0) : '-', f1 = v => Number.isFinite(v) ? v.toFixed(1) : '-', f2 = v => Number.isFinite(v) ? v.toFixed(2) : '-';
const pc = v => Number.isFinite(v) ? (100 * v).toFixed(0) + '%' : '-';
const Z = ['orchard', 'meadow', 'patch', 'pond'];
const cols = [['game over', s => pc(s.overPct)], ['biomes p50', s => String(s.lvP50)], ['no-block p90/max', s => f1(s.noBlockP90) + '/' + f1(s.noBlockMax)]];
for (const z of zones) cols.push([Z[z] + ' clear% · p50 s · ♥lost/visit · cycle s', s => { const b = s.byZ[z]; return `${pc(b.clearRate)} · ${f0(b.t50)} · ${f2(b.lostPerVisit)} · ${f2(b.cycle50)}`; }]);
console.log('| model | diff | patch | ' + cols.map(c => c[0]).join(' | ') + ' |');
console.log('|---|---|---|' + cols.map(() => '---:').join('|') + '|');
for (const cell of sets[0].results) {
  if (onlyM && !onlyM.includes(cell.model)) continue;
  if (onlyD && !onlyD.includes(cell.diff)) continue;
  for (const S of sets) {
    const o = S.results.find(c => c.model === cell.model && c.diff === cell.diff); if (!o) continue;
    console.log(`| ${cell.model} | ${cell.diff} | ${S.patch} | ` + cols.map(c => c[1](o.s)).join(' | ') + ' |');
  }
}
