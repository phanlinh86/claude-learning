#!/usr/bin/env node
// Reveal readability + variety per session (report-only): with a fast perfect bot, which pictures appear, with how many
// outline dots, and how often N < the template's minDots (the chalk outline cannot read as the picture before the bloom).
'use strict';
const L = require('../lib'), TC = L.TC;
const n = +(process.argv[2] || 60);
for (const age of [3, 4, 5, 6, 7]) {
  let rounds = 0, below = 0, warmBelow = 0, warm = 0, kite = 0; const per = [], seqSame = [];
  const sessKeys = new Set(); let sameSeq = 0;
  for (let i = 0; i < n; i++) {
    const w = L.mkWorld({ seed: 300 + i * 11 + age, age, vp: 'ipadL' }), b = L.makeModel('bot1', w, age, 5 + i);
    w.newSession(); const tids = [];
    for (let t = 0; t < 900 && w.state !== 'sessionDone'; t += 1 / 30) {
      b.step(1 / 30); w.update(1 / 30);
      for (const e of w.drainEvents()) if (e.type === 'round') {
        rounds++; tids.push(e.templateId);
        const md = TC.Content.minDotsOf(e.templateId);
        if (e.dots < md) below++;
        if (e.round === 0) { warm++; if (e.dots < md) warmBelow++; if (e.templateId === 'kite') kite++; }
      }
    }
    per.push(new Set(tids).size + '/' + tids.length);
    const k = tids.join(','); if (sessKeys.has(k)) sameSeq++; sessKeys.add(k);
  }
  console.log(`age ${age}: rounds ${rounds}, N < minDots ${(below / rounds * 100).toFixed(0)} %, warm-ups N < minDots ${(warmBelow / warm * 100).toFixed(0)} % (kite ${(kite / warm * 100).toFixed(0)} %), distinct pics per session e.g. ${per.slice(0, 5).join(' ')}, identical picture sequences ${sameSeq}/${n}`);
}
