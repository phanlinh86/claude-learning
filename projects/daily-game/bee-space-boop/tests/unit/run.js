#!/usr/bin/env node
// Hum's Cupcake Moons — headless unit tests for rng / world / weather / bot (node, no deps).
// Run from projects/daily-game/bee-space-boop:   node tests/unit/run.js        (add --stats for the bot sweep)
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// ---------- load the classic browser scripts into a vm with a fake window ----------
const JS = path.join(__dirname, '..', '..', 'game', 'js');
function load() {
  const sandbox = { console };
  sandbox.window = sandbox;            // window === global, like a browser
  vm.createContext(sandbox);
  for (const f of ['rng.js', 'world.js', 'weather.js', 'bot.js']) {
    vm.runInContext(fs.readFileSync(path.join(JS, f), 'utf8'), sandbox, { filename: f });
  }
  return sandbox.HCM;
}
const HCM = load();
const W = HCM.World, C = W.CONFIG, H = C.STEP, HOME = C.HOME;
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
/** deep-equal across the vm realm boundary (JSON-normalised) */
const deq = (a, b, m) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), m);
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, (m || '') + ' got ' + a + ' want ' + b + ' ±' + tol);

// ---------- helpers ----------
function mk(diff, seed, extra) { return new W(Object.assign({ seed: seed || 1, difficulty: diff || 'normal' }, extra || {})); }
/** a world with spawning switched off (tests place critters with debugSpawn) */
function quiet(diff, seed) {
  const w = mk(diff, seed);
  w._quiet = true; hold(w); w.drainEvents();
  w.leaves = 4;   // the rule tests below count from 4 hearts (START_LEAVES is 5 since the playtest)
  return w;
}
function hold(w) { w.spawnT = 1e9; w.noFireflyT = -1e9; }
function tick(w) { if (w._quiet) hold(w); w.update(H); }
function steps(w, n, each) { const ev = []; for (let i = 0; i < n; i++) { tick(w); const e = w.drainEvents(); ev.push(...e); if (each) each(w, e); } return ev; }
function secs(w, s, each) { return steps(w, Math.round(s / H), each); }
function runUntil(w, pred, max) {
  const ev = []; let t = 0; max = max || 10;
  while (t < max) { tick(w); t += H; const e = w.drainEvents(); ev.push(...e); if (pred(e, w)) break; }
  return { ev, t };
}
const of = (ev, t) => ev.filter(e => e.type === t);
/** pop a critter and let it rise fully */
function popUp(w, i, type) { const c = w.debugSpawn(i, type || 'firefly'); secs(w, 0.3); return c; }
/** wait until Hum hovers at home again */
function settle(w) { runUntil(w, (e, w) => w.pip.state === 'home' && !w._fl, 3); }
function playBot(diff, seed, skill, maxS, opts) {
  opts = opts || {};
  const w = mk(diff, seed);
  if (opts.immortal) w.leaves = w.maxLeaves = 1e6;
  const bot = new HCM.Bot(w, { skill, seed: seed * 7 + 1 });
  const dt = 1 / 60; let t = 0; const ev = [];
  while (w.phase !== 'over' && t < maxS) {
    bot.step(dt); w.update(dt); t += dt;
    const e = w.drainEvents(); if (opts.keep) for (const x of e) ev.push(x);
  }
  return { w, t, bot, ev };
}

// ---------- RNG ----------
test('rng: same seed → same sequence, ranges hold', () => {
  const a = new HCM.RNG(42), b = new HCM.RNG(42), c = new HCM.RNG(43);
  const sa = [], sb = [], sc = [];
  for (let i = 0; i < 50; i++) { sa.push(a.next()); sb.push(b.next()); sc.push(c.next()); }
  assert.deepStrictEqual(sa, sb); assert.notDeepStrictEqual(sa, sc);
  const r = new HCM.RNG('x');
  for (let i = 0; i < 2000; i++) {
    const v = r.next(); assert.ok(v >= 0 && v < 1);
    const k = r.int(2, 5); assert.ok(k >= 2 && k <= 5 && k === Math.floor(k));
    const f = r.range(-3, 3); assert.ok(f >= -3 && f < 3);
  }
  assert.ok([1, 2, 3].includes(r.pick([1, 2, 3])));
});

// ---------- determinism / snapshot ----------
test('determinism: same seed + same taps → identical event log (bot and scripted taps); another seed differs', () => {
  const log = seed => JSON.stringify(playBot('normal', seed, 0.6, 60, { keep: true }).ev);
  assert.strictEqual(log(5), log(5));
  assert.notStrictEqual(log(5), log(6));
  // scripted: tap the centre of every hole in turn every 0.37 s, uneven frame times
  const scripted = seed => {
    const w = mk('easy', seed), ev = []; let t = 0, next = 0.37, k = 0;
    const dts = [1 / 60, 1 / 30, 1 / 144, 0.021];
    while (t < 40) {
      const dt = dts[k % 4]; w.update(dt); t += dt;
      if (t >= next) { const h = w.holes[k % w.holes.length]; ev.push(w.tapAt(h.x, h.y - 45 * h.s)); next += 0.37; }
      k++; ev.push(...w.drainEvents());
    }
    return JSON.stringify(ev) + JSON.stringify(w.getState());
  };
  assert.strictEqual(scripted(9), scripted(9));
});

test('contract: statics, initial state and a JSON-able getState(); no gravity twist left', () => {
  assert.deepStrictEqual(Array.from(W.BIOMES), ['meadow', 'crystal', 'comet', 'jelly']);
  assert.deepStrictEqual(Array.from(W.BIOME_NAMES), ['Moon Meadow', 'Crystal Canyon', 'Comet Ice Fields', 'Jelly Nebula']);
  assert.deepStrictEqual(Array.from(W.KINDS), ['mouse', 'alien', 'chick']);
  for (const k of ['GRAVITY', 'gravityOf', 'upGravFactor', 'ballistic']) assert.ok(!(k in W), 'World.' + k + ' left over');
  for (const k of ['TRICK_BONUS', 'TOY_GRAV', 'UP_GRAV_K', 'GOLD_GRAV_K', 'G', 'MULT_AT']) assert.ok(!(k in C), 'CONFIG.' + k + ' left over');
  assert.deepStrictEqual(Array.from(W.LAYOUTS.map(l => l.length)), [6, 8, 9, 9]);
  assert.deepStrictEqual(Object.assign({}, W.LAYOUTS[1][4]), { x: 165, y: 460, s: 1 });
  assert.ok(C.STEP <= 1 / 120 + 1e-12);
  assert.strictEqual(JSON.stringify(HOME), JSON.stringify({ x: 480, y: 146 }));
  const w = mk('easy', 3); secs(w, 3);
  const s = w.getState();
  assert.strictEqual(JSON.stringify(JSON.parse(JSON.stringify(s))), JSON.stringify(s));
  for (const k of ['phase', 'time', 'score', 'leaves', 'maxLeaves', 'level', 'zone', 'loop', 'levelBoops', 'levelGoal', 'combo',
    'mult', 'boops', 'golds', 'holes', 'pip', 'stats', 'size', 'grow', 'growEvery']) assert.ok(k in s, 'missing ' + k);
  for (const k of ['gravity', 'g']) assert.ok(!(k in s), 'left over ' + k);
  for (const k of ['x', 'y', 'px', 'py', 'vx', 'vy', 'tilt', 'face', 'state', 't', 'target', 'squash', 'size', 'grow', 'scale', 'flap']) assert.ok(k in s.pip, 'pip.' + k);
  for (const k of ['boops', 'golds', 'wrong', 'missed', 'bestCombo', 'leavesGained', 'buzzes', 'maxSize']) assert.ok(k in s.stats, 'stats.' + k);
  const c = s.holes.find(h => h.critter).critter;
  for (const k of ['kind', 'type', 'state', 'h', 'hPrev', 't', 'upFor', 'id']) assert.ok(k in c, 'critter.' + k);
  assert.ok(['firefly', 'gold', 'sleepy'].includes(c.type) && W.KINDS.includes(c.kind));
  assert.strictEqual(s.phase, 'play'); assert.strictEqual(s.leaves, C.START_LEAVES); assert.strictEqual(s.maxLeaves, 5);
  assert.strictEqual(s.levelGoal, 15); assert.strictEqual(s.size, 1); assert.strictEqual(s.mult, 1); assert.strictEqual(s.growEvery, C.DIFFICULTY.easy.growEvery);
  assert.strictEqual(s.pip.state, 'home'); assert.ok(Math.hypot(s.pip.x - 480, s.pip.y - 146) <= C.BOB_A + C.DRIFT_A + 0.5);
  assert.strictEqual(s.pip.scale, 1);
  // debugSpawn types
  const q = quiet('easy');
  assert.strictEqual(q.debugSpawn(0, 'gold').type, 'gold'); assert.strictEqual(q.debugSpawn(1, 'sleepy').type, 'sleepy');
  assert.strictEqual(q.debugSpawn(2).type, 'firefly'); assert.strictEqual(q.debugSpawn(99), null);
  const pops = of(q.drainEvents(), 'pop');
  assert.deepStrictEqual(Array.from(pops, e => e.critterType), ['gold', 'sleepy', 'firefly']);
  assert.ok(pops.every(e => e.type === 'pop' && typeof e.hole === 'number' && W.KINDS.includes(e.kind)));
});

// ---------- pop motion ----------
test('pop: rise spring overshoots ≈1.08 (bounded), settles at 1, hPrev trails h', () => {
  const w = quiet('easy');
  const c = w.debugSpawn(2);
  let peak = 0, peakT = 0, t = 0, upAt = -1;
  for (let i = 0; i < Math.round(0.4 / H); i++) {
    const before = c.h; tick(w); t += H;
    assert.strictEqual(c.hPrev, before);
    if (c.h > peak) { peak = c.h; peakT = t; }
    if (upAt < 0 && c.state === 'up') upAt = t;
  }
  assert.ok(peak > 1.04 && peak < 1.12, 'peak ' + peak);
  assert.ok(peakT > 0.06 && peakT < 0.16, 'peak at ' + peakT);
  near(upAt, C.RISE_T, 2 * H, 'rise→up');
  near(c.h, 1, 0.01, 'settled');
});

test('pop: up holds for upFor then sinks in 0.2 s; booped bounces when Hum lands, sinks BOOP_AFTER later; wow holds 0.4 s', () => {
  const w = quiet('easy');
  const c = w.debugSpawn(0, 'sleepy');
  const r = runUntil(w, () => c.state === 'sink', 10);
  near(r.t, C.RISE_T + c.upFor, 3 * H, 'sink start');
  const r2 = runUntil(w, (e, w) => w.holes[0].critter === null, 2);
  near(r2.t, C.SINK_T, 2 * H, 'sink time');
  // booped
  const b = popUp(w, 4);
  assert.strictEqual(w.tapHole(4), 'match');
  const T = w._fl.T;
  let maxH = 0, landT = -1, t = 0;
  runUntil(w, (e) => { t += 0; maxH = Math.max(maxH, b.h); if (landT < 0 && of(e, 'pipLand').length) landT = b.t; return b.state === 'sink'; }, 3);
  near(landT, T, 2 * H, 'lands at T');
  assert.ok(maxH > 1.03 && maxH < 1.12, 'happy bounce ' + maxH);
  // wow
  settle(w);
  const o = popUp(w, 2, 'sleepy');
  assert.strictEqual(w.tapHole(2), 'wrong'); assert.strictEqual(o.state, 'wow');
  const rw = runUntil(w, () => o.state === 'sink', 2);
  near(rw.t, C.WOW_HOLD, 2 * H, 'wow hold');
});

// ---------- Hum: bee flight (cubic Hermite + swoop, quintic time warp) ----------
/** fly from the pod to hole hi and record [t, x, y, vx, vy, tilt] until pipLand */
function flyRecord(w, hi) {
  const pts = []; let t = 0, land = null;
  while (t < 2 && !land) {
    tick(w); t += H; const e = w.drainEvents(); land = of(e, 'pipLand')[0];
    if (!land) pts.push([t, w.pip.x, w.pip.y, w.pip.vx, w.pip.vy, w.pip.tilt]);
  }
  return { pts, land, t };
}
const BOB = C.BOB_A + C.DRIFT_A + 0.5;   // px a hovering Hum may be off her base point

test('flight: World.warp is the quintic (σ(0)=0, σ(1)=1, σ\'(0)=a, σ\'(1)=0) and monotonic for a ∈ [0, 2.4]; a = 0 is smootherstep', () => {
  for (const a of [0, 0.25, 1, 2, 2.4]) {
    near(W.warp(0, a)[0], 0, 1e-12); near(W.warp(1, a)[0], 1, 1e-12); near(W.warp(0, a)[1], a, 1e-12); near(W.warp(1, a)[1], 0, 1e-12);
    let prev = -1; for (let u = 0; u <= 1.0001; u += 0.01) { const [s, ds] = W.warp(Math.min(1, u), a); assert.ok(s >= prev - 1e-12 && ds >= -1e-12, 'monotonic a=' + a); prev = s;
      // numeric derivative matches
      if (u > 0.01 && u < 0.99) near((W.warp(u + 1e-6, a)[0] - W.warp(u - 1e-6, a)[0]) / 2e-6, ds, 1e-5); }
  }
  for (let u = 0; u <= 1; u += 0.1) near(W.warp(u, 0)[0], u * u * u * (u * (6 * u - 15) + 10), 1e-12, 'smootherstep');
});

test('flight: every hole on every moon — leaves from the pod, lands exactly on the head point at T, analytic velocity, ' +
  'swoops up then drops in, stays below SKY_Y, tilt eased within ±0.35, face = side', () => {
  for (let L = 0; L < 4; L++) for (let hi = 0; hi < W.LAYOUTS[L].length; hi++) for (const size of [1, 5]) {
    const w = quiet('easy'); w.gotoLevel(L); hold(w); w.drainEvents(); w.debugSetSize(size); secs(w, 0.5);
    popUp(w, hi);
    const h = w.holes[hi], tx = h.x, ty = h.y - 112 * h.s;
    const x0 = w.pip.x, y0 = w.pip.y;
    assert.ok(Math.hypot(x0 - HOME.x, y0 - HOME.y) <= BOB, 'hovering at home');
    assert.strictEqual(w.tapHole(hi), 'match');
    const L0 = of(w.drainEvents(), 'pipLaunch')[0];
    assert.ok(L0 && L0.x === x0 && L0.y === y0 && L0.tx === tx && L0.ty === ty && L0.kind === 'hop', 'pipLaunch from where she is');
    const f = w._fl, dist = Math.hypot(tx - x0, ty - y0);
    const Tw = Math.min(C.HOP_MAX, Math.max(C.HOP_MIN, C.HOP_A + C.HOP_B * dist)) * (1 + C.SIZE_SLOW * (size - 1));
    near(f.T, Tw, 1e-9, 'T = clamp(a + b·dist) × (1 + SIZE_SLOW·(size−1))');
    const { pts, land, t } = flyRecord(w, hi);
    assert.ok(land, 'landed'); near(t, f.T, 1.5 * H, 'lands at T');
    assert.strictEqual(land.x, tx); assert.strictEqual(land.y, ty);
    assert.strictEqual(w.pip.x, tx); assert.strictEqual(w.pip.y, ty, 'exactly on the head point');
    assert.strictEqual(w.pip.state, 'boop'); near(w.pip.squash, 1, 0.1, 'settle squash');
    // first sample is next to the start (no teleport), the path is smooth: velocity ≈ finite differences
    assert.ok(Math.hypot(pts[0][1] - x0, pts[0][2] - y0) < 3, 'starts where she was');
    for (let k = 1; k < pts.length - 1; k++) {
      const fx = (pts[k + 1][1] - pts[k - 1][1]) / (2 * H), fy = (pts[k + 1][2] - pts[k - 1][2]) / (2 * H);
      near(pts[k][3], fx, 5 + 0.03 * Math.abs(fx), 'vx analytic'); near(pts[k][4], fy, 5 + 0.03 * Math.abs(fy), 'vy analytic');
    }
    // arrives slowly (settles), the swoop goes above the straight chord early on
    const last = pts[pts.length - 1]; assert.ok(Math.hypot(last[3], last[4]) < 120, 'gentle arrival ' + Math.hypot(last[3], last[4]).toFixed(0));
    const minY = Math.min(...pts.map(p => p[2])); assert.ok(minY >= C.SKY_Y - 1, 'below SKY_Y ' + minY);
    const kq = pts[Math.floor(pts.length * 0.4)], chordY = y0 + (ty - y0) * ((kq[1] - x0) / ((tx - x0) || 1));
    if (Math.abs(tx - x0) > 100) assert.ok(kq[2] < chordY - 5, 'swoops above the chord');
    assert.ok(f.B >= 0 && f.B <= C.BULGE_MAX + 1e-9);
    const maxTilt = Math.max(...pts.map(p => Math.abs(p[5])));
    assert.ok(maxTilt <= C.TILT_MAX + 1e-12, 'tilt clamp');
    for (let k = 1; k < pts.length; k++) assert.ok(Math.abs(pts[k][5] - pts[k - 1][5]) < 0.06, 'tilt eased');
    if (Math.abs(tx - x0) > 100) { assert.ok(maxTilt > 0.15, 'banks ' + maxTilt); assert.strictEqual(w.pip.face, Math.sign(tx - x0)); }
    if (Math.abs(tx - x0) > 100) assert.ok(Math.sign(pts[Math.floor(pts.length / 2)][5]) === Math.sign(tx - x0), 'banks into the turn (clockwise = right)');
  }
});

test('flight: a retarget mid-flight is C1 — position AND velocity continuous — and still lands exactly on the new head', () => {
  for (const [a, b, dt] of [[0, 5, 0.12], [3, 2, 0.2], [5, 0, 0.05], [1, 3, 0.3], [2, 3, 0.15]]) for (const size of [1, 3, 5]) {   // pairs > 245 px apart: no Big Buzz
    const w = quiet('easy'); w.debugSetSize(size); popUp(w, a); popUp(w, b);
    assert.strictEqual(w.tapHole(a), 'match');
    secs(w, dt);
    assert.strictEqual(w.pip.state, 'hop');
    const before = { x: w.pip.x, y: w.pip.y, vx: w.pip.vx, vy: w.pip.vy };
    assert.strictEqual(w.tapHole(b), 'match');
    const f = w._fl;
    assert.strictEqual(f.x0, before.x); assert.strictEqual(f.y0, before.y); assert.strictEqual(w.pip.target.hole, b);
    const p0 = W.flightAt(f, 0);
    near(p0.x, before.x, 1e-9); near(p0.y, before.y, 1e-9);
    near(p0.vx, before.vx, 1e-6, 'vx continuous'); near(p0.vy, before.vy, 1e-6, 'vy continuous');
    // the next step moves by ≈ v·dt (no snap; the rest is curvature ½·a·dt², a ≤ 60 000 px/s² → ≤ 2.1 px)
    tick(w);
    near(w.pip.x, before.x + before.vx * H, 2.2, 'x step'); near(w.pip.y, before.y + before.vy * H, 2.2, 'y step');
    let maxTilt = 0;
    runUntil(w, (e, w) => { maxTilt = Math.max(maxTilt, Math.abs(w.pip.tilt)); return of(e, 'pipLand').length > 0; }, 2);
    const hb = w.holes[b]; assert.strictEqual(w.pip.x, hb.x); assert.strictEqual(w.pip.y, hb.y - 112 * hb.s);
    assert.ok(maxTilt <= C.TILT_MAX + 1e-12);
  }
  // World.flight directly: random starts/velocities — the path starts at P0 with v0 and ends at P1 at rest
  const r = new HCM.RNG(3);
  for (let k = 0; k < 300; k++) {
    const x0 = r.range(150, 800), y0 = r.range(120, 400), vx = r.range(-1500, 1500) * (k % 5 ? 1 : 0), vy = r.range(-1500, 1500) * (k % 5 ? 1 : 0);
    const x1 = r.range(150, 800), y1 = r.range(150, 400), T = r.range(0.3, 0.8);
    const f = W.flight(x0, y0, vx, vy, x1, y1, T, { bulge: r.range(0, 80) });
    const a = W.flightAt(f, 0), e = W.flightAt(f, T);
    near(a.x, x0, 1e-9); near(a.y, y0, 1e-9); near(a.vx, vx, 1e-6); near(a.vy, vy, 1e-6);
    near(e.x, x1, 1e-9); near(e.y, y1, 1e-9); near(e.vx, 0, 1e-9); near(e.vy, 0, 1e-9);
    for (let t = 0.01; t < T; t += 0.01) { const p = W.flightAt(f, t); assert.ok(isFinite(p.x + p.y + p.vx + p.vy)); }
  }
});

test('Hum: munches BOOP_T on the head, then a slower lazy return home (bigger swoop), pipHome + squash; then she hovers ' +
  '(bob ≈3 px at ≈2 Hz, deterministic, faded in so the landing is exact)', () => {
  for (const hi of [0, 2, 4]) {
    const w = quiet('easy'); popUp(w, hi);
    w.tapHole(hi); const hop = w._fl;
    runUntil(w, e => of(e, 'pipLand').length > 0, 1);
    const rb = runUntil(w, (e, w) => w.pip.state === 'return', 1);
    near(rb.t, C.BOOP_T, 2 * H, 'munch time');
    const L1 = of(rb.ev, 'pipLaunch').pop();
    assert.ok(L1 && L1.kind === 'return' && L1.tx === HOME.x && L1.ty === HOME.y);
    const f = w._fl;
    assert.ok(f.T > hop.T, 'return slower: ' + f.T + ' vs ' + hop.T);
    near(f.T, Math.min(C.RET_MAX, Math.max(C.RET_MIN, C.RET_A + C.RET_B * Math.hypot(f.x1 - f.x0, f.y1 - f.y0))), 1e-9);
    let home = null, t = 0, minY = 1e9;
    while (t < 2 && !home) { tick(w); t += H; const e = w.drainEvents(); home = of(e, 'pipHome')[0]; if (!home) minY = Math.min(minY, w.pip.y); }
    assert.ok(home); near(t, f.T, 1.5 * H); assert.strictEqual(home.x, HOME.x); assert.strictEqual(home.y, HOME.y);
    assert.strictEqual(w.pip.x, HOME.x); assert.strictEqual(w.pip.y, HOME.y);
    assert.ok(minY >= C.SKY_Y - 1);
    assert.strictEqual(w.pip.state, 'home'); near(w.pip.squash, 1, 0.1);
    // hover: fades in, stays within the bob, never NaN, tilt back to level
    const ys = [], xs = []; secs(w, 1.0); secs(w, 3, (w) => { ys.push(w.pip.y); xs.push(w.pip.x); });
    assert.ok(w.pip.squash < 0.01, 'squash decays');
    const yr = Math.max(...ys) - Math.min(...ys), xr = Math.max(...xs) - Math.min(...xs);
    assert.ok(yr > 2 * C.BOB_A * 0.8 && yr < 2 * C.BOB_A + 0.5, 'bob range ' + yr);
    assert.ok(xr > 0.5 && xr < 2 * C.DRIFT_A + 0.5, 'drift range ' + xr);
    let cross = 0; for (let k = 1; k < ys.length; k++) if ((ys[k] - HOME.y) * (ys[k - 1] - HOME.y) < 0) cross++;
    near(cross / 2 / 3, C.BOB_HZ, 0.3, 'bob frequency');
    assert.ok(Math.abs(w.pip.tilt) < 0.05, 'level at rest');
  }
  // deterministic: the hover is a function of world time
  const a = quiet('easy'), b = quiet('easy'); secs(a, 2.3); secs(b, 2.3); assert.strictEqual(a.pip.y, b.pip.y); assert.strictEqual(a.pip.x, b.pip.x);
});

test('Hum: flap phase advances at ≈9 Hz hovering, ≈12 Hz flying, −0.6 Hz per size step; wrapped to [0, 2π)', () => {
  const rate = (size, fly) => {
    const w = quiet('easy'); w.debugSetSize(size);
    if (fly) { popUp(w, 4); w.tapHole(4); }
    const f0 = w.pip.flap; let acc = 0, prev = f0;
    for (let k = 0; k < 24; k++) { tick(w); let d = w.pip.flap - prev; if (d < 0) d += 2 * Math.PI; acc += d; prev = w.pip.flap; assert.ok(w.pip.flap >= 0 && w.pip.flap < 2 * Math.PI); }
    if (fly) assert.ok(w._fl, 'still flying');
    return acc / (2 * Math.PI) / (24 * H);
  };
  near(rate(1, false), 9, 1e-6); near(rate(1, true), 12, 1e-6); near(rate(5, false), 9 - 2.4, 1e-6); near(rate(3, true), 12 - 1.2, 1e-6);
});

test('Hum: a tap while munching or flying home is taken (never blocked by her flight); px/py trail x/y', () => {
  const w = quiet('easy');
  popUp(w, 1); assert.strictEqual(w.tapHole(1), 'match'); assert.strictEqual(w.pip.state, 'hop');
  const px = w.pip.x; tick(w); assert.strictEqual(w.pip.px, px);
  w.debugSpawn(0); runUntil(w, e => of(e, 'pipLand').length > 0, 1); secs(w, 0.05);
  assert.strictEqual(w.pip.state, 'boop'); assert.strictEqual(w.tapHole(0), 'match'); assert.strictEqual(w.pip.target.hole, 0);
  runUntil(w, (e, w) => w.pip.state === 'return', 2); secs(w, 0.1);
  popUp(w, 3); assert.strictEqual(w.tapHole(3), 'match'); assert.strictEqual(w.pip.target.hole, 3);
});

test('Hum: in long bot games she stays between SKY_Y (−4 px of re-aim momentum) and the front heads, never NaN; a booped critter never sinks before she lands', () => {
  for (const [diff, skill] of [['easy', 0.3], ['hard', 1]]) {
    const w = mk(diff, 5); w.leaves = w.maxLeaves = 1e6;
    const bot = new HCM.Bot(w, { skill, seed: 3 }); let lo = 1e9, hi = -1e9, bad = 0;
    for (let i = 0; i < 60 * 150; i++) {
      bot.step(1 / 60); w.update(1 / 60);
      for (const e of w.drainEvents()) if (e.type === 'pipLand' && e.hole >= 0) { const c = w.holes[e.hole].critter; if (!c || c.state !== 'booped') bad++; }
      lo = Math.min(lo, w.pip.y); hi = Math.max(hi, w.pip.y);
      assert.ok(isFinite(w.pip.x + w.pip.y + w.pip.tilt + w.pip.scale + w.pip.flap));
      assert.ok(Math.abs(w.pip.tilt) <= C.TILT_MAX + 1e-12);
    }
    assert.ok(lo >= C.SKY_Y - 4 && hi <= 480 - 112 + 40, diff + ' y ' + lo + '..' + hi);
    assert.ok(w.pip.size >= 3, diff + ' grew to ' + w.pip.size);
    assert.strictEqual(bad, 0, 'landed on a critter that had already gone');
  }
});

// ---------- scoring ----------
test('scoring: 10 × size, gold 5 × 10 × size and counts 1 toward the moon; combo streak events (no multiplier); +1 heart every 12', () => {
  const w = quiet('normal'); w.growEvery = 5;
  const pts = [], combos = [], gained = [], golds = [], mults = [];
  for (let k = 0; k < 13; k++) {
    const i = k % 2 ? 5 : 0, type = k === 2 || k === 11 ? 'gold' : 'firefly';   // two far holes: no Big Buzz
    popUp(w, i, type);
    assert.strictEqual(w.tapHole(i), 'match');
    const ev = w.drainEvents(), b = of(ev, 'boop')[0];
    assert.strictEqual(of(ev, 'boop').length, 1);
    pts.push(b.points); golds.push(b.gold); mults.push(b.mult); combos.push(...of(ev, 'combo').map(e => e.n)); gained.push(...of(ev, 'leafGained'));
    assert.strictEqual(b.buzz, false); assert.strictEqual(b.combo, k + 1);
    near(b.x, w.holes[i].x, 1e-9); near(b.y, w.holes[i].y - 31 * w.holes[i].s, 1e-9, 'cupcake point');
    secs(w, 0.9);
  }
  // growth: 1,1,3(gold) → size 2 after the 3rd tap (1+1+3 = 5), size 3 after tap 8, 1+1+1+3 → size 4 after tap 12
  deq(mults, [1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 4]);
  deq(pts, mults.map((m, k) => 10 * m * (golds[k] ? 5 : 1)));
  deq(golds, [false, false, true, false, false, false, false, false, false, false, false, true, false]);
  deq(combos, [5, 10]);
  assert.strictEqual(gained.length, 1); assert.strictEqual(gained[0].leaves, 5); assert.strictEqual(w.leaves, 5);
  assert.strictEqual(w.score, pts.reduce((a, b) => a + b, 0));
  assert.strictEqual(w.boops, 13); assert.strictEqual(w.levelBoops, 13); assert.strictEqual(w.golds, 2); assert.strictEqual(w.stats.golds, 2);
  assert.strictEqual(w.stats.bestCombo, 13); assert.strictEqual(w.mult, w.pip.size);
  // never above 5 hearts
  for (let k = 0; k < 12; k++) { w.levelBoops = 0; popUp(w, k % 2 ? 5 : 0); w.tapHole(k % 2 ? 5 : 0); secs(w, 0.9); }
  assert.strictEqual(w.leaves, 5);
});

test('napper = wrong: −1 heart, combo resets, critter says wow, Hum dizzy ≈0.6 s; busy only for the first 0.35 s', () => {
  const w = quiet('normal');
  for (let k = 0; k < 3; k++) { popUp(w, k); w.tapHole(k); secs(w, 0.9); }
  settle(w);
  assert.strictEqual(w.combo, 3);
  popUp(w, 3, 'sleepy'); popUp(w, 4); w.drainEvents();
  assert.strictEqual(w.tapHole(3), 'wrong');
  const ev = w.drainEvents();
  const wr = of(ev, 'wrong')[0];
  assert.ok(wr && wr.hole === 3); near(wr.y, w.holes[3].y - 31 * w.holes[3].s, 1e-9);
  assert.strictEqual(of(ev, 'leafLost')[0].leaves, 3); assert.strictEqual(of(ev, 'boop').length, 0);
  assert.strictEqual(w.leaves, 3); assert.strictEqual(w.combo, 0); assert.strictEqual(w.mult, 1);
  assert.strictEqual(w.pip.state, 'dizzy'); assert.strictEqual(w.stats.wrong, 1);
  secs(w, 0.2); assert.strictEqual(w.tapHole(4), 'busy');
  secs(w, 0.17); assert.strictEqual(w.tapHole(4), 'match');
  assert.strictEqual(w.pip.state, 'hop');
  // dizzy on the pad → home on its own after DIZZY_T, with a wobble
  const w2 = quiet('normal'); popUp(w2, 0, 'sleepy');
  w2.tapHole(0); let maxTilt = 0;
  const r = runUntil(w2, (e, w) => { maxTilt = Math.max(maxTilt, Math.abs(w.pip.tilt)); return w.pip.state !== 'dizzy'; }, 2);
  near(r.t, C.DIZZY_T, 2 * H); assert.ok(maxTilt > 0.1 && maxTilt <= C.TILT_MAX + 1e-12, 'wobble ' + maxTilt);
  assert.strictEqual(w2.pip.state, 'home'); assert.ok(Math.abs(w2.pip.x - HOME.x) <= C.DRIFT_A + 0.5);
  // dizzy while standing on a head → hops home dazed
  const w3 = quiet('normal'); popUp(w3, 4); popUp(w3, 0, 'sleepy');
  w3.tapHole(4); runUntil(w3, e => of(e, 'pipLand').length > 0, 1); secs(w3, 0.36);
  assert.strictEqual(w3.tapHole(0), 'wrong');
  const r3 = runUntil(w3, e => of(e, 'pipHome').length > 0, 2);
  assert.ok(r3.t < 0.8); settle(w3); assert.strictEqual(w3.pip.state, 'home');
});

test('taps: empty hole / sinking critter → empty (no penalty); outside every zone → none', () => {
  const w = quiet('normal');
  assert.strictEqual(w.tapHole(0), 'empty'); assert.strictEqual(of(w.drainEvents(), 'empty').length, 1);
  const c = popUp(w, 1, 'sleepy'); c.state = 'sink'; c.t = 0; c.h0 = 1;
  assert.strictEqual(w.tapHole(1), 'empty');
  assert.strictEqual(w.tapAt(10, 10), 'none'); assert.strictEqual(w.tapHole(42), 'none');
  assert.strictEqual(w.leaves, 4); assert.strictEqual(w.stats.wrong, 0);
  // too low in the rise (h < 0.25) does not count yet
  secs(w, 1.2);
  w.debugSpawn(2); tick(w);
  assert.ok(w.holes[2].critter.h < C.HIT_MIN_H); assert.strictEqual(w.tapHole(2), 'empty');
});

test('miss rule: a firefly holder (gold too) ducking un-booped costs a heart on Normal/Hard, not on Easy; sleepers never miss', () => {
  for (const [diff, cost] of [['easy', 0], ['normal', 1], ['hard', 1]]) {
    for (const type of ['firefly', 'gold']) {
      const w = quiet(diff); w.combo = 4;
      w.debugSpawn(0, type);
      const ev = runUntil(w, e => e.some(x => x.type === 'miss'), 6).ev;
      const m = of(ev, 'miss');
      assert.strictEqual(m.length, 1, diff); assert.strictEqual(m[0].hole, 0);
      assert.strictEqual(of(ev, 'leafLost').length, cost, diff); assert.strictEqual(w.leaves, 4 - cost, diff);
      assert.strictEqual(w.combo, cost ? 0 : 4, diff); assert.strictEqual(w.stats.missed, 1);
      w.debugSpawn(1, 'sleepy');
      assert.strictEqual(of(secs(w, 5), 'miss').length, 0);
    }
  }
});

test('mash guard: 3 empty taps within 1 s → Hum naps 1.5 s (busy, nap event), no heart lost; slow taps never nap', () => {
  const w = quiet('easy');
  const l0 = w.leaves; let ev = [];
  for (let k = 0; k < 3; k++) { assert.strictEqual(w.tapHole(k), 'empty'); ev.push(...w.drainEvents()); ev.push(...secs(w, 0.1)); }
  assert.strictEqual(of(ev, 'nap').length, 1);
  assert.ok(w.napT > 1.2, 'nap ' + w.napT); assert.strictEqual(w.leaves, l0); assert.strictEqual(w.pip.state, 'dizzy');
  popUp(w, 4); assert.strictEqual(w.tapHole(4), 'busy');
  secs(w, 1.5); popUp(w, 5); assert.strictEqual(w.tapHole(5), 'match');
  const w2 = quiet('easy');
  for (let k = 0; k < 6; k++) { w2.tapHole(k % 6); secs(w2, 0.6); }
  assert.strictEqual(w2.napT, 0);
});

// ---------- spawning / fairness ----------
test('spawning: never into an occupied burrow, avoids the one just vacated, respects max up, sleepers are a real choice', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    for (let L = 0; L < 4; L++) {
      const w = mk(diff, 11 + L); w.gotoLevel(L); w.leaves = 1e6; w.drainEvents();
      let pre = w.holes.map(h => h.critter && h.critter.id), lastVac = -1, pops = 0, fly = 0, freeOther = 0;
      const max = C.DIFFICULTY[diff].maxUp[L];
      for (let i = 0; i < Math.round(120 / H); i++) {
        w.update(H);
        for (const e of w.drainEvents()) {
          if (e.type !== 'pop') continue;
          pops++; if (e.critterType !== 'sleepy') fly++;
          assert.ok(!pre[e.hole], 'spawned into an occupied burrow');
          if (e.hole === lastVac && pre.filter((x, k) => !x && k !== lastVac).length) freeOther++;
        }
        let live = 0;
        w.holes.forEach((h, k) => { if (pre[k] && !h.critter) lastVac = k; if (h.critter && h.critter.state !== 'sink') live++; });
        assert.ok(live <= max + 1, 'max up ' + live + '>' + (max + 1));
        pre = w.holes.map(h => h.critter && h.critter.id);
      }
      assert.strictEqual(freeOther, 0, 'spawned into the just-vacated burrow while others were free');
      const frac = fly / pops;
      assert.ok(pops > 40 && frac > 0.45 && frac < 0.85, diff + ' L' + L + ' firefly share ' + frac.toFixed(2) + ' of ' + pops);
    }
  }
});

test('fairness: a cupcake holder is visible again within ≈2 s (no taps, every difficulty and moon)', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    for (let L = 0; L < 4; L++) {
      const w = mk(diff, 21 + L); w.gotoLevel(L); w.leaves = 1e6; w.drainEvents();
      let since = 0, worst = 0;
      for (let i = 0; i < Math.round(120 / H); i++) {
        w.update(H); w.drainEvents();
        const vis = w.holes.some(h => h.critter && (h.critter.state === 'rise' || h.critter.state === 'up') && h.critter.type !== 'sleepy');
        since = vis ? 0 : since + H;
        if (w.time > C.START_DELAY + 0.5) worst = Math.max(worst, since);
      }
      assert.ok(worst <= C.FAIR_T + C.FAIR_HURRY + 0.05, diff + ' L' + L + ' worst gap ' + worst.toFixed(2));
    }
  }
});

test('first pop of every moon holds a (plain) cupcake; gold never before the 4th pop; gold ≈ GOLD_P of later cupcake pops', () => {
  let firsts = 0, early = 0, later = 0, laterGold = 0;
  for (const diff of ['easy', 'normal', 'hard']) {
    for (let seed = 1; seed <= 40; seed++) {
      const w = mk(diff, seed); w.leaves = 1e6;
      const bot = new HCM.Bot(w, { skill: 1, seed });
      let idx = 0;
      for (let i = 0; i < 60 * 70; i++) {
        bot.step(1 / 60); w.update(1 / 60);
        for (const e of w.drainEvents()) {
          if (e.type === 'levelUp') idx = 0;
          if (e.type !== 'pop') continue;
          if (idx === 0) { firsts++; assert.strictEqual(e.critterType, 'firefly', diff + ' seed ' + seed + ' first pop'); }
          if (idx < C.GOLD_AFTER && e.critterType === 'gold') early++;
          if (idx >= C.GOLD_AFTER && e.critterType !== 'sleepy') { later++; if (e.critterType === 'gold') laterGold++; }
          idx++;
        }
      }
    }
  }
  assert.ok(firsts > 300, 'moons seen ' + firsts);
  assert.strictEqual(early, 0, 'gold in the first 3 pops');
  const p = laterGold / later;
  assert.ok(p > C.GOLD_P * 0.7 && p < C.GOLD_P * 1.3, 'gold share ' + p.toFixed(3) + ' of ' + later);
  // a gold stays up × GOLD_UP_K
  const w = quiet('easy'), a = w.debugSpawn(0, 'firefly'), g = w.debugSpawn(1, 'gold');
  near(g.upFor / a.upFor, C.GOLD_UP_K, C.GOLD_UP_K * 0.25, 'gold up ratio');
  const base = C.DIFFICULTY.easy.up;
  assert.ok(g.upFor >= C.GOLD_UP_K * base * 0.88 - 1e-9 && g.upFor <= C.GOLD_UP_K * base * 1.12 + 1e-9);
});

test('moon 1 on Easy is gentle: ≈2.8 s up time, ≤ 2 up, 75 % cupcakes, first pop a cupcake, misses free', () => {
  const w = mk('easy', 9); w.drainEvents();
  const ev = secs(w, 2.0);
  const first = of(ev, 'pop')[0];
  assert.ok(first && first.critterType === 'firefly', 'first pop holds a firefly');
  const up = w.holes.find(h => h.critter).critter.upFor;
  assert.ok(up > 2.4 && up < 3.2, 'upFor ' + up);
  assert.strictEqual(C.DIFFICULTY.easy.maxUp[0], 2); near(C.DIFFICULTY.easy.fireflyP, 0.75, 0.001);
  assert.strictEqual(C.DIFFICULTY.easy.missCosts, false);
});

// ---------- level flow ----------
test('level: 15 cupcakes → levelClear (+50), field clears for 1.2 s with no pops, levelUp swaps in the next layout', () => {
  const w = mk('normal', 2); w.leaves = 1e6;
  const bot = new HCM.Bot(w, { skill: 1, seed: 3 });
  let ev = [];
  for (let i = 0; i < 120 * 60 && !of(ev, 'levelClear').length; i++) { bot.step(1 / 60); w.update(1 / 60); ev = w.drainEvents(); }
  const lc = of(ev, 'levelClear')[0];
  assert.ok(lc, 'cleared'); assert.strictEqual(lc.level, 0); assert.strictEqual(lc.bonus, 50);
  assert.ok(w.levelBoops >= 15); assert.ok(w.clearing);
  const before = w.score;
  assert.strictEqual(w.tapHole(0), 'busy');
  const after = [];
  const r = runUntil(w, e => { after.push(...e); return e.some(x => x.type === 'levelUp'); }, 3);
  near(r.t, C.CLEAR_T, 2 * H);
  assert.strictEqual(of(after, 'pop').length, 0, 'no pops while clearing');
  assert.strictEqual(of(after, 'miss').length, 0, 'clearing sinks are not misses');
  const lu = of(after, 'levelUp')[0];
  assert.deepStrictEqual(Object.assign({}, lu), { type: 'levelUp', level: 1, zone: 1, loop: 0, name: 'Crystal Canyon' });
  assert.strictEqual(w.holes.length, 8); assert.strictEqual(w.holes[0].x, 225);
  assert.ok(w.holes.every(h => !h.critter)); assert.strictEqual(w.levelBoops, 0); assert.strictEqual(w.score, before);
  assert.strictEqual(w.stats.levelTimes.length, 1);
  const more = secs(w, 3);
  assert.strictEqual(w.pip.state, 'home', 'Hum back at the pod'); assert.ok(of(more, 'pop').length >= 1, 'play resumes');
  // a gold counts 1 toward the goal
  const q = quiet('easy'); q.levelBoops = 14; popUp(q, 0, 'gold'); q.tapHole(0);
  assert.strictEqual(q.levelBoops, 15); assert.strictEqual(of(q.drainEvents(), 'levelClear').length, 1);
});

test('level: loops after the jelly nebula (level 4 = meadow loop 1) and every moon / loop is faster', () => {
  const w = mk('normal', 1);
  const ups = [];
  for (const L of [0, 1, 2, 3, 4, 8]) { w.gotoLevel(L); ups.push(C.DIFFICULTY.normal.up / w.speed()); }
  for (let i = 1; i < 4; i++) assert.ok(ups[i] < ups[i - 1], 'each moon faster ' + ups);
  assert.ok(ups[4] < ups[0] && ups[5] < ups[4], 'loops faster');
  w.gotoLevel(4);
  assert.strictEqual(w.zone, 0); assert.strictEqual(w.loop, 1); assert.strictEqual(w.holes.length, 6);
  const ev = w.drainEvents();
  assert.strictEqual(of(ev, 'levelUp').length, 1); assert.strictEqual(of(ev, 'levelUp')[0].name, 'Moon Meadow');
});

test('game over: hearts hit 0 → phase over, gameOver once, no more scoring', () => {
  const w = quiet('normal');
  const all = [], n0 = w.leaves;
  for (let k = 0; k < n0; k++) {
    settle(w); secs(w, 0.4);
    popUp(w, k, 'sleepy'); assert.strictEqual(w.tapHole(k), 'wrong'); all.push(...w.drainEvents());
  }
  assert.strictEqual(w.phase, 'over'); assert.strictEqual(w.leaves, 0);
  popUp(w, 4);
  const score = w.score;
  assert.strictEqual(w.tapHole(4), 'none');
  all.push(...secs(w, 10));
  assert.strictEqual(of(all, 'gameOver').length, 1); assert.strictEqual(of(all, 'gameOver')[0].score, score);
  assert.strictEqual(w.score, score); assert.strictEqual(of(all, 'pop').length, 0);
  assert.strictEqual(of(all, 'leafLost').length, n0);
});

// ---------- hit zone ----------
test('hit zone: circle (bx, by−45s) r 88s, nearest wins; tapAt routes to tapHole', () => {
  const w = quiet('normal');
  for (let L = 0; L < 4; L++) {
    w.gotoLevel(L); hold(w);
    w.holes.forEach((h, i) => {
      const cy = h.y - 45 * h.s;
      assert.strictEqual(w.holeAt(h.x, cy), i);
      assert.strictEqual(w.holeAt(h.x + 87 * h.s, cy), i);
      assert.strictEqual(w.holeAt(h.x - 87 * h.s, cy), i);
      assert.ok(w.holeAt(h.x - 89 * h.s, cy) !== i && w.holeAt(h.x + 89 * h.s, cy) !== i, 'outside the circle');
    });
  }
  w.holes = [{ x: 100, y: 300, s: 1, critter: null }, { x: 200, y: 300, s: 1, critter: null }];
  assert.strictEqual(w.holeAt(140, 255), 0); assert.strictEqual(w.holeAt(160, 255), 1);
  assert.strictEqual(w.holeAt(500, 100), -1);
  w.gotoLevel(0); hold(w);
  popUp(w, 4);
  assert.strictEqual(w.tapAt(480 + 30, 460 - 45 - 50), 'match');
});

// ---------- growth: Hum slowly grows bigger (DESIGN §4b) ----------
/** boop one cupcake of `type` at hole i (with nothing else up), let things settle */
function boopOne(w, i, type) { popUp(w, i, type); const r = w.tapHole(i); const ev = w.drainEvents(); secs(w, 0.9); return { r, ev }; }

test('growth: +1 size every growEvery cupcakes (Easy 6, Normal/Hard 9) (gold counts GOLD_GROW, with carry), grow events, mult = size, full at 5', () => {
  assert.strictEqual(C.GOLD_GROW, 3);
  deq(C.SIZES, [1, 1.1, 1.2, 1.3, 1.4]);
  assert.strictEqual(mk('easy').growEvery, C.DIFFICULTY.easy.growEvery); assert.strictEqual(mk('normal').growEvery, C.GROW_EVERY);
  assert.strictEqual(mk('hard').getState().growEvery, C.GROW_EVERY);
  const w = quiet('easy'); w.leaves = 1e6; w.maxLeaves = 1e6;
  w.growEvery = 5;                                   // (the arithmetic below is written for 5)
  const sizes = [], grows = [], gEv = [];
  // far-apart holes only so no Big Buzz interferes: hole 0 (280,330) and 5 (730,460) are 480 px apart
  const seq = ['firefly', 'firefly', 'firefly', 'firefly', 'firefly',   // → size 2 (grow 0)
    'gold', 'firefly', 'firefly',                                       // 3 + 1 + 1 → size 3 (grow 0)
    'firefly', 'gold', 'gold',                                          // 1 + 3 = 4, + 3 = 7 → size 4, grow 2
    'firefly', 'firefly', 'firefly',                                    // 5 → size 5 (full)
    'gold'];
  seq.forEach((t, k) => {
    const s0 = w.pip.size;
    const { ev } = boopOne(w, k % 2 ? 5 : 0, t);
    const b = of(ev, 'boop')[0];
    assert.strictEqual(b.mult, s0, 'mult = size at the tap'); assert.strictEqual(b.points, 10 * s0 * (t === 'gold' ? 5 : 1));
    gEv.push(...of(ev, 'grow').map(e => e.size));
    sizes.push(w.pip.size); grows.push(w.pip.grow);
  });
  deq(sizes, [1, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5]);
  deq(grows, [1, 2, 3, 4, 0, 3, 4, 0, 1, 4, 2, 3, 4, 5, 5]);
  deq(gEv, [2, 3, 4, 5]);
  assert.strictEqual(w.mult, 5); assert.strictEqual(w.stats.maxSize, 5);
  const s = w.getState(); assert.strictEqual(s.size, 5); assert.strictEqual(s.grow, 5); assert.strictEqual(s.growEvery, 5); assert.strictEqual(s.mult, 5);
  assert.strictEqual(s.pip.size, 5);
  // the size is kept across moons, reset by a new game
  w.gotoLevel(2); assert.strictEqual(w.pip.size, 5);
  w.reset(4); assert.strictEqual(w.growEvery, C.DIFFICULTY.easy.growEvery); assert.strictEqual(w.pip.size, 1); assert.strictEqual(w.pip.grow, 0); assert.strictEqual(w.mult, 1); assert.strictEqual(w.pip.scale, 1);
});

test('growth: pip.scale eases to SIZES[size−1] in ≈0.4 s with a tiny overshoot when growing (none when shrinking)', () => {
  const w = quiet('easy'); w.leaves = 1e6; w.growEvery = 5;
  for (let k = 0; k < 4; k++) { popUp(w, 0); w.tapHole(0); w.drainEvents(); secs(w, 0.9); }
  popUp(w, 5); w.tapHole(5); assert.strictEqual(w.pip.size, 2);
  let peak = 0, t = 0, settle = -1;
  for (let i = 0; i < 120; i++) { tick(w); t += H; peak = Math.max(peak, w.pip.scale); if (settle < 0 && Math.abs(w.pip.scale - 1.1) < 0.004 && t > 0.1) settle = t; }
  assert.ok(peak > 1.1 + 0.002 && peak < 1.1 + 0.02, 'tiny overshoot ' + peak);
  assert.ok(settle > 0.15 && settle < 0.5, 'settles in ≈0.4 s: ' + settle);
  near(w.pip.scale, 1.1, 1e-3);
  // shrink: napper boop → no undershoot below the new size
  settle; secs(w, 1); popUp(w, 1, 'sleepy'); assert.strictEqual(w.tapHole(1), 'wrong'); assert.strictEqual(w.pip.size, 1);
  let lo = 9; for (let i = 0; i < 120; i++) { tick(w); lo = Math.min(lo, w.pip.scale); }
  assert.ok(lo >= 1 - 1e-3, 'no undershoot ' + lo); near(w.pip.scale, 1, 2e-3);
  // debugSetSize snaps, no events
  w.drainEvents(); assert.strictEqual(w.debugSetSize(4), 4); assert.strictEqual(w.pip.scale, 1.3); assert.strictEqual(w.mult, 4);
  assert.strictEqual(w.drainEvents().length, 0); assert.strictEqual(w.debugSetSize(9), 5); assert.strictEqual(w.debugSetSize(0), 1);
});

test('shrink: booping a napper → −1 heart, combo 0, size −1 (min 1), grow 0, shrink event; misses never shrink', () => {
  const w = quiet('normal'); w.debugSetSize(3); popUp(w, 0); w.tapHole(0); secs(w, 0.9); w.drainEvents();
  assert.ok(w.pip.grow >= 1 && w.combo === 1);
  popUp(w, 5, 'sleepy'); w.drainEvents();
  const l0 = w.leaves;
  assert.strictEqual(w.tapHole(5), 'wrong');
  const ev = w.drainEvents();
  deq(of(ev, 'shrink').map(e => e.size), [2]);
  assert.strictEqual(w.pip.size, 2); assert.strictEqual(w.pip.grow, 0); assert.strictEqual(w.mult, 2); assert.strictEqual(w.combo, 0);
  assert.strictEqual(w.leaves, l0 - 1);
  // at size 1: no shrink event, still a heart
  const q = quiet('normal'); popUp(q, 0, 'sleepy'); q.tapHole(0);
  const e2 = q.drainEvents(); assert.strictEqual(of(e2, 'shrink').length, 0); assert.strictEqual(q.pip.size, 1); assert.strictEqual(of(e2, 'leafLost').length, 1);
  // a miss on Normal costs a heart but keeps the size
  const m = quiet('normal'); m.debugSetSize(4); m.debugSpawn(0, 'firefly');
  const ev3 = runUntil(m, e => e.some(x => x.type === 'miss'), 8).ev;
  assert.strictEqual(of(ev3, 'leafLost').length, 1); assert.strictEqual(m.pip.size, 4); assert.strictEqual(of(ev3, 'shrink').length, 0);
});

test('Big Buzz: from size 3 a boop also catches awake cupcake holders within BUZZ_R (rim to rim), never nappers, never sinking/low ones', () => {
  deq(Array.from(C.BUZZ_R), [0, 0, 165, 205, 245]);
  // moon 3 layout: centre hole 4 (480,375); neighbours by rim distance: 1 (480,280) 95, 3/5 (250|710,375) 230, 0/2 (330|630,280) 178,
  // 7 (480,480) 105, 6/8 (190|770,480) 308
  const dist = (w, a, b) => Math.hypot(w.holes[a].x - w.holes[b].x, w.holes[a].y - w.holes[b].y);
  for (const size of [1, 2, 3, 4, 5]) {
    const w = quiet('normal'); w.gotoLevel(2); hold(w); w.drainEvents(); w.debugSetSize(size); w.leaves = 1e6;
    const types = ['firefly', 'gold', 'firefly', 'firefly', 'firefly', 'sleepy', 'firefly', 'sleepy', 'firefly'];
    types.forEach((t, k) => w.debugSpawn(k, t)); secs(w, 0.3);
    const want = [];
    for (let k = 0; k < 9; k++) if (k !== 4 && types[k] !== 'sleepy' && dist(w, 4, k) <= C.BUZZ_R[size - 1]) want.push(k);
    deq(Array.from(w.buzzTargets(4)), want, 'buzzTargets size ' + size);
    const s0 = w.score, l0 = w.leaves, wrong0 = w.stats.wrong;
    assert.strictEqual(w.tapHole(4), 'match');
    const ev = w.drainEvents(), boops = of(ev, 'boop'), bz = of(ev, 'buzz');
    if (size < 3) { assert.strictEqual(bz.length, 0); assert.strictEqual(boops.length, 1); continue; }
    assert.strictEqual(bz.length, 1);
    deq(Object.assign({}, bz[0]), { type: 'buzz', hole: 4, x: 480, y: 375, r: C.BUZZ_R[size - 1], n: want.length });
    assert.strictEqual(boops[0].hole, 4); assert.strictEqual(boops[0].buzz, false);
    deq(boops.slice(1).map(b => b.hole), want);
    assert.ok(boops.slice(1).every(b => b.buzz === true && b.mult === size));
    // points: each at the tap's size; gold 5×
    const pts = boops.reduce((a, b) => a + b.points, 0);
    assert.strictEqual(pts, boops.reduce((a, b) => a + 10 * size * (b.gold ? 5 : 1), 0));
    assert.strictEqual(w.score - s0, pts);
    // nappers untouched, no hearts lost, the caught ones are booped and sink by themselves soon
    for (const k of [5, 7]) assert.strictEqual(w.holes[k].critter.state, 'up', 'napper ' + k + ' untouched');
    assert.strictEqual(w.leaves, l0); assert.strictEqual(w.stats.wrong, wrong0);
    for (const k of want) assert.strictEqual(w.holes[k].critter.state, 'booped');
    assert.strictEqual(w.pip.target.hole, 4, 'Hum still flies to the tapped one');
    assert.strictEqual(w.stats.buzzes, want.length); assert.strictEqual(w.levelBoops, 1 + want.length);
    secs(w, 0.7); for (const k of want) assert.ok(!w.holes[k].critter || w.holes[k].critter.state === 'sink', 'buzzed ones duck');
  }
  deq(Array.from(quiet('normal').buzzTargets(0)), [], 'size 1: nothing');
  // a critter still low in its rise (h < HIT_MIN_H) or sinking is not caught
  const w = quiet('normal'); w.gotoLevel(2); hold(w); w.debugSetSize(5);
  w.debugSpawn(4); w.debugSpawn(1); secs(w, 0.3); const c3 = w.debugSpawn(3); tick(w);
  w.holes[1].critter.state = 'sink'; w.holes[1].critter.t = 0; w.holes[1].critter.h0 = 1;
  assert.ok(c3.h < C.HIT_MIN_H);
  deq(Array.from(w.buzzTargets(4)), []);
});

test('Big Buzz: can clear the moon (goal counts every catch), +1 heart thresholds crossed by a multi-catch are paid once each', () => {
  const w = quiet('normal'); w.gotoLevel(2); hold(w); w.debugSetSize(5); w.leaves = 3;
  w.levelBoops = w.levelGoal - 3; w.boops = 11;          // (moon 3 asks 21)
  for (const k of [1, 3, 4, 5, 7]) w.debugSpawn(k); secs(w, 0.3); w.drainEvents();
  w.tapHole(4);
  const ev = w.drainEvents();
  assert.strictEqual(of(ev, 'boop').length, 5);
  assert.strictEqual(of(ev, 'levelClear').length, 1); assert.strictEqual(w.levelBoops, w.levelGoal + 2);
  assert.strictEqual(of(ev, 'leafGained').length, 1, 'boops 12 → +1'); assert.strictEqual(w.leaves, 4);
  // event order: boop (target), buzz, boop×n (buzz), then levelClear
  const order = ev.map(e => e.type).filter(t => ['boop', 'buzz', 'levelClear', 'grow'].includes(t));
  assert.strictEqual(order[0], 'boop'); assert.strictEqual(order[1], 'buzz'); assert.strictEqual(order[order.length - 1], 'levelClear');
});

test('twins: from size 3 a cupcake pop sometimes brings a twin cupcake holder within BUZZ_R (never gold, never at size < 3, max up + 1)', () => {
  for (const diff of ['easy', 'normal', 'hard']) for (const size of [1, 2, 3, 4, 5]) {
    let twins = 0, cup = 0;
    for (let L = 0; L < 4; L++) {
      const w = mk(diff, 30 + L + size); w.gotoLevel(L); w.leaves = 1e6; w.debugSetSize(size); w.drainEvents();
      const max = C.DIFFICULTY[diff].maxUp[L];
      let prev = null;
      for (let i = 0; i < Math.round(90 / H); i++) {
        w.update(H);
        for (const e of w.drainEvents()) {
          if (e.type !== 'pop') continue;
          if (e.critterType !== 'sleepy' && !e.twin) cup++;
          if (e.twin) {
            twins++;
            assert.strictEqual(e.critterType, 'firefly');
            assert.ok(prev && prev.critterType !== 'sleepy' && !prev.twin, 'follows a cupcake pop');
            const a = w.holes[prev.hole], b = w.holes[e.hole];
            assert.ok(Math.hypot(a.x - b.x, a.y - b.y) <= C.BUZZ_R[size - 1], 'within the buzz radius');
          }
          prev = e;
        }
        let live = 0; for (const h of w.holes) if (h.critter && h.critter.state !== 'sink') live++;
        assert.ok(live <= max + 1);
      }
    }
    if (size < 3) assert.strictEqual(twins, 0, diff + ' size ' + size);
    else assert.ok(twins > 0.12 * cup, diff + ' size ' + size + ' twins ' + twins + '/' + cup);
  }
});

test('level goal ramps: min(LEVEL_GOAL_MAX, LEVEL_GOAL + LEVEL_GOAL_STEP·level) → 15, 18, 21, 24, 27, 30, 30; getState() reflects it', () => {
  assert.strictEqual(C.LEVEL_GOAL, 15); assert.strictEqual(C.LEVEL_GOAL_STEP, 3); assert.strictEqual(C.LEVEL_GOAL_MAX, 30);
  const w = mk('normal', 1);
  const goals = [0, 1, 2, 3, 4, 5, 6, 9].map(L => { w.gotoLevel(L); assert.strictEqual(w.getState().levelGoal, w.levelGoal); return w.levelGoal; });
  deq(goals, [15, 18, 21, 24, 27, 30, 30, 30]);
  assert.strictEqual(new W({ seed: 2, difficulty: 'easy', level: 2 }).getState().levelGoal, 21, 'start level honoured');
  // in play: a fresh game is 15, and after the first clear the next moon asks 18
  const q = quiet('easy'); assert.strictEqual(q.levelGoal, 15);
  q.levelBoops = 14; popUp(q, 0); q.tapHole(0); assert.strictEqual(of(q.drainEvents(), 'levelClear').length, 1);
  runUntil(q, e => e.some(x => x.type === 'levelUp'), 3);
  assert.strictEqual(q.level, 1); assert.strictEqual(q.getState().levelGoal, 18); assert.strictEqual(q.levelBoops, 0);
  q.levelBoops = 16; hold(q); popUp(q, 0); q.tapHole(0); assert.strictEqual(of(q.drainEvents(), 'levelClear').length, 0, '17 < 18');
  secs(q, 1); popUp(q, 4); q.tapHole(4); assert.strictEqual(of(q.drainEvents(), 'levelClear').length, 1, '18 clears');
});

test('Easy shrink keeps the grow meter (shrinkKeepsGrow); Normal/Hard reset it; easy maxStreak 4', () => {
  assert.strictEqual(C.DIFFICULTY.easy.shrinkKeepsGrow, true); assert.strictEqual(C.DIFFICULTY.easy.maxStreak, 4);
  assert.ok(!C.DIFFICULTY.normal.shrinkKeepsGrow && !C.DIFFICULTY.hard.shrinkKeepsGrow);
  for (const [diff, keep] of [['easy', true], ['normal', false], ['hard', false]]) {
    const w = quiet(diff); w.debugSetSize(3); w.pip.grow = 4;
    popUp(w, 0, 'sleepy'); w.drainEvents();
    assert.strictEqual(w.tapHole(0), 'wrong');
    const ev = w.drainEvents();
    deq(of(ev, 'shrink').map(e => e.size), [2], diff);
    assert.strictEqual(w.pip.size, 2); assert.strictEqual(w.mult, 2); assert.strictEqual(of(ev, 'leafLost').length, 1);
    assert.strictEqual(w.pip.grow, keep ? 4 : 0, diff + ' grow');
    assert.strictEqual(w.getState().grow, keep ? 4 : 0);
  }
  // at size 1 on Easy: no size to lose, the meter is kept too
  const e1 = quiet('easy'); e1.pip.grow = 3; popUp(e1, 0, 'sleepy'); e1.tapHole(0);
  assert.strictEqual(e1.pip.size, 1); assert.strictEqual(e1.pip.grow, 3); assert.strictEqual(of(e1.drainEvents(), 'shrink').length, 0);
});

test('heavier: flight time and cupcake up time × (1 + SIZE_SLOW·(size−1)); nappers keep their up time', () => {
  near(C.SIZE_SLOW, 0.07, 1e-12);
  for (const size of [1, 2, 3, 4, 5]) near(W.slowOf(size), 1 + 0.07 * (size - 1), 1e-12);
  const T = size => { const w = quiet('easy'); w.debugSetSize(size); popUp(w, 4); w.tapHole(4); return w._fl.T; };
  near(T(5) / T(1), 1.28, 0.01, 'flight × 1.28 at size 5');   // (the start point differs by the hover bob only)
  for (const type of ['firefly', 'gold', 'sleepy']) {
    const up = size => { const w = quiet('normal', 5); w.debugSetSize(size); return w.debugSpawn(2, type).upFor; };
    near(up(4) / up(1), type === 'sleepy' ? 1 : 1.21, 1e-9, type);
  }
  // the longest possible flight still lands before a booped critter would give up
  assert.ok(C.HOP_MAX * W.slowOf(5) + C.BOOP_HOLD_PAD <= C.BOOP_HOLD_MAX + 0.1);
});


// ---------- weather ----------
const WX_SPRITES = { 0: ['stardust', 'star_tw', 'shooting'], 1: ['pebble', 'crystal_bit', 'sparkle'], 2: ['snowflake', 'ice_glint'], 3: ['bubble', 'spore', 'glow'] };
function wxRun(z, s, opts, fn) {
  const wx = new HCM.Weather({ seed: (opts && opts.seed) || 4 });
  wx.setLevel(z, Object.assign({ instant: true }, opts || {}));
  for (let i = 0; i < s * 60; i++) { wx.update(1 / 60); if (fn) fn(wx, i); }
  return wx;
}

test('weather: Weather.SPRITES per biome match DESIGN §5; every sprite is one of the 12 particle files', () => {
  for (let z = 0; z < 4; z++) deq(Array.from(HCM.Weather.SPRITES[z]), WX_SPRITES[z]);
  deq([...HCM.Weather.ALL_SPRITES].sort(), ['bubble', 'crumb', 'crystal_bit', 'glow', 'ice_glint', 'pebble', 'shooting', 'snowflake', 'sparkle', 'spore', 'star_tw', 'stardust']);
  assert.ok(!('gravity' in new HCM.Weather({ seed: 1 })), 'no gravity option any more');
});

test('weather: 10 simulated minutes per biome: ≤ 60 particles, ≤ 12 rings, finite, on stage, only that biome’s sprites (+ bursts)', () => {
  const extra = ['sparkle', 'star_tw', 'crumb'];
  for (let z = 0; z < 4; z++) {
    const seen = new Set(); let maxN = 0;
    wxRun(z, 600, { seed: z * 10 + 1 }, (wx, i) => {
      if (i % 120 === 0) wx.burst(['sparkle', 'gold', 'ripple', 'crumbs'][(i / 120) % 4], 480, 300);
      maxN = Math.max(maxN, wx.particles.length);
      assert.ok(wx.ripples.length <= 12);
      if (i % 30 === 0) for (const p of wx.particles) {
        seen.add(p.sprite);
        assert.ok(isFinite(p.x) && isFinite(p.y) && isFinite(p.rot) && p.size > 0 && p.alpha >= 0 && p.alpha <= 1, p.kind);
        assert.ok(p.layer === 'back' || p.layer === 'front');
        assert.ok(p.x > -150 && p.x < 1110 && p.y > -150 && p.y < 700, p.kind + ' far off-stage ' + p.x + ',' + p.y);
      }
    });
    assert.ok(maxN <= 60, 'cap ' + maxN);
    for (const s of seen) assert.ok(WX_SPRITES[z].includes(s) || extra.includes(s), z + ' unexpected ' + s);
    for (const s of WX_SPRITES[z]) assert.ok(seen.has(s), 'biome ' + z + ' shows ' + s);
    for (const s of seen) assert.ok(HCM.Weather.ALL_SPRITES.includes(s), 'listed ' + s);
  }
  // burst spam stays bounded and dies away
  const wx = new HCM.Weather({ seed: 3 });
  for (let i = 0; i < 20; i++) { wx.burst('gold', 100, 100); wx.burst('crumbs', 300, 300); wx.burst('ripple', 480, 150); }
  assert.ok(wx.particles.length <= 60 && wx.ripples.length <= 12);
  for (let i = 0; i < 90; i++) wx.update(1 / 60);
  assert.ok(wx.particles.every(p => !p.burst), 'bursts die');
  for (let i = 0; i < 60; i++) wx.update(1 / 60);
  assert.strictEqual(wx.ripples.length, 0, 'rings die, no ambient rings');
});

test('weather: deterministic — same seed + same calls → identical particles', () => {
  const snap = () => { const wx = new HCM.Weather({ seed: 9 }); for (let i = 0; i < 1200; i++) { wx.update([1 / 60, 1 / 30, 1 / 144][i % 3]); if (i === 300) wx.setLevel(2); if (i === 700) wx.setLevel(3); if (i % 200 === 0) wx.burst('crumbs', 300, 300); } return JSON.stringify(wx.particles) + JSON.stringify(wx.ripples); };
  assert.strictEqual(snap(), snap());
});

test('weather: crumbs are 6–8 ballistic arcs (ÿ ≈ 600 px/s² minus light drag) with spin, gone by ≈0.8 s', () => {
  for (let s = 1; s <= 10; s++) {
    const wx = new HCM.Weather({ seed: s }); wx.setLevel(2, { instant: true });
    const n0 = wx.particles.length; wx.burst('crumbs', 400, 300);
    const cr = wx.particles.filter(p => p.sprite === 'crumb'); assert.ok(cr.length >= 6 && cr.length <= 8, 'count ' + cr.length);
    assert.ok(cr.every(p => p.vy < 0), 'thrown upward');
    const p = cr[0], hist = [];
    for (let i = 0; i < 30; i++) { wx.update(1 / 60); hist.push({ y: p.y, vy: p.vy, rot: p.rot }); }
    // vertical acceleration between g·e^(−drag) bounds: ÿ ≈ g − drag·vy
    for (let k = 1; k < hist.length; k++) { const ay = (hist[k].vy - hist[k - 1].vy) * 60; assert.ok(ay > 400 && ay < 800, 'ÿ ' + ay); }
    assert.ok(Math.abs(hist[29].rot - hist[0].rot) > 2, 'spins');
    const apexK = hist.findIndex(h => h.vy > 0); assert.ok(apexK > 3, 'rises, then falls');
    for (let i = 0; i < 30; i++) wx.update(1 / 60);
    assert.strictEqual(wx.particles.filter(q => q.sprite === 'crumb').length, 0, 'gone');
    assert.ok(wx.particles.length >= n0 - 2);
  }
});

test('weather: meadow — stardust drifts (Brownian, bounded speed) and twinkles; a shooting star crosses the sky band straight, rotated to its velocity', () => {
  let shots = 0, cur = null, maxN = 0, amin = 1, amax = 0, vmax = 0;
  wxRun(0, 120, { seed: 2 }, wx => {
    const ss = wx.particles.filter(p => p.kind === 'shooting'); maxN = Math.max(maxN, ss.length);
    const p = ss[0];
    if (p && p !== cur) { shots++; cur = p; }
    if (p) {
      assert.ok(p.y < 260, 'sky band ' + p.y);
      near(p.rot, Math.atan2(p.vy, p.vx), 1e-9, 'rotated to the velocity');
    }
    for (const d of wx.particles) if (d.kind === 'dust') { amin = Math.min(amin, d.alpha); amax = Math.max(amax, d.alpha); vmax = Math.max(vmax, Math.hypot(d.vx, d.vy)); }
  });
  assert.ok(shots >= 12 && shots <= 45 && maxN === 1, 'shooting stars ' + shots + ' max at once ' + maxN);
  assert.ok(amin < 0.3 && amax > 0.8 && vmax < 40, 'stardust twinkle ' + amin + '..' + amax + ' v ' + vmax);
  // a straight line: constant velocity
  const wx = wxRun(0, 0.1, { seed: 5 }); let p = null;
  for (let i = 0; i < 600 && !p; i++) { wx.update(1 / 60); p = wx.particles.find(q => q.kind === 'shooting'); }
  const v0 = [p.vx, p.vy]; for (let i = 0; i < 20; i++) wx.update(1 / 60);
  deq([p.vx, p.vy], v0);
});

test('weather: crystal — pebbles tumble (constant spin) and fall very slowly to a tiny terminal speed; glints flash on the crystals', () => {
  let vys = [], spinOk = true; const prev = new Map(); let glintMax = 0, glintMin = 1;
  wxRun(1, 40, { seed: 3 }, (wx, i) => {
    for (const p of wx.particles) {
      if (p.kind === 'pebble' || p.kind === 'bit') {
        const q = prev.get(p); if (q && i > 600) { vys.push(p.vy); if (Math.abs((p.rot - q) * 60 - p.spin) > 1e-6) spinOk = false; }
        prev.set(p, p.rot);
      }
      if (p.kind === 'glint') { glintMax = Math.max(glintMax, p.alpha); glintMin = Math.min(glintMin, p.alpha); assert.ok(p.x < 130 || p.x > 830 || (p.y >= 150 && p.y <= 290), 'on a crystal'); }
    }
  });
  const m = vys.reduce((a, b) => a + b, 0) / vys.length;
  assert.ok(m > 3 && m < 10, 'slow fall ' + m); assert.ok(spinOk, 'constant spin');
  assert.ok(glintMax > 0.8 && glintMin < 0.1, 'glints flash');
});

test('weather: comet — snowflakes fall with pendulum flutter (lift at the swing ends) in 3 depth layers (near = bigger, faster, front)', () => {
  let lifts = 0, mids = 0; const byDepth = [[], [], []];
  wxRun(2, 10, {}, wx => wx.particles.filter(p => p.kind === 'flake' && !p.dying).forEach(p => {
    const th = p.A * Math.sin(p.w * p.t + p.ph), dy = p.y - p.cy;
    if (Math.abs(th) > 0.9 * p.A) { assert.ok(dy < -p.R * 0.05, 'lift at end'); lifts++; } else if (Math.abs(th) < 0.1) { assert.ok(dy > -1); mids++; }
    byDepth[p.depth].push(p);
  }));
  assert.ok(lifts > 50 && mids > 50);
  const avg = (a, k) => a.reduce((s, p) => s + p[k], 0) / a.length;
  assert.ok(avg(byDepth[0], 'size') < avg(byDepth[1], 'size') && avg(byDepth[1], 'size') < avg(byDepth[2], 'size'));
  assert.ok(avg(byDepth[0], 'fall') < avg(byDepth[1], 'fall') && avg(byDepth[1], 'fall') < avg(byDepth[2], 'fall'));
  assert.ok(byDepth[2].every(p => p.layer === 'front') && byDepth[0].every(p => p.layer === 'back'));
  let imin = 1, imax = 0; wxRun(2, 10, {}, wx => wx.particles.forEach(p => { if (p.kind === 'ice') { imin = Math.min(imin, p.alpha); imax = Math.max(imax, p.alpha); } }));
  assert.ok(imin < 0.25 && imax > 0.9, 'ice glints twinkle');
});

test('weather: jelly — bubbles rise, wobble and pop near the top; spores float up on sine paths; glow dots blink', () => {
  let pops = 0, up = 0, down = 0, wob = 0; const prev = new Map(); let sporeUp = 0, sporeDown = 0, gmin = 1, gmax = 0;
  wxRun(3, 30, {}, wx => {
    for (const p of wx.particles) {
      const q = prev.get(p);
      if (p.kind === 'bubble') {
        if (q && p.popT < 0 && q.popT < 0) { if (p.y < q.y) up++; else if (p.y > q.y + 1e-9) down++; wob = Math.max(wob, Math.abs(p.x - p.x0)); }
        if (q && q.popT < 0 && p.popT >= 0) { pops++; assert.ok(p.y < 240, 'pops near the top'); }
        prev.set(p, { y: p.y, popT: p.popT });
      } else if (p.kind === 'spore') {
        if (q && Math.abs(p.y - q.y) < 50) { if (p.y < q.y) sporeUp++; else sporeDown++; }
        prev.set(p, { y: p.y });
      } else if (p.kind === 'glow') { gmin = Math.min(gmin, p.alpha); gmax = Math.max(gmax, p.alpha); }
    }
  });
  assert.ok(pops >= 10 && up > 1000 && down === 0 && wob > 6, 'bubbles pops ' + pops + ' up ' + up + ' down ' + down + ' wobble ' + wob);
  assert.ok(sporeUp > 1000 && sporeDown === 0, 'spores rise');
  assert.ok(gmin < 0.3 && gmax > 0.9, 'blink');
});

test('weather: landing ring eases out (r grows and decelerates, alpha falls); setLevel crossfades the biomes', () => {
  const wx = new HCM.Weather({ seed: 1 }); wx.burst('ripple', 480, 150);
  const q = wx.ripples[0]; let lastR = q.r, lastDr = Infinity, lastA = q.alpha;
  for (let i = 0; i < 55; i++) { wx.update(1 / 60); const dr = q.r - lastR; assert.ok(dr >= 0 && dr <= lastDr + 1e-9); assert.ok(q.alpha <= lastA + 1e-9); lastDr = dr; lastR = q.r; lastA = q.alpha; }
  assert.ok(q.r > 20);
  const w2 = new HCM.Weather({ seed: 2 });
  w2.setLevel(3, { instant: true });
  for (let i = 0; i < 60; i++) w2.update(1 / 60);
  w2.setLevel(2);
  for (let i = 0; i < 20; i++) w2.update(1 / 60);
  const sp = new Set(w2.particles.map(p => p.sprite));
  assert.ok(sp.has('bubble') && sp.has('snowflake'), [...sp].join());
  assert.ok(w2.particles.filter(p => p.sprite === 'spore').every(p => p.alpha < 0.9), 'fading');
  assert.ok(w2.particles.length <= 60);
  for (let i = 0; i < 90; i++) w2.update(1 / 60);
  assert.ok(w2.particles.every(p => HCM.Weather.SPRITES[2].includes(p.sprite) || p.burst), 'old gone');
});


// ---------- bot ----------
test('bot: survives on Easy (skill 0.3, 5 min, 5 seeds) and skill 1 survives ≥ 5 min on Normal (3 seeds)', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const r = playBot('easy', seed, 0.3, 300);
    assert.ok(r.w.phase === 'play', 'easy seed ' + seed + ' died at ' + r.t.toFixed(0) + ' s');
  }
  for (const seed of [1, 2, 3]) {
    const r = playBot('normal', seed, 1, 300);
    assert.ok(r.w.phase === 'play' && r.t >= 299.9, 'seed ' + seed + ' died at ' + r.t.toFixed(0) + ' s');
    assert.ok(r.w.level >= 6, 'level ' + r.w.level);
  }
});

test('bot: a kid (skill 0.3) clears moon 1 on Easy most of the time', () => {
  let ok = 0;
  for (let seed = 1; seed <= 10; seed++) if (playBot('easy', seed, 0.3, 240).w.level >= 1) ok++;
  assert.ok(ok >= 8, ok + '/10');
});

test('bot: low skill reacts slower and taps more sleepers than high skill; prefers gold', () => {
  const lo = playBot('easy', 4, 0.1, 200, { immortal: true }).w.stats, hi = playBot('easy', 4, 1, 200, { immortal: true }).w.stats;
  assert.ok(lo.wrong > hi.wrong, lo.wrong + ' vs ' + hi.wrong);
  assert.ok(lo.boops < hi.boops);
  // two ready at once: the gold is tapped first
  const w = quiet('easy'); w.debugSpawn(0, 'firefly'); secs(w, 0.05); w.debugSpawn(5, 'gold');
  const bot = new HCM.Bot(w, { skill: 1, seed: 1 });
  bot.seen = {}; secs(w, 0.3);
  let first = -1;
  for (let i = 0; i < 120 && first < 0; i++) { bot.step(H); tick(w); for (const e of w.drainEvents()) if (e.type === 'boop' && first < 0) first = e.hole; }
  assert.strictEqual(first, 5);
});

test('bot: at size ≥ 3 it picks the cupcake whose Big Buzz catches the most neighbours (gold still first)', () => {
  const run = (size, withGold) => {
    const w = quiet('easy'); w.gotoLevel(2); hold(w); w.debugSetSize(size); w.drainEvents();
    const bot = new HCM.Bot(w, { skill: 1, seed: 2 });
    bot.nextTapT = 1.2;                                   // its finger is busy until every critter below has been noticed
    w.debugSpawn(0); for (let i = 0; i < 24; i++) { bot.step(H); tick(w); }                 // 0 is noticed 0.2 s earlier…
    w.debugSpawn(4); w.debugSpawn(7); if (withGold) w.debugSpawn(2, 'gold');                 // …4 ↔ 7 are 105 px apart, 0 is alone
    let first = -1, n = 0;
    for (let i = 0; i < 240 && first < 0; i++) { bot.step(H); tick(w); for (const e of w.drainEvents()) if (e.type === 'boop' && !e.buzz && first < 0) { first = e.hole; n = w.stats.buzzes; } }
    return { first, n };
  };
  assert.strictEqual(run(1).first, 0, 'size 1: the one noticed first');
  const r3 = run(3); assert.ok(r3.first === 4 || r3.first === 7, 'size 3: a Big Buzz pair, got ' + r3.first); assert.strictEqual(r3.n, 1);
  assert.strictEqual(run(3, true).first, 2, 'gold first');
});

// ---------- performance ----------
test('10 simulated minutes (world + bot) run in ≈ 2 s', () => {
  const t0 = Date.now();
  const w = mk('normal', 8); w.leaves = w.maxLeaves = 1e6;
  const bot = new HCM.Bot(w, { skill: 0.9, seed: 2 });
  for (let i = 0; i < 600 * 60; i++) { bot.step(1 / 60); w.update(1 / 60); w.drainEvents(); }
  const ms = Date.now() - t0;
  assert.ok(ms < 2500, ms + ' ms');
  assert.ok(w.level >= 10, 'level ' + w.level);
});

// ---------- run ----------
let fail = 0;
for (const t of tests) {
  try { t.fn(); console.log('PASS ' + t.name); }
  catch (e) {
    fail++;
    const at = e && e.stack ? (e.stack.split('\n').find(l => l.includes('run.js:')) || '').trim() : '';
    console.log('FAIL ' + t.name + '\n     ' + String(e && e.message || e).split('\n').slice(0, 24).join('\n     ') + '\n     ' + at);
  }
}

if (process.argv.includes('--stats')) {
  const N = 20, CAP = 900;
  console.log(`\nbot sweep (${N} seeds, ${CAP} s cap; level = moons cleared; times in s):`);
  for (const diff of ['easy', 'normal', 'hard']) for (const skill of [0.3, 0.5, 0.8, 1]) {
    const lv = [], surv = [], per = [[], [], [], []]; let l0 = 0;
    for (let s = 1; s <= N; s++) {
      const r = playBot(diff, s, skill, CAP);
      lv.push(r.w.level); surv.push(r.t); if (r.w.level >= 1) l0++;
      r.w.stats.levelTimes.forEach((x, i) => per[Math.min(i, 3)].push(x));
    }
    const med = a => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };
    const avg = a => a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(0) : '-';
    console.log(`  ${diff.padEnd(6)} skill ${String(skill).padEnd(3)}: ch.1 cleared ${String(l0).padStart(2)}/${N}  median survival ${med(surv).toFixed(0).padStart(3)} s` +
      `  median moons ${String(med(lv)).padStart(2)}  avg moon time 1/2/3/4+ ${per.map(avg).join('/')}`);
  }
}
console.log(`\n${tests.length - fail}/${tests.length} passed`);
process.exit(fail ? 1 : 0);
