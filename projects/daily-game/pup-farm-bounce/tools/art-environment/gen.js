#!/usr/bin/env node
// Cogsy's Firefly Farm — environment art generator (100 % original SVG, written from code).
// Writes into game/assets/default/ (DESIGN.md section 4, "Environment"):
//   levels/<z>/sky.svg  (960x540, cover-fit, opaque)
//   levels/<z>/far.svg  (960x300, horizontally tileable, transparent above; its bottom sits 56 px above the ground line)
//   levels/<z>/near.svg (960x200, tileable, world y = 0 at art y = 150, ground fill to 200)
//   levels/palette.json { "<z>": { skyTop, skyBottom, ink, bar, glow, ground, ground2 } }
//   bricks/<z>.svg, <z>_tough.svg, <z>_crack.svg, gem.svg, magnet.svg (140x50)
//   particles/petal, seed, leaf, firefly, twinkle, mist, mote (32x32), glow (64x64), chip_<z> (24x24)
// Biomes (golden afternoon -> moonlit night): orchard (Apple Orchard), meadow (Dandelion Meadow),
// patch (Pumpkin Patch), pond (Moonlit Duck Pond).
// Usage: node tools/art-environment/gen.js [assetsDir]
// Style: flat base + one shadow + one highlight; outlines 3-4 px in a darker shade of the fill.
// The play area (sky art y ~40..480, near art y < 100) stays calm and lower-contrast than Cogsy (yellow mat),
// the glow-ball (cream + mint ring) and the fireflies (gold / mint / pink): no big bright yellow or cream shapes.
'use strict';
const fs = require('fs');
const path = require('path');
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../game/assets/default'));
const ZONES = ['orchard', 'meadow', 'patch', 'pond'];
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
const DEEP = '#2a1830';
const dark = (c, t) => mix(c, DEEP, t);          // darker shade (toward warm plum, never pure black)
const light = (c, t) => mix(c, '#ffffff', t);
const svg = (w, h, body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
const circle = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${extra}/>`;
const ell = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${extra}/>`;
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}"${extra}/>`;
const rr = (x, y, w, h, r, fill, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(r)}" fill="${fill}"${extra}/>`;
const line = (x1, y1, x2, y2, col, sw, extra = '') => `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${col}" stroke-width="${f(sw)}" stroke-linecap="round"${extra}/>`;
const pth = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const stroke = (col, sw) => ` stroke="${col}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"`;
const written = [];
const write = (rel, s) => { const p = path.join(OUT, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); written.push(rel); };
const blur = (id, sd) => `<filter id="${id}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="${Math.min(4, sd)}"/></filter>`;
const radial = (id, stops) => `<radialGradient id="${id}" cx=".5" cy=".5" r=".5">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</radialGradient>`;
const vgrad = (id, stops) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;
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
// a filled hill band with its own outline on top
const band = (fn, bottom, fill, out, sw = 3) => pth(curvePath(fn, bottom), fill) + topLine(fn, out, sw);
// draw at x and again at x +- 960 when the shape crosses a tile edge, so the tile wraps exactly
function wrapDraw(x, halfW, draw) {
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
function starfield(r, n, y0, y1, col, maxOp = 0.7, avoid = null) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const x = r.range(6, 954), y = r.range(y0, y1), big = r.chance(0.1);
    if (avoid && avoid(x, y)) continue;
    // stars fade toward the horizon so the play area stays calm
    const op = f(r.range(0.2, maxOp) * (1 - 0.6 * (y - y0) / Math.max(1, y1 - y0)));
    s += big ? pth(star4(x, y, 4.5, 1.2), col, ` opacity="${op}"`) : circle(x, y, r.range(0.7, 1.5), col, ` opacity="${op}"`);
  }
  return s;
}
// soft flat-bottomed cloud (sky only, low alpha)
function softCloud(x, y, w, col, op, shade) {
  const h = w * 0.22;
  let s = `<g opacity="${op}">`;
  s += rr(x - w / 2, y - h * 0.5, w, h, h * 0.5, col);
  s += circle(x - w * 0.2, y - h * 0.5, h * 0.75, col) + circle(x + w * 0.05, y - h * 0.8, h * 0.95, col) + circle(x + w * 0.27, y - h * 0.45, h * 0.6, col);
  if (shade) s += rr(x - w / 2 + 4, y + h * 0.1, w - 8, h * 0.4, h * 0.2, shade);
  return s + '</g>';
}
// a round outlined tree crown (3 lobes) + trunk; s = scale (1 = ~60 px tall)
function roundTree(x, base, s, P, apples) {
  const o = P.out;
  let t = rr(x - 4 * s, base - 26 * s, 8 * s, 28 * s, 3 * s, P.trunk, stroke(dark(P.trunk, 0.35), 2.5));
  const lobes = [[0, -42, 20], [-14, -32, 15], [14, -33, 15]];
  for (const [dx, dy, r] of lobes) t += circle(x + dx * s, base + dy * s, r * s + 3, o);
  for (const [dx, dy, r] of lobes) t += circle(x + dx * s, base + dy * s, r * s, P.leaf);
  t += ell(x + 3 * s, base - 26 * s, 24 * s, 8 * s, P.leafShade, ' opacity=".9"');
  t += ell(x - 7 * s, base - 50 * s, 8 * s, 5 * s, P.leafLit);
  if (apples) for (const [dx, dy] of [[-12, -36], [8, -44], [14, -30], [-2, -28], [-6, -50]]) t += circle(x + dx * s, base + dy * s, 2.6 * s, apples, ` stroke="${dark(apples, 0.35)}" stroke-width="1"`);
  return t;
}

// ---------- palette ----------
// skyTop/skyBottom: fallback gradient + HUD; ink: HUD text; bar: HUD pill; glow: accent;
// ground/ground2: the fill under the near layer (top -> bottom), matching the near layer's bottom.
const PAL = {
  orchard: { skyTop: '#6f93c4', skyBottom: '#e3a072', ink: '#4a2e1e', bar: '#fff3e2', glow: '#ff9f4a', ground: '#4f7a36', ground2: '#3d5f2a' },
  meadow:  { skyTop: '#6a5a9c', skyBottom: '#eaa08e', ink: '#4a2440', bar: '#fff0f2', glow: '#ff8fb0', ground: '#4f7d44', ground2: '#3c6036' },
  patch:   { skyTop: '#221a4e', skyBottom: '#a5628a', ink: '#2e1d4a', bar: '#f4ecff', glow: '#ffa54a', ground: '#5a3a36', ground2: '#3f2830' },
  pond:    { skyTop: '#0b1533', skyBottom: '#2c4a7c', ink: '#14244d', bar: '#e8f0ff', glow: '#8fd8ff', ground: '#1e3a5c', ground2: '#142844' },
};

// ================= SKIES (960x540) =================
function skyOrchard() {
  const r = RNG(11);
  const defs = vgrad('sg', [[0, PAL.orchard.skyTop], [0.42, '#a7a3c0'], [0.7, '#d9a38e'], [1, PAL.orchard.skyBottom]]) +
    radial('halo', [[0, '#ffc78a', 0.55], [0.35, '#ffb07a', 0.22], [1, '#ffb07a', 0]]) + blur('b3', 3);
  let b = rect(0, 0, 960, 540, 'url(#sg)');
  // low afternoon sun on the left: warm orange (not cream), half sunk toward the hills
  b += circle(140, 268, 180, 'url(#halo)');
  b += circle(140, 268, 42, '#f2a060') + circle(140, 268, 34, '#f5b074', ' opacity=".8"');
  // drifting soft clouds, low alpha
  b += softCloud(420, 150, 220, '#f3d2c4', 0.28, '#c99aa6') + softCloud(760, 230, 180, '#f0cabd', 0.24, '#c49aa8') + softCloud(300, 236, 140, '#f3d2c4', 0.2);
  b += softCloud(880, 90, 120, '#e8d4d8', 0.2);
  // distant hazy hills (mostly hidden behind the far layer)
  const h1 = wave(430, [[14, 2, 0.6], [8, 5, 1.7]]), h2 = wave(462, [[10, 3, 2.2], [6, 7, 0.4]]);
  b += pth(curvePath(h1, 540), '#b49aa6', ' opacity=".85"') + pth(curvePath(h2, 540), '#9b9a8e');
  void r;
  return svg(960, 540, b, defs);
}
function skyMeadow() {
  const r = RNG(22);
  const defs = vgrad('sg', [[0, PAL.meadow.skyTop], [0.38, '#b27aa8'], [0.7, '#e08e9c'], [1, PAL.meadow.skyBottom]]) +
    radial('halo', [[0, '#ffb79a', 0.5], [0.4, '#ff9a9a', 0.18], [1, '#ff9a9a', 0]]) + blur('b3', 3) + blur('b2', 2);
  let b = rect(0, 0, 960, 540, 'url(#sg)');
  b += starfield(r, 14, 10, 90, '#ffe8f4', 0.45);
  // sun sinking on the right, coral-peach
  b += circle(800, 292, 190, 'url(#halo)');
  b += circle(800, 292, 46, '#f4967f') + circle(800, 292, 38, '#f6a88e', ' opacity=".8"');
  // long wispy sunset clouds (thin streaks, lit underneath)
  for (const [x, y, w, c, o] of [[200, 120, 300, '#f2a6b8', 0.35], [560, 190, 360, '#f6b0a8', 0.3], [130, 260, 220, '#f4b8b0', 0.28], [700, 320, 260, '#f8b8a0', 0.3], [420, 300, 160, '#f3a7b4', 0.22]]) {
    b += rr(x - w / 2, y - 6, w, 12, 6, c, ` opacity="${o}"`) + rr(x - w * 0.32, y - 13, w * 0.5, 10, 5, c, ` opacity="${o * 0.8}"`) + rr(x - w * 0.4, y + 5, w * 0.7, 4, 2, '#9a6aa0', ` opacity="${o * 0.7}"`);
  }
  const h1 = wave(436, [[12, 2, 1.6], [7, 5, 0.2]]), h2 = wave(466, [[9, 3, 0.9], [5, 8, 2.4]]);
  b += pth(curvePath(h1, 540), '#b98aa0', ' opacity=".85"') + pth(curvePath(h2, 540), '#9c8a8e');
  return svg(960, 540, b, defs);
}
function skyPatch() {
  const r = RNG(33);
  const defs = vgrad('sg', [[0, PAL.patch.skyTop], [0.4, '#45306f'], [0.72, '#7b4a85'], [1, PAL.patch.skyBottom]]) +
    radial('halo', [[0, '#e8d0f0', 0.3], [0.4, '#c9a8e0', 0.1], [1, '#c9a8e0', 0]]) + blur('b3', 3);
  let b = rect(0, 0, 960, 540, 'url(#sg)');
  b += starfield(r, 70, 8, 300, '#f0e6ff', 0.75);
  // rising moon low on the right, lavender-tinted, smiling softly
  const mx = 830, my = 278, mr = 34;
  b += circle(mx, my, 130, 'url(#halo)');
  b += circle(mx, my, mr + 3, '#9a8ab8') + circle(mx, my, mr, '#cdbfe0') + circle(mx + 8, my + 7, mr * 0.84, '#c4b6da', ' opacity=".55"');
  b += circle(mx - 12, my - 12, 6, '#c2b4d8', ' opacity=".7"') + circle(mx + 14, my - 6, 4, '#c2b4d8', ' opacity=".7"');
  // a few thin violet cloud bands
  for (const [x, y, w, o] of [[260, 200, 320, 0.22], [600, 280, 260, 0.2], [120, 330, 200, 0.18]])
    b += rr(x - w / 2, y - 5, w, 10, 5, '#9a6aa8', ` opacity="${o}"`) + rr(x - w * 0.3, y - 11, w * 0.45, 8, 4, '#a978b0', ` opacity="${o * 0.8}"`);
  const h1 = wave(440, [[12, 2, 2.6], [7, 6, 1.1]]), h2 = wave(470, [[9, 3, 0.3], [6, 7, 1.9]]);
  b += pth(curvePath(h1, 540), '#6c4a7e', ' opacity=".9"') + pth(curvePath(h2, 540), '#553a68');
  return svg(960, 540, b, defs);
}
function skyPond() {
  const r = RNG(44);
  const defs = vgrad('sg', [[0, PAL.pond.skyTop], [0.5, '#172a58'], [1, PAL.pond.skyBottom]]) +
    radial('halo', [[0, '#cfe0ff', 0.38], [0.4, '#a8c4f0', 0.12], [1, '#a8c4f0', 0]]) + radial('mn', [[0, '#d8e2f4', 1], [1, '#b6c6e4', 1]]);
  let b = rect(0, 0, 960, 540, 'url(#sg)');
  const mx = 770, my = 150, mr = 64;
  b += starfield(r, 130, 8, 380, '#e2ebff', 0.8, (x, y) => Math.hypot(x - mx, y - my) < mr + 30);
  // big moon upper right: silver-blue (not cream), gentle craters, soft halo
  b += circle(mx, my, 220, 'url(#halo)');
  b += circle(mx, my, mr + 3, '#8fa2c8') + circle(mx, my, mr, 'url(#mn)');
  b += pth(`M${mx + 10} ${my - mr + 2} A${mr} ${mr} 0 0 1 ${mx + 10} ${my + mr - 2} A${mr * 0.9} ${mr} 0 0 0 ${mx + 10} ${my - mr + 2}Z`, '#aebcdc', ' opacity=".5"');
  for (const [dx, dy, cr] of [[-22, -18, 11], [16, 20, 8], [-8, 28, 6], [26, -24, 5]]) b += circle(mx + dx, my + dy, cr, '#b4c2df', ' opacity=".7"');
  b += ell(mx - 26, my - 36, 14, 7, '#f4f8ff', ` opacity=".6" transform="rotate(-30 ${mx - 26} ${my - 36})"`);
  // a thin night cloud across the moon's foot
  b += rr(mx - 150, my + 52, 220, 10, 5, '#3a5288', ' opacity=".55"') + rr(mx - 60, my + 44, 120, 9, 4.5, '#3a5288', ' opacity=".45"');
  b += rr(160, 240, 260, 9, 4.5, '#2a4174', ' opacity=".5"');
  const h1 = wave(444, [[12, 2, 0.9], [6, 5, 2.2]]), h2 = wave(472, [[8, 3, 1.4], [5, 8, 0.6]]);
  b += pth(curvePath(h1, 540), '#1f335e') + pth(curvePath(h2, 540), '#1a2b50');
  return svg(960, 540, b, defs);
}

// ================= FAR (960x300, tileable; bottom = 56 px above the ground line) =================
function farOrchard() {
  const r = RNG(111);
  const back = wave(150, [[16, 2, 0.4], [9, 3, 2.1], [5, 7, 1.0]]);
  const front = wave(205, [[12, 2, 2.7], [8, 4, 0.8], [4, 9, 2.0]]);
  const T1 = { trunk: '#7d5638', leaf: '#7f9a5e', leafShade: '#6e8752', leafLit: '#98ad72', out: '#5f7546' };
  const T2 = { trunk: '#76482c', leaf: '#5f8c3e', leafShade: '#4d7632', leafLit: '#7aa452', out: '#3f6030' };
  let b = band(back, 300, '#9aa57c', '#7d8a62');
  for (const x of [40, 130, 250, 330, 470, 560, 700, 860]) b += wrapDraw(x, 40, xx => roundTree(xx, back(xx) + 10, 0.62, T1, '#c86a5a'));
  // red barn on the back hill
  const bx = 640, by = back(640) + 14;
  b += barn(bx, by, 1);
  b += band(front, 300, '#6f9248', '#557a36');
  for (const x of [80, 200, 300, 420, 520, 780, 900]) b += wrapDraw(x, 50, xx => roundTree(xx, front(xx) + 12, 0.9 + r.range(-0.08, 0.1), T2, '#d8453a'));
  // a row of hay rolls on the front hill
  for (const x of [600, 640]) { const y = front(x) + 4; b += circle(x, y - 10, 13, '#b8935a', stroke('#7d6236', 3)) + circle(x, y - 10, 6, 'none', stroke('#94733f', 2)); }
  return svg(960, 300, b);
}
function barn(x, by, s) {
  const red = '#b0463a', redS = '#8e3730', out = '#6a2a26', trim = '#e2c8b0', roof = '#6f3a3a';
  let t = '';
  // gambrel roof outline: body 70 wide, 44 tall walls
  const w = 70 * s, h = 40 * s, L = x - w / 2, R = x + w / 2, top = by - h;
  t += pth(`M${f(L - 4)} ${f(top)} L${f(L + 8)} ${f(top - 20 * s)} L${f(x)} ${f(top - 30 * s)} L${f(R - 8)} ${f(top - 20 * s)} L${f(R + 4)} ${f(top)} Z`, roof, stroke(dark(roof, 0.35), 3));
  t += rect(L, top, w, h, red, stroke(out, 3));
  t += rect(R - 14 * s, top + 2, 12 * s, h - 3, redS);
  // big door with X trim, hay loft window
  t += rect(x - 14 * s, by - 26 * s, 28 * s, 26 * s, '#9a3c33', stroke(trim, 2.5));
  t += line(x - 14 * s, by - 26 * s, x + 14 * s, by, trim, 2) + line(x + 14 * s, by - 26 * s, x - 14 * s, by, trim, 2);
  t += rect(x - 6 * s, top - 16 * s, 12 * s, 11 * s, '#5a2c2a', stroke(trim, 2));
  // silo beside it
  const sx = R + 16 * s;
  t += rect(sx - 10 * s, top - 18 * s, 20 * s, h + 18 * s, '#a8a4a8', stroke('#6e6a72', 3)) + pth(`M${f(sx - 10 * s)} ${f(top - 18 * s)} A${f(10 * s)} ${f(10 * s)} 0 0 1 ${f(sx + 10 * s)} ${f(top - 18 * s)} Z`, '#8d5048', stroke('#5f3430', 3));
  t += rect(sx + 3 * s, top - 16 * s, 5 * s, h + 14 * s, '#8f8a92', ' opacity=".7"');
  return t;
}
function windmill(x, by, s) {
  const out = '#6a4a58', body = '#c9a0a0', shade = '#a98088';
  let t = '';
  t += pth(`M${f(x - 16 * s)} ${f(by)} L${f(x - 9 * s)} ${f(by - 74 * s)} L${f(x + 9 * s)} ${f(by - 74 * s)} L${f(x + 16 * s)} ${f(by)} Z`, body, stroke(out, 3));
  t += pth(`M${f(x + 3 * s)} ${f(by - 74 * s)} L${f(x + 9 * s)} ${f(by - 74 * s)} L${f(x + 16 * s)} ${f(by)} L${f(x + 6 * s)} ${f(by)} Z`, shade);
  t += rr(x - 5 * s, by - 18 * s, 10 * s, 18 * s, 5 * s, '#7a4e5a', stroke(out, 2));
  t += circle(x, by - 48 * s, 4 * s, '#7a4e5a');
  t += pth(`M${f(x - 13 * s)} ${f(by - 74 * s)} Q${f(x)} ${f(by - 92 * s)} ${f(x + 13 * s)} ${f(by - 74 * s)} Z`, '#8a5a66', stroke(out, 3));
  // four lattice sails, tilted 20 deg
  const hx = x, hy = by - 78 * s;
  for (let i = 0; i < 4; i++) {
    const a = 20 + i * 90;
    t += `<g transform="rotate(${a} ${f(hx)} ${f(hy)})">` + line(hx, hy, hx, hy - 52 * s, out, 3) +
      rect(hx + 1, hy - 50 * s, 13 * s, 40 * s, '#e3c2b8', stroke(out, 2.5) + ' opacity=".95"') +
      line(hx + 1, hy - 37 * s, hx + 1 + 13 * s, hy - 37 * s, out, 1.5) + line(hx + 1, hy - 24 * s, hx + 1 + 13 * s, hy - 24 * s, out, 1.5) + '</g>';
  }
  t += circle(hx, hy, 5 * s, '#8a5a66', stroke(out, 2.5));
  return t;
}
function dandelionDot(x, y, s, op = 1) {
  // a tiny seed-head puff on a stalk (far fields)
  return line(x, y, x, y + 12 * s, '#5f7a4a', 1.5) + circle(x, y, 4.5 * s, '#efe3ea', ` opacity="${0.75 * op}"`) + circle(x, y, 1.6 * s, '#c9a87a', ` opacity="${op}"`);
}
function farMeadow() {
  const r = RNG(222);
  const back = wave(160, [[14, 2, 1.2], [8, 4, 0.3], [4, 7, 2.6]]);
  const front = wave(212, [[13, 2, 0.1], [7, 3, 1.9], [4, 8, 0.7]]);
  let b = band(back, 300, '#a28a94', '#86707e');
  // windmill on the back hill
  b += windmill(300, back(300) + 8, 0.8);
  // little hedges + far trees with a sunset rim
  const T = { trunk: '#6e4a4a', leaf: '#7e8a68', leafShade: '#6a765a', leafLit: '#c0949a', out: '#5a6450' };
  for (const x of [80, 170, 520, 610, 800, 900]) b += wrapDraw(x, 30, xx => roundTree(xx, back(xx) + 10, 0.55, T));
  b += band(front, 300, '#71895a', '#56704a');
  // dandelion field: seed heads scattered on the front hill (small, so they stay calm)
  for (let i = 0; i < 44; i++) { const x = r.range(0, 960), y = front(x) + r.range(8, 70); b += wrapDraw(x, 6, xx => dandelionDot(xx, y, r.range(0.7, 1), 0.6)); }
  for (let i = 0; i < 26; i++) { const x = r.range(0, 960), y = front(x) + r.range(10, 60); b += wrapDraw(x, 4, xx => circle(xx, y, 3, '#e2b84a', ' opacity=".8"')); }
  return svg(960, 300, b);
}
function farmhouse(x, by, s) {
  const wall = '#7c5a7c', wallS = '#664866', out = '#3e2a4a', roof = '#4a3458', lit = '#ffc66e', litE = '#e89a4a';
  let t = '';
  const w = 84 * s, h = 46 * s, L = x - w / 2, top = by - h;
  t += rect(x + 18 * s, top - 34 * s, 10 * s, 24 * s, '#6a4a5a', stroke(out, 2.5));     // chimney
  t += pth(`M${f(L - 8)} ${f(top + 2)} L${f(x)} ${f(top - 34 * s)} L${f(L + w + 8)} ${f(top + 2)} Z`, roof, stroke(out, 3));
  t += rect(L, top, w, h, wall, stroke(out, 3)) + rect(L + w - 18 * s, top + 2, 16 * s, h - 3, wallS);
  for (const [wx, wy] of [[-26, -32], [8, -32], [-26, -16]]) {
    t += rect(x + wx * s, by + wy * s, 14 * s, 12 * s, lit, stroke(out, 2)) + line(x + (wx + 7) * s, by + wy * s, x + (wx + 7) * s, by + (wy + 12) * s, litE, 1.5);
  }
  t += rect(x + 6 * s, by - 18 * s, 14 * s, 18 * s, '#5a3a5a', stroke(out, 2));
  t += circle(x - 12 * s, top - 14 * s, 5 * s, lit, stroke(out, 2));                      // round attic window
  return t;
}
function scarecrow(x, by, s) {
  const out = '#4a3048', straw = '#c79a54', strawO = '#7d5c2e', shirt = '#b8505a', shirtO = '#6e2c3a', head = '#d8b48a', headO = '#8a6a48', hat = '#7a5a3e';
  let t = '';
  t += line(x, by, x, by - 74 * s, '#7a5a40', 5);                                         // pole
  t += line(x - 34 * s, by - 52 * s, x + 34 * s, by - 52 * s, '#7a5a40', 4);              // crossbar
  // straw hands
  for (const d of [-1, 1]) t += pth(`M${f(x + d * 32 * s)} ${f(by - 56 * s)} l${f(d * 10 * s)} ${f(-4 * s)} l${f(-d * 2 * s)} ${f(5 * s)} l${f(d * 4 * s)} ${f(4 * s)} l${f(-d * 12 * s)} ${f(-1 * s)} Z`, straw, stroke(strawO, 1.5));
  // shirt with patch
  t += pth(`M${f(x - 34 * s)} ${f(by - 58 * s)} L${f(x + 34 * s)} ${f(by - 58 * s)} L${f(x + 34 * s)} ${f(by - 46 * s)} L${f(x + 12 * s)} ${f(by - 46 * s)} L${f(x + 14 * s)} ${f(by - 24 * s)} L${f(x - 14 * s)} ${f(by - 24 * s)} L${f(x - 12 * s)} ${f(by - 46 * s)} L${f(x - 34 * s)} ${f(by - 46 * s)} Z`, shirt, stroke(shirtO, 3));
  t += rect(x - 9 * s, by - 42 * s, 8 * s, 8 * s, '#d88a5a', stroke(shirtO, 1.5));
  t += line(x + 4 * s, by - 56 * s, x + 4 * s, by - 26 * s, shirtO, 1.2);
  // straw tufts under the shirt
  for (const dx of [-10, -4, 2, 8]) t += line(x + dx * s, by - 24 * s, x + (dx + 1) * s, by - 16 * s, straw, 2.5);
  // round friendly head, button eyes, big smile, rosy cheeks
  const hy = by - 68 * s;
  t += circle(x, hy, 12 * s, head, stroke(headO, 3));
  t += circle(x - 4.5 * s, hy - 2 * s, 1.9 * s, '#3a2a3a') + circle(x + 4.5 * s, hy - 2 * s, 1.9 * s, '#3a2a3a');
  t += `<path d="M${f(x - 6 * s)} ${f(hy + 3 * s)} Q${f(x)} ${f(hy + 9 * s)} ${f(x + 6 * s)} ${f(hy + 3 * s)}" fill="none"${stroke('#6a3a3a', 1.8)}/>`;
  t += circle(x - 8 * s, hy + 3 * s, 2.2 * s, '#e88a8a', ' opacity=".8"') + circle(x + 8 * s, hy + 3 * s, 2.2 * s, '#e88a8a', ' opacity=".8"');
  // floppy hat
  t += ell(x, hy - 9 * s, 19 * s, 4 * s, hat, stroke(dark(hat, 0.4), 2.5));
  t += pth(`M${f(x - 10 * s)} ${f(hy - 9 * s)} Q${f(x - 9 * s)} ${f(hy - 24 * s)} ${f(x + 1 * s)} ${f(hy - 23 * s)} Q${f(x + 10 * s)} ${f(hy - 22 * s)} ${f(x + 10 * s)} ${f(hy - 9 * s)} Z`, hat, stroke(dark(hat, 0.4), 2.5));
  t += rect(x - 10 * s, hy - 13 * s, 20 * s, 3.5 * s, '#c45a5a');
  void out;
  return t;
}
function fence(fn, y0, col, out, x0 = 0, x1 = W, step = 32) {
  // a wavy rail fence following fn (top of the posts at fn(x) - y0)
  const rail = dy => { let d = `M${x0 - 8} ${f(fn(x0 - 8) + dy)}`; for (let x = x0; x <= x1 + 8; x += 8) d += ` L${x} ${f(fn(x) + dy)}`; return d; };
  let t = `<path d="${rail(-y0 + 8)}" fill="none"${stroke(out, 7)}/><path d="${rail(-y0 + 8)}" fill="none"${stroke(col, 3.5)}/>`;
  t += `<path d="${rail(-y0 + 20)}" fill="none"${stroke(out, 7)}/><path d="${rail(-y0 + 20)}" fill="none"${stroke(col, 3.5)}/>`;
  for (let x = x0 + step / 2; x < x1; x += step) t += rr(x - 3, fn(x) - y0, 6, y0 + 6, 2, col, stroke(out, 2));
  return t;
}
function farPatch() {
  const r = RNG(333);
  const back = wave(170, [[12, 2, 2.0], [7, 3, 0.4], [4, 6, 1.3]]);
  const front = wave(232, [[7, 2, 1.0], [4, 5, 2.4]]);
  let b = band(back, 300, '#5a4276', '#463262');
  const T = { trunk: '#3e2c4a', leaf: '#4a3c68', leafShade: '#3e3258', leafLit: '#5c4c7c', out: '#33284e' };
  for (const x of [60, 150, 420, 520, 880]) b += wrapDraw(x, 30, xx => roundTree(xx, back(xx) + 10, 0.6 + r.range(0, 0.15), T));
  b += farmhouse(700, back(700) + 14, 1);
  // haystacks
  for (const x of [250, 330]) { const y = back(x) + 12; b += pth(`M${x - 24} ${y} C${x - 26} ${y - 30} ${x - 12} ${y - 36} ${x} ${y - 36} C${x + 12} ${y - 36} ${x + 26} ${y - 30} ${x + 24} ${y} Z`, '#8e7258', stroke('#54404a', 3)) + pth(`M${x + 4} ${y - 34} Q${x + 18} ${y - 30} ${x + 20} ${y} L${x + 8} ${y} Z`, '#765c56') + line(x - 12, y - 12, x + 12, y - 14, '#6a5048', 2) + line(x - 16, y - 4, x + 16, y - 6, '#6a5048', 2); }
  b += band(front, 300, '#4e3a5e', '#3a2a4c');
  b += scarecrow(470, front(470) + 4, 1.05);
  b += fence(front, 28, '#7a5e74', '#3e2c48');
  return svg(960, 300, b);
}
function willow(x, by, s) {
  // a weeping willow: leaning trunk, a soft dome of lobes and long curtains of drooping strands
  const out = '#163640', leaf = '#2c5a58', leafS = '#22484a', lit = '#3a6c64';
  let t = pth(`M${f(x - 9 * s)} ${f(by)} Q${f(x - 2 * s)} ${f(by - 30 * s)} ${f(x - 6 * s)} ${f(by - 64 * s)} L${f(x + 6 * s)} ${f(by - 64 * s)} Q${f(x + 6 * s)} ${f(by - 30 * s)} ${f(x + 12 * s)} ${f(by)} Z`, '#3a3448', stroke('#221e30', 2.5));
  const cy = by - 70 * s, lobes = [[-34, 6, 22], [-14, -6, 26], [12, -8, 26], [34, 4, 22], [0, 8, 24]];
  for (const [dx, dy, r] of lobes) t += circle(x + dx * s, cy + dy * s, r * s + 3, out);
  // strands first (behind the dome's front), each a curtain falling from the dome edge
  for (let i = -7; i <= 7; i++) {
    const sx = x + i * 7.2 * s, top = cy + (8 - Math.abs(i) * 0.8) * s, len = (58 - Math.abs(i) * 3.2) * s, sway = (i % 3) * 2 * s;
    const d = `M${f(sx)} ${f(top)} Q${f(sx + i * 0.8 * s + sway)} ${f(top + len * 0.55)} ${f(sx + i * 1.4 * s)} ${f(top + len)}`;
    t += `<path d="${d}" fill="none"${stroke(out, 8 * s)}/><path d="${d}" fill="none"${stroke(i % 2 ? leaf : leafS, 5 * s)}/>`;
  }
  for (const [dx, dy, r] of lobes) t += circle(x + dx * s, cy + dy * s, r * s, leaf);
  t += ell(x + 4 * s, cy + 18 * s, 48 * s, 10 * s, leafS) + ell(x - 16 * s, cy - 16 * s, 16 * s, 7 * s, lit, ' opacity=".8"');
  return t;
}
function reeds(x, by, s, n = 5) {
  let t = '';
  for (let i = 0; i < n; i++) {
    const dx = (i - (n - 1) / 2) * 5 * s, h = (30 + (i * 37) % 17) * s, lean = ((i * 13) % 7 - 3) * s;
    t += `<path d="M${f(x + dx)} ${f(by)} Q${f(x + dx + lean * 0.3)} ${f(by - h * 0.6)} ${f(x + dx + lean)} ${f(by - h)}" fill="none"${stroke('#1e3a38', 3.5 * s)}/>`;
    t += `<path d="M${f(x + dx)} ${f(by)} Q${f(x + dx + lean * 0.3)} ${f(by - h * 0.6)} ${f(x + dx + lean)} ${f(by - h)}" fill="none"${stroke('#3e6a54', 1.8 * s)}/>`;
    if (i % 2 === 0) t += rr(x + dx + lean - 2.5 * s, by - h - 2 * s, 5 * s, 12 * s, 2.5 * s, '#6a4a3a', stroke('#3a2830', 1.5));
  }
  return t;
}
function farPond() {
  const r = RNG(444);
  const shore = wave(186, [[10, 2, 0.8], [6, 3, 2.4], [3, 7, 0.2]]);
  const water = 236;
  let b = band(shore, 300, '#22385e', '#182a4a');
  const T = { trunk: '#1e2840', leaf: '#253f5e', leafShade: '#1f3552', leafLit: '#2e4a6c', out: '#18284a' };
  for (const x of [60, 140, 380, 470, 560, 900]) b += wrapDraw(x, 30, xx => roundTree(xx, shore(xx) + 10, 0.55 + r.range(0, 0.12), T));
  // far farmhouse with a warm window glow
  const fx = 240, fy = shore(fx) + 10;
  b += `<defs>${radial('fg', [[0, '#ffb35a', 0.45], [1, '#ffb35a', 0]])}${vgrad('wt', [[0, '#26467a'], [1, '#1c3560']])}</defs>`;
  b += circle(fx, fy - 18, 46, 'url(#fg)');
  b += pth(`M${fx - 32} ${fy - 26} L${fx} ${fy - 48} L${fx + 32} ${fy - 26} Z`, '#1a2846', stroke('#101c34', 3)) + rect(fx - 26, fy - 26, 52, 26, '#24345a', stroke('#101c34', 3));
  b += rect(fx - 18, fy - 20, 10, 9, '#ffc06a') + rect(fx + 6, fy - 20, 10, 9, '#ffc06a');
  // pond water band with gentle moon shimmer
  b += rect(-10, water, 980, 70, 'url(#wt)') + line(-10, water, 970, water, '#3a5a8e', 3);
  for (let i = 0; i < 10; i++) { const x = r.range(30, 930), y = water + r.range(8, 50), w = r.range(18, 40); b += wrapDraw(x, w, xx => rr(xx - w / 2, y, w, 2.5, 1.2, '#8fa8d6', ' opacity=".45"')); }
  for (let i = 0; i < 14; i++) { const x = r.range(20, 940), y = r.range(water + 10, 296); b += wrapDraw(x, 20, xx => rr(xx - 14, y, 28, 2, 1, '#3e5e92', ' opacity=".6"')); }
  // little dock on posts
  const dx = 560;
  b += rect(dx - 4, water - 14, 100, 10, '#6a5040', stroke('#3a2a2a', 2.5));
  for (const px of [dx + 6, dx + 46, dx + 86]) b += rect(px - 3, water - 6, 6, 26, '#4e3a32', stroke('#2a1e22', 2));
  for (let k = 0; k < 6; k++) b += line(dx + 12 + k * 15, water - 13, dx + 12 + k * 15, water - 5, '#4a3630', 1.2);
  b += rect(dx - 4, water + 20, 100, 6, '#203a64', ' opacity=".6"');                       // its reflection
  // willow on the far bank, reeds along the water
  b += willow(110, shore(110) + 30, 1);
  for (const x of [330, 420, 520, 700, 860, 950]) b += wrapDraw(x, 14, xx => reeds(xx, water + 4, 0.85 + r.range(0, 0.2)));
  return svg(960, 300, b);
}

// ================= NEAR (960x200, tileable; world y = 0 at art y = 150) =================
// The back band starts at y ~84..93 (the far layer ends at art y 94), the walking ground at ~140..150.
function grassTufts(r, n, yFn, col, out, y0 = 0, y1 = 0) {
  let t = '';
  for (let i = 0; i < n; i++) {
    const x = r.range(0, 960), y = yFn(x) + r.range(y0, y1), h = r.range(6, 11);
    t += wrapDraw(x, 8, xx => `<path d="M${f(xx - 6)} ${f(y)} L${f(xx - 3)} ${f(y - h * 0.8)} L${f(xx)} ${f(y - 2)} L${f(xx + 2)} ${f(y - h)} L${f(xx + 4)} ${f(y - 2)} L${f(xx + 7)} ${f(y - h * 0.7)} L${f(xx + 8)} ${f(y)} Z" fill="${col}"${stroke(out, 1.5)}/>`);
  }
  return t;
}
function apple(x, y, rad) {
  return circle(x, y, rad, '#d8453a', stroke('#8a2a26', 2.5)) + circle(x + rad * 0.3, y + rad * 0.25, rad * 0.6, '#b83a32') + circle(x - rad * 0.35, y - rad * 0.35, rad * 0.28, '#f08a7a') +
    line(x, y - rad, x + 1, y - rad - 4, '#5a3a24', 2) + ell(x + 4, y - rad - 3, 3.5, 1.8, '#6aa040');
}
function bush(x, by, s, P, berries) {
  let t = '';
  const lobes = [[-26, -18, 20], [0, -28, 26], [26, -18, 20], [-12, -8, 16], [14, -8, 16]];
  for (const [dx, dy, r] of lobes) t += circle(x + dx * s, by + dy * s, r * s + 3, P.out);
  for (const [dx, dy, r] of lobes) t += circle(x + dx * s, by + dy * s, r * s, P.leaf);
  t += ell(x + 6 * s, by - 6 * s, 34 * s, 10 * s, P.leafShade) + ell(x - 10 * s, by - 40 * s, 12 * s, 6 * s, P.leafLit);
  if (berries) for (const [dx, dy] of [[-22, -22], [4, -36], [22, -20], [-4, -16], [12, -30]]) t += circle(x + dx * s, by + dy * s, 4 * s, berries, stroke(dark(berries, 0.4), 1.5));
  return t;
}
function nearOrchard() {
  const r = RNG(1111);
  const backB = wave(88, [[4, 2, 0.3], [2, 5, 1.9]]);
  const ground = wave(146, [[3, 2, 1.2], [2, 6, 0.4]]);
  const defs = vgrad('gf', [[0, '#5f8c3e'], [1, PAL.orchard.ground]]);
  let b = band(backB, 200, '#5b8040', '#4a6c34');
  b += grassTufts(r, 30, backB, '#6a9248', '#4a6c34', 4, 30);
  // bushes with apples at the tile edges (= the screen's outer 120 px)
  b += wrapDraw(0, 70, xx => bush(xx, 150, 1.15, { out: '#3f6030', leaf: '#5e8c3e', leafShade: '#4f7a34', leafLit: '#7aa652' }, '#d8453a'));
  b += pth(curvePath(ground, 200), 'url(#gf)') + topLine(ground, '#3f6030', 3);
  b += grassTufts(r, 40, ground, '#6f9c48', '#46682f', 2, 6);
  for (const x of [190, 310, 455, 620, 700, 790]) b += apple(x, ground(x) + 2, 7 + r.range(0, 1.5));
  for (let i = 0; i < 18; i++) { const x = r.range(0, 960), y = ground(x) + r.range(14, 46); b += wrapDraw(x, 5, xx => circle(xx, y, 2.2, '#f0e0e8', ' opacity=".8"') + circle(xx, y, 0.9, '#e8b840')); }
  return svg(960, 200, b, defs);
}
function tulip(x, by, h, col) {
  const o = dark(col, 0.4);
  return line(x, by, x, by - h, '#4a7a3a', 2.5) + ell(x + 4, by - h * 0.4, 4, 1.6, '#5a8c44', ` transform="rotate(-30 ${f(x + 4)} ${f(by - h * 0.4)})"`) +
    pth(`M${f(x - 5)} ${f(by - h)} L${f(x - 5)} ${f(by - h - 7)} L${f(x - 2)} ${f(by - h - 4)} L${f(x)} ${f(by - h - 8)} L${f(x + 2)} ${f(by - h - 4)} L${f(x + 5)} ${f(by - h - 7)} L${f(x + 5)} ${f(by - h)} Q${f(x)} ${f(by - h + 4)} ${f(x - 5)} ${f(by - h)} Z`, col, stroke(o, 1.5));
}
function nearMeadow() {
  const r = RNG(2222);
  const backB = wave(89, [[4, 2, 2.2], [2, 4, 0.9]]);
  const ground = wave(146, [[3, 2, 0.2], [2, 5, 2.1]]);
  const defs = vgrad('gf', [[0, '#5f8a48'], [1, PAL.meadow.ground]]);
  let b = band(backB, 200, '#5f7e50', '#4a6640');
  for (let i = 0; i < 30; i++) { const x = r.range(0, 960), y = backB(x) + r.range(8, 40); b += wrapDraw(x, 6, xx => dandelionDot(xx, y, 0.8, 0.7)); }
  // tall dandelion + grass clump at the edges
  b += wrapDraw(0, 60, xx => bush(xx, 150, 0.95, { out: '#3e5e38', leaf: '#5b8648', leafShade: '#4c743e', leafLit: '#76a05e' }, '#e86a8a'));
  b += pth(curvePath(ground, 200), 'url(#gf)') + topLine(ground, '#3e6036', 3);
  b += grassTufts(r, 36, ground, '#6c9a52', '#44683a', 2, 6);
  const cols = ['#e2525c', '#f08a3c', '#e86aa8', '#c86ad8'];
  for (let i = 0; i < 16; i++) { const x = 60 + i * 56 + r.range(-12, 12), y = ground(x) + 4; b += wrapDraw(x, 8, xx => tulip(xx, y, r.range(10, 16), cols[i % 4])); }
  for (let i = 0; i < 20; i++) { const x = r.range(0, 960), y = ground(x) + r.range(16, 48); b += wrapDraw(x, 5, xx => circle(xx, y, 2.6, '#e8c04a', stroke('#a07a2a', 1))); }
  return svg(960, 200, b, defs);
}
function pumpkin(x, y, rx, ry, col = '#e8822e', out = '#8a4418') {
  let t = ell(x, y, rx, ry, col, stroke(out, 2.5));
  t += ell(x, y, rx * 0.45, ry, 'none', stroke(dark(col, 0.25), 1.5)) + ell(x + rx * 0.3, y + ry * 0.3, rx * 0.55, ry * 0.5, dark(col, 0.12), ' opacity=".6"');
  t += ell(x - rx * 0.45, y - ry * 0.4, rx * 0.18, ry * 0.22, light(col, 0.35), ' opacity=".8"');
  t += rr(x - 2, y - ry - 5, 4, 7, 1.5, '#6a5a2e', stroke('#3e3418', 1.2));
  return t;
}
function nearPatch() {
  const r = RNG(3333);
  const backB = wave(90, [[3, 2, 1.0], [2, 5, 2.8]]);
  const ground = wave(146, [[2.5, 2, 2.4], [1.5, 6, 0.9]]);
  const defs = vgrad('gf', [[0, '#6a4840'], [1, PAL.patch.ground]]);
  let b = band(backB, 200, '#3e3a5c', '#2e2a4a');
  // corn stalks at the edges
  b += wrapDraw(0, 70, xx => { let t = ''; for (const dx of [-40, -14, 12, 38]) { const h = 80 + ((dx * 7) % 20); t += line(xx + dx, 150, xx + dx + 4, 150 - h, '#4a4a2e', 6) + line(xx + dx, 150, xx + dx + 4, 150 - h, '#7a7a44', 3); t += `<path d="M${xx + dx + 2} ${150 - h * 0.5} q16 -10 24 4" fill="none"${stroke('#6a7040', 3)}/><path d="M${xx + dx + 3} ${150 - h * 0.7} q-16 -8 -22 6" fill="none"${stroke('#6a7040', 3)}/>`; } return t; });
  // soil rows
  b += pth(curvePath(ground, 200), 'url(#gf)') + topLine(ground, '#3e2a2a', 3);
  for (const dy of [16, 32, 46]) b += topLine(x => ground(x) + dy, '#4a3030', 3, 8, ' opacity=".7"') + topLine(x => ground(x) + dy - 3, '#7a564a', 2, 8, ' opacity=".5"');
  // vines with small pumpkins along the ground line
  let vine = `M-8 ${f(ground(-8) - 2)}`; for (let x = 0; x <= 968; x += 16) vine += ` L${x} ${f(ground(x) - 2 + 3 * Math.sin(x / 30 * Math.PI))}`;
  b += `<path d="${vine}" fill="none"${stroke('#3e5a2e', 4)}/><path d="${vine}" fill="none"${stroke('#6a8c44', 2)}/>`;
  for (let x = 30; x < 960; x += 48) b += ell(x, ground(x) - 4, 6, 3.5, '#5e8440', ` transform="rotate(-20 ${x} ${f(ground(x) - 4)})"` + stroke('#3e5a2e', 1.2));
  for (const x of [160, 290, 410, 560, 690, 810]) b += pumpkin(x, ground(x) + 1, 11, 8.5);
  return svg(960, 200, b, defs);
}
function lilyPad(x, y, rx, ry, rot = 0, col = '#4e9a52', out = '#24583a') {
  const a = rot * Math.PI / 180, n1 = a - 0.2, n2 = a + 0.2;
  const d = `M${f(x)} ${f(y)} L${f(x + rx * Math.cos(n1))} ${f(y + ry * Math.sin(n1))} A${f(rx)} ${f(ry)} 0 1 0 ${f(x + rx * Math.cos(n2))} ${f(y + ry * Math.sin(n2))} Z`;
  return pth(d, col, stroke(out, 2.5)) + ell(x - rx * 0.25, y - ry * 0.3, rx * 0.35, ry * 0.25, light(col, 0.25), ' opacity=".6"');
}
function nearPond() {
  const r = RNG(4444);
  const backB = wave(90, [[3, 2, 0.6], [2, 5, 1.5]]);
  const ground = wave(146, [[2.5, 2, 1.7], [1.5, 6, 2.2]]);
  const waterY = 176;
  const defs = vgrad('gf', [[0, '#2e5a52'], [1, '#22463e']]) + vgrad('wf', [[0, '#24466e'], [1, PAL.pond.ground]]);
  let b = band(backB, 200, '#223e54', '#182e44');
  for (const x of [60, 200, 330, 470, 610, 760, 880]) b += wrapDraw(x, 14, xx => reeds(xx, backB(xx) + 10, 0.8));
  b += wrapDraw(0, 60, xx => reeds(xx - 30, 150, 1.6, 7) + reeds(xx + 26, 150, 1.4, 5));
  // grassy bank, then the pond's edge with lily pads at the bottom
  b += pth(curvePath(ground, 200), 'url(#gf)') + topLine(ground, '#1c3a34', 3);
  b += grassTufts(r, 34, ground, '#3e7060', '#1e4038', 2, 6);
  b += rect(-10, waterY, 980, 30, 'url(#wf)') + line(-10, waterY, 970, waterY, '#3e6a7a', 2.5);
  for (const x of [80, 230, 380, 520, 660, 820]) b += wrapDraw(x, 20, xx => lilyPad(xx, waterY + 11, 17, 6.5, r.range(-80, -40)));
  for (const x of [380, 820]) b += pth(`M${x - 3} ${waterY + 6} Q${x} ${waterY - 6} ${x + 3} ${waterY + 6} Z`, '#f08cb4', stroke('#9a4a72', 1.5));
  return svg(960, 200, b, defs);
}

// ================= BRICKS (140x50, drawn 1.4 x 0.5 u, read at 84x30) =================
const crackLines = (col, lit) => {
  const paths = ['M70 5 L64 17 L72 24 L62 35 L67 45', 'M64 17 L50 13 L40 21', 'M72 24 L88 21 L97 29', 'M62 35 L48 40'];
  return paths.map(d => `<path d="${d}" fill="none" stroke="${lit}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" opacity=".45" transform="translate(1 1.2)"/><path d="${d}" fill="none" stroke="${col}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
};
// --- orchard: wooden apple crate / metal-banded crate ---
function brickOrchard(kind) {
  let s = '';
  if (kind === 'block') {
    // apples peeking over the rim
    for (const [x, y] of [[30, 16], [56, 13], [84, 14], [110, 16]]) s += apple(x, y, 10);
    const wood = '#d08e50', woodS = '#b0723e', woodL = '#e8ad72', out = '#7a4626';
    s += rr(3, 20, 134, 27, 4, wood, stroke(out, 3.5));
    s += rect(5, 33, 130, 2.5, out, ' opacity=".55"') + rect(5, 22, 130, 4, woodL, ' opacity=".7"');
    s += rect(5, 37, 130, 8, woodS, ' opacity=".55"');
    for (const x of [16, 124]) s += rect(x - 6, 21, 12, 24, '#b8784a', ` stroke="${out}" stroke-width="2"`);
    for (const x of [16, 124]) for (const y of [26, 40]) s += circle(x, y, 1.6, out);
    s += circle(70, 33, 6.5, '#c0453a', stroke('#7a2a24', 1.5)) + ell(73, 26, 3, 1.5, '#5a8a3a');      // stencilled apple
  } else {
    const wood = '#a8683a', woodS = '#8a5430', woodL = '#c4854e', out = '#5a3220', steel = '#a3afc2', steelO = '#4b5468';
    s += rr(3, 3, 134, 44, 5, wood, stroke(out, 3.5));
    for (const y of [17, 31]) s += rect(5, y, 130, 2.5, out, ' opacity=".6"');
    s += rect(5, 5, 130, 4, woodL, ' opacity=".7"') + rect(5, 36, 130, 9, woodS, ' opacity=".55"');
    s += circle(70, 25, 8, '#c0453a', stroke('#7a2a24', 2)) + ell(74, 16, 3.5, 1.8, '#5a8a3a') + circle(67, 22, 2.2, '#f08a7a');
    const band = x => rect(x - 7, 3, 14, 44, steel, stroke(steelO, 2.5)) + rect(x - 5, 5, 4, 40, '#d0d8e4', ' opacity=".8"') + circle(x, 11, 2, steelO) + circle(x, 39, 2, steelO);
    if (kind === 'tough') s += band(34) + band(106);
    else {
      s += crackLines('#3a2014', '#e8b07a');
      s += band(34);
      // the right band has sprung loose and is bent outward
      s += `<path d="M106 3 L106 24 Q116 30 124 44" fill="none"${stroke(steelO, 13)}/><path d="M106 3 L106 24 Q116 30 124 44" fill="none"${stroke(steel, 9)}/>`;
      s += circle(106, 11, 2, steelO);
    }
  }
  return svg(140, 50, s);
}
// --- meadow: flower box / double box ---
function dandelion(x, y, r) { let t = ''; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; t += circle(x + r * 0.62 * Math.cos(a), y + r * 0.62 * Math.sin(a), r * 0.48, '#f2c43a', stroke('#a07a1e', 1.2)); } return t + circle(x, y, r * 0.5, '#f7d45a') + circle(x, y, r * 0.2, '#d89a22'); }
function brickMeadow(kind) {
  let s = '';
  const box = '#4f9bb8', boxS = '#3e7f9a', boxL = '#7cc0d8', out = '#24506a';
  const flowers = (base, h, sc = 1) => {
    let t = '';
    for (let i = 0; i < 7; i++) { const x = 13 + i * 19; t += ell(x, base - 2, 7, 3, '#5a8c44', stroke('#355a2c', 1.2)); }
    const cols = ['#e2525c', '#f08a3c', '#e86aa8', '#e2525c', '#c86ad8'];
    const xs = [18, 46, 74, 102, 126];
    xs.forEach((x, i) => {
      if (i === 1 || i === 3) { t += line(x, base, x, base - h * 0.75, '#4a7a3a', 3) + dandelion(x, base - h * 0.75, 7 * sc); return; }
      const c = cols[i], o = dark(c, 0.45), top = base - h;
      t += line(x, base, x, top + 6, '#4a7a3a', 3) + ell(x - 5, base - h * 0.35, 5, 2, '#5a8c44', ` transform="rotate(30 ${f(x - 5)} ${f(base - h * 0.35)})"`);
      t += pth(`M${f(x - 8 * sc)} ${f(top + 8 * sc)} L${f(x - 8 * sc)} ${f(top - 2 * sc)} L${f(x - 3.5 * sc)} ${f(top + 3 * sc)} L${f(x)} ${f(top - 4 * sc)} L${f(x + 3.5 * sc)} ${f(top + 3 * sc)} L${f(x + 8 * sc)} ${f(top - 2 * sc)} L${f(x + 8 * sc)} ${f(top + 8 * sc)} Q${f(x)} ${f(top + 15 * sc)} ${f(x - 8 * sc)} ${f(top + 8 * sc)} Z`, c, stroke(o, 2));
      t += ell(x - 3 * sc, top + 6 * sc, 2, 3.5 * sc, light(c, 0.4), ' opacity=".7"');
    });
    return t;
  };
  if (kind === 'block') {
    s += flowers(31, 21, 1.35);
    s += pth('M3 29 L137 29 L133 47 L7 47 Z', box, stroke(out, 3.5));
    s += rect(6, 31, 128, 3.5, boxL, ' opacity=".7"') + pth('M8 40 L132 40 L131 45 L9 45 Z', boxS, ' opacity=".7"');
  } else {
    s += flowers(16, 12, 0.8);
    const b2 = '#3d84a4', b2S = '#2f6a86', out2 = '#1c4058';
    s += rr(3, 14, 134, 16, 3, box, stroke(out, 3.5)) + rect(5, 16, 130, 3.5, boxL, ' opacity=".7"');
    s += rr(3, 30, 134, 17, 3, b2, stroke(out2, 3.5)) + rect(5, 40, 130, 5, b2S, ' opacity=".8"') + rect(5, 32, 130, 3, '#5ea4c4', ' opacity=".7"');
    // brass corner brackets
    for (const x of [3, 125]) s += rr(x, 14, 12, 33, 2, '#c8964a', stroke('#7a5426', 2)) + circle(x + 6, 21, 1.7, '#7a5426') + circle(x + 6, 40, 1.7, '#7a5426');
    for (const x of [44, 70, 96]) s += circle(x, 22, 2.6, '#f7e6c8', stroke('#b08a6a', 1)) + circle(x, 38.5, 2.6, '#f7e6c8', stroke('#b08a6a', 1));
    if (kind === 'crack') {
      s += crackLines('#14304a', '#9fd4ea');
      s += `<g transform="rotate(-6 70 38)">${rect(40, 30, 60, 4, '#2a6080', ' opacity=".8"')}</g>`;
    }
  }
  return svg(140, 50, s);
}
// --- patch: row of little pumpkins on straw / one big pumpkin ---
function straw(y, h) {
  let t = rr(3, y, 134, h, 5, '#c39a58', stroke('#7a5a2e', 3));
  t += rect(5, y + h - 6, 130, 4, '#a47e44', ' opacity=".7"') + rect(5, y + 2, 130, 3, '#dab678', ' opacity=".7"');
  for (let x = 10; x < 134; x += 9) t += line(x, y + 4, x + 3, y + h - 3, '#8e6a36', 1.3, ' opacity=".8"');
  return t;
}
function brickPatch(kind) {
  let s = '';
  if (kind === 'block') {
    s += straw(34, 13);
    for (const [x, rx] of [[22, 17], [55, 16], [87, 16], [119, 17]]) s += pumpkin(x, 23, rx, 12.5, '#ec8530', '#8a4418');
    s += ell(40, 9, 5, 2.4, '#5e8a3e', stroke('#335a26', 1)) + ell(104, 9, 5, 2.4, '#5e8a3e', stroke('#335a26', 1));
  } else {
    s += straw(37, 10);
    const col = kind === 'crack' ? '#d8752a' : '#e67a26', out = '#7e3a14';
    s += ell(70, 26, 60, 19, col, stroke(out, 3.5));
    for (const rx of [42, 22]) s += ell(70, 26, rx, 19, 'none', stroke(dark(col, 0.3), 2));
    s += pth('M70 7 A60 19 0 0 1 128 30 A60 19 0 0 1 70 45 Z', dark(col, 0.12), ' opacity=".55"');
    s += ell(36, 18, 10, 4, light(col, 0.4), ' opacity=".75"');
    s += rr(65, 2, 10, 9, 3, '#6a5a2e', stroke('#3e3418', 2));
    s += ell(86, 6, 10, 4, '#5e8a3e', stroke('#335a26', 1.5)) + `<path d="M76 7 q-10 -6 -16 0 q-4 4 2 6" fill="none"${stroke('#4e7a34', 2)}/>`;
    if (kind === 'crack') s += crackLines('#4a1e08', '#ffb878');
  }
  return svg(140, 50, s);
}
// --- pond: lily-pad tile with a lotus bud / stone-rimmed pad ---
function lotusBud(x, y, s = 1) {
  return pth(`M${f(x - 7 * s)} ${f(y + 6 * s)} Q${f(x - 9 * s)} ${f(y - 6 * s)} ${f(x)} ${f(y - 13 * s)} Q${f(x + 9 * s)} ${f(y - 6 * s)} ${f(x + 7 * s)} ${f(y + 6 * s)} Z`, '#f08cb4', stroke('#9a3e6e', 2)) +
    pth(`M${f(x - 10 * s)} ${f(y + 6 * s)} Q${f(x - 12 * s)} ${f(y - 2 * s)} ${f(x - 4 * s)} ${f(y - 4 * s)} L${f(x - 2 * s)} ${f(y + 6 * s)} Z`, '#e46a9e', stroke('#9a3e6e', 1.5)) +
    pth(`M${f(x + 10 * s)} ${f(y + 6 * s)} Q${f(x + 12 * s)} ${f(y - 2 * s)} ${f(x + 4 * s)} ${f(y - 4 * s)} L${f(x + 2 * s)} ${f(y + 6 * s)} Z`, '#e46a9e', stroke('#9a3e6e', 1.5)) +
    ell(x - 2 * s, y - 4 * s, 2, 4 * s, '#ffc4dc', ' opacity=".8"');
}
function brickPond(kind) {
  let s = '';
  const water = '#2f8a96', waterS = '#257280', out = '#14485a';
  if (kind === 'block') {
    s += rr(3, 3, 134, 44, 12, water, stroke(out, 3.5));
    s += rr(6, 34, 128, 10, 6, waterS, ' opacity=".7"');
    s += rr(18, 8, 26, 3, 1.5, '#7ccad2', ' opacity=".6"') + rr(100, 38, 22, 2.5, 1.2, '#7ccad2', ' opacity=".5"');
    s += lilyPad(50, 27, 34, 15, -60, '#5cb058', '#24583a') + lilyPad(110, 22, 18, 9, -120, '#4e9a52', '#24583a');
    s += lotusBud(88, 26, 1.15);
  } else {
    const stone = '#a4a8b8', stoneS = '#8a8ea2', stoneO = '#4e5268';
    s += rr(3, 3, 134, 44, 14, stoneS, stroke(stoneO, 3.5));
    s += rr(14, 12, 112, 26, 10, water, stroke(out, 2.5));
    const stones = []; for (let x = 12; x <= 128; x += 16) stones.push([x, 8], [x, 42]); stones.push([8, 25], [132, 25]);
    stones.forEach(([x, y], i) => {
      const dx = kind === 'crack' && (i === 5 || i === 10) ? 3 : 0, dy = kind === 'crack' && (i === 5 || i === 10) ? 2 : 0;
      s += ell(x + dx, y + dy, 8.5, 6, stone, stroke(stoneO, 2)) + ell(x - 2 + dx, y - 2 + dy, 3.5, 2, '#cfd2dc', ' opacity=".8"');
    });
    s += lilyPad(56, 26, 26, 10, -60, '#5cb058', '#24583a') + lotusBud(96, 26, 0.95);
    if (kind === 'crack') s += crackLines('#262a3e', '#e0e4ee');
  }
  return svg(140, 50, s);
}
// --- any biome: glass firefly jar (lying on its side) ---
function brickGem() {
  const defs = radial('g0', [[0, '#ffe680', 1], [0.4, '#ffd23f', 0.6], [1, '#ffd23f', 0]]) + radial('g1', [[0, '#b8ffd8', 1], [0.4, '#6ff0b0', 0.6], [1, '#6ff0b0', 0]]) +
    radial('g2', [[0, '#ffd0e4', 1], [0.4, '#ff9ec4', 0.6], [1, '#ff9ec4', 0]]) + radial('in', [[0, '#3a4a7a', 0.85], [1, '#22305a', 0.9]]);
  let s = '';
  // jar body: rounded glass with dark inside so the glows pop on any sky
  s += rr(4, 5, 112, 40, 17, 'url(#in)', stroke('#5d8fb0', 3.5));
  // neck + lid on the right
  s += rr(112, 11, 10, 28, 3, '#2c3a64', stroke('#5d8fb0', 3));
  s += rr(121, 8, 15, 34, 4, '#c8964a', stroke('#7a5426', 3)) + rect(124, 10, 3, 30, '#e8bc74', ' opacity=".8"');
  for (const y of [16, 25, 34]) s += line(122, y, 135, y, '#9a6e34', 1.5);
  // three fireflies: glow + round body + wing
  const ff = (x, y, g, body) => circle(x, y, 15, `url(#${g})`) + ell(x - 4, y - 5, 5, 3, '#e8f4ff', ' opacity=".7"') + circle(x + 2, y, 4.5, body, stroke(dark(body, 0.35), 1.2)) + circle(x - 3, y + 1, 4, '#4a3a4a') + circle(x - 4.2, y, 0.9, '#ffffff');
  s += ff(32, 27, 'g0', '#ffe680') + ff(62, 21, 'g1', '#b8ffd8') + ff(90, 29, 'g2', '#ffd0e4');
  // glass highlights
  s += rr(14, 9, 60, 4, 2, '#ffffff', ' opacity=".55"') + rr(20, 38, 30, 2.5, 1.2, '#cfe6ff', ' opacity=".4"');
  return svg(140, 50, s, defs);
}
// --- any biome: brass lantern emblem block ---
function brickMagnet() {
  const defs = radial('lg', [[0, '#ffd88a', 0.95], [0.45, '#ffb04a', 0.45], [1, '#ffb04a', 0]]);
  let s = rr(3, 3, 134, 44, 10, '#4a3a6e', stroke('#c8964a', 3.5));
  s += rr(7, 7, 126, 36, 7, 'none', stroke('#2e2450', 2));
  s += rr(7, 32, 126, 11, 6, '#3c2e5c', ' opacity=".8"') + rr(12, 8, 60, 3, 1.5, '#7a6aa4', ' opacity=".6"');
  // soft warm pulse rings
  s += ell(70, 25, 50, 18, 'none', stroke('#ffc06a', 2) + ' opacity=".35"') + ell(70, 25, 36, 14, 'none', stroke('#ffc06a', 2) + ' opacity=".5"');
  s += circle(70, 27, 20, 'url(#lg)');
  // lantern: handle, cap, glass with flame, base
  s += `<path d="M62 13 Q70 2 78 13" fill="none"${stroke('#7a5426', 4.5)}/><path d="M62 13 Q70 2 78 13" fill="none"${stroke('#e0ae5a', 2)}/>`;
  s += pth('M60 16 L80 16 L76 11 L64 11 Z', '#c8964a', stroke('#7a5426', 2));
  s += rr(61, 16, 18, 20, 4, '#ffcf72', stroke('#7a5426', 2.5));
  s += line(70, 16, 70, 36, '#a87a36', 2) + pth('M70 21 Q74 27 70 31 Q66 27 70 21 Z', '#ff8a3a');
  s += rr(58, 35, 24, 5, 2, '#c8964a', stroke('#7a5426', 2));
  s += rect(63, 18, 3, 15, '#fff2c8', ' opacity=".7"');
  for (const x of [18, 122]) s += circle(x, 25, 3, '#c8964a', stroke('#7a5426', 1.5));
  return svg(140, 50, s, defs);
}

// ================= PARTICLES =================
function pPetal() { return svg(32, 32, pth('M16 4 C25 9 26 21 16 28 C6 21 7 9 16 4 Z', '#f8bccf', stroke('#c4708e', 2)) + pth('M16 4 C20 10 20 20 16 28 C24 21 25 9 16 4 Z', '#ec9ab4', ' opacity=".7"') + `<path d="M13 9 C11 13 11 18 13 22" fill="none"${stroke('#fde2ea', 2)} opacity=".9"/>`); }
function pSeed() {
  let s = line(16, 30, 16, 14, '#d8ccd6', 1.6) + ell(16, 29, 1.8, 2.6, '#a8865a');
  for (let k = 0; k < 9; k++) { const a = Math.PI + k * Math.PI / 8, x = 16 + 12 * Math.cos(a), y = 14 + 10 * Math.sin(a); s += line(16, 14, x, y, '#f4eef4', 1.2, ' opacity=".9"') + circle(x, y, 1.4, '#ffffff', ' opacity=".9"'); }
  return svg(32, 32, s);
}
function pLeaf() {
  const d = 'M16 3 L19 10 L26 8 L23 15 L29 18 L22 21 L23 27 L16 24 L9 27 L10 21 L3 18 L9 15 L6 8 L13 10 Z';
  return svg(32, 32, pth(d, '#e07a34', stroke('#8a3e1a', 1.8)) + pth('M16 3 L19 10 L26 8 L23 15 L29 18 L22 21 L23 27 L16 24 Z', '#c45e28', ' opacity=".6"') + line(16, 9, 16, 30, '#8a3e1a', 1.6) + line(16, 18, 10, 13, '#a04a20', 1.2) + line(16, 18, 22, 13, '#a04a20', 1.2));
}
function pFirefly() {
  const defs = radial('r', [[0, '#fff2a0', 0.95], [0.35, '#ffd23f', 0.5], [1, '#ffd23f', 0]]);
  return svg(32, 32, circle(16, 17, 15, 'url(#r)') + ell(12, 11, 5, 3.2, '#e8f4ff', ' opacity=".75" transform="rotate(-25 12 11)"') + ell(20, 11, 5, 3.2, '#e8f4ff', ' opacity=".75" transform="rotate(25 20 11)"') + circle(16, 17, 4, '#fff6c0') + circle(16, 13.5, 2.6, '#5a4a4a'), defs);
}
function pTwinkle() { return svg(32, 32, `<defs>${blur('b', 2)}</defs>` + circle(16, 16, 7, '#fff2c0', ' opacity=".5" filter="url(#b)"') + pth(star4(16, 16, 14, 3), '#fff4cc') + pth(star4(16, 16, 7, 2), '#ffffff')); }
function pMist() { return svg(32, 32, `<defs>${blur('b', 3)}</defs>` + ell(16, 17, 12, 6, '#b8c8ee', ' opacity=".55" filter="url(#b)"') + ell(12, 15, 6, 4, '#d0dcf6', ' opacity=".5" filter="url(#b)"')); }
function pMote() { const defs = radial('r', [[0, '#ffe2b0', 0.9], [0.3, '#ffc07a', 0.45], [1, '#ffb070', 0]]); return svg(32, 32, circle(16, 16, 14, 'url(#r)') + circle(16, 16, 2.6, '#fff0d8'), defs); }
function pGlow() { const defs = radial('r', [[0, '#ffffff', 0.9], [0.3, '#fff6e0', 0.45], [1, '#fff6e0', 0]]); return svg(64, 64, circle(32, 32, 32, 'url(#r)'), defs); }
function pChip(z) {
  let s;
  if (z === 'orchard') s = pth('M3 14 L18 5 L21 9 L7 19 Z', '#d08e50', stroke('#7a4626', 2)) + line(7, 14, 17, 8, '#e8ad72', 1.5);
  else if (z === 'meadow') s = pth('M12 3 C19 6 20 15 12 21 C5 15 5 6 12 3 Z', '#e2525c', stroke('#8a2a34', 2)) + pth('M12 3 C15 8 15 15 12 21 C18 15 19 6 12 3 Z', '#c43a48', ' opacity=".6"');
  else if (z === 'patch') s = pth('M4 9 Q12 2 20 9 L17 19 Q12 21 7 19 Z', '#ec8530', stroke('#8a4418', 2)) + line(12, 6, 12, 19, '#c0641e', 1.5) + ell(9, 9, 2, 1.5, '#ffb878', ' opacity=".8"');
  else s = lilyPad(12, 13, 9, 7, -60, '#5cb058', '#24583a');
  return svg(24, 24, s);
}

// ================= write =================
const SKY = { orchard: skyOrchard, meadow: skyMeadow, patch: skyPatch, pond: skyPond };
const FAR = { orchard: farOrchard, meadow: farMeadow, patch: farPatch, pond: farPond };
const NEAR = { orchard: nearOrchard, meadow: nearMeadow, patch: nearPatch, pond: nearPond };
const BRICK = { orchard: brickOrchard, meadow: brickMeadow, patch: brickPatch, pond: brickPond };
for (const z of ZONES) {
  write(`levels/${z}/sky.svg`, SKY[z]());
  write(`levels/${z}/far.svg`, FAR[z]());
  write(`levels/${z}/near.svg`, NEAR[z]());
  write(`bricks/${z}.svg`, BRICK[z]('block'));
  write(`bricks/${z}_tough.svg`, BRICK[z]('tough'));
  write(`bricks/${z}_crack.svg`, BRICK[z]('crack'));
  write(`particles/chip_${z}.svg`, pChip(z));
}
write('bricks/gem.svg', brickGem());
write('bricks/magnet.svg', brickMagnet());
const PARTS = { petal: pPetal, seed: pSeed, leaf: pLeaf, firefly: pFirefly, twinkle: pTwinkle, mist: pMist, mote: pMote, glow: pGlow };
for (const [k, fn] of Object.entries(PARTS)) write(`particles/${k}.svg`, fn());
const palOut = {}; for (const z of ZONES) palOut[z] = { ...PAL[z] };
write('levels/palette.json', JSON.stringify(palOut, null, 2) + '\n');

// remove the obsolete city-fork assets (never the character artist's files)
const OBSOLETE = ['levels/cloud', 'levels/spires', 'levels/gardens', 'levels/lanes', 'particles/shooting.svg', 'particles/ember.svg'];
for (const old of ['cloud', 'spires', 'gardens', 'lanes']) OBSOLETE.push(`bricks/${old}.svg`, `bricks/${old}_tough.svg`, `bricks/${old}_crack.svg`, `particles/chip_${old}.svg`);
for (const rel of OBSOLETE) { const p = path.join(OUT, rel); if (fs.existsSync(p)) fs.rmSync(p, { recursive: true, force: true }); }

// guard: nothing forbidden in the output
for (const rel of written) {
  const s = fs.readFileSync(path.join(OUT, rel), 'utf8');
  if (/<text|<script|<image|href=|@import|font-family/i.test(s)) throw new Error('forbidden content in ' + rel);
}
console.log(`wrote ${written.length} files into ${path.relative(process.cwd(), OUT) || '.'}`);
