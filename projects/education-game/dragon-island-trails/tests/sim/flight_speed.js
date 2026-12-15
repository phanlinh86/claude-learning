#!/usr/bin/env node
// Where does Bon fly fast? Peak |v| of the flight body per state and per cause (report-only).
//   node tests/sim/flight_speed.js [--n 6] [--ages 4,7] [--config '{…}']   (SIM_PATCH works)
'use strict';
const L = require('./lib');
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +get('n', 6), AGES = get('ages', '4,7').split(',').map(Number), CONFIG = JSON.parse(get('config', '{}')), MODEL = get('model', 'typical');
const VPS = ['iphoneP', 'iphoneL', 'ipadL', 'ipadP', 'ipadAir'];
const by = {}, peaks = { first: [], resume: [], stroke: [] };
for (const age of AGES) for (let i = 0; i < N; i++) {
  const w = L.mkWorld({ age, seed: 700 + i * 13 + age, vp: VPS[i % 5], config: CONFIG }), kid = L.makeModel(MODEL, w, age, 900 + i), F = w.bon.fly;
  w.newSession();
  let t = 0, seg = null, lastStroke = -1;
  while (w.state !== 'sessionDone' && t < 1500) {
    kid.step(1 / 30); w.update(1 / 30); t += 1 / 30;
    for (const e of w.drainEvents()) {
      kid.onEvent(e);
      if (e.type === 'bonFly' && (e.state === 'takeoff' || e.state === 'ride')) { if (seg) peaks[seg.k].push(seg.v); seg = { k: e.state === 'takeoff' ? 'first' : 'resume', v: 0 }; }
      if (e.type === 'strokeDone') { if (seg) peaks[seg.k].push(seg.v); seg = { k: 'stroke', v: 0 }; }
      if (e.type === 'bonFly' && (e.state === 'home' || e.state === 'perch' || e.state === 'loop') && seg) { peaks[seg.k].push(seg.v); seg = null; }
    }
    const v = Math.hypot(F.vx, F.vy), s = F.state;
    if (s !== 'perch') { const b = by[s] = by[s] || { max: 0, sum: 0, n: 0, over: 0 }; b.max = Math.max(b.max, v); b.sum += v; b.n++; if (v > 1200) b.over++; }
    if (seg && (s === 'ride' || s === 'takeoff' || s === 'hover')) seg.v = Math.max(seg.v, v);
  }
}
for (const s in by) console.log(s.padEnd(8), 'max', Math.round(by[s].max), 'mean', Math.round(by[s].sum / by[s].n), 'frames>1200', (by[s].over / by[s].n * 100).toFixed(1) + '%');
for (const k in peaks) console.log('peak after', k.padEnd(7), 'n', peaks[k].length, 'mean', Math.round(L.mean(peaks[k])), 'p90', Math.round(L.pct(peaks[k], 0.9)), '>1200', (peaks[k].filter(v => v > 1200).length / Math.max(1, peaks[k].length) * 100).toFixed(0) + '%');
