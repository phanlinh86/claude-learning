#!/usr/bin/env node
// Bao's Comet Nursery — headless unit tests for rng / world / weather / bot (node, no deps).
// Run from anywhere:   node tests/unit/run.js        (prints PASS/FAIL per test, exits 1 on any failure)
'use strict';
const assert = require('assert');
const { load } = require('./load');

const PSM = load();
const W = PSM.World, C = W.CONFIG, H = C.STEP;
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
const deq = (a, b, m) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), m);   // vm-realm arrays
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, (m || '') + ' got ' + a + ' want ' + b + ' ±' + tol);

// ---------- helpers ----------
function mk(diff, seed, extra) { return new W(Object.assign({ seed: seed || 1, difficulty: diff || 'normal' }, extra || {})); }
/** a fresh world with no events (optionally at gravity g, set at once) */
function calm(diff, seed, g) { const w = mk(diff, seed); if (g) w.setGravity(g, true); w.drainEvents(); return w; }
function steps(w, n) { const ev = []; for (let i = 0; i < n; i++) { w.update(H); ev.push(...w.drainEvents()); } return ev; }
function secs(w, s) { return steps(w, Math.round(s / H)); }
const of = (ev, t) => ev.filter(e => e.type === t);
function maxOverlap(w) {
  let ov = 0;
  for (const a of w.eggs) for (const b of w.eggs) if (a.id < b.id) ov = Math.max(ov, a.r + b.r - Math.hypot(a.x - b.x, a.y - b.y));
  return ov;
}
function inside(w) { return w.eggs.every(e => e.x >= e.r - 1e-6 && e.x <= C.NEST_W - e.r + 1e-6 && e.y >= e.r - 1e-6 && isFinite(e.x + e.y + e.vx + e.vy + e.w)); }
function playBot(w, skill, seconds, seed, onStep) {
  const bot = new PSM.Bot(w, { skill, seed: seed || 5 });
  const ev = [], dt = 1 / 60;
  for (let t = 0; t < seconds && w.phase === 'play'; t += dt) {
    bot.step(dt); w.update(dt); ev.push(...w.drainEvents());
    if (onStep) onStep(w);
  }
  return ev;
}
/** stack random eggs (dropped from the top, merges allowed) until the settled pile reaches `top` u with ≥ minN eggs */
function fillNest(w, top, seed, minN) {
  const r = new PSM.RNG(seed || 5), goal = w.levelGoal;
  w.levelGoal = 1e9;                       // no level-up (= no gravity shift) while filling
  const settled = () => w.eggs.filter(e => !e.falling && e.age > 0.5 && Math.hypot(e.vx, e.vy) < 0.5);
  const pileTop = () => Math.max(0, ...settled().map(e => e.y + e.r));
  for (let i = 0; i < 300 && (pileTop() < top || w.eggs.length < (minN || 12)); i++) {
    if (pileTop() > C.DANGER_Y - 1.2) break;
    w.spawnEgg(r.int(1, 5), r.range(0.5, 8.5), 10.5, { falling: true }); steps(w, 60);
  }
  steps(w, 240); w.drainEvents(); w.levelGoal = goal;
}

// ---------- RNG ----------
test('rng: same seed → same sequence; fork independent', () => {
  const a = new PSM.RNG(42), b = new PSM.RNG(42);
  for (let i = 0; i < 100; i++) assert.strictEqual(a.next(), b.next());
  const c = new PSM.RNG(42).fork('x'), d = new PSM.RNG(42).fork('y');
  assert.notStrictEqual(c.next(), d.next());
});

// ---------- contract ----------
test('statics + state fields per DESIGN §5', () => {
  assert.strictEqual(W.KINDS.length, 8);
  deq(W.KINDS.map(k => k.r), [0.50, 0.66, 0.84, 1.04, 1.26, 1.50, 1.78, 2.10]);
  deq(W.KINDS.map(k => k.points), [1, 3, 6, 10, 15, 21, 28, 36]);
  assert.strictEqual(W.LEVELS.length, 4);
  deq(W.LEVELS.map(l => l.g), [1, 0.6, 1.3, 0.45]);
  deq(W.LEVELS.map(l => l.key), ['sunny', 'meteor', 'breeze', 'comet']);
  deq(W.LEVELS.map(l => l.name), ['Sunny Moonbase', 'Meteor Drizzle', 'Solar Breeze', 'Comet Snow']);
  deq(W.KINDS.map(k => k.name), ['Stardust', 'Comet', 'Bubblegum Moon', 'Ringed', 'Nebula', 'Mars', 'Galaxy', 'Golden Sun']);
  deq(['easy', 'normal', 'hard'].map(d => W.DIFF[d].gEase), [0.25, 0, 0]);
  assert.ok(!('setWind' in W.prototype) && !('wind' in mk()), 'wind removed');
  for (const d of ['easy', 'normal', 'hard']) assert.ok(W.DIFF[d]);
  assert.strictEqual(C.STEP, 1 / 120); assert.strictEqual(C.NEST_W, 9); assert.strictEqual(C.DANGER_Y, 9.8); assert.strictEqual(C.HOLD_Y, 11.3);
  const w = mk(); w.spawnEgg(3, 4, 1); secs(w, 0.1);
  const s = w.getState();
  for (const k of ['phase', 'time', 'bao', 'held', 'next', 'canDrop', 'cooldown', 'eggs', 'grav', 'g', 'danger', 'rescues', 'maxRescues', 'score', 'level', 'zone',
    'loop', 'difficulty', 'combo', 'comboT', 'bestCombo', 'maxKind', 'merges', 'drops', 'stats', 'levelGoal', 'levelStart']) assert.ok(k in s, 'state.' + k);
  for (const k of ['x', 'px', 'vx', 'tx', 'mood', 'moodT', 'flap']) assert.ok(k in s.bao, 'bao.' + k);
  for (const k of ['id', 'kind', 'r', 'x', 'y', 'px', 'py', 'vx', 'vy', 'rot', 'prot', 'w', 'falling', 'age', 'born', 'over']) assert.ok(k in s.eggs[0], 'egg.' + k);
  for (const k of ['g', 'target', 'from', 't', 'dur']) assert.ok(k in s.grav, 'grav.' + k);
  assert.strictEqual(s.g, 1); assert.strictEqual(s.grav.g, 1);
  for (const k of ['drops', 'merges', 'maxKind', 'hatches', 'maxCombo', 'rescues', 'floatyDrops', 'heavyDrops', 'kinds']) assert.ok(k in s.stats, 'stats.' + k);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s)), JSON.parse(JSON.stringify(JSON.parse(JSON.stringify(s)))), 'JSON-able');
  assert.ok(w.getState().eggs !== w.eggs, 'a copy');
  assert.strictEqual(s.levelGoal, 150); assert.strictEqual(s.levelStart, 0);
});

test('drop → falls from (bao.x, HOLD_Y); cooldown → ready with the next kind', () => {
  const w = calm();
  w.moveTo(2); secs(w, 1.5);
  near(w.bao.x, 2, 0.01, 'Bao arrived');
  const held = w.held, next = w.next;
  assert.ok(w.canDrop && w.drop());
  const ev = w.drainEvents(), d = of(ev, 'drop')[0];
  assert.ok(d && d.kind === held); near(d.x, 2, 0.01);
  assert.strictEqual(w.held, 0); assert.strictEqual(w.canDrop, false); assert.strictEqual(w.drop(), false, 'no double drop');
  const e = w.eggs[0]; near(e.y, C.HOLD_Y, 1e-9); assert.ok(e.falling);
  const ev2 = secs(w, C.DROP_COOLDOWN + 0.05), rd = of(ev2, 'ready')[0];
  assert.ok(rd && rd.kind === next && w.held === next && w.canDrop);
  const ev3 = secs(w, 1.2); assert.strictEqual(of(ev2.concat(ev3), 'land').length, 1, 'one land event');
});

test('Bao: critically damped, ≤ BAO_VMAX, clamped for the held egg', () => {
  const w = calm(); let vmax = 0, over = 0;
  w.moveTo(100);
  for (let i = 0; i < 240; i++) { w.update(H); vmax = Math.max(vmax, Math.abs(w.bao.vx)); over = Math.max(over, w.bao.x - w.bao.tx); }
  assert.ok(vmax <= C.BAO_VMAX + 1e-9, 'vmax ' + vmax);
  assert.ok(over < 0.01, 'no overshoot ' + over);
  near(w.bao.x, C.NEST_W - W.KINDS[w.held - 1].r, 1e-3);
});

test('drop pool: deterministic, only kinds 1–2 at first, never above the difficulty range', () => {
  const kinds = d => { const w = mk(d, 9); const out = [w.held, w.next]; for (let i = 0; i < 40; i++) out.push(w._draw()); return out; };
  deq(kinds('normal'), kinds('normal'));
  assert.ok(kinds('hard').every(k => k <= 2), 'maxKind 1 → only 1–2');
  const w = mk('easy', 3); w.maxKind = 8; const ks = []; for (let i = 0; i < 400; i++) ks.push(w._draw());
  assert.ok(Math.max(...ks) === 3 && Math.min(...ks) === 1, 'easy 1–3');
  const h = mk('hard', 3); h.maxKind = 8; const hs = []; for (let i = 0; i < 400; i++) hs.push(h._draw());
  assert.strictEqual(Math.max(...hs), 5, 'hard up to 5');
  const n = mk('normal', 3); n.maxKind = 4; const ns = []; for (let i = 0; i < 400; i++) ns.push(n._draw());
  assert.strictEqual(Math.max(...ns), 3, 'never more than maxKind − 1');
});

// ---------- determinism ----------
test('determinism: same seed + bot → identical state after 3 min; another seed differs', () => {
  const run = seed => { const w = mk('normal', seed); w.rescues = 99; playBot(w, 0.8, 180, 3); return JSON.stringify(w.getState()); };
  const a = run(7), b = run(7), c = run(8);
  assert.strictEqual(a, b);
  assert.notStrictEqual(a, c);
});

// ---------- merges ----------
test('merge: two kind-1 eggs touching → one kind-2, 3 points, pop-in grows smoothly', () => {
  const w = calm();
  w.spawnEgg(1, 4, 0.5); w.spawnEgg(1, 5.005, 0.5);
  const ev = steps(w, 2), m = of(ev, 'merge');
  assert.strictEqual(m.length, 1); assert.strictEqual(m[0].kind, 2); assert.strictEqual(m[0].points, 3); assert.strictEqual(m[0].combo, 1);
  assert.strictEqual(w.eggs.length, 1); assert.strictEqual(w.eggs[0].kind, 2); assert.strictEqual(w.score, 3);
  assert.strictEqual(m[0].id, w.eggs[0].id);
  const e = w.eggs[0]; assert.ok(e.born < 0.02 && e.r < W.KINDS[1].r, 'starts small');
  let last = e.r;
  for (let i = 0; i < 60; i++) { w.update(H); assert.ok(e.r >= last - 1e-12, 'radius grows monotonically'); last = e.r; }
  near(e.r, W.KINDS[1].r, 1e-9);
  assert.ok(of(ev, 'newKind').some(n => n.kind === 2));
  assert.strictEqual(w.stats.merges, 1); assert.strictEqual(w.stats.kinds[2], 1);
  secs(w, 1); assert.ok(e.vy * e.vy + e.vx * e.vx < 0.01, 'settles');
});

test('merge pops gently inside a full nest (no explosion)', () => {
  const w = calm('normal', 4); fillNest(w, 8, 11); secs(w, 2);
  // a pair of equal eggs pressed into the pile from the top
  const before = new Set(w.eggs.map(e => e.id));
  const top = Math.max(...w.eggs.map(e => e.y + e.r));
  w.spawnEgg(4, 3, top + 1.1); w.spawnEgg(4, 5.1, top + 1.1);
  let vmax = 0, merged = false;
  for (let i = 0; i < 240; i++) {
    w.update(H); const ev = w.drainEvents(); if (of(ev, 'merge').length) merged = true;
    for (const e of w.eggs) if (before.has(e.id)) vmax = Math.max(vmax, Math.hypot(e.vx, e.vy));
  }
  assert.ok(merged, 'merged');
  assert.ok(w.eggs.length >= 10, 'pile ' + w.eggs.length);
  assert.ok(vmax < 6, 'pile eggs stay calm, max ' + vmax.toFixed(2) + ' u/s');
  assert.ok(inside(w));
});

test('chain combo: kind-1 pair under a kind-2 → kind 2 then kind 3 within COMBO_T, combo 2, bonus +1', () => {
  const w = calm();
  w.spawnEgg(1, 3.5, 0.5); w.spawnEgg(1, 4.5, 0.5); w.spawnEgg(2, 4, 0.5 + Math.sqrt(1.16 * 1.16 - 0.25) + 0.001);
  const ev = secs(w, 0.5), m = of(ev, 'merge');
  assert.strictEqual(m.length, 2, JSON.stringify(m));
  deq(m.map(e => e.kind), [2, 3]);
  deq(m.map(e => e.combo), [1, 2]);
  deq(m.map(e => e.points), [3, 7]);
  assert.ok(of(ev, 'combo').some(c => c.n === 2));
  assert.strictEqual(w.score, 10); assert.strictEqual(w.bestCombo, 2); assert.strictEqual(w.stats.maxCombo, 2);
  assert.strictEqual(w.eggs.length, 1);
  secs(w, 1); w.spawnEgg(1, 7, 0.5); w.spawnEgg(1, 8, 0.5);
  const m2 = of(secs(w, 0.2), 'merge'); assert.strictEqual(m2[0].combo, 1, 'combo resets after COMBO_T');
});

test('hatch: two Golden Sun eggs touching → both leave, +100, hatch event', () => {
  const w = calm();
  w.spawnEgg(8, 2.1, 2.1); w.spawnEgg(8, 6.305, 2.1);
  const ev = steps(w, 3), h = of(ev, 'hatch');
  assert.strictEqual(h.length, 1); assert.strictEqual(h[0].points, 100);
  near(h[0].x, 4.2, 0.05);
  assert.strictEqual(w.eggs.length, 0); assert.strictEqual(w.score, 100); assert.strictEqual(w.stats.hatches, 1);
  assert.strictEqual(of(ev, 'merge').length, 0);
});

// ---------- stability ----------
test('eggs never leave the nest; overlap < 0.03 u after settling (bot game, 3 min, 3 seeds)', () => {
  for (const seed of [1, 2, 3]) {
    const w = mk('easy', seed); w.rescues = 99; let ok = true;
    playBot(w, 0.5, 180, seed, ww => { if (!inside(ww)) ok = false; });
    assert.ok(ok, 'inside, seed ' + seed);
    w.canDrop = false; w.cooldown = 1e9; secs(w, 3);
    const ov = maxOverlap(w);
    assert.ok(ov < 0.03, 'overlap ' + ov.toFixed(4) + ' seed ' + seed);
  }
});

test('a full nest stays still: max speed < 0.05 u/s over 5 s after settling (4 piles, incl. 16× frame slices)', () => {
  for (const seed of [9, 13, 15, 20]) {
    const w = calm('hard', 3); fillNest(w, 8.5, seed);
    // settled = every egg slower than 0.1 u/s for 3 s (a perched egg may take a while to roll off its support)
    for (let t = 0, calmT = 0; t < 40 && calmT < 3; t += 0.1) { secs(w, 0.1); calmT = w.eggs.every(e => Math.hypot(e.vx, e.vy) < 0.1) ? calmT + 0.1 : 0; }
    let vmax = 0; const x0 = w.eggs.map(e => [e.x, e.y]);
    // 16× speed: the game calls update(1/60) 16 times per frame
    for (let f = 0; f < 5 * 60 / 16; f++) {
      for (let i = 0; i < 16; i++) w.update(1 / 60);
      for (const e of w.eggs) vmax = Math.max(vmax, Math.hypot(e.vx, e.vy));
    }
    const moved = Math.max(...w.eggs.map((e, i) => Math.hypot(e.x - x0[i][0], e.y - x0[i][1])));
    assert.ok(w.eggs.length >= 10 && Math.max(...w.eggs.map(e => e.y + e.r)) > 7.5, 'a real pile (' + w.eggs.length + ')');
    assert.ok(vmax < 0.05, 'seed ' + seed + ' max speed ' + vmax.toFixed(4));
    assert.ok(moved < 0.05, 'seed ' + seed + ' moved ' + moved.toFixed(4));
    assert.ok(maxOverlap(w) < 0.03);
  }
});

test('update(): big slices are capped and equal to many small ones', () => {
  const a = calm('normal', 2), b = calm('normal', 2);
  a.spawnEgg(5, 3, 6); b.spawnEgg(5, 3, 6);
  for (let i = 0; i < 60; i++) a.update(1 / 60);
  for (let i = 0; i < 120; i++) b.update(1 / 120);
  near(a.eggs[0].y, b.eggs[0].y, 1e-9); near(a.time, 1, 1e-9);
  const c = calm(); c.update(5); assert.ok(c.time <= C.MAX_DT + 1e-9, 'MAX_DT');
  assert.ok(a.alpha >= 0 && a.alpha < 1);
});

test('rolling: an egg rolling right spins clockwise (w < 0) and eggs come to rest', () => {
  const w = calm();
  const e = w.spawnEgg(3, 1, 0.84, { vx: 4 });
  secs(w, 0.4);
  assert.ok(e.vx > 0 && e.w < -0.5, 'w ' + e.w);
  near(e.w * e.r, -e.vx, 0.5, 'near rolling without slipping');
  secs(w, 6);
  assert.ok(Math.abs(e.vx) < 0.01 && Math.abs(e.w) < 0.05, 'stops: vx ' + e.vx + ' w ' + e.w);
  const b = calm(); const big = b.spawnEgg(6, 4.5, 1.5); const s = b.spawnEgg(1, 4.8, 4.5, { falling: true });
  secs(b, 0.6);
  assert.ok(s.x > 5 && s.w < 0, 'rolls off to the right, spinning clockwise');
  assert.ok(Math.abs(big.x - 4.5) < 0.2);
});

test('a dropped egg bounces only a little (restitution ≈ 0.15)', () => {
  const w = calm(); const e = w.spawnEgg(2, 4.5, 8, { falling: true });
  let landed = false, peak = 0;
  for (let i = 0; i < 240; i++) { w.update(H); const ev = w.drainEvents(); if (of(ev, 'land').length) landed = true; else if (landed) peak = Math.max(peak, e.y - e.r); }
  assert.ok(landed && peak > 0.005 && peak < 0.2, 'bounce height ' + peak.toFixed(3));
});

// ---------- gravity (the twist) ----------
test('gravity: levelUp eases g over GRAV_T (smoothstep), one gravity event, none when unchanged; Easy softened; hook', () => {
  const w = calm();
  assert.strictEqual(w.grav.g, 1);
  w.gotoLevel(1);
  const ev = w.drainEvents(), gv = of(ev, 'gravity');
  assert.strictEqual(gv.length, 1); deq([gv[0].from, gv[0].to, gv[0].level], [1, 0.6, 1]);
  assert.ok(ev.findIndex(e => e.type === 'levelUp') < ev.findIndex(e => e.type === 'gravity'), 'levelUp then gravity');
  let last = 1, maxJump = 0, t = 0, half = null;
  while (w.grav.g > 0.6 + 1e-12 && t < 3) {
    w.update(H); t += H;
    assert.ok(w.grav.g <= last + 1e-12, 'monotone');
    maxJump = Math.max(maxJump, last - w.grav.g); last = w.grav.g;
    if (half === null && w.grav.g <= 0.8 + 1e-12) half = t;
  }
  near(t, C.GRAV_T, 2 * H, 'reaches the target at GRAV_T');
  near(half, C.GRAV_T / 2, 2 * H, 'smoothstep midpoint');
  assert.ok(maxJump <= 1.5 * 0.4 * H / C.GRAV_T * 1.01, 'eased, max jump ' + maxJump);
  near(w.getState().g, 0.6, 1e-12); near(w.getState().grav.target, 0.6, 1e-12);
  assert.strictEqual(of(secs(w, 1), 'gravity').length, 0, 'one event per shift');
  // past Comet Snow the zone (and g) stays: levelUp but no gravity event
  w.gotoLevel(3); secs(w, 2); w.drainEvents(); w.gotoLevel(4);
  const e4 = w.drainEvents(); assert.strictEqual(of(e4, 'levelUp').length, 1); assert.strictEqual(of(e4, 'gravity').length, 0);
  // level up by score shifts too
  const s = calm(); s.score = s.levelGoal; const es = steps(s, 1);
  assert.strictEqual(of(es, 'gravity').length, 1); near(s.grav.target, 0.6, 1e-12);
  // per difficulty: Easy softens toward 1 g by 25 %; a world started at a level has that g at once (no event)
  const e = mk('easy', 1, { level: 3 }); near(e.grav.g, 1 + (0.45 - 1) * 0.75, 1e-12);
  assert.strictEqual(of(e.drainEvents(), 'gravity').length, 0);
  const ez = mk('easy', 1); ez.gotoLevel(2); near(ez.grav.target, 1.225, 1e-12);
  near(mk('hard', 1, { level: 2 }).grav.g, 1.3, 1e-12); near(mk('normal', 1, { level: 1 }).grav.g, 0.6, 1e-12);
  // setGravity hook
  const k = calm(); assert.strictEqual(k.setGravity(1), false, 'unchanged → no event');
  k.setGravity(1.3, true); near(k.grav.g, 1.3, 1e-12); assert.strictEqual(of(k.drainEvents(), 'gravity').length, 1);
});

test('gravity scales the fall (time ∝ 1/√gK, capped speed) and floaty eggs bounce a bit higher', () => {
  const res = {};
  for (const g of [1, 0.6, 1.3, 0.45]) {
    const w = calm('normal', 1, g), e = w.spawnEgg(2, 4.5, 8, { falling: true });
    let landT = null, peak = 0, vmin = 0;
    for (let i = 0; i < 720; i++) {
      w.update(H); vmin = Math.min(vmin, e.vy);
      const ev = w.drainEvents();
      if (landT === null) { if (of(ev, 'land').length) landT = w.time; } else peak = Math.max(peak, e.y - e.r);
    }
    res[g] = { landT, peak, vmin };
    assert.ok(-vmin <= W.gravParams(g).vmax + 1e-9, 'fall cap at ' + g + ': ' + vmin);
    assert.ok(Math.abs(e.vy) < 1e-9 && Math.abs(e.y - e.r) < 1e-6, 'rests on the floor at ' + g);
  }
  for (const g of [0.6, 1.3, 0.45]) near(res[g].landT / res[1].landT, 1 / Math.sqrt(g), 0.12, 'fall time ratio at ' + g);
  assert.ok(res[1].landT > 0.8 && res[1].landT < 1.0, '1 g fall ' + res[1].landT);
  assert.ok(res[0.45].landT > 1.2, '0.45 g is floaty: ' + res[0.45].landT);
  assert.ok(res[1].peak > 0.005 && res[1].peak < 0.2, '1 g plonk ' + res[1].peak.toFixed(3));
  assert.ok(res[0.45].peak > 2 * res[1].peak && res[0.45].peak < 0.8, '0.45 g bounces higher: ' + res[0.45].peak.toFixed(3));
  assert.ok(res[0.6].peak > res[1].peak, '0.6 g bounces higher');
});

test('a lighter shift (> 0.2 g) makes resting eggs hop and settle again; a heavier or small shift does not', () => {
  const w = calm(); const a = w.spawnEgg(4, 2, 1.04); w.spawnEgg(3, 6, 0.84); w.spawnEgg(2, 6, 2.4); secs(w, 1.5);
  const y0 = a.y;
  w.setGravity(0.45); let peak = 0;
  for (let i = 0; i < 120; i++) { w.update(H); peak = Math.max(peak, a.y - y0); }
  assert.ok(peak > 0.02 && peak < 0.3, 'hop height ' + peak.toFixed(3));
  secs(w, 2); near(a.y, y0, 1e-3, 'back down');
  assert.ok(w.eggs.every(e => Math.hypot(e.vx, e.vy) < 1e-9), 'still again');
  for (const [g0, g1] of [[1, 1.3], [1, 0.85], [0.45, 1]]) {
    const h = calm('normal', 1, g0); const c = h.spawnEgg(4, 2, 1.04); secs(h, 1.5); const cy = c.y; let up = 0;
    h.setGravity(g1); for (let i = 0; i < 240; i++) { h.update(H); up = Math.max(up, c.y - cy); }
    assert.ok(up < 1e-6, `no hop ${g0} → ${g1}: ${up}`);
  }
});

test('no hop when the pile top is within HOP_CLEAR of the danger line (a near-full pod stays calm)', () => {
  const C = W.CONFIG, w = calm('normal', 1, 1.3);
  // a settled 9-egg pile (no twins touching) whose top is ≈ 9.0 u: 0.8 u under the line (< HOP_CLEAR 1)
  for (const [k, x, y] of [[8, 2.1, 2.1], [7, 7.2, 1.78], [6, 4.6, 5], [5, 1.3, 6], [4, 7.9, 5], [3, 4.6, 8.5], [2, 1, 9], [1, 8, 8], [7, 3.5, 10]]) w.spawnEgg(k, x, y);
  secs(w, 3); assert.strictEqual(w.eggs.length, 9, 'no merges in the setup');
  const top = Math.max(...w.eggs.map(e => e.y + e.r));
  assert.ok(top > C.DANGER_Y - C.HOP_CLEAR && top < C.DANGER_Y, 'setup top ' + top.toFixed(2));
  const y0 = w.eggs.map(e => e.y); w.setGravity(0.45); let up = 0;
  for (let i = 0; i < 180; i++) { w.update(H); w.eggs.forEach((e, k) => { up = Math.max(up, e.y - y0[k]); }); }
  assert.ok(up < 0.01, 'no hop near the line: ' + up.toFixed(4));
  assert.ok(w.eggs.every(e => e.over === 0) && w.danger === 0, 'danger timer untouched');
});

test('predictDrop lands within 0.25 u of the real drop at all 4 gravities and during an eased shift (real pile)', () => {
  for (const g of [1, 0.6, 1.3, 0.45, 'shift']) for (const seed of [1, 2]) {
    const w = mk('normal', seed); w.rescues = 99;
    playBot(w, 0.6, 60, seed);
    w.levelGoal = 1e9; w.canDrop = false; w.cooldown = 1e9;
    if (g !== 'shift') w.setGravity(g, true);
    secs(w, 3);
    w.cooldown = 0; w.canDrop = true; w.held = w.held || w.next;
    for (const x of [1.2, 3, 4.5, 6, 7.8]) {
      if (g === 'shift') { Object.assign(w.grav, { g: 0.45, target: 0.45, from: 0.45, t: C.GRAV_T }); w._gp = W.gravParams(0.45); }
      w.moveTo(x); secs(w, 1.2);
      if (g === 'shift') { w.setGravity(1.3); secs(w, 0.2); assert.ok(w.grav.t < w.grav.dur, 'mid-shift'); }   // heavier: no hop
      const p = w.predictDrop();
      assert.ok(p.path.length > 3 && p.path[0].y === C.HOLD_Y);
      const ids = new Set(w.eggs.map(e => e.id));
      assert.ok(w.drop(), 'dropped');
      let land = null;
      for (let i = 0; i < 600 && !land; i++) { w.update(H); land = of(w.drainEvents(), 'land')[0] || null; }
      assert.ok(land, `landed (g ${g} seed ${seed} x ${x})`);
      const err = Math.hypot(land.x - p.landX, land.y - p.landY);
      assert.ok(err < 0.25, `g ${g} seed ${seed} x ${x}: predicted (${p.landX.toFixed(2)}, ${p.landY.toFixed(2)}) real (${land.x.toFixed(2)}, ${land.y.toFixed(2)})`);
      w.eggs = w.eggs.filter(e => ids.has(e.id)); w._order.length = 0;
      w.cooldown = 1e9; w.canDrop = false; secs(w, 3);
      w.cooldown = 0; w.canDrop = true; w.held = w.held || w.next; w.phase = 'play';
    }
  }
});

test('predictDrop shares the step function: free fall matches integrateEgg / a live egg exactly, also mid-shift', () => {
  for (const g of [1, 0.45, 1.3]) {
    const w = calm('normal', 1, g), p = w.predictDrop(2, 0);
    const e = { x: 2, y: C.HOLD_Y, vx: 0, vy: 0, w: 0, rot: 0, r: W.KINDS[w.held - 1].r, falling: true }, gp = W.gravParams(g);
    for (let i = 0; i < 6; i++) W.integrateEgg(e, H, gp);
    near(p.path[1].x, e.x, 1e-12); near(p.path[1].y, e.y, 1e-12);
  }
  for (const to of [0.45, 1.3]) {
    const w = calm(); w.moveTo(2); secs(w, 1.2); w.setGravity(to); secs(w, 0.3);
    const p = w.predictDrop(); w.drop(); const e = w.eggs[w.eggs.length - 1];
    for (let i = 1; i < 8; i++) { steps(w, 6); near(e.x, p.path[i].x, 1e-9, 'x step ' + i); near(e.y, p.path[i].y, 1e-9, 'y step ' + i + ' → ' + to); }
  }
});

test('low-g piles (0.45 g, 0.6 g) settle about as fast as at 1 g (median ≤ 1.5 s after a drop) and then stay dead still (16×)', () => {
  for (const g of [0.45, 0.6]) {
    const settleTimes = [];
    for (let seed = 1; seed <= 8; seed++) {
      const w = calm('hard', 3, g); fillNest(w, 8, seed); w.levelGoal = 1e9;
      secs(w, 5);
      // one more egg dropped onto the pile: time from its landing (or the last merge it set off) until everything
      // is still (< 0.1 u/s) for good
      const top = Math.max(...w.eggs.map(e => e.y + e.r));
      w.spawnEgg(2, 1 + seed % 7, Math.min(C.HOLD_Y, top + 1), { falling: true });
      let landT = null, lastMove = 0;
      for (let i = 0; i < 10 / H; i++) {
        w.update(H);
        const ev = w.drainEvents();
        if (of(ev, 'land').length || of(ev, 'merge').length) landT = w.time;
        if (w.eggs.some(e => Math.hypot(e.vx, e.vy) >= 0.1)) lastMove = w.time;
      }
      w.drainEvents();
      assert.ok(landT !== null, 'landed');
      settleTimes.push(Math.max(0, lastMove - landT));
      if (seed > 3) continue;
      // dead still: once calm for 3 s, 5 s more at 16× (16 × update(1/60) per frame) must not move it
      for (let t = 0, calmT = 0; t < 40 && calmT < 3; t += 0.1) { secs(w, 0.1); calmT = w.eggs.every(e => Math.hypot(e.vx, e.vy) < 0.1) ? calmT + 0.1 : 0; }
      let vmax = 0; const x0 = w.eggs.map(e => [e.x, e.y]);
      for (let f = 0; f < 5 * 60 / 16; f++) { for (let i = 0; i < 16; i++) w.update(1 / 60); for (const e of w.eggs) vmax = Math.max(vmax, Math.hypot(e.vx, e.vy)); }
      const moved = Math.max(...w.eggs.map((e, i) => Math.hypot(e.x - x0[i][0], e.y - x0[i][1])));
      assert.ok(w.eggs.length >= 8, 'a real pile ' + w.eggs.length);
      assert.ok(vmax < 0.05 && moved < 0.05, `g ${g} seed ${seed}: dead still (max ${vmax.toFixed(4)} u/s, moved ${moved.toFixed(4)} u)`);
      assert.ok(maxOverlap(w) < 0.03);
    }
    settleTimes.sort((a, b) => a - b);
    const med = settleTimes[settleTimes.length >> 1], txt = settleTimes.map(t => t.toFixed(2)).join(' ');
    // the slow tail is an egg rolling across the bumpy top of the pile (slower at low g, like real life), not jitter
    assert.ok(med <= 1.5 && settleTimes[settleTimes.length - 1] < 5, `g ${g}: settle times ${txt}`);
    console.log(`      (g ${g}: settle s after a drop: ${txt})`);
  }
});

test('heavy gravity (1.3 g, 2 g): big eggs never tunnel through small ones, even with 16× frame slices', () => {
  for (const g of [1.3, 2]) {
    const w = calm('hard', 3, g); w.levelGoal = 1e9;
    let x = 0.5; for (let i = 0; i < 7; i++) { const k = i % 2 ? 2 : 1, r = W.KINDS[k - 1].r; w.spawnEgg(k, x + r - 0.5, r); x += 2 * r + 0.02; }
    secs(w, 0.5);
    const drops = [[8, 4.5], [7, 1.9], [6, 7.5], [5, 4.5]];       // dropped one after another from Bao's height
    let deep = 0;
    for (let f = 0; f < 6 * 60 / 16; f++) {
      if (f % 4 === 0 && drops.length) { const [k, x] = drops.shift(); w.spawnEgg(k, x, C.HOLD_Y, { falling: true }); }
      for (let i = 0; i < 16; i++) { w.update(1 / 60); deep = Math.max(deep, maxOverlap(w)); }
      assert.ok(inside(w), 'inside at ' + g);
    }
    assert.ok(deep < 0.25, `g ${g}: worst transient overlap ${deep.toFixed(3)} u`);
    assert.ok(maxOverlap(w) < 0.03, 'settled overlap');
    for (const s of w.eggs.filter(e => e.kind <= 3)) for (const b of w.eggs.filter(e => e.kind >= 6))
      if (Math.abs(s.x - b.x) < 0.3) assert.ok(s.y < b.y, 'a small egg under a big one stays under it');
  }
});

test('floaty drops get longer before the danger timer starts; flap rate and floaty/heavy drop stats follow g', () => {
  near(W.gravParams(0.45).overAge, C.OVER_AGE / Math.sqrt(0.45), 1e-12);
  const firstOver = g => {
    const w = calm('normal', 3, g); w.levelGoal = 1e9;
    w.spawnEgg(8, 4.5, 2.1); w.spawnEgg(7, 4.5, 6.0); const top = w.spawnEgg(6, 4.5, 9.3);
    for (let i = 0; i < 4 / H; i++) { w.update(H); if (top.over > 0) return top.age; }
    return null;
  };
  near(firstOver(1), C.OVER_AGE, 2 * H); near(firstOver(0.45), C.OVER_AGE / Math.sqrt(0.45), 2 * H); near(firstOver(1.3), C.OVER_AGE / Math.sqrt(1.3), 2 * H);
  for (const g of [0.45, 1, 1.3]) {
    const w = calm('normal', 1, g), f0 = w.bao.flap; w.update(H);
    near(w.bao.flap - f0, H * C.FLAP_HZ * (0.8 + 0.4 * g), 1e-12, 'flap rate at ' + g);
    w.drop();
    deq([w.stats.floatyDrops, w.stats.heavyDrops], g < 0.8 ? [1, 0] : g > 1.1 ? [0, 1] : [0, 0]);
  }
});

// ---------- danger, rescue, game over ----------
function overfill(diff) {
  const w = calm(diff, 2), r = new PSM.RNG(3), order = [];
  const kinds = [7, 6, 5, 7, 6, 5, 4];
  for (let t = 0, i = 0; t < 200 && w.phase === 'play'; t += 0.5) {
    const top = Math.max(0, ...w.eggs.map(e => e.y + e.r));
    if (top < C.DANGER_Y + 1) w.spawnEgg(kinds[i++ % kinds.length], r.range(1.5, 7.5), 11, { falling: true });
    for (const e of secs(w, 0.5)) if (['warnOn', 'rescue', 'gameOver'].includes(e.type)) order.push(e.type);
  }
  return { w, order };
}
test('danger → rescue → game over, per difficulty (Easy 2, Normal 1, Hard 0 rescues)', () => {
  const want = { easy: 2, normal: 1, hard: 0 };
  for (const d of ['easy', 'normal', 'hard']) {
    const { w, order } = overfill(d);
    assert.strictEqual(w.phase, 'over', d + ' ends');
    const ends = order.filter(t => t !== 'warnOn');
    deq(ends, Array(want[d]).fill('rescue').concat(['gameOver']), d + ': ' + order.join(','));
    // every rescue / game over is preceded by a warning
    for (let i = 0; i < order.length; i++) if (order[i] !== 'warnOn') assert.strictEqual(order[i - 1], 'warnOn', d + ' warned first');
    assert.strictEqual(w.rescues, 0); assert.strictEqual(w.stats.rescues, want[d]);
    assert.strictEqual(w.drop(), false, 'no drops after game over');
  }
});

test('rescue removes the 4 highest eggs; a short bounce over the line is forgiven', () => {
  const { w } = (() => { const w = calm('normal', 5); return { w }; })();
  w.spawnEgg(8, 2.1, 2.1); w.spawnEgg(7, 6.5, 1.78); w.spawnEgg(6, 2.1, 5.7); w.spawnEgg(5, 6.5, 4.9); w.spawnEgg(4, 2.1, 8.3); w.spawnEgg(3, 6.5, 7.5);
  w.spawnEgg(2, 2.1, 10.2); w.spawnEgg(1, 6.5, 9.8);
  const ev = secs(w, 5), rs = of(ev, 'rescue');
  assert.strictEqual(rs.length, 1); assert.strictEqual(rs[0].ids.length, 4);
  assert.ok(w.eggs.every(e => e.kind >= 6 || e.kind === 5), 'the low big eggs stay: ' + w.eggs.map(e => e.kind));
  const f = calm('hard', 1); const e = f.spawnEgg(2, 4, 9.6); secs(f, 1.2);
  e.y = 10.4; e.vy = 0; secs(f, 1.0); // pushed over the line briefly (it falls back)
  assert.strictEqual(f.phase, 'play');
});

test('drop refused while the pile reaches the claws; the danger timer still leads to rescue / game over; bot copes', () => {
  for (const d of ['normal', 'hard']) {
    const w = calm(d, 3);
    // a tower right under Bao up to the claws
    w.spawnEgg(8, 4.5, 2.1); w.spawnEgg(7, 4.5, 6.0); w.spawnEgg(6, 4.5, 9.3);
    secs(w, 1.5);
    w.held = 3; w.moveTo(4.5); secs(w, 0.8);
    const held = w.held, n = w.eggs.length;
    assert.ok(w.dropBlocked(4.5), 'blocked at the tower');
    assert.strictEqual(w.drop(), false);
    const ev = w.drainEvents(), b = of(ev, 'blocked');
    assert.strictEqual(b.length, 1); near(b[0].x, 4.5, 0.01);
    assert.strictEqual(w.held, held, 'egg stays held'); assert.ok(w.canDrop); assert.strictEqual(w.eggs.length, n);
    assert.ok(!w.dropBlocked(0.6) || !w.dropBlocked(8.4), 'the sides are free');
    const ev2 = secs(w, 4), want = d === 'hard' ? 'gameOver' : 'rescue';
    assert.ok(of(ev2, want).length === 1, d + ': ' + want + ' still happens');
  }
  // the bot never stalls on a blocked spot: it drops elsewhere
  const w = calm('hard', 4);
  w.spawnEgg(8, 4.5, 2.1); w.spawnEgg(7, 4.5, 6.0); w.spawnEgg(6, 4.5, 9.3); secs(w, 1.5);
  const bot = new PSM.Bot(w, { skill: 1, seed: 2 }); let drops = 0, blocked = 0;
  for (let i = 0; i < 120; i++) { bot.step(1 / 60); w.update(1 / 60); for (const e of w.drainEvents()) { if (e.type === 'drop') drops++; if (e.type === 'blocked') blocked++; } }
  assert.ok(drops >= 1, 'bot dropped beside the tower'); assert.strictEqual(blocked, 0, 'bot avoids blocked spots');
  // every spot blocked: the bot just waits (no loop, no drop)
  const f = calm('hard', 5); for (const x of [1.1, 3.3, 5.5, 7.7]) f.spawnEgg(1, x, C.HOLD_Y); 
  for (const e of f.eggs) e.falling = false;
  const fb = new PSM.Bot(f, { skill: 1, seed: 1 });
  const realDrop = f.drop.bind(f); let calls = 0; f.drop = () => { calls++; return realDrop(); };
  f.dropBlocked = () => true;
  for (let i = 0; i < 60; i++) fb.step(1 / 60);
  assert.ok(calls <= 2, 'bot does not hammer drop() when everything is blocked (' + calls + ')');
});

// ---------- levels ----------
test('level up by score keeps the eggs; goals per difficulty; gotoLevel hook', () => {
  const w = calm('normal', 3);
  w.spawnEgg(5, 2, 1.26); w.spawnEgg(6, 7, 1.5); secs(w, 0.5);
  w.score = w.levelGoal - 2;
  w.spawnEgg(1, 4, 0.5); w.spawnEgg(1, 5.005, 0.5);
  const ev = steps(w, 2), lu = of(ev, 'levelUp');
  assert.strictEqual(lu.length, 1); deq([lu[0].zone, lu[0].level, lu[0].loop], [1, 1, 0]);
  assert.strictEqual(w.eggs.length, 3, 'eggs kept');
  assert.strictEqual(w.levelStart, 150); assert.strictEqual(w.levelGoal, 400);
  w.gotoLevel(4); deq([w.zone, w.loop, w.levelStart, w.levelGoal], [3, 1, 1200, 1700]);
  assert.ok(w.score >= 1200); assert.strictEqual(w.eggs.length, 3);
  deq([0, 1, 2, 3].map(i => W.goalOf(i, W.DIFF.easy.goal)), [115, 300, 525, 900]);
  deq([0, 1, 2].map(i => W.goalOf(i, W.DIFF.hard.goal)), [180, 480, 840]);
});

// ---------- bot ----------
test('bot at skill 1 survives, scores and reaches Solar Breeze (Normal, 3 games)', () => {
  for (const seed of [1, 2, 3]) {
    const w = mk('normal', seed); playBot(w, 1, 900, seed);
    assert.ok(w.drops >= 60, 'drops ' + w.drops);
    assert.ok(w.score >= 400 && w.level >= 2, 'score ' + w.score + ' level ' + w.level + ' (should pass Meteor Drizzle)');
  }
});

test('bot drops on a twin when it can', () => {
  const w = calm(); w.spawnEgg(1, 1, 0.5); w.spawnEgg(2, 3, 0.66); w.spawnEgg(3, 5.5, 0.84); w.spawnEgg(4, 7.9, 1.04); secs(w, 0.5);
  w.held = 3; const bot = new PSM.Bot(w, { skill: 1, seed: 1 });
  let merge = null;
  for (let i = 0; i < 300 && !merge; i++) { bot.step(1 / 60); w.update(1 / 60); merge = of(w.drainEvents(), 'merge')[0] || null; }
  assert.ok(merge && merge.kind === 4, 'merged with the kind-3 egg');
});

test('10 minutes of play simulated in ≈ 2 s', () => {
  const w = mk('easy', 6); w.rescues = 1e6;
  const t0 = Date.now(); playBot(w, 0.8, 600, 4); const ms = Date.now() - t0;
  near(w.time, 600, 0.05);
  console.log('      (10 min sim: ' + ms + ' ms, ' + w.drops + ' drops, ' + w.eggs.length + ' eggs in the nest)');
  assert.ok(ms < 4000, ms + ' ms');
});

// ---------- weather ----------
test('weather: every zone bounded with valid sprites/layers and a sparse front layer; the right ambient per zone', () => {
  const OK = new Set(['sparkle', 'star', 'glow', 'puff', 'shellbit', 'heart', 'meteor', 'stardust', 'ribbon', 'streak', 'twinkle']);
  const AMB = [['sparkle', 'twinkle'], ['meteor', 'twinkle'], ['ribbon', 'streak', 'twinkle'], ['stardust']];
  for (const [vw, vh] of [[960, 540], [2732, 2048], [375, 667]]) {
    const wx = new PSM.Weather({ width: vw, height: vh, seed: 3 });
    for (let z = 0; z < 4; z++) {
      wx.setLevel(z, { instant: z === 0 });
      let maxN = 0, maxAmb = 0, maxFront = 0;
      for (let i = 0; i < 60 * 20; i++) {
        if (i % 3 === 0) wx.burst(['merge', 'hatch', 'land', 'rescue', 'level', 'gravity'][i % 6], vw / 2, vh / 2, 0, { color: '#ff88aa', from: 1, to: 0.6 });
        wx.update(1 / 60);
        maxN = Math.max(maxN, wx.particles.length); maxAmb = Math.max(maxAmb, wx.ambientCount());
        if (i > 120) maxFront = Math.max(maxFront, wx.particles.filter(p => p.amb && !p.fade && p.layer === 'front' && p.alpha > 0).length);
        if (i % 50 === 0) for (const p of wx.particles) {
          assert.ok(OK.has(p.name) && p.sprite === 'p_' + p.name, 'sprite ' + p.sprite);
          assert.ok(isFinite(p.x + p.y + p.size + p.rot + p.alpha) && p.alpha >= 0 && p.alpha <= 1, 'finite ' + p.name);
          assert.ok(['sky', 'back', 'front'].includes(p.layer));
        }
      }
      assert.ok(maxN <= 160, 'cap ' + maxN); assert.ok(maxAmb <= 120, 'ambient ' + maxAmb);
      assert.ok(wx.ambientCount() >= 10, 'ambient present in zone ' + z);
      assert.ok(maxFront <= 12, `front layer sparse in zone ${z}: ${maxFront}`);
      const names = new Set(wx.particles.filter(p => p.amb && !p.fade).map(p => p.name));
      deq([...names].sort(), AMB[z].slice().sort(), 'ambient kinds zone ' + z);
      for (const p of wx.particles.filter(q => q.amb && !q.fade && q.layer === 'front')) assert.ok(p.size <= 14 * wx.k, 'front particles small');
    }
  }
  const at = (z, n) => { const w = new PSM.Weather({ width: 960, height: 540, seed: 2 }); w.setLevel(z, { instant: true }); for (let i = 0; i < (n || 0); i++) w.update(1 / 60); return w; };
  // meteors fall diagonally down-right, behind the pod, and fade out
  const m = at(1, 30), mets = m.particles.filter(p => p.amb && p.name === 'meteor');
  assert.ok(mets.length >= 10 && mets.every(p => p.vx > 0 && p.vy > p.vx && (p.layer === 'sky' || p.layer === 'back')), 'meteor rain');
  near(mets[0].rot, Math.atan2(mets[0].vy, mets[0].vx) - Math.PI / 4, 1e-9, 'sprite turned along its heading');
  // breeze: streaks sweep left → right, ribbons wave
  const b = at(2, 120), st = b.particles.filter(p => p.amb && p.name === 'streak' && p.alpha > 0);
  assert.ok(st.length >= 1 && b.particles.filter(p => p.name === 'streak').every(p => p.vx > 0), 'streaks left → right');
  const rb = b.particles.find(p => p.name === 'ribbon'), ry = rb.y; b.update(0.5); assert.ok(rb.y !== ry, 'ribbons wave');
  // comet: stardust in three depth layers, pendulum sway
  const c = at(3); assert.strictEqual(new Set(c.particles.filter(p => p.amb).map(p => p.layer)).size, 3, 'stardust in 3 depth layers');
  const d = c.particles.find(p => p.layer === 'back'), dx = d.x; c.update(0.4); assert.ok(d.x !== dx, 'sways');
  // sunny: motes drift down-right
  const s = at(0), mo = s.particles.filter(p => p.amb && p.name === 'sparkle'), m0 = mo.map(p => [p.x0, p.y]);
  for (let i = 0; i < 30; i++) s.update(1 / 60);
  assert.ok(mo.every((p, i) => p.x0 > m0[i][0] || p.y < m0[i][1]), 'motes drift right/down');
  // gravity burst: dust rises for a lighter pull, sinks for a heavier one
  for (const [from, to, up] of [[1, 0.45, true], [0.6, 1.3, false]]) {
    const g = new PSM.Weather({ width: 960, height: 540, seed: 1 }); g.particles = [];
    g.burst('gravity', 480, 300, 12, { from, to });
    const dust = g.particles.filter(p => p.name === 'stardust' || p.name === 'puff');
    assert.ok(g.particles.filter(p => p.name === 'twinkle').length === 12 && dust.length >= 8);
    assert.ok(dust.every(p => up ? p.vy < 0 : p.vy > 0), 'dust direction ' + from + ' → ' + to);
  }
  // a zone change fades the old ambient
  const f = at(0); f.setLevel(3); assert.ok(f.particles.some(p => p.fade)); for (let i = 0; i < 120; i++) f.update(1 / 60);
  assert.ok(!f.particles.some(p => p.fade && p.amb), 'old ambient gone after 2 s');
});

// ---------- run ----------
let pass = 0, fail = 0; const t0 = Date.now();
for (const t of tests) {
  const s = Date.now();
  try { t.fn(); pass++; console.log('PASS  ' + t.name + '  (' + (Date.now() - s) + ' ms)'); }
  catch (e) { fail++; console.log('FAIL  ' + t.name + '\n      ' + (e && e.message || e)); }
}
console.log('\n' + pass + '/' + tests.length + ' passed in ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
process.exit(fail ? 1 : 0);
