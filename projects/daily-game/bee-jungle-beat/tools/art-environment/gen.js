// Zuzu's Treehouse Beat: environment art generator (4 jungle-treehouse floors + shared props + particles).
// Writes original, hand-authored SVGs (seeded, deterministic). No <text>, fonts, scripts or external refs.
// Usage: node gen.js [assetsDir]
// Contract: docs/DESIGN.md §3, §4.2, §4.3.
//  - levels/<floor>/wallpaper.svg 256x256 opaque, seamless in x AND y (all periods divide 256; every motif that
//    crosses an edge is re-emitted at ±256 on the opposite side via wrap()).
//  - levels/<floor>/window.svg    320x260 round-topped opening onto the jungle; opaque inside the arch, transparent outside.
//  - levels/<floor>/floor.svg     512x192 opaque deck, seamless in x (all joints / grain wrap mod 512), top edge y=0.
//  - room/branch.svg 240x90 (top surface y=30 for x 0..200; the slice x 0..64 tiles in x, so the renderer may extend it
//    to the left), room/vine.svg 64x256 (tiles in y), room/lift.svg 120x60 (rope tops (16,2) and (104,2)),
//    room/decor_0..5.svg 160x160 (base y≈150), room/lantern.svg 96x96.
//  - particles/*.svg 32x32 centred.
// Floors: roots (warm bark, morning) · vines (sage reed mats) · rain (bluish wet teak) · moon (deep indigo, night).
const fs = require('fs');
const path = require('path');
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../game/assets/default'));
const f = n => (Math.round(n * 10) / 10).toString();

// ---------- helpers ----------
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const svg = (w, h, body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const toHex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = hex(a), B = hex(b); return toHex(A.map((v, i) => v + (B[i] - v) * t)); };
const dark = (c, t = 0.45) => mix(c, '#2a1a22', t);   // outline / shade: a dark tone of the fill, never black
const lite = (c, t = 0.35) => mix(c, '#ffffff', t);
const OL = (c, w = 3) => ` stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
const circ = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${extra}/>`;
const ell = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${extra}/>`;
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}"${extra}/>`;
const pth = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const stk = (d, col, w, extra = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const stops = s => s.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a !== undefined ? ` stop-opacity="${a}"` : ''}/>`).join('');
const rad = (id, s, extra = '') => `<radialGradient id="${id}"${extra}>${stops(s)}</radialGradient>`;
const lin = (id, s, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops(s)}</linearGradient>`;
const star5 = (cx, cy, R, r, rot = -90) => { let d = ''; for (let i = 0; i < 10; i++) { const a = (rot + i * 36) * Math.PI / 180, q = i % 2 ? r : R; d += (i ? 'L' : 'M') + f(cx + Math.cos(a) * q) + ' ' + f(cy + Math.sin(a) * q); } return d + 'Z'; };
const twinkle = (cx, cy, R, r) => { // 4-point concave sparkle
  const p = (a, q) => [cx + Math.cos(a) * q, cy + Math.sin(a) * q]; let d = '';
  for (let i = 0; i < 4; i++) { const a = -Math.PI / 2 + i * Math.PI / 2, [x, y] = p(a, R), [mx, my] = p(a + Math.PI / 4, r); const [nx, ny] = p(a + Math.PI / 2, R); d += (i ? 'L' : 'M') + f(x) + ' ' + f(y) + `Q${f(cx + (mx - cx) * 0.4)} ${f(cy + (my - cy) * 0.4)} ${f(nx)} ${f(ny)}`; }
  return d + 'Z';
};
// emit fn(x, y) for each wrapped copy (radius rr) that touches the tile
function wrap(x, y, rr, fn, W, H, wrapX = true, wrapY = true) {
  let o = '';
  for (const dx of (wrapX ? [-W, 0, W] : [0])) for (const dy of (wrapY ? [-H, 0, H] : [0])) {
    const X = x + dx, Y = y + dy;
    if (X + rr < 0 || X - rr > W || Y + rr < 0 || Y - rr > H) continue;
    o += fn(X, Y);
  }
  return o;
}
// periodic wavy line across [0, W] at height y: amplitude a, k whole waves over W (so it wraps in x)
const waveX = (y, a, k, ph, W, step = 8) => { let d = `M0 ${f(y + a * Math.sin(ph))}`; for (let x = step; x <= W; x += step) d += `L${x} ${f(y + a * Math.sin(ph + x / W * 6.2832 * k))}`; return d; };
const waveY = (x, a, k, ph, H, step = 8) => { let d = `M${f(x + a * Math.sin(ph))} 0`; for (let y = step; y <= H; y += step) d += `L${f(x + a * Math.sin(ph + y / H * 6.2832 * k))} ${y}`; return d; };
// a leaf shape pointing along angle a (deg), base at (x,y)
const leafD = (x, y, a, L, w) => { const r = a * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); const P = (u, v) => f(x + u * c - v * s) + ' ' + f(y + u * s + v * c); return `M${P(0, 0)}Q${P(L * 0.45, -w)} ${P(L, 0)}Q${P(L * 0.45, w)} ${P(0, 0)}Z`; };
const leaf = (x, y, a, L, w, col, ow = 2) => pth(leafD(x, y, a, L, w), col, OL(dark(col, 0.4), ow)) + stk((() => { const r = a * Math.PI / 180; return `M${f(x)} ${f(y)}L${f(x + Math.cos(r) * L * 0.8)} ${f(y + Math.sin(r) * L * 0.8)}`; })(), dark(col, 0.2), Math.max(0.8, ow * 0.45));
// fern frond along a quadratic bezier P0 -> C -> P1 with paired leaflets (shrinking to the tip)
function frond(x0, y0, cx, cy, x1, y1, n, len, col, ow = 2, fill2) {
  const B = t => [(1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * x1, (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t * t * y1];
  const D = t => [2 * (1 - t) * (cx - x0) + 2 * t * (x1 - cx), 2 * (1 - t) * (cy - y0) + 2 * t * (y1 - cy)];
  let o = '';
  for (let i = 1; i <= n; i++) {
    const t = i / (n + 1), [px, py] = B(t), [dx, dy] = D(t), a = Math.atan2(dy, dx) * 180 / Math.PI, L = len * (1 - t * 0.75);
    o += pth(leafD(px, py, a - 62, L, L * 0.28), i % 2 ? col : (fill2 || col), ow ? OL(dark(col, 0.38), ow) : '');
    o += pth(leafD(px, py, a + 62, L, L * 0.28), i % 2 ? (fill2 || col) : col, ow ? OL(dark(col, 0.38), ow) : '');
  }
  o += stk(`M${f(x0)} ${f(y0)}Q${f(cx)} ${f(cy)} ${f(x1)} ${f(y1)}`, dark(col, 0.35), Math.max(1, ow * 1.3));
  return o;
}
// a big rounded jungle leaf (heart-ish) from base (x,y) along angle a, length L
const bigLeafD = (x, y, a, L, w) => { const r = a * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); const P = (u, v) => f(x + u * c - v * s) + ' ' + f(y + u * s + v * c); return `M${P(0, 0)}C${P(L * 0.05, -w * 1.2)} ${P(L * 0.75, -w * 1.05)} ${P(L, 0)}C${P(L * 0.75, w * 1.05)} ${P(L * 0.05, w * 1.2)} ${P(0, 0)}Z`; };
function bigLeaf(x, y, a, L, w, col, ow = 2.5) {
  const r = a * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); const P = (u, v) => [x + u * c - v * s, y + u * s + v * c];
  let o = pth(bigLeafD(x, y, a, L, w), col, OL(dark(col, 0.4), ow));
  o += pth(bigLeafD(x, y, a, L * 0.98, w * 0.55).replace(/^M/, 'M'), lite(col, 0.12), ' opacity=".55"');
  const [ex, ey] = P(L * 0.92, 0); o += stk(`M${f(x)} ${f(y)}L${f(ex)} ${f(ey)}`, dark(col, 0.22), Math.max(1, ow * 0.5));
  for (const u of [0.3, 0.5, 0.7]) for (const v of [-1, 1]) { const [ax, ay] = P(L * u, 0), [bx, by] = P(L * (u + 0.14), v * w * 0.62); o += stk(`M${f(ax)} ${f(ay)}L${f(bx)} ${f(by)}`, dark(col, 0.18), Math.max(0.7, ow * 0.3), ' opacity=".8"'); }
  return o;
}
const blob = (x, y, r, c, ow = 2) => circ(x, y, r, c, ow ? OL(dark(c, 0.15), ow) : '');
const write = (rel, s) => { const p = path.join(OUT, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };

// =====================================================================================
// PALETTES (per floor). Walls: low contrast, never yellow/gold; no big pure greens.
// =====================================================================================
const PAL = {
  roots: { // warm rosy bark planks, morning
    gap: '#a88a7a', planks: ['#c2a594', '#bfa190', '#c6a998', '#bc9e8d'],
    deck: '#9a7158', frame: '#8f6347', leafC: '#78a85a',
    sky: [['0', '#a6d3ea'], ['0.55', '#d9ece6'], ['1', '#f8e3cf']],
  },
  vines: { // woven reed mats, soft sage-tan
    gap: '#b3b290', strand: ['#c3c2a0', '#c0bf9c', '#c6c5a3'],
    deck: '#8d7b62', frame: '#86664b', leafC: '#6fa55a',
    sky: [['0', '#eaf2dc'], ['0.55', '#cfe3bf'], ['1', '#a9c99a']],
  },
  rain: { // rain-darkened teak, bluish
    gap: '#646a7a', planks: ['#878c9a', '#828797', '#8c909d'],
    deck: '#6c6a74', frame: '#6c5649', leafC: '#5f9a6c',
    sky: [['0', '#a9b8b8'], ['0.6', '#c2cec6'], ['1', '#a2b6a6']],
  },
  moon: { // deep indigo planks with tiny star knots, night
    gap: '#2b2b50', planks: ['#3b3c6b', '#3f4072', '#393a66', '#3d3e6e'], star: '#e9e6ff',
    deck: '#43457a', frame: '#74607e', leafC: '#3f6a5e',
    sky: [['0', '#151b42'], ['0.6', '#26306a'], ['1', '#3a4682']],
  },
};
const FLOORS = Object.keys(PAL);

// =====================================================================================
// WALLPAPER 256x256 (seamless x & y)
// =====================================================================================
const S = 256;
function wallRoots() { // horizontal bark planks: 8 rows of 32, staggered butt joints, soft periodic grain, a few knots
  const P = PAL.roots, r = rng(11);
  let o = rect(0, 0, S, S, P.gap);
  for (let j = 0; j < 8; j++) {
    const y = j * 32, c = P.planks[j % 4];
    o += rect(0, y + 1.5, S, 29, c) + rect(0, y + 2.5, S, 2, lite(c, 0.12), ' opacity=".8"') + rect(0, y + 26.5, S, 3.5, dark(c, 0.06));
    for (let g = 0; g < 3; g++) o += stk(waveX(y + 8 + g * 7 + r() * 2, 1.2 + r() * 1.4, 1 + Math.floor(r() * 2), r() * 6.28, S), dark(c, 0.1), 1, ' opacity=".55"');
    const j0 = (j * 83 + 30) % S, j1 = (j0 + 112 + Math.floor(r() * 40)) % S; // two butt joints per row (wrapped)
    for (const jx of [j0, j1]) o += wrap(jx, y + 16, 4, X => rect(X - 1, y + 1.5, 2, 29, P.gap) + rect(X + 1, y + 2, 1.2, 28, lite(c, 0.1)) + circ(X - 6, y + 16, 1.3, dark(c, 0.16)) + circ(X + 6, y + 16, 1.3, dark(c, 0.16)), S, S, true, false);
  }
  for (const [x, y] of [[70, 47], [196, 142], [120, 210]]) { const c = P.planks[Math.floor(y / 32) % 4]; o += wrap(x, y, 9, (X, Y) => ell(X, Y, 7, 4, dark(c, 0.07), OL(dark(c, 0.16), 1.2)) + ell(X, Y, 2.6, 1.4, dark(c, 0.18)), S, S); }
  return svg(S, S, o);
}
function wallVines() { // basket-woven reed mat: 32px cells, 3 reeds each, direction alternates (8x8 parity wraps)
  const P = PAL.vines;
  let o = rect(0, 0, S, S, P.gap);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    const x = i * 32, y = j * 32, hor = (i + j) % 2 === 0;
    for (let s = 0; s < 3; s++) {
      const c = P.strand[(s + i + j) % 3];
      if (hor) { const yy = y + 1 + s * 10.3; o += rect(x + 0.5, yy, 31, 9.4, c, ' rx="4"') + rect(x + 3, yy + 1.6, 26, 1.4, lite(c, 0.1), ' rx="0.7"') + rect(x + 2, yy + 7, 28, 1.4, dark(c, 0.035), ' rx="0.7"'); }
      else { const xx = x + 1 + s * 10.3; o += rect(xx, y + 0.5, 9.4, 31, c, ' rx="4"') + rect(xx + 1.6, y + 3, 1.4, 26, lite(c, 0.1), ' rx="0.7"') + rect(xx + 7, y + 2, 1.4, 28, dark(c, 0.035), ' rx="0.7"'); }
    }
  }
  return svg(S, S, o);
}
function wallRain() { // vertical bluish teak planks (32 wide), soft damp streaks (periodic gradients), a few water beads
  const P = PAL.rain, r = rng(37);
  let defs = lin('damp', [['0', '#4c5468', 0], ['0.35', '#4c5468', 0.22], ['0.6', '#4c5468', 0.06], ['1', '#4c5468', 0]]) + lin('damp2', [['0', '#4c5468', 0.12], ['0.5', '#4c5468', 0], ['1', '#4c5468', 0.12]]);
  let o = rect(0, 0, S, S, P.gap);
  for (let k = 0; k < 8; k++) {
    const x = k * 32, c = P.planks[k % 3];
    o += rect(x + 1.5, 0, 29, S, c) + rect(x + 3, 0, 2, S, lite(c, 0.1)) + rect(x + 26, 0, 3, S, dark(c, 0.07));
    for (let g = 0; g < 2; g++) o += stk(waveY(x + 10 + g * 9 + r() * 3, 1.2, 1 + g, r() * 6.28, S), dark(c, 0.1), 1, ' opacity=".55"');
    if (k % 3 !== 1) o += rect(x + 6 + r() * 8, 0, 8 + r() * 6, S, k % 2 ? 'url(#damp)' : 'url(#damp2)', ' rx="4"');
    const jy = (k * 97 + 40) % 224 + 16;
    o += wrap(x, jy, 8, (X, Y) => rect(X + 1.5, Y, 29, 2, P.gap) + circ(X + 9, Y - 5, 1.4, dark(c, 0.25)) + circ(X + 23, Y - 5, 1.4, dark(c, 0.25)) + circ(X + 9, Y + 7, 1.4, dark(c, 0.25)) + circ(X + 23, Y + 7, 1.4, dark(c, 0.25)), S, S, false, true);
  }
  for (let i = 0; i < 9; i++) { const x = r() * S, y = r() * S; o += wrap(x, y, 4, (X, Y) => ell(X, Y, 1.7, 2.3, '#b9c6dc', ' opacity=".7"') + circ(X - 0.5, Y - 0.8, 0.6, '#eef4ff'), S, S); }
  return svg(S, S, o, defs);
}
function wallMoon() { // horizontal deep-indigo planks with tiny star-shaped knots
  const P = PAL.moon, r = rng(53);
  let o = rect(0, 0, S, S, P.gap);
  for (let j = 0; j < 8; j++) {
    const y = j * 32, c = P.planks[j % 4];
    o += rect(0, y + 1.5, S, 29, c) + rect(0, y + 2.5, S, 1.8, lite(c, 0.07)) + rect(0, y + 26.5, S, 3.5, dark(c, 0.12));
    for (let g = 0; g < 2; g++) o += stk(waveX(y + 10 + g * 9 + r() * 2, 1.4, 1 + g, r() * 6.28, S), dark(c, 0.16), 1, ' opacity=".6"');
    const jx = (j * 101 + 60) % S;
    o += wrap(jx, y + 16, 4, X => rect(X - 1, y + 1.5, 2, 29, P.gap) + circ(X - 6, y + 9, 1.3, dark(c, 0.3)) + circ(X - 6, y + 23, 1.3, dark(c, 0.3)) + circ(X + 6, y + 9, 1.3, dark(c, 0.3)) + circ(X + 6, y + 23, 1.3, dark(c, 0.3)), S, S, true, false);
  }
  // star knots: a little ring knot with a soft 4-point star in it, plus pin-prick dots
  const knots = [[40, 49], [150, 20], [222, 113], [96, 145], [180, 207], [20, 238], [118, 80]];
  for (const [x, y] of knots) o += wrap(x, y, 8, (X, Y) => ell(X, Y, 5.5, 3.6, '#34355e', OL('#2f3056', 1)) + pth(twinkle(X, Y, 3.6, 1), P.star, ' opacity=".6"'), S, S);
  for (let i = 0; i < 22; i++) { const x = r() * S, y = r() * S, rr = 0.5 + r() * 0.6, a = f(0.25 + r() * 0.3); o += wrap(x, y, 2, (X, Y) => circ(X, Y, rr, P.star, ` opacity="${a}"`), S, S); }
  return svg(S, S, o);
}
const WALL = { roots: wallRoots, vines: wallVines, rain: wallRain, moon: wallMoon };

// =====================================================================================
// WINDOW 320x260: round-topped opening onto the jungle (transparent outside the frame)
// =====================================================================================
const AX0 = 40, AX1 = 280, ACY = 140, AR = 120, ABOT = 244; // inner arch (top of opening y = 20)
const archD = pad => `M${AX0 - pad} ${ABOT + Math.min(pad, 4)}V${ACY}A${AR + pad} ${AR + pad} 0 0 1 ${AX1 + pad} ${ACY}V${ABOT + Math.min(pad, 4)}Z`;
const archOpen = pad => `M${AX0 - pad} ${ABOT}V${ACY}A${AR + pad} ${AR + pad} 0 0 1 ${AX1 + pad} ${ACY}V${ABOT}`;

function viewRoots() { // morning: giant buttress-root tree, ferns, sunbeams
  const d = rad('sun', [['0', '#fff8e4', 0.95], ['0.4', '#fff2d8', 0.5], ['1', '#fff2d8', 0]]) + lin('beam', [['0', '#fffaf0', 0.55], ['1', '#fffaf0', 0]]);
  let o = rect(0, 0, 320, 260, 'url(#sky)');
  o += circ(238, 62, 70, 'url(#sun)') + circ(238, 62, 17, '#fff6e2', OL('#f3d9b4', 2));
  // far misty canopy
  for (const [x, y, r] of [[40, 128, 30], [84, 116, 32], [130, 124, 26], [258, 120, 30], [300, 130, 28], [210, 132, 24]]) o += blob(x, y, r, '#bcd8cc', 0);
  o += rect(30, 128, 270, 60, '#bcd8cc');
  for (const [x, y, r] of [[30, 158, 32], [76, 150, 28], [262, 152, 30], [306, 160, 28]]) o += blob(x, y, r, '#a6c9ad', 0);
  o += rect(30, 160, 270, 40, '#a6c9ad');
  // giant tree trunk with buttress roots
  const tr = '#8f6d5a', trO = dark(tr, 0.4);
  o += pth('M140 10H190Q186 80 190 150Q196 188 236 214Q260 228 290 232V260H30V236Q72 230 100 214Q132 190 138 150Q144 80 140 10Z', tr, OL(trO, 2.5));
  o += pth('M172 10H190Q186 80 190 150Q196 188 236 214Q260 228 290 232V244Q246 238 214 222Q178 200 176 150Q172 80 172 10Z', dark(tr, 0.12), ' opacity=".8"');
  o += stk('M152 20Q150 90 152 160', lite(tr, 0.2), 3, ' opacity=".7"') + stk('M162 40Q160 100 164 170', dark(tr, 0.2), 2) + stk('M150 180Q130 210 96 228', dark(tr, 0.22), 2) + stk('M180 182Q206 212 246 230', dark(tr, 0.22), 2);
  o += ell(158, 96, 6, 9, dark(tr, 0.15), OL(dark(tr, 0.3), 1.5));
  // ground + ferns
  o += pth('M30 236Q100 226 160 240T290 236V260H30Z', '#86b072', OL('#6c9659', 2));
  o += frond(52, 258, 48, 214, 82, 196, 7, 16, '#6fa35a', 1.4, '#7bae64') + frond(60, 258, 96, 228, 120, 222, 6, 13, '#78ab60', 1.4);
  o += frond(270, 258, 272, 214, 240, 198, 7, 16, '#6fa35a', 1.4, '#7bae64') + frond(262, 258, 228, 230, 206, 226, 6, 13, '#78ab60', 1.4);
  // sunbeams through the canopy
  o += pth('M216 20L250 20L150 250L104 250Z', 'url(#beam)', ' opacity=".7"') + pth('M262 20L280 20L222 250L196 250Z', 'url(#beam)', ' opacity=".55"');
  for (const [x, y] of [[120, 150], [206, 120], [96, 96]]) o += circ(x, y, 1.8, '#fff6dc', ' opacity=".9"');
  return { d, o };
}
function viewVines() { // mid-canopy: far waterfall, hanging vines, orchids
  const d = rad('mist', [['0', '#ffffff', 0.7], ['1', '#ffffff', 0]]);
  let o = rect(0, 0, 320, 260, 'url(#sky)');
  // far cliff + waterfall (muted, atmospheric)
  o += pth('M70 260V90Q80 70 104 66Q128 64 140 80L150 260Z', '#a9c2a4', OL('#91ad8d', 2));
  o += pth('M106 68Q116 66 124 70L128 214H104Z', '#eef6f6', OL('#c9dcdc', 1.5));
  for (const x of [109, 115, 121]) o += stk(`M${x} 74V206`, '#d6e7ea', 1.4, ' opacity=".9"');
  o += circ(116, 214, 22, 'url(#mist)') + blob(104, 214, 9, '#f4f9f8', 0) + blob(120, 210, 11, '#f4f9f8', 0) + blob(132, 216, 8, '#f4f9f8', 0);
  // mid canopy blobs
  for (const [x, y, r] of [[200, 120, 34], [250, 104, 30], [292, 126, 32], [40, 168, 32]]) o += blob(x, y, r, '#a9cb93');
  for (const [x, y, r] of [[30, 222, 40], [96, 238, 36], [170, 228, 42], [238, 220, 40], [296, 232, 34]]) o += blob(x, y, r, '#8fbb7c');
  // a mossy branch crossing low
  o += pth('M30 196Q120 184 200 192Q250 196 290 188V200Q250 208 200 204Q120 196 30 208Z', '#8b6d58', OL('#6a5142', 2));
  o += stk('M40 196Q120 186 200 193', '#9cc184', 2.5);
  // hanging vines from the top, leaves + orchids
  const vc = '#6fa55a';
  for (const [x0, len, sw] of [[176, 150, 10], [214, 110, 8], [262, 172, 12], [64, 100, 8]]) {
    o += stk(`M${x0} 10Q${x0 + sw} ${10 + len / 2} ${x0 - 2} ${10 + len}`, dark(vc, 0.3), 2.2);
    for (let k = 1; k <= Math.floor(len / 24); k++) { const t = k * 24 / len, x = x0 + sw * 2 * t * (1 - t) - 2 * t * t, y = 10 + len * t; o += leaf(x, y, k % 2 ? 40 : 140, 11, 4, k % 2 ? vc : '#7cb366', 1.4); }
  }
  const orchid = (x, y, c) => { let g = ''; for (let i = 0; i < 5; i++) { const a = -90 + i * 72; g += pth(leafD(x, y, a, 8, 4), c, OL(dark(c, 0.35), 1.2)); } return g + circ(x, y, 2.2, '#fff0f6') + circ(x, y + 1, 1, '#f2a65a'); };
  o += orchid(184, 70, '#e7a6cf') + orchid(190, 88, '#d8a3e6') + orchid(268, 120, '#e7a6cf') + orchid(70, 60, '#d8a3e6') + orchid(140, 186, '#f2b5c9');
  return { d, o };
}
function viewRain() { // canopy in soft rain: grey-green sky, faint rainbow, big dripping leaves
  const d = '';
  let o = rect(0, 0, 320, 260, 'url(#sky)');
  // faint rainbow
  const bands = ['#f1a7a7', '#f4c99a', '#eee6a6', '#a9d8ae', '#a8c4e8', '#c6aee0'];
  bands.forEach((c, i) => { o += stk(`M60 ${200} A${110 - i * 5} ${110 - i * 5} 0 0 1 ${280 - i * 10} 200`, c, 5, ' opacity=".35"'); });
  // far canopy, grey-green
  for (const [x, y, r] of [[40, 150, 34], [100, 140, 30], [170, 150, 34], [240, 140, 32], [296, 152, 30]]) o += blob(x, y, r, '#a7bdb0', 0);
  o += rect(30, 150, 270, 60, '#a7bdb0');
  for (const [x, y, r] of [[60, 196, 36], [150, 200, 40], [250, 196, 38]]) o += blob(x, y, r, '#8fac9b', 0);
  o += rect(30, 200, 270, 60, '#8fac9b');
  // rain streaks (soft, slanted)
  const r = rng(91);
  for (let i = 0; i < 46; i++) { const x = 30 + r() * 270, y = 20 + r() * 220, L = 10 + r() * 8; o += stk(`M${f(x)} ${f(y)}l${f(-L * 0.25)} ${f(L)}`, '#f2f6fa', 1.3, ' opacity=".55"'); }
  // big leaves from the sides, drips hanging off their tips
  const lc = '#6aa279';
  o += bigLeaf(28, 64, 28, 62, 20, lc) + bigLeaf(28, 170, -12, 54, 18, '#5f9a6c') + bigLeaf(292, 96, 152, 60, 20, '#5f9a6c') + bigLeaf(292, 200, 196, 50, 16, lc);
  const drip = (x, y) => pth(`M${x} ${y}q3 6 3 8a3 3 0 0 1 -6 0q0 -2 3 -8z`, '#dbe9f6', OL('#9fb6d0', 1));
  for (const [x, y] of [[83, 94], [81, 162], [237, 124], [243, 214], [83, 106]]) o += drip(x, y);
  // a few rings on a puddle-y leaf at the bottom
  
  return { d, o };
}
function viewMoon() { // night canopy, big friendly full moon, stars, fireflies
  const d = rad('mg', [['0', '#fff8e6', 0.55], ['0.5', '#e9e6ff', 0.18], ['1', '#e9e6ff', 0]]) + rad('fg', [['0', '#eaff9a', 0.8], ['1', '#eaff9a', 0]]);
  let o = rect(0, 0, 320, 260, 'url(#sky)');
  const r = rng(77);
  for (let i = 0; i < 36; i++) { const x = 44 + r() * 232, y = 24 + r() * 150; if (Math.hypot(x - 168, y - 96) < 66) continue; o += i % 6 ? circ(x, y, 0.7 + r() * 1.1, '#eef0ff', ` opacity="${f(0.55 + r() * 0.45)}"`) : pth(twinkle(x, y, 4.4, 1.2), '#fbf6e0'); }
  // big friendly moon (cream, NOT gold) with a sleepy smile
  o += circ(168, 96, 92, 'url(#mg)');
  const mc = '#f6f1e2';
  o += circ(168, 96, 46, mc, OL('#cfc6b4', 2.5)) + circ(184, 78, 9, '#ebe3cf', ' opacity=".9"') + circ(146, 120, 6, '#ebe3cf', ' opacity=".9"') + circ(192, 116, 4.5, '#ebe3cf', ' opacity=".9"');
  o += stk('M146 96Q152 102 158 96', '#8a7c88', 2.6) + stk('M178 96Q184 102 190 96', '#8a7c88', 2.6) + stk('M160 112Q168 118 176 112', '#8a7c88', 2.4);
  o += ell(144, 106, 5, 3, '#f2b8c2', ' opacity=".7"') + ell(192, 106, 5, 3, '#f2b8c2', ' opacity=".7"');
  o += stk('M138 70Q150 56 168 54', '#ffffff', 3, ' opacity=".7"');
  // night canopy silhouettes (deep blue-green)
  for (const [x, y, rr] of [[30, 196, 36], [90, 206, 32], [150, 214, 30], [214, 204, 34], [280, 196, 38]]) o += blob(x, y, rr, '#2d4a5a', 0);
  o += rect(30, 206, 270, 60, '#2d4a5a');
  for (const [x, y, rr] of [[54, 236, 32], [130, 244, 30], [222, 240, 32], [300, 232, 28]]) o += blob(x, y, rr, '#24405a', 0);
  o += frond(36, 262, 40, 222, 66, 200, 6, 14, '#3a5e62', 1.2) + frond(286, 262, 284, 226, 258, 206, 6, 14, '#3a5e62', 1.2);
  for (const [x, y] of [[84, 196], [120, 224], [204, 216], [248, 190], [270, 236], [60, 220]]) o += circ(x, y, 7, 'url(#fg)') + circ(x, y, 1.8, '#f6ffc4');
  return { d, o };
}
const VIEW = { roots: viewRoots, vines: viewVines, rain: viewRain, moon: viewMoon };

function frameWood(c, leafC, fl) { // carved wood band around the arch with a groove, notch dots and leaf sprigs
  const cO = dark(c, 0.42);
  let o = pth(archD(18) + ' ' + archD(0), c, ` fill-rule="evenodd"${OL(cO, 3)}`);
  o += stk(archOpen(13), lite(c, 0.22), 2.5, ' opacity=".8"') + stk(archOpen(7), dark(c, 0.22), 2);
  for (let i = 1; i < 16; i++) { // carved notch dots along the groove
    const a = Math.PI + i * Math.PI / 16, x = 160 + Math.cos(a) * (AR + 10), y = ACY + Math.sin(a) * (AR + 10);
    o += circ(x, y, 1.6, dark(c, 0.28));
  }
  for (const y of [170, 200, 230]) for (const x of [AX0 - 9, AX1 + 9]) o += circ(x, y, 1.6, dark(c, 0.28));
  // carved leaf medallion at the crown
  o += pth(leafD(160, 14, -150, 18, 6), lite(c, 0.1), OL(cO, 2)) + pth(leafD(160, 14, -30, 18, 6), lite(c, 0.1), OL(cO, 2)) + circ(160, 14, 4, lite(c, 0.2), OL(cO, 2));
  // sill
  const sc = dark(c, 0.05);
  o += rect(10, 238, 300, 14, sc, ` rx="5"${OL(dark(sc, 0.42), 3)}`) + rect(16, 241, 288, 3, lite(sc, 0.3), ' rx="1.5"') + rect(14, 251, 292, 4, dark(sc, 0.4), ' rx="2" opacity=".35"');
  // leafy sprigs: upper-left climbing vine, right corner cluster, sill corners
  const vc = leafC;
  o += stk('M22 236Q12 150 46 84Q74 40 120 18', dark(vc, 0.3), 3);
  for (const [x, y, a] of [[20, 206, 200], [16, 176, 160], [22, 144, 210], [32, 112, 150], [46, 84, 230], [66, 56, 170], [92, 34, 250], [116, 20, 200], [26, 160, 20], [42, 96, 10], [80, 44, 320]]) o += leaf(x, y, a, 16, 6, vc);
  o += stk('M266 40Q292 64 302 104Q306 126 300 146', dark(vc, 0.3), 2.5);
  for (const [x, y, a] of [[278, 52, 300], [294, 82, 20], [302, 114, 340], [300, 140, 60]]) o += leaf(x, y, a, 13, 5, vc);
  o += leaf(300, 240, -30, 18, 7, vc) + leaf(300, 240, -80, 15, 6, lite(vc, 0.1)) + leaf(20, 242, 200, 16, 6, vc);
  if (fl === 'roots') o += circ(36, 128, 3, '#ffd7e2', OL('#d79aae', 1.2)) + circ(70, 50, 3, '#ffffff', OL('#d0c4b8', 1.2));
  if (fl === 'vines') o += circ(28, 184, 3.2, '#e7a6cf', OL('#b77aa0', 1.2)) + circ(60, 62, 3.2, '#d8a3e6', OL('#a77ab8', 1.2));
  if (fl === 'rain') for (const [x, y] of [[29, 172], [52, 92], [306, 96]]) o += ell(x, y + 5, 1.6, 2.2, '#dbe9f6', OL('#9fb6d0', 0.8));
  return o;
}
function windowSvg(fl) {
  const P = PAL[fl]; const v = VIEW[fl]();
  const defs = lin('sky', P.sky) + v.d + `<clipPath id="op"><path d="${archD(0)}"/></clipPath>`;
  let o = `<g clip-path="url(#op)">${v.o}`;
  o += stk(archD(0), dark(P.frame, 0.4), 10, ' opacity=".2"'); // inner depth shade
  if (fl === 'moon') o += rect(0, 0, 320, 260, '#1a1f48', ' opacity=".08"');
  o += `</g>`;
  o += frameWood(P.frame, P.leafC, fl);
  return svg(320, 260, o, defs);
}

// =====================================================================================
// FLOOR 512x192 (seamless x) – deck boards seen from the front/above, top edge y=0
// =====================================================================================
function deck(fl, seed) {
  const W = 512, H = 192, P = PAL[fl], r = rng(seed), rows = [20, 24, 28, 34, 40, 46];
  const gapC = dark(P.deck, 0.32);
  let o = rect(0, 0, W, H, gapC), y = 0;
  rows.forEach((h, i) => {
    const tone = mix(P.deck, dark(P.deck, 0.25), (i % 2) * 0.18 + i * 0.03);
    o += rect(0, y + 1, W, h - 2, tone) + rect(0, y + 1.5, W, Math.max(2, h * 0.1), lite(tone, 0.14), ' opacity=".9"') + rect(0, y + h * 0.78, W, h * 0.2, dark(tone, 0.07));
    for (let g = 0; g < 2; g++) o += stk(waveX(y + h * (0.38 + g * 0.28), 0.8 + r() * 1.2, 1 + Math.floor(r() * 3), r() * 6.28, W, 16), dark(tone, 0.14), 1.1, ' opacity=".6"');
    const n = 2 + (i % 2), off = (i * 157 + 40) % W;
    for (let k = 0; k < n; k++) {
      const jx = (off + k * W / n + r() * 40) % W;
      o += wrap(jx, y, 10, X => rect(X - 1.5, y + 1, 3, h - 2, gapC) + rect(X + 1.5, y + 2, 1.5, h - 4, lite(tone, 0.12)) + circ(X - 7, y + h * 0.3, 1.5, dark(tone, 0.35)) + circ(X - 7, y + h * 0.7, 1.5, dark(tone, 0.35)) + circ(X + 7, y + h * 0.3, 1.5, dark(tone, 0.35)) + circ(X + 7, y + h * 0.7, 1.5, dark(tone, 0.35)), W, H, true, false);
    }
    if (fl === 'rain') { // wet sheen + small puddles (wrapped)
      o += stk(waveX(y + h * 0.3, 0.6, 2, r() * 6, W, 16), '#dfe8f4', 1.4, ' opacity=".28"');
      if (i >= 2 && i % 2 === 0) { const px = r() * W, pw = 26 + r() * 30; o += wrap(px, y + h * 0.5, pw + 2, X => ell(X, y + h * 0.5, pw, h * 0.22, '#949fb4', ' opacity=".4"') + ell(X - pw * 0.3, y + h * 0.45, pw * 0.4, h * 0.05, '#e8eff8', ' opacity=".45"'), W, H, true, false); }
    }
    if (fl === 'moon') o += stk(waveX(y + h * 0.25, 0.5, 1, r() * 6, W, 16), '#c9ccff', 1.2, ' opacity=".18"');
    y += h;
  });
  // contact shadow where the deck meets the wall, then a light lip
  o += rect(0, 0, W, 4, dark(P.deck, 0.5)) + rect(0, 4, W, 6, dark(P.deck, 0.35), ' opacity=".35"');
  return svg(W, H, o);
}
const FLOOR = { roots: () => deck('roots', 3), vines: () => deck('vines', 17), rain: () => deck('rain', 9), moon: () => deck('moon', 29) };

// =====================================================================================
// BRANCH 240x90: thick branch from the left edge; top surface y=30 for x 0..200; slice x 0..64 tiles in x
// =====================================================================================
function branch() {
  const c = '#8a654e', cO = dark(c, 0.42), top = lite(c, 0.16);
  const body = 'M0 30H200C220 30 236 35 237 43C238 51 224 56 204 58C172 61 152 66 128 72H0Z';
  let o = pth('M0 76H128Q190 76 226 80Q190 86 128 86H0Z', '#2a1a22', ' opacity=".12"'); // soft drop shadow on the wall
  o += pth(body, c);
  o += pth('M0 56H128C152 52 172 50 204 50C220 50 232 48 236 46C236 52 224 56 204 58C172 61 152 66 128 72H0Z', dark(c, 0.14)); // underside shade
  o += rect(0, 31, 200, 5, top) + pth('M200 31C214 31 226 33 232 37L226 38C218 35 210 34 200 34Z', top) + rect(0, 32, 200, 1.4, lite(c, 0.4), ' opacity=".7"');
  // bark grain: period 64 for x 0..128 (tile slice), then free toward the tip
  for (let p = 0; p < 2; p++) {
    const x0 = p * 64;
    o += stk(`M${x0} 42Q${x0 + 16} 40 ${x0 + 32} 42T${x0 + 64} 42`, dark(c, 0.2), 1.6) + stk(`M${x0} 52Q${x0 + 20} 55 ${x0 + 34} 52T${x0 + 64} 52`, dark(c, 0.2), 1.6);
    o += stk(`M${x0 + 10} 62Q${x0 + 30} 60 ${x0 + 50} 63`, dark(c, 0.28), 1.4) + stk(`M${x0 + 40} 46Q${x0 + 48} 47 ${x0 + 56} 46`, lite(c, 0.15), 1.4);
  }
  o += stk('M128 42Q160 40 196 43Q214 44 226 42', dark(c, 0.2), 1.6) + stk('M128 52Q156 50 190 52', dark(c, 0.2), 1.6);
  o += ell(160, 47, 7, 4.5, dark(c, 0.12), OL(dark(c, 0.32), 1.6)) + ell(160, 47, 2.6, 1.6, dark(c, 0.35));
  o += stk('M0 30H200C220 30 236 35 237 43C238 51 224 56 204 58C172 61 152 66 128 72H0', cO, 3);
  // moss tuft on top near the tip (does not rise above y=30 until x>200)
  o += pth('M186 31Q194 27 204 30Q214 28 222 33L214 35Q200 32 186 34Z', '#8fb871', OL('#6c9458', 1.4));
  // twigs + leaves: one dangling under the branch, one rising off the tip
  const lc = '#76a85b';
  o += stk('M150 62Q156 74 150 84', dark(c, 0.3), 2.5) + leaf(150, 84, 120, 14, 5.5, lc, 1.6) + leaf(153, 74, 30, 13, 5, '#82b466', 1.6);
  o += stk('M222 34Q228 20 236 10', dark(c, 0.3), 2.5) + leaf(236, 10, -60, 12, 5, lc, 1.6) + leaf(229, 22, 200, 12, 5, '#82b466', 1.6) + leaf(231, 18, -10, 10, 4.5, lc, 1.6);
  o += leaf(98, 68, 100, 12, 5, '#82b466', 1.6);
  return svg(240, 90, o);
}

// =====================================================================================
// VINE 64x256 (tiles in y): wavy stem (period 256) + thin tendril (period 128), leaves wrapped in y
// =====================================================================================
function vine() {
  const H = 256, stem = '#6b8f4c', lc = ['#6fa25a', '#7aae62', '#689a55'];
  const xs = y => 32 + 8 * Math.sin(y / H * 6.2832), xt = y => 32 - 9 * Math.sin(y / 128 * 6.2832 + 1);
  let d1 = '', d2 = '';
  for (let y = -8; y <= H + 8; y += 4) { d1 += (y === -8 ? 'M' : 'L') + f(xs(y)) + ' ' + y; d2 += (y === -8 ? 'M' : 'L') + f(xt(y)) + ' ' + y; }
  let o = stk(d2, dark(stem, 0.35), 2.6) + stk(d2, lite(stem, 0.15), 1.2);
  o += stk(d1, dark(stem, 0.4), 6) + stk(d1, stem, 3.6) + stk(d1, lite(stem, 0.3), 1.2, ' opacity=".8" transform="translate(-0.8 0)"');
  for (let k = 0; k < 8; k++) {
    const y = k * 32 + 10, side = k % 2 ? 1 : -1, x = xs(y), a = side > 0 ? 25 + (k % 3) * 8 : 155 - (k % 3) * 8;
    o += wrap(x, y, 26, (X, Y) => leaf(X, Y, a, 20, 7.5, lc[k % 3], 1.8), 64, H, false, true);
  }
  for (const y of [58, 186]) o += wrap(xt(y), y, 8, (X, Y) => stk(`M${f(X)} ${f(Y)}q6 -2 6 4q0 4 -4 3`, dark(stem, 0.2), 1.3), 64, H, false, true); // curls
  return svg(64, H, o);
}

// =====================================================================================
// LIFT 120x60: woven basket platform, rope loops at x 16 and 104 (rope tops y=2)
// =====================================================================================
function lift() {
  const w = '#c09a6c', wO = dark(w, 0.45), rope = '#b58f5f', rO = '#7d6040';
  let o = '';
  for (const x of [16, 104]) o += stk(`M${x} 6V24`, rO, 4) + stk(`M${x} 6V24`, rope, 2.2) + ell(x, 6, 3, 4, 'none', OL(rO, 2.2)) + ell(x, 6, 3, 4, 'none', ` stroke="${rope}" stroke-width="1"`);
  o += pth('M8 26H112L104 52Q60 60 16 52Z', w, OL(wO, 3));
  for (let row = 0; row < 3; row++) { // weave: alternating little arcs
    const y = 32 + row * 7, inset = 9 + row * 2.5;
    for (let x = inset; x < 120 - inset - 6; x += 10) { const sh = (row + Math.round(x / 10)) % 2; o += stk(`M${x} ${y + 2}q5 ${sh ? -4 : 4} 10 0`, sh ? dark(w, 0.25) : lite(w, 0.25), 1.6); }
  }
  o += pth('M78 28H112L104 52Q92 55 80 56Z', dark(w, 0.12), ' opacity=".6"');
  o += rect(4, 20, 112, 10, lite(w, 0.08), ` rx="5"${OL(wO, 3)}`) + rect(9, 22, 80, 2.2, lite(w, 0.45), ' rx="1"');
  for (const x of [16, 104]) o += circ(x, 25, 3.2, rope, OL(rO, 1.6));
  o += leaf(26, 28, 160, 13, 5, '#76a85b', 1.6) + leaf(94, 28, 20, 13, 5, '#82b466', 1.6);
  return svg(120, 60, o);
}

// =====================================================================================
// DECOR 160x160 (base y≈150)
// =====================================================================================
const base = (cx, w) => ell(cx, 150, w, 5, '#2a1a22', ' opacity=".18"');
function decor0() { // potted fern (terracotta pot)
  const pot = '#c98468'; let o = base(80, 40);
  o += frond(80, 104, 60, 60, 22, 52, 8, 18, '#6fa55a', 2, '#7cb066') + frond(80, 104, 104, 58, 140, 48, 8, 18, '#6fa55a', 2, '#7cb066');
  o += frond(80, 104, 74, 50, 72, 14, 8, 17, '#7cb066', 2, '#88ba70') + frond(80, 104, 98, 72, 124, 80, 6, 14, '#76ab60', 2);
  o += frond(80, 104, 62, 80, 36, 88, 6, 14, '#76ab60', 2);
  o += pth('M50 108H110L102 148H58Z', pot, OL(dark(pot), 3)) + pth('M90 108H110L102 148H90Z', dark(pot, 0.14), ' opacity=".8"');
  o += rect(44, 100, 72, 14, lite(pot, 0.1), ` rx="5"${OL(dark(pot), 3)}`) + rect(50, 103, 30, 3, lite(pot, 0.45), ' rx="1.5"');
  o += stk('M62 126L70 132L78 126L86 132L94 126', lite(pot, 0.35), 2.2);
  return svg(160, 160, o);
}
function decor1() { // stack of coconut cups
  let o = base(80, 52);
  const cup = (cx, by, rw, h) => {
    const sh = '#8a5e44', shO = dark(sh, 0.45), meat = '#f6efe2'; let g = '';
    g += pth(`M${cx - rw} ${by - h}Q${cx - rw} ${by} ${cx} ${by}Q${cx + rw} ${by} ${cx + rw} ${by - h}Z`, sh, OL(shO, 3));
    g += pth(`M${cx + rw * 0.3} ${by - h}H${cx + rw}Q${cx + rw} ${by - h * 0.1} ${cx + rw * 0.2} ${by - 1}Q${cx + rw * 0.6} ${by - h * 0.4} ${cx + rw * 0.3} ${by - h}Z`, dark(sh, 0.15), ' opacity=".8"');
    const rr = rng(Math.round(rw * 7)); for (let k = 0; k < 7; k++) { const x = cx - rw * 0.75 + rr() * rw * 1.4, y = by - h * 0.75 + rr() * h * 0.6; g += stk(`M${f(x)} ${f(y)}l${f(3 + rr() * 2)} ${f(-1 - rr() * 2)}`, lite(sh, 0.25), 1.2); }
    g += ell(cx, by - h, rw, rw * 0.26, meat, OL(shO, 2.5)) + ell(cx, by - h + 1, rw * 0.78, rw * 0.17, '#e8dcc8');
    return g;
  };
  o += cup(80, 148, 44, 30) + cup(78, 112, 36, 26) + cup(82, 82, 28, 22);
  // a striped straw and a tiny flower on top
  o += stk('M86 62L104 26', '#e7b4c2', 4) + stk('M89 56L92 50M95 44L98 38M101 32L103 28', '#ffffff', 4) + stk('M86 62L104 26', '#b98a96', 1, ' opacity=".5"');
  for (let i = 0; i < 5; i++) o += pth(leafD(70, 60, -90 + i * 72, 9, 4.5), '#f6c7d4', OL('#c98ea0', 1.2));
  o += circ(70, 60, 2.6, '#fff4e8');
  return svg(160, 160, o);
}
function decor2() { // bamboo wind chime on a stand
  const b = '#c8b07c', bO = dark(b, 0.45); let o = base(64, 34);
  o += rect(30, 138, 68, 12, '#a07a58', ` rx="5"${OL(dark('#a07a58'), 3)}`);
  o += rect(56, 22, 14, 120, b, ` rx="6"${OL(bO, 3)}`) + rect(59, 26, 3, 112, lite(b, 0.4), ' rx="1.5"');
  for (const y of [60, 100]) o += rect(56, y, 14, 3, bO);
  o += rect(56, 18, 90, 12, b, ` rx="6"${OL(bO, 3)}`) + rect(62, 21, 78, 2.5, lite(b, 0.4), ' rx="1.2"');
  o += stk('M54 30L70 18M54 18L70 30', '#a8835a', 3);
  o += stk('M122 30V40', '#7d6040', 1.6) + ell(122, 44, 18, 4, '#a8835a', OL('#7d6040', 2));
  const tubes = [[106, 52], [116, 66], [128, 58], [138, 44]];
  for (const [x] of tubes) o += stk(`M${122 + (x - 122) * 0.6} 46L${x} 54`, '#7d6040', 1.2);
  for (const [x, L] of tubes) { const c = x % 20 ? '#c3a978' : '#d3bd90'; o += rect(x - 4, 54, 8, L, c, ` rx="3"${OL(dark(c, 0.45), 2)}`) + rect(x - 2.5, 56, 1.6, L - 4, lite(c, 0.45)) + rect(x - 4, 54 + L * 0.55, 8, 1.6, dark(c, 0.35)); }
  o += stk('M122 46V118', '#7d6040', 1.2) + leaf(122, 118, 90, 16, 6, '#76a85b');
  return svg(160, 160, o);
}
function decor3() { // round lantern gourd with cut-out holes glowing peach
  const defs = rad('gg', [['0', '#ffd9b8', 0.6], ['0.6', '#ffc9a0', 0.2], ['1', '#ffc9a0', 0]]) + rad('gin', [['0', '#ffe9d2'], ['1', '#f4a97c']]);
  const g = '#b8794e', gO = dark(g, 0.45);
  let o = circ(80, 96, 60, 'url(#gg)') + base(80, 42);
  o += pth('M80 44C116 44 128 76 126 102C124 132 104 148 80 148C56 148 36 132 34 102C32 76 44 44 80 44Z', g, OL(gO, 3));
  o += pth('M96 48C118 56 128 80 126 104C124 132 104 148 80 148C102 140 112 120 110 96C108 72 104 58 96 48Z', dark(g, 0.14), ' opacity=".8"');
  for (const [x, y, s] of [[64, 82, 1], [92, 76, 0.8], [80, 104, 1.2], [56, 116, 0.8], [104, 112, 0.9], [74, 132, 0.6], [98, 132, 0.55]]) o += pth(star5(x, y, 8 * s, 4 * s), 'url(#gin)', OL(dark(g, 0.35), 1.4)) ;
  for (const [x, y] of [[48, 96], [112, 90], [86, 60]]) o += circ(x, y, 3, 'url(#gin)', OL(dark(g, 0.35), 1.2));
  o += stk('M50 72Q60 54 76 50', lite(g, 0.35), 3, ' opacity=".8"');
  o += rect(70, 30, 20, 16, '#7a5a3e', ` rx="4"${OL('#5a4030', 2.5)}`) + stk('M80 30Q82 18 92 14', '#6b8f4c', 3) + leaf(90, 16, -20, 16, 6, '#76a85b', 1.8);
  return svg(160, 160, o, defs);
}
function decor4() { // sleeping sloth plush hugging a little pillow
  const fur = '#a8968a', fO = dark(fur, 0.45), face = '#efe2d2', mask = '#7a6658';
  let o = base(80, 54);
  o += ell(80, 116, 48, 34, fur, OL(fO, 3)); // body (sitting blob)
  o += pth('M44 118Q30 136 46 146Q60 150 64 138Z', fur, OL(fO, 3)) + pth('M116 118Q130 136 114 146Q100 150 96 138Z', fur, OL(fO, 3)); // feet
  o += rect(54, 104, 52, 30, '#c9b6dc', ` rx="12"${OL(dark('#c9b6dc', 0.42), 2.5)}`) + stk('M62 112Q80 108 98 112', lite('#c9b6dc', 0.4), 2.5); // pillow (lilac)
  o += pth('M50 108Q56 96 70 104Q66 118 54 120Z', fur, OL(fO, 2.5)) + pth('M110 108Q104 96 90 104Q94 118 106 120Z', fur, OL(fO, 2.5)); // arms hugging
  for (const x of [58, 62, 98, 102]) o += stk(`M${x} 116l0 4`, fO, 1.6);
  o += ell(80, 68, 36, 30, fur, OL(fO, 3)); // head
  o += ell(80, 72, 28, 21, face, OL(dark(face, 0.3), 2));
  o += pth('M56 70Q62 60 74 68Q70 78 60 78Q54 76 56 70Z', mask) + pth('M104 70Q98 60 86 68Q90 78 100 78Q106 76 104 70Z', mask); // eye masks
  o += stk('M60 71Q65 75 70 71', '#f5ece2', 2) + stk('M90 71Q95 75 100 71', '#f5ece2', 2); // closed eyes
  o += ell(80, 80, 5, 3.4, '#5a4840') + stk('M75 87Q80 91 85 87', '#5a4840', 2) + ell(62, 84, 4, 2.4, '#f0a8a8', ' opacity=".6"') + ell(98, 84, 4, 2.4, '#f0a8a8', ' opacity=".6"');
  o += stk('M64 46Q74 40 84 44', lite(fur, 0.3), 3, ' opacity=".8"');
  // a sleepy bubble
  o += circ(120, 44, 7, '#eef6ff', OL('#b8c8dc', 1.5) + ' opacity=".9"') + circ(118, 42, 2, '#ffffff');
  return svg(160, 160, o);
}
function decor5() { // little wooden hand drum (warm red-brown, tan skin, rope lacing) – NOT green
  const wd = '#a8604a', wO = dark(wd, 0.45), skin = '#efdcc0';
  let o = base(80, 40);
  o += pth('M44 58H116L100 104Q110 124 104 146H56Q50 124 60 104Z', wd, OL(wO, 3));
  o += pth('M96 60H116L100 104Q110 124 104 146H92Q98 124 90 104Z', dark(wd, 0.14), ' opacity=".8"');
  for (let i = 0; i < 7; i++) { const x0 = 48 + i * 10.5, x1 = 60 + ((i + 1) % 7) * 6.5; o += stk(`M${x0} 64L${f(Math.min(x0 + 10, 112))} 98`, '#e8d2a8', 2) + stk(`M${f(Math.min(x0 + 10, 112))} 64L${x0} 98`, '#e8d2a8', 2); }
  o += rect(56, 98, 48, 7, '#d6b98a', ` rx="3"${OL('#8f7650', 1.6)}`);
  o += stk('M62 116Q80 122 98 116', lite(wd, 0.3), 2.4) + stk('M64 132L72 126L80 132L88 126L96 132', '#f0c79a', 2.2);
  o += ell(80, 58, 38, 10, skin, OL(wO, 3)) + ell(72, 56, 16, 4, lite(skin, 0.5), ' opacity=".8"');
  return svg(160, 160, o);
}

// =====================================================================================
// LANTERN 96x96: hanging firefly lantern (bamboo cage, glows)
// =====================================================================================
function lantern() {
  const defs = rad('gl', [['0', '#f4ffc0', 0.75], ['0.5', '#e6ff9e', 0.25], ['1', '#e6ff9e', 0]]) + rad('jar', [['0', '#fbffe0', 0.95], ['1', '#dbe9b4', 0.6]]);
  const b = '#b0895c', bO = dark(b, 0.45);
  let o = circ(48, 56, 40, 'url(#gl)');
  o += stk('M48 0V14', '#7d6040', 2.5) + ell(48, 15, 4, 3, 'none', OL('#7d6040', 2));
  o += pth('M26 22H70L76 30H20Z', b, OL(bO, 2.5)); // roof
  o += pth('M28 30H68Q74 30 74 38V78Q74 86 66 86H30Q22 86 22 78V38Q22 30 28 30Z', 'url(#jar)', OL('#8f9a7a', 2.5));
  for (const [x, y] of [[38, 46], [56, 42], [48, 62], [36, 72], [60, 70]]) o += circ(x, y, 6, '#f2ff9c', ' opacity=".45"') + circ(x, y, 2.4, '#fbffd4');
  for (const x of [22, 40, 56, 74]) o += stk(`M${x} 30V86`, bO, 3.4) + stk(`M${x} 30V86`, b, 2);
  o += rect(18, 84, 60, 8, b, ` rx="3"${OL(bO, 2.5)}`) + rect(22, 85.5, 40, 2, lite(b, 0.35), ' rx="1"');
  o += leaf(70, 26, -20, 14, 5, '#6f9f58', 1.6) + leaf(26, 26, 200, 12, 4.5, '#7cae63', 1.6);
  return svg(96, 96, o, defs);
}

// =====================================================================================
// PARTICLES 32x32 (centred)
// =====================================================================================
const P32 = (body, defs) => svg(32, 32, body, defs);
const particles = {
  mote: () => P32(circ(16, 16, 12, 'url(#m)') + circ(16, 16, 3.4, '#fff4dc'), rad('m', [['0', '#fff4dc', 0.9], ['0.45', '#ffdcb8', 0.4], ['1', '#ffdcb8', 0]])),
  leaf: () => P32(pth(leafD(5, 25, -45, 26, 8), '#86bd62', OL('#5c8c44', 1.6)) + pth(leafD(9, 22, -45, 15, 3.5), '#a2d27c', ' opacity=".8"') + stk('M5 25L22 8', '#5c8c44', 1.2) + stk('M11 19L9 14M15 15L13 10M11 19L16 21M15 15L20 17', '#6fa64e', 1) + stk('M4 26L2 28', '#5c8c44', 1.6)),
  butterfly: () => P32(pth('M16 15C12 5 3 3 3 10C3 15 9 17 15 16C9 18 5 23 8 27C11 29 15 23 16 18C17 23 21 29 24 27C27 23 23 18 17 16C23 17 29 15 29 10C29 3 20 5 16 15Z', '#ffffff', OL('#cfc8dc', 1.2)) + ell(16, 16.5, 1.4, 6, '#e6e1ee', OL('#bdb5cc', 0.8)) + stk('M15.5 11Q14 6 12 5M16.5 11Q18 6 20 5', '#bdb5cc', 0.9) + circ(9, 10, 1.8, '#f0edf5') + circ(23, 10, 1.8, '#f0edf5') + circ(9, 23, 1.3, '#f0edf5') + circ(23, 23, 1.3, '#f0edf5')),
  drop: () => P32(pth('M16 3C17 9 23 16 23 21A7 7 0 0 1 9 21C9 16 15 9 16 3Z', '#b7d6f4', OL('#7fa4cc', 1.6)) + pth('M12.5 19Q12.5 15 15 12', 'none', ' stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity=".9"') + circ(19, 23, 1.4, '#e6f2ff')),
  splash: () => P32(pth('M5 27Q16 22 27 27Q16 30 5 27Z', '#b7d6f4', OL('#7fa4cc', 1.2)) + stk('M9 25Q7 19 4 15M13 23Q12 16 11 11M19 23Q20 16 21 11M23 25Q25 19 28 15', '#9cc2e8', 2) + circ(4, 13, 1.8, '#cfe4f8', OL('#7fa4cc', 0.8)) + circ(11, 9, 1.8, '#cfe4f8', OL('#7fa4cc', 0.8)) + circ(21, 9, 1.8, '#cfe4f8', OL('#7fa4cc', 0.8)) + circ(28, 13, 1.8, '#cfe4f8', OL('#7fa4cc', 0.8)) + circ(16, 7, 1.5, '#e6f2ff', OL('#7fa4cc', 0.8))),
  firefly: () => P32(circ(16, 16, 15, 'url(#ff)') + circ(16, 16, 4.2, '#f2ff9c') + circ(15, 15, 1.8, '#ffffff'), rad('ff', [['0', '#efff8a', 0.85], ['0.35', '#d8ff6a', 0.4], ['1', '#d8ff6a', 0]])),
  star: () => P32(pth(star5(16, 17, 13, 6.2), '#fff4c8', ` stroke="#d9b45e" stroke-width="2" stroke-linejoin="round"`) + pth(star5(16, 17, 7, 3.4), '#fffbea', ' opacity=".9"')),
  sparkle: () => P32(pth(twinkle(16, 16, 14, 4), '#fffbe8', OL('#e2c25a', 1.4)) + circ(16, 16, 2.4, '#ffffff')),
  note: () => P32(stk('M20 7V22', '#eef1ff', 7, ' opacity=".55"') + stk('M20 7Q26 9 26 15', '#eef1ff', 7, ' opacity=".55"') + ell(14, 23, 8.6, 6.8, '#eef1ff', ' transform="rotate(-22 14 23)" opacity=".55"') + stk('M20 7V22', '#24357a', 4.6) + stk('M20 7V22', '#3a4fa0', 2) + stk('M20 7Q26 9 26 15', '#24357a', 4.6) + stk('M20 7Q26 9 26 15', '#3a4fa0', 2) + ell(14, 23, 7, 5.2, '#3a4fa0', ` transform="rotate(-22 14 23)"${OL('#24357a', 2)}`) + ell(12, 21.5, 2.5, 1.4, '#8fa0e0', ' transform="rotate(-22 12 21.5)"')),
  confetti: () => P32(`<g transform="rotate(-18 16 16)">${rect(10, 9, 12, 14, '#ffffff', ' rx="1.5"')}${rect(10, 17, 12, 6, '#e8e8e8', ' rx="1.5"')}</g>`),
};

// =====================================================================================
for (const t of FLOORS) {
  write(`levels/${t}/wallpaper.svg`, WALL[t]());
  write(`levels/${t}/window.svg`, windowSvg(t));
  write(`levels/${t}/floor.svg`, FLOOR[t]());
}
write('room/branch.svg', branch());
write('room/vine.svg', vine());
write('room/lift.svg', lift());
[decor0, decor1, decor2, decor3, decor4, decor5].forEach((fn, i) => write(`room/decor_${i}.svg`, fn()));
write('room/lantern.svg', lantern());
for (const [k, fn] of Object.entries(particles)) write(`particles/${k}.svg`, fn());
console.log('environment art written to', OUT);
