#!/usr/bin/env node
// Compare hs_playtest JSON reports (tests/sim/out/hs_<tag>.json) side by side: chapter, 4th-tower cut, session, tower.
//   node tests/sim/pt5_compare.js pt5base cfgA cfgB [--models typical,slow3] [--ages 3,4]
'use strict';
const fs = require('fs'), path = require('path');
const a = process.argv.slice(2), opt = k => { const i = a.indexOf('--' + k); if (i < 0) return null; const v = a[i + 1]; a.splice(i, 2); return v; };
const MODELS = (opt('models') || 'typical,slow3,dragger,spammer,tapper,bot0.5').split(','), AGES = (opt('ages') || '3,4,5,6,7').split(',').map(Number);
const tags = a, R = tags.map(t => JSON.parse(fs.readFileSync(path.join(__dirname, 'out', 'hs_' + t + '.json'), 'utf8')));
const f = x => (+x).toFixed(1), p = x => (+x).toFixed(0);
let md = `| age | model | ${tags.map(t => `${t}: chapter mean / p90 · cut % · session mean / p90 / max · tower mean`).join(' | ')} |\n|---|---|${tags.map(() => '---').join('|')}|\n`;
for (const age of AGES) for (const m of MODELS) {
  const cells = R.map(rows => { const r = rows.find(x => x.age === age && x.model === m); return r ? `${f(r.chap)} / ${f(r.chapP90)} · ${p(r.cut)} · ${p(r.ses)} / ${p(r.sesP90)} / ${p(r.sesMax)} · ${f(r.round)}` : '–'; });
  md += `| ${age} | ${m} | ${cells.join(' | ')} |\n`;
}
console.log(md);
