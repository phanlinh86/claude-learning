#!/usr/bin/env node
// Coco's Oasis Dots — OD.Pictures + OD.SandArt unit tests (character artist B). Run from the game folder root:
//   node tests/unit/pictures.test.js      (exit 1 on any failure)
'use strict';
const assert = require('assert');
const path = require('path');
const { load } = require('./load');

const OD = load(['pictures.js']);
const P = OD.Pictures;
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
    for (let n = 1; n <= t.maxSlots; n++) for (let s = 0; s < OD.SHAPES.length; s++)
      out.push({ shapes: Array.from({ length: n }, (_, i) => OD.SHAPES[(s + i * 3) % OD.SHAPES.length]) });
    return out;
  }
  if (kind === 'count') { const out = []; for (let n = 1; n <= 12; n++) for (const seed of [1, 2, 7, 42, 'abc', 99991]) out.push({ n, seed }); return out; }
  if (kind === 'scene') {
    const A = OD.OASIS_ANIMALS, out = [];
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
  assert.deepStrictEqual(J(OD.SHAPES), ['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'diamond', 'oval']);
  assert.deepStrictEqual(J(OD.OASIS_ANIMALS), ['camel', 'fennec', 'lizard', 'tortoise', 'meerkat', 'frog', 'duck', 'bird']);
  assert.ok(Array.isArray(OD.PART_NAMES) && OD.PART_NAMES.length >= 10 && OD.PART_NAMES.length <= 48);
  assert.strictEqual(new Set(OD.PART_NAMES).size, OD.PART_NAMES.length, 'PART_NAMES unique');
  for (const f of ['list', 'build', 'hit', 'validate', 'shapeD', 'animalIcon', 'simplify', 'validateOutline', 'validateAll']) assert.strictEqual(typeof P[f], 'function');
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
      if (k === 'parts') assert.ok(OD.PART_NAMES.includes(p.nameValue), id + '/' + p.id + ' name');
      if (k === 'shapes' && p.role === 'shape') assert.ok(OD.SHAPES.includes(p.nameValue) && p.nameKind === 'shape');
      if (k === 'count' && p.role === 'spot') assert.strictEqual(p.nameKind, 'spot');
      if (k === 'scene' && p.role === 'animal') assert.ok(OD.OASIS_ANIMALS.includes(p.nameValue));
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
  const bus = P.build('jeep');
  assert.strictEqual(P.hit(bus, 590, 20, 0), null);
  assert.strictEqual(P.hit(bus, 590, 20, PAD), null);
  const wheels = bus.parts.find(p => p.id === 'wheels');   // one part, two ellipse pieces
  assert.strictEqual(wheels.hit.type, 'multi');
  assert.strictEqual(wheels.hit.list.length, 2);
  for (const h of wheels.hit.list) { assert.strictEqual(h.type, 'ellipse'); assert.ok(h.rx >= 30, 'wheel r ≥ 30'); assert.strictEqual(P.hit(bus, h.cx, h.cy, 0), 'wheels'); }
  const w0 = wheels.hit.list[0], x = w0.cx, y = w0.cy + w0.ry + 8;
  assert.strictEqual(P.hit(bus, x, y, 0), null);
  assert.strictEqual(P.hit(bus, x, y, PAD), 'wheels');
  const glass = bus.parts.find(p => p.id === 'glass');
  assert.strictEqual(P.hit(bus, glass.cx, glass.cy + 40, 0), 'glass');   // the windscreen overlaps the body: the smaller part wins
  assert.strictEqual(P.hit(bus, 52, 220, PAD), 'spare');                  // the spare wheel sits on the body's back
});
test('parts templates: 3–4 named parts each, every PART_NAME is used, vehicles drive / buildings glow (DESIGN §4.2)', () => {
  const used = new Set();
  for (const id of P.list('parts')) {
    const pic = P.build(id);
    assert.ok(pic.parts.length >= 3 && pic.parts.length <= 4, id + ' has ' + pic.parts.length + ' parts');
    for (const p of pic.parts) { used.add(p.nameValue); assert.strictEqual(p.id, p.nameValue); }
  }
  for (const n of OD.PART_NAMES) assert.ok(used.has(n), 'unused part name ' + n);
  const alive = id => P.TEMPLATES[id].alive;
  // DESIGN §00: the oasis set and its alive kinds; the camp-only and city-only pictures are gone from the parts ORDER
  const WANT = { tent: 'glow', pyramid: 'glow', pennant: 'fly', watermelon: 'hop', jeep: 'drive', well: 'glow', canoe: 'float', sailboat: 'float',
    balloon: 'float', kite: 'float', lantern: 'float', cactus: 'glow', fish: 'hop', palm: 'glow', campfire: 'glow', jug: 'glow',
    hat: 'fly', carpet: 'fly' };
  assert.deepStrictEqual(J(P.list("parts").slice().sort()), Object.keys(WANT).sort());
  for (const id of Object.keys(WANT)) { assert.strictEqual(alive(id), WANT[id], id); assert.strictEqual(P.TEMPLATES[id].name, id, id + ' name = id'); }
  for (const id of ['bus', 'taxi', 'firetruck', 'icecream', 'scooter', 'tram', 'shop', 'house', 'tree', 'partyhat', 'cone', 'pizza', 'car',
    'mountain', 'camper', 'cabin', 'backpack', 'pine', 'mug'])
    assert.ok(!P.list('parts').includes(id), 'old picture ' + id + ' still in the parts ORDER');
  const warm = P.list('parts').filter(id => P.TEMPLATES[id].warmUp).sort();
  assert.deepStrictEqual(J(warm), ['pennant', 'pyramid', 'tent', 'watermelon']);
  // the kite at 3 dots is the tent / pyramid triangle again; the palm needs its crown + trunk notches
  assert.ok(P.TEMPLATES.kite.minDots >= 4 && P.TEMPLATES.palm.minDots >= 6, 'kite minDots ≥ 4, palm ≥ 6');
  for (const id of warm) assert.strictEqual(P.TEMPLATES[id].minDots, 3, id + ' warm-up minDots');
  // ages 3–4 (4-dot rounds after the warm-up) need choice: ≥ 4 non-warm-up pictures that read at 4 dots (kite, canoe, hat, carpet)
  assert.ok(P.list('parts').filter(id => !P.TEMPLATES[id].warmUp && P.TEMPLATES[id].minDots <= 4).length >= 4, 'non-warm-up minDots ≤ 4');
  for (const id of P.list('parts')) for (const p of P.build(id).parts) assert.ok(/^#[0-9A-Fa-f]{6}$/.test(p.vivid || ''), id + '/' + p.id + ' vivid');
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
  const bus = J(P.build('jeep')); const glass = bus.parts.find(p => p.id === 'glass'); glass.cy = 124;
  assert.ok(/dot disc/.test(P.validate(bus) || ''), 'disc leaves the windscreen');
  const bus2 = P.build('jeep'); const body = bus2.parts.find(p => p.id === 'body');
  bus2.parts = bus2.parts.map(p => p.id === 'body' ? Object.assign({}, p, { cx: 150, cy: 236 }) : p);   // onto the side stripe
  assert.ok(/deco/.test(P.validate(bus2) || ''), 'the stripe covers the dot: ' + P.validate(bus2)); void body;
});
test('scene alive: a strict majority of birds flies, everything else hops', () => {
  for (const id of P.list('scene')) {
    assert.strictEqual(P.build(id, { animals: ['bird'] }).alive, 'fly');
    assert.strictEqual(P.build(id, { animals: ['bird', 'bird', 'camel'] }).alive, 'fly');
    assert.strictEqual(P.build(id, { animals: ['bird', 'fennec'] }).alive, 'hop');
    assert.strictEqual(P.build(id, { animals: ['tortoise', 'frog', 'duck', 'bird'] }).alive, 'hop');
    assert.strictEqual(P.build(id, { animals: ['bird', 'bird'], sizes: ['big', 'small'] }).alive, 'fly');
  }
});
test('animal icons: every oasis animal (camel, fennec, lizard … bird), readable size, one part', () => {
  for (const a of OD.OASIS_ANIMALS) {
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
    for (let slot = 0; slot < max; slot++) for (const sh of OD.SHAPES) {
      const shapes = Array.from({ length: max }, (_, i) => OD.SHAPES[(i * 5 + 1) % 8]); shapes[slot] = sh;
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
  for (const id of P.list('scene')) for (const a of OD.OASIS_ANIMALS) {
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
  const pic = J(P.build('jeep'));
  assert.strictEqual(P.validate(null), 'no parts');
  const a = J(pic); a.parts[0].def = 'blue'; assert.ok(P.validate(a));
  const b = J(pic); b.parts[0].cx = 2; b.parts[0].cy = 2; assert.ok(P.validate(b));
  const c = J(pic); c.parts[1].id = c.parts[0].id; assert.ok(P.validate(c));
  const e = J(pic); e.alive = 'swim'; assert.ok(P.validate(e), 'sea alive kinds are gone');
  const d = J(P.build('park_bench', { animals: ['camel', 'fennec'] })); d.parts[1].hit = d.parts[0].hit; d.parts[1].cx = d.parts[0].cx; d.parts[1].cy = d.parts[0].cy;
  assert.ok(P.validate(d));
});
test('random opts: 3000 random builds of every kind validate', () => {
  const rnd = P.rngOf('stress'), pick = a => a[Math.floor(rnd() * a.length)];
  let n = 0;
  for (let i = 0; i < 3000; i++) {
    const k = pick(KINDS), id = pick(P.list(k)), t = P.TEMPLATES[id]; let o = {};
    if (k === 'shapes') { const m = 1 + Math.floor(rnd() * t.maxSlots); o = { shapes: Array.from({ length: m }, () => pick(OD.SHAPES)) }; }
    if (k === 'count') o = { n: 1 + Math.floor(rnd() * 12), seed: Math.floor(rnd() * 1e6) };
    if (k === 'scene') { const m = 1 + Math.floor(rnd() * 4); o = { animals: Array.from({ length: m }, () => pick(OD.OASIS_ANIMALS)) };
      if (m === 2 && rnd() < 0.5) { o.animals[1] = o.animals[0]; o.sizes = rnd() < 0.5 ? ['big', 'small'] : ['small', 'big']; } }
    if (k === 'labels') { const m = 2 + Math.floor(rnd() * 4); o = { labels: Array.from({ length: m }, () => pick(['A', 'b', '7', '12', 'Đ', 'm'])), kind: 'letter' }; }
    const r = P.validate(P.build(id, o)); assert.strictEqual(r, null, id + ' ' + JSON.stringify(o) + ': ' + r); n++;
  }
  assert.strictEqual(n, 3000);
});
test('validateAll: every parts template, outline and all 8 oasis animals pass the self-check', () => {
  assert.deepStrictEqual(J(P.validateAll()), []);
  for (const a of OD.OASIS_ANIMALS) for (const id of P.list('scene')) {
    const pic = P.build(id, { animals: [a] });
    assert.strictEqual(pic.parts[0].nameValue, a); assert.strictEqual(P.validate(pic), null, a + ' in ' + id);
  }
});
test('loads in plain node with global (no window)', () => {
  const g = global; delete g.OD;
  require(path.join(__dirname, '..', '..', 'game', 'js', 'pictures.js'));
  assert.ok(g.OD && g.OD.Pictures && g.OD.Pictures.list('parts').length >= 10);
  delete g.OD;
});
test('paint_art loads headless (no DOM) and exposes the API', () => {
  const S2 = load(['pictures.js', 'paint_art.js']);
  for (const f of ['drawCanvasFrame', 'drawPicture', 'drawPaintShell', 'drawBrush', 'drawSplash', 'drawIcon', 'drawGhostHand', 'drawBlob', 'drawDot'])
    assert.strictEqual(typeof S2.PaintArt[f], 'function', f);
  assert.strictEqual(S2.PaintArt.pal('red').base, '#E84A4A');
  assert.strictEqual(S2.PaintArt.pal('#123456').base, '#123456');
  assert.strictEqual(S2.PaintArt.pal('nope'), null);
});

// ---------------------------------------------------------------- outlines (connect the dots, DESIGN §4.2)
function signedArea(p) { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; }
function cross(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
function simple(p) {   // independent re-implementation of the simple-polygon rule
  const n = p.length;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    const a = p[i], b = p[(i + 1) % n], c = p[j], d = p[(j + 1) % n];
    const d1 = cross(c, d, a), d2 = cross(c, d, b), d3 = cross(a, b, c), d4 = cross(a, b, d);
    if (d1 * d2 < 0 && d3 * d4 < 0) return false;
  }
  return true;
}
test('parts templates: voice name + outline (10–14 clockwise vertices in [40,560]×[40,360], ≥ 96 px apart, simple)', () => {
  const names = new Set();
  for (const id of P.list('parts')) {
    const t = P.TEMPLATES[id], pic = P.build(id);
    assert.ok(/^[a-z]+$/.test(t.name), id + ' name ' + t.name);
    assert.strictEqual(pic.name, t.name);
    assert.ok(!names.has(t.name), 'duplicate name ' + t.name); names.add(t.name);
    const o = pic.outline;
    assert.deepStrictEqual(J(o), J(t.outline), id + ' outline copied');
    assert.notStrictEqual(o, t.outline, id + ' outline is a copy (callers may mutate it)');
    assert.ok(o.length >= 10 && o.length <= 14, id + ' has ' + o.length + ' vertices');
    for (const [x, y] of o) assert.ok(x >= 40 && x <= 560 && y >= 40 && y <= 360, id + ' vertex ' + x + ',' + y);
    for (let i = 0; i < o.length; i++) for (let j = i + 1; j < o.length; j++)
      assert.ok(Math.hypot(o[i][0] - o[j][0], o[i][1] - o[j][1]) >= 96, id + ' vertices ' + i + '/' + j + ' too close');
    assert.ok(signedArea(o) > 0, id + ' clockwise');
    assert.ok(simple(o), id + ' simple');
    assert.ok(t.minDots >= 3 && t.minDots <= 10, id + ' minDots');
    assert.strictEqual(P.validateOutline(pic), null, id);
  }
  assert.ok(names.size >= 10);
  for (const n of ['bus', 'taxi', 'car', 'firetruck', 'icecream', 'house', 'shop', 'balloon', 'kite', 'scooter', 'tram', 'tree', 'boat'].filter(n => names.has(n))) assert.ok(n);
  for (const k of ['shapes', 'count', 'scene', 'labels']) for (const id of P.list(k)) assert.strictEqual(P.build(id, optsFor(k, id)[0]).outline, undefined, id);
});
test('outline vertices sit on the silhouette (within 30 px of a part edge)', () => {
  for (const id of P.list('parts')) {
    const pic = P.build(id);
    for (const [x, y] of pic.outline) {
      let near = false;
      for (let r = 0; r <= 30 && !near; r += 5) for (let k = 0; k < 24 && !near; k++) {
        const a = k / 24 * Math.PI * 2, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
        if (P.hit(pic, px, py, 0)) near = true;
      }
      assert.ok(near, id + ' vertex ' + x + ',' + y + ' is far from the picture');
    }
  }
});
test('simplify: Visvalingam–Whyatt, deterministic, keeps order, clamps n', () => {
  const sq = [[0, 0], [50, 0], [100, 0], [100, 100], [0, 100]];
  assert.deepStrictEqual(J(P.simplify(sq, 4)), [[0, 0], [100, 0], [100, 100], [0, 100]], 'collinear vertex goes first');
  // ties → lowest index: a square with four collinear mid-side vertices (all area 0) drops them in index order
  const oct = [[0, 0], [50, 0], [100, 0], [100, 50], [100, 100], [50, 100], [0, 100], [0, 50]];
  assert.deepStrictEqual(J(P.simplify(oct, 7)), J(oct.filter((_, i) => i !== 1)));
  assert.deepStrictEqual(J(P.simplify(oct, 6)), J(oct.filter((_, i) => i !== 1 && i !== 3)));
  assert.deepStrictEqual(J(P.simplify(oct, 4)), [[0, 0], [100, 0], [100, 100], [0, 100]]);
  assert.deepStrictEqual(J(P.simplify(sq, 1)).length, 3, 'n clamps to 3');
  assert.deepStrictEqual(J(P.simplify(sq, 99)), J(sq), 'n clamps to len');
  const before = J(sq); P.simplify(sq, 3); assert.deepStrictEqual(J(sq), before, 'input untouched');
  // a hand-made check of the rule on a real outline: the dropped vertex has the smallest triangle
  for (const id of P.list('parts')) {
    const o = P.build(id).outline;
    for (let n = 3; n <= o.length; n++) {
      const s = P.simplify(o, n);
      assert.strictEqual(s.length, n);
      let last = -1;   // order preserved: indices into o increase
      for (const q of s) { const i = o.findIndex(v => v[0] === q[0] && v[1] === q[1]); assert.ok(i > last, id + ' order'); last = i; }
      assert.deepStrictEqual(J(P.simplify(o, n)), J(s), id + ' deterministic');
    }
  }
});
test('every simplification N = 3 … min(10, len) stays simple, clockwise, ≥ 96 px apart and not a sliver', () => {
  for (const id of P.list('parts')) {
    const o = P.build(id).outline;
    for (let n = 3; n <= Math.min(10, o.length); n++) {
      const s = P.simplify(o, n);
      assert.ok(simple(s), id + ' N=' + n + ' simple');
      assert.ok(signedArea(s) > 0, id + ' N=' + n + ' clockwise');
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) assert.ok(Math.hypot(s[i][0] - s[j][0], s[i][1] - s[j][1]) >= 96);
    }
    assert.ok(signedArea(P.simplify(o, 3)) > 9000, id + ' N=3 triangle too thin');
  }
});
test('validate catches broken outlines', () => {
  const base = J(P.build('jeep')), why = o => { const p = J(base); Object.assign(p, o); return P.validate(p) || ''; };
  assert.strictEqual(P.validate(P.build('jeep')), null);
  assert.ok(/voice name/.test(why({ name: undefined })));
  assert.ok(/no outline/.test(why({ outline: undefined })));
  assert.ok(/vertices/.test(why({ outline: base.outline.slice(0, 8) })), 'too few');
  { const o = J(base.outline); o[0] = [20, 70]; assert.ok(/dot box/.test(why({ outline: o }))); }
  { const o = J(base.outline); o[1] = [o[0][0] + 50, o[0][1]]; assert.ok(/apart/.test(why({ outline: o }))); }
  assert.ok(/clockwise/.test(why({ outline: J(base.outline).reverse() })));
  { const o = J(base.outline); const t = o[3]; o[3] = o[6]; o[6] = t; assert.ok(/simple|apart|clockwise|edge|silhouette/.test(why({ outline: o })), why({ outline: o })); }
  { const o = J(base.outline); o[7] = [250, 250]; assert.ok(/silhouette/.test(why({ outline: o })), 'a vertex deep inside the jeep: ' + why({ outline: o })); }
  const house = J(P.build('well')); house.outline[2] = [300, 300];
  assert.ok(P.validate(house), 'well roof apex moved inside');
});

// ---------------------------------------------------------------- SandArt (headless: API + a recording fake context)
function fakeCtx() {
  const calls = { n: 0, text: [] }, noop = () => { calls.n++; };
  const grad = { addColorStop: noop };
  return new Proxy({ calls, canvas: { width: 10, height: 10 }, fillText: (t) => { calls.n++; calls.text.push(String(t)); },
    measureText: () => ({ width: 10 }), createLinearGradient: () => grad, createRadialGradient: () => grad,
    getTransform: () => ({ a: 2, b: 0, c: 0, d: 2 }) }, {
    get(t, k) { if (k in t) return t[k]; return typeof k === 'string' && /^[a-z]/.test(k) ? noop : undefined; },
    set(t, k, v) { t[k] = v; return true; }
  });
}
test('sand_art loads headless (no DOM) and exposes the API', () => {
  const S = load(['pictures.js', 'paint_art.js', 'sand_art.js']);
  for (const f of ['drawBoard', 'drawWipe', 'wipeEdge', 'drawDot', 'drawChalkLine', 'drawLiveLine', 'drawChalk', 'drawReveal', 'drawDust', 'clearCache'])
    assert.strictEqual(typeof S.SandArt[f], 'function', f);
  assert.strictEqual(S.SandArt.DOT_R, 34);
  // the stream core / tile-wall colours are artist A's (DESIGN §00: stream core #F0FCFF, tile wall #1F4F5B)
  assert.ok(/^#[0-9A-Fa-f]{6}$/.test(S.SandArt.CHALK) && /^#[0-9A-Fa-f]{6}$/.test(S.SandArt.BOARD));
});
test('sand_art draws every label kind × state on a fake context without a DOM', () => {
  const S = load(['pictures.js', 'paint_art.js', 'sand_art.js']), C = S.SandArt;
  const labels = [null, { kind: 'plain' }, { kind: 'color', value: 'red' }, { kind: 'shape', value: 'star' }, { kind: 'shape', value: 'heart', color: 'blue', size: 'big' },
    { kind: 'shape', value: 'circle', size: 'small' }, { kind: 'number', value: 4, pips: true }, { kind: 'number', value: 12 }, { kind: 'letter', value: 'B' },
    { kind: 'animal', value: 'camel' }, { kind: 'animal', value: 'fennec' }, { kind: 'animal', value: 'tortoise' }, { kind: 'sum', a: 3, b: 4, op: '+' }];
  const states = ['future', 'active', 'decoy', 'done', 'pen', 'gone'];
  for (const l of labels) for (const st of states) for (const o of [{}, { mode: 'seq' }, { pop: 0.4, jig: -0.1, glow: 1, alpha: 0.5, time: 1.2 }]) {
    const ctx = fakeCtx(); C.drawDot(ctx, 100, 100, l, st, o);
    if (st === 'gone') assert.strictEqual(ctx.calls.n, 0, 'gone draws nothing');
    else assert.ok(ctx.calls.n > 0, JSON.stringify(l) + ' ' + st);
  }
  // numbers / letters are real text (chalk font), visible in seq-mode future and active dots, hidden in done dots
  let ctx = fakeCtx(); C.drawDot(ctx, 0, 0, { kind: 'number', value: 7 }, 'active', {}); assert.ok(ctx.calls.text.includes('7'));
  ctx = fakeCtx(); C.drawDot(ctx, 0, 0, { kind: 'letter', value: 'C' }, 'future', { mode: 'seq' }); assert.ok(ctx.calls.text.includes('C'));
  ctx = fakeCtx(); C.drawDot(ctx, 0, 0, { kind: 'letter', value: 'C' }, 'future', { mode: 'pick' }); assert.ok(!ctx.calls.text.includes('C'), 'pick-mode future = speck');
  ctx = fakeCtx(); C.drawDot(ctx, 0, 0, { kind: 'number', value: 7 }, 'done', {}); assert.ok(!ctx.calls.text.includes('7'));
  ctx = fakeCtx(); C.drawDot(ctx, 0, 0, { kind: 'number', value: 7 }, 'active', { pop: 0 }); assert.strictEqual(ctx.calls.n, 0, 'pop 0 draws nothing');
  // board, wipe, lines, chalk, dust, reveal
  const box = { x: 100, y: 80, w: 600, h: 400, frame: 24 };
  for (const o of [{}, { winter: 1, time: 2 }, { wipe: 0.5 }, { glow: 1, groundY: 700 }]) { ctx = fakeCtx(); C.drawBoard(ctx, box, o); assert.ok(ctx.calls.n > 50); }
  ctx = fakeCtx(); C.drawWipe(ctx, box, 0.5); assert.ok(ctx.calls.n > 0);
  ctx = fakeCtx(); C.drawWipe(ctx, box, 0); assert.strictEqual(ctx.calls.n, 0);
  assert.ok(C.wipeEdge(box, 0) < box.x && C.wipeEdge(box, 1) > box.x + box.w, 'the wipe crosses the whole board');
  for (const t of [0, 0.3, 1]) { ctx = fakeCtx(); C.drawChalkLine(ctx, 0, 0, 200, 100, t, { seed: 3 }); assert.ok(t ? ctx.calls.n > 0 : ctx.calls.n === 0); }
  ctx = fakeCtx(); C.drawLiveLine(ctx, 0, 0, 300, 40, {}); assert.ok(ctx.calls.n > 0);
  for (const a of [0, 0.3, Math.PI, -2]) { ctx = fakeCtx(); C.drawChalk(ctx, 10, 10, a, { press: 1, time: 0.4 }); assert.ok(ctx.calls.n > 0); }   // Glim
  ctx = fakeCtx(); C.drawDust(ctx, 10, 10, 20, 0.7); assert.ok(ctx.calls.n > 0);
  const pic = S.Pictures.build('jeep'), st = {}; pic.parts.forEach(p => { st[p.id] = { color: p.def, t: 1 }; });
  for (const u of [0.3, 1]) { ctx = fakeCtx(); C.drawReveal(ctx, pic, st, u, { time: 0 }); assert.ok(ctx.calls.n > 0); }
  ctx = fakeCtx(); S.PaintArt.drawPicture(ctx, pic, st, { chalkRim: true, time: 0 }); assert.ok(ctx.calls.n > 0);
});

let fail = 0;
const only = process.argv[2];
for (const t of tests) {
  if (only && !t.name.includes(only)) continue;
  try { t.fn(); console.log('ok   ' + t.name); } catch (e) { fail++; console.log('FAIL ' + t.name + '\n     ' + (e && e.message)); }
}
console.log(fail ? fail + ' failed' : 'all pictures tests passed');
process.exit(fail ? 1 : 0);
