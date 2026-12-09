#!/usr/bin/env node
// Lala's Little Digger — headless unit tests for rng / content / world / weather / bot.
// Run from the game folder:   node tests/unit/run.js [name part]      (exit 1 on any failure)
// (tests/unit/i18n_voice.test.js is the voice engineer's suite and runs on its own.)
'use strict';
const assert = require('assert');
const { load } = require('./load');

const KD = load();
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
const H = 1 / 120;
const AGES = [3, 4, 5, 6, 7];
const LANGS = ['en', 'vi'];
const C = KD.Content;
const CFG = KD.CONFIG;
const TOPICS = C.TOPICS;
const J = v => JSON.parse(JSON.stringify(v));   // objects from the vm sandbox have other prototypes
assert.deepStrictEqual = ((orig) => (a, b, m) => orig(J(a), J(b), m))(assert.deepStrictEqual);

// independent copies of the DESIGN tables (§3, §5.1)
const AGE_TOPICS = { 3: ['colors', 'shapes', 'size', 'animals'], 4: ['colors', 'shapes', 'count', 'animals'],
  5: ['shapes', 'count', 'letters', 'animals'], 6: ['lower', 'initial', 'add', 'count'], 7: ['initial', 'add', 'sub', 'oddeven'] };
const CLASH = [['blue', 'purple'], ['red', 'green'], ['yellow', 'orange'], ['green', 'orange'], ['red', 'orange']];
const NIGHT = [['red', 'pink'], ['blue', 'purple'], ['red', 'orange']];
const pairsOf = (age, level) => (age < 5 ? CLASH : []).concat(level % 4 === 3 ? NIGHT : []);
const HEX = { red: '#E84A4A', blue: '#3C8DE8', yellow: '#FFD23F', green: '#4CC26B', orange: '#FF9A2E', purple: '#8E44AD', pink: '#FF8FC0' };
const SKY = { morning: ['#CFE3F0', '#F6E9DA'], noon: ['#8FCBEF', '#E4F2F6'], sunset: ['#B99BC6', '#F9DEBB'], night: ['#17204A', '#33447A'] };
const ICON_KINDS = ['mug', 'blob', 'badge', 'toy', 'cone', 'number', 'letter', 'dots', 'size'];
const SPRITES = ['snow', 'sand', 'dust', 'petal', 'fluff', 'leaf_a', 'leaf_b', 'sparkle', 'star', 'mote', 'confetti_a', 'confetti_b', 'dot', 'feather', 'drop', 'heart'];
const PEEK = { mug: 0.40, badge: 0.42, toy: 0.48, cone: 0.42, sign: 0.72 };
const VIEWPORTS = [
  { W: 1556, H: 720, ins: null, name: 'iPhone landscape' },
  { W: 1556, H: 720, ins: { top: 0, right: 108, bottom: 38, left: 108 }, name: 'iPhone landscape notch' },
  { W: 720, H: 1556, ins: null, name: 'iPhone portrait' },
  { W: 720, H: 1556, ins: { top: 108, right: 0, bottom: 62, left: 0 }, name: 'iPhone portrait notch' },
  { W: 960, H: 720, ins: null, name: 'iPad landscape 4:3' },
  { W: 960, H: 720, ins: { top: 32, right: 0, bottom: 27, left: 0 }, name: 'iPad landscape insets' },
  { W: 720, H: 960, ins: null, name: 'iPad portrait' },
  { W: 720, H: 960, ins: { top: 32, right: 0, bottom: 27, left: 0 }, name: 'iPad portrait insets' },
  { W: 1036, H: 720, ins: { top: 18, right: 0, bottom: 14, left: 0 }, name: 'iPad Air 1180×820' },
  { W: 720, H: 1000, ins: { top: 20, right: 0, bottom: 18, left: 0 }, name: 'iPad 820×1180 portrait' },
  { W: 1280, H: 720, ins: null, name: '16:9' },
  { W: 1600, H: 720, ins: null, name: '1600×720' },
  { W: 720, H: 1600, ins: { top: 44, right: 0, bottom: 34, left: 0 }, name: '720×1600 tall insets' },
  { W: 720, H: 1280, ins: { top: 37, right: 0, bottom: 0, left: 0 }, name: 'iPhone SE portrait' },
  { W: 1280, H: 720, ins: { top: 0, right: 37, bottom: 21, left: 37 }, name: 'iPhone SE landscape' }
];
const VP = VIEWPORTS[4];

// ---------- helpers ----------
function mkWorld(o) {
  o = o || {};
  const cfg = Object.assign(o.surprise ? {} : { surpriseTypes: [] }, o.config || {});
  const w = new KD.World({ seed: o.seed || 1, age: o.age || 4, lang: o.lang || 'en', config: cfg });
  const v = o.vp || VP;
  w.setViewport(v.W, v.H, v.ins);
  w.newSession(); w.drainEvents();
  return w;
}
/** Starts round `ri` of `topic` in chapter `level` directly (skips the intro) and runs to the first ask. */
function roundOf(w, topic, ri, o) {
  o = o || {};
  w.levels = [topic, topic, topic, topic];
  w.startLevel(o.level === undefined ? 1 : o.level); w.round = ri || 0;
  w._surpriseRound = ri || 0; w.cfg.surpriseTypes = o.surprise ? [o.surprise] : [];
  w._beginRound();
  until(w, () => w.interactive);
  return w;
}
/** Starts a round whose content passes `pred(round)` (tries seeds). */
function roundWhere(o, topic, ri, pred, ro) {
  for (let s = 1; s < 400; s++) {
    const w = mkWorld(Object.assign({}, o, { seed: s }));
    roundOf(w, topic, ri, ro);
    if (pred(w.cur, w)) return w;
  }
  throw new Error('no round found for ' + topic);
}
function run(w, s, each) { const n = Math.round(s / H); for (let i = 0; i < n; i++) { if (each) each(i); w.update(H); } }
function until(w, fn, max) { let n = 0; while (!fn() && n++ < (max || 36000)) w.update(H); assert.ok(fn(), 'condition not reached (now ' + w.state + '/' + w.phase + ')'); }
function evs(w) { return w.drainEvents(); }
function types(e) { return e.map(x => x.type); }
function tapAt(w, x, y) { const d = w.pointerDown(x, y); if (d !== 'press') return d; return w.pointerUp(x, y); }
function tapMound(w, id) { const p = w.moundTap(id); return tapAt(w, p.x, p.y); }
/** Taps the right mound and waits until the dig is judged. → events */
function digRight(w) {
  const a = w.answer(); assert.ok(a && !a.digging, 'an answer');
  assert.strictEqual(tapMound(w, a.mound), 'dig');
  const out = [];
  until(w, () => { out.push(...evs(w)); return !w.dig; });
  out.push(...evs(w));
  return out;
}
/** The drive time from where the digger is now to its park spot for mound m (0 when already there). */
function driveT(w, m) {
  const d = w.digger, pk = w._parkFor(m), D = Math.hypot(pk.x - d.x, pk.y - d.y);
  return D < CFG.parkEps ? 0 : Math.min(CFG.driveMax, Math.max(CFG.driveMin, CFG.driveT0 + D / CFG.driveSpeed));
}
/** Tap → reveal for one tap and no more touches (n scoops). */
function digTime(w, m, n) { return driveT(w, m) + CFG.firstScoop + (n - 1) * CFG.autoScoop; }
/** The safe screen + the bubble / HUD checks for a box. */
function insideSafe(L, b, what) {
  assert.ok(b.x >= L.ins.left - 1e-6 && b.x + b.w <= L.W - L.ins.right + 1e-6, `${what} x ${b.x.toFixed(0)}–${(b.x + b.w).toFixed(0)} inside ${L.ins.left}–${L.W - L.ins.right}`);
  assert.ok(b.y >= L.ins.top - 1e-6 && b.y + b.h <= L.H - L.ins.bottom + 1e-6, `${what} y ${b.y.toFixed(0)}–${(b.y + b.h).toFixed(0)} inside ${L.ins.top}–${L.H - L.ins.bottom}`);
  assert.ok(!overlap(b, L.bubble), what + ' covers the bubble');
  assert.ok(!overlap(b, L.hud), what + ' covers the HUD');
}
function wrongMound(w) { const s = w.stepInfo; return w.mounds.find(m => m.state === 'buried' && !s.targets.includes(m.id)); }
function solveRound(w) {
  for (let k = 0; k < 40 && w.state === 'round'; k++) {
    if (w.interactive) digRight(w); else w.update(H);
    until(w, () => w.interactive || w.state !== 'round');
  }
}
function box(m, L) {   // a mound's visible box: mound body + the peeking thing
  const top = Math.min(m.y - m.h0, m.thingY - m.size);
  return { x: m.x - m.w / 2, y: top, w: m.w, h: m.y - top };
}
function overlap(a, b) { return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h; }
function circleBox(c, b) { const nx = Math.max(b.x, Math.min(c.x, b.x + b.w)), ny = Math.max(b.y, Math.min(c.y, b.y + b.h)); return Math.hypot(c.x - nx, c.y - ny) < c.r; }
/** Independent matcher (DESIGN §5.1): does `t` answer step `s` of round r? */
function myMatch(r, s, t) {
  const p = s.params;
  switch (r.topic) {
    case 'colors': return t.kind === 'mug' && t.color === p.color;
    case 'shapes': return t.kind === 'badge' && t.shape === p.shape && (r.age < 5 || t.color === p.color);
    case 'size': return t.size === p.size && t.kind === p.kind;
    case 'animals': return t.animal === p.animal;
    case 'initial': return C.initialOf(t.animal, r.lang) === p.letter;
    case 'count': return t.kind === 'cone';
    case 'letters': return t.text === p.letter;
    case 'lower': return t.text === p.small && p.letter === p.small.toUpperCase();
    case 'add': return +t.text === p.a + p.b;
    case 'sub': return +t.text === p.a - p.b;
    case 'oddeven': return (+t.text % 2 ? 'odd' : 'even') === p.parity;
  }
}

// =====================================================================================================================
test('rng: deterministic, ranges, fork', () => {
  const a = new KD.RNG(42), b = new KD.RNG(42);
  for (let i = 0; i < 100; i++) assert.strictEqual(a.next(), b.next());
  const r = new KD.RNG('x');
  for (let i = 0; i < 1000; i++) { const v = r.int(2, 5); assert.ok(v >= 2 && v <= 5); const f = r.float(1, 2); assert.ok(f >= 1 && f < 2); }
  assert.strictEqual(new KD.RNG(1).sample([1, 2, 3, 4], 3).length, 3);
  assert.notStrictEqual(new KD.RNG(7).fork(1).next(), new KD.RNG(7).fork(2).next());
});

test('logical size: short side 720, long side clamped 960–1600', () => {
  const L = KD.World.logicalSize;
  assert.deepStrictEqual(L(1024, 768), { W: 960, H: 720 });
  assert.deepStrictEqual(L(852, 393), { W: 1561, H: 720 });
  assert.deepStrictEqual(L(393, 852), { W: 720, H: 1561 });
  assert.deepStrictEqual(L(3000, 500), { W: 1600, H: 720 });
  assert.deepStrictEqual(L(768, 1024), { W: 720, H: 960 });
});

test('layout: DESIGN §2 boxes (bubble, hud, shelf + 12 slots, Bun, item size)', () => {
  for (const v of VIEWPORTS) for (const age of AGES) {
    const L = KD.World.computeLayout(v.W, v.H, v.ins, null, age), ins = L.ins, P = v.H > v.W;
    assert.strictEqual(L.portrait, P);
    assert.strictEqual(L.groundY, v.H - ins.bottom - (P ? 26 : 14));
    assert.strictEqual(L.bubble.x, ins.left + 24);
    if (P) { assert.strictEqual(L.bubble.y, ins.top + 110); assert.strictEqual(L.bubble.h, 124); assert.strictEqual(L.shelf.y, L.bubble.y + L.bubble.h + (L.tall ? 52 : 24)); }
    else { assert.strictEqual(L.bubble.y, ins.top + 18); assert.strictEqual(L.bubble.h, 122); assert.ok(L.bubble.w <= 560); assert.strictEqual(L.shelf.y, Math.max(ins.top + CFG.shelfYLand, L.bubble.y + L.bubble.h + 12)); }
    const phone = (P ? v.H / v.W : v.W / v.H) > 1.9, big = L.shelf.size === 84;
    assert.strictEqual(L.phone, phone);
    assert.ok(!big || phone, 'big shelf only on phones');
    assert.strictEqual(L.shelf.x, ins.left + 24); assert.strictEqual(L.shelf.w, v.W - ins.left - ins.right - 48); assert.strictEqual(L.shelf.h, big ? 112 : 92);
    assert.strictEqual(L.shelf.slots.length, big && P ? 8 : 12); assert.strictEqual(L.shelf.size, big ? 84 : 64);
    if (phone && P) assert.ok(big, v.name + ': phone portrait gets the 84 px / 8-slot shelf');
    const hs = L.shelf.size / 2;
    for (const s of L.shelf.slots) { assert.ok(s.x - hs >= L.shelf.x - 1e-6 && s.x + hs <= L.shelf.x + L.shelf.w + 1e-6, 'slot on the plank ' + v.name); assert.strictEqual(s.y, L.shelf.y + L.shelf.h - 30); }
    const d = Math.abs(L.shelf.slots[1].x - L.shelf.slots[0].x);
    assert.ok(d >= L.shelf.size - 1e-6 || !big, 'phone shelf items do not overlap'); assert.ok(d <= Math.max(76, L.shelf.size + 12) + 1e-9);
    assert.strictEqual(L.shelf.slots[1].x < L.shelf.slots[0].x, !P, 'landscape fills from the right');
    assert.strictEqual(L.hud.x, v.W - ins.right - 160);
    assert.strictEqual(L.bun.x, ins.left + (P ? 104 : 118)); assert.strictEqual(L.bun.y, L.groundY - 4); assert.strictEqual(L.bun.h, P ? 200 : 230);
    const base = age <= 4 ? 112 : age === 5 ? 104 : 96, ks = phone ? [P ? 1.35 : 1.2, L.tall ? 1.15 : 1] : [L.tall ? 1.15 : 1];
    assert.ok(ks.map(k => Math.round(base * k)).includes(L.item), v.name + ' item ' + L.item);
    if (phone) assert.strictEqual(L.item, Math.round(base * ks[0]), v.name + ': phones get the bigger item at age ' + age);
    assert.ok(L.item >= 96, 'items ≥ 96 px');
  }
});

test('layout: every viewport × age holds the most mounds a round can have (capacity ≥ MAX_MOUNDS)', () => {
  for (const v of VIEWPORTS) for (const age of AGES) {
    const L = KD.World.computeLayout(v.W, v.H, v.ins, null, age);
    assert.ok(L.capacity >= C.MAX_MOUNDS, `${v.name} age ${age}: capacity ${L.capacity}`);
    for (const r of L.rows) if (r !== L.rows[0]) assert.ok(r.y >= L.shelf.y + L.shelf.h + L.item + 40 - 1e-9, 'back row below the shelf + item + 40');
  }
});

function checkPlacement(L, n, seed, label) {
  const pos = KD.World.placeMounds(L, n, null, seed);
  assert.strictEqual(pos.length, n, label);
  const item = L.item, mw = 1.55 * item, hitR = 0.6 * item + 14;
  const bunBox = { x: L.bun.x - L.bun.w / 2 - 10, y: L.bun.y - L.bun.h - 10, w: L.bun.w + 20, h: L.bun.h + 20 };   // + bunPad
  for (let i = 0; i < n; i++) {
    const p = pos[i];
    assert.ok(p.x - mw / 2 >= L.field.x0 - 1e-6 && p.x + mw / 2 <= L.field.x1 + 1e-6, `${label}: mound ${i} inside the field x (${p.x.toFixed(0)})`);
    assert.ok(p.y <= L.groundY && p.y >= L.field.y0 - 10, `${label}: mound ${i} y`);
    assert.ok(p.x + mw / 2 <= L.W - L.ins.right && p.x - mw / 2 >= L.ins.left, `${label}: on screen`);
    const hc = { x: p.x, y: p.y - 0.45 * item, r: hitR };
    for (const K of L.keep) assert.ok(!circleBox(hc, K), `${label}: mound ${i} hit area under the ${K.kind}`);
    const mb = { x: p.x - mw / 2, y: p.y - 1.25 * item, w: mw, h: 1.25 * item };
    assert.ok(!overlap(mb, bunBox), `${label}: mound ${i} overlaps Bun`);
    assert.ok(!circleBox(hc, bunBox), `${label}: mound ${i} hit area over Bun`);
    for (let j = 0; j < i; j++) assert.ok(Math.hypot(p.x - pos[j].x, p.y - pos[j].y) >= 1.45 * item - 1e-6, `${label}: mounds ${j},${i} ${Math.hypot(p.x - pos[j].x, p.y - pos[j].y).toFixed(0)} < 1.45 item`);
  }
  return pos;
}
test('layout: mound placement for 2–8 mounds on every viewport × age (inside field, apart, clear of keep-outs and Bun, deterministic)', () => {
  for (const v of VIEWPORTS) for (const age of AGES) {
    const L = KD.World.computeLayout(v.W, v.H, v.ins, null, age);
    for (let n = 2; n <= C.MAX_MOUNDS; n++) for (let s = 1; s <= 12; s++) checkPlacement(L, n, s * 977 + n, `${v.name} age ${age} n ${n}`);
    assert.deepStrictEqual(KD.World.placeMounds(L, 5, null, 3), KD.World.placeMounds(L, 5, null, 3));
  }
});

test('layout: fuzz 400 random aspects + safe insets + hudKeep boxes', () => {
  const r = new KD.RNG(5);
  for (let i = 0; i < 400; i++) {
    const land = r.chance(0.5), long = r.int(960, 1600);
    const W = land ? long : 720, H = land ? 720 : long;
    // device-like insets: notches only on phones (portrait long side ≥ 1400), tablets ≤ 40 px
    const ins = land ? (long >= 1400 ? { top: r.int(0, 20), right: r.int(0, 110), bottom: r.int(0, 40), left: r.int(0, 110) } : { top: r.int(0, 32), right: 0, bottom: r.int(0, 27), left: 0 })
      : long >= 1400 ? { top: r.int(0, 110), right: 0, bottom: r.int(0, 62), left: 0 } : { top: r.int(0, 40), right: 0, bottom: r.int(0, 34), left: 0 };
    const age = r.pick(AGES);
    const hk = r.chance(0.3) ? [{ x: W - ins.right - 150, y: ins.top + 4, w: 140, h: 60 }] : null;
    const L = KD.World.computeLayout(W, H, ins, null, age, hk);
    // iPhones (portrait ≥ 1.77) and iPads (≤ 1.45) hold 8; the odd 1.45–1.77 band holds ≥ 6 and squeezes the rest (next test)
    const ar = H / W, device = land || ar <= 1.45 || ar >= 1.77;
    assert.ok(L.capacity >= (device ? C.MAX_MOUNDS : 6), `fuzz ${W}x${H} ${JSON.stringify(ins)} age ${age}: capacity ${L.capacity}`);
    checkPlacement(L, r.int(2, Math.min(L.capacity, C.MAX_MOUNDS)), i, `fuzz ${W}x${H}`);
    if (!device) assert.strictEqual(KD.World.placeMounds(L, C.MAX_MOUNDS, null, i).length, C.MAX_MOUNDS);
  }
});

test('layout: over capacity (an odd viewport) still places every mound inside the field without stacking them', () => {
  const L = KD.World.computeLayout(720, 965, { top: 103, right: 0, bottom: 21, left: 0 }, null, 4);
  assert.ok(L.capacity < 8);
  const pos = KD.World.placeMounds(L, 8, null, 7);
  assert.strictEqual(pos.length, 8);
  for (let i = 0; i < 8; i++) {
    assert.ok(pos[i].x - L.moundW / 2 >= L.field.x0 - 1 && pos[i].x + L.moundW / 2 <= L.field.x1 + 1);
    for (let j = 0; j < i; j++) assert.ok(Math.hypot(pos[i].x - pos[j].x, pos[i].y - pos[j].y) >= 0.6 * L.item - 1e-6);
  }
});

test('layout: the world places its mounds and the safe tap points are inside the hit areas', () => {
  for (const v of VIEWPORTS) for (const topic of ['count', 'colors', 'letters']) {
    const age = topic === 'letters' ? 5 : 4;
    const w = roundOf(mkWorld({ vp: v, age }), topic, 3);
    for (const m of w.mounds) {
      const p = w.moundTap(m.id);
      assert.strictEqual(w._moundAt(p.x, p.y), m, `${v.name}: tap point of ${m.id} hits it`);
      assert.ok(p.x > w.layout.ins.left && p.x < v.W - w.layout.ins.right && p.y > w.layout.ins.top && p.y < v.H - w.layout.ins.bottom);
      for (const K of w.layout.keep) assert.ok(!(p.x >= K.x && p.x <= K.x + K.w && p.y >= K.y && p.y <= K.y + K.h), 'tap point under ' + K.kind);
    }
    const b = w.bunHit();
    assert.strictEqual(w._moundAt(b.x, b.y), null, 'Bun is not a mound');
  }
});

// ---------------------------------------------------------------- content
test('content: tables (palette hex, topics per age, shapes, animals)', () => {
  for (const c in HEX) assert.strictEqual(KD.PALETTE[c].base, HEX[c]);
  assert.deepStrictEqual(KD.COLORS, ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink']);
  assert.deepStrictEqual(KD.SHAPES, ['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'diamond', 'oval']);
  assert.deepStrictEqual(KD.ANIMALS, ['bear', 'deer', 'fox', 'rabbit', 'owl', 'hedgehog', 'raccoon', 'beaver']);
  assert.deepStrictEqual(KD.THING_KINDS, ['mug', 'badge', 'cone', 'toy', 'sign']);
  // DESIGN §5.1 initials (KD.WORDS = the shape i18n reads)
  const INI = { en: { bear: 'B', deer: 'D', fox: 'F', rabbit: 'R', owl: 'O', hedgehog: 'H', raccoon: 'R', beaver: 'B' },
    vi: { bear: 'G', deer: 'H', fox: 'C', rabbit: 'T', owl: 'C', hedgehog: 'N', raccoon: 'G', beaver: 'H' } };
  for (const l of LANGS) for (const a of KD.ANIMALS) {
    assert.strictEqual(C.initialOf(a, l), INI[l][a], l + ' initial of ' + a);
    const e = KD.WORDS[l].find(q => q.animal === a);
    assert.ok(e && e.word === KD.TOY_WORDS[l][a] && e.initial === INI[l][a], 'KD.WORDS ' + l + ' ' + a);
  }
  assert.deepStrictEqual(KD.ANIMALS.map(a => KD.TOY_WORDS.vi[a]), ['gấu', 'hươu', 'cáo', 'thỏ', 'cú', 'nhím', 'gấu mèo', 'hải ly']);
  assert.deepStrictEqual(KD.ANIMALS.map(a => KD.TOY_WORDS.en[a]), KD.ANIMALS);
  for (const k of ['mug', 'badge', 'cone', 'toy', 'sign']) assert.ok(CFG.peek[k] > 0 && CFG.thingW[k] > 0, 'peek / width for ' + k);
  for (const a of AGES) { assert.deepStrictEqual(KD.AGE_TOPICS[a], AGE_TOPICS[a]); assert.deepStrictEqual(C.topicsFor(a), AGE_TOPICS[a]); }
  for (const a of AGES) for (const t of KD.AGE_TOPICS[a]) assert.ok(KD.AGE_POOLS[a].includes(t));
  assert.deepStrictEqual(C.safeSetsOf(4), [], 'no clash-free set of 4 colours');
  assert.strictEqual(C.maxSafe(4, 0), 3); assert.strictEqual(C.maxSafe(5, 3), 5); assert.strictEqual(C.maxSafe(5, 1), 7);
});

function checkRound(r, label) {
  const err = C.validate(r);
  assert.strictEqual(err, null, label + ': ' + err);
  const age = r.age, nM = r.mounds.length;
  assert.ok(nM >= 2 && nM <= C.MAX_MOUNDS, label + ' mounds');
  assert.strictEqual(r.scoops, age <= 3 || r.topic === 'count' ? 2 : 3);
  if (r.roundIndex === 0) { assert.strictEqual(r.steps.length, 1, label + ' warm-up 1 step'); if (r.steps[0].mode === 'find') assert.strictEqual(nM, r.topic === 'size' ? 2 : age <= 4 ? 2 : 3, label + ' warm-up mounds'); }
  if (r.level === 0 && age <= 4) { assert.strictEqual(r.steps.length, 1, label + ' level 0: 1 step'); if (r.steps[0].mode === 'find') assert.ok(nM <= 3, label + ' level 0 ≤ 3 mounds'); }
  if (r.roundIndex === 0) assert.strictEqual(r.surprise, null);
  const cs = [...new Set(r.mounds.map(m => m.thing.color).filter(Boolean))];
  for (const [a, b] of pairsOf(age, r.level)) assert.ok(!(cs.includes(a) && cs.includes(b)), label + ' clash ' + a + '+' + b);
  if (age < 5) assert.ok(!cs.includes('pink'), label + ' pink < 5');
  const shapes = [...new Set(r.mounds.map(m => m.thing.shape).filter(Boolean))];
  for (const [a, b] of [['square', 'rect'], ['circle', 'oval'], ['square', 'diamond']]) assert.ok(!(shapes.includes(a) && shapes.includes(b)), label + ' shapes ' + a + '+' + b);
  const used = new Set();
  for (const s of r.steps) {
    const hits = r.mounds.filter(m => myMatch(r, s, m.thing)).map(m => m.id);
    if (s.mode === 'find') {
      assert.deepStrictEqual(hits, s.targets, label + ' exactly one match for ' + s.promptKey + ' ' + JSON.stringify(s.params));
      assert.ok(!used.has(s.targets[0])); used.add(s.targets[0]);
    } else assert.deepStrictEqual(hits.slice().sort(), s.targets.slice().sort(), label + ' ' + s.mode + ' targets');
    if (s.mode === 'count') { assert.ok(s.need < nM, 'a spare stays buried'); if (age <= 4) assert.ok(s.need <= 5); }
    if (s.mode === 'findAll') assert.ok(s.need >= 2 && s.need <= 3 && nM > s.need);
    if (s.promptKey === 'p.shapes5') {
      const t = r.mounds.find(m => m.id === s.targets[0]).thing;
      assert.ok(r.mounds.some(m => m.id !== s.targets[0] && m.thing.color === t.color) && r.mounds.some(m => m.id !== s.targets[0] && m.thing.shape === t.shape), label + ' shapes5 needs both');
    }
  }
  const pk = r.mounds.map(m => m.thing.kind);
  if (r.topic === 'colors') assert.ok(pk.every(k => k === 'mug'));
  if (r.topic === 'shapes') assert.ok(pk.every(k => k === 'badge'));
  if (r.topic === 'count') assert.ok(pk.every(k => k === 'cone'));
  if (r.topic === 'size') assert.ok(pk.every(k => k === pk[0]) && ['cone', 'mug'].includes(pk[0]), label + ' size: two cones or two mugs');
  if (r.topic === 'initial') { const ins = r.mounds.map(m => C.initialOf(m.thing.animal, r.lang)); assert.strictEqual(new Set(ins).size, ins.length, label + ' distinct initials'); }
  if (['animals', 'initial'].includes(r.topic)) assert.ok(pk.every(k => k === 'toy'));
  if (['letters', 'lower', 'add', 'sub', 'oddeven'].includes(r.topic)) assert.ok(pk.every(k => k === 'sign'));
  if (r.topic === 'lower') assert.ok(r.mounds.every(m => !/[il]/.test(m.thing.text)));
}
test('content: every topic × age 3–7 × 200 seeds × rounds 0–3 × level 0/1 × EN/VI is valid with exactly one match per find ask', () => {
  let n = 0;
  for (const topic of TOPICS) for (const age of AGES) for (let s = 0; s < 200; s++) {
    const lang = LANGS[s % 2], level = [0, 1, 2, 3][s % 4], rng = new KD.RNG(s * 31 + age);
    let prevKey = null, prevN = 0, prevAns = null, run = 0;
    for (let ri = 0; ri < 4; ri++) {
      const r = C.makeRound(topic, { age, lang, rng, roundIndex: ri, level, surprise: ri ? 'chipmunk' : null, short: ri === 3 && s % 4 === 0, prevKey, prevN, prevAns, prevAnsRun: run });
      const s0 = r.steps[0];
      if (prevAns !== null && s0.mode !== 'count' && s0.promptKey !== 'p.shapes5' && String(s0.nameValue) === String(prevAns))
        assert.ok(['size', 'oddeven'].includes(topic) && run < 2, `${topic} age ${age}: the same answer ${prevAns} again (run ${run})`);
      const ls = r.steps[r.steps.length - 1];
      if (ls.mode !== 'count') { run = String(ls.nameValue) === String(prevAns) ? run + 1 : 1; prevAns = ls.nameValue; }
      checkRound(r, `${topic} age ${age} seed ${s} r${ri} L${level}`);
      if (prevKey) assert.notStrictEqual(r.key, prevKey, `${topic} age ${age}: the same set twice in a row`);
      if (r.steps[0].mode === 'count') { if (prevN && C.countRange(age, ri, level)[1] > C.countRange(age, ri, level)[0]) assert.notStrictEqual(r.steps[0].need, prevN, 'count N repeats'); prevN = r.steps[0].need; }
      prevKey = r.key; n++;
    }
  }
  assert.ok(n >= 40000);
});

test('content: deterministic per seed; steps / mounds per age as DESIGN §5.1 (later rounds)', () => {
  const a = C.makeRound('colors', { age: 4, rng: new KD.RNG(9), roundIndex: 2, level: 1 }), b = C.makeRound('colors', { age: 4, rng: new KD.RNG(9), roundIndex: 2, level: 1 });
  assert.deepStrictEqual(a, b);
  const span = { 3: [2, 3], 4: [3, 4], 5: [4, 5], 6: [4, 6], 7: [4, 6] };
  for (const age of AGES) {
    const seen = new Set(), steps = new Set();
    for (let s = 0; s < 300; s++) {
      const topic = age <= 4 ? 'animals' : 'initial';
      const r = C.makeRound(age === 5 ? 'animals' : topic, { age, lang: 'en', rng: new KD.RNG(s), roundIndex: 2, level: 1 });
      seen.add(r.mounds.length); steps.add(r.steps.length);
      assert.ok(r.mounds.length >= span[age][0] && r.mounds.length <= span[age][1], `age ${age}: ${r.mounds.length} mounds`);
      if (age >= 5) assert.strictEqual(r.steps.length, 2);
    }
    assert.strictEqual(seen.size, span[age][1] - span[age][0] + 1, 'every mound count appears at age ' + age);
    if (age <= 4) assert.deepStrictEqual([...steps].sort(), [1, 2], '1–2 steps at age ' + age);
  }
  // count N ranges
  const rg = { 3: [3, 5], 4: [3, 4], 5: [4, 7], 6: [5, 7], 7: [5, 7] };
  for (const age of AGES) {
    const Ns = new Set();
    for (let s = 0; s < 300; s++) { const r = C.makeRound('count', { age, rng: new KD.RNG(s), roundIndex: 2, level: 1 }); Ns.add(r.steps[0].need); assert.strictEqual(r.mounds.length, Math.min(8, r.steps[0].need + 2)); }
    assert.deepStrictEqual([...Ns].sort((x, y) => x - y), Array.from({ length: rg[age][1] - rg[age][0] + 1 }, (_, i) => rg[age][0] + i), 'count N at age ' + age);
  }
  for (let s = 0; s < 100; s++) {
    const r0 = C.makeRound('count', { age: 4, rng: new KD.RNG(s), roundIndex: 0, level: 1 }), r1 = C.makeRound('count', { age: 4, rng: new KD.RNG(s), roundIndex: 1, level: 1 });
    assert.ok(r0.steps[0].need >= 1 && r0.steps[0].need <= 2); assert.ok(r1.steps[0].need >= 2 && r1.steps[0].need <= 3);
  }
});

test('content: variety — many different sets per topic and age; shapes5 / size / initial / lower rules', () => {
  for (const topic of TOPICS) for (const age of AGES) {
    const keys = new Set();
    for (let s = 0; s < 120; s++) keys.add(C.makeRound(topic, { age, lang: 'en', rng: new KD.RNG(s + 5), roundIndex: 2, level: 1 }).key);
    const want = topic === 'count' ? (age === 4 ? 2 : 3) : topic === 'size' ? (age === 3 || age === 4 ? 6 : 8) : topic === 'initial' ? 10 : topic === 'colors' && age === 3 ? 12 : topic === 'colors' && age === 4 ? 4 : topic === 'shapes' && age === 3 ? 15 : 20;
    assert.ok(keys.size >= want, `${topic} age ${age}: only ${keys.size} different sets`);
  }
  for (let s = 0; s < 200; s++) {
    const z = C.makeRound('size', { age: 3, rng: new KD.RNG(s), roundIndex: 2, level: 1 });
    assert.deepStrictEqual(z.mounds.map(m => m.thing.size).sort(), ['big', 'small']);
    assert.strictEqual(z.mounds[0].thing.kind, z.mounds[1].thing.kind);
    for (const lang of LANGS) {
      const r = C.makeRound('initial', { age: 6, lang, rng: new KD.RNG(s), roundIndex: 2, level: 1 });
      const ins = r.mounds.map(m => C.initialOf(m.thing.animal, lang));
      assert.strictEqual(new Set(ins).size, ins.length, 'distinct initials ' + lang);
      const has = a => r.mounds.some(m => m.thing.animal === a);
      if (lang === 'en') { assert.ok(!(has('bear') && has('beaver')), 'EN: bear + beaver never together'); assert.ok(!(has('rabbit') && has('raccoon')), 'EN: rabbit + raccoon never together'); assert.ok(r.mounds.length <= 6); }
      else { assert.ok(!(has('bear') && has('raccoon')), 'VI: gấu + gấu mèo'); assert.ok(!(has('deer') && has('beaver')), 'VI: hươu + hải ly'); assert.ok(!(has('fox') && has('owl')), 'VI: cáo + cú'); assert.ok(r.mounds.length <= 5); }
    }
  }
  assert.strictEqual(C.initialOf('deer', 'vi'), 'H'); assert.strictEqual(C.initialOf('raccoon', 'vi'), 'G'); assert.strictEqual(C.initialOf('owl', 'en'), 'O');
});

test('content: Talk time for every topic × age (picture choices, answer among them, 2 choices at age 3)', () => {
  for (const topic of TOPICS) for (const age of AGES) for (let s = 0; s < 60; s++) {
    const t = C.makeTalk(topic, { age, lang: LANGS[s % 2], rng: new KD.RNG(s), level: s % 4 }); t._level = s % 4;
    assert.strictEqual(t.promptKey, 'talk.' + topic);
    assert.ok(t.choices.length >= 2 && t.choices.length <= 3);
    if (age <= 3 && ['colors', 'shapes', 'animals', 'size', 'count'].includes(topic)) assert.strictEqual(t.choices.length, 2, topic + ' 2 choices at age 3');
    assert.ok(t.choices.some(c => c.id === t.answer));
    assert.strictEqual(new Set(t.choices.map(c => JSON.stringify(c.value))).size, t.choices.length, 'distinct choices');
    for (const c of t.choices) assert.ok(ICON_KINDS.includes(c.thing.kind), 'icon kind ' + c.thing.kind);
    if (t.show) assert.ok(ICON_KINDS.includes(t.show.kind));
    { const cs = t.choices.map(c => c.thing.color).filter(Boolean).concat(t.show && t.show.color ? [t.show.color] : []); for (const [a, b] of pairsOf(age, t._level)) assert.ok(!(cs.includes(a) && cs.includes(b)), 'talk clash'); }
    const ans = t.choices.find(c => c.id === t.answer);
    if (topic === 'colors') { assert.strictEqual(t.show.kind, 'mug'); assert.strictEqual(ans.value, t.show.color); }
    if (topic === 'count') { assert.strictEqual(t.show.kind, 'dots'); assert.strictEqual(ans.value, t.show.n); }
    if (topic === 'add') assert.strictEqual(ans.value, t.params.a + t.params.b);
    if (topic === 'sub') assert.strictEqual(ans.value, t.params.a - t.params.b);
    if (topic === 'oddeven') assert.strictEqual(t.choices.filter(c => (c.value % 2 ? 'odd' : 'even') === t.params.parity).length, 1);
    if (topic === 'size') assert.ok(t.choices.every(c => c.thing.kind === 'size' && ['cone', 'mug'].includes(c.thing.of)));
  }
});

test('content: chapter topics rotate between sessions (the left-out topic opens the next session)', () => {
  for (const age of AGES) {
    const r = new KD.RNG(age), first = C.topicsFor(age, r, null), second = C.topicsFor(age, r, first);
    const left = KD.AGE_POOLS[age].filter(t => !first.includes(t));
    assert.strictEqual(second[0], left[0]);
    assert.strictEqual(new Set(second).size, 4);
    const pool = KD.AGE_POOLS[age];
    for (let i = 2; i < 4; i++) assert.ok(pool.indexOf(second[i]) > pool.indexOf(second[i - 1]), 'chapters 2–4 in difficulty order');
  }
});

test('content: retarget gives a still-buried, uniquely matching find step', () => {
  for (let s = 0; s < 200; s++) for (const [topic, age] of [['colors', 4], ['shapes', 5], ['animals', 5], ['letters', 5], ['add', 6], ['sub', 7], ['initial', 6], ['lower', 6]]) {
    const r = C.makeRound(topic, { age, rng: new KD.RNG(s), roundIndex: 2, level: 1 });
    if (r.steps.length < 2) continue;
    const buried = r.mounds.map(m => m.id).filter(id => id !== r.steps[0].targets[0] && id !== r.steps[1].targets[0]);
    const ns = C.retarget(r, 1, buried);
    if (!ns) continue;
    assert.ok(buried.includes(ns.targets[0]));
    const hits = r.mounds.filter(m => myMatch(r, ns, m.thing)).map(m => m.id);
    assert.deepStrictEqual(hits, ns.targets, topic + ' retarget unique');
  }
});

// ---------------------------------------------------------------- world flows
test('world: ONE tap → the digger drives over, parks beside the mound and digs by itself (age 4: reveal ≈ 1.6–2.0 s near, ≤ 2.4 s far) → found → lift → float → sapling → shelved', () => {
  for (const age of [3, 4]) {
    const w = roundOf(mkWorld({ age }), 'animals', 1);
    const a = w.answer(), m = w.moundById(a.mound), t0 = w.time, n = age <= 3 ? 2 : 3, exp = digTime(w, m, n), exp0 = driveT(w, m);
    assert.strictEqual(m.state, 'buried'); assert.ok(w.interactive);
    evs(w);
    assert.strictEqual(tapMound(w, a.mound), 'dig');
    assert.strictEqual(m.state, 'digging'); assert.ok(!w.interactive);
    assert.ok(['drive', 'dig'].includes(w.digger.state)); assert.strictEqual(w.shovel.state, 'off', 'the old whirlwind stub stays off');
    const out = []; let revealT = 0, judgeT = 0;
    until(w, () => { for (const e of evs(w)) { out.push(e); if (e.type === 'reveal') revealT = w.time; if (e.type === 'found') judgeT = w.time; } return w.shelfItems.length === 1; });
    const ty = types(out).filter(t => ['dig', 'scoop', 'dump', 'reveal', 'found', 'fountain', 'hop', 'oasis', 'shelved'].includes(t));
    const sd = []; for (let i = 0; i < n; i++) sd.push('scoop', 'dump');
    assert.deepStrictEqual(ty, ['dig'].concat(sd, ['reveal', 'found', 'fountain', 'hop', 'oasis', 'shelved']));
    const pre = types(out.filter(e => e.type === 'drive' || e.type === 'park' || e.type === 'reveal'));
    assert.deepStrictEqual(pre.slice(0, pre.indexOf('reveal')), exp0 > 0 ? ['drive', 'park'] : [], 'it drives over and parks before it digs: ' + JSON.stringify(out.filter(e => e.type === 'drive' || e.type === 'park')));
    const sc = out.filter(e => e.type === 'scoop');
    sc.forEach((e, i) => { assert.strictEqual(e.i, i + 1); assert.strictEqual(e.n, n); });
    for (const e of out) if (['dig', 'drive', 'park', 'scoop', 'dump', 'reveal', 'found', 'fountain', 'hop', 'oasis', 'shelved', 'clodLand', 'puff'].includes(e.type)) assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y), e.type + ' x,y');
    assert.ok(Math.abs(revealT - t0 - exp) < 0.03, `dig took ${(revealT - t0).toFixed(3)} s, expected ${exp.toFixed(3)}`);
    if (age === 4) assert.ok(revealT - t0 > 1.35 && revealT - t0 <= 2.4, 'a mound opens in ' + (revealT - t0).toFixed(2) + ' s');
    assert.ok(Math.abs(judgeT - revealT - CFG.riseTime) < 0.02);
    assert.strictEqual(m.state, 'found', 'a found mound stays found (its sapling)'); assert.strictEqual(m.hasThing, false); assert.ok(m.dig > 0.95);
    assert.strictEqual(w.shelfItems[0].slot, 0);
    assert.strictEqual(tapMound(w, m.id), 'already', 'a tap on the sapling is "already" (no miss)'); assert.strictEqual(w.misses, 0);
  }
  // age 4, every mound of a round from a fresh start, iPhone / iPad portrait + landscape: tap → reveal 1.6–2.0 s for a near
  // mound (drive < 250 px), ≤ 2.4 s for any
  for (const v of [VIEWPORTS[0], VIEWPORTS[2], VIEWPORTS[4], VIEWPORTS[6]]) {
    const ids = roundWhere({ age: 4, vp: v }, 'colors', 2, r => r.mounds.length >= 3).mounds.map(m => m.id);
    for (const id of ids) {
      const w = roundWhere({ age: 4, vp: v }, 'colors', 2, r => r.mounds.length >= 3), m = w.moundById(id), d = w.digger;
      if (!m) continue;
      const pk = w._parkFor(m), D = Math.hypot(pk.x - d.x, pk.y - d.y), t0 = w.time;
      tapMound(w, id); until(w, () => w.dig && w.dig.phase === 'rise');
      const T = w.time - t0;
      assert.ok(T <= 2.4 + 1e-6, `${v.name}: far dig ${T.toFixed(2)} s (drive ${D.toFixed(0)} px)`);
      if (D < 250) assert.ok(T >= 1.4 && T <= 2.0, `${v.name}: near dig ${T.toFixed(2)} s (drive ${D.toFixed(0)} px)`);
    }
  }
});

test('world: extra taps on the digging mound queue fast scoops (max 2) and dig faster; taps elsewhere are busy (no miss)', () => {
  const w = roundOf(mkWorld({ age: 4 }), 'animals', 1), a = w.answer(), m = w.moundById(a.mound), t0 = w.time, dT = driveT(w, m);
  tapMound(w, a.mound); run(w, 0.05);
  const r = [tapMound(w, a.mound), tapMound(w, a.mound), tapMound(w, a.mound)];
  assert.deepStrictEqual(r, ['dig', 'dig', 'dig']);
  assert.strictEqual(w.dig.queued, 2, 'max 2 queued');
  const other = w.mounds.find(q => q.id !== a.mound && q.state === 'buried');
  assert.strictEqual(tapMound(w, other.id), 'busy');
  assert.ok(types(evs(w)).includes('busy'));
  assert.strictEqual(w.misses, 0); assert.strictEqual(other.state, 'buried');
  until(w, () => !w.dig || w.dig.phase === 'rise');
  const fast = w.time - t0, slow = dT + CFG.firstScoop + 2 * CFG.autoScoop;
  assert.ok(fast < slow - 0.25, `fast dig ${fast.toFixed(2)} s vs ${slow.toFixed(2)} s`);
  assert.ok(Math.abs(fast - (dT + CFG.firstScoop + 2 * CFG.scoopFast)) < 0.03, 'queued scoops run back to back at scoopFast (' + fast.toFixed(3) + ')');
});

test('world: wrong dig — wiggle, stays open, dims fully, sinks back to rise 0.55, a miss; tapping it again is "already" (no miss); stars 3/2/1', () => {
  const w = roundWhere({ age: 4 }, 'colors', 2, r => r.steps.length === 1 && r.mounds.length >= 3);
  const m = wrongMound(w);
  tapMound(w, m.id);
  const out = [];
  until(w, () => { out.push(...evs(w)); return !w.dig; });
  out.push(...evs(w));
  const e = out.find(x => x.type === 'wrong');
  assert.ok(e, 'wrong event');
  assert.strictEqual(e.got.nameKind, 'color'); assert.strictEqual(e.got.nameValue, m.thing.color);
  assert.strictEqual(e.want.nameValue, w.stepInfo.nameValue); assert.strictEqual(e.streak, 1);
  assert.strictEqual(m.state, 'open'); assert.strictEqual(w.misses, 1);
  let maxWob = 0; run(w, 0.4, () => { maxWob = Math.max(maxWob, Math.abs(m.twob)); });
  assert.ok(maxWob > 5 && maxWob <= 8.5, 'wiggle ±8 px (' + maxWob.toFixed(1) + ')');
  run(w, 2.5);
  assert.ok(Math.abs(m.dim - 1) < 0.02, 'dim ' + m.dim);
  assert.ok(Math.abs(m.rise - 0.55) < 0.03, 'sinks back partly (rise ' + m.rise.toFixed(2) + ')');
  assert.ok(Math.abs(m.twob) < 0.5, 'wiggle damped');
  assert.strictEqual(tapMound(w, m.id), 'already');
  assert.strictEqual(w.misses, 1);
  digRight(w);
  until(w, () => w.state === 'roundDone');
  assert.strictEqual(w.roundStars, 2);
  assert.strictEqual(w._starsFor(0), 3); assert.strictEqual(w._starsFor(2), 1); assert.strictEqual(w._starsFor(5), 1);
});

test('world: reveal spring overshoots (> 1) then settles at 1, with stretch going up and squash at the turn', () => {
  const w = roundOf(mkWorld({ age: 4 }), 'animals', 1), a = w.answer(), m = w.moundById(a.mound);
  tapMound(w, a.mound);
  until(w, () => w.dig && w.dig.phase === 'rise');
  let maxR = 0, maxS = 1, minS = 1;
  until(w, () => { maxR = Math.max(maxR, m.rise); if (m.state !== 'found') { maxS = Math.max(maxS, m.tsy); minS = Math.min(minS, m.tsy); } return m.state === 'found'; });
  assert.ok(maxR > 1.05 && maxR < 1.3, 'overshoot ' + maxR.toFixed(3));
  assert.ok(maxS > 1.08, 'stretch ' + maxS.toFixed(3)); assert.ok(minS < 0.97, 'squash ' + minS.toFixed(3));
  const w2 = roundOf(mkWorld({ age: 4, seed: 3 }), 'animals', 1), a2 = w2.answer(), m2 = w2.moundById(a2.mound);
  w2.mounds.forEach(q => { if (q !== m2) q.state = 'open'; });
  tapMound(w2, a2.mound);
  until(w2, () => w2.dig && w2.dig.phase === 'rise');
  m2.after = 'x';   // keep it in the hole: watch the spring settle
  w2.dig.t = -99; run(w2, 2);
  assert.ok(Math.abs(m2.rise - 1) < 0.01);
  assert.ok(Math.abs(m2.thingY - (m2.y - 0.12 * m2.h0)) < 1.5, 'stands on the hole rim');
  assert.ok(Math.abs(m2.clipY - (m2.y + 2)) < 1e-6);
});

test('world: a child who keeps tapping the SAME wrong open dune still gets the hint and then the assist (playtest P1-1)', () => {
  const w = roundOf(mkWorld({ age: 4 }), 'colors', 1);
  until(w, () => w.phase === 'dig');
  const bad = wrongMound(w); assert.ok(bad, 'a wrong dune');
  tapMound(w, bad.id); until(w, () => !w.dig && bad.state !== 'buried'); evs(w);
  const step = w.step, round = w.round; let hint = false, assist = false;
  for (let k = 0; k < 12 && !assist; k++) {
    tapMound(w, bad.id); run(w, 0.6);
    const e = types(evs(w)); hint = hint || e.includes('hint'); assist = assist || e.includes('assist');
  }
  assert.ok(hint, 'hint shown'); assert.ok(assist, 'assist sent the digger to the right mound');
  until(w, () => w.step !== step || w.round !== round || w.phase !== 'dig');
});
test('world: geometry — buried thingY / clipY follow pileTop and peek (DESIGN §5.2)', () => {
  for (const [topic, age] of [['colors', 4], ['shapes', 4], ['animals', 4], ['count', 4], ['letters', 5]]) {
    const w = roundOf(mkWorld({ age }), topic, 1);
    for (const m of w.mounds) {
      const pk = ((m.thing.kind === 'badge' && CFG.peekShape[m.thing.shape]) || PEEK[m.thing.kind]) * (age >= 5 ? 0.85 : 1);
      assert.ok(Math.abs(m.peek - pk) < 1e-9, 'peek ' + m.thing.kind);
      const top = m.y - m.h0;
      assert.ok(Math.abs(m.thingY - (top + m.size * (1 - pk))) < 1e-6, 'thingY');
      assert.ok(Math.abs(m.clipY - (top + 4)) < 1e-6, 'clipY');
      assert.ok(Math.abs(m.w - 1.55 * w.layout.item) < 1e-6 && Math.abs(m.h0 - 0.62 * w.layout.item) < 1e-6);
      assert.strictEqual(m.pop, 1);
    }
  }
});

test('world: the DIGGER — quintic drive (no teleports, wheels roll by distance / wheelR, tilt with the acceleration, suspension bounce), parks beside the mound clear of its clue, a smooth bucket path that bites into the mound top and dumps high behind the cab (a big clod thrown backwards), arm targets within reach', () => {
  for (const v of [VIEWPORTS[0], VIEWPORTS[2], VIEWPORTS[4], VIEWPORTS[6]]) {
    const w = roundWhere({ age: 4, vp: v }, 'colors', 2, r => r.mounds.length >= 3), L = w.layout, d = w.digger;
    // the farthest mound from the digger
    const m = w.mounds.slice().sort((p, q) => Math.hypot(q.x - d.x, q.y - d.y) - Math.hypot(p.x - d.x, p.y - d.y))[0];
    const pk = w._parkFor(m), D = Math.hypot(pk.x - d.x, pk.y - d.y), w0 = d.wheel, s = d.size, x0 = d.x;
    assert.ok(Math.abs(s - Math.max(CFG.diggerK * L.item, CFG.diggerMinBun * L.bun.h)) < 1e-9, 'size = max(1.15 item, 0.62 Lala)');
    evs(w); tapMound(w, m.id);
    let maxStep = 0, maxTip = 0, maxTilt = 0, maxBounce = 0, prevTip = null, prevX = d.x, prevY = d.y, scoops = 0, dumps = 0, parked = false, tiltSeen = 0;
    const R = CFG.boomK + CFG.stickK;
    until(w, () => {
      const e = evs(w), tip = { x: d.x + d.reachX, y: d.y + d.reachY };
      maxStep = Math.max(maxStep, Math.hypot(d.x - prevX, d.y - prevY)); prevX = d.x; prevY = d.y;
      if (prevTip) maxTip = Math.max(maxTip, Math.hypot(tip.x - prevTip.x, tip.y - prevTip.y));
      prevTip = tip;
      maxTilt = Math.max(maxTilt, Math.abs(d.tilt)); maxBounce = Math.max(maxBounce, Math.abs(d.bounce));
      if (d._drive) tiltSeen = Math.max(tiltSeen, Math.abs(d.tilt));
      const A = KD.World.diggerArm(d);
      if (w.dig && w.dig.phase === 'scoop') assert.ok(Math.hypot(A.tip.x - d.reachX, A.tip.y - d.reachY) < 0.1 * s, v.name + ' the bucket follows its path (' + (Math.hypot(A.tip.x - d.reachX, A.tip.y - d.reachY) / s).toFixed(3) + ' size off)');
      assert.ok(Math.hypot(A.wrist.x - A.pivot.x, A.wrist.y - A.pivot.y) <= R * s * 1.001 + 1e-6, v.name + ' the bucket target is within the arm reach: ' + (Math.hypot(d.reachX - A.pivot.x, d.reachY - A.pivot.y) / s).toFixed(2) + ' ' + d.state + ' ' + (w.dig && w.dig.phase) + ' u ' + (w.dig && (w.dig.t / w.dig.len).toFixed(2)) + ' face ' + d.face + ' dx ' + ((m.x - d.x) / s).toFixed(2));
      for (const x of e) {
        if (x.type === 'park') { parked = true; assert.ok(Math.abs(d.x - pk.x) < 1e-6 && Math.abs(d.y - pk.y) < 1e-6, 'parks at its spot'); }
        if (x.type === 'scoop') {
          scoops++;
          const top = m.y - m.h0 * (1 - m.dig);
          assert.ok(tip.y > top - 2, 'the bucket bites INTO the mound top (' + (tip.y - top).toFixed(1) + ')');
          assert.ok(Math.abs(tip.x - m.x) < 0.5 * m.w, 'on the mound');
          assert.ok(d.curl < 0.2, 'open bucket at the bite (' + d.curl.toFixed(2) + ')');
        }
        if (x.type === 'dump') {
          dumps++;
          assert.ok(tip.y < d.y - 0.9 * s || tip.y <= w._tipTop(tip.x) + 1, 'dumps high (' + ((d.y - tip.y) / s).toFixed(2) + ' size)');
          assert.ok((tip.x - m.x) * (d.face) < 0, 'dumps on the cab side, away from the mound');
          const big = w.sand.filter(c => c.big && !c.landed);
          assert.ok(big.length >= 1, 'a big clod');
          const bg = big[big.length - 1]; assert.ok(bg.vx * d.face < 0 && bg.vy < 0, v.name + ' thrown up and back ' + bg.vx.toFixed(0) + ',' + bg.vy.toFixed(0) + ' face ' + d.face);
        }
      }
      return w.dig && w.dig.phase === 'rise';
    });
    assert.ok(parked); assert.strictEqual(scoops, 3); assert.strictEqual(dumps, 3);
    assert.ok(maxStep < 40, 'no teleport (' + maxStep.toFixed(1) + ' px / step)'); assert.ok(maxTip < 45, 'the bucket moves smoothly (' + maxTip.toFixed(1) + ' px / step)');
    if (Math.abs(pk.x - x0) > 150) {
      assert.ok(Math.abs(Math.abs(d.wheel - w0) - D / (CFG.wheelR * s)) < 0.02 * D / (CFG.wheelR * s) + 0.05, 'wheels roll by the distance');
      assert.ok(tiltSeen > 0.02, 'the body tilts with the acceleration (' + tiltSeen.toFixed(3) + ')');
    }
    assert.ok(maxTilt <= CFG.tiltMax + 0.06, 'tilt ' + maxTilt.toFixed(3)); assert.ok(maxBounce < 0.08 * s && maxBounce > 0.3, 'bounce ' + maxBounce.toFixed(2));
    // parked beside the mound: the body leaves the clue (the middle of the mound) free
    const bb = w._diggerBodyBox();
    if (Math.abs(d.x - (m.x - d.face * CFG.parkDX * s)) < 1e-6) assert.ok(bb.x > m.x + 0.25 * L.item || bb.x + bb.w < m.x - 0.25 * L.item, v.name + ': the parked digger covers the clue');
  }
  for (const k of ['whirlDrop', 'whirlLean', 'spinRate', 'shovelIn', 'fountainH', 'pounceDive', 'slideMax', 'twirlTime', 'rubDemoTime']) assert.strictEqual(CFG[k], undefined, 'CONFIG.' + k + ' removed');
});

test('world: LIFT for every right find — the bucket slides under it (liftUnder), lifts it (liftUp; the find rides the bucket tip, thingX follows it), bobs ±6 px (liftHold), floats off from the bucket, the arm lowers (liftDown), then the sapling grows (oasisTime)', () => {
  for (const topic of ['colors', 'animals', 'shapes']) {
    const w = roundOf(mkWorld({ age: 4 }), topic, 1), a = w.answer(), m = w.moundById(a.mound), d = w.digger;
    evs(w); tapMound(w, a.mound);
    const out = [], tl = {}; let parkX = 0, maxBob = 0, jetAtHop = -1, hopE = null, thingAtHop = null, maxJetPx = 0, rides = 0;
    until(w, () => {
      for (const e of evs(w)) { out.push(e); if (!(e.type in tl)) tl[e.type] = w.time; if (e.type === 'dig') parkX = e.park.x; if (e.type === 'hop') { jetAtHop = m.jet; hopE = e; thingAtHop = { x: m._pthingX, y: m.jetY }; assert.strictEqual(w.flying[0].x0, e.x); assert.strictEqual(w.flying[0].y0, e.y); } }
      if (m.state === 'found' && m.hasThing && m.after === 'lift') {
        const base = m.y - CFG.standY * m.h0;
        assert.ok(Math.abs(m.jetY - m.thingY) < 1e-6, 'jetY = the riding find');
        assert.strictEqual(d.state, 'lift');
        if (m.foundT >= CFG.liftUnder) {
          rides++;
          const A = KD.World.diggerArm(d);
          assert.ok(A.reach, 'the bucket reaches the find');
          assert.ok(Math.abs(d.x + A.cup.x - m.thingX) < 0.5 && Math.abs(d.y + A.cup.y - (m.thingY - CFG.liftSink * d.size)) < 0.5, 'the find sits in the bucket (' + (d.x + A.cup.x - m.thingX).toFixed(2) + ', ' + (d.y + A.cup.y - m.thingY).toFixed(2) + ')');
          if (m.foundT > CFG.liftUnder + CFG.liftUp) assert.ok(Math.abs(m.tsx - CFG.liftScale) < 1e-6 && Math.abs(m.tsy - CFG.liftScale) < 1e-6, 'shrunk into the bucket');
        }
        maxJetPx = Math.max(maxJetPx, base - m.jetY);
        if (m.foundT > CFG.liftUnder + CFG.liftUp + 0.01) maxBob = Math.max(maxBob, Math.abs(base - m.jetY - w._jetMax(m)));
      }
      return m.after === 'done';
    });
    assert.ok(rides > 50, 'it rides the bucket');
    assert.ok(!types(out).includes('twirl') && !types(out).includes('hatch'), 'no twirl / hatch');
    const f = out.find(e => e.type === 'fountain');
    assert.ok(f && f.id === m.id && Math.abs(f.y - (m.y - CFG.standY * m.h0)) < 1e-6 && Math.abs(f.x - m.x) < 1e-6 && f.h === w._jetMax(m), 'fountain (= lift start) at the hole');
    assert.ok(Math.abs(tl.fountain - tl.found - CFG.liftUnder) < 0.02, 'the lift starts once the bucket is under the find');
    assert.ok(Math.abs(tl.hop - tl.found - CFG.liftUnder - CFG.liftUp - CFG.liftHold) < 0.02, 'it floats after under + up + hold');
    assert.ok(maxBob <= CFG.liftBob + 1e-6 && maxBob > 0.8 * CFG.liftBob, 'bob ±6 (' + maxBob.toFixed(2) + ')');
    assert.ok(maxJetPx > 0.95 * w._jetMax(m) && w._jetMax(m) > 60, 'lifted ' + maxJetPx.toFixed(0) + ' px');
    assert.ok(jetAtHop > 0.99, 'still up at the float start');
    assert.ok((hopE.x - m.x) * (parkX - m.x) > 0 && Math.abs(hopE.x - m.x) > 0.1 * d.size, 'the bucket arcs back towards the cab while lifting');
    assert.ok(Math.abs(tl.oasis - tl.hop - CFG.liftDown) < 0.02, 'the sapling after the arm lowered');
    assert.strictEqual(m.jet, 0); assert.strictEqual(m.oasis, 1); assert.strictEqual(m.state, 'found'); assert.strictEqual(m.thingX, m.x);
    const o = out.find(e => e.type === 'oasis'); assert.ok(o && o.id === m.id && Number.isFinite(o.x));
    assert.ok(['wait', 'home', 'drive'].includes(d.state), 'the digger waits (or backs off) after the lift: ' + d.state);
    assert.deepStrictEqual(w.eggBits, []);
  }
  // a count round: tapping the next mound while the bucket still lifts → the find floats off at once, the digger drives on
  const w = roundWhere({ age: 4 }, 'count', 2, r => r.steps[0].need >= 3);
  digRight(w); const m0 = w.mounds.find(q => q.state === 'found'); assert.strictEqual(m0.after, 'lift');
  evs(w); tapMound(w, w.answer().mound);
  assert.strictEqual(w.dig.phase, 'waitLift', 'the next dig waits for the lift to go up');
  until(w, () => m0.after !== 'lift');
  assert.ok(m0.foundT >= CFG.liftUnder + CFG.liftUp - 1e-6, 'the lift went up first'); assert.strictEqual(m0.hasThing, false); assert.strictEqual(w.flying.length, 1);
  const e0 = evs(w); assert.ok(types(e0).includes('fountain') && types(e0).includes('hop')); assert.strictEqual(w.dig.phase, 'drive');
  until(w, () => w.state !== 'round' || w.interactive); until(w, () => m0.after === 'done');
});

test('world: the bucket never lifts a find into the bunting (thing top ≥ bunting bottom + 10) on every viewport × age, back rows included', () => {
  for (const v of VIEWPORTS) for (const age of [3, 4, 6]) {
    const w = roundWhere({ age, vp: v }, 'count', 2, r => r.mounds.length >= 6);
    const S = w.layout.shelf;
    for (const m of w.mounds) {
      const top = m.y - CFG.standY * m.h0 - w._jetMax(m) - CFG.liftBob - m.size;
      assert.ok(top >= S.y + S.h + CFG.liftPad - 1e-6, `${v.name} age ${age}: ${m.id} thing top ${top.toFixed(0)} under the bunting ${S.y + S.h}`);
      assert.ok(w._jetMax(m) >= 0 && w._jetMax(m) <= CFG.liftH);
    }
    // a real find on the back-most dune
    const back = w.mounds.slice().sort((p, q) => p.y - q.y)[0];
    tapMound(w, back.id); let minTop = 1e9;
    until(w, () => { if (back.hasThing && back.state === 'found') minTop = Math.min(minTop, back.thingY - back.size); return !back.hasThing; });
    assert.ok(minTop >= S.y + S.h + CFG.liftPad - 1e-6, v.name + ' back-row ride ' + minTop.toFixed(0));
  }
});

test('world: sapling (m.oasis) — every right find grows one (count: every pinecone), the mounds stay "found" until the round clears; wrong holes get none', () => {
  const w = roundWhere({ age: 4 }, 'count', 2, r => r.steps[0].need >= 3);
  const N = w.stepInfo.need;
  for (let i = 0; i < N; i++) { until(w, () => w.interactive); digRight(w); }
  run(w, CFG.liftUnder + CFG.liftUp + CFG.liftHold + CFG.liftDown + CFG.oasisTime + 0.2);
  const found = w.mounds.filter(m => m.state === 'found');
  assert.strictEqual(found.length, N);
  for (const m of found) { assert.strictEqual(m.oasis, 1, m.id + ' pool grown'); assert.strictEqual(m.hasThing, false); assert.strictEqual(m.jet, 0); }
  for (const m of w.mounds.filter(q => q.state === 'buried')) assert.strictEqual(m.oasis, 0);
  // the growth is smooth and monotone
  const w2 = roundOf(mkWorld({ age: 4 }), 'animals', 1), a2 = w2.answer(), m2 = w2.moundById(a2.mound);
  tapMound(w2, a2.mound); until(w2, () => m2.after === 'oasis');
  const vals = []; until(w2, () => { vals.push(m2.oasis); return m2.after === 'done'; });
  for (let i = 1; i < vals.length; i++) assert.ok(vals[i] >= vals[i - 1] - 1e-12);
  assert.ok(Math.abs(vals.length * H - CFG.oasisTime) < 0.03, 'oasisTime ' + (vals.length * H).toFixed(2));
  // a wrong dig: no lift, no sapling
  const w3 = roundOf(mkWorld({ age: 4 }), 'animals', 1), wr = wrongMound(w3);
  tapMound(w3, wr.id); const o3 = []; until(w3, () => { o3.push(...evs(w3)); return !w3.dig; }); run(w3, 2); o3.push(...evs(w3));
  assert.ok(!types(o3).includes('fountain') && !types(o3).includes('oasis')); assert.strictEqual(wr.oasis, 0); assert.strictEqual(wr.jet, 0);
  // the clear phase sinks the oasis dunes like the others
  until(w, () => w.state === 'roundDone' && w.phase === 'clear'); run(w, CFG.sinkTime + 0.05);
  for (const m of found) assert.ok(m.pop < 0.01, 'sunk');
});

test('world: float to the aurora — ease-in-out 0.9 s, sway ≤ 18 px, scales to the slot size, a sparkle trail ≤ 10, settle bounce; aurora n / glow', () => {
  const w = roundOf(mkWorld({ age: 4 }), 'shapes', 1), a = w.answer();
  assert.deepStrictEqual(w.aurora, { n: 0, glow: 0, ripple: 0 });
  tapMound(w, a.mound);
  until(w, () => w.flying.length === 1);
  const out = evs(w), hop = out.find(e => e.type === 'hop');
  assert.ok(hop && hop.float && Number.isFinite(hop.toX));
  const f = w.flying[0], t0 = w.time, sl = w.layout.shelf.slots[f.slot];
  let maxDev = 0, maxRot = 0, maxTrail = 0, lastY = f.y, mono = true, vs = [];
  until(w, () => {
    if (w.flying.length) {
      const u = Math.min(1, f.t / f.T), lx = f.x0 + (f.x1 - f.x0) * (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
      maxDev = Math.max(maxDev, Math.abs(f.x - lx)); maxRot = Math.max(maxRot, Math.abs(f.rot)); maxTrail = Math.max(maxTrail, f.trail.length);
      if (f.y > lastY + 1e-9) mono = false; vs.push(lastY - f.y); lastY = f.y;
      for (const q of f.trail) assert.ok(Number.isFinite(q.x) && Number.isFinite(q.y));
    }
    return w.shelfItems.length === 1;
  });
  const T = w.time - t0;
  assert.ok(Math.abs(T - CFG.floatTime) < 0.03, 'float time ' + T.toFixed(3));
  assert.ok(maxDev <= CFG.floatSway + 1e-6 && maxDev > 0.8 * CFG.floatSway, 'sway ' + maxDev.toFixed(1));
  assert.ok(mono, 'it only rises (no ballistic arc)'); assert.ok(maxRot < 0.2, 'no spin');
  assert.ok(vs[1] < vs[Math.floor(vs.length / 2)] && vs[vs.length - 1] < vs[Math.floor(vs.length / 2)], 'ease in and out');
  assert.ok(maxTrail === CFG.trailN, 'trail of ' + maxTrail);
  const it = w.shelfItems[0];
  assert.strictEqual(it.s, w.layout.shelf.size); assert.strictEqual(it.sy, 1, 'no landing squash');
  const e2 = evs(w).find(e => e.type === 'shelved'); assert.ok(e2 && e2.n === 1 && e2.dino === undefined);
  assert.strictEqual(w.aurora.n, 1); assert.ok(w.aurora.glow > 0.95, 'glow flashes');
  let minY = 1e9; run(w, 0.5, () => { minY = Math.min(minY, it.y); });
  assert.ok(minY < sl.y - 2 && minY > sl.y - 15, 'a little settle bounce (' + (sl.y - minY).toFixed(1) + ' px)');
  assert.ok(Math.abs(it.y - sl.y) < 1.5, 'settled');
  run(w, 2); assert.ok(w.aurora.glow < 0.1, 'glow decays');
});

test('world: sand — a few bits fly off each bite; each dump throws ONE big clod + 4–6 bits (ballistic, gravity 1400) that land on the ground line (clodLand), fade; ≤ 80; never off screen', () => {
  const w = roundOf(mkWorld({ age: 4, vp: VIEWPORTS[1] }), 'colors', 2), a = w.answer(), L = w.layout;
  tapMound(w, a.mound);
  const lands = []; let dumps = 0, bigAtDump = [];
  until(w, () => {
    for (const e of evs(w)) {
      if (e.type === 'dump') { dumps++; bigAtDump.push(w.sand.filter(c => c.big && !c.landed).length); }
      if (e.type === 'clodLand') lands.push(e);
    }
    return w.dig && w.dig.phase === 'rise';
  });
  assert.strictEqual(dumps, 3);
  const c = w.sand.find(q => !q.landed);
  if (c) { const v0 = c.vy; w.update(H); if (!c.landed) assert.ok(Math.abs((c.vy - v0) / H - 1400) < 1, 'gravity'); }
  const all = w.sand.slice();
  assert.ok(all.filter(q => q.big).length >= 2, 'big clods'); assert.ok(all.filter(q => !q.big).length >= 8, 'small bits');
  run(w, 2.0, () => lands.push(...evs(w).filter(e => e.type === 'clodLand')));
  assert.ok(all.every(q => q.landed || !w.sand.includes(q)), 'all landed');
  assert.ok(lands.filter(e => e.big).length === 3, 'every big clod lands with a puff (' + lands.filter(e => e.big).length + ')');
  for (const e of lands) { assert.ok(e.x >= L.ins.left && e.x <= L.W - L.ins.right && e.y <= L.groundY + 8 + 1e-6, 'lands on screen'); }
  for (let k = 0; k < 30; k++) w._dumpClods(w.digger.x, w.digger.y - 200, -900, -400, null);
  assert.ok(w.sand.length <= 80);
  run(w, 2);
  for (const q of w.sand) assert.ok(q.x >= L.ins.left + CFG.clodPad - 1 && q.x <= L.W - L.ins.right - CFG.clodPad + 1, 'a hard throw still lands on screen (' + q.x.toFixed(0) + ')');
});

test('world: count to N — every bone counts (i of N), the step ends at N, the spares stay buried', () => {
  const w = roundWhere({ age: 4 }, 'count', 2, r => r.steps[0].need >= 4);
  const N = w.stepInfo.need, counts = [];
  for (let i = 0; i < N; i++) {
    assert.ok(w.interactive, 'interactive before bone ' + (i + 1));
    const e = digRight(w).find(x => x.type === 'found');
    counts.push(e.count);
    if (i < N - 1) until(w, () => w.interactive);
  }
  assert.deepStrictEqual(counts, Array.from({ length: N }, (_, i) => ({ i: i + 1, n: N })));
  assert.ok(!w.interactive);
  assert.strictEqual(w.mounds.filter(m => m.state === 'buried').length, w.mounds.length - N);
  until(w, () => w.state === 'roundDone');
  assert.strictEqual(w.roundStars, 3);
});

test('world: findAll odd/even — the wrong parity is a mistake, done after all right ones', () => {
  const w = roundOf(mkWorld({ age: 7 }), 'oddeven', 2), s = w.stepInfo;
  assert.strictEqual(s.mode, 'findAll');
  const bad = wrongMound(w); tapMound(w, bad.id); until(w, () => !w.dig);
  assert.ok(types(evs(w)).includes('wrong')); assert.strictEqual(w.misses, 1);
  for (let i = 0; i < s.need; i++) { until(w, () => w.interactive); digRight(w); }
  until(w, () => w.state === 'roundDone');
  assert.strictEqual(w.roundStars, 2);
});

test('world: a 2-step round — stepDone, "Now…" ask after 0.6 s; a step whose mound was dug open earlier is re-targeted', () => {
  const w = roundWhere({ age: 5 }, 'animals', 2, r => r.steps.length === 2);
  digRight(w);
  const out = []; let stepT = 0, askT = 0;
  until(w, () => { for (const e of evs(w)) { out.push(e); if (e.type === 'stepDone') stepT = w.time; if (e.type === 'ask') askT = w.time; } return w.interactive; });
  assert.ok(Math.abs(askT - stepT - CFG.askGap) < 0.02);
  const ask = out.find(e => e.type === 'ask'); assert.strictEqual(ask.step, 1); assert.strictEqual(ask.first, false);
  // re-target: dig step 2's target as a wrong answer in step 1
  const w2 = roundWhere({ age: 5 }, 'animals', 2, r => r.steps.length === 2 && r.mounds.length >= 4, null);
  const t2 = w2.cur.steps[1].targets[0];
  tapMound(w2, t2); until(w2, () => !w2.dig); evs(w2);
  assert.strictEqual(w2.moundById(t2).state, 'open');
  digRight(w2);
  until(w2, () => w2.interactive || w2.state !== 'round');
  if (w2.state === 'round') {
    const s2 = w2.stepInfo;
    assert.notStrictEqual(s2.targets[0], t2, 're-targeted');
    assert.strictEqual(w2.moundById(s2.targets[0]).state, 'buried');
    assert.strictEqual(w2.mounds.filter(m => myMatch(w2.cur, s2, m.thing)).length, 1);
    digRight(w2);
  }
  until(w2, () => w2.state === 'roundDone');
});

test('world: empty sand taps — dust (sandTap), the 2nd shows a hint; hint cooldown 6 s; assist after 4 (age ≤ 4) / 5 (age 5+)', () => {
  for (const age of [4, 6]) {
    const w = roundOf(mkWorld({ age }), age <= 4 ? 'animals' : 'initial', 2), L = w.layout;
    const sx = L.field.x0 + 10, sy = L.groundY - 4;   // a sand point with no mound
    assert.strictEqual(w._moundAt(sx, sy), null);
    assert.strictEqual(tapAt(w, sx, sy), 'sand');
    assert.ok(types(evs(w)).includes('sandTap'));
    assert.strictEqual(tapAt(w, sx, sy), 'sand');
    let e = evs(w); assert.ok(types(e).includes('hint'), 'hint after 2');
    const hId = e.find(x => x.type === 'hint').id;
    assert.strictEqual(hId, w.answer().mound);
    assert.ok(w.hintHand && w.hintHand.id === hId);
    run(w, 0.3); assert.ok(w.moundById(hId).glow > 0.5);
    tapAt(w, sx, sy); tapAt(w, sx, sy);
    assert.ok(!types(evs(w)).includes('hint'), 'cooldown');
    const need = age <= 4 ? 4 : 5;
    while (w._noProg < need) tapAt(w, sx, sy);
    evs(w);
    const wrong = wrongMound(w);
    assert.strictEqual(tapMound(w, wrong.id), 'dig');
    e = evs(w);
    const as = e.find(x => x.type === 'assist');
    assert.ok(as, 'assist'); assert.strictEqual(w.dig.id, w.stepInfo.targets[0], 'the shovel digs the right one');
    assert.strictEqual(wrong.state, 'buried');
    assert.strictEqual(w.misses, 0, 'sand taps are no mistakes');
  }
});

test('world: idle nudges at 12 → 18 → 27 → 30 s; the 2nd idle also hints; a dig resets them', () => {
  const w = roundOf(mkWorld({ age: 4 }), 'animals', 1), t0 = w.time, at = [];
  let hintIdle = 0;
  run(w, 100, () => { for (const e of evs(w)) { if (e.type === 'idle') at.push(+(w.time - t0).toFixed(1)); if (e.type === 'hint' && e.idle) hintIdle++; } });
  const gaps = at.map((t, i) => i ? +(t - at[i - 1]).toFixed(1) : t);
  assert.deepStrictEqual(gaps.slice(0, 4), [12, 18, 27, 30]);
  assert.ok(hintIdle >= 1);
  assert.strictEqual(w.state, 'round', 'no fail state, still waiting');
});

test('world: hint() manual, pokeBun repeats the prompt, soft drag digs nothing; a slow still press on a drift digs', () => {
  const w = roundOf(mkWorld({ age: 4 }), 'animals', 1);
  const h = w.hint(); assert.ok(h && h.mound === w.answer().mound);
  const b = w.bunHit();
  assert.strictEqual(tapAt(w, b.x, b.y), 'pokeBun');
  const pe = evs(w).find(e => e.type === 'pokeBun'); assert.strictEqual(pe.promptKey, w.stepInfo.promptKey); assert.ok(Number.isFinite(pe.x));
  const m = w.mounds[0], p = w.moundTap(m.id);
  w.pointerDown(p.x, p.y); w.pointerMove(p.x, p.y - 220); assert.strictEqual(w.pointerUp(p.x, p.y - 220), null);   // a drag off the drift
  const s = evs(w).filter(e => e.type === 'soft'); assert.strictEqual(s.length, 1); assert.strictEqual(s[0].id, m.id);
  assert.strictEqual(m.state, 'buried'); assert.ok(!w.dig);
  // a small wobble of the finger is still a tap (released 40 px away: judged at the release point)
  { const w2 = roundOf(mkWorld({ age: 4 }), 'animals', 1), p2 = w2.moundTap(w2.mounds[0].id);
    w2.pointerDown(p2.x, p2.y); w2.pointerMove(p2.x + 20, p2.y + 20); assert.strictEqual(w2.pointerUp(p2.x + 20, p2.y + 20), 'dig'); }
  w.pointerDown(p.x, p.y); run(w, 1.1); assert.strictEqual(w.pointerUp(p.x, p.y), 'dig');   // playtest P2-3: a gentle toddler press
  assert.ok(w.dig && w.dig.id === m.id);
  run(w, 3);
});

test('world: surprises — chipmunk pops 3–8 s after the ask on free sand, tap → chipmunkTap; robin glides, tap → loop-the-loop; a mound always wins', () => {
  const w = roundOf(mkWorld({ age: 3, surprise: true, seed: 4 }), 'colors', 1, { surprise: 'chipmunk' });
  const t0 = w.time;
  until(w, () => !!w.chipmunk);
  const dt = w.time - t0; assert.ok(dt >= 3 - 1e-6 && dt <= 8 + 0.01, 'chipmunk after ' + dt.toFixed(2));
  assert.ok(types(evs(w)).includes('chipmunk'));
  until(w, () => w.chipmunkHit());
  const mh = w.chipmunkHit();
  for (const m of w.mounds) assert.ok(Math.hypot(mh.x - m.x, mh.y - (m.y - 0.45 * w.layout.item)) >= 1.2 * w.layout.item, 'chipmunk clear of mounds');
  assert.strictEqual(w.pointerDown(mh.x, mh.y), 'chipmunk');
  assert.ok(types(evs(w)).includes('chipmunkTap')); assert.strictEqual(w.misses, 0);
  run(w, 2); assert.ok(!w.chipmunk || w.chipmunk.state === 'down');

  const w2 = roundOf(mkWorld({ age: 4, surprise: true, seed: 6 }), 'animals', 1, { surprise: 'robin' });
  until(w2, () => !!w2.robinHit());
  const ph = w2.robinHit();
  assert.ok(ph.y > w2.layout.shelf.y + w2.layout.shelf.h, 'below the shelf');
  assert.strictEqual(w2.pointerDown(ph.x, ph.y), 'robin');
  assert.ok(types(evs(w2)).includes('robinTap'));
  let minY = 1e9; const y0 = w2.robin.y;
  until(w2, () => { minY = Math.min(minY, w2.robin.y); return w2.robin.state === 'happy'; });
  assert.ok(y0 - minY > 1.8 * CFG.loopR, 'a full loop');
  // a mound under the finger wins: put the chipmunk right on a mound's hit centre
  const w3 = roundOf(mkWorld({ age: 4 }), 'animals', 1), m3 = w3.mounds[0], c3 = w3.moundTap(m3.id);
  w3.chipmunk = { x: c3.x, y: c3.y + 40, up: 1, _pup: 1, uv: 0, state: 'up', t: 0, spin: 0, q: 0, qv: 0 };
  assert.strictEqual(w3.pointerDown(c3.x, c3.y), 'press');
});

test('world: cheer → clear; shelf items bounce in a wave; they stay across rounds and slide into the satchel at the chapter end', () => {
  const w = mkWorld({ age: 4 });
  w.levels = ['animals', 'animals', 'animals', 'animals']; w.startLevel(1); evs(w);
  until(w, () => w.interactive);
  solveRound(w);
  until(w, () => w.state === 'roundDone' && w.phase === 'cheer');
  assert.ok(types(evs(w)).includes('roundDone'));
  let maxB = 0, maxRip = 0; until(w, () => { maxB = Math.max(maxB, ...w.shelfItems.map(q => q.bounce)); maxRip = Math.max(maxRip, w.aurora.ripple); return w.phase === 'clear'; });
  assert.ok(maxB > 0.9, 'bounce wave'); assert.ok(maxRip > 0.95, 'aurora ripple'); assert.strictEqual(w.aurora.ripple, 0);
  const n1 = w.shelfItems.length;
  until(w, () => w.state === 'round' && w.round === 1);
  assert.strictEqual(w.shelfItems.length, n1, 'items stay across rounds');
  for (let r = 1; r < 4; r++) { until(w, () => w.interactive); solveRound(w); until(w, () => w.state !== 'round'); if (r < 3) until(w, () => w.state === 'round'); }
  until(w, () => w.phase === 'clear');
  const e = evs(w), sle = e.find(x => x.type === 'shelfLeave'); assert.ok(sle && sle.n > 0 && sle.x === undefined, 'shelfLeave without satchel coords');
  // chapter end: every find rises leaveRise px out of the ribbon and fades (staggered), no satchel
  const start = new Map(w.shelfItems.map(q => [q, { y: q.y, x: q.x }])), rise = new Map();
  let maxLeave = 0, minA = 1;
  until(w, () => {
    for (const q of w.shelfItems) { maxLeave = Math.max(maxLeave, q.leave); minA = Math.min(minA, q.alpha); rise.set(q, Math.max(rise.get(q) || 0, start.get(q).y - q.y)); assert.ok(Math.abs(q.x - start.get(q).x) <= 10.01, 'rises straight up'); }
    return w.state === 'talk';
  });
  assert.ok(maxLeave > 0.9 && minA < 0.1, 'fades out'); assert.strictEqual(w.shelfItems.length, 0);
  for (const v of rise.values()) assert.ok(v > 0.9 * CFG.leaveRise && v <= CFG.leaveRise + 1e-6, 'rose ' + v.toFixed(1));
  assert.strictEqual(w.aurora.n, 0);
});

test('world: shelf full — the oldest slides away, everyone shifts left, never more than 12', () => {
  const w = roundOf(mkWorld({ age: 6 }), 'count', 2);
  const mk = k => ({ id: 'x' + k, thing: { kind: 'cone' }, slot: k, x: w.layout.shelf.slots[k].x, y: w.layout.shelf.slots[k].y, _px: 0, _py: 0, s: 64, sx: 1, sy: 1, q: 0, qv: 0, bounce: 0, leave: 0, leaving: false, alpha: 1, _bT: -1 });
  for (let k = 0; k < 12; k++) w.shelfItems.push(mk(k));
  digRight(w);
  until(w, () => w.flying.length === 0 && !w.mounds.some(m => m.state === 'found' && m.hasThing));
  run(w, 1);
  assert.strictEqual(w.shelfItems.length, 12);
  assert.deepStrictEqual(w.shelfItems.map(q => q.slot).sort((a, b) => a - b), Array.from({ length: 12 }, (_, i) => i));
  assert.ok(!w.shelfItems.some(q => q.id === 'x0'), 'the oldest left');
});

test('world: rotation / resize mid-dig — mounds re-placed (state kept), flights land, the dig continues', () => {
  const w = roundWhere({ age: 4, vp: VIEWPORTS[0] }, 'count', 2, r => r.steps[0].need >= 3);
  digRight(w); until(w, () => w.flying.length === 1);
  const a = w.answer(); tapMound(w, a.mound); run(w, 0.3);
  const st = w.mounds.map(m => m.state), dg = w.mounds.map(m => m.dig);
  for (const v of [VIEWPORTS[2], VIEWPORTS[7], VIEWPORTS[11], VIEWPORTS[3]]) {
    w.setViewport(v.W, v.H, v.ins);
    assert.strictEqual(w.flying.length, 0, 'flights land instantly');
    assert.deepStrictEqual(w.mounds.map(m => m.state), st);
    w.mounds.forEach((m, i) => { assert.ok(m.dig >= dg[i] - 1e-6, 'dig progress kept'); dg[i] = m.dig; });
    const L = w.layout;
    for (let i = 0; i < w.mounds.length; i++) {
      const m = w.mounds[i];
      assert.ok(m.x - m.w / 2 >= L.field.x0 - 1e-6 && m.x + m.w / 2 <= L.field.x1 + 1e-6, v.name + ' inside');
      for (let j = 0; j < i; j++) assert.ok(Math.hypot(m.x - w.mounds[j].x, m.y - w.mounds[j].y) >= 1.45 * L.item - 1e-6);
    }
    for (const it of w.shelfItems) assert.strictEqual(it.x, L.shelf.slots[it.slot].x);
    run(w, 0.05);
  }
  assert.ok(w.dig, 'the dig continues');
  until(w, () => !w.dig);
  assert.ok(types(evs(w)).includes('found'));
});

test('world: chapter time limit — Talk time after round 3 once the chapter passed 75 s; Talk re-asks, glows, answers itself', () => {
  const w = mkWorld({ age: 4 });
  w.levels = ['animals', 'animals', 'animals', 'animals']; w.startLevel(1);
  until(w, () => w.interactive);
  w.levelStartTime -= 100;   // the chapter is "long"
  for (let r = 0; r < 3; r++) { until(w, () => w.interactive); solveRound(w); until(w, () => w.state !== 'round'); if (r < 2) until(w, () => w.state === 'round'); }
  until(w, () => w.state === 'talk' || (w.state === 'round' && w.round === 3));
  assert.strictEqual(w.state, 'talk'); assert.strictEqual(w.roundsPerLevel, 3);
  evs(w);
  const asks = [];
  run(w, 50, () => { for (const e of evs(w)) if (e.type === 'talkAsk' || e.type === 'talkResult') asks.push(e); });
  assert.deepStrictEqual(asks.filter(e => e.type === 'talkAsk').map(e => e.n), [1, 2, 3]);
  assert.ok(asks.find(e => e.n === 2).glowAnswer);
  const res = asks.find(e => e.type === 'talkResult'); assert.ok(res && res.auto && !res.correct);
});

test('world: interpolation twins + fixed sub-steps ≤ 1/120 s; alpha in [0, 1)', () => {
  assert.ok(CFG.step <= 1 / 120 + 1e-12);
  const w = roundOf(mkWorld({ age: 4 }), 'colors', 1), a = w.answer();
  tapMound(w, a.mound);
  for (let i = 0; i < 200; i++) {
    w.update(1 / 47);
    assert.ok(w.alpha >= 0 && w.alpha < 1);
    for (const m of w.mounds) for (const k of ['_pdig', '_pthingX', '_pthingY', '_pwob', '_ppop', '_prise', '_pclipY', '_ptsx', '_ptsy', '_ptwob', '_ptrot', '_pjet', '_pjetY', '_poasis']) assert.ok(Number.isFinite(m[k]), k);
    for (const k of ['x', 'y', '_px', '_py', 'tilt', '_ptilt', 'bounce', '_pbounce', 'wheel', '_pwheel', 'reachX', 'reachY', '_preachX', '_preachY', 'curl', '_pcurl', 'load', '_pload', 'wheelie', '_pwheelie', 'honk', 'size']) assert.ok(Number.isFinite(w.digger[k]), 'digger.' + k);
    for (const k of ['_phop', '_pslideX', '_pjumpY']) assert.ok(Number.isFinite(w.bun[k]), k);
    for (const f of w.flying) for (const k of ['_px', '_py', '_prot']) assert.ok(Number.isFinite(f[k]));
    for (const c of w.sand) for (const k of ['_px', '_py']) assert.ok(Number.isFinite(c[k]));
  }
});

function eventLog(seed, age, frame, secs) {
  const w = new KD.World({ seed, age }); w.setViewport(1280, 720, null);
  const b = new KD.Bot(w, { skill: 0.7, seed: seed + 1 });
  w.newSession();
  const log = []; let t = 0, stepT = 0;
  // the bot acts on a 1/60 s clock whatever the render frame (like main.js at speed 1 with a fixed input step)
  while (t < secs && w.state !== 'sessionDone') {
    w.update(frame); t += frame; stepT += frame;
    while (stepT >= 1 / 60 - 1e-9) { stepT -= 1 / 60; b.step(1 / 60); }
    for (const e of w.drainEvents()) log.push(e.type + ':' + (e.id || '') + ':' + Math.round(w.time * 120));
  }
  return log;
}
test('world: deterministic — same seed + same inputs → the same events at any frame size', () => {
  for (const age of [3, 5, 7]) {
    const a = eventLog(10 + age, age, 1 / 60, 120), b = eventLog(10 + age, age, 1 / 60, 120);
    assert.deepStrictEqual(a, b);
    assert.ok(a.length > 100);
  }
  const w1 = new KD.World({ seed: 5, age: 4 }), w2 = new KD.World({ seed: 5, age: 4 });
  w1.setViewport(960, 720); w2.setViewport(960, 720); w1.newSession(); w2.newSession();
  for (let i = 0; i < 600; i++) w1.update(1 / 30);
  for (let i = 0; i < 2400; i++) w2.update(1 / 120);
  assert.deepStrictEqual(types(w1.drainEvents()), types(w2.drainEvents()));
  assert.strictEqual(w1.cur.key, w2.cur.key);
});

test('layout: the measured HUD pushes the portrait bubble; the shelf stays clear of a 150 px VI bubble + tail; capacity ≥ 8 (iPhone 15, SE)', () => {
  // QA visual P1-1: logical viewports + the HUD keep box main.js measures (HUD bottom + 8 = 222 on iPhone 15, 181 on SE)
  for (const c of [{ W: 720, H: 1561, ins: { top: 86, right: 0, bottom: 62, left: 0 }, hud: 214, name: 'iPhone 15' },
    { W: 720, H: 1280, ins: { top: 37, right: 0, bottom: 0, left: 0 }, hud: 173, name: 'iPhone SE' },
    { W: 720, H: 960, ins: { top: 32, right: 0, bottom: 27, left: 0 }, hud: 110, name: 'iPad portrait' }]) for (const age of AGES) {
    const hk = [{ x: c.W - 330, y: 0, w: 330, h: c.hud }, { x: 18, y: 0, w: 684, h: c.ins.top + 110 + 124 + 6 }];
    const L = KD.World.computeLayout(c.W, c.H, c.ins, null, age, hk);
    assert.strictEqual(L.bubble.y, Math.max(c.ins.top + 110, c.hud + 8), c.name + ' bubble y');
    const itemTop = L.shelf.slots[0].y - L.shelf.size;
    if (c.H / c.W > 1.6) assert.ok(itemTop >= L.bubble.y + 150 + 21, `${c.name}: shelf items (${itemTop}) under a 150 px bubble + tail (${L.bubble.y + 171})`);
    else assert.ok(itemTop >= L.bubble.y + L.bubble.h + 21, c.name + ': items below the bubble tail');
    assert.ok(L.capacity >= 8, `${c.name} age ${age}: capacity ${L.capacity}`);
    for (let n = 2; n <= 8; n++) checkPlacement(L, n, n * 7 + age, `${c.name} age ${age} n ${n}`);
  }
  // landscape: a measured HUD wider than the logical one makes the bubble narrower (≥ 220) instead of covering the HUD
  const L2 = KD.World.computeLayout(960, 720, null, null, 4, [{ x: 960 - 420, y: 0, w: 420, h: 100 }]);
  assert.ok(L2.bubble.x + L2.bubble.w <= 960 - 420 - 12 + 1e-9 && L2.bubble.w >= 220);
});

test('layout: rows spread over the free height (front row stays on the ground, only upward, ≤ 1.7 row gaps)', () => {
  const L = KD.World.computeLayout(720, 1561, { top: 86, right: 0, bottom: 62, left: 0 }, null, 4);
  const pos = KD.World.placeMounds(L, 4, null, 3), ys = [...new Set(pos.map(p => p.row))].map(r => Math.max(...pos.filter(p => p.row === r).map(p => p.y)));
  assert.ok(ys.length >= 2);
  const g = (Math.max(...pos.map(p => p.y)) - Math.min(...pos.map(p => p.y)));
  assert.ok(g > L.rowGap * 1.2 && g <= 1.7 * L.rowGap * (ys.length - 1) + 20, 'spread ' + g.toFixed(0));
  assert.ok(Math.min(...pos.map(p => p.y)) >= L.limit - 8);
  assert.ok(Math.max(...pos.map(p => p.y)) >= L.rows[0].y - 8, 'front row on the ground');
});

test('world: a hop never goes above ins.top + 10 (iPhone landscape); landscape finds land from the right end', () => {
  const v = { W: 1561, H: 720, ins: { top: 0, right: 108, bottom: 38, left: 108 } };
  const w = roundOf(mkWorld({ age: 4, vp: v }), 'count', 2);
  let minTop = 1e9;
  for (let k = 0; k < 2; k++) {
    until(w, () => w.interactive);
    const a = w.answer(); tapMound(w, a.mound);
    until(w, () => { for (const f of w.flying) minTop = Math.min(minTop, f.y - f.s); return w.shelfItems.length === k + 1; });
  }
  assert.ok(minTop >= v.ins.top + 10 - 1, 'top of the hopping thing ' + minTop.toFixed(1));
  const sl = w.layout.shelf.slots;
  assert.strictEqual(w.shelfItems[0].x, sl[0].x); assert.ok(sl[0].x > w.layout.W / 2 && sl[1].x < sl[0].x);
  assert.ok(KD.World.hopPath(0, 600, 100, 200, 140, 3000, 120).yA >= 120 - 1e-9);
});

test('world: a tap while the mounds pop up (enter) is kept and digs when the dig phase opens; elsewhere soft {kind:"early"}', () => {
  const w = mkWorld({ age: 4 });
  w.levels = ['animals', 'animals', 'animals', 'animals']; w.startLevel(1); w.round = 1; w._beginRound(); evs(w);
  run(w, 0.6);
  assert.strictEqual(w.phase, 'enter');
  const m = w.mounds[1], p = w.moundTap(m.id);
  assert.strictEqual(tapAt(w, p.x, p.y), null);
  let e = evs(w).find(x => x.type === 'soft'); assert.ok(e && e.kind === 'early' && e.held && e.id === m.id);
  const L = w.layout; assert.strictEqual(tapAt(w, L.field.x0 + 10, L.groundY - 4), null);
  e = evs(w).find(x => x.type === 'soft'); assert.ok(e && e.kind === 'early' && !e.held);
  until(w, () => w.phase === 'dig');
  assert.ok(w.dig && w.dig.id === m.id, 'the early tap digs');
  e = evs(w); assert.ok(types(e).indexOf('ask') < types(e).indexOf('dig'), 'after the ask');
});

test('world: thingTopPad — a tap 70 px above the tip of a peeking thing digs it', () => {
  const w = roundOf(mkWorld({ age: 4 }), 'letters', 1);
  for (const m of w.mounds) { const tipY = m.thingY - m.size; assert.strictEqual(w._moundAt(m.x, tipY - Math.min(70, tipY - (w.layout.shelf.y + w.layout.shelf.h + 6))), m, 'above the tip of ' + m.id); }
  assert.strictEqual(CFG.thingTopPad, 80);
});

test('world: the next round does not open with the answer asked last (prevAns)', () => {
  for (const [topic, age] of [['colors', 3], ['animals', 4], ['shapes', 4], ['letters', 5], ['initial', 6]]) {
    const w = mkWorld({ age, seed: 9 });
    w.levels = [topic, topic, topic, topic]; w.startLevel(1);
    let last = null, rep = 0;
    for (let r = 0; r < 12; r++) {
      until(w, () => w.interactive || w.state === 'talk');
      if (w.state === 'talk') { w.skipTalk(); until(w, () => w.state === 'intro'); w.levels = [topic, topic, topic, topic]; continue; }
      if (last !== null && String(w.stepInfo.nameValue) === String(last)) rep++;
      solveRound(w); last = w._prevAns;
      until(w, () => w.state !== 'round');
    }
    assert.strictEqual(rep, 0, topic + ' repeated its answer');
  }
});

// ---------------------------------------------------------------- rub gesture (DESIGN §5.2)
/** Rubs along `pts` (logical px), one pointerMove per point and `dt` s of world time between points. → { up, events } */
function rubAlong(w, pts, dt) {
  const out = [];
  assert.strictEqual(w.pointerDown(pts[0].x, pts[0].y), 'press');
  for (const p of pts.slice(1)) { w.pointerMove(p.x, p.y); run(w, dt || 1 / 60); out.push(...evs(w)); }
  const last = pts[pts.length - 1], up = w.pointerUp(last.x, last.y);
  out.push(...evs(w));
  return { up, events: out };
}
function zigzag(c, amp, swings, step) {   // from c: swings × ±amp in x, a point every `step` px
  const pts = [{ x: c.x, y: c.y }]; let x = c.x, side = 1;
  for (let k = 0; k < swings; k++) { const to = c.x + side * amp; while (Math.abs(to - x) > step) { x += Math.sign(to - x) * step; pts.push({ x, y: c.y }); } x = to; pts.push({ x, y: c.y }); side = -side; }
  return pts;
}

test('world: RUB — strokes over the drift dig it (dig + queued scoops, rub events with dir), faster than a tap; the release is "rub": never a tap, a soft or a miss', () => {
  for (const age of [3, 4, 6]) {
    const w = roundOf(mkWorld({ age }), 'animals', 1), a = w.answer(), m = w.moundById(a.mound), t0 = w.time;
    const path = w.rubPath(a.mound), hit = w.moundHit(a.mound);
    assert.ok(path.length > 20);
    for (const q of path) assert.ok(Math.hypot(q.x - hit.x, q.y - hit.y) <= hit.r + CFG.rubPad, 'rubPath stays over the drift');
    const tapT = digTime(w, m, w.cur.scoops) + CFG.riseTime;
    const { up, events } = rubAlong(w, path, 1 / 60);
    assert.strictEqual(up, 'rub');
    const ty = types(events);
    const rubs = events.filter(e => e.type === 'rub');
    assert.ok(rubs.length >= 3, rubs.length + ' rub strokes');
    for (const e of rubs) { assert.strictEqual(e.id, m.id); assert.ok(e.dir === 1 || e.dir === -1); assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y)); }
    assert.ok(rubs.some(e => e.dir === 1) && rubs.some(e => e.dir === -1), 'both directions');
    const digs = events.filter(e => e.type === 'dig');
    assert.ok(!digs[0].again && digs[0].rub, 'the first stroke starts the dig');
    assert.ok(digs.slice(1).every(e => e.again && e.rub), 'later strokes queue scoops');
    assert.ok(!ty.includes('soft') && !ty.includes('sandTap') && !ty.includes('busy'), 'never soft / sand / busy: ' + [...new Set(ty)].join(','));
    until(w, () => m.state === 'found' || m.state === 'empty');
    assert.strictEqual(w.misses, 0); assert.strictEqual(w._noProg, 0);
    const T = w.time - t0;
    assert.ok(T < tapT - (w.cur.scoops >= 3 ? 0.1 : 0.02), `rubbing ${T.toFixed(2)} s vs tap ${tapT.toFixed(2)} s`);
  }
});

test('world: rub stroke rules — a stroke per 70 px of path or per x reversal after ≥ 26 px; queue ≤ 3; nothing off the drift; the first stroke on a buried drift = a tap', () => {
  const w = roundOf(mkWorld({ age: 4 }), 'animals', 1), a = w.answer(), c = w.moundTap(a.mound);
  // tiny wiggles (< rubMinSeg per swing, < rubStroke path) are not strokes; the release is then a TAP (moved < 64 px)
  w.pointerDown(c.x, c.y);
  w.pointerMove(c.x + 8, c.y); w.pointerMove(c.x - 8, c.y); w.pointerMove(c.x + 8, c.y);   // 40 px of path, 16 px swings
  assert.ok(!types(evs(w)).includes('rub'), 'tiny wiggles are no strokes');
  assert.strictEqual(w.pointerUp(c.x, c.y), 'dig', 'then the release is a tap');
  until(w, () => !w.dig); until(w, () => w.state !== 'round' || w.interactive);
  // a straight swipe of 3 × 70 px over the drift: one stroke per 70 px (no reversal)
  const w2 = roundOf(mkWorld({ age: 4 }), 'animals', 1), a2 = w2.answer(), h2 = w2.moundHit(a2.mound);
  const line = []; for (let x = h2.x - 60; x <= h2.x + 100 + 1e-9; x += 5) line.push({ x, y: h2.y });
  const r2 = rubAlong(w2, line, 0.02);
  assert.strictEqual(r2.events.filter(e => e.type === 'rub').length, 2, '160 px → 2 strokes (at 70 and 140 px)');
  assert.ok(r2.events.filter(e => e.type === 'rub').every(e => e.dir === 1));
  // reversals after ≥ 26 px: 6 swings of ±30 px (60 px segments) → a stroke per reversal
  const w3 = roundOf(mkWorld({ age: 6 }), 'animals', 1), a3 = w3.answer(), h3 = w3.moundHit(a3.mound);
  const r3 = rubAlong(w3, zigzag(h3, 30, 7, 6), 0.02);
  assert.ok(r3.events.filter(e => e.type === 'rub').length >= 5, 'reversals count');
  assert.ok(w3.dig === null || w3.dig.queued <= CFG.rubMaxQueued);
  // fast rubbing: the queue fills to rubMaxQueued (3) but never above the scoops still needed
  const w4 = roundOf(mkWorld({ age: 6 }), 'animals', 1), a4 = w4.answer(), h4 = w4.moundHit(a4.mound);
  w4.pointerDown(h4.x, h4.y); let maxQ = 0;
  for (const p of zigzag(h4, 45, 12, 15)) { w4.pointerMove(p.x, p.y); w4.update(H); if (w4.dig) maxQ = Math.max(maxQ, w4.dig.queued); }
  w4.pointerUp(h4.x, h4.y);
  assert.ok(maxQ >= 2 && maxQ <= CFG.rubMaxQueued, 'queue ' + maxQ);
  // the finger off the drift: nothing accumulates (moves 300 px above it)
  const w5 = roundOf(mkWorld({ age: 4 }), 'animals', 1), a5 = w5.answer(), h5 = w5.moundHit(a5.mound), m5 = w5.moundById(a5.mound);
  w5.pointerDown(h5.x, h5.y);
  for (const p of zigzag({ x: h5.x, y: h5.y - 300 }, 60, 6, 10)) w5.pointerMove(p.x, p.y);
  assert.ok(!types(evs(w5)).includes('rub') && m5.state === 'buried', 'no strokes off the drift');
  assert.strictEqual(w5.pointerUp(h5.x, h5.y - 300), null); assert.strictEqual(evs(w5).find(e => e.type === 'soft').kind, 'drag');
});

test('world: rubbing empty snow → sandTap puffs at most every 0.25 s, never a mistake / hint; rubbing an open hole → one "already"; a rub on another drift while digging → busy (throttled)', () => {
  const w = roundOf(mkWorld({ age: 4, vp: VIEWPORTS[0] }), 'animals', 0), L = w.layout;
  // a free snow spot in the field, ≥ 45 px (the swing) clear of every hit circle
  let spot = null;
  for (let x = L.field.x0 + 40; x < L.field.x1 && !spot; x += 10) { const y = L.groundY - 6; if (w._inField(x, y) && w.mounds.every(m => Math.hypot(w.moundHit(m.id).x - x, w.moundHit(m.id).y - y) > w.moundHit(m.id).r + 45 + 60)) spot = { x, y }; }
  assert.ok(spot, 'a free spot');
  const pts = zigzag(spot, 40, 20, 8);   // ≈ 1.6 s of rubbing at 1/60 s per point
  const { up, events } = rubAlong(w, pts, 1 / 60);
  assert.strictEqual(up, 'rub');
  const st = events.filter(e => e.type === 'sandTap');
  assert.ok(st.length >= 3, st.length + ' puffs');
  const span = (pts.length - 1) / 60; assert.ok(st.length <= Math.floor(span / CFG.rubSandGap) + 1, 'throttled to 0.25 s');
  assert.ok(st.every(e => e.rub));
  assert.strictEqual(w._noProg, 0, 'no no-progress taps'); assert.strictEqual(w.misses, 0); assert.ok(!types(events).includes('hint') && !types(events).includes('soft'));
  // an open hole: one 'already' for the whole rub
  const w2 = roundOf(mkWorld({ age: 4 }), 'animals', 1); digRight(w2); until(w2, () => w2.state !== 'round' || w2.interactive);
  if (w2.state === 'round') {
    const open = w2.mounds.find(m => m.state === 'found');
    const r2 = rubAlong(w2, w2.rubPath(open.id), 1 / 60);
    assert.strictEqual(r2.events.filter(e => e.type === 'already').length, 1); assert.ok(!types(r2.events).includes('rub'));
  }
  // while one drift is digging, rubbing another → busy, at most every 0.25 s; no miss
  const w3 = roundOf(mkWorld({ age: 4 }), 'animals', 1), a3 = w3.answer(); tapMound(w3, a3.mound);
  const other = w3.mounds.find(m => m.id !== a3.mound && m.state === 'buried');
  w3.pointerDown(w3.moundTap(other.id).x, w3.moundTap(other.id).y);
  const p3 = zigzag(w3.moundHit(other.id), 40, 8, 8); let bs = 0;
  for (const q of p3) { w3.pointerMove(q.x, q.y); w3.update(1 / 120); bs += evs(w3).filter(e => e.type === 'busy').length; if (!w3.dig) break; }
  w3.cancelDrag();
  assert.ok(bs >= 1 && bs <= 2 + (p3.length / 120) / CFG.rubSandGap, 'busy throttled: ' + bs);
  assert.strictEqual(other.state, 'buried'); assert.strictEqual(w3.misses, 0);
});

test('world: rubbing the WRONG drift digs it like a tap (a wrong dig, judged) — the gesture itself is never the mistake', () => {
  const w = roundOf(mkWorld({ age: 4 }), 'animals', 1), wr = wrongMound(w);
  const { up } = rubAlong(w, w.rubPath(wr.id), 1 / 60);
  assert.strictEqual(up, 'rub');
  const out = []; until(w, () => { out.push(...evs(w)); return !w.dig; });
  assert.strictEqual(out.filter(e => e.type === 'wrong').length, 1); assert.strictEqual(w.misses, 1);
});

test('world: one tap is enough — after the drive the digger scoops every autoScoop (0.42 s; the first one firstScoop 0.45 s) by itself until the mound is open', () => {
  assert.strictEqual(CFG.autoScoop, 0.42); assert.strictEqual(CFG.firstScoop, 0.45);
  for (const age of [3, 4, 6]) {
    const w = roundOf(mkWorld({ age }), 'animals', 1), a = w.answer(), t0 = w.time, dT = driveT(w, w.moundById(a.mound));
    assert.strictEqual(tapMound(w, a.mound), 'dig');
    const sc = [], du = []; until(w, () => { for (const e of evs(w)) { if (e.type === 'scoop') sc.push(w.time - t0); if (e.type === 'dump') du.push(w.time - t0); } return w.dig && w.dig.phase === 'rise'; });
    assert.strictEqual(sc.length, w.cur.scoops); assert.strictEqual(du.length, w.cur.scoops);
    assert.ok(Math.abs(sc[0] - dT - CFG.biteAt * CFG.firstScoop) < 0.02, 'first bite ' + sc[0].toFixed(3));
    assert.ok(Math.abs(du[0] - dT - CFG.dumpAt * CFG.firstScoop) < 0.02, 'first dump ' + du[0].toFixed(3));
    if (sc.length > 1) assert.ok(Math.abs(sc[1] - sc[0] - ((1 - CFG.biteAt) * CFG.firstScoop + CFG.biteAt * CFG.autoScoop)) < 0.02);
    for (let i = 2; i < sc.length; i++) assert.ok(Math.abs(sc[i] - sc[i - 1] - CFG.autoScoop) < 0.02, 'auto scoop gap ' + (sc[i] - sc[i - 1]).toFixed(3));
  }
});

test('world: tap demo — the first ask of the session (chapter 1, round 1) shows the ghost hand TAPPING the right dune once (tapDemo, no rubDemo, hintHand.rub false, no glow); never again that session', () => {
  const w = mkWorld({ age: 4, seed: 5 });
  const out = []; until(w, () => { out.push(...evs(w)); return !!w.hintHand; });
  assert.ok(!types(out).includes('rubDemo'), 'no rubDemo');
  const td = out.find(e => e.type === 'tapDemo');
  assert.ok(td && td.id === w.answer().mound && Number.isFinite(td.x), 'tapDemo on the right dune');
  const ask = out.find(e => e.type === 'ask'); assert.ok(ask.first && w.level === 0 && w.round === 0);
  assert.ok(w.hintHand.demo && w.hintHand.rub === false && w.hintHand.id === td.id);
  assert.strictEqual(w.moundById(td.id).glow, 0, 'no glow: it shows the gesture');
  const H0 = w.hintHand; let maxPress = 0, maxDx = 0;
  run(w, 2.4, () => { if (w.hintHand) { maxPress = Math.max(maxPress, w.hintHand.press); maxDx = Math.max(maxDx, Math.abs(w.hintHand.x - H0.x0)); } });
  assert.ok(maxPress > 0.9, 'taps (press)'); assert.ok(maxDx <= 26 + 1e-6, 'no swish: a tap');
  until(w, () => !w.hintHand);
  let again = 0;
  for (let k = 0; k < 6 && w.state !== 'sessionDone'; k++) { solveRound(w); until(w, () => w.interactive || w.state === 'talk' || w.state === 'sessionDone', 40000); again += evs(w).filter(e => e.type === 'tapDemo' || e.type === 'rubDemo').length; }
  assert.strictEqual(again, 0);
  // a new session shows it again; a dig that starts first cancels it; config tapDemo: false turns it off
  w.newSession(); evs(w);
  until(w, () => w.interactive); tapMound(w, w.answer().mound);
  run(w, 2.5); assert.ok(!evs(w).some(e => e.type === 'tapDemo') || !w.hintHand, 'no demo over a running dig');
  const w2 = mkWorld({ age: 4, seed: 5, config: { tapDemo: false } }); const o2 = []; run(w2, 8, () => o2.push(...evs(w2)));
  assert.ok(!types(o2).includes('tapDemo'));
});

test('world: PARTY in the cheer — the digger drives home beside Lala, she hops onto its roof (slide), sits (pounce; mood dive, feet on the seat), wheelie + 2 honks, hops back (popOut) → happy; Lala and the digger on screen and clear of the bubble on iPhone / iPad portrait + landscape', () => {
  assert.strictEqual(CFG.cheerTime, 2.3);
  const vps = VIEWPORTS.filter(v => /iPhone|iPad/.test(v.name));
  for (const v of vps) for (const age of [3, 7]) {
    const w = roundOf(mkWorld({ age, vp: v }), 'animals', 0), L = w.layout, d = w.digger;
    solveRound(w);
    until(w, () => w.state === 'roundDone');
    const t0 = w.time, out = [], moods = [];
    let rideT = 0, backSeen = false, maxW = 0, hopTop = 0, seatH = 0;
    { const sb = w.slideBox(); assert.ok(sb.x >= L.ins.left - 1e-6 && sb.x + sb.w <= L.W - L.ins.right + 1e-6 && sb.y >= L.ins.top - 1e-6 && sb.y + sb.h <= L.H - L.ins.bottom + 1e-6, v.name + ': the whole party move on screen'); }
    until(w, () => {
      const e = evs(w); out.push(...e);
      const b = w.bun;
      for (const x of e) {
        if (x.type === 'slide') {
          assert.ok(!d._drive, 'she hops only once the digger is parked'); assert.ok(Math.abs(d.x - w._partyAt.x) < 1e-6 && Math.abs(d.y - w._partyAt.y) < 1e-6, 'at the party spot');
          const bb = w._diggerBodyBox();
          for (const m of w.mounds.filter(q => q._esT < 0)) { const mb = w._moundBox(m); assert.ok(!overlap(bb, mb) || (Math.min(bb.x + bb.w, mb.x + mb.w) - Math.max(bb.x, mb.x)) * (Math.min(bb.y + bb.h, mb.y + mb.h) - Math.max(bb.y, mb.y)) < 0.12 * mb.w * mb.h, v.name + ': the party digger sits on ' + m.id + ' (' + ((Math.min(bb.x + bb.w, mb.x + mb.w) - Math.max(bb.x, mb.x)) * (Math.min(bb.y + bb.h, mb.y + mb.h) - Math.max(bb.y, mb.y)) / (mb.w * mb.h) * 100).toFixed(0) + ' %)'); }
        }
        if (x.type === 'pounce') assert.strictEqual(d.state, 'party');
      }
      if (moods[moods.length - 1] !== b.mood) moods.push(b.mood);
      if (b.mood === 'dive') {
        rideT += H; const S = w._seatAbs();
        assert.ok(Math.abs(L.bun.x + b.slideX - S.x) < 1e-6 && Math.abs(L.bun.y - b.jumpY - S.y) < 1e-6, 'sits on the seat');
        seatH = Math.max(seatH, b.jumpY);
      }
      if (b.mood === 'jump' && b.slideDir > 0) hopTop = Math.max(hopTop, b.jumpY);
      maxW = Math.max(maxW, d.wheelie);
      if (w._party && w._party.ph === 'ride') for (const m of w.mounds) if (m._esT >= 0) assert.ok(m.pop < 0.05, 'a mound under the party spot has sunk');
      if (b.slideDir < 0) backSeen = true;
      assert.ok(Number.isFinite(b._pslideX) && Number.isFinite(b._pjumpY) && b.jumpY >= -1e-9);
      insideSafe(L, w.pounceBox(), v.name + ': Lala');
      insideSafe(L, w.diggerBox(), v.name + ': the digger');
      return w.phase === 'clear';
    });
    assert.ok(moods.join('>').includes('cheer>jump>dive>jump>happy'), 'cheer → jump → dive → jump → happy: ' + moods.join('>'));
    assert.ok(Math.abs(rideT - CFG.rideTime) < 0.03, 'ride ' + rideT.toFixed(2)); assert.ok(backSeen, 'hops back');
    assert.ok(maxW > 0.99, 'a full wheelie'); assert.strictEqual(d.wheelie, 0);
    assert.ok(hopTop > 0.9 * Math.min(seatH, (L.bun.y - w._seatAt(w._partyAt, 0).y)) && hopTop > 0.5 * L.bun.h * CFG.hopApex, 'a ballistic hop up onto the roof (' + hopTop.toFixed(0) + ')');
    assert.strictEqual(w.bun.slideX, 0); assert.strictEqual(w.bun.jumpY, 0); assert.strictEqual(w.bun.slide, 0);
    const ty = types(out).filter(t => ['slide', 'pounce', 'honk', 'popOut'].includes(t));
    assert.deepStrictEqual(ty, ['slide', 'pounce', 'honk', 'honk', 'popOut']);
    for (const e of out.filter(x => ['slide', 'pounce', 'honk', 'popOut'].includes(x.type))) assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y), e.type);
    assert.deepStrictEqual(out.filter(e => e.type === 'honk').map(e => e.i), [1, 2]);
    assert.ok(w.time - t0 >= CFG.cheerTime - 0.02 && w.time - t0 <= CFG.cheerMax + 0.02);
    assert.strictEqual(d.state, 'home');
  }
});

test('content: ages 3–7 — every age gets its topics, things of the new kinds only, every round completable by digging the targets', () => {
  for (const age of AGES) {
    const w = mkWorld({ age, seed: 40 + age });
    const kinds = new Set();
    for (const topic of KD.AGE_POOLS[age]) for (let ri = 0; ri < 4; ri++) {
      roundOf(w, topic, ri, { level: ri % 4 });
      for (const m of w.mounds) kinds.add(m.thing.kind);
      solveRound(w);
      assert.strictEqual(w.state, 'roundDone', `${topic} age ${age} r${ri} completes`);
      assert.strictEqual(w.misses, 0);
    }
    for (const k of kinds) assert.ok(KD.THING_KINDS.includes(k), 'kind ' + k);
  }
});

test('world: real sessions (ages 3–7 × EN / VI) — every round is completable by digging its targets and no two consecutive rounds are identical', () => {
  for (const age of AGES) for (const lang of LANGS) for (const seed of [1, 2]) {
    const w = mkWorld({ age, lang, seed: 70 + seed * 11 + age });
    let prev = null, rounds = 0;
    while (w.state !== 'sessionDone' && rounds < 20) {
      until(w, () => w.interactive || w.state === 'talk' || w.state === 'sessionDone', 60000);
      if (w.state === 'talk') { w.skipTalk(); until(w, () => w.state !== 'levelDone' || w.state === 'sessionDone'); continue; }
      if (w.state === 'sessionDone') break;
      const key = w.level + '|' + w.cur.key;
      if (prev) assert.notStrictEqual(key, prev, `age ${age} ${lang}: the same round twice in a row (${key})`);
      assert.strictEqual(C.validate(w.cur), null);
      prev = key; rounds++;
      solveRound(w);
      assert.strictEqual(w.state, 'roundDone', `age ${age} ${lang} ${w.topic} r${w.round} completes`);
      assert.strictEqual(w.misses, 0);
      until(w, () => w.state !== 'roundDone');
    }
    assert.ok(rounds >= 12, `age ${age} ${lang}: ${rounds} rounds`);
  }
});

test('world: rotation mid-lift and mid-party — lift / sapling / party stay finite, Lala and the digger stay on the new screen', () => {
  const w = roundOf(mkWorld({ age: 4, vp: VIEWPORTS[0] }), 'animals', 0), a = w.answer(), m = w.moundById(a.mound);
  tapMound(w, a.mound); until(w, () => m.state === 'found'); run(w, CFG.liftUnder + 0.15);
  assert.ok(m.jet > 0.3);
  for (const v of [VIEWPORTS[2], VIEWPORTS[6], VIEWPORTS[4]]) {
    w.setViewport(v.W, v.H, v.ins); run(w, 0.05);
    for (const k of ['jet', 'jetY', 'oasis', 'thingX', 'thingY']) assert.ok(Number.isFinite(m[k]), k);
    if (m.hasThing) { const S = w.layout.shelf; assert.ok(m.thingY - m.size >= S.y + S.h + CFG.liftPad - CFG.liftBob - 1e-6, v.name + ' under the bunting'); }
    insideSafe(w.layout, w.diggerBox(), v.name + ' digger');
  }
  until(w, () => w.state === 'roundDone'); until(w, () => w.bun.mood === 'jump');
  for (const v of [VIEWPORTS[0], VIEWPORTS[3], VIEWPORTS[7]]) {
    w.setViewport(v.W, v.H, v.ins);
    for (let i = 0; i < 12; i++) {
      w.update(H * 3); const b = w.pounceBox(), L = w.layout;
      assert.ok(b.x >= L.ins.left - 1e-6 && b.x + b.w <= L.W - L.ins.right + 1e-6 && b.y >= L.ins.top - 1e-6, v.name + ' pose on screen');
      insideSafe(L, w.diggerBox(), v.name + ' digger');
    }
  }
  until(w, () => w.phase === 'clear');
  assert.strictEqual(w.bun.slideX, 0); assert.strictEqual(w.bun.jumpY, 0);
});

test('world: the digger stays inside the safe screen and clear of the bubble / HUD through whole sessions on iPhone / iPad portrait + landscape (with and without insets) at ages 3, 4, 7; it rests on a free spot (≤ 5 % of resting frames hide a buried clue) and never over Lala', () => {
  for (const v of VIEWPORTS.filter(q => /iPhone|iPad/.test(q.name))) for (const age of [3, 4, 7]) {
    const w = new KD.World({ seed: age * 7 + v.W, age, lang: 'en' });
    w.setViewport(v.W, v.H, v.ins);
    const b = new KD.Bot(w, { skill: 0.7, seed: age + 3 });
    w.newSession();
    let t = 0, frames = 0, worst = 0, rested = 0, covered = 0;
    while (w.state !== 'sessionDone' && t < 420 && w.level < 2) {
      b.step(1 / 30); w.update(1 / 30); t += 1 / 30; w.drainEvents();
      const L = w.layout, box = w.diggerBox();
      insideSafe(L, box, `${v.name} age ${age} t ${t.toFixed(1)} ${w.digger.state}`);
      if (w.digger.state !== 'party' && w.digger.state !== 'drive' && !w._party) {   // parked (driving past her is fine)
        const ob = overlap(w._diggerBodyBox(), w._bunBox()) ? 1 : 0;
        assert.ok(!ob, `${v.name}: the digger (${w.digger.state}) sits on Lala`);
      }
      if ((w.digger.state === 'home' || w.digger.state === 'wait') && w.state === 'round' && w.phase === 'dig' && !w.mounds.some(m => m.after === 'down')) {   // (it waits while a find floats off: QA P3)
        rested++; const bb = w._diggerBodyBox();
        if (w.mounds.some(m => { if (m.state !== 'buried') return false; const c = w._clueBox(m), ow = Math.min(bb.x + bb.w, c.x + c.w) - Math.max(bb.x, c.x), oh = Math.min(bb.y + bb.h, c.y + c.h) - Math.max(bb.y, c.y); return ow > 0 && oh > 0 && ow * oh > 0.25 * c.w * c.h; })) covered++;
      }
      for (const m of w.mounds) if (m.state === 'found' && m.hasThing) { const S = L.shelf; worst = Math.max(worst, S.y + S.h + CFG.liftPad - (m.thingY - m.size)); }
      frames++;
    }
    assert.ok(frames > 1000 && worst <= CFG.liftBob + 1e-6, v.name + ' riding finds under the bunting (' + worst.toFixed(1) + ')');
    assert.ok(covered <= 0.05 * Math.max(1, rested), `${v.name} age ${age}: the resting digger hides a buried clue in ${covered} of ${rested} frames`);
  }
});

test('world: rotation iPhone landscape (12 bunting slots) → portrait (8) while find #11 floats — no crash, the bunting trims to 8, every item on a slot (QA P1)', () => {
  const vL = { W: 1556, H: 720, ins: { top: 0, right: 108, bottom: 38, left: 108 } }, vP = { W: 720, H: 1556, ins: { top: 108, right: 0, bottom: 62, left: 0 } };
  for (const nPre of [8, 10, 11]) {
    const w = roundOf(mkWorld({ age: 4, vp: vL }), 'animals', 1);
    assert.strictEqual(w.layout.shelf.slots.length, 12);
    const mk = k => ({ id: 'x' + k, thing: { kind: 'cone' }, slot: k, x: w.layout.shelf.slots[k].x, y: w.layout.shelf.slots[k].y, _px: 0, _py: 0, s: 84, sx: 1, sy: 1, q: 0, qv: 0, dy: 0, dyv: 0, bounce: 0, leave: 0, leaving: false, alpha: 1, _bT: -1 });
    for (let k = 0; k < nPre; k++) w.shelfItems.push(mk(k));
    tapMound(w, w.answer().mound);
    until(w, () => w.flying.length === 1); run(w, 0.2);
    assert.ok(w.flying[0].slot >= 8, 'it floats to slot ' + w.flying[0].slot);
    w.setViewport(vP.W, vP.H, vP.ins);
    assert.strictEqual(w.layout.shelf.slots.length, 8);
    run(w, 1.5);
    const on = w.shelfItems.filter(q => !q.leaving);
    assert.ok(on.length <= 8, on.length + ' on the bunting');
    for (const q of on) assert.ok(w.layout.shelf.slots[q.slot], 'slot ' + q.slot + ' exists');
    for (const q of w.shelfItems) assert.ok(Number.isFinite(q.x) && Number.isFinite(q.y));
    until(w, () => w.state !== 'round' || w.interactive);
    w.setViewport(vL.W, vL.H, vL.ins); run(w, 0.5); w.setViewport(vP.W, vP.H, vP.ins); run(w, 0.5);
  }
});

test('world: tapping the toy digger honks (event honk {tap: true}, a bounce) — never a mistake, no hint progress; mounds under the finger still win', () => {
  const w = roundOf(mkWorld({ age: 4, vp: VIEWPORTS[0] }), 'colors', 2), d = w.digger;
  evs(w);
  const b = w._diggerBodyBox(), x = b.x + b.w / 2, y = b.y + 0.6 * b.h;
  if (!w._moundAt(x, y)) {
    const np = w._noProg;
    assert.strictEqual(tapAt(w, x, y), 'digger');
    const e = evs(w).find(q => q.type === 'honk'); assert.ok(e && e.tap && Number.isFinite(e.x) && Number.isFinite(e.y));
    assert.ok(d.honk > 0.9); assert.strictEqual(w._noProg, np); assert.strictEqual(w.misses, 0);
    assert.strictEqual(tapAt(w, x, y), 'digger'); assert.ok(!evs(w).some(q => q.type === 'honk'), 'rate-limited');
  }
  const m = w.mounds[0], p = w.moundTap(m.id); assert.notStrictEqual(tapAt(w, p.x, p.y), 'digger');
});

// ---------------------------------------------------------------- bot
test('bot: full sessions per age × viewport finish with zero stuck rounds; bot-only through the input API (taps, ≈ 10 % rubs)', () => {
  let rubs = 0, taps = 0;
  for (const age of AGES) for (const v of [VIEWPORTS[0], VIEWPORTS[3], VIEWPORTS[4], VIEWPORTS[7]]) for (const skill of [0.5, 0.9]) {
    const w = new KD.World({ seed: age * 13 + skill * 10, age, lang: age % 2 ? 'vi' : 'en' });
    w.setViewport(v.W, v.H, v.ins);
    const b = new KD.Bot(w, { skill, seed: age });
    w.newSession();
    let t = 0, rT = 0, maxR = 0, rounds = 0, nan = false;
    while (w.state !== 'sessionDone' && t < 1200) {
      b.step(1 / 30); w.update(1 / 30); t += 1 / 30;
      for (const e of w.drainEvents()) { b.onEvent(e); if (e.type === 'round') rT = w.time; if (e.type === 'roundDone') { rounds++; maxR = Math.max(maxR, w.time - rT); } }
      if (!w.mounds.every(m => Number.isFinite(m.thingY) && Number.isFinite(m.thingX) && Number.isFinite(m.dig)) || !['x', 'y', 'reachX', 'reachY', 'tilt', 'bounce', 'wheel'].every(k => Number.isFinite(w.digger[k]))) { nan = true; break; }
    }
    assert.ok(!nan, 'NaN');
    assert.strictEqual(w.state, 'sessionDone', `age ${age} ${v.name} skill ${skill}: ${w.state}/${w.phase} after ${t.toFixed(0)} s`);
    assert.ok(maxR < 90, `a round took ${maxR.toFixed(0)} s`);
    assert.ok(rounds >= 12 && rounds <= 16);
    assert.ok(b.stats.found > 12 && b.stats.talks === 4);
    assert.ok(w.stars >= rounds);
    rubs += b.stats.rubs; taps += b.stats.taps;
  }
  assert.ok(rubs >= 5 && rubs < 0.25 * taps, 'mostly taps (' + rubs + ' rubs, ' + taps + ' taps)');
  assert.strictEqual(new KD.Bot(new KD.World({})).pRub, 0.1);
});

// ---------------------------------------------------------------- weather
test('weather: camp moods — skies (one table), ambient (mist / fire / stars; aurora + heat 0), particles per mood (dew + pollen / seed fluff + dragonfly / leaves / stars + fireflies), no snow, shooting star at night, hearts, cap 120, headless', () => {
  const wx = new KD.Weather({ width: 1280, height: 720, groundY: 706, seed: 3 });
  const a = wx.ambient;
  assert.deepStrictEqual(KD.Weather.NAMES, ['morning', 'noon', 'sunset', 'night']);
  assert.strictEqual(a.mood, 'morning'); assert.strictEqual(a.skyTop, SKY.morning[0]); assert.strictEqual(a.skyBottom, SKY.morning[1]);
  for (const k of ['skyTop', 'skyBottom', 'light', 'night', 'sunX', 'sunY', 'moonA', 'sunA', 'mood', 'aurora', 'glow', 'heat', 'stars', 'mist', 'fire']) assert.ok(a[k] !== undefined, k);
  assert.strictEqual(a.aurora, 0); assert.strictEqual(a.heat, 0); assert.strictEqual(a.stars, 0); assert.strictEqual(a.mist, 1);
  wx.setWeather(3);
  wx.update(1.0); assert.ok(a.envMix > 0.2 && a.envMix < 0.8, 'crossfading'); assert.ok(a.stars > 0 && a.stars < 1, 'stars crossfade'); assert.ok(a.fire > 0.2 && a.fire < 1, 'fire crossfades');
  for (let i = 0; i < 6; i++) wx.update(0.5);
  assert.strictEqual(a.skyTop, SKY.night[0]); assert.strictEqual(a.night, 1); assert.strictEqual(a.moonA, 1); assert.strictEqual(a.sunA, 0); assert.strictEqual(a.stars, 1); assert.strictEqual(a.fire, 1);
  assert.ok(wx.particles.filter(p => p.kind === 'twinkle').length >= 15, 'a starry sky');
  const ff = wx.particles.filter(p => p.kind === 'firefly');
  assert.ok(ff.length >= 6 && ff.every(p => p.sprite === 'mote'), 'fireflies');
  assert.ok(!wx.particles.some(p => p.sprite === 'snow' && p.group >= 0), 'no snow on the night');
  for (const p of wx.particles.filter(q => q.kind === 'twinkle')) assert.ok(p.y <= wx._skyBottom() + 1e-6, 'stars in the sky band');
  // fireflies wander low and blink (alpha goes near 0 and near full)
  let lo = 1, hi = 0; const f0 = ff[0];
  for (let i = 0; i < 300; i++) { wx.update(1 / 60); if (wx.particles.includes(f0)) { lo = Math.min(lo, f0.alpha / f0.a0); hi = Math.max(hi, f0.alpha / f0.a0); } }
  assert.ok(lo < 0.2 && hi > 0.85, 'blinks ' + lo.toFixed(2) + '–' + hi.toFixed(2));
  for (const p of wx.particles.filter(q => q.kind === 'firefly')) assert.ok(p.y > 0.4 * 706 - 5 && p.y < 706 + 5, 'low over the shore');
  let shoots = 0, prev = null;
  for (let i = 0; i < 1200; i++) {
    wx.update(0.05);
    const S = wx.shoot;
    if (S && S !== prev) { shoots++; assert.ok(S.y < wx._skyBottom() && S.vy > 0 && Number.isFinite(S.vx) && S.len > 0); }
    if (S) assert.ok(S.alpha >= 0 && S.alpha <= 1);
    prev = S;
  }
  assert.ok(shoots >= 3 && shoots <= 12, 'a rare shooting star (' + shoots + ' in 60 s)');
  const want = { 0: ['dew', 'pollen'], 1: ['fluff', 'dragon'], 2: ['leaf'], 3: ['twinkle', 'firefly'] }, mist = [1, 0, 0.15, 0.2], fire = [0.2, 0.1, 0.6, 1], stars = [0, 0, 0, 1];
  for (let m = 0; m < 4; m++) {
    wx.setWeather(m, { instant: true }); wx.update(3);
    const A = wx.ambient;
    assert.strictEqual(A.mood, KD.Weather.NAMES[m]); assert.strictEqual(A.moodIndex, m);
    assert.strictEqual(A.aurora, 0); assert.strictEqual(A.heat, 0); assert.strictEqual(A.stars, stars[m]); assert.strictEqual(A.mist, mist[m]); assert.strictEqual(A.fire, fire[m]);
    assert.strictEqual(A.skyTop, SKY[KD.Weather.NAMES[m]][0]); assert.strictEqual(A.skyBottom, SKY[KD.Weather.NAMES[m]][1]);
    const kinds = new Set(wx.particles.filter(p => p.group >= 0).map(p => p.kind));
    for (const k of want[m]) assert.ok(kinds.has(k), KD.Weather.NAMES[m] + ' ' + k + ' (' + [...kinds].join(',') + ')');
    assert.ok(!kinds.has('firefly') || m === 3, 'fireflies only at night');
    for (const p of wx.particles) for (const k of ['x', 'y', 'r', 'rot', 'alpha', 'size']) assert.ok(Number.isFinite(p[k]), k);
    if (m !== 3) assert.strictEqual(wx.shoot, null, 'shooting stars only at night');
  }
  // sunset: leaves drift down and sideways on the breeze
  wx.setWeather(2, { instant: true }); wx.update(1);
  const lv = wx.particles.filter(p => p.kind === 'leaf'), x0 = lv.map(p => p.x), y0 = lv.map(p => p.y);
  wx.update(0.5);
  assert.ok(lv.filter((p, i) => wx.particles.includes(p) && p.x > x0[i] && p.y > y0[i]).length >= 0.5 * lv.length, 'leaves drift');
  wx.setWeather(1, { instant: true }); wx.update(5);
  assert.ok(wx.clouds.length === 6 && wx.clouds.filter(c => c.alpha > 0.5).length >= 2, 'noon clouds');
  for (const c of wx.clouds) assert.ok(['cloud_a', 'cloud_b'].includes(c.type) && Number.isFinite(c.x) && Number.isFinite(c.y));
  // hearts: float up, fade within 1.6 s, soft pink (not answer pink)
  wx.addHearts(500, 400, 6);
  const hs = wx.particles.filter(p => p.sprite === 'heart'); assert.strictEqual(hs.length, 6);
  assert.ok(hs.every(p => p.vy < 0 && p.layer === 'front' && p.color && p.color.toUpperCase() !== '#FF8FC0'));
  wx.update(0.6); assert.ok(hs.filter(p => wx.particles.includes(p)).every(p => p.y < 400), 'float up');
  wx.update(1.2); assert.ok(!wx.particles.some(p => p.sprite === 'heart'), 'gone');
  wx.setParty(true);
  for (let i = 0; i < 20; i++) { wx.burst(600, 400, { kind: 'confetti', n: 20 }); wx.addSand(300, 600, 10); wx.addDust(300, 600, 6); wx.addHearts(300, 500, 4); wx.burst(400, 300, { kind: 'feathers', n: 6 }); wx.burst(300, 300, { kind: 'snow', n: 4 }); wx.update(0.1); }
  assert.ok(wx.particles.length <= 120);
  for (const p of wx.particles) { assert.ok(SPRITES.includes(p.sprite), 'sprite ' + p.sprite); assert.strictEqual(p.type, p.sprite); for (const k of ['x', 'y', 'r', 'rot', 'alpha', 'size']) assert.ok(Number.isFinite(p[k]), k); }
  assert.ok(wx.particles.filter(p => p.sprite === 'dust').every(p => /^#(F1E6CE|E9D8B4|F7EEDA)$/.test(p.color)), 'cream lakeshore sand puffs');
  wx.resize(720, 1556, 1500); wx.update(1);
  for (const p of wx.particles) assert.ok(Number.isFinite(p.x));
});

// =====================================================================================================================
const only = process.argv[2];
let pass = 0, fail = 0;
const t0 = Date.now();
for (const t of tests) {
  if (only && !t.name.includes(only)) continue;
  const s = Date.now();
  try { t.fn(); pass++; console.log(`ok    ${t.name} (${Date.now() - s} ms)`); }
  catch (e) { fail++; console.log(`FAIL  ${t.name}\n      ${(e.stack || e).toString().split('\n').slice(0, 4).join('\n      ')}`); }
}
console.log(`\n${pass} passed, ${fail} failed (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
process.exit(fail ? 1 : 0);
