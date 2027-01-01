#!/usr/bin/env node
// Toto's Barn Doors — door reveal vs the child's next tap (report-only; never edits game/).
// Per mismatch: how long BOTH pictures are readable (open ≥ 0.9) at the same time, how long the 2nd picture is readable,
// the gap 2nd tap → doors readable, and how the show ended (timed fold vs third-tap reset). Per turn: 1st picture readable
// → child's 2nd tap (does the child get to look at the first picture before choosing?).
//   node tests/sim/pt_reveal.js [--n 30] [--ages 3,4,5] [--drivers typical,slow3,toddler,tapper,spammer] [--config '{…}']
'use strict';
const PT = require('./pt_lib'), FD = PT.FD;
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const n = +get('n', 30), config = JSON.parse(get('config', '{}'));
const ages = get('ages', '3,4,5,6,7').split(',').map(Number), drivers = get('drivers', 'typical,slow3,toddler,tapper,spammer').split(',');
const VPS = ['iphoneP', 'iphoneL', 'ipadL', 'ipadP'];
const pct = (a, p) => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))]; };
const f = (x) => (isFinite(x) ? x.toFixed(2) : '–');

function run(age, driver, seed, vp) {
  const V = PT.VP[vp], w = new FD.World({ seed, age, lang: seed % 2 ? 'vi' : 'en', config });
  w.setViewport(V.W, V.H, V.ins);
  const drv = PT.makeDriver(driver, w, age, seed * 31 + 7), dt = 1 / 30, R = { both: [], second: [], lag: [], early: 0, mis: 0, firstLook: [] };
  const vis = {}, tapT = {};   // card id → time it became readable / was tapped
  let pend = null;              // current mismatch {a, b, tb, bothFrom}
  let firstOpenAt = -1, firstId = null;
  const pd = w.pointerDown.bind(w);
  w.pointerDown = (x, y) => {
    const n0 = w.events.length, r = pd(x, y), ev = w.events.slice(n0), fl = ev.find(e => e.type === 'flip');
    if (fl) {
      const id = fl.id !== undefined ? fl.id : (w.open[w.open.length - 1]);
      tapT[id] = w.time;
      if (w.open.length === 2 && !w._mis && firstId !== null && id !== firstId && vis[firstId] >= 0) R.firstLook.push(w.time - vis[firstId]);
      if (w.open.length === 1) firstId = id;
      if (pend && !pend.done) { pend.early = true; }
    }
    return r;
  };
  w.newSession(); w.drainEvents();
  let t = 0;
  while (t < 1200 && w.state !== 'sessionDone') {
    drv.step(dt); w.update(dt); t += dt;
    for (const e of w.drainEvents()) if (e.type === 'mismatch') { pend = { a: e.a, b: e.b, tb: tapT[e.b] !== undefined ? tapT[e.b] : w.time, bothFrom: -1, bFrom: -1, done: false, early: false }; R.mis++; }
    if (w.state !== 'round') { pend = null; continue; }
    for (const c of w.cards) {
      const v = c.flip > 0.9 && c.open >= 0.9;
      if (v && !(vis[c.id] >= 0)) vis[c.id] = w.time;
      if (!v) vis[c.id] = -1;
    }
    if (pend && !pend.done) {
      const a = w.cardById(pend.a), b = w.cardById(pend.b), va = vis[pend.a] >= 0, vb = vis[pend.b] >= 0;
      if (vb && pend.bFrom < 0) { pend.bFrom = w.time; R.lag.push(w.time - pend.tb); }
      if (va && vb && pend.bothFrom < 0) pend.bothFrom = w.time;
      if (pend.bFrom >= 0 && (!va || !vb)) {
        R.both.push(pend.bothFrom >= 0 ? w.time - pend.bothFrom : 0); R.second.push(w.time - pend.bFrom);
        if (pend.early) R.early++; pend.done = true;
      }
      if (!a || !b) pend.done = true;
    }
  }
  return R;
}

let md = `## Door reveal vs next tap — ${n} sessions per age × driver${Object.keys(config).length ? ' · config ' + JSON.stringify(config) : ''}\n\n`;
md += '| driver | age | mismatches | 2nd tap → readable p50 | both readable p10 / p50 / p90 (s) | < 1.5 s | ended by 3rd tap | 1st picture readable → 2nd tap p10 / p50 |\n|---|---|---|---|---|---|---|---|\n';
let seed = 91000;
for (const d of drivers) for (const a of ages) {
  const A = { both: [], second: [], lag: [], early: 0, mis: 0, firstLook: [] };
  for (let k = 0; k < n; k++) { const r = run(a, d, seed++, VPS[k % 4]); for (const key of ['both', 'second', 'lag', 'firstLook']) A[key].push(...r[key]); A.early += r.early; A.mis += r.mis; }
  md += `| ${d} | ${a} | ${A.mis} | ${f(pct(A.lag, 0.5))} | ${f(pct(A.both, 0.1))} / ${f(pct(A.both, 0.5))} / ${f(pct(A.both, 0.9))} | ${(100 * A.both.filter(x => x < 1.5).length / Math.max(1, A.both.length)).toFixed(1)}% | ${(100 * A.early / Math.max(1, A.both.length)).toFixed(1)}% | ${f(pct(A.firstLook, 0.1))} / ${f(pct(A.firstLook, 0.5))} |\n`;
}
console.log(md);
