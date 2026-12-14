#!/usr/bin/env node
// Dango's Lucky Oasis — unit tests for rng.js, world.js, weather.js, bot.js (no DOM).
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
  return ctx.POM;
}
const POM = load();
const C = POM.CONFIG, A = POM.ARENA;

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
function world(o) { return new POM.World(Object.assign({ seed: 42, difficulty: 'easy' }, o || {})); }
function run(w, secs, dt, onStep) { dt = dt || DT; const n = Math.round(secs / dt); for (let i = 0; i < n; i++) { w.update(dt); if (onStep && onStep(w) === false) return; } }
function runUntil(w, pred, maxT, dt) { dt = dt || DT; let t = 0; while (!pred(w)) { w.update(dt); t += dt; if (t > maxT) throw new Error('timeout waiting'); } return t; }
function toPlaying(w) { runUntil(w, x => x.phase === 'playing', 5); w.drainEvents(); }
/* Silence every spawner so a test controls the field. */
function quiet(w) { w._popTimer = 1e9; w.maker.next = 1e9; w._tumblesLeft = 0; w._melonT = 1e9; }
function addCoin(w, x, y, extra) {
  const n = Object.assign({ id: ++w._nid, kind: 1, x, y, z: 0, vx: 0, vy: 0, vz: 0, prevX: x, prevY: y, prevZ: 0, spin: 0, prevSpin: 0, wob: 0, bounces: 0, _gt: 9,
    state: 'ground', age: 0, life: 99, src: 'pop', landX: x, landY: y }, extra || {});
  w.coins.push(n); return n;
}
/* Catch `n` coins right under Dango, one per step. */
function feed(w, n) { for (let i = 0; i < n; i++) { addCoin(w, w.dango.x, w.dango.y); w.update(C.step); } }
function insideAny(w, x, y, r, tol) {
  for (const o of w.obstacles) if (hyp(x - o.cx, y - o.cy) < o.r + r - (tol || 0.01)) return o;
  return null;
}
function inArena(x, y, r) { return x >= A.x + r - 0.01 && x <= A.x + A.w - r + 0.01 && y >= A.y + r - 0.01 && y <= A.y + A.h - r + 0.01; }
function types(ev) { return ev.map(e => e.type); }

/* ================================ RNG ================================ */
test('rng: deterministic, ranges, fork independent', () => {
  const a = POM.RNG(7), b = new POM.RNG(7);
  for (let i = 0; i < 100; i++) eq(a.next(), b.next());
  const r = POM.RNG(3);
  for (let i = 0; i < 2000; i++) { const x = r.next(); ok(x >= 0 && x < 1); const n = r.int(2, 5); ok(n >= 2 && n <= 5 && n === Math.floor(n)); }
  ok(POM.RNG(3).fork('a').next() !== POM.RNG(3).fork('b').next(), 'forks differ');
});

/* ================================ layout ================================ */
test('levels: 3–5 props per chapter, spacing rules, every part of the floor reachable', () => {
  eq(POM.LEVELS.length, 4);
  eq(POM.ZONES.join(), 'palms,bazaar,dunes,stars');
  const V = POM.MAKER_COLLIDER;
  for (let s = 0; s < 4; s++) {
    const L = POM.LEVELS[s];
    eq(L.zone, POM.ZONES[s]);
    ok(!('season' in L), 'no old season key');
    ok(L.props.length >= 3 && L.props.length <= 5, 'prop count');
    const obs = POM.buildObstacles(s);
    eq(obs[0].kind, 'maker');
    eq(obs.length, L.props.length + 1);
    for (const o of obs.slice(1)) {
      ok(['jar', 'cube', 'bun'].indexOf(o.kind) >= 0, 'prop kind ' + o.kind);
      ok(o.cx - o.r >= A.x + 44 && o.cx + o.r <= A.x + A.w - 44 && o.cy - o.r >= A.y + 44 && o.cy + o.r <= A.y + A.h - 44, s + ' ' + o.kind + ' margin to the arena edge');
      ok(hyp(o.cx - V.x, o.cy - V.y) - V.r >= 110, s + ' ' + o.kind + ' ≥ 110 px from the maker circle');
      ok(hyp(o.x - POM.SPAWN.x, o.y - POM.SPAWN.y) >= 110, 'away from SPAWN');
      if (o.kind === 'jar') ok(o.y >= 190, 'jar top under the HUD');
      for (const p of obs.slice(1)) if (p !== o) ok(hyp(o.x - p.x, o.y - p.y) >= 110, 'props ≥ 110 apart');
    }
    // flood fill on a 6 px grid of Dango centres from SPAWN: every free cell must be reached
    const R = C.dangoR, step = 6, cols = Math.floor((A.w - 2 * R) / step) + 1, rows = Math.floor((A.h - 2 * R) / step) + 1;
    const free = (i, j) => { const x = A.x + R + i * step, y = A.y + R + j * step; return !obs.some(o => hyp(x - o.cx, y - o.cy) < o.r + R); };
    const seen = new Uint8Array(cols * rows);
    const si = Math.round((POM.SPAWN.x - A.x - R) / step), sj = Math.round((POM.SPAWN.y - A.y - R) / step);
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
    const w = world({ seed, difficulty: 'normal' }), bot = new POM.Bot(w, { skill: 0.7, seed: 5 });
    const ev = [];
    for (let i = 0; i < 60 * 90; i++) { bot.step(DT); w.update(DT); ev.push(...w.drainEvents()); }
    return { ev: JSON.stringify(ev), score: w.score, x: w.dango.x, z: w.dango.z, n: ev.length, st: JSON.stringify(w.getState()) };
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
  for (const k of ['t', 'level', 'zone', 'loop', 'phase', 'phaseT', 'score', 'hearts', 'maxHearts', 'got', 'goal', 'combo', 'comboT', 'comboWindow', 'invulnT', 'dango', 'tumbles', 'coins', 'melon', 'maker', 'stats', 'obstacles', 'toMagnet', 'magnet', 'magnetItem', 'magnetEvery']) ok(k in s, 'has ' + k);
  for (const k of ['bubble', 'toShield', 'shieldEvery']) ok(!(k in s), 'no ' + k);
  for (const k of ['x', 'y', 'z', 'prevX', 'prevY', 'prevZ', 'vx', 'vy', 'face', 'bank', 'state', 'stateT', 'walk', 'r']) ok(k in s.dango, 'dango.' + k);
  for (const k of ['on', 'left', 'dur', 't']) ok(k in s.magnet, 'magnet.' + k);
  eq(s.magnet.on, false); eq(s.magnetItem, null); eq(s.magnetEvery, 12); eq(C.magnetEvery, 12);
  for (const k of ['coins', 'makerCoins', 'airCatches', 'pinches', 'melons', 'levelsCleared', 'perfectLevels', 'bestCombo', 'distance', 'magnets', 'magnetCoins', 'magnetsMissed']) ok(k in s.stats, 'stats.' + k);
  for (const k of ['shields', 'blocks', 'shieldBonus']) ok(!(k in s.stats), 'no stats.' + k);
  for (const k of Object.keys(C)) ok(!/^shield/.test(k), 'no CONFIG.' + k);
  for (const k of ['rumbleT', 'next', 'puffT']) ok(k in s.maker);
  ok(s.coins.length > 0, 'coins on the field');
  for (const n of s.coins) for (const k of ['id', 'kind', 'x', 'y', 'z', 'vx', 'vy', 'vz', 'prevX', 'prevY', 'prevZ', 'state', 'age', 'life', 'src', 'spin', 'prevSpin', 'wob', 'bounces', 'landX', 'landY']) ok(k in n, 'coin.' + k);
  const k = w._spawnTumble(); w.update(C.step);
  const ts = w.getState().tumbles.find(x => x.id === k.id);
  for (const f of ['id', 'x', 'y', 'z', 'vx', 'vy', 'vz', 'prevX', 'prevY', 'prevZ', 'state', 'stateT', 'r', 'squash', 'roll', 'prevRoll']) ok(f in ts, 'tumble.' + f);
  w.setAxis(1, 0); w.update(C.step * 2.5);
  ok(w.alpha >= 0 && w.alpha < 1, 'alpha');
  near(w.alpha, 0.5, 1e-6, 'leftover half step');
  ok(w.dango.prevX < w.dango.x, 'prevX is the position at the start of the last step');
  ok(k.prevRoll !== k.roll || k.state === 'enter', 'prevRoll saved');
});
test('intro: banner time, only Dango moves; go after introTime', () => {
  const w = world();
  const ev0 = w.drainEvents();
  eq(ev0[0].type, 'intro'); eq(ev0[0].level, 0); eq(ev0[0].zone, 0);
  w.setAxis(1, 0);
  run(w, 1.0);
  eq(w.phase, 'intro'); eq(w.coins.length, 0); eq(w.tumbles.length, 0);
  ok(w.dango.x > POM.SPAWN.x + 100, 'Dango may fly during the intro');
  const t = runUntil(w, x => x.phase === 'playing', 1);
  near(1.0 + t, C.introTime, 0.03);
  ok(types(w.drainEvents()).indexOf('go') >= 0, 'go event');
});

/* ================================ Dango flight ================================ */
test('dango: accelerates in ~0.13 s, caps at max speed, glides a little longer than the panda on release', () => {
  const w = world(); quiet(w);
  w.dango.x = 300; w.dango.y = 470;
  const sp = w.diff.speed;
  w.setAxis(1, 0);
  w.update(C.step);
  ok(hyp(w.dango.vx, w.dango.vy) < 30, 'not instant: ' + w.dango.vx);
  let t = C.step, maxV = 0;
  while (w.dango.vx < 0.95 * sp) { w.update(C.step); t += C.step; }
  ok(t > 0.09 && t < 0.15, '95 % of max speed after ' + t.toFixed(3) + ' s');
  run(w, 0.4, C.step, x => { maxV = Math.max(maxV, hyp(x.dango.vx, x.dango.vy)); });
  ok(maxV <= sp + 1e-6, 'never above max speed');
  // release: a short glide
  w.setAxis(0, 0);
  const x0 = w.dango.x; let tb = 0;
  w.update(C.step); ok(w.dango.vx > sp * 0.9, 'no instant stop');
  while (w.dango.vx > 0) { w.update(C.step); tb += C.step; }
  const slide = w.dango.x - x0;
  ok(tb > 0.16 && tb < 0.3, 'stops in ' + tb.toFixed(3) + ' s');
  ok(slide > 16 && slide < 40, 'glide ' + slide.toFixed(1) + ' px (panda: 14)');
  // diagonals are not faster
  w.dango.x = 300; w.dango.y = 300; w.dango.vx = w.dango.vy = 0;
  w.setAxis(1, 1); run(w, 0.4);
  near(hyp(w.dango.vx, w.dango.vy), sp, 1, 'diagonal speed');
  // facing follows vx with a dead zone
  w.setAxis(-1, 0); run(w, 0.3); eq(w.dango.face, -1);
  w.setAxis(0, 1); run(w, 0.3); eq(w.dango.face, -1, 'flying straight down keeps the facing');
  return 'accel ' + t.toFixed(3) + ' s, glide ' + tb.toFixed(3) + ' s / ' + slide.toFixed(1) + ' px';
});

test('dango: hovers at hoverZ with a bob, banks into acceleration, flaps faster when moving, dips on a catch', () => {
  const w = world(); toPlaying(w); quiet(w); w.goal = 99;
  const T = w.dango;
  // hover bob: z ∈ hoverZ ± hoverBob, period 1/hoverHz
  let zmin = 1e9, zmax = -1e9, cross = 0, prev = null;
  run(w, 2.5, C.step, x => {
    zmin = Math.min(zmin, x.dango.z); zmax = Math.max(zmax, x.dango.z);
    const s = Math.sign(x.dango.z - C.hoverZ); if (prev !== null && s !== prev && s !== 0) cross++; if (s !== 0) prev = s;
  });
  near(zmax, C.hoverZ + C.hoverBob, 0.3, 'bob top'); near(zmin, C.hoverZ - C.hoverBob, 0.3, 'bob bottom');
  near(cross / 2 / 2.5, C.hoverHz, 0.25, 'bob frequency');
  // bank: accelerating right leans right (+), braking flares back (−), steady flight → ~0; always within ±1
  const flapIdle = (() => { const a = T.walk; run(w, 1, C.step); return T.walk - a; })();
  w.setAxis(1, 0); let bmax = 0;
  run(w, 0.1, C.step, x => { bmax = Math.max(bmax, x.dango.bank); });
  ok(bmax > 0.3, 'leans into the acceleration: ' + bmax.toFixed(2));
  run(w, 0.6);
  ok(Math.abs(T.bank) < 0.05, 'level at cruising speed: ' + T.bank.toFixed(3));
  const flapMove = (() => { const a = T.walk; w.setAxis(T.x > 600 ? -1 : 1, 0); run(w, 1, C.step); return T.walk - a; })();
  ok(flapMove > flapIdle * 1.4, 'flaps faster when moving: ' + flapIdle.toFixed(1) + ' → ' + flapMove.toFixed(1) + ' cycles/s');
  T.x = 300; w.setAxis(1, 0); run(w, 0.8);                 // cruising right …
  w.setAxis(0, 0); let bmin = 0, babs = 0;                  // … then let go: braking flares back (−)
  run(w, 0.3, C.step, x => { bmin = Math.min(bmin, x.dango.bank); babs = Math.max(babs, Math.abs(x.dango.bank)); });
  ok(bmin < -0.2, 'flares back when braking: ' + bmin.toFixed(2)); ok(babs <= 1, 'bounded');
  // dip on a catch: z drops below the normal bob range, then recovers
  run(w, 1);
  let zlow = 1e9;
  addCoin(w, T.x, T.y); w.update(C.step);
  run(w, 0.4, C.step, x => { zlow = Math.min(zlow, x.dango.z); });
  ok(zlow < C.hoverZ - C.hoverBob - 2, 'dips on a catch: ' + zlow.toFixed(1));
  run(w, 1.2); ok(T.z > C.hoverZ - C.hoverBob - 0.5, 'back up');
  return 'z ' + zmin.toFixed(1) + '–' + zmax.toFixed(1) + ', bank +' + bmax.toFixed(2) + '/' + bmin.toFixed(2) + ', catch dip to ' + zlow.toFixed(1);
});

test('dango: arrive at the finger without overshoot (despite the glide); axis wins; wing-beat ticks', () => {
  for (const [x0, x1] of [[200, 600], [700, 160], [480, 520]]) {
    const w = world(); quiet(w);
    w.dango.x = x0; w.dango.y = 470;
    w.setTarget(x1, 470);
    const dir = Math.sign(x1 - x0);
    let over = 0, steps = 0;
    run(w, 3, DT, x => { over = Math.max(over, (x.dango.x - x1) * dir); });
    for (const e of w.drainEvents()) if (e.type === 'step') steps++;
    ok(Math.abs(w.dango.x - x1) <= C.arriveR + 1, 'arrived at ' + w.dango.x);
    ok(over <= 1, 'no overshoot (' + over.toFixed(2) + ' px)');
    near(hyp(w.dango.vx, w.dango.vy), 0, 1e-6, 'at rest');
    eq(w.dango.state, 'idle');
    if (x0 === 200) ok(steps >= 6 && steps <= 12, 'wing-beat ticks every ~0.25 s while moving: ' + steps);
  }
  const w = world(); quiet(w);
  w.dango.x = 600; w.dango.y = 470;
  w.setTarget(100, 470); w.setAxis(0, -1); run(w, 0.4);
  ok(w.dango.y < 440 && Math.abs(w.dango.x - 600) < 8, 'axis wins');
  w.setAxis(0, 0); run(w, 3);
  ok(Math.abs(w.dango.x - 100) < C.arriveR + 1 && Math.abs(w.dango.y - 470) < C.arriveR + 1, 'target resumes when the axis is released');
});

test('dango: slides around obstacles and arena edges, never inside a collider', () => {
  for (let lv = 0; lv < 4; lv++) {
    const w = world({ level: lv, seed: lv + 1 }); quiet(w);
    const r = POM.RNG(lv + 9);
    let worst = 0;
    for (let k = 0; k < 600; k++) {                       // 60 s of random keyboard mashing
      if (k % 6 === 0) w.setAxis(r.range(-1, 1), r.range(-1, 1));
      run(w, 0.1, DT, x => {
        const T = x.dango;
        for (const o of x.obstacles) worst = Math.max(worst, o.r + T.r - hyp(T.x - o.cx, T.y - o.cy));
        ok(inArena(T.x, T.y, T.r), 'inside arena');
      });
      if (w.phase !== 'intro' && w.phase !== 'playing') break;
    }
    ok(worst <= 0.01, 'level ' + lv + ' penetration ' + worst);
  }
  const w = world(); quiet(w);
  w.dango.x = 480; w.dango.y = 470; w.setAxis(0, -1); run(w, 1.5);
  near(hyp(w.dango.x - 480, w.dango.y - 305), 78 + C.dangoR, 0.05, 'rests on the maker');
  w.dango.x = 470; w.dango.y = 470; w.setAxis(0, -1); run(w, 3);
  ok(w.dango.y < 305, 'slid round the maker (y=' + w.dango.y.toFixed(0) + ')');
  w.dango.x = 200; w.dango.y = 160; w.setAxis(-1, -1); run(w, 2);
  near(w.dango.x, A.x + C.dangoR, 1e-6); near(w.dango.y, A.y + C.dangoR, 1e-6); eq(w.dango.vx, 0);
});

test('dango: holding a finger behind the maker flies around it', () => {
  const w = world(); quiet(w);
  w.setTarget(480, 140);
  const t = runUntil(w, x => hyp(x.dango.x - 480, x.dango.y - 140) < C.arriveR + 1, 5);
  ok(t < 2.8, 'reached in ' + t.toFixed(2) + ' s');
  return 'around the maker in ' + t.toFixed(2) + ' s';
});


/* ================================ coins ================================ */
test('maker coins: ballistic arc from the spout, flip in the air, 1–2 decaying bounces, rest on the planned spot, settle wobble', () => {
  let count = 0, fMin = 1e9, fMax = 0, apMin = 1e9, apMax = 0, slideMax = 0, nb = { 1: 0, 2: 0 }, win = 1e9, accWorst = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const w = world({ seed, level: seed % 4 }); toPlaying(w); quiet(w);
    w._pickups = function () {};                          // Dango must not catch them for this test
    w._blowN = 5; w._blow();
    const ev = w.drainEvents(); eq(ev[0].type, 'blow');
    const ns = w.coins.filter(n => n.src === 'maker');
    eq(ns.length, ev[0].n);
    ok(ns.length >= 3, 'blow made ' + ns.length);
    const track = ns.map(n => ({ n, lands: [], bounces: [], zmax: n.z, peaks: [], low: 0, rest: null, landX: n.landX, landY: n.landY, vzPrev: n.vz, spin0: n.spin, wobAt: [] }));
    for (const tr of track) { near(tr.n.z, C.spoutZ, 1e-9, 'leaves the spout'); eq(tr.n.x, POM.MAKER.x); eq(tr.n.y, POM.MAKER.y); }
    for (let i = 0; i < 120 * 4; i++) {
      w.update(C.step);
      for (const e of w.drainEvents()) {
        const tr = track.find(t => t.n.id === e.id); if (!tr) continue;
        if (e.type === 'land') tr.lands.push({ x: e.x, y: e.y, t: tr.n.age });
        if (e.type === 'bounce') tr.bounces.push({ x: e.x, y: e.y });
      }
      for (const tr of track) {
        const n = tr.n;
        ok(n.x >= A.x && n.x <= A.x + A.w && n.y >= A.y && n.y <= A.y + A.h, 'ground point stays in ARENA');
        if (n.state === 'fly') {
          if (!tr.lands.length) tr.zmax = Math.max(tr.zmax, n.z);
          else tr.peaks[n.bounces] = Math.max(tr.peaks[n.bounces] || 0, n.z);
          if (n.z < C.catchZ) tr.low += C.step;
          // gravity + tiny drag: dvz/dt ≈ −coinG − k·vz (checked away from touchdowns)
          if (n.z > 5 && n.prevZ > 5) { const a = (n.vz - tr.vzPrev) / C.step; accWorst = Math.max(accWorst, Math.abs(a + C.coinG + C.coinDrag * n.vz)); }
          ok(Math.abs(n.spin - n.prevSpin) > 0.02, 'flips in the air');
        } else if (n.state === 'ground') {
          if (!tr.rest) tr.rest = { x: n.x, y: n.y, spin: n.spin, age: n.age, life: n.life };
          tr.wobAt.push([n.age - tr.rest.age, n.wob]);
          eq(n.z, 0);
        }
        tr.vzPrev = n.vz;
      }
    }
    for (const tr of track) {
      const n = tr.n; count++;
      eq(tr.lands.length, 1, 'exactly one land event (first touchdown)');
      ok(tr.bounces.length >= 1 && tr.bounces.length <= 2, '1–2 bounces: ' + tr.bounces.length);
      nb[tr.bounces.length]++;
      eq(n.bounces, tr.bounces.length, 'coin.bounces counts them');
      eq(n.state, 'ground');
      near(n.x, tr.landX, 1e-6, 'rests exactly on the planned x'); near(n.y, tr.landY, 1e-6, 'y');
      const L = tr.lands[0], slide = hyp(L.x - tr.landX, L.y - tr.landY);
      ok(slide <= 40, 'first touchdown ' + slide.toFixed(1) + ' px short of the resting spot');
      slideMax = Math.max(slideMax, slide);
      // the touchdown is on the straight line from the maker (no sideways forces)
      const lx = tr.landX - POM.MAKER.x, ly = tr.landY - POM.MAKER.y, cx = L.x - POM.MAKER.x, cy = L.y - POM.MAKER.y;
      near((lx * cy - ly * cx) / hyp(lx, ly), 0, 1e-6, 'straight path');
      const ap = tr.zmax - C.spoutZ; apMin = Math.min(apMin, ap); apMax = Math.max(apMax, ap);
      ok(ap > 25 && ap < 75, 'rises ' + ap.toFixed(1) + ' px above the spout');
      fMin = Math.min(fMin, L.t); fMax = Math.max(fMax, L.t);
      win = Math.min(win, tr.low);
      const d = hyp(tr.landX - POM.MAKER.x, tr.landY - POM.MAKER.y);
      ok(d >= C.landMin - 1e-6 && d <= C.landMax + 1e-6, 'landing distance ' + d);
      ok(tr.landX >= A.x + C.coinEdge - 1e-6 && tr.landX <= A.x + A.w - C.coinEdge + 1e-6 && tr.landY >= C.coinTop - 1e-6 && tr.landY <= A.y + A.h - C.coinEdge + 1e-6, 'inside ARENA');
      ok(!insideAny(w, tr.landX, tr.landY, C.coinObsPad), 'off obstacles');
      ok(!insideAny(w, L.x, L.y, C.coinObsPad * 0.5), 'touchdown off obstacles');
      // bounce peaks decay roughly with restitution² (and below catchZ: catchable all the time)
      ok(tr.peaks[1] > 5 && tr.peaks[1] < C.catchZ, 'first bounce ' + tr.peaks[1].toFixed(1) + ' px (below catchZ: catchable)');
      ok(tr.peaks[1] < (tr.zmax) * C.coinBounce * C.coinBounce * 1.1, 'restitution: bounce ≈ e² × drop height');
      if (tr.peaks[2]) ok(tr.peaks[2] < tr.peaks[1] * 0.25, 'bounces decay ' + tr.peaks[1].toFixed(1) + ' → ' + tr.peaks[2].toFixed(1));
      // flip: lands face up (|cos spin| = 1), then stays still
      near(Math.abs(Math.cos(tr.rest.spin)), 1, 1e-6, 'rests face up');
      eq(n.spin, tr.rest.spin, 'no flip on the ground');
      // settle wobble: 1 → 0 over settleTime, decreasing
      ok(tr.wobAt[0][1] > 0.9, 'wob starts at ~1');
      for (let i = 1; i < tr.wobAt.length; i++) ok(tr.wobAt[i][1] <= tr.wobAt[i - 1][1] + 1e-12, 'wob decays');
      const late = tr.wobAt.find(x => x[0] >= C.settleTime + 0.01); if (late) eq(late[1], 0, 'settled');
      near(tr.rest.life - tr.rest.age, w.diff.coinLife, 0.02, 'sink clock starts at rest');
    }
  }
  ok(fMin > 0.85 && fMax < 1.5, 'flight to touchdown ' + fMin.toFixed(2) + '–' + fMax.toFixed(2) + ' s');
  ok(accWorst < 1, 'gravity + drag: |a + g + k·vz| ≤ ' + accWorst.toFixed(3));
  ok(nb[2] > 0, 'some coins bounce twice');
  return count + ' coins, touchdown ' + fMin.toFixed(2) + '–' + fMax.toFixed(2) + ' s, apex +' + apMin.toFixed(0) + '…' + apMax.toFixed(0) + ' px, bounce slide ≤ ' + slideMax.toFixed(1) + ' px, bounces ' + JSON.stringify(nb) + ', catchable ≥ ' + win.toFixed(2) + ' s';
});

test('pop coins: jump 50–60 px straight up out of the sand, flip, fall back on the spot with a bounce', () => {
  const peaks = [];
  for (let seed = 1; seed <= 12; seed++) {
    const w = world({ seed }); toPlaying(w); quiet(w); w._pickups = function () {};
    w._popTimer = 0; w.update(C.step); w._popTimer = 1e9;
    const n = w.coins[0]; eq(n.src, 'pop');
    const ev = w.drainEvents(); ok(ev.some(e => e.type === 'pop' && e.id === n.id && e.x === n.landX), 'pop event');
    const x0 = n.landX, y0 = n.landY; let zmax = 0, landT = null, bounces = 0;
    run(w, 2.5, C.step, () => {
      if (n.state === 'fly') { eq(n.x, x0, 'straight up (x)'); eq(n.y, y0, 'straight up (y)'); if (landT === null) zmax = Math.max(zmax, n.z); }
      for (const e of w.drainEvents()) { if (e.type === 'land' && e.id === n.id) landT = n.age; if (e.type === 'bounce' && e.id === n.id) bounces++; }
    });
    ok(zmax >= C.popH[0] - 1 && zmax <= C.popH[1] + 1, 'peak ' + zmax.toFixed(1));
    ok(landT > 0.65 && landT < 0.95, 'back down in ' + landT.toFixed(2) + ' s');
    ok(bounces >= 1 && bounces <= 2, 'bounce ' + bounces);
    eq(n.state, 'ground'); near(Math.abs(Math.cos(n.spin)), 1, 1e-6, 'face up');
    peaks.push(zmax);
  }
  return 'peaks ' + Math.min(...peaks).toFixed(1) + '–' + Math.max(...peaks).toFixed(1) + ' px';
});

test('ballistic: closed form matches the ODE with drag; landing time is the root; apex inverse', () => {
  const B = POM.ballistic, g = C.coinG, k = C.coinDrag;
  let z = C.spoutZ, vz = 260; const h = 1e-4;
  for (let t = 0; t < 1 - h / 2; t += h) { const v0 = vz; vz += (-g - k * vz) * h; z += (v0 + vz) / 2 * h; }
  near(z, B.z(C.spoutZ, 260, g, k, 1), 0.05, 'z(1 s)'); near(vz, B.vz(260, g, k, 1), 0.05, 'vz(1 s)');
  const T = B.time(C.spoutZ, 260, g, k);
  near(B.z(C.spoutZ, 260, g, k, T), 0, 1e-6, 'time is the root');
  const v = B.vzFor(55, g, k); near(B.rise(v, g, k), 55, 1e-3, 'vzFor inverts rise');
  ok(v > Math.sqrt(2 * g * 55), 'drag needs a little more launch speed');
  ok(k <= 0.3, 'tiny drag (heavy coin)');
});

test('catching: in the air below catchZ (air flag), not above; ground coins sink with a fade {x,y}', () => {
  const w = world(); toPlaying(w); quiet(w); w.goal = 99;
  const T = w.dango;
  w._updateCoins = function () {};                      // freeze coin physics for these checks
  const hi = addCoin(w, T.x, T.y, { z: C.catchZ + 5, state: 'fly' });
  w.update(C.step);
  ok(w.coins.indexOf(hi) >= 0, 'z ≥ catchZ is not caught');
  hi.z = 40; w.update(C.step);
  let e = w.drainEvents().find(x => x.type === 'coin');
  ok(e && e.id === hi.id && e.air === true && e.magnet === false, 'air catch'); eq(w.stats.airCatches, 1);
  addCoin(w, T.x, T.y); w.update(C.step);
  e = w.drainEvents().find(x => x.type === 'coin');
  ok(e && e.air === false, 'ground catch'); eq(w.stats.airCatches, 1); eq(w.stats.coins, 2);
  addCoin(w, T.x + C.pickR + 1, T.y); w.update(C.step); eq(w.coins.length, 1, 'outside pickR');
  delete w._updateCoins;
  // a real popping coin caught in the air
  w.coins.length = 0;
  w._popTimer = 0; w.dango.x = 300; w.dango.y = 470; w.update(C.step); w._popTimer = 1e9;
  const f = w.coins[0]; w.drainEvents();
  run(w, 0.2);
  T.x = f.landX; T.y = f.landY;
  w.update(C.step);
  e = w.drainEvents().find(x => x.type === 'coin');
  ok(e && e.air, 'caught a popping coin in the air');
  // sinking
  const w2 = world(); toPlaying(w2); quiet(w2);
  const m = addCoin(w2, 800, 450, { life: 1 });
  run(w2, 1.1);
  ok(w2.coins.indexOf(m) < 0);
  const fd = w2.drainEvents().find(x => x.type === 'fade' && x.id === m.id);
  ok(fd && fd.x === 800 && fd.y === 450, 'fade event with x,y');
});
test('scoring: 10 + 2·min(10, combo), chain window, chain reset → comboEnd', () => {
  const w = world({ difficulty: 'normal' }); toPlaying(w); quiet(w);
  w.goal = 99;
  const got = [];
  for (let i = 0; i < 13; i++) {
    addCoin(w, w.dango.x, w.dango.y); w.update(C.step);
    const e = w.drainEvents().filter(x => x.type === 'coin');
    eq(e.length, 1); got.push(e[0].score);
    eq(e[0].combo, i + 1); eq(e[0].idx, i); ok(!('byCoco' in e[0]), 'no byCoco');
    run(w, 0.3);
    w.drainEvents();
  }
  eq(got.join(), '12,14,16,18,20,22,24,26,28,30,30,30,30');
  eq(w.score, got.reduce((a, b) => a + b, 0), 'the 12th coin brings a magnet item, not points');
  eq(w.comboWindow, POM.DIFFICULTY.normal.comboWindow);
  run(w, w.comboWindow + 0.1);
  const ce = w.drainEvents().filter(e => e.type === 'comboEnd');
  eq(ce.length, 1); eq(ce[0].n, 13); eq(w.combo, 0); eq(w.comboT, 0);
  addCoin(w, w.dango.x, w.dango.y); w.update(C.step);
  eq(w.drainEvents().filter(e => e.type === 'coin')[0].score, 12);
  eq(w.stats.bestCombo, 13); eq(w.got, 14);
  eq(w.dango.state, 'happy');
});


/* ================================ magnet (the twist) ================================ */
test('magnet item: every 12th coin; reachable spot 160–320 px from Dango; drops with a bounce, then bobs; one at a time; missed after its life', () => {
  let spots = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const w = world({ seed, difficulty: seed % 2 ? 'normal' : 'easy', level: seed % 4 }); toPlaying(w); quiet(w); w.goal = 99;
    w.dango.x = 200 + 50 * seed; w.dango.y = seed % 3 ? 470 : 160;
    feed(w, 11);
    eq(w.toMagnet, 11); eq(w.magnetItem, null);
    ok(!w.drainEvents().some(e => e.type === 'magnetSpawn'), 'not yet');
    feed(w, 1);
    const sp = w.drainEvents().find(e => e.type === 'magnetSpawn');
    ok(sp && typeof sp.x === 'number' && typeof sp.y === 'number', 'magnetSpawn {x,y}');
    eq(w.toMagnet, 0);
    const it = w.magnetItem; ok(it, 'item'); eq(it.state, 'drop'); eq(it.x, sp.x);
    const d = hyp(it.x - w.dango.x, it.y - w.dango.y);
    ok(d >= C.magnetSpawnMin * 0.75 - 1 && d <= C.magnetSpawnMax * 1.25 + 1, 'distance ' + d.toFixed(0));
    ok(it.x >= A.x + C.magnetEdge - 1e-6 && it.x <= A.x + A.w - C.magnetEdge + 1e-6 && it.y >= C.coinTop - 1e-6 && it.y <= A.y + A.h - C.magnetEdge + 1e-6, 'inside ARENA');
    ok(!insideAny(w, it.x, it.y, C.magnetObsPad), 'off obstacles');
    spots++;
    if (seed === 1) {
      // drop: starts high, one bounce, then hovers 8 ± 4 px
      w.dango.x = it.x < 480 ? 860 : 100; w.dango.y = 470;
      near(it.z, C.magnetDropZ, 2, 'drops in from high');
      let touches = 0, prevZ = it.z, vzPrev = 0, lo = 1e9, hi = 0;
      run(w, 3, C.step, () => {
        if (it.state === 'drop' && it.z === 0 && prevZ > 0) touches++;
        if (it.state === 'ground' && it._gt > 0.8) { lo = Math.min(lo, it.z); hi = Math.max(hi, it.z); }
        prevZ = it.z;
      });
      ok(touches >= 1 && touches <= 2, 'little bounce (' + touches + ' touches)');
      eq(it.state, 'ground');
      ok(lo > C.magnetHover - C.magnetBob - 0.6 && hi < C.magnetHover + C.magnetBob + 0.01 && hi - lo > 4, 'bobs ' + lo.toFixed(1) + '–' + hi.toFixed(1));
      // no stacking: 12 more coins while it waits → no second item, no second spawn event
      feed(w, 12);
      eq(w.magnetItem, it, 'same item'); ok(!w.drainEvents().some(e => e.type === 'magnetSpawn'), 'skipped'); eq(w.toMagnet, 0);
      // missed: it goes after its life (10 s Normal / 14 s Easy)
      const life = w.difficulty === 'easy' ? 14 : 10; eq(it.life, life);
      run(w, life - it.age + 0.05);
      eq(w.magnetItem, null);
      const g = w.drainEvents().find(e => e.type === 'magnetGone');
      ok(g && g.x === it.x && g.y === it.y, 'magnetGone {x,y}'); eq(w.stats.magnetsMissed, 1);
    }
  }
  eq(POM.DIFFICULTY.easy.magnetItemLife, 20); eq(POM.DIFFICULTY.easy.magnetTime, 10);
  eq(C.magnetItemLife, 10); eq(C.magnetTime, 8);
  return spots + ' spawns checked';
});

/* Put Dango at (x, y) with a grabbed magnet. */
function magnetOn(w, x, y) {
  const T = w.dango; T.x = x; T.y = y; T.vx = T.vy = 0;
  w.magnetItem = null; w._spawnMagnetItem(); const it = w.magnetItem;
  it.x = x + 10; it.y = y; it.z = 8; it.state = 'ground';
  w.update(C.step);
  return w.drainEvents();
}

test('magnet on: grab → magnetOn {x,y,dur}; coins in range hop and are pulled in and caught; outside range untouched; off after its time', () => {
  const w = world({ difficulty: 'normal' }); toPlaying(w); quiet(w); w.goal = 99;
  const T = w.dango;
  const ev = magnetOn(w, 480, 460);
  const on = ev.find(e => e.type === 'magnetOn');
  ok(on && typeof on.x === 'number' && on.dur === C.magnetTime, 'magnetOn {x,y,dur}');
  ok(w.magnet.on); near(w.magnet.left, C.magnetTime, 0.02); eq(w.magnet.dur, C.magnetTime); eq(w.magnetItem, null); eq(w.stats.magnets, 1);
  // ground coins around Dango at 100–210 px, one far outside the radius, plus the melon and a tumble
  const near1 = [[600, 460], [300, 440], [480 + 150, 360], [480 - 200, 400], [680, 470]].map(([x, y]) => addCoin(w, x, y));
  const far = addCoin(w, 880, 150);
  w.hearts = 2; w.melon = { x: 380, y: 470, z: 0, vz: 0, prevX: 380, prevY: 470, prevZ: 0, age: 0, life: 99 };
  const k = w._spawnTumble(); k.x = 600; k.y = 380; k.state = 'dizzy'; k.stateT = -99; k.vx = k.vy = 0;
  w.update(C.step);
  for (const n of near1) { eq(n.state, 'pull', 'pulled'); ok(n.vz > 0 || n.z > 0, 'hops up'); }
  eq(far.state, 'ground', 'outside magnetR: not pulled');
  let tCaught = 0, maxZ = 0; const got = [];
  run(w, 3, C.step, x => {
    for (const n of near1) if (x.coins.indexOf(n) >= 0) maxZ = Math.max(maxZ, n.z);
    for (const e of x.drainEvents()) if (e.type === 'coin') { got.push(e); tCaught = x.magnet.t; }
  });
  eq(got.length, near1.length, 'all coins in range caught');
  ok(got.every(e => e.magnet === true), 'coin events flagged magnet'); eq(w.stats.magnetCoins, near1.length);
  ok(tCaught < 2, 'pulled in within ' + tCaught.toFixed(2) + ' s');
  ok(maxZ > 10 && maxZ < 45, 'glide height ' + maxZ.toFixed(1));
  eq(far.state, 'ground'); ok(w.coins.indexOf(far) >= 0, 'far coin still there');
  ok(w.melon && w.melon.x === 380 && w.melon.y === 470, 'melon not pulled');
  ok(hyp(k.vx, k.vy) < 1, 'tumble not pulled');
  eq(w.combo, near1.length, 'magnet catches keep the combo');
  // off after magnetTime
  const left = w.magnet.left;
  run(w, left - 0.1); ok(w.magnet.on, 'still on');
  run(w, 0.2);
  eq(w.magnet.on, false); ok(w.drainEvents().some(e => e.type === 'magnetOff'), 'magnetOff');
  near(w.magnet.t, C.magnetTime, 0.05, 'magnet.t counted the time on');
  // Easy lasts longer
  const e2 = world({ difficulty: 'easy' }); toPlaying(e2); quiet(e2); e2.goal = 99;
  const ev2 = magnetOn(e2, 480, 460); eq(ev2.find(e => e.type === 'magnetOn').dur, 10); near(e2.magnet.left, 10, 0.02);
});

test('magnet pull: flying coins curve in, fast sideways coins never orbit, released coins fall to a safe spot', () => {
  let worstSweep = 0, worstT = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const w = world({ seed, difficulty: 'normal' }); toPlaying(w); quiet(w); w.goal = 99;
    magnetOn(w, 480, 470); ok(w.magnet.on, 'magnet on');
    w._pickups = function () {};
    const r = POM.RNG(seed);
    // a coin at 80–210 px moving sideways at 300 px/s (faster than any splash: a worst case for orbiting)
    const ang = r.range(0, Math.PI * 2), d0 = r.range(80, 210);
    const n = addCoin(w, 480 + Math.cos(ang) * d0, 470 + Math.sin(ang) * d0 * 0.4, { z: 30 });
    w._startPull(n); n.vx = -Math.sin(ang) * 300; n.vy = Math.cos(ang) * 300;
    let sweep = 0, prevA = Math.atan2(n.y - 470, n.x - 480), t = 0, dmin = 1e9;
    while (t < 3) {
      w.update(C.step); t += C.step;
      const a = Math.atan2(n.y - w.dango.y, n.x - w.dango.x); let da = a - prevA;
      while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
      sweep += Math.abs(da); prevA = a;
      const d = hyp(n.x - w.dango.x, n.y - w.dango.y); dmin = Math.min(dmin, d);
      ok(hyp(n.vx, n.vy) <= C.magnetMaxV + 1e-6, 'speed cap');
      if (d < C.pickR * 0.5) break;
    }
    ok(dmin < C.pickR * 0.5, 'reaches Dango (seed ' + seed + ')');
    ok(sweep < Math.PI * 0.75, 'no orbit: swept ' + (sweep * 180 / Math.PI).toFixed(0) + '°');
    worstSweep = Math.max(worstSweep, sweep); worstT = Math.max(worstT, t);
  }
  // a coin flying out of the spout inside the radius curves in (it does not land where it was planned)
  const w = world({ difficulty: 'normal' }); toPlaying(w); quiet(w); w.goal = 99;
  w._blowN = 3; w._blow(); w.drainEvents();
  const c0 = w.coins[0], plan = { x: c0.landX, y: c0.landY };
  magnetOn(w, plan.x, plan.y + 60);
  run(w, 2.5);
  ok(w.coins.indexOf(c0) < 0, 'flying coin pulled in and caught');
  // release: magnet ends while coins are being pulled → they fall to a resting spot inside ARENA, off obstacles
  for (let seed = 1; seed <= 20; seed++) {
    const v = world({ seed, difficulty: 'normal', level: seed % 4 }); toPlaying(v); quiet(v); v.goal = 99;
    magnetOn(v, 480, 470); ok(v.magnet.on);
    v._pickups = function () {};
    const cs = [];
    for (let i = 0; i < 4; i++) { const a = i * 1.6 + seed; cs.push(addCoin(v, 480 + Math.cos(a) * 150, 430 + Math.sin(a) * 60)); }
    run(v, 0.15);
    v.magnet.left = 1e-9; v.update(C.step);
    ok(v.drainEvents().some(e => e.type === 'magnetOff'));
    for (const n of cs) eq(n.state, 'fly', 'released');
    run(v, 2);
    for (const n of cs) {
      eq(n.state, 'ground', 'came down');
      ok(inArena(n.x, n.y, C.coinEdge - 0.01), 'rests in ARENA'); ok(!insideAny(v, n.x, n.y, C.coinObsPad * 0.5 - 0.5), 'off obstacles');
    }
  }
  return 'worst sweep ' + (worstSweep * 180 / Math.PI).toFixed(0) + '°, caught within ' + worstT.toFixed(2) + ' s';
});

test('magnet: a second grab while on extends up to 1.5 × magnetTime', () => {
  const w = world({ difficulty: 'normal' }); toPlaying(w); quiet(w); w.goal = 99;
  magnetOn(w, 480, 460);
  run(w, 3);
  near(w.magnet.left, C.magnetTime - 3, 0.02);
  let ev = magnetOn(w, 480, 460);
  near(w.magnet.left, Math.min(C.magnetTime - 3 + C.magnetTime, 1.5 * C.magnetTime), 0.02, 'capped');
  near(ev.find(e => e.type === 'magnetOn').dur, 1.5 * C.magnetTime, 0.02);
  eq(w.magnet.dur, w.magnet.left, 'meter full again'); eq(w.stats.magnets, 2);
  run(w, 0.5);
  ev = magnetOn(w, 480, 460);
  near(w.magnet.left, 1.5 * C.magnetTime, 0.02, 'still capped');
  ok(w.magnet.t > 3.4, 'magnet.t keeps counting from the first grab');
});

test('magnet: persists across chapters (state, count, a waiting item); reset clears it', () => {
  const w = world({ difficulty: 'easy' }); toPlaying(w); quiet(w);
  magnetOn(w, 480, 460);
  feed(w, 5); eq(w.toMagnet, 5);
  w.got = w.goal - 1; feed(w, 1); eq(w.phase, 'clear');
  const left = w.magnet.left;
  runUntil(w, x => x.phase === 'intro' && x.level === 1, 4);
  ok(w.magnet.on, 'magnet kept into the next chapter'); eq(w.toMagnet, 6);
  near(w.magnet.left, left, 1e-9, 'paused during the page turn');
  w.gotoLevel(3); ok(w.magnet.on, 'gotoLevel keeps it too');
  // an item earned on the chapter's last coin appears in the next chapter at 'go'
  toPlaying(w); quiet(w);
  w.toMagnet = 11; w.got = w.goal - 1; feed(w, 1);
  eq(w.phase, 'clear'); eq(w.magnetItem, null, 'not during the celebration');
  runUntil(w, x => x.phase === 'playing', 6);
  const sp = w.drainEvents().find(e => e.type === 'magnetSpawn');
  ok(sp && w.magnetItem, 'appears at go'); ok(!insideAny(w, w.magnetItem.x, w.magnetItem.y, C.magnetObsPad - 0.5), 'off the new props');
  w.reset();
  eq(w.magnet.on, false); eq(w.magnet.left, 0); eq(w.toMagnet, 0); eq(w.magnetItem, null); eq(w.stats.magnets, 0);
});
/* ================================ tumbles ================================ */
test('tumble bump: heart −1, invulnerability, knock-back, tumble dizzy, chain ends, game over at 0', () => {
  const w = world({ difficulty: 'normal' }); toPlaying(w); quiet(w); w.goal = 99;
  feed(w, 2);
  eq(w.combo, 2); w.drainEvents();
  const T = w.dango; T.x = 600; T.y = 450; T.vx = T.vy = 0;
  const k = w._spawnTumble(); k.x = 580; k.y = 450; k.state = 'chase'; k._modeT = 99; k.stateT = 0;
  w.update(C.step);
  const ev = w.drainEvents();
  const p = ev.find(e => e.type === 'pinch');
  ok(p, 'pinch event'); eq(p.hearts, 2); eq(w.hearts, 2);
  ok(ev.some(e => e.type === 'comboEnd' && e.n === 2), 'chain ended'); eq(w.combo, 0);
  near(w.invulnT, C.invulnTime, 0.02); eq(T.state, 'hurt'); eq(k.state, 'dizzy');
  ok(T.vx > 200, 'knocked away from the tumble');
  const x0 = T.x; run(w, 0.8);
  ok(T.x - x0 > 25 && T.x - x0 < 70, 'knock-back slide with friction: ' + (T.x - x0).toFixed(1));
  near(hyp(T.vx, T.vy), 0, 1e-6, 'friction stopped her');
  ok(T.z > 15, 'still hovering while dizzy');
  k.state = 'chase'; k.x = T.x - 10; k.y = T.y; w.update(C.step);
  eq(w.hearts, 2, 'safe while invulnerable');
  ok(hyp(k.x - T.x, k.y - T.y) >= T.r + k.r - 0.01, 'tumble nudged out, no overlap');
  k.state = 'dizzy'; k.stateT = -99; run(w, C.invulnTime); eq(w.invulnT, 0);
  eq(w.stats.pinches, 1);
  w.hearts = 1; w.drainEvents(); k.state = 'chase'; k._modeT = 99; k.x = T.x + 10; k.y = T.y; w.update(C.step);
  eq(w.phase, 'over'); eq(w.hearts, 0); eq(T.state, 'sleep');
  const go = w.drainEvents().find(e => e.type === 'gameOver'); ok(go && go.score === w.score);
  run(w, 0.5); w.setAxis(1, 0); const xs = T.x; run(w, 1); near(T.x, xs, 1e-6, 'no input once over (after the knock-back slide)');
  run(w, 2); ok(T.z < 1, 'settled down for her nap: z ' + T.z.toFixed(2)); near(T.bank, 0, 0.01);
});

test('tumbles: enter from the edge, mix chase and wander, slide round obstacles, keep apart, stay slow, wobble', () => {
  const counts = { enter: 0, chase: 0, wander: 0, dizzy: 0 };
  let minSep = 1e9, worst = 0, sqMin = 0, sqMax = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const w = world({ seed, difficulty: 'hard', level: 3 });
    const bot = new POM.Bot(w, { skill: 0.6, seed });
    const ins = [];
    for (let i = 0; i < 60 * 60 && w.phase !== 'over'; i++) {
      bot.step(DT); w.update(DT);
      for (const e of w.drainEvents()) if (e.type === 'tumbleIn') ins.push(e.id);
      for (const k of w.tumbles) {
        ok(k.state in counts, 'state ' + k.state);
        counts[k.state]++;
        sqMin = Math.min(sqMin, k.squash); sqMax = Math.max(sqMax, k.squash);
        ok(k.squash >= -1 && k.squash <= 1, 'squash bounded');
        for (const o of w.obstacles) worst = Math.max(worst, o.r + k.r - hyp(k.x - o.cx, k.y - o.cy));
        ok(inArena(k.x, k.y, k.r), 'tumble inside arena');
        ok(hyp(k.vx, k.vy) <= Math.max(C.tumbleKnock, w.tumbleSpeed) + 1e-6, 'speed cap');
        if (k.state === 'chase' || k.state === 'wander') ok(hyp(k.vx, k.vy) <= w.tumbleSpeed + 1e-6, 'moving tumble ≤ tumbleSpeed');
        for (const j of w.tumbles) if (j !== k) minSep = Math.min(minSep, hyp(j.x - k.x, j.y - k.y));
      }
      if (w.level > 3) break;
    }
    ok(ins.length >= 2, 'tumbleIn events');
  }
  ok(worst <= 0.01, 'never inside a collider (' + worst + ')');
  ok(minSep >= 2 * C.tumbleR - 3, 'tumbles keep apart (' + minSep.toFixed(1) + ')');
  ok(counts.chase > 0 && counts.wander > 0 && counts.enter > 0, 'mix of moods ' + JSON.stringify(counts));
  ok(counts.chase > counts.wander * 0.8, 'hard tumbles chase more than they wander');
  ok(sqMin < -0.2 && sqMax > 0.2, 'they wobble both ways: ' + sqMin.toFixed(2) + '…' + sqMax.toFixed(2));
  const e = world({ difficulty: 'easy' });
  eq(e.tumbleSpeed, POM.DIFFICULTY.easy.tumbleSpeed[0]); eq(e.diff.speed, 230); eq(e.diff.tumbles[0], 1); eq(e.goal, POM.DIFFICULTY.easy.goal[0]);
  return JSON.stringify(counts) + ', squash ' + sqMin.toFixed(2) + '…' + sqMax.toFixed(2);
});


test('tumble roll: rotation = signed ground distance / radius (+ rolling right), the sign holds on vertical moves', () => {
  const w = world({ difficulty: 'normal' }); toPlaying(w); quiet(w); w.invulnT = 1e9;
  w.dango.x = 880; w.dango.y = 470;
  const k = w._spawnTumble(); k.x = 100; k.y = 470; k.state = 'chase'; k._modeT = 1e9; k._hopCool = 1e9;
  w._pinches = function () {};
  let dist = 0, roll0 = k.roll;
  run(w, 3, C.step, () => { dist += hyp(k.x - k.prevX, k.y - k.prevY); near(k.roll - k.prevRoll, Math.sign(k.x - k.prevX || 1) * hyp(k.x - k.prevX, k.y - k.prevY) / k.r, 1e-9, 'per step'); });
  ok(dist > 100, 'moved ' + dist.toFixed(0));
  near(k.roll - roll0, dist / C.tumbleR, 1e-6, 'rolling right: +distance/R');
  eq(k.r, C.tumbleR);
  // left: negative
  w.dango.x = 60; const r1 = k.roll; let d2 = 0;
  run(w, 4, C.step, () => { d2 += (k.x - k.prevX); });
  ok(k.roll < r1, 'rolling left turns it back');
  // straight down: keeps the last sign (no flicker)
  w.dango.x = k.x; w.dango.y = 480; k.y = 150; const r2 = k.roll;
  run(w, 2);
  ok(k.roll < r2, 'vertical move keeps rolling the same way');
});

test('tumble hops: plop in after the roll-in, gravity arc 8–13 px, squash kicked on landing; sharp turns, props and each other make them hop', () => {
  const w = world({ difficulty: 'normal' }); toPlaying(w); quiet(w); w.invulnT = 1e9; w._pinches = function () {};
  w.dango.x = 480; w.dango.y = 470;
  const k = w._spawnTumble(); w.drainEvents();
  eq(k.state, 'enter'); eq(k.z, 0);
  let hopAt = null, zmax = 0, landAt = null, sqAfter = 0, t = 0;
  while (t < C.tumbleEnterTime + 1) {
    w.update(C.step); t += C.step;
    for (const e of w.drainEvents()) if (e.type === 'tumbleHop' && e.id === k.id && hopAt === null) { hopAt = t; ok(typeof e.x === 'number', 'tumbleHop {id,x,y}'); }
    if (hopAt !== null && landAt === null) { zmax = Math.max(zmax, k.z); if (k.z === 0 && t > hopAt + 0.05) landAt = t; }
    if (landAt !== null && t < landAt + 0.15) sqAfter = Math.min(sqAfter, k.squash);
  }
  ok(hopAt !== null && Math.abs(hopAt - C.tumbleEnterTime) < 0.05, 'hops as the roll-in ends (' + hopAt + ')');
  ok(zmax >= 7 && zmax <= 13.5, 'hop height ' + zmax.toFixed(1));
  const air = landAt - hopAt; ok(air > 0.2 && air < 0.34, 'air time ' + air.toFixed(2));
  ok(sqAfter < -0.15, 'lands squashed: ' + sqAfter.toFixed(2));
  // sharp turn: chasing right, then Dango jumps to the left side → reversal → hop
  k.state = 'chase'; k._modeT = 1e9; k.x = 300; k.y = 470; k.vx = k.vy = 0; w.dango.x = 700; w.dango.y = 470;
  run(w, 1.5); w.drainEvents();
  w.dango.x = 80;
  let turnHop = false;
  run(w, 1.5, C.step, x => { for (const e of x.drainEvents()) if (e.type === 'tumbleHop' && e.id === k.id) turnHop = true; });
  ok(turnHop, 'hops on a sharp turn');
  // steady chase with the weave: no hops (they are a reaction, not a gait)
  k.x = 120; k.y = 470; k.vx = k.vy = 0; w.dango.x = 880; run(w, 1); w.drainEvents();
  let steady = 0;
  run(w, 3, C.step, x => { for (const e of x.drainEvents()) if (e.type === 'tumbleHop') steady++; });
  eq(steady, 0, 'no hops while rolling straight');
  // bump into a prop at speed: bounces back and hops
  const o = w.obstacles.find(x => x.kind !== 'maker');
  k.state = 'dizzy'; k.stateT = -99; k.z = 0; k.vz = 0; k._hopCool = 0;
  k.x = o.cx - o.r - k.r - 3; k.y = o.cy; k.vx = C.tumbleKnock; k.vy = 0;
  let propHop = false;
  run(w, 0.2, C.step, x => { for (const e of x.drainEvents()) if (e.type === 'tumbleHop' && e.id === k.id) propHop = true; });
  ok(propHop, 'hops off a prop'); ok(k.vx < 0, 'bounced back: vx ' + k.vx.toFixed(0));
  // two tumbles running into each other
  const j = w._spawnTumble(); w.drainEvents();
  for (const q of [k, j]) { q.state = 'dizzy'; q.stateT = -99; q.z = 0; q.vz = 0; q._hopCool = 0; }
  k.x = 400; k.y = 200; j.x = 400 + 2 * C.tumbleR + 4; j.y = 200; k.vx = 120; j.vx = -120; k.vy = j.vy = 0;
  const hops = new Set();
  run(w, 0.2, C.step, x => { for (const e of x.drainEvents()) if (e.type === 'tumbleHop') hops.add(e.id); });
  ok(hops.has(k.id) && hops.has(j.id), 'both hop'); ok(k.vx < 0 && j.vx > 0, 'they bounce apart');
});

test('tumble squash: damped spring — landings and half-turn lumps keep it alive while moving, it settles at rest', () => {
  const w = world({ difficulty: 'normal' }); toPlaying(w); quiet(w); w.invulnT = 1e9;
  w.dango.x = 880; w.dango.y = 470;
  const k = w._spawnTumble(); k.x = 120; k.y = 470; k.state = 'chase'; k._modeT = 1e9;
  let lo = 0, hi = 0;
  run(w, 4, C.step, () => { lo = Math.min(lo, k.squash); hi = Math.max(hi, k.squash); });
  ok(hi - lo > 0.2 && hi <= 1 && lo >= -1, 'alive while moving: ' + lo.toFixed(2) + '…' + hi.toFixed(2));
  k.state = 'dizzy'; k.stateT = -99; k.vx = k.vy = 0; k._sv = 0; k.squash = 0.8;
  w._pinches = function () {};
  let peak2 = 0;
  run(w, 0.6); run(w, 1.4, C.step, () => { peak2 = Math.max(peak2, Math.abs(k.squash)); });
  ok(peak2 < 0.15, 'rings down: ' + peak2.toFixed(3));
});
test('tumbles: a chasing tumble goes round the maker to reach Dango', () => {
  const w = world({ difficulty: 'normal' }); toPlaying(w); quiet(w);
  w.invulnT = 1e9;
  w.dango.x = 480; w.dango.y = 470;
  const k = w._spawnTumble(); k.x = 480; k.y = 140; k.state = 'chase'; k._modeT = 1e9; k.stateT = 0;
  let lateral = 0, minD = 1e9, t = 0;
  while (t < 12) {
    w.update(DT); t += DT;
    minD = Math.min(minD, hyp(k.x - w.dango.x, k.y - w.dango.y));
    lateral = Math.max(lateral, Math.abs(k.x - 480));
    if (minD < 40) break;
  }
  ok(minD < 40, 'reached Dango (closest ' + minD.toFixed(0) + ')');
  ok(lateral > 78, 'went around the maker');
  return 'took ' + t.toFixed(1) + ' s';
});

/* ================================ levels ================================ */
test('level clear: +50 / +100 perfect, clear phase, then the next zone', () => {
  const w = world(); toPlaying(w); quiet(w);
  w.got = w.goal - 1; const s0 = w.score;
  addCoin(w, w.dango.x, w.dango.y); w.update(C.step);
  let ev = w.drainEvents();
  const lc = ev.find(e => e.type === 'levelClear');
  ok(lc && lc.perfect === true && lc.bonus === 100 && lc.level === 0, JSON.stringify(lc));
  eq(w.score, s0 + 12 + 100); eq(w.phase, 'clear');
  eq(w.stats.levelsCleared, 1); eq(w.stats.perfectLevels, 1);
  addCoin(w, 300, 200);
  run(w, 1.5);
  eq(w.coins.length, 0, 'leftover coins flew to Dango');
  eq(w.dango.state, 'happy');
  run(w, C.clearTime - 1.5 + 0.05);
  ev = w.drainEvents();
  const lu = ev.find(e => e.type === 'levelUp'), it = ev.find(e => e.type === 'intro');
  ok(lu && lu.level === 1 && lu.zone === 1, 'levelUp'); ok(it && it.zone === 1, 'intro');
  eq(w.phase, 'intro'); eq(w.zone, 1); eq(w.got, 0); eq(w.goal, POM.DIFFICULTY.easy.goal[1]);
  eq(w.obstacles.length, POM.LEVELS[1].props.length + 1);
  toPlaying(w); quiet(w);
  const k = w._spawnTumble(); k.x = w.dango.x + 10; k.y = w.dango.y; k.state = 'chase'; k._modeT = 99;
  w.update(C.step); eq(w.hearts, POM.DIFFICULTY.easy.hearts - 1);
  w.got = w.goal - 1; w.dango.state = 'idle';
  addCoin(w, w.dango.x, w.dango.y); w.update(C.step);
  const lc2 = w.drainEvents().find(e => e.type === 'levelClear');
  ok(lc2 && lc2.perfect === false && lc2.bonus === 50);
});

test('zones and loops: tumbles, speed and song grow; loop scaling capped', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const D = POM.DIFFICULTY[d];
    for (let s = 1; s < 4; s++) {
      ok(D.tumbles[s] >= D.tumbles[s - 1] && D.tumbleSpeed[s] > D.tumbleSpeed[s - 1] && D.goal[s] > D.goal[s - 1], d + ' grows ' + s);
    }
    for (const v of D.tumbleSpeed) ok(v <= C.tumbleCapFrac * D.speed, 'tumbles slower than half of Dango');
  }
  eq(POM.DIFFICULTY.easy.hearts, 5); eq(POM.DIFFICULTY.normal.hearts, 3); eq(POM.DIFFICULTY.hard.hearts, 3);
  const w = world({ difficulty: 'normal' });
  w.gotoLevel(4); eq(w.zone, 0); eq(w.loop, 1); eq(w.goal, POM.DIFFICULTY.normal.goal[0] + 2);
  near(w.tumbleSpeed, POM.DIFFICULTY.normal.tumbleSpeed[0] * 1.1, 1e-9);
  w.gotoLevel(40); near(w.tumbleSpeed, Math.min(POM.DIFFICULTY.normal.tumbleSpeed[0] * 1.35, C.tumbleCapFrac * 230), 1e-9, 'capped at ×1.35');
  ok(w.tumbleSpeed <= 0.5 * w.diff.speed + 1e-9, 'always ≤ half Dango speed');
  const ev = w.drainEvents().filter(e => e.type === 'intro'); eq(ev[ev.length - 1].level, 40);
});

/* ================================ spawning ================================ */
test('spawning: pop-ups never in obstacles / HUD / near Dango; never more than needed + 4', () => {
  let pops = 0, blows = 0, rumbles = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const w = world({ seed, difficulty: seed % 2 ? 'normal' : 'hard' }), bot = new POM.Bot(w, { skill: 0.9, seed });
    let rumbleAt = -1;
    for (let i = 0; i < 60 * 120 && w.phase !== 'over'; i++) {
      bot.step(DT); w.update(DT);
      for (const e of w.drainEvents()) {
        if (e.type === 'pop') {
          pops++;
          ok(!insideAny(w, e.x, e.y, C.coinFromObstacle * 0.6 - 0.5), 'pop clear of obstacles');
          ok(e.y >= C.coinTop && e.x >= A.x + C.coinEdge && e.x <= A.x + A.w - C.coinEdge && e.y <= A.y + A.h - C.coinEdge, 'pop in play rect');
          ok(hyp(e.x - w.dango.x, e.y - w.dango.y) >= C.coinFromDango * 0.6 - 1, 'not under Dango');
          for (const k of w.tumbles) ok(hyp(e.x - k.x, e.y - k.y) >= C.coinFromTumble * 0.6 - 1, 'not on a tumble');
        }
        if (e.type === 'rumble') { rumbles++; rumbleAt = w.t; }
        if (e.type === 'blow') { blows++; near(w.t - rumbleAt, C.rumbleTime, 0.02, 'rumble lasts'); ok(e.n >= 0 && e.n <= 5); }
      }
      if (w.phase === 'playing') {
        ok(w.coins.length <= w.goal - w.got + C.extraCoins, 'coin cap');
        ok(w.coins.filter(n => n.src === 'pop').length <= w.diff.coinsOnField, 'pop cap');
      }
      if (w.melon) ok(w.hearts < w.maxHearts || w.melon.age > 0, 'melon only when hurt');
    }
  }
  ok(pops > 150 && blows > 20 && rumbles >= blows, pops + ' pops, ' + blows + ' blows');
  return pops + ' pops, ' + blows + ' blows';
});

test('melon: appears only with a heart missing, restores one', () => {
  const w = world({ difficulty: 'normal' }); toPlaying(w);
  w._melonT = 0; w.update(C.step);
  eq(w.melon, null, 'full hearts → no melon');
  w.hearts = 2; w._melonT = 0; w.update(C.step);
  ok(w.melon, 'melon popped');
  const ev = w.drainEvents().find(e => e.type === 'melonPop'); ok(ev);
  run(w, 0.6); eq(w.melon.z, 0);
  w.dango.x = w.melon.x; w.dango.y = w.melon.y; w.update(C.step);
  eq(w.hearts, 3); eq(w.melon, null); eq(w.stats.melons, 1);
  ok(w.drainEvents().some(e => e.type === 'melon' && e.hearts === 3));
});


/* ================================ weather ================================ */
const SPRITES = ['mote', 'wisp', 'sandgrain', 'glint', 'firefly', 'smoke', 'dust', 'sparkle', 'spark', 'ripple', 'droplet', 'confetti'];
test('weather: every chapter sparse and bounded (≤ 260) even under heavy bursts; sprites and layers valid', () => {
  const info = [];
  ok(typeof new POM.Weather({}).melt === 'undefined', 'melt removed');
  for (let s = 0; s < 4; s++) {
    const wx = new POM.Weather({ width: 960, height: 540, seed: s + 1 });
    wx.setLevel(s, { instant: true });
    let maxN = 0, maxAmb = 0, smoke = 0;
    for (let i = 0; i < 60 * 60; i++) {
      wx.update(DT);
      if (i % 30 === 0) { wx.burst('confetti', 480, 300, 70); wx.burst('sparkle', 300, 300); wx.burst('spark', 600, 200); wx.burst('stars', 480, 400); wx.burst('drops', 200, 300); wx.burst('coins', 700, 300); }
      if (i % 15 === 0) { wx.dust(400, 450); wx.ripple(500, 400); wx.sink(300, 420); wx.splash(480, 196); }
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
        if (p.fx === 'dust' || p.fx === 'ripple' || p.fx === 'bit') eq(p.layer, 'ground');
      }
      maxAmb = Math.max(maxAmb, amb);
    }
    ok(maxN <= 260, 'cap: ' + maxN);
    ok(maxAmb >= 10 && maxAmb <= 45, 'sparse ambience: ' + maxAmb);
    ok(smoke > 0, 'spray puffs');
    info.push(POM.ZONES[s] + ' ' + maxAmb);
  }
  // each chapter has its own look
  const want = [['mote', 'ripple'], ['wisp', 'glint'], ['sandgrain'], ['firefly', 'glint']];
  for (let s = 0; s < 4; s++) {
    const wx = new POM.Weather({ seed: 7, zone: s });
    for (let i = 0; i < 60 * 8; i++) wx.update(DT);
    const have = new Set(wx.particles.filter(p => p.ambient).map(p => p.sprite));
    for (const sp of want[s]) ok(have.has(sp), POM.ZONES[s] + ' has ' + sp);
    for (const old of ['mist', 'steam', 'snow']) ok(!have.has(old), 'no ' + old);
  }
  const wx = new POM.Weather({ seed: 3 });
  for (let i = 0; i < 600; i++) wx.update(DT);
  ok(wx.particles.length < 40, 'quiet palms ' + wx.particles.length);
  wx.setLevel(3);
  for (let i = 0; i < 60 * 4; i++) wx.update(DT);
  ok(!wx.particles.some(p => p.sprite === 'mote'), 'palms ambience gone after the fade');
  ok(wx.particles.filter(p => p.sprite === 'firefly').length >= 6, 'fireflies arrived');
  return info.join(', ');
});

test('weather: believable motion — wisps rise/spread/fade, sand blows in depth layers with gusts, fireflies wander and blink, pool ripples, glints twinkle', () => {
  // incense wisp
  const c = new POM.Weather({ seed: 2, zone: 1 });
  const st = c._spawnAmbient(0, false, true);
  const y0 = st.y, s0 = st.size; let amax = 0, aEnd = 1, maxRise = 0;
  while (c.particles.indexOf(st) >= 0) { c.update(DT); amax = Math.max(amax, st.alpha); maxRise = Math.max(maxRise, y0 - st.y); if (st.age > st.life - 0.2) aEnd = Math.min(aEnd, st.alpha); }
  ok(maxRise > 90 && maxRise < 220, 'wisp rises ' + maxRise.toFixed(0) + ' px');
  ok(st.size > s0 * 1.6, 'and spreads'); ok(amax > 0.1 && aEnd < 0.05, 'and fades');
  // sand: farther layer smaller, slower, dimmer; all blow left → right; gusts speed them up
  const z = new POM.Weather({ seed: 2, zone: 2 });
  const L = [0, 1, 2].map(ei => z.particles.filter(p => p.ambient && p.ei === ei));
  const avg = (a, k) => a.reduce((s, p) => s + p[k], 0) / a.length;
  ok(avg(L[0], 'size') < avg(L[1], 'size') && avg(L[1], 'size') < avg(L[2], 'size'), 'size by depth');
  ok(avg(L[0], 'vx0') < avg(L[1], 'vx0') && avg(L[1], 'vx0') < avg(L[2], 'vx0'), 'speed by depth');
  ok(avg(L[0], 'a0') < avg(L[1], 'a0') && avg(L[1], 'a0') < avg(L[2], 'a0'), 'alpha by depth');
  let gmax = 0, gmin = 9, rightward = true;
  for (let i = 0; i < 60 * 20; i++) {
    const before = z.particles.filter(p => p.kind === 'sand').map(p => [p, p.x]);
    z.update(DT); gmax = Math.max(gmax, z.gust); gmin = Math.min(gmin, z.gust);
    for (const [p, x] of before) if (z.particles.indexOf(p) >= 0 && p.x <= x) rightward = false;
  }
  ok(rightward, 'sand always blows left → right');
  ok(gmin === 0 && gmax > 0.5, 'gusts come and go: 0…' + gmax.toFixed(2));
  for (const p of z.particles.filter(q => q.kind === 'sand')) ok(Math.abs(p.rot) < 0.4, 'streak follows its motion');
  // fireflies: slow wander, blink on and off
  const f = new POM.Weather({ seed: 4, zone: 3 });
  const ff = f.particles.find(p => p.sprite === 'firefly'); let amin = 1, amaxF = 0, vmax = 0;
  for (let i = 0; i < 60 * 6 && f.particles.indexOf(ff) >= 0; i++) { f.update(DT); vmax = Math.max(vmax, hyp(ff.vx, ff.vy)); if (ff.age > 1.6 && ff.age < ff.life - 1.6) { amin = Math.min(amin, ff.alpha); amaxF = Math.max(amaxF, ff.alpha); } }
  ok(vmax < 25, 'slow wander ' + vmax.toFixed(1)); ok(amaxF - amin > 0.4, 'blinks ' + amin.toFixed(2) + '…' + amaxF.toFixed(2));
  const tops = f.particles.filter(p => p.sprite === 'glint'); ok(tops.length && tops.every(p => p.y <= 220), 'star glints near the top');
  // palms pool ripples: in the pool band, on the ground, grow and fade
  const pz = new POM.Weather({ seed: 5, zone: 0 }), P = POM.Weather.POOL;
  let seen = 0;
  for (let i = 0; i < 60 * 6; i++) { pz.update(DT); for (const p of pz.particles) if (p.kind === 'pripple') { seen++; eq(p.layer, 'ground'); ok(p.x >= P.x0 && p.x <= P.x1 && p.y >= P.y0 && p.y <= P.y1, 'in the pool band'); } }
  ok(seen > 0, 'pool ripples');
  // glints twinkle
  const g = new POM.Weather({ seed: 2, zone: 1 }).particles.find(p => p.sprite === 'glint');
  ok(g, 'bazaar glint');
  // sink: puff + 2–3 sand bits on the ground layer that fall back; splash: droplets fall back into the basin
  const m = new POM.Weather({ seed: 4, autoSmoke: false, zone: 2 });
  let before = m.particles.length; m.sink(400, 400);
  const add = m.particles.slice(before), bits = add.filter(p => p.fx === 'bit');
  ok(bits.length >= 2 && bits.length <= 3, 'sink bits ' + bits.length); ok(add.some(p => p.fx === 'dust'), 'sink puff');
  for (const d of add) eq(d.layer, 'ground');
  for (let i = 0; i < 60; i++) m.update(DT);
  ok(!m.particles.some(p => bits.indexOf(p) >= 0), 'sand bits fall back within 1 s');
  before = m.particles.length; m.splash(480, 196);
  const drops = m.particles.slice(before);
  ok(drops.length >= 6 && drops.every(p => p.sprite === 'droplet' && p.vy < 0), 'splash droplets go up');
  let lowest = 0; for (let i = 0; i < 90; i++) { m.update(DT); for (const p of drops) if (m.particles.indexOf(p) >= 0) lowest = Math.max(lowest, p.y); }
  ok(!m.particles.some(p => drops.indexOf(p) >= 0), 'and fall back'); ok(lowest <= 196 + 81, 'into the basin');
  // coins burst: golden flecks flung out, then falling, flipping
  const b0 = m.particles.length; m.burst('coins', 480, 300);
  const fl = m.particles.slice(b0).filter(p => p.fx === 'fleck');
  ok(fl.length >= 8, 'flecks ' + fl.length);
  const vy0 = fl.map(p => p.vy);
  for (let i = 0; i < 20; i++) m.update(DT);
  fl.forEach((p, i) => { if (m.particles.indexOf(p) >= 0) ok(p.vy > vy0[i], 'gravity'); });
  ok(fl.some(p => p.flipX < 0), 'they flip');
});

test('weather: deterministic from the seed', () => {
  const a = new POM.Weather({ seed: 9 }), b = new POM.Weather({ seed: 9 });
  for (let i = 0; i < 300; i++) { a.update(DT); b.update(DT); if (i === 100) { a.burst('confetti', 1, 2, 30); b.burst('confetti', 1, 2, 30); a.burst('coins', 5, 5); b.burst('coins', 5, 5); a.sink(9, 9); b.sink(9, 9); a.splash(4, 4); b.splash(4, 4); a.setLevel(2); b.setLevel(2); } }
  eq(JSON.stringify(a.particles), JSON.stringify(b.particles));
});

/* ================================ bot ================================ */
test('bot: skill 1 clears the first loop (4 chapters) on Normal in most seeds; it grabs magnets', () => {
  let wins = 0, spawned = 0, grabbed = 0; const times = [];
  for (let seed = 1; seed <= 10; seed++) {
    const w = world({ seed, difficulty: 'normal' }), bot = new POM.Bot(w, { skill: 1, seed });
    let t = 0;
    while (t < 500 && w.phase !== 'over' && w.level < 4) { bot.step(DT); w.update(DT); for (const e of w.drainEvents()) { if (e.type === 'magnetSpawn') spawned++; } t += DT; }
    grabbed += w.stats.magnets;
    if (w.level >= 4) { wins++; times.push(t); }
  }
  ok(wins >= 8, 'wins ' + wins + '/10');
  ok(grabbed >= spawned * 0.7, 'magnets grabbed ' + grabbed + '/' + spawned);
  return wins + '/10, loop in ' + (times.reduce((a, b) => a + b, 0) / times.length).toFixed(0) + ' s avg, magnets ' + grabbed + '/' + spawned;
});

test('bot: title skill 0.8 survives a while; skill 0 is clearly worse at dodging', () => {
  let survived = 0, pinch0 = 0, pinch8 = 0;
  for (let seed = 1; seed <= 8; seed++) {
    const w = world({ seed: seed + 99, difficulty: 'normal' }), bot = new POM.Bot(w, { skill: 0.8, seed: 3 });
    for (let i = 0; i < 60 * 70 && w.phase !== 'over'; i++) { bot.step(DT); w.update(DT); w.drainEvents(); }
    if (w.phase !== 'over') survived++;
    for (const [skill, add] of [[0, n => { pinch0 += n; }], [0.8, n => { pinch8 += n; }]]) {
      const v = world({ seed: seed + 99, difficulty: 'hard', level: 2 }), b = new POM.Bot(v, { skill, seed: 3 });
      for (let i = 0; i < 60 * 40 && v.phase !== 'over'; i++) { b.step(DT); v.update(DT); v.drainEvents(); }
      add(v.stats.pinches);
    }
  }
  ok(survived >= 7, 'survived 70 s: ' + survived + '/8');
  ok(pinch0 > pinch8, 'skill 0 bumped more (' + pinch0 + ' vs ' + pinch8 + ')');
  return survived + '/8 survived 70 s on Normal; hard-dunes bumps: skill 0 = ' + pinch0 + ', skill 0.8 = ' + pinch8;
});

test('bot: while the magnet is on it lets the coins come (stays in open space instead of chasing pulled coins)', () => {
  const w = world({ difficulty: 'normal', seed: 4 }); toPlaying(w); quiet(w); w.goal = 99;
  const bot = new POM.Bot(w, { skill: 1, seed: 2 });
  magnetOn(w, 480, 460);
  addCoin(w, 620, 440); addCoin(w, 360, 470);
  let travelled = 0;
  for (let i = 0; i < 60; i++) { bot.step(DT); const x0 = w.dango.x, y0 = w.dango.y; w.update(DT); travelled += hyp(w.dango.x - x0, w.dango.y - y0); }
  eq(w.coins.length, 0, 'coins came to it');
  ok(travelled < 120, 'barely moved: ' + travelled.toFixed(0) + ' px');
});

/* A "typical small kid" model: sloppy skill-0 aim, only touching the screen 2 s out of every 4.5 s. */
test('pacing: Easy Palm Spring is never lost by a tumble-ignoring small kid and takes ~40–110 s; perfect bot faster', () => {
  const kid = [], pro = [];
  let kidLost = 0, mags = 0;
  for (let seed = 1; seed <= 8; seed++) {
    const w = world({ seed, difficulty: 'easy' }), bot = new POM.Bot(w, { skill: 0, seed });
    let t = 0;
    while (t < 300 && w.phase !== 'clear' && w.phase !== 'over') {
      if ((t % 4.5) < 2) bot.step(DT); else w.clearTarget();
      w.update(DT); w.drainEvents(); t += DT;
    }
    if (w.phase === 'over') kidLost++;
    mags += w.stats.magnets;
    kid.push(t);
    const w2 = world({ seed, difficulty: 'easy' }), b2 = new POM.Bot(w2, { skill: 1, seed });
    let t2 = 0; while (t2 < 300 && w2.phase !== 'clear') { b2.step(DT); w2.update(DT); w2.drainEvents(); t2 += DT; }
    pro.push(t2);
  }
  kid.sort((a, b) => a - b); pro.sort((a, b) => a - b);
  const km = kid[kid.length >> 1], pm = pro[pro.length >> 1];
  eq(kidLost, 0, 'a small kid never loses Easy Palm Spring');
  ok(km >= 40 && km <= 110, 'kid median ' + km.toFixed(0) + ' s');
  ok(pm < km, 'pro faster');
  return 'kid median ' + km.toFixed(0) + ' s (' + kid[0].toFixed(0) + '–' + kid[kid.length - 1].toFixed(0) + '), perfect bot ' + pm.toFixed(0) + ' s, kid magnets ' + mags + '/8 runs';
});

/* ================================ performance ================================ */
test('performance: 10 simulated minutes (world + bot + weather) in ~2 s', () => {
  const w = world({ seed: 5, difficulty: 'hard' }), bot = new POM.Bot(w, { skill: 0.8, seed: 2 });
  const wx = new POM.Weather({ seed: 1 });
  const t0 = Date.now();
  let maxP = 0;
  for (let i = 0; i < 60 * 600; i++) {
    bot.step(DT); w.update(DT); wx.update(DT);
    for (const e of w.drainEvents()) {
      if (e.type === 'coin') wx.burst('sparkle', e.x, e.y, 8);
      if (e.type === 'step' || e.type === 'land' || e.type === 'bounce' || e.type === 'tumbleHop') wx.dust(e.x, e.y);
      if (e.type === 'fade') wx.sink(e.x, e.y);
      if (e.type === 'blow') wx.splash(480, 196);
      if (e.type === 'magnetOn') wx.burst('coins', e.x, e.y);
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
