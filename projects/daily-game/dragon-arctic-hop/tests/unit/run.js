#!/usr/bin/env node
// Ember's Aurora Hop — headless unit tests for rng / world / weather / bot (node, no deps).
// Run from projects/daily-game/dragon-arctic-hop:   node tests/unit/run.js [name filter]   (add --stats for a bot sweep)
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
  return sandbox.EAH;
}
const EAH = load();
const W = EAH.World, C = EAH.CONFIG, H = C.step, PL = EAH.PLATS;
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, (m || '') + ' got ' + a + ' want ' + b + ' ±' + tol);
const of = (ev, t) => ev.filter(e => e.type === t);

// ---------- helpers ----------
function mk(diff, seed, config, extra) { return new W(Object.assign({ seed: seed || 1, difficulty: diff || 'normal', config }, extra || {})); }
/** a world with only the start bed, notes cleared, the garden crawling at 20 px/s (unless config says otherwise) */
function quiet(diff, config) { const w = mk(diff, 1, Object.assign({ scrollSpeed: 20 }, config), { noSpawn: true }); w.notes.length = 0; return w; }
function steps(w, n, each) { const ev = []; for (let i = 0; i < n; i++) { if (each) each(w, i); w.update(H); ev.push(...w.drainEvents()); } return ev; }
function secs(w, s, each) { return steps(w, Math.round(s / H), each); }
/** keep Ember hanging in the air (generator / day tests that must not depend on hopping) */
const hang = w => { w.frog.onGround = false; w.frog.plat = -1; w.frog.y = 150; w.frog.vy = 0; w.frog.vx = 0; w.frog.x = C.frogX; };
function playBot(diff, seed, skill, maxS, keep) {
  const w = mk(diff, seed);
  const bot = new EAH.Bot(w, { skill, seed: seed * 7 + 1 });
  const dt = 1 / 60; let t = 0; const ev = [];
  while (w.phase !== 'over' && t < maxS) { bot.step(dt); w.update(dt); t += dt; const e = w.drainEvents(); if (keep) ev.push(...e); }
  return { w, t, bot, ev };
}
/** generate ≥ 4.5 planets with Ember parked in the air; returns every platform/note ever created (first-seen copies) */
function generateRun(diff, seed, seconds, level) {
  const w = mk(diff, seed, { hearts: 1e9, maxHearts: 1e9 }, { level: level || 0 });
  w.hop(); w.drainEvents();
  const plats = new Map(), notes = new Map();
  const snap = () => {
    for (const P of w.plats) if (!plats.has(P.id)) {
      const A = P.from !== undefined ? w.plats.find(q => q.id === P.from) : null;
      plats.set(P.id, { P: Object.assign({}, P), A: A ? Object.assign({}, A) : null, level: w.level, levelT: w.levelT });
    }
    for (const n of w.notes) if (!notes.has(n.id)) notes.set(n.id, { n: Object.assign({}, n), plats: w.plats.map(q => Object.assign({}, q)), light: w.day.light });
  };
  snap();
  const n = Math.round(seconds / (1 / 30));
  for (let i = 0; i < n; i++) { hang(w); w.update(1 / 30); w.drainEvents(); snap(); }
  return { w, plats, notes };
}

// ---------- RNG ----------
test('rng: same seed → same sequence; ranges hold', () => {
  const a = new EAH.RNG(42), b = new EAH.RNG(42), c = new EAH.RNG(43);
  const sa = [], sb = [], sc = [];
  for (let i = 0; i < 50; i++) { sa.push(a.next()); sb.push(b.next()); sc.push(c.next()); }
  assert.deepStrictEqual(sa, sb); assert.notDeepStrictEqual(sa, sc);
  const r = new EAH.RNG('2026-12-08');
  for (let i = 0; i < 3000; i++) {
    const v = r.next(); assert.ok(v >= 0 && v < 1);
    const k = r.int(2, 5); assert.ok(k >= 2 && k <= 5 && k === Math.floor(k));
  }
});

// ---------- contract ----------
test('contract: CONFIG / DIFFICULTY / PLATS / state fields; the wind is gone', () => {
  assert.strictEqual(C.step, 1 / 120);
  for (const [k, v] of [['waterY', 488], ['frogX', 280], ['spawnX', 1300], ['frogR', 30], ['noteR', 22], ['coyote', 0.1], ['buffer', 0.12],
    ['darkMax', 0.72], ['visDay', 2000], ['visNight', 430], ['nightGlow', 0.35], ['minReveal', 1], ['flapTime', 0.3], ['notePoints', 1], ['glowPoints', 2], ['landPoints', 1], ['cleanBonus', 5]]) assert.strictEqual(C[k], v, k);
  assert.strictEqual(EAH.DIFFICULTY.easy.visNight, 480); assert.strictEqual(EAH.DIFFICULTY.hard.visNight, 400);
  assert.strictEqual(C.dayZone.length, 4); for (const z of C.dayZone) assert.ok(z.len > 0 && z.start >= 0 && z.start < 1);
  near(C.gravity, 2000, 1, 'gravity');
  for (const d of ['easy', 'normal', 'hard']) for (const k in EAH.DIFFICULTY[d]) assert.ok(k in C, d + '.' + k + ' is not a CONFIG key');
  for (const k of ['gustZone', 'gustAccel', 'gustScroll', 'gustLift', 'gustPush', 'gustWarn', 'winGust', 'windDriftMax', 'lampRadius', 'noteLean', 'sockRate'])
    assert.ok(!(k in C), 'wind key left over: ' + k);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(PL)), {
    pad: { w: 150, h: 40, topY: 12, halfW: 60, top: 482 }, stone: { w: 130, h: 80, topY: 14, halfW: 52, top: 452 },
    bed: { w: 320, h: 120, topY: 22, halfW: 148, top: 418 }, bucket: { w: 110, h: 120, topY: 10, halfW: 44, top: 404 },
    mush: { w: 130, h: 150, topY: 22, halfW: 56, top: 388 }, pot: { w: 120, h: 156, topY: 12, halfW: 48, top: 372 },
    potTall: { w: 120, h: 210, topY: 12, halfW: 48, top: 320 } });
  const w = mk('normal', 3);
  assert.strictEqual(w.getState().phase, 'ready');
  assert.strictEqual(w.windAt, undefined); assert.strictEqual(w.wind, undefined);
  const bot = new EAH.Bot(w, { skill: 1, seed: 1, startDelay: 0 });
  for (let i = 0; i < 600; i++) { bot.step(H); w.update(H); }
  const s = w.getState();
  assert.strictEqual(JSON.stringify(JSON.parse(JSON.stringify(s))), JSON.stringify(s));
  for (const k of ['t', 'scroll', 'scrollSpeed', 'level', 'zone', 'loop', 'levelT', 'levelLen', 'day', 'frog', 'hearts', 'maxHearts',
    'score', 'noteCount', 'landed', 'levelSplashes', 'run', 'melodyIdx', 'plats', 'notes', 'stats', 'phase']) assert.ok(k in s, 'missing ' + k);
  for (const k of ['wind', 'darkness', 'lamp', 'dayT']) assert.ok(!(k in s), 'removed field still in state: ' + k);
  for (const k of ['x', 'y', 'vx', 'vy', 'prevX', 'prevY', 'rot', 'prevRot', 'squash', 'onGround', 'plat', 'airHops', 'hurtT', 'flapT', 'state']) assert.ok(k in s.frog, 'frog.' + k);
  for (const k of ['light', 'phase', 'cyc', 'sunX', 'sunY', 'moonX', 'moonY', 'vis', 'dark']) assert.ok(k in s.day, 'day.' + k);
  assert.ok(['day', 'dusk', 'night', 'dawn'].includes(s.day.phase));
  for (const k of ['id', 'kind', 'x', 'top', 'halfW', 'prevX', 'prevTop', 'sink', 'squash', 'visited']) assert.ok(k in s.plats[0], 'plat.' + k);
  assert.ok(s.notes.length > 0);
  for (const k of ['id', 'x', 'y', 'prevX', 'prevY', 'rot', 'prevRot', 'sprite', 'glow']) assert.ok(k in s.notes[0], 'note.' + k);
  for (const k of ['hops', 'doubleHops', 'notes', 'nightNotes', 'splashes', 'landings', 'mushBounces', 'cleanLevels', 'bestRun', 'nights']) assert.ok(k in s.stats, 'stats.' + k);
  assert.ok(['sit', 'crouch', 'jump', 'flap', 'fall', 'splash', 'sleep'].includes(s.frog.state));
  assert.ok(s.alpha >= 0 && s.alpha < 1);
  const da = w.dayAt(0, 0); for (const k of ['light', 'phase', 'cyc']) assert.ok(k in da, 'dayAt.' + k);
  const shapes = w.hitShapes();
  assert.ok(shapes.some(h => h.tag === 'frog' && h.kind === 'circle') && shapes.some(h => h.tag === 'plat' && h.kind === 'rect') && shapes.some(h => h.tag === 'note'));
});

test('ready: sits on a wide start bed, nothing scrolls; the first hop emits start then hop and lands on the bed', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const w = mk(d, 5);
    const bed = w.plats[0];
    assert.strictEqual(bed.kind, 'bed'); assert.ok(w.frog.onGround && w.frog.plat === bed.id && w.frog.y === bed.top);
    const x0 = bed.x; secs(w, 2);
    assert.strictEqual(bed.x, x0); assert.strictEqual(w.scroll, 0); assert.strictEqual(w.phase, 'ready');
    assert.ok(w.plats.length >= 3 && Math.max(...w.plats.map(P => P.x + P.halfW)) > C.spawnX, 'garden pre-generated for the title/ready view');
    assert.strictEqual(w.hop(), true);
    const ev = w.drainEvents();
    assert.strictEqual(ev.map(e => e.type).join(), 'start,hop');
    assert.strictEqual(ev[1].n, 1);
    const e2 = []; for (let i = 0; i < 240 && !of(e2, 'land').length; i++) { w.update(H); e2.push(...w.drainEvents()); }
    const land = of(e2, 'land')[0];
    assert.ok(land && land.id === bed.id, d + ': first hop lands on the start bed again');
    assert.strictEqual(land.score, 0, 'the start bed scores nothing');
    assert.strictEqual(of(e2, 'splash').length, 0);
    const left = (bed.x + bed.halfW - w.frog.x) / w.scrollSpeed;
    assert.ok(left > ({ easy: 0.8, normal: 0.4, hard: 0.25 })[d], d + ': time left on the start bed after the first hop ' + left.toFixed(2));
  }
});

test('determinism: same seed + same tap steps → identical state', () => {
  const run = () => {
    const w = mk('normal', 77); const r = new EAH.RNG(5); const ev = [];
    for (let i = 0; i < 120 * 40; i++) { if (r.next() < 0.012) w.hop(); w.update(H); ev.push(...w.drainEvents().map(e => e.type)); }
    return JSON.stringify(w.getState()) + ev.join();
  };
  assert.strictEqual(run(), run());
  const a = mk('normal', 1).getState().plats.map(p => p.kind + p.x).join(), b = mk('normal', 2).getState().plats.map(p => p.kind + p.x).join();
  assert.notStrictEqual(a, b, 'different seeds → different gardens');
});

// ---------- hop physics ----------
test('hop arc: apex height and time match CONFIG; double hop is smaller', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const w = quiet(d), c = w.cfg;
    w.hop(); w.drainEvents();
    const y0 = w.plats[0].top; let minY = 1e9, tApex = 0, t = 0;
    while (w.frog.vy < 0 || t < 0.05) { w.update(H); t += H; if (w.frog.y < minY) { minY = w.frog.y; tApex = t; } }
    near(y0 - minY, c.hopV * c.hopV / (2 * c.gravity), 6, d + ' rise');
    near(tApex, c.hopV / c.gravity, 2 * H, d + ' apex time');
    // double hop: at the apex, the second hop rises hopV2²/2g
    assert.strictEqual(w.hop(), true);
    const e = of(w.drainEvents(), 'hop')[0]; assert.strictEqual(e.n, 2);
    const y1 = w.frog.y; minY = 1e9;
    // wing flap pose for flapTime s after the double hop, then jump/fall again
    let flapFor = 0; const ft0 = w.frog.flapT; assert.ok(ft0 < H, 'flapT reset ' + ft0);
    while (w.frog.vy < 0) { w.update(H); minY = Math.min(minY, w.frog.y); if (w.frog.state === 'flap') flapFor += H; }
    near(flapFor, Math.min(c.flapTime, c.hopV2 / c.gravity), 2 * H, d + ' flap pose time');
    near(y1 - minY, c.hopV2 * c.hopV2 / (2 * c.gravity), 6, d + ' double rise');
    assert.ok(c.hopV2 < c.hopV);
    // a third tap in the air does nothing but buffer
    w.hop(); assert.strictEqual(of(w.drainEvents(), 'hop').length, 0);
    assert.strictEqual(w.frog.airHops, 2);
  }
});

test('coyote: a hop just after walking off is a full hop; after it, a tap is the double hop', () => {
  const w = quiet('normal', { scrollSpeed: 220 }), c = w.cfg;
  w.hop(); secs(w, 1.2); w.drainEvents();                       // start (lands back on the bed)
  assert.ok(w.frog.onGround);
  let n = 0; while (w.frog.onGround && n++ < 2000) w.update(H);  // walk to the edge
  assert.ok(!w.frog.onGround && w.frog.airHops === 0, 'walked off');
  steps(w, Math.floor(c.coyote / H) - 2);
  assert.ok(w.coyoteT > 0);
  w.hop(); let e = of(w.drainEvents(), 'hop'); assert.strictEqual(e.length, 1); assert.strictEqual(e[0].n, 1, 'coyote hop is a full hop');
  near(w.frog.vy, -c.hopV, 1);
  const w2 = quiet('normal', { scrollSpeed: 220 }); w2.hop(); secs(w2, 1.2); w2.drainEvents();
  n = 0; while (w2.frog.onGround && n++ < 2000) w2.update(H);
  steps(w2, Math.ceil(c.coyote / H) + 2);
  w2.hop(); e = of(w2.drainEvents(), 'hop'); assert.strictEqual(e[0].n, 2, 'late tap = double hop');
  near(w2.frog.vy, -c.hopV2, 1);
});

test('buffer: a tap shortly before landing hops on landing (not a double hop)', () => {
  const w = quiet('normal'), c = w.cfg;
  w.hop(); w.drainEvents();
  while (!(w.frog.vy > 0 && w.plats[0].top - w.frog.y < w.frog.vy * c.buffer * 0.6)) w.update(H);
  assert.strictEqual(w.hop(), true);
  assert.strictEqual(of(w.drainEvents(), 'hop').length, 0, 'buffered, not a double hop');
  assert.strictEqual(w.frog.airHops, 1);
  let ev = []; for (let i = 0; i < 60 && !of(ev, 'land').length; i++) { w.update(H); ev.push(...w.drainEvents()); }
  const types = ev.map(e => e.type).filter(t => t === 'land' || t === 'hop');
  assert.deepStrictEqual(types, ['land', 'hop'], 'hops the moment it lands');
  assert.ok(w.frog.vy < 0 && !w.frog.onGround);
  // a tap far above the ground (> buffer) on the way down is a double hop
  const w2 = quiet('normal'); w2.hop(); w2.drainEvents();
  while (w2.frog.vy < 50) w2.update(H);
  w2.hop(); assert.strictEqual(of(w2.drainEvents(), 'hop')[0].n, 2);
});

test('one-way landing: no landing from below; no tunnelling at max fall speed', () => {
  const w = quiet('normal'), c = w.cfg;
  w.hop(); secs(w, 1.2); w.drainEvents();
  const P = w.spawn('pot', w.frog.x + 20); P.prevX = P.x;
  // from below: start under the pot top, rising through it
  w.frog.onGround = false; w.frog.plat = -1; w.frog.y = P.top + 60; w.frog.vy = -c.hopV; w.frog.airHops = 2;
  let ev = []; for (let i = 0; i < 20; i++) { P.x = w.frog.x; w.update(H); ev.push(...w.drainEvents()); }
  assert.ok(w.frog.y < P.top - 10, 'passed up through the top');
  assert.ok(!of(ev, 'land').some(e => e.id === P.id), 'no landing while rising');
  // now it falls back onto it from above
  for (let i = 0; i < 200 && !of(ev, 'land').length; i++) { P.x = w.frog.x; w.update(H); ev.push(...w.drainEvents()); }
  assert.ok(of(ev, 'land').some(e => e.id === P.id), 'lands from above');
  // terminal fall speed onto a thin top: never tunnels, whatever the phase of the step
  for (let off = 0; off < 10; off++) {
    const w2 = quiet('normal'); w2.hop(); w2.drainEvents();
    const Q = w2.spawn('stone', C.frogX); Q.prevX = Q.x;
    w2.plats = [Q];
    Object.assign(w2.frog, { onGround: false, plat: -1, y: Q.top - 200 - off * 0.9, prevY: Q.top - 200 - off * 0.9, vy: c.maxFall, airHops: 2 });
    let landed = false;
    for (let i = 0; i < 60 && !landed; i++) { w2.update(H); landed = of(w2.drainEvents(), 'land').length > 0; Q.x = w2.frog.x; }
    assert.ok(landed, 'landed at max fall, offset ' + off); assert.strictEqual(w2.frog.y, Q.top);
  }
});

test('walking off an edge falls; Ember rides the platform and walks back to FROG_X', () => {
  const w = quiet('normal');
  w.hop(); secs(w, 1.2); w.drainEvents();
  w.frog.x = C.frogX + 40;
  const P = w.platById(w.frog.plat), rel0 = w.frog.x - P.x;
  secs(w, 2);
  assert.ok(w.frog.onGround);
  assert.ok(Math.abs(w.frog.x - C.frogX) < 6, 'walked back toward FROG_X: ' + w.frog.x);
  const e = secs(w, 16);
  assert.ok(!w.frog.onGround || of(e, 'splash').length, 'fell off the end of the bed');
  assert.ok(of(e, 'splash').length >= 1, 'into the puddle');
});

test('seal (mush): landing auto-bounces (vy = −mushV), springs the belly, scores the landing once, aims at a platform', () => {
  const w = quiet('normal', { scrollSpeed: 220 }), c = w.cfg;
  w.hop(); secs(w, 0.5); w.drainEvents();
  const M = w.spawn('mush', C.frogX + 10); const T = w.spawn('bed', C.frogX + 10 + 380);
  w.plats = [M, T];
  Object.assign(w.frog, { onGround: false, plat: -1, x: C.frogX, prevX: C.frogX, vx: 0, y: M.top - 120, prevY: M.top - 120, vy: 0, airHops: 1, rescue: false, hurtT: 0 });
  let ev = []; for (let i = 0; i < 120 && !of(ev, 'bounce').length; i++) { M.x = M.prevX = C.frogX + 10; T.x = T.prevX = C.frogX + 10 + 380; w.update(H); ev.push(...w.drainEvents()); }
  const types = ev.map(e => e.type);
  assert.ok(types.indexOf('land') >= 0 && types.indexOf('bounce') === types.indexOf('land') + 1, 'land then bounce');
  assert.strictEqual(of(ev, 'land')[0].score, 1);
  near(w.frog.vy, -c.mushV + c.gravity * H, c.gravity * H * 2, 'bounce speed');
  assert.ok(w.frog.aimed && w.frog.airHops === 1, 'aimed, double hop still available');
  steps(w, 6); assert.ok(M.squash > 0.2, 'cap squashed ' + M.squash);
  assert.strictEqual(w.stats.mushBounces, 1);
  ev = secs(w, 2.5);
  const l = of(ev, 'land')[0];
  assert.ok(l && l.id === T.id, 'the aimed bounce lands on the bed');
  assert.ok(M.squash < 0.05, 'cap springs back');
});

test('ice floe (pad): dips on landing and bobs back; Ember rides the sink', () => {
  const w = quiet('normal');
  w.hop(); secs(w, 1.2); w.drainEvents();
  const P = w.spawn('pad', C.frogX);
  w.plats = [P];
  Object.assign(w.frog, { onGround: false, plat: -1, y: P.top - 100, prevY: P.top - 100, vy: 300, airHops: 1 });
  let maxSink = 0, landed = false;
  for (let i = 0; i < 240; i++) { P.x = C.frogX; w.update(H); if (of(w.drainEvents(), 'land').length) landed = true; if (landed) { maxSink = Math.max(maxSink, P.sink); assert.ok(Math.abs(w.frog.y - P.top) < 1e-9, 'feet on the pad'); } }
  assert.ok(landed); assert.ok(maxSink > 4 && maxSink <= w.cfg.padSinkMax, 'dips ' + maxSink);
  secs(w, 3, () => { P.x = C.frogX; });
  near(P.sink, w.cfg.padRest, 1.2, 'settles at the resting dip');
  assert.ok(P.top < C.waterY, 'pad top stays above the water');
});

// ---------- splash / hearts / game over ----------
test('splash: costs one heart, not during the hurt blink; rescue boing lands on a platform', () => {
  const w = mk('normal', 4, { scrollSpeed: 220 });   // hand-placed scenario: pinned to the speed it was written for
  w.hop(); secs(w, 0.3); w.drainEvents();
  Object.assign(w.frog, { onGround: false, plat: -1, y: 470, prevY: 470, vy: 400, airHops: 2 });
  let ev = steps(w, 10);
  let sp = of(ev, 'splash'); assert.strictEqual(sp.length, 1); assert.strictEqual(sp[0].cost, true);
  assert.strictEqual(w.hearts, 2); assert.ok(w.frog.hurtT > 0 && w.frog.rescue && w.frog.state === 'splash'); assert.strictEqual(w.run, 0);
  assert.ok(w.frog.vy < -w.cfg.rescueV * 0.9);
  assert.strictEqual(w.hop(), false, 'taps are ignored during the rescue boing');
  // splash again while blinking: free
  Object.assign(w.frog, { y: 480, prevY: 480, vy: 400, vx: 0 });
  ev = steps(w, 10);
  sp = of(ev, 'splash'); assert.strictEqual(sp.length, 1); assert.strictEqual(sp[0].cost, false); assert.strictEqual(w.hearts, 2);
  ev = secs(w, 2.5);
  assert.ok(of(ev, 'land').length >= 1 && of(ev, 'splash').length === 0, 'the aimed rescue boing lands on a platform');
  assert.strictEqual(w.levelSplashes, 1, 'only costly splashes spoil a clean planet'); assert.strictEqual(w.stats.splashes, 2);
});

test('game over: last heart → lowHeart earlier, down (nap floe, sleep), then over + gameOver {score}', () => {
  const w = mk('normal', 6, { hearts: 2, maxHearts: 2, hurtTime: 0.05 });
  w.hop(); secs(w, 0.3); w.drainEvents();
  const dunk = () => { Object.assign(w.frog, { onGround: false, plat: -1, y: 480, prevY: 480, vy: 400, airHops: 2, rescue: false }); return steps(w, 8); };
  let ev = dunk();
  assert.strictEqual(of(ev, 'lowHeart').length, 1); assert.strictEqual(w.hearts, 1);
  secs(w, 0.2);
  ev = dunk();
  assert.strictEqual(w.hearts, 0); assert.strictEqual(of(ev, 'down').length, 1); assert.strictEqual(w.phase, 'down');
  assert.strictEqual(w.hop(), false);
  ev = secs(w, 5);
  assert.strictEqual(w.phase, 'over');
  const go = of(ev, 'gameOver'); assert.strictEqual(go.length, 1); assert.strictEqual(go[0].score, w.score);
  assert.ok(w.frog.onGround, 'asleep on the nap pad'); assert.strictEqual(w.frog.state, 'sleep');
  assert.strictEqual(w.scrollSpeed, 0);
  assert.strictEqual(of(ev, 'splash').filter(e => e.cost).length, 0);
});

// ---------- scoring ----------
test('scoring: note +1 with melody pitch (wraps), glowing night note +2, first landing +1 once, clean planet +5', () => {
  const w = quiet('normal', { levelLen: 4 }), c = w.cfg;
  w.hop(); secs(w, 1.2);
  let ev = w.drainEvents();
  const s0 = w.score;
  const pitches = [];
  for (let i = 0; i < c.melodyLen + 3; i++) {
    w.addNote(w.frog.x, w.frog.y - c.bodyY);
    ev = steps(w, 1);
    const n = of(ev, 'note'); assert.strictEqual(n.length, 1); assert.strictEqual(n[0].score, 1); pitches.push(n[0].pitch);
  }
  assert.deepStrictEqual(pitches.slice(0, 4), [0, 1, 2, 3]);
  assert.strictEqual(pitches[c.melodyLen], 0, 'melody wraps');
  assert.strictEqual(w.score, s0 + c.melodyLen + 3);
  assert.ok(of(ev, 'note').every(e => e.glow === false));
  // a note spawned while the light is below nightGlow glows and is worth 2 (it keeps its glow in daylight)
  w.day.light = c.nightGlow - 0.01; const gn = w.addNote(w.frog.x, w.frog.y - c.bodyY);
  assert.strictEqual(gn.glow, true);
  w.day.light = c.nightGlow + 0.01; assert.strictEqual(w.addNote(-5000, 100).glow, false);
  const s0b = w.score, nn = w.stats.nightNotes;
  ev = steps(w, 1);
  const gnE = of(ev, 'note'); assert.strictEqual(gnE.length, 1);
  assert.strictEqual(gnE[0].glow, true); assert.strictEqual(gnE[0].score, 2); assert.strictEqual(w.score, s0b + 2); assert.strictEqual(w.stats.nightNotes, nn + 1);
  // landing scores once per platform
  const P = w.spawn('pot', w.frog.x);
  const drop = () => { Object.assign(w.frog, { onGround: false, plat: -1, y: P.top - 50, prevY: P.top - 50, vy: 0, airHops: 1 }); P.x = w.frog.x; let e = []; for (let i = 0; i < 40 && !of(e, 'land').length; i++) { P.x = w.frog.x; w.update(H); e.push(...w.drainEvents()); } return of(e, 'land')[0]; };
  const s1 = w.score;
  assert.strictEqual(drop().score, 1); assert.strictEqual(w.score, s1 + 1);
  assert.strictEqual(drop().score, 0); assert.strictEqual(w.score, s1 + 1);
  // clean planet
  const s2 = w.score;
  ev = secs(w, 4, () => { P.x = w.frog.x; });
  const lu = of(ev, 'levelUp'); assert.strictEqual(lu.length, 1); assert.strictEqual(lu[0].clean, true);
  assert.strictEqual(w.score, s2 + 5); assert.strictEqual(w.stats.cleanLevels, 1); assert.strictEqual(w.melodyIdx, 0, 'new tune each planet');
});

test('hearts: one back every notesPerHeart notes (10 / 60 / 80), never above max', () => {
  for (const [d, n] of [['easy', 10], ['normal', 60], ['hard', 80]]) {
    const w = quiet(d), c = w.cfg;
    assert.strictEqual(c.notesPerHeart, n);
    w.hop(); secs(w, 1.2); w.drainEvents();
    w.hearts = 1;
    let got = 0;
    for (let i = 0; i < n * 2 + 1; i++) { w.addNote(w.frog.x, w.frog.y - c.bodyY); const e = steps(w, 1); got += of(e, 'heart').length; }
    assert.strictEqual(got, 2, d); assert.strictEqual(w.hearts, Math.min(3, w.maxHearts));
    w.hearts = w.maxHearts;
    for (let i = 0; i < n; i++) { w.addNote(w.frog.x, w.frog.y - c.bodyY); steps(w, 1); }
    assert.strictEqual(w.hearts, w.maxHearts);
  }
  assert.strictEqual(EAH.DIFFICULTY.easy.hearts, 5); assert.strictEqual(C.hearts, 3);
});

// ---------- generator ----------
const RUNS = {};
function runFor(d, seed) { const k = d + seed; return RUNS[k] || (RUNS[k] = generateRun(d, seed, 270)); }
const SEEDS = [1, 2, 3, 4];

test('generator: every gap is single-hop clearable in calm air with a tap window (sim); fallbacks are rare', () => {
  let pairs = 0, minWin = 1e9, fb = 0;
  for (const d of ['easy', 'normal', 'hard']) for (const seed of SEEDS) {
    const { w, plats } = runFor(d, seed), c = w.cfg;
    assert.ok(w.level >= 4, 'generated through all four planets');
    assert.ok(w.genFallbacks <= 2, d + '/' + seed + ' fallbacks ' + w.genFallbacks); fb += w.genFallbacks;
    for (const { P: B, A } of plats.values()) {
      if (!A || A.kind === 'mush') continue;
      const levels = [A.lvl === undefined ? 0 : A.lvl, B.lvl];
      const speeds = [...new Set(levels.map(l => w._speedFor(l)))];
      for (const sp of speeds) {
        // simulate a single hop from FROG_X, frame shifted so A's point p is under Ember
        const r = w.simulate({ x: c.frogX, y: A.baseTop, vx: 0, vy: -c.hopV, aimed: false }, { stopTop: B.baseTop, maxT: 3, speed: sp });
        assert.ok(r && r.cross, `${d}/${seed} ${A.kind}→${B.kind}: hop cannot reach the top`);
        const D = r.x - c.frogX + r.dist;          // relative reach
        const lo = Math.max(A.x - A.halfW, B.x - B.halfW - D), hi = Math.min(A.x + A.halfW, B.x + B.halfW - D);
        const winS = (hi - lo) / sp;
        const need = Math.min(B.win, 2 * A.halfW * 0.9 / sp);
        assert.ok(winS >= need * 0.95, `${d}/${seed} ${A.kind}→${B.kind} gap ${B.gap.toFixed(0)}: hop window ${winS.toFixed(3)} s < ${need}`);
        minWin = Math.min(minWin, winS);
        pairs++;
      }
      const rise = A.baseTop - B.baseTop;
      assert.ok(rise <= c.hopV * c.hopV / (2 * c.gravity) - c.riseMargin + 1e-6, 'rise ' + rise);
      assert.ok(B.gap >= c.gapMin - 1e-6 && B.gap <= c.gapMax + 1e-6, 'gap ' + B.gap);
      if (!B.calm) near(B.win, c.winCalm * (1 - c.winZoneStep * (B.lvl % 4)), 1e-9, 'window per planet');
    }
  }
  assert.ok(pairs > 2000, 'checked ' + pairs);
  console.log(`     (${pairs} gap checks, smallest hop window ${minWin.toFixed(3)} s, relaxed fallbacks ${fb})`);
});

test('generator: after a seal the aimed bounce can reach the next platform from anywhere on it', () => {
  let n = 0;
  for (const d of ['easy', 'normal', 'hard']) for (const seed of SEEDS) {
    const { w, plats } = runFor(d, seed), c = w.cfg;
    for (const { P: B, A } of plats.values()) {
      if (!A || A.kind !== 'mush') continue;
      assert.notStrictEqual(B.kind, 'mush');
      for (const p of [A.x - A.halfW, A.x, A.x + A.halfW]) {
        const ends = [-c.aimVxMax, c.aimVxMax].map(vx => {
          const r = w.simulate({ x: c.frogX, y: A.baseTop, vx, vy: -c.mushV, aimed: true }, { stopTop: B.baseTop, maxT: 4, speed: w._speedFor(A.lvl) });
          return r.x + r.dist - c.frogX + p;      // landing, in the frame where the seal point p is under Ember
        });
        assert.ok(ends[0] <= B.x + B.halfW - c.aimMargin && ends[1] >= B.x - B.halfW + c.aimMargin, `${d}/${seed} mush→${B.kind} p${(p - A.x).toFixed(0)}: aim range ${ends.map(e => (e - B.x).toFixed(0))}`);
        n++;
      }
    }
  }
  assert.ok(n > 50, 'checked ' + n);
});

test('generator: kinds per planet (moon low, glacier floes, aurora pillars/seals, star mix); first platform of each planet is a snowbank', () => {
  const cnt = [{}, {}, {}, {}];
  let firsts = 0;
  for (const seed of SEEDS) {
    const { plats } = runFor('normal', seed);
    for (const { P } of plats.values()) {
      if (P.lvl === undefined || P.start) continue;
      const z = P.lvl % 4; cnt[z][P.kind] = (cnt[z][P.kind] || 0) + 1;
      if (P.first) { firsts++; assert.strictEqual(P.kind, 'bed'); }
    }
  }
  assert.ok(firsts >= 12, 'first platforms ' + firsts);
  const share = (z, ks) => ks.reduce((a, k) => a + (cnt[z][k] || 0), 0) / Object.values(cnt[z]).reduce((a, b) => a + b, 0);
  assert.strictEqual(share(0, ['mush', 'pot', 'potTall']), 0, 'moon is low: ' + JSON.stringify(cnt[0]));
  assert.ok(share(1, ['pad']) > 0.35, 'glacier is mostly floes: ' + JSON.stringify(cnt[1]));
  assert.ok(share(2, ['pot', 'potTall', 'mush']) > 0.35, 'aurora: pillars + seals: ' + JSON.stringify(cnt[2]));
  assert.ok(Object.keys(cnt[3]).length >= 6, 'star mixes: ' + JSON.stringify(cnt[3]));
  for (let z = 0; z < 4; z++) assert.ok(share(z, ['bed']) < 0.55, 'not only snowbanks in zone ' + z + ': ' + JSON.stringify(cnt[z]));
});

test('generator: the first seconds are low and easy; deterministic per seed', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const w = mk(d, 9);
    const early = w.plats.filter(P => P.calm && !P.first && P.from !== undefined);
    assert.ok(early.length >= 1, d);
    for (const P of early) assert.ok(['bed', 'stone'].includes(P.kind), d + ' easy start kind ' + P.kind);
    assert.strictEqual(JSON.stringify(mk(d, 9).plats), JSON.stringify(w.plats));
  }
});

test('notes: on a reachable hop arc, above a platform, or high on a bounce; glow iff spawned in the night', () => {
  let n = 0, arc = 0, glow = 0;
  for (const d of ['easy', 'normal', 'hard']) for (const seed of SEEDS.slice(0, 2)) {
    const { w, notes } = runFor(d, seed), c = w.cfg, R = c.frogR + c.noteR + c.noteForgive - c.noteBobAmp;
    for (const { n: note, plats, light } of notes.values()) {
      const src = note.src; n++;
      assert.strictEqual(note.glow, light < c.nightGlow, 'glow flag vs light at spawn ' + light.toFixed(3));
      if (note.glow) glow++;
      const P = plats.find(q => q.id === (src.from !== undefined ? src.from : src.on));
      assert.ok(P, 'source platform exists');
      assert.ok(note.baseY < c.waterY - c.noteR && note.baseY > 20, 'in the play band ' + note.baseY);
      if (src.kind === 'arc') {
        arc++;
        let best = 1e9;
        w.simulate({ x: c.frogX, y: P.baseTop, vx: 0, vy: -c.hopV, aimed: false }, { maxT: 2, speed: w._speedFor(P.lvl === undefined ? 0 : P.lvl),
          onStep: (x, y, dist) => { const nx = note.x - (P.x + src.off - c.frogX) - dist, dx = nx - x, dy = note.baseY - (y - c.bodyY); best = Math.min(best, Math.hypot(dx, dy)); } });
        assert.ok(best <= R, `${d}/${seed} arc note misses the hop by ${best.toFixed(1)} px`);
      } else if (src.kind === 'above') {
        assert.ok(Math.abs(note.x - P.x) <= P.halfW && Math.abs(note.baseY - (P.baseTop - c.bodyY)) <= R, 'walk-through note');
      } else {
        assert.strictEqual(src.kind, 'bounce');
        assert.ok(note.baseY >= P.baseTop - src.apex - c.bodyY - R, 'below the bounce apex');
      }
    }
  }
  assert.ok(n > 300 && arc > 150, 'notes ' + n + ' arc ' + arc);
  assert.ok(glow > 0.15 * n && glow < 0.6 * n, 'glowing share ' + glow + '/' + n);
});

// ---------- day / night ----------
/** Light/sky trace over `planets` planets with Ember hanging: [{t, level, zone, levelT, light, phase, sunX, sunY, moonX, moonY, vis, dark}] + events */
function dayTrace(diff, planets, level) {
  const w = mk(diff, 8, { hearts: 1e9, maxHearts: 1e9 }, { level: level || 0 }), c = w.cfg;
  w.hop(); w.drainEvents();
  const tr = [], ev = []; let t = 0;
  const rec = () => { const d = w.day; tr.push({ t, level: w.level, zone: w.zone, levelT: w.levelT, light: d.light, phase: d.phase, cyc: d.cyc, sunX: d.sunX, sunY: d.sunY, moonX: d.moonX, moonY: d.moonY, vis: d.vis, dark: d.dark }); };
  rec();
  for (let i = 0; i < Math.round(c.levelLen * planets / H); i++) { hang(w); w.update(H); t += H; ev.push(...w.drainEvents()); rec(); }
  return { w, c, tr, ev };
}

test('day: smooth light, sky and dial everywhere (also across planet changes and the loop); dark and vis follow light', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const { c, tr } = dayTrace(d, 8.2);
    let dl = 0, dsun = 0, dmoon = 0, dcyc = 0;
    for (let i = 1; i < tr.length; i++) {
      const a = tr[i - 1], b = tr[i];
      dl = Math.max(dl, Math.abs(b.light - a.light));
      dsun = Math.max(dsun, Math.hypot(b.sunX - a.sunX, b.sunY - a.sunY) * (Math.max(a.sunY, b.sunY) < c.height ? 1 : 0));
      dmoon = Math.max(dmoon, Math.hypot(b.moonX - a.moonX, b.moonY - a.moonY) * (Math.max(a.moonY, b.moonY) < c.height ? 1 : 0));
      let dc = Math.abs(b.cyc - a.cyc); dc = Math.min(dc, 1 - dc); dcyc = Math.max(dcyc, dc);
    }
    assert.ok(dl < 0.004, d + ': light step ' + dl);            // ≤ 0.48 / s
    assert.ok(dsun < 6 && dmoon < 6, d + ': disc jump sun ' + dsun.toFixed(2) + ' moon ' + dmoon.toFixed(2));
    assert.ok(dcyc < 0.003, d + ': dial jump ' + dcyc);
    for (const s of tr) {
      assert.ok(s.light >= 0 && s.light <= 1);
      near(s.dark, c.darkMax * (1 - s.light), 1e-9, 'dark');
      near(s.vis, c.visNight + (c.visDay - c.visNight) * s.light, 1e-6, 'vis');
      assert.ok(s.cyc >= 0 && s.cyc < 1);
      for (const [x, y] of [[s.sunX, s.sunY], [s.moonX, s.moonY]]) {
        assert.ok(y >= c.skyTop - 1e-6, 'disc not above the arc top ' + y);
        if (y <= c.skyHorizon + 1e-6) assert.ok(x >= c.skyLeft - 1e-6 && x <= c.skyRight + 1e-6, 'visible disc inside the arc ' + x);
      }
    }
  }
});

test('day: per-planet curves (moon long day to dusk, glacier one turn, aurora two nights, star long night to dawn)', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const { w, c, tr } = dayTrace(d, 4.0);
    const z = k => tr.filter(s => s.zone === k && s.level === k);
    const mn = a => Math.min(...a.map(s => s.light)), mx = a => Math.max(...a.map(s => s.light));
    const nightRuns = a => { let n = 0, inN = false, len = 0, best = 0; for (const s of a) { const isN = s.light < c.nightGlow; if (isN && !inN) n++; inN = isN; len = isN ? len + H : 0; best = Math.max(best, len); } return { n, best }; };
    const moon = z(0), gl = z(1), au = z(2), st = z(3);
    // moon: starts in full day, never really dark on Easy/Normal, ends at dusk (falling light)
    assert.ok(moon[0].light > 0.95 && moon[0].phase === 'day', d + ' moon starts in daylight');
    if (d !== 'hard') assert.ok(mn(moon) >= 0.55, d + ' moon min light ' + mn(moon));
    const mEnd = moon[moon.length - 1];
    assert.strictEqual(mEnd.phase, 'dusk', d + ' moon ends at dusk');
    // glacier: one full turn = one night, also full day
    assert.strictEqual(nightRuns(gl).n, 1, d + ' glacier nights'); assert.ok(mn(gl) < 0.01 && mx(gl) > 0.99);
    near(w.cfg.levelLen / c.dayZone[1].len, 1, 0.05, 'glacier turns');
    // aurora: ≈1.5 turns: two nights
    assert.strictEqual(nightRuns(au).n, 2, d + ' aurora nights'); near(c.levelLen / c.dayZone[2].len, 1.5, 0.05, 'aurora turns');
    // star: starts at dusk, a long night (≥ 30 s), dawn at the end
    assert.ok(st.slice(Math.round(c.dayBlend / H)).every((s, i, a) => i === 0 || s.light <= a[i - 1].light + 1e-9 || s.levelT > 30), d + ' star light falls first');
    assert.strictEqual(nightRuns(st).n, 1); assert.ok(nightRuns(st).best >= 30, d + ' star night ' + nightRuns(st).best.toFixed(1) + ' s');
    const sEnd = st[st.length - 1];
    assert.ok(sEnd.phase === 'dawn' && sEnd.light > 0.4, d + ' star ends at dawn ' + sEnd.phase + ' ' + sEnd.light.toFixed(2));
    // raw curve helper agrees away from the blend
    const s30 = gl.find(s => s.levelT >= 30);
    near(w.dayAt(s30.levelT, 1).light, s30.light, 1e-9, 'dayAt = day.light outside the blend');
  }
  // sun is high at noon and off-screen at midnight; the moon the other way round
  const w = mk('normal', 1), c = w.cfg, noon = {}, mid = {};
  w._skyAt(1, (0.25 + 1 - c.dayZone[1].start) % 1 * c.dayZone[1].len, noon); w._skyAt(1, (0.75 - c.dayZone[1].start) * c.dayZone[1].len, mid);
  near(noon.sunY, c.skyTop, 1, 'noon sun at the top'); assert.ok(noon.moonY > c.height, 'moon down at noon');
  near(mid.moonY, c.skyTop, 1, 'midnight moon at the top'); assert.ok(mid.sunY > c.height, 'sun down at midnight');
});

test('day: phase events dusk → night → dawn → day with {phase, zone}; stats.nights counts nights', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const { w, ev, tr } = dayTrace(d, 8.2);
    const ph = ev.filter(e => ['dusk', 'night', 'dawn', 'day'].includes(e.type));
    assert.ok(ph.length >= 20, d + ' phase events ' + ph.length);
    const ok = { day: ['dusk'], dusk: ['night', 'dawn', 'day'], night: ['dawn', 'dusk'], dawn: ['day', 'dusk', 'night'] };
    let cur = tr[0].phase;
    for (const e of ph) {
      assert.strictEqual(e.phase, e.type); assert.ok(e.zone >= 0 && e.zone < 4);
      assert.ok(ok[cur].includes(e.type), d + ': ' + cur + ' → ' + e.type);
      cur = e.type;
    }
    assert.strictEqual(w.stats.nights, of(ph, 'night').length);
    // no flicker: phases last ≥ 1.5 s (the fast Aurora dusk is ≈ 2 s)
    let last = -1e9;
    const times = []; let p0 = tr[0].phase; for (const s of tr) { if (s.phase !== p0) { times.push(s.t); p0 = s.phase; } }
    for (const t of times) { assert.ok(t - last >= 1.5, d + ' phase lasted only ' + (t - last).toFixed(2) + ' s'); last = t; }
  }
});

test('fair reveal: vis / max scroll ≥ minReveal for every difficulty (loop cap), and the generator never needs to break it', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const w = mk(d, 1), c = w.cfg;
    const vmax = w.maxScrollSpeed();
    for (let L = 0; L < 40; L++) assert.ok(w._speedFor(L) <= vmax + 1e-9);
    assert.ok(c.visNight / vmax >= c.minReveal, `${d}: ${c.visNight} px / ${vmax.toFixed(0)} px/s = ${(c.visNight / vmax).toFixed(2)} s`);
    console.log(`     (${d}: night light ${c.visNight} px / max scroll ${vmax.toFixed(0)} px/s = ${(c.visNight / vmax).toFixed(2)} s)`);
  }
});

test('fair reveal (sim): every next platform is lit ≥ 1 s before the last tap that still reaches it, at loop 0 and the loop cap', () => {
  let pairs = 0, minLead = 1e9, nightPairs = 0;
  for (const d of ['easy', 'normal', 'hard']) for (const level of [0, 16]) for (const seed of [1, 2]) {
    const w = mk(d, seed, { hearts: 1e9, maxHearts: 1e9 }, { level }), c = w.cfg;
    w.hop(); w.drainEvents();
    const track = new Map(); let t = 0;
    const add = () => {
      for (const B of w.plats) {
        if (track.has(B.id) || B.from === undefined) continue;
        const A = w.platById(B.from);
        if (!A || A.kind === 'mush') { track.set(B.id, null); continue; }
        const sp = Math.max(w._speedFor(A.lvl), w._speedFor(B.lvl));
        const r = w.simulate({ x: c.frogX, y: A.baseTop, vx: 0, vy: -c.hopV, aimed: false }, { stopTop: B.baseTop, maxT: 3, speed: sp });
        const D = r.x - c.frogX + r.dist;
        const last = Math.min(A.x + A.halfW + c.footSlack + c.coyote * sp, B.x + B.halfW + c.footSlack - D) + w.scroll;   // land frame
        track.set(B.id, { B, left: B.x - B.halfW + w.scroll, last, tVis: -1, tNeed: -1, light: 1, ready: t === 0 });
      }
    };
    add();
    for (let i = 0; i < Math.round(250 / H); i++) {
      hang(w); w.update(H); t += H; w.drainEvents(); add();
      for (const T of track.values()) {
        if (!T || T.tNeed >= 0) continue;
        if (T.tVis < 0 && T.left - w.scroll <= w.frog.x + w.day.vis) T.tVis = T.ready ? -10 : t;   // seen on the ready screen: any time
        if (w.scroll + w.frog.x >= T.last) {
          T.tNeed = t; T.light = w.day.light;
          const lead = T.tNeed - T.tVis;
          assert.ok(T.tVis !== -1 && lead >= c.minReveal - 0.01, `${d}/L${level}/${seed} ${T.B.kind} gap ${T.B.gap.toFixed(0)} lit only ${lead.toFixed(3)} s before the last tap (light ${w.day.light.toFixed(2)})`);
          minLead = Math.min(minLead, lead); pairs++; if (T.light < c.nightGlow) nightPairs++;
        }
      }
    }
    assert.strictEqual(w.revealMiss, 0, d + ' reveal misses');
  }
  assert.ok(pairs > 1500 && nightPairs > 300, 'pairs ' + pairs + ' at night ' + nightPairs);
  console.log(`     (${pairs} platforms, ${nightPairs} at night; shortest lead ${minLead.toFixed(3)} s)`);
});

// ---------- planets ----------
test('planets: levelUp at levelLen, zone cycles, loop after 4 (faster), gotoLevel snaps the sky', () => {
  const w = mk('normal', 8, { hearts: 1e9, maxHearts: 1e9 }), c = w.cfg;
  w.hop(); w.drainEvents();
  const ups = []; let t = 0;
  for (let i = 0; i < 120 * (c.levelLen * 4 + 5); i++) {
    hang(w); w.update(H); t += H;
    for (const e of w.drainEvents()) if (e.type === 'levelUp') ups.push({ t, level: e.level, zone: e.zone });
  }
  assert.strictEqual(ups.length, 4);
  ups.forEach((u, i) => { near(u.t, c.levelLen * (i + 1), 1.5 * H); assert.strictEqual(u.zone, (i + 1) % 4); });
  assert.strictEqual(w.level, 4); assert.strictEqual(w.zone, 0); assert.strictEqual(w.loop, 1);
  assert.ok(w._speedFor(4) > w._speedFor(0) * 1.05, 'round 2 is faster');
  assert.strictEqual(w.zoneName, 'moon');
  w.gotoLevel(3);
  const e = w.drainEvents();
  assert.strictEqual(w.zone, 3); assert.ok(of(e, 'levelUp')[0].skip);
  near(w.day.light, w.dayAt(0, 3).light, 1e-9, 'sky snapped to the new planet');
  assert.strictEqual(of(e, 'dusk').length + of(e, 'night').length + of(e, 'day').length + of(e, 'dawn').length, 0, 'no phase event on a jump');
});

// ---------- weather ----------
const SPR = ['snow', 'drop', 'crystal', 'sparkle', 'glow', 'mist', 'star'];
test('weather: every zone, day and night keeps ≤ 260 particles with valid fields and the contract sprite names', () => {
  const wx = new EAH.Weather({ seed: 3 });
  for (let z = 0; z < 4; z++) {
    wx.setLevel(z);
    for (const light of [1, 0.5, 0]) {
      const day = { light };
      for (let i = 0; i < 180; i++) {
        if (i % 3 === 0) wx.splash(400, 488, 14);
        if (i % 5 === 0) wx.burst(['sparkle', 'drop', 'crystal', 'snow', 'glow'][i % 5 === 0 ? (i / 5) % 5 : 0], 300, 300, 12);
        if (i % 7 === 0) wx.flap(280, 400);
        wx.update(1 / 60, 220, day);
        assert.ok(wx.particles.length <= 260, 'cap ' + wx.particles.length);
      }
      for (const p of wx.particles) {
        for (const k of ['x', 'y', 'size', 'rot', 'alpha', 'flipX']) assert.ok(Number.isFinite(p[k]), k + ' ' + p.sprite);
        assert.ok(['back', 'mid', 'front'].includes(p.layer)); assert.ok(p.alpha >= 0 && p.alpha <= 1.0001);
        assert.ok(SPR.includes(p.sprite), p.sprite);
      }
    }
  }
  assert.deepStrictEqual([...EAH.Weather.SPRITES].sort(), [...SPR].sort());
  // every burst kind makes particles of its sprite family; unknown kinds make none
  for (const [k, sp] of [['sparkle', ['sparkle']], ['drop', ['drop']], ['crystal', ['crystal']], ['snow', ['snow']], ['glow', ['glow', 'star']]]) {
    const w2 = new EAH.Weather({ seed: 1 }); w2.particles.length = 0; w2.emitters = [];
    assert.strictEqual(w2.burst(k, 100, 100, 9), 9); assert.ok(w2.particles.every(p => sp.includes(p.sprite)), k);
    assert.strictEqual(w2.burst('wind', 100, 100, 5), 0);
  }
});

test('weather: zone character, snow sway + depth layers, glow motes only at night', () => {
  const mkW = (z, light) => { const w2 = new EAH.Weather({ seed: 1 }); w2.setLevel(z, { instant: true }); for (let i = 0; i < 240; i++) w2.update(1 / 60, 200, { light }); return w2; };
  const has = (w2, s, vis) => w2.particles.some(p => p.sprite === s && (!vis || p.alpha > 0.05));
  for (let z = 0; z < 4; z++) assert.ok(has(mkW(z, 1), 'snow'), 'snow in zone ' + z);
  assert.ok(has(mkW(1, 1), 'crystal'), 'glacier crystals');
  assert.ok(has(mkW(3, 1), 'mist'), 'star mist');
  for (const z of [2, 3]) {
    assert.ok(!has(mkW(z, 1), 'glow', true), 'no visible motes by day in zone ' + z);
    assert.ok(has(mkW(z, 0), 'glow', true), 'motes at night in zone ' + z);
  }
  assert.ok(!has(mkW(0, 0), 'glow'), 'no motes on the moon');
  // depth: far flakes smaller, slower, fainter than near ones
  const w0 = mkW(0, 1), fl = l => w0.particles.filter(p => p.sprite === 'snow' && p.layer === l && p.ambient);
  const avg = (a, k) => a.reduce((s, p) => s + p[k], 0) / a.length;
  const back = fl('back'), front = fl('front');
  assert.ok(back.length > 20 && front.length > 3);
  assert.ok(avg(back, 'size') < avg(front, 'size') && avg(back, 'vy') < avg(front, 'vy') && avg(back, 'a0') < avg(front, 'a0'), 'depth layers');
  // sway: a flake's x oscillates around its drifting base (no scroll)
  const w1 = new EAH.Weather({ seed: 4 }); w1.setLevel(0, { instant: true });
  const f = w1.particles.find(p => p.sprite === 'snow' && p.layer === 'mid' && p.y < 200);
  let lo = 1e9, hi = -1e9; const bx = f.bx;
  for (let i = 0; i < 300; i++) { w1.update(1 / 60, 0, 1); if (w1.particles.includes(f)) { lo = Math.min(lo, f.x - bx); hi = Math.max(hi, f.x - bx); } }
  assert.ok(hi > 4 && lo < -4 && hi - lo <= 2 * f.amp + 1e-6, 'sway ' + lo.toFixed(1) + '…' + hi.toFixed(1));
  assert.strictEqual(f.bx, bx, 'no drift without scroll');
});

test('weather: splash droplets + crystals arc up and fall back; flap puffs spread under the wings and fade', () => {
  const w4 = new EAH.Weather({ seed: 5 }); w4.setLevel(2, { instant: true });
  const before = w4.particles.length; w4.splash(500, 488, 12);
  const drops = w4.particles.slice(before);
  assert.ok(drops.every(p => p.vy < 0), 'droplets start upward');
  assert.ok(drops.some(p => p.sprite === 'crystal') && drops.some(p => p.sprite === 'drop'));
  for (let i = 0; i < 90; i++) w4.update(1 / 60, 0);
  assert.ok(drops.every(p => !w4.particles.includes(p)), 'droplets fall back into the water');
  const b2 = w4.particles.length; assert.ok(w4.flap(280, 400) >= 2);
  const puffs = w4.particles.slice(b2).filter(p => p.sprite === 'mist');
  assert.strictEqual(puffs.length, 2); assert.ok(puffs[0].x < 280 && puffs[1].x > 280 && puffs.every(p => p.vy > 0), 'one puff under each wing, pushed down');
  const s0 = puffs[0].size; w4.update(0.1, 0); assert.ok(puffs[0].size > s0, 'puff grows');
  for (let i = 0; i < 60; i++) w4.update(1 / 60, 0);
  assert.ok(puffs.every(p => !w4.particles.includes(p)), 'puffs fade away');
});

// ---------- bot + kids + speed ----------
test('bot: skill 1 survives 10 simulated minutes on Normal with (near) zero splashes', () => {
  for (const seed of [1, 2, 3]) {
    const r = playBot('normal', seed, 1, 600);
    assert.strictEqual(r.w.phase, 'playing', 'seed ' + seed + ' ended at ' + r.t.toFixed(1));
    assert.ok(r.w.level >= 9, 'levels ' + r.w.level);
    assert.ok(r.w.stats.splashes <= 1, 'seed ' + seed + ' splashes ' + r.w.stats.splashes);
    assert.ok(r.w.noteCount > 300, 'collects notes ' + r.w.noteCount);
    assert.ok(r.w.stats.mushBounces > 5 && r.w.stats.nights >= 8 && r.w.stats.nightNotes > 50, 'nights ' + r.w.stats.nights + ' night notes ' + r.w.stats.nightNotes);
  }
  for (const d of ['easy', 'hard']) { const r = playBot(d, 4, 1, 600); assert.ok(r.w.phase === 'playing' && r.w.stats.splashes <= 1, d + ' splashes ' + r.w.stats.splashes); }
});

test('bot: plays fair — below skill 1 it only reacts to platforms inside the light (day.vis ahead of Ember)', () => {
  for (const [skill, fair] of [[0.9, true], [1, false]]) {
    const w = mk('normal', 2, { hearts: 1e9, maxHearts: 1e9 }, { level: 3 });
    const bot = new EAH.Bot(w, { skill, seed: 3, startDelay: 0 });
    const sim = w.simulate.bind(w); let calls = 0, bad = 0, nightCalls = 0;
    w.simulate = (s, o) => { if (o.plats) { calls++; if (w.day.light < 0.1) nightCalls++; if (fair ? Math.abs(o.visX - (w.frog.x + w.day.vis)) > 1e-9 : o.visX !== undefined) bad++; } return sim(s, o); };
    for (let i = 0; i < 60 * 50; i++) { bot.step(1 / 60); w.update(1 / 60); }
    assert.ok(calls > 500 && nightCalls > 100, 'calls ' + calls + ' at night ' + nightCalls); assert.strictEqual(bad, 0, 'skill ' + skill);
  }
  // the limit matters: a platform past the light is invisible to the bot's planner
  const w = quiet('normal'); w.hop(); secs(w, 1.2); w.drainEvents();
  const far = w.spawn('bed', C.frogX + 700);
  const S = { x: w.frog.x, y: w.frog.y, vx: 0, vy: -w.cfg.hopV, aimed: false };
  assert.ok(w.simulate(S, { plats: true, maxT: 3, speed: 800, exclude: w.frog.plat }).plat === far, 'reachable when seen');
  assert.ok(!w.simulate(S, { plats: true, maxT: 3, speed: 800, exclude: w.frog.plat, visX: w.frog.x + 300 }).plat, 'not planned when outside the light');
});

test('bot: title-demo skill 0.85 plays a long clean demo on Easy; skill 0.3 is clumsy', () => {
  const r = playBot('easy', 4, 0.85, 120);
  assert.ok(r.w.phase === 'playing' && r.w.stats.hops > 60 && r.w.stats.splashes <= 2, 'demo splashes ' + r.w.stats.splashes);
  let spl = 0; for (const s of [1, 2, 3]) spl += playBot('normal', s, 0.3, 240).w.stats.splashes;
  assert.ok(spl >= 3, 'skill 0.3 splashes ' + spl);
});

test('kids: on Easy planet 1, a child tapping anywhere from 0.34 s early to 0.04 s late never splashes', () => {
  let total = 0;
  for (let seed = 1; seed <= 25; seed++) {
    const w = mk('easy', seed); const r = new EAH.RNG(seed * 31);
    w.hop(); let plat = -1, tap = 0;
    while (w.level === 0 && w.phase === 'playing') {
      const p = w.frog;
      if (p.onGround) {
        if (p.plat !== plat) { plat = p.plat; tap = r.range(-0.04, 0.34); }
        const P = w.platById(p.plat);
        if ((P.x + P.halfW + w.cfg.footSlack - p.x) / w.scrollSpeed < tap) w.hop();
      } else if (p.airHops === 0 && tap < 1e8 && w.cfg.coyote - w.coyoteT >= -tap) { w.hop(); tap = 1e9; }
      w.update(1 / 60);
      total += of(w.drainEvents(), 'splash').length;
    }
  }
  assert.strictEqual(total, 0, 'splashes ' + total);
});

test('speed: 10 minutes of world simulated in about 2 s', () => {
  const t0 = Date.now();
  const w = mk('normal', 21, { hearts: 1e9, maxHearts: 1e9 });
  let t = 0;
  w.hop();
  while (t < 600) {
    const P = w.frog.onGround && w.platById(w.frog.plat);
    if (P && P.x + P.halfW - w.frog.x < 30) w.hop();
    w.update(1 / 60); t += 1 / 60; w.drainEvents();
  }
  const ms = Date.now() - t0;
  assert.ok(w.level >= 9, 'level ' + w.level);
  assert.ok(ms < 2000, 'world: ' + ms + ' ms');
  const t1 = Date.now();
  playBot('normal', 3, 1, 600);
  const ms2 = Date.now() - t1;
  assert.ok(ms2 < 4000, 'world + bot: ' + ms2 + ' ms');
  console.log('     (world 10 min: ' + ms + ' ms; with bot: ' + ms2 + ' ms)');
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
  const N = 8, CAP = 600;
  console.log(`\nbot sweep (${N} seeds, ${CAP} s cap):`);
  for (const diff of ['easy', 'normal', 'hard']) for (const skill of [0.3, 0.5, 0.7, 0.85, 1]) {
    const surv = [], lv = [], sp = [];
    for (let s = 1; s <= N; s++) { const r = playBot(diff, s, skill, CAP); surv.push(r.t); lv.push(r.w.level); sp.push(r.w.stats.splashes); }
    const med = a => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };
    console.log(`  ${diff.padEnd(6)} skill ${String(skill).padEnd(4)}: median survival ${med(surv).toFixed(0).padStart(3)} s, median chapters ${med(lv)}, median splashes ${med(sp)}`);
  }
}
const ran = only ? tests.filter(t => t.name.includes(only)).length : tests.length;
console.log(`\n${ran - fail}/${ran} passed`);
process.exit(fail ? 1 : 0);
