#!/usr/bin/env node
// Fen's Kite Kingdom — headless unit tests for rng / world / weather / bot (node, no deps).
// Run from projects/daily-game/fox-cloud-kite:   node tests/unit/run.js
'use strict';
const assert = require('assert');
const { load } = require('./load');

const FK = load();
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
const H = 1 / 120;
const J = v => JSON.parse(JSON.stringify(v));
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, (m || '') + ' got ' + a + ' want ' + b + ' ±' + tol);
const TAU = Math.PI * 2;
const wrap = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const angOf = v => Math.atan2(v.y, v.x);

// ---------- helpers ----------
function world(seed, cfg, level) {
  const w = new FK.World({ seed: seed || 1, config: Object.assign({ readyTime: 0 }, cfg) });
  if (level) w.startLevel(level);
  w.update(H * 2);
  assert.strictEqual(w.state, 'playing');
  w.drainEvents();
  return w;
}
// no wind at all (pure snake-engine tests)
function calm(w) { w.cfg.windPush = 0; w._windBase = 0; w.wind.x = w.wind.y = w.wind.strength = 0; w._windT.x = w._windT.y = 0; w.windNext.x = w.windNext.y = w.windNext.strength = 0; }
function quiet(w) { w.cfg.notesOnField = 0; w.notes.length = 0; calm(w); }
// a fixed wind (no gusts)
function setWind(w, x, y) { w._gustT = 1e9; w._warned = false; w.gustWarn = 0; w._windT.x = w.wind.x = x; w._windT.y = w.wind.y = y; w.wind.strength = Math.hypot(x, y); }
function steps(w, n, each) { for (let i = 0; i < n; i++) { if (each && each(i) === false) return i; w.update(H); } return n; }
function loop(n, fn) { for (let i = 0; i < n; i++) fn(i); }
function run(w, seconds, each) { return steps(w, Math.round(seconds / H), each); }
// append n gems to the tail (as if caught) without finishing the song
function grow(w, n, settle) {
  w.songTarget = 999;
  for (let i = 0; i < n; i++) w._pick({ x: w.hero.x, y: w.hero.y, kind: i % 4, worth: 1, state: 'idle' });
  w.drainEvents();
  if (settle !== false) for (const t of w.trail) t.join = 1;
}
// move Fen somewhere and give her a fresh straight path history behind her
function teleport(w, x, y, heading) {
  const s = w.hero; heading = heading || 0;
  s.x = s._px = x; s.y = s._py = y; s.heading = heading; s.turn = 0;
  w._pathLen = 0; w._pathHead = -1;
  for (let k = 200; k >= 0; k--) w._pushPath(x - Math.cos(heading) * k * 3, y - Math.sin(heading) * k * 3);
}
function inside(w, x, y, m) { const A = w.arena; return x >= A.x0 + m - 1e-6 && x <= A.x1 - m + 1e-6 && y >= A.y0 + m - 1e-6 && y <= A.y1 - m + 1e-6; }
function snapshot(w) {
  return J({ g: w.getState(), s: w.hero, trail: w.trail, notes: w.notes, score: w.score,
    wind: w.wind, next: w.windNext, warn: w.gustWarn, windT: w._windT, gustT: w._gustT, gusts: w.gusts });
}
function playGame(seed, diff, skill, maxS, stopLevel) {
  const w = new FK.World({ seed, config: FK.DIFFICULTY[diff || 'normal'] });
  const bot = new FK.Bot(w, { skill, seed: seed * 3 + 1 });
  let t = 0; maxS = maxS || 600;
  while (w.state !== 'dead' && t < maxS && !(stopLevel !== undefined && w.levelsCleared >= stopLevel)) {
    bot.step(1 / 60); w.update(1 / 60); w.drainEvents(); t += 1 / 60;
  }
  return { w, t, bot };
}

// ---------- RNG ----------
test('rng: deterministic, in range, FK namespace, same API as the sister games; four planets', () => {
  const a = new FK.RNG(42), b = new FK.RNG(42), c = new FK.RNG('42x');
  for (let i = 0; i < 200; i++) { const x = a.next(); assert.strictEqual(x, b.next()); assert.ok(x >= 0 && x < 1); }
  for (const f of ['range', 'int', 'pick', 'chance', 'sign', 'gauss', 'fork']) assert.strictEqual(typeof c[f], 'function', f);
  for (let i = 0; i < 200; i++) { const k = c.int(2, 5); assert.ok(k >= 2 && k <= 5 && k === (k | 0)); }
  assert.deepStrictEqual(J(FK.BIOMES), ['Moon Meadow', 'Mars Sunset', 'Saturn Rings', 'Neptune Night']);
  assert.ok(FK.DIFFICULTY.easy && FK.DIFFICULTY.normal && FK.DIFFICULTY.hard);
});

// ---------- determinism ----------
test('world: same seed + same inputs → same state (any dt partition, incl. dt = 0.1 × 64), with gusts', () => {
  function script(w, t) {
    const k = Math.floor(t * 2 + 1e-9);
    if (k % 3 === 0) w.setDir(Math.cos(k), Math.sin(k)); else { w.setDir(0, 0); w.setTarget(480 + 300 * Math.sin(k), 300 + 150 * Math.cos(k * 1.7)); }
    if (k % 5 === 0) w.action();
  }
  function go(dt, total) {
    const w = new FK.World({ seed: 77 });
    let t = 0, g = 0;
    while (t < total - 1e-9) { script(w, t); w.update(dt); t += dt; g += w.drainEvents().filter(e => e.type === 'gust').length; }
    return [snapshot(w), g];
  }
  const a = go(1 / 60, 60), b = go(1 / 30, 60), c = go(0.5, 60);
  assert.deepStrictEqual(a, b); assert.deepStrictEqual(a, c);
  assert.ok(a[1] >= 4, 'gusts happened: ' + a[1]);
  // a bot game on Neptune (strongest gusts) is deterministic too
  function goBot() {
    const w = new FK.World({ seed: 78 }); w.startLevel(3);
    const bot = new FK.Bot(w, { skill: 0.7, seed: 4 });
    for (let i = 0; i < 40 * 60; i++) { bot.step(1 / 60); w.update(1 / 60); w.drainEvents(); }
    return snapshot(w);
  }
  assert.deepStrictEqual(goBot(), goBot());
  // high game speed: a single huge dt == many small ones (no inputs in between)
  const w1 = new FK.World({ seed: 5 }), w2 = new FK.World({ seed: 5 });
  w1.setTarget(100, 100); w2.setTarget(100, 100);
  w1.update(0.1 * 64);
  for (let i = 0; i < 64; i++) w2.update(0.1);
  assert.deepStrictEqual(snapshot(w1), snapshot(w2));
  assert.ok(w1._acc >= 0 && w1._acc < w1.cfg.step);
});

test('world: _px/_py saved at the start of each step on hero, trail, notes (incl. loose); no colour / gold / boop left', () => {
  const w = world(3);
  grow(w, 12);
  w._loosen(9, 12, w.hero.x, w.hero.y);
  run(w, 0.4);
  const before = { s: [w.hero.x, w.hero.y], t: w.trail.map(t => [t.x, t.y]), n: w.notes.map(n => [n.id, n.x, n.y]) };
  w.update(H);
  assert.deepStrictEqual([w.hero._px, w.hero._py], before.s);
  w.trail.forEach((t, i) => assert.deepStrictEqual([t._px, t._py], before.t[i]));
  for (const n of w.notes) { const b = before.n.find(q => q[0] === n.id); if (b) assert.deepStrictEqual([n._px, n._py], [b[1], b[2]]); }
  assert.ok(w.notes.some(n => n.state === 'loose' && (n._px !== n.x || n._py !== n.y)), 'a loose gem moved this step');
  for (const k of Object.keys(FK.CONFIG)) assert.ok(!/gold|color|colour|boop|wrong|recolor|oops|matchOn|boss|pillow/i.test(k), 'stale config key ' + k);
  for (const d of ['easy', 'normal', 'hard']) for (const k of Object.keys(FK.DIFFICULTY[d])) assert.ok(k in FK.CONFIG, d + ': unknown key ' + k);
  for (const k of ['color', 'colorLeft', 'wrongs', 'golds', 'goldStar', 'goldNow']) assert.strictEqual(w[k], undefined, 'removed: ' + k);
  // contract fields (DESIGN §5.1)
  for (const k of ['state', 'level', 'biome', 'lap', 'time', 'levelTime', 'score', 'hearts', 'heartsMax', 'song', 'songTarget', 'notesTotal', 'bonks', 'flips', 'gusts', 'gustWarn'])
    assert.ok(k in w, 'w.' + k);
  for (const k of ['x', 'y', 'heading', 'speed', 'turn', 'lean', 'jump', 'z', 'flip', 'dizzy', 'invuln', 'frame', 'facing', '_px', '_py']) assert.ok(k in w.hero, 'hero.' + k);
  for (const k of ['x', 'y', 'kind', 'z', 'phase', 'pop', 'worth', 'sx', 'sy', '_px', '_py']) assert.ok(k in w.trail[0], 'trail.' + k);
  for (const k of ['id', 'x', 'y', 'kind', 't', 'state', 'life', 'vx', 'vy', 'z', 'vz', 'heading', '_px', '_py']) assert.ok(k in w.notes[0], 'note.' + k);
  const g = w.getState();
  for (const k of ['wind', 'windNext', 'gustWarn', 'gusts']) assert.ok(k in g, 'getState().' + k);
  assert.ok(['x', 'y', 'strength'].every(k => k in g.wind && k in g.windNext));
});


// ---------- steering ----------
test('steering: turn rate capped, angular velocity eased (no snap), smooth heading, lean into turns', () => {
  const w = world(1); quiet(w);
  const c = w.cfg, s = w.hero;
  teleport(w, 480, 296);
  w.setDir(0, 1);                       // 90° to the right (clockwise)
  w.update(H);
  assert.ok(s.turn > 0 && s.turn < 0.15 * c.turnRate, 'first step is gentle: ' + s.turn);
  let maxTurn = 0, maxDH = 0, maxDW = 0, prevH = s.heading, prevW = s.turn, tFull = -1, leanOk = true;
  run(w, 1.2, i => {
    const dh = Math.abs(wrap(s.heading - prevH)), dw = Math.abs(s.turn - prevW);
    maxDH = Math.max(maxDH, dh); maxDW = Math.max(maxDW, dw); maxTurn = Math.max(maxTurn, Math.abs(s.turn));
    if (tFull < 0 && s.turn > 0.9 * c.turnRate) tFull = i * H;
    if (Math.abs(s.turn) > 0.5 && Math.sign(s.lean) !== Math.sign(s.turn)) leanOk = false;
    prevH = s.heading; prevW = s.turn;
  });
  assert.ok(maxTurn <= c.turnRate + 1e-9, 'turn ≤ turnRate');
  assert.ok(maxDH <= c.turnRate * H + 1e-9, 'heading changes ≤ turnRate·h per step');
  assert.ok(maxDW <= c.turnRate * (1 - Math.exp(-c.turnEase * H)) * 1.01, 'angular velocity eased: ' + maxDW);
  assert.ok(tFull > 0.05 && tFull < 0.4, 'reaches full turn rate in 0.05–0.4 s: ' + tFull);
  assert.ok(leanOk, 'lean has the sign of the turn');
  near(wrap(s.heading - Math.PI / 2), 0, 0.02, 'settles on the wanted heading');
  assert.ok(Math.abs(s.turn) < 0.1 && Math.abs(s.lean) < 0.2, 'turn and lean ease back to 0 on a straight line');
  assert.ok(Math.abs(s.lean) <= 1);
  // minimum turning radius ≈ speed / turnRate (≈ 36 px, DESIGN ≈ 38)
  const R = s.speed / c.turnRate;
  assert.ok(R > 30 && R < 45, 'min radius ' + R);
});

test('steering: pointer target within 24 px keeps the heading (no orbit jitter); far target is chased', () => {
  const w = world(2); quiet(w);
  const s = w.hero; teleport(w, 300, 300);
  run(w, 0.2, () => { w.setTarget(s.x + 10, s.y + 15); });
  assert.ok(Math.abs(s.turn) < 1e-6 && Math.abs(s.heading) < 1e-6, 'no turn inside the dead zone');
  w.setTarget(300, 480); run(w, 1.5);
  const d = Math.hypot(s.x - 300, s.y - 480);
  assert.ok(d < 120, 'chases the target: ' + d);
});

// ---------- edges ----------
test('edges: 10 min of random steering never leaves the arena and never sticks in a corner', () => {
  const w = world(9); quiet(w);
  const s = w.hero, r = new FK.RNG(4), m = w.cfg.heroR;
  let bounces = 0, win = [], stuck = 0, last = [s.x, s.y];
  const dipOk = [];
  loop(600 * 120, i => {
    if (i % 36 === 0) { if (r.chance(0.5)) w.setDir(r.range(-1, 1), r.range(-1, 1)); else { w.setDir(0, 0); w.setTarget(r.range(-100, 1060), r.range(-100, 640)); } }
    const sp = s.speed;
    w.update(H);
    for (const e of w.drainEvents()) if (e.type === 'bounce') { bounces++; dipOk.push(s.speed < sp); }
    assert.ok(inside(w, s.x, s.y, m), 'inside at step ' + i + ': ' + s.x + ',' + s.y);
    if (i % 360 === 0) {       // every 3 s Fen has travelled somewhere
      if (Math.hypot(s.x - last[0], s.y - last[1]) < 30) stuck++;
      last = [s.x, s.y];
    }
  });
  assert.ok(bounces > 50, 'bounces happen: ' + bounces);
  assert.ok(dipOk.filter(Boolean).length > bounces * 0.9, 'speed dips on a bounce');
  assert.ok(stuck <= 4, 'never stuck: ' + stuck);   // 200 windows; targetDead 48 (playtest) is no worse across 12 seeds than 24
  assert.strictEqual(w.bonks, 0);
});

test('edges: a head-on or corner hit glances off (never straight back into the trail)', () => {
  for (const [hx, hy, label] of [[-1, 0, 'left'], [0, 1, 'bottom'], [1, -1, 'corner TR'], [-1, 1, 'corner BL'], [-1, 0.05, 'near head-on']]) {
    const w = world(4); quiet(w);
    const s = w.hero, A = w.arena, c = w.cfg;
    const h0 = Math.atan2(hy, hx);
    // start 150 px from the wall/corner, with a long straight trail behind
    const tx = hx < 0 ? A.x0 + c.heroR : hx > 0 ? A.x1 - c.heroR : 480, ty = hy < 0 ? A.y0 + c.heroR : hy > 0 ? A.y1 - c.heroR : 296;
    s.x = tx - Math.cos(h0) * 150; s.y = ty - Math.sin(h0) * 150; s.heading = h0;
    if (Math.abs(hx) < 1e-9) s.x = 480; if (Math.abs(hy) < 0.1) s.y = hy ? s.y : 296;
    w._pathLen = 0; w._pathHead = -1;
    for (let k = 120; k >= 0; k--) w._pushPath(s.x - Math.cos(h0) * k * 3, s.y - Math.sin(h0) * k * 3);
    grow(w, 12);
    w.setDir(0, 0);                      // no wish: a pure bounce
    let h1 = null;
    run(w, 1.5, () => { for (const e of w.drainEvents()) if (e.type === 'bounce' && h1 === null) h1 = s.heading; });
    assert.ok(h1 !== null, label + ': bounced');
    const sep = Math.abs(wrap(h1 - (h0 + Math.PI)));
    // a corner only leaves a 90° cone: the glance is then limited to 45° − bounceMinIn (30°)
    const need = hx * hy !== 0 ? Math.min(c.bounceSep, Math.PI / 4 - c.bounceMinIn) : c.bounceSep;
    assert.ok(sep >= need - 0.02, label + ': glance away from straight back: ' + sep + ' ≥ ' + need);
    run(w, 3);
    assert.strictEqual(w.bonks, 0, label + ': no self-bonk after the bounce');
    // a kid holding the key into the bush: Fen slides along it (no loops back into the train)
    if (hx * hy === 0) {
      teleport(w, 480, 296, h0); grow(w, 0); run(w, 0.8);
      w.setDir(hx, hy);
      const d0 = [s.x, s.y];
      run(w, 3);
      assert.strictEqual(w.bonks, 0, label + ': holding into the bush slides without a bonk');
      assert.ok(Math.hypot(s.x - d0[0], s.y - d0[1]) > 200, label + ': slides along');
    }
    assert.ok(inside(w, s.x, s.y, c.heroR));
  }
});

// ---------- trail ----------
test('trail: notes sit at (i+1)·spacing of arc length behind Fen along her exact path', () => {
  const w = world(5); quiet(w);
  const s = w.hero, c = w.cfg; teleport(w, 200, 296);
  grow(w, 10);
  let t = 0;
  run(w, 4, () => { t += H; w.setDir(1, Math.sin(t * 3) * 1.4); });
  const p = {};
  for (let i = 0; i < w.trail.length; i++) {
    const it = w.trail[i];
    w.pathPoint((i + 1) * c.trailSpacing, p);
    near(it.x, p.x, 1e-6, 'x of ' + i); near(it.y, p.y, 1e-6, 'y of ' + i);
    const prev = i ? w.trail[i - 1] : s, d = Math.hypot(it.x - prev.x, it.y - prev.y);
    assert.ok(d <= c.trailSpacing + 1e-6 && d > c.trailSpacing * 0.75, 'chord ' + d);
    assert.ok(it.z >= 0 && it.z <= c.bounceAmp * 1.5 + 1e-9, 'bounce z ' + it.z);
  }
  // bouncy train: neighbouring notes are out of phase
  assert.ok(new Set(w.trail.map(t => t.z.toFixed(2))).size > 3);
  // a freshly picked note hops from the pickup spot to the end of the train
  w._pick({ x: s.x, y: s.y, kind: 1, state: 'idle' });
  const nt = w.trail[w.trail.length - 1];
  assert.ok(nt.join === 0 && nt.pop === 1);
  run(w, 0.3);
  assert.strictEqual(nt.join, 1);
  w.pathPoint(w.trail.length * c.trailSpacing, p);
  near(nt.x, p.x, 1e-6); near(nt.y, p.y, 1e-6);
});

// ---------- gems & scoring ----------
test('gems: every gem is catchable; scoring 10 + 2 × tail; song/index; spawn rules; kinds 0..3', () => {
  const w = world(6);
  const s = w.hero, c = w.cfg;
  calm(w);
  w.setArena(28, 76, 932, 516, [{ x: 860, y: 450, r: 50 }]);
  assert.strictEqual(w.notes.length, c.notesOnField);
  const got = [];
  for (let k = 0; k < 6; k++) {
    // put a gem right in front of Fen (any kind: no colour matching)
    const n = w.notes[k % w.notes.length]; n.x = s.x + Math.cos(s.heading) * 20; n.y = s.y + Math.sin(s.heading) * 20;
    for (const q of w.notes) if (q !== n) { q.x = 150; q.y = 450 - 60 * w.notes.indexOf(q); }   // others out of the way
    const len = w.trail.length, sc = w.score;
    let ev = null;
    run(w, 0.05, () => { for (const e of w.drainEvents()) if (e.type === 'note') ev = e; return !ev; });
    assert.ok(ev, 'note event');
    assert.strictEqual(ev.points, 10 + 2 * len); assert.strictEqual(ev.worth, 1); assert.strictEqual(ev.regrab, false);
    assert.strictEqual(w.score - sc, ev.points);
    assert.strictEqual(ev.song, len + 1); assert.strictEqual(ev.index, len);
    assert.strictEqual(w.song, w.trail.length);
    const t = w.trail[len];
    assert.ok(t.worth === 1 && t.sx === 0 && t.sy === 0 && t.kind === ev.kind);
    got.push(ev.points);
    run(w, 0.4, () => { w.setTarget(480, 296); });
  }
  assert.deepStrictEqual(got, [10, 12, 14, 16, 18, 20]);
  // spawn rules over many spawns
  const r = new FK.RNG(1), kinds = new Set();
  for (let k = 0; k < 300; k++) {
    s.x = r.range(60, 900); s.y = r.range(100, 490);
    w.notes.length = 0; w._fillNotes();
    for (const n of w.notes) {
      assert.ok(inside(w, n.x, n.y, c.spawnEdge), 'edge');
      assert.ok(Math.hypot(n.x - s.x, n.y - s.y) >= c.spawnMinDist - 1e-9, 'far from Fen');
      assert.ok(Math.hypot(n.x - 860, n.y - 450) >= 50 + c.noteR, 'not under the hop button');
      for (const t of w.trail) assert.ok(Math.hypot(n.x - t.x, n.y - t.y) >= c.spawnTrailClear, 'not on the tail');
      assert.strictEqual(n.state, 'spawn'); assert.strictEqual(n.worth, 1);
      kinds.add(n.kind);
    }
    assert.strictEqual(w.notes.length, c.notesOnField);
  }
  assert.deepStrictEqual([...kinds].sort(), [0, 1, 2, 3]);
  // loose gems don't count toward the field
  w.notes.length = 0; w._fillNotes(); grow(w, 3); w._loosen(0, 3, s.x, s.y); w._fillNotes();
  assert.strictEqual(w.notes.filter(n => n.state !== 'loose').length, c.notesOnField);
  assert.strictEqual(FK.DIFFICULTY.easy.notesOnField, 3); assert.strictEqual(FK.DIFFICULTY.normal.notesOnField, 4);
});

// ---------- bonks ----------
function orbitBonk(w) {
  // tight circle around a point 40 px to the right of Fen → runs into his own long trail
  const s = w.hero; teleport(w, 480, 296);
  let ev = null;
  run(w, 8, () => { w.setTarget(480 + 6, 296 + 40); for (const e of w.drainEvents()) if (e.type === 'bonk') { ev = e; return false; } });
  return ev;
}
test('self-bonk: −1 heart, cuts the trail at the hit note, cut notes scatter in arcs and can be re-grabbed', () => {
  const w = world(7); quiet(w);
  const c = w.cfg, s = w.hero;
  grow(w, 16);
  const ev = orbitBonk(w);
  assert.ok(ev, 'bonked');
  assert.strictEqual(w.hearts, c.heartsMax - 1); assert.strictEqual(ev.hearts, w.hearts);
  assert.ok(ev.lost > 0 && w.trail.length === 16 - ev.lost && w.trail.length >= c.safeNeck, 'cut at index ≥ safeNeck');
  assert.strictEqual(w.song, w.trail.length);
  assert.ok(s.invuln > c.invulnTime - 0.1 && s.dizzy > 0.5 && s.frame === 'ouch');
  const loose = w.notes.filter(n => n.state === 'loose');
  assert.strictEqual(loose.length, ev.lost);
  assert.ok(loose.every(n => n.vz > 0 && n.life === c.looseLife));
  // ballistic: z goes up then down, a little bounce, then rest; stays in the arena; moves outward
  const n0 = loose[0], x0 = n0.x, y0 = n0.y;
  let maxZ = 0, landed = 0, bounced = false, prevVz = n0.vz;
  w.setDir(0, 0); w.setTarget(null);
  w._collide = function () {};          // watch the flight without Fen grabbing them
  loop(120, () => {
    w.update(H);
    maxZ = Math.max(maxZ, n0.z);
    if (prevVz < 0 && n0.vz > 0) bounced = true;
    prevVz = n0.vz;
    for (const n of loose) assert.ok(inside(w, n.x, n.y, c.noteR));
  });
  assert.ok(maxZ > 10 && maxZ < 50, 'arc apex ' + maxZ);
  assert.ok(bounced, 'a little bounce');
  assert.strictEqual(n0.z, 0); assert.ok(Math.hypot(n0.vx, n0.vy) < 30, 'slides to a stop');
  assert.ok(Math.hypot(n0.x - x0, n0.y - y0) > 20, 'scattered outward');
  delete w._collide;
  // re-grab one: drive to it
  const tgt = loose[loose.length - 1];
  tgt.x = s.x + Math.cos(s.heading) * 18; tgt.y = s.y + Math.sin(s.heading) * 18;
  let rg = null, note = null;
  run(w, 0.2, () => { for (const e of w.drainEvents()) { if (e.type === 'regrab') rg = e; if (e.type === 'note') note = e; } });
  assert.ok(rg && note && note.regrab && note.points === c.regrabPoints, 'regrab counts as a note, 5 points');
  assert.strictEqual(w.trail.length, 16 - ev.lost + 1);
  // the others vanish after looseLife
  let gone = 0;
  run(w, c.looseLife, () => { for (const e of w.drainEvents()) if (e.type === 'loosegone') gone++; });
  assert.ok(gone >= 1 && w.notes.filter(n => n.state === 'loose').length === 0, 'loose notes pop after 4 s');
});

test('safe neck: notes 0..safeNeck−1 never bonk; note safeNeck does', () => {
  for (const diff of ['normal', 'easy']) {
    const cfg = Object.assign({}, FK.DIFFICULTY[diff], { trailSpacing: 1.2 });   // squash the train onto Fen
    let w = world(8, cfg); quiet(w);
    grow(w, w.cfg.safeNeck);
    run(w, 2);
    assert.strictEqual(w.bonks, 0, diff + ': neck is safe');
    w = world(8, cfg); quiet(w);
    grow(w, w.cfg.safeNeck + 1);
    run(w, 0.1);
    assert.strictEqual(w.bonks, 1, diff + ': note at index safeNeck bonks');
  }
  assert.strictEqual(FK.DIFFICULTY.easy.safeNeck, 8); assert.strictEqual(FK.DIFFICULTY.normal.safeNeck, 8); assert.strictEqual(FK.World.CONFIG.safeNeck, 4);
});

// ---------- hop ----------
test('hop: parabola z, hops over the kite tail, recharge + events', () => {
  const w = world(9, { trailSpacing: 3 }); quiet(w);
  const c = w.cfg, s = w.hero;
  grow(w, 8);
  assert.ok(w.action(), 'hop');
  assert.ok(!w.action(), 'not charged twice');
  let zs = [], ev = [];
  run(w, c.jumpTime + 0.05, () => { zs.push(s.z); ev.push(...w.drainEvents().map(e => e.type)); });
  assert.ok(ev.includes('land'));
  const zMax = Math.max(...zs), iMax = zs.indexOf(zMax);
  near(zMax, c.jumpHeight, 0.2, 'apex'); near(iMax * H, c.jumpTime / 2, 0.02, 'apex at half time');
  near(zs[Math.round(c.jumpTime * 0.25 / H)], 0.75 * c.jumpHeight, 0.5, 'parabola');
  assert.strictEqual(s.z, 0);
  // while airborne with z > airZ the squashed trail never bonked; landing on it does
  assert.ok(w.bonks <= 1);
  const air = zs.filter(z => z > c.airZ).length * H;
  assert.ok(air > 0.8 * c.jumpTime, 'mostly above the trail');
  // recharge
  let ready = -1;
  const w2 = world(9); quiet(w2); w2.action();
  run(w2, 4, i => { if (ready < 0 && w2.drainEvents().some(e => e.type === 'flipready')) ready = i * H; });
  near(ready, c.flipRecharge, 0.02, 'flipready after flipRecharge');
  // a real crossing: drive straight over a trail lying across the path, hop in time → no bonk
  const w3 = world(10); quiet(w3);
  const s3 = w3.hero;
  grow(w3, 14);
  // lay the trail as a vertical line at x = 600 (fake path: up the line, then a turn toward Fen)
  w3._pathLen = 0; w3._pathHead = -1;
  for (let k = 0; k <= 140; k++) w3._pushPath(600, 120 + k * 3);
  s3.x = 600; s3.y = 120 + 140 * 3 + 2;  // Fen at the end of that path
  w3._layoutTrail(0);
  const line = w3.trail.map(t => [t.x, t.y]);
  assert.ok(line.slice(4).every(p => Math.abs(p[0] - 600) < 1e-6));
  // freeze the trail where it is and drive across it
  w3._layoutTrail = function () {};
  s3.x = 450; s3.y = 380; s3.heading = 0; s3.turn = 0; w3.setDir(1, 0);
  run(w3, 2, () => { if (s3.x > 600 - 0.3 * s3.speed && s3.flip >= 1) w3.action(); });
  assert.strictEqual(w3.bonks, 0, 'hopped over');
  const w4 = world(10); quiet(w4); grow(w4, 14);
  w4._pathLen = 0; w4._pathHead = -1;
  for (let k = 0; k <= 140; k++) w4._pushPath(600, 120 + k * 3);
  w4.hero.x = 600; w4.hero.y = 542; w4._layoutTrail(0); w4._layoutTrail = function () {};
  w4.hero.x = 450; w4.hero.y = 380; w4.hero.heading = 0; w4.setDir(1, 0);
  run(w4, 2);
  assert.strictEqual(w4.bonks, 1, 'without the hop it bonks');
});

// ---------- levels ----------
test('song done → cleared (bonus hearts × 100, +1 heart) → next biome; biome cycles + laps', () => {
  const w = world(15); quiet(w);
  const c = w.cfg;
  w.hearts = 2;
  w.songTarget = 10;
  for (let i = 0; i < 9; i++) w._pick({ x: w.hero.x, y: w.hero.y, kind: 0, worth: 1, state: 'idle' });
  assert.strictEqual(w.state, 'playing');
  w.drainEvents();
  const sc = w.score;
  w._pick({ x: w.hero.x, y: w.hero.y, kind: 0, worth: 1, state: 'idle' });
  const ev = w.drainEvents().map(e => e.type);
  assert.deepStrictEqual(J(ev.filter(t => t === 'note' || t === 'songdone' || t === 'cleared')), ['note', 'songdone', 'cleared']);
  assert.strictEqual(w.state, 'cleared');
  assert.strictEqual(w.score - sc, 28 + 200);
  assert.strictEqual(w.hearts, 3);
  run(w, c.clearTime - 0.05);
  assert.strictEqual(w.state, 'cleared');
  let biomeEv = null;
  run(w, 0.1, () => { for (const e of w.drainEvents()) if (e.type === 'biome') biomeEv = e; });
  assert.ok(biomeEv && biomeEv.biome === 1 && biomeEv.level === 1);
  assert.ok(w.state === 'ready' || (w.state === 'playing' && w.levelTime < 0.1)); assert.strictEqual(w.level, 1); assert.strictEqual(w.trail.length, 0);
  assert.strictEqual(w.songTarget, 12); assert.strictEqual(w.hearts, 3);
  // hearts capped
  w.hearts = 3; w.state = 'playing'; w.songTarget = 1; w._pick({ x: 0, y: 0, kind: 0, worth: 1, state: 'idle' });
  assert.strictEqual(w.hearts, 3);
  // biome cycle + lap
  for (let i = 0; i < 10; i++) {
    w.startLevel(i);
    assert.strictEqual(w.biome, i % 4); assert.strictEqual(w.lap, Math.floor(i / 4));
    assert.strictEqual(w.songTarget, c.songTargets[i % 4] + c.songPerLap * Math.floor(i / 4));
    near(w._baseSpeed, (c.speed0 + c.speedPerBiome * (i % 4)) * Math.pow(c.speedLapMul, Math.floor(i / 4)), 1e-9);
  }
  // reset
  w.reset(); const e2 = w.drainEvents().map(e => e.type);
  assert.deepStrictEqual(J(e2), ['start', 'biome']);
  assert.ok(w.level === 0 && w.score === 0 && w.hearts === c.heartsMax && w.state === 'ready' && w.trail.length === 0);
  near(w.hero.x, 480, 1e-9); near(w.hero.y, 296, 1e-9); assert.strictEqual(w.hero.heading, 0);
  // easy / hard song lengths
  assert.strictEqual(new FK.World({ config: FK.DIFFICULTY.easy }).songTarget, 8);
  assert.strictEqual(new FK.World({ config: FK.DIFFICULTY.hard }).songTarget, 16);
  assert.deepStrictEqual(J(FK.World.CONFIG.songTargets), [10, 12, 14, 16], 'REQUIREMENT: 10 / 12 / 14 / 16 on Normal');
  assert.deepStrictEqual(J(FK.BIOMES), ['Moon Meadow', 'Mars Sunset', 'Saturn Rings', 'Neptune Night']);
  assert.strictEqual(new FK.World({ config: FK.DIFFICULTY.easy }).hearts, 5);
});

test('dead: last heart → dead {score}, Fen glides to a stop, no flip', () => {
  const w = world(16); quiet(w);
  w.hearts = 1; grow(w, 16);
  orbitBonk(w);
  assert.strictEqual(w.state, 'dead');
  run(w, 3);
  assert.strictEqual(w.hero.speed, 0);
  assert.ok(!w.action());
});

// ---------- arena ----------
test('setArena at runtime (landscape → portrait 560×1100 → back) keeps everything inside', () => {
  const w = new FK.World({ seed: 17 });
  const bot = new FK.Bot(w, { skill: 1, seed: 2 });
  const check = (label) => {
    const c = w.cfg, s = w.hero;
    assert.ok(inside(w, s.x, s.y, c.heroR), label + ' hero');
    for (const t of w.trail) assert.ok(inside(w, t.x, t.y, c.heroR - 1e-6), label + ' trail ' + t.x + ',' + t.y);
    for (const n of w.notes) assert.ok(inside(w, n.x, n.y, c.noteR), label + ' note');
  };
  const play = (sec, label) => { let t = 0; while (t < sec) { bot.step(1 / 60); w.update(1 / 60); w.drainEvents(); t += 1 / 60; check(label); } };
  play(14.5, 'landscape');
  assert.ok(w.trail.length > 2);
  const avoid = [{ x: 500, y: 1040, r: 50 }];
  w.setArena(28, 100, 532, 1072, avoid); check('portrait');
  for (const n of w.notes) if (n.state !== 'loose') assert.ok(Math.hypot(n.x - 500, n.y - 1040) > 50, 'not under the button');
  play(25, 'portrait');
  w.setArena(28, 76, 932, 516, []); check('back');
  play(10, 'back');
  w.setArena(28, 76, 932, 516, []); check('same arena is a no-op');
});

// ---------- wind (the twist, every planet) ----------
test('wind: per difficulty × planet — breeze ×0.35 at the start, first gust 2–3 s after go, then every 6–9 s, ≥ 60° turns, strength windMin..1 × base', () => {
  assert.strictEqual(FK.DIFFICULTY.easy.windPush, 13); assert.strictEqual(FK.DIFFICULTY.normal.windPush, 24); assert.strictEqual(FK.DIFFICULTY.hard.windPush, 34);
  assert.deepStrictEqual(J(FK.CONFIG.windBiomeMul), [0.6, 1, 1.15, 1.3]);
  let total = 0;
  for (const diff of ['easy', 'normal', 'hard']) {
    const caps = [];
    for (let b = 0; b < 4; b++) {
      const w = new FK.World({ seed: 50 + b, config: Object.assign({}, FK.DIFFICULTY[diff], { readyTime: 0.5, notesOnField: 0 }) });
      if (b) w.startLevel(b);
      const c = w.cfg, base = c.windPush * c.windBiomeMul[b];
      caps.push(base);
      near(w.levelInfo(b).wind, base, 1e-9);
      near(Math.hypot(w._windT.x, w._windT.y), base * c.windBreeze, 1e-9, 'breeze');
      w.songTarget = 1e9;
      let go = null, prevT = angOf(w._windT), gusts = [], warns = [], maxS = 0;
      run(w, 120, () => {
        w.setTarget(480 + 330 * Math.sin(w.time * 0.6), 296 + 160 * Math.cos(w.time * 0.83));
        for (const e of w.drainEvents()) {
          if (e.type === 'go') go = w.time;
          if (e.type === 'gustwarn') { warns.push({ t: w.time, e }); near(e.lead, c.gustLead, H + 1e-9, 'lead'); }
          if (e.type === 'gust') {
            gusts.push({ t: w.time, e });
            const a = angOf(e);
            assert.ok(Math.abs(wrap(a - prevT)) >= c.gustTurnMin - 1e-9, diff + ' b' + b + ': gust turns ≥ 60°: ' + Math.abs(wrap(a - prevT)));
            prevT = a;
            assert.ok(e.strength >= base * c.windMin - 1e-9 && e.strength <= base + 1e-9, 'strength ' + e.strength);
            near(Math.hypot(e.x, e.y), e.strength, 1e-9);
          }
        }
        maxS = Math.max(maxS, w.wind.strength);
        near(w.wind.strength, Math.hypot(w.wind.x, w.wind.y), 1e-9);
      });
      assert.ok(go !== null);
      const first = gusts[0].t - go;
      assert.ok(first >= c.gustFirst[0] - 2 * H && first <= c.gustFirst[1] + 2 * H, 'first gust ' + first + ' s after go');
      for (let i = 1; i < gusts.length; i++) { const d = gusts[i].t - gusts[i - 1].t; assert.ok(d >= c.gustEvery[0] - 2 * H && d <= c.gustEvery[1] + 2 * H, 'gust gap ' + d); }
      assert.ok(gusts.length >= 13 && gusts.length <= 20, 'gusts in 2 min: ' + gusts.length);
      assert.strictEqual(w.gusts, gusts.length);
      assert.ok(maxS <= base + 1e-9 && maxS >= base * c.windMin * 0.95, diff + ' planet ' + b + ': max wind ' + maxS + ' / ' + base);
      total += gusts.length;
    }
    assert.ok(caps[0] < caps[1] && caps[1] < caps[2] && caps[2] < caps[3], 'Moon gentle … Neptune strongest');
  }
  assert.ok(total > 150);
});

test('wind: every gust is announced gustLead (1.5 s) ahead — windNext = the gust, gustWarn counts down only in that window', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    const w = world(60, Object.assign({}, FK.DIFFICULTY[diff], { notesOnField: 0 }), 2); w.songTarget = 1e9;
    const c = w.cfg;
    let warn = null, n = 0, prevWarn = 0;
    run(w, 90, () => {
      w.setTarget(480 + 330 * Math.sin(w.time * 0.6), 296 + 160 * Math.cos(w.time * 0.83));
      const evs = w.drainEvents();
      for (const e of evs) {
        if (e.type === 'gustwarn') {
          assert.strictEqual(warn, null, 'one warning per gust');
          warn = { t: w.time, x: e.x, y: e.y, s: e.strength };
          assert.deepStrictEqual(J({ x: w.windNext.x, y: w.windNext.y, strength: w.windNext.strength }), J({ x: e.x, y: e.y, strength: e.strength }));
        }
        if (e.type === 'gust') {
          assert.ok(warn, 'a warning came first');
          near(w.time - warn.t, c.gustLead, H + 1e-9, 'warned gustLead ahead');
          assert.deepStrictEqual([e.x, e.y, e.strength], [warn.x, warn.y, warn.s], 'the gust is what was announced');
          assert.deepStrictEqual([w._windT.x, w._windT.y], [e.x, e.y]);
          warn = null; n++;
        }
      }
      if (warn) {
        assert.ok(w.gustWarn > 0 || evs.some(e => e.type === 'gust'));
        assert.ok(w.gustWarn <= prevWarn + 1e-12 || prevWarn === 0, 'counts down');
        near(w.gustWarn, c.gustLead - (w.time - warn.t), H + 1e-9);
      } else assert.strictEqual(w.gustWarn, 0, 'gustWarn is 0 outside the warning window');
      prevWarn = w.gustWarn;
    });
    assert.ok(n >= 9, diff + ': gusts ' + n);
  }
  // debug hook: gustNow(angle) → warning now, gust in gustLead s, in that direction
  const w = world(61); w.drainEvents();
  w.gustNow(Math.PI / 2);
  const ev = w.drainEvents().find(e => e.type === 'gustwarn');
  assert.ok(ev && Math.abs(wrap(angOf(ev) - Math.PI / 2)) < 1e-9);
  let g = null; run(w, w.cfg.gustLead + 0.02, () => { for (const e of w.drainEvents()) if (e.type === 'gust') g = e; });
  assert.ok(g && Math.abs(wrap(angOf(g) - Math.PI / 2)) < 1e-9);
});

test('wind: eases, never snaps (bounded Δ per step, also across level changes); no gusts outside playing', () => {
  // a 4-minute bot game through several planets on Hard (strongest wind): |Δwind| per 1/120 s step is a first-order lag
  const w = new FK.World({ seed: 62, config: FK.DIFFICULTY.hard });
  const bot = new FK.Bot(w, { skill: 1, seed: 3 }), c = w.cfg, e = 1 - Math.exp(-c.windEase * H);
  let maxD = 0, maxRatio = 0, levels = new Set(), px = w.wind.x, py = w.wind.y, outside = 0;
  for (let i = 0; i < 240 * 120; i++) {
    const tx = w._windT.x, ty = w._windT.y, st = w.state;
    if (i % 2 === 0) bot.step(H * 2);
    w.update(H);
    const d = Math.hypot(w.wind.x - px, w.wind.y - py), gap = Math.hypot(tx - px, ty - py);
    levels.add(w.level);
    maxD = Math.max(maxD, d);
    // same target before and after this step (a gust / new level swaps it at the start of the step): Δ = gap·e exactly
    if (gap > 1e-6 && tx === w._windT.x && ty === w._windT.y) maxRatio = Math.max(maxRatio, d / gap);
    for (const ev of w.drainEvents()) if ((ev.type === 'gust' || ev.type === 'gustwarn') && st !== 'playing') outside++;
    if (st !== 'playing' && w.state !== 'playing') assert.strictEqual(w.gustWarn, 0);
    px = w.wind.x; py = w.wind.y;
  }
  const cap = 34 * 1.3;
  assert.ok(levels.size >= 3, 'crossed level changes: ' + levels.size);
  assert.ok(maxRatio <= e * (1 + 1e-6), 'first-order lag: ' + maxRatio + ' ≤ ' + e);
  assert.ok(maxD <= 2 * cap * e + 1e-9, 'max |Δwind| per step ' + maxD.toFixed(4) + ' px/s (≤ ' + (2 * cap * e).toFixed(4) + ')');
  assert.strictEqual(outside, 0, 'no gust events outside playing');
  // 'ready' (3 s): no warning, no gust, the breeze blows (Fen drifts with it)
  const r = new FK.World({ seed: 63, config: { readyTime: 3 } });
  let evs = []; run(r, 2.9, () => { evs.push(...r.drainEvents().map(x => x.type)); });
  assert.ok(!evs.includes('gust') && !evs.includes('gustwarn') && r.gusts === 0 && r.gustWarn === 0);
  near(r.wind.strength, r.cfg.windPush * 0.6 * 0.35, 1e-6, 'the breeze blows during ready');
  // a level cleared during a warning: the warning is cancelled, no gust in 'cleared', the next level starts fresh
  const w2 = world(64); w2.cfg.notesOnField = 0; w2.notes.length = 0;
  w2.gustNow(0); assert.ok(w2.gustWarn > 0);
  w2.songTarget = 1; w2._pick({ x: 0, y: 0, kind: 0, worth: 1, state: 'idle' });
  assert.strictEqual(w2.state, 'cleared'); w2.drainEvents();
  run(w2, w2.cfg.clearTime - 0.05, () => { assert.strictEqual(w2.gustWarn, 0); assert.ok(!w2.drainEvents().some(x => x.type === 'gust' || x.type === 'gustwarn')); });
  // dead: no gusts; the wind dies down
  const w3 = world(65); w3._die(); w3.drainEvents();
  run(w3, 30, () => { assert.ok(!w3.drainEvents().some(x => x.type === 'gust' || x.type === 'gustwarn')); });
  assert.ok(w3.wind.strength < 0.01);
});

test('wind: Fen drifts (position only, heading untouched); idle gems 0.25×, loose 1×; gems stay inside and out of avoid circles', () => {
  const w = world(52); quiet(w); const s = w.hero, c = w.cfg;
  teleport(w, 480, 296, 0); w.setDir(1, 0);
  setWind(w, 0, 24);
  run(w, 1);
  near(s.heading, 0, 1e-9, 'heading not changed by the wind');
  near(s.y - 296, 24, 0.5, 'drifted 24 px down in 1 s');
  const mkN = (x, y, st) => { const n = { id: w._nextId++, x, y, kind: 1, worth: 1, t: 1, state: st, life: st === 'loose' ? 99 : 0, vx: 0, vy: 0, z: 0, vz: 0, heading: 0, _px: x, _py: y }; w.notes.push(n); return n; };
  w._collide = function () {}; w._stepHero = function () {};
  const idle = mkN(300, 200, 'idle'), loose = mkN(600, 200, 'loose');
  w.update(H * 120);
  near(idle.y - 200, 24 * c.windStarMul, 0.1, 'idle 0.25×'); near(loose.y - 200, 24, 0.1, 'loose 1×');
  // 60 s of strong wind into a corner with an avoid circle there: stays ≥ spawnEdge inside, out of the circle
  w.setArena(28, 76, 932, 516, [{ x: 860, y: 450, r: 60 }]);
  w.notes.length = 0;
  const many = []; for (let k = 0; k < 8; k++) many.push(mkN(200 + k * 80, 150 + (k % 3) * 100, 'idle'));
  setWind(w, 60, 40);
  run(w, 60, () => {
    for (const n of many) {
      assert.ok(inside(w, n.x, n.y, c.spawnEdge - 1e-6), 'idle gem inside the spawn margin');
      assert.ok(Math.hypot(n.x - 860, n.y - 450) >= 60 + c.noteR + 4 - 1e-6, 'out of the avoid circle');
    }
  });
  assert.ok(many.every(n => n.x > 700 && n.y > 300), 'all blown downwind to the bank / the circle');
});

test('wind: Fen is never pinned — 10 min of random steering on Hard Neptune; escapes any bank against the strongest wind', () => {
  const w = world(53, Object.assign({}, FK.DIFFICULTY.hard, { notesOnField: 0 }), 3); w.songTarget = 1e9;
  const s = w.hero, r = new FK.RNG(5), m = w.cfg.heroR, A = w.arena;
  let stuck = 0, stuckWall = 0, last = [s.x, s.y], gusts = 0;
  loop(600 * 120, i => {
    if (i % 36 === 0) { if (r.chance(0.5)) w.setDir(r.range(-1, 1), r.range(-1, 1)); else { w.setDir(0, 0); w.setTarget(r.range(-100, 1060), r.range(-100, 640)); } }
    w.update(H);
    gusts += w.drainEvents().filter(e => e.type === 'gust').length;
    assert.ok(inside(w, s.x, s.y, m), 'inside at step ' + i);
    if (i % 360 === 0 && i > 0) {
      if (Math.hypot(s.x - last[0], s.y - last[1]) < 30) {
        stuck++;
        if (Math.min(s.x - A.x0, A.x1 - s.x, s.y - A.y0, A.y1 - s.y) < m + 40) stuckWall++;
      }
      last = [s.x, s.y];
    }
  });
  assert.ok(gusts > 60, 'gusts ' + gusts);
  // "stuck" windows are the random finger parking inside the dead zone; pinned on a bank by a gust would be stuckWall
  assert.ok(stuck <= 8, 'rarely parked: ' + stuck);
  assert.ok(stuckWall <= 1, 'never pinned on a bank: ' + stuckWall);
  // each bank, the strongest wind of the game (Hard Neptune, lap 0 cap, and 2× that) blowing INTO it, Fen pressed on it
  for (const mul of [1, 2]) {
    for (const [nx, ny] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const v = world(54, FK.DIFFICULTY.hard, 3); quiet(v);
      const W = 34 * 1.3 * mul, s2 = v.hero, B = v.arena, r0 = v.cfg.heroR;
      const x0 = nx < 0 ? B.x0 + r0 : nx > 0 ? B.x1 - r0 : 480, y0 = ny < 0 ? B.y0 + r0 : ny > 0 ? B.y1 - r0 : 296;
      teleport(v, x0, y0, Math.atan2(-nx, ny));          // flying along the bank
      setWind(v, nx * W, ny * W);
      run(v, 1, () => { v.setDir(nx === 0 ? 1 : 0, ny === 0 ? 1 : 0); });   // held on the bank: slides along it
      v.setDir(-nx, -ny);                                 // now fly away from it
      let t = -1;
      run(v, 3, i => { if (t < 0 && Math.abs((nx ? s2.x - x0 : s2.y - y0)) > 120) t = i * H; });
      assert.ok(t > 0 && t < 1.6, 'wind ' + W.toFixed(0) + ' px/s into bank ' + nx + ',' + ny + ': escaped 120 px in ' + t + ' s');
      assert.strictEqual(v.bonks, 0);
    }
  }
});

test('wind: never makes a bonk unavoidable — the tail follows her drifted path; straight flight in any max crosswind never bonks', () => {
  for (let k = 0; k < 8; k++) {
    const w = world(55, FK.DIFFICULTY.hard, 3); quiet(w);
    teleport(w, 120, 296, 0); grow(w, 20);
    const a = k * TAU / 8, W = 34 * 1.3;
    setWind(w, Math.cos(a) * W, Math.sin(a) * W);
    let pathOk = true;
    run(w, 3.5, i => {
      w.setDir(1, 0);
      if (!i) return;                                     // (grow() stacks the gems on Fen until the first layout)
      const p = {};
      for (let i = 0; i < w.trail.length; i++) { w.pathPoint((i + 1) * w.cfg.trailSpacing, p); if (Math.hypot(p.x - w.trail[i].x, p.y - w.trail[i].y) > 1e-6) pathOk = false; }
    });
    assert.ok(pathOk, 'the tail stays on her (drifted) path');
    assert.strictEqual(w.bonks, 0, 'no bonk in a ' + (a * 180 / Math.PI).toFixed(0) + '° wind');
  }
});

// ---------- kite-tail flutter ----------
test('flutter: cosmetic sx/sy per tail gem — streams downwind (tip furthest), damped spring, ≤ flutterMax; collisions ignore it', () => {
  const w = world(57); quiet(w); const c = w.cfg;
  teleport(w, 150, 296, 0); grow(w, 12);
  setWind(w, 0, 30);
  run(w, 3, () => { w.setDir(1, 0); });
  const T = w.trail, n = T.length;
  // steady target: wind × gain × (0.3 + 0.7 i/(n−1)) + a ±2.2 px wave across the wind (here along x)
  near(T[n - 1].sy, 30 * c.flutterGain, 0.6, 'tip streams downwind');
  near(T[0].sy, 30 * c.flutterGain * 0.3, 0.5, 'first gem streams less');
  assert.ok(T[n - 1].sy > T[0].sy + 3, 'tip furthest');
  assert.ok(T.every(t => Math.abs(t.sx) <= c.flutterWave * 1.6 + 1e-6), 'small flutter across the wind');
  const xs = []; run(w, 1, () => { w.setDir(1, 0); xs.push(T[n - 1].sx); });
  assert.ok(Math.max(...xs) - Math.min(...xs) > 1.5, 'the tip flutters');
  // a gust: no snap, at most one soft overshoot, ≤ flutterMax; 10 min of Hard Neptune gusts + random flying
  const v = world(58, Object.assign({}, FK.DIFFICULTY.hard, { notesOnField: 0 }), 3); v.songTarget = 1e9;
  grow(v, 30);
  const r = new FK.RNG(9);
  let maxS = 0, maxStep = 0, prev = v.trail.map(t => [t.sx, t.sy]);
  loop(600 * 120, i => {
    if (i % 60 === 0) v.setTarget(r.range(80, 880), r.range(120, 470));
    v.update(H);
    v.trail.forEach((t, j) => {
      const L = Math.hypot(t.sx, t.sy); maxS = Math.max(maxS, L);
      if (prev[j]) maxStep = Math.max(maxStep, Math.hypot(t.sx - prev[j][0], t.sy - prev[j][1]));
      assert.ok(isFinite(t.sx) && isFinite(t.sy));
    });
    prev = v.trail.map(t => [t.sx, t.sy]);
  });
  assert.ok(maxS <= c.flutterMax + 1e-9 && maxS > 5, 'bounded by flutterMax: ' + maxS);
  assert.ok(maxStep < 0.5, 'smooth (≤ 0.5 px per 1/120 s step): ' + maxStep);
  // collisions use the path: a huge wind (flutter pinned at 9 px) bonks at exactly the same step as no flutter at all
  function bonkStep(noFlutter) {
    const u = world(59); quiet(u); grow(u, 16);
    u._flutter = noFlutter ? function () {} : function () { for (const t of this.trail) { t.sx = 9; t.sy = -9; } };
    teleport(u, 480, 296);
    let at = -1;
    run(u, 8, i => { u.setTarget(486, 336); if (u.bonks && at < 0) { at = i; return false; } });
    return at;
  }
  const a1 = bonkStep(true), a2 = bonkStep(false);
  assert.ok(a1 > 0 && a1 === a2, 'same bonk step with / without flutter: ' + a1 + ' / ' + a2);
});

// ---------- weather (planets) ----------
test('weather: bounded particle counts for 6 sizes × 4 planets (incl. 720×1600) with bursts, hops, gusts and switches; valid fields; deterministic', () => {
  const sizes = [[960, 540], [560, 1100], [720, 1600], [1280, 540], [320, 480], [960, 960]];
  const sprites = new Set(FK.Weather.SPRITES);
  assert.deepStrictEqual(J(FK.Weather.SPRITES.slice().sort()), ['dust', 'glint', 'puff', 'ringbit', 'ripple', 'seed', 'snow', 'sparkle', 'streak', 'wisp']);
  let worst = 0; const per = [0, 0, 0, 0];
  for (const [W, Hh] of sizes) {
    for (let b = 0; b < 4; b++) {
      const wx = new FK.Weather({ width: W, height: Hh, seed: b + 1 });
      wx.setBiome(b, { instant: true });
      const env = { hero: { x: W / 2, y: Hh / 2, jump: 0, turn: 4, heading: 0, z: 0, speed: 150 }, wind: { x: 40, y: -15 } };
      let max = 0;
      for (let k = 0; k < 600; k++) {
        if (k % 40 === 0) for (const sp of ['puff', 'ripple', 'sparkle', 'wisp']) wx.burst(sp, W / 3, Hh / 2, 12);
        env.hero.jump = k % 50 < 20 ? 0.1 : 0; env.hero.z = env.hero.jump ? 12 : 0;      // a hop every 1.7 s
        if (k % 200 === 100) { const a = k / 30; env.wind = { x: Math.cos(a) * 44, y: Math.sin(a) * 44 }; }  // gusts
        if (k === 300) wx.setBiome((b + 1) % 4);
        if (k === 450) wx.setBiome(b);                     // and straight back
        wx.update(1 / 30, env);
        max = Math.max(max, wx.particles.length);
        for (const p of wx.particles) {
          assert.ok(sprites.has(p.sprite), p.sprite);
          assert.ok(p.layer === 'back' || p.layer === 'front');
          assert.ok(p.alpha >= 0 && p.alpha <= 1 && isFinite(p.x) && isFinite(p.y) && isFinite(p.rot) && isFinite(p.flipX) && p.size > 0, 'fields ' + p.kind);
          assert.ok(typeof p.kind === 'string' && isFinite(p.depth) && Number.isInteger(p.biome));
          if (p.sprite === 'streak') { assert.ok(p.w > 0 && p.h > 0); near(p.h, p.size / 6, 1e-9); }
          else assert.ok(!p.w && !p.h, 'square sprites carry no w/h');
        }
      }
      worst = Math.max(worst, max); per[b] = Math.max(per[b], max);
      assert.ok(max < 160, W + 'x' + Hh + ' planet ' + b + ': ' + max);
      assert.ok(wx.particles.length > 10, 'something to see');
    }
  }
  console.log('      worst particle count per planet (6 sizes, bursts + hops + gusts + switches): ' + per.join(' / ') + ' (cap 158)');
  // resize keeps the bound
  const wx = new FK.Weather({ width: 960, height: 540, seed: 3 }); wx.setBiome(3, { instant: true });
  wx.resize(720, 1600); for (let k = 0; k < 400; k++) wx.update(1 / 30, { wind: { x: 44, y: 0 } }); assert.ok(wx.particles.length < 160);
  wx.resize(960, 540); for (let k = 0; k < 400; k++) wx.update(1 / 30); assert.ok(wx.particles.length < 160);
  // deterministic for any dt partition (JSON-safe particles: no cycles), with an env
  for (let b = 0; b < 4; b++) {
    const env = { hero: { x: 300, y: 200, jump: 0, z: 0, heading: 1, speed: 150 }, wind: { x: 12, y: 8 } };
    const A = new FK.Weather({ seed: 9, biome: b }), B = new FK.Weather({ seed: 9, biome: b });
    for (let k = 0; k < 240; k++) A.update(1 / 60, env);
    for (let k = 0; k < 80; k++) B.update(1 / 20, env);
    assert.deepStrictEqual(J(A.particles), J(B.particles));
  }
  // ambient per planet (DESIGN §5.2)
  const am = b => { const w2 = new FK.Weather({ seed: 1 }); w2.setBiome(b, { instant: true }); w2.update(0.1); return w2.ambient; };
  const want = [[0.05, 0.02], [0.05, 0.03], [0.04, 0.02], [0.10, 0.05]];
  for (let b = 0; b < 4; b++) { near(am(b).fog, want[b][1], 1e-9); assert.ok(am(b).tint.endsWith(want[b][0].toFixed(3) + ')'), am(b).tint); }
  assert.deepStrictEqual(J(FK.Weather.NAMES), ['moon', 'mars', 'saturn', 'neptune']);
});

test('weather: believable motion — Moon glints twinkle + wisps drift; Mars dust (2 layers) + swaying fluff; Saturn ring bits tumble; Neptune 3-layer ice; all follow the wind', () => {
  const mk = (b, W, Hh, wind) => { const w2 = new FK.Weather({ seed: 4, width: W || 960, height: Hh || 540 }); w2.setBiome(b, { instant: true }); if (wind) for (let k = 0; k < 180; k++) w2.update(1 / 60, { wind }); return w2; };
  const track = (wx, filter, secs, env) => {
    const seen = new Map();
    for (let k = 0; k < Math.round(secs * 60); k++) {
      wx.update(1 / 60, env);
      for (const p of wx.particles) if (filter(p)) { if (!seen.has(p)) seen.set(p, []); seen.get(p).push({ x: p.x, y: p.y, size: p.size, flipX: p.flipX, rot: p.rot, alpha: p.alpha }); }
    }
    return [...seen.values()].filter(a => a.length > 20);
  };
  // mean velocity along the wind (px/s), skipping respawn jumps
  const along = (tr, wind) => {
    const L = Math.hypot(wind.x, wind.y); let s = 0, n = 0;
    for (const a of tr) for (let i = 1; i < a.length; i++) {
      const dx = a[i].x - a[i - 1].x, dy = a[i].y - a[i - 1].y;
      if (Math.hypot(dx, dy) > 30) continue;
      s += (dx * wind.x + dy * wind.y) / L * 60; n++;
    }
    return s / n;
  };
  const kind = (k, sp) => p => p.kind === k && (!sp || p.sprite === sp);
  // Moon: glints (back, additive) pulse in size + alpha; wisps drift along the wind
  let wx = mk(0);
  const gl = wx.particles.filter(p => p.sprite === 'glint');
  assert.ok(gl.length >= 10 && gl.length <= 14 && gl.every(p => p.layer === 'back' && p.additive), 'glints ' + gl.length);
  let tr = track(wx, kind('glint'), 4);
  assert.ok(tr.every(a => Math.max(...a.map(q => q.alpha)) - Math.min(...a.map(q => q.alpha)) > 0.3), 'glints twinkle');
  assert.ok(tr.every(a => Math.max(...a.map(q => q.size)) > 1.3 * Math.min(...a.map(q => q.size))), 'and pulse in size');
  for (const wind of [{ x: 20, y: 0 }, { x: 0, y: -30 }]) {
    const v = along(track(mk(0, 0, 0, wind), kind('drift'), 4, { wind }), wind);
    assert.ok(v > 0.4 * Math.hypot(wind.x, wind.y) && v < 1.3 * Math.hypot(wind.x, wind.y), 'wisps drift with the wind: ' + v);
  }
  // Mars: dust in 2 depth layers, faster in a strong wind; seeds swing like a pendulum and float downwind
  wx = mk(1);
  assert.strictEqual(new Set(wx.particles.filter(p => p.sprite === 'dust').map(p => p.depth)).size, 2, 'dust in 2 layers');
  const w12 = { x: 12, y: 0 }, w34 = { x: -34, y: 10 };
  const d1 = along(track(mk(1, 0, 0, w12), kind('tumble', 'dust'), 3, { wind: w12 }), w12), d2 = along(track(mk(1, 0, 0, w34), kind('tumble', 'dust'), 3, { wind: w34 }), w34);
  assert.ok(d1 > 10 && d2 > 1.5 * d1, 'dust blows along the wind, faster when strong: ' + d1 + ' → ' + d2);
  tr = track(mk(1, 0, 0, w12), kind('sway'), 4, { wind: w12 });
  assert.ok(tr.length >= 4 && tr.every(a => Math.max(...a.map(q => q.rot)) - Math.min(...a.map(q => q.rot)) > 0.4), 'fluff swings');
  assert.ok(along(tr, w12) > 5, 'fluff floats downwind');
  // Saturn: ring bits tumble (flipX changes sign) faster in a strong wind; more streaks than the Moon in the same wind
  const flips = (wind) => {
    const t2 = track(mk(2, 0, 0, wind), kind('tumble', 'ringbit'), 3, { wind }); let f = 0;
    for (const a of t2) for (let i = 1; i < a.length; i++) if (Math.sign(a[i].flipX) !== Math.sign(a[i - 1].flipX)) f++;
    return { f: f / t2.length, v: along(t2, wind) };
  };
  const calm = flips({ x: 0, y: 12 }), strong = flips({ x: 0, y: 40 });
  assert.ok(strong.f > calm.f && strong.v > 1.5 * calm.v, 'tumble faster in a strong wind: ' + calm.f + ' → ' + strong.f);
  // Neptune: ice in 3 depth layers, nearer = bigger + faster; drifts with the wind, more so when near
  wx = mk(3);
  const sinks = wx.particles.filter(p => p.kind === 'sink');
  const depths = [...new Set(sinks.map(p => p.depth))].sort();
  assert.strictEqual(depths.length, 3, 'ice in 3 depth layers');
  const avg = (d, k) => { const a = sinks.filter(p => p.depth === d); return a.reduce((s2, p) => s2 + p[k], 0) / a.length; };
  assert.ok(avg(depths[0], 'fall') < avg(depths[1], 'fall') && avg(depths[1], 'fall') < avg(depths[2], 'fall'), 'parallax speed');
  assert.ok(avg(depths[0], 'size0') < avg(depths[2], 'size0'), 'parallax size');
  const wE = { x: 40, y: 0 };
  const far = along(track(mk(3, 0, 0, wE), p => p.kind === 'sink' && p.depth === depths[0], 3, { wind: wE }), wE);
  const nearV = along(track(mk(3, 0, 0, wE), p => p.kind === 'sink' && p.depth === depths[2], 3, { wind: wE }), wE);
  assert.ok(far > 5 && nearV > far, 'ice drifts with the wind, near layer more: ' + far + ' / ' + nearV);
  // portrait 720×1600 still has content spread over the full height
  wx = mk(3, 720, 1600); wx.update(2);
  const ys = wx.particles.filter(p => p.kind === 'sink').map(p => p.y);
  assert.ok(Math.max(...ys) > 1200 && Math.min(...ys) < 400, 'covers a tall canvas');
  // streaks in EVERY planet, along the wind, count and alpha ∝ strength
  for (let b = 0; b < 4; b++) {
    const st = (wind) => { const w2 = mk(b, 0, 0, wind); for (let k = 0; k < 180; k++) w2.update(1 / 60, { wind }); const s = w2.particles.filter(p => p.kind === 'streak' && !p.leaving); return s; };
    const lo = st({ x: 0, y: 8 }), hi = st({ x: 0, y: 40 });
    assert.ok(lo.length >= 1 && hi.length > lo.length, 'planet ' + b + ' streaks ' + lo.length + ' → ' + hi.length);
    for (const p of hi) near(p.rot, Math.PI / 2, 0.15, 'streak along the wind');
  }
  // without env.wind (or calm) an internal breeze keeps things moving
  wx = mk(2); wx.update(2); assert.ok(wx.wind.strength > 8);
});

test('weather: Fen — wisp trail every 0.3 s while flying, puff + ripple on hop take-off and landing; bursts puff / ripple / sparkle / wisp', () => {
  const wx = new FK.Weather({ seed: 2 }); wx.setBiome(0, { instant: true });
  const hero = { x: 300, y: 300, jump: 0, z: 0, heading: 0, speed: 150 };
  const count = k => wx.particles.filter(p => p.kind === k).length;
  let made = 0, prev = 0;
  for (let k = 0; k < 120; k++) { wx.update(1 / 60, { hero }); const n = count('wispfx'); if (n > prev) made += n - prev; prev = n; }
  assert.ok(made >= 6 && made <= 7, 'wisp trail puffs in 2 s: ' + made);
  assert.ok(wx.particles.filter(p => p.kind === 'wispfx').every(p => p.layer === 'back' && p.sprite === 'wisp' && p.x < hero.x));
  hero.speed = 0; wx.update(1, { hero }); assert.strictEqual(count('wispfx'), 0, 'no trail when still');
  hero.speed = 150; hero.jump = 0.01; hero.z = 2;
  wx.update(1 / 60, { hero });
  assert.ok(count('puff') >= 5, 'puff on take-off'); assert.ok(count('ripplefx') >= 1, 'air ripple on take-off');
  hero.z = 20; const w0 = count('wispfx'); wx.update(0.4, { hero }); assert.strictEqual(count('wispfx'), w0, 'no trail while up high');
  hero.jump = 0; hero.z = 0; const pf = count('puff'), rp = count('ripplefx'); wx.update(1 / 60, { hero });
  assert.ok(count('puff') > pf && count('ripplefx') >= rp + 2, 'puff + 2 rings on landing');
  // puffs spread, slow down (drag), grow, fade; ripples grow; everything expires
  const w2 = new FK.Weather({ seed: 3 }); w2.burst('puff', 400, 300, 6); w2.burst('ripple', 400, 300, 2); w2.burst('wisp', 400, 300, 4); w2.burst('mystery', 400, 300, 3);
  const pu = w2.particles.filter(p => p.kind === 'puff');
  assert.strictEqual(pu.length, 6); assert.strictEqual(w2.particles.filter(p => p.kind === 'sparkle').length, 3, 'unknown → sparkle');
  assert.strictEqual(w2.particles.filter(p => p.kind === 'wispfx').length, 4);
  const d0 = pu.map(p => Math.hypot(p.x - 400, p.y - 300)), s0 = pu.map(p => p.size), v0 = pu.map(p => Math.hypot(p.vx, p.vy));
  w2.update(0.3);
  pu.forEach((p, i) => { assert.ok(Math.hypot(p.x - 400, p.y - 300) > d0[i] + 5 && p.size > s0[i] && Math.hypot(p.vx, p.vy) < v0[i] * 0.5, 'puff spreads, slows, grows'); });
  w2.update(2); assert.strictEqual(w2.particles.filter(p => p.biome < 0).length, 0, 'fx expire');
  // n is capped at 12 and fx at FX_MAX
  const w3 = new FK.Weather({ seed: 5 }); for (let i = 0; i < 20; i++) w3.burst('puff', 100, 100, 50);
  assert.ok(w3.particles.filter(p => p.biome < 0).length <= FK.Weather.FX_MAX);
});

// ---------- bot ----------
test('bot: skill 1 clears planet 1 on normal in > 90 % of 50 seeds; skill 0.4 clears it on easy', () => {
  let ok = 0, times = [];
  for (let k = 0; k < 50; k++) {
    const g = playGame(100 + k * 31, 'normal', 1, 240, 1);
    if (g.w.levelsCleared >= 1) { ok++; times.push(g.t); }
  }
  assert.ok(ok > 45, 'cleared ' + ok + '/50');
  console.log('      planet 1 cleared ' + ok + '/50, median ' + times.sort((a, b) => a - b)[times.length >> 1].toFixed(1) + ' s');
  let okE = 0;
  for (let k = 0; k < 20; k++) { const g = playGame(400 + k * 17, 'easy', 0.4, 240, 1); if (g.w.levelsCleared >= 1) okE++; }
  assert.ok(okE >= 19, 'easy, skill 0.4: ' + okE + '/20');
});

test('bot: only uses the input API; 10 minutes simulate in ~2 s; survives with gusts on every difficulty; hops over its tail', () => {
  const t0 = Date.now();
  const g = playGame(5, 'normal', 1, 600);
  const ms = Date.now() - t0;
  assert.ok(ms < 4000, '10 min sim took ' + ms + ' ms');
  console.log('      10 min (world + bot, 60 fps) in ' + ms + ' ms; level ' + g.w.level + ', bonks ' + g.w.bonks + ', hops ' + g.w.flips + ', gusts ' + g.w.gusts);
  assert.notStrictEqual(g.w.state, 'dead', 'skill-1 bot survives 10 min on normal');
  assert.ok(g.w.level >= 8, 'passes all four planets twice: level ' + g.w.level);
  assert.ok(g.w.gusts >= 60, 'gusts ' + g.w.gusts);
  let bonks = g.w.bonks, hops = g.bot.stats.trailFlips;
  for (const [seed, diff] of [[6, 'normal'], [7, 'hard'], [8, 'easy']]) {
    const g2 = playGame(seed, diff, 1, 600);
    assert.notStrictEqual(g2.w.state, 'dead', diff + ' skill-1 bot survives 10 min');
    bonks += g2.w.bonks; hops += g2.bot.stats.trailFlips;
  }
  assert.ok(bonks <= 6, 'skill-1 bot bonks ' + bonks + ' times in 40 min');
  assert.ok(hops > 0, 'hops when a bonk is imminent: ' + hops);
  assert.ok(g.bot.stats.thinks > 1000 && g.bot.stats.levels === g.w.levelsCleared && g.bot.stats.gusts === g.w.gusts);
  // high speed: same game at dt 0.1 × 16 still plays
  const w = new FK.World({ seed: 3 }), bot = new FK.Bot(w, { skill: 1, seed: 1 });
  for (let i = 0; i < 400; i++) { bot.step(1.6); w.update(1.6); w.drainEvents(); }
  assert.ok(w.notesTotal > 0);
});

// ---------- runner ----------
let pass = 0, fail = 0;
const t0 = Date.now();
const only = process.argv[2];
for (const t of tests) {
  if (only && !t.name.includes(only)) continue;
  const s = Date.now();
  try { t.fn(); pass++; console.log('  ok   ' + t.name + '  (' + (Date.now() - s) + ' ms)'); }
  catch (e) { fail++; console.log('  FAIL ' + t.name + '\n       ' + (e && e.stack || e).toString().split('\n').slice(0, 4).join('\n       ')); }
}
console.log(`\n${pass} passed, ${fail} failed (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
process.exit(fail ? 1 : 0);
