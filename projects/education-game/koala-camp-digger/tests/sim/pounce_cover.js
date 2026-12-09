#!/usr/bin/env node
// Lala's Little Digger — how much of Lala's pounce is hidden behind front-row sand dunes (render.js draws dunes with
// y ≥ bun.y − 40 AFTER Lala unless it lifts her above the front row while she is away). Report-only. Replaces the snow game's
// slide_cover.js. For every cheer frame with bun.slide = 1: the share of her pose box (World.pounceBox) covered by the heap of a
// front-row dune (box x ± 0.45 w, y − h0·(1 − 0.8·dig) … y; holes are flat), split by mood: the leap ('jump') and the dive
// ('dive': only her hind half sticks out, so cover matters most here).
//   node tests/sim/pounce_cover.js [--n 12] [--ages 3,4,6]
'use strict';
const L = require('./lib');
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +get('n', 12), AGES = get('ages', '3,4,6').split(',').map(Number);
const inter = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const res = {};
for (const vp of Object.keys(L.VIEWPORTS)) for (const age of AGES) for (let i = 0; i < N; i++) {
  const w = L.mkWorld({ vp, age, seed: 300 + i * 17 + age, lang: 'en' }), b = L.makeModel('bot0.8', w, age, 9 + i);
  w.newSession(); let t = 0;
  const R = res[vp] = res[vp] || { jump: { f: 0, cov: 0, half: 0 }, dive: { f: 0, cov: 0, half: 0 }, pounces: 0 };
  while (w.state !== 'sessionDone' && t < 900) {
    b.step(1 / 30); w.update(1 / 30); t += 1 / 30;
    for (const e of w.drainEvents()) { if (b.onEvent) b.onEvent(e); if (e.type === 'pounce') R.pounces++; }
    const mood = w.bun.mood;
    if (w.bun.slide > 0 && (mood === 'jump' || mood === 'dive')) {
      const pb = w.pounceBox(), sb = mood === 'dive' ? { x: pb.x, y: pb.y + 0.45 * pb.h, w: pb.w, h: 0.55 * pb.h } : pb;   // dive: the hind half only
      const A = sb.w * sb.h, by = w.layout.bun.y; let c = 0;
      for (const m of w.mounds) if (m.y >= by - 40 && m.pop > 0.3) c += inter(sb, { x: m.x - 0.45 * m.w * m.pop, y: m.y - m.h0 * m.pop * (1 - 0.8 * m.dig), w: 0.9 * m.w * m.pop, h: m.h0 * m.pop * (1 - 0.8 * m.dig) });
      const fr = Math.min(1, c / A), S = R[mood]; S.f++; S.cov += fr; if (fr > 0.5) S.half++;
    }
  }
}
console.log('| viewport | pounces | leap frames | leap: mean hidden · frames > 50 % hidden | dive frames | dive (hind half): mean hidden · frames > 50 % hidden |\n|---|---|---|---|---|---|');
for (const [vp, R] of Object.entries(res)) {
  const p = S => (S.cov / Math.max(1, S.f) * 100).toFixed(1) + ' % · ' + (S.half / Math.max(1, S.f) * 100).toFixed(1) + ' %';
  console.log(`| ${vp} | ${R.pounces} | ${R.jump.f} | ${p(R.jump)} | ${R.dive.f} | ${p(R.dive)} |`);
}
