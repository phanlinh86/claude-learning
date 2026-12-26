#!/usr/bin/env node
// Pip's Windy Treasure — headless unit tests for rng / world / weather / bot (node, no deps).
// Run from projects/daily-game/hedgehog-pirate-bounce:   node tests/unit/run.js        (add --stats for the bot report)
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { load, JS } = require('./load');

const PWT = load();
const W = PWT.World, C = W.CONFIG, H = C.STEP, DEG = Math.PI / 180, TAN = Math.tan(C.MAX_ANGLE * DEG);
const LINE = C.PADDLE_Y + C.BALL_R;
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, (m || '') + ' got ' + a + ' want ' + b + ' ±' + tol);

// ---------- helpers ----------
function mk(diff, seed, extra) { return new W(Object.assign({ seed: seed || 1, difficulty: diff || 'normal' }, extra || {})); }
/** a world with every block gone (no clear is triggered: that only happens when a hit breaks the last one) */
function empty(diff, seed, extra) { const w = mk(diff, seed, extra); w.debugClear(0); w.drainEvents(); return w; }
function steps(w, n) { const ev = []; for (let i = 0; i < n; i++) { w.update(H); ev.push(...w.drainEvents()); } return ev; }
function runUntil(w, pred, max) {
  const ev = []; let t = 0; max = max || 10;
  while (t < max) { w.update(H); t += H; const e = w.drainEvents(); ev.push(...e); if (pred(e, w)) break; }
  return { ev, t };
}
const of = (ev, t) => ev.filter(e => e.type === t);
const has = t => e => e.some(x => x.type === t);
/** the launch vy that reaches the apex from height y0 under the world's current gravity */
const vyFor = (w, y0) => Math.sqrt(2 * w.gravity.g * (C.APEX_Y - y0));
/** mechanical energy per unit mass (v²/2 + g·y): conserved in flight and by elastic bounces */
const energy = (w, b) => (b.vx * b.vx + b.vy * b.vy) / 2 + w.gravity.g * b.y;
/** put the ball in play at (x, y) with velocity (vx, vy) */
function shoot(w, x, y, vx, vy) {
  w.phase = 'play';
  const b = w.ball || (w.ball = { r: C.BALL_R, spin: 0 });
  Object.assign(b, { x, y, px: x, py: y, vx, vy, onPaddle: false, stuck: false, stuckT: 0, stuckOff: 0, speed: Math.hypot(vx, vy) });
}
/** back to 'serve' with the auto-serve switched off (the ball stays on Pip) */
function hold(w) { w.phase = 'serve'; w._toServe(); w.serveT = -1e9; }
/** kill every block except `keep` and one spare far away (so breaking `keep` doesn't clear the biome) */
function only(w, keep) {
  for (const b of w.bricks) b.alive = false;
  keep.alive = true;
  const spare = w.bricks.find(b => b !== keep && Math.abs(b.x - keep.x) > 4 && b.row <= 1);
  spare.alive = true;
  return spare;
}
/** hold Pip still at x */
function park(w, x) { w.paddle.x = w.paddle.px = x; w.paddle.vx = 0; w.setPaddleTarget(x); }
/** hit brick k once from below (the ball comes straight up under it) */
function hitOnce(w, k) {
  shoot(w, k.x, k.y - 1, 0, 6);
  const r = runUntil(w, has('brick'), 2);
  return of(r.ev, 'brick')[0];
}
function bounceAt(off, paddleVx) {
  const w = empty('normal', 3); park(w, 8);
  const reach = w.paddle.w / 2 + C.BALL_R;
  shoot(w, 8 + off * reach, LINE + 0.3, 0, -7);
  if (paddleVx) w.paddle.vx = paddleVx;
  const r = runUntil(w, has('paddle'), 1);
  assert.ok(of(r.ev, 'paddle').length === 1, 'paddle bounce');
  return { w, b: w.ball, ev: of(r.ev, 'paddle')[0] };
}
/** a compass-on world with the ball falling onto Pip at offset `dx` from its centre; returns after the hold */
function stickAt(diff, dx) {
  const w = empty(diff || 'normal', 5); park(w, 8);
  w.debugMagnet(); w.drainEvents();
  shoot(w, 8 + dx, 3, 0, -7);
  const r = runUntil(w, e => e.some(x => x.type === 'stick' || x.type === 'paddle'), 1);
  return { w, r };
}
function playBot(diff, seed, skill, maxS, opts) {
  opts = opts || {};
  const w = mk(diff, seed, opts.world);
  const bot = new PWT.Bot(w, { skill, seed: seed * 7 + 1 });
  const dt = 1 / 60; let t = 0; const ev = [];
  while (w.phase !== 'over' && t < maxS) {
    bot.step(dt); w.update(dt); t += dt;
    const e = w.drainEvents(); if (opts.keep) for (const x of e) ev.push(x);
    if (opts.onStep && opts.onStep(w, e) === false) break;
  }
  return { w, t, bot, ev };
}
/** fly a served ball until it starts to come down; returns { apex, t } */
function flyToApex(w) {
  let t = 0, apex = w.ball.y;
  while (w.ball.vy > 0 && t < 5) { w.update(H); t += H; apex = Math.max(apex, w.ball.y); }
  return { apex, t };
}

// ---------- RNG ----------
test('rng: same seed → same sequence, ranges hold', () => {
  const a = new PWT.RNG(42), b = new PWT.RNG(42), c = new PWT.RNG(43);
  const sa = [], sb = [], sc = [];
  for (let i = 0; i < 50; i++) { sa.push(a.next()); sb.push(b.next()); sc.push(c.next()); }
  assert.deepStrictEqual(sa, sb); assert.notDeepStrictEqual(sa, sc);
  const r = new PWT.RNG('x');
  for (let i = 0; i < 2000; i++) {
    const v = r.int(2, 5); assert.ok(v >= 2 && v <= 5 && v === Math.floor(v));
    const f = r.range(-1, 3); assert.ok(f >= -1 && f < 3);
    assert.ok(['a', 'b'].includes(r.pick(['a', 'b'])));
  }
});

test('no Math.random in world.js / bot.js / weather.js', () => {
  for (const f of ['world.js', 'bot.js', 'weather.js']) assert.ok(!/Math\.random/.test(fs.readFileSync(path.join(JS, f), 'utf8')), f);
});

// ---------- layouts & grid ----------
test('layouts: 4 island biomes, 6–7 rows × 10 of b/t/g/m, 34–42 blocks, ≈ 2 compass blocks, ≥ 2 chests, distinct shapes', () => {
  assert.strictEqual(W.LAYOUTS.length, 4);
  const shapes = new Set();
  for (const L of W.LAYOUTS) {
    assert.ok(L.length >= 6 && L.length <= 7);
    for (const row of L) assert.ok(/^[.btgm]{10}$/.test(row), row);
    const all = L.join(''), n = all.replace(/\./g, '').length;
    assert.ok(n >= 34 && n <= 42, 'blocks ' + n);
    const m = (all.match(/m/g) || []).length; assert.ok(m >= 1 && m <= 3, 'compasses ' + m);
    assert.ok((all.match(/g/g) || []).length >= 2, 'treasure chests');
    shapes.add(all.replace(/[btgm]/g, '#'));
  }
  assert.deepStrictEqual(Array.from(W.ZONES), ['beach', 'jungle', 'cliffs', 'frost']);
  assert.strictEqual(W.ZONE_G, undefined, 'no per-biome gravity any more');
  assert.strictEqual(W.ZONE_WIND.length, 4);
  for (const z of W.ZONE_WIND) assert.ok(z.max > 0 && z.every[0] > C.WIND_WARN + 1 && z.every[1] >= z.every[0] && z.calm >= 0 && z.calm < 0.5);
  const mx = W.ZONE_WIND.map(z => z.max);
  assert.strictEqual(Math.max(...mx), W.ZONE_WIND[2].max, 'Windy Cliffs is the windiest'); assert.strictEqual(Math.min(...mx), W.ZONE_WIND[0].max, 'Palm Beach the gentlest');
  assert.strictEqual(shapes.size, 4, 'each biome has its own shape');
  assert.ok(!/t/.test(W.LAYOUTS[0].join('')), 'Palm Beach has no tough blocks (for a 6-year-old)');
});
test('grid: 10 columns of 1.4 u centred on x 8, rows in the band y 4.3…8.0 (top edge 8.0)', () => {
  for (let z = 0; z < 4; z++) {
    const w = mk('normal', 1, { level: z });
    for (const b of w.bricks) {
      assert.strictEqual(b.w, 1.4); assert.strictEqual(b.h, 0.5); assert.ok(b.hitT > 10);
      assert.ok(b.y >= 4.3 && b.y + b.h / 2 <= 8.0 + 1e-9, 'y ' + b.y);
      near(b.x, 8 + (b.col - 4.5) * 1.48, 1e-9);
    }
    const ys = [...new Set(w.bricks.map(b => +b.y.toFixed(4)))].sort((a, b) => a - b);
    near(ys[0], C.BOTTOM_Y, 1e-9, 'bottom-aligned'); near(ys[1] - ys[0], C.ROW_PITCH, 1e-6);
    near(ys[ys.length - 1], C.BOTTOM_Y + (W.LAYOUTS[z].length - 1) * C.ROW_PITCH, 1e-6);
  }
  near(8 - 4.5 * 1.48 - 0.7, 0.64, 1e-9);
});

test('round 2 (loop ≥ 1) turns some blocks tough; same seed → same layout', () => {
  let t0 = 0, t1 = 0;
  for (let s = 1; s <= 8; s++) {
    t0 += mk('normal', s, { level: 1 }).bricks.filter(b => b.kind === 'tough').length;
    t1 += mk('normal', s, { level: 5 }).bricks.filter(b => b.kind === 'tough').length;
  }
  assert.ok(t1 > t0 + 8, 'tough blocks ' + t0 + ' → ' + t1);
  const a = mk('normal', 9, { level: 5 }).bricks.map(b => b.kind).join(), b = mk('normal', 9, { level: 5 }).bricks.map(b => b.kind).join();
  assert.strictEqual(a, b);
});

test('difficulty table: sail width, base gravity, net saves, compass time (12/10/8 s), wind factor (Easy gentlest)', () => {
  const exp = { easy: [4.2, 4.6, 16, 12], normal: [2.5, 6.9, 1, 10], hard: [2.1, 8.6, 0, 8] };
  for (const d in exp) {
    const w = mk(d, 1), e = exp[d];
    assert.strictEqual(w.paddle.w, e[0]); assert.strictEqual(w.gravity.g, e[1]); assert.strictEqual(w.net.saves, e[2]);
    assert.strictEqual(w.magnet.max, e[3]); assert.strictEqual(w.magnet.t, 0);
    assert.ok(w.D.gBase === e[1]);
  }
  assert.ok(C.DIFF.easy.gBase < C.DIFF.normal.gBase && C.DIFF.normal.gBase < C.DIFF.hard.gBase, 'Easy is the gentlest');
  assert.ok(C.DIFF.easy.windK < C.DIFF.normal.windK && C.DIFF.normal.windK === 1 && C.DIFF.hard.windK > 1);
  // what a player feels is the drift over a flight ∝ windK/gBase: Easy clearly gentler, Hard ≥ Normal
  const feel = d => C.DIFF[d].windK / C.DIFF[d].gBase;
  assert.ok(feel('easy') < 0.85 * feel('normal') && feel('hard') >= feel('normal') - 1e-9);
  assert.strictEqual(C.AUTO_SERVE, 3); assert.strictEqual(C.STEP, 1 / 120); assert.strictEqual(C.CLEAR_T, 2.5); assert.strictEqual(C.ANTI_STALL, 3);
  assert.strictEqual(C.WIND_WARN, 1.5); near(C.WIND_EASE, 1, 0.25);
  near(C.APEX_Y, LINE + C.APEX_H, 1e-12); assert.ok(C.APEX_Y + C.BALL_R < C.CEIL, 'apex under the ceiling');
});
// ---------- determinism, stepping ----------
test('determinism: same seed → same state after 60 s of bot play; another seed differs', () => {
  const st = s => playBot('normal', s, 0.7, 60).w.getState();
  const a = st(5), b = st(5), c = st(6);
  assert.deepStrictEqual(a, b);
  assert.notDeepStrictEqual(a, c);
});

test('fixed 1/120 s sub-steps, px/py from the previous step, alpha in [0,1]', () => {
  const w = mk('normal', 2); w.serve();
  w.update(1 / 60 + 0.002);
  near(w.time, 2 / 120, 1e-9);
  near(w.alpha, 0.24, 1e-6);
  const b = w.ball; near(b.x - b.px, b.vx * H, 1e-9);
  near(b.y - b.py, (b.vy + w.gravity.g * H) * H - 0.5 * w.gravity.g * H * H, 1e-9, 'exact ballistic step');
  w.update(0.001); assert.ok(w.alpha >= 0 && w.alpha <= 1);
  w.debugDrop('gem'); w.update(H);
  const g = w.gems[0]; assert.ok(g.px !== undefined && Math.abs(g.y - g.py) > 0);
});

// ---------- gravity ----------
test('gravity: one g per difficulty, g = gBase · tempo² in every biome (no per-biome multiplier); getState has g', () => {
  for (const d of ['easy', 'normal', 'hard']) for (let z = 0; z < 8; z++) {
    const w = mk(d, 1, { level: z }), zone = z % 4, loop = Math.floor(z / 4);
    const s = 1 + 0.04 * zone + 0.06 * loop;
    near(w.gravity.g, C.DIFF[d].gBase * s * s, 1e-9, d + ' level ' + z);
    assert.deepStrictEqual(Object.keys(w.gravity), ['g'], 'gravity is a plain {g}');
    const st = w.getState(); near(st.g, w.gravity.g, 1e-4); assert.ok(!('gLabel' in st));
  }
  // the rally ramp: +1 % tempo per 8 sail hits → +2 % g (and the wind scales the same way)
  const w = mk('normal', 1, { level: 2 }); const g0 = w.gravity.g, a0 = w.wind.target;
  w.lifeHits = 16; w._updateGravity(); near(w.gravity.g, g0 * 1.02 * 1.02, 1e-9); near(w.wind.target, a0 * 1.02 * 1.02, 1e-9, 'wind ×s² too');
  w.lifeHits = 1e4; w._updateGravity(); near(w.gravity.g, g0 * 1.15 * 1.15, 1e-9, 'capped at +15 %');
});

// ---------- the wind ----------
/** run a world (ball parked in 'serve' forever) for `secs` and collect the wind events with their times */
function windLog(w, secs) {
  const out = []; const n = Math.round(secs / H);
  for (let i = 0; i < n; i++) {
    if (w.phase === 'serve') w.serveT = -1e9;
    w.update(H);
    for (const e of w.drainEvents()) if (e.type === 'wind' || e.type === 'windWarn') out.push(Object.assign({ t: w.time }, e));
  }
  return out;
}
test('wind: windWarn 1.5 s before every change, pending → target, labels calm/breeze/gust, strength 0.5–1 × max', () => {
  let changes = 0;
  for (const d of ['easy', 'normal', 'hard']) for (let z = 0; z < 4; z++) for (const seed of [1, 2]) {
    const w = mk(d, seed, { level: z }); w.drainEvents();
    const scale = W.ZONE_WIND[z].max * C.DIFF[d].windK * Math.pow(1 + 0.04 * z, 2);
    const ev = windLog(w, 90);
    for (let i = 0; i < ev.length; i++) {
      const e = ev[i];
      assert.strictEqual(e.zone, z);
      assert.ok(['calm', 'breeze', 'gust'].includes(e.label));
      const f = Math.abs(e.ax) / scale;
      if (e.label === 'calm') { assert.strictEqual(e.ax, 0); assert.strictEqual(e.dir, 0); }
      else { assert.ok(f >= C.WIND_MIN - 1e-9 && f <= 1 + 1e-9, 'strength ' + f); assert.strictEqual(e.dir, Math.sign(e.ax)); assert.strictEqual(e.label, f >= C.WIND_GUST - 1e-9 ? 'gust' : 'breeze'); }
      if (e.type === 'windWarn') {
        assert.strictEqual(e.in, 1.5);
        const nx = ev[i + 1]; if (!nx) continue;
        assert.strictEqual(nx.type, 'wind', 'a warn is followed by its change');
        near(nx.t - e.t, 1.5, H + 1e-9, 'warned 1.5 s ahead');
        assert.strictEqual(nx.ax, e.ax, 'the pending wind becomes the target'); assert.strictEqual(nx.label, e.label);
        assert.strictEqual(nx.start, false); changes++;
      }
    }
    const gaps = ev.filter(e => e.type === 'wind').map((e, i, a) => i ? e.t - a[i - 1].t : null).filter(x => x !== null);
    for (const g of gaps) assert.ok(g >= W.ZONE_WIND[z].every[0] - 0.02 && g <= W.ZONE_WIND[z].every[1] + 0.02, 'interval ' + g);
  }
  assert.ok(changes > 150, 'changes ' + changes);
});

test('wind: mostly alternating sides, sometimes calm, never two calms in a row; level 0 starts calm for its first interval', () => {
  let swaps = 0, same = 0, calms = 0, total = 0;
  for (let seed = 1; seed <= 12; seed++) for (let z = 0; z < 4; z++) {
    const w = mk('normal', seed, { level: z }); w.drainEvents();
    const seq = [w.wind.target].concat(windLog(w, 150).filter(e => e.type === 'wind').map(e => e.ax));
    let lastDir = 0;
    for (let i = 0; i < seq.length; i++) {
      total++;
      if (seq[i] === 0) { calms++; if (i) assert.notStrictEqual(seq[i - 1], 0, 'two calms in a row (seed ' + seed + ' zone ' + z + ')'); continue; }
      const d = Math.sign(seq[i]);
      if (lastDir) { if (d !== lastDir) swaps++; else same++; }
      lastDir = d;
    }
  }
  assert.ok(swaps > 2.5 * same, 'alternates: swaps ' + swaps + ' same ' + same);
  assert.ok(calms > 0.08 * total && calms < 0.3 * total, 'calm share ' + calms + '/' + total);
  // level 0: calm until the first change, which is never calm
  for (let seed = 1; seed <= 20; seed++) {
    const w = mk('easy', seed); w.drainEvents();
    assert.strictEqual(w.wind.ax, 0); assert.strictEqual(w.wind.label, 'calm'); assert.strictEqual(w.wind.dir, 0);
    const first = w.wind.next; assert.ok(first >= W.ZONE_WIND[0].every[0] && first <= W.ZONE_WIND[0].every[1]);
    const ev = windLog(w, first - 0.05);
    assert.strictEqual(ev.filter(e => e.type === 'wind').length, 0); assert.strictEqual(w.wind.ax, 0, 'still calm');
    const e2 = windLog(w, 0.1).filter(e => e.type === 'wind')[0];
    assert.ok(e2 && e2.ax !== 0, 'the first change brings a wind');
  }
  // other biomes start with a wind (never calm)
  for (let seed = 1; seed <= 10; seed++) for (const z of [1, 2, 3, 4]) assert.notStrictEqual(mk('normal', seed, { level: z }).wind.target, 0);
});

test('wind: a change eases in (smoothstep over WIND_EASE, monotone, half-way at the middle) — never instant', () => {
  const w = mk('normal', 3, { level: 2 }); w.drainEvents();
  w.debugWind(-0.5); w.wind.next = 1.6;
  const ev = windLog(w, 0.2);
  const warn = ev.find(e => e.type === 'windWarn'); assert.ok(warn, 'warned');
  assert.ok(w.wind.pending && w.wind.pending.ax === warn.ax); near(w.wind.ax, -0.5, 1e-9, 'no change during the warning');
  let guard = 0; while (!windLog(w, H).some(e => e.type === 'wind') && guard++ < 400);
  const tgt = w.wind.target, from = w.wind.from;
  assert.strictEqual(w.wind.pending, null); near(from, -0.5, 1e-6);
  let prev = w.wind.ax, maxJump = 0, mid = null; const n = Math.round(C.WIND_EASE / H);
  for (let i = 1; i <= n + 5; i++) {
    windLog(w, H);
    const d = w.wind.ax - prev; maxJump = Math.max(maxJump, Math.abs(d));
    assert.ok(Math.sign(d) === Math.sign(tgt - from) || Math.abs(d) < 1e-12, 'monotone'); prev = w.wind.ax;
    if (i === Math.round(n / 2)) mid = w.wind.ax;
  }
  near(mid, (from + tgt) / 2, 0.03 * Math.abs(tgt - from) + 1e-9, 'half-way');
  near(w.wind.ax, tgt, 1e-9, 'there after the ease');
  assert.ok(maxJump <= 1.5 * Math.abs(tgt - from) * H / C.WIND_EASE + 1e-9, 'smooth: max step ' + maxJump);
  // a biome change eases from the old wind too
  const v = mk('normal', 4, { level: 1 }); v.debugWind(0.6); v.gotoLevel(2);
  near(v.wind.ax, 0.6, 1e-9, 'starts from the old wind'); assert.ok(v.wind.easeT === 0);
  windLog(v, C.WIND_EASE + 0.02); near(v.wind.ax, v.wind.target, 1e-9);
});

test('wind: the clock runs in serve and play, pauses in clear and over; wind start event at reset and after each levelUp', () => {
  const w = mk('normal', 1);
  const e0 = w.drainEvents();
  assert.strictEqual(e0.map(e => e.type).join(), 'wind');
  assert.deepStrictEqual([e0[0].start, e0[0].zone, e0[0].label, e0[0].ax], [true, 0, 'calm', 0]);
  const n0 = w.wind.next; windLog(w, 1); near(w.wind.next, n0 - 1, 1e-6, 'runs in serve');
  w.serve(); w.hearts = 99; const n1 = w.wind.next; steps(w, 60); near(w.wind.next, n1 - 0.5, 1e-6, 'runs in play');
  w.debugClear(0); assert.strictEqual(w.phase, 'clear');
  const n2 = w.wind.next, a2 = w.wind.ax; steps(w, 120); assert.strictEqual(w.wind.next, n2, 'paused in clear'); assert.strictEqual(w.wind.ax, a2);
  const r = runUntil(w, has('levelUp'), 3);
  const up = r.ev.findIndex(e => e.type === 'levelUp'), wi = r.ev.findIndex(e => e.type === 'wind');
  assert.ok(up >= 0 && wi === up + 1, 'wind right after levelUp');
  const ws = r.ev[wi]; assert.ok(ws.start === true && ws.zone === 1 && ws.ax !== 0);
  const seen = []; const w2 = mk('easy', 2); w2.drainEvents();
  for (let z = 1; z < 5; z++) { w2.gotoLevel(z); const e = of(w2.drainEvents(), 'wind'); assert.strictEqual(e.length, 1); seen.push(e[0].zone); }
  assert.deepStrictEqual(seen, [1, 2, 3, 0]);
  // over: the clock stops
  const o = empty('hard', 1); o.hearts = 1; park(o, 2); shoot(o, 12, 2, 0, -7); runUntil(o, has('gameOver'), 2);
  assert.strictEqual(o.phase, 'over'); const n3 = o.wind.next; steps(o, 240); assert.strictEqual(o.wind.next, n3);
});

test('wind: ax = fraction · ZONE_WIND.max · windK · tempo²; getState has windAx/windDir/windLabel/windNext; debugWind', () => {
  for (const d of ['easy', 'normal', 'hard']) for (let z = 0; z < 8; z++) {
    const w = mk(d, 5, { level: z }), s = 1 + 0.04 * (z % 4) + 0.06 * Math.floor(z / 4);
    near(w._windScale(), W.ZONE_WIND[z % 4].max * C.DIFF[d].windK * s * s, 1e-12);
    if (z) assert.ok(Math.abs(w.wind.target) <= w._windScale() + 1e-12 && Math.abs(w.wind.target) >= 0.5 * w._windScale() - 1e-12);
  }
  const w = mk('normal', 1, { level: 2 });
  w.debugWind(-0.7);
  assert.deepStrictEqual([w.wind.ax, w.wind.target, w.wind.from, w.wind.dir], [-0.7, -0.7, -0.7, -1]);
  assert.strictEqual(w.wind.easeT, C.WIND_EASE); assert.strictEqual(w.wind.next, W.ZONE_WIND[2].every[1]); assert.strictEqual(w.wind.pending, null);
  const st = w.getState();
  assert.deepStrictEqual([st.windAx, st.windDir, st.windLabel], [-0.7, -1, w.wind.label]); near(st.windNext, w.wind.next, 1e-3);
  w.update(H); near(w.wind.ax, -0.7, 1e-9, 'stays');
  for (const f of ['ax', 'target', 'from', 'easeT', 'dir', 'label', 'next', 'pending']) assert.ok(f in w.wind, 'wind.' + f);
});

test('wind: exact constant-acceleration step (x += vx·t + ax·t²/2, vx += ax·t); the apex height is unchanged by any wind', () => {
  const w = empty('normal', 2); w.debugWind(0.8);
  shoot(w, 6, 3, 1.5, 4); w.update(H);
  const g = w.gravity.g;
  near(w.ball.x, 6 + 1.5 * H + 0.4 * H * H, 1e-12); near(w.ball.vx, 1.5 + 0.8 * H, 1e-12);
  near(w.ball.y, 3 + 4 * H - 0.5 * g * H * H, 1e-12);
  for (const ax of [-1, -0.4, 0, 0.6, 1]) {
    const e = empty('normal', 1); hold(e); park(e, 8); e.ball.stuckOff = 0; e.update(H); e.debugWind(ax); e.serve();
    const r = flyToApex(e); near(r.apex, C.APEX_Y, 0.02 * C.APEX_H, 'apex with wind ' + ax);
    near(r.t, Math.sqrt(2 * C.APEX_H / e.gravity.g), 0.01);
    const dx = e.ball.x - 8; near(dx, 0.5 * ax * r.t * r.t, 0.02, 'leans downwind');
  }
});

test('wind: the drift over a full flight with the strongest wind is noticeable but reachable (≤ 3.5 u; ≈ 2–3.5 u windiest Normal; Easy gentler)', () => {
  const drift = {};
  for (const d of ['easy', 'normal', 'hard']) {
    drift[d] = [];
    for (let z = 0; z < 4; z++) {
      const w = empty(d, 1, { level: z }); hold(w); park(w, 8); w.ball.stuckOff = 0; w.update(H);
      w.debugWind(w._windScale()); w.serve(); w.drainEvents();
      w.paddle.w = 40;                           // a sail as wide as the field: catch it wherever it comes down
      const pe = of(runUntil(w, has('paddle'), 5).ev, 'paddle')[0];
      const dx = pe.x - 8; drift[d].push(dx);
      near(dx, 4 * C.APEX_H * w._windScale() / w.gravity.g, 0.05, 'Δx = 4·H·ax/g');
      assert.ok(dx <= 3.5 && dx > 0, d + ' z' + z + ' ' + dx);
    }
  }
  const mx = d => Math.max(...drift[d]);
  assert.ok(mx('normal') >= 2 && mx('normal') <= 3.5, 'windiest Normal ' + mx('normal'));
  assert.ok(mx('easy') < 0.85 * mx('normal'), 'Easy gentler ' + mx('easy'));
  assert.ok(drift.normal[0] < drift.normal[1] && drift.normal[1] < drift.normal[3] && drift.normal[3] < drift.normal[2], 'beach < jungle < frost < cliffs');
  // Pip (20 u/s) covers the windiest drift long before the ball comes down (≥ 2.4 s flight)
  assert.ok(mx('hard') / C.PADDLE_SPEED < 0.25);
});
test('parabola: every launch peaks at APEX_Y (±2 %) in every biome and difficulty (any wind); flight time ∝ 1/sqrt(g)', () => {
  const tsq = [];
  for (const d of ['easy', 'normal', 'hard']) for (let z = 0; z < 4; z++) {
    const w = empty(d, 1, { level: z }); hold(w); park(w, 8);
    w.ball.stuckOff = 0.25 * (w.paddle.w / 2 + C.BALL_R); w.update(H);
    w.serve();
    near(w.ball.vy, vyFor(w, LINE), 1e-9, 'launch vy = sqrt(2gH)');
    const r = flyToApex(w);
    assert.ok(Math.abs(r.apex - LINE) / C.APEX_H - 1 <= 0.02 && Math.abs(r.apex - LINE) / C.APEX_H - 1 >= -0.02, d + ' ' + z + ' apex ' + r.apex);
    near(r.t, Math.sqrt(2 * C.APEX_H / w.gravity.g), 0.01, 'time to apex');
    tsq.push(r.t * Math.sqrt(w.gravity.g));
    if (d === 'normal' && z === 0) near(r.t, 1.35, 0.02, 'Normal beach: sail → apex ≈ 1.35 s');
  }
  const m = tsq.reduce((a, b) => a + b) / tsq.length;
  for (const v of tsq) near(v / m, 1, 0.01, 't·sqrt(g) constant');
  // tempo scales speed ×s and g ×s²: same apex, flight time ÷s
  const a = empty('normal', 1); hold(a); park(a, 8); a.ball.stuckOff = 0; a.update(H); a.serve(); const ra = flyToApex(a);
  const b = empty('normal', 1, { level: 4 }); hold(b); park(b, 8); b.ball.stuckOff = 0; b.update(H); b.serve(); const rb = flyToApex(b);
  near(rb.apex, ra.apex, 0.02); near(ra.t / rb.t, 1.06, 0.01, 'round 2 is 6 % quicker');
});

// ---------- serve & paddle ----------
test('serve: ball sits at the pre-rolled offset (0.15–0.4 of reach, random side), serve() launches that arc, auto-serve after 3 s', () => {
  const sides = new Set();
  for (let s = 1; s <= 30; s++) {
    const w = mk('easy', s), reach = w.paddle.w / 2 + C.BALL_R, k = Math.abs(w.ball.stuckOff) / reach;
    assert.ok(k >= 0.15 - 1e-9 && k <= 0.4 + 1e-9, 'offset ' + k); sides.add(Math.sign(w.ball.stuckOff));
  }
  assert.strictEqual(sides.size, 2, 'both sides');
  const w = mk('easy', 4);
  assert.strictEqual(w.phase, 'serve'); assert.ok(w.ball.onPaddle); assert.strictEqual(w.ball.stuck, false);
  w.setPaddleTarget(4); steps(w, 120);
  near(w.ball.x, w.paddle.x + w.ball.stuckOff, 1e-9); near(w.ball.y, LINE, 1e-9);
  w.paddle.vx = 0;
  const offN = w.ball.stuckOff / (w.paddle.w / 2 + C.BALL_R);
  assert.strictEqual(w.serve(), true); assert.strictEqual(w.serve(), false);
  near(w.ball.vy, vyFor(w, LINE), 1e-9); near(w.ball.vx / w.ball.vy, offN * TAN, 1e-9, 'the arc for its offset');
  const w2 = mk('easy', 4);
  const r = runUntil(w2, has('serve'), 5);
  near(r.t, 3, 0.02); assert.strictEqual(w2.phase, 'play');
});

test('paddle: eases to the pointer target without overshoot, max 20 u/s; keys move at max speed', () => {
  const w = mk('normal', 1); park(w, 3);
  w.setPaddleTarget(13);
  let maxV = 0, maxX = 0;
  for (let i = 0; i < 240; i++) { w.update(H); maxV = Math.max(maxV, Math.abs(w.paddle.vx)); maxX = Math.max(maxX, w.paddle.x); }
  assert.ok(maxV <= C.PADDLE_SPEED + 1e-9 && maxV > 0.9 * C.PADDLE_SPEED, 'v ' + maxV);
  assert.ok(maxX <= 13 + 0.01, 'overshoot ' + maxX); near(w.paddle.x, 13, 0.01);
  w.movePaddle(-1); assert.strictEqual(w.paddle.target, null);
  steps(w, 30); near(w.paddle.vx, -C.PADDLE_SPEED, 0.5);
  assert.strictEqual(w.paddle.face, 'left');
  w.movePaddle(0); steps(w, 60); near(w.paddle.vx, 0, 0.05);
  w.setPaddleTarget(-5); steps(w, 240); near(w.paddle.x, w.paddle.w / 2, 1e-6, 'clamped to the wall');
  assert.strictEqual(w.paddle.face, 'idle');
});

// ---------- sail bounce ----------
test('sail bounce: vy = sqrt(2gH) always; vx = offN·tan 40°·vy (centre straight up, edge 40°); squash; combo resets', () => {
  const c = bounceAt(0);
  near(c.b.vx, 0, 1e-9); near(c.b.vy, vyFor(c.w, LINE), 1e-9); near(c.ev.off, 0, 0.02);
  assert.ok(c.w.paddle.squash > 0.9, 'squash ' + c.w.paddle.squash);
  steps(c.w, 30); assert.ok(c.w.paddle.squash > 0 && c.w.paddle.squash < 0.15, 'decayed ' + c.w.paddle.squash);
  steps(c.w, 120); assert.strictEqual(c.w.paddle.squash, 0);
  for (const off of [0.999, -0.5, 0.25]) {
    const e = bounceAt(off);
    near(e.b.vy, vyFor(e.w, LINE), 1e-9, 'same apex for every offset');
    near(e.b.vx / e.b.vy, e.ev.off * TAN, 1e-9, 'offset ' + off);
  }
  near(Math.atan2(bounceAt(0.999).b.vx, bounceAt(0.999).b.vy) / DEG, C.MAX_ANGLE, 0.5, 'edge angle');
  assert.strictEqual(c.w.combo, 0);
});

test('sail bounce: a moving Pip nudges the arc a little (≤ 0.2 of the edge); a miss beside Pip falls through', () => {
  for (const v of [20, -20, 4]) {
    const w0 = empty('normal', 3); park(w0, 8); w0.movePaddle(Math.sign(v));
    w0.paddle.vx = v;
    shoot(w0, 8 + v * 0.06, LINE + 0.3, 0, -7);
    if (Math.abs(v) < 10) { w0.movePaddle(0); w0.keyDir = 0; }
    const r0 = runUntil(w0, has('paddle'), 1);
    const pe = of(r0.ev, 'paddle')[0]; assert.ok(pe);
    const nudge = w0.ball.vx / w0.ball.vy / TAN - pe.off;
    assert.ok(Math.sign(nudge) === Math.sign(v) && Math.abs(nudge) <= C.NUDGE_MAX + 1e-6, 'nudge ' + nudge + ' v ' + v);
  }
  const w = empty('normal', 3); park(w, 8);
  shoot(w, 8 + w.paddle.w / 2 + C.BALL_R + 0.05, 2, 0, -7);
  const r = runUntil(w, has('ballLost'), 2);
  assert.strictEqual(of(r.ev, 'paddle').length, 0);
});

test('elastic: walls flip vx, the ceiling flips vy, a block side keeps |v|; energy is conserved through each bounce', () => {
  const w = empty('normal', 2);
  shoot(w, 15, 3, 6, 4);
  const e0 = energy(w, w.ball);
  const r = runUntil(w, has('wall'), 1);
  assert.strictEqual(of(r.ev, 'wall')[0].side, 'right'); near(w.ball.vx, -6, 1e-9); near(energy(w, w.ball), e0, 0.02 * e0);
  shoot(w, 1, 3, -6, 4); runUntil(w, has('wall'), 1); near(w.ball.vx, 6, 1e-9);
  shoot(w, 8, 7.6, 1, 6);
  const c0 = energy(w, w.ball);
  const rc = runUntil(w, has('wall'), 1);
  assert.strictEqual(of(rc.ev, 'wall')[0].side, 'top'); assert.ok(w.ball.vy < 0); near(energy(w, w.ball), c0, 0.02 * c0);
  // a block's left side
  const wb = mk('normal', 1);
  const k = wb.bricks.find(b => b.row === 3); only(wb, k); k.hp = 99; wb.drainEvents();
  shoot(wb, k.x - 1.5, k.y, 8, 0.5);
  const s0 = Math.hypot(8, 0.5), eb = energy(wb, wb.ball);
  runUntil(wb, has('brick'), 1);
  assert.ok(wb.ball.vx < 0, 'reflected back'); near(energy(wb, wb.ball), eb, 0.02 * eb);
  near(Math.abs(wb.ball.vx), 8, 1e-9);
  assert.ok(Math.hypot(wb.ball.vx, wb.ball.vy) > 0.9 * s0);
});

test('block top: a ball landing softly on a block top leaves upward at ≥ 1.5 u/s (never rests on it)', () => {
  const w = mk('normal', 1);
  const k = w.bricks.find(b => b.row === 3); only(w, k); k.hp = 99; w.drainEvents();
  shoot(w, k.x, k.y + k.h / 2 + C.BALL_R + 0.02, 0, -0.3);
  runUntil(w, has('brick'), 1);
  assert.ok(w.ball.vy >= C.MIN_TOP_VY - 1e-9, 'vy ' + w.ball.vy);
  const r = runUntil(w, has('brick'), 2);
  assert.ok(of(r.ev, 'brick').length === 1, 'bounces on it again, each a hit');
});

test('no tunnelling at the max tempo (Hard, Frosty Isle, round 4, full rally ramp, strong wind): a block is always hit', () => {
  const w0 = mk('hard', 1, { level: 15 }); w0.lifeHits = 1e4; w0._updateGravity();
  const v0 = w0._launch(8, LINE, 1, 20, false), s = Math.hypot(v0.vx, v0.vy) + 2;
  assert.ok(s > 20 && s <= C.V_MAX, 'max launch speed ' + s);
  for (let i = 0; i < 40; i++) {
    const w = mk('hard', 1, { level: 15 }); w.lifeHits = 1e4; w._updateGravity(); w.debugWind(1.2 * (i % 2 ? 1 : -1));
    const k = w.bricks.find(b => b.row === 3 && b.x > 2.5 && b.x < 6);
    const spare = only(w, k); spare.x = 15; spare.y = 7.75;
    k.hp = 99;                         // stays solid after the hit, so 'never inside' is meaningful
    w.drainEvents();
    const ang = (-55 + i * 110 / 39) * DEG;
    const dir = i % 3;   // 0 from below, 1 from above, 2 from the side
    let x0, y0, vx, vy;
    if (dir === 0) { x0 = k.x - Math.sin(ang) * 1.5; y0 = k.y - 1.5; vx = Math.sin(ang) * s; vy = Math.cos(ang) * s; }
    else if (dir === 1) { x0 = k.x - Math.sin(ang) * 1.0; y0 = k.y + 1.0; vx = Math.sin(ang) * s; vy = -Math.cos(ang) * s; }
    else {
      const a2 = (22 + (i % 7) * 7.7) * DEG * (i % 2 ? 1 : -1), tx = k.x - 0.7, ty = k.y + ((i % 5) - 2) * 0.1;
      vx = Math.sin(Math.abs(a2)) * s; vy = Math.cos(a2) * s * Math.sign(a2);
      x0 = tx - vx / s * 1.5; y0 = ty - vy / s * 1.5;
    }
    shoot(w, x0, y0, vx, vy);
    const r = runUntil(w, has('brick'), 0.6);
    assert.strictEqual(of(r.ev, 'brick').length, 1, 'case ' + i + ' dir ' + dir);
    const b = w.ball;
    if (dir === 0) assert.ok(b.vy < 0 && b.y < k.y, 'reflected down ' + i);
    if (dir === 1) assert.ok(b.vy > 0 && b.y > k.y, 'reflected up ' + i);
    for (let j = 0; j < 30; j++) {
      w.update(H);
      assert.ok(!(Math.abs(b.x - k.x) < k.w / 2 && Math.abs(b.y - k.y) < k.h / 2), 'inside ' + i);
    }
  }
});

test('a corner between two neighbours can break both, with a single reflection', () => {
  const w = mk('normal', 1);
  const row = w.bricks.filter(b => b.row === 4 && b.kind === 'block').sort((a, b) => a.x - b.x);
  const pair = row.find((b, i) => row[i + 1] && Math.abs(row[i + 1].x - b.x - 1.48) < 1e-6);
  const nb = row[row.indexOf(pair) + 1];
  for (const b of w.bricks) b.alive = false;
  pair.alive = nb.alive = true;
  const spare = w.bricks.find(b => b.row === 0); spare.alive = true; spare.x = 15;
  shoot(w, (pair.x + nb.x) / 2, pair.y - 1, 0, 7);
  const r = runUntil(w, has('brick'), 1);
  assert.strictEqual(of(r.ev, 'brick').length, 2);
  assert.ok(w.ball.vy < 0);
});

// ---------- previewArc ----------
test('previewArc: points every 0.05 s match the real serve, a compass release and a windy serve (≤ 0.05 u) up to the first contact; pure', () => {
  const check = (w, launch) => {
    const before = JSON.stringify(w.getState()) + w.rng.state;
    const pts = w.previewArc();
    assert.strictEqual(JSON.stringify(w.getState()) + w.rng.state, before, 'pure');
    assert.ok(pts.length >= 3);
    near(pts[0].x, w.ball.x, 1e-9); near(pts[0].y, LINE, 1e-9);
    launch();
    let i = 1, n = 0, contact = null;
    while (i < pts.length - 1) {
      const ev = steps(w, 6); n += 6;
      if (ev.some(e => ['wall', 'brick', 'paddle', 'net'].includes(e.type))) { contact = ev; break; }
      const d = Math.hypot(w.ball.x - pts[i].x, w.ball.y - pts[i].y);
      assert.ok(d <= 0.05, 'point ' + i + ' off by ' + d);
      i++;
    }
    return { pts, n, contact };
  };
  // a serve into the full Palm Beach: the arc ends on a block, and the real ball hits one right there
  const w = mk('normal', 3); hold(w); park(w, 5); w.update(H);
  const a = check(w, () => w.serve());
  const last = a.pts[a.pts.length - 1];
  const r = runUntil(w, e => e.some(x => ['wall', 'brick'].includes(x.type)), 2);
  const b = of(r.ev, 'brick')[0];
  assert.ok(b, 'the real ball hits a block');
  assert.ok(Math.hypot(w.ball.px - last.x, w.ball.py - last.y) < 0.2, 'contact where the arc ends');
  // empty field, Normal Frosty Isle in a steady wind: a long wall-bound arc, maxT respected
  const e = empty('normal', 4, { level: 3 }); hold(e); park(e, 4); e.ball.stuckOff = 0.9 * (e.paddle.w / 2 + C.BALL_R); e.update(H); e.debugWind(-0.5);
  const pe = e.previewArc(undefined, 0.6); near((pe.length - 1) * 0.05, 0.6, 0.051, 'maxT');
  check(e, () => e.serve());
  // a held ball (compass) at an offset, released by serve()
  const s = stickAt('normal', -0.7).w; s.ball.stuckT = 99;
  park(s, 9); steps(s, 2);
  const ps = check(s, () => s.serve());
  assert.ok(ps.pts.length > 5);
  // in a steady wind (no blocks in the way): the arc leans downwind and the real flight follows it
  for (const ax of [0.8, -0.8]) {
    const v = empty('normal', 6, { level: 2 }); hold(v); park(v, 8); v.ball.stuckOff = 0.1; v.update(H); v.debugWind(ax);
    const pv = v.previewArc(undefined, 1.6);
    v.debugWind(0); const calm = v.previewArc(undefined, 1.6); v.debugWind(ax);
    assert.strictEqual(Math.sign(pv[pv.length - 1].x - calm[calm.length - 1].x), Math.sign(ax), 'leans downwind');
    const last = pv[pv.length - 1], t = (pv.length - 1) * 0.05, vx0 = 0.1 / (v.paddle.w / 2 + C.BALL_R) * TAN * vyFor(v, LINE);
    near(last.x, 8.1 + vx0 * t + 0.5 * ax * t * t, 1e-6, 'analytic wind-bent parabola');
    check(v, () => v.serve());
  }
  // the guide for any offset from any paddle x (as the bot uses it)
  const q = empty('easy', 1); const pq = q.previewArc(0, 1.6, 3);
  near(pq[0].x, 3, 1e-9); near(pq[1].x, 3, 1e-9); assert.ok(pq[1].y > pq[0].y);
});
// ---------- scoring ----------
test('scoring: block 10, tough 2×10, combo +5 from the 3rd block', () => {
  const w = mk('normal', 1); w.drainEvents();
  const bl = w.bricks.filter(b => b.kind === 'block' && b.row >= 4);
  const s0 = w.score;
  const e1 = hitOnce(w, bl[0]); assert.strictEqual(e1.pts, 10); assert.ok(e1.broken); assert.strictEqual(w.score - s0, 10);
  const e2 = hitOnce(w, bl[1]); assert.strictEqual(e2.pts, 10); assert.strictEqual(e2.combo, 2);
  const e3 = hitOnce(w, bl[2]); assert.strictEqual(e3.pts, 15); assert.strictEqual(e3.combo, 3);
  const w2 = empty('normal', 1, { level: 1 });
  const tk = w2.bricks.find(b => b.kind === 'tough') || Object.assign(w2.bricks[0], { kind: 'tough' });
  tk.alive = true; tk.hp = 2;
  const keep = w2.bricks.find(b => b !== tk); keep.alive = true; keep.x = 1; keep.y = 7.75;  // so the zone isn't cleared
  w2.combo = 0;
  const t1 = hitOnce(w2, tk); assert.strictEqual(t1.broken, false); assert.strictEqual(t1.hp, 1); assert.strictEqual(t1.pts, 10);
  steps(w2, 12); w2.combo = 0;
  const t2 = hitOnce(w2, tk); assert.strictEqual(t2.broken, true); assert.strictEqual(t2.pts, 10); assert.ok(!tk.alive);
});

test('gem drop rates: block ≈ 25 %, tough ≈ 50 % (on break), gem block 100 %, magnet block → a bubble', () => {
  const rate = { block: [0, 0], tough: [0, 0] };
  for (let s = 1; s <= 600; s++) {
    for (const kind of ['block', 'tough']) {
      const w = empty('normal', s);
      const k = w.bricks[5], spare = w.bricks[0];
      k.alive = spare.alive = true; spare.x = 15; spare.y = 7.75; k.x = 4; k.y = 6;
      k.kind = kind; k.hp = 1;
      w._hitBrick(k);
      rate[kind][0]++; if (w.gems.length) rate[kind][1]++;
      assert.strictEqual(w.powerups.length, 0);
    }
  }
  near(rate.block[1] / rate.block[0], 0.25, 0.05, 'block');
  near(rate.tough[1] / rate.tough[0], 0.5, 0.06, 'tough');
  for (let s = 1; s <= 20; s++) {
    for (const kind of ['gem', 'magnet']) {
      const w = empty('normal', s);
      const k = w.bricks[5], spare = w.bricks[0];
      k.alive = spare.alive = true; spare.x = 15; k.kind = kind; k.hp = 1;
      w._hitBrick(k);
      const ev = w.drainEvents();
      if (kind === 'gem') { assert.strictEqual(w.gems.length, 1); assert.strictEqual(of(ev, 'gemSpawn').length, 1); }
      else { assert.strictEqual(w.powerups.length, 1); assert.strictEqual(w.gems.length, 0); assert.strictEqual(of(ev, 'magnetSpawn').length, 1); }
    }
  }
  // the first hit of a tough block never drops anything
  const w = empty('normal', 1); const k = w.bricks[5]; k.alive = true; k.kind = 'tough'; k.hp = 2; w.bricks[0].alive = true;
  for (let i = 0; i < 1; i++) w._hitBrick(k);
  assert.strictEqual(w.gems.length, 0);
});

test('coins: pop up, flutter down at ≈ 2.2 u/s (own fall) with sway, a small rot wobble and a ≈ 10 rad/s flip; caught for +25', () => {
  const colours = new Set();
  for (let s = 1; s <= 30; s++) { const w = empty('normal', s); w._spawnGem(5, 6); colours.add(w.gems[0].color); }
  assert.deepStrictEqual([...colours].sort(), [0, 1, 2]);
  const w = empty('normal', 1); hold(w); park(w, 14);
  w._spawnGem(4, 6.5);
  const g = w.gems[0], x0 = g.x, y0 = g.y;
  assert.ok(g.vy > 1.4, 'pops up');
  let maxY = 0, minVy = 0, maxDx = 0, rmin = 9, rmax = -9;
  for (let i = 0; i < 180; i++) { w.update(H); maxY = Math.max(maxY, g.y); minVy = Math.min(minVy, g.vy); maxDx = Math.max(maxDx, Math.abs(g.x - x0)); rmin = Math.min(rmin, g.rot); rmax = Math.max(rmax, g.rot); }
  assert.ok(maxY > y0 + 0.1 && maxY < y0 + 0.4, 'hop ' + (maxY - y0));
  assert.ok(minVy >= -C.GEM_FALL - 1e-6 && minVy < -2.0, 'terminal ' + minVy);
  assert.ok(maxDx > 0.05 && maxDx < 1.2, 'sway ' + maxDx); assert.strictEqual(g.pulled, false);
  assert.ok(rmax - rmin > 0.2 && Math.max(Math.abs(rmin), Math.abs(rmax)) < 0.5, 'small wobble ' + rmin + '…' + rmax);
  const f0 = g.flap; w.update(H); let df = g.flap - f0; if (df < 0) df += 2 * Math.PI;
  near(df / H, 10, 1.1, 'flip rad/s'); assert.ok(g.flap >= 0 && g.flap < 2 * Math.PI);
  park(w, g.x); const s0 = w.score;
  const r = runUntil(w, has('gemCatch'), 4);
  const c = of(r.ev, 'gemCatch')[0];
  assert.ok(c); assert.strictEqual(c.pts, 25); assert.strictEqual(c.count, 1); assert.ok(c.color >= 0 && c.color <= 2);
  assert.strictEqual(w.score - s0, 25); assert.strictEqual(w.gemCount, 1); assert.strictEqual(w.paddle.face, 'cheer');
  // a coin far from Pip is missed
  park(w, 14); w._spawnGem(3, 5);
  const m = runUntil(w, has('gemMiss'), 6);
  assert.strictEqual(of(m.ev, 'gemMiss').length, 1); assert.strictEqual(w.stats.gemsMissed, 1);
});

test('coins and compass bubbles drift with the wind (sign follows it, ≈ 0.8–1.9 u/s in a strong gust, 0 in calm)', () => {
  const drift = (diff, ax, kind) => {
    const w = empty(diff, 2, { level: 2 }); hold(w); park(w, 14); w.debugWind(ax);
    if (kind === 'magnet') w._spawnBubble(8, 7.5); else w._spawnGem(8, 7.5);
    const it = (kind === 'magnet' ? w.powerups : w.gems)[0];
    steps(w, 240); const x1 = it.x; steps(w, 60);
    return { v: (it.x - x1) / 0.5, vx: it.vx };
  };
  for (const kind of ['gem', 'magnet']) {
    const k = C.GEM_G / (kind === 'magnet' ? C.BUBBLE_FALL : C.GEM_FALL);
    for (const ax of [0.8, -0.8, 0.4]) {
      const d = drift('normal', ax, kind);
      assert.strictEqual(Math.sign(d.vx), Math.sign(ax), kind + ' drifts downwind');
      near(d.vx, C.ITEM_WIND_K * ax / k, 0.06, kind + ' terminal drift = K·ax/k');
    }
    near(drift('normal', 0, kind).vx, 0, 1e-6, 'calm: no drift');
  }
  const strong = drift('normal', mk('normal', 1, { level: 2 })._windScale(), 'gem').vx;
  assert.ok(strong >= 0.8 && strong <= 1.9, 'windiest Normal gust ' + strong);
  const easy = drift('easy', mk('easy', 1, { level: 2 })._windScale(), 'gem').vx;
  assert.ok(easy >= 0.35 && easy < strong, 'Easy ' + easy);
});
test('compass bubble: falls slower (≈ 1.8 u/s, wobbles), catch → magnet.t = max (refreshes), a miss is reported', () => {
  const w = empty('easy', 1); hold(w); park(w, 14);
  w._spawnBubble(4, 6.5);
  const u = w.powerups[0]; let minVy = 0, wob0 = u.wob;
  for (let i = 0; i < 300; i++) { w.update(H); minVy = Math.min(minVy, u.vy); }
  assert.ok(minVy >= -C.BUBBLE_FALL - 1e-6 && minVy < -1.6, 'terminal ' + minVy); assert.ok(u.wob !== wob0);
  park(w, u.x);
  const r = runUntil(w, has('magnetGet'), 4);
  const g = of(r.ev, 'magnetGet')[0]; assert.ok(g); near(g.t, 12, 1e-9);
  assert.strictEqual(w.magnet.max, 12); assert.ok(w.magnet.t > 11.9); assert.strictEqual(w.paddle.face, 'magnet');
  steps(w, 240); const t1 = w.magnet.t; assert.ok(t1 < 10.1);
  w.debugDrop('magnet'); runUntil(w, has('magnetGet'), 4); assert.ok(w.magnet.t > 11.5, 'refreshed ' + w.magnet.t);
  assert.strictEqual(w.stats.magnets, 2);
  const w2 = empty('normal', 1); hold(w2); park(w2, 14); w2._spawnBubble(2, 5);
  const m = runUntil(w2, has('magnetMiss'), 8); assert.strictEqual(of(m.ev, 'magnetMiss').length, 1);
});

test('compass pull: a coin 5 u to the side curves smoothly into Pip (no teleport); without the magnet it is missed', () => {
  const run = (magnet) => {
    const w = empty('normal', 2); hold(w); park(w, 9);
    if (magnet) w.debugMagnet();
    w.drainEvents();
    w._spawnGem(3.6, 5.6);                       // starts just out of the compass's 6 u range: falls, then curves in
    const g = w.gems[0], path = [];
    const r = runUntil(w, e => { path.push([g.x, g.y, g.pulled]); return e.some(x => x.type === 'gemCatch' || x.type === 'gemMiss'); }, 6);
    return { r, path, w };
  };
  const off = run(false); assert.strictEqual(of(off.r.ev, 'gemMiss').length, 1);
  const on = run(true);
  assert.strictEqual(of(on.r.ev, 'gemCatch').length, 1, 'caught');
  assert.ok(on.path.some(p => p[2]), 'pulled');
  let maxStep = 0;
  for (let i = 1; i < on.path.length; i++) maxStep = Math.max(maxStep, Math.hypot(on.path[i][0] - on.path[i - 1][0], on.path[i][1] - on.path[i - 1][1]));
  assert.ok(maxStep <= (C.MAGNET_VMAX + C.GEM_SWAY[1]) * H + 1e-6, 'no teleport, step ' + maxStep);
  // curved: the path bends away from the straight chord start → end
  const a = on.path[0], b = on.path[on.path.length - 1];
  let dev = 0;
  for (const p of on.path) dev = Math.max(dev, Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / Math.hypot(b[0] - a[0], b[1] - a[1]));
  assert.ok(dev > 0.3, 'curve deviation ' + dev);
  near(on.r.t, 2.2, 1.0, 'flies in quickly');
});

test('compass hold: a falling ball sticks (offset kept, follows Pip), serve() releases it at the offset angle', () => {
  const { w, r } = stickAt('normal', 0.6);
  const st = of(r.ev, 'stick')[0]; assert.ok(st, 'stick'); assert.strictEqual(of(r.ev, 'paddle').length, 0);
  const b = w.ball;
  assert.ok(b.stuck && b.onPaddle); near(b.stuckOff, 0.6, 0.08); near(b.stuckT, C.STICK_T, 0.02);
  assert.strictEqual(w.stats.catches, 1); assert.ok(w.paddle.squash > 0.9); assert.strictEqual(w.phase, 'play');
  w.setPaddleTarget(5); steps(w, 40);
  near(b.x, w.paddle.x + b.stuckOff, 1e-9); near(b.y, C.PADDLE_Y + C.BALL_R, 1e-9);
  assert.strictEqual(w.getState().ball.stuck, true);
  park(w, w.paddle.x); steps(w, 2);
  assert.strictEqual(w.serve(), true);
  const ev = w.drainEvents(), rel = of(ev, 'release')[0];
  assert.ok(rel && rel.auto === false);
  assert.ok(!b.stuck && !b.onPaddle && b.vy > 0);
  const reach = w.paddle.w / 2 + C.BALL_R;
  near(b.vx / b.vy, (b.stuckOff / reach) * TAN, 1e-6, 'the arc for its offset');
  near(b.vy, vyFor(w, LINE), 1e-9, 'a normal launch'); near(Math.hypot(b.vx, b.vy), b.speed, 1e-9);
  assert.strictEqual(w.serve(), false, 'nothing to release now');
});

test('compass hold: auto-release after 1.5 s; release at once when the magnet ends; no sticking in its last 0.3 s', () => {
  const a = stickAt('normal', -0.4).w;
  const r = runUntil(a, has('release'), 3);
  near(r.t, C.STICK_T, 0.02); assert.strictEqual(of(r.ev, 'release')[0].auto, true);
  assert.ok(a.ball.vy > 0 && a.ball.vx < 0, 'left offset goes left');
  // the magnet runs out while stuck
  const b = stickAt('normal', 0.2).w;
  b.magnet.t = 0.5; b.ball.stuckT = 1.4;
  const r2 = runUntil(b, has('release'), 2);
  near(r2.t, 0.5, 0.02); assert.ok(of(r2.ev, 'magnetEnd').length === 1 && of(r2.ev, 'release')[0].auto === true);
  assert.ok(!b.ball.stuck && b.ball.vy > 0); assert.strictEqual(b.magnet.t, 0);
  // the last 0.3 s: a normal bounce
  const c = empty('normal', 5); park(c, 8); c.debugMagnet(); c.magnet.t = 0.29; c.drainEvents();
  shoot(c, 8, 1.75, 0, -7);
  const r3 = runUntil(c, e => e.some(x => x.type === 'stick' || x.type === 'paddle'), 1);
  assert.strictEqual(of(r3.ev, 'paddle').length, 1); assert.strictEqual(of(r3.ev, 'stick').length, 0);
  // a stuck ball is never lost, however long
  const d = stickAt('easy', 0).w; d.ball.stuckT = 1e9; d.magnet.t = 1e9;
  const r4 = steps(d, 120 * 20); assert.strictEqual(of(r4, 'ballLost').length, 0); assert.ok(d.ball.stuck);
});

test('compass timer: magnetWarn at 2 s left, magnetEnd at 0, Easy 12 s / Normal 10 s / Hard 8 s', () => {
  for (const [d, T] of [['easy', 12], ['normal', 10], ['hard', 8]]) {
    const w = empty(d, 1); hold(w); w.debugMagnet();
    const ev = w.drainEvents(); assert.strictEqual(of(ev, 'magnetGet')[0].t, T);
    const r1 = runUntil(w, has('magnetWarn'), 20); near(r1.t, T - 2, 0.02);
    const r2 = runUntil(w, has('magnetEnd'), 5); near(r2.t, 2, 0.02);
    assert.strictEqual(w.magnet.t, 0); assert.notStrictEqual(w.paddle.face, 'magnet');
  }
});

test('face priority: oops > cheer > magnet > left/right > idle', () => {
  const w = empty('normal', 1); hold(w); park(w, 8);
  w.debugMagnet(); w.update(H); assert.strictEqual(w.paddle.face, 'magnet');
  w.movePaddle(1); steps(w, 10); assert.strictEqual(w.paddle.face, 'magnet', 'magnet beats moving');
  w.paddle.cheer = 0.5; w.update(H); assert.strictEqual(w.paddle.face, 'cheer');
  w.paddle.oops = 0.5; w.update(H); assert.strictEqual(w.paddle.face, 'oops');
  w.magnet.t = 0; w.paddle.cheer = 0; w.paddle.oops = 0; w.update(H); assert.strictEqual(w.paddle.face, 'right');
});

// ---------- zones ----------
test('biome clear: +100 + 20/heart, +1 heart, "clear" 2.5 s, then levelUp + wind start into the next biome (tempo +4 %, +6 %/round)', () => {
  const w = mk('normal', 1);
  w.debugClear(1);
  const last = w.bricks.find(b => b.alive);
  last.hp = 1; last.kind = 'block';
  w.combo = 0; const h0 = w.hearts, s0 = w.score;
  w._spawnGem(8, 3);                                    // a gem still falling stays catchable in 'clear'
  const e = hitOnce(w, last); assert.ok(e.broken);
  assert.strictEqual(w.phase, 'clear'); assert.strictEqual(w.ball, null);
  assert.strictEqual(w.hearts, h0 + 1);
  assert.strictEqual(w.score - s0, 10 + 100 + 20 * h0);
  assert.strictEqual(w.stats.zoneTimes.length, 1); assert.strictEqual(w.paddle.face, 'cheer');
  assert.ok(w.gems.length >= 1);
  const r = runUntil(w, has('levelUp'), 4);
  near(r.t, C.CLEAR_T, 0.02);
  const up = of(r.ev, 'levelUp')[0];
  assert.deepStrictEqual([up.level, up.zone, up.loop], [1, 1, 0]);
  const wi = of(r.ev, 'wind').find(e => e.start); assert.ok(wi && wi.zone === 1 && wi.ax !== 0);
  assert.ok(r.ev.indexOf(wi) === r.ev.indexOf(up) + 1, 'right after levelUp');
  assert.strictEqual(w.phase, 'serve'); assert.strictEqual(w.bricksLeft(), W.LAYOUTS[1].join('').replace(/\./g, '').length);
  assert.strictEqual(w.net.saves, C.DIFF.normal.netSaves); assert.strictEqual(w.gems.length, 0);
  near(w.gravity.g, 6.9 * 1.04 * 1.04, 1e-9, 'tempo +4 % per biome (g ×1.04²)');
  w.gotoLevel(4); assert.deepStrictEqual([w.zone, w.loop], [0, 1]); near(w.gravity.g, 6.9 * 1.06 * 1.06, 1e-9, '+6 % per round');
  assert.notStrictEqual(w.wind.target, 0, 'round 2 Palm Beach starts with a wind (only level 0 starts calm)');
});

// ---------- hearts ----------
test('hearts: lose one when the ball is lost (serve again), game over at 0', () => {
  const w = empty('hard', 1);
  assert.strictEqual(w.hearts, 3); assert.strictEqual(w.net.saves, 0);
  park(w, 2);
  shoot(w, 12, 2, 0, -7);
  const r = runUntil(w, has('heartLost'), 2);
  assert.ok(of(r.ev, 'ballLost').length === 1); assert.strictEqual(w.hearts, 2);
  assert.strictEqual(w.phase, 'serve'); assert.strictEqual(w.paddle.face, 'oops');
  for (let i = 0; i < 2; i++) { shoot(w, 12, 2, 0, -7); runUntil(w, has('heartLost'), 2); }
  assert.strictEqual(w.hearts, 0); assert.strictEqual(w.phase, 'over'); assert.strictEqual(w.ball, null);
  steps(w, 2);
  assert.strictEqual(w.serve(), false);
});

test('net: the rope-net relaunches the ball (a normal launch to the same apex) 16× per biome on Easy, 1× on Normal, never on Hard', () => {
  for (const [d, N] of [['easy', 16], ['normal', 1], ['hard', 0]]) {
    const w = empty(d, 1); park(w, 2);
    assert.strictEqual(w.net.saves, N);
    for (let i = 0; i < N; i++) {
      shoot(w, 12, 2, 0, -6.2);
      const r = runUntil(w, e => e.some(x => x.type === 'net' || x.type === 'ballLost'), 2);
      const n = of(r.ev, 'net')[0]; assert.ok(n, d + ' save ' + i); assert.strictEqual(n.savesLeft, N - 1 - i);
      near(w.ball.vy, vyFor(w, C.NET_Y), 1e-9); assert.strictEqual(w.hearts, 3);
      assert.ok(Math.abs(w.ball.vx / w.ball.vy) <= TAN * 0.4 + 1e-9 && Math.sign(w.ball.vx) === Math.sign(8 - w.ball.x), 'toward the middle');
      if (i === 0) { const a = flyToApex(w); near(a.apex, C.APEX_Y, 0.02 * C.APEX_H, 'same apex'); }
    }
    shoot(w, 12, 2, 0, -6.2);
    const r = runUntil(w, has('ballLost'), 2);
    assert.strictEqual(of(r.ev, 'ballLost').length, 1); assert.strictEqual(w.hearts, 2);
    w.gotoLevel(1); assert.strictEqual(w.net.saves, N, 'refilled per zone');
  }
});

test('hearts: +1 per 10 gems, max 5', () => {
  const w = empty('normal', 1); park(w, 8); hold(w);
  let gains = 0;
  for (let i = 0; i < 40; i++) {
    w._spawnGem(8, 1.5);
    const r = runUntil(w, has('gemCatch'), 2);
    gains += of(r.ev, 'heartGain').filter(e => e.why === 'gems').length;
  }
  assert.strictEqual(w.gemCount, 40); assert.strictEqual(w.hearts, 5); assert.strictEqual(gains, 2);
});

// ---------- anti-stall ----------
test('anti-stall: a ball bouncing straight up and down in an empty column still finds the last block', () => {
  const w = mk('normal', 1);
  const k = w.bricks.find(b => b.col === 0 || b.col === 9) || w.bricks[0];
  for (const b of w.bricks) if (b !== k) b.alive = false;
  k.hp = 1;
  park(w, 8); w.hearts = 1e6;
  shoot(w, 8, 4, 0, -7.6);
  // Pip follows the ball perfectly (centre hits only = straight up, the worst case for a stall)
  const r = runUntil(w, (e, w2) => { if (w2.ball) w2.setPaddleTarget(w2.ball.x); return e.some(x => x.type === 'brick'); }, 60);
  assert.ok(of(r.ev, 'brick').length >= 1, 'no hit in 60 s');
});

test('anti-stall: the stall clock runs through a magnet stick, and a release during a stall steers toward the last block', () => {
  // a ball stuck at Pip's centre with the only block far to the left: an unaimed release goes straight up
  const w = mk('normal', 1);
  const k = w.bricks.find(b => b.col === 1) || w.bricks[0];
  for (const b of w.bricks) b.alive = b === k;
  park(w, 12); w.hearts = 1e6; w.debugMagnet(); w.drainEvents();
  shoot(w, 12, 3, 0, -7);
  const r = runUntil(w, e => e.some(x => x.type === 'stick' || x.type === 'paddle'), 1);
  assert.ok(of(r.ev, 'stick').length === 1, 'stick');
  w.noBrickT = C.ANTI_STALL * 2 + 0.1;          // a long stall: the release aims fully at the block
  const before = w.noBrickT;
  w.ball.stuckOff = 0; assert.strictEqual(w.serve(), true);
  assert.ok(w.noBrickT >= before, 'release keeps the stall clock (' + w.noBrickT + ')');
  assert.ok(w.ball.vx < -1, 'release steered left toward the block, got vx ' + w.ball.vx.toFixed(2));
  // a block within reach (an arc reaches |dx| ≤ tan40°·vy·t ≈ 5 u by row 1): the fully steered arc (ballistic solve) hits it
  for (const col of [3, 4, 6, 8]) {
    const w3 = mk('normal', 1); const k3 = w3.bricks.find(b => b.col === col && b.row === 1);
    for (const b of w3.bricks) b.alive = b === k3;
    park(w3, k3.x + (col < 5 ? 4 : -4));   // 4 u away: off the straight-up line, within an arc's reach
    w3.hearts = 1e6; w3.debugMagnet(); w3.drainEvents();
    shoot(w3, w3.paddle.x, 3, 0, -7); runUntil(w3, has('stick'), 1);
    w3.noBrickT = C.ANTI_STALL * 2 + 0.1; w3.ball.stuckOff = 0; w3.serve();
    const hit = runUntil(w3, e => e.some(x => x.type === 'brick' || x.type === 'paddle' || x.type === 'wall'), 3);
    assert.ok(of(hit.ev, 'brick').length === 1, 'the arc hits the block in column ' + col);
  }
  // the solve includes the wind: in a strong cross-wind the fully steered arc still hits the block
  for (const [col, ax] of [[2, 0.9], [7, -0.9], [3, -0.9], [6, 0.9]]) {
    const w4 = mk('normal', 1, { level: 2 }); const k4 = w4.bricks.find(b => b.col === col && b.row === w4.bricks.reduce((m, b) => Math.max(m, b.row), 0)) || w4.bricks.find(b => b.col === col);
    for (const b of w4.bricks) b.alive = b === k4;
    park(w4, k4.x + (col < 5 ? 3 : -3)); w4.hearts = 1e6; w4.debugMagnet(); w4.debugWind(ax); w4.drainEvents();
    shoot(w4, w4.paddle.x, 3, 0, -7); runUntil(w4, has('stick'), 1);
    w4.debugWind(ax); w4.noBrickT = C.ANTI_STALL * 2 + 0.1; w4.ball.stuckOff = 0; w4.serve();
    const hit = runUntil(w4, e => e.some(x => x.type === 'brick' || x.type === 'paddle' || x.type === 'wall'), 3);
    assert.ok(of(hit.ev, 'brick').length === 1, 'windy steered arc hits column ' + col + ' (ax ' + ax + ')');
  }
  // no stall → the release keeps its offset angle (aimed releases are unaffected)
  const w2 = mk('normal', 1); for (const b of w2.bricks) b.alive = b === w2.bricks.find(x => x.col === 1);
  park(w2, 12); w2.debugMagnet(); w2.drainEvents(); shoot(w2, 12, 3, 0, -7);
  runUntil(w2, e => e.some(x => x.type === 'stick'), 1);
  w2.noBrickT = 0; w2.ball.stuckOff = 0; w2.serve();
  near(w2.ball.vx, 0, 1e-9, 'centre release with no stall');
});

// ---------- debug hooks & state ----------
test('debugClear(0) during play clears the biome (no soft-lock); in serve it only empties the field', () => {
  const w = mk('normal', 2); w.serve(); w.drainEvents();
  assert.strictEqual(w.phase, 'play');
  w.debugClear(0);
  assert.strictEqual(w.bricksLeft(), 0); assert.strictEqual(w.phase, 'clear');
  assert.strictEqual(of(w.drainEvents(), 'levelClear').length, 1);
  const e = mk('normal', 2); e.debugClear(0); assert.strictEqual(e.phase, 'serve');
});

test('storage: a failed set or delete rolls the cache back (native and localStorage)', async () => {
  const vm = require('vm');
  const mkStore = (env) => {   // a fresh sandbox per store: `env` holds the fake host bridge or localStorage
    const box = Object.assign({ console }, env); box.window = box; vm.createContext(box);
    vm.runInContext(fs.readFileSync(path.join(JS, 'storage.js'), 'utf8'), box);
    return box.PWT.Storage;
  };
  // native host whose delete fails
  const S = mkStore({ pwStoreAll: async () => ({ best: '50' }), pwStoreSet: async () => true, pwStoreDel: async () => false });
  await S.init(); assert.strictEqual(S.native, true);
  assert.strictEqual(await S.del('best'), false); assert.strictEqual(S.get('best'), '50', 'failed native delete restored');
  // a rejected delete restores too
  const S2 = mkStore({ pwStoreAll: async () => ({ best: '7' }), pwStoreSet: async () => true, pwStoreDel: async () => { throw new Error('locked'); } });
  await S2.init(); const warn = console.warn; console.warn = () => {};
  try { assert.strictEqual(await S2.del('best'), false); } finally { console.warn = warn; }
  assert.strictEqual(S2.get('best'), '7');
  // a newer write after the delete is never undone by the late delete failure
  let rel; const S3 = mkStore({ pwStoreAll: async () => ({ best: '1' }), pwStoreSet: async () => true, pwStoreDel: () => new Promise(r => { rel = r; }) });
  await S3.init(); const pd = S3.del('best'); S3.set('best', '9'); rel(false); await pd;
  assert.strictEqual(S3.get('best'), '9');
  // a successful delete stays deleted
  const S4 = mkStore({ pwStoreAll: async () => ({ best: '3' }), pwStoreSet: async () => true, pwStoreDel: async () => true });
  await S4.init(); assert.strictEqual(await S4.del('best'), true); assert.strictEqual(S4.get('best'), undefined);
  // localStorage that throws on remove
  const ls = { length: 1, key: () => 'pwt:best', getItem: () => '4', setItem() {}, removeItem() { throw new Error('blocked'); } };
  const S5 = mkStore({ localStorage: ls }); await S5.init(); assert.strictEqual(S5.native, false);
  assert.strictEqual(await S5.del('best'), false); assert.strictEqual(S5.get('best'), '4');
});

test('debug hooks and getState()', () => {
  const w = mk('easy', 3);
  w.debugDrop('gem'); w.debugDrop('magnet');
  assert.strictEqual(w.gems.length, 1); assert.strictEqual(w.powerups.length, 1);
  const g = w.gems[0], u = w.powerups[0];
  for (const f of ['id', 'x', 'y', 'px', 'py', 'vx', 'vy', 'rot', 'color', 'pulled', 'flap']) assert.ok(f in g, 'gem.' + f);
  assert.ok('g' in w.gravity);
  for (const f of ['ax', 'target', 'from', 'easeT', 'dir', 'label', 'next', 'pending']) assert.ok(f in w.wind, 'wind.' + f);
  for (const f of ['id', 'x', 'y', 'px', 'py', 'vx', 'vy', 'wob']) assert.ok(f in u, 'bubble.' + f);
  for (const f of ['x', 'px', 'y', 'w', 'vx', 'target', 'cheer', 'oops', 'squash', 'face']) assert.ok(f in w.paddle, 'paddle.' + f);
  for (const f of ['x', 'y', 'px', 'py', 'vx', 'vy', 'r', 'speed', 'onPaddle', 'stuck', 'stuckT', 'stuckOff']) assert.ok(f in w.ball, 'ball.' + f);
  for (const f of ['bricks', 'gems', 'magnets', 'magnetsMissed', 'catches', 'lost', 'serves', 'paddleHits', 'netSaves', 'maxCombo', 'zoneTimes', 'gemsMissed']) assert.ok(f in w.stats, 'stats.' + f);
  w.debugMagnet(); assert.strictEqual(w.magnet.t, 12);
  const s = w.getState();
  for (const f of ['phase', 'level', 'zone', 'loop', 'score', 'hearts', 'gemCount', 'bricksLeft', 'ball', 'paddle', 'magnet', 'gems', 'powerups', 'time', 'g', 'windAx', 'windDir', 'windLabel', 'windNext']) assert.ok(f in s, f);
  assert.ok(!('gLabel' in s));
  assert.strictEqual(s.gems, 1); assert.strictEqual(s.powerups, 1); assert.strictEqual(s.magnet, 12);
  w.debugClear(2); assert.strictEqual(w.bricksLeft(), 2);
});

// ---------- bot ----------
test('bot: predicts the landing by integrating the wind-bent parabola (walls, ceiling, first block, wind changes) within ≈ 0.12 u and 0.03 s', () => {
  let n = 0;
  for (let s = 1; s <= 6; s++) {
    const w = mk('normal', s, { level: 1 + s % 3 }); w.hearts = 99;
    const bot = new PWT.Bot(w, { skill: 0.9, seed: s });
    for (let i = 0; i < 60 * 40 && n < 60; i++) {
      bot.step(1 / 60);
      const b = w.ball;
      // a fresh prediction just after the apex, checked against where the real ball crosses the bounce line
      if (w.phase === 'play' && b && !b.onPaddle && b.vy < 0 && b.vy > -0.2) {
        const p = bot.predict(), t0 = w.time;
        const r = runUntil(w, (e, w2) => !w2.ball || w2.ball.onPaddle || e.some(x => ['paddle', 'net', 'ballLost', 'brick'].includes(x.type)) || (w2.ball.vy < 0 && w2.ball.y <= LINE), 5);
        if (!w.ball || r.ev.some(x => x.type === 'brick')) continue;
        if (r.ev.some(x => x.type === 'paddle')) { const pe = of(r.ev, 'paddle')[0]; near(pe.x, p.x, 0.12, 'landing x'); }
        else near(w.ball.x, p.x, 0.12, 'landing x');
        near(w.time - t0, p.t, 0.03, 'landing time'); n++;
      }
      w.update(1 / 60); w.drainEvents();
    }
  }
  assert.ok(n >= 20, 'checked ' + n);
});

test('bot: skill 1 survives ≥ 3 biomes on Normal in most of 5 seeds', () => {
  let ok = 0;
  for (let s = 1; s <= 5; s++) { const r = playBot('normal', s, 1, 400); if (r.w.level >= 3) ok++; }
  assert.ok(ok >= 4, ok + '/5');
});

test('bot: skill 0.8 clears every biome (started fresh with 3 hearts) on Easy, Normal and Hard', () => {
  for (const d of ['easy', 'normal', 'hard']) for (let z = 0; z < 4; z++) for (let s = 1; s <= 3; s++) {
    const r = playBot(d, s, 0.8, 300, { world: { level: z }, onStep(w) { if (w.level > z) return false; } });
    assert.ok(r.w.level > z, d + ' biome ' + z + ' seed ' + s + ' (level ' + r.w.level + ', ' + r.t.toFixed(0) + ' s)');
  }
});

test('bot: Easy Palm Beach is easy — skill 0.9 and even a 6-year-old-like skill 0.35 clear it (every seed / almost always), in 30–120 s', () => {
  let ok35 = 0;
  for (const skill of [0.9, 0.35]) for (let s = 1; s <= 8; s++) {
    const r = playBot('easy', s, skill, 240, { onStep(w) { if (w.level >= 1) return false; } });
    if (skill === 0.9) assert.ok(r.w.level >= 1, 'skill 0.9 seed ' + s);
    if (r.w.level >= 1) { if (skill === 0.35) ok35++; assert.ok(r.t > 30 && r.t < 120, 'time ' + r.t.toFixed(1)); }
  }
  assert.ok(ok35 >= 7, 'skill 0.35 cleared ' + ok35 + '/8');
});

test('bot: survives long runs on Easy (skill 0.35 and 0.6 alive after 8 simulated minutes, several islands cleared)', () => {
  for (const skill of [0.35, 0.6]) {
    let alive = 0, levels = 0;
    for (let s = 1; s <= 4; s++) { const r = playBot('easy', s, skill, 480); if (r.w.phase !== 'over') alive++; levels += r.w.level; }
    assert.ok(alive >= 3, 'skill ' + skill + ' alive ' + alive + '/4');
    assert.ok(levels >= 4 * 3, 'skill ' + skill + ' islands ' + levels);
  }
});
test('bot: catches compasses, aims a held ball with previewArc and releases it itself (mostly before the auto-release)', () => {
  let mags = 0, stick = 0, manual = 0, auto = 0, caught = 0, missed = 0;
  for (let s = 1; s <= 4; s++) {
    const r = playBot('normal', s, 0.9, 240, { keep: true });
    for (const e of r.ev) {
      if (e.type === 'magnetGet') mags++; if (e.type === 'stick') stick++;
      if (e.type === 'release') { if (e.auto) auto++; else manual++; }
    }
    caught += r.w.stats.gems; missed += r.w.stats.gemsMissed;
  }
  assert.ok(mags >= 6, 'compasses ' + mags); assert.ok(stick >= 10, 'holds ' + stick);
  assert.ok(manual > 2 * auto, 'manual ' + manual + ' auto ' + auto);
  assert.ok(caught > missed, 'coins ' + caught + '/' + missed);
});

test('bot: only uses setPaddleTarget / serve (reads previewArc, wind); deterministic', () => {
  const calls = new Set();
  const w = mk('normal', 3);
  for (const m of ['setPaddleTarget', 'serve', 'movePaddle', 'gotoLevel', 'debugClear', 'debugMagnet', 'debugDrop', 'previewArc']) {
    const f = w[m].bind(w); w[m] = function () { calls.add(m); return f.apply(null, arguments); };
  }
  const bot = new PWT.Bot(w, { skill: 0.6, seed: 1 });
  for (let i = 0; i < 3600; i++) { bot.step(1 / 60); w.update(1 / 60); }
  assert.deepStrictEqual([...calls].sort(), ['previewArc', 'serve', 'setPaddleTarget']);
  const a = playBot('easy', 4, 0.5, 90).w.getState(), b = playBot('easy', 4, 0.5, 90).w.getState();
  assert.deepStrictEqual(a, b);
});

// ---------- weather ----------
const ZONE_SPRITES = [['p_mote', 'p_petal', 'p_sand', 'p_sparkle'], ['p_leaf', 'p_mist', 'p_mote'], ['p_leaf', 'p_spray'], ['p_snow', 'p_twinkle']];
test('weather: every biome stays ≤ 90 particles (also while crossfading, in any wind), right sprites per biome, valid fields', () => {
  const wx = new PWT.Weather({ width: 1400, height: 800, seed: 3 });
  wx.setGround(760);
  const ok = new Set(PWT.Weather.SPRITES);
  assert.deepStrictEqual([...ok].sort(), ['p_leaf', 'p_mist', 'p_mote', 'p_petal', 'p_sand', 'p_snow', 'p_sparkle', 'p_spray', 'p_twinkle']);
  let peak = 0;
  const seen = [new Set(), new Set(), new Set(), new Set()];
  for (let z = 0; z < 9; z++) {
    wx.setLevel(z % 4, { instant: z === 0 });
    for (let i = 0; i < 60 * 12; i++) {
      wx.setWind([0.9, 0, -1.1, 0.5][Math.floor(i / 180) % 4]);   // gusts that change every 3 s
      wx.update(1 / 60); peak = Math.max(peak, wx.particles.length);
      assert.ok(wx.particles.length <= PWT.Weather.CAP && PWT.Weather.CAP === 90);
      if (i > 60 * 3) for (const p of wx.particles) seen[z % 4].add(p.sprite);
      if (i % 30 === 0) for (const p of wx.particles) {
        assert.ok(ok.has(p.sprite), p.sprite);
        for (const f of ['x', 'y', 'size', 'rot', 'alpha']) assert.ok(Number.isFinite(p[f]), f);
        assert.ok(p.layer === 'back' || p.layer === 'front'); assert.ok(typeof p.flipX === 'boolean');
        assert.ok(p.alpha >= 0 && p.alpha <= 1 && p.size > 0);
        if (p.flap !== undefined) assert.ok(p.flap >= 0 && p.flap <= 1, 'flap ' + p.flap);
      }
    }
  }
  for (let z = 0; z < 4; z++) assert.deepStrictEqual([...seen[z]].sort(), ZONE_SPRITES[z], 'biome ' + z);
  assert.ok(peak > 25, 'peak ' + peak);
  wx.resize(960, 540); wx.update(0.1);
});

/** mean horizontal speed (px/s) of the moving particles of `kinds` over `secs`, after `warm` s in wind ax */
function windSpeed(zone, ax, kinds, warm, secs, filter) {
  const wx = new PWT.Weather({ width: 960, height: 540, seed: 4 }); wx.setLevel(zone, { instant: true }); wx.setWind(ax);
  for (let i = 0; i < warm * 60; i++) wx.update(1 / 60);
  const ps = wx.particles.filter(p => kinds.includes(p.kind) && (!filter || filter(p)));
  const x0 = ps.map(p => p.x), sp = [];
  for (let i = 0; i < secs * 60; i++) wx.update(1 / 60);
  ps.forEach((p, j) => { if (!wx.particles.includes(p)) return; let dx = p.x - x0[j]; if (Math.abs(dx) > 480) dx -= Math.sign(dx) * (960 + 2 * (p.size + (p.amp || 0))); sp.push(dx / secs); });
  return { mean: sp.reduce((a, b) => a + b, 0) / Math.max(1, sp.length), n: sp.length, wx };
}
test('weather: everything drifts with the wind (≈ 40 px/s per 0.1 u/s² near, less far), sign follows it, eases in, wraps (never empties)', () => {
  const kinds = [['petal'], ['leaf'], ['stream', 'spray'], ['snow']];
  for (let z = 0; z < 4; z++) {
    const pos = windSpeed(z, 0.5, kinds[z], 3, 1), neg = windSpeed(z, -0.5, kinds[z], 3, 1), calm = windSpeed(z, 0, kinds[z], 3, 1);
    assert.ok(pos.n >= 5, 'tracked ' + pos.n);
    assert.ok(pos.mean > 90 && pos.mean < 260, 'zone ' + z + ' +0.5 → ' + pos.mean.toFixed(0) + ' px/s');
    assert.ok(neg.mean < -90 && neg.mean > -260, 'zone ' + z + ' −0.5 → ' + neg.mean.toFixed(0));
    assert.ok(Math.abs(calm.mean) < 25, 'calm ' + calm.mean.toFixed(0));
  }
  // depth: near snowflakes are carried faster than far ones
  const near5 = windSpeed(3, 0.5, ['snow'], 3, 1, p => p.depth === 1).mean, far5 = windSpeed(3, 0.5, ['snow'], 3, 1, p => p.depth < 0.5).mean;
  near(near5, 200, 30, 'near layer = full drift'); assert.ok(far5 < 0.5 * near5 && far5 > 30, 'far ' + far5.toFixed(0));
  // the drift eases in (no jump) and wraps: after a long strong wind the screen is still full
  const wx = new PWT.Weather({ width: 960, height: 540, seed: 9 }); wx.setLevel(3, { instant: true });
  wx.setWind(1); wx.update(1 / 60); assert.ok(wx.drift > 0 && wx.drift < 0.1 * 400, 'eases ' + wx.drift);
  for (let i = 0; i < 60 * 30; i++) wx.update(1 / 60);
  near(wx.drift, 400, 1, 'reaches DRIFT_K·ax');
  const snow = wx.particles.filter(p => p.kind === 'snow');
  assert.ok(snow.length >= 30, 'still snowing ' + snow.length);
  const xs = snow.map(p => p.x);
  assert.ok(Math.min(...xs) < 200 && Math.max(...xs) > 760, 'spread over the width');
  for (const p of snow) assert.ok(p.x > -80 && p.x < 1040, 'wrapped ' + p.x);
});

test('weather: motion — petals swing (pendulum), leaves tumble, near snow falls faster than far, spray hops up then falls, sand only in gusts, mist stays low', () => {
  const G = 540 * 0.93;
  const track = (zone, kind, secs, ax) => {
    const wx = new PWT.Weather({ width: 960, height: 540, seed: 4 }); wx.setLevel(zone, { instant: true }); wx.setWind(ax || 0);
    const ps = wx.particles.filter(p => p.kind === kind), h = ps.map(() => []);
    for (let i = 0; i < secs * 60; i++) { wx.update(1 / 60); ps.forEach((p, j) => { if (wx.particles.includes(p)) h[j].push({ x: p.x, y: p.y, rot: p.rot, alpha: p.alpha, depth: p.depth }); }); }
    return h.filter(a => a.length > 30);
  };
  const meanVy = hs => { let s = 0, n = 0; for (const a of hs) { s += (a[a.length - 1].y - a[0].y) / (a.length / 60); n++; } return s / n; };
  const pet = track(0, 'petal', 3);
  assert.ok(pet.length >= 8);
  for (const a of pet) {
    assert.ok(a[a.length - 1].y > a[0].y, 'petal falls');
    const vys = a.slice(1).map((q, i) => (q.y - a[i].y) * 60);
    assert.ok(Math.max(...vys) > 2 * Math.max(1, Math.min(...vys)), 'pendulum: fast at the bottom, slow at the ends');
    const xs = a.map(q => q.x); assert.ok(Math.max(...xs) - Math.min(...xs) > 12, 'swings');
  }
  const leaf = track(1, 'leaf', 2);
  assert.ok(meanVy(leaf) > 1.4 * meanVy(pet), 'leaves ' + meanVy(leaf).toFixed(0) + ' vs petals ' + meanVy(pet).toFixed(0) + ' px/s');
  for (const a of leaf) assert.ok(Math.abs(a[a.length - 1].rot - a[0].rot) > 2, 'tumbles');
  const snow = track(3, 'snow', 2);
  const nearS = snow.filter(a => a[0].depth === 1), farS = snow.filter(a => a[0].depth < 0.5);
  assert.ok(nearS.length && farS.length && meanVy(nearS) > 2 * meanVy(farS), 'snow depth layers');
  // spray: rises first, then comes back down, and fades out
  const wx = new PWT.Weather({ width: 960, height: 540, seed: 5 }); wx.setLevel(2, { instant: true });
  wx._spawn('spray', false); const sp = wx.particles[wx.particles.length - 1]; sp.age = 0; sp.life = 2.4;
  const y0 = sp.y; let rose = false, fell = false;
  for (let i = 0; i < 180 && wx.particles.includes(sp); i++) { wx.update(1 / 60); if (sp.age > 0) { if (sp.y < y0 - 10) rose = true; if (rose && sp.vy > 0) fell = true; } }
  assert.ok(rose && fell, 'spray hop');
  // sand: none in calm, a good few in a strong gust, low over the boardwalk
  const sand = ax => { const w2 = new PWT.Weather({ width: 960, height: 540, seed: 6 }); w2.setLevel(0, { instant: true }); w2.setWind(ax); for (let i = 0; i < 240; i++) w2.update(1 / 60); return w2.particles.filter(p => p.kind === 'sand'); };
  assert.strictEqual(sand(0).length, 0); assert.strictEqual(sand(0.1).length, 0, 'a breeze is not enough');
  const gs = sand(-0.8); assert.ok(gs.length >= 6, 'sand ' + gs.length);
  for (const p of gs) { assert.ok(p.y > G - 50 && p.y < G, 'low'); assert.strictEqual(p.flipX, true, 'streaks point downwind'); }
  // jungle mist stays low; frost twinkles stay put even in a gust
  const j = new PWT.Weather({ width: 960, height: 540, seed: 5 }); j.setLevel(1, { instant: true }); j.setWind(0.6);
  for (let i = 0; i < 300; i++) { j.update(1 / 60); for (const m of j.particles) if (m.kind === 'mist') assert.ok(m.y > G * 0.65, 'mist low'); }
  const f = new PWT.Weather({ width: 960, height: 540, seed: 5 }); f.setLevel(3, { instant: true }); f.setWind(1);
  const tw = f.particles.find(p => p.kind === 'twinkle'), tx = tw.x; for (let i = 0; i < 120; i++) f.update(1 / 60); assert.strictEqual(tw.x, tx);
});

test('weather: crossfade — the old biome fades out while the new one fades in', () => {
  const wx = new PWT.Weather({ width: 960, height: 540, seed: 2 });
  for (let i = 0; i < 60; i++) wx.update(1 / 60);
  wx.setLevel(3);
  for (let i = 0; i < 30; i++) wx.update(1 / 60);
  const kinds = new Set(wx.particles.map(p => p.sprite));
  assert.ok(kinds.has('p_petal') && kinds.has('p_snow'), [...kinds].join());
  for (let i = 0; i < 180; i++) wx.update(1 / 60);
  assert.ok(wx.particles.every(p => p.sprite === 'p_snow' || p.sprite === 'p_twinkle'));
});

// ---------- performance ----------
test('10 simulated minutes (world + bot) run in ≈ 2 s', () => {
  const t0 = Date.now();
  const w = mk('normal', 8); w.hearts = w.maxHearts = 1e6;
  const bot = new PWT.Bot(w, { skill: 0.9, seed: 2 });
  for (let i = 0; i < 600 * 60; i++) { bot.step(1 / 60); w.update(1 / 60); w.drainEvents(); }
  const ms = Date.now() - t0;
  assert.ok(ms < 2500, ms + ' ms');
  assert.ok(w.level >= 8, 'level ' + w.level);
});

// ---------- run ----------
let fail = 0;
const T0 = Date.now();
(async () => {
for (const t of tests) {
  try { await t.fn(); console.log('PASS ' + t.name); }
  catch (e) { fail++; console.log('FAIL ' + t.name + '\n     ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n     ') : e)); }
}

if (process.argv.includes('--stats')) {
  console.log('\nbot report (900 s cap, biome times in s):');
  for (const diff of ['easy', 'normal', 'hard']) for (const skill of [0.3, 0.6, 0.9]) {
    const lv = [], tm = [];
    for (let s = 1; s <= 5; s++) { const r = playBot(diff, s, skill, 900); lv.push(r.w.level); tm.push(...r.w.stats.zoneTimes); }
    const avg = tm.length ? (tm.reduce((a, b) => a + b, 0) / tm.length).toFixed(0) : '-';
    console.log(`  ${diff.padEnd(6)} skill ${skill}: biomes ${lv.join(',')}  avg biome ${avg} s`);
  }
}
console.log(`\n${tests.length - fail}/${tests.length} passed (${((Date.now() - T0) / 1000).toFixed(1)} s)`);
process.exit(fail ? 1 : 0);
})();
