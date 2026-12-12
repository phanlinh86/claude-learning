// Tofu's Cupcake Skyline — release-phase sweep + floating-object lifetime probe (report-only).
//   node tests/sim/sweep.js [--variant NAME]
// 1) For every difficulty × planet (loop 1 and 2), a tower of 4 boxes, a release at every frame of one full swing
//    period (= a uniformly random tap): share of releases that are Perfect / stay / miss, plain vs magnetic.
//    → how much "aiming" the magnet removes (exploit check: does a blind tap become safe?).
// 2) Float band geometry per layout: band height and whether an uncaught magnet survives the next landing.
'use strict';
const L = require('./lib');
const VARIANTS = require('./playtest-variants');
const args = process.argv.slice(2);
const VAR = (() => { const i = args.indexOf('--variant'); return i >= 0 ? args[i + 1] : 'base'; })();
const V = VARIANTS[VAR] || {};
const TCS = L.makeAC({ overrides: V.overrides || {}, worldSrc: V.worldSrc ? V.worldSrc() : undefined });
const ZN = ['moon', 'mars', 'saturn', 'neptune'];
const f = L.f;

function towerWorld(diff, level, n, W, H) {
  const w = new TCS.World({ seed: 5, difficulty: diff, width: W || 960, height: H || 540, level });
  w.planet.appleChance = 0; w.planet.magnetEvery = 1e9;
  // place n perfect boxes with a frame-perfect drop (predictLanding)
  let t = 0;
  while (w.tower.list.length < n && t < 200) {
    if (w.phase === 'swing' && w.held) { const p = w.predictLanding(); if (p && p.perfect) w.drop(); }
    w.update(1 / 60); t += 1 / 60; w.drainEvents();
  }
  while (w.phase !== 'swing' || !w.held) { w.update(1 / 60); w.drainEvents(); }
  for (let i = 0; i < 240; i++) { w.update(1 / 60); w.drainEvents(); }   // let the sway settle
  return w;
}

function sweep(diff, level) {
  const out = {};
  for (const mag of [false, true]) {
    const w = towerWorld(diff, level, 4);
    if (mag) w.giveMagnet();
    const period = 2 * Math.PI / w.planet.swingW;
    let n = 0, perf = 0, ok = 0;
    for (let t = 0; t < period; t += 1 / 120) {
      const p = w.predictLanding();
      n++; if (p.perfect) perf++; if (p.ok) ok++;
      w.update(1 / 120); w.drainEvents();
    }
    out[mag ? 'mag' : 'plain'] = { perf: 100 * perf / n, ok: 100 * ok / n, perfWin: perf / 120 / 2, okWin: ok / 120 / 2 };  // window per pass (s)
  }
  return out;
}

const lines = [`### Release-phase sweep (${VAR}): a tap at a uniformly random moment, tower of 4 boxes`, '',
  '| diff | planet (loop) | Perfect % plain → magnet | stays % plain → magnet | Perfect window per pass s plain → magnet | stay window per pass s plain → magnet |', '|---|---|---|---|---|---|'];
for (const d of ['easy', 'normal', 'hard']) for (const lv of [0, 1, 2, 3, 4, 7]) {
  const s = sweep(d, lv);
  lines.push(`| ${d} | ${ZN[lv % 4]} (${1 + Math.floor(lv / 4)}) | ${f(s.plain.perf, 0)} → ${f(s.mag.perf, 0)} | ${f(s.plain.ok, 0)} → ${f(s.mag.ok, 0)} | ${f(s.plain.perfWin, 2)} → ${f(s.mag.perfWin, 2)} | ${f(s.plain.okWin, 2)} → ${f(s.mag.okWin, 2)} |`);
}

// ---- 2) float band + survival of an uncaught magnet over the next landing ----
lines.push('', `### Float band and an uncaught magnet (${VAR})`, '',
  '| layout | diff | band height (unit) | box height (unit) | magnet spawned at band top: survives next landing? | at band bottom? |', '|---|---|---|---|---|---|');
const LAY = { 'landscape 960×540': [960, 540], 'iPhone landscape 844×390': [844, 390], 'iPad landscape 1180×820': [1180, 820], 'iPhone portrait 390×844': [390, 844], 'iPad portrait 820×1180': [820, 1180] };
for (const [name, [W, H]] of Object.entries(LAY)) for (const d of ['easy', 'normal']) {
  const res = [];
  let band = null, bh = null;
  for (const where of [0, 1]) {
    const w = towerWorld(d, 0, 3, W, H);
    band = w._appleBand(); bh = w.held.h / w.layout.unit;
    // a magnet far to the side (never caught) at the band top / bottom
    const sy = where === 0 ? band.top : band.bot, x = w.layout.cx + 0.95 * w.layout.swingA;
    const y = w._camTarget() + sy;
    const m = { id: 999, x, y, prevX: x, prevY: y, sy, baseY: y, r: TCS.CONFIG.magnet.r * w.layout.unit, t: 0, rot: 0, prevRot: 0, state: 'float', life: 0, ph: 0, fade: 1 };
    w.magnetList.push(m);
    // drop a perfect box (it lands at the centre, far from the magnet)
    let t = 0, landed = false;
    while (t < 10 && !landed) {
      if (w.phase === 'swing' && w.held) { const p = w.predictLanding(); if (p && p.perfect) w.drop(); }
      w.update(1 / 60); t += 1 / 60;
      for (const e of w.drainEvents()) if (e.type === 'land') landed = true;
    }
    for (let i = 0; i < 6; i++) { w.update(1 / 60); w.drainEvents(); }
    res.push(m.state === 'float' ? 'yes' : 'no (' + m.state + ')');
  }
  lines.push(`| ${name} | ${d} | ${f((band.bot - band.top) / (W > H ? Math.min(W / 9.6, H / 5.4) : Math.min(W / 6, H / 8)), 2)} | ${f(bh, 2)} | ${res[0]} | ${res[1]} |`);
}
const out = lines.join('\n');
console.log(out);
require('fs').writeFileSync(require('path').join(__dirname, 'results', 'sweep-' + VAR + '.md'), out + '\n');
