#!/usr/bin/env node
// Bao's Comet Nursery — controlled "feel" test per gravity (report only).
//   node tests/sim/feel.js [--n=20]
// A) one egg dropped from Bao's paws onto the empty floor: fall time, impact speed, bounce apex, bounces, settle time
// B) the SAME scripted drop sequence (x, kind from a seed; 1.1 s apart) played at each gravity: drop→land time,
//    bounce apex of each drop after its first contact, settled pile top, packing Σarea/(9·top), merges, settle time
'use strict';
const { load } = require('../unit/load');
const PSM = load(['rng.js', 'world.js']);
const W = PSM.World, C = W.CONFIG, K = W.KINDS;
const arg = (k, d) => { const a = process.argv.find(s => s.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const N = +arg('n', 20), H = 1 / 120;
const out = s => process.stdout.write(s + '\n');
const mean = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN;
const q = (a, p) => { if (!a.length) return NaN; const b = a.slice().sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(p * b.length))]; };
const f = (v, d) => (v == null || isNaN(v)) ? '—' : v.toFixed(d == null ? 2 : d);
const GS = [['Sunny', 1], ['Meteor', 0.6], ['Breeze', 1.3], ['Comet', 0.45], ['Meteor Easy', 0.7], ['Breeze Easy', 1.225], ['Comet Easy', 0.5875]];

out('A) one egg from the paws (y 11.3) onto the empty floor');
out('| zone | gK | kind | fall s | impact u/s | 1st bounce apex u (px @38) | bounces > 0.01 u | still (< 0.05 u/s) after s |');
out('|---|---|---|---|---|---|---|---|');
for (const [name, g] of GS) for (const kind of [1, 3, 6]) {
  const w = new W({ seed: 1 }); w.setGravity(g, true);
  const e = w.spawnEgg(kind, 4.5, C.HOLD_Y, { falling: true });
  let t = 0, land = null, imp = 0, apex = 0, bounces = 0, up = false, still = null, lastVy = 0, peak = 0;
  while (t < 6) {
    const vy0 = e.vy; w.step(H); t += H;
    if (land === null && !e.falling) { land = t; imp = -vy0; }
    if (land !== null) {
      if (e.vy > 0.05 && !up) { up = true; peak = e.y; }
      if (up) { peak = Math.max(peak, e.y); if (e.vy <= 0) { up = false; const hgt = peak - e.r; if (hgt > 0.01) { bounces++; if (!apex) apex = hgt; } } }
      if (still === null && Math.hypot(e.vx, e.vy) < 0.05 && e.y - e.r < 0.01 && t - land > 0.05) still = t - land;
    }
    lastVy = e.vy;
  }
  out(`| ${name} | ${g} | ${kind} | ${f(land)} | ${f(imp, 1)} | ${f(apex, 3)} (${f(apex * 38, 1)}) | ${bounces} | ${f(still)} |`);
}

out(`\nB) the same scripted 30-drop sequence at each gravity (${N} seeds; drop every 1.1 s at a seeded x, kinds 1–3)`);
out('| zone | gK | drop→land s p50 | bounce apex after 1st contact u p50 / p90 / max | merges | settled top u p50 | packing | settle after last drop s p50 / max | max speed u/s | bad |');
out('|---|---|---|---|---|---|---|---|---|---|');
for (const [name, g] of GS) {
  const fall = [], apex = [], tops = [], pack = [], settle = []; let merges = 0, vmax = 0, bad = 0;
  for (let s = 0; s < N; s++) {
    const w = new W({ seed: 1 }); w.setGravity(g, true); w.levelGoal = 1e9;
    const rng = new PSM.RNG(900 + s);
    const track = new Map();
    let t = 0;
    for (let d = 0; d < 30; d++) {
      const kind = 1 + Math.floor(rng.next() * 3), r = K[kind - 1].r, x = r + rng.next() * (C.NEST_W - 2 * r);
      const e = w.spawnEgg(kind, x, C.HOLD_Y, { falling: true });
      track.set(e.id, { t0: t, land: null, y0: null, max: 0 });
      for (let i = 0; i < 1.1 / H; i++) {
        w.step(H); t += H;
        for (const ev of w.drainEvents()) if (ev.type === 'merge') merges++;
        for (const q2 of w.eggs) {
          const tr = track.get(q2.id); if (!tr) continue;
          if (tr.land === null && !q2.falling) { tr.land = t; tr.y0 = q2.y; }
          else if (tr.land !== null && t - tr.land < 0.6) tr.max = Math.max(tr.max, q2.y - tr.y0);
          vmax = Math.max(vmax, Math.hypot(q2.vx, q2.vy));
          if (!(q2.x === q2.x) || q2.x < q2.r - 1e-6 || q2.x > C.NEST_W - q2.r + 1e-6 || q2.y < q2.r - 1e-6) bad++;
        }
      }
    }
    for (const tr of track.values()) if (tr.land !== null) { fall.push(tr.land - tr.t0); apex.push(tr.max); }
    let st = null;
    for (let i = 0; i < 6 / H; i++) { w.step(H); w.drainEvents(); if (st === null && w.eggs.every(e => Math.hypot(e.vx, e.vy) < 0.05)) st = i * H; }
    settle.push(st === null ? 6 : st);
    let A = 0, top = 0; for (const e of w.eggs) { A += Math.PI * e.r * e.r; top = Math.max(top, e.y + e.r); }
    tops.push(top); pack.push(A / (C.NEST_W * top));
  }
  out(`| ${name} | ${g} | ${f(q(fall, .5))} | ${f(q(apex, .5), 3)} / ${f(q(apex, .9), 3)} / ${f(Math.max(...apex), 2)} | ${f(merges / N, 1)} | ${f(q(tops, .5))} | ${f(mean(pack), 3)} | ${f(q(settle, .5))} / ${f(Math.max(...settle))} | ${f(vmax, 1)} | ${bad} |`);
}
