#!/usr/bin/env node
// Character, piece and item art for Drizzle's Deep Orchard.
// 100% original hand-written SVG: no <text>, fonts, <image>, scripts or external refs.
// Style (docs/DESIGN.md §3): 3 px outline in a darker shade of the fill (never black), round joins,
// one-step shading (darker lower-right shape + one small upper-left highlight), dot eyes with a glint.
//
// Anchors (as built):
//   drizzle_*.svg  200×140, body centre (100,70); the cloud body is ONE fixed set of circles (CLOUD)
//                  so its outline is identical in all four frames; drip in `drop` centred (100,128).
//   mo_*.svg       160×160, mound bottom centre (80,152).
//   piece_*.svg    120×120, centre (60,60); soil mound bottom y 108 (tree trunk base y 108).
//   raindrop.svg   120×140, the round part is centred (60,82) where the falling piece sits.
//   apple.svg      64×64, body centre (32,34).
//   basket*.svg    140×110, mouth (rim) y 34, bottom centre (70,104).
//   vine_leaf.svg  48×48, stem base (6,42), leaf up-right.  vine_flower/bud 64×64, centre (32,32).
//   icon.svg       512×512 opaque.
// Usage: node tools/art-characters/gen.js   (writes into game/assets/default/)
'use strict';
const fs = require('fs');
const path = require('path');

const OUT = path.resolve(__dirname, '../../game/assets/default');

// ---------------------------------------------------------------- palette
const P = {
  // Drizzle (white-lilac cloud)
  cloud: '#f4f2ff', cloudShade: '#d8d2f6', cloudLine: '#8f86c8', cloudHi: '#ffffff',
  eye: '#3e3170', cheek: '#ff9fbf', mouthIn: '#b8466e', tongue: '#ff8aa8',
  water: '#7fcfff', waterLine: '#3f9ad8', waterHi: '#ffffff',
  // shared face
  glint: '#ffffff',
  // soil mound
  soil: '#bb7f47', soilShade: '#93603a', soilHi: '#e0ad74', soilLine: '#5c371b', crumb: '#6e4422',
  // seed
  seed: '#b4652c', seedShade: '#8a4a1e', seedHi: '#f2bf86', seedLine: '#4c2810', seedFace: '#3a1c0a',
  // leaves (sprout + vine)
  leaf: '#72cf4a', leafShade: '#4fae35', leafHi: '#c6f59a', leafLine: '#2e7a26', stem: '#5aae3a',
  // sapling crown (fresh yellow-green)
  young: '#9ada54', youngShade: '#74bb3a', youngHi: '#dcf7a6', youngLine: '#467e22', blossom: '#ffffff', blossomC: '#ffd84a',
  // tree crown (deep green)
  crown: '#45ac48', crownShade: '#318b3a', crownHi: '#9be08a', crownLine: '#1f5e2a',
  bark: '#9c6438', barkShade: '#764621', barkHi: '#c88d5a', barkLine: '#55331a',
  // apple
  apple: '#ef3b3b', appleShade: '#c4262f', appleHi: '#ffffff', appleLine: '#871622',
  // pebble
  peb: '#9dadc4', pebShade: '#7a8ba6', pebHi: '#e2eaf5', pebLine: '#4c5a74',
  // crystal
  lil: '#c9a8ff', lilShade: '#a684f0', lilHi: '#f2e9ff', lilLine: '#6548b4',
  cy: '#8de8f4', cyShade: '#55c3dc', cyHi: '#e4fcff', cyLine: '#2a8aa2',
  // rainbow drop
  rb: ['#ff5d5d', '#ffa33f', '#ffe14d', '#6bd35a', '#4ab6ff', '#a27bff'], rbLine: '#4f5fc4',
  // Mo the mole
  mole: '#8a5d48', moleShade: '#6a4434', moleHi: '#b58a70', moleLine: '#43281c', muzzle: '#d2a78c', muzzleShade: '#b88a70',
  pink: '#ff9cb2', pinkShade: '#e67792', pinkLine: '#b24a66',
  hat: '#ffc83a', hatShade: '#e0a01a', hatHi: '#fff0a8', hatLine: '#9a6a0e', lamp: '#fffbd6', lampLine: '#c9a22a',
  blade: '#c5d1e0', bladeShade: '#9aaabe', bladeLine: '#55657e', handle: '#ef6a3a', handleLine: '#9a3a1a',
  // basket
  wick: '#dda55c', wickShade: '#b77d37', wickHi: '#f6d395', wickLine: '#7c4e1c', wickIn: '#6e4420',
  // vine flower
  petal: '#ff8fbb', petalShade: '#ea679c', petalHi: '#ffd5e6', petalLine: '#b23e70', pollen: '#ffd23f', pollenLine: '#b4860e',
  // icon
  sky0: '#7fcdf6', sky1: '#d4f1ff', grass: '#7cc957', grassLine: '#4d9a36', ground0: '#9a6a44', ground1: '#6e4a30',
};

// ---------------------------------------------------------------- helpers
const f = (n) => +(+n).toFixed(2);
const D = Math.PI / 180;
const svg = (w, h, body, defs = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n` +
  (defs ? `<defs>${defs}</defs>\n` : '') + `${body}\n</svg>\n`;
const ell = (cx, cy, rx, ry) =>
  `M${f(cx - rx)} ${f(cy)}A${f(rx)} ${f(ry)} 0 1 0 ${f(cx + rx)} ${f(cy)}A${f(rx)} ${f(ry)} 0 1 0 ${f(cx - rx)} ${f(cy)}Z`;
const circ = (cx, cy, r) => ell(cx, cy, r, r);
let _id = 0;
let PFX = 'a';
const nid = () => `${PFX}${++_id}`;
const line = (d, c, w, extra = '') =>
  `<path d="${d}" fill="none" stroke="${c}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const dot = (cx, cy, r, c, extra = '') => `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${c}"${extra}/>`;
const g = (tr, s) => `<g transform="${tr}">${s}</g>`;

// filled shape + clipped one-step shade + highlight, outline on top
function shape(d, fill, lineC, opt = {}) {
  const sw = opt.sw ?? 3;
  let s = '';
  if (opt.shade || opt.hi || opt.inner) {
    const id = nid();
    s += `<clipPath id="${id}"><path d="${d}"/></clipPath>`;
    s += `<path d="${d}" fill="${fill}"${opt.fillOp != null ? ` fill-opacity="${opt.fillOp}"` : ''}/>`;
    s += `<g clip-path="url(#${id})">`;
    if (opt.inner) s += opt.inner;
    if (opt.shade) s += `<path d="${opt.shade}" fill="${opt.shadeFill}"${opt.shadeOp ? ` opacity="${opt.shadeOp}"` : ''}/>`;
    if (opt.hi) s += `<path d="${opt.hi}" fill="${opt.hiFill ?? '#fff'}" opacity="${opt.hiOp ?? 0.65}"/>`;
    s += `</g>`;
  } else s += `<path d="${d}" fill="${fill}"${opt.fillOp != null ? ` fill-opacity="${opt.fillOp}"` : ''}/>`;
  if (sw) s += `<path d="${d}" fill="none" stroke="${lineC}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"${opt.lineOp != null ? ` stroke-opacity="${opt.lineOp}"` : ''}/>`;
  return opt.tr ? g(opt.tr, s) : s;
}
// union of circles drawn as one outlined blob (outline sits outside the circles)
function blob(circles, fill, lineC, sw = 3, opt = {}) {
  const id = nid();
  const cs = circles.map(([x, y, r]) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}"/>`).join('');
  let s = `<clipPath id="${id}">${cs}</clipPath>`;
  s += `<g fill="${lineC}" stroke="${lineC}" stroke-width="${sw * 2}">${cs}</g>`;
  s += `<g fill="${fill}">${cs}</g>`;
  if (opt.inner) s += `<g clip-path="url(#${id})">${opt.inner}</g>`;
  return s;
}
// thick round stroke with an outline (arms, stems)
function limb(d, w, fill, lineC, sw = 3) {
  return line(d, lineC, w + sw * 2) + line(d, fill, w);
}
// 4-point twinkle
function sparkle(cx, cy, r, fill = '#fff', stroke = null, sw = 1.5, k = 0.24) {
  const q = r * k;
  const d = `M${f(cx)} ${f(cy - r)}Q${f(cx + q)} ${f(cy - q)} ${f(cx + r)} ${f(cy)}Q${f(cx + q)} ${f(cy + q)} ${f(cx)} ${f(cy + r)}Q${f(cx - q)} ${f(cy + q)} ${f(cx - r)} ${f(cy)}Q${f(cx - q)} ${f(cy - q)} ${f(cx)} ${f(cy - r)}Z`;
  return `<path d="${d}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"` : ''}/>`;
}
// water-drop outline: round body (cx,cy,r) with a point at (cx, tipY)
function dropPath(cx, cy, r, tipY) {
  const h = cy - tipY; // distance centre → tip
  const a = Math.asin(Math.min(0.98, r / h)); // tangent angle
  const tx = r * Math.cos(a), ty = r * Math.sin(a);
  const lx = cx - tx, rx = cx + tx, yy = cy - ty;
  const k = 0.45;
  return `M${f(cx)} ${f(tipY)}C${f(cx + (rx - cx) * k)} ${f(tipY + (yy - tipY) * 0.45)} ${f(rx)} ${f(yy - (yy - tipY) * 0.25)} ${f(rx)} ${f(yy)}` +
    `A${f(r)} ${f(r)} 0 1 1 ${f(lx)} ${f(yy)}` +
    `C${f(lx)} ${f(yy - (yy - tipY) * 0.25)} ${f(cx - (cx - lx) * k)} ${f(tipY + (yy - tipY) * 0.45)} ${f(cx)} ${f(tipY)}Z`;
}
// soil mound: hump from x0..x1, peak y `top`, flat bottom at `bot`
function moundPath(cx, w, top, bot = 108) {
  const x0 = cx - w / 2, x1 = cx + w / 2;
  const c = (top - bot / 4) / 0.75; // cubic peak = top
  return `M${f(x0)} ${f(bot)}C${f(x0 + w * 0.06)} ${f(c)} ${f(x1 - w * 0.06)} ${f(c)} ${f(x1)} ${f(bot)}Z`;
}
function mound(cx, w, top, bot = 108, opt = {}) {
  const h = bot - top;
  let crumbs = '';
  if (opt.crumbs !== false) {
    crumbs += dot(cx - w * 0.22, top + h * 0.62, 1.8, P.crumb, ' opacity="0.8"');
    crumbs += dot(cx + w * 0.08, top + h * 0.78, 1.5, P.crumb, ' opacity="0.8"');
    crumbs += dot(cx + w * 0.3, top + h * 0.55, 1.3, P.crumb, ' opacity="0.7"');
  }
  return shape(moundPath(cx, w, top, bot), P.soil, P.soilLine, {
    inner: crumbs,
    shade: ell(cx + w * 0.34, bot + h * 0.2, w * 0.42, h * 0.9), shadeFill: P.soilShade,
    hi: ell(cx - w * 0.2, top + h * 0.3, w * 0.13, h * 0.13), hiFill: P.soilHi, hiOp: 0.9,
  });
}
// dot eyes with a glint
function eyes(cx, cy, dx, r, col = P.eye) {
  let s = '';
  for (const x of [cx - dx, cx + dx]) {
    s += `<ellipse cx="${f(x)}" cy="${f(cy)}" rx="${f(r * 0.85)}" ry="${f(r)}" fill="${col}"/>`;
    s += dot(x - r * 0.28, cy - r * 0.38, r * 0.36, P.glint);
  }
  return s;
}
const cheeks = (cx, cy, dx, rx, ry, col = P.cheek, op = 0.75) =>
  `<ellipse cx="${f(cx - dx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}" fill="${col}" opacity="${op}"/>` +
  `<ellipse cx="${f(cx + dx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}" fill="${col}" opacity="${op}"/>`;
const smile = (cx, cy, w, h, col, sw) => line(`M${f(cx - w)} ${f(cy)}Q${f(cx)} ${f(cy + h)} ${f(cx + w)} ${f(cy)}`, col, sw);
// closed happy eyes ^ ^
const happyEyes = (cx, cy, dx, r, col, sw) =>
  [cx - dx, cx + dx].map((x) => line(`M${f(x - r)} ${f(cy + r * 0.35)}Q${f(x)} ${f(cy - r * 0.9)} ${f(x + r)} ${f(cy + r * 0.35)}`, col, sw)).join('');
// sleepy eyes (u-shaped lids)
const sleepyEyes = (cx, cy, dx, r, col, sw) =>
  [cx - dx, cx + dx].map((x) => line(`M${f(x - r)} ${f(cy - r * 0.2)}Q${f(x)} ${f(cy + r * 0.8)} ${f(x + r)} ${f(cy - r * 0.2)}`, col, sw)).join('');

// ================================================================= DRIZZLE
// One fixed set of circles → identical body outline in every frame.
const CLOUD = [
  [100, 50, 30], [70, 60, 25], [130, 60, 25], [46, 78, 22], [154, 78, 22],
  [100, 82, 34], [68, 90, 22], [132, 90, 22], [84, 42, 18], [118, 44, 19],
];
// body extents ≈ x 21…179, y 9…115
function drizzleBody() {
  const inner =
    `<path d="${ell(124, 104, 74, 34)}" fill="${P.cloudShade}"/>` +
    `<path d="${ell(156, 90, 22, 16)}" fill="${P.cloudShade}"/>` +
    `<path d="${ell(80, 34, 15, 8)}" fill="${P.cloudHi}" opacity="0.95"/>` +
    `<path d="${ell(52, 70, 8, 5)}" fill="${P.cloudHi}" opacity="0.9"/>`;
  return blob(CLOUD, P.cloud, P.cloudLine, 3, { inner });
}
function cloudArm(x, y, rot) {
  return shape(ell(0, 0, 12, 8.5), P.cloud, P.cloudLine, {
    shade: ell(4, 5, 12, 6), shadeFill: P.cloudShade, tr: `translate(${x} ${y}) rotate(${rot})`,
  });
}
function drizzle(frame) {
  PFX = 'd' + frame[0]; _id = 0;
  const C = P.cloudLine, E = P.eye;
  const fx = 100, fy = 76; // face centre
  let back = '', s = '', front = '';
  if (frame === 'idle') {
    back += cloudArm(26, 96, 35) + cloudArm(174, 96, -35);
  } else if (frame === 'happy') {
    back += cloudArm(32, 54, -55) + cloudArm(168, 54, 55);
  } else if (frame === 'oops') {
    back += cloudArm(26, 98, 40) + cloudArm(174, 98, -40);
  }
  s += drizzleBody();
  // face
  if (frame === 'idle') {
    s += cheeks(fx, fy + 10, 28, 9, 5.5);
    s += eyes(fx, fy - 2, 15, 6.5, E);
    s += smile(fx, fy + 9, 7, 6, E, 3);
  } else if (frame === 'happy') {
    s += cheeks(fx, fy + 9, 29, 10, 6, P.cheek, 0.9);
    s += happyEyes(fx, fy - 2, 15, 6.5, E, 3.4);
    const m = `M${fx - 10} ${fy + 7}Q${fx} ${fy + 7} ${fx + 10} ${fy + 7}Q${fx + 9} ${fy + 20} ${fx} ${fy + 20}Q${fx - 9} ${fy + 20} ${fx - 10} ${fy + 7}Z`;
    s += shape(m, P.mouthIn, E, { sw: 2.6, inner: `<path d="${ell(fx, fy + 20, 7, 5)}" fill="${P.tongue}"/>` });
    // little rainbow sparkle (upper right, beside the head)
    const rb = [P.rb[0], P.rb[2], P.rb[4]];
    rb.forEach((c, i) => {
      const r = 16 - i * 4;
      front += line(`M${170 - r} 26A${r} ${r} 0 0 1 ${170 + r} 26`, c, 4);
    });
    front += sparkle(190, 12, 7, '#fffbe0', P.cloudLine, 1.4) + sparkle(150, 10, 4.5, '#ffffff', P.cloudLine, 1.2);
    front += sparkle(14, 30, 5, '#fffbe0', P.cloudLine, 1.2);
  } else if (frame === 'drop') {
    // squeezing: eyes shut tight > <, puffed cheeks, pressed mouth, arms hugging the belly
    s += cheeks(fx, fy + 8, 27, 11, 7.5, P.cheek, 0.95);
    s += line(`M${fx - 21} ${fy - 7}L${fx - 11} ${fy - 2}L${fx - 21} ${fy + 3}`, E, 3.4);
    s += line(`M${fx + 21} ${fy - 7}L${fx + 11} ${fy - 2}L${fx + 21} ${fy + 3}`, E, 3.4);
    s += line(`M${fx - 7} ${fy + 12}Q${fx - 3.5} ${fy + 9} ${fx} ${fy + 12}Q${fx + 3.5} ${fy + 15} ${fx + 7} ${fy + 12}`, E, 3);
    // squeeze lines beside the body
    front += line('M12 66L4 62M12 78L3 78M188 66L196 62M188 78L197 78', C, 2.6, ' opacity="0.8"');
    // arms pressed onto the belly
    front += cloudArm(58, 104, -25) + cloudArm(142, 104, 25);
    // the drip forming at the belly, centred (100,128)
    const dp = dropPath(100, 128, 8.5, 110);
    front += shape(dp, P.water, P.waterLine, {
      sw: 2.6, fillOp: 0.85,
      shade: ell(105, 133, 7, 5), shadeFill: P.waterLine, shadeOp: 0.35,
      hi: ell(96.5, 125, 2.4, 3.4), hiFill: P.waterHi, hiOp: 0.95,
    });
  } else if (frame === 'oops') {
    s += cheeks(fx, fy + 11, 28, 8, 5, P.cheek, 0.6);
    // worried brows
    s += line(`M${fx - 23} ${fy - 13}L${fx - 9} ${fy - 17}`, E, 3) + line(`M${fx + 23} ${fy - 13}L${fx + 9} ${fy - 17}`, E, 3);
    s += eyes(fx, fy - 2, 15, 7, E);
    s += line(`M${fx - 9} ${fy + 13}Q${fx - 4.5} ${fy + 9} ${fx} ${fy + 13}Q${fx + 4.5} ${fy + 17} ${fx + 9} ${fy + 13}`, E, 3);
    // sweat drop
    front += shape(dropPath(150, 40, 6.5, 24), P.water, P.waterLine, {
      sw: 2.4, hi: ell(147.5, 38, 1.8, 2.6), hiFill: '#fff', hiOp: 0.95,
    });
  }
  return svg(200, 140, back + s + front);
}

// ================================================================= MO THE MOLE
function trowel(x, y, rot) {
  // handle down from (0,0), blade pointing up (towards -y)
  let s = '';
  s += shape(`M-4 2H4V24A4 4 0 0 1 -4 24Z`, P.handle, P.handleLine, { sw: 2.6, hi: 'M-2.5 4H-0.5V22H-2.5Z', hiOp: 0.5 });
  s += line('M0 2V-4', P.bladeLine, 3.4);
  const blade = 'M0 -30C9 -24 11 -12 8 -4H-8C-11 -12 -9 -24 0 -30Z';
  s += shape(blade, P.blade, P.bladeLine, { sw: 2.6, shade: 'M2 -30L12 -30L12 -2L2 -2Z', shadeFill: P.bladeShade, hi: ell(-3.5, -18, 1.8, 6), hiOp: 0.9 });
  return g(`translate(${x} ${y}) rotate(${rot})`, s);
}
function moHand(x, y, rot = 0) {
  let s = shape(ell(0, 0, 9, 7.5), P.pink, P.pinkLine, { sw: 2.6, shade: ell(4, 5, 8, 5), shadeFill: P.pinkShade });
  s += line('M-5 -6L-6 -10M0 -7L0 -11M5 -6L6 -10', P.pinkLine, 2);
  return g(`translate(${x} ${y}) rotate(${rot})`, s);
}
function mo(frame) {
  PFX = 'm' + frame[0]; _id = 0;
  const L = P.moleLine;
  let s = '';
  const cheer = frame === 'cheer';
  // arms behind the body for cheer (raised)
  if (cheer) {
    s += line('M50 100L30 60', L, 18) + line('M50 100L30 60', P.mole, 12);
    s += line('M110 100L130 60', L, 18) + line('M110 100L130 60', P.mole, 12);
    s += trowel(134, 50, 18);
    s += moHand(30, 58, -20) + moHand(130, 58, 20);
  }
  // body: rounded bean rising out of the mound
  const body = 'M35 134C33 92 42 52 80 50C118 52 127 92 125 134Z';
  s += shape(body, P.mole, L, {
    shade: ell(118, 120, 34, 60), shadeFill: P.moleShade,
    hi: ell(58, 76, 6, 11), hiFill: P.moleHi, hiOp: 0.9,
  });
  // velvet tummy
  s += `<path d="${ell(80, 124, 22, 16)}" fill="${P.muzzle}" opacity="0.7"/>`;
  // muzzle + nose
  s += shape(ell(80, 96, 19, 13), P.muzzle, P.moleLine, { sw: 2.6, shade: ell(90, 104, 16, 8), shadeFill: P.muzzleShade });
  s += shape(ell(80, 89, 9, 7), P.pink, P.pinkLine, { sw: 2.6, shade: ell(84, 93, 7, 4), shadeFill: P.pinkShade, hi: ell(77, 87, 2.6, 1.8), hiOp: 0.95 });
  // mouth
  s += line(cheer ? 'M73 101Q80 110 87 101' : 'M74 101Q77 104 80 101Q83 104 86 101', L, 2.4);
  if (cheer) s += `<path d="M75 102Q80 108 85 102Z" fill="${P.mouthIn}"/>`;
  // whisker dots
  s += dot(68, 97, 1.2, L) + dot(65, 101, 1.2, L) + dot(92, 97, 1.2, L) + dot(95, 101, 1.2, L);
  // eyes (moles have tiny eyes: small happy dots / closed arcs on cheer)
  s += cheer ? happyEyes(80, 79, 14, 5, P.eye, 3) : eyes(80, 78, 14, 5.2, '#2a1810');
  s += cheeks(80, 88, 22, 5.5, 3.5, P.cheek, 0.7);
  // miner's lamp hat
  const hat = 'M52 62C52 40 66 32 80 32C94 32 108 40 108 62Z';
  s += shape(hat, P.hat, P.hatLine, { shade: ell(104, 62, 18, 24), shadeFill: P.hatShade, hi: ell(64, 44, 5, 3.4), hiFill: P.hatHi, hiOp: 0.95 });
  s += shape('M46 60H114A4 4 0 0 1 114 68H46A4 4 0 0 1 46 60Z', P.hat, P.hatLine, { shade: 'M80 64H120V70H80Z', shadeFill: P.hatShade });
  s += `<circle cx="80" cy="45" r="14" fill="${P.lamp}" opacity="0.35"/>`;
  s += shape(circ(80, 45, 8), P.lamp, P.lampLine, { sw: 2.6, hi: ell(77.5, 42.5, 2.6, 2), hiOp: 1 });
  // mound (front) — covers the body bottom
  s += mound(80, 140, 118, 152);
  // little soil crumbs flicked up
  s += dot(24, 112, 2.5, P.soil) + dot(138, 108, 2.2, P.soil) + dot(132, 100, 1.6, P.soilShade);
  if (!cheer) {
    // hands resting on the mound edge, right hand holds the trowel up
    s += trowel(118, 118, 14);
    s += moHand(52, 120, -10) + moHand(114, 120, 10);
  }
  return svg(160, 160, s);
}

// ================================================================= PIECES
function seedShape(cx, cy, rx, ry) {
  // egg/teardrop seed with a soft point on top
  return `M${f(cx)} ${f(cy - ry)}C${f(cx + rx * 0.7)} ${f(cy - ry * 0.75)} ${f(cx + rx)} ${f(cy - ry * 0.05)} ${f(cx + rx)} ${f(cy + ry * 0.3)}` +
    `C${f(cx + rx)} ${f(cy + ry * 0.8)} ${f(cx + rx * 0.55)} ${f(cy + ry)} ${f(cx)} ${f(cy + ry)}` +
    `C${f(cx - rx * 0.55)} ${f(cy + ry)} ${f(cx - rx)} ${f(cy + ry * 0.8)} ${f(cx - rx)} ${f(cy + ry * 0.3)}` +
    `C${f(cx - rx)} ${f(cy - ry * 0.05)} ${f(cx - rx * 0.7)} ${f(cy - ry * 0.75)} ${f(cx)} ${f(cy - ry)}Z`;
}
function pieceSeed() {
  PFX = 'ps'; _id = 0;
  let s = '';
  const cx = 60, cy = 72;
  s += shape(seedShape(cx, cy, 22, 27), P.seed, P.seedLine, {
    shade: ell(cx + 14, cy + 14, 16, 20), shadeFill: P.seedShade,
    hi: ell(cx - 8, cy - 10, 4, 7), hiFill: P.seedHi, hiOp: 0.95,
  });
  s += eyes(cx, cy + 2, 8.5, 4, P.seedFace);
  s += cheeks(cx, cy + 9, 14, 4, 2.6, P.cheek, 0.85);
  s += smile(cx, cy + 9, 4, 3.4, P.seedFace, 2.4);
  s += mound(60, 76, 92, 108);
  return svg(120, 120, s);
}
function leafShape(len, wid) { // leaf along +x from origin
  return `M0 0C${f(len * 0.25)} ${f(-wid)} ${f(len * 0.8)} ${f(-wid)} ${f(len)} 0C${f(len * 0.8)} ${f(wid)} ${f(len * 0.25)} ${f(wid)} 0 0Z`;
}
function leaf(x, y, rot, len, wid, c = 'leaf') {
  const C = { leaf: [P.leaf, P.leafShade, P.leafHi, P.leafLine], young: [P.young, P.youngShade, P.youngHi, P.youngLine] }[c];
  const d = leafShape(len, wid);
  let s = shape(d, C[0], C[3], {
    shade: `M0 1L${len} 1L${len} ${wid + 2}L0 ${wid + 2}Z`, shadeFill: C[1],
    hi: ell(len * 0.38, -wid * 0.42, len * 0.16, wid * 0.18), hiFill: C[2], hiOp: 0.95,
  });
  s += line(`M${f(len * 0.12)} 0Q${f(len * 0.5)} ${f(-wid * 0.12)} ${f(len * 0.8)} 0`, C[3], 1.6, ' opacity="0.55"');
  return g(`translate(${x} ${y}) rotate(${rot})`, s);
}
function sproutArt() {
  let s = '';
  // stem
  s += limb('M60 96C60 80 58 64 61 48', 5.5, P.stem, P.leafLine, 3);
  // two round leaves
  s += leaf(60, 52, -152, 44, 19);
  s += leaf(61, 50, -28, 44, 19);
  // little curl bud at the top
  s += shape(ell(61, 43, 6, 7), P.leaf, P.leafLine, { sw: 2.6, hi: ell(59, 41, 1.6, 2), hiFill: P.leafHi, hiOp: 1 });
  // mound with a happy face
  s += mound(60, 86, 84, 108);
  s += eyes(60, 95, 9, 3.4, P.seedFace);
  s += cheeks(60, 100, 16, 4, 2.4, P.cheek, 0.85);
  s += smile(60, 100, 4, 3.5, P.seedFace, 2.2);
  return s;
}
function pieceSprout() {
  PFX = 'pp'; _id = 0;
  return svg(120, 120, sproutArt());
}
function blossom(x, y, r) {
  let s = '';
  for (let i = 0; i < 5; i++) {
    const a = (-90 + i * 72) * D;
    s += `<circle cx="${f(x + Math.cos(a) * r * 0.62)}" cy="${f(y + Math.sin(a) * r * 0.62)}" r="${f(r * 0.5)}" fill="${P.blossom}" stroke="${P.petalLine}" stroke-width="1.1" stroke-opacity="0.55"/>`;
  }
  return s + dot(x, y, r * 0.34, P.blossomC);
}
function pieceSapling() {
  PFX = 'pa'; _id = 0;
  let s = '';
  // trunk
  s += shape('M55 98C56 84 56 72 55 58H65C64 72 64 84 65 98Z', P.bark, P.barkLine, { shade: 'M61 50H70V100H61Z', shadeFill: P.barkShade });
  s += leaf(64, 74, -35, 16, 7, 'young');
  // crown
  const crown = [[60, 42, 24], [38, 52, 16], [82, 52, 16], [46, 30, 16], [74, 30, 16], [60, 56, 18]];
  const inner = `<path d="${ell(80, 66, 34, 22)}" fill="${P.youngShade}"/>` + `<path d="${ell(44, 26, 6, 4)}" fill="${P.youngHi}" opacity="0.95"/>`;
  s += blob(crown, P.young, P.youngLine, 3, { inner });
  // face on the crown
  s += eyes(60, 46, 9, 3.8, P.seedFace);
  s += cheeks(60, 52, 16, 4.4, 2.6, P.cheek, 0.85);
  s += smile(60, 52, 4.5, 4, P.seedFace, 2.3);
  // blossoms
  s += blossom(34, 46, 6) + blossom(84, 40, 6) + blossom(70, 22, 5) + blossom(46, 62, 4.5);
  s += mound(60, 92, 90, 108);
  return svg(120, 120, s);
}
function appleArt(cx, cy, r, sw = 3, leafy = true) {
  // two-lobed apple: body centre (cx,cy), radius r
  const d = `M${f(cx)} ${f(cy - r * 0.7)}C${f(cx + r * 0.35)} ${f(cy - r * 1.05)} ${f(cx + r * 1.05)} ${f(cy - r * 0.95)} ${f(cx + r * 1.02)} ${f(cy - r * 0.1)}` +
    `C${f(cx + r)} ${f(cy + r * 0.7)} ${f(cx + r * 0.5)} ${f(cy + r * 1.02)} ${f(cx + r * 0.18)} ${f(cy + r * 0.95)}` +
    `Q${f(cx)} ${f(cy + r * 0.88)} ${f(cx - r * 0.18)} ${f(cy + r * 0.95)}` +
    `C${f(cx - r * 0.5)} ${f(cy + r * 1.02)} ${f(cx - r)} ${f(cy + r * 0.7)} ${f(cx - r * 1.02)} ${f(cy - r * 0.1)}` +
    `C${f(cx - r * 1.05)} ${f(cy - r * 0.95)} ${f(cx - r * 0.35)} ${f(cy - r * 1.05)} ${f(cx)} ${f(cy - r * 0.7)}Z`;
  let s = '';
  s += line(`M${f(cx)} ${f(cy - r * 0.62)}Q${f(cx + r * 0.05)} ${f(cy - r * 1.05)} ${f(cx + r * 0.25)} ${f(cy - r * 1.3)}`, P.barkLine, Math.max(1.6, r * 0.2));
  s += shape(d, P.apple, P.appleLine, {
    sw, shade: ell(cx + r * 0.75, cy + r * 0.6, r * 0.95, r * 0.85), shadeFill: P.appleShade,
    hi: ell(cx - r * 0.45, cy - r * 0.3, r * 0.2, r * 0.3), hiFill: P.appleHi, hiOp: 0.9,
  });
  if (leafy) s += leaf(cx + r * 0.15, cy - r * 0.95, -28, r * 0.95, r * 0.42);
  return s;
}
function pieceTree() {
  PFX = 'pt'; _id = 0;
  let s = '';
  // trunk with root flare, base at y 108
  const trunk = 'M44 108C52 104 52 96 52 84C52 74 50 66 48 58H72C70 66 68 74 68 84C68 96 68 104 76 108Z';
  s += shape(trunk, P.bark, P.barkLine, { shade: 'M62 50H80V110H62Z', shadeFill: P.barkShade, hi: ell(55, 82, 1.8, 8), hiFill: P.barkHi, hiOp: 0.9 });
  s += line('M58 94Q60 90 58 86M64 76Q66 72 64 68', P.barkLine, 1.6, ' opacity="0.6"');
  // big round crown
  const crown = [[60, 42, 30], [30, 52, 21], [90, 52, 21], [36, 28, 19], [84, 28, 19], [60, 22, 19], [60, 60, 20]];
  const inner = `<path d="${ell(86, 72, 46, 30)}" fill="${P.crownShade}"/>` +
    `<path d="${ell(34, 22, 8, 5)}" fill="${P.crownHi}" opacity="0.9"/>` +
    line('M44 44q4 -4 8 0M70 38q4 -4 8 0M30 60q4 -4 8 0', P.crownLine, 1.6, ' opacity="0.35"');
  s += blob(crown, P.crown, P.crownLine, 3, { inner });
  // six apples
  for (const [x, y] of [[34, 40], [60, 26], [86, 40], [46, 62], [76, 60], [60, 44]]) s += appleArt(x, y, 8.2, 2.2, false);
  s += mound(60, 96, 96, 108);
  // redraw trunk base over the mound so it plants into it
  s += shape('M47 108C53 105 54 101 54 96H66C66 101 67 105 73 108Z', P.bark, P.barkLine, { shade: 'M62 94H80V110H62Z', shadeFill: P.barkShade });
  return svg(120, 120, s);
}
function piecePebble() {
  PFX = 'pb'; _id = 0;
  let s = '';
  // flat soil patch (not a mound)
  s += `<path d="${ell(60, 102, 46, 8)}" fill="${P.soilShade}" opacity="0.55"/>`;
  const peb = (cx, cy, rx, ry) => shape(ell(cx, cy, rx, ry), P.peb, P.pebLine, {
    shade: ell(cx + rx * 0.45, cy + ry * 0.55, rx * 0.95, ry * 0.75), shadeFill: P.pebShade,
    hi: ell(cx - rx * 0.4, cy - ry * 0.45, rx * 0.2, ry * 0.16), hiFill: P.pebHi, hiOp: 0.95,
  });
  s += peb(88, 92, 16, 11);
  s += peb(30, 96, 12, 8.5);
  s += peb(56, 80, 29, 21);
  // sleepy face on the big pebble
  s += sleepyEyes(56, 78, 10, 4.2, P.pebLine, 2.6);
  s += cheeks(56, 86, 17, 4, 2.4, P.cheek, 0.7);
  s += `<path d="${ell(56, 89, 3, 2.2)}" fill="${P.pebLine}"/>`;
  // z z (paths)
  s += line('M84 44H94L84 54H94', P.pebLine, 2.6) + line('M98 30H105L98 37H105', P.pebLine, 2.2);
  return svg(120, 120, s);
}
function shard(cx, by, w, h, rot, col) {
  // hexagonal prism shard: base centre (cx,by), pointy top
  const C = col === 'lil' ? [P.lil, P.lilShade, P.lilHi, P.lilLine] : [P.cy, P.cyShade, P.cyHi, P.cyLine];
  const hw = w / 2, top = -h, shoulder = -h + w * 0.7;
  const d = `M${-hw} 0V${f(shoulder)}L0 ${f(top)}L${hw} ${f(shoulder)}V0Z`;
  let s = shape(d, C[0], C[3], {
    shade: `M${f(hw * 0.15)} ${f(top)}L${hw + 2} ${f(top)}V2H${f(hw * 0.15)}Z`, shadeFill: C[1],
    hi: `M${f(-hw * 0.6)} ${f(shoulder + 2)}L${f(-hw * 0.2)} ${f(shoulder - 4)}V${f(-h * 0.25)}H${f(-hw * 0.6)}Z`, hiFill: C[2], hiOp: 0.9,
  });
  s += line(`M${f(hw * 0.15)} ${f(top + 2)}V-2`, C[3], 1.4, ' opacity="0.45"');
  return g(`translate(${cx} ${by}) rotate(${rot})`, s);
}
function pieceCrystal() {
  PFX = 'pc'; _id = 0;
  let s = '';
  s += `<path d="${ell(60, 102, 44, 8)}" fill="${P.soilShade}" opacity="0.55"/>`;
  s += shard(36, 102, 20, 46, -24, 'cy');
  s += shard(86, 102, 20, 50, 22, 'cy');
  s += shard(60, 104, 28, 80, 0, 'lil');
  s += shard(70, 104, 14, 30, 10, 'lil');
  s += sparkle(28, 30, 8, '#ffffff', P.lilLine, 1.4) + sparkle(96, 24, 6, '#ffffff', P.cyLine, 1.2) + sparkle(82, 48, 4, '#ffffff');
  return svg(120, 120, s);
}
function pieceRainbow() {
  PFX = 'pr'; _id = 0;
  const cx = 60, cy = 68, r = 36;
  const d = dropPath(cx, cy, r, 8);
  let bands = `<rect x="0" y="0" width="120" height="120" fill="${P.rb[5]}"/>`;
  P.rb.forEach((c, i) => { bands += `<circle cx="${cx}" cy="118" r="${92 - i * 11}" fill="${c}"/>`; });
  bands += `<circle cx="${cx}" cy="118" r="26" fill="#ffffff" opacity="0.9"/>`;
  let s = '';
  s += `<path d="${d}" fill="#ffffff" opacity="0.5" transform="translate(60 64) scale(1.12) translate(-60 -64)"/>`;
  s += shape(d, P.rb[5], P.rbLine, {
    inner: bands,
    shade: `M${cx + 6} 0H120V120H${cx + 6}Z`, shadeFill: '#3a2a8a', shadeOp: 0.13,
    hi: ell(cx - 16, cy - 18, 6, 11), hiFill: '#ffffff', hiOp: 0.85,
  });
  // tiny happy face
  s += happyEyes(cx, cy + 6, 10, 4, P.rbLine, 2.6);
  s += smile(cx, cy + 14, 5, 4, P.rbLine, 2.4);
  s += sparkle(98, 22, 9, '#fffbe0', P.rbLine, 1.4) + sparkle(20, 50, 6, '#ffffff', P.rbLine, 1.2) + sparkle(100, 92, 5, '#ffffff', P.rbLine, 1.1);
  return svg(120, 120, s);
}

// ================================================================= RAINDROP (drawn OVER a falling piece centred (60,82))
function raindrop() {
  PFX = 'rd'; _id = 0;
  const d = dropPath(60, 82, 50, 4);
  let s = '';
  s += shape(d, P.water, P.waterLine, {
    fillOp: 0.38, sw: 3, lineOp: 0.85,
    inner: `<path d="${ell(80, 120, 48, 30)}" fill="${P.waterLine}" opacity="0.22"/>`,
  });
  // highlights
  s += `<path d="M32 66C30 52 38 38 50 28" fill="none" stroke="#ffffff" stroke-width="6" stroke-linecap="round" opacity="0.85"/>`;
  s += dot(30, 82, 3.6, '#ffffff', ' opacity="0.85"');
  s += `<path d="M84 118Q94 110 98 98" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity="0.5"/>`;
  return svg(120, 140, s);
}

// ================================================================= APPLE, BASKET, VINE
function apple() {
  PFX = 'ap'; _id = 0;
  return svg(64, 64, appleArt(32, 36, 21, 3, true));
}
function basket(full) {
  PFX = full ? 'bf' : 'bk'; _id = 0;
  const L = P.wickLine;
  let s = '';
  // handle (behind)
  s += line('M22 36C22 -2 118 -2 118 36', L, 11) + line('M22 36C22 -2 118 -2 118 36', P.wick, 5);
  s += line('M30 18C50 4 90 4 110 18', P.wickHi, 1.6, ' opacity="0.8"');
  // inside of the mouth
  s += `<path d="${ell(70, 34, 58, 10)}" fill="${P.wickIn}" stroke="${L}" stroke-width="3"/>`;
  if (full) {
    // heap of apples rising above the rim
    for (const [x, y, r] of [[36, 30, 10], [104, 30, 10], [54, 24, 11], [86, 24, 11], [70, 17, 12], [46, 32, 10], [94, 32, 10], [70, 31, 11]]) s += appleArt(x, y, r, 2.4, false);
    s += leaf(73, 6, -30, 12, 5);
  }
  // woven body
  const body = 'M12 34H128L116 98Q114 104 106 104H34Q26 104 24 98Z';
  let weave = '';
  for (let y = 44; y < 104; y += 12) weave += line(`M0 ${y}H140`, L, 1.6, ' opacity="0.5"');
  for (let i = 0; i < 10; i++) {
    const x = 20 + i * 11.2;
    weave += line(`M${f(x)} 36L${f(70 + (x - 70) * 0.83)} 104`, L, 1.4, ' opacity="0.35"');
  }
  for (let y = 38, row = 0; y < 104; y += 12, row++) {
    for (let i = 0; i < 11; i++) {
      const x = 16 + i * 11.2 + (row % 2 ? 5.6 : 0);
      weave += `<path d="${ell(x, y + 0.5, 4.2, 2.6)}" fill="${P.wickHi}" opacity="0.55"/>`;
    }
  }
  s += shape(body, P.wick, L, { inner: weave, shade: ell(118, 104, 56, 44), shadeFill: P.wickShade, shadeOp: 0.85, hi: ell(30, 52, 4, 9), hiFill: '#fff6dc', hiOp: 0.6 });
  // rim
  s += shape('M8 32Q70 26 132 32V40Q70 34 8 40Z', P.wickShade, L, { sw: 3 });
  s += line('M14 33Q70 28 126 33', P.wickHi, 2, ' opacity="0.9"');
  return svg(140, 110, s);
}
function vineLeaf() {
  PFX = 'vl'; _id = 0;
  let s = '';
  s += line('M6 42Q9 38 12 35', P.leafLine, 5) + line('M6 42Q9 38 12 35', P.stem, 2);
  s += leaf(11, 36, -45, 38, 13);
  return svg(48, 48, s);
}
function vineFlower() {
  PFX = 'vf'; _id = 0;
  let s = '';
  for (let i = 0; i < 5; i++) {
    const a = -90 + i * 72;
    s += shape(ell(0, -15, 10, 13), P.petal, P.petalLine, {
      sw: 2.6, shade: ell(6, -10, 7, 12), shadeFill: P.petalShade, hi: ell(-3.5, -20, 2.4, 3.4), hiFill: P.petalHi, hiOp: 0.95,
      tr: `translate(32 32) rotate(${a + 90})`,
    });
  }
  s += shape(circ(32, 32, 10), P.pollen, P.pollenLine, { sw: 2.6, shade: ell(37, 37, 8, 7), shadeFill: '#f0b31c', hi: ell(28.5, 28.5, 2.4, 1.8), hiOp: 0.95 });
  s += dot(28.5, 31, 1.6, P.seedFace) + dot(35.5, 31, 1.6, P.seedFace);
  s += smile(32, 35, 2.6, 2.4, P.seedFace, 1.6);
  return svg(64, 64, s);
}
function vineBud() {
  PFX = 'vb'; _id = 0;
  let s = '';
  s += line('M32 60V46', P.leafLine, 6) + line('M32 60V46', P.stem, 2.6);
  const bud = 'M32 8C42 16 46 28 44 38C42 46 36 48 32 48C28 48 22 46 20 38C18 28 22 16 32 8Z';
  s += shape(bud, P.petal, P.petalLine, { shade: ell(42, 36, 10, 16), shadeFill: P.petalShade, hi: ell(27, 22, 2.6, 5), hiFill: P.petalHi, hiOp: 0.95 });
  s += line('M32 12Q34 28 32 46', P.petalLine, 1.4, ' opacity="0.5"');
  // sepals
  const sep = 'M32 50C22 50 16 44 16 34C22 38 26 40 32 40C38 40 42 38 48 34C48 44 42 50 32 50Z';
  s += shape(sep, P.leaf, P.leafLine, { sw: 2.6, shade: 'M32 30H52V54H32Z', shadeFill: P.leafShade, hi: ell(22, 40, 2, 1.5), hiFill: P.leafHi, hiOp: 1 });
  return svg(64, 64, s);
}

// ================================================================= ICON
function icon() {
  PFX = 'ic'; _id = 0;
  const defs =
    `<linearGradient id="isky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.sky0}"/><stop offset="1" stop-color="${P.sky1}"/></linearGradient>` +
    `<linearGradient id="isoil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.ground0}"/><stop offset="1" stop-color="${P.ground1}"/></linearGradient>`;
  let s = `<rect width="512" height="512" fill="url(#isky)"/>`;
  // soil band with a grass edge
  s += `<path d="M0 392Q256 372 512 392V512H0Z" fill="url(#isoil)"/>`;
  s += `<path d="M0 392Q256 372 512 392V404Q256 384 0 404Z" fill="${P.grass}" stroke="${P.grassLine}" stroke-width="4" stroke-linejoin="round"/>`;
  for (const [x, y] of [[60, 450], [150, 470], [380, 455], [460, 480], [250, 492]]) s += dot(x, y, 5, P.crumb, ' opacity="0.7"');
  // Drizzle, big, top
  PFX = 'id'; _id = 0;
  const face = cheeks(100, 85, 29, 10, 6, P.cheek, 0.9) + happyEyes(100, 74, 15, 6.5, P.eye, 3.6) +
    `<path d="M90 83Q100 83 110 83Q109 96 100 96Q91 96 90 83Z" fill="${P.mouthIn}" stroke="${P.eye}" stroke-width="2.6" stroke-linejoin="round"/>`;
  s += g('translate(256 118) scale(2.05) translate(-100 -62)', cloudArm(32, 54, -55) + cloudArm(168, 54, 55) + drizzleBody() + face);
  // the sprout, big, bottom centre
  PFX = 'is'; _id = 0;
  s += g('translate(256 468) scale(2.0) translate(-60 -108)', sproutArt());
  // rain falling onto the sprout
  for (const [x, y, r] of [[196, 268, 10], [256, 256, 11], [316, 268, 10], [226, 304, 8], [292, 300, 8]]) {
    s += shape(dropPath(x, y, r, y - r * 2.6), P.water, P.waterLine, { sw: 4, hi: ell(x - r * 0.35, y - r * 0.2, r * 0.26, r * 0.38), hiOp: 0.95 });
  }
  // apple on the grass, right
  PFX = 'ia'; _id = 0;
  s += g('translate(420 410) scale(2.5) translate(-32 -52)', appleArt(32, 36, 21, 3, true));
  s += sparkle(78, 300, 16, '#fffbe0', P.cloudLine, 3) + sparkle(448, 250, 13, '#ffffff', P.cloudLine, 2.6);
  return svg(512, 512, s, defs);
}

// ================================================================= WRITE
function write(rel, content) {
  const p = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  if (/<text|<image|<script|href=|@import|font-family|url\((?!#)/i.test(content)) throw new Error('forbidden element in ' + rel);
  const ids = [...content.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
  if (new Set(ids).size !== ids.length) throw new Error('duplicate id in ' + rel);
  fs.writeFileSync(p, content);
  console.log('wrote', path.relative(process.cwd(), p), content.length + ' B');
}
for (const fr of ['idle', 'happy', 'drop', 'oops']) write(`drizzle_${fr}.svg`, drizzle(fr));
write('mo_up.svg', mo('up'));
write('mo_cheer.svg', mo('cheer'));
write('piece_seed.svg', pieceSeed());
write('piece_sprout.svg', pieceSprout());
write('piece_sapling.svg', pieceSapling());
write('piece_tree.svg', pieceTree());
write('piece_pebble.svg', piecePebble());
write('piece_crystal.svg', pieceCrystal());
write('piece_rainbow.svg', pieceRainbow());
write('raindrop.svg', raindrop());
write('apple.svg', apple());
write('basket.svg', basket(false));
write('basket_full.svg', basket(true));
write('vine_leaf.svg', vineLeaf());
write('vine_flower.svg', vineFlower());
write('vine_bud.svg', vineBud());
write('icon.svg', icon());
