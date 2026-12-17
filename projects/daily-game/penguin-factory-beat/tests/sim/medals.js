// Pim's Leaf Factory — medal shares from the hispeed.js results (runs capped at 8 shifts).
//   node tests/sim/medals.js [variant=proposed]
// Bronze = cleared shift 1; silver / gold / platinum = score ≥ T[0] / T[1] / T[2] (game/js/ui.js UI.MEDALS).
'use strict';
const fs = require('fs');
const path = require('path');

const v = process.argv[2] || 'proposed';
const J = JSON.parse(fs.readFileSync(path.join(__dirname, 'results', `hispeed-core-${v}.json`), 'utf8'));
const SETS = {
  current: { easy: [5000, 20000, 75000], normal: [10000, 35000, 120000], hard: [35000, 110000, 300000] },
  proposed: { easy: [5000, 25000, 90000], normal: [10000, 40000, 160000], hard: [35000, 110000, 300000] }
};
const HUMANS = ['toddler3', 'toddler', 'kid4', 'kid', 'kid6', 'kid6n', 'casual', 'veteran', 'beatOne', 'mashSlow', 'camper', 'bot:0.5', 'bot:0.85'];
const P = x => (100 * x).toFixed(0) + '%';
const pctl = (a, q) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
const medal = (T, sc, cl) => !(cl >= 1) ? 'none' : sc >= T[2] ? 'plat' : sc >= T[1] ? 'gold' : sc >= T[0] ? 'silver' : 'bronze';

console.log(`variant ${v} (${JSON.stringify(J.over)}), ${J.runs} runs per cell\n`);
console.log('| cell | score p10 / p25 / p50 / p75 / p90 | median score after shift 1 / 2 / 4 / 8 |\n|---|---|---|');
for (const s of J.S.filter(s => HUMANS.includes(s.kind))) {
  const k = x => x == null ? '–' : (x / 1000).toFixed(1) + 'k';
  console.log(`| ${s.label} | ${[0.1, 0.25, 0.5, 0.75, 0.9].map(q => k(pctl(s.scores, q))).join(' / ')} | ${[0, 1, 3, 7].map(i => k(s.scoreAt[i])).join(' / ')} |`);
}
for (const [name, T] of Object.entries(SETS)) {
  console.log(`\n### thresholds ${name}: ${JSON.stringify(T)}\n\n| cell | none | bronze | silver | gold | platinum |\n|---|---|---|---|---|---|`);
  for (const s of J.S.filter(s => HUMANS.includes(s.kind))) {
    const c = { none: 0, bronze: 0, silver: 0, gold: 0, plat: 0 };
    s.scores.forEach((sc, i) => c[medal(T[s.diff], sc, s.clearedN[i])]++);
    console.log(`| ${s.label} | ` + ['none', 'bronze', 'silver', 'gold', 'plat'].map(m => P(c[m] / s.n)).join(' | ') + ' |');
  }
}
