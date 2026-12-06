#!/usr/bin/env node
// Compare shield-sim results side by side:  node tests/sim/shieldcmp.js <diff> tag1 tag2 ...   (reads results/shield_<tag>.json)
'use strict';
const fs = require('fs');
const path = require('path');
const [diff, ...tags] = process.argv.slice(2);
const f = (v, d) => (v === null || v === Infinity) ? 'never' : isFinite(v) ? v.toFixed(d || 0) : '–';   // JSON turns Infinity into null
const pct = v => isFinite(v) ? (100 * v).toFixed(0) + '%' : '–';
const R = tags.map(t => JSON.parse(fs.readFileSync(path.join(__dirname, 'results', `shield_${t}.json`), 'utf8')));
const models = [...new Set(R.flatMap(r => Object.keys(r.summary).filter(k => k.endsWith('|' + diff)).map(k => k.split('|')[0])))];
console.log(`| Model | Tag | Surv med min | Died ≤10 / ≤20 min | Died loop 1 | Loop 1 cleared | 1st heart lost s | Uptime | Earned/min | Bonks/min | Absorbed | Score med | Loop-1 s/level |`);
console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const m of models) for (let i = 0; i < R.length; i++) {
  const s = R[i].summary[m + '|' + diff]; if (!s) continue;
  console.log(`| ${m} | ${tags[i]} | ${f(s.surv[1], 1)} | ${pct(s.died10)} / ${pct(s.died)} | ${pct(s.diedLoop1)} | ${pct(s.loop1)} | ${f(s.firstHeart)} | ${pct(s.uptime)} | ${f(s.earnMin, 2)} | ${f(s.bonkMin, 2)} | ${pct(s.absShare)} | ${f(s.score[1])} | ${s.lvMed.map(v => f(v)).join('/')} |`);
}
