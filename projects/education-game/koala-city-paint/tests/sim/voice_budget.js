#!/usr/bin/env node
// Speech-time budget of tests/sim/out/voice_<tag>.json: which event each utterance answers (the latest world event ≤ 250 ms
// before it was queued) and how many seconds of speech each event type costs per minute; prompt lengths in chars / seconds.
//   node tests/sim/voice_budget.js <tag>
'use strict';
const fs = require('fs'), path = require('path');
const data = JSON.parse(fs.readFileSync(path.join(__dirname, 'out', 'voice_' + (process.argv[2] || 'child') + '.json'), 'utf8'));
for (const s of data) {
  const U = s.ulog, ev = s.ev, min = (ev[ev.length - 1].v - ev[0].v) / 60000, by = {}, cnt = {}, pl = [];
  let j = 0;
  for (const u of U) {
    while (j + 1 < ev.length && ev[j + 1].v <= u.q + 5) j++;
    let k = j; while (k > 0 && ['flick', 'splat', 'dotPop', 'puff', 'hop', 'sparkles', 'filled', 'sweep', 'stepDone', 'soft', 'whoosh', 'dip', 'shellPop'].includes(ev[k].type)) k--;
    const e = ev[k], key = e && u.q - e.v < 400 ? e.type : 'queued/other';
    const sec = ((u.end || u.start + u.dur) - u.start) / 1000;
    by[key] = (by[key] || 0) + sec; cnt[key] = (cnt[key] || 0) + 1;
    if (key === 'ask') pl.push(u.text.length);
  }
  const tot = Object.values(by).reduce((a, b) => a + b, 0);
  console.log(`${s.age} ${s.lang}: ${min.toFixed(1)} min, speech ${(tot / 60 / min * 100).toFixed(0)} %, prompt chars mean ${(pl.reduce((a, b) => a + b, 0) / Math.max(1, pl.length)).toFixed(0)} (max ${Math.max(...pl)})`);
  console.log('   ' + Object.keys(by).sort((a, b) => by[b] - by[a]).map(k => `${k} ${(by[k] / min).toFixed(1)} s/min (${cnt[k]})`).join(' · '));
}
