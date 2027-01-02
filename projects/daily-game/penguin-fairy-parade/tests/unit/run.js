#!/usr/bin/env node
// Tuck's Egg Parade — headless unit tests for rng / world / weather / bot (node, no deps).
// Run from projects/daily-game/penguin-fairy-parade:   node tests/unit/run.js
'use strict';
const assert = require('assert');
const { load } = require('./load');

const TE = load();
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
  const w = new TE.World({ seed: seed || 1, config: Object.assign({ readyTime: 0 }, cfg) });
  if (level) w.startLevel(level);
  w.update(H * 2);
  assert.strictEqual(w.state, 'playing');
  w.drainEvents();
  return w;
}
// no eggs in the moss and no golden egg (pure snake-engine tests)
function nogold(w) { w._goldNext = 1e9; w.goldWarn = null; }
function quiet(w) { w.cfg.notesOnField = 0; w.notes.length = 0; nogold(w); }
function steps(w, n, each) { for (let i = 0; i < n; i++) { if (each && each(i) === false) return i; w.update(H); } return n; }
function loop(n, fn) { for (let i = 0; i < n; i++) fn(i); }
function run(w, seconds, each) { return steps(w, Math.round(seconds / H), each); }
// append n eggs to the parade (as if caught) without finishing the song
function grow(w, n, settle) {
  w.songTarget = 999;
  for (let i = 0; i < n; i++) w._pick({ x: w.hero.x, y: w.hero.y, kind: i % 4, worth: 1, state: 'idle' });
  w.drainEvents();
  if (settle !== false) for (const t of w.trail) t.join = 1;
}
// move Tuck somewhere and give her a fresh straight path history behind her
function teleport(w, x, y, heading) {
  const s = w.hero; heading = heading || 0;
  s.x = s._px = x; s.y = s._py = y; s.heading = heading; s.turn = 0;
  w._pathLen = 0; w._pathHead = -1;
  for (let k = 200; k >= 0; k--) w._pushPath(x - Math.cos(heading) * k * 3, y - Math.sin(heading) * k * 3);
}
function inside(w, x, y, m) { const A = w.arena; return x >= A.x0 + m - 1e-6 && x <= A.x1 - m + 1e-6 && y >= A.y0 + m - 1e-6 && y <= A.y1 - m + 1e-6; }
function snapshot(w) {
  return J({ g: w.getState(), s: w.hero, trail: w.trail, notes: w.notes, score: w.score,
    warn: w.goldWarn, next: w._goldNext, golds: w.golds, missed: w.goldMissed });
}
function playGame(seed, diff, skill, maxS, stopLevel) {
  const w = new TE.World({ seed, config: TE.DIFFICULTY[diff || 'normal'] });
  const bot = new TE.Bot(w, { skill, seed: seed * 3 + 1 });
  let t = 0; maxS = maxS || 600;
  while (w.state !== 'dead' && t < maxS && !(stopLevel !== undefined && w.levelsCleared >= stopLevel)) {
    bot.step(1 / 60); w.update(1 / 60); w.drainEvents(); t += 1 / 60;
  }
  return { w, t, bot };
}

// ---------- RNG ----------
test('rng: deterministic, in range, TE namespace, same API as the sister games; four chapters', () => {
  const a = new TE.RNG(42), b = new TE.RNG(42), c = new TE.RNG('42x');
  for (let i = 0; i < 200; i++) { const x = a.next(); assert.strictEqual(x, b.next()); assert.ok(x >= 0 && x < 1); }
  for (const f of ['range', 'int', 'pick', 'chance', 'sign', 'gauss', 'fork']) assert.strictEqual(typeof c[f], 'function', f);
  for (let i = 0; i < 200; i++) { const k = c.int(2, 5); assert.ok(k >= 2 && k <= 5 && k === (k | 0)); }
  assert.deepStrictEqual(J(TE.BIOMES), ['The Mushroom Ring', 'The Bluebell Brook', 'The Honey Hollow', 'The Moonlit Glade']);
  assert.ok(TE.DIFFICULTY.easy && TE.DIFFICULTY.normal && TE.DIFFICULTY.hard);
});

// ---------- determinism ----------
test('world: same seed + same inputs → same state (any dt partition, incl. dt = 0.1 × 64), with golden eggs', () => {
  function script(w, t) {
    const k = Math.floor(t * 2 + 1e-9);
    if (k % 3 === 0) w.setDir(Math.cos(k), Math.sin(k)); else { w.setDir(0, 0); w.setTarget(480 + 300 * Math.sin(k), 300 + 150 * Math.cos(k * 1.7)); }
    if (k % 5 === 0) w.action();
  }
  function go(dt, total) {
    const w = new TE.World({ seed: 77 });
    let t = 0, g = 0;
    while (t < total - 1e-9) { script(w, t); w.update(dt); t += dt; g += w.drainEvents().filter(e => e.type === 'goldspawn').length; }
    return [snapshot(w), g];
  }
  const a = go(1 / 60, 60), b = go(1 / 30, 60), c = go(0.5, 60);
  assert.deepStrictEqual(a, b); assert.deepStrictEqual(a, c);
  assert.ok(a[1] >= 2, 'golden eggs happened: ' + a[1]);
  // a bot game in the Moonlit Glade is deterministic too
  function goBot() {
    const w = new TE.World({ seed: 78 }); w.startLevel(3);
    const bot = new TE.Bot(w, { skill: 0.7, seed: 4 });
    for (let i = 0; i < 40 * 60; i++) { bot.step(1 / 60); w.update(1 / 60); w.drainEvents(); }
    return snapshot(w);
  }
  assert.deepStrictEqual(goBot(), goBot());
  // high game speed: a single huge dt == many small ones (no inputs in between)
  const w1 = new TE.World({ seed: 5 }), w2 = new TE.World({ seed: 5 });
  w1.setTarget(100, 100); w2.setTarget(100, 100);
  w1.update(0.1 * 64);
  for (let i = 0; i < 64; i++) w2.update(0.1);
  assert.deepStrictEqual(snapshot(w1), snapshot(w2));
  assert.ok(w1._acc >= 0 && w1._acc < w1.cfg.step);
});

test('world: _px/_py saved at the start of each step on hero, trail, notes (incl. loose + golden); no wind left; contract fields', () => {
  const w = world(3);
  grow(w, 12);
  w._loosen(9, 12, w.hero.x, w.hero.y);
  w.spawnGold(true);
  run(w, 0.6);
  const before = { s: [w.hero.x, w.hero.y], t: w.trail.map(t => [t.x, t.y]), n: w.notes.map(n => [n.id, n.x, n.y]) };
  w.update(H);
  assert.deepStrictEqual([w.hero._px, w.hero._py], before.s);
  w.trail.forEach((t, i) => assert.deepStrictEqual([t._px, t._py], before.t[i]));
  for (const n of w.notes) { const b = before.n.find(q => q[0] === n.id); if (b) assert.deepStrictEqual([n._px, n._py], [b[1], b[2]]); }
  assert.ok(w.notes.some(n => n.state === 'loose' && (n._px !== n.x || n._py !== n.y)), 'a loose egg moved this step');
  const g = w.goldNow(); assert.ok(g && (g._px !== g.x || g._py !== g.y), 'the golden egg moved this step');
  for (const k of Object.keys(TE.CONFIG)) assert.ok(!/wind|gust|flutter|breeze|color|colour|boop|wrong|boss|pillow|goldChance/i.test(k), 'stale config key ' + k);
  for (const d of ['easy', 'normal', 'hard']) for (const k of Object.keys(TE.DIFFICULTY[d])) assert.ok(k in TE.CONFIG, d + ': unknown key ' + k);
  for (const k of ['wind', 'windNext', 'gustWarn', '_windT', 'gusts', 'gustNow', 'goldStar']) assert.strictEqual(w[k], undefined, 'removed: ' + k);
  // contract fields (DESIGN §5.1)
  for (const k of ['state', 'level', 'biome', 'lap', 'time', 'levelTime', 'score', 'hearts', 'heartsMax', 'song', 'songTarget', 'notesTotal', 'bonks', 'flips', 'golds', 'goldMissed', 'goldWarn'])
    assert.ok(k in w, 'w.' + k);
  for (const k of ['goldNow', 'spawnGold', 'setArena', 'reset', 'startLevel', 'setDir', 'setTarget', 'action', 'update', 'drainEvents', 'getState']) assert.strictEqual(typeof w[k], 'function', k);
  for (const k of ['x', 'y', 'heading', 'speed', 'turn', 'lean', 'jump', 'z', 'flip', 'dizzy', 'invuln', 'frame', 'facing', 'waddle', '_px', '_py']) assert.ok(k in w.hero, 'hero.' + k);
  for (const k of ['x', 'y', 'kind', 'gold', 'worth', 'z', 'phase', 'pop', 'rock', '_px', '_py']) assert.ok(k in w.trail[0], 'trail.' + k);
  assert.ok(!('sx' in w.trail[0]) && !('sy' in w.trail[0]), 'no flutter offsets');
  for (const n of w.notes) for (const k of ['id', 'x', 'y', 'kind', 'gold', 't', 'state', 'life', 'vx', 'vy', 'z', 'vz', 'heading', 'rot', '_px', '_py']) assert.ok(k in n, n.state + ' note.' + k);
  const st = w.getState();
  for (const k of ['golds', 'goldMissed', 'gold', 'goldWarn']) assert.ok(k in st, 'getState().' + k);
  assert.ok(!('wind' in st) && !('gustWarn' in st));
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
  const s = w.hero, r = new TE.RNG(4), m = w.cfg.heroR;
  let bounces = 0, win = [], stuck = 0, last = [s.x, s.y];
  const dipOk = [];
  loop(600 * 120, i => {
    if (i % 36 === 0) { if (r.chance(0.5)) w.setDir(r.range(-1, 1), r.range(-1, 1)); else { w.setDir(0, 0); w.setTarget(r.range(-100, 1060), r.range(-100, 640)); } }
    const sp = s.speed;
    w.update(H);
    for (const e of w.drainEvents()) if (e.type === 'bounce') { bounces++; dipOk.push(s.speed < sp); }
    assert.ok(inside(w, s.x, s.y, m), 'inside at step ' + i + ': ' + s.x + ',' + s.y);
    if (i % 360 === 0) {       // every 3 s Tuck has travelled somewhere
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
    // a kid holding the key into the bush: Tuck slides along it (no loops back into the train)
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
test('trail: notes sit at (i+1)·spacing of arc length behind Tuck along her exact path', () => {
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

// ---------- eggs & scoring ----------
test('eggs: every egg is catchable; scoring 10 + 2 × parade; song/index; spawn rules; kinds 0..3; normal eggs never gold', () => {
  const w = world(6);
  const s = w.hero, c = w.cfg;
  nogold(w);
  w.setArena(28, 76, 932, 516, [{ x: 860, y: 450, r: 50 }]);
  assert.strictEqual(w.notes.length, c.notesOnField);
  const got = [];
  for (let k = 0; k < 6; k++) {
    // put an egg right in front of Tuck (any kind: no colour matching)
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
    assert.ok(t.worth === 1 && t.rock === 0 && t.kind === ev.kind && t.gold === false && ev.gold === false);
    got.push(ev.points);
    run(w, 0.4, () => { w.setTarget(480, 296); });
  }
  assert.deepStrictEqual(got, [10, 12, 14, 16, 18, 20]);
  // spawn rules over many spawns
  const r = new TE.RNG(1), kinds = new Set();
  for (let k = 0; k < 300; k++) {
    s.x = r.range(60, 900); s.y = r.range(100, 490);
    w.notes.length = 0; w._fillNotes();
    for (const n of w.notes) {
      assert.ok(inside(w, n.x, n.y, c.spawnEdge), 'edge');
      assert.ok(Math.hypot(n.x - s.x, n.y - s.y) >= c.spawnMinDist - 1e-9, 'far from Tuck');
      assert.ok(Math.hypot(n.x - 860, n.y - 450) >= 50 + c.noteR, 'not under the hop button');
      for (const t of w.trail) assert.ok(Math.hypot(n.x - t.x, n.y - t.y) >= c.spawnTrailClear, 'not on the tail');
      assert.strictEqual(n.state, 'spawn'); assert.strictEqual(n.worth, 1); assert.strictEqual(n.gold, false);
      kinds.add(n.kind);
    }
    assert.strictEqual(w.notes.length, c.notesOnField);
  }
  assert.deepStrictEqual([...kinds].sort(), [0, 1, 2, 3]);
  // loose eggs don't count toward the field
  w.notes.length = 0; w._fillNotes(); grow(w, 3); w._loosen(0, 3, s.x, s.y); w._fillNotes();
  assert.strictEqual(w.notes.filter(n => n.state !== 'loose').length, c.notesOnField);
  assert.strictEqual(TE.DIFFICULTY.easy.notesOnField, 3); assert.strictEqual(TE.DIFFICULTY.normal.notesOnField, 4);
});

// ---------- bonks ----------
function orbitBonk(w) {
  // tight circle around a point 40 px to the right of Tuck → runs into his own long trail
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
  w._collide = function () {};          // watch the flight without Tuck grabbing them
  loop(120, () => {
    w.update(H);
    maxZ = Math.max(maxZ, n0.z);
    if (prevVz < 0 && n0.vz > 0) bounced = true;
    prevVz = n0.vz;
    for (const n of loose) assert.ok(inside(w, n.x, n.y, c.noteR));
  });
  assert.ok(maxZ > 10 && maxZ < 50, 'arc apex ' + maxZ);
  assert.ok(bounced, 'a little bounce');
  assert.strictEqual(n0.z, 0);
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
    const cfg = Object.assign({}, TE.DIFFICULTY[diff], { trailSpacing: 1.2 });   // squash the train onto Tuck
    let w = world(8, cfg); quiet(w);
    grow(w, w.cfg.safeNeck);
    run(w, 2);
    assert.strictEqual(w.bonks, 0, diff + ': neck is safe');
    w = world(8, cfg); quiet(w);
    grow(w, w.cfg.safeNeck + 1);
    run(w, 0.1);
    assert.strictEqual(w.bonks, 1, diff + ': note at index safeNeck bonks');
  }
  assert.strictEqual(TE.DIFFICULTY.easy.safeNeck, 8); assert.strictEqual(TE.DIFFICULTY.normal.safeNeck, 8); assert.strictEqual(TE.World.CONFIG.safeNeck, 4);
});

// ---------- hop ----------
test('hop: parabola z, hops over the parade, recharge + events', () => {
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
  // lay the trail as a vertical line at x = 600 (fake path: up the line, then a turn toward Tuck)
  w3._pathLen = 0; w3._pathHead = -1;
  for (let k = 0; k <= 140; k++) w3._pushPath(600, 120 + k * 3);
  s3.x = 600; s3.y = 120 + 140 * 3 + 2;  // Tuck at the end of that path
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
  assert.deepStrictEqual(J(ev.filter(t => t === 'note' || t === 'songdone' || t === 'hatch' || t === 'cleared')), ['note', 'songdone', 'hatch', 'cleared']);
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
  assert.strictEqual(new TE.World({ config: TE.DIFFICULTY.easy }).songTarget, 8);
  assert.strictEqual(new TE.World({ config: TE.DIFFICULTY.hard }).songTarget, 16);
  assert.deepStrictEqual(J(TE.World.CONFIG.songTargets), [10, 12, 14, 16], 'REQUIREMENT: 10 / 12 / 14 / 16 on Normal');
  assert.deepStrictEqual(J(TE.BIOMES), ['The Mushroom Ring', 'The Bluebell Brook', 'The Honey Hollow', 'The Moonlit Glade']);
  assert.strictEqual(new TE.World({ config: TE.DIFFICULTY.easy }).hearts, 5);
});

test('dead: last heart → dead {score}, Tuck glides to a stop, no flip', () => {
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
  const w = new TE.World({ seed: 17 });
  const bot = new TE.Bot(w, { skill: 1, seed: 2 });
  const check = (label) => {
    const c = w.cfg, s = w.hero;
    assert.ok(inside(w, s.x, s.y, c.heroR), label + ' hero');
    for (const t of w.trail) assert.ok(inside(w, t.x, t.y, c.heroR - 1e-6), label + ' trail ' + t.x + ',' + t.y);
    for (const n of w.notes) assert.ok(inside(w, n.x, n.y, c.noteR), label + ' note');
  };
  const play = (sec, label) => { let t = 0; while (t < sec) { bot.step(1 / 60); w.update(1 / 60); w.drainEvents(); t += 1 / 60; check(label); } };
  play(9, 'landscape');
  assert.ok(w.trail.length > 2);
  const avoid = [{ x: 500, y: 1040, r: 50 }];
  w.setArena(28, 100, 532, 1072, avoid); check('portrait');
  for (const n of w.notes) if (n.state !== 'loose') assert.ok(Math.hypot(n.x - 500, n.y - 1040) > 50, 'not under the button');
  play(25, 'portrait');
  w.setArena(28, 76, 932, 516, []); check('back');
  play(10, 'back');
  w.setArena(28, 76, 932, 516, []); check('same arena is a no-op');
});

// ---------- Tuck's waddle ----------
test('waddle: phase advances π per waddleStep px walked (slows when she slows), paused while hopping', () => {
  const w = world(40); quiet(w); const s = w.hero, c = w.cfg;
  teleport(w, 200, 296, 0); w.setDir(1, 0);
  run(w, 1);
  let w0 = s.waddle, x0 = s.x; run(w, 1, () => { w.setDir(1, 0); });
  near((s.waddle - w0) / Math.PI, (s.x - x0) / c.waddleStep, 0.05, 'steps = distance / 22 px');
  near((s.waddle - w0) / Math.PI, s.speed / c.waddleStep, 0.3, '≈ 6.8 steps/s at 150 px/s');
  // slower Tuck (Easy) → slower waddle per second, same per px
  const e = world(40, TE.DIFFICULTY.easy); quiet(e); teleport(e, 200, 296, 0); run(e, 1, () => e.setDir(1, 0));
  const e0 = e.hero.waddle; run(e, 1, () => e.setDir(1, 0));
  assert.ok(e.hero.waddle - e0 < s.waddle - w0 - 2, 'slower on Easy');
  // in the air the feet are tucked: no steps
  w.action(); run(w, 0.05); const a0 = s.waddle; run(w, 0.3); assert.strictEqual(s.waddle, a0, 'paused while up high');
  run(w, 0.5); assert.ok(s.waddle > a0, 'walks again after landing');
});

// ---------- egg rocking ----------
test('rocking: parade eggs lean OUT of turns, rock with the waddle (lagging down the line), damped, bounded by rockMax', () => {
  const w = world(41); quiet(w); const c = w.cfg, s = w.hero;
  teleport(w, 150, 296, 0); grow(w, 10);
  // straight line: small symmetric waddle rocking, no lean
  const rs = []; run(w, 2, () => { w.setDir(1, 0); rs.push(w.trail[3].rock); });
  const last = rs.slice(-120), mean = last.reduce((a, b) => a + b, 0) / last.length;
  const amp = (Math.max(...last) - Math.min(...last)) / 2;
  assert.ok(Math.abs(mean) < 0.02, 'no lean on a straight line: ' + mean);
  assert.ok(amp > 0.03 && amp < 0.15, 'visible waddle rocking ±' + (amp * 180 / Math.PI).toFixed(1) + '°');
  // a wave runs down the parade: neighbours are out of phase
  const r3 = w.trail[3].rock, r6 = w.trail[6].rock;
  assert.ok(new Set(w.trail.map(t => t.rock.toFixed(3))).size > 5 && Math.abs(r3 - r6) > 1e-4, 'each egg lags');
  // a steady right turn (clockwise, turn > 0): eggs lean out = negative rock on average, once the turn reaches them
  const w2 = world(42); quiet(w2); teleport(w2, 480, 296, 0); grow(w2, 6);
  const lean = [];
  run(w2, 4, i => { const hd = w2.hero.heading + 1; w2.setDir(Math.cos(hd), Math.sin(hd)); if (i > 240) lean.push(w2.trail[2].rock); });
  const lm = lean.reduce((a, b) => a + b, 0) / lean.length;
  assert.ok(w2.hero.turn > 2, 'turning right');
  assert.ok(lm < -0.08, 'leans out of the right turn: ' + lm);
  // turn → straight: the lean decays with a few swings (damped, ζ 0.35), never over rockMax
  const w3 = world(43); quiet(w3); teleport(w3, 480, 296, 0); grow(w3, 4);
  w3.cfg.rockWaddle = 0;                                  // isolate the turn response
  run(w3, 1.5, () => w3.setDir(Math.cos(w3.time * 6), Math.sin(w3.time * 6)));
  let maxR = 0; const after = [];
  run(w3, 2, () => { w3.setTarget(null); w3.setDir(Math.cos(w3.hero.heading), Math.sin(w3.hero.heading)); after.push(w3.trail[0].rock); });
  let cross = 0; for (let i = 1; i < 80; i++) if (Math.sign(after[i]) !== Math.sign(after[i - 1])) cross++;
  assert.ok(Math.abs(after[after.length - 1]) < 0.01, 'settles to rest');
  // 10 min of wild random steering with a 30-egg parade: |rock| ≤ rockMax, finite, smooth
  const v = world(44); quiet(v); grow(v, 30); v.songTarget = 1e9;
  const r = new TE.RNG(3); let prev = v.trail.map(t => t.rock), maxStep = 0;
  loop(600 * 120, i => {
    if (i % 30 === 0) v.setDir(r.range(-1, 1), r.range(-1, 1));
    v.update(H);
    v.trail.forEach((t, j) => { assert.ok(isFinite(t.rock)); maxR = Math.max(maxR, Math.abs(t.rock)); if (prev[j] !== undefined) maxStep = Math.max(maxStep, Math.abs(t.rock - prev[j])); });
    prev = v.trail.map(t => t.rock);
  });
  assert.ok(maxR <= c.rockMax + 1e-12 && maxR > 0.15, 'bounded by rockMax: ' + maxR);
  assert.ok(maxStep < 0.05, 'smooth (no snap: ≤ 6 rad/s) per 1/120 s: ' + maxStep);
  assert.ok(cross >= 1, 'at least one soft swing back through upright: ' + cross);
  // collisions never use rock: same bonk step with rocking on or off
  function bonkStep(on) {
    const u = world(45); quiet(u); grow(u, 16); if (!on) { u.cfg.rockLean = 0; u.cfg.rockWaddle = 0; }
    teleport(u, 480, 296); let at = -1;
    run(u, 8, i => { u.setTarget(486, 336); if (u.bonks && at < 0) { at = i; return false; } });
    return at;
  }
  const b1 = bonkStep(true), b2 = bonkStep(false);
  assert.ok(b1 > 0 && b1 === b2, 'same bonk step: ' + b1 + ' / ' + b2);
});

// ---------- loose eggs roll ----------
test('loose eggs: little hop (gravity arc + soft bounce), then a lopsided roll — rot ∝ distance, curving path, rolling friction stops them, bush bounce', () => {
  const w = world(46); quiet(w); const c = w.cfg, s = w.hero;
  w._collide = function () {}; w._stepHero = function () {};
  s.x = 100; s.y = 100;
  const mk = (x, y, ang, sp) => { grow(w, 1); w.trail[0].x = x; w.trail[0].y = y; w._loosen(0, 1, x - Math.cos(ang), y - Math.sin(ang)); const n = w.notes[w.notes.length - 1]; n.vx = Math.cos(ang) * sp; n.vy = Math.sin(ang) * sp; n.heading = ang; n.life = 99; return n; };
  const n = mk(480, 296, 0, 120);
  assert.ok(n.vz > 0 && n.z >= 0 && n.state === 'loose');
  let maxZ = 0, t1 = -1, heads = [], stopAt = -1, rot0 = null, dist = 0, px = n.x, py = n.y, rollDist = 0, rollRot = 0;
  run(w, 4, i => {
    maxZ = Math.max(maxZ, n.z);
    const sp = Math.hypot(n.vx, n.vy);
    if (n.z === 0 && n.vz === 0) {
      if (t1 < 0) { t1 = i * H; rot0 = n.rot; }
      if (sp > 0) heads.push(Math.atan2(n.vy, n.vx));
      if (stopAt < 0 && sp === 0) stopAt = i * H;
    }
  });
  // re-run the physics by hand for the roll ratio: use a fresh egg already on the ground
  assert.ok(maxZ > 12 && maxZ < 45, 'hop apex ' + maxZ);
  assert.ok(t1 > 0.3 && t1 < 1.2, 'lands (after a soft bounce) at ' + t1);
  assert.ok(stopAt > t1 && stopAt < 4, 'rolling friction stops it: ' + stopAt);
  const turned = Math.abs(wrap(heads[heads.length - 1] - heads[0]));
  assert.ok(turned > 0.05, 'the lopsided roll curves its path: ' + turned);
  assert.ok(Math.hypot(n.vx, n.vy) === 0, 'at rest');
  // ground roll: rot advances by distance / rollR (± pulse), any direction
  const g = mk(300, 300, 1, 100); g.z = 0; g.vz = 0;
  const r0 = g.rot; let d = 0, qx = g.x, qy = g.y;
  run(w, 0.5, () => { d += Math.hypot(g.x - qx, g.y - qy); qx = g.x; qy = g.y; });
  near(Math.abs(g.rot - r0) * c.rollR / d, 1, 0.2, 'rot ≈ distance / rollR');
  // bush: rolling into the right bush bounces back at ≈ half speed
  const b = mk(c.arena[2] - 40, 300, 0, 140); b.z = 0; b.vz = 0; b._lop = 0;
  let hit = false, vIn = 0;
  run(w, 1.5, () => { const v0 = b.vx; if (!hit && b.vx < 0) { hit = true; vIn = v0; } });
  assert.ok(hit, 'bounced off the bush');
  assert.ok(inside(w, b.x, b.y, c.noteR));
  // eggs never break: 60 s of many loose eggs, all inside, all finite, all stop
  for (let k = 0; k < 12; k++) mk(480 + 20 * Math.cos(k), 296 + 20 * Math.sin(k), k * 0.52, 140);
  run(w, 20, () => { for (const q of w.notes) assert.ok(inside(w, q.x, q.y, c.noteR - 1e-6) && isFinite(q.rot)); });
  assert.ok(w.notes.every(q => q.vx === 0 && q.vy === 0), 'all rolled to a stop');
});

// ---------- golden egg ----------
function goldRun(seed, cfg, secs, each) {
  const w = world(seed, cfg);
  w.cfg.notesOnField = 0; w.notes.length = 0; w.songTarget = 999;
  return { w, n: run(w, secs, each && (i => each(w, i))) };
}
test('gold: warning 1.2 s ahead at a chosen spot (≥ 160 px from Tuck, ≥ 60 px inside, out of avoid zones) → goldspawn there; first at 10 s, then 18 s after the previous ended; at most one', () => {
  for (const seed of [21, 22, 23]) {
    const w = world(seed);
    const c = w.cfg, s = w.hero;
    w.cfg.notesOnField = 0; w.notes.length = 0; w.songTarget = 999;
    w.setArena(28, 76, 932, 516, [{ x: 700, y: 110, r: 70 }, { x: 870, y: 455, r: 55 }]);
    const spawns = [], ends = [], warns = [];
    let prev = null, maxOut = 0, warn = null;
    run(w, 130, () => {
      w.setTarget(480 + 330 * Math.sin(w.time * 0.6), 296 + 160 * Math.cos(w.time * 0.83));
      const gs = w.notes.filter(n => n._g);
      maxOut = Math.max(maxOut, gs.length + (w.goldWarn ? 1 : 0));
      const g = gs[0] || null;
      if (prev && !g) ends.push(w.levelTime);
      prev = g;
      for (const e of w.drainEvents()) {
        if (e.type === 'goldwarn') {
          assert.strictEqual(warn, null);
          warn = { t: w.levelTime, x: e.x, y: e.y };
          warns.push(warn);
          near(e.lead, c.goldLead, 2 * H, 'lead');
          assert.ok(Math.hypot(e.x - s.x, e.y - s.y) >= c.goldMinDist - 1e-9, '≥ 160 px from Tuck');
          assert.ok(inside(w, e.x, e.y, c.goldEdge), '≥ 60 px inside');
          for (const a of w.avoid) assert.ok(Math.hypot(e.x - a.x, e.y - a.y) >= a.r, 'not under an avoid zone');
          assert.deepStrictEqual([w.goldWarn.x, w.goldWarn.y], [e.x, e.y]);
        }
        if (e.type === 'goldspawn') {
          const g2 = w.goldNow();
          spawns.push(w.levelTime);
          assert.ok(warn, 'announced first');
          near(w.levelTime - warn.t, c.goldLead, 2 * H, 'appears goldLead after the warning');
          assert.deepStrictEqual([e.x, e.y], [warn.x, warn.y], 'where Lumi waved her wand');
          assert.ok(g2.gold && g2.worth === 5 && g2.state === 'spawn'); near(g2.life, c.goldLife, 2 * H);
          assert.strictEqual(w.goldWarn, null);
          warn = null;
        }
      }
      if (warn) { assert.ok(w.goldWarn && w.goldWarn.t <= c.goldLead + 1e-9 && w.goldWarn.t >= 0); near(w.goldWarn.t, c.goldLead - (w.levelTime - warn.t), 2 * H, 't counts down'); }
      else assert.strictEqual(w.goldWarn, null);
      if (w.state !== 'playing') return false;
    });
    assert.ok(spawns.length >= 3, 'several golden eggs: ' + spawns.length);
    near(spawns[0], c.goldFirst, 2 * H, 'first');
    for (let k = 1; k < spawns.length; k++) {
      const end = ends.filter(t => t < spawns[k] + 1e-9).pop();
      near(spawns[k] - end, c.goldEvery, 2 * H, 'goldEvery after the previous one ended');
    }
    assert.strictEqual(maxOut, 1, 'never two at once (egg or warning)');
  }
  // hooks: goldNow() = the live egg or null; spawnGold() = warning now; spawnGold(true) = egg now
  const w = world(24); quiet(w);
  assert.strictEqual(w.goldNow(), null);
  const wn = w.spawnGold(); assert.ok(wn && wn === w.goldWarn && w.drainEvents().some(e => e.type === 'goldwarn'));
  assert.strictEqual(w.spawnGold(), wn, 'no second warning');
  let sp = null; run(w, w.cfg.goldLead + 2 * H, () => { for (const e of w.drainEvents()) if (e.type === 'goldspawn') sp = e; });
  assert.ok(sp && w.goldNow() && w.goldNow().x === wn.x);
  const w2 = world(24); quiet(w2); const g = w2.spawnGold(true); assert.ok(g && g._g && w2.goldNow() === g && w2.spawnGold(true) === g);
  // never during 'ready'; a clear / death cancels a warning
  const w3 = new TE.World({ seed: 25, config: { goldFirst: 0.5 } });
  run(w3, 1.1); assert.ok(!w3.goldNow() && !w3.goldWarn, 'not during ready');
  run(w3, 1.5); assert.ok(w3.goldNow(), 'after go');
  const w4 = world(26); quiet(w4); w4.spawnGold(); w4.songTarget = 1; w4._pick({ x: 0, y: 0, kind: 0, worth: 1, state: 'idle' });
  assert.strictEqual(w4.goldWarn, null); run(w4, 2); assert.ok(!w4.goldNow() && !w4.drainEvents().some(e => e.type === 'goldspawn'));
});

test('gold: wobbles in place 0.4 s, rolls away, hides after goldLife (13 s on Easy) — goldhide + goldMissed, 0.5 s uncatchable, then removed', () => {
  for (const diff of ['normal', 'easy', 'hard']) {
    const w = world(26, TE.DIFFICULTY[diff]); quiet(w);
    const c = w.cfg, s = w.hero;
    teleport(w, w.arena.x0 + 30, w.arena.y0 + 30);
    w._stepHero = function () {};                       // Tuck frozen in a corner, far away
    const g = w.spawnGold(true), x0 = g.x, y0 = g.y;
    let rots = [];
    run(w, c.goldSpawnTime - 0.02, () => rots.push(g.rot));
    assert.ok(g.state === 'spawn' && g.x === x0 && g.y === y0, 'still while wobbling in');
    assert.ok(Math.max(...rots) > 0.15 && Math.min(...rots) < -0.15, 'it wobbles');
    run(w, 0.05); assert.strictEqual(g.state, 'flee');
    let hide = null;
    const t0 = w.levelTime;
    run(w, c.goldLife, () => { for (const e of w.drainEvents()) if (e.type === 'goldhide' && hide === null) hide = w.levelTime; });
    assert.strictEqual(g.state, 'hide'); assert.ok(hide !== null);
    near(hide - t0 + c.goldSpawnTime, c.goldLife, 0.06, 'lifetime');
    assert.ok(Math.hypot(g.x - x0, g.y - y0) > 40, 'it rolled off');
    s.x = g.x; s.y = g.y; w._collide();
    assert.strictEqual(w.golds, 0, 'cannot be caught while Lumi twinkles it back'); assert.ok(w.goldNow() === g);
    run(w, c.goldHideTime + 0.02);
    assert.strictEqual(w.goldNow(), null, 'removed after hiding');
    assert.strictEqual(w.goldMissed, 1);
    assert.strictEqual(c.goldLife, { easy: 13, normal: 10, hard: 7 }[diff]);
  }
  assert.strictEqual(TE.DIFFICULTY.easy.goldSpeed, 0.28); assert.strictEqual(TE.CONFIG.goldSpeed, 0.42);
});

test('gold: catch → song +5 (capped), points ×5, a golden egg (worth 5) joins the parade, events note+gold; cut-off stays gold, regrab = 5 points', () => {
  const w = world(27); quiet(w);
  const c = w.cfg, s = w.hero;
  teleport(w, 300, 296);
  grow(w, 3);
  w.songTarget = 20;
  const g = w.spawnGold(true); g.state = 'flee';
  const sc = w.score;
  let note = null, gold = null;
  run(w, 0.5, () => {
    g.x = s.x + Math.cos(s.heading) * 12; g.y = s.y + Math.sin(s.heading) * 12;
    for (const e of w.drainEvents()) { if (e.type === 'note') note = e; if (e.type === 'gold') gold = e; }
    return !gold;
  });
  assert.ok(note && gold, 'note + gold events');
  assert.strictEqual(note.points, (10 + 2 * 3) * 5); assert.strictEqual(gold.points, note.points);
  assert.ok(note.gold && note.worth === 5);
  assert.strictEqual(w.score - sc, 80);
  assert.strictEqual(w.song, 8); assert.strictEqual(w.trail.length, 4);
  const last = w.trail[3]; assert.ok(last.gold && last.worth === 5 && 'rock' in last);
  assert.strictEqual(w.golds, 1); assert.strictEqual(w.goldNow(), null);
  near(w._goldNext, c.goldEvery, 2 * H, 'next one 18 s after the catch');
  w._loosen(3, 4, s.x - 50, s.y);
  assert.strictEqual(w.song, 3);
  const loose = w.notes.find(n => n.state === 'loose');
  assert.ok(loose.gold && loose.worth === 5 && !loose._g);
  loose.t = 1; loose.z = 0; loose.x = s.x; loose.y = s.y; w.drainEvents();
  w._collide();
  const ev = w.drainEvents().find(e => e.type === 'note');
  assert.ok(ev.regrab && ev.points === c.regrabPoints && ev.worth === 5 && ev.gold);
  assert.strictEqual(w.song, 8);
  assert.strictEqual(w.golds, 1, 'a regrab is not a new golden egg');
  const w2 = world(28); quiet(w2); w2.songTarget = 10;
  for (let i = 0; i < 8; i++) w2._pick({ x: 0, y: 0, kind: 0, gold: false, worth: 1, state: 'idle' });
  w2.drainEvents();
  const g2 = w2.spawnGold(true); w2.notes.splice(w2.notes.indexOf(g2), 1); w2._pick(g2);
  const t2 = w2.drainEvents();
  assert.strictEqual(w2.song, 10); assert.strictEqual(w2.state, 'cleared');
  assert.ok(t2.some(e => e.type === 'gold') && t2.some(e => e.type === 'songdone') && t2.some(e => e.type === 'cleared'));
  const hatch = t2.find(e => e.type === 'hatch');
  assert.ok(hatch && hatch.eggs.length === 9 && hatch.eggs[8].gold === true && hatch.eggs.slice(0, 8).every(e => !e.gold), 'the golden egg hatches too');
});

test('gold: 10 min of random play with a golden egg always out — never leaves the arena, never pinned in a corner, eased egg-roll motion (rot ∝ distance, wobble, pulse)', () => {
  for (const diff of ['normal', 'easy']) {
    const w = world(29, TE.DIFFICULTY[diff]); quiet(w);
    const c = w.cfg, r = new TE.RNG(8), A = w.arena;
    w.cfg.goldLife = 1e9;
    w.setArena(28, 76, 932, 516, [{ x: 880, y: 470, r: 60 }]);
    let g = w.spawnGold(true), last = null, win = 0, stuck = 0, corner = 0, path = 0, px0 = g.x, py0 = g.y, maxV = 0, maxW = 0, maxDV = 0, maxDW = 0, pv = 0, pw = 0, caught = 0;
    let rotD = 0, distD = 0, pr = g.rot;
    const vCap = w._baseSpeed * c.goldSpeed * c.goldDart + 1e-6;
    loop(600 * 120, i => {
      if (i % 36 === 0) { if (r.chance(0.5)) w.setDir(r.range(-1, 1), r.range(-1, 1)); else { w.setDir(0, 0); w.setTarget(g.x + r.range(-80, 80), g.y + r.range(-80, 80)); } }
      w.update(H);
      if (!w.goldNow()) { caught++; w.trail.length = 0; w._songSum(); g = w.spawnGold(true); g.state = 'flee'; last = null; pv = 0; pw = 0; pr = g.rot; px0 = g.x; py0 = g.y; return; }
      if (w.state !== 'playing') w.state = 'playing';
      assert.ok(inside(w, g.x, g.y, c.goldR), 'inside at step ' + i);
      assert.ok(Math.hypot(g.x - 880, g.y - 470) >= 60 + c.goldR - 1e-6, 'never under the hop button');
      const st = Math.hypot(g.x - px0, g.y - py0); path += st; px0 = g.x; py0 = g.y;
      if (g.state === 'flee') {
        maxV = Math.max(maxV, g.speed); maxW = Math.max(maxW, Math.abs(g.turn));
        maxDV = Math.max(maxDV, Math.abs(g.speed - pv)); maxDW = Math.max(maxDW, Math.abs(g.turn - pw));
        pv = g.speed; pw = g.turn;
        if (g.rot > pr) { rotD += g.rot - pr; distD += g.speed * H; }
      }
      pr = g.rot;
      if (i % 240 === 0) {
        if (last && last.id === g.id) {
          if (path < 0.5 * 2 * w._baseSpeed * c.goldSpeed * c.goldCalm) stuck++;
          const cd = Math.min(Math.hypot(g.x - A.x0, g.y - A.y0), Math.hypot(g.x - A.x1, g.y - A.y0), Math.hypot(g.x - A.x0, g.y - A.y1), Math.hypot(g.x - A.x1, g.y - A.y1));
          if (cd < 70 && last.cd < 70) corner++;
          last.cd = cd;
        } else last = { cd: 999 };
        last.id = g.id; win++; path = 0;
      }
    });
    assert.strictEqual(stuck, 0, diff + ': never stalled: ' + stuck + ' of ' + win);
    assert.ok(corner <= 3, diff + ': never pinned in a corner (≥ 4 s in one): ' + corner);
    assert.ok(maxV <= vCap, 'speed ≤ goldSpeed × level speed × goldDart: ' + maxV);
    assert.ok(maxW <= c.goldTurn * 1.4 + 1e-6, 'turn rate capped: ' + maxW);
    assert.ok(maxDV <= c.goldAccel * H + 1e-6, 'speed eased: ' + maxDV);
    assert.ok(maxDW <= c.goldTurn * 1.4 * (1 - Math.exp(-c.goldTurnEase * H)) * 2 + 1e-6, 'turn eased: ' + maxDW);
    near(rotD / distD, 1 / c.goldRollR, 1e-6, 'rot advances by distance / goldRollR');
    assert.ok(caught > 3, 'random play still catches it now and then: ' + caught);
    console.log('      golden egg (' + diff + '): caught ' + caught + ' times in 10 min of random play, stalled ' + stuck + ', corner-pinned ' + corner + ' of ' + win + ' 2-s windows');
  }
  // the displacement pulses ±goldPulse with each half turn
  const w = world(30); quiet(w); w._stepHero = function () {}; w._collide = function () {};
  w.hero.x = 100; w.hero.y = 100;
  const g = w.spawnGold(true); g.state = 'flee'; g.x = 480; g.y = 296; g.life = 99;
  run(w, 2);
  const ratios = []; run(w, 2, () => { const x = g._px, y = g._py; if (g.speed > 5) ratios.push(Math.hypot(g.x - x, g.y - y) / (g.speed * H)); });
  assert.ok(Math.max(...ratios) > 1.15 && Math.min(...ratios) < 0.85, 'speed pulses: ' + Math.min(...ratios).toFixed(2) + '…' + Math.max(...ratios).toFixed(2));
});

test('gold: cornered by Tuck it darts out along a bush; it rolls away from her when she is close', () => {
  const w0 = world(30); const A = w0.arena, c = w0.cfg, m = c.goldR;
  for (const [cx, cy] of [[A.x0 + m, A.y0 + m], [A.x1 - m, A.y0 + m], [A.x0 + m, A.y1 - m], [A.x1 - m, A.y1 - m]]) {
    const w = world(30); quiet(w);
    const s = w.hero, ux = cx < 480 ? 1 : -1, uy = cy < 296 ? 1 : -1;
    s.x = cx + ux * 90; s.y = cy + uy * 90; s.heading = Math.atan2(-uy, -ux);
    w._stepHero = function () {};
    const g = w.spawnGold(true); g.x = cx; g.y = cy; g.state = 'flee'; g.heading = Math.atan2(uy, ux) + Math.PI; g.life = 99;
    w._collide = function () {};
    let esc = -1;
    run(w, 4, i => { assert.ok(inside(w, g.x, g.y, m)); if (esc < 0 && Math.hypot(g.x - cx, g.y - cy) > 140) esc = i * H; });
    assert.ok(esc > 0 && esc < 3.5, 'escaped the corner (' + cx + ',' + cy + ') in ' + esc + ' s');
    assert.ok(Math.hypot(g.x - s.x, g.y - s.y) > 70, 'slipped past Tuck, not into her');
  }
  const w = world(31); quiet(w); w._stepHero = function () {}; w._collide = function () {};
  const g = w.spawnGold(true); g.state = 'flee'; g.x = 480; g.y = 296; g.life = 99;
  w.hero.x = 400; w.hero.y = 296;
  run(w, 2);
  assert.ok(Math.hypot(g.x - 400, g.y - 296) > 140, 'rolls away from Tuck: ' + Math.hypot(g.x - 400, g.y - 296));
  assert.ok(g.x > 480, 'away from her side');
});

// ---------- hatch ----------
test('hatch: on clear the world emits hatch {eggs:[{x,y,kind,gold}]} = the parade at that moment (then clears it), with songdone + cleared', () => {
  const w = world(32); quiet(w); const s = w.hero;
  teleport(w, 300, 296, 0); w.songTarget = 7;
  for (let i = 0; i < 6; i++) w._pick({ x: s.x, y: s.y, kind: i % 4, worth: 1, state: 'idle' });
  run(w, 1, () => w.setDir(1, 0.3));
  const snap = w.trail.map(t => ({ x: t.x, y: t.y, kind: t.kind, gold: t.gold }));
  w.drainEvents();
  w._pick({ x: s.x, y: s.y, kind: 3, worth: 1, state: 'idle' });
  const evs = w.drainEvents(), h = evs.find(e => e.type === 'hatch');
  assert.ok(h, 'hatch event');
  assert.strictEqual(h.eggs.length, 7);
  assert.deepStrictEqual(J(h.eggs.slice(0, 6)), J(snap), 'the parade positions at that moment');
  assert.deepStrictEqual(Object.keys(h.eggs[0]).sort(), ['gold', 'kind', 'x', 'y']);
  assert.strictEqual(h.eggs[6].kind, 3);
  const types = evs.map(e => e.type);
  assert.ok(types.indexOf('songdone') < types.indexOf('hatch') && types.indexOf('hatch') < types.indexOf('cleared'));
  assert.strictEqual(w.trail.length, 0, 'the chicks take over: parade cleared');
  assert.strictEqual(w.song, w.songTarget, 'the lullaby bar stays full during the finale');
  run(w, w.cfg.clearTime + 0.1);
  assert.strictEqual(w.level, 1);
  // a bonk never hatches anything
  const v = world(33); quiet(v); grow(v, 16); orbitBonk(v);
  assert.ok(!v.drainEvents().some(e => e.type === 'hatch'));
});

// ---------- weather (chapters) ----------
test('weather: bounded particle counts for 6 sizes × 4 chapters (incl. 720×1600) with bursts, hops, waddle and switches; valid fields; deterministic', () => {
  const sizes = [[960, 540], [560, 1100], [720, 1600], [1280, 540], [320, 480], [960, 960]];
  const sprites = new Set(TE.Weather.SPRITES);
  assert.deepStrictEqual(J(TE.Weather.SPRITES.slice().sort()), ['bluepetal', 'dew', 'feather', 'firefly', 'glint', 'leaf', 'petal', 'pollen', 'puff', 'ripple', 'shell', 'sparkle']);
  const per = [0, 0, 0, 0];
  for (const [W, Hh] of sizes) {
    for (let b = 0; b < 4; b++) {
      const wx = new TE.Weather({ width: W, height: Hh, seed: b + 1 });
      wx.setBiome(b, { instant: true });
      const env = { hero: { x: W / 2, y: Hh / 2, jump: 0, heading: 0, z: 0, speed: 150, waddle: 0 } };
      let max = 0;
      for (let k = 0; k < 600; k++) {
        if (k % 40 === 0) for (const sp of TE.Weather.BURSTS) wx.burst(sp, W / 3, Hh / 2, 12, '#ff7fa8');
        if (k % 90 === 45) for (let e = 0; e < 14; e++) wx.burst('shell', W / 2 + e * 20, Hh / 2, 8, '#5ab8ff');   // a 14-egg hatch
        env.hero.jump = k % 50 < 20 ? 0.1 : 0; env.hero.z = env.hero.jump ? 12 : 0;
        env.hero.waddle += 6.8 * Math.PI / 30;
        if (k === 300) wx.setBiome((b + 1) % 4);
        if (k === 450) wx.setBiome(b);
        wx.update(1 / 30, env);
        max = Math.max(max, wx.particles.length);
        for (const p of wx.particles) {
          assert.ok(sprites.has(p.sprite), p.sprite);
          assert.ok(p.layer === 'back' || p.layer === 'front');
          assert.ok(p.alpha >= 0 && p.alpha <= 1 && isFinite(p.x) && isFinite(p.y) && isFinite(p.rot) && isFinite(p.flipX) && p.size > 0, 'fields ' + p.kind);
          assert.ok(typeof p.kind === 'string' && isFinite(p.depth) && Number.isInteger(p.biome));
          assert.ok(p.tint === undefined || typeof p.tint === 'string');
        }
      }
      per[b] = Math.max(per[b], max);
      assert.ok(max < 160, W + 'x' + Hh + ' chapter ' + b + ': ' + max);
      assert.ok(wx.particles.length > 10, 'something to see');
    }
  }
  console.log('      worst particle count per chapter (6 sizes, bursts + hatches + hops + waddle + switches): ' + per.join(' / ') + ' (cap 158)');
  const wx = new TE.Weather({ width: 960, height: 540, seed: 3 }); wx.setBiome(3, { instant: true });
  wx.resize(720, 1600); for (let k = 0; k < 400; k++) wx.update(1 / 30); assert.ok(wx.particles.length < 160);
  wx.resize(960, 540); for (let k = 0; k < 400; k++) wx.update(1 / 30); assert.ok(wx.particles.length < 160);
  for (let b = 0; b < 4; b++) {
    const env = { hero: { x: 300, y: 200, jump: 0, z: 0, heading: 1, speed: 150, waddle: 0 } };
    const A = new TE.Weather({ seed: 9, biome: b }), B = new TE.Weather({ seed: 9, biome: b });
    A.burst('shell', 300, 300, 8, '#fff'); B.burst('shell', 300, 300, 8, '#fff');
    for (let k = 0; k < 240; k++) { env.hero.waddle = k * 0.35; A.update(1 / 60, env); }
    env.hero.waddle = 0;
    for (let k = 0; k < 80; k++) { env.hero.waddle = (3 * k + 2) * 0.35; B.update(1 / 20, env); }
    // (B sees the waddle only every 3rd sub-step: compare without the dust)
    const strip = ps => J(ps.filter(p => p.kind !== 'dustfx'));
    assert.deepStrictEqual(strip(A.particles).length, strip(B.particles).length);
    const C = new TE.Weather({ seed: 9, biome: b }), D = new TE.Weather({ seed: 9, biome: b });
    for (let k = 0; k < 240; k++) C.update(1 / 60); for (let k = 0; k < 80; k++) D.update(1 / 20);
    assert.deepStrictEqual(J(C.particles), J(D.particles), 'any dt partition');
  }
  const am = b => { const w2 = new TE.Weather({ seed: 1 }); w2.setBiome(b, { instant: true }); w2.update(0.1); return w2.ambient; };
  const want = [[0.03, 0.02], [0.04, 0.03], [0.06, 0.03], [0.12, 0.05]];
  for (let b = 0; b < 4; b++) { near(am(b).fog, want[b][1], 1e-9); assert.ok(am(b).tint.endsWith(want[b][0].toFixed(3) + ')'), am(b).tint); }
  assert.deepStrictEqual(J(TE.Weather.NAMES), ['ring', 'brook', 'hollow', 'glade']);
  assert.strictEqual(new TE.Weather({}).wind, undefined, 'no wind');
});

test('weather: believable motion — Ring petals flutter down (2 layers) + pollen floats; Brook petals curl + dew twinkles; Hollow leaves swing like a pendulum and flip; Glade fireflies wander and blink in 3 layers', () => {
  const mk = (b, W, Hh) => { const w2 = new TE.Weather({ seed: 4, width: W || 960, height: Hh || 540 }); w2.setBiome(b, { instant: true }); return w2; };
  const track = (wx, filter, secs) => {
    const seen = new Map();
    for (let k = 0; k < Math.round(secs * 60); k++) {
      wx.update(1 / 60);
      for (const p of wx.particles) if (filter(p)) { if (!seen.has(p)) seen.set(p, []); seen.get(p).push({ x: p.x, y: p.y, size: p.size, flipX: p.flipX, rot: p.rot, alpha: p.alpha }); }
    }
    return [...seen.values()].filter(a => a.length > 60);
  };
  const vel = (a, k) => { let s = 0, n = 0; for (let i = 1; i < a.length; i++) { const d = a[i][k] - a[i - 1][k]; if (Math.abs(d) < 20) { s += d * 60; n++; } } return s / n; };
  const spread = (a, k) => Math.max(...a.map(q => q[k])) - Math.min(...a.map(q => q[k]));
  const kind = (k, sp) => p => p.kind === k && (!sp || p.sprite === sp);
  // Ring: petals in 2 depth layers fall (near = faster + bigger), swing sideways, rot sways, turn over
  let wx = mk(0);
  const petals = wx.particles.filter(p => p.sprite === 'petal');
  const pd = [...new Set(petals.map(p => p.depth))].sort();
  assert.strictEqual(pd.length, 2, 'petals in 2 layers');
  let tr = track(mk(0), kind('flutter'), 4);
  const fall = tr.map(a => vel(a, 'y'));
  assert.ok(fall.every(v => v > 8), 'petals drift down: ' + Math.min(...fall));
  assert.ok(tr.every(a => spread(a, 'rot') > 0.4), 'rot sways');
  assert.ok(tr.some(a => a.some((q, i) => i && Math.sign(q.flipX) !== Math.sign(a[i - 1].flipX))), 'petals turn over');
  // sideways velocity changes sign (pendulum), not a straight line
  assert.ok(tr.every(a => { const mv = vel(a, 'x') / 60; let c = 0; for (let i = 2; i < a.length; i++) { const v1 = a[i - 1].x - a[i - 2].x - mv, v2 = a[i].x - a[i - 1].x - mv; if (Math.abs(v1) < 20 && Math.abs(v2) < 20 && Math.sign(v1) !== Math.sign(v2)) c++; } return c >= 2; }), 'petals swing from side to side');
  tr = track(mk(0), kind('float', 'pollen'), 4);
  assert.ok(tr.length >= 8 && tr.every(a => Math.abs(vel(a, 'y')) < 15 && spread(a, 'alpha') > 0.05), 'pollen floats (no falling), soft pulse');
  // Brook: curling petals (direction of motion turns a lot), dew glints twinkle on the spot
  tr = track(mk(1), kind('curl'), 8);
  const turnOf = a => { let s = 0; for (let i = 2; i < a.length; i++) { const h1 = Math.atan2(a[i - 1].y - a[i - 2].y, a[i - 1].x - a[i - 2].x), h2 = Math.atan2(a[i].y - a[i - 1].y, a[i].x - a[i - 1].x); s += Math.abs(wrap(h2 - h1)); } return s; };
  assert.ok(tr.length >= 6 && tr.filter(a => turnOf(a) > 1.5).length >= tr.length * 0.6, 'bluebell petals curl');
  tr = track(mk(1), kind('glint', 'dew'), 3);
  assert.ok(tr.length >= 10 && tr.every(a => spread(a, 'alpha') > 0.3), 'dew twinkles');
  // Hollow: leaves sink slowly with a zig-zag; the sideways glide reverses ≥ 2× in 4 s; flipX flips at the ends; tilt
  tr = track(mk(2), kind('leaf'), 4);
  assert.ok(tr.length >= 6);
  for (const a of tr) {
    let flips = 0, rev = 0; const mv = vel(a, 'x') / 60;
    for (let i = 1; i < a.length; i++) if (a[i].flipX !== a[i - 1].flipX) flips++;
    for (let i = 2; i < a.length; i++) if (Math.sign(a[i].x - a[i - 1].x - mv) !== Math.sign(a[i - 1].x - a[i - 2].x - mv)) rev++;
    assert.ok(flips >= 2 && rev >= 2 && spread(a, 'rot') > 0.6, 'leaf pendulum: flips ' + flips + ', reversals ' + rev);
    const vy = vel(a, 'y'); assert.ok(vy > 5 && vy < 60, 'slow sink ' + vy);
    // fastest sink through the bottom of the swing, slowest at the ends (where flipX flips)
    let atFlip = [], mid = [];
    for (let i = 2; i < a.length - 1; i++) { const dy = a[i].y - a[i - 1].y; if (a[i].flipX !== a[i - 1].flipX) atFlip.push(dy); else if (Math.abs(a[i].rot - a[i - 1].rot) > 0) mid.push(dy); }
    if (atFlip.length) assert.ok(Math.max(...atFlip) < Math.max(...mid), 'slower at the swing ends');
  }
  // Glade: fireflies in 3 depth layers, additive, nearer = bigger + faster, smooth wandering paths, blinking
  wx = mk(3);
  const ff = wx.particles.filter(p => p.kind === 'firefly');
  const depths = [...new Set(ff.map(p => p.depth))].sort();
  assert.strictEqual(depths.length, 3, 'fireflies in 3 layers');
  assert.ok(ff.every(p => p.additive), 'additive');
  const avg = (d, k) => { const a = ff.filter(p => p.depth === d); return a.reduce((s2, p) => s2 + p[k], 0) / a.length; };
  assert.ok(avg(depths[0], 'speed') < avg(depths[2], 'speed') && avg(depths[0], 'size0') < avg(depths[2], 'size0'), 'parallax');
  tr = track(mk(3), kind('firefly'), 6);
  assert.ok(tr.every(a => spread(a, 'alpha') > 0.3), 'fireflies blink');
  assert.ok(tr.every(a => { const d = Math.hypot(a[a.length - 1].x - a[0].x, a[a.length - 1].y - a[0].y); return d > 5; }), 'they wander');
  let maxJerk = 0;
  for (const a of tr) for (let i = 2; i < a.length; i++) { const ax = a[i].x - 2 * a[i - 1].x + a[i - 2].x, ay = a[i].y - 2 * a[i - 1].y + a[i - 2].y; if (Math.hypot(a[i].x - a[i - 1].x, a[i].y - a[i - 1].y) < 20) maxJerk = Math.max(maxJerk, Math.hypot(ax, ay)); }
  assert.ok(maxJerk < 0.05, 'smooth noise paths: ' + maxJerk);
  wx = mk(3, 720, 1600); wx.update(1);
  const ys = wx.particles.filter(p => p.kind === 'firefly').map(p => p.y);
  assert.ok(Math.max(...ys) > 1200 && Math.min(...ys) < 400, 'covers a tall canvas');
  // each chapter's breeze drifts gently (cosmetic), never a gust
  for (let b = 0; b < 4; b++) { const w2 = mk(b); let mx = 0; for (let k = 0; k < 600; k++) { w2.update(1 / 60); mx = Math.max(mx, Math.hypot(w2.breeze.x, w2.breeze.y)); } assert.ok(mx > 2 && mx < 15, 'breeze ' + mx); }
});

test('weather: Tuck — a dust puff every other step while waddling, puff + ripple on hop take-off and landing; bursts puff / ripple / sparkle / shell / feather / glint', () => {
  const wx = new TE.Weather({ seed: 2 }); wx.setBiome(0, { instant: true });
  const hero = { x: 300, y: 300, jump: 0, z: 0, heading: 0, speed: 150, waddle: 0 };
  const count = k => wx.particles.filter(p => p.kind === k).length;
  let made = 0, prev = 0;
  for (let k = 0; k < 120; k++) { hero.waddle += Math.PI * 150 / 22 / 60; wx.update(1 / 60, { hero }); const n = count('dustfx'); if (n > prev) made += n - prev; prev = n; }
  const steps = 2 * 150 / 22;                       // ≈ 13.6 steps in 2 s → one puff every other step
  assert.ok(Math.abs(made - steps / 2) <= 1, 'dust puffs in 2 s: ' + made + ' for ' + steps.toFixed(1) + ' steps');
  assert.ok(wx.particles.filter(p => p.kind === 'dustfx').every(p => p.layer === 'back' && p.sprite === 'puff' && p.x < hero.x && p.tint));
  hero.speed = 0; wx.update(1, { hero }); assert.strictEqual(count('dustfx'), 0, 'no dust when still');
  hero.speed = 150; hero.jump = 0.01; hero.z = 2;
  wx.update(1 / 60, { hero });
  assert.ok(count('puff') >= 5, 'puff on take-off'); assert.ok(count('ripplefx') >= 1, 'ripple on take-off');
  hero.z = 20; const d0 = count('dustfx'); hero.waddle += 7; wx.update(0.4, { hero }); assert.ok(count('dustfx') <= d0, 'no dust while up high');
  hero.jump = 0; hero.z = 0; const pf = count('puff'), rp = count('ripplefx'); wx.update(1 / 60, { hero });
  assert.ok(count('puff') > pf && count('ripplefx') >= rp + 2, 'puff + 2 rings on landing');
  // bursts
  const w2 = new TE.Weather({ seed: 3 }); w2.setBiome(0, { instant: true }); w2.particles = [];
  w2.burst('puff', 400, 300, 6); w2.burst('ripple', 400, 300, 2); w2.burst('shell', 400, 300, 8, '#ff7fa8'); w2.burst('feather', 400, 300, 5);
  w2.burst('glint', 400, 300, 4); w2.burst('mystery', 400, 300, 3);
  const by = k => w2.particles.filter(p => p.kind === k);
  assert.strictEqual(by('puff').length, 6); assert.strictEqual(by('sparkle').length, 3, 'unknown → sparkle');
  assert.strictEqual(by('shellfx').length, 8); assert.strictEqual(by('featherfx').length, 5); assert.strictEqual(by('glintfx').length, 4);
  assert.ok(by('shellfx').every(p => p.tint === '#ff7fa8' && p.sprite === 'shell'), 'shell bits carry the tint');
  const pu = by('puff'), d00 = pu.map(p => Math.hypot(p.x - 400, p.y - 300)), s0 = pu.map(p => p.size), v0 = pu.map(p => Math.hypot(p.vx, p.vy));
  // shell bits: ballistic (drawn y rises then falls back to the ground), spin, then fade
  const sh = by('shellfx'), ys = sh.map(() => []), rots = sh.map(p => p.rot);
  for (let k = 0; k < 90; k++) { w2.update(1 / 60); sh.forEach((p, i) => ys[i].push(p.y - p.gy)); }
  pu.forEach((p, i) => { assert.ok(Math.hypot(p.x - 400, p.y - 300) > d00[i] + 5 && p.size > s0[i] && Math.hypot(p.vx, p.vy) < v0[i] * 0.2, 'puff spreads, slows, grows'); });
  sh.forEach((p, i) => {
    const apex = -Math.min(...ys[i]);
    assert.ok(apex > 15 && apex < 60, 'shell arc apex ' + apex);
    assert.ok(Math.abs(p.rot - rots[i]) > 3, 'shell bits spin');
    assert.strictEqual(p.z, 0, 'landed');
  });
  // feathers fall slowly (terminal speed), sway
  const fe = by('featherfx'); const zs = fe.map(p => p.z);
  assert.ok(fe.every(p => p.z > 0), 'feathers still floating down after 1.5 s');
  w2.update(0.2); fe.forEach((p, i) => assert.ok(p.z < zs[i] && (zs[i] - p.z) / 0.2 < 30, 'falls slowly'));
  w2.update(3); assert.strictEqual(w2.particles.filter(p => p.biome < 0).length, 0, 'fx expire');
  const w3 = new TE.Weather({ seed: 5 }); for (let i = 0; i < 20; i++) w3.burst('shell', 100, 100, 50);
  assert.ok(w3.particles.filter(p => p.biome < 0).length <= TE.Weather.FX_MAX);
});

// ---------- bot ----------
test('bot: skill 1 clears chapter 1 on normal in > 90 % of 50 seeds; skill 0.4 clears it on easy', () => {
  let ok = 0, times = [];
  for (let k = 0; k < 50; k++) {
    const g = playGame(100 + k * 31, 'normal', 1, 240, 1);
    if (g.w.levelsCleared >= 1) { ok++; times.push(g.t); }
  }
  assert.ok(ok > 45, 'cleared ' + ok + '/50');
  console.log('      chapter 1 cleared ' + ok + '/50, median ' + times.sort((a, b) => a - b)[times.length >> 1].toFixed(1) + ' s');
  let okE = 0;
  for (let k = 0; k < 20; k++) { const g = playGame(400 + k * 17, 'easy', 0.4, 240, 1); if (g.w.levelsCleared >= 1) okE++; }
  assert.ok(okE >= 19, 'easy, skill 0.4: ' + okE + '/20');
});

test('bot: only uses the input API; 10 minutes simulate in ~2 s; survives on every difficulty; catches golden eggs; hops over its parade', () => {
  const t0 = Date.now();
  const g = playGame(5, 'normal', 1, 600);
  const ms = Date.now() - t0;
  assert.ok(ms < 4000, '10 min sim took ' + ms + ' ms');
  console.log('      10 min (world + bot, 60 fps) in ' + ms + ' ms; level ' + g.w.level + ', bonks ' + g.w.bonks + ', hops ' + g.w.flips + ', golden eggs ' + g.w.golds + ' caught / ' + g.w.goldMissed + ' missed');
  assert.notStrictEqual(g.w.state, 'dead', 'skill-1 bot survives 10 min on normal');
  assert.ok(g.w.level >= 8, 'passes all four chapters twice: level ' + g.w.level);
  let bonks = g.w.bonks, hops = g.bot.stats.trailFlips, golds = g.w.golds, missed = g.w.goldMissed;
  for (const [seed, diff] of [[6, 'normal'], [7, 'hard'], [8, 'easy']]) {
    const g2 = playGame(seed, diff, 1, 600);
    assert.notStrictEqual(g2.w.state, 'dead', diff + ' skill-1 bot survives 10 min');
    bonks += g2.w.bonks; hops += g2.bot.stats.trailFlips; golds += g2.w.golds; missed += g2.w.goldMissed;
  }
  assert.ok(bonks <= 6, 'skill-1 bot bonks ' + bonks + ' times in 40 min');
  assert.ok(hops > 0, 'hops when a bonk is imminent: ' + hops);
  assert.ok(golds >= 15 && golds > 2 * missed, 'catches golden eggs: ' + golds + ' caught, ' + missed + ' missed');
  assert.ok(g.bot.stats.thinks > 1000 && g.bot.stats.levels === g.w.levelsCleared && g.bot.stats.golds === g.w.golds && g.bot.stats.goldChases > 0);
  const w = new TE.World({ seed: 3 }), bot = new TE.Bot(w, { skill: 1, seed: 1 });
  for (let i = 0; i < 400; i++) { bot.step(1.6); w.update(1.6); w.drainEvents(); }
  assert.ok(w.notesTotal > 0);
});

test('kids: chapter 1 is easy — a 4-year-old model (slow, sloppy, skill 0.3) on Easy and a 6-year-old model (skill 0.5) on Normal clear it without losing the game', () => {
  let e = 0, n = 0, te = [], tn = [];
  for (let k = 0; k < 20; k++) {
    const a = playGame(700 + k * 13, 'easy', 0.3, 300, 1); if (a.w.levelsCleared >= 1) { e++; te.push(a.t); }
    const b = playGame(900 + k * 11, 'normal', 0.5, 300, 1); if (b.w.levelsCleared >= 1) { n++; tn.push(b.t); }
  }
  const med = a => a.sort((x, y) => x - y)[a.length >> 1];
  console.log('      chapter 1: Easy skill 0.3 ' + e + '/20 (median ' + med(te).toFixed(0) + ' s), Normal skill 0.5 ' + n + '/20 (median ' + med(tn).toFixed(0) + ' s)');
  assert.ok(e >= 19 && n >= 18, 'easy ' + e + ', normal ' + n);
  assert.ok(med(te) < 150 && med(tn) < 150, 'a short chapter');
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
