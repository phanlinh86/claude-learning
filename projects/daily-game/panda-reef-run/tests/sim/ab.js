// Suki's Cupcake Reef — A/B of the playtest CONFIG candidates on the groups that matter (playtest 2026-12-22).
//   node tests/sim/ab.js [seeds=80] [name,name,…]
'use strict';
const { playRound, aggregate } = require('./playtest');
const seeds = +(process.argv[2] || 80);
const C = {
  base: null,
  noon125: { zones: [null, { gapK: 1.25 }] },
  noon130: { zones: [null, { gapK: 1.3 }] },
  hitZ15: { hitZPad: 0.15 },
  buf25: { jumpBuffer: 0.25 },
  logThin: { kinds: { blocks: { d: 0.14 } } },
  magVis: { magnetSwirl: 1.5, magnetLift: 2.2 },
  logLow: { kinds: { blocks: { h: 0.36 } } },
  hz15buf: { hitZPad: 0.15, jumpBuffer: 0.25 },
  final: { hitZPad: 0.15, magnetSwirl: 1.5, magnetLift: 2.2 },
  pack: { magnetSwirl: 1.5, magnetLift: 2.2, zones: [null, { gapK: 1.25 }] }
};
const only = process.argv[3] ? process.argv[3].split(',') : Object.keys(C);
const G = process.env.KIDS ? [['kidSlow', 'easy'], ['kid', 'easy'], ['kid5', 'easy'], ['kid4', 'easy']] : [['kidSlow', 'easy'], ['kid', 'easy'], ['kid5', 'easy'], ['kid', 'normal'], ['adult', 'normal'], ['bot', 'hard', 1]];
for (const name of only) {
  const line = [];
  for (const [model, diff, skill] of G) {
    const recs = []; for (let s = 1; s <= seeds; s++) recs.push(playRound({ model, diff, skill: skill || 0.9, seed: s, maxT: 360 }, C[name]));
    const a = aggregate(recs, 360), c = a.chapters;
    line.push(`${model}/${diff}: L1 ${c[0].hitsTotal.toFixed(2)} L2 ${c[1].hitsTotal.toFixed(2)} L3 ${c[2].hitsTotal.toFixed(2)} L4 ${c[3].hitsTotal.toFixed(2)} →L3 ${a.reached.ch3}% →L5 ${a.reached.ch5}% surv ${a.survival.p50} sc ${a.score.p50}`);
  }
  console.log(name.padEnd(8), line.join(' | '));
}
