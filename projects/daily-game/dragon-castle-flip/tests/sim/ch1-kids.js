// The guard-rail for the proposal: Chapter 1 on Easy for the three kid models, many seeds, before vs after.
//   node tests/sim/ch1-kids.js [seeds=300]
'use strict';
const L = require('./lib');
const P = require('./players');
const TP = require('./twist-patch');
const N = +(process.argv[2] || 300);
const KIDS = {
  'kid, struggling 4 y': (SF, s) => P.kidPlayer(SF, s, { name: 'kid4', react: [0.8, 1.1], bias: 0.12, errSd: 0.22, forget: 0.08, randomRate: 0.12, misread: 0.10, double: 0.15 }),
  'kid 4–6 (base)': (SF, s) => P.kidPlayer(SF, s),
  'kid, steady 6 y': (SF, s) => P.kidPlayer(SF, s, { name: 'kid6', react: [0.6, 0.8], bias: 0.06, errSd: 0.14, forget: 0.03, randomRate: 0.05, misread: 0.04, double: 0.06 })
};
const out = ['| build | kid | clear Ch1 % | hits in Ch1 (mean) | hearts left at door p50 | 1st point s p50 | max × in Ch1 p50 | Ch1 time-avg × |', '|---|---|---|---|---|---|---|---|'];
for (const [name, SF] of [['before', L.makeRF({})], ['after', L.makeRF({ worldSrc: TP.patchedSource() })]]) {
  for (const [k, mk] of Object.entries(KIDS)) {
    const ms = [];
    for (let s = 1; s <= N; s++) ms.push(L.runGame(SF, mk(SF, s), { diff: 'easy', seed: s, maxTime: 70 }));
    const r = L.summarise(ms);
    out.push('| ' + [name, k, L.f(r.reach1, 1), L.f(r.dawnHits, 2), L.f(r.dawnHearts50, 0), L.f(r.firstPt, 1), L.f(r.maxMultCh[0], 0), L.f(r.avgMult, 2)].join(' | ') + ' |');
  }
}
console.log('Easy Chapter 1 (62 s), ' + N + ' seeds per row\n\n' + out.join('\n'));
