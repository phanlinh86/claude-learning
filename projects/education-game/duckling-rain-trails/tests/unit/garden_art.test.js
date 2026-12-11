// Bibi's Rain Trails — RT.GardenArt unit test (node, headless): the API exists, loads without a DOM, and every function
// (bed in every mood, guide in every state, water, sprouts, flowers in every colour, buds, ponds for every shape, all 8
// animals, planter, drop, every Talk icon, ghost hand) draws on a mock 2D context without throwing and without a NaN /
// Infinity argument. Run twice: without Path2D (paths rebuilt on the context) and with a fake Path2D (the cached branch).
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');

let pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n       ') : e)); }
}
function assert(c, m) { if (!c) throw new Error(m || 'assertion failed'); }
function checkArgs(name, args) {
  for (const a of args) if (typeof a === 'number' && !isFinite(a)) throw new Error(name + '(' + args.join(', ') + ') got a non-finite number');
}
/** A recording mock CanvasRenderingContext2D. */
function mockCtx() {
  const calls = { n: 0, byName: {}, fills: [] };
  const grad = () => ({ addColorStop(o, c) { checkArgs('addColorStop', [o]); if (/NaN|undefined/.test(String(c))) throw new Error('bad colour ' + c); } });
  const target = {
    calls, globalAlpha: 1, lineWidth: 1, lineDashOffset: 0, shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0,
    createLinearGradient(...a) { checkArgs('createLinearGradient', a); return grad(); },
    createRadialGradient(...a) { checkArgs('createRadialGradient', a); return grad(); },
    measureText(t) { return { width: String(t).length * 0.6 * 100 }; },
    setLineDash(a) { (a || []).forEach((v) => checkArgs('setLineDash', [v])); }, getLineDash() { return []; }
  };
  return new Proxy(target, {
    get(t, k) {
      if (k in t) return t[k];
      if (typeof k === 'symbol') return undefined;
      return (...a) => {
        checkArgs(String(k), a); calls.n++; calls.byName[k] = (calls.byName[k] || 0) + 1;
        if (k === 'arc') (calls.arcR = calls.arcR || []).push(a[2]);
        if (k === 'fill') calls.fills.push(t.fillStyle);
      };
    },
    set(t, k, v) {
      if (typeof v === 'number' && !isFinite(v)) throw new Error('set ' + String(k) + ' = ' + v);
      if (typeof v === 'string' && /NaN|undefined|null/.test(v)) throw new Error('set ' + String(k) + ' = ' + v);
      t[k] = v; return true;
    }
  });
}
class FakePath2D { constructor() { this.ops = 0; } }
['moveTo', 'lineTo', 'arc', 'arcTo', 'ellipse', 'bezierCurveTo', 'quadraticCurveTo', 'closePath', 'rect'].forEach((m) => {
  FakePath2D.prototype[m] = function (...a) { checkArgs('Path2D.' + m, a); this.ops++; };
});

function load(withPath2D, files) {
  const sandbox = { console, Math, Date, JSON };
  sandbox.window = sandbox;
  if (withPath2D) sandbox.Path2D = FakePath2D;
  vm.createContext(sandbox);
  for (const f of files) {
    const p = path.join(__dirname, '..', '..', 'game', 'js', f);
    vm.runInContext(fs.readFileSync(p, 'utf8'), sandbox, { filename: f });
  }
  return sandbox.RT;
}
function line(x0, y0, x1, y1, step) { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / (step || 4))), o = []; for (let i = 0; i <= n; i++) o.push([x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n]); return o; }

function run(withPath2D) {
  console.log('garden_art — ' + (withPath2D ? 'with a fake Path2D' : 'no Path2D'));
  // garden_art alone must load and work (no RT.Trace, no RT.PALETTE)
  const RT0 = load(withPath2D, ['garden_art.js']);
  test('loads alone (no DOM, no trace.js) and draws a shape icon with the fallback outline', () => {
    assert(RT0.GardenArt, 'RT.GardenArt missing');
    RT0.GardenArt.drawIcon(mockCtx(), { kind: 'shape', shape: 'star', color: 'red' }, 100);
  });
  const RT = load(withPath2D, ['rng.js', 'trace.js', 'garden_art.js']);
  const A = RT.GardenArt, T = RT.Trace;

  test('API exists', () => {
    ['drawBed', 'drawGuide', 'drawWater', 'drawSprout', 'drawFlower', 'drawBud', 'drawPond', 'drawAnimal', 'drawPlanter', 'drawDrop', 'drawIcon', 'drawGhostHand', 'pal', 'hexOf', 'shapeOutline', 'arcLengths', 'clearCache']
      .forEach((f) => assert(typeof A[f] === 'function', f + ' missing'));
  });
  test('every animal / colour / shape / mood exists', () => {
    assert(JSON.stringify(A.ANIMALS.slice().sort()) === JSON.stringify(['bee', 'bird', 'cat', 'dog', 'frog', 'mouse', 'rabbit', 'snail']), 'animals ' + A.ANIMALS);
    assert(JSON.stringify(A.COLORS) === JSON.stringify(['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink']), 'colours');
    assert(JSON.stringify(A.MOODS) === JSON.stringify(['morning', 'noon', 'sunset', 'night']), 'moods');
    A.SHAPES.forEach((s) => assert(A.shapeOutline(s).length > 10, 'shape ' + s));
    A.ANIMALS.forEach((a) => assert(A.ANIMAL_COLORS[a], 'colours of ' + a));
  });
  test('palette: exact DESIGN §3 hex, keys + hex + water + unknown', () => {
    const want = { red: ['#E84A4A', '#A8282E', '#F7A0A0'], blue: ['#3C8DE8', '#1F5BA8', '#A6CCF5'], yellow: ['#FFD23F', '#C99A12', '#FFEB9C'], green: ['#4CC26B', '#2A8343', '#A8E6B8'],
      orange: ['#FF9A2E', '#C4650C', '#FFCB8E'], purple: ['#8E44AD', '#6840A8', '#D2BDF3'], pink: ['#FF8FC0', '#C9558A', '#FFCCE2'] };
    for (const k in want) { const p = A.pal(k); assert(p.base === want[k][0] && p.dark === want[k][1] && p.light === want[k][2], k); assert(A.pal(want[k][0]).dark === want[k][1], k + ' by hex'); }
    assert(A.pal(null) === null && A.pal('nope') === null && A.pal('#102030').dark, 'edge cases');
    assert(A.pal('water').base === '#4FB3E8' && A.pal('#4FB3E8').dark === '#2A7DB8', 'water');
    assert(A.hexOf('green') === '#4CC26B' && A.hexOf(null) === null, 'hexOf');
  });
  test('palette follows RT.PALETTE when the game defines it', () => {
    RT.PALETTE = { red: { base: '#E84A4A', dark: '#A8282E', light: '#F7A0A0' }, teal: { base: '#22AAAA' } };
    assert(A.pal('teal').base === '#22AAAA' && A.pal('teal').dark, 'RT.PALETTE key'); assert(A.pal('blue').base === '#3C8DE8', 'fallback');
    delete RT.PALETTE;
  });
  test('art colours are never an answer colour (animals, soil, wood, planter, water)', () => {
    const answers = A.COLORS.map((c) => A.pal(c).base.toUpperCase());
    const mine = [A.WATER.base, A.SOIL.base, A.WOOD.base, A.PLANTER.base];
    A.ANIMALS.forEach((a) => Object.values(A.ANIMAL_COLORS[a]).forEach((h) => mine.push(h)));
    mine.forEach((h) => assert(answers.indexOf(h.toUpperCase()) < 0, h));
  });
  test('bed: every mood, night flag, glow, small / degenerate boxes', () => {
    for (const mood of A.MOODS.concat(['bogus', undefined])) {
      const c = mockCtx(); A.drawBed(c, { x: 100, y: 80, w: 600 * 1.2, h: 400 * 1.2, s: 1.2 }, { mood, glow: 0.7, time: 2 }); assert(c.calls.n > 40, mood);
    }
    const c = mockCtx();
    A.drawBed(c, { x: 0, y: 0, w: 300, h: 200 }, { night: true }); A.drawBed(c, { x: 0, y: 0, w: 60, h: 40 }, { frame: 30 });
    A.drawBed(c, null); A.drawBed(c, { x: 0, y: 0, w: 0, h: 0 }); A.drawBed(c, { x: NaN, y: 0, w: 100, h: 100 }, { glow: NaN });
  });
  test('guide: wave / shapes / numerals / letters / roads in every state and option', () => {
    const specs = [{ kind: 'stroke', id: 'wave', cx: 260, cy: 200, w: 400, h: 70 }, { kind: 'stroke', id: 'zigzag' }, { kind: 'stroke', id: 'line' }, { kind: 'stroke', id: 'loop' },
      { kind: 'road', from: { x: 60, y: 220 }, to: { x: 470, y: 200 }, bumps: 2 }];
    A.SHAPES.forEach((s) => specs.push({ kind: 'shape', shape: s, cx: 300, cy: 200, size: 250 }));
    ['1', '3', '4', '5', '10', 'A', 'B', 'E', 'g'].forEach((t) => specs.push({ kind: 'glyph', text: t, cx: 300, cy: 200, h: 250 }));
    for (const spec of specs) {
      const p = T.path(spec);
      for (const frac of [0, 0.3, 0.7, 1]) {
        const st = T.start(p);
        T.advance(p, st, p.len * frac);
        for (const opt of [{}, { hex: 'yellow', pulse: 0.4, glow: 1, alpha: 0.8, dim: 1, time: 1 }, { hex: '#123456', dark: 'red', start: false }, { hex: null, screenScale: 0.4 }]) {
          const c = mockCtx(); A.drawGuide(c, p, st, opt);
          if (!st.complete) assert(c.calls.n > 5, 'nothing drawn for ' + JSON.stringify(spec) + ' ' + frac);
        }
        A.drawGuide(mockCtx(), p, p.len * frac, {});   // number form
      }
    }
    const c = mockCtx();
    A.drawGuide(c, { strokes: [{ pts: [[300, 200]] }] }, 0, {}); A.drawGuide(c, { strokes: [] }, 0); A.drawGuide(c, null, 0); A.drawGuide(c, T.path(specs[0]), { complete: true });
  });
  test('guide keeps on-screen minimum sizes on a small bed (drops ≥ 11 CSS px, start ≥ 40 CSS px across)', () => {
    const p = T.path({ kind: 'stroke', id: 'line', cx: 300, cy: 200, w: 400, h: 10 });
    for (const sc of [0.4, 0.6, 1, 1.6]) {
      const c = mockCtx(); c.getTransform = () => ({ a: sc * 2, b: 0, c: 0, d: sc * 2, e: 0, f: 0 });
      A.drawGuide(c, p, T.start(p), { pulse: 0, dpr: 2 });
      const R = c.calls.arcR.filter((r) => r > 0);
      assert(R.some((r) => r * sc >= 20 - 1e-6), 'start too small at ' + sc);
      assert(R.some((r) => r * sc >= 5.5 && r * sc < 15), 'drops too small at ' + sc);
    }
  });
  test('water: polyline, list of polylines, 1 point, colours, 3000 points fast', () => {
    const c = mockCtx();
    A.drawWater(c, [[10, 10]], 20); A.drawWater(c, [[10, 10], [20, 10]], 20, { hex: 'green', wet: 1, time: 3 });
    A.drawWater(c, [line(0, 0, 100, 0), [], line(0, 50, 100, 80)], 20, { hex: 'yellow', alpha: 0.5 });
    A.drawWater(c, [], 20); A.drawWater(c, null, 20); A.drawWater(c, [[NaN, 2], [3, 4]], NaN);
    A.COLORS.concat([null, '#ABCDEF']).forEach((h) => A.drawWater(c, line(0, 0, 50, 50), 20, { hex: h }));
    const big = []; for (let i = 0; i < 3000; i++) big.push([100 + (i % 400), 100 + Math.sin(i / 20) * 50]);
    const t0 = Date.now(); for (let k = 0; k < 20; k++) A.drawWater(mockCtx(), big, 20, { wet: 0.5 });
    assert(Date.now() - t0 < 2000, 'water too slow');
  });
  test('sprouts, flowers (every colour × open), buds, drop, planter, ghost hand', () => {
    const c = mockCtx();
    [0, 0.1, 0.5, 1, 1.2, NaN, -1].forEach((g) => { A.drawSprout(c, 30, g); A.drawSprout(c, 30, g, { rot: 0.3, hex: 'pink' }); });
    for (const col of A.COLORS.concat(['#ABCDEF', null, 'bogus'])) for (const open of [0, 0.25, 0.5, 0.75, 1, 1.15]) {
      const k = mockCtx(); A.drawFlower(k, col, 64, { open, sway: 0.1, face: open > 0.9 }); assert(k.calls.n > 10, 'flower ' + col + ' ' + open);
      A.drawBud(k, col, 60, open, { face: true }); A.drawFlower(k, col, 40, { noStem: true, leaf: false, alpha: 0.5 });
    }
    // the answer colour really is the petal fill
    A.COLORS.forEach((col) => { const k = mockCtx(); A.drawFlower(k, col, 64, { open: 1 }); assert(k.calls.fills.indexOf(A.pal(col).base) >= 0, 'petals of ' + col); });
    A.drawFlower(c, 'red', 0); A.drawFlower(c, 'red', NaN, { open: NaN });
    [{}, { glow: 1 }, { squash: 0.8, hex: 'yellow' }, { squash: NaN, glow: NaN }].forEach((o) => A.drawDrop(c, 44, o));
    const b = { x: 20, y: 40, w: 400, h: 90, size: 56, slots: [] }; for (let i = 0; i < 8; i++) b.slots.push({ x: 40 + i * 50, y: 80 });
    A.drawPlanter(c, b, {}); A.drawPlanter(c, b, { night: true }); A.drawPlanter(c, { x: 0, y: 0, w: 100, h: 30 }); A.drawPlanter(c, null); A.drawPlanter(c, { x: 0, y: 0, w: 0, h: 0 });
    [0, 0.5, 1, NaN].forEach((p) => A.drawGhostHand(c, 90, p));
    assert(c.calls.n > 100);
  });
  test('ponds: every shape outline (RT.Trace.SHAPE_UNIT) at fill 0 / .5 / 1, degenerate input', () => {
    for (const s of A.SHAPES) for (const f of [0, 0.5, 1, 2, NaN]) {
      const p = T.path({ kind: 'shape', shape: s, cx: 300, cy: 200, size: 250 });
      const c = mockCtx(); A.drawPond(c, p.strokes[0].pts, f, { time: 1.5, alpha: 0.9 }); assert(c.calls.n > 2, s);
    }
    const c = mockCtx(); A.drawPond(c, [[0, 0], [1, 1]], 1); A.drawPond(c, null, 1); A.drawPond(c, [[0, 0], [0, 0], [0, 0]], 1);
  });
  test('all 8 animals draw normal / happy / hop / look at 90, 270, 30 px; unknown animal is a no-op', () => {
    for (const a of A.ANIMALS) for (const size of [90, 270, 30]) for (const o of [{}, { happy: true, time: 1.2 }, { hop: 20, look: -1 }, { hop: NaN, look: 7, alpha: 0.5 }]) {
      const c = mockCtx(); A.drawAnimal(c, a, size, o); assert(c.calls.n > 30, a + ' drew too little');
    }
    const c = mockCtx(); A.drawAnimal(c, 'unicorn', 90); A.drawAnimal(c, 'frog', 0); A.drawAnimal(c, 'frog', NaN); assert(c.calls.n === 0, 'unknown animal drew');
  });
  test('Talk icons: every thing kind (bakery format + garden kinds)', () => {
    const things = [{ kind: 'color', color: 'red' }, { kind: 'blob', color: 'pink' }, { kind: 'blob' }, { kind: 'flower', color: 'blue' }, { kind: 'drop', color: 'yellow' },
      { kind: 'shape', shape: 'star', color: 'blue' }, { kind: 'shape', shape: 'heart' }, { kind: 'shape', shape: 'bogus' },
      { kind: 'size', size: 'big' }, { kind: 'size', size: 'small', shape: 'circle' }, { kind: 'size', size: 'small', animal: 'rabbit' },
      { kind: 'number', n: 9 }, { kind: 'number', n: 12 }, { kind: 'number', value: 3 }, { kind: 'letter', text: 'Q' }, { kind: 'letter', letter: 'ư' },
      { kind: 'flowers', n: 0 }, { kind: 'flowers', n: 4 }, { kind: 'flowers', n: 10, color: 'purple' }, { kind: 'flowers', n: 25 }, { kind: 'dots', n: 5 },
      { kind: 'sum', a: 2, b: 3 }, { kind: 'sum', a: 8, b: 7 }, { kind: 'sum', a: 9, b: 4, op: '-' },
      { kind: 'word', word: 'cat' }, { kind: 'word', word: 'apple' }, { kind: 'word', word: 'ếch', animal: 'frog' }, { kind: 'zzz' }, null, 42];
    A.ANIMALS.forEach((a) => things.push({ kind: 'animal', animal: a }));
    things.forEach((t) => { const c = mockCtx(); A.drawIcon(c, t, 100); if (t && t.kind && t.kind !== 'zzz' && !(t.kind === 'flowers' && !t.n)) assert(c.calls.n > 3, 'icon ' + JSON.stringify(t)); });
  });
  test('arcLengths + clearCache', () => {
    const st = { pts: line(0, 0, 100, 0) }; const L = A.arcLengths(st);
    assert(Math.abs(L[L.length - 1] - 100) < 1e-6); A.clearCache();
  });
  test('a frame of a busy bed draws fast (3 guides + water + 40 sprouts + 3 animals + planter)', () => {
    const ps = [75, 200, 325].map((y) => T.path({ kind: 'stroke', id: 'wave', cx: 260, cy: y, w: 400, h: 60 }));
    const sts = ps.map((p) => { const s = T.start(p); T.advance(p, s, p.len * 0.4); return s; });
    const t0 = Date.now();
    for (let f = 0; f < 60; f++) {
      const c = mockCtx();
      A.drawBed(c, { x: 0, y: 0, w: 900, h: 600 }, { mood: 'noon', time: f / 60 });
      ps.forEach((p, i) => { A.drawWater(c, T.drawn(p, sts[i]), 20, { hex: 'red', time: f / 60 }); A.drawGuide(c, p, sts[i], { hex: 'red', time: f / 60 }); });
      for (let k = 0; k < 40; k++) A.drawSprout(c, 30, 1, { hex: k % 2 ? 'red' : null });
      A.ANIMALS.slice(0, 3).forEach((a) => A.drawAnimal(c, a, 90, { time: f / 60 }));
    }
    const ms = (Date.now() - t0) / 60;
    assert(ms < 25, 'frame too slow on the mock: ' + ms.toFixed(1) + ' ms');
  });
}

run(false);
run(true);
console.log(`\ngarden_art: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
