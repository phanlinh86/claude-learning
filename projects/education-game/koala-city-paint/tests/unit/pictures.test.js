#!/usr/bin/env node
// Kiki Paints the City — KC.Pictures unit tests (character artist B). Run from the game folder root:
//   node tests/unit/pictures.test.js      (exit 1 on any failure)
'use strict';
const assert = require('assert');
const path = require('path');
const { load } = require('./load');

const KC = load(['pictures.js']);
const P = KC.Pictures;
const PAD = 14;   // CONFIG.hitPad (DESIGN §2)
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
const J = v => JSON.parse(JSON.stringify(v));

// every valid opt per kind
function optsFor(kind, id) {
  const t = P.TEMPLATES[id];
  if (kind === 'parts') return [{}];
  if (kind === 'shapes') {
    const out = [];
    for (let n = 1; n <= t.maxSlots; n++) for (let s = 0; s < KC.SHAPES.length; s++)
      out.push({ shapes: Array.from({ length: n }, (_, i) => KC.SHAPES[(s + i * 3) % KC.SHAPES.length]) });
    return out;
  }
  if (kind === 'count') { const out = []; for (let n = 1; n <= 12; n++) for (const seed of [1, 2, 7, 42, 'abc', 99991]) out.push({ n, seed }); return out; }
  if (kind === 'scene') {
    const A = KC.CITY_ANIMALS, out = [];
    for (let n = 1; n <= 4; n++) for (let s = 0; s < A.length; s++) out.push({ animals: Array.from({ length: n }, (_, i) => A[(s + i * 3) % A.length]) });
    for (const a of A) { out.push({ animals: [a, a], sizes: ['big', 'small'] }); out.push({ animals: [a, a], sizes: ['small', 'big'] }); }
    return out;
  }
  if (kind === 'labels') {
    const out = [];
    for (let n = 2; n <= 5; n++) {
      out.push({ labels: 'ABCDE'.slice(0, n).split(''), kind: 'letter' });
      out.push({ labels: ['12', '7', '20', '3', '9'].slice(0, n), kind: 'number' });
      out.push({ labels: ['b', 'd', 'q', 'm', 'w'].slice(0, n), kind: 'letter' });
    }
    return out;
  }
  return [];
}
const KINDS = ['parts', 'shapes', 'count', 'scene', 'labels'];
function each(fn) { for (const k of KINDS) for (const id of P.list(k)) for (const o of optsFor(k, id)) fn(k, id, o, P.build(id, o)); }

test('exports', () => {
  assert.deepStrictEqual(J(KC.SHAPES), ['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'diamond', 'oval']);
  assert.deepStrictEqual(J(KC.CITY_ANIMALS), ['cat', 'dog', 'bird', 'duck', 'mouse', 'rabbit', 'squirrel', 'frog']);
  assert.ok(Array.isArray(KC.PART_NAMES) && KC.PART_NAMES.length >= 10 && KC.PART_NAMES.length <= 24);
  assert.strictEqual(new Set(KC.PART_NAMES).size, KC.PART_NAMES.length, 'PART_NAMES unique');
  for (const f of ['list', 'build', 'hit', 'validate', 'shapeD', 'animalIcon']) assert.strictEqual(typeof P[f], 'function');
  assert.strictEqual(P.DOT_R, 28);
});
test('template counts per kind (DESIGN §4.2)', () => {
  assert.ok(P.list('parts').length >= 10); assert.ok(P.list('shapes').length >= 4); assert.ok(P.list('count').length >= 4);
  assert.ok(P.list('scene').length >= 3); assert.ok(P.list('labels').length >= 2);
  for (const k of KINDS) for (const id of P.list(k)) assert.strictEqual(P.TEMPLATES[id].kind, k);
});
test('every template builds for every valid opt and validates', () => {
  let n = 0;
  each((k, id, o, pic) => { n++; const r = P.validate(pic); assert.strictEqual(r, null, id + ' ' + JSON.stringify(o) + ': ' + r); assert.strictEqual(pic.kind, k); });
  assert.ok(n > 500, 'built ' + n);
});
test('parts are inside the 600 × 400 box, sized for small fingers, with good fields', () => {
  each((k, id, o, pic) => {
    assert.strictEqual(pic.w, 600); assert.strictEqual(pic.h, 400);
    assert.ok(['drive', 'hop', 'fly', 'float', 'glow'].includes(pic.alive), id + ' alive ' + pic.alive);
    assert.ok(pic.parts.length >= 1 && pic.parts.length <= 14);
    for (const p of pic.parts) {
      const [x0, y0, x1, y1] = p.bbox;
      assert.ok(x0 >= 0 && y0 >= 0 && x1 <= 600 && y1 <= 400, id + '/' + p.id + ' outside');
      const min = p.role === 'label' ? 104 : p.role === 'spot' || p.role === 'shape' ? 60 : 70;
      if (p.role === 'spot') assert.ok(p.hit.rx * 2 >= min, id + '/' + p.id + ' spot too small');
      else assert.ok(x1 - x0 >= min && y1 - y0 >= min, id + '/' + p.id + ' too small');
      assert.ok(/^#[0-9A-Fa-f]{6}$/.test(p.def), id + '/' + p.id + ' def');
      assert.ok(typeof p.d === 'string' && /^M /.test(p.d));
      assert.ok(p.area > 0);
      assert.ok(['part', 'shape', 'spot', 'animal', 'label'].includes(p.role));
      if (k === 'parts') assert.ok(KC.PART_NAMES.includes(p.nameValue), id + '/' + p.id + ' name');
      if (k === 'shapes' && p.role === 'shape') assert.ok(KC.SHAPES.includes(p.nameValue) && p.nameKind === 'shape');
      if (k === 'count' && p.role === 'spot') assert.strictEqual(p.nameKind, 'spot');
      if (k === 'scene' && p.role === 'animal') assert.ok(KC.CITY_ANIMALS.includes(p.nameValue));
    }
    for (let i = 1; i < pic.parts.length; i++) assert.ok(pic.parts[i - 1].area >= pic.parts[i].area, 'sorted by area');
    for (const d of pic.deco) assert.ok(typeof d.d === 'string' && (d.fill || d.stroke));
  });
});
test('the safe tap point (cx, cy) hits that part — with and without the hit pad', () => {
  each((k, id, o, pic) => {
    for (const p of pic.parts) {
      assert.strictEqual(P.hit(pic, p.cx, p.cy, 0), p.id, id + '/' + p.id + ' pad 0');
      assert.strictEqual(P.hit(pic, p.cx, p.cy, PAD), p.id, id + '/' + p.id + ' pad ' + PAD);
      for (const [dx, dy] of [[6, 0], [-6, 0], [0, 6], [0, -6]]) assert.strictEqual(P.hit(pic, p.cx + dx, p.cy + dy, PAD), p.id, id + '/' + p.id + ' jitter');
    }
  });
});
test('hit: empty canvas → null; pad catches near misses; smallest area wins', () => {
  const bus = P.build('bus');
  assert.strictEqual(P.hit(bus, 590, 20, 0), null);
  assert.strictEqual(P.hit(bus, 590, 20, PAD), null);
  const wheels = bus.parts.find(p => p.id === 'wheels');   // one part, two ellipse pieces
  assert.strictEqual(wheels.hit.type, 'multi');
  assert.strictEqual(wheels.hit.list.length, 2);
  for (const h of wheels.hit.list) { assert.strictEqual(h.type, 'ellipse'); assert.ok(h.rx >= 30, 'wheel r ≥ 30'); assert.strictEqual(P.hit(bus, h.cx, h.cy, 0), 'wheels'); }
  const w0 = wheels.hit.list[0], x = w0.cx, y = w0.cy + w0.ry + 8;
  assert.strictEqual(P.hit(bus, x, y, 0), null);
  assert.strictEqual(P.hit(bus, x, y, PAD), 'wheels');
  const door = bus.parts.find(p => p.id === 'door');
  assert.strictEqual(P.hit(bus, door.cx, door.cy, PAD), 'door');   // the door sits on the body: the smaller part wins
});
test('parts templates: 3–4 named parts each, every PART_NAME is used, vehicles drive / buildings glow (DESIGN §4.2)', () => {
  const used = new Set();
  for (const id of P.list('parts')) {
    const pic = P.build(id);
    assert.ok(pic.parts.length >= 3 && pic.parts.length <= 4, id + ' has ' + pic.parts.length + ' parts');
    for (const p of pic.parts) { used.add(p.nameValue); assert.strictEqual(p.id, p.nameValue); }
  }
  for (const n of KC.PART_NAMES) assert.ok(used.has(n), 'unused part name ' + n);
  const alive = id => P.TEMPLATES[id].alive;
  for (const id of ['bus', 'car', 'fire_truck', 'ice_cream', 'scooter', 'tram']) assert.strictEqual(alive(id), 'drive', id);
  for (const id of ['house', 'shop', 'tree']) assert.strictEqual(alive(id), 'glow', id);
  for (const id of ['balloon', 'kite', 'toy_boat']) assert.strictEqual(alive(id), 'float', id);
});
test('paint dots: every part of every picture holds a 28-px disc at (cx, cy) on itself; parts pictures keep deco out of it', () => {
  each((k, id, o, pic) => {
    for (const p of pic.parts) {
      const r = p.role === 'shape' ? Math.min(28, 0.2 * Math.min(p.bbox[2] - p.bbox[0], p.bbox[3] - p.bbox[1])) : 28;
      for (let i = 0; i < 24; i++) {
        const a = i / 24 * Math.PI * 2;
        assert.strictEqual(P.hit(pic, p.cx + Math.cos(a) * r, p.cy + Math.sin(a) * r, 0), p.id, id + '/' + p.id + ' disc');
      }
    }
  });
  // validate() catches a disc that leaves the part and deco that covers a dot
  const bus = J(P.build('bus')); const roof = bus.parts.find(p => p.id === 'roof'); roof.cy = 84;
  assert.ok(/dot disc/.test(P.validate(bus) || ''), 'disc leaves the roof');
  const bus2 = P.build('bus'); const body = bus2.parts.find(p => p.id === 'body');
  bus2.parts = bus2.parts.map(p => p.id === 'body' ? Object.assign({}, p, { cx: 120, cy: 212 }) : p);   // onto a window
  assert.ok(/deco/.test(P.validate(bus2) || ''), 'a window covers the dot: ' + P.validate(bus2)); void body;
});
test('scene alive: a strict majority of birds flies, everything else hops', () => {
  for (const id of P.list('scene')) {
    assert.strictEqual(P.build(id, { animals: ['bird'] }).alive, 'fly');
    assert.strictEqual(P.build(id, { animals: ['bird', 'bird', 'cat'] }).alive, 'fly');
    assert.strictEqual(P.build(id, { animals: ['bird', 'cat'] }).alive, 'hop');
    assert.strictEqual(P.build(id, { animals: ['cat', 'frog', 'duck', 'bird'] }).alive, 'hop');
    assert.strictEqual(P.build(id, { animals: ['bird', 'bird'], sizes: ['big', 'small'] }).alive, 'fly');
  }
});
test('animal icons: every city animal, readable size, one part', () => {
  for (const a of KC.CITY_ANIMALS) {
    const ic = P.animalIcon(a);
    assert.strictEqual(ic.parts.length, 1);
    const b = ic.parts[0].bbox;
    assert.ok(b[2] - b[0] <= 201 && b[3] - b[1] <= 161 && Math.max(b[2] - b[0], b[3] - b[1]) > 150, a + ' icon ' + b);
  }
});
test('deterministic: same id + opt → identical pic; count seeds change the layout', () => {
  each((k, id, o, pic) => assert.deepStrictEqual(J(P.build(id, o)), J(pic)));
  for (const id of P.list('count')) {
    const a = J(P.build(id, { n: 6, seed: 1 })), b = J(P.build(id, { n: 6, seed: 2 }));
    assert.notDeepStrictEqual(a.parts.map(p => [p.cx, p.cy]), b.parts.map(p => [p.cx, p.cy]), id + ' seeds');
    assert.ok(P.TEMPLATES[id].spotName && a.spotName === P.TEMPLATES[id].spotName);
  }
});
test('count: exactly n non-overlapping spots, r ≥ 30, plus one figure', () => {
  for (const id of P.list('count')) for (let n = 1; n <= 12; n++) for (const seed of [3, 11, 'x']) {
    const pic = P.build(id, { n, seed }), spots = pic.parts.filter(p => p.role === 'spot');
    assert.strictEqual(spots.length, n);
    assert.strictEqual(pic.parts.filter(p => p.role === 'part').length, 1);
    for (const s of spots) assert.ok(s.hit.rx >= 30);
    for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) {
      const a = spots[i].hit, b = spots[j].hit;
      assert.ok(Math.hypot(a.cx - b.cx, a.cy - b.cy) >= a.rx + b.rx + 6, id + ' spots overlap');
    }
  }
  assert.throws(() => P.build('balloon_seller', { n: 13 }));
  assert.throws(() => P.build('balloon_seller', { n: 0 }));
  assert.deepStrictEqual(J(P.list('count').map(id => P.TEMPLATES[id].spotName).sort()), ['apple', 'balloon', 'bun', 'flower']);
});
test('shapes: every shape at every slot of every template', () => {
  for (const id of P.list('shapes')) {
    const max = P.TEMPLATES[id].maxSlots;
    assert.ok(max >= 3 && max <= 5, id + ' slots');
    for (let slot = 0; slot < max; slot++) for (const sh of KC.SHAPES) {
      const shapes = Array.from({ length: max }, (_, i) => KC.SHAPES[(i * 5 + 1) % 8]); shapes[slot] = sh;
      const pic = P.build(id, { shapes });
      assert.strictEqual(P.validate(pic), null, id + ' ' + shapes.join(','));
      const p = pic.parts.find(q => q.id === 's' + slot);
      assert.strictEqual(p.nameValue, sh); assert.strictEqual(P.hit(pic, p.cx, p.cy, PAD), p.id);
    }
    assert.strictEqual(P.build(id, { shapes: ['circle', 'star'] }).parts.filter(p => p.role === 'part').length, 1, id + ' body part');
  }
  assert.throws(() => P.build('bus_windows', { shapes: ['circle', 'blob'] }));
});
test('scene: big ≈ 1.6 × small, animals do not overlap', () => {
  for (const id of P.list('scene')) for (const a of KC.CITY_ANIMALS) {
    const pic = P.build(id, { animals: [a, a], sizes: ['big', 'small'] });
    const big = pic.parts.find(p => p.size === 'big'), small = pic.parts.find(p => p.size === 'small');
    const r = (big.bbox[2] - big.bbox[0]) / (small.bbox[2] - small.bbox[0]);
    assert.ok(r > 1.45 && r < 1.8, id + ' ' + a + ' ratio ' + r);
    assert.ok(small.bbox[2] - small.bbox[0] >= 110 || small.bbox[3] - small.bbox[1] >= 110, id + ' ' + a + ' small readable');
  }
});
test('labels: text, nameKind from opt.kind, numbers as numbers, r ≥ 52', () => {
  for (const id of P.list('labels')) {
    const pic = P.build(id, { labels: ['3', '12', '7'], kind: 'number' }), L = pic.parts.filter(p => p.role === 'label');
    assert.strictEqual(L.length, 3);
    assert.deepStrictEqual(J(L.map(p => p.nameValue).sort((a, b) => a - b)), [3, 7, 12]);
    for (const p of L) { assert.strictEqual(p.nameKind, 'number'); assert.ok(p.hit.rx >= 52); assert.ok(['3', '12', '7'].includes(p.text)); }
    const q = P.build(id, { labels: ['B', 'D', 'P', 'R'] });
    assert.ok(q.parts.filter(p => p.role === 'label').every(p => p.nameKind === 'letter' && p.text === p.nameValue));
  }
});
test('validate catches broken pics', () => {
  const pic = J(P.build('bus'));
  assert.strictEqual(P.validate(null), 'no parts');
  const a = J(pic); a.parts[0].def = 'blue'; assert.ok(P.validate(a));
  const b = J(pic); b.parts[0].cx = 2; b.parts[0].cy = 2; assert.ok(P.validate(b));
  const c = J(pic); c.parts[1].id = c.parts[0].id; assert.ok(P.validate(c));
  const e = J(pic); e.alive = 'swim'; assert.ok(P.validate(e), 'sea alive kinds are gone');
  const d = J(P.build('park_bench', { animals: ['cat', 'dog'] })); d.parts[1].hit = d.parts[0].hit; d.parts[1].cx = d.parts[0].cx; d.parts[1].cy = d.parts[0].cy;
  assert.ok(P.validate(d));
});
test('random opts: 3000 random builds of every kind validate', () => {
  const rnd = P.rngOf('stress'), pick = a => a[Math.floor(rnd() * a.length)];
  let n = 0;
  for (let i = 0; i < 3000; i++) {
    const k = pick(KINDS), id = pick(P.list(k)), t = P.TEMPLATES[id]; let o = {};
    if (k === 'shapes') { const m = 1 + Math.floor(rnd() * t.maxSlots); o = { shapes: Array.from({ length: m }, () => pick(KC.SHAPES)) }; }
    if (k === 'count') o = { n: 1 + Math.floor(rnd() * 12), seed: Math.floor(rnd() * 1e6) };
    if (k === 'scene') { const m = 1 + Math.floor(rnd() * 4); o = { animals: Array.from({ length: m }, () => pick(KC.CITY_ANIMALS)) };
      if (m === 2 && rnd() < 0.5) { o.animals[1] = o.animals[0]; o.sizes = rnd() < 0.5 ? ['big', 'small'] : ['small', 'big']; } }
    if (k === 'labels') { const m = 2 + Math.floor(rnd() * 4); o = { labels: Array.from({ length: m }, () => pick(['A', 'b', '7', '12', 'Đ', 'm'])), kind: 'letter' }; }
    const r = P.validate(P.build(id, o)); assert.strictEqual(r, null, id + ' ' + JSON.stringify(o) + ': ' + r); n++;
  }
  assert.strictEqual(n, 3000);
});
test('loads in plain node with global (no window)', () => {
  const g = global; delete g.KC;
  require(path.join(__dirname, '..', '..', 'game', 'js', 'pictures.js'));
  assert.ok(g.KC && g.KC.Pictures && g.KC.Pictures.list('parts').length >= 10);
  delete g.KC;
});
test('paint_art loads headless (no DOM) and exposes the API', () => {
  const S2 = load(['pictures.js', 'paint_art.js']);
  for (const f of ['drawCanvasFrame', 'drawPicture', 'drawPaintShell', 'drawBrush', 'drawSplash', 'drawIcon', 'drawGhostHand', 'drawBlob', 'drawDot'])
    assert.strictEqual(typeof S2.PaintArt[f], 'function', f);
  assert.strictEqual(S2.PaintArt.pal('red').base, '#E84A4A');
  assert.strictEqual(S2.PaintArt.pal('#123456').base, '#123456');
  assert.strictEqual(S2.PaintArt.pal('nope'), null);
});

let fail = 0;
const only = process.argv[2];
for (const t of tests) {
  if (only && !t.name.includes(only)) continue;
  try { t.fn(); console.log('ok   ' + t.name); } catch (e) { fail++; console.log('FAIL ' + t.name + '\n     ' + (e && e.message)); }
}
console.log(fail ? fail + ' failed' : 'all pictures tests passed');
process.exit(fail ? 1 : 0);
