// Suki's Cupcake Reef — quick A/B of candidate CONFIG patches on the groups that matter (kid on Easy, casual adult, bots).
//   node tests/sim/explore.js [seeds] [name,name,…]      (SIM_GROUPS=wide for more groups)
// Patches deep-merge into a copy of SR.World.CONFIG (arrays element-wise, e.g. zones: [{gapK: 1.5}]).
'use strict';
const { playRound, aggregate } = require('./playtest');
const seeds = +(process.argv[2] || 120);
const CANDIDATES = {
  base: null,
  gap0: { zones: [{ gapK: 1.5 }] },                         // roomier first level
  hitZ18: { hitZPad: 0.18 },                                // a little more forgiving in depth
  hearts6: { difficulty: { easy: { hearts: 6 } } },
  easySlow: { difficulty: { easy: { speed: 5.0 } } },
  react12: { difficulty: { easy: { react: 1.25 } } },
  night085: { zones: [null, null, null, { speedK: 0.85 }] },  // slower at night
  night095: { zones: [null, null, null, { speedK: 0.95 }] },
  nightGap: { zones: [null, null, null, { gapK: 1.25 }] },   // roomier night
  hopLow: { jumpV: 5.0, g: 12.5 },                          // a slightly lower, equally long swim-hop (apex 1.0 u)
  magnetOften: { magnetEvery: [14, 18] },                   // more magnets
  magnetLong: { difficulty: { easy: { magnetDur: 11 }, normal: { magnetDur: 9 } } },   // longer magnets
  sunsetBall2: { zones: [null, null, { patterns: { ball: 2 } }] },
  ballSlow: { ballSpeed: [1.0, 1.5] },
  t2noon1: { zones: [null, { patterns: { tower2: 1 } }] },
  hitZ20: { hitZPad: 0.2 },
  nightGapSlow: { zones: [null, null, null, { gapK: 1.25, speedK: 0.85 }] },
  noonSoft: { zones: [null, { patterns: { blocks1: 2, cakeArc: 1, cakeLine: 3 }, gapK: 1.25 }] },
  sunsetSoft: { zones: [null, null, { patterns: { ball: 2 }, gapK: 1.3 }] },
  kidPack: { hitZPad: 0.2, zones: [null, { gapK: 1.25 }, { patterns: { ball: 2 }, gapK: 1.3 }, { gapK: 1.25 }] },
  kidPack2: { hitZPad: 0.2, zones: [null, { gapK: 1.25, patterns: { blocks1: 2, cakeArc: 1, cakeLine: 3 } }, { patterns: { ball: 2 }, gapK: 1.3 }, { gapK: 1.25, speedK: 0.85 }] },
  react14: { difficulty: { easy: { react: 1.4 } } },
  easyPack: { hitZPad: 0.2, difficulty: { easy: { react: 1.35 } }, zones: [null, null, { patterns: { ball: 2 } }, { gapK: 1.25 }] },
  easyPack6: { hitZPad: 0.2, difficulty: { easy: { hearts: 6, react: 1.35 } }, zones: [null, null, { patterns: { ball: 2 } }, { gapK: 1.25 }] },
  easyPack6b: { hitZPad: 0.2, difficulty: { easy: { hearts: 6, react: 1.35 } }, zones: [null, { gapK: 1.25 }, { patterns: { ball: 2 }, gapK: 1.3 }, { gapK: 1.25 }] },
  narrow: { kinds: { tower: { w: 0.3 } }, heroHalfW: 0.25 }   // slightly more forgiving side clearance
};
const only = process.argv[3] ? process.argv[3].split(',') : Object.keys(CANDIDATES);
const GROUPS = process.env.SIM_GROUPS === 'wide'
  ? [['kid', 'easy', 0, 300], ['adult', 'normal', 0, 300], ['adult', 'hard', 0, 300], ['bot', 'normal', 0.5, 300], ['bot', 'hard', 0.5, 300], ['bot', 'easy', 0.3, 300]]
  : process.env.SIM_GROUPS === 'main'
  ? [['kid', 'easy', 0, 300], ['kid5', 'easy', 0, 300], ['adult', 'normal', 0, 300], ['adult', 'hard', 0, 300], ['bot', 'normal', 0.5, 300], ['bot', 'hard', 1, 300]]
  : process.env.SIM_GROUPS === 'kid'
  ? [['kid', 'easy', 0, 300], ['kid5', 'easy', 0, 300], ['adult', 'normal', 0, 300]]
  : process.env.SIM_GROUPS === 'kids'
  ? [['kid4', 'easy', 0, 300], ['kid', 'easy', 0, 300], ['kid5', 'easy', 0, 300], ['bot', 'hard', 1, 300]]
  : [['kid', 'easy', 0, 300], ['kid5', 'easy', 0, 300], ['kid', 'normal', 0, 200], ['adult', 'normal', 0, 300], ['bot', 'normal', 0.5, 300], ['bot', 'hard', 1, 300]];
for (const name of only) {
  const patch = CANDIDATES[name], line = [];
  for (const [model, diff, skill, maxT] of GROUPS) {
    const recs = [];
    for (let s = 1; s <= seeds; s++) recs.push(playRound({ model, diff, skill, seed: s, maxT }, patch));
    const a = aggregate(recs, maxT), c = a.chapters;
    line.push(`${model}${skill || ''}/${diff}: hits b1 ${c[0].hitsTotal.toFixed(2)} b2 ${c[1].hitsTotal.toFixed(2)} b3 ${c[2].hitsTotal.toFixed(2)} b4 ${c[3].hitsTotal.toFixed(2)}` +
      ` reach b2 ${a.reached.ch2}% b3 ${a.reached.ch3}% b5 ${a.reached.ch5}% surv50 ${a.survival.p50} (t/b/b ${a.hitsByCause.tower}/${a.hitsByCause.blocks}/${a.hitsByCause.ball})`);
  }
  console.log(name.padEnd(9), line.join(' | '));
}
