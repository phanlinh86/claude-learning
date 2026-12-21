#!/usr/bin/env node
// Tilly's Firefly Tower — headless unit tests for rng / world / weather / bot.
// Run from projects/daily-game/otter-castle-pop:   node tests/unit/run.js [filter]
'use strict';
const assert = require('assert');
const { load } = require('./load');

const TFT = load();
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
const H = 1 / 120;
const J = v => JSON.parse(JSON.stringify(v));
const deq = (a, b, m) => assert.deepStrictEqual(J(a), J(b), (m ? m + ': ' : '') + JSON.stringify(a) + ' vs ' + JSON.stringify(b));
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, (m || '') + ' got ' + a + ' want ' + b + ' ±' + tol);
const C = TFT.CONFIG;

// ---------- helpers ----------
function world(seed, cfg, level) {
  const w = new TFT.World({ seed: seed || 1, config: Object.assign({ introDelay: 0 }, cfg) });
  if (level) w.startLevel(level);
  w.update(H * 2);
  assert.strictEqual(w.state, 'playing');
  w.drainEvents();
  return w;
}
function quiet(w) { w._nextSpawn = 1e9; w._nextPumpkin = 1e9; w._magnetAt = 1e9; w.items.length = 0; }   // no spawns
function run(w, seconds, dt, each) {
  dt = dt || 1 / 60;
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) { if (each && each(i) === false) return; w.update(dt); }
}
// a rising bubble at (x, y) with velocity (vx, vy)
function bubbleAt(w, x, y, kind, vx, vy) {
  const n0 = w.items.length;
  w._spawnBubble();
  const it = w.items[w.items.length - 1];
  assert.ok(w.items.length === n0 + 1, 'spawned');
  it.kind = kind || 'firefly';
  it.state = 'rise'; it.t = 1; it.alpha = 1; it.r = it._R;
  it.x = it._px = x; it.y = it._py = y; it.vx = vx || 0; it.vy = vy === undefined ? -it._vR : vy;
  w.vents.forEach(v => { v.cool = 0; });
  return it;
}
function pumpkinAt(w, x, y, vy) {
  const it = w._newPumpkin(x);
  it._A = 0; it._bx = x; it.x = it._px = x; it.y = it._py = y; it.vy = vy === undefined ? 190 : vy;
  w._predictLand(it);
  w.items.push(it);
  return it;
}
function hold(w, x) { const s = w.otter; s.x = s._px = s.board.x = x; s.vx = 0; w.setMove(0); w.setTarget(x); }
function types(evts) { return evts.map(e => e.type); }
function playGame(seed, diff, skill, maxS, stopLevel) {
  const w = new TFT.World({ seed, config: TFT.DIFFICULTY[diff || 'normal'] });
  const bot = new TFT.Bot(w, { skill, seed: seed * 3 + 1 });
  let t = 0; maxS = maxS || 1200;
  const seen = {};
  while (w.state !== 'dead' && t < maxS && !(stopLevel !== undefined && w.level >= stopLevel)) {
    bot.step(1 / 60); w.update(1 / 60); for (const e of w.drainEvents()) seen[e.type] = (seen[e.type] || 0) + 1; t += 1 / 60;
  }
  bot.step(1 / 60);
  return { w, t, bot, seen };
}

// ---------- RNG ----------
test('rng: deterministic, in range, same API as the sister games', () => {
  const a = new TFT.RNG(42), b = new TFT.RNG(42), c = new TFT.RNG(43);
  const sa = [], sb = [], sc = [];
  for (let i = 0; i < 500; i++) { sa.push(a.next()); sb.push(b.next()); sc.push(c.next()); }
  deq(sa, sb); assert.notDeepStrictEqual(sa, sc);
  assert.ok(sa.every(v => v >= 0 && v < 1));
  for (const k of ['range', 'int', 'pick', 'chance', 'sign', 'gauss', 'fork']) assert.strictEqual(typeof a[k], 'function', k);
});

// ---------- contract ----------
test('world: initial state and every DESIGN §5.1 field / method', () => {
  const w = new TFT.World({ seed: 5 });
  assert.strictEqual(w.state, 'ready');
  deq(TFT.ZONES, ['cellar', 'banquet', 'clock', 'belfry']);
  for (const m of ['reset', 'startLevel', 'levelInfo', 'setMove', 'setTarget', 'setPlayRange', 'action', 'update', 'drainEvents', 'snapshot']) assert.strictEqual(typeof w[m], 'function', m);
  for (const k of ['state', 'level', 'zone', 'lap', 'time', 'levelTime', 'score', 'hearts', 'heartsMax', 'combo', 'mult', 'bestCombo', 'chain', 'bestChain',
    'box', 'boxTarget', 'popsTotal', 'fireflies', 'airPops', 'skyPops', 'bonks', 'escaped', 'magnets', 'magnet', 'vents', 'otter', 'items', 'cfg', '_acc']) assert.ok(k in w, k);
  deq(w.magnet, { t: 0, dur: 7, r: 300 }); assert.strictEqual(w.magnets, 0);
  deq([C.magnetFirst, C.magnetEvery, C.magnetDur, C.magnetR, C.magnetAccel], [12, [22, 28], 7, 300, 520]);
  assert.ok(C.magnetSink > 0 && C.magnetSink <= 0.25, 'magnetSink is small ' + C.magnetSink);
  assert.strictEqual(typeof w.giveMagnet, 'function'); assert.strictEqual(typeof w.bubbleTrack, 'function');
  deq(w.snapshot().magnet, { t: 0, dur: 7 }); assert.strictEqual(w.snapshot().magnets, 0);
  for (const k of ['x', 'y', 'vx', 'vy', 'air', 'lift', 'tilt', 'face', 'frame', 'spin', 'curl', 'invuln', 'squash', 'board', 'wheel', '_px', '_py']) assert.ok(k in w.otter, 'otter.' + k);
  for (const k of ['x', 'y', 'rot', '_px', '_py']) assert.ok(k in w.otter.board, 'board.' + k);
  deq([w.level, w.zone, w.lap, w.score, w.hearts, w.heartsMax, w.combo, w.mult, w.box, w.boxTarget], [0, 0, 0, 0, 3, 3, 0, 1, 0, C.boxTargets[0]]);
  deq([w.otter.x, w.otter.y, w.otter.lift, w.otter.face, w.otter.frame, w.otter.air, w.otter.board.y], [480, 446, 0, 1, 'skate', false, 484]);
  deq(types(w.drainEvents()), ['start', 'zone']);
  const c = w.cfg;
  deq([c.step, c.floorY, c.otterRestY, c.escapeY, c.puffTime, c.lengthK, c.heartsMax], [1 / 120, 492, 446, 60, 0.8, 1, 3]);
  assert.ok(w.vents.length === 3 && w.vents.every(v => 'x' in v && 'puff' in v && 'cool' in v));
  const info = w.levelInfo(5);
  for (const k of ['zone', 'lap', 'boxTarget', 'vents']) assert.ok(k in info, 'levelInfo.' + k);
  deq([info.zone, info.lap], [1, 1]);
});

test('config: DIFFICULTY overrides + lengthK scale the box (and main.js post-scaling is skipped)', () => {
  const e = new TFT.World({ config: TFT.DIFFICULTY.easy }), hd = new TFT.World({ config: TFT.DIFFICULTY.hard });
  deq([e.hearts, e.boxTarget, e.cfg.puffTime, e.cfg.magnetDur, e.magnet.dur, hd.boxTarget, hd.cfg.magnetDur, hd.magnet.dur], [5, 14, 1.1, 9, 9, 26, 6, 6]);
  const L = new TFT.World({ config: Object.assign({}, TFT.DIFFICULTY.normal, { lengthK: 1.4 }) });
  assert.strictEqual(L.boxTarget, Math.round(C.boxTargets[0] * 1.4));
  assert.strictEqual(L._lenLevel, 0, 'marks the level so the sister main.js applyLength() is a no-op');
  L.startLevel(3); assert.strictEqual(L.boxTarget, Math.round(C.boxTargets[3] * 1.4)); assert.strictEqual(L._lenLevel, 3);
  const S = new TFT.World({ config: { lengthK: 0.1 } });
  assert.strictEqual(S.boxTarget, C.boxMin);
  const N = new TFT.World({});
  assert.strictEqual(N._lenLevel, undefined, 'no lengthK in config: main.js may scale it');
  N.jarTarget = 7; assert.strictEqual(N.boxTarget, 7, 'jar/jarTarget alias');
  assert.notStrictEqual(TFT.CONFIG.heartsMax, 5, 'overrides never mutate CONFIG');
});

// ---------- determinism ----------
test('determinism: same seed + inputs → same snapshot; any dt partition', () => {
  const play = (dtFn) => {
    const w = new TFT.World({ seed: 77 });
    const bot = new TFT.Bot(w, { skill: 0.7, seed: 3 });
    let t = 0, k = 0;
    while (t < 90) { const dt = dtFn(k++); bot.step(dt); w.update(dt); w.drainEvents(); t += dt; }
    return w.snapshot();
  };
  deq(play(() => 1 / 60), play(() => 1 / 60));
  // no input: the sub-stepping makes the result independent of the frame partition
  const a = new TFT.World({ seed: 9 }), b = new TFT.World({ seed: 9 });
  for (let i = 0; i < 60 * 40; i++) a.update(1 / 60);
  for (let i = 0; i < 20 * 40; i++) { b.update(1 / 30); b.update(1 / 60); }
  deq(a.snapshot(), b.snapshot());
  assert.ok(a.spawned > 10);
});

// ---------- skating ----------
test('skating: accel to 380 px/s, ~0.25 s coast, precise pointer-follow, air control ×0.6', () => {
  const w = world(1); quiet(w); hold(w, 200); w.setTarget(null);
  w.setMove(1); run(w, 0.15, H); const v15 = w.otter.vx; run(w, 0.5, H);
  near(w.otter.vx, 380, 0.01, 'max speed'); assert.ok(v15 > 200 && v15 < 330, 'eases in ' + v15);
  w.setMove(0); const x0 = w.otter.x; let t = 0;
  while (w.otter.vx > 0) { w.update(H); t += H; }
  near(t, 0.25, 0.03, 'coast time'); near(w.otter.x - x0, 48, 8, 'coast distance');
  // pointer follow: stops within 4 px, overshoot < 6 px
  for (const [from, to] of [[200, 700], [700, 150], [480, 520]]) {
    hold(w, from); w.setTarget(to); let over = 0;
    run(w, 3, H, () => { over = Math.max(over, (w.otter.x - to) * Math.sign(to - from)); });
    near(w.otter.x, to, 4, 'follow'); assert.ok(over < 6, 'overshoot ' + over);
    assert.strictEqual(Math.abs(w.otter.vx) < 1, true);
  }
  // tilt leans into the motion (max 0.2) and face follows with a dead zone
  hold(w, 200); w.setTarget(null); w.setMove(1); run(w, 1, H);
  assert.ok(w.otter.tilt > 0.15 && w.otter.tilt <= 0.2 + 1e-9 && w.otter.face === 1);
  w.setMove(-1); run(w, 1, H); assert.ok(w.otter.face === -1 && w.otter.tilt < -0.15);
  // the wheels roll distance / 5 px
  const wh = w.otter.wheel, xx = w.otter.x; run(w, 0.5, H); near(w.otter.wheel - wh, (w.otter.x - xx) / 5, 1e-6);
  // air control: slower speed change in the air
  hold(w, 300); w.setTarget(null); w.setMove(0); w.action(); w.setMove(1); run(w, 0.1, H); const airV = w.otter.vx;
  run(w, 2, H); hold(w, 300); w.setTarget(null); w.setMove(1); run(w, 0.1, H);
  near(airV / w.otter.vx, 0.6, 0.05, 'air control');
  // 'push' frame alternates with 'skate' while accelerating on the floor
  hold(w, 100); w.setTarget(null); w.setMove(1); const frames = new Set();
  run(w, 0.4, H, () => { frames.add(w.otter.frame); });
  assert.ok(frames.has('push') && frames.has('skate'), [...frames].join());
});

// ---------- jump ----------
test('jump: floaty arc apex ≈ 200 px, air ≈ 1.4 s, curl → ball, board kick-flip, land squash', () => {
  const w = world(2); quiet(w); hold(w, 480);
  assert.strictEqual(w.action(), true);
  deq(types(w.drainEvents()), ['jump']);
  let apex = 0, t = 0, ballAt = null, maxRot = 0, landed = null;
  while (t < 3 && landed === null) {
    w.update(H); t += H;
    apex = Math.max(apex, w.otter.lift);
    if (ballAt === null && w.otter.frame === 'ball') ballAt = t;
    maxRot = Math.max(maxRot, Math.abs(w.otter.board.rot));
    for (const e of w.drainEvents()) if (e.type === 'land') landed = { t, e };
  }
  near(apex, 200, 2, 'apex'); near(landed.t, 1.4, 0.03, 'air time');
  assert.ok(ballAt > C.curlDelay && ballAt < 0.3, 'curls into a ball ' + ballAt);
  assert.ok(maxRot > 3, 'kick-flip ' + maxRot);
  assert.ok(landed.e.vy > 500, 'land vy');
  assert.strictEqual(w.otter.air, false); assert.strictEqual(w.otter.y, 446);
  assert.ok(w.otter.squash > 0.5, 'landing squash');
  near(w.otter.board.rot, w.otter.tilt, 1e-9, 'board flat at landing'); assert.strictEqual(w.otter.board.y, 484);
  assert.ok(w.otter.spin !== 0 || w.otter.curl < 0.02);
  run(w, 0.5, H); assert.strictEqual(w.otter.curl, 0); assert.strictEqual(w.otter.frame, 'skate');
  // spin follows the facing direction
  w.setTarget(null); w.setMove(-1); run(w, 0.3, H); w.action(); const sp0 = w.otter.spin; run(w, 0.4, H);
  assert.ok(w.otter.spin < sp0, 'spins left when facing left');
  // jump buffer: a press 0.1 s before landing jumps on touch-down; 0.2 s is too early
  run(w, 3, H); w.drainEvents();
  const pressBefore = (dt) => {
    hold(w, 480); w.action(); w.drainEvents();
    while (true) { const tl = (446 - w.otter.y) > 0 && w.otter.vy > 0 ? w.otter.vy : 0; if (tl && (446 - w.otter.y) < w.otter.vy * dt) break; w.update(H); }
    w.action(); let jumps = 0; run(w, 0.4, H, () => { for (const e of w.drainEvents()) if (e.type === 'jump') jumps++; });
    run(w, 3, H); w.drainEvents(); return jumps;
  };
  // landing recovery: a press right on touch-down waits landLag (0.1 s), then jumps
  hold(w, 480); w.action(); run(w, 1.45, H); assert.strictEqual(w.otter.air, false); w.drainEvents();
  assert.strictEqual(w.action(), false, 'board still settling');
  let jt = null; const tl0 = w.time; run(w, 0.3, H, () => { for (const e of w.drainEvents()) if (e.type === 'jump' && jt === null) jt = w.time - tl0; });
  assert.ok(jt !== null && jt <= C.landLag + 0.02, 'fires after the lag ' + jt);
  run(w, 3, H); w.drainEvents();
  assert.strictEqual(pressBefore(0.1), 1, 'buffered');
  assert.strictEqual(pressBefore(0.2), 0, 'too early');
  // soft ceiling: chained bounces never fly him above y 110
  hold(w, 480); w.action(); let minY = 1e9;
  run(w, 4, H, () => { if (w.otter.air && w.otter.vy > -C.popBounce) w.otter.vy = -C.popBounce; minY = Math.min(minY, w.otter.y); });
  assert.ok(minY >= C.ceilY - 1e-9, 'ceiling ' + minY);
});

// ---------- popping ----------
test('pop: hit radius, tiers, points, ground pop vs air pop', () => {
  const w = world(3); quiet(w); hold(w, 480);
  const R = C.bubbleR + C.otterR;
  bubbleAt(w, 480 + R + 2, 446, 'firefly', 0, 0); w.update(H);
  assert.ok(!types(w.drainEvents()).includes('pop'), 'just outside');
  w.items.length = 0;
  bubbleAt(w, 480 + R - 2, 446, 'firefly', 0, 0); w.update(H);
  let ev = w.drainEvents().filter(e => e.type === 'pop');
  assert.strictEqual(ev.length, 1);
  deq([ev[0].tier, ev[0].points, ev[0].combo, ev[0].mult, ev[0].chain, ev[0].air, w.box, w.score], [1, 10, 1, 1, 0, false, 1, 10]);
  for (const k of ['id', 'x', 'y', 'kind', 'color', 'tier', 'points', 'combo', 'mult', 'chain', 'air']) assert.ok(k in ev[0], 'pop.' + k);
  assert.strictEqual(w.otter.frame, 'happy');
  assert.strictEqual(w._tier(361), 1); assert.strictEqual(w._tier(360), 2); assert.strictEqual(w._tier(241), 2); assert.strictEqual(w._tier(240), 3);
  // pumpkins never pop bubbles
  w.items.length = 0; const b = bubbleAt(w, 300, 300, 'firefly', 0, 0); pumpkinAt(w, 300, 300, 0); w.update(H);
  assert.strictEqual(b.state, 'rise');
  // popped bubble fades and is removed
  w.items.length = 0; const p = bubbleAt(w, 480, 440, 'firefly', 0, 0); w.update(H); assert.strictEqual(p.state, 'pop');
  run(w, C.popTime + 0.05, H); assert.ok(!w.items.includes(p));
});

test('air chain: each air pop bounces (vy ≤ −400), chain bonus points, chain event, reset on landing', () => {
  const w = world(4); quiet(w); hold(w, 480); w.action(); run(w, 0.5, H); w.drainEvents();
  assert.ok(w.otter.air && w.otter.vy > -400);
  const s = w.otter;
  bubbleAt(w, s.x, s.y - 20, 'firefly', 0, 0); w.update(H);
  let ev = w.drainEvents();
  let pop = ev.find(e => e.type === 'pop');
  assert.ok(pop.air && pop.chain === 1 && w.otter.vy <= -400 + C.gravity * H + 1e-6, 'bounce ' + w.otter.vy);
  assert.strictEqual(pop.points, 10 * pop.tier);
  assert.ok(!types(ev).includes('chain'));
  run(w, 0.1, H); w.drainEvents();
  bubbleAt(w, s.x, s.y - 20, 'firefly', 0, 0); w.update(H);
  ev = w.drainEvents(); pop = ev.find(e => e.type === 'pop');
  deq([pop.chain, pop.points], [2, 10 * pop.tier * pop.mult + 10]);
  const ch = ev.find(e => e.type === 'chain'); assert.ok(ch && ch.n === 2);
  bubbleAt(w, s.x, s.y - 20, 'firefly', 0, 0); w.update(H);
  pop = w.drainEvents().find(e => e.type === 'pop'); assert.strictEqual(pop.points, 10 * pop.tier * pop.mult + 20);
  deq([w.chain, w.bestChain, w.airPops], [3, 3, 3]);
  assert.ok(w.skyPops >= 0);
  run(w, 3, H); assert.strictEqual(w.otter.air, false); assert.strictEqual(w.chain, 0); assert.strictEqual(w.bestChain, 3);
  // a ground pop never counts as a chain
  bubbleAt(w, s.x, 440, 'firefly', 0, 0); w.update(H);
  pop = w.drainEvents().find(e => e.type === 'pop'); deq([pop.chain, pop.air], [0, false]);
});

test('streak: ×2 at 8, ×3 at 20 (multup); a firefly escape resets it, a magnet escape does not', () => {
  const w = world(5); quiet(w); w.boxTarget = 999; hold(w, 480);
  const ups = [];
  for (let i = 1; i <= 21; i++) {
    bubbleAt(w, 480, 440, 'firefly', 0, 0); w.update(H);
    for (const e of w.drainEvents()) if (e.type === 'multup') ups.push([i, e.mult]);
    if (i === 7) assert.strictEqual(w.mult, 1);
  }
  deq(ups, [[8, 2], [20, 3]]); deq([w.combo, w.mult, w.bestCombo], [21, 3, 21]);
  w.items.length = 0; w.drainEvents();
  bubbleAt(w, 200, C.escapeY + 1, 'magnet', 0, -80); run(w, 0.1, H);
  const me = w.drainEvents().find(e => e.type === 'escape');
  assert.ok(me && me.kind === 'magnet', 'magnet escape event'); deq([w.combo, w.mult, w.escaped], [21, 3, 0]);
  w.items.length = 0;
  bubbleAt(w, 200, C.escapeY + 1, 'firefly', 0, -80); run(w, 0.1, H);
  const ev = w.drainEvents().filter(e => e.type === 'escape');
  assert.strictEqual(ev.length, 1); assert.strictEqual(ev[0].combo, 21);
  deq([w.combo, w.mult, w.escaped], [0, 1, 1]);
  // the escaping bubble rises + fades, then is removed
  const it = w.items.find(i => i.state === 'escape'); const y0 = it.y;
  run(w, 0.25, H); assert.ok(it.y < y0 && it.alpha < 0.6 && it.alpha > 0);
  run(w, 0.4, H); assert.ok(!w.items.includes(it));
});

// ---------- bubbles ----------
test('bubbles: puff telegraph → emerge at (vent.x, 470), buoyant rise to terminal speed, sway, repulsion', () => {
  const w = world(6); quiet(w); hold(w, 60);
  w._nextSpawn = 0; w.update(H); w._nextSpawn = 1e9;
  let ev = w.drainEvents(); const puff = ev.find(e => e.type === 'puff'); assert.ok(puff);
  const it = w.items[0], v = w.vents[it.vent];
  hold(w, v.x < 480 ? 900 : 60); w.setTarget(null);        // far away: don't pop it
  deq([it.state, it.x, it.y], ['puff', v.x, 470]);
  run(w, 0.4, H); near(v.puff, 0.5, 0.03, 'vent glow');
  let em = null; run(w, 0.5, H, () => { for (const e of w.drainEvents()) if (e.type === 'emerge') em = e; });
  assert.ok(em && em.id === it.id && it.state === 'rise');
  run(w, 2.5, H);
  near(it.vy, -C.rise[0], 1.5, 'terminal rise');
  // ≈ 6 s from the vent to the escape line on cellar
  let tEsc = 0; const t0 = w.time;
  run(w, 10, H, () => { if (!tEsc && it.state === 'escape') tEsc = w.time - t0 + 3.4 - 0.8; });
  assert.ok(tEsc > 5.4 && tEsc < 7.2, 'rise time ' + tEsc);
  // closed-form prediction (bot) matches the integrator
  w.items.length = 0; const b = bubbleAt(w, 400, 460, 'firefly', 15, -45); b._sw = 1.1;
  const pr = w.bubbleAt(b, 2); run(w, 2, H);
  near(b.x, pr.x, 1.5, 'x'); near(b.y, pr.y, 1.5, 'y');
  // two bubbles pushed together separate softly (never overlapping more than 30 %)
  w.items.length = 0;
  const a1 = bubbleAt(w, 500, 300, 'firefly', 0, -65), a2 = bubbleAt(w, 505, 302, 'firefly', 0, -65);
  w.update(H); assert.ok(a1.squish > 0.5 && a2.squish > 0.5, 'bumped films squish');
  let minD = 1e9;
  run(w, 1, H, (i) => { if (i > 0) minD = Math.min(minD, Math.hypot(a1.x - a2.x, a1.y - a2.y)); });
  assert.ok(Math.hypot(a1.x - a2.x, a1.y - a2.y) > 0.95 * (a1.r + a2.r), 'separated');
  assert.ok(minD >= 0.7 * 60 - 1, 'overlap ' + minD);
  // walls: a bubble drifting out of the play range is bounced softly back
  w.items.length = 0; const wb = bubbleAt(w, 880, 400, 'firefly', 120, -60);
  let maxX = 0; run(w, 2, H, () => { maxX = Math.max(maxX, wb.x); });
  assert.ok(maxX < C.xMax + C.wallPad + 22 && wb.x < C.xMax + C.wallPad + 5, 'wall ' + maxX + ' ' + wb.x);
});

// ---------- magnet (the twist) ----------
const fs = require('fs'), pathM = require('path');
function ring(w, pts) { return pts.map(([x, y]) => bubbleAt(w, x, y, 'firefly')); }
test('magnet: popping a magnet bubble → magnet event {dur,x,y}, 7 s, streak +1, jar unchanged; Easy 9 s, Hard 6 s', () => {
  const w = world(7); quiet(w); hold(w, 480); w.combo = 3;
  const m = bubbleAt(w, 480, 440, 'magnet', 0, 0); w.update(H);
  const ev = w.drainEvents(), me = ev.find(e => e.type === 'magnet'), pop = ev.find(e => e.type === 'pop');
  assert.ok(me && pop && pop.kind === 'magnet', 'magnet + pop events');
  deq([me.dur, typeof me.x, typeof me.y], [7, 'number', 'number']); near(me.x, m.x, 1e-9); near(me.y, m.y, 1e-9);
  assert.ok(w.magnet.t > 6.9); deq([w.magnet.dur, w.magnet.r, w.magnets, w.box, w.fireflies, w.combo], [7, 300, 1, 0, 0, 4]);
  assert.strictEqual(pop.points, 10, 'scores like a low pop');
  let end = null; run(w, 7.2, H, () => { for (const e of w.drainEvents()) if (e.type === 'magnetend') end = w.magnet.t; });
  deq([end, w.magnet.t], [0, 0]);
  for (const [d, dur] of [['easy', 9], ['hard', 6]]) {
    const q = world(8, TFT.DIFFICULTY[d]); quiet(q); hold(q, 480); bubbleAt(q, 480, 440, 'magnet', 0, 0); q.update(H);
    assert.strictEqual(q.drainEvents().find(e => e.type === 'magnet').dur, dur, d);
  }
});

test('magnet: pull curves bubbles in smoothly — all reach her, bounded speed, slow arrival, no orbit / overshoot', () => {
  const pts = [[200, 440], [480, 200], [300, 300], [760, 460], [620, 400], [350, 220]];
  // (a) with popping: every bubble in the field reaches Tilly well inside the magnet time
  for (const [x, y] of pts) {
    const w = world(20); quiet(w); hold(w, 480);
    const b = bubbleAt(w, x, y, 'firefly'); w.giveMagnet(); w.drainEvents();
    let t = 0, vMax = 0, popped = null, prevD = Math.hypot(b.x - 480, b.y - 446), closing = 0;
    while (t < 7 && b.state === 'rise') {
      const vx = b.vx, vy = b.vy, d0 = Math.hypot(b.x - 480, b.y - 446);
      w.update(H); t += H;
      if (b.state === 'rise') { vMax = Math.max(vMax, Math.hypot(b.vx, b.vy)); closing = (prevD - Math.hypot(b.x - 480, b.y - 446)) / H; prevD = Math.hypot(b.x - 480, b.y - 446); }
      else popped = { t, vx, vy, d0 };
    }
    assert.ok(popped && popped.t < 4, `(${x},${y}) reaches her ${popped && popped.t}`);
    assert.ok(vMax <= C.magnetMaxV + 1e-6, 'speed cap ' + vMax);
    assert.ok(closing <= C.magnetArriveV + C.magnetArriveK * 4 + C.swayA + 2, `(${x},${y}) arrives slowly ${closing}`);
  }
  // (b) popping disabled: the bubble settles INTO her — once at touching distance it never swings back out, no orbit
  for (const [x, y] of pts) {
    const w = world(21); quiet(w); hold(w, 480); w._pop = function () {};
    const b = bubbleAt(w, x, y, 'firefly'); w.giveMagnet();
    const reach = b._R + C.otterR; let touched = false, outAfter = 0, ang = 0, prevA = Math.atan2(b.y - 446, b.x - 480);
    run(w, 6.5, H, () => {
      const d = Math.hypot(b.x - 480, b.y - 446);
      if (d < reach) touched = true; else if (touched) outAfter = Math.max(outAfter, d - reach);
      const a = Math.atan2(b.y - 446, b.x - 480); let da = a - prevA; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
      if (d > 25) ang += da; prevA = a;
    });
    assert.ok(touched && outAfter < 3, `(${x},${y}) overshoot ${outAfter}`);
    assert.ok(Math.abs(ang) < Math.PI * 0.75, `(${x},${y}) no orbit: swept ${ang.toFixed(2)} rad`);
  }
  // (c) outside the radius nothing changes (same path as the closed form); pumpkins are never pulled
  const w = world(22); quiet(w); hold(w, 100);
  const far = bubbleAt(w, 800, 450, 'firefly', 0, -60); far._sw = 0.3; const pk = pumpkinAt(w, 300, 100, 100);
  const pr = w.bubbleAt(far, 1.5), pp = w.pumpkinAt(pk, 1.5); w.giveMagnet(); run(w, 1.5, H);
  near(far.x, pr.x, 1.5, 'far x'); near(far.y, pr.y, 1.5, 'far y'); near(pk.x, pp.x, 0.5, 'pumpkin x'); near(pk.y, pp.y, 1, 'pumpkin y');
  // (d) the pull follows her CURRENT centre into the air: a bubble beside a jumping Tilly rises faster than it would
  const wa = world(23); quiet(wa); hold(wa, 480);
  const ba = bubbleAt(wa, 640, 330, 'firefly', 0, -65), bb = bubbleAt(wa, 640, 330, 'firefly', 0, -65);
  wa.items.splice(wa.items.indexOf(bb), 1);
  wa.giveMagnet(); const wb = world(23); quiet(wb); hold(wb, 480); const bc = bubbleAt(wb, 640, 330, 'firefly', 0, -65); wb.giveMagnet();
  wa.action(); run(wa, 0.6, H); run(wb, 0.6, H);
  assert.ok(wa.otter.air && ba.y < bc.y - 15, 'pulled up toward her in the air ' + ba.y.toFixed(1) + ' vs ' + bc.y.toFixed(1));
});

test('magnet: bubbleTrack (bot prediction) matches the integrator with the pull on', () => {
  const w = world(24); quiet(w); hold(w, 480);
  const b = bubbleAt(w, 260, 420, 'firefly', 10, -60); w.giveMagnet(); w._pop = function () {};
  const tr = w.bubbleTrack(b, 2, 1 / 30);
  run(w, 2, H);
  const n = tr.xs.length - 1; near(b.x, tr.xs[n], 6, 'track x'); near(b.y, tr.ys[n], 6, 'track y');
  // without the magnet the track is the closed form
  const w2 = world(25); quiet(w2); const b2 = bubbleAt(w2, 300, 450, 'firefly', 12, -45);
  const t2 = w2.bubbleTrack(b2, 2, 1 / 30), cf = w2.bubbleAt(b2, 2);
  near(t2.xs[t2.xs.length - 1], cf.x, 2, 'x'); near(t2.ys[t2.ys.length - 1], cf.y, 2, 'y');
});

test('magnet: schedule — first ≈ 12 s of play, then every 22–28 s, never two alive, never while active, not near a full jar', () => {
  for (const seed of [1, 2, 3]) {
    const w = new TFT.World({ seed, config: { introDelay: 0, boxTargets: [999, 999, 999, 999] } });
    w._nextPumpkin = 1e9;
    const puffs = []; let maxAlive = 0, whileOn = 0, s = 0;
    while (w.time < 130) {
      s += 1 / 60; w.setTarget(480 + 300 * Math.sin(s * 0.5)); w.update(1 / 60);
      if (w.state === 'dead') break;
      for (const e of w.drainEvents()) if (e.type === 'puff' && e.kind === 'magnet') { puffs.push(w._playClock); if (w.magnet.t > 0) whileOn++; }
      maxAlive = Math.max(maxAlive, w.items.filter(i => i.kind === 'magnet' && (i.state === 'rise' || i.state === 'puff')).length);
      w._nextPumpkin = 1e9;
    }
    assert.ok(puffs.length >= 3, 'seed ' + seed + ' magnets ' + puffs.length);
    assert.ok(puffs[0] >= 12 && puffs[0] < 15, 'first magnet ' + puffs[0]);   // the next bubble after 12 s of play
    for (let k = 1; k < puffs.length; k++) assert.ok(puffs[k] - puffs[k - 1] >= 22 - 1e-6, 'gap ' + (puffs[k] - puffs[k - 1]));
    deq([maxAlive, whileOn], [1, 0], 'never two / never while on');
  }
  // a magnet already on blocks it; a jar 3 short of full blocks it
  const w = world(26); w._magnetAt = 0; w._playClock = 50; w.giveMagnet(); w._magnetAt = 0;
  for (let i = 0; i < 20; i++) w._spawnBubble(), w.vents.forEach(v => { v.cool = 0; }), w.items.forEach(it => { if (it.state === 'puff') it.state = 'rise'; });
  assert.ok(!w.items.some(i => i.kind === 'magnet'), 'not while active');
  const w2 = world(27); w2.items.length = 0; w2._magnetAt = 0; w2.box = w2.boxTarget - 3; w2._spawnBubble();
  assert.strictEqual(w2.items[0].kind, 'firefly', 'not when the jar is nearly full');
  w2.box = w2.boxTarget - 4; w2.vents.forEach(v => { v.cool = 0; }); w2.items[0].state = 'rise'; w2._spawnBubble();
  assert.strictEqual(w2.items[1].kind, 'magnet');
});

test('magnet: giveMagnet(); ends at level clear (magnetend), does not carry to the next floor; reset() clears it', () => {
  const w = world(28); quiet(w); hold(w, 480);
  const m = w.giveMagnet(); const ev = w.drainEvents();
  assert.ok(m === w.magnet && w.magnet.t === 7 && w.magnets === 1);
  const me = ev.find(e => e.type === 'magnet'); assert.ok(me && me.dur === 7); near(me.x, 480, 1e-9); near(me.y, 446, 1e-9);
  run(w, 1, H); near(w.magnet.t, 6, 0.02);
  assert.strictEqual(w.snapshot().magnet.t, 6);
  w.box = w.boxTarget - 1; bubbleAt(w, 480, 440, 'firefly', 0, 0);
  let endAt = null; run(w, 1.2, H, () => { for (const e of w.drainEvents()) if (e.type === 'magnetend') endAt = w.state; });
  deq([endAt, w.magnet.t, w.state], ['cleared', 0, 'cleared']);
  run(w, C.clearTime + 0.1, H); assert.strictEqual(w.level, 1); assert.strictEqual(w.magnet.t, 0);
  w.giveMagnet(); w.startLevel(5); assert.strictEqual(w.magnet.t, 0, 'level change ends it');
  w.giveMagnet(); w.reset(); deq([w.magnet.t, w.magnets, w.magnet.dur], [0, 0, 7]);
});

test('no shield remnants: state, config, events, source', () => {
  const w = new TFT.World({ seed: 1 });
  for (const k of Object.keys(w)) assert.ok(!/shield/i.test(k), 'world.' + k);
  for (const k of Object.keys(C)) assert.ok(!/shield/i.test(k), 'CONFIG.' + k);
  for (const d in TFT.DIFFICULTY) for (const k of Object.keys(TFT.DIFFICULTY[d])) assert.ok(!/shield/i.test(k), d + '.' + k);
  assert.ok(!('shield' in w.snapshot()) && !('shieldsEarned' in w.snapshot()));
  for (const f of ['world.js', 'bot.js', 'weather.js', 'rng.js']) {
    const src = fs.readFileSync(pathM.join(__dirname, '..', '..', 'game', 'js', f), 'utf8');
    assert.ok(!/shield/i.test(src), f + ' mentions the shield');
  }
});

// ---------- pumpkins ----------
test('pumpkins: telegraphed, slow fall (≥ 1.3 s to the hero band), always a gap, Easy never aims at her; tumble, squash, roll, fade', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    let n = 0, minTE = 1e9, viol = 0, near60 = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const w = new TFT.World({ seed, config: TFT.DIFFICULTY[diff] });
      w.startLevel(3); let t = 0, ph = 0;
      while (t < 150) {
        ph += 1 / 60; w.setTarget(480 + 360 * Math.sin(ph * 0.4)); w.update(1 / 60); t += 1 / 60;
        if (w.state === 'dead') { w.hearts = 3; w.state = 'playing'; }
        for (const e of w.drainEvents()) if (e.type === 'pumpkinwarn') {
          n++;
          const it = w.items.find(i => i.id === e.id);
          minTE = Math.min(minTE, it.te - w.time);
          const p = w.otter.x + C.pumpkinLead * w.otter.vx;
          if (Math.abs(it.lx - Math.max(w.cfg.xMin, Math.min(w.cfg.xMax, p))) < C.pumpkinAvoid) near60++;
          for (const o of w.items) if (o !== it && o.kind === 'pumpkin' && o.state === 'fall' && !o.harmless) {
            if (it.te - C.pumpkinSepT < o.lt && o.te - C.pumpkinSepT < it.lt && Math.abs(o.lx - it.lx) < C.pumpkinSep) viol++;
          }
        }
      }
    }
    assert.ok(n > 20, diff + ' pumpkins ' + n);
    assert.ok(minTE >= C.pumpkinDodgeT, diff + ' fall time to the hero band ' + minTE);
    assert.strictEqual(viol, 0, diff + ' trap pairs');
    if (diff === 'easy') assert.strictEqual(near60, 0, 'easy aims away');
  }
  // cellar of loop 1: no pumpkins in the first 20 s
  const w = new TFT.World({ seed: 3 }); let first = null;
  while (w.time < 60 && first === null) { w.update(1 / 60); for (const e of w.drainEvents()) if (e.type === 'pumpkinwarn') first = w._pebClock; }
  assert.ok(first >= 20, 'cellar grace ' + first);
  // predicted landing x (shadow ring) matches the fall, terminal ≈ 190 px/s, the ring grows
  const w2 = world(9, {}, 2); quiet(w2); hold(w2, 100);
  w2._nextPumpkin = 0; w2._pebClock = 0; w2.update(H); w2._nextPumpkin = 1e9;
  const pb = w2.items.find(i => i.kind === 'pumpkin'); const lx = pb.lx; let sh0 = pb.shadow, landEv = null, vMax = 0;
  run(w2, 5, H, () => { vMax = Math.max(vMax, pb.vy); for (const e of w2.drainEvents()) if (e.type === 'pumpkinland') landEv = e; });
  assert.ok(landEv); near(landEv.x, lx, 1.5, 'landing x'); near(vMax, 190, 8, 'terminal');
  assert.ok(sh0 < 0.1);
  assert.ok(!w2.items.includes(pb), 'rolls and fades away');
  // tumble: a slow end-over-end spin; landing squash (squish 1 → 0), a short roll, fade
  const w3 = world(9, {}, 2); quiet(w3); hold(w3, 100);
  const pk = pumpkinAt(w3, 600, 380, 190); pk.spin = 0.8;
  assert.ok(Math.abs(pk.spin) >= C.pumpkinSpinMin && Math.abs(pk.spin) <= C.pumpkinSpinMax);
  const r0 = pk.rot, t0 = w3.time; let landT = null, x0 = null, sqMax = 0;
  run(w3, 2, H, () => {
    if (pk.state === 'land' && landT === null) { landT = w3.time; x0 = pk.x; near(pk.rot - r0, 0.8 * (landT - t0), 0.03, 'slow end-over-end spin'); }
    if (pk.state === 'land') sqMax = Math.max(sqMax, pk.squish);
    if (landT !== null && w3.time - landT > 0.3 && w3.time - landT < 0.32) { assert.ok(pk.squish < 0.25 && pk.squish > 0, 'squash decays ' + pk.squish); assert.ok(pk.alpha < 1 && pk.alpha > 0.4, 'fading ' + pk.alpha); }
    if (landT !== null && w3.time - landT > 0.6 && w3.time - landT < 0.62) { const roll = Math.abs(pk.x - x0); assert.ok(roll > 5 && roll < 25, 'short roll ' + roll); }
  });
  assert.ok(landT !== null && sqMax > 0.95, 'squash on landing ' + sqMax);
  assert.ok(!w3.items.includes(pk), 'gone after landTime');
  for (let i = 0; i < 40; i++) { const p = w3._newPumpkin(300); assert.ok(Math.abs(p.spin) >= C.pumpkinSpinMin - 1e-9 && Math.abs(p.spin) <= C.pumpkinSpinMax + 1e-9, 'spin ' + p.spin); }
});

test('pumpkins: deep.js fairness oracle — no unavoidable bonk (0.45 s reaction) for a kid on Hard', () => {
  const D = require('../sim/deep');
  let probed = 0, unav = 0;
  for (const seed of [1001, 8920]) {
    const r = D.runGame({ model: 'kid4', diff: 'hard', seed, cap: 3, probe: 1, overrides: null });
    probed += r.probed; unav += r.unavoid[0];
  }
  assert.ok(probed >= 3, 'bonks probed ' + probed);
  assert.strictEqual(unav, 0, 'unavoidable bonks');
});

test('bonk: −1 heart, streak reset, invuln 1.5 s (no double bonk), knock-back, bonk frame, dead at 0', () => {
  const w = world(10); quiet(w); hold(w, 480); w.combo = 9; w.mult = 2;
  pumpkinAt(w, 480, 446 - 30, 190); w.update(H);
  let ev = w.drainEvents(); const b = ev.find(e => e.type === 'bonk');
  assert.ok(b); deq([b.hearts, w.hearts, w.combo, w.mult, w.bonks], [2, 2, 0, 1, 1]);
  for (const k of ['x', 'y', 'hearts']) assert.ok(k in b);
  near(w.otter.invuln, 1.5, 0.02); assert.strictEqual(w.otter.frame, 'bonk'); assert.ok(Math.abs(w.otter.vx) > 100, 'knock-back');
  pumpkinAt(w, w.otter.x, 446 - 20, 190); run(w, 0.3, H);
  assert.strictEqual(w.hearts, 2, 'invulnerable');
  run(w, 0.4, H); assert.notStrictEqual(w.otter.frame, 'bonk');
  run(w, 1.2, H); w.items.length = 0; hold(w, 480);
  pumpkinAt(w, 480, 416, 190); w.update(H); pumpkinAt(w, 480, 416, 190);
  assert.strictEqual(w.hearts, 1);
  w.otter.invuln = 0; w.update(H);
  ev = w.drainEvents();
  assert.ok(types(ev).includes('dead')); assert.strictEqual(w.state, 'dead'); assert.strictEqual(w.otter.frame, 'bonk');
  assert.strictEqual(w.action(), false, 'no jumping when dead');
  // a pumpkin far to the side never bonks
  const w3 = world(11); quiet(w3); hold(w3, 480); pumpkinAt(w3, 480 + C.pumpkinR + C.otterR * C.pumpkinHitK + 3, 446, 190); w3.update(H);
  assert.strictEqual(w3.hearts, 3);
});

// ---------- box, levels ----------
test('box: full → boxfull, spawns stop, 1 s grace, cleared (bonus hearts × 100, heal), next zone', () => {
  const w = world(12); hold(w, 480);
  run(w, 3, 1 / 60); w.drainEvents();
  w.box = w.boxTarget - 1; w.hearts = 2;
  bubbleAt(w, 480, 440, 'firefly', 0, 0); pumpkinAt(w, 100, 100, 190);
  w._nextSpawn = 0; w.update(H);
  let ev = w.drainEvents();
  assert.ok(types(ev).includes('boxfull'));
  assert.ok(!w.items.some(i => i.state === 'puff'), 'puffing bubbles cancelled');
  assert.ok(w.items.filter(i => i.kind === 'pumpkin').every(i => i.harmless), 'pumpkins fade');
  const n0 = w.spawned; run(w, 0.9, H); assert.strictEqual(w.spawned, n0, 'no spawns'); assert.strictEqual(w.state, 'playing');
  // bubbles are still poppable in the grace second, but the box stays full
  bubbleAt(w, 480, 440, 'firefly', 0, 0); w.update(H); assert.ok(types(w.drainEvents()).includes('pop')); assert.strictEqual(w.box, w.boxTarget);
  const score0 = w.score;
  run(w, 0.2, H); ev = w.drainEvents();
  const cl = ev.find(e => e.type === 'cleared'); assert.ok(cl);
  deq([cl.bonus, cl.level, w.state, w.score - score0], [200, 0, 'cleared', 200]);
  assert.strictEqual(w.hearts, 3, 'heal on the first loop');
  run(w, 2.3, H); ev = w.drainEvents();
  const z = ev.find(e => e.type === 'zone'); assert.ok(z); deq([z.zone, z.level, w.level, w.zone, w.box, w.boxTarget], [1, 1, 1, 1, 0, C.boxTargets[1]]);
  assert.ok(types(ev).indexOf('zone') < types(ev).indexOf('go'), 'ready → go');
  assert.strictEqual(w.vents.length, C.vents[1]);
});

test('zones: cycle cellar → banquet → clock → belfry → cellar (lap 2), harder each loop, capped', () => {
  const w = new TFT.World({ seed: 1 });
  const zs = [];
  for (let i = 0; i < 9; i++) { w.startLevel(i); zs.push([w.zone, w.lap]); }
  deq(zs, [[0, 0], [1, 0], [2, 0], [3, 0], [0, 1], [1, 1], [2, 1], [3, 1], [0, 2]]);
  const L = i => w.levelInfo(i);
  near(L(0).rise, 65, 1e-9); near(L(3).rise, 95, 1e-9); near(L(4).rise, 65 * 1.06, 1e-9); near(L(40).rise, 65 * C.riseCap, 1e-9);
  assert.ok(L(0).spawnGap > L(3).spawnGap && L(4).spawnGap < L(0).spawnGap && L(80).spawnGap >= C.gapMin);
  assert.ok(L(1).pumpkinGap > L(2).pumpkinGap && L(5).pumpkinGap < L(1).pumpkinGap && L(80).pumpkinGap >= C.pumpkinGap[1] / C.pumpkinCap - 1e-9);
  deq([L(0).pumpkinDelay, L(1).pumpkinDelay, L(4).pumpkinDelay], [20, 4, 4]);
  deq([0, 1, 2, 3].map(i => L(i).vents), C.vents);
  // vents: inside the play range, ≥ 120 px apart
  for (let i = 0; i < 40; i++) {
    w.startLevel(i); const xs = w.vents.map(v => v.x);
    assert.ok(xs.every(x => x >= C.xMin + C.ventMargin - 1e-9 && x <= C.xMax - C.ventMargin + 1e-9));
    for (let k = 1; k < xs.length; k++) assert.ok(xs[k] - xs[k - 1] >= C.ventGap - 1e-9);
  }
});

test('setPlayRange: re-places vents inside it, clamps Tilly, bubbles and pumpkins', () => {
  const w = world(13, {}, 3); hold(w, 880);
  w._nextSpawn = 0; w.update(H); w._nextSpawn = 1e9;
  const b = bubbleAt(w, 850, 300, 'firefly', 0, -60), p = pumpkinAt(w, 860, 100, 100);
  w.setPlayRange(250, 710);
  const c = w.cfg;
  deq([c.xMin, c.xMax, w.otter.x], [250, 710, 710]);
  assert.ok(w.vents.length >= 3 && w.vents.every(v => v.x >= 250 + c.ventMargin - 1e-9 && v.x <= 710 - c.ventMargin + 1e-9), JSON.stringify(w.vents));
  for (let k = 1; k < w.vents.length; k++) assert.ok(w.vents[k].x - w.vents[k - 1].x >= 89.9);
  const puff = w.items.find(i => i.state === 'puff'); assert.strictEqual(puff.x, w.vents[puff.vent].x, 'puff follows its vent');
  assert.ok(b.x <= 710 + c.wallPad && p._bx <= 700 && p.lx <= 712);
  w.setPlayRange(-100, 2000); deq([c.xMin, c.xMax], [20, 940]);
  w.setPlayRange(470, 490); deq([c.xMin, c.xMax], [360, 600]);   // never narrower than 240 px
  assert.ok(w.vents.length >= 2);
  // spawning only uses the new vents
  const w2 = world(14); w2.setPlayRange(300, 660); let bad = 0;
  run(w2, 30, 1 / 60, () => { for (const e of w2.drainEvents()) if (e.type === 'puff' && (e.x < 300 || e.x > 660)) bad++; });
  assert.strictEqual(bad, 0);
});

// ---------- level 1 for a small kid ----------
test('cellar (Normal) is winnable by just skating to the vents with a 0.5 s reaction (no jumps)', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const w = new TFT.World({ seed, config: TFT.DIFFICULTY.normal });
    const q = []; let t = 0, cleared = null;
    while (t < 150 && cleared === null && w.state !== 'dead') {
      // decide now, act 0.5 s later: go to the lowest visible bubble / puffing vent nearest to him
      let best = null;
      for (const it of w.items) if (it.kind !== 'pumpkin' && (it.state === 'puff' || (it.state === 'rise' && it.y > 400))) {
        const d = Math.abs(it.x - w.otter.x); if (!best || d < best.d) best = { x: it.x, d };
      }
      q.push({ at: t + 0.5, x: best ? best.x : null });
      while (q.length && q[0].at <= t) { const d = q.shift(); if (d.x !== null) w.setTarget(d.x); }
      w.update(1 / 60); t += 1 / 60;
      for (const e of w.drainEvents()) if (e.type === 'cleared') cleared = t;
    }
    assert.ok(cleared !== null && cleared < 110, 'seed ' + seed + ' cleared ' + cleared + ' hearts ' + w.hearts);
  }
});

// ---------- weather ----------
test('weather: every zone, bounded particles (< 180) under stress, droplets inherit bubble velocity, deterministic', () => {
  const wx = new TFT.Weather({ seed: 3 });
  const w = new TFT.World({ seed: 2 });
  for (const z of [0, 1, 2, 3]) {
    wx.setZone(z);
    let max = 0;
    for (let i = 0; i < 600; i++) {
      w.otter.vx = 380; w.otter.air = false;
      if (i % 5 === 0) for (const k of ['pop', 'sparkle', 'dust', 'star', 'spark', 'confetti', 'crumb', 'twinkle']) wx.burst(k, 480, 300, 12);
      wx.wheels(480, 490, 380);
      wx.update(1 / 60, { otter: w.otter, world: w });
      max = Math.max(max, wx.particles.length);
    }
    assert.ok(max < 180, 'zone ' + z + ' max ' + max);
    for (const p of wx.particles) {
      for (const k of ['sprite', 'x', 'y', 'size', 'rot', 'flipX', 'alpha', 'layer']) assert.ok(k in p, k);
      assert.ok(p.layer === 'back' || p.layer === 'front');
      assert.ok(TFT.Weather.SPRITES.includes(p.sprite), p.sprite);
      assert.ok(p.alpha >= 0 && p.alpha <= 1 && isFinite(p.x) && isFinite(p.y));
    }
  }
  // steady state of each zone (no fx) and the belfry glow
  for (const z of [0, 1, 2, 3]) {
    const q = new TFT.Weather({ seed: 1, zone: z }); for (let i = 0; i < 600; i++) q.update(1 / 60);
    const st = q.stats(); assert.ok(st.total >= q.fullCount(z) - 2 && st.total <= q.fullCount(z) + 3, 'zone ' + z + ' ' + st.total);
  }
  const belfry = new TFT.Weather({ zone: 3 }); belfry.update(0.1); assert.ok(belfry.ambient.glow > 0.9 && 'tint' in belfry.ambient);
  deq([0, 1, 2, 3].map(z => { const q = new TFT.Weather({ zone: z }); q.update(0.1); return +q.ambient.glow.toFixed(3); }), [0.3, 0.2, 0.4, 1]);
  // shooting stars at belfry
  const ns = new TFT.Weather({ zone: 3, seed: 4 }); let shoot = 0;
  for (let i = 0; i < 60 * 20; i++) { ns.update(1 / 60); shoot = Math.max(shoot, ns.particles.filter(p => p.sprite === 'shoot').length); }
  assert.ok(shoot >= 1);
  // season sprites
  const spritesOf = (z, secs) => { const q = new TFT.Weather({ zone: z, seed: 6 }); const seen = new Set();
    for (let i = 0; i < 60 * secs; i++) { q.update(1 / 60); for (const p of q.particles) seen.add(p.sprite); } return seen; };
  const sp0 = spritesOf(0, 8), sp1 = spritesOf(1, 12), sp2 = spritesOf(2, 4), sp3 = spritesOf(3, 4);
  assert.ok(sp0.has('fluff') && sp0.has('drip') && sp0.has('mote'), 'cellar ' + [...sp0]);
  assert.ok(sp1.has('sparkle') && sp1.has('mote') && sp1.has('bird'), 'banquet ' + [...sp1]);
  assert.ok(sp2.has('leaf') && sp2.has('mote') && !sp2.has('flake'), 'clock ' + [...sp2]);
  assert.ok(!sp0.has('flake') && !sp1.has('flake') && !sp0.has('leaf'), 'snow only in the belfry, feathers only in the attic');
  assert.ok(sp3.has('flake') && sp3.has('twinkle') && sp3.has('mote'), 'belfry ' + [...sp3]);
  // banquet glints stay high under the chandelier (y 60–200); bats glide left → right across the top
  const su = new TFT.Weather({ zone: 1, seed: 9 }); let birdOK = true, birds = 0;
  for (let i = 0; i < 60 * 20; i++) { su.update(1 / 60);
    for (const p of su.particles) {
      if (p.sprite === 'sparkle') assert.ok(p.y >= 60 && p.y <= 200, 'glint y ' + p.y);
      if (p.sprite === 'bird') { birds++; if (!(p.vx > 0 && p.y > 60 && p.y < 210 && 'flap' in p)) birdOK = false; }
    } }
  assert.ok(birds > 0 && birdOK, 'birds');
  // clock feathers tumble: rotation swings with the sway, the fall speed varies through the swing
  const au = new TFT.Weather({ zone: 2, seed: 4 }); const leaf = au.particles.find(p => p.sprite === 'leaf' && p.landed === 0);
  let rMin = 1e9, rMax = -1e9, vyMin = 1e9, vyMax = -1e9, prevY = leaf.y, xs = new Set();
  for (let i = 0; i < 120 && leaf.landed === 0; i++) {
    au.update(1 / 60); rMin = Math.min(rMin, leaf.rot); rMax = Math.max(rMax, leaf.rot);
    if (leaf.landed === 0) { const vy = (leaf.y - prevY) * 60; vyMin = Math.min(vyMin, vy); vyMax = Math.max(vyMax, vy); }
    prevY = leaf.y; xs.add(Math.round(leaf.x));
  }
  assert.ok(rMax - rMin > 0.8, 'leaf rotation swings ' + (rMax - rMin));
  assert.ok(vyMax > 2 * vyMin && vyMin > 0, 'flutter speed ' + vyMin + '..' + vyMax);
  assert.ok(xs.size > 10, 'sways sideways');
  // belfry snow: two depth layers (far: small + slow, near: big + fast)
  const wi = new TFT.Weather({ zone: 3, seed: 2 }); for (let i = 0; i < 120; i++) wi.update(1 / 60);
  const fl = wi.particles.filter(p => p.sprite === 'flake');
  const far = fl.filter(p => p.depth === 0.5), nearF = fl.filter(p => p.depth === 1);
  assert.ok(far.length >= 30 && nearF.length >= 5, 'two depths ' + far.length + '/' + nearF.length);
  const avg = (a, f) => a.reduce((s, p) => s + f(p), 0) / a.length;
  assert.ok(avg(far, p => p.size0) * 1.6 < avg(nearF, p => p.size0), 'near flakes are bigger');
  assert.ok(avg(far, p => p.vt) * 2 < avg(nearF, p => p.vt), 'near flakes are faster');
  assert.ok(far.every(p => p.layer === 'back') && nearF.every(p => p.layer === 'front'));
  // magnet sparks: an outward ring from radius r; pumpkin seeds are cream and bounce on the floor
  const sk = new TFT.Weather({ seed: 3 }); sk.particles.length = 0; sk._nFx = 0;
  sk.burst('spark', 400, 300, 16, { r: 48 });
  const sps = sk.particles.filter(p => p.sprite === 'spark'); assert.strictEqual(sps.length, 16);
  for (const p of sps) { near(Math.hypot(p.x - 400, p.y - 300), 48, 1e-6, 'ring'); assert.ok((p.x - 400) * p.vx + (p.y - 300) * p.vy > 0, 'outward'); }
  sk.burst('crumb', 400, 480, 8);
  const seeds = sk.particles.filter(p => p.sprite === 'crumb'); assert.strictEqual(seeds.length, 8);
  assert.ok(seeds.every(p => /^#(f|e)/.test(p.color) && p.floorY === 492 && p.bounce > 0), 'cream seeds bounce');
  // droplets: inherit the bubble's velocity (via opts or looked up from the world)
  const d1 = new TFT.Weather({ seed: 5 }); d1.particles.length = 0; d1._nFx = 0;
  d1.burst('pop', 400, 300, 12, { vx: 250, vy: -60 });
  const drops = d1.particles.filter(p => p.sprite === 'droplet');
  assert.strictEqual(drops.length, 12);
  const mvx = drops.reduce((a, p) => a + p.vx, 0) / drops.length; near(mvx, 200, 40, 'inherits vx');
  const ww = world(15); quiet(ww); hold(ww, 480); const bb = bubbleAt(ww, 480, 430, 'firefly', -150, -60); ww.update(H);
  const d2 = new TFT.Weather({ seed: 5 }); d2.update(1 / 60, { world: ww }); d2.particles.length = 0; d2._nFx = 0;
  d2.burst('pop', bb.x, bb.y, 10);
  const m2 = d2.particles.reduce((a, p) => a + p.vx, 0) / d2.particles.length; assert.ok(m2 < -60, 'looked up ' + m2);
  // droplets arc down with floaty gravity and fade in ~0.6 s
  run({ update: dt => d1.update(dt) }, 0.3, 1 / 60);
  assert.ok(d1.particles.some(p => p.sprite === 'droplet' && p.vy > 0));
  run({ update: dt => d1.update(dt) }, 0.6, 1 / 60);
  assert.ok(!d1.particles.some(p => p.sprite === 'droplet'));
  // auto wheel dust only when skating fast on the floor; deterministic
  const mk = () => { const q = new TFT.Weather({ seed: 8 }); const otter = { x: 400, y: 446, vx: 380, vy: 0, air: false, board: { x: 400 } };
    for (let i = 0; i < 120; i++) q.update(1 / 60, { otter }); return q; };
  const a = mk(), b = mk();
  assert.ok(a.particles.some(p => p.sprite === 'dust'));
  deq(a.particles.map(p => [p.sprite, +p.x.toFixed(3), +p.y.toFixed(3)]), b.particles.map(p => [p.sprite, +p.x.toFixed(3), +p.y.toFixed(3)]));
  const slow = new TFT.Weather({ seed: 8 }); slow.particles = slow.particles.filter(p => p.zone >= 0);
  for (let i = 0; i < 120; i++) slow.update(1 / 60, { otter: { x: 400, y: 446, vx: 100, air: false } });
  assert.ok(!slow.particles.some(p => p.zone < 0));
  // zone hand-over: old particles fade out
  const ho = new TFT.Weather({ seed: 2, zone: 3 }); ho.setZone(1);
  for (let i = 0; i < 180; i++) ho.update(1 / 60);
  assert.ok(!ho.particles.some(p => p.zone === 3));
});

// ---------- bot ----------
test('bot: skill 1 clears the first loop on Normal; skill 0.8 clears cellar; uses jumps, chains, magnets; dodges', () => {
  let loops = 0, jumps = 0, chains = 0, mags = 0;
  for (const seed of [1, 2, 3]) {
    const r = playGame(seed, 'normal', 1, 400, 4);
    if (r.w.level >= 4) loops++;
    jumps += r.bot.stats.jumps; chains += r.bot.stats.chains; mags += r.bot.stats.magnets;
    assert.ok(r.bot.stats.bonks <= 2, 'skill 1 bonks ' + r.bot.stats.bonks);
  }
  assert.strictEqual(loops, 3, 'first loop cleared');
  assert.ok(jumps > 30 && chains > 3 && mags >= 6, `jumps ${jumps} chains ${chains} magnets ${mags}`);
  for (const seed of [4, 5, 6]) {
    const r = playGame(seed, 'normal', 0.8, 150, 1);
    assert.ok(r.w.level >= 1, 'skill 0.8 clears cellar');
  }
  const r = playGame(7, 'easy', 0.3, 200, 1); assert.ok(r.w.level >= 1, 'skill 0.3 clears cellar on Easy');
});

test('events: a long bot run emits every DESIGN §5.1 event type', () => {
  const seen = {};
  for (const [seed, diff] of [[21, 'hard'], [22, 'hard'], [23, 'normal']]) {
    const r = playGame(seed, diff, 0.6, 600);
    for (const k in r.seen) seen[k] = (seen[k] || 0) + r.seen[k];
  }
  for (const t of ['start', 'zone', 'go', 'puff', 'emerge', 'pop', 'multup', 'chain', 'escape', 'magnet', 'magnetend', 'pumpkinwarn', 'bonk', 'pumpkinland', 'jump', 'land', 'boxfull', 'cleared', 'heal', 'dead']) {
    assert.ok(seen[t] > 0, 'event ' + t);
  }
});

test('speed: 10 simulated minutes (world + bot + weather) in about 2 s', () => {
  const t0 = Date.now();
  const w = new TFT.World({ seed: 31 }), bot = new TFT.Bot(w, { skill: 0.8, seed: 2 }), wx = new TFT.Weather({ seed: 1 });
  for (let i = 0; i < 600 * 60; i++) {
    bot.step(1 / 60); w.update(1 / 60);
    for (const e of w.drainEvents()) { if (e.type === 'pop') wx.burst('pop', e.x, e.y, 10, e); if (e.type === 'zone') wx.setZone(e.zone); }
    wx.update(1 / 60, { world: w });
    if (w.state === 'dead') w.reset();
  }
  const ms = Date.now() - t0;
  console.log('      (10 min in ' + ms + ' ms)');
  assert.ok(ms < 4000, ms + ' ms');
});

// ---------- run ----------
const filter = process.argv[2];
let pass = 0, fail = 0;
for (const t of tests) {
  if (filter && !t.name.includes(filter)) continue;
  try { t.fn(); pass++; console.log('ok   ' + t.name); }
  catch (e) { fail++; console.log('FAIL ' + t.name + '\n     ' + (e && e.stack || e).toString().split('\n').slice(0, 3).join('\n     ')); }
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
