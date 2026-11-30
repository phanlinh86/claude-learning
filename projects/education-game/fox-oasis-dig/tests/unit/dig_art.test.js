// Sasa's Oasis Dig — FO.DigArt smoke test: loads game/js/dig_art.js in a node vm sandbox (no DOM) with a fake recording 2D
// context, checks every API exists and draws without throwing for every kind / shape / animal / colour / dig value, both
// without Path2D (paths rebuilt on the ctx) and with a fake Path2D (cached paths).
// Usage: node tests/unit/dig_art.test.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const SRC = fs.readFileSync(path.join(__dirname, '..', '..', 'game', 'js', 'dig_art.js'), 'utf8');

const COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
const SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'diamond', 'oval'];
const ANIMALS = ['camel', 'tortoise', 'lizard', 'rabbit', 'owl', 'hedgehog', 'cat', 'goat'];

function fakeCtx() {
  const calls = {};
  const grad = { addColorStop() {} };
  const target = {
    _calls: calls, _save: 0,
    createLinearGradient: () => grad, createRadialGradient: () => grad,
    measureText: (t) => ({ width: String(t).length * 20 }),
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
    set(t, k, v) { t[k] = v; return true; }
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
  vm.runInContext(SRC, sb, { filename: 'dig_art.js' });   // must not touch the DOM at load
  return sb.FO;
}

let checks = 0;
function run(withPath2D) {
  const FO = load(withPath2D), A = FO.DigArt;
  assert.ok(A, 'FO.DigArt exists');
  for (const f of ['drawThing', 'thingBox', 'drawMound', 'drawHoleBack', 'drawShovel', 'drawSandBit', 'drawShelf', 'drawIcon', 'drawGhostHand',
    'moundGeom', 'moundSurface', 'clipBuried', 'pal', 'clearCache', 'drawPaw', 'drawSnowBit', 'drawAurora', 'drawFountain', 'carpetY', 'carpetGeom', 'drawWhirlwind', 'drawCarpet']) assert.strictEqual(typeof A[f], 'function', f + ' is a function');
  for (const c of COLORS) { const p = A.pal(c); assert.ok(p && /^#[0-9A-F]{6}$/i.test(p.base) && p.dark && p.light, 'pal ' + c); }
  assert.strictEqual(A.PALETTE.red.base, '#E84A4A'); assert.strictEqual(A.PALETTE.pink.light, '#FFCCE2');
  assert.strictEqual(A.SAND.base, '#F0DCAE'); assert.strictEqual(A.SAND.line, '#A88752'); assert.strictEqual(A.SAND.hole, '#C29A64'); assert.strictEqual(A.SAND.holeDeep, '#8E6B42');
  assert.strictEqual(A.SAND_N.base, '#B7A9C4'); assert.strictEqual(A.SAND_N.line, '#6E6386'); assert.strictEqual(A.SAND_N.hi, '#E4DCEF');
  assert.strictEqual(A.SNOW, A.SAND, 'SNOW kept as an alias of SAND'); assert.strictEqual(A.SHELL.base, '#F6DCC4'); assert.strictEqual(A.WATER.mid, '#55B3C4');
  assert.deepStrictEqual(Array.from(A.KINDS), ['bucket', 'tile', 'shell', 'toy', 'tablet']);
  assert.deepStrictEqual(Array.from(A.ANIMALS).sort(), ANIMALS.slice().sort()); assert.deepStrictEqual(Array.from(A.SHAPES).sort(), SHAPES.slice().sort());

  const things = [];
  for (const c of COLORS) things.push({ kind: 'bucket', color: c });
  for (const s of SHAPES) { things.push({ kind: 'tile', shape: s }); for (const c of COLORS) things.push({ kind: 'tile', shape: s, color: c }); }
  for (const a of ANIMALS) things.push({ kind: 'toy', animal: a });
  things.push({ kind: 'shell' }, { kind: 'bucket' }, { kind: 'bucket', color: '#123456' }, { kind: 'toy', animal: 'unicorn' }, { kind: 'tile', shape: 'blob' }, { kind: 'mystery' });
  // the base's kind names still draw (aliases hat → bucket, gem → tile, fish → shell); removed kinds draw a harmless fallback
  things.push({ kind: 'hat', color: 'red' }, { kind: 'gem', shape: 'star', color: 'blue' }, { kind: 'fish' });
  things.push({ kind: 'egg', color: 'red' }, { kind: 'eggTop' }, { kind: 'dino', color: 'green' }, { kind: 'bone' }, { kind: 'stone', shape: 'star' });
  for (const t of ['A', 'b', 'Đ', '7', '12', '2+3', '']) things.push({ kind: 'tablet', text: t });
  things.push({ kind: 'tablet', n: 9 });

  const opts = [{}, { wob: 6, glow: 1, dim: 1, night: 1, time: 1.2, shadow: true }, { night: 0.4, dim: 0.35 }];
  for (const t of things) for (const size of [64, 112, 336]) for (const o of opts) {
    const ctx = fakeCtx();
    A.drawThing(ctx, t, size, o);
    assert.strictEqual(ctx._save, 0, 'save/restore balanced for ' + JSON.stringify(t));
    const b = A.thingBox(t, size);
    assert.ok(b.w > 0 && b.h > 0 && b.top < b.bottom && b.h <= size * 1.001, 'thingBox ' + JSON.stringify(t));
    checks++;
  }
  // shape proportions the game depends on
  const box = s => A.thingBox({ kind: 'tile', shape: s }, 100);
  assert.ok(box('rect').w / box('rect').h >= 1.45, 'rect clearly wider than tall');
  assert.ok(box('oval').h / box('oval').w >= 1.3, 'oval taller than wide');
  const hb = A.thingBox({ kind: 'bucket', color: 'red' }, 100);
  assert.ok(Math.abs(hb.w - 86) < 0.01 && Math.abs(hb.h - 100) < 0.01, 'bucket ≈ 0.85 size wide, size tall');
  assert.deepStrictEqual(A.thingBox({ kind: 'hat' }, 100), hb, 'hat is an alias of bucket');
  for (const k of ['shell', 'tablet']) { const b = A.thingBox({ kind: k }, 110); assert.ok(b.w > 40 && b.w < 110 && Math.abs(b.h - 110) < 0.01, k + ' box'); }
  for (const a of ANIMALS) { const b = A.thingBox({ kind: 'toy', animal: a }, 100); assert.ok(b.w >= 60 && b.w <= 96 && b.h === 100, 'toy box ' + a); assert.ok(Math.abs(A.TOY_W[a] * 100 - b.w) < 1e-9, 'TOY_W ' + a); }
  const fb = A.thingBox({ kind: 'egg' }, 100); assert.ok(fb.w > 0 && fb.h > 0 && fb.h <= 100, 'fallback box sane');

  for (const dig of [0, 0.1, 0.3, 0.31, 0.33, 0.5, 0.66, 0.9, 1]) for (const o of [{}, { glow: 1, wob: -5, pop: 0.4, night: 1, sparkle: 1, time: 3 }, { pop: 0 }, { pop: 1.15 },
    { oasis: 0.15, time: 1 }, { oasis: 0.3 }, { oasis: 0.5, night: 0.5 }, { oasis: 0.6, time: 2 }, { oasis: 0.85 }, { oasis: 1, night: 1, sparkle: 1, time: 7 }, { oasis: 2 }, { oasis: -1 }]) {
    const m = { id: 'm' + dig, w: 174, h0: 69, dig };
    const c1 = fakeCtx(), c2 = fakeCtx(), c3 = fakeCtx();
    A.drawHoleBack(c1, m, o); A.drawMound(c2, m, o); A.clipBuried(c3, m, o);
    assert.strictEqual(c1._save, 0); assert.strictEqual(c2._save, 0);
    const g = A.moundGeom(m);
    assert.ok(Math.abs(g.pileTop + 69 * (1 - dig)) < 1e-9, 'pileTop');
    if (dig > 0.3) assert.ok(g.hole && Math.abs(g.hole.cy + g.hole.ry - (g.pileTop + 4)) < 1e-9, 'hole front lip at the clip line');
    else assert.strictEqual(g.hole, null);
    for (const x of [-90, -40, 0, 40, 90]) assert.ok(Number.isFinite(A.moundSurface(m, x)));
    checks++;
  }
  A.drawMound(fakeCtx(), {}, {}); A.drawHoleBack(fakeCtx(), { dig: 1 }); A.drawMound(fakeCtx(), null); A.drawThing(fakeCtx(), null, 50);

  // whirlwind: lean, sand density, time, alpha (0 = nothing)
  for (const a of [0, 0.12, -0.12, Math.PI]) for (const s of [0, 0.5, 1]) for (const t of [0, 0.37, 5.2]) {
    const c = fakeCtx(); A.drawShovel(c, a, 150, { sand: s, night: s, t, alpha: 0.8 }); assert.strictEqual(c._save, 0); checks++;
  }
  A.drawShovel(fakeCtx(), 0, 118); A.drawShovel(fakeCtx(), 0, 118, { spin: 12 }); A.drawShovel(fakeCtx(), 0, 0, {});
  { const c = fakeCtx(); A.drawShovel(c, 0, 118, { alpha: 0 }); assert.ok(!c._calls.stroke, 'alpha 0 draws nothing'); }
  // fountain: h 0 (bubbling ring) … 160, any t, width option, night
  for (const h of [0, 3, 6, 30, 60, 160, 400]) for (const t of [0, 0.4, 3.7]) for (const o of [undefined, {}, { alpha: 0.5, night: 1 }, { w: 90 }, { w: 10 }]) {
    const c = fakeCtx(); A.drawFountain(c, h, t, o); assert.strictEqual(c._save, 0, 'fountain ' + h); checks++;
  }
  A.drawFountain(fakeCtx(), -5, NaN, { alpha: 0 });
  assert.strictEqual(A.fountainW(200), 70); assert.strictEqual(A.fountainW(20), 26); assert.strictEqual(A.fountainW(100), 50); assert.strictEqual(A.fountainW(100, { w: 40 }), 40);
  for (const r of [0, 3, 12]) A.drawSandBit(fakeCtx(), r, 1, { night: 1, alpha: 0.5, seed: 0.2 });
  const shelf = { x: 24, y: 152, w: 900, h: 92, size: 64, slots: [{ x: 100, y: 214 }, { x: 176, y: 214 }] };
  for (const o of [{}, { night: 1, slots: true }, { t: 3.3, n: 4 }, { t: 12, n: 12, ripple: 1, night: 1, alpha: 0.6, glow: 1 }, { n: 40, alpha: 0 }, { slots: false }]) {
    const c = fakeCtx(); A.drawShelf(c, shelf, o); assert.strictEqual(c._save, 0, 'carpet ' + JSON.stringify(o)); checks++;
  }
  A.drawShelf(fakeCtx(), null); A.drawShelf(fakeCtx(), { x: 0, y: 0, w: 0, h: 0 }); A.drawShelf(fakeCtx(), { x: 10, y: 10, w: 300, h: 112 }, { t: 1 });
  // carpetY: idle wave ≈ ±4 px, ripple wave up to ≈ 14 px, deterministic for a given t; carpet top = the slot line
  let idle = 0, big = 0;
  for (let t = 0; t < 6; t += 0.25) for (let x = 24; x <= 924; x += 15) {
    const a = A.carpetY(shelf, x, { t }), b = A.carpetY(shelf, x, { t, ripple: 1 });
    assert.ok(Number.isFinite(a) && Number.isFinite(b)); idle = Math.max(idle, Math.abs(a)); big = Math.max(big, Math.abs(b));
  }
  assert.ok(idle > 3 && idle <= 4.5, 'idle carpet wave ≈ 4 px (' + idle + ')'); assert.ok(big > 11 && big <= 15, 'ripple wave ≈ 14 px (' + big + ')');
  assert.strictEqual(A.carpetY(shelf, 300, { t: 2 }), A.carpetY(shelf, 300, { t: 2 }));
  assert.strictEqual(A.carpetY(null, 3), 0);
  const cg = A.carpetGeom(shelf);
  assert.strictEqual(cg.y, 214, 'carpet top = the slot line'); assert.ok(Math.abs(cg.th - 0.28 * 92) < 1e-9); assert.ok(cg.x0 > 24 && cg.x1 < 924);
  assert.ok(cg.y + cg.th <= shelf.y + shelf.h + 4, 'carpet fits in the shelf box');

  const icons = [{ kind: 'blob', color: 'red' }, { kind: 'shell' }, { kind: 'number', n: 7 }, { kind: 'letter', text: 'Ă' }, { kind: 'tablet', text: 'K' }, { kind: 'nope' }, { kind: 'egg', color: 'red' },
    { kind: 'hat', color: 'red' }, { kind: 'gem', shape: 'star', color: 'red' }, { kind: 'fish' }, { kind: 'blob' }];
  for (const c of COLORS) icons.push({ kind: 'bucket', color: c }, { kind: 'blob', color: c }, { kind: 'size', size: 'big', of: 'bucket', color: c });
  for (const s of SHAPES) for (const c of COLORS) icons.push({ kind: 'tile', shape: s, color: c });
  for (const a of ANIMALS) icons.push({ kind: 'toy', animal: a }, { kind: 'size', size: 'small', of: 'toy', animal: a });
  for (let n = 0; n <= 12; n++) icons.push({ kind: 'dots', n });
  for (const sz of ['big', 'small']) for (const of of ['shell', 'bucket', 'tile', 'fish', 'hat', undefined]) icons.push({ kind: 'size', size: sz, of });
  for (const t of icons) { const c = fakeCtx(); A.drawIcon(c, t, 120); assert.strictEqual(c._save, 0, 'icon ' + JSON.stringify(t)); checks++; }
  A.drawIcon(fakeCtx(), null, 100);

  for (const t of [0, 0.1, 0.5, 0.9, 1.3, -0.2]) for (const o of [undefined, {}, { rub: true }]) { const c = fakeCtx(); A.drawGhostHand(c, 110, t, o); assert.strictEqual(c._save, 0); checks++; }
  A.clearCache();
}

run(false);
run(true);
console.log('dig_art.test.js: OK (' + checks + ' draw checks, with and without Path2D)');
