#!/usr/bin/env node
// Suri's Candy Cards — unit tests for game/js/suri_art.js (SC.SuriArt) and artist A's SVG files (no deps).
// Run from projects/education-game/penguin-candy-cards:   node tests/unit/suri_art.test.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..', '..');
const JS = path.join(ROOT, 'game', 'js', 'suri_art.js');
const ASSETS = path.join(ROOT, 'game', 'assets', 'default');

const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

// node-safe at load: a sandbox with no document / no DOM at all
function loadArt(withWindow) {
  const sb = { console, Math, Float64Array };
  if (withWindow) sb.window = sb;
  vm.createContext(sb);
  vm.runInContext(fs.readFileSync(JS, 'utf8'), sb, { filename: 'suri_art.js' });
  return withWindow ? sb.SC : vm.runInContext('globalThis.SC', sb);
}

// stub 2D context: records calls, checks every numeric argument is finite, tracks save/restore balance
function stubCtx() {
  const calls = [];
  let depth = 0;
  const num = (name, args) => {
    for (const a of args) if (typeof a === 'number') assert.ok(Number.isFinite(a), `${name} got non-finite ${a}`);
    calls.push(name);
  };
  const pts = [];
  const ctx = {
    globalAlpha: 1, lineCap: 'butt', lineJoin: 'miter', lineWidth: 1, strokeStyle: '#000', fillStyle: '#000',
    save() { depth++; calls.push('save'); }, restore() { depth--; assert.ok(depth >= 0, 'restore without save'); calls.push('restore'); },
    beginPath() { calls.push('beginPath'); }, closePath() { calls.push('closePath'); },
    moveTo(...a) { num('moveTo', a); pts.push(a); }, lineTo(...a) { num('lineTo', a); pts.push(a); },
    quadraticCurveTo(...a) { num('quadraticCurveTo', a); }, bezierCurveTo(...a) { num('bezierCurveTo', a); },
    arc(...a) { num('arc', a); pts.push(a); }, ellipse(...a) { num('ellipse', a); },
    fill() { calls.push('fill'); }, stroke() { calls.push('stroke'); }, clip() { calls.push('clip'); },
    setLineDash(a) { assert.ok(Array.isArray(a)); calls.push('setLineDash'); },
    translate(...a) { num('translate', a); }, rotate(...a) { num('rotate', a); }, scale(...a) { num('scale', a); }
  };
  return { ctx, calls, pts, depth: () => depth };
}

const SC = loadArt(true);
const A = SC && SC.SuriArt;

test('loads without window/document (node-safe) and with window', () => {
  const L2 = loadArt(false);
  assert.ok(L2 && L2.SuriArt && typeof L2.SuriArt.drawArm === 'function');
  assert.ok(!/\bdocument\./.test(fs.readFileSync(JS, 'utf8')), 'no document access');
});

test('SC.SuriArt API exists', () => {
  assert.ok(A, 'SC.SuriArt missing');
  for (const f of ['drawArm', 'drawTail', 'headTilt', 'armLen']) assert.strictEqual(typeof A[f], 'function', f);
});

test('ANCHORS match DESIGN §4.1 / §6.3', () => {
  const N = A.ANCHORS;
  assert.deepStrictEqual([N.body.w, N.body.h], [256, 256]);
  assert.deepStrictEqual(Array.from(N.body.feet), [128, 244]);
  assert.deepStrictEqual(Array.from(N.body.socket), [128, 118]);
  assert.deepStrictEqual(Array.from(N.body.shoulder), [152, 136]);
  assert.deepStrictEqual(Array.from(N.body.tail), [84, 220]);
  assert.deepStrictEqual([N.hang.w, N.hang.h], [256, 256]);
  assert.deepStrictEqual(Array.from(N.hang.hand), [128, 18]);
  assert.deepStrictEqual(Array.from(N.hang.socket), [128, 118]);
  assert.deepStrictEqual(Array.from(N.hang.tail), [84, 200]);
  assert.deepStrictEqual([N.head.w, N.head.h], [192, 192]);
  assert.deepStrictEqual(Array.from(N.head.joint), [96, 172]);
  assert.ok(N.headScale > 0.3 && N.headScale < 0.8 && N.head.box === N.headScale);
  // critter sprites (DESIGN §1 / §4): the balloons' feet = where the string leaves the ribbon knot
  assert.deepStrictEqual([N.ptero.w, N.ptero.h], [256, 192]);
  assert.deepStrictEqual(Array.from(N.ptero.feet), [128, 158]);
  assert.deepStrictEqual(Array.from(N.pteroBaby.feet), [64, 124]);
  assert.deepStrictEqual([N.trike.w, N.trike.h], [192, 128]);
  assert.ok(N.trike.feet[1] >= 120 && N.trike.feet[1] <= 128, 'trike feet on the bottom edge');
  assert.deepStrictEqual(Array.from(N.dragonfly.centre), [64, 64]);
});

test('balloon bunch (ptero) SVGs document the feet anchor and the string stub ends there', () => {
  for (const n of ['ptero', 'ptero_flap']) {
    const src = fs.readFileSync(path.join(ASSETS, 'characters', n + '.svg'), 'utf8');
    assert.ok(/FEET ANCHOR = \(128,158\)/.test(src), n + ': feet anchor comment');
    assert.ok(src.includes('M128,156 L128,158'), n + ': string stub ends at the anchor');
    assert.ok(/cotton-candy balloons/i.test(src), n + ': is the balloon bunch');
    assert.strictEqual((src.match(/<clipPath id="bl/g) || []).length, 5, n + ': five balloons');
    assert.ok(!/rocket|flame/i.test(src), n + ': no rocket leftovers');
  }
});

test('armLen: rest < reach, scales with h', () => {
  assert.ok(A.armLen(150, 0) < A.armLen(150, 1));
  assert.ok(Math.abs(A.armLen(300, 0.5) / A.armLen(150, 0.5) - 2) < 1e-9);
  assert.ok(Number.isFinite(A.armLen(150, NaN)));
});

test('drawArm (flipper) runs on a mock ctx for many angles / lengths / options, balanced, finite', () => {
  for (let ang = -Math.PI; ang <= Math.PI + 1e-9; ang += 0.25) for (const len of [0, 5, 44, 70, 140])
    for (const opt of [undefined, {}, { point: true }, { point: true, scale: 2, alpha: 0.5 }, { bend: 9 }]) {
      const s = stubCtx();
      A.drawArm(s.ctx, 200, 300, ang, len, opt);
      assert.strictEqual(s.depth(), 0, 'save/restore unbalanced');
      assert.ok(s.calls.filter(c => c === 'fill').length >= 3, 'tip + blade + cap fills');
      assert.ok(s.calls.filter(c => c === 'stroke').length >= 4, 'tip + light edge + 2 outlines');
    }
});

test('drawArm: flipper tip lands len px from the shoulder; up-left angles are clamped away from the face', () => {
  const handAt = (ang, len) => {   // the round flipper tip = the arc call with the tip radius (ANCHORS.arm.tip·u)
    const s = stubCtx();
    A.drawArm(s.ctx, 0, 0, ang, len, { scale: 1 });
    const r = A.ANCHORS.arm.tip * 150 / 256;
    const arcs = s.pts.filter(p => p.length >= 5 && Math.abs(p[2] - r) < 1e-6);
    return arcs[arcs.length - 1];
  };
  const h = handAt(-0.6, 60);
  assert.ok(Math.abs(Math.hypot(h[0], h[1]) - 60) < 1e-6 && Math.abs(Math.atan2(h[1], h[0]) + 0.6) < 1e-6);
  const ul = handAt(-2.4, 60);
  assert.ok(Math.atan2(ul[1], ul[0]) >= -1.75 - 1e-9, 'up-left clamped to ≥ −1.75');
});

test('drawArm ignores bad input', () => {
  const s = stubCtx();
  A.drawArm(s.ctx, NaN, 0, 0, 50, {});
  A.drawArm(s.ctx, 0, 0, Infinity, 50, {});
  A.drawArm(s.ctx, 0, 0, 0, 50, { scale: 0 });
  A.drawArm(null, 0, 0, 0, 50, {});
  assert.strictEqual(s.calls.length, 0);
});

test('drawTail (short pointed penguin tail) runs for sit / hang, both sides, many phases; side −1 sits left, +1 mirrors', () => {
  for (const hang of [false, true]) for (const side of [-1, 1, undefined]) for (let ph = -7; ph <= 7; ph += 1.3) {
    const s = stubCtx();
    A.drawTail(s.ctx, 0, 0, 150, ph, { side, hang, alpha: 0.8 });
    assert.strictEqual(s.depth(), 0);
    assert.ok(s.calls.filter(c => c === 'fill').length >= 2 && s.calls.includes('stroke'));
  }
  const minX = side => { const s = stubCtx(); A.drawTail(s.ctx, 0, 0, 150, 0, { side }); return Math.min(...s.pts.map(p => p[0])); };
  const maxX = side => { const s = stubCtx(); A.drawTail(s.ctx, 0, 0, 150, 0, { side }); return Math.max(...s.pts.map(p => p[0])); };
  const k = 150 / 256;
  assert.ok(minX(-1) < -12 * k && maxX(-1) <= 1e-9, 'default tail pokes out to the left (behind), never to the right');
  assert.ok(minX(-1) > -40 * k, 'a short tail, not a long one');
  assert.ok(Math.abs(maxX(1) + minX(-1)) < 1e-6, 'side +1 is the mirror image');
  const s = stubCtx();
  A.drawTail(s.ctx, 0, 0, 0, 0, {}); A.drawTail(s.ctx, NaN, 0, 150, 0, {});
  assert.strictEqual(s.calls.length, 0, 'degenerate input draws nothing');
});

test('headTilt: bounded, up = negative, down = positive, finite on junk', () => {
  assert.ok(A.headTilt(0, 300, -200, 0, 0) < 0, 'looking up-right tilts the face up');
  assert.ok(A.headTilt(0, 300, 200, 0, 0) > 0, 'looking down-right tilts down');
  assert.strictEqual(A.headTilt(0, 0, 0, 0, 0), 0);
  for (let a = -Math.PI; a <= Math.PI; a += 0.1) for (const lean of [-0.3, 0, 0.3]) {
    const v = A.headTilt(lean, Math.cos(a) * 200, Math.sin(a) * 200, 0, 0);
    assert.ok(Math.abs(v) <= 0.3 + 1e-12 && Number.isFinite(v));
  }
  assert.ok(Number.isFinite(A.headTilt(undefined, undefined, NaN, 0, 0)));
});

// ---------------------------------------------------------------- SVG files
const HEADS = ['idle', 'blink', 'talk', 'happy', 'cheer', 'think', 'oops'];
const SVGS = [
  ...['sit', 'hop', 'hang'].map(n => [`characters/suri_body_${n}.svg`, 256, 256]),
  ...HEADS.map(n => [`characters/suri_head_${n}.svg`, 192, 192]),
  ['characters/suri_title.svg', 320, 480],
  ['characters/ptero.svg', 256, 192], ['characters/ptero_flap.svg', 256, 192],
  ['characters/ptero_baby.svg', 128, 128], ['characters/ptero_baby_flap.svg', 128, 128],
  ['characters/trike.svg', 192, 128], ['characters/trike_hop.svg', 192, 128],
  ['characters/dragonfly.svg', 128, 128],
  ['ui/star.svg', 64, 64], ['ui/star_empty.svg', 64, 64],
  ['icon.svg', 512, 512]
];

test('artist A SVGs exist with the right viewBox and width/height', () => {
  for (const [rel, w, h] of SVGS) {
    const p = path.join(ASSETS, rel);
    assert.ok(fs.existsSync(p), rel + ' missing');
    const src = fs.readFileSync(p, 'utf8');
    const root = src.match(/<svg\b[^>]*>/);
    assert.ok(root, rel + ': no <svg>');
    assert.ok(root[0].includes(`viewBox="0 0 ${w} ${h}"`), rel + ': viewBox');
    assert.ok(root[0].includes(`width="${w}"`) && root[0].includes(`height="${h}"`), rel + ': width/height');
  }
});

test('no giraffe / monkey leftovers (pigeon / walk frames / toucan / frog)', () => {
  for (const rel of ['characters/pigeon.svg', 'characters/pigeon_flap.svg', 'characters/suri_body_stand.svg',
    'characters/suri_body_walk_a.svg', 'characters/suri_body_walk_b.svg', 'characters/toucan.svg',
    'characters/toucan_flap.svg', 'characters/frog.svg', 'characters/frog_jump.svg']) assert.ok(!fs.existsSync(path.join(ASSETS, rel)), rel);
});

test('SVGs are self-contained and safe (no text, fonts, scripts, external refs)', () => {
  for (const [rel] of SVGS) {
    const src = fs.readFileSync(path.join(ASSETS, rel), 'utf8');
    assert.ok(!/<text\b/i.test(src), rel + ': <text>');
    assert.ok(!/<script\b/i.test(src) && !/\son\w+\s*=/i.test(src), rel + ': script / event handler');
    assert.ok(!/<(image|use|foreignObject|style)\b/i.test(src), rel + ': image/use/foreignObject/style');
    assert.ok(!/(xlink:)?href\s*=/i.test(src), rel + ': href');
    assert.ok(!/url\(\s*['"]?(?!#)/i.test(src), rel + ': external url()');
    assert.ok(!/font-family|@import/i.test(src), rel + ': fonts');
    assert.ok((src.match(/feGaussianBlur/g) || []).length <= 1, rel + ': too many blurs');
    for (const m of src.matchAll(/url\(#([^)]+)\)/g)) assert.ok(src.includes(`id="${m[1]}"`), rel + ': missing #' + m[1]);
    const open = (src.match(/<(?!\/|\?|!)[a-zA-Z][^>]*[^/]>/g) || []).length;
    const close = (src.match(/<\/[a-zA-Z]+>/g) || []).length;
    assert.strictEqual(open, close, rel + ': unbalanced tags');
  }
});

test('ids are unique across the sprites that are drawn together', () => {
  const ids = new Map();
  for (const [rel] of SVGS.filter(([r]) => r.includes('suri_'))) {
    for (const m of fs.readFileSync(path.join(ASSETS, rel), 'utf8').matchAll(/id="([^"]+)"/g)) {
      assert.ok(!ids.has(m[1]) || ids.get(m[1]) === rel, `id ${m[1]} in ${rel} and ${ids.get(m[1])}`);
      ids.set(m[1], rel);
    }
  }
});

test('Suri + critters use the DESIGN §3 palette (navy-slate, white belly, peach beak & feet, mint apron, cocoa outline)', () => {
  const body = fs.readFileSync(path.join(ASSETS, 'characters/suri_body_sit.svg'), 'utf8');
  const head = fs.readFileSync(path.join(ASSETS, 'characters/suri_head_idle.svg'), 'utf8');
  for (const c of ['#3E4C6E', '#FBFAF7', '#F5A97F', '#9ED9C8', '#FFF3DC', '#4A2E3A']) assert.ok(body.includes(c), 'body ' + c);
  for (const c of ['#3E4C6E', '#FBFAF7', '#F5A97F', '#F7B5B5', '#FFF3DC', '#4A2E3A']) assert.ok(head.includes(c), 'head ' + c);
  for (const rel of ['characters/suri_body_sit.svg', 'characters/suri_head_idle.svg'])
    assert.ok(!/#FF9A2E/i.test(fs.readFileSync(path.join(ASSETS, rel), 'utf8')), rel + ': beak / feet are peach-coral, never answer orange');
  for (const rel of SVGS.map(([r]) => r).filter(r => r.startsWith('characters/'))) {
    const src = fs.readFileSync(path.join(ASSETS, rel), 'utf8');
    assert.ok(!/#000000|#000"|"black"/i.test(src), rel + ': never pure black');
    assert.ok(!/#2E2A44/i.test(src), rel + ': no Popo plum-navy outline left (cocoa #4A2E3A)');
  }
  const C = A.COLORS;
  assert.strictEqual(C.line, '#4A2E3A'); assert.strictEqual(C.navy, '#3E4C6E'); assert.strictEqual(C.belly, '#FBFAF7');
  assert.strictEqual(C.beak, '#F5A97F'); assert.strictEqual(C.mint, '#9ED9C8'); assert.strictEqual(C.cheek, '#F7B5B5');
  assert.strictEqual(C.paw, C.navy, 'the arm ends in a navy flipper tip'); assert.strictEqual(C.fur, C.navy, 'the arm is a flipper');
  const bl = fs.readFileSync(path.join(ASSETS, 'characters/ptero.svg'), 'utf8');
  for (const c of ['#F9CCD6', '#DCCBF0', '#C4EBDD', '#FBE7A6']) assert.ok(bl.includes(c), 'balloons pastel ' + c);
  const bird = fs.readFileSync(path.join(ASSETS, 'characters/ptero_baby.svg'), 'utf8');
  assert.ok(bird.includes('#8CC4E8') && bird.includes('#FFF3DC') && !bird.includes('#3C8DE8'), 'bluebird paler than answer blue, cream belly');
  const lamb = fs.readFileSync(path.join(ASSETS, 'characters/trike.svg'), 'utf8');
  assert.ok(lamb.includes('#F8E1EA') && lamb.includes('#7A4E3A'), 'lamb candy-floss wool + cocoa face');
  const bf = fs.readFileSync(path.join(ASSETS, 'characters/dragonfly.svg'), 'utf8');
  assert.ok(bf.includes('#BDE6D8') && bf.includes('#F7C6D2') && bf.includes('#7A4E3A'), 'lollipop butterfly pastel swirls, cocoa body');
  const st = fs.readFileSync(path.join(ASSETS, 'ui/star.svg'), 'utf8');
  assert.ok(st.includes('#FFD86B'), 'candy-gold star');
});

test('head art stays inside the 192 box (bandana knot, beak, cheeks)', () => {
  for (const n of HEADS) {
    const src = fs.readFileSync(path.join(ASSETS, `characters/suri_head_${n}.svg`), 'utf8');
    let checked = 0;
    for (const m of src.matchAll(/<(?:circle|ellipse)\b[^>]*>/g)) {
      const g = k => { const x = m[0].match(new RegExp(`\\b${k}="([-\\d.]+)"`)); return x ? +x[1] : null; };
      if (/transform=/.test(m[0])) continue;
      const cx = g('cx'), cy = g('cy'), rx = g('rx') ?? g('r'), ry = g('ry') ?? g('r');
      assert.ok(cx - rx >= 0 && cx + rx <= 192 && cy - ry >= 0 && cy + ry <= 192, `${n}: ${m[0]} outside the head box`);
      checked++;
    }
    assert.ok(checked >= 8, n + ': shapes checked');   // blink has no eye ellipses: dots + knot + cheeks
  }
});

test('body frames share an identical torso; heads share an identical skull', () => {
  const grab = (rel, re) => { const m = fs.readFileSync(path.join(ASSETS, rel), 'utf8').match(re); assert.ok(m, rel); return m[1]; };
  const torso = n => grab(`characters/suri_body_${n}.svg`, /<clipPath id="[^"]+t"><path d="([^"]+)"/);
  for (const n of ['hop', 'hang']) assert.strictEqual(torso(n), torso('sit'), n);
  const skull = n => grab(`characters/suri_head_${n}.svg`, /<clipPath id="[^"]+s"><path d="([^"]+)"/);
  for (const n of HEADS) assert.strictEqual(skull(n), skull('idle'), n);
});

let fail = 0;
for (const t of tests) {
  try { t.fn(); console.log('ok   ', t.name); } catch (e) { fail++; console.log('FAIL ', t.name, '\n     ', e.message); }
}
console.log(`\n${tests.length - fail}/${tests.length} passed`);
process.exit(fail ? 1 : 0);
