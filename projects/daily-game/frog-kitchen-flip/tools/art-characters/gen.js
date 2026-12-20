#!/usr/bin/env node
// Character & item art generator for Mochi's Snowy Kitchen.
// 100% original hand-written SVG (no text, fonts, scripts, images or external refs).
// Mochi's frames are built from the SAME head / body / hat / eye parts, so the head, body and hat geometry is
// identical across frames: only legs, arms, eyelids/mouth (and the pom-pom / hat tilt in air & bump) change.
// Fixed anchors (docs/DESIGN.md §4.1): feet line y 120, body centre (64,74), headlamp lens (100,50).
// Usage: node tools/art-characters/gen.js   (writes into game/assets/default/)
'use strict';
const fs = require('fs');
const path = require('path');

const OUT = path.resolve(__dirname, '../../game/assets/default');

// ---------------------------------------------------------------- palette
const P = {
  // Mochi (little tree frog)
  body: '#7ed957', bodyShade: '#55b33a', line: '#2e5a22', spot: '#62c044',
  belly: '#f3f6c4', bellyShade: '#dde39a',
  toe: '#ffb35c', toeShade: '#ec9136', toeLine: '#8a4a14',
  eyeW: '#ffffff', pupil: '#1d2b19', mouth: '#9a3442', tongue: '#ff8fa0', cheek: '#ff6f8a',
  hat: '#e9504b', hatShade: '#c23a37', hatLine: '#6e1c1a', rib: '#fff2dc', ribShade: '#ead3b0', ribLine: '#7a4a32',
  pom: '#ffffff', pomShade: '#e6dfe8', pomLine: '#7a6a72',
  lens: '#fff6c8', bezel: '#a3a8b2', bezelShade: '#7b808c', bezelLine: '#3c404a',
  steam: '#f6f2ee', steamShade: '#d9d0c7', steamLine: '#8a7d70',
  // snowflakes: [tint (gem + halo), icy outline, deep (face)]
  flake: [['#7fd6ff', '#3a8cc0', '#1d4f78'], ['#c9a8ff', '#7d58c8', '#45297e'], ['#7ff0c8', '#2f9e7c', '#17573f']],
  // obstacles (warm ceramic / copper / wood; never white, never green, never glowing)
  terra: '#d9774f', terraShade: '#b5583a', terraLine: '#5e2814',
  mustard: '#e3ad3a', mustardShade: '#c08a1f', mustardLine: '#654408',
  dblue: '#7290b4', dblueShade: '#56729a', dblueLine: '#28384f',
  wood: '#d6a465', woodShade: '#b5834a', woodLine: '#5e3c1a',
  plum: '#c9679a', plumShade: '#a44c7c', plumLine: '#55203e', plumDot: '#e08ab6',
  bookA: '#5c70a6', bookAS: '#47598a', bookAL: '#1f2a48', bookB: '#c27c45', bookBS: '#a0602e', bookBL: '#52300f',
  page: '#f1e2c4', pageShade: '#d9c49e',
  copper: '#d9824a', copperShade: '#b2602e', copperLine: '#58280e', copperHi: '#ffc79a',
  iron: '#6b6672', ironShade: '#524d5a', ironLine: '#26232c', ironHi: '#9a94a4',
  rack: '#a8703f', rackShade: '#835428', rackLine: '#45260f',
  cup: '#df8f86', cupShade: '#bd6c66', cupLine: '#64282a', cupBand: '#b4505c', cupIn: '#7a3a3c',
  mouse: '#b9a596', mouseShade: '#98837a', mouseLine: '#4e3d36', mouseIn: '#f2a0a8',
  cap: '#6e86b8', capShade: '#55699a', capLine: '#283656',
  brass: '#e0ac45', brassShade: '#b07f22', brassLine: '#6a4810',
  // Puffy the steam cloud
  cloud: '#fbf7f0', cloudShade: '#dcd3c8', cloudLine: '#8a7d70', cloudEye: '#3a2e2a',
  ribbon: '#e9504b', ribbonShade: '#c23a37', ribbonLine: '#6e1c1a', ring: '#ffd96a', ringLine: '#8a5a10',
  // finish
  door: '#a8703f', doorShade: '#835428', doorLine: '#45260f', frame: '#c48a52', frameShade: '#9c673a',
  warm0: '#fff8e0', warm1: '#ffd77a', warm2: '#f0a24a', shelf: '#b9783c',
  // hearts
  heart: '#ff5a6e', heartShade: '#e03a52', heartLine: '#8a1f33', heartEmpty: '#a7a3c4',
  // jar
  glass: '#9cc4d8', glassLine: '#4f7890', cloth: '#e9504b', clothShade: '#c23a37', clothLine: '#6e1c1a', string: '#e8cf9a', stringLine: '#7a5a2a',
  // icon
  cran: '#a8304f', cran2: '#5a1030', cranBg: '#4a0c26', frost: '#cfe8f6', frostLine: '#8fb0c8',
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
let _id = 0, PFX = 'a';
const uid = () => `${PFX}${++_id}`;

// Union of paths with a one-step cel shade (fill shifted up-left so the shade sits lower-right),
// optional inner art (clipped) + highlight; the outline is drawn UNDER the fill as a fat stroke, so
// unions of several paths get one clean silhouette outline (no seams between parts).
function shape(ds, fill, shade, lineC, opt = {}) {
  if (!Array.isArray(ds)) ds = [ds];
  const sw = opt.sw ?? 3;
  const [ox, oy] = opt.off ?? [-4, -4];
  const id = uid();
  let s = '';
  if (sw) s += ds.map((d) => `<path d="${d}" fill="${lineC}" stroke="${lineC}" stroke-width="${sw * 2}" stroke-linejoin="round"/>`).join('');
  s += `<clipPath id="${id}">${ds.map((d) => `<path d="${d}"/>`).join('')}</clipPath><g clip-path="url(#${id})">`;
  s += ds.map((d) => `<path d="${d}" fill="${shade || fill}"/>`).join('');
  if (shade) s += `<g transform="translate(${ox} ${oy})">${ds.map((d) => `<path d="${d}" fill="${fill}"/>`).join('')}</g>`;
  if (opt.inner) s += opt.inner;
  if (opt.hi) {
    const [hx, hy, hrx, hry, r = 0] = opt.hi;
    s += `<ellipse cx="${hx}" cy="${hy}" rx="${hrx}" ry="${hry}" transform="rotate(${r} ${hx} ${hy})" fill="#fff" opacity="${opt.hiOp ?? 0.6}"/>`;
  }
  return s + `</g>`;
}
const line = (d, c, w, extra = '') =>
  `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
// a "tube": dark outline stroke + lighter core stroke
const tube = (d, core, lineC, w, sw = 3) => line(d, lineC, w + sw * 2) + line(d, core, w);
function radial(cx, cy, r, stops) {
  const id = uid();
  return [`url(#${id})`, `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}" gradientUnits="userSpaceOnUse">` +
    stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('') + `</radialGradient>`];
}
function linear(x1, y1, x2, y2, stops) {
  const id = uid();
  return [`url(#${id})`, `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" gradientUnits="userSpaceOnUse">` +
    stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('') + `</linearGradient>`];
}
function glow(cx, cy, r, col, a0 = 0.6, a1 = 0.25) {
  const [u, def] = radial(cx, cy, r, [[0, col, a0], [0.5, col, a1], [1, col, 0]]);
  return def + `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${u}"/>`;
}
function softPoly(pts, k = 0.2) {
  const mid = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  let d = '';
  pts.forEach((p, i) => {
    const prev = pts[(i - 1 + pts.length) % pts.length], next = pts[(i + 1) % pts.length];
    const a = mid(p, prev, k), b = mid(p, next, k);
    d += (i ? 'L' : 'M') + f(a[0]) + ' ' + f(a[1]) + 'Q' + f(p[0]) + ' ' + f(p[1]) + ' ' + f(b[0]) + ' ' + f(b[1]);
  });
  return d + 'Z';
}
// a tapered ribbon along a polyline of points [x, y], width w0 -> w1 (closed path)
function ribbon(pts, w0, w1) {
  const n = pts.length, L = [], R = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const w = (w0 + (w1 - w0) * (i / (n - 1))) / 2;
    L.push([pts[i][0] - dy * w, pts[i][1] + dx * w]);
    R.push([pts[i][0] + dy * w, pts[i][1] - dx * w]);
  }
  return softPoly(L.concat(R.reverse()), 0.35);
}
// sample a cubic bezier into n points
function bez(p0, p1, p2, p3, n = 9) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), u = 1 - t;
    out.push([0, 1].map((k) => u * u * u * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * p3[k]));
  }
  return out;
}
const heartPath = (cx, cy, r) => {
  const s = r * 1.02, oy = 0.04;
  const p = (x, y) => `${f(cx + x * s)} ${f(cy + (y + oy) * s)}`;
  return `M${p(0, 0.92)}C${p(-0.38, 0.66)} ${p(-1, 0.24)} ${p(-1, -0.3)}C${p(-1, -0.74)} ${p(-0.64, -0.98)} ${p(-0.32, -0.98)}` +
    `C${p(-0.14, -0.98)} ${p(0, -0.86)} ${p(0, -0.62)}C${p(0, -0.86)} ${p(0.14, -0.98)} ${p(0.32, -0.98)}` +
    `C${p(0.64, -0.98)} ${p(1, -0.74)} ${p(1, -0.3)}C${p(1, 0.24)} ${p(0.38, 0.66)} ${p(0, 0.92)}Z`;
};

// several tubes (polylines) sharing one outline: all outline strokes first, then all core strokes
function tubes(list, lineC, sw = 3) {
  let o = '', c = '';
  for (const [d, core, w] of list) { o += line(d, lineC, w + sw * 2); c += line(d, core, w); }
  return o + c;
}
const pt = (p) => `${f(p[0])} ${f(p[1])}`;
const rot = (x, y, a) => { const c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; };

// ================================================================= MOCHI (128 x 128, facing right)
// head: a soft, wide frog head x 44..108, y 40..90; body: round belly x 31..93, y 60..108 -> one silhouette
const HEAD = 'M44 66C44 46 58 40 78 40C98 40 108 50 108 64C108 80 100 90 84 90C62 90 44 84 44 66Z';
const BODY = ell(62, 84, 31, 24);
const HIP = { near: [70, 99], far: [54, 99] };
const SHOULDER = { near: [80, 92], far: [66, 88] };
const LENS = [100, 50];
const EYE_N = [83, 66], EYE_F = [101, 63];
// hat: knitted dome + cream rib band (front of the band = lens spot) + pom-pom
const BAND = 'M42 42Q72 52 106 44Q110.5 49.5 106 55Q72 63 42 53Q38.5 47.5 42 42Z';
const DOME = 'M41 44C38 26 56 15 77 16C97 17 109 30 106 45Q72 53 41 44Z';
const DOME_AIR = 'M41 44C38 33 42 24 35 17C52 14 70 15 80 17C98 20 109 30 106 45Q72 53 41 44Z';

// leg: hip -> knee (bulges forward) -> ankle, then a long frog foot with three orange toe pads.
// ang = foot direction in degrees (0 = flat, toes forward; positive = toes tipping down).
function leg(hip, ank, ang, far) {
  const [hx, hy] = hip, [ax, ay] = ank;
  const dx = ax - hx, dy = ay - hy, L = Math.hypot(dx, dy) || 1;
  let nx = -dy / L, ny = dx / L;
  if (nx * 0.6 - ny * 0.8 < 0) { nx = -nx; ny = -ny; }   // the knee folds forward / up, never below the feet
  const bulge = Math.max(3, 19 - L * 0.42);
  const K = [(hx + ax) / 2 + nx * bulge, Math.max(92, Math.min(113, (hy + ay) / 2 + ny * bulge))];
  const c = far ? P.bodyShade : P.body;
  let s = tubes([[`M${hx} ${hy}L${pt(K)}`, c, 12], [`M${pt(K)}L${ax} ${ay}`, c, 8]], P.line, 3);
  if (!far) s += line(`M${f(hx + 2)} ${f(hy - 3)}L${f(K[0] - 1)} ${f(K[1] - 3)}`, '#ffffff', 2, ' opacity="0.3"');
  // foot (local frame: ankle at origin, +x along the foot)
  const a = ang * Math.PI / 180;
  const T = (x, y) => { const [u, v] = rot(x, y, a); return [ax + u, ay + v]; };
  const foot = `M${pt(T(-3, -3.4))}Q${pt(T(6, -4))} ${pt(T(12, -2))}L${pt(T(12.5, 3.2))}Q${pt(T(6, 4.2))} ${pt(T(-3, 3.6))}Q${pt(T(-6.5, 0))} ${pt(T(-3, -3.4))}Z`;
  const toes = [[14.5, -2.6, 2.5], [16.6, 0.8, 2.7], [14, 4, 3]];
  s += toes.map(([x, y]) => line(`M${pt(T(9, 0.5))}L${pt(T(x, y))}`, P.line, 5)).join('');
  s += shape(foot, c, null, P.line, { sw: 2.4 });
  s += toes.map(([x, y]) => line(`M${pt(T(9, 0.5))}L${pt(T(x, y))}`, c, 2)).join('');
  s += toes.map(([x, y, r]) => { const q = T(x, y); return `<circle cx="${f(q[0])}" cy="${f(q[1])}" r="${r}" fill="${far ? P.toeShade : P.toe}" stroke="${P.toeLine}" stroke-width="2"/>`; }).join('');
  if (!far) s += (() => { const q = T(16, -0.2); return `<circle cx="${f(q[0])}" cy="${f(q[1])}" r="0.9" fill="#fff" opacity="0.7"/>`; })();
  return s;
}
// arm: polyline from the shoulder, ending in a little hand with two orange finger pads
function arm(pts, far) {
  const c = far ? P.bodyShade : P.body;
  const d = 'M' + pts.map(pt).join('L');
  const [hx, hy] = pts[pts.length - 1], [px, py] = pts[pts.length - 2];
  const a = Math.atan2(hy - py, hx - px);
  const p1 = [hx + Math.cos(a - 0.6) * 4.2, hy + Math.sin(a - 0.6) * 4.2], p2 = [hx + Math.cos(a + 0.6) * 4.2, hy + Math.sin(a + 0.6) * 4.2];
  let s = tubes([[d, c, 5.5]], P.line, 2.6);
  s += `<circle cx="${f(hx)}" cy="${f(hy)}" r="3.6" fill="${c}" stroke="${P.line}" stroke-width="2.4"/>`;
  s += [p1, p2].map((q) => `<circle cx="${f(q[0])}" cy="${f(q[1])}" r="1.9" fill="${far ? P.toeShade : P.toe}" stroke="${P.toeLine}" stroke-width="1.3"/>`).join('');
  return s;
}
// frog eye: a green dome with the eye inside; expr = open | bump (> <) | happy (^ ^)
function eye(c, r, expr, near) {
  const [x, y] = c;
  let s = shape(circ(x, y, r), P.body, P.bodyShade, P.line, { sw: near ? 2.8 : 2.4, off: [-1.6, -2] });
  const w = r * 0.76;
  if (expr === 'open') {
    s += `<circle cx="${x}" cy="${f(y + 0.4)}" r="${f(w)}" fill="${P.eyeW}" stroke="${P.line}" stroke-width="1.4"/>`;
    s += `<circle cx="${f(x + w * 0.26)}" cy="${f(y + w * 0.16)}" r="${f(w * 0.66)}" fill="${P.pupil}"/>`;
    s += `<circle cx="${f(x + w * 0.02)}" cy="${f(y - w * 0.18)}" r="${f(w * 0.26)}" fill="#fff"/>`;
    s += `<circle cx="${f(x + w * 0.5)}" cy="${f(y + w * 0.45)}" r="${f(w * 0.11)}" fill="#fff" opacity="0.9"/>`;
  } else if (expr === 'bump') {
    const k = w * 0.7;
    s += near ? line(`M${f(x - k)} ${f(y - k)}L${f(x + k * 0.8)} ${y}L${f(x - k)} ${f(y + k)}`, P.pupil, 2.6)
      : line(`M${f(x + k)} ${f(y - k)}L${f(x - k * 0.8)} ${y}L${f(x + k)} ${f(y + k)}`, P.pupil, 2.2);
  } else if (expr === 'happy') {
    s += line(`M${f(x - w * 0.8)} ${f(y + w * 0.3)}Q${x} ${f(y - w * 0.9)} ${f(x + w * 0.8)} ${f(y + w * 0.3)}`, P.pupil, near ? 2.8 : 2.3);
  }
  return s;
}
function mouth(expr) {
  if (expr === 'open') return line('M77 83Q91 91.5 103 78.5', P.line, 2.4);
  if (expr === 'icon') return line('M77 86Q91 77 103 82', P.line, 2.6);
  if (expr === 'air') return `<ellipse cx="93" cy="84" rx="3.8" ry="4.2" fill="${P.mouth}" stroke="${P.line}" stroke-width="1.8"/>` +
    `<ellipse cx="93" cy="85.8" rx="2.2" ry="1.4" fill="${P.tongue}"/>`;
  if (expr === 'bump') return line('M79 84q2.5 -2.4 5 0t5 0t5 0t5 0t4 -1', P.line, 2.2);
  const m = 'M77 81Q91 97 104 77Q91 85.5 77 81Z';
  const id = uid();
  return `<clipPath id="${id}"><path d="${m}"/></clipPath><path d="${m}" fill="${P.mouth}"/>` +
    `<g clip-path="url(#${id})"><ellipse cx="91" cy="91" rx="6" ry="4" fill="${P.tongue}"/></g>` +
    `<path d="${m}" fill="none" stroke="${P.line}" stroke-width="2" stroke-linejoin="round"/>`;
}
function hat(pose) {
  let s = '';
  const dome = pose === 'air' ? DOME_AIR : DOME;
  const pom = pose === 'air' ? [33, 16] : [58, 16];
  // knit ribs on the dome
  const ribs = line('M52 46C50 34 56 25 64 19M66 49C66 36 70 26 76 18M82 50C84 38 88 28 90 19M96 48C99 40 100 32 98 25', P.hatShade, 2.2, ' opacity="0.85"');
  s += shape(dome, P.hat, P.hatShade, P.hatLine, { off: [-4, -4], inner: ribs, hi: [70, 24, 8, 2.6, -10], hiOp: 0.35 });
  s += shape(circ(pom[0], pom[1], 7), P.pom, P.pomShade, P.pomLine, { sw: 2.6, off: [-1.8, -1.8], hi: [pom[0] - 2.5, pom[1] - 3, 2.6, 1.6, -30], hiOp: 0.9 });
  const ribLines = [48, 56, 64, 72, 80, 88, 96].map((x) => { const t = (x - 42) / 64; const y0 = 42 + 10 * 4 * t * (1 - t) * 0.95 + (2 * t) - 0.5; return `M${x} ${f(y0 + 3)}v${f(6.5)}`; }).join('');
  s += shape(BAND, P.rib, P.ribShade, P.ribLine, { sw: 2.6, off: [0, -2.5], inner: line(ribLines, P.ribShade, 1.6) });
  return s;
}
function lens() {
  return shape(circ(LENS[0], LENS[1], 7), P.bezel, P.bezelShade, P.bezelLine, { sw: 2, off: [-1, -1] }) +
    `<circle cx="${LENS[0]}" cy="${LENS[1]}" r="4.5" fill="${P.lens}" stroke="${P.bezelShade}" stroke-width="0.8"/>` +
    `<circle cx="${LENS[0] - 1.6}" cy="${LENS[1] - 1.6}" r="1.5" fill="#fff"/>`;
}
function puff() {
  const ds = [circ(113, 38, 4.6), circ(118.5, 32.5, 5), circ(121.5, 25.5, 3.6), circ(114.5, 28, 3.2)];
  return shape(ds, P.steam, P.steamShade, P.steamLine, { sw: 1.6, off: [-1.2, -1.2], hi: [116, 30, 1.8, 1, -30], hiOp: 0.9 });
}
// pose: 0..3 (run), 'air', 'bump', 'happy', 'icon'
function mochi(pose, prefix) {
  PFX = prefix; _id = 0;
  let L, A, expr;
  // legs: [ankle, foot angle] near / far; arms: polylines from the shoulder
  if (typeof pose === 'number') {
    L = [
      { near: [[84, 112], 0], far: [[38, 104], 38] },
      { near: [[68, 112], 0], far: [[58, 103], 26] },
      { near: [[42, 104], 38], far: [[80, 112], 0] },
      { near: [[62, 103], 26], far: [[54, 112], 0] },
    ][pose];
    A = [
      { near: [[80, 92], [70, 98]], far: [[66, 88], [80, 84]] },
      { near: [[80, 92], [86, 99]], far: [[66, 88], [70, 96]] },
      { near: [[80, 92], [94, 89]], far: [[66, 88], [58, 94]] },
      { near: [[80, 92], [86, 99]], far: [[66, 88], [70, 96]] },
    ][pose];
    expr = 'open';
  } else if (pose === 'air') {
    L = { near: [[28, 104], 168], far: [[34, 94], 196] };
    A = { near: [[80, 92], [96, 96], [110, 92]], far: [[66, 88], [52, 78], [44, 70]] };
    expr = 'air';
  } else if (pose === 'bump') {
    L = { near: [[76, 112], 0], far: [[52, 112], 0] };
    A = { near: [[80, 92], [92, 90], [100, 98]], far: [[66, 88], [58, 94]] };
    expr = 'bump';
  } else {
    L = { near: [[76, 112], 0], far: [[52, 112], 0] };
    A = { near: [[80, 93], [96, 96], [112, 82]], far: [[60, 80], [46, 68], [38, 52]] };
    expr = pose === 'icon' ? 'icon' : 'happy';
  }
  let s = '';
  s += arm(A.far, true);
  s += leg(HIP.far, L.far[0], L.far[1], true);
  // head + body as one silhouette; cream throat/belly, back spots and a highlight inside
  s += shape([HEAD, BODY], P.body, P.bodyShade, P.line, { off: [-5, -5],
    inner: `<path d="${ell(88, 93, 19, 11)}" fill="${P.belly}"/><path d="${ell(76, 101, 16, 8)}" fill="${P.belly}"/>` +
      `<path d="${ell(84, 102, 13, 6)}" fill="${P.bellyShade}" opacity="0.7"/>` +
      [[40, 76, 3.4], [47, 68, 2.4], [37, 88, 2.4], [50, 96, 1.8]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${P.bodyShade}" opacity="0.75"/>`).join('') +
      `<path d="${ell(52, 62, 6, 2.6)}" transform="rotate(-38 52 62)" fill="#fff" opacity="0.4"/>` });
  s += leg(HIP.near, L.near[0], L.near[1], false);
  s += arm(A.near, false);
  // hat (askew on a bump: rotated around the lens so the lens stays put)
  s += pose === 'bump' ? `<g transform="rotate(-7 ${LENS[0]} ${LENS[1]})">${hat(pose)}</g>` : hat(pose);
  // face
  s += eye(EYE_F, 8.5, expr === 'air' || expr === 'icon' ? 'open' : expr, false);
  s += lens();
  s += eye(EYE_N, 12.5, expr === 'air' || expr === 'icon' ? 'open' : expr, true);
  s += `<ellipse cx="71" cy="82.5" rx="4.8" ry="3" fill="${P.cheek}" opacity="0.75"/>`;
  s += mouth(expr);
  if (pose === 'bump') s += puff();
  return s;
}

// ================================================================= SNOWFLAKES (64 x 64, centred (32,32), r <= 27)
// Six identical arms (one arm drawn in a local frame pointing up from the centre, rotated 6x).
// Arm strokes: icy outline stroke under a white core stroke; filled arm parts: outline stroke under a white fill.
function flakeSvg(kind, prefix) {
  PFX = prefix; _id = 0;
  const [tint, ol, deep] = P.flake[kind];
  let s = glow(32, 32, 27, tint, 0.5, 0.2);
  let strokes = [], fills = [], gems = '';
  if (kind === 0) { // branched fern tips
    strokes = [['M0 -6V-22.5', 3.6], ['M0 -11.5L-6.2 -16.8M0 -11.5L6.2 -16.8', 2.8], ['M0 -17.5L-4.4 -21.6M0 -17.5L4.4 -21.6', 2.4]];
    gems = `<path d="M0 -8.4L1.8 -6.4L0 -4.4L-1.8 -6.4Z" fill="${tint}"/>`;
  } else if (kind === 1) { // hex plate centre with plate tips
    strokes = [['M0 -8V-19', 3.8], ['M-4.6 -14.5L4.6 -14.5', 2.6]];
    const hex = (cy, r) => 'M' + [0, 1, 2, 3, 4, 5].map((i) => pt([r * Math.sin(i * Math.PI / 3), cy - r * Math.cos(i * Math.PI / 3)])).join('L') + 'Z';
    fills = [hex(-21, 4.4)];
    gems = `<path d="${hex(-21, 2)}" fill="${tint}"/>`;
  } else { // star with round dots
    fills = [`M0 -21L3.6 -11L0 -6L-3.6 -11Z`, circ(0, -22.3, 3.1)];
    strokes = [];
    gems = `<circle cx="0" cy="-22.3" r="1.5" fill="${tint}"/><circle cx="${f(15 * Math.sin(Math.PI / 6))}" cy="${f(-15 * Math.cos(Math.PI / 6))}" r="2.3" fill="#fff" stroke="${ol}" stroke-width="1.4"/>`;
  }
  const armO = strokes.map(([d, w]) => line(d, ol, w + 3)).join('') + fills.map((d) => `<path d="${d}" fill="${ol}" stroke="${ol}" stroke-width="3" stroke-linejoin="round"/>`).join('');
  const armF = strokes.map(([d, w]) => line(d, '#ffffff', w)).join('') + fills.map((d) => `<path d="${d}" fill="#ffffff"/>`).join('') + gems;
  const six = (g) => [0, 60, 120, 180, 240, 300].map((a) => `<g transform="translate(32 32) rotate(${a})">${g}</g>`).join('');
  s += six(armO);
  // centre disc (outline) — drawn between outline and fill passes so arms join it seamlessly
  const cr = kind === 1 ? 10.5 : 8.2;
  if (kind === 1) {
    const hx = 'M' + [0, 1, 2, 3, 4, 5].map((i) => pt([32 + cr * Math.cos(i * Math.PI / 3), 32 + cr * Math.sin(i * Math.PI / 3)])).join('L') + 'Z';
    s += `<path d="${hx}" fill="${ol}" stroke="${ol}" stroke-width="3" stroke-linejoin="round"/>`;
    s += six(armF);
    s += `<path d="${hx}" fill="#ffffff"/>`;
  } else {
    s += `<circle cx="32" cy="32" r="${cr + 1.5}" fill="${ol}"/>`;
    s += six(armF);
    s += `<circle cx="32" cy="32" r="${cr}" fill="#ffffff"/>`;
  }
  // soft inner fill + tiny happy face
  s += `<circle cx="32" cy="32" r="${f(cr - 2.2)}" fill="${tint}" opacity="0.45"/>`;
  s += `<circle cx="29.7" cy="31" r="1.25" fill="${deep}"/><circle cx="34.3" cy="31" r="1.25" fill="${deep}"/>`;
  s += line('M30 33.6Q32 35.6 34 33.6', deep, 1.2);
  s += `<circle cx="28.4" cy="33.6" r="0.9" fill="#ff8fb0" opacity="0.8"/><circle cx="35.6" cy="33.6" r="0.9" fill="#ff8fb0" opacity="0.8"/>`;
  return s;
}

// ================================================================= OBSTACLES
// a ceramic bowl seen from the side: rim line at rimY, half width hw, depth d; front rim lip; optional interior
function bowl(cx, rimY, hw, d, c, cs, cl, interior) {
  const body = `M${cx - hw} ${rimY}C${cx - hw} ${f(rimY + d * 0.95)} ${f(cx - hw * 0.5)} ${rimY + d} ${cx} ${rimY + d}C${f(cx + hw * 0.5)} ${rimY + d} ${cx + hw} ${f(rimY + d * 0.95)} ${cx + hw} ${rimY}Z`;
  const ry = hw * 0.16;
  let s = '';
  if (interior) s += shape(ell(cx, rimY, hw, ry), cs, null, cl, { sw: 3 });
  s += shape(body, c, cs, cl, { off: [-hw * 0.14, -3],
    inner: line(`M${cx - hw} ${f(rimY + d * 0.32)}Q${cx} ${f(rimY + d * 0.5)} ${cx + hw} ${f(rimY + d * 0.32)}`, '#fff3dc', 3, ' opacity="0.55"') +
      `<ellipse cx="${f(cx - hw * 0.55)}" cy="${f(rimY + d * 0.55)}" rx="${f(hw * 0.07)}" ry="${f(d * 0.18)}" fill="#fff" opacity="0.4"/>` });
  // rim lip (front half of the rim ellipse)
  s += `<path d="M${cx - hw} ${rimY}Q${cx} ${f(rimY + ry * 2)} ${cx + hw} ${rimY}" fill="none" stroke="${cl}" stroke-width="7" stroke-linecap="round"/>`;
  s += `<path d="M${cx - hw} ${rimY}Q${cx} ${f(rimY + ry * 2)} ${cx + hw} ${rimY}" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/>`;
  return s;
}
function vent0() { // wobbly stack of three mixing bowls + wooden spoon, 160 x 124, bottom = 124
  PFX = 'v0'; _id = 0;
  let s = '';
  // wooden spoon handle behind the top bowl's front
  const spoonBack = tube('M78 30L130 4', P.wood, P.woodLine, 6, 2.6);
  s += `<g transform="rotate(-5 78 40)">` + shape(ell(78, 22, 32, 5.6), P.dblueShade, null, P.dblueLine, { sw: 3 }) + spoonBack +
    bowl(78, 22, 32, 26, P.dblue, P.dblueShade, P.dblueLine, false) + `</g>`;
  s += `<g transform="rotate(3.5 80 60)">` + bowl(80, 46, 47, 32, P.mustard, P.mustardShade, P.mustardLine, false) + `</g>`;
  s += bowl(80, 74, 66, 42, P.terra, P.terraShade, P.terraLine, false);
  s += shape(rrect(50, 112, 60, 9.5, 3), P.terraShade, null, P.terraLine, { sw: 2.5 });
  return s;
}
function book(x, y, w, h, c, cs, cl) {
  let s = shape(rrect(x, y, w, h, 3.5), c, cs, cl, { off: [-2, -2.5] });
  s += `<rect x="${x + w - 9}" y="${f(y + 3.5)}" width="6" height="${f(h - 7)}" rx="1.5" fill="${P.page}" stroke="${cl}" stroke-width="1.3"/>`;
  s += line(`M${x + 9} ${y + 2}V${y + h - 2}M${x + 14} ${y + 2}V${y + h - 2}`, cs, 2.2);
  return s;
}
function vent1() { // sleepy teapot on two plain cookbooks, 100 x 156, bottom = 156
  PFX = 'v1'; _id = 0;
  let s = '';
  s += book(4, 135, 92, 18.5, P.bookA, P.bookAS, P.bookAL);
  s += `<g transform="rotate(-2 50 126)">` + book(11, 118, 78, 18, P.bookB, P.bookBS, P.bookBL) + `</g>`;
  // steam curl from the spout
  s += tube('M93 48C99 40 87 36 92 28C96 22 90 18 93 12', P.steam, P.steamLine, 3.6, 1.4);
  // handle (left) and spout (right)
  s += tube('M22 74C4 72 2 104 20 104', P.plum, P.plumLine, 7, 3);
  s += shape('M74 96C84 94 86 78 92 60Q96 56 97 62C96 76 92 98 78 110Z', P.plum, P.plumShade, P.plumLine, { off: [-2, -2] });
  // body
  s += shape(ell(48, 86, 33, 31), P.plum, P.plumShade, P.plumLine, { off: [-6, -5],
    inner: [[28, 104], [48, 112], [68, 104], [24, 82], [72, 80]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="${P.plumDot}"/>`).join('') +
      line('M16 70Q48 62 80 70', P.plumShade, 3.4),
    hi: [30, 66, 7, 3.6, -30], hiOp: 0.45 });
  // lid + knob
  s += shape('M26 57Q48 40 70 57Q48 62 26 57Z', P.plum, P.plumShade, P.plumLine, { off: [-2, -2] });
  s += shape(circ(48, 42, 5.5), P.plum, P.plumShade, P.plumLine, { sw: 2.6, off: [-1.4, -1.4], hi: [46, 40, 1.8, 1, 0], hiOp: 0.6 });
  // sleepy face
  s += line('M33 86Q38 90.5 43 86M53 86Q58 90.5 63 86', P.plumLine, 2.4);
  s += line('M44 95Q48 98.5 52 95', P.plumLine, 2);
  s += `<ellipse cx="31" cy="93" rx="4" ry="2.4" fill="#ff8fb0" opacity="0.6"/><ellipse cx="65" cy="93" rx="4" ry="2.4" fill="#ff8fb0" opacity="0.6"/>`;
  // a tiny "z" curl of sleep (as a line, not text)
  s += line('M70 44h5l-5 5h5', P.plumLine, 1.6, ' opacity="0.7"');
  return s;
}
function chain(x, y0, y1) {
  let s = '';
  for (let y = y0, i = 0; y < y1; y += 7, i++) {
    s += i % 2
      ? `<rect x="${x - 1.5}" y="${y}" width="3" height="9" rx="1.5" fill="${P.ironHi}" stroke="${P.ironLine}" stroke-width="1.6"/>`
      : `<rect x="${x - 3.2}" y="${y}" width="6.4" height="9" rx="3.2" fill="none" stroke="${P.ironLine}" stroke-width="4"/><rect x="${x - 3.2}" y="${y}" width="6.4" height="9" rx="3.2" fill="none" stroke="${P.iron}" stroke-width="1.8"/>`;
  }
  return s;
}
function hook(x, y) { // S-hook hanging from the bar at (x, y), ends at y + 12
  return tube(`M${x} ${y}V${y + 6}Q${x} ${y + 12} ${x + 4} ${y + 11}`, P.ironHi, P.ironLine, 2.4, 1.4);
}
function pot(cx, top, w, h) { // copper pot hanging by its two ear loops
  let s = '';
  s += tube(`M${cx - w / 2 + 5} ${top + 4}Q${cx} ${top - 16} ${cx + w / 2 - 5} ${top + 4}`, P.ironHi, P.ironLine, 3, 1.6);
  s += tube(`M${cx - w / 2 + 1} ${top + 13}h-5.5q-2.5 0 -2.5 4v2q0 4 2.5 4h5.5M${cx + w / 2 - 1} ${top + 13}h5.5q2.5 0 2.5 4v2q0 4 -2.5 4h-5.5`, P.copper, P.copperLine, 3, 1.5);
  s += shape(`M${cx - w / 2} ${top + 4}H${cx + w / 2}V${top + h - 10}Q${cx + w / 2} ${top + h} ${cx + w / 2 - 10} ${top + h}H${cx - w / 2 + 10}Q${cx - w / 2} ${top + h} ${cx - w / 2} ${top + h - 10}Z`,
    P.copper, P.copperShade, P.copperLine, { off: [-w * 0.16, 0],
      inner: line(`M${cx - w / 2} ${top + h * 0.45}H${cx + w / 2}`, P.copperShade, 2.4) + `<rect x="${f(cx - w * 0.32)}" y="${top + 10}" width="${f(w * 0.08)}" height="${f(h * 0.55)}" rx="2" fill="${P.copperHi}" opacity="0.8"/>` });
  s += shape(rrect(cx - w / 2 - 4, top, w + 8, 7, 3.5), P.copper, P.copperShade, P.copperLine, { sw: 2.6, off: [0, -2], hi: [cx - w * 0.2, top + 2.4, w * 0.18, 1.1, 0], hiOp: 0.7 });
  return s;
}
function sign0() { // short wooden pot rack on two chains with two copper pots and a ladle, 160 x 132, bottom = 132
  PFX = 's0'; _id = 0;
  let s = '';
  s += chain(24, 0, 30) + chain(136, 0, 30);
  s += hook(40, 42) + hook(82, 42) + hook(120, 42);
  // ladle: handle from the hook down, round bowl at the bottom
  s += tube('M86 53V108', P.ironHi, P.ironLine, 4, 2);
  s += shape('M71 110H101Q101 128 86 128Q71 128 71 110Z', P.ironHi, P.iron, P.ironLine, { off: [-3, -2] });
  s += pot(44, 56, 46, 44);
  s += pot(122, 56, 36, 34);
  // the bar
  s += shape(rrect(6, 30, 148, 13, 6), P.rack, P.rackShade, P.rackLine, { off: [0, -3],
    inner: line('M14 35Q40 33 70 36T146 35', P.rackShade, 1.6) + `<circle cx="24" cy="36.5" r="2.4" fill="${P.ironShade}"/><circle cx="136" cy="36.5" r="2.4" fill="${P.ironShade}"/>` });
  return s;
}
function sign1() { // sleepy mouse in a hanging teacup, 110 x 140, bottom = 140
  PFX = 's1'; _id = 0;
  let s = '';
  // hook at the top + two strings to the rim
  s += tube('M55 0V6Q55 13 49 12', P.brass, P.brassLine, 3, 1.6);
  s += line('M55 12L14 66M55 12L96 66', P.cupLine, 2.2);
  s += `<circle cx="55" cy="12" r="3.2" fill="${P.brass}" stroke="${P.brassLine}" stroke-width="1.6"/>`;
  // handle (right)
  s += tube('M93 76C109 74 109 104 90 104', P.cup, P.cupLine, 6, 3);
  // cup interior (back of the rim)
  s += shape(ell(55, 66, 41, 8), P.cupIn, null, P.cupLine, { sw: 3 });
  // mouse: ears, head, nightcap, paws on the rim
  s += shape([circ(38, 40, 9.5), circ(73, 40, 9.5)], P.mouse, P.mouseShade, P.mouseLine, { sw: 2.6, off: [-1.5, -1.5] });
  s += `<circle cx="38.5" cy="41" r="5.4" fill="${P.mouseIn}"/><circle cx="72.5" cy="41" r="5.4" fill="${P.mouseIn}"/>`;
  s += shape(ell(55, 58, 19, 16), P.mouse, P.mouseShade, P.mouseLine, { off: [-3, -3], hi: [46, 49, 4, 2, -30], hiOp: 0.45 });
  // nightcap flopping to the left
  s += shape('M42 46Q50 32 66 38Q70 42 68 46Q56 42 42 46Z', P.cap, P.capShade, P.capLine, { sw: 2.4 });
  s += shape('M50 36Q40 26 26 32Q34 36 40 44Z', P.cap, P.capShade, P.capLine, { sw: 2.4 });
  s += shape(circ(25, 33, 4.2), P.page, P.pageShade, P.capLine, { sw: 2 });
  // face (eyes closed, small smile, pink nose, whiskers)
  s += line('M44 58Q48 61.5 52 58M58 58Q62 61.5 66 58', P.mouseLine, 2.2);
  s += `<ellipse cx="55" cy="64" rx="2.6" ry="2" fill="#e8707a" stroke="${P.mouseLine}" stroke-width="1"/>`;
  s += line('M52 67Q55 69.5 58 67', P.mouseLine, 1.6);
  s += line('M43 63L33 61M43 65.5L33 67M67 63L77 61M67 65.5L77 67', P.mouseLine, 1.2, ' opacity="0.7"');
  s += `<ellipse cx="45" cy="64" rx="3.2" ry="2" fill="#ff8fb0" opacity="0.6"/><ellipse cx="65" cy="64" rx="3.2" ry="2" fill="#ff8fb0" opacity="0.6"/>`;
  // cup body (front), its top edge = the front of the rim; paws and tail over the rim
  const cupD = 'M14 66Q55 82 96 66C96 96 86 120 70 126H40C24 120 14 96 14 66Z';
  s += shape(cupD, P.cup, P.cupShade, P.cupLine, { off: [-7, -3],
    inner: line('M15 84Q55 100 95 84', P.cupBand, 5) + [30, 46, 64, 80].map((x, i) => `<circle cx="${x}" cy="${[100, 106, 106, 100][i]}" r="2.6" fill="${P.cupBand}" opacity="0.8"/>`).join(''),
    hi: [24, 88, 3, 9, 10], hiOp: 0.35 });
  s += `<path d="M14 66Q55 82 96 66" fill="none" stroke="${P.cupLine}" stroke-width="6.5" stroke-linecap="round"/><path d="M14 66Q55 82 96 66" fill="none" stroke="#efaaa2" stroke-width="2.4" stroke-linecap="round"/>`;
  s += shape([ell(44, 72.5, 5, 3.6), ell(66, 72.5, 5, 3.6)], P.mouse, P.mouseShade, P.mouseLine, { sw: 2.2, off: [-1, -1] });
  s += tube('M82 70C90 72 88 84 80 84C74 84 76 78 80 78', P.mouseIn, P.mouseLine, 2.6, 1.4);
  // foot of the cup
  s += shape(rrect(36, 125, 38, 12, 4), P.cupShade, null, P.cupLine, { sw: 3 });
  return s;
}

// ================================================================= PUFFY THE STEAM CLOUD (128 x 96)
// body centre (64,36); ring centre (64,87.5) r 4.5, its bottom (the hook point) at y 92
function drone() {
  PFX = 'dr'; _id = 0;
  let s = '';
  // ribbon from the cloud to the ring
  s += tube('M64 60Q58 68 64 75Q69 80 64 83', P.ribbon, P.ribbonLine, 3.6, 1.6);
  s += `<circle cx="64" cy="87.5" r="4.5" fill="none" stroke="${P.ringLine}" stroke-width="5.2"/><circle cx="64" cy="87.5" r="4.5" fill="none" stroke="${P.ring}" stroke-width="2.4"/>`;
  // cloud body: puffs
  const puffs = [circ(64, 34, 25), circ(40, 42, 17), circ(88, 42, 17), circ(48, 22, 14), circ(80, 22, 14), circ(24, 50, 10), circ(104, 50, 10), ell(64, 52, 42, 10)];
  s += shape(puffs, P.cloud, P.cloudShade, P.cloudLine, { off: [-4, -5],
    hi: [48, 15, 6, 3, -30], hiOp: 0.9 });
  // little arms holding the ribbon
  s += tubes([['M46 56Q52 64 60 62', P.cloud, 5.5], ['M82 56Q76 64 68 62', P.cloud, 5.5]], P.cloudLine, 2.4);
  s += `<circle cx="61" cy="62" r="3.6" fill="${P.cloud}" stroke="${P.cloudLine}" stroke-width="2.2"/><circle cx="67" cy="62" r="3.6" fill="${P.cloud}" stroke="${P.cloudLine}" stroke-width="2.2"/>`;
  // face
  s += `<ellipse cx="54" cy="36" rx="5" ry="6.2" fill="${P.cloudEye}"/><ellipse cx="74" cy="36" rx="5" ry="6.2" fill="${P.cloudEye}"/>`;
  s += `<circle cx="52.4" cy="33.4" r="2.1" fill="#fff"/><circle cx="72.4" cy="33.4" r="2.1" fill="#fff"/><circle cx="55.6" cy="38.6" r="0.9" fill="#fff"/><circle cx="75.6" cy="38.6" r="0.9" fill="#fff"/>`;
  s += `<ellipse cx="46" cy="45" rx="4.6" ry="2.7" fill="#ff8f9c" opacity="0.6"/><ellipse cx="82" cy="45" rx="4.6" ry="2.7" fill="#ff8f9c" opacity="0.6"/>`;
  s += line('M59.5 45Q64 49.5 68.5 45', P.cloudEye, 2);
  return s;
}

// ================================================================= FINISH: open pantry door + glowing snowflake wreath (160 x 300)
function miniFlake(x, y, r, col, sw = 1.6) {
  let d = '';
  for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; d += `M${f(x - r * Math.sin(a))} ${f(y - r * Math.cos(a))}L${f(x + r * Math.sin(a))} ${f(y + r * Math.cos(a))}`; }
  return line(d, P.flake[0][1], sw + 2) + line(d, col, sw);
}
function finish() {
  PFX = 'fi'; _id = 0;
  let s = '';
  // wooden lintel joining the shelf (y 0..30)
  s += shape('M0 0H160V26Q80 32 0 26Z', P.door, P.doorShade, P.doorLine, { off: [0, -4],
    inner: line('M0 10H160', P.doorShade, 1.6) + [20, 60, 100, 140].map((x) => `<circle cx="${x}" cy="18" r="2" fill="${P.doorLine}"/>`).join('') });
  // door frame
  const frameO = 'M16 290V122Q16 108 30 108H130Q144 108 144 122V290Z';
  const frameI = 'M30 290V124H130V290Z';
  s += shape(frameO, P.frame, P.frameShade, P.doorLine, { off: [-3, -3] });
  // warm light inside, shelves with jars
  const [wu, wdef] = linear(0, 290, 0, 124, [[0, P.warm2], [0.55, P.warm1], [1, P.warm0]]);
  let jars = '';
  for (const [y, list] of [[168, [[40, 14, 18, '#e0485a'], [60, 12, 22, '#f0a24a'], [80, 16, 16, '#c9a8ff']]], [218, [[40, 16, 22, '#e8b04a'], [62, 12, 16, '#e0485a'], [82, 14, 20, '#9c6a3e']]]]) {
    jars += `<rect x="30" y="${y}" width="100" height="6" fill="${P.shelf}" stroke="${P.doorLine}" stroke-width="1.6"/>`;
    for (const [x, w, h, c] of list) {
      jars += `<rect x="${x}" y="${y - h}" width="${w}" height="${h}" rx="3" fill="${c}" stroke="${P.doorLine}" stroke-width="1.6"/>` +
        `<rect x="${x - 1}" y="${y - h - 4}" width="${w + 2}" height="5" rx="1.5" fill="#fff2dc" stroke="${P.doorLine}" stroke-width="1.4"/>` +
        `<rect x="${x + 2.5}" y="${y - h + 4}" width="2.4" height="${h - 8}" rx="1" fill="#fff" opacity="0.5"/>`;
    }
  }
  s += wdef + shape(frameI, '#ffe7a8', null, P.doorLine, { sw: 2, inner: `<path d="${frameI}" fill="${wu}"/>` + glow(64, 200, 60, '#ffffff', 0.45, 0.18) + jars +
    `<path d="M40 290L52 256H104L116 290Z" fill="#e0485a" opacity="0.7"/>` });
  // the door swung open on the right
  const leafD = 'M130 290V124L150 112V282Z';
  s += shape(leafD, P.door, P.doorShade, P.doorLine, { off: [-3, 0], inner: line('M140 130V276', P.doorShade, 2) +
    `<circle cx="135.5" cy="206" r="2.8" fill="${P.brass}" stroke="${P.brassLine}" stroke-width="1.4"/>` });
  // doorstep on the counter (y 270..300)
  s += shape(rrect(8, 286, 144, 14, 4), P.frame, P.frameShade, P.doorLine, { off: [0, -4], hi: [50, 289, 30, 1.4], hiOp: 0.45 });
  // glowing snowflake wreath above the door (centre (80,60))
  s += glow(80, 60, 62, '#fff4d0', 0.6, 0.26);
  s += line('M80 28V36', P.ribbonLine, 4.4) + line('M80 28V36', P.ribbon, 2);
  s += `<circle cx="80" cy="62" r="29" fill="none" stroke="${P.flake[0][1]}" stroke-width="15"/><circle cx="80" cy="62" r="29" fill="none" stroke="#e8f6ff" stroke-width="10"/>`;
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5 + 0.3, x = 80 + 29 * Math.cos(a), y = 62 + 29 * Math.sin(a);
    s += miniFlake(x, y, i % 2 ? 6 : 7.5, '#ffffff', i % 2 ? 1.8 : 2.2);
    if (i % 2) s += `<circle cx="${f(x)}" cy="${f(y)}" r="1.4" fill="${P.flake[i % 3][0]}"/>`;
  }
  // bow at the top of the wreath
  s += shape(['M80 38L68 31Q64 38 68 45Z', 'M80 38L92 31Q96 38 92 45Z'], P.ribbon, P.ribbonShade, P.ribbonLine, { sw: 2, off: [-1, -1] });
  s += shape(['M78 40L72 52L76 51Z', 'M82 40L88 52L84 51Z'], P.ribbon, P.ribbonShade, P.ribbonLine, { sw: 1.8 });
  s += `<circle cx="80" cy="38" r="3.4" fill="${P.ribbonShade}" stroke="${P.ribbonLine}" stroke-width="1.6"/>`;
  s += glow(80, 62, 20, '#fff6c8', 0.55, 0.2);
  for (const [x, y, r] of [[22, 46, 4], [138, 44, 4.5], [30, 96, 3], [132, 98, 3.4]])
    s += `<path d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z" fill="#fff6c8"/>`;
  return s;
}

// ================================================================= HEARTS (48 x 48)
function battery(full) {
  PFX = full ? 'hf' : 'he'; _id = 0;
  const d = heartPath(24, 25, 19);
  if (!full) return `<path d="${d}" fill="${P.heartEmpty}" fill-opacity="0.18" stroke="${P.heartEmpty}" stroke-opacity="0.5" stroke-width="3.4" stroke-linejoin="round"/>`;
  return shape(d, P.heart, P.heartShade, P.heartLine, { sw: 2.4, off: [-2.5, -3],
    hi: [15.5, 15.5, 4.6, 2.8, -35], hiOp: 0.85 }) + `<circle cx="22.5" cy="13.5" r="1.6" fill="#fff" opacity="0.8"/>`;
}

// ================================================================= SNOW JAR (64 x 80) — HUD combo meter frame
// The glass area x 14..50, y 22..66 is left fully transparent (nothing is drawn there) for the renderer's snow fill.
function lantern() {
  PFX = 'ln'; _id = 0;
  let s = '';
  // glass walls (outline only, outside the window) + shoulders
  s += `<path d="M11.2 21V64Q11.2 71 18 71H46Q52.8 71 52.8 64V21" fill="none" stroke="${P.glassLine}" stroke-width="4.2" stroke-linejoin="round"/>`;
  s += `<path d="M11.2 21V64Q11.2 71 18 71H46Q52.8 71 52.8 64V21" fill="none" stroke="${P.glass}" stroke-width="1.6"/>`;
  // thick glass base (below the window)
  s += shape(rrect(10, 68.6, 44, 9, 4), P.glass, '#7fa8bf', P.glassLine, { sw: 2.2, off: [0, -2], hi: [22, 71.5, 7, 1, 0], hiOp: 0.7 });
  // neck / rim with screw threads (y 15..22)
  s += shape(rrect(9.5, 13.5, 45, 6, 2.5), P.glass, '#7fa8bf', P.glassLine, { sw: 1.8, off: [0, -1.5], inner: line('M13 17.5H51', '#ffffff', 1, ' opacity="0.6"') });
  // cloth lid: puffy top with plain stripes, frilly edge hanging over the rim
  const clothD = 'M8 15Q8 4 32 4Q56 4 56 15Q58 19 54 18.8Q51 16 48 18.8Q45 16 42 18.8Q39 16 36 18.8Q33 16 30 18.8Q27 16 24 18.8Q21 16 18 18.8Q15 16 12 18.8Q6 19 8 15Z';
  let stripes = '';
  for (let x = 4; x < 60; x += 8) stripes += `<rect x="${x}" y="0" width="4" height="24" fill="#fff2dc" opacity="0.85"/>`;
  stripes += `<rect x="0" y="8.5" width="64" height="3" fill="#fff2dc" opacity="0.5"/>`;
  s += shape(clothD, P.cloth, P.clothShade, P.clothLine, { sw: 2.2, off: [-1.5, -1.5], inner: stripes });
  // string tied around the neck with a little bow
  s += tube('M9 16.5Q32 19.5 55 16.5', P.string, P.stringLine, 2, 1.2);
  s += tube('M44 18Q39 12 44 12Q48 13 44 18Q49 13 52 15Q51 19 44 18', P.string, P.stringLine, 1.6, 1.1);
  // thin glass highlights on the walls (outside the transparent window)
  s += line('M11.2 30V58M52.8 34V44', '#ffffff', 0.9, ' opacity="0.9"');
  return s;
}

// ================================================================= ICON (256 x 256)
function bigFlake(x, y, k, kind, prefix) {
  return `<g transform="translate(${x} ${y}) scale(${k}) translate(-32 -32)">${flakeSvg(kind, prefix)}</g>`;
}
function icon() {
  let s = '';
  PFX = 'ic'; _id = 0;
  s += `<rect width="256" height="256" fill="${P.cranBg}"/>`;
  const [u, def] = radial(150, 110, 170, [[0, P.cran, 1], [1, P.cran2, 1]]);
  s += def + `<circle cx="128" cy="128" r="124" fill="${u}"/>`;
  const cid = 'icclip';
  s += `<clipPath id="${cid}"><circle cx="128" cy="128" r="124"/></clipPath><g clip-path="url(#${cid})">`;
  // frosty window (right) with falling snow dots
  s += `<rect x="14" y="76" width="70" height="78" rx="9" fill="#c48a52" stroke="#5e3c1a" stroke-width="4"/>`;
  s += `<rect x="22" y="84" width="54" height="62" rx="5" fill="#3e5a8a"/>`;
  s += `<path d="M22 132Q44 124 76 130V146H22Z" fill="${P.frost}"/>`;
  s += line('M49 84V146M22 115H76', '#c48a52', 4.5);
  for (const [x, y, r] of [[30, 94, 2], [66, 98, 1.8], [38, 106, 1.6], [62, 124, 2], [32, 124, 1.5]]) s += `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/>`;
  for (const [x, y, r] of [[226, 100, 2.4], [240, 150, 2], [210, 226, 2.2], [104, 236, 1.8], [228, 190, 2.2], [20, 176, 1.8], [96, 80, 1.6]]) s += `<circle cx="${x}" cy="${y}" r="${r}" fill="#ffe8ee" opacity="0.75"/>`;
  s += `</g>`;
  // Mochi hanging upside-down by her toes from the shelf (scaleY -1: feet line y 120 -> under the shelf)
  const k = 1.55, SH = 46, tx = 132 - 70 * k, ty = SH + 120 * k;
  s += `<g clip-path="url(#${cid})"><g transform="translate(${f(tx)} ${f(ty)}) scale(${k} ${-k})">${mochi('icon', 'icm')}</g>`;
  PFX = 'ic'; _id = 200;
  // wooden shelf at the top
  s += shape(rrect(-10, -6, 276, SH + 6, 4), '#b9783c', '#94592a', '#4a2a10', { off: [0, -6],
    inner: line(`M-10 ${SH - 12}H266`, '#94592a', 2.4) + [44, 100, 156, 212].map((x) => `<circle cx="${x}" cy="${SH - 6}" r="2.6" fill="#4a2a10"/>`).join('') });
  s += `</g>`;
  // a big ice-blue snowflake beside her
  PFX = 'ic'; _id = 300;
  s += bigFlake(54, 192, 1.35, 0, "icf");
  PFX = 'ic'; _id = 400;
  s += `<circle cx="128" cy="128" r="124" fill="none" stroke="${P.frost}" stroke-width="6"/>`;
  return s;
}

// ================================================================= write
function write(name, w, h, body) {
  fs.writeFileSync(path.join(OUT, name), svg(w, h, body));
  console.log('wrote', name);
}
fs.mkdirSync(OUT, { recursive: true });
for (let i = 0; i < 4; i++) write(`ollie_run_${i}.svg`, 128, 128, mochi(i, 'r' + i));
write('ollie_air.svg', 128, 128, mochi('air', 'oa'));
write('ollie_bump.svg', 128, 128, mochi('bump', 'ob'));
write('ollie_happy.svg', 128, 128, mochi('happy', 'oh'));
for (let i = 0; i < 3; i++) write(`leaf_${i}.svg`, 64, 64, flakeSvg(i, 'l' + i));
write('vent_0.svg', 160, 124, vent0());
write('vent_1.svg', 100, 156, vent1());
write('sign_0.svg', 160, 132, sign0());
write('sign_1.svg', 110, 140, sign1());
write('drone.svg', 128, 96, drone());
write('finish.svg', 160, 300, finish());
write('battery.svg', 48, 48, battery(true));
write('battery_empty.svg', 48, 48, battery(false));
write('lantern.svg', 64, 80, lantern());
write('icon.svg', 256, 256, icon());
