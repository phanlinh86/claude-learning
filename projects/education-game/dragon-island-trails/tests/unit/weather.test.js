// Bon's Treasure Trails — DT.Weather unit test (node tests/unit/weather.test.js). Headless: rng.js + weather.js in a vm sandbox.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { load } = require('./load.js');

const DT = load(['rng.js', 'weather.js']);
DT.PALETTE = DT.PALETTE || { red: { base: '#E84A4A' }, blue: { base: '#3C8DE8' } };   // content.js's palette (not loaded here)
let checks = 0;
const ok = (c, msg) => { assert.ok(c, msg); checks++; };
const finite = (o, where) => { for (const [k, v] of Object.entries(o)) if (typeof v === 'number') ok(Number.isFinite(v), `${where}.${k} is ${v}`); };
function sane(wx, where) {
  ok(wx.particles.length <= 120, `${where}: ${wx.particles.length} particles > 120`);
  for (const p of wx.particles) {
    finite({ x: p.x, y: p.y, size: p.size, rot: p.rot, alpha: p.alpha, sy: p.sy == null ? 1 : p.sy }, `${where} ${p.kind}`);
    ok(DT.Weather.SPRITES.includes(p.sprite), `${where}: unknown sprite ${p.sprite}`);
    ok(p.layer === 'back' || p.layer === 'front', `${where}: layer ${p.layer}`);
    if (p.sprite === 'rain') ok(p.layer === 'front' && p.alpha <= 0.35 + 1e-9, `${where}: rain alpha ${p.alpha} > 0.35`);
    ok(p.kind !== 'firefly' && p.kind !== 'twinkle', `${where}: no night life (${p.kind})`);
  }
  const a = wx.ambient;
  for (const k of ['sun', 'clouds', 'extraClouds', 'rainClouds', 'rain', 'rainbow', 'lamps', 'glint', 'wind', 'light', 'envMix', 'party']) {
    ok(Number.isFinite(a[k]) && a[k] >= -1e-9 && a[k] <= 1 + 1e-9, `${where}: ambient.${k} = ${a[k]}`);
  }
  ok(a.stars === 0 && a.moon === 0 && a.skyLilac === 0, `${where}: daytime only (stars ${a.stars}, moon ${a.moon})`);
  ok(Number.isFinite(a.windPx) && Number.isFinite(a.cloudX), `${where}: windPx / cloudX`);
  ok(/^#[0-9A-F]{6}$/.test(a.skyTop) && /^#[0-9A-F]{6}$/.test(a.skyBottom), `${where}: sky colours`);
  ok(wx.stars.length === 0, `${where}: stars[] empty`);
}

// every sprite the weather can emit exists as particles/<name>.svg (32 × 32)
{
  const dir = path.join(__dirname, '..', '..', 'game', 'assets', 'default', 'particles');
  for (const s of DT.Weather.SPRITES) {
    const f = path.join(dir, s + '.svg'); ok(fs.existsSync(f), `missing particles/${s}.svg`);
    ok(/viewBox="0 0 32 32"/.test(fs.readFileSync(f, 'utf8')), `${s}.svg is 32 × 32`);
  }
  const env = path.join(__dirname, '..', '..', 'game', 'assets', 'default', 'env');
  for (const m of DT.Weather.NAMES) for (const l of ['far', 'mid', 'ground']) ok(fs.existsSync(path.join(env, `${l}_${m}.svg`)), `missing env/${l}_${m}.svg`);
  for (const n of ['sun', 'cloud_a', 'cloud_b', 'cloud_rain', 'rainbow', 'glow']) ok(fs.existsSync(path.join(env, n + '.svg')), `missing env/${n}.svg`);
  ok(!fs.existsSync(path.join(env, 'moon.svg')) && !fs.existsSync(path.join(env, 'far_night.svg')), 'old garden env files deleted');
}

ok(JSON.stringify(DT.Weather.NAMES) === JSON.stringify(['sunny', 'breezy', 'rain', 'rainbow']), 'NAMES');
// construct, every weather instant + 10 s
const keep = [{ x: 400, y: 160, w: 760, h: 500 }, { x: 24, y: 18, w: 560, h: 122 }, { x: 1396, y: 0, w: 160, h: 96 }];
const wx = new DT.Weather({ width: 1556, height: 720, seed: 3, groundY: 702, keep });
wx.setGround(578, 710, [{ x: 300, y: 640, rx: 60, ry: 12 }, { x: 1300, y: 680, rx: 70, ry: 14 }], { y0: 338, y1: 554 });
sane(wx, 'construct');
const expect = { 0: { rain: 0, rainbow: 0, glint: 1, lamps: 0 }, 1: { rain: 0, extraClouds: 1 }, 2: { rain: 1, lamps: 1, sun: 0, rainClouds: 1 }, 3: { rainbow: 1 } };
for (let i = 0; i < 4; i++) {
  wx.setWeather(i, { instant: true });
  const winds = [];
  for (let t = 0; t < 600; t++) { wx.update(1 / 60); winds.push(wx.ambient.wind); if (t % 60 === 0) sane(wx, `weather ${i} t ${t}`); }
  sane(wx, `weather ${i}`);
  ok(wx.ambient.mood === DT.Weather.NAMES[i] && wx.ambient.env === DT.Weather.NAMES[i], 'mood name');
  for (const [k, v] of Object.entries(expect[i])) ok(Math.abs(wx.ambient[k] - v) < 1e-6, `weather ${i}: ambient.${k} = ${wx.ambient[k]} (want ${v})`);
  const rain = wx.particles.filter(p => p.kind === 'rain').length, avgWind = winds.reduce((a, b) => a + b, 0) / winds.length;
  if (i === 2) ok(rain >= 40 && rain <= 72, `rain shower has ${rain} streaks`);
  else ok(rain === 0, `weather ${i}: no rain streaks (${rain})`);
  if (i === 2) ok(wx.particles.some(p => p.kind === 'ripple'), 'rain: rings on the pools / sea');
  if (i === 0 || i === 3) {
    const gl = wx.particles.filter(p => p.kind === 'glint');
    ok(gl.length >= 5 && gl.every(p => p.y >= 338 - 1 && p.y <= 554 + 1), `weather ${i}: ${gl.length} glints on the sea band`);
  }
  if (i === 1) {
    ok(avgWind > 0.6, `breezy wind ${avgWind.toFixed(2)}`);
    ok(wx.particles.filter(p => p.kind === 'leaf').length >= 5 && wx.particles.filter(p => p.kind === 'grain').length >= 8, 'breezy: leaves + sand grains');
    const gr = wx.particles.filter(p => p.kind === 'grain');
    ok(gr.every(p => p.y >= 578 - 20 && p.y <= 710), 'sand grains stay low over the beach');
  } else ok(avgWind < 0.6, `weather ${i}: calm wind ${avgWind.toFixed(2)}`);
}
// clouds drift faster when breezy
{
  const w = new DT.Weather({ width: 960, height: 720, seed: 2, groundY: 702 });
  const drift = i => { w.setWeather(i, { instant: true }); const x0 = w.cloudX; for (let t = 0; t < 120; t++) w.update(1 / 60); return w.cloudX - x0; };
  const dS = drift(0), dB = drift(1);
  ok(dS > 8 && dB > 2.5 * dS, `cloud drift sunny ${dS.toFixed(1)} breezy ${dB.toFixed(1)}`);
}

// crossfades (not instant) + resize + every burst under load
for (let i = 0; i < 8; i++) {
  wx.setWeather(i % 4);
  for (let t = 0; t < 150; t++) {
    wx.update(1 / 60);
    if (t === 20) {
      wx.addSplash(700, 650, 14); wx.addSoil(300, 690); wx.addPetals(900, 400, 10, 'red'); wx.addSparkles(500, 300, 8, '#FFD23F');
      wx.burst(700, 300, { kind: 'confetti', n: 40 }); wx.addFirework(600, 200, ['#F7B733', 'blue', '#FF8FC0']); wx.addFeathers(800, 150, 5); wx.addCoins(400, 500, 6);
    }
    if (t === 60) wx.resize(720, 1556, 1526, [{ x: 24, y: 258, w: 672, h: 460 }]);
    if (t === 100) wx.resize(1556, 720, 702, keep);
  }
  sane(wx, `crossfade ${i}`);
}
// the firework: ≈ 40 sparks in 2 rings + a flash; the inner ring fires a beat later; they fall and fade away
{
  const w = new DT.Weather({ width: 1556, height: 720, seed: 4, groundY: 702 });
  w.setWeather(0, { instant: true });
  w.addFirework(700, 200, ['red', 'blue']);
  const fw = () => w.particles.filter(p => p.kind === 'fw');
  ok(fw().length === 40 && w.particles.some(p => p.kind === 'flash'), `firework ${fw().length} sparks + flash`);
  ok(fw().every(p => p.color === '#E84A4A' || p.color === '#3C8DE8'), 'firework colours from palette names');
  for (let t = 0; t < 6; t++) w.update(1 / 60);
  const visible = fw().filter(p => p.alpha > 0).length;
  ok(visible >= 20 && visible <= 28, `outer ring first (${visible} visible after 0.1 s)`);
  for (let t = 0; t < 30; t++) w.update(1 / 60);
  const ring = fw(), d = ring.map(p => Math.hypot(p.x - 700, p.y - 200));
  ok(Math.max(...d) > 60 && Math.max(...d) < 200, `ring radius ${Math.max(...d).toFixed(0)} px after 0.6 s`);
  for (let t = 0; t < 120; t++) w.update(1 / 60);
  ok(fw().length === 0 && !w.particles.some(p => p.kind === 'flash'), 'firework gone after 2.6 s');
  sane(w, 'firework');
  // coins fly up then fall; feathers drift down slowly
  w.addCoins(500, 600, 6); w.addFeathers(900, 200, 5);
  for (let t = 0; t < 15; t++) w.update(1 / 60);
  ok(w.particles.filter(p => p.kind === 'coin').every(p => p.y < 600), 'coins pop up');
  for (let t = 0; t < 60; t++) w.update(1 / 60);
  const fe = w.particles.filter(p => p.kind === 'feather');
  ok(fe.length === 5 && fe.every(p => p.y > 150 && p.y < 360), `feathers drift (${fe.map(p => p.y.toFixed(0))})`);
}
// party
wx.setParty(true); for (let t = 0; t < 300; t++) wx.update(1 / 60); sane(wx, 'party'); ok(wx.ambient.party > 0.9, 'party ramps up');
// keep boxes thin the rain to ≈ 30 % inside them
{
  const w2 = new DT.Weather({ width: 1556, height: 720, seed: 9, groundY: 702, keep: [{ x: 0, y: 0, w: 778, h: 720 }] });
  w2.setWeather(2, { instant: true });
  let inV = 0, inT = 0, outV = 0, outT = 0;
  for (let t = 0; t < 1200; t++) {
    w2.update(1 / 60);
    for (const p of w2.particles) if (p.kind === 'rain' && p.y > 0 && p.x > 0) { if (p.x < 778) { inT++; if (p.alpha > 0) inV++; } else { outT++; if (p.alpha > 0) outV++; } }
  }
  const rIn = inV / inT, rOut = outV / outT;
  ok(rIn > 0.18 && rIn < 0.42 && rOut > 0.95, `keep thinning: inside ${rIn.toFixed(2)}, outside ${rOut.toFixed(2)}`);
}
// determinism: same seed → same particles
{
  const run = () => { const w = new DT.Weather({ width: 960, height: 720, seed: 42, groundY: 702 }); for (let i = 0; i < 4; i++) { w.setWeather(i); for (let t = 0; t < 200; t++) w.update(1 / 60); } w.addSplash(400, 600, 8); w.addFirework(300, 200); for (let t = 0; t < 30; t++) w.update(1 / 60); return JSON.stringify(w.particles.map(p => [p.sprite, p.x.toFixed(3), p.y.toFixed(3)])); };
  ok(run() === run(), 'deterministic');
}
// a big dt is chopped into fixed steps (no explosion)
{ const w = new DT.Weather({ width: 960, height: 720, seed: 1 }); w.setWeather(2, { instant: true }); w.update(5); sane(w, 'big dt'); w.update(NaN); w.update(-1); sane(w, 'bad dt'); }
// the env recipe (tools/env_scenes.js) is pure and covers the screen in all three shapes
{
  const { envLayout, tileXs } = require('../../tools/env_scenes.js');
  for (const [W, H, G] of [[1556, 720, 702], [960, 720, 702], [720, 1556, 1526]]) {
    const L = envLayout(W, H, G);
    for (const k of ['far', 'mid', 'ground']) { const xs = tileXs(L[k].x0, L[k].w, W); ok(xs[0] <= 0 && xs[xs.length - 1] + L[k].w >= W, `${W}x${H} ${k} covers`); }
    ok(L.far.y + L.far.h >= L.wallY && L.seaBand.y0 < L.seaBand.y1 && L.seaBand.y1 <= L.groundBand.y0, `${W}x${H} bands`);
    for (const m of DT.Weather.NAMES) { const s = L.sun(m); finite(s, `${W}x${H} sun ${m}`); }
    ok(L.lamps(W).length >= 3 && L.lamps(W).every(l => l.s > 0 && typeof l.pool === 'boolean'), `${W}x${H} lamps`);
    ok(L.puddles(W).length >= 2, `${W}x${H} pools`);
  }
}
console.log(`weather.test.js: ${checks} checks OK`);
