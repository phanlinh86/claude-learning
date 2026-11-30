#!/usr/bin/env node
// Before / after table of two (or more) hs_parent.js runs: node tests/sim/parent_compare.js base t1 [t2 …] [--models typical,slow3]
'use strict';
const fs = require('fs'), path = require('path');
const args = process.argv.slice(2), mi = args.indexOf('--models'), models = mi >= 0 ? args[mi + 1].split(',') : null;
const tags = args.filter((a, i) => !a.startsWith('--') && (mi < 0 || i !== mi + 1));
const load = t => JSON.parse(fs.readFileSync(path.join(__dirname, 'out', 'parent_' + t + '.json'), 'utf8')).rows;
const runs = tags.map(load), f = (x, d = 1) => (+x).toFixed(d);
const cols = [['session min', r => f(r.sess)], ['chapter s (p10)', r => f(r.chap) + ' (' + f(r.chapP10) + ')'], ['round s', r => f(r.round)],
  ['wait → next step answerable / spoken', r => f(r.wStepI, 2) + ' / ' + f(r.wStepP, 2)], ['wait → next round answerable / spoken', r => f(r.wRoundI, 2) + ' / ' + f(r.wRoundP, 2)],
  ['watching %', r => f(r.watch)], ['ignored taps %', r => f(r.ignPct)], ['hints / assists per round', r => f(r.hint, 2) + ' / ' + f(r.assist, 2)], ['3★ %', r => f(r.st[0])],
  ['lines / min (talk %)', r => f(r.lpm) + ' (' + f(r.talk) + ')'], ['aborted', r => String(r.aborted)]];
const out = ['| model | age | run | ' + cols.map(c => c[0]).join(' | ') + ' |', '|---|---|---|' + cols.map(() => '---').join('|') + '|'];
for (const r0 of runs[0]) {
  if (models && !models.includes(r0.model)) continue;
  runs.forEach((rows, k) => { const r = rows.find(x => x.model === r0.model && x.age === r0.age); if (r) out.push(`| ${r.model} | ${r.age} | ${tags[k]} | ` + cols.map(c => c[1](r)).join(' | ') + ' |'); });
}
console.log(out.join('\n'));
