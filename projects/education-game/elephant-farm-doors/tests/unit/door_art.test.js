#!/usr/bin/env node
// FD.DoorArt — headless unit tests (character artist B, Toto's Barn Doors). Run from the game folder: node tests/unit/door_art.test.js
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
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'game', 'js', 'door_art.js'), 'utf8');
  vm.runInContext(src, sandbox, { filename: 'door_art.js' });
  return sandbox.FD.DoorArt;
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
const THINGS = ['tractor', 'bucket', 'boot', 'ball', 'kite', 'can'];
const OLD_THINGS = ['mitten', 'hat', 'sled', 'butterfly', 'bird', 'umbrella', 'boat', 'fish', 'shell', 'starfish', 'balloon', 'flower', 'cup'];
const FACES = [
  ...THINGS.concat(OLD_THINGS).map(o => ({ kind: 'color', value: 'red', color: 'red', obj: o })),
  ...['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'bogus'].map(s => ({ kind: 'shape', value: s, shape: s, color: 'blue' })),
  ...Array.from({ length: 12 }, (_, i) => ({ kind: 'dots', value: i + 1, n: i + 1 })),
  { kind: 'number', value: 7, n: 7, text: '7' }, { kind: 'number', value: 12, n: 12, text: '12' },
  { kind: 'letter', value: 'A', text: 'A' }, { kind: 'letter', value: 'Đ', text: 'Đ' },
  { kind: 'text', value: '7 + 8', text: '7 + 8' }, { kind: 'text', value: '12 − 5', text: '12 − 5' },
  { kind: 'number', value: 7, n: 7, text: '7', parity: 'odd' }, { kind: 'dots', value: 4, n: 4, parity: 'even' },
  { kind: 'parity', value: 9 }, { kind: 'parity', value: 4, dots: true },
  { kind: 'number', value: 3, n: 3, text: '3', scale: 0.6 }, { kind: 'color', value: 'blue', color: 'blue', obj: 'tractor', scale: 1.2 },
  { kind: 'animal', value: 'cow', sprite: 'animal_cow' }, { kind: 'animal', value: 'pig', sprite: 'animal_pig', scale: 0.6 },
  { kind: 'animal', value: 'cow', sprite: 'animal_cow', scale: 1, size: 'big' }, { kind: 'home', value: 'barn', sprite: 'home_barn', animal: 'cow' },
  { kind: 'food', value: 'bamboo', sprite: 'food_bamboo', animal: 'panda' }, { kind: 'food', value: 'honey' },
  { kind: 'home', value: 'coop', sprite: 'home_coop', animal: 'hen' }, { kind: 'home', value: 'mud' }
];
const OPENS = [0, 0.001, 0.05, 0.25, 0.3, 0.45, 0.5, 0.55, 0.75, 0.9, 1, 1.05, 1.12, 1.5, -0.2, NaN, undefined];
const sticker = f => f.kind === 'animal' || f.kind === 'food' || f.kind === 'home';

// ---------------------------------------------------------------- API surface
test('exports the DESIGN API (+ hatch / barn / sunflower aliases and the old globe / flower / bud / clam / card / reef names)', () => {
  ['drawHatch', 'drawDoor', 'drawBarn', 'drawBarnWall', 'drawSunflower', 'drawFlutter', 'hatchTop', 'sillY', 'drawGlobe', 'drawIceWall', 'drawCrystal', 'drawSnowflake', 'globeTop', 'drawLeaf', 'drawFlower', 'drawBud', 'drawClam', 'drawCard', 'drawReef', 'drawShop', 'drawJungleTree', 'drawFiddlehead', 'drawAnemone', 'drawLollipop', 'drawPearl', 'drawSweet', 'shelfY', 'branchY', 'drawPod', 'drawStone', 'drawPad', 'drawSprout', 'drawSparkle', 'railY', 'drawFace', 'drawTree', 'drawThing', 'drawButterfly', 'drawGarland', 'drawStar', 'drawFern', 'geometry', 'lidTop', 'flowerTop', 'vineY', 'clearCache'].forEach(k =>
    assert.strictEqual(typeof LA[k], 'function', k));
  [LA.drawHatch, LA.drawDoor, LA.drawStone, LA.drawPod, LA.drawClam, LA.drawCard, LA.drawFlower, LA.drawBud, LA.drawGlobe].forEach(f => assert.strictEqual(f, LA.drawLeaf));
  [LA.drawBarn, LA.drawBarnWall, LA.drawShop, LA.drawReef, LA.drawJungleTree, LA.drawIceWall].forEach(f => assert.strictEqual(f, LA.drawTree));
  [LA.drawFlutter, LA.drawSparkle, LA.drawSweet, LA.drawPearl, LA.drawSnowflake].forEach(f => assert.strictEqual(f, LA.drawButterfly));
  assert.strictEqual(LA.drawSunflower, LA.drawFiddlehead); assert.strictEqual(LA.drawCrystal, LA.drawFiddlehead); assert.strictEqual(LA.globeTop, LA.lidTop); assert.strictEqual(LA.hatchTop, LA.lidTop);
  assert.strictEqual(LA.drawSprout, LA.drawFern); assert.strictEqual(LA.drawLollipop, LA.drawFiddlehead); assert.strictEqual(LA.drawAnemone, LA.drawFiddlehead);
  assert.strictEqual(LA.flowerTop, LA.lidTop); assert.strictEqual(LA.branchY, LA.vineY); assert.strictEqual(LA.sillY, LA.vineY);
  assert.deepStrictEqual(Array.from(LA.MOODS), ['sunny', 'breezy', 'rain', 'rainbow']); assert.strictEqual(LA.SEASONS, LA.MOODS);
  assert.deepStrictEqual(Object.keys(LA.COLORS).sort(), COLS.slice().sort());
  COLS.forEach(k => ['base', 'dark', 'light', 'shade'].forEach(p => assert.match(LA.COLORS[k][p], /^#[0-9A-F]{6}$/, k + '.' + p)));
  assert.strictEqual(LA.COLORS.red.base, '#E84A4A'); assert.strictEqual(LA.COLORS.pink.dark, '#C9558A');
  assert.strictEqual(JSON.stringify(LA.THINGS), JSON.stringify(THINGS), 'DESIGN §5 colour things');
  // DESIGN §1 / §3 hatch palette: cream frame, soft barn-red doors, pale plank back, brass, the hay nook, warm ink
  assert.strictEqual(LA.HATCH.frame, '#F6EEDC'); assert.strictEqual(LA.HATCH.frameShade, '#DCCFB4');
  assert.strictEqual(LA.HATCH.door, '#C8574A'); assert.strictEqual(LA.HATCH.doorShade, '#A9463C'); assert.strictEqual(LA.HATCH.doorLight, '#DC7466');
  assert.strictEqual(LA.HATCH.back, '#E8B8A8'); assert.strictEqual(LA.HATCH.brass, '#E2B45A');
  assert.strictEqual(LA.NOOK.in0, '#FFF6DE'); assert.strictEqual(LA.NOOK.in1, '#F3DFAE');
  assert.strictEqual(LA.BARN.red, '#C25A4C'); assert.strictEqual(LA.BARN.plank, '#A34A3F'); assert.strictEqual(LA.BARN.light, '#D4715F');
  assert.strictEqual(LA.BARN.sill, '#F3EAD6'); assert.strictEqual(LA.BARN.under, '#8C5A44'); assert.strictEqual(LA.BARN.roof, '#6E5A52');
  assert.strictEqual(LA.SUN.petal, '#F6C445'); assert.strictEqual(LA.SUN.centre, '#8A5A3A');
  assert.strictEqual(LA.INKC, '#3A3340'); assert.strictEqual(LA.FOREST, '#3A3340'); assert.strictEqual(LA.NAVY, '#3A3340'); assert.strictEqual(LA.HATCH.line, '#3A3340');
  [LA.CLAM, LA.CARD, LA.HULL, LA.STONE].forEach(o => assert.strictEqual(o, LA.FLOWER));
  assert.strictEqual(LA.FLOWER.base, LA.HATCH.door); assert.strictEqual(LA.PORT.fill, LA.NOOK.in0);
  assert.strictEqual(LA.GEODE, LA.PORT); assert.strictEqual(LA.UNDER, LA.PORT); assert.strictEqual(LA.DISC, LA.PORT);
  assert.strictEqual(LA.AMBER, '#FFE08A'); assert.strictEqual(LA.GOLDGLOW, '#FFE08A');
  assert.strictEqual(LA.BARNS.planks[0], '#C25A4C'); assert.strictEqual(LA.BARKS, LA.BARNS); assert.strictEqual(LA.ICES, LA.BARNS); assert.strictEqual(LA.LEDGE.top, LA.BARN.sill);
});

test('every face kind × every open value × options draws cleanly (NaN-free, balanced)', () => {
  for (const f of FACES) for (const o of OPENS) {
    let sprites = 0;
    run('stone ' + f.kind + ' ' + o, ctx => LA.drawStone(ctx, 120, 120, f, o, {
      light: 0.6, glow: 0.4, bloom: 1.1, squash: 0.18, droop: 0.5, season: 2, bounce: 8, wiggle: 0.1, night: 0.7, alpha: 0.8, t: 1.3, seed: 5,
      sprite: (name, x, y, size) => { sprites++; assert.ok(isFinite(x + y + size) && size > 0); assert.match(name, /^(animal|food|home)_/); }
    }));
    const shows = isFinite(o) && o > LA.FACE_OPEN;   // the face fades in inside the nook from FACE_OPEN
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

test('every shut / opening hatch is identical (no memory cue) until the face shows, and no parity colour leaks', () => {
  const trace = (face, open, extra) => {
    const seen = new Set(), m = mockCtx();
    const ctx = new Proxy(m.ctx, { set(t, k, v) { if (k === 'strokeStyle' || k === 'fillStyle') seen.add(v); t[k] = v; return true; } });
    LA.drawLeaf(ctx, 120, 120, face, open, Object.assign({ squash: 0.1 }, extra || {}));
    return { calls: m.calls.join(','), seen };
  };
  for (const o of [0, 0.1, 0.2, 0.3, 0.34, LA.FACE_OPEN]) {
    const a = trace(FACES[0], o).calls;
    FACES.forEach(f => assert.strictEqual(trace(f, o).calls, a, 'top side differs at ' + o + ' for ' + JSON.stringify(f)));
    FACES.forEach(f => assert.strictEqual(trace(f, o, { glow: 1 }).calls, trace(FACES[0], o, { glow: 1 }).calls, 'hint differs'));
  }
  const odd = { kind: 'number', value: 7, n: 7, text: '7', parity: 'odd' };
  for (const o of [0, 0.3, LA.FACE_OPEN]) FACES.forEach(f => [{ light: 1 }, { droop: 1 }, { night: 0.6 }, { mood: 2 }, { mood: 3, t: 2.2, seed: 9 }].forEach(x => assert.strictEqual(trace(f, o, x).calls, trace(FACES[0], o, x).calls, 'lit / drooping / night / weather hatch differs ' + JSON.stringify(x))));
  assert.ok(!trace(odd, 0).seen.has(LA.COLORS.blue.base) && !trace(odd, LA.FACE_OPEN).seen.has(LA.COLORS.blue.base), 'blue ring leaked on the shut hatch');
  assert.ok(trace(odd, 1).seen.has(LA.COLORS.blue.base), 'odd → blue ring in the nook');
  assert.ok(trace({ kind: 'dots', value: 4, n: 4, parity: 'even' }, 1).seen.has(LA.COLORS.orange.base), 'even → orange ring');
});

test('open 0: two hatches with different faces get the exact same canvas calls AND arguments (pixel-identical; DESIGN §1)', () => {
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
    FACES.forEach(f => assert.strictEqual(rec(f, extra), a, 'shut hatch differs for ' + JSON.stringify(f)));
  }
  for (const extra of [{ light: 1 }, { droop: 1 }, { night: 0.5 }]) FACES.forEach(f => assert.strictEqual(rec(f, extra), rec(FACES[0], extra), 'shut hatch differs ' + JSON.stringify(extra)));
});

test('geometry: a hatch in w × h — bottom on +h/2, frame 0.86·w × 0.84·h (r 0.08·w) with a drip cap inside the box, doors hinged at ±0.38·w, picture box 0.50·w inside the nook clear of the straw, sunflower at +0.42·w on the sill', () => {
  const w = 130, h = 130, G = LA.geometry(w, h);
  assert.ok(Math.abs(G.body.w - w) < 1e-9 && Math.abs(G.body.h - h) < 1e-9, 'body size');
  assert.ok(Math.abs(G.body.cy + G.body.ry - h / 2) < 1e-9, 'bottom of the box on +h/2');
  assert.ok(Math.abs(G.frame.w - 0.86 * w) < 1e-9 && Math.abs(G.frame.h - 0.84 * h) < 1e-9 && Math.abs(G.frame.r - 0.08 * w) < 1e-9 && G.frame.bottom === h / 2, 'frame');
  assert.ok(G.cap.y < G.frame.top && G.cap.y >= -h / 2, 'drip cap peak above the frame, inside the box');
  assert.ok(G.opening.w > 0.66 * w && G.opening.h > 0.62 * h && G.opening.x > G.frame.x && G.opening.bottom < G.frame.bottom, 'the opening inside the frame');
  assert.ok(Math.abs(G.doors.hingeL + 0.38 * w) < 1e-9 && Math.abs(G.doors.hingeR - 0.38 * w) < 1e-9 && G.doors.hw >= G.opening.w / 2, 'doors cover the opening, half each');
  assert.ok(G.doors.reach <= 0.5 * w + 0.125 * w, 'an overshooting door reaches ≤ 0.125·w past the box: ' + (G.doors.reach / w).toFixed(3));
  assert.ok(Math.abs(G.face.w - 0.5 * w) < 1e-9, 'picture box 0.50w');
  assert.ok(G.face.cy - G.face.h / 2 >= G.opening.top && G.face.cy + G.face.h / 2 <= G.straw.top + 0.01 * h, 'picture inside the nook, above the straw');
  assert.ok(Math.abs(G.face.cy - (G.opening.top + G.opening.bottom) / 2) < 0.03 * h, 'picture ≈ centred in the nook');
  assert.ok(G.face.safe >= 0.2 * w && G.face.safe < G.opening.w / 2, 'safe content radius inside the nook');
  assert.deepStrictEqual(Array.from(G.bottom), [0, h / 2]); assert.strictEqual(G.pivot.y, h / 2); assert.strictEqual(G.stem, 0);
  assert.strictEqual(G.shelf.y, h / 2, 'stands on the sill, no gap'); assert.strictEqual(G.sill.y, h / 2); assert.strictEqual(G.branch.y, h / 2);
  assert.ok(G.top === -h / 2, 'top edge');
  assert.ok(Math.abs(G.fern.x - 0.42 * w) < 1e-9 && G.fern.y === h / 2 && G.sunflower === G.fern && G.lollipop === G.fern && G.crystal === G.fern, 'sunflower base by the hatch, lower right');
  assert.ok(Math.abs(LA.lidTop(w, h, 0) - G.cap.y) < 1e-9 && LA.lidTop(w, h, 1) === LA.lidTop(w, h, 0) && isFinite(LA.lidTop(w, h, NaN)), 'lidTop = the cap peak (constant)');
  ['notch', 'tip', 'orchid', 'panel', 'r', 'rim', 'hy', 'hinge', 'pearl', 'thick', 'shellW', 'cup', 'disc', 'closedTop', 'openTop', 'dome', 'drift', 'C', 'R'].forEach(k => assert.ok(k in G, 'old key ' + k));
});
test('the sunflower grows beside the hatch (≤ 0.22w past its edge) and out of the sill top (bounding probe)', () => {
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
test('sunflower: the ring in its brown centre is the pair colour (light + a thin base line), petals sunflower gold; unknown colours fall back to a calm pink', () => {
  const seen = c => { const s = new Set(), m = mockCtx(); const ctx = new Proxy(m.ctx, { set(t, k, v) { if (k === 'strokeStyle' || k === 'fillStyle') s.add(v); t[k] = v; return true; } }); LA.drawLollipop(ctx, 80, c, 1, 0.5); return s; };
  COLS.forEach(k => { assert.ok(seen(k).has(LA.COLORS[k].base), k + ' ring line'); assert.ok(seen(k).has(LA.COLORS[k].light), k + ' ring'); });
  assert.ok(seen('red').has(LA.SUN.petal) && seen('red').has(LA.SUN.centreDark), 'gold petals, brown seeds');
  assert.ok(seen('#336699').has('#336699'), 'hex ring');
  assert.ok(seen('nope').has(LA.COLORS.pink.base), 'fallback pink');
  { const m = mockCtx(); const s = new Set(); const ctx = new Proxy(m.ctx, { set(t, k, v) { if (k === 'fillStyle') s.add(v); t[k] = v; return true; } }); LA.drawLollipop(ctx, 80, 'red', 0.3, 0.5); assert.ok(!s.has(LA.SUN.petal), 'no petals yet at b 0.3 (stalk + leaves first)'); }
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

// ---------------------------------------------------------------- the doors (DESIGN §1, §1.1)
test('doors: shut at 0, swing outward with open (visible width = half·|cos θ|), the pale back past 90°, the latch lifts over 0 → 0.15, overshoot ≤ 0.125·w past the box', () => {
  const w = 130, h = 130, d = o => LA._doors(w, h, o);
  const s0 = d(0);
  assert.strictEqual(s0.theta, 0); assert.strictEqual(s0.latch, 0);
  assert.ok(Math.abs(s0.left[0] + 0.38 * w) < 1e-6 && Math.abs(s0.left[1]) < 1e-6 && Math.abs(s0.right[0]) < 1e-6 && Math.abs(s0.right[1] - 0.38 * w) < 1e-6, 'shut: the doors meet in the middle');
  let prev = -1;
  for (let o = 0; o <= 1.1201; o += 0.04) { const q = d(o); assert.ok(q.theta > prev, 'the angle grows with open'); prev = q.theta; assert.ok(Math.abs(q.left[0] + q.right[1]) < 1e-6, 'symmetric at ' + o); }
  // the gap between the free edges grows (the nook shows) and the doors swing out beyond the frame past 90°
  assert.ok(d(0.2).left[1] < d(0).left[1] && d(0.5).left[1] < d(0.2).left[1], 'the gap opens');
  assert.ok(d(0.35).left[1] < -0.12 * w, 'a clear gap (≥ 0.24·w) by the time the picture starts to show');
  assert.ok(!d(0.6).back && d(1).back && d(1.12).back, 'the pale back shows once the doors pass 90°');
  assert.ok(d(1).left[0] < -0.38 * w - 0.05 * w, 'fully open: the doors stand out beside the frame');
  assert.ok(d(1.12).left[0] < d(1).left[0], 'overshoot: a little further');
  for (const o of [1, 1.12, 1.5]) assert.ok(d(o).left[0] >= -0.5 * w - 0.125 * w && d(o).right[1] <= 0.5 * w + 0.125 * w, 'never more than 0.125·w past the box at ' + o);
  assert.ok(d(0.15).latch > 1.2 && d(0.05).latch > 0 && d(0.05).latch < d(0.15).latch && d(0.6).latch === d(0.15).latch, 'latch lifts over open 0 → 0.15');
  assert.ok(Math.abs(LA.THETA_MAX - 115 * Math.PI / 180) < 1e-9 && LA.OPEN_MAX === 1.12 && LA.LATCH_OPEN === 0.15);
  // droop: the doors sag back ≤ 0.25 of open, the picture still shows
  const dr = LA._doors(w, h, 1, 1);
  assert.ok(Math.abs(dr.open - 0.75) < 1e-9 && dr.faceAlpha === 1, 'droop 1 at open 1 → open 0.75, picture fully shown');
  assert.ok(dr.theta <= LA.DROOP_ANGLE + 1e-9 && !dr.back && dr.left[1] < -0.18 * w, 'droop: the doors sag back to ≤ 65° (half-shut) but leave a ≥ 0.36·w window on the picture');
  assert.ok(LA._doors(w, h, 1, 0.5).theta > dr.theta && LA._doors(w, h, 1, 0.5).theta < d(1).theta, 'droop 0.5 in between');
  assert.ok(LA._doors(w, h, 0, 1).open === 0 && LA._doors(w, h, 0.5, 0.5).open > 0.4, 'droop never closes a shut / half-open hatch further than ¼');
  [NaN, undefined, -3, 9].forEach(o => { const q = d(o); assert.ok(isFinite(q.theta) && isFinite(q.left[0]) && isFinite(q.latch), 'junk open ' + o); });
});
test('droop: the doors sag half-shut, a cool tint ≤ 0.15 over the nook and the picture shrinks ≤ 6 %, still drawn', () => {
  assert.ok(Math.abs(LA.DROOP_MAX - 0.25) < 1e-12 && Math.abs(LA.DROOP_SHRINK - 0.06) < 1e-12 && Math.abs(LA.DROOP_TINT - 0.15) < 1e-12);
  const f = { kind: 'animal', value: 'cow' }, calls = o => { const m = mockCtx(); let sp = 0; LA.drawLeaf(m.ctx, 120, 120, f, 1, Object.assign({ sprite: () => sp++ }, o)); return [m.calls.length, sp]; };
  const a = calls({}), b = calls({ droop: 1 });
  assert.ok(b[0] > a[0], 'the cool tint is drawn'); assert.strictEqual(b[1], 1, 'the picture stays visible');
});
test('hatch: axis / fdir ignored; the face shows only from FACE_OPEN 0.35 (full by 0.70); shadow unless shadow:false; the hint peek cracks the doors open', () => {
  const count = (o, opt) => { const m = mockCtx(); LA.drawClam(m.ctx, 120, 120, FACES[0], o, opt); return m.calls.join(','); };
  for (const o of [0, 0.3, 0.6, 1]) assert.strictEqual(count(o, { axis: 'y', fdir: -1 }), count(o, { axis: 'x', fdir: 1 }), 'axis/fdir ignored at ' + o);
  let sprites = 0;
  LA.drawFlower(mockCtx().ctx, 120, 120, { kind: 'animal', value: 'pig' }, LA.FACE_OPEN, { sprite: () => sprites++ });
  assert.strictEqual(sprites, 0, 'no face at FACE_OPEN (alpha 0)');
  LA.drawFlower(mockCtx().ctx, 120, 120, { kind: 'animal', value: 'pig' }, 0.75, { sprite: () => sprites++ });
  assert.strictEqual(sprites, 1, 'face at 0.75');
  assert.ok(Math.abs(LA.FACE_OPEN - 0.35) < 1e-12 && Math.abs(LA.FACE_FULL - 0.7) < 1e-12, 'DESIGN §1: alpha (open − 0.35)/0.35');
  [0, 0.5, 1].forEach(l => run('lift ' + l, ctx => LA.drawClam(ctx, 120, 120, FACES[3], 0.3, { lift: l })));
  assert.ok(count(0, {}).length > count(0, { shadow: false }).length, 'contact shadow drawn unless shadow:false');
  assert.ok(count(0.2, { shadow: false }).length > count(0, { shadow: false }).length, 'the hint peek draws the nook and the swinging doors');
  [-0.05, 0.05].forEach(wg => run('shiver ' + wg, ctx => LA.drawClam(ctx, 120, 120, FACES[0], 1, { wiggle: wg, droop: 1 })));
});

test('small-print faces (equations, numbers ≥ 10, 7+ dots) get the big 0.62·w picture box, still inside the nook (visual QA P2-5)', () => {
  const big = f => LA.isBigFace(f);
  [{ kind: 'text', value: '14 + 6', text: '14 + 6' }, { kind: 'number', value: 12, n: 12, text: '12' }, { kind: 'dots', value: 7, n: 7 }, { kind: 'dots', value: 12, n: 12 },
    { kind: 'parity', value: 14 }, { kind: 'parity', value: 8, dots: true }].forEach(f => assert.ok(big(f), 'big ' + JSON.stringify(f)));
  [{ kind: 'number', value: 9, n: 9, text: '9' }, { kind: 'dots', value: 6, n: 6 }, { kind: 'letter', value: 'A', text: 'A' }, { kind: 'color', value: 'red', color: 'red', obj: 'hat' },
    { kind: 'animal', value: 'cow' }, { kind: 'shape', value: 'star', shape: 'star' }, null].forEach(f => assert.ok(!big(f), 'normal ' + JSON.stringify(f)));
  const G = LA.geometry(100, 100);
  assert.ok(Math.abs(LA.FACE_BIG - 0.62) < 1e-9 && LA.FACE_BIG > LA.FACE_BOX && LA.FACE_BIG * 100 < G.opening.w && LA.FACE_BIG * 100 < G.opening.h, 'box 0.62w inside the nook');
  const eq = { kind: 'text', value: '14 + 6', text: '14 + 6' };
  for (const o of [0, 0.3, LA.FACE_OPEN]) { const a = mockCtx(), b = mockCtx(); LA.drawFlower(a.ctx, 97, 97, eq, o); LA.drawFlower(b.ctx, 97, 97, FACES[0], o); assert.strictEqual(a.calls.join(), b.calls.join(), 'big-face bud identical at ' + o); }
  [0.5, 0.72, 0.75, 1, 1.1].forEach(o => run('big face ' + o, ctx => LA.drawFlower(ctx, 97, 97, eq, o, { light: 0.5, night: 0.6, droop: 0.4 })));
});

test('drawFace, drawThing (ink outline, yellow too), drawButterfly (pair-colour wings), drawGarland (gingham bunting), drawStar', () => {
  for (const o of THINGS) for (const k of COLS) { const seen = new Set(), m = mockCtx(); const ctx = new Proxy(m.ctx, { set(t, k2, v) { if (k2 === 'strokeStyle' || k2 === 'fillStyle') seen.add(v); t[k2] = v; return true; } }); LA.drawThing(ctx, o, k, 80); assert.ok(seen.has(LA.INKC), o + ' ' + k + ': ink outline'); assert.ok(seen.has(LA.COLORS[k].base), o + ': drawn in the answer colour ' + k); }
  { const a = mockCtx(), b = mockCtx(); LA.drawThing(a.ctx, 'teapot', 'red', 80); LA.drawThing(b.ctx, 'tractor', 'red', 80); assert.strictEqual(a.calls.join(), b.calls.join(), 'unknown thing → tractor'); }
  { const a = mockCtx(), b = mockCtx(); LA.drawThing(a.ctx, 'watering can', 'red', 80); LA.drawThing(b.ctx, 'can', 'red', 80); assert.strictEqual(a.calls.join(), b.calls.join(), 'watering can alias'); }
  for (const f of FACES) {
    run('face ' + f.kind, ctx => LA.drawFace(ctx, 140, 140, f, { sprite: () => {}, glow: 0.5, bounce: 4, wiggle: -0.1 }));
    run('face plain ' + f.kind, ctx => LA.drawFace(ctx, 100, 100, f, { plain: true }));
  }
  run('face null', ctx => LA.drawFace(ctx, 100, 100, null));
  for (const o of THINGS) for (const c of COLS.concat(['#336699', 'nope'])) for (const s of [20, 70, 240]) run('thing ' + o + c, ctx => LA.drawThing(ctx, o, c, s));
  run('thing unknown', ctx => LA.drawThing(ctx, 'teapot', 'red', 80));
  run('thing NaN', ctx => LA.drawThing(ctx, 'tractor', 'red', NaN));
  for (const o of OLD_THINGS) run('old thing ' + o, ctx => LA.drawThing(ctx, o, 'blue', 70));
  for (const fl of [0, 0.7, 1.57, 3.14, 99, NaN]) for (const c of COLS.concat(['#5FC7C9', 'nope'])) run('butterfly', ctx => LA.drawButterfly(ctx, c, 50, fl));
  for (const k of COLS) { const st = new Set(), fi = new Set(), m = mockCtx(); const ctx = new Proxy(m.ctx, { set(t, k2, v) { if (k2 === 'strokeStyle') st.add(v); if (k2 === 'fillStyle') fi.add(v); t[k2] = v; return true; } }); LA.drawButterfly(ctx, k, 60, 0); assert.ok(st.has(LA.INKC), 'butterfly outlined in ink'); assert.ok(fi.has(LA.COLORS[k].base) && fi.has(LA.COLORS[k].light), k + ' wings in the pair colour + its light tint'); }
  { const a = mockCtx(), b = mockCtx(); LA.drawButterfly(a.ctx, 'red', 60, 0); LA.drawButterfly(b.ctx, 'red', 60, 3.14); assert.ok(a.calls.length === b.calls.length, 'flap keeps the same drawing'); }
  run('dragonfly tiny', ctx => LA.drawButterfly(ctx, 'blue', 0, 1)); run('dragonfly NaN', ctx => LA.drawButterfly(ctx, 'blue', NaN, NaN));
  for (const t of [0, 1.7, 99]) {
    run('garland', ctx => LA.drawGarland(ctx, 0, 0, 600, 20, t));
    run('garland short', ctx => LA.drawGarland(ctx, 0, 0, 30, 0, t));
  }
  run('garland degenerate', ctx => LA.drawGarland(ctx, 5, 5, 5, 5, NaN));
  run('star', ctx => LA.drawStar(ctx, 80, '3'));
  run('star plain', ctx => LA.drawStar(ctx, 40));
});

test('drawTree (barn wall): every kind × tint × weather × night × light, rows, bad input', () => {
  const rect = { x: 300, y: 120, w: 760, h: 520, roofH: 48, pad: 36, door: null,
    rows: [{ y: 330, x0: 336, x1: 1024 }, { y: 560, x0: 336, x1: 1024 }] };
  LA.KINDS.concat(['blocks', 'glacier', 'igloo', 'kapok', 'fig', 'palm', 'bogus', undefined]).forEach((kind, i) => Object.keys(LA.BARNS).concat(['#8A6A4E', 'nope']).forEach((rock, j) => {
    [0, 1, 2, 3].forEach(season => [0, 0.5, 1].forEach(night => run('site ' + kind + rock + season + night, ctx => LA.drawTree(ctx, rect,
      rock[0] === '#' ? { bark: rock, barkDark: '#5E4532', moss: '#8DBA6A', flower: '#F7C9D6', kind, seed: i * 7 + j } : { bark: rock, kind, seed: i * 7 + j },
      { light: j / 3, t: 2.5, night, season, sway: 2 }))));
  }));
  run('site portrait', ctx => LA.drawTree(ctx, { x: 40, y: 260, w: 640, h: 1210, roofH: 45, pad: 41, cw: 150, rows: [{ y: 450, x0: 81, x1: 639 }] }, { kind: 'wide' }, { season: 3 }));
  run('site portrait tall (hay bales)', ctx => LA.drawTree(ctx, { x: 40, y: 260, w: 640, h: 1210, roofH: 45, pad: 41, cw: 150, rows: [{ y: 450, x0: 81, x1: 639 }, { y: 640, x0: 81, x1: 639 }] }, { kind: 'boards' }, { season: 2 }));
  run('site no season', ctx => LA.drawTree(ctx, rect, { bark: '#7D7266' }));
  // the world's own w.building shape (mechanics: rock / ledge / flag / fern / kind quarry|mesa|cliff)
  ['quarry', 'mesa', 'cliff'].forEach((kind, i) => [0, 3].forEach(season => run('site world ' + kind, ctx => LA.drawTree(ctx, rect,
    { rock: '#CDAE84', rockDark: '#9E7F5A', sand: '#E6CFA3', ledge: '#A88B6A', ledgeDark: '#7A6248', flag: '#E8735F', fern: '#6FAE5B', kind, seed: i }, { season }))));
  assert.strictEqual(LA._site(rect, { kind: 'cliff' }).T.kind, 'wide'); assert.strictEqual(LA._site(rect, { kind: 'fig' }).T.kind, 'boards'); assert.strictEqual(LA._site(rect, { kind: 'boards' }).T.kind, 'boards'); assert.strictEqual(LA._site(rect, { kind: 'igloo' }).T.kind, 'wide');
  run('site season junk', ctx => LA.drawTree(ctx, rect, {}, { season: 'winter' }));
  [0, 1, 2, 3].forEach(mood => run('site mood ' + mood, ctx => LA.drawTree(ctx, rect, { seed: 4 }, { mood, t: 1.1 })));
  run('tree minimal', ctx => LA.drawTree(ctx, { x: 0, y: 0, w: 300, h: 300 }, null));
  run('tree null', ctx => LA.drawTree(ctx, null, null, null));
  run('tree junk', ctx => LA.drawTree(ctx, { x: NaN, y: 'a', w: -5, h: 0, rows: [null, { y: NaN }] }, { bark: 'zzz', seed: NaN }, { t: NaN, night: NaN, light: NaN }));
});

test('vineY: the hatches\' bottom line is flat at row.y everywhere; railY = sill top = row.y', () => {
  const row = { y: 100, x0: 0, x1: 600 };
  [0, 150, 300, 600, -50, 900].forEach(x => assert.strictEqual(LA.vineY(row, x, 3, 1, 2), 100));
  assert.strictEqual(LA.vineY({ y: 100, x0: 0, x1: 600, knots: [200] }, 100), 100);
  assert.strictEqual(LA.vineY(null, 5), 0); assert.ok(isFinite(LA.vineY({ y: NaN }, 50, NaN, NaN, NaN)));
  assert.strictEqual(LA.ledgeY, LA.vineY);
  assert.strictEqual(LA.railY({ y: 100 }, 150), 100); assert.strictEqual(LA.shelfY, LA.vineY); assert.strictEqual(LA.railY(null), 0);
});
test('wall geometry: sills run 0.3·cw past x0 / x1, top at row.y, 0.13·cw thick, pads under the hatches, bounds cover the roof, the vane and the sills', () => {
  const rect = { x: 100, y: 100, w: 700, h: 500, roofH: 45, pad: 33, cw: 150, rows: [{ y: 300, x0: 133, x1: 767 }] };
  const S = LA._site(rect, {}, 0), r = S.R.rows[0];
  assert.ok(Math.abs(r.e0 - (133 - 45)) < 1e-9 && Math.abs(r.e1 - (767 + 45)) < 1e-9, 'rail ends');
  assert.strictEqual(r.railY, 300, 'shelf top = row.y (cards stand on it)');
  assert.ok(Math.abs(S.R.th - 19.5) < 1e-9, 'sill thickness 0.13·cw');
  for (const cw of [97, 120, 150, 200]) { const Q = LA._site(Object.assign({}, rect, { cw }), {}, 0).R; assert.ok(Q.front + Q.th + Q.drip + 0.1 * Q.th <= Math.max(30, 0.26 * cw), 'sill + flower box fit in the row gap (gapY = max(30, 0.26·cw)) at cw ' + cw); }
  assert.ok(S.bounds.y <= S.R.crestTop && S.R.aTop === 100 - 45 && S.R.crestTop < S.R.aTop && S.R.aTop < S.R.wallTop && S.R.wallTop < 100, 'roof + vane inside the bounds, the roof over the wall top');
  assert.ok(S.R.aTop - S.R.crestTop <= 0.2 * 150 + 1e-9, 'the vane pokes ≤ 0.2·cw above the roof band (the bubble sits 24 px above the board)');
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
const C = LA._contrast, chroma = LA._chroma, lum = LA._lum, sat = LA._saturation;
const rgb = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
const dist = (a, b) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
const NOOKS = [LA.NOOK.in0, LA.NOOK.in1, LA.NOOK.lit, LA._mix(LA.NOOK.in0, LA.NOOK.lit, 0.55), LA.NOOK.straw];
test('text ink ≥ 4.5:1 in the hay nook (plain and lit)', () => {
  for (const bg of NOOKS.slice(0, 4)) assert.ok(C(LA.INK.ink, bg) >= 4.5, 'ink on ' + bg + ' = ' + C(LA.INK.ink, bg).toFixed(2));
});
test('answer colours pop in the warm nook (ink outline ≥ 3:1 everywhere, even on the straw; answer darks ≥ 2.6:1 on the back wall, yellow ≥ 1.9 and it always has the ink line)', () => {
  for (const bg of NOOKS) {
    assert.ok(C(LA.INKC, bg) >= 3, 'ink line on ' + bg);
    if (bg !== LA.NOOK.straw) COLS.forEach(k => assert.ok(C(LA.COLORS[k].dark, bg) >= (k === 'yellow' ? 1.9 : 2.6), k + ' dark ' + C(LA.COLORS[k].dark, bg).toFixed(2) + ' on ' + bg));
  }
  assert.strictEqual(LA.YELLOW_LINE, LA.INKC);
  // the nook is a calm pastel: every answer colour differs from it clearly (Δ ≥ 60 in RGB)
  COLS.forEach(k => NOOKS.slice(0, 2).forEach(bg => assert.ok(dist(LA.COLORS[k].base, bg) >= 60, k + ' vs nook ' + dist(LA.COLORS[k].base, bg).toFixed(1))));
});
test('the corner trim stays inside the pad on the inner side for every pad (QA: never under a hatch)', () => {
  for (const pad of [26, 36, 48, 70]) {
    const rect = { x: 100, y: 100, w: 700, h: 500, roofH: 40, pad };
    const t = LA._pillarInner(rect);
    assert.ok(t.left <= rect.x + pad - 1, 'left trim under a hatch: ' + (t.left - rect.x).toFixed(1) + ' > pad ' + pad);
    assert.ok(t.right >= rect.x + rect.w - pad + 1, 'right trim under a hatch');
  }
});
test('answer green / blue are clearly different from the leaves, grass, sills and the nook (Δ ≥ 40 in RGB); answer red from the barn reds (Δ ≥ 30)', () => {
  [LA.LEAFC.base, LA.LEAFC.dark, LA.LEAFC.light, LA.BARN.sill, LA.NOOK.in1].concat(LA.PINES).forEach(b => {
    assert.ok(dist(b, LA.COLORS.green.base) >= 40, b + ' vs answer green ' + dist(b, LA.COLORS.green.base).toFixed(1));
    assert.ok(dist(b, LA.COLORS.blue.base) >= 40, b + ' vs answer blue ' + dist(b, LA.COLORS.blue.base).toFixed(1));
  });
  [LA.BARN.red, LA.BARN.plank, LA.HATCH.door, LA.HATCH.doorShade].concat(Object.values(LA.BARNS).map(p => p[0])).forEach(b => assert.ok(dist(b, LA.COLORS.red.base) >= 30, b + ' vs answer red ' + dist(b, LA.COLORS.red.base).toFixed(1)));
});
test('barn reds duller / browner than answer red; frame, nook, sills, trim, flags and daisies calm; flags far paler than purple / pink; rain greyer but readable, rainbow fresh', () => {
  const minAnswer = Math.min(...COLS.map(k => chroma(LA.COLORS[k].base)));
  const red = LA.COLORS.red.base;
  [LA.BARN.red, LA.BARN.plank, LA.BARN.light, LA.HATCH.door, LA.HATCH.doorShade, LA.HATCH.doorLight].concat(Object.values(LA.BARNS).flat()).forEach(c => {
    assert.ok(sat(c) <= (c === LA.HATCH.doorLight || c === LA.BARN.light ? 0.85 : 0.8) * sat(red), c + ' saturation ' + sat(c).toFixed(2) + ' vs answer red ' + sat(red).toFixed(2));
    assert.ok(lum(c) < lum(red) * 1.05 || c === LA.HATCH.doorLight || c === LA.BARN.light, c + ' not brighter than answer red');
  });
  [LA.HATCH.frame, LA.HATCH.frameShade, LA.HATCH.back, LA.NOOK.in0, LA.NOOK.in1, LA.BARN.sill, LA.BARN.trim, LA.BARN.stone, LA.DAISY.petal, LA.LEAFC.base, LA.LEAFC.light]
    .concat(LA.WALLS.flat().filter((c, i) => i % 2 === 0)).forEach(c => assert.ok(chroma(c) < minAnswer * 0.8, c + ' calm pastel'));
  assert.ok(lum(LA.SUN.petal) < lum(LA.COLORS.yellow.base) && LA.SUN.petal !== LA.COLORS.yellow.base, 'sunflower gold a touch deeper than answer yellow');
  const WORLD = [['#CDAE84', '#9E7F5A'], ['#C2A88C', '#907862'], ['#D4B690', '#A5865F'], ['#C7A27A', '#94744F']].map(([rock, rockDark]) => ({ rock, rockDark, ledge: '#A88B6A', ledgeDark: '#7A6248', flag: '#E8735F' }));
  for (let se = 0; se < 4; se++) for (const tr of ['#8A6A4E', '#7D7266', '#8E5E4A', '#B03030', '#E84A4A', '#4CC26B'].map(bark => ({ bark })).concat(WORLD)) {
    const T = LA._site({}, tr, se).T;
    if (T.flag) assert.ok(chroma(T.flag) < minAnswer, 'softened flag ' + T.flag);
    [T.sill, T.trim, T.fascia, T.stone, T.daisy, T.leaf].concat(T.flags).forEach(c => assert.ok(chroma(c) < minAnswer * 0.8, 'wall pastel ' + c + ' weather ' + se + ' too loud'));
    [T.red, T.redLight, T.redDark].forEach(c => { assert.ok(sat(c) <= 0.8 * sat(red), 'wall red ' + c + ' weather ' + se + ' too saturated'); assert.ok(dist(c, red) >= 25, 'wall red ' + c + ' too close to answer red'); });
  }
  LA.FLAGS.concat(LA.BUNTING).forEach(o => ['purple', 'pink'].forEach(k => assert.ok(chroma(o) < chroma(LA.COLORS[k].base) * 0.75, o + ' far less saturated than ' + k)));
  assert.ok(C(LA.INKC, LA.HATCH.frame) >= 7, 'ink outline on the cream frame'); assert.ok(C(LA.INKC, LA.BARN.sill) >= 7, 'ink on the sill');
  assert.ok(C(LA.INKC, LA.HATCH.door) >= 2.5 && C(LA.HATCH.frame, LA.HATCH.door) >= 2.5, 'doors read against the ink and the frame');
  // weathers: rain a little darker (greyer) than sunny, never dark; rainbow fresh (not darker than breezy)
  const wall = se => LA._site({}, { seed: 1 }, se).T;
  assert.ok(lum(wall(2).red) < lum(wall(0).red) && lum(wall(2).sill) > 0.55, 'rain greyer but light');
  assert.ok(lum(wall(3).red) >= lum(wall(1).red), 'rainbow fresh');
  assert.ok(C(LA.INKC, wall(2).sill) >= 5, 'rain sill keeps its outline');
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
