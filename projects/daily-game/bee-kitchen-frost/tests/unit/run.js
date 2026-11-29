#!/usr/bin/env node
// Bizzy's Frosty Kitchen — unit tests for rng.js, world.js, weather.js, bot.js (no DOM).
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
  return ctx.BKF;
}
const BKF = load();
const C = BKF.CONFIG, A = BKF.ARENA;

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
function world(o) { return new BKF.World(Object.assign({ seed: 42, difficulty: 'easy' }, o || {})); }
function run(w, secs, dt, onStep) { dt = dt || DT; const n = Math.round(secs / dt); for (let i = 0; i < n; i++) { w.update(dt); if (onStep && onStep(w) === false) return; } }
function runUntil(w, pred, maxT, dt) { dt = dt || DT; let t = 0; while (!pred(w)) { w.update(dt); t += dt; if (t > maxT) throw new Error('timeout waiting'); } return t; }
function toPlaying(w) { runUntil(w, x => x.phase === 'playing', 5); w.drainEvents(); }
/* Silence every spawner so a test controls the field. */
function quiet(w) { w._popTimer = 1e9; w.maker.next = 1e9; w._jelliesLeft = 0; w._honeyT = 1e9; }
function addFlake(w, x, y, extra) {
  const n = Object.assign({ id: ++w._nid, kind: 1, x, y, z: 0, vx: 0, vy: 0, vz: 0, prevX: x, prevY: y, prevZ: 0, sway: 0, spin: 0,
    state: 'ground', age: 0, life: 99, src: 'pop', landX: x, landY: y }, extra || {});
  w.flakes.push(n); return n;
}
/* Catch `n` flakes right under Bizzy, one per step. */
function feed(w, n) { for (let i = 0; i < n; i++) { addFlake(w, w.bizzy.x, w.bizzy.y); w.update(C.step); } }
function insideAny(w, x, y, r, tol) {
  for (const o of w.obstacles) if (hyp(x - o.cx, y - o.cy) < o.r + r - (tol || 0.01)) return o;
  return null;
}
function inArena(x, y, r) { return x >= A.x + r - 0.01 && x <= A.x + A.w - r + 0.01 && y >= A.y + r - 0.01 && y <= A.y + A.h - r + 0.01; }
function types(ev) { return ev.map(e => e.type); }

/* ================================ RNG ================================ */
test('rng: deterministic, ranges, fork independent', () => {
  const a = BKF.RNG(7), b = new BKF.RNG(7);
  for (let i = 0; i < 100; i++) eq(a.next(), b.next());
  const r = BKF.RNG(3);
  for (let i = 0; i < 2000; i++) { const x = r.next(); ok(x >= 0 && x < 1); const n = r.int(2, 5); ok(n >= 2 && n <= 5 && n === Math.floor(n)); }
  ok(BKF.RNG(3).fork('a').next() !== BKF.RNG(3).fork('b').next(), 'forks differ');
});

/* ================================ layout ================================ */
test('levels: 3–5 props per zone, spacing rules, every part of the floor reachable', () => {
  eq(BKF.LEVELS.length, 4);
  eq(BKF.ZONES.join(), 'counter,fridge,freezer,icebox');
  const V = BKF.MAKER_COLLIDER;
  for (let s = 0; s < 4; s++) {
    const L = BKF.LEVELS[s];
    eq(L.zone, BKF.ZONES[s]);
    ok(!('season' in L), 'no old season key');
    ok(L.props.length >= 3 && L.props.length <= 5, 'prop count');
    const obs = BKF.buildObstacles(s);
    eq(obs[0].kind, 'maker');
    eq(obs.length, L.props.length + 1);
    for (const o of obs.slice(1)) {
      ok(['jar', 'cube', 'bun'].indexOf(o.kind) >= 0, 'prop kind ' + o.kind);
      ok(o.cx - o.r >= A.x + 44 && o.cx + o.r <= A.x + A.w - 44 && o.cy - o.r >= A.y + 44 && o.cy + o.r <= A.y + A.h - 44, s + ' ' + o.kind + ' margin to the arena edge');
      ok(hyp(o.cx - V.x, o.cy - V.y) - V.r >= 110, s + ' ' + o.kind + ' ≥ 110 px from the maker circle');
      ok(hyp(o.x - BKF.SPAWN.x, o.y - BKF.SPAWN.y) >= 110, 'away from SPAWN');
      if (o.kind === 'jar') ok(o.y >= 190, 'jar top under the HUD');
      for (const p of obs.slice(1)) if (p !== o) ok(hyp(o.x - p.x, o.y - p.y) >= 110, 'props ≥ 110 apart');
    }
    // flood fill on a 6 px grid of Bizzy centres from SPAWN: every free cell must be reached
    const R = C.bizzyR, step = 6, cols = Math.floor((A.w - 2 * R) / step) + 1, rows = Math.floor((A.h - 2 * R) / step) + 1;
    const free = (i, j) => { const x = A.x + R + i * step, y = A.y + R + j * step; return !obs.some(o => hyp(x - o.cx, y - o.cy) < o.r + R); };
    const seen = new Uint8Array(cols * rows);
    const si = Math.round((BKF.SPAWN.x - A.x - R) / step), sj = Math.round((BKF.SPAWN.y - A.y - R) / step);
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
test('determinism: same seed → same event stream and state; different seed differs', () => {
  function play(seed) {
    const w = world({ seed, difficulty: 'normal' }), bot = new BKF.Bot(w, { skill: 0.7, seed: 5 });
    const ev = [];
    for (let i = 0; i < 60 * 90; i++) { bot.step(DT); w.update(DT); ev.push(...w.drainEvents()); }
    return { ev: JSON.stringify(ev), score: w.score, x: w.bizzy.x, z: w.bizzy.z, n: ev.length, st: JSON.stringify(w.getState()) };
  }
  const a = play(11), b = play(11), c = play(12);
  ok(a.ev === b.ev, 'event streams differ'); eq(a.score, b.score); eq(a.x, b.x); eq(a.z, b.z); ok(a.st === b.st, 'state differs');
  ok(a.n > 300, 'events happened');
  ok(a.ev !== c.ev, 'different seed → different game');
});

test('state: getState is plain JSON without internals; contract fields; prev* saved; alpha in [0,1)', () => {
  const w = world();
  toPlaying(w); run(w, 3);
  const s = w.getState();
  ok(JSON.stringify(s).indexOf('"_') < 0, 'no underscore keys');
  ok(!('coco' in s), 'no Coco');
  for (const k of ['t', 'level', 'zone', 'loop', 'phase', 'phaseT', 'score', 'hearts', 'maxHearts', 'got', 'goal', 'combo', 'comboT', 'comboWindow', 'invulnT', 'bizzy', 'jellies', 'flakes', 'honey', 'maker', 'stats', 'obstacles', 'bubble', 'toShield']) ok(k in s, 'has ' + k);
  for (const k of ['x', 'y', 'z', 'prevX', 'prevY', 'prevZ', 'vx', 'vy', 'face', 'bank', 'state', 'stateT', 'walk', 'r']) ok(k in s.bizzy, 'bizzy.' + k);
  for (const k of ['on', 't', 'popT']) ok(k in s.bubble, 'bubble.' + k);
  for (const k of ['flakes', 'makerFlakes', 'airCatches', 'pinches', 'honeys', 'levelsCleared', 'perfectLevels', 'bestCombo', 'distance', 'shields', 'blocks', 'shieldBonus']) ok(k in s.stats, 'stats.' + k);
  ok(!('cocoFlakes' in s.stats), 'no cocoFlakes');
  for (const k of ['rumbleT', 'next', 'puffT']) ok(k in s.maker);
  eq(C.shieldEvery, 10);
  const f = addFlake(w, 700, 300); w.update(C.step);
  for (const k of ['id', 'kind', 'x', 'y', 'z', 'vx', 'vy', 'vz', 'prevX', 'prevY', 'prevZ', 'sway', 'state', 'age', 'life', 'src', 'spin']) ok(k in w.getState().flakes.find(n => n.id === f.id), 'flake.' + k);
  w.setAxis(1, 0); w.update(C.step * 2.5);
  ok(w.alpha >= 0 && w.alpha < 1, 'alpha');
  near(w.alpha, 0.5, 1e-6, 'leftover half step');
  ok(w.bizzy.prevX < w.bizzy.x, 'prevX is the position at the start of the last step');
});

test('intro: banner time, only Bizzy moves; go after introTime', () => {
  const w = world();
  const ev0 = w.drainEvents();
  eq(ev0[0].type, 'intro'); eq(ev0[0].level, 0); eq(ev0[0].zone, 0);
  w.setAxis(1, 0);
  run(w, 1.0);
  eq(w.phase, 'intro'); eq(w.flakes.length, 0); eq(w.jellies.length, 0);
  ok(w.bizzy.x > BKF.SPAWN.x + 100, 'Bizzy may fly during the intro');
  const t = runUntil(w, x => x.phase === 'playing', 1);
  near(1.0 + t, C.introTime, 0.03);
  ok(types(w.drainEvents()).indexOf('go') >= 0, 'go event');
});

/* ================================ Bizzy flight ================================ */
test('bizzy: accelerates in ~0.13 s, caps at max speed, glides a little longer than the panda on release', () => {
  const w = world(); quiet(w);
  w.bizzy.x = 300; w.bizzy.y = 470;
  const sp = w.diff.speed;
  w.setAxis(1, 0);
  w.update(C.step);
  ok(hyp(w.bizzy.vx, w.bizzy.vy) < 30, 'not instant: ' + w.bizzy.vx);
  let t = C.step, maxV = 0;
  while (w.bizzy.vx < 0.95 * sp) { w.update(C.step); t += C.step; }
  ok(t > 0.09 && t < 0.15, '95 % of max speed after ' + t.toFixed(3) + ' s');
  run(w, 0.4, C.step, x => { maxV = Math.max(maxV, hyp(x.bizzy.vx, x.bizzy.vy)); });
  ok(maxV <= sp + 1e-6, 'never above max speed');
  // release: a short glide
  w.setAxis(0, 0);
  const x0 = w.bizzy.x; let tb = 0;
  w.update(C.step); ok(w.bizzy.vx > sp * 0.9, 'no instant stop');
  while (w.bizzy.vx > 0) { w.update(C.step); tb += C.step; }
  const slide = w.bizzy.x - x0;
  ok(tb > 0.16 && tb < 0.3, 'stops in ' + tb.toFixed(3) + ' s');
  ok(slide > 16 && slide < 40, 'glide ' + slide.toFixed(1) + ' px (panda: 14)');
  // diagonals are not faster
  w.bizzy.x = 300; w.bizzy.y = 300; w.bizzy.vx = w.bizzy.vy = 0;
  w.setAxis(1, 1); run(w, 0.4);
  near(hyp(w.bizzy.vx, w.bizzy.vy), sp, 1, 'diagonal speed');
  // facing follows vx with a dead zone
  w.setAxis(-1, 0); run(w, 0.3); eq(w.bizzy.face, -1);
  w.setAxis(0, 1); run(w, 0.3); eq(w.bizzy.face, -1, 'flying straight down keeps the facing');
  return 'accel ' + t.toFixed(3) + ' s, glide ' + tb.toFixed(3) + ' s / ' + slide.toFixed(1) + ' px';
});

test('bizzy: hovers at hoverZ with a bob, banks into acceleration, flaps faster when moving, dips on a catch', () => {
  const w = world(); toPlaying(w); quiet(w); w.goal = 99;
  const T = w.bizzy;
  // hover bob: z ∈ hoverZ ± hoverBob, period 1/hoverHz
  let zmin = 1e9, zmax = -1e9, cross = 0, prev = null;
  run(w, 2.5, C.step, x => {
    zmin = Math.min(zmin, x.bizzy.z); zmax = Math.max(zmax, x.bizzy.z);
    const s = Math.sign(x.bizzy.z - C.hoverZ); if (prev !== null && s !== prev && s !== 0) cross++; if (s !== 0) prev = s;
  });
  near(zmax, C.hoverZ + C.hoverBob, 0.3, 'bob top'); near(zmin, C.hoverZ - C.hoverBob, 0.3, 'bob bottom');
  near(cross / 2 / 2.5, C.hoverHz, 0.25, 'bob frequency');
  // bank: accelerating right leans right (+), braking flares back (−), steady flight → ~0; always within ±1
  const flapIdle = (() => { const a = T.walk; run(w, 1, C.step); return T.walk - a; })();
  w.setAxis(1, 0); let bmax = 0;
  run(w, 0.1, C.step, x => { bmax = Math.max(bmax, x.bizzy.bank); });
  ok(bmax > 0.3, 'leans into the acceleration: ' + bmax.toFixed(2));
  run(w, 0.6);
  ok(Math.abs(T.bank) < 0.05, 'level at cruising speed: ' + T.bank.toFixed(3));
  const flapMove = (() => { const a = T.walk; w.setAxis(T.x > 600 ? -1 : 1, 0); run(w, 1, C.step); return T.walk - a; })();
  ok(flapMove > flapIdle * 1.4, 'flaps faster when moving: ' + flapIdle.toFixed(1) + ' → ' + flapMove.toFixed(1) + ' cycles/s');
  T.x = 300; w.setAxis(1, 0); run(w, 0.8);                 // cruising right …
  w.setAxis(0, 0); let bmin = 0, babs = 0;                  // … then let go: braking flares back (−)
  run(w, 0.3, C.step, x => { bmin = Math.min(bmin, x.bizzy.bank); babs = Math.max(babs, Math.abs(x.bizzy.bank)); });
  ok(bmin < -0.2, 'flares back when braking: ' + bmin.toFixed(2)); ok(babs <= 1, 'bounded');
  // dip on a catch: z drops below the normal bob range, then recovers
  run(w, 1);
  let zlow = 1e9;
  addFlake(w, T.x, T.y); w.update(C.step);
  run(w, 0.4, C.step, x => { zlow = Math.min(zlow, x.bizzy.z); });
  ok(zlow < C.hoverZ - C.hoverBob - 2, 'dips on a catch: ' + zlow.toFixed(1));
  run(w, 1.2); ok(T.z > C.hoverZ - C.hoverBob - 0.5, 'back up');
  return 'z ' + zmin.toFixed(1) + '–' + zmax.toFixed(1) + ', bank +' + bmax.toFixed(2) + '/' + bmin.toFixed(2) + ', catch dip to ' + zlow.toFixed(1);
});

test('bizzy: arrive at the finger without overshoot (despite the glide); axis wins; wing-beat ticks', () => {
  for (const [x0, x1] of [[200, 600], [700, 160], [480, 520]]) {
    const w = world(); quiet(w);
    w.bizzy.x = x0; w.bizzy.y = 470;
    w.setTarget(x1, 470);
    const dir = Math.sign(x1 - x0);
    let over = 0, steps = 0;
    run(w, 3, DT, x => { over = Math.max(over, (x.bizzy.x - x1) * dir); });
    for (const e of w.drainEvents()) if (e.type === 'step') steps++;
    ok(Math.abs(w.bizzy.x - x1) <= C.arriveR + 1, 'arrived at ' + w.bizzy.x);
    ok(over <= 1, 'no overshoot (' + over.toFixed(2) + ' px)');
    near(hyp(w.bizzy.vx, w.bizzy.vy), 0, 1e-6, 'at rest');
    eq(w.bizzy.state, 'idle');
    if (x0 === 200) ok(steps >= 6 && steps <= 12, 'wing-beat ticks every ~0.25 s while moving: ' + steps);
  }
  const w = world(); quiet(w);
  w.bizzy.x = 600; w.bizzy.y = 470;
  w.setTarget(100, 470); w.setAxis(0, -1); run(w, 0.4);
  ok(w.bizzy.y < 440 && Math.abs(w.bizzy.x - 600) < 8, 'axis wins');
  w.setAxis(0, 0); run(w, 3);
  ok(Math.abs(w.bizzy.x - 100) < C.arriveR + 1 && Math.abs(w.bizzy.y - 470) < C.arriveR + 1, 'target resumes when the axis is released');
});

test('bizzy: slides around obstacles and arena edges, never inside a collider', () => {
  for (let lv = 0; lv < 4; lv++) {
    const w = world({ level: lv, seed: lv + 1 }); quiet(w);
    const r = BKF.RNG(lv + 9);
    let worst = 0;
    for (let k = 0; k < 600; k++) {                       // 60 s of random keyboard mashing
      if (k % 6 === 0) w.setAxis(r.range(-1, 1), r.range(-1, 1));
      run(w, 0.1, DT, x => {
        const T = x.bizzy;
        for (const o of x.obstacles) worst = Math.max(worst, o.r + T.r - hyp(T.x - o.cx, T.y - o.cy));
        ok(inArena(T.x, T.y, T.r), 'inside arena');
      });
      if (w.phase !== 'intro' && w.phase !== 'playing') break;
    }
    ok(worst <= 0.01, 'level ' + lv + ' penetration ' + worst);
  }
  const w = world(); quiet(w);
  w.bizzy.x = 480; w.bizzy.y = 470; w.setAxis(0, -1); run(w, 1.5);
  near(hyp(w.bizzy.x - 480, w.bizzy.y - 305), 78 + C.bizzyR, 0.05, 'rests on the maker');
  w.bizzy.x = 470; w.bizzy.y = 470; w.setAxis(0, -1); run(w, 3);
  ok(w.bizzy.y < 305, 'slid round the maker (y=' + w.bizzy.y.toFixed(0) + ')');
  w.bizzy.x = 200; w.bizzy.y = 160; w.setAxis(-1, -1); run(w, 2);
  near(w.bizzy.x, A.x + C.bizzyR, 1e-6); near(w.bizzy.y, A.y + C.bizzyR, 1e-6); eq(w.bizzy.vx, 0);
});

test('bizzy: holding a finger behind the maker flies around it', () => {
  const w = world(); quiet(w);
  w.setTarget(480, 140);
  const t = runUntil(w, x => hyp(x.bizzy.x - 480, x.bizzy.y - 140) < C.arriveR + 1, 5);
  ok(t < 2.8, 'reached in ' + t.toFixed(2) + ' s');
  return 'around the maker in ' + t.toFixed(2) + ' s';
});

/* ================================ flakes ================================ */
test('maker flakes: puff up, flutter down with drag + sway, land softly on the planned spot (ARENA, off obstacles)', () => {
  let count = 0, swayMin = 1e9, swayMax = 0, flightMin = 1e9, flightMax = 0, vzWorst = 0, catchWin = 1e9;
  for (let seed = 1; seed <= 40; seed++) {
    const w = world({ seed, level: seed % 4 }); toPlaying(w); quiet(w);
    w._pickups = function () {};                          // Bizzy must not catch them for this test
    w._blowN = 5; w._blow();
    const ev = w.drainEvents(); eq(ev[0].type, 'blow');
    const ns = w.flakes.filter(n => n.src === 'maker');
    eq(ns.length, ev[0].n);
    ok(ns.length >= 3, 'blow made ' + ns.length);
    const track = ns.map(n => ({ n, lands: 0, zs: [n.z], vz: [], dev: 0, t: 0, low: 0, landX: n.landX, landY: n.landY, x0: n.x, y0: n.y }));
    for (const tr of track) { near(tr.n.z, C.spoutZ, 1e-9, 'leaves the spout'); eq(tr.x0, BKF.MAKER.x); }
    for (let i = 0; i < 120 * 5; i++) {
      w.update(C.step);
      for (const e of w.drainEvents()) if (e.type === 'land') { const tr = track.find(t => t.n.id === e.id); tr.lands++; tr.lx = e.x; tr.ly = e.y; tr.t = tr.n.age; }
      for (const tr of track) {
        const n = tr.n;
        if (n.state !== 'fly' && tr.lands) { eq(n.z, 0, 'rests on the floor (no bounce)'); continue; }
        tr.zs.push(n.z); tr.vz.push(n.vz);
        if (n.z < C.catchZ) tr.low += C.step;
        // sway = screen-x deviation from the drag-only drift x0 + Dx·(1 − e^(−kh·t)) / (1 − e^(−kh·T))
        const kh = C.dragXY, fr = (1 - Math.exp(-kh * n.age)) / (1 - Math.exp(-kh * n._T));
        tr.dev = Math.max(tr.dev, Math.abs(n.x - (tr.x0 + (tr.landX - tr.x0) * fr)));
        near(n.y, tr.y0 + (tr.landY - tr.y0) * fr, 1e-6, 'y follows the drag drift');
        ok(n.x >= A.x && n.x <= A.x + A.w && n.y >= A.y && n.y <= A.y + A.h, 'ground point stays in ARENA');
        ok(n.vz >= -C.fallV - 1e-9, 'never faster than terminal speed');
      }
    }
    for (const tr of track) {
      const n = tr.n; count++;
      eq(tr.lands, 1, 'exactly one land event');
      eq(n.state, 'ground'); eq(n.z, 0);
      ok(Math.max.apply(null, tr.zs) > C.spoutZ + 8, 'puffs up out of the spout first');
      near(tr.vz[tr.vz.length - 1], -C.fallV, 3, 'reaches terminal fall speed');
      vzWorst = Math.max(vzWorst, -Math.min.apply(null, tr.vz));
      near(tr.lx, tr.landX, 1e-6, 'lands exactly on the planned x'); near(tr.ly, tr.landY, 1e-6, 'y');
      near(n.x, tr.landX, 1e-6); near(n.y, tr.landY, 1e-6);
      const d = hyp(tr.lx - BKF.MAKER.x, tr.ly - BKF.MAKER.y);
      ok(d >= C.landMin - 1e-6 && d <= C.landMax + 1e-6, 'landing distance ' + d);
      ok(tr.lx >= A.x + C.flakeEdge - 1e-6 && tr.lx <= A.x + A.w - C.flakeEdge + 1e-6 && tr.ly >= C.flakeTop - 1e-6 && tr.ly <= A.y + A.h - C.flakeEdge + 1e-6, 'inside ARENA');
      ok(!insideAny(w, tr.lx, tr.ly, C.flakeObsPad), 'off obstacles');
      ok(tr.dev >= 6 && tr.dev <= C.swayAmp[1] + 0.5, 'sways ' + tr.dev.toFixed(1) + ' px');
      swayMin = Math.min(swayMin, tr.dev); swayMax = Math.max(swayMax, tr.dev);
      flightMin = Math.min(flightMin, tr.t); flightMax = Math.max(flightMax, tr.t);
      catchWin = Math.min(catchWin, tr.low);
      near(n.life - n.age, w.diff.flakeLife - (n.age - tr.t), 0.02, 'melt clock starts at touchdown');
    }
  }
  ok(flightMin > 2 && flightMax < 4, 'flight ' + flightMin.toFixed(2) + '–' + flightMax.toFixed(2) + ' s');
  ok(catchWin > 0.9, 'catchable in the air for ≥ 0.9 s (' + catchWin.toFixed(2) + ')');
  return count + ' flakes, flight ' + flightMin.toFixed(2) + '–' + flightMax.toFixed(2) + ' s, sway ' + swayMin.toFixed(0) + '–' + swayMax.toFixed(0) + ' px, max fall ' + vzWorst.toFixed(1) + ' px/s, air-catch window ≥ ' + catchWin.toFixed(2) + ' s';
});

test('flutter: closed form matches the drag ODE, terminal speed, sway frequency ≈ 0.8 Hz', () => {
  const F = BKF.flutter, V = C.fallV, k = C.dragZ;
  // integrate dvz/dt = −k(vz + V) numerically and compare
  let z = C.spoutZ, vz = 150; const h = 1e-4;
  for (let t = 0; t < 2; t += h) { vz += -k * (vz + V) * h; z += vz * h; }
  near(z, F.fallZ(C.spoutZ, 150, V, k, 2), 0.05, 'z(2 s)'); near(vz, F.fallVz(150, V, k, 2), 0.05, 'vz(2 s)');
  const T = F.fallTime(C.spoutZ, 150, V, k);
  near(F.fallZ(C.spoutZ, 150, V, k, T), 0, 1e-6, 'fallTime is the root');
  ok(V >= 55 && V <= 70, 'terminal fall ' + V);
  // sway frequency from the x zero-crossings of a pop flake (no drift: pure sway)
  const w = world(); toPlaying(w); quiet(w); w._pickups = function () {};
  w._popTimer = 0; w.update(C.step); w._popTimer = 1e9;
  const n = w.flakes[0]; eq(n.src, 'pop'); near(n.z, C.popZ, 1, 'pop flakes appear high');
  const ev = w.drainEvents(); ok(ev.some(e => e.type === 'pop' && e.id === n.id));
  let cross = 0, prev = 0, t0 = null, t1 = null, maxDev = 0, zPrev = n.z, desc = true, landed = false;
  run(w, 3, C.step, () => {
    if (n.state === 'fly') {
      const s = Math.sign(n.x - n.landX); if (prev && s && s !== prev) { cross++; if (t0 === null) t0 = n.age; t1 = n.age; } if (s) prev = s;
      maxDev = Math.max(maxDev, Math.abs(n.x - n.landX));
      if (n.z > zPrev + 1e-9) desc = false; zPrev = n.z;
      eq(n.y, n.landY, 'pop flakes fall straight down (sway in x only)');
    }
  });
  for (const e of w.drainEvents()) if (e.type === 'land' && e.id === n.id) landed = true;
  ok(landed && n.state === 'ground', 'pop flake landed');
  ok(desc, 'only goes down');
  const hz = (cross - 1) / 2 / (t1 - t0);
  ok(hz > 0.6 && hz < 1.0, 'sway ' + hz.toFixed(2) + ' Hz');
  ok(maxDev > 5 && maxDev <= C.swayAmp[1] + 0.01, 'sway amplitude ' + maxDev.toFixed(1));
  return 'sway ' + hz.toFixed(2) + ' Hz, ±' + maxDev.toFixed(1) + ' px';
});

test('catching: in the air below catchZ (air flag), not above; ground flakes melt with a fade {x,y}', () => {
  const w = world(); toPlaying(w); quiet(w); w.goal = 99;
  const T = w.bizzy;
  w._updateFlakes = function () {};                      // freeze flake physics for these checks
  const hi = addFlake(w, T.x, T.y, { z: C.catchZ + 5, state: 'fly' });
  w.update(C.step);
  ok(w.flakes.indexOf(hi) >= 0, 'z ≥ catchZ is not caught');
  hi.z = 40; w.update(C.step);
  let e = w.drainEvents().find(x => x.type === 'flake');
  ok(e && e.id === hi.id && e.air === true, 'air catch'); eq(w.stats.airCatches, 1);
  addFlake(w, T.x, T.y); w.update(C.step);
  e = w.drainEvents().find(x => x.type === 'flake');
  ok(e && e.air === false, 'ground catch'); eq(w.stats.airCatches, 1); eq(w.stats.flakes, 2);
  // pickR: just inside / just outside
  addFlake(w, T.x + C.pickR + 1, T.y); w.update(C.step); eq(w.flakes.length, 1, 'outside pickR');
  delete w._updateFlakes;
  // a real fluttering flake caught on the way down
  w.flakes.length = 0;
  w._popTimer = 0; w.bizzy.x = 300; w.bizzy.y = 470; w.update(C.step); w._popTimer = 1e9;
  const f = w.flakes[0]; w.drainEvents();
  T.x = f.landX; T.y = f.landY;
  w.update(C.step);
  e = w.drainEvents().find(x => x.type === 'flake');
  ok(e && e.air, 'caught a falling pop flake in the air');
  // melting
  const w2 = world(); toPlaying(w2); quiet(w2);
  const m = addFlake(w2, 800, 450, { life: 1 });
  run(w2, 1.1);
  ok(w2.flakes.indexOf(m) < 0);
  const fd = w2.drainEvents().find(x => x.type === 'fade' && x.id === m.id);
  ok(fd && fd.x === 800 && fd.y === 450, 'fade event with x,y');
});

test('scoring: 10 + 2·min(10, combo), chain window, chain reset → comboEnd', () => {
  const w = world({ difficulty: 'normal' }); toPlaying(w); quiet(w);
  w.goal = 99;
  const got = [];
  for (let i = 0; i < 13; i++) {
    addFlake(w, w.bizzy.x, w.bizzy.y); w.update(C.step);
    const e = w.drainEvents().filter(x => x.type === 'flake');
    eq(e.length, 1); got.push(e[0].score);
    eq(e[0].combo, i + 1); eq(e[0].idx, i); ok(!('byCoco' in e[0]), 'no byCoco');
    run(w, 0.3);
    w.drainEvents();
  }
  eq(got.join(), '12,14,16,18,20,22,24,26,28,30,30,30,30');
  eq(w.score, got.reduce((a, b) => a + b, 0), 'first shield is free (no bonus)');
  eq(w.comboWindow, BKF.DIFFICULTY.normal.comboWindow);
  run(w, w.comboWindow + 0.1);
  const ce = w.drainEvents().filter(e => e.type === 'comboEnd');
  eq(ce.length, 1); eq(ce[0].n, 13); eq(w.combo, 0); eq(w.comboT, 0);
  addFlake(w, w.bizzy.x, w.bizzy.y); w.update(C.step);
  eq(w.drainEvents().filter(e => e.type === 'flake')[0].score, 12);
  eq(w.stats.bestCombo, 13); eq(w.got, 14);
  eq(w.bizzy.state, 'happy');
});

/* ================================ shield ================================ */
test('shield: 10th flake blows a bubble; a block keeps hearts + combo, pops it, bounces the jelly', () => {
  const w = world({ difficulty: 'normal' }); toPlaying(w); quiet(w); w.goal = 99;
  feed(w, 9);
  eq(w.toShield, 9); eq(w.bubble.on, false);
  ok(!w.drainEvents().some(e => e.type === 'shieldUp'), 'not yet');
  feed(w, 1);
  let ev = w.drainEvents();
  const up = ev.find(e => e.type === 'shieldUp');
  ok(up && typeof up.x === 'number' && typeof up.y === 'number', 'shieldUp {x,y}');
  ok(w.bubble.on, 'bubble on'); eq(w.toShield, 0); eq(w.stats.shields, 1);
  run(w, 0.5); near(w.bubble.t, 0.5, 0.02, 'bubble.t counts up');
  // a chasing jelly bumps her
  const T = w.bizzy, comboBefore = w.combo, hearts = w.hearts, score = w.score;
  w.comboT = 99;
  const k = w._spawnJelly(); k.x = T.x - 12; k.y = T.y; k.state = 'chase'; k._modeT = 99; k.stateT = 0;
  w.update(C.step);
  ev = w.drainEvents();
  const pop = ev.find(e => e.type === 'shieldPop');
  ok(pop && typeof pop.x === 'number', 'shieldPop {x,y}');
  ok(!ev.some(e => e.type === 'pinch'), 'no pinch'); ok(!ev.some(e => e.type === 'comboEnd'), 'combo kept');
  eq(w.hearts, hearts, 'no heart lost'); eq(w.combo, comboBefore); eq(w.score, score);
  eq(w.bubble.on, false); ok(w.bubble.popT < 0.02, 'popT reset');
  near(w.invulnT, C.shieldInvuln, 0.02, 'short safe time');
  ok(T.state !== 'hurt', 'no hurt state'); ok(T.vx > 100, 'little knock away');
  eq(k.state, 'dizzy'); ok(-k.vx > 250, 'jelly bounced back hard: ' + (-k.vx).toFixed(0));
  eq(w.stats.blocks, 1); eq(w.stats.pinches, 0);
  const kx = k.x; run(w, 0.8); ok(kx - k.x > 40, 'jelly slid back ' + (kx - k.x).toFixed(0) + ' px');
  // no second block / pinch while invulnerable; then unprotected → a real pinch
  w.invulnT = 0; k.state = 'chase'; k._modeT = 99; k.x = T.x - 12; k.y = T.y; w.update(C.step);
  ev = w.drainEvents();
  ok(ev.some(e => e.type === 'pinch'), 'without a bubble it is a pinch'); eq(w.hearts, hearts - 1);
});

test('shield: 10th flake with a bubble up gives +25; bubble persists across zones; reset clears it', () => {
  const w = world({ difficulty: 'easy' }); toPlaying(w); quiet(w); w.goal = 99;
  feed(w, 10); ok(w.bubble.on); w.drainEvents();
  feed(w, 9); const s0 = w.score; feed(w, 1);
  const ev = w.drainEvents(), b = ev.find(e => e.type === 'shieldBonus'), f = ev.find(e => e.type === 'flake');
  ok(b && b.score === 25 && typeof b.x === 'number', 'shieldBonus {x,y,score}');
  ok(!ev.some(e => e.type === 'shieldUp'), 'no second shieldUp');
  eq(w.score, s0 + f.score + 25); eq(w.stats.shieldBonus, 1); eq(w.stats.shields, 1); eq(w.toShield, 0);
  // persists across zones, and so does the count towards the next one
  feed(w, 3); eq(w.toShield, 3);
  w.got = w.goal - 1; feed(w, 1); eq(w.phase, 'clear');
  runUntil(w, x => x.phase === 'intro' && x.level === 1, 4);
  ok(w.bubble.on, 'bubble kept into the next zone'); eq(w.toShield, 4);
  w.gotoLevel(3); ok(w.bubble.on, 'gotoLevel keeps it too');
  w.reset();
  eq(w.bubble.on, false); eq(w.toShield, 0); eq(w.stats.shields, 0);
});

/* ================================ jellies ================================ */
test('jelly pinch (no shield): heart −1, invulnerability, knock-back, jelly dizzy, chain ends, game over at 0', () => {
  const w = world({ difficulty: 'normal' }); toPlaying(w); quiet(w); w.goal = 99;
  feed(w, 2);
  eq(w.combo, 2); w.drainEvents();
  const T = w.bizzy; T.x = 600; T.y = 450; T.vx = T.vy = 0;
  const k = w._spawnJelly(); k.x = 580; k.y = 450; k.state = 'chase'; k._modeT = 99; k.stateT = 0;
  w.update(C.step);
  const ev = w.drainEvents();
  const p = ev.find(e => e.type === 'pinch');
  ok(p, 'pinch event'); eq(p.hearts, 2); eq(w.hearts, 2);
  ok(ev.some(e => e.type === 'comboEnd' && e.n === 2), 'chain ended'); eq(w.combo, 0);
  near(w.invulnT, C.invulnTime, 0.02); eq(T.state, 'hurt'); eq(k.state, 'dizzy');
  ok(T.vx > 200, 'knocked away from the jelly');
  const x0 = T.x; run(w, 0.8);
  ok(T.x - x0 > 25 && T.x - x0 < 70, 'knock-back slide with friction: ' + (T.x - x0).toFixed(1));
  near(hyp(T.vx, T.vy), 0, 1e-6, 'friction stopped her');
  ok(T.z > 15, 'still hovering while dizzy');
  k.state = 'chase'; k.x = T.x - 10; k.y = T.y; w.update(C.step);
  eq(w.hearts, 2, 'safe while invulnerable');
  ok(hyp(k.x - T.x, k.y - T.y) >= T.r + k.r - 0.01, 'jelly nudged out, no overlap');
  k.state = 'dizzy'; k.stateT = -99; run(w, C.invulnTime); eq(w.invulnT, 0);
  eq(w.stats.pinches, 1);
  w.hearts = 1; w.drainEvents(); k.state = 'chase'; k._modeT = 99; k.x = T.x + 10; k.y = T.y; w.update(C.step);
  eq(w.phase, 'over'); eq(w.hearts, 0); eq(T.state, 'sleep');
  const go = w.drainEvents().find(e => e.type === 'gameOver'); ok(go && go.score === w.score);
  run(w, 0.5); w.setAxis(1, 0); const xs = T.x; run(w, 1); near(T.x, xs, 1e-6, 'no input once over (after the knock-back slide)');
  run(w, 2); ok(T.z < 1, 'settled down for her nap: z ' + T.z.toFixed(2)); near(T.bank, 0, 0.01);
});

test('jellies: enter from the edge, mix chase and wander, slide round obstacles, keep apart, stay slow, wobble', () => {
  const counts = { enter: 0, chase: 0, wander: 0, dizzy: 0 };
  let minSep = 1e9, worst = 0, sqMin = 0, sqMax = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const w = world({ seed, difficulty: 'hard', level: 3 });
    const bot = new BKF.Bot(w, { skill: 0.6, seed });
    const ins = [];
    for (let i = 0; i < 60 * 60 && w.phase !== 'over'; i++) {
      bot.step(DT); w.update(DT);
      for (const e of w.drainEvents()) if (e.type === 'jellyIn') ins.push(e.id);
      for (const k of w.jellies) {
        ok(k.state in counts, 'state ' + k.state);
        counts[k.state]++;
        sqMin = Math.min(sqMin, k.squash); sqMax = Math.max(sqMax, k.squash);
        ok(k.squash >= -1 && k.squash <= 1, 'squash bounded');
        for (const o of w.obstacles) worst = Math.max(worst, o.r + k.r - hyp(k.x - o.cx, k.y - o.cy));
        ok(inArena(k.x, k.y, k.r), 'jelly inside arena');
        ok(hyp(k.vx, k.vy) <= Math.max(C.jellyKnock, C.shieldJellyKnock, w.jellySpeed) + 1e-6, 'speed cap');
        if (k.state === 'chase' || k.state === 'wander') ok(hyp(k.vx, k.vy) <= w.jellySpeed + 1e-6, 'moving jelly ≤ jellySpeed');
        for (const j of w.jellies) if (j !== k) minSep = Math.min(minSep, hyp(j.x - k.x, j.y - k.y));
      }
      if (w.level > 3) break;
    }
    ok(ins.length >= 2, 'jellyIn events');
  }
  ok(worst <= 0.01, 'never inside a collider (' + worst + ')');
  ok(minSep >= 2 * C.jellyR - 3, 'jellies keep apart (' + minSep.toFixed(1) + ')');
  ok(counts.chase > 0 && counts.wander > 0 && counts.enter > 0, 'mix of moods ' + JSON.stringify(counts));
  ok(counts.chase > counts.wander * 0.8, 'hard jellies chase more than they wander');
  ok(sqMin < -0.2 && sqMax > 0.2, 'they wobble both ways: ' + sqMin.toFixed(2) + '…' + sqMax.toFixed(2));
  const e = world({ difficulty: 'easy' });
  eq(e.jellySpeed, BKF.DIFFICULTY.easy.jellySpeed[0]); eq(e.diff.speed, 230); eq(e.diff.jellies[0], 1); eq(e.goal, 12);
  return JSON.stringify(counts) + ', squash ' + sqMin.toFixed(2) + '…' + sqMax.toFixed(2);
});

test('jelly squash: damped spring — hops keep it jiggling while moving, it settles when the jelly rests', () => {
  const w = world({ difficulty: 'normal' }); toPlaying(w); quiet(w); w.invulnT = 1e9;
  w.bizzy.x = 880; w.bizzy.y = 470;
  const k = w._spawnJelly(); k.x = 120; k.y = 470; k.state = 'chase'; k._modeT = 1e9;
  let lo = 0, hi = 0, flips = 0, prev = 0;
  run(w, 4, C.step, () => { lo = Math.min(lo, k.squash); hi = Math.max(hi, k.squash); const s = Math.sign(k.squash); if (prev && s && s !== prev) flips++; if (s) prev = s; });
  ok(hi - lo > 0.4 && hi <= 1 && lo >= -1, 'jiggles while moving: ' + lo.toFixed(2) + '…' + hi.toFixed(2));
  ok(flips >= 6, 'oscillates (' + flips + ' sign flips in 4 s)');
  // stop it: dizzy with no velocity → the wobble rings down
  k.state = 'dizzy'; k.stateT = -99; k.vx = k.vy = 0; k._sv = 0; k.squash = 0.8;
  w._pinches = function () {};
  let peak2 = 0;
  run(w, 0.6); run(w, 1.4, C.step, () => { peak2 = Math.max(peak2, Math.abs(k.squash)); });
  ok(peak2 < 0.15, 'rings down: ' + peak2.toFixed(3));
});

test('jellies: a chasing jelly goes round the maker to reach Bizzy', () => {
  const w = world({ difficulty: 'normal' }); toPlaying(w); quiet(w);
  w.invulnT = 1e9;
  w.bizzy.x = 480; w.bizzy.y = 470;
  const k = w._spawnJelly(); k.x = 480; k.y = 140; k.state = 'chase'; k._modeT = 1e9; k.stateT = 0;
  let lateral = 0, minD = 1e9, t = 0;
  while (t < 12) {
    w.update(DT); t += DT;
    minD = Math.min(minD, hyp(k.x - w.bizzy.x, k.y - w.bizzy.y));
    lateral = Math.max(lateral, Math.abs(k.x - 480));
    if (minD < 40) break;
  }
  ok(minD < 40, 'reached Bizzy (closest ' + minD.toFixed(0) + ')');
  ok(lateral > 78, 'went around the maker');
  return 'took ' + t.toFixed(1) + ' s';
});

/* ================================ levels ================================ */
test('level clear: +50 / +100 perfect, clear phase, then the next zone', () => {
  const w = world(); toPlaying(w); quiet(w);
  w.got = w.goal - 1; const s0 = w.score;
  addFlake(w, w.bizzy.x, w.bizzy.y); w.update(C.step);
  let ev = w.drainEvents();
  const lc = ev.find(e => e.type === 'levelClear');
  ok(lc && lc.perfect === true && lc.bonus === 100 && lc.level === 0, JSON.stringify(lc));
  eq(w.score, s0 + 12 + 100); eq(w.phase, 'clear');
  eq(w.stats.levelsCleared, 1); eq(w.stats.perfectLevels, 1);
  addFlake(w, 300, 200);
  run(w, 1.5);
  eq(w.flakes.length, 0, 'leftover flakes flew to Bizzy');
  eq(w.bizzy.state, 'happy');
  run(w, C.clearTime - 1.5 + 0.05);
  ev = w.drainEvents();
  const lu = ev.find(e => e.type === 'levelUp'), it = ev.find(e => e.type === 'intro');
  ok(lu && lu.level === 1 && lu.zone === 1, 'levelUp'); ok(it && it.zone === 1, 'intro');
  eq(w.phase, 'intro'); eq(w.zone, 1); eq(w.got, 0); eq(w.goal, BKF.DIFFICULTY.easy.goal[1]);
  eq(w.obstacles.length, BKF.LEVELS[1].props.length + 1);
  toPlaying(w); quiet(w);
  const k = w._spawnJelly(); k.x = w.bizzy.x + 10; k.y = w.bizzy.y; k.state = 'chase'; k._modeT = 99;
  w.update(C.step); eq(w.hearts, BKF.DIFFICULTY.easy.hearts - 1);
  w.got = w.goal - 1; w.bizzy.state = 'idle';
  addFlake(w, w.bizzy.x, w.bizzy.y); w.update(C.step);
  const lc2 = w.drainEvents().find(e => e.type === 'levelClear');
  ok(lc2 && lc2.perfect === false && lc2.bonus === 50);
});

test('zones and loops: jellies, speed and song grow; loop scaling capped', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const D = BKF.DIFFICULTY[d];
    for (let s = 1; s < 4; s++) {
      ok(D.jellies[s] >= D.jellies[s - 1] && D.jellySpeed[s] > D.jellySpeed[s - 1] && D.goal[s] > D.goal[s - 1], d + ' grows ' + s);
    }
    for (const v of D.jellySpeed) ok(v <= C.jellyCapFrac * D.speed, 'jellies slower than half of Bizzy');
  }
  eq(BKF.DIFFICULTY.easy.hearts, 5); eq(BKF.DIFFICULTY.normal.hearts, 3); eq(BKF.DIFFICULTY.hard.hearts, 3);
  const w = world({ difficulty: 'normal' });
  w.gotoLevel(4); eq(w.zone, 0); eq(w.loop, 1); eq(w.goal, BKF.DIFFICULTY.normal.goal[0] + 2);
  near(w.jellySpeed, BKF.DIFFICULTY.normal.jellySpeed[0] * 1.1, 1e-9);
  w.gotoLevel(40); near(w.jellySpeed, Math.min(BKF.DIFFICULTY.normal.jellySpeed[0] * 1.35, C.jellyCapFrac * 230), 1e-9, 'capped at ×1.35');
  ok(w.jellySpeed <= 0.5 * w.diff.speed + 1e-9, 'always ≤ half Bizzy speed');
  const ev = w.drainEvents().filter(e => e.type === 'intro'); eq(ev[ev.length - 1].level, 40);
});

/* ================================ spawning ================================ */
test('spawning: pop-ups never in obstacles / HUD / near Bizzy; never more than needed + 4', () => {
  let pops = 0, blows = 0, rumbles = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const w = world({ seed, difficulty: seed % 2 ? 'normal' : 'hard' }), bot = new BKF.Bot(w, { skill: 0.9, seed });
    let rumbleAt = -1;
    for (let i = 0; i < 60 * 120 && w.phase !== 'over'; i++) {
      bot.step(DT); w.update(DT);
      for (const e of w.drainEvents()) {
        if (e.type === 'pop') {
          pops++;
          ok(!insideAny(w, e.x, e.y, C.flakeFromObstacle * 0.6 - 0.5), 'pop clear of obstacles');
          ok(e.y >= C.flakeTop && e.x >= A.x + C.flakeEdge && e.x <= A.x + A.w - C.flakeEdge && e.y <= A.y + A.h - C.flakeEdge, 'pop in play rect');
          ok(hyp(e.x - w.bizzy.x, e.y - w.bizzy.y) >= C.flakeFromBizzy * 0.6 - 1, 'not under Bizzy');
          for (const k of w.jellies) ok(hyp(e.x - k.x, e.y - k.y) >= C.flakeFromJelly * 0.6 - 1, 'not on a jelly');
        }
        if (e.type === 'rumble') { rumbles++; rumbleAt = w.t; }
        if (e.type === 'blow') { blows++; near(w.t - rumbleAt, C.rumbleTime, 0.02, 'rumble lasts'); ok(e.n >= 0 && e.n <= 5); }
      }
      if (w.phase === 'playing') {
        ok(w.flakes.length <= w.goal - w.got + C.extraFlakes, 'flake cap');
        ok(w.flakes.filter(n => n.src === 'pop').length <= w.diff.flakesOnField, 'pop cap');
      }
      if (w.honey) ok(w.hearts < w.maxHearts || w.honey.age > 0, 'honey only when hurt');
    }
  }
  ok(pops > 150 && blows > 20 && rumbles >= blows, pops + ' pops, ' + blows + ' blows');
  return pops + ' pops, ' + blows + ' blows';
});

test('honey: appears only with a heart missing, restores one', () => {
  const w = world({ difficulty: 'normal' }); toPlaying(w);
  w._honeyT = 0; w.update(C.step);
  eq(w.honey, null, 'full hearts → no honey');
  w.hearts = 2; w._honeyT = 0; w.update(C.step);
  ok(w.honey, 'honey popped');
  const ev = w.drainEvents().find(e => e.type === 'honeyPop'); ok(ev);
  run(w, 0.6); eq(w.honey.z, 0);
  w.bizzy.x = w.honey.x; w.bizzy.y = w.honey.y; w.update(C.step);
  eq(w.hearts, 3); eq(w.honey, null); eq(w.stats.honeys, 1);
  ok(w.drainEvents().some(e => e.type === 'honey' && e.hearts === 3));
});

/* ================================ weather ================================ */
const SPRITES = ['mote', 'steam', 'mist', 'snowflake', 'glint', 'smoke', 'dust', 'sparkle', 'spark', 'ripple', 'droplet', 'confetti'];
test('weather: every zone sparse and bounded (≤ 260) even under heavy bursts; sprites and layers valid', () => {
  const info = [];
  for (let s = 0; s < 4; s++) {
    const wx = new BKF.Weather({ width: 960, height: 540, seed: s + 1 });
    wx.setLevel(s, { instant: true });
    let maxN = 0, maxAmb = 0, smoke = 0;
    for (let i = 0; i < 60 * 60; i++) {
      wx.update(DT);
      if (i % 30 === 0) { wx.burst('confetti', 480, 300, 70); wx.burst('sparkle', 300, 300); wx.burst('spark', 600, 200); wx.burst('stars', 480, 400); wx.burst('drops', 200, 300); wx.burst('bubble', 700, 300); }
      if (i % 15 === 0) { wx.dust(400, 450); wx.ripple(500, 400); wx.melt(300, 420); }
      maxN = Math.max(maxN, wx.particles.length);
      let amb = 0;
      for (const p of wx.particles) {
        ok(SPRITES.indexOf(p.sprite) >= 0, 'sprite ' + p.sprite);
        ok(['ground', 'air', 'front'].indexOf(p.layer) >= 0, 'layer ' + p.layer);
        ok(Math.abs(p.flipX) >= 0.2 - 1e-9 && Math.abs(p.flipX) <= 1 + 1e-9, 'flipX');
        ok(p.alpha >= 0 && p.alpha <= 1 + 1e-9 && p.size > 0 && isFinite(p.x) && isFinite(p.y) && isFinite(p.rot), 'finite');
        if (p.sprite === 'confetti') ok(typeof p.color === 'string');
        if (p.ambient) amb++;
        if (p.fx === 'smoke') smoke++;
        if (p.fx === 'dust' || p.fx === 'ripple') eq(p.layer, 'ground');
      }
      maxAmb = Math.max(maxAmb, amb);
    }
    ok(maxN <= 260, 'cap: ' + maxN);
    ok(maxAmb >= 10 && maxAmb <= 45, 'sparse ambience: ' + maxAmb);
    ok(smoke > 0, 'spout puffs');
    info.push(BKF.ZONES[s] + ' ' + maxAmb);
  }
  // each zone has its own look
  const want = [['mote', 'steam'], ['mist', 'glint'], ['snowflake'], ['snowflake', 'glint']];
  for (let s = 0; s < 4; s++) {
    const wx = new BKF.Weather({ seed: 7, zone: s });
    for (let i = 0; i < 60 * 8; i++) wx.update(DT);
    const have = new Set(wx.particles.filter(p => p.ambient).map(p => p.sprite));
    for (const sp of want[s]) ok(have.has(sp), BKF.ZONES[s] + ' has ' + sp);
    for (const old of ['blossom', 'butterfly', 'leaf', 'sunmote']) ok(!have.has(old), 'no ' + old);
  }
  const wx = new BKF.Weather({ seed: 3 });
  for (let i = 0; i < 600; i++) wx.update(DT);
  ok(wx.particles.length < 40, 'quiet counter ' + wx.particles.length);
  wx.setLevel(3);
  for (let i = 0; i < 60 * 4; i++) wx.update(DT);
  ok(!wx.particles.some(p => p.sprite === 'mote' || p.sprite === 'steam'), 'counter ambience gone after the fade');
  ok(wx.particles.filter(p => p.sprite === 'snowflake').length > 10, 'snow arrived');
  return info.join(', ');
});

test('weather: believable motion — steam rises/spreads/fades, mist low and slow, snow depth layers, glints twinkle', () => {
  // steam
  const c = new BKF.Weather({ seed: 2, zone: 0 });
  const st = c._spawnAmbient(1, false, true);
  const y0 = st.y, s0 = st.size; let amax = 0, aEnd = 1, maxRise = 0;
  while (c.particles.indexOf(st) >= 0) { c.update(DT); amax = Math.max(amax, st.alpha); maxRise = Math.max(maxRise, y0 - st.y); if (st.age > st.life - 0.2) aEnd = Math.min(aEnd, st.alpha); }
  ok(maxRise > 90 && maxRise < 220, 'steam rises ' + maxRise.toFixed(0) + ' px');
  ok(st.size > s0 * 1.8, 'and spreads'); ok(amax > 0.1 && aEnd < 0.05, 'and fades');
  // mist
  const f = new BKF.Weather({ seed: 2, zone: 1 });
  for (let i = 0; i < 60 * 5; i++) f.update(DT);
  const mist = f.particles.filter(p => p.sprite === 'mist');
  ok(mist.length >= 4, 'mist count');
  for (const p of mist) { ok(p.y > 540 * 0.6, 'low near the floor'); ok(Math.abs(p.vx) <= 16, 'slow'); eq(p.layer, 'ground'); ok(p.alpha <= 0.27, 'faint'); }
  // snow: farther layer smaller, slower, dimmer
  const z = new BKF.Weather({ seed: 2, zone: 3 });
  const L = [0, 1, 2].map(ei => z.particles.filter(p => p.ambient && p.ei === ei));
  const avg = (a, k) => a.reduce((s, p) => s + p[k], 0) / a.length;
  ok(avg(L[0], 'size') < avg(L[1], 'size') && avg(L[1], 'size') < avg(L[2], 'size'), 'size by depth');
  ok(avg(L[0], 'vy') < avg(L[1], 'vy') && avg(L[1], 'vy') < avg(L[2], 'vy'), 'speed by depth');
  ok(avg(L[0], 'a0') < avg(L[1], 'a0') && avg(L[1], 'a0') < avg(L[2], 'a0'), 'alpha by depth');
  const sn = L[2][0], x0 = sn.x0; let dxMax = 0;
  for (let i = 0; i < 120; i++) { z.update(DT); dxMax = Math.max(dxMax, Math.abs(sn.x - sn.x0)); }
  ok(dxMax > 3 && dxMax <= 12.01, 'snow sways ' + dxMax.toFixed(1)); ok(x0 !== sn.x0, 'wind drift');
  // glints twinkle: alpha goes to ~0 and back up
  const g = z.particles.find(p => p.sprite === 'glint'); let gmin = 1, gmax = 0;
  for (let i = 0; i < 120 && z.particles.indexOf(g) >= 0; i++) { z.update(DT); if (g.age > 0.6 && g.age < g.life - 0.6) { gmin = Math.min(gmin, g.alpha); gmax = Math.max(gmax, g.alpha); } }
  ok(gmax - gmin > 0.3 || g.life < 1.5, 'glint twinkles ' + gmin.toFixed(2) + '…' + gmax.toFixed(2));
  // melt: 2–3 droplets on the ground layer that fall back + one ripple; bubble: a ring flung outward that falls
  const m = new BKF.Weather({ seed: 4, autoSmoke: false, zone: 2 });
  const before = m.particles.length; m.melt(400, 400);
  const add = m.particles.slice(before), drops = add.filter(p => p.sprite === 'droplet');
  ok(drops.length >= 2 && drops.length <= 3, 'melt drops ' + drops.length); ok(add.some(p => p.sprite === 'ripple' && p.layer === 'ground'), 'melt ripple');
  for (const d of drops) eq(d.layer, 'ground');
  for (let i = 0; i < 60; i++) m.update(DT);
  ok(!m.particles.some(p => drops.indexOf(p) >= 0), 'melt drops soak in within 1 s');
  const b0 = m.particles.length; m.burst('bubble', 480, 300);
  const ring = m.particles.slice(b0).filter(p => p.sprite === 'droplet');
  ok(ring.length >= 10, 'bubble ring ' + ring.length);
  const angles = ring.map(p => Math.atan2(p.y - 300, p.x - 480)), quads = new Set(angles.map(a => Math.floor((a + Math.PI) / (Math.PI / 2))));
  eq(quads.size, 4, 'all around');
  const r0 = ring.map(p => hyp(p.x - 480, p.y - 300)), vy0 = ring.map(p => p.vy);
  for (let i = 0; i < 20; i++) m.update(DT);
  ring.forEach((p, i) => { ok(hyp(p.x - 480, p.y - 300) > r0[i], 'flung outward'); ok(p.vy > vy0[i], 'gravity pulls it down'); });
  ok(m.particles.slice(b0).some(p => p.sprite === 'sparkle'), 'with sparkles');
});

test('weather: deterministic from the seed', () => {
  const a = new BKF.Weather({ seed: 9 }), b = new BKF.Weather({ seed: 9 });
  for (let i = 0; i < 300; i++) { a.update(DT); b.update(DT); if (i === 100) { a.burst('confetti', 1, 2, 30); b.burst('confetti', 1, 2, 30); a.burst('bubble', 5, 5); b.burst('bubble', 5, 5); a.melt(9, 9); b.melt(9, 9); } }
  eq(JSON.stringify(a.particles), JSON.stringify(b.particles));
});

/* ================================ bot ================================ */
test('bot: skill 1 clears the first loop (4 zones) on Normal in most seeds', () => {
  let wins = 0; const times = [];
  for (let seed = 1; seed <= 10; seed++) {
    const w = world({ seed, difficulty: 'normal' }), bot = new BKF.Bot(w, { skill: 1, seed });
    let t = 0;
    while (t < 500 && w.phase !== 'over' && w.level < 4) { bot.step(DT); w.update(DT); w.drainEvents(); t += DT; }
    if (w.level >= 4) { wins++; times.push(t); }
  }
  ok(wins >= 8, 'wins ' + wins + '/10');
  return wins + '/10, loop in ' + (times.reduce((a, b) => a + b, 0) / times.length).toFixed(0) + ' s avg';
});

test('bot: title skill 0.8 survives a while; skill 0 is clearly worse at dodging', () => {
  let survived = 0, pinch0 = 0, pinch8 = 0;
  for (let seed = 1; seed <= 8; seed++) {
    const w = world({ seed: seed + 99, difficulty: 'normal' }), bot = new BKF.Bot(w, { skill: 0.8, seed: 3 });
    for (let i = 0; i < 60 * 70 && w.phase !== 'over'; i++) { bot.step(DT); w.update(DT); w.drainEvents(); }
    if (w.phase !== 'over') survived++;
    for (const [skill, add] of [[0, n => { pinch0 += n; }], [0.8, n => { pinch8 += n; }]]) {
      const v = world({ seed: seed + 99, difficulty: 'hard', level: 2 }), b = new BKF.Bot(v, { skill, seed: 3 });
      for (let i = 0; i < 60 * 40 && v.phase !== 'over'; i++) { b.step(DT); v.update(DT); v.drainEvents(); }
      add(v.stats.pinches);
    }
  }
  ok(survived >= 7, 'survived 70 s: ' + survived + '/8');
  ok(pinch0 > pinch8, 'skill 0 pinched more (' + pinch0 + ' vs ' + pinch8 + ')');
  return survived + '/8 survived 70 s on Normal; hard-freezer pinches: skill 0 = ' + pinch0 + ', skill 0.8 = ' + pinch8;
});

/* A "typical small kid" model: sloppy skill-0 aim, only touching the screen 2 s out of every 4.5 s. */
test('pacing: Easy Countertop is never lost by a jelly-ignoring small kid; perfect bot faster', () => {
  const kid = [], pro = [];
  let kidLost = 0;
  for (let seed = 1; seed <= 8; seed++) {
    const w = world({ seed, difficulty: 'easy' }), bot = new BKF.Bot(w, { skill: 0, seed });
    let t = 0;
    while (t < 300 && w.phase !== 'clear' && w.phase !== 'over') {
      if ((t % 4.5) < 2) bot.step(DT); else w.clearTarget();
      w.update(DT); w.drainEvents(); t += DT;
    }
    if (w.phase === 'over') kidLost++;
    kid.push(t);
    const w2 = world({ seed, difficulty: 'easy' }), b2 = new BKF.Bot(w2, { skill: 1, seed });
    let t2 = 0; while (t2 < 300 && w2.phase !== 'clear') { b2.step(DT); w2.update(DT); w2.drainEvents(); t2 += DT; }
    pro.push(t2);
  }
  kid.sort((a, b) => a - b); pro.sort((a, b) => a - b);
  const km = kid[kid.length >> 1], pm = pro[pro.length >> 1];
  eq(kidLost, 0, 'a small kid never loses Easy Countertop');
  ok(km >= 20 && km <= 100, 'kid median ' + km.toFixed(0) + ' s');
  ok(pm < km, 'pro faster');
  return 'kid median ' + km.toFixed(0) + ' s (' + kid[0].toFixed(0) + '–' + kid[kid.length - 1].toFixed(0) + '), perfect bot ' + pm.toFixed(0) + ' s';
});

/* ================================ performance ================================ */
test('performance: 10 simulated minutes (world + bot + weather) in ~2 s', () => {
  const w = world({ seed: 5, difficulty: 'hard' }), bot = new BKF.Bot(w, { skill: 0.8, seed: 2 });
  const wx = new BKF.Weather({ seed: 1 });
  const t0 = Date.now();
  for (let i = 0; i < 60 * 600; i++) {
    bot.step(DT); w.update(DT); wx.update(DT);
    for (const e of w.drainEvents()) {
      if (e.type === 'flake') wx.burst('sparkle', e.x, e.y, 8);
      if (e.type === 'step') wx.dust(e.x, e.y);
      if (e.type === 'fade') wx.melt(e.x, e.y);
      if (e.type === 'shieldPop') wx.burst('bubble', e.x, e.y);
      if (e.type === 'levelUp') wx.setLevel(e.zone);
    }
    if (w.phase === 'over') { w.reset(); }
  }
  const ms = Date.now() - t0;
  ok(ms < 4000, ms + ' ms');
  return ms + ' ms';
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
