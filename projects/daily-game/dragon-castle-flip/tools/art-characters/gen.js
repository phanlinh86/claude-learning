#!/usr/bin/env node
// Character & item art generator for Smidge's Castle Flip.
// 100% original hand-written SVG (no text, fonts, scripts, images or external refs).
// Smidge's frames are built from the SAME head / snout / body / belly / horns / arm parts, so the body geometry
// is identical across frames: only legs, wings, tail, eyes and mouth change.
// Fixed anchors (docs/DESIGN.md §4.1): feet line y 120, body centre (64,74), nose-flame lens (100,50).
// Usage: node tools/art-characters/gen.js   (writes into game/assets/default/)
'use strict';
const fs = require('fs');
const path = require('path');

const OUT = path.resolve(__dirname, '../../game/assets/default');

// ---------------------------------------------------------------- palette
const P = {
  // Smidge
  body: '#ff8a5c', bodyShade: '#e0663d', line: '#7a2e1c', cream: '#ffe3b8', creamShade: '#f3c48f',
  wing: '#3cc6b8', wingShade: '#2a968b', wingLine: '#155a53', memb: '#ffe9c6', membShade: '#f5cf9c',
  eye: '#2b1a2e', mouth: '#a8324a', tongue: '#ff8fa0', cheek: '#ff5f7a', spark: '#ffe27a', sparkLine: '#d0782a',
  puff: '#d8d0e8', puffShade: '#b5aacd', puffLine: '#6e6390',
  // fireflies: [bulb, bulbShade, bulbLine]
  fly: [['#d6ff4f', '#a8d82a', '#4f6a0c'], ['#ffd23d', '#f0a91c', '#7a5200'], ['#6ff0ff', '#33c4dc', '#13607a']],
  bug: '#4a3550', bugShade: '#35253b', bugLine: '#22152a',
  // obstacles
  pump: '#f58a2e', pumpShade: '#cf6516', pumpLine: '#6e2f0c', pump2: '#f0a640', pump2Shade: '#cf8020',
  stem: '#7a8a3a', stemLine: '#38401a', carve: '#6a2a0c', leafG: '#86b24a', leafGLine: '#3a5a1c',
  bookR: '#d9485a', bookRS: '#ad2f42', bookRL: '#5a1420', bookB: '#4a78c8', bookBS: '#355ca0', bookBL: '#18305e',
  bookP: '#9a5cb8', bookPS: '#7a4296', bookPL: '#3c1c50', bookG: '#4fae8a', bookGS: '#358a6a', bookGL: '#174a36',
  page: '#fff4dc', pageShade: '#e8d4b0', gold: '#ffcf5a', goldLine: '#8a5a10',
  wax: '#fff1d6', waxShade: '#ecd2a8', waxLine: '#8a6a3e', flame: '#ffb43a', flameIn: '#fff3a0', flameLine: '#b05a10',
  iron: '#555872', ironShade: '#3e4058', ironLine: '#20212e', ironHi: '#8a8daa',
  brass: '#e0ac45', brassShade: '#b07f22', brassLine: '#6a4810',
  bat: '#7a4a8c', batShade: '#5e3670', batLine: '#33183f', batFace: '#b48ccc', batFaceShade: '#9a72b4',
  capA: '#9fd0ff', capB: '#ffffff', capLine: '#3a5a86', perch: '#9a6a42', perchShade: '#7a5030', perchLine: '#3e2614',
  // Boo
  ghost: '#f4f0ff', ghostShade: '#cfc6f0', ghostLine: '#6b5a9a', ribbon: '#ff8fb8', ribbonShade: '#e0659a', ribbonLine: '#8a2a56',
  ring: '#ffd96a', ringLine: '#8a5a10',
  // finish
  stone: '#b4aac8', stoneShade: '#8f84a8', stoneLine: '#463c62', doorWood: '#a8703f', doorShade: '#835428', doorLine: '#4a2c14',
  warm0: '#fff8e0', warm1: '#ffd77a', warm2: '#f0a24a', bookmark: '#e0485a',
  // hearts
  heart: '#ff5a6e', heartShade: '#e03a52', heartLine: '#8a1f33', heartEmpty: '#a7a3c4',
  // icon
  navy: '#3a3f8a', navy2: '#141a44', badge: '#3cc6b8', tower: '#0e1336', moon: '#fff1c2', moonShade: '#f0d890',
  beam: '#8a5c3a', beamShade: '#6a4228', beamLine: '#341e10',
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
// a small candle flame (base centre x, base y, height h)
function flame(x, y, h) {
  const w = h * 0.42;
  const d = `M${f(x)} ${f(y - h)}C${f(x + w * 0.5)} ${f(y - h * 0.62)} ${f(x + w)} ${f(y - h * 0.3)} ${f(x + w * 0.7)} ${f(y - h * 0.1)}` +
    `Q${f(x)} ${f(y + h * 0.12)} ${f(x - w * 0.7)} ${f(y - h * 0.1)}C${f(x - w)} ${f(y - h * 0.3)} ${f(x - w * 0.5)} ${f(y - h * 0.62)} ${f(x)} ${f(y - h)}Z`;
  return shape(d, P.flame, null, P.flameLine, { sw: 1.4 }) +
    `<ellipse cx="${f(x)}" cy="${f(y - h * 0.3)}" rx="${f(w * 0.38)}" ry="${f(h * 0.26)}" fill="${P.flameIn}"/>`;
}
// a fat wax candle (x left, top y, width, bottom y) with two drips
function candle(x, top, w, bot) {
  const d = `M${x} ${bot}V${top + 3}Q${x} ${top} ${x + 3} ${top}H${x + w - 3}Q${x + w} ${top} ${x + w} ${top + 3}V${bot}Z`;
  const drips = `<path d="M${x} ${top + 2}H${x + w}V${top + 5}Q${f(x + w * 0.8)} ${top + 5} ${f(x + w * 0.78)} ${top + 10}Q${f(x + w * 0.74)} ${top + 13} ${f(x + w * 0.7)} ${top + 9}Q${f(x + w * 0.6)} ${top + 4} ${f(x + w * 0.4)} ${top + 6}Q${f(x + w * 0.3)} ${top + 16} ${f(x + w * 0.22)} ${top + 7}Q${f(x + w * 0.12)} ${top + 4} ${x} ${top + 5}Z" fill="#ffffff" opacity="0.75"/>`;
  return shape(d, P.wax, P.waxShade, P.waxLine, { sw: 2, off: [-Math.max(2, w * 0.25), 0], inner: drips }) +
    line(`M${f(x + w / 2)} ${top}v-3`, '#4a3020', 1.6);
}

// ================================================================= SMIDGE (128 x 128, facing right)
const HEAD = circ(76, 46, 24);                 // big round head, x 52..100, y 22..70
const SNOUT_C = [96, 55];
const SNOUT = `M${SNOUT_C[0] - 13} ${SNOUT_C[1]}A13 9.5 -14 1 0 ${SNOUT_C[0] + 13} ${SNOUT_C[1]}A13 9.5 -14 1 0 ${SNOUT_C[0] - 13} ${SNOUT_C[1]}Z`;
const BODY = ell(62, 86, 26, 22.5);            // round belly-body, x 36..88, y 63.5..108.5
const HIP = { near: [70, 100], far: [55, 100] };
const GROUND = 113;                            // paw ry 4 + 3 px outline -> bottom exactly on y 120
const LENS = [100, 50];

function horn(x, y, rot, far) {
  const d = 'M-4.5 2Q-4.5 -7 -1.5 -11Q0.5 -13.5 2.5 -11Q4.5 -7 4.5 2Z';
  return `<g transform="translate(${x} ${y}) rotate(${rot})">` +
    shape(d, far ? P.creamShade : P.cream, far ? null : P.creamShade, P.line, { sw: 2.4, off: [-1.6, 0] }) + `</g>`;
}
function earFin(far) {
  // a small rounded teal frill at the back of the head
  const d = 'M0 0C-6 -3 -13 -1 -16 4C-12 5 -9 7 -8 10C-4 8 0 6 2 4Z';
  const [x, y, r] = far ? [62, 30, -8] : [56, 38, 8];
  return `<g transform="translate(${x} ${y}) rotate(${r})">` + shape(d, far ? P.wingShade : P.wing, far ? null : P.wingShade, P.wingLine, { sw: 2.4, off: [-1.5, -1.5] }) + `</g>`;
}
// wing pointing up from its root (0,0): L = length, W = span to the back, rotated by `rot`
function wing(x, y, rot, L, W, far) {
  const T = [-6, -L], F1 = [-W * 0.72, -L * 0.62], F2 = [-W, -L * 0.2], E = [-1.5, -L * 0.78];
  const d = `M5 3C7 ${f(-L * 0.5)} 3 ${f(-L * 0.86)} ${T[0]} ${T[1]}` +
    `Q${f(-W * 0.3)} ${f(-L * 0.66)} ${f(F1[0])} ${f(F1[1])}` +
    `Q${f(-W * 0.62)} ${f(-L * 0.34)} ${f(F2[0])} ${f(F2[1])}` +
    `Q${f(-W * 0.42)} ${f(-L * 0.2)} -5 6Z`;
  const bone = far ? P.wingShade : P.wing;
  let g = shape(d, far ? P.membShade : P.memb, far ? null : P.membShade, P.wingLine, { sw: 2.4, off: [2.5, -2] });
  g += tube(`M${f(E[0])} ${f(E[1])}L${f(F1[0] + 2)} ${f(F1[1] + 1)}M${f(E[0])} ${f(E[1])}L${f(F2[0] + 3)} ${f(F2[1])}`, bone, P.wingLine, 2, 1.3);
  g += tube(`M0 2C5 ${f(-L * 0.45)} 2 ${f(-L * 0.8)} ${T[0] + 1} ${T[1] + 1}`, bone, P.wingLine, 4, 1.6);
  g += `<circle cx="${f(E[0])}" cy="${f(E[1])}" r="2.8" fill="${bone}" stroke="${P.wingLine}" stroke-width="1.8"/>`;
  return `<g transform="translate(${x} ${y}) rotate(${rot})">${g}</g>`;
}
function tail(rot) {
  // short tail from the rump (hinge (42,96)), sweeping back and up, ending in a rounded teal spade
  const pts = bez([46, 96], [34, 104], [22, 103], [16, 92], 12);
  let g = shape(ribbon(pts, 15, 6), P.body, P.bodyShade, P.line, { off: [0, -3], sw: 3 });
  const [a, b] = [pts[pts.length - 2], pts[pts.length - 1]];
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
  const spade = 'M-1 0C-3 -6 2 -9 5 -6.5L13 0L5 6.5C2 9 -3 6 -1 0Z';
  g += `<g transform="translate(${f(b[0])} ${f(b[1])}) rotate(${f(ang)})">` + shape(spade, P.wing, P.wingShade, P.wingLine, { sw: 2.4, off: [-1.5, -1.5], hi: [5, -2.5, 2.4, 1, -20], hiOp: 0.5 }) + `</g>`;
  return `<g transform="rotate(${rot} 42 96)">${g}</g>`;
}
function leg(hip, px, py, tilt, far) {
  const [hx, hy] = hip;
  let s = tube(`M${hx} ${hy}L${f(px)} ${f(py - 2)}`, far ? P.bodyShade : P.body, P.line, 12, 3);
  const foot = `<g transform="rotate(${tilt} ${f(px)} ${f(py)})">` +
    shape(ell(px + 2, py, 8.5, 4), far ? P.bodyShade : P.body, far ? null : P.bodyShade, P.line, { off: [0, -1.5] }) +
    [0, 3.6, 7.2].map((dx) => `<circle cx="${f(px + 4 + dx * 0.9)}" cy="${f(py + 1.2 - (dx === 3.6 ? 0.6 : 0))}" r="1.5" fill="${far ? P.creamShade : P.cream}"/>`).join('') + `</g>`;
  return s + foot;
}
function legs(pose, layer) {
  // [dx, lift, tilt] per leg; a waddly two-legged run
  const T = {
    0: { near: [9, 3, -12], far: [-8, 0, 6] },
    1: { near: [1, 0, 0], far: [0, 6, 10] },
    2: { near: [-8, 0, 6], far: [9, 3, -12] },
    3: { near: [0, 6, 10], far: [1, 0, 0] },
    air: { near: [6, 10, -30], far: [-2, 9, 28] },
    bump: { near: [3, 0, 0], far: [-4, 1, -4] },
    happy: { near: [5, 0, -4], far: [-5, 0, 4] },
    icon: { near: [6, 10, -30], far: [-2, 9, 28] },
  }[pose];
  const one = (key) => { const [dx, lift, tilt] = T[key]; const h = HIP[key]; return leg(h, h[0] + dx, GROUND - lift, tilt, key === 'far'); };
  return one(layer);
}
function arm() {
  return tube('M76 84Q82 90 88 89', P.body, P.line, 7, 2.6) +
    `<circle cx="89" cy="88.5" r="4.2" fill="${P.body}" stroke="${P.line}" stroke-width="2.6"/>` +
    `<circle cx="90.5" cy="87" r="1.3" fill="#fff" opacity="0.45"/>`;
}
function eyes(expr) {
  let s = '';
  const N = [79, 42], F = [92.5, 40];
  if (expr === 'open' || expr === 'air') {
    s += `<ellipse cx="${N[0]}" cy="${N[1]}" rx="6.2" ry="7.6" fill="${P.eye}"/><ellipse cx="${F[0]}" cy="${F[1]}" rx="4.4" ry="6.4" fill="${P.eye}"/>`;
    s += `<circle cx="${N[0] - 1.8}" cy="${N[1] - 2.8}" r="2.6" fill="#fff"/><circle cx="${F[0] - 1.2}" cy="${F[1] - 2.4}" r="1.9" fill="#fff"/>`;
    s += `<circle cx="${N[0] + 2}" cy="${N[1] + 3.2}" r="1.1" fill="#fff" opacity="0.85"/><circle cx="${F[0] + 1.4}" cy="${F[1] + 2.8}" r="0.8" fill="#fff" opacity="0.85"/>`;
  } else if (expr === 'bump') {
    s += line(`M${N[0] - 4} ${N[1] - 5}L${N[0] + 3.5} ${N[1]}L${N[0] - 4} ${N[1] + 5}`, P.eye, 3);
    s += line(`M${F[0] + 3.5} ${F[1] - 4.5}L${F[0] - 2.5} ${F[1]}L${F[0] + 3.5} ${F[1] + 4.5}`, P.eye, 2.7);
  } else if (expr === 'happy') {
    s += line(`M${N[0] - 5.5} ${N[1] + 2}Q${N[0]} ${N[1] - 7} ${N[0] + 5.5} ${N[1] + 2}`, P.eye, 3.2);
    s += line(`M${F[0] - 4} ${F[1] + 1.5}Q${F[0]} ${F[1] - 6} ${F[0] + 4} ${F[1] + 1.5}`, P.eye, 2.8);
  }
  return s;
}
function mouth(expr) {
  if (expr === 'open') return line('M88.5 60.5Q95 66 102 60', P.line, 2);
  if (expr === 'air') return `<ellipse cx="96" cy="62" rx="3.4" ry="3.8" fill="${P.mouth}" stroke="${P.line}" stroke-width="1.8"/>` +
    `<ellipse cx="96" cy="63.6" rx="2" ry="1.4" fill="${P.tongue}"/>`;
  if (expr === 'bump') return line('M87.5 62q1.7 -2 3.4 0t3.4 0t3.4 0t3.4 0', P.line, 1.9);
  // happy: open smile with a tongue
  const m = 'M87 58.5Q95 71 104 57.5Q95 61.5 87 58.5Z';
  const id = uid();
  return `<clipPath id="${id}"><path d="${m}"/></clipPath><path d="${m}" fill="${P.mouth}"/>` +
    `<g clip-path="url(#${id})"><ellipse cx="95.5" cy="67" rx="5" ry="3.6" fill="${P.tongue}"/></g>` +
    `<path d="${m}" fill="none" stroke="${P.line}" stroke-width="1.9" stroke-linejoin="round"/>`;
}
function puff() {
  // a cute little grey-lilac smoke puff floating up from the nose
  const ds = [circ(110, 42, 5.2), circ(116.5, 36.5, 5.8), circ(121, 29, 4.2), circ(114, 31, 3.4)];
  return shape(ds, P.puff, P.puffShade, P.puffLine, { sw: 1.6, off: [-1.4, -1.4], hi: [114.5, 34, 2, 1.1, -30], hiOp: 0.8 });
}
// pose: 0..3 (run frames), 'air', 'bump', 'happy', 'icon'
function smidge(pose, prefix) {
  PFX = prefix; _id = 0;
  const run = typeof pose === 'number';
  let tailA, wNear, wFar, expr;
  // wings: [rot, L, W]
  if (run) {
    tailA = [5, 0, -6, 0][pose];
    wNear = [[-32, 30, 24], [-22, 31, 24], [-38, 28, 23], [-46, 27, 22]][pose];
    wFar = [[-12, 26, 20], [-4, 27, 20], [-18, 25, 19], [-26, 24, 18]][pose];
    expr = 'open';
  } else if (pose === 'air' || pose === 'icon') { tailA = -12; wNear = [-44, 42, 36]; wFar = [6, 37, 30]; expr = pose === 'icon' ? 'open' : 'air'; }
  else if (pose === 'bump') { tailA = 12; wNear = [-74, 26, 21]; wFar = [-34, 22, 17]; expr = 'bump'; }
  else { tailA = -10; wNear = [-12, 38, 28]; wFar = [8, 34, 24]; expr = 'happy'; }
  if (pose === 'icon') { wNear = null; wFar = null; }
  let s = '';
  if (wFar) s += wing(58, 70, wFar[0], wFar[1], wFar[2], true);
  s += legs(pose, 'far');
  s += tail(tailA);
  s += horn(83, 26, 18, true);
  s += earFin(true);
  s += horn(69, 26.5, -8, false);
  s += earFin(false);
  // head + snout + body as one silhouette; cream belly plates and muzzle inside
  s += shape([HEAD, SNOUT, BODY], P.body, P.bodyShade, P.line, { off: [-4, -5],
    inner: `<path d="${ell(73, 90, 14, 17)}" fill="${P.cream}"/>` +
      `<path d="${ell(77, 98, 12, 9)}" fill="${P.creamShade}" opacity="0.65"/>` +
      line('M61 82Q73 85 86 81M60 92Q73 95.5 86 91.5M62 101.5Q73 104.5 84 100.5', P.creamShade, 1.6) +
      `<path d="${ell(97, 61, 11, 5.5)}" fill="${P.cream}"/>` +
      `<path d="${ell(60, 30, 9, 4)}" transform="rotate(-30 60 30)" fill="#fff" opacity="0.3"/>` +
      `<path d="${ell(46, 76, 6, 3)}" transform="rotate(-40 46 76)" fill="#fff" opacity="0.25"/>` });
  for (const [x, y, r] of [[60, 34, 2.2], [64.5, 29, 1.7], [57, 41, 1.6]]) s += `<circle cx="${x}" cy="${y}" r="${r}" fill="${P.wing}" opacity="0.85"/>`;
  s += legs(pose, 'near');
  s += arm();
  if (wNear) s += wing(52, 72, wNear[0], wNear[1], wNear[2], false);
  // face
  s += `<ellipse cx="80" cy="55" rx="5" ry="3" fill="${P.cheek}" opacity="0.45"/>`;
  s += eyes(expr);
  // the icon shows him upside-down, so draw a ∩ that reads as a smile once flipped
  s += pose === 'icon' ? line('M88.5 63Q95 57 102 63', P.line, 2.2) : mouth(expr);
  // nostril spark at the lens point
  s += `<circle cx="${LENS[0]}" cy="${LENS[1]}" r="4" fill="${P.spark}" stroke="${P.sparkLine}" stroke-width="1.3"/>` +
    `<circle cx="${LENS[0] - 0.8}" cy="${LENS[1] - 0.8}" r="1.6" fill="#fff"/>`;
  if (pose === 'bump') s += puff();
  return s;
}

// ================================================================= FIREFLIES (64 x 64, centred (32,32), facing right)
function fireflySvg(kind, prefix) {
  PFX = prefix; _id = 0;
  const [bulb, bulbS, bulbL] = P.fly[kind];
  let s = '';
  // antennae
  s += line('M41 21Q41 14 45.5 11.5M45 23Q47.5 17 52 16', P.bugLine, 1.8);
  s += `<circle cx="45.5" cy="11.5" r="2.3" fill="${bulb}" stroke="${P.bugLine}" stroke-width="1.3"/><circle cx="52" cy="16" r="2.3" fill="${bulb}" stroke="${P.bugLine}" stroke-width="1.3"/>`;
  // back wing (behind)
  s += `<ellipse cx="27" cy="19.5" rx="5.6" ry="9.5" transform="rotate(-34 27 19.5)" fill="#ffffff" fill-opacity="0.45" stroke="#8c86b8" stroke-width="1.4"/>`;
  // glowing bulb (back-bottom, centre (22,40))
  s += glow(23, 39.5, 19, bulb, 0.6, 0.25);
  s += shape(circ(23, 39.5, 12.5), bulb, bulbS, bulbL, { sw: 2, off: [-2.6, -2.6],
    inner: `<circle cx="21.5" cy="38" r="6.5" fill="#ffffff" opacity="0.5"/><circle cx="21" cy="37.5" r="3.6" fill="#ffffff"/>` +
      line('M13 45Q23 51 33 45', bulbS, 1.6, ' opacity="0.8"') });
  // body + head (dark plum)
  s += shape([ell(33, 31, 8, 7), circ(42.5, 28, 8.5)], P.bug, P.bugShade, P.bugLine, { sw: 2.2, off: [-1.6, -1.6], hi: [39, 22.5, 3, 1.4, -30], hiOp: 0.45 });
  // little legs
  s += line('M29 39.5l-1 4M34 39l0 4.2', P.bugLine, 1.6);
  // face
  s += `<circle cx="43.5" cy="27" r="2.6" fill="#ffffff"/><circle cx="48.2" cy="26.2" r="2.1" fill="#ffffff"/>`;
  s += `<circle cx="44" cy="27.4" r="1.4" fill="${P.bugLine}"/><circle cx="48.6" cy="26.6" r="1.1" fill="${P.bugLine}"/>`;
  s += line('M44 31.5Q46.5 33.5 49 31', '#ffffff', 1.3, ' opacity="0.9"');
  s += `<circle cx="41" cy="31.2" r="1.6" fill="#ff8fb0" opacity="0.7"/>`;
  // front wing
  s += `<ellipse cx="33" cy="20" rx="5.4" ry="9.2" transform="rotate(-14 33 20)" fill="#ffffff" fill-opacity="0.6" stroke="#8c86b8" stroke-width="1.4"/>`;
  s += line('M33.5 12.5Q34.5 18.5 33.5 26', '#ffffff', 1.1, ' opacity="0.9"');
  return s;
}

// ================================================================= OBSTACLES
function vent0() { // pile of three friendly pumpkins 160 x 124, bottom = 124
  PFX = 'v0'; _id = 0;
  let s = '';
  const pumpkin = (cx, cy, rx, ry, c, cs, face) => {
    // ribbed pumpkin: union of lobes
    const lobes = [ell(cx, cy, rx * 0.42, ry), ell(cx - rx * 0.36, cy + ry * 0.02, rx * 0.56, ry * 0.97), ell(cx + rx * 0.36, cy + ry * 0.02, rx * 0.56, ry * 0.97)];
    let g = '';
    g += tube(`M${cx} ${f(cy - ry + 3)}Q${cx + 1} ${f(cy - ry - 7)} ${cx + 6} ${f(cy - ry - 10)}`, P.stem, P.stemLine, 6, 2.2);
    g += shape(lobes, c, cs, P.pumpLine, { off: [-rx * 0.12, -ry * 0.14],
      inner: line(`M${f(cx - rx * 0.12)} ${f(cy - ry + 4)}Q${f(cx - rx * 0.2)} ${cy} ${f(cx - rx * 0.12)} ${f(cy + ry - 4)}M${f(cx + rx * 0.12)} ${f(cy - ry + 4)}Q${f(cx + rx * 0.2)} ${cy} ${f(cx + rx * 0.12)} ${f(cy + ry - 4)}`, cs, 2.2, ' opacity="0.9"'),
      hi: [cx - rx * 0.5, cy - ry * 0.45, rx * 0.12, ry * 0.2, 25], hiOp: 0.4 });
    if (face) {
      g += `<ellipse cx="${cx - 12}" cy="${cy - 6}" rx="5" ry="6" fill="${P.carve}"/><ellipse cx="${cx + 12}" cy="${cy - 6}" rx="5" ry="6" fill="${P.carve}"/>`;
      g += `<circle cx="${cx - 13.5}" cy="${cy - 8}" r="1.8" fill="#fff" opacity="0.8"/><circle cx="${cx + 10.5}" cy="${cy - 8}" r="1.8" fill="#fff" opacity="0.8"/>`;
      g += `<path d="M${cx - 14} ${cy + 6}Q${cx} ${cy + 20} ${cx + 14} ${cy + 6}Q${cx} ${cy + 11} ${cx - 14} ${cy + 6}Z" fill="${P.carve}"/>`;
      g += `<ellipse cx="${cx - 21}" cy="${cy + 4}" rx="4.5" ry="2.6" fill="#ff6a6a" opacity="0.45"/><ellipse cx="${cx + 21}" cy="${cy + 4}" rx="4.5" ry="2.6" fill="#ff6a6a" opacity="0.45"/>`;
    }
    return g;
  };
  s += pumpkin(42, 72, 30, 25, P.pump2, P.pump2Shade, false);
  s += pumpkin(122, 78, 28, 23, P.pump2, P.pump2Shade, false);
  // curly vine + leaf on the left
  s += line('M64 62Q58 50 66 46Q73 44 70 52', P.leafGLine, 4) + line('M64 62Q58 50 66 46Q73 44 70 52', P.leafG, 1.8);
  s += pumpkin(80, 90, 46, 31, P.pump, P.pumpShade, true);
  s += shape('M92 56Q104 46 114 54Q104 62 92 56Z', P.leafG, null, P.leafGLine, { sw: 2 }) + line('M94 56Q103 54 111 54', P.leafGLine, 1.2);
  return s;
}
function book(x, y, w, h, c, cs, cl, pagesSide) {
  // a book lying flat; pagesSide = show the cream page block (else the spine with gold bands)
  let s = shape(rrect(x, y, w, h, 3.5), c, cs, cl, { off: [-2, -2.5] });
  if (pagesSide) {
    s += `<rect x="${x + 4}" y="${f(y + 4)}" width="${w - 6}" height="${f(h - 8)}" rx="1.5" fill="${P.page}" stroke="${cl}" stroke-width="1.4"/>`;
    for (let i = 1; i < 3; i++) s += line(`M${x + 7} ${f(y + 4 + (h - 8) * i / 3)}H${x + w - 4}`, P.pageShade, 1.2);
  } else {
    s += `<rect x="${x + 10}" y="${y + 3}" width="5" height="${h - 6}" fill="${P.gold}" stroke="${P.goldLine}" stroke-width="1.2"/>`;
    s += `<rect x="${x + w - 15}" y="${y + 3}" width="5" height="${h - 6}" fill="${P.gold}" stroke="${P.goldLine}" stroke-width="1.2"/>`;
    s += `<ellipse cx="${x + w / 2}" cy="${f(y + h / 2)}" rx="6" ry="${f(Math.min(5, h / 2 - 4))}" fill="${P.gold}" stroke="${P.goldLine}" stroke-width="1.2"/>`;
  }
  return s;
}
function vent1() { // wobbly stack of storybooks + a fat candle on top, 100 x 156, bottom = 156
  PFX = 'v1'; _id = 0;
  let s = '';
  s += `<g transform="rotate(-3 54 72)">`;
  // brass holder + candle on the top book
  s += candle(40, 34, 20, 62);
  s += flame(50, 30, 15);
  s += shape('M30 62H70Q70 68 64 68H36Q30 68 30 62Z', P.brass, P.brassShade, P.brassLine, { sw: 2, off: [0, -2] });
  s += `</g>`;
  s += `<g transform="rotate(-3 54 72)">` + book(16, 68, 70, 18, P.bookG, P.bookGS, P.bookGL, false) + `</g>`;
  s += `<g transform="rotate(2.5 50 96)">` + book(8, 86, 84, 21, P.bookP, P.bookPS, P.bookPL, true) + `</g>`;
  s += `<g transform="rotate(-1.5 50 118)">` + book(13, 107, 76, 22, P.bookB, P.bookBS, P.bookBL, false) + `</g>`;
  s += book(5, 129, 90, 24, P.bookR, P.bookRS, P.bookRL, true);
  return s;
}
function chain(x, y0, y1) {
  let s = '';
  for (let y = y0, i = 0; y < y1; y += 8, i++) {
    s += i % 2
      ? `<rect x="${x - 1.6}" y="${y}" width="3.2" height="10" rx="1.6" fill="${P.ironHi}" stroke="${P.ironLine}" stroke-width="1.8"/>`
      : `<rect x="${x - 3.5}" y="${y}" width="7" height="10" rx="3.5" fill="none" stroke="${P.ironLine}" stroke-width="4.4"/><rect x="${x - 3.5}" y="${y}" width="7" height="10" rx="3.5" fill="none" stroke="${P.iron}" stroke-width="2"/>`;
  }
  return s;
}
function sign0() { // round iron candle chandelier on two chains, 160 x 132, bottom = 132
  PFX = 's0'; _id = 0;
  let s = '';
  s += chain(15, 0, 96) + chain(145, 0, 96);
  // back half of the ring
  s += `<path d="M14 98Q80 82 146 98" fill="none" stroke="${P.ironLine}" stroke-width="8" stroke-linecap="round"/><path d="M14 98Q80 82 146 98" fill="none" stroke="${P.ironShade}" stroke-width="3.5" stroke-linecap="round"/>`;
  // three candles
  s += candle(34, 62, 16, 96) + flame(42, 58, 14);
  s += candle(71, 52, 18, 94) + flame(80, 48, 16);
  s += candle(110, 62, 16, 96) + flame(118, 58, 14);
  // candle cups
  for (const x of [42, 80, 118]) s += shape(`M${x - 12} ${x === 80 ? 93 : 95}H${x + 12}L${x + 8} ${x === 80 ? 101 : 103}H${x - 8}Z`, P.iron, P.ironShade, P.ironLine, { sw: 2, off: [0, -1.5] });
  // front of the ring
  s += shape('M10 98Q80 120 150 98Q151 106 146 108Q80 128 14 108Q9 106 10 98Z', P.iron, P.ironShade, P.ironLine, { sw: 2.6, off: [0, -3],
    inner: line('M20 104Q80 122 140 104', P.ironHi, 1.6, ' opacity="0.8"') });
  // curly hanging finial at the bottom
  s += tube('M80 117V122', P.iron, P.ironLine, 3, 1.6);
  s += shape(circ(80, 125.5, 3.8), P.iron, P.ironShade, P.ironLine, { sw: 1.8, off: [-1, -1] });
  s += line('M72 113Q66 120 71 124M88 113Q94 120 89 124', P.ironLine, 2.6);
  return s;
}
function sign1() { // sleepy bat in a nightcap hanging from a perch, 110 x 140, bottom = 140
  PFX = 's1'; _id = 0;
  let s = '';
  // perch bar (y 0..9)
  s += shape(rrect(12, 0, 86, 8, 4), P.perch, P.perchShade, P.perchLine, { sw: 2, off: [0, -2] });
  // tiny feet gripping the bar
  s += tube('M47 6Q47 12 50 14M63 6Q63 12 60 14', P.batShade, P.batLine, 3, 1.6);
  // wrapped body (wing cocoon), y ~12..96
  const cocoon = 'M55 10C76 10 86 32 84 58C82 80 72 94 55 96C38 94 28 80 26 58C24 32 34 10 55 10Z';
  s += shape(cocoon, P.bat, P.batShade, P.batLine, { off: [-4, -3],
    inner: line('M55 14V94', P.batLine, 2.2) + line('M30 40Q42 46 52 40M28 62Q40 68 52 62M78 40Q68 46 58 40M82 62Q70 68 58 62', P.batShade, 2.2) +
      `<path d="M55 12V96" stroke="#fff" stroke-width="1" opacity="0.15"/>`,
    hi: [38, 34, 3.2, 10, 12], hiOp: 0.22 });
  // wing-thumb claws at the top of the wrap
  s += `<circle cx="43" cy="20" r="2.6" fill="${P.batFace}" stroke="${P.batLine}" stroke-width="1.6"/><circle cx="67" cy="20" r="2.6" fill="${P.batFace}" stroke="${P.batLine}" stroke-width="1.6"/>`;
  // ears poking out sideways below
  s += shape(['M38 100L26 116L42 110Z', 'M72 100L84 116L68 110Z'], P.bat, P.batShade, P.batLine, { sw: 2.4, off: [-1, -1] });
  // head (round, at the bottom)
  s += shape(circ(55, 98, 19), P.batFace, P.batFaceShade, P.batLine, { off: [-2.5, -2.5], hi: [47, 88, 4, 2, -30], hiOp: 0.5 });
  // sleepy closed eyes + smile + cheeks (drawn upright for the viewer)
  s += line('M43 96Q47.5 100 52 96M58 96Q62.5 100 67 96', P.batLine, 2.2);
  s += line('M51 104Q55 107 59 104', P.batLine, 1.8);
  s += `<ellipse cx="44" cy="103" rx="3.4" ry="2.2" fill="#ff8fb0" opacity="0.6"/><ellipse cx="66" cy="103" rx="3.4" ry="2.2" fill="#ff8fb0" opacity="0.6"/>`;
  // nightcap on the top of its (upside-down) head = hanging down, floppy tip with a pompom
  let stripes = '';
  for (const [y, k] of [[114, 0], [121, 1], [128, 0]]) stripes += `<rect x="20" y="${y}" width="80" height="4.5" transform="rotate(-14 55 120)" fill="${k ? P.capB : P.capA}"/>`;
  const cap = 'M40 112Q55 118 70 112Q72 122 66 128Q62 132 76 131Q70 134 62 133Q46 132 42 124Q38 118 40 112Z';
  s += shape(cap, P.capB, '#d8e6f6', P.capLine, { sw: 2.4, off: [-1.5, -1.5], inner: stripes });
  s += shape(rrect(37, 108, 36, 7, 3.5), P.capB, '#d8e6f6', P.capLine, { sw: 2.2, off: [-1, -1.5] });
  s += shape(circ(79, 131, 5), P.capB, '#d8e6f6', P.capLine, { sw: 2, off: [-1.2, -1.2] });
  return s;
}

// ================================================================= BOO THE LITTLE GHOST (128 x 96)
// body centre (64,36); ring centre (64,87.5) r 4.5, its inner bottom (the hook point) at y 92
function drone() {
  PFX = 'dr'; _id = 0;
  let s = '';
  // pink ribbon from the bow to the ring
  s += tube('M64 60Q59 68 64 74Q68 79 64 83', P.ribbon, P.ribbonLine, 3.6, 1.6);
  s += `<circle cx="64" cy="87.5" r="4.5" fill="none" stroke="${P.ringLine}" stroke-width="5.2"/><circle cx="64" cy="87.5" r="4.5" fill="none" stroke="${P.ring}" stroke-width="2.4"/>`;
  // ghost: round dome with a wavy hem
  const body = 'M36 36C36 16 48 6 64 6C80 6 92 16 92 36V56Q87 63 81 57Q75 64 69.5 58Q64 64 58.5 58Q53 64 47 57Q41 63 36 56Z';
  const arms = [ell(34, 42, 6, 4.5), ell(94, 34, 6, 4.5)];
  s += shape(arms, P.ghost, P.ghostShade, P.ghostLine, { off: [-1, -1.5] });
  s += shape(body, P.ghost, P.ghostShade, P.ghostLine, { off: [-5, -4], hi: [48, 16, 6, 3, -35], hiOp: 0.8 });
  // arms (little nubs; one waving up)
  s += `<g transform="rotate(-25 92 36)">` + shape(ell(96, 36, 7, 5), P.ghost, P.ghostShade, P.ghostLine, { sw: 2.6, off: [-1, -1.5] }) + `</g>`;
  s += `<g transform="rotate(20 36 42)">` + shape(ell(32, 42, 7, 5), P.ghost, P.ghostShade, P.ghostLine, { sw: 2.6, off: [-1, -1.5] }) + `</g>`;
  // face
  s += `<ellipse cx="55" cy="32" rx="5" ry="6.4" fill="#2b2448"/><ellipse cx="73" cy="32" rx="5" ry="6.4" fill="#2b2448"/>`;
  s += `<circle cx="53.4" cy="29.6" r="2.1" fill="#fff"/><circle cx="71.4" cy="29.6" r="2.1" fill="#fff"/><circle cx="56.6" cy="34.6" r="0.9" fill="#fff"/><circle cx="74.6" cy="34.6" r="0.9" fill="#fff"/>`;
  s += `<ellipse cx="48" cy="41" rx="4.4" ry="2.6" fill="#ff8fb8" opacity="0.6"/><ellipse cx="80" cy="41" rx="4.4" ry="2.6" fill="#ff8fb8" opacity="0.6"/>`;
  s += line('M59.5 41Q64 45.5 68.5 41', '#2b2448', 2);
  // pink bow at the hem
  s += shape(['M64 58L54 52Q51 58 54 64Z', 'M64 58L74 52Q77 58 74 64Z'], P.ribbon, P.ribbonShade, P.ribbonLine, { sw: 1.8, off: [-1, -1] });
  s += `<circle cx="64" cy="58" r="3" fill="${P.ribbonShade}" stroke="${P.ribbonLine}" stroke-width="1.6"/>`;
  return s;
}

// ================================================================= FINISH: castle door + glowing storybook (160 x 300)
function finish() {
  PFX = 'fi'; _id = 0;
  let s = '';
  // stone lintel joining the ceiling (y 0..30)
  s += shape('M0 0H160V28H0Z', P.stone, P.stoneShade, P.stoneLine, { off: [0, -4],
    inner: line('M0 14H160M40 0V14M100 0V14M70 14V28M130 14V28M14 14V28', P.stoneLine, 1.6, ' opacity="0.6"') });
  // stone arch frame
  const archO = 'M18 290V156A62 62 0 0 1 142 156V290Z';
  const archI = 'M32 290V158A48 48 0 0 1 128 158V290Z';
  let stones = '';
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI + (i * Math.PI) / 8;
    stones += line(`M${f(80 + 48 * Math.cos(a))} ${f(158 + 48 * Math.sin(a))}L${f(80 + 62 * Math.cos(a))} ${f(156 + 62 * Math.sin(a))}`, P.stoneLine, 1.8);
  }
  for (let y = 184; y < 290; y += 26) stones += line(`M18 ${y}H32M128 ${y}H142`, P.stoneLine, 1.8);
  s += shape(archO, P.stone, P.stoneShade, P.stoneLine, { off: [-3, -3], inner: stones });
  // warm light inside, a soft rug and a little window of light at the back
  const [wu, wdef] = linear(0, 300, 0, 110, [[0, P.warm2], [0.5, P.warm1], [1, P.warm0]]);
  s += wdef + shape(archI, '#ffe7a8', null, P.stoneLine, { sw: 2, inner: `<path d="${archI}" fill="${wu}"/>` +
    `<path d="M32 158A48 48 0 0 1 128 158V200Q80 160 32 206Z" fill="#fffbe8" opacity="0.6"/>` +
    `<path d="M46 290L62 250H98L114 290Z" fill="#e0485a" opacity="0.8"/><path d="M54 290L66 258H94L106 290Z" fill="#ffb0b8" opacity="0.5"/>` +
    glow(80, 220, 40, '#ffffff', 0.5, 0.2) });
  // the door leaf swung open against the right side
  const leafD = 'M128 290V162Q128 130 106 116V270Z';
  s += shape(leafD, P.doorWood, P.doorShade, P.doorLine, { off: [-3, 0], inner: line('M120 150V284M113 128V276', P.doorShade, 1.8) +
    `<circle cx="111" cy="214" r="3" fill="${P.brass}" stroke="${P.brassLine}" stroke-width="1.4"/>` + line('M107 170H127M107 256H127', P.ironShade, 3) });
  // doorstep on the floor (y 270..300)
  s += shape(rrect(8, 284, 144, 16, 4), P.stone, P.stoneShade, P.stoneLine, { off: [0, -4], hi: [50, 288, 30, 1.6], hiOp: 0.5 });
  // the giant open storybook glowing above the arch (centre (80,60))
  s += glow(80, 60, 52, '#ffe9a0', 0.75, 0.3);
  const cover = 'M14 44Q46 34 80 46Q114 34 146 44V86Q114 78 80 88Q46 78 14 86Z';
  s += shape(cover, P.bookR, P.bookRS, P.bookRL, { off: [0, -3] });
  const pageL = 'M20 40Q50 30 79 42V82Q50 72 20 80Z', pageR = 'M81 42Q110 30 140 40V80Q110 72 81 82Z';
  let sq = '';
  for (let i = 0; i < 4; i++) {
    const y = 48 + i * 7.5;
    sq += line(`M28 ${y}q6 -3 12 0t12 0t12 -1`, '#c9b48e', 1.6) + line(`M89 ${y - 1}q6 -3 12 0t12 0t12 1`, '#c9b48e', 1.6);
  }
  s += shape([pageL, pageR], P.page, P.pageShade, '#8a6a3e', { sw: 2, off: [2, -2], inner: sq });
  s += line('M80 43V86', '#8a6a3e', 2);
  s += glow(80, 60, 18, '#ffffff', 0.8, 0.35);
  // ribbon bookmark hanging down
  s += shape('M76 84H84V112L80 107L76 112Z', P.bookmark, '#b8303f', '#5a1420', { sw: 1.8, off: [-1.5, 0] });
  // sparkles around the book
  for (const [x, y, r] of [[10, 30, 4], [150, 30, 4.5], [24, 96, 3], [138, 98, 3.4]])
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

// ================================================================= LANTERN (64 x 80) — HUD combo meter frame
// The glass area x 14..50, y 22..66 is left fully transparent (only two thin highlight strokes) for the renderer's fill.
function lantern() {
  PFX = 'ln'; _id = 0;
  let s = '';
  // handle ring
  s += `<circle cx="32" cy="7" r="4.4" fill="none" stroke="${P.brassLine}" stroke-width="5"/><circle cx="32" cy="7" r="4.4" fill="none" stroke="${P.brass}" stroke-width="2.2"/>`;
  // cap (y 9..22)
  s += shape('M19 16.5L25 11H39L45 16.5Z', P.brass, P.brassShade, P.brassLine, { sw: 2, off: [-2, 0], hi: [28, 13, 3, 0.9, 0], hiOp: 0.5 });
  s += shape(rrect(8, 15, 48, 5, 2.5), P.brass, P.brassShade, P.brassLine, { sw: 2, off: [0, -1.5] });
  // side posts (outside the glass: x 6.4..14 and 50..57.6)
  s += shape([rrect(8, 19, 4.4, 50, 2), rrect(51.6, 19, 4.4, 50, 2)], P.brass, P.brassShade, P.brassLine, { sw: 1.6, off: [-1.5, 0] });
  // base (y 66..79.5)
  s += shape(rrect(7, 68, 50, 5.5, 2.75), P.brass, P.brassShade, P.brassLine, { sw: 2, off: [0, -1.5] });
  s += shape('M15 73.5H49L46 77.5H18Z', P.brassShade, null, P.brassLine, { sw: 2 });
  // glass highlights
  s += line('M18 27V44M21 25.5V31', '#ffffff', 1.4, ' opacity="0.55"');
  return s;
}

// ================================================================= ICON (256 x 256)
function firefly(x, y, k, kind, prefix) {
  return `<g transform="translate(${x} ${y}) scale(${k}) translate(-32 -32)">${fireflySvg(kind, prefix)}</g>`;
}
function icon() {
  let s = '';
  PFX = 'ic'; _id = 0;
  const [u, def] = radial(128, 100, 170, [[0, P.navy, 1], [1, P.navy2, 1]]);
  s += def + `<circle cx="128" cy="128" r="122" fill="${u}"/>`;
  const cid = 'icclip';
  s += `<clipPath id="${cid}"><circle cx="128" cy="128" r="122"/></clipPath><g clip-path="url(#${cid})">`;
  // big moon (lower left) + stars
  s += glow(212, 94, 48, P.moon, 0.35, 0.12);
  s += shape(circ(212, 94, 27), P.moon, P.moonShade, '#c9a860', { sw: 0, off: [-4, -4] });
  s += `<circle cx="205" cy="87" r="4.6" fill="${P.moonShade}" opacity="0.6"/><circle cx="219" cy="104" r="3.2" fill="${P.moonShade}" opacity="0.6"/>`;
  for (const [x, y, r] of [[200, 92, 2], [222, 132, 1.6], [30, 172, 1.6], [180, 214, 1.4], [110, 228, 1.4]]) s += `<circle cx="${x}" cy="${y}" r="${r}" fill="#e6ecff" opacity="0.9"/>`;
  // castle tower silhouette (lower right) with a lit window
  s += `<path d="M190 256V196H234V256Z" fill="${P.tower}"/><path d="M184 198L212 158L240 198Z" fill="${P.tower}"/>`;
  s += `<path d="M190 196h8v-6h8v6h8v-6h8v6h6v4h-38Z" fill="${P.tower}"/>`;
  s += `<path d="M206 228V218Q212 210 218 218V228Z" fill="#ffd77a"/>`;
  s += `<path d="M0 238Q70 222 140 236Q200 248 256 232V256H0Z" fill="#0b1030"/>`;
  s += `</g>`;
  // Smidge hanging upside-down from the beam (feet behind the beam), big head in the middle
  const k = 2.4, tx = 118 - 76 * k, ty = 152 + 46 * k;
  s += `<g clip-path="url(#${cid})">`;
  s += `<g transform="translate(${f(tx)} ${f(ty)}) scale(${k} ${-k})"><clipPath id="ichead"><rect x="0" y="0" width="128" height="82"/></clipPath>` +
    `<g clip-path="url(#ichead)">${smidge('icon', 'icb')}</g></g>`;
  PFX = 'ic'; _id = 200;
  // ceiling beam at the top
  s += shape(rrect(-10, 0, 276, 66, 4), P.beam, P.beamShade, P.beamLine, { off: [0, -6],
    inner: line('M-10 22H266M-10 44H266', P.beamShade, 2.4, ' opacity="0.7"') + [44, 100, 156, 212].map((x) => `<circle cx="${x}" cy="55" r="3" fill="${P.beamLine}"/>`).join('') });
  s += `</g>`;
  // a glowing gold firefly beside him
  PFX = 'ic'; _id = 300;
  s += glow(48, 184, 44, P.fly[1][0], 0.7, 0.28);
  s += firefly(48, 184, 1.45, 1, 'icf');
  PFX = 'ic'; _id = 400;
  s += `<circle cx="128" cy="128" r="122" fill="none" stroke="${P.badge}" stroke-width="7"/>`;
  return s;
}

// ================================================================= write
function write(name, w, h, body) {
  fs.writeFileSync(path.join(OUT, name), svg(w, h, body));
  console.log('wrote', name);
}
fs.mkdirSync(OUT, { recursive: true });
for (let i = 0; i < 4; i++) write(`ollie_run_${i}.svg`, 128, 128, smidge(i, 'r' + i));
write('ollie_air.svg', 128, 128, smidge('air', 'oa'));
write('ollie_bump.svg', 128, 128, smidge('bump', 'ob'));
write('ollie_happy.svg', 128, 128, smidge('happy', 'oh'));
for (let i = 0; i < 3; i++) write(`leaf_${i}.svg`, 64, 64, fireflySvg(i, 'l' + i));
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
