// Generates Tansy's Dino Egg Dash character + item SVGs. 100% original hand-written artwork.
// Usage: node gen.js [outDir]
// Contract: docs/DESIGN.md §3 (style) and §4.1 (files, viewBoxes, anchors).
const fs = require('fs');
const path = require('path');
const OUT = process.argv[2] || path.join(__dirname, '../../game/assets/default');
fs.mkdirSync(OUT, { recursive: true });

/* ================================ HELPERS ================================ */
const svg = (w, h, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n${body}\n</svg>\n`;
const R = 'stroke-linejoin="round" stroke-linecap="round"';
const f1 = n => Math.round(n * 10) / 10;
const rad = d => d * Math.PI / 180;
const pt = (cx, cy, r, deg) => [f1(cx + r * Math.cos(rad(deg))), f1(cy + r * Math.sin(rad(deg)))];
const files = [];
const write = (name, s) => { fs.writeFileSync(path.join(OUT, name), s); files.push(name); };
const E = (cx, cy, rx, ry, a = '') => `<ellipse cx="${f1(cx)}" cy="${f1(cy)}" rx="${f1(rx)}" ry="${f1(ry)}" ${a}/>`;
const Ci = (cx, cy, r, a = '') => `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r)}" ${a}/>`;
const P = (d, a = '') => `<path d="${d}" ${a}/>`;
const poly = p => 'M' + p.map(q => q.map(f1).join(',')).join(' L') + ' Z';
const line = p => 'M' + p.map(q => q.map(f1).join(',')).join(' L');
const fs_ = (fill, stroke, w = 3) => `fill="${fill}" stroke="${stroke}" stroke-width="${w}" ${R}`;
const st = (stroke, w) => `fill="none" stroke="${stroke}" stroke-width="${w}" ${R}`;
// smooth path through points (Catmull-Rom → cubic Bézier)
function smooth(p, closed = true) {
  const n = p.length, g = i => p[(i + n) % n];
  let d = `M${f1(p[0][0])},${f1(p[0][1])}`;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = closed ? g(i - 1) : p[Math.max(0, i - 1)], p1 = g(i), p2 = g(i + 1), p3 = closed ? g(i + 2) : p[Math.min(n - 1, i + 2)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${f1(c1[0])},${f1(c1[1])} ${f1(c2[0])},${f1(c2[1])} ${f1(p2[0])},${f1(p2[1])}`;
  }
  return d + (closed ? ' Z' : '');
}
function sparkle(x, y, s, c = '#ffffff', k = 0.22) {
  const a = s * k;
  return `<path d="M${f1(x)},${f1(y - s)} Q${f1(x + a)},${f1(y - a)} ${f1(x + s)},${f1(y)} Q${f1(x + a)},${f1(y + a)} ${f1(x)},${f1(y + s)} ` +
    `Q${f1(x - a)},${f1(y + a)} ${f1(x - s)},${f1(y)} Q${f1(x - a)},${f1(y - a)} ${f1(x)},${f1(y - s)} Z" fill="${c}"/>`;
}
function starPts(cx, cy, ro, ri, n = 5, rot = -90) {
  const p = [];
  for (let i = 0; i < n * 2; i++) p.push(pt(cx, cy, i % 2 ? ri : ro, rot + i * 180 / n));
  return p;
}
// rounded star path (smooth through points with slight rounding)
const starPath = (cx, cy, ro, ri, rot = -90) => poly(starPts(cx, cy, ro, ri, 5, rot));
const heartPath = (cx, cy, s) => // heart of half-width s centred at (cx, cy)
  `M${f1(cx)},${f1(cy + s * 0.95)} C${f1(cx - s * 0.3)},${f1(cy + s * 0.62)} ${f1(cx - s * 1.05)},${f1(cy + s * 0.2)} ${f1(cx - s * 1.0)},${f1(cy - s * 0.32)} ` +
  `C${f1(cx - s * 0.95)},${f1(cy - s * 0.92)} ${f1(cx - s * 0.2)},${f1(cy - s * 1.0)} ${f1(cx)},${f1(cy - s * 0.48)} ` +
  `C${f1(cx + s * 0.2)},${f1(cy - s * 1.0)} ${f1(cx + s * 0.95)},${f1(cy - s * 0.92)} ${f1(cx + s * 1.0)},${f1(cy - s * 0.32)} ` +
  `C${f1(cx + s * 1.05)},${f1(cy + s * 0.2)} ${f1(cx + s * 0.3)},${f1(cy + s * 0.62)} ${f1(cx)},${f1(cy + s * 0.95)} Z`;
// a tapered blob along a centreline: c(t) → [x,y], hw(t) → half width; returns a smooth closed path
function taper(c, hw, N = 14) {
  const L = [], Rr = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, a = c(Math.max(0, t - 0.01)), b = c(Math.min(1, t + 0.01));
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, p = c(t), w = hw(t);
    L.push([p[0] + nx * w, p[1] + ny * w]); Rr.push([p[0] - nx * w, p[1] - ny * w]);
  }
  return smooth([...L, ...Rr.reverse()]);
}
const qb = (a, b, c) => t => [(1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * b[0] + t * t * c[0], (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * b[1] + t * t * c[1]];


/* ================================ PALETTE ================================ */
const TS = {
  fur: '#f07a2a', shade: '#c95a17', line: '#6a2a0c', hi: '#ffa65e', cream: '#fff1dc', creamD: '#e6cba6',
  sock: '#4a2a20', sockL: '#6e4436', sockLine: '#2a1610', pad: '#8a5a4e',
  teal: '#1fa7a0', tealD: '#167a76', strap: '#0f5753', tealL: '#7fe0d8',
  brass: '#e0b04a', brassD: '#a87a22', brassLine: '#5a3e10', glass: '#fff3c4',
  eye: '#2b2034', nose: '#3a2228', blush: '#ff8f7a',
};
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/* ================================ TANSY (¾ back view) ================================ */
// Shared geometry (all frames): body (64,72) ≈ 76 wide (x 26..102), head (64,34) rx24 ry19, feet line y=120.
const BODYD = smooth([[64, 47], [85, 50], [99, 61], [103, 79], [95, 97], [64, 104], [33, 97], [25, 79], [29, 61], [43, 50]]);
const HEADG = [64, 34, 24, 19];

function limb(a, b, w, sockFrom = 0.5) {
  const d = `M${f1(a[0])},${f1(a[1])} L${f1(b[0])},${f1(b[1])}`;
  const m = [a[0] + (b[0] - a[0]) * sockFrom, a[1] + (b[1] - a[1]) * sockFrom];
  const ds = `M${f1(m[0])},${f1(m[1])} L${f1(b[0])},${f1(b[1])}`;
  return P(d, st(TS.line, w + 6)) + P(d, st(TS.fur, w)) + P(ds, st(TS.sock, w));
}
function frontLeg(x, footY, sg) {
  return limb([x - sg * 2, 82], [x, footY - 6], 10, 0.4) + E(x + sg * 1.5, footY - 4, 7.5, 4.6, fs_(TS.sock, TS.sockLine, 3));
}
function hindLeg(x, o) {
  const { y, ry = 5, rot = 0 } = o;
  const k = ry / 7;
  let s = limb([x, 90], [x + rot * 0.15, y - 3], 14, 0.5);
  s += `<g transform="translate(${f1(x + rot * 0.15)},${y}) rotate(${rot})">` + E(0, 0, 10.5, ry + 1.5, fs_(TS.sock, TS.sockLine, 3));
  if (ry >= 5) s += E(0, 1.6 * k, 4.2, 3 * k, `fill="${TS.pad}"`) + Ci(-5.2, -2.6 * k, 1.8, `fill="${TS.pad}"`) + Ci(0, -4 * k, 1.8, `fill="${TS.pad}"`) + Ci(5.2, -2.6 * k, 1.8, `fill="${TS.pad}"`);
  else s += P('M-4.5,0 L-4.5,2.6 M0,0.4 L0,3 M4.5,0 L4.5,2.6', st(TS.sockL, 1.6));
  return s + '</g>';
}
// big fluffy tail with a cream tip: centreline base → mid → tip (quadratic), scalloped fluffy edge
function fluffy(c, hw, N, bump) {
  const L = [], Rr = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, a = c(Math.max(0, t - 0.01)), b = c(Math.min(1, t + 0.01));
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, p = c(t);
    const w = hw(t) + (i % 2 && i > 0 && i < N ? bump : 0);
    L.push([p[0] + nx * w, p[1] + ny * w]); Rr.push([p[0] - nx * w, p[1] - ny * w]);
  }
  // rounded tip: two points beyond the end
  const e = c(1), q = c(0.98), dx = e[0] - q[0], dy = e[1] - q[1], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, w = hw(1);
  const tip = [[e[0] + ux * w * 0.9 - uy * w * 0.6, e[1] + uy * w * 0.9 + ux * w * 0.6], [e[0] + ux * w * 1.15, e[1] + uy * w * 1.15], [e[0] + ux * w * 0.9 + uy * w * 0.6, e[1] + uy * w * 0.9 - ux * w * 0.6]];
  return smooth([...L, ...tip, ...Rr.reverse()]);
}
let tailMaxY = 0;
function tail(id, tip, mid, base = [64, 92]) {
  const c = qb(base, mid, tip);
  const hw = t => 6 + 13 * Math.pow(Math.sin(Math.PI * (0.1 + 0.78 * t)), 0.75);
  const d = fluffy(c, hw, 12, 2.8);
  d.replace(/-?\d+(\.\d+)?,(-?\d+(\.\d+)?)/g, (m, x, xf, y) => { tailMaxY = Math.max(tailMaxY, +y); return m; });
  // cream tip: everything past a zigzag line across the tail at t = 0.68
  const t0 = 0.68, p0 = c(t0), q0 = c(t0 + 0.01), l = Math.hypot(q0[0] - p0[0], q0[1] - p0[1]) || 1, ux = (q0[0] - p0[0]) / l, uy = (q0[1] - p0[1]) / l, nx = -uy, ny = ux;
  const zz = [];
  for (let i = -4; i <= 4; i++) { const o = i * 5.5, a = i % 2 ? 2.6 : -1.4; zz.push([p0[0] + nx * o + ux * a, p0[1] + ny * o + uy * a]); }
  const tipD = poly([...zz, [p0[0] + nx * 26 + ux * 60, p0[1] + ny * 26 + uy * 60], [p0[0] - nx * 26 + ux * 60, p0[1] - ny * 26 + uy * 60]].reverse().slice(0).reverse());
  const clip = `<defs><clipPath id="${id}t"><path d="${d}"/></clipPath></defs>`;
  const sh = `<g transform="translate(-2.5,-3)">${P(d, `fill="${TS.fur}"`)}</g>`;
    return clip + P(d, `fill="${TS.shade}"`) + `<g clip-path="url(#${id}t)">` + sh + P(tipD, `fill="${TS.creamD}"`) +
    `<g transform="translate(-2,-2.5)">${P(tipD, `fill="${TS.cream}"`)}</g></g>` + P(d, st(TS.line, 3));
}
function body(id) {
  const clip = `<defs><clipPath id="${id}b"><path d="${BODYD}"/></clipPath></defs>`;
  return clip + P(BODYD, `fill="${TS.shade}"`) + `<g clip-path="url(#${id}b)">` + E(58, 66, 38, 29, `fill="${TS.fur}"`) +
    // soft spine stripe
    P('M64,50 Q66,74 64,100', st(TS.shade, 5) + ' opacity="0.35"') + '</g>' + P(BODYD, st(TS.line, 3.2)) +
    P('M36,80 q3,-3 6,0 M86,88 q3,-3 6,0', st(TS.shade, 2)) + E(38, 62, 8, 4, `transform="rotate(-30 38 62)" fill="${TS.hi}"`);
}
function ear(side, flat, id) {
  // left ear (side -1); right ear mirrored. Dark back, orange base, light rim on the outer edge.
  const m = x => side < 0 ? x : 128 - x;
  const A = [m(42), 28], B = [m(59), 18], T = [m(33), 1];
  const d = `M${A[0]},${A[1]} Q${m(35)},${14} ${T[0]},${T[1]} Q${m(51)},${6} ${B[0]},${B[1]} Z`;
  const pivot = [m(50), 23];
  const g = flat ? `<g transform="rotate(${side * 58} ${pivot[0]} ${pivot[1]})">` : '<g>';
  return g + `<defs><clipPath id="${id}e${side}"><path d="${d}"/></clipPath></defs>` + P(d, `fill="${TS.sock}"`) +
    `<g clip-path="url(#${id}e${side})">` + E(m(52), 27, 12, 9, `fill="${TS.fur}"`) + E(m(53), 26, 9, 6, `fill="${TS.fur}"`) +
    P(`M${m(37)},6 Q${m(38)},16 ${m(44)},24`, st(TS.sockL, 2.4)) + '</g>' + P(d, st(TS.sockLine, 3)) + '</g>';
}
function ruff(side) {
  const m = x => side < 0 ? x : 128 - x;
  const p = [[48, 27], [32, 30], [23, 37], [31, 41], [24, 48], [36, 50], [33, 56], [46, 53]].map(([x, y]) => [m(x), y]);
  return P(smooth(p), fs_(TS.cream, TS.line, 3)) + P(`M${m(31)},${41} L${m(37)},${42} M${m(36)},${50} L${m(41)},${50}`, st(TS.creamD, 2));
}
function head(face, id) {
  const [hx, hy, rx, ry] = HEADG;
  const flat = face === 'ouch';
  let s = ear(-1, flat, id) + ear(1, flat, id) + ruff(-1) + ruff(1);
  // the muzzle sticking out when the head is turned
  if (face === 'ouch') s += P('M48,30 Q30,32 19,41 Q30,49 48,47 Z', fs_(TS.cream, TS.line, 3));
  if (face === 'happy') s += P('M80,30 Q98,32 109,41 Q98,49 80,47 Z', fs_(TS.cream, TS.line, 3));
  s += `<defs><clipPath id="${id}h">${E(hx, hy, rx, ry)}</clipPath></defs>` + E(hx, hy, rx, ry, `fill="${TS.shade}"`) +
    `<g clip-path="url(#${id}h)">` + E(hx - 3, hy - 4, rx - 1, ry - 2, `fill="${TS.fur}"`) +
    (face === 'ouch' ? E(44, 42, 10, 8, `fill="${TS.cream}"`) : '') + (face === 'happy' ? E(84, 42, 10, 8, `fill="${TS.cream}"`) : '') + '</g>' +
    E(hx, hy, rx, ry, st(TS.line, 3.2)) + E(54, 22, 8, 4, `transform="rotate(-18 54 22)" fill="${TS.hi}"`) +
    P('M59,17 q2.5,-3 5,-0.5 q2.5,-3 5,0.5', st(TS.shade, 1.8));
  if (face === 'ouch') {
    s += E(19.5, 41, 4, 3.2, `fill="${TS.nose}"`) + Ci(18.5, 39.8, 1, 'fill="#ffffff" opacity="0.8"') +
      P('M40,25 L47,29.5 L40,34', st(TS.eye, 3)) + E(46, 41, 3.4, 2.2, `fill="${TS.blush}" opacity="0.85"`) + P('M26,46 q4,1.6 8,-0.5', st(TS.line, 2));
    s += P(starPath(100, 12, 7, 3.2), fs_('#ffd23f', '#b88a12', 1.6)) +
      P('M84,16 C82,8 92,4 96,10 C99,15 92,18 90,13', st('#ffffff', 1.8));
  } else if (face === 'happy') {
    s += E(108.5, 41, 4, 3.2, `fill="${TS.nose}"`) + Ci(107.5, 39.8, 1, 'fill="#ffffff" opacity="0.8"') +
      P('M76,31 Q81,24 86,31', st(TS.eye, 3.2)) + E(82, 41, 3.6, 2.4, `fill="${TS.blush}" opacity="0.85"`) +
      P('M88,46 Q96,54 104,46 Q96,50 88,46 Z', fs_(TS.eye, TS.eye, 2)) + P('M92,49.4 Q96,51.6 99,49.5', st('#ff9aa8', 1.6));
  }
  return s;
}
function satchel() {
  let s = '';
  // straps over the shoulders
  for (const d of ['M49,60 Q44,53 40,49', 'M75,60 Q80,53 86,49']) s += P(d, st(TS.sockLine, 7)) + P(d, st(TS.strap, 4));
  s += `<rect x="44" y="58" width="36" height="28" rx="7" ${fs_(TS.tealD, TS.strap, 3)}/>`;
  s += P('M44,65 Q44,57 51,57 L73,57 Q80,57 80,65 L80,72 Q62,81 44,72 Z', fs_(TS.teal, TS.strap, 3));
  s += P('M48,70.5 Q62,77 76,70.5', st(TS.tealL, 1.2) + ' stroke-dasharray="2 2" opacity="0.8"');
  s += P('M49,61 L60,61', st(TS.tealL, 2) + ' opacity="0.85"');
  s += `<rect x="58.5" y="72" width="7" height="8" rx="1.6" ${fs_(TS.brass, TS.brassLine, 1.8)}/>` + Ci(62, 76, 1.2, `fill="${TS.brassLine}"`);
  // side loop for the lantern
  s += Ci(81, 71, 3, st(TS.brassLine, 3.6)) + Ci(81, 71, 3, st(TS.brass, 1.8));
  return s;
}
function lantern(hx, hy, ang) {
  let s = `<g transform="rotate(${ang} ${hx} ${hy})">`;
  s += P(`M${hx},${hy} L${hx},${hy + 5}`, st(TS.brassLine, 2.2));
  s += P(`M${hx - 3.5},${hy + 7} Q${hx},${hy + 1} ${hx + 3.5},${hy + 7}`, st(TS.brassLine, 1.8));
  s += P(poly([[hx - 6, hy + 10], [hx - 3.5, hy + 6], [hx + 3.5, hy + 6], [hx + 6, hy + 10]]), fs_(TS.brass, TS.brassLine, 2));
  s += `<rect x="${hx - 5.5}" y="${hy + 10}" width="11" height="12" rx="3" ${fs_(TS.glass, TS.brassLine, 2)}/>`;
  s += Ci(hx, hy + 16, 2.6, 'fill="#ffd66b"') + P(`M${hx - 2.5},${hy + 12.5} L${hx - 2.5},${hy + 15}`, st('#ffffff', 1.4));
  s += `<rect x="${hx - 6.5}" y="${hy + 21}" width="13" height="4" rx="1.5" ${fs_(TS.brassD, TS.brassLine, 2)}/>`;
  return s + '</g>';
}

function tansy(o) {
  const id = o.id, b = o.bob || 0;
  let s = frontLeg(30, o.fl, -1) + frontLeg(98, o.fr, 1) + hindLeg(44, o.hl) + hindLeg(84, o.hr);
  let up = head(o.face, id) + body(id);
  if (o.wave) {
    up += P('M94,68 Q108,60 111,44', st(TS.line, 14)) + P('M94,68 Q108,60 111,44', st(TS.fur, 8)) + P('M107,55 Q110,50 111,44', st(TS.sock, 8)) +
      `<g transform="rotate(16 112 39)">` + E(112, 39, 9, 9.5, fs_(TS.sock, TS.sockLine, 3)) + Ci(105.5, 31.5, 3.6, fs_(TS.sock, TS.sockLine, 2.4)) + Ci(112, 29, 3.8, fs_(TS.sock, TS.sockLine, 2.4)) + Ci(118.5, 31.5, 3.6, fs_(TS.sock, TS.sockLine, 2.4)) + E(112, 40.5, 4.5, 3.6, `fill="${TS.pad}"`) + '</g>' +
      P('M121,46 Q126,40 124,34', st(TS.line, 2) + ' opacity="0.55"');
  }
  up += satchel();
  const lan = lantern(83, 73, o.lan || 0);
  s += `<g transform="translate(0,${b})">` + up + (o.lanBehind ? lan : '') + tail(id, o.tail[1], o.tail[0]) + (o.lanBehind ? '' : lan) + '</g>';
  return s;
}

// Run cycle: frame 0 left hind planted / right kicked; 2 mirrored; 1 & 3 passing with a −2 px bob. Tail swishes, lantern swings.
const RUN = [
  { fl: 112, fr: 106, hl: { y: 115, ry: 4 }, hr: { y: 107, ry: 7, rot: 8 }, tail: [[104, 112], [108, 70]], lan: -10 },
  { fl: 109, fr: 109, hl: { y: 111, ry: 5.5 }, hr: { y: 112, ry: 5.5 }, tail: [[88, 118], [106, 92]], lan: 0, bob: -2 },
  { fl: 106, fr: 112, hl: { y: 107, ry: 7, rot: -8 }, hr: { y: 115, ry: 4 }, tail: [[24, 112], [20, 70]], lan: 10 },
  { fl: 109, fr: 109, hl: { y: 112, ry: 5.5 }, hr: { y: 111, ry: 5.5 }, tail: [[40, 118], [22, 92]], lan: 0, bob: -2 },
];
RUN.forEach((r, i) => write(`tansy_${i}.svg`, svg(128, 128, tansy({ id: 't' + i, ...r }))));
write('tansy_jump.svg', svg(128, 128, tansy({
  id: 'tj', fl: 100, fr: 100, hl: { y: 112, ry: 7.5, rot: 14 }, hr: { y: 112, ry: 7.5, rot: -14 },
  tail: [[32, 110], [14, 78]], lan: 24,
})));
write('tansy_ouch.svg', svg(128, 128, tansy({
  id: 'tu', fl: 110, fr: 110, hl: { y: 114, ry: 4.5 }, hr: { y: 110, ry: 6, rot: 10 }, tail: [[98, 116], [106, 86]], lan: -16, face: 'ouch',
})));
write('tansy_happy.svg', svg(128, 128, tansy({
  id: 'th', fl: 112, fr: 112, hl: { y: 115, ry: 4 }, hr: { y: 115, ry: 4 }, tail: [[30, 102], [18, 64]], lan: 4, face: 'happy', wave: true,
})));

if (tailMaxY > 126) console.warn('tail overflows the feet area: max y', tailMaxY);

/* ================================ EGGS ================================ */
// egg outline: wider at the bottom by k; centred (cx, cy)
function eggPath(cx, cy, rx, ry, k) {
  const p = [];
  for (let i = 0; i < 24; i++) { const t = i / 24 * Math.PI * 2, s = Math.sin(t); p.push([cx + rx * Math.cos(t) * (1 + k * s), cy + ry * s]); }
  return smooth(p);
}
const EGGS = [
  { geo: [32, 35, 21, 24, 0.1], fill: '#fff4dc', shade: '#ecd2a6', line: '#8a5a3a', mark: '#8a5a3a' },
  { geo: [32, 34, 15.5, 26, 0.14], fill: '#7fd8e6', shade: '#4fb4c8', line: '#1f6a7a', mark: '#2a8a9a' },
  { geo: [32, 35, 24, 22, 0.07], fill: '#ff8fb3', shade: '#e2668f', line: '#9a2a52', mark: '#ffffff' },
];
function egg(kind, id) {
  const A = EGGS[kind], [cx, cy, rx, ry, k] = A.geo, d = eggPath(cx, cy, rx, ry, k);
  let s = `<defs><clipPath id="${id}g"><path d="${d}"/></clipPath></defs>`;
  s += P(d, fs_('#fffbea', '#fffbea', 7) + ' opacity="0.9"'); // soft light rim
  s += P(d, `fill="${A.shade}"`) + `<g clip-path="url(#${id}g)">` + E(cx - 3, cy - 4, rx, ry, `fill="${A.fill}"`);
  seed = 11 + kind * 5;
  if (kind === 0) {
    for (let i = 0; i < 16; i++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * 0.85; s += E(cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r, 1.4 + rnd() * 1.6, 1.1 + rnd() * 1.2, `fill="${A.mark}" transform="rotate(${f1(rnd() * 180)} ${f1(cx + Math.cos(a) * rx * r)} ${f1(cy + Math.sin(a) * ry * r)})"`); }
  } else if (kind === 1) {
    [[26, 20, 4.2], [38, 28, 5], [27, 38, 5.5], [39, 47, 4.5], [30, 53, 3.6], [36, 14, 2.8], [22, 47, 3]].forEach(([x, y, r]) => { s += E(x, y, r, r * 0.85, `fill="${A.mark}"`); });
  } else {
    const zz = []; for (let x = 4, i = 0; x <= 60; x += 6, i++) zz.push([x, i % 2 ? 29 : 37]);
    s += P(line(zz), st(A.mark, 4.2)) + P(line(zz.map(([x, y]) => [x, y + 7])), st('#ffd1e0', 2));
    s += Ci(22, 48, 2.4, 'fill="#ffffff" opacity="0.8"') + Ci(42, 49, 2.4, 'fill="#ffffff" opacity="0.8"') + Ci(32, 18, 2.2, 'fill="#ffffff" opacity="0.8"');
  }
  s += '</g>' + P(d, st(A.line, 3));
  s += E(cx - rx * 0.42, cy - ry * 0.38, 3.4, 6.5, `transform="rotate(22 ${f1(cx - rx * 0.42)} ${f1(cy - ry * 0.38)})" fill="#ffffff" opacity="0.95"`) +
    Ci(cx - rx * 0.12, cy - ry * 0.72, 1.6, 'fill="#ffffff" opacity="0.9"');
  return s;
}
[0, 1, 2].forEach(k => write(`egg_${k}.svg`, svg(64, 64, egg(k, 'e' + k))));

/* ================================ OBSTACLES ================================ */
const RK = { fill: '#7f8fa6', shade: '#62718a', hi: '#a9b8cc', line: '#3e4a5e', moss: '#6aa84f', mossD: '#4a8434', mossL: '#9cd27a', mossLine: '#2f5a22' };
function blob(cx, cy, rx, ry, sd, n = 12, j = 0.08) {
  seed = sd; const p = [];
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, r = 1 - j + rnd() * j * 2; p.push([cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r]); }
  return smooth(p);
}
function boulder(id, cx, cy, rx, ry, sd, moss) {
  const d = blob(cx, cy, rx, ry, sd);
  let s = `<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs>` + P(d, `fill="${RK.shade}"`) +
    `<g clip-path="url(#${id})">` + E(cx - rx * 0.12, cy - ry * 0.16, rx * 0.92, ry * 0.86, `fill="${RK.fill}"`) +
    P(`M${f1(cx + rx * 0.2)},${f1(cy - ry * 0.1)} l5,6 l-2,7 M${f1(cx - rx * 0.5)},${f1(cy + ry * 0.3)} l6,3`, st(RK.line, 1.8) + ' opacity="0.6"') + '</g>' +
    P(d, st(RK.line, 3)) + E(cx - rx * 0.45, cy - ry * 0.45, rx * 0.22, ry * 0.13, `transform="rotate(-20 ${f1(cx - rx * 0.45)} ${f1(cy - ry * 0.45)})" fill="${RK.hi}"`);
  if (moss) {
    const [mx, my, mw] = moss;
    const md = `M${mx - mw},${my + 2} Q${mx - mw + 2},${my - 7} ${mx - mw * 0.4},${my - 6} Q${mx - mw * 0.1},${my - 11} ${mx + mw * 0.3},${my - 7} Q${mx + mw - 2},${my - 8} ${mx + mw},${my + 1} Q${mx + mw * 0.6},${my + 5} ${mx + mw * 0.45},${my + 9} Q${mx + mw * 0.3},${my + 4} ${mx},${my + 4} Q${mx - mw * 0.4},${my + 8} ${mx - mw * 0.55},${my + 4} Q${mx - mw * 0.8},${my + 5} ${mx - mw},${my + 2} Z`;
    s += P(md, fs_(RK.moss, RK.mossLine, 2.6)) + P(`M${mx - mw * 0.6},${my - 3} q${mw * 0.3},-4 ${mw * 0.6},-2`, st(RK.mossL, 2));
  }
  return s;
}
function tower0() {
  let s = E(64, 154, 54, 5, 'fill="#000000" opacity="0.18"');
  s += boulder('r1', 64, 128, 54, 26, 3, [44, 104, 16]);
  s += boulder('r2', 60, 85, 42, 23, 9, [76, 64, 13]);
  s += boulder('r3', 68, 44, 32, 24, 21, [56, 22, 12]);
  // a little fern sprig on the side
  s += P('M112,140 Q118,126 124,120', st(RK.mossLine, 4)) + P('M112,140 Q118,126 124,120', st(RK.moss, 2));
  return s;
}
function frond(root, ang, len, droop, w, col) {
  const a = rad(ang), tip = [root[0] + Math.cos(a) * len, root[1] + Math.sin(a) * len + droop];
  const mid = [root[0] + Math.cos(a) * len * 0.55, root[1] + Math.sin(a) * len * 0.55 - Math.abs(Math.cos(a)) * droop * 0.15];
  const c = qb(root, mid, tip), N = 16, L = [], Rr = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, pa = c(Math.max(0, t - 0.01)), pb = c(Math.min(1, t + 0.01)), dx = pb[0] - pa[0], dy = pb[1] - pa[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, p = c(t);
    const hw = w * Math.pow(Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.85)), 0.6) * (i % 2 ? 1 : 0.62) + 0.6;
    // leaflets lean toward the tip
    const lean = i % 2 ? 2.2 : 0;
    L.push([p[0] + nx * hw + dx / l * lean, p[1] + ny * hw + dy / l * lean]); Rr.push([p[0] - nx * hw + dx / l * lean, p[1] - ny * hw + dy / l * lean]);
  }
  const d = poly([...L, ...Rr.reverse()]);
  const rib = 'M' + [0, 0.3, 0.6, 0.9].map(t => c(t).map(f1).join(',')).join(' L');
  return P(d, fs_(col[0], col[2], 2.6)) + P(rib, st(col[1], 1.8));
}
function tower1() {
  const T = { bark: '#8a6a4a', barkD: '#6a4e34', barkL: '#b08e68', line: '#4a3420' };
  let s = E(64, 154, 50, 5, 'fill="#000000" opacity="0.18"');
  const trunk = 'M42,152 Q50,146 50,132 L52,78 L76,78 L78,132 Q78,146 86,152 Q64,158 42,152 Z';
  s += `<defs><clipPath id="ft"><path d="${trunk}"/></clipPath></defs>` + P(trunk, `fill="${T.barkD}"`) + `<g clip-path="url(#ft)">` +
    `<rect x="44" y="70" width="28" height="90" fill="${T.bark}"/>`;
  for (let y = 70; y < 160; y += 9) s += P(`M40,${y} L90,${y + 16}`, st(T.line, 1.6) + ' opacity="0.55"') + P(`M90,${y} L40,${y + 16}`, st(T.line, 1.6) + ' opacity="0.55"');
  s += P('M56,84 L56,140', st(T.barkL, 2.4) + ' opacity="0.6"') + '</g>' + P(trunk, st(T.line, 3));
  // crown of fronds: back (darker) then front (lighter)
  const root = [64, 76];
  const back = ['#3c7e2c', '#2f6422', '#234a18'], front = ['#4f9e3a', '#7cc25a', '#2a5a1e'];
  [[-150, 52, 14], [-112, 54, 8], [-68, 54, 8], [-30, 52, 14]].forEach(([a, l, dr]) => { s += frond(root, a, l, dr, 8, back); });
  s += E(64, 74, 13, 7, fs_('#a07a4a', T.line, 2.6)) + P('M56,73 L72,73 M59,70 L69,70', st(T.line, 1.4) + ' opacity="0.6"');
  [[-175, 56, 30], [-135, 50, 12], [-90, 46, 4], [-45, 50, 12], [-5, 56, 30], [150, 40, 20], [30, 40, 20]].forEach(([a, l, dr]) => { s += frond(root, a, l, dr, 9, front); });
  return s;
}
function log() {
  const L = { bark: '#8b5a34', shade: '#6e4424', hi: '#a8744a', line: '#4a2a14', cut: '#e6bb7e', ring: '#b8844a' };
  let s = E(80, 73, 74, 4, 'fill="#000000" opacity="0.18"');
  const body = 'M24,18 L134,18 Q148,18 148,45 Q148,72 134,72 L24,72 Z';
  s += `<defs><clipPath id="lg"><path d="${body}"/></clipPath></defs>` + P(body, `fill="${L.shade}"`) + `<g clip-path="url(#lg)">` +
    `<rect x="10" y="14" width="140" height="44" rx="14" fill="${L.bark}"/>` +
    P('M40,30 Q70,27 100,31 M52,44 Q84,41 120,45 M38,58 Q66,55 96,60 M108,26 Q122,24 136,28', st(L.line, 1.8) + ' opacity="0.55"') +
    P('M44,24 Q80,21 118,24', st(L.hi, 2.4) + ' opacity="0.8"') + '</g>' + P(body, st(L.line, 3));
  // cut end with rings
  s += E(24, 45, 13, 27, fs_(L.cut, L.line, 3)) + E(24, 45, 8.5, 18, st(L.ring, 1.8)) + E(24, 45, 4, 9, st(L.ring, 1.8)) + Ci(24, 45, 1.4, `fill="${L.ring}"`) +
    P('M17,28 Q14,36 15,44', st('#fff1d0', 2) + ' opacity="0.8"');
  // branch stub + moss + a tiny leaf
  s += P('M112,20 L118,6 L126,9 L122,22 Z', fs_(L.bark, L.line, 2.6)) + E(122, 7.5, 4.2, 2.4, `transform="rotate(20 122 7.5)" ${fs_(L.cut, L.line, 2)}`);
  s += P('M118,7 Q108,0 104,4 Q110,8 118,7 Z', fs_(RK.moss, RK.mossLine, 1.8));
  const md = 'M40,22 Q42,13 52,15 Q58,9 68,14 Q78,10 86,15 Q96,12 100,20 Q92,23 88,29 Q84,22 76,24 Q70,30 64,24 Q56,27 52,23 Q46,27 40,22 Z';
  s += P(md, fs_(RK.moss, RK.mossLine, 2.6)) + P('M48,17 Q56,12 64,15', st(RK.mossL, 2));
  return s;
}
function puffball() {
  const C = { lilac: '#e9d8ff', lilacD: '#cdb3f5', spot: '#a27be0', cream: '#fff1dc', creamD: '#ecd8bc', line: '#5e3f8f' };
  let s = `<defs><clipPath id="pb">${Ci(48, 48, 42)}</clipPath></defs>` + Ci(48, 48, 42, `fill="${C.creamD}"`) + `<g clip-path="url(#pb)">` +
    Ci(45, 44, 40, `fill="${C.cream}"`) +
    P('M0,56 Q12,48 24,55 Q36,47 48,55 Q60,47 72,55 Q84,47 96,56 L96,0 L0,0 Z', `fill="${C.lilacD}"`) +
    P('M0,52 Q12,44 24,51 Q36,43 48,51 Q60,43 72,51 Q84,43 96,52 L96,0 L0,0 Z', `fill="${C.lilac}"`) +
    Ci(56, 56, 44, 'fill="none" stroke="#3a2060" stroke-width="16" opacity="0.12"') + '</g>' + Ci(48, 48, 42, st(C.line, 3.2));
  [[30, 22, 6], [52, 16, 4.6], [70, 28, 6.5], [20, 40, 4], [46, 34, 3.4], [80, 46, 3.6], [62, 9, 2.6]].forEach(([x, y, r]) => { s += Ci(x, y, r, fs_(C.spot, '#7d58c0', 1.6)) + Ci(x - r * 0.35, y - r * 0.35, r * 0.28, 'fill="#ffffff" opacity="0.7"'); });
  // friendly face: little closed happy eyes and a tiny smile, rosy cheeks
  s += P('M36,64 Q40,60 44,64 M54,64 Q58,60 62,64', st(C.line, 2.6)) + P('M44,71 Q49,76 54,71', st(C.line, 2.4)) +
    E(32, 71, 4, 2.4, 'fill="#ff9fb8" opacity="0.8"') + E(66, 71, 4, 2.4, 'fill="#ff9fb8" opacity="0.8"');
  s += E(24, 24, 8, 5, 'transform="rotate(-40 24 24)" fill="#ffffff" opacity="0.75"');
  return s;
}
write('tower_0.svg', svg(128, 160, tower0()));
write('tower_1.svg', svg(128, 160, tower1()));
write('log.svg', svg(160, 80, log()));
write('puffball.svg', svg(96, 96, puffball()));

/* ================================ HUD ================================ */
function heart(empty) {
  const d = heartPath(24, 25, 20);
  if (empty) return `<g opacity="0.5">` + P(d, fs_('none', '#ff6b6b', 3.5)) + P(heartPath(24, 25, 14), st('#ff6b6b', 1.6) + ' stroke-dasharray="2.5 3"') + '</g>';
  return P(d, fs_('#d9484a', '#8a2a30', 3)) + `<defs><clipPath id="hc"><path d="${d}"/></clipPath></defs>` +
    `<g clip-path="url(#hc)">${E(21, 20, 22, 19, 'fill="#ff6b6b"')}</g>` + P(d, st('#8a2a30', 3)) +
    E(14, 17, 4.5, 3, 'transform="rotate(-35 14 17)" fill="#ffffff" opacity="0.9"') + Ci(20, 12.5, 1.4, 'fill="#ffffff" opacity="0.8"');
}
write('heart.svg', svg(48, 48, heart(false)));
write('heart_empty.svg', svg(48, 48, heart(true)));

function badge(i, sky, inner) {
  return `<defs><clipPath id="tb${i}">${Ci(24, 24, 20)}</clipPath></defs>` + Ci(24, 24, 21, `fill="${sky}"`) +
    `<g clip-path="url(#tb${i})">${inner}</g>` + Ci(24, 24, 21, st('#4a3a6a', 3));
}
const SUN = fs_('#ffd23f', '#c98a12', 2);
const tod = [
  // 0 dawn: half sun over a hill, mist lines
  badge(0, '#ffd6c4', Ci(24, 29, 9.5, SUN) + P('M0,30 Q14,22 26,29 Q36,24 48,30 L48,48 L0,48 Z', fs_('#8cc07a', '#4f7a44', 2)) +
    P('M8,36 L22,36 M26,40 L40,40 M12,43 L30,43', st('#ffffff', 2.4) + ' opacity="0.9"')),
  // 1 noon: full round sun with rays
  badge(1, '#bfe6ff', Array.from({ length: 8 }, (_, k) => { const a = pt(24, 24, 11.5, k * 45), b = pt(24, 24, 16.5, k * 45); return P(`M${a} L${b}`, st('#f5a81c', 3)); }).join('') +
    Ci(24, 24, 9, SUN) + Ci(21, 21, 2.4, 'fill="#fff6c8"')),
  // 2 sunset: big low orange-pink sun cut by the horizon
  badge(2, '#ffc09a', P('M0,20 L48,20', st('#ffd9a8', 2.4) + ' opacity="0.8"') + Ci(24, 33, 13, fs_('#ff7a5a', '#c2453a', 2)) +
    P('M0,33 L48,33 L48,48 L0,48 Z', fs_('#7a5aa8', '#4a3a6a', 2)) + P('M10,38 L20,38 M28,42 L38,42', st('#ff9a7a', 2) + ' opacity="0.8"')),
  // 3 night: crescent moon with two stars
  badge(3, '#2a3270', P('M26,9 A15,15 0 1 0 38,33 A12,12 0 1 1 26,9 Z', fs_('#ffe58a', '#b8962a', 2)) + Ci(19, 27, 1.6, 'fill="#e8c860"') +
    P(starPath(36, 12, 4.2, 1.8), 'fill="#ffffff"') + P(starPath(38, 32, 3, 1.3), 'fill="#ffe58a"')),
];
tod.forEach((g, i) => write(`tod_${i}.svg`, svg(48, 48, g)));

/* ================================ ICON ================================ */
function icon() {
  let s = `<defs><linearGradient id="ibg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b3f8f"/><stop offset="0.6" stop-color="#c0608a"/><stop offset="1" stop-color="#ffb07a"/></linearGradient>` +
    `<radialGradient id="igl" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#fff3c4" stop-opacity="0.9"/><stop offset="1" stop-color="#ffd66b" stop-opacity="0"/></radialGradient>` +
    `<clipPath id="ibd">${Ci(128, 128, 116)}</clipPath></defs>`;
  s += `<rect width="256" height="256" fill="#2b2f6e"/>`;
  s += Ci(128, 128, 116, 'fill="url(#ibg)"') + `<g clip-path="url(#ibd)">`;
  // stars + a long-neck grazing on the far hill
  [[50, 60], [80, 36], [196, 52], [214, 90], [168, 30]].forEach(([x, y], i) => { s += sparkle(x, y, i % 2 ? 4 : 6, '#fff3c4'); });
  s += P('M0,200 Q60,170 128,186 Q196,168 256,196 L256,256 L0,256 Z', 'fill="#6a4a8a"');
  s += P('M168,184 Q170,168 184,166 L196,166 Q208,166 210,178 L212,186 L206,186 L204,178 L190,178 L188,186 L182,186 L180,176 Q176,176 174,186 Z M184,168 Q182,150 190,128 Q194,118 202,120 Q208,122 204,128 Q196,132 194,150 L192,168 Z', 'fill="#4e3570"');
  s += P('M0,226 Q64,206 128,214 Q192,204 256,222 L256,256 L0,256 Z', 'fill="#3e2a5a"');
  s += '</g>' + Ci(128, 128, 116, st('#ffd66b', 8));
  const L = TS.line;
  // lantern glow behind, left
  s += Ci(62, 150, 40, 'fill="url(#igl)"') + `<g transform="translate(62,128) scale(2.2) translate(-83,-73)">` + lantern(83, 73, -6) + '</g>';
  // ears (front: cream inner, dark tips)
  [[-1], [1]].forEach(([sg]) => {
    const m = x => sg < 0 ? x : 256 - x;
    const d = `M${m(84)},108 Q${m(70)},64 ${m(76)},40 Q${m(110)},56 ${m(124)},86 Z`;
    s += `<clipPath id="ie${sg}"><path d="${d}"/></clipPath>` + P(d, `fill="${TS.fur}"`) + `<g clip-path="url(#ie${sg})">` +
      P(`M${m(60)},30 L${m(120)},30 L${m(100)},70 L${m(60)},62 Z`, `fill="${TS.sock}"`) +
      P(`M${m(90)},104 Q${m(84)},76 ${m(88)},62 Q${m(104)},74 ${m(112)},92 Z`, `fill="${TS.cream}"`) + '</g>' + P(d, st(L, 6));
  });
  // cheek ruffs
  s += P('M76,130 L52,148 L66,150 L56,164 L76,160 L82,170 L96,154 Z', fs_(TS.cream, L, 5)) +
    P('M180,130 L204,148 L190,150 L200,164 L180,160 L174,170 L160,154 Z', fs_(TS.cream, L, 5));
  // head
  s += `<clipPath id="ih"><ellipse cx="128" cy="126" rx="58" ry="48"/></clipPath>`;
  s += E(128, 126, 58, 48, `fill="${TS.shade}"`) + `<g clip-path="url(#ih)">` + E(124, 118, 57, 46, `fill="${TS.fur}"`) +
    P('M70,140 C80,120 104,124 128,136 C152,124 176,120 186,140 C182,180 74,180 70,140 Z', `fill="${TS.cream}"`) + '</g>' +
    E(128, 126, 58, 48, st(L, 6)) + E(100, 94, 14, 6, `transform="rotate(-22 100 94)" fill="${TS.hi}"`);
  // eyes
  [[104, 122], [152, 122]].forEach(([x, y]) => { s += E(x, y, 11, 13, `fill="${TS.eye}"`) + Ci(x - 3.5, y - 5, 4.6, 'fill="#ffffff"') + Ci(x + 4, y + 4.5, 2.2, 'fill="#ffffff"'); });
  s += P('M118,142 Q128,136 138,142 Q136,150 128,151 Q120,150 118,142 Z', fs_(TS.nose, L, 3)) + E(124, 141.5, 3.4, 1.6, 'fill="#ffffff" opacity="0.7"');
  s += P('M128,151 L128,155 M118,154 Q123,161 128,155 Q133,161 138,154', st(L, 3.5));
  s += E(90, 146, 9, 5.5, `fill="${TS.blush}" opacity="0.75"`) + E(166, 146, 9, 5.5, `fill="${TS.blush}" opacity="0.75"`);
  // nest + spotted egg in front
  s += `<g transform="translate(92,150) scale(1.15)">` + egg(1, 'ic') + '</g>';
  const nest = 'M58,196 Q62,236 128,240 Q194,236 198,196 Q160,212 128,212 Q96,212 58,196 Z';
  s += P(nest, fs_('#b0844e', '#5a3a1a', 5));
  for (let i = 0; i < 9; i++) s += P(`M${64 + i * 15},${200 + (i % 2) * 6} q10,${i % 2 ? 12 : -6} 22,${i % 2 ? 4 : 14}`, st('#7a5228', 2.6));
  s += P('M70,204 Q128,222 186,204', st('#e0b878', 3));
  // paws on the nest rim
  s += E(98, 206, 14, 9, fs_(TS.sock, TS.sockLine, 4)) + E(158, 206, 14, 9, fs_(TS.sock, TS.sockLine, 4));
  return s;
}
write('icon.svg', svg(256, 256, icon()));

// obsolete Otto-era files
for (const n of ['blocks.svg', 'ball.svg', 'grav_0.svg', 'grav_1.svg', 'grav_2.svg', 'grav_3.svg']) {
  try { fs.unlinkSync(path.join(OUT, n)); } catch (e) { /* already gone */ }
}
console.log('wrote', files.length, 'files to', OUT);
