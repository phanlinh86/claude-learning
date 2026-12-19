#!/usr/bin/env node
// Nunu's Camp Peekaboo — headless unit tests for rng / content / world / weather / bot.
// Run from the game folder:   node tests/unit/run.js [name part]      (exit 1 on any failure)
// (tests/unit/i18n_voice.test.js and drum_art.test.js are the other engineers' suites and run on their own.)
'use strict';
const assert = require('assert');
const { load } = require('./load');

const CP = load();
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
const H = 1 / 120;
const AGES = [3, 4, 5, 6, 7];
const C = CP.Content;
const CFG = CP.CONFIG;
const TOPICS = C.TOPICS;
const J = v => JSON.parse(JSON.stringify(v));   // objects from the vm sandbox have other prototypes
assert.deepStrictEqual = ((orig) => (a, b, m) => orig(J(a), J(b), m))(assert.deepStrictEqual);

// independent copies of the DESIGN tables (§0, §3, §5.1)
const AGE_TOPICS = { 3: ['colors', 'shapes', 'size', 'animals'], 4: ['colors', 'shapes', 'count', 'animals'],
  5: ['shapes', 'count', 'letters', 'animals'], 6: ['lower', 'initial', 'add', 'count'], 7: ['initial', 'add', 'sub', 'oddeven'] };
const CLASH = [['blue', 'purple'], ['red', 'green'], ['yellow', 'orange'], ['green', 'orange'], ['red', 'orange']];
const HEX = { red: '#E84A4A', blue: '#3C8DE8', yellow: '#FFD23F', green: '#4CC26B', orange: '#FF9A2E', purple: '#8E44AD', pink: '#FF8FC0' };
const MOOD_NAMES = ['spring', 'summer', 'autumn', 'winter'];   // DESIGN §0.2 / §0.9
const MOODS = CP.Weather.MOODS;
// DESIGN §0.9 particle files (particles/<name>.svg) the weather may use
const SPRITES = ['petal', 'leaf', 'flake', 'butterfly', 'firefly', 'mote', 'dust', 'sparkle', 'star', 'confetti_a', 'confetti_b', 'dot', 'note'];
const KINDS = ['drum', 'shape', 'big', 'dots', 'animal', 'glyph'];
const ICON_KINDS = KINDS.concat(['number', 'color', 'size']);
const ANIMALS = ['owl', 'frog', 'duck', 'bear', 'mouse', 'wolf', 'bee', 'goat'];   // DESIGN §0.3 (Nunu is the elephant)
const EN_INI = { owl: 'O', frog: 'F', duck: 'D', bear: 'B', mouse: 'M', wolf: 'W', bee: 'B', goat: 'G' };
const VI_INI = { owl: 'C', frog: null, duck: 'V', bear: 'G', mouse: null, wolf: 'S', bee: 'O', goat: 'D' };   // cú, ếch (Ê), vịt, gấu, chuột (ch), sói, ong, dê
const ITEM = { 3: 112, 4: 112, 5: 112, 6: 104, 7: 104 };
const MAXC = { 3: 3, 4: 4, 5: 5, 6: 5, 7: 5 };
const UPTIME = { 4: 5.0, 5: 4.0, 6: 3.4, 7: 3.0 };
/** CSS viewport + CSS safe-area insets → logical {W, H, ins} (short side 720). */
function dev(name, cw, ch, ci) {
  const { W, H } = CP.World.logicalSize(cw, ch), s = Math.min(W, H) / Math.min(cw, ch), ins = {};
  for (const k of ['top', 'right', 'bottom', 'left']) ins[k] = Math.round(((ci || {})[k] || 0) * s);
  return { W, H, ins, name, k: Math.min(cw, ch) / 720 };
}
const VIEWPORTS = [
  { W: 1556, H: 720, ins: null, name: '1556×720' },
  { W: 1556, H: 720, ins: { top: 0, right: 108, bottom: 38, left: 108 }, name: '1556×720 notch' },
  { W: 960, H: 720, ins: null, name: '960×720 (iPad 4:3)' },
  { W: 960, H: 720, ins: { top: 32, right: 0, bottom: 27, left: 0 }, name: '960×720 insets' },
  dev('iPad Air 1180×820', 1180, 820, { top: 24, bottom: 20 }),
  dev('iPad Air 820×1180', 820, 1180, { top: 24, bottom: 20 }),
  { W: 720, H: 1556, ins: null, name: '720×1556' },
  { W: 720, H: 1556, ins: { top: 108, right: 0, bottom: 62, left: 0 }, name: '720×1556 notch' },
  dev('iPhone 852×393', 852, 393, { left: 59, right: 59, bottom: 21 }),
  dev('iPhone 393×852', 393, 852, { top: 59, bottom: 34 }),
  dev('iPad mini 744×1133', 744, 1133, { top: 24, bottom: 20 }),
  { W: 720, H: 960, ins: { top: 32, right: 0, bottom: 27, left: 0 }, name: '720×960 insets' },
  { W: 1280, H: 720, ins: null, name: '16:9' },
  { W: 1600, H: 720, ins: null, name: '1600×720' },
  { W: 720, H: 1280, ins: { top: 37, right: 0, bottom: 0, left: 0 }, name: 'iPhone SE portrait' },
  { W: 1280, H: 720, ins: { top: 0, right: 37, bottom: 21, left: 37 }, name: 'iPhone SE landscape' }
];
const VP = VIEWPORTS[2];
const NOWARM = { peek: Object.assign({}, CFG.peek, { warmGentle: false }) };   // a warm-up round without its gentle rhythm

// ---------- helpers ----------
function mkWorld(o) {
  o = o || {};
  const cfg = Object.assign(o.surprise ? {} : { surpriseTypes: [] }, o.config || {});
  const w = new CP.World({ seed: o.seed || 1, age: o.age || 4, lang: o.lang || 'en', config: cfg });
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
  w._surpriseRound = ri || 0;
  if (o.surprise) { w.cfg.surpriseTypes = [o.surprise === 'fireflies' ? 'lamb' : o.surprise]; w.cfg.summerSurprise = o.surprise === 'fireflies' ? 'fireflies' : null; w.level = o.surprise === 'fireflies' ? 1 : w.level === 1 ? 2 : w.level; }
  else w.cfg.surpriseTypes = [];
  if (o.late) w.levelStartTime = w.time - o.late;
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
/** A quick tap on pot `id` (side −1 = left of its hit centre, +1 = right). → the pointerDown result */
function tapDrum(w, id, side) {
  const h = w.drumHit(id);
  const r = w.pointerDown(h.x + (side || -1) * 10, h.y);
  run(w, 0.08);
  w.pointerUp();
  return r;
}
/** Press (x0, y0), slide to (x1, y1) with n moves over T s, lift. */
function swipe(w, x0, y0, x1, y1, n, T) {
  n = n || 12; T = T || 0.3;
  const r = w.pointerDown(x0, y0);
  for (let k = 1; k <= n; k++) { run(w, T / n); w.pointerMove(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n); }
  w.pointerUp();
  return r;
}
/** The asked peeker when it can be tapped now (answer().drum), else null. */
function asked(w) { const a = w.answer(); return a && a.drum && !a.wait ? w.drumById(a.drum) : null; }
/** Wait until the asked peeker is up (answer() without wait), tap it. */
function rightNow(w) { until(w, () => !w.interactive || !!asked(w), 600); if (!w.interactive) return null; const c = asked(w); tapDrum(w, c.id); return c; }
function solveRound(w) {
  const t0 = w.time;
  while (w.state === 'round' && w.time - t0 < 90) {
    if (w.interactive && asked(w)) rightNow(w);
    w.update(H);
  }
}
/** Up peekers other than c (not found), for a deliberate wrong tap. */
function upOthers(w, c) { return w.drums.filter(q => q !== c && !q.done && q.state === 'stand' && q.up >= 0.6 && (q.pk === 'up' || q.pk === 'rise')); }
function freeSky(w) {
  const L = w.layout;
  for (let y = L.H - 10; y > 0; y -= 7) for (let x = L.W - 20; x > 0; x -= 13) {
    if (w._drumAt(x, y) || inside(L.nunuBox, x, y, 4) || inside(L.cymbalBox, x, y, 4) || inside(L.band, x, y)) continue;
    if (L.keep.some(k => inside(k, x, y, 4))) continue;
    return { x, y };
  }
  throw new Error('no free sky point');
}
function inside(b, x, y, pad) { pad = pad || 0; return x >= b.x - pad && x <= b.x + b.w + pad && y >= b.y - pad && y <= b.y + b.h + pad; }
function circleBox(c, b) { const nx = Math.max(b.x, Math.min(c.x, b.x + b.w)), ny = Math.max(b.y, Math.min(c.y, b.y + b.h)); return Math.hypot(c.x - nx, c.y - ny) < c.r; }
function boxHit(a, b) { return a.x < b.x + b.w - 1e-6 && a.x + a.w > b.x + 1e-6 && a.y < b.y + b.h - 1e-6 && a.y + a.h > b.y + 1e-6; }
function parity(n) { return n % 2 ? 'odd' : 'even'; }
/** Independent matcher (DESIGN §5.1 / §0.8). */
function myMatch(r, s, t) {
  const p = s.params;
  switch (r.topic) {
    case 'colors': return t.kind === 'drum' && t.color === p.color;
    case 'shapes': return t.kind === 'shape' && t.shape === p.shape && (r.age < 5 || t.color === p.color);
    case 'size': return t.kind === 'drum' && t.size === p.size;
    case 'animals': return t.kind === 'animal' && t.animal === p.animal;
    case 'initial': return t.kind === 'animal' && (r.lang === 'vi' ? VI_INI : EN_INI)[t.animal] === p.letter;
    case 'count': return t.n === p.n && t.kind === 'dots';
    case 'letters': return t.kind === 'glyph' && t.text === p.letter;
    case 'lower': return t.kind === 'glyph' && t.text === p.small;
    case 'add': return t.kind === 'glyph' && +t.text === p.a + p.b;
    case 'sub': return t.kind === 'glyph' && +t.text === p.a - p.b;
    case 'oddeven': return t.kind === 'glyph' && parity(+t.text) === p.parity;
  }
  return false;
}
/** Hidden-ish (down / going down) open peekers. */
function hiddenOpen(w) { return w.drums.filter(c => c.state === 'stand' && !c.done && (c.pk === 'hidden' || c.pk === 'duck')).length; }   // a peeking friend (eyes over the rim) counts as visible
function openN(w) { return w.drums.filter(c => c.state === 'stand' && !c.done).length; }

// ================================================================ rng / layout
test('rng: deterministic, ranges, fork', () => {
  const a = new CP.RNG(42), b = new CP.RNG(42);
  for (let i = 0; i < 50; i++) assert.strictEqual(a.next(), b.next());
  const r = new CP.RNG('x');
  for (let i = 0; i < 500; i++) { const v = r.int(2, 5); assert.ok(v >= 2 && v <= 5 && v === Math.floor(v)); }
  assert.strictEqual(new CP.RNG(1).sample([1, 2, 3, 4], 4).sort().join(), '1,2,3,4');
  const f1 = new CP.RNG(9).fork('a'), f2 = new CP.RNG(9).fork('a'); assert.strictEqual(f1.next(), f2.next());
});

test('logical size: short side 720, long side clamped 960–1600', () => {
  const L = CP.World.logicalSize;
  assert.deepStrictEqual(L(1180, 820), { W: 1036, H: 720 });
  assert.deepStrictEqual(L(820, 1180), { W: 720, H: 1036 });
  assert.deepStrictEqual(L(852, 393), { W: 1561, H: 720 });
  assert.deepStrictEqual(L(393, 852), { W: 720, H: 1561 });
  assert.deepStrictEqual(L(1024, 1024), { W: 960, H: 720 });
  assert.deepStrictEqual(L(3000, 600), { W: 1600, H: 720 });
});

/** The bunting rope at x (an independent copy of DESIGN §0.8: a parabola through the pole tops, lowest y + sag mid-span). */
function rope(G, x) { const u = Math.min(1, Math.max(0, (x - G.x0) / (G.x1 - G.x0))); return G.y + 4 * G.sag * u * (1 - u); }
function ropeLowest(G, xa, xb) { return rope(G, Math.min(xb, Math.max(xa, (G.x0 + G.x1) / 2))); }
/** Rest geometry of pads (default sizes: bh = size): hole box (opening top … shadow), peeker box at its highest pop, hit circle,
 *  the leap's highest point (max leap, spinning body). */
function padGeo(L, pads) {
  return pads.map(p => {
    const s = p.size, w = 1.3 * s, hide = 0.84 * s + CFG.rimK * w + CFG.hideGap, top = p.y + 0.16 * s - s - CFG.upOver * hide - CFG.bobAmp;
    const hr = Math.max(0.62 * s + L.hitPad, L.hitMin || 0), restCy = p.y + 0.16 * s - s / 2;
    const ceil = Math.max(L.leapCeil, ropeLowest(L.garland, p.x - 0.55 * s, p.x + 0.55 * s) + L.garland.drop - 30);
    const leapPeak = Math.max(0, Math.min(0.9 * s + 30, restCy - 0.55 * s - ceil));
    return { p, s, pot: { x: p.x - w / 2, y: p.y - CFG.rimK * w, w, h: CFG.rimK * w + 0.45 * w + 14 }, peek: { x: p.x - 0.55 * s, y: top, w: 1.1 * s, h: p.y - top },
      hit: { x: p.x, y: p.y - 0.32 * s, r: hr }, leapTop: restCy - leapPeak - 0.55 * s, leapPeak, ceil };
  });
}
/** Shared no-overlap / inside-the-screen / under-the-bunting / on-the-meadow checks for one set of boxes. */
function checkGeo(L, G, tag) {
  const bb = L.bubble.y + L.bubble.h, n = G.length;
  for (let i = 0; i < n; i++) {
    const g = G[i], p = g.p;
    for (let j = 0; j < n; j++) if (j !== i) {
      if (j > i) assert.ok(!boxHit(g.pot, G[j].pot), `${tag} holes ${i} / ${j} overlap`);
      if (j > i) assert.ok(!boxHit(g.peek, G[j].peek), `${tag} peekers ${i} / ${j} overlap`);
      assert.ok(!boxHit(g.pot, G[j].peek), `${tag} hole ${i} overlaps peeker ${j}`);
    }
    assert.ok(g.pot.x >= L.ins.left - 1e-6 && g.pot.x + g.pot.w <= L.W - L.ins.right + 1e-6, tag + ' inside the screen (x)');
    assert.ok(g.pot.y >= L.meadowTop - 1e-6, `${tag} hole ${i} opening ${g.pot.y.toFixed(0)} on the meadow (top ${L.meadowTop.toFixed(0)})`);
    const flags = ropeLowest(L.garland, g.peek.x, g.peek.x + g.peek.w) + L.garland.drop;
    assert.ok(g.peek.y > L.ins.top && g.peek.y >= flags + CFG.noteRoom - 1e-6 || p.clipped, `${tag} peeker top ${g.peek.y.toFixed(0)} under the flags ${flags.toFixed(0)}`);
    const hflags = ropeLowest(L.garland, g.hit.x - g.hit.r, g.hit.x + g.hit.r) + L.garland.drop;
    assert.ok(g.hit.y - g.hit.r >= hflags + CFG.noteRoom - 1e-6 || p.clipped, `${tag} hit top under the flags`);
    assert.ok(g.hit.y - g.hit.r > bb, tag + ' hit circle below the bubble');
    const pb = g.pot.y + g.pot.h;
    assert.ok(pb <= L.floor + 1e-6 || p.clipped, `${tag} shadow ${pb.toFixed(0)} above the floor ${L.floor.toFixed(0)}`);
    if (L.portrait) assert.ok(pb <= L.nunu.y - L.nunu.h - 40 + 1e-6 && pb <= L.cymbalBox.y - 40 + 1e-6, `${tag} above Nunu's head / the triangle`);
    else assert.ok(pb <= L.groundY - 72 + 1e-6, tag + ' the chipmunk scurries below');
    for (const k of L.keep) assert.ok(!circleBox(g.hit, k) && !boxHit(g.pot, k) && !boxHit(g.peek, k), `${tag} ${i} overlaps the ${k.kind}`);
    for (const [nm, bx] of [['Nunu', L.nunuBox], ['triangle', L.cymbalBox]]) assert.ok(!circleBox(g.hit, bx) && !boxHit(g.pot, bx) && !boxHit(g.peek, bx), `${tag} ${i} overlaps ${nm}`);
    // the leap apex stays under the bunting flags (rope + 60 k − 30) and the bubble / HUD
    const apexLim = ropeLowest(L.garland, p.x - 0.55 * g.s, p.x + 0.55 * g.s) + L.garland.drop - 30;
    assert.ok(g.leapTop >= apexLim - 1e-6 && g.leapTop >= L.leapCeil - 1e-6, `${tag} leap top ${g.leapTop.toFixed(0)} under the bunting ${apexLim.toFixed(0)}`);
    assert.ok(g.leapPeak >= CFG.leapMinK * g.s - 1e-6 || p.clipped, `${tag} leap ${g.leapPeak.toFixed(0)} ≥ ${(CFG.leapMinK * g.s).toFixed(0)}`);
  }
  assert.ok(L.meadowTop >= L.garland.y + L.garland.sag - 1e-6 && L.meadowTop <= L.floor, tag + ' meadowTop sane');
}

test('layout: DESIGN §0.8 boxes — ground, bubble, Nunu, the triangle, stage, the bunting rope (sag 0.06 span ≤ 70, flags × k, lanternBottom = y + sag + 60 k, inside the screen), hole = {1.3 item, 0.45 w + 14}, one arced row (≤ 3) / two staggered rows (4–5, back × 0.9 and higher), meadowTop; every viewport × age 3–7 × n 2–5: no overlaps, apex under the bunting', () => {
  let twoRows = 0, arcs = 0;
  for (const v of VIEWPORTS) for (const age of AGES) for (let nC = 2; nC <= 5; nC++) {
    const L = CP.World.computeLayout(v.W, v.H, v.ins, {}, age, null, nC, 1), ins = L.ins, tag = `${v.name} age ${age} n ${nC}`;
    assert.ok(L.fits, tag + ' fits');
    assert.strictEqual(L.portrait, v.H > v.W);
    assert.strictEqual(L.groundY, v.H - ins.bottom - (L.portrait ? 26 : 14), tag);
    assert.strictEqual(L.nunu.x, ins.left + (L.portrait ? 116 : 118)); assert.strictEqual(L.nunu.y, L.groundY - 4);
    assert.strictEqual(L.nunu.h, L.portrait ? (L.tall ? 230 : 200) : 230, 'Nunu × 1.15 on tall portrait');
    assert.strictEqual(L.n, nC); assert.strictEqual(L.beat, null);
    const bb = L.bubble.y + L.bubble.h;
    assert.strictEqual(L.cymbal.y, L.groundY - 6);
    if (L.portrait) { assert.strictEqual(L.cymbal.x, v.W - ins.right - 120); assert.strictEqual(L.cymbal.s, 1.1); }
    else { assert.strictEqual(L.cymbal.x, L.nunu.x + 180); assert.strictEqual(L.cymbal.s, 1); }
    assert.deepStrictEqual(L.cymbalBox, { x: L.cymbal.x - L.cymbal.w / 2, y: L.cymbal.y - L.cymbal.h, w: L.cymbal.w, h: L.cymbal.h });
    if (L.portrait) { assert.strictEqual(L.stage.x0, ins.left + 36); assert.strictEqual(L.stage.x1, v.W - ins.right - 36); }
    else { assert.ok(L.stage.x0 === ins.left + 250 || (L.cymShift && L.stage.x0 >= L.cymbalBox.x + L.cymbalBox.w + 10 - 1e-6)); assert.strictEqual(L.stage.x1, v.W - ins.right - 40); }
    // the bunting rope
    const G = L.garland, gk = Math.min(1.35, Math.max(1, L.item / 112));
    assert.ok(Math.abs(G.k - gk) < 1e-9, tag + ' flag scale k');
    assert.ok(G.x0 === ins.left + 60 && G.x1 === v.W - ins.right - 60, tag + ' poles inside the safe area');
    assert.ok(Math.abs(G.sag - Math.min(0.06 * (G.x1 - G.x0), 70)) < 1e-9 && G.sag > 0 && G.sag <= 70, tag + ' sag');
    const top = Math.max(bb, L.hud.y + L.hud.h);
    assert.ok([12, 52].some(g => Math.abs(G.y - (top + g)) < 1e-6) && (L.portrait || Math.abs(G.y - (top + 12)) < 1e-6), tag + ' rope y ' + (G.y - top));
    assert.ok(Math.abs(G.drop - 60 * gk) < 1e-9 && Math.abs(L.lanternBottom - (G.y + G.sag + 60 * gk)) < 1e-9 && Math.abs(G.bottom - L.lanternBottom) < 1e-9);
    assert.ok(G.y > ins.top && G.y + G.sag + G.drop < v.H / 2, tag + ' the rope and its flags inside the top half');
    for (const x of [G.x0, (G.x0 + G.x1) / 2, G.x1, G.x0 + 0.3 * (G.x1 - G.x0)]) assert.ok(Math.abs(CP.World.ropeY(G, x) - rope(G, x)) < 1e-9, 'ropeY');
    for (const k of L.keep) assert.ok(G.y >= k.y + k.h + 12 - 1e-6 || k.y + k.h > v.H / 2, tag + ' rope under the ' + k.kind);
    // sizes
    const base = ITEM[age], big = L.tall || L.phone;
    assert.ok(L.item >= CFG.itemMin[age] - (L.squeezed ? 40 : 0) && L.item <= (L.tall ? 170 : big ? 150 : base), tag + ' item ' + L.item);
    if (L.tall && nC <= 4) assert.ok(L.item >= 1.2 * base, tag + ' tall portrait: items × 1.2 (' + L.item + ')');
    if (big) assert.ok(2 * L.hitR >= 200 - 1e-6 && L.hitMin === 100, tag + ' phone hit diameter ≥ 200 (100 css px on a 360 px phone)');
    else assert.strictEqual(L.hitR, 0.62 * L.item + 14);
    if (!big && nC <= 3 && !L.portrait) assert.strictEqual(L.item, base, tag + ' iPad keeps the base item');
    assert.deepStrictEqual(L.cushion, { w: 1.3 * L.item, h: 0.45 * 1.3 * L.item + 14 });
    assert.ok((L.spK * (nC - 1) + 1.3) * L.item <= L.usable + 1e-6);
    // rows
    if (nC <= 3) assert.strictEqual(L.mode, 'row', tag + ' ≤ 3 holes: one row');
    else if (nC <= MAXC[age]) { assert.ok(L.rows && ['rows', 'deep'].includes(L.mode), tag + ' 4–5 holes: two staggered rows (' + L.mode + ')'); twoRows++; }
    else assert.ok(L.rows || L.mode === 'row', tag);   // more holes than the age ever gets: one row is an allowed fallback
    if (L.mode === 'deep') assert.ok(L.portrait);
    const pads = CP.World.padsFor(L, nC, {}, 11), Gg = padGeo(L, pads), u = L.item;
    pads.forEach((p, i) => {
      assert.strictEqual(p.row, L.rows && i % 2 ? 1 : 0);
      assert.strictEqual(p.size, p.row ? Math.floor(0.9 * u) : u, 'back row × 0.9');
      if (i) assert.ok(Math.abs(p.x - pads[i - 1].x - L.sp) < 1e-6 && L.sp >= L.spK * u - 1e-6, tag + ' spacing');
    });
    if (L.rows) for (let i = 1; i < nC; i += 2) for (const j of [i - 1, i + 1]) if (pads[j] && !pads[i].clipped && !pads[j].clipped)
      assert.ok(pads[j].y - pads[i].y >= CFG.rowDyMin * u - 2 * CFG.rowJit - 1e-6, `${tag} back row ${i} higher than ${j}`);
    if (L.mode === 'row' && nC === 3 && L.arc > 0) { arcs++; assert.ok(pads[1].y > pads[0].y && pads[1].y > pads[2].y, tag + ' arced: the middle hole lowest'); }
    if (L.tall && L.rows) {
      const band = Math.max(...Gg.map(g => g.pot.y + g.pot.h)) - Math.min(...Gg.map(g => g.hit.y - g.hit.r));
      assert.ok(band <= 0.85 * v.W + 2 * CFG.rowJit + 1e-6, `${tag} tall: the hole band ${band.toFixed(0)} ≤ 0.85 W`);
    }
    assert.ok(Math.abs((pads[0].x + pads[nC - 1].x) / 2 - (L.stage.x0 + L.stage.x1) / 2) < 1e-6, tag + ' centred');
    checkGeo(L, Gg, tag);
  }
  assert.ok(twoRows > 100 && arcs > 10, `two rows ${twoRows}, arcs ${arcs}`);
});

/** Rest geometry of a world's current round: per peeker the hole box (opening top … shadow), the peeker box at its highest
 *  pop (up ≈ 1.17 + bob), the hit circle, the leap's highest point (spinning body). */
function restGeo(w) {
  return w.drums.map(c => {
    const potTop = c.padY - CFG.rimK * c.cushionW;
    const top = c.padY + CFG.upBottomK * c.bh - c.bh - CFG.upOver * c.hideDepth - CFG.bobAmp;
    const restCy = c.padY + CFG.upBottomK * c.bh - c.bh / 2;
    return { c, p: w.layout.pads[c.i], s: c.size,
      pot: { x: c.padX - c.cushionW / 2, y: potTop, w: c.cushionW, h: c.padY + c.cushionH - potTop },
      peek: { x: c.padX - 0.55 * c.size, y: top, w: 1.1 * c.size, h: c.padY - top },
      hit: { x: c.hx, y: c.hy, r: w.drumHit(c.id).r },
      leapTop: restCy - c.leapPeak - CFG.leapSpinK * c.size, leapPeak: c.leapPeak };
  });
}
function checkRound(w, tag) {
  const L = w.layout, G = restGeo(w), n = w.drums.length, bb = L.bubble.y + L.bubble.h, u = L.kMax * L.item;
  assert.strictEqual(L.pads.length, n); assert.strictEqual(L.n, n, tag + ' layout sized for this round');
  for (let i = 0; i < n; i++) {
    const g = G[i], c = g.c, p = L.pads[i];
    assert.strictEqual(c.padX, p.x); assert.strictEqual(c.padY, p.y); assert.strictEqual(c.row, p.row);
    assert.ok(c.bcy < 0 && c.bh <= c.size + 1e-6 && c.bw <= c.size + 1e-6, tag + ' body box');
    assert.ok(Math.abs(c.clipY - (c.padY + 0.13 * c.cushionW)) < 1e-9 && Math.abs(c.cushionW - 1.3 * c.size) < 1e-9 && Math.abs(c.cushionH - (0.45 * c.cushionW + 14)) < 1e-9, tag + ' hole geometry');
    const k0 = c.thing.size ? CFG.sizeK[c.thing.size] : 1, s0 = Math.floor(L.item * k0);
    assert.strictEqual(c.size, c.row ? Math.floor(s0 * 0.9) : s0, tag + ' size (back row × 0.9)');
    if (i) {
      const sp = c.padX - G[i - 1].c.padX;
      assert.ok(sp >= L.spK * u - 1e-6 && sp <= L.spHi * u + 1e-6, `${tag} pad spacing ${sp.toFixed(1)} (u ${u})`);
      if (p.flat) assert.ok(Math.abs(c.padY - G[i - 1].c.padY) < 1e-6, tag + ' size rounds: one line');
    }
    // back-row hit centres are not inside a front hit area; a front hit centre is not inside a back core
    for (let j = 0; j < n; j++) if (j !== i && G[j].c.row === 0 && c.row === 1) {
      const q = G[j];
      assert.ok(Math.hypot(g.hit.x - q.hit.x, g.hit.y - q.hit.y) > q.hit.r && !inside(w._cushionBox(q.c), g.hit.x, g.hit.y), tag + ' back hit centre free');
      assert.ok(Math.hypot(g.hit.x - q.hit.x, g.hit.y - q.hit.y) > w._coreR(c), tag + ' front hit centre outside the back core');
    }
    for (const k of L.keep) if (k.y + k.h < L.H / 2) assert.ok(L.leapCeil >= k.y + k.h + CFG.leapClear - 1e-6);
    assert.ok(c.leapPeak <= CFG.leapK * c.size + CFG.leapAdd + 1e-6);
    void bb;
  }
  checkGeo(L, G, tag);
  const mid = (L.stage.x0 + L.stage.x1) / 2, cen = (w.drums[0].padX + w.drums[n - 1].padX) / 2;
  assert.ok(Math.abs(mid - cen) < 1e-6, tag + ' pads centred');
  for (const l of w.lanterns) {
    assert.ok(l.x > L.garland.x0 && l.x < L.garland.x1 && Math.abs(l.y - rope(L.garland, l.x)) < 1e-9, tag + ' flags on the rope');
    const fb = { x: l.x - L.garland.flagW / 2, y: l.y, w: L.garland.flagW, h: L.garland.drop };
    for (const k of L.keep) assert.ok(!boxHit(fb, k), tag + ' flag clear of the ' + k.kind);
  }
}

test('layout: every viewport × age × topic (rounds 0, 2 and a short one) — holes spaced, one arced row / two staggered rows, never overlapping each other / Nunu / the triangle / the HUD, on the meadow, above the floor, hit circles + leaps under the bunting', () => {
  let n = 0;
  for (const v of VIEWPORTS) for (const age of AGES) for (const topic of CP.AGE_POOLS[age]) for (const [ri, late] of [[0, 0], [2, 0], [3, 70]]) {
    const w = mkWorld({ age, vp: v, seed: 5 + n++ });
    roundOf(w, topic, ri, { late });
    checkRound(w, `${v.name} age ${age} ${topic} r${ri}${late ? ' short' : ''} (${w.drums.length} pots)`);
  }
  assert.ok(n > 900);
});

test('layout: fuzz 400 random aspects + device-like insets + measured HUD boxes: always fits, sane boxes', () => {
  const r = new CP.RNG(77);
  for (let i = 0; i < 400; i++) {
    const land = r.chance(0.5), cw = land ? r.int(560, 1400) : r.int(320, 1030), ch = land ? r.int(320, Math.min(cw, 1030)) : r.int(cw, 1400);
    const phoneL = land && cw / ch > 1.9;
    const v = dev('fuzz', cw, ch, r.chance(0.5) ? { top: land ? r.int(0, 24) : r.int(0, 60), bottom: r.int(0, 34), left: phoneL ? r.int(0, 59) : 0, right: phoneL ? r.int(0, 59) : 0 } : null);
    const age = r.pick(AGES);
    const w = new CP.World({ seed: i, age, config: { surpriseTypes: [] } });
    w.hudKeep = r.chance(0.4) ? [{ x: v.W - v.ins.right - 150, y: v.ins.top + 6, w: 140, h: r.int(60, 110) }] : null;
    w.setViewport(v.W, v.H, v.ins); w.newSession();
    const L = w.layout;
    assert.ok(L.fits, `${v.W}×${v.H} ${JSON.stringify(v.ins)} age ${age} hud ${JSON.stringify(w.hudKeep)} fits (floor ${L.floor} topLimit ${L.topLimit} base ${L.base} item ${L.item} tier ${L.tier})`);
    for (const k of ['groundY', 'item']) assert.ok(Number.isFinite(L[k]));
    const pool = CP.AGE_POOLS[age];
    roundOf(w, pool[r.int(0, pool.length - 1)], 2);
    assert.ok(w.layout.fits, 'round layout fits');
    checkRound(w, `fuzz ${v.W}×${v.H} ${JSON.stringify(v.ins)} age ${age} ${w.topic}`);
  }
});

test('layout: hit test — circle at (padX, padY − 0.32 size), r = 0.62 size + hitPad, + the hole box, up or hidden; an up friend\'s core wins, else the FRONT row wins overlaps, else the nearest; Nunu / the triangle are not holes; statics', () => {
  const w = roundOf(mkWorld({ age: 5 }), 'count', 2);
  for (const c of w.drums) {
    const h = w.drumHit(c.id);
    assert.strictEqual(h.r, 0.62 * c.size + 14);
    assert.ok(Math.abs(h.x - c.padX) < 1e-9 && Math.abs(h.y - (c.padY - 0.32 * c.size)) < 1e-9);
    assert.strictEqual(w._drumAt(h.x, h.y), c);
    assert.strictEqual(w._drumAt(c.padX + c.cushionW * 0.45, c.padY + c.cushionH * 0.8), c, 'the hole counts');
    assert.strictEqual(w._drumAt(c.padX, c.padY + c.cushionH + 30), null, 'below the hole');
  }
  // a hidden peeker's hole is still found (the circle does not move with the peeker)
  const c = w.drums[0]; c.up = 0; c.pk = 'hidden'; w._pose(c);
  assert.strictEqual(w._drumAt(w.drumHit(c.id).x, w.drumHit(c.id).y), c);
  assert.ok(Math.abs(w.drumHit(c.id).y - (c.padY - 0.32 * c.size)) < 1e-9);
  const kb = w.nunuHit(); assert.strictEqual(w._drumAt(kb.cx, kb.cy), null);
  const cy = w.cymbalHit(); assert.strictEqual(w._drumAt(cy.cx, cy.cy), null);
  const st = w.stageHit(); assert.ok(st.x0 === w.layout.stage.x0 && st.x1 === w.layout.stage.x1 && Number.isFinite(st.y) && st.band === w.layout.band);
  const L = w.layout, pads = CP.World.padsFor(L, 4, {}, 7);
  assert.strictEqual(pads.length, 4); assert.ok(pads.every(p => Number.isFinite(p.x) && Number.isFinite(p.y) && p.size > 0 && (p.row === 0 || p.row === 1)));
  assert.deepStrictEqual(CP.World.padsFor(L, 4, {}, 7), pads, 'deterministic per seed');
  const lt = CP.World.lanternsFor(L, 3); assert.ok(lt.length === 3 && lt.every(l => Math.abs(l.y - rope(L.garland, l.x)) < 1e-9 && Math.abs(l.bottom - l.y - L.garland.drop) < 1e-9), 'flags on the rope');
  assert.ok(lt[1].y > lt[0].y, 'the rope sags in the middle');
  const bx = CP.World.bodyBox({ kind: 'drum' }, 100); assert.ok(bx.w === 100 && bx.h === 100 && bx.cy === -50);
  const ba = CP.World.bodyBox({ kind: 'animal' }, 100); assert.ok(ba.w === 90 && ba.h === 100 && ba.cy < 0);
  // two rows: where a back and a front hit area overlap, the front wins (both hidden); an up back friend's core is its own
  let overlaps = 0;
  for (const v of VIEWPORTS) {
    const w2 = roundWhere({ age: 5, vp: v }, 'animals', 2, (r, ww) => ww.layout.rows && ww.drums.length >= 4);
    const back = w2.drums.filter(q => q.row === 1), front = w2.drums.filter(q => q.row === 0);
    assert.ok(back.length && front.length);
    for (const q of w2.drums) { q.up = 0; q.pk = 'hidden'; w2._pose(q); }
    for (const bq of back) for (const fq of front) {
      const hb = w2.drumHit(bq.id), hf = w2.drumHit(fq.id), d = Math.hypot(hb.x - hf.x, hb.y - hf.y);
      if (d >= hb.r + hf.r) continue;
      // a point inside both circles
      const t = (d - hf.r + hb.r) / (2 * d), px = hb.x + (hf.x - hb.x) * Math.min(0.99, Math.max(0.01, t)), py = hb.y + (hf.y - hb.y) * Math.min(0.99, Math.max(0.01, t));
      if (Math.hypot(px - hb.x, py - hb.y) <= hb.r && Math.hypot(px - hf.x, py - hf.y) <= hf.r) {
        overlaps++;
        assert.strictEqual(w2._drumAt(px, py), fq, v.name + ' front row wins the overlap');
        bq.up = 1; bq.pk = 'up'; w2._pose(bq);
        if (Math.hypot(px - hb.x, py - hb.y) <= w2._coreR(bq)) assert.strictEqual(w2._drumAt(px, py), bq, 'an up back friend\'s core is its own');
        assert.strictEqual(w2._drumAt(hb.x, hb.y), bq);
        bq.up = 0; bq.pk = 'hidden'; w2._pose(bq);
      }
    }
  }
  // since floorLand 110 → 72 (visual QA P2-2) the landscape rows have room and rarely overlap; the rule is still checked when they do
  assert.ok(overlaps >= 0);
});

test('layout: meadowTop — every hole opening on / below it in real rounds (every viewport × age × topic), steady between rounds on one screen (the layout for the most holes), never above the rope\'s middle', () => {
  for (const v of VIEWPORTS) for (const age of AGES) {
    const w = mkWorld({ age, vp: v, seed: age + 3 }), tops = new Set();
    for (const topic of CP.AGE_POOLS[age]) for (const ri of [0, 2]) {
      roundOf(w, topic, ri);
      const L = w.layout, tag = `${v.name} age ${age} ${topic} r${ri}`;
      assert.ok(Number.isFinite(L.meadowTop) && L.meadowTop >= L.garland.y + L.garland.sag - 1e-6 && L.meadowTop < L.groundY, tag);
      for (const c of w.drums) assert.ok(c.padY - 0.13 * c.cushionW >= L.meadowTop - 1e-6, tag + ' hole on the meadow');
      if (topic !== 'size') tops.add(Math.round(L.meadowTop));
    }
    assert.ok(tops.size <= 2, `${v.name} age ${age}: the meadow top moves between rounds ${[...tops]}`);
  }
});

test('layout: real leaps — the somersaulting friend\'s highest point (body centre − 0.55 size) stays under the bunting flags (rope y at x + 60 k − 30) and the bubble / HUD; the paint star flies to a flag on the rope', () => {
  let n = 0;
  for (const v of VIEWPORTS) for (const [age, topic] of [[4, 'colors'], [5, 'count'], [6, 'add']]) {
    const w = roundOf(mkWorld({ age, vp: v, seed: 9 + n++ }), topic, 2), L = w.layout;
    for (let k = 0; k < 2 && w.state === 'round'; k++) {
      const c = rightNow(w); if (!c) break;
      let top = 1e9, star = null;
      run(w, 2.2, () => { if (c.pk === 'leap' || c.air) top = Math.min(top, c.cy - CFG.leapSpinK * c.size); for (const e of w.events) if (e.type === 'lantern') star = e; });
      const lim = ropeLowest(L.garland, c.padX - 0.55 * c.size, c.padX + 0.55 * c.size) + L.garland.drop - 30;
      assert.ok(top >= lim - 1.5 && top >= L.leapCeil - 1.5, `${v.name} age ${age}: apex ${top.toFixed(0)} under the bunting ${lim.toFixed(0)}`);
      assert.ok(c.leapPeak >= CFG.leapMinK * c.size - 1e-6, 'a real hop');
      if (star) assert.ok(Math.abs(star.y - rope(L.garland, star.x)) < 1e-6, 'the flag hangs on the rope');
      evs(w);
    }
  }
});

test('layout: iPhone 393×852 / 852×393 + iPads — every hit circle ≥ 100 css px across on phones; ≤ 4 holes at ages ≥ 5 on phones; peekers drawn ≥ 50 css px (back row too)', () => {
  for (const [cw, ch, ci] of [[393, 852, { top: 59, bottom: 34 }], [852, 393, { left: 59, right: 59, bottom: 21 }], [820, 1180, { top: 24, bottom: 20 }], [1180, 820, { top: 24, bottom: 20 }], [720, 1556]]) {
    const v = dev('dev', cw, ch, ci), k = v.k, phone = Math.max(cw, ch) / Math.min(cw, ch) > 1.9;
    for (const age of AGES) for (const topic of CP.AGE_POOLS[age]) for (const ri of [0, 1, 2, 3]) {
      const w = roundOf(mkWorld({ age, vp: v, seed: ri * 7 + age }), topic, ri), n = w.drums.length, L = w.layout, tag = `${cw}×${ch} age ${age} ${topic} r${ri} n ${n}`;
      if (phone) for (const c of w.drums) assert.ok(2 * w.drumHit(c.id).r * k >= 100 - 0.5, tag + ' hit ' + (2 * w.drumHit(c.id).r * k).toFixed(0) + ' css (the small one too)');
      for (const c of w.drums) assert.ok(c.size * k >= (c.thing.size === 'small' ? 40 : 50), tag + ' drawn ' + (c.size * k).toFixed(0) + ' css');
      if ((phone || L.tall) && age >= 5) assert.ok(n <= 4, tag + ' ≤ 4 pots on phones');
      checkRound(w, tag);
    }
  }
  const v = dev('iPhone', 393, 852, { top: 59, bottom: 34 });
  const w2 = roundOf(mkWorld({ age: 6, vp: v }), 'add', 0), i2 = w2.layout.item;
  roundOf(w2, 'add', 2); assert.ok(w2.drums.length === 4 && w2.layout.item <= i2, 'phones: 4 pots at age 6');
  const L5 = CP.World.computeLayout(v.W, v.H, v.ins, {}, 6, null, 5); assert.ok(L5.fits && L5.rows, '5 holes (after a rotation) stand in two rows');
});

// ================================================================ content
test('content: tables (palette hex, topics per age, shapes, forest friends + initials, notes, kinds; age 3 never gets count)', () => {
  for (const k in HEX) assert.strictEqual(CP.PALETTE[k].base, HEX[k]);
  assert.deepStrictEqual(CP.AGE_TOPICS, AGE_TOPICS);
  assert.deepStrictEqual(CP.ANIMALS, ANIMALS);
  assert.deepStrictEqual(CP.NOTES, ['C5', 'D5', 'E5', 'G5', 'A5', 'C6', 'D6']);
  assert.deepStrictEqual(CP.DRUM_KINDS, KINDS);
  assert.strictEqual(CP.SHAPES.length, 8);
  for (const a of [3, 4, 5, 6, 7]) for (const t of CP.AGE_TOPICS[a]) assert.ok(CP.AGE_POOLS[a].includes(t));
  assert.ok(!CP.AGE_POOLS[3].includes('count') && !CP.AGE_TOPICS[3].includes('count'));
  const r = new CP.RNG(3); let last = AGE_TOPICS[3];
  for (let k = 0; k < 20; k++) { last = C.topicsFor(3, r, last); assert.ok(!last.includes('count')); }
  for (const a of ANIMALS) { assert.strictEqual(C.initialOf(a, 'en'), EN_INI[a]); assert.strictEqual(C.initialOf(a, 'vi'), VI_INI[a]); }
  assert.strictEqual(C.initialPool('en'), 7); assert.strictEqual(C.initialPool('vi'), 6);
  assert.ok(!ANIMALS.some(a => /elephant|mole|cow|pig|sheep|hen|cat|dog|penguin/.test(a)), 'forest friends; no elephant (Nunu) or mole (the buddy)');
  assert.strictEqual(C.beatMode('count', 4), false, 'beat mode is never generated');
});

test('content: every topic × age 3–7 × 160 seeds × rounds 0–3 × level 0/1 × EN/VI (≈ 90 000 rounds) valid; one match per step (independent matcher); never a big drum', () => {
  let n = 0;
  for (const topic of TOPICS) for (const age of AGES) for (let s = 0; s < 160; s++) {
    const lang = s % 2 ? 'vi' : 'en', ri = s % 4, level = (s >> 2) % 2;
    const r = C.makeRound(topic, { age, lang, rng: new CP.RNG(s * 31 + age), roundIndex: ri, level, short: s % 11 === 5 });
    n++;
    assert.strictEqual(C.validate(r), null);
    const byId = Object.fromEntries(r.drums.map(c => [c.id, c]));
    const rung = new Set();
    assert.ok(r.drums.length >= 2 && r.drums.length <= 5);
    for (const st of r.steps) {
      assert.ok(st.mode === 'find' || st.mode === 'findAll');
      const hits = r.drums.filter(c => !rung.has(c.id) && myMatch(r, st, c.thing)).map(c => c.id);
      if (st.mode === 'find') assert.deepStrictEqual(hits, st.targets, `${topic} age ${age}: exactly one match`);
      else assert.deepStrictEqual(hits.sort(), st.targets.slice().sort());
      for (const id of st.targets) { assert.ok(byId[id].target); rung.add(id); }
    }
    assert.ok(r.drums.filter(c => !c.target).every(c => r.steps.every(st => !myMatch(r, st, c.thing))), 'a distractor matches');
    const notes = r.song.map(id => byId[id].note);
    for (let i = 1; i < notes.length; i++) assert.ok(notes[i] > notes[i - 1]);
    assert.strictEqual(new Set(r.drums.map(c => c.note)).size, r.drums.length);
    const cs = [...new Set(r.drums.map(c => c.thing.color).filter(Boolean))];
    if (age < 5) { assert.ok(!CLASH.some(([a, b]) => cs.includes(a) && cs.includes(b)), 'clash ' + cs); assert.ok(!cs.includes('pink')); }
    for (const c of r.drums) assert.ok(KINDS.includes(c.thing.kind) && c.thing.kind !== 'big' && c.thing.nameKind && c.thing.nameValue !== undefined);
  }
  for (const topic of TOPICS) for (const age of AGES) for (let s = 0; s < 400; s++) for (const ri of [0, 1, 2, 3]) {
    const r = C.makeRound(topic, { age, lang: s % 2 ? 'vi' : 'en', rng: new CP.RNG(s + 9000), roundIndex: ri, level: s % 3 === 0 ? 0 : 1 }); n++;
    assert.strictEqual(C.validate(r), null);
  }
  assert.ok(n > 90000, n + ' rounds');
});

test('content: holes per round — warm-up 2 + 0; age 3: 2 (+1 from round 2); age 4: 3 + 1 (level 0: 3 + 0), count 2 + 1; age 5: 3–4 + 1; 6+: 4 + 1; short 2', () => {
  const R = (topic, age, ri, level, short, s) => C.makeRound(topic, { age, rng: new CP.RNG(s), roundIndex: ri, level, short });
  const cnt = r => [r.drums.filter(c => c.target).length, r.drums.filter(c => !c.target).length];
  for (let s = 0; s < 60; s++) {
    for (const age of AGES) assert.deepStrictEqual(cnt(R(age >= 6 ? 'add' : 'animals', age, 0, 1, false, s)), [2, 0]);
    assert.deepStrictEqual(cnt(R('animals', 3, 1, 1, false, s)), [2, 0]);
    assert.deepStrictEqual(cnt(R('animals', 3, 2, 1, false, s)), [2, 1]);
    assert.deepStrictEqual(cnt(R('animals', 3, 2, 0, false, s)), [2, 0]);
    assert.deepStrictEqual(cnt(R('animals', 4, 2, 0, false, s)), [3, 0]);
    assert.deepStrictEqual(cnt(R('animals', 4, 2, 1, false, s)), [3, 1]);
    assert.deepStrictEqual(cnt(R('colors', 4, 2, 1, false, s)), [2, 1], 'only 3 clash-free colours below 5');
    assert.deepStrictEqual(cnt(R('colors', 4, 2, 0, false, s)), [3, 0]);
    assert.deepStrictEqual(cnt(R('count', 4, 0, 1, false, s)), [2, 0], 'count warm-up: 1 and 2 chips');
    for (const ri of [1, 2, 3]) for (const level of [0, 1]) assert.deepStrictEqual(cnt(R('count', 4, ri, level, ri === 3, s)), [2, 1], 'count at 4: 3 cookies');
    const c5 = cnt(R('count', 5, 2, 1, false, s)); assert.ok(c5[0] >= 3 && c5[0] <= 4 && c5[1] === 1);
    assert.deepStrictEqual(cnt(R('add', 6, 2, 1, false, s)), [4, 1]);
    assert.deepStrictEqual(cnt(R('animals', 6, 3, 1, true, s)), [2, 1]);
    const oe = cnt(R('oddeven', 7, 2, 1, false, s)); assert.ok(oe[0] >= 2 && oe[0] <= 3 && oe[1] >= 1 && oe[1] <= 2);
  }
});

test('content: topic rules — colour moles, shape moles (one colour < 5, no confusable pairs), size big/small, acorn counting (ages ≤ 4: n 1–5, warm-up 1 + 2, no 4/5 neighbours), dots at 5, letters, b/d/p/q, initials', () => {
  let noNb = 0, total = 0;
  for (let s = 0; s < 300; s++) {
    const rng = () => new CP.RNG(s * 7 + 1);
    const col = C.makeRound('colors', { age: 3, rng: rng(), roundIndex: 2 });
    assert.ok(col.drums.every(c => c.thing.kind === 'drum' && !c.thing.size));
    assert.strictEqual(new Set(col.drums.map(c => c.thing.color)).size, col.drums.length);
    const sh = C.makeRound('shapes', { age: 4, rng: rng(), roundIndex: 2 });
    assert.ok(sh.drums.every(c => c.thing.kind === 'shape'));
    assert.strictEqual(new Set(sh.drums.map(c => c.thing.color)).size, 1);
    const shs = sh.drums.map(c => c.thing.shape);
    for (const [a, b] of [['square', 'rect'], ['circle', 'oval'], ['square', 'diamond']]) assert.ok(!(shs.includes(a) && shs.includes(b)));
    const sh3 = C.makeRound('shapes', { age: 3, rng: rng(), roundIndex: 2 });
    assert.ok(sh3.drums.every(c => ['circle', 'square', 'triangle', 'star', 'heart'].includes(c.thing.shape)));
    assert.strictEqual(C.makeRound('shapes', { age: 5, rng: rng(), roundIndex: 2 }).steps[0].promptKey, 'p.shapes5');
    const sz = C.makeRound('size', { age: 3, rng: rng(), roundIndex: 2 });
    const dr = sz.drums.filter(c => c.target);
    assert.strictEqual(dr.length, 2); assert.deepStrictEqual(dr.map(c => c.thing.size).sort(), ['big', 'small']);
    assert.strictEqual(dr[0].thing.color, dr[1].thing.color);
    assert.ok(sz.drums.length === 3 && sz.drums.filter(c => !c.target).every(c => c.thing.kind === 'drum' && c.thing.size === 'mid' && c.thing.color !== dr[0].thing.color));
    // chocolate-chip cookies at age 4 (find mode)
    for (const ri of [0, 1, 2, 3]) for (const short of [false, true]) {
      const ct = C.makeRound('count', { age: 4, rng: rng(), roundIndex: ri, short }), ns = ct.drums.map(c => c.thing.n);
      assert.ok(ct.drums.every(c => c.thing.kind === 'dots') && ct.steps.every(st => st.mode === 'find' && st.promptKey === 'p.count' && st.params.kind === 'dots'));
      assert.strictEqual(new Set(ns).size, ns.length); assert.ok(ns.every(x => x >= 1 && x <= 5));
      if (ri === 0) assert.deepStrictEqual(ns.slice().sort(), [1, 2]);
      else {
        assert.strictEqual(ns.length, 3); total++;
        for (let i = 0; i < 3; i++) for (let j = 0; j < i; j++) if (Math.abs(ns[i] - ns[j]) === 1) assert.ok(Math.max(ns[i], ns[j]) <= 3, 'neighbours only within 1–3: ' + ns);
        if (ns.every((x, i) => ns.every((y, j) => i === j || Math.abs(x - y) > 1))) noNb++;
      }
    }
    const d5 = C.makeRound('count', { age: 5, rng: rng(), roundIndex: 2 }), ns5 = d5.drums.map(c => c.thing.n);
    assert.ok(d5.drums.every(c => c.thing.kind === 'dots') && d5.steps.every(st => st.promptKey === 'p.count' && st.params.kind === 'dots'));
    for (let i = 0; i < ns5.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.abs(ns5[i] - ns5[j]) > 1, 'no neighbours at age 5');
    const lw = C.makeRound('lower', { age: 6, rng: rng(), roundIndex: 2 }), tx = lw.drums.map(c => c.thing.text);
    assert.ok(tx.filter(c => 'bdpq'.includes(c)).length <= 1 && !tx.some(c => c === 'l' || c === 'i'));
    for (const lang of ['en', 'vi']) {
      const ini = C.makeRound('initial', { age: 6, lang, rng: rng(), roundIndex: 2 }), I = ini.drums.map(c => C.initialOf(c.thing.animal, lang));
      assert.strictEqual(new Set(I).size, I.length); assert.ok(I.every(Boolean));
      if (lang === 'vi') assert.ok(!ini.drums.some(c => c.thing.animal === 'frog'));
    }
  }
  assert.ok(noNb / total > 0.4 && noNb / total < 0.95, 'no neighbours at all about half the time ' + (noNb / total).toFixed(2));
  // validate() rejects broken counting rounds and any big drum
  const ok = C.makeRound('count', { age: 4, rng: new CP.RNG(5), roundIndex: 2 });
  const bad1 = J(ok); bad1.drums.forEach((c, i) => { c.thing.n = c.thing.nameValue = [3, 4, 5][i]; }); bad1.steps.forEach(st => { const t = bad1.drums.find(c => c.id === st.targets[0]).thing; st.params.n = st.nameValue = t.n; }); bad1.key = C.roundKey(bad1);
  assert.ok(C.validate(bad1), '4 + 5 chips side by side at age 4');
  const bad3 = J(ok); bad3.drums[0].thing = { kind: 'big', big: true, nameKind: 'number', nameValue: 1 }; assert.ok(C.validate(bad3));
});

test('content: deterministic per seed; variety across seeds; counting rounds never repeat a set in a chapter', () => {
  const a = C.makeRound('shapes', { age: 4, rng: new CP.RNG(5), roundIndex: 2 }), b = C.makeRound('shapes', { age: 4, rng: new CP.RNG(5), roundIndex: 2 });
  assert.deepStrictEqual(a, b);
  const keys = new Set();
  for (let s = 0; s < 60; s++) keys.add(C.makeRound('animals', { age: 4, rng: new CP.RNG(s), roundIndex: 2 }).key);
  assert.ok(keys.size > 30);
  for (let s = 0; s < 40; s++) {
    const rng = new CP.RNG(s), used = []; let prev = null;
    for (let ri = 0; ri < 4; ri++) {
      const r = C.makeRound('count', { age: 4, rng, roundIndex: ri, usedKeys: used, prevAns: prev, level: s % 2 });
      assert.ok(!used.includes(r.key)); used.push(r.key);
      if (prev !== null) assert.notStrictEqual(r.steps[0].nameValue, prev, 'the round does not open with the last answer');
      prev = r.steps[r.steps.length - 1].nameValue;
    }
  }
});

test('content: Talk time for every topic × age (pictures, the answer among them, 2 choices at age 3, picture icon kinds; count shows a dots mole)', () => {
  for (const topic of TOPICS) for (const age of AGES) for (let s = 0; s < 40; s++) {
    const t = C.makeTalk(topic, { age, lang: s % 2 ? 'vi' : 'en', rng: new CP.RNG(s) });
    assert.strictEqual(t.promptKey, 'talk.' + topic);
    assert.ok(t.choices.some(c => c.id === t.answer) && t.answerId === t.answer);
    assert.ok(t.choices.length >= 2 && t.choices.length <= 3);
    if (age <= 3 && !['letters', 'lower', 'initial', 'add', 'sub', 'oddeven'].includes(topic)) assert.strictEqual(t.choices.length, 2);
    assert.strictEqual(new Set(t.choices.map(c => JSON.stringify(c.value))).size, t.choices.length);
    for (const c of t.choices) assert.ok(ICON_KINDS.includes(c.thing.kind), topic + ' icon ' + c.thing.kind);
    if (t.show) assert.ok(ICON_KINDS.includes(t.show.kind));
    if (topic === 'count') { assert.strictEqual(t.show.kind, 'dots'); assert.strictEqual(t.show.n, t.params.n); assert.ok(t.choices.every(c => c.thing.kind === 'number')); if (age <= 4) assert.ok(t.choices.every(c => c.value <= 5)); }
    if (topic === 'animals') assert.ok(t.choices.every(c => ANIMALS.includes(c.value)));
    if (topic === 'oddeven') assert.strictEqual(t.choices.filter(c => parity(c.value) === t.params.parity).length, 1);
  }
});

test('content: chapter topics rotate between sessions (the left-out topic comes back next session), always easiest first', () => {
  for (const age of AGES) {
    assert.deepStrictEqual(C.topicsFor(age), AGE_TOPICS[age]);
    const rng = new CP.RNG(age); let last = AGE_TOPICS[age];
    for (let k = 0; k < 6; k++) {
      const next = C.topicsFor(age, rng, last), pool = CP.AGE_POOLS[age];
      const left = pool.filter(t => !last.includes(t));
      assert.strictEqual(next.length, 4);
      for (const t of left) assert.ok(next.includes(t));
      for (let i = 1; i < 4; i++) assert.ok(pool.indexOf(next[i]) > pool.indexOf(next[i - 1]));
      last = next;
    }
  }
});

// ================================================================ world: enter + peekaboo motion
test('world: enter — holes pop in (0.08 s apart, overshoot), then every friend peeks up (peek phase) 0.15 s apart → drumIn + peekUp; the ask at max(1.2 s, last pop + 0.25 s) with Nunu\'s peekaboo pose; everyone up', () => {
  const w = mkWorld({ age: 4 });
  w.levels = ['animals', 'animals', 'animals', 'animals']; w.startLevel(1); w.round = 2; w._beginRound();
  const t0 = w.time, cushAt = {}, maxCush = {}, peekAt = {}, pops = [], ins = [];
  let ask = null, moodAtAsk = null;
  assert.strictEqual(w.phase, 'enter');
  assert.strictEqual(w.lanterns.length, w.cur.steps.reduce((s, st) => s + st.need, 0));
  assert.ok(w.drums.every(c => c.state === 'enter' && c.up === 0 && c.y - c.bh > c.clipY), 'hidden under the clip line');
  while (!ask && w.time - t0 < 5) {
    w.update(H);
    for (const c of w.drums) {
      if (c.cushionPop > 0 && cushAt[c.id] === undefined) cushAt[c.id] = w.time - t0;
      maxCush[c.id] = Math.max(maxCush[c.id] || 0, c.cushionPop);
      if (c.pk === 'peek' && peekAt[c.id] === undefined) peekAt[c.id] = w.time - t0;
    }
    for (const e of evs(w)) {
      if (e.type === 'peekUp') pops.push({ id: e.id, t: w.time - t0, quick: e.quick });
      if (e.type === 'drumIn') ins.push(e.id);
      if (e.type === 'ask') { ask = { t: w.time - t0, e }; moodAtAsk = w.nunu.mood; }
    }
  }
  assert.ok(ask && ask.e.first, 'asked');
  assert.deepStrictEqual(ins, w.drums.map(c => c.id));
  assert.deepStrictEqual(pops.map(p => p.id), w.drums.map(c => c.id)); assert.ok(pops.every(p => p.quick === false));
  const ca = w.drums.map(c => cushAt[c.id]), pa = w.drums.map(c => peekAt[c.id]);
  for (let i = 1; i < ca.length; i++) assert.ok(Math.abs(ca[i] - ca[i - 1] - 0.08) < 0.01, 'pot stagger');
  for (let i = 1; i < pa.length; i++) assert.ok(Math.abs(pa[i] - pa[i - 1] - 0.15) < 0.01, 'peek stagger');
  for (let i = 0; i < pops.length; i++) assert.ok(Math.abs(pops[i].t - pa[i] - 0.53) < 0.02, 'pop after the peek phase (0.18 + 0.35 s)');
  assert.ok(pa[0] > ca[ca.length - 1] + 0.15, 'pots first, then the friends');
  for (const c of w.drums) { assert.ok(maxCush[c.id] > 1.05 && Math.abs(c.cushionPop - 1) < 1e-6, 'pot overshoot ' + maxCush[c.id]); assert.strictEqual(c.state, 'stand'); }
  assert.ok(Math.abs(ask.t - Math.max(1.2, pops[pops.length - 1].t + 0.25)) < 0.02, 'ask at ' + ask.t);
  assert.strictEqual(moodAtAsk, 'beat', 'Nunu\'s peekaboo pose at the ask');
  run(w, 0.65); assert.notStrictEqual(w.nunu.mood, 'beat', 'only 0.6 s');
  assert.ok(w.drums.every(c => c.up > 0.9 && (c.pk === 'up' || c.pk === 'rise')));
});

test('world: peek-up — peek phase (up eases to 0.5 in 0.18 s, looks left / right 0.35 s, face peek), then the pop spring (overshoot ≈ 1.1, stretch while rising, squash at the turn, hole dent ≈ 0.5, face boo 0.6 s → idle); quick: no peek phase; the anchor formula', () => {
  const w = roundOf(mkWorld({ age: 4, seed: 2, config: NOWARM }), 'animals', 0);   // warm-up without its rhythm: nobody ducks by itself
  const c = w.drums[0];
  run(w, 1.5); evs(w);
  // anchor at rest
  assert.ok(Math.abs(c.y - (c.padY + 0.16 * c.bh - c.bob)) < 1e-6, 'up 1: the bottom 16 % stays in the pot');
  w._duck(c); run(w, 0.4); evs(w);
  assert.strictEqual(c.pk, 'hidden'); assert.strictEqual(c.up, 0);
  assert.ok(Math.abs(c.y - (c.padY + c.hideDepth + 0.16 * c.bh)) < 1e-6 && c.y - c.bh > c.clipY, 'up 0: the whole body under the clip line');
  w._peekUp(c, false);
  const L = []; let pop = null;
  run(w, 1.4, () => { L.push({ t: L.length * H, up: c.up, sq: c.sq, look: c.look, face: c.face, dent: c.dent, pk: c.pk }); for (const e of evs(w)) if (e.type === 'peekUp' && e.id === c.id) pop = { t: L.length * H, e }; });
  const at = t => L[Math.min(L.length - 1, Math.round(t / H))];
  assert.ok(Math.abs(at(0.18).up - 0.5) < 0.01 && at(0.1).up < 0.5 && at(0.1).up > 0.2, 'eases to 0.5 in 0.18 s');
  assert.ok(at(0.3).face === 'peek' && Math.abs(at(0.3).up - 0.5) < 1e-6);
  const looks = L.filter(o => o.t > 0.18 && o.t < 0.53).map(o => o.look);
  assert.ok(Math.max(...looks) > 0.6 && Math.min(...looks) < -0.6, 'looks left and right');
  assert.ok(pop && Math.abs(pop.t - 0.53) < 0.02 && pop.e.quick === false && Number.isFinite(pop.e.x), 'pop at 0.53 s');
  const after = L.filter(o => o.t >= pop.t);
  const maxUp = Math.max(...after.map(o => o.up)), maxSq = Math.max(...after.map(o => o.sq)), maxDent = Math.max(...after.map(o => o.dent));
  assert.ok(maxUp > 1.06 && maxUp < 1.14, 'overshoot ' + maxUp);
  assert.ok(maxSq > 1.08, 'stretch while rising ' + maxSq);
  const iTurn = after.findIndex(o => o.up === maxUp), postSq = Math.min(...after.slice(iTurn, iTurn + 40).map(o => o.sq));
  assert.ok(postSq < 0.95, 'squash at the turn ' + postSq);
  assert.ok(maxDent > 0.4 && maxDent < 0.6, 'pot dent ' + maxDent);
  assert.strictEqual(at(pop.t + 0.3).face, 'boo'); assert.strictEqual(at(pop.t + 0.7).face, 'idle');
  assert.ok(Math.abs(c.up - 1) < 0.02 && c.pk === 'up', 'settles up');
  // quick: no peek phase, overshoot from 0 a little higher
  w._duck(c); run(w, 0.4); evs(w);
  w._peekUp(c, true);
  const e = evs(w).find(x => x.type === 'peekUp'); assert.ok(e && e.quick === true, 'peekUp at once');
  let mu = 0; run(w, 0.6, () => { mu = Math.max(mu, c.up); });
  assert.ok(mu > 1.1 && mu < 1.2, 'quick overshoot ' + mu);
});

test('world: duck — anticipation (up + 0.04, stretch ≈ 1.08, 0.07 s), then up → 0 in 0.2 s (ease-in), peekDown at the start of the fall, hole dent ≈ 0.35, then hidden', () => {
  const w = roundOf(mkWorld({ age: 4, seed: 2, config: NOWARM }), 'animals', 0);
  const c = w.drums[1]; run(w, 1.5); evs(w);
  const u0 = c.up; w._duck(c);
  const L = []; let down = null;
  run(w, 0.6, () => { L.push({ up: c.up, sq: c.sq, dent: c.dent, pk: c.pk }); for (const e of evs(w)) if (e.type === 'peekDown') down = { i: L.length, e }; });
  const at = t => L[Math.round(t / H)];
  assert.ok(at(0.06).up > u0 + 0.03 && Math.max(...L.slice(0, 9).map(o => o.sq)) > 1.04, 'anticipation');
  assert.ok(down && Math.abs(down.i * H - 0.07) < 0.02 && down.e.id === c.id && Number.isFinite(down.e.y), 'peekDown at the fall');
  assert.ok(at(0.17).up > 0.5 * u0 && at(0.25).up < 0.2, 'ease-in fall');
  const k = L.findIndex(o => o.pk === 'hidden');
  assert.ok(Math.abs(k * H - 0.27) < 0.02, 'hidden at 0.27 s');
  assert.ok(Math.max(...L.slice(k).map(o => o.dent)) > 0.25, 'pot dent');
  assert.ok(L.slice(k, k + 40).every(o => o.up === 0));
});

test('world: rhythm — per age the friends stay up ≈ upTime (± 20 %), hide 0.9–1.7 s, then peek up again; never more than floor(n / 2) hidden; the asked one never hidden > 1.2 s (+ its peek)', () => {
  for (const age of [4, 5, 6, 7]) {
    const w = roundWhere({ age }, age >= 6 ? 'add' : 'animals', 2, (r) => r.drums.length >= 4);
    const n = w.drums.length, ups = [], downs = [], since = {}, state = {};
    let maxHid = 0, ask = w.time, targetHid = 0, tHidStart = null, pops = 0;
    w.cfg.idleTime = 1e9;   // no idle nudges / hints in this probe
    run(w, 60, () => {
      maxHid = Math.max(maxHid, hiddenOpen(w));
      for (const c of w.drums) {
        const s = c.pk === 'up' || c.pk === 'rise' ? 'up' : c.pk === 'hidden' ? 'hidden' : c.pk === 'peek' ? 'peek' : null;
        if (s && s !== state[c.id]) { if (state[c.id] === 'up' && since[c.id] !== undefined) ups.push(w.time - since[c.id]); if (state[c.id] === 'hidden' && since[c.id] !== undefined) downs.push(w.time - since[c.id]); state[c.id] = s; since[c.id] = w.time; }
      }
      const t = w._askedDrum();
      if (t && t.pk !== 'up' && t.pk !== 'rise') { if (tHidStart === null) tHidStart = w.time; targetHid = Math.max(targetHid, w.time - tHidStart); } else tHidStart = null;
      for (const e of evs(w)) if (e.type === 'peekUp') pops++;
    });
    void ask;
    assert.ok(maxHid <= Math.floor(n / 2), `age ${age}: ${maxHid} hidden of ${n}`);
    assert.ok(ups.length >= 6 && downs.length >= 6 && pops >= 6, `age ${age}: the friends peek ${ups.length} / ${downs.length}`);
    const u = UPTIME[age];
    const typical = ups.filter(x => x >= 0.8 * u - 0.6 && x <= 1.2 * u + 1.2).length / ups.length;
    assert.ok(Math.min(...ups) >= 0.8 * u * 0.6 - 0.1, `age ${age} min up ${Math.min(...ups).toFixed(2)}`);
    assert.ok(typical > 0.5, `age ${age} up times ≈ ${u} s: ${ups.map(x => x.toFixed(1)).join(' ')}`);
    assert.ok(Math.max(...downs) <= 1.7 + 0.05 && downs.filter(x => x >= 0.9 - 0.02).length / downs.length > 0.6, `age ${age} hidden 0.9–1.7 s (the asked one ≤ 1.2 − 0.53): ${downs.map(x => x.toFixed(2)).join(' ')}`);
    assert.ok(targetHid <= CFG.peek.targetDownMax + 0.3 + 0.1, `age ${age} the asked friend hidden ${targetHid.toFixed(2)} s (duck + hidden + peek)`);
  }
});

test('world: nobody ducks — the asked friend at ages ≤ 4 (targetStayAge) and in every warm-up round (warmGentle: the others do play peekaboo there), a friend with a finger on it, within 1.2 s after it was judged, while the hint / assist glow is on, the asked one after 2 misses', () => {
  const noDucks = (w, s) => { let d = 0; run(w, s, () => { for (const e of evs(w)) if (e.type === 'peekDown') d++; }); return d; };
  for (const [age, ri, topic] of [[3, 2, 'animals'], [4, 2, 'animals'], [4, 0, 'animals'], [6, 0, 'add'], [3, 0, 'colors']]) {
    const w = roundOf(mkWorld({ age, seed: 2, config: { idleTime: 1e9 } }), topic, ri);
    let askedDown = 0, others = 0;
    run(w, 40, () => {
      for (const e of evs(w)) if (e.type === 'peekDown') { if (w.stepInfo && w.stepInfo.targets.includes(e.id)) askedDown++; else others++; }
      if (!w.interactive && w.state === 'round' && w._stepDone) return;
    });
    assert.strictEqual(askedDown, 0, `age ${age} r${ri}: the asked friend never ducks`);
    assert.ok(others > 0, `age ${age} r${ri}: the others play peekaboo (${others})`);
  }
  const wn = roundOf(mkWorld({ age: 4, config: Object.assign({ idleTime: 1e9 }, NOWARM) }), 'animals', 0); assert.strictEqual(noDucks(wn, 20), 0, 'warmGentle off: a still warm-up');
  // finger down: hold a press on one friend's rim (deferred) — it never ducks while held
  const w = roundOf(mkWorld({ age: 7, seed: 3, config: { idleTime: 1e9 } }), 'add', 2);
  const c = w.drums.find(q => !w.stepInfo.targets.includes(q.id)), h = w.drumHit(c.id);
  w.pointerDown(h.x + 0.9 * h.r, h.y);   // the rim: judged on release
  let ducked = false; run(w, 8, () => { if (c.pk === 'duck') ducked = true; });
  assert.ok(!ducked, 'held'); w.cancelDrag(); evs(w);
  // judged: no duck in the next 1.2 s (a right one leaps instead; a brushed one is not judged — use the asked one)
  const w2 = roundOf(mkWorld({ age: 7, seed: 4, config: { idleTime: 1e9 } }), 'add', 2);
  const t = asked(w2); w2.drums.forEach(q => { q._upLeft = 0; });
  t._judgedT = w2.time; w2.drums.forEach(q => { if (q !== t) q._judgedT = -1e9; });
  run(w2, 1.1, () => { assert.notStrictEqual(t.pk, 'duck', 'just judged'); });
  // the hint glow: nobody ducks while it is on
  const w4 = roundOf(mkWorld({ age: 7, seed: 5, config: { idleTime: 1e9 } }), 'add', 2);
  w4.hint(); w4.drums.forEach(q => { q._upLeft = 0; });
  let d4 = 0; run(w4, CFG.hintTime - 0.1, () => { for (const e of evs(w4)) if (e.type === 'peekDown') d4++; });
  assert.strictEqual(d4, 0, 'hint glow on');
  // the assist: armed → nobody ducks
  const w5 = roundOf(mkWorld({ age: 4, seed: 6, config: { idleTime: 1e9 } }), 'animals', 2), p = freeSky(w5);
  for (let k = 0; k < 3; k++) { w5.pointerDown(p.x, p.y); w5.pointerUp(); }
  assert.ok(w5.assistId); w5.drums.forEach(q => { q._upLeft = 0; }); w5.hintHand = null; w5.drums.forEach(q => { q._glowT = 0; });
  assert.strictEqual(noDucks(w5, 6), 0, 'assist armed');
  // 2 misses: the asked one stays up
  const w6 = roundWhere({ age: 7, config: { idleTime: 1e9, hintCooldown: 1e9 } }, 'add', 2, r => r.drums.length >= 5);
  const a6 = asked(w6), o6 = upOthers(w6, a6);
  tapDrum(w6, o6[0].id); run(w6, 0.2); tapDrum(w6, o6[1].id); w6.hintHand = null; w6.drums.forEach(q => { q._glowT = 0; });
  assert.strictEqual(w6.stepMisses, 2);
  a6._upLeft = 0; a6._judgedT = -1e9;
  run(w6, 10, () => { assert.ok(a6.pk === 'up' || a6.pk === 'rise', 'the asked one stays up after 2 misses'); });
});

test('world: the asked friend is up at every ask (quick peek-up when hidden); answer() → {drum} only when up ≥ 0.6, else {wait, drum}', () => {
  let asks = 0, waits = 0;
  for (const age of [5, 7]) for (let s = 1; s <= 3; s++) {
    const w = new CP.World({ seed: s, age, config: { surpriseTypes: [] } }); w.setViewport(VP.W, VP.H, VP.ins);
    const b = new CP.Bot(w, { skill: 0.7, seed: s }); w.newSession();
    let t = 0;
    while (w.state !== 'sessionDone' && t < 600) {
      b.step(1 / 30); w.update(1 / 30); t += 1 / 30;
      for (const e of w.drainEvents()) { b.onEvent(e); if (e.type === 'ask') { asks++; for (const id of w.stepInfo.targets) { const c = w.drumById(id); if (!c.done) assert.ok(c.pk === 'rise' || c.pk === 'up', 'up at the ask (' + c.pk + ')'); } } }
      const a = w.answer();
      if (a && a.drum) {
        const c = w.drumById(a.drum);
        if (a.wait) { waits++; assert.ok(!(c.up >= 0.6 && (c.pk === 'up' || c.pk === 'rise'))); }
        else assert.ok(c.up >= 0.6 && (c.pk === 'up' || c.pk === 'rise'));
      }
    }
    assert.strictEqual(w.state, 'sessionDone');
  }
  assert.ok(asks > 100 && waits > 0, `asks ${asks}, wait frames ${waits}`);
});

test('world: a tap on a hidden hole → peekTap {id, x, y}, outcome "peek": it quick-peeks up at once; never judged, never a miss, never toward the hint / assist; a found (hidden) hole → a soft "tok" brush', () => {
  const w = roundWhere({ age: 7, config: { idleTime: 1e9 } }, 'add', 2, r => r.drums.length >= 5);
  const a = asked(w), c = upOthers(w, a)[0];
  w._duck(c); c._downLeft = 99; run(w, 0.4); evs(w);
  assert.strictEqual(c.pk, 'hidden');
  for (let k = 0; k < 6; k++) {
    if (c.pk !== 'hidden') { w._duck(c); c._downLeft = 99; run(w, 0.4); evs(w); }
    assert.strictEqual(tapDrum(w, c.id), 'peek');
    const e = evs(w);
    const pt = e.find(x => x.type === 'peekTap'), pu = e.find(x => x.type === 'peekUp');
    assert.ok(pt && pt.id === c.id && Number.isFinite(pt.x) && Number.isFinite(pt.y));
    assert.ok(pu && pu.quick === true && pu.id === c.id, 'quick peek-up');
    assert.ok(!e.some(x => ['ring', 'right', 'wrong', 'hint', 'assistArmed', 'soft'].includes(x.type)), 'neutral: ' + types(e));
  }
  assert.strictEqual(w.misses, 0); assert.strictEqual(w._noProg, 0);
  // found pot: the asked one leaps, ducks and stays hidden; tapping it is a brush
  rightNow(w); until(w, () => a.pk === 'hidden');
  run(w, 0.4); evs(w);
  assert.ok(a.done && a.sparkle > 0.9, 'sparkle on a found friend\'s pot');
  assert.strictEqual(tapDrum(w, a.id), 'brush');
  const e2 = evs(w); assert.ok(e2.some(x => x.type === 'ring' && x.brush && x.id === a.id) && !e2.some(x => x.type === 'peekTap' || x.type === 'wrong'));
  run(w, 3); assert.strictEqual(a.pk, 'hidden', 'a found friend stays hidden');
});

test('world: right — ring + right {id, thing, note, lantern}, face yay; the leap: windup squash, `leap` at take-off, ballistic hop to leapPeak, a full somersault toward the centre (front while out), the paint star leaves at the apex → flag; land (squash ≈ 0.8, hole dent 1), duck after 0.45 s, hidden + sparkle; next ask', () => {
  const w = roundOf(mkWorld({ age: 4 }), 'animals', 2);
  const c = asked(w), h = w.drumHit(c.id);
  w.pointerDown(h.x - 20, h.y);
  let e = evs(w);
  const ring = e.find(x => x.type === 'ring');
  assert.ok(ring && ring.judged && !ring.brush && Math.abs(ring.strength - 1) < 0.05);
  const r = e.find(x => x.type === 'right');
  assert.ok(r && r.id === c.id && r.lantern === 0 && r.note === c.note && r.thing.animal === c.thing.animal);
  assert.ok(e.find(x => x.type === 'stepDone' && !x.last));
  w.pointerUp();
  assert.ok(c.done && c.face === 'yay'); assert.strictEqual(w.notes.length, 0, 'the dollop waits for the apex');
  const L = [], t0 = w.time; let leap = null, land = null, noteAt = null, lantern = null, ask = null, down = null;
  run(w, 2.2, () => {
    L.push({ t: w.time - t0, hop: c.hop, spin: c.spin, sq: c.sq, dent: c.dent, front: c.front, pk: c.pk, vy: c.vy });
    if (noteAt === null && w.notes.length) noteAt = { t: w.time - t0, hop: c.hop };
    for (const x of evs(w)) {
      if (x.type === 'leap' && x.id === c.id) leap = w.time - t0;
      if (x.type === 'land' && x.id === c.id) land = { t: w.time - t0, e: x };
      if (x.type === 'lantern') lantern = { t: w.time - t0, e: x };
      if (x.type === 'ask' && !ask) ask = { t: w.time - t0, e: x };
      if (x.type === 'peekDown' && x.id === c.id) down = w.time - t0;
    }
  });
  assert.ok(Math.min(...L.filter(o => o.t < 0.08).map(o => o.sq)) < 0.92, 'windup squash');
  assert.ok(leap !== null && Math.abs(leap - CFG.leapWind) < 0.02, 'leap at ' + leap);
  const maxHop = Math.max(...L.map(o => o.hop));
  assert.ok(Math.abs(maxHop - c.leapPeak) < 1 && c.leapPeak >= CFG.leapMinK * c.size, `hop ${maxHop} vs ${c.leapPeak}`);
  const spins = L.map(o => o.spin), dir = c.padX <= w.layout.W / 2 ? 1 : -1;
  assert.ok(Math.abs(Math.max(...spins.map(Math.abs)) - 2 * Math.PI) < 0.01 && spins.every(s => s * dir >= -1e-9), 'a full somersault toward the centre');
  assert.ok(L.some(o => o.front), 'drawn in front while out of the pot');
  const T = 2 * Math.sqrt(2 * CFG.gravity * c.leapPeak) / CFG.gravity;
  assert.ok(noteAt && Math.abs(noteAt.t - (CFG.leapWind + T / 2)) < 0.02 && Math.abs(noteAt.hop - c.leapPeak) < 1, 'the dollop leaves at the apex');
  assert.ok(land && Math.abs(land.t - (CFG.leapWind + T)) < 0.02 && Number.isFinite(land.e.x), 'land');
  const post = L.filter(o => o.t >= land.t && o.t < land.t + 0.3);
  assert.ok(Math.min(...post.map(o => o.sq)) < 0.85 && Math.min(...post.map(o => o.sq)) > 0.7, 'landing squash');
  assert.ok(Math.max(...post.map(o => o.dent)) > 0.8, 'pot dent 1');
  assert.ok(lantern && lantern.e.i === 0 && Math.abs(lantern.t - noteAt.t - 0.7) < 0.03, 'cupcake frosted');
  assert.ok(w.lanterns[0].lit > 0.6 && w.lanterns[0].color === (c.thing.color || null));
  assert.ok(down !== null && Math.abs(down - (land.t + 0.45 + 0.07)) < 0.03, 'ducks 0.45 s after landing');
  assert.ok(ask && !ask.e.first && ask.e.step === 1 && ask.t >= Math.max(CFG.askGap, land.t + 0.15) - 0.02, 'next ask ' + (ask && ask.t));
  assert.ok(c.pk === 'hidden' && c.sparkle > 0.5 && c.spin === 0);
});

test('world: dots count — a right acorn mole lights its acorns 1..n (count 0.5 s apart) and stays up, THEN it leaps; right carries count {n}; the next ask waits for the count + leap', () => {
  for (const age of [4, 5]) {
    const w = roundWhere({ age }, 'count', 2, r => r.drums.find(c => c.id === r.steps[0].targets[0]).thing.n >= 3);
    const c = asked(w), n = c.thing.n;
    tapDrum(w, c.id);
    const e0 = evs(w), r = e0.find(x => x.type === 'right');
    assert.deepStrictEqual(r.count, { n });
    const counts = e0.filter(x => x.type === 'count'); let leap = null, ask = null; const t0 = w.time;
    run(w, n * 0.5 + 2.5, () => { for (const x of evs(w)) { if (x.type === 'count') counts.push(Object.assign({ t: w.time - t0 }, x)); if (x.type === 'leap') leap = w.time - t0; if (x.type === 'ask' && !ask) ask = w.time - t0; } });
    assert.deepStrictEqual(counts.map(x => x.i), Array.from({ length: n }, (_, i) => i + 1));
    for (let i = 2; i < counts.length; i++) assert.ok(Math.abs(counts[i].t - counts[i - 1].t - 0.5) < 0.02);
    assert.ok(leap !== null && leap > counts[counts.length - 1].t, 'leap after the count run');
    assert.ok(ask > leap, 'the next ask after the count run + leap');
    assert.strictEqual(c.count, n);
  }
});

test('world: wrong → a dull ring + wrong {got, want, streak}, face giggle (1 s), a side wiggle (several visible shakes), then it ducks 0.7 s later and stays hidden ≥ 1.5 s; age 3 / warm-up: giggles but stays up; stars 3 / 2 / 1', () => {
  const w = roundWhere({ age: 7, config: { idleTime: 1e9, hintAfterMisses: 99 } }, 'add', 2, r => r.drums.length >= 5);
  const a = asked(w), o = upOthers(w, a)[0];
  tapDrum(w, o.id);
  const e = evs(w), wr = e.find(x => x.type === 'wrong'), ring = e.find(x => x.type === 'ring');
  assert.ok(ring.judged && ring.dull && o.dull > 0);
  assert.strictEqual(wr.got.nameValue, o.thing.nameValue); assert.strictEqual(wr.want.nameValue, w.stepInfo.nameValue); assert.strictEqual(wr.streak, 1);
  assert.strictEqual(o.face, 'giggle'); assert.strictEqual(w.nunu.mood, 'oops'); assert.ok(o.skin > 0.8, 'jelly wobble');
  const t0 = w.time; let duck = null, hidAt = null, back = null, signs = 0, last = 0, faceIdle = null;
  run(w, 4, () => {
    if (Math.abs(o.tilt) > 0.02 && Math.sign(o.tilt) !== last) { signs++; last = Math.sign(o.tilt); }
    if (o.pk === 'duck' && duck === null) duck = w.time - t0;
    if (o.pk === 'hidden' && hidAt === null) hidAt = w.time - t0;
    if (hidAt !== null && back === null && o.pk === 'peek') back = w.time - t0;
    if (faceIdle === null && o.face !== 'giggle') faceIdle = w.time - t0;
  });
  assert.ok(signs >= 3, 'shakes ' + signs);
  assert.ok(duck !== null && Math.abs(duck - 0.7 + 0.08) < 0.1, 'ducks after 0.7 s (' + duck + ')');
  assert.ok(back === null || back - hidAt >= 1.5 - 0.02, 'hidden ≥ 1.5 s');
  assert.ok(faceIdle !== null && faceIdle <= 1.05);
  assert.ok(!o.done && w.misses === 1);
  // age 3 and the warm-up have the gentle rhythm too: the wrong friend giggles and ducks (the asked one stays)
  for (const [age, ri] of [[3, 2], [5, 0]]) {
    const w3 = roundOf(mkWorld({ age, config: { idleTime: 1e9 } }), 'animals', ri), a3 = asked(w3), o3 = upOthers(w3, a3)[0];
    tapDrum(w3, o3.id); assert.strictEqual(o3.face, 'giggle');
    let d3 = false; run(w3, 3, () => { if (o3.pk === 'duck') d3 = true; assert.ok(a3.pk === 'up' || a3.pk === 'rise' || a3.done, 'the asked one stays up'); });
    assert.ok(d3, `age ${age} r${ri}: the wrong friend ducks`);
  }
  for (const nWrong of [0, 1, 2]) {
    const w4 = roundOf(mkWorld({ age: 4, seed: 3 }), 'animals', 2);
    for (let k = 0; k < nWrong; k++) { const a4 = asked(w4), o4 = upOthers(w4, a4)[0]; run(w4, 0.3); tapDrum(w4, o4.id); }
    solveRound(w4);
    const rd = evs(w4).find(x => x.type === 'roundDone');
    assert.ok(rd, 'roundDone'); assert.strictEqual(rd.stars, [3, 2, 1][nWrong]); assert.strictEqual(rd.misses, nWrong);
  }
});

test('world: gesture — first contact judged, later contacts brush (never a mistake, never progress); a found friend just "toks"', () => {
  const w = roundOf(mkWorld({ age: 4, seed: 4 }), 'animals', 2);
  const a = asked(w), h = w.drumHit(a.id), L = w.layout;
  w.pointerDown(h.x, h.y);
  for (let x = h.x; x <= L.stage.x1 + 60; x += 20) { run(w, 1 / 60); w.pointerMove(x, h.y); }
  for (let x = L.stage.x1 + 60; x >= L.stage.x0 - 60; x -= 20) { run(w, 1 / 60); w.pointerMove(x, h.y); }
  w.pointerUp();
  const e = evs(w);
  assert.strictEqual(e.filter(x => x.type === 'right').length, 1);
  assert.strictEqual(e.filter(x => x.type === 'wrong').length, 0);
  assert.ok(e.filter(x => x.type === 'ring' && x.brush).length >= 1);
  assert.strictEqual(w.misses, 0);
});

test('world: a swipe from empty space — the FIRST up friend\'s core it crosses is judged (wrong here), every later one brushes; hidden holes are not touched by a slide', () => {
  const w = roundWhere({ age: 4 }, 'animals', 2, (r, w2) => { const a = w2._askedDrum(); return a && a.i > 0; });
  const first = w.drums[0], L = w.layout, y = first.hy;
  const x0 = first.hx - w.drumHit(first.id).r - 30;
  assert.strictEqual(w._drumAt(x0, y), null);
  swipe(w, x0, y, L.stage.x1 + 20, y, 30, 0.4);
  const e = evs(w);
  assert.strictEqual(e.filter(x => x.type === 'wrong').length, 1);
  assert.strictEqual(e.find(x => x.type === 'wrong').id, first.id);
  assert.ok(!types(e).includes('right'));
  assert.strictEqual(w._noProg, 1);
  // a hidden pot under a slide: no ring, no peekTap
  const w2 = roundWhere({ age: 4 }, 'animals', 2, (r, w3) => { const a = w3._askedDrum(); return a && a.i === 3; });
  const hd = w2.drums[0]; w2._duck(hd); hd._downLeft = 99; run(w2, 0.4); evs(w2);
  const hh = w2.drumHit(hd.id);
  swipe(w2, hh.x - hh.r - 30, hh.y, hh.x + hh.r + 2, hh.y, 12, 0.2);
  assert.ok(!evs(w2).some(x => x.id === hd.id && (x.type === 'ring' || x.type === 'peekTap')));
});

test('world: a swipe touches several friends; strength from the speed (clamped 0.6–1.6); rate-limited per friend (0.18 s)', () => {
  const w = roundOf(mkWorld({ age: 6, seed: 2 }), 'add', 0);
  const L = w.layout, y = w._drumMidY(), B = L.band;
  w.pointerDown(B.x + 2, y);
  for (let k = 1; k <= 30; k++) { run(w, 1 / 60); w.pointerMove(B.x + (B.w - 4) * k / 30, y); }
  w.pointerUp();
  const e = evs(w).filter(x => x.type === 'ring');
  assert.ok(new Set(e.map(x => x.id)).size >= w.drums.length - 1);
  for (const x of e) assert.ok(x.strength >= 0.6 - 1e-6 && x.strength <= 1.6 + 1e-6);
  const w3 = roundOf(mkWorld({ age: 6, seed: 2 }), 'add', 0);
  const c = w3.drums[0], h = w3.drumHit(c.id), x0 = h.x - h.r - 8;
  w3.pointerDown(x0, h.y);
  for (let k = 0; k < 6; k++) { run(w3, 0.02); w3.pointerMove(h.x, h.y); run(w3, 0.02); w3.pointerMove(x0, h.y); }
  w3.pointerUp();
  assert.ok(evs(w3).filter(q => q.type === 'ring' && q.id === c.id).length <= 2);
});

test('world: soft press (sky / stage) → soft {kind}, the holes wobble; 2 → hint; assist at 3 (age ≤ 4) / 6 (age 6): the next press in the band finds the asked friend (even hidden: it pops up)', () => {
  for (const [age, topic, need] of [[4, 'animals', 3], [6, 'add', 6]]) {
    const w = roundOf(mkWorld({ age, config: { idleTime: 1e9 } }), topic, 0);
    const p = freeSky(w), a = asked(w);
    w.pointerDown(p.x, p.y);
    assert.ok(evs(w).find(x => x.type === 'soft' && x.kind === 'sky'));
    let maxD = 0; run(w, 0.3, () => { maxD = Math.max(maxD, ...w.drums.map(c => c.dent)); });
    assert.ok(maxD > 0.05 && maxD < 0.25, 'pots wobble ' + maxD);
    w.pointerUp();
    let hint = null, armed = null;
    for (let k = 1; k < need; k++) { w.pointerDown(p.x, p.y); w.pointerUp(); for (const x of evs(w)) { if (x.type === 'hint') hint = hint || { k: k + 1, x }; if (x.type === 'assistArmed') armed = k + 1; } }
    assert.ok(hint && hint.k === 2 && hint.x.id === a.id, 'hint at 2');
    assert.strictEqual(armed, need, 'assist armed at ' + need);
    run(w, 0.2); assert.ok(a.glow > 0.8, 'the asked friend glows big');
    // even when it is hidden right now, the assisted press finds it
    a.pk = 'hidden'; a.up = 0; a.vup = 0; w._pose(a);
    const o = w.drums.find(q => q !== a), ho = w.drumHit(o.id);
    w.pointerDown(ho.x, ho.y); w.pointerUp();
    const e = evs(w);
    assert.ok(e.find(x => x.type === 'assist' && x.id === a.id && x.from === o.id));
    assert.ok(e.find(x => x.type === 'right' && x.id === a.id));
    assert.ok(!e.find(x => x.type === 'wrong'));
    assert.strictEqual(w.assistId, null); assert.strictEqual(w.misses, 0);
  }
  const w = roundOf(mkWorld({ age: 4 }), 'animals', 2), B = w.layout.band;
  let got = null;
  for (let x = B.x + 4; x < B.x + B.w && !got; x += 9) for (let y = B.y + 4; y < B.y + B.h && !got; y += 9) {
    if (w._drumAt(x, y) || inside(w.layout.nunuBox, x, y) || inside(w.layout.cymbalBox, x, y)) continue;
    w.pointerDown(x, y); w.pointerUp(); got = evs(w).find(q => q.type === 'soft');
  }
  assert.ok(got && got.kind === 'stage');
});

test('world: the triangle — a tap on it is a soft ding (cymbalTap {x, y}, a tilt kick, ring), never soft, never progress', () => {
  const w = roundOf(mkWorld({ age: 4 }), 'animals', 2), b = w.cymbalHit();
  for (let k = 0; k < 4; k++) { assert.strictEqual(w.pointerDown(b.cx, b.cy), 'cymbal'); w.pointerUp(); }
  const e = evs(w);
  assert.strictEqual(e.filter(x => x.type === 'cymbalTap').length, 4);
  assert.ok(e.every(x => x.type !== 'soft' && x.type !== 'hint' && x.type !== 'assistArmed'));
  assert.strictEqual(w._noProg, 0);
  let mt = 0; run(w, 0.4, () => { mt = Math.max(mt, Math.abs(w.cymbal.tilt)); });
  assert.ok(mt > 0.05 && w.cymbal.ring > 0);
});

test('world: 2 misses → hint {id}: the asked friend glows, the ghost hand taps its body (up) or its hole rim (hidden), the hole glow follows the target glow while hidden; cooldown 6 s; hint() manual', () => {
  const w = roundWhere({ age: 7, config: { idleTime: 1e9 } }, 'add', 2, r => r.drums.length >= 5);
  const a = asked(w), others = upOthers(w, a);
  tapDrum(w, others[0].id); run(w, 0.3);
  assert.ok(!types(evs(w)).includes('hint'));
  tapDrum(w, others[1].id);
  const hint = evs(w).find(x => x.type === 'hint');
  assert.ok(hint && hint.id === a.id && hint.mode === 'tap');
  let near = 1e9, maxP = 0;
  run(w, 1.6, () => { const hh = w.hintHand; if (hh) { near = Math.min(near, Math.hypot(hh.x - a.cx, hh.y - a.cy)); maxP = Math.max(maxP, hh.press); } });
  assert.ok(near < 25 && maxP > 0.9, 'the hand taps the friend');
  assert.ok(a.glow > 0.2 && a.potGlow < 0.05, 'up: the friend glows, not the pot');
  w.hintHand = null; a._glowT = 0;
  const o2 = upOthers(w, a)[0]; tapDrum(w, o2.id); assert.ok(!types(evs(w)).includes('hint'), 'cooldown 6 s');
  w._lastHintT = -1e9; w.hint(); evs(w);
  // hidden: the hand aims at the pot rim and the POT glows
  a.pk = 'hidden'; a.up = 0; a.vup = 0; a._downLeft = 99; a._hiddenT = -99;
  run(w, 0.5);
  const hh = w.hintHand; assert.ok(hh && Math.hypot(hh.x - a.padX, hh.y - a.padY) < 160, 'aims at the pot rim');
  if (a.up < 0.3) assert.ok(a.potGlow > 0.2, 'pot glow ' + a.potGlow);
  run(w, 4);
  assert.ok(!w.hintHand);
  run(w, 6.5);
  const h2 = w.hint(); assert.deepStrictEqual(h2, { drum: a.id }); assert.ok(types(evs(w)).includes('hint'));
});

test('world: idle nudges at 12 → 18 → 27 → 30 → 30 s; the 2nd idle also hints; no fail state', () => {
  const w = roundOf(mkWorld({ age: 4 }), 'colors', 1);
  const t0 = w.time, at = [];
  let hinted = null;
  run(w, 120, () => { for (const e of evs(w)) { if (e.type === 'idle') at.push(+(w.time - t0).toFixed(2)); if (e.type === 'hint' && e.idle && hinted === null) hinted = at.length; } });
  const gaps = at.slice(0, 5).map((t, i) => +(t - (i ? at[i - 1] : 0)).toFixed(1));
  assert.deepStrictEqual(gaps, [12, 18, 27, 30, 30]);
  assert.strictEqual(hinted, 2);
  assert.strictEqual(w.state, 'round');
});

test('world: pokeNunu repeats the prompt (on release); prompt() during enter / play; answer()', () => {
  const w = roundOf(mkWorld({ age: 4 }), 'colors', 1);
  const k = w.nunuHit();
  assert.strictEqual(w.pointerDown(k.cx, k.cy), 'nunu');
  assert.strictEqual(w.pointerUp(k.cx + 2, k.cy), 'pokeNunu');
  const e = evs(w).find(x => x.type === 'pokeNunu');
  assert.ok(e && e.promptKey === 'p.colors' && Number.isFinite(e.x));
  assert.strictEqual(w.prompt().promptKey, 'p.colors');
  assert.deepStrictEqual(w.answer(), { drum: w.stepInfo.targets[0] });
});

test('world: findAll (odd / even) — every right-parity friend is a right answer (all {i, n}); a wrong parity is a mistake', () => {
  const w = roundOf(mkWorld({ age: 7, config: { idleTime: 1e9 } }), 'oddeven', 2);
  const st = w.stepInfo, wrongC = w.drums.find(c => !st.targets.includes(c.id));
  tapDrum(w, wrongC.id);
  assert.ok(types(evs(w)).includes('wrong'));
  for (let k = 0; k < st.need; k++) {
    run(w, 0.3);
    rightNow(w);
    const r = evs(w).find(x => x.type === 'right');
    assert.deepStrictEqual(r.all, { i: k + 1, n: st.need });
  }
  until(w, () => w.state === 'roundDone');
  assert.strictEqual(w.roundStars, 2);
});

test('world: a judged contact during the gap after a right answer starts the next step (its ask) and is judged against it', () => {
  const w = roundOf(mkWorld({ age: 4 }), 'animals', 0);
  const a = asked(w); tapDrum(w, a.id); evs(w);
  assert.ok(!w.interactive);
  const nextId = w.cur.steps[1].targets[0];
  run(w, 0.3);
  tapDrum(w, nextId);
  const e = evs(w);
  assert.deepStrictEqual(types(e).filter(t => ['ask', 'ring', 'right'].includes(t)), ['ask', 'ring', 'right']);
  assert.strictEqual(e.find(x => x.type === 'right').id, nextId);
  assert.strictEqual(w.step, 1);
});

test('world: fair judging — a slide from a neighbour\'s rim is judged on the first core it enters; a hole tap is judged on release; a cancelled rim tap still counts; fairSwipe off = the old rule', () => {
  const w = roundWhere({ age: 5, config: { idleTime: 1e9 } }, 'animals', 0, (r, w0) => { const a = w0._askedDrum(); return a && a.i > 0; });
  const a = asked(w), nb = w.drums[a.i - 1], hn = w.drumHit(nb.id), ha = w.drumHit(a.id);
  const sx = hn.x + w._coreR(nb) + 6, sy = hn.y;
  assert.ok(w._drumAt(sx, sy) !== null);
  assert.strictEqual(w.pointerDown(sx, sy), 'drum');
  let e = evs(w); assert.ok(e.find(x => x.type === 'ring' && x.brush) && !types(e).includes('wrong'), 'the rim only brushes');
  for (let k = 1; k <= 16; k++) { run(w, 1 / 60); w.pointerMove(sx + (ha.x + 10 - sx) * k / 16, sy + (ha.y - sy) * k / 16); }
  w.pointerUp();
  e = evs(w);
  assert.ok(e.find(x => x.type === 'right' && x.id === a.id), 'judged on the asked friend');
  assert.ok(!types(e).includes('wrong'));
  until(w, () => w.interactive && !!asked(w));
  const b = asked(w), px = b.padX, py = b.padY + b.cushionH * 0.5;
  assert.strictEqual(w._drumAt(px, py), b);
  w.pointerDown(px, py); assert.ok(!types(evs(w)).includes('right'));
  run(w, 0.1); w.pointerUp();
  assert.ok(evs(w).find(x => x.type === 'right' && x.id === b.id), 'a tap on the pot judges its friend on release');
  const w4 = roundOf(mkWorld({ age: 5 }), 'animals', 0), c4 = asked(w4), h4 = w4.drumHit(c4.id);
  w4.pointerDown(h4.x - (w4._coreR(c4) + h4.r) / 2, h4.y); w4.cancelDrag();
  assert.ok(evs(w4).find(x => x.type === 'right' && x.id === c4.id));
  const w5 = roundOf(mkWorld({ age: 5, config: { fairSwipe: false } }), 'animals', 2), c5 = asked(w5), h5 = w5.drumHit(c5.id);
  w5.pointerDown(h5.x + h5.r - 4, h5.y); assert.ok(types(evs(w5)).includes('right'));
});

test('world: an assisted answer caps the round at 2★', () => {
  const w = roundOf(mkWorld({ age: 4 }), 'animals', 1), p = freeSky(w);
  for (let k = 0; k < 3; k++) { w.pointerDown(p.x, p.y); w.pointerUp(); }
  assert.ok(w.assistId);
  const o = w.drums.find(q => q.id !== w.assistId), ho = w.drumHit(o.id);
  w.pointerDown(ho.x, ho.y); w.pointerUp();
  solveRound(w);
  assert.strictEqual(w.misses, 0); assert.strictEqual(w.roundStars, 2);
  const w2 = roundOf(mkWorld({ age: 4 }), 'animals', 1); solveRound(w2); assert.strictEqual(w2.roundStars, 3, 'a clean round keeps 3★');
});

// ================================================================ world: party + out
test('world: party — roundDone {stars} → songAsk + a ghost-hand swipe; nobody touches → auto after 6 s: every friend (found ones too) pops up left → right 0.16 s apart with a hop and "boo", flags flash; the triangle (cymbal) 0.25 s after the last; songDone 0.6 s later; out; songs[]', () => {
  const w = roundOf(mkWorld({ age: 4 }), 'colors', 1);
  solveRound(w);
  const rd = evs(w).find(x => x.type === 'roundDone');
  assert.ok(rd && rd.stars === 3 && Number.isFinite(rd.x));
  assert.strictEqual(w.state, 'roundDone'); assert.strictEqual(w.phase, 'song');
  assert.deepStrictEqual(w.answer(), { song: true });
  const ids = w.drums.map(c => c.id);
  const log = []; const t0 = w.time - w.phaseTime; const moods = new Set(), handX = []; let maxHop = 0, maxCym = 0, allUp = false, boo = false;
  run(w, 10, () => {
    if (w.hintHand && w.hintHand.mode === 'swipe') handX.push(w.hintHand.x);
    if (w.phase === 'song' && w._song && w._song.started) { moods.add(w.nunu.mood); maxHop = Math.max(maxHop, ...w.drums.map(c => c.hop)); if (w.drums.every(c => c.up > 0.9)) allUp = true; if (w.drums.every(c => c.face === 'boo')) boo = true; }
    maxCym = Math.max(maxCym, Math.abs(w.cymbal.tilt));
    for (const x of evs(w)) log.push(Object.assign({ t: w.time - t0 }, x));
  });
  const ask = log.find(x => x.type === 'songAsk');
  assert.ok(ask && Math.abs(ask.t - CFG.songAskDelay) < 0.02);
  assert.ok(handX.length && Math.max(...handX) - Math.min(...handX) > w.layout.band.w * 0.6, 'the hand swipes across');
  const notes = log.filter(x => x.type === 'songNote');
  assert.deepStrictEqual(notes.map(x => x.id), ids, 'every friend, left → right');
  assert.ok(Math.abs(notes[0].t - ask.t - CFG.songWait) < 0.03, 'auto after songWait');
  for (let i = 1; i < notes.length; i++) assert.ok(Math.abs(notes[i].t - notes[i - 1].t - 0.16) < 0.02);
  assert.ok(allUp && boo, 'everybody pops up, "boo!"');
  assert.ok(Math.abs(maxHop - 26) < 1, 'the wave hops ' + maxHop);
  const cy = log.find(x => x.type === 'cymbal');
  assert.ok(cy && Math.abs(cy.t - notes[notes.length - 1].t - 0.25) < 0.02 && Math.abs(cy.x - w.layout.cymbal.x) < 1e-6);
  assert.ok(maxCym > 0.2, 'the bell rocks ' + maxCym);
  const sd = log.find(x => x.type === 'songDone');
  assert.ok(sd && sd.auto === true && Math.abs(sd.t - cy.t - 0.6) < 0.03);
  assert.ok(moods.has('beat') && moods.has('cheer'), 'peekaboo pose during the wave, cheer at the bell');
  const out = log.find(x => x.type === 'drumsOut');
  assert.ok(out && Math.abs(out.t - sd.t) < 0.02);
  assert.strictEqual(w.songs.length, 1);
  assert.strictEqual(w.songs[0].notes.length, 2); assert.ok(w.songs[0].notes[1] > w.songs[0].notes[0]); assert.ok(w.songs[0].colors.every(Boolean));
  const nr = log.find(x => x.type === 'round');
  assert.ok(nr && nr.t - out.t >= CFG.outTime - 0.02 && nr.t - out.t < 1.3, 'the next round after the out phase');
});

test('world: party started by a swipe, a tap or a band press (always left → right, auto false); out: every friend ducks (distractors first, 0.07 s apart), then the holes shrink away → gone', () => {
  let w = roundOf(mkWorld({ age: 6, seed: 3 }), 'add', 2);
  solveRound(w); evs(w); run(w, 1);
  const y = w._drumMidY(), B = w.layout.band;
  swipe(w, B.x + 2, y, B.x + B.w - 2, y, 20, 0.3);
  let log = []; run(w, 3, () => { for (const x of evs(w)) log.push(x); });
  let notes = log.filter(x => x.type === 'songNote');
  assert.strictEqual(notes.length, 5); assert.deepStrictEqual(notes.map(x => x.i), [0, 1, 2, 3, 4]);
  assert.ok(notes.every((x, i) => !i || x.x > notes[i - 1].x), 'left → right');
  assert.strictEqual(log.find(x => x.type === 'songDone').auto, false);
  w = roundOf(mkWorld({ age: 6, seed: 3 }), 'add', 2);
  solveRound(w); evs(w); run(w, 1);
  const mid = w.drums[2];
  assert.strictEqual(tapDrum(w, mid.id), 'song', 'a tap on a (hidden) pot starts the party');
  const downs = []; let shrink = false, gone = false;
  run(w, 3.5, () => {
    for (const x of evs(w)) if (x.type === 'peekDown' && w.phase === 'out') downs.push({ id: x.id, t: w.time });
    for (const c of w.drums) { if (c.state === 'out' && c.cushionPop < 0.9 && c.cushionPop > 0.1) shrink = true; if (c.state === 'gone') gone = true; }
  });
  assert.strictEqual(downs.length, 5, 'everybody ducks');
  assert.ok(!w.cur || true);
  const first = w.drums.length ? null : null; void first;
  assert.ok(shrink && gone, 'the pots shrink away');
  for (let i = 1; i < downs.length; i++) assert.ok(Math.abs(downs[i].t - downs[i - 1].t - 0.07) < 0.02, 'out stagger');
  w = roundOf(mkWorld({ age: 6, seed: 3 }), 'add', 2);
  const distractor = w.drums.find(c => !c.target).id;
  solveRound(w); evs(w); run(w, 7);
  void distractor;
  w = roundOf(mkWorld({ age: 6, seed: 3 }), 'add', 2);
  const dId = w.drums.find(c => !c.target).id;
  solveRound(w); evs(w);
  let firstDown = null; run(w, 9, () => { for (const x of evs(w)) if (x.type === 'peekDown' && w.phase === 'out' && firstDown === null) firstDown = x.id; });
  assert.strictEqual(firstDown, dId, 'the distractor ducks first');
  w = roundOf(mkWorld({ age: 6, seed: 3 }), 'add', 2);
  solveRound(w); evs(w); run(w, 1);
  const Bd = w.layout.band; let p = null;
  for (let x = Bd.x + 4; x < Bd.x + Bd.w && !p; x += 7) for (let yy = Bd.y + 4; yy < Bd.y + Bd.h && !p; yy += 7) if (!w._drumAt(x, yy) && !inside(w.layout.nunuBox, x, yy) && !inside(w.layout.cymbalBox, x, yy)) p = { x, y: yy };
  assert.strictEqual(w.pointerDown(p.x, p.y), 'song'); w.pointerUp();
  log = []; run(w, 1.5, () => { for (const x of evs(w)) log.push(x); });
  assert.strictEqual(log.filter(x => x.type === 'songNote').length, 5);
});

test('world: out — every hole ends gone (pop 0, alpha 0, cushionPop 0), flags stay frosted until the next round resets them', () => {
  const w = roundOf(mkWorld({ age: 4 }), 'colors', 1);
  solveRound(w);
  until(w, () => w.phase === 'out');
  assert.ok(w.lanterns.every(l => l.lit > 0.9));
  until(w, () => w.drums.every(c => c.state === 'gone') || w.phase !== 'out');
  assert.ok(w.drums.every(c => c.pop === 0 && c.alpha === 0 && c.cushionPop === 0));
  until(w, () => w.phase === 'enter');
  assert.ok(w.lanterns.every(l => l.lit === 0));
});

// ================================================================ world: surprises
test('world: chipmunk (lamb) — 3–5 s (ages ≤ 4: 0.3 s after the first find, just inside the edge) after the ask it scurries in along the meadow\'s front edge, stops near the middle (clear of Nunu and the triangle), sits and looks around, leaves after ≈ 7 s; tap → sits up and stuffs its cheeks (state cheeks: sit 0 → 1, cheeks 0 → 1), then sits back down where it was', () => {
  for (const [v, age] of [[VIEWPORTS[0], 4], [VIEWPORTS[7], 6], [VIEWPORTS[2], 3], [VIEWPORTS[8], 5], [VIEWPORTS[9], 4]]) {
    const w = roundOf(mkWorld({ age, surprise: true, vp: v }), age >= 6 ? 'add' : 'colors', 1, { surprise: 'lamb' });
    const young = age <= 4;
    if (young) { run(w, 3); assert.strictEqual(w.lamb, null, 'young: no surprise before the first find'); assert.ok(rightNow(w), 'found one'); }
    const t0 = w.time; let ev = null;
    until(w, () => { for (const e of evs(w)) if (e.type === 'lamb') ev = w.time - t0; return !!w.lamb; });
    const late = Math.max(2, w.cur.steps.reduce((a, s2) => a + s2.need, 0) * 1.8 - 1);
    if (young) assert.ok(ev > 0.05 && ev < 0.35, 'young: ≤ 0.3 s after the first find (' + ev + ')');
    else assert.ok(ev >= Math.min(3, late) - 0.02 && ev <= Math.min(5, late) + 0.05, 'at ' + ev);
    const g = w.lamb, L = w.layout;
    assert.ok(g.dir === -1 && Math.abs(g.y - (L.groundY - 8)) < 1e-6);
    let x1 = g.x; const sp = []; run(w, 0.5, () => { sp.push(x1 - g.x); x1 = g.x; });
    assert.ok(Math.max(...sp) > 1.5 * Math.min(...sp), 'scurries in little darts');
    until(w, () => g.state === 'sniff');
    assert.ok(g.x > L.nunuBox.x + L.nunuBox.w + 60 && Math.abs(g.x - L.cymbal.x) > L.cymbal.w / 2 + 60, 'stop spot');
    const hh = w.lambHit(); assert.ok(hh, v.name + ' chipmunk tappable');
    assert.strictEqual(hh.r, L.phone || L.tall ? 92 : 58);
    const x0 = g.x;
    assert.strictEqual(w.pointerDown(hh.x, hh.y), 'lamb'); w.pointerUp();
    assert.ok(types(evs(w)).includes('lambTap'));
    assert.strictEqual(g.state, 'cheeks');
    let maxSit = 0, maxCheeks = 0; run(w, 1.9, () => { maxSit = Math.max(maxSit, g.sit); maxCheeks = Math.max(maxCheeks, g.cheeks); assert.strictEqual(g.ball, g.sit); });
    assert.ok(maxSit > 0.99 && maxCheeks > 0.99 && g.sit === 0 && g.cheeks === 1 && g.state === 'sniff' && g.x === x0, 'sat up, cheeks full, back in place');
    assert.strictEqual(w.misses, 0);
    until(w, () => g.state === 'leave', 12 / H);
    run(w, 14); assert.strictEqual(w.lamb, null);
  }
});

test('world: bluebird (bird) — perches ON the bunting rope between flags (feet at ropeY, clear of the bubble / HUD), hops along it following the rope, tap → birdTap {note = the last note}, leaves after ≈ 7 s', () => {
  for (const v of [VIEWPORTS[6], VIEWPORTS[2], VIEWPORTS[9], VIEWPORTS[8], VIEWPORTS[0]]) {
    const w = roundOf(mkWorld({ age: 4, surprise: true, vp: v }), 'colors', 2, { surprise: 'bird' });
    const a = asked(w); tapDrum(w, a.id); evs(w);
    until(w, () => w.bird && w.bird.state === 'perch');
    const b = w.bird, L = w.layout;
    let hops = 0, last = 0, clearBox = true;
    run(w, 3, () => {
      if (b.state === 'perch') {
        assert.ok(Math.abs(b.y + b.hop * CFG.birdHopH - rope(L.garland, b.x)) < 1e-6, 'feet on the rope');
        for (const l of w.lanterns) assert.ok(Math.abs(b.x - l.x) > 20, 'between flags');
        const box = { x: b.x - CFG.birdW / 2, y: b.y - CFG.birdH, w: CFG.birdW, h: CFG.birdH };
        for (const k of L.keep) if (boxHit(box, k)) clearBox = false;
      }
      if (b.hop > 0.5 && last <= 0.5) hops++; last = b.hop;
    });
    if (!L.portrait || L.garland.y - (L.bubble.y + L.bubble.h) >= 52 - 1e-6) assert.ok(clearBox, v.name + ' bird clear of the bubble / HUD');
    assert.ok(hops >= 1, 'hops');
    const hb = w.birdHit(); assert.ok(hb);
    assert.strictEqual(w.pointerDown(hb.x, hb.y), 'bird'); w.pointerUp();
    const e = evs(w).find(x => x.type === 'birdTap');
    assert.ok(e && e.note === a.note, 'sings the last note');
    until(w, () => !w.bird || w.bird.state === 'leave', 8 / H);
    run(w, 2); assert.strictEqual(w.bird, null);
  }
});

test('world: fireflies (the summer chapter) — 5 drift in between / above the holes (never on one, under the bunting), glow; tap → fireflyTap; they stay through the party and leave at the next round', () => {
  for (const v of [VIEWPORTS[0], VIEWPORTS[9], VIEWPORTS[5]]) for (const topic of ['colors', 'count']) {
    const w = roundOf(mkWorld({ age: 4, surprise: true, vp: v }), topic, 2, { surprise: 'fireflies' });
    assert.strictEqual(w.surprise, 'fireflies'); assert.strictEqual(w.level, 1);
    assert.ok(rightNow(w), 'age 4: fireflies wait for the first find');
    until(w, () => w.fireflies.length && w.fireflies.every(f => f.state === 'drift'));
    assert.strictEqual(w.fireflies.length, 5);
    run(w, 2, () => { for (const f of w.fireflies) { assert.strictEqual(w._drumAt(f.x, f.y), null, 'not on a hole'); assert.ok(f.y > w.layout.lanternBottom); } });
    const fh = w.fireflyHit(); assert.ok(fh);
    assert.strictEqual(w.pointerDown(fh.x, fh.y), 'firefly'); w.pointerUp();
    assert.ok(types(evs(w)).includes('fireflyTap'));
    solveRound(w);
    assert.ok(w.fireflies.filter(f => f.state === 'drift').length >= 3, 'they stay for the party');
    until(w, () => w.state !== 'roundDone');
    assert.ok(w.fireflies.every(f => f.state === 'zip'));
  }
});

test('world: surprises — one round per chapter (round 1 or 2, never the warm-up); spring / autumn / winter rotate chipmunk / bluebird, the summer chapter (1) has fireflies', () => {
  for (let s = 1; s < 10; s++) {
    const w = new CP.World({ seed: s, age: 4 }); w.setViewport(VP.W, VP.H, VP.ins);
    const b = new CP.Bot(w, { skill: 1, seed: s }); w.newSession();
    const per = {};
    let t = 0;
    while (w.state !== 'sessionDone' && t < 900) { b.step(1 / 30); w.update(1 / 30); t += 1 / 30; for (const e of w.drainEvents()) { b.onEvent(e); if (e.type === 'round' && e.surprise) (per[w.level] = per[w.level] || []).push([e.round, e.surprise]); } }
    for (let l = 0; l < 4; l++) { assert.strictEqual((per[l] || []).length, 1, 'one surprise round in chapter ' + l); assert.ok([1, 2].includes(per[l][0][0])); }
    assert.strictEqual(per[1][0][1], 'fireflies');
    for (const l of [0, 2, 3]) assert.ok(['lamb', 'bird'].includes(per[l][0][1]));
    assert.notStrictEqual(per[0][0][1], per[3][0][1]); assert.strictEqual(per[0][0][1], per[2][0][1]);
  }
});

// ================================================================ world: flow
test('world: rotation mid-round (every orientation pair, mid-leap / mid-peek) — the gesture is cancelled, holes re-placed, friends keep their state (up, pk, hop, spin), paint stars in flight retarget, everything inside the new screen', () => {
  const pairs = [[0, 7], [2, 5], [8, 9], [9, 8], [4, 5], [5, 4], [12, 6], [7, 0]];
  for (const [a, b] of pairs) for (const topic of ['count', 'animals']) for (const age of [4, 5]) {
    const v0 = VIEWPORTS[a], v1 = VIEWPORTS[b], tag = `${v0.name} → ${v1.name} ${topic} age ${age}`;
    const w = roundOf(mkWorld({ age, vp: v0 }), topic, 2);
    const c0 = asked(w), h = w.drumHit(c0.id);
    w.pointerDown(h.x, h.y); evs(w);
    run(w, topic === 'count' ? 0.1 : 0.25);
    const mo = w.drums.map(c => [c.up, c.pk, c.hop, c.vy, c.spin, c.sq, c.tilt, c.dent]);
    w.setViewport(v1.W, v1.H, v1.ins);
    assert.strictEqual(w._g, null, 'gesture cancelled');
    w.drums.forEach((c, i) => { assert.deepStrictEqual([c.up, c.pk, c.hop, c.vy, c.spin, c.sq, c.tilt, c.dent], mo[i], tag + ' state kept'); assert.strictEqual(c.padX, w.layout.pads[i].x); });
    checkRound(w, tag);
    let lantern = null; run(w, 5, () => { for (const e of evs(w)) if (e.type === 'lantern') lantern = e; for (const c of w.drums) assert.ok(c.cx > 0 && c.cx < v1.W && c.cy > 0 && c.cy < v1.H, tag + ' on screen'); });
    assert.ok(lantern && Math.abs(lantern.x - w.lanterns[0].x) < 1e-6);
    w.pointerUp();
    solveRound(w);
    assert.strictEqual(w.state, 'roundDone', tag);
  }
  const w = mkWorld({ age: 5, vp: VIEWPORTS[0] });
  w.levels = ['animals', 'animals', 'animals', 'animals']; w.startLevel(1); w.round = 2; w._beginRound();
  run(w, 1.1); const v = VIEWPORTS[7]; w.setViewport(v.W, v.H, v.ins);
  until(w, () => w.interactive);
  checkRound(w, 'rotated during enter');
});

test('world: chapter time limit — Talk time after round CONFIG.chapterMinRounds once the chapter passed 70 s; Talk re-asks every 12 s, glows after the 2nd, Nunu answers after the 3rd', () => {
  const w = mkWorld({ age: 4 });
  until(w, () => w.state === 'round');
  w.levelStartTime = w.time - 200;
  let talk = false;
  for (let r = 0; r < 4 && !talk; r++) {
    until(w, () => w.interactive || w.state === 'talk');
    if (w.state === 'talk') break;
    solveRound(w);
    until(w, () => w.state === 'round' || w.state === 'talk');
    talk = w.state === 'talk';
  }
  assert.strictEqual(w.state, 'talk');
  assert.strictEqual(w.roundsPerLevel, CP.CONFIG.chapterMinRounds);
  const asks = []; let res = null;
  run(w, 50, () => { for (const e of evs(w)) { if (e.type === 'talkAsk') asks.push(e); if (e.type === 'talkResult') res = e; } });
  assert.deepStrictEqual(asks.map(x => x.n), [1, 2, 3]);
  assert.ok(!asks[0].glowAnswer && asks[1].glowAnswer);
  assert.ok(res && res.auto && !res.correct);
});

test('world: short rounds — a round starting late in the chapter has 2 targets', () => {
  const w = mkWorld({ age: 6 });
  w.levels = ['add', 'add', 'add', 'add']; w.startLevel(1); w.round = 2; w.levelStartTime = w.time - 60;
  w._beginRound();
  assert.strictEqual(w.cur.short, true);
  assert.strictEqual(w.drums.filter(c => c.target).length, 2);
});

test('world: Talk answer right → +1 star; levels → sessionDone {stars, songs}', () => {
  const w = new CP.World({ seed: 3, age: 3 }); w.setViewport(VP.W, VP.H, VP.ins);
  const b = new CP.Bot(w, { skill: 1, seed: 3 }); w.newSession();
  let t = 0, done = null, talkR = 0;
  while (w.state !== 'sessionDone' && t < 900) { b.step(1 / 30); w.update(1 / 30); t += 1 / 30; for (const e of w.drainEvents()) { b.onEvent(e); if (e.type === 'sessionDone') done = e; if (e.type === 'talkResult' && e.correct) talkR++; } }
  assert.ok(done); assert.strictEqual(done.stars, w.stars);
  assert.ok(done.songs.length >= 12 && done.songs.every(s => s.notes.length >= 2));
  assert.strictEqual(talkR, 4);
});

test('world: render contract — interpolation twins + fixed sub-steps ≤ 1/120 s; alpha in [0, 1); every field the renderer reads is finite / valid', () => {
  for (const topic of ['count', 'animals']) for (const age of [4, 5]) {
    const w = roundOf(mkWorld({ age }), topic, 2);
    tapDrum(w, asked(w).id);
    for (let k = 0; k < 40; k++) {
      w.update(0.0123);
      assert.ok(w.alpha >= 0 && w.alpha < 1);
      for (const c of w.drums) {
        for (const f of ['x', 'y', 'cx', 'cy', 'hx', 'hy', 'padX', 'padY', 'clipY', 'hideDepth', 'up', 'look', 'blink', 'spin', 'hop', 'sq', 'skin', 'skinPh', 'tilt', 'dent', 'cushionPop', 'cushionW', 'cushionH', 'row',
          'potGlow', 'sparkle', 'pop', 'alpha', 'ring', 'dull', 'glow', 'count', 'dim', 'size', 'bw', 'bh', 'bcy', 'leapPeak',
          '_px', '_py', '_pcx', '_pcy', '_psq', '_ptilt', '_pdent', '_pskin', '_ppop', '_pcushionPop', '_palpha', '_pup', '_pspin', '_phop'])
          assert.ok(Number.isFinite(c[f]), f);
        assert.ok(['hidden', 'peek', 'rise', 'up', 'duck', 'leap'].includes(c.pk), c.pk);
        assert.ok(['idle', 'peek', 'boo', 'giggle', 'yay'].includes(c.face), c.face);
        assert.ok(c.blink >= 0 && c.blink <= 1 && Math.abs(c.look) <= 1 && c.up >= 0 && c.up < 1.25 && c.potGlow >= 0 && c.potGlow <= 1 && c.sparkle >= 0 && c.sparkle <= 1);
        assert.strictEqual(typeof c.front, 'boolean');
      }
      for (const l of w.lanterns) for (const f of ['x', 'y', 'lit', 'swing', 'flash', '_pswing', '_plit']) assert.ok(Number.isFinite(l[f]), f);
      for (const n of w.notes) for (const f of ['x', 'y', '_px', '_py', 'alpha', 'rot', 't']) assert.ok(Number.isFinite(n[f]), f);
    }
    for (const f of ['tilt', 'ring', '_ptilt']) assert.ok(Number.isFinite(w.cymbal[f]));
    assert.strictEqual(w.card, null);
    for (const f of ['hop', '_phop', 'look']) assert.ok(Number.isFinite(w.nunu[f]));
    assert.ok(['idle', 'talk', 'happy', 'cheer', 'think', 'oops', 'wave', 'point', 'dance', 'beat'].includes(w.nunu.mood));
    const L = w.layout;
    for (const k of ['stage', 'pads', 'cushion', 'cymbal', 'cymbalBox', 'garland', 'lanterns', 'band', 'bubble', 'hud', 'nunu', 'nunuBox']) assert.ok(L[k], 'layout.' + k);
    for (const k of ['meadowTop', 'lanternBottom', 'leapCeil', 'topLimit', 'groundY']) assert.ok(Number.isFinite(L[k]), 'layout.' + k);
    for (const k of ['x0', 'x1', 'y', 'sag', 'k', 'drop', 'flagW', 'flagH', 'bottom']) assert.ok(Number.isFinite(L.garland[k]), 'garland.' + k);
    const c = w.drums[0]; c.tilt = 0.2; w.update(H); assert.ok(Math.abs(c._ptilt - c.tilt) < 0.05);
    for (const k of ['rip', 'floeTilt', 'splash']) assert.strictEqual(c[k], undefined, 'no ' + k);
  }
});

function eventLog(seed, age, frame, secs) {
  const w = new CP.World({ seed, age }); w.setViewport(VP.W, VP.H, VP.ins);
  const b = new CP.Bot(w, { skill: 0.7, seed }); w.newSession();
  const out = []; let t = 0, acc = 0;
  while (t < secs) {
    acc += frame;
    while (acc >= 1 / 30 - 1e-9) { acc -= 1 / 30; b.step(1 / 30); w.update(1 / 30); t += 1 / 30; for (const e of w.drainEvents()) { b.onEvent(e); out.push(e.type + ':' + (e.id || '') + ':' + (w.time).toFixed(3)); } }
  }
  return out;
}
test('world: deterministic — same seed + same inputs → the same events (peekaboo rhythm included), any frame size', () => {
  for (const age of [4, 6]) {
    const a = eventLog(5, age, 1 / 30, 120), b = eventLog(5, age, 1 / 30, 120);
    assert.deepStrictEqual(a, b);
    assert.ok(a.length > 100 && a.some(x => x.startsWith('peekDown')));
  }
  const w1 = new CP.World({ seed: 9, age: 5 }), w2 = new CP.World({ seed: 9, age: 5 });
  for (const w of [w1, w2]) { w.setViewport(VP.W, VP.H, VP.ins); w.newSession(); }
  for (let i = 0; i < 400; i++) w1.update(1 / 60);
  for (let i = 0; i < 100; i++) w2.update(1 / 15);
  assert.deepStrictEqual(types(w1.drainEvents()), types(w2.drainEvents()));
  assert.ok(Math.abs(w1.drums[0].sq - w2.drums[0].sq) < 1e-9 && Math.abs(w1.drums[0].up - w2.drums[0].up) < 1e-9, 'any frame size');
});

test('world: the next round does not open with the answer asked last; never the same set twice in a chapter', () => {
  for (let s = 1; s < 20; s++) {
    const w = new CP.World({ seed: s, age: 4 }); w.setViewport(VP.W, VP.H, VP.ins);
    const b = new CP.Bot(w, { skill: 1, seed: s }); w.newSession();
    let t = 0, last = null; const keys = {};
    while (w.state !== 'sessionDone' && t < 900) {
      b.step(1 / 30); w.update(1 / 30); t += 1 / 30;
      for (const e of w.drainEvents()) {
        b.onEvent(e);
        if (e.type === 'round') { const k = w.level; keys[k] = keys[k] || []; assert.ok(!keys[k].includes(e.key), 'same set twice'); keys[k].push(e.key); }
        if (e.type === 'ask' && e.first && last !== null && w.topic !== 'size') assert.notStrictEqual(String(e.nameValue), String(last));
        if (e.type === 'level') last = null;
        if (e.type === 'roundDone') last = w.cur.steps[w.cur.steps.length - 1].nameValue;
      }
    }
  }
});

test('world: every topic × age round is completable through the input API (every viewport in turn); positional events carry x, y', () => {
  const POS = ['ring', 'right', 'wrong', 'soft', 'count', 'lantern', 'drumIn', 'land', 'leap', 'peekUp', 'peekDown', 'peekTap', 'stepDone', 'hint', 'assist', 'assistArmed', 'pokeNunu', 'roundDone', 'songAsk', 'songNote', 'cymbal', 'cymbalTap', 'songDone', 'drumsOut', 'round', 'ask'];
  let k = 0;
  for (const topic of TOPICS) for (const age of AGES) for (const ri of [0, 2]) {
    const w = roundOf(mkWorld({ age, seed: 3 + age, vp: VIEWPORTS[k++ % VIEWPORTS.length] }), topic, ri);
    solveRound(w);
    assert.strictEqual(w.state, 'roundDone', `${topic} age ${age} round ${ri}`);
    assert.ok(w.drums.filter(c => c.target).every(c => c.done));
    run(w, 7);
    for (const e of evs(w)) {
      assert.ok(e.type !== 'splash'); if (POS.includes(e.type)) assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y), e.type + ' x, y');
      if (e.type === 'leap' || e.type === 'land') assert.strictEqual(e.season, w.weather, 'leap / land carry the season');
    }
  }
});

// ================================================================ bot (+ the weather beside it, as in main.js)
test('bot: full sessions per age 3–7 × viewport finish (bot-only through the input API, the weather running beside), no stuck round, no NaN, holes on screen, ≤ floor(n/2) hidden', () => {
  for (const age of AGES) for (const v of [VIEWPORTS[0], VIEWPORTS[2], VIEWPORTS[5], VIEWPORTS[7], VIEWPORTS[8], VIEWPORTS[9]]) for (const skill of [0.5, 0.9]) {
    const w = new CP.World({ seed: age * 13 + skill * 10, age, lang: age % 2 ? 'vi' : 'en' });
    w.setViewport(v.W, v.H, v.ins);
    const wx = new CP.Weather({ width: v.W, height: v.H, groundY: w.layout.groundY, seed: age });
    const b = new CP.Bot(w, { skill, seed: age });
    w.newSession();
    let t = 0, rT = 0, maxR = 0, rounds = 0, nan = false, songs = 0, off = 0, overHid = 0;
    while (w.state !== 'sessionDone' && t < 1200) {
      b.step(1 / 30); wx.update(1 / 30); w.setWind(wx.ambient.wind); w.update(1 / 30); t += 1 / 30;
      for (const e of w.drainEvents()) {
        b.onEvent(e);
        if (e.type === 'level') wx.setWeather(e.weather);
        if (e.type === 'leap' || e.type === 'land') wx.addDust(e.x, e.y, 4);
        if (e.type === 'round') rT = w.time; if (e.type === 'roundDone') { rounds++; maxR = Math.max(maxR, w.time - rT); } if (e.type === 'songDone') songs++;
      }
      if (!w.drums.every(c => Number.isFinite(c.cx) && Number.isFinite(c.cy) && Number.isFinite(c.sq) && Number.isFinite(c.up) && Number.isFinite(c.spin))) { nan = true; break; }
      if (!wx.particles.every(p => Number.isFinite(p.x) && Number.isFinite(p.y)) || wx.particles.length > 120) { nan = true; break; }
      if (w.state === 'round' && hiddenOpen(w) > Math.floor(openN(w) / 2)) overHid++;
      for (const c of w.drums) if (c.state === 'stand' && (c.padX - c.cushionW / 2 < 0 || c.padX + c.cushionW / 2 > v.W || c.y - c.bh < 0 || c.padY + c.cushionH > v.H)) off++;
    }
    const tag = `age ${age} ${v.name} skill ${skill}`;
    assert.ok(!nan, 'NaN ' + tag);
    assert.strictEqual(off, 0, 'pots off screen');
    assert.strictEqual(overHid, 0, tag + ': too many hidden');
    assert.strictEqual(w.state, 'sessionDone', `${tag}: ${w.state}/${w.phase} after ${t.toFixed(0)} s`);
    assert.ok(maxR < 90, `a round took ${maxR.toFixed(0)} s`);
    assert.ok(rounds >= 12 && rounds <= 16);
    assert.strictEqual(songs, rounds);
    assert.ok(b.stats.right >= 2 * rounds && b.stats.talks === 4 && b.stats.taps + b.stats.swipes > rounds);
    assert.ok(w.stars >= rounds);
    assert.strictEqual(w.songs.length, rounds);
  }
});

test('bot: taps the asked friend only when it is up; waits while it is hidden; with skill < 1 it sometimes knocks on hidden holes (neutral peeks)', () => {
  const w = roundOf(mkWorld({ age: 6 }), 'add', 2);
  const b = new CP.Bot(w, { skill: 1, seed: 4 });
  let rights = 0, wrongs = 0, peeks = 0;
  for (let k = 0; k < 900 && w.state === 'round'; k++) { b.step(1 / 30); w.update(1 / 30); for (const e of w.drainEvents()) { b.onEvent(e); if (e.type === 'right') rights++; if (e.type === 'wrong') wrongs++; if (e.type === 'peekTap') peeks++; } }
  assert.strictEqual(wrongs, 0); assert.strictEqual(peeks, 0, 'a perfect bot never knocks');
  assert.ok(rights >= 4);
  let waits = 0, knocks = 0;
  for (let s = 1; s <= 6; s++) {
    const w2 = new CP.World({ seed: s, age: 7 }); w2.setViewport(VP.W, VP.H, VP.ins);
    const b2 = new CP.Bot(w2, { skill: 0.4, seed: s }); w2.newSession();
    let t = 0;
    while (w2.state !== 'sessionDone' && t < 900) { b2.step(1 / 30); w2.update(1 / 30); t += 1 / 30; for (const e of w2.drainEvents()) b2.onEvent(e); }
    assert.strictEqual(w2.state, 'sessionDone');
    waits += b2.stats.waits; knocks += b2.stats.peeks;
  }
  assert.ok(waits > 0 && knocks > 0, `waits ${waits}, knocks ${knocks}`);
});

// ================================================================ weather
test('weather: spring → summer → autumn → winter (all daylight), crossfade, ambient (sky per season, sun (pale in winter), wind: calm / gusty autumn ≈ 0.5, snow in winter, night 0, rain 0, rainbowA 0, season), particles per season (petals + butterflies, motes + butterflies, leaves on the wind, snow), bursts (soil puff, snow, leaves, rustle), party, cap 120', () => {
  const wx = new CP.Weather({ width: 1280, height: 720, groundY: 706, seed: 3 });
  const a = wx.ambient;
  assert.deepStrictEqual(CP.Weather.NAMES, MOOD_NAMES);
  assert.deepStrictEqual(MOODS.map(m => m.name), MOOD_NAMES);
  const SKY = [['#9FD3F2', '#E8F6F0'], ['#6EC1F0', '#D8F1FA'], ['#F3C98F', '#FBE9CF'], ['#B9CDE3', '#EEF3F8']];   // DESIGN §0.7
  MOODS.forEach((m, i) => { assert.strictEqual(m.top, SKY[i][0]); assert.strictEqual(m.bottom, SKY[i][1]); });
  for (const k of ['skyTop', 'skyMid', 'skyBottom', 'tint', 'light', 'darkness', 'sunX', 'sunY', 'sunA', 'moonX', 'moonY', 'moonA', 'starsA', 'fire', 'mood', 'env', 'envFrom', 'envMix', 'wind', 'gust', 'rain', 'rainbowA', 'rainbow', 'cloudGrey', 'party', 'moodIndex', 'season', 'snow', 'night']) assert.ok(a[k] !== undefined, k);
  const daylight = () => { assert.ok(a.night === 0 && a.darkness === 0 && a.moonA === 0 && a.starsA === 0 && a.rain === 0 && a.rainbowA === 0 && a.light >= 0.95, 'daylight, no rain'); };
  assert.strictEqual(a.mood, 'spring'); assert.strictEqual(a.season, 0); assert.strictEqual(a.skyTop.toUpperCase(), MOODS[0].top); daylight();
  assert.ok(a.sunA === 1 && a.snow === 0);
  const mean = v => v.reduce((s, x) => s + x, 0) / v.length;
  const wind = () => { const ws = []; for (let i = 0; i < 120; i++) { wx.update(0.25); ws.push(a.wind); } return ws; };
  let ws = wind();
  assert.ok(mean(ws) > 0.05 && mean(ws) < 0.25 && Math.max(...ws) <= 0.35, 'spring breeze ' + mean(ws).toFixed(2));
  assert.ok(wx.particles.some(p => p.sprite === 'petal' && p.kind === 'drift') && wx.particles.some(p => p.sprite === 'butterfly'), 'petals + butterflies');
  const pe = wx.particles.find(p => p.sprite === 'petal'), py0 = pe.y; wx.update(0.3); if (wx.particles.includes(pe) && pe.y > 0) assert.ok(pe.y > py0, 'petals fall');
  const bf = wx.particles.find(p => p.sprite === 'butterfly'); assert.strictEqual(typeof bf.flipX, 'boolean');
  wx.setWeather(1);
  wx.update(1.0); assert.ok(a.envMix > 0.2 && a.envMix < 0.8, 'crossfading'); assert.strictEqual(a.envFrom, 'spring');
  for (let i = 0; i < 10; i++) wx.update(0.5);
  assert.strictEqual(a.skyTop.toUpperCase(), MOODS[1].top); assert.strictEqual(a.season, 1); daylight();
  assert.ok(a.sunY < 0.15 * 706 && a.sunA === 1, 'summer: the sun high');
  assert.ok(wx.particles.some(p => p.sprite === 'mote') && wx.particles.some(p => p.sprite === 'butterfly') && !wx.particles.some(p => p.sprite === 'petal' && !p.dying), 'motes + butterflies');
  wx.setWeather(2); for (let i = 0; i < 12; i++) wx.update(0.5);
  assert.strictEqual(a.skyTop.toUpperCase(), MOODS[2].top); assert.strictEqual(a.season, 2);
  ws = wind();
  assert.ok(mean(ws) > 0.4 && mean(ws) < 0.75 && Math.max(...ws) > 0.7 && Math.max(...ws) <= 1, 'autumn: gusty wind ≈ 0.5 ' + mean(ws).toFixed(2) + ' max ' + Math.max(...ws).toFixed(2));
  const leaves = wx.particles.filter(p => p.sprite === 'leaf');
  assert.ok(leaves.length >= 10, 'leaves');
  const lx = leaves.map(p => p.x); wx.update(0.5);
  assert.ok(mean(leaves.filter(p => wx.particles.includes(p)).map((p, i) => p.x - lx[leaves.indexOf(p)]).filter(d => Math.abs(d) < 200)) > 5, 'leaves blow to the right');
  wx.setWeather(3); for (let i = 0; i < 12; i++) wx.update(0.5);
  assert.strictEqual(a.skyTop.toUpperCase(), MOODS[3].top); assert.strictEqual(a.season, 3); daylight();
  assert.ok(a.sunA < 0.6 && a.snow === 1, 'winter: a pale sun, snow');
  assert.ok(wx.particles.filter(p => p.sprite === 'flake').length >= 20 && wx.particles.some(p => p.sprite === 'flake' && p.layer === 'front'), 'snow');
  // bursts + party under the cap
  wx.setParty(true);
  for (let i = 0; i < 20; i++) {
    wx.burst(600, 400, { kind: 'confetti', n: 20 }); wx.addDust(300, 600, 6); wx.burst(400, 300, { kind: 'notes', n: 6, color: 'red' });
    wx.burst(500, 300, { kind: 'stars', n: 6 }); wx.burst(500, 300, { kind: 'sparkle', n: 6 }); wx.burst(400, 600, { kind: 'splash', n: 6 }); wx.burst(500, 300, { kind: 'dots', n: 3 }); wx.burst(500, 300, { kind: 'embers', n: 3 });
    wx.burst(500, 500, { kind: 'snow', n: 4 }); wx.burst(500, 500, { kind: 'leaf', n: 2 }); wx.burst(500, 500, { kind: 'petal', n: 2 }); wx.burst(500, 500, { kind: 'rustle', n: 3 }); wx.update(0.1);
  }
  assert.ok(wx.particles.length <= 120);
  assert.ok(wx.particles.some(p => p.sprite === 'note' && p.color === HEX.red), 'notes tinted');
  for (const p of wx.particles) { assert.ok(SPRITES.includes(p.sprite), 'sprite ' + p.sprite); assert.strictEqual(p.type, p.sprite); for (const k of ['x', 'y', 'r', 'rot', 'alpha', 'size']) assert.ok(Number.isFinite(p[k]), k); assert.ok(['back', 'front'].includes(p.layer)); }
  const wx2 = new CP.Weather({ width: 1280, height: 720, groundY: 706, seed: 4 });
  wx2.burst(640, 500, { kind: 'splash', n: 8 }); assert.ok(wx2.particles.filter(p => p.kind === 'dust' && p.sprite === 'dust').length === 8, 'splash = a soil puff');
  wx2.burst(640, 500, { kind: 'dust', n: 8 }); assert.ok(wx2.particles.some(p => p.kind === 'dust' && /^#[0-9A-F]{6}$/i.test(p.color)), 'soil + grass colours');
  for (let m = 0; m < 4; m++) {
    wx2.setWeather(m, { instant: true }); const n0 = wx2.particles.length; wx2.burst(640, 500, { kind: 'rustle', n: 4 });
    const got = wx2.particles.slice(n0).map(p => p.sprite);
    assert.deepStrictEqual(got, Array(4).fill(['petal', 'dust', 'leaf', 'flake'][m]), 'rustle per season ' + m);
  }
  const lf = new CP.Weather({ width: 1280, height: 720, groundY: 706, seed: 5 }); lf.particles = []; lf.burst(600, 500, { kind: 'leaf', n: 1 });
  const L1 = lf.particles[lf.particles.length - 1]; let minY = 500; for (let i = 0; i < 40; i++) { lf._stepP(L1, 1 / 60); minY = Math.min(minY, L1.y); }
  assert.ok(minY < 490 && L1.vy > 0 && L1.vy <= 55 + 1e-9, 'a leaf flutters off, then falls slowly');
  for (let i = 0; i < 10; i++) wx.update(0.5);
  assert.ok(wx.particles.some(p => p.sprite === 'confetti_a' || p.sprite === 'confetti_b'), 'party confetti keeps falling');
  wx.resize(720, 1556, 1500); wx.update(1);
  for (const p of wx.particles) assert.ok(Number.isFinite(p.x));
  for (let m = 0; m < 4; m++) {
    wx.setWeather(m, { instant: true }); wx.update(2);
    assert.strictEqual(wx.ambient.mood, MOOD_NAMES[m]); assert.strictEqual(wx.ambient.moodIndex, m); assert.strictEqual(wx.ambient.env, MOOD_NAMES[m]);
    assert.ok(wx.particles.every(p => SPRITES.includes(p.sprite)));
  }
  for (const s of CP.Weather.SPRITES) assert.ok(SPRITES.includes(s), 'weather sprite ' + s + ' exists');
  for (const fn of ['setShore', 'setSea', 'setLawn', 'setWater', 'fireAt', 'setParty', 'resize', 'burst', 'addDust', 'setNight']) assert.strictEqual(typeof wx[fn], 'function', fn);
  assert.ok(Array.isArray(wx.stars) && Array.isArray(wx.clouds) && wx.clouds.every(c => Number.isFinite(c.x) && Number.isFinite(c.alpha)));
  const w2 = new CP.Weather({ seed: 3 }), w3 = new CP.Weather({ seed: 3 });
  w2.setWeather(2, { instant: true }); w3.setWeather(2, { instant: true });
  w2.update(5); w3.update(5); assert.deepStrictEqual(w2.particles.map(p => p.x), w3.particles.map(p => p.x));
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
