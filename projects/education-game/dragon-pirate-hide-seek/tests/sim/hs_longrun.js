#!/usr/bin/env node
// Re-run one hs_rules repro seed without the 1500 s cap: does the session finish eventually?  node tests/sim/hs_longrun.js <seed> <age> <model> <lang> <vp>
'use strict';
const L = require('./lib'), HR = require('./hs_rules'), PK = L.PK;
require('./patches').apply(PK, process.env.PATCH || '');   // PATCH=viCun,noSameLook node tests/sim/hs_longrun.js …
const [seed, age, model, lang, vpn] = process.argv.slice(2); const vp = L.VIEWPORTS[vpn];
const w = new PK.World({ seed: +seed, age: +age, lang }); w.setViewport(vp.W, vp.H, vp.ins);
const d = HR.makeModel(model, w, +age, +seed + 1); w.newSession();
let t = 0, asks = 0, finds = 0, long = 0, a0 = 0;
while (w.state !== 'sessionDone' && t < 6000) { d.step(1 / 30); w.update(1 / 30); t += 1 / 30;
  for (const e of w.drainEvents()) { if (e.type === 'ask') { asks++; a0 = w.time; } if (e.type === 'found') { finds++; long = Math.max(long, w.time - a0); } } }
console.log(JSON.stringify({ done: w.state === 'sessionDone', time: +w.time.toFixed(0), asks, finds, longestAsk: +long.toFixed(0), taps: d.stats && d.stats.taps }));
