#!/usr/bin/env node
// Character & item art generator for Gizmo's Apple Splash.
// 100% original hand-written SVG (no tracing, no known characters or brands).
// Gizmo's four frames are built from the same body/leg/head/arm parts, so the body geometry is
// identical; only the face, ears, tail wag, antenna extras and the rod curve change.
// Usage: node tools/art-characters/gen.js   (writes into game/assets/default/)
'use strict';
const fs = require('fs');
const path = require('path');

const OUT = path.resolve(__dirname, '../../game/assets/default');

// ---------------------------------------------------------------- palette
const P = {
  // Gizmo: pearl white/silver, sky-blue panels, coral ear tips + antenna bulb
  pearl: '#f5f7fc', pearlShade: '#cfd8e8', pearlLine: '#56648a',
  sky: '#5cc3f4', skyShade: '#3a9edb', skyLine: '#1d5d96',
  coral: '#ff7a59', coralShade: '#e65a3c', coralLine: '#a3381f',
  metal: '#d5dee8', metalShade: '#aab8c8', metalLine: '#4f5f73',
  rod: '#c98a4a', rodLine: '#6a3f1a', cork: '#ecc98e',
  iris: '#23304f', eyeLine: '#3b4a70', nose: '#3a3d62', mouth: '#9c2f45', tongue: '#ff8b9d', blush: '#ffa3b6',
  lineRed: '#e33b4c', lineRedDark: '#8e1a28',
  cream: '#fff7e4', sugar: '#fff7e4', stem: '#8a5a2b', stemLine: '#4e2f12',
  bub: '#e6fbff',
  // crab
  crab: '#a274e8', crabShade: '#7d52cc', crabHi: '#e2d4ff', crabLine: '#42207f', crabCheek: '#ff8fc4', crabIris: '#2a1850',
  // deco fish
  or: '#ff9a3c', orShade: '#ec7a22', orLine: '#94420e',
  blue: '#6fc8f6', blueShade: '#46a6e0', blueLine: '#1d5d96', yel: '#ffd640', yelLine: '#93640a',
  // basket
  straw: '#dcc077', strawShade: '#bb9d50', strawLine: '#6e5520', strawHi: '#f5e4aa',
  // gauge
  wood: '#b97c40', woodShade: '#94602c', woodLine: '#55340f', brass: '#e8bb4c', creamFace: '#fff6e0',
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

// ================================================================= GIZMO
// viewBox 0 0 160 160. Feet bottom line y=150 (outer edge of the foot-pad outline). Body centre (72,98).
// Every frame shares the same body, legs, head, arm/paw and rod butt geometry; only face, ears, tail,
// antenna extras and the rod curve (reel) change.
const BODY_C = [72, 98];
const TIPS = { idle: [150, 22], reel: [146, 14], happy: [150, 22], oops: [150, 22] };
const PAW = [124, 100];
const HEAD_C = [90, 56];
const rr = (x, y, w, h, r) => `M${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h - r}Q${x + w} ${y + h} ${x + w - r} ${y + h}H${x + r}Q${x} ${y + h} ${x} ${y + h - r}V${y + r}Q${x} ${y} ${x + r} ${y}Z`;
const BODY = rr(36, 78, 72, 40, 18);

function gTail(mode) {
  const ang = { idle: 0, reel: -8, happy: 24, oops: -34 }[mode];
  const base = [40, 94];
  // spring coil along the direction up-left
  const dir = [-0.62, -0.78], nrm = [0.78, -0.62];
  let d = `M${P2(base)}`;
  const N = 36, L = 26;
  for (let i = 1; i <= N; i++) {
    const t = i / N, off = Math.sin(t * Math.PI * 8) * 3.4 * (1 - t * 0.3);
    d += `L${P2([base[0] + dir[0] * L * t + nrm[0] * off, base[1] + dir[1] * L * t + nrm[1] * off])}`;
  }
  const end = [base[0] + dir[0] * (L + 5), base[1] + dir[1] * (L + 5)];
  let s = limb(d, 2.6, P.metal, P.metalLine, 1.6);
  s += shape(circ(end[0], end[1], 5.6), P.sky, P.skyLine, { sw: 2.4, shade: circ(end[0] + 2, end[1] + 2.4, 5.6), shadeFill: P.skyShade, hi: circ(end[0] - 1.8, end[1] - 2, 1.7), hiOp: 0.9 });
  return `<g transform="rotate(${ang} ${base[0]} ${base[1]})">${s}</g>`;
}
function gLeg(x, far) {
  const fill = far ? P.pearlShade : P.pearl;
  let s = limb(`M${x} 110L${x + 1} 139`, 12, fill, P.pearlLine, 3);
  if (!far) s += line(`M${x - 3} 116L${x - 2.6} 134`, '#fff', 1.6, ' opacity="0.9"');
  s += shape(ell(x + 2.5, 142, 9.5, 5), far ? P.skyShade : P.sky, P.skyLine, { sw: 3, shade: 'M' + (x - 10) + ' 144H' + (x + 16) + 'V150H' + (x - 10) + 'Z', shadeFill: far ? P.skyLine : P.skyShade, hi: ell(x, 140, 4, 1.3), hiOp: 0.8 });
  return s;
}
function gBody() {
  let inner = '';
  // side panel (sky blue) with rivets
  inner += shape(rr(46, 87, 34, 21, 8), P.sky, P.skyLine, { sw: 1.4, shade: 'M40 101H86V112H40Z', shadeFill: P.skyShade, hi: 'M50 89.6H66V91.4H50Z', hiOp: 0.8 });
  for (const [x, y] of [[50.5, 91.5], [75.5, 91.5], [50.5, 103.5], [75.5, 103.5]]) inner += dot(x, y, 1.6, P.skyLine) + dot(x - 0.5, y - 0.5, 0.6, '#fff');
  // little bolt emblem on the panel
  inner += `<path d="M64.5 90.5L58.5 98.4H63L60.5 105L67.4 96.4H62.8Z" fill="#fff6c9" stroke="${P.skyLine}" stroke-width="1" stroke-linejoin="round"/>`;
  // chest plate (front)
  inner += `<path d="${ell(106, 99, 10, 16)}" fill="${P.sky}"/>` + line('M96.6 86Q93.6 99 96.6 112', P.skyLine, 1.4);
  for (const y of [91, 99, 107]) inner += dot(101, y, 1.4, P.skyLine);
  // seam + rivets along the back
  inner += line('M36 112.6H108', P.pearlLine, 1, ' opacity="0.35"');
  for (const x of [42, 88]) inner += dot(x, 83, 1.3, P.pearlLine, 0.6);
  return shape(BODY, P.pearl, P.pearlLine, {
    shade: 'M20 106Q72 126 124 104V140H20Z', shadeFill: P.pearlShade, inner,
    hi: 'M42 85Q44 80.6 50 80.6H70V83.4H50Q45.4 83.4 44.6 86Z', hiOp: 1,
  });
}
function gEar(mode, far) {
  const base = far ? [88, 35] : [78, 37];
  const ang = { idle: 0, reel: -10, happy: -18, oops: 158 }[mode] + (far ? 6 : 0);
  const d = far
    ? 'M92 33Q78 31 73.6 44Q71 56 76 62Q81 64 82.6 57Q84 46 95 39Z'
    : 'M82 34Q66 31 61 47Q58 61 64.4 68.6Q71 71.6 73 63.4Q75 50 86 41.4Z';
  const fill = far ? P.pearlShade : P.pearl;
  const s = shape(d, fill, P.pearlLine, {
    shade: far ? null : 'M56 50Q66 56 76 50V75H56Z', shadeFill: P.pearlShade,
    inner: `<path d="M40 ${far ? 53 : 58}Q60 ${far ? 57 : 62} 90 ${far ? 51 : 56}V90H40Z" fill="${far ? P.coralShade : P.coral}"/>` +
      (far ? '' : line(`M60 ${57.6}Q68 ${61.6} 80 ${56.8}`, P.coralLine, 1.2, ' opacity="0.6"')),
    hi: far ? null : 'M66 44Q70 37.6 78 36.6L77 39Q71 40.4 68.4 45.4Z', hiOp: 0.9,
  });
  return `<g transform="rotate(${ang} ${base[0]} ${base[1]})">${s}</g>`;
}
function gAntenna(mode) {
  let s = limb('M100 34L103 18', 2.6, P.metal, P.metalLine, 1.6);
  s += shape(ell(100, 33, 5, 2.6), P.sky, P.skyLine, { sw: 1.6 });
  s += shape(circ(103.6, 13.6, 4.8), P.coral, P.coralLine, { sw: 2.2, shade: circ(105.4, 15.8, 4.8), shadeFill: P.coralShade, hi: circ(102, 12, 1.6), hiOp: 0.95 });
  if (mode === 'happy') {
    s += sparkle(114, 7, 4.4, '#fff7b8', '#c98a12', 1) + sparkle(93, 6, 3.2, '#fff7b8', '#c98a12', 0.9) + sparkle(116, 19, 2.4, '#fff7b8', '#c98a12', 0.8);
  }
  if (mode === 'oops') s += line('M96 10.6L92.4 8.4M97.4 4.6L95.6 1.6M111 10.6L114.6 8.4', P.coralLine, 1.5);
  if (mode === 'reel') s += line('M110 10.4Q112.6 13.6 110.4 17M95 10.4Q92.6 13.6 95 17', P.coral, 1.4, ' opacity="0.8"');
  return s;
}
function gEye(cx, cy, rx, ry, lx, ly, pr = 0.66) {
  return shape(ell(cx, cy, rx, ry), '#fff', P.eyeLine, {
    sw: 1.6, inner: `<path d="${ell(cx + lx, cy + ly, rx * pr, ry * pr)}" fill="${P.iris}"/>` + `<path d="${ell(cx + lx, cy + ly + ry * pr * 0.45, rx * pr * 0.8, ry * pr * 0.42)}" fill="#3e5a8c"/>`,
  }) + dot(cx + lx - rx * 0.22, cy + ly - ry * 0.3, Math.max(1.1, rx * 0.3), '#fff') + dot(cx + lx + rx * 0.22, cy + ly + ry * 0.22, Math.max(0.6, rx * 0.12), '#fff');
}
function gFace(mode) {
  let s = '';
  const NE = [99, 52], FE = [114, 50];
  if (mode === 'happy') {
    s += line(`M${NE[0] - 5.5} ${NE[1] + 2}Q${NE[0]} ${NE[1] - 6.5} ${NE[0] + 5.5} ${NE[1] + 2}`, P.iris, 2.8);
    s += line(`M${FE[0] - 4} ${FE[1] + 2}Q${FE[0]} ${FE[1] - 5} ${FE[0] + 4} ${FE[1] + 2}`, P.iris, 2.5);
  } else if (mode === 'oops') {
    s += gEye(NE[0], NE[1] - 1, 7.6, 9.4, 0, 0, 0.44) + gEye(FE[0], FE[1] - 1, 5.4, 8.4, 0, 0, 0.44);
    s += line('M93 39.4Q97.6 36.4 103 38.4', P.pearlLine, 1.7) + line('M110 37.6Q113.6 35.6 117.4 37.8', P.pearlLine, 1.5);
  } else if (mode === 'reel') {
    s += gEye(NE[0], NE[1], 7, 8.6, 1.8, 1.6) + gEye(FE[0], FE[1], 5, 7.8, 1.2, 1.6);
    s += line('M92.6 41.4Q98 40 104 42.6', P.pearlLine, 1.8) + line('M110.2 41.6Q114 40.2 117.6 41.4', P.pearlLine, 1.6);
  } else {
    s += gEye(NE[0], NE[1], 7, 8.6, 1.4, 0.8) + gEye(FE[0], FE[1], 5, 7.8, 1, 0.8);
  }
  return s;
}
function gMouth(mode) {
  let s = '';
  if (mode === 'happy') {
    s += shape('M108 69.4Q115 71.6 123.4 68.4Q123 78.4 115.4 78.6Q109 78.4 108 69.4Z', P.mouth, P.mouth, { sw: 0.8, inner: `<path d="${ell(115.6, 78.4, 5, 3.6)}" fill="${P.tongue}"/>` });
  } else if (mode === 'oops') {
    s += shape(ell(116, 73.2, 3.2, 3.8), P.mouth, P.mouth, { sw: 0.8, inner: `<path d="${ell(116, 75.4, 2.2, 1.4)}" fill="${P.tongue}"/>` });
  } else if (mode === 'reel') {
    s += `<path d="M120 71.6Q121.4 77.4 118 77.6Q115.4 77.2 116.2 72.4Z" fill="${P.tongue}" stroke="${P.mouth}" stroke-width="1"/>`;
    s += line('M109.4 70.6Q115 74.4 122.4 70.2', P.mouth, 2);
  } else {
    s += line('M109.4 70.4Q115.4 75.6 122 70.6', P.mouth, 2);
  }
  return s;
}
function gHead(mode) {
  let s = '';
  // head + muzzle as one silhouette
  const head = ell(HEAD_C[0], HEAD_C[1], 26, 24), muz = ell(113, 66, 13.5, 10);
  s += shape([head, muz], P.pearl, P.pearlLine, {
    shade: 'M60 64Q90 88 128 70V90H60Z', shadeFill: P.pearlShade,
    inner: `<path d="M64 46Q76 30 96 32Q106 33 112 40Q100 36 92 37Q76 39 66 50Z" fill="${P.sky}" opacity="0.95"/>` +
      dot(74, 58, 1.6, P.pearlLine, 0.55) + dot(80, 66, 1.6, P.pearlLine, 0.55),
    hi: 'M70 50Q72 44 78 41.4L79 44Q74.4 46 73 51Z', hiOp: 1,
  });
  // nose
  s += shape(ell(125.2, 61.4, 4.6, 3.6), P.nose, P.nose, { sw: 0.6, hi: ell(124, 60.2, 1.6, 0.9), hiOp: 0.9 });
  s += `<path d="${ell(101, 67, 4.6, 2.6)}" fill="${P.blush}" opacity="0.9"/>`;
  s += gFace(mode) + gMouth(mode);
  return s;
}
function gRod(mode) {
  const tip = TIPS[mode];
  // idle: straight through the paw; reel: lifted and bent (bows up-left, tip curls towards the line)
  let d, butt;
  if (mode === 'reel') {
    const c = [127, 50];
    const t = [c[0] - PAW[0], c[1] - PAW[1]], l = Math.hypot(t[0], t[1]);
    butt = [PAW[0] - (t[0] / l) * 17, PAW[1] - (t[1] / l) * 17];
    d = `M${P2(butt)}L${P2(PAW)}Q${P2(c)} ${P2(tip)}`;
  } else {
    const t = [tip[0] - PAW[0], tip[1] - PAW[1]], l = Math.hypot(t[0], t[1]);
    butt = [PAW[0] - (t[0] / l) * 17, PAW[1] - (t[1] / l) * 17];
    d = `M${P2(butt)}L${P2(PAW)}L${P2(tip)}`;
  }
  let s = line(d, P.rodLine, 6.2) + line(d, P.rod, 3.2);
  // cork grip at the butt
  s += limb(`M${P2(butt)}L${P2(lerp(butt, PAW, 0.55))}`, 5.2, P.cork, P.rodLine, 1.6);
  // reel (below the paw on the grip)
  const rc = [butt[0] + 8.6, butt[1] - 4];
  s += limb(`M${P2(lerp(butt, PAW, 0.45))}L${P2(rc)}`, 2.4, P.metal, P.metalLine, 1.2);
  s += shape(circ(rc[0], rc[1], 6), P.lineRed, P.metalLine, { sw: 2, inner: `<path d="${circ(rc[0], rc[1], 3.4)}" fill="${P.lineRedDark}" opacity="0.5"/>`, hi: ell(rc[0] - 2, rc[1] - 2.6, 2, 1.1), hiOp: 0.8 });
  s += dot(rc[0], rc[1], 1.6, P.metal);
  const ha = mode === 'reel' ? -70 : 30;
  const hk = at(rc[0], rc[1], 8, ha);
  s += limb(`M${P2(rc)}L${P2(hk)}`, 1.6, P.metal, P.metalLine, 1.2) + shape(circ(hk[0], hk[1], 2.2), P.coral, P.coralLine, { sw: 1.2 });
  if (mode === 'reel') {
    s += line(`M${f(rc[0] + 10)} ${f(rc[1] - 6)}A11 11 0 0 1 ${f(rc[0] + 9)} ${f(rc[1] + 7)}`, P.skyLine, 2, ' opacity="0.8"');
    s += line(`M${f(rc[0] + 14)} ${f(rc[1] - 8)}A15 15 0 0 1 ${f(rc[0] + 13)} ${f(rc[1] + 9)}`, P.skyLine, 1.5, ' opacity="0.55"');
    s += line(`M${f(rc[0] - 4)} ${f(rc[1] + 10)}A11 11 0 0 1 ${f(rc[0] + 6)} ${f(rc[1] + 9)}`, P.skyLine, 1.6, ' opacity="0.7"');
  }
  // guide rings along the rod + tip eyelet
  s += `<path d="${circ(tip[0], tip[1], 1.9)}" fill="#fff" stroke="${P.metalLine}" stroke-width="1.3"/>`;
  return s;
}
function gArm() {
  let s = limb('M96 103Q110 108 121 101', 11, P.pearl, P.pearlLine, 3);
  s += line('M99 100.6Q108 104 115 101', '#fff', 1.4, ' opacity="0.9"');
  s += shape(circ(PAW[0], PAW[1], 7), P.pearl, P.pearlLine, { sw: 2.6, shade: circ(PAW[0] + 2, PAW[1] + 3, 7), shadeFill: P.pearlShade });
  s += line(`M${PAW[0] + 2} ${PAW[1] - 5.6}Q${PAW[0] + 6.6} ${PAW[1] - 1} ${PAW[0] + 2.6} ${PAW[1] + 4.4}`, P.pearlLine, 1.2, ' opacity="0.6"');
  return s;
}
function gizmo(mode) {
  _id = 0; PFX = 'g' + mode[0];
  let s = '';
  s += gTail(mode);
  s += gEar(mode, true);
  s += gLeg(46, true) + gLeg(93, true);
  s += gBody();
  s += gLeg(59, false);
  s += gAntenna(mode);
  s += gHead(mode);
  s += gEar(mode, false);
  s += gRod(mode);
  s += gArm();
  if (mode === 'oops') s += `<path d="M66 30Q62.6 36 66 38.6Q69.4 36 66 30Z" fill="#bfe9ff" stroke="${P.skyLine}" stroke-width="1.2"/>`;
  return svg(160, 160, s);
}

// ================================================================= apples
const APPLE = 'M32 19C25 11.6 8.6 13.6 9.4 32C10 47.6 19.6 57.6 27.4 56.4C29.6 56 34.4 56 36.6 56.4C44.4 57.6 54 47.6 54.6 32C55.4 13.6 39 11.6 32 19Z';
function appleArt(c, opt = {}) {
  let s = '';
  // cream halo so every apple pops on dark-blue water
  s += `<path d="${APPLE}" fill="${P.cream}" stroke="${P.cream}" stroke-width="${opt.halo ?? 8}" stroke-linejoin="round" opacity="0.95"/>`;
  // stem + leaf (behind the top dip)
  s += limb('M32 20Q31.6 12 35.4 6.6', 3, P.stem, P.stemLine, 1.6);
  s += shape('M35 11.4Q41 4 51 6.4Q47.6 14.6 37.6 14Z', c.leaf, c.leafLine, { sw: 1.6, inner: line('M37 12.4Q43 9.4 48.6 7.6', c.leafLine, 1, ' opacity="0.7"'), hi: ell(41, 8.6, 3, 1), hiOp: 0.6 });
  s += shape(APPLE, c.fill, c.line, {
    sw: 2.4, shade: 'M40 6Q52 30 38 60H70V0Z', shadeFill: c.shade,
    inner: (opt.inner || '') + `<path d="M24 52Q32 56 40 52" fill="none" stroke="${c.shade}" stroke-width="3" opacity="0.6"/>` + `<path d="M28.6 21Q32 24.4 35.4 21" fill="none" stroke="${c.line}" stroke-width="1.4" opacity="0.6"/>`,
    hi: 'M15.6 30Q16 20 24.6 17.6Q27 18 25.6 20.4Q19.4 23.4 19.4 31Q17.6 33.4 15.6 30Z', hiOp: 0,
  });
  // cream highlight
  s += `<path d="M15.6 31Q15.6 20.4 24.6 17.8Q27.4 18.2 25.8 20.8Q19.6 23.6 19.6 31.4Q17.6 34 15.6 31Z" fill="${P.cream}" opacity="0.95"/>`;
  s += dot(18, 36.6, 1.6, P.cream, 0.9);
  return s;
}
const APPLES = {
  red: { fill: '#f0383c', shade: '#c4232f', line: '#7a1220', leaf: '#4fbf3a', leafLine: '#1f6a18' },
  green: { fill: '#9be22e', shade: '#66b81c', line: '#2c6a0c', leaf: '#2f9a3a', leafLine: '#145a1e' },
  yellow: { fill: '#ffe34a', shade: '#f3bb22', line: '#8a5a06', leaf: '#4fbf3a', leafLine: '#1f6a18' },
  gold: { fill: '#ffbe1a', shade: '#e88a06', line: '#7a3f00', leaf: '#4fbf3a', leafLine: '#1f6a18' },
};
function apple(kind) {
  _id = 0; PFX = 'ap' + kind[0];
  let s = '';
  if (kind === 'gold') {
    s += `<defs><radialGradient id="agl" cx="0.5" cy="0.55" r="0.5"><stop offset="0.55" stop-color="#ffd24a" stop-opacity="0.85"/><stop offset="1" stop-color="#ff9a1a" stop-opacity="0"/></radialGradient></defs>`;
    s += `<path d="${circ(32, 34, 32)}" fill="url(#agl)"/>`;
    s += appleArt(APPLES.gold, { halo: 8, inner: `<path d="M44 14Q58 34 42 60" fill="none" stroke="#ff8a1a" stroke-width="5" opacity="0.55"/>` });
    s += sparkle(50, 22, 6, '#fff', '#c87a00', 1) + sparkle(12, 48, 4.4, '#fff', '#c87a00', 0.9) + sparkle(44, 46, 3.2, '#fffbe0') + sparkle(9, 18, 3.4, '#fff', '#c87a00', 0.8);
  } else s += appleArt(APPLES[kind]);
  return svg(64, 64, s);
}

function bubble() {
  _id = 0; PFX = 'bu';
  let s = `<path d="${circ(48, 48, 43)}" fill="${P.bub}" opacity="0.16"/>`;
  s += `<path d="${circ(48, 48, 43)}" fill="none" stroke="#ffffff" stroke-width="2.4" opacity="0.8"/>`;
  s += `<path d="${circ(48, 48, 40.6)}" fill="none" stroke="#bff3ff" stroke-width="1.2" opacity="0.55"/>`;
  s += line('M17 40Q21 22 39 13.6', '#fff', 5, ' opacity="0.85"');
  s += `<path d="${ell(24, 22, 3.2, 2.2)}" fill="#fff" opacity="0.9" transform="rotate(-40 24 22)"/>`;
  s += line('M77 66Q73 76 63 82', '#fff', 2.4, ' opacity="0.5"');
  for (const [x, y, r] of [[71, 18, 2.4], [79, 27, 1.6], [64, 12, 1.3]]) s += `<path d="${circ(x, y, r)}" fill="none" stroke="#fff" stroke-width="1" opacity="0.8"/>`;
  return svg(96, 96, s);
}

// ================================================================= hook (float + claw)
function hook() {
  _id = 0; PFX = 'h';
  let s = '';
  s += limb('M16 14V23', 2.6, P.metal, P.metalLine, 1.4);
  s += limb('M16 25L16 37Q16 40 18.4 40.6', 2.4, P.metalShade, P.metalLine, 1.3);
  s += limb('M14.6 24.6Q6.6 27.6 6.4 35.4Q6.4 40.6 10.6 42.6', 2.8, P.metal, P.metalLine, 1.4);
  s += limb('M17.4 24.6Q25.4 27.6 25.6 35.4Q25.6 40.6 21.4 42.6', 2.8, P.metal, P.metalLine, 1.4);
  s += line('M6.9 32Q7.6 28.2 11 26.4', '#fff', 0.9, ' opacity="0.9"');
  s += shape(circ(16, 23.6, 3.4), P.metal, P.metalLine, { sw: 1.4, hi: circ(15, 22.6, 1), hiOp: 1 });
  s += `<path d="${circ(16, 2.4, 1.3)}" fill="none" stroke="${P.metalLine}" stroke-width="1.2"/>`;
  s += shape(circ(16, 9.6, 6.2), '#ffffff', P.lineRedDark, {
    sw: 1.5, inner: `<path d="M0 0H32V9.6H0Z" fill="${P.lineRed}"/><path d="M8 13Q16 18 24 13V18H8Z" fill="#dbe7f2"/>` + line('M9.4 9.6H22.6', P.lineRedDark, 1, ' opacity="0.7"'),
    hi: ell(13.4, 6.4, 2, 1.2), hiOp: 0.95,
  });
  return svg(32, 48, s);
}

// ================================================================= basket (rim centre (32,22), bottom (32,62))
function basket() {
  _id = 0; PFX = 'k';
  let s = '';
  const peek = (kind, x, y, k, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${k}) translate(-32 -34)">${inner(apple(kind))}</g>`;
  s += peek('green', 44, 17, 0.4, 14) + peek('red', 23, 15, 0.44, -10);
  _id = 0; PFX = 'k';
  const body = 'M8 24H56L51.4 54.6Q50.6 59.4 46 59.4H18Q13.4 59.4 12.6 54.6Z';
  let weave = '';
  for (const y of [31, 38, 45, 52]) weave += line(`M4 ${y}H60`, P.strawLine, 1.2, ' opacity="0.5"');
  for (let r = 0; r < 5; r++) for (let x = 8 + (r % 2) * 5; x < 58; x += 10) weave += line(`M${x} ${24 + r * 7}V${31 + r * 7}`, P.strawLine, 1.2, ' opacity="0.45"') + line(`M${x + 1.8} ${25 + r * 7}V${30 + r * 7}`, P.strawHi, 1.2, ' opacity="0.75"');
  s += shape(body, P.straw, P.strawLine, { sw: 2.6, shade: 'M40 20H64V64H40Z', shadeFill: P.strawShade, inner: weave });
  const rim = 'M6.5 19Q4 19 4 21.5V23.4Q4 26.4 7 26.4H57Q60 26.4 60 23.4V21.5Q60 19 57.5 19Z';
  let tw = '';
  for (let x = 7; x < 60; x += 4) tw += line(`M${x} 19.6L${x + 3} 25.8`, P.strawLine, 1.1, ' opacity="0.55"');
  s += shape(rim, P.strawHi, P.strawLine, { sw: 2.4, inner: tw, shade: 'M0 23.6H64V28H0Z', shadeFill: P.straw });
  // little coral ribbon on the front
  s += shape('M30 34Q24 29 22 34Q24 39 30 36Z', P.coral, P.coralLine, { sw: 1.4 }) + shape('M34 34Q40 29 42 34Q40 39 34 36Z', P.coral, P.coralLine, { sw: 1.4 }) + shape(circ(32, 35, 2.6), P.coralShade, P.coralLine, { sw: 1.4 });
  return svg(64, 64, s);
}

// ================================================================= Snippy the crab
// local coords: body centre (0,0); mood 'grump' | 'snip'
function crabArt(mood) {
  let s = '';
  const legs = mood === 'snip' ? [[-1, -3, 9], [-1, 2, 13], [-1, 7, 16], [1, -3, 9], [1, 2, 13], [1, 7, 16]] : [[-1, 0, 7], [-1, 4, 10.6], [-1, 7.6, 13], [1, 0, 7], [1, 4, 10.6], [1, 7.6, 13]];
  for (const [sx, y0, y1] of legs) {
    const a = [sx * 13, y0], k = [sx * 21.5, y0 + (mood === 'snip' ? -2.4 : 0.6)], e = [sx * 24.5, y1];
    s += limb(`M${P2(a)}L${P2(k)}L${P2(e)}`, 4.6, P.crabShade, P.crabLine, 2);
    s += dot(e[0], e[1], 1.4, P.crabHi, 0.8);
  }
  // arms + pincers (raised)
  const claws = mood === 'snip' ? [[-23, -30, -1], [24, -31, 1]] : [[-22, -24, -1], [23, -25, 1]];
  for (const [cx, cy, sx] of claws) {
    s += limb(`M${sx * 12} -6Q${sx * 20} -10 ${cx} ${cy + 6}`, 4.4, P.crab, P.crabLine, 2.2);
    // lower round claw + upper finger with a gap = mitten pincer
    s += shape(circ(cx, cy, 7.6), P.crab, P.crabLine, { sw: 2.4, shade: circ(cx + 2.4, cy + 3, 7.6), shadeFill: P.crabShade, hi: ell(cx - 2.4, cy - 2.6, 2.4, 1.3), hiOp: 0.75 });
    const fx = cx + sx * 4.8, fy = cy - 7.4;
    s += shape(ell(fx, fy, 3.8, 5.4), P.crab, P.crabLine, { sw: 2.2, hi: ell(fx - 1, fy - 1.6, 1, 1.6), hiOp: 0.7 });
    s += line(`M${f(cx + sx * 1.2)} ${f(cy - 4.4)}L${f(cx + sx * 6.4)} ${f(cy - 1.2)}`, P.crabLine, 1.6);
  }
  // eye stalks
  const eyes = [[3, -11, 2, -20], [13, -10, 14, -19]];
  for (const [x0, y0, x1, y1] of eyes) s += limb(`M${x0} ${y0}L${x1} ${y1}`, 2.6, P.crab, P.crabLine, 1.6);
  // body
  s += shape(ell(0, 0, 20, 13), P.crab, P.crabLine, {
    shade: 'M-30 4Q0 20 30 2V20H-30Z', shadeFill: P.crabShade,
    inner: dot(-9, -5, 1.4, P.crabHi, 0.8) + dot(-3, -8, 1.1, P.crabHi, 0.8) + dot(-13, 1, 1.1, P.crabHi, 0.8),
    hi: ell(-8, -7, 6, 2.2), hiOp: 0.55,
  });
  s += `<path d="${ell(5, 3, 3.4, 2)}" fill="${P.crabCheek}" opacity="0.9"/><path d="${ell(17, 2, 2.6, 1.8)}" fill="${P.crabCheek}" opacity="0.9"/>`;
  // eyes
  for (const [, , x, y] of eyes) {
    if (mood === 'snip') {
      s += shape(circ(x, y, 4.8), '#fff', P.crabLine, { sw: 1.6 }) + dot(x + 0.4, y, 1.6, P.crabIris) + dot(x - 0.2, y - 0.6, 0.6, '#fff');
    } else {
      // heavy-lidded grump: top half lid
      s += shape(circ(x, y, 4.6), '#fff', P.crabLine, { sw: 1.6, inner: `<path d="${ell(x + 1.2, y + 1.2, 2.4, 2.6)}" fill="${P.crabIris}"/>` + `<path d="M${x - 6} ${y + 0.4}Q${x} ${y - 1.4} ${x + 6} ${y + 0.4}V${y - 8}H${x - 6}Z" fill="${P.crab}"/>` + line(`M${x - 5} ${y + 0.2}Q${x} ${y - 1.4} ${x + 5} ${y + 0.2}`, P.crabLine, 1.6) });
      s += dot(x + 0.4, y + 1.8, 0.7, '#fff');
    }
  }
  // mouth
  if (mood === 'snip') s += shape(ell(11, 5, 2.6, 3), P.mouth, P.crabLine, { sw: 1.2 });
  else s += line('M7.6 6.6Q11 3.6 14.6 6.6', P.crabLine, 1.8) + `<path d="M9.4 6Q11 7.6 12.8 6" fill="none" stroke="${P.crabCheek}" stroke-width="1.2"/>`;
  return s;
}
function crab() {
  _id = 0; PFX = 'cr';
  let s = `<path d="${circ(48, 40, 37)}" fill="${P.bub}" opacity="0.14"/>`;
  s += `<path d="${circ(48, 40, 37)}" fill="none" stroke="#ffffff" stroke-width="2" opacity="0.55"/>`;
  s += `<g transform="translate(48 55)">${crabArt('grump')}</g>`;
  s += line('M19 30Q23 15 37 8', '#fff', 4, ' opacity="0.75"');
  s += `<path d="${ell(76, 20, 2.4, 1.6)}" fill="#fff" opacity="0.8"/>`;
  return svg(96, 80, s);
}
function crabSnip() {
  _id = 0; PFX = 'cs';
  let s = `<g transform="translate(48 54) rotate(-16)">${crabArt('snip')}</g>`;
  // pop droplets + pop arcs
  const drop = (x, y, r, a) => `<path d="M0 ${-r * 1.7}Q${r} ${-r * 0.2} ${r} ${r * 0.3}A${r} ${r} 0 0 1 ${-r} ${r * 0.3}Q${-r} ${-r * 0.2} 0 ${-r * 1.7}Z" transform="translate(${x} ${y}) rotate(${a})" fill="#c9f1ff" stroke="#2f7fb0" stroke-width="1.2"/>`;
  s += drop(12, 20, 3.2, -40) + drop(84, 16, 3, 40) + drop(8, 64, 2.4, -100) + drop(90, 58, 2.6, 100) + drop(50, 6, 2.4, 0);
  s += line('M22 8L26 13M74 6L70 11M88 36L83 37M7 40L12 41', '#ffffff', 2, ' opacity="0.9"');
  s += line('M22 8L26 13M74 6L70 11M88 36L83 37M7 40L12 41', '#2f7fb0', 1, ' opacity="0.6"');
  return svg(96, 96, s);
}

// ================================================================= deco fish
function fishA() {
  _id = 0; PFX = 'fa';
  let s = shape('M26 24Q14 10 5 11Q2 12 3.4 16Q7.6 24 3.4 32Q2 36 5 37Q14 38 26 24Z', P.orShade, P.orLine, { sw: 2.4, inner: line('M7 16L16 24L7 32', '#fff3e0', 1.4, ' opacity="0.7"') });
  s += shape('M34 10Q42 0 56 4Q58 8 52 11Z', P.orShade, P.orLine, { sw: 2.2 });
  s += shape('M38 38Q44 47 52 45Q53 41 49 38Z', P.orShade, P.orLine, { sw: 2.2 });
  let dots = '';
  for (const [x, y, r] of [[30, 18, 2.6], [36, 29, 2.2], [43, 15, 2], [28, 30, 1.8], [46, 34, 1.6], [38, 22, 1.4]]) dots += dot(x, y, r, '#fffaf0');
  s += shape(ell(46, 24, 23, 17.4), P.or, P.orLine, {
    sw: 2.4, shade: 'M16 30Q46 48 76 26V48H16Z', shadeFill: P.orShade,
    inner: `<path d="${ell(52, 35, 15, 6)}" fill="#ffd9a8"/>` + dots, hi: ell(40, 12, 8, 2.4), hiOp: 0.6,
  });
  s += shape('M50 26Q43 21 40 27Q43 32 50 29Z', P.orShade, P.orLine, { sw: 1.8 });
  s += shape(ell(58, 19, 5, 5.6), '#fff', P.orLine, { sw: 1.4 }) + `<path d="${ell(59.4, 20, 3, 3.6)}" fill="${P.iris}"/>` + dot(58.4, 18.4, 1.1, '#fff');
  s += line('M64 29Q67 31.6 70 28.6', P.orLine, 1.6);
  s += `<path d="${ell(57, 28, 3, 1.7)}" fill="${P.blush}" opacity="0.8"/>`;
  return svg(80, 48, s);
}
function fishB() {
  _id = 0; PFX = 'fb';
  const body = 'M18 24Q22 13 42 13Q64 13 72 22Q73.4 24.4 72 26.6Q64 35 42 35Q22 35 18 24Z';
  let s = shape('M22 24Q12 10 4 10Q2 11 3 14Q8 24 3 34Q2 37 4 38Q12 38 22 24Z', P.yel, P.yelLine, { sw: 2.4, inner: line('M6 14L14 24L6 34', '#fff7c4', 1.4, ' opacity="0.8"') });
  s += shape('M34 14Q42 4 54 8Q55 11 50 14Z', P.yel, P.yelLine, { sw: 2 });
  s += shape(body, P.blue, P.blueLine, { sw: 2.4, shade: 'M10 28Q40 42 80 26V46H10Z', shadeFill: P.blueShade, inner: `<path d="${ell(46, 30, 20, 4.2)}" fill="#d6f2ff"/>` + line('M30 21Q46 19 62 21', '#d6f2ff', 1.6, ' opacity="0.7"'), hi: ell(38, 16.6, 8, 1.8), hiOp: 0.7 });
  s += shape('M44 28Q48 34 54 32Q54 29 50 27Z', P.yel, P.yelLine, { sw: 1.6 });
  s += shape(ell(61, 21, 4, 4.4), '#fff', P.blueLine, { sw: 1.4 }) + `<path d="${ell(62, 22, 2.4, 2.9)}" fill="${P.iris}"/>` + dot(61.2, 20.6, 0.9, '#fff');
  s += line('M65 28.6Q68 30.4 71 28', P.blueLine, 1.6);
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
    s += shape(`M6 ${y + 2}Q6 ${y} 9 ${y}H55Q58 ${y} 58 ${y + 2}V${y + 6}Q58 ${y + 8} 55 ${y + 8}H9Q6 ${y + 8} 6 ${y + 6}Z`, P.sky, P.skyLine, {
      sw: 2.4, shade: `M4 ${y + 5}H60V${y + 10}H4Z`, shadeFill: P.skyShade,
      inner: [12, 22, 32, 42, 52].map((x) => dot(x, y + 3.4, 1, P.skyLine, 0.7)).join(''), hi: `M10 ${y + 1.4}H40V${y + 2.6}H10Z`, hiOp: 0.9,
    });
  }
  s += line('M50 34Q58 36 58 44Q58 52 52 56', P.lineRedDark, 4.8) + line('M50 34Q58 36 58 44Q58 52 52 56', P.lineRed, 2.6);
  s += line('M51 35Q56.4 37 56.6 43', '#ff9aa4', 1, ' opacity="0.9"');
  return svg(64, 64, s);
}

// ================================================================= gravity gauge (pivot (48,54), needle drawn by the renderer)
const gAng = (v) => Math.PI * (1 - (v - 0.3) / 1.2);
const gPt = (r, a) => [48 + r * Math.cos(a), 54 - r * Math.sin(a)];
function mix(c1, c2, t) {
  const a = [1, 3, 5].map((i) => parseInt(c1.substr(i, 2), 16)), b = [1, 3, 5].map((i) => parseInt(c2.substr(i, 2), 16));
  return '#' + a.map((x, i) => Math.round(x + (b[i] - x) * t).toString(16).padStart(2, '0')).join('');
}
function gauge() {
  _id = 0; PFX = 'ga';
  let s = '';
  // wood rim + brass inner ring + base
  s += shape('M2 56A46 46 0 0 1 94 56V58Q94 62 90 62H6Q2 62 2 58Z', P.wood, P.woodLine, { sw: 2.4, shade: 'M0 56H96V64H0Z', shadeFill: P.woodShade, hi: 'M12 30Q24 14 44 11L44 13.6Q26 17 14 31Z', hiOp: 0.5 });
  s += `<path d="M5.6 55A42.4 42.4 0 0 1 90.4 55Z" fill="${P.brass}" stroke="${P.woodLine}" stroke-width="1.2"/>`;
  s += `<path d="M8 55A40 40 0 0 1 88 55Z" fill="${P.creamFace}"/>`;
  // colour band (light blue -> pale -> warm orange), 30 wedges
  const N = 30, r1 = 27, r2 = 37;
  for (let i = 0; i < N; i++) {
    const a0 = Math.PI * (1 - i / N), a1 = Math.PI * (1 - (i + 1) / N) - 0.004;
    const t = (i + 0.5) / N;
    const c = t < 0.5 ? mix('#7fcaf5', '#f4f0c8', t * 2) : mix('#f4f0c8', '#ff8f3a', (t - 0.5) * 2);
    const A = gPt(r2, a0), B = gPt(r2, a1), C = gPt(r1, a1), D = gPt(r1, a0);
    s += `<path d="M${P2(A)}A${r2} ${r2} 0 0 1 ${P2(B)}L${P2(C)}A${r1} ${r1} 0 0 0 ${P2(D)}Z" fill="${c}"/>`;
  }
  s += `<path d="M${P2(gPt(r2, Math.PI))}A${r2} ${r2} 0 0 1 ${P2(gPt(r2, 0))}" fill="none" stroke="${P.woodLine}" stroke-width="1" opacity="0.6"/>`;
  s += `<path d="M${P2(gPt(r1, Math.PI))}A${r1} ${r1} 0 0 1 ${P2(gPt(r1, 0))}" fill="none" stroke="${P.woodLine}" stroke-width="1" opacity="0.6"/>`;
  // ticks at 0.5x, 1x, 1.3x (+ minor ticks)
  for (let v = 0.3; v <= 1.501; v += 0.1) { const a = gAng(v); s += line(`M${P2(gPt(r1 - 2, a))}L${P2(gPt(r1 - 5, a))}`, P.woodLine, 1, ' opacity="0.55"'); }
  for (const [v, big] of [[0.5, 0], [1, 1], [1.3, 0]]) {
    const a = gAng(v);
    s += line(`M${P2(gPt(r1 - 6, a))}L${P2(gPt(r2 + 1, a))}`, P.woodLine, big ? 3 : 2.2);
  }
  // feather (left end) and round rock (right end) icons on the band
  const fp = gPt(32, gAng(0.36)), rp = gPt(32, gAng(1.45));
  s += `<g transform="translate(${P2(fp)}) rotate(-30)">` + shape('M0 -7Q5 -3 3.4 3Q1.6 7 0 8Q-1.6 7 -3.4 3Q-5 -3 0 -7Z', '#ffffff', '#2f6f9a', { sw: 1.2 }) + line('M0 -5V9', '#2f6f9a', 1) + line('M0 -1L2.4 -3M0 2L2.8 0M0 -1L-2.4 -3M0 2L-2.8 0', '#2f6f9a', 0.7) + '</g>';
  s += shape(ell(rp[0], rp[1] + 0.6, 6, 4.8), '#8a7a6e', '#4a3a30', { sw: 1.4, shade: ell(rp[0] + 1.6, rp[1] + 2.6, 6, 4.8), shadeFill: '#6a5a50', hi: ell(rp[0] - 2, rp[1] - 1.4, 1.8, 1), hiOp: 0.8 });
  // hub (under the needle)
  s += shape(circ(48, 54, 4.4), P.brass, P.woodLine, { sw: 1.4, hi: circ(47, 53, 1.2), hiOp: 0.9 });
  return svg(96, 64, s);
}

// ================================================================= app icon
function icon() {
  _id = 0; PFX = 'i';
  let s = `<defs><radialGradient id="ibg" cx="0.5" cy="0.3" r="0.78"><stop offset="0" stop-color="#d4fbf7"/><stop offset="0.5" stop-color="#5fd3dc"/><stop offset="1" stop-color="#1f86a8"/></radialGradient></defs>`;
  s += `<path d="${circ(128, 128, 122)}" fill="url(#ibg)" stroke="#155f7a" stroke-width="7"/>`;
  s += `<clipPath id="iclip"><path d="${circ(128, 128, 118)}"/></clipPath><g clip-path="url(#iclip)">`;
  // tiny friendly volcano silhouette + puff on the horizon
  s += `<path d="M20 120L52 84Q56 80 62 80H70Q76 80 80 84L112 120Z" fill="#2c9cb4" opacity="0.8"/>`;
  s += `<path d="${circ(66, 66, 8)}${circ(76, 60, 6)}${circ(58, 58, 5)}" fill="#ffffff" opacity="0.85"/>`;
  s += `<path d="M0 118H256V256H0Z" fill="#3fb9cf" opacity="0.55"/>`;
  s += line('M0 118H256', '#e9ffff', 3, ' opacity="0.8"');
  // line + claw holding a big red apple, top right
  s += line('M182 -4V36', P.lineRed, 5);
  s += `<g transform="translate(182 96) scale(2.15) translate(-32 -34)">${inner(apple('red'))}</g>`;
  _id = 40;
  s += limb('M174 42Q157 48 155 62', 6, P.metal, P.metalLine, 3.6) + limb('M190 42Q207 48 209 62', 6, P.metal, P.metalLine, 3.6);
  s += shape(circ(182, 38, 8), P.metal, P.metalLine, { sw: 3.6, hi: circ(179.6, 35.6, 2.2), hiOp: 1 });
  // Gizmo's front paw from the lower right, lifting the apple
  s += limb('M240 272Q226 214 208 176', 30, P.pearl, P.pearlLine, 5);
  s += shape(circ(204, 166, 19), P.pearl, P.pearlLine, { sw: 5, shade: circ(209, 173, 19), shadeFill: P.pearlShade, hi: ell(197, 157, 5, 3), hiOp: 1 });
  s += shape(ell(196, 155, 10, 5.5), P.sky, P.skyLine, { sw: 3 });
  // Gizmo's head peeking in from the lower left (happy)
  _id = 50;
  s += `<g transform="translate(-104 62) scale(2.15)">${gEar('idle', true)}${gAntenna('idle')}${gHead('happy')}${gEar('idle', false)}</g>`;
  // bubbles
  const bub = (x, y, r) => `<path d="${circ(x, y, r)}" fill="#e6fbff" fill-opacity="0.45" stroke="#ffffff" stroke-width="3"/>` + dot(x - r * 0.35, y - r * 0.35, r * 0.28, '#fff');
  s += bub(130, 60, 9) + bub(112, 36, 5.5) + bub(238, 104, 7) + bub(112, 100, 4.5);
  s += `</g>`;
  s += `<path d="${circ(128, 128, 122)}" fill="none" stroke="#fff" stroke-width="2.6" opacity="0.6"/>`;
  return svg(256, 256, s);
}

// ================================================================= write
const files = {
  'gizmo_idle.svg': gizmo('idle'), 'gizmo_reel.svg': gizmo('reel'), 'gizmo_happy.svg': gizmo('happy'), 'gizmo_oops.svg': gizmo('oops'),
  'basket.svg': basket(), 'hook.svg': hook(),
  'apple_red.svg': apple('red'), 'apple_green.svg': apple('green'), 'apple_yellow.svg': apple('yellow'), 'apple_gold.svg': apple('gold'),
  'bubble.svg': bubble(), 'crab.svg': crab(), 'crab_snip.svg': crabSnip(),
  'fish_a.svg': fishA(), 'fish_b.svg': fishB(), 'spool.svg': spool(), 'gauge.svg': gauge(), 'icon.svg': icon(),
};
if (require.main === module) {
  fs.mkdirSync(OUT, { recursive: true });
  for (const [n, c] of Object.entries(files)) {
    if (/<text|<image|<script|href=|font/i.test(c)) throw new Error('forbidden element in ' + n);
    if (/#000000|#000"|"black"/i.test(c)) throw new Error('pure black in ' + n);
    fs.writeFileSync(path.join(OUT, n), c);
  }
  console.log('wrote', Object.keys(files).length, 'files to', OUT);
}
module.exports = { TIPS, BODY_C, PAW };
