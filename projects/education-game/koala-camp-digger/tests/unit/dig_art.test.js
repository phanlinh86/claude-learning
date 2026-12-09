// Lala's Little Digger — KD.DigArt smoke test: loads game/js/dig_art.js in a node vm sandbox (no DOM) with a fake recording 2D
// context, checks every API exists and draws without throwing for every kind / shape / animal / colour / dig value, both
// without Path2D (paths rebuilt on the ctx) and with a fake Path2D (cached paths).
// Usage: node tests/unit/dig_art.test.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const SRC = fs.readFileSync(path.join(__dirname, '..', '..', 'game', 'js', 'dig_art.js'), 'utf8');

const COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
const SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'diamond', 'oval'];
const ANIMALS = ['bear', 'deer', 'fox', 'rabbit', 'owl', 'hedgehog', 'raccoon', 'beaver'];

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
  return sb.KD;
}

let checks = 0;
function run(withPath2D) {
  const KD = load(withPath2D), A = KD.DigArt;
  assert.ok(A, 'KD.DigArt exists');
  for (const f of ['drawThing', 'thingBox', 'drawMound', 'drawHoleBack', 'drawShovel', 'drawSandBit', 'drawShelf', 'drawIcon', 'drawGhostHand',
    'moundGeom', 'moundSurface', 'clipBuried', 'pal', 'clearCache', 'drawPaw', 'drawSnowBit', 'drawAurora', 'drawFountain', 'carpetY', 'carpetGeom', 'drawWhirlwind', 'drawCarpet',
    'drawDigger', 'drawBucketLip', 'diggerArm', 'diggerRest', 'drawBunting', 'ropeY', 'swingOf']) assert.strictEqual(typeof A[f], 'function', f + ' is a function');
  for (const c of COLORS) { const p = A.pal(c); assert.ok(p && /^#[0-9A-F]{6}$/i.test(p.base) && p.dark && p.light, 'pal ' + c); }
  assert.strictEqual(A.PALETTE.red.base, '#E84A4A'); assert.strictEqual(A.PALETTE.pink.light, '#FFCCE2');
  // DESIGN §3 colours
  assert.strictEqual(A.SAND.base, '#E9D8B4'); assert.strictEqual(A.SAND.shade, '#CDB68A'); assert.strictEqual(A.SAND.line, '#9C845C'); assert.strictEqual(A.SAND.hi, '#F7EEDA');
  assert.strictEqual(A.SAND.hole, '#B9976A'); assert.strictEqual(A.SAND.holeDeep, '#7E6244'); assert.strictEqual(A.SAND.bit, '#E2CCA0');
  assert.strictEqual(A.SAND_N.base, '#A9A6BE'); assert.strictEqual(A.SAND_N.line, '#635F80'); assert.strictEqual(A.SAND_N.hi, '#DCD8EC');
  assert.strictEqual(A.SNOW, A.SAND, 'SNOW kept as an alias of SAND');
  assert.strictEqual(A.PLANT.lt, '#5F8A5A'); assert.strictEqual(A.PLANT.dk, '#3F6B45'); assert.strictEqual(A.PLANT.trunk, '#8A6143'); assert.strictEqual(A.PLANT.cap, '#F1E2C8');
  assert.strictEqual(A.CONE.base, '#9B6B43'); assert.strictEqual(A.WOOD.base, '#E2BF8A'); assert.strictEqual(A.WOOD.teal, '#6E9A9A'); assert.strictEqual(A.WOOD.wheel, '#5B4030');
  assert.deepStrictEqual(Array.from(A.FLAGS), ['#F1E3C6', '#7FA3A3', '#C9A1A1', '#D9C9A3']);
  assert.deepStrictEqual(Array.from(A.KINDS), ['mug', 'badge', 'cone', 'toy', 'sign']);
  assert.deepStrictEqual(Array.from(A.ANIMALS).sort(), ANIMALS.slice().sort()); assert.deepStrictEqual(Array.from(A.SHAPES).sort(), SHAPES.slice().sort());
  // no answer colour is used as a scene / digger / plant colour
  const ANSWER = new Set(); for (const c of COLORS) for (const t of ['base', 'dark', 'light']) ANSWER.add(A.PALETTE[c][t].toUpperCase());
  for (const tbl of [A.SAND, A.SAND_N, A.PLANT, A.CONE, A.WOOD, A.SIGN]) for (const v of Object.values(tbl)) assert.ok(!ANSWER.has(String(v).toUpperCase()), 'not an answer colour: ' + v);

  const things = [];
  for (const c of COLORS) things.push({ kind: 'mug', color: c });
  for (const s of SHAPES) { things.push({ kind: 'badge', shape: s }); for (const c of COLORS) things.push({ kind: 'badge', shape: s, color: c }); }
  for (const a of ANIMALS) things.push({ kind: 'toy', animal: a });
  things.push({ kind: 'cone' }, { kind: 'mug' }, { kind: 'mug', color: '#123456' }, { kind: 'toy', animal: 'unicorn' }, { kind: 'badge', shape: 'blob' }, { kind: 'mystery' });
  // old kind names still draw (bucket/hat → mug, tile/gem → badge, shell/fish → cone, tablet → sign; desert animals → forest)
  things.push({ kind: 'bucket', color: 'red' }, { kind: 'hat', color: 'red' }, { kind: 'tile', shape: 'star', color: 'blue' }, { kind: 'gem', shape: 'star', color: 'blue' },
    { kind: 'shell' }, { kind: 'fish' }, { kind: 'tablet', text: 'A' });
  for (const a of ['camel', 'tortoise', 'lizard', 'cat', 'goat']) things.push({ kind: 'toy', animal: a });
  things.push({ kind: 'egg', color: 'red' }, { kind: 'dino', color: 'green' }, { kind: 'stone', shape: 'star' });
  for (const t of ['A', 'b', 'Đ', '7', '12', '2+3', '']) things.push({ kind: 'sign', text: t });
  things.push({ kind: 'sign', n: 9 });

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
  const box = s => A.thingBox({ kind: 'badge', shape: s }, 100);
  assert.ok(box('rect').w / box('rect').h >= 1.45, 'rect clearly wider than tall');
  assert.ok(box('oval').h / box('oval').w >= 1.3, 'oval taller than wide');
  const mb = A.thingBox({ kind: 'mug', color: 'red' }, 100);
  assert.ok(Math.abs(mb.w - 90) < 0.01 && Math.abs(mb.h - 100) < 0.01, 'mug ≈ 0.9 size wide, size tall');
  assert.deepStrictEqual(A.thingBox({ kind: 'bucket' }, 100), mb, 'bucket is an alias of mug');
  assert.deepStrictEqual(A.thingBox({ kind: 'tablet' }, 100), A.thingBox({ kind: 'sign' }, 100), 'tablet is an alias of sign');
  for (const k of ['cone', 'sign']) { const b = A.thingBox({ kind: k }, 110); assert.ok(b.w > 40 && b.w < 110 && Math.abs(b.h - 110) < 0.01, k + ' box'); }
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

  // drawShovel is a harmless no-op now
  { const c = fakeCtx(); A.drawShovel(c, 0.2, 150, { t: 1, sand: 1 }); A.drawShovel(c); assert.strictEqual(Object.keys(c._calls).length, 0, 'drawShovel draws nothing'); }

  // ---- the digger: many poses (incl. unreachable targets, face −1, NaN) draw cleanly; arm geometry
  const S = 120, poses = [];
  for (const face of [1, -1, 0, NaN]) for (const rx of [-1.6, -0.5, 0, 0.4, 0.8, 1.2, 3]) for (const ry of [-2.2, -1.2, -0.5, 0, 0.3, 1.5]) for (const curl of [0, 0.5, 1]) {
    poses.push({ size: S, face, reachX: rx * S * (face < 0 ? -1 : 1), reachY: ry * S, curl, load: curl, tilt: 0, bounce: 0, wheel: rx * 3 });
  }
  poses.push({ size: S, wheelie: 1, tilt: 0.2, bounce: 6, honk: 1 }, { size: S, wheelie: 0.5, face: -1 }, { size: S, tilt: -0.6, bounce: -4 }, { size: 40 }, { size: 400, load: 1, curl: 1 },
    { size: NaN, reachX: NaN, reachY: NaN, curl: NaN, tilt: NaN, bounce: NaN, wheel: NaN, wheelie: NaN }, {}, { size: 0 }, { size: -5 }, { size: S, tilt: 99, wheelie: 9 });
  for (const d of poses) for (const o of [undefined, {}, { night: 1, t: 2.5, honk: 1 }, { alpha: 0.5, night: 0.4, honk: 0.3 }]) {
    const c = fakeCtx(); A.drawDigger(c, d, o); assert.strictEqual(c._save, 0, 'digger save/restore ' + JSON.stringify(d)); checks++;
    const arm = A.diggerArm(d);
    for (const k of ['pivot', 'elbow', 'wrist', 'tip', 'seat']) assert.ok(Number.isFinite(arm[k].x) && Number.isFinite(arm[k].y), 'finite ' + k + ' ' + JSON.stringify(d));
  }
  { const c = fakeCtx(); A.drawDigger(c, { size: S }, { alpha: 0 }); assert.ok(!c._calls.fill, 'alpha 0 draws nothing'); }
  for (const d of poses.slice(0, 60).concat([null, {}, { size: NaN, face: -1 }])) for (const o of [undefined, { night: 1, alpha: 0.5 }]) { const c = fakeCtx(); A.drawBucketLip(c, d, o); assert.strictEqual(c._save, 0, 'bucket lip'); checks++; }
  A.drawDigger(fakeCtx(), null); A.drawDigger(fakeCtx(), undefined, {});
  const L1 = A.DIGGER.boom * S, L2 = A.DIGGER.stick * S;
  let reached = 0;
  for (const face of [1, -1]) for (const tilt of [0, 0.15, -0.1]) for (const wl of [0, 1]) for (let rx = -1.2; rx <= 1.6; rx += 0.2) for (let ry = -2; ry <= 0.4; ry += 0.2) for (const curl of [0, 0.4, 1]) {
    const d = { size: S, face, tilt, wheelie: wl, bounce: 3, reachX: rx * S * face, reachY: ry * S, curl };
    const a = A.diggerArm(d);
    // links keep their lengths
    assert.ok(Math.abs(Math.hypot(a.elbow.x - a.pivot.x, a.elbow.y - a.pivot.y) - L1) < 1e-6, 'boom length');
    assert.ok(Math.abs(Math.hypot(a.wrist.x - a.elbow.x, a.wrist.y - a.elbow.y) - L2) < 1e-6, 'stick length');
    assert.ok(Math.abs(Math.hypot(a.tip.x - a.wrist.x, a.tip.y - a.wrist.y) - A.DIGGER.bucket * S) < 1e-6, 'bucket length');
    if (a.reach) { reached++; assert.ok(Math.hypot(a.tip.x - d.reachX, a.tip.y - d.reachY) < 1, 'tip reaches a reachable target within 1 px'); }
    // the seat is on the roof, above the body, and the right side for face −1
    assert.ok(a.seat.y < -0.9 * S, 'seat above the body ' + a.seat.y);
    if (!tilt && !wl) assert.ok(Math.sign(a.pivot.x) === face, 'pivot on the arm side');
    checks++;
  }
  assert.ok(reached > 400, 'most targets in range are reached (' + reached + ')');
  // a target clearly in front is reached; a far one is not, and the tip then lies towards it at full stretch
  { const a = A.diggerArm({ size: 100, reachX: 75, reachY: -10, curl: 0 }); assert.ok(a.reach && Math.hypot(a.tip.x - 75, a.tip.y + 10) < 1); }
  { const a = A.diggerArm({ size: 100, face: -1, reachX: -75, reachY: -10, curl: 0 }); assert.ok(a.reach && Math.hypot(a.tip.x + 75, a.tip.y + 10) < 1, 'face −1 mirrors'); }
  { const a = A.diggerArm({ size: 100, reachX: 900, reachY: -50 }); assert.ok(!a.reach && a.tip.x > 100 && a.tip.x < 200, 'unreachable → stretched towards it'); }
  // the arm is continuous: tiny target moves → tiny elbow moves (no flips) along a swing from front-low over the top to behind
  { let prev = null; for (let s = 0; s <= 1; s += 0.005) {
    const an = 0.45 - 2.9 * s, a = A.diggerArm({ size: 100, reachX: 12 + Math.cos(an) * 88, reachY: -80 + Math.sin(an) * 88, curl: s });
    if (prev) assert.ok(Math.hypot(a.elbow.x - prev.x, a.elbow.y - prev.y) < 6, 'continuous elbow at s=' + s.toFixed(3));
    prev = a.elbow;
  } }
  // seat and pivot follow bounce and wheelie (nose up → the pivot rises)
  { const a0 = A.diggerArm({ size: 100 }), a1 = A.diggerArm({ size: 100, bounce: 8 }), a2 = A.diggerArm({ size: 100, wheelie: 1 });
    assert.ok(Math.abs(a1.seat.y - (a0.seat.y - 8)) < 1e-9, 'bounce lifts the seat'); assert.ok(a2.pivot.y < a0.pivot.y - 10, 'wheelie lifts the nose'); }
  const rest = A.diggerRest(100, 1), restA = A.diggerArm(Object.assign({ size: 100 }, rest));
  assert.ok(restA.reach, 'rest pose reachable'); assert.ok(A.diggerRest(100, -1).reachX < 0, 'rest mirrors');
  assert.ok(Math.abs(A.DIGGER.boom - 0.62) < 1e-9 && Math.abs(A.DIGGER.stick - 0.55) < 1e-9, 'DESIGN arm lengths');

  // fountain = ta-da sparkle ring
  for (const h of [0, 3, 6, 30, 60, 160, 400]) for (const t of [0, 0.4, 3.7]) for (const o of [undefined, {}, { alpha: 0.5, night: 1 }]) {
    const c = fakeCtx(); A.drawFountain(c, h, t, o); assert.strictEqual(c._save, 0, 'fountain ' + h); checks++;
  }
  A.drawFountain(fakeCtx(), -5, NaN, { alpha: 0 });
  assert.strictEqual(A.fountainW(200), 70); assert.strictEqual(A.fountainW(20), 26);
  for (const r of [0, 3, 12]) A.drawSandBit(fakeCtx(), r, 1, { night: 1, alpha: 0.5, seed: 0.2 });

  // ---- bunting
  const shelf = { x: 24, y: 152, w: 900, h: 92, size: 64, slots: [] };
  for (let i = 0; i < 12; i++) shelf.slots.push({ x: 100 + i * 76, y: 214 });
  for (const o of [{}, { night: 1, slots: true }, { t: 3.3, n: 4 }, { t: 12, n: 12, ripple: 1, night: 1, alpha: 0.6, glow: 1 }, { n: 40, alpha: 0 }, { slots: false }]) {
    const c = fakeCtx(); A.drawShelf(c, shelf, o); assert.strictEqual(c._save, 0, 'bunting ' + JSON.stringify(o)); checks++;
  }
  A.drawShelf(fakeCtx(), null); A.drawShelf(fakeCtx(), { x: 0, y: 0, w: 0, h: 0 }); A.drawShelf(fakeCtx(), { x: 10, y: 10, w: 300, h: 112 }, { t: 1 });
  // carpetY = sag + sway: idle sway ≈ 3 px, ripple ≈ 14 px on top of the sag; the sag averages ≈ 0 over the slots
  const cg = A.carpetGeom(shelf);
  let idle = 0, big = 0;
  for (let t = 0; t < 6; t += 0.25) for (let x = 24; x <= 924; x += 15) {
    const base = A.carpetY(shelf, x, { t: 0.0001, ripple: 0 }) - 3 * 0, a = A.carpetY(shelf, x, { t }), b = A.carpetY(shelf, x, { t, ripple: 1 });
    assert.ok(Number.isFinite(a) && Number.isFinite(b));
    const u = (x - 24) / 900, sag = cg.sag * (Math.sin(Math.PI * u) - 0.5);
    idle = Math.max(idle, Math.abs(a - sag)); big = Math.max(big, Math.abs(b - sag)); void base;
  }
  assert.ok(idle > 2.5 && idle <= 3.2, 'idle sway ≈ 3 px (' + idle + ')'); assert.ok(big > 13 && big <= 17.5, 'ripple swing ≈ 14 px (' + big + ')');
  assert.strictEqual(A.carpetY(shelf, 300, { t: 2 }), A.carpetY(shelf, 300, { t: 2 }));
  assert.strictEqual(A.carpetY(null, 3), 0);
  const avg = shelf.slots.reduce((s, q) => s + A.carpetY(shelf, q.x, { t: 0 }), 0) / shelf.slots.length;
  assert.ok(Math.abs(avg) < 4, 'finds hang around the slot line on average (' + avg + ')');
  assert.ok(cg.y < 214 - 64 && cg.y > 152 - 20, 'rope rest line = slot line − size − peg, near the box top (' + cg.y + ')');
  assert.ok(cg.x0 >= 24 && cg.x1 <= 924, 'rope ends inside the box');
  for (const q of shelf.slots) { const ry = A.ropeY(shelf, q.x, { t: 1 }); assert.ok(Math.abs(ry + 64 + cg.peg - (q.y + A.carpetY(shelf, q.x, { t: 1 }))) < 1e-9, 'a find hangs right under the rope'); }
  for (const x of [24, 300, 924]) { const s = A.swingOf(shelf, x, { t: 3, ripple: 1 }); assert.ok(Number.isFinite(s) && Math.abs(s) <= 0.35); }

  const icons = [{ kind: 'blob', color: 'red' }, { kind: 'cone' }, { kind: 'number', n: 7 }, { kind: 'letter', text: 'Ă' }, { kind: 'sign', text: 'K' }, { kind: 'nope' }, { kind: 'egg', color: 'red' },
    { kind: 'bucket', color: 'red' }, { kind: 'tile', shape: 'star', color: 'red' }, { kind: 'shell' }, { kind: 'tablet', text: 'K' }, { kind: 'blob' }];
  for (const c of COLORS) icons.push({ kind: 'mug', color: c }, { kind: 'blob', color: c }, { kind: 'size', size: 'big', of: 'mug', color: c });
  for (const s of SHAPES) for (const c of COLORS) icons.push({ kind: 'badge', shape: s, color: c });
  for (const a of ANIMALS) icons.push({ kind: 'toy', animal: a }, { kind: 'size', size: 'small', of: 'toy', animal: a });
  for (let n = 0; n <= 12; n++) icons.push({ kind: 'dots', n });
  for (const sz of ['big', 'small']) for (const of of ['cone', 'mug', 'badge', 'shell', 'bucket', undefined]) icons.push({ kind: 'size', size: sz, of });
  for (const t of icons) { const c = fakeCtx(); A.drawIcon(c, t, 120); assert.strictEqual(c._save, 0, 'icon ' + JSON.stringify(t)); checks++; }
  A.drawIcon(fakeCtx(), null, 100);

  for (const t of [0, 0.1, 0.5, 0.9, 1.3, -0.2]) for (const o of [undefined, {}, { rub: true }]) { const c = fakeCtx(); A.drawGhostHand(c, 110, t, o); assert.strictEqual(c._save, 0); checks++; }
  A.clearCache();
}

run(false);
run(true);
console.log('dig_art.test.js: OK (' + checks + ' draw checks, with and without Path2D)');
