#!/usr/bin/env node
// Character & item art generator for Bloop's Reef Reel.
// 100% original hand-written SVG (no tracing, no known characters or brands).
// Bloop's four frames are built from the same hull parts, so the body geometry is
// identical; only the face, propeller angle, crane arm and small extras change.
// Usage: node tools/art-characters/gen.js   (writes into game/assets/default/)
'use strict';
const fs = require('fs');
const path = require('path');

const OUT = path.resolve(__dirname, '../../game/assets/default');

// ---------------------------------------------------------------- palette
const P = {
  // Bloop (sunny yellow hull, teal porthole, coral propeller + fins)
  hull: '#ffd23f', hullShade: '#f3b21f', hullHi: '#fff3b0', hullLine: '#a26a0c', hullBand: '#f6c22c',
  glass: '#6fd3cf', glassShade: '#45b3b4', glassLine: '#1d6c74', glassHi: '#d9fbf8',
  ring: '#fff3d4', ringShade: '#efd39a', ringLine: '#a26a0c',
  coral: '#ff6f61', coralShade: '#e84c43', coralHi: '#ffc0b5', coralLine: '#a52f2b',
  metal: '#d5dee8', metalShade: '#aab8c8', metalLine: '#4f5f73',
  iris: '#1e3556', eyeLine: '#1d6c74', mouth: '#9c2f45', tongue: '#ff8b9d', blush: '#ff9fb0',
  lineRed: '#e33b4c', lineRedDark: '#8e1a28',
  sugar: '#fff6e2', // cream rim around shells
  // shells
  pink: '#ff92b8', pinkShade: '#ec6d99', pinkHi: '#ffd3e3', pinkLine: '#a8345f',
  mint: '#86e6c0', mintShade: '#55c99c', mintHi: '#d4fbe9', mintLine: '#257a5a',
  purple: '#b583ee', purpleShade: '#8f5ad6', purpleHi: '#e7d6ff', purpleLine: '#4f2a8f',
  gold: '#ffd02e', goldShade: '#f2a516', goldHi: '#fff4b0', goldLine: '#8f5a08',
  lip: '#fff0e4', lipShade: '#f3c9b4',
  bub: '#e6fbff',
  // pufferfish
  puf: '#ffbd4a', pufShade: '#f39a2b', pufHi: '#fff0c4', pufLine: '#a4561a', pufBelly: '#ffe6a6', pufSpot: '#e98a2a',
  // deco fish
  tang: '#4f9cf0', tangShade: '#3478d0', tangLine: '#1d4c95', tangBelly: '#bfe4ff',
  teal: '#2fb7b0', tealLine: '#16635f', fishW: '#f6fffd',
  // basket
  straw: '#d9c27a', strawShade: '#b99d52', strawLine: '#6e5a22', strawHi: '#f3e3a8',
  // Inky
  ink: '#bb9df2', inkShade: '#9a7be0', inkHi: '#ece3ff', inkLine: '#5a3f9c', inkCheek: '#ff9cc8', sucker: '#f6dcf2',
  capW: '#ffffff', capBand: '#3fb6c0', capLine: '#4a5f7a',
};

// ---------------------------------------------------------------- helpers
const f = (n) => +(+n).toFixed(2);
const svg = (w, h, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n${body}\n</svg>\n`;
const ell = (cx, cy, rx, ry) =>
  `M${f(cx - rx)} ${f(cy)}A${rx} ${ry} 0 1 0 ${f(cx + rx)} ${f(cy)}A${rx} ${ry} 0 1 0 ${f(cx - rx)} ${f(cy)}Z`;
const circ = (cx, cy, r) => ell(cx, cy, r, r);
const poly = (pts) => 'M' + pts.map((p) => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z';
let _id = 0;
let PFX = 'a';
const nid = () => `${PFX}${++_id}`;
// filled shape (one or several paths = union) with clipped cel shade/inner details + highlight, outline drawn
// UNDER the fill at double width so overlapping parts merge into one clean silhouette.
function shape(d, fill, lineC, opt = {}) {
  const ds = Array.isArray(d) ? d : [d];
  const sw = opt.sw ?? 3;
  let s = '';
  if (sw) for (const p of ds) s += `<path d="${p}" fill="none" stroke="${lineC}" stroke-width="${sw * 2}" stroke-linejoin="round"/>`;
  for (const p of ds) s += `<path d="${p}" fill="${fill}"${opt.op ? ` opacity="${opt.op}"` : ''}/>`;
  if (opt.shade || opt.hi || opt.inner) {
    const id = nid();
    s += `<clipPath id="${id}">${ds.map((p) => `<path d="${p}"/>`).join('')}</clipPath><g clip-path="url(#${id})">`;
    if (opt.shade) s += `<path d="${opt.shade}" fill="${opt.shadeFill}"/>`;
    if (opt.inner) s += opt.inner;
    if (opt.hi) s += `<path d="${opt.hi}" fill="#fff" opacity="${opt.hiOp ?? 0.55}"/>`;
    s += `</g>`;
  }
  return s;
}
function limb(d, w, fill, lineC, sw = 3) {
  return `<path d="${d}" fill="none" stroke="${lineC}" stroke-width="${w + sw * 2}" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="${d}" fill="none" stroke="${fill}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
}
const line = (d, c, w, extra = '') =>
  `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
function sparkle(cx, cy, r, fill = '#fff', stroke = null, sw = 1.5) {
  const k = r * 0.22;
  const d = `M${f(cx)} ${f(cy - r)}Q${f(cx + k)} ${f(cy - k)} ${f(cx + r)} ${f(cy)}Q${f(cx + k)} ${f(cy + k)} ${f(cx)} ${f(cy + r)}Q${f(cx - k)} ${f(cy + k)} ${f(cx - r)} ${f(cy)}Q${f(cx - k)} ${f(cy - k)} ${f(cx)} ${f(cy - r)}Z`;
  return `<path d="${d}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"` : ''}/>`;
}
function starPts(cx, cy, ro, ri, n = 5, rot = -90) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? ri : ro;
    const a = ((rot + (i * 180) / n) * Math.PI) / 180;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return pts;
}
function softPoly(pts, k = 0.2) {
  const mid = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  let d = '';
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], prev = pts[(i - 1 + pts.length) % pts.length], next = pts[(i + 1) % pts.length];
    const a = mid(p, prev, k), b = mid(p, next, k);
    d += (i ? 'L' : 'M') + f(a[0]) + ' ' + f(a[1]) + 'Q' + f(p[0]) + ' ' + f(p[1]) + ' ' + f(b[0]) + ' ' + f(b[1]);
  }
  return d + 'Z';
}
// tapered filled path along a cubic bezier (w0 at start, w1 at end)
function taper(p0, p1, p2, p3, w0, w1, n = 24) {
  const L = [], R = [];
  const pt = (t) => {
    const u = 1 - t;
    return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]];
  };
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = pt(Math.max(0, t - 0.01)), b = pt(Math.min(1, t + 0.01)), c = pt(t);
    let dx = b[0] - a[0], dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const w = (w0 + (w1 - w0) * t) / 2;
    L.push([c[0] - dy * w, c[1] + dx * w]); R.push([c[0] + dy * w, c[1] - dx * w]);
  }
  return 'M' + L.map((p) => f(p[0]) + ' ' + f(p[1])).join('L') + 'L' + R.reverse().map((p) => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z';
}
const rot = (p, c, deg) => {
  const a = (deg * Math.PI) / 180, x = p[0] - c[0], y = p[1] - c[1];
  return [c[0] + x * Math.cos(a) - y * Math.sin(a), c[1] + x * Math.sin(a) + y * Math.cos(a)];
};
// white sugar rim + coloured outline (flakes must pop on light AND dark water)
const rimmed = (d, lineC, sw = 2.4, rimW = 4.5) =>
  `<path d="${d}" fill="none" stroke="${P.sugar}" stroke-width="${sw + rimW}" stroke-linejoin="round" stroke-linecap="round"/>` +
  `<path d="${d}" fill="none" stroke="${lineC}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/>`;
function lerp(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }

function at(cx, cy, r, deg) { const a = (deg * Math.PI) / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }
const P2 = (p) => `${f(p[0])} ${f(p[1])}`;
const inner = (s) => s.replace(/<\/?svg[^>]*>/g, '');
const dot = (x, y, r, c, op = 1) => `<path d="${circ(x, y, r)}" fill="${c}"${op < 1 ? ` opacity="${op}"` : ''}/>`;
// cream halo under a set of paths (shells must pop on light AND dark water)
const halo = (ds, w = 10) => ds.map((d) => `<path d="${d}" fill="${P.sugar}" stroke="${P.sugar}" stroke-width="${w}" stroke-linejoin="round"/>`).join('');

// ================================================================= BLOOP
// viewBox 0 0 160 160. Skids line y=150 (outer edge of the runner outline). Body centre (72,98).
const BODY_C = [72, 98];
const TIPS = { idle: [150, 22], reel: [146, 14], happy: [150, 22], oops: [150, 22] };
const HULL = ell(72, 98, 52, 40);
const ARM_BASE = [104, 64];
const PORT = [94, 96];

function propeller(angle, blur) {
  let s = limb('M12 98L26 98', 6, P.metal, P.metalLine, 2.6);
  if (blur) s += `<path d="${ell(11, 98, 5, 19)}" fill="${P.coralHi}" opacity="0.5"/>`;
  for (const dir of [-1, 1]) {
    s += `<g transform="rotate(${angle} 12 98)">` + shape(ell(11, 98 + dir * 9.5, 4.4, 9.2), P.coral, P.coralLine, {
      sw: 2.6, shade: ell(14, 98 + dir * 11, 3, 9), shadeFill: P.coralShade, hi: ell(9.4, 98 + dir * 8, 1.4, 4), hiOp: 0.7,
    }) + '</g>';
  }
  s += shape(circ(12, 98, 4.6), P.coralShade, P.coralLine, { sw: 2.4, hi: circ(11, 96.6, 1.5), hiOp: 0.8 });
  return s;
}
function backFins() {
  const top = 'M50 66Q38 49 25 51Q18 53 22 60Q26 70 36 80Z';
  const bot = 'M44 128Q34 141 24 139Q18 137 21 131Q25 123 33 116Z';
  return shape(top, P.coral, P.coralLine, { shade: 'M20 62Q34 66 50 60L50 90L20 90Z', shadeFill: P.coralShade, hi: ell(28, 55, 4, 1.6), hiOp: 0.7 }) +
    shape(bot, P.coral, P.coralLine, { shade: 'M18 134Q32 134 46 126L46 150L18 150Z', shadeFill: P.coralShade });
}
function sideFin() {
  const d = 'M64 112Q52 104 41 108Q36 113 42 118Q53 123 64 118Z';
  return shape(d, P.coral, P.coralLine, { sw: 2.6, shade: 'M36 116Q50 120 66 115L66 130L36 130Z', shadeFill: P.coralShade, inner: line('M44 111.5L58 113M44 116L58 116', P.coralLine, 1.2, ' opacity="0.5"') });
}
function periscope() {
  let s = limb('M61 54V34Q61 29 66 29H70', 5.4, P.metal, P.metalLine, 2.6);
  s += shape('M66 23H79Q82 23 82 26V32Q82 35 79 35H66Q63 35 63 32V26Q63 23 66 23Z', P.metal, P.metalLine, {
    sw: 2.6, shade: 'M60 31H86V40H60Z', shadeFill: P.metalShade, hi: 'M66 25H76V26.6H66Z', hiOp: 0.9,
  });
  s += shape(ell(82.4, 29, 2.4, 4), P.glass, P.glassLine, { sw: 1.6, hi: circ(82, 27.4, 1), hiOp: 0.9 });
  return s;
}
function tower() {
  const d = 'M50 76V59Q50 50 59 50H71Q80 50 80 59V76Z';
  let s = shape(d, P.hull, P.hullLine, { shade: 'M72 48H84V80H72Z', shadeFill: P.hullShade, hi: 'M54 55Q55 52.6 58 52.6H62V55H54Z', hiOp: 0.7 });
  s += shape(circ(65, 61, 3.6), P.glass, P.glassLine, { sw: 1.8, hi: circ(64, 60, 1.1), hiOp: 0.9 });
  return s;
}
function skids() {
  let s = limb('M54 130L49 143', 5, P.metal, P.metalLine, 2.6) + limb('M92 130L97 143', 5, P.metal, P.metalLine, 2.6);
  const run = 'M34 141.5H106Q112 141.5 115 136Q118.5 138.5 117 143Q114.5 147 107 147H34Q30.5 147 30.5 144.25Q30.5 141.5 34 141.5Z';
  s += shape(run, P.metal, P.metalLine, { sw: 3, shade: 'M26 145H122V152H26Z', shadeFill: P.metalShade, hi: 'M35 142.6H104V143.8H35Z', hiOp: 0.9 });
  return s;
}
function hull() {
  let band = `<path d="M37 40H46V160H37Z" fill="${P.hullShade}" opacity="0.55"/>` + line('M37 40V160', P.hullLine, 1.2, ' opacity="0.4"');
  for (let y = 66; y <= 132; y += 9.5) band += dot(41.5, y, 1.7, P.hullLine, 0.55) + dot(41.1, y - 0.5, 0.7, P.hullHi);
  return shape(HULL, P.hull, P.hullLine, {
    shade: 'M10 112Q72 152 132 100L132 150L10 150Z', shadeFill: P.hullShade, inner: band,
    hi: 'M36 74Q46 62 62 60Q66 61 63 64Q50 67 40 78Q36 79 36 74Z', hiOp: 0.75,
  });
}
function crane(tip, moving) {
  const c = [tip[0] - 5, tip[1]];
  const mid = lerp(ARM_BASE, c, 0.45);
  let s = limb(`M88 72L${P2(mid)}`, 3.6, P.metal, P.metalLine, 2.2);
  s += limb(`M${P2(ARM_BASE)}L${P2(c)}`, 7.5, P.metal, P.metalLine, 2.6);
  const ang = Math.atan2(c[1] - ARM_BASE[1], c[0] - ARM_BASE[0]);
  const nx = Math.sin(ang), ny = -Math.cos(ang); // normal pointing up-left
  s += line(`M${P2([ARM_BASE[0] + nx * 1.8 + 6 * Math.cos(ang), ARM_BASE[1] + ny * 1.8 + 6 * Math.sin(ang)])}L${P2([c[0] + nx * 1.8 - 5 * Math.cos(ang), c[1] + ny * 1.8 - 5 * Math.sin(ang)])}`, '#fff', 1.4, ' opacity="0.85"');
  // winch drum (red line wound on it)
  let wraps = '';
  for (let y = ARM_BASE[1] - 8; y <= ARM_BASE[1] + 8; y += 2.6) wraps += line(`M${ARM_BASE[0] - 10} ${f(y)}L${ARM_BASE[0] + 10} ${f(y + 1.2)}`, P.lineRedDark, 1, ' opacity="0.6"');
  s += shape(circ(ARM_BASE[0], ARM_BASE[1], 9), P.lineRed, P.metalLine, { sw: 2.6, inner: wraps + `<path d="${circ(ARM_BASE[0] + 3, ARM_BASE[1] + 3, 9)}" fill="${P.lineRedDark}" opacity="0.25"/>`, hi: ell(ARM_BASE[0] - 3.4, ARM_BASE[1] - 4, 2.6, 1.4), hiOp: 0.7 });
  s += shape(circ(ARM_BASE[0], ARM_BASE[1], 3.6), P.metal, P.metalLine, { sw: 1.6 });
  // pulley at the tip; the line leaves its right edge = the tip
  s += shape(circ(c[0], c[1], 5), P.metal, P.metalLine, { sw: 2.4, shade: circ(c[0] + 2, c[1] + 2, 5), shadeFill: P.metalShade, hi: circ(c[0] - 1.8, c[1] - 1.8, 1.4), hiOp: 0.9 });
  s += dot(c[0], c[1], 1.4, P.metalLine);
  // the line: drum top -> along the arm -> over the pulley -> tip
  const top = [ARM_BASE[0] + nx * 9, ARM_BASE[1] + ny * 9], ptop = [c[0] + nx * 5, c[1] + ny * 5];
  s += line(`M${P2(top)}L${P2(ptop)}A5 5 0 0 1 ${P2(tip)}`, P.lineRed, 1.6);
  if (moving) {
    const [x, y] = ARM_BASE;
    s += line(`M${x - 15} ${y - 2}A15 15 0 0 1 ${x - 4} ${y - 15}`, P.glassLine, 2.2, ' opacity="0.7"');
    s += line(`M${x + 15} ${y + 3}A15 15 0 0 1 ${x + 5} ${y + 14.5}`, P.glassLine, 2.2, ' opacity="0.7"');
    s += line(`M${x - 19} ${y + 2}A19 19 0 0 1 ${x - 13} ${y - 13}`, P.glassLine, 1.5, ' opacity="0.5"');
  }
  return s;
}
function eyeOpen(cx, cy, rx, ry, lx, ly, pr = 0.64) {
  return shape(ell(cx, cy, rx, ry), '#fff', P.eyeLine, {
    sw: 1.5, inner: `<path d="${ell(cx + lx, cy + ly, rx * pr, ry * pr * 1.06)}" fill="${P.iris}"/>`,
  }) + dot(cx + lx - rx * 0.24, cy + ly - ry * 0.3, Math.max(1, rx * 0.26), '#fff');
}
function face(mode) {
  const [L, R] = [[88, 92], [102.5, 91]];
  let s = '';
  const cheeks = `<path d="${ell(83.6, 101.5, 3.2, 1.9)}" fill="${P.blush}" opacity="0.85"/><path d="${ell(107.6, 100.5, 3, 1.9)}" fill="${P.blush}" opacity="0.85"/>`;
  if (mode === 'happy') {
    s += line(`M${L[0] - 4.6} ${L[1] + 1.4}Q${L[0]} ${L[1] - 6} ${L[0] + 4.6} ${L[1] + 1.4}`, P.iris, 2.4);
    s += line(`M${R[0] - 4.4} ${R[1] + 1.4}Q${R[0]} ${R[1] - 6} ${R[0] + 4.4} ${R[1] + 1.4}`, P.iris, 2.4);
    s += cheeks;
    s += shape('M88.6 99.6Q96 101 104.6 99Q104 108.4 96.6 108.6Q89.6 108.4 88.6 99.6Z', P.mouth, P.mouth, { sw: 0.8, inner: `<path d="${ell(97, 108.4, 4.6, 3)}" fill="${P.tongue}"/>` });
  } else if (mode === 'oops') {
    s += eyeOpen(L[0], L[1] - 0.6, 5.8, 7, 0, 0, 0.42) + eyeOpen(R[0], R[1] - 0.6, 5.6, 6.8, 0, 0, 0.42);
    s += line('M83 83.2Q87.4 80.4 92 82.4', P.glassLine, 1.6) + line('M98 81.8Q102.6 79.6 107 82.4', P.glassLine, 1.6);
    s += cheeks;
    s += shape(ell(96, 104.2, 2.8, 3.4), P.mouth, P.mouth, { sw: 0.8, inner: `<path d="${ell(96, 106.2, 2, 1.4)}" fill="${P.tongue}"/>` });
  } else if (mode === 'reel') {
    s += eyeOpen(L[0], L[1], 5, 6.3, 1.5, 1.6) + eyeOpen(R[0], R[1], 4.8, 6.1, 1.5, 1.6);
    s += line('M83.6 85Q88 83.6 92.4 85.6', P.glassLine, 1.6) + line('M98.2 85Q102.8 83.4 107 84.2', P.glassLine, 1.6);
    s += cheeks;
    s += `<path d="${ell(102, 104, 2.1, 1.8)}" fill="${P.tongue}" stroke="${P.mouth}" stroke-width="1"/>`;
    s += line('M89.6 101.6Q96 106.6 103.6 101.2', P.mouth, 1.9);
  } else {
    s += eyeOpen(L[0], L[1], 5, 6.3, 1.2, 0.6) + eyeOpen(R[0], R[1], 4.8, 6.1, 1.2, 0.6);
    s += cheeks;
    s += line('M89.8 101.8Q96 107 102.8 101.4', P.mouth, 1.9);
  }
  return s;
}
function porthole(mode) {
  const [x, y] = PORT;
  let s = shape(circ(x, y, 25.5), P.ring, P.ringLine, { shade: 'M64 104Q94 132 124 98L124 124L64 124Z', shadeFill: P.ringShade, hi: 'M74 88Q78 76 90 73Q92 74.5 90 76Q81 79 77 89Q74 90 74 88Z', hiOp: 0.8 });
  for (let i = 0; i < 8; i++) { const p = at(x, y, 22.6, i * 45 + 22.5); s += dot(p[0], p[1], 1.4, P.ringLine, 0.6); }
  s += shape(circ(x, y, 19.4), P.glass, P.glassLine, { sw: 2.2, shade: 'M70 104Q94 122 120 98L120 122L70 122Z', shadeFill: P.glassShade });
  s += face(mode);
  s += line('M79.4 96.4Q78.6 85 87.6 79.6', P.glassHi, 2.4, ' opacity="0.9"') + dot(91.6, 79.4, 1.2, P.glassHi, 0.9);
  return s;
}
function bubbleDot(x, y, r) {
  return `<path d="${circ(x, y, r)}" fill="${P.bub}" fill-opacity="0.45" stroke="${P.glassLine}" stroke-width="1.4" stroke-opacity="0.7"/>` + dot(x - r * 0.35, y - r * 0.35, r * 0.3, '#fff');
}
function bloop(mode) {
  _id = 0; PFX = 'b' + mode[0];
  const tip = TIPS[mode];
  const prop = { idle: 0, reel: 28, happy: -22, oops: 40 }[mode];
  let s = propeller(prop, mode === 'reel');
  s += backFins() + periscope() + tower() + skids() + hull();
  s += crane(tip, mode === 'reel');
  s += porthole(mode);
  if (mode === 'happy') s += bubbleDot(90, 18.6, 4) + bubbleDot(97, 8, 3);
  return svg(160, 160, s);
}

// ================================================================= shells
function scallop(o) {
  const { cx, hy, R, n, bump, fill, shadeC, hiC, lineC } = o;
  const a0 = o.a0 ?? 200, a1 = o.a1 ?? 340;
  const b = []; for (let i = 0; i <= n; i++) b.push(a0 + (i * (a1 - a0)) / n);
  let fan = `M${f(cx - 2.5)} ${hy}L${P2(at(cx, hy, R, b[0]))}`;
  for (let i = 0; i < n; i++) fan += `Q${P2(at(cx, hy, R + bump * 2, (b[i] + b[i + 1]) / 2))} ${P2(at(cx, hy, R, b[i + 1]))}`;
  fan += `L${f(cx + 2.5)} ${hy}Z`;
  const hinge = `M${cx - 11} ${hy - 4}H${cx + 11}L${cx + 8} ${hy + 5}Q${cx} ${hy + 8.5} ${cx - 8} ${hy + 5}Z`;
  let ribs = '';
  for (let i = 0; i < n; i++) if (i % 2) ribs += `<path d="${poly([[cx, hy], at(cx, hy, R + bump * 3, b[i]), at(cx, hy, R + bump * 3, b[i + 1])])}" fill="${shadeC}" opacity="0.55"/>`;
  for (let i = 1; i < n; i++) ribs += line(`M${cx} ${hy}L${P2(at(cx, hy, R + 1, b[i]))}`, lineC, 1.3, ' opacity="0.45"');
  for (let i = 0; i < n; i++) { const p = at(cx, hy, R - 3, (b[i] + b[i + 1]) / 2); ribs += dot(p[0], p[1], 1.3, hiC, 0.9); }
  ribs += `<path d="${circ(cx, hy, R * 0.42)}" fill="${shadeC}" opacity="0.8"/>`;
  let s = halo([fan, hinge], o.halo ?? 9);
  s += shape(hinge, shadeC, lineC, { sw: 2.4 });
  s += shape(fan, fill, lineC, { sw: 2.4, inner: ribs, hi: o.hi, hiOp: 0.8 });
  return s;
}
function shellPink() {
  _id = 0; PFX = 'sp';
  return svg(64, 64, scallop({ cx: 32, hy: 45, R: 25, n: 7, bump: 2.4, fill: P.pink, shadeC: P.pinkShade, hiC: P.pinkHi, lineC: P.pinkLine, hi: ell(23, 27, 5, 2.4) }));
}
function shellGold() {
  _id = 0; PFX = 'sg';
  let s = `<path d="${circ(32, 33, 30)}" fill="${P.goldHi}" opacity="0.3"/>`;
  s += scallop({ cx: 32, hy: 46, R: 26, n: 9, bump: 2, fill: P.gold, shadeC: P.goldShade, hiC: P.goldHi, lineC: P.goldLine, hi: ell(22, 27, 5.4, 2.6) });
  s += shape(circ(32, 46, 4.2), '#fffaf0', P.goldLine, { sw: 1.6, hi: circ(30.8, 44.8, 1.3), hiOp: 1 });
  s += sparkle(48, 22, 5.2, '#fff', P.goldShade, 1) + sparkle(14, 14, 3.8, '#fff', P.goldShade, 0.9) + sparkle(55, 46, 3, '#fff', P.goldShade, 0.8) + sparkle(30, 26, 2.6, '#fff');
  return svg(64, 64, s);
}
function shellMint() {
  _id = 0; PFX = 'sm';
  const body = circ(30, 32, 21);
  const lipD = ell(46, 47, 9, 7.4);
  let sp = '';
  for (let i = 0; i <= 70; i++) {
    const t = (i / 70) * 3.3 * Math.PI, r = 2 + t * 1.62, a = t + 2.2;
    sp += (i ? 'L' : 'M') + f(30 + r * Math.cos(a)) + ' ' + f(32 + r * Math.sin(a));
  }
  let s = halo([body, lipD]);
  s += shape(body, P.mint, P.mintLine, {
    sw: 2.4, shade: `M-10 -10H80V80H-10Z${circ(26, 27, 21)}" fill-rule="evenodd`, shadeFill: P.mintShade,
    inner: line(sp, P.mintLine, 2.4) + `<g transform="translate(-0.9 -0.9)">${line(sp, P.mintHi, 1, ' opacity="0.8"')}</g>`,
    hi: ell(20, 19.5, 5.2, 2.6), hiOp: 0.85,
  });
  s += shape(lipD, P.lip, P.mintLine, { sw: 2.2, inner: `<path d="${ell(47.4, 48.4, 5.2, 4)}" fill="${P.lipShade}"/>`, hi: ell(43, 43.6, 2.6, 1.2), hiOp: 1 });
  return svg(64, 64, s);
}
function shellPurple() {
  _id = 0; PFX = 'su';
  const body = softPoly([[32, 4], [37, 13], [41.5, 25], [45.5, 38], [46, 50], [41, 58.5], [32, 60.5], [23, 58.5], [18.5, 50], [19, 38], [22.5, 25], [27, 13]], 0.35);
  const ap = ell(37.4, 47.6, 4.8, 9.2);
  let sut = '';
  for (const y of [13, 22, 32, 43]) sut += line(`M12 ${y + 2}Q32 ${y + 6} 52 ${y - 2.5}`, P.purpleLine, 1.6, ' opacity="0.75"') + line(`M12 ${y + 3.6}Q32 ${y + 7.6} 52 ${y - 0.9}`, P.purpleHi, 1, ' opacity="0.55"');
  for (const [x, y] of [[29, 19], [34, 28], [27, 38], [37, 39], [30, 50]]) sut += dot(x, y, 1.2, P.purpleHi, 0.85);
  let s = halo([body, ap]);
  s += shape(body, P.purple, P.purpleLine, { sw: 2.4, shade: 'M33 0H64V64H33Z', shadeFill: P.purpleShade, inner: sut, hi: ell(25.6, 33, 1.8, 8), hiOp: 0.85 });
  s += shape(ap, P.lip, P.purpleLine, { sw: 2, inner: `<path d="${ell(38.6, 49, 2.4, 6.4)}" fill="#f2c6e2"/>` });
  return svg(64, 64, `<g transform="rotate(28 32 32)">${s}</g>`);
}

function bubble() {
  _id = 0; PFX = 'bu';
  let s = `<path d="${circ(48, 48, 43)}" fill="${P.bub}" opacity="0.16"/>`;
  s += `<path d="${circ(48, 48, 43)}" fill="none" stroke="#ffffff" stroke-width="2.4" opacity="0.75"/>`;
  s += `<path d="${circ(48, 48, 41)}" fill="none" stroke="#9fe7f5" stroke-width="1.2" opacity="0.5"/>`;
  s += line('M18 38Q22 22 38 14', '#fff', 5, ' opacity="0.85"');
  s += `<path d="${ell(24, 22, 3.2, 2.2)}" fill="#fff" opacity="0.9" transform="rotate(-40 24 22)"/>`;
  s += line('M76 66Q72 76 62 82', '#fff', 2.4, ' opacity="0.5"');
  for (const [x, y, r] of [[70, 20, 2.4], [78, 28, 1.6], [64, 14, 1.3], [22, 70, 1.8], [30, 78, 1.2]]) s += `<path d="${circ(x, y, r)}" fill="none" stroke="#fff" stroke-width="1" opacity="0.8"/>`;
  return svg(96, 96, s);
}

// ================================================================= hook (float + claw)
function hook() {
  _id = 0; PFX = 'h';
  let s = '';
  // claw: stem, hub, three open fingers; hit centre (16,32) between them
  s += limb('M16 14V23', 2.6, P.metal, P.metalLine, 1.4);
  s += limb('M16 25L16 37Q16 40 18.4 40.6', 2.4, P.metalShade, P.metalLine, 1.3);
  s += limb('M14.6 24.6Q6.6 27.6 6.4 35.4Q6.4 40.6 10.6 42.6', 2.8, P.metal, P.metalLine, 1.4);
  s += limb('M17.4 24.6Q25.4 27.6 25.6 35.4Q25.6 40.6 21.4 42.6', 2.8, P.metal, P.metalLine, 1.4);
  s += line('M6.9 32Q7.6 28.2 11 26.4', '#fff', 0.9, ' opacity="0.9"');
  s += shape(circ(16, 23.6, 3.4), P.metal, P.metalLine, { sw: 1.4, hi: circ(15, 22.6, 1), hiOp: 1 });
  // eyelet: the line attaches at (16,2)
  s += `<path d="${circ(16, 2.4, 1.3)}" fill="none" stroke="${P.metalLine}" stroke-width="1.2"/>`;
  // red-and-white float y 2..16
  s += shape(circ(16, 9.6, 6.2), '#ffffff', '#8e1a28', {
    sw: 1.5, inner: `<path d="M0 0H32V9.6H0Z" fill="${P.lineRed}"/><path d="M8 13Q16 18 24 13V18H8Z" fill="#dbe7f2"/>` + line('M9.4 9.6H22.6', '#8e1a28', 1, ' opacity="0.7"'),
    hi: ell(13.4, 6.4, 2, 1.2), hiOp: 0.95,
  });
  return svg(32, 48, s);
}

// ================================================================= basket
function basket() {
  _id = 0; PFX = 'k';
  let s = '';
  const peek = (fn, x, y, k, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${k}) translate(-32 -32)">${inner(fn())}</g>`;
  s += peek(shellPurple, 46, 25, 0.42, 14) + peek(shellMint, 20, 26, 0.42, -8) + peek(shellPink, 33, 21, 0.46, 0);
  _id = 0; PFX = 'k';
  const body = 'M8.5 37H55.5L51 55.4Q50 59.4 46 59.4H18Q14 59.4 13 55.4Z';
  let weave = '';
  for (const y of [43, 49, 55]) weave += line(`M4 ${y}H60`, P.strawLine, 1.2, ' opacity="0.5"');
  for (let r = 0; r < 4; r++) for (let x = 8 + (r % 2) * 5; x < 58; x += 10) weave += line(`M${x} ${37 + r * 6}V${43 + r * 6}`, P.strawLine, 1.2, ' opacity="0.45"') + line(`M${x + 1.6} ${38 + r * 6}V${42 + r * 6}`, P.strawHi, 1, ' opacity="0.7"');
  s += shape(body, P.straw, P.strawLine, { sw: 2.6, shade: 'M38 30H64V64H38Z', shadeFill: P.strawShade, inner: weave });
  const rim = 'M6.5 33Q4.5 33 4.5 35.5V37Q4.5 40 7 40H57Q59.5 40 59.5 37V35.5Q59.5 33 57.5 33Z';
  let tw = '';
  for (let x = 7; x < 60; x += 4) tw += line(`M${x} 33.6L${x + 3} 39.4`, P.strawLine, 1.1, ' opacity="0.55"');
  s += shape(rim, P.strawHi, P.strawLine, { sw: 2.4, inner: tw, shade: 'M0 37.6H64V42H0Z', shadeFill: P.straw });
  s += `<path d="M24 41Q26 48 22 54" fill="none" stroke="#5fae6a" stroke-width="2.2" stroke-linecap="round"/>`; // sea-grass strand tucked in
  return svg(64, 64, s);
}

// ================================================================= pufferfish
function pufferBody(s0 = '') { return s0; }
function puffer() {
  _id = 0; PFX = 'p';
  let s = '';
  s += shape('M25 40Q14 27 6 26Q2.6 27 4.6 31.6Q8.6 40 4.6 48.4Q2.6 53 6 54Q14 53 25 40Z', P.pufShade, P.pufLine, { sw: 2.6, inner: line('M8 31L18 39M8 49L18 41M6 40H18', P.pufLine, 1.2, ' opacity="0.45"') });
  s += shape('M43 18Q49 6 58 9Q61 12 57 18Z', P.pufShade, P.pufLine, { sw: 2.4 });
  s += shape('M58 60Q63 70 54 70Q50 66 52 60Z', P.pufShade, P.pufLine, { sw: 2.2 });
  let spots = '';
  for (const [x, y, r] of [[34, 27, 2.2], [44, 21, 2], [55, 22, 1.8], [31, 37, 1.8], [41, 31, 1.6], [64, 19.5, 1.5], [27, 46, 1.6], [50, 29, 1.4]]) spots += dot(x, y, r, P.pufSpot, 0.6);
  s += shape(ell(50, 40, 29, 24), P.puf, P.pufLine, {
    shade: 'M14 46Q50 70 86 42L86 70L14 70Z', shadeFill: P.pufShade,
    inner: `<path d="${ell(55, 54, 21, 9)}" fill="${P.pufBelly}"/>` + spots + line('M44 58Q55 61 66 57', P.pufLine, 1, ' opacity="0.3"'),
    hi: ell(38, 24, 9, 3.6), hiOp: 0.6,
  });
  // pectoral fin
  s += shape('M49 44.6Q42 40 38.4 45Q39.6 50.4 49 49.6Z', '#ffd98a', P.pufLine, { sw: 2, inner: line('M38 44L48 46M40 48.6L48 48', P.pufLine, 1, ' opacity="0.5"') });
  // heavy-lidded grumpy eye
  s += shape(ell(64, 36, 7.6, 8), '#fff', P.pufLine, {
    sw: 1.8, inner: `<path d="${ell(66, 38.6, 3.8, 4.4)}" fill="#3d2414"/>` + dot(64.8, 37.4, 1.2, '#fff') +
      `<path d="M50 35Q64 30.4 78 35V20H50Z" fill="${P.pufShade}"/>` + line('M55 35.2Q64 31.2 73 35.2', P.pufLine, 2),
  });
  s += line('M56.5 25.6Q64 24.4 71.4 27.6', P.pufLine, 2.2);
  // pouty lips at the front
  s += shape('M77 42.6Q83.4 39.4 85 43.4Q86.2 47.6 79.6 48.6Q76.6 46 77 42.6Z', '#ff8476', '#a7392f', { sw: 1.5, hi: ell(81.4, 42.4, 1.6, 0.8), hiOp: 0.9 });
  s += line('M79 45.6L84.6 45.2', '#a7392f', 1);
  s += `<path d="${ell(69, 47, 4, 2.4)}" fill="${P.blush}" opacity="0.75"/>`;
  return svg(96, 80, s);
}
function pufferPuffed() {
  _id = 0; PFX = 'pp';
  let s = '';
  // soft rounded nubs (not spikes)
  for (let i = 0; i < 18; i++) {
    const a = i * 20 + 6, p = at(48, 48, 32.4, a);
    s += `<path d="${circ(p[0], p[1], 4.4)}" fill="${P.pufShade}" stroke="${P.pufLine}" stroke-width="2.2"/>`;
  }
  s += shape('M19 48Q9 39 5 41Q3.6 48 5 55Q9 57 19 48Z', P.pufShade, P.pufLine, { sw: 2.2 });
  let spots = '';
  for (const [x, y, r] of [[32, 28, 2.2], [44, 22, 2], [58, 22, 1.8], [26, 40, 1.8], [38, 34, 1.6], [70, 26, 1.6], [26, 56, 1.6], [50, 30, 1.3]]) spots += dot(x, y, r, P.pufSpot, 0.6);
  s += shape(circ(48, 48, 32), P.puf, P.pufLine, {
    shade: 'M8 56Q48 88 90 54L90 92L8 92Z', shadeFill: P.pufShade,
    inner: `<path d="${ell(54, 68, 24, 11)}" fill="${P.pufBelly}"/>` + spots,
    hi: ell(35, 27, 10, 5), hiOp: 0.6,
  });
  // tiny flapping fin
  s += shape('M42 58Q34 56 32.4 61.6Q35.6 66 43 63Z', '#ffd98a', P.pufLine, { sw: 2 });
  // squeezed eyes >  <
  s += line('M53 36L61 40.4L53 44.6', P.pufLine, 2.8);
  s += line('M80 35.6L72 40.2L79.6 44.6', P.pufLine, 2.8);
  // big puffed cheeks + tiny pursed "o"
  s += `<path d="${ell(56, 52, 6.4, 4)}" fill="${P.blush}" opacity="0.8"/><path d="${ell(81.6, 51.4, 4.4, 3.4)}" fill="${P.blush}" opacity="0.8"/>`;
  s += shape(ell(70, 55.4, 3.8, 3.4), '#ff8476', '#a7392f', { sw: 1.5, inner: `<path d="${ell(70, 55.8, 1.6, 1.4)}" fill="#a7392f"/>` });
  // little "pff" puffs
  for (const [x, y, r] of [[12, 18, 3.4], [6.6, 11, 2.2], [86, 11, 3], [91.4, 5, 1.8]]) s += `<path d="${circ(x, y, r)}" fill="#ffffff" fill-opacity="0.75" stroke="${P.pufLine}" stroke-width="1.2" stroke-opacity="0.5"/>`;
  return svg(96, 96, s);
}

// ================================================================= deco fish
function fishA() {
  _id = 0; PFX = 'fa';
  const body = 'M17 24Q19 6 42 6Q63 7 70 21Q71.4 24.4 70 28Q63 42 42 42Q19 42 17 24Z';
  let s = shape('M21 24Q11 10 4 11Q1.6 12 2.6 15Q7 24 2.6 33Q1.6 36 4 37Q11 38 21 24Z', P.tangShade, P.tangLine, { sw: 2.4, inner: line('M6 15L15 24L6 33', P.tangBelly, 1.2, ' opacity="0.6"') });
  s += shape('M32 8Q40 0 52 3Q55 6 51 9Z', P.tangShade, P.tangLine, { sw: 2.2 });
  s += shape('M36 40Q42 47 50 45Q51 42 48 40Z', P.tangShade, P.tangLine, { sw: 2.2 });
  s += shape(body, P.tang, P.tangLine, {
    sw: 2.4, shade: 'M10 30Q40 46 80 26L80 48L10 48Z', shadeFill: P.tangShade,
    inner: `<path d="${ell(48, 34, 18, 6.6)}" fill="${P.tangBelly}"/>` + dot(30, 18, 1.6, P.tangBelly, 0.7) + dot(36, 26, 1.3, P.tangBelly, 0.7) + dot(26, 28, 1.2, P.tangBelly, 0.7),
    hi: 'M24 18Q30 10 44 10L44 13Q32 14 26 20Z', hiOp: 0.7,
  });
  s += shape('M44 22Q38 18 35 23Q38 28 44 26Z', P.tangShade, P.tangLine, { sw: 1.8 });
  s += shape(ell(58, 20, 4.8, 5.4), '#fff', P.tangLine, { sw: 1.4 }) + `<path d="${ell(59.4, 21, 2.9, 3.5)}" fill="#14284a"/>` + dot(58.4, 19.4, 1.1, '#fff');
  s += line('M63 30Q66.4 32 69.4 29', P.tangLine, 1.6);
  s += `<path d="${ell(55, 28.6, 3, 1.7)}" fill="${P.blush}" opacity="0.75"/>`;
  return svg(80, 48, s);
}
function fishB() {
  _id = 0; PFX = 'fbb';
  const body = 'M18 24Q22 11 42 11Q62 11 70 22Q71 25 70 27Q62 37 42 37Q22 37 18 24Z';
  let stripes = '';
  for (const x of [27, 39, 51]) stripes += `<path d="M${x} 0L${x + 5.4} 0L${x + 1.6} 48L${x - 3.8} 48Z" fill="${P.teal}"/>`;
  let s = shape('M22 24Q12 14 5 14Q3 14 4 17Q8 24 4 31Q3 34 5 34Q12 34 22 24Z', P.teal, P.tealLine, { sw: 2.4, inner: line('M8 18L14 24L8 30', P.fishW, 1.4, ' opacity="0.7"') });
  s += shape('M36 12Q42 4 52 7Q54 10 50 13Z', P.teal, P.tealLine, { sw: 2 });
  s += shape(body, P.fishW, P.tealLine, { sw: 2.4, inner: stripes, shade: `M10 30Q40 44 80 28L80 46L10 46Z`, shadeFill: `${P.tealLine}" opacity="0.18`, hi: ell(38, 15.4, 8, 2.2), hiOp: 0.8 });
  s += shape(ell(60, 21, 4, 4.6), '#fff', P.tealLine, { sw: 1.4 }) + `<path d="${ell(61, 22, 2.4, 3)}" fill="#123a3a"/>` + dot(60.2, 20.6, 0.9, '#fff');
  s += line('M63 29.4Q66 31.4 69 28.6', P.tealLine, 1.6);
  s += `<path d="${ell(55.4, 27.6, 2.8, 1.6)}" fill="${P.blush}" opacity="0.75"/>`;
  return svg(80, 48, s);
}

// ================================================================= HUD spool
function spool() {
  _id = 0; PFX = 's';
  let s = '';
  let wraps = '';
  for (let y = 19; y < 47; y += 4.6) wraps += line(`M12 ${y}Q32 ${y + 2.6} 52 ${y}`, P.lineRedDark, 1.2, ' opacity="0.6"');
  s += shape('M14 18H50V46H14Z', P.lineRed, P.lineRedDark, { sw: 2.6, inner: wraps, hi: 'M18 19H24V45H18Z', hiOp: 0.35, shade: 'M42 16H54V48H42Z', shadeFill: '#c22a3c' });
  for (const y of [10, 46]) {
    s += shape(`M6 ${y + 2}Q6 ${y} 9 ${y}H55Q58 ${y} 58 ${y + 2}V${y + 6}Q58 ${y + 8} 55 ${y + 8}H9Q6 ${y + 8} 6 ${y + 6}Z`, P.metal, P.metalLine, {
      sw: 2.4, shade: `M4 ${y + 5}H60V${y + 10}H4Z`, shadeFill: P.metalShade,
      inner: [12, 22, 32, 42, 52].map((x) => dot(x, y + 3.4, 1, P.metalLine, 0.6)).join(''), hi: `M10 ${y + 1.4}H40V${y + 2.6}H10Z`, hiOp: 0.9,
    });
  }
  s += line('M50 34Q58 36 58 44Q58 52 52 56', P.lineRedDark, 4.8) + line('M50 34Q58 36 58 44Q58 52 52 56', P.lineRed, 2.6);
  s += line('M51 35Q56.4 37 56.6 43', '#ff9aa4', 1, ' opacity="0.9"');
  return svg(64, 64, s);
}

// ================================================================= INKY
function inkArm(p0, p3, dir, fill, w0 = 10, w1 = 4.6, up = false) {
  const p1 = up ? [p0[0] + dir * 8, p0[1] - 2] : [p0[0], p0[1] + 14];
  const p2 = up ? [p3[0] + dir * 2, p3[1] + 12] : [p3[0] - dir * 3, p3[1] - 10];
  const curl = up
    ? `M${P2(p3)}q${dir * 1} -4.4 ${-dir * 3} -5q${-dir * 4} 0 ${-dir * 3.6} 3.6`
    : `M${P2(p3)}q${dir * 3.6} 2.6 ${dir * 6.2} -0.6q${dir * 1.4} -3.4 ${-dir * 1.6} -4`;
  let s = limb(curl, 4.4, fill, P.inkLine, 2);
  s += shape(taper(p0, p1, p2, p3, w0 + 3, w1 + 1.4), fill, P.inkLine, { sw: 2.2 });
  return s;
}
function inky(wave) {
  _id = 0; PFX = wave ? 'iw' : 'ik';
  let s = '';
  // back arms (shaded)
  for (const [a, b, d] of [[[42, 58], [40, 85], -1], [[55, 58], [58, 85], 1]]) s += inkArm(a, b, d, P.inkShade, 9, 4.2);
  // front arms
  const front = [[[29, 52], [14, 77], -1], [[40, 58], [31, 87], -1], [[56, 58], [65, 87], 1]];
  if (!wave) front.push([[67, 52], [82, 77], 1]);
  for (const [a, b, d] of front) s += inkArm(a, b, d, P.ink);
  if (wave) s += inkArm([66, 50], [84, 18], 1, P.ink, 10, 4.6, true);
  // head
  s += shape(ell(48, 36, 27, 25), P.ink, P.inkLine, {
    shade: 'M12 46Q48 70 86 36L86 70L12 70Z', shadeFill: P.inkShade,
    inner: dot(62, 18, 1.8, P.inkHi, 0.6) + dot(68, 24, 1.3, P.inkHi, 0.6) + dot(29, 27, 1.4, P.inkHi, 0.6),
    hi: ell(35, 20, 8, 4), hiOp: 0.6,
  });
  // suckers on front-arm curls
  for (const [x, y] of [[17, 74], [32, 82], [64, 82], ...(wave ? [] : [[79, 74]])]) s += dot(x, y, 1.3, P.sucker, 0.95);
  // tiny sailor-ish cap
  s += `<g transform="rotate(16 60 14)">` + shape('M47.6 15Q48.4 4.6 60 4.4Q71.6 4.6 72.4 15Z', P.capW, P.capLine, {
    sw: 2.2, inner: `<path d="M40 11H80V15H40Z" fill="${P.capBand}"/>`, hi: ell(54, 8, 3.4, 1.4), hiOp: 0.9,
  }) + shape('M45.6 14.6H74.4Q76.2 14.6 75.6 16.6Q75 18.4 73 18.4H47Q45 18.4 44.4 16.6Q43.8 14.6 45.6 14.6Z', P.capW, P.capLine, { sw: 2, shade: 'M40 16.8H80V20H40Z', shadeFill: '#dfe7f0' }) +
    shape(circ(60, 4.4, 2.2), P.capBand, P.capLine, { sw: 1.4 }) + '</g>';
  // big shiny eyes
  for (const [cx, cy, rx, ry] of [[37.6, 39, 7.4, 9], [59, 39, 7, 8.8]]) {
    s += shape(ell(cx, cy, rx, ry), '#fff', P.inkLine, { sw: 1.8, inner: `<path d="${ell(cx + 1, cy + 1, rx * 0.7, ry * 0.74)}" fill="#2b1d4d"/>` });
    s += dot(cx - 1, cy - 2.6, 2.4, '#fff') + dot(cx + 3, cy + 3.6, 1.1, '#fff');
  }
  s += `<path d="${ell(28.6, 50.6, 5, 2.8)}" fill="${P.inkCheek}" opacity="0.85"/><path d="${ell(68.6, 50.6, 4.6, 2.8)}" fill="${P.inkCheek}" opacity="0.85"/>`;
  if (wave) {
    s += shape('M43.6 50Q48.6 51.6 54 49.6Q53.6 56.6 48.8 56.8Q44 56.6 43.6 50Z', P.mouth, P.mouth, { sw: 0.8, inner: `<path d="${ell(49, 57, 3.4, 2.4)}" fill="${P.tongue}"/>` });
    s += line('M90 10Q94.6 14 93.6 20', P.inkLine, 1.8, ' opacity="0.55"') + line('M76 9Q79.6 4.6 85 5', P.inkLine, 1.8, ' opacity="0.55"');
  } else {
    s += line('M44 50.6Q48.8 55.6 53.8 50.4', P.inkLine, 2.2);
  }
  return svg(96, 96, s);
}

// ================================================================= app icon
function icon() {
  _id = 0; PFX = 'i';
  let s = `<defs><radialGradient id="ibg" cx="0.5" cy="0.32" r="0.75"><stop offset="0" stop-color="#c9f6f2"/><stop offset="0.55" stop-color="#6fd0d6"/><stop offset="1" stop-color="#2f8fae"/></radialGradient></defs>`;
  s += `<path d="${circ(128, 128, 122)}" fill="url(#ibg)" stroke="#1f5f77" stroke-width="6"/>`;
  s += `<clipPath id="iclip"><path d="${circ(128, 128, 119)}"/></clipPath><g clip-path="url(#iclip)">`;
  // light rays
  s += `<path d="M150 0L120 256H170L210 0Z" fill="#ffffff" opacity="0.12"/><path d="M60 0L40 256H70L95 0Z" fill="#ffffff" opacity="0.1"/>`;
  // crane arm + line + claw holding the scallop
  s += limb('M112 92L188 40', 13, P.metal, P.metalLine, 4);
  s += line('M120 80L186 34', '#fff', 2.6, ' opacity="0.8"');
  s += line('M196 42V104', P.lineRed, 3);
  s += shape(circ(190, 40, 10), P.metal, P.metalLine, { sw: 4, hi: circ(186.6, 36.6, 2.6), hiOp: 0.9 });
  s += dot(190, 40, 2.6, P.metalLine);
  s += `<g transform="translate(196 150) scale(1.9) translate(-32 -32)">${inner(shellPink())}</g>`;
  s += limb('M193 106Q178 112 178 124', 5, P.metal, P.metalLine, 3) + limb('M199 106Q214 112 214 124', 5, P.metal, P.metalLine, 3);
  s += shape(circ(196, 104, 6), P.metal, P.metalLine, { sw: 3 });
  _id = 50;
  // Bloop's hull peeking in from the left, porthole face
  s += shape(ell(10, 170, 130, 112), P.hull, P.hullLine, { sw: 4.5, shade: 'M-40 210Q60 290 160 190L160 300L-40 300Z', shadeFill: P.hullShade, hi: 'M-6 92Q30 66 70 64Q76 68 70 72Q36 78 4 100Z', hiOp: 0.7 });
  s += shape(circ(118, 96, 14), P.coral, P.coralLine, { sw: 4 }); // winch drum
  s += shape(circ(118, 96, 5), P.metal, P.metalLine, { sw: 2.4 });
  s += `<g transform="translate(96 156) scale(2.55) translate(${-PORT[0]} ${-PORT[1]})">${porthole('happy')}</g>`;
  // bubbles
  s += bubbleDot(150, 210, 9) + bubbleDot(172, 186, 6) + bubbleDot(232, 120, 7) + bubbleDot(60, 40, 8) + bubbleDot(84, 22, 5);
  s += `</g>`;
  s += `<path d="${circ(128, 128, 122)}" fill="none" stroke="#fff" stroke-width="2.4" opacity="0.6"/>`;
  return svg(256, 256, s);
}

// ================================================================= write
const files = {
  'bloop_idle.svg': bloop('idle'), 'bloop_reel.svg': bloop('reel'), 'bloop_happy.svg': bloop('happy'), 'bloop_oops.svg': bloop('oops'),
  'basket.svg': basket(), 'hook.svg': hook(),
  'shell_pink.svg': shellPink(), 'shell_mint.svg': shellMint(), 'shell_purple.svg': shellPurple(), 'shell_gold.svg': shellGold(),
  'bubble.svg': bubble(), 'puffer.svg': puffer(), 'puffer_puffed.svg': pufferPuffed(),
  'fish_a.svg': fishA(), 'fish_b.svg': fishB(), 'spool.svg': spool(),
  'inky.svg': inky(false), 'inky_wave.svg': inky(true), 'icon.svg': icon(),
};
fs.mkdirSync(OUT, { recursive: true });
for (const [n, c] of Object.entries(files)) {
  if (/<text|<image|<script|href=|font/i.test(c)) throw new Error('forbidden element in ' + n);
  if (/#000000|#000"|"black"/i.test(c)) throw new Error('pure black in ' + n);
  fs.writeFileSync(path.join(OUT, n), c);
}
console.log('wrote', Object.keys(files).length, 'files to', OUT);
module.exports = { TIPS, BODY_C };
