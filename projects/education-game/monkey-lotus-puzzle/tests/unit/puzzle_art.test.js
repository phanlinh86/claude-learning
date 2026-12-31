// Tibu's Lotus Pond Puzzle — LP.PuzzleArt smoke test: loads game/js/puzzle_art.js in a node vm sandbox (no DOM) with a
// fake recording 2D context and checks that every API exists and draws without throwing for every kind / object / colour /
// shape / n (mangoes = kind 'eggs', dots) / animal / glyph / scene (+ topic & old scene aliases) / season, plus the bamboo
// easel poles, the old no-op stubs, the pond rows' mossy rock + reeds (lid / jolt present, missing, out of range), the
// floating lotus leaves (drawLeaf: unfurl / sink / rock / season, edge values), the ripple fronts, the giant lotus, the lotus
// bank flowers, the firefly and the koi — both without Path2D (paths rebuilt on the ctx) and with a fake Path2D (cached
// paths); that save/restore stay balanced; that pieceBox ≤ size with the longest side == size (the wooden thickness edge
// included); the §4.2 proportions (rect 1.5:1, oval 1:1.35) and that n mangoes stay n separate mangoes whose bounding circles
// are ≥ 6 px apart at size 112 (so the hole alone is countable), one mango size for every n. The ids are DESIGN §E.2
// (hard-coded here: content.js must list exactly these, checked against content.js when it loads).
// Usage: node tests/unit/puzzle_art.test.js      (exit 1 on any failure)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const SRC = fs.readFileSync(path.join(__dirname, '..', '..', 'game', 'js', 'puzzle_art.js'), 'utf8');

const COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
const OBJECTS = ['lantern', 'ball', 'drum', 'boat', 'kite', 'top', 'bucket', 'umbrella'];
const SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'diamond', 'oval'];
const ANIMALS = ['parrot', 'duck', 'elephant', 'owl', 'tiger', 'butterfly', 'bee', 'turtle'];
const SCENES = ['riverbank', 'temple', 'mangotree', 'waterfall', 'treehouse', 'vinewall'];
const OLD_SCENES = ['playroom', 'blockcastle', 'teaparty', 'playmat', 'dollhouse', 'abcwall', 'castle', 'village', 'raingarden', 'meadow', 'hill', 'bridge', 'yard', 'barn', 'henhouse', 'field', 'fence', 'beds', 'shed', 'orchard', 'pond', 'lawn', 'street', 'shapes', 'balloons', 'park', 'letters', 'size', 'cove', 'deck', 'colors', 'count', 'animals', 'initial', 'oddeven'];

function fakeCtx() {
  const calls = {};
  const grad = { addColorStop() {} };
  const target = {
    _calls: calls, _save: 0, globalAlpha: 1,
    createLinearGradient: () => grad, createRadialGradient: () => grad,
    measureText: (t) => ({ width: String(t).length * 60 }),
    save() { this._save++; }, restore() { this._save--; }
  };
  return new Proxy(target, {
    get(t, k) {
      if (k in t) { if (typeof t[k] === 'function') calls[k] = (calls[k] || 0) + 1; return t[k]; }
      if (typeof k === 'symbol') return undefined;
      return (...args) => {
        calls[k] = (calls[k] || 0) + 1;
        for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) throw new Error('non-finite arg to ' + String(k) + ': ' + args.join(','));
      };
    },
    set(t, k, v) {
      if (typeof v === 'number' && !Number.isFinite(v)) throw new Error('non-finite ' + String(k));
      t[k] = v; return true;
    }
  });
}
class FakePath2D { constructor() { this.n = 0; } }
['moveTo', 'lineTo', 'bezierCurveTo', 'quadraticCurveTo', 'arc', 'arcTo', 'ellipse', 'rect', 'closePath'].forEach(m => {
  FakePath2D.prototype[m] = function (...a) {
    for (const v of a) if (typeof v === 'number' && !Number.isFinite(v)) throw new Error('non-finite Path2D.' + m);
    this.n++;
  };
});

function load(withPath2D) {
  const sb = { console, Math, Date, JSON };
  sb.window = sb;
  if (withPath2D) sb.Path2D = FakePath2D;
  vm.createContext(sb);
  vm.runInContext(SRC, sb, { filename: 'puzzle_art.js' });   // must not touch the DOM at load
  return sb.LP;
}

let checks = 0;
function balanced(ctx, what) { assert.strictEqual(ctx._save, 0, 'save/restore balanced: ' + what); }

function run(withPath2D) {
  const LP = load(withPath2D), A = LP.PuzzleArt;
  assert.ok(A, 'LP.PuzzleArt exists');
  for (const f of ['drawPiece', 'drawShadow', 'pieceBox', 'drawBoard', 'drawEaselLegs', 'drawTray', 'drawRope', 'drawPost', 'drawPeg', 'drawTrain', 'drawHayFront', 'drawLeaf', 'drawBubble', 'drawIcon', 'drawGhostHand', 'drawBloom', 'drawFlower', 'drawSeed', 'drawFish', 'eggSpots', 'sceneBusy', 'pal', 'thingKey', 'clearCache'])
    assert.strictEqual(typeof A[f], 'function', f + ' is a function');
  assert.deepStrictEqual([...A.OBJECTS], OBJECTS); assert.deepStrictEqual([...A.SHAPES], SHAPES); assert.deepStrictEqual([...A.ANIMALS], ANIMALS);
  assert.deepStrictEqual([...A.SCENES], SCENES);
  assert.strictEqual(A.drawScroll, undefined, 'drawScroll removed');
  for (const [k, v] of Object.entries({ colors: 'riverbank', shapes: 'temple', count: 'mangotree', animals: 'waterfall', initial: 'waterfall', size: 'treehouse', letters: 'vinewall', lower: 'vinewall', add: 'vinewall', sub: 'vinewall', oddeven: 'vinewall', playroom: 'riverbank', blockcastle: 'temple', teaparty: 'mangotree', playmat: 'waterfall', dollhouse: 'treehouse', abcwall: 'vinewall', castle: 'riverbank', meadow: 'waterfall', yard: 'riverbank', fence: 'vinewall', pond: 'waterfall' })) assert.strictEqual(A.SCENE_ALIAS[k], v, 'scene alias ' + k);
  for (const v of Object.values(A.SCENE_ALIAS)) assert.ok(SCENES.includes(v), 'every alias maps to a pond painting: ' + v);
  assert.ok(['car', 'barrow', 'churn', 'boot', 'can', 'pinwheel', 'birdhouse'].every(o => A.OBJECTS.indexOf(o) < 0), 'old objects removed');
  assert.ok(['bird', 'cat', 'rabbit', 'cow', 'pig', 'sheep', 'hen', 'horse', 'goat', 'monkey', 'frog', 'fish'].every(a => A.ANIMALS.indexOf(a) < 0), 'old / helper / surprise animals are not answers');
  assert.strictEqual(A.pal('red').base, '#E84A4A'); assert.strictEqual(A.pal('purple').dark, '#6840A8'); assert.strictEqual(A.pal('pink').light, '#FFCCE2');

  const things = [];
  for (const o of OBJECTS) for (const c of COLORS) things.push({ kind: 'obj', obj: o, color: c });
  for (const s of SHAPES) for (const c of COLORS) things.push({ kind: 'shape', shape: s, color: c });
  for (let n = 0; n <= 6; n++) things.push({ kind: 'eggs', n }, { kind: 'bunch', n });
  for (let n = 0; n <= 13; n++) things.push({ kind: 'dots', n });
  for (const a of ANIMALS) things.push({ kind: 'animal', animal: a });
  for (const t of ['A', 'b', 'Đ', 'g', '7', '12', 'Ă', '']) things.push({ kind: 'glyph', text: t }, { kind: 'glyph', text: t, color: 'green' });
  things.push({ kind: 'glyph', n: 9 }, { kind: 'obj', obj: 'rocket', color: 'red' }, { kind: 'obj', obj: 'can' }, { kind: 'obj', obj: 'boot', color: 'red' }, { kind: 'eggs' }, { kind: 'eggs', n: 'x' }, { kind: 'shape', shape: 'blob' },
    { kind: 'animal', animal: 'rabbit' }, { kind: 'animal', animal: 'cow' }, { kind: 'obj', obj: 'car', color: 'red' }, { kind: 'animal', animal: 'bird' }, { kind: 'animal' }, { kind: 'mystery' }, { kind: 'bunch' }, { kind: 'dots', n: 'x' }, { kind: 'obj', obj: 'can', color: 'red', big: true });

  const opts = [{}, { glow: 1, lift: 1, dim: 1, count: 3, alive: 1, season: 3, t: 2.5 }, { count: 0, alive: 0.5, season: 1 }, { glow: 0.4, count: 99, season: 7 }];
  for (const t of things) {
    for (const size of [40, 112, 140, 336]) {
      for (const o of opts) { const ctx = fakeCtx(); A.drawPiece(ctx, t, size, o); balanced(ctx, 'piece ' + JSON.stringify(t)); checks++; }
      for (const o of [{}, { glow: 1, alpha: 0.5 }, { alpha: 0 }]) { const ctx = fakeCtx(); A.drawShadow(ctx, t, size, o); balanced(ctx, 'shadow ' + JSON.stringify(t)); checks++; }
      const b = A.pieceBox(t, size);
      assert.ok(b.w > 0 && b.h > 0, 'pieceBox positive ' + JSON.stringify(t));
      assert.ok(b.w <= size * 1.0001 && b.h <= size * 1.0001, 'pieceBox ≤ size ' + JSON.stringify(t) + ' ' + JSON.stringify(b));
      const isEggs = (t.kind === 'eggs' || t.kind === 'bunch') && Math.max(1, Math.min(5, Math.round(+t.n || 1))) < 5 && !isNaN(+t.n) && t.n != null;
      if (isEggs) assert.ok(Math.max(b.w, b.h) >= size * 0.3, 'small eggs piece still graspable ' + JSON.stringify(t) + ' ' + JSON.stringify(b));
      else if (t.kind === 'glyph' && /^\d$/.test(t.text != null ? String(t.text) : String(t.n))) assert.ok(Math.max(b.w, b.h) >= size * 0.5, 'a 1-digit glyph uses the 2-digit scale but stays graspable ' + JSON.stringify(t));
      else if (!(t.kind === 'eggs' || t.kind === 'bunch')) assert.ok(Math.abs(Math.max(b.w, b.h) - size) < 1e-6, 'longest side == size ' + JSON.stringify(t));
    }
    const ctx = fakeCtx(); A.drawIcon(ctx, t, 120); balanced(ctx, 'icon ' + JSON.stringify(t)); checks++;
  }
  // a piece and its shadow use the same silhouette (same box), whatever the colour
  for (const o of OBJECTS) assert.deepStrictEqual(A.pieceBox({ kind: 'obj', obj: o, color: 'red' }, 112), A.pieceBox({ kind: 'obj', obj: o, color: 'blue' }, 112));
  // proportions
  const box = (t) => A.pieceBox(t, 100);
  const r = box({ kind: 'shape', shape: 'rect' }), ov = box({ kind: 'shape', shape: 'oval' });
  assert.ok(r.w / r.h > 1.4 && r.w / r.h < 1.6, 'rect ≈ 1.5:1 (' + (r.w / r.h).toFixed(2) + ')');
  assert.ok(ov.h / ov.w > 1.25 && ov.h / ov.w < 1.45, 'oval ≈ 1:1.35 (' + (ov.h / ov.w).toFixed(2) + ')');
  // mangoes (kind 'eggs'): the silhouette IS n separate mangoes — real-outline gap (eggOutline, outline incl.) ≥ 6 px at 112, counting
  // order top row first, one mango size for every n, n = 5 fills the size box, every n a different hole
  for (let n = 1; n <= 5; n++) {
    const sp = A.eggSpots(n, 112), lw = 3.6 * sp[0].r / 26;
    assert.strictEqual(sp.length, n, 'eggSpots(' + n + ') has n mangoes');
    const ol = A.eggOutline(n, 112);
    assert.strictEqual(ol.length, n, 'eggOutline(' + n + ') has n mangoes');
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      let d = 1e9; for (const p of ol[i]) for (const q of ol[j]) d = Math.min(d, Math.hypot(p.x - q.x, p.y - q.y));
      const gap = d - lw;
      assert.ok(gap >= 6, 'mangoes ' + n + ': ' + i + '/' + j + ' gap ' + gap.toFixed(1) + ' px ≥ 6');
    }
    for (let i = 1; i < n; i++) assert.ok(sp[i].y > sp[i - 1].y + 1 || (Math.abs(sp[i].y - sp[i - 1].y) < 1 && sp[i].x > sp[i - 1].x), 'mangoes counting order ' + n);
    assert.deepStrictEqual(A.pieceBox({ kind: 'bunch', n }, 112), A.pieceBox({ kind: 'eggs', n }, 112), 'bunch is an alias of eggs');
  }
  const r5 = A.eggSpots(5, 112)[0].r;
  for (let n = 1; n <= 5; n++) assert.ok(Math.abs(A.eggSpots(n, 112)[0].r - r5) < 1e-9, 'mango size constant for n=' + n);
  assert.ok(r5 >= 17, 'mangoes big enough at 112: radius ' + r5.toFixed(1));
  const m5 = A.eggSpots(5, 112)[0];
  assert.ok(m5.w >= 0.27 * 112 && m5.h >= 0.44 * 112, 'one mango box big enough at 112: ' + m5.w.toFixed(1) + 'x' + m5.h.toFixed(1));
  for (let n = 1; n <= 5; n++) { const b = A.pieceBox({ kind: 'eggs', n }, 112); assert.ok(b.w <= 112 + 1e-6 && b.h <= 112 + 1e-6, 'mangoes ' + n + ' inside the size box'); }
  const b5 = A.pieceBox({ kind: 'eggs', n: 5 }, 112);
  assert.ok(Math.abs(Math.max(b5.w, b5.h) - 112) < 1e-6, 'mangoes 5 fill the size box');
  const bx = [1, 2, 3, 4, 5].map(n => { const b = box({ kind: 'eggs', n }); return b.w.toFixed(1) + 'x' + b.h.toFixed(1); });
  assert.ok(new Set(bx).size >= 4, 'mango holes differ by n ' + bx);
  // dots: one fixed card for every n (ten-frame-like grid), dots r ≥ 9 px at 112
  const d1 = box({ kind: 'dots', n: 1 });
  for (const n of [2, 5, 7, 10, 12]) assert.deepStrictEqual(box({ kind: 'dots', n }), d1, 'dots card same size for n=' + n);
  const dk = A.pieceBox({ kind: 'dots', n: 3 }, 112).h / ((107 + 3.6) * 1.05);
  assert.ok(9 * dk >= 8.5, 'dot radius ≥ 8.5 px at 112 (' + (9 * dk).toFixed(1) + ')');
  { const b = box({ kind: 'dots', n: 12 }); assert.ok(b.h > b.w * 0.95, 'dots card tall enough for the hay strip ' + JSON.stringify(b)); }
  { const g9 = A.pieceBox({ kind: 'glyph', text: '9' }, 112), g20 = A.pieceBox({ kind: 'glyph', text: '20' }, 112);
    assert.ok(Math.abs(g9.h - g20.h) < 1, 'one text height for 1- and 2-digit numbers: 9 h ' + g9.h.toFixed(1) + ' vs 20 h ' + g20.h.toFixed(1)); }
  // mud bubbles
  for (const p of [0, 0.5]) { const ctx = fakeCtx(); A.drawBubble(ctx, 20, { pop: p, mud: true, t: 1 }); balanced(ctx, 'mud bubble'); checks++; }
  // distinct object silhouettes (aspect ratios not all equal)
  const asp = OBJECTS.map(o => { const b = box({ kind: 'obj', obj: o, color: 'red' }); return (b.w / b.h).toFixed(2); });
  assert.ok(new Set(asp).size >= 6, 'object silhouettes differ: ' + asp);
  const aasp = ANIMALS.map(a => { const b = box({ kind: 'animal', animal: a }); return (b.w / b.h).toFixed(2); });
  assert.ok(new Set(aasp).size >= 7, 'animal silhouettes differ: ' + aasp);
  // the palette is read from LP.PALETTE when it exists at draw time
  LP.PALETTE = { red: { base: '#111111', dark: '#000000', light: '#222222' } };
  assert.strictEqual(A.pal('red').base, '#111111'); assert.strictEqual(A.pal('blue').base, '#3C8DE8');
  delete LP.PALETTE;

  // boards: every scene × season × options, odd sizes
  for (const sc of SCENES.concat(OLD_SCENES, ['nope', undefined])) for (let s = -1; s <= 4; s++) for (const o of [{}, { shine: 0.5, alive: 1, t: 12.3, frame: 22 }, { shine: 1, frame: 0 }]) {
    for (const bd of [{ w: 900, h: 514, r: 26 }, { w: 672, h: 524, r: 26 }, { w: 30, h: 20 }]) {
      const ctx = fakeCtx(); A.drawBoard(ctx, bd, sc, s, o); balanced(ctx, 'board ' + sc + ' ' + s); checks++;
    }
  }
  A.drawBoard(fakeCtx(), null, 'playroom', 0); A.drawBoard(fakeCtx(), { w: 0, h: 0 }, 'playroom', 0);
  for (const bd of [{ w: 900, h: 514 }, { w: 672, h: 524, frame: 22, ground: 400 }, { w: 2, h: 2 }]) { const ctx = fakeCtx(); A.drawEaselLegs(ctx, bd); balanced(ctx, 'easel'); checks++; }
  A.drawEaselLegs(fakeCtx(), null); A.drawEaselLegs(null, { w: 100, h: 100 });
  for (const sc of SCENES.concat(OLD_SCENES, ['nope'])) for (const fl of [false, true]) {
    const bz = A.sceneBusy(sc, 900, 514, { flip: fl });
    assert.ok(Array.isArray(bz) && bz.length >= 1, 'sceneBusy ' + sc);
    for (const r of bz) assert.ok([r.x, r.y, r.w, r.h].every(Number.isFinite) && r.w > 0 && r.h > 0, 'sceneBusy box ' + sc);
  }
  // giant lotus / lotus bank / firefly / koi
  for (const sz of [0, 40, 160, 300]) for (const op of [0, 0.25, 0.5, 0.75, 1, -1, 2]) for (const tt of [0, 1.7]) {
    const ctx = fakeCtx(); A.drawBloom(ctx, sz, op, tt); balanced(ctx, 'bloom'); checks++;
  }
  A.drawBloom(fakeCtx()); A.drawBloom(null, 100, 1);
  for (const sz of [0, 30, 90]) for (const k of [0, 1, 2, 5, -1, 'x']) for (const col of ['red', 'pink', '#F7B7C9', 'nope', undefined]) for (const gr of [0, 0.1, 0.3, 0.5, 0.7, 1, 1.2, 9, -1]) {
    const ctx = fakeCtx(); A.drawFlower(ctx, sz, k, col, gr, 1.3); balanced(ctx, 'flower'); checks++;
  }
  A.drawFlower(fakeCtx()); A.drawFlower(null, 50, 0, 'red', 1);
  for (const r of [0, 4, 12, 30]) for (const t of [0, 2.2]) { const ctx = fakeCtx(); A.drawSeed(ctx, r, t); balanced(ctx, 'seed'); checks++; }
  A.drawSeed(fakeCtx()); A.drawSeed(null, 10, 0);
  for (const sz of [0, 30, 80]) for (const a of [0, 0.01, 0.5, 1, 3]) { const ctx = fakeCtx(); A.drawFish(ctx, sz, a); balanced(ctx, 'koi'); checks++; }
  A.drawFish(fakeCtx());
  // the pond rows: mossy rock + reeds + ripple fronts (edge values: no wagons, empty tractor, NaN, a = 0, negative / huge bob, mirrored tractor)
  const wag = (x0, n) => Array.from({ length: n }, (_, i) => ({ x0: x0 + i * 330, x1: x0 + i * 330 + 310 }));
  const lines = [
    { row: 0, x0: 300, x1: 610, y: 560, groundY: 620, ox: 0, vx: 0, bob: 0, wheelA: 0, wagons: wag(300, 1), tractor: { x: 630, y: 520, w: 106, h: 98, dir: 1 }, a: 1 },
    { row: 1, x0: 200, x1: 840, y: 500, groundY: 560, ox: -120, vx: 280, bob: 6, wheelA: 7.3, wagons: wag(80, 2), tractor: { x: 750, y: 460, w: 106, h: 98 }, a: 0.5 },
    { row: 0, x0: 0, x1: 300, y: 400, groundY: 410, bob: -9, wheelA: -2, wagons: [{ x0: 10, x1: 12 }], tractor: { x: 20, y: 0, w: 0 }, a: 1 },
    { row: 2, x0: 0, x1: 900, y: 300, groundY: 300, bob: 40, wheelA: 1e4, wagons: wag(0, 3), tractor: { x: 990, y: 210, w: 130, dir: -1 }, a: 1, item: 134 },
    { x0: 100, x1: 400, y: 300 }, { y: NaN, x0: 0, x1: 10 }, { x0: 100, x1: 400, y: 300, a: 0 }, { x0: 0, x1: 300, y: 300, wagons: [], tractor: null }
  ];
  // the rock + reeds: lid (reed sway) / jolt present, missing, NaN, out of range (springy overshoot, negative)
  const chestLids = [undefined, null, 0, 0.05, 0.15, 0.19, 0.2, 0.5, 0.8, 1, 1.1, 1.25, 3, -1, NaN, 'x'];
  const chestJolts = [undefined, 0, 0.5, 1, -1, 7, -9, NaN];
  for (const lid of chestLids) for (const jolt of chestJolts) {
    const ctx = fakeCtx(); A.drawTrain(ctx, Object.assign({}, lines[0], { lid, jolt }), 2, 1.3); balanced(ctx, 'rock lid ' + lid + ' jolt ' + jolt); checks++;
  }
  { const ctx = fakeCtx(); A.drawTrain(ctx, { y: 600, wagons: [], tractor: { x: 10, y: 500, w: 106 }, lid: 1 }, 0, 0); balanced(ctx, 'rock only, no h'); assert.ok(ctx._calls.fill > 5, 'the rock + reeds draw'); checks++; }
  { const ctx = fakeCtx(); A.drawTrain(ctx, { y: 500, groundY: 600, x0: 100, x1: 500, item: 112 }, 1, 0); balanced(ctx, 'raised row'); checks++; }
  for (let s = -1; s < 6; s++) for (const ln of lines) for (const tt of [0, 3.7]) { const ctx = fakeCtx(); A.drawTrain(ctx, ln, s, tt); balanced(ctx, 'train'); checks++; }
  A.drawTrain(fakeCtx(), null, 0); A.drawTrain(null, lines[0], 0); A.drawTrain(fakeCtx(), {}, 0, 0);
  for (let s = -1; s < 6; s++) for (const w of [0, 40, 112, 151]) for (const hay of [0, 0.01, 0.5, 1, -1, 3]) for (const hh of [undefined, 0, 60, 112]) { const ctx = fakeCtx(); A.drawHayFront(ctx, 400, 560, w, hay, s, hay * 2, hh); balanced(ctx, 'ripple front'); checks++; }
  A.drawHayFront(fakeCtx()); A.drawHayFront(null, 1, 1, 100, 0, 0);
  { const ctx = fakeCtx(); A.drawHayFront(ctx, 400, 560, 112, 0, 1, 0); assert.strictEqual(Object.keys(ctx._calls).length, 0, 'ripple front is a no-op at hay 0'); }
  { const ctx = fakeCtx(); A.drawHayFront(ctx, 400, 560, 112, 0.6, 1, 0); assert.ok(ctx._calls.stroke >= 2 && ctx._calls.fill >= 4, 'ripple rings + droplets at hay 0.6'); }
  // the floating lotus leaves (DESIGN §E.8): every unfurl / sink / rock / season, odd widths, missing args
  for (let s = -1; s < 6; s++) for (const w of [0, 2, 40, 129, 200]) for (const u of [0, 0.01, 0.2, 0.5, 0.8, 1, -1, 3, undefined, NaN]) for (const sk of [0, 0.3, 0.9, 0.999, 1, -2, 5]) for (const rk of [0, 0.2, -0.3, 9, NaN]) {
    const ctx = fakeCtx(); A.drawLeaf(ctx, 400, 560, w, u, sk, rk, s, u * 3 || 0); balanced(ctx, 'leaf'); checks++;
  }
  A.drawLeaf(fakeCtx()); A.drawLeaf(null, 1, 1, 100, 1, 0, 0, 0);
  { const ctx = fakeCtx(); A.drawLeaf(ctx, 0, 0, 128, 1, 1, 0, 0, 0); assert.strictEqual(Object.keys(ctx._calls).length, 0, 'a sunk leaf draws nothing'); }
  { const a = fakeCtx(), b = fakeCtx(); A.drawLeaf(a, 0, 0, 128, 0, 0, 0, 1, 0); A.drawLeaf(b, 0, 0, 128, 1, 0, 0, 1, 0); assert.ok(a._calls.fill > 0 && b._calls.fill > 0, 'furled cone and flat leaf both draw'); }
  { const a = fakeCtx(), b = fakeCtx(); A.drawLeaf(a, 0, 0, 128, 1, 0, 0, 3, 0); A.drawLeaf(b, 0, 0, 128, 1, 0, 0, 1, 0); assert.ok(a._calls.fill > b._calls.fill, 'winter dew on the leaf'); }
  // long-gone washing line: harmless no-op stubs remain for old callers
  for (const f of ['drawRope', 'drawPost', 'drawPeg']) { const ctx = fakeCtx(); A[f](ctx, [{ x: 0, y: 0 }], 0, 0); balanced(ctx, f); assert.strictEqual(Object.keys(ctx._calls).length, 0, f + ' is a no-op'); }
  // tray
  const tray = { x: 250, y: 500, w: 1000, h: 208, spots: [{ x: 320, y: 580 }, { x: 470, y: 580 }] };
  for (let s = -1; s < 6; s++) for (const o of [{}, { item: 134, t: 3, ground: 700 }]) { const ctx = fakeCtx(); A.drawTray(ctx, tray, s, o); balanced(ctx, 'tray'); checks++; }
  A.drawTray(fakeCtx(), { x: 0, y: 0, w: 300, h: 150 }, 2); A.drawTray(fakeCtx(), { x: 0, y: 0, w: 60, h: 20, spots: [{ x: 5, y: 5 }] }, 1, { t: 9 }); A.drawTray(fakeCtx(), null, 0);
  // bubbles
  for (const p of [0, 0.01, 0.3, 0.8, 1, 2]) for (const rr of [0, 8, 44]) { const ctx = fakeCtx(); A.drawBubble(ctx, rr, { pop: p, t: p * 3 }); balanced(ctx, 'bubble'); checks++; }
  A.drawBubble(fakeCtx(), 30);
  // icons
  const icons = [{ kind: 'number', n: 7 }, { kind: 'number', n: 12 }, { kind: 'number' }, { kind: 'letter', text: 'Ă' }, { kind: 'nope' },
    { kind: 'size', big: true, obj: 'lantern', color: 'red' }, { kind: 'size', big: false, obj: 'kite', color: 'blue' }, { kind: 'size', big: true, animal: 'duck' }, { kind: 'size', size: 'small' }, { kind: 'eggs', n: 3 }];
  for (const c of COLORS.concat(['nope'])) icons.push({ kind: 'color', color: c });
  for (const t of icons) for (const sz of [60, 120]) { const ctx = fakeCtx(); A.drawIcon(ctx, t, sz); balanced(ctx, 'icon ' + JSON.stringify(t)); checks++; }
  A.drawIcon(fakeCtx(), null, 100);
  // ghost hand
  for (const p of [0, 0.3, 1, -1, 2]) { const ctx = fakeCtx(); A.drawGhostHand(ctx, 110, p); balanced(ctx, 'hand'); checks++; }
  A.drawPiece(fakeCtx(), null, 50); A.drawShadow(fakeCtx(), { kind: 'obj', obj: 'lantern' }, 0);
  // unknown objects fall back to the lantern silhouette (old content ids never crash)
  assert.deepStrictEqual(A.pieceBox({ kind: 'obj', obj: 'car', color: 'red' }, 112), A.pieceBox({ kind: 'obj', obj: 'lantern', color: 'red' }, 112), 'unknown obj → lantern');
  // the wooden knob is drawn on the piece but is NOT part of the silhouette: the shadow draws no knob gradient
  { const ctx = fakeCtx(); A.drawPiece(ctx, { kind: 'shape', shape: 'square', color: 'red' }, 112, { alive: 0.5 }); assert.ok(ctx._calls.createRadialGradient >= 1, 'knob on the piece'); }
  { const ctx = fakeCtx(); A.drawShadow(ctx, { kind: 'shape', shape: 'square', color: 'red' }, 112, {}); assert.ok(!ctx._calls.createRadialGradient, 'no knob in the hole'); }
  // a ball is not the plain circle tile: same round silhouette, but it paints a band (more drawing calls)
  { const a = fakeCtx(), b = fakeCtx(); A.drawPiece(a, { kind: 'obj', obj: 'ball', color: 'red' }, 112, { alive: 0.5 }); A.drawPiece(b, { kind: 'shape', shape: 'circle', color: 'red' }, 112, { alive: 0.5 }); assert.ok(a._calls.arc > b._calls.arc || (a._calls.arc && !b._calls.arc), 'ball has its band'); }
  A.clearCache();
  A.drawPiece(fakeCtx(), { kind: 'obj', obj: 'lantern', color: 'red' }, 112, {});
}

// content.js (mechanics) must list exactly these ids (DESIGN §E.2)
function checkContent() {
  const f = path.join(__dirname, '..', '..', 'game', 'js', 'content.js'); if (!fs.existsSync(f)) return;
  const sb = { console, Math, Date, JSON }; sb.window = sb; vm.createContext(sb);
  try { vm.runInContext(fs.readFileSync(f, 'utf8'), sb, { filename: 'content.js' }); } catch (e) { console.warn('content.js did not load in the sandbox (skipped):', e.message); return; }
  const C = sb.LP || {};
  if (C.OBJECTS) assert.deepStrictEqual([...C.OBJECTS].sort(), [...OBJECTS].sort(), 'content.js OBJECTS = art OBJECTS');
  if (C.ANIMALS) assert.deepStrictEqual([...C.ANIMALS].sort(), [...ANIMALS].sort(), 'content.js ANIMALS = art ANIMALS');
  if (C.SCENES) for (const v of Object.values(C.SCENES)) assert.ok(SCENES.includes(v), 'content.js scene ' + v + ' is a painting');
}

try {
  checkContent();
  run(false);
  run(true);
  console.log('puzzle_art.test.js: OK (' + checks + ' draw checks, with and without Path2D)');
} catch (e) {
  console.error('puzzle_art.test.js: FAIL\n', e && e.stack || e);
  process.exit(1);
}
