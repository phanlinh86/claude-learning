// Suki's Cupcake Reef: environment art generator (4 times of day on a coral reef + particles).
// Writes original, hand-authored SVGs (deterministic). No <text>, fonts, scripts, <image>, filters or external refs.
// Usage: node gen.js [assetsDir]
// Contract: docs/DESIGN.md §2, §3, §4.2, §4.3.
//  - levels/<b>/sky.svg      960x540 water-column décor seen from below: a wavy lighter surface band (y 0..40), diagonal light
//                            shafts, far fish silhouettes; transparent elsewhere, nothing below y 420, horizontally tileable.
//  - levels/<b>/far.svg      960x300 distant reef band (bommies, kelp silhouettes, ONE coral party castle with shell bunting,
//                            ONE gliding turtle per tile), transparent above ~y 60, rows y 280..300 opaque in palette.floorFar;
//                            its bottom edge sits on horizonY in game; tileable.
//  - levels/<b>/prop_0..3    160x220 roadside props, base line y 214, centre x 80, transparent.
//                            0 kelp clump, 1 purple sea fan + giant clam, 2 small sea turtle resting on a rock (asleep at night),
//                            3 party table rock with a cupcake stand + a shell (night: glowing coral instead of the stand).
//                            The same 4 objects are drawn once and re-lit per time of day (LIGHT[b]) so the reef is continuous.
//  - levels/palette.json     {b: {skyTop, skyBottom, floorFar, floorNear, path, pathEdge, divider, vig, haze, dark}}
//  - particles/*.svg         32x32, centred, transparent edges.
// Tileability: every shape that crosses x 0 or x 960 is emitted again shifted by ±960 (wrap()); bands are periodic
// (sine sums with integer periods over 960), so the left edge equals the right edge.
// Visible water: in landscape only y 0..~0.4·VH of sky.svg shows (≈ 0..216 at 960x540, the far band covers it from ~y 60);
// in portrait up to y ≈ 300. So the main décor sits in y 0..200, shafts fade out by y ≈ 380.
// Play-area rule: backgrounds softer/less saturated than the characters (Suki white/black + pink/yellow/teal; cupcakes mint/pink,
// lilac/white, gold/chocolate; obstacles coral-orange, yellow-green, brown, lemon); the path is pale sand tinted per time.
'use strict';
const fs = require('fs');
const path = require('path');
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../game/assets/default'));
const W = 960;
const f = n => (Math.round(n * 10) / 10).toString();

// ---------- helpers ----------
function rng(seed) { return () => { seed |= 0; seed = seed + 0x9E3779B9 | 0; let t = Math.imul(seed ^ seed >>> 16, 0x85EBCA6B); t = Math.imul(t ^ t >>> 13, 0xC2B2AE35); return ((t ^ t >>> 16) >>> 0) / 4294967296; }; }
const svg = (w, h, body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const toHex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = hex(a), B = hex(b); return toHex(A.map((v, i) => v + (B[i] - v) * t)); };
const dk = (c, t = 0.3, to = '#1f2a40') => mix(c, to, t);
const lt = (c, t = 0.25) => mix(c, '#ffffff', t);
const circ = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}"${fill ? ` fill="${fill}"` : ''}${extra}/>`;
const ell = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${extra}/>`;
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}"${extra}/>`;
const rrect = (x, y, w, h, r, fill, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(r)}"${fill ? ` fill="${fill}"` : ''}${extra}/>`;
const pth = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const stk = (d, col, w, extra = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const SO = (c, w) => ` stroke="${c}" stroke-width="${f(w)}" stroke-linejoin="round" stroke-linecap="round"`;
const op = a => ` opacity="${a}"`;
const stops = s => s.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a !== undefined ? ` stop-opacity="${a}"` : ''}/>`).join('');
const rad = (id, s, extra = '') => `<radialGradient id="${id}"${extra}>${stops(s)}</radialGradient>`;
const linV = (id, s, y1, y2) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${y1}" x2="0" y2="${y2}">${stops(s)}</linearGradient>`;
const glow = (id, col, a = 0.5) => rad(id, [['0', col, a], ['0.45', col, a * 0.45], ['1', col, 0]]);
const poly = pts => pts.map((p, i) => (i ? 'L' : 'M') + f(p[0]) + ' ' + f(p[1])).join('') + 'Z';
const star5 = (cx, cy, R, r, rot = -90) => { const p = []; for (let i = 0; i < 10; i++) { const a = (rot + i * 36) * Math.PI / 180, q = i % 2 ? r : R; p.push([cx + Math.cos(a) * q, cy + Math.sin(a) * q]); } return poly(p); };
const starR = (cx, cy, R, col, extra = '', rot = -90) => pth(star5(cx, cy, R * 0.86, R * 0.44, rot), col, SO(col, R * 0.28) + extra);
const twinkle = (cx, cy, R, k = 0.2) => {
  let d = '';
  for (let i = 0; i < 4; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 2, b = a + Math.PI / 2, m = a + Math.PI / 4;
    if (!i) d += `M${f(cx + Math.cos(a) * R)} ${f(cy + Math.sin(a) * R)}`;
    d += `Q${f(cx + Math.cos(m) * R * k)} ${f(cy + Math.sin(m) * R * k)} ${f(cx + Math.cos(b) * R)} ${f(cy + Math.sin(b) * R)}`;
  }
  return d + 'Z';
};
// emit a group again shifted by ±W when its x range [x0, x1] crosses an edge of the tile
const wrap = (x0, x1, body) => body + (x0 < 0 ? `<g transform="translate(${W} 0)">${body}</g>` : '') + (x1 > W ? `<g transform="translate(${-W} 0)">${body}</g>` : '');
// periodic band: y(x) = y0 + Σ a·sin(2π k x / W + p)
const waveY = (y0, terms, x) => { let y = y0; for (const [k, a, p] of terms) y += a * Math.sin(2 * Math.PI * k * x / W + p); return y; };
const wave = (y0, terms, yb, step = 6) => { let d = ''; for (let x = 0; x <= W; x += step) d += (x ? 'L' : 'M') + f(x) + ' ' + f(waveY(y0, terms, x)); return d + `L${W} ${yb}L0 ${yb}Z`; };
const band = (y0, y1, terms, terms1 = terms) => { let d = ''; for (let x = 0; x <= W; x += 6) d += (x ? 'L' : 'M') + f(x) + ' ' + f(waveY(y0, terms, x)); for (let x = W; x >= 0; x -= 6) d += 'L' + f(x) + ' ' + f(waveY(y1, terms1, x)); return d + 'Z'; };
const write = (rel, s) => { const p = path.join(OUT, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };
const bumps = (pts, k = 0.62) => { let d = `M${f(pts[0][0])} ${f(pts[0][1])}`; for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], r = Math.hypot(x1 - x0, y1 - y0) * k; d += `A${f(r)} ${f(r)} 0 0 1 ${f(x1)} ${f(y1)}`; } return d + 'Z'; };
const leafD = (x, y, ang, L, Wd) => { const a = ang * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a), nx = -dy, ny = dx, tx = x + dx * L, ty = y + dy * L, mx = x + dx * L * 0.5, my = y + dy * L * 0.5;
  return { d: `M${f(x)} ${f(y)}Q${f(mx + nx * Wd)} ${f(my + ny * Wd)} ${f(tx)} ${f(ty)}Q${f(mx - nx * Wd)} ${f(my - ny * Wd)} ${f(x)} ${f(y)}Z`, vein: `M${f(x)} ${f(y)}L${f(x + dx * L * 0.85)} ${f(y + dy * L * 0.85)}`, half: `M${f(x)} ${f(y)}Q${f(mx - nx * Wd)} ${f(my - ny * Wd)} ${f(tx)} ${f(ty)}Z` }; };
const bez = (p0, p1, p2, p3, t) => { const u = 1 - t; return [0, 1].map(i => u * u * u * p0[i] + 3 * u * u * t * p1[i] + 3 * u * t * t * p2[i] + t * t * t * p3[i]); };
const lens = (x, y, r, h) => `M${f(x - r)} ${f(y)}Q${f(x)} ${f(y - h)} ${f(x + r)} ${f(y)}Q${f(x)} ${f(y + h)} ${f(x - r)} ${f(y)}Z`;

// ---------- time-of-day palettes ----------
// skyTop = water just under the surface, skyBottom = the deep water at the horizon; floor = sea-floor plain; path = pale sand.
const Z = {
  dawn: {     // Rosy Dawn: rosy surface light → soft blue deep, mauve-blue sea floor, pink-tinted sand
    skyTop: '#f6d4df', skyBottom: '#86b4d0', floorFar: '#9fbfd2', floorNear: '#c2aebd',
    path: '#f3dccb', pathEdge: '#ad8a8e', divider: '#fff4ee', vig: 'rgba(70,60,110,0.16)', haze: '#86b2cc', dark: '#2e2f66'
  },
  noon: {     // Sunny Noon: bright aqua surface → clear blue-green deep, sea-green floor, warm pale sand
    skyTop: '#b4ecf0', skyBottom: '#4aa3c2', floorFar: '#6db1c3', floorNear: '#79ad9f',
    path: '#eedcb3', pathEdge: '#a88c63', divider: '#fff8e4', vig: 'rgba(10,60,90,0.16)', haze: '#4aa3c2', dark: '#1b3a62'
  },
  sunset: {   // Golden Sunset: peach-gold surface → violet deep, lilac floor, apricot-rose sand
    skyTop: '#f6c9a4', skyBottom: '#7878b2', floorFar: '#8c8ab4', floorNear: '#a98ea4',
    path: '#ecd0b9', pathEdge: '#94717f', divider: '#fbebe0', vig: 'rgba(60,30,90,0.18)', haze: '#7678b2', dark: '#2a2458'
  },
  night: {    // Glowing Night: moonlit blue surface → cosy deep blue, blue floor, periwinkle sand (also darkened by the overlay)
    skyTop: '#33599a', skyBottom: '#182f68', floorFar: '#1f3a72', floorNear: '#2b4577',
    path: '#8496c2', pathEdge: '#4d6196', divider: '#c9d6f3', vig: 'rgba(4,10,40,0.30)', haze: '#182f68', dark: '#0a1842'
  }
};
const BI = Object.keys(Z);

// how each time of day lights the props: a hint of water blue, then the time's tint
const LIGHT = {
  dawn: c => lt(mix(mix(c, '#8fb4d0', 0.08), '#e8c4d8', 0.18), 0.06),
  noon: c => mix(c, '#7cc4d4', 0.08),
  sunset: c => mix(mix(c, '#f0b890', 0.1), '#8a74a8', 0.24),
  night: c => dk(mix(c, '#3a5a9a', 0.42), 0.16, '#0c1a44')
};

// ---------- shared shapes ----------
// small generic fish silhouette, facing right (dir 1) or left (-1)
function fishSil(x, y, s, col, dir = 1) {
  const t = (px, py) => `${f(x + px * s * dir)} ${f(y + py * s)}`;
  return pth(`M${t(10, 0)}C${t(6, -6)} ${t(-4, -6)} ${t(-8, 0)}L${t(-14, -5)}Q${t(-12, 0)} ${t(-14, 5)}L${t(-8, 0)}C${t(-4, 6)} ${t(6, 6)} ${t(10, 0)}Z`, col);
}
// a far gliding sea turtle (side view, facing right), friendly round head
function turtleSil(x, y, s, col, shell) {
  const t = (px, py) => `${f(x + px * s)} ${f(y + py * s)}`;
  let g = '';
  g += pth(`M${t(-6, 2)}C${t(-14, 12)} ${t(-26, 20)} ${t(-38, 18)}C${t(-28, 12)} ${t(-18, 6)} ${t(-12, 0)}Z`, col);          // far front flipper (behind)
  g += pth(`M${t(8, 2)}C${t(2, 14)} ${t(-10, 24)} ${t(-24, 26)}C${t(-16, 16)} ${t(-6, 8)} ${t(0, 0)}Z`, col);                  // near front flipper
  g += pth(`M${t(-22, 3)}C${t(-30, 8)} ${t(-36, 10)} ${t(-40, 8)}C${t(-36, 4)} ${t(-30, 2)} ${t(-24, 0)}Z`, col);              // back flipper
  g += ell(x + 20 * s, y - 1 * s, 7 * s, 5.6 * s, col);                                                                         // head
  g += pth(`M${t(-26, 2)}C${t(-24, -16)} ${t(14, -18)} ${t(18, 2)}Z`, shell);                                                  // shell dome
  g += pth(`M${t(-26, 2)}Q${t(-4, 7)} ${t(18, 2)}Z`, col);                                                                      // plastron
  return g;
}
// soft rounded coral bommie (brain-coral dome) for the far band
const bommie = (x, y, rx, ry, col, hi) => wrap(x - rx, x + rx, pth(`M${f(x - rx)} ${f(y)}C${f(x - rx)} ${f(y - ry * 1.3)} ${f(x + rx)} ${f(y - ry * 1.3)} ${f(x + rx)} ${f(y)}Z`, col) + (hi ? ell(x - rx * 0.25, y - ry * 0.7, rx * 0.4, ry * 0.18, hi, op(0.5)) : ''));
// branching coral silhouette (antler), stroked
function branchSil(x, y, h, col, R) {
  let d = '';
  let tips = '';
  const w = Math.max(3.4, h * 0.2);
  const br = (x0, y0, a, l, n) => { const x1 = x0 + Math.cos(a) * l, y1 = y0 + Math.sin(a) * l; d += `M${f(x0)} ${f(y0)}L${f(x1)} ${f(y1)}`; if (n > 0) { br(x1, y1, a - 0.5 - R() * 0.2, l * 0.8, n - 1); br(x1, y1, a + 0.5 + R() * 0.2, l * 0.8, n - 1); } else tips += circ(x1, y1, w * 0.62, col); };
  br(x, y, -Math.PI / 2, h * 0.36, 2);
  return wrap(x - h, x + h, stk(d, col, w) + tips);
}
// far kelp silhouette: a wavy strand with a few blades
function kelpSil(x, y, h, col, ph) {
  let d = `M${f(x)} ${f(y)}`, blades = '';
  for (let i = 1; i <= 10; i++) { const t = i / 10, yy = y - h * t, xx = x + Math.sin(t * 5 + ph) * 7 * t; d += `L${f(xx)} ${f(yy)}`; if (i > 1) blades += pth(leafD(xx, yy, (i % 2 ? -35 : -145) + Math.sin(t * 5 + ph) * 15, h * 0.22 * (1.1 - t * 0.5), h * 0.07).d, col); }
  blades += pth(leafD(x + Math.sin(5 + ph) * 7, y - h, -90 + Math.cos(5 + ph) * 20, h * 0.16, h * 0.05).d, col);
  return wrap(x - 20, x + 20, stk(d, col, Math.max(2, h * 0.05)) + blades);
}
// a little fan shell (scallop), pointing down (hinge at the top)
function scallop(x, y, r, col, out, rot = 0) {
  let g = `<g transform="rotate(${rot} ${f(x)} ${f(y)})">`;
  const pts = []; for (let i = 0; i <= 6; i++) { const a = (200 - i * 220 / 6) * Math.PI / 180; pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r * 0.95]); }
  // fan: hinge at (x, y - r) and a scalloped rim at the bottom
  let d = `M${f(x - r * 0.25)} ${f(y - r)}L${f(x - r * 0.95)} ${f(y + r * 0.1)}`;
  for (let i = 0; i < 5; i++) { const a0 = x - r * 0.95 + i * r * 0.38, a1 = a0 + r * 0.38; d += `Q${f((a0 + a1) / 2)} ${f(y + r * 0.62 - Math.abs(i - 2) * r * 0.12)} ${f(a1)} ${f(y + r * 0.1)}`; }
  d += `L${f(x + r * 0.25)} ${f(y - r)}Z`;
  g += pth(d, col, out ? SO(out, Math.max(0.8, r * 0.12)) : '');
  if (out) for (let i = 1; i < 5; i++) { const xb = x - r * 0.95 + i * r * 0.38; g += stk(`M${f(x)} ${f(y - r * 0.9)}L${f(xb)} ${f(y + r * 0.2)}`, out, Math.max(0.5, r * 0.07), op(0.6)); }
  return g + '</g>';
}

// ---------- SKY (water column décor, 960x540) ----------
const SKYC = {
  dawn: { surf: '#fff2f6', shaft: '#ffe9f0', shaftA: 0.34, fish: '#6f8fb8', fishA: 0.32, n: 7 },
  noon: { surf: '#f4ffff', shaft: '#ffffff', shaftA: 0.34, fish: '#2d7a9c', fishA: 0.3, n: 8 },
  sunset: { surf: '#ffeccf', shaft: '#ffd6a6', shaftA: 0.32, fish: '#525892', fishA: 0.36, n: 7 },
  night: { surf: '#9fb8f0', shaft: '#c4d4ff', shaftA: 0.1, fish: '#0f2352', fishA: 0.4, n: 4 }
};
function sky(b) {
  const S = SKYC[b], R = rng(b.length * 101 + 7), night = b === 'night';
  let body = '', defs = '';
  const SURF = [[3, 4, 0.3], [5, 2.5, 1.7], [11, 1.4, 0.6]];
  defs += linV('sh', [['0', S.shaft, S.shaftA], ['0.45', S.shaft, S.shaftA * 0.45], ['1', S.shaft, 0]], 20, 390);
  defs += linV('sb', [['0', S.surf, night ? 0.32 : 0.62], ['1', S.surf, 0]], 0, 90);
  // the surface seen from below: a lighter band down to a wavy line, then a soft fade
  let d = `M0 0L${W} 0`; for (let x = W; x >= 0; x -= 6) d += `L${f(x)} ${f(waveY(30, SURF, x))}`;
  body += pth(d + 'Z', S.surf, op(night ? 0.22 : 0.42));
  body += rect(0, 0, W, 90, 'url(#sb)');
  body += pth(band(30, 34, SURF), S.surf, op(night ? 0.3 : 0.6));        // bright rim of the wave line
  // shimmering caustic lenses inside the surface band
  for (let i = 0; i < 46; i++) { const x = R() * W, y = 6 + R() * 22, r = 8 + R() * 22; body += wrap(x - r, x + r, pth(lens(x, y, r, 2 + R() * 2.5), '#ffffff', op(f((night ? 0.12 : 0.28) + R() * 0.25)))); }
  // a second, thinner ripple line
  body += pth(band(46, 48.5, [[4, 3, 2.2], [9, 1.5, 0.3]]), S.surf, op(night ? 0.14 : 0.3));
  // night: the moon's shimmer patch on the surface + a soft cone under it
  if (night) {
    defs += rad('mg', [['0', '#f4f2d8', 0.7], ['0.35', '#dfe6ff', 0.3], ['1', '#dfe6ff', 0]]);
    defs += linV('mc', [['0', '#e4ecff', 0.16], ['1', '#e4ecff', 0]], 20, 330);
    body += pth('M664 24L736 24L800 330L600 330Z', 'url(#mc)');
    body += ell(700, 22, 110, 34, 'url(#mg)');
    for (const [x, y, r, a] of [[700, 18, 34, 0.75], [672, 26, 16, 0.55], [732, 27, 18, 0.55], [700, 34, 22, 0.4], [650, 16, 10, 0.4], [752, 15, 11, 0.4], [700, 44, 12, 0.28]]) body += pth(lens(x, y, r, 3), '#fbf6dc', op(a));
  }
  // diagonal light shafts (from the upper left, leaning right as they go down)
  const shafts = night ? [[120, 26], [420, 18], [860, 22]] : [[40, 46], [150, 22], [300, 60], [470, 30], [610, 52], [760, 26], [880, 40]];
  for (const [xt, wt] of shafts) {
    const dx = 150, x0 = xt, x1 = xt + wt * 1.9 + dx;
    body += wrap(x0, x1, pth(poly([[xt, 20], [xt + wt, 20], [xt + wt * 1.9 + dx, 390], [xt + dx, 390]]), 'url(#sh)'));
  }
  // far fish silhouettes: small loose schools
  const schools = night ? [[260, 150, 3], [820, 120, 3]] : [[200, 120, 5], [560, 170, 4], [800, 96, 5], [400, 250, 3]];
  schools.forEach(([sx, sy, n], k) => {
    const dir = k % 2 ? -1 : 1;
    for (let i = 0; i < n; i++) { const x = sx + (R() - 0.5) * 70, y = sy + (R() - 0.5) * 34, s = 0.55 + R() * 0.35; body += wrap(x - 14, x + 14, `<g${op(S.fishA)}>${fishSil(x, y, s, S.fish, dir)}</g>`); }
  });
  // a few far bubbles drifting up
  for (let i = 0; i < 14; i++) { const x = R() * W, y = 60 + R() * 250, r = 1.4 + R() * 2.4; body += wrap(x - r, x + r, circ(x, y, r, 'none', SO(S.surf, 0.9) + op(f(0.25 + R() * 0.3)))); }
  return svg(960, 540, body, defs);
}

// ---------- FAR (960x300 distant reef band) ----------
// colours derived from the water so far things fade into the deep: mix(skyBottom, reef tint, k)
const FART = {
  dawn: { reef: '#e48cb6', castle: '#f6a8b4', turtle: '#7a9cbc', kelp: '#7ea6b4' },
  noon: { reef: '#3f8f88', castle: '#f0a898', turtle: '#3e8a90', kelp: '#3e9488' },
  sunset: { reef: '#4e3f84', castle: '#e09aa8', turtle: '#5b558f', kelp: '#5d5a92' },
  night: { reef: '#0c1a46', castle: '#4a5a9a', turtle: '#1a2d64', kelp: '#14285c' }
};
function far(b) {
  const T = FART[b], P = Z[b], R = rng(b.length * 37 + 3), night = b === 'night';
  const C = {
    a: mix(P.skyBottom, T.reef, 0.2), b: mix(P.skyBottom, T.reef, 0.34), c: mix(P.floorFar, T.reef, 0.26),
    kelp: mix(P.skyBottom, T.kelp, 0.5), castle: mix(P.skyBottom, T.castle, night ? 0.6 : 0.42), turtle: mix(P.skyBottom, T.turtle, 0.55)
  };
  C.hi = mix(P.skyBottom, '#ffffff', night ? 0.12 : 0.3);
  let body = '', defs = '';
  const A = [[1, 10, 0.3], [2, 7, 1.2], [5, 4, 2.0]], B = [[1, 6, 2.4], [3, 6, 0.4], [7, 3, 1.1]], Cc = [[2, 4, 1.6], [4, 3, 0.2], [9, 2, 2.7]];
  const YA = 196, YB = 230, YC = 258;
  defs += linV('fb', [['0', P.floorFar, 0], ['1', P.floorFar, 1]], 252, 281);
  defs += linV('fw', [['0', P.skyBottom, 0], ['0.5', P.skyBottom, 0.35], ['1', P.skyBottom, 0]], 200, 250);
  // far kelp forest silhouettes behind the back reef
  for (const [x, h, ph] of [[30, 90, 0.2], [62, 120, 1.3], [96, 70, 2.1], [330, 100, 0.7], [362, 76, 2.6], [690, 110, 1.9], [724, 84, 0.4], [880, 96, 1.1], [912, 128, 2.9]]) body += `<g${op(0.42)}>${kelpSil(x, waveY(YA, A, x) + 6, h, C.kelp, ph)}</g>`;
  // the gliding turtle (once per tile), high in the open water
  body += turtleSil(214, 118, 1.15, C.turtle, dk(C.turtle, 0.12, T.reef));
  // back reef ridge with domes
  body += pth(wave(YA, A, 300), C.a);
  for (const [x, rx] of [[120, 34], [180, 22], [420, 30], [610, 26], [800, 38], [950, 24]]) body += bommie(x, waveY(YA, A, x) + 4, rx, rx * 0.7, C.a);
  for (const [x, h] of [[250, 34], [460, 28], [860, 30]]) body += branchSil(x, waveY(YA, A, x) + 6, h, C.a, R);
  // soft water band between the layers (depth)
  body += rect(0, 200, W, 50, 'url(#fw)');
  // the coral party castle (once per tile)
  {
    const cx = 540, base = waveY(YB, B, cx) + 8, col = C.castle, sh = dk(col, 0.1, T.reef), win = mix(col, T.reef, 0.4);
    let g = '';
    const tower = (x, w, h, dome) => rrect(x - w / 2, base - h, w, h + 4, w * 0.2, col) + pth(`M${f(x - w / 2 - 3)} ${f(base - h + 2)}C${f(x - w / 2 - 2)} ${f(base - h - dome)} ${f(x + w / 2 + 2)} ${f(base - h - dome)} ${f(x + w / 2 + 3)} ${f(base - h + 2)}Z`, sh) + circ(x, base - h - dome * 0.78, w * 0.12, sh);
    g += tower(cx - 46, 28, 58, 18) + tower(cx + 46, 28, 54, 18);
    g += rrect(cx - 50, base - 38, 100, 42, 6, col);
    g += tower(cx, 40, 84, 24);
    // coral texture dots + arched door and windows
    for (let i = 0; i < 16; i++) { const x = cx - 54 + R() * 108, y = base - 6 - R() * 70; if (Math.abs(x - cx) > 20 && y < base - 50) continue; g += circ(x, y, 1.6 + R() * 1.6, sh, op(0.7)); }
    g += pth(`M${f(cx - 9)} ${f(base + 4)}L${f(cx - 9)} ${f(base - 14)}A9 9 0 0 1 ${f(cx + 9)} ${f(base - 14)}L${f(cx + 9)} ${f(base + 4)}Z`, win);
    for (const [x, y] of [[cx, base - 58], [cx - 46, base - 40], [cx + 46, base - 38]]) g += pth(`M${f(x - 4)} ${f(y + 6)}L${f(x - 4)} ${f(y)}A4 4 0 0 1 ${f(x + 4)} ${f(y)}L${f(x + 4)} ${f(y + 6)}Z`, win);
    // shell bunting: two sagging strings from tower to tower with little fan shells
    const bcol = [mix(P.skyBottom, '#ffd6e2', night ? 0.35 : 0.6), mix(P.skyBottom, '#fff1d6', night ? 0.35 : 0.6), mix(P.skyBottom, '#d8ccff', night ? 0.35 : 0.6)];
    const str = mix(col, T.reef, 0.25);
    for (const [x0, y0, x1, y1] of [[cx - 46, base - 66, cx, base - 96], [cx, base - 96, cx + 46, base - 62]]) {
      const mx = (x0 + x1) / 2, my = Math.max(y0, y1) + 8;
      g += stk(`M${f(x0)} ${f(y0)}Q${f(mx)} ${f(my)} ${f(x1)} ${f(y1)}`, str, 1.2);
      for (let i = 1; i < 6; i++) { const t = i / 6, u = 1 - t, x = u * u * x0 + 2 * u * t * mx + t * t * x1, y = u * u * y0 + 2 * u * t * my + t * t * y1; g += scallop(x, y + 3.2, 3.6, bcol[i % 3]); }
    }
    // bubbles rising from the top spire
    for (const [dx, dy, r] of [[2, -116, 2.4], [-3, -126, 1.8], [4, -136, 1.4]]) g += circ(cx + dx, base + dy, r, 'none', SO(C.hi, 1) + op(0.7));
    body += g;
  }
  // mid reef band with domes + branch corals
  body += pth(wave(YB, B, 300), C.b);
  for (const [x, rx] of [[40, 28], [300, 34], [372, 20], [700, 30], [760, 18], [900, 26]]) body += bommie(x, waveY(YB, B, x) + 4, rx, rx * 0.72, C.b, C.hi);
  for (const [x, h] of [[150, 30], [640, 26], [830, 24]]) body += branchSil(x, waveY(YB, B, x) + 6, h, C.b, R);
  // front band down to the floor
  body += pth(wave(YC, Cc, 300), C.c);
  for (const [x, rx] of [[90, 16], [250, 12], [470, 14], [610, 18], [940, 14]]) body += bommie(x, waveY(YC, Cc, x) + 3, rx, rx * 0.6, C.c);
  body += rect(0, 252, W, 29, 'url(#fb)') + rect(0, 280, W, 20, P.floorFar);
  // night: soft bioluminescent glow dots on the reef (kept ≥ 34 px apart so no pair reads as eyes)
  if (night) {
    defs += glow('gd', '#bff3ff', 0.8);
    const seen = [];
    for (let i = 0; i < 80 && seen.length < 18; i++) { const x = R() * W, y = waveY(YA, A, x) + 4 + R() * 56, r = 1.1 + R() * 1.1; if (Math.abs(x - 540) < 60 && y < 240) continue; if (seen.some(([u, v]) => Math.hypot(Math.min(Math.abs(u - x), W - Math.abs(u - x)), v - y) < 34)) continue; seen.push([x, y]); body += wrap(x - 8, x + 8, circ(x, y, r * 4, 'url(#gd)') + circ(x, y, r, '#e6fbff')); }
    // the castle's windows glow warmly
    defs += glow('gw', '#ffe6a8', 0.7);
    const base = waveY(YB, B, 540) + 8;
    for (const [x, y] of [[540, base - 56], [494, base - 38], [586, base - 36], [540, base - 8]]) body += circ(x, y, 12, 'url(#gw)');
  }
  return svg(960, 300, body, defs);
}

// ---------- PROPS (160x220, base y 214, centre x 80) ----------
const PB = 214;
function props(b) {
  const L = LIGHT[b], night = b === 'night', out = c => dk(c, 0.45, '#1c2640');
  const shadow = (w, a = 0.2) => ell(80, PB - 1, w, w * 0.14, night ? '#081236' : '#24365a', op(a));
  const P = [];
  // 0: big swaying kelp clump (leans a little, as if mid-sway)
  {
    const g0 = L('#4f9468'), g1 = L('#6cae7c'), st = L('#5d8a4e'), rk = L('#8a96a8'), bl = L('#a8c36a');
    const o0 = out(g0), o1 = out(g1);
    const R = rng(11);
    let g = shadow(46);
    const frond = (x0, x1, top, sw, col, o, blade, n) => {
      const p0 = [x0, 208], p3 = [x1, top], p1 = [x0 + sw * 1.5, 208 - (208 - top) * 0.36], p2 = [x1 - sw * 1.5, 208 - (208 - top) * 0.7];
      let s = '', bs = '';
      for (let i = 0; i <= n; i++) {
        const t = 0.14 + 0.82 * i / n, [px, py] = bez(p0, p1, p2, p3, t), [qx, qy] = bez(p0, p1, p2, p3, Math.min(1, t + 0.02));
        const ta = Math.atan2(qy - py, qx - px) * 180 / Math.PI, side = i % 2 ? 1 : -1, Lb = blade * (1.15 - 0.4 * t);
        const lf = leafD(px, py, ta + side * 30, Lb, Lb * 0.42);
        s += pth(lf.d, col, SO(o, 1.4)) + stk(lf.vein, lt(col, 0.25), 0.9, op(0.7));
        if (i % 2 === 0) bs += circ(px + Math.cos((ta + side * 30) * Math.PI / 180) * 2.4, py + Math.sin((ta + side * 30) * Math.PI / 180) * 2.4, 3, bl, SO(o, 1.1));
      }
      const tl = leafD(p3[0], p3[1], Math.atan2(p3[1] - p2[1], p3[0] - p2[0]) * 180 / Math.PI, blade * 0.8, blade * 0.22);
      return stk(`M${f(p0[0])} ${f(p0[1])}C${f(p1[0])} ${f(p1[1])} ${f(p2[0])} ${f(p2[1])} ${f(p3[0])} ${f(p3[1])}`, o, 5.4) +
        stk(`M${f(p0[0])} ${f(p0[1])}C${f(p1[0])} ${f(p1[1])} ${f(p2[0])} ${f(p2[1])} ${f(p3[0])} ${f(p3[1])}`, st, 3) +
        s + pth(tl.d, col, SO(o, 1.4)) + bs;
    };
    // back fronds (darker), then front fronds
    g += frond(66, 36, 50, -14, dk(g0, 0.12), o0, 22, 6) + frond(94, 122, 42, 16, dk(g0, 0.12), o0, 22, 6);
    g += frond(74, 74, 14, 16, g0, o0, 25, 7) + frond(86, 104, 30, -16, g1, o1, 24, 7) + frond(78, 52, 74, 12, g1, o1, 22, 5);
    // holdfast rock with a few pebbles
    g += pth('M44 214C42 200 58 192 80 192C102 192 118 200 116 214Z', rk, SO(out(rk), 2.6));
    g += ell(66, 200, 9, 3.2, lt(rk, 0.35), op(0.6));
    g += ell(122, 211, 8, 4, dk(rk, 0.08), SO(out(rk), 1.8)) + ell(38, 212, 6, 3, dk(rk, 0.08), SO(out(rk), 1.6));
    void R;
    P.push(g);
  }
  // 1: purple sea fan with a giant clam in front
  {
    const fan = L('#9b7cc8'), fanL = L('#c2aee6'), fo = out(fan), R = rng(5);
    const sh = L('#e9ddd0'), shs = L('#cbbcb0'), so = out(L('#b5a596')), man = L('#4fa9c4'), manL = L('#8fd6e0'), mo = out(man);
    let g = shadow(64);
    // soft lacy fan body behind the branches
    // branches (outline pass, then colour pass)
    const segs = [];
    const br = (x, y, a, l, w, n) => { const x1 = x + Math.cos(a) * l, y1 = y + Math.sin(a) * l; segs.push([x, y, x1, y1, w]); if (n > 0) { br(x1, y1, a - 0.32 - R() * 0.2, l * 0.76, w * 0.74, n - 1); br(x1, y1, a + 0.32 + R() * 0.2, l * 0.76, w * 0.74, n - 1); } };
    segs.push([64, 200, 66, 168, 7]);
    br(66, 168, -Math.PI / 2 - 0.66, 24, 5.4, 4); br(66, 168, -Math.PI / 2, 30, 5.6, 4); br(66, 168, -Math.PI / 2 + 0.6, 24, 5.4, 4);
    // lacy web behind the branches: soft blobs that follow the branch tips (one group opacity, so no stacking)
    g += `<g${op(0.4)}>` + segs.filter(s => s[4] < 3.2).map(([x0, y0, x1, y1]) => circ((x0 + x1) / 2, (y0 + y1) / 2, 11, fanL)).join('') + '</g>';
    g += segs.map(([x0, y0, x1, y1, w]) => stk(`M${f(x0)} ${f(y0)}L${f(x1)} ${f(y1)}`, fo, w + 2.6)).join('');
    g += segs.map(([x0, y0, x1, y1, w]) => stk(`M${f(x0)} ${f(y0)}L${f(x1)} ${f(y1)}`, fan, w)).join('');
    // a few cross-links make the lace
    for (let i = 0; i < 14; i++) { const a = segs[4 + Math.floor(R() * (segs.length - 4))], c = segs[4 + Math.floor(R() * (segs.length - 4))]; if (Math.hypot(a[2] - c[2], a[3] - c[3]) < 26) g += stk(`M${f(a[2])} ${f(a[3])}L${f(c[2])} ${f(c[3])}`, fan, 1.6, op(0.85)); }
    g += segs.filter(s => s[4] < 2.2).map(s => circ(s[2], s[3], 2, fanL)).join('');
    // giant clam (front view, slightly open, wavy lips)
    const zig = (x0, x1, y, a, n, dir) => { let d = ''; const st = (x1 - x0) / n; for (let i = 0; i < n; i++) { const xa = x0 + i * st, xb = xa + st; void dir; d += `Q${f((xa + xb) / 2)} ${f(y + (i % 2 ? a : -a))} ${f(xb)} ${f(y)}`; } return d; };
    g += pth(`M60 192${zig(60, 150, 192, 7, 8, 1)}C150 210 140 215 104 215C70 215 58 210 60 192Z`, shs, SO(so, 2.6));            // bottom valve
    g += pth(`M62 190${zig(62, 148, 190, 6, 8, 1)}L148 196${zig(148, 62, 196, 6, 8, -1)}Z`, man, SO(mo, 1.6));   // mantle
    for (let i = 0; i < 7; i++) g += circ(70 + i * 12, 193 + (i % 2 ? 1.5 : -1.5), 1.8, manL, op(0.9));
    g += pth(`M58 190C58 160 150 160 150 190${zig(150, 58, 190, 7, 8, -1)}Z`, sh, SO(so, 2.6));                                   // top valve
    for (let i = 1; i < 8; i++) { const x = 58 + i * 11.5; g += stk(`M${f(104 + (x - 104) * 0.3)} ${f(170)}Q${f(x)} ${f(176)} ${f(x)} ${f(186)}`, shs, 1.6, op(0.9)); }
    g += ell(84, 174, 12, 3.4, '#ffffff', op(0.5));
    P.push(g);
  }
  // 2: a friendly small sea turtle resting on a rock (asleep at night)
  {
    const rk = L('#8f9db0'), rks = L('#76849a'), ro = out(rk), moss = L('#7fae86');
    const shl = L('#7fa070'), scu = L('#a6c28a'), sko = out(L('#5c7f56')), skin = L('#9dcbb8'), skins = L('#7fb3a0'), ko = out(L('#6a9c8a')), bel = L('#e6dfb8');
    let g = shadow(64, 0.22);
    // rock
    g += pth('M16 214C10 196 20 174 44 166C66 160 104 160 124 166C146 174 152 196 144 214Z', rk, SO(ro, 3));
    g += pth('M110 166C134 172 148 190 144 214L118 214C128 196 124 180 110 166Z', rks, op(0.6));
    g += ell(46, 182, 12, 4, lt(rk, 0.35), op(0.5));
    g += pth('M30 176Q44 166 60 168Q48 172 40 180Z', moss, op(0.9)) + pth('M100 165Q118 164 130 172Q114 170 104 170Z', moss, op(0.9));
    for (const [x, y] of [[124, 196], [132, 190], [36, 202]]) g += circ(x, y, 3, lt(rk, 0.45), SO(ro, 1.2));           // barnacles
    // back flipper + tail
    g += pth('M122 156C134 156 146 162 148 170C140 172 128 168 118 162Z', skins, SO(ko, 2.2));
    g += pth('M128 150L138 152L128 156Z', skins, SO(ko, 1.6));
    // front flipper draped over the rock edge
    g += pth('M58 152C50 160 38 172 34 184C32 190 40 192 46 186C54 176 62 166 68 158Z', skin, SO(ko, 2.4));
    // belly rim + shell dome
    g += ell(86, 158, 46, 7, bel, SO(sko, 2.2));
    g += pth('M42 156C44 112 128 110 130 156Z', shl, SO(sko, 3));
    // scutes: a centre row + side halves
    for (const [x, y, rx, ry] of [[86, 136, 13, 10], [62, 144, 10, 8], [110, 144, 10, 8], [86, 124, 8, 4]]) g += ell(x, y, rx, ry, scu, SO(sko, 1.6));
    for (let i = 0; i < 9; i++) { const x = 48 + i * 9.5; g += stk(`M${f(x)} ${f(154)}L${f(x + 3)} ${f(150)}`, sko, 1.2, op(0.6)); }
    g += ell(72, 124, 9, 3.4, '#ffffff', op(0.4));
    // neck + round head, looking at the road
    g += pth('M52 150C46 146 40 140 38 132L50 128C54 136 58 142 62 146Z', skin, SO(ko, 2.4));
    g += ell(32, 126, 18, 15, skin, SO(ko, 3));
    g += pth('M18 130C24 140 40 142 48 134C40 138 28 138 18 130Z', skins, op(0.6));
    for (const [x, y, r] of [[38, 116, 2.6], [44, 124, 2], [30, 114, 1.8]]) g += circ(x, y, r, skins);
    g += ell(26, 132, 4.2, 2.4, L('#f4a3a8'), op(0.55));
    if (night) {
      g += stk('M20 123Q25 127 30 123', ko, 2.2) + stk('M17 134Q22 137 27 134', ko, 1.6);
      g += circ(12, 108, 4.2, '#dfeaff', SO('#9fb0e0', 1.1) + op(0.8)) + circ(8, 96, 3, '#dfeaff', SO('#9fb0e0', 1) + op(0.65)) + circ(12, 86, 2, '#dfeaff', op(0.55));
    } else {
      g += ell(24, 122, 5.2, 6.2, '#1f2a3a') + circ(26, 119.5, 2, '#ffffff') + circ(22.5, 124.5, 1, '#ffffff');
      g += stk('M16 134Q21 138 27 134', ko, 1.6);
    }
    P.push(g);
  }
  // 3: party table rock with a cupcake stand and a shell (night: glowing coral)
  {
    const rk = L('#b9a8a6'), rkt = L('#d4c6c0'), rks = L('#9d8b8c'), ro = out(rk), sw = L('#6aa07a');
    const muted = c => mix(L(c), L('#c6c0cc'), 0.32);
    let g = shadow(60);
    // pedestal + table slab
    g += pth('M56 214C58 196 62 176 66 158L96 158C100 176 102 196 104 214Z', rks, SO(ro, 2.6));
    g += pth('M18 152C18 136 142 136 142 152C142 166 18 166 18 152Z', rk, SO(ro, 3));
    g += ell(80, 147, 58, 8, rkt);
    g += ell(46, 158, 10, 2.6, lt(rk, 0.3), op(0.6));
    // seaweed garland along the front edge
    g += stk('M22 156Q36 166 50 158Q64 166 80 159Q96 166 110 158Q124 166 138 156', sw, 2.4);
    for (const x of [36, 64, 96, 124]) g += pth(leafD(x, 163, 100, 9, 3).d, sw, SO(out(sw), 0.8));
    // a little pink starfish on the slab side
    g += starR(128, 160, 5, L('#f2a0b4'));
    const shellC = L('#f6d6cc'), shellO = out(L('#d8a89c'));
    if (night) {
      // glowing coral bush on the table
      const gl = '#a8f0ec', go = '#5aa8b4';
      g = `<defs>${glow('cg', '#9ff0f0', 0.5)}${glow('ct', '#dcfff4', 0.85)}</defs>` + g;
      g += ell(80, 112, 52, 44, 'url(#cg)');
      const R = rng(9), segs = [];
      const br = (x, y, a, l, w, n) => { const x1 = x + Math.cos(a) * l, y1 = y + Math.sin(a) * l; segs.push([x, y, x1, y1, w, n]); if (n > 0) { br(x1, y1, a - 0.4 - R() * 0.25, l * 0.74, w * 0.75, n - 1); br(x1, y1, a + 0.4 + R() * 0.25, l * 0.74, w * 0.75, n - 1); } };
      br(80, 148, -Math.PI / 2 - 0.5, 20, 6, 3); br(80, 148, -Math.PI / 2 + 0.1, 24, 6.4, 3); br(80, 148, -Math.PI / 2 + 0.6, 18, 5.6, 3);
      g += segs.map(([x0, y0, x1, y1, w]) => stk(`M${f(x0)} ${f(y0)}L${f(x1)} ${f(y1)}`, go, w + 2.2)).join('');
      g += segs.map(([x0, y0, x1, y1, w]) => stk(`M${f(x0)} ${f(y0)}L${f(x1)} ${f(y1)}`, gl, w)).join('');
      g += segs.filter(s => s[5] === 0).map(s => circ(s[2], s[3], 6, 'url(#ct)') + circ(s[2], s[3], 2.2, '#f2fffb')).join('');
    } else {
      // two-tier cupcake stand with small, muted cupcakes (scenery, not pickups)
      const plate = L('#eef0f4'), po = out(L('#b8c0cc'));
      const mini = (x, y, cup, fr, top) => {
        let s = pth(`M${f(x - 6)} ${f(y - 10)}L${f(x + 6)} ${f(y - 10)}L${f(x + 4.6)} ${f(y)}L${f(x - 4.6)} ${f(y)}Z`, muted(cup), SO(out(muted(cup)), 1.3));
        s += stk(`M${f(x - 2)} ${f(y - 9)}L${f(x - 1.6)} ${f(y - 1)}M${f(x + 2)} ${f(y - 9)}L${f(x + 1.6)} ${f(y - 1)}`, dk(muted(cup), 0.2), 0.9);
        s += pth(`M${f(x - 7.5)} ${f(y - 10)}C${f(x - 8)} ${f(y - 16)} ${f(x - 3)} ${f(y - 20)} ${f(x)} ${f(y - 21)}C${f(x + 3)} ${f(y - 20)} ${f(x + 8)} ${f(y - 16)} ${f(x + 7.5)} ${f(y - 10)}Z`, muted(fr), SO(out(muted(fr)), 1.3));
        s += circ(x, y - 22.5, 2.4, muted(top), SO(out(muted(top)), 0.9));
        return s;
      };
      g += ell(80, 148, 12, 3, plate, SO(po, 1.6)) + rrect(77.5, 120, 5, 28, 2.4, plate, SO(po, 1.6));
      g += ell(80, 121, 32, 5, plate, SO(po, 1.8));
      g += mini(58, 119, '#6fd3b8', '#ff9ec7', '#e8384f') + mini(102, 119, '#ffc247', '#7a4a2e', '#ff8a3d');
      g += rrect(77.5, 96, 5, 24, 2.4, plate, SO(po, 1.6)) + ell(80, 97, 18, 3.6, plate, SO(po, 1.6));
      g += mini(80, 119, '#a98bf0', '#fff7f0', '#ff9ec7');
      g += mini(80, 95, '#6fd3b8', '#fff7f0', '#e8384f');
      g += ell(68, 120, 6, 1.2, '#ffffff', op(0.6));
    }
    g += scallop(124, 138, 13, shellC, shellO, -10);
    P.push(g);
  }
  return P.map(x => svg(160, 220, x));
}

// ---------- PARTICLES (32x32) ----------
function particles() {
  const P = {};
  const g1 = (id, col, a) => `<defs>${rad(id, [['0', col, a], ['0.55', col, a * 0.5], ['1', col, 0]])}</defs>`;
  P.dust = svg(32, 32, g1('d', '#efe3cf', 0.9) + circ(16, 16, 15, 'url(#d)') + circ(12, 17, 6, '#f6eddc', op(0.7)) + circ(19, 14, 5, '#faf4e8', op(0.7)) + circ(17, 19, 4.5, '#e4d6bf', op(0.6)));
  P.sparkle = svg(32, 32, g1('g', '#ffffff', 0.5) + circ(16, 16, 14, 'url(#g)') + pth(twinkle(16, 16, 13, 0.18), '#ffffff', SO('#fff6dc', 0.8)) + circ(16, 16, 2.6, '#ffffff'));
  P.fish = svg(32, 32,
    pth('M8 16L2 10.5Q4 16 2 21.5Z', '#6f9fd4', SO('#3a6596', 1)) +
    pth('M14 10Q17 6 21 9.5Z', '#6f9fd4', SO('#3a6596', 0.9)) +
    pth('M7 16C10 9.5 21 8.5 27 16C21 23 10 22.5 7 16Z', '#8fb8e4', SO('#3a6596', 1.2)) +
    pth('M8.5 17C12 21.5 21 22 26 17C20 19 13 19 8.5 17Z', '#e6f0fa') +
    stk('M15 11.5Q13.5 16 15 20.5', '#5f8cc0', 0.9, op(0.8)) +
    circ(22, 14.6, 1.9, '#1e2c48') + circ(22.6, 14, 0.7, '#ffffff') + ell(19, 12, 3, 1, '#ffffff', op(0.6)));
  P.plankton = svg(32, 32, g1('p', '#eaf6ff', 0.75) + circ(16, 16, 12, 'url(#p)') + circ(16, 16, 3.4, '#f4fbff', op(0.9)) + circ(15, 15, 1.2, '#ffffff'));
  P.bubble = svg(32, 32, circ(16, 16, 12, '#dff4ff', ' fill-opacity="0.18"' + SO('#ffffff', 1.6) + ' stroke-opacity="0.8"') +
    stk('M9.5 13A7.5 7.5 0 0 1 15 8.4', '#ffffff', 2, op(0.85)) + circ(20.5, 20.5, 1.4, '#ffffff', op(0.5)));
  {
    const lf = leafD(5, 27, -48, 25, 6.5);
    let s = pth(lf.d, '#6aa66c', SO('#3d7048', 1.3)) + pth(lf.half, '#548f58', op(0.6)) + stk(lf.vein, '#c4e6b4', 0.9);
    s += circ(7, 25, 2.4, '#a8c36a', SO('#3d7048', 0.9));
    P.kelp = svg(32, 32, s);
  }
  P.star = svg(32, 32, g1('t', '#fff3c4', 0.5) + circ(16, 16, 15, 'url(#t)') + starR(16, 16.8, 10, '#fff1bf') + circ(14, 14, 1.6, '#ffffff', op(0.9)));
  P.glow = svg(32, 32, `<defs>${rad('w', [['0', '#fff4c4', 0.95], ['0.3', '#c8f6e8', 0.55], ['1', '#9fe8ff', 0]])}</defs>` + circ(16, 16, 15, 'url(#w)') + circ(16, 16, 3.4, '#fff8dc') + circ(15.2, 15.2, 1.3, '#ffffff'));
  {
    let s = '';
    for (const [x, y, r] of [[11, 19, 7], [21, 18, 7.5], [16, 11, 6], [24, 9, 3.4], [7, 10, 2.8], [15, 25, 3]]) {
      s += circ(x, y, r, '#e6f6ff', ' fill-opacity="0.35"' + SO('#ffffff', 1.3) + ' stroke-opacity="0.9"');
      s += stk(`M${f(x - r * 0.6)} ${f(y - r * 0.2)}A${f(r * 0.65)} ${f(r * 0.65)} 0 0 1 ${f(x - r * 0.1)} ${f(y - r * 0.65)}`, '#ffffff', Math.max(0.8, r * 0.22), op(0.9));
    }
    P.puff = svg(32, 32, s);
  }
  P.ring = svg(32, 32, circ(16, 16, 12.5, 'none', SO('#ffffff', 2.2)) + circ(16, 16, 9.5, 'none', SO('#ffffff', 0.8) + op(0.45)));
  return P;
}

// ---------- write everything ----------
const KEYS = ['skyTop', 'skyBottom', 'floorFar', 'floorNear', 'path', 'pathEdge', 'divider', 'vig', 'haze', 'dark'];
const pal = {};
for (const b of BI) {
  write(`levels/${b}/sky.svg`, sky(b));
  write(`levels/${b}/far.svg`, far(b));
  props(b).forEach((p, i) => write(`levels/${b}/prop_${i}.svg`, p));
  Z[b].haze = Z[b].skyBottom;   // haze is unused now; DESIGN §4.2 keeps the key = skyBottom
  pal[b] = Object.fromEntries(KEYS.map(k => [k, Z[b][k]]));
}
write('levels/palette.json', JSON.stringify(pal, null, 2) + '\n');
const PT = particles();
for (const [k, v] of Object.entries(PT)) write(`particles/${k}.svg`, v);
// remove the dino-valley leftovers from the fork
for (const n of ['dragonfly', 'pollen', 'mist', 'leaf', 'firefly']) fs.rmSync(path.join(OUT, 'particles', n + '.svg'), { force: true });
console.log(`wrote ${BI.length * 6} level files + palette.json + ${Object.keys(PT).length} particles to ${OUT}`);
