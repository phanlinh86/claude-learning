#!/usr/bin/env node
// Drizzle's Deep Orchard — environment art generator (100 % original SVG, written from code; no <text>, fonts,
// <image>, scripts or external refs). Writes into game/assets/default/ (DESIGN.md §3.1):
//   levels/<zone>/sky.svg   0 0 960 540, opaque (cover-fit)
//   levels/<zone>/far.svg   0 0 960 300, transparent top, horizontally tileable (left edge = right edge)
//   levels/<zone>/near.svg  0 0 960 200, transparent top, tileable, bottom 40 px solid ground
//   board/<zone>_a.svg, board/<zone>_b.svg   0 0 100 100, opaque soil tiles for the checkerboard garden bed
//   levels/palette.json     per zone { skyTop, skyBottom, ink, bar, glow, ground, ground2, frame, frameDark, frameLight, hover }
//   particles/<name>.svg    0 0 32 32, centre (16,16)
// Zones (going deeper): orchard (Sunny Orchard), burrow (Rabbit Burrows), cellar (Root Cellar), grotto (Glow-worm Grotto).
// Layout reminder (landscape 960x540): the board covers x 252…708, y 148…528, so the charming detail lives in the
// side strips (x < 250, x > 710) and in the top band; the middle stays calm and low in contrast.
// In the composed scene the far layer's bottom sits at screen y 484 (far y 0 = screen 184) and the near layer's bottom at 540.
// Style: ~3 px outlines in a darker shade of the fill (never black), one-step shading, lower saturation than the pieces.
// Usage: node tools/art-environment/gen.js [assetsDir]
'use strict';
const fs = require('fs');
const path = require('path');
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../game/assets/default'));
const ZONES = ['orchard', 'burrow', 'cellar', 'grotto'];
const W = 960;

// ---------- helpers ----------
function RNG(seed) {
  let a = seed >>> 0;
  const next = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { next, range: (lo, hi) => lo + (hi - lo) * next(), int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)), pick: arr => arr[Math.floor(next() * arr.length)], chance: p => next() < p };
}
const f = n => (Math.round(n * 10) / 10).toString();
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const hex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return hex(A.map((v, i) => v + (B[i] - v) * t)); };
const DEEP = '#2a1a22';
const dark = (c, t = 0.38) => mix(c, DEEP, t);    // outline / shadow shade (toward warm plum-brown, never black)
const light = (c, t = 0.3) => mix(c, '#fff8ec', t);
let CUR = 'x';
const id = n => `${CUR}-${n}`;
const url = n => `url(#${id(n)})`;
const svg = (w, h, body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
const st = (col, sw = 3) => ` stroke="${col}" stroke-width="${f(sw)}" stroke-linejoin="round" stroke-linecap="round"`;
const circle = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(Math.max(0.1, r))}" fill="${fill}"${extra}/>`;
const ell = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${extra}/>`;
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}"${extra}/>`;
const rr = (x, y, w, h, r, fill, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(r)}" fill="${fill}"${extra}/>`;
const line = (x1, y1, x2, y2, col, sw, extra = '') => `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${col}" stroke-width="${f(sw)}" stroke-linecap="round"${extra}/>`;
const pth = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const spath = (d, col, sw, extra = '') => `<path d="${d}" fill="none"${st(col, sw)}${extra}/>`;
const poly = pts => 'M' + pts.map(([x, y]) => f(x) + ' ' + f(y)).join(' L') + ' Z';
const op = o => ` opacity="${f(o * 100) / 100}"`;
const written = [];
const write = (rel, s) => { const p = path.join(OUT, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); written.push(rel); };
const gen = (rel, fn, ...a) => { CUR = rel.replace(/\.svg$/, '').replace(/[^a-z0-9]+/gi, '-'); write(rel, fn(...a)); };
const radial = (n, stops, cx = 0.5, cy = 0.5, r = 0.5) => `<radialGradient id="${id(n)}" cx="${cx}" cy="${cy}" r="${r}">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a === undefined ? 1 : a}"/>`).join('')}</radialGradient>`;
const vgrad = (n, stops) => `<linearGradient id="${id(n)}" x1="0" y1="0" x2="0" y2="1">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? '' : ` stop-opacity="${a}"`}/>`).join('')}</linearGradient>`;
const hgrad = (n, stops) => `<linearGradient id="${id(n)}" x1="0" y1="0" x2="1" y2="0">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? '' : ` stop-opacity="${a}"`}/>`).join('')}</linearGradient>`;
// periodic curve over 0..960 (integer periods) -> value and slope match at x = 0 and x = 960
const wave = (base, terms) => x => base + terms.reduce((s, [a, k, ph]) => s + a * Math.sin(2 * Math.PI * k * x / W + ph), 0);
function curvePath(fn, bottom, step = 8) {
  let d = `M${-step} ${f(bottom)} L${-step} ${f(fn(-step))}`;
  for (let x = 0; x <= W + step; x += step) d += ` L${x} ${f(fn(x))}`;
  return d + ` L${W + step} ${f(bottom)} Z`;
}
function topLine(fn, col, sw = 3, step = 8, extra = '') {
  let d = `M${-step} ${f(fn(-step))}`; for (let x = 0; x <= W + step; x += step) d += ` L${x} ${f(fn(x))}`;
  return `<path d="${d}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linejoin="round"${extra}/>`;
}
const band = (fn, bottom, fill, out, sw = 3) => pth(curvePath(fn, bottom), fill) + topLine(fn, out, sw);
// draw at x and again at x +- 960 when the shape crosses a tile edge, so the tile wraps exactly
function wrapDraw(x, halfW, draw) {
  halfW += 16;
  let s = draw(x);
  if (x - halfW < 0) s += draw(x + W);
  if (x + halfW > W) s += draw(x - W);
  return s;
}
function star4(cx, cy, R, r) {
  let d = '';
  for (let i = 0; i < 8; i++) { const a = (-90 + i * 45) * Math.PI / 180, q = i % 2 ? r : R; d += (i ? 'L' : 'M') + f(cx + q * Math.cos(a)) + ' ' + f(cy + q * Math.sin(a)); }
  return d + 'Z';
}
function blob(cx, cy, rx, ry, r, n = 9, jit = 0.18) {   // a lumpy closed shape (stones, crumbs, clods)
  const pts = [];
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, k = 1 + r.range(-jit, jit); pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]); }
  let d = '';
  for (let i = 0; i < n; i++) {
    const p0 = pts[i], p1 = pts[(i + 1) % n], m = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
    d += (i ? '' : `M${f((pts[n - 1][0] + p0[0]) / 2)} ${f((pts[n - 1][1] + p0[1]) / 2)}`) + ` Q${f(p0[0])} ${f(p0[1])} ${f(m[0])} ${f(m[1])}`;
  }
  return d + 'Z';
}
function leafShape(sx, sy, ex, ey, w) {
  const mx = (sx + ex) / 2, my = (sy + ey) / 2, dx = ex - sx, dy = ey - sy, L = Math.hypot(dx, dy) || 1, nx = -dy / L * w, ny = dx / L * w;
  return `M${f(sx)} ${f(sy)} Q${f(mx + nx)} ${f(my + ny)} ${f(ex)} ${f(ey)} Q${f(mx - nx)} ${f(my - ny)} ${f(sx)} ${f(sy)} Z`;
}
const tuft = (x, y, h, col, sw = 2) => spath(`M${f(x - 4)} ${f(y)} Q${f(x - 4)} ${f(y - h * 0.6)} ${f(x - 7)} ${f(y - h)} M${f(x)} ${f(y)} Q${f(x)} ${f(y - h * 0.7)} ${f(x + 1)} ${f(y - h * 1.2)} M${f(x + 4)} ${f(y)} Q${f(x + 5)} ${f(y - h * 0.6)} ${f(x + 8)} ${f(y - h * 0.9)}`, col, sw);
const softCloud = (x, y, w, col, o, shade) => {
  const h = w * 0.22;
  let s = `<g${op(o)}>` + rr(x - w / 2, y - h * 0.5, w, h, h * 0.5, col);
  s += circle(x - w * 0.2, y - h * 0.5, h * 0.75, col) + circle(x + w * 0.05, y - h * 0.8, h * 0.95, col) + circle(x + w * 0.27, y - h * 0.45, h * 0.6, col);
  if (shade) s += rr(x - w / 2 + 6, y + h * 0.12, w - 12, h * 0.36, h * 0.18, shade);
  return s + '</g>';
};
const glowDot = (x, y, r, gid, core, o = 1) => circle(x, y, r * 4, url(gid), op(o * 0.8)) + circle(x, y, r, core, op(o));

// ---------- palette ----------
// skyTop/skyBottom: letterbox + fallback gradient (skyTop = the top edge colour of sky.svg); ink: HUD text on bar (HUD pill);
// glow: accent; ground/ground2: the near layer's solid ground (top -> bottom); frame/frameDark/frameLight: the garden-bed
// border (wood / stone) drawn by the renderer; hover: the target-cell highlight (reads on both board tiles).
const PAL = {
  orchard: { skyTop: '#6aa9d8', skyBottom: '#d9ecdc', ink: '#24384c', bar: '#f6fbff', glow: '#ffd86a', ground: '#6e9a48', ground2: '#56793a', frame: '#a8774a', frameDark: '#6e4a2c', frameLight: '#d2a874', hover: '#fff1a6' },
  burrow:  { skyTop: '#6e4c34', skyBottom: '#5a3c28', ink: '#3e2616', bar: '#fff4e4', glow: '#ffb45c', ground: '#5c3f2a', ground2: '#46301f', frame: '#9a7048', frameDark: '#5e4028', frameLight: '#c49a6c', hover: '#ffe3a0' },
  cellar:  { skyTop: '#4a3324', skyBottom: '#5e5046', ink: '#3c2618', bar: '#fff2de', glow: '#ffc46a', ground: '#6a5c50', ground2: '#4e433a', frame: '#8e8478', frameDark: '#5a5048', frameLight: '#b8ad9e', hover: '#ffdc8c' },
  grotto:  { skyTop: '#1c1838', skyBottom: '#1f4a52', ink: '#22264a', bar: '#eef5ff', glow: '#7ff2dc', ground: '#2e4a4c', ground2: '#223638', frame: '#5c5488', frameDark: '#363058', frameLight: '#8a82b8', hover: '#a4fbe6' }
};

// ================= shared props =================
// storybook apple tree (lower saturation than the piece tree): s = 1 ≈ 150 px tall, base = trunk bottom
function appleTree(x, base, s, r, o = {}) {
  const leaf = o.leaf || '#6f9e4e', leafD = dark(leaf, 0.28), leafL = light(leaf, 0.22), out = dark(leaf, 0.5);
  const bark = '#8a6446', barkO = dark(bark, 0.42);
  const cy = base - 100 * s;
  let t = ell(x + 6 * s, base, 52 * s, 7 * s, '#2a3a1c', op(0.18));
  t += pth(`M${f(x - 10 * s)} ${f(base)} Q${f(x - 6 * s)} ${f(base - 30 * s)} ${f(x - 5 * s)} ${f(cy + 20 * s)} L${f(x - 18 * s)} ${f(cy + 2 * s)} M${f(x + 5 * s)} ${f(cy + 20 * s)} L${f(x + 20 * s)} ${f(cy)} M${f(x + 10 * s)} ${f(base)}`, bark);
  t += pth(`M${f(x - 11 * s)} ${f(base)} Q${f(x - 5 * s)} ${f(base - 34 * s)} ${f(x - 6 * s)} ${f(cy + 16 * s)} L${f(x + 7 * s)} ${f(cy + 16 * s)} Q${f(x + 6 * s)} ${f(base - 34 * s)} ${f(x + 12 * s)} ${f(base)} Z`, bark, st(barkO, 3));
  t += spath(`M${f(x - 3 * s)} ${f(cy + 26 * s)} L${f(x - 22 * s)} ${f(cy + 4 * s)} M${f(x + 3 * s)} ${f(cy + 22 * s)} L${f(x + 22 * s)} ${f(cy + 2 * s)}`, barkO, 7 * s);
  t += spath(`M${f(x - 3 * s)} ${f(cy + 26 * s)} L${f(x - 22 * s)} ${f(cy + 4 * s)} M${f(x + 3 * s)} ${f(cy + 22 * s)} L${f(x + 22 * s)} ${f(cy + 2 * s)}`, bark, 4 * s);
  t += pth(`M${f(x + 2 * s)} ${f(base - 2)} Q${f(x + 4 * s)} ${f(base - 30 * s)} ${f(x + 3 * s)} ${f(cy + 18 * s)} L${f(x + 7 * s)} ${f(cy + 18 * s)} Q${f(x + 6 * s)} ${f(base - 34 * s)} ${f(x + 11 * s)} ${f(base - 2)} Z`, barkO, op(0.35));
  const lobes = [[0, -18, 40], [-34, -2, 30], [34, -4, 30], [-20, 22, 28], [22, 22, 28], [0, 12, 34], [-46, 22, 20], [46, 20, 20]];
  const cid = id('cr' + Math.round(x));
  t += `<clipPath id="${cid}">` + lobes.map(([dx, dy, rad]) => circle(x + dx * s, cy + dy * s, rad * s)).join('') + '</clipPath>';
  for (const [dx, dy, rad] of lobes) t += circle(x + dx * s, cy + dy * s, rad * s + 3, out);
  for (const [dx, dy, rad] of lobes) t += circle(x + dx * s, cy + dy * s, rad * s, leaf);
  t += `<g clip-path="url(#${cid})">` + circle(x + 26 * s, cy + 40 * s, 56 * s, leafD) + circle(x - 20 * s, cy - 30 * s, 26 * s, leafL, op(0.7)) +
    spath(`M${f(x - 30 * s)} ${f(cy + 4 * s)} q${f(10 * s)} ${f(-6 * s)} ${f(20 * s)} 0 M${f(x + 6 * s)} ${f(cy - 10 * s)} q${f(10 * s)} ${f(-6 * s)} ${f(20 * s)} 0 M${f(x - 6 * s)} ${f(cy + 26 * s)} q${f(10 * s)} ${f(-6 * s)} ${f(20 * s)} 0`, leafD, 2.2, op(0.7)) + '</g>';
  const apple = o.apple || '#c4574a';
  const spots = o.apples || [[-30, -6], [14, -22], [30, 14], [-12, 22], [-42, 24], [8, 6], [40, -4]];
  for (const [dx, dy] of spots) {
    const ax = x + dx * s, ay = cy + dy * s, ar = 6.5 * s;
    t += line(ax, ay - ar, ax + 1, ay - ar - 3 * s, barkO, 1.6) + circle(ax, ay, ar, apple, st(dark(apple, 0.4), 2)) + circle(ax - ar * 0.35, ay - ar * 0.35, ar * 0.28, '#fff4ec', op(0.75));
  }
  if (o.blossom) for (const [dx, dy] of o.blossom) t += circle(x + dx * s, cy + dy * s, 3 * s, '#f6e8ec') + circle(x + dx * s, cy + dy * s, 1.2 * s, '#e8c070');
  return t;
}
function fenceRun(x0, x1, yTop, col, step = 40) {   // posts every `step` (x0..x1 inclusive) + two rails
  const out = dark(col, 0.4);
  let t = '';
  for (const yy of [yTop + 8, yTop + 22]) t += rect(x0 - 20, yy, x1 - x0 + 40, 6, col, st(out, 2.2));
  for (let x = x0; x <= x1; x += step) t += pth(`M${f(x - 5)} ${f(yTop + 36)} L${f(x - 5)} ${f(yTop + 2)} L${f(x)} ${f(yTop - 4)} L${f(x + 5)} ${f(yTop + 2)} L${f(x + 5)} ${f(yTop + 36)} Z`, light(col, 0.08), st(out, 2.2));
  return t;
}
function jar(x, base, w, h, fill, r) {   // a glass jar with contents, lid, label
  const glass = '#d8e4e0', gO = '#7e8a86';
  let t = rr(x - w / 2, base - h, w, h, w * 0.22, glass, st(gO, 2.4));
  t += rr(x - w / 2 + 3, base - h * 0.82, w - 6, h * 0.82 - 3, w * 0.18, fill);
  t += rect(x + w * 0.1, base - h * 0.8, w * 0.3, h * 0.8 - 4, dark(fill, 0.22), op(0.5));
  t += rr(x - w / 2 - 2, base - h - 6, w + 4, 8, 3, '#b08a5a', st('#6e5236', 2));
  t += rr(x - w * 0.3, base - h * 0.55, w * 0.6, h * 0.24, 2, '#f2e6cc', st('#b8a27e', 1.4));
  t += rr(x - w / 2 + 4, base - h + 4, 3.5, h * 0.55, 1.75, '#ffffff', op(0.55));
  void r;
  return t;
}
function pumpkin(x, base, s, col = '#d4873e') {
  const o = dark(col, 0.42), d = dark(col, 0.18), h = 30 * s, w = 40 * s;
  let t = ell(x - w * 0.28, base - h / 2, w * 0.3, h / 2, col, st(o, 2.6)) + ell(x + w * 0.28, base - h / 2, w * 0.3, h / 2, d, st(o, 2.6));
  t += ell(x, base - h / 2, w * 0.3, h / 2 + 1, col, st(o, 2.6));
  t += ell(x - w * 0.08, base - h * 0.72, w * 0.08, h * 0.12, '#fff2dc', op(0.45));
  t += pth(`M${f(x - 2 * s)} ${f(base - h + 2)} Q${f(x)} ${f(base - h - 10 * s)} ${f(x + 6 * s)} ${f(base - h - 11 * s)}`, 'none', st('#6e7a3e', 4 * s));
  t += pth(leafShape(x + 2 * s, base - h - 4 * s, x + 16 * s, base - h - 6 * s, 4 * s), '#7e9a4e', st('#4e6232', 1.6));
  return t;
}
function bunnySleepy(x, y, s) {   // head + paws peeking from a burrow hole, eyes closed, a little "z z" drawn as paths
  const fur = '#d8cbbd', furO = '#8a7666', pink = '#e9a5a8';
  let t = '';
  // ears (one flopped)
  t += pth(`M${f(x - 12 * s)} ${f(y - 18 * s)} Q${f(x - 24 * s)} ${f(y - 62 * s)} ${f(x - 10 * s)} ${f(y - 66 * s)} Q${f(x + 2 * s)} ${f(y - 56 * s)} ${f(x - 2 * s)} ${f(y - 20 * s)} Z`, fur, st(furO, 3));
  t += pth(`M${f(x - 10 * s)} ${f(y - 24 * s)} Q${f(x - 16 * s)} ${f(y - 54 * s)} ${f(x - 9 * s)} ${f(y - 58 * s)} Q${f(x - 3 * s)} ${f(y - 50 * s)} ${f(x - 5 * s)} ${f(y - 26 * s)} Z`, pink, op(0.8));
  t += pth(`M${f(x + 6 * s)} ${f(y - 20 * s)} Q${f(x + 30 * s)} ${f(y - 44 * s)} ${f(x + 46 * s)} ${f(y - 30 * s)} Q${f(x + 44 * s)} ${f(y - 18 * s)} ${f(x + 14 * s)} ${f(y - 12 * s)} Z`, fur, st(furO, 3));
  t += pth(`M${f(x + 12 * s)} ${f(y - 18 * s)} Q${f(x + 30 * s)} ${f(y - 36 * s)} ${f(x + 40 * s)} ${f(y - 28 * s)} Q${f(x + 36 * s)} ${f(y - 21 * s)} ${f(x + 16 * s)} ${f(y - 15 * s)} Z`, pink, op(0.8));
  // head
  t += ell(x, y, 26 * s, 21 * s, fur, st(furO, 3));
  t += ell(x + 8 * s, y + 8 * s, 16 * s, 10 * s, dark(fur, 0.12), op(0.5));
  t += ell(x - 10 * s, y - 10 * s, 7 * s, 4 * s, '#fffaf4', op(0.6));
  // closed eyes, nose, cheeks
  t += spath(`M${f(x - 14 * s)} ${f(y - 2 * s)} q${f(5 * s)} ${f(4 * s)} ${f(10 * s)} 0 M${f(x + 4 * s)} ${f(y - 2 * s)} q${f(5 * s)} ${f(4 * s)} ${f(10 * s)} 0`, '#5a463c', 2.4);
  t += ell(x, y + 6 * s, 3.6 * s, 2.6 * s, '#d9787e') + spath(`M${f(x - 4 * s)} ${f(y + 11 * s)} q${f(4 * s)} ${f(3 * s)} ${f(4 * s)} ${f(-2 * s)} q0 ${f(5 * s)} ${f(4 * s)} ${f(2 * s)}`, '#8a6a60', 1.6);
  t += ell(x - 15 * s, y + 6 * s, 5 * s, 3 * s, pink, op(0.7)) + ell(x + 15 * s, y + 6 * s, 5 * s, 3 * s, pink, op(0.7));
  // paws on the rim
  t += ell(x - 14 * s, y + 21 * s, 8 * s, 5 * s, fur, st(furO, 2.6)) + ell(x + 14 * s, y + 21 * s, 8 * s, 5 * s, fur, st(furO, 2.6));
  // z z
  const z = (zx, zy, k) => spath(`M${f(zx)} ${f(zy)} l${f(7 * k)} 0 l${f(-7 * k)} ${f(7 * k)} l${f(7 * k)} 0`, '#f4e8d8', 2.2 * k, op(0.85));
  t += z(x + 30 * s, y - 52 * s, s) + z(x + 42 * s, y - 68 * s, 0.75 * s);
  return t;
}
function carrotDown(x, y, len, w, r) {   // a carrot growing down from y (tops hidden above), slight lean
  const c = '#d68a4e', o = dark(c, 0.42), lean = r.range(-6, 6);
  let t = pth(`M${f(x - w / 2)} ${f(y)} Q${f(x - w / 2 + lean * 0.3)} ${f(y + len * 0.6)} ${f(x + lean)} ${f(y + len)} Q${f(x + w / 2 + lean * 0.3)} ${f(y + len * 0.6)} ${f(x + w / 2)} ${f(y)} Z`, c, st(o, 3));
  t += pth(`M${f(x + w * 0.1)} ${f(y)} Q${f(x + w * 0.2 + lean * 0.3)} ${f(y + len * 0.6)} ${f(x + lean)} ${f(y + len)} Q${f(x + w / 2 + lean * 0.3)} ${f(y + len * 0.6)} ${f(x + w / 2)} ${f(y)} Z`, dark(c, 0.15), op(0.8));
  for (let i = 1; i < 5; i++) { const yy = y + len * i / 5.5, hw = w / 2 * (1 - i / 5.5); t += spath(`M${f(x - hw * 0.6 + lean * i / 6)} ${f(yy)} l${f(hw * 0.7)} ${f(1.5)}`, o, 1.6, op(0.7)); }
  t += rr(x - w * 0.28, y + 4, w * 0.16, len * 0.3, w * 0.08, '#f4c08e', op(0.6));
  return t;
}
function root(x, y, len, sway, col, sw, r) {   // a hanging root with a couple of side rootlets
  let d = `M${f(x)} ${f(y)} C${f(x + sway)} ${f(y + len * 0.35)} ${f(x - sway)} ${f(y + len * 0.7)} ${f(x + sway * 0.4)} ${f(y + len)}`;
  let t = spath(d, dark(col, 0.3), sw + 2) + spath(d, col, sw);
  for (let i = 0; i < 2; i++) {
    const k = r.range(0.3, 0.7), px = x + sway * (k < 0.5 ? 0.6 : -0.4), py = y + len * k, dir = r.chance(0.5) ? 1 : -1;
    t += spath(`M${f(px)} ${f(py)} q${f(dir * 8)} ${f(6)} ${f(dir * 12)} ${f(r.range(14, 24))}`, col, Math.max(1.2, sw * 0.5), op(0.9));
  }
  return t;
}
function mushroom(x, base, s, cap, glow, gid) {   // glowing grotto mushroom
  const stem = '#e8e2f0', sO = '#8a82a8', cO = dark(cap, 0.45);
  let t = '';
  if (gid) t += circle(x, base - 30 * s, 60 * s, url(gid), op(0.9));
  t += pth(`M${f(x - 6 * s)} ${f(base)} Q${f(x - 8 * s)} ${f(base - 16 * s)} ${f(x - 5 * s)} ${f(base - 26 * s)} L${f(x + 5 * s)} ${f(base - 26 * s)} Q${f(x + 8 * s)} ${f(base - 16 * s)} ${f(x + 7 * s)} ${f(base)} Z`, stem, st(sO, 2.6));
  t += pth(`M${f(x - 26 * s)} ${f(base - 26 * s)} Q${f(x - 24 * s)} ${f(base - 52 * s)} ${f(x)} ${f(base - 54 * s)} Q${f(x + 24 * s)} ${f(base - 52 * s)} ${f(x + 26 * s)} ${f(base - 26 * s)} Q${f(x)} ${f(base - 20 * s)} ${f(x - 26 * s)} ${f(base - 26 * s)} Z`, cap, st(cO, 3));
  t += pth(`M${f(x + 4 * s)} ${f(base - 52 * s)} Q${f(x + 24 * s)} ${f(base - 50 * s)} ${f(x + 26 * s)} ${f(base - 26 * s)} Q${f(x + 12 * s)} ${f(base - 23 * s)} ${f(x + 6 * s)} ${f(base - 24 * s)} Z`, dark(cap, 0.18), op(0.7));
  for (const [dx, dy, rad] of [[-12, -40, 3.6], [6, -44, 2.8], [14, -34, 2.4], [-2, -33, 2]]) t += circle(x + dx * s, base + dy * s, rad * s, glow, op(0.95));
  t += ell(x - 12 * s, base - 46 * s, 5 * s, 2.6 * s, '#ffffff', op(0.55));
  return t;
}

// ================= ORCHARD =================
function skyOrchard() {
  const P = PAL.orchard;
  const defs = vgrad('sg', [[0, P.skyTop], [0.45, '#9fcbe6'], [0.78, '#cfe6e6'], [1, P.skyBottom]]) +
    radial('halo', [[0, '#fff4c8', 0.75], [0.3, '#fff0c0', 0.3], [1, '#fff0c0', 0]]) + vgrad('hz', [[0, '#a9c9a8'], [1, '#97b994']]);
  let b = rect(0, 0, 960, 540, url('sg'));
  // soft sun high on the left with gentle rays
  b += circle(78, 64, 120, url('halo'));
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + 0.2; b += line(78 + Math.cos(a) * 44, 64 + Math.sin(a) * 44, 78 + Math.cos(a) * 60, 64 + Math.sin(a) * 60, '#ffe9a0', 4, op(0.55)); }
  b += circle(78, 64, 32, '#ffe9a6', st('#f0cc78', 3)) + circle(70, 56, 10, '#fff8dc', op(0.8));
  // puffy clouds, the brighter ones at the sides
  b += softCloud(230, 96, 170, '#ffffff', 0.85, '#dbeaf4') + softCloud(800, 66, 200, '#ffffff', 0.85, '#dbeaf4') + softCloud(490, 34, 130, '#ffffff', 0.4) +
    softCloud(905, 168, 110, '#ffffff', 0.7, '#dbeaf4') + softCloud(60, 196, 90, '#ffffff', 0.6);
  // birds (tiny, far)
  for (const [x, y, k] of [[640, 120, 1], [664, 108, 0.8], [330, 150, 0.7]]) b += spath(`M${f(x - 7 * k)} ${f(y)} q${f(3.5 * k)} ${f(-5 * k)} ${f(7 * k)} 0 q${f(3.5 * k)} ${f(-5 * k)} ${f(7 * k)} 0`, '#5f7f9a', 2, op(0.6));
  // hazy far hills along the horizon (behind the far layer)
  const h1 = wave(330, [[16, 2, 0.4], [10, 5, 1.2]]), h2 = wave(370, [[14, 3, 2.2], [7, 7, 0.3]]);
  b += pth(curvePath(h1, 540), '#b4cfb6') + pth(curvePath(h2, 540), url('hz'));
  return svg(960, 540, b, defs);
}
function farOrchard() {
  const r = RNG(101);
  let b = '';
  const back = wave(120, [[14, 2, 1.1], [8, 4, 0.2], [4, 9, 2.0]]), mid = wave(168, [[12, 3, 0.6], [6, 5, 2.4]]), front = wave(232, [[6, 4, 1.5], [3, 9, 0.4]]);
  b += band(back, 300, '#a6c78a', '#87a96e');
  // little round trees along the back ridge
  for (let x = 12; x < 960; x += 48) {
    const tx = x + r.range(-8, 8), ty = back(tx) + 4, rad = r.range(10, 15);
    b += wrapDraw(tx, rad, X => rect(X - 2, ty - 4, 4, 10, '#8a7458') + circle(X, ty - rad, rad + 2.5, '#6f9260') + circle(X, ty - rad, rad, '#8db477') + circle(X - rad * 0.3, ty - rad * 1.3, rad * 0.35, '#a8c992', op(0.8)));
  }
  b += band(mid, 300, '#94bd74', '#759c5c');
  // barn + silo (left)
  const bx = 112, bb = mid(bx) + 22;
  const red = '#b9675a', redO = dark(red, 0.42), trim = '#f1e8da';
  b += rr(176, bb - 112, 34, 112, 10, '#cbc2b2', st('#857c70', 3)) + pth(`M176 ${f(bb - 106)} Q193 ${f(bb - 140)} 210 ${f(bb - 106)} Z`, '#8d97a6', st('#5d6574', 3));
  for (let k = 1; k < 5; k++) b += line(178, bb - 112 + k * 22, 208, bb - 112 + k * 22, '#9a9182', 1.6, op(0.8));
  b += pth(poly([[bx - 58, bb], [bx - 58, bb - 66], [bx - 46, bb - 96], [bx, bb - 120], [bx + 46, bb - 96], [bx + 58, bb - 66], [bx + 58, bb]]), red, st(redO, 3));
  b += pth(poly([[bx + 10, bb], [bx + 10, bb - 115], [bx + 46, bb - 96], [bx + 58, bb - 66], [bx + 58, bb]]), dark(red, 0.14), op(0.7));
  b += spath(`M${bx - 64} ${f(bb - 62)} L${bx - 50} ${f(bb - 96)} L${bx} ${f(bb - 124)} L${bx + 50} ${f(bb - 96)} L${bx + 64} ${f(bb - 62)}`, '#7d5a4a', 7) + spath(`M${bx - 64} ${f(bb - 62)} L${bx - 50} ${f(bb - 96)} L${bx} ${f(bb - 124)} L${bx + 50} ${f(bb - 96)} L${bx + 64} ${f(bb - 62)}`, '#9a7462', 3.5);
  b += rect(bx - 22, bb - 48, 44, 48, trim, st(redO, 2.6)) + rect(bx - 18, bb - 44, 36, 44, '#9a5448') + spath(`M${bx - 18} ${f(bb - 44)} L${bx + 18} ${f(bb)} M${bx + 18} ${f(bb - 44)} L${bx - 18} ${f(bb)}`, trim, 3);
  b += rr(bx - 10, bb - 92, 20, 18, 3, '#f1e8da', st(redO, 2.4)) + rect(bx - 6, bb - 88, 12, 10, '#6a4a3e');
  // windmill + haystacks (right)
  const wx = 846, wb = mid(wx) + 18;
  b += pth(poly([[wx - 16, wb], [wx - 4, wb - 110], [wx + 4, wb - 110], [wx + 16, wb]]), 'none', st('#8a7a6a', 3.5)) + spath(`M${wx - 13} ${f(wb - 20)} L${wx + 10} ${f(wb - 60)} M${wx + 13} ${f(wb - 20)} L${wx - 10} ${f(wb - 60)} M${wx - 8} ${f(wb - 70)} L${wx + 6} ${f(wb - 100)}`, '#8a7a6a', 2.4);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + 0.15; b += pth(poly([[wx, wb - 114], [wx + Math.cos(a) * 34, wb - 114 + Math.sin(a) * 34], [wx + Math.cos(a + 0.36) * 34, wb - 114 + Math.sin(a + 0.36) * 34]]), i % 2 ? '#e6ddcc' : '#cfc4b0', st('#8a7f6e', 1.6)); }
  b += circle(wx, wb - 114, 6, '#b06a54', st('#6e4234', 2)) + pth(`M${wx + 6} ${f(wb - 116)} L${wx + 40} ${f(wb - 122)} L${wx + 42} ${f(wb - 108)} Z`, '#b06a54', st('#6e4234', 2));
  for (const [hx, hr] of [[760, 22], [790, 16]]) { const hb = mid(hx) + 24; b += pth(`M${hx - hr} ${f(hb)} Q${hx - hr} ${f(hb - hr * 1.6)} ${hx} ${f(hb - hr * 1.6)} Q${hx + hr} ${f(hb - hr * 1.6)} ${hx + hr} ${f(hb)} Z`, '#e2c47e', st('#a88a4e', 3)) + spath(`M${hx - hr * 0.6} ${f(hb - hr * 0.6)} q${f(hr * 0.6)} ${f(-6)} ${f(hr * 1.2)} 0 M${hx - hr * 0.5} ${f(hb - hr * 1.1)} q${f(hr * 0.5)} -5 ${f(hr)} 0`, '#b8985a', 2, op(0.8)); }
  // front meadow with a long fence (posts every 40 px -> tileable)
  b += band(front, 300, '#86b062', '#6a9350');
  b += fenceRun(0, 960, 246, '#c9a77c');
  for (let i = 0; i < 22; i++) { const x = r.range(10, 950); b += wrapDraw(x, 6, X => tuft(X, 300 - r.range(2, 14), r.range(6, 10), '#6a9350', 2)); }
  return svg(960, 300, b);
}
function nearOrchard() {
  const r = RNG(102), P = PAL.orchard;
  const top = wave(128, [[8, 3, 0.4], [4, 7, 1.9]]);
  let b = '';
  // bushes behind the grass (soft, low contrast in the middle)
  for (let x = 20; x < 960; x += 70) { const bx = x + r.range(-10, 10), rad = r.range(16, 24), by = top(bx) + 6; b += wrapDraw(bx, rad * 1.6, X => circle(X - rad * 0.7, by, rad * 0.8 + 3, '#5f8a44') + circle(X + rad * 0.6, by + 2, rad * 0.7 + 3, '#5f8a44') + circle(X, by - rad * 0.3, rad + 3, '#5f8a44') + circle(X - rad * 0.7, by, rad * 0.8, '#7aa65a') + circle(X + rad * 0.6, by + 2, rad * 0.7, '#7aa65a') + circle(X, by - rad * 0.3, rad, '#83ae62') + circle(X - rad * 0.3, by - rad * 0.7, rad * 0.3, '#9cc47c', op(0.8))); }
  b += band(top, 200, '#76a44e', '#5a843e');
  b += rect(-10, 160, 980, 40, P.ground) + rect(-10, 160, 980, 3, P.ground2, op(0.5));
  b += pth(curvePath(wave(184, [[3, 6, 0.5]]), 200), P.ground2, op(0.55));
  // apple trees at the sides (the seam tree at x 0/960 wraps)
  b += appleTree(110, 168, 0.95, r, { blossom: [[-20, -28], [26, -24], [-44, 8]] });
  b += wrapDraw(960, 80, X => appleTree(X, 170, 0.78, r, { apples: [[-26, -8], [18, -18], [28, 16], [-10, 20], [4, 2]] }));
  b += appleTree(850, 166, 0.9, r, { blossom: [[-26, -20], [20, -30], [40, 10]] });
  // apple crate and a ladder by the left tree; a basket on the right
  const cx = 212;
  b += rr(cx - 26, 140, 52, 26, 3, '#b48a5c', st('#75553a', 3)) + line(cx - 22, 153, cx + 22, 153, '#8a6646', 2);
  for (const [dx, dy] of [[-15, 136], [-3, 133], [10, 136], [20, 134], [3, 139]]) b += circle(cx + dx, dy, 7, '#c4574a', st('#7e3a32', 2)) + circle(cx + dx - 2.5, dy - 2.5, 1.8, '#fff0e8', op(0.7));
  b += spath('M160 168 L184 70 M180 168 L204 70', '#9e7a54', 4) + spath('M164 152 L184 152 M168 134 L188 134 M172 116 L192 116 M176 98 L196 98 M180 82 L200 82', '#9e7a54', 3);
  b += pth('M728 150 Q730 168 752 168 L780 168 Q802 168 804 150 Z', '#c9a06a', st('#86643e', 3)) + spath('M732 156 L800 156 M736 162 L796 162', '#9a764c', 1.6) + spath('M734 150 Q766 110 798 150', '#86643e', 3);
  for (const [dx, dy] of [[744, 146], [758, 144], [772, 146], [786, 145]]) b += circle(dx, dy, 7, '#c4574a', st('#7e3a32', 2));
  // flowers and tufts
  for (let i = 0; i < 46; i++) {
    const x = r.range(6, 954), y = r.range(140, 196), mid = x > 260 && x < 700;
    if (mid && r.chance(0.5)) continue;
    if (r.chance(0.55)) b += wrapDraw(x, 8, X => tuft(X, y, r.range(6, 11), '#4f773a', 2));
    else { const c = r.pick(['#f4e6ee', '#f2d880', '#e8b6c8', '#ffffff']); b += wrapDraw(x, 6, X => line(X, y, X, y - 7, '#5a843e', 1.6) + circle(X, y - 9, 3.6, c, st(dark(c, 0.35), 1.4)) + circle(X, y - 9, 1.3, '#e0a040')); }
  }
  return svg(960, 200, b);
}

// ================= BURROW =================
function skyBurrow() {
  const r = RNG(201), P = PAL.burrow;
  const defs = vgrad('sg', [[0, P.skyTop], [0.35, '#7a5439'], [0.7, '#684631'], [1, P.skyBottom]]) + radial('warm', [[0, '#e8a868', 0.28], [1, '#e8a868', 0]]);
  let b = rect(0, 0, 960, 540, url('sg'));
  // the grass-root mat at the top edge: dark root fibres
  b += rect(0, 0, 960, 14, '#5c4028');
  b += pth(curvePath(wave(16, [[3, 11, 0.3], [2, 23, 1]]), 0), '#5c4028');
  // strata lines and embedded pebbles
  for (const [y, a] of [[118, 0.4], [214, 0.3], [330, 0.3], [440, 0.25]]) {
    const fn = wave(y, [[6, 2, r.range(0, 6)], [3, 5, r.range(0, 6)]]);
    b += topLine(fn, '#5a3c28', 3, 8, op(a)) + topLine(x => fn(x) + 4, '#9a7250', 2, 8, op(a * 0.7));
  }
  for (let i = 0; i < 70; i++) {
    const x = r.range(0, 960), y = r.range(20, 530), mid = x > 250 && x < 710 && y > 50;
    const rad = r.range(2, mid ? 4 : 8), c = r.pick(['#8e7258', '#7a6a5e', '#9a8064', '#6e5444']);
    b += pth(blob(x, y, rad * 1.3, rad, r), c, st(dark(c, 0.3), 1.6) + op(mid ? 0.45 : 0.85));
  }
  // warm light pooling at the sides
  b += circle(110, 150, 220, url('warm')) + circle(860, 140, 220, url('warm'));
  // roots hanging from the surface
  for (const [x, len, sw] of [[34, 120, 4], [196, 90, 3.5], [250, 50, 2.5], [360, 40, 2], [600, 46, 2], [700, 60, 2.5], [770, 110, 4], [930, 90, 3.5], [470, 30, 2]]) b += root(x, 10, len, r.range(-14, 14), '#c8a57c', sw, r);
  // carrots growing down from the farm above (only at the sides)
  for (const [x, len, w] of [[86, 110, 26], [146, 84, 20], [826, 100, 24], [890, 120, 28]]) {
    b += rect(x - 3, 0, 2.5, 8, '#7a9a4e') + rect(x + 1, 0, 2.5, 10, '#6e8e44');
    b += carrotDown(x, 6, len, w, r);
  }
  // gentle middle detail (seen in portrait; behind the board in landscape): a soft old tunnel, a buried acorn, a snail shell, pebbles
  const old = wave(300, [[14, 2, 1.3], [6, 3, 0.2]]);
  b += topLine(old, '#5e402a', 26, 8, op(0.35)) + topLine(x => old(x) - 13, '#9a7250', 2, 8, op(0.35)) + topLine(x => old(x) + 13, '#9a7250', 2, 8, op(0.3));
  b += ell(560, 400, 13, 15, '#b08a5a', st('#6e5236', 3)) + pth('M545 392 Q560 372 575 392 Z', '#8a6644', st('#5a4028', 2.6)) + line(560, 380, 562, 372, '#5a4028', 2.6) + ell(555, 402, 3, 5, '#e0c49a', op(0.6));
  b += circle(640, 230, 12, '#d8c8b0', st('#8a7a66', 2.6)) + spath('M640 230 m-6 0 a6 6 0 1 1 6 6 a3 3 0 1 1 -3 -3', '#8a7a66', 2) + circle(636, 226, 2.4, '#fffaf0', op(0.6));
  for (const [x, y] of [[300, 420], [470, 470], [690, 330], [420, 340]]) b += pth(blob(x, y, 9, 6, r), '#86705a', st('#5e4a3a', 2) + op(0.7)) + pth(blob(x + 12, y + 4, 5, 4, r), '#7a6654', op(0.7));
  // a friendly earthworm in the left wall
  b += spath('M40 300 q14 -14 28 0 t28 0 t26 -4', '#c98a8a', 9) + spath('M40 300 q14 -14 28 0 t28 0 t26 -4', '#e8aaa8', 6) + circle(122, 296, 1.6, '#5a3c3a') + circle(120, 301, 2.4, '#f0a0a8', op(0.7));
  return svg(960, 540, b, defs);
}
function farBurrow() {
  const r = RNG(202);
  const tun = '#3f2a1c', rim = '#a37b56', soil = '#7a5338', soilO = dark(soil, 0.35);
  let b = '';
  const defs = radial('hole', [[0, '#2c1c12'], [0.7, '#3a2618'], [1, '#4a3222']]) + radial('lamp', [[0, '#ffcf88', 0.55], [1, '#ffcf88', 0]]);
  // a winding tunnel across the whole tile (periodic centre line, constant thickness)
  const cl = wave(110, [[18, 2, 0.8], [8, 3, 2.1]]), T = 22;
  let up = '', dn = '';
  for (let x = -8; x <= 968; x += 8) { up += (x === -8 ? 'M' : ' L') + x + ' ' + f(cl(x) - T); dn = ` L${x} ${f(cl(x) + T)}` + dn; }
  const tunnel = up + dn.replace(/^ L/, ' L') + ' Z';
  b += pth(tunnel, rim, st(rim, 10)) + pth(tunnel, tun, st(dark(rim, 0.3), 3));
  b += topLine(x => cl(x) + T - 6, '#2e1e14', 6, 8, op(0.6));
  // lower soil block (lighter, closer) with burrow chambers at the sides
  const ridge = wave(176, [[10, 2, 2.2], [6, 5, 0.7]]);
  b += band(ridge, 300, soil, soilO);
  for (let i = 0; i < 36; i++) { const x = r.range(0, 960), y = r.range(ridge(x) + 10, 296), rad = r.range(2, 5); b += wrapDraw(x, rad, X => pth(blob(X, y, rad * 1.3, rad, r), '#9a7454', op(0.6))); }
  for (const [x, len] of [[60, 50], [300, 36], [520, 40], [690, 46], [900, 54]]) b += root(x, ridge(x) + 2, len, r.range(-10, 10), '#c8a57c', 3, r);
  // left chamber: the sleepy bunny peeking out of its burrow, with a straw bed
  const cx = 132, cy = 232;
  b += ell(cx, cy, 74, 46, rim) + ell(cx, cy, 68, 41, url('hole'), st(dark(rim, 0.35), 3));
  b += circle(cx + 40, cy - 30, 40, url('lamp'));
  b += pth(`M${cx - 60} ${cy + 22} Q${cx} ${cy + 6} ${cx + 60} ${cy + 22} Q${cx + 40} ${cy + 40} ${cx} ${cy + 42} Q${cx - 40} ${cy + 40} ${cx - 60} ${cy + 22} Z`, '#d4b06a', st('#9a7a44', 2.6));
  for (let i = 0; i < 9; i++) { const x = cx - 50 + i * 12; b += spath(`M${x} ${cy + 26} l${r.range(6, 12)} ${r.range(-6, -2)}`, '#b8944e', 2); }
  b += bunnySleepy(cx - 4, cy + 4, 0.95);
  // a tiny lantern (mushroom-shaped) hanging in the chamber
  b += line(cx + 44, cy - 42, cx + 44, cy - 28, '#5e4028', 2) + rr(cx + 38, cy - 28, 12, 14, 4, '#ffd690', st('#9a6a34', 2));
  // right chamber: a pantry of carrots
  const px = 836, py = 236;
  b += ell(px, py, 76, 44, rim) + ell(px, py, 70, 39, url('hole'), st(dark(rim, 0.35), 3));
  // a neat pile of carrots lying on their sides, green tops out
  const lyingCarrot = (x, y, dir) => {
    const L = 46, w = 15;
    let t = spath(`M${f(x)} ${f(y)} l${f(-dir * 9)} -7 M${f(x)} ${f(y)} l${f(-dir * 11)} 0 M${f(x)} ${f(y)} l${f(-dir * 9)} 6`, '#6e9046', 3.2);
    t += pth(`M${f(x)} ${f(y - w / 2)} Q${f(x + dir * L * 0.6)} ${f(y - w * 0.4)} ${f(x + dir * L)} ${f(y + 1)} Q${f(x + dir * L * 0.6)} ${f(y + w * 0.6)} ${f(x)} ${f(y + w / 2)} Q${f(x - dir * 2)} ${f(y)} ${f(x)} ${f(y - w / 2)} Z`, '#d68a4e', st('#8a5230', 2.2));
    t += spath(`M${f(x + dir * 10)} ${f(y - 2)} l${f(dir * 4)} 1 M${f(x + dir * 18)} ${f(y + 2)} l${f(dir * 4)} 0`, '#9a5c34', 1.4);
    return t;
  };
  for (const [dx, dy, dir] of [[-44, 22, 1], [44, 22, -1], [-30, 8, 1], [30, 8, -1], [-12, -6, 1]]) b += lyingCarrot(px + dx, py + dy, dir);
  b += pth(`M${px - 64} ${py + 28} Q${px} ${py + 12} ${px + 64} ${py + 28} Q${px + 40} ${py + 40} ${px} ${py + 41} Q${px - 40} ${py + 40} ${px - 64} ${py + 28} Z`, '#d4b06a', st('#9a7a44', 2.6));
  // small side holes along the tunnel (mid tile, soft)
  for (const x of [330, 610]) { const y = cl(x) + 56; b += ell(x, y, 22, 14, rim) + ell(x, y, 18, 11, '#3f2a1c'); }
  return svg(960, 300, b, defs);
}
function nearBurrow() {
  const r = RNG(203), P = PAL.burrow;
  const top = wave(118, [[10, 2, 0.4], [6, 5, 2.2], [3, 11, 1]]);
  let b = band(top, 200, '#86603f', dark('#86603f', 0.35));
  b += rect(-10, 160, 980, 40, P.ground) + topLine(() => 160, P.ground2, 3);
  b += pth(curvePath(wave(184, [[3, 6, 0.5]]), 200), P.ground2, op(0.6));
  // clods, pebbles, roots in the soil
  for (let i = 0; i < 40; i++) { const x = r.range(0, 960), y = r.range(top(x) + 10, 196), rad = r.range(2.5, 7), c = r.pick(['#9a7a5c', '#80705e', '#a08466']); b += wrapDraw(x, rad * 1.5, X => pth(blob(X, y, rad * 1.4, rad, r), c, st(dark(c, 0.35), 1.8) + op(0.85))); }
  for (const x of [30, 230, 480, 760, 930]) b += wrapDraw(x, 30, X => root(X, top(x) + 4, 40, 10, '#c8a57c', 3, r));
  // soil mounds at the sides with sprouting grass and tiny mushrooms
  for (const [mx, mw, mh] of [[90, 120, 46], [870, 130, 52], [960, 70, 30]]) b += wrapDraw(mx, mw / 2, X => {
    let t = pth(`M${f(X - mw / 2)} 166 Q${f(X - mw * 0.3)} ${f(166 - mh)} ${f(X)} ${f(166 - mh)} Q${f(X + mw * 0.3)} ${f(166 - mh)} ${f(X + mw / 2)} 166 Z`, '#946c48', st('#5e4028', 3));
    t += pth(`M${f(X + mw * 0.06)} ${f(166 - mh + 2)} Q${f(X + mw * 0.32)} ${f(166 - mh)} ${f(X + mw / 2 - 4)} 164 L${f(X + 4)} 164 Z`, '#7a5638', op(0.6));
    t += ell(X - mw * 0.18, 166 - mh * 0.8, mw * 0.1, 3, '#b48c64', op(0.7));
    return t;
  });
  for (const [x, s, c] of [[54, 0.7, '#d2a07a'], [140, 0.55, '#c88a70'], [902, 0.65, '#d2a07a'], [826, 0.5, '#e0c0a0']]) {
    const y = 162 - 30 * s;
    b += rr(x - 3 * s, y, 6 * s, 26 * s, 3 * s, '#efe2cc', st('#9a8468', 2)) + pth(`M${f(x - 14 * s)} ${f(y + 2)} Q${f(x)} ${f(y - 16 * s)} ${f(x + 14 * s)} ${f(y + 2)} Z`, c, st(dark(c, 0.4), 2.4)) + circle(x - 4 * s, y - 4 * s, 2 * s, '#fff4e4', op(0.8));
  }
  // a carrot half dug up, and a little trowel left behind on the right
  b += `<g transform="rotate(-25 196 150)">` + carrotDown(196, 112, 50, 18, r) + spath('M196 112 l-8 -14 M196 112 l0 -16 M196 112 l9 -13', '#7a9a4e', 3.4) + '</g>';
  b += `<g transform="rotate(30 770 140)">` + rr(766, 104, 8, 30, 3, '#a8784e', st('#6a4a30', 2.2)) + pth('M762 134 L778 134 L776 162 Q770 170 764 162 Z', '#b8c0c8', st('#6e767e', 2.4)) + '</g>';
  return svg(960, 200, b);
}

// ================= CELLAR =================
function stoneWall(r, x0, y0, x1, y1, rowH, base, mortar, midCalm) {
  let t = rect(x0, y0, x1 - x0, y1 - y0, mortar);
  let row = 0;
  for (let y = y0; y < y1; y += rowH, row++) {
    let x = x0 - (row % 2) * 40 - r.range(0, 30);
    while (x < x1) {
      const w = r.range(64, 112), cx = x + w / 2, cy = y + rowH / 2, mid = midCalm && cx > 250 && cx < 710 && y > 60;
      const c = mix(base, r.pick(['#a09080', '#7a6c60', '#8e8070', '#958676']), r.range(0.2, 0.6));
      t += rr(x + 3, y + 3, w - 6, rowH - 6, 8, c, st(dark(c, mid ? 0.18 : 0.3), mid ? 2 : 3));
      if (!mid) t += rr(x + 9, y + 7, w * 0.36, 4, 2, light(c, 0.3), op(0.6)) + pth(`M${f(x + w - 10)} ${f(y + 8)} Q${f(x + w - 6)} ${f(cy)} ${f(x + w - 12)} ${f(y + rowH - 8)}`, 'none', st(dark(c, 0.2), 3) + op(0.5));
      else t += rr(x + 9, y + 7, w * 0.3, 3, 1.5, light(c, 0.2), op(0.35));
      x += w;
    }
  }
  return t;
}
function lantern(x, y, s, gid) {
  const metal = '#5e4a3a', mO = '#3a2c22';
  let t = circle(x, y + 30 * s, 130 * s, url(gid));
  t += line(x, y - 40 * s, x, y, '#6e5a48', 2.4) + circle(x, y - 2 * s, 5 * s, 'none', st(metal, 2.4));
  t += pth(`M${f(x - 14 * s)} ${f(y + 10 * s)} L${f(x)} ${f(y + 2 * s)} L${f(x + 14 * s)} ${f(y + 10 * s)} Z`, metal, st(mO, 2.4));
  t += rr(x - 13 * s, y + 10 * s, 26 * s, 34 * s, 5 * s, '#ffdc8e', st(mO, 3));
  t += ell(x, y + 28 * s, 7 * s, 10 * s, '#fff4c4') + ell(x, y + 30 * s, 3.5 * s, 6 * s, '#ffb04a');
  t += line(x, y + 10 * s, x, y + 44 * s, metal, 2.4) + rr(x - 16 * s, y + 42 * s, 32 * s, 7 * s, 3 * s, metal, st(mO, 2.4));
  return t;
}
function skyCellar() {
  const r = RNG(301), P = PAL.cellar;
  const defs = radial('lamp', [[0, '#ffd088', 0.6], [0.35, '#ffc070', 0.25], [1, '#ffc070', 0]]) + vgrad('shade', [[0, '#2a1c14', 0.0], [0.6, '#2a1c14', 0.0], [1, '#2a1c14', 0.35]]) +
    hgrad('vign', [[0, '#2a1c14', 0], [0.3, '#2a1c14', 0.18], [0.5, '#2a1c14', 0.24], [0.7, '#2a1c14', 0.18], [1, '#2a1c14', 0]]);
  let b = stoneWall(r, 0, 36, 960, 540, 50, '#8c7d6e', '#5a4c42', true);
  b += rect(0, 36, 960, 504, url('vign')) + rect(0, 0, 960, 540, url('shade'));
  // ceiling: dark plank boards + a crossbeam
  b += rect(0, 0, 960, 40, P.skyTop);
  for (let x = 0; x < 960; x += 60) b += line(x, 0, x, 34, '#3a281c', 2, op(0.8));
  b += rr(-6, 30, 972, 18, 4, '#6e4e36', st('#3e2a1c', 3)) + rect(0, 34, 960, 3, '#8e6c4c', op(0.6));
  // wooden posts at the sides
  for (const x of [8, 952]) b += rect(x - 14, 40, 28, 500, '#6e4e36', st('#3e2a1c', 3)) + rect(x - 8, 40, 5, 500, '#8e6c4c', op(0.5));
  // cobwebs in the top corners (tiny, friendly)
  b += spath('M22 48 Q40 56 60 50 M22 48 Q30 66 26 86 M22 48 L52 78 M34 52 Q34 62 28 66 M44 54 Q42 66 36 74', '#d8ccbc', 1.4, op(0.55));
  b += spath('M938 48 Q920 56 900 50 M938 48 Q930 66 934 86 M938 48 L908 78 M926 52 Q926 62 932 66 M916 54 Q918 66 924 74', '#d8ccbc', 1.4, op(0.55));
  // lanterns hanging from the beam
  b += lantern(150, 70, 1.15, 'lamp') + lantern(812, 70, 1.15, 'lamp');
  // hanging onion and garlic braids near the lanterns
  for (const [x, n, c] of [[60, 5, '#c9905a'], [250, 4, '#ece0cc'], [710, 4, '#ece0cc'], [900, 5, '#c9905a']]) {
    b += line(x, 46, x, 52 + n * 16, '#a08a5a', 2.4);
    for (let i = 0; i < n; i++) { const yy = 60 + i * 16, dx = i % 2 ? 6 : -6; b += pth(`M${x + dx} ${yy - 10} Q${x + dx + 10} ${yy} ${x + dx} ${yy + 9} Q${x + dx - 10} ${yy} ${x + dx} ${yy - 10} Z`, c, st(dark(c, 0.4), 2.2)) + ell(x + dx - 3, yy - 1, 2, 3, '#fff4e4', op(0.5)); }
  }
  return svg(960, 540, b, defs);
}
function shelfUnit(x0, x1, levels, r, items) {
  const wood = '#9a7048', wO = dark(wood, 0.42);
  let t = '';
  t += rect(x0, levels[0] - 70, x1 - x0, levels[levels.length - 1] - levels[0] + 76, '#4e3a2c', op(0.45));
  for (const x of [x0, x1 - 12]) t += rect(x, levels[0] - 74, 12, levels[levels.length - 1] - levels[0] + 104, wood, st(wO, 3));
  levels.forEach((y, i) => {
    let x = x0 + 22;
    const row = items[i];
    for (const it of row) {
      if (it[0] === 'jar') { t += jar(x + it[1] / 2, y, it[1], it[2], it[3], r); x += it[1] + 8; }
      else if (it[0] === 'pump') { t += pumpkin(x + 22 * it[1], y, it[1], it[2]); x += 46 * it[1] + 4; }
      else if (it[0] === 'pot') { t += ell(x + 9, y - 8, 9, 8, it[1], st(dark(it[1], 0.4), 2.2)) + ell(x + 6, y - 11, 2.4, 2, '#fff', op(0.4)); x += 20; }
      else x += it[1];
    }
    t += rr(x0 - 4, y, x1 - x0 + 8, 11, 2, wood, st(wO, 3)) + rect(x0, y + 2, x1 - x0, 3, light(wood, 0.25), op(0.6));
  });
  return t;
}
function farCellar() {
  const r = RNG(302);
  let b = '';
  const J = (w, h, c) => ['jar', w, h, c], Pk = (s, c) => ['pump', s, c], G = w => ['gap', w], Po = c => ['pot', c];
  const jam = '#b0605a', pick = '#8a9e5a', honey = '#d6a24a', plum = '#8a5a7a', peach = '#e0a070';
  b += shelfUnit(18, 238, [86, 160, 236], r, [
    [J(26, 34, jam), J(22, 28, honey), J(30, 40, pick), J(24, 30, plum), J(26, 34, peach), Po('#c68a5a')],
    [Pk(0.8), J(26, 36, honey), J(24, 32, jam), Pk(0.6, '#c99a4a'), J(22, 28, pick)],
    [Pk(1.05), Pk(0.8, '#dda04e'), G(6), J(28, 36, jam), Pk(0.6)]
  ]);
  b += shelfUnit(722, 942, [86, 160, 236], r, [
    [Po('#7e8aa0'), J(24, 30, pick), J(28, 38, jam), J(22, 28, peach), J(26, 34, honey), J(22, 30, plum)],
    [J(24, 32, peach), Pk(0.7, '#c99a4a'), J(28, 38, pick), J(24, 30, jam), Pk(0.55)],
    [J(26, 34, honey), Pk(1.0), Pk(0.75, '#dda04e'), Pk(0.6)]
  ]);
  // middle: a wooden support post and a barrel row (mostly behind the board)
  b += rect(468, 0, 24, 300, '#6e4e36', st('#3e2a1c', 3)) + rect(474, 0, 5, 300, '#8e6c4c', op(0.5));
  for (const [x, s] of [[330, 1], [400, 0.85], [600, 0.9], [662, 1]]) {
    const w = 52 * s, h = 70 * s, y = 300 - h;
    b += pth(`M${f(x - w / 2)} ${f(y + 6)} Q${f(x - w / 2 - 6)} ${f(y + h / 2)} ${f(x - w / 2)} ${f(y + h - 4)} L${f(x + w / 2)} ${f(y + h - 4)} Q${f(x + w / 2 + 6)} ${f(y + h / 2)} ${f(x + w / 2)} ${f(y + 6)} Z`, '#8e6440', st('#56381f', 3));
    for (const k of [0.18, 0.8]) b += rect(x - w / 2 - 3, y + h * k, w + 6, 5, '#6e6a66', st('#46423e', 1.6));
    b += ell(x, y + 6, w / 2, 6, '#a47a52', st('#56381f', 2.6));
  }
  return svg(960, 300, b);
}
function nearCellar() {
  const r = RNG(303), P = PAL.cellar;
  let b = '';
  // flagstone floor (bottom 40 px solid) with a skirting shadow
  b += rect(-10, 152, 980, 48, P.ground) + rect(-10, 152, 980, 6, P.ground2, op(0.6));
  for (let x = 0, row = 0; x < 960; row++) {
    const w = 960 / 12;
    b += rr(x + 3, 162, w - 6, 16, 4, mix(P.ground, '#8a7c70', r.range(0.1, 0.4)), st(P.ground2, 2)) + rr(x + 3 + w / 2, 182, w - 6, 16, 4, mix(P.ground, '#8a7c70', r.range(0.1, 0.4)), st(P.ground2, 2));
    x += w;
  }
  b += rr(-40, 182, 46, 16, 4, mix(P.ground, '#8a7c70', 0.25), st(P.ground2, 2));
  // crates, sacks, a basket of apples, pumpkins — clustered at the sides
  const crate = (x, y, w, h) => {
    const c = '#b08a5c', o = dark(c, 0.42);
    let t = rect(x, y, w, h, c, st(o, 3));
    t += line(x + 4, y + h / 3, x + w - 4, y + h / 3, o, 2) + line(x + 4, y + h * 2 / 3, x + w - 4, y + h * 2 / 3, o, 2) + spath(`M${x + 6} ${y + h - 4} L${x + w - 6} ${y + 4}`, o, 2.4);
    t += rect(x + w * 0.62, y + 3, w * 0.34, h - 6, dark(c, 0.15), op(0.5));
    return t;
  };
  const sack = (x, base, s, c = '#cbb48a') => {
    const o = dark(c, 0.42);
    let t = pth(`M${f(x - 26 * s)} ${f(base)} Q${f(x - 34 * s)} ${f(base - 40 * s)} ${f(x - 12 * s)} ${f(base - 56 * s)} L${f(x - 8 * s)} ${f(base - 64 * s)} L${f(x + 10 * s)} ${f(base - 64 * s)} L${f(x + 12 * s)} ${f(base - 56 * s)} Q${f(x + 34 * s)} ${f(base - 40 * s)} ${f(x + 26 * s)} ${f(base)} Z`, c, st(o, 3));
    t += pth(`M${f(x + 6 * s)} ${f(base - 52 * s)} Q${f(x + 30 * s)} ${f(base - 38 * s)} ${f(x + 24 * s)} ${f(base - 2)} L${f(x + 8 * s)} ${f(base - 2)} Z`, dark(c, 0.14), op(0.7));
    t += line(x - 12 * s, base - 56 * s, x + 12 * s, base - 56 * s, '#8a6a44', 3);
    for (const [dx, dy] of [[-6, -66], [2, -70], [9, -65]]) t += ell(x + dx * s, base + dy * s, 6 * s, 5 * s, '#b88a5a', st('#7a5634', 1.8));
    return t;
  };
  b += crate(18, 104, 74, 54) + crate(40, 60, 56, 44) + sack(130, 162, 1) + pumpkin(205, 164, 1.1) + pumpkin(240, 166, 0.7, '#dda04e');
  for (const [dx, dy] of [[52, 56], [64, 52], [76, 56], [58, 50], [70, 47]]) b += circle(dx, dy, 6, '#c4574a', st('#7e3a32', 2));
  b += crate(866, 98, 80, 60) + sack(820, 162, 0.95, '#c4ae86') + pumpkin(756, 164, 0.9) + pumpkin(912, 100, 0.75, '#dda04e');
  b += wrapDraw(960, 30, X => sack(X, 162, 0.7, '#d2bc94'));
  // little lantern on the floor, middle-ish (behind the board), soft
  for (let i = 0; i < 16; i++) { const x = r.range(0, 960), y = r.range(156, 196); b += circle(x, y, r.range(1, 2.2), '#3e352e', op(0.4)); }
  return svg(960, 200, b);
}

// ================= GROTTO =================
function skyGrotto() {
  const r = RNG(401), P = PAL.grotto;
  const defs = vgrad('sg', [[0, P.skyTop], [0.35, '#2a2452'], [0.7, '#24405a'], [1, P.skyBottom]]) +
    radial('g1', [[0, '#5ae0d0', 0.35], [1, '#5ae0d0', 0]]) + radial('g2', [[0, '#a07ae0', 0.3], [1, '#a07ae0', 0]]) +
    radial('dot', [[0, '#bffcf2', 0.9], [0.4, '#7ff2dc', 0.35], [1, '#7ff2dc', 0]]);
  let b = rect(0, 0, 960, 540, url('sg'));
  b += circle(110, 330, 260, url('g1')) + circle(860, 300, 260, url('g2')) + circle(480, 120, 260, url('g2'), op(0.5));
  // back cave walls at the sides
  b += pth('M0 60 Q60 120 70 220 Q90 330 50 420 Q40 480 80 540 L0 540 Z', '#2c2a52', st('#221e40', 3)) + pth('M960 60 Q890 130 884 230 Q870 330 910 430 Q920 490 880 540 L960 540 Z', '#2c2a52', st('#221e40', 3));
  // ceiling with stalactites
  const ceil = wave(34, [[8, 3, 0.2], [5, 7, 1.4]]);
  let d = 'M-10 -10 L-10 ' + f(ceil(0));
  for (let x = 0; x <= 960; x += 8) d += ` L${x} ${f(ceil(x))}`;
  d += ' L970 -10 Z';
  b += pth(d, '#262046', st('#18142e', 3));
  for (const [x, len, w] of [[40, 70, 22], [96, 40, 14], [170, 90, 26], [240, 36, 12], [330, 30, 12], [420, 22, 10], [540, 26, 10], [640, 30, 12], [720, 44, 14], [790, 86, 24], [870, 50, 16], [930, 74, 20]]) {
    const y = ceil(x) - 2;
    b += pth(`M${f(x - w / 2)} ${f(y)} Q${f(x - w * 0.2)} ${f(y + len * 0.6)} ${f(x)} ${f(y + len)} Q${f(x + w * 0.2)} ${f(y + len * 0.6)} ${f(x + w / 2)} ${f(y)} Z`, '#2e2852', st('#18142e', 3));
    b += pth(`M${f(x + w * 0.05)} ${f(y + 2)} Q${f(x + w * 0.2)} ${f(y + len * 0.5)} ${f(x)} ${f(y + len - 2)} Q${f(x + w * 0.28)} ${f(y + len * 0.5)} ${f(x + w * 0.42)} ${f(y + 2)} Z`, '#3c3468', op(0.8));
  }
  // ceiling glow-worm "stars"
  for (let i = 0; i < 90; i++) {
    const x = r.range(4, 956), y = r.range(10, 130), mid = x > 250 && x < 710;
    if (mid && r.chance(0.45)) continue;
    const rad = r.range(0.9, mid ? 1.6 : 2.2);
    b += circle(x, y, rad * 3.5, url('dot'), op(mid ? 0.4 : 0.7)) + circle(x, y, rad, '#d4fff6', op(mid ? 0.55 : 0.9));
  }
  // glow-worm threads hanging from the ceiling (silky lines with glowing beads), longest at the sides
  for (let i = 0; i < 44; i++) {
    const side = i < 30, x = side ? (i % 2 ? r.range(10, 240) : r.range(720, 950)) : r.range(270, 690);
    const y0 = ceil(x), len = side ? r.range(40, 170) : r.range(14, 46);
    b += line(x, y0, x, y0 + len, '#bdf6f0', 1, op(side ? 0.35 : 0.22));
    for (let k = 0; k < len / 14; k++) b += circle(x, y0 + 10 + k * 14 + r.range(-2, 2), 1.3, '#c8fff4', op(side ? 0.8 : 0.45));
    b += circle(x, y0 + len, 9, url('dot'), op(side ? 0.9 : 0.5)) + circle(x, y0 + len, 2.4, '#e0fff8', op(side ? 1 : 0.6));
  }
  for (let i = 0; i < 26; i++) { const x = r.range(260, 700), y = r.range(160, 520); b += circle(x, y, 8, url('dot'), op(0.45)) + circle(x, y, 1.4, '#d4fff6', op(0.6)); }
  b += circle(480, 380, 200, url('g1'), op(0.5));
  return svg(960, 540, b, defs);
}
function farGrotto() {
  const r = RNG(402);
  const rock = '#40386c', rockO = dark(rock, 0.4), rockL = light(rock, 0.15);
  const defs = radial('gc', [[0, '#6ff0dc', 0.45], [1, '#6ff0dc', 0]]) + radial('gp', [[0, '#e090f0', 0.4], [1, '#e090f0', 0]]) +
    vgrad('pool', [[0, '#5ad8d0'], [1, '#2a7a8a']]) + radial('pg', [[0, '#7ff2e6', 0.5], [1, '#7ff2e6', 0]]);
  let b = '';
  // back rock ridge (tileable)
  const ridge = wave(150, [[22, 2, 0.6], [12, 5, 2.0], [6, 11, 0.4]]);
  b += band(ridge, 300, '#332e5c', '#221e42');
  // stalagmites rising from the ridge
  for (let x = 20; x < 960; x += 64) {
    const sx = x + r.range(-14, 14), h = r.range(26, 64) * (sx > 260 && sx < 700 ? 0.6 : 1), w = h * 0.62, y = ridge(sx) + 10;
    b += wrapDraw(sx, w, X => pth(`M${f(X - w / 2)} ${f(y)} C${f(X - w * 0.3)} ${f(y - h * 0.6)} ${f(X - w * 0.14)} ${f(y - h)} ${f(X)} ${f(y - h)} C${f(X + w * 0.14)} ${f(y - h)} ${f(X + w * 0.3)} ${f(y - h * 0.6)} ${f(X + w / 2)} ${f(y)} Z`, '#3a3466', st('#221e42', 3)) + pth(`M${f(X - w * 0.3)} ${f(y - 2)} Q${f(X - w * 0.12)} ${f(y - h * 0.5)} ${f(X - 2)} ${f(y - h + 6)} Q${f(X - w * 0.02)} ${f(y - h * 0.5)} ${f(X - w * 0.05)} ${f(y - 2)} Z`, '#4c4480', op(0.8)));
  }
  // closer rock shelf
  const shelf = wave(212, [[10, 3, 1.2], [5, 7, 0.1]]);
  b += band(shelf, 300, rock, rockO);
  b += topLine(x => shelf(x) + 5, rockL, 3, 8, op(0.5));
  // glowing mushroom grove (left)
  for (const [x, s, cap, glow, g] of [[70, 1.4, '#5ec8c0', '#c8fff4', 'gc'], [150, 1.0, '#b07ad0', '#ffd8ff', 'gp'], [200, 0.7, '#5ec8c0', '#c8fff4', 'gc'], [26, 0.75, '#b07ad0', '#ffd8ff', 'gp']]) b += mushroom(x, shelf(x) + 8, s, cap, glow, g);
  // a little pool (right) with a glowing rim and ripples
  const px = 830, py = shelf(px) + 30;
  b += circle(px, py, 120, url('pg'));
  b += ell(px, py, 100, 22, '#2a2450', st(rockO, 3)) + ell(px, py + 1, 92, 17, url('pool'));
  b += ell(px - 20, py - 3, 40, 4, '#c8fff4', op(0.45)) + ell(px + 30, py + 5, 26, 3, '#c8fff4', op(0.3));
  for (const k of [1, 2]) b += ell(px + 40, py + 2, 10 * k, 3 * k, 'none', st('#c8fff4', 1.4) + op(0.45 / k));
  // a stalagmite crystal cluster by the pool
  for (const [dx, h, a, c] of [[96, 50, 8, '#8ae8e0'], [112, 34, 24, '#b49ae8'], [82, 30, -16, '#b49ae8']]) {
    const x = px + dx, y = shelf(x) + 14;
    b += `<g transform="rotate(${a} ${f(x)} ${f(y)})">` + pth(poly([[x - 8, y], [x - 8, y - h * 0.75], [x, y - h], [x + 8, y - h * 0.75], [x + 8, y]]), c, st(dark(c, 0.45), 2.6)) + pth(poly([[x, y], [x, y - h], [x + 8, y - h * 0.75], [x + 8, y]]), dark(c, 0.15), op(0.7)) + '</g>';
  }
  // soft mid-tile glows (behind the board)
  for (const x of [360, 600]) b += circle(x, shelf(x) - 4, 50, url('gc'), op(0.5)) + mushroom(x, shelf(x) + 6, 0.5, '#5ec8c0', '#c8fff4');
  return svg(960, 300, b, defs);
}
function nearGrotto() {
  const r = RNG(403), P = PAL.grotto;
  const defs = radial('gc', [[0, '#6ff0dc', 0.5], [1, '#6ff0dc', 0]]) + radial('gp', [[0, '#f0a0ff', 0.45], [1, '#f0a0ff', 0]]);
  const top = wave(130, [[8, 3, 0.9], [5, 7, 2.3]]);
  let b = band(top, 200, '#3a345e', '#221e42');
  b += rect(-10, 160, 980, 40, P.ground) + topLine(() => 160, P.ground2, 3);
  b += pth(curvePath(wave(184, [[3, 6, 0.5]]), 200), P.ground2, op(0.6));
  // moss along the ground line
  b += pth(curvePath(wave(158, [[3, 8, 0.3], [2, 17, 1]]), 166), '#3f7a6a') + topLine(wave(158, [[3, 8, 0.3], [2, 17, 1]]), '#2e5a50', 2.4);
  // mossy boulders at the sides (the seam one wraps)
  const boulder = (x, base, w, h) => {
    let t = pth(blob(x, base - h / 2, w / 2, h / 2, r, 10, 0.08), '#48407a', st('#2a2450', 3));
    t += pth(`M${f(x - w * 0.46)} ${f(base - h * 0.62)} Q${f(x - w * 0.2)} ${f(base - h * 1.06)} ${f(x + w * 0.2)} ${f(base - h * 0.98)} Q${f(x + w * 0.42)} ${f(base - h * 0.84)} ${f(x + w * 0.44)} ${f(base - h * 0.6)} Q${f(x)} ${f(base - h * 0.74)} ${f(x - w * 0.46)} ${f(base - h * 0.62)} Z`, '#4e8a72', st('#2e5a50', 2.4));
    t += ell(x - w * 0.2, base - h * 0.82, w * 0.12, h * 0.06, '#7ab89a', op(0.7)) + ell(x + w * 0.18, base - h * 0.3, w * 0.22, h * 0.18, '#2e2858', op(0.5));
    return t;
  };
  b += boulder(70, 168, 120, 70) + boulder(890, 168, 110, 64) + wrapDraw(960, 50, X => boulder(X, 170, 70, 40));
  // clusters of small glowing mushrooms
  for (const [x, s, cap, glow, g] of [[148, 0.7, '#5ec8c0', '#c8fff4', 'gc'], [178, 0.48, '#c07ad8', '#ffd8ff', 'gp'], [206, 0.38, '#5ec8c0', '#c8fff4', null], [40, 0.45, '#c07ad8', '#ffd8ff', 'gp'], [800, 0.66, '#c07ad8', '#ffd8ff', 'gp'], [830, 0.44, '#5ec8c0', '#c8fff4', 'gc'], [760, 0.36, '#5ec8c0', '#c8fff4', null], [930, 0.42, '#5ec8c0', '#c8fff4', 'gc']]) b += mushroom(x, 164, s, cap, glow, g);
  // curled ferns
  for (const [x, k] of [[238, 1], [722, -1], [470, 1]]) b += spath(`M${x} 162 Q${x + 4 * k} 130 ${x + 18 * k} 118 Q${x + 28 * k} 112 ${x + 26 * k} 122 Q${x + 22 * k} 128 ${x + 16 * k} 124`, '#5a9a80', 3.4) + [0.3, 0.5, 0.7].map(t => { const yy = 162 - 40 * t; return pth(leafShape(x + 3 * k * t * 2, yy, x + 3 * k * t * 2 + 14 * k, yy - 6, 4), '#5a9a80', st('#2e5a50', 1.6)); }).join('');
  for (let i = 0; i < 26; i++) { const x = r.range(0, 960), y = r.range(166, 196); b += wrapDraw(x, 4, X => circle(X, y, r.range(1, 2), '#9ff7e0', op(r.range(0.4, 0.85)))); }
  return svg(960, 200, b, defs);
}

// ================= BOARD TILES (100x100, opaque) =================
function soilTile(z, v) {
  const T = {
    orchard: { base: ['#674a3a', '#573e30'], furrow: '#4e3626', light: '#86644a', stone: '#8a7c70' },
    burrow:  { base: ['#5e4232', '#4e3628'], furrow: '#46301f', light: '#80603f', stone: '#8c7a66' },
    cellar:  { base: ['#5e5048', '#4e433c'], furrow: '#40362f', light: '#76685c', stone: '#8a8076' },
    grotto:  { base: ['#3e3654', '#332c46'], furrow: '#2a2540', light: '#504866', stone: '#5a5478' }
  }[z];
  const r = RNG(500 + ZONES.indexOf(z) * 10 + v);
  const base = T.base[v];
  const defs = radial('vg', [[0, '#ffffff', 0.06], [0.7, '#ffffff', 0], [1, '#000000', 0.08]]);
  let b = rect(0, 0, 100, 100, base) + rect(0, 0, 100, 100, url('vg'));
  // two soft tilled furrows (curved, low contrast)
  for (const y of [32 + r.range(-3, 3), 70 + r.range(-3, 3)]) {
    b += spath(`M-4 ${f(y)} Q30 ${f(y + r.range(-4, 4))} 50 ${f(y)} T104 ${f(y + r.range(-3, 3))}`, T.furrow, 7, op(0.4));
    b += spath(`M-4 ${f(y - 5)} Q30 ${f(y - 5 + r.range(-3, 3))} 50 ${f(y - 5)} T104 ${f(y - 5)}`, T.light, 2.2, op(0.3));
  }
  // crumbs / clods
  for (let i = 0; i < 16; i++) {
    const x = r.range(6, 94), y = r.range(6, 94), rad = r.range(1.2, 3.2), lt = r.chance(0.5);
    b += pth(blob(x, y, rad * 1.3, rad, r, 7), lt ? T.light : T.furrow, op(lt ? 0.55 : 0.5));
  }
  // a tiny pebble or two
  for (let i = 0; i < 1 + v; i++) { const x = r.range(14, 86), y = r.range(14, 86); b += pth(blob(x, y, 3.4, 2.4, r, 7), T.stone, st(dark(T.stone, 0.35), 1.2) + op(0.55)); }
  if (z === 'grotto') {
    // moss patches + tiny glow specks
    for (let i = 0; i < 3; i++) { const x = r.range(10, 90), y = r.range(10, 90); b += pth(blob(x, y, r.range(9, 15), r.range(6, 10), r, 9, 0.25), '#34574e', op(0.65)); }
    for (let i = 0; i < 7; i++) { const x = r.range(6, 94), y = r.range(6, 94); b += circle(x, y, 2.6, '#7ff2dc', op(0.12)) + circle(x, y, r.range(0.7, 1.2), '#b8fff0', op(r.range(0.5, 0.8))); }
  }
  if (z === 'orchard') for (let i = 0; i < 2; i++) { const x = r.range(12, 88), y = r.range(12, 88); b += spath(`M${f(x)} ${f(y)} q2 -4 5 -5`, '#7d8a4c', 1.4, op(0.45)); }   // stray grass bits
  return svg(100, 100, b, defs);
}

// ================= PARTICLES (32x32, centre 16,16) =================
const PARTS = {
  petal: () => svg(32, 32, pth('M16 4 Q26 10 22 22 Q18 29 16 29 Q14 29 10 22 Q6 10 16 4 Z', '#f8dce4', st('#d49aac', 2)) + pth('M16 6 Q22 12 20 22 Q18 27 16 28 Z', '#efc4d2', op(0.7)) + ell(13, 12, 2, 3.4, '#ffffff', op(0.7))),
  leaf: () => svg(32, 32, pth(leafShape(5, 27, 27, 5, 8), '#7eae58', st('#4e7438', 2)) + pth('M5 27 Q22 20 27 5 Q24 18 16 22 Z', '#68984a', op(0.7)) + spath('M6 26 Q16 18 26 6', '#4e7438', 1.4)),
  sparkle: () => svg(32, 32, pth(star4(16, 16, 14, 3.6), '#fff4b8', st('#f0c860', 1.6)) + circle(16, 16, 3, '#ffffff')),
  puff: () => svg(32, 32, circle(11, 18, 8, '#dcc6a2', op(0.75)) + circle(20, 14, 9, '#e8d6b6', op(0.8)) + circle(21, 21, 7, '#d4bc96', op(0.7)) + circle(17, 12, 3, '#f6ecd8', op(0.7))),
  crumb: () => { const r = RNG(901); return svg(32, 32, pth(blob(16, 16, 9, 7.5, r, 8, 0.22), '#8a6444', st('#5a3e28', 2.4)) + pth(blob(19, 19, 4, 3, r, 6), '#6e4e34', op(0.7)) + circle(13, 13, 2, '#b08a64')); },
  mote: () => { CUR = 'particles-mote'; return svg(32, 32, circle(16, 16, 14, url('g')) + circle(16, 16, 3.4, '#fff0c8'), radial('g', [[0, '#ffe0a0', 0.8], [0.4, '#ffd080', 0.3], [1, '#ffd080', 0]])); },
  spore: () => { CUR = 'particles-spore'; return svg(32, 32, circle(16, 16, 15, url('g')) + circle(16, 16, 4, '#c8fff0') + circle(15, 15, 1.6, '#ffffff'), radial('g', [[0, '#8ff8d8', 0.85], [0.4, '#6ff0c8', 0.35], [1, '#6ff0c8', 0]])); },
  glow: () => { CUR = 'particles-glow'; return svg(32, 32, circle(16, 16, 16, url('g')), radial('g', [[0, '#ffffff', 1], [0.35, '#ffffff', 0.55], [1, '#ffffff', 0]])); },
  drop: () => svg(32, 32, pth('M16 3 Q24 15 24 20 A8 8 0 0 1 8 20 Q8 15 16 3 Z', '#8fc8f0', st('#4a86b8', 2)) + pth('M16 5 Q23 16 23 20 A7 7 0 0 1 16 27 Z', '#6eb0e0', op(0.6)) + ell(12.5, 18, 1.8, 3.4, '#ffffff', op(0.85))),
  star: () => svg(32, 32, pth(star4(16, 16, 15, 2.2), '#eafcff', op(0.95)) + pth(star4(16, 16, 7, 1.6), '#ffffff') + circle(16, 16, 2.2, '#ffffff')),
  butterfly: () => svg(32, 32, pth('M16 15 Q8 3 4 8 Q2 14 14 17 Z', '#f6d06a', st('#b08a3a', 1.8)) + pth('M16 15 Q24 3 28 8 Q30 14 18 17 Z', '#f6d06a', st('#b08a3a', 1.8)) +
    pth('M15 17 Q6 20 8 26 Q12 28 15 19 Z', '#f0a8bc', st('#b06a80', 1.8)) + pth('M17 17 Q26 20 24 26 Q20 28 17 19 Z', '#f0a8bc', st('#b06a80', 1.8)) +
    circle(8, 10, 1.8, '#ffffff', op(0.8)) + circle(24, 10, 1.8, '#ffffff', op(0.8)) + rr(14.8, 10, 2.4, 14, 1.2, '#5a463a') + spath('M15.5 10.5 Q13 6 11 5 M16.5 10.5 Q19 6 21 5', '#5a463a', 1.2))
};

// ================= WRITE =================
const SKY = { orchard: skyOrchard, burrow: skyBurrow, cellar: skyCellar, grotto: skyGrotto };
const FAR = { orchard: farOrchard, burrow: farBurrow, cellar: farCellar, grotto: farGrotto };
const NEAR = { orchard: nearOrchard, burrow: nearBurrow, cellar: nearCellar, grotto: nearGrotto };
for (const z of ZONES) {
  gen(`levels/${z}/sky.svg`, SKY[z]);
  gen(`levels/${z}/far.svg`, FAR[z]);
  gen(`levels/${z}/near.svg`, NEAR[z]);
  gen(`board/${z}_a.svg`, soilTile, z, 0);
  gen(`board/${z}_b.svg`, soilTile, z, 1);
}
for (const [k, fn] of Object.entries(PARTS)) { CUR = 'particles-' + k; write(`particles/${k}.svg`, fn()); }
write('levels/palette.json', JSON.stringify(PAL, null, 2) + '\n');
// sanity: nothing forbidden slipped in
for (const rel of written) {
  const s = fs.readFileSync(path.join(OUT, rel), 'utf8');
  if (/<text|<image|<script|xlink:href|@import|font-family|https?:\/\/(?!www\.w3\.org\/2000\/svg)/i.test(s)) { console.error('forbidden content in', rel); process.exitCode = 1; }
}
console.log(`wrote ${written.length} files to ${OUT}`);
