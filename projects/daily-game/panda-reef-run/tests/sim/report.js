// Suki's Cupcake Reef — prints the markdown tables for docs/reports/playtest.md from tests/sim/results/*.json
//   node tests/sim/report.js baseline [proposal]
'use strict';
const path = require('path');
const [A, B] = process.argv.slice(2).map(n => require(path.join(__dirname, 'results', n + '.json')));
const f = (v, d = 0) => v === null || v === undefined || Number.isNaN(v) ? '–' : (+v).toFixed(d);
const GROUPS = ['bot0.3', 'bot0.5', 'bot0.7', 'bot0.9', 'bot1', 'kid4', 'kid', 'kid5', 'kidSlow', 'adult', 'magChaser', 'spamRandom', 'jumpSpam', 'zigzag', 'zigJump', 'idleMid', 'idleSide', 'botAlwaysJump', 'botNeverJump'];
const DIFFS = ['easy', 'normal', 'hard'];
const BIOMES = ['dawn', 'noon', 'sunset', 'night', 'dawn, day 2'];
const KINDS = ['tower', 'blocks', 'ball'];

function overview(R) {
  console.log(`\n| group | survival p10 / p50 / p90 (s) | score p10 / p50 / p90 | reach level 2 / 3 / 5 | 1st cake p50 | 1st hit p10 / p50 | hits tower / blocks / ball | max air / apex (p90) |`);
  console.log('|---|---|---|---|---|---|---|---|');
  for (const d of DIFFS) for (const g of GROUPS) {
    const a = R.agg[`${d}/${g}`]; if (!a) continue;
    console.log(`| ${d} · ${g} | ${f(a.survival.p10)} / ${f(a.survival.p50)} / ${f(a.survival.p90)} | ${f(a.score.p10)} / ${f(a.score.p50)} / ${f(a.score.p90)} | ${f(a.reached.ch2)} / ${f(a.reached.ch3)} / ${f(a.reached.ch5)} % | ${f(a.firstCake.p50, 1)} s | ${f(a.firstHit.p10)} / ${f(a.firstHit.p50)} s${a.firstHit.never ? ` (${f(a.firstHit.never)} % never)` : ''} | ${KINDS.map(k => a.hitsByCause[k]).join(' / ')} | ${f(a.maxAir, 2)} s / ${f(a.maxApex, 2)} u |`);
  }
}
function chapters(R, groups) {
  console.log(`\n| group | ${BIOMES.join(' | ')} |`);
  console.log('|---|---|---|---|---|---|');
  for (const d of DIFFS) for (const g of groups) {
    const a = R.agg[`${d}/${g}`]; if (!a) continue;
    console.log(`| ${d} · ${g} | ` + a.chapters.slice(0, 5).map(c => c.completed ? `${f(c.dur.p50, 1)} s (${f(c.dur.p10, 1)}–${f(c.dur.p90, 1)}), ${f(c.jumps, 0)} jumps, ${f(c.cakes, 0)} cakes` : '–').join(' | ') + ' |');
  }
}
function hits(R, groups) {
  console.log(`\n| group | ${BIOMES.slice(0, 4).map(b => b + ' tower/blocks/ball').join(' | ')} | deaths in level 1 / 2 / 3 / 4 |`);
  console.log('|---|---|---|---|---|---|');
  for (const d of DIFFS) for (const g of groups) {
    const a = R.agg[`${d}/${g}`]; if (!a) continue;
    const cell = c => c.entered ? `${f(c.hitsTotal, 2)} = ${KINDS.map(k => f(c.hitsPerEntered[k], 2)).join(' / ')} (n ${c.entered})` : '–';
    console.log(`| ${d} · ${g} | ${a.chapters.slice(0, 4).map(cell).join(' | ')} | ${a.chapters.slice(0, 4).map(c => f(c.deaths)).join(' / ')} % |`);
  }
}
function beforeAfter(A, B, groups) {
  console.log(`\n| group | survival p50 | reach level 2 | reach level 3 | reach level 5 | level 1 hits | level 2 hits | level 3 hits | level 4 hits |`);
  console.log('|---|---|---|---|---|---|---|---|---|');
  for (const [d, g] of groups) {
    const a = A.agg[`${d}/${g}`], b = B.agg[`${d}/${g}`]; if (!a || !b) continue;
    const ar = (x, y, dd = 0, u = '') => `${f(x, dd)}${u} → **${f(y, dd)}${u}**`;
    console.log(`| ${d} · ${g} | ${ar(a.survival.p50, b.survival.p50, 0, ' s')} | ${ar(a.reached.ch2, b.reached.ch2, 0, ' %')} | ${ar(a.reached.ch3, b.reached.ch3, 0, ' %')} | ${ar(a.reached.ch5, b.reached.ch5, 0, ' %')} | ` +
      [0, 1, 2, 3].map(i => ar(a.chapters[i].hitsTotal, b.chapters[i].hitsTotal, 2)).join(' | ') + ' |');
  }
}

console.log('## overview', A.name); overview(A);
console.log('\n## levels', A.name); chapters(A, ['bot0.5', 'bot1', 'adult', 'kid', 'kidSlow']);
console.log('\n## hits', A.name); hits(A, ['bot0.5', 'bot1', 'adult', 'kid', 'kid5', 'kidSlow']);
if (B) {
  console.log('\n## before/after');
  beforeAfter(A, B, [['easy', 'kidSlow'], ['easy', 'kid4'], ['easy', 'kid'], ['easy', 'kid5'], ['normal', 'kid'], ['normal', 'kidSlow'], ['easy', 'adult'], ['normal', 'adult'], ['hard', 'adult'], ['normal', 'magChaser'], ['easy', 'bot0.3'], ['normal', 'bot0.5'], ['hard', 'bot0.5'], ['normal', 'bot1'], ['hard', 'bot1'], ['easy', 'jumpSpam'], ['easy', 'spamRandom'], ['easy', 'idleMid'], ['normal', 'botAlwaysJump'], ['normal', 'botNeverJump']]);
  console.log('\n## levels', B.name); chapters(B, ['bot1', 'adult', 'kid', 'kidSlow']);
  console.log('\n## hits', B.name); hits(B, ['bot1', 'adult', 'kid', 'kid5', 'kidSlow']);
}
