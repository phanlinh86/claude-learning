#!/usr/bin/env node
// Post-hoc tables from tests/sim/out/wind-<tag>.json (written by wind.js).
//   node tests/sim/analyze.js base            # closed-loop bump rate per gust direction vs calm, per chapter
'use strict';
const fs = require('fs');
const path = require('path');
const files = process.argv.slice(2);
const LEN = { easy: [2.2, 2.5, 2.8, 3.0], normal: [2.2, 2.5, 2.8, 3.0], hard: [2.2, 2.5, 2.8, 3.0] };
for (const f of files) {
  const res = JSON.parse(fs.readFileSync(path.join(__dirname, 'out', `wind-${f}.json`), 'utf8')).filter(r => r.type === 'round');
  console.log(`\n## ${f}: bumps/s in the window of each gust direction (push start → end + 1 s; closed loop) vs calm\n`);
  console.log('| diff | player | ch | calm | up | down | back | fwd |');
  console.log('|---|---|---|---|---|---|---|---|');
  for (const diff of ['easy', 'normal', 'hard']) for (const p of ['kid4', 'kid6', 'adult', 'bot0.6', 'bot0.85', 'bot1']) {
    const rs = res.filter(r => r.diff === diff && r.player === p);
    if (!rs.length) continue;
    for (const L of [0, 1, 2, 3]) {
      const gs = rs.flatMap(r => r.gusts.filter(g => g.level === L && !g.cut));
      if (gs.length < 20) continue;
      const s = k => rs.reduce((a, r) => a + r.ch[L][k], 0);
      const calm = (s('bumps') - s('wBumps')) / (s('secs') - s('wSecs'));
      const cell = d => { const a = gs.filter(g => g.dir === d); if (a.length < 10) return '–'; const rate = a.reduce((x, g) => x + g.main, 0) / (a.length * (LEN[diff][L] + 1)); return `${rate.toFixed(3)} (${(rate / calm).toFixed(2)}×)`; };
      console.log(`| ${diff} | ${p} | ${L + 1} | ${calm.toFixed(3)} | ${['up', 'down', 'back', 'fwd'].map(cell).join(' | ')} |`);
    }
  }
}
