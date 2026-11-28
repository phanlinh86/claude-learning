#!/usr/bin/env node
// Pooled (all chapters) bumps per MINUTE in calm vs each gust direction, from tests/sim/out/wind-<tag>.json
// (written by wind.js), plus what the bumps in each direction's window hit (counter = the floor).
//   node tests/sim/dirstats.js base
'use strict';
const fs = require('fs');
const path = require('path');
const LEN = [2.2, 2.5, 2.8, 3.0];
for (const tag of process.argv.slice(2)) {
  const res = JSON.parse(fs.readFileSync(path.join(__dirname, 'out', `wind-${tag}.json`), 'utf8')).filter(r => r.type === 'round');
  console.log(`\n## ${tag}: bumps/min, closed loop, all chapters pooled (window = push start → push end + 1 s)\n`);
  console.log('| diff | player | calm | up | down | back | fwd | floor share in down / up windows | hanger share in back window vs calm | ≤ 0.6 s after a fwd push |');
  console.log('|---|---|---|---|---|---|---|---|---|---|');
  for (const diff of ['easy', 'normal', 'hard']) for (const p of ['kid4', 'kid6', 'adult', 'bot0.85', 'bot1']) {
    const rs = res.filter(r => r.diff === diff && r.player === p); if (!rs.length) continue;
    let secs = 0, wSecs = 0, bumps = 0, wBumps = 0;
    for (const r of rs) for (let L = 0; L < 4; L++) { secs += r.ch[L].secs; wSecs += r.ch[L].wSecs; bumps += r.ch[L].bumps; wBumps += r.ch[L].wBumps; }
    const calm = 60 * (bumps - wBumps) / (secs - wSecs);
    const gs = rs.flatMap(r => r.gusts.filter(g => !g.cut && g.level < 4));
    const cell = d => { const a = gs.filter(g => g.dir === d); if (a.length < 10) return '–'; const s = a.reduce((x, g) => x + LEN[g.level] + 1, 0); const v = 60 * a.reduce((x, g) => x + g.main, 0) / s; return `${v.toFixed(2)} (${(v / calm).toFixed(2)}×, ${a.length})`; };
    const hits = d => gs.filter(g => g.dir === d).flatMap(g => g.b);
    const share = (arr, f) => arr.length ? (100 * arr.filter(f).length / arr.length).toFixed(0) + ' %' : '–';
    const fl = b => b.kind === 'counter', hg = b => b.kind === 'hang';
    const fwd = hits('fwd');
    console.log(`| ${diff} | ${p} | ${calm.toFixed(2)} | ${['up', 'down', 'back', 'fwd'].map(cell).join(' | ')} | ${share(hits('down'), fl)} / ${share(hits('up'), fl)} (n ${hits('down').length}/${hits('up').length}) | ${share(hits('back'), hg)} (n ${hits('back').length}) | ${share(fwd, b => b.dt <= 0.6)} (n ${fwd.length}) |`);
  }
}
