#!/usr/bin/env node
// How much glow does the 2nd miss really give? (report-only)  node tests/sim/hs_glow2.js [n=200] [--config '{…}'] [--patch glowRefresh]
// After every 2nd wrong peek of an ask: remaining glow of the answer place (s). < 1 s = the promised "2nd miss always glows" is
// effectively lost (the child cannot see a glow that ends right away).
'use strict';
const L = require('./lib'), HR = require('./hs_rules'), PK = L.PK;
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +(args[0] && !args[0].startsWith('--') ? args[0] : 200), config = JSON.parse(get('config', '{}'));
const PATCH = require('./patches').apply(PK, get('patch', ''));
const VPS = Object.keys(L.VIEWPORTS);
console.log('config', JSON.stringify(config), 'patch', PATCH.join(',') || '–');
for (const model of ['typical', 'slow3', 'tapper', 'spammer', 'kaiSand']) {
  const rem = [];
  for (const age of [3, 4, 5]) for (let k = 0; k < N; k++) {
    const vp = L.VIEWPORTS[VPS[k % 4]], w = new PK.World({ seed: 40000 + k * 29 + age, age, lang: k % 2 ? 'vi' : 'en', config });
    w.setViewport(vp.W, vp.H, vp.ins); const d = HR.makeModel(model, w, age, 40001 + k * 29 + age); w.newSession();
    let t = 0;
    while (w.state !== 'sessionDone' && t < 900) { d.step(1 / 30); w.update(1 / 30); t += 1 / 30;
      for (const e of w.drainEvents()) if (e.type === 'wrong' && e.misses === w.cfg.hintAfterMisses) { const A = w._answerF(), p = A && w.placeById(A.home); if (p) rem.push(p._glowT); } }
  }
  const s = rem.slice().sort((a, b) => a - b), lt = x => (100 * rem.filter(v => v < x).length / Math.max(1, rem.length)).toFixed(2);
  console.log(`${model.padEnd(8)} 2nd misses ${rem.length} · glow left after it: mean ${L.mean(rem).toFixed(2)} s, p5 ${L.pct(s, 0.05).toFixed(2)} s · < 0.1 s ${lt(0.1)} % · < 1 s ${lt(1)} % · < 2 s ${lt(2)} %`);
}
