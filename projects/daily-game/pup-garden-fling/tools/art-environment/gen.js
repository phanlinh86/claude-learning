#!/usr/bin/env node
// Environment art generator for Tinker's Puddle Fling (original, hand-written SVG; no deps).
// Writes into game/assets/default/:
//   levels/<zone>/sky.svg     960x540  space gradient + stars + one big candy planet low in the sky (play band y ~80..420 calm)
//   levels/<zone>/far.svg     960x300  distant candy hills / spires on the horizon line y 300, tileable, transparent above
//   levels/<zone>/near.svg    960x200  nearer candy details on the line y 200, tileable
//   levels/<zone>/ground.svg  960x240  the planet surface from the top line y 20 downwards, tileable
//   levels/palette.json       per zone { skyTop, skyBottom, ground, ink, bar }
//   particles/*.svg           32x32 sprites
// zones: sprinkle | gumdrop | cocoa | nebula.  Contract: docs/DESIGN.md §2–§4.  Usage: node gen.js [assetsDir]
// It never writes the character files (tinker_*, shell*, dock, treat_*, sling, hill, cloudlet_*, heart*, icon, grav_*).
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
const dk = (c, k = 0.75) => toHex(hx(c).map(v => v * k));            // outline / shade: darker shade of the fill
const lt = (c, k = 0.3) => toHex(hx(c).map(v => v + (255 - v) * k)); // highlight
const mix = (a, b, t) => { const A = hx(a), B = hx(b); return toHex(A.map((v, i) => v * (1 - t) + B[i] * t)); };
// place markup (drawn around 0,0, half-width r) at x and again at x±W where it crosses the tile edge -> seamless
function wrap(x, y, r, markup, W = 960) {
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
function ridgeY(W, base, terms) {
  return x => {
    let y = base;
    for (const [amp, n, ph, pow] of terms) {
      const s = Math.sin(Math.PI * 2 * n * x / W + ph);
      y -= pow ? amp * Math.pow(Math.abs(s), pow) : amp * s;
    }
    return y;
  };
}
// ridge drawn 3x wide (-W..2W) so its outline stroke has no break at the tile edge; clipped by the viewBox
function ridgeWide(W, base, terms, bottom, step = 5) {
  const Y = ridgeY(W, base, terms);
  let d = '';
  for (let x = -W; x <= 2 * W; x += step) d += (x === -W ? 'M' : 'L') + f(x) + ' ' + f(Y(x));
  return d + `L${2 * W} ${bottom + 10} L${-W} ${bottom + 10} Z`;
}
function ridgeLine(W, base, terms, step = 5) {
  const Y = ridgeY(W, base, terms);
  let d = '';
  for (let x = -W; x <= 2 * W; x += step) d += (x === -W ? 'M' : 'L') + f(x) + ' ' + f(Y(x));
  return d;
}
const stroke = (c, w = 3) => `stroke="${dk(c)}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;

// ---------- palette ----------
// skyTop/skyBottom: sky gradient ends; ground: colour below the ground tile; ink: HUD text; bar: light HUD pill.
const PALETTE = {
  sprinkle: { skyTop: '#363b7c', skyBottom: '#8a86c4', ground: '#e2cfae', ink: '#2c2a5a', bar: '#f6f2ff' },
  gumdrop: { skyTop: '#1d4f63', skyBottom: '#6fb3ad', ground: '#4f9a86', ink: '#173f44', bar: '#effbf7' },
  cocoa: { skyTop: '#3e2a52', skyBottom: '#a77a78', ground: '#5c3a2c', ink: '#3a2230', bar: '#fbf1ea' },
  nebula: { skyTop: '#25235e', skyBottom: '#6f69b4', ground: '#cdb9e4', ink: '#28245a', bar: '#f3f0ff' }
};
const SKYMID = { sprinkle: '#5a5aa2', gumdrop: '#357a89', cocoa: '#634066', nebula: '#403c8a' };

// ======================================================================
// SKIES (960x540, opaque). Visible in play ≈ y 0..490. Flight band y ~80..420 stays calm:
// only small dim stars there; big planet sits low (mostly y > 260, half hidden behind the far hills).
// HUD corners (0..200 x 0..80 and 760..960 x 0..80) get no bright shapes.
// ======================================================================
const SW = 960, SH = 540;
const inHud = (x, y) => y < 90 && (x < 215 || x > 745);
function stars(seed, n, col) {
  const R = rng(seed);
  let b = '';
  for (let i = 0; i < n; i++) {
    const x = R() * SW, y = R() * 470;
    if (inHud(x, y)) continue;
    const band = y > 80 && y < 420;
    const r = band ? 0.8 + R() * 0.9 : 1 + R() * 1.6, a = band ? 0.35 + R() * 0.25 : 0.55 + R() * 0.4;
    b += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${col}" opacity="${f(a)}"/>`;
  }
  // a few 4-point twinkles, outside the HUD and mostly outside the play band
  for (let i = 0; i < 7; i++) {
    const x = 230 + R() * 500, y = 18 + R() * 55, s = 4 + R() * 3;
    b += `<path d="M${f(x)} ${f(y - s)} Q${f(x + 1)} ${f(y - 1)} ${f(x + s)} ${f(y)} Q${f(x + 1)} ${f(y + 1)} ${f(x)} ${f(y + s)} Q${f(x - 1)} ${f(y + 1)} ${f(x - s)} ${f(y)} Q${f(x - 1)} ${f(y - 1)} ${f(x)} ${f(y - s)} Z" fill="${col}" opacity=".8"/>`;
  }
  return b;
}
// big candy planet: body + clipped stripes/details + one-step shade crescent + highlight + optional ring
function planet(id, cx, cy, r, o) {
  let defs = `<clipPath id="${id}"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>` + radial(id + 'h', o.halo, 0.35, [0.6, 0.12]);
  let b = `<circle cx="${cx}" cy="${cy}" r="${f(r * 1.45)}" fill="url(#${id}h)"/>`;
  const ring = (front) => {
    if (!o.ring) return '';
    const [rx, ry, rot, col, w] = o.ring;
    // back half = upper arc, front half = lower arc
    const a = front ? `M${-rx} 0 A${rx} ${ry} 0 0 0 ${rx} 0` : `M${-rx} 0 A${rx} ${ry} 0 0 1 ${rx} 0`;
    return `<g transform="translate(${cx} ${cy}) rotate(${rot})"><path d="${a}" fill="none" stroke="${dk(col, 0.82)}" stroke-width="${w + 4}" stroke-linecap="round"/>` +
      `<path d="${a}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>` +
      `<path d="${a}" fill="none" stroke="${lt(col, 0.35)}" stroke-width="${f(w * 0.25)}" stroke-linecap="round" transform="scale(.97)"/></g>`;
  };
  b += ring(false);
  b += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${o.body}"/>`;
  // details clipped to the disc, then a flat shade crescent on the lower right (one-step shading, evenodd cut-out)
  const ox = cx - r * 0.24, oy = cy - r * 0.24;
  b += `<g clip-path="url(#${id})">${o.detail(cx, cy, r)}` +
    `<path fill-rule="evenodd" d="M${cx - r * 2} ${cy - r * 2} h${r * 4} v${r * 4} h${-r * 4} Z M${f(ox - r)} ${f(oy)} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0 Z" fill="${dk(o.body, 0.62)}" opacity=".32"/></g>`;
  b += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${dk(o.body, 0.72)}" stroke-width="3"/>`;
  b += `<ellipse cx="${f(cx - r * 0.42)}" cy="${f(cy - r * 0.5)}" rx="${f(r * 0.2)}" ry="${f(r * 0.11)}" transform="rotate(-35 ${f(cx - r * 0.42)} ${f(cy - r * 0.5)})" fill="${lt(o.body, 0.45)}" opacity=".8"/>`;
  b += ring(true);
  return [defs, b];
}
// soft nebula / haze cloud (low contrast; flat puffs)
function haze(x, y, w, h, col, a, seed) {
  const R = rng(seed);
  let c = '';
  const n = Math.max(3, Math.round(w / h * 1.6));
  for (let i = 0; i < n; i++) { const t = i / (n - 1); c += `<ellipse cx="${f(x - w / 2 + t * w)}" cy="${f(y + (R() - 0.5) * h * 0.4)}" rx="${f(h * (0.7 + R() * 0.5))}" ry="${f(h * (0.42 + 0.25 * Math.sin(t * Math.PI)))}"/>`; }
  return `<g fill="${col}" opacity="${a}">${c}</g>`;
}
function sky(z, o) {
  const P = PALETTE[z];
  let defs = vgrad('g', [[0, P.skyTop], [0.5, SKYMID[z]], [1, P.skyBottom]]) + radial('hz', o.hazeCol, 0.5, [0.5, 0.25]);
  let b = `<rect width="${SW}" height="${SH}" fill="url(#g)"/>`;
  b += o.back ? o.back() : '';
  b += stars(o.seed, o.nStars, o.starCol);
  const [pd, pb] = planet('pl', o.planet[0], o.planet[1], o.planet[2], o.planetStyle);
  defs += pd; b += pb;
  if (o.small) for (const [x, y, r, c] of o.small) {
    b += `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${dk(c, 0.75)}" stroke-width="2"/><path d="M${x + r * 0.95} ${y + r * 0.1} A${r} ${r} 0 0 1 ${x - r * 0.3} ${y + r * 0.95} A${r * 0.9} ${r * 0.9} 0 0 0 ${x + r * 0.95} ${y + r * 0.1} Z" fill="${dk(c, 0.85)}"/><circle cx="${x - r * 0.35}" cy="${y - r * 0.35}" r="${r * 0.22}" fill="${lt(c, 0.4)}"/>`;
  }
  b += o.front ? o.front() : '';
  // low horizon haze (behind the far hills)
  for (const [x, y, rx, ry] of [[160, 470, 300, 80], [520, 490, 340, 80], [880, 470, 280, 80]])
    b += wrap(x, y, rx, `<ellipse rx="${rx}" ry="${ry}" fill="url(#hz)"/>`);
  return svg(SW, SH, b, defs);
}
const SKY = {
  // Sprinkle Moon: soft indigo, big vanilla planet with lavender + mint stripes and a peach ring, low right
  sprinkle: () => sky('sprinkle', { seed: 11, nStars: 90, starCol: '#f4f0ff', hazeCol: '#c9c2ec',
    planet: [770, 352, 96], planetStyle: { body: '#efe0c4', halo: '#e8dcff', ring: [150, 30, -14, '#e9b99a', 9],
      detail: (cx, cy, r) => [[-0.62, 0.16, '#b9b0e0'], [-0.18, 0.14, '#a6d8c8'], [0.24, 0.16, '#b9b0e0'], [0.62, 0.12, '#e6c39e']]
        .map(([t, h, c]) => `<path d="M${cx - r * 1.2} ${f(cy + t * r)} Q${cx} ${f(cy + t * r - r * 0.12)} ${cx + r * 1.2} ${f(cy + t * r)} L${cx + r * 1.2} ${f(cy + (t + h) * r)} Q${cx} ${f(cy + (t + h) * r - r * 0.12)} ${cx - r * 1.2} ${f(cy + (t + h) * r)} Z" fill="${c}"/>`).join('') },
    small: [[520, 130, 13, '#c8c0ea']] }),
  // Gumdrop Planet: teal/aqua space, aqua planet with a lime ring low left, floating sugar islands near the horizon
  gumdrop: () => sky('gumdrop', { seed: 22, nStars: 70, starCol: '#e8fffa', hazeCol: '#bfeee0',
    planet: [690, 300, 80], planetStyle: { body: '#9fd8d0', halo: '#c9fff3', ring: [140, 26, 12, '#c9e28c', 8],
      detail: (cx, cy, r) => { const R = rng(5); let d = ''; for (let i = 0; i < 12; i++) { const a = R() * 6.28, q = Math.sqrt(R()) * r * 0.85; d += `<circle cx="${f(cx + Math.cos(a) * q)}" cy="${f(cy + Math.sin(a) * q)}" r="${f(r * (0.07 + R() * 0.07))}" fill="#7fbfb7" stroke="#6aa8a0" stroke-width="1.5"/>`; } return d; } },
    small: [[600, 46, 10, '#d8efb0']],
    front: () => {
      // floating sugar islands: small, near the horizon (behind/among far hills), low contrast
      let s = '';
      for (const [x, y, w] of [[470, 350, 80], [640, 300, 54], [905, 340, 70]]) {
        const top = '#8fcfb6', rock = '#5f9e98';
        s += `<g transform="translate(${x} ${y})"><path d="M${-w / 2} 0 Q${-w * 0.3} ${w * 0.45} 0 ${w * 0.6} Q${w * 0.3} ${w * 0.45} ${w / 2} 0 Z" fill="${rock}" ${stroke(rock, 2.5)}/>` +
          `<path d="M${w * 0.05} ${w * 0.55} Q${w * 0.3} ${w * 0.4} ${w / 2} 0 L${w * 0.15} 0 Z" fill="${dk(rock, 0.88)}"/>` +
          `<path d="M${-w / 2 - 3} 2 Q${-w / 2} ${-w * 0.16} ${-w * 0.2} ${-w * 0.14} Q0 ${-w * 0.28} ${w * 0.22} ${-w * 0.15} Q${w / 2} ${-w * 0.16} ${w / 2 + 3} 2 Z" fill="${top}" ${stroke(top, 2.5)}/>` +
          `<circle cx="${-w * 0.18}" cy="${-w * 0.08}" r="2" fill="#e9fff7"/><circle cx="${w * 0.14}" cy="${-w * 0.1}" r="1.6" fill="#e9fff7"/></g>`;
      }
      return s;
    } }),
  // Cocoa Planet: plum dusk space warming to cocoa-rose at the horizon, caramel planet with chocolate drips, low centre-right
  cocoa: () => sky('cocoa', { seed: 33, nStars: 80, starCol: '#fff0e6', hazeCol: '#e2b09a',
    planet: [600, 318, 92], planetStyle: { body: '#e0ad78', halo: '#ffd9b8',
      detail: (cx, cy, r) => {
        let d = `<path d="M${cx - r * 1.1} ${cy - r * 1.1} H${cx + r * 1.1} V${f(cy - r * 0.42)} ` +
          [1, 0.75, 0.5, 0.25, 0, -0.25, -0.5, -0.75, -1].map((t, i) => `Q${f(cx + (t + 0.125) * r)} ${f(cy - r * (i % 2 ? 0.05 : 0.28))} ${f(cx + t * r)} ${f(cy - r * 0.42 + (i % 2 ? 0.0 : 0.12) * r)}`).join(' ') +
          ` L${cx - r * 1.1} ${f(cy - r * 0.42)} Z" fill="#8a5a46"/>`;
        d += `<path d="M${cx - r * 1.1} ${f(cy + r * 0.35)} Q${cx} ${f(cy + r * 0.25)} ${cx + r * 1.1} ${f(cy + r * 0.35)} L${cx + r * 1.1} ${f(cy + r * 0.47)} Q${cx} ${f(cy + r * 0.37)} ${cx - r * 1.1} ${f(cy + r * 0.47)} Z" fill="#c98f63"/>`;
        return d;
      } },
    small: [[300, 64, 12, '#d8b4c4'], [700, 40, 8, '#e9c9a8']],
    back: () => haze(480, 420, 900, 70, '#c9867a', 0.22, 3) }),
  // Cotton-Candy Nebula: deep blue-violet; pink + blue nebula clouds only along the top middle and low on the horizon
  nebula: () => sky('nebula', { seed: 44, nStars: 110, starCol: '#f2f0ff', hazeCol: '#c6b6ee',
    planet: [600, 318, 72], planetStyle: { body: '#a9c4ee', halo: '#d6e4ff', ring: [128, 22, -18, '#e8d2f2', 7],
      detail: (cx, cy, r) => [[-0.5, '#c4d6f4'], [0.05, '#93b2e2'], [0.5, '#c4d6f4']]
        .map(([t, c]) => `<ellipse cx="${f(cx + r * 0.1)}" cy="${f(cy + t * r)}" rx="${f(r * 1.2)}" ry="${f(r * 0.13)}" fill="${c}"/>`).join('') },
    back: () => haze(480, 34, 430, 40, '#8ea2ec', 0.34, 7) + haze(520, 22, 250, 26, '#d6a6e6', 0.30, 8) +
      haze(640, 452, 640, 80, '#b88fd2', 0.26, 9) + haze(300, 470, 520, 70, '#8aa4e2', 0.24, 10) }),
};

// ======================================================================
// FAR (960x300): horizon line y 300, transparent above, tileable, hazy low-contrast. Parallax 0.3.
// ======================================================================
const FW = 960, FH = 300;
function layer(base, terms, col, bottom, sw = 3, shadeTerms) {
  let b = `<path d="${ridgeWide(FW, base, terms, bottom)}" fill="${col}" ${stroke(col, sw)}/>`;
  if (shadeTerms) b += `<path d="${ridgeWide(FW, base + shadeTerms[0], shadeTerms[1], bottom)}" fill="${dk(col, 0.9)}"/>`;
  return b;
}
const FAR = {
  sprinkle: () => {
    // vanilla frosting dunes with soft cupcake domes and sugar spires
    let b = layer(238, [[18, 2, 0.4], [10, 5, 1.2]], '#9d97c8', FH, 3);
    for (const [x, h, w] of [[90, 84, 24], [380, 66, 20], [610, 96, 26], [840, 72, 22]]) {
      const c = '#b8b0d8';
      b += wrap(x, 250, w, `<path d="M${-w / 2} 0 L${-w * 0.15} ${-h} Q0 ${-h - 8} ${w * 0.15} ${-h} L${w / 2} 0 Z" fill="${c}" ${stroke(c)}/>` +
        `<path d="M0 ${-h} L${w * 0.15} ${-h} L${w / 2} 0 L${w * 0.1} 0 Z" fill="${dk(c, 0.9)}"/>` +
        `<circle cx="0" cy="${-h - 10}" r="6" fill="#e9d9c0" ${stroke('#e9d9c0', 2.5)}/>`);
    }
    b += layer(262, [[16, 3, 2.1], [8, 7, 0.3]], '#c2b6d6', FH, 3, [16, [[10, 3, 2.4]]]);
    for (const [x, r] of [[220, 44], [520, 56], [760, 40]]) {
      const c = '#d9c9d8';
      b += wrap(x, 284, r + 4, `<path d="M${-r} 0 A${r} ${r * 0.85} 0 0 1 ${r} 0 Z" fill="${c}" ${stroke(c)}/>` +
        `<path d="M${r * 0.1} ${-r * 0.84} A${r} ${r * 0.85} 0 0 1 ${r} 0 L${r * 0.3} 0 Z" fill="${dk(c, 0.92)}"/>` +
        `<path d="M${-r} -2 Q${-r * 0.6} ${-r * 0.3} ${-r * 0.3} ${-r * 0.12} Q0 ${-r * 0.35} ${r * 0.3} ${-r * 0.12} Q${r * 0.6} ${-r * 0.3} ${r} -2" fill="none" stroke="#f1e6d4" stroke-width="5" stroke-linecap="round"/>`);
    }
    return svg(FW, FH, b);
  },
  gumdrop: () => {
    // rows of gumdrop hills (domes) in teal-greens with sugar sparkle dots
    const R = rng(7);
    let b = layer(262, [[10, 2, 1.0], [6, 6, 0.2]], '#3f8a86', FH, 3);
    const dome = (w, h, c) => `<path d="M${-w / 2} 0 C${-w / 2} ${-h * 1.32} ${w / 2} ${-h * 1.32} ${w / 2} 0 Z" fill="${c}" ${stroke(c)}/>` +
      `<path d="M${w * 0.12} ${-h * 0.98} C${w * 0.42} ${-h * 0.9} ${w / 2} ${-h * 0.5} ${w / 2} 0 L${w * 0.18} 0 Z" fill="${dk(c, 0.88)}"/>` +
      `<ellipse cx="${-w * 0.2}" cy="${-h * 0.68}" rx="${w * 0.08}" ry="${h * 0.07}" fill="${lt(c, 0.35)}"/>` +
      [0, 1, 2].map(i => `<circle cx="${f((R() - 0.5) * w * 0.7)}" cy="${f(-R() * h * 0.7 - 6)}" r="1.5" fill="${lt(c, 0.35)}"/>`).join('');
    for (const [x, w, h, c] of [[60, 120, 72, '#4f9890'], [250, 90, 56, '#5ea596'], [430, 150, 84, '#4c948c'], [640, 100, 62, '#5ea596'], [820, 130, 74, '#4f9890']])
      b += wrap(x, 270, w / 2 + 3, dome(w, h, c));
    for (const [x, w, h, c] of [[160, 80, 56, '#7cc0a6'], [540, 70, 50, '#82c4ac'], [735, 86, 62, '#7cc0a6'], [920, 70, 50, '#82c4ac']])
      b += wrap(x, 292, w / 2 + 3, dome(w, h, c));
    b += layer(290, [[6, 4, 0.5], [3, 9, 1.1]], '#6aae9c', FH, 3);
    return svg(FW, FH, b);
  },
  cocoa: () => {
    // chocolate mesas and drippy spires, warm cocoa haze
    let b = layer(215, [[26, 2, 2.2, 3], [12, 4, 0.4], [6, 9, 0.9]], '#7d5a5c', FH, 3, [30, [[20, 2, 2.6, 3]]]);
    const mesa = (w, h, c) => {
      let p = `M${-w / 2} 0 L${-w * 0.42} ${-h} L${w * 0.42} ${-h} L${w / 2} 0 Z`;
      let drip = `M${-w * 0.44} ${-h + 1} H${w * 0.44} V${-h + 10}`;
      for (let i = 0; i < 6; i++) { const x0 = w * 0.44 - (i + 1) * w * 0.88 / 6, d = i % 2 ? 9 : 20; drip += ` Q${f(x0 + w * 0.073 + 4)} ${-h + 10} ${f(x0 + w * 0.073)} ${-h + d} Q${f(x0 + w * 0.073 - 4)} ${-h + 10} ${f(x0)} ${-h + 10}`; }
      drip += ' Z';
      return `<path d="${p}" fill="${c}" ${stroke(c)}/><path d="M${w * 0.1} ${-h} L${w * 0.42} ${-h} L${w / 2} 0 L${w * 0.16} 0 Z" fill="${dk(c, 0.88)}"/>` +
        `<path d="${drip}" fill="#b98a72" ${stroke('#b98a72', 2.5)}/>`;
    };
    for (const [x, w, h] of [[120, 170, 70], [470, 130, 92], [770, 190, 62]]) b += wrap(x, 280, w / 2 + 3, mesa(w, h, '#8c6060'));
    b += layer(282, [[8, 3, 1.4], [4, 8, 0.2]], '#93686a', FH, 3);
    return svg(FW, FH, b);
  },
  nebula: () => {
    // cotton-candy cloud mountains (lavender / powder blue), soft
    let b = '';
    const fluff = (pts, c) => `<g fill="${dk(c, 0.82)}">${pts.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r + 2}"/>`).join('')}</g>` +
      `<g fill="${dk(c, 0.92)}">${pts.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r - 1}"/>`).join('')}</g>` +
      `<g fill="${c}">${pts.map(([x, y, r]) => `<circle cx="${x - r * 0.1}" cy="${y - r * 0.12}" r="${r * 0.86}"/>`).join('')}</g>`;
    const mound = (w, h, seed) => { const R = rng(seed), n = 6, pts = []; for (let i = 0; i < n; i++) { const t = i / (n - 1), s = Math.sin(t * Math.PI); pts.push([Math.round(-w / 2 + t * w), Math.round(-s * h * 0.75), Math.round(h * (0.3 + 0.35 * s + R() * 0.08))]); } return pts; };
    b += layer(268, [[10, 3, 0.4], [6, 7, 1.7]], '#6d6cb4', FH, 3);
    for (const [x, w, h, c, s] of [[80, 230, 66, '#8c88c8', 1], [400, 270, 78, '#8299cf', 2], [720, 240, 62, '#8c88c8', 3]])
      b += wrap(x, 290, w / 2 + h * 0.6, fluff(mound(w, h, s), c));
    for (const [x, w, h, c, s] of [[240, 190, 44, '#a99cd6', 4], [570, 180, 42, '#a1b2de', 5], [880, 200, 46, '#a99cd6', 6]])
      b += wrap(x, 300, w / 2 + h * 0.6, fluff(mound(w, h, s), c));
    return svg(FW, FH, b);
  }
};

// ======================================================================
// NEAR (960x200): line y 200, tileable, ≤ ~120 px tall over most of the width. Parallax 0.6.
// ======================================================================
const NW = 960, NH = 200;
const lolli = (h, r, c, stick = '#efe6da') => `<path d="M0 0 V${-h}" stroke="${dk(stick, 0.78)}" stroke-width="8" stroke-linecap="round"/><path d="M0 0 V${-h}" stroke="${stick}" stroke-width="4" stroke-linecap="round"/>` +
  `<circle cx="0" cy="${-h - r * 0.8}" r="${r}" fill="${c}" ${stroke(c)}/>` +
  `<path d="M0 ${-h - r * 0.8} m${r * 0.62} 0 a${r * 0.62} ${r * 0.62} 0 1 1 ${-r * 0.9} ${-r * 0.4} a${r * 0.38} ${r * 0.38} 0 1 1 ${r * 0.5} ${r * 0.4}" fill="none" stroke="${lt(c, 0.5)}" stroke-width="${f(r * 0.2)}" stroke-linecap="round"/>` +
  `<path d="M${r * 0.6} ${-h - r * 0.8 + r * 0.55} A${r} ${r} 0 0 1 ${-r * 0.3} ${-h - r * 0.8 + r * 0.95}" fill="none" stroke="${dk(c, 0.88)}" stroke-width="${f(r * 0.18)}" stroke-linecap="round"/>`;
const crystal = (h, c) => `<path d="M-10 0 L-8 ${-h * 0.7} L-2 ${-h} L4 ${-h * 0.75} L6 0 Z" fill="${c}" ${stroke(c, 2.5)}/><path d="M-2 ${-h} L4 ${-h * 0.75} L6 0 L0 0 Z" fill="${dk(c, 0.9)}"/>` +
  `<path d="M2 0 L6 ${-h * 0.5} L11 ${-h * 0.62} L14 0 Z" fill="${lt(c, 0.15)}" ${stroke(c, 2.5)}/><path d="M-5 ${-h * 0.62} L-4 ${-h * 0.25}" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity=".7"/>`;
const NEAR = {
  sprinkle: () => {
    const R = rng(61);
    let b = `<path d="${ridgeWide(NW, 176, [[10, 3, 0.8], [6, 7, 2.0]], NH)}" fill="#d9c8d8" ${stroke('#d9c8d8')}/>`;
    b += `<path d="${ridgeWide(NW, 190, [[6, 4, 1.4], [3, 11, 0.4]], NH)}" fill="#e6d6cc" ${stroke('#e6d6cc')}/>`;
    // sprinkles on the mound
    const sc = ['#e7a0b4', '#97cfe0', '#b5dc9c', '#ead18e', '#c0a8e6'];
    for (let i = 0; i < 40; i++) { const x = (i + R()) * NW / 40, y = 184 + R() * 12, a = Math.round(R() * 180); b += wrap(x, y, 6, `<rect x="-4.5" y="-1.6" width="9" height="3.2" rx="1.6" fill="${sc[i % 5]}" transform="rotate(${a})"/>`); }
    for (const [x, h, r, c] of [[70, 70, 22, '#c9b6e8'], [330, 92, 26, '#a8d8cc'], [600, 62, 20, '#e8c4a6'], [880, 84, 24, '#c9b6e8']]) b += wrap(x, 186, r + 4, lolli(h, r, c));
    for (const [x, h, c] of [[200, 46, '#e8e0f6'], [470, 38, '#dfeef0'], [750, 52, '#e8e0f6']]) b += wrap(x, 188, 16, crystal(h, c));
    return svg(NW, NH, b);
  },
  gumdrop: () => {
    let b = `<path d="${ridgeWide(NW, 182, [[8, 3, 2.0], [5, 8, 0.5]], NH)}" fill="#5fae96" ${stroke('#5fae96')}/>`;
    const gd = (w, h, c) => `<path d="M${-w / 2} 0 C${-w / 2} ${-h * 1.32} ${w / 2} ${-h * 1.32} ${w / 2} 0 Z" fill="${c}" ${stroke(c)}/>` +
      `<path d="M${w * 0.12} ${-h * 0.98} C${w * 0.42} ${-h * 0.9} ${w / 2} ${-h * 0.5} ${w / 2} 0 L${w * 0.18} 0 Z" fill="${dk(c, 0.88)}"/>` +
      `<ellipse cx="${-w * 0.2}" cy="${-h * 0.66}" rx="${w * 0.09}" ry="${h * 0.08}" fill="${lt(c, 0.45)}"/>` +
      `<circle cx="${-w * 0.05}" cy="${-h * 0.35}" r="1.8" fill="${lt(c, 0.6)}"/><circle cx="${w * 0.2}" cy="${-h * 0.55}" r="1.8" fill="${lt(c, 0.6)}"/><circle cx="${-w * 0.28}" cy="${-h * 0.25}" r="1.8" fill="${lt(c, 0.6)}"/>`;
    // gumdrop "trees": a stack of two gumdrops on a licorice stem
    const gtree = (h, c) => `<path d="M0 0 V${-h}" stroke="#3f6f68" stroke-width="7" stroke-linecap="round"/><path d="M0 0 V${-h}" stroke="#5c8f86" stroke-width="3.5" stroke-linecap="round"/>` +
      `<g transform="translate(0 ${-h + 10})">${gd(46, 34, c)}</g><g transform="translate(0 ${-h - 22})">${gd(30, 24, lt(c, 0.12))}</g>`;
    for (const [x, w, h, c] of [[40, 70, 40, '#7cc49e'], [210, 56, 34, '#8fcfae'], [420, 80, 46, '#6fba96'], [690, 60, 36, '#8fcfae'], [860, 74, 42, '#7cc49e']]) b += wrap(x, 192, w / 2 + 3, gd(w, h, c));
    for (const [x, h, c] of [[130, 70, '#a6d98a'], [560, 88, '#9ed4b8'], [780, 64, '#a6d98a']]) b += wrap(x, 190, 28, gtree(h, c));
    for (const [x, h, c] of [[300, 40, '#d6f3ea'], [940, 34, '#d6f3ea']]) b += wrap(x, 190, 16, crystal(h, c));
    return svg(NW, NH, b);
  },
  cocoa: () => {
    let b = `<path d="${ridgeWide(NW, 180, [[9, 3, 0.3], [5, 7, 1.5]], NH)}" fill="#7a5048" ${stroke('#7a5048')}/>`;
    // truffle rocks: dusted round chocolates
    const truffle = (r, c, dust) => `<path d="M${-r} 0 C${-r * 1.05} ${-r * 1.5} ${r * 1.05} ${-r * 1.5} ${r} 0 Z" fill="${c}" ${stroke(c)}/>` +
      `<path d="M${r * 0.2} ${-r * 1.1} C${r * 0.8} ${-r * 0.95} ${r} ${-r * 0.4} ${r} 0 L${r * 0.3} 0 Z" fill="${dk(c, 0.86)}"/>` +
      `<path d="M${-r * 0.7} ${-r * 0.75} Q${-r * 0.2} ${-r * 1.3} ${r * 0.4} ${-r * 1.0}" fill="none" stroke="${dust}" stroke-width="${f(r * 0.22)}" stroke-linecap="round"/>`;
    // chocolate chip spire
    const chip = (h, c) => `<path d="M${-h * 0.45} 0 Q${-h * 0.4} ${-h * 0.5} 0 ${-h} Q${h * 0.4} ${-h * 0.5} ${h * 0.45} 0 Z" fill="${c}" ${stroke(c)}/>` +
      `<path d="M0 ${-h} Q${h * 0.4} ${-h * 0.5} ${h * 0.45} 0 L${h * 0.1} 0 Z" fill="${dk(c, 0.86)}"/><path d="M${-h * 0.18} ${-h * 0.55} Q${-h * 0.12} ${-h * 0.75} ${-h * 0.03} ${-h * 0.85}" stroke="${lt(c, 0.35)}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    // candy cane (white + raspberry stripes, muted)
    const cane = h => { const p = `M0 0 V${-h} A14 14 0 0 1 28 ${-h}`; return `<path d="${p}" fill="none" stroke="#b9a0a0" stroke-width="13" stroke-linecap="round"/><path d="${p}" fill="none" stroke="#f3e9e4" stroke-width="8" stroke-linecap="round"/><path d="${p}" fill="none" stroke="#c9707a" stroke-width="8" stroke-dasharray="7 9"/>`; };
    for (const [x, r, c, d] of [[60, 30, '#6b4234', '#a6795e'], [260, 22, '#7d5040', '#d9b9a0'], [480, 36, '#5f3a2e', '#8f6a5a'], [700, 26, '#7d5040', '#d9b9a0'], [900, 32, '#6b4234', '#a6795e']])
      b += wrap(x, 192, r + 4, truffle(r, c, d));
    for (const [x, h] of [[160, 80], [600, 96], [820, 70]]) b += wrap(x, 190, h * 0.5, chip(h, '#8a5a44'));
    b += wrap(370, 192, 30, cane(68));
    return svg(NW, NH, b);
  },
  nebula: () => {
    let b = `<path d="${ridgeWide(NW, 180, [[10, 4, 0.9], [5, 9, 2.4]], NH)}" fill="#b1a3d8" ${stroke('#b1a3d8')}/>`;
    // cotton-candy trees: paper stick + fluffy cone of puffs
    const cctree = (h, c) => {
      const pts = [[0, -h, 20], [-14, -h + 16, 18], [14, -h + 14, 18], [-4, -h + 30, 20], [0, -h - 18, 14]];
      return `<path d="M0 0 V${-h + 20}" stroke="#b8aeb8" stroke-width="8" stroke-linecap="round"/><path d="M0 0 V${-h + 20}" stroke="#f2ecee" stroke-width="4" stroke-linecap="round"/>` +
        `<g fill="${dk(c, 0.8)}">${pts.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r + 2}"/>`).join('')}</g>` +
        `<g fill="${dk(c, 0.92)}">${pts.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r - 1}"/>`).join('')}</g>` +
        `<g fill="${c}">${pts.map(([x, y, r]) => `<circle cx="${x - 2}" cy="${y - 2}" r="${r * 0.85}"/>`).join('')}</g><circle cx="-8" cy="${-h - 6}" r="4" fill="${lt(c, 0.45)}"/>`;
    };
    const puff = (w, c) => { const pts = [[-w * 0.3, -w * 0.12, w * 0.24], [0, -w * 0.22, w * 0.3], [w * 0.3, -w * 0.12, w * 0.22]];
      return `<g fill="${dk(c, 0.8)}">${pts.map(([x, y, r]) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r + 2)}"/>`).join('')}</g>` +
        `<g fill="${dk(c, 0.92)}">${pts.map(([x, y, r]) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r - 1)}"/>`).join('')}</g>` +
        `<g fill="${c}">${pts.map(([x, y, r]) => `<circle cx="${f(x - 2)}" cy="${f(y - 2)}" r="${f(r * 0.85)}"/>`).join('')}</g>`; };
    for (const [x, h, c] of [[90, 86, '#e5b8d8'], [400, 100, '#b4cdf0'], [660, 76, '#e5b8d8'], [900, 94, '#b4cdf0']]) b += wrap(x, 190, 40, cctree(h, c));
    for (const [x, w, c] of [[250, 90, '#c6bdec'], [530, 70, '#d9c8ee'], [780, 80, '#c6bdec']]) b += wrap(x, 196, w * 0.6, puff(w, c));
    return svg(NW, NH, b);
  }
};

// ======================================================================
// GROUND (960x240): surface top line y 20, tileable, full width. Parallax 1.
// ======================================================================
const GW = 960, GH = 240, GY = 20;
function ground(z, o) {
  const n = o.scallops, p = GW / n;
  let crest = `M0 ${GY}`;
  for (let i = 0; i < n; i++) { const x = i * p; crest += ` Q${f(x + p * 0.25)} ${GY - o.bump} ${f(x + p * 0.5)} ${GY - o.bump * 0.4} Q${f(x + p * 0.75)} ${GY + 1} ${f(x + p)} ${GY}`; }
  const defs = vgrad('gg', [[0, o.top], [0.3, o.top], [0.31, o.band2], [1, PALETTE[z].ground]]);
  let b = `<path d="${crest} L${GW} ${GH} L0 ${GH} Z" fill="url(#gg)"/>`;
  if (o.under) b += o.under();
  b += `<path d="${crest}" stroke="${dk(o.top, 0.78)}" stroke-width="3" fill="none" stroke-linejoin="round"/>`;
  b += `<path d="${crest} L${GW} ${GY + 7} Q${GW / 2} ${GY + 9} 0 ${GY + 7} Z" fill="${lt(o.top, 0.25)}" opacity=".8"/>`;
  const R = rng(o.seed);
  for (const [y0, y1, cnt, mk] of o.details) for (let i = 0; i < cnt; i++) { const x = (i + R() * 0.8) * GW / cnt, y = y0 + R() * (y1 - y0); b += wrap(x, y, 14, mk(R)); }
  return svg(GW, GH, b, defs);
}
// icing drips hanging from the top layer into the band below (uniform count per tile -> seamless)
function drips(y, n, col, len, seed) {
  const R = rng(seed), p = GW / n;
  let d = `M0 ${y}`;
  for (let i = 0; i < n; i++) { const x = i * p, L = len * (0.5 + R() * 0.7); d += ` L${f(x + p * 0.3)} ${y} Q${f(x + p * 0.3)} ${f(y + L)} ${f(x + p * 0.45)} ${f(y + L)} Q${f(x + p * 0.6)} ${f(y + L)} ${f(x + p * 0.6)} ${y} L${f(x + p)} ${y}`; }
  return `<path d="${d} L${GW} ${y - 30} L0 ${y - 30} Z" fill="${col}"/><path d="${d}" fill="none" stroke="${dk(col, 0.82)}" stroke-width="2.5" stroke-linejoin="round"/>`;
}
const SPR = ['#e7a0b4', '#8fcbe0', '#acd893', '#e8cc84', '#bea4e6'];
const GROUND = {
  sprinkle: () => ground('sprinkle', { top: '#f2e6cf', band2: '#e6d3b0', seed: 41, scallops: 24, bump: 6,
    under: () => drips(92, 20, '#f2e6cf', 26, 1) + `<rect x="0" y="150" width="${GW}" height="6" fill="#d9c39c" opacity=".7"/>`,
    details: [[30, 80, 70, R => `<rect x="-5" y="-1.8" width="10" height="3.6" rx="1.8" fill="${SPR[Math.floor(R() * 5)]}" transform="rotate(${Math.round(R() * 180)})"/>`],
      [120, 230, 30, R => `<rect x="-4" y="-1.5" width="8" height="3" rx="1.5" fill="${SPR[Math.floor(R() * 5)]}" opacity=".75" transform="rotate(${Math.round(R() * 180)})"/>`]] }),
  gumdrop: () => ground('gumdrop', { top: '#7cc6a6', band2: '#5fac93', seed: 42, scallops: 16, bump: 10,
    under: () => `<rect x="0" y="120" width="${GW}" height="5" fill="#4f9684" opacity=".8"/><rect x="0" y="180" width="${GW}" height="5" fill="#468a78" opacity=".8"/>`,
    details: [[30, 80, 60, R => `<rect x="-1.6" y="-1.6" width="3.2" height="3.2" fill="#ecfff6" opacity="${f(0.6 + R() * 0.4)}" transform="rotate(${Math.round(R() * 90)})"/>`],
      [90, 230, 40, R => `<rect x="-1.4" y="-1.4" width="2.8" height="2.8" fill="#d0f2e4" opacity="${f(0.4 + R() * 0.3)}" transform="rotate(${Math.round(R() * 90)})"/>`],
      [34, 70, 7, R => { const w = 16 + R() * 8, c = R() < 0.5 ? '#a6d98a' : '#9fd8cc'; return `<path d="M${-w / 2} 4 C${-w / 2} ${-w * 0.7} ${w / 2} ${-w * 0.7} ${w / 2} 4 Z" fill="${c}" ${stroke(c, 2)}/><circle cx="${-w * 0.15}" cy="${-w * 0.2}" r="1.5" fill="#ffffff" opacity=".8"/>`; }]] }),
  cocoa: () => ground('cocoa', { top: '#8b5a42', band2: '#6e4433', seed: 43, scallops: 20, bump: 5,
    under: () => `<path d="${ridgeLine(GW, 104, [[4, 6, 0.3], [2, 15, 1.1]])}" stroke="#d3a06e" stroke-width="9" fill="none"/>` +
      `<path d="${ridgeLine(GW, 109, [[4, 6, 0.3], [2, 15, 1.1]])}" stroke="#a87650" stroke-width="3" fill="none"/>` +
      `<path d="${ridgeLine(GW, 172, [[3, 5, 1.3], [2, 12, 0.2]])}" stroke="#5f3a2c" stroke-width="5" fill="none"/>`,
    details: [[30, 88, 46, R => { const r = 2 + R() * 3, c = R() < 0.5 ? '#a8785a' : '#6e4634'; return `<path d="M${-r} 0 L${-r * 0.4} ${-r} L${r * 0.6} ${-r * 0.8} L${r} ${r * 0.2} L0 ${r} Z" fill="${c}"/>`; }],
      [40, 76, 6, R => { const r = 8 + R() * 5, c = '#5c382a'; return `<path d="M${-r} 3 C${-r} ${-r * 1.3} ${r} ${-r * 1.3} ${r} 3 Z" fill="${c}" ${stroke(c, 2)}/><path d="M${-r * 0.5} ${-r * 0.5} Q0 ${-r * 0.95} ${r * 0.4} ${-r * 0.7}" stroke="#a6795e" stroke-width="2.4" fill="none" stroke-linecap="round"/>`; }],
      [130, 230, 26, R => `<circle r="${f(1.5 + R() * 2)}" fill="#7a4e3a" opacity=".8"/>`]] }),
  nebula: () => ground('nebula', { top: '#e8d8f0', band2: '#d6c4ea', seed: 44, scallops: 14, bump: 12,
    under: () => { let s = ''; const R = rng(9); for (let i = 0; i < 18; i++) { const x = (i + R() * 0.6) * GW / 18, y = 110 + R() * 100, r = 18 + R() * 18, c = i % 2 ? '#c8d4f2' : '#e2c8e6';
      s += wrap(x, y, r + 2, `<circle r="${f(r)}" fill="${c}" opacity=".55"/><circle cx="${f(-r * 0.3)}" cy="${f(-r * 0.3)}" r="${f(r * 0.25)}" fill="#ffffff" opacity=".3"/>`); } return s; },
    details: [[30, 70, 16, R => { const r = 6 + R() * 5; return `<circle cx="0" cy="0" r="${f(r)}" fill="#f4ecf8" opacity=".9"/><circle cx="${f(r * 0.9)}" cy="2" r="${f(r * 0.7)}" fill="#f4ecf8" opacity=".9"/>`; }],
      [30, 230, 40, R => `<circle r="${f(0.9 + R() * 1.2)}" fill="#ffffff" opacity=".85"/>`]] })
};

// ======================================================================
// PARTICLES (32x32)
// ======================================================================
const P32 = b => svg(32, 32, b);
const particles = {
  sparkle: P32(`<path d="M16 2 Q18 14 30 16 Q18 18 16 30 Q14 18 2 16 Q14 14 16 2 Z" fill="#ffffff" stroke="#cfd6f2" stroke-width="1.2" stroke-linejoin="round"/><circle cx="16" cy="16" r="3" fill="#fbfbff"/>`),
  // twinkle star: cream-white with a lavender outline (gold is reserved for golden shells / HUD stars)
  star: P32(`<path d="M16 3 L19.5 11.5 L28.5 12 L21.5 17.8 L23.8 26.8 L16 21.8 L8.2 26.8 L10.5 17.8 L3.5 12 L12.5 11.5 Z" fill="#fff8ef" stroke="#a99ad0" stroke-width="2" stroke-linejoin="round"/><path d="M16 21.8 L23.8 26.8 L21.5 17.8 L28.5 12 L19.5 11.5 Z" fill="#ece4f6"/><circle cx="13" cy="13" r="1.8" fill="#ffffff"/>`),
  sprinkle: P32(`<g transform="rotate(-35 16 16)"><rect x="5" y="12" width="22" height="8" rx="4" fill="#8fcbe0" stroke="#5f97ab" stroke-width="2"/><rect x="8" y="13.6" width="12" height="2" rx="1" fill="#e6f6fb"/></g>`),
  crumb: P32(`<path d="M7 18 L10 9 L19 6 L26 12 L25 22 L16 26 L9 24 Z" fill="#8a5a42" stroke="#5e3b2b" stroke-width="2" stroke-linejoin="round"/><path d="M19 6 L26 12 L25 22 L16 26 L18 15 Z" fill="#744a37"/><circle cx="13" cy="13" r="1.8" fill="#b88a6a"/>`),
  fluff: P32(`<g fill="#d7a9d4"><circle cx="10" cy="18" r="6.5"/><circle cx="17" cy="14" r="7.5"/><circle cx="24" cy="18" r="6"/></g><g fill="#f2d4ee"><circle cx="9.5" cy="17" r="5.2"/><circle cx="16.5" cy="13" r="6.2"/><circle cx="23.5" cy="17" r="4.8"/></g><circle cx="14" cy="10.5" r="1.8" fill="#ffffff" opacity=".8"/>`),
  puff: P32(`<g fill="#d6dbec"><circle cx="11" cy="19" r="7"/><circle cx="21" cy="19" r="7"/><circle cx="16" cy="15" r="8"/></g><g fill="#ffffff"><circle cx="11" cy="17" r="6.5"/><circle cx="21" cy="17" r="6.5"/><circle cx="16" cy="13" r="7.5"/></g><circle cx="13" cy="11" r="2" fill="#ffffff"/>`),
  // rocket flame blob (points DOWN: nozzle at the top)
  flame: P32(`<path d="M16 2 C 24 8, 27 16, 22 24 C 20 28, 17 30, 16 31 C 15 30, 12 28, 10 24 C 5 16, 8 8, 16 2 Z" fill="#ff9a4a" stroke="#d0632e" stroke-width="2" stroke-linejoin="round"/><path d="M16 5 C 21 10, 22 16, 19 21 C 18 23, 17 25, 16 26 C 15 25, 14 23, 13 21 C 10 16, 11 10, 16 5 Z" fill="#ffd36e"/><path d="M16 7 C 18 11, 18 15, 16 19 C 14 15, 14 11, 16 7 Z" fill="#fff6d8"/>`),
  dust: P32(`<g fill="#ffffff" stroke="#c9d4e6" stroke-width="1"><rect x="6" y="9" width="5" height="5" transform="rotate(20 8.5 11.5)"/><rect x="17" y="6" width="4" height="4" transform="rotate(40 19 8)"/><rect x="20" y="18" width="6" height="6" transform="rotate(10 23 21)"/><rect x="9" y="20" width="4" height="4" transform="rotate(55 11 22)"/></g>`),
  glow: svg(32, 32, `<defs><radialGradient id="gl"><stop offset="0" stop-color="#ffffff" stop-opacity="1"/><stop offset=".3" stop-color="#ffffff" stop-opacity=".7"/><stop offset=".65" stop-color="#ffffff" stop-opacity=".22"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient></defs><circle cx="16" cy="16" r="16" fill="url(#gl)"/>`),
  shell: P32(`<path d="M9 7 H23 L29 14 L16 29 L3 14 Z" fill="#ec4fa8" stroke="#a8286e" stroke-width="2" stroke-linejoin="round"/><path d="M3 14 H29 M9 7 L12 14 L16 29 L20 14 L23 7" fill="none" stroke="#b8337d" stroke-width="1.2"/><path d="M16 29 L20 14 H29 Z" fill="#cc3a8e"/><path d="M10 9 L12 13 L6 13 Z" fill="#ffd0ec"/><path d="M22 4 L23 7 L26 8 L23 9 L22 12 L21 9 L18 8 L21 7 Z" fill="#9ff4ff"/>`),
  comet: P32(`<path d="M3 29 L20 9 Q27 8 27 13 Q28 18 23 18 Z" fill="#b9b4ea" opacity=".7"/><path d="M5 27 L21 12 Q24 12 24 14 Z" fill="#efe8ff" opacity=".9"/><circle cx="23" cy="12" r="6" fill="#ffffff" stroke="#a9a2df" stroke-width="2"/><circle cx="21.5" cy="10.5" r="1.8" fill="#ffffff"/>`)
};

// ---------- write ----------
const ZONES = ['sprinkle', 'gumdrop', 'cocoa', 'nebula'];
for (const z of ZONES) {
  write(`levels/${z}/sky.svg`, SKY[z]());
  write(`levels/${z}/far.svg`, FAR[z]());
  write(`levels/${z}/near.svg`, NEAR[z]());
  write(`levels/${z}/ground.svg`, GROUND[z]());
}
write('levels/palette.json', JSON.stringify(PALETTE, null, 2) + '\n');
for (const [n, s] of Object.entries(particles)) write(`particles/${n}.svg`, s);
// remove the forked farm art this game no longer uses
for (const old of ['levels/spring', 'levels/summer', 'levels/autumn', 'levels/winter',
  ...['drop', 'snow', 'ripple', 'firefly', 'petal', 'butterfly', 'leafbit'].map(p => `particles/${p}.svg`)]) {
  const p = path.join(OUT, old);
  if (fs.existsSync(p)) fs.rmSync(p, { recursive: true, force: true });
}
console.log('environment art written to ' + OUT);
