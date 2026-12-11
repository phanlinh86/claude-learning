// Bibi's Rain Trails — RT.Weather unit test (node tests/unit/weather.test.js). Headless: rng.js + weather.js in a vm sandbox.
'use strict';
const assert = require('assert');
const { load } = require('./load.js');

const RT = load(['rng.js', 'weather.js']);
let checks = 0;
const ok = (c, msg) => { assert.ok(c, msg); checks++; };
const finite = (o, where) => { for (const [k, v] of Object.entries(o)) if (typeof v === 'number') ok(Number.isFinite(v), `${where}.${k} is ${v}`); };
function sane(wx, where) {
  ok(wx.particles.length <= 120, `${where}: ${wx.particles.length} particles > 120`);
  for (const p of wx.particles) {
    finite({ x: p.x, y: p.y, size: p.size, rot: p.rot, alpha: p.alpha, sy: p.sy == null ? 1 : p.sy }, `${where} ${p.kind}`);
    ok(RT.Weather.SPRITES.includes(p.sprite), `${where}: unknown sprite ${p.sprite}`);
    ok(p.layer === 'back' || p.layer === 'front', `${where}: layer ${p.layer}`);
    if (p.sprite === 'rain') ok(p.layer === 'front' && p.alpha <= 0.35 + 1e-9, `${where}: rain alpha ${p.alpha} > 0.35`);
  }
  const a = wx.ambient;
  for (const k of ['skyLilac', 'sun', 'moon', 'stars', 'lamps', 'light', 'clouds', 'rainClouds', 'rain', 'rainbow', 'envMix', 'party']) {
    ok(Number.isFinite(a[k]) && a[k] >= -1e-9 && a[k] <= 1 + 1e-9, `${where}: ambient.${k} = ${a[k]}`);
  }
  ok(/^#[0-9A-F]{6}$/.test(a.skyTop) && /^#[0-9A-F]{6}$/.test(a.skyBottom), `${where}: sky colours`);
  for (const s of wx.stars) finite(s, `${where} star`);
}

// construct, every mood instant + 10 s
const keep = [{ x: 400, y: 160, w: 760, h: 500 }, { x: 24, y: 18, w: 560, h: 122 }, { x: 1396, y: 0, w: 160, h: 96 }];
const wx = new RT.Weather({ width: 1556, height: 720, seed: 3, groundY: 702, keep });
wx.setGround(552, 710, [{ x: 300, y: 640, rx: 60, ry: 12 }, { x: 1300, y: 680, rx: 70, ry: 14 }]);
sane(wx, 'construct');
const expect = { 0: { rain: 0.35, rainbow: 0 }, 1: { rain: 1 }, 2: { rainbow: 1, rain: 0.12 }, 3: { rain: 0, lamps: 1, stars: 1 } };
for (let i = 0; i < 4; i++) {
  wx.setWeather(i, { instant: true });
  for (let t = 0; t < 600; t++) { wx.update(1 / 60); if (t % 60 === 0) sane(wx, `mood ${i} t ${t}`); }
  sane(wx, `mood ${i}`);
  ok(wx.ambient.mood === RT.Weather.NAMES[i], 'mood name');
  for (const [k, v] of Object.entries(expect[i])) ok(Math.abs(wx.ambient[k] - v) < 1e-6, `mood ${i}: ambient.${k} = ${wx.ambient[k]} (want ${v})`);
  const rain = wx.particles.filter(p => p.kind === 'rain').length;
  if (i === 1) ok(rain >= 40 && rain <= 72, `noon shower has ${rain} streaks`);
  if (i === 0) ok(rain >= 8 && rain <= 30, `morning drizzle has ${rain} streaks`);
  if (i === 3) ok(rain === 0 && wx.particles.some(p => p.kind === 'firefly'), 'night: no rain, fireflies');
  if (i === 1) ok(wx.particles.some(p => p.kind === 'ripple'), 'noon: ripples');
}

// crossfades (not instant) + resize + bursts under load
for (let i = 0; i < 8; i++) {
  wx.setWeather(i % 4);
  for (let t = 0; t < 150; t++) {
    wx.update(1 / 60);
    if (t === 20) { wx.addSplash(700, 650, 14); wx.addSoil(300, 690); wx.addPetals(900, 400, 10, 'red'); wx.addSparkles(500, 300, 8, '#FFD23F'); wx.burst(700, 300, { kind: 'confetti', n: 40 }); }
    if (t === 60) wx.resize(720, 1556, 1526, [{ x: 24, y: 258, w: 672, h: 460 }]);
    if (t === 100) wx.resize(1556, 720, 702, keep);
  }
  sane(wx, `crossfade ${i}`);
}
// party
wx.setParty(true); for (let t = 0; t < 300; t++) wx.update(1 / 60); sane(wx, 'party'); ok(wx.ambient.party > 0.9, 'party ramps up');
// keep boxes thin the rain to ≈ 30 % inside them
{
  const w2 = new RT.Weather({ width: 1556, height: 720, seed: 9, groundY: 702, keep: [{ x: 0, y: 0, w: 778, h: 720 }] });
  w2.setWeather(1, { instant: true });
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
  const run = () => { const w = new RT.Weather({ width: 960, height: 720, seed: 42, groundY: 702 }); for (let i = 0; i < 4; i++) { w.setWeather(i); for (let t = 0; t < 200; t++) w.update(1 / 60); } w.addSplash(400, 600, 8); for (let t = 0; t < 30; t++) w.update(1 / 60); return JSON.stringify(w.particles.map(p => [p.sprite, p.x.toFixed(3), p.y.toFixed(3)])); };
  ok(run() === run(), 'deterministic');
}
// a big dt is chopped into fixed steps (no explosion)
{ const w = new RT.Weather({ width: 960, height: 720, seed: 1 }); w.setWeather(1, { instant: true }); w.update(5); sane(w, 'big dt'); w.update(NaN); w.update(-1); sane(w, 'bad dt'); }
console.log(`weather.test.js: ${checks} checks OK`);
