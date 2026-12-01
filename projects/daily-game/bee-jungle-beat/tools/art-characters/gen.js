#!/usr/bin/env node
// Character & item art generator for Zuzu's Treehouse Beat (DESIGN.md §4.1).
// 100% original hand-written SVG, built from shared parts so every frame of a
// character has identical body geometry (only face / arms / stick / antennae change).
// Usage: node tools/art-characters/gen.js   (writes into game/assets/default/)
'use strict';
const fs = require('fs');
const path = require('path');

const OUT = path.resolve(__dirname, '../../game/assets/default');

// ---------------------------------------------------------------- palette
const P = {
  // Zuzu (bee): warm lemon yellow, clearly lighter/cooler than the gold-orange coins
  bee: '#ffd84a', beeShade: '#f2b632', beeLine: '#7a4a12', beeHi: '#fff6c2',
  stripe: '#6b3f22', stripeLine: '#4a2a14',
  eye: '#2a1a12', cheek: '#ff8f7f', mouth: '#a8372c', tongue: '#ff8a8a',
  twig: '#c98d52', twigShade: '#a66d38', twigLine: '#5e3a1a', knob: '#f2c27a',
  wing: '#d4f0ff', wingLine: '#4f8fb8',
  // Bongo (monkey)
  fur: '#c27b3f', furShade: '#9c5c2b', furLine: '#5a3216',
  cream: '#ffe4c0', creamShade: '#f0c792', creamLine: '#8a5426',
  nose: '#5a3216', blush: '#ff9d86',
  basket: '#deaa5e', basketShade: '#b98340', basketLine: '#6b4720',
  // leaves (hat, drum, chips, badges)
  leaf: '#6cc24a', leafShade: '#4fa236', leafLine: '#24541a', leafLight: '#a6e27f', leafPale: '#d6f5ae',
  // log drum
  log: '#5e9a42', logShade: '#457a30', logLine: '#20451a', logHi: '#86bf5e', lash: '#8a6a3a', lashLine: '#4a3518',
  // coins: deeper gold-orange with dark-amber outline (distinct from Zuzu's lemon yellow)
  cRim: '#e8901a', cFace: '#f8ac22', cShade: '#c86a10', cLight: '#ffd56a', cLine: '#7a3a06',
  sRim: '#f2733c', sFace: '#ff9c5a', sShade: '#d4512a', sLight: '#ffd0a0', sLine: '#8a2c14', sSun: '#ffd23c',
  // honey jar
  glass: '#fff1d2', honey: '#f5a21e', honeyShade: '#d27a10', jarLine: '#7a3a06', cloth: '#ffd84a',
  // gravity badges
  feather: '#ffffff', featherShade: '#d9e4f2', featherLine: '#4d5f7c',
  pebble: '#a3acb6', pebbleShade: '#7f8893', pebbleLine: '#3c434c',
  skinHand: '#fff0d8', skinHandLine: '#7a5434',
};

// ---------------------------------------------------------------- helpers
const f = (n) => +n.toFixed(2);
const svg = (w, h, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n${body}\n</svg>\n`;
const ell = (cx, cy, rx, ry) =>
  `M${f(cx - rx)} ${f(cy)}A${rx} ${ry} 0 1 0 ${f(cx + rx)} ${f(cy)}A${rx} ${ry} 0 1 0 ${f(cx - rx)} ${f(cy)}Z`;
const circ = (cx, cy, r) => ell(cx, cy, r, r);
const rect = (x, y, w, h) => `M${x} ${y}L${x + w} ${y}L${x + w} ${y + h}L${x} ${y + h}Z`;
let _id = 0;
// filled shape: clip, base fill, inner art, cel shade (evenodd crescent), highlight, outline
function shape(d, fill, lineC, opt = {}) {
  const sw = opt.sw ?? 3;
  let s = '';
  if (opt.shade || opt.hi || opt.inner) {
    const id = `${opt.pfx || 'c'}${++_id}`;
    s += `<clipPath id="${id}"><path d="${d}"/></clipPath>`;
    s += `<path d="${d}" fill="${fill}"/>`;
    s += `<g clip-path="url(#${id})">`;
    if (opt.inner) s += opt.inner;
    if (opt.shade) s += `<path d="${opt.shade}" fill="${opt.shadeFill}" fill-rule="evenodd" opacity="${opt.shadeOp ?? 1}"/>`;
    if (opt.hi) s += `<path d="${opt.hi}" fill="${opt.hiFill || '#fff'}" opacity="${opt.hiOp ?? 0.6}"/>`;
    s += `</g>`;
    s += `<path d="${d}" fill="none" stroke="${lineC}" stroke-width="${sw}" stroke-linejoin="round"/>`;
  } else {
    s += `<path d="${d}" fill="${fill}" stroke="${lineC}" stroke-width="${sw}" stroke-linejoin="round"/>`;
  }
  return s;
}
// crescent shade: everything in the big box except an ellipse shifted up-left
const crescent = (cx, cy, rx, ry, dx, dy) => `${rect(-50, -50, 400, 400)} ${ell(cx + dx, cy + dy, rx, ry)}`;
// thick rounded limb with outline (stroke trick)
function limb(d, w, fill, lineC, sw = 3) {
  return `<path d="${d}" fill="none" stroke="${lineC}" stroke-width="${w + sw * 2}" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="${d}" fill="none" stroke="${fill}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
}
const line = (d, c, w, extra = '') =>
  `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
function sparkle(cx, cy, r, fill = '#fff', stroke = null, sw = 1.5) {
  const k = r * 0.22;
  const d = `M${cx} ${cy - r}Q${cx + k} ${cy - k} ${cx + r} ${cy}Q${cx + k} ${cy + k} ${cx} ${cy + r}Q${cx - k} ${cy + k} ${cx - r} ${cy}Q${cx - k} ${cy - k} ${cx} ${cy - r}Z`;
  return `<path d="${d}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"` : ''}/>`;
}
// leaf shape from base (x,y) pointing at angle a (deg), length L, half-width W
function leafPath(x, y, a, L, W) {
  const r = (a * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  const pt = (u, v) => [x + u * c - v * s, y + u * s + v * c];
  const [tx, ty] = pt(L, 0), [a1x, a1y] = pt(L * 0.45, -W), [a2x, a2y] = pt(L * 0.45, W);
  return `M${f(x)} ${f(y)}Q${f(a1x)} ${f(a1y)} ${f(tx)} ${f(ty)}Q${f(a2x)} ${f(a2y)} ${f(x)} ${f(y)}Z`;
}
function leaf(x, y, a, L, W, sw = 2.5, col = P.leaf, lineC = P.leafLine) {
  const r = (a * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  const half = `M${f(x)} ${f(y)}L${f(x + c * L)} ${f(y + s * L)}L${f(x + c * L + s * 40)} ${f(y + s * L - c * 40)}L${f(x + s * 40)} ${f(y - c * 40)}Z`;
  return shape(leafPath(x, y, a, L, W), col, lineC, { sw, hi: half, hiFill: '#fff', hiOp: 0.18 }) +
    line(`M${f(x + c * L * 0.08)} ${f(y + s * L * 0.08)}L${f(x + c * L * 0.78)} ${f(y + s * L * 0.78)}`, lineC, sw * 0.6, ' opacity="0.55"');
}
// fuzzy ellipse: small outward scallops all round (reads as "fluffy")
function fuzzEll(cx, cy, rx, ry, n = 30, amp = 2.4) {
  let d = '';
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = cx + rx * Math.cos(a), y = cy + ry * Math.sin(a);
    if (i === 0) { d += `M${f(x)} ${f(y)}`; continue; }
    const m = a - Math.PI / n;
    const qx = cx + (rx + amp) * Math.cos(m), qy = cy + (ry + amp) * Math.sin(m);
    d += `Q${f(qx)} ${f(qy)} ${f(x)} ${f(y)}`;
  }
  return d + 'Z';
}

// ================================================================= ZUZU (bee)
// viewBox 0 0 120 120. Body centre (60,64); wing hinge on the body (66,40); faces LEFT.
// Body geometry (body, stripes, legs) is shared by all 4 frames.
const Z = { cx: 60, cy: 64, rx: 36, ry: 33, hinge: [66, 40] };
const Z_TIP = { idle: [14, 70], tap: [18, 98], happy: [14, 44], sleepy: [26, 113] };
const Z_GRIP = { idle: [33, 84], tap: [38, 86], happy: [27, 71], sleepy: [38, 94] };

function zuzuBody() {
  const d = fuzzEll(Z.cx, Z.cy, Z.rx, Z.ry);
  // two soft chocolate stripes wrapping round the back half (body is seen from the left-front)
  const st = `<path d="M62 20Q76 64 62 108L76 108Q90 64 76 20Z" fill="${P.stripe}"/>` +
    `<path d="M84 22Q95 64 84 106L92 106Q103 64 92 22Z" fill="${P.stripe}"/>`;
  return shape(d, P.bee, P.beeLine, {
    sw: 3, pfx: 'zb', inner: st,
    shade: crescent(Z.cx, Z.cy, Z.rx, Z.ry, -7, -8), shadeFill: '#a8560a', shadeOp: 0.24,
    hi: ell(41, 41, 10, 6.5), hiFill: P.beeHi, hiOp: 0.75,
  });
}
function zuzuLegs() {
  let s = '';
  for (const [x0, x1] of [[50, 47], [66, 66]]) {
    s += limb(`M${x0} 92L${x1} 102`, 4.5, P.stripe, P.stripeLine, 2);
    s += `<path d="${ell(x1 - 1, 103.5, 4.2, 2.6)}" fill="${P.stripe}" stroke="${P.stripeLine}" stroke-width="2"/>`;
  }
  return s;
}
function antenna(x0, y0, cx, cy, x1, y1, curl) {
  // stalk + a little curl + ball tip
  let s = line(`M${x0} ${y0}Q${cx} ${cy} ${x1} ${y1}`, P.stripeLine, 4.6) + line(`M${x0} ${y0}Q${cx} ${cy} ${x1} ${y1}`, P.stripe, 2.2);
  if (curl) s += line(curl, P.stripeLine, 4.6) + line(curl, P.stripe, 2.2);
  s += `<path d="${circ(x1, y1, 4.6)}" fill="${P.stripe}" stroke="${P.stripeLine}" stroke-width="2"/>`;
  s += `<path d="${circ(x1 - 1.4, y1 - 1.5, 1.4)}" fill="#fff" opacity="0.75"/>`;
  return s;
}
function zuzuAntennae(droop) {
  // stalk ends in a little curl round the ball tip (curly antennae)
  if (droop) return antenna(46, 36, 34, 26, 24, 36, 'M27 33Q22 28 18 31') + antenna(55, 33, 48, 20, 37, 26, 'M40 23Q36 18 31 21');
  return antenna(46, 36, 38, 22, 29, 15, 'M31 18Q24 18 24 12') + antenna(55, 33, 54, 18, 47, 10, 'M49 13Q45 7 49 4');
}
// twig drumstick from grip to tip, with a round knob and a tiny leaf
function twig(gx, gy, tx, ty) {
  const L = Math.hypot(tx - gx, ty - gy), c = (tx - gx) / L, s = (ty - gy) / L;
  const bx = gx - c * 5, by = gy - s * 5;
  let o = limb(`M${f(bx)} ${f(by)}L${f(tx)} ${f(ty)}`, 3.6, P.twig, P.twigLine, 1.8);
  o += line(`M${f(bx + s * 1)} ${f(by - c * -1)}L${f(tx + s * 1)} ${f(ty - c * -1)}`, P.twigShade, 1.1, ' opacity="0.8"');
  const mx = gx + c * L * 0.45, my = gy + s * L * 0.45;
  o += leaf(mx, my, (Math.atan2(s, c) * 180) / Math.PI - 55, 8, 3, 1.4);
  o += `<path d="${circ(tx, ty, 4.4)}" fill="${P.knob}" stroke="${P.twigLine}" stroke-width="1.8"/>`;
  o += `<path d="${circ(tx - 1.3, ty - 1.4, 1.3)}" fill="#fff" opacity="0.8"/>`;
  return o;
}
function zuzuArm(frame) {
  const [gx, gy] = Z_GRIP[frame], [tx, ty] = Z_TIP[frame];
  const sh = [44, 83];
  const mid = [(sh[0] + gx) / 2 + 1, (sh[1] + gy) / 2 + 3];
  let s = twig(gx, gy, tx, ty);
  s += limb(`M${sh[0]} ${sh[1]}Q${f(mid[0])} ${f(mid[1])} ${gx} ${gy}`, 4.2, P.stripe, P.stripeLine, 1.8);
  s += `<path d="${circ(gx, gy, 4.3)}" fill="${P.bee}" stroke="${P.beeLine}" stroke-width="2"/>`;
  return s;
}
function eye(cx, cy, rx, ry, big = 1) {
  return `<path d="${ell(cx, cy, rx, ry)}" fill="${P.eye}"/>` +
    `<path d="${circ(cx + rx * 0.3, cy - ry * 0.38, 2.5 * big)}" fill="#fff"/>` +
    `<path d="${circ(cx - rx * 0.35, cy + ry * 0.4, 1.2 * big)}" fill="#fff" opacity="0.9"/>`;
}
function zuzuFace(frame) {
  let s = '';
  const cheeks = `<path d="${ell(28.5, 69, 3.6, 2.6)}" fill="${P.cheek}" opacity="0.75"/><path d="${ell(59, 69, 5, 3.2)}" fill="${P.cheek}" opacity="0.75"/>`;
  if (frame === 'idle') {
    s += eye(35, 58, 5, 7.5) + eye(50, 58, 6.5, 8.5) + cheeks;
    s += line('M38 70Q43 75 48 70', P.beeLine, 2.4);
  } else if (frame === 'tap') {
    s += eye(35, 57, 5.4, 8.2, 1.1) + eye(50, 57, 7, 9.2, 1.1) + cheeks;
    s += line('M30 46Q34 43 38 45', P.beeLine, 2) + line('M45 45Q50 42 55 45', P.beeLine, 2);
    s += `<path d="M37 69Q43 69 49 69Q48 77 43 77Q38 77 37 69Z" fill="${P.mouth}" stroke="${P.beeLine}" stroke-width="2" stroke-linejoin="round"/>`;
    s += `<path d="M39.5 74Q43 71.5 46.5 74Q45 76.6 43 76.6Q41 76.6 39.5 74Z" fill="${P.tongue}"/>`;
  } else if (frame === 'happy') {
    s += line('M30 59Q35 51 40 59', P.eye, 3) + line('M44 59Q50 50 56 59', P.eye, 3.2) + cheeks;
    s += `<path d="M35 67Q43 67 51 67Q50 79 43 79Q36 79 35 67Z" fill="${P.mouth}" stroke="${P.beeLine}" stroke-width="2" stroke-linejoin="round"/>`;
    s += `<path d="M38 74.5Q43 71 48 74.5Q46.5 78.3 43 78.3Q39.5 78.3 38 74.5Z" fill="${P.tongue}"/>`;
  } else { // sleepy: droopy half-closed eyes + little yawn
    for (const [cx, rx] of [[35, 5.2], [50, 6.6]]) {
      s += `<path d="M${cx - rx} 59Q${cx} 66 ${cx + rx} 59Z" fill="${P.eye}"/>`;
      s += line(`M${cx - rx - 1} 58.5Q${cx} 61 ${cx + rx + 1} 58.5`, P.beeLine, 2.4);
      s += `<path d="${circ(cx + 1.5, 61.2, 1.1)}" fill="#fff" opacity="0.8"/>`;
    }
    s += cheeks;
    s += `<path d="${ell(43, 72, 3.6, 4.4)}" fill="${P.mouth}" stroke="${P.beeLine}" stroke-width="2"/>`;
  }
  return s;
}
function zuzuGroup(frame) {
  return zuzuAntennae(frame === 'sleepy') + zuzuLegs() + zuzuBody() + zuzuFace(frame) + zuzuArm(frame);
}
// wing: viewBox 0 0 64 48, hinge (8,40), extends up-right
function wingGroup(tint) {
  const d = 'M8 40C3 24 24 3 48 3C61 3 63 16 55 25C46 35 24 43 8 40Z';
  let s = `<path d="${d}" fill="${tint || P.wing}" fill-opacity="0.62" stroke="${P.wingLine}" stroke-width="2.6" stroke-linejoin="round" stroke-opacity="0.9"/>`;
  s += line('M10 38Q26 22 50 9', '#fff', 2.4, ' opacity="0.9"');
  s += line('M22 30Q36 26 52 21', '#fff', 1.5, ' opacity="0.6"');
  s += `<path d="${ell(42, 11, 7, 3.2)}" fill="#fff" opacity="0.65" transform="rotate(-18 42 11)"/>`;
  s += `<path d="${circ(8, 40, 3.2)}" fill="${P.wingLine}" opacity="0.8"/>`;
  return s;
}

// ================================================================= BONGO (monkey)
// viewBox 0 0 160 160. Seat line y=150 (bottom of the bum), body centre ≈ (78,92), faces RIGHT.
// Toss frame: open hand at (132,30) = the toss point (GEOM.launch).
const B = { torso: [74, 120, 30, 30], head: [88, 66, 29], hand: [132, 30] };
function bongoTail() {
  const d = 'M50 138C28 144 12 126 20 108C26 94 42 98 39 109C37 116 29 114 30 107';
  return limb(d, 7, P.fur, P.furLine, 2.6);
}
function bongoEars() {
  let s = '';
  s += shape(circ(119, 55, 9), P.fur, P.furLine, { sw: 2.6 }) + `<path d="${circ(120, 55, 5)}" fill="${P.creamShade}"/>`;
  s += shape(circ(60, 64, 13), P.fur, P.furLine, { sw: 3 }) + `<path d="${circ(59, 65, 7.5)}" fill="${P.creamShade}"/>`;
  return s;
}
function bongoTorso() {
  const [cx, cy, rx, ry] = B.torso;
  return shape(ell(cx, cy, rx, ry), P.fur, P.furLine, {
    pfx: 'bt', inner: `<path d="${ell(84, 124, 18, 21)}" fill="${P.cream}"/>`,
    shade: crescent(cx, cy, rx, ry, 6, -7), shadeFill: '#5a2a08', shadeOp: 0.22,
  });
}
function bongoLegs() {
  let s = '';
  // back leg (slightly darker), then front leg: thigh forward over the branch, foot dangling
  s += limb('M80 138Q96 134 104 140L106 152', 12, P.furShade, P.furLine, 2.6);
  s += shape(ell(108, 154, 8, 4.6), P.creamShade, P.furLine, { sw: 2.4 });
  s += limb('M88 142Q106 140 114 144L117 151', 13, P.fur, P.furLine, 2.6);
  s += shape(ell(120, 153, 8.5, 5), P.cream, P.furLine, { sw: 2.4 });
  return s;
}
function bongoHead() {
  const [cx, cy, r] = B.head;
  let s = shape(circ(cx, cy, r), P.fur, P.furLine, {
    pfx: 'bh', shade: crescent(cx, cy, r, r, 5, -6), shadeFill: '#5a2a08', shadeOp: 0.2,
    hi: ell(76, 46, 8, 4.5), hiOp: 0.3,
  });
  // cream face mask = union of two eye lobes and a muzzle (outline pass, then fill pass)
  const parts = [circ(84, 62, 11.5), circ(102, 61, 10.5), ell(99, 79, 17, 12)];
  for (const d of parts) s += `<path d="${d}" fill="${P.creamLine}" stroke="${P.creamLine}" stroke-width="5"/>`;
  for (const d of parts) s += `<path d="${d}" fill="${P.cream}"/>`;
  s += `<path d="${ell(97, 84, 12, 5)}" fill="${P.creamShade}" opacity="0.6"/>`;
  // nose
  s += `<path d="${ell(101, 73.5, 1.8, 1.4)}" fill="${P.nose}"/><path d="${ell(107, 73, 1.6, 1.3)}" fill="${P.nose}"/>`;
  // blush
  s += `<path d="${ell(80, 77, 4.2, 2.6)}" fill="${P.blush}" opacity="0.75"/>`;
  // leaf hat: a big leaf lying on the head + a curly stem
  s += leaf(70, 42, -18, 36, 10, 2.6);
  s += line('M70 42Q64 36 67 32Q70 29 72 32', P.leafLine, 2.2);
  return s;
}
function bongoFace(frame) {
  let s = '';
  if (frame === 'idle') {
    s += eye(84, 62, 5.6, 7) + eye(101, 61, 4.8, 6.4);
    s += line('M92 82Q100 88 108 81', P.furLine, 2.4);
  } else { // toss: "hup!" wide eyes, raised brows, round open mouth
    s += eye(84, 61, 6, 7.6, 1.1) + eye(101, 60, 5.2, 7, 1.1);
    s += line('M78 49Q84 45 90 48', P.furLine, 2.2) + line('M96 47Q101 44 106 47', P.furLine, 2.2);
    s += `<path d="${ell(101, 83, 5, 5.6)}" fill="${P.mouth}" stroke="${P.furLine}" stroke-width="2"/>`;
    s += `<path d="M97.5 86Q101 83.5 104.5 86Q103 88.6 101 88.6Q99 88.6 97.5 86Z" fill="${P.tongue}"/>`;
  }
  return s;
}
function coinMini(cx, cy, rx, ry) {
  return `<path d="${ell(cx, cy, rx, ry)}" fill="${P.cFace}" stroke="${P.cLine}" stroke-width="2"/>` +
    `<path d="${ell(cx - rx * 0.25, cy - ry * 0.3, rx * 0.35, ry * 0.3)}" fill="${P.cLight}"/>`;
}
function bongoBasket() {
  let s = coinMini(98, 116, 7, 5) + coinMini(112, 114, 7.5, 5.5) + coinMini(121, 118, 6, 4.5);
  const body = 'M86 119L128 119Q126 147 107 147Q88 147 86 119Z';
  let weave = '';
  for (let x = 80; x < 140; x += 7) weave += line(`M${x} 118L${x + 6} 150`, P.basketShade, 1.6);
  for (let y = 126; y < 150; y += 7) weave += line(`M80 ${y}Q107 ${y + 3} 134 ${y}`, P.basketLine, 1.2, ' opacity="0.45"');
  s += shape(body, P.basket, P.basketLine, { pfx: 'bk', inner: weave, shade: crescent(107, 133, 21, 14, -6, -4), shadeFill: '#5a3000', shadeOp: 0.2 });
  s += shape(ell(107, 119.5, 22, 4.5), P.basketShade, P.basketLine, { sw: 2.6 });
  return s;
}
function hand(x, y, r = 5.5) {
  return shape(circ(x, y, r), P.cream, P.furLine, { sw: 2.4 });
}
function openHand(x, y) {
  // open palm with splayed fingers pointing up-right
  let s = '';
  const fingers = [[-55, 8], [-25, 9], [5, 8.5], [35, 7]];
  for (const [a, L] of fingers) {
    const r = (a * Math.PI) / 180;
    s += limb(`M${x} ${y}L${f(x + Math.cos(r) * L)} ${f(y + Math.sin(r) * L)}`, 3.6, P.cream, P.furLine, 2);
  }
  s += limb(`M${x} ${y}L${x - 8} ${y - 3}`, 3.6, P.cream, P.furLine, 2);
  s += `<path d="${circ(x, y, 6)}" fill="${P.cream}" stroke="${P.furLine}" stroke-width="2.2"/>`;
  return s + `<path d="${circ(x, y, 3.5)}" fill="${P.creamShade}"/>`;
}
function bongoArms(frame, layer) {
  // layer 'back' = drawn before torso; 'front' = after the basket
  let s = '';
  if (frame === 'idle') {
    if (layer === 'front') {
      s += limb('M96 102Q122 104 126 118', 8, P.fur, P.furLine, 2.6) + hand(126, 119);
      s += limb('M72 106Q80 124 98 114', 8.5, P.fur, P.furLine, 2.6);
      s += `<g transform="translate(101 106)">${coinMini(0, 0, 6.5, 6.5)}</g>` + hand(97, 113, 6);
    }
  } else {
    if (layer === 'back') s += limb('M96 100Q128 82 132 30', 8, P.fur, P.furLine, 2.6);
    if (layer === 'front') {
      s += limb('M72 106Q84 128 110 121', 8.5, P.fur, P.furLine, 2.6) + hand(110, 121, 6);
      s += openHand(B.hand[0], B.hand[1]);
      s += line('M138 20Q144 15 148 16', '#fff', 2.2, ' opacity="0.9"') + line('M142 30Q148 28 152 30', '#fff', 2.2, ' opacity="0.9"');
    }
  }
  return s;
}
function bongoGroup(frame) {
  return bongoTail() + bongoArms(frame, 'back') + bongoTorso() + bongoLegs() + bongoEars() + bongoHead() +
    bongoFace(frame) + bongoBasket() + bongoArms(frame, 'front');
}

// ================================================================= COINS (viewBox 0 0 64 64, centre 32,32)
function coinGroup(c, emblem) {
  let s = shape(circ(32, 32, 28), c.rim, c.line, { sw: 3.2, pfx: 'cr', shade: crescent(32, 32, 28, 28, -4, -5), shadeFill: c.shade, shadeOp: 0.9 });
  s += shape(circ(32, 32, 20), c.face, c.shade, { sw: 2.4, pfx: 'cf', shade: crescent(32, 32, 20, 20, 3, 3), shadeFill: c.light, shadeOp: 0.85 });
  s += emblem;
  // big highlight + sparkle
  s += `<path d="M12 26Q14 12 28 8Q18 14 16 27Z" fill="#fff" opacity="0.8"/>`;
  s += sparkle(48, 15, 5, '#fff');
  return s;
}
const COIN = { rim: P.cRim, face: P.cFace, shade: P.cShade, light: P.cLight, line: P.cLine };
function coinLeaf() {
  // embossed leaf: dark lower edge offset, light upper edge, then the leaf
  const d = leafPath(21, 42, -45, 30, 8);
  return `<path d="${d}" fill="${P.cShade}" transform="translate(1.2 1.4)"/>` +
    `<path d="${d}" fill="${P.cLight}" transform="translate(-1 -1)"/>` +
    `<path d="${d}" fill="${P.cRim}"/>` + line('M23 40L39 24', P.cShade, 1.8) +
    line('M28 35L26 30M33 30L31 25M31 33L36 33M35 28L40 28', P.cShade, 1.3, ' opacity="0.8"');
}
const SUN = { rim: P.sRim, face: P.sFace, shade: P.sShade, light: P.sLight, line: P.sLine };
function sunEmblem() {
  let rays = '';
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2, b = 0.22;
    const p = (r, t) => `${f(32 + r * Math.cos(t))} ${f(32 + r * Math.sin(t))}`;
    rays += `<path d="M${p(10, a - b)}L${p(17, a)}L${p(10, a + b)}Z" fill="${P.sSun}" stroke="${P.sShade}" stroke-width="1.2" stroke-linejoin="round"/>`;
  }
  let s = rays + `<path d="${circ(32, 32, 10.5)}" fill="${P.sSun}" stroke="${P.sShade}" stroke-width="1.6"/>`;
  s += `<path d="${ell(28.5, 30.5, 1.3, 1.8)}" fill="${P.sLine}"/><path d="${ell(35.5, 30.5, 1.3, 1.8)}" fill="${P.sLine}"/>`;
  s += line('M27.5 35Q32 39 36.5 35', P.sLine, 1.6);
  s += `<path d="${ell(26, 34, 1.8, 1.1)}" fill="${P.sRim}" opacity="0.7"/><path d="${ell(38, 34, 1.8, 1.1)}" fill="${P.sRim}" opacity="0.7"/>`;
  return s;
}

// ================================================================= LEAF DRUM (viewBox 0 0 160 96)
// Skin ellipse centre (80,28) rx 66 ry 18; log body down to y≈92.
function padGroup() {
  let s = '';
  // log body
  const body = 'M14 28L14 80A66 13 0 0 0 146 80L146 28Z';
  let bark = '';
  for (const x of [28, 46, 66, 92, 114, 132]) bark += line(`M${x} 40Q${x + 2} 62 ${x - 1} 90`, P.logShade, 2.2, ' opacity="0.8"');
  bark += `<path d="M14 50L146 50L146 58L14 58Z" fill="${P.logHi}" opacity="0.35"/>`;
  s += shape(body, P.log, P.logLine, { pfx: 'pl', inner: bark, shade: `${rect(-10, -10, 200, 200)} ${ell(66, 60, 70, 60)}`, shadeFill: '#0a2a08', shadeOp: 0.28 });
  // the leaf: oversized, tip poking out right, stem left, hanging just over the rim
  const leafD = 'M8 30Q8 6 80 8Q138 8 158 22Q144 32 146 34Q130 48 80 48Q20 48 8 30Z';
  s += shape(leafD, P.leafShade, P.leafLine, { sw: 3, pfx: 'pk' });
  s += line('M8 30Q2 34 3 40', P.leafLine, 3);
  // skin ellipse (the playing surface) with a light centre so a coin reads on it
  s += `<path d="${ell(80, 28, 66, 18)}" fill="${P.leaf}" stroke="${P.leafLine}" stroke-width="2" stroke-opacity="0.6"/>`;
  s += `<path d="${ell(80, 28, 50, 13)}" fill="${P.leafLight}"/>`;
  s += `<path d="${ell(80, 28, 30, 8)}" fill="${P.leafPale}"/>`;
  s += line('M18 30Q80 22 152 24', P.leafShade, 1.8, ' opacity="0.7"');
  for (const x of [40, 64, 96, 122]) s += line(`M${x} 27Q${x + 8} 20 ${x + 14} 15M${x} 27Q${x + 8} 34 ${x + 12} 40`, P.leafShade, 1.2, ' opacity="0.45"');
  s += `<path d="${ell(58, 20, 14, 3.2)}" fill="#fff" opacity="0.45"/>`;
  // vine lashing round the top of the log
  s += limb('M14 52Q80 66 146 52', 4, P.lash, P.lashLine, 1.6);
  for (const [x0, x1] of [[22, 34], [52, 62], [98, 108], [126, 138]]) s += limb(`M${x0} 42L${x1} 56`, 2.6, P.lash, P.lashLine, 1.2);
  s += leaf(140, 54, 30, 14, 4.5, 1.6) + leaf(22, 56, 150, 12, 4, 1.6);
  return s;
}
function padGlowGroup() {
  return `<defs><radialGradient id="pg" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#fff7a0" stop-opacity="0.95"/>` +
    `<stop offset="0.55" stop-color="#ffe55a" stop-opacity="0.6"/><stop offset="1" stop-color="#ffd23c" stop-opacity="0"/></radialGradient></defs>` +
    `<path d="${ell(80, 28, 78, 27)}" fill="url(#pg)"/>` +
    `<path d="${ell(80, 28, 64, 17)}" fill="none" stroke="#fff6a0" stroke-width="4" stroke-opacity="0.8"/>`;
}

// ================================================================= HUD + chips
function jarGroup() {
  let s = '';
  const body = 'M17 24Q9 30 11 44Q13 59 32 59Q51 59 53 44Q55 30 47 24Z';
  const honey = `<path d="M5 34Q20 30 32 34Q44 38 60 33L60 64L5 64Z" fill="${P.honey}"/>` +
    `<path d="M5 50Q30 62 60 48L60 64L5 64Z" fill="${P.honeyShade}" opacity="0.6"/>`;
  s += shape(body, P.glass, P.jarLine, { sw: 3, pfx: 'jb', inner: honey, hi: 'M15 33Q14 44 19 52Q16 44 18 33Z', hiOp: 0.85 });
  // lid cloth + bee-stripe ribbon
  s += shape('M13 14Q14 5 32 5Q50 5 51 14Q52 20 46 20L18 20Q12 20 13 14Z', P.cloth, P.beeLine, {
    sw: 2.6, pfx: 'jl', inner: `<path d="M24 0L30 0L28 24L22 24Z" fill="${P.stripe}"/><path d="M38 0L44 0L42 24L36 24Z" fill="${P.stripe}"/>`,
  });
  s += shape('M16 19L48 19L48 26L16 26Z', P.cloth, P.beeLine, {
    sw: 2.4, pfx: 'jr', inner: `<path d="M21 15L27 15L27 30L21 30Z" fill="${P.stripe}"/><path d="M33 15L39 15L39 30L33 30Z" fill="${P.stripe}"/>`,
  });
  s += sparkle(42, 40, 3.5, '#fff');
  return s;
}
function featherGroup() {
  const vane = 'M10 42Q8 22 26 10Q36 4 42 5Q44 12 38 22L33 22L36 25Q30 34 20 38L18 34L17 39Q13 42 10 42Z';
  let s = shape(vane, P.feather, P.featherLine, { sw: 2.6, pfx: 'fv', shade: 'M10 42Q30 34 42 5L60 60L0 60Z', shadeFill: P.featherShade });
  s += line('M7 46Q20 28 41 6', P.featherLine, 2.2);
  return s;
}
function leafBadgeGroup() {
  return leaf(9, 39, -45, 46, 17, 3) + line('M9 39Q4 44 4 46', P.leafLine, 3);
}
function pebbleGroup() {
  let s = shape(ell(24, 27, 21, 15), P.pebble, P.pebbleLine, {
    sw: 3, pfx: 'pb', shade: crescent(24, 27, 21, 15, -3, -4), shadeFill: P.pebbleShade, hi: ell(16, 19, 7, 3.2), hiOp: 0.65,
  });
  for (const [x, y, r] of [[29, 31, 1.3], [34, 25, 1], [20, 33, 1.1]]) s += `<path d="${circ(x, y, r)}" fill="${P.pebbleShade}"/>`;
  return s;
}
function tapChipGroup() {
  let s = shape('M14 4L50 4Q60 4 60 14L60 50Q60 60 50 60L14 60Q4 60 4 50L4 14Q4 4 14 4Z', P.leaf, P.leafLine, {
    sw: 3, pfx: 'tc', shade: 'M0 44Q32 52 64 44L64 64L0 64Z', shadeFill: P.leafShade, hi: 'M10 12Q12 8 18 8L46 8Q50 8 52 11Z', hiOp: 0.45,
  });
  // ripple under the finger tip
  s += line('M22 52Q32 58 42 52', '#fff', 2.4, ' opacity="0.85"') + line('M26 47Q32 50 38 47', '#fff', 2, ' opacity="0.7"');
  // pointing hand seen from the side: index finger points down, three curled fingers, thumb across
  s += limb('M27 24L27 43', 7.5, P.skinHand, P.skinHandLine, 2.2);
  s += shape('M21 26Q19 14 25 9Q31 5 38 8L44 12Q47 16 45 21Q47 26 43 29Q44 34 38 35L28 35Q21 34 21 26Z', P.skinHand, P.skinHandLine, { sw: 2.2 });
  s += line('M45 21Q40 22 36 21M43 29Q39 29 35 28', P.skinHandLine, 1.6, ' opacity="0.75"');
  s += shape(ell(30, 17, 7, 3.6), P.skinHand, P.skinHandLine, { sw: 1.8 });
  s += `<path d="${ell(27, 41.5, 2.3, 1.6)}" fill="#ffd0c0"/>`;
  return s;
}

// ================================================================= APP ICON (256)
function iconSVG() {
  let s = `<path d="M0 0L256 0L256 256L0 256Z" fill="#2f7d3a"/>`;
  let inner = `<path d="M0 0L256 0L256 256L0 256Z" fill="#cfeea4"/>`;
  inner += `<path d="${circ(128, 70, 90)}" fill="#e9f9c8"/>`;
  // jungle leaves round the edge
  inner += leaf(-6, 60, -10, 70, 20, 3, '#5aa83f', '#2a5e22') + leaf(-4, 120, 15, 60, 16, 3, '#4b9a37', '#2a5e22');
  inner += leaf(262, 40, 170, 70, 18, 3, '#5aa83f', '#2a5e22') + leaf(262, 92, 195, 50, 14, 3, '#4b9a37', '#2a5e22');
  inner += `<path d="M-10 214Q128 196 270 214L270 270L-10 270Z" fill="#8a5a34"/>`;
  // drum
  const pk = 1.15, px = 124, py = 198;
  inner += `<g transform="translate(${f(px - 80 * pk)} ${f(py - 28 * pk)}) scale(${pk})">${padGroup()}</g>`;
  inner += `<g transform="translate(${f(px - 80 * pk)} ${f(py - 28 * pk)}) scale(${pk})" opacity="0.8">${padGlowGroup()}</g>`;
  // coin arc (dotted) and coin
  inner += line('M20 132Q36 44 70 100', '#fff', 6, ' stroke-dasharray="1 12" opacity="0.95"');
  inner += `<g transform="translate(44 84) scale(0.92)">${coinGroup(COIN, coinLeaf())}</g>`;
  // Zuzu tapping: stick tip (18,98) lands on the drum skin
  const zk = 1.3, zx = 98 - 18 * zk, zy = 194 - 98 * zk;
  const hx = zx + Z.hinge[0] * zk, hy = zy + Z.hinge[1] * zk;
  inner += `<g transform="translate(${f(hx - 8 * zk)} ${f(hy - 40 * zk)}) scale(${zk}) rotate(-14 8 40)">${wingGroup('#a9d2ee')}</g>`;
  inner += `<g transform="translate(${f(zx)} ${f(zy)}) scale(${zk})">${zuzuGroup('tap')}</g>`;
  inner += `<g transform="translate(${f(hx - 8 * zk)} ${f(hy - 40 * zk)}) scale(${zk}) rotate(8 8 40)">${wingGroup()}</g>`;
  inner += sparkle(34, 172, 8, '#fff') + sparkle(150, 52, 6, '#fff');
  s += `<clipPath id="badge"><path d="${circ(128, 128, 118)}"/></clipPath><g clip-path="url(#badge)">${inner}</g>`;
  s += `<path d="${circ(128, 128, 120)}" fill="none" stroke="#1d5326" stroke-width="8"/>`;
  return svg(256, 256, s);
}

// ================================================================= WRITE
const files = {
  'zuzu_idle.svg': svg(120, 120, zuzuGroup('idle')),
  'zuzu_tap.svg': svg(120, 120, zuzuGroup('tap')),
  'zuzu_happy.svg': svg(120, 120, zuzuGroup('happy')),
  'zuzu_sleepy.svg': svg(120, 120, zuzuGroup('sleepy')),
  'zuzu_wing.svg': svg(64, 48, wingGroup()),
  'bongo_idle.svg': svg(160, 160, bongoGroup('idle')),
  'bongo_toss.svg': svg(160, 160, bongoGroup('toss')),
  'coin.svg': svg(64, 64, coinGroup(COIN, coinLeaf())),
  'coin_sun.svg': svg(64, 64, coinGroup(SUN, sunEmblem())),
  'pad.svg': svg(160, 96, padGroup()),
  'pad_glow.svg': svg(160, 96, padGlowGroup()),
  'jar.svg': svg(64, 64, jarGroup()),
  'grav_floaty.svg': svg(48, 48, featherGroup()),
  'grav_normal.svg': svg(48, 48, leafBadgeGroup()),
  'grav_heavy.svg': svg(48, 48, pebbleGroup()),
  'tap_chip.svg': svg(64, 64, tapChipGroup()),
  'icon.svg': iconSVG(),
};
if (require.main === module) {
  fs.mkdirSync(OUT, { recursive: true });
  for (const [name, txt] of Object.entries(files)) {
    if (/<text|<script|<image|href=|@import|font|<filter|NaN|undefined/i.test(txt)) throw new Error('forbidden content in ' + name);
    fs.writeFileSync(path.join(OUT, name), txt);
  }
  console.log('wrote', Object.keys(files).length, 'files to', OUT);
}
module.exports = { files, P, Z, B, Z_TIP };
