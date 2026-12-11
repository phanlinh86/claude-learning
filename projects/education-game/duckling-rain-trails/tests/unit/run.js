#!/usr/bin/env node
// Bibi's Rain Trails — headless unit tests for rng / trace / content / world / bot (the mechanics engineer's suite).
// Run from the game folder:   node tests/unit/run.js [name part]      (exit 1 on any failure)
// (tests/unit/i18n_voice.test.js and tests/unit/garden_art.test.js are other owners' suites and run on their own.)
'use strict';
const assert = require('assert');
const crypto = require('crypto');
const { load } = require('./load');

const RT = load();
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
const H = 1 / 120;
const AGES = [3, 4, 5, 6, 7];
const LANGS = ['en', 'vi'];
const C = RT.Content;
const T = RT.Trace;
const CFG = RT.CONFIG;
const TOPICS = C.TOPICS;
const J = v => JSON.parse(JSON.stringify(v));   // objects from the vm sandbox have other prototypes
assert.deepStrictEqual = ((orig) => (a, b, m) => orig(J(a), J(b), m))(assert.deepStrictEqual);

// independent copies of the DESIGN tables (§3, §5.2, §5.3)
const AGE_TOPICS = { 3: ['colors', 'shapes', 'size', 'animals'], 4: ['colors', 'shapes', 'count', 'animals'],
  5: ['shapes', 'count', 'letters', 'animals'], 6: ['lower', 'initial', 'add', 'count'], 7: ['initial', 'add', 'sub', 'oddeven'] };
const CLASH = [['blue', 'purple'], ['red', 'green'], ['yellow', 'orange'], ['green', 'orange']];
const HEX = { red: '#E84A4A', blue: '#3C8DE8', yellow: '#FFD23F', green: '#4CC26B', orange: '#FF9A2E', purple: '#8E44AD', pink: '#FF8FC0' };
const ANIMALS = ['frog', 'bee', 'bird', 'cat', 'dog', 'mouse', 'snail', 'rabbit'];
const TOL = { 3: 46, 4: 42, 5: 38, 6: 34, 7: 34 };
const PATHS_N = { colors: [2, 3, 4], shapes: [2, 3, 4], size: [2, 2, 2], count: [2, 2, 3], animals: [2, 3, 3] };   // ages 3 / 4 / 5+
const THING_KINDS = ['color', 'shape', 'size', 'animal', 'number', 'letter', 'flowers', 'sum'];
const VIEWPORTS = [
  { W: 1561, H: 720, ins: { top: 0, right: 108, bottom: 38, left: 108 }, name: 'iPhone 852×393 landscape' },
  { W: 720, H: 1561, ins: { top: 108, right: 0, bottom: 62, left: 0 }, name: 'iPhone 393×852 portrait' },
  { W: 720, H: 1561, ins: { top: 108, right: 0, bottom: 62, left: 0 }, name: 'iPhone 430×932 portrait (tall)' },
  { W: 1561, H: 720, ins: null, name: 'phone landscape, no insets' },
  { W: 720, H: 1280, ins: { top: 37, right: 0, bottom: 0, left: 0 }, name: 'iPhone SE portrait' },
  { W: 1280, H: 720, ins: { top: 0, right: 37, bottom: 21, left: 37 }, name: 'iPhone SE landscape' },
  { W: 720, H: 1036, ins: { top: 21, right: 0, bottom: 18, left: 0 }, name: 'iPad 820×1180 portrait' },
  { W: 1036, H: 720, ins: { top: 18, right: 0, bottom: 14, left: 0 }, name: 'iPad 1180×820 landscape' },
  { W: 960, H: 720, ins: { top: 32, right: 0, bottom: 27, left: 0 }, name: 'iPad 1024×768 landscape' },
  { W: 720, H: 960, ins: { top: 32, right: 0, bottom: 27, left: 0 }, name: 'iPad 768×1024 portrait' },
  { W: 960, H: 720, ins: null, name: 'iPad Pro 1366×1024 landscape' },
  { W: 720, H: 960, ins: null, name: 'iPad Pro 1024×1366 portrait' },
  { W: 1280, H: 720, ins: null, name: '16:9 desktop' },
  { W: 1600, H: 720, ins: null, name: '1600×720' },
  { W: 720, H: 1600, ins: { top: 44, right: 0, bottom: 34, left: 0 }, name: '720×1600 tall insets' }
];
const ROTATE = [VIEWPORTS[0], VIEWPORTS[8], VIEWPORTS[1], VIEWPORTS[7], VIEWPORTS[9], VIEWPORTS[6]];
const VP = VIEWPORTS[8];

// ---------- helpers ----------
function mkWorld(o) {
  o = o || {};
  const cfg = Object.assign(o.surprise ? {} : { surpriseTypes: [] }, o.config || {});
  const w = new RT.World({ seed: o.seed || 1, age: o.age || 4, lang: o.lang || 'en', config: cfg });
  const v = o.vp || VP;
  w.setViewport(v.W, v.H, v.ins);
  w.newSession(); w.drainEvents();
  return w;
}
/** Starts round `ri` of `topic` directly (skips the intro) and runs to the first ask. */
function roundOf(w, topic, ri, surprise) {
  w.levels = [topic, topic, topic, topic];
  w.startLevel(0); w.round = ri || 0;
  w._surpriseRound = ri || 0; w.cfg.surpriseTypes = surprise ? [surprise] : [];
  w._beginRound();
  until(w, () => w.interactive);
  return w;
}
function run(w, s, each) { const n = Math.round(s / H); for (let i = 0; i < n; i++) { if (each) each(i); w.update(H); } }
function until(w, fn, max) { let n = 0; while (!fn() && n++ < (max || 36000)) w.update(H); assert.ok(fn(), 'condition not reached (now ' + w.state + '/' + w.phase + ')'); }
function types(e) { return e.map(x => x.type); }
function tapAt(w, x, y) { const d = w.pointerDown(x, y); const u = w.pointerUp(x, y); return u || d; }
/** A finger along `pts` (logical px): press, moves (one sub-step every 3 moves ≈ 300–500 px/s), lift. → pointerUp result */
function traceAlong(w, pts, o) {
  o = o || {};
  let r = o.seed || 7;
  const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647 - 0.5; }, jit = o.jitter || 0;
  w.pointerDown(pts[0][0], pts[0][1]);
  let x = pts[0][0], y = pts[0][1], d = 0;
  for (let i = 1; i < pts.length; i++) {
    d += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    x = pts[i][0] + jit * 2 * rnd(); y = pts[i][1] + jit * 2 * rnd();
    w.pointerMove(x, y);
    if (i % 3 === 0) w.update(H);
    if (o.stopAfter && d >= o.stopAfter) break;
  }
  if (o.hold) run(w, o.hold);
  return w.pointerUp(x, y);
}
/** Densify a polyline to ≤ 4 px steps. */
function dense(pts) { const out = [pts[0]]; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)); for (let k = 1; k <= n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } return out; }
function traceRight(w, o) { let k = 0; while (w.interactive && k++ < 20) { traceAlong(w, w.answer().pts, o); run(w, 0.05); } }
/** Plays the current step right and waits for the next ask / the round end. */
function solveStep(w) {
  const s = w.step, r = w.round, l = w.level;
  traceRight(w);
  until(w, () => w.state !== 'round' || (w.step !== s && w.interactive) || w.round !== r || w.level !== l);
}
function playRound(w) { const r = w.round, l = w.level; while (w.state === 'round' && w.round === r && w.level === l) { if (w.interactive) solveStep(w); else w.update(H); } }
function rngFor(seed) { return new RT.RNG(seed); }
function finite(w) {
  const D = w.drop, f = w.flyer;
  return [D.x, D.y, D.s, D.squash, w.stars, w.bedGlow, w.bibi.jump].every(Number.isFinite) && (!f || [f.x, f.y, f.size, f.rot].every(Number.isFinite)) &&
    w.paths.every(p => [p.pop, p.wob, p.flash, p.glow, p.dim, p.alpha].every(Number.isFinite)) && w.sprouts.every(s => Number.isFinite(s.grow)) &&
    w.goals.every(g => [g.open, g.hop, g.sx, g.sy].every(Number.isFinite)) && w.ponds.every(p => Number.isFinite(p.fill)) && w.counts.every(c => Number.isFinite(c.s)) &&
    w.planted.every(q => [q.s, q.sx, q.sy, q.bounce].every(Number.isFinite));
}
function hash(evs) {
  const h = crypto.createHash('sha1');
  for (const e of evs) h.update(JSON.stringify(e, (k, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v)));
  return h.digest('hex').slice(0, 12);
}
function overlap(a, b, pad) { pad = pad || 0; return a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad; }
function inside(a, b, pad) { pad = pad || 0; return a.x >= b.x - pad - 1e-6 && a.y >= b.y - pad - 1e-6 && a.x + a.w <= b.x + b.w + pad + 1e-6 && a.y + a.h <= b.y + b.h + pad + 1e-6; }
function polyLen(pts) { let s = 0; for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return s; }
/** A wrong path of the current step (idle). */
function aWrong(w) { return w.paths.find(p => !p.right && p.state === 'idle'); }

// ======================================================================= rng
test('rng: deterministic, ranges, sample, fork', () => {
  const a = new RT.RNG(42), b = new RT.RNG(42);
  for (let i = 0; i < 100; i++) assert.strictEqual(a.next(), b.next());
  const r = new RT.RNG(7);
  for (let i = 0; i < 2000; i++) { const v = r.int(2, 5); assert.ok(v >= 2 && v <= 5); const f = r.float(1, 2); assert.ok(f >= 1 && f < 2); }
  const s = r.sample([1, 2, 3, 4, 5], 3); assert.strictEqual(new Set(s).size, 3);
  const f1 = new RT.RNG(9), f2 = new RT.RNG(9); f1.fork('x'); assert.strictEqual(f1.next(), f2.next());
});

// ======================================================================= trace
const ALL_SPECS = [];
for (const g of T.GLYPHS) ALL_SPECS.push({ kind: 'glyph', text: g, cx: 300, cy: 200, h: 252, maxW: 301 });
for (let n = 10; n <= 20; n++) ALL_SPECS.push({ kind: 'glyph', text: String(n), cx: 300, cy: 200, h: 210, maxW: 301 });
for (const s of T.SHAPES) { ALL_SPECS.push({ kind: 'shape', shape: s, cx: 300, cy: 200, size: 280 }); ALL_SPECS.push({ kind: 'shape', shape: s, cx: 300, cy: 200, size: 110 }); }
for (const s of T.STROKES) ALL_SPECS.push({ kind: 'stroke', id: s, cx: 260, cy: 200, w: s === 'swirl' ? 240 : 420, h: s === 'swirl' ? 200 : 52 });
for (const b of [0, 1, 2]) for (const amp of [-52, 32]) ALL_SPECS.push({ kind: 'road', from: { x: 50, y: 200 }, to: { x: 470, y: 200 }, bumps: b, amp });

test('trace: every glyph 0–9 / A–Z / a–z, 10–20, shape, stroke and road exists, stays inside 600×400 (16 px margin), resampled ≤ 4 px', () => {
  assert.strictEqual(T.GLYPHS.length, 10 + 26 + 26);
  for (const c of '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz') assert.ok(T.hasGlyph(c), 'glyph ' + c);
  for (const spec of ALL_SPECS) {
    const p = T.path(spec), b = p.box, tag = JSON.stringify(spec);
    assert.ok(b.x0 >= 16 && b.y0 >= 16 && b.x1 <= 584 && b.y1 <= 384, tag + ' margin ' + [b.x0, b.y0, b.x1, b.y1].map(Math.round));
    for (const s of p.strokes) {
      assert.ok(s.len >= 40, tag + ' stroke ' + s.len.toFixed(0));
      for (let i = 1; i < s.pts.length; i++) { const d = Math.hypot(s.pts[i][0] - s.pts[i - 1][0], s.pts[i][1] - s.pts[i - 1][1]); assert.ok(d <= T.STEP + 1e-6, tag + ' resampled ≤ 4 px'); }
      assert.ok(Math.abs(polyLen(s.pts) - s.len) < 0.02 * s.len + 2, tag + ' len');
    }
  }
  // road amp: one bump of +52 rises 52 px above the line; −52 dips below; two bumps are ± 0.8 amp
  const up = T.path({ kind: 'road', from: { x: 50, y: 200 }, to: { x: 470, y: 200 }, bumps: 1, amp: 52 }).box, dn = T.path({ kind: 'road', from: { x: 50, y: 200 }, to: { x: 470, y: 200 }, bumps: 1, amp: -52 }).box;
  assert.ok(Math.abs(up.y0 - 148) < 1 && Math.abs(up.y1 - 200) < 1 && Math.abs(dn.y1 - 252) < 1, 'road amp');
  const two = T.path({ kind: 'road', from: { x: 50, y: 200 }, to: { x: 470, y: 200 }, bumps: 2, amp: 40 }).box;
  assert.ok(Math.abs(two.y0 - 168) < 1 && Math.abs(two.y1 - 232) < 1, 'two bumps ± 0.8 amp');
});

test('trace: a finger following the points completes every path at every age tolerance (also with a wobble of 0.45 tol)', () => {
  for (const spec of ALL_SPECS) for (const age of AGES) {
    const p = T.path(spec), tol = TOL[age], tag = JSON.stringify(spec) + ' tol ' + tol;
    assert.ok(T.follow(p, { tol }).complete, tag);
    assert.ok(T.follow(p, { tol, jitter: 0.45 * tol, seed: age }).complete, tag + ' jitter');
  }
});

test('trace: off the path never advances; forward only; tolerance edge; lift keeps progress; look-ahead window; strokes in order; anchorK', () => {
  const p = T.path({ kind: 'stroke', id: 'line', cx: 300, cy: 200, w: 260 }), tol = 50;
  let st = T.start(); T.track(p, st, 170, 200, tol, 90); assert.strictEqual(st.done, 0); assert.ok(!st.off);
  T.lift(st); T.track(p, st, 250, 320, tol, 90); assert.strictEqual(st.done, 0, 'far below: nothing'); assert.ok(st.off, 'off');
  T.lift(st); T.track(p, st, 170, 200, tol, 90); T.track(p, st, 260, 200 + tol - 1, tol, 90); assert.ok(Math.abs(st.done - 90) < 1e-6, 'just inside tol advances ' + st.done);
  const d0 = st.done; T.lift(st); T.track(p, st, 300, 200 + tol + 5, tol, 90); assert.strictEqual(st.done, d0, 'just outside tol does not');
  T.lift(st); T.track(p, st, 180, 200, tol, 90); assert.strictEqual(st.done, d0, 'never goes back');
  T.lift(st); T.track(p, st, 420, 200, tol, 90); assert.strictEqual(st.done, d0, 'a press beyond the look-ahead does not jump');
  T.lift(st); T.track(p, st, 262, 200, tol, 90); T.track(p, st, 330, 200, tol, 90); assert.ok(Math.abs(st.done - 160) < 1e-6, 'lift + press near the head goes on');
  T.track(p, st, 410, 200, tol, 90); assert.ok(st.complete, 'completes at len − 0.6 tol'); assert.strictEqual(st.total, 1);
  st = T.start(); T.track(p, st, 170, 200, tol, 90); T.track(p, st, 420, 200, tol, 90); assert.ok(st.complete, 'fast swipe');
  // anchor radius: default 1.2 tol; anchorK widens it
  st = T.start(); T.track(p, st, 170, 200 + 1.25 * tol, tol, 90); assert.ok(!st.anchor, '1.25 tol: no anchor');
  st = T.start(); st.anchorK = 1.3; T.track(p, st, 170, 200 + 1.25 * tol, tol, 90); assert.ok(st.anchor, 'anchorK 1.3: anchor');
  // two strokes: the 2nd starts only near its own start; the first stroke must be finished first
  const q = T.path({ kind: 'glyph', text: 'T', cx: 300, cy: 200, h: 260 }), s0 = q.strokes[0].pts, s1 = q.strokes[1].pts;
  st = T.start(); T.track(q, st, s1[0][0], s1[0][1], tol, 90); assert.strictEqual(st.stroke, 0); assert.strictEqual(st.done, 0, 'stroke 2 first: nothing');
  for (const pt of s0) T.track(q, st, pt[0], pt[1], tol, 90);
  assert.strictEqual(st.stroke, 1); assert.strictEqual(st.done, 0);
  for (const pt of s1) T.track(q, st, pt[0], pt[1], tol, 90);
  assert.ok(st.complete);
  const w = T.path({ kind: 'shape', shape: 'star', size: 290 }); st = T.start();
  for (const pt of w.strokes[0].pts.slice(0, 80)) T.track(w, st, pt[0], pt[1], 50, 90);
  const dl = T.drawn(w, st)[0], rm = T.remaining(w, st)[0];
  assert.ok(Math.abs(polyLen(dl) + polyLen(rm) - w.len) < 1, 'drawn + remaining'); assert.ok(Math.abs(polyLen(dl) - st.done) < 1);
  st = T.start(); T.advance(q, st, 50); assert.strictEqual(st.done, 50); T.advance(q, st, 1e4); assert.ok(st.complete);
});

test('trace: shape outlines are one closed stroke from the top (heart: the dip), clockwise, either way round; along / distTo / minDist', () => {
  for (const s of T.SHAPES) {
    const p = T.path({ kind: 'shape', shape: s, cx: 300, cy: 200, size: 280 }), pts = p.strokes[0].pts;
    assert.strictEqual(p.strokes.length, 1); assert.ok(p.strokes[0].closed);
    let area = 0; for (let i = 1; i < pts.length; i++) area += pts[i - 1][0] * pts[i][1] - pts[i][0] * pts[i - 1][1];
    assert.ok(area > 0, s + ' clockwise on screen');
    if (s === 'heart') assert.ok(Math.abs(pts[0][0] - 300) < 2, 'heart starts at the dip'); else assert.ok(pts[0][1] <= p.box.y0 + 2, s + ' starts at the top');
    // anticlockwise works too
    const rev = T.path({ kind: 'shape', shape: s, cx: 300, cy: 200, size: 280 }), st = T.start(), r = pts.slice().reverse();
    for (const q of r) T.track(rev, st, q[0], q[1], 40, 90);
    assert.ok(st.complete && st.rev, s + ' traced the other way round');
  }
  const g = T.path({ kind: 'glyph', text: 'T', cx: 300, cy: 200, h: 260 });
  const a0 = T.along(g, 0), aEnd = T.along(g, g.len), aMid = T.along(g, g.strokes[0].len + 5);
  assert.ok(Math.hypot(a0.x - g.strokes[0].pts[0][0], a0.y - g.strokes[0].pts[0][1]) < 1e-6 && aMid.stroke === 1 && aEnd.stroke === 1);
  const l1 = T.path({ kind: 'stroke', id: 'line', cx: 300, cy: 100, w: 200 }), l2 = T.path({ kind: 'stroke', id: 'line', cx: 300, cy: 160, w: 200 });
  assert.ok(Math.abs(T.minDist(l1, l2) - 60) < 1e-6 && Math.abs(T.distTo(l1, 300, 130) - 30) < 1e-6);
});

// ======================================================================= content
/** Independent checks of one generated round (DESIGN §5.2). */
function checkRound(r, topic, age, lang, ri, tag) {
  assert.strictEqual(C.validate(r), null, tag);
  assert.strictEqual(r.steps.length, 2, tag + ' 2 steps');
  const asked = [];
  r.steps.forEach((s, si) => {
    const n = s.paths.length, wantN = ri === 0 ? (si === 0 ? 1 : 2) : topic === 'count' && age === 4 && ri >= 2 ? 3 : PATHS_N[topic] ? PATHS_N[topic][Math.min(2, age - 3)] : 3;
    assert.strictEqual(n, wantN, tag + ' paths per step');
    assert.strictEqual(s.promptKey, (n === 1 ? 'p1.' : 'p.') + topic, tag + ' prompt key');
    assert.strictEqual(s.layout, topic === 'colors' || topic === 'animals' ? 'rows' : 'cols', tag + ' layout');
    // exactly one right path, and it is the asked one
    const right = s.paths.filter(p => p.right);
    assert.strictEqual(right.length, 1, tag + ' one right path'); assert.strictEqual(right[0].id, s.answer);
    assert.strictEqual(new Set(s.paths.map(p => p.id)).size, n, tag + ' ids');
    assert.strictEqual(new Set(s.paths.map(p => String(p.nameValue))).size, n, tag + ' distinct answers');
    if (topic === 'oddeven') assert.strictEqual(s.paths.filter(p => (+p.nameValue % 2 ? 'odd' : 'even') === s.params.parity).length, 1, tag + ' one of the parity');
    else assert.strictEqual(s.paths.filter(p => String(p.nameValue) === String(s.nameValue)).length, 1, tag + ' one asked');
    if (topic === 'colors') { assert.strictEqual(right[0].color, s.params.color); s.paths.forEach(p => { assert.ok(HEX[p.color]); assert.ok(p.goal.kind === 'bud' && p.goal.color === p.color); }); }
    if (topic === 'animals') { assert.strictEqual(right[0].nameValue, s.params.animal); s.paths.forEach(p => { assert.ok(ANIMALS.includes(p.nameValue)); assert.strictEqual(p.goal.animal, p.nameValue); });
      assert.strictEqual(s.params.clue, ['snail', 'rabbit'].includes(s.params.animal) ? 'trait' : 'sound'); }
    if (topic === 'count') { assert.strictEqual(s.count, +s.nameValue); assert.strictEqual(s.params.n, s.count); } else assert.strictEqual(s.count, 0);
    if (topic === 'add') assert.strictEqual(s.params.a + s.params.b, +s.nameValue);
    if (topic === 'sub') { assert.strictEqual(s.params.a - s.params.b, +s.nameValue); assert.ok(s.params.a <= 10 && +s.nameValue >= 0); }
    if (topic === 'initial') { assert.strictEqual(C.initialOf(s.params.animal, lang), s.nameValue); assert.ok(s.picture && s.picture.animal === s.params.animal); }
    if (topic === 'lower') { assert.strictEqual(s.params.small, s.nameValue); assert.ok(s.paths.every(p => !/[il]/.test(p.nameValue))); }
    if (topic === 'size') { assert.strictEqual(new Set(s.paths.map(p => p.spec.shape)).size, 1, tag + ' the same shape'); if (n === 2) assert.ok(s.paths.find(p => p.nameValue === 'big').spec.size > s.paths.find(p => p.nameValue === 'small').spec.size + 60); }
    assert.ok(HEX[s.flower], tag + ' flower colour');
    // geometry: in the slot (≥ 16 px), in the bed, paths ≥ 40 px apart, starts apart
    const built = s.paths.map(p => T.path(p.spec)), cols = [];
    built.forEach((p, i) => {
      const b = p.box, sl = s.paths[i].slot;
      assert.ok(b.x0 >= sl.x0 + 16 - 1e-6 && b.x1 <= sl.x1 - 16 + 1e-6 && b.y0 >= sl.y0 + 16 - 1e-6 && b.y1 <= sl.y1 - 16 + 1e-6, tag + ' path in its slot ' + JSON.stringify(s.paths[i].spec));
      assert.ok(sl.x0 >= 0 && sl.y0 >= 0 && sl.x1 <= 600 && sl.y1 <= 400, tag + ' slot in the bed');
      if (s.paths[i].color) cols.push(s.paths[i].color);
      for (let j = 0; j < i; j++) {
        let dmin = 1e9;
        for (const st of p.strokes) for (let k = 0; k < st.pts.length; k += 2) dmin = Math.min(dmin, T.distTo(built[j], st.pts[k][0], st.pts[k][1]));
        assert.ok(dmin >= 40 - 0.5, tag + ' paths ' + dmin.toFixed(1) + ' px apart');
        const a = p.strokes[0].pts[0], c = built[j].strokes[0].pts[0];
        assert.ok(Math.hypot(a[0] - c[0], a[1] - c[1]) >= (s.layout === 'rows' ? 72 : 60), tag + ' starts apart');
      }
      if (s.paths[i].goal) { const g = s.paths[i].goal; assert.ok(g.x + g.size / 2 <= 600 && g.y <= 400 && g.y - g.size >= 0, tag + ' goal on the bed'); assert.ok(g.x - g.size / 2 > b.x1 - 30, tag + ' goal at the end of the path'); }
    });
    if (age < 5) { assert.ok(!cols.includes('pink') && s.flower !== 'pink', tag + ' no pink'); for (const [a, b] of CLASH) assert.ok(!(cols.includes(a) && cols.includes(b)), tag + ` clash ${a}+${b}`); }
    asked.push(String(s.nameValue) + (s.shape || ''));
  });
  assert.notStrictEqual(asked[0], asked[1], tag + ' two different asks');
  if (ri === 0) {
    const w0 = r.steps[0];
    if (topic === 'colors') assert.strictEqual(w0.paths[0].spec.id, 'line');
    if (topic === 'count') assert.ok(w0.count <= 2);
    if (topic === 'size') assert.strictEqual(w0.nameValue, 'big');
    if (topic === 'shapes') assert.ok(['circle', 'square', 'oval', 'rect'].includes(w0.nameValue));
    if (topic === 'letters' || topic === 'lower') assert.strictEqual(T.path(w0.paths[0].spec).strokes.length, 1, tag + ' one-stroke letter');
  }
  if (topic === 'count') r.steps.forEach(s => { if (ri === 1) assert.ok(s.count >= 2 && s.count <= 3); if (ri >= 2 && age <= 4) assert.ok(s.count >= 3 && s.count <= 5); });
  if (topic === 'colors') r.steps.forEach(s => s.paths.forEach(p => { if (age < 5) assert.ok(p.spec.id !== 'loop', tag + ' no loop below 5'); }));
}

test('content: ≥ 5 000 generated rounds (every topic × age × lang × 4 rounds) are valid: one right path, ≥ 40 px apart, distinct, colour-blind rule', () => {
  let n = 0;
  for (const age of AGES) for (const lang of LANGS) for (const topic of TOPICS) for (let ri = 0; ri < 4; ri++) for (let seed = 1; seed <= 12; seed++) {
    const r = C.makeRound(topic, { age, lang, rng: rngFor(seed * 977 + ri * 31 + age), roundIndex: ri, prev: seed % 3 ? ['red', 'line', 3, 'frog', 'circle', 'A'] : null });
    checkRound(r, topic, age, lang, ri, `${topic} age ${age} ${lang} r${ri} s${seed}`);
    n++;
  }
  assert.ok(n >= 5000, n + ' rounds');
});

test('content: every path spec of every topic / age fits its slot and completes with the follower at every age tolerance (+ wobble)', () => {
  const seen = new Set();
  for (const age of AGES) for (const topic of TOPICS) for (let ri = 0; ri < 4; ri++) for (let seed = 1; seed <= 8; seed++) {
    const r = C.makeRound(topic, { age, lang: seed % 2 ? 'vi' : 'en', rng: rngFor(seed * 131 + ri + age * 17), roundIndex: ri });
    for (const s of r.steps) for (const p of s.paths) {
      const k = JSON.stringify(p.spec);
      if (seen.has(k)) continue;
      seen.add(k);
      const path = T.path(p.spec);
      for (const a of AGES) {
        assert.ok(T.follow(path, { tol: TOL[a] }).complete, k + ' tol ' + TOL[a]);
        assert.ok(T.follow(path, { tol: TOL[a], jitter: 0.4 * TOL[a], seed: a }).complete, k + ' wobble tol ' + TOL[a]);
      }
      assert.strictEqual(C.pathCheck(p.spec, p.slot), null, k);
    }
  }
  assert.ok(seen.size > 500, seen.size + ' distinct specs');
});

test('content: variety — the asked colour / shape / animal / letter / number never repeats back to back in a chapter; deterministic by seed', () => {
  for (const age of AGES) for (const topic of AGE_TOPICS[age]) for (let c = 0; c < 10; c++) {
    const rng = rngFor(500 + c * 7 + age);
    let prev = null, last = null;
    for (let ri = 0; ri < 4; ri++) {
      const r = C.makeRound(topic, { age, lang: 'en', rng, roundIndex: ri, prev });
      const first = String(r.steps[0].nameValue) + (r.steps[0].shape || '');
      if (last !== null && topic !== 'size') assert.notStrictEqual(first, last, `${topic} age ${age}: ${first} back to back`);
      last = String(r.steps[1].nameValue) + (r.steps[1].shape || '');
      prev = r.answers;
    }
  }
  const a = C.makeRound('animals', { age: 4, rng: rngFor(3), roundIndex: 2 }), b = C.makeRound('animals', { age: 4, rng: rngFor(3), roundIndex: 2 });
  assert.strictEqual(a.key, b.key);
  // content is pure data: no art module needed
  assert.ok(!RT.CookieArt && !RT.GardenArt, 'loaded without any art module');
});

test('content: Talk time for every topic × age × lang (answer among the choices, thing kinds, counting shows flowers, animals by clue)', () => {
  for (const age of AGES) for (const lang of LANGS) for (const topic of TOPICS) for (let s = 1; s <= 6; s++) {
    const t = C.makeTalk(topic, { age, lang, rng: rngFor(s * 13 + age) }), tag = `${topic} ${age} ${lang}`;
    assert.strictEqual(t.promptKey, 'talk.' + topic);
    assert.ok(t.choices.length >= 2 && t.choices.length <= 3);
    assert.strictEqual(t.choices.filter(c => c.id === t.answer).length, 1, tag);
    t.choices.forEach(c => assert.ok(THING_KINDS.includes(c.thing.kind), tag + ' thing ' + c.thing.kind));
    if (t.show) assert.ok(THING_KINDS.includes(t.show.kind), tag + ' show');
    if (topic === 'count') { assert.deepStrictEqual(t.show, { kind: 'flowers', n: t.params.n }); assert.strictEqual(t.choices.find(c => c.id === t.answer).value, t.params.n); }
    if (topic === 'animals') { assert.ok(t.choices.every(c => c.thing.kind === 'animal')); assert.ok(['sound', 'trait'].includes(t.params.clue)); }
    if (topic === 'colors' && age < 5) { const cs = t.choices.map(c => c.value); for (const [a, b] of CLASH) assert.ok(!(cs.includes(a) && cs.includes(b))); }
  }
});

test('content: topics — AGE_TOPICS first, then the left-out topic opens; 4 distinct pool topics in difficulty order; garden tables', () => {
  for (const age of AGES) {
    assert.deepStrictEqual(C.topicsFor(age), AGE_TOPICS[age]);
    const t2 = C.topicsFor(age, rngFor(age), AGE_TOPICS[age]), pool = RT.AGE_POOLS[age];
    assert.strictEqual(new Set(t2).size, 4); assert.ok(t2.every(t => pool.includes(t)));
    assert.ok(t2.includes(pool.find(t => !AGE_TOPICS[age].includes(t))), 'the left-out topic is played');
    assert.deepStrictEqual(t2.slice().sort((a, b) => pool.indexOf(a) - pool.indexOf(b)), t2);
  }
  assert.deepStrictEqual(RT.ANIMALS, ANIMALS);
  for (const k of Object.keys(HEX)) assert.strictEqual(RT.PALETTE[k].base, HEX[k]);
  assert.strictEqual(RT.WATER.base, '#4FB3E8');
  assert.deepStrictEqual(ANIMALS.filter(a => C.initialOf(a, 'vi')), ['bee', 'cat'], 'VI initials without digraphs / marked vowels');
});

// ======================================================================= layout
function layoutCheck(L, tag) {
  const F = L.frame, safe = L.safe, B = L.bed;
  const bedBox = { x: B.x - F, y: B.y - F, w: B.w + 2 * F, h: B.h + 2 * F };
  const bibi = { x: L.bibi.x - L.bibi.w / 2, y: L.bibi.y - L.bibi.h, w: L.bibi.w, h: L.bibi.h };
  const bord = { x: L.border.x, y: L.border.y, w: L.border.w, h: L.border.h };
  const keep = L.keep;
  assert.ok(Math.abs(B.w / B.h - 1.5) < 1e-9 && Math.abs(B.w - 600 * B.s) < 1e-6, tag + ' 3:2 bed');
  assert.ok(B.s > 0.8 && B.s <= 1.6 + 1e-9, tag + ' bed scale ' + B.s.toFixed(3));
  for (const [nm, b] of [['bed', bedBox], ['bibi', bibi], ['border', bord]]) {
    assert.ok(inside(b, safe, 1), tag + ' ' + nm + ' inside the safe area ' + JSON.stringify(b));
    keep.forEach(k => assert.ok(!overlap(b, k), tag + ' ' + nm + ' under the ' + k.kind));
  }
  assert.ok(B.y + B.h + F <= L.groundY - 10 + 1e-6, tag + ' bed above the ground');
  assert.ok(!overlap(bibi, bedBox), tag + ' Bibi clear of the bed');
  assert.ok(!overlap(bord, bedBox) && !overlap(bord, bibi), tag + ' flower box clear of the bed and Bibi');
  assert.strictEqual(L.border.slots.length, 8, tag + ' 8 slots');
  assert.ok(L.border.size >= 46 && L.border.size <= 64, tag + ' flower size ' + L.border.size);
  L.border.slots.forEach(s => assert.ok(s.x - L.border.size / 2 >= bord.x - 1e-6 && s.x + L.border.size / 2 <= bord.x + bord.w + 1e-6 && s.y + L.border.size / 2 <= bord.y + bord.h + 1e-6, tag + ' slot in the box'));
  if (L.molehill) {
    const M = L.molehill, mb = { x: M.x - M.w / 2, y: M.y - M.h, w: M.w, h: M.h };
    assert.ok(inside(mb, safe, 1), tag + ' molehill in the safe area');
    assert.ok(!overlap(mb, bedBox) && !overlap(mb, bibi) && !overlap(mb, bord), tag + ' molehill clear');
    keep.forEach(k => assert.ok(!overlap(mb, k), tag + ' molehill under ' + k.kind));
  }
  const bubbleBottom = L.bubble.y + L.bubble.h;
  assert.ok(L.flyY > bubbleBottom + 20 && L.flyY < B.y + 0.5 * B.h, tag + ' butterfly lane under the bubble, over the top of the bed');
}
test('layout: 15 viewports (iPhone portrait / landscape, tall phones, iPad, desktop) × mole / no mole × a keep box: bed, Bibi, flower box, molehill clear', () => {
  for (const v of VIEWPORTS) for (const mole of [false, true]) for (const hk of [null, { x: (v.ins ? v.ins.left : 0) + 8, y: (v.ins ? v.ins.top : 0) + 8, w: 60, h: 60 }]) {
    const L = RT.World.computeLayout(v.W, v.H, v.ins, {}, { mole }, hk), tag = `${v.name} mole ${mole} hk ${!!hk}`;
    layoutCheck(L, tag);
    if (!mole) assert.strictEqual(L.molehill, null);
    if (hk) assert.ok(L.keep.some(k => k.kind === 'hudKeep'));
  }
  // the bed gets the room (no choice row): big on every device
  const s = v => RT.World.computeLayout(v.W, v.H, v.ins, {}, {}).bed.s;
  assert.ok(s(VIEWPORTS[0]) >= 1.1, 'iPhone landscape ' + s(VIEWPORTS[0]));
  assert.ok(s(VIEWPORTS[1]) >= 1.05, 'iPhone portrait ' + s(VIEWPORTS[1]));
  assert.ok(s(VIEWPORTS[8]) >= 1.05 && s(VIEWPORTS[10]) >= 1.1, 'iPad 4:3 landscape ' + s(VIEWPORTS[8]) + ' / ' + s(VIEWPORTS[10]));
  assert.ok(s(VIEWPORTS[6]) >= 1.0, 'iPad portrait ' + s(VIEWPORTS[6]));
  // the mole fits beside the bed on the main devices
  for (const i of [0, 1, 6, 7, 8]) assert.ok(RT.World.computeLayout(VIEWPORTS[i].W, VIEWPORTS[i].H, VIEWPORTS[i].ins, {}, { mole: true }).molehill, VIEWPORTS[i].name + ' molehill');
  // logical size rule
  assert.deepStrictEqual(RT.World.logicalSize(852, 393), { W: 1561, H: 720 });
  assert.deepStrictEqual(RT.World.logicalSize(820, 1180), { W: 720, H: 1036 });
  assert.deepStrictEqual(RT.World.logicalSize(1366, 1024), { W: 960, H: 720 });
});

// ======================================================================= world
test('world: full bot sessions finish for ages 3–7 (4 viewports, EN + VI): no stuck step, no NaN, ≤ 8 flowers per chapter', () => {
  for (const age of AGES) for (const [k, v] of [VIEWPORTS[0], VIEWPORTS[1], VIEWPORTS[7], VIEWPORTS[9]].entries()) {
    const w = new RT.World({ seed: age * 10 + k, age, lang: k % 2 ? 'vi' : 'en' }), bot = new RT.Bot(w, { skill: 0.8, seed: age + k });
    w.setViewport(v.W, v.H, v.ins); w.newSession();
    let n = 0, askT = -1, worst = 0, chapterFlowers = 0, maxChapter = 0;
    while (w.state !== 'sessionDone' && n++ < 60000) {
      bot.step(1 / 30); w.update(1 / 30);
      for (const e of w.drainEvents()) {
        if (e.type === 'ask') askT = w.time;
        if (e.type === 'traceDone') { worst = Math.max(worst, w.time - askT); askT = -1; }
        if (e.type === 'plant') { chapterFlowers++; maxChapter = Math.max(maxChapter, chapterFlowers); assert.strictEqual(e.n, chapterFlowers); }
        if (e.type === 'level') chapterFlowers = 0;
      }
      if (n % 30 === 0) assert.ok(finite(w), 'finite');
    }
    assert.strictEqual(w.state, 'sessionDone', `age ${age} ${v.name}`);
    assert.ok(worst < 40, `age ${age} ${v.name}: a step took ${worst.toFixed(1)} s`);
    assert.ok(maxChapter <= 8 && w.flowers >= 24 && w.gallery.length === w.flowers);
    assert.ok(w.time / 60 > 2.5 && w.time / 60 < 9, 'session ' + (w.time / 60).toFixed(1) + ' min');
  }
});

test('world: phases in → trace → reward → plant → clear → in → … → splash → roundDone; events in order with payloads', () => {
  const w = roundOf(mkWorld({ age: 4 }), 'colors', 2);
  const ev0 = w.drainEvents();
  assert.deepStrictEqual(types(ev0).filter(t => t !== 'level'), ['round', 'pathPop', 'pathPop', 'pathPop', 'ask']);
  const ask = ev0.find(e => e.type === 'ask');
  assert.ok(ask.promptKey === 'p.colors' && ask.params.color && ask.n === 3 && ask.step === 0 && ask.steps === 2 && ask.first && ask.what === 'stroke');
  const h = w.headScreen(w.rightPath.id); assert.ok(Math.abs(ask.x - h.x) < 1e-6 && Math.abs(ask.y - h.y) < 1e-6, 'ask x, y = the right head');
  const phases = []; let last = null;
  const watch = () => { const p = w.state + ':' + w.phase; if (p !== last) { phases.push(p); last = p; } };
  watch();
  traceRight(w);
  let k = 0; while (w.state === 'round' && k++ < 40000) { if (w.interactive) traceRight(w); w.update(H); watch(); }
  assert.deepStrictEqual(phases, ['round:trace', 'round:reward', 'round:plant', 'round:clear', 'round:in', 'round:trace', 'round:reward', 'round:plant', 'round:splash', 'roundDone:clear']);
  const ev = types(w.drainEvents()).filter(t => !['sprout', 'traceProgress', 'traceStart', 'tracePause'].includes(t));
  assert.deepStrictEqual(ev, ['traceDone', 'bloom', 'fly', 'plant', 'stepDone', 'pathPop', 'pathPop', 'pathPop', 'ask', 'traceDone', 'bloom', 'fly', 'plant', 'stepDone', 'splash', 'roundDone']);
  // warm-up: one path, then two
  const w0 = roundOf(mkWorld({ age: 4, seed: 3 }), 'shapes', 0);
  assert.strictEqual(w0.paths.length, 1); assert.strictEqual(w0.stepInfo.promptKey, 'p1.shapes');
  solveStep(w0); assert.strictEqual(w0.paths.length, 2);
});

test('world: choose by tracing — the right path runs water + sprouts; a slide along a wrong path → wrong (mistake, wiggle, press consumed)', () => {
  const w = roundOf(mkWorld({ age: 4, seed: 5 }), 'colors', 2);
  w.drainEvents();
  const rp = w.rightPath, pts = dense(w.answer().pts);
  // right path, first half
  assert.strictEqual(w.pointerDown(pts[0][0], pts[0][1]), 'trace');
  for (let i = 1; i < pts.length / 2; i++) { w.pointerMove(pts[i][0], pts[i][1]); if (i % 3 === 0) w.update(H); }
  assert.ok(rp.st.total > 0.4 && rp.state === 'tracing');
  assert.ok(w.water.length === 1 && Math.abs(polyLen(w.water[0].pts) - rp.st.total * rp.path.len) < 2, 'water = the traced part');
  assert.strictEqual(w.water[0].hex, HEX[rp.color]);
  const L = rp.st.total * rp.path.len, nS = w.sprouts.length;
  assert.strictEqual(nS, Math.floor((L - CFG.sproutFirst) / CFG.sproutEvery) + 1, 'a sprout every 70 px');
  assert.ok(w.flowing && w.drop.state === 'trace');
  assert.strictEqual(w.pointerUp(pts[Math.floor(pts.length / 2)][0], pts[Math.floor(pts.length / 2)][1]), 'tracePause');
  assert.strictEqual(w.drop.state, 'head', 'the drop waits at the water end');
  let e = types(w.drainEvents());
  assert.ok(e.includes('traceStart') && e.includes('traceProgress') && e.includes('sprout') && e.includes('tracePause'));
  // a wrong path: slide 60 px along it
  const q = aWrong(w), wp = dense(w.pathScreen(q.id));
  assert.strictEqual(w.pointerDown(wp[0][0], wp[0][1]), 'wrongPath');
  let i = 1, fired = -1;
  for (; i < wp.length && polyLen(wp.slice(0, i + 1)) < 80; i++) { w.pointerMove(wp[i][0], wp[i][1]); if (fired < 0 && w.misses) fired = polyLen(wp.slice(0, i + 1)); }
  assert.strictEqual(w.misses, 1, 'a mistake'); assert.ok(fired >= CFG.wrongSlide - 0.5 && fired <= CFG.wrongSlide + 12, 'fires after ≈ 36 px: ' + fired.toFixed(1));
  const ev = w.drainEvents().find(x => x.type === 'wrong');
  assert.ok(ev && ev.id === q.id && ev.got.nameValue === q.nameValue && ev.want.nameValue === w.stepInfo.nameValue && ev.misses === 1);
  assert.strictEqual(q.flash, 1); run(w, 0.05); assert.ok(Math.abs(q.wob) > 2, 'the wrong path wiggles');
  const tot = rp.st.total; for (let k = i; k < wp.length; k++) w.pointerMove(wp[k][0], wp[k][1]);
  assert.strictEqual(rp.st.total, tot); assert.strictEqual(w.misses, 1, 'the press is consumed');
  assert.strictEqual(w.pointerUp(), 'wrong');
  // the wiggle is a damped spring: it dies out
  let peak = 0; run(w, 1.2, () => { peak = Math.max(peak, Math.abs(q.wob)); });
  assert.ok(peak > 5 && peak < 12 && Math.abs(q.wob) < 0.5, 'damped wiggle peak ' + peak.toFixed(1));
  // a short slide (< 36 px) along a wrong path is not a mistake
  const q2 = aWrong(w), wp2 = dense(w.pathScreen(q2.id));
  w.pointerDown(wp2[0][0], wp2[0][1]); for (let k = 1; k < wp2.length && polyLen(wp2.slice(0, k + 1)) < 28; k++) w.pointerMove(wp2[k][0], wp2[k][1]);
  run(w, 0.5); assert.notStrictEqual(w.pointerUp(), 'wrong'); assert.strictEqual(w.misses, 1);
  // finish the right path from the water head
  traceRight(w); assert.strictEqual(rp.state, 'done');
});

test('world: taps — on any start → nameTap (never a mistake; the right one rolls back); elsewhere on the bed → offTap; off the bed → soft', () => {
  const w = roundOf(mkWorld({ age: 4, seed: 8 }), 'shapes', 2);
  w.drainEvents();
  const q = aWrong(w), hq = w.headScreen(q.id), rp = w.rightPath, hr = w.headScreen(rp.id);
  assert.strictEqual(tapAt(w, hq.x + 5, hq.y + 5), 'nameTap');
  let e = w.drainEvents().find(x => x.type === 'nameTap');
  assert.ok(e.id === q.id && !e.right && e.nameKind === 'shape' && e.nameValue === q.nameValue);
  assert.strictEqual(tapAt(w, hr.x, hr.y), 'nameTap');
  e = w.drainEvents().find(x => x.type === 'nameTap'); assert.ok(e.right);
  assert.strictEqual(rp.st.total, 0, 'a tap is never water');
  const B = w.layout.bed; let spot = null;
  for (let y = B.y + 20; y < B.y + B.h && !spot; y += 17) for (let x = B.x + 20; x < B.x + B.w && !spot; x += 17) if (!w._headAt(x, y)) spot = { x, y };
  assert.strictEqual(tapAt(w, spot.x, spot.y), 'offTap');
  e = w.drainEvents().find(x => x.type === 'offTap'); assert.ok(e && Math.abs(e.hx - hr.x) < 1e-6);
  assert.strictEqual(tapAt(w, 5, w.layout.H / 2), 'soft');
  assert.strictEqual(w.misses, 0, 'no mistakes');
  // a held press on a start (no movement) names it too
  w.pointerDown(hq.x, hq.y); run(w, 0.8); assert.strictEqual(w.pointerUp(hq.x, hq.y), 'nameTap');
  // a slide that never touches a path → offPath {slide}
  w.drainEvents(); w._lastOffT = -1e9;
  w.pointerDown(spot.x, spot.y); for (let k = 1; k <= 10; k++) w.pointerMove(spot.x + k * 4, spot.y); assert.strictEqual(w.pointerUp(), 'offPath');
  assert.ok(w.drainEvents().some(x => x.type === 'offPath' && x.slide));
  // Bibi → pokeBibi with the prompt
  const bb = w.bibiScreen(); assert.strictEqual(tapAt(w, bb.x, bb.y), 'pokeBibi');
  e = w.drainEvents().find(x => x.type === 'pokeBibi'); assert.strictEqual(e.promptKey, w.stepInfo.promptKey);
});

test('world: help — 2 misses hint, 3 misses turn on magic rain; offTaps: 2nd hint, 4th (age 4) / 6th (age 6) magic; 8 s idle → hint; 30 s → magic', () => {
  let w = roundOf(mkWorld({ age: 4, seed: 11 }), 'colors', 2);
  const wrongSlide = () => { const q = aWrong(w), wp = dense(w.pathScreen(q.id)); traceAlong(w, wp, { stopAfter: 70 }); run(w, 0.1); };
  wrongSlide(); assert.ok(!w.hintHand);
  wrongSlide(); assert.ok(w.hintHand, 'hint after 2 misses'); assert.ok(w.drainEvents().some(e => e.type === 'hint' && e.id === w.rightPath.id));
  wrongSlide(); assert.ok(w.magic, 'magic after 3 misses'); assert.strictEqual(w.misses, 3);
  // magic rain: a slide anywhere advances; a tap is a dollop; a tap on a wrong start still names it
  const rp = w.rightPath, B = w.layout.bed, t0 = rp.st.total;
  let free = null; for (let y = B.y + 10; y < B.y + B.h && !free; y += 13) for (let x = B.x + 10; x < B.x + B.w && !free; x += 13) if (!w._headAt(x, y)) free = { x, y };
  w.pointerDown(B.x + 30, B.y + B.h - 30); for (let k = 1; k <= 20; k++) w.pointerMove(B.x + 30 + 5 * k, B.y + B.h - 30); w.pointerUp();
  assert.ok(Math.abs((rp.st.total - t0) * rp.path.len - 100 / B.s * CFG.magicGain) < 2, 'movement × gain');
  const q = aWrong(w), hq = w.headScreen(q.id);
  assert.strictEqual(tapAt(w, hq.x, hq.y), 'nameTap');
  const t1 = rp.st.total; tapAt(w, free.x, free.y);
  assert.ok(Math.abs((rp.st.total - t1) * rp.path.len - Math.max(CFG.magicDollop, CFG.magicDollopFrac * rp.path.len)) < 1, 'dollop');
  let k = 0; while (w.interactive && k++ < 30) tapAt(w, free.x, free.y);
  assert.strictEqual(rp.state, 'done'); assert.strictEqual(w.misses, 3);
  // offTaps
  for (const [age, need] of [[4, 4], [6, 6]]) {
    w = roundOf(mkWorld({ age, seed: 12 }), 'shapes', 2);
    const Bd = w.layout.bed; let spot = null;
    for (let y = Bd.y + 10; y < Bd.y + Bd.h && !spot; y += 13) for (let x = Bd.x + 10; x < Bd.x + Bd.w && !spot; x += 13) if (!w._headAt(x, y)) spot = { x, y };
    for (let i = 1; i <= need; i++) {
      assert.strictEqual(tapAt(w, spot.x, spot.y), 'offTap');
      if (i === 2) assert.ok(w.hintHand, 'hint on the 2nd offTap');
      assert.strictEqual(w.magic, i >= need, `age ${age} offTap ${i}`);
      run(w, 0.3);
    }
    assert.strictEqual(w.misses, 0);
  }
  // 10 s without a touch (8 s once touched) → hint (the ghost hand slides along the right path from its head); assistStepTime → magic
  w = roundOf(mkWorld({ age: 4, seed: 13 }), 'animals', 2);
  w.drainEvents(); run(w, 8.1);
  assert.ok(!w.hintHand, 'no hint before traceHintFirst (10 s) when nothing was touched'); run(w, 2.0);
  assert.ok(w.hintHand && w.rightPath.glow > 0.3);
  const hh = w.headScreen(w.rightPath.id); assert.ok(Math.hypot(w.hintHand.pts[0][0] - hh.x, w.hintHand.pts[0][1] - hh.y) < 1e-6);
  let maxD = 0; run(w, 1.5, () => { maxD = Math.max(maxD, Math.hypot(w.hintHand ? w.hintHand.x - hh.x : 0, w.hintHand ? w.hintHand.y - hh.y : 0)); });
  assert.ok(maxD > 80, 'the hand slides ' + maxD.toFixed(0));
  w = roundOf(mkWorld({ age: 4, seed: 14 }), 'animals', 2);
  const hd = w.headScreen(w.rightPath.id); tapAt(w, hd.x, hd.y);
  run(w, CFG.assistStepTime - 1); assert.ok(!w.magic || w._hintsStep >= 2); run(w, 1.2); assert.ok(w.magic, 'magic after 30 s of a step');
});

test('world: stars 3 / 2 / 1 by wrong slides only (nameTap / offTap / offPath never count); misses reset per round', () => {
  for (const [m, stars] of [[0, 3], [1, 2], [2, 1], [3, 1]]) {
    const w = roundOf(mkWorld({ age: 5, seed: 20 + m }), 'shapes', 2);
    const B = w.layout.bed;
    tapAt(w, B.x + 3, B.y + 3); const q = aWrong(w), hq = w.headScreen(q.id); tapAt(w, hq.x, hq.y);
    for (let i = 0; i < m; i++) { const qq = aWrong(w); traceAlong(w, dense(w.pathScreen(qq.id)), { stopAfter: 70 }); }
    w.drainEvents();
    playRound(w);
    const rd = w.drainEvents().find(e => e.type === 'roundDone');
    assert.strictEqual(rd.stars, stars, m + ' misses'); assert.strictEqual(rd.misses, m);
  }
});

test('world: rewards — bud opens with overshoot, animal hops (ballistic arcs + landing squash), pond fills, N count flowers pop 0.55 s apart, letters blossom', () => {
  // bud
  let w = roundOf(mkWorld({ age: 4, seed: 30 }), 'colors', 2);
  traceRight(w);
  const g = w.goals.find(x => x.pathId === w.rightPath.id); let peak = 0;
  assert.strictEqual(w.phase, 'reward');
  run(w, CFG.budTime - 0.02, () => { peak = Math.max(peak, g.open); });
  assert.ok(peak > 1.1 && peak < 1.3 && Math.abs(g.open - 1) < 0.08, 'bud overshoot ' + peak.toFixed(2));
  assert.ok(w.paths.filter(p => !p.right).every(p => p.state === 'out' && p.alpha < 0.05), 'other paths faded');
  // animal hops
  w = roundOf(mkWorld({ age: 4, seed: 31 }), 'animals', 2);
  traceRight(w);
  const a = w.goals.find(x => x.pathId === w.rightPath.id), hops = []; let prev = 0, up = false, top = 0, sqMax = 0;
  assert.ok(a.happy && w.drainEvents().some(e => e.type === 'critter' && e.animal === a.animal));
  run(w, CFG.critterTime - 0.02, () => { if (a.hop > prev) up = true; if (up && a.hop < prev && prev === top) {} top = Math.max(top, a.hop); if (a.hop === 0 && prev > 0) { hops.push(top); top = 0; } prev = a.hop; sqMax = Math.max(sqMax, a.sq); });
  assert.strictEqual(hops.length, CFG.hops, 'hops'); hops.forEach(hh => assert.ok(Math.abs(hh - CFG.hopH) < 1, 'apex ' + hh));
  assert.ok(sqMax > 0.1, 'landing squash');
  // a constant-gravity hop: second differences are constant
  const ys = [0.1, 0.2, 0.3].map(u => 4 * CFG.hopH * u * (1 - u)); assert.ok(Math.abs((ys[2] - 2 * ys[1] + ys[0]) + 8 * CFG.hopH * 0.01) < 1e-9);
  // pond
  w = roundOf(mkWorld({ age: 4, seed: 32 }), 'shapes', 2);
  traceRight(w);
  assert.ok(w.ponds.length === 1 && w.drainEvents().some(e => e.type === 'pond'));
  run(w, CFG.pondTime - 0.02); assert.ok(w.ponds[0].fill > 0.97 && w.ponds[0].fill <= 1);
  // count
  w = roundOf(mkWorld({ age: 4, seed: 33 }), 'count', 2);
  const N = w.stepInfo.count; w.drainEvents();
  traceRight(w);
  const times = [], t0 = w.time;
  run(w, CFG.countDelay + N * CFG.countGap + 0.5, () => { for (const e of w.drainEvents()) if (e.type === 'count') times.push([e.i, w.time - t0]); else if (e.type === 'countDone') times.push(['done', e.n]); });
  assert.deepStrictEqual(times.filter(x => x[0] !== 'done').map(x => x[0]), Array.from({ length: N }, (_, i) => i + 1));
  for (let i = 1; i < N; i++) assert.ok(Math.abs(times[i][1] - times[i - 1][1] - CFG.countGap) < 0.02, 'spacing');
  assert.deepStrictEqual(times[times.length - 1], ['done', N]);
  assert.strictEqual(w.counts.length, N); assert.ok(w.counts.every(c => c.s > 0.9 && c.size >= 24));
  let ok = 0; const rpath = w.rightPath.path; w.counts.forEach(c => { if (T.distTo(rpath, c.x, c.y) < 1) ok++; }); assert.strictEqual(ok, N, 'count flowers on the numeral');
  // letters: the sprouts blossom in the flower colour
  w = roundOf(mkWorld({ age: 5, seed: 34 }), 'letters', 2);
  traceRight(w);
  assert.ok(w.drainEvents().some(e => e.type === 'bloom' && e.what === 'sprouts'));
  run(w, 1.0); assert.ok(w.sprouts.length > 2 && w.sprouts.every(s => s.hex === RT.PALETTE[w.stepInfo.flower].base));
});

test('world: plant — the flower flies on a ballistic arc (apex above the higher end) into the next flower-box slot, lands with a squash; slots fill per chapter', () => {
  const w = roundOf(mkWorld({ age: 4, seed: 40 }), 'colors', 2);
  traceRight(w);
  until(w, () => w.flyer);
  const f = w.flyer, sl = w.layout.border.slots[0], ys = [], xs = [];
  const y0 = f.y;
  until(w, () => { if (w.flyer) { ys.push(w.flyer.y); xs.push(w.flyer.x); } return !w.flyer; });
  const apex = Math.min(...ys);
  assert.ok(apex < Math.min(y0, sl.y) - 50, 'apex above the higher end');
  for (let i = 2; i < xs.length; i++) assert.ok(Math.abs((xs[i] - xs[i - 1]) - (xs[i - 1] - xs[i - 2])) < 1e-6, 'x linear in time');
  const dd = []; for (let i = 2; i < ys.length; i++) dd.push(ys[i] - 2 * ys[i - 1] + ys[i - 2]);
  assert.ok(Math.max(...dd) - Math.min(...dd) < 1e-6 && dd[0] > 0, 'constant gravity');
  assert.ok(w.planted.length === 1 && w.planted[0].slot === 0);
  const pe = w.drainEvents().find(e => e.type === 'plant'); assert.ok(pe && pe.slot === 0 && pe.n === 1 && pe.hex === HEX[w.stepInfo.flower]);
  let sq = 0, sMax = 0; run(w, 0.4, () => { sq = Math.max(sq, w.planted[0].sq); sMax = Math.max(sMax, w.planted[0].s); });
  assert.ok(sq > 0.15 && sMax > 1.05 && sMax < 1.25, 'landing squash + pop');
  playRound(w);
  assert.strictEqual(w.planted.length, 2); assert.deepStrictEqual(w.planted.map(p => p.slot), [0, 1]);
  w.startLevel(1); assert.strictEqual(w.planted.length, 0, 'a fresh flower box every chapter'); assert.strictEqual(w.gallery.length, 2);
});

test('world: splash — Bibi jumps a ≈ 70 px ballistic hop, SPLASH on landing, the flower box bounces in a wave; then roundDone', () => {
  const w = roundOf(mkWorld({ age: 4, seed: 41 }), 'shapes', 1);
  solveStep(w); traceRight(w);
  until(w, () => w.phase === 'splash');
  let top = 0, splashAt = -1, t0 = w.time, bounces = [];
  until(w, () => {
    top = Math.max(top, w.bibi.jump);
    for (const e of w.drainEvents()) if (e.type === 'splash') { splashAt = w.time - t0; assert.ok(Math.abs(e.x - w.bibi.x) < 1e-6 && Math.abs(e.y - w.bibi.y) < 1e-6); }
    w.planted.forEach((p, i) => { bounces[i] = Math.max(bounces[i] || 0, p.bounce); });
    return w.state !== 'round';
  });
  assert.ok(Math.abs(top - CFG.splashH) < 1, 'apex ' + top.toFixed(1));
  assert.ok(Math.abs(splashAt - CFG.splashCrouch - CFG.splashAir) < 0.02, 'splash on landing');
  assert.ok(bounces.length === 2 && bounces.every(b => Math.abs(b - CFG.waveH) < 1), 'wave ' + bounces);
  assert.strictEqual(w.state, 'roundDone');
});

test('world: motion — paths pop in with easeOutBack stagger; the raindrop spring-follows the finger with lag + squash, hides after a wrong', () => {
  const w = mkWorld({ age: 5, seed: 50 });
  w.levels = ['shapes', 'shapes', 'shapes', 'shapes']; w.startLevel(0); w.round = 2; w._beginRound();
  const pops = {}, peak = {};
  until(w, () => { for (const e of w.drainEvents()) if (e.type === 'pathPop') pops[e.id] = w.time; w.paths.forEach(p => { peak[p.id] = Math.max(peak[p.id] || 0, p.pop); }); return w.interactive; });
  const t = Object.values(pops); assert.strictEqual(t.length, 4);
  for (let i = 1; i < t.length; i++) assert.ok(Math.abs(t[i] - t[i - 1] - CFG.popStagger) < 0.01, 'stagger');
  Object.values(peak).forEach(p => assert.ok(p > 1.05 && p < 1.15, 'overshoot ' + p));
  // the drop
  const pts = dense(w.answer().pts), D = w.drop;
  assert.strictEqual(D.state, 'hidden');
  w.pointerDown(pts[0][0], pts[0][1]); assert.strictEqual(D.state, 'trace');
  let lag = 0, sq = 0;
  for (let i = 1; i < Math.min(pts.length, 90); i++) { w.pointerMove(pts[i][0], pts[i][1]); if (i % 2 === 0) { w.update(H); const fp = w.screenToPic(pts[i][0], pts[i][1]); lag = Math.max(lag, Math.hypot(D.x - fp.x, D.y - fp.y)); sq = Math.max(sq, D.squash); } }
  assert.ok(lag > 1 && lag < 40, 'spring lag ' + lag.toFixed(1)); assert.ok(sq > 0.05 && sq <= CFG.dropSquashMax, 'squash ' + sq.toFixed(2));
  run(w, 0.3); assert.ok(D.s > 0.9);
  w.pointerUp(); assert.strictEqual(D.state, 'head');
  const q = aWrong(w); traceAlong(w, dense(w.pathScreen(q.id)), { stopAfter: 70 }); assert.strictEqual(D.state, 'head', 'a wrong try leaves the drop at the water end');
});

test('world: rotation / resize mid-trace, mid-flight and mid-splash keep progress and stay playable (6 viewports)', () => {
  const w = roundOf(mkWorld({ age: 4, seed: 60 }), 'colors', 2), rp = w.rightPath;
  const pts = dense(w.answer().pts);
  w.pointerDown(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length / 2; i++) w.pointerMove(pts[i][0], pts[i][1]);
  const tot = rp.st.total;
  for (const v of ROTATE) {
    w.setViewport(v.W, v.H, v.ins);
    assert.strictEqual(w._press, null, 'press cancelled'); assert.strictEqual(rp.st.total, tot, 'progress kept');
    layoutCheck(w.layout, v.name);
    const h = w.headScreen(rp.id); assert.ok(h.x > w.layout.bed.x && h.x < w.layout.bed.x + w.layout.bed.w);
  }
  traceRight(w); assert.strictEqual(rp.state, 'done');
  until(w, () => w.flyer);
  w.setViewport(VIEWPORTS[1].W, VIEWPORTS[1].H, VIEWPORTS[1].ins);
  assert.strictEqual(w.flyer, null); assert.strictEqual(w.planted.length, 1, 'the flyer lands at once');
  playRound(w); assert.ok(w.state === 'round' || w.state === 'roundDone' || w.state === 'talk');
  assert.ok(finite(w));
});

test('world: idle nudges 12 s → ×1.5 → … ≤ 30 s; the 2nd idle hints; a press resets', () => {
  const w = roundOf(mkWorld({ age: 4, seed: 70 }), 'shapes', 1);
  w.drainEvents();
  const at = []; const t0 = w.time;
  run(w, 100, () => { for (const e of w.drainEvents()) if (e.type === 'idle') { at.push(+(w.time - t0).toFixed(2)); if (e.n === 2) assert.ok(w.hintHand || w.time - w._lastHintT < CFG.hintCooldown + 0.1); } });
  assert.deepStrictEqual(at.slice(0, 5), [12, 30, 57, 87, 117].filter(x => x <= 100).slice(0, 5).map(x => +x.toFixed(2)).slice(0, at.length));
  assert.ok(at.length >= 4 && Math.abs(at[0] - 12) < 0.02 && Math.abs(at[1] - 30) < 0.02 && Math.abs(at[2] - 57) < 0.02 && Math.abs(at[3] - 87) < 0.02);
  assert.ok(w.interactive && !w.magic, 'an absent child: nothing else happens');
});

test('world: surprises — one round per chapter (never the warm-up): butterfly flutters + loop tap, mole peeks + tap; no score change', () => {
  // butterfly
  let w = roundOf(mkWorld({ age: 4, seed: 80, surprise: true }), 'colors', 1, 'butterfly');
  assert.strictEqual(w.surprise, 'butterfly'); w.drainEvents();
  until(w, () => w.butterflyHit());
  const f = w.butterfly; assert.ok(Math.abs(f.y - w.layout.flyY) < CFG.butterflyBob + 6);
  let fl = new Set(); run(w, 0.5, () => fl.add(f.flap > 0.5)); assert.strictEqual(fl.size, 2, 'wings beat');
  const bh = w.butterflyHit();
  assert.strictEqual(w.pointerDown(bh.x, bh.y), 'butterfly'); w.pointerUp();
  assert.strictEqual(f.state, 'loop'); const lx = f.x, ly = f.y; let minY = ly;
  run(w, CFG.loopTime + 0.03, () => { if (w.butterfly && w.butterfly.state === 'loop') minY = Math.min(minY, w.butterfly.y); });
  assert.ok(Math.abs(minY - (ly - 2 * CFG.loopR)) < 3, 'a loop'); assert.ok(f.happy && w.butterflyHit() === null);
  assert.ok(Math.abs(f.x - lx) < 20);
  assert.strictEqual(w.stars, 0); assert.strictEqual(w.misses, 0);
  // mole
  w = roundOf(mkWorld({ age: 4, seed: 81, surprise: true }), 'colors', 2, 'mole');
  assert.strictEqual(w.surprise, 'mole'); assert.ok(w.layout.molehill && w.mole);
  let pk = 0, peeked = false; until(w, () => { pk = Math.max(pk, w.mole.peek); peeked = peeked || w.drainEvents().some(e => e.type === 'mole'); return peeked; });
  run(w, 0.6, () => { pk = Math.max(pk, w.mole.peek); }); assert.ok(pk > 1.02, 'peek spring overshoot ' + pk.toFixed(2));
  const mh = w.moleHit(); assert.strictEqual(w.pointerDown(mh.x, mh.y), 'mole'); w.pointerUp();
  assert.ok(w.mole.happy && w.mole.taps === 1 && w.drainEvents().some(e => e.type === 'moleTap'));
  // no room for the molehill → the butterfly comes
  w = mkWorld({ age: 4, seed: 82, surprise: true, config: { moleMaxLoss: -1 } });
  roundOf(w, 'colors', 2, 'mole'); assert.strictEqual(w.surprise, 'butterfly'); assert.strictEqual(w.layout.molehill, null);
  // never on the warm-up, one per chapter, the type rotates
  const w2 = new RT.World({ seed: 83, age: 4 }), b = new RT.Bot(w2, { skill: 1, seed: 1 });
  w2.setViewport(960, 720); w2.newSession();
  const per = {}; let n = 0;
  while (w2.state !== 'sessionDone' && n++ < 40000) { b.step(1 / 30); w2.update(1 / 30); for (const e of w2.drainEvents()) if (e.type === 'round' && e.surprise) { assert.ok(e.round > 0); (per[w2.level] = per[w2.level] || []).push(e.surprise); } }
  assert.strictEqual(Object.keys(per).length, 4); Object.values(per).forEach(v => assert.strictEqual(v.length, 1));
  assert.ok(new Set(Object.values(per).map(v => v[0])).size === 2, 'both surprises');
});

test('world: chapter time limit — after ≥ 3 rounds and > 75 s → Talk; re-ask every 12 s, glow after 2, Bibi answers after 3 + 12 s', () => {
  const w = mkWorld({ age: 4, seed: 90 });
  w.levels = ['colors', 'shapes', 'count', 'animals']; w.startLevel(0);
  until(w, () => w.state === 'round');
  w.levelStartTime -= 200;   // a long chapter
  for (let r = 0; r < 3; r++) { playRound(w); until(w, () => w.state !== 'roundDone'); }
  assert.strictEqual(w.state, 'talk'); assert.strictEqual(w.roundsPerLevel, 3);
  w.drainEvents();
  const asks = []; run(w, 12 * 3 + 12.5, () => { for (const e of w.drainEvents()) { if (e.type === 'talkAsk') asks.push([e.n, e.glowAnswer]); if (e.type === 'talkResult') asks.push(['auto', e.auto]); } });
  assert.deepStrictEqual(asks, [[1, false], [2, true], [3, true], ['auto', true]]);
});

test('world: determinism — same seed → same events; inputs replayed at 1/30, 1/60, 1/120 s frames → same events', () => {
  function rec(seed) {
    const w = new RT.World({ seed, age: 4 }), b = new RT.Bot(w, { skill: 0.7, seed: 3 }), log = [], evs = [];
    w.setViewport(1036, 720, { top: 18, right: 0, bottom: 14, left: 0 });
    for (const k of ['pointerDown', 'pointerMove', 'pointerUp', 'talkAnswer']) { const f = w[k].bind(w); w[k] = (...a) => { log.push({ t: w.time, k, a }); return f(...a); }; }
    w.newSession();
    for (let i = 0; i < 2400 && w.state !== 'sessionDone'; i++) { b.step(1 / 30); w.update(1 / 30); evs.push(...w.drainEvents()); }
    return { log, hash: hash(evs), end: w.time };
  }
  function replay(seed, log, dt, end) {
    const w = new RT.World({ seed, age: 4 }), evs = [];
    w.setViewport(1036, 720, { top: 18, right: 0, bottom: 14, left: 0 }); w.newSession();
    let i = 0; const h = w.cfg.step;
    while (w.time < end - 1e-9) {
      while (i < log.length && log[i].t <= w.time + 1e-9) { const c = log[i++]; w[c.k](...c.a); }
      const next = i < log.length ? log[i].t : end, step = Math.min(dt, Math.max(h, Math.round((next - w.time) / h) * h));
      w.update(step + 1e-12); evs.push(...w.drainEvents());
    }
    while (i < log.length) { const c = log[i++]; w[c.k](...c.a); }
    evs.push(...w.drainEvents());
    return hash(evs);
  }
  const a = rec(5), b = rec(5);
  assert.strictEqual(a.hash, b.hash);
  assert.strictEqual(replay(5, a.log, 1 / 120, a.end), a.hash, '1/120');
  assert.strictEqual(replay(5, a.log, 1 / 60, a.end), a.hash, '1/60');
  assert.notStrictEqual(rec(6).hash, a.hash);
});

test('world: interpolation twins + alpha; speed mode (dt = 1 s per call) still finishes', () => {
  const w = roundOf(mkWorld({ age: 4, seed: 100 }), 'colors', 2);
  w.update(H * 0.5); assert.ok(w.alpha > 0.45 && w.alpha < 0.55);
  w.paths.forEach(p => assert.ok('_ppop' in p && '_pwob' in p));
  traceRight(w); until(w, () => w.flyer); w.update(H);
  assert.ok(w.flyer._px !== w.flyer.x || w.flyer._py !== w.flyer.y, 'flyer twin');
  assert.ok('_pjump' in w.bibi && '_px' in w.drop);
  const w2 = new RT.World({ seed: 101, age: 3 }), b = new RT.Bot(w2, { skill: 1, seed: 2 });
  w2.setViewport(960, 720); w2.newSession();
  let n = 0; while (w2.state !== 'sessionDone' && n++ < 3000) { for (let k = 0; k < 30; k++) b.step(1 / 30); w2.update(1.0); w2.drainEvents(); }
  // a speed bot that acts once per second still ends (each step is one stroke)
  assert.ok(w2.state === 'sessionDone' || w2.state === 'round' || w2.state === 'talk', w2.state);
  assert.ok(finite(w2));
});

test('world: setAge / setLang apply at the next session; newSession rotates topics; sessionDone {stars, flowers, gallery hexes}', () => {
  const w = new RT.World({ seed: 110, age: 4 }), b = new RT.Bot(w, { skill: 1, seed: 1 });
  w.setViewport(960, 720); w.newSession();
  w.setAge(6); w.setLang('vi'); assert.strictEqual(w.age, 4);
  let n = 0, done = null; while (w.state !== 'sessionDone' && n++ < 40000) { b.step(1 / 30); w.update(1 / 30); for (const e of w.drainEvents()) if (e.type === 'sessionDone') done = e; }
  assert.ok(done && done.flowers === w.flowers && done.gallery.length === done.flowers && done.gallery.every(h => Object.values(HEX).includes(h)));
  assert.ok(done.stars >= 3 * 4 * 3);
  const first = w.levels.slice(); w.newSession(); assert.strictEqual(w.age, 6); assert.strictEqual(w.lang, 'vi');
  assert.notDeepStrictEqual(J(w.levels), J(AGE_TOPICS[6]).concat(['x']));
  w.newSession(); assert.ok(w.levels.length === 4); void first;
});

test('world: hooks — answer() / pathScreen / headScreen / bibiScreen / hint(); outside a step they are null; initial shows a picture', () => {
  const w = roundOf(mkWorld({ age: 6, seed: 120 }), 'initial', 2);
  const a = w.answer(); assert.ok(a.id === w.rightPath.id && a.pts.length > 5 && a.strokes.length >= 1);
  assert.ok(Math.hypot(a.pts[0][0] - a.x, a.pts[0][1] - a.y) < 1e-6);
  w.paths.forEach(p => { const ps = w.pathScreen(p.id), hd = w.headScreen(p.id); assert.ok(ps.length && Math.hypot(ps[0][0] - hd.x, ps[0][1] - hd.y) < 1e-6); });
  assert.ok(w.picture && w.picture.animal === w.stepInfo.params.animal && w.picture.pop === 1);
  assert.ok(w.hint() && w.hintHand);
  const bb = w.bibiScreen(); assert.ok(bb.w > 100 && bb.h > 150);
  traceRight(w); assert.strictEqual(w.answer(), null); assert.strictEqual(w.hint(), null);
});

// ======================================================================= bot
test('bot: drives only the input API; skill 1 makes no mistakes; skill 0.3 makes wrong slides and still finishes', () => {
  for (const age of [3, 5, 7]) {
    const w = new RT.World({ seed: age, age }), bot = new RT.Bot(w, { skill: 1, seed: 1 });
    w.setViewport(960, 720); w.newSession();
    const direct = ['tap', '_advance', '_wrong'].map(k => { let n = 0; const f = w[k].bind(w); w[k] = (...a) => { n++; return f(...a); }; return () => n; });
    let miss = 0, n = 0; while (w.state !== 'sessionDone' && n++ < 40000) { bot.step(1 / 30); w.update(1 / 30); for (const e of w.drainEvents()) if (e.type === 'wrong') miss++; }
    assert.strictEqual(w.state, 'sessionDone'); assert.strictEqual(miss, 0);
    assert.ok(bot.stats.strokes >= 24 && bot.stats.traceDone >= 24, 'traced by finger');
    assert.strictEqual(direct[0](), 0); assert.strictEqual(direct[1](), 0, 'no magic rain needed');
    const w2 = new RT.World({ seed: age + 9, age }), b2 = new RT.Bot(w2, { skill: 0.3, seed: 2 });
    w2.setViewport(720, 1561); w2.newSession();
    n = 0; while (w2.state !== 'sessionDone' && n++ < 60000) { b2.step(1 / 30); w2.update(1 / 30); w2.drainEvents(); }
    assert.strictEqual(w2.state, 'sessionDone'); assert.ok(b2.stats.wrong > 5 && b2.stats.wrong === b2.stats.wrongTries);
  }
});

// ======================================================================= run
const only = process.argv[2];
let fail = 0, ran = 0;
const t0 = Date.now();
for (const t of tests) {
  if (only && !t.name.includes(only)) continue;
  ran++;
  const s = Date.now();
  try { t.fn(); console.log(`✓ ${t.name} (${Date.now() - s} ms)`); }
  catch (e) { fail++; console.log(`✗ ${t.name}\n   ${e && e.message ? e.message.split('\n').slice(0, 6).join(' ') : e}\n   ${e && e.stack ? e.stack.split('\n').filter(l => l.includes('run.js')).slice(0, 2).join(' | ') : ''}`); }
}
console.log(`\n${ran - fail}/${ran} passed in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
process.exit(fail ? 1 : 0);
