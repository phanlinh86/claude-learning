#!/usr/bin/env node
// YG.GlobeArt — headless unit tests (character artist B, Yuki's Snow Globes). Run from the game folder: node tests/unit/globe_art.test.js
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
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'game', 'js', 'globe_art.js'), 'utf8');
  vm.runInContext(src, sandbox, { filename: 'globe_art.js' });
  return sandbox.YG.GlobeArt;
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
const THINGS = ['mitten', 'hat', 'sled', 'ball', 'boot', 'kite'];
const OLD_THINGS = ['butterfly', 'bird', 'umbrella', 'boat', 'fish', 'shell', 'starfish', 'bucket', 'balloon', 'flower', 'cup'];
const FACES = [
  ...THINGS.concat(OLD_THINGS).map(o => ({ kind: 'color', value: 'red', color: 'red', obj: o })),
  ...['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'bogus'].map(s => ({ kind: 'shape', value: s, shape: s, color: 'blue' })),
  ...Array.from({ length: 12 }, (_, i) => ({ kind: 'dots', value: i + 1, n: i + 1 })),
  { kind: 'number', value: 7, n: 7, text: '7' }, { kind: 'number', value: 12, n: 12, text: '12' },
  { kind: 'letter', value: 'A', text: 'A' }, { kind: 'letter', value: 'Đ', text: 'Đ' },
  { kind: 'text', value: '7 + 8', text: '7 + 8' }, { kind: 'text', value: '12 − 5', text: '12 − 5' },
  { kind: 'number', value: 7, n: 7, text: '7', parity: 'odd' }, { kind: 'dots', value: 4, n: 4, parity: 'even' },
  { kind: 'parity', value: 9 }, { kind: 'parity', value: 4, dots: true },
  { kind: 'number', value: 3, n: 3, text: '3', scale: 0.6 }, { kind: 'color', value: 'blue', color: 'blue', obj: 'sled', scale: 1.2 },
  { kind: 'animal', value: 'bear', sprite: 'animal_bear' }, { kind: 'animal', value: 'penguin', sprite: 'animal_penguin', scale: 0.6 },
  { kind: 'animal', value: 'whale', sprite: 'animal_whale', scale: 1, size: 'big' }, { kind: 'home', value: 'lake', sprite: 'home_lake', animal: 'fish' },
  { kind: 'food', value: 'bamboo', sprite: 'food_bamboo', animal: 'panda' }, { kind: 'food', value: 'honey' },
  { kind: 'home', value: 'nest', sprite: 'home_nest', animal: 'bird' }, { kind: 'home', value: 'hive' }
];
const OPENS = [0, 0.001, 0.05, 0.25, 0.3, 0.45, 0.5, 0.55, 0.75, 0.9, 1, 1.05, 1.12, 1.5, -0.2, NaN, undefined];
const sticker = f => f.kind === 'animal' || f.kind === 'food' || f.kind === 'home';

// ---------------------------------------------------------------- API surface
test('exports the DESIGN API (+ globe / flower / bud / clam / card / reef / shop / pod / stone aliases)', () => {
  ['drawGlobe', 'drawIceWall', 'drawCrystal', 'drawSnowflake', 'globeTop', 'drawLeaf', 'drawFlower', 'drawBud', 'drawClam', 'drawCard', 'drawReef', 'drawShop', 'drawJungleTree', 'drawFiddlehead', 'drawAnemone', 'drawLollipop', 'drawPearl', 'drawSweet', 'shelfY', 'branchY', 'drawPod', 'drawStone', 'drawPad', 'drawSprout', 'drawSparkle', 'railY', 'drawFace', 'drawTree', 'drawThing', 'drawButterfly', 'drawGarland', 'drawStar', 'drawFern', 'geometry', 'lidTop', 'flowerTop', 'vineY', 'clearCache'].forEach(k =>
    assert.strictEqual(typeof LA[k], 'function', k));
  [LA.drawStone, LA.drawPod, LA.drawClam, LA.drawCard, LA.drawFlower, LA.drawBud, LA.drawGlobe].forEach(f => assert.strictEqual(f, LA.drawLeaf));
  [LA.drawShop, LA.drawReef, LA.drawJungleTree, LA.drawIceWall].forEach(f => assert.strictEqual(f, LA.drawTree));
  [LA.drawSparkle, LA.drawSweet, LA.drawPearl, LA.drawSnowflake].forEach(f => assert.strictEqual(f, LA.drawButterfly));
  assert.strictEqual(LA.drawCrystal, LA.drawFiddlehead); assert.strictEqual(LA.globeTop, LA.lidTop);
  assert.strictEqual(LA.drawSprout, LA.drawFern); assert.strictEqual(LA.drawLollipop, LA.drawFiddlehead); assert.strictEqual(LA.drawAnemone, LA.drawFiddlehead);
  assert.strictEqual(LA.flowerTop, LA.lidTop); assert.strictEqual(LA.branchY, LA.vineY);
  assert.deepStrictEqual(Array.from(LA.MOODS), ['sunny', 'breezy', 'rain', 'rainbow']); assert.strictEqual(LA.SEASONS, LA.MOODS);
  assert.deepStrictEqual(Object.keys(LA.COLORS).sort(), COLS.slice().sort());
  COLS.forEach(k => ['base', 'dark', 'light', 'shade'].forEach(p => assert.match(LA.COLORS[k][p], /^#[0-9A-F]{6}$/, k + '.' + p)));
  assert.strictEqual(LA.COLORS.red.base, '#E84A4A'); assert.strictEqual(LA.COLORS.pink.dark, '#C9558A');
  assert.strictEqual(JSON.stringify(LA.THINGS), JSON.stringify(THINGS), 'DESIGN §5 colour things');
  // DESIGN §1 / §3 globe palette: frost, the pale-blue glass, the honey-wood base with its cream knitted band, ice, slate ink
  assert.strictEqual(LA.GLOBE.frost, '#EEF6FB'); assert.ok(Math.abs(LA.GLOBE.frostA - 0.92) < 1e-9);
  assert.strictEqual(LA.GLOBE.in0, '#F4FAFE'); assert.strictEqual(LA.GLOBE.in1, '#DCEBF5');
  assert.strictEqual(LA.BASE.wood, '#C9925E'); assert.strictEqual(LA.BASE.shade, '#A8744A'); assert.strictEqual(LA.BASE.light, '#E2B47E'); assert.strictEqual(LA.BASE.band, '#F4E9D6');
  assert.strictEqual(LA.ICE.ice, '#DCEEF6'); assert.strictEqual(LA.ICE.shade, '#B8D6E6'); assert.strictEqual(LA.ICE.light, '#F4FBFF'); assert.strictEqual(LA.ICE.line, '#A9C9DB');
  assert.strictEqual(LA.SNOW_C.under, '#CFE1EC');
  assert.strictEqual(LA.INKC, '#2E3A4A'); assert.strictEqual(LA.FOREST, '#2E3A4A'); assert.strictEqual(LA.NAVY, '#2E3A4A'); assert.strictEqual(LA.GLOBE.line, '#2E3A4A');
  [LA.CLAM, LA.CARD, LA.HULL, LA.STONE].forEach(o => assert.strictEqual(o, LA.FLOWER));
  assert.strictEqual(LA.FLOWER.base, LA.GLOBE.frost); assert.strictEqual(LA.PORT.fill, LA.GLOBE.in0);
  assert.strictEqual(LA.GEODE, LA.PORT); assert.strictEqual(LA.UNDER, LA.PORT); assert.strictEqual(LA.DISC, LA.PORT);
  assert.strictEqual(LA.AMBER, '#FFE08A'); assert.strictEqual(LA.GOLDGLOW, '#FFE08A');
  assert.strictEqual(LA.ICES.ice[0], '#DCEEF6'); assert.strictEqual(LA.BARKS, LA.ICES); assert.strictEqual(LA.LEDGE.snow, '#FFFFFF');
});

test('every face kind × every open value × options draws cleanly (NaN-free, balanced)', () => {
  for (const f of FACES) for (const o of OPENS) {
    let sprites = 0;
    run('stone ' + f.kind + ' ' + o, ctx => LA.drawStone(ctx, 120, 120, f, o, {
      light: 0.6, glow: 0.4, bloom: 1.1, squash: 0.18, droop: 0.5, season: 2, bounce: 8, wiggle: 0.1, night: 0.7, alpha: 0.8, t: 1.3, seed: 5,
      sprite: (name, x, y, size) => { sprites++; assert.ok(isFinite(x + y + size) && size > 0); assert.match(name, /^(animal|food|home)_/); }
    }));
    const shows = isFinite(o) && o > LA.FACE_OPEN;   // the face fades in inside the dome from FACE_OPEN
    if (sticker(f) && shows) assert.ok(sprites > 0, 'sprite callback for ' + f.kind + ' at ' + o);
    if (!sticker(f) || !shows) assert.strictEqual(sprites, 0, 'no face unless the disc shows it (' + f.kind + ' ' + o + ')');
  }
});

test('stone options: squash, bloom 0→1.2, seasons, Lolo leftovers ignored, bad values, tiny and huge sizes', () => {
  const f = { kind: 'color', value: 'red', color: 'red', obj: 'mitten' };
  [0, 0.18, 0.5, 1, 7, -1].forEach(sq => [0, 0.5, 1].forEach(o => run('squash ' + sq, ctx => LA.drawStone(ctx, 130, 130, f, o, { squash: sq }))));
  [0, 0.01, 0.15, 0.35, 0.55, 0.75, 1, 1.2, 3].forEach(b => [0, 1, 2, 3, 9].forEach(se => run('bloom ' + b, ctx => LA.drawStone(ctx, 130, 130, f, 1, { bloom: b, season: se, light: 1 }))));
  run('stone leaf opts', ctx => LA.drawLeaf(ctx, 140, 180, f, 0.5, { leaf: '#336699', leafDark: '#112233', vine: '#557733', flower: '#E3C6F0', stem: 40 }));
  [0, 0.3, 0.7, 1, 1.12].forEach(o => [0, 0.4, 1, 3, -1, NaN].forEach(d => run('droop ' + d, ctx => LA.drawLeaf(ctx, 130, 130, f, o, { droop: d }))));
  [0.02, 0.3, 0.8, 1, 1.1, 5, NaN].forEach(g => run('grow ' + g, ctx => LA.drawLeaf(ctx, 130, 130, f, 0, { grow: g, glow: 1 })));
  { const m = mockCtx(); LA.drawLeaf(m.ctx, 130, 130, f, 0, { grow: 0 }); assert.strictEqual(m.calls.length, 0, 'grow 0 → nothing yet'); }
  { const m = mockCtx(); LA.drawLeaf(m.ctx, 130, 130, f, 0, { grow: 0.5 }); assert.ok(m.calls.includes('scale'), 'grow scales about the bottom'); }
  run('stone no opt', ctx => LA.drawLeaf(ctx, 120, 120, f, 1));
  run('stone null face', ctx => LA.drawLeaf(ctx, 120, 120, null, 1, { bloom: 0.5 }));
  run('stone junk opt', ctx => LA.drawLeaf(ctx, 120, 120, f, 0.7, { stem: NaN, light: 'x', glow: Infinity, bloom: -1, night: NaN, bounce: NaN, wiggle: NaN, alpha: NaN, squash: NaN, season: NaN, t: NaN }));
  run('stone tiny', ctx => LA.drawLeaf(ctx, 2, 2, f, 1, { stem: 1, squash: 0.3 }));
  run('stone huge', ctx => LA.drawLeaf(ctx, 900, 900, f, 0.3, { stem: 200, light: 1, bloom: 1.2 }));
  run('stone NaN size', ctx => LA.drawLeaf(ctx, NaN, undefined, f, 1));
  run('fern direct', ctx => LA.drawFern(ctx, 0, 0, 80, 0.6, 1));
  run('fern colour', ctx => LA.drawFern(ctx, 0, 0, 80, 1.2, 0, '#6FAE5B'));
  const calls = o => { const m = mockCtx(); LA.drawStone(m.ctx, 120, 120, f, 1, o); return m.calls.length; };
  assert.ok(calls({ bloom: 1 }) > calls({ bloom: 1, noFern: true }), 'noFern skips the fern');
  assert.strictEqual(calls({ bloom: 1, noFern: true }), calls({}), 'noFern = no bloom');
});

test('sticker faces without a sprite name ask for food_ / animal_ / home_<value>', () => {
  const names = [];
  run('food', ctx => LA.drawLeaf(ctx, 140, 140, { kind: 'food', value: 'honey' }, 1, { sprite: n => names.push(n) }));
  run('animal', ctx => LA.drawLeaf(ctx, 140, 140, { kind: 'animal', value: 'bear' }, 1, { sprite: n => names.push(n) }));
  run('home', ctx => LA.drawLeaf(ctx, 140, 140, { kind: 'home', value: 'cave' }, 1, { sprite: n => names.push(n) }));
  assert.deepStrictEqual(names, ['food_honey', 'animal_bear', 'home_cave']);
});

test('every closed / clearing globe is identical (no memory cue) until the face shows, and no parity colour leaks', () => {
  const trace = (face, open, extra) => {
    const seen = new Set(), m = mockCtx();
    const ctx = new Proxy(m.ctx, { set(t, k, v) { if (k === 'strokeStyle' || k === 'fillStyle') seen.add(v); t[k] = v; return true; } });
    LA.drawLeaf(ctx, 120, 120, face, open, Object.assign({ squash: 0.1 }, extra || {}));
    return { calls: m.calls.join(','), seen };
  };
  for (const o of [0, 0.1, 0.2, 0.3, 0.4, LA.FACE_OPEN]) {
    const a = trace(FACES[0], o).calls;
    FACES.forEach(f => assert.strictEqual(trace(f, o).calls, a, 'top side differs at ' + o + ' for ' + JSON.stringify(f)));
    FACES.forEach(f => assert.strictEqual(trace(f, o, { glow: 1 }).calls, trace(FACES[0], o, { glow: 1 }).calls, 'hint differs'));
  }
  const odd = { kind: 'number', value: 7, n: 7, text: '7', parity: 'odd' };
  for (const o of [0, 0.3, LA.FACE_OPEN]) FACES.forEach(f => [{ light: 1 }, { droop: 1 }, { night: 0.6 }, { mood: 2 }, { mood: 3, t: 2.2, seed: 9 }].forEach(x => assert.strictEqual(trace(f, o, x).calls, trace(FACES[0], o, x).calls, 'lit / frosting / night / weather globe differs ' + JSON.stringify(x))));
  assert.ok(!trace(odd, 0).seen.has(LA.COLORS.blue.base) && !trace(odd, LA.FACE_OPEN).seen.has(LA.COLORS.blue.base), 'blue ring leaked on the closed globe');
  assert.ok(trace(odd, 1).seen.has(LA.COLORS.blue.base), 'odd → blue ring in the dome');
  assert.ok(trace({ kind: 'dots', value: 4, n: 4, parity: 'even' }, 1).seen.has(LA.COLORS.orange.base), 'even → orange ring');
});

test('open 0: two globes with different faces get the exact same canvas calls AND arguments (pixel-identical; DESIGN §1)', () => {
  const rec = (face, extra) => {
    const log = [];
    const m = mockCtx();
    const ctx = new Proxy(m.ctx, {
      get(t, k) { const v = t[k]; return typeof v === 'function' ? (...a) => { log.push(k + '(' + a.map(x => typeof x === 'number' ? x.toFixed(4) : typeof x === 'function' ? 'fn' : typeof x === 'object' ? 'obj' : String(x)).join(',') + ')'); return v(...a); } : v; },
      set(t, k, v) { log.push(k + '=' + v); t[k] = v; return true; }
    });
    LA.drawLeaf(ctx, 130, 130, face, 0, Object.assign({ t: 1.7, seed: 3, sprite: () => {} }, extra || {}));
    return log.join(';');
  };
  for (const extra of [{}, { mood: 2 }, { glow: 1 }, { t: 9.1, seed: 44, mood: 3 }]) {
    const a = rec(FACES[0], extra);
    FACES.forEach(f => assert.strictEqual(rec(f, extra), a, 'closed globe differs for ' + JSON.stringify(f)));
  }
  assert.ok(LA._flakes(130, 0, 1.7, 3).length <= LA.NFLAKES && LA.NFLAKES <= 26, 'the blizzard: ≤ 26 flakes');
});

test('geometry: a globe in w × h — bottom on +h/2, dome centre (0, −0.10·h) R 0.38·w, base = bottom 0.24·h × 0.74·w, picture box 0.50·w above the dome centre, drift = bottom 18 % of the dome, crystal at +0.42·w on the ledge', () => {
  const w = 130, h = 130, G = LA.geometry(w, h);
  assert.ok(Math.abs(G.body.w - w) < 1e-9 && Math.abs(G.body.h - h) < 1e-9, 'body size');
  assert.ok(Math.abs(G.body.cy + G.body.ry - h / 2) < 1e-9, 'bottom of the box on +h/2');
  assert.ok(Math.abs(G.C.y + 0.1 * h) < 1e-9 && G.C.x === 0 && Math.abs(G.R - 0.38 * w) < 1e-9, 'dome centre / radius');
  assert.ok(Math.abs(G.dome.top - (-0.1 * h - 0.38 * w)) < 1e-9 && G.dome.top >= -h / 2, 'dome inside the box');
  assert.ok(Math.abs(G.base.top - (h / 2 - 0.24 * h)) < 1e-9 && Math.abs(G.base.w - 0.74 * w) < 1e-9, 'base 0.24h × 0.74w');
  assert.ok(G.dome.bottom > G.base.collar.y, 'the dome sits down into the base collar');
  assert.ok(Math.abs(G.drift.top - (G.dome.bottom - 0.36 * G.R)) < 1e-9, 'drift = bottom 18 % of the dome height');
  assert.ok(Math.abs(G.face.w - 0.5 * w) < 1e-9 && G.face.cy < G.C.y && G.face.cy + G.face.h / 2 <= G.drift.top + 0.02 * h, 'picture box 0.50w, a little above the centre, clear of the drift');
  assert.ok(G.face.safe >= 0.2 * w && G.face.safe < G.R, 'safe content radius inside the dome');
  assert.deepStrictEqual(Array.from(G.bottom), [0, h / 2]); assert.strictEqual(G.pivot.y, h / 2); assert.strictEqual(G.stem, 0);
  assert.strictEqual(G.shelf.y, h / 2, 'stands on the ledge, no gap'); assert.strictEqual(G.branch.y, h / 2);
  assert.ok(G.top === -h / 2, 'top edge');
  assert.ok(Math.abs(G.fern.x - 0.42 * w) < 1e-9 && G.fern.y === h / 2 && G.lollipop === G.fern && G.anemone === G.fern && G.crystal === G.fern, 'crystal base by the globe, lower right');
  assert.ok(Math.abs(LA.lidTop(w, h, 0) - G.dome.top) < 1e-9 && LA.lidTop(w, h, 1) === LA.lidTop(w, h, 0) && isFinite(LA.lidTop(w, h, NaN)), 'lidTop = the dome top (constant)');
  ['notch', 'tip', 'orchid', 'panel', 'r', 'rim', 'hy', 'hinge', 'pearl', 'thick', 'shellW', 'cup', 'disc', 'closedTop', 'openTop'].forEach(k => assert.ok(k in G, 'old key ' + k));
});
test('the ice crystal grows beside the globe (≤ 0.22w past its edge) and out of the ledge top (bounding probe)', () => {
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
test('crystal: the centre gem is the pair colour, the arm tips its light tint; unknown colours fall back to a calm pink', () => {
  const seen = c => { const s = new Set(), m = mockCtx(); const ctx = new Proxy(m.ctx, { set(t, k, v) { if (k === 'strokeStyle' || k === 'fillStyle') s.add(v); t[k] = v; return true; } }); LA.drawLollipop(ctx, 80, c, 1, 0.5); return s; };
  COLS.forEach(k => { assert.ok(seen(k).has(LA.COLORS[k].base), k + ' gem'); assert.ok(seen(k).has(LA.COLORS[k].light), k + ' tips'); });
  assert.ok(seen('#336699').has('#336699'), 'hex swirl');
  assert.ok(seen('nope').has(LA.COLORS.pink.base), 'fallback pink');
  run('lollipop direct', ctx => LA.drawLollipop(ctx, 80, 'blue', 1.15, 2));
  run('lollipop junk', ctx => LA.drawLollipop(ctx, NaN, undefined, 1, NaN));
  { const m = mockCtx(); LA.drawLollipop(m.ctx, 80, 'red', NaN); assert.strictEqual(m.calls.length, 0, 'bloom NaN → nothing'); }
});

test('dot layouts: every count 1–12 fits the safe circle of the picture box, dots ≥ 0.045·w for counts ≤ 10 (0.50·w box, 7+ on the 0.62·w big box)', () => {
  const fbOf = n => n >= 7 ? LA.FACE_BIG : LA.geometry(100, 100).face.w / 100;
  for (let n = 1; n <= 12; n++) {
    const L = LA.DOT_LAYOUTS[n]; assert.strictEqual(L[2].length, n, 'count ' + n);
    const far = Math.max(...L[2].map(p => Math.hypot(p[0], p[1]) * L[1] + L[0]));
    assert.ok(far <= (n <= 2 ? 0.45 : 0.43), 'layout ' + n + ' reaches ' + far.toFixed(3) + ' of the box');
    if (n <= 10) assert.ok(L[0] * fbOf(n) >= 0.045, 'dot radius for ' + n + ' = ' + (L[0] * fbOf(n)).toFixed(3) + 'w');
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) assert.ok(Math.hypot(L[2][i][0] - L[2][j][0], L[2][i][1] - L[2][j][1]) * L[1] >= 2 * L[0], 'dots ' + n + ' overlap');
  }
});

// ---------------------------------------------------------------- settling (DESIGN §1, §1.1)
test('settle: the frost wipes away from the top (fully frosted at 0, clear at 1), the drift grows, the flakes fall toward it', () => {
  const w = 130, R = 0.38 * w;
  assert.ok(LA._frostEdge(w, 0) <= -R - 0.09 * R, 'open 0: frosted to the very top');
  assert.ok(LA._frostEdge(w, 1) >= R + 0.09 * R, 'open 1: clear');
  let prev = -Infinity;
  for (let o = 0; o <= 1.0001; o += 0.05) { const e = LA._frostEdge(w, o); assert.ok(e > prev, 'the edge moves down'); prev = e; }
  assert.ok(Math.abs(LA._frostEdge(w, 0.5)) < 0.01 * R, 'half way: the top half is clear');
  assert.ok(Math.abs(LA.FROST_SOFT - 0.2) < 1e-9, 'soft edge 0.2R');
  // the drift: lies in the bottom 18 % of the dome when clear, lower while the snow is still up, puffs a little at the overshoot
  const top = o => LA._driftTop(w, o);
  assert.ok(Math.abs(top(1) - (R - 0.36 * R)) < 1e-6, 'drift top at open 1');
  assert.ok(top(0) > top(0.5) && top(0.5) > top(1) && top(1.12) < top(1) && top(1) - top(1.12) <= 0.06 * 0.36 * R + 1e-6, 'drift grows; overshoot puff ≤ 6 %');
  // flakes: ≤ 26, all inside the glass, sinking toward the drift as open rises; a few (≤ 5) still drifting when clear
  const t = 2.3, seed = 7;
  const fl = o => LA._flakes(w, o, t, seed);
  assert.strictEqual(fl(0).length, LA.NFLAKES); assert.ok(LA.NFLAKES <= 26);
  for (const o of [0, 0.2, 0.5, 0.8, 1, 1.1]) fl(o).forEach(f => assert.ok(Math.hypot(f.x, f.y) + f.r <= R * 1.02 + 1e-9, 'flake inside the dome at ' + o));
  const avgUp = o => { const F = fl(o); return F.reduce((a, f) => a + (top(o) - f.y), 0) / Math.max(1, F.length); };
  assert.ok(avgUp(0) > avgUp(0.3) && avgUp(0.3) > avgUp(0.6), 'flake height ∝ 1 − open');
  assert.ok(fl(1).length > 0 && fl(1).length <= 5 && fl(0.6).length < fl(0).length, 'the last few flakes when clear');
  // the blizzard moves with t and seed only
  assert.notDeepStrictEqual(LA._flakes(w, 0, 1, 7), LA._flakes(w, 0, 1.5, 7), 'flakes swirl with t');
  assert.deepStrictEqual(LA._flakes(w, 0, 1, 7), LA._flakes(w, 0, 1, 7), 'deterministic');
});
test('droop: frost creeps back from the rim (≤ 0.35R) and the picture shrinks ≤ 6 %, still drawn', () => {
  assert.ok(Math.abs(LA.DROOP_MAX - 0.35) < 1e-12 && Math.abs(LA.DROOP_SHRINK - 0.06) < 1e-12);
  const f = { kind: 'animal', value: 'bear' }, calls = o => { const m = mockCtx(); let sp = 0; LA.drawLeaf(m.ctx, 120, 120, f, 1, Object.assign({ sprite: () => sp++ }, o)); return [m.calls.length, sp]; };
  const a = calls({}), b = calls({ droop: 1 });
  assert.ok(b[0] > a[0], 'the frost ring is drawn'); assert.strictEqual(b[1], 1, 'the picture stays visible');
});
test('globe: axis / fdir ignored; the face shows only from FACE_OPEN 0.45 (full by 0.80); shadow unless shadow:false; the hint peek thins the frost', () => {
  const count = (o, opt) => { const m = mockCtx(); LA.drawClam(m.ctx, 120, 120, FACES[0], o, opt); return m.calls.join(','); };
  for (const o of [0, 0.3, 0.6, 1]) assert.strictEqual(count(o, { axis: 'y', fdir: -1 }), count(o, { axis: 'x', fdir: 1 }), 'axis/fdir ignored at ' + o);
  let sprites = 0;
  LA.drawFlower(mockCtx().ctx, 120, 120, { kind: 'animal', value: 'seal' }, LA.FACE_OPEN, { sprite: () => sprites++ });
  assert.strictEqual(sprites, 0, 'no face at FACE_OPEN (alpha 0)');
  LA.drawFlower(mockCtx().ctx, 120, 120, { kind: 'animal', value: 'seal' }, 0.75, { sprite: () => sprites++ });
  assert.strictEqual(sprites, 1, 'face at 0.75');
  assert.ok(Math.abs(LA.FACE_OPEN - 0.45) < 1e-12 && Math.abs(LA.FACE_FULL - 0.8) < 1e-12, 'DESIGN §1: alpha (open − 0.45)/0.35');
  [0, 0.5, 1].forEach(l => run('lift ' + l, ctx => LA.drawClam(ctx, 120, 120, FACES[3], 0.3, { lift: l })));
  assert.ok(count(0, {}).length > count(0, { shadow: false }).length, 'contact shadow drawn unless shadow:false');
  assert.ok(count(0.2, { shadow: false }).includes('createLinearGradient'), 'the hint peek draws the thinning frost edge');
  [-0.05, 0.05].forEach(wg => run('shiver ' + wg, ctx => LA.drawClam(ctx, 120, 120, FACES[0], 1, { wiggle: wg, droop: 1 })));
});

test('small-print faces (equations, numbers ≥ 10, 7+ dots) get the big 0.62·w picture box, still inside the glass (visual QA P2-5)', () => {
  const big = f => LA.isBigFace(f);
  [{ kind: 'text', value: '14 + 6', text: '14 + 6' }, { kind: 'number', value: 12, n: 12, text: '12' }, { kind: 'dots', value: 7, n: 7 }, { kind: 'dots', value: 12, n: 12 },
    { kind: 'parity', value: 14 }, { kind: 'parity', value: 8, dots: true }].forEach(f => assert.ok(big(f), 'big ' + JSON.stringify(f)));
  [{ kind: 'number', value: 9, n: 9, text: '9' }, { kind: 'dots', value: 6, n: 6 }, { kind: 'letter', value: 'A', text: 'A' }, { kind: 'color', value: 'red', color: 'red', obj: 'hat' },
    { kind: 'animal', value: 'bear' }, { kind: 'shape', value: 'star', shape: 'star' }, null].forEach(f => assert.ok(!big(f), 'normal ' + JSON.stringify(f)));
  assert.ok(Math.abs(LA.FACE_BIG - 0.62) < 1e-9 && LA.FACE_BIG > LA.FACE_BOX && LA.FACE_BIG / 2 < 0.38, 'box 0.62w inside the dome (R 0.38w)');
  assert.ok(0.43 * LA.FACE_BIG <= 0.93 * 0.38, 'dot layouts fit inside the glass');
  const eq = { kind: 'text', value: '14 + 6', text: '14 + 6' };
  for (const o of [0, 0.3, LA.FACE_OPEN]) { const a = mockCtx(), b = mockCtx(); LA.drawFlower(a.ctx, 97, 97, eq, o); LA.drawFlower(b.ctx, 97, 97, FACES[0], o); assert.strictEqual(a.calls.join(), b.calls.join(), 'big-face bud identical at ' + o); }
  [0.5, 0.72, 0.75, 1, 1.1].forEach(o => run('big face ' + o, ctx => LA.drawFlower(ctx, 97, 97, eq, o, { light: 0.5, night: 0.6, droop: 0.4 })));
});

test('drawFace, drawThing (+ yellow things in ink), drawButterfly (snowflake), drawGarland (bunting), drawStar', () => {
  for (const o of THINGS) { const seen = new Set(), m = mockCtx(); const ctx = new Proxy(m.ctx, { set(t, k, v) { if (k === 'strokeStyle' || k === 'fillStyle') seen.add(v); t[k] = v; return true; } }); LA.drawThing(ctx, o, 'yellow', 80); assert.ok(seen.has(LA.INKC), o + ': yellow outlined in ink'); assert.ok(seen.has(LA.COLORS.yellow.base), o + ': drawn in the answer colour'); }
  for (const f of FACES) {
    run('face ' + f.kind, ctx => LA.drawFace(ctx, 140, 140, f, { sprite: () => {}, glow: 0.5, bounce: 4, wiggle: -0.1 }));
    run('face plain ' + f.kind, ctx => LA.drawFace(ctx, 100, 100, f, { plain: true }));
  }
  run('face null', ctx => LA.drawFace(ctx, 100, 100, null));
  for (const o of THINGS) for (const c of COLS.concat(['#336699', 'nope'])) for (const s of [20, 70, 240]) run('thing ' + o + c, ctx => LA.drawThing(ctx, o, c, s));
  run('thing unknown', ctx => LA.drawThing(ctx, 'teapot', 'red', 80));
  run('thing NaN', ctx => LA.drawThing(ctx, 'sled', 'red', NaN));
  for (const o of OLD_THINGS) run('old thing ' + o, ctx => LA.drawThing(ctx, o, 'blue', 70));
  for (const fl of [0, 0.7, 1.57, 3.14, 99, NaN]) for (const c of COLS.concat(['#5FC7C9', 'nope'])) run('butterfly', ctx => LA.drawButterfly(ctx, c, 50, fl));
  { const seen = new Set(), m = mockCtx(); const ctx = new Proxy(m.ctx, { set(t, k, v) { if (k === 'strokeStyle') seen.add(v); t[k] = v; return true; } }); LA.drawButterfly(ctx, 'blue', 60, 0); assert.ok(seen.has(LA.INKC), 'snowflake outlined in ink'); assert.ok(seen.has(LA._mix(LA.COLORS.blue.base, '#FFFFFF', 0.45)), 'arms tinted with the colour (light)'); }
  run('dragonfly tiny', ctx => LA.drawButterfly(ctx, 'blue', 0, 1)); run('dragonfly NaN', ctx => LA.drawButterfly(ctx, 'blue', NaN, NaN));
  for (const t of [0, 1.7, 99]) {
    run('garland', ctx => LA.drawGarland(ctx, 0, 0, 600, 20, t));
    run('garland short', ctx => LA.drawGarland(ctx, 0, 0, 30, 0, t));
  }
  run('garland degenerate', ctx => LA.drawGarland(ctx, 5, 5, 5, 5, NaN));
  run('star', ctx => LA.drawStar(ctx, 80, '3'));
  run('star plain', ctx => LA.drawStar(ctx, 40));
});

test('drawTree (ice wall): every kind × ice tint × weather × night × light, rows, bad input', () => {
  const rect = { x: 300, y: 120, w: 760, h: 520, roofH: 48, pad: 36, door: null,
    rows: [{ y: 330, x0: 336, x1: 1024 }, { y: 560, x0: 336, x1: 1024 }] };
  LA.KINDS.concat(['kapok', 'fig', 'palm', 'block', 'stack', 'spire', 'bogus', undefined]).forEach((kind, i) => Object.keys(LA.ICES).concat(['#8A6A4E', 'nope']).forEach((rock, j) => {
    [0, 1, 2, 3].forEach(season => [0, 0.5, 1].forEach(night => run('site ' + kind + rock + season + night, ctx => LA.drawTree(ctx, rect,
      rock[0] === '#' ? { bark: rock, barkDark: '#5E4532', moss: '#8DBA6A', flower: '#F7C9D6', kind, seed: i * 7 + j } : { bark: rock, kind, seed: i * 7 + j },
      { light: j / 3, t: 2.5, night, season, sway: 2 }))));
  }));
  run('site portrait', ctx => LA.drawTree(ctx, { x: 40, y: 260, w: 640, h: 1210, roofH: 45, pad: 41, cw: 150, rows: [{ y: 450, x0: 81, x1: 639 }] }, { kind: 'igloo' }, { season: 3 }));
  run('site no season', ctx => LA.drawTree(ctx, rect, { bark: '#7D7266' }));
  // the world's own w.building shape (mechanics: rock / ledge / flag / fern / kind quarry|mesa|cliff)
  ['quarry', 'mesa', 'cliff'].forEach((kind, i) => [0, 3].forEach(season => run('site world ' + kind, ctx => LA.drawTree(ctx, rect,
    { rock: '#CDAE84', rockDark: '#9E7F5A', sand: '#E6CFA3', ledge: '#A88B6A', ledgeDark: '#7A6248', flag: '#E8735F', fern: '#6FAE5B', kind, seed: i }, { season }))));
  assert.strictEqual(LA._site(rect, { kind: 'cliff' }).T.kind, 'igloo'); assert.strictEqual(LA._site(rect, { kind: 'fig' }).T.kind, 'glacier'); assert.strictEqual(LA._site(rect, { kind: 'glacier' }).T.kind, 'glacier');
  run('site season junk', ctx => LA.drawTree(ctx, rect, {}, { season: 'winter' }));
  [0, 1, 2, 3].forEach(mood => run('site mood ' + mood, ctx => LA.drawTree(ctx, rect, { seed: 4 }, { mood, t: 1.1 })));
  run('tree minimal', ctx => LA.drawTree(ctx, { x: 0, y: 0, w: 300, h: 300 }, null));
  run('tree null', ctx => LA.drawTree(ctx, null, null, null));
  run('tree junk', ctx => LA.drawTree(ctx, { x: NaN, y: 'a', w: -5, h: 0, rows: [null, { y: NaN }] }, { bark: 'zzz', seed: NaN }, { t: NaN, night: NaN, light: NaN }));
});

test('vineY: the globes\' bottom line is flat at row.y everywhere; railY = ledge top = row.y', () => {
  const row = { y: 100, x0: 0, x1: 600 };
  [0, 150, 300, 600, -50, 900].forEach(x => assert.strictEqual(LA.vineY(row, x, 3, 1, 2), 100));
  assert.strictEqual(LA.vineY({ y: 100, x0: 0, x1: 600, knots: [200] }, 100), 100);
  assert.strictEqual(LA.vineY(null, 5), 0); assert.ok(isFinite(LA.vineY({ y: NaN }, 50, NaN, NaN, NaN)));
  assert.strictEqual(LA.ledgeY, LA.vineY);
  assert.strictEqual(LA.railY({ y: 100 }, 150), 100); assert.strictEqual(LA.shelfY, LA.vineY); assert.strictEqual(LA.railY(null), 0);
});
test('wall geometry: ledges run 0.3·cw past x0 / x1, top at row.y, 0.15·cw thick, pads under the globes, bounds cover the cornice and the ledges', () => {
  const rect = { x: 100, y: 100, w: 700, h: 500, roofH: 45, pad: 33, cw: 150, rows: [{ y: 300, x0: 133, x1: 767 }] };
  const S = LA._site(rect, {}, 0), r = S.R.rows[0];
  assert.ok(Math.abs(r.e0 - (133 - 45)) < 1e-9 && Math.abs(r.e1 - (767 + 45)) < 1e-9, 'rail ends');
  assert.strictEqual(r.railY, 300, 'shelf top = row.y (cards stand on it)');
  assert.ok(Math.abs(S.R.th - 22.5) < 1e-9, 'ledge thickness 0.15·cw');
  assert.ok(S.R.drip <= 0.12 * 150 && S.R.front + S.R.th + S.R.drip <= Math.max(34, 0.3 * 150), 'ledge + icicles fit in the row gap (gapY = max(34, 0.30·cw))');
  assert.ok(S.bounds.y <= S.R.crestTop && S.R.aTop === 100 - 45 && S.R.crestTop < S.R.wallTop && S.R.wallTop < 100, 'cornice inside the bounds, above the wall top');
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
test('text ink ≥ 4.5:1 on the clear glass (plain and sunlit)', () => {
  for (const bg of [LA.GEODE.fill, LA.GEODE.fill2, LA.GEODE.lit, LA._mix(LA.GEODE.fill, LA.GEODE.lit, 0.55)]) {
    assert.ok(C(LA.INK.ink, bg) >= 4.5, 'ink on ' + bg + ' = ' + C(LA.INK.ink, bg).toFixed(2));
  }
});
test('answer colours stand out from the pale glass (dark outline ≥ 3:1; yellow ≥ 2.2, and yellow things use the ink line)', () => {
  for (const bg of [LA.GLOBE.in0, LA.GLOBE.in1]) COLS.forEach(k => { const line = k === 'yellow' ? LA.YELLOW_LINE : LA.COLORS[k].dark; assert.ok(C(line, bg) >= 3, k + ' ' + C(line, bg).toFixed(2)); assert.ok(C(LA.COLORS[k].dark, bg) >= (k === 'yellow' ? 2.0 : 3), k + ' dark ' + C(LA.COLORS[k].dark, bg).toFixed(2)); });
  assert.strictEqual(LA.YELLOW_LINE, LA.INKC);
});
test('yellow outline ≥ 3:1 on the plain and the sunlit glass (QA)', () => {
  for (const bg of [LA.UNDER.fill, LA.UNDER.fill2, LA._mix(LA.UNDER.fill, LA.UNDER.lit, 0.55)])
    assert.ok(C(LA.YELLOW_LINE, bg) >= 3, 'yellow line on ' + bg + ' = ' + C(LA.YELLOW_LINE, bg).toFixed(2));
});
test('the corner columns stay inside the pad on the inner side for every pad (QA: never under a globe)', () => {
  for (const pad of [26, 36, 48, 70]) {
    const rect = { x: 100, y: 100, w: 700, h: 500, roofH: 40, pad };
    const t = LA._pillarInner(rect);
    assert.ok(t.left <= rect.x + pad - 1, 'left pylon under a pod: ' + (t.left - rect.x).toFixed(1) + ' > pad ' + pad);
    assert.ok(t.right >= rect.x + rect.w - pad + 1, 'right pylon under a pod');
  }
});
test('answer green / blue are clearly different from the ice crystal, the pines and the ice (Δ ≥ 40 in RGB)', () => {
  const rgb = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
  const d = (a, b) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
  [LA.CRYSTAL.base, LA.CRYSTAL.light, LA.ICE.ice, LA.ICE.glacier].concat(LA.PINES).forEach(b => {
    assert.ok(d(b, LA.COLORS.green.base) >= 40, b + ' vs answer green ' + d(b, LA.COLORS.green.base).toFixed(1));
    assert.ok(d(b, LA.COLORS.blue.base) >= 40, b + ' vs answer blue ' + d(b, LA.COLORS.blue.base).toFixed(1));
  });
});
test('ice, snow, glass, pines and flags calmer than answer colours; flags paler than the answer purple / pink; rain darker but readable, rainbow fresh', () => {
  const minAnswer = Math.min(...COLS.map(k => chroma(LA.COLORS[k].base)));
  Object.values(LA.ICES).forEach(([b, d]) => { assert.ok(chroma(b) < minAnswer * 0.8, b + ' muted'); assert.ok(lum(d) < lum(b)); });
  [LA.GLOBE.frost, LA.GLOBE.in0, LA.GLOBE.in1, LA.GLOBE.rim, LA.BASE.band].forEach(c => assert.ok(chroma(c) < minAnswer * 0.8, c + ' globe pastels muted'));
  [LA.ICE.ice, LA.ICE.shade, LA.ICE.light, LA.ICE.line, LA.ICE.glacier, LA.LEDGE.under, LA.CRYSTAL.base].concat(LA.WALLS.flat(), LA.PINES).forEach(c => assert.ok(chroma(c) < minAnswer * 0.8, c + ' arctic colour muted'));
  const WORLD = [['#CDAE84', '#9E7F5A'], ['#C2A88C', '#907862'], ['#D4B690', '#A5865F'], ['#C7A27A', '#94744F']].map(([rock, rockDark]) => ({ rock, rockDark, ledge: '#A88B6A', ledgeDark: '#7A6248', flag: '#E8735F' }));
  for (let se = 0; se < 4; se++) for (const tr of ['#8A6A4E', '#7D7266', '#8E5E4A', '#B03030', '#E84A4A', '#4CC26B'].map(bark => ({ bark })).concat(WORLD)) {
    const T = LA._site({}, tr, se).T;
    if (T.flag) assert.ok(chroma(T.flag) < minAnswer, 'softened flag ' + T.flag);
    [T.ice, T.iceLight, T.iceShade, T.slab, T.snow, T.under, T.icicle, T.frame, T.rail, T.railTop, T.pylon, T.wall, T.ledge, T.moss, T.liana].concat(T.pine, T.flags).forEach(c => assert.ok(chroma(c) < minAnswer * 0.8, 'wall colour ' + c + ' weather ' + se + ' too loud'));
  }
  LA.FLAGS.concat(LA.BUNTING).forEach(o => ['purple', 'pink'].forEach(k => assert.ok(chroma(o) < chroma(LA.COLORS[k].base) * 0.75, o + ' far less saturated than ' + k)));
  assert.ok(C(LA.INKC, LA.GLOBE.frost) >= 7, 'ink outline on the frosted glass'); assert.ok(C(LA.INKC, LA.ICE.ice) >= 7, 'ink on the ice');
  assert.ok(C(LA.INKC, LA.BASE.wood) >= 3, 'outline on the wooden base');
  // weathers: rain a little darker (greyer) than sunny, never dark; rainbow fresh (not darker than breezy)
  const ice = se => LA._site({}, { seed: 1 }, se).T.ice;
  assert.ok(lum(ice(2)) < lum(ice(0)) && lum(ice(2)) > 0.45, 'rain greyer but light');
  assert.ok(lum(ice(3)) >= lum(ice(1)), 'rainbow fresh');
  assert.ok(C(LA.INKC, ice(2)) >= 3, 'rain ice keeps its outline');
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
