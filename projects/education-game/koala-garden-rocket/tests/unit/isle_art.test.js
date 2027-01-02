// Mika's Garden Rocket — unit test for KG.IsleArt (game/js/isle_art.js), plain node, no browser, no deps.
// A recording mock 2D context checks every call; Path2D is stubbed. Checks: public API (DESIGN §4.3), exact palette + pad /
// isle hex, outline contrast on the cream pad, every thing kind / obj / colour / shape / strawberries n 1–12 (± numeral) / tile /
// animal / icon / lantern / isle option extreme draws without throwing and actually draws, no NaN / Infinity / undefined
// reaches the context, save/restore balanced, strawberry layouts separate + inside the sign, isle options visibly change the
// drawing, trail / aim / puffs / sparkles / snowflakes / lantern cord / roof slab, Path2D cache reused, animal images via KG.Assets, node-safe load.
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

// node-safe load: no window / document (plain global), keeps an existing KG, no DOM touched at load
try {
  const sb = { console, Math }; sb.global = sb; vm.createContext(sb); vm.runInContext(SRC, sb);
  ok(sb.KG && sb.KG.IsleArt, 'loads with no window (global fallback)');
  const sb2 = load(false, { KG: { keep: 1 } });
  ok(sb2.KG.keep === 1 && sb2.KG.IsleArt, 'keeps an existing KG namespace');
  let touched = false;
  const sb3 = { console, Math }; sb3.window = sb3;
  Object.defineProperty(sb3, 'document', { get() { touched = true; return undefined; } });
  Object.defineProperty(sb3, 'OffscreenCanvas', { get() { touched = true; return undefined; } });
  vm.createContext(sb3); vm.runInContext(SRC, sb3);
  ok(!touched, 'no document / OffscreenCanvas access at load');
} catch (e) { ok(false, 'node-safe load threw: ' + e.message); }

const COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
for (const withP2D of [false, true]) {
  const sb = load(withP2D), KG = sb.KG, A = KG && KG.IsleArt, tag = withP2D ? '[Path2D] ' : '[no Path2D] ';
  ok(!!A, tag + 'KG.IsleArt exists');
  if (!A) continue;
  ['drawIsle', 'drawThing', 'drawLantern', 'drawVine', 'drawPlatform', 'drawTrail', 'drawAim', 'drawPuff', 'drawFirefly', 'drawHomeBadge',
    'drawIcon', 'drawHintHand', 'drawSnowflake', 'dotLayout', 'thingTop', 'lanternH', 'isleBox', 'padRx', 'padRy', 'variant', 'trailLength',
    'pal', 'lineOf', 'contrast', 'thingKey', 'clearCache'].forEach(f => ok(typeof A[f] === 'function', tag + 'function ' + f));
  const want = { red: '#E84A4A/#A8282E/#F7A0A0', blue: '#3C8DE8/#1F5BA8/#A6CCF5', yellow: '#FFD23F/#C99A12/#FFEB9C',
    green: '#4CC26B/#2A8343/#A8E6B8', orange: '#FF9A2E/#C4650C/#FFCB8E', purple: '#8E44AD/#6840A8/#D2BDF3', pink: '#FF8FC0/#C9558A/#FFCCE2' };
  COLORS.forEach(c => { const p = A.PALETTE[c]; ok(p && [p.base, p.dark, p.light].join('/') === want[c], tag + 'palette ' + c); });
  ok(A.PAD.top === '#F2E3B8' && A.PAD.ring === '#D9C58E' && A.PAD.line === '#A98F5A' && A.GOLD === '#F4D27A', tag + 'honey-cream disc hex (DESIGN §00)');
  ok(A.ISLE.petal === '#FBF5EA' && A.ISLE.petalLine === '#C9B89A' && A.ISLE.blush === '#F6E2D8' && A.ISLE.butter === '#F8EFD0' && A.ISLE.lilac === '#ECE6EE'
    && A.ISLE.sepal === '#8FAE78' && A.ISLE.sepalLine === '#5E7A52' && A.ISLE.stem === '#8FAE78', tag + 'giant flower hex (DESIGN §00)');
  ok(A.SIGN.base === '#F3E6CC' && A.SIGN.line === '#9C7A5A' && A.COCO.base === '#D9534F' && A.COCO.line === '#A33A36' && A.COCO.leaf === '#8FAE78', tag + 'plant label + strawberry hex (DESIGN §00)');
  ok(A.DECK.top === '#C9A577' && A.DECK.line === '#86653F' && A.DECK.bark === '#8E6A50', tag + 'deck planks + stump hex (DESIGN §00)');
  ok(A.STONE_FOLD === 0.55 && [0, 1, 2, 3].every(v => A.petalCount(v) >= 10 && A.petalCount(v) <= 14), tag + 'stone fold .55, 10–14 petals');
  ok(A.SNOW.base === '#F7FBFF' && A.SNOW.glow === '#B9D3EE', tag + 'snow hex (DESIGN §0; glow deepened, visual QA P2-7)');
  { // the isle / sign / cord / slab never use an answer colour (strawberries + the things themselves may)
    const ANS = ['#E84A4A', '#3C8DE8', '#FFD23F', '#4CC26B', '#FF9A2E', '#8E44AD', '#FF8FC0'];
    const used = [].concat(styles(px => { A.drawIsle(px, 190, { night: 1, stone: 1, gold: 1, glow: 1, active: 1 }); A.drawIsle(px, 190, { seed: 2 }); A.drawVine(px, 44, 100, 400, {}); A.drawPlatform(px, 60, 272, 600, { glow: 1 });
      A.drawIsle(px, 190, { fold: 0.5, wet: 1, snow: 1, stem: 120, wob: 1 }); A.drawIsle(px, 190, { fold: 1 }); A.drawThing(px, { kind: 'tile', text: 'A' }, 100, { direct: true }); A.drawLantern(px, { kind: 'animal', animal: 'cow' }, 48, { night: 1 }); A.drawLantern(px, { kind: 'dots', n: 3 }, 48, {}); A.drawPuff(px, 1, 1, 5, 1, 'drop'); A.drawSnowflake(px, 10, 10, 9, 1); A.drawFirefly(px, 5, 5, 4, 1); }));
    ok(!used.some(c => typeof c === 'string' && ANS.indexOf(c.toUpperCase()) >= 0), tag + 'no answer colour on flower / label / jar string / deck / snow');
    ok(Object.keys(A.ISLE).every(k => ANS.indexOf(String(A.ISLE[k]).toUpperCase()) < 0), tag + 'ISLE palette free of answer colours');
  }
  ok(A.OBJS.join() === 'flower,umbrella,ball,can,boot', tag + 'objs (kite → can, drum → boot)');
  ok(A.SHAPES.join() === 'circle,square,triangle,star,heart,oval,rect,diamond', tag + 'shapes');
  ok(A.HOMES.join() === 'farm,sea,ice,jungle,savanna', tag + 'homes');
  ok(A.KINDS.join() === 'obj,shape,dots,tile,animal', tag + 'kinds');
  ok(A.SMALL === 0.6, tag + 'small = 0.6');
  ok(A.pal('red').base === '#E84A4A' && A.pal('nope') === null, tag + 'pal lookup (fallback while KG.PALETTE is undefined)');
  KG.PALETTE = { red: { base: '#123456', dark: '#000000', light: '#FFFFFF' }, blue: { base: 'oops' } };
  ok(A.pal('red').base === '#123456' && A.pal('blue').base === '#3C8DE8', tag + 'KG.PALETTE used when valid, fallback when broken');
  delete KG.PALETTE;
  COLORS.forEach(c => { const l = A.lineOf(c), k = A.contrast(l, A.PAD.top); ok(k >= 3, tag + 'outline contrast on the pad ' + c + ' ' + l + ' ' + k.toFixed(2) + ':1'); });
  ok(A.contrast(A.COCO.line, A.SIGN.base) >= 3.5, tag + 'strawberry outline contrast on the sign ' + A.contrast(A.COCO.line, A.SIGN.base).toFixed(2));
  ok(A.contrast(A.COCO.base, A.SIGN.base) >= 2, tag + 'strawberry fill stands off the cream sign ' + A.contrast(A.COCO.base, A.SIGN.base).toFixed(2));
  ok(A.contrast('#FFFFFF', '#000000') > 20.9, tag + 'contrast formula');
  ok(A.ISLE.stem !== '#4CC26B' && A.ISLE.sepal !== '#4CC26B' && A.COCO.base !== '#E84A4A', tag + 'stem / sepals not answer green, strawberries not answer red');
  COLORS.forEach(c => { const l = A.lineOf(c); ok(A.contrast(l, A.PAD.top) >= 3, tag + 'answer ' + c + ' pops on the disc (outline ' + A.contrast(l, A.PAD.top).toFixed(2) + ':1)'); });

  const things = [].concat(
    ...A.OBJS.map(o => COLORS.map(c => ({ kind: 'obj', obj: o, color: c }))),
    [{ kind: 'obj' }, { kind: 'obj', obj: 'rocket', color: 'mauve' }, { kind: 'obj', obj: 'mug', color: 'red' }, { kind: 'obj', obj: 'lantern', color: 'blue' }],
    ...A.SHAPES.map(s => COLORS.map(c => ({ kind: 'shape', shape: s, color: c }))), [{ kind: 'shape', shape: 'blob' }],
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 0, 13, -2, NaN].map(n => ({ kind: 'dots', n })),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => ({ kind: 'dots', n, numeral: true })),
    ['A', 'a', 'Đ', '3+2', '7−4', '7-4', '10+10', '12−5', '20', '9', '', 'WWWWWWWW'].map(text => ({ kind: 'tile', text })), [{ kind: 'tile', n: 15 }, { kind: 'tile' }],
    A.ANIMALS.concat(['dragon']).map(a => ({ kind: 'animal', animal: a })),
    [{ kind: 'obj', obj: 'can', color: 'green', big: false }, { kind: 'obj', obj: 'kite', color: 'red' }, { kind: 'obj', obj: 'drum', color: 'blue' }, { kind: 'animal', animal: 'sheep', big: false }, { kind: 'dots', n: 3, big: false }, { kind: 'mystery' }]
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
    // lanterns for every thing, swing / glow / night extremes
    for (const lo of [{}, { swing: 0.4, t: 2.3 }, { swing: -1, glow: 1, night: 1 }, { glow: 0.5, night: 0.5, alpha: 0.6 },
      { swing: NaN, t: NaN, glow: NaN, night: NaN, alpha: NaN }, { swing: Infinity, t: -Infinity, glow: Infinity, night: -Infinity }]) {
      const { m, err } = run(m => A.drawLantern(m.ctx, t, 48, lo));
      ok(!err && m.bad.length === 0 && m.depth() === 0 && m.calls.length > 10, tag + 'drawLantern ' + JSON.stringify(t) + ' ' + JSON.stringify(lo) + ' ' + (err ? err.stack : m.bad.slice(0, 3).join(' | ')));
    }
  }
  const count = (f, what) => { const { m } = run(f); return what ? m.calls.filter(c => c === what).length : m.calls.length; };
  ok(count(m => A.drawThing(m.ctx, { kind: 'dots', n: 4 }, 105, { count: 4 })) > count(m => A.drawThing(m.ctx, { kind: 'dots', n: 4 }, 105, {})), tag + 'count rings strawberries');
  ok(count(m => A.drawThing(m.ctx, { kind: 'obj', obj: 'boot', color: 'red' }, 105, { glow: 1 })) > count(m => A.drawThing(m.ctx, { kind: 'obj', obj: 'boot', color: 'red' }, 105, {})), tag + 'glow adds a halo');
  ok(count(m => A.drawThing(m.ctx, { kind: 'tile', text: 'A' }, 105, {}), 'fillText') >= 1, tag + 'tile draws its text');
  ok(count(m => A.drawThing(m.ctx, { kind: 'dots', n: 3, numeral: true }, 105, {}), 'fillText') === 1 && count(m => A.drawThing(m.ctx, { kind: 'dots', n: 3 }, 105, {}), 'fillText') === 0, tag + 'numeral only when asked');
  ok(count(m => A.drawThing(m.ctx, { kind: 'dots', n: 3 }, 105, { numeral: true }), 'fillText') === 1, tag + 'opt.numeral adds the numeral');
  ok(count(m => A.drawThing(m.ctx, { kind: 'obj', obj: 'ball' }, 105, {})) > count(m => A.drawThing(m.ctx, { kind: 'obj', obj: 'ball' }, 105, { shadow: false })), tag + 'contact shadow on by default');
  ok(count(m => A.drawLantern(m.ctx, { kind: 'dots', n: 4 }, 48, {}), 'fillText') === 1, tag + 'strawberry lantern shows its numeral');
  ok(count(m => A.drawLantern(m.ctx, { kind: 'tile', text: '3+2' }, 48, {}), 'fillText') === 1, tag + 'tile lantern shows its text');
  // can and boot are distinct drawings (not a fallback ball)
  const sig = t => JSON.stringify(run(m => A.drawThing(m.ctx, t, 100, { direct: true })).m.args.slice(0, 60));
  ok(sig({ kind: 'obj', obj: 'umbrella', color: 'red' }) !== sig({ kind: 'obj', obj: 'ball', color: 'red' }) && sig({ kind: 'obj', obj: 'umbrella', color: 'red' }) !== sig({ kind: 'obj', obj: 'flower', color: 'red' }), tag + 'umbrella has its own drawing');
  ok(sig({ kind: 'obj', obc: 'umbrella', color: 'red' }) === sig({ kind: 'obj', obj: 'umbrella', color: 'red' }) && A.thingKey({ kind: 'obj', obc: 'can', color: 'red' }) === A.thingKey({ kind: 'obj', obj: 'can', color: 'red' }), tag + 'obc is an alias of obj (content.js uses it)');
  ok(styles(px => A.drawThing(px, { kind: 'obj', obj: 'umbrella', color: 'purple' }, 100, {})).indexOf('#8E44AD') >= 0, tag + 'purple umbrella painted purple');
  const can = { kind: 'obj', obj: 'can', color: 'red' }, boot = { kind: 'obj', obj: 'boot', color: 'red' }, ball = { kind: 'obj', obj: 'ball', color: 'red' };
  ok(sig(can) !== sig(ball) && sig(boot) !== sig(ball) && sig(can) !== sig(boot), tag + 'can / boot have their own drawings');
  ok(sig({ kind: 'obj', obj: 'kite', color: 'red' }) === sig(ball) && sig({ kind: 'obj', obj: 'drum', color: 'red' }) === sig(ball), tag + 'old kite / drum ids fall back (removed)');
  ok(styles(px => A.drawThing(px, { kind: 'obj', obj: 'can', color: 'blue' }, 100, {})).indexOf('#3C8DE8') >= 0, tag + 'blue can painted blue');
  ok(styles(px => A.drawThing(px, { kind: 'obj', obj: 'boot', color: 'orange' }, 100, {})).indexOf('#FF9A2E') >= 0, tag + 'orange boot painted orange');
  ok(styles(px => A.drawThing(px, { kind: 'obj', obj: 'can', color: 'blue' }, 100, {})).indexOf('#F6EBD6') >= 0 && styles(px => A.drawThing(px, { kind: 'obj', obj: 'boot', color: 'blue' }, 100, {})).indexOf('#F6EBD6') >= 0, tag + 'cream rose / sole + band');
  ok(styles(px => A.drawThing(px, { kind: 'dots', n: 3 }, 100, {})).indexOf(A.COCO.base) >= 0 && styles(px => A.drawThing(px, { kind: 'dots', n: 3 }, 100, {})).indexOf(A.COCO.seed) >= 0, tag + 'strawberries berry red with cream seeds');
  { // the lantern paper IS the thing's colour (colour things), warm cream otherwise
    ok(styles(px => A.drawLantern(px, { kind: 'obj', obj: 'can', color: 'blue' }, 48, {})).length > 5, tag + 'lantern styles recorded');
    const lineBlue = A.lineOf('blue');
    ok(styles(px => A.drawLantern(px, { kind: 'obj', obj: 'can', color: 'blue' }, 48, {})).indexOf(lineBlue) >= 0, tag + 'blue can → blue-outlined jar');
    ok(styles(px => A.drawLantern(px, { kind: 'obj', obj: 'boot', color: 'green' }, 48, {})).indexOf(A.lineOf('green')) >= 0, tag + 'green boot → a green jar');
    ok(styles(px => A.drawLantern(px, { kind: 'animal', animal: 'cow' }, 48, {})).indexOf(A.JAR.cloth) >= 0, tag + 'jar has the cream cloth lid');
    ok(styles(px => A.drawLantern(px, { kind: 'animal', animal: 'cow' }, 48, {})).indexOf('#B08A52') >= 0, tag + 'animal → warm glass jar');
    ok(count(m => A.drawLantern(m.ctx, { kind: 'obj', obj: 'ball', color: 'red' }, 48, { swing: 0.3 }), 'rotate') >= 1, tag + 'lantern swings about its hang point');
  }
  ok(A.lanternH(48) >= 56 && A.lanternH(48) <= 62, tag + 'lantern ≈ 48 × 60 (DESIGN §2) ' + A.lanternH(48));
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

  // strawberry layouts: n strawberries, clearly separate (gap ≥ 0.6 r), inside the sign, readable on a phone
  for (let n = 1; n <= 12; n++) {
    for (const numeral of [false, true]) {
      const L = A.dotLayout(n, numeral);
      ok(L.n === n && L.pts.length === n, tag + 'layout n=' + n);
      let gap = 1e9;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) gap = Math.min(gap, Math.hypot(L.pts[i][0] - L.pts[j][0], L.pts[i][1] - L.pts[j][1]) - 2 * L.rs);
      ok(n === 1 || gap >= 0.6 * L.rs, tag + 'strawberries separate n=' + n + (numeral ? ' +N' : '') + ' gap ' + gap.toFixed(2));
      if (!numeral && n < 7) ok(L.pts.every(p => Math.hypot(p[0], p[1] + 59) + L.rs <= 35), tag + 'strawberries inside the disc n=' + n);
      else if (!numeral) ok(L.pts.every(p => Math.abs(p[0]) + L.rs <= 55 && p[1] - L.rs >= -50 - 35 && p[1] + L.rs <= -50 + 27), tag + 'strawberries inside the board n=' + n);
      else ok(L.pts.every(p => Math.abs(p[0]) + L.rs <= 37 && p[1] - L.rs >= -60 && p[1] + L.rs <= -21), tag + 'strawberries inside the tablet n=' + n);
      // phone: itemH = 0.55·S, smallest S 140 → 77 logical (×0.77), × the bigger-sign factor for n ≥ 7; strawberry ≥ 9 logical px
      const big = n >= 7 ? (numeral ? 1.16 : 1.45) : 1;
      ok(2 * L.rs * 0.77 * big >= (numeral && n > 8 ? 8 : 9), tag + 'strawberries readable n=' + n + (numeral ? ' +N' : '') + ' d ' + (2 * L.rs * 0.77 * big).toFixed(1));
      // fix round 2 (visual P2-4): iPhone (scale 0.546, smallest phone itemH 0.55·160 = 88) — every strawberry of a 7–8 countSel sign (the phone cap is 8)
      // (the phone cap) ≥ 14 CSS px
      if (!numeral && n >= 7 && n <= 8) ok(2 * L.rs * 0.88 * big * 0.546 >= 14 - 1e-9, tag + 'iPhone strawberry ≥ 14 CSS px n=' + n + ' (' + (2 * L.rs * 0.88 * big * 0.546).toFixed(1) + ')');
      for (let i = 1; i < n; i++) ok(L.pts[i][1] > L.pts[i - 1][1] - 1e-6 || L.pts[i][0] > L.pts[i - 1][0], tag + 'reading order n=' + n);
    }
  }

  // isles: every option and its extremes, 4 variants, sizes
  const iopts = [{}, { seed: 3 }, { seed: 0.734 }, { seed: -17 }, { rise: 0 }, { rise: 0.4 }, { rise: 1 }, { dip: 30 }, { dip: -20 }, { dip: 999 }, { dip: -999 },
    { wob: 1 }, { wob: -1 }, { wob: 7 }, { sway: 0 }, { sway: 2.2 }, { sway: 1e7 }, { gold: 0.3 }, { gold: 1 }, { glow: 1 }, { glow: 0.5, active: 1 }, { active: 1, t: 3.2 },
    { night: 0.5 }, { night: 1 }, { night: 1, active: 1, glow: 1 }, { stone: 0.5 }, { stone: 1, t: 2 }, { stone: 1, gold: 1, night: 1 }, { alpha: 0.5 }, { alpha: 0.5, glow: 1, stone: 1 },
    { alpha: 1, rise: 1, dip: 10, wob: 0.5, sway: 1, gold: 1, glow: 1, active: 1, night: 1, stone: 1, t: 1 },
    { fold: 0 }, { fold: 0.25 }, { fold: 0.5 }, { fold: 0.55, stone: 1 }, { fold: 0.75 }, { fold: 1 }, { fold: 1, night: 1, wet: 1 }, { fold: -3 }, { fold: 9 },
    { stem: 0 }, { stem: 20 }, { stem: 160 }, { stem: 900, alpha: 0.5 }, { stem: -40 }, { wet: 0.5 }, { wet: 1, fold: 0.3 }, { snow: 1 }, { snow: 1, night: 0 },
    { fold: 0.6, stem: 80, wet: 1, snow: 1, wob: -0.7, dip: 15, rise: 0.3, alpha: 0.7 },
    { fold: NaN, stem: NaN, wet: NaN, snow: NaN }, { fold: Infinity, stem: Infinity, wet: -Infinity, snow: Infinity },
    { seed: NaN, rise: NaN, dip: 'x', wob: NaN, sway: NaN, gold: NaN, glow: undefined, active: 'y', night: NaN, stone: NaN, alpha: NaN, t: NaN },
    { seed: Infinity, rise: Infinity, dip: -Infinity, wob: Infinity, sway: Infinity, gold: Infinity, glow: Infinity, active: Infinity, night: Infinity, stone: Infinity, t: Infinity }];
  for (const o of iopts) for (const S of [190, 140, 95, 570, 20]) {
    const { m, err } = run(m => A.drawIsle(m.ctx, S, o));
    ok(!err, tag + 'drawIsle threw ' + JSON.stringify(o) + (err ? err.stack : ''));
    ok(m.bad.length === 0 && m.depth() === 0 && m.calls.length > 10, tag + 'drawIsle clean ' + S + ' ' + JSON.stringify(o) + ' ' + m.bad.slice(0, 3).join(' | '));
  }
  for (let v = 0; v < 8; v++) { const { m, err } = run(m => A.drawIsle(m.ctx, 190, { seed: v })); ok(!err && m.bad.length === 0 && m.depth() === 0, tag + 'isle variant ' + v); }
  ok(A.variant(3) === A.variant(7) && A.variant(3) !== A.variant(4) && A.variant(0.5) >= 0 && A.variant(0.5) < 4, tag + 'variant mapping');
  const base = count(m => A.drawIsle(m.ctx, 190, {}));
  ['gold', 'glow', 'active', 'stone'].forEach(k => ok(count(m => A.drawIsle(m.ctx, 190, { [k]: 1 })) > base, tag + k + ' adds an overlay'));
  ok(count(m => A.drawIsle(m.ctx, 190, { night: 1 })) > base, tag + 'night adds the cool rim light');
  ok(count(m => A.drawIsle(m.ctx, 190, { stone: 1 }), 'createRadialGradient') >= 1, tag + 'stone glows');
  { // the springy stem: sway bends it, dip buckles it, rise wiggles it, wob swings its top; the head origin never moves
    const stem = (o) => JSON.stringify(run(m => A.drawIsle(m.ctx, 190, Object.assign({ seed: 1, stem: 150 }, o))).m.args.filter(a => a[0] === 'bezierCurveTo')[0]);
    ok(stem({ sway: 0 }) !== stem({ sway: 1.5 }), tag + 'sway bends the stem');
    ok(stem({}) !== stem({ dip: 20 }), tag + 'dip buckles the stem');
    ok(stem({}) !== stem({ rise: 0.3 }), tag + 'a rising stem wiggles');
    ok(stem({}) !== stem({ wob: 0.6 }), tag + 'wob swings the stem top');
    ok(stem({ stem: 40 }) !== stem({ stem: 200 }), tag + 'stem length follows opt.stem');
    const bz = o => run(m => A.drawIsle(m.ctx, 100, Object.assign({ seed: 0 }, o))).m.args.filter(a => a[0] === 'bezierCurveTo');
    ok(Math.abs(bz({ stem: 150 })[0][1][5] - (22 + 150)) < 1e-6, tag + 'stem ends opt.stem px below the sepal cup (S = 100: local units = px)');
    ok(Math.abs(run(m => A.drawIsle(m.ctx, 200, { seed: 0, stem: 150 })).m.args.filter(a => a[0] === 'bezierCurveTo')[0][1][5] - (22 + 75)) < 1e-6, tag + 'stem px are pre-scale (S = 200 → 75 units)');
    ok(bz({ stem: 0 }).length < bz({ stem: 150 }).length, tag + 'stem 0 draws no stem');
    ok(count(m => A.drawIsle(m.ctx, 190, { stem: 150 }), 'quadraticCurveTo') > count(m => A.drawIsle(m.ctx, 190, { stem: 20 }), 'quadraticCurveTo'), tag + 'a long stem grows leaves');
    // fold: petals lift + the head closes; stone defaults to fold .55 (half-closed bud) and keeps the disc full size
    const sig2 = o => JSON.stringify(run(m => A.drawIsle(m.ctx, 190, Object.assign({ seed: 2, stem: 0 }, o))).m.args.filter(a => a[0] === 'bezierCurveTo').slice(0, 40));
    ok(sig2({ fold: 0 }) !== sig2({ fold: 0.5 }) && sig2({ fold: 0.5 }) !== sig2({ fold: 1 }), tag + 'fold moves the petals');
    ok(sig2({ stone: 1 }) === sig2({ stone: 1, fold: 0.55 }), tag + 'stone → fold .55 by default');
    const discR = o => Math.max(...run(m => A.drawIsle(m.ctx, 100, Object.assign({ seed: 0, stem: 0 }, o))).m.args.filter(a => a[0] === 'ellipse').map(a => a[1][2]).filter(r => r < 48));
    ok(discR({ stone: 1 }) >= 45.9 && discR({ fold: 1 }) < 30, tag + 'disc full size on a stone (' + discR({ stone: 1 }).toFixed(1) + '), closed into a bud at fold 1 (' + discR({ fold: 1 }).toFixed(1) + ')');
    ok(count(m => A.drawIsle(m.ctx, 190, { wet: 1 })) > count(m => A.drawIsle(m.ctx, 190, { wet: 0 })), tag + 'wet adds glossy drops');
    const fills = o => styles(px => A.drawIsle(px, 190, Object.assign({ seed: 0 }, o)));
    ok(fills({ night: 1 }).indexOf('#F7FBFF') >= 0 && fills({ snow: 1 }).indexOf('#F7FBFF') >= 0 && fills({ night: 0.75 }).indexOf('#F7FBFF') < 0 && fills({}).indexOf('#F7FBFF') < 0, tag + 'snow cap only in winter (night ≥ .9 or snow)');
    ok(fills({ stone: 1 }).indexOf(A.ISLE.goldLine) >= 0 && fills({}).indexOf(A.ISLE.goldLine) < 0, tag + 'stone = golden petals');
    ok(fills({ seed: 0 }).some(c => typeof c === 'string' && c.indexOf(A.ISLE.petalLine) >= 0) && fills({ seed: 0 }).indexOf(A.PAD.top) >= 0, tag + 'pale petals + honey-cream disc');
    const rot = []; const { m } = run(() => {});
    const px = new Proxy(m.ctx, { get(t, k) { if (k === 'rotate') return (a) => { rot.push(a); }; if (k === 'translate') return () => { rot.push('T'); }; return t[k]; }, set(t, k, v) { t[k] = v; return true; } });
    A.drawIsle(px, 190, { wob: 1 });
    ok(rot.some(a => Math.abs(a - 0.14) < 1e-9), tag + 'wob 1 tilts the head 0.14 rad');
  }
  { // the disc stays honey-cream at night and nothing is answer green
    const st = styles(px => A.drawIsle(px, 190, { night: 1 }));
    ok(st.indexOf('#F2E3B8') >= 0 && st.indexOf('#4CC26B') < 0, tag + 'night: disc keeps #F2E3B8, no answer green');
  }
  { // head footprint (stem 0) inside isleBox at S = 100 for every fold / variant / winter
    const bx = A.isleBox(100);
    for (const o of [{}, { night: 1 }, { fold: 0.3 }, { stone: 1 }, { fold: 0.8 }, { fold: 1 }, { sway: 2, night: 0.75, wet: 1 }, { dip: 6 }]) for (let v = 0; v < 4; v++) {
      const { m } = run(m => A.drawIsle(m.ctx, 100, Object.assign({ seed: v, stem: 0 }, o)));
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      m.args.forEach(([k, a]) => { if (k === 'moveTo' || k === 'lineTo' || k === 'bezierCurveTo' || k === 'quadraticCurveTo') { const x = a[a.length - 2], y = a[a.length - 1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } });
      ok(x0 >= bx.x0 - 2 && x1 <= bx.x1 + 2 && y0 >= bx.y0 - 2 && y1 <= bx.y1 + 2, tag + 'flower footprint v' + v + ' ' + JSON.stringify(o) + ' x ' + x0.toFixed(1) + '..' + x1.toFixed(1) + ' y ' + y0.toFixed(1) + '..' + y1.toFixed(1));
    }
  }
  { // snowflakes rotate; six arms
    const r = []; const { m } = run(() => {});
    const px = new Proxy(m.ctx, { get(t, k) { if (k === 'rotate') return (a) => { r.push(a); }; return t[k]; }, set(t, k, v) { t[k] = v; return true; } });
    A.drawSnowflake(px, 0, 0, 10, 1, 0.5);
    ok(r.some(a => Math.abs(a - 0.5) < 1e-9), tag + 'snowflake rot');
    ok(count(m => A.drawSnowflake(m.ctx, 0, 0, 10, 1, 0), 'lineTo') >= 6 * 5 * 2, tag + 'snowflake: six branched arms');
  }
  const bx = A.isleBox(190);
  ok(bx.x0 < -90 && bx.x1 > 90 && bx.y1 >= 0.42 * 190 && bx.y1 <= 0.55 * 190 && bx.y0 < 0, tag + 'isleBox ' + JSON.stringify(bx));
  ok(A.padRx(190) > 0.42 * 190 + 4 && A.padRx(190) < 0.5 * 190 && A.padRy(190) > 15, tag + 'landPt ±0.42·S lies on the disc');
  ok(count(m => A.drawIsle(m.ctx, 190, { alpha: 0 })) === 0 && count(m => A.drawIsle(m.ctx, 0, {})) === 0, tag + 'alpha 0 / S 0 draws nothing');

  // trail / aim / vine / platform / puffs / snowflakes
  const arc = []; for (let i = 0; i < 40; i++) arc.push({ x: 200 + i * 16, y: 500 - Math.sin(i / 39 * Math.PI) * 260 });
  const scene = [
    ['drawTrail', m => [0, 0.5, 1, NaN, 7].forEach(lit => A.drawTrail(m.ctx, arc, { lit, t: 1.2, night: 0.5 }))],
    ['drawTrail arrays / odd', m => { A.drawTrail(m.ctx, arc.map(p => [p.x, p.y]), {}); A.drawTrail(m.ctx, [{ x: 1, y: 2 }], { lit: 0.5 }); A.drawTrail(m.ctx, [{ x: NaN, y: 1 }, null, { x: 5, y: 5 }, { x: 5, y: 5 }, { x: 90, y: 5 }], { t: NaN, alpha: NaN, lit: 0.5, night: NaN }); }],
    ['drawAim', m => { A.drawAim(m.ctx, arc.slice(0, 16), { t: 1.2, alpha: 0.8 }); A.drawAim(m.ctx, arc.map(p => [p.x, p.y]), {}); A.drawAim(m.ctx, [{ x: NaN, y: 1 }, null, { x: 5, y: 5 }, { x: 50, y: 5 }], { t: NaN, alpha: NaN }); A.drawAim(m.ctx, [{ x: 3, y: 3 }, { x: 3, y: 3 }], { t: Infinity }); }],
    ['drawVine', m => { [[0, 0], [2.4, 1], [NaN, NaN]].forEach(q => A.drawVine(m.ctx, 44, 100, 400, { t: q[0], sway: q[1] })); A.drawVine(m.ctx, 44, 100, 90); A.drawVine(m.ctx, NaN, NaN, NaN, {}); }],
    ['drawPlatform', m => { [{}, { glow: 1, t: 2 }, { padX: 150 }, { padX: 9999 }, { padX: NaN, glow: NaN, t: NaN }].forEach(o => A.drawPlatform(m.ctx, 60, 272, 600, o)); A.drawPlatform(m.ctx, 300, 100, 600); A.drawPlatform(m.ctx, 100, 110, 600); A.drawPlatform(m.ctx, NaN, NaN, NaN); }],
    ['drawPuff', m => { [1, 6, 20].forEach(r => { A.drawPuff(m.ctx, 10, 20, r, 0.7); A.drawPuff(m.ctx, 10, 20, r, 1, 'puff'); A.drawPuff(m.ctx, 10, 20, r, 0.5, 'spark'); A.drawPuff(m.ctx, 10, 20, r, 0.8, 'drop'); }); A.drawPuff(m.ctx, NaN, NaN, 5, NaN, 'x'); }],
    ['drawFirefly', m => { [1, 4, 9].forEach(r => A.drawFirefly(m.ctx, 30, 40, r, 0.8)); A.drawFirefly(m.ctx, NaN, NaN, 4); }],
    ['drawSnowflake', m => { [2, 6, 14, 30].forEach((r, i) => A.drawSnowflake(m.ctx, 30, 40, r, 0.8, i * 0.4)); A.drawSnowflake(m.ctx, 1, 2, 8); A.drawSnowflake(m.ctx, NaN, NaN, 6, NaN, NaN); A.drawSnowflake(m.ctx, 5, 5, 6, Infinity, Infinity); }],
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
  { // trail: a dot every ~22 px; lit adds the spark head + brighter dots; length helper
    const L = A.trailLength(arc);
    ok(L > 600 && L < 1200, tag + 'trailLength ' + L.toFixed(0));
    const dots = count(m => A.drawTrail(m.ctx, arc, { lit: 0 }), 'arc');
    ok(Math.abs(dots / 3 - (Math.floor(L / 22) + 1)) <= 1, tag + 'one dot every 22 px (' + dots / 3 + ' dots for ' + L.toFixed(0) + ' px)');
    ok(count(m => A.drawTrail(m.ctx, arc, { lit: 0.5 })) > count(m => A.drawTrail(m.ctx, arc, { lit: 0 })), tag + 'lit draws the spark head');
    ok(count(m => A.drawTrail(m.ctx, arc, { lit: 0.5 }), 'createRadialGradient') === 0, tag + 'trail: no per-dot gradients');
    ok(count(m => A.drawTrail(m.ctx, arc, { alpha: 0 })) === 0 && count(m => A.drawTrail(m.ctx, [], {})) === 0, tag + 'trail alpha 0 / empty draws nothing');
  }
  ok(count(m => A.drawPlatform(m.ctx, 60, 272, 600, { glow: 1 })) > count(m => A.drawPlatform(m.ctx, 60, 272, 600, {})), tag + 'platform glow');
  ok(count(m => { A.drawHintHand(m.ctx, 0, 0, 0, 0); A.drawPuff(m.ctx, 0, 0, 3, 0); A.drawFirefly(m.ctx, 0, 0, 3, 0); A.drawHomeBadge(m.ctx, 'farm', 40, { a: 0 }); A.drawThing(m.ctx, { kind: 'obj' }, 0);
    A.drawThing(m.ctx, { kind: 'obj' }, 90, { alpha: 0 }); A.drawLantern(m.ctx, { kind: 'obj' }, 0); A.drawLantern(m.ctx, { kind: 'obj' }, 48, { alpha: 0 });
    A.drawAim(m.ctx, [], {}); A.drawAim(m.ctx, [{ x: 1, y: 1 }, { x: 9, y: 9 }], { alpha: 0 }); A.drawPuff(m.ctx, 0, 0, 0, 1); A.drawFirefly(m.ctx, 0, 0, 0, 1);
    A.drawSnowflake(m.ctx, 0, 0, 5, 0); A.drawSnowflake(m.ctx, 0, 0, 0, 1); A.drawSnowflake(m.ctx, 0, 0, -3, 1); }) === 0, tag + 'alpha 0 / size 0 draws nothing');
  try { A.drawThing(null, { kind: 'obj' }, 90); A.drawThing(mockCtx().ctx, null, 90); A.drawIsle(null, 150); A.drawLantern(null); A.drawLantern(mockCtx().ctx, null, 48);
    A.drawVine(null); A.drawPlatform(null); A.drawTrail(null); A.drawTrail(mockCtx().ctx, null); A.drawAim(null); A.drawAim(mockCtx().ctx, null); A.drawPuff(null); A.drawFirefly(null); A.drawSnowflake(null);
    A.drawHomeBadge(null); A.drawIcon(null); A.drawIcon(mockCtx().ctx, null); A.drawHintHand(null); ok(true, ''); }
  catch (e) { ok(false, tag + 'null args threw ' + e.message); }
  ok(A.thingKey({ kind: 'obj', obj: 'can', color: 'red' }) !== A.thingKey({ kind: 'obj', obj: 'can', color: 'blue' }), tag + 'thingKey distinct colour');
  ok(A.thingKey({ kind: 'dots', n: 2 }) !== A.thingKey({ kind: 'dots', n: 3 }) && A.thingKey({ kind: 'dots', n: 2 }) !== A.thingKey({ kind: 'dots', n: 2, numeral: true }), tag + 'thingKey distinct n / numeral');
  ok(A.thingKey({ kind: 'obj', obj: 'ball', color: 'red', big: false }) !== A.thingKey({ kind: 'obj', obj: 'ball', color: 'red' }), tag + 'thingKey distinct size');

  if (withP2D) {
    A.clearCache();
    const t = { kind: 'obj', obj: 'boot', color: 'green' };
    const before = p2dCount; A.drawThing(mockCtx().ctx, t, 90, { glow: 0.5 }); A.drawIsle(mockCtx().ctx, 150, { seed: 2 }); A.drawThing(mockCtx().ctx, { kind: 'dots', n: 5 }, 90); A.drawLantern(mockCtx().ctx, t, 48); const first = p2dCount - before;
    const mid = p2dCount; for (let i = 0; i < 5; i++) { A.drawThing(mockCtx().ctx, t, 90 + i * 7, { wiggle: i / 5 }); A.drawIsle(mockCtx().ctx, 150 + i, { seed: 2, dip: i, sway: i }); A.drawThing(mockCtx().ctx, { kind: 'dots', n: 5 }, 90 + i); A.drawLantern(mockCtx().ctx, t, 48, { swing: i / 9 }); } const again = p2dCount - mid;
    ok(first > 0 && again === 0, tag + 'Path2D cache reused (first ' + first + ', again ' + again + ')');
    A.clearCache();
  }

  // animal images via KG.Assets: feet at the origin
  const imgCow = { tag: 'cow' };
  KG.Assets = { has: k => k === 'animals/cow', sprite: () => imgCow, img: () => null };
  { const { m } = run(m => A.drawThing(m.ctx, { kind: 'animal', animal: 'cow' }, 90, {})); ok(m.images[0] === imgCow, tag + 'animal uses KG.Assets image'); }
  { const { m } = run(m => A.drawThing(m.ctx, { kind: 'animal', animal: 'pig' }, 90, {})); ok(m.images.length === 0 && m.calls.filter(c => c === 'fill').length > 3, tag + 'missing image → placeholder'); }
  { const { m } = run(m => A.drawLantern(m.ctx, { kind: 'animal', animal: 'cow' }, 48, {})); ok(m.images[0] === imgCow && m.bad.length === 0, tag + 'animal lantern uses the image'); }
  KG.Assets = { img: k => (k === 'animals/lion' ? imgCow : null) };
  { const { m } = run(m => A.drawThing(m.ctx, { kind: 'animal', animal: 'lion' }, 90, { glow: 1 })); ok(m.images[0] === imgCow && m.bad.length === 0 && m.depth() === 0, tag + 'KG.Assets.img() fallback'); }
  KG.Assets = { has() { throw new Error('boom'); } };
  { const { m } = run(m => A.drawThing(m.ctx, { kind: 'animal', animal: 'duck' }, 90, {})); ok(m.depth() === 0 && m.calls.length > 10, tag + 'broken KG.Assets → placeholder'); }
  delete KG.Assets;
  A.clearCache();
}

console.log((fails ? 'FAILED ' : 'ok ') + passes + ' passed, ' + fails + ' failed (isle_art)');
process.exit(fails ? 1 : 0);
