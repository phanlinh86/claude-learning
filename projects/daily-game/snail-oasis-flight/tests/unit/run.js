#!/usr/bin/env node
// Nutmeg's Oasis Orbit — headless unit tests for rng / world / weather / bot (node, no deps).
// Run from projects/daily-game/snail-oasis-flight:   node tests/unit/run.js   (add --stats for a bot sweep)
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
  return sandbox.NOO;
}
const NOO = load();
const W = NOO.World, C = NOO.CONFIG, H = C.step, G = NOO.GEOM;
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, (m || '') + ' got ' + a + ' want ' + b + ' ±' + tol);
const of = (ev, t) => ev.filter(e => e.type === t);

// ---------- helpers ----------
function mk(diff, seed, config, extra) { return new W(Object.assign({ seed: seed || 1, difficulty: diff || 'normal', config }, extra || {})); }
/** playing world with no generation and the intro leaves removed */
function quiet(diff, config) {
  const w = mk(diff, 1, config, { noSpawn: true });
  w.flap(); w.leaves.length = 0; w.drainEvents();
  return w;
}
function steps(w, n, each) { const ev = []; for (let i = 0; i < n; i++) { if (each) each(w, i); w.update(H); ev.push(...w.drainEvents()); } return ev; }
function secs(w, s, each) { return steps(w, Math.round(s / H), each); }
/** keep Nutmeg parked at y (no motion) */
const park = y => w => { w.pup.y = y; w.pup.vy = 0; };
function playBot(diff, seed, skill, maxS, keep) {
  const w = mk(diff, seed);
  const bot = new NOO.Bot(w, { skill, seed: seed * 7 + 1 });
  const dt = 1 / 60; let t = 0; const ev = [];
  while (w.phase !== 'over' && t < maxS) { bot.step(dt); w.update(dt); t += dt; const e = w.drainEvents(); if (keep) ev.push(...e); }
  return { w, t, bot, ev };
}

// ---------- RNG ----------
test('rng: same seed → same sequence; ranges hold', () => {
  const a = new NOO.RNG(42), b = new NOO.RNG(42), c = new NOO.RNG(43);
  const sa = [], sb = [], sc = [];
  for (let i = 0; i < 50; i++) { sa.push(a.next()); sb.push(b.next()); sc.push(c.next()); }
  assert.deepStrictEqual(sa, sb); assert.notDeepStrictEqual(sa, sc);
  const r = new NOO.RNG('2026-11-12');
  for (let i = 0; i < 3000; i++) {
    const v = r.next(); assert.ok(v >= 0 && v < 1);
    const k = r.int(2, 5); assert.ok(k >= 2 && k <= 5 && k === Math.floor(k));
    const f = r.range(-3, 3); assert.ok(f >= -3 && f < 3);
  }
  assert.ok([1, 2, 3].includes(r.pick([1, 2, 3])));
  assert.strictEqual(typeof r.chance(0.5), 'boolean');
});

// ---------- contract ----------
test('contract: CONFIG / DIFFICULTY / state fields', () => {
  assert.strictEqual(C.step, 1 / 120);
  for (const [k, v] of [['counterY', 470], ['railY', 40], ['ceilingY', 24], ['pupX', 260], ['spawnX', 1240], ['despawnX', -200], ['pupR', 28], ['leafR', 22]]) assert.strictEqual(C[k], v, k);
  for (const d of ['easy', 'normal', 'hard']) for (const k in NOO.DIFFICULTY[d]) assert.ok(k in C, d + '.' + k + ' is not a CONFIG key');
  const w = mk('easy', 3);
  const s0 = w.getState(); assert.strictEqual(s0.phase, 'ready');
  const fly = w2 => { if (w2.pup.y > 260 && w2.pup.vy > 0) w2.flap(); };
  w.flap(); secs(w, 2, fly);
  const s = w.getState();
  assert.strictEqual(JSON.stringify(JSON.parse(JSON.stringify(s))), JSON.stringify(s));
  for (const k of ['t', 'scroll', 'scrollSpeed', 'level', 'zone', 'loop', 'levelT', 'levelLen', 'dayT', 'darkness', 'lamp', 'pup', 'batteries',
    'maxBatteries', 'score', 'leafCount', 'passed', 'levelBumps', 'wind', 'combo', 'obstacles', 'leaves', 'stats', 'phase']) assert.ok(k in s, 'missing ' + k);
  for (const k of ['x', 'y', 'vy', 'prevY', 'rot', 'prevRot', 'prop', 'squash', 'hurtT', 'state']) assert.ok(k in s.pup, 'pup.' + k);
  for (const k of ['phase', 'dir', 'k', 'gx', 'gy', 'fan', 'fanPh']) assert.ok(k in s.wind, 'wind.' + k);
  assert.ok(s.wind.phase === 'calm' && s.wind.dir === '' && s.wind.gx === 0 && s.wind.gy === 0, 'wind is a calm stub');
  for (const k of ['pips', 'mult', 'pipsPerStep', 'multMax', 'flash', 'lastDir']) assert.ok(k in s.combo, 'combo.' + k);
  assert.deepStrictEqual([s.combo.pipsPerStep, s.combo.multMax], [4, 5]);
  for (const [k, v] of [['pipsPerStep', 4], ['multMax', 5], ['missDropsStep', true]]) assert.strictEqual(C[k], v, k);
  assert.strictEqual(NOO.DIFFICULTY.easy.missDropsStep, false);
  for (const k of ['gustZone', 'gustAccel', 'windDriftMax', 'leafWind', 'leafWindX', 'leafDrag']) assert.ok(!(k in C), 'gust key removed: ' + k);
  assert.ok('prevX' in s.pup, 'pup.prevX');
  for (const k of ['flaps', 'leaves', 'bumps', 'passed', 'steam', 'cleanLevels', 'bestRun', 'missed', 'maxMult', 'sprouts']) assert.ok(k in s.stats, 'stats.' + k);
  for (const k of ['x', 'y', 'r']) assert.ok(k in s.lamp);
  assert.strictEqual(s.maxBatteries, 4); assert.strictEqual(s.batteries, 4);   // easy: 4 (playtest)
  // obstacle / leaf fields once a few beats exist
  secs(w, 12, fly);
  const kinds = {};
  for (const o of w.obstacles) {
    kinds[o.kind] = 1;
    for (const k of ['id', 'kind', 'x', 'prevX', 'passed']) assert.ok(k in o, o.kind + '.' + k);
    if (o.kind === 'hang') { for (const k of ['sprite', 'len', 'ang', 'prevAng', 'angVel']) assert.ok(k in o, 'hang.' + k); assert.ok(G.hang.sprites.includes(o.sprite)); }
    if (o.kind === 'stack') for (const p of o.pieces) { for (const k of ['sprite', 'w', 'h', 'y']) assert.ok(k in p); }
    if (o.kind === 'vent') for (const k of ['steamH', 'puffT']) assert.ok(k in o);
  }
  for (const l of w.leaves) for (const k of ['id', 'sprite', 'x', 'y', 'prevX', 'prevY', 'rot', 'prevRot', 'phase', 'missed']) assert.ok(k in l, 'leaf.' + k);
  assert.ok(w.leaves.every(l => ['round', 'long', 'twin'].includes(l.sprite)));
  // hitShapes kinds
  for (const s2 of w.hitShapes()) assert.ok(['circle', 'rect', 'seg'].includes(s2.kind));
});

// ---------- determinism / fixed step ----------
test('determinism: same seed + same flap steps → identical state; frame rate does not matter', () => {
  function run(seed, frame) {
    const w = mk('normal', seed, { batteries: 99, maxBatteries: 99 });
    const n = Math.round(90 / frame);
    let t = 0;
    for (let i = 0; i < n; i++) {
      const step = Math.round(t / H);
      if (step % 36 === 0 || (step % 47 === 0 && w.pup.y > 300)) w.flap();
      w.update(frame); t += frame; w.drainEvents();
    }
    return JSON.stringify(w.getState(), (k, v) => (k === 'alpha' ? undefined : typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v));
  }
  const a = run(5, 1 / 60);
  assert.strictEqual(a, run(5, 1 / 60));
  assert.strictEqual(a, run(5, 1 / 120), '120 Hz frames give the same run');
  assert.strictEqual(a, run(5, 1 / 30), '30 Hz frames give the same run');
  assert.notStrictEqual(a, run(6, 1 / 60));
});

test('interpolation: alpha = leftover/step in [0,1); prev* trail current', () => {
  const w = quiet('normal');
  w.update(H * 0.5); near(w.alpha, 0.5, 1e-6);
  w.update(H * 0.75); near(w.alpha, 0.25, 1e-6);
  const y0 = w.pup.y; w.update(H);
  assert.strictEqual(w.pup.prevY, y0);
  assert.ok(w.alpha >= 0 && w.alpha < 1);
});

// ---------- flight ----------
test('flap arc: rise 60–75 px, apex ≈ flapVy/g (≈0.33 s) on every difficulty', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const w = quiet(d), c = w.cfg;
    secs(w, 0.2);
    w.pup.y = 300; w.pup.vy = 0;
    assert.ok(w.flap());
    const y0 = w.pup.y; let top = y0, apexT = 0, t = 0;
    while (w.pup.vy < 0 && t < 2) { w.update(H); t += H; if (w.pup.y < top) { top = w.pup.y; apexT = t; } }
    const rise = y0 - top;
    assert.ok(rise >= 60 && rise <= 75, d + ' rise ' + rise);
    near(rise, c.flapVy * c.flapVy / (2 * c.gravity), 4, d + ' rise vs v²/2g');
    near(apexT, -c.flapVy / c.gravity, 0.02, d + ' apex');
    // terminal fall
    w.pup.y = 60; w.pup.vy = 0; secs(w, 0.75); assert.ok(w.pup.vy <= c.maxFall + 1e-9 && w.pup.vy > c.maxFall - 5, 'terminal ' + w.pup.vy);
  }
});

test('tilt: nose up fast after a tap, down slowly, always within ±0.45 rad', () => {
  const w = quiet('normal'), c = w.cfg;
  let maxAbs = 0;
  w.pup.y = 120; w.pup.vy = 300; secs(w, 0.4);
  const rotFalling = w.pup.rot; assert.ok(rotFalling > 0.1, 'nose down while falling ' + rotFalling);
  w.flap();
  secs(w, 0.12, w2 => { maxAbs = Math.max(maxAbs, Math.abs(w2.pup.rot)); });
  assert.ok(w.pup.rot < -0.2, 'nose up within 0.12 s ' + w.pup.rot);
  // falling: rotation rate is limited (slow nose-down)
  let maxRate = 0, last = w.pup.rot;
  secs(w, 1.2, w2 => { maxRate = Math.max(maxRate, (w2.pup.rot - last) / H); last = w2.pup.rot; maxAbs = Math.max(maxAbs, Math.abs(w2.pup.rot)); });
  assert.ok(maxRate < 3.5, 'nose-down rate ' + maxRate);
  // long random-ish flight, including bumps
  const w2 = mk('hard', 9, { batteries: 99, maxBatteries: 99 });
  for (let i = 0; i < 120 * 60; i++) {
    if (i % 29 === 0 && w2.pup.y > 200) w2.flap();
    w2.update(H); w2.drainEvents();
    maxAbs = Math.max(maxAbs, Math.abs(w2.pup.rot));
  }
  assert.ok(maxAbs <= c.tiltMax + 1e-9, 'max |rot| ' + maxAbs);
});

test('squash spring and propeller: dip then recover; fast spin for 0.3 s; no frame aliasing', () => {
  const w = quiet('normal', { gravity: 0 });
  secs(w, 1);
  w.pup.y = 300; w.flap();
  let mn = 9, mx = 0, lastProp = w.pup.prop, maxDp = 0;
  const rate0 = [];
  secs(w, 1.0, (w2, i) => {
    mn = Math.min(mn, w2.pup.squash); mx = Math.max(mx, w2.pup.squash);
    if (i === 30) rate0.push(w2.pup.propRate);
    if (i % 2 === 0) { maxDp = Math.max(maxDp, w2.pup.prop - lastProp); lastProp = w2.pup.prop; }
  });
  assert.ok(mn > 0.8 && mn < 0.93, 'squash min ' + mn);
  assert.ok(mx < 1.08, 'overshoot ' + mx);
  near(w.pup.squash, 1, 0.01, 'recovered');
  assert.ok(rate0[0] > w.cfg.propIdle + 2, 'fast after flap ' + rate0[0]);
  near(w.pup.propRate, w.cfg.propIdle, 0.3, 'back to idle');
  assert.ok(maxDp * 3 < 1, 'frame index advances < 1 per 60 fps frame: ' + maxDp);
});

test('ready phase: hover bob, slow background scroll, no obstacles, no clock', () => {
  const w = mk('easy', 1), c = w.cfg;
  let lo = 1e9, hi = -1e9;
  secs(w, 5, w2 => { lo = Math.min(lo, w2.pup.y); hi = Math.max(hi, w2.pup.y); });
  assert.strictEqual(w.phase, 'ready');
  assert.ok(lo >= c.readyY - c.readyBobAmp - 1e-6 && hi <= c.readyY + c.readyBobAmp + 1e-6);
  assert.ok(hi - lo > c.readyBobAmp, 'it bobs');
  near(w.scroll, c.readyScroll * 5, 1);
  assert.strictEqual(w.obstacles.length, 0); assert.strictEqual(w.t, 0); assert.strictEqual(w.levelT, 0);
  assert.ok(w.pup.prop > 10, 'propeller spins');
  assert.ok(w.flap()); const ev = w.drainEvents();
  assert.strictEqual(ev.map(e => e.type).join(), 'start,flap');
  assert.strictEqual(w.phase, 'playing');
  w.update(H); w.flap(); assert.strictEqual(of(w.drainEvents(), 'start').length, 0, 'start only once');
});

test('first 3 s: nothing on screen even on a 2.2:1 phone', () => {
  for (const d of ['easy', 'normal', 'hard']) for (const seed of [1, 2, 3, 4]) {
    const w = mk(d, seed, { gravity: 0 });
    w.flap();
    secs(w, 3, w2 => { for (const o of w2.obstacles) assert.ok(o.x - o.halfW > w2.cfg.visibleRight - 1, d + ' obstacle visible at t=' + w2.t + ' x=' + o.x); });
  }
});

// ---------- collisions ----------
function bumpCase(kind, setup, y, checks) {
  const w = quiet('normal', { gravity: 0, hangDrive: 0 });
  const o = setup(w);
  const hold = w2 => { park(y)(w2); if (o) o.x = o.prevX = o.fixX; };
  if (o) o.fixX = o.x;
  let ev = steps(w, 1, hold);
  const hit = kind === 'counter' ? of(ev, 'counter') : of(ev, 'bump');
  assert.strictEqual(hit.length, 1, kind + ': one hit event, got ' + ev.map(e => e.type));
  assert.strictEqual(w.batteries, 2, kind + ': exactly one battery');
  near(w.pup.hurtT, w.cfg.hurtTime - H, H + 1e-9, kind + ' hurtT');
  assert.strictEqual(w.pup.state, 'hurt');
  if (checks) checks(w, hit[0]);
  // stay inside for 2 s: no further cost (blink + still-overlapping extension)
  if (kind !== 'counter') {
    ev = secs(w, 2.0, hold);
    assert.strictEqual(of(ev, 'bump').length, 0, kind + ': no bump while blinking');
    assert.strictEqual(w.batteries, 2);
    // move it away, wait for the blink to end, then a new touch costs again
    o.fixX = 2000; secs(w, 0.2, hold);   // far right (not despawned)
    assert.ok(w.pup.hurtT <= 0, 'blink ended');
    o.fixX = o.x0; if (o.kind === 'hang') { o.ang = 0; o.angVel = 0; }
    ev = steps(w, 1, hold);
    assert.strictEqual(of(ev, 'bump').length, 1); assert.strictEqual(w.batteries, 1);
    assert.strictEqual(of(ev, 'lowBattery').length, 1);
  } else {
    // keeps bouncing on the counter while blinking, but no cost until the blink ends
    ev = secs(w, 1.3);
    assert.strictEqual(w.batteries, 2);
    assert.ok(of(ev, 'counter').every(e => !e.cost));
  }
  return w;
}
test('collisions: hang head / hang handle / stack piece / vent / counter cost exactly one battery, 1.5 s blink', () => {
  const X = C.pupX;
  bumpCase('head', w => { const o = w.spawn('hang', { x: X + 10, len: 20, sprite: 'lantern', still: true }); o.x0 = o.x; return o; }, 40 + 20 + 144 + 60,
    (w, e) => { assert.strictEqual(e.what, 'lantern'); assert.strictEqual(e.part, 'head'); assert.ok(w.pup.vy > 0, 'bounced down from below'); });
  bumpCase('handle', w => { const o = w.spawn('hang', { x: X + 30, len: 20, sprite: 'nest', still: true }); o.x0 = o.x; return o; }, 120,
    (w, e) => { assert.strictEqual(e.what, 'nest'); assert.strictEqual(e.part, 'handle'); });
  bumpCase('stack', w => { const o = w.spawn('stack', { x: X + 40, pieces: [{ sprite: 'stump', dx: 0 }, { sprite: 'shroom', dx: 0 }] }); o.x0 = o.x; return o; }, 330,
    (w, e) => { assert.strictEqual(e.what, 'shroom'); assert.strictEqual(e.kind, 'stack'); });
  bumpCase('stack-top', w => { const o = w.spawn('stack', { x: X, pieces: [{ sprite: 'stump', dx: 0 }] }); o.x0 = o.x; return o; }, 380 + 6 - 20,
    (w, e) => { assert.strictEqual(e.what, 'stump'); assert.ok(w.pup.vy < 0, 'bounced up off the top'); });
  bumpCase('vent', w => { const o = w.spawn('vent', { x: X + 50, steamH: 260 }); o.x0 = o.x; return o; }, 380,
    (w, e) => { assert.strictEqual(e.what, 'vent'); });
  bumpCase('counter', () => null, 445, (w, e) => { assert.ok(e.cost); near(w.pup.vy, w.cfg.counterBounceVy, 30); });
});

test('bump feel: knocked back a little and eased back to PUP_X; hanger swings', () => {
  const w = quiet('normal', { gravity: 0, hangDrive: 0 });
  const o = w.spawn('hang', { x: C.pupX + 40, len: 10, still: true });
  const hd = w.hangHead(o);
  w.pup.y = hd.y + 5; w.pup.vy = 0;
  let minX = 1e9;
  const ev = secs(w, 1.2, w2 => { o.x = C.pupX + 40; minX = Math.min(minX, w2.pup.x); });
  assert.strictEqual(of(ev, 'bump').length, 1);
  assert.ok(C.pupX - minX > 8 && C.pupX - minX < 30, 'knock ' + (C.pupX - minX));
  near(w.pup.x, C.pupX, 1, 'back home');
  assert.ok(Math.abs(o.ang) > 0.02 || Math.abs(o.angVel) > 0.05, 'swung');
  assert.ok(Math.abs(o.ang) <= w.cfg.hangMax + 1e-9);
});

test('pendulum: natural period 2π√(L/g), damped, clamped to small amplitude', () => {
  const w = quiet('normal', { hangDrive: 0, hangDamp: 0 });
  const o = w.spawn('hang', { x: 2000, len: 40, amp: 0.1, still: true }); o.ang = 0.1; o.angVel = 0;
  const L = 40 + w.cfg.hangCom, T = 2 * Math.PI * Math.sqrt(L / w.cfg.hangG);
  let crossings = [], last = o.ang, t = 0;
  steps(w, Math.round(3 * T / H), () => { o.x = 2000; t += H; if (last > 0 && o.ang <= 0) crossings.push(t); last = o.ang; });
  assert.ok(crossings.length >= 2);
  near(crossings[1] - crossings[0], T, T * 0.03, 'period');
  // damping
  const w2 = quiet('normal', { hangDrive: 0 });
  const o2 = w2.spawn('hang', { x: 2000, len: 40, still: true }); o2.ang = 0.2;
  secs(w2, 10, () => { o2.x = 2000; });
  assert.ok(Math.abs(o2.ang) < 0.1, 'decays ' + o2.ang);
  // default drive keeps a gentle sway, never above hangMax
  const w3 = quiet('normal');
  const o3 = w3.spawn('hang', { x: 2000, len: 30 });
  let mx = 0; secs(w3, 20, () => { o3.x = 2000; mx = Math.max(mx, Math.abs(o3.ang)); });
  assert.ok(mx > 0.03 && mx <= w3.cfg.hangMax, 'sway ' + mx);
});

test('steam: lifts Nutmeg (overcomes gravity near the spout, fades with height), never hurts', () => {
  const w = quiet('normal', { hangDrive: 0 }), c = w.cfg;
  const k = w.spawn('vent', { x: C.pupX, steamH: 260 });
  const base = c.counterY - G.vent.h;
  const s0 = w.steamAt(C.pupX, base - 5);
  assert.ok(s0.inside && -s0.acc > c.gravity, 'near spout lift ' + s0.acc);
  const sMid = w.steamAt(C.pupX, base - 130); near(-sMid.acc, c.steamLift * 0.5, 1);
  assert.ok(!w.steamAt(C.pupX, base - 260 - 40).inside, 'nothing above the column');
  assert.ok(!w.steamAt(C.pupX + 120, base - 50).inside, 'nothing beside it');
  w.pup.y = base - 22; w.pup.vy = 0;
  let minY = 1e9;
  const ev = secs(w, 2.5, w2 => { k.x = C.pupX; minY = Math.min(minY, w2.pup.y); });
  assert.ok(base - 22 - minY > 30, 'lifted ' + (base - 22 - minY));
  assert.strictEqual(of(ev, 'steam').length, 1);
  assert.strictEqual(of(ev, 'bump').length, 0);
  assert.strictEqual(w.batteries, 3);
  assert.strictEqual(w.stats.steam, 1);
  assert.ok(w.pup.y < base - c.pupR, 'floats above the vent');
  assert.ok(k.puffs >= 10, 'puffs tick ' + k.puffs);
});

test('ceiling only clamps (no damage)', () => {
  const w = quiet('normal'), c = w.cfg;
  let minTop = 1e9;
  const ev = secs(w, 3, (w2, i) => { if (i % 10 === 0) w2.flap(); minTop = Math.min(minTop, w2.pup.y - c.pupR); });
  assert.ok(minTop >= c.ceilingY - 1e-9, 'top ' + minTop);
  near(w.pup.y - c.pupR, c.ceilingY, 25);
  assert.strictEqual(w.batteries, 3); assert.strictEqual(of(ev, 'bump').length, 0);
});

// ---------- scoring ----------
test('scoring: leaf +1 at ×1, pass +1, clean level +5 (and no bonus after a bump)', () => {
  const w = quiet('normal', { gravity: 0 });
  w.pup.y = 200;
  w.addLeaf(C.pupX + 5, 200, 'long');
  let ev = steps(w, 1, park(200));
  const lf = of(ev, 'leaf'); assert.strictEqual(lf.length, 1);
  assert.strictEqual(lf[0].sprite, 'long'); assert.strictEqual(lf[0].score, 1); assert.strictEqual(lf[0].mult, 1);
  assert.strictEqual(w.score, 1); assert.strictEqual(w.leafCount, 1); assert.strictEqual(w.leaves.length, 0);
  // pass
  w.spawn('stack', { x: C.pupX + 120, pieces: ['log'] });
  ev = secs(w, 2.5, park(200));
  assert.strictEqual(of(ev, 'pass').length, 1); assert.strictEqual(w.score, 2); assert.strictEqual(w.passed, 1);
  // clean level
  w.levelT = w.levelLen - 0.005;
  ev = steps(w, 2, park(200));
  const lu = of(ev, 'levelUp'); assert.strictEqual(lu.length, 1);
  assert.strictEqual(lu[0].clean, true); assert.strictEqual(lu[0].level, 1); assert.strictEqual(lu[0].zone, 1);
  assert.strictEqual(w.score, 7); assert.strictEqual(w.stats.cleanLevels, 1);
  // not clean
  w.pup.y = 445; steps(w, 1); assert.strictEqual(w.levelBumps, 1);
  w.levelT = w.levelLen - 0.005;
  ev = steps(w, 2);
  assert.strictEqual(of(ev, 'levelUp')[0].clean, false); assert.strictEqual(w.score, 7);
});

test('batteries: one back every 15 leaves, never above 3', () => {
  const w = quiet('normal', { gravity: 0, leavesPerBattery: 15 });
  w.batteries = 1;
  const got = [];
  for (let i = 0; i < 45; i++) {
    w.addLeaf(C.pupX, 200);
    for (const e of steps(w, 1, park(200))) if (e.type === 'battery') got.push([w.leafCount, e.n]);
  }
  assert.deepStrictEqual(got, [[15, 2], [30, 3]]);
  assert.strictEqual(w.batteries, 3); assert.strictEqual(w.leafCount, 45);
  assert.strictEqual(w.stats.bestRun, 45);
});

test('down → over: propeller stops, gentle parachute float to the counter, then gameOver', () => {
  const w = quiet('normal', { hangDrive: 0 }), c = w.cfg;
  w.batteries = 1;
  const o = w.spawn('stack', { x: C.pupX + 30, pieces: [{ sprite: 'stone', dx: 0 }] });
  w.pup.y = 400; w.pup.vy = 0;
  let ev = steps(w, 1, () => { o.x = C.pupX + 30; });
  assert.ok(of(ev, 'down').length === 1, 'down event: ' + ev.map(e => e.type));
  assert.strictEqual(w.phase, 'down'); assert.strictEqual(w.pup.state, 'sleep');
  assert.ok(!w.flap(), 'no flapping when powered down');
  w.obstacles.length = 0;
  w.pup.y = 150;
  let maxVy = 0, landT = -1, t = 0;
  ev = [];
  while (w.phase !== 'over' && t < 6) {
    w.update(H); t += H; ev.push(...w.drainEvents()); maxVy = Math.max(maxVy, w.pup.vy);
    if (landT < 0 && w.pup.y + c.pupR >= c.counterY - 0.01) landT = t;
  }
  assert.strictEqual(w.phase, 'over');
  assert.ok(maxVy <= c.downMaxFall + 1e-9, 'gentle ' + maxVy);
  assert.ok(landT > 0.8 && landT < 2.6, 'float time ' + landT);
  near(t - landT, c.downRest, 0.05, 'rest');
  const go = of(ev, 'gameOver'); assert.strictEqual(go.length, 1); assert.strictEqual(go[0].score, w.score);
  assert.ok(w.pup.propRate < 0.5, 'propeller stopped ' + w.pup.propRate);
  assert.ok(!w.flap());
  secs(w, 1); assert.strictEqual(w.phase, 'over');
  // landing on a stack top when floating down onto it
  const w2 = quiet('normal', { hangDrive: 0 });
  w2.batteries = 1; w2.pup.y = 445; w2.pup.vy = 0; steps(w2, 1);  // counter costs the last battery
  assert.strictEqual(w2.phase, 'down');
  w2.spawn('stack', { x: C.pupX, pieces: [{ sprite: 'stump', dx: 0 }] }); w2.pup.y = 200; w2.pup.vy = 0; w2.scrollSpeed = 0;
  secs(w2, 3);
  assert.strictEqual(w2.phase, 'over');
  near(w2.pup.y + c.pupR, c.counterY - 90 + G.pieceInsetTop, 1, 'rests on the pot');
});

// ---------- levels, light ----------
test('levels: change every levelLen s, zone cycles, round 2 is ≈8 % faster', () => {
  const w = quiet('normal', { gravity: 0 });
  w.pup.y = 250;
  const ev = secs(w, 4 * 60 + 2, park(250));
  const lu = of(ev, 'levelUp');
  assert.deepStrictEqual(lu.map(e => e.zone), [1, 2, 3, 0]);
  assert.deepStrictEqual(lu.map(e => e.level), [1, 2, 3, 4]);
  assert.strictEqual(w.loop, 1); assert.strictEqual(w.zone, 0);
  near(w._targetSpeed() / w.cfg.scrollSpeed, 1.08, 1e-9);
  near(w.scrollSpeed, w.cfg.scrollSpeed * 1.08, 2);
  const w2 = quiet('easy'); near(w2._targetSpeed(), 140, 1e-9);
  const w3 = quiet('hard'); near(w3._targetSpeed(), 220, 1e-9);
  w.gotoLevel(6); assert.strictEqual(w.zone, 2); assert.strictEqual(w.levelT, 0);
  assert.strictEqual(of(w.drainEvents(), 'levelUp').length, 1);
});

// ---------- combo meter (the twist) ----------
/** Catch n leaves one at a time (each placed on Nutmeg, parked at y 200). Returns the events. */
function catchLeaves(w, n) {
  const ev = [];
  for (let i = 0; i < n; i++) { w.addLeaf(w.pup.x, 200); ev.push(...steps(w, 1, park(200))); }
  return ev;
}
/** Let one leaf flutter past Nutmeg uncaught (placed far below her, so it can never touch her). */
function missLeaf(w) {
  const l = w.addLeaf(w.pup.x - 10, 420);
  l.bx = w.pup.x - (w.cfg.pupR + w.cfg.leafR + w.cfg.leafForgive) - 30;   // already behind the pickup circle
  return steps(w, 1, park(120));
}

test('combo: 4 leaves in a row → multUp (×2 … ×5), pips reset at each step, then the meter stays full at ×5', () => {
  const w = quiet('normal', { gravity: 0 }), cb = w.combo;
  assert.deepStrictEqual([cb.pips, cb.mult, cb.pipsPerStep, cb.multMax, cb.lastDir], [0, 1, 4, 5, '']);
  let ev = catchLeaves(w, 3);
  assert.deepStrictEqual(of(ev, 'combo').map(e => [e.pips, e.mult]), [[1, 1], [2, 1], [3, 1]]);
  assert.strictEqual(of(ev, 'multUp').length, 0);
  ev = catchLeaves(w, 1);
  assert.deepStrictEqual(of(ev, 'multUp').map(e => e.mult), [2]);
  assert.deepStrictEqual([cb.pips, cb.mult, cb.lastDir], [0, 2, 'up']);
  assert.ok(cb.flash < 0.02, 'flash restarts on a change');
  // order: leaf (scored at the old mult) → multUp → combo
  assert.deepStrictEqual(ev.filter(e => ['leaf', 'multUp', 'combo'].includes(e.type)).map(e => e.type), ['leaf', 'multUp', 'combo']);
  ev = catchLeaves(w, 12);
  assert.deepStrictEqual(of(ev, 'multUp').map(e => e.mult), [3, 4, 5]);
  assert.strictEqual(cb.mult, 5); assert.strictEqual(cb.pips, 0);
  ev = catchLeaves(w, 10);
  assert.strictEqual(of(ev, 'multUp').length, 0, 'capped at ×5');
  assert.strictEqual(cb.mult, 5); assert.strictEqual(cb.pips, 4, 'pips stay full at multMax');
  assert.ok(of(ev, 'combo').slice(-6).every(e => e.pips === 4 && e.mult === 5 && e.full));
  assert.strictEqual(w.stats.maxMult, 5); assert.strictEqual(w.stats.sprouts, 4);
  secs(w, 0.5, park(200)); near(cb.flash, 0.5, 0.02, 'flash counts seconds since the last change');
});

test('combo: score = mult per leaf (leaf event carries the points and the mult)', () => {
  const w = quiet('normal', { gravity: 0 });
  const ev = catchLeaves(w, 20);
  const lf = of(ev, 'leaf');
  // leaves 1–4 at ×1, 5–8 ×2, 9–12 ×3, 13–16 ×4, 17–20 ×5
  assert.deepStrictEqual(lf.map(e => e.mult), [1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5]);
  assert.ok(lf.every(e => e.score === e.mult), 'score = points just added');
  assert.strictEqual(w.score, 4 * (1 + 2 + 3 + 4 + 5));
  assert.strictEqual(lf[19].total, w.score);
  assert.strictEqual(w.leafCount, 20);
  // passing an obstacle is still +1 (not multiplied)
  const s0 = w.score; w.spawn('stack', { x: C.pupX + 100, pieces: ['log'] });
  secs(w, 2.5, park(200)); assert.strictEqual(w.score, s0 + 1);
});

test('combo: a missed leaf empties the pips and drops a step on Normal/Hard, only the pips on Easy', () => {
  for (const d of ['normal', 'hard', 'easy']) {
    const w = quiet(d, { gravity: 0 }), cb = w.combo;
    catchLeaves(w, 10);                       // ×3 with 2 pips
    assert.deepStrictEqual([cb.mult, cb.pips], [3, 2], d);
    let ev = missLeaf(w);
    const ms = of(ev, 'comboMiss');
    assert.strictEqual(ms.length, 1, d + ' one comboMiss');
    assert.strictEqual(cb.pips, 0, d + ' pips emptied');
    assert.strictEqual(w.stats.missed, 1);
    if (d === 'easy') {
      assert.strictEqual(w.cfg.missDropsStep, false);
      assert.strictEqual(cb.mult, 3, 'easy keeps the sprouts'); assert.strictEqual(of(ev, 'multDown').length, 0);
      assert.strictEqual(ms[0].mult, 3);
    } else {
      assert.strictEqual(w.cfg.missDropsStep, true);
      assert.strictEqual(cb.mult, 2, d + ' drops a step');
      assert.deepStrictEqual(of(ev, 'multDown').map(e => [e.mult, e.why]), [[2, 'miss']]);
      assert.strictEqual(ms[0].mult, 2); assert.strictEqual(cb.lastDir, 'down');
    }
    for (const k of ['x', 'y']) assert.ok(isFinite(ms[0][k]));
    // the same leaf is never counted twice; at ×1 a miss only resets pips (no multDown)
    ev = steps(w, 30, park(120)); assert.strictEqual(of(ev, 'comboMiss').length, 0, 'counted once');
    w.combo.mult = 1; w.combo.pips = 2;
    ev = missLeaf(w);
    assert.strictEqual(of(ev, 'multDown').length, 0); assert.strictEqual(cb.mult, 1); assert.strictEqual(cb.pips, 0);
    assert.strictEqual(w.run, 0, 'the run of leaves in a row restarts');
  }
});

test('combo: a leaf only counts as missed once it can no longer be caught; caught leaves are never missed', () => {
  const w = quiet('normal', { gravity: 0 });
  // a leaf exactly on Nutmeg's path is caught, not missed
  w.addLeaf(C.pupX + 300, 200);
  let ev = secs(w, 3, park(200));
  assert.strictEqual(of(ev, 'leaf').length, 1); assert.strictEqual(of(ev, 'comboMiss').length, 0);
  // a leaf high above scrolls by (Nutmeg parked far below): missed when its x passes pup.x − (pupR + leafR + leafForgive)
  const lim = C.pupX - (C.pupR + C.leafR + w.cfg.leafForgive);
  const l = w.addLeaf(C.pupX + 200, 80);
  let at = null;
  for (let i = 0; i < 600 && at === null; i++) for (const e of steps(w, 1, park(400))) if (e.type === 'comboMiss') at = l.x;
  assert.ok(at !== null && at < lim && at > lim - 4, 'missed right at the limit ' + at + ' vs ' + lim);
  assert.ok(l.missed, 'flagged');
  // a miss is only counted while playing (not after powering down)
  const w3 = quiet('normal', { gravity: 0 }); w3.batteries = 1; w3.pup.y = 445; w3.pup.vy = 0; steps(w3, 1);
  assert.strictEqual(w3.phase, 'down');
  w3.addLeaf(C.pupX - 80, 100); ev = secs(w3, 1);
  assert.strictEqual(of(ev, 'comboMiss').length, 0);
});

test('combo: a bump drops one step and empties the pips (at ×1 only the pips); levels keep the combo', () => {
  const w = quiet('normal', { gravity: 0, hangDrive: 0, batteries: 9, maxBatteries: 9 }), cb = w.combo;
  catchLeaves(w, 9);                          // ×3 with 1 pip
  const o = w.spawn('stack', { x: C.pupX + 20, pieces: [{ sprite: 'stump', dx: 0 }] });
  let ev = steps(w, 1, w2 => { park(400)(w2); o.x = C.pupX + 20; });
  assert.strictEqual(of(ev, 'bump').length, 1);
  assert.deepStrictEqual(of(ev, 'multDown').map(e => [e.mult, e.why]), [[2, 'bump']]);
  assert.deepStrictEqual([cb.mult, cb.pips], [2, 0]);
  // the sand floor (a costly counter bounce) too
  w.obstacles.length = 0; secs(w, 3, park(200));
  w.combo.pips = 3;
  ev = steps(w, 1, w2 => { w2.pup.y = 445; w2.pup.vy = 0; });
  assert.strictEqual(of(ev, 'counter').length, 1);
  assert.deepStrictEqual(of(ev, 'multDown').map(e => [e.mult, e.why]), [[1, 'bump']]);
  assert.deepStrictEqual([cb.mult, cb.pips], [1, 0]);
  secs(w, 3, park(200));
  w.combo.pips = 2; w.pup.y = 445; w.pup.vy = 0; ev = steps(w, 1);
  assert.strictEqual(of(ev, 'multDown').length, 0, 'at ×1 no multDown'); assert.strictEqual(cb.pips, 0);
  // level change keeps the combo
  catchLeaves(w, 6); const keep = [cb.mult, cb.pips];
  w.levelT = w.levelLen - 0.005; ev = steps(w, 2, park(200));
  assert.strictEqual(of(ev, 'levelUp').length, 1); assert.deepStrictEqual([cb.mult, cb.pips], keep);
  w.gotoLevel(3); assert.deepStrictEqual([cb.mult, cb.pips], keep);
  // reset clears it
  w.reset(); assert.deepStrictEqual([w.combo.mult, w.combo.pips, w.stats.maxMult, w.stats.missed, w.stats.sprouts], [1, 0, 1, 0, 0]);
});

test('combo: windcatcher spin eases to fanIdle + fanPerMult·(mult − 1); the wind object stays calm', () => {
  const w = quiet('normal', { gravity: 0 }), c = w.cfg;
  secs(w, 3, park(200)); near(w.wind.fan, c.fanIdle, 0.01);
  catchLeaves(w, 16);                         // ×5
  const f0 = w.wind.fan; secs(w, 0.3, park(200));
  assert.ok(w.wind.fan > f0 && w.wind.fan < c.fanIdle + 4 * c.fanPerMult, 'eases up');
  secs(w, 4, park(200)); near(w.wind.fan, c.fanIdle + 4 * c.fanPerMult, 0.02);
  assert.ok(w.wind.fan * 5 < 30, 'blade passes/s below 30 (no strobe at 60 fps)');
  const ph0 = w.wind.fanPh; secs(w, 1, park(200)); near(w.wind.fanPh - ph0, w.wind.fan, 0.02, 'fanPh = ∫fan');
  // calm forever: no gust events in 4 planets, nothing pushed, scroll = level speed, Nutmeg stays at PUP_X
  const w2 = quiet('normal', { gravity: 0 }); w2.pup.y = 250;
  let maxDx = 0;
  const ev = secs(w2, 4 * 60, w3 => { park(250)(w3); maxDx = Math.max(maxDx, Math.abs(w3.pup.x - C.pupX)); });
  assert.ok(!ev.some(e => /gust/.test(e.type)), 'no gust events');
  assert.ok(maxDx < 1e-9, 'no drift ' + maxDx);
  for (const k of ['phase', 'dir', 'k', 'gx', 'gy', 'fan', 'fanPh']) assert.ok(k in w2.wind, 'wind.' + k);
  assert.deepStrictEqual([w2.wind.phase, w2.wind.dir, w2.wind.k, w2.wind.gx, w2.wind.gy], ['calm', '', 0, 0, 0]);
  near(w2.scrollSpeed, w2._targetSpeed(), 1); assert.strictEqual(w2.scrollSpeed, w2.baseSpeed);
});

// ---------- leaves: falling-leaf flutter ----------
test('leaves: pendulum flutter — rot swing A·sin φ at 0.7–1.1 Hz, side sway in phase, bounded excursion', () => {
  const w = quiet('normal', { gravity: 0, scrollSpeed: 0, readyScroll: 0 }), c = w.cfg;   // no scroll: leaves flutter in place
  for (let n = 0; n < 40; n++) {
    const l = w.addLeaf(2000 + n * 60, 250);
    assert.ok(l.A >= c.leafSwingAmp[0] && l.A <= c.leafSwingAmp[1]);
    const f = l.om / (2 * Math.PI); assert.ok(f >= c.leafSwingHz[0] && f <= c.leafSwingHz[1], 'freq ' + f);
  }
  const L = w.leaves.slice(), x0 = L.map(l => l.bx), r0 = L.map(l => l.rot0);
  const st = L.map(() => ({ xlo: 1e9, xhi: -1e9, ylo: 1e9, yhi: -1e9, rlo: 1e9, rhi: -1e9, corr: 0, maxStep: 0, maxRotStep: 0 }));
  secs(w, 6, () => {
    L.forEach((l, i) => {
      const s = st[i], dx = l.x - l.bx;
      s.xlo = Math.min(s.xlo, dx); s.xhi = Math.max(s.xhi, dx);
      s.ylo = Math.min(s.ylo, l.y - 250); s.yhi = Math.max(s.yhi, l.y - 250);
      s.rlo = Math.min(s.rlo, l.rot - r0[i]); s.rhi = Math.max(s.rhi, l.rot - r0[i]);
      s.corr += dx * (r0[i] - l.rot);         // sway and swing in phase: x right ↔ rot tipped (rot0 − θ)
      s.maxStep = Math.max(s.maxStep, Math.hypot(l.x - l.prevX, l.y - l.prevY));
      s.maxRotStep = Math.max(s.maxRotStep, Math.abs(l.rot - l.prevRot));
    });
  });
  L.forEach((l, i) => {
    const s = st[i], sway = l.L * Math.sin(l.A);
    near(s.rhi, l.A, 0.02, 'rot swing +A'); near(s.rlo, -l.A, 0.02, 'rot swing −A');
    near(s.xhi, sway, 0.3, 'sway'); near(s.xlo, -sway, 0.3, 'sway');
    assert.ok(sway >= c.leafSway[0] - 1e-9 && sway <= c.leafSway[1] + 1e-9);
    assert.ok(s.corr > 0, 'sway in phase with the swing');
    assert.ok(Math.max(-s.xlo, s.xhi) <= c.leafFlutterPad && -s.ylo <= c.leafFlutterPad && s.yhi <= c.leafFlutterPad + 1e-9, 'within the flutter pad');
    assert.ok(s.yhi > 3, 'it sinks a little ' + s.yhi);
    assert.ok(s.maxStep < 1.5 && s.maxRotStep < 0.05, 'smooth (no teleport)');
  });
  // zig-zag: vertical speed changes sign during a swing (sinks at the ends, held up mid-swing) before the drop cap
  const zw = quiet('normal', { gravity: 0, scrollSpeed: 0, readyScroll: 0 }), z = zw.addLeaf(2000, 250);
  let ups = 0, downs = 0;
  steps(zw, 240, () => { const v = z.y - z.prevY; if (v < -1e-4) ups++; if (v > 1e-4) downs++; });
  assert.ok(ups > 30 && downs > 30, 'zig-zag ' + ups + '/' + downs);
  // mean sink (before the cap) ≈ leafFall − leafLift/2, total capped at leafDropMax
  near(c.leafFall - c.leafLift / 2, 1.5, 0.01);
  assert.ok(c.leafDropMax <= c.leafFlutterPad && c.leafSway[1] <= c.leafFlutterPad);
});

test('leaves: group waves share a phase offset; forecast leafAt matches the real motion', () => {
  const w = mk('normal', 3, { batteries: 1e6, maxBatteries: 1e6, gravity: 0 }), c = w.cfg;
  w.flap(); let groups = 0;
  const seen = new Set();
  secs(w, 60, w2 => {
    park(250)(w2);
    const fresh = w2.leaves.filter(l => !seen.has(l.id) && w2.t > 0.01);
    if (fresh.length >= 3) {
      fresh.sort((a, b) => a.bx - b.bx);
      const d = [];
      for (let i = 1; i < fresh.length; i++) d.push(((fresh[i - 1].phase - fresh[i].phase) % (2 * Math.PI) + 4 * Math.PI) % (2 * Math.PI));
      // neighbours differ by leafWaveStep (± the different frequencies since they were made, a few ms)
      if (d.every(v => Math.abs(v - c.leafWaveStep) < 0.15)) groups++;
    }
    for (const l of w2.leaves) seen.add(l.id);
  });
  assert.ok(groups >= 5, 'groups ripple like a wave ' + groups);
  // forecast
  const q = quiet('normal', { gravity: 0, scrollSpeed: 0, readyScroll: 0 }), l = q.addLeaf(2000, 250), out = {};
  const pred = [0.25, 0.5, 1.0].map(t => { q.leafAt(l, t, out); return [out.x, out.y]; });
  const got = [];
  for (const n of [30, 30, 60]) { steps(q, n); got.push([l.x, l.y]); }   // t = 0.25, 0.5, 1.0 s
  got.forEach((g, i) => { near(g[0], pred[i][0], 0.6, 'leafAt x'); near(g[1], pred[i][1], 2.5, 'leafAt y'); });
});

test('leaves: never flutter into an obstacle or out of the band (all difficulties, 6 min of generation)', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const w = mk(d, 17, { batteries: 1e6, maxBatteries: 1e6, gravity: 0 }), c = w.cfg, G2 = G;
    w.flap();
    let worst = 1e9, checked = 0;
    secs(w, 6 * 60, w2 => {
      w2.pup.y = 250; w2.pup.vy = 0; w2.leaves.forEach(l => { if (l.x < 400) l.bx = -300; });
      if (Math.round(w2.t / H) % 6) return;
      for (const l of w2.leaves) {
        if (l.x < -100 || l.x > 1300) continue;
        assert.ok(l.y >= c.leafYMin - c.leafFlutterPad && l.y <= c.leafYMax + c.leafFlutterPad, 'band ' + l.y);
        for (const s of w2.hitShapes()) {
          if (s.tag === 'pup' || s.tag === 'leaf' || s.tag === 'steam') continue;
          let dd;
          if (s.kind === 'circle') dd = Math.hypot(l.x - s.x, l.y - s.y) - s.r;
          else if (s.kind === 'rect') dd = Math.hypot(l.x - Math.max(s.x, Math.min(l.x, s.x + s.w)), l.y - Math.max(s.y, Math.min(l.y, s.y + s.h)));
          else { const ex = s.x2 - s.x1, ey = s.y2 - s.y1, L2 = ex * ex + ey * ey, u = L2 ? Math.max(0, Math.min(1, ((l.x - s.x1) * ex + (l.y - s.y1) * ey) / L2)) : 0; dd = Math.hypot(l.x - s.x1 - ex * u, l.y - s.y1 - ey * u) - s.r; }
          worst = Math.min(worst, dd - c.leafR); checked++;
        }
      }
    });
    assert.ok(checked > 1000, 'checked ' + checked);
    assert.ok(worst >= 0, d + ' a leaf touched an obstacle: clearance ' + worst.toFixed(1));
  }
});

test('day-night: darkness 0 dune, ≈0.04 mesa, ≈0.08 ring then dusk, 0.62 night, bounded; lamp ahead of the nose', () => {
  const D = W.darknessAt;
  near(D(0.05), 0, 0.005); near(D(0.375), 0.04, 1e-9); near(D(0.625), 0.08, 1e-9); near(D(0.875), 0.62, 1e-9);
  let prev = D(0), maxStep = 0;
  for (let i = 0; i <= 4000; i++) {
    const v = D(i / 4000); assert.ok(v >= 0 && v <= 0.62 + 1e-12, 'bounds at ' + i);
    maxStep = Math.max(maxStep, Math.abs(v - prev)); prev = v;
  }
  assert.ok(maxStep < 0.01, 'smooth curve');
  const w = quiet('normal', { gravity: 0 });
  w.gotoLevel(3); w.levelT = 30; w.update(H);
  near(w.dayT, 0.875, 0.001); near(w.darkness, 0.62, 0.001);
  assert.ok(w.lamp.x > w.pup.x + 40); near(w.lamp.r, w.cfg.lampRadius, 1e-9);
  assert.ok(mk('easy').cfg.lampRadius > mk('normal').cfg.lampRadius && mk('normal').cfg.lampRadius > mk('hard').cfg.lampRadius);
  const w0 = quiet('normal'); assert.ok(w0.darkness < 0.005);
});

// ---------- generation (long runs) ----------
function clearance(w, h, s) {
  const hx = h.x, hy = w.cfg.railY + h.len + G.hang.headDist; let best = 1e9;
  for (const p of s.pieces) {
    const rx = s.x + p.dx - p.w / 2 + G.pieceInsetX, ry = p.y - p.h + G.pieceInsetTop, rw = p.w - 2 * G.pieceInsetX, rh = p.h - G.pieceInsetTop;
    const qx = Math.max(rx, Math.min(hx, rx + rw)), qy = Math.max(ry, Math.min(hy, ry + rh));
    best = Math.min(best, Math.hypot(hx - qx, hy - qy) - G.hang.headR);
  }
  return best;
}
test('generation: every opening ≥ gapMin, leaves reachable and clear of obstacles, nothing pops in on screen', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const w = mk(d, 11, { batteries: 1e6, maxBatteries: 1e6, gravity: 0 }), c = w.cfg;
    w.flap();
    const seen = new Set(), kinds = {};
    let gates = 0;
    secs(w, 6 * 60, w2 => {
      w2.pup.y = 250; w2.pup.vy = 0; w2.leaves.forEach(l => { if (l.x < 400) l.bx = -300; });   // don't let the parked pup eat leaves
      for (const o of w2.obstacles) {
        if (seen.has(o.id)) continue; seen.add(o.id); kinds[o.kind] = (kinds[o.kind] || 0) + 1;
        assert.ok(o.x - o.halfW > c.visibleRight, d + ' obstacle pops in at ' + o.x);
        if (o.gate) continue;
        if (o.kind === 'hang') assert.ok(c.counterY - (c.railY + o.len + G.hang.headDist + G.hang.headR) >= c.gapMin, d + ' hang gap');
        if (o.kind === 'stack') assert.ok(o.top - c.ceilingY >= c.gapMin, d + ' stack gap ' + (o.top - c.ceilingY));
      }
      const gs = w2.obstacles.filter(o => o.gate && o.kind === 'hang' && !seen.has('g' + o.id));
      for (const h of gs) {
        const s = w2.obstacles.find(o => o.gate && o.kind === 'stack' && Math.abs(o.id - h.id) === 1);
        if (!s) continue;
        seen.add('g' + h.id); gates++;
        assert.ok(clearance(w2, h, s) >= c.gapMin - 1e-6, d + ' gate clearance ' + clearance(w2, h, s));
        assert.ok(c.counterY - (c.railY + h.len + G.hang.headDist + G.hang.headR) >= c.gapMin, 'room under the gate hanger');
        assert.ok(s.top - c.ceilingY >= c.gapMin, 'room over the gate stack');
      }
      for (const l of w2.leaves) {
        if (seen.has('l' + l.id)) continue; seen.add('l' + l.id);
        if (w2.t < 0.01) continue;   // the intro arc
        assert.ok(l.x > c.visibleRight, d + ' leaf pops in at ' + l.x);
        assert.ok(l.baseY >= c.leafYMin && l.baseY <= c.leafYMax, 'leaf in the flyable band');
        assert.ok(w2._leafFree(l.bx, l.baseY), d + ' leaf overlaps an obstacle at ' + l.bx + ',' + l.baseY);
      }
    });
    assert.ok(kinds.hang > 5 && kinds.stack > 5 && kinds.vent > 2 && gates > 3, d + ' variety ' + JSON.stringify(kinds) + ' gates ' + gates);
    assert.ok(w.obstacles.length < 20 && w.leaves.length < 60, 'old things despawn');
  }
});

// ---------- weather (planet ambience) ----------
const SPRITES = ['dust', 'raindrop', 'snowflake', 'steam', 'wind', 'sparkle', 'bit', 'outside_leaf', 'seed'];
test('weather: ≤ 260 particles over 10 minutes of everything at once (planets, warps, spray, bursts); fields valid', () => {
  const wx = new NOO.Weather({ width: 960, height: 540, seed: 3 });
  const counts = [0, 0, 0, 0];
  let max = 0, t = 0, steamT = 0, burstT = 0, z = 0;
  const dt = 1 / 60;
  for (let i = 0; i < 600 * 60; i++) {
    t += dt;
    const nz = Math.floor(t / 60) % 4;
    if (nz !== z) { z = nz; wx.setLevel(z); wx.warp(true); }
    if (i % 900 === 0) wx.warp(true);                    // extra warps, also mid-planet
    wx.gust('up'); wx.calm();                            // old callers: no-ops
    steamT += dt; while (steamT > 0.22 / 3) { steamT -= 0.22 / 3; wx.steam(500, 350); }
    burstT += dt; if (burstT > 0.5) { burstT = 0; wx.burst('sparkle', 300, 200, 20); wx.burst('bit', 300, 200, 12); wx.burst('dust', 260, 440, 8); }
    wx.update(dt, 185);
    max = Math.max(max, wx.particles.length);
    if (Math.floor(t) % 60 === 50) counts[z] = Math.max(counts[z], wx.particles.filter(p => p.ambient && !p.dying).length);
    if (i % 97 === 0) for (const p of wx.particles) {
      for (const k of ['sprite', 'x', 'y', 'size', 'rot', 'flipX', 'alpha', 'layer']) assert.ok(k in p, 'particle.' + k);
      for (const k of ['x', 'y', 'size', 'rot', 'flipX', 'alpha']) assert.ok(isFinite(p[k]), p.kind + '.' + k + ' finite');
      assert.ok(p.alpha >= 0 && p.alpha <= 1, p.kind + ' alpha ' + p.alpha);
      assert.ok(['outside', 'room', 'front'].includes(p.layer));
      assert.ok(SPRITES.includes(p.sprite), 'sprite ' + p.sprite);
    }
  }
  assert.ok(max <= 260, 'max ' + max);
  assert.ok(counts.every(n => n >= 15), 'each planet has ambient particles ' + counts);
  assert.strictEqual(typeof wx.gust, 'function'); assert.strictEqual(typeof wx.calm, 'function');
});

test('weather: deterministic for the same seed', () => {
  const run = (seed, z) => { const wx = new NOO.Weather({ seed }); wx.setLevel(z); for (let i = 0; i < 600; i++) { if (i === 300) wx.warp(true); if (i % 13 === 0) wx.steam(400, 350); wx.update(1 / 60, 150); } return JSON.stringify(wx.particles.map(p => [p.sprite, p.x, p.y, p.alpha, p.rot])); };
  for (let z = 0; z < 4; z++) { assert.strictEqual(run(9, z), run(9, z), 'zone ' + z); assert.notStrictEqual(run(9, z), run(10, z)); }
});

test('weather: per-planet sprites and layers (dune sparkles + far palm leaves, mesa dust, ring glow motes + shooting stars, night stars)', () => {
  const want = [
    { room: ['dust', 'sparkle'], front: ['dust'], outside: ['outside_leaf'] },
    { outside: ['dust'], room: ['dust', 'sparkle'] },
    { room: ['seed'], outside: ['dust', 'seed'] },
    { outside: ['snowflake'], room: ['seed'] }
  ];
  for (let z = 0; z < 4; z++) {
    const wx = new NOO.Weather({ seed: 4 + z }); wx.setLevel(z, { instant: true });
    let max = 0; const got = {};
    for (let i = 0; i < 600; i++) { wx.update(1 / 60, 185); max = Math.max(max, wx.particles.length); for (const p of wx.particles) (got[p.layer] = got[p.layer] || new Set()).add(p.sprite); }
    for (const l in want[z]) for (const sp of want[z][l]) assert.ok(got[l] && got[l].has(sp), 'zone ' + z + ' ' + l + ' lacks ' + sp);
    for (const l in got) for (const sp of got[l]) assert.ok(want[z][l] && want[z][l].includes(sp), 'zone ' + z + ' unexpected ' + l + '/' + sp);
    assert.ok(max < 200, 'zone ' + z + ' ambient budget ' + max);
  }
  // dune: sparkles glint (alpha from nearly gone to bright); far palm leaves tumble (flipX swings both ways) and drift left
  const sw = new NOO.Weather({ seed: 8 }); sw.setLevel(0, { instant: true });
  const sp = sw.particles.filter(p => p.kind === 'twinkle'), lv = sw.particles.filter(p => p.kind === 'oleaf');
  const lx0 = lv.map(p => p.x); let lo = 1, hi = 0, fneg = 0, fpos = 0;
  for (let i = 0; i < 300; i++) { sw.update(1 / 60, 0); for (const p of sp) { lo = Math.min(lo, p.alpha); hi = Math.max(hi, p.alpha); } for (const p of lv) { if (p.flipX < -0.5) fneg++; if (p.flipX > 0.5) fpos++; } }
  assert.ok(sp.length >= 5 && lo < 0.15 && hi > 0.5, 'glint ' + lo + '..' + hi);
  assert.ok(lv.length >= 5 && fneg > 100 && fpos > 100, 'palm leaves tumble');
  const ldx = lv.map((p, i) => p.x - lx0[i]).filter(v => Math.abs(v) < 600);
  assert.ok(ldx.reduce((a, b) => a + b, 0) / ldx.length < -100, 'palm leaves drift left on the breeze');
  // mesa: dust motes drift left (the lazy breeze), near ones faster than far ones
  const mw = new NOO.Weather({ seed: 3 }); mw.setLevel(1, { instant: true });
  const dm = mw.particles.filter(p => p.kind === 'dmote'), dx0 = dm.map(p => p.x);
  for (let i = 0; i < 240; i++) mw.update(1 / 60, 0);
  const mv = d => { const v = dm.map((p, i) => [p, p.x - dx0[i]]).filter(([p, v]) => p.depth === d && Math.abs(v) < 600).map(a => a[1]); return v.reduce((a, b) => a + b, 0) / v.length; };
  assert.ok(mv(1) < mv(0.5) && mv(0.5) < -5, 'breeze ' + mv(0.5) + ' / ' + mv(1));
  // ring: tiny shooting stars far away: outside layer, upper sky, fast, moving left-down, short-lived, a few per 10 s
  const rw = new NOO.Weather({ seed: 6 }); rw.setLevel(2, { instant: true });
  const ids = new Set();
  for (let i = 0; i < 600; i++) { rw.update(1 / 60, 185); for (const p of rw.particles) if (p.kind === 'shoot') { if (!p._id) { p._id = ids.size + 1; ids.add(p._id); assert.ok(p.y < 200 && p.layer === 'outside' && p.vx < -250 && p.vy > 0 && p.sprite === 'seed', 'shooting star'); } } }
  assert.ok(ids.size >= 3 && ids.size <= 8, 'shooting stars in 10 s ' + ids.size);
  // ring + night glow motes wander and pulse (alpha swings, positions stay in the band)
  for (const z of [2, 3]) {
    const gw = new NOO.Weather({ seed: 2 }); gw.setLevel(z, { instant: true });
    const gl = gw.particles.filter(p => p.kind === 'glow'); let a0 = 1, a1 = 0;
    for (let i = 0; i < 300; i++) { gw.update(1 / 60, 185); for (const p of gl) { a0 = Math.min(a0, p.alpha); a1 = Math.max(a1, p.alpha); assert.ok(p.y > 60 && p.y < 460, 'glow in the band ' + p.y); } }
    assert.ok(gl.length >= 10 && a1 - a0 > 0.3, 'glow pulses ' + a0 + '..' + a1);
  }
  // night: stars in 3 depths, sizes grow with depth, all twinkle, far ones move least with the scroll, they stay in the sky
  const nw = new NOO.Weather({ seed: 1 }); nw.setLevel(3, { instant: true });
  const stars = nw.particles.filter(p => p.kind === 'star');
  const depths = [...new Set(stars.map(p => p.depth))].sort();
  assert.strictEqual(depths.length, 3, '3 depth layers'); assert.ok(stars.length >= 50 && stars.every(p => p.layer === 'outside' && p.sprite === 'snowflake' && p.y < 340));
  const by = d => stars.filter(p => p.depth === d);
  assert.ok(Math.max(...by(depths[0]).map(p => p.size)) < Math.min(...by(depths[2]).map(p => p.size)), 'near stars bigger');
  const sx0 = stars.map(p => p.x), amin = stars.map(() => 1), amax = stars.map(() => 0);
  for (let i = 0; i < 300; i++) { nw.update(1 / 60, 185); stars.forEach((p, j) => { amin[j] = Math.min(amin[j], p.alpha); amax[j] = Math.max(amax[j], p.alpha); }); }
  assert.ok(stars.filter((p, j) => amax[j] - amin[j] > 0.2).length > stars.length * 0.8, 'stars twinkle');
  const sdx = d => { const v = stars.map((p, j) => [p, sx0[j] - p.x]).filter(([p, v]) => p.depth === d && v >= 0 && v < 600).map(a => a[1]); return v.reduce((a, b) => a + b, 0) / v.length; };
  assert.ok(sdx(depths[0]) < sdx(depths[2]) && sdx(depths[2]) > 0, 'parallax by depth');
});

test('weather: warp streaks rush right → left for ≈1.2 s; fountain spray puffs rise and droplets arc and fall', () => {
  const wx = new NOO.Weather({ seed: 5 }); wx.setLevel(1, { instant: true });
  wx.warp(true);
  let peak = 0, t = 0, lastSpawnT = 0, n0 = 0;
  for (let i = 0; i < 180; i++) {
    wx.update(1 / 60, 185); t += 1 / 60;
    const st = wx.particles.filter(p => p.kind === 'warp');
    if (st.length > n0) lastSpawnT = t; n0 = st.length;
    peak = Math.max(peak, st.length);
    for (const p of st) {
      assert.ok(p.sprite === 'wind' && p.vx < -800 && p.vy === 0 && p.flipX === -1, 'fast, leftward, upright curl');
      assert.ok(p.y >= 50 && p.y <= 450);
    }
  }
  assert.ok(peak >= 20 && peak <= 60, 'warp streak count ' + peak);
  assert.ok(lastSpawnT > 1.0 && lastSpawnT < 1.4, 'stream lasts ≈1.2 s: ' + lastSpawnT.toFixed(2));
  for (let i = 0; i < 90; i++) wx.update(1 / 60, 185);
  assert.strictEqual(wx.particles.filter(p => p.kind === 'warp').length, 0, 'gone afterwards');
  wx.warp(true); wx.update(1 / 60, 185); wx.warp(false);
  const k = wx.particles.filter(p => p.kind === 'warp').length;
  for (let i = 0; i < 30; i++) wx.update(1 / 60, 185);
  assert.ok(wx.particles.filter(p => p.kind === 'warp').length <= k, 'warp(false) stops the stream');
  // spray
  const w3 = new NOO.Weather({ seed: 1 }); w3.setLevel(1, { instant: true }); w3.particles.length = 0;
  const pf = w3.steam(400, 350); const s0 = pf.size;
  for (let i = 0; i < 30; i++) w3.update(1 / 60, 0);
  assert.ok(pf.y < 340 && pf.size > s0 && pf.layer === 'room' && pf.sprite === 'steam');
  for (let i = 0; i < 120; i++) w3.update(1 / 60, 0);
  assert.ok(!w3.particles.includes(pf), 'puff fades out');
  let drops = 0, rose = 0, fell = 0, aligned = 0, total = 0;
  for (let n = 0; n < 40; n++) {
    w3.particles.length = 0; w3.steam(400, 350);
    const d = w3.particles.find(p => p.kind === 'drop'); if (!d) continue;
    drops++; let minY = d.y;
    for (let i = 0; i < 60 && w3.particles.includes(d); i++) {
      const vy0 = d.vy; w3.update(1 / 60, 0); if (!w3.particles.includes(d)) break; minY = Math.min(minY, d.y); total++;
      if (Math.abs(Math.cos(d.rot) - d.vy / Math.hypot(d.vx, d.vy)) < 0.05) aligned++;
      assert.ok(d.vy > vy0, 'gravity pulls the droplet');
    }
    if (minY < 340) rose++; if (d.y > minY + 5) fell++;
    assert.strictEqual(d.sprite, 'raindrop');
  }
  assert.ok(drops >= 10 && rose === drops && fell >= drops * 0.8, 'droplets arc: ' + [drops, rose, fell]);
  assert.ok(aligned > total * 0.95, 'droplet points along its velocity');
});

// ---------- bot + speed ----------
test('bot: skill 1 survives 10 simulated minutes on normal, keeps the combo (×5, < 5 % missed)', () => {
  for (const seed of [1, 2]) {
    const r = playBot('normal', seed, 1, 600);
    assert.notStrictEqual(r.w.phase, 'over', 'seed ' + seed + ' died at ' + r.t.toFixed(1));
    assert.ok(r.w.level >= 9, 'levels ' + r.w.level);
    assert.ok(r.w.leafCount > 200, 'collects leaves ' + r.w.leafCount);
    assert.strictEqual(r.w.stats.maxMult, 5, 'keeps combos going: reaches ×5');
    assert.ok(r.w.stats.missed < r.w.leafCount * 0.05, 'prefers leaf lines: missed ' + r.w.stats.missed + ' of ' + (r.w.leafCount + r.w.stats.missed));
  }
});

test('bot: title-screen skill 0.85 plays a decent demo on easy; skill 0 is clumsy', () => {
  const r = playBot('easy', 4, 0.85, 120);
  assert.ok(r.t > 40, 'demo lasts ' + r.t.toFixed(1));
  assert.ok(r.w.stats.flaps > 30);
  const r0 = playBot('normal', 4, 0, 600);
  assert.ok(r0.t < 600, 'skill 0 eventually loses');
});

test('speed: 10 minutes of world simulated in about 2 s', () => {
  const t0 = Date.now();
  const w = mk('normal', 21, { batteries: 1e6, maxBatteries: 1e6 });
  let t = 0;
  w.flap();
  while (t < 600) { if (w.pup.y > 300 && w.pup.vy > 0) w.flap(); w.update(1 / 60); t += 1 / 60; w.drainEvents(); }
  const ms = Date.now() - t0;
  assert.strictEqual(w.phase, 'playing');
  assert.ok(w.level >= 9, 'level ' + w.level);
  assert.ok(ms < 2000, 'world: ' + ms + ' ms');
  const t1 = Date.now();
  const r = playBot('normal', 3, 1, 600);
  const ms2 = Date.now() - t1;
  assert.ok(ms2 < 4000, 'world + bot: ' + ms2 + ' ms');
  console.log('     (world 10 min: ' + ms + ' ms; with bot: ' + ms2 + ' ms, ' + r.t.toFixed(0) + ' s survived)');
});

// ---------- run ----------
let fail = 0;
const only = process.argv.slice(2).find(a => !a.startsWith('--'));
for (const t of tests) {
  if (only && !t.name.includes(only)) continue;
  const t0 = Date.now();
  try { t.fn(); console.log('PASS ' + t.name + '  (' + (Date.now() - t0) + ' ms)'); }
  catch (e) { fail++; const at = (e && e.stack || '').split('\n').filter(l => l.includes('run.js:')).slice(0, 2).map(l => l.trim()); console.log('FAIL ' + t.name + '\n     ' + String(e && e.message || e).split('\n').slice(0, 3).join(' ') + '\n     ' + at.join('\n     ')); }
}

if (process.argv.includes('--stats')) {
  const N = 10, CAP = 600;
  console.log(`\nbot sweep (${N} seeds, ${CAP} s cap):`);
  for (const diff of ['easy', 'normal', 'hard']) for (const skill of [0.3, 0.5, 0.7, 0.85, 1]) {
    const surv = [], lv = [], lf = [];
    for (let s = 1; s <= N; s++) { const r = playBot(diff, s, skill, CAP); surv.push(r.t); lv.push(r.w.level); lf.push(r.w.leafCount); }
    const med = a => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };
    console.log(`  ${diff.padEnd(6)} skill ${String(skill).padEnd(4)}: median survival ${med(surv).toFixed(0).padStart(3)} s, median levels ${med(lv)}, median leaves ${med(lf)}`);
  }
}
const ran = only ? tests.filter(t => t.name.includes(only)).length : tests.length;
console.log(`\n${ran - fail}/${ran} passed`);
process.exit(fail ? 1 : 0);
