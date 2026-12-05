// Pudi's Peekaboo Bakery — unit test for PB.DrumArt (game/js/drum_art.js), plain node, no browser.
// A mock 2D context records every call; Path2D is stubbed. Checks: all public functions exist, every kind / option draws
// without throwing and actually draws, bodyBox ≤ size with cy < 0 (above the bottom-centre anchor), no NaN reaches the context, node-safe load.
// Run: node tests/unit/drum_art.test.js   (exit code 1 on any failure)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');

let fails = 0, passes = 0;
function ok(cond, msg) { if (cond) passes++; else { fails++; console.error('FAIL', msg); } }

const SRC = fs.readFileSync(path.join(__dirname, '..', '..', 'game', 'js', 'drum_art.js'), 'utf8');

function mockCtx() {
  const calls = [], bad = [];
  const grad = () => ({ addColorStop(o, c) { if (!(o >= 0 && o <= 1)) bad.push('stop ' + o); if (/NaN/.test(c)) bad.push('colour ' + c); } });
  const state = { globalAlpha: 1, lineWidth: 1, fillStyle: '#000', strokeStyle: '#000', font: '10px x', textAlign: 'left',
    textBaseline: 'alphabetic', lineJoin: 'miter', lineCap: 'butt', shadowColor: '', shadowBlur: 0, shadowOffsetY: 0 };
  const stack = [];
  const ctx = new Proxy(state, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'save') return () => { calls.push('save'); stack.push(Object.assign({}, t)); };
      if (k === 'restore') return () => { calls.push('restore'); const s = stack.pop(); if (!s) bad.push('restore without save'); else Object.assign(t, s); };
      if (k === 'createRadialGradient' || k === 'createLinearGradient') return (...a) => { if (a.some(v => !isFinite(v))) bad.push(k + ' NaN'); calls.push(k); return grad(); };
      if (k === 'measureText') return (s) => ({ width: String(s).length * 50 });
      if (k === 'setLineDash') return () => {};
      return (...a) => {
        calls.push(k);
        if (a.some(v => typeof v === 'number' && !isFinite(v))) bad.push(k + '(' + a.join(',') + ')');
        if ((k === 'arc' && a[2] < 0) || (k === 'ellipse' && (a[2] < 0 || a[3] < 0))) bad.push(k + ' negative radius ' + a.join(','));
      };
    },
    set(t, k, v) {
      if (typeof v === 'number' && !isFinite(v)) bad.push('set ' + String(k) + ' NaN');
      if (typeof v === 'string' && /NaN|undefined/.test(v)) bad.push('set ' + String(k) + ' ' + v);
      t[k] = v; return true;
    }
  });
  return { ctx, calls, bad, depth: () => stack.length };
}

function load(withPath2D) {
  const sb = { console, Math };
  sb.window = sb;
  if (withPath2D) sb.Path2D = function () { const p = this; ['moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo', 'arc', 'ellipse', 'closePath', 'rect'].forEach(m => { p[m] = () => {}; }); };
  vm.createContext(sb);
  vm.runInContext(SRC, sb, { filename: 'drum_art.js' });
  return sb.PB;
}

// node-safe load without window (plain global)
try {
  const sb = { console, Math }; sb.global = sb; vm.createContext(sb); vm.runInContext(SRC, sb);
  ok(sb.PB && sb.PB.DrumArt, 'loads with no window (global fallback)');
} catch (e) { ok(false, 'node-safe load threw: ' + e.message); }

for (const withP2D of [false, true]) {
  const PB = load(withP2D), A = PB && PB.DrumArt, tag = withP2D ? '[Path2D] ' : '[no Path2D] ';
  ok(!!A, tag + 'PB.DrumArt exists');
  if (!A) continue;
  ['drawDrum', 'bodyBox', 'eyeY', 'drawPot', 'drawCushion', 'potRimDrop', 'cushionDip', 'drawGarland', 'drawCymbal', 'drawCard', 'drawNote',
    'drawIcon', 'drawGhostHand', 'drawFirefly', 'pal', 'thingKey', 'clearCache', 'lanternRadius']
    .forEach(f => ok(typeof A[f] === 'function', tag + 'function ' + f));
  ok(A.PALETTE && A.PALETTE.red.base === '#E84A4A' && A.PALETTE.purple.light === '#D2BDF3', tag + 'palette exact hex');
  ok(A.BISCUIT.base === '#D9A86C' && A.BISCUIT.dark === '#9C6A38' && A.BISCUIT.light === '#F0CF9A', tag + 'biscuit hex');
  ok(A.CHIP.base === '#5A3420' && A.CHIP.dark === '#3A2014' && A.CHIP.light === '#8A5A3C', tag + 'chip hex');
  ok(A.OAK.base === '#B88A5E' && A.OAK.dark === '#7E5A3A' && A.OAK.light === '#D9B48A', tag + 'oak hex');
  ok(A.BRASS.base === '#D8B26A' && A.BELL_WOOD.base === '#8E5F3A' && A.CHERRY === '#D64545' && A.SLATE === '#5B6B85', tag + 'brass / bell wood / cherry / slate');
  ok(A.POTS.length === 4 && A.POTS[0].body.base === '#F4ECDD' && A.POTS[1].body.base === '#E3E9EE' && A.POTS[2].rim.base === '#E6D3B0' && A.POTS[3].body.base === '#E9DCC8', tag + 'pot colours');
  ok(A.POT.RY === 0.11 && A.POT.DEPTH === 0.62 && A.POT.SHELF_W === 1.2 && Math.abs(A.POT.BOTTOM - 0.83) < 1e-9, tag + 'pot geometry constants');
  // no pot / shelf / biscuit / bell colour is (close to) an answer colour
  const hex = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
  const dist = (a, b) => Math.hypot(...hex(a).map((v, i) => v - hex(b)[i]));
  const neutrals = [].concat(...A.POTS.map(p => [p.body.base, p.body.dark, p.rim.base, p.rim.dark, p.deco]), A.OAK.base, A.OAK.dark, A.OAK.light, A.BISCUIT.base, A.BRASS.base, A.BELL_WOOD.base);
  const answers = [].concat(...Object.values(A.PALETTE).map(c => [c.base, c.dark]));
  neutrals.forEach(n => ok(Math.min(...answers.map(a => dist(n, a))) > 60, tag + 'neutral ' + n + ' far from every answer colour'));
  ok(A.SHAPES.length === 8 && A.KINDS.join() === 'drum,shape,big,dots,animal,glyph', tag + 'shapes / kinds lists');
  ok(A.ANIMALS.join() === 'cow,duck,cat,pig,frog,sheep,hen,mouse', tag + 'farm animals list');
  ok(A.FACES.join() === 'idle,peek,boo,giggle,yay', tag + 'faces list');
  ok(A.pal('red').base === '#E84A4A' && A.pal('nope') === null, tag + 'pal lookup');

  const COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
  const things = [].concat(
    COLORS.map(c => ({ kind: 'drum', color: c })), [{ kind: 'drum' }, { kind: 'drum', color: 'weird' }, { kind: 'drum', color: 'red', big: true }],
    A.SHAPES.map((s, i) => ({ kind: 'shape', shape: s, color: COLORS[i % 7] })), [{ kind: 'shape', shape: 'blob' }],
    [{ kind: 'big' }, { kind: 'big', n: 3 }],
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map(n => ({ kind: 'dots', n })),
    A.ANIMALS.map(a => ({ kind: 'animal', animal: a })), [{ kind: 'animal', animal: 'dragon' }, { kind: 'animal' }],
    ['A', 'g', 'Đ', '7', '12', '', 'WWW'].map(t => ({ kind: 'glyph', text: t })), [{ kind: 'glyph', text: 'B', color: 'blue' }, { kind: 'glyph', n: 9 }],
    [{ kind: 'mystery' }]
  );
  const opts = [{}, { ring: 0.7 }, { ring: 1, skin: 1, skinPh: 1.6 }, { ring: 0.5, dull: 1 }, { glow: 1 }, { dim: 1 }, { count: 0 }, { count: 3 },
    { count: 99 }, { sq: 0.8 }, { sq: 1.2, skin: 0.5, skinPh: 4.7 }, { sing: 1 }, { sing: 0.4, ring: 0.3 },
    { night: 1, ring: 0.3, glow: 0.5 }, { pop: 0.4 }, { pop: 1.2 }, { pop: 0 }, { ring: NaN, glow: 'x', sq: NaN, skin: 'y', look: NaN, blink: 'z' }]
    .concat(A.FACES.map(f => ({ face: f })), [{ face: 'idle', blink: 0.5 }, { face: 'idle', blink: 1 }, { face: 'peek', look: -1 }, { face: 'peek', look: 5, blink: 0.9 },
      { face: 'nope' }, { face: 'yay', ring: 1 }, { face: 'giggle', skin: 1, skinPh: 2 }]);
  for (const t of things) {
    for (const size of [112, 336, 48]) {
      const b = A.bodyBox(t, size);
      ok(b.w > 0 && b.h > 0 && b.w <= size + 1e-9 && b.h <= size + 1e-9, tag + 'bodyBox ≤ size ' + JSON.stringify(t) + ' ' + size + ' → ' + JSON.stringify(b));
      ok(b.cy < 0 && -b.cy < b.h, tag + 'bodyBox cy above the anchor, inside the box ' + JSON.stringify(t));
      const e = A.eyeY(t, size); ok(e < 0 && -e < b.h, tag + 'eyeY inside the body ' + JSON.stringify(t));
    }
    for (const o of opts) {
      const m = mockCtx();
      try { A.drawDrum(m.ctx, t, 112, o); } catch (e) { ok(false, tag + 'drawDrum threw ' + JSON.stringify(t) + ' ' + JSON.stringify(o) + ': ' + e.stack); continue; }
      ok(m.bad.length === 0, tag + 'clean calls ' + JSON.stringify(t) + ' ' + JSON.stringify(o) + ' ' + m.bad.slice(0, 3).join(' | '));
      ok(m.depth() === 0, tag + 'save/restore balanced ' + JSON.stringify(t));
      if (o.pop !== 0) ok(m.calls.filter(c => c === 'fill').length > 3, tag + 'draws something ' + JSON.stringify(t) + ' ' + JSON.stringify(o));
      else ok(m.calls.length === 0, tag + 'pop 0 draws nothing');
    }
  }
  // the right options change the drawing
  const count = (t, o) => { const m = mockCtx(); A.drawDrum(m.ctx, t, 112, o); return m.calls.length; };
  const red = { kind: 'drum', color: 'red' };
  ok(count(red, { ring: 0.7 }) > count(red, {}), tag + 'ring adds flash + sparkle burst');
  ok(count(red, { ring: 0.7, dull: 1 }) < count(red, { ring: 0.7 }), tag + 'dull drops the burst');
  ok(count(red, { glow: 1 }) > count(red, {}), tag + 'glow draws a halo');
  ok(count({ kind: 'dots', n: 3 }, { count: 3 }) > count({ kind: 'dots', n: 3 }, { count: 0 }), tag + 'count rings chips');
  ok(count({ kind: 'dots', n: 9 }, {}) > count({ kind: 'dots', n: 2 }, {}), tag + 'more chips draw more');
  ok(count(red, { face: 'boo' }) !== count(red, { face: 'idle' }) && count(red, { face: 'giggle' }) !== count(red, { face: 'idle' }), tag + 'faces differ');
  ok(count(red, { face: 'peek' }) > count(red, { face: 'idle' }), tag + 'peek adds eyebrows');
  ok(count(red, { blink: 1 }) < count(red, { blink: 0 }), tag + 'blink closes the eyes (no catch-lights)');
  A.ANIMALS.forEach(a => ok(count({ kind: 'animal', animal: a }, { sing: 1 }) > count({ kind: 'animal', animal: a }, {}), tag + a + ' sings (sound lines)'));
  ok(count({ kind: 'animal', animal: 'zzz' }, {}) === count({ kind: 'animal', animal: 'cow' }, {}), tag + 'unknown animal draws the cow');
  // squash / wobble keep the bottom at the anchor: scales applied about the origin (no translate before them)
  for (const [o, ex, ey] of [[{ sq: 0.8 }, 1 / Math.sqrt(0.8), 0.8], [{ skin: 1, skinPh: Math.PI / 2 }, 1.07, 1 / 1.07]]) {
    const seq = []; const m = mockCtx(); const ctx = new Proxy(m.ctx, { get(t, k) { const v = t[k]; if (k === 'scale' || k === 'translate') return (...a) => { seq.push([k, ...a]); return v(...a); }; return v; } });
    A.drawDrum(ctx, red, 112, o);
    const sc = seq.findIndex(q => q[0] === 'scale' && Math.abs(q[1] - ex) < 1e-9 && Math.abs(q[2] - ey) < 1e-9);
    ok(sc >= 0 && !seq.slice(0, sc).some(q => q[0] === 'translate'), tag + 'squash / wobble about the anchor ' + JSON.stringify(o));
  }
  // geometry
  const bb = k => A.bodyBox(k, 100);
  ok(bb(red).w > 95 && bb(red).h > 95, tag + 'cookie buddy ≈ size × size');
  ok(bb({ kind: 'shape', shape: 'rect' }).h < 75 && bb({ kind: 'shape', shape: 'rect' }).w > 95, tag + 'rect cookie is wide and low');
  A.ANIMALS.forEach(a => ok(bb({ kind: 'animal', animal: a }).h > 85, tag + a + ' fills the size'));
  ok(Math.abs(A.potRimDrop(100, 0, 1)) < 1e-9 && Math.abs(A.potRimDrop(100, 1, 1) - 0.08 * 62) < 1e-9 && A.potRimDrop(100, 0, 1.15) < 0, tag + 'potRimDrop');
  ok(A.cushionDip(100, 1) === A.potRimDrop(100, 1, 1) && A.potRimDrop(NaN, NaN, NaN) === 0, tag + 'cushionDip alias / NaN safe');

  // pots: back + front, every kind, every option
  const potCalls = o => { const m = mockCtx(); A.drawPot(m.ctx, 100, 300, 146, o); return m; };
  for (const kind of [0, 1, 2, 3, 7, -1, NaN]) for (const part of ['back', 'front', undefined, 'both', 'x']) {
    for (const o of [{}, { dent: 1 }, { dent: 0.5, tilt: 0.1 }, { pop: 0.4 }, { pop: 1.15 }, { alpha: 0.5 }, { glow: 1 }, { sparkle: 1, t: 2 }, { shelf: false }, { dent: NaN, tilt: 'x', pop: 'y', glow: NaN }]) {
      let m; try { m = potCalls(Object.assign({ kind, part }, o)); } catch (e) { ok(false, tag + 'drawPot threw ' + kind + ' ' + part + ' ' + JSON.stringify(o) + ': ' + e.stack); continue; }
      ok(m.bad.length === 0 && m.depth() === 0, tag + 'drawPot clean ' + kind + ' ' + part + ' ' + JSON.stringify(o) + ' ' + m.bad.slice(0, 3).join(' | '));
      ok(m.calls.filter(c => c === 'fill').length > (o.shelf === false ? 1 : 2), tag + 'drawPot draws ' + kind + ' ' + part);
    }
  }
  for (const k of [0, 1, 2, 3]) {
    const b = potCalls({ kind: k, part: 'back' }).calls.length, f = potCalls({ kind: k, part: 'front' }).calls.length, both = potCalls({ kind: k }).calls.length;
    ok(both > b && both > f, tag + 'pot ' + k + ' both = back + front');
    ok(potCalls({ kind: k, part: 'back', shelf: false }).calls.length < b, tag + 'pot ' + k + ' shelf drawn in the back part');
    ok(potCalls({ kind: k, part: 'front', glow: 1 }).calls.length > f && potCalls({ kind: k, part: 'front', sparkle: 1 }).calls.length > f, tag + 'pot ' + k + ' glow / sparkle');
  }
  ok(potCalls({ pop: 0 }).calls.length === 0 && potCalls({ alpha: 0 }).calls.length === 0, tag + 'pot pop 0 / alpha 0 draws nothing');

  // scene pieces
  const garland = { x0: 250, x1: 1200, y: 198, sag: 0 };
  const lanterns = [{ x: 400, y: 198, lit: 0, color: null, swing: 0, flash: 0 }, { x: 600, y: 198, lit: 1, color: 'red', swing: 0.2, flash: 1 },
    { x: 800, y: 198, lit: 0.3, color: null, swing: -0.1, flash: 0.3 }, { x: 860, y: 198, lit: 0.7, color: 'blue' }, { x: 900, y: 198, lit: 1, color: 'weird' }, null];
  const scene = [
    ['drawCushion', m => A.drawCushion(m.ctx, 100, 300, 140, { dent: 0.7, t: 2, night: 1, alpha: 0.8, pop: 0.6, kind: 2, part: 'back' })],
    ['drawCushion defaults', m => A.drawCushion(m.ctx, 100, 300, 140)],
    ['drawCushion NaN', m => A.drawCushion(m.ctx, 100, 300, NaN, { dent: NaN, pop: 'x', tilt: NaN })],
    ['drawGarland', m => A.drawGarland(m.ctx, garland, lanterns, { t: 2, night: 1 })],
    ['drawGarland lit sweep', m => { for (let l = 0; l <= 1.0001; l += 0.05) A.drawGarland(m.ctx, garland, [{ x: 400, y: 198, lit: l, color: 'green' }], {}); }],
    ['drawGarland empty', m => A.drawGarland(m.ctx, garland, [], {})],
    ['drawGarland short', m => A.drawGarland(m.ctx, { x0: 10, x1: 12, y: 5 }, lanterns, {})],
    ['drawGarland junk', m => A.drawGarland(m.ctx, { x0: NaN, x1: 5, y: 'a' }, lanterns, { wind: NaN, t: NaN })],
    ['drawCymbal', m => A.drawCymbal(m.ctx, { x: 200, y: 600, s: 0.9 }, { tilt: 0.2, ring: 1, night: 1, t: 3 })],
    ['drawCymbal ring sweep', m => { for (let r = 0; r <= 1; r += 0.1) A.drawCymbal(m.ctx, { x: 200, y: 600, s: 1 }, { ring: r, tilt: r - 0.5 }); }],
    ['drawCymbal h only', m => A.drawCymbal(m.ctx, { x: 200, y: 600, h: 120 })],
    ['drawCard', m => { for (let n = 1; n <= 12; n++) for (let l = 0; l <= n; l += 2) A.drawCard(m.ctx, 50, 50, n, { lit: l, pop: 0.9, flash: 0.5, size: 150 }); }],
    ['drawCard junk', m => A.drawCard(m.ctx, 50, 50, NaN, { lit: 99 })],
    ['drawNote', m => A.drawNote(m.ctx, 50, 50, 40, { color: 'blue', alpha: 0.5, rot: 0.3 })],
    ['drawNote vanilla', m => A.drawNote(m.ctx, 50, 50, 40)],
    ['drawGhostHand', m => A.drawGhostHand(m.ctx, 90, 0.5)],
    ['drawFirefly', m => { A.drawFirefly(m.ctx, 5, 5, 4, 0.7); A.drawFirefly(m.ctx, 5, 5, 4, 0); }],
    ['drawIcon number', m => A.drawIcon(m.ctx, { kind: 'number', n: 7 }, 120)],
    ['drawIcon number 15', m => A.drawIcon(m.ctx, { kind: 'number', n: 15 }, 120)],
    ['drawIcon color', m => A.drawIcon(m.ctx, { kind: 'color', color: 'green' }, 120)],
    ['drawIcon size big', m => A.drawIcon(m.ctx, { kind: 'size', big: true, color: 'blue' }, 120)],
    ['drawIcon size small', m => A.drawIcon(m.ctx, { kind: 'size', big: false }, 120)],
    ['drawIcon sound', m => A.ANIMALS.concat(['??']).forEach(a => A.drawIcon(m.ctx, { kind: 'sound', animal: a }, 120))],
    ['drawIcon letter', m => A.drawIcon(m.ctx, { kind: 'letter', text: 'Q' }, 120)],
    ['drawIcon things', m => things.forEach(t => A.drawIcon(m.ctx, t, 120))],
    ['drawIcon unknown', m => A.drawIcon(m.ctx, { kind: '??' }, 120)]
  ];
  for (const [n, f] of scene) {
    const m = mockCtx();
    try { f(m); ok(m.bad.length === 0, tag + n + ' clean ' + m.bad.slice(0, 3).join(' | ')); ok(m.depth() === 0, tag + n + ' balanced'); }
    catch (e) { ok(false, tag + n + ' threw: ' + e.stack); }
  }
  { const c = l => { const m = mockCtx(); A.drawGarland(m.ctx, garland, [{ x: 400, y: 198, lit: l, color: 'red' }], {}); return m.calls.length; };
    ok(c(0) < c(0.3) && c(0.7) < c(1), tag + 'frosting drops in, cherry + sprinkles at lit 1'); }
  { const c = r => { const m = mockCtx(); A.drawCymbal(m.ctx, { x: 0, y: 0, s: 1 }, { ring: r }); return m.calls.length; }; ok(c(1) > c(0), tag + 'bell ring draws shimmer + ding lines'); }
  // null-safety
  try { A.drawDrum(null, { kind: 'drum' }, 112); A.drawDrum(mockCtx().ctx, null, 112); A.drawPot(null); A.drawCushion(null); A.drawGarland(mockCtx().ctx, null);
    A.drawCymbal(null); A.drawCymbal(mockCtx().ctx, null); A.drawCard(null); A.drawIcon(null); A.drawNote(null); A.drawFirefly(null); A.drawGhostHand(null); ok(true, ''); }
  catch (e) { ok(false, tag + 'null args threw ' + e.message); }
  ok(A.thingKey({ kind: 'drum', color: 'red' }) !== A.thingKey({ kind: 'drum', color: 'blue' }), tag + 'thingKey distinct');
  ok(A.lanternRadius() > 15, tag + 'lanternRadius');
  A.clearCache();
}

console.log((fails ? 'FAILED ' : 'ok ') + passes + ' passed, ' + fails + ' failed (drum_art)');
process.exit(fails ? 1 : 0);
