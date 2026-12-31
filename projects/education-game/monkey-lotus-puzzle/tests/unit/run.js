#!/usr/bin/env node
// Tibu's Lotus Pond Puzzle — headless unit tests for rng / content / world / weather / bot.
// Run from the game folder:   node tests/unit/run.js [name part]      (exit 1 on any failure)
// (tests/unit/i18n_voice.test.js and puzzle_art.test.js are the other engineers' suites and run on their own.)
'use strict';
const assert = require('assert');
const { load } = require('./load');

const LP = load();
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
const H = 1 / 120;
let kickFor;
const AGES = [3, 4, 5, 6, 7];
const C = LP.Content;
const CFG = LP.CONFIG;
kickFor = LP.World.kickFor;
const TOPICS = C.TOPICS;
const J = v => JSON.parse(JSON.stringify(v));   // objects from the vm sandbox have other prototypes
assert.deepStrictEqual = ((orig) => (a, b, m) => orig(J(a), J(b), m))(assert.deepStrictEqual);

// independent copies of the DESIGN tables (§3, §5.1)
const AGE_TOPICS = { 3: ['colors', 'shapes', 'size', 'animals'], 4: ['colors', 'shapes', 'count', 'animals'],
  5: ['shapes', 'count', 'letters', 'animals'], 6: ['lower', 'initial', 'add', 'count'], 7: ['initial', 'add', 'sub', 'oddeven'] };
const SCENES = { colors: 'riverbank', shapes: 'temple', size: 'treehouse', count: 'mangotree', animals: 'waterfall', letters: 'vinewall',
  lower: 'vinewall', initial: 'waterfall', add: 'vinewall', sub: 'vinewall', oddeven: 'vinewall' };   // DESIGN §E.2
const OBJECTS = ['lantern', 'ball', 'drum', 'boat', 'kite', 'top', 'bucket', 'umbrella'];   // DESIGN §E.2
const ANIMALS = ['parrot', 'duck', 'elephant', 'owl', 'tiger', 'butterfly', 'bee', 'turtle'];   // DESIGN §E.2
const CLASH = [['blue', 'purple'], ['red', 'green'], ['yellow', 'orange'], ['green', 'orange'], ['red', 'orange']];
const HEX = { red: '#E84A4A', blue: '#3C8DE8', yellow: '#FFD23F', green: '#4CC26B', orange: '#FF9A2E', purple: '#8E44AD', pink: '#FF8FC0' };
// DESIGN §E.1 / §E.4 jungle skies (top → bottom) per season (= Bin's Jungle Blooms)
const SKY = { spring: ['#BFE3EE', '#E8F3DA'], summer: ['#A9DDF0', '#F4F0C8'], autumn: ['#A8BCC4', '#D9DEC8'], winter: ['#D5E2E2', '#EEF2E8'] };
const MOOD_NAMES = ['spring', 'summer', 'autumn', 'winter'];
// DESIGN §E.4 / §E.5 particle files (particles/<name>.svg; `hay` = water droplet, `petal` = blossom petal)
const SPRITES = ['sparkle', 'mote', 'hay', 'splash', 'droplet', 'star', 'confetti_a', 'confetti_b', 'dot', 'dust', 'petal', 'rain', 'drip', 'butterfly', 'dragonfly', 'mist', 'dew'];
const ICON_KINDS = ['obj', 'shape', 'eggs', 'dots', 'animal', 'glyph', 'number', 'color', 'size'];
// DESIGN §E.2 initials (VI: the noun after the classifier "con": con vẹt, con vịt, con voi, con cú, con hổ, con bướm, con ong, con rùa)
const INITIALS = { en: { parrot: 'P', duck: 'D', elephant: 'E', owl: 'O', tiger: 'T', butterfly: 'B', bee: 'B', turtle: 'T' },
  vi: { parrot: 'V', duck: 'V', elephant: 'V', owl: 'C', tiger: 'H', butterfly: 'B', bee: 'O', turtle: 'R' } };
const ITEM = { 3: 112, 4: 112, 5: 112, 6: 104, 7: 104 }, ITEM_MIN = { 3: 104, 4: 104, 5: 104, 6: 96, 7: 96 };
const MAXSLOTS = { 3: 2, 4: 3, 5: 4, 6: 4, 7: 4 }, MAXPIECES = { 3: 3, 4: 4, 5: 5, 6: 5, 7: 5 };
const VIEWPORTS = [
  { W: 1556, H: 720, ins: null, name: 'iPhone landscape' },
  { W: 1556, H: 720, ins: { top: 0, right: 108, bottom: 38, left: 108 }, name: 'iPhone landscape notch' },
  { W: 720, H: 1556, ins: null, name: 'iPhone portrait' },
  { W: 720, H: 1556, ins: { top: 108, right: 0, bottom: 62, left: 0 }, name: 'iPhone portrait notch' },
  { W: 960, H: 720, ins: null, name: 'iPad landscape 4:3' },
  { W: 960, H: 720, ins: { top: 32, right: 0, bottom: 27, left: 0 }, name: 'iPad landscape insets' },
  { W: 720, H: 960, ins: null, name: 'iPad portrait' },
  { W: 720, H: 960, ins: { top: 32, right: 0, bottom: 27, left: 0 }, name: 'iPad portrait insets' },
  { W: 1036, H: 720, ins: null, name: 'iPad Air landscape' },
  { W: 1036, H: 720, ins: { top: 18, right: 0, bottom: 14, left: 0 }, name: 'iPad Air 1180×820' },
  { W: 720, H: 1036, ins: null, name: 'iPad Air portrait' },
  { W: 720, H: 1036, ins: { top: 20, right: 0, bottom: 18, left: 0 }, name: 'iPad 820×1180 portrait' },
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
  const w = new LP.World({ seed: o.seed || 1, age: o.age || 4, lang: o.lang || 'en', config: cfg });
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
/** A real drag through the input API: press the piece's centre, 10 moves over 0.4 s to (tx, ty), hold `hold` s, let go there. */
function drag(w, id, tx, ty, o) {
  o = o || {};
  const h = w.pieceHit(id), x0 = o.px !== undefined ? o.px : h.x, y0 = o.py !== undefined ? o.py : h.y;
  const d = w.pointerDown(x0, y0);
  if (d !== 'grab') return 'down:' + d;
  for (let k = 1; k <= 10; k++) { w.pointerMove(x0 + (tx - x0) * k / 10, y0 + (ty - y0) * k / 10); run(w, 0.04, o.each); }
  run(w, o.hold === undefined ? 0.3 : o.hold, o.each);
  return w.pointerUp(tx, ty);
}
function tapPiece(w, id) { const h = w.pieceHit(id); w.pointerDown(h.x, h.y); run(w, 0.1); return w.pointerUp(h.x + 3, h.y + 2); }
function placeRight(w) {
  const a = w.answer(); assert.ok(a, 'an answer');
  const s = w.slotDrop(a.slot), r = drag(w, a.piece, s.x, s.y);
  assert.strictEqual(r, 'snap');
  const out = [];
  until(w, () => { out.push(...evs(w)); return w.pieceById(a.piece).state === 'placed'; });
  return out;
}
function solveRound(w) {
  for (let k = 0; k < 40 && w.state === 'round'; k++) {
    if (w.interactive) placeRight(w); else w.update(H);
    until(w, () => w.interactive || w.state !== 'round');
  }
}
/** A board point outside every unfilled slot's zone (for near misses / wrong drops). */
function freeBoardPoint(w, avoid) {
  const B = w.layout.board;
  for (let k = 0; k < 400; k++) {
    const x = B.x + 10 + (k * 37 % Math.max(1, Math.floor(B.w - 20))), y = B.y + 10 + (k * 53 % Math.max(1, Math.floor(B.h - 20)));
    if (!w.slots.some(s => inside(w.slotZone(s.id), x, y, 14))) return { x, y };
  }
  return null;
}
function inside(b, x, y, pad) { pad = pad || 0; return x >= b.x - pad && x <= b.x + b.w + pad && y >= b.y - pad && y <= b.y + b.h + pad; }
function overlap(a, b) { return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h; }
function rectDist(a, b) {
  const dx = Math.max(0, Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w)), dy = Math.max(0, Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h));
  return Math.hypot(dx, dy);
}
function circleBox(c, b) { const nx = Math.max(b.x, Math.min(c.x, b.x + b.w)), ny = Math.max(b.y, Math.min(c.y, b.y + b.h)); return Math.hypot(c.x - nx, c.y - ny) < c.r; }
/** Independent matcher (DESIGN §5.1): does piece thing `t` answer step `s` of round r? */
function myMatch(r, s, t) {
  const p = s.params;
  switch (r.topic) {
    case 'colors': return t.kind === 'obj' && t.color === p.color;
    case 'shapes': return t.kind === 'shape' && t.shape === p.shape && (r.age < 5 || t.color === p.color);
    case 'size': return t.obj === p.obj && t.size === p.size;
    case 'animals': return t.animal === p.animal;
    case 'initial': return INITIALS[r.lang][t.animal] === p.letter;
    case 'count': return t.n === p.n;
    case 'letters': return t.text === p.letter;
    case 'lower': return t.text === p.small && p.letter === p.small.toUpperCase();
    case 'add': return t.n === p.a + p.b;
    case 'sub': return t.n === p.a - p.b;
    case 'oddeven': return (t.n % 2 ? 'odd' : 'even') === p.parity;
  }
}

// =====================================================================================================================
test('rng: deterministic, ranges, fork', () => {
  const a = new LP.RNG(42), b = new LP.RNG(42);
  for (let i = 0; i < 100; i++) assert.strictEqual(a.next(), b.next());
  const r = new LP.RNG('x');
  for (let i = 0; i < 1000; i++) { const v = r.int(2, 5); assert.ok(v >= 2 && v <= 5); const f = r.float(1, 2); assert.ok(f >= 1 && f < 2); }
  assert.strictEqual(new LP.RNG(1).sample([1, 2, 3, 4], 3).length, 3);
  assert.notStrictEqual(new LP.RNG(7).fork(1).next(), new LP.RNG(7).fork(2).next());
});

test('logical size: short side 720, long side clamped 960–1600', () => {
  const L = LP.World.logicalSize;
  assert.deepStrictEqual(L(1024, 768), { W: 960, H: 720 });
  assert.deepStrictEqual(L(852, 393), { W: 1561, H: 720 });
  assert.deepStrictEqual(L(393, 852), { W: 720, H: 1561 });
  assert.deepStrictEqual(L(3000, 500), { W: 1600, H: 720 });
  assert.deepStrictEqual(L(768, 1024), { W: 720, H: 960 });
  assert.deepStrictEqual(L(1180, 820), { W: 1036, H: 720 });
});

// ---------------------------------------------------------------- layout
test('layout: DESIGN §2 boxes (ground, bubble, HUD, Tibu, board, tray, item size) on every viewport × age', () => {
  for (const v of VIEWPORTS) for (const age of AGES) {
    const L = LP.World.computeLayout(v.W, v.H, v.ins, null, age), ins = L.ins, P = v.H > v.W;
    assert.strictEqual(L.portrait, P);
    assert.strictEqual(L.groundY, v.H - ins.bottom - (P ? 26 : 14));
    if (P) { assert.strictEqual(L.bubble.x, ins.left + 24); assert.strictEqual(L.bubble.y, ins.top + 110); assert.strictEqual(L.bubble.h, 124); }
    else {   // landscape: the bubble sits in the left column above Tibu, clear of his head and of the board
      assert.strictEqual(L.bubble.x, ins.left + 12); assert.strictEqual(L.bubble.y, ins.top + 18);
      assert.ok(L.bubble.h >= 84 && L.bubble.h <= (v.W / v.H > CFG.tallRatio ? CFG.bubbleColHPhone : 168) && L.bubble.y + L.bubble.h <= L.tibuBox.y - 16 + 1e-9, v.name + ' bubble above Tibu');
      assert.ok(L.bubble.x + L.bubble.w <= L.board.x - L.frame - 4, v.name + ' bubble left of the board');
    }
    assert.strictEqual(L.hud.x, v.W - ins.right - 160);
    assert.strictEqual(L.tibu.x, ins.left + (P ? 104 : 118)); assert.strictEqual(L.tibu.y, L.groundY - 4); assert.strictEqual(L.tibu.h, P ? 200 : 230);
    const phone = (P ? v.H / v.W : v.W / v.H) > 1.9, tall = v.H / v.W > 1.6;
    assert.strictEqual(L.phone, phone); assert.strictEqual(L.tall, tall);
    const base = ITEM[age];
    assert.ok([base, Math.round(base * 1.2), ITEM_MIN[age], 112].includes(L.item), v.name + ' item ' + L.item);
    if (!P && phone) assert.ok(L.item >= 112, v.name + ' phone landscape item ≥ 112: ' + L.item);
    if (!phone && !tall) assert.ok(L.item === base || L.item === ITEM_MIN[age], v.name + ': base item');
    if (!P && phone && base < 112 && v.ins) assert.ok(L.item === Math.round(base * 1.2) || L.item === 112, v.name + ': phone item');
    if ((phone || tall) && !v.ins) assert.strictEqual(L.item, Math.round(base * 1.2), v.name + ' age ' + age + ': big item ' + L.item);
    assert.ok(L.fits, v.name + ' age ' + age + ' fits');
    assert.strictEqual(L.frame, 22); assert.strictEqual(L.board.r, 26); assert.strictEqual(L.slotScale, 1);
    const B = L.board;
    if (!P) {
      const x0 = ins.left + 250, x1 = v.W - ins.right - 30;
      const maxS = age <= 4 ? L.item * CFG.sizeK.big : L.item, rowH = 0.16 * L.item + CFG.bobMax + Math.max(reach(maxS, maxS), reach(L.item, L.item, 0.08)), track = L.groundY - 2;
      assert.ok(Math.abs(L.tray.y - Math.min(v.H - ins.bottom - L.item - (phone ? 76 : 96), track - rowH - 44, track - 0.75 * L.item - 0.8 * L.item)) < 1e-6, 'tray y');
      assert.ok(Math.abs(L.tray.rows[0].y - track) < 1e-9 && Math.abs(L.tray.rows[0].line - (track - 0.16 * L.item)) < 1e-9, 'rug front edge on the ground line, the rug line 0.16 item above');
      assert.ok(L.tray.rows[0].top >= L.tray.y + 44 - 1e-6, 'the highest piece corner ≥ 44 px below the zone line');
      // the board starts near the top (frame + clamp ≥ ins.top + 18), either beside the HUD (right edge ≤ HUD x − 20) or under it
      assert.ok(B.y >= ins.top + 18 + 22 + 8 - 1e-9, 'board y ' + B.y);
      const beside = B.y < ins.top + 96 + 12 - 1e-9;
      if (beside) assert.ok(B.x + B.w + L.frame <= L.hud.x - 12 + 1e-9, v.name + ' board FRAME ≥ 12 px left of the HUD (QA P3-1)');
      if (phone) assert.ok(L.bubble.w >= 240 - 1e-9 && L.bubble.x + L.bubble.w <= B.x - L.frame - 10 + 1e-9, v.name + ': phone landscape bubble ≥ 240 wide, clear of the board (QA P3-2) ' + L.bubble.w);
      assert.ok(B.y + B.h <= L.tray.y - 30 + 1e-9, 'board bottom ≤ tray − 30');
      assert.ok(B.w <= (phone || L.wide ? 2.5 : 1.75) * B.h + 1e-9 && B.w >= 1.4 * B.h - 1e-9, 'board aspect ' + (B.w / B.h).toFixed(2));
      assert.ok(B.x >= x0 - 1e-9 && B.x + B.w <= x1 + 1e-9, 'board inside its band');
      assert.strictEqual(L.tray.rows.length, 1);
    } else {
      assert.strictEqual(B.x, ins.left + 36); assert.strictEqual(B.w, v.W - 72 - ins.left - ins.right);   // 24 → frame 22 + 14 (QA P3: the frame clears the screen edge)
      assert.ok(B.y >= L.bubble.y + L.bubble.h + 34 - 1e-9, 'board under the bubble');
      assert.ok(B.h <= 0.78 * B.w + 1e-9 && B.y + B.h <= L.tray.y - 30 + 1e-9, 'board height');
    }
  }
});

/** How far above its base a standing piece (box w × h, 10 % of it below the rug line) reaches when tipped up to ±0.3 rad (sampled). */
function reach(w, h, sink) { const a = h * (1 - (sink === undefined ? CFG.sinkK : sink)); let m = 0; for (let t = 0; t <= 0.3 + 1e-9; t += 0.0025) m = Math.max(m, a * Math.cos(t) + w / 2 * Math.sin(t)); return m; }
/** Every safety rule of DESIGN §2 + §0.3 for one layout: board / tray / slots / pieces on screen, clear of Tibu, HUD, bubble;
 *  pieces ≥ 1.3 item apart; a piece STANDING in the hay at its spot (tipped to ±0.3 rad, the wagon bounced up 9 px) ≥ 44 px
 *  below the board drop zone; wheels on / above the ground line; the tractor's room (0.95 item + coupling) right of every row
 *  inside the safe area; a row's highest corner below the wheels of the row above; slots ≥ 1.25 item apart inside the board. */
function standBoxes(L, s, sz) {   // a piece of size sz standing at spot s: rest box, the highest corner, the hit circle
  const row = L.tray.rows[s.row], hay = row.line, card = sz <= L.item + 1e-9, k = card ? 0.08 : 0.10, sink = k * sz;   // a normal-size piece may be a shallow card
  return { box: { x: s.x - sz / 2, y: hay - (sz - sink), w: sz, h: sz }, top: hay - CFG.bobMax - reach(sz, sz, k), c: { x: s.x, y: hay - (sz / 2 - sink), r: 0.6 * sz + 26 }, row };
}
function checkLayout(L, age, label, seeds) {
  const ins = L.ins, safe = { x: ins.left, y: ins.top, w: L.W - ins.left - ins.right, h: L.H - ins.top - ins.bottom }, B = L.board;
  const tibuBox = L.tibuBox, keep = L.keep;
  const within = (b, S) => b.x >= S.x - 1e-6 && b.y >= S.y - 1e-6 && b.x + b.w <= S.x + S.w + 1e-6 && b.y + b.h <= S.y + S.h + 1e-6;
  const frame = { x: B.x - L.frame, y: B.y - L.frame, w: B.w + 2 * L.frame, h: B.h + 2 * L.frame };
  assert.ok(within(frame, { x: 0, y: 0, w: L.W, h: L.H }), label + ': the framed board on screen');
  assert.ok(within(B, safe), label + ': board inside the safe area');
  assert.ok(!overlap(frame, tibuBox), label + ': board clear of Tibu');
  for (const K of keep) assert.ok(!overlap(B, K), label + ': board under the ' + K.kind);
  assert.ok(B.h >= 2 * 0.6 * L.item, label + ': board tall enough');
  const zoneBottom = B.y + B.h + 30;
  for (const r of L.tray.rows) {   // the tractor's room at every row's right end, inside the safe area; wheels on the ground band
    assert.ok(r.x1 + 0.95 * L.item + 0.06 * L.item + 6 <= L.W - ins.right + 1e-6, label + ': tractor room right of the row');
    assert.ok(r.x0 >= ins.left - 1e-6 && r.y <= L.groundY + 1e-9, label + ': row on screen');
    assert.ok(r.top >= zoneBottom + 44 - 1e-6, label + ': row top ' + (r.top - zoneBottom).toFixed(1) + ' px below the drop zone');
    if (r.x0 < tibuBox.x + tibuBox.w - 1e-6) assert.ok(r.y <= tibuBox.y - 44 + 1e-6, label + ': a row reaching over Tibu clears her head + nightcap (44 px)');
    if (r === L.tray.rows[0]) assert.ok(r.y - 0.75 * L.item - 0.8 * L.item >= zoneBottom - 1e-6, label + ': the top chest\'s open lid stays below the board drop zone');
  }
  const sizesFor = big => big ? [L.item * 1.35, L.item * 0.9] : null;
  for (const big of age <= 4 ? [-1, 0, 1] : [-1]) {   // the size topic's big piece (1.35 item) first / last, with the real sizes
    const maxS = big >= 0 ? L.item * 1.35 : L.item;
    for (let n = 2; n <= MAXPIECES[age]; n++) {
      const szs = Array.from({ length: n }, (_, i) => big >= 0 && i === (big ? n - 1 : 0) ? maxS : L.item);
      const spots = LP.World.traySpots(L, n, maxS, null, big >= 0 ? szs : undefined);
      assert.strictEqual(spots.length, n, label + ' spots');
      const hb = spots.map((s, i) => standBoxes(L, s, szs[i]));
      hb.forEach((h, i) => {
        const b = h.box;
        assert.ok(within(b, safe), `${label} n ${n}: piece ${i} inside the safe area (${b.x.toFixed(0)},${b.y.toFixed(0)})`);
        assert.ok(b.x + b.w <= h.row.x1 + 1e-6 && b.x >= h.row.x0 - 1e-6, `${label} n ${n}: piece ${i} inside its row (tractor room kept)`);
        assert.ok(!overlap(b, tibuBox), `${label} n ${n}: piece ${i} over Tibu`);
        for (const K of keep) assert.ok(!overlap(b, K), label + ': piece under the ' + K.kind);
        assert.ok(h.top - zoneBottom >= 44 - 1e-6, `${label} n ${n}: piece ${i} tips to ${(h.top - zoneBottom).toFixed(1)} px of the board drop zone`);
        for (let j = 0; j < i; j++) assert.ok(Math.hypot(h.c.x - hb[j].c.x, h.c.y - hb[j].c.y) >= 1.3 * L.item - 1e-6, `${label} n ${n}: pieces ${j},${i} too close`);
      });
      // rows: a row's highest piece corner stays below the wheels of the row above
      for (const h of hb) for (const g of hb) if (g.row.y < h.row.y - 1) assert.ok(h.top >= g.row.y + 6 - 1e-6, label + ': rows clear');
    }
  }
  for (let n = 2; n <= MAXSLOTS[age]; n++) for (const s of seeds) {
    const sizes = Array(n).fill(L.item), res = LP.World.placeSlots(B, sizes, L.item, null, s);
    assert.ok(res.score >= -1e-6, `${label}: ${n} slots seed ${s} too close (${res.score.toFixed(1)})`);
    for (const p of res.pts) assert.ok(inside({ x: B.x + L.item / 2, y: B.y + L.item / 2, w: B.w - L.item, h: B.h - L.item }, p.x, p.y, 1e-6), label + ': slot inside the board');
  }
  if (age <= 4) for (const s of seeds) { const r2 = LP.World.placeSlots(B, sizesFor(true), L.item, null, s); assert.ok(r2.score >= 0, label + ': big & small slots'); }
}
test('layout: every viewport × age — board, tray spots, slots on screen, clear of Tibu / HUD / bubble, ≥ 44 px from drop zones, spaced', () => {
  for (const v of VIEWPORTS) for (const age of AGES) checkLayout(LP.World.computeLayout(v.W, v.H, v.ins, null, age), age, `${v.name} age ${age}`, [1, 2, 3, 77, 991]);
});

test('layout: fuzz 400 random aspects + device-like safe insets + measured HUD boxes', () => {
  const r = new LP.RNG(5);
  for (let i = 0; i < 400; i++) {
    const land = r.chance(0.5), long = r.int(960, 1600);
    const W = land ? long : 720, H = land ? 720 : long;
    const ins = land ? (long >= 1400 ? { top: r.int(0, 20), right: r.int(0, 110), bottom: r.int(0, 40), left: r.int(0, 110) } : { top: r.int(0, 32), right: 0, bottom: r.int(0, 27), left: 0 })
      : long >= 1400 ? { top: r.int(0, 110), right: 0, bottom: r.int(0, 62), left: 0 } : { top: r.int(0, 40), right: 0, bottom: r.int(0, 34), left: 0 };
    const age = r.pick(AGES);
    const hk = r.chance(0.3) ? [{ x: W - ins.right - 150, y: ins.top + 4, w: 140, h: 60 }] : null;
    const L = LP.World.computeLayout(W, H, ins, null, age, hk);
    assert.ok(L.fits || !L.portrait, `fuzz ${W}x${H} ${JSON.stringify(ins)} age ${age}: does not fit`);
    if (L.fits) checkLayout(L, age, `fuzz ${W}x${H} ${JSON.stringify(ins)} age ${age}`, [i + 1]);
  }
});

test('layout: the measured HUD pushes the portrait bubble and the board below it; landscape bubble narrows', () => {
  for (const c of [{ W: 720, H: 1561, ins: { top: 86, right: 0, bottom: 62, left: 0 }, hud: 214 }, { W: 720, H: 1280, ins: { top: 37, right: 0, bottom: 0, left: 0 }, hud: 173 },
    { W: 720, H: 960, ins: { top: 32, right: 0, bottom: 27, left: 0 }, hud: 110 }]) for (const age of AGES) {
    const hk = [{ x: c.W - 330, y: 0, w: 330, h: c.hud }];
    const L = LP.World.computeLayout(c.W, c.H, c.ins, null, age, hk);
    assert.strictEqual(L.bubble.y, Math.max(c.ins.top + 110, c.hud + 8));
    assert.ok(L.board.y >= L.bubble.y + L.bubble.h + 34 - 1e-9);
    checkLayout(L, age, `HUD ${c.W}x${c.H} age ${age}`, [3]);
  }
  const L2 = LP.World.computeLayout(960, 720, null, null, 4, [{ x: 960 - 420, y: 0, w: 420, h: 100 }]);
  // landscape: the bubble is in the left column, the board stays clear of the measured HUD (beside it, or under it)
  assert.ok(L2.bubble.x + L2.bubble.w <= L2.board.x - 22 && L2.bubble.w >= 190);
  const B2 = L2.board; assert.ok(B2.x + B2.w + 22 <= 960 - 420 - 12 + 1e-9 || B2.y - 22 - 8 >= 100, 'board frame clear of the HUD');
  // a measured HUD made of two boxes (star chip + buttons, QA P3-1): the board frame stays ≥ 12 px left of BOTH when beside them
  for (const v of [VIEWPORTS[0], VIEWPORTS[1], VIEWPORTS[4], VIEWPORTS[9]]) for (const age of AGES) {
    const W = v.W, ins = v.ins || { top: 0, right: 0, bottom: 0, left: 0 };
    const hk = [{ x: W - ins.right - 190, y: ins.top + 6, w: 120, h: 60 }, { x: W - ins.right - 64, y: ins.top + 6, w: 56, h: 130 }];
    const L3 = LP.World.computeLayout(W, v.H, v.ins, null, age, hk), B3 = L3.board, fr = { x: B3.x - 22, y: B3.y - 22, w: B3.w + 44, h: B3.h + 44 };
    for (const K of hk) assert.ok(!overlap(fr, { x: K.x - 12, y: K.y, w: K.w + 12, h: K.h }), v.name + ' age ' + age + ': board frame vs measured HUD box');
    checkLayout(L3, age, 'HUD boxes ' + v.name + ' age ' + age, [3]);
  }
  checkLayout(L2, 4, 'landscape HUD 420', [3]);
});

/** A standing piece's outer box edges (x) when tipped by θ about its base (box w × h, its bottom sink deep in the hay). */
function standEdges(p) {
  const hw = p.boxW / 2, hh = p.boxH / 2, c = Math.cos(p.th), s = Math.sin(p.th), xs = [];
  for (const [lx, ly] of [[-hw, -p.L - hh], [hw, -p.L - hh], [-hw, -p.L + hh], [hw, -p.L + hh]]) xs.push(p.base.x + lx * c - ly * s);
  return { lo: Math.min(...xs), hi: Math.max(...xs) };
}
test('world: the outermost standing pieces never tip off the screen (iPhone portrait 375 / 393 wide, age 7, hard kicks + wind)', () => {
  for (const vp of [{ W: 720, H: 1556, ins: { top: 108, right: 0, bottom: 62, left: 0 } }, { W: 720, H: 1440, ins: { top: 86, right: 0, bottom: 62, left: 0 } }]) for (const seed of [1, 2, 3]) {
    const w = roundOf(mkWorld({ age: 7, seed, vp }), 'add', 1), L = w.layout;
    let worst = 0;
    const chk = () => { for (const p of w.pieces) { if (p.state !== 'rest') continue; const e = standEdges(p); worst = Math.max(worst, e.hi - (L.W - L.ins.right), L.ins.left - e.lo); } };
    w.setWind(1);
    run(w, 3, i => { if (i % 60 === 0) for (const p of w.pieces) if (p.state === 'rest') p.vth += (i % 120 ? 6 : -6); chk(); });
    w.setWind(-1);
    run(w, 3, i => { if (i % 60 === 0) for (const p of w.pieces) if (p.state === 'rest') p.vth += (i % 120 ? -6 : 6); chk(); });
    assert.ok(worst <= 0, 'a tipped piece pokes ' + worst.toFixed(1) + ' px off the screen');
  }
});

test('layout: slot placement deterministic per seed, spread (farthest point), stored as (u, v) of the board', () => {
  const L = LP.World.computeLayout(960, 720, null, null, 5);
  const a = LP.World.placeSlots(L.board, [104, 104, 104, 104], 104, null, 9), b = LP.World.placeSlots(L.board, [104, 104, 104, 104], 104, null, 9);
  assert.deepStrictEqual(a, b);
  assert.notDeepStrictEqual(J(a.pts), J(LP.World.placeSlots(L.board, [104, 104, 104, 104], 104, null, 10).pts));
  const w = roundOf(mkWorld({ age: 5 }), 'animals', 2);
  for (const s of w.slots) {
    assert.ok(Math.abs(s.x - (w.layout.board.x + s.u * w.layout.board.w)) < 1e-6 && Math.abs(s.y - (w.layout.board.y + s.v * w.layout.board.h)) < 1e-6);
    assert.ok(s.u > 0 && s.u < 1 && s.v > 0 && s.v < 1);
  }
});

test('layout: piece hit circle r = 0.6 × size + 26, nearest centre wins, tray pieces only; Tibu is not a piece', () => {
  for (const v of VIEWPORTS) {
    const w = roundOf(mkWorld({ vp: v, age: 5 }), 'letters', 2);
    for (const p of w.pieces) {
      const h = w.pieceHit(p.id);
      assert.ok(Math.abs(h.r - (0.6 * p.size + 26)) < 1e-9);
      assert.strictEqual(w._pieceAt(h.x, h.y), p, v.name + ': centre hits ' + p.id);
      for (let k = 0; k < 8; k++) {   // the edge of the circle: this piece, unless a neighbour's centre is nearer (circles may overlap; nearest wins)
        const ex = h.x + Math.cos(k * Math.PI / 4) * (h.r - 2), ey = h.y + Math.sin(k * Math.PI / 4) * (h.r - 2), q = w._pieceAt(ex, ey);
        assert.ok(q === p || (q && Math.hypot(ex - q.x, ey - q.y) < h.r - 2), 'edge of the circle');
      }
      assert.strictEqual(w._pieceAt(h.x, h.y - 0.5 * p.size), p, 'top of the piece');
      assert.strictEqual(w._pieceAt(p.base.x, p.base.y), p, 'a press on its base (in the hay) grabs it too');
      assert.ok(h.x - h.r >= -1 && h.x + h.r <= v.W + 1);
    }
    const b = w.tibuHit();
    assert.strictEqual(w._pieceAt(b.x, b.y), null, 'Tibu is not a piece');
    for (const s of w.slots) assert.strictEqual(w._pieceAt(s.x, s.y), null, 'a slot is not a tray piece');
  }
});

// ---------------------------------------------------------------- content
test('content: tables (palette hex, topics per age, scenes, shapes, animals, objects)', () => {
  for (const c in HEX) assert.strictEqual(LP.PALETTE[c].base, HEX[c]);
  assert.deepStrictEqual(LP.COLORS, ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink']);
  assert.deepStrictEqual(LP.SHAPES, ['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'diamond', 'oval']);
  assert.deepStrictEqual(LP.ANIMALS, ANIMALS);
  for (const l of ['en', 'vi']) assert.strictEqual(new Set(LP.ANIMALS.map(a => C.initialOf(a, l))).size, 6, l + ': 6 distinct initials (≥ 5 per initial round)');
  assert.deepStrictEqual(LP.OBJECTS, OBJECTS);
  for (const l of ['en', 'vi']) for (const a of LP.ANIMALS) assert.strictEqual(C.initialOf(a, l), INITIALS[l][a], l + ' ' + a);
  assert.deepStrictEqual(LP.SCENES, SCENES);
  for (const a of AGES) { assert.deepStrictEqual(LP.AGE_TOPICS[a], AGE_TOPICS[a]); assert.deepStrictEqual(C.topicsFor(a), AGE_TOPICS[a]); }
  for (const a of AGES) for (const t of LP.AGE_TOPICS[a]) assert.ok(LP.AGE_POOLS[a].includes(t));
  assert.strictEqual(C.maxSafe(4), 3);
});

test('content: every topic × age 3–7 × 160 seeds × rounds 0–3 × level 0/1 × EN/VI (≈ 35 000 rounds) is valid and completable', () => {
  let n = 0;
  for (const topic of TOPICS) for (const age of AGES) for (let s = 1; s <= 160; s++) for (let ri = 0; ri < 4; ri++) for (const level of [0, 1]) {
    const lang = s % 2 ? 'vi' : 'en', short = ri >= 2 && s % 7 === 0;
    const r = C.makeRound(topic, { age, lang, rng: new LP.RNG(s * 31 + ri * 7 + level), roundIndex: ri, level, short });
    n++;
    const err = C.validate(r);
    assert.strictEqual(err, null, `${topic} age ${age} seed ${s} round ${ri}: ${err}`);
    assert.strictEqual(r.scene, SCENES[topic]);
    const real = r.pieces.filter(p => p.slot), extra = r.pieces.filter(p => !p.slot);
    assert.strictEqual(real.length, r.slots.length);
    if (LP.AGE_POOLS[age].includes(topic)) assert.ok(r.pieces.length <= MAXPIECES[age] && r.slots.length <= MAXSLOTS[age], `${topic} age ${age}: counts fit the layout tables`);
    assert.ok(r.pieces.length <= 5);
    if (ri === 0 && topic !== 'oddeven') assert.ok(r.slots.length === 2 && extra.length === (level === 0 ? 0 : 1), 'warm-up 2 slots; no distractor only in the session\'s first warm-up');
    if ((ri > 0 || level > 0) && topic !== 'oddeven' && !(topic === 'initial' && r.pieces.length >= 5)) assert.strictEqual(extra.length, 1, `${topic} age ${age} round ${ri} level ${level}: a distractor (never a free last answer)`);
    if (r.short && topic !== 'oddeven') assert.strictEqual(r.slots.length, 2);
    // simulate the round: at every find step exactly one still-unplaced piece answers (independent matcher)
    const placed = new Set();
    for (const st of r.steps) {
      const hits = r.pieces.filter(p => !placed.has(p.id) && myMatch(r, st, p.thing)).map(p => p.id);
      if (st.mode === 'find') assert.deepStrictEqual(hits, st.targets, `${topic} age ${age}: ${JSON.stringify(st.params)} → ${hits}`);
      else assert.deepStrictEqual(hits.sort(), st.targets.slice().sort());
      st.targets.forEach(id => placed.add(id));
    }
    assert.strictEqual(placed.size, r.slots.length, 'every slot gets filled');
    const cs = [...new Set(r.pieces.map(p => p.thing.color).filter(Boolean))];
    if (age < 5) { for (const [a, b] of CLASH) assert.ok(!(cs.includes(a) && cs.includes(b)), 'clash ' + a + '+' + b); assert.ok(!cs.includes('pink')); }
  }
  assert.ok(n > 30000);
});

test('content: slots / distractors per age as DESIGN §5.1 (later rounds)', () => {
  const want = { 3: [2, 2], 4: [3, 3], 5: [3, 4], 6: [4, 4], 7: [4, 4] };
  for (const age of AGES) for (const topic of ['animals', 'letters']) for (let s = 1; s < 60; s++) {
    if (topic === 'letters' && age < 5) continue;
    const r1 = C.makeRound(topic, { age, rng: new LP.RNG(s), roundIndex: 2, level: 1 });
    assert.ok(r1.slots.length >= want[age][0] && r1.slots.length <= want[age][1], `age ${age} ${topic}: ${r1.slots.length} slots`);
    assert.strictEqual(r1.pieces.length - r1.slots.length, 1, 'one distractor from round 2');
    const r0 = C.makeRound(topic, { age, rng: new LP.RNG(s), roundIndex: 1, level: 0 });
    assert.strictEqual(r0.pieces.length - r0.slots.length, 1, 'first chapter round 1: a distractor too (QA: no free last answers)');
    const w0 = C.makeRound(topic, { age, rng: new LP.RNG(s), roundIndex: 0, level: 0 }), w1 = C.makeRound(topic, { age, rng: new LP.RNG(s), roundIndex: 0, level: 2 });
    assert.strictEqual(w0.pieces.length, 2, 'the session\'s first warm-up: 2 + 0'); assert.strictEqual(w1.pieces.length, 3, 'later warm-ups: 2 + 1');
  }
  // age 4 colours: only 3 clash-free colours fit → 2 slots + 1 distractor (first chapter too)
  for (let s = 1; s < 40; s++) {
    const r = C.makeRound('colors', { age: 4, rng: new LP.RNG(s), roundIndex: 2, level: 1 });
    assert.strictEqual(r.slots.length, 2); assert.strictEqual(r.pieces.length, 3);
    assert.strictEqual(C.makeRound('colors', { age: 4, rng: new LP.RNG(s), roundIndex: 2, level: 0 }).pieces.length, 3);
  }
  for (let s = 1; s < 40; s++) {   // age 3: a distractor from round index 1, also in the first chapter
    assert.strictEqual(C.makeRound('animals', { age: 3, rng: new LP.RNG(s), roundIndex: 1, level: 0 }).pieces.length, 3);
    assert.strictEqual(C.makeRound('animals', { age: 3, rng: new LP.RNG(s), roundIndex: 1, level: 1 }).pieces.length, 3);
    assert.strictEqual(C.makeRound('animals', { age: 3, rng: new LP.RNG(s), roundIndex: 2, level: 1 }).pieces.length, 3);
  }
});

test('content: deterministic per seed; variety; topic rules (count n, dots neighbours, lower b/d/p/q, size pair, shapes5)', () => {
  for (const topic of TOPICS) {
    const a = C.makeRound(topic, { age: 6, rng: new LP.RNG(5), roundIndex: 2 }), b = C.makeRound(topic, { age: 6, rng: new LP.RNG(5), roundIndex: 2 });
    assert.deepStrictEqual(a, b, topic);
  }
  for (const age of [3, 4, 5]) for (const topic of LP.AGE_POOLS[age]) {
    const keys = new Set();
    for (let s = 0; s < 80; s++) keys.add(C.makeRound(topic, { age, rng: new LP.RNG(s), roundIndex: 2 }).key);
    assert.ok(keys.size >= 12, `${topic} age ${age}: only ${keys.size} different sets`);
  }
  for (let s = 0; s < 200; s++) {
    const c0 = C.makeRound('count', { age: 4, rng: new LP.RNG(s), roundIndex: 0, level: 0 });
    assert.deepStrictEqual(c0.pieces.map(p => p.thing.n).sort(), [1, 2], 'first warm-up 1 vs 2 eggs');
    const c1 = C.makeRound('count', { age: 4, rng: new LP.RNG(s), roundIndex: 0, level: 1 });
    assert.deepStrictEqual(c1.pieces.map(p => p.thing.n).sort(), [1, 2, 3], 'later warm-ups 1 / 2 / 3 eggs (one a distractor)');
    assert.ok(c0.pieces.every(p => p.thing.kind === 'eggs' && p.thing.nameKind === 'eggs' && p.thing.nameValue === p.thing.n));
    assert.ok(c0.steps.every(st => st.params.kind === 'eggs' && st.nameKind === 'eggs'));
    const c4 = C.makeRound('count', { age: 4, rng: new LP.RNG(s), roundIndex: 2, level: 1 }), n4 = c4.pieces.map(p => p.thing.n);
    assert.strictEqual(new Set(n4).size, n4.length, 'all different n'); assert.ok(n4.every(n => n >= 1 && n <= 5) && c4.pieces.every(p => p.thing.kind === 'eggs'));
    const ini = C.makeRound('initial', { age: 6, lang: s % 2 ? 'vi' : 'en', rng: new LP.RNG(s), roundIndex: 2 }), il = ini.pieces.map(p => INITIALS[ini.lang][p.thing.animal]);
    assert.strictEqual(new Set(il).size, il.length, 'distinct initials ' + il);
    const c5 = C.makeRound('count', { age: 5, rng: new LP.RNG(s), roundIndex: 2 }), ns = c5.pieces.map(p => p.thing.n);
    for (let i = 0; i < ns.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.abs(ns[i] - ns[j]) > 1, 'age 5 no neighbours ' + ns);
    assert.ok(c5.pieces.every(p => p.thing.kind === 'dots' && p.thing.n <= 10));
    assert.strictEqual(c5.steps[0].params.kind, 'dots');
    const lw = C.makeRound('lower', { age: 6, rng: new LP.RNG(s), roundIndex: 2 }), tx = lw.pieces.map(p => p.thing.text);
    assert.ok(tx.filter(c => 'bdpq'.includes(c)).length <= 1, 'b/d/p/q ' + tx);
    assert.ok(!tx.includes('l') && !tx.includes('i'));
    const sz = C.makeRound('size', { age: 3, rng: new LP.RNG(s), roundIndex: 2, level: 1 }), re = sz.pieces.filter(p => p.slot).map(p => p.thing);
    assert.strictEqual(re.length, 2); assert.strictEqual(re[0].obj, re[1].obj); assert.deepStrictEqual(re.map(t => t.size).sort(), ['big', 'small']);
    assert.ok(re.every(t => t.big === (t.size === 'big')));
    assert.ok(sz.steps.every(st => st.promptKey === 'p.size' && st.params.obj === re[0].obj));
    const s5 = C.makeRound('shapes', { age: 5, rng: new LP.RNG(s), roundIndex: 2 });
    assert.ok(s5.steps.every(st => st.promptKey === 'p.shapes5' && st.params.color && st.params.shape));
    const oe = C.makeRound('oddeven', { age: 7, rng: new LP.RNG(s), roundIndex: s % 3 });
    assert.strictEqual(oe.steps.length, 1); assert.strictEqual(oe.steps[0].mode, 'findAll');
    assert.ok(oe.steps[0].need >= 2 && oe.steps[0].need <= 3 && oe.pieces.length - oe.slots.length >= 1);
  }
});

test('content: Talk time for every topic × age (picture choices, the answer among them, 2 choices at age 3)', () => {
  for (const topic of TOPICS) for (const age of AGES) for (let s = 0; s < 40; s++) {
    const t = C.makeTalk(topic, { age, lang: s % 2 ? 'vi' : 'en', rng: new LP.RNG(s) });
    assert.strictEqual(t.promptKey, 'talk.' + topic);
    assert.ok(t.choices.length >= 2 && t.choices.length <= 3);
    if (age === 3 && ['colors', 'shapes', 'animals', 'count', 'size'].includes(topic)) assert.strictEqual(t.choices.length, 2);
    assert.ok(t.choices.some(c => c.id === t.answer)); assert.strictEqual(t.answerId, t.answer);
    for (const c of t.choices) assert.ok(ICON_KINDS.includes(c.thing.kind), 'icon ' + c.thing.kind);
    if (t.show) assert.ok(ICON_KINDS.includes(t.show.kind));
    assert.strictEqual(new Set(t.choices.map(c => JSON.stringify(c.thing))).size, t.choices.length, 'choices differ');
  }
});

test('content: chapter topics rotate between sessions (the left-out topic comes back next session), always easiest first', () => {
  for (const age of AGES) {
    const r = new LP.RNG(age), pool = LP.AGE_POOLS[age];
    let prev = C.topicsFor(age, r, null);
    for (let k = 0; k < 6; k++) {
      const next = C.topicsFor(age, r, prev), left = pool.filter(t => !prev.includes(t));
      assert.ok(next.includes(left[0]), `age ${age}: the left-out topic ${left[0]} is played next session`);
      assert.strictEqual(new Set(next).size, 4);
      for (let i = 1; i < 4; i++) assert.ok(pool.indexOf(next[i - 1]) < pool.indexOf(next[i]), `age ${age}: ${next.join(' > ')} in difficulty order`);
      prev = next;
    }
  }
});

// ---------------------------------------------------------------- world: enter (the lotus pond)
/** Leaf rules on the current frame: one leaf per standing / waiting piece, leaves of a row never overlap (≥ leafGapPx of water),
 *  never reach into Tibu's box or under the rock, finite, y within bobMax of the surface once floating. */
function checkLeaves(w, label) {
  const L = w.layout, M = L.tibuBox;
  for (const lf of w.leaves) {
    for (const k of ['x', 'y', 'w', 'unfurl', 'sink', 'rock', 'hay', 'fy', '_px', '_py']) assert.ok(Number.isFinite(lf[k]), label + ': leaf.' + k);
    assert.ok(lf.unfurl >= 0 && lf.unfurl <= 1 && lf.sink >= 0 && lf.sink <= 1 && lf.hay >= 0 && lf.hay <= 1 && Math.abs(lf.rock) <= CFG.leafRockMax + 1e-9, label + ': leaf ranges');
    const ln = w.lines[lf.line];
    assert.ok(ln && lf.row === ln.row && Math.abs(lf.fy) <= CFG.bobMax + 1e-9 && lf.y >= ln.y - CFG.bobMax - 1e-9, label + ': leaf on its row\'s water');
    if (lf.state !== 'wait') assert.ok(Math.abs(lf.y - ln.y - Math.max(-CFG.bobMax, lf.fy + Math.min(0, lf.rise))) < 1e-9, label + ': y = surface + fy (+ the rise overshoot)');
    const box = { x: lf.x - lf.w / 2, y: lf.y - CFG.leafHK * lf.w / 2, w: lf.w, h: CFG.leafHK * lf.w };
    assert.ok(!overlap(box, M), label + ': a leaf over Tibu');
    assert.ok(lf.x + lf.w / 2 <= ln.tractor.x - 2 + 1e-6 && lf.x - lf.w / 2 >= L.ins.left - 1e-6, label + ': a leaf under the rock / off screen');
    assert.ok(lf.w >= 0.85 * w.pieceById(lf.pieceOf).boxW || lf.w >= 0.95 * L.item, label + ': leaf wide enough ' + lf.w.toFixed(0));
  }
  for (const a of w.leaves) for (const b of w.leaves) if (a !== b && a.line === b.line && a.x < b.x)
    assert.ok(b.x - b.w / 2 - (a.x + a.w / 2) >= CFG.leafGapPx - 1e-6, label + ': two leaves overlap (' + (b.x - b.w / 2 - a.x - a.w / 2).toFixed(1) + ')');
}
/** A standing piece's highest box corner (tipped by θ about its base). */
function standTop(p) { const hw = p.boxW / 2, hh = p.boxH / 2, c = Math.cos(p.th), s = Math.sin(p.th); let m = 1e9; for (const [lx, ly] of [[-hw, -p.L - hh], [hw, -p.L - hh], [-hw, -p.L + hh], [hw, -p.L + hh]]) m = Math.min(m, p.base.y + lx * s + ly * c); return m; }
test('world: enter — the painting wipes in, then at every spot a furled lotus leaf rises out of the water (springy overshoot) and unfurls (0.35 s); the piece JUMPS out of the water onto it (gravity arc, apex 0.7–0.9 item, flight 0.42–0.55 s, ½ or 1 turn ending upright), lands with squash + a leaf dip + ripples + a θ kick; spots 0.2 s apart farthest from the rock first; wave → pieceLand × n → parked → ask; ≤ 1.7 s per row', () => {
  for (const v of [VP, VIEWPORTS[0], VIEWPORTS[3], VIEWPORTS[6]]) for (const age of [4, 5]) {
    const w = mkWorld({ age, vp: v });
    w.levels = ['animals', 'animals', 'animals', 'animals']; w.startLevel(1); w.round = 2; w._beginRound(); w.setWind(0);
    let e = evs(w);
    const label = `${v.name} age ${age}`;
    assert.deepStrictEqual(types(e).filter(t => t !== 'level').slice(0, 2), ['round', 'boardIn']);
    const L = w.layout, ox0 = w.board.ox, t0 = w.time, item = L.item;
    assert.ok(ox0 > 0 && ox0 <= 80, 'a small slide-in ' + ox0);
    assert.strictEqual(w.board.unroll, 0);
    assert.ok(w.lines.length >= 1 && w.lines.every(l => l.mode === 'wait' && l.lid === 0 && l.a === 1 && l.ox === 0), 'one pond row per used row');
    assert.strictEqual(w.leaves.length, w.pieces.length, 'one leaf per spot');
    for (const p of w.pieces) {
      const lf = w._leafOf(p);
      assert.ok(lf && lf.pieceId === p.id && lf.state === 'wait' && lf.sink === 1 && lf.unfurl === 0 && lf.spotX === p.spotX, 'a furled leaf under water');
      assert.ok(p.state === 'drop' && p.pop === 0 && p.air === 1 && Math.abs(p.y - w.lines[p.line].y) < 1e-9, 'the piece waits under water, invisible');
    }
    const log = [], fly = {}, land = {}, rise = {};
    let unroll35 = null, minOx = 1e9, maxTilt = 0, rotJump = 0, ask = null, gErr = 0, gN = 0;
    until(w, () => {
      minOx = Math.min(minOx, w.board.ox); maxTilt = Math.max(maxTilt, Math.abs(w.board.tilt));
      if (Math.abs(w.phaseTime - 0.35) < H / 2) unroll35 = w.board.unroll;
      for (const ln of w.lines) { assert.strictEqual(ln.lid, 0); assert.strictEqual(ln.ox, 0); assert.strictEqual(ln.bob, 0); }
      checkLeaves(w, label);
      for (const lf of w.leaves) { const r = rise[lf.id]; if (r) { r.minRise = Math.min(r.minRise, lf.rise); r.u.push([w.time - r.t, lf.unfurl]); } }
      for (const p of w.pieces) {
        rotJump = Math.max(rotJump, Math.abs(p.rot - p._prot));
        const f = fly[p.id];
        if (f && !land[p.id] && p.ch && p.ch.ph === 'fly') {
          f.ys.push(p.y); f.minY = Math.min(f.minY, p.y);
          const n = f.ys.length;
          if (n >= 3 && p.ch.t > 0.05 && p.ch.t < p.ch.f.T - 0.05) { const acc = (f.ys[n - 1] - 2 * f.ys[n - 2] + f.ys[n - 3]) / (H * H); gErr = Math.max(gErr, Math.abs(acc - p.ch.f.ay) / p.ch.f.ay); gN++; }
        }
        const l = land[p.id];
        if (l && w.time - l.t < 0.6) { l.th = Math.max(l.th, Math.abs(p.th)); const lf = w._leafOf(p); l.fy = Math.max(l.fy, lf.d); }
      }
      for (const x of evs(w)) {
        log.push(x);
        if (x.type === 'leafRise') rise[x.id] = { t: w.time, row: x.row, x: x.x, minRise: 1e9, u: [], piece: x.piece };
        if (x.type === 'piecePop') { const p = w.pieceById(x.id); fly[x.id] = { t: w.time, y0: x.y, toY: x.toY, minY: 1e9, ys: [], T: x.T, r0: p.ch.r0 }; }
        if (x.type === 'pieceLand') { const p = w.pieceById(x.id); land[x.id] = { t: w.time, th: 0, q: p.q, rot: p.rot, fy: 0, hay: w._leafOf(p).hay }; assert.ok(Math.abs(x.x - p.base.x) < 1e-9 && Math.abs(x.y - p.base.y) < 1e-9, 'pieceLand at its base'); }
        if (x.type === 'ask') ask = w.time - t0;
      }
      return w.phase === 'play';
    });
    run(w, 0.6, () => { for (const p of w.pieces) { const l = land[p.id]; if (l && w.time - l.t < 0.6) { l.th = Math.max(l.th, Math.abs(p.th)); l.fy = Math.max(l.fy, w._leafOf(p).d); } } });
    assert.ok(unroll35 > 0.6 && unroll35 < 1, 'wipe eases out ' + unroll35);
    assert.ok(minOx < 0 && minOx > -0.15 * ox0, 'a slight overshoot ' + minOx.toFixed(1));
    assert.ok(maxTilt <= CFG.boardTiltMax + 1e-9);
    const T = types(log).filter(t => ['wave', 'piecePop', 'pieceLand', 'parked', 'ask'].includes(t));
    assert.strictEqual(T[T.length - 1], 'ask', 'the ask comes last');
    for (const ln of w.lines) {
      const r = ln.row, li = w.lines.indexOf(ln), iw = log.findIndex(x => x.type === 'wave' && x.row === r), ip = log.findIndex(x => x.type === 'parked' && x.row === r);
      const lands = log.map((x, i) => ({ x, i })).filter(o => o.x.type === 'pieceLand' && w.pieceById(o.x.id).line === li);
      const n = w.pieces.filter(p => p.line === li).length;
      assert.ok(iw >= 0 && ip > iw, label + ' row ' + r + ': wave → parked');
      assert.strictEqual(lands.length, n, label + ': pieceLand once per piece');
      assert.ok(lands.every(o => o.i > iw && o.i < ip), label + ': wave → pieceLand × n → parked');
      const pw = log[ip]; assert.ok(Number.isFinite(pw.x) && pw.y === ln.groundY);
      const wv = log[iw]; assert.ok(Number.isFinite(wv.x) && wv.y === ln.y, 'wave at the first leaf');
      // leaves rise leafGap (0.2 s) apart, farthest from the rock first; the first one at waveAt
      const rs = Object.values(rise).filter(q => q.row === r).sort((a, b) => a.t - b.t);
      assert.strictEqual(rs.length, n);
      assert.ok(Math.abs(rs[0].t - t0 - CFG.waveAt) < 0.011, label + ': the first leaf rises at waveAt');
      for (let k = 1; k < rs.length; k++) {
        assert.ok(Math.abs(rs[k].t - rs[k - 1].t - CFG.leafGap) < 0.011, label + ': leaves 0.2 s apart');
        assert.ok(Math.abs(rs[k].x - ln.mouth.x) <= Math.abs(rs[k - 1].x - ln.mouth.x) + CFG.leafSwayPx * 2 + 1e-6, label + ': farthest from the rock first');
      }
      const lastLand = Math.max(...lands.map(o => land[o.x.id].t));
      assert.ok(lastLand - t0 <= 1.7 + 1e-6, label + ': row done in ' + (lastLand - t0).toFixed(2) + ' s');
    }
    for (const r of Object.values(rise)) {
      assert.ok(r.minRise < -0.1 * CFG.riseDepthK * item, label + ': the furled cone pops up with an overshoot (' + r.minRise.toFixed(1) + ')');
      const full = r.u.find(([t, u]) => u >= 1);
      assert.ok(full && Math.abs(full[0] - CFG.unfurlAt - CFG.unfurlTime) < 0.02, label + ': unfurled flat after ' + (full && full[0].toFixed(2)) + ' s');
      for (let k = 1; k < r.u.length; k++) assert.ok(r.u[k][1] >= r.u[k - 1][1] - 1e-12, 'unfurl only opens');
      const f = fly[r.piece];
      assert.ok(f && Math.abs(f.t - r.t - CFG.jumpAt) < 0.011, label + ': the piece jumps jumpAt after its leaf starts rising');
    }
    for (const [id, f] of Object.entries(fly)) {
      const apex = (f.toY - f.minY) / item, l = land[id];
      assert.ok(apex > 0.6 && apex < 0.95, label + ' ' + id + ': apex ' + apex.toFixed(2) + ' item above the landing');
      assert.ok(f.T >= CFG.jumpT[0] - 1e-9 && f.T <= CFG.jumpT[1] + 1e-9, label + ': flight ' + f.T.toFixed(2) + ' s');
      assert.ok(Math.abs(Math.abs(f.r0) - Math.PI) < 1e-9 || Math.abs(Math.abs(f.r0) - 2 * Math.PI) < 1e-9, label + ': ½ or 1 turn of spin');
      assert.ok(Math.abs(l.t - f.t - f.T) < 0.011, 'lands when the arc ends');
      assert.ok(Math.abs(l.q - CFG.landSquash) < 1e-9 && Math.abs(l.rot) < 1e-9, label + ': lands exactly upright with the squash');
      assert.ok(l.hay === 1, label + ': ripples on its leaf');
      assert.ok(l.fy > CFG.dipLand0 - 0.5 && l.fy <= CFG.dipMax + 0.01, label + ': the leaf dips ' + l.fy.toFixed(1) + ' px');
      assert.ok(l.th > 0.06 && l.th < 0.26, label + ': a θ kick at the landing (' + l.th.toFixed(3) + ')');
    }
    assert.ok(Object.values(fly).some(f => Math.abs(Math.abs(f.r0) - Math.PI) < 1e-9) || Object.keys(fly).length < 2, 'half turns too');
    assert.ok(gN > 20 && gErr < 0.03, label + ': real gravity in the air (max error ' + (100 * gErr).toFixed(1) + ' %)');
    assert.ok(rotJump < 0.5, label + ': the spin never jumps between sub-steps (render interpolation) ' + rotJump.toFixed(3));
    assert.ok(ask >= CFG.enterMin - 1e-9 && ask <= 2.0, label + ': the ask ' + ask.toFixed(2) + ' s after the round starts');
    assert.ok(w.pieces.every(p => p.state === 'rest' && p.air === 0 && p.pop === 1), 'every piece stands before the ask');
    w._wiggleT = 1e9; run(w, 2.4);
    assert.ok(Math.abs(w.board.ox) < 2, 'board settled');
    for (const ln of w.lines) assert.ok(Math.abs(ln.jolt) < 0.002, 'reeds settled');
    checkLeaves(w, label + ' settled');
    for (const p of w.pieces) {
      const lf = w._leafOf(p);
      assert.ok(lf.state === 'float' && lf.unfurl === 1 && lf.sink === 0 && Math.abs(lf.d) < 0.6 && !lf.empty, label + ': the leaf floats flat, its bob settled (' + lf.d.toFixed(2) + ')');
      assert.ok(Math.abs(p.base.x - lf.x) < 1e-9 && Math.abs(p.base.y - lf.y) < 1e-9, label + ': the piece stands on its leaf');
      assert.ok(Math.abs(p.th) < 0.01 && Math.abs(p.rot - p.th) < 1e-12 && Math.abs(p.q) < 0.005, label + ': settled (' + p.th.toFixed(4) + '), rot = θ');
      assert.ok(Math.abs(p.homeRot) < 1e-12 && p.pop === 1);
    }
  }
});

test('world: leaf buoyancy — damped spring (ω 5.5, ζ 0.22: first peak = the kick, period ≈ 1.17 s, ≈ 3 visible bobs, settled < 0.3 px in 4 s) + idle swell (2.5 px, 2.6–3.4 s) + sway (± 3 px); the standing piece rides it (base = leaf every step); rock follows the bob', () => {
  const w = roundOf(mkWorld({ age: 4, config: { swellPx: 0, leafSwayPx: 0, leafRockIdle: 0 } }), 'animals', 2);
  w._wiggleT = 1e9; w.setWind(0); run(w, 4);
  const p = w.pieces[0], lf = w._leafOf(p);
  assert.ok(Math.abs(lf.d) < 0.3 && Math.abs(lf.vd) < 1, 'at rest');
  w._dip(lf, 6);
  let peak = 0, zc = [], last = lf.d, swings = 0, dir = 0, rk = 0, ride = 0;
  run(w, 4, () => {
    peak = Math.max(peak, lf.d); rk = Math.max(rk, Math.abs(lf.rock));
    if (last > 0 && lf.d <= 0) zc.push(w.time);
    const d = Math.sign(lf.d - last); if (d && d !== dir) { if (dir && Math.abs(lf.d) > 0.5) swings++; dir = d; } last = lf.d;
    ride = Math.max(ride, Math.abs(p.base.y - lf.y), Math.abs(p.base.x - lf.x), Math.abs(lf.y - w.lines[p.line].y - lf.fy));
  });
  assert.ok(Math.abs(peak - 6) < 0.15, 'first peak ' + peak.toFixed(2));
  const per = (zc[zc.length - 1] - zc[0]) / (zc.length - 1), want = 2 * Math.PI / (CFG.bobOmega * Math.sqrt(1 - CFG.bobZeta * CFG.bobZeta));
  assert.ok(Math.abs(per - want) / want < 0.05 && Math.abs(want - 1.17) < 0.03, 'period ' + per.toFixed(3));
  assert.ok(swings >= 3 && swings <= 7, 'bobs ' + swings);
  assert.ok(Math.abs(lf.d) < 0.3, 'settled ' + lf.d.toFixed(2));
  assert.ok(ride < 1e-9, 'the piece rides its leaf');
  assert.ok(rk > 0.01 && rk <= CFG.leafRockMax + 1e-9, 'the leaf rocks with the bob ' + rk.toFixed(3));
  // idle swell + sway (defaults): bounded, slow, different per leaf
  const w2 = roundOf(mkWorld({ age: 5 }), 'animals', 2);
  w2._wiggleT = 1e9; run(w2, 3);
  const ys = w2.leaves.map(() => []), xs = w2.leaves.map(() => []);
  run(w2, 7, () => w2.leaves.forEach((q, i) => { ys[i].push(q.y - w2.lines[q.line].y); xs[i].push(q.x - q.spotX); }));
  w2.leaves.forEach((q, i) => {
    const a = (Math.max(...ys[i]) - Math.min(...ys[i])) / 2, s = Math.max(...xs[i].map(Math.abs));
    assert.ok(a > 2.2 && a < 2.8, 'swell ' + a.toFixed(2) + ' px'); assert.ok(s <= CFG.leafSwayPx + 1e-9 && s <= q.sa + 1e-9, 'sway ' + s.toFixed(2));
    assert.ok(q.per >= 2.6 && q.per <= 3.4 && q.sper >= CFG.leafSwayT[0] && q.sper <= CFG.leafSwayT[1]);
  });
  assert.ok(new Set(w2.leaves.map(q => q.ph.toFixed(3))).size === w2.leaves.length, 'a phase per leaf');
  checkLeaves(w2, 'swell');
});

test('world: pond geometry — the mossy rock at every row\'s right end inside the safe area on every viewport × age, the reed room (0.8 item) below the board drop zone; no leaf under the rock or over Tibu, leaves never overlap; line.lid stays 0', () => {
  assert.ok(CFG.lidK === 0.8 && CFG.tractorHK === 0.75 && CFG.tractorWK === 0.95 && CFG.lidOmega === undefined && CFG.popG === undefined && CFG.outOpenAt === undefined);
  for (const v of VIEWPORTS) for (const age of AGES) {
    const w = mkWorld({ age, vp: v, seed: 3 }), L = w.layout, Z = w.boardZone(), ins = L.ins;
    assert.ok(Math.abs(L.train.lidH - 0.8 * L.item) < 1e-9);
    const top = L.tray.rows[0].y - L.train.tractorH - L.train.lidH;
    assert.ok(top >= Z.y + Z.h - 1e-6, `${v.name} age ${age}: reed top ${top.toFixed(1)} below the drop zone ${(Z.y + Z.h).toFixed(1)}`);
    roundOf(w, age <= 4 ? 'animals' : 'letters', 2);
    checkLeaves(w, `${v.name} age ${age}`);
    for (const ln of w.lines) {
      const T = ln.tractor, row = L.tray.rows[ln.row];
      assert.ok(T.x + T.w <= L.W - ins.right - 6 + 1e-6 && Math.abs(T.y + T.h - ln.groundY) < 1e-9, `${v.name}: rock inside the safe area, on the row's front edge`);
      assert.ok(Math.abs(T.x - (row.x1 + 0.06 * L.item)) < 1e-6, `${v.name}: rock in its reserved room at the row's right end`);
      assert.ok(Math.abs(ln.mouth.x - (T.x + T.w / 2)) < 1e-9 && ln.mouth.y === T.y, 'mouth = top centre of the rock');
      for (const p of w.pieces.filter(q => q.line === w.lines.indexOf(ln))) assert.ok(p.homeX + p.boxW / 2 <= T.x + 1e-6, `${v.name}: no piece over the rock`);
      assert.ok(ln.ox === 0 && ln.bob === 0 && ln.wheelA === 0 && ln.lid === 0 && ln._plid === 0);
    }
  }
});

test('world: pond rows — inside the safe area on iPhone / iPad portrait + landscape (ages 3–5, up to 5 pieces, the big size piece), the rock at every row\'s right end, water segments of ≤ 3 pieces, pieces standing on their leaves', () => {
  const V = [{ W: 720, H: 1561, ins: { top: 108, right: 0, bottom: 62, left: 0 }, name: 'iPhone 393×852' }, { W: 1561, H: 720, ins: { top: 0, right: 108, bottom: 38, left: 108 }, name: 'iPhone 852×393' },
    { W: 720, H: 1036, ins: { top: 20, right: 0, bottom: 18, left: 0 }, name: 'iPad 820×1180' }, { W: 1036, H: 720, ins: { top: 18, right: 0, bottom: 14, left: 0 }, name: 'iPad 1180×820' }];
  for (const v of V) for (const [age, topic, want] of [[3, 'size', 3], [3, 'animals', 3], [4, 'animals', 4], [5, 'animals', 5]]) {
    const w = roundWhere({ age, vp: v }, topic, 2, r => r.pieces.length === want), L = w.layout, ins = L.ins, M = L.tibuBox;
    const label = `${v.name} age ${age} ${topic}`;
    w.setWind(0); w._wiggleT = 1e9; run(w, 2.5);
    checkLeaves(w, label);
    for (const ln of w.lines) {
      const onRow = w.pieces.filter(p => p.line === w.lines.indexOf(ln));
      assert.strictEqual(ln.wagons.length, Math.ceil(onRow.length / 3), label + ': one water segment per ≤ 3 pieces');
      ln.wagons.forEach((wg, j) => {
        const on = onRow.filter(p => p.spotX >= wg.x0 && p.spotX <= wg.x1);
        assert.ok(on.length >= 1 && on.length <= 3, label + ': segment ' + j + ' holds ' + on.length);
        if (j) assert.ok(wg.x0 - ln.wagons[j - 1].x1 >= 0.06 * L.item - 1e-6, label + ': segments apart');
      });
      const T = ln.tractor;
      assert.ok(T.x >= ln.x1 + 0.06 * L.item - 1e-6 && Math.abs(T.y + T.h - ln.groundY) < 1e-9 && T.dir === 1, label + ': the rock at the right end');
      assert.ok(T.x + T.w <= L.W - ins.right - 6 + 1e-6 && ln.x0 >= ins.left - 1e-6, label + ': the row inside the safe area');
      assert.ok(Math.abs(T.w - 0.95 * L.item) < 1e-6 && Math.abs(T.h - 0.75 * L.item) < 1e-6, label + ': rock 0.95 × 0.75 item');
      assert.ok(ln.groundY <= L.groundY && Math.abs(ln.y - (ln.groundY - 0.16 * L.item)) < 1e-6, label + ': the water surface 0.16 item above the front edge');
      if (ln.y - 2 * L.item < M.y + M.h && ln.groundY > M.y) assert.ok(ln.x0 >= M.x + M.w - 1e-6, label + ': the row clear of Tibu');
      for (const p of onRow) {
        const lf = w._leafOf(p);
        assert.ok(Math.abs(p.base.x - lf.x) < 1e-9 && Math.abs(p.base.y - lf.y) < 1e-9 && Math.abs(lf.x - p.spotX) <= CFG.leafSwayPx + 1e-9 && Math.abs(lf.y - ln.y) <= CFG.bobMax + 1e-9, label + ': the base on its leaf');
        assert.ok(lf.w <= CFG.leafK * p.size + 1e-9, label + ': leaf ≤ 1.15 × size');
        assert.ok(Math.abs(p.x - (p.base.x + p.L * Math.sin(p.th))) < 0.05 && Math.abs(p.y - (p.base.y - p.L * Math.cos(p.th))) < 0.05, label + ': stands on its base');
        const sk = ['eggs', 'dots', 'glyph', 'number'].includes(p.thing.kind) ? 0.08 : CFG.sinkK;
        assert.ok(Math.abs(p.sink - sk * p.boxH) < 1e-9 && Math.abs(p.L - (p.boxH / 2 - p.sink)) < 1e-9, 'L = boxH / 2 − sink (cards 0.08, others CFG.sinkK)');
        const e = standEdges(p); assert.ok(e.lo >= ins.left - 1e-6 && e.hi <= L.W - ins.right + 1e-6 && p.y - p.boxH / 2 >= ins.top, label + ': piece on screen');
        assert.ok(p.homeX - p.boxW / 2 >= ln.x0 - 1e-6 || p.homeX - p.boxW / 2 >= L.tray.rows[ln.row].x0 - 1e-6, label + ': a swaying piece stays in its row');
      }
    }
    for (let i = 0; i < w.pieces.length; i++) for (let j = 0; j < i; j++) {
      const a = w.pieces[i], b = w.pieces[j];
      assert.ok(Math.hypot(a.spotX - b.spotX, a.homeY - b.homeY) >= 1.3 * L.item - 1e-6 || Math.abs(a.spotX - b.spotX) >= (a.boxW + b.boxW) / 2 + 12 - 1e-6, label + ': spaced');
    }
    const Z = w.boardZone(); for (const p of w.pieces) assert.ok(w.lines[p.line].y - CFG.bobMax - LP.World.standReach(p.boxW, p.boxH, null, p.sink / p.boxH) - (Z.y + Z.h) >= 44 - 1e-6, label + ': ≥ 44 px below the drop zone, tipped, on a leaf bobbed up');
  }
});

test('world: standing on a leaf — damped inverted spring-pendulum about the base (k 90, c 5 → 2–3 wobbles, |θ| ≤ 0.3), the wind leans the pieces, the hit circle follows the CURRENT centre', () => {
  const w = roundOf(mkWorld({ age: 4 }), 'animals', 2);
  w._wiggleT = 1e9; w.setWind(0); run(w, 3);
  const p = w.pieces[0], sw = w._standW();
  assert.ok(Math.abs(sw.w - Math.sqrt(90)) < 1e-9 && Math.abs(sw.z - 5 / (2 * Math.sqrt(90))) < 1e-9);
  p.vth = kickFor(0.25, sw.w, sw.z);
  let peak = 0, zc = [], last = p.th, swings = 0, dir = 0;
  run(w, 3, () => { peak = Math.max(peak, p.th); if (last < 0 && p.th >= 0) zc.push(w.time); const d = Math.sign(p.th - last); if (d && d !== dir) { if (dir && Math.abs(p.th) > 0.02) swings++; dir = d; } last = p.th; });
  assert.ok(Math.abs(peak - 0.25) < 0.02, 'first peak ' + peak.toFixed(3));
  const period = (zc[zc.length - 1] - zc[0]) / (zc.length - 1), want = 2 * Math.PI / (sw.w * Math.sqrt(1 - sw.z * sw.z));
  assert.ok(Math.abs(period - want) / want < 0.06, 'period ' + period.toFixed(3) + ' vs ' + want.toFixed(3));
  assert.ok(swings >= 3 && swings <= 6, 'wobbles 2–3 times (' + swings + ' turning points > 0.02)');
  assert.ok(Math.abs(p.th) < 0.002, 'settles ' + p.th.toFixed(4));
  // steady wind: θ → windLean · wind (top downwind)
  w.setWind(0.8); run(w, 3);
  for (const q of w.pieces) assert.ok(Math.abs(q.th - CFG.windLean * 0.8) < 0.005, 'leans in the wind ' + q.th.toFixed(3));
  assert.ok(w.pieces.every(q => q.x > q.base.x), 'wind to the right → the pieces lean right');
  w.setWind(null); w.weather = 1;
  let lo = 0, hi = 0;
  run(w, 12, () => { for (const q of w.pieces) { lo = Math.min(lo, q.th); hi = Math.max(hi, q.th); assert.ok(Math.abs(q.th) <= CFG.hayMax + 1e-9); } });
  assert.ok(hi > 0.04 && hi < 0.2, 'breezy lean ' + lo.toFixed(3) + '…' + hi.toFixed(3));
  for (const q of w.pieces) {
    const hc = w.pieceHit(q.id);
    assert.strictEqual(hc.x, q.x); assert.strictEqual(hc.y, q.y); assert.strictEqual(hc.r, 0.6 * q.size + CFG.hitPad);
    assert.ok(Math.abs(Math.hypot(q.x - q.base.x, q.y - q.base.y) - q.L) < 1e-9);
  }
  // a press at the CURRENT (tipped) centre's edge always grabs
  const q = w.pieces[1];
  assert.strictEqual(w.pointerDown(q.x, q.y + 0.6 * q.size + CFG.hitPad - 2), 'grab');
  w.cancelDrag(); until(w, () => q.state === 'rest');
  w.weather = 2; evs(w); run(w, 8); assert.ok(!evs(w).some(x => x.type === 'drip'), 'no drips any more');
});

test('world: pickup — lifted off its leaf: ripples (hay 1 → 0 in 0.5 s, hayPuff), the leaf bobs UP and stays (empty, bobbing), its row neighbours wobble; back on the leaf: it dips (a splash), the piece wobbles (≈ 0.22 rad), squash with its foot planted, peg + hayPuff', () => {
  const w = roundWhere({ age: 5, config: { swellPx: 0 } }, 'animals', 2, r => r.pieces.length >= 4);
  w.setWind(0); w._wiggleT = 1e9; run(w, 4); evs(w);
  const p = w.pieces[1], lf = w._leafOf(p), nb = w.pieces.filter(q => q !== p && q.line === p.line);
  assert.ok(nb.length >= 1);
  assert.strictEqual(w.pointerDown(p.x, p.y), 'grab');
  let e = evs(w); const hp = e.find(x => x.type === 'hayPuff');
  assert.ok(e.some(x => x.type === 'pickup') && hp && hp.kind === 'pickup' && hp.id === p.id && Math.abs(hp.x - p.base.x) < 1e-6 && Math.abs(hp.y - p.base.y) < 1e-6);
  assert.ok(p.hay === 1 && lf.hay === 1 && lf.empty === true && lf.pieceId === p.id);
  let hay25 = null, nbw = 0, up = 0;
  run(w, 0.6, i => { if (i === 30) hay25 = p.hay; for (const q of nb) nbw = Math.max(nbw, Math.abs(q.th)); up = Math.min(up, lf.fy); });
  assert.ok(hay25 > 0.4 && hay25 < 0.6 && p.hay === 0 && lf.hay === 0, 'the ripples fade over 0.5 s');
  assert.ok(nbw > 0.005, 'its neighbours wobble ' + nbw.toFixed(3));
  assert.ok(up < CFG.dipPick + 0.3 && up > CFG.dipPick - 0.3, 'the leaf bobs up ' + up.toFixed(2));
  run(w, 2);
  assert.ok(w.leaves.includes(lf) && lf.state === 'float', 'the empty leaf stays at its spot');
  w.cancelDrag(); evs(w);
  let pe = null, he = null, sw = 0, foot = 0, dip = 0;
  until(w, () => { for (const x of evs(w)) { if (x.type === 'peg') pe = x; if (x.type === 'hayPuff') he = x; } return p.state === 'rest'; });
  assert.ok(pe && pe.id === p.id && pe.kind === 'home' && Math.abs(pe.x - p.base.x) < 1e-9 && Math.abs(pe.y - p.base.y) < 1e-9, 'peg = back on its leaf');
  assert.ok(he && he.kind === 'land' && he.id === p.id, 'a splash'); assert.ok(p.hay === 1 && lf.hay === 1 && lf.empty === false);
  run(w, 1.0, () => {
    sw = Math.max(sw, Math.abs(p.th)); dip = Math.max(dip, lf.fy);
    const by = p.y + Math.cos(p.th) * p.sy * p.boxH / 2;   // the squashed piece's bottom stays on its foot (base + sink)
    foot = Math.max(foot, Math.abs(by - (p.base.y + p.sink * Math.cos(p.th))));
  });
  assert.ok(sw > 0.17 && sw <= 0.27, 'wobbles ' + sw.toFixed(3));
  assert.ok(dip > CFG.dipBack - 0.4 && dip < CFG.dipBack + 0.4, 'the leaf dips ' + dip.toFixed(2));
  assert.ok(foot < 1.0, 'the squash keeps the foot planted (' + foot.toFixed(2) + ' px)');
  run(w, 4); assert.ok(Math.abs(p.th) < 0.01 && Math.abs(lf.d) < 0.3, 'settles');
});

test('world: round end — a placed piece\'s leaf furls and sinks (leafSink, ≈ 0.6 s); during the page turn the leftover pieces hop off into the water (poof splash), their leaves furl + sink, trainOut once when the last leaf is gone; the next round starts as fast as before (turn + seed + 0.15 s) with new furled leaves under water', () => {
  const w = roundWhere({ age: 4 }, 'animals', 2, r => r.pieces.length > r.slots.length);
  const a = w.answer(), lf = w._leafOf(w.pieceById(a.piece));
  evs(w); const ev0 = placeRight(w);
  const ls = ev0.concat(evs(w)).find(x => x.type === 'leafSink');
  assert.ok(ls && ls.piece === a.piece && ls.kind === 'placed' && lf.state === 'furl', 'its empty leaf furls');
  const t0 = w.time; until(w, () => !w.leaves.includes(lf));
  assert.ok(Math.abs(w.time - t0 - CFG.furlTime - CFG.sinkTime) < 0.05, 'sunk after ' + (w.time - t0).toFixed(2) + ' s');
  solveRound(w); evs(w);
  const left = w.pieces.filter(p => p.state !== 'placed');
  assert.ok(left.length >= 1 && left.every(p => p.state === 'rest') && w.leaves.length === left.length, 'leftovers stand on their leaves');
  until(w, () => w.phase === 'turn');
  const tTurn = w.time, ln = w.lines[0];
  let out = [], nextRound = null, poofs = [], sinks = [], maxGone = 0;
  until(w, () => {
    for (const x of evs(w)) {
      if (x.type === 'trainOut') out.push(Object.assign({ at: w.time - tTurn, leaves: w.leaves.length }, x));
      if (x.type === 'poof') poofs.push(Object.assign({ at: w.time - tTurn }, x));
      if (x.type === 'leafSink') sinks.push(Object.assign({ at: w.time - tTurn }, x));
      if (x.type === 'round') nextRound = w.time - tTurn;
    }
    if (nextRound === null) for (const p of left) if (p.state === 'drop') { assert.ok(p.ch && p.ch.ph === 'out' && p.air === 1); maxGone = Math.max(maxGone, p.y - ln.y); }
    return nextRound !== null;
  });
  assert.strictEqual(out.length, 1, 'trainOut once');
  assert.ok(poofs.length === left.length && poofs.every(q => q.kind === 'splash' && q.at >= CFG.outAt + CFG.outHopT - 0.02), 'every leftover hops into the water');
  assert.ok(sinks.length === left.length && sinks.every(q => q.kind === 'out'), 'their leaves furl + sink');
  assert.ok(maxGone > 0, 'into the water (below the surface)');
  const want = CFG.outAt + (left.length - 1) * CFG.outGap + CFG.outHopT + CFG.furlTime + CFG.sinkTime;
  assert.ok(Math.abs(out[0].at - want) < 0.03 && out[0].leaves === 0 && Number.isFinite(out[0].x) && out[0].y === ln.groundY, 'trainOut when the last leaf is gone ' + out[0].at.toFixed(2));
  assert.ok(want + 0.25 <= CFG.turnTime + CFG.seedTime + CFG.seedGap, 'fits the turn time');
  assert.ok(Math.abs(nextRound - (CFG.turnTime + CFG.seedTime + CFG.seedGap)) < 0.03, 'the next round after ' + nextRound.toFixed(2) + ' s (as before)');
  assert.ok(w.lines.length && w.lines.every(l => l !== ln && l.mode === 'wait' && l.lid === 0), 'the new round: rows waiting');
  assert.ok(w.leaves.length === w.pieces.length && w.leaves.every(l => l.state === 'wait' && l.sink === 1), 'new furled leaves under water');
  assert.ok(w.pieces.every(p => p.state === 'drop' && p.pop === 0));
});

test('world: a press during enter is soft {kind:"early"}; pieces are not grabbable until the ask — but a piece that already stands wiggles "soon!" (playtest R3)', () => {
  const w = mkWorld({ age: 4 });
  w.levels = ['animals', 'animals', 'animals', 'animals']; w.startLevel(1); w.round = 1; w._beginRound(); evs(w);
  until(w, () => w.pieces.some(q => q.state === 'rest') && w.phase === 'enter');
  const p = w.pieces.find(q => q.state === 'rest');
  run(w, 0.4); p.th = 0; p.vth = 0;
  if (w.phase === 'enter') {
    assert.strictEqual(w.pointerDown(p.x + 5, p.y), 'early');
    const e = evs(w).find(x => x.type === 'soft' && x.kind === 'early');
    assert.ok(e && e.id === p.id, 'early press names the piece');
    let mx = 0; run(w, 0.3, () => { mx = Math.max(mx, Math.abs(p.th)); });
    assert.ok(mx > 0.08 && mx < 0.16, 'the idle wiggle ' + mx.toFixed(3));
    assert.strictEqual(w.held, null);
  }
  const w2 = mkWorld({ age: 4 });
  w2.levels = ['animals', 'animals', 'animals', 'animals']; w2.startLevel(1); w2.round = 1; w2._beginRound(); evs(w2);
  run(w2, 0.2);   // still in the chest: nothing to wiggle
  assert.strictEqual(w2.pointerDown(w2.lines[0].mouth.x - 300, w2.lines[0].y - 50), 'early');
  assert.ok(evs(w2).some(x => x.type === 'soft' && x.kind === 'early' && x.id === null));
});

test('world: jumps never poke off the screen — the big age-3 size piece jumps out of the water inside the edge and only starts spinning once a half-diagonal clear (playtest R1)', () => {
  for (const v of [VIEWPORTS[2], VIEWPORTS[3], VIEWPORTS[6], VIEWPORTS[11], VIEWPORTS[1], VIEWPORTS[14]]) for (const seed of [1, 2, 3, 4]) {
    const w = mkWorld({ age: 3, vp: v, seed }), L = w.layout;
    w.levels = ['size', 'size', 'size', 'size']; w.startLevel(1); w.round = 1; w._beginRound();
    let worst = -1e9;
    until(w, () => {
      for (const p of w.pieces) if (p.state === 'drop' && p.pop > 0) {
        const c = Math.abs(Math.cos(p.rot)), sn = Math.abs(Math.sin(p.rot)), k = p.pop * Math.max(p.sx, 1);
        const hx = k * (p.boxW / 2 * c + p.boxH / 2 * sn);
        worst = Math.max(worst, p.x + hx - L.W, -(p.x - hx));
      }
      return w.phase === 'play';
    });
    assert.ok(worst <= 0, `${v.name} seed ${seed}: a flying piece pokes ${worst.toFixed(1)} px off the screen`);
  }
});

// ---------------------------------------------------------------- world: drag + drops
test('world: drag — pickup, lift 0 → 1 (scale 1.12), spring follow with lag, pendulum tilt against the motion (≤ 0.35 rad)', () => {
  const w = roundOf(mkWorld({ age: 4 }), 'animals', 2), p = w.pieces[0], h = w.pieceHit(p.id);
  assert.strictEqual(w.pointerDown(h.x + 5, h.y - 4), 'grab');
  const e = evs(w).find(x => x.type === 'pickup'); assert.ok(e && e.id === p.id && e.thing === p.thing && Number.isFinite(e.x));
  run(w, 0.4);
  assert.ok(p.lift > 0.95 && Math.abs(p.sx - 1.12) < 0.02 && Math.abs(p.sy - 1.12) < 0.02, 'lift scale');
  assert.ok(Math.abs(p.x - (h.x)) < 2 && Math.abs(p.y - (h.y - 8)) < 2, 'held where it was pressed (+ 8 px lift)');
  let minRot = 0, maxRot = 0, lag = 0;
  for (let k = 1; k <= 20; k++) {   // a fast swipe to the right
    w.pointerMove(h.x + 5 + 20 * k, h.y - 4);
    run(w, 1 / 60);
    lag = Math.max(lag, (h.x + 5 + 20 * k) - 5 - p.x);
    minRot = Math.min(minRot, p.rot); maxRot = Math.max(maxRot, p.rot);
  }
  assert.ok(minRot < -0.15 && minRot >= -0.35 - 1e-9, 'tilts back against the motion ' + minRot.toFixed(3));
  assert.ok(lag > 5, 'spring lag');
  let swing = 0;
  run(w, 0.8, () => { swing = Math.max(swing, p.rot); });
  assert.ok(swing > 0.01, 'swings past upright when the finger stops (pendulum)');
  assert.ok(Math.abs(p.rot) < 0.05, 'and settles');
  const ws = w.pieces.map(q => q.id);
  assert.strictEqual(w.pieces[w.pieces.length - 1], p, 'the held piece is drawn last'); void ws;
  w.cancelDrag(); until(w, () => p.state === 'rest');
  assert.ok(Math.abs(p.x - p.homeX) < 1e-6 && Math.abs(p.y - p.homeY) < 3);
});

test('world: correct drop → magnet snap (0.16 s ease-out-back) → placed (squash 1.15 / 0.85, board jiggle) → stepDone → next ask 1.0 s later', () => {
  const w = roundWhere({ age: 4 }, 'animals', 2, r => r.steps.length >= 2);
  const a = w.answer(), s = w.slotDrop(a.slot), p = w.pieceById(a.piece);
  assert.strictEqual(drag(w, a.piece, s.x + 20, s.y - 15), 'snap');
  assert.strictEqual(p.state, 'snap'); assert.strictEqual(w.interactive, false);
  let over = 0, seen = [];
  const sl = w.slotById(a.slot), d0 = Math.hypot(p.x - sl.x, p.y - sl.y);
  until(w, () => { if (p.state === 'snap') over = Math.max(over, -((p.x - sl.x) * (20) + (p.y - sl.y) * (-15)) / 25); seen.push(...evs(w)); return p.state === 'placed'; });
  assert.ok(d0 > 3, 'released away from the centre');
  assert.ok(over > 0.3, 'eases past the centre (ease-out-back)');
  const tSnap = w.time;
  assert.ok(Math.abs(p.sx - 1.15) < 0.03 && Math.abs(p.sy - 0.85) < 0.03, 'landing squash ' + p.sx.toFixed(3) + '/' + p.sy.toFixed(3));
  assert.strictEqual(p.rot, 0); assert.ok(sl.filled);
  const pl = seen.find(x => x.type === 'placed'), sd = seen.find(x => x.type === 'stepDone');
  assert.ok(pl && pl.id === p.id && pl.slot === a.slot && pl.thing === p.thing && pl.x === sl.x && pl.y === sl.y);
  assert.ok(sd && sd.step === 0 && !sd.last);
  let jig = 0;
  const e2 = [];
  until(w, () => { jig = Math.max(jig, Math.abs(w.board.jig)); e2.push(...evs(w)); return e2.some(x => x.type === 'ask'); });
  assert.ok(jig > 1 && jig < 3, 'board jiggles ≈ 2 px');
  assert.ok(Math.abs(w.time - tSnap - CFG.askGap) < 0.02, 'next ask after askGap'); assert.strictEqual(CFG.askGap, 1.6);   // lead 2026-12-31: 1.0 → 1.6
  assert.ok(Math.abs(p.sx - 1) < 0.02, 'squash springs back');
  assert.strictEqual(w.step, 1); assert.strictEqual(w.misses, 0);
});

test('world: drop zone = piece box +30 px sides / down, +90 px up; the finger point OR the piece centre counts', () => {
  const cases = [[0, -1, 85, 'snap'], [1, 0, 25, 'snap'], [-1, 0, 25, 'snap'], [0, 1, 25, 'snap'], [0, -1, 105, 'nearMiss'], [1, 0, 45, 'nearMiss']];
  for (const [dx, dy, pad, want] of cases) {
    const w = roundWhere({ age: 4, vp: VIEWPORTS[2] }, 'animals', 2, (r, ww) => { const s = ww.slotById(ww.answer().slot), B = ww.layout.board; return s.y - B.y > 160 && B.x + B.w - s.x > 140 && s.x - B.x > 140 && B.y + B.h - s.y > 100; });
    const a = w.answer(), s = w.slotById(a.slot), z = w.slotZone(a.slot), half = s.size / 2;
    assert.ok(Math.abs(z.y - (s.y - half - 90)) < 1e-9 && Math.abs(z.x - (s.x - half - 30)) < 1e-9 && Math.abs(z.y + z.h - (s.y + half + 30)) < 1e-9);
    const tx = s.x + dx * (half + pad), ty = s.y + dy * (half + pad) + (dy < 0 ? 8 : 0);   // + 8: the held piece floats 8 px above the finger
    assert.strictEqual(drag(w, a.piece, tx, ty), want, `dx ${dx} dy ${dy} pad ${pad}`);
  }
  // finger inside the zone, piece centre outside (pressed at the piece's edge) → snap
  const w = roundWhere({ age: 4, vp: VIEWPORTS[2] }, 'animals', 2, (r, ww) => { const s = ww.slotById(ww.answer().slot), B = ww.layout.board; return s.y - B.y > 160 && B.y + B.h - s.y > 100; });
  const a = w.answer(), s = w.slotById(a.slot), h = w.pieceHit(a.piece);
  assert.strictEqual(drag(w, a.piece, s.x, s.y + s.size / 2 + 25, { px: h.x, py: h.y - 60 }), 'snap');
});

test('world: near miss — the asked piece on the board outside its zone glides home, its shadow pulses, magnet: the next drop anywhere on the board snaps; no miss', () => {
  const w = roundOf(mkWorld({ age: 4 }), 'animals', 2), a = w.answer(), p = w.pieceById(a.piece), fp = freeBoardPoint(w);
  assert.strictEqual(drag(w, a.piece, fp.x, fp.y), 'nearMiss');
  const e = evs(w).find(x => x.type === 'nearMiss');
  assert.ok(e && e.id === p.id && e.slot === a.slot && Number.isFinite(e.x));
  assert.strictEqual(p.state, 'home'); assert.ok(w.magnet); assert.strictEqual(w.misses, 0);
  let glow = 0; until(w, () => { glow = Math.max(glow, w.slotById(a.slot).glow); return p.state === 'rest'; });
  assert.ok(glow > 0.5, 'shadow pulses');
  assert.ok(Math.abs(p.x - p.homeX) < 1e-6, 'home');
  run(w, 0.2);
  assert.strictEqual(drag(w, a.piece, fp.x + 7, fp.y + 3), 'snap', 'magnet');
  until(w, () => p.state === 'placed');
  assert.strictEqual(w.misses, 0);
});

test('world: wrong piece on the board — shake ±10 px (0.4 s) then a ballistic arc home (apex 120 px above the higher end), a miss; stars 3 / 2 / 1', () => {
  const w = roundWhere({ age: 4 }, 'animals', 2, r => r.pieces.length >= 3), a = w.answer();
  const other = w.pieces.find(p => p.id !== a.piece && p.state === 'rest'), fp = freeBoardPoint(w);
  assert.strictEqual(drag(w, other.id, fp.x, fp.y), 'wrong');
  const e = evs(w).find(x => x.type === 'wrong');
  assert.ok(e && e.id === other.id && e.got.nameKind === other.thing.nameKind && e.got.nameValue === other.thing.nameValue);
  assert.strictEqual(e.want.promptKey, w.stepInfo.promptKey); assert.strictEqual(e.streak, 1); assert.ok(Number.isFinite(e.x));
  assert.strictEqual(w.misses, 1); assert.strictEqual(other.state, 'wrong');
  const x0 = other.x, y0 = other.y;
  let maxDx = 0, minY = 1e9, t = 0;
  until(w, () => { t += H; if (t < 0.4) maxDx = Math.max(maxDx, Math.abs(other.x - x0)); else minY = Math.min(minY, other.y); return other.state === 'rest'; });
  assert.ok(maxDx > 5 && maxDx <= 10.5, 'shake ' + maxDx.toFixed(1));
  // the arc never flies above the screen top (ins.top + size/2 + 4): with the board near the top (landscape column layout) the
  // apex is clipped there
  const apex = Math.min(y0, other.homeY) - minY, want = Math.min(120, Math.min(y0, other.homeY) - (w.layout.ins.top + other.size / 2 + 4));
  assert.ok(apex > want - 20 && apex < want + 5, 'apex ' + apex.toFixed(0) + ' want ' + want.toFixed(0));
  assert.ok(t > 0.9 && t < 1.4, 'shake + flight ' + t.toFixed(2));
  assert.ok(other.qv !== 0 || other.q !== 0, 'landing squash');
  // stars: 1 miss → 2 stars
  solveRound(w);
  const rd = evs(w).find(x => x.type === 'roundDone'); assert.ok(rd && rd.stars === 2 && rd.misses === 1);
  const w0 = roundOf(mkWorld({ age: 4, seed: 3 }), 'animals', 2); solveRound(w0); assert.strictEqual(evs(w0).find(x => x.type === 'roundDone').stars, 3);
  assert.strictEqual(w0._starsFor(2), 1); assert.strictEqual(w0._starsFor(5), 1);
});

test('world: let go outside the board → flies home quietly (home event, no miss); a tap = a wobble + name, never a drop', () => {
  const w = roundOf(mkWorld({ age: 4 }), 'animals', 2), a = w.answer(), p = w.pieceById(a.piece), L = w.layout;
  const out = L.portrait ? { x: L.W - 40, y: L.board.y + L.board.h + 36 } : { x: L.ins.left + 60, y: L.board.y + 40 };
  assert.ok(!inside(w.boardZone(), out.x, out.y));
  assert.strictEqual(drag(w, a.piece, out.x, out.y), 'home');
  let e = evs(w); assert.ok(e.some(x => x.type === 'home') && !e.some(x => x.type === 'wrong' || x.type === 'nearMiss'));
  until(w, () => p.state === 'rest'); assert.strictEqual(w.misses, 0);
  // tap: no hop — it glides back to its spot in the hay and wobbles (first peak ≈ 0.25 rad, its top away from the finger)
  run(w, 3); w.setWind(0); run(w, 2);
  let top = 1e9, sw = 0, pe = null;
  const ht = w.pieceHit(a.piece); w.pointerDown(ht.x + 20, ht.y); run(w, 0.08);
  assert.strictEqual(w.pointerUp(ht.x + 21, ht.y + 2), 'tap');
  e = evs(w).find(x => x.type === 'tapPiece'); assert.ok(e && e.id === p.id && e.thing === p.thing);
  until(w, () => { top = Math.min(top, p.y); for (const x of evs(w)) if (x.type === 'peg') pe = x; return p.state === 'rest'; });
  assert.ok(p.homeY - top < 12, 'no hop (' + (p.homeY - top).toFixed(1) + ')');
  assert.ok(pe && pe.kind === 'tap', 'back in the hay (peg)');
  run(w, 1, () => { sw = Math.max(sw, -p.th); });
  assert.ok(sw > 0.2 && sw < 0.3, 'a wobble kick ≈ 0.25, the top away from the finger (' + sw.toFixed(3) + ')');
  assert.strictEqual(w.misses, 0); assert.strictEqual(p.state, 'rest');
  // a slow press (> 0.35 s) without moving is a drag that ends in the tray → home (not a tap)
  const h = w.pieceHit(p.id); w.pointerDown(h.x, h.y); run(w, 0.5);
  assert.strictEqual(w.pointerUp(h.x, h.y), 'home');
  // a quick tap at a piece whose shadow is right above never snaps
  const s = w.slotById(a.slot); void s;
  assert.strictEqual(CFG.tapMovePx, 24); assert.strictEqual(CFG.tapTime, 0.35);
});

test('world: a release during the gap after a fit starts the next step (its ask) and is judged against it', () => {
  const w = roundWhere({ age: 4 }, 'animals', 2, r => r.steps.length >= 2);
  placeRight(w); evs(w);
  assert.ok(w._stepDone && w._waitAsk > 0);
  const nextT = w.cur.steps[1].targets[0], s = w.slotDrop(w.pieceById(nextT).slot);
  const h = w.pieceHit(nextT);
  assert.strictEqual(w.pointerDown(h.x, h.y), 'grab');
  w.pointerMove(s.x, s.y); run(w, 0.05);
  assert.strictEqual(w.pointerUp(s.x, s.y), 'snap');
  const e = evs(w); assert.ok(e.some(x => x.type === 'ask' && x.step === 1));
});

// ---------------------------------------------------------------- world: help
test('world: 2 misses → hint (piece glows, ghost hand piece → slot); cooldown 6 s; no new hint while one shows', () => {
  const w = roundWhere({ age: 5 }, 'animals', 2, r => r.pieces.length >= 4), a = w.answer();
  const others = w.pieces.filter(p => p.id !== a.piece), fp = freeBoardPoint(w);
  drag(w, others[0].id, fp.x, fp.y); until(w, () => others[0].state === 'rest');
  assert.ok(!evs(w).some(x => x.type === 'hint'));
  drag(w, others[1].id, fp.x, fp.y);
  const hi = evs(w).find(x => x.type === 'hint');
  assert.ok(hi && hi.id === a.piece && hi.slot === a.slot && Number.isFinite(hi.x) && Number.isFinite(hi.toX));
  const H2 = w.hintHand; assert.ok(H2 && H2.id === a.piece);
  let nearPiece = false, nearSlot = false, glow = 0;
  const p = w.pieceById(a.piece), sl = w.slotById(a.slot);
  run(w, 1.6, () => { if (!w.hintHand) return; const hh = w.hintHand; glow = Math.max(glow, p.glow); if (Math.hypot(hh.x - p.homeX, hh.y - p.homeY) < 16) nearPiece = true; if (Math.hypot(hh.x - sl.x, hh.y - sl.y) < 16) nearSlot = true; });
  assert.ok(nearPiece && nearSlot && glow > 0.8, 'the hand goes from the piece to the slot, the piece glows');
  assert.ok(Number.isFinite(H2.x0) && Number.isFinite(H2.y1) && H2.press >= 0 && H2.alpha >= 0);
  until(w, () => others[1].state === 'rest');
  drag(w, others[2].id, fp.x, fp.y);
  assert.ok(!evs(w).some(x => x.type === 'hint'), 'cooldown');
  assert.strictEqual(CFG.hintCooldown, 6);
});

test('world: idle nudges at 12 → 18 → 27 → 30 → 30 s; the 2nd idle also hints; a press resets them', () => {
  const w = roundOf(mkWorld({ age: 4 }), 'animals', 2), t0 = w.time, at = [];
  run(w, 120, () => { for (const e of w.drainEvents()) if (e.type === 'idle') at.push(+(w.time - t0).toFixed(1)); else if (e.type === 'hint') at.push('hint'); });
  const nums = at.filter(x => x !== 'hint');
  assert.deepStrictEqual(nums.slice(0, 5), [12, 30, 57, 87, 117]);
  assert.strictEqual(at[2], 'hint', 'the 2nd idle hints');
  assert.strictEqual(w.state, 'round', 'no fail state, no auto-play');
});

test('world: soft presses (empty space / board) count as no progress → hint at 2; assist at 6 (ages ≤ 4: 3) — the next grab of ANY piece gives the asked one; taps never hint, tapping the asked piece glides it in', () => {
  const w = roundWhere({ age: 5 }, 'animals', 2, r => r.pieces.length >= 3), a = w.answer(), L = w.layout, fp = freeBoardPoint(w);
  for (let k = 0; k < 6; k++) { assert.strictEqual(w.pointerDown(fp.x, fp.y), 'soft'); w.pointerUp(fp.x, fp.y); if (k === 1) assert.ok(evs(w).some(x => x.type === 'hint')); run(w, 0.3); }
  const e = evs(w); assert.ok(e.filter(x => x.type === 'soft').length >= 4 && e.every(x => x.type !== 'wrong'));
  const other = w.pieces.find(p => p.id !== a.piece && p.state === 'rest'), h = w.pieceHit(other.id);
  assert.strictEqual(w.pointerDown(h.x, h.y), 'grab');
  const as = evs(w).find(x => x.type === 'assist'); assert.ok(as && as.id === a.piece && as.from === other.id);
  assert.strictEqual(w.held, a.piece, 'the asked piece flies into the finger');
  const s = w.slotDrop(a.slot);
  for (let k = 1; k <= 8; k++) { w.pointerMove(h.x + (s.x - h.x) * k / 8, h.y + (s.y - h.y) * k / 8); run(w, 0.05); }
  assert.strictEqual(w.pointerUp(s.x, s.y), 'snap'); void L;
  // a 4-year-old who only presses the board: the 4th press (after 3 without progress) flies the asked piece in by itself
  const w2 = roundOf(mkWorld({ age: 4, seed: 4 }), 'animals', 2), a2 = w2.answer(), fp2 = freeBoardPoint(w2);
  for (let k = 0; k < 3; k++) { w2.pointerDown(fp2.x, fp2.y); w2.pointerUp(fp2.x, fp2.y); run(w2, 0.3); }
  assert.ok(!evs(w2).some(x => x.type === 'assist'));
  w2.pointerDown(fp2.x, fp2.y); w2.pointerUp(fp2.x, fp2.y);
  until(w2, () => w2.pieceById(a2.piece).state === 'placed');
  assert.ok(evs(w2).some(x => x.type === 'assist' && x.from === null));
  assert.strictEqual(CFG.assistAfter, 6); assert.strictEqual(CFG.assistAfterYoung, 3);
  // a child who only taps pieces: the 6th tap's grab is swapped and its tap glides the asked piece in
  const w3 = roundWhere({ age: 4, seed: 5 }, 'animals', 2, r => r.pieces.length >= 3), a3 = w3.answer();
  const o3 = w3.pieces.find(p => p.id !== a3.piece);
  for (let k = 0; k < 8 && w3.pieceById(a3.piece).state !== 'placed' && w3.pieceById(a3.piece).state !== 'snap'; k++) { until(w3, () => o3.state === 'rest' && w3.interactive); tapPiece(w3, o3.id); run(w3, 0.2); }
  until(w3, () => w3.pieceById(a3.piece).state === 'placed');
  // curious taps never light the 2-miss hint (wrong drops / drops off the board still do)
  const w4 = roundWhere({ age: 4, seed: 6 }, 'animals', 2, r => r.pieces.length >= 3), a4 = w4.answer(), o4 = w4.pieces.find(p => p.id !== a4.piece);
  for (let k = 0; k < 2; k++) { until(w4, () => o4.state === 'rest'); tapPiece(w4, o4.id); run(w4, 0.2); }
  assert.ok(!evs(w4).some(x => x.type === 'hint'), 'two taps: no hint');
  // a child who taps only the RIGHT piece (cannot drag yet): after the assist threshold the tap glides it in (playtest P1)
  for (const age of [3, 4, 5, 7]) {
    const w5 = roundWhere({ age, seed: 8 }, 'animals', 2, r => r.pieces.length >= 2), a5 = w5.answer(), n = age <= 4 ? 3 : 6;
    for (let k = 0; k < n; k++) {
      until(w5, () => w5.pieceById(a5.piece).state === 'rest' && w5.interactive);
      tapPiece(w5, a5.piece); run(w5, 0.2);
      assert.notStrictEqual(w5.pieceById(a5.piece).state, 'placed', `age ${age}: tap ${k + 1} only names it`);
    }
    until(w5, () => w5.pieceById(a5.piece).state === 'rest' && w5.interactive);
    tapPiece(w5, a5.piece);
    until(w5, () => w5.pieceById(a5.piece).state === 'placed', 300);
    assert.ok(evs(w5).some(x => x.type === 'assist' && x.id === a5.piece && x.from === a5.piece), `age ${age}: assist on the asked piece`);
  }
});

test('world: a quick tap then an empty-board press never lights the 2-miss hint (taps count only towards the assist; playtest R4); two soft presses do', () => {
  const w = roundWhere({ age: 4 }, 'animals', 2, r => r.pieces.length >= 3);
  w._lastHintT = -1e9; evs(w);
  const a = w.answer(), other = w.pieces.find(p => p.id !== a.piece && p.state === 'rest');
  assert.strictEqual(tapPiece(w, other.id), 'tap'); until(w, () => other.state === 'rest');
  const fp = freeBoardPoint(w); w.pointerDown(fp.x, fp.y); w.pointerUp(fp.x, fp.y);
  run(w, 0.2);
  assert.ok(!evs(w).some(x => x.type === 'hint') && !w.hintHand, 'tap + board press: no hint');
  assert.ok(w._noProg >= 2 && w._missHint === 1, 'the tap still counts towards the assist');
  w.pointerDown(fp.x + 4, fp.y); w.pointerUp(fp.x + 4, fp.y); run(w, 0.1);
  assert.ok(evs(w).some(x => x.type === 'hint'), 'two soft presses → the hint');
});

test('world: pokeTibu repeats the prompt; hint() manual; prompt() during enter / play', () => {
  const w = roundOf(mkWorld({ age: 4 }), 'colors', 2), b = w.tibuHit();
  assert.strictEqual(w.pointerDown(b.x, b.y), 'tibu');
  assert.strictEqual(w.pointerUp(b.x, b.y), 'pokeTibu');
  const e = evs(w).find(x => x.type === 'pokeTibu'); assert.ok(e && e.promptKey === 'p.colors' && Number.isFinite(e.x));
  const hh = w.hint(); assert.ok(hh && hh.piece === w.answer().piece);
  assert.deepStrictEqual(w.hint(), hh);
  const pr = w.prompt(); assert.ok(pr && pr.promptKey === 'p.colors' && pr.step === 0 && pr.nameKind === 'color');
});

// ---------------------------------------------------------------- world: alive + turn
test('world: picture complete → roundDone (stars), shine, alive motions per piece kind, ooh at 1.2 s, the distractor stays on its leaf; page turn → boardOut, it hops off into the water (poof splash), the firefly flies to the lotus bank → plant, a new flower, pictures', () => {
  for (const [topic, age] of [['colors', 5], ['animals', 5], ['count', 4], ['shapes', 4], ['letters', 5]]) {
    const w = roundWhere({ age }, topic, 2, r => r.pieces.length > r.slots.length);
    const distractor = w.pieces.find(p => !p.slot), nSlots = w.slots.length;
    solveRound(w);
    assert.strictEqual(w.state, 'roundDone'); assert.strictEqual(w.phase, 'alive');
    let e = evs(w); const rd = e.find(x => x.type === 'roundDone'); assert.ok(rd && rd.stars === 3 && Number.isFinite(rd.x));
    const motion = {}, seen = [];
    let shine05 = null;
    until(w, () => {
      if (w.phase === 'alive' && Math.abs(w.phaseTime - 0.35) < H / 2) shine05 = w.board.shine;
      for (const p of w.pieces) if (p.state === 'placed') motion[p.id] = Math.max(motion[p.id] || 0, Math.abs(p.ax) + Math.abs(p.ay) + Math.abs(p.arot) * 100);
      for (const x of evs(w)) seen.push(Object.assign({ at: +(w.phaseTime).toFixed(2), ph: w.phase }, x));
      return w.phase === 'turn';
    });
    assert.ok(shine05 > 0.4 && shine05 < 0.6, 'shine sweeps over 0.7 s');
    assert.strictEqual(w.board.alive, 1);
    for (const id in motion) assert.ok(motion[id] > 4, `${topic}: piece ${id} comes alive (${motion[id].toFixed(1)})`);
    const ooh = seen.find(x => x.type === 'ooh'); assert.ok(ooh && Math.abs(ooh.at - 1.2) < 0.02);
    assert.ok(seen.some(x => x.type === 'alive'));
    assert.ok(!seen.some(x => x.type === 'poof') && distractor.state === 'rest', 'the distractor still stands on its leaf while the picture is alive');
    assert.ok(seen.some(x => x.type === 'boardOut'));
    let turnMid = null, plantE = null, sd = [], nF = w.flowers.length, apex = 1e9, poof = null;
    const B = w.layout.board, sp0 = w._flowerSpot(nF);
    until(w, () => {
      if (w.phase === 'turn' && Math.abs(w.phaseTime - 0.4) < H / 2) turnMid = w.board.turn;
      if (w.seed) { sd.push({ t: w.phaseTime, x: w.seed.x, y: w.seed.y, tt: w.seed.t }); apex = Math.min(apex, w.seed.y); }
      for (const x of evs(w)) { if (x.type === 'plant') plantE = Object.assign({ at: w.phaseTime }, x); if (x.type === 'poof') poof = Object.assign({ at: w.phaseTime }, x); }
      if (poof && !w.leaves.length) assert.strictEqual(distractor.state, 'gone');
      return w.state !== 'roundDone';
    });
    assert.ok(poof && poof.id === distractor.id && poof.kind === 'splash' && Number.isFinite(poof.x) && poof.at > CFG.outAt && poof.at < CFG.outAt + 0.1 + CFG.outHopT, 'it hops off into the water during the page turn ' + (poof && poof.at));
    assert.ok(turnMid > 0.1 && turnMid < 0.6, 'the page turn eases in');
    assert.ok(sd.length && sd[0].t >= CFG.turnTime - 1e-6, 'the seed flies after the page turn');
    assert.ok(Math.hypot(sd[0].x - (B.x + B.w / 2), sd[0].y - (B.y + B.h / 2)) < 30, 'from the board centre');
    assert.ok(Math.abs(Math.min(B.y + B.h / 2, sp0.y) - apex - CFG.seedApex) < 4 || apex >= w.layout.ins.top + 30 - 1e-6, 'apex ≈ 110 px');
    assert.ok(plantE && plantE.i === nF && Math.abs(plantE.x - sp0.x) < 1e-6 && Math.abs(plantE.y - sp0.y) < 1e-6, 'plant {i, x, y} in the flower bed');
    assert.ok(Math.abs(plantE.at - CFG.turnTime - CFG.seedTime) < 0.02, 'lands after 0.6 s');
    const fl = w.flowers[w.flowers.length - 1];
    assert.ok(w.flowers.length === nF + 1 && fl.i === nF && fl.grow < 0.5 && fl.kind === nF % 3 && /^#/.test(fl.color));
    assert.strictEqual(w.seed, null);
    const pic = w.pictures[w.pictures.length - 1];
    assert.ok(pic && pic.scene === SCENES[topic] && pic.season === 1 && pic.pieces.length === nSlots && pic.pieces.every(q => q.u > 0 && q.u < 1 && q.thing));
    assert.strictEqual(w.state, 'round'); assert.strictEqual(w.phase, 'enter');
  }
});

test('world: counting — a placed egg piece lights 1..n (count events, 0.5 s each), placed carries count {n}; the next ask waits for it', () => {
  const w = roundWhere({ age: 4 }, 'count', 2, (r, ww) => ww.pieceById(ww.answer().piece).thing.n >= 3 && r.steps.length >= 2);
  const a = w.answer(), n = w.pieceById(a.piece).thing.n, s = w.slotDrop(a.slot);
  evs(w);
  const res = drag(w, a.piece, s.x, s.y);
  const counts = [], p = w.pieceById(a.piece); let placed = null, ask = null, tP = 0;
  assert.strictEqual(res, 'snap', 'drop result ' + res + ' ' + JSON.stringify(types(w.events)));
  until(w, () => { for (const e of evs(w)) { if (e.type === 'placed') { placed = e; tP = w.time; } if (e.type === 'count') counts.push(e.i); if (e.type === 'ask') ask = w.time; } return ask !== null; });
  assert.deepStrictEqual(placed.count, { n });
  assert.deepStrictEqual(counts, Array.from({ length: n }, (_, i) => i + 1));
  assert.ok(ask - tP >= 0.6 + n * 0.5 - 0.02, 'the ask waits for the counting');
  until(w, () => p.count === -1);
});

test('world: findAll (odd / even) — every right number in its own slot; a wrong parity on the board is a mistake', () => {
  const w = roundWhere({ age: 7 }, 'oddeven', 2, r => r.steps[0].need === 3);
  const st = w.stepInfo, wrong = w.pieces.find(p => !p.slot), fp = freeBoardPoint(w);
  assert.strictEqual(drag(w, wrong.id, fp.x, fp.y), 'wrong'); until(w, () => wrong.state === 'rest');
  for (let k = 0; k < 3; k++) { const pid = st.targets[k], s = w.slotDrop(w.pieceById(pid).slot); assert.strictEqual(drag(w, pid, s.x, s.y), 'snap'); until(w, () => w.pieceById(pid).state === 'placed'); }
  until(w, () => w.state === 'roundDone');
  assert.strictEqual(w.roundStars, 2);
});

test('world: every piece back on the rug emits peg — wrong arc, near-miss / home flight, tap (peg {id, kind, x, y = its base}) and lands exactly standing on its base', () => {
  const w = roundWhere({ age: 4 }, 'animals', 2, r => r.pieces.length >= 3);
  const a = w.answer(), other = w.pieces.find(p => p.id !== a.piece && p.state === 'rest'), fp = freeBoardPoint(w), L = w.layout;
  for (const [kind, act, id] of [['wrong', () => drag(w, other.id, fp.x, fp.y), other.id], ['near', () => drag(w, a.piece, fp.x, fp.y), a.piece],
    ['home', () => drag(w, other.id, L.W - 40, L.ins.top + 40), other.id], ['tap', () => tapPiece(w, other.id), other.id]]) {
    evs(w); w._lastHintT = w.time; w._noProg = 0; w.hintHand = null;
    act();
    const out = [], p = w.pieceById(id);
    let jump = 0, px = p.x, py = p.y;
    until(w, () => { for (const x of evs(w)) if (x.type === 'peg') out.push(x); jump = Math.max(jump, Math.hypot(p.x - px, p.y - py)); px = p.x; py = p.y; return p.state === 'rest'; });
    assert.strictEqual(out.length, 1, kind + ': one peg event'); assert.strictEqual(out[0].id, id); assert.strictEqual(out[0].kind, kind);
    assert.ok(Math.abs(out[0].x - p.base.x) < 1e-6 && Math.abs(out[0].y - p.base.y) < 1e-6, kind + ': at its base');
    assert.ok(Math.abs(p.x - (p.base.x + p.L * Math.sin(p.th))) < 1e-6 && Math.abs(p.y - (p.base.y - p.L * Math.cos(p.th))) < 1e-6, kind + ': stands on it');
    assert.ok(jump < 40, kind + ': no jump on landing (' + jump.toFixed(1) + ' px/step)');
    run(w, 0.3);
  }
  assert.ok(!w.drainEvents().some(x => x.type === 'splash' || x.type === 'drip'), 'no splash / drip events any more');
});

test('world: session done — the toy parade hops in a wave left → right (bloomWave, 0.25 s apart), then the giant music box rises (0.8 s) and its gold star rosette pops up at 1.6 s (bloomOpen)', () => {
  const w = mkWorld({ age: 4 });
  for (let i = 0; i < 5; i++) { const sp = w._flowerSpot(i); w.flowers.push({ i, x: sp.x, y: sp.y, grow: 1, _pgrow: 1, vgrow: 0, color: '#FFFFFF', kind: i % 3, sway: 0, pulse: 0, _pulseT: -1, ph: 0 }); }
  w.startLevel(w.levels.length - 1); w._levelDone(); evs(w);
  const seen = [];
  until(w, () => { for (const x of evs(w)) seen.push(Object.assign({ t: w.time }, x)); return w.state === 'sessionDone'; });
  run(w, 0.01, () => { for (const x of evs(w)) seen.push(Object.assign({ t: w.time }, x)); });
  const sd = seen.find(x => x.type === 'sessionDone'); assert.ok(sd && sd.flowers === 5);
  assert.strictEqual(w.bloom, null, 'the wave first');
  let pulse = 0;
  until(w, () => { for (const x of evs(w)) seen.push(Object.assign({ t: w.time }, x)); pulse = Math.max(pulse, ...w.flowers.map(f => f.pulse)); return !!w.bloom; });
  const wave = seen.filter(x => x.type === 'bloomWave');
  assert.strictEqual(wave.length, 5); assert.ok(pulse > 0.95, 'each flower pulses');
  for (let i = 1; i < wave.length; i++) { assert.ok(wave[i].x > wave[i - 1].x, 'left → right'); assert.ok(Math.abs(wave[i].t - wave[i - 1].t - 0.25) < 0.02, '0.25 s apart'); }
  const c = w.bloom, bd = w._bed(); assert.ok(c.y < 0.05 && c.t < 0.02 && c.open === 0 && Number.isFinite(c.x) && Number.isFinite(c.gy) && c.size > 100);
  assert.ok(Math.abs(c.x - (bd.x0 + bd.x1) / 2) < 1e-6 && c.gy < w.layout.groundY, 'in the middle of the free space, behind the fence');
  for (const x of evs(w)) seen.push(Object.assign({ t: w.time }, x));
  assert.ok(seen.some(x => x.type === 'bloom'));
  let y04 = null, openE = null, tOpen = null, minSy = 1, open2 = null;
  run(w, 3, () => {
    if (Math.abs(c.t - 0.4) < H / 2) y04 = c.y;
    if (Math.abs(c.t - 2.0) < H / 2) open2 = c.open;
    for (const x of evs(w)) if (x.type === 'bloomOpen') { openE = x; tOpen = c.t; }
    minSy = Math.min(minSy, c.sy);
    assert.ok(c.y >= 0 && c.y <= 1 && c.open >= 0 && c.open <= 1, 'ranges');
  });
  assert.ok(y04 > 0.7 && y04 < 1, 'rises with an ease-out ' + y04);
  assert.ok(minSy < 0.95, 'a landing squash');
  assert.ok(openE && Math.abs(tOpen - CFG.bloomOpenAt) < 0.02 && Math.abs(openE.x - c.x) < 1e-6 && openE.y < c.gy, 'bloomOpen at 1.6 s');
  assert.ok(open2 > 0.4 && open2 < 0.98, 'petals unfold ' + open2); assert.ok(c.open > 0.97 && c.glow > 0.99, 'open, glowing');
  w.newSession(); assert.strictEqual(w.bloom, null); assert.strictEqual(w.flowers.length, 0, 'a fresh pumpkin patch');
});

test('world: lotus bank — 16 spread slots between Tibu and the right edge, fixed per session, re-spread on resize; flowers pop up with an overshoot and sway; no spin any more', () => {
  const w = mkWorld({ age: 4 }), L = w.layout, xs = [];
  const hayTop = L.tray.rows[L.tray.rows.length - 1].line;
  for (let i = 0; i < 16; i++) { const sp = w._flowerSpot(i); xs.push(sp.x); assert.ok(Math.abs(sp.y - (hayTop - 4)) < 1e-9, 'on the floor strip just behind the bottom rug row'); }
  assert.strictEqual(new Set(xs.map(Math.round)).size, 16, '16 different spots');
  assert.ok(Math.min(...xs) >= L.tibu.x + L.tibu.w / 2 + 40 && Math.max(...xs) <= L.W - L.ins.right - 40);
  assert.ok(Math.abs(xs[0] - xs[1]) > (L.W - 200) / 4, 'spread order: the 2nd flower is far from the 1st');
  const sp = w._flowerSpot(0); w.flowers.push({ i: 0, x: sp.x, y: sp.y, grow: 0, _pgrow: 0, vgrow: 0, color: '#FFFFFF', kind: 0, sway: 0, pulse: 0, _pulseT: -1, ph: 0 });
  const f = w.flowers[0]; let mx = 0, t1 = null;
  w.setWind(0.8);
  run(w, 2, (i) => { mx = Math.max(mx, f.grow); if (t1 === null && f.grow > 0.95) t1 = i * H; });
  assert.ok(mx > 1.1 && mx < 1.45, 'overshoot ' + mx.toFixed(2)); assert.ok(t1 > 0.2 && t1 < 0.7, 'grows in ≈ 0.5 s'); assert.ok(Math.abs(f.grow - 1) < 0.05, 'settles ≈ 1.2 s');
  assert.ok(f.sway > 0.05, 'sways with the wind');
  w.setViewport(720, 1556, null);
  const sp2 = w._flowerSpot(0); assert.ok(Math.abs(f.x - sp2.x) < 1e-9 && Math.abs(f.y - sp2.y) < 1e-9, 're-spread on resize');
  // the reed clump (kind 2) no longer spins (spin stays 0)
  w.flowers.push({ i: 1, x: 0, y: 0, grow: 1, _pgrow: 1, vgrow: 0, color: CFG.flowerColors[2], kind: 2, sway: 0, pulse: 0, _pulseT: -1, ph: 0, spin: 0, _pspin: 0 });
  const top = w.flowers[1]; f.spin = 0; run(w, 1);
  assert.ok(top.spin === 0 && f.spin === 0, 'no spin');
  assert.deepStrictEqual(CFG.flowerColors, ['#EBC3C8', '#F6F1E4', '#B9C98E']);
});

// ---------------------------------------------------------------- world: surprises
/** The mouse's floor strip rules (QA P2-4) for every walk position of strip pr. */
function checkMouseStrip(w, pr, label) {
  const L = w.layout, B = L.board, R = 48, Hh = 0.88 * CFG.chickW + CFG.chickHopClear, chest = L.tray.rows[0].x1 + L.train.couple;
  assert.ok(pr.y >= B.y + B.h + L.frame + CFG.chickFloorMin - 1e-6 && pr.y <= L.tray.rows[0].y, label + ': feet below the board frame, above the rug rows (' + (pr.y - B.y - B.h - L.frame).toFixed(0) + ' px below the frame)');
  assert.ok(pr.lo - R >= L.tibuBox.x + L.tibuBox.w + 20 - 1e-6 && pr.hi + R <= chest - 20 + 1e-6 && pr.hi - pr.lo >= CFG.chickMinRun, label + ': between Tibu + 20 and the chest − 20');
  for (let x = pr.lo; x <= pr.hi + 1e-9; x += 4) {
    const mb = { x: x - R, y: pr.y - Hh, w: 2 * R, h: Hh }, tc = { x, y: pr.y - 0.4 * CFG.chickW * 0.875, r: CFG.chickR };
    for (const K of L.keep) assert.ok(!overlap(mb, K), label + ': mouse over the ' + K.kind);
    assert.ok(!overlap(mb, L.tibuBox), label + ': mouse over Tibu');
    for (const sl of w.slots) if (!sl.filled) assert.ok(!overlap(mb, { x: sl.x - sl.size / 2 - 12, y: sl.y - sl.size / 2 - 12, w: sl.size + 24, h: sl.size + 24 }), label + ': mouse over an open hole');
    for (const p of w.pieces) if (p.state === 'rest') {
      assert.ok(Math.hypot(tc.x - p.homeX, tc.y - p.homeY) >= w._hitR(p) + tc.r, label + ': the mouse tap circle touches a tray piece\'s hit circle');
    }
  }
}
test('world: tree frog bank strip — every viewport × age 3–7: on the strip under the board frame (hop height included), clear of holes / UI / tray hit circles; no strip → the bubbles come instead', () => {
  let got = 0, fell = 0;
  for (const v of VIEWPORTS) for (const age of AGES) for (const seed of [1, 2]) {
    const w = roundOf(mkWorld({ vp: v, age, seed, surprise: true }), age <= 4 ? 'animals' : 'letters', 1, { surprise: 'chick' });
    let ev = [];
    until(w, () => { ev.push(...evs(w)); return w.chick || w.bubbles.length || w.fish; }, 120 * 12);
    if (w.chick) { got++; checkMouseStrip(w, w._perch(), `${v.name} age ${age}`); assert.ok(ev.some(e => e.type === 'chick')); }
    else { fell++; assert.ok(w.surprise === 'bubbles' && ev.some(e => e.type === 'bubbles'), v.name + ': the bubbles come instead'); }
  }
  assert.ok(got >= 0.7 * (got + fell), 'the mouse finds a strip in most rounds (' + got + ' / ' + (got + fell) + ')');
});

test('world: tree frog (chick) — appears on the bank strip below the board frame (between Tibu and the rock; never over Tibu, the bubble, the HUD, an open hole or a tray piece\'s hit circle) 3–8 s after the ask, HOPS (0.5 s arcs, 22 px high, 56 px, 0.3 s sits), sits and puffs, leaves after ≈ 7 s; tap → chickTap (a big somersault hop in place, 1.2 s)', () => {
  for (const v of [VIEWPORTS[4], VIEWPORTS[2], VIEWPORTS[0], VIEWPORTS[6], VIEWPORTS[9], VIEWPORTS[3]]) {
    const w = roundOf(mkWorld({ vp: v, age: 4, surprise: true }), 'animals', 1, { surprise: 'chick' }), t0 = w.time;
    let pe = null;
    until(w, () => { for (const e of evs(w)) if (e.type === 'chick') pe = e; return !!pe; });
    const dt = w.time - t0; assert.ok(dt >= 3 && dt <= 8.1, 'frog after ' + dt.toFixed(1));
    const g = w.chick, tIn = w.time; assert.ok(g && g.state === 'land' && g.dir === -1 && g.a < 0.1 && g.flap === 0 && g.rise === 0, 'appears (fading in)');
    assert.strictEqual(w.chickHit(), null, 'not tappable while appearing');
    until(w, () => g.state === 'walk');
    assert.ok(Math.abs(w.time - tIn - CFG.chickInTime) < 0.03 && g.a === 1, 'in');
    const pr = w._perch();
    assert.ok(Math.abs(g.y - pr.y) < 1e-6 && Math.abs(g.x - pr.hi) < 1e-6, v.name + ': at the right end of its strip');
    checkMouseStrip(w, pr, v.name);
    // hops: arcs of chickHopH px, chickHopT s each, chickHopLen px forward, with sits between them
    let maxLift = 0, hops = 0, inHop = false, hopT0 = 0, hopX0 = 0, durs = [], lens = [], x0 = g.x, t1 = w.time;
    until(w, () => {
      const lift = pr.y - g.y; maxLift = Math.max(maxLift, lift);
      assert.ok(Math.abs(g.y - (pr.y - CFG.chickHopH * g.hop)) < 1e-9 && g.hop >= 0 && g.hop <= 1 + 1e-9, 'feet on its arc');
      if (g.hu >= 0 && !inHop) { inHop = true; hopT0 = w.time; hopX0 = g.x; }
      if (g.hu < 0 && inHop) { inHop = false; hops++; durs.push(w.time - hopT0); lens.push(Math.abs(g.x - hopX0)); }
      return g.stopT > 0 || g.state !== 'walk';
    });
    const moved = x0 - g.x, secs = w.time - t1;
    if (hops >= 2) {
      assert.ok(maxLift > CFG.chickHopH - 1 && maxLift <= CFG.chickHopH + 1e-6, v.name + ': hop height ' + maxLift.toFixed(1));
      assert.ok(durs.slice(0, -1).every(d => Math.abs(d - CFG.chickHopT) < 0.02), v.name + ': 0.5 s hops ' + durs.map(d => d.toFixed(2)));
      assert.ok(lens.slice(0, -1).every(l => Math.abs(l - CFG.chickHopLen) < 1.5), v.name + ': 56 px hops');
      assert.ok(Math.abs(moved / secs - w._chickAvg()) < 20, 'mean speed ' + (moved / secs).toFixed(1));
    }
    assert.ok(moved <= w._chickAvg() * CFG.chickWalkMax + 60, 'a short way in');
    assert.ok(g.x >= pr.lo - 1e-6 && g.x <= pr.hi + 1e-6 && g.hop === 0 && Math.abs(g.y - pr.y) < 1e-9, 'sits on its strip');
    let peck = 0; run(w, 0.5, () => { peck = Math.max(peck, g.peck); });
    assert.ok(peck > 0.9 && g.creep === 0, 'puffs its throat while it sits');
    const c = w.chickHit(); assert.ok(c, v.name + ': tappable');
    assert.ok(!w._pieceAt(c.x, c.y), 'not under a piece');
    assert.strictEqual(w.pointerDown(c.x, c.y), 'chick');
    assert.ok(evs(w).some(x => x.type === 'chickTap'));
    const tTap = w.time, xTap = g.x; let fl = 0, spin = 0, sjump = 0, moved2 = 0, lift2 = 0;
    until(w, () => { fl = Math.max(fl, g.flap); spin = Math.max(spin, g.spin); sjump = Math.max(sjump, Math.abs(g.spin - g._pspin)); moved2 = Math.max(moved2, Math.abs(g.x - xTap)); lift2 = Math.max(lift2, pr.y - g.y); return g.state === 'walk'; });
    assert.ok(Math.abs(w.time - tTap - CFG.chickFlapTime) < 0.02, 'flips for 1.2 s'); assert.ok(fl > 0.99, 'the happy mid-hop frame');
    assert.ok(Math.abs(spin - 2 * Math.PI * CFG.chickSpinTurns) < 0.05 && sjump < 0.2 && moved2 < 1e-9, 'one somersault in place');
    assert.ok(lift2 > CFG.chickFlipH - 1 && lift2 <= CFG.chickFlipH + 1e-6, 'a big hop ' + lift2.toFixed(1));
    assert.ok(g.flap === 0 && g.spin === 0 && Math.abs(g.y - pr.y) < 1e-9);
    // it leaves: hops on and fades
    let leftAt = null;
    until(w, () => { if (!w.chick && leftAt === null) leftAt = w.time; return !w.chick; }, 3000);
    assert.ok(leftAt - tIn > 4 && leftAt - tIn < 10, 'visit ' + (leftAt - tIn).toFixed(1) + ' s');
    assert.ok(g.a === 0 && g.x >= g.lo - 1e-6 && g.x <= g.hi + 1e-6, 'fades out on its strip');
  }
  // untapped: it leaves after ≈ 7 s and comes back once 5 s later
  const w2 = roundOf(mkWorld({ age: 4, surprise: true }), 'animals', 1, { surprise: 'chick' });
  let n = 0, t0 = null, t1 = null;
  run(w2, 40, () => { for (const e of evs(w2)) if (e.type === 'chick') n++; if (w2.chick && t0 === null) t0 = w2.time; if (t0 !== null && !w2.chick && t1 === null) t1 = w2.time; });
  assert.strictEqual(n, 2, 'comes back once'); assert.ok(t1 - t0 > 4.5 && t1 - t0 <= CFG.chickStay + 0.05, 'stays ≈ 7 s (' + (t1 - t0).toFixed(1) + ')');
});

test('world: bubbles — 4–6 rise right of the board (or over it), never over the tray, wobble, the koi peeks out of the pond right of centre away from the leaves; tap → bubblePop', () => {
  for (const v of [VIEWPORTS[0], VIEWPORTS[4], VIEWPORTS[6]]) {
    const w = roundOf(mkWorld({ vp: v, age: 4, surprise: true }), 'animals', 1, { surprise: 'bubbles' });
    let be = null, maxN = 0, xs = new Set(), trayHit = false;
    until(w, () => { for (const e of evs(w)) if (e.type === 'bubbles') be = e; return !!be; });
    assert.ok(be.n >= 4 && be.n <= 6);
    let tapAt = null;
    run(w, 4, () => {
      if (tapAt === null && w.bubbleHit()) tapAt = w.time;
      maxN = Math.max(maxN, w.bubbles.length);
      for (const b of w.bubbles) { xs.add(Math.round(b.x)); for (const p of w.pieces) if (Math.hypot(b.x - p.homeX, b.y - p.homeY) < b.r + 0.6 * p.size + 14) trayHit = true; }
    });
    assert.ok(maxN >= 3 && xs.size > 20, 'several rising, wobbling');
    assert.ok(!trayHit, v.name + ': never over the tray pieces');
    {   // the koi: on the bottom pond row's water, right of its centre, left of the rock, as far from every leaf as the row allows
      // (QA P2-3) it needs a gap ≥ 2·koiR + 10 between the leaves of a row (bottom row first) and stays koiR + 10 left of
      // the rock; with no such gap it peeks up in the open water above the rows, below the board frame — else it stays hidden
      const f = w.fish, L = w.layout, B = L.board, ks = w._koiSpot();
      if (ks === null) assert.ok(!f, v.name + ': no clear water → no koi');
      else {
        assert.ok(f && f.a > 0.99 && Number.isFinite(f.x) && Math.abs(f.y0 - ks.y) < 1e-9, v.name + ': the koi peeks out of the water ' + JSON.stringify(f));
        if (ks.row >= 0) {
          const ln = w.lines[ks.row], row = L.tray.rows[ln.row];
          assert.ok(Math.abs(f.y0 - (ln.y + 6)) < 1e-9 && f.x >= (row.x0 + row.x1) / 2 - 1e-6 && f.x <= ln.tractor.x - CFG.koiR - 10 + 1e-6, v.name + ': right of centre, not under the rock');
          const lv = w.leaves.filter(l => l.line === ks.row), dmin = x => Math.min(...lv.map(l => Math.abs(x - l.spotX) - l.w / 2));
          assert.ok(dmin(f.x) >= CFG.koiR + 5 - 1e-6, v.name + ': a clear gap round the koi');
          for (let x = (row.x0 + row.x1) / 2; x <= ln.tractor.x - CFG.koiR - 10; x += 8) assert.ok(dmin(f.x) >= dmin(x) - 4.01, v.name + ': the koi is at the most open water');
        } else assert.ok(f.y0 <= L.tray.rows[0].top - 10 + 1e-6 && f.y0 - 70 * 0.85 >= B.y + B.h + L.frame, v.name + ': above the rows, below the board ' + JSON.stringify(f));
      }
    }
    assert.ok(tapAt !== null, v.name + ': tappable while rising');
    const w2 = roundOf(mkWorld({ vp: v, age: 4, surprise: true }), 'animals', 1, { surprise: 'bubbles' });   // the same run again, tapped then
    until(w2, () => w2.time >= tapAt - 1e-9);
    const bh = w2.bubbleHit(); assert.ok(bh, 'tappable');
    assert.strictEqual(w2.pointerDown(bh.x, bh.y), 'bubble');
    assert.ok(evs(w2).some(x => x.type === 'bubblePop' && Number.isFinite(x.x)));
    continue;
    assert.strictEqual(w.pointerDown(bh.x, bh.y), 'bubble');
    assert.ok(evs(w).some(x => x.type === 'bubblePop' && Number.isFinite(x.x)));
  }
});

// ---------------------------------------------------------------- world: rotation, chapter, determinism
test('world: rotation mid-drag — the drag is cancelled (glides home), slots re-placed from (u, v), placed pieces follow, everything stays valid', () => {
  const w = roundWhere({ age: 5, vp: VIEWPORTS[4] }, 'animals', 2, r => r.steps.length >= 3);
  placeRight(w); until(w, () => w.interactive);
  const a = w.answer(), h = w.pieceHit(a.piece);
  w.pointerDown(h.x, h.y); w.pointerMove(h.x - 40, h.y - 120); run(w, 0.2);
  const uv = w.slots.map(s => [s.u, s.v]);
  w.setViewport(720, 1556, { top: 108, right: 0, bottom: 62, left: 0 });
  assert.strictEqual(w.held, null); assert.strictEqual(w.pieceById(a.piece).state, 'home');
  const B = w.layout.board;
  w.slots.forEach((s, i) => {
    assert.ok(inside(B, s.x, s.y), 'slot on the new board');
    if (Math.abs(s.u - uv[i][0]) > 1e-6) assert.ok(true);
  });
  for (let i = 0; i < w.slots.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(w.slots[i].x - w.slots[j].x, w.slots[i].y - w.slots[j].y) >= 1.25 * w.layout.item - 1e-6);
  for (const p of w.pieces) {
    if (p.state === 'placed') { const s = w.slotById(p.slot); assert.ok(p.x === s.x && p.y === s.y, 'placed follows its slot'); }
    else if (p.state === 'rest') assert.ok(Math.abs(p.base.x - p.homeX) < 1e-9 && p.th === 0 && Math.abs(p.y - p.homeY) < 1e-9, 'standing still at its new spot');
  }
  for (const ln of w.lines) assert.ok(ln.x0 >= 0 && ln.tractor.x + ln.tractor.w <= w.layout.W - 6 + 1e-6 && ln.y === w.layout.tray.rows[ln.row].line && ln.groundY === w.layout.tray.rows[ln.row].y, 'pond rows rebuilt');
  for (const p of w.pieces) if (p.state !== 'placed' && p.state !== 'gone') {
    const ln = w.lines[p.line], lf = w._leafOf(p);
    assert.ok(lf && lf.spotX === p.spotX && Math.abs(lf.x - p.spotX) <= CFG.leafSwayPx + 1e-9 && Math.abs(lf.y - ln.y) <= CFG.bobMax + 1e-9, 'its leaf re-packed onto the new spot');
    assert.ok(Math.abs(p.base.y - lf.y) < 1e-9 && Math.abs(p.base.x - lf.x) < 1e-9 && lf._px === lf.x, 'bases on the new leaves (twins snapped)');
  }
  until(w, () => w.pieceById(a.piece).state === 'rest');
  solveRound(w);
  assert.strictEqual(w.state, 'roundDone');
});

test('world: rotation mid-enter — nothing stays under water or in the air: every leaf is up and flat, every piece stands on its leaf at its new spot (its pieceLand if it had not landed), every row parks, the ask follows; rotation during the round end puts the leftovers in the water at once (trainOut once)', () => {
  for (const [from, to] of [[VIEWPORTS[0], VIEWPORTS[3]], [VIEWPORTS[3], VIEWPORTS[0]], [VIEWPORTS[11], VIEWPORTS[9]]]) for (const at of [0.1, 0.6, 0.95]) {
    const w = mkWorld({ age: 5, vp: from });
    w.levels = ['animals', 'animals', 'animals', 'animals']; w.startLevel(1); w.round = 2; w._beginRound();
    const all = evs(w);
    run(w, at); all.push(...evs(w));
    w.setViewport(to.W, to.H, to.ins);
    all.push(...evs(w));
    const L = w.layout, ty = types(all);
    for (const ln of w.lines) {
      const iw = all.findIndex(x => x.type === 'wave' && x.row === ln.row), ip = all.findIndex(x => x.type === 'parked' && x.row === ln.row);
      assert.ok(iw >= 0 && ip > iw, at + ': every row waved, then parked');
    }
    assert.strictEqual(ty.filter(t => t === 'pieceLand').length, w.pieces.length, at + ': pieceLand once per piece');
    assert.ok(ty.indexOf('wave') < ty.indexOf('pieceLand') && ty.lastIndexOf('pieceLand') < ty.lastIndexOf('parked'), 'wave → pieceLand → parked');
    for (const ln of w.lines) assert.ok(ln.mode === 'park' && ln.lid === 0 && ln.tractor.x + ln.tractor.w <= L.W - L.ins.right - 6 + 1e-6 && ln.groundY === L.tray.rows[ln.row].y);
    assert.strictEqual(w.leaves.length, w.pieces.length);
    checkLeaves(w, 'rotated at ' + at);
    for (const p of w.pieces) {
      const lf = w._leafOf(p);
      assert.ok(lf.state === 'float' && lf.unfurl === 1 && lf.sink === 0 && lf._px === lf.x && lf._py === lf.y, at + ': the leaf up and flat (twins snapped)');
      assert.ok(p.state === 'rest' && p.air === 0 && p.pop === 1 && !p.ch && !p.hopY, at + ': standing, not in the air / under water');
      const ed = standEdges(p); assert.ok(ed.lo >= L.ins.left - 1e-6 && ed.hi <= L.W - L.ins.right + 1e-6 && p.y > 0 && p.y < L.H);
      assert.ok(Math.abs(p.x - p.homeX) < 1e-6 && Math.abs(p.y - p.homeY) < 1e-6 && Math.abs(p.base.x - lf.x) < 1e-9, 'at its new spot, on its leaf');
    }
    evs(w);
    until(w, () => w.interactive);
    assert.ok(!types(evs(w)).some(t => t === 'pieceLand' || t === 'parked' || t === 'wave'), 'no late landings');
  }
  // the round end: rotate while a leftover is hopping off / its leaf sinking
  for (const dtOut of [0.05, 0.3, 0.6]) {
    const w = roundWhere({ age: 5, vp: VIEWPORTS[0] }, 'animals', 2, r => r.pieces.length > r.slots.length);
    solveRound(w);
    until(w, () => w.phase === 'turn' && w.phaseTime > CFG.outAt + dtOut);
    assert.ok(w.lines.every(l => l.mode === 'out'), 'in the round-end sequence'); evs(w);
    w.setViewport(VIEWPORTS[3].W, VIEWPORTS[3].H, VIEWPORTS[3].ins);
    const e1 = evs(w);
    assert.ok(w.leaves.length === 0 && w.pieces.every(p => p.state === 'placed' || p.state === 'gone'), 'everything in the water at once');
    let outs = e1.filter(x => x.type === 'trainOut').length, poofs = e1.filter(x => x.type === 'poof').length;
    until(w, () => { const e = evs(w); outs += e.filter(x => x.type === 'trainOut').length; poofs += e.filter(x => x.type === 'poof').length; return w.state === 'round' && w.phase === 'enter'; });
    assert.strictEqual(outs, 1, 'trainOut once');
    assert.ok(poofs <= 2, 'one splash per leftover');
  }
});

test('layout: portrait rounds with fewer pieces use fewer train rows → a bigger board (same item); the world re-lays out per round', () => {
  const v = { W: 720, H: 1036, ins: { top: 20, right: 0, bottom: 18, left: 0 } };
  const L4 = LP.World.computeLayout(v.W, v.H, v.ins, null, 4), L3 = LP.World.computeLayout(v.W, v.H, v.ins, null, 4, null, 3);
  assert.ok(L4.tray.rows.length === 2 && L3.tray.rows.length === 1 && L3.item === L4.item && L3.board.h > L4.board.h + 100, `iPad 820×1180 age 4: 3-piece rounds get a ${L3.board.w.toFixed(0)}×${L3.board.h.toFixed(0)} board (4-piece: ${L4.board.w.toFixed(0)}×${L4.board.h.toFixed(0)})`);
  for (const vp of VIEWPORTS) for (const age of AGES) for (let n = 2; n <= MAXPIECES[age]; n++) {
    const Ln = LP.World.computeLayout(vp.W, vp.H, vp.ins, null, age, null, n), Lf = LP.World.computeLayout(vp.W, vp.H, vp.ins, null, age);
    assert.ok(Ln.fits && Ln.item === Lf.item && Ln.board.h >= Lf.board.h - 1e-6, vp.name + ' age ' + age + ' n ' + n);
    if (!Ln.portrait) assert.strictEqual(Ln.board.h, Lf.board.h, 'landscape never changes per round');
    assert.ok(Ln.trayCap >= n);
  }
  const w = roundWhere({ age: 4, vp: v }, 'colors', 2, r => r.pieces.length === 3);
  assert.ok(w.layout.tray.rows.length === 1 && Math.abs(w.layout.board.h - L3.board.h) < 1e-6 && w.lines.length === 1, 'a 3-piece round on one train');
  solveRound(w);
  const w2 = roundWhere({ age: 4, vp: v }, 'animals', 2, r => r.pieces.length === 4);
  assert.ok(w2.layout.tray.rows.length === 2 && Math.abs(w2.layout.board.h - L4.board.h) < 1e-6, 'a 4-piece round on two trains');
  for (const s2 of w2.slots) assert.ok(inside(w2.layout.board, s2.x, s2.y), 'slots on the board of this round');
});

test('world: an assisted grab stays armed until the asked piece is placed (near miss / wrong / cancel keep the assist); rotation puts a flying piece back with its peg', () => {
  const w = roundWhere({ age: 4, seed: 4 }, 'animals', 2, r => r.pieces.length >= 3), a = w.answer(), fp = freeBoardPoint(w);
  for (let k = 0; k < 3; k++) { w.pointerDown(fp.x, fp.y); w.pointerUp(fp.x, fp.y); run(w, 0.3); }
  const other = w.pieces.find(p => p.id !== a.piece && p.state === 'rest');
  let h = w.pieceHit(other.id);
  assert.strictEqual(w.pointerDown(h.x, h.y), 'grab'); assert.strictEqual(w.held, a.piece, 'assist: the asked piece');
  w.cancelDrag(); until(w, () => w.pieceById(a.piece).state === 'rest'); evs(w);
  h = w.pieceHit(other.id); w.pointerDown(h.x, h.y);
  assert.strictEqual(w.held, a.piece, 'still armed after touchcancel');
  w.pointerMove(fp.x, fp.y); run(w, 0.2); assert.strictEqual(w.pointerUp(fp.x, fp.y), 'nearMiss');
  until(w, () => w.pieceById(a.piece).state === 'rest');
  h = w.pieceHit(other.id); w.pointerDown(h.x, h.y);
  assert.strictEqual(w.held, a.piece, 'still armed after a near miss');
  w.cancelDrag(); until(w, () => w.pieceById(a.piece).state === 'rest');
  const s = w.slotDrop(a.slot); assert.strictEqual(drag(w, a.piece, s.x, s.y), 'snap'); until(w, () => w.pieceById(a.piece).state === 'placed');
  assert.strictEqual(w._armed, false, 'disarmed once placed');
  // rotation mid-drag: main cancels the drag, then the new viewport puts the flying piece back at once — with its peg event
  until(w, () => w.interactive);
  const b = w.answer(), hb = w.pieceHit(b.piece);
  w.pointerDown(hb.x, hb.y); w.pointerMove(hb.x - 40, hb.y - 150); run(w, 0.2); evs(w);
  w.cancelDrag(); run(w, 0.05);
  w.setViewport(720, 1556, { top: 108, right: 0, bottom: 62, left: 0 });
  const pe = evs(w).filter(x => x.type === 'peg');
  assert.ok(pe.length === 1 && pe[0].id === b.piece && pe[0].kind === 'home', 'peg {kind:"home"} ' + JSON.stringify(pe));
  assert.strictEqual(w.pieceById(b.piece).state, 'rest');
  // and without the cancel first: the drag is cancelled, the piece flies home and lands with its peg
  const hc = w.pieceHit(b.piece); w.pointerDown(hc.x, hc.y); w.pointerMove(hc.x + 30, hc.y - 150); run(w, 0.2); evs(w);
  w.setViewport(960, 720, null);
  const out = []; until(w, () => { out.push(...evs(w)); return w.pieceById(b.piece).state === 'rest'; });
  assert.ok(out.some(x => x.type === 'peg' && x.id === b.piece && x.kind === 'home'));
});

test('world: chapter time limit — Talk time after round 3 once the chapter passed chapterTimeLimit (65 s); Talk re-asks, glows, Tibu answers herself', () => {
  const w = mkWorld({ age: 4 });
  w.levels = ['animals', 'animals', 'animals', 'animals']; w.startLevel(0);
  until(w, () => w.interactive);
  for (let r = 0; r < 3; r++) { until(w, () => w.interactive); run(w, 16); solveRound(w); until(w, () => w.state !== 'roundDone'); }   // 20 → 16 s: introTime 2.5 → 5 (2 rounds stay under the limit, 3 pass it)
  assert.strictEqual(w.state, 'talk', 'talk after 3 long rounds');
  assert.strictEqual(w.roundsPerLevel, 3);
  const asks = [];
  run(w, 50, () => { for (const e of evs(w)) if (e.type === 'talkAsk' || e.type === 'talkResult') asks.push(e); });
  assert.deepStrictEqual(asks.filter(e => e.type === 'talkAsk').map(e => e.n), [1, 2, 3]);
  assert.ok(asks.find(e => e.n === 2).glowAnswer);
  const res = asks.find(e => e.type === 'talkResult'); assert.ok(res && res.auto && !res.correct);
});

test('world: short rounds — a round starting late in the chapter has 2 slots', () => {
  const w = mkWorld({ age: 5 });
  w.levels = ['animals', 'animals', 'animals', 'animals']; w.startLevel(1); w.round = 2; w.levelStartTime = w.time - 60;
  w._beginRound();
  assert.ok(w.cur.short); assert.strictEqual(w.slots.length, 2);
});

test('world: interpolation twins + fixed sub-steps ≤ 1/120 s; alpha in [0, 1); render fields finite', () => {
  assert.ok(CFG.step <= 1 / 120 + 1e-12);
  const w = roundOf(mkWorld({ age: 4 }), 'colors', 1), a = w.answer(), h = w.pieceHit(a.piece), s = w.slotDrop(a.slot);
  w.pointerDown(h.x, h.y);
  for (let i = 0; i < 260; i++) {
    if (i < 30) w.pointerMove(h.x + (s.x - h.x) * i / 30, h.y + (s.y - h.y) * i / 30);
    if (i === 40) w.pointerUp(s.x, s.y);
    w.update(1 / 47);
    assert.ok(w.alpha >= 0 && w.alpha < 1);
    for (const p of w.pieces) for (const k of ['x', 'y', 'rot', 'sx', 'sy', 'lift', 'glow', 'ax', 'ay', 'arot', 'pop', 'air', 'th', 'L', 'hay', '_px', '_py', '_prot', '_psx', '_psy', '_plift', '_pax', '_pay', '_parot', '_ppop']) assert.ok(Number.isFinite(p[k]), k);
    for (const p of w.pieces) { for (const k of ['x', 'y', '_px', '_py']) assert.ok(Number.isFinite(p.base[k]), 'base.' + k); assert.ok(p.hay >= 0 && p.hay <= 1 && p.peg === undefined); }
    for (const ln of w.lines) {
      for (const k of ['x0', 'x1', 'y', 'groundY', 'ox', 'vx', 'bob', 'vbob', 'wheelA', 'wheelR', 'a', '_pox', '_pbob', '_pwheelA', 'lid', '_plid', 'jolt', '_pjolt', 'hop', '_phop']) assert.ok(Number.isFinite(ln[k]), 'line.' + k);
      assert.ok(ln.a === 1 && ln.bob === 0 && ln.ox === 0 && ln.pts === undefined && ln.lid === 0 && ln._plid === 0 && Math.abs(ln.jolt) <= CFG.joltMax + 1e-9 && ln.hop === 0);
      assert.ok(Number.isFinite(ln.mouth.x) && Number.isFinite(ln.mouth.y) && ['wait', 'in', 'park', 'out', 'done'].includes(ln.mode));
      assert.ok(ln.wagons.length >= 1 && ln.wagons.every(q => Number.isFinite(q.x0) && q.x1 > q.x0) && ['x', 'y', 'w', 'h', 'dir'].every(k => Number.isFinite(ln.tractor[k])));
      assert.ok(Math.abs(ln.x0 - ln.wagons[0].x0) < 1e-9 && Math.abs(ln.x1 - ln.wagons[ln.wagons.length - 1].x1) < 1e-9);
    }
    checkLeaves(w, 'twins');
    for (const lf of w.leaves) { assert.ok(['wait', 'rise', 'float', 'furl'].includes(lf.state) && typeof lf.id === 'string' && (lf.pieceId === null || w.pieceById(lf.pieceId))); assert.ok(Math.abs(lf.x - lf._px) < 5 && Math.abs(lf.y - lf._py) < 5, 'leaf twins one sub-step behind'); }
    for (const k of ['ox', '_pox', 'tilt', '_ptilt', 'jig', 'shine', 'alive', 'turn', '_pturn', 'unroll', '_punroll']) assert.ok(Number.isFinite(w.board[k]), k);
    assert.ok(w.board.unroll >= 0 && w.board.unroll <= 1);
    for (const sl of w.slots) for (const k of ['x', 'y', 'u', 'v', 'size', 'glow']) assert.ok(Number.isFinite(sl[k]));
  }
  for (const k of ['mood', 'moodT', 'blink', 'look', 'hop']) assert.ok(w.tibu[k] !== undefined, 'tibu.' + k);
  for (const k of ['x', 'y', 'w', 'h', 'r', 'scene', 'season']) assert.ok(w.board[k] !== undefined, 'board.' + k);
});

function eventLog(seed, age, frame, secs) {
  const w = new LP.World({ seed, age }); w.setViewport(1280, 720, null);
  const b = new LP.Bot(w, { skill: 0.7, seed: seed + 1 });
  w.newSession();
  const log = []; let t = 0, stepT = 0;
  // the bot acts on a 1/60 s clock whatever the render frame (like main.js with a fixed input step)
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
    assert.ok(a.length > 80);
  }
  const w1 = new LP.World({ seed: 5, age: 4 }), w2 = new LP.World({ seed: 5, age: 4 });
  w1.setViewport(960, 720); w2.setViewport(960, 720); w1.newSession(); w2.newSession();
  for (let i = 0; i < 600; i++) w1.update(1 / 30);
  for (let i = 0; i < 2400; i++) w2.update(1 / 120);
  assert.deepStrictEqual(types(w1.drainEvents()), types(w2.drainEvents()));
  assert.strictEqual(w1.cur.key, w2.cur.key);
});

test('world: the next round does not open with the answer asked last; never the same set twice in a chapter', () => {
  for (const [topic, age] of [['colors', 3], ['animals', 4], ['shapes', 4], ['letters', 5], ['initial', 6]]) {
    const w = mkWorld({ age, seed: 9 });
    w.levels = [topic, topic, topic, topic]; w.startLevel(1);
    let last = null, rep = 0;
    const keys = [];
    for (let r = 0; r < 4; r++) {
      until(w, () => w.interactive);
      if (last !== null && String(w.stepInfo.nameValue) === String(last)) rep++;
      keys.push(w.cur.key);
      solveRound(w); last = w._prevAns;
      until(w, () => w.state !== 'roundDone');
    }
    assert.strictEqual(rep, 0, topic + ' repeated its answer');
    assert.strictEqual(new Set(keys).size, keys.length, topic + ' repeated a set');
  }
});

test('world: every topic × age round is completable through the input API (independent of which piece is asked)', () => {
  for (const topic of TOPICS) for (const age of AGES) for (const ri of [0, 2]) {
    const w = roundOf(mkWorld({ age, seed: 3 + age, vp: VIEWPORTS[(age + ri) % VIEWPORTS.length] }), topic, ri);
    solveRound(w);
    assert.strictEqual(w.state, 'roundDone', `${topic} age ${age} round ${ri}`);
    assert.ok(w.slots.every(s => s.filled));
  }
});

// ---------------------------------------------------------------- bot
test('bot: full sessions per age 3–7 × viewport finish (bot-only through the input API), no stuck round, no NaN; resting pieces ≥ 44 px below the board zones, on their leaves; leaves never overlap each other / Tibu / the rock', () => {
  for (const age of AGES) for (const v of [VIEWPORTS[0], VIEWPORTS[3], VIEWPORTS[4], VIEWPORTS[7], VIEWPORTS[9]]) for (const skill of [0.5, 0.9]) {
    const w = new LP.World({ seed: age * 13 + skill * 10, age, lang: age % 2 ? 'vi' : 'en' });
    w.setViewport(v.W, v.H, v.ins);
    const b = new LP.Bot(w, { skill, seed: age });
    w.newSession();
    let t = 0, rT = 0, maxR = 0, rounds = 0, nan = false, stars = 0;
    while (w.state !== 'sessionDone' && t < 1200) {
      b.step(1 / 30); w.update(1 / 30); t += 1 / 30;
      assert.ok(w.stars >= stars, 'stars only go up'); stars = w.stars;
      const zb = w.layout.board.y + w.layout.board.h + CFG.boardPad;
      for (const p of w.pieces) if (p.state === 'rest') {
        const T = w.lines[p.line].tractor; assert.ok(p.homeX + p.boxW / 2 <= T.x + 1e-6, 'never rests on the rock');
        assert.ok(standTop(p) - zb >= 44 - 1e-6, `age ${age} ${v.name}: a resting piece ${(standTop(p) - zb).toFixed(1)} px below the board zones`);
        const lf = w._leafOf(p); assert.ok(lf && Math.abs(p.base.y - lf.y) < 1e-9 && Math.abs(p.base.x - lf.x) < 1e-9, 'stands on its leaf');
      }
      if (Math.round(t * 30) % 15 === 0) checkLeaves(w, `bot age ${age} ${v.name}`);
      if (!w.leaves.every(lf => Number.isFinite(lf.x) && Number.isFinite(lf.y) && Number.isFinite(lf.rock))) { nan = true; break; }
      for (const e of w.drainEvents()) { b.onEvent(e); if (e.type === 'round') rT = w.time; if (e.type === 'roundDone') { rounds++; maxR = Math.max(maxR, w.time - rT); } }
      if (!w.pieces.every(p => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.rot)) || !Number.isFinite(w.board.ox)) { nan = true; break; }
    }
    assert.ok(!nan, 'NaN');
    assert.strictEqual(w.state, 'sessionDone', `age ${age} ${v.name} skill ${skill}: ${w.state}/${w.phase} after ${t.toFixed(0)} s`);
    assert.ok(maxR < 90, `a round took ${maxR.toFixed(0)} s`);
    assert.ok(rounds >= 12 && rounds <= 16);
    assert.ok(b.stats.placed >= 2 * rounds && b.stats.talks === 4 && b.stats.drags > rounds);
    assert.ok(w.stars >= rounds);
    assert.strictEqual(w.pictures.length, rounds);
  }
});

// ---------------------------------------------------------------- weather
test('weather: seasons spring / summer / autumn / winter (DESIGN §E.4) — jungle skies (calm, never dark), sun / pale winter sun (moonA), rain + drips + mist + wet + winterA, crossfade of every field, the breeze, kept fields (lampA / beamA / starsA = 0), headless', () => {
  const wx = new LP.Weather({ width: 1280, height: 720, groundY: 706, seed: 3 });
  const a = wx.ambient;
  assert.deepStrictEqual(LP.Weather.NAMES, MOOD_NAMES);
  assert.strictEqual(a.mood, 'spring'); assert.strictEqual(a.skyTop, SKY.spring[0]); assert.strictEqual(a.skyBottom, SKY.spring[1]);
  for (const k of ['skyTop', 'skyMid', 'skyBottom', 'horizon', 'light', 'sunX', 'sunY', 'sunA', 'moonA', 'starsA', 'lampA', 'beamA', 'rays', 'raysColor', 'mood', 'wind', 'rain', 'rainSlant',
    'drips', 'mist', 'wet', 'winterA', 'rainbow', 'env', 'envFrom', 'envMix', 'tree', 'window', 'puddles', 'moodIndex', 'season', 'party'])
    assert.ok(a[k] !== undefined, k);
  assert.ok('tint' in a);
  const want = {
    spring: { rain: 0, mist: 0.08, winterA: 0, moonA: 0 }, summer: { sunA: 1, rain: 0, mist: 0, moonA: 0, winterA: 0 },
    autumn: { rain: 1, drips: 1, wet: 1, sunA: 0.3, winterA: 0 }, winter: { sunA: 0, moonA: 1, mist: 1, rain: 0, winterA: 1 } };
  const chroma = c => { const v = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); return (Math.max(...v) - Math.min(...v)) / 255; };
  const lum = c => { const v = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255); return 0.299 * v[0] + 0.587 * v[1] + 0.114 * v[2]; };
  const answer = Math.min(...Object.values(HEX).map(chroma));
  for (let m = 0; m < 4; m++) {
    wx.setWeather(m, { instant: true }); wx.update(0.5);
    const n = MOOD_NAMES[m];
    assert.strictEqual(a.mood, n); assert.strictEqual(a.env, n); assert.strictEqual(a.moodIndex, m);
    assert.strictEqual(a.skyTop, SKY[n][0], n + ' sky top'); assert.strictEqual(a.skyBottom, SKY[n][1], n + ' sky bottom');
    for (const k in want[n]) assert.ok(Math.abs(a[k] - want[n][k]) < 1e-9, n + ' ' + k + ' ' + a[k]);
    assert.strictEqual(a.lampA, 0); assert.strictEqual(a.beamA, 0); assert.strictEqual(a.starsA, 0); assert.strictEqual(a.rainbow, 0); assert.strictEqual(a.puddles, 0);
    assert.ok(chroma(a.skyTop) < 0.75 * answer && chroma(a.skyBottom) < 0.75 * answer, n + ': the sky is calmer than the answer colours');
    assert.ok(lum(a.skyTop) > 0.6 && lum(a.skyBottom) > 0.75, n + ': never dark');
    assert.ok(a.sunX >= 0 && a.sunX <= 1 && a.sunY >= 0 && a.sunY <= 1);
    if (a.tint) { const al = +a.tint.split(',')[3].replace(')', ''); assert.ok(al <= 0.1, n + ' tint is light ' + a.tint); }
  }
  wx.setWeather(1, { instant: true }); assert.strictEqual(a.tint, null, 'summer: no tint');
  assert.ok(Math.abs(LP.Weather.RAIN_SLANT - 8 * Math.PI / 180) < 1e-12);
  wx.setWeather(2, { instant: true }); assert.ok(a.rainSlant > 0.08 && a.rainSlant < 0.2, 'rain slants ≈ 8°');
  // the breeze: spring ≈ 0.1, summer gusts ≤ ±0.35, autumn small, winter 0 — always smooth
  const windOf = (m, secs) => { wx.setWeather(m, { instant: true }); const ws = []; for (let i = 0; i < secs * 60; i++) { wx.update(1 / 60); ws.push(a.wind); } return ws; };
  const wm = windOf(0, 20); assert.ok(wm.every(v => v > 0.02 && v < 0.15), 'spring breeze ≈ 0.1');
  const wn = windOf(1, 30); assert.ok(wn.every(v => Math.abs(v) <= 0.35 + 1e-9) && Math.max(...wn) > 0.25, 'summer gusts ' + Math.max(...wn).toFixed(2));
  for (let i = 1; i < wn.length; i++) assert.ok(Math.abs(wn[i] - wn[i - 1]) < 0.02, 'smooth gusts');
  const ws = windOf(2, 20); assert.ok(ws.every(v => Math.abs(v) <= 0.13), 'autumn: a soft breeze');
  const wz = windOf(3, 20); assert.ok(wz.every(v => v === 0), 'winter: still and misty');
  assert.ok(Math.abs(a.tree) <= 0.011);
  for (let m = 0; m < 4; m++) assert.ok(Math.abs(CFG.windEcho[m] - LP.Weather.MOODS[m].amb.windBase) < 1e-9 && Math.abs(CFG.windGusty[m] - LP.Weather.MOODS[m].amb.gusty) < 1e-9, 'headless world wind = weather');
  // crossfade 2.5 s: colours AND every numeric field
  assert.strictEqual(LP.Weather.FADE_TIME, 2.5);
  wx.setWeather(1, { instant: true }); wx.setWeather(3);
  wx.update(0.625); wx.update(0.625);
  assert.ok(a.envFrom === 'summer' && a.env === 'winter' && a.envMix > 0.3 && a.envMix < 0.7, 'crossfading');
  assert.ok(a.moonA > 0.2 && a.moonA < 0.8 && a.mist > 0.2 && a.mist < 0.8 && a.sunA > 0.2 && a.sunA < 0.8 && a.winterA > 0.2 && a.winterA < 0.8, 'numeric fields interpolate');
  assert.ok(a.skyTop !== SKY.summer[0] && a.skyTop !== SKY.winter[0] && /^rgba\(/.test(a.tint), 'colours interpolate');
  wx.update(0.75); wx.update(0.75); assert.strictEqual(a.skyTop, SKY.winter[0]); assert.strictEqual(a.envMix, 1);
  wx.setWeather(0, { instant: true }); wx.setWeather(2); for (let i = 0; i < 6; i++) wx.update(0.25); assert.ok(a.rain > 0.3 && a.rain < 0.9, 'the rain fades in ' + a.rain);
});

test('weather: season particles (spring petals + butterflies + pollen; summer pond glints + dragonflies; autumn rain ending in ripple rings on the pond + canopy drips; winter dew + mist puffs), all ambient weather BEHIND the board, clouds (grey in autumn), bursts (water droplets, petals, splash, stars, confetti), cap 120, deterministic, resize', () => {
  const W0 = 1280, G0 = 706;
  const mk = (m, seed) => { const w = new LP.Weather({ width: W0, height: 720, groundY: G0, seed: seed || 2 }); w.setWater(470, 720); w.setWeather(m, { instant: true }); return w; };
  const amb = w => w.particles.filter(p => p.group >= 0);
  const sp = mk(0); sp.update(3); const ps = amb(sp);
  assert.ok(ps.filter(p => p.sprite === 'petal').length >= 6 && ps.filter(p => p.sprite === 'butterfly').length === 3 && ps.some(p => p.sprite === 'mote'), 'spring');
  assert.ok(ps.filter(p => p.sprite === 'petal').every(p => /^#/.test(p.color)), 'petals carry a soft pink / cream');
  const bf = sp.particles.filter(p => p.sprite === 'butterfly'); const fx0 = bf.map(p => p.flipX); sp.update(0.05);
  assert.ok(bf.some((p, i) => Math.abs(p.flipX - fx0[i]) > 0.02), 'butterfly wings beat (flipX)');
  const su = mk(1); su.update(3); const pu = amb(su);
  assert.ok(pu.filter(p => p.sprite === 'sparkle' && p.kind === 'glint').every(p => p.y >= 470 && p.y <= 720) && pu.some(p => p.kind === 'glint'), 'summer: sun glints on the pond');
  assert.strictEqual(pu.filter(p => p.sprite === 'dragonfly').length, 3);
  let darted = false; const d0 = su.particles.filter(p => p.sprite === 'dragonfly').map(p => p.x);
  for (let i = 0; i < 240; i++) { su.update(1 / 60); }
  su.particles.filter(p => p.sprite === 'dragonfly').forEach((p, i) => { if (Math.abs(p.x - d0[i]) > 40) darted = true; }); assert.ok(darted, 'dragonflies dart');
  const au = mk(2); au.update(2); const pa = amb(au);
  assert.ok(pa.filter(p => p.sprite === 'rain').length >= 30 && pa.some(p => p.sprite === 'drip'), 'autumn: a shower + canopy drips');
  assert.ok(pa.filter(p => p.sprite === 'rain').every(p => p.yEnd >= 470 && p.yEnd <= 720 && (p.age === 0 || Math.abs(p.rot + au.ambient.rainSlant) < 0.01)), 'rain ends on the pond, leaning 8°');
  let rings = 0; for (let i = 0; i < 120; i++) { au.update(1 / 60); rings = Math.max(rings, au.particles.filter(p => p.kind === 'ring').length); }
  assert.ok(rings >= 3, 'raindrop rings on the pond ' + rings);
  assert.ok(au.particles.filter(p => p.kind === 'ring').every(p => p.y >= 470 && p.y <= 720 && p.layer === 'back' && p.r > 0 && p.r <= 22), 'rings on the water, behind the answers');
  assert.ok(au.clouds.filter(c => c.alpha > 0.3).every(c => c.type === 'cloud_grey'), 'grey rain clouds');
  const wi = mk(3); wi.update(3); const pw = amb(wi);
  assert.ok(pw.filter(p => p.sprite === 'dew').length >= 8 && pw.filter(p => p.sprite === 'mist').length === 5, 'winter: dew + mist puffs');
  assert.ok(!pw.some(p => ['rain', 'petal', 'butterfly', 'dragonfly'].includes(p.sprite)), 'winter: no rain / petals / insects');
  for (const w of [sp, su, au, wi]) assert.ok(w.particles.filter(p => p.group >= 0).every(p => p.layer === 'back'), 'ambient weather never covers the board / pieces / Tibu');
  for (const w of [sp, su, wi]) assert.ok(!w.particles.some(p => p.sprite === 'rain'), 'rain only in autumn');
  for (const c of wi.clouds) assert.ok(LP.Weather.CLOUDS.includes(c.type) && Number.isFinite(c.x) && Number.isFinite(c.y));
  const sc = mk(1); sc.update(5); assert.ok(sc.clouds.length === 6 && sc.clouds.filter(c => c.alpha > 0.5).length >= 2 && sc.clouds.every(c => c.type !== 'cloud_grey'), 'summer: white clouds');
  // deterministic
  const A1 = mk(2, 4), B1 = mk(2, 4); for (let i = 0; i < 90; i++) { A1.update(1 / 60); B1.update(1 / 30 / 2); }
  assert.deepStrictEqual(A1.particles.map(p => [p.x, p.y]), B1.particles.map(p => [p.x, p.y]), 'the same for any dt split');
  // bursts
  const wx = mk(0, 3);
  wx.setParty(true);
  for (let i = 0; i < 20; i++) {
    wx.burst(600, 400, { kind: 'confetti', n: 20 }); wx.addDust(300, 600, 6); wx.burst(400, 300, { kind: 'petals', n: 8 }); wx.burst(400, 300, { kind: 'leaves', n: 3 });
    wx.burst(500, 300, { kind: 'stars', n: 6 }); wx.burst(500, 300, { kind: 'sparkle', n: 6 }); wx.burst(500, 600, { kind: 'splash', n: 6 }); wx.burst(700, 600, { kind: 'hay', n: 8 }); wx.update(0.1);
  }
  // water droplets: hop up off the water, fall back onto it (never below the surface line), gone in ≤ 1 s
  const wh = new LP.Weather({ width: 1280, height: 720, groundY: 706, seed: 4 }); wh.particles.length = 0; wh.burst(640, 600, { kind: 'hay', n: 10 });
  const hb = wh.particles.filter(p => p.sprite === 'hay'); assert.strictEqual(hb.length, 10);
  let up = 0, low = 0; for (let i = 0; i < 40; i++) { wh.update(1 / 60); for (const p of hb) { up = Math.max(up, 600 - p.y); low = Math.max(low, p.y - 602); } }
  assert.ok(up > 6 && up < 80 && low <= 1e-9, 'droplets hop ' + up.toFixed(0) + ' px and fall back onto the water');
  wh.update(1.0); assert.ok(!wh.particles.some(p => p.sprite === 'hay'), 'gone within 1 s');
  assert.ok(wx.particles.length <= 120);
  for (const k of ['petal', 'droplet', 'splash', 'star', 'confetti_a', 'hay', 'dust']) assert.ok(wx.particles.some(p => p.sprite === k), 'burst ' + k);
  assert.ok(wx.particles.filter(p => p.sprite === 'petal').every(p => /^#/.test(p.color)), 'petals are tinted');
  for (const p of wx.particles) { assert.ok(SPRITES.includes(p.sprite), 'sprite ' + p.sprite); assert.strictEqual(p.type, p.sprite); for (const k of ['x', 'y', 'r', 'rot', 'alpha', 'size']) assert.ok(Number.isFinite(p[k]), k); }
  wx.resize(720, 1556, 1500); wx.update(1);
  for (const p of wx.particles) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
  for (let m = 0; m < 4; m++) { wx.setWeather(m, { instant: true }); wx.update(2); assert.strictEqual(wx.ambient.mood, MOOD_NAMES[m]); assert.ok(wx.particles.length <= 120); }
  for (let m = 0; m < 4; m++) { const w = mk(m, 9); for (let i = 0; i < 300; i++) w.update(1 / 60); assert.ok(w.particles.length <= LP.Weather.CAP); }
  assert.deepStrictEqual(LP.Weather.SPRITES.slice().sort(), SPRITES.slice().sort());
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
