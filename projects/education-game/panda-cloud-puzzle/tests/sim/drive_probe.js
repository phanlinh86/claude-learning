#!/usr/bin/env node
// Drive-in geometry per viewport (report-only): the longest train's distance D, drive time T, peak speed, screen-crossing
// speed in screen widths / s, for the current CONFIG or --config '{…}'.   node tests/sim/drive_probe.js [--config '{…}']
'use strict';
const L = require('./lib');
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const config = JSON.parse(get('config', '{}'));
console.log('| viewport | age | D px | T s | peak px/s | peak screen-widths/s | wave → parked s | round → first ask s |\n|---|---|---|---|---|---|---|---|');
for (const vp of Object.keys(L.VIEWPORTS)) for (const age of [3, 4, 6]) {
  const w = L.mkWorld({ age, vp, seed: 77 + age, config }); w.newSession();
  let t = 0, waveT = -1, parkT = -1, askT = -1, vmax = 0, r0 = -1;
  while (t < 30 && askT < 0) { w.update(1 / 120); t += 1 / 120;
    for (const ln of w.lines || []) vmax = Math.max(vmax, Math.abs(ln.vx || 0));
    for (const e of w.drainEvents()) { if (e.type === 'round') r0 = w.time; if (e.type === 'wave') waveT = w.time; if (e.type === 'parked' && parkT < 0) parkT = w.time; if (e.type === 'ask') askT = w.time; } }
  const D = Math.max(...w.lines.map(l => l.inD)), T = w._driveT(), W = L.VIEWPORTS[vp].W;
  console.log(`| ${vp} | ${age} | ${D.toFixed(0)} | ${T.toFixed(2)} | ${vmax.toFixed(0)} | ${(vmax / W).toFixed(2)} | ${(parkT - waveT).toFixed(2)} | ${(askT - r0).toFixed(2)} |`);
}
