#!/usr/bin/env node
// Tutu's Mushroom Band — lanterns in the wind, one weather mood held for the whole session (report-only; never edits game/js).
//   node tests/sim/lantern_wind.js [--n 40] [--age 4] [--model typical|absent] [--config '{…}'] [--moods 0,1,2,3]
// Runs TB.Weather beside the world like main.js (world.setWind(ambient.wind) every frame) but forces ONE mood, so the breezy
// day (wind ≈ 0.9 + gusts) is measured for a whole session. Per mood: |swing| distribution (p50 / p90 / p99 / max), time near
// the cap (> 0.4 rad), cap hits per minute (the clamp + 0.3 bounce = a visible "clack"), peak angular speed and the lantern
// bottom's speed (≈ 56 px below the pivot), sway frequency (velocity reversals / 2 per second), and the pure-wind swing (the
// same mood with no input: no note / soft-press kicks).
'use strict';
const L = require('./lib');
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +get('n', 40), AGE = +get('age', 4), MODEL = get('model', 'typical'), config = JSON.parse(get('config', '{}'));
const MOODS = get('moods', '0,1,2,3').split(',').map(Number), CAPS = +get('cap', 900);
const VPS = Object.keys(L.VIEWPORTS), ARM = 56;

function run(mood, model, seed, vp) {
  const w = L.mkWorld({ age: AGE, seed, vp, config }), d = L.makeModel(model, w, AGE, seed + 1);
  const wx = new L.TB.Weather({ width: w.layout.W, height: w.layout.H, groundY: w.layout.groundY, seed: seed + 7 });
  wx.setWeather(mood); w.newSession();
  const dt = 1 / 30, cap = w.cfg.lanternSwingMax, sw = [], st = { capHits: 0, near: 0, frames: 0, maxV: 0, turns: 0, lf: 0 }, prev = [];
  for (let t = 0; t < CAPS && w.state !== 'sessionDone'; t += dt) {
    d.step(dt); wx.update(dt); w.setWind(wx.ambient.wind); w.update(dt);
    for (const e of w.drainEvents()) { if (e.type === 'level') wx.setWeather(mood); if (d.onEvent) d.onEvent(e); }
    if (w.state !== 'round' && w.state !== 'roundDone') continue;
    st.frames++;
    w.lanterns.forEach((l, i) => {
      const a = Math.abs(l.swing); sw.push(a); st.lf++;
      if (a > 0.4) st.near++;
      st.maxV = Math.max(st.maxV, Math.abs(l.vswing));
      const p = prev[i]; if (p) { if (a >= cap - 1e-3 && p.a < cap - 1e-3) st.capHits++; if (Math.sign(l.vswing) !== Math.sign(p.v)) st.turns++; }
      prev[i] = { a, v: l.vswing };
    });
  }
  return { sw, st };
}

const out = ['| mood | model | lantern-s | |swing| p50 / p90 / p99 / max rad | > 0.4 rad % | cap hits / min | max ω rad/s (bottom px/s) | sway Hz |', '|---|---|---|---|---|---|---|---|'];
for (const mood of MOODS) for (const model of [MODEL, 'absent']) {
  let sw = [], S = { capHits: 0, near: 0, frames: 0, maxV: 0, turns: 0, lf: 0 };
  for (let i = 0; i < (model === 'absent' ? Math.min(N, 6) : N); i++) {
    const r = run(mood, model, 500 + i * 31, VPS[i % VPS.length]);
    sw = sw.concat(r.sw); for (const k of ['capHits', 'near', 'frames', 'turns', 'lf']) S[k] += r.st[k]; S.maxV = Math.max(S.maxV, r.st.maxV);
  }
  sw.sort((a, b) => a - b);
  const q = p => sw[Math.min(sw.length - 1, Math.floor(p * sw.length))] || 0, sec = S.frames / 30, ls = S.lf / 30;
  out.push(`| ${mood} | ${model} | ${ls.toFixed(0)} | ${q(0.5).toFixed(3)} / ${q(0.9).toFixed(3)} / ${q(0.99).toFixed(3)} / ${(sw[sw.length - 1] || 0).toFixed(3)} | ${(S.near / Math.max(1, S.lf) * 100).toFixed(2)} | ${(S.capHits / Math.max(1e-9, sec / 60)).toFixed(2)} | ${S.maxV.toFixed(2)} (${(S.maxV * ARM).toFixed(0)}) | ${(S.turns / Math.max(1, ls) / 2).toFixed(2)} |`);
}
console.log(`# lantern_wind age ${AGE} n ${N} config ${JSON.stringify(config)}\n\n` + out.join('\n'));
