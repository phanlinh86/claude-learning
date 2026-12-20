#!/usr/bin/env node
// SC.ClamArt — headless unit tests (character artist B, Suri's Clam Pairs). Run from the game folder: node tests/unit/clam_art.test.js
// Uses a recording mock 2D context: every API and face kind must draw without throwing, never pass NaN/Infinity to the
// canvas, keep save/restore balanced, and obey the colour rules of DESIGN §3.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function loadArt() {
  const sandbox = { console, Math, Date, JSON };
  sandbox.window = sandbox;   // no document: the module must be node-safe and paint uncached
  vm.createContext(sandbox);
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'game', 'js', 'clam_art.js'), 'utf8');
  vm.runInContext(src, sandbox, { filename: 'clam_art.js' });
  return sandbox.SC.ClamArt;
}

// ---------------------------------------------------------------- recording mock context
function mockCtx() {
  const calls = [], bad = [];
  let depth = 0, maxDepth = 0;
  const grad = () => ({ addColorStop(o, c) { if (!(o >= 0 && o <= 1)) bad.push('colorStop offset ' + o); check('addColorStop', [c]); } });
  function check(name, args) {
    args.forEach((a, i) => { if (typeof a === 'number' && !isFinite(a)) bad.push(name + ' arg ' + i + ' = ' + a); });
  }
  const props = { font: '10px sans-serif', globalAlpha: 1 };
  const methods = {
    save() { depth++; maxDepth = Math.max(maxDepth, depth); },
    restore() { depth--; if (depth < 0) bad.push('restore without save'); },
    createLinearGradient: grad, createRadialGradient: grad,
    measureText(t) { const px = parseFloat(String(props.font).replace(/^\D*?(\d+(\.\d+)?)px.*$/, '$1')) || 10; return { width: String(t).length * px * 0.6, actualBoundingBoxAscent: px * 0.7, actualBoundingBoxDescent: px * 0.05 }; },
    getTransform() { return { a: 2, b: 0, c: 0, d: 2, e: 0, f: 0 }; }
  };
  const ctx = new Proxy({}, {
    get(_, k) {
      if (k in methods) return (...a) => { calls.push(k); check(k, a); return methods[k](...a); };
      if (k in props) return props[k];
      return (...a) => { calls.push(k); check(k, a); };
    },
    set(_, k, v) {
      if (typeof v === 'number' && !isFinite(v)) bad.push('set ' + k + ' = ' + v);
      if ((k === 'fillStyle' || k === 'strokeStyle') && typeof v === 'string' && /NaN|undefined/.test(v)) bad.push(k + ' = ' + v);
      props[k] = v; return true;
    }
  });
  return { ctx, calls, bad, depth: () => depth };
}
function run(name, fn) {
  const m = mockCtx();
  fn(m.ctx);
  assert.deepStrictEqual(m.bad, [], name + ': bad canvas args');
  assert.strictEqual(m.depth(), 0, name + ': save/restore unbalanced');
  assert.ok(m.calls.length > 0, name + ': drew nothing');
  return m;
}

const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
const LA = loadArt();
const COLS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
const THINGS = ['fish', 'shell', 'starfish', 'boat', 'ball', 'bucket'];
const OLD_THINGS = ['butterfly', 'balloon', 'flower', 'kite', 'cup', 'boot'];
const FACES = [
  ...THINGS.concat(OLD_THINGS).map(o => ({ kind: 'color', value: 'red', color: 'red', obj: o })),
  ...['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'bogus'].map(s => ({ kind: 'shape', value: s, shape: s, color: 'blue' })),
  ...Array.from({ length: 12 }, (_, i) => ({ kind: 'dots', value: i + 1, n: i + 1 })),
  { kind: 'number', value: 7, n: 7, text: '7' }, { kind: 'number', value: 12, n: 12, text: '12' },
  { kind: 'letter', value: 'A', text: 'A' }, { kind: 'letter', value: 'Đ', text: 'Đ' },
  { kind: 'text', value: '7 + 8', text: '7 + 8' }, { kind: 'text', value: '12 − 5', text: '12 − 5' },
  { kind: 'number', value: 7, n: 7, text: '7', parity: 'odd' }, { kind: 'dots', value: 4, n: 4, parity: 'even' },
  { kind: 'parity', value: 9 }, { kind: 'parity', value: 4, dots: true },
  { kind: 'number', value: 3, n: 3, text: '3', scale: 0.6 }, { kind: 'color', value: 'blue', color: 'blue', obj: 'boat', scale: 1.2 },
  { kind: 'animal', value: 'panda', sprite: 'animal_panda' }, { kind: 'animal', value: 'bee', sprite: 'animal_bee', scale: 0.6 },
  { kind: 'food', value: 'bamboo', sprite: 'food_bamboo', animal: 'panda' }, { kind: 'food', value: 'honey' },
  { kind: 'home', value: 'nest', sprite: 'home_nest', animal: 'bird' }, { kind: 'home', value: 'hive' }
];
const OPENS = [0, 0.001, 0.05, 0.25, 0.3, 0.45, 0.5, 0.55, 0.75, 0.9, 1, 1.05, 1.12, 1.5, -0.2, NaN, undefined];
const sticker = f => f.kind === 'animal' || f.kind === 'food' || f.kind === 'home';

// ---------------------------------------------------------------- API surface
test('exports the DESIGN API (+ clam / reef / card / shop / pod / stone aliases)', () => {
  ['drawLeaf', 'drawClam', 'drawCard', 'drawReef', 'drawShop', 'drawAnemone', 'drawLollipop', 'drawPearl', 'drawSweet', 'shelfY', 'drawPod', 'drawStone', 'drawPad', 'drawSprout', 'drawSparkle', 'railY', 'drawFace', 'drawTree', 'drawThing', 'drawButterfly', 'drawGarland', 'drawStar', 'drawFern', 'geometry', 'lidTop', 'vineY', 'clearCache'].forEach(k =>
    assert.strictEqual(typeof LA[k], 'function', k));
  assert.strictEqual(LA.drawStone, LA.drawLeaf); assert.strictEqual(LA.drawPod, LA.drawLeaf); assert.strictEqual(LA.drawClam, LA.drawLeaf); assert.strictEqual(LA.drawSparkle, LA.drawButterfly);
  assert.strictEqual(LA.drawCard, LA.drawLeaf); assert.strictEqual(LA.drawShop, LA.drawTree); assert.strictEqual(LA.drawReef, LA.drawTree); assert.strictEqual(LA.drawSweet, LA.drawButterfly);
  assert.strictEqual(LA.drawPearl, LA.drawButterfly); assert.strictEqual(LA.drawSprout, LA.drawFern); assert.strictEqual(LA.drawLollipop, LA.drawAnemone);
  assert.deepStrictEqual(Array.from(LA.MOODS), ['morning', 'noon', 'sunset', 'night']); assert.strictEqual(LA.SEASONS, LA.MOODS);
  assert.deepStrictEqual(Object.keys(LA.COLORS).sort(), COLS.slice().sort());
  COLS.forEach(k => ['base', 'dark', 'light', 'shade'].forEach(p => assert.match(LA.COLORS[k][p], /^#[0-9A-F]{6}$/, k + '.' + p)));
  assert.strictEqual(LA.COLORS.red.base, '#E84A4A'); assert.strictEqual(LA.COLORS.pink.dark, '#C9558A');
  assert.strictEqual(JSON.stringify(LA.THINGS), JSON.stringify(THINGS), 'DESIGN §5 colour things');
  // DESIGN §3 clam palette: shell-cream outside, coral-blush ribs, pearly cream inside, sea-ink outline, a pale pearl
  assert.strictEqual(LA.CLAM.base, '#F3E2CC'); assert.strictEqual(LA.CLAM.rib, '#E7B9A6'); assert.strictEqual(LA.CLAM.shade, '#C99784');
  assert.strictEqual(LA.CLAM.inner, '#FFF6EC'); assert.strictEqual(LA.CLAM.pearl, '#FBF7F0'); assert.strictEqual(LA.CLAM.line, '#24384A');
  assert.strictEqual(LA.CARD, LA.CLAM); assert.strictEqual(LA.HULL, LA.CLAM); assert.strictEqual(LA.STONE, LA.CLAM);
  assert.strictEqual(LA.PORT.fill, '#FFF6EC'); assert.strictEqual(LA.PORT.rim, '#F3E2CC'); assert.strictEqual(LA.NAVY, '#24384A');
  assert.strictEqual(LA.GEODE, LA.PORT); assert.strictEqual(LA.UNDER, LA.PORT);
  assert.strictEqual(LA.AMBER, '#FFE08A'); assert.strictEqual(LA.GOLDGLOW, '#FFE08A');
  assert.ok(!COLS.some(k => LA.COLORS[k].base === LA.CLAM.trim), 'trim is not an answer colour');
});

test('every face kind × every open value × options draws cleanly (NaN-free, balanced)', () => {
  for (const f of FACES) for (const o of OPENS) {
    let sprites = 0;
    run('stone ' + f.kind + ' ' + o, ctx => LA.drawStone(ctx, 120, 120, f, o, {
      light: 0.6, glow: 0.4, bloom: 1.1, squash: 0.18, season: 2, bounce: 8, wiggle: 0.1, night: 0.7, alpha: 0.8, t: 1.3, seed: 5,
      sprite: (name, x, y, size) => { sprites++; assert.ok(isFinite(x + y + size) && size > 0); assert.match(name, /^(animal|food|home)_/); }
    }));
    const shows = isFinite(o) && o > LA.FACE_OPEN;   // the face fades in on the lid's inner panel from FACE_OPEN
    if (sticker(f) && shows) assert.ok(sprites > 0, 'sprite callback for ' + f.kind + ' at ' + o);
    if (!sticker(f) || !shows) assert.strictEqual(sprites, 0, 'no face unless the inner panel shows (' + f.kind + ' ' + o + ')');
  }
});

test('stone options: squash, bloom 0→1.2, seasons, Lolo leftovers ignored, bad values, tiny and huge sizes', () => {
  const f = { kind: 'color', value: 'red', color: 'red', obj: 'bucket' };
  [0, 0.18, 0.5, 1, 7, -1].forEach(sq => [0, 0.5, 1].forEach(o => run('squash ' + sq, ctx => LA.drawStone(ctx, 130, 130, f, o, { squash: sq }))));
  [0, 0.01, 0.15, 0.35, 0.55, 0.75, 1, 1.2, 3].forEach(b => [0, 1, 2, 3, 9].forEach(se => run('bloom ' + b, ctx => LA.drawStone(ctx, 130, 130, f, 1, { bloom: b, season: se, light: 1 }))));
  run('stone leaf opts', ctx => LA.drawLeaf(ctx, 140, 180, f, 0.5, { leaf: '#336699', leafDark: '#112233', vine: '#557733', flower: '#E3C6F0', stem: 40 }));
  run('stone no opt', ctx => LA.drawLeaf(ctx, 120, 120, f, 1));
  run('stone null face', ctx => LA.drawLeaf(ctx, 120, 120, null, 1, { bloom: 0.5 }));
  run('stone junk opt', ctx => LA.drawLeaf(ctx, 120, 120, f, 0.7, { stem: NaN, light: 'x', glow: Infinity, bloom: -1, night: NaN, bounce: NaN, wiggle: NaN, alpha: NaN, squash: NaN, season: NaN, t: NaN }));
  run('stone tiny', ctx => LA.drawLeaf(ctx, 2, 2, f, 1, { stem: 1, squash: 0.3 }));
  run('stone huge', ctx => LA.drawLeaf(ctx, 900, 900, f, 0.3, { stem: 200, light: 1, bloom: 1.2 }));
  run('stone NaN size', ctx => LA.drawLeaf(ctx, NaN, undefined, f, 1));
  run('fern direct', ctx => LA.drawFern(ctx, 0, 0, 80, 0.6, 1));
  run('fern colour', ctx => LA.drawFern(ctx, 0, 0, 80, 1.2, 0, '#6FAE5B'));
  const calls = o => { const m = mockCtx(); LA.drawStone(m.ctx, 120, 120, f, 1, o); return m.calls.length; };
  assert.ok(calls({ bloom: 1 }) > calls({ bloom: 1, noFern: true }), 'noFern skips the frond');
  assert.strictEqual(calls({ bloom: 1, noFern: true }), calls({}), 'noFern = no bloom');
});

test('sticker faces without a sprite name ask for food_ / animal_ / home_<value>', () => {
  const names = [];
  run('food', ctx => LA.drawLeaf(ctx, 140, 140, { kind: 'food', value: 'honey' }, 1, { sprite: n => names.push(n) }));
  run('animal', ctx => LA.drawLeaf(ctx, 140, 140, { kind: 'animal', value: 'bee' }, 1, { sprite: n => names.push(n) }));
  run('home', ctx => LA.drawLeaf(ctx, 140, 140, { kind: 'home', value: 'hive' }, 1, { sprite: n => names.push(n) }));
  assert.deepStrictEqual(names, ['food_honey', 'animal_bee', 'home_hive']);
});

test('the outside is identical on every clam (no memory cue), and no parity colour leaks', () => {
  const trace = (face, open, extra) => {
    const seen = new Set(), m = mockCtx();
    const ctx = new Proxy(m.ctx, { set(t, k, v) { if (k === 'strokeStyle' || k === 'fillStyle') seen.add(v); t[k] = v; return true; } });
    LA.drawLeaf(ctx, 120, 120, face, open, Object.assign({ squash: 0.1 }, extra || {}));
    return { calls: m.calls.join(','), seen };
  };
  for (const o of [0, 0.2, 0.4, 0.49]) {
    const a = trace(FACES[0], o).calls;
    FACES.forEach(f => assert.strictEqual(trace(f, o).calls, a, 'top side differs at ' + o + ' for ' + JSON.stringify(f)));
    FACES.forEach(f => assert.strictEqual(trace(f, o, { glow: 1 }).calls, trace(FACES[0], o, { glow: 1 }).calls, 'hint differs'));
  }
  const odd = { kind: 'number', value: 7, n: 7, text: '7', parity: 'odd' };
  for (const o of [0, 0.3]) FACES.forEach(f => assert.strictEqual(trace(f, o, { light: 1 }).calls, trace(FACES[0], o, { light: 1 }).calls, 'lit top differs'));
  assert.ok(!trace(odd, 0).seen.has(LA.COLORS.blue.base), 'blue ring leaked on the closed clam');
  assert.ok(trace(odd, 1).seen.has(LA.COLORS.blue.base), 'odd → blue ring on the inner panel');
  assert.ok(trace({ kind: 'dots', value: 4, n: 4, parity: 'even' }, 1).seen.has(LA.COLORS.orange.base), 'even → orange ring');
});

test('geometry: a scallop clam in w × h — bottom on +h/2, shell 0.96·w wide, closed in the bottom ≈ half, picture box ≈ 0.6·w on the open lid, anemone at +0.42·w on the ledge', () => {
  const w = 130, h = 130, G = LA.geometry(w, h);
  assert.ok(Math.abs(G.body.w - w) < 1e-9 && Math.abs(G.body.h - h) < 1e-9, 'body size');
  assert.ok(Math.abs(G.body.cy + G.body.ry - h / 2) < 1e-9, 'bottom of the box on +h/2');
  assert.ok(Math.abs(G.shellW - 0.96 * w) < 1e-6, 'shell width 0.96w');
  assert.ok(G.closedTop > -0.12 * h && G.closedTop < 0.1 * h, 'the closed clam fills the bottom ≈ half: top ' + (G.closedTop / h).toFixed(3));
  assert.ok(G.openTop < -0.45 * h && G.openTop > -0.66 * h, 'the open lid reaches the top of the box (≤ 0.16·h into the row gap): ' + (G.openTop / h).toFixed(3));
  assert.ok(G.hy > G.closedTop && G.hy < h / 2, 'hinge at the back of the closed clam');
  assert.deepStrictEqual(Array.from(G.bottom), [0, h / 2]); assert.strictEqual(G.pivot.y, h / 2); assert.strictEqual(G.stem, 0);
  assert.strictEqual(G.shelf.y, h / 2, 'rests on the ledge, no gap');
  assert.ok(G.face.w >= 0.58 * w && G.face.w <= 0.64 * w, 'picture box ≈ 0.6w (visual QA)');
  assert.ok(G.face.safe >= 0.2 * w, 'safe content radius');
  assert.ok(G.face.cy - G.face.h / 2 >= G.openTop - 0.08 * h && G.face.cy + G.face.h / 2 <= G.hy, 'picture inside the open lid');
  assert.ok(G.top === -h / 2, 'top edge');
  assert.ok(Math.abs(G.fern.x - 0.42 * w) < 1e-9 && G.fern.y === h / 2 && G.lollipop === G.fern && G.anemone === G.fern, 'anemone base by the clam, lower right');
  assert.ok(G.thick > 0 && G.thick < 0.1 * w, 'shell thickness');
  assert.ok(G.pearl.y > G.hy && G.pearl.y < h / 2, 'pearl in the bowl');
  ['notch', 'tip', 'orchid', 'panel', 'r', 'rim'].forEach(k => assert.ok(k in G, 'old key ' + k));
});
test('anemone sprouts beside the clam (≤ 0.22w past its edge) and grows out of the ledge top (bounding probe)', () => {
  for (const b of [0.05, 0.3, 0.6, 1, 1.2]) for (const se of [0, 2, 3]) {
    let maxX = -1e9, maxY = -1e9, minY = 1e9, tx = 0, ty = 0, stack = [];
    const m = mockCtx();
    const ctx = new Proxy(m.ctx, { get(t, k) {
      if (k === 'translate') return (x, y) => { tx += x; ty += y; };
      if (k === 'save') return () => stack.push([tx, ty]);
      if (k === 'restore') return () => { [tx, ty] = stack.pop(); };
      if (k === 'rotate' || k === 'scale') return () => {};
      if (k === 'moveTo' || k === 'lineTo') return (x, y) => { maxX = Math.max(maxX, tx + x); maxY = Math.max(maxY, ty + y); minY = Math.min(minY, ty + y); };
      return t[k];
    } });
    LA.drawFern(ctx, 0.4 * 130, 65, 0.6 * 130, b, se, 'red', 1.5);
    assert.ok(maxX <= 130 / 2 + 0.22 * 130, 'lollipop x ' + maxX.toFixed(1) + ' at bloom ' + b);
    assert.ok(maxY <= 65 + 0.04 * 130, 'lollipop below the shelf top ' + maxY.toFixed(1));
    assert.ok(maxY >= 65 - 2, 'lollipop grows out of the shelf top ' + maxY.toFixed(1));
    assert.ok(minY >= 65 - 0.6 * 130, 'lollipop stays under the card top');
  }
});
test('anemone: the tentacle tips are the pair colour; unknown colours fall back to a calm pink', () => {
  const seen = c => { const s = new Set(), m = mockCtx(); const ctx = new Proxy(m.ctx, { set(t, k, v) { if (k === 'strokeStyle' || k === 'fillStyle') s.add(v); t[k] = v; return true; } }); LA.drawLollipop(ctx, 80, c, 1, 0.5); return s; };
  COLS.forEach(k => assert.ok(seen(k).has(LA.COLORS[k].base), k + ' swirl'));
  assert.ok(seen('#336699').has('#336699'), 'hex swirl');
  assert.ok(seen('nope').has(LA.COLORS.pink.base), 'fallback pink');
  run('lollipop direct', ctx => LA.drawLollipop(ctx, 80, 'blue', 1.15, 2));
  run('lollipop junk', ctx => LA.drawLollipop(ctx, NaN, undefined, 1, NaN));
  { const m = mockCtx(); LA.drawLollipop(m.ctx, 80, 'red', NaN); assert.strictEqual(m.calls.length, 0, 'bloom NaN → nothing'); }
});

test('dot layouts: every count 1–12 fits the safe circle of the picture box, dots ≥ 0.055·w for counts ≤ 10 on the 0.62·w box (visual QA)', () => {
  const fb = LA.geometry(100, 100).face.w / 100;
  for (let n = 1; n <= 12; n++) {
    const L = LA.DOT_LAYOUTS[n]; assert.strictEqual(L[2].length, n, 'count ' + n);
    const far = Math.max(...L[2].map(p => Math.hypot(p[0], p[1]) * L[1] + L[0]));
    assert.ok(far <= (n <= 2 ? 0.45 : 0.43), 'layout ' + n + ' reaches ' + far.toFixed(3) + ' of the box');
    if (n <= 10) assert.ok(L[0] * fb >= 0.054, 'dot radius for ' + n + ' = ' + (L[0] * fb).toFixed(3) + 'w');
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) assert.ok(Math.hypot(L[2][i][0] - L[2][j][0], L[2][i][1] - L[2][j][1]) * L[1] >= 2 * L[0], 'dots ' + n + ' overlap');
  }
});

// ---------------------------------------------------------------- opening on the hinge (DESIGN §1.1)
test('hinge: θ = open·0.62π; the lid\'s outer side shrinks toward the hinge, turns edge-on at the camera angle, then the inner side grows above it', () => {
  const G = LA.geometry(120, 120), E = LA.CAMERA;
  assert.ok(Math.abs(LA.LID_MAX - 0.62 * Math.PI) < 1e-12);
  const top = o => LA.lidTop(120, 120, o);
  assert.ok(top(0) > G.hy, 'closed: the lid\'s front edge lies in front of (below) the hinge');
  let prev = top(0);
  for (let o = 0.05; o <= 1.0001; o += 0.05) { const y = top(o); assert.ok(y < prev, 'the far edge rises monotonically up to open 1 (' + o.toFixed(2) + ')'); prev = y; }
  const oE = E / LA.LID_MAX;
  assert.ok(Math.abs(top(oE) - G.hy) < 1e-9, 'edge-on at θ = E');
  assert.ok(top(0.75) < G.hy - 0.3 * 120, 'open 0.75: the inner side stands well above the hinge');
  assert.ok(top(1) >= -0.66 * 120 && top(1.12) >= -0.68 * 120, 'the open lid stays near the box (≤ 0.18·h above it)');
  assert.ok(top(1.12) > top(1) - 0.05 * 120, 'the overshoot past upright adds only a little height (the lid swings back over the hinge)');
  assert.ok(isFinite(top(NaN)) && top(-1) === top(0), 'junk open → closed');
});
test('hinge: every opening is the same motion (axis / fdir ignored); the face fades in only from FACE_OPEN; shadow unless shadow:false; the peek shows a glint', () => {
  const count = (o, opt) => { const m = mockCtx(); LA.drawClam(m.ctx, 120, 120, FACES[0], o, opt); return m.calls.join(','); };
  for (const o of [0, 0.3, 0.6, 1]) assert.strictEqual(count(o, { axis: 'y', fdir: -1 }), count(o, { axis: 'x', fdir: 1 }), 'axis/fdir ignored at ' + o);
  let sprites = 0;
  LA.drawClam(mockCtx().ctx, 120, 120, { kind: 'animal', value: 'fish' }, LA.FACE_OPEN - 0.01, { sprite: () => sprites++ });
  assert.strictEqual(sprites, 0, 'no face before FACE_OPEN');
  LA.drawClam(mockCtx().ctx, 120, 120, { kind: 'animal', value: 'fish' }, 0.75, { sprite: () => sprites++ });
  assert.strictEqual(sprites, 1, 'face at 0.75');
  assert.ok(LA.FACE_OPEN <= 0.75 && LA.FACE_FULL <= 0.75, 'full face by open 0.75 (DESIGN §1.1)');
  [0, 0.5, 1].forEach(l => run('lift ' + l, ctx => LA.drawClam(ctx, 120, 120, FACES[3], 0.3, { lift: l })));
  assert.ok(count(0, {}).length > count(0, { shadow: false }).length, 'contact shadow drawn unless shadow:false');
  assert.ok(count(0.22, { shadow: false }).split(',').length > count(0, { shadow: false }).split(',').length, 'the hint peek draws the glint in the gap');
  [-0.06, 0.06].forEach(wg => run('shiver ' + wg, ctx => LA.drawClam(ctx, 120, 120, FACES[0], 1, { wiggle: wg })));
});

test('drawFace, drawThing, drawButterfly, drawGarland, drawStar', () => {
  for (const f of FACES) {
    run('face ' + f.kind, ctx => LA.drawFace(ctx, 140, 140, f, { sprite: () => {}, glow: 0.5, bounce: 4, wiggle: -0.1 }));
    run('face plain ' + f.kind, ctx => LA.drawFace(ctx, 100, 100, f, { plain: true }));
  }
  run('face null', ctx => LA.drawFace(ctx, 100, 100, null));
  for (const o of THINGS) for (const c of COLS.concat(['#336699', 'nope'])) for (const s of [20, 70, 240]) run('thing ' + o + c, ctx => LA.drawThing(ctx, o, c, s));
  run('thing unknown', ctx => LA.drawThing(ctx, 'teapot', 'red', 80));
  run('thing NaN', ctx => LA.drawThing(ctx, 'boat', 'red', NaN));
  for (const o of OLD_THINGS) run('old thing ' + o, ctx => LA.drawThing(ctx, o, 'blue', 70));
  for (const fl of [0, 0.7, 1.57, 3.14, 99, NaN]) for (const c of COLS.concat(['#5FC7C9', 'nope'])) run('pearl bubble', ctx => LA.drawButterfly(ctx, c, 50, fl));
  run('dragonfly tiny', ctx => LA.drawButterfly(ctx, 'blue', 0, 1)); run('dragonfly NaN', ctx => LA.drawButterfly(ctx, 'blue', NaN, NaN));
  for (const t of [0, 1.7, 99]) {
    run('garland', ctx => LA.drawGarland(ctx, 0, 0, 600, 20, t));
    run('garland short', ctx => LA.drawGarland(ctx, 0, 0, 30, 0, t));
  }
  run('garland degenerate', ctx => LA.drawGarland(ctx, 5, 5, 5, 5, NaN));
  run('star', ctx => LA.drawStar(ctx, 80, '3'));
  run('star plain', ctx => LA.drawStar(ctx, 40));
});

test('drawTree (reef wall): every crest kind × rock × mood × night × light, rows, bad input', () => {
  const rect = { x: 300, y: 120, w: 760, h: 520, roofH: 48, pad: 36, door: null,
    rows: [{ y: 330, x0: 336, x1: 1024 }, { y: 560, x0: 336, x1: 1024 }] };
  LA.KINDS.concat(['kapok', 'fig', 'palm', 'bogus', undefined]).forEach((kind, i) => Object.keys(LA.ROCKS).concat(['#8A6A4E', 'nope']).forEach((rock, j) => {
    [0, 1, 2, 3].forEach(season => [0, 0.5, 1].forEach(night => run('site ' + kind + rock + season + night, ctx => LA.drawTree(ctx, rect,
      rock[0] === '#' ? { bark: rock, barkDark: '#5E4532', moss: '#8DBA6A', flower: '#F7C9D6', kind, seed: i * 7 + j } : { rock, kind, seed: i * 7 + j },
      { light: j / 3, t: 2.5, night, season, sway: 2 }))));
  }));
  run('site portrait', ctx => LA.drawTree(ctx, { x: 40, y: 260, w: 640, h: 1210, roofH: 45, pad: 41, cw: 150, rows: [{ y: 450, x0: 81, x1: 639 }] }, { kind: 'palm' }, { season: 3 }));
  run('site no season', ctx => LA.drawTree(ctx, rect, { bark: '#7D7266' }));
  // the world's own w.building shape (mechanics: rock / ledge / flag / fern / kind quarry|mesa|cliff)
  ['quarry', 'mesa', 'cliff'].forEach((kind, i) => [0, 3].forEach(season => run('site world ' + kind, ctx => LA.drawTree(ctx, rect,
    { rock: '#CDAE84', rockDark: '#9E7F5A', sand: '#E6CFA3', ledge: '#A88B6A', ledgeDark: '#7A6248', flag: '#E8735F', fern: '#6FAE5B', kind, seed: i }, { season }))));
  assert.strictEqual(LA._site(rect, { kind: 'cliff' }).T.kind, 'spire');
  run('site season junk', ctx => LA.drawTree(ctx, rect, {}, { season: 'winter' }));
  run('tree minimal', ctx => LA.drawTree(ctx, { x: 0, y: 0, w: 300, h: 300 }, null));
  run('tree null', ctx => LA.drawTree(ctx, null, null, null));
  run('tree junk', ctx => LA.drawTree(ctx, { x: NaN, y: 'a', w: -5, h: 0, rows: [null, { y: NaN }] }, { bark: 'zzz', seed: NaN }, { t: NaN, night: NaN, light: NaN }));
});

test('vineY: the clams\' bottom line is flat at row.y everywhere; railY = ledge top = row.y', () => {
  const row = { y: 100, x0: 0, x1: 600 };
  [0, 150, 300, 600, -50, 900].forEach(x => assert.strictEqual(LA.vineY(row, x, 3, 1, 2), 100));
  assert.strictEqual(LA.vineY({ y: 100, x0: 0, x1: 600, knots: [200] }, 100), 100);
  assert.strictEqual(LA.vineY(null, 5), 0); assert.ok(isFinite(LA.vineY({ y: NaN }, 50, NaN, NaN, NaN)));
  assert.strictEqual(LA.ledgeY, LA.vineY);
  assert.strictEqual(LA.railY({ y: 100 }, 150), 100); assert.strictEqual(LA.shelfY, LA.vineY); assert.strictEqual(LA.railY(null), 0);
});
test('reef geometry: ledges run 0.3·cw past x0 / x1, top at row.y, 0.13·cw thick, slots under the clams, bounds cover the crest and the ledges', () => {
  const rect = { x: 100, y: 100, w: 700, h: 500, roofH: 45, pad: 33, cw: 150, rows: [{ y: 300, x0: 133, x1: 767 }] };
  const S = LA._site(rect, {}, 0), r = S.R.rows[0];
  assert.ok(Math.abs(r.e0 - (133 - 45)) < 1e-9 && Math.abs(r.e1 - (767 + 45)) < 1e-9, 'rail ends');
  assert.strictEqual(r.railY, 300, 'shelf top = row.y (cards stand on it)');
  assert.ok(Math.abs(S.R.th - 19.5) < 1e-9, 'wafer thickness 0.13·cw');
  assert.ok(S.R.drip < 0.1 * 150 && S.R.front + S.R.th + S.R.drip <= Math.max(30, 0.26 * 150), 'ledge + hanging moss fit in the row gap');
  assert.ok(S.bounds.y <= S.R.crestTop && S.R.aTop === 100 - 45 && S.R.crestTop < S.R.wallTop && S.R.wallTop < 100, 'crest inside the bounds, above the wall top');
  // pads inferred from the world grid (pods from x + pad, gap max(18, 0.16·cw)): 634 px → 4 pods of 150 + 3 gaps of 11.33
  assert.strictEqual(r.pods.length, 4); assert.ok(Math.abs(r.pods[0] - 208) < 1e-6 && Math.abs(r.pods[3] - 692) < 1e-6, 'pads ' + r.pods);
  // explicit pod centres win (a centred short last row)
  const S2 = LA._site(Object.assign({}, rect, { rows: [{ y: 300, x0: 133, x1: 767, pods: [325, 575] }] }), {}, 0);
  assert.deepStrictEqual(S2.R.rows[0].pods, [325, 575]);
  const S3 = LA._site(Object.assign({}, rect, { pods: [[300, 'x', 500]] }), {}, 0);
  assert.deepStrictEqual(S3.R.rows[0].pods, [300, 500]);
  run('pad direct', ctx => LA.drawPad(ctx, 100, 200, 140, { light: 0.5, t: 2 }));
  run('pad junk', ctx => LA.drawPad(ctx, NaN, undefined, NaN, null));
  assert.ok(S.bounds.x <= r.e0 && S.bounds.x + S.bounds.w >= r.e1 && S.bounds.y < rect.y - rect.roofH && S.bounds.y + S.bounds.h >= rect.y + rect.h);
  assert.ok(Math.abs(LA._site({ x: 0, y: 0, w: 300, h: 300, pad: 33 }).R.cw - 150) < 1e-9, 'cw from pad / 0.22');
});

// ---------------------------------------------------------------- colour rules (DESIGN §3)
const C = LA._contrast, chroma = LA._chroma, lum = LA._lum;
test('text ink ≥ 4.5:1 on the underside (plain and sunlit)', () => {
  for (const bg of [LA.GEODE.fill, LA.GEODE.fill2, LA.GEODE.lit, LA._mix(LA.GEODE.fill, LA.GEODE.lit, 0.55)]) {
    assert.ok(C(LA.INK.ink, bg) >= 4.5, 'ink on ' + bg + ' = ' + C(LA.INK.ink, bg).toFixed(2));
  }
});
test('answer colours stand out from the cream underside (dark outline ≥ 3:1; yellow ≥ 2.2)', () => {
  COLS.forEach(k => assert.ok(C(LA.COLORS[k].dark, LA.UNDER.fill) >= (k === 'yellow' ? 2.2 : 3), k + ' ' + C(LA.COLORS[k].dark, LA.UNDER.fill).toFixed(2)));
});
test('yellow outline ≥ 3:1 on the plain and the sunlit underside (QA)', () => {
  for (const bg of [LA.UNDER.fill, LA.UNDER.fill2, LA._mix(LA.UNDER.fill, LA.UNDER.lit, 0.55)])
    assert.ok(C(LA.YELLOW_LINE, bg) >= 3, 'yellow line on ' + bg + ' = ' + C(LA.YELLOW_LINE, bg).toFixed(2));
});
test('pylons stay inside the pad on the inner side for every pad (QA: never under a pod)', () => {
  for (const pad of [26, 36, 48, 70]) {
    const rect = { x: 100, y: 100, w: 700, h: 500, roofH: 40, pad };
    const t = LA._pillarInner(rect);
    assert.ok(t.left <= rect.x + pad - 1, 'left pylon under a pod: ' + (t.left - rect.x).toFixed(1) + ' > pad ' + pad);
    assert.ok(t.right >= rect.x + rect.w - pad + 1, 'right pylon under a pod');
  }
});
test('answer green is clearly different from the anemone column and the sea moss (Δ ≥ 40 in RGB)', () => {
  const rgb = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
  const d = (a, b) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
  [LA.FERN.base, LA.FERN.light, LA.MOSS].forEach(b => assert.ok(d(b, LA.COLORS.green.base) >= 40, b + ' vs answer green ' + d(b, LA.COLORS.green.base).toFixed(1)));
});
test('reef rock, ledges, sand, crest and clam pastels calmer than answer colours; flags, crest and streamer shells paler than the answer purple / pink', () => {
  const minAnswer = Math.min(...COLS.map(k => chroma(LA.COLORS[k].base)));
  Object.values(LA.ROCKS).forEach(([b, d]) => { assert.ok(chroma(b) < minAnswer * 0.8, b + ' muted'); assert.ok(lum(d) < lum(b)); });
  [LA.CLAM.base, LA.CLAM.inner, LA.CLAM.rib, LA.CLAM.edge, LA.CLAM.sheenPink, LA.CLAM.sheenLilac, LA.CLAM.sheenMint].forEach(c => assert.ok(chroma(c) < minAnswer * 0.8, c + ' clam pastels muted'));
  [LA.LEDGE.base, LA.LEDGE.top, LA.LEDGE.knob, LA.SAND.base].concat(LA.WALLS.flat(), LA.CREST).forEach(c => assert.ok(chroma(c) < minAnswer * 0.8, c + ' reef pastel muted'));
  const WORLD = [['#CDAE84', '#9E7F5A'], ['#C2A88C', '#907862'], ['#D4B690', '#A5865F'], ['#C7A27A', '#94744F']].map(([rock, rockDark]) => ({ rock, rockDark, ledge: '#A88B6A', ledgeDark: '#7A6248', flag: '#E8735F' }));
  for (let se = 0; se < 4; se++) for (const tr of ['#8A6A4E', '#7D7266', '#8E5E4A', '#B03030'].map(bark => ({ bark })).concat(WORLD)) {
    const T = LA._site({}, tr, se).T;
    if (T.flag) assert.ok(chroma(T.flag) < minAnswer, 'softened flag ' + T.flag);
    [T.frame, T.rail, T.railTop, T.pylon, T.wall, T.ledge, T.ledgeTop, T.pillar].concat(T.crest).forEach(c => assert.ok(chroma(c) < minAnswer * 0.8, 'reef colour ' + c + ' mood ' + se + ' too loud'));
  }
  [LA.CLAM.sheenPink, LA.CLAM.sheenMint].concat(LA.FLAGS, LA.BUNTING, LA.CREST).forEach(o => {
    ['purple', 'pink'].forEach(k => assert.ok(chroma(o) < chroma(LA.COLORS[k].base) * 0.75, o + ' far less saturated than ' + k));
  });
  assert.ok(C(LA.CLAM.line, LA.CLAM.base) >= 7, 'sea-ink outline on the shell'); assert.ok(C(LA.CLAM.line, LA.CLAM.inner) >= 7, 'outline on the pearly inside');
  // the reef is calmer than the clams: wall chroma well under the answer colours for any world colour
  for (const se of [0, 1, 2, 3]) for (const rock of ['#E84A4A', '#4CC26B', '#CDAE84']) assert.ok(chroma(LA._site({}, { rock }, se).T.frame) < minAnswer * 0.8, 'wall too loud for ' + rock);
  // night stays readable (never pitch black) and is darker than noon
  assert.ok(lum(LA._site({}, {}, 3).T.frame) > 0.12 && lum(LA._site({}, {}, 3).T.frame) < lum(LA._site({}, {}, 1).T.frame), 'night wall dim but readable');
});

test('caching is node-safe and clearCache works', () => {
  LA.clearCache();
  assert.strictEqual(LA._cacheSize(), 0);   // no canvas in node → nothing cached, everything painted directly
});

// ---------------------------------------------------------------- run
let fail = 0;
for (const t of tests) {
  try { t.fn(); console.log('ok   ' + t.name); } catch (e) { fail++; console.log('FAIL ' + t.name + '\n     ' + (e && e.message)); }
}
console.log(tests.length - fail + '/' + tests.length + ' passed');
if (fail) process.exit(1);
