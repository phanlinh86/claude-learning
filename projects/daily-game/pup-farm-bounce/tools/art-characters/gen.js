#!/usr/bin/env node
// Character & item art generator for Cogsy's Firefly Farm.
// 100% original hand-written SVG (no text, fonts, images, scripts or external refs).
//
// Cogsy (viewBox 0 0 240 100) IS the paddle. All six frames share the SAME bounce-mat:
// the outer edge of its ink outline is the bounce line, art y = 14, spanning art x 6…234
// (bar 12 px thick: y 14…26). Under it: 4 loose coil springs at the outer ends (air only
// below them) and 2 short mount springs on Cogsy's head. Cogsy's head is centred under the
// mat: face centre (120, 60), paws/torso bottom at art y ≈ 96. The left/right frames only
// lean the body ±3° around (120, 94) (face moves < 2 px), so swapping frames never jumps.
// Usage: node tools/art-characters/gen.js   (writes into game/assets/default/)
'use strict';
const fs = require('fs');
const path = require('path');

const OUT = path.resolve(__dirname, '../../game/assets/default');

// ---------------------------------------------------------------- palette
const P = {
  ink: '#3a2c4a', // character outlines + features (warm plum-brown)
  // Cogsy
  steel: '#8fb3d9', steelShade: '#6b90bf', steelHi: '#e3f0fb',
  silver: '#cdd6e2', silverShade: '#a3afc2',
  visor: '#2c3258', visorHi: '#4a5490', led: '#8ff3ff', ledHi: '#ffffff',
  ear: '#ff9a3c', earShade: '#e0701f', earIn: '#ffc27a',
  bulb: '#ff7a59', bulbLit: '#ffe066', bulbGlow: '#fff1a0',
  blush: '#ff8fb1', mouthIn: '#7a2e4a', tongue: '#ff7f9c',
  collar: '#e8483f',
  // bounce-mat
  mat: '#ffcf33', matHi: '#fff3a8', matShade: '#f0ad1c', rim: '#e8483f', rimShade: '#b82f33',
  spring: '#9aa7ba', springHi: '#e6edf6',
  // glow-ball
  core: '#fff7e0', coreShade: '#f1dfb4', ring: '#2fc4a2', ringLine: '#13705f', halo: '#8ff5d6',
  // fireflies [glow, light, line]
  flies: [
    { glow: '#ffd23f', light: '#fff6b8', line: '#a8740c' }, // gold
    { glow: '#6ff0b0', light: '#dcfff0', line: '#1f8a5c' }, // mint
    { glow: '#ff9ec4', light: '#ffe3ef', line: '#b8457a' }, // peach-pink
  ],
  flyBody: '#7a5c9c', flyBodyHi: '#b59ad6', wing: '#eaf6ff',
  // lantern
  brass: '#d9a441', brassShade: '#a8762a', brassHi: '#ffe39a', brassLine: '#5e3d17',
  flame: '#ffb347', flameCore: '#fff4c2', bubble: '#ffe2a6', bubbleLine: '#ffc46b',
  // hearts
  heart: '#ff5d7d', heartShade: '#de3a62', heartLine: '#6e1838',
  // gravity icon
  apple: '#ef4b4b', appleShade: '#c22f3c', appleLine: '#5a1420', leaf: '#5cc26b', leafLine: '#246b33',
  feather: '#f4f0ff', featherShade: '#c9bfe8', featherLine: '#5d4f86',
  // particles
  spark: '#fffbe6', sparkWarm: '#ffe59a',
  hay: '#f3dfae', hayShade: '#d9bd7e', hayLine: '#a5864a',
  // icon
  dusk0: '#2b2a66', dusk1: '#6a4f9a', dusk2: '#f2a07a', barn: '#2a1f3d', win: '#ffcf7a',
};

// ---------------------------------------------------------------- helpers
const f = (n) => +(+n).toFixed(2);
const svg = (w, h, body, defs = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n` +
  (defs ? `<defs>${defs}</defs>\n` : '') + `${body}\n</svg>\n`;
const ell = (cx, cy, rx, ry) =>
  `M${f(cx - rx)} ${f(cy)}A${f(rx)} ${f(ry)} 0 1 0 ${f(cx + rx)} ${f(cy)}A${f(rx)} ${f(ry)} 0 1 0 ${f(cx - rx)} ${f(cy)}Z`;
const circ = (cx, cy, r) => ell(cx, cy, r, r);
const rrect = (x, y, w, h, r) =>
  `M${f(x + r)} ${f(y)}H${f(x + w - r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + w)} ${f(y + r)}V${f(y + h - r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + w - r)} ${f(y + h)}` +
  `H${f(x + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x)} ${f(y + h - r)}V${f(y + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + r)} ${f(y)}Z`;
let _id = 0;
let PFX = 'a';
const nid = () => `${PFX}${++_id}`;
const line = (d, c, w, extra = '') =>
  `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const dot = (cx, cy, r, c, extra = '') => `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${c}"${extra}/>`;
// filled shape + clipped one-step shade + highlight, outline on top
function shape(d, fill, lineC, opt = {}) {
  const sw = opt.sw ?? 3;
  let s = '';
  if (opt.shade || opt.hi || opt.inner) {
    const id = nid();
    s += `<clipPath id="${id}"><path d="${d}"/></clipPath>`;
    s += `<path d="${d}" fill="${fill}"/>`;
    s += `<g clip-path="url(#${id})">`;
    if (opt.shade) s += `<path d="${opt.shade}" fill="${opt.shadeFill}"/>`;
    if (opt.inner) s += opt.inner;
    if (opt.hi) s += `<path d="${opt.hi}" fill="${opt.hiFill ?? '#fff'}" opacity="${opt.hiOp ?? 0.6}"/>`;
    s += `</g>`;
  } else s += `<path d="${d}" fill="${fill}"/>`;
  if (sw) s += `<path d="${d}" fill="none" stroke="${lineC}" stroke-width="${sw}" stroke-linejoin="round"/>`;
  return opt.tr ? `<g transform="${opt.tr}">${s}</g>` : s;
}
// thick round stroke with an outline
function limb(d, w, fill, lineC, sw = 3) {
  return `<path d="${d}" fill="none" stroke="${lineC}" stroke-width="${w + sw * 2}" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="${d}" fill="none" stroke="${fill}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
}
// 4-point twinkle
function sparkle(cx, cy, r, fill = '#fff', stroke = null, sw = 1.5, k = 0.22) {
  const q = r * k;
  const d = `M${f(cx)} ${f(cy - r)}Q${f(cx + q)} ${f(cy - q)} ${f(cx + r)} ${f(cy)}Q${f(cx + q)} ${f(cy + q)} ${f(cx)} ${f(cy + r)}Q${f(cx - q)} ${f(cy + q)} ${f(cx - r)} ${f(cy)}Q${f(cx - q)} ${f(cy - q)} ${f(cx)} ${f(cy - r)}Z`;
  return `<path d="${d}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"` : ''}/>`;
}
// union of circles drawn as one outlined blob
function blob(circles, fill, lineC, sw, opt = {}) {
  const id = nid();
  const cs = circles.map(([x, y, r]) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}"/>`).join('');
  let s = `<clipPath id="${id}">${cs}</clipPath>`;
  s += `<g fill="${lineC}" stroke="${lineC}" stroke-width="${sw * 2}">${cs}</g>`;
  s += `<g fill="${fill}">${cs}</g>`;
  if (opt.inner) s += `<g clip-path="url(#${id})">${opt.inner}</g>`;
  return s;
}
const heartPath = (cx, cy, s) =>
  `M${f(cx)} ${f(cy + 0.95 * s)}C${f(cx - 0.35 * s)} ${f(cy + 0.62 * s)} ${f(cx - s)} ${f(cy + 0.22 * s)} ${f(cx - s)} ${f(cy - 0.32 * s)}` +
  `C${f(cx - s)} ${f(cy - 0.78 * s)} ${f(cx - 0.6 * s)} ${f(cy - 1.0 * s)} ${f(cx - 0.42 * s)} ${f(cy - 1.0 * s)}` +
  `C${f(cx - 0.2 * s)} ${f(cy - 1.0 * s)} ${f(cx - 0.04 * s)} ${f(cy - 0.84 * s)} ${f(cx)} ${f(cy - 0.6 * s)}` +
  `C${f(cx + 0.04 * s)} ${f(cy - 0.84 * s)} ${f(cx + 0.2 * s)} ${f(cy - 1.0 * s)} ${f(cx + 0.42 * s)} ${f(cy - 1.0 * s)}` +
  `C${f(cx + 0.6 * s)} ${f(cy - 1.0 * s)} ${f(cx + s)} ${f(cy - 0.78 * s)} ${f(cx + s)} ${f(cy - 0.32 * s)}` +
  `C${f(cx + s)} ${f(cy + 0.22 * s)} ${f(cx + 0.35 * s)} ${f(cy + 0.62 * s)} ${f(cx)} ${f(cy + 0.95 * s)}Z`;

// ================================================================= COGSY
const BOUNCE_Y = 14;          // outer edge of the mat outline (bounce line)
const MAT_X0 = 6, MAT_X1 = 234;
const MAT_SW = 3.6;           // mat outline
const SW = 3.8;               // body outline
const FACE = [120, 60];
const HEAD = { cx: 120, cy: 61, rx: 34, ry: 29 }; // head shell (y 32…90)
const PIVOT = [120, 94];      // lean pivot (paws)

// one coil spring from (x, y0) to (x, y1), half-width w
function coil(x, y0, y1, w = 5, turns = 3) {
  const n = turns * 2;
  let d = `M${f(x)} ${f(y0)}`;
  for (let i = 1; i < n; i++) d += `L${f(x + (i % 2 ? w : -w))} ${f(y0 + (y1 - y0) * i / n)}`;
  d += `L${f(x)} ${f(y1)}`;
  return limb(d, 2.4, P.spring, P.ink, 1.5) + line(d, P.springHi, 0.9, ' opacity="0.8"');
}
function mat() {
  const t = MAT_SW / 2;
  const x = MAT_X0 + t, y = BOUNCE_Y + t, w = MAT_X1 - MAT_X0 - MAT_SW, h = 12 - MAT_SW;
  const d = rrect(x, y, w, h, h / 2);
  let inner = '';
  inner += `<rect x="0" y="${f(BOUNCE_Y + 8.6)}" width="240" height="10" fill="${P.rim}"/>`; // red rim band (bottom)
  inner += `<rect x="0" y="0" width="${MAT_X0 + 7}" height="40" fill="${P.rim}"/>`; // red end caps
  inner += `<rect x="${MAT_X1 - 7}" y="0" width="20" height="40" fill="${P.rim}"/>`;
  let s = shape(d, P.mat, P.ink, {
    sw: MAT_SW, inner,
    hi: rrect(MAT_X0 + 10, BOUNCE_Y + 3.2, MAT_X1 - MAT_X0 - 20, 1.8, 0.9), hiFill: P.matHi, hiOp: 1,
  });
  // stitches along the yellow pad
  let st = '';
  for (let xx = 22; xx <= 214; xx += 12) st += `M${xx} ${BOUNCE_Y + 6.2}h4.6`;
  s += line(st, P.matShade, 1.3, ' opacity="0.9"');
  return s;
}
function springs() {
  let s = '';
  for (const x of [26, 56, 184, 214]) {
    s += coil(x, 25, 36, 4.6, 3);
    s += shape(ell(x, 37.5, 5.4, 2.6), P.silver, P.ink, { sw: 1.8 });
  }
  return s;
}
function mountSprings() {
  return coil(104, 25, 38, 4.4, 2) + coil(136, 25, 38, 4.4, 2);
}
// floppy orange ear hanging from (side*28 + 120, 41); rot in degrees (screen)
function ear(side, rot) {
  const ax = 120 + side * 29, ay = 43;
  const m = (x, y) => `${f(ax + side * x)} ${f(ay + y)}`;
  const d = `M${m(4, -4)}C${m(-6, -9)} ${m(-17, -3)} ${m(-19, 10)}C${m(-21, 24)} ${m(-17, 34)} ${m(-10, 35)}C${m(-3, 36)} ${m(-1, 26)} ${m(0, 16)}C${m(1, 9)} ${m(4, 4)} ${m(6, 2)}Z`;
  const inD = `M${m(-4, 0)}C${m(-12, 2)} ${m(-15, 14)} ${m(-13, 24)}C${m(-12, 29)} ${m(-8, 30)} ${m(-6, 25)}C${m(-4, 18)} ${m(-3, 8)} ${m(-4, 0)}Z`;
  const s = shape(d, P.ear, P.ink, {
    sw: SW, inner: `<path d="${inD}" fill="${P.earIn}" opacity="0.85"/>`,
    shade: side < 0 ? `M${m(-30, 22)}L${m(10, 18)}L${m(10, 50)}L${m(-30, 50)}Z` : `M${m(-30, 22)}L${m(10, 18)}L${m(10, 50)}L${m(-30, 50)}Z`,
    shadeFill: P.earShade,
  });
  return `<g transform="rotate(${f(rot)} ${f(ax)} ${f(ay)})">${s}</g>`;
}
function antenna(lit) {
  const bx = 162, by = 33;
  let s = limb(`M141 38Q150 30 ${bx - 4} ${by + 1}`, 2.6, P.silverShade, P.ink, 1.6);
  if (lit) s += `<circle cx="${bx}" cy="${by}" r="9" fill="${P.bulbGlow}" opacity="0.75" filter="url(#${PFX}glow)"/>`;
  s += shape(circ(bx, by, 5), lit ? P.bulbLit : P.bulb, P.ink, { sw: 2.4, hi: circ(bx - 1.6, by - 1.8, 1.7), hiOp: 0.95 });
  return s;
}
function miniLantern() {
  // hangs from the antenna bulb (162, 33)
  let s = line('M162 38Q163 41 166 43', P.ink, 1.4);
  s += `<circle cx="167" cy="51" r="9" fill="${P.bulbGlow}" opacity="0.8" filter="url(#${PFX}glow)"/>`;
  s += shape(rrect(162.5, 45.5, 9, 10.5, 2.5), P.flameCore, P.brassLine, { sw: 1.6, inner: dot(167, 51.5, 2.6, P.flame) });
  s += shape(rrect(161.5, 43, 11, 3.2, 1.4), P.brass, P.brassLine, { sw: 1.4 });
  s += shape(rrect(161.5, 55, 11, 2.8, 1.2), P.brass, P.brassLine, { sw: 1.4 });
  return s;
}
function torso() {
  let s = '';
  // paws (do not lean: they stay on the ground)
  for (const x of [99, 141]) s += shape(ell(x, 91, 7.5, 5), P.silver, P.ink, { sw: SW - 0.6, shade: `M${x - 9} 93H${x + 9}V100H${x - 9}Z`, shadeFill: P.silverShade });
  return s;
}
function body() {
  let s = shape(ell(120, 86, 22, 8.5), P.silver, P.ink, { sw: SW, shade: 'M90 88Q120 94 150 86V100H90Z', shadeFill: P.silverShade });
  s += limb('M100 86Q120 92 140 86', 3, P.collar, P.ink, 1.4); // little red collar
  s += shape(circ(120, 91, 3.4), P.bulbLit, P.ink, { sw: 1.6 }); // collar tag
  return s;
}
function head() {
  const { cx, cy, rx, ry } = HEAD;
  return shape(ell(cx, cy, rx, ry), P.steel, P.ink, {
    sw: SW,
    shade: `M${cx - rx - 5} ${cy + 8}Q${cx} ${cy + 26} ${cx + rx + 5} ${cy - 6}V${cy + ry + 5}H${cx - rx - 5}Z`, shadeFill: P.steelShade,
    hi: ell(cx - 16, cy - 19, 9, 4.5), hiFill: P.steelHi, hiOp: 0.95,
  }) + dot(cx + 18, cy - 21, 2, P.steelHi, ' opacity="0.9"');
}
function visor() {
  const d = rrect(92, 45, 56, 32, 15);
  return shape(d, P.visor, P.ink, { sw: 2.6, hi: 'M98 52Q104 46 116 47L114 49.5Q104 49.5 100 54Z', hiFill: P.visorHi, hiOp: 1 });
}
// eyes: kind normal | cheer | oops | lantern ; look -1…1
function eyes(kind, look = 0) {
  const ex = [108, 132].map((x) => x + look * 3), ey = 59;
  let s = '';
  for (const x of ex) {
    if (kind === 'cheer') {
      s += line(`M${x - 6.5} ${ey + 2}Q${x} ${ey - 7} ${x + 6.5} ${ey + 2}`, P.led, 3.6);
      continue;
    }
    const r = kind === 'oops' ? 8.6 : 7.6;
    s += `<circle cx="${f(x)}" cy="${ey}" r="${f(r + 2.2)}" fill="${P.led}" opacity="0.28"/>`;
    s += dot(x, ey, r, P.led);
    if (kind === 'lantern') s += `<path d="M${f(x - r - 1)} ${ey - r - 1}H${f(x + r + 1)}V${ey - 2.4}Q${f(x)} ${ey - 4.4} ${f(x - r - 1)} ${ey - 1.4}Z" fill="${P.visor}"/>`;
    s += dot(x - 2.6 + look, ey - (kind === 'lantern' ? 0 : 2.8), kind === 'oops' ? 2.4 : 2.9, P.ledHi);
    s += dot(x + 2.8 + look, ey + 3, 1.2, P.ledHi, ' opacity="0.85"');
  }
  return s;
}
function cheeks(look = 0) {
  return dot(99.5 + look * 1.5, 69, 3.6, P.blush, ' opacity="0.95"') + dot(140.5 + look * 1.5, 69, 3.6, P.blush, ' opacity="0.95"');
}
function mouth(kind, look = 0) {
  const x = 120 + look * 3, y = 69;
  if (kind === 'cheer') {
    const d = `M${x - 6} ${y - 1.5}Q${x} ${y - 0.5} ${x + 6} ${y - 1.5}Q${x + 5} ${y + 7} ${x} ${y + 7}Q${x - 5} ${y + 7} ${x - 6} ${y - 1.5}Z`;
    return shape(d, P.mouthIn, P.led, { sw: 1.8, inner: dot(x, y + 7, 3.6, P.tongue) });
  }
  if (kind === 'oops') return shape(ell(x, y + 1.5, 3.2, 3.8), P.mouthIn, P.led, { sw: 1.8 });
  if (kind === 'lantern') return line(`M${x - 5} ${y}Q${x + 1} ${y + 3.4} ${x + 6} ${y - 1.4}`, P.led, 2.4);
  return line(`M${x - 4.6} ${y - 0.5}Q${x} ${y + 4} ${x + 4.6} ${y - 0.5}`, P.led, 2.4);
}
function pup(frame) {
  PFX = 'c' + frame[0] + frame[1]; _id = 0;
  const lean = frame === 'left' ? -3 : frame === 'right' ? 3 : 0;
  const look = frame === 'left' ? -1 : frame === 'right' ? 1 : 0;
  const earRot = frame === 'oops' ? [70, -70] : frame === 'cheer' ? [40, -40] : [28 + lean * 4, -28 + lean * 4];
  const kind = frame === 'idle' || frame === 'left' || frame === 'right' ? 'normal' : frame;
  const defs = `<filter id="${PFX}glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="2.6"/></filter>`;
  let s = springs();
  let b = mountSprings() + body() + ear(-1, earRot[0]) + ear(1, earRot[1]) + antenna(frame === 'cheer' || frame === 'lantern') + head() + visor() +
    eyes(kind, look) + cheeks(look) + mouth(kind, look);
  if (frame === 'lantern') b += miniLantern();
  s += torso();
  s += lean ? `<g transform="rotate(${lean} ${PIVOT[0]} ${PIVOT[1]})">${b}</g>` : b;
  if (frame === 'cheer') s += sparkle(76, 44, 6, '#ffffff', P.ink, 1.2) + sparkle(170, 52, 4.5, '#ffffff', P.ink, 1.1);
  if (frame === 'oops') s += line('M80 30L76 24M73 38L66 36M160 30L164 24M167 38L174 36', P.ink, 2);
  s += mat(); // mat on top: identical in every frame
  return svg(240, 100, s, defs);
}

// ================================================================= BALL (glow-ball)
function ball() {
  PFX = 'b'; _id = 0;
  const defs =
    `<radialGradient id="bglow" cx="32" cy="32" r="31.5" gradientUnits="userSpaceOnUse">` +
    `<stop offset="0.7" stop-color="${P.halo}" stop-opacity="0.85"/><stop offset="0.85" stop-color="${P.halo}" stop-opacity="0.35"/>` +
    `<stop offset="1" stop-color="${P.halo}" stop-opacity="0"/></radialGradient>`;
  let s = `<circle cx="32" cy="32" r="31.5" fill="url(#bglow)"/>`;
  // mint-teal ring (outer edge = radius 23 incl. outline)
  s += `<circle cx="32" cy="32" r="21.3" fill="${P.ring}" stroke="${P.ringLine}" stroke-width="3.4"/>`;
  s += shape(circ(32, 32, 16.6), P.core, P.ringLine, {
    sw: 2, shade: 'M14 36Q30 46 50 30L50 50L14 50Z', shadeFill: P.coreShade,
  });
    s += `<path d="M22 31Q22.5 21 32 19Q26.5 24.5 26 32Z" fill="#ffffff"/>`;
  s += dot(38.5, 24, 1.8, '#ffffff');
  return svg(64, 64, s, defs);
}

// ================================================================= FIREFLIES
// Round plum body (head) at (27, 29), glowing tail bulb at (39, 41); centre of mass ≈ (32, 33).
function flyArt(c, wingsUp, opt = {}) {
  const sw = opt.sw ?? 3;
  const face = opt.face ?? true;
  let s = '';
  s += `<circle cx="39" cy="40" r="23" fill="url(#${PFX}halo)"/>`;
  // wings (behind body)
  const wing = (rot) => `<g transform="rotate(${rot} 30 24)"><path d="${ell(30, 13, 6.5, 11.5)}" fill="${P.wing}" opacity="0.72" stroke="${P.ink}" stroke-width="${f(sw * 0.6)}"/>` +
    `<path d="M28 8Q27 14 29 20" stroke="#ffffff" stroke-width="1.6" fill="none" stroke-linecap="round" opacity="0.9"/></g>`;
  s += wingsUp ? wing(-28) + wing(26) : wing(-78) + wing(70);
  // tail bulb
  s += shape(circ(40, 41, 12), c.glow, c.line, { sw, hi: circ(37, 37, 4.6), hiFill: c.light, hiOp: 1 });
  s += line('M31.5 37Q35 33 39 31', c.line, f(sw * 0.55), ' opacity="0.7"');
  // head/body
  s += shape(circ(27, 29, 12), P.flyBody, P.ink, { sw, shade: 'M10 33Q26 42 42 28L42 46L10 46Z', shadeFill: '#5e4680', hi: ell(22, 21.5, 4, 2.4), hiFill: P.flyBodyHi, hiOp: 1 });
  // antennae
  s += line('M21 18Q17 10 13 10M29 17Q30 9 35 7', P.ink, f(sw * 0.6));
  s += dot(13, 10, 2.4, c.glow) + dot(35, 7, 2.4, c.glow);
  if (face) {
    s += dot(23, 29, 3.4, '#ffffff') + dot(31.5, 29, 3.4, '#ffffff');
    s += dot(23.6, 29.6, 2, P.ink) + dot(32.1, 29.6, 2, P.ink);
    s += line('M25 34.5Q27.3 36.5 29.6 34.5', '#ffffff', 1.5);
  }
  return s;
}
function fly(i, down) {
  PFX = 'f' + i + (down ? 'b' : ''); _id = 0;
  const c = P.flies[i];
  const defs = `<radialGradient id="${PFX}halo" cx="39" cy="40" r="23" gradientUnits="userSpaceOnUse">` +
    `<stop offset="0.35" stop-color="${c.glow}" stop-opacity="0.85"/><stop offset="1" stop-color="${c.glow}" stop-opacity="0"/></radialGradient>`;
  return svg(64, 64, flyArt(c, !down), defs);
}
function flyHud() {
  PFX = 'fh'; _id = 0;
  const c = P.flies[0];
  const defs = `<radialGradient id="${PFX}halo" cx="39" cy="40" r="23" gradientUnits="userSpaceOnUse">` +
    `<stop offset="0.35" stop-color="${c.glow}" stop-opacity="0.8"/><stop offset="1" stop-color="${c.glow}" stop-opacity="0"/></radialGradient>`;
  return svg(48, 48, `<g transform="translate(-0.5 -1.5) scale(0.78)">${flyArt(c, true, { sw: 3.8 })}</g>`, defs);
}

// ================================================================= LANTERN POWER-UP
function lantern() {
  PFX = 'l'; _id = 0;
  const defs = `<radialGradient id="lbub" cx="32" cy="34" r="30" gradientUnits="userSpaceOnUse">` +
    `<stop offset="0" stop-color="${P.flameCore}" stop-opacity="0.85"/><stop offset="0.45" stop-color="${P.bubble}" stop-opacity="0.35"/>` +
    `<stop offset="0.8" stop-color="${P.bubble}" stop-opacity="0.18"/><stop offset="1" stop-color="${P.bubble}" stop-opacity="0.55"/></radialGradient>`;
  let s = `<circle cx="32" cy="32" r="29" fill="url(#lbub)"/>`;
  // handle ring
  s += limb('M25 17Q25 8 32 8Q39 8 39 17', 2.4, P.brass, P.brassLine, 1.6);
  // glass + flame
  s += shape(rrect(21.5, 22, 21, 22, 6), P.flameCore, P.brassLine, {
    sw: 2.8,
    inner: `<path d="M32 26Q38 33 35.5 38Q32 42 28.5 38Q26 33 32 26Z" fill="${P.flame}"/><path d="M32 31Q34.5 35 33 37.5Q32 39 31 37.5Q29.5 35 32 31Z" fill="#ffffff"/>` +
      `<rect x="31" y="20" width="2" height="26" fill="${P.brassShade}" opacity="0.6"/>`,
    hi: rrect(24, 25, 3, 13, 1.5), hiOp: 0.9,
  });
  // cap and base
  s += shape('M19 23L22.5 15.5H41.5L45 23Z', P.brass, P.brassLine, { sw: 2.8, hi: 'M23 18H36V20H22Z', hiFill: P.brassHi, hiOp: 1 });
  s += shape(rrect(19, 43, 26, 6, 2.5), P.brass, P.brassLine, { sw: 2.8, shade: 'M18 47H46V50H18Z', shadeFill: P.brassShade });
  // bubble rim + glints
  s += `<circle cx="32" cy="32" r="29" fill="none" stroke="${P.bubbleLine}" stroke-width="2.4" opacity="0.95"/>`;
  s += line('M11 23Q15 12 26 7.5', '#ffffff', 3.2, ' opacity="0.9"');
  s += dot(50, 48, 2.4, '#ffffff', ' opacity="0.8"');
  s += sparkle(51, 13, 4.5, '#ffffff', P.brassLine, 1);
  return svg(64, 64, s, defs);
}

// ================================================================= HEARTS
function heart(full) {
  PFX = full ? 'h' : 'e'; _id = 0;
  const d = heartPath(24, 25, 19);
  if (full) {
    return svg(48, 48, shape(d, P.heart, P.heartLine, {
      sw: 3.2,
      shade: 'M48 14Q40 38 14 48L48 48Z', shadeFill: P.heartShade,
      hi: ell(15, 15, 4.6, 3), hiOp: 0.85,
    }));
  }
  let s = `<path d="${d}" fill="${P.ink}" fill-opacity="0.35"/>`;
  s += `<path d="${d}" fill="none" stroke="#ffffff" stroke-width="7" stroke-linejoin="round" opacity="0.45"/>`;
  s += `<path d="${d}" fill="none" stroke="${P.heartLine}" stroke-width="3.2" stroke-linejoin="round"/>`;
  s += `<path d="${heartPath(24, 25.6, 13.4)}" fill="none" stroke="${P.heart}" stroke-width="1.8" stroke-linejoin="round" opacity="0.6"/>`;
  return svg(48, 48, s);
}

// ================================================================= GRAVITY HUD (feather over apple)
function gravityHud() {
  PFX = 'g'; _id = 0;
  let s = '';
  // apple
  const ad = 'M24 26C19 22 9 23 9 33C9 41 15 46 20 45C22 44.6 23 44 24 44C25 44 26 44.6 28 45C33 46 39 41 39 33C39 23 29 22 24 26Z';
  s += shape(ad, P.apple, P.appleLine, { sw: 3, shade: 'M8 38Q24 46 40 32V48H8Z', shadeFill: P.appleShade, hi: ell(15.5, 31, 2.6, 3.6), hiOp: 0.85 });
  s += line('M24 26Q24 22 26 20', P.appleLine, 2.6);
  s += shape('M26 21Q31 16 36 19Q31 24 26 21Z', P.leaf, P.leafLine, { sw: 1.8 });
  // feather (floating, tilted)
  s += `<g transform="translate(24 12) rotate(-24) scale(1.15) translate(-21 -10)">`;
  s += shape('M8 10Q16 3 34 7Q38 10 34 13Q16 17 8 10Z', P.feather, P.featherLine, { sw: 2, shade: 'M6 10H40V18H6Z', shadeFill: P.featherShade });
  s += line('M5 10L35 10', P.featherLine, 1.6);
  s += `</g>`;
  s += line('M4 22Q7 20 6 17M44 15Q41 13 43 10', P.featherLine, 1.6, ' opacity="0.8"');
  return svg(48, 48, s);
}

// ================================================================= PARTICLES
function sparkleP() {
  PFX = 's'; _id = 0;
  let s = `<circle cx="16" cy="16" r="9" fill="${P.sparkWarm}" opacity="0.28"/>`;
  s += sparkle(16, 16, 15, P.sparkWarm, null, 0, 0.2);
  s += sparkle(16, 16, 10.5, P.spark, null, 0, 0.2);
  s += dot(16, 16, 2.6, '#ffffff');
  return svg(32, 32, s);
}
function puff() {
  PFX = 'p'; _id = 0;
  let s = blob([[11, 19, 7.5], [17.5, 13, 8.5], [23, 19, 7]], P.hay, P.hayLine, 2, {
    inner: `<path d="M0 20Q16 25 32 20L32 32L0 32Z" fill="${P.hayShade}"/>` + `<path d="${ell(15, 10, 3.6, 2)}" fill="#fffbe8"/>`,
  });
  s += line('M5 26L9 24M26 9L29 7M24 27L28 28', P.hayShade, 1.6);
  return svg(32, 32, s);
}

// ================================================================= ICON
function icon() {
  PFX = 'i'; _id = 0;
  const defs =
    `<linearGradient id="ibg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.dusk0}"/><stop offset="0.6" stop-color="${P.dusk1}"/><stop offset="1" stop-color="${P.dusk2}"/></linearGradient>` +
    `<radialGradient id="iball" cx="128" cy="40" r="34" gradientUnits="userSpaceOnUse">` +
    `<stop offset="0.5" stop-color="${P.halo}" stop-opacity="0.9"/><stop offset="1" stop-color="${P.halo}" stop-opacity="0"/></radialGradient>` +
    `<filter id="iglow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="2.6"/></filter>` +
    [0, 1].map((k) => `<radialGradient id="if${k}halo" cx="39" cy="40" r="23" gradientUnits="userSpaceOnUse">` +
      `<stop offset="0.35" stop-color="${P.flies[k * 2].glow}" stop-opacity="0.8"/><stop offset="1" stop-color="${P.flies[k * 2].glow}" stop-opacity="0"/></radialGradient>`).join('');
  let s = `<rect width="256" height="256" fill="url(#ibg)"/>`;
  for (const [x, y, r] of [[34, 40, 2.4], [70, 22, 1.8], [196, 24, 2], [226, 64, 2.2], [24, 96, 1.6], [214, 112, 1.6]])
    s += dot(x, y, r, '#fff8e0', ' opacity="0.9"');
  // barn + hill silhouette
  s += `<path d="M0 224Q64 204 128 214Q192 222 256 206V256H0Z" fill="#3b2a52"/>`;
  s += `<path d="M168 230V200L186 184L204 200V230Z" fill="${P.barn}"/><path d="M162 202L186 180L210 202" fill="none" stroke="${P.barn}" stroke-width="6" stroke-linejoin="round"/>`;
  s += `<rect x="181" y="198" width="10" height="9" rx="1.5" fill="${P.win}"/>`;
  s += `<path d="M0 236Q128 222 256 238V256H0Z" fill="${P.barn}"/>`;
  // badge ring
  s += `<circle cx="128" cy="128" r="122" fill="none" stroke="#ffd9a6" stroke-width="4" opacity="0.7"/>`;
  // ball
  s += `<circle cx="128" cy="40" r="32" fill="url(#iball)"/>`;
  s += `<circle cx="128" cy="40" r="19" fill="${P.ring}" stroke="${P.ringLine}" stroke-width="3.6"/>`;
  s += `<circle cx="128" cy="40" r="12.5" fill="${P.core}" stroke="${P.ringLine}" stroke-width="2"/>`;
  s += `<path d="M120 40Q120 31 128 29Q123 34 123 41Z" fill="#ffffff"/>`;
  // fireflies
  PFX = 'if0'; s += `<g transform="translate(66 38) rotate(-10) scale(0.95) translate(-32 -33)">${flyArt(P.flies[0], true, { sw: 3.8 })}</g>`;
  PFX = 'if1'; s += `<g transform="translate(190 38) scale(-0.95 0.95) translate(-32 -33)">${flyArt(P.flies[2], false, { sw: 4 })}</g>`;
  // Cogsy (idle head + mat), big
  PFX = 'i'; _id = 50;
  const face = head() + visor() + eyes('normal') + cheeks() + mouth('smile');
  let c = mountSprings() + body() + ear(-1, 0) + ear(1, 0) + antenna(true) + face;
  // short mat for the icon
  c += shape(rrect(54, 15.8, 132, 8.4, 4.2), P.mat, P.ink, {
    sw: 3.6,
    inner: `<rect x="0" y="22" width="240" height="10" fill="${P.rim}"/><rect x="0" y="0" width="61" height="40" fill="${P.rim}"/><rect x="179" y="0" width="70" height="40" fill="${P.rim}"/>`,
    hi: rrect(64, 17.4, 112, 2.2, 1.1), hiFill: P.matHi, hiOp: 1,
  });
  s += `<g transform="translate(128 140) scale(1.75) translate(-120 -58)">${torso() + c}</g>`;
  return svg(256, 256, s, defs);
}

// ================================================================= WRITE
function write(rel, content) {
  const p = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  if (/<text|<image|<script|href=|@import|font-family/i.test(content)) throw new Error('forbidden element in ' + rel);
  fs.writeFileSync(p, content);
  console.log('wrote', path.relative(process.cwd(), p), content.length + ' B');
}
for (const fr of ['idle', 'left', 'right', 'cheer', 'oops', 'lantern']) write(`pup_${fr}.svg`, pup(fr));
write('ball.svg', ball());
for (const i of [0, 1, 2]) { write(`firefly_${i}.svg`, fly(i, false)); write(`firefly_${i}b.svg`, fly(i, true)); }
write('lantern.svg', lantern());
write('heart.svg', heart(true));
write('heart_empty.svg', heart(false));
write('firefly_hud.svg', flyHud());
write('gravity_hud.svg', gravityHud());
write('icon.svg', icon());
write('particles/sparkle.svg', sparkleP());
write('particles/puff.svg', puff());
// remove the obsolete fork assets (top level only)
for (const n of ['wisp_idle', 'wisp_left', 'wisp_right', 'wisp_cheer', 'wisp_oops', 'wisp_magnet', 'gem_0', 'gem_1', 'gem_2', 'gem_hud', 'magnet']) {
  const p = path.join(OUT, n + '.svg');
  if (fs.existsSync(p)) { fs.unlinkSync(p); console.log('removed', path.relative(process.cwd(), p)); }
}
