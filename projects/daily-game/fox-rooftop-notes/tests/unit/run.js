#!/usr/bin/env node
// Juni's Rooftop Serenade — unit tests for rng.js, world.js, weather.js, bot.js (no DOM).
// Run: node tests/unit/run.js     (prints PASS/FAIL per test, exits 1 on any failure)
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const JS = path.join(__dirname, '..', '..', 'game', 'js');
function load() {
  const ctx = { console, Math, Date, JSON };
  ctx.window = ctx;                                   // window === global, like a browser
  vm.createContext(ctx);
  for (const f of ['rng.js', 'world.js', 'weather.js', 'bot.js']) {
    vm.runInContext(fs.readFileSync(path.join(JS, f), 'utf8'), ctx, { filename: f });
  }
  return ctx.FRN;
}
const FRN = load();
const C = FRN.CONFIG, A = FRN.ARENA;

/* ---------------- tiny harness ---------------- */
let pass = 0, fail = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { const info = fn(); pass++; console.log('PASS ' + name + (info ? '  — ' + info : '') + '  (' + (Date.now() - t0) + ' ms)'); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n     ') : e)); }
}
function ok(c, msg) { if (!c) throw new Error(msg || 'assertion failed'); }
function eq(a, b, msg) { if (a !== b) throw new Error((msg || 'expected equal') + ': got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b)); }
function near(a, b, tol, msg) { if (!(Math.abs(a - b) <= tol)) throw new Error((msg || 'expected near') + ': got ' + a + ', want ' + b + ' ±' + tol); }

/* ---------------- helpers ---------------- */
const DT = 1 / 60;
const hyp = (x, y) => Math.sqrt(x * x + y * y);
function world(o) { return new FRN.World(Object.assign({ seed: 42, difficulty: 'easy' }, o || {})); }
function run(w, secs, dt, onStep) { dt = dt || DT; const n = Math.round(secs / dt); for (let i = 0; i < n; i++) { w.update(dt); if (onStep && onStep(w) === false) return; } }
function runUntil(w, pred, maxT, dt) { dt = dt || DT; let t = 0; while (!pred(w)) { w.update(dt); t += dt; if (t > maxT) throw new Error('timeout waiting'); } return t; }
function toPlaying(w) { runUntil(w, x => x.phase === 'playing', 5); w.drainEvents(); }
/* Silence every spawner so a test controls the field. */
function quiet(w) { w._popTimer = 1e9; w.maker.next = 1e9; w._sootsLeft = 0; w._cocoaT = 1e9; }
/* A resting (hovering) note at ground point (x, y). */
function addNote(w, x, y, extra) {
  const n = Object.assign({ id: ++w._nid, kind: 1, x, y, z: 6, vx: 0, vy: 0, vz: 0, prevX: x, prevY: y, prevZ: 6, rot: 0, prevRot: 0, rotV: 0,
    bounces: 1, state: 'ground', age: 0, life: 99, src: 'pop', landX: x, landY: y, claim: null, _bx: x, _by: y, _gt: 9 }, extra || {});
  w.notes.push(n); return n;
}
/* Catch `n` notes right under Juni, one per step. */
function feed(w, n) { for (let i = 0; i < n; i++) { addNote(w, w.juni.x, w.juni.y); w.update(C.step); } }
function insideAny(w, x, y, r, tol) {
  for (const o of w.obstacles) if (hyp(x - o.cx, y - o.cy) < o.r + r - (tol || 0.01)) return o;
  return null;
}
function inArena(x, y, r) { return x >= A.x + r - 0.01 && x <= A.x + A.w - r + 0.01 && y >= A.y + r - 0.01 && y <= A.y + A.h - r + 0.01; }
function types(ev) { return ev.map(e => e.type); }
/* Bring Hoot in (combo 5) with Juni parked at (jx, jy); returns the hootIn event. */
function callHoot(w, jx, jy) {
  const T = w.juni; T.x = jx; T.y = jy; T.vx = T.vy = 0;
  feed(w, C.hootCombo);
  return w.drainEvents().find(e => e.type === 'hootIn');
}

/* ================================ RNG ================================ */
test('rng: deterministic, ranges, fork independent', () => {
  const a = FRN.RNG(7), b = new FRN.RNG(7);
  for (let i = 0; i < 100; i++) eq(a.next(), b.next());
  const r = FRN.RNG(3);
  for (let i = 0; i < 2000; i++) { const x = r.next(); ok(x >= 0 && x < 1); const n = r.int(2, 5); ok(n >= 2 && n <= 5 && n === Math.floor(n)); }
  ok(FRN.RNG(3).fork('a').next() !== FRN.RNG(3).fork('b').next(), 'forks differ');
});

/* ================================ layout ================================ */
test('levels: 3–5 props per season, spacing rules, every part of the roof reachable', () => {
  eq(FRN.LEVELS.length, 4);
  eq(FRN.ZONES.join(), 'spring,summer,autumn,winter');
  const V = FRN.MAKER_COLLIDER;
  for (let s = 0; s < 4; s++) {
    const L = FRN.LEVELS[s];
    eq(L.zone, FRN.ZONES[s]);
    ok(L.props.length >= 3 && L.props.length <= 5, 'prop count');
    const obs = FRN.buildObstacles(s);
    eq(obs[0].kind, 'maker');
    eq(obs.length, L.props.length + 1);
    for (const o of obs.slice(1)) {
      ok(['jar', 'cube', 'bun'].indexOf(o.kind) >= 0, 'prop kind ' + o.kind);
      ok(o.cx - o.r >= A.x + 44 && o.cx + o.r <= A.x + A.w - 44 && o.cy - o.r >= A.y + 44 && o.cy + o.r <= A.y + A.h - 44, s + ' ' + o.kind + ' margin to the arena edge');
      ok(hyp(o.cx - V.x, o.cy - V.y) - V.r >= 110, s + ' ' + o.kind + ' ≥ 110 px from the maker circle');
      ok(hyp(o.x - FRN.SPAWN.x, o.y - FRN.SPAWN.y) >= 110, 'away from SPAWN');
      if (o.kind === 'jar') ok(o.y >= 190, 'jar top under the HUD');
      for (const p of obs.slice(1)) if (p !== o) ok(hyp(o.x - p.x, o.y - p.y) >= 110, 'props ≥ 110 apart');
    }
    // flood fill on a 6 px grid of Juni centres from SPAWN: every free cell must be reached
    const R = C.juniR, step = 6, cols = Math.floor((A.w - 2 * R) / step) + 1, rows = Math.floor((A.h - 2 * R) / step) + 1;
    const free = (i, j) => { const x = A.x + R + i * step, y = A.y + R + j * step; return !obs.some(o => hyp(x - o.cx, y - o.cy) < o.r + R); };
    const seen = new Uint8Array(cols * rows);
    const si = Math.round((FRN.SPAWN.x - A.x - R) / step), sj = Math.round((FRN.SPAWN.y - A.y - R) / step);
    ok(free(si, sj), 'spawn free');
    const q = [[si, sj]]; seen[sj * cols + si] = 1; let reached = 0;
    while (q.length) {
      const [i, j] = q.pop(); reached++;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = i + di, b = j + dj;
        if (a < 0 || b < 0 || a >= cols || b >= rows || seen[b * cols + a] || !free(a, b)) continue;
        seen[b * cols + a] = 1; q.push([a, b]);
      }
    }
    let total = 0; for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) if (free(i, j)) total++;
    eq(reached, total, 'zone ' + s + ' reachable cells');
  }
});

/* ================================ determinism ================================ */
test('determinism: same seed → same event stream and state (Hoot included); different seed differs', () => {
  function play(seed) {
    const w = world({ seed, difficulty: 'easy' }), bot = new FRN.Bot(w, { skill: 0.7, seed: 5 });
    const ev = [];
    for (let i = 0; i < 60 * 90; i++) { bot.step(DT); w.update(DT); ev.push(...w.drainEvents()); }
    return { ev: JSON.stringify(ev), score: w.score, x: w.juni.x, z: w.juni.z, n: ev.length, st: JSON.stringify(w.getState()), hoots: w.stats.hoots };
  }
  const a = play(11), b = play(11), c = play(12);
  ok(a.ev === b.ev, 'event streams differ'); eq(a.score, b.score); eq(a.x, b.x); eq(a.z, b.z); ok(a.st === b.st, 'state differs');
  ok(a.n > 300, 'events happened'); ok(a.hoots > 0, 'Hoot came in the replay');
  ok(a.ev !== c.ev, 'different seed → different game');
  return a.n + ' events, ' + a.hoots + ' Hoot visits';
});

test('state: getState is plain JSON without internals; DESIGN §5 fields; prev* saved; alpha in [0,1)', () => {
  const w = world();
  toPlaying(w); run(w, 6);
  const s = w.getState();
  ok(JSON.stringify(s).indexOf('"_') < 0, 'no underscore keys');
  for (const k of ['t', 'level', 'zone', 'loop', 'phase', 'phaseT', 'score', 'hearts', 'maxHearts', 'got', 'goal', 'combo', 'comboT', 'comboWindow', 'invulnT', 'juni', 'soots', 'notes', 'cocoa', 'maker', 'stats', 'obstacles', 'hoot']) ok(k in s, 'has ' + k);
  for (const k of ['x', 'y', 'z', 'prevX', 'prevY', 'prevZ', 'vx', 'vy', 'face', 'bank', 'state', 'stateT', 'walk', 'r']) ok(k in s.juni, 'juni.' + k);
  for (const k of ['state', 'x', 'y', 'z', 'prevX', 'prevY', 'prevZ', 'vx', 'vy', 'face', 'flap', 'frame', 'frameT', 'left', 'dur', 'target', 'cooldown', 'catches']) ok(k in s.hoot, 'hoot.' + k);
  eq(s.hoot.state, 'off'); eq(s.hoot.target, null); eq(s.hootCombo, 5);
  eq(JSON.stringify(Object.keys(s.stats).sort()), JSON.stringify(['airCatches', 'bestCombo', 'cocoas', 'distance', 'hootNotes', 'hoots', 'levelsCleared', 'makerNotes', 'notes', 'perfectLevels', 'pinches']));
  for (const k of ['rumbleT', 'next', 'puffT']) ok(k in s.maker);
  ok(s.notes.length > 0, 'notes on the field');
  for (const n of s.notes) {
    for (const k of ['id', 'kind', 'x', 'y', 'z', 'vx', 'vy', 'vz', 'prevX', 'prevY', 'prevZ', 'state', 'age', 'life', 'src', 'rot', 'prevRot', 'rotV', 'bounces', 'landX', 'landY', 'claim']) ok(k in n, 'note.' + k);
    for (const k of ['spin', 'prevSpin', 'wob']) ok(!(k in n), 'no note.' + k);
    ok(n.state === 'fly' || n.state === 'ground', 'note state ' + n.state);
  }
  const k = w._spawnSoot(); w.update(C.step);
  const ts = w.getState().soots.find(x => x.id === k.id);
  for (const f of ['id', 'x', 'y', 'z', 'vx', 'vy', 'vz', 'prevX', 'prevY', 'prevZ', 'state', 'stateT', 'r', 'squash', 'roll', 'prevRoll']) ok(f in ts, 'soot.' + f);
  w.setAxis(1, 0); w.update(C.step * 2.5);
  ok(w.alpha >= 0 && w.alpha < 1, 'alpha');
  near(w.alpha, 0.5, 1e-6, 'leftover half step');
  ok(w.juni.prevX < w.juni.x, 'prevX is the position at the start of the last step');
});

test('no magnet left anywhere (code, CONFIG, state, events)', () => {
  for (const f of ['world.js', 'weather.js', 'bot.js']) {
    const src = fs.readFileSync(path.join(JS, f), 'utf8');
    ok(!/magnet/i.test(src), f + ' still mentions the magnet');
    ok(!/carpet/i.test(src), f + ' still mentions the carpet');
  }
  for (const k of Object.keys(C)) ok(!/magnet|pull|spin/i.test(k), 'no CONFIG.' + k);
  for (const d of ['easy', 'normal', 'hard']) for (const k of Object.keys(FRN.DIFFICULTY[d])) ok(!/magnet/i.test(k), 'no DIFFICULTY.' + d + '.' + k);
  const w = world(), bot = new FRN.Bot(w, { skill: 0.8, seed: 1 }), seen = new Set();
  for (let i = 0; i < 60 * 60; i++) { bot.step(DT); w.update(DT); for (const e of w.drainEvents()) seen.add(e.type); }
  ok(![...seen].some(t => /magnet/i.test(t)), 'no magnet events: ' + [...seen].join(','));
  ok(JSON.stringify(w.getState()).toLowerCase().indexOf('magnet') < 0, 'no magnet in the state');
});

test('intro: banner time, only Juni moves; go after introTime', () => {
  const w = world();
  const ev0 = w.drainEvents();
  eq(ev0[0].type, 'intro'); eq(ev0[0].level, 0); eq(ev0[0].zone, 0);
  w.setAxis(1, 0);
  run(w, 1.0);
  eq(w.phase, 'intro'); eq(w.notes.length, 0); eq(w.soots.length, 0);
  ok(w.juni.x > FRN.SPAWN.x + 100, 'Juni may trot during the intro');
  const t = runUntil(w, x => x.phase === 'playing', 1);
  near(1.0 + t, C.introTime, 0.03);
  ok(types(w.drainEvents()).indexOf('go') >= 0, 'go event');
});

/* ================================ Juni: a trotting fox ================================ */
test('juni: snappy — full speed in < 0.12 s, capped, stops in ≈ 0.1 s with a short slide; diagonals not faster', () => {
  const w = world(); quiet(w);
  w.juni.x = 300; w.juni.y = 470;
  const sp = w.diff.speed;
  w.setAxis(1, 0);
  w.update(C.step);
  ok(hyp(w.juni.vx, w.juni.vy) < 30, 'not instant: ' + w.juni.vx);
  let t = C.step, maxV = 0;
  while (w.juni.vx < 0.95 * sp) { w.update(C.step); t += C.step; }
  ok(t > 0.05 && t < 0.12, '95 % of max speed after ' + t.toFixed(3) + ' s');
  run(w, 0.4, C.step, x => { maxV = Math.max(maxV, hyp(x.juni.vx, x.juni.vy)); });
  ok(maxV <= sp + 1e-6, 'never above max speed');
  w.setAxis(0, 0);
  const x0 = w.juni.x; let tb = 0;
  w.update(C.step); ok(w.juni.vx > sp * 0.9, 'no instant stop');
  while (w.juni.vx > 0) { w.update(C.step); tb += C.step; }
  const slide = w.juni.x - x0;
  ok(tb > 0.06 && tb < 0.15, 'stops in ' + tb.toFixed(3) + ' s');
  ok(slide > 5 && slide < 20, 'slide ' + slide.toFixed(1) + ' px (little glide)');
  w.juni.x = 300; w.juni.y = 300; w.juni.vx = w.juni.vy = 0;
  w.setAxis(1, 1); run(w, 0.4);
  near(hyp(w.juni.vx, w.juni.vy), sp, 1, 'diagonal speed');
  w.setAxis(-1, 0); run(w, 0.3); eq(w.juni.face, -1);
  w.setAxis(0, 1); run(w, 0.3); eq(w.juni.face, -1, 'trotting straight down keeps the facing');
  return 'accel ' + t.toFixed(3) + ' s, stop ' + tb.toFixed(3) + ' s / ' + slide.toFixed(1) + ' px';
});

test('juni: trot bounce |sin| 0–3 px only while moving, 2 footfalls per stride (step events), finishes the stride when stopping; catch hop ≈ 6 px', () => {
  const w = world(); toPlaying(w); quiet(w); w.goal = 99;
  const T = w.juni;
  // idle: flat on the roof
  run(w, 0.5); eq(T.z, 0, 'idle z'); eq(T.state, 'idle');
  // trotting right at full speed
  T.x = 150; T.y = 470; w.setAxis(1, 0); run(w, 0.3); w.drainEvents();
  let zmin = 1e9, zmax = 0, zeros = 0, prevZ = T.z, w0 = T.walk, steps = 0, maxDz = 0;
  run(w, 1.5, C.step, x => {
    zmin = Math.min(zmin, x.juni.z); zmax = Math.max(zmax, x.juni.z);
    if (x.juni.z < 0.3 && prevZ >= 0.3) zeros++;
    maxDz = Math.max(maxDz, Math.abs(x.juni.z - prevZ)); prevZ = x.juni.z;
    for (const e of x.drainEvents()) if (e.type === 'step') steps++;
  });
  eq(T.state, 'walk');
  ok(zmax <= C.trotBob + 1e-9 && zmax > C.trotBob * 0.9, 'bounce top ' + zmax.toFixed(2));
  ok(zmin < 0.3, 'touches down between bounces: ' + zmin.toFixed(2));
  const strides = (T.walk - w0) / 1.5;
  near(strides, C.trotHz[1], 0.05, 'stride rate at full speed');
  near(steps / 1.5, 2 * C.trotHz[1], 0.8, 'two footfalls per stride (' + steps + ' steps)');
  ok(Math.abs(zeros - steps) <= 1, 'each footfall = z back at 0 (' + zeros + ' vs ' + steps + ')');
  ok(maxDz < 0.5, 'smooth bounce (max Δz/step ' + maxDz.toFixed(2) + ')');
  // stop: the stride finishes on a footfall, then z = 0
  w.setAxis(0, 0); run(w, 0.4);
  near(T.walk * 2, Math.round(T.walk * 2), 1e-9, 'stopped on a footfall'); eq(T.z, 0, 'flat when stopped');
  // a slower trot bounces lower and strides slower
  T.x = 150; w.setAxis(0.25, 0); run(w, 0.5);
  let zs = 0; const w1 = T.walk; run(w, 1, C.step, x => { zs = Math.max(zs, x.juni.z); });
  ok(zs < C.trotBob * 0.6, 'slow walk bounces lower: ' + zs.toFixed(2)); ok(T.walk - w1 < C.trotHz[1] - 0.3, 'and strides slower');
  w.setAxis(0, 0); run(w, 0.5);
  // catch hop: ≈ 6 px, back down within 0.25 s
  let hop = 0; addNote(w, T.x, T.y); w.update(C.step);
  const t = runUntil(w, x => (hop = Math.max(hop, x.juni.z), x.juni.z === 0 && hop > 0), 1, C.step);
  near(hop, C.hopZ, 0.3, 'catch hop height'); ok(t < 0.25, 'hop lasts ' + t.toFixed(2) + ' s');
  return 'bounce 0–' + zmax.toFixed(2) + ' px, ' + strides.toFixed(2) + ' strides/s, ' + (steps / 1.5).toFixed(1) + ' footfalls/s, catch hop ' + hop.toFixed(2) + ' px';
});

test('juni: arrive at the finger without overshoot; axis wins; footfall steps while moving', () => {
  for (const [x0, x1] of [[200, 600], [700, 160], [480, 520]]) {
    const w = world(); quiet(w);
    w.juni.x = x0; w.juni.y = 470;
    w.setTarget(x1, 470);
    const dir = Math.sign(x1 - x0);
    let over = 0, steps = 0;
    run(w, 3, DT, x => { over = Math.max(over, (x.juni.x - x1) * dir); });
    for (const e of w.drainEvents()) if (e.type === 'step') steps++;
    ok(Math.abs(w.juni.x - x1) <= C.arriveR + 1, 'arrived at ' + w.juni.x);
    ok(over <= 1, 'no overshoot (' + over.toFixed(2) + ' px)');
    near(hyp(w.juni.vx, w.juni.vy), 0, 1e-6, 'at rest');
    eq(w.juni.state, 'idle'); eq(w.juni.z, 0);
    if (x0 === 200) ok(steps >= 6 && steps <= 14, 'footfalls while trotting 400 px: ' + steps);
  }
  const w = world(); quiet(w);
  w.juni.x = 600; w.juni.y = 470;
  w.setTarget(100, 470); w.setAxis(0, -1); run(w, 0.4);
  ok(w.juni.y < 440 && Math.abs(w.juni.x - 600) < 8, 'axis wins');
  w.setAxis(0, 0); run(w, 3);
  ok(Math.abs(w.juni.x - 100) < C.arriveR + 1 && Math.abs(w.juni.y - 470) < C.arriveR + 1, 'target resumes when the axis is released');
});

test('juni: slides around obstacles and arena edges, never inside a collider', () => {
  for (let lv = 0; lv < 4; lv++) {
    const w = world({ level: lv, seed: lv + 1 }); quiet(w);
    const r = FRN.RNG(lv + 9);
    let worst = 0;
    for (let k = 0; k < 600; k++) {                       // 60 s of random keyboard mashing
      if (k % 6 === 0) w.setAxis(r.range(-1, 1), r.range(-1, 1));
      run(w, 0.1, DT, x => {
        const T = x.juni;
        for (const o of x.obstacles) worst = Math.max(worst, o.r + T.r - hyp(T.x - o.cx, T.y - o.cy));
        ok(inArena(T.x, T.y, T.r), 'inside arena');
        ok(T.z >= 0 && T.z <= C.hopZ + C.trotBob, 'z in range');
      });
      if (w.phase !== 'intro' && w.phase !== 'playing') break;
    }
    ok(worst <= 0.01, 'level ' + lv + ' penetration ' + worst);
  }
  const w = world(); quiet(w);
  w.juni.x = 480; w.juni.y = 470; w.setAxis(0, -1); run(w, 1.5);
  near(hyp(w.juni.x - 480, w.juni.y - 305), 78 + C.juniR, 0.05, 'rests on the maker');
  w.juni.x = 470; w.juni.y = 470; w.setAxis(0, -1); run(w, 3);
  ok(w.juni.y < 305, 'slid round the maker (y=' + w.juni.y.toFixed(0) + ')');
  w.juni.x = 200; w.juni.y = 160; w.setAxis(-1, -1); run(w, 2);
  near(w.juni.x, A.x + C.juniR, 1e-6); near(w.juni.y, A.y + C.juniR, 1e-6); eq(w.juni.vx, 0);
});

test('juni: holding a finger behind the maker trots around it', () => {
  const w = world(); quiet(w);
  w.setTarget(480, 140);
  const t = runUntil(w, x => hyp(x.juni.x - 480, x.juni.y - 140) < C.arriveR + 1, 5);
  ok(t < 2.6, 'reached in ' + t.toFixed(2) + ' s');
  return 'around the maker in ' + t.toFixed(2) + ' s';
});

/* ================================ notes ================================ */
test('maker notes: light arc from the horn (gravity up, drag down), pendulum sway, one soft bounce near the plan, hover-bob, settle', () => {
  let count = 0, fMin = 1e9, fMax = 0, apMin = 1e9, apMax = 0, tdMax = 0, accUp = 0, accDown = 0, rotMax = 0, swayMin = 1e9, hz = [], settleWorst = 0, nb = { 0: 0, 1: 0 }, win = 1e9, dzMax = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const w = world({ seed, level: seed % 4 }); toPlaying(w); quiet(w);
    w._pickups = function () {};                          // Juni must not catch them for this test
    w._blowN = 5; w._blow();
    const ev = w.drainEvents(); eq(ev[0].type, 'blow');
    const ns = w.notes.filter(n => n.src === 'maker');
    eq(ns.length, ev[0].n); ok(ns.length >= 3, 'blow made ' + ns.length);
    const track = ns.map(n => ({ n, lands: [], bounces: [], zmax: n.z, low: 0, rest: null, vzPrev: n.vz, rotAir: 0, cross: 0, rotPrev: n.rot, airT: 0, after: [] }));
    for (const tr of track) { near(tr.n.z, C.spoutZ, 1e-9, 'leaves the horn'); near(tr.n.x, FRN.MAKER.x, C.swayDrift + 1e-9); eq(tr.n.y, FRN.MAKER.y); eq(tr.n.claim, null); }
    for (let i = 0; i < 120 * 5; i++) {
      w.update(C.step);
      for (const e of w.drainEvents()) {
        const tr = track.find(t => t.n.id === e.id); if (!tr) continue;
        if (e.type === 'land') tr.lands.push({ x: e.x, y: e.y, t: tr.n.age });
        if (e.type === 'bounce') tr.bounces.push({ x: e.x, y: e.y });
      }
      for (const tr of track) {
        const n = tr.n;
        ok(n.x >= A.x && n.x <= A.x + A.w && n.y >= A.y && n.y <= A.y + A.h, 'ground point stays in ARENA');
        ok(Math.abs(n.rot) <= C.swayMax + 1e-9, 'sway bounded'); rotMax = Math.max(rotMax, Math.abs(n.rot));
        dzMax = Math.max(dzMax, Math.abs(n.z - n.prevZ));
        if (n.state === 'fly') {
          if (!tr.lands.length) {
            tr.zmax = Math.max(tr.zmax, n.z); tr.airT += C.step; tr.rotAir = Math.max(tr.rotAir, Math.abs(n.rot));
            if (Math.sign(n.rot) !== Math.sign(tr.rotPrev) && n.rot !== 0) tr.cross++;
            // gravity only on the way up; gravity + linear drag on the way down
            if (n.z > 3 && n.prevZ > 3 && Math.sign(n.vz) === Math.sign(tr.vzPrev)) {
              const a = (n.vz - tr.vzPrev) / C.step;
              if (n.vz > 0) accUp = Math.max(accUp, Math.abs(a + C.noteG)); else accDown = Math.max(accDown, Math.abs(a + C.noteG + C.noteDrag * n.vz));
            }
          }
          if (n.z < C.catchZ) tr.low += C.step;
        } else {
          if (!tr.rest) tr.rest = { age: n.age, life: n.life };
          tr.after.push([n.age - tr.rest.age, n.z, n.rot, n.x]);
        }
        tr.vzPrev = n.vz; tr.rotPrev = n.rot;
      }
    }
    for (const tr of track) {
      const n = tr.n; count++;
      eq(tr.lands.length, 1, 'exactly one land event (first touchdown)');
      ok(tr.bounces.length <= 1, 'one soft bounce at most'); nb[tr.bounces.length]++;
      eq(n.state, 'ground');
      const L = tr.lands[0], td = hyp(L.x - n.landX, L.y - n.landY);
      ok(td <= 14, 'first touchdown ' + td.toFixed(1) + ' px from the plan'); tdMax = Math.max(tdMax, td);
      ok(!insideAny(w, L.x, L.y, C.noteObsPad * 0.5 - C.swayDrift), 'touchdown off obstacles');
      const ap = tr.zmax - C.spoutZ; apMin = Math.min(apMin, ap); apMax = Math.max(apMax, ap);
      ok(ap > 25 && ap < 70, 'rises ' + ap.toFixed(1) + ' px above the horn');
      fMin = Math.min(fMin, L.t); fMax = Math.max(fMax, L.t);
      win = Math.min(win, tr.low);
      const d = hyp(n.landX - FRN.MAKER.x, n.landY - FRN.MAKER.y);
      ok(d >= C.landMin - 1e-6 && d <= C.landMax + 1e-6, 'landing distance ' + d);
      ok(n.landX >= A.x + C.noteEdge - 1e-6 && n.landX <= A.x + A.w - C.noteEdge + 1e-6 && n.landY >= C.noteTop - 1e-6 && n.landY <= A.y + A.h - C.noteEdge + 1e-6, 'inside ARENA');
      ok(!insideAny(w, n.landX, n.landY, C.noteObsPad), 'rest spot off obstacles');
      // the sway really swings in the air: amplitude kept, ≈ 1.3 Hz
      ok(tr.rotAir > 0.15, 'sways in the air: ' + tr.rotAir.toFixed(2)); swayMin = Math.min(swayMin, tr.rotAir);
      if (tr.airT > 1) hz.push(tr.cross / 2 / tr.airT);
      // on the roof: hover-bob 6 ± 3 px after the ease-in, rot settles (decaying wobble), x settles on landX
      const late = tr.after.filter(a => a[0] > C.hoverRise + 0.05);
      ok(late.length > 100, 'rested a while');
      for (const a of late) ok(a[1] >= C.hoverZ - C.hoverBob - 1e-6 && a[1] <= C.hoverZ + C.hoverBob + 1e-6, 'hover-bob z ' + a[1].toFixed(2));
      ok(Math.max(...late.map(a => a[1])) - Math.min(...late.map(a => a[1])) > 2, 'it bobs');
      const aft = tr.after.filter(a => a[0] > 1.6);
      const r16 = Math.max(...aft.map(a => Math.abs(a[2]))); settleWorst = Math.max(settleWorst, r16);
      ok(r16 < 0.05, 'wobble settled after 1.6 s: ' + r16.toFixed(3));
      ok(Math.abs(aft[aft.length - 1][3] - n.landX) < 0.5, 'comes to rest on landX');
      near(tr.rest.life - tr.rest.age, w.diff.noteLife, 0.02, 'fade clock starts at rest');
    }
  }
  hz.sort((a, b) => a - b);
  const hm = hz[hz.length >> 1];
  ok(hm > 1.0 && hm < 1.6, 'sway frequency ≈ 1.3 Hz: ' + hm.toFixed(2));
  ok(fMin > 1.2 && fMax < 2.0, 'flight to touchdown ' + fMin.toFixed(2) + '–' + fMax.toFixed(2) + ' s (light, floaty)');
  ok(accUp < 1 && accDown < 1, 'up: a = −g (err ' + accUp.toFixed(3) + '), down: a = −g − k·vz (err ' + accDown.toFixed(3) + ')');
  ok(nb[1] > count * 0.8, 'most notes bounce once: ' + JSON.stringify(nb));
  ok(dzMax < 5, 'no height jumps (max Δz/step ' + dzMax.toFixed(2) + ')');
  ok(win > 0.4, 'catchable (z < catchZ) for ≥ ' + win.toFixed(2) + ' s before resting');
  return count + ' notes, touchdown ' + fMin.toFixed(2) + '–' + fMax.toFixed(2) + ' s, apex +' + apMin.toFixed(0) + '…' + apMax.toFixed(0) + ' px, touchdown ≤ ' + tdMax.toFixed(1) + ' px from plan, sway ' + swayMin.toFixed(2) + '–' + rotMax.toFixed(2) + ' rad @ ' + hm.toFixed(2) + ' Hz, settled < ' + settleWorst.toFixed(3);
});

test('pop notes: rise ≈ 50 px out of the roof and float back on the spot, soft bounce, hover', () => {
  const peaks = [], times = [];
  for (let seed = 1; seed <= 12; seed++) {
    const w = world({ seed }); toPlaying(w); quiet(w); w._pickups = function () {};
    w._popTimer = 0; w.update(C.step); w._popTimer = 1e9;
    const n = w.notes[0]; eq(n.src, 'pop');
    const ev = w.drainEvents(); ok(ev.some(e => e.type === 'pop' && e.id === n.id), 'pop event');
    const x0 = n.landX, y0 = n.landY; let zmax = 0, landT = null, bounces = 0;
    run(w, 3, C.step, () => {
      ok(Math.abs(n.x - x0) <= C.swayDrift + 1e-9 && n.y === y0, 'rises on its spot (± sway drift)');
      if (n.state === 'fly' && landT === null) zmax = Math.max(zmax, n.z);
      for (const e of w.drainEvents()) { if (e.type === 'land' && e.id === n.id) landT = n.age; if (e.type === 'bounce' && e.id === n.id) bounces++; }
    });
    ok(zmax >= C.popH[0] - 1 && zmax <= C.popH[1] + 1, 'peak ' + zmax.toFixed(1));
    ok(landT > 0.9 && landT < 1.4, 'back down in ' + landT.toFixed(2) + ' s');
    ok(bounces <= 1, 'bounce ' + bounces);
    eq(n.state, 'ground'); ok(n.z >= C.hoverZ - C.hoverBob - 1e-6, 'hovering');
    peaks.push(zmax); times.push(landT);
  }
  return 'peaks ' + Math.min(...peaks).toFixed(1) + '–' + Math.max(...peaks).toFixed(1) + ' px, down in ' + Math.min(...times).toFixed(2) + '–' + Math.max(...times).toFixed(2) + ' s';
});

test('ballistic: closed form matches the ODE (no drag up, drag down); landing time is the root; vzFor inverts rise', () => {
  const B = FRN.ballistic, g = C.noteG, k = C.noteDrag;
  let z = C.spoutZ, vz = 190; const h = 1e-4;
  for (let t = 0; t < 1.3 - h / 2; t += h) { const v0 = vz, a = v0 > 0 ? -g : -g - k * v0; vz += a * h; z += (v0 + vz) / 2 * h; }
  near(z, B.z(C.spoutZ, 190, g, k, 1.3), 0.05, 'z(1.3 s)'); near(vz, B.vz(190, g, k, 1.3), 0.05, 'vz(1.3 s)');
  const T = B.time(C.spoutZ, 190, g, k);
  near(B.z(C.spoutZ, 190, g, k, T), 0, 1e-6, 'time is the root');
  const v = B.vzFor(50, g); near(B.rise(v, g), 50, 1e-9, 'vzFor inverts rise');
  ok(-B.vz(190, g, k, T) < Math.sqrt(2 * g * (C.spoutZ + B.rise(190, g))) * 0.95, 'drag slows the fall (it floats)');
  ok(g < 500, 'soft gravity (light note)');
});

test('catching: below catchZ (air flag at z ≥ airZ), not above; resting notes fade with {id,x,y}', () => {
  const w = world(); toPlaying(w); quiet(w); w.goal = 99;
  const T = w.juni;
  w._updateNotes = function () {};                      // freeze note physics for these checks
  const hi = addNote(w, T.x, T.y, { z: C.catchZ + 5, state: 'fly' });
  w.update(C.step);
  ok(w.notes.indexOf(hi) >= 0, 'z ≥ catchZ is not caught');
  hi.z = C.airZ + 5; w.update(C.step);
  let e = w.drainEvents().find(x => x.type === 'note');
  ok(e && e.id === hi.id && e.air === true && e.helper === false, 'air catch'); eq(w.stats.airCatches, 1);
  addNote(w, T.x, T.y); w.update(C.step);
  e = w.drainEvents().find(x => x.type === 'note');
  ok(e && e.air === false, 'hovering note = ground catch'); eq(w.stats.airCatches, 1); eq(w.stats.notes, 2);
  for (const k of ['id', 'kind', 'x', 'y', 'score', 'combo', 'idx', 'air', 'helper']) ok(k in e, 'note event .' + k);
  addNote(w, T.x + C.pickR + 1, T.y); w.update(C.step); eq(w.notes.length, 1, 'outside pickR');
  delete w._updateNotes;
  w.notes.length = 0;
  w._popTimer = 0; w.juni.x = 300; w.juni.y = 470; w.update(C.step); w._popTimer = 1e9;
  const f = w.notes[0]; w.drainEvents();
  runUntil(w, () => f.vz < 0 && f.z < C.catchZ - 5, 2, C.step);
  T.x = f.x; T.y = f.y; w.update(C.step);
  e = w.drainEvents().find(x => x.type === 'note');
  ok(e && e.air, 'caught a floating pop note in the air');
  const w2 = world(); toPlaying(w2); quiet(w2);
  const m = addNote(w2, 800, 450, { life: 1 });
  run(w2, 1.1);
  ok(w2.notes.indexOf(m) < 0);
  const fd = w2.drainEvents().find(x => x.type === 'fade' && x.id === m.id);
  ok(fd && Math.abs(fd.x - 800) < 1e-9 && fd.y === 450, 'fade event with x,y');
});

test('scoring: 10 + 2·min(10, combo), chain window, chain reset → comboEnd', () => {
  const w = world({ difficulty: 'normal' }); toPlaying(w); quiet(w);
  w.goal = 99; w.hoot.cooldown = 1e9;                 // keep Hoot out of this one
  const got = [];
  for (let i = 0; i < 13; i++) {
    addNote(w, w.juni.x, w.juni.y); w.update(C.step);
    const e = w.drainEvents().filter(x => x.type === 'note');
    eq(e.length, 1); got.push(e[0].score);
    eq(e[0].combo, i + 1); eq(e[0].idx, i); eq(e[0].helper, false);
    run(w, 0.3);
    w.drainEvents();
  }
  eq(got.join(), '12,14,16,18,20,22,24,26,28,30,30,30,30');
  eq(w.score, got.reduce((a, b) => a + b, 0));
  eq(w.comboWindow, FRN.DIFFICULTY.normal.comboWindow);
  run(w, w.comboWindow + 0.1);
  const ce = w.drainEvents().filter(e => e.type === 'comboEnd');
  eq(ce.length, 1); eq(ce[0].n, 13); eq(w.combo, 0); eq(w.comboT, 0);
  addNote(w, w.juni.x, w.juni.y); w.update(C.step);
  eq(w.drainEvents().filter(e => e.type === 'note')[0].score, 12);
  eq(w.stats.bestCombo, 13); eq(w.got, 14);
  eq(w.juni.state, 'happy');
});

/* ================================ Hoot the owl (the twist) ================================ */
test('hoot: arrives at combo 5 (not before), from above the top edge, hootIn {x,y,dur}, 15 s on Easy / 12 s otherwise', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const w = world({ difficulty: d }); toPlaying(w); quiet(w); w.goal = 99;
    w.juni.x = 200; w.juni.y = 470;
    feed(w, 4);
    eq(w.hoot.state, 'off'); ok(!w.drainEvents().some(e => e.type === 'hootIn'), 'not at combo 4');
    feed(w, 1);
    const ev = w.drainEvents().find(e => e.type === 'hootIn');
    ok(ev && typeof ev.x === 'number' && typeof ev.y === 'number', 'hootIn {x,y,dur}');
    eq(ev.dur, d === 'easy' ? 15 : 12); eq(w.hoot.dur, ev.dur); eq(w.hoot.left, ev.dur);
    eq(w.hoot.state, 'enter'); eq(w.stats.hoots, 1);
    ok(w.hoot.y - w.hoot.z < 0, 'starts above the top edge (drawn y ' + (w.hoot.y - w.hoot.z).toFixed(0) + ')');
    ok(ev.x > 480, 'enters on the side away from Juni');
    const t = runUntil(w, x => x.hoot.state === 'help', C.hootEnterMax + 0.1, C.step);
    ok(t <= C.hootEnterMax + 1e-6, 'help after ' + t.toFixed(2) + ' s');
    ok(w.hoot.y - w.hoot.z > 0, 'on screen');
  }
  eq(C.hootCombo, 5); eq(C.hootTime, 12); eq(FRN.DIFFICULTY.easy.hootTime, 15); eq(C.hootCooldown, 10); eq(C.hootFar, 200);
});

test('hoot: fetches only notes > hootFar from Juni (claim = hoot), catches = normal note events with helper:true and normal scoring', () => {
  let total = 0;
  for (let seed = 1; seed <= 8; seed++) {
    const w = world({ seed, level: seed % 4 }); toPlaying(w); quiet(w); w.goal = 99;
    callHoot(w, 200, 470);
    const nearOnes = [addNote(w, 330, 420), addNote(w, 200, 300)];          // within 200 px of Juni
    const far = [[760, 160], [820, 420], [560, 130], [660, 300]].filter(([x, y]) => !insideAny(w, x, y, 10)).map(([x, y]) => addNote(w, x, y));
    const combo0 = w.combo, score0 = w.score, got0 = w.got;
    let claimed = 0; const ev = [];
    run(w, 10, C.step, x => {
      for (const n of x.notes) if (n.claim === 'hoot') { claimed++; ok(hyp(n.x - x.juni.x, n.y - x.juni.y) >= C.hootFar, 'claimed note is far'); eq(n.id, x.hoot.target); }
      for (const e of x.drainEvents()) if (e.type === 'note') { ev.push(e); near(x.comboT, x.comboWindow, 1e-9, 'combo window refreshed'); }
      if (x.hoot.frame === 'catch') ok(x.hoot.frameT <= C.hootCatchTime + C.step, 'catch frame 0.35 s');
    });
    ok(claimed > 0, 'claims');
    for (const n of nearOnes) ok(w.notes.indexOf(n) >= 0, 'near notes left for Juni');
    eq(ev.length, far.length, 'caught every far note (seed ' + seed + ')');
    ev.forEach((e, i) => {
      eq(e.helper, true); eq(e.combo, combo0 + i + 1, 'combo +1');
      eq(e.score, C.noteBase + C.noteStep * Math.min(C.noteMaxCombo, e.combo), 'scores like a Juni catch');
      eq(e.idx, got0 + i, 'song meter +1');
    });
    eq(w.got, got0 + far.length); eq(w.score, score0 + ev.reduce((a, e) => a + e.score, 0));
    eq(w.stats.hootNotes, far.length); eq(w.hoot.catches, far.length);
    eq(w.juni.state, 'idle', 'Juni did not move');
    total += ev.length;
  }
  return total + ' Hoot catches';
});

test('hoot: physically smooth flight — capped accel/speed, eased facing, smooth swoop (no jitter), no teleports, never orbits a note', () => {
  let maxA = 0, maxV = 0, maxStep = 0, maxSweep = 0, maxTT = 0, catches = 0, maxFaceJump = 0, jitter = 0, swoopMin = 1e9, visits = 0, zMax = 0;
  for (let seed = 1; seed <= 16; seed++) {
    const w = world({ seed, difficulty: seed % 2 ? 'easy' : 'normal' }), bot = new FRN.Bot(w, { skill: 0.7, seed });
    const H = w.hoot; let pvx = null, pvy = null, tgt = null, tStart = 0, sweep = 0, pa = null, pface = H.face, vzSign = 0, flips = 0;
    for (let i = 0; i < 120 * 150 && w.phase !== 'over'; i++) {
      bot.step(C.step); w.update(C.step);
      for (const e of w.drainEvents()) { if (e.type === 'hootIn') { visits++; pvx = null; pface = H.face; } if (e.type === 'note' && e.helper) { catches++; swoopMin = Math.min(swoopMin, H.z); } }
      if (H.state === 'off') { pvx = null; tgt = null; continue; }
      if (pvx !== null) maxA = Math.max(maxA, hyp(H.vx - pvx, H.vy - pvy) / C.step);
      pvx = H.vx; pvy = H.vy;
      if (H.state !== 'leave') maxV = Math.max(maxV, hyp(H.vx, H.vy));
      maxStep = Math.max(maxStep, hyp(H.x - H.prevX, H.y - H.prevY));
      maxFaceJump = Math.max(maxFaceJump, Math.abs(H.face - pface)); pface = H.face;
      ok(Math.abs(H.face) <= 1 && H.z >= 8 && H.z <= 130, 'face/z in range'); zMax = Math.max(zMax, H.z);
      if (H.target !== tgt) { tgt = H.target; tStart = w.t; sweep = 0; pa = null; flips = 0; vzSign = 0; }
      if (tgt !== null) {
        const n = w.notes.find(q => q.id === tgt); if (!n) continue;
        const px = n.state === 'fly' ? n.landX : n.x, py = n.state === 'fly' ? n.landY : n.y, d = hyp(H.x - px, H.y - py);
        const ang = Math.atan2(H.y - py, H.x - px);
        if (pa !== null && d > 30) { let da = ang - pa; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; sweep += Math.abs(da); }
        pa = ang; maxSweep = Math.max(maxSweep, sweep); maxTT = Math.max(maxTT, w.t - tStart);
        if (d < C.hootSwoopR) { const s = Math.abs(H.vz) > 3 ? Math.sign(H.vz) : 0; if (s && vzSign && s !== vzSign) flips++; if (s) vzSign = s; jitter = Math.max(jitter, flips); }
      }
    }
  }
  ok(visits > 10 && catches > 30, visits + ' visits, ' + catches + ' catches');
  ok(maxA <= C.hootAccel * 1.0001, 'acceleration ≤ hootAccel: ' + maxA.toFixed(1));
  ok(maxV <= C.hootSpeed + 1e-6, 'speed ≤ hootSpeed: ' + maxV.toFixed(1));
  ok(maxStep <= C.hootLeaveSpeed * C.step + 1e-6, 'no teleports: ' + maxStep.toFixed(2) + ' px/step');
  ok(maxFaceJump < 0.15, 'facing eases (max Δface/step ' + maxFaceJump.toFixed(3) + ')');
  ok(maxTT <= C.hootGiveUp + 2 * C.step, 'longest chase ' + maxTT.toFixed(2) + ' s (gives up after ' + C.hootGiveUp + ' s)');
  ok(maxSweep < Math.PI * 0.75, 'no orbiting: swept ≤ ' + (maxSweep * 180 / Math.PI).toFixed(0) + '° round a note');
  ok(jitter <= 2, /* QA 2026-12-30: hootSwoopR 80 → 140 and the HUD height cap mean a climb out of the last catch can overlap the next dip: climb + dip, never a bob */ 'swoop is one smooth dip (vz reversals > 3 px/s inside the swoop: ' + jitter + ')');
  ok(swoopMin < 40, 'swoops low to catch: ' + swoopMin.toFixed(1) + ' px');
  return visits + ' visits, ' + catches + ' catches, a ≤ ' + maxA.toFixed(0) + ', v ≤ ' + maxV.toFixed(0) + ', chase ≤ ' + maxTT.toFixed(2) + ' s, sweep ≤ ' + (maxSweep * 180 / Math.PI).toFixed(0) + '°, swoop down to ' + swoopMin.toFixed(1) + ' px';
});

test('hoot: wing beats — flap phase faster climbing/turning (≈ 6 Hz) than gliding (≈ 3 Hz), frames fly1/fly2/catch', () => {
  const w = world(); toPlaying(w); quiet(w); w.goal = 99;
  callHoot(w, 200, 470);
  run(w, 2);                                            // nothing to fetch: lazy circles (gliding)
  const H = w.hoot; eq(H.state, 'help'); eq(H.target, null);
  let f0 = H.flap; const frames = new Set();
  run(w, 2, C.step, x => frames.add(x.hoot.frame));
  const glide = (H.flap - f0) / 2;
  ok(glide > 2.8 && glide < 4, 'gliding ' + glide.toFixed(2) + ' Hz');
  ok(frames.has('fly1') && frames.has('fly2') && !frames.has('catch'), 'fly1/fly2');
  addNote(w, 800, 140); f0 = H.flap;
  let caught = false, sawCatch = false, hard = 0;
  run(w, 4, C.step, x => { if (x.hoot.frame === 'catch') sawCatch = true; for (const e of x.drainEvents()) if (e.type === 'note') caught = true; });
  ok(caught && sawCatch, 'catch frame shown');
  w.hoot.left = C.step / 2; f0 = H.flap; run(w, 0.8, C.step, x => { hard = Math.max(hard, x.hoot._hz); });
  ok(hard > 5.5, 'flaps hard flying off: ' + hard.toFixed(2) + ' Hz');
});

test('hoot: leaves after her time (hootOut time), off-screen → off + cooldown 10 s; comes back at the next multiple of 5', () => {
  const w = world({ difficulty: 'normal' }); toPlaying(w); quiet(w); w.goal = 999;
  const inEv = callHoot(w, 200, 470); ok(inEv);
  const H = w.hoot;
  addNote(w, 800, 150); addNote(w, 700, 420);
  let tOut = null, t = 0;
  run(w, 20, C.step, x => { t += C.step; for (const e of x.drainEvents()) if (e.type === 'hootOut') { tOut = t; eq(e.reason, 'time'); } if (tOut !== null) return false; });
  ok(tOut >= inEv.dur && tOut <= inEv.dur + C.hootEnterMax + 0.05, 'left after ' + tOut.toFixed(2) + ' s (dur ' + inEv.dur + ' + entry)');
  eq(H.state, 'leave');
  ok(!w.notes.some(n => n.claim === 'hoot'), 'claims released');
  const tl = runUntil(w, x => x.hoot.state === 'off', 4, C.step);
  ok(tl < 2.5, 'off-screen after ' + tl.toFixed(2) + ' s'); ok(H.y - H.z < 0, 'went off the top');
  near(H.cooldown, C.hootCooldown, 0.02);
  // during the cooldown a combo of 5 / 10 does not bring her back
  w._endCombo(); w.drainEvents();
  feed(w, 10); ok(!w.drainEvents().some(e => e.type === 'hootIn'), 'resting'); eq(H.state, 'off');
  w.combo = 0; w.comboT = 0;
  run(w, C.hootCooldown); eq(H.cooldown, 0);
  // combo 11, 12 … 14 → no; 15 → yes (multiples of 5)
  w.combo = 10; w.comboT = 5; feed(w, 4); ok(!w.drainEvents().some(e => e.type === 'hootIn'), 'not at 11–14');
  feed(w, 1); const back = w.drainEvents().find(e => e.type === 'hootIn');
  ok(back && w.combo === 15, 'back at combo 15'); eq(w.stats.hoots, 2);
  // a fresh chain: back at 10 after a cooldown too
  const v = world({ difficulty: 'easy' }); toPlaying(v); quiet(v); v.goal = 999;
  callHoot(v, 200, 470); v.hoot.left = 0.01; runUntil(v, x => x.hoot.state === 'off', 5, C.step); v.drainEvents();
  run(v, C.hootCooldown + 0.1); v.drainEvents();
  v.combo = 5; v.comboT = 5;                             // a chain that is already past 5
  feed(v, 4); ok(!v.drainEvents().some(e => e.type === 'hootIn'), 'not at 6–9');
  feed(v, 1); ok(v.combo === 10 && v.hoot.state === 'enter', 'came at combo 10');
  return 'out after ' + tOut.toFixed(2) + ' s, gone ' + tl.toFixed(2) + ' s later';
});

test('hoot: Juni may take a claimed note (claim dropped); her pinch ends the combo but not Hoot; Juni coming close frees the claim', () => {
  const w = world({ difficulty: 'easy' }); toPlaying(w); quiet(w); w.goal = 99;
  callHoot(w, 200, 470); run(w, 1.5);
  const n = addNote(w, 820, 150);
  runUntil(w, x => n.claim === 'hoot', 2, C.step);
  eq(w.hoot.target, n.id);
  w.juni.x = n.x; w.juni.y = n.y; w.update(C.step);
  const e = w.drainEvents().find(q => q.type === 'note');
  ok(e && e.id === n.id && e.helper === false, 'Juni caught Hoot\'s note'); eq(w.hoot.target, null, 'Hoot lets go');
  // Juni trotting close to her note → Hoot leaves it to Juni
  const m = addNote(w, 300, 150); w.juni.x = 700; w.juni.y = 470;
  runUntil(w, x => m.claim === 'hoot', 2, C.step);
  w.juni.x = 300 + C.hootJuniNear * 0.8; w.juni.y = 160; w.update(C.step); w.update(C.step);
  eq(m.claim, null, 'claim freed when Juni comes close'); ok(w.hoot.target !== m.id);
  // a pinch ends the combo, Hoot keeps helping
  const k = w._spawnSoot(); k.x = w.juni.x + 10; k.y = w.juni.y; k.state = 'chase'; k._modeT = 99;
  w.update(C.step);
  ok(w.drainEvents().some(q => q.type === 'pinch')); eq(w.combo, 0); eq(w.hoot.state, 'help', 'Hoot keeps helping');
  ok(!w.soots.some(s => hyp(s.vx, s.vy) > 1e3), 'soots ignore her');
});

test('hoot: persists across seasons (keeps flying through the clear and intro), pending call at go; reset clears; game over → hootOut over and she flies off', () => {
  const w = world({ difficulty: 'easy' }); toPlaying(w); quiet(w);
  callHoot(w, 200, 470); run(w, 1.5);
  const H = w.hoot, left = H.left;
  w.got = w.goal - 1; feed(w, 1); eq(w.phase, 'clear');
  runUntil(w, x => { ok(x.hoot.state === 'help', 'keeps helping through the clear'); return x.phase === 'intro' && x.level === 1; }, 4, C.step);
  eq(H.state, 'help', 'still helping in the next season');
  ok(H.left < left, 'her time kept counting');
  // pending: combo 5 reached on the season's last note → she comes at the next 'go'
  const v = world({ difficulty: 'easy' }); toPlaying(v); quiet(v);
  v.got = v.goal - 1; v.combo = 4; v.comboT = 5; v.juni.x = 200; v.juni.y = 470;
  addNote(v, 200, 470); v.update(C.step);
  eq(v.phase, 'clear'); eq(v.hoot.state, 'off', 'not during the celebration');
  runUntil(v, x => x.phase === 'playing', 6, C.step);
  ok(v.drainEvents().some(e => e.type === 'hootIn'), 'arrives at go'); eq(v.hoot.state, 'enter');
  // game over while she helps
  const g = world({ difficulty: 'normal' }); toPlaying(g); quiet(g); g.goal = 99;
  callHoot(g, 200, 470); run(g, 1.5); g.drainEvents();
  g.hearts = 1; const k = g._spawnSoot(); k.x = g.juni.x + 10; k.y = g.juni.y; k.state = 'chase'; k._modeT = 99; g.update(C.step);
  eq(g.phase, 'over');
  const out = g.drainEvents().find(e => e.type === 'hootOut'); ok(out && out.reason === 'over', 'hootOut {reason:over}');
  eq(g.hoot.state, 'leave');
  runUntil(g, x => x.hoot.state === 'off', 4, C.step);
  g.reset(); eq(g.hoot.state, 'off'); eq(g.hoot.cooldown, 0); eq(g.stats.hoots, 0); eq(g.stats.hootNotes, 0);
});

/* ================================ soots ================================ */
test('soot bump: heart −1, invulnerability, knock-back, soot dizzy, chain ends, game over at 0', () => {
  const w = world({ difficulty: 'normal' }); toPlaying(w); quiet(w); w.goal = 99;
  feed(w, 2);
  eq(w.combo, 2); w.drainEvents();
  const T = w.juni; T.x = 600; T.y = 450; T.vx = T.vy = 0;
  const k = w._spawnSoot(); k.x = 580; k.y = 450; k.state = 'chase'; k._modeT = 99; k.stateT = 0;
  w.update(C.step);
  const ev = w.drainEvents();
  const p = ev.find(e => e.type === 'pinch');
  ok(p, 'pinch event'); eq(p.hearts, 2); eq(w.hearts, 2);
  ok(ev.some(e => e.type === 'comboEnd' && e.n === 2), 'chain ended'); eq(w.combo, 0);
  near(w.invulnT, C.invulnTime, 0.02); eq(T.state, 'hurt'); eq(k.state, 'dizzy');
  ok(T.vx > 200, 'knocked away from the soot');
  const x0 = T.x; run(w, 0.8);
  ok(T.x - x0 > 25 && T.x - x0 < 70, 'knock-back slide with friction: ' + (T.x - x0).toFixed(1));
  near(hyp(T.vx, T.vy), 0, 1e-6, 'friction stopped her');
  ok(T.z < 0.5, 'no trot bounce while dizzy: z ' + T.z.toFixed(2));
  k.state = 'chase'; k.x = T.x - 10; k.y = T.y; w.update(C.step);
  eq(w.hearts, 2, 'safe while invulnerable');
  ok(hyp(k.x - T.x, k.y - T.y) >= T.r + k.r - 0.01, 'soot nudged out, no overlap');
  k.state = 'dizzy'; k.stateT = -99; run(w, C.invulnTime); eq(w.invulnT, 0);
  eq(w.stats.pinches, 1);
  w.hearts = 1; w.drainEvents(); k.state = 'chase'; k._modeT = 99; k.x = T.x + 10; k.y = T.y; w.update(C.step);
  eq(w.phase, 'over'); eq(w.hearts, 0); eq(T.state, 'sleep');
  const go = w.drainEvents().find(e => e.type === 'gameOver'); ok(go && go.score === w.score);
  run(w, 0.5); w.setAxis(1, 0); const xs = T.x; run(w, 1); near(T.x, xs, 1e-6, 'no input once over (after the knock-back slide)');
  run(w, 2); ok(T.z < 1, 'curled up on the roof for her nap: z ' + T.z.toFixed(2)); near(T.bank, 0, 0.01);
});

test('soots: enter from the edge, mix chase and wander, slide round obstacles, keep apart, stay slow, wobble', () => {
  const counts = { enter: 0, chase: 0, wander: 0, dizzy: 0 };
  let minSep = 1e9, worst = 0, sqMin = 0, sqMax = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const w = world({ seed, difficulty: 'hard', level: 3 });
    const bot = new FRN.Bot(w, { skill: 0.6, seed });
    const ins = [];
    for (let i = 0; i < 60 * 60 && w.phase !== 'over'; i++) {
      bot.step(DT); w.update(DT);
      for (const e of w.drainEvents()) if (e.type === 'sootIn') ins.push(e.id);
      for (const k of w.soots) {
        ok(k.state in counts, 'state ' + k.state);
        counts[k.state]++;
        sqMin = Math.min(sqMin, k.squash); sqMax = Math.max(sqMax, k.squash);
        ok(k.squash >= -1 && k.squash <= 1, 'squash bounded');
        for (const o of w.obstacles) worst = Math.max(worst, o.r + k.r - hyp(k.x - o.cx, k.y - o.cy));
        ok(inArena(k.x, k.y, k.r), 'soot inside arena');
        ok(hyp(k.vx, k.vy) <= Math.max(C.sootKnock, w.sootSpeed) + 1e-6, 'speed cap');
        if (k.state === 'chase' || k.state === 'wander') ok(hyp(k.vx, k.vy) <= w.sootSpeed + 1e-6, 'moving soot ≤ sootSpeed');
        for (const j of w.soots) if (j !== k) minSep = Math.min(minSep, hyp(j.x - k.x, j.y - k.y));
      }
      if (w.level > 3) break;
    }
    ok(ins.length >= 2, 'sootIn events');
  }
  ok(worst <= 0.01, 'never inside a collider (' + worst + ')');
  ok(minSep >= 2 * C.sootR - 3, 'soots keep apart (' + minSep.toFixed(1) + ')');
  ok(counts.chase > 0 && counts.wander > 0 && counts.enter > 0, 'mix of moods ' + JSON.stringify(counts));
  ok(counts.chase > counts.wander * 0.8, 'hard soots chase more than they wander');
  ok(sqMin < -0.2 && sqMax > 0.2, 'they wobble both ways: ' + sqMin.toFixed(2) + '…' + sqMax.toFixed(2));
  const e = world({ difficulty: 'easy' });
  eq(e.sootSpeed, FRN.DIFFICULTY.easy.sootSpeed[0]); eq(e.diff.speed, 230); eq(e.diff.soots[0], 1); eq(e.goal, FRN.DIFFICULTY.easy.goal[0]);
  return JSON.stringify(counts) + ', squash ' + sqMin.toFixed(2) + '…' + sqMax.toFixed(2);
});


test('soot roll: rotation = signed ground distance / radius (+ rolling right), the sign holds on vertical moves', () => {
  const w = world({ difficulty: 'normal' }); toPlaying(w); quiet(w); w.invulnT = 1e9;
  w.juni.x = 880; w.juni.y = 470;
  const k = w._spawnSoot(); k.x = 100; k.y = 470; k.state = 'chase'; k._modeT = 1e9; k._hopCool = 1e9;
  w._pinches = function () {};
  let dist = 0, roll0 = k.roll;
  run(w, 3, C.step, () => { dist += hyp(k.x - k.prevX, k.y - k.prevY); near(k.roll - k.prevRoll, Math.sign(k.x - k.prevX || 1) * hyp(k.x - k.prevX, k.y - k.prevY) / k.r, 1e-9, 'per step'); });
  ok(dist > 100, 'moved ' + dist.toFixed(0));
  near(k.roll - roll0, dist / C.sootR, 1e-6, 'rolling right: +distance/R');
  eq(k.r, C.sootR);
  // left: negative
  w.juni.x = 60; const r1 = k.roll; let d2 = 0;
  run(w, 4, C.step, () => { d2 += (k.x - k.prevX); });
  ok(k.roll < r1, 'rolling left turns it back');
  // straight down: keeps the last sign (no flicker)
  w.juni.x = k.x; w.juni.y = 480; k.y = 150; const r2 = k.roll;
  run(w, 2);
  ok(k.roll < r2, 'vertical move keeps rolling the same way');
});

test('soot hops: plop in after the roll-in, gravity arc 8–13 px, squash kicked on landing; sharp turns, props and each other make them hop', () => {
  const w = world({ difficulty: 'normal' }); toPlaying(w); quiet(w); w.invulnT = 1e9; w._pinches = function () {};
  w.juni.x = 480; w.juni.y = 470;
  const k = w._spawnSoot(); w.drainEvents();
  eq(k.state, 'enter'); eq(k.z, 0);
  let hopAt = null, zmax = 0, landAt = null, sqAfter = 0, t = 0;
  while (t < C.sootEnterTime + 1) {
    w.update(C.step); t += C.step;
    for (const e of w.drainEvents()) if (e.type === 'sootHop' && e.id === k.id && hopAt === null) { hopAt = t; ok(typeof e.x === 'number', 'sootHop {id,x,y}'); }
    if (hopAt !== null && landAt === null) { zmax = Math.max(zmax, k.z); if (k.z === 0 && t > hopAt + 0.05) landAt = t; }
    if (landAt !== null && t < landAt + 0.15) sqAfter = Math.min(sqAfter, k.squash);
  }
  ok(hopAt !== null && Math.abs(hopAt - C.sootEnterTime) < 0.05, 'hops as the roll-in ends (' + hopAt + ')');
  ok(zmax >= 7 && zmax <= 13.5, 'hop height ' + zmax.toFixed(1));
  const air = landAt - hopAt; ok(air > 0.2 && air < 0.34, 'air time ' + air.toFixed(2));
  ok(sqAfter < -0.15, 'lands squashed: ' + sqAfter.toFixed(2));
  // sharp turn: chasing right, then Juni jumps to the left side → reversal → hop
  k.state = 'chase'; k._modeT = 1e9; k.x = 300; k.y = 470; k.vx = k.vy = 0; w.juni.x = 700; w.juni.y = 470;
  run(w, 1.5); w.drainEvents();
  w.juni.x = 80;
  let turnHop = false;
  run(w, 1.5, C.step, x => { for (const e of x.drainEvents()) if (e.type === 'sootHop' && e.id === k.id) turnHop = true; });
  ok(turnHop, 'hops on a sharp turn');
  // steady chase with the weave: no hops (they are a reaction, not a gait)
  k.x = 120; k.y = 470; k.vx = k.vy = 0; w.juni.x = 880; run(w, 1); w.drainEvents();
  let steady = 0;
  run(w, 3, C.step, x => { for (const e of x.drainEvents()) if (e.type === 'sootHop') steady++; });
  eq(steady, 0, 'no hops while rolling straight');
  // bump into a prop at speed: bounces back and hops
  const o = w.obstacles.find(x => x.kind !== 'maker');
  k.state = 'dizzy'; k.stateT = -99; k.z = 0; k.vz = 0; k._hopCool = 0;
  k.x = o.cx - o.r - k.r - 3; k.y = o.cy; k.vx = C.sootKnock; k.vy = 0;
  let propHop = false;
  run(w, 0.2, C.step, x => { for (const e of x.drainEvents()) if (e.type === 'sootHop' && e.id === k.id) propHop = true; });
  ok(propHop, 'hops off a prop'); ok(k.vx < 0, 'bounced back: vx ' + k.vx.toFixed(0));
  // two soots running into each other
  const j = w._spawnSoot(); w.drainEvents();
  for (const q of [k, j]) { q.state = 'dizzy'; q.stateT = -99; q.z = 0; q.vz = 0; q._hopCool = 0; }
  k.x = 400; k.y = 200; j.x = 400 + 2 * C.sootR + 4; j.y = 200; k.vx = 120; j.vx = -120; k.vy = j.vy = 0;
  const hops = new Set();
  run(w, 0.2, C.step, x => { for (const e of x.drainEvents()) if (e.type === 'sootHop') hops.add(e.id); });
  ok(hops.has(k.id) && hops.has(j.id), 'both hop'); ok(k.vx < 0 && j.vx > 0, 'they bounce apart');
});

test('soot squash: damped spring — landings and half-turn lumps keep it alive while moving, it settles at rest', () => {
  const w = world({ difficulty: 'normal' }); toPlaying(w); quiet(w); w.invulnT = 1e9;
  w.juni.x = 880; w.juni.y = 470;
  const k = w._spawnSoot(); k.x = 120; k.y = 470; k.state = 'chase'; k._modeT = 1e9;
  let lo = 0, hi = 0;
  run(w, 4, C.step, () => { lo = Math.min(lo, k.squash); hi = Math.max(hi, k.squash); });
  ok(hi - lo > 0.2 && hi <= 1 && lo >= -1, 'alive while moving: ' + lo.toFixed(2) + '…' + hi.toFixed(2));
  k.state = 'dizzy'; k.stateT = -99; k.vx = k.vy = 0; k._sv = 0; k.squash = 0.8;
  w._pinches = function () {};
  let peak2 = 0;
  run(w, 0.6); run(w, 1.4, C.step, () => { peak2 = Math.max(peak2, Math.abs(k.squash)); });
  ok(peak2 < 0.15, 'rings down: ' + peak2.toFixed(3));
});
test('soots: a chasing soot goes round the maker to reach Juni', () => {
  const w = world({ difficulty: 'normal' }); toPlaying(w); quiet(w);
  w.invulnT = 1e9;
  w.juni.x = 480; w.juni.y = 470;
  const k = w._spawnSoot(); k.x = 480; k.y = 140; k.state = 'chase'; k._modeT = 1e9; k.stateT = 0;
  let lateral = 0, minD = 1e9, t = 0;
  while (t < 12) {
    w.update(DT); t += DT;
    minD = Math.min(minD, hyp(k.x - w.juni.x, k.y - w.juni.y));
    lateral = Math.max(lateral, Math.abs(k.x - 480));
    if (minD < 40) break;
  }
  ok(minD < 40, 'reached Juni (closest ' + minD.toFixed(0) + ')');
  ok(lateral > 78, 'went around the maker');
  return 'took ' + t.toFixed(1) + ' s';
});

/* ================================ levels ================================ */
test('level clear: +50 / +100 perfect, clear phase, then the next zone', () => {
  const w = world(); toPlaying(w); quiet(w);
  w.got = w.goal - 1; const s0 = w.score;
  addNote(w, w.juni.x, w.juni.y); w.update(C.step);
  let ev = w.drainEvents();
  const lc = ev.find(e => e.type === 'levelClear');
  ok(lc && lc.perfect === true && lc.bonus === 100 && lc.level === 0, JSON.stringify(lc));
  eq(w.score, s0 + 12 + 100); eq(w.phase, 'clear');
  eq(w.stats.levelsCleared, 1); eq(w.stats.perfectLevels, 1);
  addNote(w, 300, 200);
  run(w, 1.5);
  eq(w.notes.length, 0, 'leftover notes flew to Juni');
  eq(w.juni.state, 'happy');
  run(w, C.clearTime - 1.5 + 0.05);
  ev = w.drainEvents();
  const lu = ev.find(e => e.type === 'levelUp'), it = ev.find(e => e.type === 'intro');
  ok(lu && lu.level === 1 && lu.zone === 1, 'levelUp'); ok(it && it.zone === 1, 'intro');
  eq(w.phase, 'intro'); eq(w.zone, 1); eq(w.got, 0); eq(w.goal, FRN.DIFFICULTY.easy.goal[1]);
  eq(w.obstacles.length, FRN.LEVELS[1].props.length + 1);
  toPlaying(w); quiet(w);
  const k = w._spawnSoot(); k.x = w.juni.x + 10; k.y = w.juni.y; k.state = 'chase'; k._modeT = 99;
  w.update(C.step); eq(w.hearts, FRN.DIFFICULTY.easy.hearts - 1);
  w.got = w.goal - 1; w.juni.state = 'idle';
  addNote(w, w.juni.x, w.juni.y); w.update(C.step);
  const lc2 = w.drainEvents().find(e => e.type === 'levelClear');
  ok(lc2 && lc2.perfect === false && lc2.bonus === 50);
});

test('zones and loops: soots, speed and song grow; loop scaling capped', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const D = FRN.DIFFICULTY[d];
    for (let s = 1; s < 4; s++) {
      ok(D.soots[s] >= D.soots[s - 1] && D.sootSpeed[s] > D.sootSpeed[s - 1] && D.goal[s] > D.goal[s - 1], d + ' grows ' + s);
    }
    for (const v of D.sootSpeed) ok(v <= C.sootCapFrac * D.speed, 'soots slower than half of Juni');
  }
  eq(FRN.DIFFICULTY.easy.hearts, 5); eq(FRN.DIFFICULTY.normal.hearts, 3); eq(FRN.DIFFICULTY.hard.hearts, 3);
  const w = world({ difficulty: 'normal' });
  w.gotoLevel(4); eq(w.zone, 0); eq(w.loop, 1); eq(w.goal, FRN.DIFFICULTY.normal.goal[0] + 2);
  near(w.sootSpeed, FRN.DIFFICULTY.normal.sootSpeed[0] * 1.1, 1e-9);
  w.gotoLevel(40); near(w.sootSpeed, Math.min(FRN.DIFFICULTY.normal.sootSpeed[0] * 1.35, C.sootCapFrac * 230), 1e-9, 'capped at ×1.35');
  ok(w.sootSpeed <= 0.5 * w.diff.speed + 1e-9, 'always ≤ half Juni speed');
  const ev = w.drainEvents().filter(e => e.type === 'intro'); eq(ev[ev.length - 1].level, 40);
});

/* ================================ spawning ================================ */
test('spawning: pop-ups never in obstacles / HUD / near Juni; never more than needed + 4', () => {
  let pops = 0, blows = 0, rumbles = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const w = world({ seed, difficulty: seed % 2 ? 'normal' : 'hard' }), bot = new FRN.Bot(w, { skill: 0.9, seed });
    let rumbleAt = -1;
    for (let i = 0; i < 60 * 120 && w.phase !== 'over'; i++) {
      bot.step(DT); w.update(DT);
      for (const e of w.drainEvents()) {
        if (e.type === 'pop') {
          pops++;
          ok(!insideAny(w, e.x, e.y, C.noteFromObstacle * 0.6 - 0.5), 'pop clear of obstacles');
          ok(e.y >= C.noteTop && e.x >= A.x + C.noteEdge && e.x <= A.x + A.w - C.noteEdge && e.y <= A.y + A.h - C.noteEdge, 'pop in play rect');
          ok(hyp(e.x - w.juni.x, e.y - w.juni.y) >= C.noteFromJuni * 0.6 - 1, 'not under Juni');
          for (const k of w.soots) ok(hyp(e.x - k.x, e.y - k.y) >= C.noteFromSoot * 0.6 - 1, 'not on a soot');
        }
        if (e.type === 'rumble') { rumbles++; rumbleAt = w.t; }
        if (e.type === 'blow') { blows++; near(w.t - rumbleAt, C.rumbleTime, 0.02, 'rumble lasts'); ok(e.n >= 0 && e.n <= 5); }
      }
      if (w.phase === 'playing') {
        ok(w.notes.length <= w.goal - w.got + C.extraNotes, 'note cap');
        ok(w.notes.filter(n => n.src === 'pop').length <= w.diff.notesOnField, 'pop cap');
      }
      if (w.cocoa) ok(w.hearts < w.maxHearts || w.cocoa.age > 0, 'cocoa only when hurt');
    }
  }
  ok(pops > 150 && blows > 20 && rumbles >= blows, pops + ' pops, ' + blows + ' blows');
  return pops + ' pops, ' + blows + ' blows';
});

test('cocoa: appears only with a heart missing, restores one', () => {
  const w = world({ difficulty: 'normal' }); toPlaying(w);
  w._cocoaT = 0; w.update(C.step);
  eq(w.cocoa, null, 'full hearts → no cocoa');
  w.hearts = 2; w._cocoaT = 0; w.update(C.step);
  ok(w.cocoa, 'cocoa popped');
  const ev = w.drainEvents().find(e => e.type === 'cocoaPop'); ok(ev);
  run(w, 0.6); eq(w.cocoa.z, 0);
  w.juni.x = w.cocoa.x; w.juni.y = w.cocoa.y; w.update(C.step);
  eq(w.hearts, 3); eq(w.cocoa, null); eq(w.stats.cocoas, 1);
  ok(w.drainEvents().some(e => e.type === 'cocoa' && e.hearts === 3));
});


/* ================================ weather ================================ */
const SPRITES = ['petal', 'firefly', 'glint', 'leaf', 'snow', 'wisp', 'smoke', 'dust', 'sparkle', 'spark', 'feather'];
test('weather: every season sparse and bounded (≤ 260) even under heavy bursts; sprites and layers valid', () => {
  const info = [];
  eq(JSON.stringify(FRN.Weather.SPRITES), JSON.stringify(SPRITES));
  for (let s = 0; s < 4; s++) {
    const wx = new FRN.Weather({ width: 960, height: 540, seed: s + 1 });
    wx.setLevel(s, { instant: true });
    let maxN = 0, maxAmb = 0, smoke = 0;
    for (let i = 0; i < 60 * 60; i++) {
      wx.update(DT);
      if (i % 30 === 0) { wx.burst('confetti', 480, 300, 70); wx.burst('sparkle', 300, 300); wx.burst('spark', 600, 200); wx.burst('stars', 480, 400); wx.burst('feathers', 200, 300); wx.burst('notes', 700, 300); }
      if (i % 15 === 0) { wx.dust(400, 450); wx.sink(300, 420); wx.splash(480, 196); }
      maxN = Math.max(maxN, wx.particles.length);
      let amb = 0;
      for (const p of wx.particles) {
        ok(SPRITES.indexOf(p.sprite) >= 0, 'sprite ' + p.sprite);
        ok(['ground', 'air', 'front'].indexOf(p.layer) >= 0, 'layer ' + p.layer);
        ok(Math.abs(p.flipX) >= 0.2 - 1e-9 && Math.abs(p.flipX) <= 1 + 1e-9, 'flipX');
        ok(p.alpha >= 0 && p.alpha <= 1 + 1e-9 && p.size > 0 && isFinite(p.x) && isFinite(p.y) && isFinite(p.rot), 'finite');
        if (p.fx === 'confetti' || p.fx === 'fleck' || p.fx === 'stars') ok(typeof p.color === 'string', 'tinted via color');
        if (p.ambient) amb++;
        if (p.fx === 'smoke') smoke++;
        if (p.fx === 'dust') eq(p.layer, 'ground');
      }
      maxAmb = Math.max(maxAmb, amb);
    }
    ok(maxN <= 260, 'cap: ' + maxN);
    ok(maxAmb >= 10 && maxAmb <= 45, 'sparse ambience: ' + maxAmb);
    ok(smoke > 0, 'horn puffs');
    info.push(FRN.ZONES[s] + ' ' + maxAmb);
  }
  const want = [['petal', 'glint'], ['firefly', 'glint'], ['leaf'], ['snow', 'wisp']];
  for (let s = 0; s < 4; s++) {
    const wx = new FRN.Weather({ seed: 7, zone: s });
    for (let i = 0; i < 60 * 8; i++) wx.update(DT);
    const have = new Set(wx.particles.filter(p => p.ambient).map(p => p.sprite));
    for (const sp of want[s]) ok(have.has(sp), FRN.ZONES[s] + ' has ' + sp);
    for (let o = 0; o < 4; o++) if (o !== s) for (const sp of want[o]) if (want[s].indexOf(sp) < 0) ok(!have.has(sp), FRN.ZONES[s] + ' has no ' + sp);
  }
  const wx = new FRN.Weather({ seed: 3 });
  for (let i = 0; i < 600; i++) wx.update(DT);
  ok(wx.particles.length < 40, 'quiet spring ' + wx.particles.length);
  wx.setLevel(3);
  for (let i = 0; i < 60 * 4; i++) wx.update(DT);
  ok(!wx.particles.some(p => p.sprite === 'petal'), 'spring ambience gone after the fade');
  ok(wx.particles.filter(p => p.sprite === 'snow').length >= 10, 'snow arrived');
  return info.join(', ');
});

test('weather: believable motion — petals swing like a pendulum, leaves blow in 3 depth layers with gusts and tumble, snow in 3 layers, chimney wisps, fireflies blink', () => {
  // petals: fall, swing sideways, tilt follows the sideways motion, tumble
  const sp = new FRN.Weather({ seed: 2, zone: 0, autoSmoke: false });
  const pe = sp.particles.find(p => p.kind === 'petal' && p.y < 200);
  const y0 = pe.y; let xs = [], agree = 0, total = 0, flips = 0, pfx = pe.flipX, px = pe.x;
  for (let i = 0; i < 60 * 6 && sp.particles.indexOf(pe) >= 0; i++) {
    sp.update(DT); xs.push(pe.x);
    const vx = (pe.x - px) / DT - pe.wind; px = pe.x;
    if (Math.abs(vx) > 5) { total++; if (Math.sign(vx) === Math.sign(pe.rot)) agree++; }
    if (Math.sign(pe.flipX) !== Math.sign(pfx)) flips++; pfx = pe.flipX;
    ok(Math.abs(pe.rot) <= pe.tilt + 1e-9, 'tilt bounded');
  }
  ok(pe.y > y0 + 40, 'falls ' + (pe.y - y0).toFixed(0) + ' px');
  let turns = 0; for (let i = 2; i < xs.length; i++) if ((xs[i] - xs[i - 1]) * (xs[i - 1] - xs[i - 2]) < 0) turns++;
  ok(turns >= 3, 'swings side to side (' + turns + ' turns)');
  ok(agree / total > 0.9, 'tilted into the swing ' + (100 * agree / total).toFixed(0) + ' %');
  ok(flips >= 2, 'tumbles');
  // leaves: farther layer smaller, slower, dimmer; all blow left → right; gusts; tumbling
  const z = new FRN.Weather({ seed: 2, zone: 2 });
  const L = [0, 1, 2].map(ei => z.particles.filter(p => p.ambient && p.ei === ei));
  const avg = (a, k) => a.reduce((s, p) => s + p[k], 0) / a.length;
  ok(avg(L[0], 'size') < avg(L[1], 'size') && avg(L[1], 'size') < avg(L[2], 'size'), 'size by depth');
  ok(avg(L[0], 'vx0') < avg(L[1], 'vx0') && avg(L[1], 'vx0') < avg(L[2], 'vx0'), 'speed by depth');
  ok(avg(L[0], 'a0') < avg(L[1], 'a0') && avg(L[1], 'a0') < avg(L[2], 'a0'), 'alpha by depth');
  let gmax = 0, gmin = 9, rightward = true, rotd = 0;
  for (let i = 0; i < 60 * 20; i++) {
    const before = z.particles.filter(p => p.kind === 'leaf').map(p => [p, p.x, p.rot]);
    z.update(DT); gmax = Math.max(gmax, z.gust); gmin = Math.min(gmin, z.gust);
    for (const [p, x, r] of before) if (z.particles.indexOf(p) >= 0) { if (p.x <= x) rightward = false; rotd += Math.abs(p.rot - r); }
  }
  ok(rightward, 'leaves always blow left → right');
  ok(gmin === 0 && gmax > 0.5, 'gusts come and go: 0…' + gmax.toFixed(2));
  ok(rotd > 100, 'leaves tumble');
  // snow: 3 layers by depth, falls, sways
  const s = new FRN.Weather({ seed: 3, zone: 3 });
  const S3 = [0, 1, 2].map(ei => s.particles.filter(p => p.ambient && p.ei === ei));
  ok(avg(S3[0], 'size') < avg(S3[1], 'size') && avg(S3[1], 'size') < avg(S3[2], 'size'), 'snow size by depth');
  ok(avg(S3[0], 'vy') < avg(S3[1], 'vy') && avg(S3[1], 'vy') < avg(S3[2], 'vy'), 'snow speed by depth');
  ok(avg(S3[0], 'a0') < avg(S3[1], 'a0') && avg(S3[1], 'a0') < avg(S3[2], 'a0'), 'snow alpha by depth');
  const fl = S3[2][0], fy = fl.y; for (let i = 0; i < 30; i++) s.update(DT);
  ok(s.particles.indexOf(fl) < 0 || fl.y > fy, 'snow falls');
  // wisps: rise near the top edge, spread, fade
  const wisp = s._spawnAmbient(3, false, true); wisp.age = 0;
  const wy0 = wisp.y, ws0 = wisp.size; let wa = 0, wrise = 0;
  while (s.particles.indexOf(wisp) >= 0) { s.update(DT); wa = Math.max(wa, wisp.alpha); wrise = Math.max(wrise, wy0 - wisp.y); }
  ok(wy0 < 200, 'near the top edge'); ok(wrise > 35 && wrise < 120, 'rises ' + wrise.toFixed(0) + ' px'); ok(wisp.size > ws0 * 1.4, 'spreads'); ok(wa > 0.1, 'visible');
  // fireflies: slow wander, blink
  const f = new FRN.Weather({ seed: 4, zone: 1 });
  const ff = f.particles.find(p => p.sprite === 'firefly'); let amin = 1, amaxF = 0, vmax = 0;
  for (let i = 0; i < 60 * 6 && f.particles.indexOf(ff) >= 0; i++) { f.update(DT); vmax = Math.max(vmax, hyp(ff.vx, ff.vy)); if (ff.age > 1.6 && ff.age < ff.life - 1.6) { amin = Math.min(amin, ff.alpha); amaxF = Math.max(amaxF, ff.alpha); } }
  ok(vmax < 25, 'slow wander ' + vmax.toFixed(1)); ok(amaxF - amin > 0.4, 'blinks ' + amin.toFixed(2) + '…' + amaxF.toFixed(2));
  return 'petal ' + turns + ' swings, gusts ≤ ' + gmax.toFixed(2) + ', wisp rise ' + wrise.toFixed(0) + ' px';
});

test('weather: sink sparkles rise, horn sparks fall back, note flecks / feathers / confetti move right', () => {
  const m = new FRN.Weather({ seed: 4, autoSmoke: false, zone: 2 });
  let before = m.particles.length; m.sink(400, 400);
  const sk = m.particles.slice(before);
  ok(sk.length >= 3 && sk.length <= 4 && sk.every(p => p.sprite === 'sparkle' && p.vy < 0), 'a few sparkles going up');
  for (let i = 0; i < 80; i++) m.update(DT);
  ok(!m.particles.some(p => sk.indexOf(p) >= 0), 'gone within ~1.3 s');
  before = m.particles.length; m.splash(480, 196);
  const drops = m.particles.slice(before);
  ok(drops.length >= 6 && drops.every(p => p.sprite === 'spark' && p.vy < 0), 'horn sparks go up');
  let lowest = 0; for (let i = 0; i < 90; i++) { m.update(DT); for (const p of drops) if (m.particles.indexOf(p) >= 0) lowest = Math.max(lowest, p.y); }
  ok(!m.particles.some(p => drops.indexOf(p) >= 0), 'and fall back'); ok(lowest <= 196 + 81, 'onto Grammo');
  const b0 = m.particles.length; m.burst('notes', 480, 300);
  const fl = m.particles.slice(b0).filter(p => p.fx === 'fleck');
  ok(fl.length >= 8, 'flecks ' + fl.length);
  const vy0 = fl.map(p => p.vy);
  for (let i = 0; i < 20; i++) m.update(DT);
  fl.forEach((p, i) => { if (m.particles.indexOf(p) >= 0) ok(p.vy > vy0[i], 'gravity'); });
  ok(fl.some(p => p.flipX < 0), 'they flip');
  // feathers: puff out, then float down swinging, slower than a falling fleck
  const f0 = m.particles.length; m.burst('feathers', 480, 300);
  const fe = m.particles.slice(f0); eq(fe.length, 6); ok(fe.every(p => p.sprite === 'feather'));
  let turns = 0; const xs = [];
  for (let i = 0; i < 90; i++) { m.update(DT); xs.push(fe[0].x); }
  for (let i = 2; i < xs.length; i++) if ((xs[i] - xs[i - 1]) * (xs[i - 1] - xs[i - 2]) < 0) turns++;
  ok(turns >= 2, 'feathers swing (' + turns + ')'); ok(fe.every(p => p.vy > 0 && p.vy < 60), 'float down slowly');
  // confetti: tinted sparks that flutter down
  const c0 = m.particles.length; m.burst('confetti', 480, 300, 20);
  const cf = m.particles.slice(c0); ok(cf.every(p => p.sprite === 'spark' && p.color), 'confetti = tinted sparks');
  for (let i = 0; i < 90; i++) m.update(DT);
  ok(cf.filter(p => m.particles.indexOf(p) >= 0).every(p => p.vy <= 140), 'terminal flutter (gravity vs quadratic drag + flutter damping ≈ 130 px/s)');
});

test('weather: deterministic from the seed', () => {
  const a = new FRN.Weather({ seed: 9 }), b = new FRN.Weather({ seed: 9 });
  for (let i = 0; i < 300; i++) { a.update(DT); b.update(DT); if (i === 100) { for (const q of [a, b]) { q.burst('confetti', 1, 2, 30); q.burst('notes', 5, 5); q.burst('feathers', 7, 7); q.sink(9, 9); q.splash(4, 4); q.setLevel(2); } } }
  eq(JSON.stringify(a.particles), JSON.stringify(b.particles));
});

/* ================================ bot ================================ */
test('bot: skill 1 clears the first loop (4 seasons) on Normal in most seeds; Hoot helps along', () => {
  let wins = 0, hoots = 0, hootNotes = 0, notes = 0; const times = [];
  for (let seed = 1; seed <= 10; seed++) {
    const w = world({ seed, difficulty: 'normal' }), bot = new FRN.Bot(w, { skill: 1, seed });
    let t = 0;
    while (t < 600 && w.phase !== 'over' && w.level < 4) { bot.step(DT); w.update(DT); w.drainEvents(); t += DT; }
    hoots += w.stats.hoots; hootNotes += w.stats.hootNotes; notes += w.stats.notes;
    if (w.level >= 4) { wins++; times.push(t); }
  }
  ok(wins >= 8, 'wins ' + wins + '/10');
  ok(hoots >= 10, 'Hoot visits ' + hoots);
  return wins + '/10, loop in ' + (times.reduce((a, b) => a + b, 0) / times.length).toFixed(0) + ' s avg (' + (times.reduce((a, b) => a + b, 0) / times.length / 4).toFixed(0) + ' s/season), ' + hoots + ' Hoot visits, Hoot caught ' + Math.round(100 * hootNotes / notes) + ' % of the notes';
});

test('bot: leaves Hoot\'s claimed notes to her unless Juni is clearly closer', () => {
  const w = world({ difficulty: 'easy', seed: 4 }); toPlaying(w); quiet(w); w.goal = 99;
  callHoot(w, 480, 470); run(w, 1.5);
  const bot = new FRN.Bot(w, { skill: 1, seed: 2 });
  const H = w.hoot;
  const claimed = addNote(w, 700, 400), free = addNote(w, 200, 200);
  claimed.claim = 'hoot'; H.target = claimed.id; H.x = 820; H.y = 150;
  bot._plan(); eq(bot._goal.id, free.id, 'goes for the free note although the claimed one is closer');
  H.x = 700; H.y = 140; H.target = null; claimed.claim = 'hoot';           // Hoot 260 px away, Juni 230: not clearly closer
  bot._plan(); eq(bot._goal.id, free.id);
  H.x = 120; H.y = 120;                                                  // Hoot far away: Juni (230) < ½ · Hoot (≈ 630)
  bot._plan(); eq(bot._goal.id, claimed.id, 'takes it when clearly closer');
});

test('bot: title skill 0.8 survives a while; skill 0 is clearly worse at dodging', () => {
  let survived = 0, pinch0 = 0, pinch8 = 0;
  for (let seed = 1; seed <= 8; seed++) {
    const w = world({ seed: seed + 99, difficulty: 'normal' }), bot = new FRN.Bot(w, { skill: 0.8, seed: 3 });
    for (let i = 0; i < 60 * 70 && w.phase !== 'over'; i++) { bot.step(DT); w.update(DT); w.drainEvents(); }
    if (w.phase !== 'over') survived++;
    for (const [skill, add] of [[0, n => { pinch0 += n; }], [0.8, n => { pinch8 += n; }]]) {
      const v = world({ seed: seed + 99, difficulty: 'hard', level: 2 }), b = new FRN.Bot(v, { skill, seed: 3 });
      for (let i = 0; i < 60 * 40 && v.phase !== 'over'; i++) { b.step(DT); v.update(DT); v.drainEvents(); }
      add(v.stats.pinches);
    }
  }
  ok(survived >= 7, 'survived 70 s: ' + survived + '/8');
  ok(pinch0 > pinch8, 'skill 0 bumped more (' + pinch0 + ' vs ' + pinch8 + ')');
  return survived + '/8 survived 70 s on Normal; hard-autumn bumps: skill 0 = ' + pinch0 + ', skill 0.8 = ' + pinch8;
});

/* A "typical small kid" model: sloppy skill-0 aim, only touching the screen 2 s out of every 4.5 s. */
test('pacing: Easy Spring — a small kid never loses, Hoot shows up in the first season, 40–90 s; perfect bot faster', () => {
  const kid = [], pro = [], hootAt = [];
  let kidLost = 0, kidHoot = 0, share = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const w = world({ seed, difficulty: 'easy' }), bot = new FRN.Bot(w, { skill: 0, seed });
    let t = 0, first = null;
    while (t < 300 && w.phase !== 'clear' && w.phase !== 'over') {
      if ((t % 4.5) < 2) bot.step(DT); else w.clearTarget();
      w.update(DT); t += DT;
      for (const e of w.drainEvents()) if (e.type === 'hootIn' && first === null) first = t;
    }
    if (w.phase === 'over') kidLost++;
    if (first !== null) { kidHoot++; hootAt.push(first); }
    share += w.stats.hootNotes / Math.max(1, w.stats.notes);
    kid.push(t);
    const w2 = world({ seed, difficulty: 'easy' }), b2 = new FRN.Bot(w2, { skill: 1, seed });
    let t2 = 0; while (t2 < 300 && w2.phase !== 'clear') { b2.step(DT); w2.update(DT); w2.drainEvents(); t2 += DT; }
    pro.push(t2);
  }
  kid.sort((a, b) => a - b); pro.sort((a, b) => a - b); hootAt.sort((a, b) => a - b);
  const km = kid[kid.length >> 1], pm = pro[pro.length >> 1];
  eq(kidLost, 0, 'a small kid never loses Easy Spring');
  ok(kidHoot >= 9, 'Hoot came in the first season for ' + kidHoot + '/10 kids');
  ok(km >= 40 && km <= 90, 'kid median ' + km.toFixed(0) + ' s');
  ok(pm < km, 'pro faster');
  return 'kid median ' + km.toFixed(0) + ' s (' + kid[0].toFixed(0) + '–' + kid[kid.length - 1].toFixed(0) + '), Hoot in season 1 for ' + kidHoot + '/10 (first at ' + hootAt[hootAt.length >> 1].toFixed(0) + ' s median), Hoot caught ' + Math.round(10 * share) + ' % of their notes, perfect bot ' + pm.toFixed(0) + ' s';
});

/* ================================ performance ================================ */
test('performance: 10 simulated minutes (world + bot + weather) in ~2 s', () => {
  const w = world({ seed: 5, difficulty: 'hard' }), bot = new FRN.Bot(w, { skill: 0.8, seed: 2 });
  const wx = new FRN.Weather({ seed: 1 });
  const t0 = Date.now();
  let maxP = 0;
  for (let i = 0; i < 60 * 600; i++) {
    bot.step(DT); w.update(DT); wx.update(DT);
    for (const e of w.drainEvents()) {
      if (e.type === 'note') wx.burst(e.helper ? 'feathers' : 'sparkle', e.x, e.y, 8);
      if (e.type === 'step' || e.type === 'sootHop') wx.dust(e.x, e.y);
      if (e.type === 'fade') wx.sink(e.x, e.y);
      if (e.type === 'blow') wx.splash(480, 196);
      if (e.type === 'hootIn') wx.burst('stars', e.x, 120);
      if (e.type === 'levelUp') wx.setLevel(e.zone);
    }
    maxP = Math.max(maxP, wx.particles.length);
    if (w.phase === 'over') { w.reset(); }
  }
  const ms = Date.now() - t0;
  ok(ms < 4000, ms + ' ms');
  ok(maxP <= 260, 'particles ' + maxP);
  return ms + ' ms, max ' + maxP + ' particles';
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
