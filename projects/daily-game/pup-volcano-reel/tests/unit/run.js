#!/usr/bin/env node
// Gizmo's Apple Splash — headless unit tests for rng / world / weather / bot (node, no deps).
// Run from projects/daily-game/pup-volcano-reel:   node tests/unit/run.js
'use strict';
const assert = require('assert');
const { load } = require('./load');

const PR = load();
const C = PR.CONFIG;
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
const H = 1 / 120;
const J = v => JSON.parse(JSON.stringify(v));
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, (m || '') + ' got ' + a + ' want ' + b + ' ±' + tol);

// ---------- helpers ----------
function mk(diff, seed, w, h, level) {
  return new PR.World({ seed: seed || 1, difficulty: diff || 'normal', width: w || 960, height: h || 540, level: level || 0 });
}
function run(w, s) { const n = Math.round(s / H); for (let i = 0; i < n; i++) w.update(H); }
/** pin the current to a constant value v (the instance's formula is replaced; tests only) */
function setCurrent(w, v) {
  w._currentFormula = () => v;
  w.current.blend = 1;
  w.current.value = w.current.target = v;
  return w;
}
/** no current at all (tests of the hook / reel alone) */
function calm(w) {
  setCurrent(w, 0);
  w.hook.sway = w.hook.swayV = 0; w.hook.x = w.hook.prevX = w.layout.holeX;
  return w;
}
/** a world with an empty, spawn-free, windless lake and the hook resting under the surface */
function quiet(w) {
  calm(w);
  w.items.length = 0;
  w._flakeT = w._fishT = w._gumT = 1e9;
  w._grace = 1e9;
  run(w, 1.5);
  w.drainEvents();
  return w;
}
function place(w, kind, type, x, y) {
  const r = kind === 'flake' ? w.diff.flakeR : kind === 'gummy' ? w.diff.gummyR : 14;
  const it = w._newItem(kind, type, y, 0.0001, -1, r, 0, 0);
  it.x = it.prevX = x; it.vx = 0.0001;
  return it;
}
function hookFlake(w, type, y) {
  quiet(w);
  const hk = w.hook;
  hk.y = hk.prevY = y; hk.vy = 0;
  const g = place(w, 'flake', type || 'berry', hk.x, y);
  w.update(H);
  assert.strictEqual(w.phase, 'reel', 'flake on the hook starts the reel');
  return g;
}
const uFor = n => Math.acos(1 - 2 * n) / Math.PI;   // needle = (1-cos(pi u))/2 → u
function setNeedle(w, n) { w.reel.u = uFor(n); w.reel.needle = n; }
function tapAt(w, n) { setNeedle(w, n); w.press(); w.release(); }
function playBot(diff, seed, skill, maxS, opts) {
  opts = opts || {};
  const w = mk(diff, seed, opts.w, opts.h);
  const bot = new PR.Bot(w, { skill, seed: seed * 3 + 1 });
  const wx = opts.weather ? new PR.Weather({ width: w.layout.width, height: w.layout.height, seed }) : null;
  let t = 0, maxP = 0; const ev = [], dt = opts.dt || 1 / 60;
  while (w.phase !== 'over' && t < maxS && !(opts.stopLevel !== undefined && w.level >= opts.stopLevel)) {
    bot.step(dt); w.update(dt);
    const e = w.drainEvents();
    for (const x of e) {
      ev.push(x.type);
      if (wx) {
        if (x.type === 'levelUp') wx.setLevel(x.zone);
        if (x.type === 'tossLand') wx.burst('leaf', x.x, x.y, 6, { gravity: 200 });
        if (x.type === 'catch') wx.burst('star', x.x, x.y, 14, { gravity: 300 });
        if (x.type === 'snap') wx.burst('puff', x.x, x.y, 10, { gravity: -40 });
        if (x.type === 'splash') wx.burst('drop', x.x, x.y, 8, { up: 1, gravity: 600 });
      }
    }
    if (wx) { wx.update(dt, { hookX: w.hook.x, hookY: w.hook.y, surfaceY: w.layout.surfaceY, waterTop: w.layout.waterTop, wind: w.current.value, gravity: w.gravity.value }); maxP = Math.max(maxP, wx.particles.length); }
    t += dt;
  }
  return { w, t, bot, ev, maxP };
}

// ---------- RNG / tables ----------
test('rng: deterministic, in range, API', () => {
  const a = new PR.RNG(42), b = new PR.RNG(42), c = new PR.RNG('x');
  for (let i = 0; i < 300; i++) { const x = a.next(); assert.strictEqual(x, b.next()); assert.ok(x >= 0 && x < 1); }
  for (const f of ['next', 'range', 'int', 'pick', 'chance', 'gauss']) assert.strictEqual(typeof c[f], 'function', f);
  for (let i = 0; i < 300; i++) { const m = c.int(2, 5); assert.ok(m >= 2 && m <= 5 && m === (m | 0)); const r = c.range(3, 4); assert.ok(r >= 3 && r < 4); }
  assert.ok(['a', 'b'].includes(c.pick(['a', 'b'])));
  let s = 0, s2 = 0; for (let i = 0; i < 4000; i++) { const g = c.gauss(); s += g; s2 += g * g; }
  near(s / 4000, 0, 0.08, 'gauss mean'); near(Math.sqrt(s2 / 4000), 1, 0.08, 'gauss sd');
});

test('CONFIG: step, presets, flakesNeeded per difficulty', () => {
  assert.ok(C.step <= 1 / 120 + 1e-12);
  assert.deepStrictEqual(['easy', 'normal', 'hard'].map(d => C.difficulty[d].flakesNeeded), [8, 8, 10]);
  assert.deepStrictEqual(['easy', 'normal', 'hard'].map(d => mk(d).flakesNeeded), [8, 8, 10]);
  assert.deepStrictEqual(J(C.points), { berry: 10, lime: 20, grape: 30, gold: 50 });
  const e = C.difficulty.easy, n = C.difficulty.normal, h = C.difficulty.hard;
  assert.ok(e.reelWidth > n.reelWidth && n.reelWidth > h.reelWidth, 'green zone narrows with difficulty');
  assert.ok(e.needle < n.needle && n.needle < h.needle, 'needle speeds up with difficulty');
  assert.ok(e.gummyEvery > n.gummyEvery && n.gummyEvery > h.gummyEvery, 'gummies rarer on easy');
  assert.strictEqual(mk('weird').difficulty, 'normal', 'unknown difficulty → normal');
});

test('layout: §2 numbers for 960×540 and portrait', () => {
  const L = mk().layout;
  assert.deepStrictEqual([L.surfaceY, L.waterTop, L.floorY, L.holeX, L.minHookY, L.maxHookY], [150, 190, 506, 480, 204, 484]);
  near(L.bands[1], 204 + 280 * 0.36, 1e-9); near(L.bands[2], 204 + 280 * 0.68, 1e-9);
  const P = mk('normal', 1, 560, 1200).layout;
  assert.deepStrictEqual([P.holeX, P.floorY, P.maxHookY], [280, 1166, 1144]);
});

// ---------- determinism / stepping ----------
test('determinism: same seed + same inputs → identical state', () => {
  function play(seed) {
    const w = mk('normal', seed);
    const out = [];
    for (let f = 0; f < 60 * 90; f++) {
      if (f % 97 === 10) w.press();
      if (f % 97 === 60) w.release();
      if (w.phase === 'reel' && f % 23 === 0) w.press();
      w.update(1 / 60);
      for (const e of w.drainEvents()) out.push(e.type);
    }
    return JSON.stringify({ s: w.getState(), items: w.items, hook: w.hook, reel: w.reel, stats: w.stats, out });
  }
  assert.strictEqual(play(5), play(5));
  assert.notStrictEqual(play(5), play(6));
  // frame size doesn't matter: 1/60 and 2×1/120 give the same world
  const a = mk('normal', 3), b = mk('normal', 3);
  for (let i = 0; i < 600; i++) { a.update(1 / 60); b.update(1 / 120); b.update(1 / 120); }
  assert.strictEqual(JSON.stringify(a.items), JSON.stringify(b.items));
});

test('fixed steps: prev positions and alpha', () => {
  const w = mk();
  w.update(0.0125);           // 1.5 steps
  near(w.alpha, 0.5, 1e-6, 'alpha = leftover fraction');
  const it = w.items.find(i => i.kind === 'flake');
  assert.ok(it && it.prevX !== it.x, 'swimmer stores prevX');
  assert.ok(w.hook.prevY !== w.hook.y, 'falling hook stores prevY');
  w.update(5); // clamped to maxFrame
  near(w.time, 0.0125 + C.maxFrame, 0.01, 'long frames are clamped');
});

// ---------- hook motion ----------
test('start: the hook drops in from the hole with a splash', () => {
  const w = mk();
  assert.ok(w.hook.y < w.layout.waterTop && w.hook.drop);
  let splash = false;
  for (let i = 0; i < 240; i++) { w.update(H); if (w.drainEvents().some(e => e.type === 'splash')) splash = true; }
  assert.ok(splash, 'splash on entering water');
  assert.strictEqual(w.hook.drop, false);
  near(w.hook.y, w.layout.minHookY, 0.5, 'floats back to rest under the surface');
});

test('sink: accelerates to terminal speed, tilts, stops at the bottom with a small bounce', () => {
  const w = quiet(mk('normal', 1, 960, 1400));
  const d = w.diff, L = w.layout;
  w.press();
  let maxV = 0, v02 = null, bounced = false, prevVy = 0, maxTilt = 0;
  for (let i = 0; i < 120 * 8; i++) {
    w.update(H);
    if (i === 23) v02 = w.hook.vy;
    maxV = Math.max(maxV, w.hook.vy);
    maxTilt = Math.max(maxTilt, w.hook.tilt);
    if (prevVy > 50 && w.hook.vy < 0) bounced = true;
    prevVy = w.hook.vy;
    assert.ok(w.hook.y <= L.maxHookY + 1e-9 && w.hook.y >= L.minHookY - 1e-9);
  }
  assert.ok(v02 > 0.4 * d.sinkTerm && v02 < 0.95 * d.sinkTerm, 'still accelerating at 0.2 s: ' + v02);
  assert.ok(maxV <= d.sinkTerm + 0.5 && maxV > 0.97 * d.sinkTerm, 'terminal sink speed ' + maxV);
  assert.ok(maxTilt > 0.3 && maxTilt <= C.tiltMax * 1.21, 'leans while sinking ' + maxTilt);
  assert.ok(bounced, 'small bounce at the bottom');
  near(w.hook.y, L.maxHookY, 1e-6, 'rests at maxHookY'); near(w.hook.vy, 0, 30);
});

test('rise: buoyancy is gentler than weight, terminal rise speed, rests under the surface', () => {
  const w = quiet(mk('normal', 1, 960, 1400));
  const d = w.diff, L = w.layout;
  w.press(); run(w, 7); w.release();
  let minV = 0, tUp = 0;
  while (w.hook.y > L.minHookY + 0.5 && tUp < 20) { w.update(H); tUp += H; minV = Math.min(minV, w.hook.vy); }
  assert.ok(-minV <= d.riseTerm + 0.5 && -minV > 0.97 * d.riseTerm, 'terminal rise ' + minV);
  assert.ok(d.riseTerm < d.sinkTerm);
  run(w, 1);
  near(w.hook.y, L.minHookY, 1e-6); near(w.hook.vy, 0, 1e-6);
  // turnaround: a released sinking hook decelerates smoothly (no instant reversal)
  w.press(); run(w, 1); const v0 = w.hook.vy; w.release(); w.update(H);
  assert.ok(w.hook.vy > 0 && w.hook.vy < v0, 'momentum carries it a little further');
});

// ---------- reel ----------
test('hook → reel: touching a flake hooks it; reel state set up', () => {
  const w = mk(); quiet(w);
  w.press(); w.update(H);
  const hk = w.hook;
  hk.y = hk.prevY = 400;
  const g = place(w, 'flake', 'lime', hk.x + 20, 400);
  w.update(H);
  const ev = w.drainEvents();
  assert.strictEqual(w.phase, 'reel');
  assert.ok(ev.some(e => e.type === 'hook' && e.item === g));
  assert.strictEqual(g.state, 'hooked');
  assert.strictEqual(hk.holding, false, 'holding cleared');
  const r = w.reel;
  assert.ok(r.active && r.itemId === g.id && r.slips === 0 && r.maxSlips === 3);
  near(r.stepPx, Math.max(C.stepMinPx, (w.layout.maxHookY - w.layout.waterTop) / w.diff.stepsFull), 1e-9);
  assert.strictEqual(r.steps, Math.ceil((hk.y - w.layout.waterTop) / r.stepPx));
  assert.ok(r.zone >= C.zoneStartMin && r.zone + r.width / 2 <= 1);
  near(r.speed, w.diff.needle, 1e-9, 'needle speed level 0');
  assert.strictEqual(w.taffy.anim, 'reel');
  // flake slides onto the hook and then rides it
  run(w, 0.3);
  near(g.x, hk.x, 1e-6); near(g.y, hk.y + C.flakeHang, 1e-6);
  // the needle ping-pongs 0..1 with an eased sweep
  let lo = 1, hi = 0, mid = 0, edge = 1;
  for (let i = 0; i < 400; i++) {
    const n0 = r.needle; w.update(H); const dn = Math.abs(r.needle - n0);
    lo = Math.min(lo, r.needle); hi = Math.max(hi, r.needle);
    if (r.needle > 0.45 && r.needle < 0.55) mid = Math.max(mid, dn);
    if (r.needle < 0.05 || r.needle > 0.95) edge = Math.min(edge, dn);
  }
  assert.ok(lo < 0.01 && hi > 0.99, 'full sweep');
  assert.ok(mid > 3 * edge, 'fast in the middle, slow at the ends (sinusoidal)');
  // gummies ignore the hook while reeling
  place(w, 'gummy', 'gummy', hk.x, hk.y);
  run(w, 0.1);
  assert.strictEqual(w.phase, 'reel');
});

test('reel taps: perfect = 2 steps with eased tug, good = 1, slip = ½ step + wobble, zone jumps', () => {
  const w = mk('normal', 2);
  hookFlake(w, 'grape', 470);
  const r = w.reel, hk = w.hook;
  const y0 = r.targetY, step = r.stepPx;
  let z = r.zone;
  tapAt(w, z);
  let ev = w.drainEvents();
  assert.ok(ev.some(e => e.type === 'reelGood' && e.perfect === true));
  near(r.targetY, y0 - 2 * step, 1e-9, 'perfect = 2 steps');
  assert.strictEqual(w.score, 5, '+5 for a Perfect');
  assert.notStrictEqual(r.zone, z, 'zone jumped');
  near(r.tug, 1, 1e-9);
  // the tug is eased, not a teleport: after one step the hook has moved only part-way
  const yb = hk.y; w.update(H);
  assert.ok(hk.y < yb && hk.y > r.targetY + 1, 'moving up smoothly');
  run(w, C.tugTime);
  near(hk.y, r.targetY, 1e-6, 'arrives');
  // good (inside green, outside gold)
  z = r.zone;
  const y1 = r.targetY;
  tapAt(w, z + (r.width / 2) * 0.9);
  ev = w.drainEvents();
  assert.ok(ev.some(e => e.type === 'reelGood' && e.perfect === false));
  near(r.targetY, y1 - step, 1e-9, 'good = 1 step');
  run(w, 0.3);
  // slip
  z = r.zone;
  const y2 = r.targetY;
  tapAt(w, z > 0.5 ? 0.0 : 1.0);
  ev = w.drainEvents();
  assert.ok(ev.some(e => e.type === 'reelSlip' && e.slips === 1));
  near(r.targetY, y2 + step / 2, 1e-9, 'slip = ½ step down');
  near(hk.wob, 1, 1e-9);
  w.update(H);
  const g = w.items.find(i => i.state === 'hooked');
  run(w, 0.1);
  assert.ok(Math.abs(g.x - hk.x) > 0.5, 'flake wobbles after a slip');
  assert.deepStrictEqual([w.stats.perfect, w.stats.good, w.stats.slip], [1, 1, 1]);
});

test('escape: 3 slips → flake wriggles free and floats away; must press again to sink', () => {
  const w = mk('normal', 3);
  const g = hookFlake(w, 'lime', 380);
  for (let k = 0; k < 3; k++) tapAt(w, w.reel.zone > 0.5 ? 0 : 1);
  const ev = w.drainEvents();
  assert.ok(ev.some(e => e.type === 'escape' && e.item === g));
  assert.strictEqual(w.phase, 'roam');
  assert.strictEqual(w.hook.holding, false);
  assert.strictEqual(g.state, 'escape');
  assert.strictEqual(w.stats.escapes, 1);
  assert.strictEqual(w.taffy.anim, 'oops');
  const x0 = g.x, y0 = g.y;
  run(w, 0.8);
  assert.ok(g.y < y0 - 20 && Math.abs(g.x - x0) > 20, 'floats up and sideways');
  run(w, 3);
  assert.ok(!w.items.includes(g), 'gone');
  assert.strictEqual(w.flakesInZone, 0);
});

test('catch: gold = 50 (+5 per Perfect), event, flake flies to the jar, hook drops back in', () => {
  const w = mk('normal', 4);
  const g = hookFlake(w, 'gold', 300);
  near(w.reel.speed, w.diff.needle * C.goldNeedle, 1e-9, 'needle 15% faster on gold');
  let perf = 0, ev = [], guard = 0;
  while (w.phase === 'reel' && guard++ < 50) { tapAt(w, w.reel.zone); perf++; run(w, 0.3); ev = ev.concat(w.drainEvents()); }
  const c = ev.find(e => e.type === 'catch');
  assert.ok(c && c.item === g && c.points === 50);
  assert.strictEqual(w.score, 50 + 5 * perf);
  assert.deepStrictEqual([w.flakesInZone, w.totalFlakes, w.stats.catches, w.stats.byType.gold], [1, 1, 1, 1]);
  assert.strictEqual(g.state, 'caught');
  assert.strictEqual(w.taffy.anim, 'happy');
  assert.strictEqual(w.hook.holding, false);
  assert.ok(!w.items.includes(g), 'the apple left the pool…');
  assert.ok(w.tosses.length === 1 && w.tosses[0].item === g && w.tosses[0].type === 'gold', '…and flies in world.tosses');
  run(w, w.tosses[0].T + 0.02);
  assert.strictEqual(w.tosses.length, 0, 'landed in the basket');
  let splash = false;
  for (let i = 0; i < 240; i++) { w.update(H); if (w.drainEvents().some(e => e.type === 'splash')) splash = true; }
  assert.ok(splash && w.hook.y >= w.layout.waterTop, 'empty hook drops back in');
  // other flake values
  for (const [t, p] of [['berry', 10], ['lime', 20], ['grape', 30]]) {
    const v = mk('normal', 5); hookFlake(v, t, 230);
    let e2 = [], k = 0;
    while (v.phase === 'reel' && k++ < 50) { tapAt(v, v.reel.zone + v.reel.width * 0.45); run(v, 0.3); e2 = e2.concat(v.drainEvents()); }
    assert.strictEqual(e2.find(e => e.type === 'catch').points, p, t);
    assert.strictEqual(v.score, p, t + ' with Good taps only');
  }
});

test('steps to the surface: deepest flake needs stepsFull good taps', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const w = mk(d, 6);
    hookFlake(w, 'grape', w.layout.maxHookY);
    let taps = 0;
    while (w.phase === 'reel' && taps < 30) { tapAt(w, w.reel.zone + w.reel.width * 0.45); taps++; run(w, 0.3); }
    assert.strictEqual(taps, C.difficulty[d].stepsFull, d);
  }
});

// ---------- gummies / lines ----------
test('gummy snap: line −1, puff, hook resets after 1 s, invuln, game over at 0 lines', () => {
  const w = mk('normal', 7); quiet(w);
  const hk = w.hook;
  w.press();
  const p = place(w, 'gummy', 'gummy', hk.x, hk.y + 5);
  w.update(H);
  let ev = w.drainEvents();
  assert.ok(ev.some(e => e.type === 'snap') && ev.some(e => e.type === 'puff' && e.item === p));
  assert.deepStrictEqual([w.lines, w.phase, p.state, hk.lost, hk.holding], [2, 'snap', 'puffed', true, false]);
  assert.strictEqual(w.taffy.anim, 'oops');
  const px = p.x;
  run(w, 0.2); assert.ok(p.puff > 0.5 && p.r > p.r0, 'inflates');
  run(w, 0.7); assert.strictEqual(w.phase, 'snap');
  run(w, 0.15); assert.strictEqual(w.phase, 'roam', 'new line after 1.0 s');
  assert.ok(hk.y < w.layout.waterTop && !hk.lost);
  assert.ok(Math.abs(p.x - px) > 10, 'puffed gummy drifts away');
  near(w.invuln, C.invuln - 0.05, 0.02, 'invulnerable 1.5 s after the new line');
  run(w, 0.5);
  place(w, 'gummy', 'gummy', hk.x, hk.y);
  run(w, 0.2);
  assert.strictEqual(w.lines, 2, 'no snap while invulnerable');
  w.items.length = 0;
  run(w, 1.2);
  assert.strictEqual(w.invuln, 0);
  place(w, 'gummy', 'gummy', hk.x, hk.y);
  w.update(H);
  assert.strictEqual(w.lines, 1);
  run(w, 2.6); w.items.length = 0; w.drainEvents();
  place(w, 'gummy', 'gummy', hk.x, hk.y);
  w.update(H);
  ev = w.drainEvents();
  assert.deepStrictEqual([w.lines, w.phase], [0, 'over']);
  assert.ok(ev.some(e => e.type === 'gameOver'));
  w.press(); run(w, 1);
  assert.strictEqual(w.phase, 'over', 'stays over');
  assert.strictEqual(w.stats.snaps, 3);
});

test('zone clear: levelUp, +1 line (max 3), gummies swim off harmlessly', () => {
  const w = mk('normal', 8);
  quiet(w);
  w.lines = 2;
  w.flakesInZone = w.flakesNeeded - 1;
  const p = place(w, 'gummy', 'gummy', w.layout.holeX + 200, 300);
  hookFlake(w, 'berry', 220);
  w.items.push(p);
  let ev = [], k = 0;
  while (w.phase === 'reel' && k++ < 20) { tapAt(w, w.reel.zone); run(w, 0.3); ev = ev.concat(w.drainEvents()); }
  assert.ok(ev.some(e => e.type === 'lineBack'));
  const lu = ev.find(e => e.type === 'levelUp');
  assert.ok(lu && lu.level === 1 && lu.zone === 1);
  assert.deepStrictEqual([w.lines, w.level, w.zone, w.loop, w.flakesInZone], [3, 1, 1, 0, 0]);
  assert.ok(p.leaving && p.vx > 0, 'gummy turns away');
  // full lines: no lineBack
  w.flakesInZone = w.flakesNeeded - 1;
  quiet(w); w.drainEvents();
  hookFlake(w, 'berry', 220);
  ev = []; k = 0;
  while (w.phase === 'reel' && k++ < 20) { tapAt(w, w.reel.zone); run(w, 0.3); ev = ev.concat(w.drainEvents()); }
  assert.ok(!ev.some(e => e.type === 'lineBack') && ev.some(e => e.type === 'levelUp'));
  assert.strictEqual(w.lines, 3);
});

test('levels: zone/loop, endless speed-up (+8%/loop, capped), harder reel each zone', () => {
  const n0 = mk('normal', 1, 960, 540, 0), n3 = mk('normal', 1, 960, 540, 3), n4 = mk('normal', 1, 960, 540, 4), n40 = mk('normal', 1, 960, 540, 40);
  assert.deepStrictEqual([n4.zone, n4.loop, n40.zone, n40.loop], [0, 1, 0, 10]);
  near(n4._needle / n0._needle, 1.08, 1e-9);
  near(n40._mult(), C.loopSpeedCap, 1e-9);
  assert.ok(n3._needle > n0._needle && n3._reelWidth < n0._reelWidth);
  for (const d of ['easy', 'normal', 'hard']) {
    const w = mk(d, 1, 960, 540, 2);
    assert.strictEqual(w.flakesNeeded, C.difficulty[d].flakesNeeded);
  }
  const g = mk(); g.gotoLevel(5);
  assert.deepStrictEqual([g.level, g.zone, g.loop], [5, 1, 1]);
  assert.ok(g.drainEvents().some(e => e.type === 'levelUp' && e.level === 5));
  // easy zone 0: wide zone, slow needle, few gummies
  const e0 = mk('easy');
  assert.ok(e0._reelWidth >= 0.35 && e0._needle <= 0.5 && e0._gummyMax() === 1);
});

test('spawning: no gummies in the first 10 s of zone 0; gummies later; depth bands decide flake type', () => {
  let pufEarly = 0, pufLater = 0;
  const types = { berry: [], lime: [], grape: [] };
  for (let s = 1; s <= 8; s++) {
    const w = mk('normal', s);
    for (let i = 0; i < 120 * 60; i++) {
      w.update(H);
      for (const it of w.items) {
        if (it.t === H || it.t < H * 1.5) {
          if (it.kind === 'gummy') { if (w.zoneTime < 10) pufEarly++; else pufLater++; }
          if (it.kind === 'flake' && types[it.type]) types[it.type].push(it.by);
        }
      }
    }
    const L = w.layout;
    for (const y of types.berry) assert.ok(y <= L.bands[1] + 1e-9);
    for (const y of types.lime) assert.ok(y >= L.bands[1] && y <= L.bands[2]);
    for (const y of types.grape) assert.ok(y >= L.bands[2] && y <= L.bands[3]);
  }
  assert.strictEqual(pufEarly, 0, 'no gummies in the first 10 s');
  assert.ok(pufLater > 8, 'gummies appear later: ' + pufLater);
  assert.ok(types.berry.length > types.grape.length, 'zone 0 is mostly shallow');
  // easy has far fewer gummies than hard
  function gummies(d) { let n = 0; for (let s = 1; s <= 4; s++) { const w = mk(d, s); let seen = new Set(); for (let i = 0; i < 120 * 90; i++) { w.update(H); for (const it of w.items) if (it.kind === 'gummy') seen.add(it.id); } n += seen.size; } return n; }
  const pe = gummies('easy'), ph = gummies('hard');
  assert.ok(pe * 3 < ph, 'easy ' + pe + ' vs hard ' + ph);
});

test('golden flake: ~1 in 12 spawns, never twice in a row, faster, golden event; spawnGold()', () => {
  let flakes = 0, gold = 0, twice = 0, events = 0, last = false, vG = 0, vN = 0, nG = 0, nN = 0;
  for (let s = 1; s <= 10; s++) {
    const w = mk('normal', s);
    const seen = new Set();
    for (let i = 0; i < 120 * 300; i++) {
      w.update(H);
      events += w.drainEvents().filter(e => e.type === 'golden').length;
      for (const it of w.items) {
        if (it.kind !== 'flake' || seen.has(it.id)) continue;
        seen.add(it.id); flakes++;
        const g = it.type === 'gold';
        if (g) { gold++; if (last) twice++; vG += Math.abs(it.vx); nG++; } else { vN += Math.abs(it.vx); nN++; }
        last = g;
      }
    }
  }
  const rate = gold / flakes;
  assert.ok(rate > 0.05 && rate < 0.11, 'gold rate ' + rate.toFixed(3) + ' of ' + flakes);
  assert.strictEqual(twice, 0, 'never twice in a row');
  assert.strictEqual(events, gold, 'golden event per golden spawn');
  assert.ok(vG / nG > 1.3 * (vN / nN), 'golden flakes drift faster');
  const w = mk(); w.drainEvents();
  const g = w.spawnGold();
  assert.strictEqual(g.type, 'gold');
  assert.ok(w.drainEvents().some(e => e.type === 'golden' && e.item === g));
  assert.ok(g.vx > 0 && g.x < w.layout.holeX);
});

test('setLayout: landscape → portrait keeps hook and swimmers in bounds', () => {
  const w = mk('normal', 9);
  run(w, 3); w.press(); run(w, 1);
  w.setLayout(560, 1200);
  const L = w.layout;
  assert.strictEqual(L.holeX, 280);
  assert.strictEqual(w.hook.x, 280 + w.hook.sway, 'hook x = holeX + sway');
  assert.ok(Math.abs(w.hook.sway) <= 280 - C.screenPad);
  assert.ok(w.hook.y >= L.minHookY && w.hook.y <= L.maxHookY);
  for (const it of w.items) if (it.state === 'swim') assert.ok(it.by >= L.minHookY - 1 && it.by <= L.maxHookY + 1, 'item depth mapped');
  run(w, 2);
  assert.ok(w.hook.y <= L.maxHookY);
  // during a reel too
  const v = mk('normal', 10); hookFlake(v, 'grape', 470);
  v.setLayout(720, 1600);
  assert.ok(v.reel.targetY > 1000 && v.hook.y > 1000 && v.reel.steps <= v.diff.stepsFull);
  run(v, 0.5);
  const g = v.items.find(i => i.state === 'hooked');
  near(g.y, v.hook.y + C.flakeHang, 1e-6);
});

// ---------- the gentle current ----------
/** the formula of DESIGN §5.1 */
const formula = (z, t) => C.currentDir[z] * (C.currentBase + C.currentAmp * Math.sin(2 * Math.PI * t / C.currentPeriod[z]));

test('CONFIG current: presets by difficulty, per-floor period/direction/strength, alias world.wind', () => {
  const e = C.difficulty.easy, n = C.difficulty.normal, h = C.difficulty.hard;
  assert.deepStrictEqual([e.driftMax, n.driftMax, h.driftMax], [18, 26, 34]);
  assert.deepStrictEqual([e.currentPush, n.currentPush, h.currentPush], [5, 8, 11]);
  for (const k of ['gustEvery']) for (const d of [e, n, h]) assert.ok(!(k in d), 'no gusts any more');
  assert.ok(!('forceGust' in PR.World.prototype), 'forceGust removed');
  for (const p of C.currentPeriod) assert.ok(p >= 9 && p <= 14, 'period 9–14 s');
  for (let z = 0; z < 3; z++) assert.strictEqual(C.currentDir[z + 1], -C.currentDir[z], 'directions alternate per floor');
  assert.ok(C.currentZoneMul[3] > C.currentZoneMul[0], 'livelier current on the rooftop');
  for (const z of [0, 1, 2, 3]) {
    const w = mk('normal', 1, 960, 540, z);
    near(w.driftMax(), 26 * C.currentZoneMul[z], 1e-9); near(w.currentPush(), 8 * C.currentZoneMul[z], 1e-9);
    assert.strictEqual(w.wind, w.current, 'alias');
    assert.strictEqual(w.wind.warn, 0, 'old code reading wind.warn is harmless');
  }
});

test('current: follows dir·(0.35 + 0.25·sin(2πt/T)) per floor, |value| in 0.1..0.6, same for every seed', () => {
  for (const z of [0, 1, 2, 3]) {
    const a = mk('normal', 1, 960, 540, z), b = mk('hard', 77, 960, 540, z);
    for (let i = 0; i < 120 * 30; i++) {
      a.update(H); b.update(H);
      if (i % 37 === 0) {
        near(a.current.value, formula(z, a.zoneTime), 1e-9, 'floor ' + z);
        assert.strictEqual(a.current.value, b.current.value, 'deterministic, independent of seed / difficulty');
        const v = Math.abs(a.current.value);
        assert.ok(v >= 0.1 - 1e-9 && v <= 0.6 + 1e-9);
        assert.strictEqual(Math.sign(a.current.value), C.currentDir[z]);
      }
    }
  }
});

test('current never jumps: tiny change per step, also across a floor change (smooth blend); currentAt predicts', () => {
  const w = mk('normal', 3);
  let maxStep = 0, prev = w.current.value;
  for (let i = 0; i < 120 * 60; i++) {
    if (i === 120 * 13 || i === 120 * 31 || i === 120 * 47) w.gotoLevel(w.level + 1);   // floor changes flip the direction
    w.update(H);
    maxStep = Math.max(maxStep, Math.abs(w.current.value - prev)); prev = w.current.value;
  }
  assert.ok(maxStep < 0.005, 'max Δvalue per 1/120 s ' + maxStep);
  assert.strictEqual(w.level, 3);
  near(w.current.value, formula(3, w.zoneTime), 1e-9, 'blend finished: on the new floor formula');
  // prediction: currentAt(dt) is exactly the value dt s later (incl. during a blend)
  const p = mk('normal', 4); run(p, 5); p.gotoLevel(1); run(p, 0.5);
  const want = p.currentAt(1.5); run(p, 1.5);
  near(p.current.value, want, 1e-9, 'currentAt');
});

test('sway: grows with depth, lags the current like a spring (slight overshoot), hook.x = holeX + sway', () => {
  const DM = C.difficulty.normal.driftMax;
  function steady(y) {
    const w = mk('normal', 1, 960, 1000); quiet(w); setCurrent(w, 1);
    w.hook.y = w.hook.prevY = y; w.hook.drop = false;
    w.items.length = 0;
    for (let i = 0; i < 120 * 6; i++) { w.hook.y = y; w.hook.vy = 0; w.update(H); }
    return w;
  }
  const L = mk('normal', 1, 960, 1000).layout;
  const ys = [L.minHookY, (L.minHookY + L.maxHookY) / 2, L.maxHookY];
  const sw = ys.map(y => steady(y).hook.sway);
  assert.ok(sw[0] < sw[1] && sw[1] < sw[2], 'deeper = more sway ' + sw.map(v => v.toFixed(1)));
  near(sw[2], DM, 0.3, 'bottom sway = driftMax'); near(sw[1], DM * (ys[1] - L.waterTop) / (L.maxHookY - L.waterTop), 0.3);
  const w2 = steady(L.maxHookY); assert.strictEqual(w2.hook.x, w2.layout.holeX + w2.hook.sway);
  // step response: lag and a little overshoot
  const w = mk('normal', 1, 960, 1000); quiet(w);
  w.hook.y = L.maxHookY; w.hook.drop = false; setCurrent(w, 1);
  const series = [];
  for (let i = 0; i < 120 * 5; i++) { w.hook.y = L.maxHookY; w.hook.vy = 0; w.update(H); series.push(w.hook.sway); }
  const at = s => series[Math.round(s / H) - 1];
  assert.ok(at(0.2) < 0.25 * DM, 'lags: ' + at(0.2).toFixed(1) + ' px after 0.2 s');
  assert.ok(at(0.6) > 0.4 * DM, 'gets there');
  const peak = Math.max(...series);
  assert.ok(peak > DM * 1.01 && peak < DM * 1.12, 'slight overshoot ' + peak.toFixed(1));
  near(series[series.length - 1], DM, 0.3, 'settles');
  // while reeling the line is taut: half the sway, and the grabbed shell follows hook.x
  const r = mk('normal', 1, 960, 1000); hookFlake(r, 'grape', L.maxHookY - 10);
  setCurrent(r, 1); run(r, 3);
  const f = r.items.find(i => i.state === 'hooked');
  near(r.hook.sway, 0.5 * DM * r.depthFrac(r.hook.y), 0.5, 'reel sway ×0.5');
  near(f.x, r.hook.x, 1e-6, 'shell rides the swayed claw');
  // collisions use hook.x
  const c = mk('normal', 1, 960, 1000); quiet(c); setCurrent(c, 1);
  c.hook.y = L.maxHookY; c.hook.drop = false;
  for (let i = 0; i < 120 * 5; i++) { c.hook.y = L.maxHookY; c.hook.vy = 0; c.update(H); }
  const off = place(c, 'flake', 'grape', c.layout.holeX - 20, L.maxHookY); off.r = 10; c.update(H);
  assert.strictEqual(c.phase, 'roam', 'nothing under the hatch column');
  place(c, 'flake', 'grape', c.hook.x, L.maxHookY); c.update(H);
  assert.strictEqual(c.phase, 'reel', 'grabbed at the swayed position');
  // the real (gentle) current: sway on the normal floor 0 stays small
  const g = mk('normal', 5); let maxSway = 0;
  for (let i = 0; i < 120 * 60; i++) { if (g.phase === 'roam' && !g.hook.holding) g.press(); g.update(H); maxSway = Math.max(maxSway, Math.abs(g.hook.sway)); }
  assert.ok(maxSway > 5 && maxSway <= 0.6 * DM * 1.1, 'gentle sway ' + maxSway.toFixed(1));
});

test('hook stays on screen (≥ 60 px from the edges) at 560×1600, 1280×540 and a tiny 320×480', () => {
  for (const [Wd, Hh] of [[560, 1600], [1280, 540], [320, 480], [960, 540]]) for (const diff of ['easy', 'hard']) {
    const w = mk(diff, 2, Wd, Hh, 3);
    let minX = 1e9, maxX = -1e9;
    for (let i = 0; i < 120 * 60; i++) {
      if (i % 120 === 0) setCurrent(w, (i / 120) % 2 ? 1 : -1);   // brutal flips (never happen in the game)
      if (w.phase === 'roam' && !w.hook.holding) w.press();
      if (w.phase === 'reel') { w.press(); w.release(); }
      w.update(H);
      minX = Math.min(minX, w.hook.x); maxX = Math.max(maxX, w.hook.x);
    }
    assert.ok(minX >= C.screenPad - 1e-9 && maxX <= Wd - C.screenPad + 1e-9, Wd + 'x' + Hh + ' ' + diff + ': ' + minX.toFixed(1) + '..' + maxX.toFixed(1));
  }
});

test('current: swimmers drift with it but never stall or reverse (≥ 40% own speed)', () => {
  let checked = 0, pushed = 0;
  for (const diff of ['easy', 'hard']) for (let seed = 1; seed <= 4; seed++) {
    const w = mk(diff, seed, 960, 540, 3);
    for (let i = 0; i < 120 * 60; i++) {
      if (i % 240 === 0) setCurrent(w, (i / 240) % 2 ? 1 : -1);
      w.update(H);
      for (const it of w.items) {
        if (it.state !== 'swim' || it.t < H * 1.5 || it.leaving) continue;
        const dx = it.x - it.prevX;
        assert.ok(dx * Math.sign(it.vx) >= C.minOwnSpeed * Math.abs(it.vx) * H - 1e-9, it.kind + ' stalled/reversed');
        if (Math.abs(dx / H - it.vx) > 1) pushed++;
        checked++;
      }
    }
  }
  assert.ok(checked > 10000 && pushed > checked * 0.5, 'the current really pushes: ' + pushed + '/' + checked);
  const w = mk('normal', 1); setCurrent(w, 1);
  const top = { vx: 40, y: w.layout.waterTop }, bot = { vx: 40, y: w.layout.maxHookY };
  near(w.effVx(top) - 40, 8, 1e-9); near(w.effVx(bot) - 40, 4, 1e-9);
  near(w.effVx({ vx: 10, y: 300 }), 10 + 8 * (1 - 0.5 * w.depthFrac(300)), 1e-9);
  setCurrent(w, -1); near(w.effVx({ vx: 5, y: 200 }), 2, 1e-9, 'clamped at 40% of own speed');
});

test('level 1 on Easy is gentle: tiny sway, slow push, few puffers', () => {
  const w = mk('easy');
  assert.ok(w.driftMax() * (C.currentBase + C.currentAmp) <= 12, 'max sway at the bottom ≈ 11 px');
  let maxSway = 0;
  for (let i = 0; i < 120 * 60; i++) { if (w.phase === 'roam' && !w.hook.holding) w.press(); w.update(H); maxSway = Math.max(maxSway, Math.abs(w.hook.sway)); }
  assert.ok(maxSway <= 12, 'sway ' + maxSway);
  assert.ok(w.currentPush() * 0.6 <= 3.01, 'push ≤ 3 px/s');
});

// ---------- combo (a streak stat) ----------
/** tap Good (inside the green, outside the gold) n times */
function goodTaps(w, n) { for (let k = 0; k < n && w.phase === 'reel'; k++) { tapAt(w, w.reel.zone + w.reel.width * 0.45); run(w, 0.3); } }
function slipTap(w) { tapAt(w, w.reel.zone > 0.5 ? 0 : 1); }
/** a deep grape on a tall screen on Hard: 6+ Good taps before it lands */
function deepReel(seed) { const w = mk('hard', seed || 1, 960, 1400); hookFlake(w, 'grape', w.layout.maxHookY); w.drainEvents(); return w; }

test('combo: +1 per Good/Perfect tap with an event, reset by a slip (comboBreak), maxCombo', () => {
  const w = deepReel(1);
  goodTaps(w, 3);
  let ev = w.drainEvents();
  assert.deepStrictEqual(J(ev.filter(e => e.type === 'combo').map(e => e.combo)), [1, 2, 3]);
  assert.strictEqual(w.combo, 3);
  tapAt(w, w.reel.zone); run(w, 0.3);                       // a Perfect counts too
  assert.strictEqual(w.combo, 4);
  w.drainEvents();
  slipTap(w);
  ev = w.drainEvents();
  assert.strictEqual(w.combo, 0);
  assert.ok(ev.some(e => e.type === 'comboBreak' && e.combo === 4));
  assert.strictEqual(w.stats.maxCombo, 4);
  // a 1-combo that breaks: no comboBreak event (nothing to lose)
  run(w, 0.4); goodTaps(w, 1); w.drainEvents(); slipTap(w);
  assert.ok(!w.drainEvents().some(e => e.type === 'comboBreak'));
  // escape and snap also reset
  const e2 = deepReel(2); goodTaps(e2, 2); for (let k = 0; k < 3 && e2.phase === 'reel'; k++) { slipTap(e2); run(e2, 0.4); }
  assert.strictEqual(e2.combo, 0); assert.strictEqual(e2.phase, 'roam');
  const s = mk('normal', 3); quiet(s); s.combo = 3; s.press(); place(s, 'gummy', 'gummy', s.hook.x, s.hook.y); s.update(H);
  assert.strictEqual(s.combo, 0, 'snap resets');
  assert.ok(s.drainEvents().some(e => e.type === 'comboBreak' && e.combo === 3));
  // a catch keeps the combo going into the next shell
  const c = mk('normal', 4); hookFlake(c, 'berry', 240);
  goodTaps(c, 5); assert.strictEqual(c.phase, 'roam'); assert.ok(c.combo >= 1 && c.combo === c.stats.good + c.stats.perfect);
});

// ---------- gravity per floor (the twist) ----------
/** deep scan: every number in the world's state is finite */
function noNaN(w) {
  const seen = new Set();
  function ok(v) {
    if (typeof v === 'number') return isFinite(v);
    if (!v || typeof v !== 'object' || seen.has(v)) return true;
    seen.add(v);
    for (const k in v) { if (k === 'rng' || k === 'events') continue; if (!ok(v[k])) { console.log('      NaN at ' + k); return false; } }
    return true;
  }
  return ok({ hook: w.hook, items: w.items, tosses: w.tosses, taffy: w.taffy, reel: w.reel, gravity: w.gravity, current: w.current, score: w.score });
}
const SIZES3 = [[960, 540], [1280, 540], [560, 1212]];

test('removed: no Inky helper anywhere (world API, CONFIG, stats, getState)', () => {
  const w = mk();
  for (const k of ['helper']) assert.ok(!(k in w), 'world.' + k);
  for (const f of ['helping', 'forceHelper', '_stepHelper', '_shoo']) assert.ok(!(f in PR.World.prototype), f);
  for (const k of Object.keys(C)) assert.ok(!/^helper|^shoo/.test(k), 'CONFIG.' + k);
  for (const k of Object.keys(w.stats)) assert.ok(!/^helper/.test(k), 'stats.' + k);
  assert.ok(!Object.keys(w.getState()).some(k => /helper|shoo/.test(k)));
  assert.ok('combo' in w && 'maxCombo' in w.stats, 'combo stays as a stat');
});

test('gravity: CONFIG per zone, instant at reset (also with a level option), getState.gravity, same for every seed', () => {
  assert.deepStrictEqual(J(C.gravityZone), [1.0, 0.7, 1.3, 0.5]);
  assert.strictEqual(C.gravityBlend, 2.5);
  for (let lv = 0; lv < 8; lv++) {
    const w = mk('normal', lv + 3, 960, 540, lv);
    assert.deepStrictEqual(J(w.gravity), { value: C.gravityZone[lv % 4], target: C.gravityZone[lv % 4], from: C.gravityZone[lv % 4], blend: 1 });
    assert.strictEqual(w.getState().gravity, C.gravityZone[lv % 4]);
    run(w, 1); assert.strictEqual(w.gravity.value, C.gravityZone[lv % 4], 'stays put inside a floor');
  }
  // no RNG: two different seeds / difficulties see exactly the same gravity curve through floor changes
  const a = mk('easy', 1), b = mk('hard', 99);
  for (let i = 0; i < 120 * 20; i++) {
    if (i % 600 === 300) { a.gotoLevel(a.level + 1); b.gotoLevel(b.level + 1); }
    a.update(H); b.update(H);
    assert.strictEqual(a.gravity.value, b.gravity.value);
  }
});

test('gravity shift: event right after levelUp, smoothstep over 2.5 s, tiny change per step, gravityAt predicts', () => {
  const w = mk('normal', 8); quiet(w);
  w.flakesInZone = w.flakesNeeded - 1;
  hookFlake(w, 'berry', 220);
  let ev = [], k = 0;
  while (w.phase === 'reel' && k++ < 20) { tapAt(w, w.reel.zone); run(w, 0.3); ev = ev.concat(w.drainEvents()); }
  const types = ev.map(e => e.type), iL = types.indexOf('levelUp');
  assert.ok(iL >= 0 && types[iL + 1] === 'gravityShift', 'gravityShift right after levelUp: ' + types.join(','));
  const gs = ev[iL + 1];
  near(gs.from, 1.0, 1e-9); near(gs.to, 0.7, 1e-9);
  // walk the blend through all 4 floors and the loop back (biggest jump 1.3 → 0.5)
  const g = mk('normal', 2); let maxStep = 0, prev = g.gravity.value, t = 0;
  for (let lv = 1; lv <= 5; lv++) {
    g.gotoLevel(lv);
    const want = g.gravityAt(1.0), from = g.gravity.from, to = g.gravity.target;
    assert.strictEqual(to, C.gravityZone[lv % 4]);
    for (let i = 0; i < 120 * 3; i++) {
      g.update(H); t += H;
      maxStep = Math.max(maxStep, Math.abs(g.gravity.value - prev)); prev = g.gravity.value;
      if (i === 119) near(g.gravity.value, want, 1e-9, 'gravityAt(1) = value 1 s later');
      if (i === 149) { const u = 150 * H / C.gravityBlend, s3 = u * u * (3 - 2 * u); near(g.gravity.value, from + (to - from) * s3, 1e-9, 'smoothstep'); }
    }
    near(g.gravity.value, to, 1e-12, 'blend done after 2.5 s'); assert.strictEqual(g.gravity.blend, 1);
  }
  assert.ok(maxStep < 0.0045, 'max Δg per 1/120 s ' + maxStep.toFixed(5));
  // a floor change in the middle of a blend starts from where the needle is (no jump)
  const m = mk('normal', 3); m.gotoLevel(2); run(m, 1); const mid = m.gravity.value; m.gotoLevel(3);
  near(m.gravity.from, mid, 1e-12); m.update(H); assert.ok(Math.abs(m.gravity.value - mid) < 0.005);
});

test('claw: terminal sink/rise speeds = term·g^k, ordered 0.5 < 0.7 < 1 < 1.3; weight and buoyancy scale with g', () => {
  assert.strictEqual(C.clawGravityK, 0.5);
  const res = {};
  for (const z of [3, 1, 0, 2]) {
    const w = quiet(mk('normal', 1, 960, 1600, z)), g = C.gravityZone[z], d = w.diff;
    w.press();
    let maxV = 0, t90 = null, t = 0;
    while (w.hook.y < w.layout.maxHookY - 1 && t < 10) { w.update(H); t += H; maxV = Math.max(maxV, w.hook.vy); if (t90 === null && w.hook.vy > 0.9 * d.sinkTerm * Math.sqrt(g)) t90 = t; }
    w.release(); run(w, 0.5);
    let minV = 0; t = 0;
    while (w.hook.y > w.layout.minHookY + 1 && t < 15) { w.update(H); t += H; minV = Math.min(minV, w.hook.vy); }
    near(maxV, d.sinkTerm * Math.pow(g, C.clawGravityK), 1, 'sink terminal at ' + g);
    near(-minV, d.riseTerm * Math.pow(g, C.clawGravityK), 1, 'rise terminal at ' + g);
    near(w.clawTerms().sink, d.sinkTerm * Math.sqrt(g), 1e-9);
    res[g] = { sink: maxV, rise: -minV, t90 };
  }
  assert.ok(res[0.5].sink < res[0.7].sink && res[0.7].sink < res[1].sink && res[1].sink < res[1.3].sink, 'sink ordered');
  assert.ok(res[0.5].rise < res[0.7].rise && res[0.7].rise < res[1].rise && res[1].rise < res[1.3].rise, 'rise ordered');
  // spin-up time ∝ v_t / a ∝ g^(k-1): the floaty claw takes longer to get going (glides), the heavy one drops briskly
  assert.ok(res[0.5].t90 > 1.25 * res[1].t90 && res[1.3].t90 < res[1].t90, 't90 ' + [0.5, 1, 1.3].map(g => res[g].t90.toFixed(2)));
  // the limit bounce: softer/longer when floaty, short thunk when heavy, always settles
  for (const z of [3, 2]) {
    const w = quiet(mk('normal', 1, 960, 1600, z)); w.press(); run(w, 9);
    near(w.hook.y, w.layout.maxHookY, 1e-6); near(w.hook.vy, 0, 30);
  }
});

test('bob: period ∝ 1/√g, amplitude ∝ 1/g (clamped), smooth through a gravity blend', () => {
  function measure(z) {
    const w = quiet(mk('normal', 1, 960, 1000, z));
    const it = w._newItem('flake', 'berry', 500, 0.0001, -1, 20, C.flakeBobAmp, C.flakeBobRate);
    it.x = it.prevX = 100; it.phase = 0;
    let lo = 1e9, hi = -1e9, ups = [], prev = it.y, t = 0, prevD = 0;
    for (let i = 0; i < 120 * 12; i++) {
      w.update(H); t += H;
      lo = Math.min(lo, it.y); hi = Math.max(hi, it.y);
      const d = it.y - prev; if (prevD <= 0 && d > 0) ups.push(t); prevD = d; prev = it.y;
    }
    const per = (ups[ups.length - 1] - ups[1]) / (ups.length - 2);
    return { amp: (hi - lo) / 2, per };
  }
  const base = measure(0);
  near(base.per, 2 * Math.PI / C.flakeBobRate, 0.05, 'base period');
  near(base.amp, C.flakeBobAmp, 0.05, 'base amplitude');
  for (const z of [1, 2, 3]) {
    const g = C.gravityZone[z], m = measure(z);
    near(m.per / base.per, 1 / Math.sqrt(g), 0.03, 'period at ' + g);
    near(m.amp / base.amp, Math.min(C.bobAmpMax, Math.max(C.bobAmpMin, 1 / g)), 0.03, 'amplitude at ' + g);
  }
  const w = mk('normal', 1); assert.strictEqual(w.bobAmpK(0.1), C.bobAmpMax); assert.strictEqual(w.bobAmpK(5), C.bobAmpMin);
  // through a 1.3 → 0.5 blend nothing jumps: max per-step move stays like a calm bob
  const b = mk('normal', 4, 960, 540, 2); run(b, 2); b.gotoLevel(3);
  let maxDy = 0;
  for (let i = 0; i < 120 * 4; i++) { b.update(H); for (const it of b.items) if (it.state === 'swim' && it.t > 2 * H) maxDy = Math.max(maxDy, Math.abs(it.y - it.prevY)); }
  assert.ok(maxDy < 0.6, 'max vertical move per step through the blend ' + maxDy.toFixed(3) + ' px');
});

test('toss: ballistic arc lands in the basket rim within 2 px for every g and screen; tossLand fires; T = clamp(1.0·g^−0.75)', () => {
  for (const [Wd, Hh] of SIZES3) for (const z of [0, 1, 2, 3]) {
    const w = mk('normal', 21, Wd, Hh, z), g = C.gravityZone[z], L = w.layout;
    assert.strictEqual(L.basketX, L.holeX - 150); assert.strictEqual(L.basketY, L.surfaceY - 26);
    hookFlake(w, 'lime', 260);
    let ev = [], k = 0;
    while (w.phase === 'reel' && k++ < 20) { tapAt(w, w.reel.zone); run(w, 0.3); ev = ev.concat(w.drainEvents()); if (w.tosses.length) break; }
    const ts = w.tosses[0];
    assert.ok(ts, 'a toss after the catch');
    const T = Math.min(C.tossTMax, Math.max(C.tossTMin, C.tossT * Math.pow(g, -0.75)));
    near(ts.T, T, 1e-9); near(ts.G, C.tossG * g, 1e-9);
    for (const f of ['type', 'x', 'y', 'prevX', 'prevY', 'vx', 'vy', 'rot', 'vr', 't', 'T']) assert.ok(f in ts, 'toss.' + f);
    let land = null, minY = 1e9, maxStep = 0, last = null, t = 0;
    for (let i = 0; i < 240 && !land; i++) {
      w.update(H); t += H;
      if (w.tosses.includes(ts)) { minY = Math.min(minY, ts.y); maxStep = Math.max(maxStep, Math.hypot(ts.x - ts.prevX, ts.y - ts.prevY)); last = [ts.x, ts.y]; }
      land = w.drainEvents().find(e => e.type === 'tossLand');
    }
    const tag = Wd + 'x' + Hh + ' g ' + g;
    assert.ok(land, tag + ': tossLand fired');
    near(land.x, L.basketX, 2, tag + ' x'); near(land.y, L.basketY, 2, tag + ' y');
    near(ts.x, L.basketX, 2); near(ts.y, L.basketY, 2);
    assert.strictEqual(land.appleType, 'lime'); assert.ok(land.item && land.item.type === 'lime');
    assert.ok(minY < L.basketY - 10, tag + ': a real arc above the rim (apex ' + minY.toFixed(0) + ')');
    assert.ok(maxStep < 8, tag + ': smooth flight ' + maxStep.toFixed(2) + ' px/step');
    assert.ok(Math.abs(ts.rot) > 1, 'spins');
    assert.strictEqual(w.tosses.length, 0);
  }
  // bounded: at most 4 in the air; the oldest lands at once when a 5th is thrown
  const b = mk(); let lands = 0;
  for (let i = 0; i < 6; i++) b._toss({ type: 'berry' }, b.layout.holeX, b.layout.waterTop - 4);
  lands = b.drainEvents().filter(e => e.type === 'tossLand').length;
  assert.strictEqual(b.tosses.length, C.maxTosses); assert.strictEqual(lands, 2);
  // tosses follow a layout change (re-aimed at the moved basket)
  const r = mk(); r._toss({ type: 'berry' }, r.layout.holeX, r.layout.waterTop - 4); run(r, 0.2); r.setLayout(560, 1212);
  let lr = null; for (let i = 0; i < 120 && !lr; i++) { r.update(H); lr = r.drainEvents().find(e => e.type === 'tossLand'); }
  near(lr.x, r.layout.basketX, 2); near(lr.y, r.layout.basketY, 2);
});

test('Gizmo hop: catch → hop height ∝ 1/g (v0 240 vs 1400·g), landing squash decays, prevHop for interpolation', () => {
  const H0 = {};
  for (const z of [0, 2, 3]) {
    const w = quiet(mk('normal', 1, 960, 540, z)), g = C.gravityZone[z], tf = w.taffy;
    w._hop();
    let top = 0, t = 0, landT = null, sq = 0;
    for (let i = 0; i < 240; i++) {
      w.update(H); t += H;
      assert.ok(tf.hop >= 0 && Math.abs(tf.hop - tf.prevHop) < 3, 'smooth hop');
      top = Math.max(top, tf.hop);
      if (landT === null && i > 2 && tf.hop === 0) { landT = t; sq = tf.squash; }
    }
    near(top, C.hopV0 * C.hopV0 / (2 * C.hopG * g), 1, 'apex at ' + g);
    near(landT, 2 * C.hopV0 / (C.hopG * g), 0.02, 'air time at ' + g);
    assert.ok(sq > 0.8, 'landing squash ' + sq); assert.ok(tf.squash < 0.01, 'squash decays');
    H0[g] = top;
  }
  assert.ok(H0[0.5] > H0[1] && H0[1] > H0[1.3]);
  // a catch triggers it
  const c = mk('normal', 4); hookFlake(c, 'berry', 230);
  let k = 0; while (c.phase === 'reel' && k++ < 20) { tapAt(c, c.reel.zone); run(c, 0.3); }
  assert.ok(c.stats.catches === 1);
  const c2 = mk('normal', 4); hookFlake(c2, 'berry', 230); k = 0; let hopped = false;
  while (k++ < 200) { if (c2.phase === 'reel') tapAt(c2, c2.reel.zone); c2.update(H); if (c2.taffy.hop > 5) hopped = true; }
  assert.ok(hopped, 'hops on a catch');
});

test('escape floats up ∝ g; snipped crab tumbles DOWN with g (spin, drag), lands and scuttles off', () => {
  function esc(z) {
    const w = mk('normal', 30, 960, 1000, z); hookFlake(w, 'grape', 800); const it = w.items.find(i => i.state === 'hooked');
    for (let k = 0; k < 3; k++) { tapAt(w, w.reel.zone > 0.5 ? 0 : 1); run(w, 0.4); }
    assert.strictEqual(it.state, 'escape');
    const y0 = it.y; run(w, 1.0); return y0 - it.y;
  }
  const e05 = esc(3), e1 = esc(0), e13 = esc(2);
  assert.ok(e05 > 20 && e05 < e1 && e1 < e13, 'escape rise ' + [e05, e1, e13].map(v => v.toFixed(0)));
  near(e13 / e05, 1.3 / 0.5, 0.35, 'rise ∝ g');
  function snip(z) {
    const w = quiet(mk('normal', 31, 960, 1000, z)), hk = w.hook;
    w.press(); w.update(H);
    const p = place(w, 'gummy', 'gummy', hk.x, hk.y + 5); w.update(H);
    assert.strictEqual(p.state, 'puffed');
    const y0 = p.y; let minY = y0, rot = 0, landedAt = null, t = 0, maxV = 0;
    for (let i = 0; i < 120 * 16 && w.items.includes(p); i++) {
      w.update(H); t += H; minY = Math.min(minY, p.y); rot = Math.max(rot, Math.abs(p.rot)); maxV = Math.max(maxV, p.y - p.prevY);
      if (p.landed && landedAt === null) landedAt = t;
      assert.ok(p.y <= w.layout.floorY + 1e-9, 'never below the pool bed');
    }
    assert.ok(y0 - minY < 6, 'only a tiny pop-kick upward');
    assert.ok(rot > 1, 'tumbles (spins)');
    assert.ok(landedAt !== null, 'lands on the pool bed');
    assert.ok(!w.items.includes(p), 'scuttles off the screen');
    return { landedAt, vmax: maxV / H };
  }
  const s05 = snip(3), s1 = snip(0), s13 = snip(2);
  assert.ok(s05.landedAt > s1.landedAt && s1.landedAt > s13.landedAt, 'sinks faster in higher g: ' + [s05, s1, s13].map(s => s.landedAt.toFixed(2)));
  assert.ok(s05.vmax < C.snipTerm * Math.sqrt(0.5) * 1.05 && s13.vmax < C.snipTerm * Math.sqrt(1.3) * 1.05, 'drag-limited');
});

test('weather + gravity: bubbles rise ∝ g, leaflets fall slower when floaty (no jumps), drops fall with g', () => {
  function bubbleRise(g) {
    const wx = new PR.Weather({ width: 960, height: 1000, seed: 3 }); wx.setLevel(0, { instant: true });
    for (let i = 0; i < 120; i++) wx.update(1 / 60, { surfaceY: 150, waterTop: 190, wind: 0, gravity: g });
    const bs = wx.particles.filter(p => p.kind === 'bubble'), y0 = bs.map(p => p.y);
    wx.update(1 / 60, { surfaceY: 150, waterTop: 190, wind: 0, gravity: g });
    let s = 0, n = 0; bs.forEach((p, i) => { if (p.kind === 'bubble') { s += (y0[i] - p.y) * 60; n++; } });
    return s / n;
  }
  const b05 = bubbleRise(0.5), b13 = bubbleRise(1.3);
  assert.ok(b13 > 1.8 * b05, 'bubble rise ' + b05.toFixed(0) + ' vs ' + b13.toFixed(0) + ' px/s');
  function leafFall(g) {
    const wx = new PR.Weather({ width: 960, height: 540, seed: 4 }); wx.setLevel(1, { instant: true });
    const ks = wx.particles.filter(p => p.kind === 'kelp'), y0 = ks.map(p => p.y);
    for (let i = 0; i < 60; i++) wx.update(1 / 60, { surfaceY: 150, waterTop: 190, wind: 0, gravity: g });
    let s = 0, n = 0; ks.forEach((p, i) => { const d = p.y - y0[i]; if (d > 0 && d < 80) { s += d; n++; } });
    return s / n;
  }
  const l05 = leafFall(0.5), l13 = leafFall(1.3);
  assert.ok(l13 > 1.3 * l05, 'leaf fall ' + l05.toFixed(1) + ' vs ' + l13.toFixed(1));
  // gravity blends smoothly: leaves never jump
  const wx = new PR.Weather({ width: 960, height: 540, seed: 5 }); wx.setLevel(1, { instant: true });
  let maxD = 0;
  for (let i = 0; i < 300; i++) {
    const g = 1.3 - 0.8 * Math.min(1, i / 150);
    const ps = wx.particles.filter(p => p.kind === 'kelp'), xs = ps.map(p => [p.x, p.y]);
    wx.update(1 / 60, { surfaceY: 150, waterTop: 190, wind: 0, gravity: g });
    ps.forEach((p, k) => { const d = Math.hypot(p.x - xs[k][0], p.y - xs[k][1]); if (d < 100) maxD = Math.max(maxD, d); });
  }
  assert.ok(maxD < 2.5, 'leaf max move per frame ' + maxD.toFixed(2));
  // drops are ballistic with g
  function dropFall(g) {
    const w2 = new PR.Weather({ width: 960, height: 540, seed: 6 }); w2.particles.length = 0; w2.setLevel(0, { instant: true }); w2.particles.length = 0;
    w2.burst('drop', 480, 190, 10, { speed: 1, gravity: 600 });
    const ds = w2.particles.filter(p => p.kind === 'burst'), y0 = ds.map(p => p.y);
    for (let i = 0; i < 30; i++) w2.update(1 / 60, { gravity: g });
    return ds.reduce((s, p, i) => s + p.y - y0[i], 0) / ds.length;
  }
  near(dropFall(1.3) / dropFall(0.5), 2.6, 0.15, 'drop fall ∝ g');
  // fixedG opt-out
  const w3 = new PR.Weather({ width: 960, height: 540, seed: 7 }); w3.burst('star', 480, 300, 3, { gravity: 300, fixedG: true });
  assert.ok(w3.particles.filter(p => p.kind === 'burst').every(p => p.gk === 0));
});

// ---------- bot / long runs ----------
test('bot skill 0.9 survives and clears ≥ 2 zones on normal', () => {
  for (const seed of [1, 2, 3]) {
    const r = playBot('normal', seed, 0.9, 300, { stopLevel: 2 });
    assert.ok(r.w.level >= 2, 'seed ' + seed + ' level ' + r.w.level);
    assert.ok(r.w.phase !== 'over' && r.w.lines >= 1);
    assert.ok(r.t < 240, 'two zones in < 4 min: ' + r.t.toFixed(0));
    assert.ok(r.w.stats.perfect > r.w.stats.slip);
  }
});

test('bot: low skill slips more than high skill; deterministic', () => {
  const lo = playBot('normal', 4, 0.3, 180), hi = playBot('normal', 4, 1, 180);
  const rate = w => w.stats.slip / Math.max(1, w.stats.slip + w.stats.good + w.stats.perfect);
  assert.ok(rate(lo.w) > rate(hi.w) + 0.1, rate(lo.w) + ' vs ' + rate(hi.w));
  assert.ok(hi.w.stats.perfect / Math.max(1, hi.w.stats.perfect + hi.w.stats.good) > 0.9, 'skill 1 ≈ always Perfect');
  const a = playBot('hard', 5, 0.7, 60), b = playBot('hard', 5, 0.7, 60);
  assert.strictEqual(JSON.stringify(a.w.getState()), JSON.stringify(b.w.getState()));
});

test('bot skill 1 survives 10 simulated minutes on Easy and Normal (current + gravity on), with weather', () => {
  for (const diff of ['easy', 'normal']) for (const seed of [1, 2, 3, 4]) {
    const r = playBot(diff, seed, 1, 600, { weather: true });
    assert.ok(r.w.phase !== 'over', diff + ' seed ' + seed + ' game over at level ' + r.w.level);
    assert.ok(r.w.stats.snaps <= 3, diff + ' seed ' + seed + ' snaps ' + r.w.stats.snaps);
    assert.ok(r.w.level >= 6, diff + ' seed ' + seed + ' level ' + r.w.level);
    assert.strictEqual(r.ev.filter(x => x === 'gravityShift').length, r.w.level, 'one gravityShift per floor change');
    assert.strictEqual(r.ev.filter(x => x === 'tossLand').length + r.w.tosses.length, r.w.totalFlakes, 'every catch lands in the basket');
    assert.ok(r.maxP < 160);
  }
});

test('10 simulated minutes (world + bot + weather) run in < 2 s', () => {
  const t0 = Date.now();
  const r = playBot('normal', 11, 0.95, 600, { weather: true });
  const ms = Date.now() - t0;
  assert.ok(ms < 2000, ms + ' ms');
  assert.ok(r.t >= 599 || r.w.phase === 'over');
  assert.ok(r.maxP < 160, 'particles ' + r.maxP);
  assert.ok(r.w.items.length < 40, 'items bounded ' + r.w.items.length);
  assert.ok(noNaN(r.w), 'no NaN anywhere in the world');
  console.log('      (10 min sim: ' + ms + ' ms, level ' + r.w.level + ', score ' + r.w.score + ', max particles ' + r.maxP + ', max combo ' + r.w.stats.maxCombo + ')');
});

// ---------- weather ----------
const SPRITES = PR.Weather.SPRITES;
test('weather: every floor, bursts, all screen sizes, swaying current — bounded (< 160), sane fields, right sprites', () => {
  assert.deepStrictEqual(J(SPRITES.slice().sort()), ['bubble_s', 'drop', 'heart', 'kelp_bit', 'lamp', 'leaf', 'mote', 'plankton', 'puff', 'ray', 'ring', 'sparkle', 'star']);
  for (const [W, Hh] of [[960, 540], [1280, 540], [720, 1600], [560, 1600], [560, 960]]) {
    const wx = new PR.Weather({ width: W, height: Hh, seed: 3 });
    for (let z = 0; z < 5; z++) {
      wx.setLevel(z, { instant: z === 0 });
      const seen = new Set(), seenSky = new Set(), seenWater = new Set();
      for (let i = 0; i < 60 * 8; i++) {
        if (i % 20 === 0) wx.burst('star', W / 2, 300, 30, { gravity: 300 });
        if (i % 33 === 0) wx.burst('heart', W / 2, 260, 8, { gravity: -30 });
        if (i % 41 === 0) wx.burst('drop', W / 2, 190, 12, { up: 1 });
        if (i % 47 === 0) wx.burst('leaf', W / 2, 120, 8, { gravity: 200 });
        const wind = 0.6 * Math.sin(i / 60 * 0.6), gravity = C.gravityZone[z % 4];
        wx.update(1 / 60, { hookX: W / 2, hookY: 300 + 200 * Math.sin(i / 20), surfaceY: 150, waterTop: 190, wind, gravity });
        assert.ok(wx.particles.length < 160, 'cap ' + wx.particles.length);
        for (const p of wx.particles) {
          seen.add(p.sprite);
          if (p.kind === 'burst') continue;
          (p.layer === 'sky' ? seenSky : seenWater).add(p.sprite);
        }
      }
      for (const p of wx.particles) {
        assert.ok(SPRITES.includes(p.sprite), p.sprite);
        assert.ok(['sky', 'back', 'front'].includes(p.layer));
        assert.ok(isFinite(p.x) && isFinite(p.y) && isFinite(p.rot) && p.size > 0 && p.alpha >= 0 && p.alpha <= 1.0001);
        if (p.kind === 'burst') continue;
        if (p.layer === 'sky') assert.ok(p.y <= 150 + 1e-9 && p.y >= 150 - 136 - 30, p.sprite + ' stays in the upper band ' + p.y.toFixed(0));
        else assert.ok(p.y >= 190 - 1e-9, p.sprite + ' under water ' + p.y.toFixed(0));
      }
      const zz = z % 4;
      assert.ok(seenWater.has('bubble_s'), 'rising bubbles in every floor');
      if (zz === 0) { assert.ok(seenSky.has('mote') && seenSky.has('bubble_s') && seenWater.has('mote'), 'dock'); assert.ok(!seen.has('kelp_bit') && !seen.has('lamp')); assert.ok(wx.ambient.dark < 0.05, 'dock: bright morning'); }
      if (zz === 1) assert.ok(seenSky.has('kelp_bit') && seenSky.has('plankton') && seenWater.has('plankton'), 'loft');
      if (zz === 2) { assert.ok(seenSky.has('puff') && seenSky.has('lamp'), 'terrace steam + lanterns'); assert.ok(wx.particles.some(p => p.kind === 'vent'), 'terrace vent bubbles'); }
      if (zz === 3) { assert.ok(seenSky.has('plankton') && seenSky.has('sparkle') && seenWater.has('sparkle'), 'lookout'); assert.ok(wx.ambient.glow > 0.5 && wx.ambient.dark > 0.2, 'lookout: night with glow'); }
      assert.ok('tint' in wx.ambient && 'glow' in wx.ambient && 'dark' in wx.ambient);
    }
    wx.resize(W === 960 ? 560 : 960, 1200);
    wx.update(1 / 60, {});
    assert.ok(wx.particles.length < 160);
  }
  // claw trail appears while the claw moves
  const wx = new PR.Weather({ width: 960, height: 540, seed: 1 });
  for (let i = 0; i < 30; i++) wx.update(1 / 60, { hookX: 480, hookY: 220 + i * 4, surfaceY: 150, waterTop: 190 });
  assert.ok(wx.particles.some(p => p.kind === 'trail'));
});

test('weather motion: drift with the current (inertia), bubbles rise + wobble, kelp swings like a pendulum, lamps bob', () => {
  function sim(zone, wind, secs, seed) {
    const wx = new PR.Weather({ width: 960, height: 540, seed: seed || 5 });
    wx.setLevel(zone, { instant: true });
    for (let i = 0; i < 60 * secs; i++) wx.update(1 / 60, { surfaceY: 150, waterTop: 190, wind });
    return wx;
  }
  function meanVx(zone, wind, kinds) {
    const wx = sim(zone, wind, 6);
    const ps = wx.particles.filter(p => kinds.includes(p.kind));
    const x0 = ps.map(p => p.x); wx.update(1 / 60, { surfaceY: 150, waterTop: 190, wind });
    let s = 0, n = 0; ps.forEach((p, i) => { const dx = p.x - x0[i]; if (Math.abs(dx) < 50) { s += dx * 60; n++; } });
    return s / Math.max(1, n);
  }
  for (const [z, kinds] of [[0, ['smote', 'wmote']], [1, ['kelp']], [0, ['bubble']], [2, ['spuff']]]) {
    const r = meanVx(z, 0.6, kinds), l = meanVx(z, -0.6, kinds);
    assert.ok(r > 2 && l < -2, 'zone ' + z + ' ' + kinds[0] + ': ' + r.toFixed(1) + ' / ' + l.toFixed(1));
  }
  // inertia: right after the current turns, motes still move the old way, then turn round
  const wx = sim(0, 0.6, 6);
  const motes = () => wx.particles.filter(p => p.kind === 'smote' && !p.dying);
  wx.update(1 / 60, { wind: -0.6 });
  assert.ok(motes().every(p => p.vx > 0), 'no instant reversal');
  for (let i = 0; i < 60 * 8; i++) wx.update(1 / 60, { wind: -0.6 });
  assert.ok(motes().every(p => p.vx < 0), 'turned round');
  // bubbles rise steadily and wobble sideways (with no current)
  const b = sim(0, 0, 2), bub = b.particles.filter(p => p.kind === 'bubble');
  const y0 = bub.map(p => p.y), xs = bub.map(p => [p.x]);
  for (let i = 0; i < 60; i++) { b.update(1 / 60, { wind: 0 }); bub.forEach((p, k) => xs[k].push(p.x)); }
  const rising = bub.filter((p, k) => p.kind === 'bubble' && p.y < y0[k] - 15).length;
  assert.ok(rising > bub.length * 0.6, 'bubbles rise ' + rising + '/' + bub.length);
  const wob = xs.map(a => Math.max(...a) - Math.min(...a));
  assert.ok(wob.filter(v => v > 2).length > bub.length * 0.6, 'bubbles wobble');
  // kelp: rot swings both ways (pendulum), sinks slowly
  const k = sim(1, 0, 1), kelp = k.particles.filter(p => p.kind === 'kelp');
  const rots = kelp.map(() => []), ky0 = kelp.map(p => p.y);
  for (let i = 0; i < 60 * 4; i++) { k.update(1 / 60, { wind: 0 }); kelp.forEach((p, j) => rots[j].push(p.rot)); }
  assert.ok(rots.every(r => Math.min(...r) < -0.3 && Math.max(...r) > 0.3), 'kelp swings ± like a falling leaf');
  const sank = kelp.map((p, j) => p.y - ky0[j]).filter(d => d > 0 && d < 100);
  assert.ok(sank.length > kelp.length * 0.5, 'kelp sinks slowly');
  // lamps bob slowly, little sideways drift
  const l = sim(2, 0, 1), lamps = l.particles.filter(p => p.kind === 'lamp');
  const ly = lamps.map(() => []);
  for (let i = 0; i < 60 * 8; i++) { l.update(1 / 60, { wind: 0 }); lamps.forEach((p, j) => ly[j].push(p.y)); }
  for (const a of ly) { const span = Math.max(...a) - Math.min(...a); assert.ok(span > 5 && span < 20, 'lamp bob ' + span.toFixed(1)); }
  let maxDy = 0; for (const a of ly) for (let i = 1; i < a.length; i++) maxDy = Math.max(maxDy, Math.abs(a[i] - a[i - 1]));
  assert.ok(maxDy < 0.5, 'lamps bob slowly: ' + maxDy.toFixed(2) + ' px/frame');
  assert.ok(lamps.every(p => p.glow), 'lamps glow');
});

// ---------- run ----------
let pass = 0, fail = 0;
test('anti-mash: hammering the button at 10 Hz makes a hooked flake escape (playtest guard)', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    let landed = 0, escaped = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const w = mk(d, seed); quiet(w); hookFlake(w, 'grape', w.layout.bands[2] + 20); w.drainEvents();
      for (let k = 0; k < 60 && w.phase === 'reel'; k++) { w.press(); w.release(); run(w, 0.1); }
      const ev = w.drainEvents().map(e => e.type);
      if (ev.includes('catch')) landed++; if (ev.includes('escape')) escaped++;
    }
    assert.ok(landed <= 3, d + ': mashing landed ' + landed + '/20');
    assert.ok(escaped >= 15, d + ': mashing escaped only ' + escaped + '/20');
  }
});

for (const t of tests) {
  try { t.fn(); pass++; console.log('PASS ' + t.name); }
  catch (e) { fail++; console.log('FAIL ' + t.name + '\n     ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n     ') : e)); }
}
console.log('\n' + pass + '/' + tests.length + ' passed' + (fail ? ', ' + fail + ' FAILED' : ''));
process.exit(fail ? 1 : 0);
