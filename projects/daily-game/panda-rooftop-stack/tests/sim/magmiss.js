// Magnetic drops by plain landing offset e (boxes from the target at release) → outcome, from results/playtest-<variant>.json.
'use strict';
const fs = require('fs'), path = require('path');
const v = process.argv[2] || 'base';
const d = JSON.parse(fs.readFileSync(path.join(__dirname, 'results', 'playtest-' + v + '.json'), 'utf8')).rows;
const B = [[0, 0.5], [0.5, 1.0], [1.0, 1.4], [1.4, 1.8], [1.8, 99]];
const acc = B.map(() => ({ n: 0, perfect: 0, edge: 0, miss: 0 }));
for (const games of Object.values(d)) for (const g of games) for (const r of g.magDrops) {
  if (!r.out) continue; const i = B.findIndex(([a, b]) => r.e >= a && r.e < b); acc[i].n++; acc[i][r.out]++;
}
const lines = ['| plain offset at release (boxes) | magnetic drops | Perfect % | stays (edge) % | miss % |', '|---|---|---|---|---|'];
B.forEach(([a, b], i) => { const x = acc[i]; lines.push(`| ${a}–${b === 99 ? '∞' : b} | ${x.n} | ${(100 * x.perfect / (x.n || 1)).toFixed(1)} | ${(100 * x.edge / (x.n || 1)).toFixed(1)} | ${(100 * x.miss / (x.n || 1)).toFixed(1)} |`); });
console.log(lines.join('\n'));
