#!/usr/bin/env node
// Diagnostics for the playtest report: what happens inside > 30 s no-progress gaps (slow3 / wrongstart), and which pick
// topics ask the same thing twice in a row.   node tests/sim/playtest/diag.js [model] [age] [n]
'use strict';
const L = require('../lib'), M = require('./models'), { VPS } = require('./run');
const TC = L.TC;
const model = process.argv[2] || 'slow3', age = +(process.argv[3] || 3), n = +(process.argv[4] || 60);
const gapEv = {}, rep = {}, gaps = []; let nG = 0;
for (let i = 0; i < n; i++) {
  const vk = Object.keys(VPS)[i % 4], vp = VPS[vk];
  const w = new TC.World({ seed: 900 + i * 7, age, lang: 'en' }); w.setViewport(vp.W, vp.H, vp.ins); w.tapMoveMin = 24;
  const kid = M.makeModel(model, w, age, 77 + i, 720 / vp.css);
  w.newSession();
  let last = 0, buf = [], prevAsk = null;
  for (let t = 0; t < 1800 && w.state !== 'sessionDone'; t += 1 / 30) {
    kid.step(1 / 30); w.update(1 / 30);
    for (const e of w.drainEvents()) { kid.onEvent && kid.onEvent(e);
      if (e.type === 'round') prevAsk = null;
      if (e.type === 'ask' && e.mode === 'pick') { const k = JSON.stringify(e.params); const r = rep[w.topic] = rep[w.topic] || { asks: 0, same: 0 }; r.asks++; if (k === prevAsk) r.same++; prevAsk = k; }
      if (e.type === 'ask' || e.type === 'connect') {
        if (w.time - last > 30 && w.state === 'round') { nG++; const c = {}; buf.forEach(x => { c[x] = (c[x] || 0) + 1; gapEv[x] = (gapEv[x] || 0) + 1; }); gaps.push({ gap: +(w.time - last).toFixed(1), topic: w.topic, vp: vk, ev: c }); }
        last = w.time; buf = [];
      } else if (!['dust', 'lineDone', 'dotPop', 'sparkles', 'puff', 'hop', 'bugTurn'].includes(e.type)) buf.push(e.type);
    }
  }
}
console.log(model, age, 'gaps > 30 s:', nG, 'event totals in gaps', JSON.stringify(gapEv));
gaps.slice(0, 8).forEach(g => console.log(JSON.stringify(g)));
console.log('same ask twice in a row by topic', JSON.stringify(rep));
