#!/usr/bin/env node
// Character & item art generator for Bonbon's Candy Chime Tower.
// 100% original hand-written SVG (no text, fonts, scripts, images or external refs).
// Bonbon's four frames are built from the SAME wheel + rods + gondola-cup parts, so that geometry
// is identical across frames: only the face, flippers and hat change.
// Also writes the 12 particles (particles/*.svg, 32x32, centred).
// Usage: node tools/art-characters/gen.js   (writes into game/assets/default/)
'use strict';
const fs = require('fs');
const path = require('path');

const OUT = path.resolve(__dirname, '../../game/assets/default');

// ---------------------------------------------------------------- palette
const P = {
  // Bonbon (penguin)
  navy: '#2b3354', navyShade: '#222944', navyLine: '#1b2140', navyHi: '#4d5888',
  white: '#ffffff', whiteShade: '#e3e7f6',
  eye: '#1b2140',
  beak: '#ff9a3c', beakShade: '#e97b1c', beakLine: '#a3500e', mouth: '#9a2f45', tongue: '#ff7f96',
  cheek: '#ff8fb1',
  hat: '#ff7fb3', hatShade: '#e85f97', hatLine: '#a8386a', pom: '#fff0f7', pomShade: '#f6cfe2',
  sweat: '#9fe3ff', sweatShade: '#6cc7ee', sweatLine: '#3f8fbf',
  // peppermint wheel + candy sticks + gumdrop cup
  mint: '#ff5c8f', mintLine: '#a8345c', mintWhite: '#fff7fa', mintShade: '#f1d6e2',
  red: '#ff4d6d', redShade: '#dc3354', redLine: '#8f1f36', cream: '#fff4f0', creamShade: '#f4d8d8',
  // blocks: [fill, shade, line, light]
  blocks: [
    ['#ff6fa5', '#e9518b', '#9c2a5a', '#ff9cc2'], // strawberry wafer
    ['#3fcf9a', '#27b281', '#156b4b', '#7fe6bf'], // mint chocolate
    ['#ffd23f', '#f2b51e', '#9a6f08', '#ffe98a'], // lemon jelly
    ['#6fa8ff', '#548fef', '#2a4fa8', '#a6c9ff'], // blueberry marshmallow
  ],
  blockCream: '#fff6e0',
  // notes
  note: '#6b3fd1', noteShade: '#5631b0', noteLine: '#3b1f80', noteHi: '#a98cff',
  gold: '#ffc233', goldShade: '#f0a316', goldLine: '#c77a00', goldHi: '#fff3b8',
  // bell
  bell: '#ffcf4a', bellShade: '#eaa923', bellLine: '#9a6410', bow: '#ff4d6d', bowShade: '#dc3354', bowLine: '#8f1f36',
  // base cake
  sponge: '#ffe2a8', spongeShade: '#f2c27a', spongeLine: '#a06a2a', jam: '#ff6f9a',
  frost: '#ff9cc8', frostShade: '#f07cb2', frostLine: '#a83a72',
  sprinkles: ['#6fa8ff', '#ffd23f', '#3fcf9a', '#ffffff', '#b58cff', '#ff6f6f'],
  // Trill (songbird)
  bird: '#5bc0ff', birdShade: '#3aa3e8', birdLine: '#1d5f96', peach: '#ffd3b0', peachShade: '#f4b88e',
  birdBeak: '#ffb340', birdBeakLine: '#a8620e',
  // hearts
  heart: '#ff5c8a', heartShade: '#e23d6e', heartLine: '#a3224f', heartEmpty: '#b9a8e8',
  // icon
  bgTop: '#ffb3d6', bgBot: '#c8a8ff', hill1: '#ff8fc0', hill2: '#9fd9ff', hill3: '#a8f0c8',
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
// 4-point twinkle (concave sides)
const twinkle = (cx, cy, R, k = 0.18) => {
  const q = R * k;
  return `M${f(cx)} ${f(cy - R)}Q${f(cx + q)} ${f(cy - q)} ${f(cx + R)} ${f(cy)}Q${f(cx + q)} ${f(cy + q)} ${f(cx)} ${f(cy + R)}` +
    `Q${f(cx - q)} ${f(cy + q)} ${f(cx - R)} ${f(cy)}Q${f(cx - q)} ${f(cy - q)} ${f(cx)} ${f(cy - R)}Z`;
};
let _id = 0;
let PFX = 'a';
const uid = () => `${PFX}${++_id}`;
const reset = (p) => { PFX = p; _id = 0; };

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
  `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"${extra.includes('stroke-linecap') ? '' : ' stroke-linecap="round"'} stroke-linejoin="round"${extra}/>`;
// outlined stroke (thick dark line under a thinner coloured one)
const tube = (d, fill, lineC, w, ow = 3) => line(d, lineC, w + ow) + line(d, fill, w);
function glow(cx, cy, r, col, a0 = 0.6, a1 = 0.26, col2) {
  const id = uid();
  return `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}" gradientUnits="userSpaceOnUse">` +
    `<stop offset="0" stop-color="${col}" stop-opacity="${a0}"/><stop offset="0.5" stop-color="${col2 || col}" stop-opacity="${a1}"/>` +
    `<stop offset="1" stop-color="${col2 || col}" stop-opacity="0"/></radialGradient>` +
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id})"/>`;
}
const heartPath = (cx, cy, s) => {
  const p = (x, y) => `${f(cx + x * s)} ${f(cy + y * s)}`;
  return `M${p(0, 0.95)}C${p(-0.35, 0.68)} ${p(-1, 0.25)} ${p(-1, -0.28)}C${p(-1, -0.72)} ${p(-0.62, -0.95)} ${p(-0.3, -0.95)}` +
    `C${p(-0.12, -0.95)} ${p(0, -0.84)} ${p(0, -0.62)}C${p(0, -0.84)} ${p(0.12, -0.95)} ${p(0.3, -0.95)}` +
    `C${p(0.62, -0.95)} ${p(1, -0.72)} ${p(1, -0.28)}C${p(1, 0.25)} ${p(0.35, 0.68)} ${p(0, 0.95)}Z`;
};
const sparkle = (x, y, r, c, w = 2) => line(`M${x} ${y - r}V${y + r}M${x - r} ${y}H${x + r}`, c, w);
// A teardrop flipper/wing from a base point to a tip (half-width w at the base, bulging to 1.15 w).
function leafShape(x0, y0, x1, y1, w, bulge = 1.15, round = 0.35) {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
  const m1x = x0 + dx * 0.45, m1y = y0 + dy * 0.45;
  const a = [x0 + nx * w, y0 + ny * w], b = [x0 - nx * w, y0 - ny * w];
  const c1 = [m1x + nx * w * bulge, m1y + ny * w * bulge], c2 = [m1x - nx * w * bulge, m1y - ny * w * bulge];
  const t1 = [x1 + nx * w * round + dx / L * 2, y1 + ny * w * round + dy / L * 2];
  const t2 = [x1 - nx * w * round + dx / L * 2, y1 - ny * w * round + dy / L * 2];
  return `M${f(a[0])} ${f(a[1])}C${f(c1[0])} ${f(c1[1])} ${f(t1[0])} ${f(t1[1])} ${f(x1 + dx / L * 2)} ${f(y1 + dy / L * 2)}` +
    `C${f(t2[0])} ${f(t2[1])} ${f(c2[0])} ${f(c2[1])} ${f(b[0])} ${f(b[1])}Z`;
}

// ================================================================= MUSIC NOTE GLYPHS (paths, no text)
// Eighth note: head centre (hx, hy), stem on the right of the head going up by `stem`, flag curling right.
function eighthParts(hx, hy, s = 1, curl = 0) {
  const p = (x, y) => `${f(hx + x * s)} ${f(hy + y * s)}`;
  const head = `M${p(-11.5, 1.5)}C${p(-12.5, -5.5)} ${p(-3, -10)} ${p(4.5, -9)}C${p(10.5, -8.2)} ${p(12.5, -3.5)} ${p(11, 0.6)}` +
    `C${p(9.5, 6.5)} ${p(0, 10)} ${p(-5.5, 8.6)}C${p(-9.6, 7.6)} ${p(-11.2, 4.8)} ${p(-11.5, 1.5)}Z`;
  const stem = `M${p(6.6, -5)}L${p(6.6, -36)}L${p(11.8, -36)}L${p(11.8, -3)}Z`;
  const c = curl;
  const flag = `M${p(6.6, -36.5)}C${p(10, -32 + c)} ${p(22, -28 + c)} ${p(22.5 - c * 0.6, -17 + c * 0.8)}` +
    `C${p(22.8 - c * 0.7, -12 + c)} ${p(20 - c, -8 + c)} ${p(17.5 - c, -6 + c * 0.6)}` +
    `C${p(19.5 - c * 0.6, -13 + c * 0.6)} ${p(16, -21 + c * 0.4)} ${p(11.8, -23)}Z`;
  return { head, stem, flag };
}
// draws a glyph made of filled parts with a merged outline (outer stroke under fills)
function glyph(parts, fill, shade, lineC, ow = 3, hiParts = '', rim = null) {
  const d = parts.join('');
  let s = rim ? `<path d="${d}" fill="${rim}" stroke="${rim}" stroke-width="${ow * 2 + 3.4}" stroke-linejoin="round" opacity="0.9"/>` : '';
  s += `<path d="${d}" fill="${lineC}" stroke="${lineC}" stroke-width="${ow * 2}" stroke-linejoin="round"/>`;
  const id = uid();
  s += `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})"><path d="${d}" fill="${shade}"/>` +
    `<path d="${d}" fill="${fill}" transform="translate(-2.2 -2.2)"/>${hiParts}</g>`;
  return s;
}

// ================================================================= BONBON (0 0 160 160)
// wheel centre (80,14) r 12 (top y 2); yoke 22-30; rods to the cup rim; cup rim y 86-96, bowl to y 130,
// x 44-116; hook to y 140. Head centre (80,74). Body centre (80,78). Hook (80,140).
const BODY_D = ell(80, 75, 28.5, 26);
const RIM_D = rrect(42, 86, 76, 10.5, 5.2);
const BOWL_D = 'M46.5 93H113.5C113.5 116 101 130 80 130C59 130 46.5 116 46.5 93Z';
const HAT_D = 'M63 51C62 41.5 70 36.5 80 36.5C90 36.5 98 41.5 97 51Z';

function gondolaBack() {
  let s = '';
  // candy-stick rods (behind everything): yoke under the wheel to the cup rim
  // a striped arch handle: its top hangs from the yoke, its feet stand on the cup rim
  {
    const d = 'M47.5 89V44Q47.5 27 64 27H96Q112.5 27 112.5 44V89';
    s += line(d, P.redLine, 7.6) + line(d, P.mintWhite, 4.6) + line(d, P.red, 4.6, ' stroke-dasharray="3.2 3.6" stroke-linecap="butt"');
  }
  // yoke plate
  s += shape(rrect(69, 21, 22, 9.5, 4.5), P.mint, '#e8467c', P.mintLine, { sw: 2.6, off: [0, -2], hi: [76, 23.5, 4, 1, 0], hiOp: 0.6 });
  // peppermint wheel
  const W = circ(80, 14, 11.2);
  let sw = '';
  for (let k = 0; k < 6; k++) {
    const a0 = (k * 60 * Math.PI) / 180, a1 = a0 + (30 * Math.PI) / 180, R = 12;
    const px = (a, r) => f(80 + r * Math.cos(a)), py = (a, r) => f(14 + r * Math.sin(a));
    sw += `<path d="M80 14Q${px(a0 + 0.35, 7)} ${py(a0 + 0.35, 7)} ${px(a0, R)} ${py(a0, R)}A${R} ${R} 0 0 1 ${px(a1, R)} ${py(a1, R)}Q${px(a1 + 0.25, 6)} ${py(a1 + 0.25, 6)} 80 14Z" fill="${P.mint}"/>`;
  }
  s += shape(W, P.mintWhite, P.mintShade, P.mintLine, { sw: 2.8, off: [-2.5, -2.5], inner: sw, hi: [75.5, 8.5, 3.6, 2, -35], hiOp: 0.85 });
  s += `<circle cx="80" cy="14" r="3.4" fill="${P.mintWhite}" stroke="${P.mintLine}" stroke-width="2"/>`;
  return s;
}
function cup() {
  let s = '';
  // striped gumdrop bowl (curved vertical stripes from nested ellipses)
  let st = `<rect x="40" y="88" width="80" height="46" fill="${P.red}"/>`;
  [[29, P.cream], [20, P.red], [11, P.cream], [3.5, P.red]].forEach(([rx, c]) => { st += `<ellipse cx="80" cy="92" rx="${rx}" ry="44" fill="${c}"/>`; });
  // lower-right cel shade
  const m = uid();
  st += `<mask id="${m}" maskUnits="userSpaceOnUse" x="30" y="80" width="100" height="60"><rect x="30" y="80" width="100" height="60" fill="#fff"/>` +
    `<path d="${BOWL_D}" fill="#000" transform="translate(-6 -5)"/></mask><path d="${BOWL_D}" fill="${P.redLine}" opacity="0.22" mask="url(#${m})"/>`;
  st += `<ellipse cx="57" cy="106" rx="3.2" ry="8" transform="rotate(18 57 106)" fill="#fff" opacity="0.6"/>`;
  // sugar dots
  for (const [x, y] of [[64, 112], [96, 108], [88, 121], [72, 123], [104, 100]]) st += `<circle cx="${x}" cy="${y}" r="1.3" fill="#fff" opacity="0.85"/>`;
  s += shape(BOWL_D, P.red, null, P.redLine, { inner: st });
  // rim
  s += shape(RIM_D, P.cream, P.creamShade, P.redLine, { sw: 3, off: [0, -3], inner:
    [50, 62, 74, 86, 98, 110].map((x) => `<path d="M${x} 86L${x + 6} 86L${x + 2} 97L${x - 4} 97Z" fill="${P.red}"/>`).join(''),
    hi: [60, 88.6, 12, 1.3, 0], hiOp: 0.75 });
  // curly lollipop-stick hook: lowest point (80, 140)
  s += tube('M80 129.5V134.2Q80 138.5 84 138.5Q87.4 138.5 87.2 135', P.mintWhite, P.redLine, 2.6, 2.6);
  s += line('M80 131.2V133.4', P.red, 2.6, ' stroke-linecap="butt"');
  return s;
}
function eyeOpen(x, y, k = 1) {
  return `<ellipse cx="${x}" cy="${y}" rx="${f(5.4 * k)}" ry="${f(6.8 * k)}" fill="${P.eye}"/>` +
    `<ellipse cx="${f(x + 0.2)}" cy="${f(y + 3.6 * k)}" rx="${f(3.2 * k)}" ry="${f(2 * k)}" fill="#4a5a9e" opacity="0.9"/>` +
    `<circle cx="${f(x - 1.6 * k)}" cy="${f(y - 2.6 * k)}" r="${f(2.5 * k)}" fill="#fff"/><circle cx="${f(x + 2.1 * k)}" cy="${f(y + 1.6 * k)}" r="${f(1.1 * k)}" fill="#fff"/>`;
}
function face(frame) {
  let s = '';
  // white face mask (two eye lobes + chin), no outline (interior)
  const id = uid();
  const mask = circ(69, 72.5, 11.5) + circ(91, 72.5, 11.5) + ell(80, 85, 21, 13);
  s += `<clipPath id="${id}"><path d="${BODY_D}"/></clipPath><g clip-path="url(#${id})">` +
    `<path d="${mask}" fill="${P.whiteShade}"/><path d="${mask}" fill="${P.white}" transform="translate(-2.5 -2.5)"/></g>`;
  const ey = 72;
  if (frame === 'idle') s += eyeOpen(69.5, ey) + eyeOpen(90.5, ey);
  else if (frame === 'drop' || frame === 'icon') s += eyeOpen(69.5, ey - 0.5, 1.12) + eyeOpen(90.5, ey - 0.5, 1.12);
  else if (frame === 'happy') s += line(`M63.5 ${ey + 2}Q69.5 ${ey - 6} 75.5 ${ey + 2}`, P.eye, 3.2) + line(`M84.5 ${ey + 2}Q90.5 ${ey - 6} 96.5 ${ey + 2}`, P.eye, 3.2);
  else if (frame === 'oops') s += line(`M64 ${ey - 4.5}L73.5 ${ey}L64 ${ey + 4.5}`, P.eye, 3.2) + line(`M96 ${ey - 4.5}L86.5 ${ey}L96 ${ey + 4.5}`, P.eye, 3.2);
  // cheeks
  const ck = frame === 'happy' || frame === 'icon' ? 1.2 : 1;
  s += `<ellipse cx="60" cy="80" rx="${f(4.6 * ck)}" ry="${f(2.9 * ck)}" fill="${P.cheek}" opacity="0.9"/>`;
  s += `<ellipse cx="100" cy="80" rx="${f(4.6 * ck)}" ry="${f(2.9 * ck)}" fill="${P.cheek}" opacity="0.9"/>`;
  // beak
  const bo = { sw: 2, off: [-1.4, -1.4] };
  if (frame === 'idle') {
    s += shape('M73.5 77.5Q80 74.6 86.5 77.5Q84.5 84 80 84.6Q75.5 84 73.5 77.5Z', P.beak, P.beakShade, P.beakLine, { ...bo, hi: [77, 77.2, 2, 0.9, -10], hiOp: 0.85 });
  } else if (frame === 'drop') {
    s += `<ellipse cx="80" cy="81.5" rx="4" ry="4.4" fill="${P.mouth}" stroke="${P.beakLine}" stroke-width="2"/>`;
    s += shape('M73.5 77Q80 74 86.5 77Q84 80.2 80 80.2Q76 80.2 73.5 77Z', P.beak, P.beakShade, P.beakLine, { ...bo, hi: [77, 76.6, 2, 0.8, -10], hiOp: 0.85 });
    s += shape('M76 84.4Q80 87.6 84 84.4Q82.6 87.8 80 88Q77.4 87.8 76 84.4Z', P.beak, P.beakShade, P.beakLine, { sw: 1.8, off: [-0.6, -0.6] });
  } else if (frame === 'happy' || frame === 'icon') {
    // wide-open happy beak: upper beak, red mouth with tongue, lower beak
    s += shape('M74 80Q80 79 86 80L84 85.6Q80 87.4 76 85.6Z', P.mouth, null, P.beakLine, { sw: 1.8,
      inner: `<ellipse cx="80" cy="85.4" rx="3.6" ry="2.2" fill="${P.tongue}"/>` });
    s += shape('M75.5 85Q80 87.6 84.5 85Q83.2 88.6 80 88.8Q76.8 88.6 75.5 85Z', P.beak, P.beakShade, P.beakLine, { sw: 1.8, off: [-0.6, -0.6] });
    s += shape('M72.5 78.2Q80 74.4 87.5 78.2Q85.6 81.4 80 81.4Q74.4 81.4 72.5 78.2Z', P.beak, P.beakShade, P.beakLine, { ...bo, hi: [76.5, 77.2, 2.2, 0.9, -10], hiOp: 0.85 });
  } else if (frame === 'oops') {
    s += shape('M73.5 78Q76.5 75.2 80 77Q83.5 75.2 86.5 78Q84.5 84.2 80 84.6Q75.5 84.2 73.5 78Z', P.beak, P.beakShade, P.beakLine, bo);
    s += line('M75.2 80.6Q77.6 79.2 80 80.8Q82.4 82.4 84.8 80.6', P.beakLine, 1.5);
    // sweat drop
    s += shape('M108.5 52Q114.5 61 114.5 64.5Q114.5 69 109.5 69Q104.5 69 104.5 64.5Q104.5 61 108.5 52Z', P.sweat, P.sweatShade, P.sweatLine, { sw: 2, off: [-1.5, -1.5], hi: [107.4, 64, 1.4, 2.4, 0], hiOp: 0.9 });
  }
  return s;
}
function hat(frame) {
  const tf = frame === 'oops' ? 'rotate(-12 80 52) translate(-1 1.5)' : frame === 'happy' || frame === 'icon' ? 'translate(0 -2.5)' : frame === 'drop' ? 'translate(0 -1)' : '';
  // knit texture: little V stitches in rows
  let knit = '';
  for (let r = 0; r < 3; r++) {
    const y = 40 + r * 4;
    for (let x = 61 + (r % 2) * 3; x < 99; x += 6) knit += line(`M${x} ${y}L${x + 3} ${y + 3}L${x + 6} ${y}`, P.hatShade, 1.5, ' opacity="0.85"');
  }
  let s = shape(HAT_D, P.hat, P.hatShade, P.hatLine, { off: [-3.5, -3], inner: knit, hi: [70, 41, 3.4, 1.8, -30], hiOp: 0.7 });
  // ribbed cuff
  let rib = '';
  for (let x = 63; x < 98; x += 4) rib += line(`M${f(x)} 50V54.5`, P.hatShade, 1.5);
  s += shape(rrect(59.5, 47.5, 41, 8.5, 4.2), P.hat, P.hatShade, P.hatLine, { sw: 2.8, off: [0, -2], inner: rib });
  // pom-pom
  s += shape(circ(80, 35.5, 5.6), P.pom, P.pomShade, P.hatLine, { sw: 2.4, off: [-2, -2], hi: [78, 33.5, 1.8, 1.2, -30], hiOp: 0.9,
    inner: `<circle cx="82.6" cy="37.4" r="0.9" fill="${P.pomShade}"/><circle cx="78" cy="38.4" r="0.8" fill="${P.pomShade}"/>` });
  return `<g transform="${tf}">${s}</g>`;
}
function flipper(x0, y0, x1, y1, w = 6.4) {
  const mx = x0 + (x1 - x0) * 0.3, my = y0 + (y1 - y0) * 0.3, ex = x0 + (x1 - x0) * 0.7, ey = y0 + (y1 - y0) * 0.7;
  return shape(leafShape(x0, y0, x1, y1, w), P.navy, P.navyShade, P.navyLine, { sw: 2.8, off: [-2, -2] }) +
    line(`M${f(mx)} ${f(my - 1.5)}L${f(ex)} ${f(ey - 1.5)}`, P.navyHi, 1.8, ' opacity="0.8"');
}
function bonbon(frame, prefix, noRig = false) {
  reset(prefix);
  let s = noRig ? '' : gondolaBack();
  // body/head
  s += shape(BODY_D, P.navy, P.navyShade, P.navyLine, { off: [-4.5, -4], hi: [63, 56, 6, 3, -35], hiOp: 0.28 });
  s += face(frame);
  s += hat(frame);
  s += cup();
  // flippers
  if (frame === 'idle') s += flipper(57, 82, 49, 92, 6) + flipper(103, 82, 111, 92, 6);
  else if (frame === 'drop') s += flipper(57, 80, 36, 74, 6.2) + flipper(103, 80, 124, 74, 6.2);
  else if (frame === 'happy' || frame === 'icon') s += flipper(58, 76, 42, 54, 6.2) + flipper(102, 76, 118, 54, 6.2);
  else if (frame === 'oops') {
    s += flipper(60, 82, 66, 92, 5.6) + flipper(100, 82, 94, 92, 5.6);
    s += line('M44 64Q41 70 44 76M38 66Q35 70 38 74', P.navyLine, 1.8, ' opacity="0.55"');
  }
  return s;
}

// ================================================================= RAIL (0 0 120 16) seamless candy-cane bar
function rail() {
  reset('rl');
  let s = `<rect x="0" y="2" width="120" height="12" fill="${P.mintWhite}"/>`;
  for (let x = -20; x < 140; x += 20) s += `<path d="M${x} 14L${x + 9} 14L${x + 21} 2L${x + 12} 2Z" fill="${P.red}"/>`;
  const g = uid();
  s += `<linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.redLine}" stop-opacity="0.18"/>` +
    `<stop offset="0.3" stop-color="#ffffff" stop-opacity="0.25"/><stop offset="0.55" stop-color="#ffffff" stop-opacity="0"/>` +
    `<stop offset="1" stop-color="${P.redLine}" stop-opacity="0.32"/></linearGradient>`;
  s += `<rect x="0" y="2" width="120" height="12" fill="url(#${g})"/>`;
  s += `<rect x="0" y="4.4" width="120" height="1.4" fill="#fff" opacity="0.7"/>`;
  s += `<rect x="0" y="1" width="120" height="2" fill="${P.redLine}"/><rect x="0" y="13" width="120" height="2" fill="${P.redLine}"/>`;
  return s;
}

// ================================================================= BLOCKS (0 0 120 80)
function block(i) {
  reset('b' + i);
  const [bf, bs, bl, lt] = P.blocks[i];
  const O = rrect(1.5, 1.5, 117, 77, 7.5);
  const id = uid();
  let s = `<clipPath id="${id}"><path d="${O}"/></clipPath><g clip-path="url(#${id})">`;
  s += `<rect x="0" y="0" width="120" height="80" fill="${bs}"/>`;
  s += `<path d="${O}" fill="${bf}" transform="translate(-5 -5)"/>`;
  if (i === 0) { // strawberry wafer: wafer layers with a diamond hatch, cream fillings
    for (const [y0, y1] of [[0, 22], [29, 48], [55, 80]]) {
      let h = '';
      for (let x = -80; x < 140; x += 10) h += `M${x} ${y0}L${x + (y1 - y0)} ${y1}M${x + (y1 - y0)} ${y0}L${x} ${y1}`;
      s += `<path d="${h}" stroke="${bs}" stroke-width="1.8" opacity="0.75" clip-path="none"/>`;
    }
    for (const y of [22, 48]) s += `<rect x="0" y="${y}" width="120" height="7" fill="${P.blockCream}"/><rect x="0" y="${y + 5}" width="120" height="2" fill="#f2d7b8"/>`;
  } else if (i === 1) { // mint chocolate: raised squares grid
    for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) {
      const x = 8 + c * 26.5, y = 11 + r * 31;
      s += `<path d="${rrect(x, y, 23, 27, 4)}" fill="${bs}"/>`;
      s += `<path d="${rrect(x, y, 21, 25, 4)}" fill="${lt}" opacity="0.55"/>`;
      s += `<path d="${rrect(x + 2.5, y + 2.5, 18, 22, 3)}" fill="${bf}"/>`;
    }
  } else if (i === 2) { // lemon jelly: glossy + sugar dots
    s += `<ellipse cx="78" cy="64" rx="44" ry="16" fill="${bs}" opacity="0.5"/>`;
    s += `<path d="M10 32Q12 16 30 14" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity="0.75"/>`;
    s += `<circle cx="10.5" cy="40" r="2.4" fill="#fff" opacity="0.7"/>`;
    for (const [x, y] of [[30, 30], [46, 56], [62, 34], [78, 50], [96, 30], [104, 60], [36, 66], [88, 68], [54, 18], [86, 16]]) s += `<rect x="${x - 1.6}" y="${y - 1.6}" width="3.2" height="3.2" rx="0.8" transform="rotate(${(x * 7) % 90} ${x} ${y})" fill="#fff" opacity="0.9"/>`;
  } else { // blueberry marshmallow: pillowy puffs with two seams
    for (const x of [40, 80]) s += line(`M${x} 6Q${x - 4} 40 ${x} 74`, bs, 3) + line(`M${x + 2.5} 10Q${x - 1} 40 ${x + 2.5} 70`, lt, 2, ' opacity="0.8"');
    for (const x of [20, 60, 100]) s += `<ellipse cx="${x - 5}" cy="30" rx="9" ry="12" fill="${lt}" opacity="0.55"/>`;
    s += `<ellipse cx="80" cy="70" rx="60" ry="9" fill="${bs}" opacity="0.6"/>`;
  }
  // cream highlight stripe along the top
  s += `<rect x="9" y="6" width="62" height="3.4" rx="1.7" fill="${P.blockCream}" opacity="0.9"/><rect x="76" y="6" width="8" height="3.4" rx="1.7" fill="${P.blockCream}" opacity="0.9"/>`;
  s += `</g>`;
  // xylophone rivets
  for (const x of [11.5, 108.5]) s += `<circle cx="${x}" cy="40" r="4" fill="${P.blockCream}" stroke="${bl}" stroke-width="2"/><circle cx="${x - 1}" cy="39" r="1.2" fill="#fff"/>`;
  s += `<path d="${O}" fill="none" stroke="${bl}" stroke-width="3" stroke-linejoin="round"/>`;
  return s;
}

// ================================================================= BELL (0 0 48 64; hook at 24,0)
function bellBody(cx, cy, r) {
  let s = '';
  s += shape(circ(cx, cy, r), P.bell, P.bellShade, P.bellLine, { sw: 2.6, off: [-3, -3],
    inner: line(`M${cx - r} ${cy - 2}Q${cx} ${cy + 3} ${cx + r} ${cy - 2}`, P.bellLine, 2, ' opacity="0.6"') +
      line(`M${cx - r} ${cy - 5}Q${cx} ${cy} ${cx + r} ${cy - 5}`, P.goldHi, 1.4, ' opacity="0.7"'),
    hi: [cx - r * 0.38, cy - r * 0.45, r * 0.28, r * 0.17, -35], hiOp: 0.9 });
  // slit with round ends + ball
  s += `<path d="M${f(cx - r * 0.55)} ${f(cy + r * 0.42)}Q${cx} ${f(cy + r * 0.62)} ${f(cx + r * 0.55)} ${f(cy + r * 0.42)}" fill="none" stroke="${P.bellLine}" stroke-width="${f(r * 0.2)}" stroke-linecap="round"/>`;
  s += `<circle cx="${cx - r * 0.55}" cy="${f(cy + r * 0.42)}" r="${f(r * 0.14)}" fill="${P.bellLine}"/><circle cx="${cx + r * 0.55}" cy="${f(cy + r * 0.42)}" r="${f(r * 0.14)}" fill="${P.bellLine}"/>`;
  s += `<circle cx="${cx}" cy="${f(cy + r * 0.55)}" r="${f(r * 0.12)}" fill="#6a400a"/>`;
  return s;
}
function bow(cx, cy, k = 1) {
  const p = (x, y) => `${f(cx + x * k)} ${f(cy + y * k)}`;
  let s = '';
  s += shape(`M${p(0, 0)}Q${p(-9, -7.5)} ${p(-11, -2)}Q${p(-12, 4.5)} ${p(0, 1.5)}Z`, P.bow, P.bowShade, P.bowLine, { sw: 1.8, off: [-1, -1] });
  s += shape(`M${p(0, 0)}Q${p(9, -7.5)} ${p(11, -2)}Q${p(12, 4.5)} ${p(0, 1.5)}Z`, P.bow, P.bowShade, P.bowLine, { sw: 1.8, off: [-1, -1] });
  s += tube(`M${p(-1.5, 1.5)}L${p(-5, 8)}M${p(1.5, 1.5)}L${p(5, 8)}`, P.bow, P.bowLine, 2.6 * k, 2.2);
  s += shape(circ(cx, cy + 0.6 * k, 2.8 * k), P.bow, P.bowShade, P.bowLine, { sw: 1.8, off: [-0.6, -0.6] });
  return s;
}
function bell() {
  reset('bl');
  let s = glow(24, 40, 24, '#fff2b0', 0.5, 0.18);
  s += tube('M24 0.8V6', '#c9a24a', P.bellLine, 2.2, 2);
  s += `<circle cx="24" cy="10" r="3.6" fill="none" stroke="${P.bellLine}" stroke-width="4.2"/><circle cx="24" cy="10" r="3.6" fill="none" stroke="${P.bell}" stroke-width="1.8"/>`;
  s += bellBody(24, 38, 17);
  s += bow(24, 18, 1);
  return s;
}

// ================================================================= NOTES (0 0 64 64; head centre 28,44)
function note(frame) {
  reset('n' + frame);
  const { head, stem, flag } = eighthParts(28, 44, 1, frame ? 4 : 0);
  const hi = `<ellipse cx="23.5" cy="40" rx="4.6" ry="2.6" transform="rotate(-22 23.5 40)" fill="#fff" opacity="0.95"/>` +
    `<circle cx="31" cy="38.4" r="1.3" fill="#fff" opacity="0.8"/>` +
    `<rect x="36" y="12" width="1.8" height="22" rx="0.9" fill="${P.noteHi}" opacity="0.9"/>`;
  return glyph([head, stem, flag], P.note, P.noteShade, P.noteLine, 3, hi, '#f4eeff');
}
function noteGlow() {
  reset('ng');
  return glow(32, 32, 32, '#ffffff', 0.45, 0.3, '#d9c8ff');
}
function goldNote() {
  reset('gn');
  let s = glow(32, 32, 32, '#fff1b0', 0.5, 0.32, '#ffc233');
  // beamed double note: heads at (19,47) and (43,41), stems up, thick slanted beam
  const p = [];
  const head = (hx, hy) => `M${hx - 9.5} ${hy + 1.2}C${hx - 10.4} ${hy - 4.6} ${hx - 2.5} ${hy - 8.3} ${hx + 3.7} ${hy - 7.5}C${hx + 8.7} ${hy - 6.8} ${hx + 10.4} ${hy - 2.9} ${hx + 9.1} ${hy + 0.5}` +
    `C${hx + 7.9} ${hy + 5.4} ${hx} ${hy + 8.3} ${hx - 4.6} ${hy + 7.1}C${hx - 8} ${hy + 6.3} ${hx - 9.3} ${hy + 4} ${hx - 9.5} ${hy + 1.2}Z`;
  p.push(head(19, 47), head(43, 41));
  p.push('M24.5 43.5L24.5 18L29 17L29 45Z', 'M48.5 37.5L48.5 12L53 11L53 39Z');
  p.push('M24.5 16.2L53 9.2L53 18.2L24.5 25.2Z');
  const hi = `<ellipse cx="15.2" cy="43.8" rx="3.8" ry="2.2" transform="rotate(-22 15.2 43.8)" fill="#fff"/>` +
    `<ellipse cx="39.2" cy="37.8" rx="3.8" ry="2.2" transform="rotate(-22 39.2 37.8)" fill="#fff"/>` +
    `<path d="M27 16.4L50 10.8" stroke="${P.goldHi}" stroke-width="2" stroke-linecap="round"/>`;
  s += glyph(p, P.gold, P.goldShade, P.goldLine, 2.8, hi, '#fffbe6');
  // sparkle ticks
  s += `<path d="${twinkle(9, 14, 6, 0.2)}" fill="#fff" stroke="${P.goldLine}" stroke-width="1" stroke-linejoin="round"/>`;
  s += `<path d="${twinkle(57, 53, 5, 0.2)}" fill="#fff" stroke="${P.goldLine}" stroke-width="1" stroke-linejoin="round"/>`;
  s += `<path d="${twinkle(56, 27, 3.6, 0.22)}" fill="#fff8d0"/>`;
  return s;
}

// ================================================================= BASE (0 0 240 64; flat top y = 4) cake plinth
function base() {
  reset('bs');
  let s = '';
  const slab = rrect(4.5, 5.5, 231, 56, 9);
  let inner = '';
  inner += `<rect x="0" y="40" width="240" height="7" fill="${P.jam}"/><rect x="0" y="45" width="240" height="2" fill="#d94a78" opacity="0.7"/>`;
  for (const [x, y] of [[30, 52], [70, 55], [118, 51], [160, 56], [205, 52], [52, 36], [180, 35], [140, 34]]) inner += `<circle cx="${x}" cy="${y}" r="1.6" fill="${P.spongeShade}"/>`;
  // frosting with drips
  let fr = 'M0 0H240V22';
  const drips = [[226, 30], [206, 24], [184, 34], [160, 25], [136, 31], [112, 24], [88, 35], [64, 26], [40, 31], [18, 24]];
  let x = 240;
  for (const [dx, dl] of drips) {
    fr += `Q${x - 4} 22 ${dx + 5} 22V${dl - 4}Q${dx + 5} ${dl} ${dx} ${dl}Q${dx - 5} ${dl} ${dx - 5} ${dl - 4}V22`;
    x = dx - 5;
  }
  fr += 'L0 22Z';
  inner += `<path d="${fr}" fill="${P.frostShade}"/><path d="${fr}" fill="${P.frost}" transform="translate(-2 -2.5)"/>`;
  inner += `<path d="${fr}" fill="none" stroke="${P.frostLine}" stroke-width="2" opacity="0.7"/>`;
  inner += `<rect x="16" y="9" width="110" height="3" rx="1.5" fill="#fff" opacity="0.65"/><rect x="134" y="9" width="12" height="3" rx="1.5" fill="#fff" opacity="0.65"/>`;
  [[24, 16, 20], [44, 13, -40], [66, 17, 70], [96, 14, 10], [120, 18, -60], [150, 14, 40], [174, 17, -20], [196, 13, 80], [216, 17, -50], [84, 19, 50], [138, 19, -10], [30, 21, 60]]
    .forEach(([sx, sy, a], k) => { inner += `<rect x="${sx - 3}" y="${sy - 1.1}" width="6" height="2.2" rx="1.1" transform="rotate(${a} ${sx} ${sy})" fill="${P.sprinkles[k % P.sprinkles.length]}"/>`; });
  s += shape(slab, P.sponge, P.spongeShade, P.spongeLine, { off: [0, -3], inner });
  return s;
}

// ================================================================= FLAG (0 0 64 128; base 12,124)
function flag() {
  reset('fl');
  let s = '';
  // gumdrop foot
  s += shape('M2.5 124.5Q2.5 113 12 113Q21.5 113 21.5 124.5Z', P.hill1 || P.frost, P.frostShade, P.frostLine, { sw: 2.4, off: [-2, -2], hi: [8.5, 117, 2.4, 1.4, -20], hiOp: 0.8 });
  // striped stick with a candy-cane crook
  const d = 'M12 114V26Q12 9 27 9Q41 9 41 19';
  s += line(d, P.redLine, 7.8) + line(d, P.mintWhite, 5) + line(d, P.red, 5, ' stroke-dasharray="4 4.5" stroke-linecap="butt"');
  s += glow(41, 42, 24, '#fff2b0', 0.55, 0.2);
  // big gold candy bell (hand-bell shape) hanging from the crook
  const B = 'M41 22C31 22 28.5 30 28.5 38C28.5 45 27 48.5 23.5 51.5Q22 53 23.5 54H58.5Q60 53 58.5 51.5C55 48.5 53.5 45 53.5 38C53.5 30 51 22 41 22Z';
  s += shape(B, P.bell, P.bellShade, P.bellLine, { sw: 2.6, off: [-3.5, -2.5],
    inner: line('M26 49.5H56', P.bellLine, 1.8, ' opacity="0.5"') + line('M33 28Q31 37 31.5 45', '#fff', 2.6, ' opacity="0.8"') });
  s += shape(circ(41, 57.5, 3.8), P.bell, P.bellShade, P.bellLine, { sw: 2.2, off: [-1, -1] });
  s += bow(41, 22.5, 1.05);
  return s;
}

// ================================================================= TRILL (0 0 96 160; centre 48,80; bottom ~152)
function trill(wave) {
  reset(wave ? 'tw' : 'tr');
  let s = '';
  const B = (d, o = {}) => shape(d, P.bird, P.birdShade, P.birdLine, { sw: 2.8, off: [-2, -2], ...o });
  // candy-cane perch swing: ribbons from the feet down to a striped bar
  s += line('M40 104L26 146M56 104L70 146', '#b07ad0', 2.2);
  const bar = 'M20 147.5H76';
  s += line(bar, P.redLine, 8.4) + line(bar, P.mintWhite, 5.4) + line(bar, P.red, 5.4, ' stroke-dasharray="3.6 4" stroke-linecap="butt"');
  // tail: three rounded feathers
  s += B(leafShape(32, 96, 13, 108, 5, 1.2, 1), { off: [0, 0] });
  s += B(leafShape(34, 98, 18, 116, 5, 1.2, 1));
  // back wing (rounded)
  if (!wave) s += shape(leafShape(64, 70, 84, 44, 10, 1.25, 1), P.birdShade, null, P.birdLine, { sw: 2.8 });
  else s += shape(leafShape(66, 78, 80, 100, 9.5, 1.25, 1), P.birdShade, null, P.birdLine, { sw: 2.8 });
  // crest: three little curled feathers
  s += B('M44 56Q37 46 42 40Q47 46 48 54Z', { sw: 2.4, off: [-1, -1] });
  s += B('M47 54Q47 41 54 37Q56 46 51 55Z', { sw: 2.4, off: [-1, -1] });
  s += B('M51 55Q57 47 63 48Q60 54 54 57Z', { sw: 2.4, off: [-1, -1] });
  // body (big round)
  s += shape(ell(48, 79, 27, 25.5), P.bird, P.birdShade, P.birdLine, { off: [-4, -4], hi: [34, 63, 6.5, 3.4, -35], hiOp: 0.55,
    inner: `<ellipse cx="50" cy="93" rx="19" ry="14" fill="${P.peachShade}"/><ellipse cx="48.5" cy="91.5" rx="18" ry="13" fill="${P.peach}"/>` });
  // feet
  s += line('M41.5 103.5V106.5M54.5 103.5V106.5', P.birdBeakLine, 2.6);
  // eyes + cheeks
  for (const x of [38.5, 58.5]) s += eyeOpen(x, 74, 0.9);
  s += `<ellipse cx="29.5" cy="85" rx="4.4" ry="2.7" fill="${P.cheek}" opacity="0.9"/><ellipse cx="67.5" cy="85" rx="4.4" ry="2.7" fill="${P.cheek}" opacity="0.9"/>`;
  // open singing beak
  s += `<path d="M43 83Q48.5 81.5 54 83L48.5 91Z" fill="${P.mouth}"/>`;
  s += shape('M42.5 82.2Q48.5 77.6 54.5 82.2L48.5 85Z', P.birdBeak, null, P.birdBeakLine, { sw: 1.8 });
  s += shape('M44.5 86.4Q48.5 85.4 52.5 86.4L48.5 91.6Z', P.birdBeak, null, P.birdBeakLine, { sw: 1.8 });
  // front wing (rounded)
  if (!wave) s += B(leafShape(30, 74, 9, 47, 10, 1.25, 1));
  else {
    s += B(leafShape(29, 78, 9, 60, 9.5, 1.25, 1));
    s += line('M3 50Q0 55 2 60M9 45Q4 48 4 52', P.birdLine, 1.8, ' opacity="0.5"');
  }
  // a tiny sung note (paths)
  const n = eighthParts(78, 32, 0.42, 1);
  s += glyph([n.head, n.stem, n.flag], P.note, P.noteShade, P.noteLine, 1.6);
  return s;
}

// ================================================================= HEARTS (0 0 48 48)
function heart(full) {
  reset(full ? 'hf' : 'he');
  const d = heartPath(24, 25, 20);
  if (!full) return `<path d="${d}" fill="${P.heartEmpty}" fill-opacity="0.14" stroke="${P.heartEmpty}" stroke-width="3" stroke-linejoin="round" opacity="0.5"/>`;
  return shape(d, P.heart, P.heartShade, P.heartLine, { off: [-3, -3], hi: [15, 15, 5, 3, -35], hiOp: 0.8 }) +
    `<circle cx="22.5" cy="12" r="1.7" fill="#fff" opacity="0.8"/>`;
}

// ================================================================= ENCORE (0 0 64 48) golden music box with a note
function encore() {
  reset('ec');
  let s = '';
  // open lid (behind), hinged at the top-left back
  s += shape('M9 26L15 9Q16 7 18 7.5L50 14Q52 14.6 51.4 16.6L48 26Z', '#ffd86a', P.goldShade, P.goldLine, { sw: 2.6, off: [-1.5, -1.5],
    inner: `<path d="M17 12L46 18" stroke="${P.goldLine}" stroke-width="1.4" opacity="0.5"/>` });
  // note popping out
  const n = eighthParts(34, 22, 0.5, 2);
  s += glyph([n.head, n.stem, n.flag], P.note, P.noteShade, P.noteLine, 1.8, `<circle cx="31.6" cy="20.6" r="1.4" fill="#fff"/>`);
  // box body
  s += shape(rrect(6.5, 24.5, 46, 20, 4), P.gold, P.goldShade, P.goldLine, { off: [-3, -3],
    inner: `<rect x="5" y="31" width="50" height="3" fill="${P.goldShade}"/>` + `<path d="${heartPath(29.5, 38.5, 4.4)}" fill="${P.heart}"/>`,
    hi: [17, 27.8, 6, 1.3, 0], hiOp: 0.8 });
  // crank on the right side
  s += tube('M52.5 34H57.5V28', P.goldShade, P.goldLine, 2.4, 2.2);
  s += shape(circ(57.5, 26.5, 3), P.heart, P.heartShade, P.heartLine, { sw: 1.8, off: [-0.8, -0.8] });
  s += `<path d="${twinkle(9, 11, 4.2, 0.2)}" fill="#fff" stroke="${P.goldLine}" stroke-width="0.9"/>`;
  return s;
}

// ================================================================= ICON (0 0 256 256)
function icon() {
  reset('ic');
  let s = '';
  const bg = uid(), bd = uid(), cl = uid();
  s += `<linearGradient id="${bg}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff9ccb"/><stop offset="1" stop-color="#a98cf0"/></linearGradient>`;
  s += `<rect x="0" y="0" width="256" height="256" rx="56" fill="url(#${bg})"/>`;
  s += `<radialGradient id="${bd}" cx="128" cy="100" r="124" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff0f8"/><stop offset="0.6" stop-color="${P.bgTop}"/><stop offset="1" stop-color="${P.bgBot}"/></radialGradient>`;
  s += `<clipPath id="${cl}"><circle cx="128" cy="128" r="116"/></clipPath>`;
  s += `<circle cx="128" cy="128" r="116" fill="url(#${bd})"/>`;
  s += `<g clip-path="url(#${cl})">`;
  // gumdrop hills
  s += `<path d="M-10 222Q34 168 84 200Q66 240 -10 256Z" fill="${P.hill2}" stroke="#5aa8e0" stroke-width="4"/>`;
  s += `<path d="M266 214Q222 160 172 196Q192 240 266 256Z" fill="${P.hill3}" stroke="#4fbf8a" stroke-width="4"/>`;
  s += `<path d="M-10 256Q60 216 128 228Q196 216 266 256Z" fill="${P.hill1}" stroke="#d65a95" stroke-width="4"/>`;
  for (const [x, y] of [[44, 62], [212, 56], [36, 120]]) s += `<path d="${twinkle(x, y, 7, 0.2)}" fill="#fff" opacity="0.95"/>`;
  // two stacked blocks (bottom-left) and the violet note (right)
  const bw = 72, bh = 46;
  const bx = (i, x, y) => `<g transform="translate(${x} ${y}) scale(${bw / 120} ${bh / 80})">${block(i)}</g>`;
  s += bx(1, 128 - bw / 2 + 3, 172 + bh - 2) + bx(0, 128 - bw / 2 - 3, 172);
  reset('ic2');
  s += `<g transform="translate(160 118) scale(1.15)">${noteGlow()}</g>`;
  reset('ic3');
  s += `<g transform="translate(168 124) scale(1.05)">${note(0)}</g>`;
  s += `</g>`;
  s += `<circle cx="128" cy="128" r="116" fill="none" stroke="#fff" stroke-width="6" opacity="0.85"/>`;
  // Bonbon (happy) in the gondola, big; no wheel/handle so the face fills the badge
  const k = 1.4, hx = 124, hy = 80;
  s += `<g transform="translate(${f(hx - 80 * k)} ${f(hy - 74 * k)}) scale(${k})">${bonbon('icon', 'it', true)}</g>`;
  return s;
}

// ================================================================= PARTICLES (0 0 32 32, centred)
function particles() {
  const out = {};
  const pp = (name, body) => { out[name] = body; };
  reset('ps'); pp('star', shape(star(16, 16.8, 13, 6), '#ffe27a', '#f5c94a', '#d99a2a', { sw: 2.2, off: [-1.5, -1.5], hi: [12.5, 12.5, 3, 1.8, -30], hiOp: 0.85 }));
  reset('pk'); pp('sparkle', glow(16, 16, 12, '#ffffff', 0.55, 0.25) + `<path d="${twinkle(16, 16, 13, 0.16)}" fill="#fff"/><circle cx="16" cy="16" r="2.2" fill="#fffbe8"/>`);
  reset('pf'); pp('puff', `<g opacity="0.9"><circle cx="11" cy="18" r="7" fill="#fff"/><circle cx="19" cy="15" r="8.5" fill="#fff"/><circle cx="22.5" cy="20" r="6" fill="#fff"/><ellipse cx="16" cy="21" rx="11" ry="5" fill="#fff"/></g>` +
    `<ellipse cx="16" cy="23" rx="9" ry="2.4" fill="#e8e2f6" opacity="0.7"/><circle cx="16.5" cy="11.5" r="2.6" fill="#fff"/>`);
  reset('ph'); pp('heart', shape(heartPath(16, 16.5, 12.5), '#ff6f9a', '#ec4f80', '#b8325e', { sw: 2.2, off: [-1.6, -1.6], hi: [10.5, 10.5, 3, 1.9, -35], hiOp: 0.85 }));
  reset('pw'); pp('spark', glow(16, 16, 15, '#ffb040', 0.6, 0.25) + `<path d="${twinkle(16, 16, 10, 0.25)}" fill="#ffc85a"/><circle cx="16" cy="16" r="3.4" fill="#fff6d0"/>`);
  reset('pc'); pp('crumb', `<g transform="rotate(12 16 16)">` + shape('M9 13.5L16 8.5L23.5 12.5L23 20.5L15.5 24L8.5 19.5Z', '#fffaf0', '#e8dcc8', '#b8a07a', { sw: 1.8, off: [-1.5, -1.5],
    inner: '<path d="M9 13.5L16 17L23.5 12.5M16 17V24" stroke="#d8c8a8" stroke-width="1.2" fill="none"/>' }) + `<circle cx="13" cy="12.8" r="1.2" fill="#fff"/></g>`);
  reset('pe'); pp('petal', `<g transform="rotate(-25 16 16)">` + shape('M16 4C23 8 25.5 15 22.5 22C20.5 26.5 17.5 28 16 28C14.5 28 11.5 26.5 9.5 22C6.5 15 9 8 16 4Z', '#ffb3d1', '#ff94bd', '#d8689a', { sw: 1.8, off: [-1.6, -1.2],
    inner: line('M16 9Q15 18 16 26', '#ff8fb8', 1.2, ' opacity="0.8"'), hi: [12.6, 12, 2, 4, 15], hiOp: 0.75 }) + `</g>`);
  reset('pb'); pp('bubble', `<circle cx="16" cy="16" r="12" fill="#dff6ff" fill-opacity="0.35" stroke="#7fcff2" stroke-width="2.2"/>` +
    `<path d="M9.5 13.5Q10.5 9 15 8" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><circle cx="21" cy="21.5" r="1.8" fill="#fff" opacity="0.85"/>`);
  reset('pl');
  const maple = 'M16 3L18.4 9.2L22.8 6.6L22 12.4L28.6 11.6L25 16.6L28.4 19.4L21.6 20.4L22.4 24.2L17 22V28.5H15V22L9.6 24.2L10.4 20.4L3.6 19.4L7 16.6L3.4 11.6L10 12.4L9.2 6.6L13.6 9.2Z';
  pp('leaf', shape(maple, '#ff9a3c', '#f07a22', '#b5530e', { sw: 1.6, off: [-1.4, -1.4],
    inner: line('M16 26V10M16 19L9 14M16 19L23 14', '#c9661a', 1.1, ' opacity="0.8"'), hi: [11, 11.5, 2, 1.2, -30], hiOp: 0.7 }));
  reset('pn');
  let sn = '';
  for (let i = 0; i < 6; i++) sn += `<g transform="rotate(${i * 60} 16 16)">${line('M16 16V4.5M16 9L12.8 6.2M16 9L19.2 6.2', '#ffffff', 2.2)}</g>`;
  pp('snow', glow(16, 16, 14, '#dff4ff', 0.4, 0.15) + `<g stroke="#a8c8ef" stroke-width="0">${sn}</g>` + `<circle cx="16" cy="16" r="2.6" fill="#fff"/>`);
  reset('pg'); pp('goldspark', glow(16, 16, 15, '#ffd24a', 0.6, 0.25) + `<path d="${twinkle(16, 16, 13, 0.18)}" fill="#ffc233" stroke="#c77a00" stroke-width="1.2" stroke-linejoin="round"/>` +
    `<path d="${twinkle(16, 16, 6.5, 0.2)}" fill="#fff6c8"/>`);
  reset('pq');
  const n = eighthParts(13.5, 23.5, 0.52, 1);
  pp('notep', glyph([n.head, n.stem, n.flag], '#ff7fb3', '#ec5f9a', '#a8386a', 1.8, `<ellipse cx="11.4" cy="21.8" rx="2.2" ry="1.2" transform="rotate(-22 11.4 21.8)" fill="#fff"/>`));
  return out;
}

// ================================================================= write
function write(name, w, h, body) {
  fs.writeFileSync(path.join(OUT, name), svg(w, h, body));
  console.log('wrote', name);
}
fs.mkdirSync(path.join(OUT, 'particles'), { recursive: true });
for (const fr of ['idle', 'drop', 'happy', 'oops']) write(`bonbon_${fr}.svg`, 160, 160, bonbon(fr, 'k' + fr[0]));
write('rail.svg', 120, 16, rail());
for (let i = 0; i < 4; i++) write(`block_${i}.svg`, 120, 80, block(i));
write('bell.svg', 48, 64, bell());
write('note_0.svg', 64, 64, note(0));
write('note_1.svg', 64, 64, note(1));
write('note_glow.svg', 64, 64, noteGlow());
write('gold_note.svg', 64, 64, goldNote());
write('base.svg', 240, 64, base());
write('flag.svg', 64, 128, flag());
write('trill.svg', 96, 160, trill(false));
write('trill_wave.svg', 96, 160, trill(true));
write('heart.svg', 48, 48, heart(true));
write('heart_empty.svg', 48, 48, heart(false));
write('encore.svg', 64, 48, encore());
write('icon.svg', 256, 256, icon());
for (const [k, v] of Object.entries(particles())) write(`particles/${k}.svg`, 32, 32, v);
// remove the panda-rooftop-stack leftovers
const OLD = ['tofu_idle', 'tofu_drop', 'tofu_happy', 'tofu_oops', 'beam', 'box_0', 'box_1', 'box_2', 'box_3', 'lantern',
  'cupcake_0', 'cupcake_1', 'cupcake_glow', 'magnet', 'cake', 'zib', 'zib_wave',
  'particles/firefly', 'particles/skylantern', 'particles/sprinkle', 'particles/magspark', 'particles/shoot'];
for (const old of OLD) {
  const p = path.join(OUT, old + '.svg');
  if (fs.existsSync(p)) { fs.unlinkSync(p); console.log('removed', old + '.svg'); }
}
