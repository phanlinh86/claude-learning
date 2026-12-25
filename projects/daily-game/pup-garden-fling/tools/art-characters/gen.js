// Tinker's Puddle Fling — character & item art generator (DESIGN.md §3, §4).
// Usage: node tools/art-characters/gen.js [outDir]
// Writes hand-written, original SVGs into game/assets/default/. No dependencies.
'use strict';
const fs = require('fs');
const path = require('path');
const OUT = process.argv[2] || path.join(__dirname, '../../game/assets/default');

// ---------- palette (DESIGN §3) ----------
// Gold/amber ONLY for shell_gold. Outlines are a darker shade of their fill (never black).
const C = {
  // Tinker — ginger tabby
  fur: '#f7973c', furS: '#dc7428', furO: '#94420f', furL: '#ffc47e', stripe: '#cf611c',
  cream: '#fff3e0', creamS: '#f3d7b4', creamO: '#a86a3a',
  nose: '#ff7a98', earIn: '#ffb3c4', cheek: '#ff8fa8',
  eye: '#2a1d3c', eyeIris: '#4b3a7a', mouth: '#7c2a3c', tongue: '#ff7f98', whisk: '#a0582a',
  // rocket backpack: mint + white, red fin
  mint: '#6fe0bf', mintS: '#3fb898', mintO: '#1d6f5a', mintL: '#c4fbe9',
  white: '#ffffff', whiteS: '#d3ecee', whiteO: '#4f8a95',
  red: '#ff5467', redS: '#d6344a', redO: '#8c1a2c', redL: '#ffb0b9',
  metal: '#8f95b2', metalS: '#6c7192', metalO: '#383c58',
  // bubble helmet
  glass: '#cdf4ff', rim: '#d8f8ff', rimO: '#3a82a6', glassS: '#8fd6ee',
  // flame / smoke (orange-yellow flame; the pale core is not "gold")
  flame: '#ff8a3a', flameO: '#b4401a', flameM: '#ffb35c', flameC: '#fff3c4',
  smoke: '#f4f0ff', smokeO: '#8a82b8', smokeL: '#ffffff',
  spark: '#ffffff', sparkO: '#6a78c8',
  // shells
  shell: '#ff4fb4', gemS: '#c81f86', gemD: '#9e1468', gemO: '#6e0c49', gemL: '#ff9fd8', gemLL: '#ffd6ef', gemHalo: '#ff8fd0',
  cyan: '#8ff4ff', cyanO: '#1b8ea8',
  gold: '#ffc533', goldS: '#e8921b', goldD: '#c47410', goldO: '#7d4a0c', goldL: '#ffe58a', goldLL: '#fff6cf', goldHalo: '#ffe07a',
  // jelly pad
  jelly: '#ff4f7c', jellyS: '#d82e5c', jellyO: '#8a173a', jellyL: '#ff9cb6', jellyLL: '#ffd0dd',
  icing: '#ffffff', icingS: '#f2dfe8', icingO: '#b05a7a',
  thrust: '#bff3ff',
  // candy cane / treats
  cane: '#ffffff', caneS: '#e6dfe8', caneO: '#9a3346', caneR: '#ff3f57', caneRS: '#d42a42',
  choc: '#8a4b2c', chocS: '#6a3519', chocO: '#3e1d0c', chocL: '#b97650',
  cherry: '#ff3550', cherryO: '#8c1224', stem: '#5aa040', stemO: '#2c5e20',
  purple: '#b56cff', purpleS: '#8a45d8', purpleO: '#4b1f86', purpleL: '#e2c2ff',
  cone: '#e7a868', coneS: '#c9844a', coneO: '#7a4320', coneL: '#f6cf9c',
  cotton: '#ffb6e1', cottonS: '#f08ccb', cottonO: '#a84a8a', cotton2: '#b9d6ff', cotton2S: '#8fb5f0', cottonL: '#ffe3f4',
  paper: '#ff9fc4', paperS: '#e9739f', paperO: '#93365c',
  // hill (gumdrop, mint-teal)
  hill: '#59cdb6', hillS: '#38a893', hillD: '#2a8a78', hillO: '#17574c', hillL: '#a6f0df',
  // marshmallow cloudlet
  mallow: '#fff4f7', mallowS: '#f4cddb', mallowO: '#a85a7c', mallowL: '#ffffff',
  tailA: '#cdb8ff', tailB: '#a8f0d6', tailC: '#ffc2dc',
  // hearts
  heart: '#ff4d74', heartS: '#d42c57', heartO: '#8a1636', heartL: '#ffc0cf', emptyF: '#ffffff', emptyO: '#a07088',
  // badges
  feather: '#f2ecff', featherS: '#cbbcf4', featherO: '#5b4a9a', featherQ: '#6fe0bf',
  weight: '#8f7fc0', weightS: '#6a5a9e', weightO: '#2a2044', weightL: '#e2d9ff',
  planet: '#6fc8ff', planetS: '#3f97d6', planetO: '#1d4f86', ringC: '#ffb6e1', ringO: '#a84a8a',
  arrow: '#ff5f8a', arrowO: '#8a1b40',
  // icon space
  spaceT: '#2a2160', spaceB: '#4a3488', star: '#fff8e8',
};

// ---------- helpers ----------
const svg = (w, h, body, defs = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
  (defs ? `<defs>${defs}</defs>` : '') + body + `</svg>\n`;
const r1 = v => +(+v).toFixed(2);
const E = (cx, cy, rx, ry, extra = '') => `<ellipse cx="${r1(cx)}" cy="${r1(cy)}" rx="${r1(rx)}" ry="${r1(ry)}"${extra}/>`;
const Ci = (cx, cy, r, extra = '') => `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r)}"${extra}/>`;
const P = (d, extra = '') => `<path d="${d}"${extra}/>`;
const R = (x, y, w, h, rx, extra = '') => `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" rx="${rx}"${extra}/>`;
// silhouette: shapes drawn thick in the outline colour, then filled on top → one clean outer outline (w px)
const sil = (shapes, fill, out, w = 3, tr = '') =>
  `<g${tr ? ` transform="${tr}"` : ''}><g fill="${out}" stroke="${out}" stroke-width="${2 * w}" stroke-linejoin="round" stroke-linecap="round">${shapes}</g>` +
  `<g fill="${fill}">${shapes}</g></g>`;
const tube = (d, w, col, out, ow = 3, extra = '') =>
  `<path d="${d}" fill="none" stroke="${out}" stroke-width="${w + 2 * ow}" stroke-linecap="round" stroke-linejoin="round"${extra}/>` +
  `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const line = (d, col, w, extra = '') =>
  `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
let uid = 0, PFX = 'a';
const nid = () => `${PFX}c${uid++}`;
// shape with outline + a flat shade (clipped) + optional highlight
const shaded = (shapes, fill, out, shade, shadeShapes, hi = '', w = 3, tr = '') => {
  const id = nid();
  return `<g${tr ? ` transform="${tr}"` : ''}>` + sil(shapes, fill, out, w) +
    `<clipPath id="${id}">${shapes}</clipPath><g clip-path="url(#${id})"><g fill="${shade}">${shadeShapes}</g></g>${hi}</g>`;
};
// clip arbitrary content to shapes
const clip = (shapes, content) => { const id = nid(); return `<clipPath id="${id}">${shapes}</clipPath><g clip-path="url(#${id})">${content}</g>`; };
const star4 = (cx, cy, r) => { // soft 4-point sparkle
  const k = r * 0.28;
  return `M${r1(cx)},${r1(cy - r)} Q${r1(cx + k)},${r1(cy - k)} ${r1(cx + r)},${r1(cy)} Q${r1(cx + k)},${r1(cy + k)} ${r1(cx)},${r1(cy + r)} ` +
    `Q${r1(cx - k)},${r1(cy + k)} ${r1(cx - r)},${r1(cy)} Q${r1(cx - k)},${r1(cy - k)} ${r1(cx)},${r1(cy - r)} Z`;
};
const star5 = (cx, cy, R0, r0, sy = 1, rot = -90) => { // 5-point star, optional vertical squash
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = (rot + i * 36) * Math.PI / 180, rr = i % 2 ? r0 : R0;
    d += (i ? 'L' : 'M') + r1(cx + rr * Math.cos(a)) + ',' + r1(cy + rr * Math.sin(a) * sy);
  }
  return d + 'Z';
};
const begin = p => { uid = 0; PFX = p; };
const sparkle = (x, y, r, col = C.spark, out = C.sparkO) => sil(P(star4(x, y, r)), col, out, 1.4);

// ======================================================================
// TINKER — 128×128, body centre (64,64) = world position, bottom line y 108, facing RIGHT
// Shared geometry (all frames): head centre (70,50), helmet circle (70,46) r 35, torso (60,87),
// backpack x 22–46 y 60–98, nozzle exit (34,105) pointing down/back-left.
// ======================================================================
const HEAD = [70, 50];
const HELM = [70, 46, 35];
const NOZ = [33, 106];

function ears(pose) {
  // ear base points on the head; tips rotate per pose (pull = ears back, rain = perky)
  const rotL = { pull: -26, plop: -14, bonk: 10, rain: 4 }[pose] || 0;
  const rotR = { pull: -30, plop: 16, bonk: -8, rain: -4 }[pose] || 0;
  const earL = `<g transform="rotate(${rotL} 58 36)">` + sil(P('M48,41 L52,21 Q54,19 56,21 L67,33 Z'), C.fur, C.furO, 3) +
    P('M52.5,36 L54.5,25.5 L61.5,33 Z', ` fill="${C.earIn}"`) + `</g>`;
  const earR = `<g transform="rotate(${rotR} 84 34)">` + sil(P('M75,32 L86,20.5 Q88.5,19 89.5,21.5 L93,41 Z'), C.fur, C.furO, 3) +
    P('M80,32.5 L86.5,25.5 L88.8,36 Z', ` fill="${C.earIn}"`) + `</g>`;
  return earL + earR;
}

function headShape() {
  // round head with soft cheek fluff on both sides
  return E(70, 50, 24, 19.5) + P('M48,54 L43,60 L50,62 Z') + P('M92,53 L97,59 L90,61.5 Z');
}

// ---- face parts (face centre ~ (74,52)) ----
const EL = [63, 50.5], ER = [83.5, 49.5];
const eyeOpen = (x, y, s = 1) =>
  E(x, y, 5.3 * s, 6.9 * s, ` fill="${C.eye}"`) + E(x + 0.4 * s, y + 2.6 * s, 3.6 * s, 3.4 * s, ` fill="${C.eyeIris}"`) +
  Ci(x + 1.8 * s, y - 2.6 * s, 2.3 * s, ` fill="#fff"`) + Ci(x - 1.8 * s, y + 2.9 * s, 1.1 * s, ` fill="#fff" opacity=".9"`);
const eyeHappy = (x, y) => line(`M${x - 5},${y + 2} Q${x},${y - 5.5} ${x + 5},${y + 2}`, C.eye, 3.2);
const eyeSquint = (x, y, dir) => line(dir > 0 ? `M${x - 4.5},${y - 4} L${x + 4},${y} L${x - 4.5},${y + 4}` : `M${x + 4.5},${y - 4} L${x - 4},${y} L${x + 4.5},${y + 4}`, C.eye, 3.2);
const eyeSwirl = (x, y) => {
  let d = '';
  for (let i = 0; i <= 28; i++) {
    const t = i / 28, a = t * Math.PI * 4.2, r = 0.8 + t * 5.4;
    d += (i ? 'L' : 'M') + r1(x + r * Math.cos(a)) + ',' + r1(y + r * Math.sin(a));
  }
  return Ci(x, y, 6.6, ' fill="#fff"') + line(d, C.eye, 2.1);
};
const eyeDizzy = (x, y) => line(`M${x - 5},${y} Q${x - 2.5},${y - 4} ${x},${y} Q${x + 2.5},${y + 4} ${x + 5},${y}`, C.eye, 3);

function face(kind) {
  const nx = 74.5, ny = 57;
  // cream muzzle
  let f = E(74.5, 60.5, 10.5, 6.6, ` fill="${C.cream}"`);
  // cheeks
  let ch = E(55.5, 60, 4.6, 2.8, ` fill="${C.cheek}" opacity=".8"`) + E(92, 58.5, 3.8, 2.6, ` fill="${C.cheek}" opacity=".8"`);
  // whiskers
  const wh = line('M50,57 L42,55.5 M50,60.5 L42.5,61.5', C.whisk, 1.4, ' opacity=".75"') +
    line('M97,56 L103,54.5 M97,59.5 L103,60', C.whisk, 1.4, ' opacity=".75"');
  const nose = P(`M${nx - 3},${ny - 1.6} Q${nx},${ny - 2.6} ${nx + 3},${ny - 1.6} Q${nx + 2},${ny + 1.6} ${nx},${ny + 2} Q${nx - 2},${ny + 1.6} ${nx - 3},${ny - 1.6} Z`, ` fill="${C.nose}" stroke="${C.mouth}" stroke-width="1" stroke-linejoin="round"`);
  const my = 61;
  let e = '', m = '';
  const wMouth = (k = 1) => line(`M${nx - 5.5 * k},${my - 0.5} Q${nx - 2.8 * k},${my + 3 * k} ${nx},${my - 0.5} Q${nx + 2.8 * k},${my + 3 * k} ${nx + 5.5 * k},${my - 0.5}`, C.mouth, 2);
  const openMouth = (w, h) => P(`M${nx - w},${my - 0.5} Q${nx},${my + h * 2} ${nx + w},${my - 0.5} Q${nx},${my + 1} ${nx - w},${my - 0.5} Z`, ` fill="${C.mouth}" stroke="${C.mouth}" stroke-width="1.6" stroke-linejoin="round"`) +
    E(nx, my + h * 0.75, w * 0.45, h * 0.32, ` fill="${C.tongue}"`);
  switch (kind) {
    case 'sit': e = eyeOpen(...EL) + eyeOpen(...ER); m = wMouth(); break;
    case 'pull': e = eyeSquint(EL[0], EL[1], 1) + eyeSquint(ER[0], ER[1], -1) +
        line(`M${EL[0] - 5},${EL[1] - 9} L${EL[0] + 4},${EL[1] - 7}`, C.furO, 2.2) + line(`M${ER[0] - 4},${ER[1] - 7} L${ER[0] + 5},${ER[1] - 9}`, C.furO, 2.2);
      m = P(`M${nx - 6},${my - 0.5} Q${nx},${my + 5} ${nx + 6},${my - 0.5} Z`, ` fill="#fff" stroke="${C.mouth}" stroke-width="2" stroke-linejoin="round"`); break;
    case 'fly': e = eyeOpen(EL[0], EL[1], 1.06) + eyeOpen(ER[0], ER[1], 1.08); m = openMouth(5.5, 5); break;
    case 'puff': e = eyeHappy(EL[0], EL[1] - 1) + eyeHappy(ER[0], ER[1] - 1);
      ch = sil(Ci(55.5, 59, 6.2), C.cheek, '#e0607f', 1.3) + sil(Ci(92, 57.5, 5.4), C.cheek, '#e0607f', 1.3) +
        Ci(53.5, 56.8, 1.6, ' fill="#fff" opacity=".85"') + Ci(90.2, 55.4, 1.4, ' fill="#fff" opacity=".85"');
      f = E(74.5, 61, 11.5, 7.4, ` fill="${C.cream}"`);
      m = Ci(nx + 0.5, my + 2.2, 2.4, ` fill="${C.mouth}"`); break;
    case 'rain': e = eyeHappy(...EL) + eyeHappy(...ER); m = openMouth(6.5, 6); break;
    case 'plop': e = eyeDizzy(...EL) + eyeDizzy(...ER); m = openMouth(5, 3.6); break;
    case 'bonk': e = eyeSwirl(...EL) + eyeSwirl(...ER);
      m = line(`M${nx - 6},${my + 1.5} Q${nx - 3},${my - 1} ${nx},${my + 1.5} Q${nx + 3},${my + 4} ${nx + 6},${my + 1.5}`, C.mouth, 2); break;
  }
  return f + ch + wh + e + nose + m;
}

function head(pose) {
  const H = headShape();
  const stripes = P('M64,31.2 L66,38.5 L68,31 Z') + P('M70,30.5 L71.5,39.5 L73,30.5 Z') + P('M76,31 L76.6,37.8 L79,31.6 Z');
  return ears(pose) +
    shaded(H, C.fur, C.furO, C.furS, E(76, 63, 26, 9) + P('M90,40 Q100,50 92,66 L100,66 L100,40 Z'),
      `<g fill="${C.stripe}">${stripes}</g>` + E(56, 39, 6, 3, ` fill="${C.furL}" opacity=".9" transform="rotate(-28 56 39)"`), 3) +
    face(pose);
}

function helmet(pose) {
  const [hx, hy, hr] = HELM;
  const glint = P(`M${hx - 24},${hy - 12} A${hr - 8},${hr - 8} 0 0 1 ${hx - 6},${hy - 26.5}`, ` fill="none" stroke="#fff" stroke-width="4.2" stroke-linecap="round" opacity=".92"`) +
    Ci(hx - 26.4, hy - 4.4, 2.1, ' fill="#fff" opacity=".9"');
  const shade = P(`M${hx + 24},${hy + 21} A${hr - 4},${hr - 4} 0 0 0 ${hx + 30},${hy - 4}`, ` fill="none" stroke="${C.glassS}" stroke-width="3.2" stroke-linecap="round" opacity=".55"`);
  const extra = pose === 'bonk' ? sil(P(star4(hx + 20, hy - 22, 9)), '#fff', C.rimO, 1.4) + Ci(hx + 27, hy - 14, 1.8, ' fill="#fff"') : '';
  return Ci(hx, hy, hr, ` fill="${C.glass}" opacity=".14"`) + shade +
    Ci(hx, hy, hr, ` fill="none" stroke="${C.rimO}" stroke-width="6"`) + Ci(hx, hy, hr, ` fill="none" stroke="${C.rim}" stroke-width="2.6"`) +
    glint + extra;
}

function collar() {
  return sil(E(67, 79.5, 21, 5.2), C.white, C.whiteO, 2.4) + P('M47,80.5 Q67,86.5 87,80.5', ` fill="none" stroke="${C.mint}" stroke-width="2.4"`) +
    E(58, 77.6, 5, 1.2, ' fill="#fff"');
}

function backpack(pose) {
  const body = R(21, 60, 25, 39, 11);
  const fin = P('M23,78 Q9,84 10,100 L24,95 Z');
  const nozzle = P('M27,98 L40,98 L42,105 L25,105 Z');
  return sil(fin, C.red, C.redO, 2.6) + P('M22,82 Q13,88 13,97 L18,95 Z', ` fill="${C.redL}" opacity=".7"`) +
    shaded(nozzle, C.metal, C.metalO, C.metalS, R(34, 96, 12, 12, 0), '', 2.4) +
    R(25, 103.2, 17, 2.4, 1, ` fill="${C.red}"`) +
    shaded(body, C.mint, C.mintO, C.mintS, R(37, 50, 14, 60, 0) + R(10, 92, 40, 12, 0),
      R(21, 72, 25, 8, 0, ` fill="${C.white}"`) + R(37, 72, 9, 8, 0, ` fill="${C.whiteS}"`) +
      line('M25.5,66 L25.5,90', C.mintL, 2.6, ' opacity=".9"') +
      sil(Ci(33, 88, 4), C.glass, C.rimO, 1.6) + Ci(32, 87, 1.2, ' fill="#fff"') +
      // nose cone tip
      P('M27,61 Q33.5,52 40,61 Z', ` fill="${C.red}" stroke="${C.redO}" stroke-width="2" stroke-linejoin="round"`), 3);
}

// ---- body pieces ----
const torsoShape = (pose) => pose === 'plop' ? E(60, 94, 25, 11.5) : E(60, 87, 21, 17);
function torso(pose) {
  const T = torsoShape(pose);
  const tummy = pose === 'plop' ? E(70, 96, 11, 7) : E(69, 91, 10, 10);
  return shaded(T, C.fur, C.furO, C.furS, pose === 'plop' ? E(64, 104, 28, 6) : E(64, 102, 24, 8),
    `<g>${clip(T, tummy.replace('/>', ` fill="${C.cream}"/>`))}</g>` +
    line(pose === 'plop' ? 'M44,90 l3,4 M50,87 l3,4' : 'M43,82 l4,3 M42,89 l4,3', C.stripe, 2.6), 3) +
    // backpack strap across the chest
    line(pose === 'plop' ? 'M44,86 Q58,92 66,104' : 'M43,77 Q57,82 63,102', C.mintO, 6.4) +
    line(pose === 'plop' ? 'M44,86 Q58,92 66,104' : 'M43,77 Q57,82 63,102', C.mint, 3.4);
}
const paw = (x, y, rx = 5.4, ry = 4.4, rot = 0) => sil(E(x, y, rx, ry, rot ? ` transform="rotate(${rot} ${x} ${y})"` : ''), C.fur, C.furO, 2.6) +
  E(x + rx * 0.2, y + ry * 0.25, rx * 0.55, ry * 0.45, ` fill="${C.cream}"${rot ? ` transform="rotate(${rot} ${x} ${y})"` : ''}`);
const limb = (d, w = 7.5) => tube(d, w, C.fur, C.furO, 2.6);
const tail = (d) => tube(d, 6.6, C.fur, C.furO, 2.6) + line(d, C.stripe, 6.6, ' stroke-dasharray="0 9 4 12" opacity=".9"');

function wisp(d, op = 1) { return line(d, C.sparkO, 5.2, ` opacity="${op * 0.5}"`) + line(d, '#ffffff', 2.8, ` opacity="${op}"`); }
const smokePuff = (x, y, s) => sil(Ci(x - 3 * s, y, 3.6 * s) + Ci(x + 2 * s, y - 1.6 * s, 4.2 * s) + Ci(x + 5 * s, y + 1 * s, 3 * s), C.smoke, C.smokeO, 1.6) +
  Ci(x + 1 * s, y - 3.2 * s, 1.3 * s, ` fill="${C.smokeL}"`);
function flame() {
  // rocket flame from the nozzle (33,106) streaming down/back-left
  const outer = P('M24,104 L43,104 Q46,112 38,120 Q30,127 18,127 Q22,124 22,121 Q14,125 6,124 Q12,120 14,116 Q8,117 3,114 Q12,110 18,106 Q21,104 24,104 Z');
  return sil(outer, C.flame, C.flameO, 2.2) +
    P('M26,105 L41,105 Q42,112 35,118 Q28,123 20,123 Q25,117 24,113 Q18,115 13,114 Q20,110 26,105 Z', ` fill="${C.flameM}"`) +
    P('M29,105 L38,105 Q38,110 34,114 Q30,117 25,117 Q29,112 29,105 Z', ` fill="${C.flameC}"`);
}

function tinkerBody(pose) {
  let under = '', back = '', front = '', over = '';
  switch (pose) {
    case 'sit':
      back = tail('M42,101 C30,107 15,105 13,93 C12,84 20,80 24,86');
      front = paw(52, 101, 8, 4) + paw(74, 101, 8, 4) + paw(70, 92, 5.4, 4.4) + paw(80, 90.5, 5.4, 4.4);
      break;
    case 'pull':
      back = tail('M42,100 C27,101 17,92 11,78');
      // braced: back foot planted behind, front foot forward, front paws reaching forward to push off
      front = limb('M48,96 L40,101') + paw(38, 101.5, 8, 4) + paw(80, 101, 8.5, 4) +
        limb('M74,84 L91,85') + paw(93, 85.5, 5.6, 4.6) + limb('M72,90 L88,94') + paw(90, 94.5, 5.6, 4.6);
      over = line('M110,64 L118,63', C.sparkO, 2, ' opacity=".6"') + line('M110,74 L119,74', C.sparkO, 2, ' opacity=".6"');
      break;
    case 'fly':
    case 'puff':
      back = tail('M44,99 C34,96 24,100 16,96 C10,93 6,92 3,94') + limb('M52,98 L26,105', 7.2) + paw(24, 105, 6, 3.6, -8);
      front = limb('M58,100 L36,108', 7.4) + paw(34, 107.5, 6.6, 3.8, -8) +
        limb('M76,82 L100,74') + paw(102, 73.5, 6, 4.8, -18) + limb('M74,88 L98,84') + paw(100, 83.5, 6, 4.8, -10);
      if (pose === 'fly') under = wisp('M4,48 L16,48', 0.9) + wisp('M2,62 L12,62', 0.7) + wisp('M8,74 L15,74', 0.5);
      else { under = flame(); over = smokePuff(10, 112, 1.05) + smokePuff(24, 122, 0.8); }
      break;
    case 'rain':
      back = tail('M42,101 C25,103 12,93 14,79 C15,71 24,70 23,78');
      front = paw(52, 101, 8, 4) + paw(74, 101, 8, 4) +
        limb('M50,82 L31,62') + paw(29.5, 59.5, 5.6, 5, -40) + limb('M82,82 L104,62') + paw(105.5, 59.5, 5.6, 5, 40);
      over = sparkle(18, 40, 5) + sparkle(114, 38, 4.4) + sparkle(110, 22, 3);
      break;
    case 'plop':
      back = tail('M38,102 C24,106 12,104 6,100');
      front = limb('M70,100 L90,102') + paw(93, 102.5, 7.5, 4) + limb('M64,103 L84,105.5') + paw(87, 104.5, 7.5, 3.6) +
        paw(58, 96, 5.2, 4) + paw(48, 98, 5.2, 4);
      under = smokePuff(10, 104, 1) + smokePuff(116, 103, 0.95);
      over = sparkle(30, 18, 4.5) + sparkle(108, 14, 3.8) + sparkle(16, 40, 3);
      break;
    case 'bonk':
      back = tail('M42,101 C30,106 18,102 12,96 M12,96 l-4,-4 M12,96 l-5,1');
      front = paw(52, 101, 8, 4) + paw(74, 101, 8, 4) + limb('M50,84 L36,74') + paw(34.5, 72, 5.2, 4.4, -30) + limb('M80,84 L94,92') + paw(96, 93, 5.4, 4.4, 20);
      over = sparkle(30, 8, 6) + sparkle(110, 10, 5.5) + sparkle(14, 26, 3.6) +
        line('M24,14 Q66,-2 112,16', C.sparkO, 1.4, ' opacity=".6" stroke-dasharray="3 4"');
      break;
  }
  return { under, back, front, over };
}

function tinker(pose) {
  begin('f' + pose.slice(0, 2));
  const { under, back, front, over } = tinkerBody(pose);
  // plop: whole upper body sinks 6 px and the helmet tilts (askew); all other frames identical geometry
  const upper = head(pose) + helmet(pose);
  const upperT = pose === 'plop' ? 'translate(0 6) rotate(-8 70 80)' : '';
  const bp = pose === 'plop' ? `<g transform="translate(0 4)">${backpack(pose)}</g>` : backpack(pose);
  const body = under + back + bp + torso(pose) +
    (upperT ? `<g transform="${upperT}">${upper}${collar()}</g>` : upper + collar()) + front + over;
  return svg(128, 128, body);
}

// ======================================================================
// SHELL 64×64, centre (32,32): faceted jewel (7 facets) + cyan sparkle + halo
// ======================================================================
function shell(gold) {
  begin(gold ? 'gg' : 'gm');
  const k = gold ? { b: C.gold, s: C.goldS, d: C.goldD, o: C.goldO, l: C.goldL, ll: C.goldLL, h: C.goldHalo } :
    { b: C.shell, s: C.gemS, d: C.gemD, o: C.gemO, l: C.gemL, ll: C.gemLL, h: C.gemHalo };
  const halo = Ci(32, 33, 29, ` fill="${k.h}" opacity=".16"`) + Ci(32, 33, 26.5, ` fill="none" stroke="${k.h}" stroke-width="1.8" opacity=".55"`);
  // outline: table 22–42 at y 13, girdle 9–55 at y 25, culet 32,54
  const G = P('M21,13 L43,13 L55,25 L32,54 L9,25 Z');
  const facets =
    P('M21,13 L27,25 L9,25 Z', ` fill="${k.l}"`) +            // crown left
    P('M21,13 L43,13 L37,25 L27,25 Z', ` fill="${k.ll}"`) +   // table
    P('M43,13 L55,25 L37,25 Z', ` fill="${k.b}"`) +           // crown right
    P('M9,25 L27,25 L32,54 Z', ` fill="${k.b}"`) +            // pavilion left
    P('M27,25 L37,25 L32,54 Z', ` fill="${k.l}"`) +           // pavilion centre
    P('M37,25 L55,25 L32,54 Z', ` fill="${k.s}"`) +           // pavilion right
    P('M44,25 L55,25 L32,54 Z', ` fill="${k.d}"`);            // shade
  const edges = line('M21,13 L27,25 L32,54 M43,13 L37,25 L32,54 M9,25 L55,25', k.o, 1.4, ' opacity=".55"');
  const sp = gold ? sparkle(46, 12, 8, '#ffffff', k.o) + sparkle(13, 44, 4.2, '#ffffff', k.o)
    : sparkle(46, 12, 8, C.cyan, C.cyanO) + sparkle(13, 44, 4.2, C.cyan, C.cyanO);
  const body = halo + sil(G, k.b, k.o, 3) + facets + edges +
    P('M24,16 L30,16 L28,21 Z', ' fill="#fff" opacity=".95"') + Ci(18, 24, 1.4, ' fill="#fff" opacity=".8"') + sp;
  return svg(64, 64, body);
}

// ======================================================================
// DOCK 256×128: hovering raspberry jelly pad; top line y 40 (x 16–240), star bullseye in the middle,
// hover glow + candy thruster legs to y 128
// ======================================================================
function dock() {
  begin('dk');
  const defs = `<radialGradient id="dkglow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${C.thrust}" stop-opacity=".75"/>` +
    `<stop offset="1" stop-color="${C.thrust}" stop-opacity="0"/></radialGradient>`;
  const glow = E(128, 112, 112, 16, ' fill="url(#dkglow)"');
  // candy thruster legs (mint/white striped) with little glow cones
  const leg = x => tube(`M${x},76 L${x},108`, 9, C.white, C.mintO, 2.6) + line(`M${x},76 L${x},108`, C.mint, 9, ' stroke-dasharray="4 5"') +
    sil(P(`M${x - 9},106 L${x + 9},106 L${x + 6},114 L${x - 6},114 Z`), C.mint, C.mintO, 2.4) +
    P(`M${x - 5},116 Q${x},129 ${x + 5},116 Z`, ` fill="${C.thrust}" opacity=".9"`) + E(x, 117, 6, 2, ' fill="#fff" opacity=".9"');
  // jelly slab: top y 42, wobbly bottom ~ y 84
  const slab = P('M18,48 Q16,40 26,40 L230,40 Q240,40 238,48 L236,78 Q236,86 226,85 Q206,90 186,85 Q166,90 146,85 Q128,90 110,85 Q90,90 70,85 Q50,90 32,85 Q20,86 20,78 Z');
  const jelly = shaded(slab, C.jelly, C.jellyO, C.jellyS, P('M0,72 Q60,80 128,76 Q196,80 256,72 L256,100 L0,100 Z') + R(214, 30, 50, 70, 0),
    // translucent inner glow band + bubbles
    R(30, 52, 196, 12, 6, ` fill="${C.jellyL}" opacity=".45"`) +
    Ci(46, 70, 3.2, ` fill="${C.jellyLL}" opacity=".8"`) + Ci(56, 76, 2, ` fill="${C.jellyLL}" opacity=".8"`) +
    Ci(200, 68, 2.6, ` fill="${C.jellyLL}" opacity=".8"`) + Ci(212, 74, 1.6, ` fill="${C.jellyLL}" opacity=".8"`) +
    Ci(150, 72, 1.8, ` fill="${C.jellyLL}" opacity=".7"`) +
    line('M26,56 L26,74', '#fff', 3, ' opacity=".55"'), 3);
  // icing rim on top with drips (top line y 40 stays the surface)
  const icing = P('M16,46 Q14,37 26,37 L230,37 Q242,37 240,46 L240,48 Q234,50 230,48 Q228,60 222,60 Q216,60 216,50 Q196,54 178,50 Q176,64 169,64 Q162,64 162,51 ' +
    'Q140,54 122,51 Q120,58 115,58 Q110,58 110,51 Q90,54 74,50 Q72,63 65,63 Q58,63 58,50 Q44,52 36,49 Q34,57 29,57 Q24,57 24,49 Q18,50 16,46 Z');
  const icingG = shaded(icing, C.icing, C.icingO, C.icingS, P('M0,47 L256,47 L256,70 L0,70 Z'), line('M28,40 L120,40', '#fff', 2, ''), 2.6);
  // star bullseye: flat on the top surface (mint ring + white star) and a big emblem star on the jelly front
  const top = E(128, 40, 34, 5.4, ` fill="${C.mint}" stroke="${C.mintO}" stroke-width="2"`) + E(128, 40, 24, 3.6, ` fill="${C.mintL}"`) +
    P(star5(128, 40, 16, 7, 0.26), ` fill="#fff" stroke="${C.mintO}" stroke-width="1.2" stroke-linejoin="round"`);
  const emblem = Ci(128, 64, 17, ` fill="${C.mint}" stroke="${C.mintO}" stroke-width="2.6"`) + Ci(128, 64, 12.5, ` fill="${C.mintL}"`) +
    P(star5(128, 65, 11.5, 5), ` fill="#fff" stroke="${C.mintO}" stroke-width="2" stroke-linejoin="round"`);
  const sprinkles = [[44, 37.6, 20, '#7fd6ff'], [92, 37.4, -30, '#ffd0ef'], [164, 37.6, 40, '#a8f0d6'], [206, 37.4, -20, '#c9b6ff']]
    .map(([x, y, a, c]) => R(x - 4, y - 1.4, 8, 2.8, 1.4, ` fill="${c}" transform="rotate(${a} ${x} ${y})"`)).join('');
  const body = glow + leg(64) + leg(192) + jelly + emblem + icingG + top + sprinkles;
  return svg(256, 128, body, defs);
}

// ======================================================================
// TREATS 64×96, base centre (32,96)
// ======================================================================
function treat(kind) {
  begin('t' + kind.slice(0, 3));
  let body = '';
  if (kind === 'sprinkle') { // swirl lollipop
    const disc = Ci(32, 30, 22);
    let sw = '';
    for (let i = 0; i < 4; i++) {
      const a0 = i * Math.PI / 2;
      let d = '';
      for (let t = 0; t <= 1.001; t += 0.05) { const a = a0 + t * 4.2, r = 2 + t * 21; d += (t ? 'L' : 'M') + r1(32 + r * Math.cos(a)) + ',' + r1(30 + r * Math.sin(a)); }
      sw += line(d, i % 2 ? '#7fd6ff' : C.caneR, 5.4);
    }
    body = tube('M32,94 L32,48', 4.4, '#fff', C.whiteO, 2.2) +
      shaded(disc, '#fff', C.caneO, C.caneS, Ci(38, 37, 22), clip(disc, sw) + E(22, 20, 6, 3.4, ` fill="#fff" opacity=".85" transform="rotate(-35 22 20)"`), 3) +
      // ribbon bow at the stick
      sil(P('M32,56 Q22,50 20,58 Q24,63 32,56 Z') + P('M32,56 Q42,50 44,58 Q40,63 32,56 Z'), C.mint, C.mintO, 1.8) + Ci(32, 56, 2.6, ` fill="${C.mintS}"`);
  } else if (kind === 'gumdrop') { // gumdrop skewered on a stick-flag
    const gd = P('M12,84 Q10,60 32,50 Q54,60 52,84 Q32,90 12,84 Z');
    let sugar = '';
    for (let i = 0; i < 22; i++) { const x = 15 + ((i * 37) % 34), y = 56 + ((i * 23) % 28); sugar += Ci(x, y, 0.95); }
    body = tube('M32,94 L32,10', 3, '#fff', C.whiteO, 1.8) +
      sil(P('M33,10 L54,16 L33,23 Z'), C.mint, C.mintO, 2) + P('M33,17 L54,16 L33,23 Z', ` fill="${C.mintS}"`) + Ci(32, 9, 2.4, ` fill="${C.red}" stroke="${C.redO}" stroke-width="1.4"`) +
      shaded(gd, C.purple, C.purpleO, C.purpleS, P('M34,48 Q60,60 54,90 L34,90 Z'),
        `<g fill="#fff" opacity=".7">${sugar}</g>` + E(21, 64, 3.4, 7, ` fill="${C.purpleL}" opacity=".9" transform="rotate(20 21 64)"`), 3);
  } else if (kind === 'cocoa') { // chocolate truffle with a cherry, in a paper cup
    const tr = Ci(32, 66, 21);
    const cup = P('M8,76 L56,76 L50,94 L14,94 Z');
    body = shaded(tr, C.choc, C.chocO, C.chocS, Ci(40, 74, 20), E(23, 56, 5, 3, ` fill="${C.chocL}" opacity=".9" transform="rotate(-30 23 56)"`), 3) +
      // white drizzle
      line('M14,60 Q20,54 26,60 Q32,66 38,58 Q44,52 50,60', '#fff', 2.6, ' opacity=".95"') +
      shaded(cup, C.paper, C.paperO, C.paperS, P('M40,70 L60,70 L56,98 L36,98 Z'),
        line('M16,77 L19,93 M24,77 L25.5,93 M32,77 L32,93 M40,77 L38.5,93 M48,77 L45,93', C.paperS, 1.6), 2.6) +
      line('M32,44 Q33,34 40,30', C.stemO, 4.6) + line('M32,44 Q33,34 40,30', C.stem, 2.2) +
      sil(Ci(30, 44, 7.5), C.cherry, C.cherryO, 2.4) + Ci(27.5, 41.5, 2.2, ' fill="#fff" opacity=".9"');
  } else { // nebula: cotton-candy cone
    const coneP = P('M14,52 L50,52 L32,94 Z');
    const fluff = Ci(20, 44, 13) + Ci(36, 34, 16) + Ci(46, 46, 11) + Ci(28, 22, 11) + Ci(42, 18, 8);
    body = shaded(coneP, C.cone, C.coneO, C.coneS, P('M32,40 L60,40 L40,100 L32,100 Z'),
      line('M18,58 L40,80 M26,54 L44,70 M36,54 L47,62 M46,56 L24,80 M38,54 L20,70 M28,54 L17,62', C.coneO, 1.3, ' opacity=".5"'), 2.6) +
      shaded(fluff, C.cotton, C.cottonO, C.cottonS, Ci(46, 50, 14) + Ci(50, 30, 10),
        clip(fluff, Ci(26, 44, 9, ` fill="${C.cotton2}"`) + Ci(44, 24, 6, ` fill="${C.cotton2}"`) + Ci(30, 46, 4, ` fill="${C.cotton2S}"`)) +
        E(30, 18, 5, 2.6, ` fill="${C.cottonL}" transform="rotate(-25 30 18)"`) + Ci(16, 38, 2, ` fill="${C.cottonL}"`), 2.6) +
      sparkle(54, 10, 4.5);
  }
  return svg(64, 96, body);
}

// ======================================================================
// SLING 160×256: candy-cane Y-fork; anchor (80,50); band ties (34,46) & (126,46); base y 256
// ======================================================================
function sling() {
  begin('sl');
  const W = 17;
  const fork = 'M80,253 L80,150 Q80,128 64,112 Q38,88 34,60 L34,38 Q34,22 22,22 Q11,22 11,33 ' +
    'M80,150 Q80,128 96,112 Q122,88 126,60 L126,38 Q126,22 138,22 Q149,22 149,33';
  const stripes = `<path d="${fork}" fill="none" stroke="${C.caneR}" stroke-width="${W}" stroke-linejoin="round" stroke-dasharray="7 9"/>`;
  const shadeL = line('M86,250 L86,150 Q86,132 102,116 Q128,92 132,60', C.caneS, 4, ' opacity=".6"');
  const hiL = line('M75,240 L75,156', '#fff', 3, ' opacity=".8"') + line('M29,64 L29,40', '#fff', 2.6, ' opacity=".8"') + line('M121,64 L121,40', '#fff', 2.6, ' opacity=".7"');
  const wrap = (x, y) => sil(R(x - 11, y - 4.5, 22, 9, 4), C.mint, C.mintO, 2) + line(`M${x - 6},${y - 3.5} L${x - 3},${y + 3.5} M${x + 1},${y - 3.5} L${x + 4},${y + 3.5}`, C.mintO, 1.2);
  // mint sugar collar at the base
  const base = sil(P('M58,256 Q58,236 80,234 Q102,236 102,256 Z'), C.mint, C.mintO, 3) + P('M80,236 Q100,238 100,256 L84,256 Z', ` fill="${C.mintS}"`) +
    E(70, 242, 5, 2.2, ` fill="${C.mintL}"`);
  const body = `<path d="${fork}" fill="none" stroke="${C.caneO}" stroke-width="${W + 6}" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="${fork}" fill="none" stroke="${C.cane}" stroke-width="${W}" stroke-linecap="round" stroke-linejoin="round"/>` +
    stripes + shadeL + hiL + wrap(34, 46) + wrap(126, 46) + base;
  return svg(160, 256, body);
}

// ======================================================================
// HILL 480×220: mint gumdrop hill, sugar-dusted with sprinkles; top surface y 40,
// left edge = world x 0, right edge ≈ x 460 (HILL_X 4.6); world ground (y 0) is at svg y 160
// ======================================================================
function hill() {
  begin('hl');
  // broad gumdrop dome: flat crown y 40 over x 170–300 (sling at x 230), shoulders falling to the left edge and right foot
  const TOP = 'M0,58 C40,46 100,40 170,40 L300,40 C380,40 432,50 452,80';
  const H = P(TOP + ' Q466,110 472,196 Q474,220 452,220 L0,220 Z');
  const rnd = i => ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
  let sugar = '';
  for (let i = 0; i < 170; i++) { const x = 6 + rnd(i) * 456, y = 52 + rnd(i + 77) * 160; sugar += Ci(x, y, 0.9 + rnd(i + 5) * 1.3); }
  let crystals = '';
  for (let i = 0; i < 40; i++) { const x = 10 + rnd(i + 900) * 440, y = 60 + rnd(i + 950) * 120; crystals += `M${r1(x)},${r1(y - 2.6)} L${r1(x + 2)},${r1(y)} L${r1(x)},${r1(y + 2.6)} L${r1(x - 2)},${r1(y)} Z `; }
  const COLS = ['#ff6fa8', '#ffffff', '#7fd6ff', '#c9b6ff', '#ff9a5c'];
  let spr = '';
  for (let i = 0; i < 30; i++) {
    const x = 20 + rnd(i + 200) * 420, y = 62 + rnd(i + 300) * 120, a = rnd(i + 400) * 180;
    spr += R(x - 5, y - 1.6, 10, 3.2, 1.6, ` fill="${COLS[i % COLS.length]}" transform="rotate(${r1(a)} ${r1(x)} ${r1(y)})"`);
  }
  // a small pink gumdrop in front of the right foot
  const pk = P('M336,170 Q332,132 370,122 Q408,132 404,170 Q370,178 336,170 Z');
  let pkSugar = '';
  for (let i = 0; i < 18; i++) pkSugar += Ci(342 + rnd(i + 600) * 56, 132 + rnd(i + 650) * 38, 1);
  const body = shaded(H, C.hill, C.hillO, C.hillS,
    P('M0,166 Q240,152 480,168 L480,220 L0,220 Z') + P('M424,52 Q450,90 452,220 L480,220 L480,40 Z'),
    line(TOP, C.hillL, 18, ' transform="translate(0 6)"') + line('M60,52 C110,44 150,45 200,45', '#fff', 3, ' opacity=".8"') +
    `<g fill="#fff" opacity=".5">${sugar}</g>` + `<g fill="#fff" opacity=".8">${crystals}</g>` + spr +
    P('M0,186 Q240,174 480,190 L480,220 L0,220 Z', ` fill="${C.hillD}" opacity=".55"`), 3) +
    `<g transform="translate(0 -12)">` + shaded(pk, '#ff8fc0', '#9a2f62', '#e866a2', P('M372,118 Q420,140 410,176 L372,176 Z'),
      `<g fill="#fff" opacity=".75">${pkSugar}</g>` + E(352, 140, 4, 8, ' fill="#ffd0e6" transform="rotate(25 352 140)"'), 3) + `</g>`;
  return svg(480, 220, body);
}

// ======================================================================
// MARSHMALLOW CLOUDLET 96×64, centre (48,32), moving RIGHT, pastel tail on the LEFT; frame 1 = tail flicker + blink
// ======================================================================
function cloudlet(f) {
  begin('mt' + f);
  const L = f ? [28, 24, 32] : [32, 30, 25];
  // tapered pastel streaks (wide at the body, pointed at the end)
  const streak = (y, len, hw, col, wv) => { const x0 = 36, x1 = 36 - len;
    return sil(P(`M${x0},${y - hw} Q${(x0 + x1) / 2},${y - hw * 0.7 + wv} ${x1},${y + wv * 0.5} Q${(x0 + x1) / 2},${y + hw * 0.7 + wv} ${x0},${y + hw} Z`), col, C.mallowO, 1.6); };
  const tl = streak(21, L[0], 7, C.tailA, f ? 2 : -2) + streak(43, L[2], 7, C.tailC, f ? -2 : 2) + streak(32, L[1], 8.5, C.tailB, f ? -1.5 : 1.5) +
    Ci(36 - L[1] - 4, 24 + f * 3, 2, ` fill="${C.tailA}"`) + Ci(36 - L[0] - 6, 15 - f, 1.6, ` fill="${C.tailC}"`);
  const B = R(28, 12, 50, 40, 17);
  const eyes = f ? line('M54,29 Q58,32 62,29 M68,28 Q72,31 76,28', C.eye, 2.4) // closed (blink)
    : P('M53.5,28 Q58,26.5 62.5,28 Q62,34 58,34 Q54,34 53.5,28 Z', ` fill="${C.eye}"`) + P('M67.5,27 Q72,25.5 76.5,27 Q76,33 72,33 Q68,33 67.5,27 Z', ` fill="${C.eye}"`) +
      line('M53,28 L63,28 M67,27 L77,27', C.mallowO, 2.2) + Ci(59.6, 31.2, 0.9, ' fill="#fff"') + Ci(73.6, 30.2, 0.9, ' fill="#fff"');
  const body = tl +
    shaded(B, C.mallow, C.mallowO, C.mallowS, R(26, 42, 56, 14, 0) + R(70, 6, 12, 50, 0),
      E(76, 32, 4, 17, ` fill="${C.mallowL}" opacity=".6"`) + E(40, 18, 8, 3, ` fill="#fff" transform="rotate(-10 40 18)"`), 3) +
    eyes + E(53, 37, 3.6, 2, ` fill="${C.cheek}" opacity=".7"`) + E(77, 35.5, 2.6, 1.8, ` fill="${C.cheek}" opacity=".7"`) +
    line('M63,38 Q66,40.5 69,38', C.mouth, 2) +
    // a tiny sleepy bubble
    Ci(84, 14 - f * 2, 3 + f, ` fill="#fff" stroke="${C.mallowO}" stroke-width="1.4" opacity=".9"`);
  return svg(96, 64, body);
}

// ======================================================================
// HUD hearts 64×64 (candy heart)
// ======================================================================
const HEART = 'M32,56 C20,47 6,37 6,22 C6,12 14,6 22,6 C27,6 30,9 32,13 C34,9 37,6 42,6 C50,6 58,12 58,22 C58,37 44,47 32,56 Z';
function heart(empty) {
  begin(empty ? 'he' : 'ht');
  if (empty) return svg(64, 64, P(HEART, ` fill="${C.emptyF}" fill-opacity=".3" stroke="${C.emptyO}" stroke-width="4" stroke-linejoin="round"`) +
    line('M16,18 Q18,12 24,12', C.emptyO, 2.4, ' opacity=".55"'));
  return svg(64, 64, shaded(P(HEART), C.heart, C.heartO, C.heartS, P('M34,58 C46,46 62,36 60,18 L64,64 L30,64 Z'),
    line('M12,30 Q22,44 32,50', '#fff', 2.4, ' opacity=".35"') +
    E(19, 18, 6.5, 4.2, ` fill="${C.heartL}" transform="rotate(-30 19 18)"`) + Ci(29, 13, 2.2, ` fill="#fff"`) + Ci(15, 26, 1.4, ' fill="#fff" opacity=".8"')));
}

// ======================================================================
// GRAVITY BADGES 64×64: feather (floaty), weight (heavy), little planet + arrow (normal)
// ======================================================================
function grav(kind) {
  begin('gv' + kind[0]);
  let body = '';
  if (kind === 'floaty') {
    const vane = P('M14,54 Q10,30 30,16 Q42,8 54,8 Q54,22 46,34 Q34,52 14,54 Z');
    body = shaded(vane, C.feather, C.featherO, C.featherS, P('M14,54 L54,8 L64,30 L40,64 Z'),
      line('M22,40 L30,42 M26,32 L36,34 M32,24 L42,26', C.featherS, 1.8), 3) +
      line('M8,60 Q26,38 50,12', C.featherO, 5.6) + line('M8,60 Q26,38 50,12', C.featherQ, 2.6) +
      line('M50,52 L56,46 L62,52', C.featherQ, 3) + line('M50,62 L56,56 L62,62', C.featherQ, 3, ' opacity=".6"');
  } else if (kind === 'heavy') { // anchor
    const shank = 'M32,17 L32,54';
    const arms = 'M12,38 Q12,56 32,56 Q52,56 52,38';
    body = tube(arms, 6, C.weightL, C.weightO, 3) + tube(shank, 6.4, C.weightL, C.weightO, 3) +
      sil(P('M6,42 L12,32 L18,42 Z') + P('M46,42 L52,32 L58,42 Z'), C.weightL, C.weightO, 2.6) +
      tube('M22,24 L42,24', 5, C.weightL, C.weightO, 3) +
      sil(Ci(32, 11, 6.2), C.weight, C.weightO, 3) + Ci(32, 11, 2.4, ` fill="${C.weightO}"`) +
      line('M29.6,22 L29.6,50', '#fff', 1.8, ' opacity=".7"');
  } else {
    const pl = Ci(32, 24, 15);
    body = line('M8,30 Q32,16 56,22', C.ringO, 6.6) + line('M8,30 Q32,16 56,22', C.ringC, 3) +
      shaded(pl, C.planet, C.planetO, C.planetS, Ci(40, 30, 14), E(25, 17, 4.4, 2.4, ' fill="#fff" opacity=".85" transform="rotate(-30 25 17)"'), 3) +
      line('M8,30 Q20,36 32,34 Q46,32 56,22', C.ringO, 6.6) + line('M8,30 Q20,36 32,34 Q46,32 56,22', C.ringC, 3) +
      sil(P('M26,44 L38,44 L38,50 L44,50 L32,61 L20,50 L26,50 Z'), C.arrow, C.arrowO, 2.4);
  }
  return svg(64, 64, body);
}

// ======================================================================
// APP ICON 256×256: Tinker's face in the bubble helmet + one shell, indigo space, opaque rounded square
// ======================================================================
const inner = (s, a, b) => s.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\n$/, '').replace(new RegExp(`id="${a}`, 'g'), `id="${b}`).replace(new RegExp(`url\\(#${a}`, 'g'), `url(#${b}`);
function icon() {
  const fz = inner(tinker('sit'), 'fsi', 'icn');
  const gm = inner(shell(false), 'gm', 'icg');
  begin('ic');
  const stars = [[30, 40, 2.4], [70, 22, 1.6], [214, 120, 2], [36, 150, 1.6], [226, 200, 2.2], [20, 220, 1.8], [120, 18, 1.4]]
    .map(([x, y, r]) => Ci(x, y, r, ` fill="${C.star}"`)).join('') + sparkle(48, 92, 5, '#fff', '#8a7ad8') + sparkle(232, 160, 4, '#fff', '#8a7ad8');
  const body = `<defs><linearGradient id="icbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.spaceT}"/><stop offset="1" stop-color="${C.spaceB}"/></linearGradient>` +
    `<clipPath id="icrr">${R(0, 0, 256, 256, 56)}</clipPath></defs>` +
    `<g clip-path="url(#icrr)">` + R(0, 0, 256, 256, 0, ' fill="url(#icbg)"') +
    Ci(40, 250, 70, ' fill="#ff9fd0" opacity=".25"') + stars +
    `<g transform="translate(-46 20) scale(2.45)">${fz}</g>` +
    `<g transform="translate(176 10) scale(1.15)">${gm}</g>` + `</g>`;
  return svg(256, 256, body);
}

// ---------- write ----------
const files = {
  tinker_sit: tinker('sit'), tinker_pull: tinker('pull'), tinker_fly: tinker('fly'), tinker_puff: tinker('puff'),
  tinker_rain: tinker('rain'), tinker_plop: tinker('plop'), tinker_bonk: tinker('bonk'),
  shell: shell(false), shell_gold: shell(true), dock: dock(),
  treat_sprinkle: treat('sprinkle'), treat_gumdrop: treat('gumdrop'), treat_cocoa: treat('cocoa'), treat_nebula: treat('nebula'),
  sling: sling(), hill: hill(), cloudlet_0: cloudlet(0), cloudlet_1: cloudlet(1),
  heart: heart(false), heart_empty: heart(true), icon: icon(),
  grav_floaty: grav('floaty'), grav_heavy: grav('heavy'), grav_normal: grav('normal'),
};
fs.mkdirSync(OUT, { recursive: true });
for (const [n, s] of Object.entries(files)) fs.writeFileSync(path.join(OUT, n + '.svg'), s);
// remove obsolete farm-game character files (only our own; levels/ and particles/ belong to the environment artist)
for (const old of ['nubi_sit', 'nubi_pull', 'nubi_fly', 'nubi_puff', 'nubi_rain', 'nubi_plop', 'nubi_bonk', 'firefly', 'firefly_gold', 'wagon',
  'crop_spring', 'crop_summer', 'crop_autumn', 'crop_winter', 'bale', 'crow_0', 'crow_1']) {
  const f = path.join(OUT, old + '.svg');
  if (fs.existsSync(f)) fs.unlinkSync(f);
}
console.log('wrote', Object.keys(files).length, 'files to', OUT);
