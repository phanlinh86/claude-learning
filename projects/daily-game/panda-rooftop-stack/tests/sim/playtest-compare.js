// Before/after tables: node tests/sim/playtest-compare.js VARIANT [VARIANT…] [--rows regexp]
// Reads results/playtest-base.json and results/playtest-<VARIANT>[-partial].json, prints base → variant.
'use strict';
const fs = require('fs');
const path = require('path');
const R = require('./playtest-report');
const OUT = path.join(__dirname, 'results');
const args = process.argv.slice(2);
const ri = args.indexOf('--rows'), rowsRe = ri >= 0 ? new RegExp(args.splice(ri, 2)[1]) : null;
const load = (v) => { for (const fn of ['playtest-' + v + '.json', 'playtest-' + v + '-partial.json']) { const p = path.join(OUT, fn); if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8')).rows; } throw new Error('no results for ' + v); };
const base = load('base');
const KEYS = [['game over %', 'over', 0], ['survival p50 s', 'surv50', 0], ['score p50', 'score50', 0], ['Moon clear %', 'moonClear', 0], ['Moon time p50 s', 'moonT', 0],
  ['Moon hearts lost', 'moonLoss', 1], ['Mars clear %', 'C1', 0], ['level time p50 s', 'lvT', 0], ['planets p50', 'levels50', 0], ['magnets caught / level', 'caughtPerLv', 2],
  ['magnetic drops %', 'magShare', 0], ['hearts lost / level', 'lossPerLv', 2], ['Perfect %', 'perf', 0]];
const out = [];
for (const v of args) {
  out.push(`#### base → ${v}`, '', R.compare(base, load(v), KEYS, rowsRe), '');
}
console.log(out.join('\n'));
fs.writeFileSync(path.join(OUT, 'compare-' + args.join('+') + '.md'), out.join('\n') + '\n');
