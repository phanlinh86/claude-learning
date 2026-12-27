#!/usr/bin/env node
// Drizzle's Deep Orchard — headless unit tests for rng / world / weather / bot (node, no deps).
// Run from projects/daily-game/cloud-orchard-merge:   node tests/unit/run.js          (add --stats for the tuning report)
'use strict';
const assert = require('assert');
const { load } = require('./load');

const DDO = load();
const W = DDO.World, C = W.CONFIG, H = C.STEP;
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
/** deep equality across the vm realm boundary (objects made in the sandbox have another Object prototype) */
const same = (a, b, m) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), m);
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, (m || '') + ' got ' + a + ' want ' + b + ' ±' + tol);

const EVENTS = ['aim', 'place', 'dropStart', 'land', 'hop', 'merge', 'harvest', 'crystal', 'rainbow', 'combo', 'multUp', 'gift',
  'wilt', 'dry', 'rescue', 'nearFull', 'levelClear', 'levelUp', 'gameOver', 'stray'];
const CODE = { seed: 0, sprout: 1, sapling: 2, tree: 3, pebble: 5, crystal: 6, rainbow: 7 };

// ---------- helpers ----------
function mk(diff, seed, level) { return new W({ seed: seed || 1, difficulty: diff || 'normal', level: level || 0 }); }
/** an empty board in phase 'aim' with no pending events */
function blank(diff, seed, level) { const w = mk(diff, seed, level); w.debugClear(); w.drainEvents(); return w; }
function set(w, c, r, name) { const kt = W.kindTier(CODE[name]); w.debugSet(c, r, kt.kind, kt.tier); }
function code(w, c, r) { return W.codeOf(w.grid[r][c]); }
function steps(w, n) { const ev = []; for (let i = 0; i < n; i++) { w.update(H); ev.push(...w.drainEvents()); } return ev; }
function runUntil(w, pred, max) {
  const ev = []; let t = 0; max = max || 20;
  while (t < max) { w.update(H); t += H; const e = w.drainEvents(); ev.push(...e); if (pred(e, w)) break; }
  return { ev, t };
}
/** plant `name` at (c, r) and run until the board is waiting again (aim / clear / over) */
function plant(w, c, r, name) {
  w.current = w._piece(CODE[name]);
  assert.ok(w.place(c, r), 'place ' + c + ',' + r);
  return runUntil(w, (e, ww) => ww.phase === 'aim' || ww.phase === 'clear' || ww.phase === 'over', 20).ev;
}
const of = (ev, t) => ev.filter(e => e.type === t);
function noGroups(w) {
  const g = w.codes();
  for (let i = 0; i < g.length; i++) if (g[i] >= 0 && W.groupAt(g, i % 6, (i / 6) | 0, g[i]).length >= 3) return false;
  return true;
}
function botRun(diff, seed, skill, seconds, opts) {
  const w = mk(diff, seed), b = new DDO.Bot(w, Object.assign({ skill, seed: seed + 100 }, opts || {}));
  const ev = []; let t = 0; const dt = 1 / 30;
  while (t < seconds && w.phase !== 'over') { b.step(dt); w.update(dt); t += dt; ev.push(...w.drainEvents()); }
  return { w, b, ev, t };
}

// ---------- basics ----------
test('CONFIG and constants', () => {
  assert.strictEqual(W.COLS, 6); assert.strictEqual(W.ROWS, 5);
  assert.ok(C.STEP <= 1 / 120 + 1e-12);
  near(C.DRIZZLE_Y, 6.15, 1e-9); near(C.DROP_Y0, 5.75, 1e-9);
  for (const d of ['easy', 'normal', 'hard']) {
    assert.strictEqual(C.SPAWN[d].length, 4);
    assert.strictEqual(C.SPAWN[d][0][3], 0, 'no pebbles in zone 1 (' + d + ')');
    assert.strictEqual(C.GOAL[d].length, 4);
  }
  assert.ok(C.GOAL.hard[0] > C.GOAL.normal[0], 'hard has bigger goals');
  assert.ok(C.SPAWN.hard[3][3] > C.SPAWN.normal[3][3], 'hard has more pebbles');
  assert.strictEqual(W.goalFor('normal', 4), C.GOAL.normal[0] + C.GOAL_LOOP.normal, 'the loop raises the goals');
});

test('new game: starter pairs, seeds in hand, no ready-made groups, no pebbles in zone 1', () => {
  for (const d of ['easy', 'normal', 'hard']) for (let s = 1; s <= 30; s++) {
    const w = mk(d, s);
    assert.strictEqual(w.phase, 'aim'); assert.strictEqual(w.level, 0); assert.strictEqual(w.zone, 0);
    assert.strictEqual(w.current.kind, 'plant'); assert.strictEqual(w.current.tier, 0);
    assert.strictEqual(w.next.tier, 0);
    assert.ok(noGroups(w), 'no group of 3 at the start');
    assert.ok(w.codes().indexOf(5) < 0, 'no pebbles in zone 1');
    assert.strictEqual(30 - w.emptyCount(), C.STARTER[d].length * 2, 'starter pairs placed');
    let canMerge = false;
    for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) if (w.previewMerge(c, r)) canMerge = true;
    assert.ok(canMerge, 'the first seed can merge somewhere');
    assert.strictEqual(w.rescues, C.RESCUES[d]);
  }
});

test('determinism: same seed + bot → identical state; another seed differs', () => {
  const a = botRun('normal', 42, 0.8, 120).w.getState(), b = botRun('normal', 42, 0.8, 120).w.getState();
  assert.strictEqual(JSON.stringify(a), JSON.stringify(b));
  const c = botRun('normal', 43, 0.8, 120).w.getState();
  assert.notStrictEqual(JSON.stringify(a), JSON.stringify(c));
});

test('canPlace / place guards', () => {
  const w = blank('normal'); set(w, 2, 2, 'seed');
  assert.ok(!w.canPlace(2, 2), 'occupied'); assert.ok(!w.canPlace(6, 0), 'out of bounds'); assert.ok(!w.canPlace(-1, 0));
  assert.ok(!w.place(2, 2));
  assert.ok(w.place(0, 0)); assert.strictEqual(w.phase, 'drop');
  assert.ok(!w.canPlace(1, 1), 'not while dropping'); assert.ok(!w.place(1, 1));
  assert.strictEqual(w.current, null, 'the piece is in the drop');
});

// ---------- merge rules ----------
test('three in a row → sprout at the planted square (end of the line), others hop', () => {
  const w = blank(); set(w, 1, 0, 'seed'); set(w, 2, 0, 'seed');
  const ev = plant(w, 0, 0, 'seed');
  assert.strictEqual(code(w, 0, 0), 1, 'sprout where planted');
  assert.strictEqual(w.grid[0][1], null); assert.strictEqual(w.grid[0][2], null);
  const hops = of(ev, 'hop'); assert.strictEqual(hops.length, 2);
  for (const h of hops) { assert.strictEqual(h.tc, 0); assert.strictEqual(h.tr, 0); }
  const m = of(ev, 'merge'); assert.strictEqual(m.length, 1);
  same(Object.keys(m[0]).sort(), ['c', 'chain', 'count', 'kind', 'mult', 'points', 'r', 'result', 'tier', 'type'].sort());
  assert.strictEqual(m[0].kind, 'plant'); assert.strictEqual(m[0].tier, 0); assert.strictEqual(m[0].count, 3);
  assert.strictEqual(m[0].points, C.BASE[1] * 3 * 1); assert.strictEqual(m[0].chain, 1);
  assert.strictEqual(w.score, m[0].points); assert.strictEqual(w.combo, 1); assert.strictEqual(w.dry, 0);
});

test('L-shape merges at the planted corner', () => {
  const w = blank(); set(w, 0, 0, 'sprout'); set(w, 0, 1, 'sprout');
  plant(w, 1, 0, 'sprout');
  assert.strictEqual(code(w, 1, 0), 2); assert.strictEqual(w.grid[0][0], null); assert.strictEqual(w.grid[1][0], null);
});

test('two touching but not three: no merge, both stay', () => {
  const w = blank(); set(w, 0, 0, 'seed'); set(w, 2, 0, 'sprout');
  const ev = plant(w, 1, 0, 'seed');
  assert.strictEqual(of(ev, 'merge').length, 0); assert.strictEqual(code(w, 0, 0), 0); assert.strictEqual(code(w, 1, 0), 0);
  assert.strictEqual(w.dry, 1); assert.strictEqual(of(ev, 'dry')[0].dry, 1);
});

test('4- and 5-groups merge with count and points = BASE × size × mult', () => {
  let w = blank(); set(w, 0, 0, 'seed'); set(w, 1, 0, 'seed'); set(w, 3, 0, 'seed');
  let m = of(plant(w, 2, 0, 'seed'), 'merge')[0];
  assert.strictEqual(m.count, 4); assert.strictEqual(m.points, C.BASE[1] * 4); assert.strictEqual(code(w, 2, 0), 1);
  w = blank(); set(w, 1, 1, 'sprout'); set(w, 3, 1, 'sprout'); set(w, 2, 0, 'sprout'); set(w, 2, 2, 'sprout');
  m = of(plant(w, 2, 1, 'sprout'), 'merge')[0];
  assert.strictEqual(m.count, 5); assert.strictEqual(m.points, C.BASE[2] * 5); assert.strictEqual(code(w, 2, 1), 2);
  assert.strictEqual(w.emptyCount(), 29);
});

test('cascade seed → sprout → sapling → tree, harvest empties the square and fills the basket', () => {
  const w = blank();
  set(w, 0, 2, 'seed'); set(w, 1, 2, 'seed');
  set(w, 3, 2, 'sprout'); set(w, 4, 2, 'sprout');
  set(w, 2, 1, 'sapling'); set(w, 2, 0, 'sapling');
  const ev = plant(w, 2, 2, 'seed');
  const m = of(ev, 'merge');
  same(m.map(e => e.tier), [0, 1, 2]); same(m.map(e => e.chain), [1, 2, 3]);
  for (const e of m) { assert.strictEqual(e.c, 2); assert.strictEqual(e.r, 2); }
  const h = of(ev, 'harvest'); assert.strictEqual(h.length, 1);
  assert.strictEqual(h[0].apples, 5); assert.strictEqual(w.apples, 5); assert.strictEqual(w.totalApples, 5);
  assert.strictEqual(h[0].points, 5 * C.APPLE_POINTS * w.mult);
  assert.strictEqual(w.emptyCount(), 30, 'board empty after the harvest');
  assert.strictEqual(w.stats.maxChain, 3); assert.strictEqual(w.stats.harvests, 1);
  // the harvest happens HARVEST_T after the tree appears
  const iTree = ev.findIndex(e => e.type === 'merge' && e.tier === 2), iH = ev.findIndex(e => e.type === 'harvest');
  assert.ok(iH > iTree);
});

test('the tree shakes (leaving) for HARVEST_T before the square empties', () => {
  const w = blank(); set(w, 0, 0, 'sapling'); set(w, 1, 0, 'sapling');
  w.current = w._piece(2); w.place(2, 0);
  const r1 = runUntil(w, e => e.some(x => x.type === 'merge'));
  assert.ok(r1.ev.length);
  const tree = w.grid[0][2]; assert.strictEqual(tree.tier, 3); assert.ok(tree.leaving !== undefined);
  const r2 = runUntil(w, e => e.some(x => x.type === 'harvest'));
  near(r2.t, C.HARVEST_T, 2 * H);
  assert.strictEqual(w.grid[0][2], null);
});

test('harvest apples: 4 saplings → 7, 5 saplings → 9', () => {
  let w = blank(); set(w, 0, 0, 'sapling'); set(w, 1, 0, 'sapling'); set(w, 3, 0, 'sapling');
  assert.strictEqual(of(plant(w, 2, 0, 'sapling'), 'harvest')[0].apples, 7);
  w = blank(); set(w, 1, 1, 'sapling'); set(w, 3, 1, 'sapling'); set(w, 2, 0, 'sapling'); set(w, 2, 2, 'sapling');
  assert.strictEqual(of(plant(w, 2, 1, 'sapling'), 'harvest')[0].apples, 9);
});

test('rainbow: highest plant tier wins, pebbles last, alone → seed', () => {
  let w = blank(); set(w, 1, 2, 'seed'); set(w, 0, 2, 'seed'); set(w, 3, 2, 'sprout'); set(w, 4, 2, 'sprout');
  let ev = plant(w, 2, 2, 'rainbow');
  same(of(ev, 'rainbow')[0].as, { kind: 'plant', tier: 1 });
  assert.strictEqual(of(ev, 'merge')[0].tier, 1); assert.strictEqual(code(w, 2, 2), 2);
  assert.strictEqual(code(w, 1, 2), 0, 'seeds untouched');
  w = blank(); set(w, 1, 2, 'pebble'); set(w, 0, 2, 'pebble'); set(w, 2, 1, 'seed'); set(w, 2, 0, 'seed');
  ev = plant(w, 2, 2, 'rainbow');
  same(of(ev, 'rainbow')[0].as, { kind: 'plant', tier: 0 }, 'a plant beats pebbles');
  w = blank(); set(w, 1, 2, 'pebble'); set(w, 0, 2, 'pebble');
  ev = plant(w, 2, 2, 'rainbow');
  same(of(ev, 'rainbow')[0].as, { kind: 'pebble', tier: 0 }, 'pebbles if nothing else');
  assert.strictEqual(of(ev, 'crystal').length, 1);
  w = blank();
  ev = plant(w, 3, 3, 'rainbow');
  same(of(ev, 'rainbow')[0].as, { kind: 'plant', tier: 0 }); assert.strictEqual(code(w, 3, 3), 0);
  assert.strictEqual(w.stats.rainbows, 1);
});

test('pebble × 3 → crystal that pops for CRYSTAL_POP × mult and empties', () => {
  const w = blank(); set(w, 0, 0, 'pebble'); set(w, 0, 1, 'pebble');
  w.combo = 3; w.mult = 2; w._giftMult = 2;
  const ev = plant(w, 0, 2, 'pebble');
  const m = of(ev, 'merge')[0];
  assert.strictEqual(m.kind, 'pebble'); same(m.result, { kind: 'crystal', tier: 0 });
  assert.strictEqual(m.points, C.BASE_CRYSTAL * 3 * 2);
  const cr = of(ev, 'crystal'); assert.strictEqual(cr.length, 1); assert.strictEqual(cr[0].points, C.CRYSTAL_POP * 2);
  assert.strictEqual(w.emptyCount(), 30); assert.strictEqual(w.stats.crystals, 1);
  assert.strictEqual(of(ev, 'harvest').length, 0);
});

test('pebbles never merge with plants', () => {
  const w = blank(); set(w, 0, 0, 'seed'); set(w, 1, 0, 'seed');
  const ev = plant(w, 2, 0, 'pebble');
  assert.strictEqual(of(ev, 'merge').length, 0);
});

test('previewMerge lists the group and the result', () => {
  const w = blank(); set(w, 0, 0, 'seed'); set(w, 1, 0, 'seed'); w.current = w._piece(0);
  const p = w.previewMerge(2, 0);
  assert.strictEqual(p.cells.length, 3); assert.strictEqual(p.kind, 'plant'); assert.strictEqual(p.tier, 0);
  same(p.result, { kind: 'plant', tier: 1 });
  assert.strictEqual(w.previewMerge(4, 4), null); assert.strictEqual(w.previewMerge(0, 0), null);
});

test('World.simulate agrees with the real resolve (random boards)', () => {
  const rng = new DDO.RNG(9);
  for (let k = 0; k < 150; k++) {
    const w = blank('normal', k + 1);
    for (let i = 0; i < 30; i++) if (rng.next() < 0.5) {
      const nm = rng.pick(['seed', 'sprout', 'sapling', 'pebble']);
      const c = i % 6, r = (i / 6) | 0; set(w, c, r, nm);
      if (!noGroups(w)) w.debugSet(c, r, null);
    }
    const empties = []; for (let i = 0; i < 30; i++) if (!w.grid[(i / 6) | 0][i % 6]) empties.push(i);
    if (!empties.length) continue;
    const e = rng.pick(empties), nm = rng.pick(['seed', 'sprout', 'sapling', 'pebble', 'rainbow']);
    const sim = W.simulate(w.codes(), e % 6, (e / 6) | 0, CODE[nm], w.combo);
    const before = w.score;
    plant(w, e % 6, (e / 6) | 0, nm);
    const g = w.codes();
    same(g, sim.codes, 'board after the resolve');
    assert.strictEqual(w.stats.merges, sim.merges); assert.strictEqual(w.apples, sim.apples);
    assert.strictEqual(w.score - before, sim.points);
  }
});

// ---------- combo vine ----------
test('mult = min(5, 1 + floor(combo/3)); multUp + gift rainbow; combo capped at 12', () => {
  same([0, 2, 3, 5, 6, 9, 12, 20].map(W.multFor), [1, 1, 2, 2, 3, 4, 5, 5]);
  const w = blank(); w.combo = 2;
  set(w, 0, 0, 'seed'); set(w, 1, 0, 'seed');
  const ev = plant(w, 2, 0, 'seed');
  assert.strictEqual(w.combo, 3); assert.strictEqual(w.mult, 2);
  same(of(ev, 'multUp').map(e => e.mult), [2]); assert.strictEqual(of(ev, 'gift').length, 1);
  assert.strictEqual(of(ev, 'merge')[0].mult, 1, 'the merge that grows the flower still scores at the old mult');
  same(of(ev, 'combo')[0], { type: 'combo', combo: 3, mult: 2 });
  assert.strictEqual(w.current.kind, 'rainbow', 'the gift is the next piece → in hand now');
  w.combo = 12; w.mult = 5; set(w, 4, 4, 'seed'); set(w, 5, 4, 'seed'); plant(w, 3, 4, 'seed');
  assert.strictEqual(w.combo, 12); assert.strictEqual(w.mult, 5);
});

test('dry: 3 plantings without a merge wilt one flower (combo − 3); a merge resets dry', () => {
  const w = blank(); w.combo = 7; w.mult = 3; w._giftMult = 3;
  let ev = plant(w, 0, 0, 'seed'); assert.strictEqual(w.dry, 1);
  ev = plant(w, 5, 0, 'sprout'); assert.strictEqual(w.dry, 2);
  ev = plant(w, 0, 4, 'sapling');
  same(of(ev, 'dry').map(e => e.dry), [3]);
  assert.strictEqual(of(ev, 'wilt').length, 1); assert.strictEqual(of(ev, 'wilt')[0].mult, 2);
  assert.strictEqual(w.combo, 4); assert.strictEqual(w.mult, 2); assert.strictEqual(w.dry, 0);
  plant(w, 3, 3, 'pebble'); assert.strictEqual(w.dry, 1);
  set(w, 1, 2, 'seed'); set(w, 2, 2, 'seed'); plant(w, 3, 2, 'seed'); assert.strictEqual(w.dry, 0);
  // re-opening the wilted flower: multUp again, but no second rainbow in this zone
  w.combo = 5; w.mult = 2;
  set(w, 0, 3, 'seed'); set(w, 1, 3, 'seed'); ev = plant(w, 2, 4, 'seed');
  if (!of(ev, 'merge').length) { set(w, 4, 1, 'seed'); set(w, 5, 1, 'seed'); ev = plant(w, 4, 2, 'seed'); }
  same(of(ev, 'multUp').map(e => e.mult), [3]); assert.strictEqual(of(ev, 'gift').length, 0);
});

test('wilting at combo 0 does nothing but reset dry', () => {
  const w = blank();
  plant(w, 0, 0, 'seed'); plant(w, 5, 0, 'sprout'); const ev = plant(w, 0, 4, 'sapling');
  assert.strictEqual(of(ev, 'wilt').length, 0); assert.strictEqual(w.combo, 0); assert.strictEqual(w.dry, 0);
});

// ---------- motion ----------
test('Drizzle glides on a spring: no overshoot > 0.08 u, arrives, drop starts within GLIDE_MAX', () => {
  const w = blank(); w.drizzle.x = w.drizzle.px = 0.5; w.drizzle.target = 0.5;
  w.current = w._piece(0); w.place(5, 4);
  let maxX = 0, t = 0, started = -1;
  while (t < 1.5) {
    w.update(H); t += H;
    maxX = Math.max(maxX, w.drizzle.x);
    if (started < 0 && w.drainEvents().some(e => e.type === 'dropStart')) started = t;
  }
  assert.ok(maxX <= 5.5 + 0.08, 'overshoot ' + maxX);
  near(w.drizzle.x, 5.5, 0.01);
  assert.ok(started > 0 && started <= C.GLIDE_MAX + 2 * H, 'drop started at ' + started);
  // px is the previous step's x
  w.setHover(0); w.update(H); assert.ok(w.drizzle.px !== w.drizzle.x);
});

test('drop falls under gravity: monotonic until the bounce, one small bounce, lands at the cell centre', () => {
  const w = blank(); w.drizzle.x = w.drizzle.px = w.drizzle.target = 2.5;
  w.current = w._piece(0); w.place(2, 0);
  runUntil(w, e => e.some(x => x.type === 'dropStart'));
  const ys = [], vys = []; let landEv = null, settled = false, t = 0;
  while (t < 3) {
    const d = w.drop;
    if (!d) { settled = true; break; }
    ys.push(d.y); vys.push(d.vy);
    w.update(H); t += H;
    for (const e of w.drainEvents()) if (e.type === 'land') landEv = { e, i: ys.length };
  }
  assert.ok(settled, 'settled'); assert.ok(landEv, 'land event');
  near(ys[0], C.DROP_Y0, 0.02, 'starts at DROP_Y0');
  for (let i = 1; i < landEv.i; i++) assert.ok(ys[i] < ys[i - 1], 'monotonic fall at ' + i);
  for (let i = 2; i < landEv.i; i++) near(vys[i - 1] - vys[i], C.DROP_G * H, 1e-9, 'gravity');
  const fallT = landEv.i * H, v0 = C.DROP_V0, dist = C.DROP_Y0 - 0.5;
  near(fallT, (-v0 + Math.sqrt(v0 * v0 + 2 * C.DROP_G * dist)) / C.DROP_G, 2 * H, 'fall time');
  assert.ok(landEv.e.bounce > 0 && landEv.e.bounce <= C.DROP_BOUNCE_MAX + 1e-9, 'small bounce ' + landEv.e.bounce);
  const apex = Math.max(...ys.slice(landEv.i));
  assert.ok(apex > 0.5 && apex - 0.5 < 0.12, 'bounce apex ' + (apex - 0.5));
  assert.strictEqual(of([landEv.e], 'land').length, 1);
  assert.strictEqual(w.grid[0][2].tier, 0);
  runUntil(w, (e, ww) => ww.phase === 'aim', 2); assert.strictEqual(w.phase, 'aim');
});

test('drop state while held: hangs at DROP_Y0 under Drizzle', () => {
  const w = blank(); w.drizzle.x = w.drizzle.px = w.drizzle.target = 0.5;
  w.current = w._piece(1); w.place(5, 0); w.update(H * 3);
  assert.ok(w.drop.held); near(w.drop.y, C.DROP_Y0, 1e-9); near(w.drop.x, w.drizzle.x, 1e-9);
  assert.strictEqual(w.drop.piece.tier, 1);
});

test('hop arcs: start at the piece, apex HOP_H above the line, end exactly at the target', () => {
  const h = { fc: 0, fr: 0, tc: 2, tr: 1, t: 0, dur: 0.3 };
  let p = W.hopPos(h, 0); same([p.x, p.y], [0.5, 0.5]);
  p = W.hopPos(h, 0.3); assert.strictEqual(p.x, 2.5); assert.strictEqual(p.y, 1.5);
  p = W.hopPos(h, 0.15); near(p.y - 1.0, C.HOP_H, 1e-12); near(p.x, 1.5, 1e-12);
  // in the world: hops live for their dur, the merge comes when the last one lands
  const w = blank(); set(w, 0, 0, 'seed'); set(w, 1, 0, 'seed'); set(w, 3, 0, 'seed'); set(w, 3, 1, 'seed');
  w.current = w._piece(0); w.place(2, 0);
  runUntil(w, e => e.some(x => x.type === 'hop'));
  const hops = w.hops.slice(); assert.strictEqual(hops.length, 4);
  const far = hops.find(x => x.fc === 0); near(far.dur, C.HOP_T + C.HOP_T_PER_U, 1e-12);
  for (const x of hops) { const q = W.hopPos(x, x.dur); assert.strictEqual(q.x, 2.5); assert.strictEqual(q.y, 0.5); }
  const r = runUntil(w, e => e.some(x => x.type === 'merge'));
  near(r.t, Math.max(...hops.map(x => x.dur)), 2 * H);
  assert.strictEqual(w.hops.length, 0);
});

test('update() splits big frames into fixed steps and keeps alpha in [0,1)', () => {
  const a = mk('normal', 5), b = mk('normal', 5);
  a.place(0, 4); b.place(0, 4);
  for (let i = 0; i < 120; i++) a.update(H);
  b.update(0.5); b.update(0.5);
  near(a.time, b.time, 1e-9); assert.strictEqual(JSON.stringify(a.grid), JSON.stringify(b.grid));
  b.update(H * 0.5); assert.ok(b.alpha >= 0 && b.alpha < 1);
});

// ---------- zones, rescue, game over ----------
test('zone goal → clear (CLEAR_T) → levelUp with a fresh board and starter pieces', () => {
  const w = blank('normal'); w.apples = w.goal - 5;
  set(w, 0, 0, 'sapling'); set(w, 1, 0, 'sapling');
  const ev = plant(w, 2, 0, 'sapling');
  assert.strictEqual(of(ev, 'levelClear').length, 1); assert.strictEqual(of(ev, 'levelClear')[0].zone, 0);
  assert.strictEqual(w.phase, 'clear'); assert.ok(!w.canPlace(3, 3));
  const r = runUntil(w, e => e.some(x => x.type === 'levelUp'), 5);
  near(r.t, C.CLEAR_T, 2 * H);
  const up = of(r.ev, 'levelUp')[0]; same(up, { type: 'levelUp', zone: 1, level: 1 });
  assert.strictEqual(w.phase, 'aim'); assert.strictEqual(w.zone, 1); assert.strictEqual(w.apples, 0);
  assert.strictEqual(w.goal, W.goalFor('normal', 1)); assert.ok(w.current && w.next);
  assert.ok(30 - w.emptyCount() >= C.STARTER.normal.length * 2, 'starter pieces'); assert.ok(noGroups(w));
  assert.ok(w.totalApples >= 5);
});

test('gotoLevel and the loop: zone = level % 4, loop = floor(level/4), bigger goals', () => {
  const w = mk('hard', 3); w.drainEvents();
  w.gotoLevel(5);
  assert.strictEqual(w.zone, 1); assert.strictEqual(w.loop, 1);
  assert.strictEqual(w.goal, C.GOAL.hard[1] + C.GOAL_LOOP.hard);
  same(of(w.drainEvents(), 'levelUp')[0], { type: 'levelUp', zone: 1, level: 5 });
  assert.ok(noGroups(w));
});

test('rescue Easy: Mo once per zone, digs ≤ 5 pieces (pebbles and seeds first), back to aim', () => {
  const w = blank('easy');
  set(w, 5, 4, 'pebble');
  w.debugFill(0);
  const ev = w.drainEvents(); const res = of(ev, 'rescue');
  assert.strictEqual(res.length, 1); assert.ok(res[0].cells.length <= C.RESCUE_MAX && res[0].cells.length > 0);
  const rank = { 5: 0, 0: 1, 1: 2, 2: 3 }, chosen = new Set(res[0].cells.map(([c, r]) => c + ',' + r));
  let maxIn = -1, minOut = 9;
  for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) {
    const k = rank[code(w, c, r)]; if (chosen.has(c + ',' + r)) maxIn = Math.max(maxIn, k); else minOut = Math.min(minOut, k);
  }
  assert.ok(maxIn <= minOut, 'pebbles and seeds first');
  assert.strictEqual(w.rescues, 0); assert.ok(w.mole);
  const r = runUntil(w, (e, ww) => ww.phase === 'aim', 5);
  near(r.t, C.MOLE_T, 2 * H);
  assert.strictEqual(w.mole, null); assert.strictEqual(w.emptyCount(), res[0].cells.length);
  for (const [c, rr] of res[0].cells) assert.strictEqual(w.grid[rr][c], null);
  w.debugFill(0);
  assert.strictEqual(of(w.drainEvents(), 'gameOver').length, 1, 'second time in the same zone: game over');
  assert.strictEqual(w.phase, 'over');
  const w2 = blank('easy'); w2.rescues = 0; w2.gotoLevel(1); assert.strictEqual(w2.rescues, 1, 'refilled for the next zone');
});

test('rescue Normal: once per game (not refilled by a new zone)', () => {
  const w = blank('normal'); w.debugFill(0);
  assert.strictEqual(of(w.drainEvents(), 'rescue').length, 1);
  runUntil(w, (e, ww) => ww.phase === 'aim', 5);
  w.gotoLevel(1); assert.strictEqual(w.rescues, 0);
  w.debugClear(); w.debugFill(0);
  assert.strictEqual(of(w.drainEvents(), 'gameOver').length, 1);
});

test('rescue Hard: never — a full board is game over at once', () => {
  const w = blank('hard'); assert.strictEqual(w.rescues, 0);
  w.debugFill(0);
  const ev = w.drainEvents();
  assert.strictEqual(of(ev, 'rescue').length, 0); assert.strictEqual(of(ev, 'gameOver').length, 1);
  assert.strictEqual(of(ev, 'gameOver')[0].score, w.score); assert.strictEqual(w.phase, 'over');
  assert.ok(!w.place(0, 0));
});

test('game over when the last square is planted without a merge', () => {
  const w = blank('hard'); w.debugFill(1); assert.strictEqual(w.emptyCount(), 1); w.drainEvents();
  let e = -1; for (let i = 0; i < 30; i++) if (!w.grid[(i / 6) | 0][i % 6]) e = i;
  const c = e % 6, r = (e / 6) | 0, g = w.codes();
  const nm = ['seed', 'sprout', 'sapling', 'pebble'].find(n => W.groupAt(g, c, r, CODE[n]).length < 3);
  const ev = plant(w, c, r, nm);
  assert.strictEqual(of(ev, 'gameOver').length, 1); assert.strictEqual(w.phase, 'over');
  assert.strictEqual(w.drizzle.face, 'oops');
});

test('nearFull fires when ≤ NEAR_FULL squares are left', () => {
  const w = blank('normal'); w.debugFill(6); w.drainEvents();
  let e = -1; for (let i = 0; i < 30; i++) if (!w.grid[(i / 6) | 0][i % 6]) { e = i; break; }
  const c = e % 6, r = (e / 6) | 0, g = w.codes();
  const nm = ['seed', 'sprout', 'sapling', 'pebble'].find(n => W.groupAt(g, c, r, CODE[n]).length < 3);
  w.current = w._piece(CODE[nm]); w.place(c, r);
  const ev = runUntil(w, (x, ww) => ww.phase === 'aim').ev;
  if (w.emptyCount() <= C.NEAR_FULL) assert.strictEqual(of(ev, 'nearFull')[0].empty, w.emptyCount());
  w.debugFill(3); w.current = w._piece(5);
  let e2 = -1; for (let i = 0; i < 30; i++) if (!w.grid[(i / 6) | 0][i % 6]) { e2 = i; break; }
  const g2 = w.codes(); const nm2 = ['seed', 'sprout', 'sapling', 'pebble'].find(n => W.groupAt(g2, e2 % 6, (e2 / 6) | 0, CODE[n]).length < 3);
  const ev2 = plant(w, e2 % 6, (e2 / 6) | 0, nm2);
  assert.ok(of(ev2, 'nearFull').length === 1 || w.phase !== 'aim');
});

test('stray pebbles: never on Easy or in zone 1; on Normal zone 3 they fall, never completing a group', () => {
  {
    const w = mk('easy', 3, 2), b = new DDO.Bot(w, { skill: 0.3, seed: 1 }); let n = 0;
    for (let t = 0; t < 300 && w.phase !== 'over'; t += 1 / 30) { b.step(1 / 30); w.update(1 / 30); n += of(w.drainEvents(), 'stray').length; }
    assert.strictEqual(n, 0, 'no strays on Easy');
  }
  const w = mk('normal', 3, 2), b = new DDO.Bot(w, { skill: 0.8, seed: 2 }); let n = 0;
  for (let t = 0; t < 120 && w.phase !== 'over'; t += 1 / 30) {
    b.step(1 / 30); w.update(1 / 30);
    for (const e of w.drainEvents()) if (e.type === 'stray') {
      n++; assert.strictEqual(code(w, e.c, e.r), 5);
      assert.ok(W.groupAt(w.codes(), e.c, e.r, 5).length < 3);
    }
  }
  assert.ok(n > 0, 'some strays in the root cellar');
  const z1 = botRun('hard', 5, 1, 60);
  if (z1.w.level === 0) assert.strictEqual(of(z1.ev, 'stray').length, 0);
});

test('debug helpers: debugSet / debugClear / debugFill (no groups) / debugGift', () => {
  const w = blank('normal'); set(w, 0, 0, 'tree'); assert.strictEqual(code(w, 0, 0), 3);
  w.debugClear(); assert.strictEqual(w.emptyCount(), 30);
  w.debugFill(4); assert.strictEqual(w.emptyCount(), 4); assert.ok(noGroups(w));
  w.debugGift(); assert.strictEqual(w.next.kind, 'rainbow'); assert.strictEqual(of(w.drainEvents(), 'gift').length, 1);
});

test('input: setHover / setCursor glide Drizzle and emit aim once per column', () => {
  const w = blank(); w.setCursor(4, 2); w.setCursor(4, 3); w.setHover(4.7);
  const ev = of(w.drainEvents(), 'aim'); same(ev.map(e => e.c), [4]);
  assert.strictEqual(w.drizzle.target, 4.5); same(w.cursor, { c: 4, r: 3 });
  steps(w, 120); near(w.drizzle.x, 4.5, 0.01);
});

test('events: only contract names (+ stray), each with its fields', () => {
  const r = botRun('normal', 11, 0.7, 400);
  const seen = new Set(r.ev.map(e => e.type));
  for (const t of seen) assert.ok(EVENTS.includes(t), 'unknown event ' + t);
  for (const t of ['aim', 'place', 'dropStart', 'land', 'hop', 'merge', 'harvest', 'combo', 'multUp', 'gift', 'dry', 'levelClear', 'levelUp']) {
    assert.ok(seen.has(t), 'never saw ' + t);
  }
  const fields = { place: ['c', 'r'], dropStart: ['c', 'r', 'piece'], land: ['c', 'r', 'piece', 'bounce'], hop: ['fc', 'fr', 'tc', 'tr'],
    harvest: ['c', 'r', 'apples', 'points'], combo: ['combo', 'mult'], multUp: ['mult'], dry: ['dry'], levelClear: ['zone'], levelUp: ['zone', 'level'] };
  for (const e of r.ev) if (fields[e.type]) for (const f of fields[e.type]) assert.ok(f in e, e.type + '.' + f);
});

test('getState() is plain JSON with every contract field', () => {
  const r = botRun('normal', 4, 0.8, 30);
  const w = r.w; w.place(0, 0);
  const s = w.getState(), j = JSON.parse(JSON.stringify(s));
  same(j, s);
  for (const f of ['phase', 'time', 'alpha', 'grid', 'current', 'next', 'score', 'level', 'zone', 'loop', 'startLevel', 'apples', 'goal',
    'totalApples', 'combo', 'mult', 'dry', 'rescues', 'drizzle', 'cursor', 'drop', 'hops', 'mole', 'clearT', 'stats']) assert.ok(f in s, f);
  for (const f of ['x', 'px', 'vx', 'target', 'face', 'faceT']) assert.ok(f in s.drizzle, 'drizzle.' + f);
  for (const f of ['drops', 'merges', 'harvests', 'apples', 'crystals', 'rainbows', 'rescues', 'maxCombo', 'maxMult', 'maxChain']) assert.ok(f in s.stats, 'stats.' + f);
  assert.strictEqual(s.grid.length, 5); assert.strictEqual(s.grid[0].length, 6);
});

// ---------- bot ----------
test('bot: 10 minutes of Easy play (skill 1) survive, fast, no errors', () => {
  const t0 = Date.now();
  const r = botRun('easy', 21, 1, 600);
  const ms = Date.now() - t0;
  assert.strictEqual(r.b.error, null); assert.notStrictEqual(r.w.phase, 'over');
  assert.ok(r.w.level >= 4, 'level ' + r.w.level);
  assert.ok(ms < 4000, 'took ' + ms + ' ms');
  console.log('      (10 min simulated in ' + ms + ' ms, level ' + r.w.level + ', score ' + r.w.score + ', drops ' + r.w.stats.drops + ')');
});

test('bot never throws: full board, game over, odd worlds', () => {
  const w = blank('hard'); w.debugFill(0); const b = new DDO.Bot(w, { skill: 1 });
  for (let i = 0; i < 60; i++) { b.step(1 / 30); w.update(1 / 30); }
  assert.strictEqual(b.error, null);
  const b2 = new DDO.Bot(null, {}); b2.step(0.1);
  const w3 = blank('normal'); w3.debugFill(1); const b3 = new DDO.Bot(w3, { skill: 0 });
  for (let i = 0; i < 200; i++) { b3.step(1 / 30); w3.update(1 / 30); }
  assert.strictEqual(b3.error, null);
});

test('bot thinks 0.25–0.6 s-ish before planting and glides the cursor there', () => {
  const w = mk('normal', 8), b = new DDO.Bot(w, { skill: 0.8, seed: 1 });
  let t = 0, placed = null; const cursors = new Set();
  while (t < 3 && !placed) {
    b.step(H); w.update(H); t += H;
    if (w.cursor) cursors.add(w.cursor.c + ',' + w.cursor.r);
    const p = w.drainEvents().find(e => e.type === 'place'); if (p) placed = t;
  }
  assert.ok(placed >= 0.2 && placed <= 0.9, 'placed at ' + placed);
  assert.ok(cursors.size >= 1);
});

test('skill matters: a good bot beats a random one on Normal', () => {
  let good = 0, bad = 0;
  for (let s = 1; s <= 6; s++) { good += botRun('normal', s, 1, 300).w.totalApples; bad += botRun('normal', s, 0, 300).w.totalApples; }
  assert.ok(good > bad * 1.3, 'good ' + good + ' bad ' + bad);
});

test('tuning: a 5-year-old (kid model) on Easy merges within 3 taps and clears zone 1', () => {
  let fm = 0, clear = 0; const n = 40;
  for (let s = 1; s <= n; s++) {
    const w = mk('easy', s), b = new DDO.Bot(w, { kid: true, seed: s * 3 });
    let first = -1;
    for (let t = 0; t < 400 && w.level === 0 && w.phase !== 'over'; t += 1 / 30) {
      b.step(1 / 30); w.update(1 / 30);
      for (const e of w.drainEvents()) if (e.type === 'merge' && first < 0) first = w.stats.drops;
    }
    if (first > 0 && first <= 3) fm++;
    if (w.level >= 1 || w.phase === 'clear') clear++;
  }
  assert.ok(fm / n >= 0.8, 'first merge ≤ 3 taps in ' + fm + '/' + n);
  assert.ok(clear / n >= 0.85, 'zone 1 cleared in ' + clear + '/' + n);
});

test('tuning: Hard is harder than Normal for the same bot', () => {
  let n = 0, h = 0;
  for (let s = 1; s <= 8; s++) { n += botRun('normal', s, 0.8, 900).w.level; h += botRun('hard', s, 0.8, 900).w.level; }
  assert.ok(h < n, 'normal ' + n + ' hard ' + h);
});

// ---------- weather ----------
test('weather: bounded ≤ 70 across zones, crossfades and bursts; finite values; known sprites', () => {
  const wx = new DDO.Weather({ width: 960, height: 540, seed: 3 });
  const kinds = ['petal', 'leaf', 'sparkle', 'crumb', 'puff', 'star', 'drop', 'spore', 'glow', 'nonsense'];
  for (let z = 0; z < 8; z++) {
    wx.setLevel(z % 4, { instant: z === 0 });
    for (let i = 0; i < 400; i++) {
      wx.update(1 / 60);
      if (i % 7 === 0) wx.burst(kinds[i % kinds.length], 480, 300, 20);
      assert.ok(wx.particles.length <= 70, 'cap ' + wx.particles.length);
    }
    for (const p of wx.particles) {
      assert.ok(DDO.Weather.SPRITES.includes(p.sprite), p.sprite);
      for (const f of ['x', 'y', 'size', 'rot', 'alpha']) assert.ok(Number.isFinite(p[f]), f);
      assert.ok(p.alpha >= 0 && p.alpha <= 1); assert.ok(p.layer === 'back' || p.layer === 'front');
    }
  }
  wx.resize(720, 1280); wx.update(0.1); wx.setGround(1200); wx.update(0.1);
});

test('weather: each zone has its own ambient kinds', () => {
  const want = [['petal', 'butterfly'], ['crumb', 'mote'], ['mote', 'drop'], ['spore', 'star']];
  for (let z = 0; z < 4; z++) {
    const wx = new DDO.Weather({ width: 960, height: 540, seed: 1 }); wx.setLevel(z, { instant: true });
    const ks = new Set(wx.particles.map(p => p.kind));
    for (const k of want[z]) assert.ok(ks.has(k), 'zone ' + z + ' lacks ' + k);
  }
});

test('weather motion: petals sway as a pendulum while sinking; crumbs fall and bounce once; spores rise and pulse', () => {
  const wx = new DDO.Weather({ width: 960, height: 540, seed: 2 }); wx.setLevel(0, { instant: true });
  const p = wx.particles.find(q => q.kind === 'petal'); p.y = 10;
  let minDx = 1e9, maxDx = -1e9; const y0 = p.y;
  for (let i = 0; i < 120; i++) { wx.update(1 / 60); minDx = Math.min(minDx, p.x - p.x0); maxDx = Math.max(maxDx, p.x - p.x0); }
  assert.ok(p.y > y0 + 20, 'sinks'); assert.ok(minDx < -2 && maxDx > 2, 'swings both ways');
  const wc = new DDO.Weather({ width: 960, height: 540, seed: 2 }); wc.setLevel(1, { instant: true });
  wc.particles.length = 0; wc.burst('crumb', 100, 400, 1);
  const c = wc.particles[0]; let ups = 0, prevVy = c.vy, landedY = null;
  for (let i = 0; i < 240 && wc.particles.includes(c); i++) {
    wc.update(1 / 60);
    if (prevVy > 0 && c.vy < 0) ups++;
    prevVy = c.vy; if (c.rest > 0) landedY = c.y;
  }
  assert.strictEqual(ups, 1, 'one bounce'); near(landedY, wc._ground(), 1e-6);
  const ws = new DDO.Weather({ width: 960, height: 540, seed: 2 }); ws.setLevel(3, { instant: true });
  const s = ws.particles.find(q => q.kind === 'spore'); s.y = 400; const al = [];
  for (let i = 0; i < 120; i++) { ws.update(1 / 60); al.push(s.alpha); }
  assert.ok(s.y < 400, 'rises'); assert.ok(Math.max(...al) - Math.min(...al) > 0.1, 'pulses');
});

test('weather is deterministic for a seed', () => {
  const run = () => { const wx = new DDO.Weather({ width: 960, height: 540, seed: 9 }); for (let i = 0; i < 300; i++) { wx.update(1 / 60); if (i === 100) wx.setLevel(2); } return JSON.stringify(wx.particles.map(p => [p.x, p.y, p.alpha])); };
  assert.strictEqual(run(), run());
});

// ---------- run ----------
let pass = 0, fail = 0;
const t0 = Date.now();
for (const t of tests) {
  try { t.fn(); pass++; console.log('  ok   ' + t.name); }
  catch (e) { fail++; console.log('  FAIL ' + t.name + '\n       ' + (e && e.stack || e).toString().split('\n').slice(0, 4).join('\n       ')); }
}
console.log('\n' + pass + ' passed, ' + fail + ' failed (' + (Date.now() - t0) + ' ms)');

if (process.argv.includes('--stats')) stats();
process.exit(fail ? 1 : 0);

/** tuning report: kid model and bots at several skills, per difficulty */
function stats() {
  const runs = 60, cap = 600;
  const conf = [['kid', 'easy', { kid: true }], ['kid', 'normal', { kid: true }], ['bot 0.5', 'easy', { skill: 0.5 }], ['bot 0.5', 'normal', { skill: 0.5 }],
    ['bot 0.8', 'normal', { skill: 0.8 }], ['bot 1.0', 'normal', { skill: 1 }], ['bot 0.8', 'hard', { skill: 0.8 }], ['bot 1.0', 'hard', { skill: 1 }]];
  console.log('\nTuning (' + runs + ' games each, up to ' + cap + ' plantings; zone = level reached; pl/zone = mean plantings per cleared zone)');
  console.log('player   diff    merge≤3  zone1   median zone  mean zone  alive@' + cap + '  pl/zone z1 z2 z3 z4');
  for (const [name, diff, o] of conf) {
    const rs = [];
    for (let s = 1; s <= runs; s++) {
      const w = mk(diff, s), b = new DDO.Bot(w, Object.assign({ seed: s * 7 + 1 }, o));
      let first = -1, last = 0; const zp = [];
      while (w.phase !== 'over' && w.stats.drops < cap) {
        b.step(1 / 30); w.update(1 / 30);
        for (const e of w.drainEvents()) {
          if (e.type === 'merge' && first < 0) first = w.stats.drops;
          if (e.type === 'levelClear') { zp.push(w.stats.drops - last); last = w.stats.drops; }
        }
      }
      rs.push({ first, zp, level: w.level, over: w.phase === 'over' });
    }
    const pct = f => (100 * rs.filter(f).length / runs).toFixed(0) + '%';
    const lv = rs.map(r => r.level + 1).sort((a, b) => a - b);
    const zp = [0, 1, 2, 3].map(z => { const a = rs.filter(r => r.zp.length > z).map(r => r.zp[z]); return a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : '-'; });
    console.log(name.padEnd(9) + diff.padEnd(8) + pct(r => r.first > 0 && r.first <= 3).padEnd(9) + pct(r => r.level >= 1).padEnd(8) +
      String(lv[runs >> 1]).padEnd(13) + (lv.reduce((a, b) => a + b, 0) / runs).toFixed(1).padEnd(11) + pct(r => !r.over).padEnd(11) + zp.join(' '));
  }
}
