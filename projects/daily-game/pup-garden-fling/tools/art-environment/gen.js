#!/usr/bin/env node
// Environment art generator for Tinker's Puddle Fling — the four floors of Puddle Tower (original, hand-written SVG; no deps).
// Writes into game/assets/default/:
//   levels/<zone>/sky.svg     960x540  back wall / rainy sky, cover-fit (play band calm, HUD corners quiet)
//   levels/<zone>/far.svg     960x300  far layer on the horizon line y 300, tileable, transparent above (parallax 0.3)
//   levels/<zone>/near.svg    960x200  near details on the line y 200, tileable, ≤ ~120 px tall over most of the width (parallax 0.6)
//   levels/<zone>/ground.svg  960x240  the floor from the top line y 20 down, tileable (parallax 1)
//   levels/palette.json       per zone { skyTop, skyBottom, ground, ink, bar }
//   particles/*.svg           32x32 sprites (drop streak ripple splash petal leaf mote mist sparkle star puff spark glow shell)
// zones: shed (Potting Shed) | fern (Fern Glasshouse) | pond (Lily Pond Balcony) | roof (Rooftop Rain Garden).
// Contract: docs/DESIGN.md §3–§5.  Usage: node gen.js [assetsDir]
// Screen mapping at 960x540 (unit 60): floor line (world y 0) = screen y 468; sky cover-fit to y 488 (sky art y = screen y + 52);
// far art y 0..300 = screen 92..392; near art y 0..200 = screen 262..462; ground art y 20 = screen 468.
// It never writes the character files (tinker_*, shell*, dock, sling, hill, cloudlet_*, heart*, icon, grav_*).
'use strict';
const fs = require('fs');
const path = require('path');
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../game/assets/default'));

// ---------- helpers ----------
const f = n => (Math.round(n * 10) / 10).toString();
const svg = (w, h, body, defs = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
  (defs ? `<defs>${defs}</defs>` : '') + body + `</svg>\n`;
function write(rel, text) {
  const p = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, text);
}
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hx = c => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const toHex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const dk = (c, k = 0.78) => toHex(hx(c).map(v => v * k));            // outline / shade: darker shade of the fill
const lt = (c, k = 0.3) => toHex(hx(c).map(v => v + (255 - v) * k)); // highlight
const mix = (a, b, t) => { const A = hx(a), B = hx(b); return toHex(A.map((v, i) => v * (1 - t) + B[i] * t)); };
const W = 960;
// place markup (drawn around 0,0, half-width r) at x and again at x±W where it crosses the tile edge -> seamless
function wrap(x, y, r, markup) {
  let out = '';
  for (const dx of [0, -W, W]) {
    const X = x + dx;
    if (X + r < 0 || X - r > W) continue;
    out += `<g transform="translate(${f(X)} ${f(y)})">${markup}</g>`;
  }
  return out;
}
const vgrad = (id, stops) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">` +
  stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('') + `</linearGradient>`;
const radial = (id, color, a0, mid) => `<radialGradient id="${id}"><stop offset="0" stop-color="${color}" stop-opacity="${a0}"/>` +
  (mid ? `<stop offset="${mid[0]}" stop-color="${color}" stop-opacity="${mid[1]}"/>` : '') +
  `<stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`;
// periodic ridge: every term has an integer number of periods over W -> seamless
function ridgeY(base, terms) {
  return x => {
    let y = base;
    for (const [amp, n, ph, pow] of terms) {
      const s = Math.sin(Math.PI * 2 * n * x / W + ph);
      y -= pow ? amp * Math.pow(Math.abs(s), pow) : amp * s;
    }
    return y;
  };
}
// ridge drawn 3x wide (-W..2W) so its outline has no break at the tile edge; clipped by the viewBox
function ridge(base, terms, bottom, col, sw = 3, step = 4) {
  const Y = ridgeY(base, terms);
  let d = '';
  for (let x = -W; x <= 2 * W; x += step) d += (x === -W ? 'M' : 'L') + f(x) + ' ' + f(Y(x));
  d += `L${2 * W} ${bottom + 10} L${-W} ${bottom + 10} Z`;
  return `<path d="${d}" fill="${col}"${sw ? ` ${stroke(col, sw)}` : ''}/>`;
}
const stroke = (c, w = 3) => `stroke="${dk(c)}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
const P = pts => pts.map((p, i) => (i ? 'L' : 'M') + f(p[0]) + ' ' + f(p[1])).join('') + 'Z';

// ---------- palette ----------
// skyTop/skyBottom: back-wall / sky gradient ends (fallback); ground: colour below the ground tile; ink: HUD text; bar: light HUD pill.
const PALETTE = {
  shed: { skyTop: '#5f4637', skyBottom: '#a6866c', ground: '#6a4f3d', ink: '#4a3326', bar: '#fbf3e8' },
  fern: { skyTop: '#4f7c74', skyBottom: '#a9c8ba', ground: '#8b9f92', ink: '#22453e', bar: '#f0f8f3' },
  pond: { skyTop: '#55687f', skyBottom: '#a9b7c0', ground: '#56717a', ink: '#25374a', bar: '#f1f5f9' },
  roof: { skyTop: '#6b7290', skyBottom: '#cdc6c6', ground: '#8a867e', ink: '#33364b', bar: '#f7f4f6' }
};

// ---------- shared little props ----------
// fern frond: tapered, zig-zag-leafleted blade from (0,0) along angle a (deg, 0 = right, -90 = up), bending by `bend`
function frond(len, a, bend, col, sw = 2) {
  const n = 14, L = [], R = [];
  const rad = a * Math.PI / 180;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const ang = rad + bend * t * t;
    // integrate the centreline
    const cx = Math.cos(rad) * len * t + (Math.cos(ang) - Math.cos(rad)) * len * t * 0.5;
    const cy = Math.sin(rad) * len * t + (Math.sin(ang) - Math.sin(rad)) * len * t * 0.5;
    const w = len * 0.17 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.08)), 0.8) * (i % 2 ? 1 : 0.45) + (i === 0 ? 1.5 : 0);
    const nx = -Math.sin(ang), ny = Math.cos(ang);
    L.push([cx + nx * w, cy + ny * w]);
    R.unshift([cx - nx * w, cy - ny * w]);
  }
  return `<path d="${P(L.concat(R))}" fill="${col}" stroke="${dk(col, 0.85)}" stroke-width="${sw}" stroke-linejoin="round"/>`;
}
function fernClump(R, size, col, nfr = 7, sw = 2) {
  let s = '';
  for (let i = 0; i < nfr; i++) {
    const a = -165 + (150 * (i + 0.5)) / nfr + (R() - 0.5) * 14;
    const bend = (a < -90 ? -1 : 1) * (0.5 + R() * 0.5);
    const c = i % 2 ? col : mix(col, '#ffffff', 0.08);
    s += frond(size * (0.75 + R() * 0.35) * (1 - Math.abs(a + 90) / 260), a, bend, c, sw);
  }
  return s;
}
// plant pot (trapezoid + rim), bottom at 0
const pot = (w, h, c) => `<path d="${P([[-w / 2, -h * 0.82], [w / 2, -h * 0.82], [w * 0.38, 0], [-w * 0.38, 0]])}" fill="${c}" ${stroke(c, 2.5)}/>` +
  `<path d="${P([[w * 0.1, -h * 0.82], [w / 2, -h * 0.82], [w * 0.38, 0], [w * 0.05, 0]])}" fill="${dk(c, 0.9)}"/>` +
  `<rect x="${f(-w / 2 - 3)}" y="${f(-h)}" width="${f(w + 6)}" height="${f(h * 0.2)}" rx="2" fill="${lt(c, 0.12)}" ${stroke(c, 2.5)}/>`;
const sprout = (h, c) => `<path d="M0 0 V${-h}" stroke="${dk(c)}" stroke-width="2.5" stroke-linecap="round"/>` +
  `<path d="M0 ${-h * 0.7} q-12 -6 -14 -16 q12 2 14 16Z M0 ${-h} q10 -8 14 -18 q-12 0 -14 18Z" fill="${c}" ${stroke(c, 2)}/>`;

// ======================================================================
// SKIES (960x540, opaque). Visible ≈ art y 52..488. Play band (screen 100..420) = art y 152..472: big soft shapes only.
// HUD corners (screen 0..200 / 760..960 x 0..80) = art x <200 / >760, y 52..132: flat, no detail.
// ======================================================================
const SH = 540;
const inHud = (x, y, pad = 15) => y < 132 + pad && (x < 200 + pad || x > 760 - pad);

function skyShed() {
  const R = rng(11);
  let b = '', defs = '';
  // vertical wood planks
  const cols = ['#8d6c55', '#93725a', '#8a6952', '#90705a'];
  for (let i = 0; i < 15; i++) {
    const x = i * 64;
    b += `<rect x="${x}" y="0" width="64" height="${SH}" fill="${cols[i % 4]}"/>`;
    // a soft grain line or two and a joint
    b += `<path d="M${x + 18 + R() * 10} 60 q4 120 -2 260 q-4 80 3 200" fill="none" stroke="${dk(cols[i % 4], 0.93)}" stroke-width="2" opacity=".8"/>`;
    const jy = 140 + R() * 300;
    b += `<path d="M${x + 2} ${f(jy)} H${x + 62}" stroke="#76594a" stroke-width="2"/>`;
    if (!inHud(x + 32, jy)) b += `<circle cx="${x + 8}" cy="${f(jy - 7)}" r="2" fill="#6e5344"/><circle cx="${x + 56}" cy="${f(jy - 7)}" r="2" fill="#6e5344"/>`;
  }
  for (let i = 1; i < 15; i++) b += `<rect x="${i * 64 - 1.5}" y="0" width="3" height="${SH}" fill="#715444"/>`;
  // window (art y 96..330 = screen 44..278), centred
  defs += vgrad('glass', [[0, '#7f909b'], [1, '#aab6b7']]);
  defs += `<clipPath id="gc"><rect x="306" y="104" width="348" height="218"/></clipPath>`;
  b += `<rect x="288" y="86" width="384" height="254" rx="4" fill="#ad8f73" ${stroke('#ad8f73', 3)}/>`;
  b += `<rect x="306" y="104" width="348" height="218" fill="url(#glass)"/>`;
  let view = '';
  // outside: misty garden in the rain
  view += ridge(262, [[10, 3, 0.4], [7, 7, 1.1], [14, 5, 2, 1.5]], 330, '#93a3a3', 0);
  view += ridge(292, [[8, 4, 1.4], [9, 9, 0.2, 1.4]], 330, '#869a94', 0);
  for (let i = 0; i < 46; i++) { const x = 300 + R() * 380, y = 100 + R() * 220; view += `<path d="M${f(x)} ${f(y)} l-6 22" stroke="#dfe7ea" stroke-width="1.5" stroke-linecap="round" opacity=".45"/>`; }
  for (let i = 0; i < 26; i++) {
    const x = 312 + R() * 336, y = 110 + R() * 200, r = 2 + R() * 2.5;
    view += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(r)}" ry="${f(r * 1.3)}" fill="#cbd6da" opacity=".7"/><circle cx="${f(x - r * 0.3)}" cy="${f(y - r * 0.4)}" r="${f(r * 0.35)}" fill="#f2f6f7" opacity=".8"/>`;
    if (R() < 0.35) view += `<path d="M${f(x)} ${f(y + r)} v${f(10 + R() * 20)}" stroke="#cbd6da" stroke-width="1.5" opacity=".5"/>`;
  }
  b += `<g clip-path="url(#gc)">${view}</g>`;
  // muntins and sill
  b += `<rect x="418" y="104" width="10" height="218" fill="#ad8f73" ${stroke('#ad8f73', 2)}/><rect x="532" y="104" width="10" height="218" fill="#ad8f73" ${stroke('#ad8f73', 2)}/>`;
  b += `<rect x="306" y="208" width="348" height="10" fill="#ad8f73" ${stroke('#ad8f73', 2)}/>`;
  b += `<rect x="276" y="336" width="408" height="16" rx="3" fill="#b89b80" ${stroke('#b89b80', 3)}/><rect x="280" y="348" width="400" height="5" fill="#94775f"/>`;
  // warm lamp glow + beam (hanging lamp at x 232, art y 140..190 = screen 88..138)
  defs += radial('lamp', '#ffd9a0', 0.5, [0.35, 0.22]);
  defs += `<linearGradient id="beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe3b5" stop-opacity=".28"/><stop offset="1" stop-color="#ffe3b5" stop-opacity="0"/></linearGradient>`;
  b += `<path d="M206 184 L258 184 L470 500 L-10 500 Z" fill="url(#beam)"/>`;
  b += `<circle cx="232" cy="200" r="330" fill="url(#lamp)"/>`;
  b += `<path d="M232 0 V142" stroke="#4f3a2f" stroke-width="3"/>`;
  b += `<path d="M216 140 L248 140 L274 182 L190 182 Z" fill="#6f8274" ${stroke('#6f8274', 3)}/><path d="M232 140 L248 140 L274 182 L236 182 Z" fill="#617366"/>`;
  b += `<ellipse cx="232" cy="185" rx="12" ry="7" fill="#fff2d2" stroke="#e8cf9c" stroke-width="2"/>`;
  // wainscot rail low on the wall (mostly behind the far bench)
  b += `<rect x="0" y="440" width="960" height="100" fill="#7c5e4a"/><rect x="0" y="436" width="960" height="8" fill="#9b7c63"/>`;
  // top darkening keeps the HUD corners calm
  defs += vgrad('topdk', [[0, '#3a2a21', 0.6], [0.3, '#3a2a21', 0.12], [0.6, '#3a2a21', 0]]);
  b += `<rect width="960" height="${SH}" fill="url(#topdk)"/>`;
  return svg(960, SH, b, defs);
}

function skyFern() {
  const R = rng(22);
  let b = '', defs = '';
  defs += vgrad('sk', [[0, '#4f7c74'], [0.55, '#7fa99c'], [1, '#b4d0c2']]);
  defs += radial('mist', '#eef7f2', 0.45);
  b += `<rect width="960" height="${SH}" fill="url(#sk)"/>`;
  // soft foliage seen through the glass (very misty)
  b += ridge(420, [[22, 3, 0.3], [16, 7, 1.2, 1.3], [10, 13, 2.1]], SH, '#8fb3a4', 0);
  b += ridge(452, [[14, 5, 2.1], [12, 11, 0.4, 1.5]], SH, '#86ab9b', 0);
  for (const [x, y, r] of [[160, 330, 260], [520, 270, 300], [860, 360, 240], [380, 470, 280]]) b += `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#mist)"/>`;
  // glasshouse frame: white bars, lower opacity in the top corners
  const bar = '#e7f0ea';
  let frame = '';
  for (let x = 0; x <= 960; x += 120) frame += `<rect x="${x - 4}" y="40" width="8" height="${SH}" fill="${bar}"/>`;
  for (const y of [200, 372]) frame += `<rect x="0" y="${y - 3}" width="960" height="6" fill="${bar}"/>`;
  b += `<g opacity=".42">${frame}</g>`;
  // roof beam with gentle arch braces, top (art y 40..60 = above screen 8)
  b += `<rect x="0" y="34" width="960" height="14" fill="${bar}" opacity=".5"/>`;
  for (let x = 0; x < 960; x += 120) b += `<path d="M${x + 4} 48 Q${x + 60} 92 ${x + 116} 48" fill="none" stroke="${bar}" stroke-width="5" opacity=".35"/>`;
  // raindrops and drip trails on the glass
  for (let i = 0; i < 120; i++) {
    const x = R() * 960, y = 60 + R() * 420; if (inHud(x, y)) continue;
    const r = 1.5 + R() * 2.5;
    b += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(r)}" ry="${f(r * 1.25)}" fill="#e4f0ec" opacity=".38"/>`;
    if (R() < 0.25) b += `<path d="M${f(x)} ${f(y + r)} v${f(12 + R() * 34)}" stroke="#e4f0ec" stroke-width="1.4" opacity=".28" stroke-linecap="round"/>`;
  }
  // two hanging baskets (chains from the top, baskets at art y ~150 = screen ~98), trailing ferns
  for (const [x, s] of [[352, 0.85], [612, 0.75]]) {
    const by = 128;
    b += `<path d="M${x} 40 L${x - 26 * s} ${by} M${x} 40 L${x + 26 * s} ${by}" stroke="#6d7d76" stroke-width="2" opacity=".8"/>`;
    let fr = '';
    for (const [a, l] of [[105, 54], [80, 46], [125, 40], [60, 34], [140, 30]]) fr += frond(l * s, a, (a > 90 ? 0.5 : -0.5), '#7ea27d', 2);
    for (const [a, l] of [[-120, 30], [-60, 28], [-90, 26]]) fr += frond(l * s, a, 0.4, '#86aa83', 2);
    b += `<g transform="translate(${x} ${by})">${fr}</g>`;
    b += `<path d="M${f(x - 32 * s)} ${by} Q${x} ${f(by + 34 * s)} ${f(x + 32 * s)} ${by} Z" fill="#a1896a" ${stroke('#a1896a', 2.5)}/>`;
    b += `<path d="M${f(x - 24 * s)} ${by + 7} Q${x} ${f(by + 22 * s)} ${f(x + 24 * s)} ${by + 7}" fill="none" stroke="#8b745a" stroke-width="2"/>`;
  }
  // a calm veil near the top corners
  defs += vgrad('veil', [[0, '#3f6b63', 0.55], [0.25, '#3f6b63', 0.1], [0.5, '#3f6b63', 0]]);
  b += `<rect width="960" height="${SH}" fill="url(#veil)"/>`;
  return svg(960, SH, b, defs);
}

// soft flat cloud bank (wraps horizontally so the sky can be any width)
function cloudBank(R, y, n, rx, ry, col, a) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const x = (i + R() * 0.6) * (960 / n), w = rx * (0.7 + R() * 0.6), h = ry * (0.7 + R() * 0.6);
    s += `<ellipse cx="${f(x)}" cy="${f(y + (R() - 0.5) * ry)}" rx="${f(w)}" ry="${f(h)}"/>`;
  }
  return `<g fill="${col}" opacity="${a}">${s}</g>`;
}
function skyPond() {
  const R = rng(33);
  let b = '', defs = '';
  defs += vgrad('sk', [[0, '#55687f'], [0.6, '#8194a6'], [1, '#b2bfc6']]);
  b += `<rect width="960" height="${SH}" fill="url(#sk)"/>`;
  b += cloudBank(R, 70, 7, 170, 50, '#4c5e75', 0.55);
  b += cloudBank(R, 150, 6, 190, 45, '#6c7f95', 0.45);
  b += cloudBank(R, 250, 5, 220, 40, '#8b9caf', 0.35);
  b += cloudBank(R, 380, 6, 200, 34, '#a5b3bf', 0.4);
  // pale misty horizon glow
  defs += vgrad('hz', [[0, '#c4cfd3', 0], [1, '#c4cfd3', 0.6]]);
  b += `<rect x="0" y="360" width="960" height="180" fill="url(#hz)"/>`;
  // very faint distant hills
  b += ridge(450, [[14, 2, 0.5], [10, 5, 1.7], [6, 9, 0.2]], SH, '#9aaab3', 0);
  // faint rain haze strokes (big, low-contrast diagonal veils)
  for (let i = 0; i < 9; i++) { const x = R() * 1100 - 80; b += `<path d="M${f(x)} 120 l-60 360" stroke="#c9d3da" stroke-width="${f(30 + R() * 40)}" opacity=".06" stroke-linecap="round"/>`; }
  return svg(960, SH, b, defs);
}

function skyRoof() {
  const R = rng(44);
  let b = '', defs = '';
  defs += vgrad('sk', [[0, '#6b7290'], [0.55, '#a3a3b4'], [1, '#d3cbc8']]);
  b += `<rect width="960" height="${SH}" fill="url(#sk)"/>`;
  // a warm break in the clouds low on the right, where the rainbow lives
  defs += radial('warm', '#f2e2cf', 0.55);
  b += `<ellipse cx="640" cy="430" rx="420" ry="190" fill="url(#warm)"/>`;
  // soft rainbow: pastel, translucent bands, centred low-right; top of the arc at art y 190 (screen 138)
  const cx = 640, cy = 560, r0 = 370;
  const bands = ['#d9b4ad', '#dcc4a6', '#dcd6a8', '#b5c8a8', '#a9bcc8', '#bcb0cc'];
  defs += `<clipPath id="rb"><rect x="0" y="0" width="960" height="540"/></clipPath>`;
  defs += vgrad('rbfade', [[0, '#ffffff', 1], [0.55, '#ffffff', 1], [1, '#ffffff', 0]]);
  defs += `<mask id="rbm"><rect x="0" y="0" width="960" height="540" fill="url(#rbfade)"/></mask>`;
  let rb = '';
  bands.forEach((c, i) => { rb += `<circle cx="${cx}" cy="${cy}" r="${r0 - i * 11}" fill="none" stroke="${c}" stroke-width="11"/>`; });
  b += `<g opacity=".5" mask="url(#rbm)">${rb}</g>`;
  // clouds (flat banks), darker on top so the HUD corners stay calm
  b += cloudBank(R, 66, 7, 170, 48, '#5f6684', 0.55);
  b += cloudBank(R, 140, 6, 160, 36, '#7d829d', 0.4);
  b += cloudBank(R, 300, 4, 130, 24, '#c3c0c8', 0.35);
  // distant town haze line
  b += ridge(462, [[8, 3, 0.2], [6, 11, 1.3]], SH, '#b6b3ba', 0);
  return svg(960, SH, b, defs);
}

// ======================================================================
// FAR (960x300): horizon line y 300 (= screen 392), transparent above, tileable, hazy & low-contrast. Parallax 0.3.
// ======================================================================
const FH = 300;
function farShed() {
  const R = rng(101);
  let b = '';
  // potting bench along the wall: top at y 262, front panel to 300
  b += `<rect x="-10" y="262" width="980" height="12" fill="#a3846a" ${stroke('#a3846a', 3)}/>`;
  b += `<rect x="-10" y="274" width="980" height="30" fill="#7a5d49"/>`;
  for (let x = 0; x < 960; x += 160) b += `<rect x="${x + 76}" y="276" width="8" height="26" fill="#6b5141"/>`;
  // long wall shelf with brackets at y 205 (= screen 297)
  b += `<rect x="-10" y="192" width="980" height="16" rx="3" fill="#b89b80" ${stroke('#b89b80', 3)}/><rect x="-10" y="204" width="980" height="5" fill="#94775f"/>`;
  for (let x = 120; x < 960; x += 240) b += `<path d="M${x - 4} 209 h10 v26 l-10 -6 Z" fill="#8d705a" ${stroke('#8d705a', 2)}/>`;
  // items on the shelf (bottoms at 205): pots, seed packets, jars, sprouts — muted, staying below y ~150 (screen 242)
  const pk = ['#c7b78f', '#a9b59d', '#b8a8b2', '#c0bd9a', '#a7b2b8'];
  const potC = ['#a49c8c', '#9ea79a', '#ad9682', '#99a3a3'];
  const items = [];
  let x = 18;
  while (x < 930) { items.push(x); x += 74 + R() * 40; }
  for (const ix of items) {
    const k = R();
    let m;
    if (k < 0.32) { const c = potC[Math.floor(R() * potC.length)], w = 26 + R() * 10, h = 22 + R() * 8; m = pot(w, h, c) + (R() < 0.7 ? `<g transform="translate(0 ${f(-h)})">${sprout(10 + R() * 12, '#93a883')}</g>` : ''); }
    else if (k < 0.62) {
      const c = pk[Math.floor(R() * pk.length)], w = 20, h = 30, rot = (R() - 0.5) * 16;
      m = `<g transform="rotate(${f(rot)})"><rect x="-10" y="${-h}" width="${w}" height="${h}" rx="2" fill="${c}" ${stroke(c, 2)}/><rect x="-10" y="${-h}" width="${w}" height="6" fill="${dk(c, 0.9)}"/>` +
        `<circle cx="0" cy="${-h * 0.45}" r="4.5" fill="${lt(c, 0.45)}"/><circle cx="0" cy="${-h * 0.45}" r="1.8" fill="${dk(c, 0.85)}"/></g>`;
    } else if (k < 0.82) {
      const h = 26 + R() * 10;
      m = `<rect x="-10" y="${f(-h)}" width="20" height="${f(h)}" rx="5" fill="#c3cbc5" opacity=".75" ${stroke('#a9b3ad', 2)}/><rect x="-11" y="${f(-h - 5)}" width="22" height="6" rx="2" fill="#8f8577"/>` +
        `<rect x="-6" y="${f(-h * 0.55)}" width="12" height="${f(h * 0.45)}" rx="3" fill="#a99a7d" opacity=".8"/>`;
    } else { m = `<path d="M-14 0 Q-16 -18 -6 -22 L6 -22 Q16 -18 14 0 Z" fill="#b5a17f" ${stroke('#b5a17f', 2)}/><path d="M-6 -22 Q0 -30 6 -22" fill="none" stroke="#9a8667" stroke-width="2"/>`; }
    b += wrap(ix, 192, 30, `<g opacity=".72">${m}</g>`);
  }
  // hanging tools on the wall between shelf and bench: trowel and fork silhouettes, very soft
  for (const tx of [60, 300, 540, 780]) b += wrap(tx + 40, 226, 20, `<path d="M0 0 v18" stroke="#7d6250" stroke-width="3"/><path d="M-7 18 h14 l-3 16 q-4 6 -8 0 Z" fill="#8f8a80" opacity=".8"/>`);
  return svg(960, FH, b);
}
function farFern() {
  const R = rng(202);
  let b = '';
  // back row: tall misty fern / palm clumps
  for (let i = 0; i < 8; i++) {
    const x = i * 120 + 30 + R() * 50;
    b += wrap(x, 300, 140, `<g opacity=".75">${fernClump(R, 150 + R() * 30, '#8db0a2', 8, 1)}</g>`);
  }
  b += ridge(278, [[8, 6, 0.5], [6, 13, 1.4]], 300, '#88a99b', 0);
  // front row: staging bench with mid-size ferns
  b += `<rect x="-10" y="250" width="980" height="9" fill="#9fb0a6" ${stroke('#9fb0a6', 2)}/>`;
  for (let x = 40; x < 960; x += 160) b += `<rect x="${x}" y="259" width="7" height="41" fill="#8a9c92"/>`;
  for (let i = 0; i < 10; i++) {
    const x = i * 96 + 20 + R() * 50, c = ['#9eaea6', '#a8b0a0', '#93a6a2'][i % 3];
    b += wrap(x, 250, 80, `<g transform="translate(0 -24)">${fernClump(R, 70 + R() * 20, '#7c9f90', 7, 1.2)}</g>` + pot(30, 24, c));
  }
  return svg(960, FH, b);
}
function farPond() {
  const R = rng(303);
  let b = '';
  // back tree line, bluish mist
  b += ridge(190, [[14, 2, 0.4], [10, 5, 1.9]], 300, '#8798a3', 0);
  for (let i = 0; i < 16; i++) { const x = i * 60 + R() * 30, r = 30 + R() * 22, y = 196 - 18 * Math.sin(Math.PI * 4 * x / W + 0.4) - R() * 20; b += wrap(x, y, r + 2, `<circle r="${f(r)}" fill="#8798a3"/>`); }
  // poplars poking above the middle row
  for (const px of [90, 330, 610, 820]) b += wrap(px, 222, 24, `<ellipse cx="0" cy="-40" rx="18" ry="64" fill="#7a8f95" ${stroke('#7a8f95', 2)}/>`);
  // mid hedge/tree row
  b += ridge(205, [[16, 3, 1.7], [18, 12, 0.2, 1.5], [9, 23, 1.1]], 300, '#728b8b', 2);
  // front round trees + hedge along the far pond shore
  for (let i = 0; i < 9; i++) {
    const x = i * 106.67 + R() * 40, r = 26 + R() * 16;
    b += wrap(x, 262, r + 20, `<circle cx="-14" cy="${f(-r * 0.4)}" r="${f(r * 0.8)}" fill="#6a8580"/><circle cx="10" cy="${f(-r * 0.6)}" r="${f(r)}" fill="#6a8580" ${stroke('#6a8580', 2)}/><path d="M10 ${f(-r * 0.6 + 4)} a${f(r * 0.7)} ${f(r * 0.7)} 0 0 0 ${f(r * 0.7)} ${f(-r * 0.3)}" fill="none" stroke="#5c7570" stroke-width="2"/>`);
  }
  b += ridge(266, [[5, 8, 0.4], [4, 19, 1.7]], 300, '#65807a', 2);
  // the far shore water glint
  b += `<rect x="-10" y="290" width="980" height="12" fill="#8ea3ab"/>`;
  for (let i = 0; i < 12; i++) b += `<path d="M${f(i * 80 + R() * 40)} 295 h${f(16 + R() * 20)}" stroke="#b6c4ca" stroke-width="2" stroke-linecap="round" opacity=".7"/>`;
  return svg(960, FH, b);
}
function farRoof() {
  const R = rng(404);
  let b = '';
  // back skyline: simple blocks, hazy
  let x = 0;
  const backW = [70, 90, 60, 110, 80, 70, 100, 60, 90, 70, 80, 80];   // sums to 960
  for (const w of backW) {
    const h = 110 + R() * 70, c = '#9a9db0';
    if (R() < 0.5) b += `<path d="${P([[x, 300], [x, 300 - h], [x + w / 2, 300 - h - 26], [x + w, 300 - h], [x + w, 300]])}" fill="${c}"/>`;
    else b += `<rect x="${x}" y="${f(300 - h)}" width="${w}" height="${f(h)}" fill="${c}"/>`;
    x += w;
  }
  // front houses: pitched roofs, chimneys, dim windows
  x = 0;
  const frontW = [130, 110, 150, 120, 140, 100, 110, 100];   // sums to 960
  const haze = c => mix(c, '#a9a8b8', 0.35);
  const wall = ['#8e8790', '#857f8c', '#938b8a', '#80808f'].map(haze), roofC = ['#6d7690', '#76708a', '#6a7885', '#7a7288'].map(haze);
  frontW.forEach((w, i) => {
    const h = 70 + R() * 50, top = 300 - h, rh = 26 + R() * 18, wc = wall[i % 4], rc = roofC[(i + 1) % 4];
    let s = '';
    // chimney
    const chx = x + w * (0.2 + R() * 0.5);
    s += `<rect x="${f(chx)}" y="${f(top - rh - 10)}" width="14" height="${f(rh + 10)}" fill="${mix(wc, '#9a7d72', 0.4)}" ${stroke(wc, 2)}/><rect x="${f(chx - 2)}" y="${f(top - rh - 14)}" width="18" height="6" fill="${dk(wc, 0.85)}"/>`;
    s += `<rect x="${x + 3}" y="${f(top)}" width="${w - 6}" height="${f(h + 5)}" fill="${wc}" ${stroke(wc, 2.5)}/>`;
    s += `<path d="${P([[x - 2, top + 2], [x + w / 2, top - rh], [x + w + 2, top + 2]])}" fill="${rc}" ${stroke(rc, 2.5)}/>`;
    s += `<path d="${P([[x + w / 2, top - rh], [x + w + 2, top + 2], [x + w / 2, top + 2]])}" fill="${dk(rc, 0.92)}"/>`;
    // windows: a couple dim warm, others slate
    for (let wy = top + 14; wy < 280; wy += 30) for (let wx = x + 14; wx < x + w - 24; wx += 30) {
      const lit = R() < 0.12;
      s += `<rect x="${f(wx)}" y="${f(wy)}" width="12" height="15" rx="1.5" fill="${lit ? '#d6c9ad' : dk(wc, 0.9)}" opacity="${lit ? 0.6 : 0.7}"/>`;
    }
    b += s;
    x += w;
  });
  return svg(960, FH, b);
}

// ======================================================================
// NEAR (960x200): line y 200 (= screen 462), tileable, ≤ 120 px tall over most of the width. Parallax 0.6.
// ======================================================================
const NH = 200;
function nearShed() {
  let b = '';
  const sack = (c) => `<path d="M-30 0 Q-36 -40 -22 -64 Q-18 -72 -10 -74 L10 -74 Q18 -72 22 -64 Q36 -40 30 0 Z" fill="${c}" ${stroke(c, 3)}/>` +
    `<path d="M4 -74 Q20 -66 24 -40 Q28 -18 30 0 L10 0 Q16 -40 4 -74 Z" fill="${dk(c, 0.9)}"/>` +
    `<path d="M-12 -74 Q0 -84 12 -74 L8 -66 Q0 -70 -8 -66 Z" fill="${dk(c, 0.92)}" ${stroke(c, 2)}/><path d="M-12 -40 h24" stroke="${dk(c, 0.85)}" stroke-width="2"/>`;
  const crate = (c) => `<rect x="-46" y="-58" width="92" height="58" rx="3" fill="${c}" ${stroke(c, 3)}/>` +
    `<path d="M-44 -38 H44 M-44 -19 H44" stroke="${dk(c, 0.85)}" stroke-width="2.5"/><rect x="-46" y="-58" width="10" height="58" fill="${dk(c, 0.9)}"/><rect x="36" y="-58" width="10" height="58" fill="${dk(c, 0.9)}"/>`;
  const can = (c) => `<path d="M-28 0 L-24 -54 L24 -54 L28 0 Z" fill="${c}" ${stroke(c, 3)}/><path d="M4 -54 L24 -54 L28 0 L8 0 Z" fill="${dk(c, 0.92)}"/>` +
    `<path d="M22 -42 L56 -74" stroke="${dk(c)}" stroke-width="8" stroke-linecap="round"/><path d="M22 -42 L56 -74" stroke="${c}" stroke-width="4" stroke-linecap="round"/>` +
    `<path d="M50 -80 l14 4 l-6 10 Z" fill="${c}" ${stroke(c, 2)}/><path d="M-16 -54 Q0 -86 16 -54" fill="none" stroke="${dk(c)}" stroke-width="4"/>`;
  const potStack = () => pot(54, 40, '#a59484') + `<g transform="translate(0 -32)">${pot(48, 34, '#ae9c8b')}</g>` + `<g transform="translate(0 -60)">${pot(42, 30, '#9fa196')}</g>`;
  const bucket = (c) => `<path d="M-22 0 L-26 -46 L26 -46 L22 0 Z" fill="${c}" ${stroke(c, 3)}/><path d="M-26 -46 Q0 -76 26 -46" fill="none" stroke="${dk(c)}" stroke-width="3"/><path d="M-20 -30 H20" stroke="${dk(c, 0.88)}" stroke-width="2"/>`;
  const tray = `<rect x="-34" y="-16" width="68" height="16" rx="2" fill="#9c7f66" ${stroke('#9c7f66', 2.5)}/>` + [-22, -8, 8, 22].map(x => `<g transform="translate(${x} -16)">${sprout(12, '#8ba47b')}</g>`).join('');
  b += wrap(78, 200, 60, crate('#a2846a'));
  b += wrap(214, 200, 40, sack('#bba68a'));
  b += wrap(262, 200, 40, sack('#b29e84'));
  b += wrap(410, 200, 70, can('#9ca5a1'));
  b += wrap(548, 200, 40, tray);
  b += wrap(640, 200, 40, potStack());
  b += wrap(760, 200, 40, bucket('#97a29f'));
  b += wrap(878, 200, 60, crate('#9a7d64') + `<g transform="translate(0 -58)">${pot(34, 26, '#a9a090')}</g>`);
  return svg(960, NH, b);
}
function nearFern() {
  const R = rng(505);
  let b = '';
  // low staging stools with potted ferns, and big floor ferns in stone urns
  const stool = (w) => `<rect x="${-w / 2}" y="-40" width="${w}" height="8" rx="2" fill="#a7b1a6" ${stroke('#a7b1a6', 2.5)}/><rect x="${-w / 2 + 8}" y="-32" width="7" height="32" fill="#929d93"/><rect x="${w / 2 - 15}" y="-32" width="7" height="32" fill="#929d93"/>`;
  const urn = (c) => `<path d="M-24 0 L-30 -34 Q-32 -42 -24 -42 L24 -42 Q32 -42 30 -34 L24 0 Z" fill="${c}" ${stroke(c, 3)}/><path d="M4 -42 L24 -42 Q32 -42 30 -34 L24 0 L8 0 Z" fill="${dk(c, 0.92)}"/>`;
  const spots = [[70, 'urn'], [210, 'stool'], [350, 'urn'], [500, 'stool'], [640, 'urn'], [780, 'stool'], [900, 'urn']];
  for (const [x, k] of spots) {
    let m = '';
    if (k === 'urn') { m += `<g transform="translate(0 -40)">${fernClump(R, 56 + R() * 6, '#5f8a68', 9)}</g>` + urn(['#9aaba6', '#a3aa9c', '#8ea2a0'][Math.floor(R() * 3)]); }
    else { m += stool(96) + `<g transform="translate(-24 -40)">${pot(28, 24, '#9fb0ab')}<g transform="translate(0 -22)">${fernClump(R, 36, '#6a9371', 6)}</g></g>` +
      `<g transform="translate(24 -40)">${pot(26, 22, '#a8ae9f')}<g transform="translate(0 -20)">${fernClump(R, 32, '#6e9777', 6)}</g></g>`; }
    b += wrap(x, 200, 110, m);
  }
  // fiddleheads between
  for (const x of [140, 430, 570, 710, 840]) b += wrap(x, 200, 20, `<path d="M0 0 Q-4 -30 6 -40 Q14 -46 10 -52 Q4 -56 2 -50" fill="none" stroke="#6b9370" stroke-width="4" stroke-linecap="round"/>`);
  return svg(960, NH, b);
}
function nearPond() {
  const R = rng(606);
  let b = '';
  // pond water (behind the railing)
  b += `<rect x="-10" y="148" width="980" height="60" fill="#7d969f"/>`;
  b += `<rect x="-10" y="146" width="980" height="5" fill="#93a8ae"/>`;
  for (let i = 0; i < 14; i++) b += `<path d="M${f(i * 70 + R() * 30)} ${f(160 + R() * 30)} h${f(18 + R() * 20)}" stroke="#a6b8bd" stroke-width="2" stroke-linecap="round"/>`;
  // lily pads + cream lilies
  const pad = (r, c) => `<path d="M0 0 L${f(r)} ${f(-r * 0.12)} A${f(r)} ${f(r * 0.38)} 0 1 1 ${f(r * 0.86)} ${f(r * 0.2)} Z" fill="${c}" ${stroke(c, 2)}/>`;
  for (let i = 0; i < 9; i++) {
    const x = i * 106.67 + R() * 60, y = 162 + R() * 28;
    b += wrap(x, y, 30, pad(16 + R() * 10, ['#7f9f74', '#86a27a', '#789a72'][i % 3]));
    if (i % 3 === 1) b += wrap(x + 4, y - 4, 12, `<path d="M-8 0 L-5 -8 L-2 -2 L0 -11 L2 -2 L5 -8 L8 0 Z" fill="#f1ecdc" stroke="#cbc3a8" stroke-width="1.5" stroke-linejoin="round"/><circle cx="0" cy="-2" r="2" fill="#e3d28f"/>`);
  }
  // reeds / cattails
  for (const x of [40, 300, 560, 860]) {
    let m = '';
    for (const [dx, h] of [[-10, 56], [0, 70], [9, 62], [16, 46]]) m += `<path d="M${dx} 0 Q${dx + 2} ${-h / 2} ${dx + 4} ${-h}" fill="none" stroke="#7d9468" stroke-width="3" stroke-linecap="round"/>`;
    m += `<rect x="-3" y="-68" width="7" height="16" rx="3.5" fill="#8c7258"/><rect x="11" y="-58" width="7" height="14" rx="3.5" fill="#8c7258"/>`;
    b += wrap(x, 178, 30, m);
  }
  // balcony railing: weathered painted wood, posts every 240, slim balusters every 40
  const rc = '#aaa293';
  for (let x = 20; x < 960; x += 40) if (x % 240 !== 0) b += `<rect x="${x - 3}" y="118" width="6" height="60" fill="${mix(rc, '#7d969f', 0.15)}" stroke="${dk(rc)}" stroke-width="1.5"/>`;
  b += `<rect x="-10" y="172" width="980" height="9" fill="${rc}" ${stroke(rc, 2.5)}/>`;
  for (let x = 0; x <= 960; x += 240) b += `<rect x="${x - 8}" y="104" width="16" height="96" fill="${rc}" ${stroke(rc, 2.5)}/><rect x="${x - 11}" y="100" width="22" height="8" rx="2" fill="${lt(rc, 0.1)}" ${stroke(rc, 2)}/>`;
  b += `<rect x="-10" y="108" width="980" height="11" rx="3" fill="${lt(rc, 0.08)}" ${stroke(rc, 2.5)}/><rect x="-10" y="115" width="980" height="4" fill="${dk(rc, 0.92)}"/>`;
  return svg(960, NH, b);
}
function nearRoof() {
  const R = rng(707);
  let b = '';
  // low parapet wall behind everything
  b += `<rect x="-10" y="150" width="980" height="56" fill="#a29c96"/><rect x="-10" y="144" width="980" height="10" rx="2" fill="#b4aea7" ${stroke('#b4aea7', 2.5)}/>`;
  for (let x = 0; x < 960; x += 60) b += `<path d="M${x} 154 V200" stroke="#958f89" stroke-width="2"/>`;
  b += `<path d="M-10 178 H970" stroke="#958f89" stroke-width="2"/>`;
  const planter = (w, seed) => {
    const r = rng(seed), c = '#9a8066';
    let s = `<rect x="${-w / 2}" y="-58" width="${w}" height="58" rx="3" fill="${c}" ${stroke(c, 3)}/>`;
    s += `<path d="M${-w / 2 + 2} -39 H${w / 2 - 2} M${-w / 2 + 2} -20 H${w / 2 - 2}" stroke="${dk(c, 0.86)}" stroke-width="2.5"/>`;
    s += `<rect x="${-w / 2}" y="-58" width="${w}" height="7" fill="${lt(c, 0.12)}"/>`;
    s += `<rect x="${-w / 2 - 4}" y="-62" width="${w + 8}" height="8" rx="2" fill="#a58b70" ${stroke(c, 2.5)}/>`;
    // plants: lettuces, herbs, small flowers (muted yellow, lilac, white)
    for (let px = -w / 2 + 18; px < w / 2 - 10; px += 22 + r() * 10) {
      const k = r();
      if (k < 0.4) s += `<g transform="translate(${f(px)} -62)"><circle cx="-7" cy="-6" r="9" fill="#8aa56f"/><circle cx="7" cy="-6" r="9" fill="#8aa56f"/><circle cx="0" cy="-12" r="10" fill="#97b17b" ${stroke('#8aa56f', 2)}/></g>`;
      else if (k < 0.7) { s += `<g transform="translate(${f(px)} -62)">`; for (let j = -2; j <= 2; j++) s += `<path d="M0 0 L${j * 6} ${-26 - r() * 14}" stroke="#7c9a67" stroke-width="3" stroke-linecap="round"/>`; s += `</g>`; }
      else { const fc = ['#e2cf86', '#bba9cf', '#efece2'][Math.floor(r() * 3)]; s += `<g transform="translate(${f(px)} -62)"><path d="M0 0 V-30" stroke="#7c9a67" stroke-width="3"/><circle cy="-32" r="6" fill="${fc}" ${stroke(fc, 2)}/><circle cy="-32" r="2" fill="${dk(fc, 0.75)}"/></g>`; }
    }
    return s;
  };
  const barrel = (c) => `<rect x="-26" y="-80" width="52" height="80" rx="10" fill="${c}" ${stroke(c, 3)}/><rect x="6" y="-80" width="18" height="80" rx="6" fill="${dk(c, 0.92)}"/>` +
    `<path d="M-26 -58 H26 M-26 -22 H26" stroke="${dk(c, 0.82)}" stroke-width="3"/><rect x="-30" y="-86" width="60" height="9" rx="3" fill="${lt(c, 0.1)}" ${stroke(c, 2.5)}/>`;
  const tepee = () => {
    let s = `<path d="M-26 0 L0 -118 L26 0 M0 0 L0 -118" stroke="#9b8466" stroke-width="4" stroke-linecap="round" fill="none"/>`;
    const r = rng(9);
    for (let i = 0; i < 12; i++) { const t = 0.1 + i / 14, side = i % 3 - 1; const x = side * 26 * (1 - t), y = -118 * t; s += `<ellipse cx="${f(x + (r() - 0.5) * 8)}" cy="${f(y)}" rx="7" ry="4.5" transform="rotate(${f((r() - 0.5) * 80)} ${f(x)} ${f(y)})" fill="#86a46e" stroke="#6e8a5a" stroke-width="1.5"/>`; }
    return `<path d="M-34 0 h68 l-6 -22 h-56 Z" fill="#9a8066" ${stroke('#9a8066', 2.5)}/>` + `<g transform="translate(0 -22)">${s}</g>`;
  };
  b += wrap(120, 200, 100, planter(180, 71));
  b += wrap(300, 200, 34, barrel('#7d8f84'));
  b += wrap(460, 200, 90, planter(160, 72));
  b += wrap(640, 200, 50, `<g transform="translate(-22 0)">${pot(40, 34, '#a39a8e')}<g transform="translate(0 -34)"><circle cx="-8" cy="-8" r="11" fill="#8aa56f"/><circle cx="8" cy="-8" r="11" fill="#8aa56f"/><circle cy="-16" r="12" fill="#97b17b" ${stroke('#8aa56f', 2)}/></g></g><g transform="translate(24 0)">${pot(34, 28, '#9aa39a')}<g transform="translate(0 -28)">${[-8, -3, 2, 7].map(x => `<path d="M${x} 0 L${x * 1.6} -30" stroke="#7c9a67" stroke-width="3" stroke-linecap="round"/><circle cx="${x * 1.6}" cy="-32" r="3.5" fill="#b2a5c6"/>`).join('')}</g></g>`);
  b += wrap(820, 200, 100, planter(190, 73));
  return svg(960, NH, b);
}

// ======================================================================
// GROUND (960x240): top line y 20 (= screen 468), tileable, full width. Parallax 1.
// ======================================================================
const GH = 240, GY = 20;
// vertical joint at x (mod 960) for a band y0..y1, duplicated at the edges
const joint = (x, y0, y1, col, w = 2.5) => {
  x = ((x % W) + W) % W;
  let s = `<path d="M${f(x)} ${y0} V${y1}" stroke="${col}" stroke-width="${w}"/>`;
  if (x < 3) s += `<path d="M${f(x + W)} ${y0} V${y1}" stroke="${col}" stroke-width="${w}"/>`;
  return s;
};
function groundShed() {
  const R = rng(801);
  let b = `<rect x="0" y="${GY}" width="960" height="${GH - GY}" fill="#7a5c48"/>`;
  const rows = [[20, 42], [42, 70], [70, 104], [104, 146], [146, 196], [196, 240]];
  const cols = ['#8e6e57', '#86664f', '#8a6a53'];
  rows.forEach(([y0, y1], i) => {
    const c = cols[i % 3];
    b += `<rect x="0" y="${y0}" width="960" height="${y1 - y0}" fill="${c}"/>`;
    b += `<rect x="0" y="${y1 - 3}" width="960" height="3" fill="#5f4638"/>`;
    // grain
    for (let g = 0; g < 4; g++) { const gy = y0 + 6 + R() * (y1 - y0 - 10), gx = R() * 960; b += wrap(gx, gy, 90, `<path d="M-80 0 q40 -3 80 0 t80 0" fill="none" stroke="${lt(c, 0.12)}" stroke-width="1.5" opacity=".7"/>`); }
    const step = 320, off = (i * 137) % step;
    for (let x = off; x < 960 + off; x += step) {
      b += joint(x, y0, y1 - 3, '#5f4638', 3);
      b += wrap(((x + 8) % W), (y0 + y1) / 2, 4, `<circle r="1.8" fill="#5c4436"/>`) + wrap(((x - 8 + W) % W), (y0 + y1) / 2, 4, `<circle r="1.8" fill="#5c4436"/>`);
    }
  });
  // front edge highlight at the top line
  b += `<rect x="0" y="${GY - 3}" width="960" height="6" fill="#a7876d"/><rect x="0" y="${GY + 3}" width="960" height="2" fill="#6a4f3e"/>`;
  // soft darkening towards the bottom
  const defs = vgrad('gd', [[0, '#3f2d22', 0], [1, '#3f2d22', 0.45]]);
  b += `<rect x="0" y="${GY}" width="960" height="${GH - GY}" fill="url(#gd)"/>`;
  return svg(960, GH, b, defs);
}
function puddle(rx, ry, base, hi) {
  return `<ellipse rx="${rx}" ry="${ry}" fill="${base}" stroke="${dk(base, 0.85)}" stroke-width="2"/>` +
    `<ellipse cx="${f(-rx * 0.15)}" cy="${f(-ry * 0.2)}" rx="${f(rx * 0.7)}" ry="${f(ry * 0.5)}" fill="${lt(base, 0.18)}"/>` +
    `<path d="M${f(-rx * 0.55)} ${f(-ry * 0.25)} h${f(rx * 0.35)} M${f(rx * 0.1)} ${f(ry * 0.15)} h${f(rx * 0.3)}" stroke="${hi}" stroke-width="2" stroke-linecap="round"/>`;
}
function groundFern() {
  let b = `<rect x="0" y="${GY}" width="960" height="${GH - GY}" fill="#97aa9d"/>`;
  const rows = [[20, 46], [46, 80], [80, 124], [124, 180], [180, 240]];
  const A = '#a9baad', B = '#bfccbf', grout = '#899b8f';
  rows.forEach(([y0, y1], i) => {
    const tw = 80, off = i % 2 ? 40 : 0;
    for (let x = -tw + off; x < 960; x += tw) {
      const c = (Math.round((x - off) / tw) + i) % 2 ? A : B;
      b += `<rect x="${x}" y="${y0}" width="${tw}" height="${y1 - y0}" fill="${c}"/>`;
      b += `<rect x="${x + 4}" y="${y0 + 3}" width="${tw - 30}" height="3" fill="${lt(c, 0.2)}" opacity=".7"/>`;
    }
    for (let x = off; x <= 960; x += tw) b += joint(x, y0, y1, grout, 2.5);
    b += `<rect x="0" y="${y1 - 1.5}" width="960" height="3" fill="${grout}"/>`;
  });
  // small puddles
  for (const [x, y, rx, ry] of [[150, 62, 54, 9], [520, 100, 70, 12], [800, 56, 44, 8], [330, 160, 80, 15]]) b += wrap(x, y, rx + 4, puddle(rx, ry, '#bcd0cf', '#eef6f4'));
  // step edge at the top line
  b += `<rect x="0" y="${GY - 3}" width="960" height="6" fill="#d3ddd3"/><rect x="0" y="${GY + 3}" width="960" height="2" fill="#7f9184"/>`;
  const defs = vgrad('gd', [[0, '#3f5a4f', 0], [1, '#3f5a4f', 0.4]]);
  b += `<rect x="0" y="${GY}" width="960" height="${GH - GY}" fill="url(#gd)"/>`;
  return svg(960, GH, b, defs);
}
function groundPond() {
  const R = rng(903);
  let b = '', defs = '';
  // water below the deck
  defs += vgrad('wt', [[0, '#6a868e'], [1, '#4e6971']]);
  b += `<rect x="0" y="60" width="960" height="${GH - 60}" fill="url(#wt)"/>`;
  // deck reflection + ripples + lily pads in the water
  b += `<rect x="0" y="60" width="960" height="16" fill="#4f666c" opacity=".55"/>`;
  for (let i = 0; i < 18; i++) { const x = R() * 960, y = 96 + R() * 130; b += wrap(x, y, 40, `<path d="M-${f(14 + R() * 20)} 0 h${f(30 + R() * 30)}" stroke="#86a1a8" stroke-width="2" stroke-linecap="round" opacity=".7"/>`); }
  for (const [x, y, r] of [[120, 120, 26], [380, 170, 32], [610, 112, 22], [840, 190, 30], [720, 150, 18]]) b += wrap(x, y, r + 4, `<path d="M0 0 L${r} ${f(-r * 0.12)} A${r} ${f(r * 0.36)} 0 1 1 ${f(r * 0.86)} ${f(r * 0.2)} Z" fill="#6f8f6a" ${stroke('#6f8f6a', 2)}/><path d="M${f(-r * 0.6)} ${f(-r * 0.1)} q${f(r * 0.3)} ${f(-r * 0.15)} ${f(r * 0.6)} 0" stroke="#89a882" stroke-width="2" fill="none"/>`);
  // support posts into the water
  for (let x = 120; x < 960; x += 240) b += `<rect x="${x - 9}" y="56" width="18" height="${GH - 56}" fill="#6e5b49"/><rect x="${x + 2}" y="56" width="7" height="${GH - 56}" fill="#5f4e3f"/>`;
  // deck: top surface (y 20..34) + fascia board (34..58)
  b += `<rect x="0" y="${GY}" width="960" height="15" fill="#a48d72"/>`;
  for (let x = 0; x < 960; x += 160) b += joint(x + 70, GY, 35, '#7d6955', 2);
  b += `<rect x="0" y="34" width="960" height="24" fill="#86705a"/><rect x="0" y="34" width="960" height="3" fill="#6d5947"/><rect x="0" y="56" width="960" height="3" fill="#5b4a3b"/>`;
  for (let x = 0; x < 960; x += 240) b += joint(x, 37, 56, '#6d5947', 2.5);
  for (let x = 20; x < 960; x += 80) b += `<circle cx="${x}" cy="46" r="2" fill="#5f4e3f"/>`;
  b += `<rect x="0" y="${GY - 3}" width="960" height="5" fill="#bba489"/>`;
  return svg(960, GH, b, defs);
}
function groundRoof() {
  const R = rng(1004);
  let b = `<rect x="0" y="${GY}" width="960" height="${GH - GY}" fill="#9a958c"/>`;
  // gravel pebbles
  const tones = ['#aaa59b', '#8c877f', '#b5afa4', '#938d84', '#a09a8f'];
  for (let i = 0; i < 520; i++) {
    const x = R() * 960, y = GY + 8 + R() * (GH - GY - 8), rx = 2.5 + R() * 4, ry = rx * (0.55 + R() * 0.3);
    const c = tones[Math.floor(R() * tones.length)];
    b += wrap(x, y, rx + 1, `<ellipse rx="${f(rx)}" ry="${f(ry)}" fill="${c}"/>`);
  }
  // puddles reflecting the lilac sky
  for (const [x, y, rx, ry] of [[200, 60, 64, 11], [560, 120, 84, 15], [860, 74, 50, 9], [420, 190, 60, 12]]) b += wrap(x, y, rx + 4, puddle(rx, ry, '#b8bccb', '#eceef4'));
  // concrete curb edge at the top line
  b += `<rect x="0" y="${GY - 3}" width="960" height="12" fill="#b9b3aa"/><rect x="0" y="${GY + 7}" width="960" height="3" fill="#7f7a72"/>`;
  for (let x = 0; x < 960; x += 120) b += joint(x + 60, GY - 3, GY + 7, '#9a948b', 2);
  const defs = vgrad('gd', [[0, '#3f3c45', 0], [1, '#3f3c45', 0.35]]);
  b += `<rect x="0" y="${GY}" width="960" height="${GH - GY}" fill="url(#gd)"/>`;
  return svg(960, GH, b, defs);
}

// ======================================================================
// PARTICLES (32x32). Only `glow` uses gradient alpha.
// ======================================================================
const P32 = b => svg(32, 32, b);
const particles = {
  drop: P32(`<path d="M16 3 C 20 11, 25 16, 25 21 A 9 9 0 0 1 7 21 C 7 16, 12 11, 16 3 Z" fill="#d6e8f1" stroke="#8fb0c2" stroke-width="2" stroke-linejoin="round"/><path d="M19 15 C 22 18, 23 21, 21 25 A 6 6 0 0 0 23 21 C 23 19, 21 17, 19 15 Z" fill="#b5d0de"/><ellipse cx="12.5" cy="19" rx="2" ry="3" fill="#ffffff"/>`),
  streak: P32(`<path d="M16 2 V30" stroke="#e8f1f6" stroke-width="2.4" stroke-linecap="round" opacity=".9"/><path d="M16 4 V12" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round"/>`),
  ripple: P32(`<ellipse cx="16" cy="16" rx="13.5" ry="5.5" fill="none" stroke="#e6f0f4" stroke-width="2"/><ellipse cx="16" cy="16" rx="7" ry="2.6" fill="none" stroke="#ffffff" stroke-width="1.5" opacity=".7"/>`),
  splash: P32(`<g fill="#d6e8f1" stroke="#8fb0c2" stroke-width="1.5" stroke-linejoin="round"><path d="M16 4 C 18 9, 19 13, 16 16 C 13 13, 14 9, 16 4 Z"/><path d="M6 9 C 10 12, 12 15, 12 18 C 8 18, 6 14, 6 9 Z"/><path d="M26 9 C 26 14, 24 18, 20 18 C 20 15, 22 12, 26 9 Z"/><circle cx="4" cy="17" r="2"/><circle cx="28" cy="17" r="2"/></g>` +
    `<ellipse cx="16" cy="24" rx="12" ry="4" fill="none" stroke="#e6f0f4" stroke-width="2"/><path d="M8 24 Q16 18 24 24" fill="#d6e8f1" stroke="#8fb0c2" stroke-width="1.5"/>`),
  petal: P32(`<path d="M16 3 C 25 8, 26 20, 16 29 C 6 20, 7 8, 16 3 Z" fill="#f8e2e8" stroke="#d4a9b6" stroke-width="2" stroke-linejoin="round"/><path d="M16 3 C 25 8, 26 20, 16 29 C 20 20, 20 10, 16 3 Z" fill="#efcfd8"/><path d="M16 8 V22" stroke="#e3bcc7" stroke-width="1.2" stroke-linecap="round"/>`),
  leaf: P32(`<path d="M4 26 C 4 12, 14 4, 28 4 C 28 18, 18 28, 4 26 Z" fill="#86ad6a" stroke="#5f8449" stroke-width="2" stroke-linejoin="round"/><path d="M28 4 C 28 18, 18 28, 4 26 C 16 22, 22 14, 28 4 Z" fill="#749b5b"/><path d="M6 25 L24 8" stroke="#5f8449" stroke-width="1.6" stroke-linecap="round"/>`),
  mote: P32(`<circle cx="16" cy="16" r="9" fill="#ffe6b8" opacity=".35"/><circle cx="16" cy="16" r="4.5" fill="#fff1d2" stroke="#e8cf9c" stroke-width="1.2"/><circle cx="14.5" cy="14.5" r="1.3" fill="#ffffff"/>`),
  mist: P32(`<g fill="#f4f8f6"><ellipse cx="11" cy="18" rx="9" ry="5" opacity=".45"/><ellipse cx="19" cy="15" rx="11" ry="6" opacity=".45"/><ellipse cx="16" cy="17" rx="7" ry="3.5" opacity=".5"/></g>`),
  sparkle: P32(`<path d="M16 2 Q18 14 30 16 Q18 18 16 30 Q14 18 2 16 Q14 14 16 2 Z" fill="#ffffff" stroke="#d4dde6" stroke-width="1.2" stroke-linejoin="round"/><circle cx="16" cy="16" r="3" fill="#fbfdff"/>`),
  star: P32(`<path d="M16 3 L19.5 11.5 L28.5 12 L21.5 17.8 L23.8 26.8 L16 21.8 L8.2 26.8 L10.5 17.8 L3.5 12 L12.5 11.5 Z" fill="#fff8e6" stroke="#cdb98a" stroke-width="2" stroke-linejoin="round"/><path d="M16 21.8 L23.8 26.8 L21.5 17.8 L28.5 12 L19.5 11.5 Z" fill="#f5ebcf"/><circle cx="13" cy="13" r="1.8" fill="#ffffff"/>`),
  puff: P32(`<g fill="#d4dbe2"><circle cx="11" cy="19" r="7"/><circle cx="21" cy="19" r="7"/><circle cx="16" cy="15" r="8"/></g><g fill="#ffffff"><circle cx="11" cy="17" r="6.5"/><circle cx="21" cy="17" r="6.5"/><circle cx="16" cy="13" r="7.5"/></g><circle cx="13" cy="11" r="2" fill="#ffffff"/>`),
  spark: P32(`<path d="M19 2 L8 17 L15 17 L11 30 L25 12 L17 12 Z" fill="#3fa9ff" stroke="#1f6fbf" stroke-width="2" stroke-linejoin="round"/><path d="M18 6 L11 15.5 L16.5 15.5 L14 24 L21 14 L15.5 14 Z" fill="#dff1ff"/>`),
  glow: svg(32, 32, `<defs><radialGradient id="gl"><stop offset="0" stop-color="#ffffff" stop-opacity="1"/><stop offset=".3" stop-color="#ffffff" stop-opacity=".7"/><stop offset=".65" stop-color="#ffffff" stop-opacity=".22"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient></defs><circle cx="16" cy="16" r="16" fill="url(#gl)"/>`),
  // tiny pink scallop shell (ambient twinkle), cream ridges, cyan glint
  shell: P32(`<path d="M16 27 L5 14 Q5 5 16 5 Q27 5 27 14 Z" fill="#ff8aa8" stroke="#c9566f" stroke-width="2" stroke-linejoin="round"/>` +
    `<path d="M16 27 L9 8 M16 27 L16 5 M16 27 L23 8" stroke="#ffe3cf" stroke-width="1.6" stroke-linecap="round"/><path d="M16 27 L27 14 Q27 9 23 7 Z" fill="#ec7090" opacity=".7"/>` +
    `<rect x="12" y="25" width="8" height="4" rx="2" fill="#ff9fb6" stroke="#c9566f" stroke-width="1.5"/><path d="M26 2 L27 5 L30 6 L27 7 L26 10 L25 7 L22 6 L25 5 Z" fill="#bff3ff"/>`)
};

// ---------- write ----------
const ZONES = { shed: [skyShed, farShed, nearShed, groundShed], fern: [skyFern, farFern, nearFern, groundFern],
  pond: [skyPond, farPond, nearPond, groundPond], roof: [skyRoof, farRoof, nearRoof, groundRoof] };
for (const [z, [s, fa, ne, gr]] of Object.entries(ZONES)) {
  write(`levels/${z}/sky.svg`, s());
  write(`levels/${z}/far.svg`, fa());
  write(`levels/${z}/near.svg`, ne());
  write(`levels/${z}/ground.svg`, gr());
}
write('levels/palette.json', JSON.stringify(PALETTE, null, 2) + '\n');
for (const [n, s] of Object.entries(particles)) write(`particles/${n}.svg`, s);
// remove the forked candy-space art this game no longer uses
for (const old of ['levels/sprinkle', 'levels/gumdrop', 'levels/cocoa', 'levels/nebula',
  ...['comet', 'crumb', 'dust', 'flame', 'fluff', 'sprinkle'].map(p => `particles/${p}.svg`)]) {
  const p = path.join(OUT, old);
  if (fs.existsSync(p)) fs.rmSync(p, { recursive: true, force: true });
}
console.log('environment art written to ' + OUT);
