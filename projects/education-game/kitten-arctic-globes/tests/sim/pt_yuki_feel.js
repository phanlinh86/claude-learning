#!/usr/bin/env node
// Yuki's Snow Globes — shake / fold feel probe (report-only; never edits game/). dt 1/120, deterministic replays.
// For each seed (age 4 / 3 / 6, iPad landscape): open two different globes → mismatch; then replay and at offset d after the
// mismatch event tap (A) a third closed globe, (B) one of the two mismatched globes. Records whether the tap is accepted
// (flip / tap event), the response time (tap → open ≥ 0.95 for a settle), and for the auto-closed pair: close → clack,
// close → rock settled (|swing| < 0.01 for good), peak |swing|, and the swing still left when the globe is re-tapped.
//   node tests/sim/pt_yuki_feel.js [--config '{"shakeAmp":0}'] [--seeds 12]
'use strict';
const { YG } = require('./lib');
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const CFG = JSON.parse(get('config', '{}')), NS = +get('seeds', 12), H = 1 / 120;

function toPlay(seed, age) {
  const w = new YG.World({ seed, age, lang: 'en', config: CFG }); w.setViewport(960, 720, { top: 32, right: 0, bottom: 27, left: 0 });
  w.newSession(); let n = 0;
  while (!(w.state === 'round' && w.phase === 'play') && n++ < 20000) { w.update(H); w.drainEvents(); }
  return w;
}
function pick(w) {
  const c = w.cards; const a = c[0], b = c.find(x => x.key !== a.key), d = c.find(x => x !== a && x !== b && x.key !== a.key && x.key !== b.key) || c.find(x => x !== a && x !== b && x.key !== b.key);
  return { a, b, d };
}
function untilMis(w) { let n = 0; for (;;) { w.update(H); const e = w.drainEvents(); if (e.some(x => x.type === 'mismatch')) return; if (n++ > 2000) throw new Error('no mismatch'); } }
function run(seed, age, d, which) {
  const w = toPlay(seed, age), P = pick(w);
  w.pointerDown(P.a.x, P.a.y); w.pointerUp(); w.update(0.3); w.drainEvents();
  w.pointerDown(P.b.x, P.b.y); w.pointerUp(); untilMis(w);
  for (let t = 0; t < d - 1e-9; t += H) { w.update(H); w.drainEvents(); }
  const tgt = which === 'third' ? P.d : P.a, sw0 = Math.abs(tgt.swing), open0 = tgt.open, st0 = tgt.state;
  const n0 = w.events.length; w.pointerDown(tgt.x, tgt.y); w.pointerUp();
  const ev = w.events.slice(n0), acc = ev.some(e => e.type === 'flip') ? 'settle' : ev.some(e => e.type === 'tap') ? 'named' : 'SWALLOWED';
  let resp = null, maxSw = 0;
  if (acc === 'settle') for (let t = 0; t < 1.5; t += H) { w.update(H); w.drainEvents(); maxSw = Math.max(maxSw, Math.abs(tgt.swing)); if (resp === null && tgt.open >= 0.95) resp = t + H; }
  return { acc, resp, sw0, open0, st0, maxSw };
}
function foldProfile(seed, age) {   // the auto-close after the mismatch show
  const w = toPlay(seed, age), P = pick(w), a = P.a;
  w.pointerDown(P.a.x, P.a.y); w.pointerUp(); w.update(0.3); w.drainEvents();
  w.pointerDown(P.b.x, P.b.y); w.pointerUp(); untilMis(w);
  let t = 0, closeT = null, clackT = null, quietT = null, peak = 0, nShake = 0;
  for (; t < 5; t += H) {
    w.update(H);
    for (const e of w.drainEvents()) { if (e.type === 'shake' && e.id === a.id) nShake++; if (e.type === 'clack' && e.id === a.id) clackT = t; }
    if (closeT === null && a.state === 'down') closeT = t;
    if (closeT !== null) { peak = Math.max(peak, Math.abs(a.swing)); if (Math.abs(a.swing) >= 0.01) quietT = null; else if (quietT === null) quietT = t; }
  }
  return { closeT, clack: clackT - closeT, quiet: quietT - closeT, peak, nShake };
}
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
const ages = [3, 4, 6];
console.log('config', JSON.stringify(CFG));
for (const age of ages) {
  const fp = []; for (let s = 1; s <= NS; s++) fp.push(foldProfile(100 + s, age));
  console.log(`\nage ${age}: mismatch show → close at ${mean(fp.map(x => x.closeT)).toFixed(2)} s; close → snow shut (clack) ${mean(fp.map(x => x.clack)).toFixed(2)} s; close → rock quiet (|swing|<0.01) ${mean(fp.map(x => x.quiet)).toFixed(2)} s; peak |swing| ${mean(fp.map(x => x.peak)).toFixed(3)} rad; shakes/fold ${mean(fp.map(x => x.nShake)).toFixed(1)}`);
  console.log('  d after mismatch | third globe: result, tap→open≥0.95 | mismatched globe: result, open at tap, swing at tap, tap→open≥0.95, max swing in settle');
  const D = []; for (let d = 0; d <= 2.6 + 1e-9; d += 0.1) D.push(+d.toFixed(2));
  for (const d of D) {
    const A = [], B = [];
    for (let s = 1; s <= Math.min(NS, 6); s++) { A.push(run(100 + s, age, d, 'third')); B.push(run(100 + s, age, d, 'same')); }
    const res = (X) => { const c = {}; X.forEach(x => c[x.acc] = (c[x.acc] || 0) + 1); return Object.entries(c).map(([k, v]) => k + (v < X.length ? '×' + v : '')).join('/'); };
    const rt = (X) => { const r = X.filter(x => x.resp !== null).map(x => x.resp); return r.length ? mean(r).toFixed(2) + ' s' : '–'; };
    console.log(`  ${d.toFixed(1).padStart(4)} | ${res(A).padEnd(12)} ${rt(A).padEnd(7)} | ${res(B).padEnd(10)} open ${mean(B.map(x => x.open0)).toFixed(2)} swing ${mean(B.map(x => x.sw0)).toFixed(3)} ${rt(B).padEnd(7)} max ${mean(B.map(x => x.maxSw)).toFixed(3)}`);
  }
}
