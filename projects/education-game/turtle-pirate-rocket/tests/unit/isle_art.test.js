// Coco's Coconut Rocket — unit test for CR.IsleArt (game/js/isle_art.js), plain node, no browser, no deps.
// A recording mock 2D context checks every call; Path2D is stubbed. Checks: public API (DESIGN §4.3), exact palette + sand /
// landing / sign / starfish / kelp hex, answer outlines ≥ 3:1 on the landing circle and the sand, island / kelp colours never an
// answer colour, every thing kind / obj (+ the `ocr` alias) / colour / shape / starfish n 1–12 (± numeral) / tile / animal /
// icon / stamp / island option extreme draws without throwing and actually draws, no NaN / Infinity / undefined reaches the
// context, save/restore balanced, starfish layouts separate + inside the sign, island options (sub / water / aim / flag / rain /
// wob / dip …) visibly change the drawing, map (object + legacy form, route through the slots, lit, X), slingshot back / front
// (object, legacy, pad-derived; stretch, wobble), trail / aim (snapped gold) / puffs (puff, spark, bubble, drop) / glints /
// ripples / splashes / wave, Path2D cache reused, animal images via CR.Assets, node-safe load.
// Run: node tests/unit/isle_art.test.js   (exit code 1 on any failure)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');

let fails = 0, passes = 0;
function ok(cond, msg) { if (cond) passes++; else { fails++; console.error('FAIL', msg); } }

const SRC = fs.readFileSync(path.join(__dirname, '..', '..', 'game', 'js', 'isle_art.js'), 'utf8');

function mockCtx() {
  const calls = [], bad = [], images = [], args = [];
  const grad = () => ({ addColorStop(o, c) { if (!(o >= 0 && o <= 1)) bad.push('stop ' + o); if (/NaN|undefined|Infinity/.test(c)) bad.push('colour ' + c); } });
  const state = { globalAlpha: 1, lineWidth: 1, fillStyle: '#000', strokeStyle: '#000', font: '10px x', textAlign: 'left', lineDashOffset: 0,
    textBaseline: 'alphabetic', lineJoin: 'miter', lineCap: 'butt', shadowColor: '', shadowBlur: 0, shadowOffsetY: 0, globalCompositeOperation: 'source-over' };
  const stack = [];
  const ctx = new Proxy(state, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'save') return () => { calls.push('save'); stack.push(Object.assign({}, t)); };
      if (k === 'restore') return () => { calls.push('restore'); const s = stack.pop(); if (!s) bad.push('restore without save'); else Object.assign(t, s); };
      if (k === 'createRadialGradient' || k === 'createLinearGradient' || k === 'createConicGradient') return (...a) => {
        if (a.some(v => !isFinite(v))) bad.push(k + ' NaN'); if (k === 'createRadialGradient' && (a[2] < 0 || a[5] < 0)) bad.push('radial negative r'); calls.push(k); return grad(); };
      if (k === 'measureText') return (s) => ({ width: String(s).length * 50 });
      if (k === 'setLineDash') return (a) => { if (a.some(v => !isFinite(v) || v < 0)) bad.push('dash ' + a); };
      if (k === 'drawImage') return (...a) => { calls.push('drawImage'); images.push(a[0]); if (a.slice(1).some(v => !isFinite(v))) bad.push('drawImage NaN'); };
      return (...a) => {
        calls.push(k); args.push([k, a]);
        if (a.some(v => (typeof v === 'number' && !isFinite(v)) || v === undefined && k !== 'fill' && k !== 'stroke' && k !== 'clip')) bad.push(k + '(' + a.join(',') + ')');
        if ((k === 'arc' && a[2] < 0) || (k === 'ellipse' && (a[2] < 0 || a[3] < 0))) bad.push(k + ' negative radius ' + a.join(','));
        if (k === 'fillText' && /undefined|NaN/.test(String(a[0]))) bad.push('fillText ' + a[0]);
      };
    },
    set(t, k, v) {
      if (typeof v === 'number' && !isFinite(v)) bad.push('set ' + String(k) + ' NaN');
      if (v === undefined || (typeof v === 'string' && /NaN|undefined|Infinity/.test(v))) bad.push('set ' + String(k) + ' ' + v);
      if (k === 'globalAlpha' && (v < 0 || v > 1)) bad.push('globalAlpha ' + v);
      t[k] = v; return true;
    }
  });
  return { ctx, calls, bad, images, args, depth: () => stack.length };
}

let p2dCount = 0;
function load(withPath2D, extra) {
  const sb = Object.assign({ console, Math }, extra || {});
  sb.window = sb;
  if (withPath2D) sb.Path2D = function () { p2dCount++; const p = this; ['moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo', 'arc', 'ellipse', 'closePath', 'rect'].forEach(m => { p[m] = () => {}; }); };
  vm.createContext(sb);
  vm.runInContext(SRC, sb, { filename: 'isle_art.js' });
  return sb;
}
function run(f) { const m = mockCtx(); let err = null; try { f(m); } catch (e) { err = e; } return { m, err }; }
function clean(tag, name, f, minCalls) {
  const { m, err } = run(f);
  ok(!err, tag + name + ' threw ' + (err && err.stack));
  ok(m.bad.length === 0, tag + name + ' clean ' + m.bad.slice(0, 3).join(' | '));
  ok(m.depth() === 0, tag + name + ' save/restore balanced');
  ok(m.calls.length >= (minCalls == null ? 1 : minCalls), tag + name + ' draws (' + m.calls.length + ')');
  return m;
}
/** a proxy over a fresh mock that records fillStyle / strokeStyle values */
function styles(f) {
  const { m } = run(() => {}); const seen = [];
  const px = new Proxy(m.ctx, { set(o, k, v) { if (k === 'fillStyle' || k === 'strokeStyle') seen.push(v); o[k] = v; return true; }, get(o, k) { return o[k]; } });
  f(px); return seen;
}

// node-safe load: no window / document (plain global), keeps an existing CR, no DOM touched at load
try {
  const sb = { console, Math }; sb.global = sb; vm.createContext(sb); vm.runInContext(SRC, sb);
  ok(sb.CR && sb.CR.IsleArt, 'loads with no window (global fallback)');
  const sb2 = load(false, { CR: { keep: 1 } });
  ok(sb2.CR.keep === 1 && sb2.CR.IsleArt, 'keeps an existing CR namespace');
  let touched = false;
  const sb3 = { console, Math }; sb3.window = sb3;
  Object.defineProperty(sb3, 'document', { get() { touched = true; return undefined; } });
  Object.defineProperty(sb3, 'OffscreenCanvas', { get() { touched = true; return undefined; } });
  vm.createContext(sb3); vm.runInContext(SRC, sb3);
  ok(!touched, 'no document / OffscreenCanvas access at load');
} catch (e) { ok(false, 'node-safe load threw: ' + e.message); }

const COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
function rgbDist(a, b) { const p = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16)); const x = p(a), y = p(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); }
for (const withP2D of [false, true]) {
  const sb = load(withP2D), CR = sb.CR, A = CR && CR.IsleArt, tag = withP2D ? '[Path2D] ' : '[no Path2D] ';
  ok(!!A, tag + 'CR.IsleArt exists');
  if (!A) continue;
  ['drawIsle', 'drawThing', 'drawLantern', 'drawStamp', 'drawVine', 'drawMap', 'drawPlatform', 'drawSling', 'drawSlingFront', 'drawTrail', 'drawAim',
    'drawPuff', 'drawFirefly', 'drawGlint', 'drawRipple', 'drawSplash', 'drawWave', 'drawHomeBadge', 'drawIcon', 'drawHintHand', 'dotLayout', 'thingTop',
    'lanternH', 'stampH', 'isleBox', 'padRx', 'padRy', 'waterY', 'variant', 'trailLength', 'mapRoute', 'slingPoints',
    'pal', 'lineOf', 'contrast', 'thingKey', 'clearCache'].forEach(f => ok(typeof A[f] === 'function', tag + 'function ' + f));
  const want = { red: '#E84A4A/#A8282E/#F7A0A0', blue: '#3C8DE8/#1F5BA8/#A6CCF5', yellow: '#FFD23F/#C99A12/#FFEB9C',
    green: '#4CC26B/#2A8343/#A8E6B8', orange: '#FF9A2E/#C4650C/#FFCB8E', purple: '#8E44AD/#6840A8/#D2BDF3', pink: '#FF8FC0/#C9558A/#FFCCE2' };
  COLORS.forEach(c => { const p = A.PALETTE[c]; ok(p && [p.base, p.dark, p.light].join('/') === want[c], tag + 'palette ' + c); });
  ok(A.SAND.top === '#EED9A8' && A.SAND.shade === '#D9BE86' && A.SAND.line === '#A88B58' && A.LAND === '#F6EBCF' && A.PAD.top === '#F6EBCF', tag + 'sand / landing hex (DESIGN §3)');
  ok(A.GOLD === '#F4D27A' && A.KELP.base === '#7C8E4E' && A.KELP.line === '#55633A' && A.POST.base === '#B89470' && A.POST.line === '#6E5236' && A.ROPE.base === '#E6D3A8' && A.LEATHER.base === '#8A6A4E', tag + 'slingshot hex (DESIGN §3)');
  ok(A.SIGN.base === '#E9D8B6' && A.SIGN.line === '#9C7A5A' && A.STAR.base === '#EE8766' && A.STAR.dots === '#FCE6D6', tag + 'sign + starfish hex (DESIGN §4.3; coral since visual QA P2-3)');
  ok(A.STAMP.base === '#F3E6CC' && A.STAMP.rim === '#B08A62' && A.MAP.paper === '#F1E2BD' && A.MAP.edge === '#C9AE7A' && A.MAP.line === '#8E7046', tag + 'stamp + map hex (DESIGN §4.3)');
  ok(A.OBJS.join() === 'ball,pail,shell,kite,umbrella', tag + 'objs');
  ok(A.SHAPES.join() === 'circle,square,triangle,star,heart,oval,rect,diamond', tag + 'shapes');
  ok(A.HOMES.join() === 'farm,sea,ice,jungle,savanna', tag + 'homes');
  ok(A.KINDS.join() === 'obj,shape,dots,tile,animal', tag + 'kinds');
  ok(A.SMALL === 0.6, tag + 'small = 0.6');
  ok(A.pal('red').base === '#E84A4A' && A.pal('nope') === null, tag + 'pal lookup (fallback while CR.PALETTE is undefined)');
  CR.PALETTE = { red: { base: '#123456', dark: '#000000', light: '#FFFFFF' }, blue: { base: 'oops' } };
  ok(A.pal('red').base === '#123456' && A.pal('blue').base === '#3C8DE8', tag + 'CR.PALETTE used when valid, fallback when broken');
  delete CR.PALETTE;
  COLORS.forEach(c => {
    const l = A.lineOf(c), k1 = A.contrast(l, A.LAND), k2 = A.contrast(l, A.SAND.top);
    ok(k1 >= 3 && k2 >= 3, tag + 'answer outline ≥ 3:1 on the landing circle / sand ' + c + ' ' + l + ' ' + k1.toFixed(2) + ' / ' + k2.toFixed(2));
  });
  ok(A.contrast(A.STAR.line, A.SIGN.base) >= 3, tag + 'starfish outline on the sign ' + A.contrast(A.STAR.line, A.SIGN.base).toFixed(2));
  ok(A.contrast(A.INK, A.SIGN.base) >= 7, tag + 'tile glyphs on the sign');
  ok(A.contrast('#FFFFFF', '#000000') > 20.9, tag + 'contrast formula');
  { // island, sand, kelp, palm, tufts, posts never use (or come near) an answer colour
    const own = [A.SAND.top, A.SAND.shade, A.SAND.line, A.SAND.side, A.SAND.wet, A.LAND, A.KELP.base, A.KELP.line, A.KELP.light, A.KELP.bladder, A.TUFT.base,
      A.PALM.frond, A.PALM.trunk, A.POST.base, A.LEATHER.base, A.FLAG.cloth, A.FLAG.shell, A.STAMP.base, A.STAR.base];
    let near = 1e9, pair = '';
    own.forEach(h => COLORS.forEach(c => { const d = rgbDist(h, A.PALETTE[c].base); if (d < near) { near = d; pair = h + '~' + c; } }));
    ok(near > 60, tag + 'island / sand / kelp colours stay away from the answer colours (closest ' + pair + ' ' + near.toFixed(0) + ')');
  }

  const things = [].concat(
    ...A.OBJS.map(o => COLORS.map(c => ({ kind: 'obj', obj: o, color: c }))),
    A.OBJS.map(o => ({ kind: 'obj', ocr: o, color: 'blue' })),
    [{ kind: 'obj' }, { kind: 'obj', obj: 'rocket', color: 'mauve' }, { kind: 'obj', obj: 'flower', color: 'red' }, { kind: 'obj', obj: 'drum', color: 'blue' }],
    ...A.SHAPES.map(s => COLORS.map(c => ({ kind: 'shape', shape: s, color: c }))), [{ kind: 'shape', shape: 'blob' }],
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 0, 13, -2, NaN].map(n => ({ kind: 'dots', n })),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => ({ kind: 'dots', n, numeral: true })),
    ['A', 'a', 'Đ', '3+2', '7−4', '7-4', '10+10', '12−5', '20', '9', '', 'WWWWWWWW'].map(text => ({ kind: 'tile', text })), [{ kind: 'tile', n: 15 }, { kind: 'tile' }],
    A.ANIMALS.concat(['dragon']).map(a => ({ kind: 'animal', animal: a })),
    [{ kind: 'obj', obj: 'kite', color: 'green', big: false }, { kind: 'animal', animal: 'sheep', big: false }, { kind: 'dots', n: 3, big: false }, { kind: 'mystery' }]
  );
  const opts = [{}, { glow: 1 }, { glow: 0.4, wiggle: -1 }, { wiggle: 0.5, rot: 0.1 }, { alpha: 0.5 }, { count: 0 }, { count: 3 }, { count: 99 }, { shadow: false },
    { direct: true }, { numeral: true }, { halo: 1 }, { glow: NaN, wiggle: 'x', count: 'y', alpha: NaN, rot: NaN }, { glow: Infinity, wiggle: -Infinity, alpha: Infinity }];
  for (const t of things) {
    for (const o of opts) {
      const { m, err } = run(m => A.drawThing(m.ctx, t, 104.5, o));
      if (err) { ok(false, tag + 'drawThing threw ' + JSON.stringify(t) + ' ' + JSON.stringify(o) + ': ' + err.stack); continue; }
      ok(m.bad.length === 0, tag + 'clean calls ' + JSON.stringify(t) + ' ' + JSON.stringify(o) + ' ' + m.bad.slice(0, 3).join(' | '));
      ok(m.depth() === 0, tag + 'save/restore balanced ' + JSON.stringify(t));
      ok(m.calls.filter(c => c === 'fill').length >= 2, tag + 'draws something ' + JSON.stringify(t) + ' ' + JSON.stringify(o));
    }
    const h = A.thingTop(t, 104.5);
    ok(h > 40 && h < (t.kind === 'dots' && t.n >= 7 ? 175 : 135), tag + 'thingTop sane ' + JSON.stringify(t) + ' ' + h);
    // map stamps for every thing, pop / glow / swing extremes
    for (const lo of [{}, { swing: 0.4, t: 2.3 }, { swing: -1, glow: 1 }, { glow: 0.5, pop: 0.3, alpha: 0.6 }, { pop: 0 },
      { swing: NaN, t: NaN, glow: NaN, pop: NaN, alpha: NaN }, { swing: Infinity, t: -Infinity, glow: Infinity, pop: -Infinity }]) {
      const { m, err } = run(m => A.drawLantern(m.ctx, t, 44, lo));
      ok(!err && m.bad.length === 0 && m.depth() === 0 && m.calls.length > 10, tag + 'stamp ' + JSON.stringify(t) + ' ' + JSON.stringify(lo) + ' ' + (err ? err.stack : m.bad.slice(0, 3).join(' | ')));
    }
  }
  const count = (f, what) => { const { m } = run(f); return what ? m.calls.filter(c => c === what).length : m.calls.length; };
  ok(count(m => A.drawThing(m.ctx, { kind: 'dots', n: 4 }, 105, { count: 4 })) > count(m => A.drawThing(m.ctx, { kind: 'dots', n: 4 }, 105, {})), tag + 'count rings starfish');
  ok(count(m => A.drawThing(m.ctx, { kind: 'obj', obj: 'pail', color: 'red' }, 105, { glow: 1 })) > count(m => A.drawThing(m.ctx, { kind: 'obj', obj: 'pail', color: 'red' }, 105, {})), tag + 'glow adds a halo');
  ok(count(m => A.drawThing(m.ctx, { kind: 'tile', text: 'A' }, 105, {}), 'fillText') >= 1, tag + 'tile draws its text');
  ok(count(m => A.drawThing(m.ctx, { kind: 'dots', n: 3, numeral: true }, 105, {}), 'fillText') === 1 && count(m => A.drawThing(m.ctx, { kind: 'dots', n: 3 }, 105, {}), 'fillText') === 0, tag + 'numeral only when asked');
  ok(count(m => A.drawThing(m.ctx, { kind: 'dots', n: 3 }, 105, { numeral: true }), 'fillText') === 1, tag + 'opt.numeral adds the numeral');
  ok(count(m => A.drawThing(m.ctx, { kind: 'obj', obj: 'ball' }, 105, {})) > count(m => A.drawThing(m.ctx, { kind: 'obj', obj: 'ball' }, 105, { shadow: false })), tag + 'contact shadow on by default');
  ok(count(m => A.drawLantern(m.ctx, { kind: 'dots', n: 4 }, 44, {}), 'fillText') === 1, tag + 'starfish stamp shows its numeral');
  ok(count(m => A.drawLantern(m.ctx, { kind: 'tile', text: '3+2' }, 44, {}), 'fillText') === 1, tag + 'tile stamp shows its text');
  // every obj has its own drawing; `ocr` (the BJ→CR rename artefact) is an alias of `obj`
  const sig = t => JSON.stringify(run(m => A.drawThing(m.ctx, t, 100, { direct: true })).m.args.slice(0, 80));
  const sigs = A.OBJS.map(o => sig({ kind: 'obj', obj: o, color: 'red' }));
  ok(new Set(sigs).size === A.OBJS.length, tag + 'ball / pail / shell / kite / umbrella have their own drawings');
  A.OBJS.forEach(o => ok(sig({ kind: 'obj', ocr: o, color: 'red' }) === sig({ kind: 'obj', obj: o, color: 'red' }), tag + 'ocr alias draws the ' + o));
  ok(A.thingKey({ kind: 'obj', ocr: 'pail', color: 'red' }) === A.thingKey({ kind: 'obj', obj: 'pail', color: 'red' }), tag + 'thingKey: ocr = obj');
  A.OBJS.forEach(o => COLORS.forEach(c => ok(styles(px => A.drawThing(px, { kind: 'obj', obj: o, color: c }, 100, {})).indexOf(A.PALETTE[c].base) >= 0, tag + c + ' ' + o + ' painted ' + c)));
  { // stamps: colour things get the coloured ring (+ its outline), others the cream seal; pop squashes; swing rotates
    const lineBlue = A.lineOf('blue');
    const st = styles(px => A.drawLantern(px, { kind: 'obj', obj: 'kite', color: 'blue' }, 44, {}));
    ok(st.indexOf('#3C8DE8') >= 0 && st.indexOf(lineBlue) >= 0 && st.indexOf('#F3E6CC') >= 0, tag + 'blue kite → cream stamp with a blue ring');
    ok(styles(px => A.drawLantern(px, { kind: 'animal', animal: 'cow' }, 44, {})).indexOf('#B08A62') >= 0, tag + 'animal → cream stamp with the rim');
    const sc = []; const { m } = run(() => {});
    const px = new Proxy(m.ctx, { get(t, k) { if (k === 'scale') return (x, y) => { sc.push([x, y]); }; return t[k]; }, set(t, k, v) { t[k] = v; return true; } });
    A.drawLantern(px, { kind: 'obj', obj: 'ball', color: 'red' }, 48, { pop: 0.5 });
    ok(sc.some(s => s[0] > 1.1 && s[1] < 0.9), tag + 'pop < 1 squashes the stamp');
    ok(count(m => A.drawLantern(m.ctx, { kind: 'obj', obj: 'ball', color: 'red' }, 48, { swing: 0.3 }), 'rotate') >= 1, tag + 'stamp swing rotates');
  }
  ok(A.lanternH(44) === 44 && A.stampH(48) === 48, tag + 'stamp height = its diameter');
  { // small = ×0.6, wiggle rotates ±0.3 about the base, things stand on the origin (drawn above it)
    const sc = [], rot = [], ys = [];
    const { m } = run(() => {});
    const px = new Proxy(m.ctx, { get(t, k) { if (k === 'scale') return (x) => { sc.push(x); }; if (k === 'rotate') return (a) => { rot.push(a); }; if (k === 'translate') return (x, y) => { ys.push(y); }; return t[k]; }, set(t, k, v) { t[k] = v; return true; } });
    A.drawThing(px, { kind: 'obj', obj: 'ball', color: 'red', big: false }, 100, {});
    ok(Math.abs(sc[0] - 0.6) < 1e-9, tag + 'big:false scales by 0.6 (' + sc[0] + ')');
    ok(ys[0] < -40, tag + 'thing shifted up so its foot sits on the origin (' + ys[0] + ')');
    A.drawThing(px, { kind: 'obj', obj: 'ball', color: 'red' }, 100, { wiggle: 1 });
    ok(rot.some(a => Math.abs(a - 0.3) < 1e-9), tag + 'wiggle 1 rotates 0.3 rad');
  }

  // starfish layouts: n starfish, clearly separate (gap ≥ 0.6 r), inside the sign, readable on a phone
  for (let n = 1; n <= 12; n++) {
    for (const numeral of [false, true]) {
      const L = A.dotLayout(n, numeral);
      ok(L.n === n && L.pts.length === n, tag + 'layout n=' + n);
      let gap = 1e9;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) gap = Math.min(gap, Math.hypot(L.pts[i][0] - L.pts[j][0], L.pts[i][1] - L.pts[j][1]) - 2 * L.rs);
      ok(n === 1 || gap >= 0.6 * L.rs, tag + 'starfish separate n=' + n + (numeral ? ' +N' : '') + ' gap ' + gap.toFixed(2));
      if (!numeral && n < 7) ok(L.pts.every(p => Math.hypot(p[0], p[1] + 59) + L.rs <= 35), tag + 'starfish inside the disc n=' + n);
      else if (!numeral) ok(L.pts.every(p => Math.abs(p[0]) + L.rs <= 55 && p[1] - L.rs >= -50 - 35 && p[1] + L.rs <= -50 + 27), tag + 'starfish inside the board n=' + n);
      else ok(L.pts.every(p => Math.abs(p[0]) + L.rs <= 37 && p[1] - L.rs >= -60 && p[1] + L.rs <= -21), tag + 'starfish inside the tablet n=' + n);
      const big = n >= 7 ? (numeral ? 1.16 : 1.45) : 1;
      ok(2 * L.rs * 0.77 * big >= (numeral && n > 8 ? 8 : 9), tag + 'starfish readable n=' + n + (numeral ? ' +N' : '') + ' d ' + (2 * L.rs * 0.77 * big).toFixed(1));
      if (!numeral && n >= 7 && n <= 8) ok(2 * L.rs * 0.88 * big * 0.546 >= 14 - 1e-9, tag + 'iPhone starfish ≥ 14 CSS px n=' + n);
      for (let i = 1; i < n; i++) ok(L.pts[i][1] > L.pts[i - 1][1] - 1e-6 || L.pts[i][0] > L.pts[i - 1][0], tag + 'reading order n=' + n);
    }
  }

  // islands: every option and its extremes, 4 variants, sizes
  const iopts = [{}, { seed: 3 }, { seed: 0.734 }, { seed: -17 }, { rise: 0 }, { rise: 0.4 }, { rise: 1 }, { dip: 30 }, { dip: -20 }, { dip: 999 }, { dip: -999 },
    { sub: 0 }, { sub: 20 }, { sub: 60 }, { sub: 120, rise: 0.1 }, { sub: 400 }, { sub: -5 }, { water: 0 }, { water: 40 }, { water: -30 },
    { wob: 1 }, { wob: -1 }, { wob: 7 }, { sway: 2.2 }, { gold: 0.3 }, { gold: 1 }, { glow: 1 }, { glow: 0.5, active: 1 }, { active: 1, t: 3.2 }, { aim: 1 }, { aim: 0.4, active: 1 },
    { flag: 0.3, t: 1 }, { flag: 1, wind: 1, t: 2 }, { rain: 1, t: 0.7 }, { rain: 0.5, flag: 1 }, { palm: false, seed: 1 }, { stone: 0.5 }, { stone: 1, t: 2, flag: 1 },
    { alpha: 0.5 }, { alpha: 0.5, glow: 1, stone: 1, sub: 30 },
    { alpha: 1, rise: 0.5, sub: 10, dip: 10, wob: 0.5, gold: 1, glow: 1, active: 1, aim: 1, stone: 1, flag: 1, rain: 1, wind: 1, t: 1 },
    { seed: NaN, rise: NaN, dip: 'x', sub: NaN, water: NaN, wob: NaN, gold: NaN, glow: undefined, active: 'y', aim: NaN, flag: NaN, rain: NaN, wind: NaN, stone: NaN, alpha: NaN, t: NaN },
    { seed: Infinity, rise: Infinity, dip: -Infinity, sub: Infinity, water: Infinity, wob: Infinity, gold: Infinity, glow: Infinity, active: Infinity, aim: Infinity, flag: Infinity, rain: Infinity, stone: Infinity, t: Infinity }];
  for (const o of iopts) for (const S of [190, 140, 114, 570, 20]) {
    const { m, err } = run(m => A.drawIsle(m.ctx, S, o));
    ok(!err, tag + 'drawIsle threw ' + JSON.stringify(o) + (err ? err.stack : ''));
    ok(m.bad.length === 0 && m.depth() === 0 && m.calls.length > 10, tag + 'drawIsle clean ' + S + ' ' + JSON.stringify(o) + ' ' + m.bad.slice(0, 3).join(' | '));
  }
  for (let v = 0; v < 8; v++) { const { m, err } = run(m => A.drawIsle(m.ctx, 190, { seed: v })); ok(!err && m.bad.length === 0 && m.depth() === 0, tag + 'island variant ' + v); }
  ok(A.variant(3) === A.variant(7) && A.variant(3) !== A.variant(4) && A.variant(0.5) >= 0 && A.variant(0.5) < 4, tag + 'variant mapping');
  const base = count(m => A.drawIsle(m.ctx, 190, { seed: 0 }));
  ['gold', 'glow', 'active', 'stone', 'aim', 'flag', 'rain'].forEach(k => ok(count(m => A.drawIsle(m.ctx, 190, { seed: 0, [k]: 1 })) > base, tag + k + ' adds an overlay'));
  ok(count(m => A.drawIsle(m.ctx, 190, { seed: 0, rise: 0.5 })) > base, tag + 'rising: water pours off');
  ok(count(m => A.drawIsle(m.ctx, 190, { seed: 1 })) > count(m => A.drawIsle(m.ctx, 190, { seed: 1, palm: false })), tag + 'palm sprout on variant 1, palm:false removes it');
  { // the waterline: sub / dip / water move the foam ellipse (fixed waterline), deep sub hides the above-water part + foam
    const foam = o => JSON.stringify(run(m => A.drawIsle(m.ctx, 190, Object.assign({ seed: 2 }, o))).m.args.filter(a => a[0] === 'ellipse').slice(0, 4));
    ok(foam({}) !== foam({ sub: 30 }), tag + 'sub moves the waterline on the island');
    ok(foam({}) !== foam({ dip: 12 }), tag + 'dip raises the waterline');
    ok(foam({}) !== foam({ water: 30 }), tag + 'opt.water sets the waterline');
    ok(foam({ sub: 30 }) === foam({ dip: 30 }), tag + 'sub and dip both measure from the fixed waterline');
    ok(count(m => A.drawIsle(m.ctx, 190, { seed: 2, sub: 400 })) < base * 0.6, tag + 'deep under water: only the faded submerged copy');
    const ea = run(m => A.drawIsle(m.ctx, 190, { seed: 2 })).m.args.filter(a => a[0] === 'ellipse');
    ok(ea.some(a => Math.abs(a[1][1] - 10) < 1e-6), tag + 'rest waterline at 0.10·S (design units 10)');
    ok(Math.abs(A.waterY(190) - 19) < 1e-9, tag + 'waterY(190) = 19');
  }
  { const rot = []; const { m } = run(() => {});
    const px = new Proxy(m.ctx, { get(t, k) { if (k === 'rotate') return (a) => { rot.push(a); }; return t[k]; }, set(t, k, v) { t[k] = v; return true; } });
    A.drawIsle(px, 190, { wob: 1 });
    ok(rot.some(a => Math.abs(a - 0.12) < 1e-9), tag + 'wob 1 tilts the island 0.12 rad'); }
  { // the landing circle stays cream, no answer colour anywhere on a plain island (any state)
    const st = styles(px => A.drawIsle(px, 190, { seed: 1, rain: 1, flag: 1, stone: 1, aim: 1, rise: 0.5, sub: 10 }));
    ok(st.indexOf('#F6EBCF') >= 0 && st.indexOf('#EED9A8') >= 0, tag + 'landing circle + sand top painted');
    ok(!COLORS.some(c => st.indexOf(A.PALETTE[c].base) >= 0), tag + 'no answer colour on an island');
  }
  const bx = A.isleBox(190);
  ok(bx.x0 < -0.6 * 190 && bx.x1 > 0.6 * 190 && bx.y1 >= 0.4 * 190 && bx.y1 <= 0.5 * 190 && bx.y0 < -0.5 * 190, tag + 'isleBox ' + JSON.stringify(bx));
  ok(A.padRx(190) > 0.30 * 190 + 4 && A.padRx(190) < 0.5 * 190 && A.padRy(190) > 15, tag + 'landPt ±0.30·S lies on the landing circle');
  ok(count(m => A.drawIsle(m.ctx, 190, { alpha: 0 })) === 0 && count(m => A.drawIsle(m.ctx, 0, {})) === 0, tag + 'alpha 0 / S 0 draws nothing');

  // map, slingshot, trail / aim / puffs / glints / ripples / splashes / wave
  const arc = []; for (let i = 0; i < 40; i++) arc.push({ x: 200 + i * 16, y: 500 - Math.sin(i / 39 * Math.PI) * 260 });
  const MAPR = { x0: 30, y0: 40, x1: 250, y1: 190 }, SLOTS = [0, 1, 2, 3].map(i => ({ x: 30 + 220 * (0.24 + 0.17 * i), y: 40 + 150 * (i % 2 ? 0.36 : 0.62) })), MX = { x: 224, y: 91 };
  const LAY = { pad: { x: 200, y: 650 }, sling: { lx: 130, ly: 530, rx: 270, ry: 530, postY: 680 }, W: 1280, H: 720 };
  const scene = [
    ['drawTrail', m => [0, 0.5, 1, NaN, 7].forEach(lit => A.drawTrail(m.ctx, arc, { lit, t: 1.2, night: 0.5 }))],
    ['drawTrail arrays / odd', m => { A.drawTrail(m.ctx, arc.map(p => [p.x, p.y]), {}); A.drawTrail(m.ctx, [{ x: 1, y: 2 }], { lit: 0.5 }); A.drawTrail(m.ctx, [{ x: NaN, y: 1 }, null, { x: 5, y: 5 }, { x: 5, y: 5 }, { x: 90, y: 5 }], { t: NaN, alpha: NaN, lit: 0.5, night: NaN }); }],
    ['drawAim', m => { A.drawAim(m.ctx, arc.slice(0, 18), { t: 1.2, alpha: 0.8 }); A.drawAim(m.ctx, arc.map(p => [p.x, p.y]), { snapped: 1 }); A.drawAim(m.ctx, [{ x: NaN, y: 1 }, null, { x: 5, y: 5 }, { x: 50, y: 5 }], { t: NaN, alpha: NaN, snapped: NaN }); A.drawAim(m.ctx, [{ x: 3, y: 3 }, { x: 3, y: 3 }], { t: Infinity }); }],
    ['drawVine map', m => { [[0, 0, 0], [2.4, 0.5, 0.5], [9, 1, 1], [NaN, NaN, NaN]].forEach(q => A.drawVine(m.ctx, MAPR, { slots: SLOTS, mapX: MX, t: q[0], lit: q[1], x: q[2], wind: q[1], rain: q[2] })); }],
    ['drawVine defaults / odd', m => { A.drawVine(m.ctx, MAPR); A.drawVine(m.ctx, MAPR, { slots: [SLOTS[0]] }); A.drawVine(m.ctx, MAPR, { slots: [null, { x: NaN }], mapX: { x: NaN } }); A.drawVine(m.ctx, { x0: NaN, y0: 'a', x1: 3, y1: 2 }, { postY: NaN }); A.drawMap(m.ctx, MAPR, { alpha: 0.5, postY: 40 }); }],
    ['drawVine legacy', m => { A.drawVine(m.ctx, 140, 40, 400, { t: 1 }); A.drawVine(m.ctx, 44, 100, 90); A.drawVine(m.ctx, NaN, NaN, NaN, {}); }],
    ['drawPlatform', m => { [{}, { pouch: { x: 120, y: 640 }, stretch: 1, t: 2 }, { pouch: { x: 200, y: 580 }, wob: 1, t: 0.3 }, { glow: 1, t: 1 }, { pouch: { x: NaN, y: 3 }, stretch: NaN, wob: NaN, t: NaN }].forEach(o => A.drawPlatform(m.ctx, LAY, o)); }],
    ['drawPlatform pad / legacy', m => { A.drawPlatform(m.ctx, { pad: { x: 200, y: 650 } }, {}); A.drawPlatform(m.ctx, {}); A.drawPlatform(m.ctx, 60, 272, 600, { padX: 150 }); A.drawPlatform(m.ctx, 300, 100, 600); A.drawPlatform(m.ctx, NaN, NaN, NaN); A.drawSling(m.ctx, LAY); }],
    ['drawSlingFront', m => { [{}, { pouch: { x: 120, y: 640 }, stretch: 1 }, { wob: -1, t: 0.2 }, { alpha: 0.5 }, { pouch: { x: 200, y: 542 } }, { stretch: NaN, wob: Infinity, t: NaN }].forEach(o => A.drawSlingFront(m.ctx, LAY, o)); A.drawSlingFront(m.ctx, 60, 272); }],
    ['drawPuff', m => { [1, 6, 20].forEach(r => { A.drawPuff(m.ctx, 10, 20, r, 0.7); ['puff', 'spark', 'bubble', 'drop', 'leaf'].forEach(k => A.drawPuff(m.ctx, 10, 20, r, 0.8, k)); }); A.drawPuff(m.ctx, NaN, NaN, 5, NaN, 'x'); }],
    ['drawFirefly (glint)', m => { [1, 4, 9].forEach(r => A.drawFirefly(m.ctx, 30, 40, r, 0.8)); A.drawFirefly(m.ctx, NaN, NaN, 4); A.drawGlint(m.ctx, 1, 2, 3, 1); }],
    ['drawRipple', m => { [2, 10, 40, 120].forEach(r => A.drawRipple(m.ctx, 30, 40, r, 0.7)); A.drawRipple(m.ctx, NaN, NaN, NaN, NaN); }],
    ['drawSplash', m => { [0, 0.1, 0.3, 0.5, 0.7, 0.95].forEach(k => A.drawSplash(m.ctx, 30, 40, 70, k)); A.drawSplash(m.ctx, NaN, NaN, NaN, NaN); A.drawSplash(m.ctx, 0, 0, 10, 0.2); }],
    ['drawWave', m => { [0.1, 0.3, 0.5, 0.7, 0.9].forEach(k => [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0.3, y: 1 }, { x: 0, y: 0 }, { x: NaN, y: NaN }, null].forEach(d => A.drawWave(m.ctx, LAY, k, d))); A.drawWave(m.ctx, {}, 0.5); A.drawWave(m.ctx, { W: NaN, H: NaN }, 0.5, { x: 1 }); }],
    ['drawHomeBadges', m => A.HOMES.concat(['moon']).forEach(h => A.drawHomeBadge(m.ctx, h, 46, { a: 0.7, pop: 0.5 }))],
    ['drawHomeBadge default', m => A.drawHomeBadge(m.ctx, 'sea')],
    ['drawIcon color', m => COLORS.concat(['mauve']).forEach(c => A.drawIcon(m.ctx, { kind: 'color', color: c }, 120))],
    ['drawIcon number', m => [0, 1, 3, 5, 6, 10, 12, 20, NaN].forEach(n => A.drawIcon(m.ctx, { kind: 'number', n }, 120))],
    ['drawIcon home', m => A.HOMES.forEach(h => A.drawIcon(m.ctx, { kind: 'home', home: h }, 120))],
    ['drawIcon size', m => { A.drawIcon(m.ctx, { kind: 'size', big: true }, 120); A.drawIcon(m.ctx, { kind: 'size', big: false }, 120); A.drawIcon(m.ctx, { kind: 'size', big: false, thing: { kind: 'animal', animal: 'pig' } }, 120); }],
    ['drawIcon letter', m => A.drawIcon(m.ctx, { kind: 'letter', text: 'Q' }, 120)],
    ['drawIcon things', m => things.forEach(t => A.drawIcon(m.ctx, t, 120))],
    ['drawIcon unknown', m => A.drawIcon(m.ctx, { kind: '??' }, 120)],
    ['drawHintHand', m => [0, 0.5, 1].forEach(p => A.drawHintHand(m.ctx, 100, 200, p, 1))],
    ['drawHintHand alpha', m => A.drawHintHand(m.ctx, 100, 200, 0.3, 0.5, 80)]
  ];
  for (const [n, f] of scene) clean(tag, n, f, 5);
  { // trail: a dot every ~22 px; lit adds the spark head; no per-dot gradients
    const L = A.trailLength(arc);
    ok(L > 600 && L < 1200, tag + 'trailLength ' + L.toFixed(0));
    const dots = count(m => A.drawTrail(m.ctx, arc, { lit: 0 }), 'arc');
    ok(Math.abs(dots / 3 - (Math.floor(L / 22) + 1)) <= 1, tag + 'one dot every 22 px (' + dots / 3 + ' dots for ' + L.toFixed(0) + ' px)');
    ok(count(m => A.drawTrail(m.ctx, arc, { lit: 0.5 })) > count(m => A.drawTrail(m.ctx, arc, { lit: 0 })), tag + 'lit draws the spark head');
    ok(count(m => A.drawTrail(m.ctx, arc, { lit: 0.5 }), 'createRadialGradient') === 0, tag + 'trail: no per-dot gradients');
    ok(count(m => A.drawTrail(m.ctx, arc, { alpha: 0 })) === 0 && count(m => A.drawTrail(m.ctx, [], {})) === 0, tag + 'trail alpha 0 / empty draws nothing');
  }
  { // aim: round dots growing towards the landing; snapped → warm gold
    const radii = run(m => A.drawAim(m.ctx, arc.slice(0, 18), {})).m.args.filter(a => a[0] === 'arc').map(a => a[1][2]);
    ok(radii.length > 8 && radii[radii.length - 3] > radii[1], tag + 'aim dots grow towards the landing');
    ok(styles(px => A.drawAim(px, arc.slice(0, 18), { snapped: 1 })).indexOf('#FFCC55') >= 0 && styles(px => A.drawAim(px, arc.slice(0, 18), {})).indexOf('#FFCC55') < 0, tag + 'snapped aim turns warm gold');
    ok(count(m => A.drawAim(m.ctx, arc.slice(0, 18), { t: 0 })) > 0 && count(m => A.drawAim(m.ctx, arc.slice(0, 18), { alpha: 0 })) === 0, tag + 'aim alpha 0 draws nothing');
  }
  { // map: route through Coco's beach → slots → X; lit / X add drawing; legacy = 220 × 150 around x
    const R = A.mapRoute(MAPR, SLOTS, MX);
    SLOTS.forEach((s, i) => ok(R.some(p => Math.hypot(p.x - s.x, p.y - s.y) < 1e-6), tag + 'route passes stop ' + i));
    ok(Math.hypot(R[R.length - 1].x - MX.x, R[R.length - 1].y - MX.y) < 1e-6, tag + 'route ends at the X');
    ok(R.every(p => p.x >= MAPR.x0 && p.x <= MAPR.x1 && p.y >= MAPR.y0 && p.y <= MAPR.y1), tag + 'route stays on the map');
    const D = A.mapRoute(MAPR); ok(D.length > 20 && D.every(p => isFinite(p.x) && isFinite(p.y)), tag + 'default route');
    const mb = count(m => A.drawVine(m.ctx, MAPR, { slots: SLOTS, mapX: MX }));
    ok(count(m => A.drawVine(m.ctx, MAPR, { slots: SLOTS, mapX: MX, lit: 0.5 })) > mb, tag + 'lit draws the bright route');
    ok(count(m => A.drawVine(m.ctx, MAPR, { slots: SLOTS, mapX: MX, x: 1 })) > mb, tag + 'X sparkles');
    ok(styles(px => A.drawVine(px, MAPR, {})).indexOf('#F1E2BD') >= 0, tag + 'parchment colour');
    ok(!COLORS.some(c => styles(px => A.drawVine(px, MAPR, { lit: 1, x: 1 })).indexOf(A.PALETTE[c].base) >= 0), tag + 'map uses no answer colour (red-free X)');
    const legacy = JSON.stringify(run(m => A.drawVine(m.ctx, 140, 40, 400, {})).m.args), obj = JSON.stringify(run(m => A.drawVine(m.ctx, { x0: 30, y0: 40, x1: 250, y1: 190 }, { postY: 400 })).m.args);
    ok(legacy === obj, tag + 'legacy drawVine(x, y0, y1) = a 220 × 150 map centred on x, post to y1');
  }
  { // slingshot: geometry, stretch thins the band, wobble moves it, legacy / pad forms derive the same posts
    const G = A.slingPoints(LAY, {});
    ok(Math.abs(G.pouch.x - 200) < 1e-9 && Math.abs(G.pouch.y - 580) < 1e-9, tag + 'default pouch 50 px under the tips');
    ok(Math.abs((G.ends[0].x + G.ends[1].x) / 2 - G.pouch.x) < 1e-9 && G.ends[0].x < G.ends[1].x, tag + 'pouch ends left / right of the pouch');
    const G2 = A.slingPoints(LAY, { pouch: { x: 100, y: 660 } });
    ok(G2.u.x > 0 && G2.u.y < 0, tag + 'pulled down-left → the band points up-right');
    ok(JSON.stringify(A.slingPoints({ pad: { x: 200, y: 650 } }).tips) === JSON.stringify(G.tips), tag + 'layout.pad derives the sling tips');
    const widths = o => { const ws = []; const { m } = run(() => {}); const px = new Proxy(m.ctx, { set(t, k, v) { if (k === 'lineWidth') ws.push(v); t[k] = v; return true; }, get(t, k) { return t[k]; } }); A.drawSlingFront(px, LAY, o); return Math.max(...ws); };
    ok(widths({ stretch: 1 }) < widths({ stretch: 0 }), tag + 'stretch thins the band');
    const geo = o => JSON.stringify(run(m => A.drawSlingFront(m.ctx, LAY, o)).m.args.filter(a => a[0] === 'quadraticCurveTo').slice(0, 2));
    ok(geo({ wob: 1, t: 0.3 }) !== geo({ wob: 0, t: 0.3 }), tag + 'wob moves the band');
    ok(count(m => A.drawPlatform(m.ctx, LAY, { glow: 1 })) > count(m => A.drawPlatform(m.ctx, LAY, {})), tag + 'sling glow');
    ok(JSON.stringify(run(m => A.drawPlatform(m.ctx, 130, 270, 650, {})).m.args.slice(0, 40)) === JSON.stringify(run(m => A.drawPlatform(m.ctx, { pad: { x: 200, y: 650 } }, {})).m.args.slice(0, 40)), tag + 'legacy drawPlatform(x0, x1, y) = pad form');
    const st = styles(px => { A.drawPlatform(px, LAY, {}); A.drawSlingFront(px, LAY, {}); });
    ok(st.indexOf('#7C8E4E') >= 0 && st.indexOf('#B89470') >= 0 && st.indexOf('#8A6A4E') >= 0, tag + 'kelp band, driftwood posts, leather pouch');
  }
  { // puffs: four distinct kinds; ripples / splashes / wave life
    const sk = k => JSON.stringify(run(m => A.drawPuff(m.ctx, 10, 10, 8, 1, k)).m.args.slice(0, 12));
    ok(new Set(['puff', 'spark', 'bubble', 'drop'].map(sk)).size === 4, tag + 'puff / spark / bubble / drop are distinct');
    const ry = run(m => A.drawRipple(m.ctx, 0, 0, 40, 1)).m.args.filter(a => a[0] === 'ellipse')[0];
    ok(ry && Math.abs(ry[1][3] / ry[1][2] - 0.35) < 1e-9, tag + 'ripple flatten 0.35');
    ok(count(m => A.drawSplash(m.ctx, 0, 0, 60, 1)) === 0 && count(m => A.drawSplash(m.ctx, 0, 0, 60, 0.2)) > count(m => A.drawSplash(m.ctx, 0, 0, 60, 0.8)), tag + 'splash: crown early, gone at k 1');
    ok(count(m => A.drawWave(m.ctx, LAY, 0)) === 0 && count(m => A.drawWave(m.ctx, LAY, 1)) === 0 && count(m => A.drawWave(m.ctx, LAY, 0.5)) > 50, tag + 'wave only while 0 < k < 1');
    ok(count(m => A.drawRipple(m.ctx, 0, 0, 10, 0)) === 0 && count(m => A.drawRipple(m.ctx, 0, 0, 0, 1)) === 0, tag + 'ripple a 0 / r 0 draws nothing');
  }
  ok(count(m => { A.drawHintHand(m.ctx, 0, 0, 0, 0); A.drawPuff(m.ctx, 0, 0, 3, 0); A.drawFirefly(m.ctx, 0, 0, 3, 0); A.drawHomeBadge(m.ctx, 'farm', 40, { a: 0 }); A.drawThing(m.ctx, { kind: 'obj' }, 0);
    A.drawThing(m.ctx, { kind: 'obj' }, 90, { alpha: 0 }); A.drawLantern(m.ctx, { kind: 'obj' }, 0); A.drawLantern(m.ctx, { kind: 'obj' }, 48, { alpha: 0 }); A.drawVine(m.ctx, MAPR, { alpha: 0 });
    A.drawSlingFront(m.ctx, LAY, { alpha: 0 }); A.drawAim(m.ctx, [], {}); A.drawAim(m.ctx, [{ x: 1, y: 1 }, { x: 9, y: 9 }], { alpha: 0 }); A.drawPuff(m.ctx, 0, 0, 0, 1); A.drawFirefly(m.ctx, 0, 0, 0, 1); }) === 0, tag + 'alpha 0 / size 0 draws nothing');
  try { A.drawThing(null, { kind: 'obj' }, 90); A.drawThing(mockCtx().ctx, null, 90); A.drawIsle(null, 150); A.drawLantern(null); A.drawLantern(mockCtx().ctx, null, 48);
    A.drawVine(null); A.drawPlatform(null); A.drawSlingFront(null); A.drawTrail(null); A.drawTrail(mockCtx().ctx, null); A.drawAim(null); A.drawAim(mockCtx().ctx, null); A.drawPuff(null); A.drawFirefly(null);
    A.drawRipple(null); A.drawSplash(null); A.drawWave(null); A.drawHomeBadge(null); A.drawIcon(null); A.drawIcon(mockCtx().ctx, null); A.drawHintHand(null); ok(true, ''); }
  catch (e) { ok(false, tag + 'null args threw ' + e.message); }
  ok(A.thingKey({ kind: 'obj', obj: 'kite', color: 'red' }) !== A.thingKey({ kind: 'obj', obj: 'kite', color: 'blue' }), tag + 'thingKey distinct colour');
  ok(A.thingKey({ kind: 'dots', n: 2 }) !== A.thingKey({ kind: 'dots', n: 3 }) && A.thingKey({ kind: 'dots', n: 2 }) !== A.thingKey({ kind: 'dots', n: 2, numeral: true }), tag + 'thingKey distinct n / numeral');
  ok(A.thingKey({ kind: 'obj', obj: 'ball', color: 'red', big: false }) !== A.thingKey({ kind: 'obj', obj: 'ball', color: 'red' }), tag + 'thingKey distinct size');

  if (withP2D) {
    A.clearCache();
    const t = { kind: 'obj', obj: 'umbrella', color: 'green' };
    const before = p2dCount; A.drawThing(mockCtx().ctx, t, 90, { glow: 0.5 }); A.drawIsle(mockCtx().ctx, 150, { seed: 2 }); A.drawThing(mockCtx().ctx, { kind: 'dots', n: 5 }, 90); A.drawLantern(mockCtx().ctx, t, 48); const first = p2dCount - before;
    const mid = p2dCount; for (let i = 0; i < 5; i++) { A.drawThing(mockCtx().ctx, t, 90 + i * 7, { wiggle: i / 5 }); A.drawIsle(mockCtx().ctx, 150 + i, { seed: 2, dip: i, sub: i }); A.drawThing(mockCtx().ctx, { kind: 'dots', n: 5 }, 90 + i); A.drawLantern(mockCtx().ctx, t, 48, { swing: i / 9 }); } const again = p2dCount - mid;
    ok(first > 0 && again === 0, tag + 'Path2D cache reused (first ' + first + ', again ' + again + ')');
    A.clearCache();
  }

  // animal images via CR.Assets: feet at the origin
  const imgCow = { tag: 'cow' };
  CR.Assets = { has: k => k === 'animals/cow', sprite: () => imgCow, img: () => null };
  { const { m } = run(m => A.drawThing(m.ctx, { kind: 'animal', animal: 'cow' }, 90, {})); ok(m.images[0] === imgCow, tag + 'animal uses CR.Assets image'); }
  { const { m } = run(m => A.drawThing(m.ctx, { kind: 'animal', animal: 'pig' }, 90, {})); ok(m.images.length === 0 && m.calls.filter(c => c === 'fill').length > 3, tag + 'missing image → placeholder'); }
  { const { m } = run(m => A.drawLantern(m.ctx, { kind: 'animal', animal: 'cow' }, 48, {})); ok(m.images[0] === imgCow && m.bad.length === 0, tag + 'animal stamp uses the image'); }
  CR.Assets = { img: k => (k === 'animals/lion' ? imgCow : null) };
  { const { m } = run(m => A.drawThing(m.ctx, { kind: 'animal', animal: 'lion' }, 90, { glow: 1 })); ok(m.images[0] === imgCow && m.bad.length === 0 && m.depth() === 0, tag + 'CR.Assets.img() fallback'); }
  CR.Assets = { has() { throw new Error('boom'); } };
  { const { m } = run(m => A.drawThing(m.ctx, { kind: 'animal', animal: 'duck' }, 90, {})); ok(m.depth() === 0 && m.calls.length > 10, tag + 'broken CR.Assets → placeholder'); }
  delete CR.Assets;
  A.clearCache();
}

console.log((fails ? 'FAILED ' : 'ok ') + passes + ' passed, ' + fails + ' failed (isle_art)');
process.exit(fails ? 1 : 0);
