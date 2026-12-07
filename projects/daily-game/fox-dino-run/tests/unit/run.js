#!/usr/bin/env node
// Tansy's Dino Egg Dash — headless unit tests for rng / world / weather / bot (node, no deps).
// Run from projects/daily-game/fox-dino-run:   node tests/unit/run.js
'use strict';
const assert = require('assert');
const { load } = require('./load');

const TD = load();
const C = TD.World.CONFIG;
const H = C.step;
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, (m || '') + ' got ' + a + ' want ' + b + ' ±' + tol);


// ---------- helpers ----------
function mk(diff, seed, extra) { return new TD.World(Object.assign({ seed: seed || 1, difficulty: diff || 'normal' }, extra || {})); }
/** a world with an empty track (for controlled experiments), at cruising speed; optional level (light snapped) */
function clean(diff, seed, level) {
  const w = mk(diff, seed);
  if (level) w.gotoLevel(level);
  w._gen.nextS = 1e12; w.objects.length = 0;
  w.speed = w._targetSpeed(); w.drainEvents();
  return w;
}
function steps(w, n, onEv) { const ev = []; for (let i = 0; i < n; i++) { w.update(H); for (const e of w.drainEvents()) { ev.push(e); if (onEv) onEv(e, w); } } return ev; }
function run(w, s, onEv) { return steps(w, Math.round(s / H), onEv); }
function runUntil(w, pred, max) {
  const ev = []; let t = 0; max = max || 10;
  while (t < max) { w.update(H); t += H; const e = w.drainEvents(); ev.push(...e); if (pred(e, w)) break; }
  return { ev, t };
}
const of = (ev, t) => ev.filter(e => e.type === t);
const same = (a, b, m) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), m);   // works across the vm realm
function play(diff, seed, skill, maxS, opts) {
  opts = opts || {};
  const w = mk(diff, seed, opts.world);
  if (opts.immortal) w.hearts = w.maxHearts = 1e6;
  const bot = skill === null ? null : new TD.Bot(w, { skill, seed: seed * 7 + 1 });
  const dt = 1 / 60; let t = 0, last = 0, hits = 0, maxObj = 0;
  const ch = [], ev = [];
  while (w.phase === 'play' && t < maxS && (!opts.chapters || ch.length < opts.chapters)) {
    if (bot) bot.step(dt);
    w.update(dt); t += dt;
    maxObj = Math.max(maxObj, w.objects.length);
    for (const e of w.drainEvents()) {
      if (opts.onEv) opts.onEv(e, w);
      if (opts.keep) ev.push(e);
      if (e.type === 'bump') hits++;
      if (e.type === 'levelUp') { ch.push({ t: t - last, hits, zone: e.zone }); last = t; hits = 0; }
    }
  }
  return { w, t, ch, ev, maxObj, bot };
}
/** one jump in world w: {apex, air, ys} */
function measureJump(w) {
  assert.ok(w.jump());
  let apex = 0; const ys = [];
  const r = runUntil(w, (ev, ww) => { apex = Math.max(apex, ww.hero.y); ys.push(ww.hero.y); return of(ev, 'land').length > 0; }, 3);
  return { apex, air: r.t, ys, ev: r.ev };
}

// ---------- RNG ----------
test('rng: API unchanged and deterministic', () => {
  const a = new TD.RNG(42), b = new TD.RNG(42);
  for (let i = 0; i < 200; i++) { const x = a.next(); assert.strictEqual(x, b.next()); assert.ok(x >= 0 && x < 1); }
  for (const f of ['next', 'range', 'int', 'pick', 'chance', 'gauss', 'sign', 'fork']) assert.strictEqual(typeof a[f], 'function', f);
});

// ---------- API surface ----------
test('world: API surface, CONFIG keys, state & object fields (DESIGN §5.1), no boss left', () => {
  const w = mk();
  for (const f of ['reset', 'update', 'move', 'jump', 'setLane', 'drainEvents', 'setLayout', 'gotoLevel', 'getState', 'spawn'])
    assert.strictEqual(typeof w[f], 'function', f);
  assert.strictEqual(w.summonBoss, undefined); assert.strictEqual(w.boss, undefined);
  for (const k of ['step', 'stride', 'laneOmega', 'laneZeta', 'jumpV', 'g', 'jumpVexp', 'hang', 'jumpBuffer', 'spawnAhead',
    'maxSpeed', 'goal', 'difficulty', 'zones', 'eggPoints', 'eggY', 'ballV', 'ballRest', 'visReact', 'visPad', 'lightBlend', 'lanternAt']) assert.ok(C[k] !== undefined, k);
  assert.strictEqual(C.gravEase, undefined, 'no gravity ease any more');
  assert.strictEqual(JSON.stringify(C.zones.map(z => z.gk)), '[1,1,1,1]');
  for (const z of C.zones) for (const k of ['light', 'vis', 'lantern']) assert.ok(Array.isArray(z[k]) && z[k].length === 2, k);
  // DESIGN §5.1 table
  same(C.zones.map(z => z.light), [[0.78, 1], [1, 1], [0.95, 0.55], [0.32, 0.32]]);
  same(C.zones.map(z => z.vis), [[20, 34], [36, 36], [34, 24], [18, 18]]);
  same(C.zones.map(z => z.lantern), [[0, 0], [0, 0], [0, 1], [1, 1]]);
  assert.strictEqual(Object.keys(C.kinds).sort().join(), 'ball,blocks,egg,tower');
  for (const d of ['easy', 'normal', 'hard']) for (const k of ['hearts', 'speed', 'react']) assert.ok(C.difficulty[d][k] !== undefined, d + '.' + k);
  w.setLayout(960, 540);
  assert.strictEqual(w.hearts, 3); assert.strictEqual(mk('easy').hearts, 6);
  w.update(0.0123); assert.ok(w.alpha >= 0 && w.alpha < 1);
  const s = w.getState();
  for (const k of ['time', 'phase', 'level', 'zone', 'loop', 'dist', 'levelDist', 'goal', 'progress', 'endS', 'speed', 'score', 'eggs', 'hearts',
    'maxHearts', 'difficulty', 'combo', 'maxCombo', 'gk', 'g', 'jumpV', 'light', 'vis', 'lantern', 'tod', 'hero', 'stats']) assert.ok(s[k] !== undefined, k);
  near(s.light, 0.78, 0.01); near(s.vis, 20, 0.1); assert.strictEqual(s.lantern, 0); near(s.tod, 0, 0.01);
  assert.strictEqual(s.boss, undefined); assert.strictEqual(s.shells, undefined);
  assert.strictEqual(Object.keys(s.stats).sort().join(), 'bumps,dist,eggs,jumps,lanes,levels,maxAir,maxApex,time');
  near(w.g, C.g, 1e-12); near(w.jumpV, C.jumpV, 1e-12);
  JSON.stringify(s);
  const w2 = mk('normal', 3, { level: 3 });
  for (const o of w.objects.concat(w2.objects)) {
    for (const k of ['id', 'kind', 's', 'z', 'prevZ', 'x', 'prevX', 'y', 'prevY', 'vx', 'vy', 'rot', 'prevRot', 'h', 'w', 'd', 'variant', 'state', 't'])
      assert.ok(o[k] !== undefined, o.kind + '.' + k);
    assert.ok(/^(tower|blocks|ball|egg)$/.test(o.kind), o.kind);
    if (o.kind === 'egg') assert.ok(o.variant >= 0 && o.variant <= 2);
    if (o.kind === 'tower') assert.ok(o.variant === 0 || o.variant === 1);
  }
});

// ---------- determinism ----------
function scripted(seed) {
  const w = mk('normal', seed); w.hearts = w.maxHearts = 99;
  const plan = [[0.5, 'm', 1], [1.3, 'j'], [2.0, 'm', -1], [2.05, 'm', -1], [4.4, 'j'], [7, 'm', 1], [9.1, 'j'], [12, 'm', 1], [31, 'j'], [33, 'm', -1], [80, 'j'], [81, 'm', 1]];
  let k = 0;
  for (let i = 0; i < 90 * 120; i++) {
    const t = i * H;
    while (k < plan.length && plan[k][0] <= t) { const p = plan[k++]; if (p[1] === 'm') w.move(p[2]); else w.jump(); }
    w.update(i % 3 === 0 ? H * 1.5 : H * 0.75);       // uneven frames; the fixed sub-steps make it the same
    w.drainEvents();
  }
  const st = w.getState();
  st.objs = w.objects.map(o => [o.id, o.kind, +o.s.toFixed(9), +o.x.toFixed(9), +o.y.toFixed(9), o.state]);
  return JSON.stringify(st);
}
test('determinism: same seed + inputs → same state after 90 s (crosses a level + light blend); other seed differs', () => {
  const a = scripted(7), b = scripted(7), c = scripted(8);
  assert.strictEqual(a, b);
  assert.notStrictEqual(a, c);
  assert.ok(JSON.parse(a).level >= 1, 'reached level 2');
});

// ---------- lane change ----------
test('lane change: arrives in < 0.22 s, overshoot ≤ 0.05 u, leans into the move', () => {
  const w = clean(); w.setLane(0);
  w.move(1);
  let t = 0, arrived = -1, maxX = 0, maxTilt = 0;
  for (let i = 0; i < 120; i++) {
    w.update(H); t += H; maxX = Math.max(maxX, w.hero.x); maxTilt = Math.max(maxTilt, w.hero.tilt);
    if (arrived < 0 && Math.abs(w.hero.x - 1) < 0.05) arrived = t;
  }
  assert.ok(arrived > 0 && arrived < 0.22, 'arrived ' + arrived);
  assert.ok(maxX - 1 <= 0.05, 'overshoot ' + (maxX - 1));
  assert.ok(maxTilt > 0.1 && maxTilt <= C.tiltMax + 1e-9, 'tilt ' + maxTilt);
  near(w.hero.x, 1, 1e-3); near(w.hero.tilt, 0, 0.01, 'tilt settles');
  const ev = w.drainEvents(); assert.ok(of(ev, 'lane').length === 1 && of(ev, 'lane')[0].from === 0 && of(ev, 'lane')[0].to === 1);
  assert.strictEqual(w.move(1), false, 'clamped at the edge');
});

test('lane change: two quick moves → two lanes (one queued); a swipe back reverses at once', () => {
  const w = clean(); w.setLane(-1);
  w.move(1); w.update(H * 2); w.move(1);
  assert.strictEqual(w.hero.queued, 1, 'second move queued'); assert.strictEqual(w.hero.lane, 0);
  run(w, 0.5);
  assert.strictEqual(w.hero.lane, 1); near(w.hero.x, 1, 0.01);
  const w2 = clean(); w2.setLane(0);
  w2.move(1); w2.update(H * 3); w2.move(-1);
  assert.strictEqual(w2.hero.lane, 0, 'reversed immediately'); assert.strictEqual(w2.hero.queued, 0);
  run(w2, 0.4); near(w2.hero.x, 0, 0.01);
  const w3 = clean(); w3.setLane(-1); w3.move(1); w3.move(1); w3.move(1); run(w3, 0.6);
  assert.strictEqual(w3.hero.lane, 1);
});

// ---------- jump ----------
test('jump: real gravity arc, apex ≈ 1 u, airtime ≈ 0.65 s, lands exactly on y = 0, squash/stretch, same in every zone', () => {
  const w = clean();
  const j = measureJump(w);
  assert.ok(of(j.ev, 'land').length === 1);
  near(j.apex, 1.0, 0.03, 'apex'); near(j.air, 0.65, 0.02, 'airtime');
  assert.strictEqual(w.hero.y, 0); assert.ok(w.hero.onGround);
  assert.ok(w.hero.squash > 0.5, 'squash on land'); assert.ok(of(j.ev, 'land')[0].hard);
  // gk 1 → no hang: constant second difference = −g·dt² (a parabola)
  for (let i = 2; i < j.ys.length - 2; i++) near(j.ys[i] - 2 * j.ys[i - 1] + j.ys[i - 2], -C.g * H * H, 1e-9, 'second diff');
  assert.strictEqual(w.hero.mood, 'run');
  near(w.stats.maxAir, j.air, H + 1e-9); near(w.stats.maxApex, j.apex, 1e-9);
  run(w, 1); assert.ok(w.hero.squash < 0.01 && w.hero.stretch < 0.01, 'envelopes decay');
  const p = TD.World.jumpProfile(1); near(p.air, j.air, H + 1e-9); near(p.apex, j.apex, 1e-9);
  assert.ok(j.apex > C.kinds.blocks.h + 0.4, 'clears a log with room');
  for (let z = 1; z < 4; z++) {
    const wz = clean('normal', 1, z); near(wz.g, C.g, 1e-12); near(wz.jumpV, C.jumpV, 1e-12);
    const jz = measureJump(wz); near(jz.apex, j.apex, 1e-9); near(jz.air, j.air, 1e-9);
    assert.strictEqual(of(jz.ev, 'gravity').length, 0);
  }
});

test('jump: buffered press fires on landing; too-early press does not', () => {
  const w = clean(); w.jump();
  runUntil(w, (ev, ww) => ww.hero.vy < 0 && ww.hero.y < 0.25, 2);
  assert.strictEqual(w.jump(), false, 'buffered');
  const r = runUntil(w, ev => of(ev, 'land').length > 0, 1);
  assert.ok(of(r.ev, 'jump').length === 1, 'jumped again on landing'); assert.ok(!w.hero.onGround && w.hero.vy > 0);
  run(w, 1); w.drainEvents();
  const w2 = clean(); w2.jump(); run(w2, 0.25); w2.jump();       // 0.4 s before landing → expires
  const r2 = runUntil(w2, ev => of(ev, 'land').length > 0, 1);
  assert.strictEqual(of(r2.ev, 'jump').length, 0); assert.ok(w2.hero.onGround);
  assert.ok(of(steps(w2, 30), 'jump').length === 0);
});

// ---------- day → night light ----------
const LKEYS = ['light', 'vis', 'lantern'];
// max change per 1/120 s step that still reads as continuous (vis is in u, the others 0..1)
const EPS = { light: 0.004, vis: 0.12, lantern: 0.012 };
test('light: curves follow the DESIGN table (smoothstep by progress), tod = zone + progress', () => {
  for (let z = 0; z < 4; z++) {
    const Z = C.zones[z];
    for (const p of [0, 0.25, 0.5, 0.75, 1]) {
      const c = TD.World.lightCurve(z, p), s = p * p * (3 - 2 * p);
      near(c.light, Z.light[0] + (Z.light[1] - Z.light[0]) * s, 1e-12, 'light z' + z);
      near(c.vis, Z.vis[0] + (Z.vis[1] - Z.vis[0]) * s, 1e-12, 'vis z' + z);
      assert.ok(c.lantern >= 0 && c.lantern <= 1);
    }
  }
  assert.strictEqual(TD.World.lightCurve(2, 0.49).lantern, 0, 'lantern still off before 0.5');
  near(TD.World.lightCurve(2, C.lanternRamp[1]).lantern, 1, 1e-12, 'full at the ramp end');
  assert.strictEqual(TD.World.lightCurve(3, 0.3).lantern, 1); assert.strictEqual(TD.World.lightCurve(0, 0.9).lantern, 0);
  // in a running world (no blend once lightBlend s have passed)
  const w = clean('normal', 1, 2); w.levelDist = 0.3 * w.goal; w.update(H);
  const c = TD.World.lightCurve(2, w.progress);
  near(w.light, c.light, 1e-12); near(w.vis, c.vis, 1e-12); near(w.tod, 2 + w.progress, 1e-12);
  const st = w.getState(); for (const k of LKEYS.concat(['tod'])) near(st[k], w[k], 0);
});

test('light: continuous over 2 full days (every level change blends from the previous end values, no step > eps)', () => {
  for (const diff of ['easy', 'hard']) {
    const w = mk(diff, 4); w.hearts = w.maxHearts = 1e9;
    let prev = { light: w.light, vis: w.vis, lantern: w.lantern }, prevTod = w.tod, levels = 0, maxD = { light: 0, vis: 0, lantern: 0 };
    while (w.level < 8) {
      w.update(H); w.hero.invuln = 1;
      for (const e of w.drainEvents()) if (e.type === 'levelUp') levels++;
      for (const k of LKEYS) { const d = Math.abs(w[k] - prev[k]); maxD[k] = Math.max(maxD[k], d); prev[k] = w[k]; }
      const dt = w.tod - prevTod;
      assert.ok((dt >= -1e-12 && dt < 0.01) || (dt < -3.9 && w.zone === 0), 'tod continuous (wraps only at dawn) ' + dt);
      prevTod = w.tod;
      assert.ok(w.light >= 0.3 && w.light <= 1 && w.vis >= 18 - 1e-9 && w.vis <= 36 && w.lantern >= 0 && w.lantern <= 1);
    }
    assert.strictEqual(levels, 8);
    for (const k of LKEYS) assert.ok(maxD[k] <= EPS[k], diff + ' ' + k + ' max step ' + maxD[k]);
  }
  // right after a level change the values still equal the previous level's end values
  const w = clean('normal', 1, 3); w.levelDist = w.goal - 0.001;
  const before = { light: w.light, vis: w.vis, lantern: w.lantern }; steps(w, 1);
  assert.strictEqual(w.zone, 0); for (const k of LKEYS) near(w[k], before[k], EPS[k], k);
  run(w, C.lightBlend + 0.1);
  const c = TD.World.lightCurve(0, w.progress); for (const k of LKEYS) near(w[k], c[k], 1e-12, 'blend done ' + k);
});

test('lantern: `lantern {on:true}` once at sunset progress ≈ 0.5, `{on:false}` at the next dawn; gotoLevel snaps', () => {
  const w = mk('normal', 2); w.hearts = w.maxHearts = 1e9;
  const evs = [];
  while (w.level < 5) {
    w.update(1 / 60); w.hero.invuln = 1;
    for (const e of w.drainEvents()) if (e.type === 'lantern' || e.type === 'levelUp') evs.push({ e, zone: w.zone, p: w.progress, lantern: w.lantern });
  }
  const ls = evs.filter(x => x.e.type === 'lantern');
  assert.strictEqual(ls.length, 2, JSON.stringify(ls.map(x => [x.e.on, x.zone, x.p])));
  assert.strictEqual(ls[0].e.on, true); assert.strictEqual(ls[0].zone, 2); near(ls[0].p, C.lanternAt, 0.01);
  assert.strictEqual(ls[1].e.on, false); assert.strictEqual(ls[1].zone, 0); assert.ok(ls[1].p < 0.01, 'at dawn');
  assert.ok(ls[1].lantern > 0.95, 'eases off (not snapped)');
  // gotoLevel snaps light/vis/lantern and reports the lantern
  const w2 = mk(); w2.drainEvents(); w2.gotoLevel(3);
  const ev2 = w2.drainEvents();
  assert.strictEqual(w2.lantern, 1); assert.strictEqual(w2.vis, 18); assert.strictEqual(w2.light, 0.32); assert.strictEqual(w2.tod, 3);
  same(of(ev2, 'lantern').map(e => e.on), [true]); assert.strictEqual(of(ev2, 'gravity').length, 0);
  w2.gotoLevel(1); same(of(w2.drainEvents(), 'lantern').map(e => e.on), [false]);
  assert.strictEqual(w2.lantern, 0); assert.strictEqual(w2.vis, 36); w2.update(H); assert.strictEqual(w2.vis, 36, 'no blend after gotoLevel');
  const w3 = mk('easy', 1, { level: 3 }); assert.strictEqual(w3.lantern, 1); assert.strictEqual(w3.zone, 3);
  assert.strictEqual(of(w3.drainEvents(), 'lantern').length, 0, 'constructor snaps silently');
});

// ---------- collisions ----------
test('collisions: towers always hit in-lane (even mid-jump), never in the next lane', () => {
  for (const z of [0, 3]) for (const jumpAt of [null, 0.4, 1.2, 2.5]) {
    const w = clean('normal', 1, z); w.spawn('tower', 0, 6); let jumped = false;
    const r = runUntil(w, (ev, ww) => {
      const o = ww.objects[0];
      if (jumpAt !== null && !jumped && o.z < jumpAt) { ww.jump(); jumped = true; }
      return of(ev, 'bump').length > 0 || o.z < -1;
    }, 3);
    assert.strictEqual(of(r.ev, 'bump').length, 1, 'jumpAt ' + jumpAt);
    assert.strictEqual(of(r.ev, 'bump')[0].kind, 'tower');
    assert.strictEqual(w.hearts, 2);
  }
  const w = clean(); w.spawn('tower', 1, 6); run(w, 1.5);
  assert.strictEqual(w.hearts, 3);
});

test('collisions: logs are cleared by a well-timed jump in every zone and hit when not jumping', () => {
  for (let z = 0; z < 4; z++) {
    const w = clean('normal', 1, z); w.spawn('blocks', 0, 6); run(w, 1.5); assert.strictEqual(w.hearts, 2, 'no jump → hit z' + z);
    const w2 = clean('normal', 1, z); w2.spawn('blocks', 0, 12);
    const lead = w2.speed * TD.World.jumpProfile(w2.gk).air / 2;      // apex over the blocks
    runUntil(w2, (ev, ww) => ww.objects[0].z < lead, 3); w2.jump();
    run(w2, 2); assert.strictEqual(w2.hearts, 3, 'jumped over z' + z);
  }
});

test('puffball: rolls (rot = distance / r), bounces with restitution down to the steady hop, one wall bounce', () => {
  const w = clean('normal', 1, 2); w.hero.invuln = 1e9;
  const o = w.spawn('ball', 1.9, 30, { vx: -1.5 });
  const ev = []; let minX = 9, rolled = 0, lastPeak = 0, curPeak = 0, prevVy = o.vy;
  const peaks = [];
  for (let i = 0; i < 120 * 4; i++) {
    const x0 = o.x, r0 = o.rot; w.update(H); w.hero.invuln = 1e9; ev.push(...w.drainEvents());
    near(o.rot - r0, (o.x - x0) / C.kinds.ball.r, 1e-9); rolled += Math.abs(o.x - x0);
    minX = Math.min(minX, o.x); curPeak = Math.max(curPeak, o.y); assert.ok(o.y >= 0);
    if (prevVy < 0 && o.vy > 0) { peaks.push(curPeak); lastPeak = curPeak; curPeak = 0; }
    prevVy = o.vy;
  }
  const wall = of(ev, 'ballBounce').filter(e => e.wall), floor = of(ev, 'ballBounce').filter(e => !e.wall);
  assert.strictEqual(wall.length, 1, 'one wall bounce');
  assert.ok(floor.length >= 3, 'floor bounces ' + floor.length);
  assert.ok(minX < -1.4 && minX > -1.7, 'reached the far edge ' + minX);
  assert.ok(o.vx > 0 && rolled > 4);
  near(lastPeak, C.ballV * C.ballV / (2 * C.g), 0.02, 'steady hop');
  if (peaks.length > 2) assert.ok(peaks[0] >= peaks[peaks.length - 1] - 1e-9);
  // a sleeping puffball waits at the trailside and wakes when Tansy gets near
  const w2 = clean(); const t2 = w2.spawn('ball', -1.9, 30, { wake: 2 }); t2.vx = 1.4;
  run(w2, 1); assert.strictEqual(t2.awake, false); near(t2.x, -1.9, 1e-9);
  run(w2, 3); assert.ok(t2.awake && t2.x > -1.9);
});

test('puffball: a hit needs real vertical overlap; every bounce phase is jumpable in-lane', () => {
  const w = clean('normal', 1, 3); const o = w.spawn('ball', 0, 0.2, { awake: true, vx: 0 });
  o.awake = true; o.y = C.heroH + 0.1; o.vy = 0; w.g = 0;            // freeze it there for one step
  w._collide(); assert.strictEqual(w.hearts, 3, 'under it');
  o.y = 0.3; w._collide(); assert.strictEqual(w.hearts, 2, 'overlaps');
  let phases = 0, jumpable = 0, ran = 0;
  for (let k = 0; k < 13; k++) {
    phases++;
    for (let lead = 0.1; lead <= 1.4; lead += 0.05) {
      const w2 = clean('normal', 1, 2); w2.setLane(0);
      const b = w2.spawn('ball', 0, 6 + k * 0.17, { vx: 0.001 });
      b.y = 0; b.vy = C.ballV * C.ballKick;
      runUntil(w2, () => b.z < w2.speed * lead, 3); w2.jump(); run(w2, 2);
      if (w2.hearts === 3) { jumpable++; break; }
    }
    const w3 = clean('normal', 1, 2); const b3 = w3.spawn('ball', 0, 6 + k * 0.17, { vx: 0.001 }); b3.y = 0; b3.vy = C.ballV * C.ballKick;
    run(w3, 1.6); if (w3.hearts === 2) ran++;
  }
  assert.strictEqual(jumpable, phases, 'every phase jumpable (' + jumpable + '/' + phases + ')');
  assert.strictEqual(ran, phases, 'a runner who does not jump is always hit');
});

test('collisions: knocked-aside objects get velocity; towers wobble and are passed through', () => {
  const w = clean(); const o = w.spawn('blocks', 0, 3);
  runUntil(w, ev => of(ev, 'bump').length > 0, 2);
  assert.strictEqual(o.state, 'hit'); assert.ok(Math.abs(o.vx) > 1.5 && o.vy > 0 && o.vs > 0);
  const x0 = o.x; run(w, 0.3); assert.ok(Math.abs(o.x - x0) > 0.3, 'slides aside'); assert.ok(o.y >= 0);
  const w2 = clean(); const p = w2.spawn('tower', 0, 3);
  runUntil(w2, ev => of(ev, 'bump').length > 0, 2); run(w2, 0.1);
  assert.strictEqual(p.state, 'hit'); assert.strictEqual(p.x, 0); assert.ok(Math.abs(p.rot) > 0.01, 'wobbles');
});

// ---------- eggs & scoring ----------
test('eggs: collected on the ground, all of an arc, missed when jumping over; combo rules', () => {
  const w = clean();
  for (let i = 0; i < 5; i++) w.spawn('egg', 0, 4 + i * 1.2);
  const ev = run(w, 2);
  assert.strictEqual(of(ev, 'egg').length, 5); assert.strictEqual(w.score, 50); assert.strictEqual(w.combo, 5);
  assert.strictEqual(w.eggs, 5); assert.strictEqual(w.stats.eggs, 5);
  const a0 = of(ev, 'egg')[0];
  for (const k of ['o', 'x', 'y', 'z', 'variant', 'points', 'combo']) assert.ok(a0[k] !== undefined, k);
  assert.strictEqual(a0.points, 10);
  // arcs over logs, built from the jump path: one jump at arcS grabs them all
  for (let z = 1; z < 4; z++) {
    const w2 = clean('normal', 1, z), items = [], v = w2.speed, prof = TD.World.jumpProfile(w2.gk);
    w2._arc(items, 0, w2.dist + 14, v, prof, 1, 6);
    w2.spawn('blocks', 0, 14);
    for (const it of items) w2.spawn('egg', 0, it[2] - w2.dist, it[3]);
    const s0 = items[0][3].arcS;
    near(s0, w2.dist + 14 - v * prof.air / 2, 1e-9);
    runUntil(w2, (e, ww) => ww.dist >= s0, 3); w2.jump();
    run(w2, 2);
    assert.strictEqual(w2.eggs, 6, 'all arc eggs z' + z); assert.strictEqual(w2.hearts, 3);
  }
  // jumping over a ground egg misses it
  const w3 = clean(); w3.spawn('egg', 0, 6);
  runUntil(w3, (e, ww) => ww.objects[0].z < ww.speed * 0.33, 2); w3.jump();
  assert.strictEqual(of(run(w3, 1), 'egg').length, 0);
  // missing an egg of a row you were collecting resets combo
  const w4 = clean(), grp = { n: 2, taken: 0 };
  w4.combo = 4; w4.spawn('egg', 0, 4, { grp }); w4.spawn('egg', 1, 5.2, { grp });
  run(w4, 0.75); assert.strictEqual(w4.combo, 5); run(w4, 1.5);
  assert.strictEqual(w4.combo, 0, 'combo reset'); assert.strictEqual(w4.maxCombo, 5);
  const w6 = clean(); w6.combo = 3; w6.spawn('egg', 1, 4, { grp: { n: 1, taken: 0 } }); run(w6, 1.5); assert.strictEqual(w6.combo, 3);
  const w5 = clean(); for (let i = 0; i < 10; i++) w5.spawn('egg', 0, 3 + i * 1.2);
  assert.strictEqual(of(run(w5, 3), 'combo').length, 1);
});

test('invulnerability after a hit; stumble slows; hearts → game over → eases to a stop', () => {
  const w = clean(); const v0 = w.speed;
  w.spawn('tower', 0, 3); w.spawn('tower', 0, 5);
  const ev = run(w, 0.6);
  assert.strictEqual(of(ev, 'bump').length, 1, 'second tower during invuln is free'); assert.strictEqual(w.hearts, 2);
  assert.ok(w.speed < v0 * 0.8, 'stumble slows'); assert.strictEqual(w.hero.mood, 'ouch');
  run(w, 1.4); assert.strictEqual(w.hero.invuln, 0);
  w.spawn('tower', 0, 3); const e2 = run(w, 1.2); assert.strictEqual(of(e2, 'heartLost')[0].hearts, 1);
  run(w, 1.7); w.spawn('tower', 0, 3);
  const e3 = run(w, 1.0);
  assert.strictEqual(of(e3, 'gameOver').length, 1); assert.strictEqual(w.phase, 'over'); assert.strictEqual(w.hearts, 0);
  assert.ok(w.speed > 0, 'does not freeze');
  run(w, 1.1); assert.strictEqual(w.speed, 0);
  assert.strictEqual(w.move(1), false); assert.strictEqual(w.jump(), false);
});

// ---------- levels ----------
test('levels: progression, bonus 100·(zone+1)·(loop+1), heart regained, goal ×1.1 per loop, gotoLevel', () => {
  const w = clean(); w.hearts = 2;
  const levels = [];
  for (let i = 0; i < 5; i++) {
    w.levelDist = w.goal - 0.01;
    const ev = steps(w, 2);
    const lu = of(ev, 'levelUp'); assert.strictEqual(lu.length, 1);
    levels.push(lu[0]);
    if (i === 0) { assert.strictEqual(of(ev, 'heartGain').length, 1); assert.strictEqual(w.hearts, 3); assert.strictEqual(w.hero.mood, 'happy'); }
    else assert.strictEqual(of(ev, 'heartGain').length, 0, 'max hearts');
  }
  assert.deepStrictEqual(levels.map(l => l.zone), [1, 2, 3, 0, 1]);
  assert.deepStrictEqual(levels.map(l => l.bonus), [100, 200, 300, 400, 200]);
  assert.strictEqual(w.loop, 1); near(w.goal, C.goal.normal * 1.1, 1e-9);
  assert.strictEqual(w.score, 1200); assert.strictEqual(w.stats.levels, 5);
  const w2 = mk(); w2.drainEvents(); w2.gotoLevel(2);
  const e = of(w2.drainEvents(), 'levelUp')[0]; assert.strictEqual(e.zone, 2); assert.strictEqual(e.bonus, 0);
  assert.strictEqual(w2.zone, 2); assert.strictEqual(w2.levelDist, 0);
  const w3 = mk('easy', 1, { level: 3 }); assert.strictEqual(w3.zone, 3);
});

test('running: Easy level 1 ≈ 5.5 u/s, +6 % per zone × speedK, +8 % ramp, visibility cap, leg cycle follows distance', () => {
  const w = clean('easy'); run(w, 3);
  near(w.speed, 5.5 * (1 + 0.08 * w.progress), 0.05);
  const r0 = w.hero.run, d0 = w.dist; run(w, 1);
  near((w.hero.run - r0) * C.stride, w.dist - d0, 1e-6);
  const w2 = clean('normal', 1, 3); run(w2, 4); near(w2.speed, 7 * 1.18 * C.zones[3].speedK * (1 + 0.08 * w2.progress), 0.06);
  for (const diff of ['easy', 'normal', 'hard']) {
    const w3 = clean(diff, 1, 41); run(w3, 4);
    const cap = (18 - C.visPad) / (C.difficulty[diff].react + C.visReact);
    assert.ok(w3.speed <= Math.min(C.maxSpeed, cap) + 1e-9, diff + ' capped ' + w3.speed);
  }
});

// ---------- fairness ----------
function fairRun(OD2, diff, seed, minutes) {
  const w = new OD2.World({ seed, difficulty: diff, recordRows: true }); w.hearts = w.maxHearts = 1e9;
  const towers = new Map(), lows = new Map();
  const dt = 1 / 30;
  // no player: the world just runs (stats.levels advance with distance); rows are what we check
  for (let t = 0; t < minutes * 60; t += dt) {
    w.update(dt); w.drainEvents(); w.hero.invuln = 1;
    for (const o of w.objects) {
      if (o.kind === 'tower' && !towers.has(o.id)) towers.set(o.id, { x: o.x, s: o.s });
    }
  }
  void lows;
  return { w, rows: w.rowLog, towers: [...towers.values()].sort((a, b) => a.s - b.s) };
}
function checkRows(OD2, diff, rows, towers, label) {
  const CC = OD2.World.CONFIG;
  for (let i = 0; i < towers.length; i++) {
    const lanes = new Set();
    for (let j = i; j < towers.length && towers[j].s - towers[i].s < 2; j++) lanes.add(towers[j].x);
    assert.ok(lanes.size < 3, label + ' 3 tall lanes at s=' + towers[i].s);
  }
  let prev = null, lastTall = null, lastLow = null, zone0 = 0;
  for (const r of rows) {
    assert.ok(r.tall.length <= 2);
    if (r.zone === 0) { zone0++; assert.ok(/^(tower1|tower2|eggLine|eggZig)$/.test(r.pattern), label + ' zone 0 has ' + r.pattern); }
    if (diff === 'easy' && r.zone < 2) assert.notStrictEqual(r.pattern, 'blocks3');
    if (r.pattern === 'ball') assert.ok(r.zone >= 2, 'puffballs from zone 2');
    if (r.pattern === 'blocks1' || r.pattern === 'blocks3' || r.pattern === 'eggArc') assert.ok(r.zone >= 1, 'logs from zone 1');
    near(r.air, OD2.World.jumpProfile(r.gk).air, 1e-9, label + ' air');
    near(r.minGap, r.vEst * (CC.difficulty[diff].react + 0.5 * r.airGap) + 2.5, 1e-9);
    assert.ok(r.airGap >= r.air);
    if (r.obstS === null) continue;
    if (prev) {
      const gap = r.obstS - prev.obstS;
      // landing from a jump over the previous row leaves ≥ react seconds before this row
      assert.ok(gap >= r.minGap - 1e-6, label + ' gap ' + gap.toFixed(2) + ' < ' + r.minGap.toFixed(2));
      const tLeft = (gap - 0.5 * r.vEst * prev.air - 2.5) / r.vEst;
      assert.ok(tLeft >= CC.difficulty[diff].react - 1e-6, label + ' reaction after landing ' + tLeft.toFixed(2));
    }
    if (r.low.length && lastLow && (r.lowAll || lastLow.lowAll)) {
      // two must-jump rows: one jump clears the first, Tansy lands, and can take off again for the second
      const gap = r.obstS - lastLow.obstS, airMax = Math.max(r.air, lastLow.air, prev.air);
      assert.ok(gap >= r.vEst * airMax + 2.0 - 1e-6, label + ' low-low gap ' + gap.toFixed(2));
    }
    if (r.tall.length) {
      const free = [-1, 0, 1].filter(l => r.tall.indexOf(l) < 0);
      assert.ok(free.length >= 1);
      if (lastTall) {
        const pf = [-1, 0, 1].filter(l => lastTall.tall.indexOf(l) < 0);
        let k = 9; for (const a of pf) for (const b of free) k = Math.min(k, Math.abs(a - b));
        const time = (r.obstS - lastTall.obstS) / r.vEst;
        if (diff !== 'hard') assert.ok(k < 2 || time >= 0.5, label + ' two-lane switch in ' + time.toFixed(2) + ' s');
        assert.ok(time >= 0.12 * k + 0.25, label + ' reachable');
      }
      lastTall = r;
    }
    if (r.low.length) lastLow = r;
    prev = r;
  }
  return zone0;
}
/** run 20 min with nobody playing; for every obstacle record how long it was visible (z < vis) before reaching Tansy */
function visRun(diff, seed, minutes) {
  const w = new TD.World({ seed, difficulty: diff }); w.hearts = w.maxHearts = 1e9;
  const seen = new Map(), out = [];
  const react = C.difficulty[diff].react;
  let worst = { t: 1e9 }, loops = new Set();
  for (let t = 0; t < minutes * 60; t += H) {
    w.update(H); w.drainEvents(); w.hero.invuln = 1;
    loops.add(w.loop);
    for (const o of w.objects) {
      if (o.kind === 'egg') continue;
      if (!seen.has(o.id) && o.z < w.vis) seen.set(o.id, { t: w.time, z: o.z, zone: w.zone, loop: w.loop, p: w.progress, kind: o.kind, done: false });
      const s = seen.get(o.id);
      if (s && !s.done && o.z <= o.d + C.hitZPad) {
        s.done = true; s.dur = w.time - s.t; out.push(s);
        if (s.dur < worst.t) worst = { t: s.dur, s };
      }
    }
  }
  return { w, out, worst, react, loops };
}
test('fairness: every obstacle is visible ≥ react + 0.45 s before it reaches Tansy (20 min per difficulty, loops 0–3)', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    const { w, out, worst, react, loops } = visRun(diff, 11, 20);
    assert.ok(out.length > 300, diff + ' obstacles ' + out.length);
    assert.ok(loops.has(3), diff + ' reached loop 3 (levels ' + w.stats.levels + ')');
    assert.ok(worst.t >= react + C.visReact, diff + ' obstacle visible only ' + worst.t.toFixed(3) + ' s ' + JSON.stringify(worst.s));
    for (const z of [0, 1, 2, 3]) assert.ok(out.some(s => s.zone === z), 'zone ' + z + ' covered');
    console.log('      ' + diff + ': ' + out.length + ' obstacles, shortest sight ' + worst.t.toFixed(2) + ' s (need ' + (react + C.visReact).toFixed(2) + ', zone ' + worst.s.zone + ' loop ' + worst.s.loop + ')');
  }
  // the static rule behind it: vis ≥ speed·(react + 0.45) + 2 for the top speed of every zone and loop 0..3
  for (const diff of ['easy', 'normal', 'hard']) {
    const w = mk(diff);
    for (let loop = 0; loop < 4; loop++) for (let z = 0; z < 4; z++) for (const p of [0, 0.5, 1]) {
      const v = w._speedFor(z, loop, 1), vis = Math.min(TD.World.lightCurve(z, p).vis, z ? C.zones[z - 1].vis[1] : C.zones[3].vis[1]);
      assert.ok(vis >= v * (C.difficulty[diff].react + C.visReact) + C.visPad - 1e-9, diff + ' z' + z + ' loop' + loop + ' p' + p);
    }
  }
});

test('fairness: 20 min of track per difficulty — never 3 tall lanes, airtime-scaled gaps, a reachable free lane, zone rules', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    const { w, rows, towers } = fairRun(TD, diff, 11, 20);
    assert.ok(w.stats.levels >= 8, diff + ' covered ' + w.stats.levels + ' levels');
    const zone0 = checkRows(TD, diff, rows, towers, diff);
    assert.ok(zone0 > 10);
    assert.ok(rows.some(r => r.pattern === 'eggArc') && rows.some(r => r.pattern === 'ball'));
  }
});

// ---------- bot ----------
test('bot: skill 1 survives 10 minutes on every difficulty (2 seeds each)', () => {
  for (const diff of ['easy', 'normal', 'hard']) for (const seed of [1, 2]) {
    const r = play(diff, seed, 1, 600);
    assert.strictEqual(r.w.phase, 'play', diff + ' seed ' + seed + ' game over at ' + r.t.toFixed(0) + ' s');
    assert.ok(r.w.stats.levels >= 7, diff + ' levels ' + r.w.stats.levels);
    console.log('      skill 1 ' + diff + ' seed ' + seed + ': ' + r.w.stats.levels + ' levels, ' + r.w.stats.bumps + ' bumps in 10 min');
  }
});

test('bot: only sees objects inside vis; skill 0.5 ≈ casual (some hits, but gets through level 1 on Easy)', () => {
  const w = clean('normal', 1, 3); w.setLane(0);
  const bot = new TD.Bot(w, { skill: 1, seed: 1 });
  w.spawn('tower', 0, w.vis + 3);
  for (let i = 0; i < 6; i++) { bot.step(1 / 60); w.update(1 / 60); }
  assert.strictEqual(w.hero.lane, 0, 'does not dodge what it cannot see');
  assert.strictEqual(bot._dangers(1e9).length, 0);
  run(w, 0.05); w.objects[0].s = w.dist + w.vis - 1;
  for (let i = 0; i < 90; i++) { bot.step(1 / 60); w.update(1 / 60); }
  assert.notStrictEqual(w.hero.lane, 0, 'dodges once visible');
  let h2 = 0, ch = 0;
  for (let s = 1; s <= 4; s++) { const r = play('easy', s, 0.5, 200, { chapters: 2 }); assert.ok(r.ch.length >= 1); ch += r.ch.length; h2 += r.w.stats.bumps; }
  const r = play('normal', 2, 0.5, 300, { immortal: true });
  assert.ok(r.w.stats.bumps >= 1, 'a casual player does get bumped sometimes');
  assert.ok(h2 / ch < 2.5, 'easy hits/level ' + h2 / ch);
});

test('first level is easy for a 6-year-old: Easy 5.5 u/s, 6 hearts, only towers + eggs, ≥ 1.5 s between obstacle rows', () => {
  const w = mk('easy', 3, { recordRows: true });
  assert.strictEqual(w.maxHearts, 6); assert.strictEqual(C.difficulty.easy.speed, 5.5);
  while (w.level === 0) { w.update(1 / 30); w.drainEvents(); w.hero.invuln = 1; }
  const obst = w.rowLog.filter(r => r.zone === 0 && r.obstS !== null);
  assert.ok(obst.length > 10);
  for (let i = 1; i < obst.length; i++) assert.ok((obst[i].obstS - obst[i - 1].obstS) / obst[i].vEst >= 1.5, 'row every ≥ 1.5 s');
  assert.ok(obst.every(r => /^tower/.test(r.pattern)));
});

// ---------- bounded counts & performance ----------
test('bounded: objects stay small; 10 minutes simulated in ≈ 2 s', () => {
  const t0 = Date.now();
  const r = play('hard', 9, 0.9, 600, { immortal: true });
  const ms = Date.now() - t0;
  assert.ok(r.maxObj < 90, 'max objects ' + r.maxObj);
  assert.ok(ms < 4000, '10 min took ' + ms + ' ms');
  assert.ok(r.w.stats.levels >= 6);
  console.log('      10 min (hard, bot 0.9): ' + ms + ' ms, max objects ' + r.maxObj + ', bumps ' + r.w.stats.bumps);
});

// ---------- weather ----------
const SPRITES = new Set(['dust', 'sparkle', 'dragonfly', 'pollen', 'mist', 'leaf', 'star', 'firefly', 'puff', 'ring']);
const ZONE_KINDS = [['mist', 'pollen'], ['dragonfly', 'pollen'], ['leaf', 'firefly'], ['star', 'firefly']];
test('weather: every time of day, landscape & portrait, bursts — < 160 particles, DESIGN sprites, stars above the horizon, clear lane band', () => {
  for (const [W, Hh] of [[1280, 540], [960, 540], [560, 1600], [720, 1000]]) {
    const wx = new TD.Weather({ width: W, height: Hh, seed: 3 });
    const hz = Math.round(Hh * (Hh > W ? 0.36 : 0.40)); wx.setHorizon(hz);
    let maxN = 0;
    for (let z = 0; z < 4; z++) {
      wx.setLevel(z, { instant: z === 0 });
      for (let i = 0; i < 60 * 12; i++) {
        wx.setTime(z + Math.min(0.999, i / (60 * 10)));
        if (i % 7 === 0) wx.burst('dust', W / 2, Hh * 0.8, 6, { up: 1, gravity: 60 });
        if (i % 30 === 0) wx.burst('sparkle', W / 2, Hh * 0.6, 30, { speed: 260 });
        if (i % 45 === 0) wx.burst('ring', W / 2, Hh * 0.6, 1, { speed: 0 });
        wx.update(1 / 60, 8);
        maxN = Math.max(maxN, wx.particles.length);
        for (const p of wx.particles) {
          assert.ok(isFinite(p.x) && isFinite(p.y) && isFinite(p.alpha) && p.size > 0 && isFinite(p.rot), p.kind);
          assert.ok(SPRITES.has(p.sprite), 'sprite ' + p.sprite);
          for (const k of ['sprite', 'x', 'y', 'size', 'rot', 'flipX', 'alpha', 'layer']) assert.ok(p[k] !== undefined, p.kind + '.' + k);
          assert.strictEqual(!!p.glow, p.kind === 'firefly', 'glow only on fireflies (' + p.kind + ')');
          if (p.kind === 'star') assert.ok(p.y < hz, 'star below horizon');
          if (p.kind === 'burst') continue;
          if (p.layer === 'front') assert.ok(p.alpha <= 0.55 + 1e-9);
          if (p.y > hz + 0.5 * (Hh - hz) && Math.abs(p.x - W / 2) < 0.25 * W) assert.ok(p.alpha < 0.05, p.kind + ' in the lane band near Tansy');
        }
      }
      const kinds = new Set(wx.particles.filter(p => p.kind !== 'burst' && !p.dying).map(p => p.kind));
      for (const k of ZONE_KINDS[z]) assert.ok(kinds.has(k), 'zone ' + z + ' has ' + k + ' (' + [...kinds] + ')');
      assert.ok(wx.particles.length >= 15, 'zone ' + z + ' has ambient particles');
    }
    assert.ok(maxN < 160, 'max ' + maxN);
    wx.resize(Hh, W); wx.update(1 / 60, 5); assert.ok(wx.particles.length < 160);
  }
});

test('weather: setTime drives the sunset fireflies and switches zones; motion models (dragonfly darts, leaf pendulum, firefly blink)', () => {
  const wx = new TD.Weather({ width: 960, height: 540, seed: 5 }); wx.setHorizon(216);
  assert.strictEqual(wx.setGravity, undefined, 'no gravity any more');
  for (const f of ['setLevel', 'setZone', 'setSeason', 'setTime', 'setHorizon', 'resize', 'update', 'burst']) assert.strictEqual(typeof wx[f], 'function', f);
  assert.ok(wx.ambient && 'tint' in wx.ambient && 'shimmer' in wx.ambient);
  const live = k => wx.particles.filter(p => p.kind === k && !p.dying).length;
  wx.setTime(2.1); for (let i = 0; i < 60; i++) wx.update(1 / 60, 7);
  assert.strictEqual(wx.zone, 2, 'setTime switched to sunset'); assert.strictEqual(live('firefly'), 0, 'no fireflies early in the sunset');
  wx.setTime(2.95); for (let i = 0; i < 60; i++) wx.update(1 / 60, 7);
  assert.ok(live('firefly') >= 5, 'fireflies near the end of the sunset: ' + live('firefly'));
  wx.setTime(3.2); for (let i = 0; i < 120; i++) wx.update(1 / 60, 7);
  assert.strictEqual(wx.zone, 3); assert.ok(live('firefly') >= 20 && live('star') >= 30, 'night: ' + live('firefly') + ' fireflies');
  // firefly blink: alpha swings between dim and bright
  const ff = wx.particles.find(p => p.kind === 'firefly' && p.layer === 'back' && p.y < 216);
  let lo = 9, hi = 0; for (let i = 0; i < 300; i++) { wx.update(1 / 60, 0); lo = Math.min(lo, ff.alpha); hi = Math.max(hi, ff.alpha); }
  assert.ok(hi > 3 * lo && hi > 0.5, 'blinks ' + lo.toFixed(2) + '..' + hi.toFixed(2));
  // leaves: pendulum (x swings both ways, falls)
  wx.setLevel(2, { instant: true }); wx.setTime(2.2);
  const lf = wx.particles.find(p => p.kind === 'leaf'); const y0 = lf.y; let xmin = 1e9, xmax = -1e9;
  for (let i = 0; i < 240; i++) { wx.update(1 / 60, 0); xmin = Math.min(xmin, lf.x); xmax = Math.max(xmax, lf.x); }
  assert.ok(lf.y > y0 && xmax - xmin > 10, 'leaf swings ' + (xmax - xmin).toFixed(1));
  // dragonflies: hover then dart (speed has long slow stretches and fast bursts)
  wx.setLevel(1, { instant: true }); wx.setTime(1.3);
  const df = wx.particles.find(p => p.kind === 'dragonfly'); let slow = 0, fast = 0, px = df.x, py = df.y;
  for (let i = 0; i < 600; i++) { wx.update(1 / 60, 0); const v = Math.hypot(df.x - px, df.y - py) * 60; px = df.x; py = df.y; if (v < 20) slow++; if (v > 120) fast++; }
  assert.ok(slow > 100 && fast > 5, 'hover ' + slow + ' / dart ' + fast);
  // dawn mist stays low over the far floor
  wx.setLevel(0, { instant: true });
  for (const p of wx.particles.filter(q => q.kind === 'mist')) assert.ok(p.y > 216 - 20 && p.y < 216 + 0.3 * (540 - 216) && p.layer === 'back');
});

// ---------- run ----------
let fails = 0;
const t0 = Date.now();
for (const t of tests) {
  const s = Date.now();
  try { t.fn(); console.log('PASS ' + t.name + ' (' + (Date.now() - s) + ' ms)'); }
  catch (e) { fails++; console.log('FAIL ' + t.name + '\n      ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n      ') : e)); }
}
console.log('\n' + (tests.length - fails) + '/' + tests.length + ' passed in ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
process.exit(fails ? 1 : 0);
