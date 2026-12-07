// Tansy's Dino Egg Dash — oracle on the hits of ONE level (e.g. night = 4): were the night hits avoidable at all?
//   node tests/sim/oracle_level.js <model> <diff> <level 1-based> <maxHits> [patch.json]
'use strict';
const fs = require('fs');
const { playRound } = require('./playtest');
const { check } = require('./oracle');
const [model, diff, level, maxHits, pf] = process.argv.slice(2);
const patch = pf ? JSON.parse(fs.readFileSync(pf, 'utf8')) : null;
let n = 0, bad = 0; const kinds = {};
for (let s = 1; s <= 400 && n < +maxHits; s++) {
  const r = playRound({ model, diff, seed: s, maxT: 480, skill: 0.9 }, patch);
  r.hits.forEach((h, hi) => {
    if (h.level !== +level - 1 || n >= +maxHits) return;
    n++;
    const o = check({ model, diff, seed: s, hitT: h.t, prevHitT: hi ? r.hits[hi - 1].t : 0, skill: 0.9 }, patch, { leads: [2.5] });
    kinds[h.kind] = (kinds[h.kind] || 0) + 1;
    if (!o.avoidable) { bad++; console.log(`UNAVOIDABLE seed ${s} t=${h.t} ${h.kind} vis ${h.vis} lane ${h.lane}`); }
  });
}
console.log(`${model}/${diff} level ${level}: ${n} hits checked (${JSON.stringify(kinds)}), ${bad} unavoidable`);
