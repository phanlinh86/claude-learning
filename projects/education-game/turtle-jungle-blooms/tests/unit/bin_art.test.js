#!/usr/bin/env node
// Bin's Jungle Blooms — unit tests for game/js/bin_art.js (JB.BinArt) and artist A's SVG files (no deps).
// Run from projects/education-game/turtle-jungle-blooms:   node tests/unit/bin_art.test.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..', '..');
const JS = path.join(ROOT, 'game', 'js', 'bin_art.js');
const ASSETS = path.join(ROOT, 'game', 'assets', 'default');

const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

// node-safe at load: a sandbox with no document / no DOM at all
function loadArt(withWindow) {
  const sb = { console, Math, Float64Array };
  if (withWindow) sb.window = sb;
  vm.createContext(sb);
  vm.runInContext(fs.readFileSync(JS, 'utf8'), sb, { filename: 'bin_art.js' });
  return withWindow ? sb.JB : vm.runInContext('globalThis.JB', sb);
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

const JB = loadArt(true);
const A = JB && JB.BinArt;

test('loads without window/document (node-safe) and with window', () => {
  const L2 = loadArt(false);
  assert.ok(L2 && L2.BinArt && typeof L2.BinArt.drawArm === 'function');
  assert.ok(!/\bdocument\./.test(fs.readFileSync(JS, 'utf8')), 'no document access');
});

test('JB.BinArt API exists', () => {
  assert.ok(A, 'JB.BinArt missing');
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
  assert.deepStrictEqual([N.head.hat.cx, N.head.hat.top, N.head.hat.brimY, N.head.hat.brimRx], [96, 8, 62, 72], 'explorer hat geometry');
  // critter sprites (DESIGN §1 / §4): the hornbill's feet = where its liana vine stub ends
  assert.deepStrictEqual([N.ptero.w, N.ptero.h], [256, 192]);
  assert.deepStrictEqual(Array.from(N.ptero.feet), [128, 158]);
  assert.deepStrictEqual(Array.from(N.pteroBaby.feet), [64, 124]);
  assert.deepStrictEqual([N.trike.w, N.trike.h], [192, 128]);
  assert.ok(N.trike.feet[1] >= 120 && N.trike.feet[1] <= 128, 'trike feet on the bottom edge');
  assert.deepStrictEqual(Array.from(N.dragonfly.centre), [64, 64]);
});

test('hornbill (ptero) SVGs document the feet anchor and the liana vine stub ends there', () => {
  for (const n of ['ptero', 'ptero_flap']) {
    const src = fs.readFileSync(path.join(ASSETS, 'characters', n + '.svg'), 'utf8');
    assert.ok(/FEET ANCHOR = \(128,158\)/.test(src), n + ': feet anchor comment');
    assert.ok(src.includes('M128,146 L128,158'), n + ': vine stub runs straight down to the anchor');
    assert.ok(src.includes('M128,156 L128,158'), n + ': vine stub end at the anchor');
    assert.ok(/hornbill/i.test(src) && /liana vine/i.test(src), n + ': is the hornbill with its liana vine');
    assert.ok(src.includes('#6F7F92') && src.includes('#E8B65A') && src.includes('#8A7A4E'), n + ': slate body, ochre beak, liana vine');
    assert.ok(!/manta|kelp|balloon|rocket|flame/i.test(src), n + ': no manta / kelp / balloon leftovers');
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

test('armLen: rest < reach, scales with h', () => {
  assert.ok(A.armLen(150, 0) < A.armLen(150, 1));
  assert.ok(Math.abs(A.armLen(300, 0.5) / A.armLen(150, 0.5) - 2) < 1e-9);
  assert.ok(Number.isFinite(A.armLen(150, NaN)));
});

test('drawArm (stubby turtle leg + foot) runs on a mock ctx for many angles / lengths / options, balanced, finite', () => {
  for (let ang = -Math.PI; ang <= Math.PI + 1e-9; ang += 0.25) for (const len of [0, 5, 44, 70, 140])
    for (const opt of [undefined, {}, { point: true }, { point: true, scale: 2, alpha: 0.5 }, { bend: 9 }]) {
      const s = stubCtx();
      A.drawArm(s.ctx, 200, 300, ang, len, opt);
      assert.strictEqual(s.depth(), 0, 'save/restore unbalanced');
      assert.ok(s.calls.filter(c => c === 'fill').length >= 3, 'tip + blade + cap fills');
      assert.ok(s.calls.filter(c => c === 'stroke').length >= 4, 'tip + light edge + 2 outlines');
    }
});

test('drawArm: paw lands len px from the shoulder; up-left angles are clamped away from the face', () => {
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

test('drawTail (tiny pointed turtle tail) runs for sit / hang, both sides, many phases; side −1 sits left, +1 mirrors', () => {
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
  ...['sit', 'hop', 'hang'].map(n => [`characters/bin_body_${n}.svg`, 256, 256]),
  ...HEADS.map(n => [`characters/bin_head_${n}.svg`, 192, 192]),
  ['characters/bin_title.svg', 320, 480],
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
  for (const rel of ['characters/pigeon.svg', 'characters/pigeon_flap.svg', 'characters/bin_body_stand.svg',
    'characters/bin_body_walk_a.svg', 'characters/bin_body_walk_b.svg', 'characters/toucan.svg',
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
  for (const [rel] of SVGS.filter(([r]) => r.includes('bin_'))) {
    for (const m of fs.readFileSync(path.join(ASSETS, rel), 'utf8').matchAll(/id="([^"]+)"/g)) {
      assert.ok(!ids.has(m[1]) || ids.get(m[1]) === rel, `id ${m[1]} in ${rel} and ${ids.get(m[1])}`);
      ids.set(m[1], rel);
    }
  }
});

test('Bin + critters use the DESIGN §3 palette (mint-olive skin, caramel shell, cream belly, explorer hat, forest-ink outline)', () => {
  const body = fs.readFileSync(path.join(ASSETS, 'characters/bin_body_sit.svg'), 'utf8');
  const head = fs.readFileSync(path.join(ASSETS, 'characters/bin_head_idle.svg'), 'utf8');
  for (const c of ['#B5CF98', '#C08A55', '#DDB077', '#F2DDB4', '#F4E6C4', '#2E3A2C']) assert.ok(body.includes(c), 'body ' + c);
  for (const c of ['#B5CF98', '#F2A9A0', '#EFE2C2', '#6FB3A8', '#7FA06E', '#F2DDB4', '#2E3A2C']) assert.ok(head.includes(c), 'head ' + c);
  for (const rel of ['characters/bin_body_sit.svg', 'characters/bin_body_hop.svg', 'characters/bin_body_hang.svg',
    'characters/bin_head_idle.svg', 'characters/bin_head_cheer.svg', 'characters/bin_title.svg']) {
    const src = fs.readFileSync(path.join(ASSETS, rel), 'utf8').toUpperCase();
    for (const ans of ['#FF9A2E', '#E84A4A', '#3C8DE8', '#4CC26B', '#9B6BE0', '#FFD23F', '#FF8FC0']) assert.ok(!src.includes(ans), rel + ': no answer colour ' + ans);
  }
  for (const rel of SVGS.map(([r]) => r).filter(r => r.startsWith('characters/'))) {
    const src = fs.readFileSync(path.join(ASSETS, rel), 'utf8');
    assert.ok(!/#000000|#000"|"black"/i.test(src), rel + ': never pure black');
    assert.ok(!/#24384A|#4A2E3A|#2E2A44/i.test(src), rel + ': no old sea-ink / cocoa / plum outline left (forest-ink #2E3A2C)');
    assert.ok(src.includes('#2E3A2C'), rel + ': forest-ink outline');
    assert.ok(!/hedgehog|helmet|manta|kelp|clam|pearl|reef|puffer|seahorse|penguin|candy|balloon/i.test(src), rel + ': no sea / candy leftovers');
  }
  for (const [rel] of SVGS) {
    const src = fs.readFileSync(path.join(ASSETS, rel), 'utf8');
    assert.ok(!/#BEEBF0|#24384A/i.test(src), rel + ': no helmet glass / sea ink');
  }
  const C = A.COLORS;
  assert.strictEqual(C.line, '#2E3A2C'); assert.strictEqual(C.skin, '#B5CF98'); assert.strictEqual(C.belly, '#F4E6C4');
  assert.strictEqual(C.shell, '#C08A55'); assert.strictEqual(C.hat, '#EFE2C2'); assert.strictEqual(C.hatBand, '#6FB3A8');
  assert.strictEqual(C.cheek, '#F2A9A0');
  assert.strictEqual(C.paw, C.skin, 'the leg ends in a round skin foot'); assert.strictEqual(C.navy, C.skin, 'legacy arm key = skin');
  assert.strictEqual(C.fur, C.skin, 'legacy fur key = skin');
  assert.deepStrictEqual([A.ANCHORS.rope.fill, A.ANCHORS.rope.dark, A.ANCHORS.rope.leaf], ['#8A7A4E', '#5C5034', '#7FA06E'], 'liana vine colours');
  const fr = fs.readFileSync(path.join(ASSETS, 'characters/ptero_baby.svg'), 'utf8');
  assert.ok(fr.includes('#BFE0B0') && fr.includes('#FBF3DE') && fr.includes('#F4C2A6') && !fr.includes('#4CC26B'),
    'tree frog pale mint (not answer green), cream belly, peach toe pads');
  const fp = fs.readFileSync(path.join(ASSETS, 'characters/ptero_baby_flap.svg'), 'utf8');
  assert.ok(fp.includes('#BFE0B0') && /<circle cx="92" cy="88" r="19" fill="#F8E6D2"/.test(fp), 'puffed tree frog = round throat balloon');
  assert.notStrictEqual(fr, fp, 'normal and puffed frog differ');
  const gk = fs.readFileSync(path.join(ASSETS, 'characters/trike.svg'), 'utf8');
  assert.ok(gk.includes('#D9B98A') && gk.includes('#A8835A') && !gk.includes('#FF9A2E'), 'gecko warm sand with soft brown spots');
  const hm = fs.readFileSync(path.join(ASSETS, 'characters/dragonfly.svg'), 'utf8');
  assert.ok(hm.includes('#8FB8C8') && hm.includes('#B9A4D4') && /fill-opacity="0\.[0-9]+"/.test(hm), 'hummingbird teal-lilac with blurred wings');
  const st = fs.readFileSync(path.join(ASSETS, 'ui/star.svg'), 'utf8');
  assert.ok(st.includes('#FFD86B') && st.includes('#2E3A2C'), 'gold star, forest-ink outline');
  const ic = fs.readFileSync(path.join(ASSETS, 'icon.svg'), 'utf8');
  assert.ok(/<rect x="0" y="0" width="512" height="512"/.test(ic), 'icon is full bleed');
  assert.ok(ic.includes('#7FA06E') && ic.includes('#F7E3CF') && ic.includes('#FFF6E4') && ic.includes('#EFE2C2'),
    'icon: jungle green, a cream-peach bloom with its centre disc, Bin in his hat');
});

test('explorer hat + shell rim sit identically in every head frame (drawn over the face)', () => {
  const grab = n => fs.readFileSync(path.join(ASSETS, `characters/bin_head_${n}.svg`), 'utf8');
  const hatOf = src => { const i = src.indexOf('<g transform="rotate(-6 96 62)">'); assert.ok(i > 0, 'hat group'); return src.slice(i).replace(/id="h[a-z]{2}d"|url\(#h[a-z]{2}d\)/g, ''); };
  const rim = /<rect x="46" y="166" width="100" height="22" rx="11" fill="#F2DDB4"/;
  const ref = hatOf(grab('idle'));
  for (const n of HEADS) {
    const src = grab(n);
    assert.ok(rim.test(src), n + ': cream shell rim round the neck');
    assert.strictEqual(hatOf(src), ref, n + ': identical hat');
    assert.ok(src.indexOf('<g transform="rotate(-6 96 62)">') > src.lastIndexOf('clip-path="url(#h' + n.slice(0, 2) + 's)"'), n + ': hat drawn over the face');
    assert.ok(src.includes('#6FB3A8') && src.includes('#7FA06E'), n + ': teal band + tucked leaf');
  }
  assert.deepStrictEqual(Array.from(A.ANCHORS.head.helmet), [96, 92, 82], 'legacy bounding circle kept for old renderer code');
  const [hx, hy, hr] = A.ANCHORS.head.helmet;
  assert.ok(hx - hr >= 0 && hx + hr <= 192 && hy - hr >= 0, 'bounding circle inside the head box');
});

test('head art stays inside the 192 box (hat brim, rim, eyes, cheeks)', () => {
  for (const n of HEADS) {
    const src = fs.readFileSync(path.join(ASSETS, `characters/bin_head_${n}.svg`), 'utf8');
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
  const torso = n => grab(`characters/bin_body_${n}.svg`, /<clipPath id="[^"]+t"><path d="([^"]+)"/);
  for (const n of ['hop', 'hang']) assert.strictEqual(torso(n), torso('sit'), n);
  const skull = n => grab(`characters/bin_head_${n}.svg`, /<clipPath id="[^"]+s"><path d="([^"]+)"/);
  for (const n of HEADS) assert.strictEqual(skull(n), skull('idle'), n);
});

let fail = 0;
for (const t of tests) {
  try { t.fn(); console.log('ok   ', t.name); } catch (e) { fail++; console.log('FAIL ', t.name, '\n     ', e.message); }
}
console.log(`\n${tests.length - fail}/${tests.length} passed`);
process.exit(fail ? 1 : 0);
