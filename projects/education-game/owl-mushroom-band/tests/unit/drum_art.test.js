// Tutu's Mushroom Band — unit test for TB.DrumArt (game/js/drum_art.js), plain node, no browser.
// A mock 2D context records every call; Path2D is stubbed. Checks: every API the renderer / world / ui use exists, every
// mushroom kind / option draws without throwing and actually draws, every garden animal draws (idle + singing), bodyBox ≤ size
// with cy < 0 (above the bottom-centre anchor), the cap bounces with skin/skinPh (lift 0.10·size, squash 0.18), the stump
// (cushion) dip matches the world's padY sink, the dew spray / vine / watering can / plant label / butterflies draw cleanly,
// no NaN reaches the context, node-safe load.
// Run: node tests/unit/drum_art.test.js   (exit code 1 on any failure)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');

let fails = 0, passes = 0;
function ok(cond, msg) { if (cond) passes++; else { fails++; console.error('FAIL', msg); } }

const GAME = path.join(__dirname, '..', '..', 'game', 'js');
const SRC = fs.readFileSync(path.join(GAME, 'drum_art.js'), 'utf8');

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
      if (k === 'createRadialGradient' || k === 'createLinearGradient') return (...a) => { if (a.some(v => !isFinite(v))) bad.push(k + ' NaN'); if (k === 'createRadialGradient' && (a[2] < 0 || a[5] < 0)) bad.push('negative gradient radius'); calls.push(k); return grad(); };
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
  return sb.TB;
}

// node-safe load without window (plain global)
try {
  const sb = { console, Math }; sb.global = sb; vm.createContext(sb); vm.runInContext(SRC, sb);
  ok(sb.TB && sb.TB.DrumArt, 'loads with no window (global fallback)');
} catch (e) { ok(false, 'node-safe load threw: ' + e.message); }

// every TB.DrumArt.<fn> / CA().<fn> / C.<fn> / A.<fn> the other modules call must exist (scan render / world / ui / content)
const USED = new Set();
['render.js', 'world.js', 'ui.js', 'content.js', 'main.js'].forEach(f => {
  let s = ''; try { s = fs.readFileSync(path.join(GAME, f), 'utf8'); } catch (e) { return; }
  (s.match(/DrumArt\.([A-Za-z_]\w*)/g) || []).forEach(m => USED.add(m.split('.')[1]));
  if (f === 'render.js') (s.match(/\bC\.(draw\w+|cushionDip|bodyBox|lanternRadius|thingKey)\b/g) || []).forEach(m => USED.add(m.split('.')[1]));
});
['drawDrum', 'bodyBox', 'drawCushion', 'cushionDip', 'drawGarland', 'drawCymbal', 'drawCard', 'drawNote', 'drawIcon', 'drawGhostHand', 'drawFirefly'].forEach(f => USED.add(f));

for (const withP2D of [false, true]) {
  const TB = load(withP2D), A = TB && TB.DrumArt, tag = withP2D ? '[Path2D] ' : '[no Path2D] ';
  ok(!!A, tag + 'TB.DrumArt exists');
  if (!A) continue;
  USED.forEach(f => ok(typeof A[f] === 'function', tag + 'API used by render/world/ui exists: ' + f));
  ['pal', 'thingKey', 'clearCache', 'lanternRadius', 'capBounce', 'drawButterfly'].forEach(f => ok(typeof A[f] === 'function', tag + 'function ' + f));
  ['drawBeam', 'drawFire', 'drawCord', 'hookPoint', 'fireTop', 'CREAM_POT', 'STEEL', 'COPPER', 'QUILT', 'BISCUIT', 'FLOUR', 'POT', 'SHELF'].forEach(f => ok(A[f] === undefined, tag + 'old-era ' + f + ' removed'));
  ok(A.PALETTE && A.PALETTE.red.base === '#E84A4A' && A.PALETTE.purple.light === '#D2BDF3', tag + 'palette exact hex');
  ok(A.CAP_TAN.base === '#EBD7B4' && A.CAP_TAN.dark === '#BC9C6E' && A.CAP_TAN.light === '#FBEEDB', tag + 'neutral tan cap hex');
  ok(A.PORCINI.base === '#A8743F' && A.PORCINI.dark === '#74491F' && A.PORCINI.light === '#D6A469' && A.LEAF_GOLD.base === '#F2C94C', tag + 'big brown mushroom + gold leaf hex');
  ok(A.STALK.base === '#FFF3DE' && A.STALK.dark === '#E3CFAE' && A.OUT === '#5A4636', tag + 'stalk + warm outline hex');
  ok(A.STUMP.top === '#E7C894' && A.STUMP.ring === '#C49A62' && A.STUMP.bark === '#8A6A4A' && A.STUMP.barkDark === '#6E5238' && A.MOSS.base === '#8DBF6A' && A.MOSS.dark === '#6E9E50', tag + 'stump + moss hex');
  ok(A.DEW.base === '#CFEAF7' && A.DEW.rim === '#7FB4CF', tag + 'dew hex');
  ok(A.TIN.base === '#AEB8BF' && A.TIN.dark === '#77838C' && A.TIN.light === '#DDE4E8', tag + 'watering can tin hex');
  ok(A.BAMBOO.base === '#D9C08A' && A.BAMBOO.dark === '#A88B55' && A.VINE.base === '#5E9A4E' && A.BUD.base === '#E9E6F2', tag + 'bean pole / vine / bud hex');
  ok(A.LABEL.base === '#EBD3A6' && A.LABEL.dark === '#A8834E' && A.SEED.base === '#5A3420', tag + 'plant label / seed hex');
  ok(A.SLATE === '#5B6B85', tag + 'slate sticker border');
  ok(A.SHAPES.length === 8 && A.KINDS.join() === 'drum,shape,big,dots,animal,glyph', tag + 'shapes / kinds lists');
  ok(A.ANIMALS.join() === 'frog,duck,cat,dog,hen,mouse,bee', tag + 'garden animals list (Tutu is the owl)');
  ok(A.pal('red').base === '#E84A4A' && A.pal('nope') === null, tag + 'pal lookup');
  // brown big cap is clearly not the answer orange: lower saturation + darker
  { const hsl = h => { const c = [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16) / 255), mx = Math.max(...c), mn = Math.min(...c), l = (mx + mn) / 2, s = mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1)); return { s, l }; };
    const b = hsl(A.PORCINI.base), o = hsl(A.PALETTE.orange.base); ok(b.s < o.s - 0.3 && b.l < o.l - 0.1, tag + 'porcini brown less saturated and darker than orange'); }

  const COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
  const things = [].concat(
    COLORS.map(c => ({ kind: 'drum', color: c })), [{ kind: 'drum' }, { kind: 'drum', color: 'weird' }],
    A.SHAPES.map((s, i) => ({ kind: 'shape', shape: s, color: COLORS[i % 7] })), [{ kind: 'shape', shape: 'blob' }],
    [{ kind: 'big' }, { kind: 'big', n: 3 }],
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map(n => ({ kind: 'dots', n })),
    A.ANIMALS.map(a => ({ kind: 'animal', animal: a })), [{ kind: 'animal', animal: 'cow' }, { kind: 'animal', animal: 'pig' }, { kind: 'animal', animal: 'sheep' }, { kind: 'animal' }],
    ['A', 'g', 'Đ', '7', '12', '', 'WWW'].map(t => ({ kind: 'glyph', text: t })), [{ kind: 'glyph', text: 'B', color: 'blue' }, { kind: 'glyph', n: 9 }],
    [{ kind: 'mystery' }]
  );
  const opts = [{}, { ring: 0.7 }, { ring: 1, skin: 1, skinPh: 1.6 }, { ring: 0.5, dull: 1 }, { glow: 1 }, { dim: 1 }, { count: 0 }, { count: 3 },
    { count: 99 }, { sq: 0.8 }, { sq: 1.2, skin: 0.5, skinPh: 4.7 }, { sing: 1 }, { sing: 0.4, ring: 0.3 },
    { night: 1, ring: 0.3, glow: 0.5 }, { pop: 0.4 }, { pop: 1.2 }, { pop: 0 }, { ring: NaN, glow: 'x', sq: NaN, skin: 'y', skinPh: 'z' }];
  for (const t of things) {
    for (const size of [112, 336, 48]) {
      const b = A.bodyBox(t, size);
      ok(b.w > 0 && b.h > 0 && b.w <= size + 1e-9 && b.h <= size + 1e-9, tag + 'bodyBox ≤ size ' + JSON.stringify(t) + ' ' + size + ' → ' + JSON.stringify(b));
      ok(b.cy < 0 && -b.cy < b.h, tag + 'bodyBox cy above the anchor, inside the box ' + JSON.stringify(t));
    }
    for (const o of opts) {
      const m = mockCtx();
      try { A.drawDrum(m.ctx, t, 112, o); } catch (e) { ok(false, tag + 'drawDrum threw ' + JSON.stringify(t) + ' ' + JSON.stringify(o) + ': ' + e.stack); continue; }
      ok(m.bad.length === 0, tag + 'clean calls ' + JSON.stringify(t) + ' ' + JSON.stringify(o) + ' ' + m.bad.slice(0, 3).join(' | '));
      ok(m.depth() === 0, tag + 'save/restore balanced ' + JSON.stringify(t) + ' ' + JSON.stringify(o));
      if (o.pop !== 0) ok(m.calls.filter(c => c === 'fill').length > 3, tag + 'draws something ' + JSON.stringify(t) + ' ' + JSON.stringify(o));
      else ok(m.calls.length === 0, tag + 'pop 0 draws nothing');
    }
  }
  // every garden animal draws without throwing: idle, singing, mid-bounce, glowing, struck; also as a Talk-time head
  A.ANIMALS.forEach(a => {
    for (const o of [{}, { sing: 1 }, { skin: 1, skinPh: 1.57 }, { glow: 1, ring: 0.6, sing: 1, skin: 0.7, skinPh: 4 }, { dull: 1, ring: 0.5 }]) {
      const m = mockCtx();
      try { A.drawDrum(m.ctx, { kind: 'animal', animal: a }, 112, o); ok(m.bad.length === 0 && m.depth() === 0, tag + a + ' draws cleanly ' + JSON.stringify(o) + ' ' + m.bad.slice(0, 2).join(' | ')); }
      catch (e) { ok(false, tag + a + ' threw ' + JSON.stringify(o) + ': ' + e.stack); }
    }
    const m2 = mockCtx(); try { A.drawIcon(m2.ctx, { kind: 'sound', animal: a }, 100); ok(m2.bad.length === 0 && m2.calls.length > 20, tag + a + ' head icon'); } catch (e) { ok(false, tag + a + ' icon threw ' + e.message); }
  });

  // the right options change the drawing
  const count = (t, o) => { const m = mockCtx(); A.drawDrum(m.ctx, t, 112, o); return m.calls.length; };
  ok(count({ kind: 'drum', color: 'red' }, { ring: 0.7 }) > count({ kind: 'drum', color: 'red' }, {}), tag + 'ring adds flash + sound rings');
  ok(count({ kind: 'drum', color: 'red' }, { ring: 0.7, dull: 1 }) < count({ kind: 'drum', color: 'red' }, { ring: 0.7 }), tag + 'dull drops the flash');
  ok(count({ kind: 'dots', n: 3 }, { count: 3 }) > count({ kind: 'dots', n: 3 }, { count: 0 }), tag + 'count rings seeds');
  A.ANIMALS.forEach(a => ok(count({ kind: 'animal', animal: a }, { sing: 1 }) > count({ kind: 'animal', animal: a }, {}), tag + a + ' sings (song lines)'));
  ok(count({ kind: 'animal', animal: 'zzz' }, {}) === count({ kind: 'animal', animal: 'frog' }, {}), tag + 'unknown animal falls back to the frog');
  ok(count({ kind: 'animal', animal: 'cow' }, {}) === count({ kind: 'animal', animal: 'frog' }, {}), tag + 'removed farm animal (cow) falls back safely');
  ok(new Set(A.ANIMALS.map(a => count({ kind: 'animal', animal: a }, {}))).size >= 5, tag + 'animals differ');
  ok(count({ kind: 'dots', n: 9 }, {}) > count({ kind: 'dots', n: 2 }, {}), tag + 'more seeds draw more');
  ok(count({ kind: 'drum', color: 'red' }, {}) > count({ kind: 'shape', shape: 'circle', color: 'red' }, {}) - 40, tag + 'colour caps carry spots');
  // squash keeps the bottom at the anchor: the scale is applied about the origin (no translate before it)
  { const seq = []; const m = mockCtx(); const ctx = new Proxy(m.ctx, { get(t, k) { const v = t[k]; if (k === 'scale' || k === 'translate') return (...a) => { seq.push([k, ...a]); return v(...a); }; return v; } });
    A.drawDrum(ctx, { kind: 'drum', color: 'red' }, 112, { sq: 0.8 });
    const sc = seq.findIndex(q => q[0] === 'scale' && Math.abs(q[2] - 0.8) < 1e-9);
    ok(sc >= 0 && Math.abs(seq[sc][1] - 1 / Math.sqrt(0.8)) < 1e-9 && !seq.slice(0, sc).some(q => q[0] === 'translate'), tag + 'squash about the anchor, width × 1/√sq'); }
  // the cap bounces: lift = 0.10·size·skin·|sin skinPh|, scaleY = 1 − 0.18·skin·sin, scaleX = 1/scaleY, pivot on the rim line
  { const b0 = A.capBounce({}), b1 = A.capBounce({ skin: 1, skinPh: Math.PI / 2 }), b2 = A.capBounce({ skin: 1, skinPh: -Math.PI / 2 });
    ok(b0.lift === 0 && b0.sy === 1 && b0.sx === 1, tag + 'cap at rest without skin');
    ok(Math.abs(b1.lift - 10) < 1e-9 && Math.abs(b1.sy - 0.82) < 1e-9 && Math.abs(b1.sx - 1 / 0.82) < 1e-9, tag + 'skin 1, ph π/2: lift 0.10·size, squash 0.82');
    ok(Math.abs(b2.lift - 10) < 1e-9 && Math.abs(b2.sy - 1.18) < 1e-9 && b2.comp < 1, tag + 'ph −π/2: stretch 1.18, stalk compresses');
    ok(A.capBounce({ skin: 1, skinPh: 0 }).lift === 0, tag + 'cap at rest when sin skinPh = 0');
    const seq = []; const m = mockCtx(); const ctx = new Proxy(m.ctx, { get(t, k) { const v = t[k]; if (k === 'translate' || k === 'scale') return (...a) => { seq.push([k, ...a]); return v(...a); }; return v; } });
    A.drawDrum(ctx, { kind: 'drum', color: 'blue' }, 100, { skin: 1, skinPh: Math.PI / 2 });
    const rim = A.MUSH.m.rim;
    ok(seq.some(q => q[0] === 'translate' && Math.abs(q[2] - (rim - 10)) < 1e-6) && seq.some(q => q[0] === 'scale' && Math.abs(q[2] - 0.82) < 1e-6 && Math.abs(q[1] - 1 / 0.82) < 1e-6), tag + 'cap transform: rim − lift, scale (1/0.82, 0.82)');
    ok(count({ kind: 'drum', color: 'red' }, { skin: 1, skinPh: 1.57 }) === count({ kind: 'drum', color: 'red' }, {}), tag + 'bounce changes transforms only (same parts drawn: cached paths)'); }
  // geometry: proportions per kind (§T.2: cap w = size, h ≈ 0.56; stalk ≈ 0.38 × 0.34; total ≈ 0.86)
  const bb = k => A.bodyBox(k, 100), M = A.MUSH.m;
  const mu = bb({ kind: 'drum' });
  ok(mu.h > 84 && mu.h < 90 && mu.w > 95, tag + 'mushroom ≈ size wide, ≈ 0.86 tall ' + JSON.stringify(mu));
  ok(Math.abs((M.rim - M.top) + M.dip - 56) < 6 && Math.abs(2 * M.sNeck + M.sFoot * 2 - 2 * 38) < 10 && Math.abs(-M.sTop - 36) < 4, tag + 'cap ≈ 0.56 tall, stalk ≈ 0.38 wide × 0.34–0.38 tall');
  ok(bb({ kind: 'shape' }).h === mu.h && bb({ kind: 'dots', n: 3 }).h === mu.h && bb({ kind: 'glyph', text: 'A' }).h === mu.h, tag + 'neutral mushrooms share the box');
  ok(bb({ kind: 'big' }).h > 93, tag + 'big mushroom taller (≈ 0.95)');
  A.ANIMALS.forEach(a => ok(bb({ kind: 'animal', animal: a }).h > 84, tag + a + ' (animal + mushroom) fills the size'));
  // stump dip (= the world's padY sink)
  const w = 140, dip1 = A.cushionDip(w, 1), k = 0.2 * 0.32 / 1.25;   // world: padY sink = dent · dentPx · cushionH, cushionH = 0.32 size, w = 1.25 size
  ok(A.cushionDip(w, 0) === 0 && Math.abs(dip1 - k * w) < 1e-9, tag + 'cushionDip 0 → 0, 1 → the world padY sink (' + dip1.toFixed(2) + ' px)');
  ok(dip1 <= 0.06 * w, tag + 'the stump top squishes ≤ 0.06 w');
  ok(A.cushionDip(w, -0.4) < 0 && Math.abs(A.cushionDip(w, -0.4) + 0.4 * 0.5 * k * w) < 1e-9 && A.cushionDip(w, 5) === dip1 && A.cushionDip(w, NaN) === 0, tag + 'cushionDip clamps (negative = rides up × dentUpK)');
  const cc = o => { const m = mockCtx(); A.drawCushion(m.ctx, 100, 300, 140, o); return m.calls.length; };
  ok(cc({ rip: 1 }) > cc({}) && cc({ rip: 0.5 }) > cc({}), tag + 'stump rip draws a dew spray');
  ok(cc({ pop: 0.2 }) > 0 && cc({ pop: 0 }) === 0, tag + 'stump pop shrinks, 0 draws nothing');
  ok(cc({ alpha: 0 }) === 0, tag + 'stump alpha 0 draws nothing');
  // butterflies: visible, flap with opt.t, halo when glowing, fly off when glow > 1 or popped
  { const bc = (g, p, o) => { const m = mockCtx(); A.drawFirefly(m.ctx, 50, 50, 40, g, p, o); return m; };
    ok(bc(0.8, false, { t: 0 }).calls.filter(c => c === 'fill').length > 12, tag + 'butterfly draws wings + body');
    ok(bc(0, false, { t: 0 }).calls.filter(c => c === 'fill' || c === 'stroke').length === 0, tag + 'butterfly glow 0 is invisible');
    ok(bc(1.4).calls.length > 0 && bc(0.5, true).calls.length > 0 && bc(1.4).bad.length === 0, tag + 'leaving butterfly draws (fading, sparkles)');
    ok(bc(0, true).calls.filter(c => c === 'fill').length === 0 && bc(1.6, true).calls.filter(c => c === 'fill').length > 12, tag + 'popped: glow 1.6 (start) visible → 0 gone');
    const sx = []; const m = mockCtx(); const ctx = new Proxy(m.ctx, { get(t, k) { const v = t[k]; if (k === 'scale') return (...a) => { sx.push(a[0]); return v(...a); }; return v; } });
    A.drawFirefly(ctx, 0, 0, 40, 1, false, { t: 0, i: 0 }); const open = Math.abs(sx[0]); sx.length = 0;
    A.drawFirefly(ctx, 0, 0, 40, 1, false, { t: Math.PI / 15, i: 0 }); ok(Math.abs(sx[0]) < open, tag + 'wings flap with opt.t');
    ok(A.WINGS.length === 4, tag + 'four pastel wing colours'); }

  // scene pieces
  const garland = { x0: 250, x1: 1200, y: 198, sag: 22 };
  const lanterns = [{ x: 400, y: 215, lit: 0, color: null, swing: 0, flash: 0 }, { x: 600, y: 222, lit: 1, color: 'red', swing: 0.2, flash: 1 },
    { x: 800, y: 222, lit: 0.5, color: null, swing: -0.1, flash: 0.3 }, { x: 900, y: 220, lit: 1, color: 'weird' }, null];
  const scene = [
    ['drawCushion', m => A.drawCushion(m.ctx, 100, 300, 140, { dent: 0.7, t: 2, night: 1, alpha: 0.8, pop: 0.6 })],
    ['drawCushion defaults', m => A.drawCushion(m.ctx, 100, 300, 140)],
    ['drawCushion dent 1', m => A.drawCushion(m.ctx, 100, 300, 140, { dent: 1 })],
    ['drawCushion NaN', m => A.drawCushion(m.ctx, 100, 300, NaN, { dent: NaN, pop: 'x', rip: NaN, wind: 'y', tilt: NaN })],
    ['drawCushion rip/wind/tilt', m => { for (const r of [0, 0.3, 0.7, 1]) for (const d of [-0.35, 0, 0.6, 1]) A.drawCushion(m.ctx, 100, 300, 140, { dent: d, rip: r, wind: 1, tilt: 0.03, t: r * 7, pop: 0.5 + r }); }],
    ['drawGarland', m => A.drawGarland(m.ctx, garland, lanterns, { t: 2, night: 1 })],
    ['drawGarland groundY', m => A.drawGarland(m.ctx, garland, lanterns, { t: 2, groundY: 640, r: 34 })],
    ['drawGarland empty', m => A.drawGarland(m.ctx, garland, [], {})],
    ['drawGarland wind', m => [0, 0.5, 1].forEach(wd => A.drawGarland(m.ctx, garland, lanterns, { t: 3.3, wind: wd }))],
    ['drawGarland junk', m => A.drawGarland(m.ctx, { x0: NaN, x1: 5, y: 'a' }, lanterns, { wind: NaN, t: NaN, r: NaN, groundY: 'x' })],
    ['drawCymbal', m => A.drawCymbal(m.ctx, { x: 200, y: 600, s: 0.9 }, { tilt: 0.2, ring: 1, night: 1, t: 3 })],
    ['drawCymbal crash sweep', m => { for (let r = 0; r <= 1; r += 0.1) A.drawCymbal(m.ctx, { x: 200, y: 600, s: 1 }, { tilt: 0.3 * (r - 0.5), ring: r }); }],
    ['drawCymbal crash alias', m => A.drawCymbal(m.ctx, { x: 200, y: 600, s: 1 }, { crash: 0.6 })],
    ['drawCymbal h only', m => A.drawCymbal(m.ctx, { x: 200, y: 600, h: 120 })],
    ['drawCard', m => { for (let n = 1; n <= 12; n++) for (let l = 0; l <= n; l += 2) A.drawCard(m.ctx, 50, 50, n, { lit: l, pop: 0.9, flash: 0.5, size: 150 }); }],
    ['drawCard junk', m => A.drawCard(m.ctx, 50, 50, NaN, { lit: 99 })],
    ['drawNote', m => A.drawNote(m.ctx, 50, 50, 40, { color: 'blue', alpha: 0.5, rot: 0.3 })],
    ['drawNote gold', m => A.drawNote(m.ctx, 50, 50, 40)],
    ['drawGhostHand', m => A.drawGhostHand(m.ctx, 90, 0.5)],
    ['drawFirefly', m => { A.drawFirefly(m.ctx, 5, 5, 24, 0.7); A.drawFirefly(m.ctx, 5, 5, 24, 0); A.drawFirefly(m.ctx, 5, 5, 30, 1.6); A.drawFirefly(m.ctx, 5, 5, 30, 0.2, true); A.drawFirefly(m.ctx, 5, 5, NaN, 'x'); A.drawFirefly(m.ctx, 5, 5, 40, 1, 0, { t: 'x', i: 'y', dir: -1 }); }],
    ['drawIcon number', m => A.drawIcon(m.ctx, { kind: 'number', n: 7 }, 120)],
    ['drawIcon number 3', m => A.drawIcon(m.ctx, { kind: 'number', n: 3 }, 120)],
    ['drawIcon number 15', m => A.drawIcon(m.ctx, { kind: 'number', n: 15 }, 120)],
    ['drawIcon color', m => A.drawIcon(m.ctx, { kind: 'color', color: 'green' }, 120)],
    ['drawIcon size big', m => A.drawIcon(m.ctx, { kind: 'size', big: true, color: 'blue' }, 120)],
    ['drawIcon size small', m => A.drawIcon(m.ctx, { kind: 'size', big: false }, 120)],
    ['drawIcon sound', m => A.ANIMALS.concat(['??']).forEach(a => A.drawIcon(m.ctx, { kind: 'sound', animal: a }, 120))],
    ['drawIcon letter', m => A.drawIcon(m.ctx, { kind: 'letter', text: 'Q' }, 120)],
    ['drawIcon drums', m => things.forEach(t => A.drawIcon(m.ctx, t, 120))],
    ['drawIcon unknown', m => A.drawIcon(m.ctx, { kind: '??' }, 120)]
  ];
  for (const [n, f] of scene) {
    const m = mockCtx();
    try { f(m); ok(m.bad.length === 0, tag + n + ' clean ' + m.bad.slice(0, 3).join(' | ')); ok(m.depth() === 0, tag + n + ' balanced'); }
    catch (e) { ok(false, tag + n + ' threw: ' + e.stack); }
  }
  { const m = mockCtx(); A.drawCard(m.ctx, 0, 0, 3, { lit: 0 }); const c0 = m.calls.length; const m2 = mockCtx(); A.drawCard(m2.ctx, 0, 0, 3, { lit: 3 }); ok(m2.calls.length > c0, tag + 'lit label seeds draw glow'); }
  { const gc = o => { const m = mockCtx(); A.drawGarland(m.ctx, garland, lanterns.slice(0, 1).map(l => Object.assign({}, l, o)), {}); return m.calls.length; };
    ok(gc({ lit: 1 }) > gc({ lit: 0 }), tag + 'a lit bluebell draws the open bell + halo'); }
  { const cy = o => { const m = mockCtx(); A.drawCymbal(m.ctx, { x: 0, y: 0, s: 1 }, o); return m.calls.length; };
    ok(cy({ ring: 0.7 }) > cy({}) + 40, tag + 'a crash sprinkles drops + shimmer'); }
  // null-safety
  try { A.drawDrum(null, { kind: 'drum' }, 112); A.drawDrum(mockCtx().ctx, null, 112); A.drawCushion(null); A.drawGarland(mockCtx().ctx, null); A.drawCymbal(null);
    A.drawCymbal(mockCtx().ctx, null); A.drawCard(null); A.drawIcon(null); A.drawFirefly(null); ok(true, ''); }
  catch (e) { ok(false, tag + 'null args threw ' + e.message); }
  ok(A.thingKey({ kind: 'drum', color: 'red' }) !== A.thingKey({ kind: 'drum', color: 'blue' }), tag + 'thingKey distinct');
  ok(A.lanternRadius() > 15, tag + 'lanternRadius');
  A.clearCache();
}

console.log((fails ? 'FAILED ' : 'ok ') + passes + ' passed, ' + fails + ' failed (drum_art)');
process.exit(fails ? 1 : 0);
