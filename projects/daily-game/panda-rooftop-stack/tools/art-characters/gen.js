#!/usr/bin/env node
// Character & item art generator for Tofu's Cupcake Skyline.
// 100% original hand-written SVG (no text, fonts, scripts, images or external refs).
// Tofu's four frames are built from the SAME balloon + basket parts, so that geometry is
// identical across frames: only the face, paws/arms and hat change.
// Usage: node tools/art-characters/gen.js   (writes into game/assets/default/)
'use strict';
const fs = require('fs');
const path = require('path');

const OUT = path.resolve(__dirname, '../../game/assets/default');

// ---------------------------------------------------------------- palette
const P = {
  // Tofu (panda baker)
  fur: '#fbf8f3', furShade: '#e7dfd6', furLine: '#7a6f86',
  ink: '#2f2a3a', inkLine: '#1e1a28', inkHi: '#5a5270',
  cheek: '#ff9eb5', mouth: '#8a3a4a', tongue: '#ff7f96',
  hat: '#ffffff', hatShade: '#e2ddee', hatLine: '#7d7494',
  sweat: '#9fe3ff', sweatShade: '#6cc7ee', sweatLine: '#3f8fbf',
  // balloon
  coral: '#ff8a73', coralShade: '#e86a55', coralLine: '#a8443a',
  cream: '#fff1dc', creamShade: '#f0d9b8',
  starY: '#ffd66b', starLine: '#b07a1a',
  rope: '#7a5230',
  basket: '#c98a4b', basketShade: '#a86a32', basketLine: '#6b4220', basketRim: '#dda56a',
  brass: '#f0b84e', brassShade: '#c98d2c', brassLine: '#7a5418',
  // bakery boxes: [fill, shade, line, lid]
  boxes: [
    ['#ff9ec4', '#ec7fab', '#a8406e', '#ffb8d4'],
    ['#7fe0c2', '#5ec6a6', '#2f7f68', '#a2ecd5'],
    ['#ffe07a', '#f0c450', '#9a7414', '#fff0a8'],
    ['#b9a3ff', '#9a82ec', '#5a43a8', '#cfc0ff'],
  ],
  ribbon: '#ffffff', ribbonShade: '#e8e4f0',
  // lantern / fairy bulb
  bulb: '#ffd66b', bulbCore: '#fff6c8', bulbShade: '#f0a632', bulbLine: '#9a5a14',
  socket: '#6f8a7a', socketShade: '#4f6a5a', socketLine: '#2a3f33',
  // cupcake
  cup: '#f2b84b', cupShade: '#d6952e', cupLine: '#8a5a14',
  frost: '#ff8fc8', frostShade: '#ec6aae', frostLine: '#a83a78',
  cherry: '#ff3d5a', cherryShade: '#d42443', cherryLine: '#8f1f33', stem: '#5a8a3a',
  sprinkles: ['#7fe0c2', '#ffe07a', '#9fb6ff', '#ffffff', '#b9a3ff'],
  // magnet
  mag: '#ff4d5e', magShade: '#d93448', magLine: '#8f1f2e',
  silver: '#e6ecf5', silverShade: '#b9c3d6', silverLine: '#5a6680', spark: '#bfe0ff',
  // base (rooftop)
  capStone: '#cfc9e2', capShade: '#a9a2c6', capLine: '#5b5480',
  brick: '#c46a5a', brickShade: '#a3504a', brickLine: '#6e2e2a', mortar: '#8f4a42', brickHi: '#d9826f',
  pot: '#9fb6ff', potShade: '#7f94e0', potLine: '#3f4f9a',
  leaf: '#7fcf7a', leafShade: '#58ad55', leafLine: '#2f6a2c', flower: '#ff8fc8',
  // flag / beacon
  pole: '#c9c4ec', poleShade: '#a7a0d6', poleLine: '#5b5196',
  pennant: '#5fd3e0', pennantShade: '#3fb3c4', pennantLine: '#1f6f80',
  beacon: '#ff7a9a', beaconCore: '#ffe0ea', beaconLine: '#a3304f',
  // Zib
  zib: '#7fe8c8', zibShade: '#55c9a8', zibLine: '#2a7f68', zibEye: '#2a2440',
  dish: '#c9c4ec', dishShade: '#a7a0d6', dishLine: '#5b5196', cockpit: '#6a63a8',
  glass: '#c8f0ff', glassLine: '#7fa8d0',
  plate: '#f4f0ff', plateShade: '#d6d0f0', plateLine: '#7a70b0',
  // cake
  sponge: '#fff1dc', spongeShade: '#f0d9b8', spongeLine: '#a8784a',
  // hearts
  heart: '#ff5c8a', heartShade: '#e23d6e', heartLine: '#a3224f', heartEmpty: '#b9b1e8',
  // icon / night
  night: '#2a3a8a', night2: '#1c2350', badge: '#34459a', badgeLine: '#9fb6ff', city: '#18204a', win: '#ffd66b',
  planet: '#ffc96b', planetShade: '#e8a33e', planetLine: '#9a6418', ring: '#ff9ec4',
};

// ---------------------------------------------------------------- helpers
const f = (n) => +(+n).toFixed(2);
const svg = (w, h, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n${body}\n</svg>\n`;
const ell = (cx, cy, rx, ry) =>
  `M${f(cx - rx)} ${f(cy)}A${f(rx)} ${f(ry)} 0 1 0 ${f(cx + rx)} ${f(cy)}A${f(rx)} ${f(ry)} 0 1 0 ${f(cx - rx)} ${f(cy)}Z`;
const circ = (cx, cy, r) => ell(cx, cy, r, r);
const rrect = (x, y, w, h, r) =>
  `M${f(x + r)} ${f(y)}H${f(x + w - r)}Q${f(x + w)} ${f(y)} ${f(x + w)} ${f(y + r)}V${f(y + h - r)}Q${f(x + w)} ${f(y + h)} ${f(x + w - r)} ${f(y + h)}H${f(x + r)}Q${f(x)} ${f(y + h)} ${f(x)} ${f(y + h - r)}V${f(y + r)}Q${f(x)} ${f(y)} ${f(x + r)} ${f(y)}Z`;
const star = (cx, cy, R, r, n = 5, rot = -90) => {
  let d = '';
  for (let k = 0; k < n * 2; k++) {
    const a = ((rot + (k * 180) / n) * Math.PI) / 180, rr = k % 2 ? r : R;
    d += `${k ? 'L' : 'M'}${f(cx + rr * Math.cos(a))} ${f(cy + rr * Math.sin(a))}`;
  }
  return d + 'Z';
};
let _id = 0;
let PFX = 'a';
const uid = () => `${PFX}${++_id}`;

// Filled shape with a one-step cel shade (shape minus a copy shifted up-left, so the
// shade sits lower-right), optional inner art + highlight, then the outline on top.
function shape(d, fill, shade, lineC, opt = {}) {
  const sw = opt.sw ?? 3;
  const [ox, oy] = opt.off ?? [-4, -4];
  const id = uid();
  let s = `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">`;
  s += `<path d="${d}" fill="${shade || fill}"/>`;
  if (shade) s += `<path d="${d}" fill="${fill}" transform="translate(${ox} ${oy})"/>`;
  if (opt.inner) s += opt.inner;
  if (opt.hi) {
    const [hx, hy, hrx, hry, r = 0] = opt.hi;
    s += `<ellipse cx="${hx}" cy="${hy}" rx="${hrx}" ry="${hry}" transform="rotate(${r} ${hx} ${hy})" fill="#fff" opacity="${opt.hiOp ?? 0.6}"/>`;
  }
  s += `</g>`;
  if (sw) s += `<path d="${d}" fill="none" stroke="${lineC}" stroke-width="${sw}" stroke-linejoin="round"/>`;
  return s;
}
const line = (d, c, w, extra = '') =>
  `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
// outlined stroke (thick dark line under a thinner coloured one)
const tube = (d, fill, lineC, w) => line(d, lineC, w + 3) + line(d, fill, w);
function glow(cx, cy, r, col, a0 = 0.6, a1 = 0.26) {
  const id = uid();
  return `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}" gradientUnits="userSpaceOnUse">` +
    `<stop offset="0" stop-color="${col}" stop-opacity="${a0}"/><stop offset="0.55" stop-color="${col}" stop-opacity="${a1}"/>` +
    `<stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient>` +
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id})"/>`;
}
// lower-right shade overlay for art that is already painted inside a clip (e.g. striped balloon)
function shadeOver(d, ox, oy, col, op) {
  const m = uid();
  return `<mask id="${m}" maskUnits="userSpaceOnUse" x="-20" y="-20" width="300" height="300"><rect x="-20" y="-20" width="300" height="300" fill="#fff"/>` +
    `<path d="${d}" fill="#000" transform="translate(${ox} ${oy})"/></mask><path d="${d}" fill="${col}" opacity="${op}" mask="url(#${m})"/>`;
}
const heartPath = (cx, cy, s) => {
  const p = (x, y) => `${f(cx + x * s)} ${f(cy + y * s)}`;
  return `M${p(0, 0.95)}C${p(-0.35, 0.68)} ${p(-1, 0.25)} ${p(-1, -0.28)}C${p(-1, -0.72)} ${p(-0.62, -0.95)} ${p(-0.3, -0.95)}` +
    `C${p(-0.12, -0.95)} ${p(0, -0.84)} ${p(0, -0.62)}C${p(0, -0.84)} ${p(0.12, -0.95)} ${p(0.3, -0.95)}` +
    `C${p(0.62, -0.95)} ${p(1, -0.72)} ${p(1, -0.28)}C${p(1, 0.25)} ${p(0.35, 0.68)} ${p(0, 0.95)}Z`;
};
const sparkle = (x, y, r, c, w = 2) => line(`M${x} ${y - r}V${y + r}M${x - r} ${y}H${x + r}`, c, w);

// ================================================================= TOFU
// viewBox 0 0 160 160. Body centre (80,78). Hook (80,140). Head centred (80,82).
const ENV_D = 'M80 2C107 2 126 17 126 32C126 44 113 52 100 57H60C47 52 34 44 34 32C34 17 53 2 80 2Z';
const HEAD_D = ell(80, 82, 23.5, 19.5);
const BASKET_D = 'M52 100H108L104.5 127Q104 130 101 130H59Q56 130 55.5 127Z';
const RIM_D = rrect(48.5, 95.5, 63, 8.5, 4.2);
const HAT_D = 'M67 60C59.5 59.5 59 47 67.5 46.5C67 38.5 77 35.5 81 41C85 35 96 37.5 94.5 46.5C102 47.5 101.5 59.5 93 60Z';

function balloonBack() {
  let s = '';
  // ropes (behind the envelope skirt, Tofu and the basket rim)
  for (const [a, b] of [[62, 56], [98, 104], [71, 69], [89, 91]]) s += line(`M${a} 60L${b} 97`, P.rope, 2);
  // envelope: coral with cream gores (concentric ellipses read as curved vertical stripes)
  const id = uid();
  s += `<clipPath id="${id}"><path d="${ENV_D}"/></clipPath><g clip-path="url(#${id})">`;
  s += `<rect x="30" y="0" width="100" height="60" fill="${P.coral}"/>`;
  s += `<ellipse cx="80" cy="30" rx="35" ry="36" fill="${P.cream}"/>`;
  s += `<ellipse cx="80" cy="30" rx="22" ry="36" fill="${P.coral}"/>`;
  s += `<ellipse cx="80" cy="30" rx="9" ry="36" fill="${P.cream}"/>`;
  s += shadeOver(ENV_D, -8, -7, P.coralLine, 0.24);
  s += `<ellipse cx="54" cy="17" rx="7" ry="11" transform="rotate(38 54 17)" fill="#fff" opacity="0.55"/>`;
  s += `<circle cx="47" cy="29" r="2.2" fill="#fff" opacity="0.55"/>`;
  s += `</g>`;
  s += `<path d="${ENV_D}" fill="none" stroke="${P.coralLine}" stroke-width="3" stroke-linejoin="round"/>`;
  // star patch on a coral gore
  s += `<path d="${star(65.5, 23, 7.5, 3.4)}" fill="${P.starY}" stroke="${P.starLine}" stroke-width="2" stroke-linejoin="round"/>`;
  // skirt
  s += shape(rrect(60, 53.5, 40, 8, 3.5), P.coralShade, null, P.coralLine, { sw: 2.5 });
  s += line('M64 57.5H96', P.coral, 1.6, ' opacity="0.8"');
  return s;
}
function basket() {
  let s = '';
  s += shape(BASKET_D, P.basket, P.basketShade, P.basketLine, {
    off: [-5, -3],
    inner: line('M50 111H110M50 121H110', P.basketLine, 1.6, ' opacity="0.55"') +
      [60, 70, 80, 90, 100].map((x, k) => line(`M${x} ${k % 2 ? 103 : 112}V${k % 2 ? 110 : 120}M${x + 5} ${k % 2 ? 112 : 103}V${k % 2 ? 120 : 110}`, P.basketShade, 2.2, ' opacity="0.9"')).join(''),
  });
  s += shape(RIM_D, P.basketRim, P.basket, P.basketLine, { sw: 2.8, off: [0, -2.5], hi: [64, 98, 9, 1.3, 0], hiOp: 0.6 });
  // hook: short rope, brass ring and hook, lowest point at y 140
  s += line('M80 130V134', P.rope, 2.4);
  s += shape(rrect(76.5, 132.5, 7, 3.5, 1.5), P.brass, P.brassShade, P.brassLine, { sw: 1.8, off: [0, -1] });
  s += tube('M80 136V137Q80 139 82.5 139Q85 139 85 136.5', P.brass, P.brassLine, 2.2);
  return s;
}
function paw(x, y, r = 6) {
  return shape(ell(x, y, r, r * 0.85), P.ink, null, P.inkLine, { sw: 2.4 }) +
    `<ellipse cx="${f(x - r * 0.3)}" cy="${f(y - r * 0.35)}" rx="${f(r * 0.35)}" ry="${f(r * 0.22)}" fill="${P.inkHi}"/>` +
    `<ellipse cx="${x}" cy="${f(y + r * 0.15)}" rx="${f(r * 0.38)}" ry="${f(r * 0.28)}" fill="${P.cheek}" opacity="0.85"/>`;
}
const arm = (d) => tube(d, P.ink, P.inkLine, 8);

function face(frame) {
  let s = '';
  // eye patches (droop outward)
  s += `<ellipse cx="70.5" cy="80" rx="7" ry="9" transform="rotate(38 70.5 80)" fill="${P.ink}"/>`;
  s += `<ellipse cx="89.5" cy="80" rx="7" ry="9" transform="rotate(-38 89.5 80)" fill="${P.ink}"/>`;
  const eye = (x, y, r) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/><circle cx="${f(x + r * 0.12)}" cy="${f(y + r * 0.15)}" r="${f(r * 0.68)}" fill="${P.ink}"/>` +
    `<circle cx="${f(x - r * 0.25)}" cy="${f(y - r * 0.28)}" r="${f(r * 0.3)}" fill="#fff"/>`;
  if (frame === 'idle' || frame === 'icon0') s += eye(71.5, 79.5, 4) + eye(88.5, 79.5, 4);
  else if (frame === 'drop') s += eye(71.5, 79.5, 4.6) + eye(88.5, 79.5, 4.6);
  else if (frame === 'happy' || frame === 'icon') s += line('M67.5 81.5Q71.5 75.5 75.5 81.5', '#fff', 2.6) + line('M84.5 81.5Q88.5 75.5 92.5 81.5', '#fff', 2.6);
  else if (frame === 'oops') s += line('M67.5 76.5L74.5 80L67.5 83.5', '#fff', 2.6) + line('M92.5 76.5L85.5 80L92.5 83.5', '#fff', 2.6);
  // cheeks
  const cr = frame === 'happy' || frame === 'icon' ? 1.2 : 1;
  s += `<ellipse cx="62.5" cy="88.5" rx="${f(4.4 * cr)}" ry="${f(2.8 * cr)}" fill="${P.cheek}" opacity="0.85"/>`;
  s += `<ellipse cx="97.5" cy="88.5" rx="${f(4.4 * cr)}" ry="${f(2.8 * cr)}" fill="${P.cheek}" opacity="0.85"/>`;
  // nose
  s += `<path d="M76.6 86Q80 84.2 83.4 86Q82 89 80 89Q78 89 76.6 86Z" fill="${P.ink}"/><ellipse cx="78.8" cy="85.9" rx="1.2" ry="0.6" fill="#fff" opacity="0.7"/>`;
  // mouth
  if (frame === 'idle' || frame === 'icon0') s += line('M76 91Q78 93.6 80 91.4Q82 93.6 84 91', P.ink, 1.8);
  else if (frame === 'drop') s += `<ellipse cx="80" cy="92.4" rx="2.5" ry="2.9" fill="${P.mouth}" stroke="${P.ink}" stroke-width="1.2"/>`;
  else if (frame === 'happy' || frame === 'icon') {
    s += `<path d="M75 90.2Q80 91 85 90.2Q84.2 96 80 96Q75.8 96 75 90.2Z" fill="${P.mouth}" stroke="${P.ink}" stroke-width="1.4" stroke-linejoin="round"/>`;
    s += `<path d="M77.2 94Q80 92.4 82.8 94Q81.6 95.6 80 95.6Q78.4 95.6 77.2 94Z" fill="${P.tongue}"/>`;
  } else if (frame === 'oops') {
    s += line('M74.5 92.6Q76 90.6 77.5 92.6Q79 94.6 80.5 92.6Q82 90.6 83.5 92.6Q85 94.6 86 92.8', P.ink, 1.8);
    s += shape('M110 62Q116 71 116 74.5Q116 79 111 79Q106 79 106 74.5Q106 71 110 62Z', P.sweat, P.sweatShade, P.sweatLine, { sw: 2, off: [-1.5, -1.5], hi: [108.8, 74, 1.4, 2.4, 0], hiOp: 0.9 });
  }
  return s;
}
function hat(frame) {
  const tf = frame === 'oops' ? 'rotate(-13 80 60) translate(-1 1)' : frame === 'happy' || frame === 'icon' ? 'translate(0 -2)' : '';
  let s = shape(HAT_D, P.hat, P.hatShade, P.hatLine, { off: [-3, -3], hi: [70, 46, 3.4, 2, -30], hiOp: 0.9 });
  s += line('M74 52Q76 56 75 59M86 52Q84 56 85 59', P.hatShade, 1.8);
  s += shape(rrect(66.5, 56.5, 27, 7, 3), P.hat, P.hatShade, P.hatLine, { sw: 2.6, off: [0, -2] });
  return `<g transform="${tf}">${s}</g>`;
}

function tofu(frame, prefix) {
  PFX = prefix; _id = 0;
  let s = balloonBack();
  // arms that go up (drawn behind head? no: in front of ropes, behind nothing) come after the basket
  // ears
  const earY = frame === 'oops' ? 68.5 : 66.5;
  for (const x of [61.5, 98.5]) {
    s += shape(circ(x, earY, 8), P.ink, null, P.inkLine, { sw: 2.6 }) + `<circle cx="${x}" cy="${earY + 1}" r="3.6" fill="${P.inkHi}"/>`;
  }
  // head
  s += shape(HEAD_D, P.fur, P.furShade, P.furLine, { off: [-4, -4], hi: [66, 70, 6, 3, -25], hiOp: 0.9 });
  s += face(frame);
  s += hat(frame);
  s += basket();
  // paws / arms
  if (frame === 'idle' || frame === 'icon0') s += paw(65.5, 97) + paw(94.5, 97);
  else if (frame === 'drop') s += arm('M64 99L58.5 84') + arm('M96 99L101.5 84') + paw(58, 82.5) + paw(102, 82.5);
  else if (frame === 'happy') s += arm('M64 99Q55 92 51 76') + arm('M96 99Q105 92 109 76') + paw(50.5, 73.5) + paw(109.5, 73.5);
  else if (frame === 'oops') s += paw(72.5, 98) + paw(87.5, 98);
  else if (frame === 'icon') {
    s += arm('M64 99Q55 92 51 76') + arm('M96 99Q106 92 110 80') + paw(50.5, 73.5);
    s += `<g transform="translate(97 46) scale(0.46)">${cupcake(0, prefix + 'c', true)}</g>`;
    PFX = prefix + 'p';
    s += paw(111, 78.5, 6.4);
  }
  return s;
}

// ================================================================= BEAM (0 0 80 120) magnet field cone
function beam() {
  PFX = 'bm'; _id = 0;
  const g = uid(), h = uid();
  let s = `<linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fb6ff" stop-opacity="0.42"/><stop offset="1" stop-color="#9fb6ff" stop-opacity="0.16"/></linearGradient>`;
  s += `<linearGradient id="${h}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#dfe6ff" stop-opacity="0"/><stop offset="0.5" stop-color="#dfe6ff" stop-opacity="0.32"/><stop offset="1" stop-color="#dfe6ff" stop-opacity="0"/></linearGradient>`;
  s += `<path d="M30 0H50L80 120H0Z" fill="url(#${g})"/>`;
  s += `<path d="M36 0H44L58 120H22Z" fill="url(#${h})"/>`;
  for (const y of [30, 66, 102]) {
    const hw = 10 + (30 * y) / 120;
    s += `<path d="M${f(40 - hw + 3)} ${y}Q40 ${f(y + 6 + y / 20)} ${f(40 + hw - 3)} ${y}" fill="none" stroke="#c9d6ff" stroke-width="2.2" stroke-linecap="round" opacity="0.42"/>`;
  }
  for (const [x, y, r] of [[34, 48, 1.6], [50, 82, 1.8], [27, 94, 1.4], [45, 18, 1.2]]) s += `<circle cx="${x}" cy="${y}" r="${r}" fill="#eef2ff" opacity="0.45"/>`;
  return s;
}

// ================================================================= BOXES (0 0 120 80)
function miniCupcake(x, y, s, c) { // stencil: cup + dome + cherry, centred on (x, y)
  const p = (u, v) => `${f(x + u * s)} ${f(y + v * s)}`;
  return `<path d="M${p(-8.5, 1.5)}L${p(8.5, 1.5)}L${p(6.2, 11)}L${p(-6.2, 11)}Z" fill="${c}"/>` +
    `<path d="M${p(-3, 3)}L${p(-2.4, 10)}M${p(3, 3)}L${p(2.4, 10)}" stroke="${c === '#fff' ? 'rgba(0,0,0,.18)' : 'rgba(0,0,0,.2)'}" stroke-width="${f(1.4 * s)}" stroke-linecap="round"/>` +
    `<path d="M${p(-10.5, -1)}Q${p(-11.5, -6)} ${p(-6, -7)}Q${p(-4, -11)} ${p(0, -10.5)}Q${p(4, -11)} ${p(6, -7)}Q${p(11.5, -6)} ${p(10.5, -1)}Z" fill="${c}"/>` +
    `<circle cx="${f(x + 1 * s)}" cy="${f(y - 12.5 * s)}" r="${f(3 * s)}" fill="${c}"/>`;
}
function box(i) {
  PFX = 'b' + i; _id = 0;
  const [bf, bs, bl, lid] = P.boxes[i];
  const O = rrect(1.5, 1.5, 117, 77, 7);
  const id = uid();
  let s = `<clipPath id="${id}"><path d="${O}"/></clipPath><g clip-path="url(#${id})">`;
  s += `<rect x="0" y="0" width="120" height="80" fill="${bs}"/>`;
  s += `<path d="${O}" fill="${bf}" transform="translate(-6 -5)"/>`;
  // lid band
  s += `<rect x="0" y="0" width="120" height="17" fill="${lid}"/><rect x="0" y="15" width="120" height="2.5" fill="${bs}"/>`;
  // scallop trim under the lid
  let sc = 'M0 17.5';
  for (let x = 0; x < 120; x += 10) sc += `Q${x + 5} 25 ${x + 10} 17.5`;
  s += `<path d="${sc}Z" fill="${lid}" opacity="0.9"/>`;
  s += `<rect x="10" y="5" width="34" height="2.6" rx="1.3" fill="#fff" opacity="0.6"/>`;
  // ribbon band
  s += `<rect x="52.5" y="0" width="15" height="80" fill="${P.ribbonShade}"/><rect x="52.5" y="0" width="12" height="80" fill="${P.ribbon}"/>`;
  s += `<path d="M52.5 0V80M67.5 0V80" stroke="${bl}" stroke-width="1.6" opacity="0.55"/>`;
  s += `</g>`;
  s += `<path d="M1.5 17.5H118.5" stroke="${bl}" stroke-width="2" opacity="0.6"/>`;
  // stencil on one side (white, semi-opaque)
  const left = i === 0 || i === 3;
  const sx = left ? 29 : 91;
  if (i % 2 === 0) s += `<g opacity="0.9">${miniCupcake(sx, 46, 1.05, '#fff')}</g>`;
  else s += `<path d="${star(sx, 47, 11, 5)}" fill="#fff" opacity="0.9" stroke-linejoin="round"/>`;
  // tiny polka dots on the other side
  const dx = left ? 91 : 29;
  for (const [u, v] of [[-10, -6], [8, -2], [-4, 10], [12, 13], [-14, 15]]) s += `<circle cx="${dx + u}" cy="${46 + v}" r="2" fill="#fff" opacity="0.45"/>`;
  // bow at the top edge, inside the silhouette (no raise)
  s += shape('M60 9Q49 1 46.5 6Q45 12 60 10Z', P.ribbon, P.ribbonShade, bl, { sw: 2, off: [-1, -1] });
  s += shape('M60 9Q71 1 73.5 6Q75 12 60 10Z', P.ribbon, P.ribbonShade, bl, { sw: 2, off: [-1, -1] });
  s += line('M58 11L54 19M62 11L66 19', bl, 4.2) + line('M58 11L54 19M62 11L66 19', P.ribbon, 2);
  s += shape(rrect(56.5, 6.5, 7, 6, 2.5), P.ribbon, P.ribbonShade, bl, { sw: 2, off: [-1, -1] });
  s += `<path d="${O}" fill="none" stroke="${bl}" stroke-width="3" stroke-linejoin="round"/>`;
  return s;
}

// ================================================================= LANTERN (0 0 48 64; hook at 24,0) fairy bulb
function lantern() {
  PFX = 'ln'; _id = 0;
  let s = '';
  s += glow(24, 38, 24, P.bulb, 0.6, 0.24);
  s += line('M24 0.5V7', P.socketLine, 2.4);
  s += shape(rrect(17.5, 7, 13, 11, 3), P.socket, P.socketShade, P.socketLine, { sw: 2.4, off: [-1.5, -1],
    inner: line('M17 11H31M17 14.5H31', P.socketShade, 1.4) });
  const g = uid();
  s += `<radialGradient id="${g}" cx="22" cy="34" r="20" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${P.bulbCore}"/><stop offset="0.5" stop-color="${P.bulb}"/><stop offset="1" stop-color="${P.bulbShade}"/></radialGradient>`;
  const body = 'M18.5 18H29.5C38 24 39 34 36 44C33.5 52 28 58 24 58C20 58 14.5 52 12 44C9 34 10 24 18.5 18Z';
  s += `<path d="${body}" fill="url(#${g})"/>`;
  s += line('M21 28Q24 34 27 28Q24 40 24 44', P.bulbShade, 1.4, ' opacity="0.75"');
  s += `<ellipse cx="17.5" cy="30" rx="2.6" ry="6" transform="rotate(15 17.5 30)" fill="#fff" opacity="0.85"/>`;
  s += `<path d="${body}" fill="none" stroke="${P.bulbLine}" stroke-width="2.6" stroke-linejoin="round"/>`;
  return s;
}

// ================================================================= CUPCAKES (0 0 64 64; centre 32,34)
function cupcake(frame, prefix, embedded = false) {
  if (!embedded) { PFX = prefix; _id = 0; } else { PFX = prefix; _id = 0; }
  let s = '<g transform="translate(0 2.5)">';
  // paper cup
  const cupD = 'M12.5 36H51.5L46.5 57Q46 59.5 43.5 59.5H20.5Q18 59.5 17.5 57Z';
  s += shape(cupD, P.cup, P.cupShade, P.cupLine, { off: [-4, 0],
    inner: [19, 25.5, 32, 38.5, 45].map((x) => line(`M${x} 37L${f(32 + (x - 32) * 0.78)} 59`, P.cupShade, 2.4)).join('') +
      `<rect x="14" y="36" width="36" height="3" fill="${P.cupShade}" opacity="0.6"/>` });
  // frosting swirl
  const fr = 'M10.5 38.5C5 38 6 29.5 12.5 30C10.5 23.5 17 19.5 22 22C21.5 15 27.5 12 32 13C36.5 12 42.5 15 42 22C47 19.5 53.5 23.5 51.5 30C58 29.5 59 38 53.5 38.5Q32 41.5 10.5 38.5Z';
  let inner = line('M12 33Q32 38 52 33', P.frostShade, 2.2, ' opacity="0.9"') + line('M20 25.5Q32 29.5 44 25.5', P.frostShade, 2, ' opacity="0.9"');
  const spr = frame ? [[17, 35, 40], [27, 33, -20], [40, 35, 70], [47, 32, 10], [24, 27, 80], [37, 27, -40], [31, 19, 30]]
    : [[15, 33, -30], [24, 35, 60], [35, 34, 0], [46, 35, -50], [21, 26, 20], [41, 26, 75], [33, 20, -60]];
  spr.forEach(([x, y, a], k) => { inner += `<rect x="${x - 2.6}" y="${y - 1.1}" width="5.2" height="2.2" rx="1.1" transform="rotate(${a} ${x} ${y})" fill="${P.sprinkles[k % P.sprinkles.length]}"/>`; });
  s += shape(fr, P.frost, P.frostShade, P.frostLine, { off: [-4, -3], inner, hi: [20, 29, 5, 2.4, -20], hiOp: 0.7 });
  // cherry + stem
  s += line(frame ? 'M31 8Q29.5 3 25 1.8' : 'M33 8Q34.5 3 39 1.8', P.stem, 2.4);
  s += shape(circ(32, 10.5, 5.6), P.cherry, P.cherryShade, P.cherryLine, { sw: 2.4, off: [-1.6, -1.6], hi: [30, 8.5, 1.8, 1.3, -30], hiOp: 0.95 });
  // big highlight on the frosting
  s += `<circle cx="16" cy="33" r="1.6" fill="#fff" opacity="0.85"/>`;
  return s + '</g>';
}
function cupcakeGlow() {
  PFX = 'cg'; _id = 0;
  const id = uid();
  return `<radialGradient id="${id}" cx="32" cy="32" r="32" gradientUnits="userSpaceOnUse">` +
    `<stop offset="0" stop-color="#fff0c0" stop-opacity="0.5"/><stop offset="0.35" stop-color="#ffc28a" stop-opacity="0.36"/>` +
    `<stop offset="0.7" stop-color="#ff8fc8" stop-opacity="0.14"/><stop offset="1" stop-color="#ff8fc8" stop-opacity="0"/></radialGradient>` +
    `<circle cx="32" cy="32" r="32" fill="url(#${id})"/>`;
}

// ================================================================= MAGNET (0 0 64 64; centre 32,32; opening down)
function magnet() {
  PFX = 'mg'; _id = 0;
  let s = '';
  const body = 'M9 31A23 23 0 0 1 55 31V54H42.5V31A10.5 10.5 0 0 0 21.5 31V54H9Z';
  s += shape(body, P.mag, P.magShade, P.magLine, { off: [-4, -3],
    inner: `<rect x="0" y="43" width="64" height="21" fill="${P.silver}"/>` +
      `<rect x="16.5" y="43" width="5" height="12" fill="${P.silverShade}"/><rect x="50" y="43" width="5" height="12" fill="${P.silverShade}"/>` +
      `<rect x="0" y="42" width="64" height="2.4" fill="${P.silverLine}" opacity="0.7"/>`,
    hi: [17, 22, 3, 7, 35], hiOp: 0.7 });
  s += `<rect x="12" y="46.5" width="3" height="5" rx="1.5" fill="#fff" opacity="0.85"/><rect x="45.5" y="46.5" width="3" height="5" rx="1.5" fill="#fff" opacity="0.85"/>`;
  // tiny happy face on the arch
  s += `<ellipse cx="25" cy="15" rx="2.6" ry="3" fill="${P.magLine}"/><ellipse cx="39" cy="15" rx="2.6" ry="3" fill="${P.magLine}"/>`;
  s += `<circle cx="24.2" cy="14" r="1" fill="#fff"/><circle cx="38.2" cy="14" r="1" fill="#fff"/>`;
  s += `<ellipse cx="20.5" cy="19" rx="2.2" ry="1.3" fill="#ffc0cb" opacity="0.8"/><ellipse cx="43.5" cy="19" rx="2.2" ry="1.3" fill="#ffc0cb" opacity="0.8"/>`;
  s += line('M29.5 18Q32 20.8 34.5 18', P.magLine, 1.7);
  // sparkle ticks
  s += sparkle(57, 9, 4.5, P.spark, 2.2) + sparkle(6.5, 12, 3.2, P.spark, 2);
  s += line('M58 22L61.5 20.5M3 25L6 26.5', P.spark, 2);
  return s;
}

// ================================================================= BASE (0 0 240 64; flat top y = 4)
function base() {
  PFX = 'bs'; _id = 0;
  let s = '';
  // brick wall
  const wall = 'M9 14H231V58Q231 62.5 226.5 62.5H13.5Q9 62.5 9 58Z';
  let br = '';
  const rows = [[16, 27], [27, 38], [38, 49.5], [49.5, 62.5]];
  rows.forEach(([y0, y1], r) => {
    br += `<rect x="0" y="${y1 - 3}" width="240" height="3" fill="${P.brickShade}"/>`;
    br += `<path d="M0 ${y1}H240" stroke="${P.mortar}" stroke-width="2"/>`;
    for (let x = r % 2 ? 14 : 34; x < 232; x += 40) br += `<path d="M${x} ${y0}V${y1}" stroke="${P.mortar}" stroke-width="2"/>`;
  });
  br += `<rect x="40" y="18" width="20" height="2" rx="1" fill="${P.brickHi}"/><rect x="150" y="29" width="22" height="2" rx="1" fill="${P.brickHi}"/><rect x="96" y="41" width="18" height="2" rx="1" fill="${P.brickHi}"/>`;
  s += shape(wall, P.brick, P.brickShade, P.brickLine, { off: [0, 0], inner: br });
  // vent grille (left)
  s += shape(rrect(24, 27, 28, 21, 4), P.silver, P.silverShade, P.silverLine, { sw: 2.5, off: [-2, -2],
    inner: line('M28 32.5H48M28 37.5H48M28 42.5H48', P.silverLine, 2) });
  // window planter with a little plant (right)
  s += shape('M182 34Q178 24 184 21Q189 27 186 35Z', P.leaf, P.leafShade, P.leafLine, { sw: 2, off: [-1, 0] });
  s += shape('M196 34Q193 21 200 18.5Q205 24 199 35Z', P.leaf, P.leafShade, P.leafLine, { sw: 2, off: [-1, 0] });
  s += shape('M210 35Q214 23 221 24Q220 31 212 36Z', P.leaf, P.leafShade, P.leafLine, { sw: 2, off: [-1, 0] });
  s += shape('M190 35Q186 26 191 24Q195 28 193 36Z', P.leaf, P.leafShade, P.leafLine, { sw: 2, off: [-1, 0] });
  s += `<circle cx="205" cy="26.5" r="4.4" fill="${P.flower}" stroke="${P.frostLine}" stroke-width="1.8"/><circle cx="205" cy="26.5" r="1.6" fill="${P.starY}"/>`;
  s += shape(rrect(178, 34, 48, 15, 3.5), P.pot, P.potShade, P.potLine, { sw: 2.6, off: [-2, -3],
    inner: `<rect x="178" y="34" width="48" height="4" fill="${P.potShade}"/>` + line('M190 42H214', '#fff', 1.6, ' opacity="0.35"') });
  // stone cap: top outer edge exactly at y = 4 (path at 5.5 + half of the 3 px stroke)
  s += shape(rrect(3.5, 5.5, 233, 11.5, 4.5), P.capStone, P.capShade, P.capLine, {
    off: [0, -3.5],
    inner: `<rect x="12" y="8" width="120" height="2.2" rx="1.1" fill="#fff" opacity="0.6"/>` +
      line('M64 9V13M176 9V13M120 9V13', P.capLine, 1.4, ' opacity="0.35"'),
  });
  return s;
}

// ================================================================= FLAG (0 0 64 128; base 12,124) goal beacon
function flag() {
  PFX = 'fl'; _id = 0;
  let s = '';
  s += shape(rrect(10, 13, 4, 109, 2), P.pole, P.poleShade, P.poleLine, { sw: 2.4, off: [-1.5, 0] });
  s += line('M12 66H15M12 92H15', P.poleLine, 1.6, ' opacity="0.6"');
  // weighted foot
  s += shape('M3 124Q3 113.5 12 113.5Q21 113.5 21 124Z', P.pole, P.poleShade, P.poleLine, { sw: 2.5, off: [-2, -2] });
  s += `<circle cx="12" cy="119" r="1.8" fill="${P.beacon}"/>`;
  // pennant with a cupcake mark
  const pd = 'M15 19Q36 26 56.5 34Q60 36 56.5 38Q36 46 15 53Z';
  s += shape(pd, P.pennant, P.pennantShade, P.pennantLine, { off: [0, -4], sw: 2.5, inner: miniCupcake(31, 38, 0.72, '#fff') });
  // blinking light on top
  s += glow(12, 8, 12, P.beacon, 0.85, 0.35);
  s += shape(circ(12, 8.5, 5.4), P.beacon, '#ff5a80', P.beaconLine, { sw: 2.2, off: [-1, -1.5], hi: [10.3, 6.8, 1.8, 1.3, 0], hiOp: 0.95 });
  s += shape(rrect(8.5, 12.4, 7, 3, 1.4), P.pole, null, P.poleLine, { sw: 1.6 });
  return s;
}

// ================================================================= CAKE (0 0 64 48)
function cakeBody() {
  let s = '';
  s += shape(ell(32, 43, 28, 3.8), P.plate, P.plateShade, P.plateLine, { sw: 2.2, off: [0, -1.2] });
  s += shape(rrect(11, 21, 42, 21.5, 4), P.sponge, P.spongeShade, P.spongeLine, { off: [-3, -2],
    inner: `<rect x="11" y="33" width="42" height="3" fill="${P.frostShade}" opacity="0.8"/>` +
      [[17, 38, 0], [26, 39.5, 2], [38, 38.5, 1], [47, 39.5, 4]].map(([x, y, k]) => `<rect x="${x - 2}" y="${y - 0.9}" width="4" height="1.8" rx="0.9" transform="rotate(${k * 30 - 40} ${x} ${y})" fill="${P.sprinkles[k]}"/>`).join('') });
  const icing = 'M10 27V25Q10 19.5 15.5 19.5H48.5Q54 19.5 54 25V29Q51.5 33.5 49 29.5Q47 26.5 44.5 28.5V31Q42 35.5 39 31Q37 27.5 34 29V32Q31 37 27.5 32Q25.5 28 22.5 29.5Q19.5 34 16.5 30Q14 26.5 10 27Z';
  s += shape(icing, P.frost, P.frostShade, P.frostLine, { sw: 2.5, off: [-2, -2], hi: [18, 22.5, 4, 1.4, 0], hiOp: 0.75 });
  // candle + flame
  s += shape(rrect(29.5, 8.5, 5, 12, 1.5), '#9fe3ff', '#6cc7ee', '#3f8fbf', { sw: 2, off: [-1, 0],
    inner: line('M29 12L35 10M29 16L35 14M29 20L35 18', '#fff', 1.6) });
  s += line('M32 8.5V6.5', P.ink, 1.4);
  s += shape('M32 0.8Q36 4.5 35 6.4Q34 8 32 8Q30 8 29 6.4Q28 4.5 32 0.8Z', P.bulb, P.bulbShade, P.bulbLine, { sw: 1.6, off: [-0.8, -0.8] });
  return s;
}
function cake() { PFX = 'ck'; _id = 0; return cakeBody(); }

// ================================================================= ZIB (0 0 96 160; centre 48,80; saucer bottom ~152)
function zib(wave, prefix) {
  PFX = prefix; _id = 0;
  let s = '';
  const Z = (d, o = {}) => shape(d, P.zib, P.zibShade, P.zibLine, { off: [-4, -3], ...o });
  // open glass dome tilted back (hinged at the back-left of the cockpit)
  s += `<g transform="rotate(-52 20 112)">`;
  s += `<path d="M20 112A28 27 0 0 1 76 112Z" fill="${P.glass}" fill-opacity="0.45" stroke="${P.glassLine}" stroke-width="2.8" stroke-linejoin="round"/>`;
  s += line('M27 104Q31 93 42 89', '#fff', 3, ' opacity="0.9"') + line('M56 88Q62 89 66 93', '#fff', 2, ' opacity="0.6"');
  s += `</g>`;
  // hull underside + bottom light pod
  s += shape(ell(48, 143.5, 12, 7.2), P.dishShade, null, P.dishLine, { sw: 2.6, inner: `<ellipse cx="48" cy="147" rx="6" ry="3" fill="${P.bulb}"/>` });
  s += shape('M7 120Q12 139 48 140.5Q84 139 89 120Z', P.dishShade, P.dish, P.dishLine, { off: [3, -4] });
  // dish top (back) + cockpit opening
  s += shape(ell(48, 118, 45, 11), P.dish, P.dishShade, P.dishLine, { off: [-5, -2], hi: [24, 113, 8, 1.6, -6], hiOp: 0.8 });
  s += `<path d="${ell(48, 113.5, 29, 6.5)}" fill="${P.cockpit}" stroke="${P.dishLine}" stroke-width="2.4"/>`;
  // waving arm (behind the body)
  if (wave) {
    s += Z('M66 96C74 90 77 80 77 70L83 69C85 82 80 95 70 102Z', { off: [-2, -2], sw: 2.6 });
    s += shape(circ(80.5, 66, 5.8), P.zib, P.zibShade, P.zibLine, { sw: 2.6, off: [-1.5, -1.5] });
    s += line('M86 54Q91 58 91 64M90 50Q96 56 95.5 64', P.zibLine, 1.8, ' opacity="0.5"');
  }
  // antenna with a star
  s += tube('M49 62Q47 50 53 43Q57 39 57 34', P.zib, P.zibLine, 2.6);
  s += glow(57.5, 31, 11, P.starY, 0.5, 0.2);
  s += `<path d="${star(57.5, 31, 7.5, 3.4, 5, -80)}" fill="${P.starY}" stroke="${P.starLine}" stroke-width="2" stroke-linejoin="round"/>`;
  // body
  s += Z(circ(48, 85, 25), { hi: [35, 70, 6, 3.5, -30], hiOp: 0.7 });
  // eyes
  for (const x of [38.5, 57.5]) {
    s += `<ellipse cx="${x}" cy="84" rx="6.4" ry="8" fill="${P.zibEye}"/>`;
    s += `<ellipse cx="${x}" cy="88.5" rx="3.8" ry="2.4" fill="#6a5ab0" opacity="0.9"/>`;
    s += `<circle cx="${x - 2}" cy="80.6" r="2.6" fill="#fff"/><circle cx="${x + 2.2}" cy="86.4" r="1.2" fill="#fff"/>`;
  }
  s += `<ellipse cx="29.5" cy="94.5" rx="4.6" ry="2.8" fill="${P.cheek}" opacity="0.85"/><ellipse cx="66.5" cy="94.5" rx="4.6" ry="2.8" fill="${P.cheek}" opacity="0.85"/>`;
  s += `<path d="M43 95Q48 95.6 53 95Q52 100.5 48 100.5Q44 100.5 43 95Z" fill="${P.mouth}" stroke="${P.zibLine}" stroke-width="1.4" stroke-linejoin="round"/>`;
  // empty cake plate held in front
  s += shape(ell(48, 103.5, 20, 5.4), P.plate, P.plateShade, P.plateLine, { sw: 2.4, off: [0, -1.6],
    inner: `<ellipse cx="48" cy="103" rx="13.5" ry="3" fill="none" stroke="${P.frost}" stroke-width="2"/><ellipse cx="48" cy="102.6" rx="9" ry="1.8" fill="${P.plateShade}" opacity="0.7"/>` });
  // hands on the plate rim
  s += shape(circ(29, 103.5, 5), P.zib, P.zibShade, P.zibLine, { sw: 2.4, off: [-1.5, -1.5] });
  if (!wave) s += shape(circ(67, 103.5, 5), P.zib, P.zibShade, P.zibLine, { sw: 2.4, off: [-1.5, -1.5] });
  // dish front lip (covers the body bottom) + coloured lights
  s += shape('M3 118A45 11 0 0 0 93 118L77 113.5A29 6.5 0 0 1 19 113.5Z', P.dish, P.dishShade, P.dishLine, { off: [-4, -2.5] });
  const lc = [P.bulb, P.frost, P.zib, P.bulb, P.frost];
  [13, 30, 48, 66, 83].forEach((x, k) => {
    const y = 118 + 11 * Math.sqrt(Math.max(0, 1 - ((x - 48) / 45) ** 2)) - 4.4;
    s += `<circle cx="${x}" cy="${f(y)}" r="3" fill="${lc[k]}" stroke="${P.dishLine}" stroke-width="1.6"/><circle cx="${x - 0.9}" cy="${f(y - 0.9)}" r="0.9" fill="#fff"/>`;
  });
  return s;
}

// ================================================================= HEARTS (0 0 48 48)
function heart(full) {
  PFX = full ? 'hf' : 'he'; _id = 0;
  const d = heartPath(24, 25, 20);
  if (!full) return `<path d="${d}" fill="${P.heartEmpty}" fill-opacity="0.12" stroke="${P.heartEmpty}" stroke-width="3" stroke-linejoin="round" opacity="0.5"/>`;
  return shape(d, P.heart, P.heartShade, P.heartLine, { off: [-3, -3], hi: [15, 15, 5, 3, -35], hiOp: 0.8 }) +
    `<circle cx="22.5" cy="12" r="1.7" fill="#fff" opacity="0.8"/>`;
}

// ================================================================= ICON (0 0 256 256)
function icon() {
  let s = '';
  PFX = 'ic'; _id = 0;
  const g = uid(), cl = uid(), bg = uid();
  s += `<linearGradient id="${bg}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.night}"/><stop offset="1" stop-color="${P.night2}"/></linearGradient>`;
  s += `<rect x="0" y="0" width="256" height="256" rx="56" fill="url(#${bg})"/>`;
  s += `<clipPath id="${cl}"><rect x="0" y="0" width="256" height="256" rx="56"/></clipPath><g clip-path="url(#${cl})">`;
  s += `<radialGradient id="${g}" cx="128" cy="110" r="118" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#4a5cb8"/><stop offset="1" stop-color="${P.badge}"/></radialGradient>`;
  s += `<circle cx="128" cy="128" r="114" fill="url(#${g})" stroke="${P.badgeLine}" stroke-width="5" stroke-opacity="0.5"/>`;
  for (const [x, y, r] of [[30, 104, 2.2], [222, 58, 2.6], [206, 112, 1.8], [44, 150, 1.6], [232, 150, 1.8], [166, 22, 1.8]]) s += `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity="0.85"/>`;
  // ringed planet (top-left)
  s += glow(48, 54, 36, P.planet, 0.35, 0.1);
  s += `<ellipse cx="48" cy="54" rx="34" ry="8" transform="rotate(-18 48 54)" fill="none" stroke="${P.planetLine}" stroke-width="7"/>`;
  s += `<ellipse cx="48" cy="54" rx="34" ry="8" transform="rotate(-18 48 54)" fill="none" stroke="${P.ring}" stroke-width="3.6"/>`;
  s += shape(circ(48, 54, 19), P.planet, P.planetShade, P.planetLine, { off: [-4, -4], hi: [41, 46, 5, 3, -30], hiOp: 0.6 });
  s += `<path d="M15.7 64.5A34 8 -18 0 0 80.3 43.5" fill="none" stroke="${P.planetLine}" stroke-width="7" stroke-linecap="round"/>`;
  s += `<path d="M15.7 64.5A34 8 -18 0 0 80.3 43.5" fill="none" stroke="${P.ring}" stroke-width="3.6" stroke-linecap="round"/>`;
  // city silhouette
  s += `<path d="M0 214H14V186H34V200H46V172H64V196H76V210H180V192H196V168H216V188H230V178H256V256H0Z" fill="${P.city}"/>`;
  for (const [x, y] of [[20, 194], [52, 180], [52, 190], [202, 176], [202, 186], [238, 188], [24, 204]]) s += `<rect x="${x}" y="${y}" width="4" height="4" rx="1" fill="${P.win}" opacity="0.8"/>`;
  // two stacked boxes
  const bw = 66, bh = 44, cx = 128;
  const bx = (i, x, y) => `<g transform="translate(${x} ${y}) scale(${bw / 120} ${bh / 80})">${box(i)}</g>`;
  s += bx(1, cx - bw / 2 + 2, 256 - bh + 4) + bx(0, cx - bw / 2 - 3, 256 - 2 * bh + 5);
  PFX = 'ic2'; _id = 0;
  s += `</g>`;
  // Tofu (happy) in her balloon, holding a cupcake
  const k = 1.36, tx = 128 - 80 * k, ty = -9;
  s += `<g transform="translate(${f(tx)} ${ty}) scale(${k})">${tofu('icon', 'it')}</g>`;
  return s;
}

// ================================================================= write
function write(name, w, h, body) {
  fs.writeFileSync(path.join(OUT, name), svg(w, h, body));
  console.log('wrote', name);
}
fs.mkdirSync(OUT, { recursive: true });
for (const fr of ['idle', 'drop', 'happy', 'oops']) write(`tofu_${fr}.svg`, 160, 160, tofu(fr, 't' + fr[0]));
write('beam.svg', 80, 120, beam());
for (let i = 0; i < 4; i++) write(`box_${i}.svg`, 120, 80, box(i));
write('lantern.svg', 48, 64, lantern());
write('cupcake_0.svg', 64, 64, cupcake(0, 'p0'));
write('cupcake_1.svg', 64, 64, cupcake(1, 'p1'));
write('cupcake_glow.svg', 64, 64, cupcakeGlow());
write('magnet.svg', 64, 64, magnet());
write('base.svg', 240, 64, base());
write('flag.svg', 64, 128, flag());
write('zib.svg', 96, 160, zib(false, 'z0'));
write('zib_wave.svg', 96, 160, zib(true, 'z1'));
write('heart.svg', 48, 48, heart(true));
write('heart_empty.svg', 48, 48, heart(false));
write('cake.svg', 64, 48, cake());
write('icon.svg', 256, 256, icon());
// remove the kitten-apple-castle leftovers (character set only)
for (const old of ['ziggy_idle.svg', 'ziggy_drop.svg', 'ziggy_happy.svg', 'ziggy_oops.svg', 'crate_0.svg', 'crate_1.svg', 'crate_2.svg', 'crate_3.svg',
  'apple_0.svg', 'apple_1.svg', 'apple_glow.svg', 'ghost.svg', 'ghost_wave.svg', 'pie.svg']) {
  const p = path.join(OUT, old);
  if (fs.existsSync(p)) { fs.unlinkSync(p); console.log('removed', old); }
}
