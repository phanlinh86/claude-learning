#!/usr/bin/env node
// Toto's Barn Doors — unit tests for game/js/toto_art.js (FD.TotoArt) and artist A's SVG files (no deps).
// Run from projects/education-game/elephant-farm-doors:   node tests/unit/toto_art.test.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..', '..');
const JS = path.join(ROOT, 'game', 'js', 'toto_art.js');
const ASSETS = path.join(ROOT, 'game', 'assets', 'default');

const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

// node-safe at load: a sandbox with no document / no DOM at all
function loadArt(withWindow) {
  const sb = { console, Math, Float64Array };
  if (withWindow) sb.window = sb;
  vm.createContext(sb);
  vm.runInContext(fs.readFileSync(JS, 'utf8'), sb, { filename: 'toto_art.js' });
  return withWindow ? sb.FD : vm.runInContext('globalThis.FD', sb);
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

const FD = loadArt(true);
const A = FD && FD.TotoArt;

test('loads without window/document (node-safe) and with window', () => {
  const L2 = loadArt(false);
  assert.ok(L2 && L2.TotoArt && typeof L2.TotoArt.drawArm === 'function');
  assert.ok(!/\bdocument\./.test(fs.readFileSync(JS, 'utf8')), 'no document access');
});

test('FD.TotoArt API exists', () => {
  assert.ok(A, 'FD.TotoArt missing');
  for (const f of ['drawArm', 'drawTail', 'drawScarf', 'drawHangPaws', 'headTilt', 'armLen']) assert.strictEqual(typeof A[f], 'function', f);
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
  assert.deepStrictEqual(Array.from(N.body.scarf), [106, 122], 'scarf knot (drawScarf start)');
  assert.deepStrictEqual(Array.from(N.hang.scarf), [106, 122]);
  assert.deepStrictEqual([N.head.w, N.head.h], [192, 192]);
  assert.deepStrictEqual(Array.from(N.head.joint), [96, 172]);
  assert.ok(N.headScale > 0.3 && N.headScale < 0.8 && N.head.box === N.headScale);
  assert.deepStrictEqual([N.head.hat.cx, N.head.hat.top, N.head.hat.brimY, N.head.hat.brimRx, N.head.hat.tilt], [96, 4, 62, 70, -5], 'straw hat geometry');
  assert.deepStrictEqual(Array.from(N.head.trunk.rest), [150, 122], 'resting trunk tip');
  for (const k of ['rest', 'up', 'cheer']) { const [x, y] = N.head.trunk[k]; assert.ok(x > 96 && x < 192 && y > 0 && y < 172, 'trunk tip ' + k); }
  // critter sprites (DESIGN §1 / §4): the stork's feet = where its striped rope swing stub ends
  assert.deepStrictEqual([N.ptero.w, N.ptero.h], [256, 192]);
  assert.deepStrictEqual(Array.from(N.ptero.feet), [128, 158]);
  assert.deepStrictEqual(Array.from(N.pteroBaby.feet), [64, 124]);
  assert.deepStrictEqual([N.trike.w, N.trike.h], [192, 128]);
  assert.ok(N.trike.feet[1] >= 120 && N.trike.feet[1] <= 128, 'trike feet on the bottom edge');
  assert.deepStrictEqual(Array.from(N.dragonfly.centre), [64, 64]);
});

test('stork (ptero) SVGs document the feet anchor and the rope swing stub ends there', () => {
  for (const n of ['ptero', 'ptero_flap']) {
    const src = fs.readFileSync(path.join(ASSETS, 'characters', n + '.svg'), 'utf8');
    assert.ok(/FEET ANCHOR = \(128,158\)/.test(src), n + ': feet anchor comment');
    assert.ok(src.includes('M128,146 L128,158'), n + ': rope stub runs straight down to the anchor');
    assert.ok(src.includes('M128,156 L128,158'), n + ': rope stub end at the anchor');
    assert.ok(/stork/i.test(src) && /striped rope swing/i.test(src), n + ': is the stork with its striped rope swing');
    assert.ok(src.includes('#FDFCF8') && src.includes('#35303A') && src.includes('#F2A65A') && src.includes('#F4E6C8') && src.includes('#8FBF8A'),
      n + ': white stork, deep-ink wing tips, orange beak + legs, cream rope with sage stripes');
    assert.ok(!/goose|scarf|knitted|manta|kelp|balloon|rocket|flame|hornbill|liana|#6FB7B4|#8A7A4E/i.test(src), n + ': no goose / scarf / manta / hornbill leftovers');
  }
  const down = fs.readFileSync(path.join(ASSETS, 'characters/ptero.svg'), 'utf8');
  const up = fs.readFileSync(path.join(ASSETS, 'characters/ptero_flap.svg'), 'utf8');
  assert.notStrictEqual(down, up, 'wings down and wings up differ');
});

test('drawHangPaws runs balanced and finite; ignores bad input', () => {
  const s = stubCtx();
  A.drawHangPaws(s.ctx, 10, 20, 150, { alpha: 0.5 });
  assert.strictEqual(s.depth(), 0);
  assert.ok(s.calls.filter(c => c === 'fill').length >= 2 && s.calls.includes('stroke'));
  const s2 = stubCtx();
  A.drawHangPaws(s2.ctx, NaN, 0, 150); A.drawHangPaws(s2.ctx, 0, 0, 0); A.drawHangPaws(null, 0, 0, 150);
  assert.strictEqual(s2.calls.length, 0);
});

test('drawScarf (fluttering neckerchief tips) runs balanced and finite for sit / hang / wind / phases; side −1 = behind', () => {
  for (const hang of [false, true]) for (const wind of [0, 1, 2, 9, undefined]) for (let ph = -7; ph <= 7; ph += 1.1) {
    const s = stubCtx();
    A.drawScarf(s.ctx, 0, 0, 150, ph, { hang, wind, alpha: 0.7 });
    assert.strictEqual(s.depth(), 0);
    assert.ok(s.calls.filter(c => c === 'fill').length >= 3 && s.calls.includes('stroke'), 'two tips + the knot');
  }
  const xs = side => { const s = stubCtx(); A.drawScarf(s.ctx, 0, 0, 150, 0.4, { side }); return s.pts.map(p => p[0]); };
  const k = 150 / 256;
  assert.ok(Math.min(...xs(-1)) < -30 * k && Math.max(...xs(-1)) < 12 * k, 'default tips stream out to the left (behind him)');
  assert.ok(Math.max(...xs(1)) > 30 * k, 'side +1 streams to the right');
  const s = stubCtx();
  A.drawScarf(s.ctx, NaN, 0, 150, 0); A.drawScarf(s.ctx, 0, 0, 0, 0); A.drawScarf(null, 0, 0, 150, 0);
  assert.strictEqual(s.calls.length, 0, 'degenerate input draws nothing');
});

test('armLen: rest < reach, scales with h', () => {
  assert.ok(A.armLen(150, 0) < A.armLen(150, 1));
  assert.ok(Math.abs(A.armLen(300, 0.5) / A.armLen(150, 0.5) - 2) < 1e-9);
  assert.ok(Number.isFinite(A.armLen(150, NaN)));
});

test('drawArm (stumpy elephant leg + round foot) runs on a mock ctx for many angles / lengths / options, balanced, finite', () => {
  for (let ang = -Math.PI; ang <= Math.PI + 1e-9; ang += 0.25) for (const len of [0, 5, 44, 70, 140])
    for (const opt of [undefined, {}, { point: true }, { point: true, scale: 2, alpha: 0.5 }, { bend: 9 }]) {
      const s = stubCtx();
      A.drawArm(s.ctx, 200, 300, ang, len, opt);
      assert.strictEqual(s.depth(), 0, 'save/restore unbalanced');
      assert.ok(s.calls.filter(c => c === 'fill').length >= 3, 'foot + leg + cap fills');
      assert.ok(s.calls.filter(c => c === 'stroke').length >= 4, 'foot + light edge + 2 outlines');
    }
});

test('drawArm: foot lands len px from the shoulder; up-left angles are clamped away from the face', () => {
  const handAt = (ang, len) => {   // the round foot = the arc call with the tip radius (ANCHORS.arm.tip·u)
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

test('drawTail (thin tufted elephant tail) runs for sit / hang, both sides, many phases; side −1 sits left, +1 mirrors', () => {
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
  assert.ok(minX(-1) > -64 * k, 'a short baby-elephant tail within 68 body units of the root, not a long whip');
  for (const hang of [false, true]) for (let ph = -7; ph <= 7; ph += 0.7) {
    const s2 = stubCtx(); A.drawTail(s2.ctx, 0, 0, 256, ph, { hang });
    for (const p of s2.pts) assert.ok(Math.hypot(p[0], p[1]) <= 68 + 1e-6, 'tail point too far from the root ' + p);
  }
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
  ...['sit', 'hop', 'hang'].map(n => [`characters/toto_body_${n}.svg`, 256, 256]),
  ...HEADS.map(n => [`characters/toto_head_${n}.svg`, 192, 192]),
  ['characters/toto_title.svg', 320, 480],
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
  for (const rel of ['characters/pigeon.svg', 'characters/pigeon_flap.svg', 'characters/toto_body_stand.svg',
    'characters/toto_body_walk_a.svg', 'characters/toto_body_walk_b.svg', 'characters/toucan.svg',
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
  for (const [rel] of SVGS.filter(([r]) => r.includes('toto_'))) {
    for (const m of fs.readFileSync(path.join(ASSETS, rel), 'utf8').matchAll(/id="([^"]+)"/g)) {
      assert.ok(!ids.has(m[1]) || ids.get(m[1]) === rel, `id ${m[1]} in ${rel} and ${ids.get(m[1])}`);
      ids.set(m[1], rel);
    }
  }
});

test('Toto + critters use the DESIGN §3 palette (blue-grey skin, pink inner ears, straw hat, sage band + neckerchief, warm deep-ink outline)', () => {
  const body = fs.readFileSync(path.join(ASSETS, 'characters/toto_body_sit.svg'), 'utf8');
  const head = fs.readFileSync(path.join(ASSETS, 'characters/toto_head_idle.svg'), 'utf8');
  for (const c of ['#B7C1CE', '#9AA6B6', '#D3DBE4', '#FFF4E2', '#3A3340']) assert.ok(body.includes(c), 'body ' + c);
  for (const c of ['#B7C1CE', '#F4B6BE', '#E8C77A', '#C9A55A', '#8FBF8A', '#F2A7B0', '#3A3340']) assert.ok(head.includes(c), 'head ' + c);
  for (const rel of ['characters/toto_body_sit.svg', 'characters/toto_body_hop.svg', 'characters/toto_body_hang.svg',
    'characters/toto_head_idle.svg', 'characters/toto_head_cheer.svg', 'characters/toto_title.svg']) {
    const src = fs.readFileSync(path.join(ASSETS, rel), 'utf8').toUpperCase();
    for (const ans of ['#FF9A2E', '#E84A4A', '#3C8DE8', '#4CC26B', '#9B6BE0', '#FFD23F', '#FF8FC0']) assert.ok(!src.includes(ans), rel + ': no answer colour ' + ans);
    for (const old of ['#FBF3E8', '#F1C597', '#7FC4C0', '#6FB7B4']) assert.ok(!src.includes(old), rel + ': no kitten fur / beanie / scarf colour ' + old);
  }
  for (const rel of SVGS.map(([r]) => r).filter(r => r.startsWith('characters/'))) {
    const src = fs.readFileSync(path.join(ASSETS, rel), 'utf8');
    assert.ok(!/#000000|#000"|"black"/i.test(src), rel + ': never pure black');
    assert.ok(!/#2E3A4A|#24384A|#4A2E3A|#2E2A44|#2E3A2C/i.test(src), rel + ': no old slate / sea / cocoa / plum / forest ink left (warm deep ink #3A3340)');
    assert.ok(src.includes('#3A3340'), rel + ': warm deep-ink outline');
    assert.ok(!/kitten|goose|seal|hare|puffin|scarf|beanie|snow|arctic|hedgehog|helmet|manta|kelp|clam|pearl|reef|penguin|candy|turtle|jungle|hornbill|liana|gecko|hummingbird/i.test(src), rel + ': no arctic / sea / candy / jungle leftovers');
    for (const old of ['#B5CF98', '#C08A55', '#DDB077', '#EFE2C2', '#7FA06E', '#8A7A4E', '#BFE0B0', '#D9B98A', '#8FB8C8', '#5F93B0', '#FBFDFF'])
      assert.ok(!src.toUpperCase().includes(old), rel + ': no turtle / jungle / ice colour ' + old);
  }
  for (const [rel] of SVGS) {
    const src = fs.readFileSync(path.join(ASSETS, rel), 'utf8');
    assert.ok(!/#BEEBF0|#24384A|#9FD4F2|#EEF5FA/i.test(src), rel + ': no helmet glass / sea ink / arctic sky / icy star');
  }
  const C = A.COLORS;
  assert.strictEqual(C.line, '#3A3340'); assert.strictEqual(C.skin, '#B7C1CE'); assert.strictEqual(C.ear, '#F4B6BE');
  assert.strictEqual(C.hat, '#E8C77A'); assert.strictEqual(C.band, '#8FBF8A'); assert.strictEqual(C.nail, '#FFF4E2');
  assert.strictEqual(C.scarf, C.band, 'neckerchief = sage band'); assert.strictEqual(C.hatBand, C.band);
  assert.strictEqual(C.fur, C.skin, 'legacy fur key = skin'); assert.strictEqual(C.beanie, C.hat, 'legacy beanie key = straw hat');
  assert.strictEqual(C.paw, C.skin, 'the leg ends in a round blue-grey foot'); assert.strictEqual(C.navy, C.skin, 'legacy arm key = skin');
  assert.strictEqual(C.rope, '#F4E6C8', 'cream rope swing');
  assert.deepStrictEqual([A.ANCHORS.rope.fill, A.ANCHORS.rope.dark, A.ANCHORS.rope.leaf], ['#F4E6C8', '#8C6A48', '#8FBF8A'], 'striped rope swing colours');
  const pg = fs.readFileSync(path.join(ASSETS, 'characters/ptero_baby.svg'), 'utf8');
  assert.ok(pg.includes('#F7C6C2') && pg.includes('#E9C978') && pg.includes('#C9A24E'), 'piglet pale pink in a round hay pile');
  const pf = fs.readFileSync(path.join(ASSETS, 'characters/ptero_baby_flap.svg'), 'utf8');
  assert.ok(pf.includes('#F7C6C2') && pf.includes('M44,70 L24,48') && pf.includes('M84,70 L104,48'), 'hopping piglet = both front trotters raised');
  assert.notStrictEqual(pg, pf, 'resting and hopping piglet differ');
  const lb = fs.readFileSync(path.join(ASSETS, 'characters/trike.svg'), 'utf8');
  const lh = fs.readFileSync(path.join(ASSETS, 'characters/trike_hop.svg'), 'utf8');
  assert.ok(lb.includes('#FBF6EC') && lb.includes('#5A4E4A') && !lb.includes('#FF9A2E'), 'lamb: cream wool, dark face + legs');
  assert.notStrictEqual(lb, lh, 'standing and hopping lamb differ');
  const ld = fs.readFileSync(path.join(ASSETS, 'characters/dragonfly.svg'), 'utf8');
  assert.ok(ld.includes('#D9534A') && ld.includes('#35303A') && /fill-opacity="0\.[0-9]+"/.test(ld), 'ladybird: red shell, dark spots, see-through wings');
  const st = fs.readFileSync(path.join(ASSETS, 'ui/star.svg'), 'utf8');
  assert.ok(st.includes('#FFD86B') && st.includes('#3A3340'), 'gold star, warm-ink outline');
  const se = fs.readFileSync(path.join(ASSETS, 'ui/star_empty.svg'), 'utf8');
  assert.ok(se.includes('#FFF4E2') && !/#EEF5FA|#9DB4C6|#9AAE94/i.test(se), 'empty star is warm cream (no icy blue / jungle sage)');
  const ic = fs.readFileSync(path.join(ASSETS, 'icon.svg'), 'utf8');
  assert.ok(/<rect x="0" y="0" width="512" height="512"/.test(ic), 'icon is full bleed');
  assert.ok(ic.includes('#C25A4C') && ic.includes('#C8574A') && ic.includes('#F6EEDC') && ic.includes('#FFF6DE') && ic.includes('#B7C1CE') && ic.includes('#E8C77A'),
    'icon: barn wall, red hatch doors, cream frame, hay nook, Toto in his straw hat');
  assert.ok(!/#9FD4F2|#C9925E|#7FC4C0|#FBF3E8/i.test(ic), 'icon: no arctic sky / snow globe / kitten left');
});

test('straw hat and neckerchief sit identically in every head frame (hat drawn over the face); resting frames share the trunk + ears', () => {
  const grab = n => fs.readFileSync(path.join(ASSETS, `characters/toto_head_${n}.svg`), 'utf8');
  const hatOf = src => { const i = src.indexOf('<g transform="rotate(-5 96 62)">'); assert.ok(i > 0, 'hat group'); return src.slice(i).replace(/id="h[a-z]{2}[bd]"|url\(#h[a-z]{2}[bd]\)/g, ''); };
  const nk = /<path d="M46,150 Q96,172 148,150 Q156,162 152,176 Q96,194 42,176 Q38,162 46,150 Z" fill="#8FBF8A"/;
  const ref = hatOf(grab('idle'));
  for (const n of HEADS) {
    const src = grab(n);
    assert.ok(nk.test(src), n + ': sage neckerchief wrapped round the neck (over the joint)');
    assert.ok(src.indexOf('M46,150 Q96,172') < src.indexOf('<g transform="rotate(-5 96 62)">'), n + ': neckerchief under the hat group');
    assert.strictEqual(hatOf(src), ref, n + ': identical straw hat');
    assert.ok(src.indexOf('<g transform="rotate(-5 96 62)">') > src.lastIndexOf('clip-path="url(#h' + n.slice(0, 2) + 's)"'), n + ': hat drawn over the face');
    assert.ok(src.includes('#E8C77A') && src.includes('#8FBF8A') && src.includes('#F4B6BE') && src.includes('#B7C1CE'), n + ': straw hat, sage band, pink inner ears, blue-grey skin');
  }
  // idle / blink / talk / think / oops swap quickly: the trunk and ears must not jump between them
  const earsTrunk = src => { const a = src.indexOf('</clipPath></defs>'); const e = src.slice(a, src.indexOf('<path d="M64,146')); return e; };
  const ear0 = earsTrunk(grab('idle'));
  for (const n of ['blink', 'talk', 'think', 'oops']) assert.strictEqual(earsTrunk(grab(n)), ear0, n + ': same ears as idle');
  const trunkOf = src => { const m = src.match(/<path d="M[^"]+" fill="#3A3340" stroke="#3A3340" stroke-width="7.2"/); assert.ok(m, 'trunk outline'); return m[0]; };
  for (const n of ['blink', 'talk', 'think', 'oops']) assert.strictEqual(trunkOf(grab(n)), trunkOf(grab('idle')), n + ': same resting trunk as idle');
  for (const n of ['happy', 'cheer']) {
    assert.notStrictEqual(trunkOf(grab(n)), trunkOf(grab('idle')), n + ': trunk raised');
    assert.ok(/<g transform="rotate\(-?\d+ \d+ \d+\)">/.test(grab(n).slice(0, 600)), n + ': ears flapped out');
  }
  assert.deepStrictEqual(Array.from(A.ANCHORS.head.helmet), [96, 92, 82], 'legacy bounding circle kept for old renderer code');
  const [hx, hy, hr] = A.ANCHORS.head.helmet;
  assert.ok(hx - hr >= 0 && hx + hr <= 192 && hy - hr >= 0, 'bounding circle inside the head box');
});

test('head art stays inside the 192 box (hat, neckerchief, eyes, cheeks)', () => {
  for (const n of HEADS) {
    const src = fs.readFileSync(path.join(ASSETS, `characters/toto_head_${n}.svg`), 'utf8');
    let checked = 0;
    for (const m of src.matchAll(/<(?:circle|ellipse)\b[^>]*>/g)) {
      const g = k => { const x = m[0].match(new RegExp(`\\b${k}="([-\\d.]+)"`)); return x ? +x[1] : null; };
      if (/transform=/.test(m[0])) continue;
      const cx = g('cx'), cy = g('cy'), rx = g('rx') ?? g('r'), ry = g('ry') ?? g('r');
      assert.ok(cx - rx >= 0 && cx + rx <= 192 && cy - ry >= 0 && cy + ry <= 192, `${n}: ${m[0]} outside the head box`);
      checked++;
    }
    assert.ok(checked >= 6, n + ': shapes checked');   // blink has no eye ellipses: cheeks + brim + trunk tip + nostril
  }
});

test('body frames share an identical torso; heads share an identical skull', () => {
  const grab = (rel, re) => { const m = fs.readFileSync(path.join(ASSETS, rel), 'utf8').match(re); assert.ok(m, rel); return m[1]; };
  const torso = n => grab(`characters/toto_body_${n}.svg`, /<clipPath id="[^"]+t"><path d="([^"]+)"/);
  for (const n of ['hop', 'hang']) assert.strictEqual(torso(n), torso('sit'), n);
  const skull = n => grab(`characters/toto_head_${n}.svg`, /<clipPath id="[^"]+s"><path d="([^"]+)"/);
  for (const n of HEADS) assert.strictEqual(skull(n), skull('idle'), n);
});

let fail = 0;
for (const t of tests) {
  try { t.fn(); console.log('ok   ', t.name); } catch (e) { fail++; console.log('FAIL ', t.name, '\n     ', e.message); }
}
console.log(`\n${tests.length - fail}/${tests.length} passed`);
process.exit(fail ? 1 : 0);
