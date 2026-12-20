// The guard-rail for the proposal: Chapter 1 on Easy for the three kid models, many seeds (current build).
//   node tests/sim/ch1-kids.js [seeds=300]
'use strict';
const L = require('./lib');
const P = require('./players');
const N = +(process.argv[2] || 300), FROM = +(process.argv[4] || 1);
const fs = require('fs'), path = require('path');
// argv[3]: current | old (../dragon-castle-flip world.js: fireflies, same hazard + leaf RNG streams) | both
const WHICH = process.argv[3] || 'current';
const OLD = () => L.makeRF({ worldSrc: fs.readFileSync(path.join(__dirname, '../../../dragon-castle-flip/game/js/world.js'), 'utf8').replace(/\bSF\b/g, 'MK') });
const KIDS = {
  'kid, struggling 4 y': (MK, s) => P.kidPlayer(MK, s, { name: 'kid4', react: [0.8, 1.1], bias: 0.12, errSd: 0.22, forget: 0.08, randomRate: 0.12, misread: 0.10, double: 0.15 }),
  'kid, 3 y': (MK, s) => P.kidPlayer(MK, s, { name: 'kid3', react: [0.9, 1.3], bias: 0.15, errSd: 0.26, forget: 0.12, distract: 0.12, randomRate: 0.15, misread: 0.12, double: 0.18, chase: 0.45 }),
  'kid 4–6 (base)': (MK, s) => P.kidPlayer(MK, s),
  'kid, steady 6 y': (MK, s) => P.kidPlayer(MK, s, { name: 'kid6', react: [0.6, 0.8], bias: 0.06, errSd: 0.14, forget: 0.03, randomRate: 0.05, misread: 0.04, double: 0.06 })
};
const out = ['| build | kid | clear Ch1 % (fails) | hits in Ch1 (mean) | hearts left at door p50 | 1st point s p50 | max × in Ch1 p50 | Ch1 time-avg × |', '|---|---|---|---|---|---|---|---|'];
const builds = [];
// argv[3] may also be 'ov:{json}': the current build with CONFIG overrides merged in (a tuning candidate)
if (WHICH.startsWith('ov:')) builds.push(['candidate ' + WHICH.slice(3), L.makeRF({ overrides: JSON.parse(WHICH.slice(3)) })]);
else if (WHICH !== 'old') builds.push(['current (snowflakes)', L.makeRF({})]);
if (WHICH !== 'current' && !WHICH.startsWith('ov:')) builds.push(['old (fireflies)', OLD()]);
for (const [name, MK] of builds) {
  for (const [k, mk] of Object.entries(KIDS)) {
    const ms = [];
    for (let s = FROM; s < FROM + N; s++) ms.push(L.runGame(MK, mk(MK, s), { diff: 'easy', seed: s, maxTime: 70 }));
    const r = L.summarise(ms);
    out.push('| ' + [name, k, L.f(r.reach1, 1) + ' (' + ms.filter(m => m.levels < 1).length + ')', L.f(r.dawnHits, 2), L.f(r.dawnHearts50, 0), L.f(r.firstPt, 1), L.f(r.maxMultCh[0], 0), L.f(r.avgMult, 2)].join(' | ') + ' |');
  }
}
console.log('Easy Chapter 1 (62 s), ' + N + ' seeds per row\n\n' + out.join('\n'));
