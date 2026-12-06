// Sprocket's Aurora Pop: environment art generator (four arctic seasons + particles).
// Writes original, hand-authored, procedurally laid-out SVGs (seeded, deterministic). Node, no deps.
// Usage: node gen.js [assetsDir]
// Contract: docs/DESIGN.md §2, §3, §4.2, §4.3. Static SIDE view, logical 960x540:
//   sky.svg    opaque: vertical gradient (top row = palette skyTop, so portrait extension is seamless) + sky props
//   far.svg    transparent: distant hills / icebergs / tundra / igloo; bottoms rest behind the floor (y ≈ 495)
//   haze.svg   960x220 transparent, horizontally tileable (every blob also drawn at x±960, ribbons use periodic curves)
//   ground.svg transparent above a FLAT slide edge at y 489 (lighter lip 489–492, darker under-line 493–494.5),
//              fills to 540; texture only below y 500
// The play band y 250–480 stays calm, mid-toned and low contrast so the orange robot pup, white-rimmed bubbles and the
// white-blue snowball (outline #6d86a8) always win: no large flat orange, pure white or pale-blue areas there.
const fs = require('fs');
const path = require('path');
const OUT = process.argv[2] || path.join(__dirname, '../../game/assets/default');
const W = 960, H = 540, FLOOR = 489;
const f = n => (Math.round(n * 10) / 10).toString();

// ---------- helpers ----------
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function svg(body, defs = '', w = W, h = H) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
}
const circ = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${extra}/>`;
const ell = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${extra}/>`;
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}"${extra}/>`;
const pth = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
const strokeP = (d, col, w, extra = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const stops = s => s.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a !== undefined ? ` stop-opacity="${a}"` : ''}/>`).join('');
const lin = (id, s, x2 = 0, y2 = 1, extra = '') => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}"${extra}>${stops(s)}</linearGradient>`;
const linU = (id, s, x1, y1, x2, y2) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}">${stops(s)}</linearGradient>`;
const rad = (id, s, extra = '') => `<radialGradient id="${id}"${extra}>${stops(s)}</radialGradient>`;
const poly = pts => pts.map((p, i) => (i ? 'L' : 'M') + f(p[0]) + ' ' + f(p[1])).join('');
const twinkle = (x, y, R, k = 0.16) => `M${f(x)} ${f(y - R)}Q${f(x + R * k)} ${f(y - R * k)} ${f(x + R)} ${f(y)}Q${f(x + R * k)} ${f(y + R * k)} ${f(x)} ${f(y + R)}Q${f(x - R * k)} ${f(y + R * k)} ${f(x - R)} ${f(y)}Q${f(x - R * k)} ${f(y - R * k)} ${f(x)} ${f(y - R)}Z`;
const star5 = (cx, cy, R, r) => { const p = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r : R; p.push([cx + Math.cos(a) * q, cy + Math.sin(a) * q]); } return poly(p) + 'Z'; };
const TAU = Math.PI * 2;

// Smooth hill profile: baseline minus a sum of gaussians; within 90 px of the edges the height eases to a constant
// (slope 0) so the renderer's mirrored copies on wide screens join without a kink.
function profile(baseY, hills, step = 4) {
  const pts = [];
  for (let x = -step; x <= W + step; x += step) {
    let h = 0; for (const [c, a, s] of hills) h += a * Math.exp(-Math.pow((x - c) / s, 2));
    pts.push([x, baseY - h]);
  }
  const yAt = x0 => pts.reduce((b, p) => Math.abs(p[0] - x0) < Math.abs(b[0] - x0) ? p : b)[1];
  const yL = yAt(0), yR = yAt(W);
  for (const p of pts) {
    const dl = Math.abs(p[0]), dr = Math.abs(W - p[0]);
    if (dl < 90) { const t = dl / 90, k = t * t * (3 - 2 * t); p[1] = yL + (p[1] - yL) * k; }
    if (dr < 90) { const t = dr / 90, k = t * t * (3 - 2 * t); p[1] = yR + (p[1] - yR) * k; }
  }
  return pts;
}
const at = (pts, x) => { const s = pts[1][0] - pts[0][0]; const i = Math.max(0, Math.min(pts.length - 2, Math.floor((x - pts[0][0]) / s))); const a = pts[i], b = pts[i + 1], t = (x - a[0]) / s; return a[1] + (b[1] - a[1]) * t; };
// a hill band with one-step cel shade (the silhouette shifted down) and a lit lip line
function hillBand(pts, c, shadeDy = 18, bottom = 500) {
  const band = poly(pts) + `L${W + 8} ${bottom}L-8 ${bottom}Z`;
  const sh = poly(pts.map(([x, y]) => [x, y + shadeDy])) + `L${W + 8} ${bottom}L-8 ${bottom}Z`;
  let o = pth(band, c.base) + pth(sh, c.sh, c.shOp ? ` opacity="${c.shOp}"` : '');
  if (c.hi) o += strokeP(poly(pts.filter((_, i) => i % 2 === 0).map(([x, y]) => [x, y + 2.2])), c.hi, 2.4, ` opacity="${c.hiOp || 0.8}"`);
  return o;
}
function starDots(r, n, y0, y1, col, fade, rMin = 0.6, rMax = 1.6) {
  let d = ''; for (let i = 0; i < n; i++) { const x = r() * W, y = y0 + Math.pow(r(), 1.35) * (y1 - y0), R = rMin + r() * (rMax - rMin), a = (0.35 + r() * 0.6) * fade(y); if (a < 0.05) continue; d += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(R)}" opacity="${f(a)}"/>`; }
  return `<g fill="${col}">${d}</g>`;
}
// puffy cel-shaded cloud: a row of bumps, flat-ish bottom, a shade band at the bottom
function cloud(x, y, w, c, op = 0.9, seed = 1) {
  const r = rng(seed); const n = 4 + Math.floor(w / 60); let bumps = '';
  const pts = [];
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, bx = x - w / 2 + t * w, R = (0.5 - Math.abs(t - 0.5)) * w * 0.38 + 10 + r() * 8; pts.push([bx, y - R * 0.35, R]); }
  const sil = (dy, col) => { let b = ''; for (const [bx, by, R] of pts) b += circ(bx, by + dy, R, col); return b + ell(x, y + 4 + dy, w / 2 + 6, 12, col); };
  let o = sil(0, c.sh) + sil(-6, c.top);
  // a small top highlight
  const tp = pts[Math.floor(n / 2)]; o += strokeP(`M${f(tp[0] - tp[2] * 0.55)} ${f(tp[1] - tp[2] * 0.45)}Q${f(tp[0] - tp[2] * 0.1)} ${f(tp[1] - tp[2] * 0.85)} ${f(tp[0] + tp[2] * 0.35)} ${f(tp[1] - tp[2] * 0.7)}`, c.hi, 3, ' opacity="0.7"');
  return `<g opacity="${op}">${o}</g>`;
}

// ---------- palettes ----------
// sky: vertical gradient stops (offset 0 = skyTop)
const PAL = {
  spring: {
    sky: [[0, '#6aa9c6'], [0.28, '#8cc0cc'], [0.5, '#a6cec4'], [0.72, '#bfd6b8'], [0.9, '#d6d9b4']],
    cloud: { top: '#eef4ea', sh: '#c4dcd6', hi: '#ffffff' },
    haze: ['#f2fbf4', '#d8f0ea'], hazeOp: 0.3,
    gr: { lip: '#d4ece6', top: '#a6cfca', mid: '#8fbfbd', bot: '#73a7ab', line: '#4f8a92', a: '#5f9ca4', b: '#c8e6e2' },
  },
  summer: {
    sky: [[0, '#6aa0d8'], [0.3, '#8ab6e0'], [0.52, '#b4c6d8'], [0.7, '#e2cfaa'], [0.86, '#f0c48e']],
    cloud: { top: '#fbeedd', sh: '#e8c8a8', hi: '#ffffff' },
    haze: ['#fff6e6', '#ffe8cc'], hazeOp: 0.5,
    gr: { lip: '#f2f8ff', top: '#d6e6f4', mid: '#c2d8ee', bot: '#a6c2e2', line: '#6f98c6', a: '#7aa4d0', b: '#f6fbff' },
  },
  autumn: {
    sky: [[0, '#8a80c0'], [0.3, '#a995c6'], [0.52, '#c9a1bc'], [0.72, '#e2ada6'], [0.9, '#eebc9e']],
    cloud: { top: '#f6d9cf', sh: '#d7a9b4', hi: '#fff2ea' },
    haze: ['#fbe0e2', '#e8d2f2'], hazeOp: 0.28,
    gr: { lip: '#efe8f4', top: '#d6cde2', mid: '#c4bad6', bot: '#aa9ec4', line: '#8a7ea8', a: '#9a8eb8', b: '#f4f0fa' },
  },
  winter: {
    sky: [[0, '#070b26'], [0.32, '#0f1844'], [0.62, '#1b275e'], [0.9, '#273870']],
    haze: ['#5fe0a8', '#a47cf0'], hazeOp: 1,
    gr: { lip: '#c6ccf0', top: '#9aa2d8', mid: '#8a92cc', bot: '#6c74b2', line: '#59609e', a: '#7880bc', b: '#dfe4ff' },
  },
};

// =====================================================================================
// SKY (opaque 960x540)
// =====================================================================================
function skyBase(c, extraDefs = '') { return { defs: lin('s', c.sky) + extraDefs, o: `<rect width="${W}" height="${H}" fill="url(#s)"/>` }; }

function skySpring() {
  const c = PAL.spring;
  const ex = rad('sun', [[0, '#fffbe6', 0.85], [0.3, '#fbf6dc', 0.4], [1, '#f6f2d8', 0]]) + rad('low', [[0, '#f2ecc8', 0.55], [1, '#f2ecc8', 0]]);
  let { defs, o } = skyBase(c, ex);
  // soft spring sun high on the left (glow only + a small disc), well above the play band
  o += circ(150, 104, 120, 'url(#sun)') + circ(150, 104, 20, '#fffbea', ' opacity="0.9"');
  // warm thaw glow low behind the far hills
  o += ell(560, 470, 540, 120, 'url(#low)');
  // a few puffy clouds high up
  o += cloud(410, 120, 170, c.cloud, 0.85, 3) + cloud(700, 182, 120, c.cloud, 0.7, 5) + cloud(890, 96, 110, c.cloud, 0.75, 7) + cloud(250, 214, 80, c.cloud, 0.5, 9);
  return svg(o, defs);
}
function skySummer() {
  const c = PAL.summer; const r = rng(21);
  const ex = rad('glow', [[0, '#fff2c4', 0.95], [0.25, '#ffe2a0', 0.6], [0.6, '#f8cf90', 0.22], [1, '#f6c88c', 0]]) +
    rad('core', [[0, '#fffdf0'], [0.7, '#fff3c8'], [1, '#ffe7a8']]);
  let { defs, o } = skyBase(c, ex);
  // the midnight sun: low, golden, just above the sea line (its lower edge hides behind the far sea strip)
  const sx = 700, sy = 404;
  o += ell(sx, sy, 380, 200, 'url(#glow)');
  let rays = ''; for (let i = 0; i < 12; i++) { const a = -Math.PI + i * Math.PI / 11; if (Math.sin(a) > -0.1) continue; rays += `M${f(sx + Math.cos(a) * 54)} ${f(sy + Math.sin(a) * 54)}L${f(sx + Math.cos(a) * 84)} ${f(sy + Math.sin(a) * 84)}`; }
  o += strokeP(rays, '#fff0c0', 4, ' opacity="0.35"');
  o += circ(sx, sy, 38, 'url(#core)') + circ(sx, sy, 38, 'none', ' stroke="#f2c070" stroke-width="2.4" stroke-opacity="0.45"');
  o += strokeP(`M${sx - 22} ${sy - 16}A27 27 0 0 1 ${sx - 4} ${sy - 27}`, '#ffffff', 4, ' opacity="0.7"');
  // thin golden-lit cloud streaks
  let w = ''; for (const [x, y, l] of [[150, 150, 170], [330, 112, 120], [520, 196, 150], [830, 150, 110], [240, 236, 90], [900, 230, 80]]) w += `M${x} ${y}h${l}`;
  o += strokeP(w, '#fff2dc', 7, ' opacity="0.45"');
  let w2 = ''; for (const [x, y, l] of [[170, 154, 130], [350, 116, 80], [545, 200, 110], [845, 154, 70]]) w2 += `M${x} ${y}h${l}`;
  o += strokeP(w2, '#f4c79a', 3, ' opacity="0.5"');
  // a few faint glints high up (the sky glitters in summer)
  let tw = ''; for (let i = 0; i < 6; i++) tw += twinkle(80 + r() * 800, 80 + r() * 120, 3 + r() * 2.5);
  o += pth(tw, '#ffffff', ' opacity="0.45"');
  return svg(o, defs);
}
function skyAutumn() {
  const c = PAL.autumn; const r = rng(31);
  const ex = rad('glow', [[0, '#ffd8b4', 0.7], [1, '#ffd8b4', 0]]) + rad('mg', [[0, '#fbeef4', 0.4], [1, '#fbeef4', 0]]);
  let { defs, o } = skyBase(c, ex);
  o += starDots(r, 28, 4, 130, '#fff4fa', y => 0.7 * Math.max(0, 1 - y / 130));
  // a pale crescent moon high on the right
  o += circ(820, 92, 50, 'url(#mg)') + `<path d="M820 72A20 20 0 1 0 840 98A15 15 0 1 1 820 72Z" fill="#fbeef2" opacity="0.85"/>`;
  // warm low glow (sun just set) behind the hills
  o += ell(300, 476, 520, 130, 'url(#glow)');
  o += cloud(300, 150, 190, c.cloud, 0.75, 13) + cloud(600, 104, 140, c.cloud, 0.65, 15) + cloud(120, 226, 100, c.cloud, 0.45, 17) + cloud(760, 218, 120, c.cloud, 0.45, 19);
  return svg(o, defs);
}
// aurora curtain: a wavy lower edge yb(x); bright green there, fading through teal to violet and out at the top
function aurora(id, x0, x1, yb, hgt, waves, seed, op) {
  const r = rng(seed); const pts = [];
  for (let x = x0; x <= x1; x += 8) {
    const t = (x - x0) / (x1 - x0);
    let y = yb; for (const [A, P, ph] of waves) y += A * Math.sin(TAU * x / P + ph);
    const env = Math.sin(Math.PI * t); // taper at both ends
    pts.push([x, y, hgt * (0.35 + 0.65 * env)]);
  }
  const minY = Math.min(...pts.map(p => p[1] - p[2])), maxY = Math.max(...pts.map(p => p[1]));
  const defs = linU(id, [[0, '#9a6cf0', 0], [0.35, '#8a6ef0', 0.35], [0.7, '#40d6b8', 0.6], [0.92, '#7cf4b0', 0.85], [1, '#7cf4b0', 0]], 0, minY, 0, maxY + 4);
  const top = pts.map(([x, y, h]) => [x, y - h]), bot = pts.slice().reverse().map(([x, y]) => [x, y + 4]);
  let o = pth(poly(top.concat(bot)) + 'Z', `url(#${id})`);
  // vertical rays (light folds of the curtain)
  let rays = '';
  for (let i = 0; i < pts.length; i += 3) { if (r() < 0.5) continue; const [x, y, h] = pts[i]; rays += `M${f(x + r() * 6)} ${f(y - 2)}V${f(y - h * (0.5 + r() * 0.45))}`; }
  o += strokeP(rays, '#c8ffe0', 1.6, ' opacity="0.13"');
  // bright lower hem
  o += strokeP(poly(pts.map(([x, y]) => [x, y + 1])), '#b8ffd8', 2.4, ' opacity="0.55"');
  return { defs, o: `<g opacity="${op}">${o}</g>` };
}
function skyWinter() {
  const c = PAL.winter; const r = rng(41);
  let ex = rad('mg', [[0, '#3aa88c', 0.22], [1, '#3aa88c', 0]]);
  let { defs, o } = skyBase(c, '');
  // starfield: dense at the top, sparse and faint in the play band
  o += starDots(r, 150, 2, 260, '#f2f2ff', y => 1 - y / 300, 0.6, 1.7);
  o += starDots(r, 50, 240, 470, '#d6dcff', y => 0.4 * (1 - (y - 240) / 250), 0.5, 1.0);
  // aurora curtains high up (y ~20–210), original shapes
  o += ell(480, 150, 520, 110, 'url(#mg)');
  const a1 = aurora('au1', 40, 620, 150, 120, [[22, 380, 0.4], [10, 170, 1.7], [5, 70, 0.2]], 3, 0.9);
  const a2 = aurora('au2', 380, 960, 118, 100, [[18, 320, 2.2], [9, 150, 0.6], [4, 60, 1.1]], 5, 0.75);
  const a3 = aurora('au3', -40, 330, 96, 70, [[12, 260, 1.0], [6, 110, 2.6]], 7, 0.5);
  ex += a1.defs + a2.defs + a3.defs;
  o += a3.o + a2.o + a1.o;
  let tw = ''; for (const [x, y, R] of [[110, 40, 5], [330, 70, 4], [560, 36, 5.5], [770, 60, 4.2], [920, 110, 4.6], [210, 220, 3.2], [690, 236, 3]]) tw += twinkle(x, y, R);
  o += pth(tw, '#fffbe8', ' opacity="0.85"');
  return svg(o, defs.replace('</linearGradient>', '</linearGradient>' + ex));
}

// =====================================================================================
// FAR (960x540, transparent)
// =====================================================================================
// ---- spring: melting floes, an ice cliff with icicles on the left, rocks with purple saxifrage on the right ----
function saxifrage(x, y, r, n, seed) {
  const R = rng(seed); let leaves = '', fl = '';
  leaves += ell(x, y + 1, n * 3.2 + 4, 4, '#6a8f6a') + ell(x - 1, y - 0.5, n * 2.6 + 2, 2.6, '#80a678');
  for (let i = 0; i < n; i++) {
    const fx = x + (i - (n - 1) / 2) * 6 + (R() - 0.5) * 3, fy = y - 2 - R() * 4;
    for (let k = 0; k < 5; k++) { const a = k * TAU / 5 - Math.PI / 2; fl += circ(fx + Math.cos(a) * r * 0.75, fy + Math.sin(a) * r * 0.75, r * 0.62, '#a95cc6'); }
    fl += circ(fx, fy, r * 0.45, '#ffd978');
  }
  return leaves + fl;
}
function rock(x, y, w, h, c, seed) {
  const r = rng(seed);
  const d = `M${f(x - w / 2)} ${f(y)}C${f(x - w / 2 - 2)} ${f(y - h * 0.6)} ${f(x - w * 0.25)} ${f(y - h - r() * 4)} ${f(x + w * 0.05)} ${f(y - h)}C${f(x + w * 0.35)} ${f(y - h + 2)} ${f(x + w / 2 + 2)} ${f(y - h * 0.5)} ${f(x + w / 2)} ${f(y)}Z`;
  let o = pth(d, c.base, ` stroke="${c.out}" stroke-width="2" stroke-linejoin="round" stroke-opacity="0.7"`);
  o += pth(`M${f(x + w * 0.08)} ${f(y - h + 3)}C${f(x + w * 0.35)} ${f(y - h + 5)} ${f(x + w / 2 - 1)} ${f(y - h * 0.5)} ${f(x + w / 2 - 1.5)} ${f(y - 1)}H${f(x + w * 0.05)}Z`, c.sh, ' opacity="0.85"');
  o += strokeP(`M${f(x - w * 0.3)} ${f(y - h * 0.6)}Q${f(x - w * 0.2)} ${f(y - h * 0.9)} ${f(x)} ${f(y - h * 0.95)}`, c.hi, 2, ' opacity="0.6"');
  // lichen spots
  for (let i = 0; i < 3; i++) o += circ(x - w * 0.3 + r() * w * 0.5, y - h * 0.25 - r() * h * 0.4, 1.4 + r() * 1.6, '#b8b07a', ' opacity="0.7"');
  return o;
}
function farSpring() {
  const r = rng(201);
  let o = '';
  const defs = linU('sea', [[0, '#6aa6b2'], [1, '#4f8c9c']], 0, 452, 0, 500) +
    linU('cliff', [[0, '#6fa6b8'], [0.5, '#5f98ad'], [1, '#4f88a0']], 0, 250, 0, 500);
  // distant thawing hills (mint-grey, patches of melting snow)
  const back = profile(430, [[120, 40, 140], [360, 70, 130], [610, 52, 150], [860, 76, 120], [1000, 40, 100]]);
  o += hillBand(back, { base: '#93b5ae', sh: '#86aaa6', hi: '#b2cec4' }, 14);
  let snow = ''; for (const [x, w] of [[340, 60], [380, 30], [860, 54], [610, 40], [150, 30]]) { const y = at(back, x); snow += pth(`M${f(x - w / 2)} ${f(at(back, x - w / 2) + 1)}Q${f(x - w / 4)} ${f(y - 2)} ${f(x)} ${f(y - 1)}Q${f(x + w / 4)} ${f(y)} ${f(x + w / 2)} ${f(at(back, x + w / 2) + 1)}Q${f(x + w * 0.2)} ${f(y + 9)} ${f(x)} ${f(y + 6)}Q${f(x - w * 0.25)} ${f(y + 10)} ${f(x - w / 2)} ${f(at(back, x - w / 2) + 1)}Z`, '#c6dcd6', ' opacity="0.85"'); }
  o += snow;
  // the meltwater sea strip, from y 452 down behind the floor
  o += rect(-4, 452, W + 8, 50, 'url(#sea)');
  let rip = ''; for (let i = 0; i < 26; i++) { const x = r() * W, y = 458 + r() * 30; rip += `M${f(x)} ${f(y)}h${f(10 + r() * 26)}`; }
  o += strokeP(rip, '#a6d4d6', 1.8, ' opacity="0.55"');
  // melting floes: flat slabs, top face + darker side + a reflection
  for (const [x, y, w] of [[300, 466, 70], [430, 476, 46], [560, 462, 90], [690, 474, 54], [250, 482, 30]]) {
    const d = `M${f(x - w / 2)} ${f(y)}Q${f(x - w / 2 + 4)} ${f(y - 5)} ${f(x - w * 0.2)} ${f(y - 6)}H${f(x + w * 0.25)}Q${f(x + w / 2 - 2)} ${f(y - 5)} ${f(x + w / 2)} ${f(y)}Z`;
    o += ell(x, y + 5, w / 2 + 3, 3, '#3f7c8e', ' opacity="0.45"');
    o += rect(x - w / 2, y - 0.5, w, 4.5, '#7fb0ba', ' rx="2"') + pth(d, '#b7d4d2') + strokeP(`M${f(x - w * 0.25)} ${f(y - 4.5)}H${f(x + w * 0.1)}`, '#d8ece6', 1.6, ' opacity="0.8"');
  }
  // ice cliff on the left: a tall face, an overhanging snow ledge, icicles hanging below it
  const cl = [[-8, 262], [60, 256], [130, 262], [196, 276], [222, 300]];
  let face = `M-8 500V262`;
  face += `C30 258 90 252 130 262C170 270 200 282 214 300C226 330 216 360 226 392C236 428 230 462 246 500Z`;
  o += pth(face, 'url(#cliff)');
  // vertical fissures + a shaded right flank (one-step cel shade)
  o += pth(`M170 300C190 330 186 370 198 400C208 430 204 466 214 500H246C230 462 236 428 226 392C216 360 226 330 214 300Z`, '#4a8098', ' opacity="0.75"');
  o += strokeP(`M40 300C46 340 38 380 48 420M96 296C104 336 96 380 106 430M146 306C152 350 146 390 156 446`, '#4a8098', 2.2, ' opacity="0.6"');
  o += strokeP(`M22 320C26 350 20 380 28 400M74 330C80 360 74 400 82 420M126 340C130 360 126 380 132 400`, '#8cc0cc', 2, ' opacity="0.4"');
  // snow ledge (cream-mint, not pure white) with a soft underside
  o += pth(`M-8 266C24 252 84 246 132 256C172 264 206 278 224 300C214 304 200 300 188 296C150 284 120 280 84 282C50 284 20 284 -8 282Z`, '#d6e8de');
  o += strokeP(`M-4 258C30 248 90 244 134 252`, '#eef6ec', 2.6, ' opacity="0.9"');
  // icicles hanging from the ledge (tapered teeth)
  let ic = ''; let x = 2;
  while (x < 210) {
    const t = x / 210, yTop = 281 + t * t * 15, big = r() < 0.45, len = big ? 26 + r() * 20 : 10 + r() * 10, w = big ? 7 + r() * 3 : 4.5 + r() * 2;
    ic += `M${f(x)} ${f(yTop - 1)}Q${f(x + w * 0.42)} ${f(yTop + len * 0.5)} ${f(x + w / 2)} ${f(yTop + len)}Q${f(x + w * 0.58)} ${f(yTop + len * 0.5)} ${f(x + w)} ${f(yTop - 1)}Z`;
    x += w + 6 + r() * 16;
  }
  o += pth(ic, '#b4d8de', ' stroke="#5f98ad" stroke-width="1" stroke-linejoin="round" stroke-opacity="0.7"');
  void cl;
  // a few dark-green tundra tufts and rocks at the cliff foot
  o += rock(236, 494, 48, 20, { base: '#8a8892', sh: '#76737f', hi: '#b2b0b8', out: '#5c5966' }, 4) + saxifrage(232, 476, 2.6, 3, 41);
  // rocks with purple saxifrage on the right
  const R = { base: '#8f8c96', sh: '#7a7682', hi: '#b6b3bc', out: '#5c5966' };
  o += rock(800, 496, 110, 46, R, 5) + rock(890, 496, 90, 60, R, 6) + rock(740, 496, 46, 20, R, 7);
  o += saxifrage(790, 452, 2.8, 4, 51) + saxifrage(892, 438, 2.8, 3, 52) + saxifrage(842, 470, 2.6, 2, 53) + saxifrage(742, 478, 2.4, 2, 54);
  // a lone rock mid-left
  o += rock(400, 494, 30, 12, R, 8) + saxifrage(402, 482, 2.2, 2, 55);
  return { svg: svg(o, defs) };
}

// ---- summer: blue icebergs on a glittering sea strip, golden sun path ----
function iceberg(pts, c, seed, cap = true, nCv = 0) {
  // pts: polygon top outline from left waterline to right waterline (y at waterline = base)
  const r = rng(seed);
  const base = pts[0][1];
  let d = poly(pts) + 'Z';
  let o = pth(d, c.lit);
  // shade: the right part of each facet — simple: everything right of the peak, shifted
  const pk = pts.reduce((b, p) => p[1] < b[1] ? p : b);
  const right = pts.filter(p => p[0] >= pk[0]);
  o += pth(poly([[pk[0] + 2, pk[1] + 6], ...right.slice(1), [pk[0] + (right[right.length - 1][0] - pk[0]) * 0.25, base]]) + 'Z', c.sh);
  // deep blue crevasses
  let cv = ''; for (let i = 0; i < nCv; i++) { const x = pts[0][0] + (0.25 + r() * 0.5) * (pts[pts.length - 1][0] - pts[0][0]); cv += `M${f(x)} ${f(base - 4)}L${f(x + (r() - 0.5) * 8)} ${f(base - 14 - r() * 14)}`; }
  if (nCv) o += strokeP(cv, c.deep, 2, ' opacity="0.4"');
  if (cap) { // a thin snow cap along the top edges near the peak
    const top = pts.filter(p => p[1] < base - 8);
    o += strokeP(poly(top.map(([x, y]) => [x, y + 2])), c.cap, 3.2, ' opacity="0.85"');
  }
  // waterline + reflection
  o += ell((pts[0][0] + pts[pts.length - 1][0]) / 2, base + 4, (pts[pts.length - 1][0] - pts[0][0]) / 2 * 0.9, 4, c.deep, ' opacity="0.5"');
  return o;
}
function farSummer() {
  const r = rng(301);
  let o = '';
  const defs = linU('sea', [[0, '#7aa6c8'], [0.15, '#5f8fbe'], [1, '#41709f']], 0, 436, 0, 500) +
    linU('path', [[0, '#ffe6a0', 0.85], [1, '#ffe6a0', 0.25]], 0, 438, 0, 496);
  // a far bluish coast on the horizon
  const coast = profile(442, [[180, 18, 120], [420, 10, 90], [880, 22, 110]]);
  o += hillBand(coast, { base: '#9aa8c8', sh: '#909ec0' }, 6, 446);
  // the sea strip
  o += rect(-4, 438, W + 8, 64, 'url(#sea)');
  o += rect(-4, 438, W + 8, 2, '#c8d8e6', ' opacity="0.6"');
  // golden sun path under the low sun (x ≈ 700): dashes, widening downward
  let gp = ''; for (let i = 0; i < 46; i++) { const t = r(), y = 441 + t * 52, half = 14 + t * 60, x = 700 + (r() - 0.5) * 2 * half; gp += `M${f(x)} ${f(y)}h${f(5 + t * 16 + r() * 6)}`; }
  o += strokeP(gp, 'url(#path)', 2.2);
  // glitter on the whole strip
  let gl = ''; for (let i = 0; i < 40; i++) { const x = r() * W, y = 444 + r() * 48; gl += `M${f(x)} ${f(y)}h${f(4 + r() * 10)}`; }
  o += strokeP(gl, '#d8ecff', 1.6, ' opacity="0.55"');
  let tw = ''; for (let i = 0; i < 9; i++) tw += twinkle(40 + r() * 880, 446 + r() * 36, 2.6 + r() * 2.2, 0.2);
  o += pth(tw, '#fffbe8', ' opacity="0.85"');
  // icebergs (blue, medium tone; the big ones at the edges, small hazier ones in the middle)
  const big = { lit: '#80acd6', sh: '#5e8cc0', deep: '#3f6ea8', cap: '#cfe2f2' };
  const mid = { lit: '#94b0d2', sh: '#7c98c2', deep: '#6080b0', cap: '#c8d8ec' };
  o += iceberg([[10, 470], [24, 384], [60, 352], [92, 300], [118, 318], [150, 286], [182, 336], [214, 372], [236, 470]], big, 3);
  o += iceberg([[-30, 470], [-10, 420], [20, 404], [40, 470]], big, 4, true, 0);
  o += iceberg([[800, 476], [818, 400], [852, 360], [880, 330], [910, 352], [948, 398], [972, 476]], big, 5);
  o += iceberg([[368, 452], [380, 428], [396, 418], [414, 424], [432, 452]], mid, 6, true, 0);
  o += iceberg([[560, 450], [574, 434], [594, 428], [608, 438], [620, 450]], mid, 7, false, 0);
  o += iceberg([[262, 486], [272, 470], [290, 466], [306, 486]], mid, 8, false, 0);
  return { svg: svg(o, defs) };
}

// ---- autumn: orange-red tundra hills, darker plum foreground mounds, a few small rocks ----
function farAutumn() {
  const r = rng(401);
  let o = '';
  const back = profile(424, [[90, 70, 140], [340, 92, 140], [600, 64, 150], [860, 96, 130]]);
  o += hillBand(back, { base: '#c58472', sh: '#b8766a', hi: '#dea08a' }, 20);
  // texture: little shrub dots (berries / dwarf birch) on the back hills
  let dots = ''; for (let i = 0; i < 90; i++) { const x = r() * W, y = at(back, x) + 8 + r() * 60; if (y > 470) continue; dots += circ(x, y, 1.6 + r() * 2, r() < 0.5 ? '#b0605a' : '#d49a6e', ' opacity="0.55"'); }
  o += dots;
  const midH = profile(458, [[200, 44, 130], [480, 30, 160], [760, 50, 140], [1000, 30, 100]]);
  o += hillBand(midH, { base: '#a85e58', sh: '#9a5456', hi: '#c47a68', hiOp: 0.7 }, 14);
  let d2 = ''; for (let i = 0; i < 60; i++) { const x = r() * W, y = at(midH, x) + 6 + r() * 30; if (y > 488) continue; d2 += circ(x, y, 1.4 + r() * 1.8, r() < 0.5 ? '#c86a4e' : '#8a4858', ' opacity="0.6"'); }
  o += d2;
  // front: low plum-russet mounds near the floor so the orange pup (y 406–486) sits on a darker, calmer tone
  const front = profile(484, [[80, 22, 90], [330, 14, 120], [620, 18, 110], [880, 24, 90]]);
  o += hillBand(front, { base: '#7e4856', sh: '#72404e', hi: '#9a5e64', hiOp: 0.6 }, 8, 500);
  let gr = ''; for (let i = 0; i < 40; i++) { const x = r() * W, y = at(front, x) + 1; gr += `M${f(x)} ${f(y)}l${f(-2 - r() * 2)} ${f(-5 - r() * 5)}M${f(x + 2)} ${f(y)}l${f(1 + r() * 2)} ${f(-6 - r() * 5)}`; }
  o += strokeP(gr, '#c8946a', 1.4, ' opacity="0.55"');
  const R = { base: '#8a8296', sh: '#766e84', hi: '#b0a8bc', out: '#5a5268' };
  o += rock(140, 490, 40, 18, R, 11) + rock(700, 490, 30, 13, R, 12) + rock(878, 476, 34, 16, R, 13) + rock(430, 440, 22, 10, R, 14);
  return { svg: svg(o) };
}

// ---- winter: snowy hills in blue night shades, an igloo with a warm glowing door ----
function igloo(x, base, R) {
  let o = '';
  const defs = rad('door', [[0, '#ffd88a', 0.75], [0.5, '#ffc070', 0.3], [1, '#ffb060', 0]]) + rad('spill', [[0, '#ffd08a', 0.6], [1, '#ffd08a', 0]]);
  // dome
  o += ell(x + 6, base + 3, R + 26, 6, '#2a3468', ' opacity="0.5"');
  o += pth(`M${x - R} ${base}A${R} ${R} 0 0 1 ${x + R} ${base}Z`, '#9aa4d4', ' stroke="#4a5490" stroke-width="2.4" stroke-linejoin="round"');
  o += pth(`M${f(x + R * 0.3)} ${f(base - Math.sqrt(1 - 0.09) * R + 1)}A${R - 1} ${R - 1} 0 0 1 ${x + R - 1} ${base}H${f(x + R * 0.3)}Z`, '#8490c6', ' opacity="0.9"');
  // block lines: horizontal rows + staggered joints
  let bl = '';
  for (let k = 1; k <= 3; k++) {
    const y = base - k * R / 3.6, hw = Math.sqrt(Math.max(0, R * R - (base - y) * (base - y)));
    bl += `M${f(x - hw)} ${f(y)}H${f(x + hw)}`;
    const yu = y - R / 3.6, n = 5 - k;
    for (let j = 0; j < n; j++) { const jx = x - hw + (j + (k % 2 ? 0.5 : 0.8)) * (2 * hw / n); bl += `M${f(jx)} ${f(y)}V${f(Math.max(yu, base - Math.sqrt(Math.max(0, R * R - (jx - x) * (jx - x)))) + 1)}`; }
  }
  { const y = base, hw = R; for (let j = 0; j < 5; j++) { const jx = x - hw + (j + 0.5) * (2 * hw / 5); bl += `M${f(jx)} ${f(y)}V${f(y - R / 3.6)}`; } }
  o += strokeP(bl, '#6a74ac', 1.4, ' opacity="0.75"');
  o += strokeP(`M${f(x - R * 0.78)} ${f(base - R * 0.45)}A${f(R * 0.9)} ${f(R * 0.9)} 0 0 1 ${f(x - R * 0.2)} ${f(base - R * 0.86)}`, '#d6dcf6', 2.6, ' opacity="0.7"');
  // entrance tunnel on the left with the warm door
  const tx = x - R * 0.55, tw = R * 0.62, th = R * 0.56;
  o += circ(tx - tw * 0.15, base - th * 0.5, R * 1.1, 'url(#door)');
  o += pth(`M${f(tx - tw)} ${base}V${f(base - th * 0.55)}A${f(tw * 0.6)} ${f(th * 0.6)} 0 0 1 ${f(tx)} ${f(base - th * 0.9)}H${f(tx + tw * 0.4)}V${base}Z`, '#a8b2de', ' stroke="#4a5490" stroke-width="2.2" stroke-linejoin="round"');
  o += pth(`M${f(tx - tw * 0.78)} ${base}V${f(base - th * 0.42)}A${f(tw * 0.3)} ${f(th * 0.36)} 0 0 1 ${f(tx - tw * 0.18)} ${f(base - th * 0.42)}V${base}Z`, '#ffc566', ' stroke="#8a5a3a" stroke-width="1.6" stroke-linejoin="round"');
  o += pth(`M${f(tx - tw * 0.66)} ${base}V${f(base - th * 0.38)}A${f(tw * 0.18)} ${f(th * 0.22)} 0 0 1 ${f(tx - tw * 0.3)} ${f(base - th * 0.38)}V${base}Z`, '#fff0b8', ' opacity="0.8"');
  // warm light spilling on the snow
  o += ell(tx - tw * 0.48, base + 3, 34, 6, 'url(#spill)');
  // a little vent hole with a faint steam curl
  o += strokeP(`M${x + 4} ${f(base - R - 4)}q-6 -8 0 -14q6 -6 0 -14`, '#c8d0f2', 2.6, ' opacity="0.35"');
  return { defs, o };
}
function farWinter() {
  const r = rng(501);
  let o = '';
  const back = profile(420, [[60, 70, 140], [300, 96, 130], [560, 60, 150], [820, 88, 140]]);
  o += hillBand(back, { base: '#33427e', sh: '#2c3a72', hi: '#56679e' }, 22);
  // starlit snow glints on the back ridge
  let g = ''; for (let i = 0; i < 26; i++) { const x = r() * W, y = at(back, x) + 4 + r() * 30; g += circ(x, y, 0.8 + r() * 0.8, '#c8d2ff', ` opacity="${f(0.3 + r() * 0.4)}"`); }
  o += g;
  const front = profile(470, [[150, 36, 120], [420, 22, 140], [720, 40, 130], [980, 26, 100]]);
  o += hillBand(front, { base: '#44558f', sh: '#3a4a84', hi: '#7484c0', hiOp: 0.85 }, 12);
  // blue shadow pools and small snow drifts
  let dr = ''; for (const [x, w] of [[300, 50], [520, 70], [880, 40], [90, 40]]) { const y = at(front, x) + 10; dr += ell(x, y, w, 4, '#2e3c74', ' opacity="0.55"') + ell(x - w * 0.2, y - 3, w * 0.6, 2.4, '#6a7ab8', ' opacity="0.5"'); }
  o += dr;
  const ig = igloo(740, Math.round(at(front, 740) + 8), 42);
  o += ig.o;
  return { svg: svg(o, ig.defs) };
}

// =====================================================================================
// HAZE (960x220, transparent, horizontally tileable)
// =====================================================================================
function mistHaze(zone, seed, n, rxR, ryR, yR) {
  const c = PAL[zone]; const r = rng(seed);
  const defs = rad('h0', [[0, c.haze[0], 1], [0.55, c.haze[0], 0.45], [1, c.haze[0], 0]]) + rad('h1', [[0, c.haze[1], 1], [0.55, c.haze[1], 0.4], [1, c.haze[1], 0]]);
  let o = '';
  for (let i = 0; i < n; i++) {
    const x = i * (W / n) + r() * 50, rx = rxR[0] + r() * (rxR[1] - rxR[0]), ry = ryR[0] + r() * (ryR[1] - ryR[0]);
    const y = Math.min(Math.max(yR[0] + r() * (yR[1] - yR[0]), ry + 4), 216 - ry), a = (r() - 0.5) * 8;
    for (const dx of [-W, 0, W]) { const X = x + dx; if (X + rx < -10 || X - rx > W + 10) continue; o += ell(X, y, rx, ry, `url(#h${i % 2})`, ` transform="rotate(${f(a)} ${f(X)} ${f(y)})"`); }
  }
  return svg(`<g opacity="${c.hazeOp}">${o}</g>`, defs, W, 220);
}
function hazeWinter() {
  // a soft aurora ribbon: periodic centre line (periods 960/2, 960/3, 960/5) so x = 0 and x = 960 match exactly
  const yc = x => 96 + 24 * Math.sin(TAU * x / 480 + 0.6) + 10 * Math.sin(TAU * x / 320 + 1.3) + 5 * Math.sin(TAU * x / 192 + 2.1);
  const pts = []; for (let x = -24; x <= W + 24; x += 8) pts.push([x, yc(x)]);
  const line = poly(pts);
  let o = '';
  o += strokeP(line, '#9a7cf0', 70, ' opacity="0.07"');
  o += strokeP(poly(pts.map(([x, y]) => [x, y - 10])), '#8a74ec', 44, ' opacity="0.09"');
  o += strokeP(line, '#3cc8a8', 26, ' opacity="0.11"');
  o += strokeP(poly(pts.map(([x, y]) => [x, y + 6])), '#6ef0b0', 9, ' opacity="0.14"');
  o += strokeP(poly(pts.map(([x, y]) => [x, y + 8])), '#c8ffe0', 2.4, ' opacity="0.16"');
  // soft vertical folds rising from the ribbon (thin rects with a bbox gradient), at periodic positions
  const defs = lin('ray', [[0, '#9a7cf0', 0], [0.6, '#5ee0b4', 0.6], [1, '#7cf4c0', 0.9]]);
  const r = rng(77); let rays = '';
  for (let i = 0; i < 24; i++) {
    const x = i * 40 + r() * 20, y = yc(x) + 8, h = 26 + r() * 40, w = 6 + r() * 8, op = 0.05 + r() * 0.06;
    for (const dx of [-W, 0, W]) { const X = x + dx; if (X + w < -8 || X > W + 8) continue; rays += rect(X, y - h, w, h, 'url(#ray)', ` rx="${f(w / 2)}" opacity="${f(op)}"`); }
  }
  o += rays;
  // a faint second, thinner violet ribbon higher up
  const y2 = x => 40 + 12 * Math.sin(TAU * x / 960 * 3 + 2.0) + 6 * Math.sin(TAU * x / 240);
  const p2 = []; for (let x = -24; x <= W + 24; x += 8) p2.push([x, y2(x)]);
  o += strokeP(poly(p2), '#b08cf4', 16, ' opacity="0.08"') + strokeP(poly(p2), '#7ce8c0', 4, ' opacity="0.08"');
  return svg(`<g opacity="0.8">${o}</g>`, defs, W, 220);
}
function hazeSummer() {
  // thin cloud wisps (long, flat) in a warm white
  const c = PAL.summer; const r = rng(311);
  const defs = rad('h0', [[0, c.haze[0], 1], [0.6, c.haze[0], 0.5], [1, c.haze[0], 0]]) + rad('h1', [[0, c.haze[1], 1], [0.6, c.haze[1], 0.45], [1, c.haze[1], 0]]);
  let o = '';
  for (let i = 0; i < 8; i++) {
    const x = i * 120 + r() * 60, y = 20 + r() * 110, rx = 110 + r() * 110, ry = 5 + r() * 8;
    for (const dx of [-W, 0, W]) {
      const X = x + dx; if (X + rx < -10 || X - rx > W + 10) continue;
      o += ell(X, y, rx, ry, `url(#h${i % 2})`) + ell(X + rx * 0.25, y - ry * 0.8, rx * 0.5, ry * 0.7, 'url(#h0)', ' opacity="0.7"');
    }
  }
  return svg(`<g opacity="${c.hazeOp}">${o}</g>`, defs, W, 220);
}

// =====================================================================================
// GROUND (960x540, transparent above a flat slide edge at y 489)
// =====================================================================================
function groundBase(c) {
  const defs = linU('gg', [[0, c.top], [0.3, c.mid], [1, c.bot]], 0, FLOOR, 0, H);
  let o = rect(0, FLOOR, W, H - FLOOR, 'url(#gg)');
  o += rect(0, FLOOR, W, 3, c.lip);                       // lighter lip 489–492
  o += rect(0, FLOOR + 4, W, 1.5, c.line, ' opacity="0.45"'); // darker under-line 493–494.5
  return { defs, o };
}
// cracks (only below y 500): jagged polylines with a light edge
function cracks(r, n, col, hi, y0 = 503, y1 = 534) {
  let d = '', dh = '';
  for (let i = 0; i < n; i++) {
    let x = 30 + r() * 900, y = y0 + r() * (y1 - y0 - 10); const pts = [[x, y]];
    const k = 3 + Math.floor(r() * 3); for (let j = 0; j < k; j++) { x += 10 + r() * 22; y = Math.max(y0, Math.min(y1, y + (r() - 0.5) * 10)); pts.push([x, y]); }
    d += poly(pts); dh += poly(pts.map(([px, py]) => [px, py + 1.4]));
    if (r() < 0.6) { const b = pts[1 + Math.floor(r() * (pts.length - 1))]; d += `M${f(b[0])} ${f(b[1])}l${f(6 + r() * 8)} ${f(4 + r() * 5)}`; }
  }
  return strokeP(dh, hi, 1.2, ' opacity="0.6"') + strokeP(d, col, 1.4, ' opacity="0.55"');
}
function specks(r, n, col, op, y0 = 502, y1 = 538) { let s = ''; for (let i = 0; i < n; i++) s += `<circle cx="${f(r() * W)}" cy="${f(y0 + r() * (y1 - y0))}" r="${f(0.6 + r() * 0.9)}"/>`; return `<g fill="${col}" opacity="${op}">${s}</g>`; }
function groundSpring() {
  const c = PAL.spring.gr, r = rng(61); let { defs, o } = groundBase(c);
  // melt puddles: darker teal ellipses with a light reflection line
  for (const [x, y, w] of [[120, 516, 44], [340, 526, 60], [600, 512, 36], [790, 524, 54], [930, 510, 26], [480, 532, 30]]) {
    o += ell(x, y, w, w * 0.16, '#5e9aa6', ' opacity="0.7"') + ell(x, y - 0.5, w * 0.92, w * 0.12, '#79b4bc', ' opacity="0.8"') + strokeP(`M${f(x - w * 0.5)} ${f(y - 1)}h${f(w * 0.5)}`, '#e2f4f0', 1.4, ' opacity="0.8"');
  }
  o += cracks(r, 7, c.line, c.b);
  o += specks(r, 40, c.b, 0.7);
  return svg(o, defs);
}
function groundSummer() {
  const c = PAL.summer.gr, r = rng(71); let { defs, o } = groundBase(c);
  o += cracks(r, 11, '#5f8ec4', '#ffffff');
  // pale blue melt sheen streaks
  let s = ''; for (let i = 0; i < 12; i++) { const x = r() * W, y = 506 + r() * 30; s += `M${f(x)} ${f(y)}h${f(20 + r() * 50)}`; }
  o += strokeP(s, '#f6fbff', 2, ' opacity="0.7"');
  o += specks(r, 30, '#8fb2da', 0.5);
  return svg(o, defs);
}
function groundAutumn() {
  const c = PAL.autumn.gr, r = rng(81); let { defs, o } = groundBase(c);
  o += cracks(r, 6, c.line, c.b, 503, 522);
  o += specks(r, 30, c.b, 0.6, 502, 520);
  // fallen leaves at the very bottom (y 520–540)
  for (let i = 0; i < 26; i++) {
    const x = 10 + r() * 940, y = 524 + r() * 14, s = 3 + r() * 2.6, a = r() * 360, col = ['#d8643c', '#c84a3c', '#e08a3e', '#b8503e'][Math.floor(r() * 4)];
    o += `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(a)})"><path d="M${f(-s * 1.4)} 0Q0 ${f(-s)} ${f(s * 1.4)} 0Q0 ${f(s)} ${f(-s * 1.4)} 0Z" fill="${col}" stroke="${mix(col, '#3a1810', 0.4)}" stroke-width="0.8"/><path d="M${f(-s)} 0H${f(s)}" stroke="#ffd0a8" stroke-width="0.6" opacity="0.7"/></g>`;
  }
  return svg(o, defs);
}
function groundWinter() {
  const c = PAL.winter.gr, r = rng(91); let { defs, o } = groundBase(c);
  // soft snow drift waves
  let st = ''; for (const [y, a] of [[510, 2.5], [526, 3]]) { st += `M0 ${y}`; for (let x = 0; x < W; x += 80) st += `Q${x + 40} ${f(y + (x / 80 % 2 ? a : -a))} ${x + 80} ${y}`; }
  o += strokeP(st, c.line, 1.6, ' opacity="0.35"');
  o += specks(r, 40, c.line, 0.35);
  // sparkles in the snow
  let tw = ''; for (let i = 0; i < 16; i++) tw += twinkle(10 + r() * 940, 504 + r() * 32, 1.8 + r() * 2, 0.2);
  o += pth(tw, '#ffffff', ' opacity="0.8"');
  o += specks(r, 40, c.b, 0.8);
  return svg(o, defs);
}

// =====================================================================================
// PARTICLES (32x32 centred, soft transparent edges)
// =====================================================================================
const P = {};
const ps = (body, defs = '') => svg(body, defs, 32, 32);
const glow = (id, col, a = 0.8) => rad(id, [[0, col, a], [1, col, 0]]);
P.sparkle = ps(`<circle cx="16" cy="16" r="14" fill="url(#g)"/><path d="${twinkle(16, 16, 14, 0.13)}" fill="#ffffff" stroke="#ffe08a" stroke-width="1" stroke-linejoin="round"/><path d="${twinkle(16, 16, 6.5, 0.2)}" fill="#fffbe6"/>`, glow('g', '#fff6c8', 0.85));
P.twinkle = ps(`<circle cx="16" cy="16" r="12" fill="url(#g)"/><path d="${twinkle(16, 16, 10, 0.18)}" fill="#ffffff"/><path d="${twinkle(16, 16, 6, 0.3)}" fill="#f4f8ff" transform="rotate(45 16 16)" opacity="0.8"/><circle cx="16" cy="16" r="2.2" fill="#ffffff"/>`, glow('g', '#e8f0ff', 0.7));
P.dust = ps(`<g fill="url(#g)"><circle cx="12" cy="18" r="9"/><circle cx="19" cy="14" r="10"/><circle cx="21" cy="20" r="8"/></g><g fill="#ffffff" opacity="0.6"><circle cx="12.5" cy="17.5" r="4.6"/><circle cx="18.5" cy="14" r="5.4"/><circle cx="20.5" cy="19.5" r="4"/></g><g fill="#ffffff"><circle cx="8" cy="11" r="1"/><circle cx="25" cy="9" r="0.9"/><circle cx="26" cy="25" r="0.8"/></g>`, rad('g', [[0, '#f2f8ff', 0.85], [0.6, '#cfe0f4', 0.45], [1, '#cfe0f4', 0]]));
P.droplet = ps(`<circle cx="16" cy="16" r="9" fill="#ffffff" fill-opacity="0.14"/><circle cx="16" cy="16" r="9.6" fill="none" stroke="#5b6aa0" stroke-opacity="0.35" stroke-width="1.2"/><circle cx="16" cy="16" r="8.2" fill="none" stroke="url(#ir)" stroke-width="2.4"/><path d="M11.2 13.6A5.6 5.6 0 0 1 15 10.6" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/><circle cx="19.6" cy="19.8" r="1.1" fill="#ffffff" opacity="0.9"/>`, lin('ir', [[0, '#ffc4e6'], [0.5, '#b6f0ff'], [1, '#fff2a8']], 1, 1));
P.mote = ps(`<circle cx="16" cy="16" r="12" fill="url(#g)"/><circle cx="16" cy="16" r="3.2" fill="#fffbf0"/><circle cx="15.2" cy="15.2" r="1.2" fill="#ffffff"/>`, glow('g', '#fff0e0', 0.7));
P.shoot = ps(`<path d="M1 16L25 13.2A2.8 2.8 0 0 1 25 18.8Z" fill="url(#t)"/><circle cx="25.5" cy="16" r="6" fill="url(#g)"/><path d="${twinkle(25.5, 16, 5, 0.22)}" fill="#ffffff"/>`, lin('t', [[0, '#cfe8ff', 0], [0.7, '#e8fff4', 0.6], [1, '#ffffff', 0.95]], 1, 0) + glow('g', '#f0fff8', 0.85));
P.spark = ps(`<circle cx="16" cy="16" r="13" fill="url(#g)"/><path d="${twinkle(16, 16, 12, 0.18)}" fill="#e6fcff" stroke="#3ab8e0" stroke-width="1.1" stroke-linejoin="round"/><path d="${twinkle(16, 16, 6.5, 0.26)}" fill="#ffffff" transform="rotate(45 16 16)"/><circle cx="16" cy="16" r="2.4" fill="#ffffff"/>`, glow('g', '#7ce4ff', 0.75));
P.star = ps(`<circle cx="16" cy="16.5" r="14" fill="url(#g)"/><path d="${star5(16, 16.8, 11.5, 5.2)}" fill="#ffd94a" stroke="#d08a18" stroke-width="1.8" stroke-linejoin="round"/><path d="M11.4 13.6L14.6 13.2L15.8 9.8" fill="none" stroke="#fff6c0" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`, glow('g', '#fff0a0', 0.5));
// ice chip: a faceted pale-blue shard
P.crumb = ps(`<path d="M9 20L12 9L21 7L25 15L20 25L12 25Z" fill="#cfe8f8" stroke="#6a96c8" stroke-width="1.5" stroke-linejoin="round"/><path d="M12 9L16 16L21 7M16 16L25 15M16 16L12 25" fill="none" stroke="#8ab2dc" stroke-width="1" stroke-linejoin="round"/><path d="M16 16L25 15L20 25L12 25Z" fill="#a6c8ec" opacity="0.8"/><path d="M12.6 11.4L15 15.2" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round"/>`);
// 6-armed snowflake (white with a soft blue edge so it reads on light skies too)
{
  let arms = ''; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 - Math.PI / 2, cx = Math.cos(a), sy = Math.sin(a); const p = (k) => [16 + cx * k, 16 + sy * k]; const [x1, y1] = p(12), [bx, by] = p(7.5), [b2x, b2y] = p(4); const bl = (bx0, by0, L, s) => { const b = a + s * 0.85; return `M${f(bx0)} ${f(by0)}L${f(bx0 + Math.cos(b) * L)} ${f(by0 + Math.sin(b) * L)}`; }; arms += `M16 16L${f(x1)} ${f(y1)}` + bl(bx, by, 4, 1) + bl(bx, by, 4, -1) + bl(b2x, b2y, 2.6, 1) + bl(b2x, b2y, 2.6, -1); }
  P.flake = ps(`<circle cx="16" cy="16" r="14" fill="url(#g)"/>${strokeP(arms, '#8fb4e0', 3.6, ' opacity="0.7"')}${strokeP(arms, '#ffffff', 1.8)}<circle cx="16" cy="16" r="2.2" fill="#ffffff" stroke="#8fb4e0" stroke-width="0.8"/>`, glow('g', '#e6f0ff', 0.45));
}
// small orange-red tundra leaf (dwarf birch / willow): rounded, toothed edge hint, midrib + stem
P.leaf = ps(`<g transform="rotate(-25 16 16)"><path d="M5 16C7 9 13 6.5 19 8C24 9.5 27 13 27.5 16C27 19 24 22.5 19 24C13 25.5 7 23 5 16Z" fill="#e0643a" stroke="#9a3420" stroke-width="1.5" stroke-linejoin="round"/><path d="M6 16C10 11 16 9.6 20 10.4C23 11.2 25 13 26 15.4L6 16Z" fill="#ec8a4a" opacity="0.8"/><path d="M5.5 16H26M11 16L14 12M11 16L14 20M17 16L20 11.6M17 16L20 20.4" fill="none" stroke="#ffc49a" stroke-width="1" stroke-linecap="round" opacity="0.85"/><path d="M5.5 16L1.8 17.4" stroke="#7a3a1a" stroke-width="1.6" stroke-linecap="round"/></g>`);
// cotton-grass seed fluff: a white silky puff with a tiny stem
P.fluff = ps(`<circle cx="16" cy="13" r="12" fill="url(#g)"/><g stroke="#ffffff" stroke-width="1.1" stroke-linecap="round" opacity="0.9">${Array.from({ length: 11 }, (_, i) => { const a = -Math.PI * 0.95 + i * Math.PI * 0.9 / 5; return `<path d="M16 17L${f(16 + Math.cos(a) * 9)} ${f(14 + Math.sin(a) * 8)}"/>`; }).join('')}</g><circle cx="16" cy="12.5" r="5.6" fill="#ffffff" opacity="0.85"/><circle cx="14.2" cy="10.8" r="2" fill="#ffffff"/><path d="M16 17.5Q16.6 23 15.4 28" fill="none" stroke="#8a9a5a" stroke-width="1.4" stroke-linecap="round"/><circle cx="16" cy="17.4" r="1.4" fill="#a8946a"/>`, rad('g', [[0, '#ffffff', 0.85], [0.55, '#f2f6f0', 0.5], [1, '#e8f0e8', 0]]));
// tiny friendly bird gliding right, wings up (reads as ~32x20 in the middle of the box)
P.bird = ps(`<path d="M15.5 17C13 12 9.6 8.6 6 7.4C9.6 6.6 14 9.6 17.6 16Z" fill="#46526e" stroke="#2e3850" stroke-width="1" stroke-linejoin="round"/><path d="M6 19C9 16.2 14 15.4 19 16C22.6 16.4 25.4 17.4 27 18.8C24.6 21 20 22.4 15 22C10.6 21.6 7.6 20.6 6 19Z" fill="#56627e" stroke="#2e3850" stroke-width="1.2" stroke-linejoin="round"/><path d="M9 20.6C12 21.8 18 22.2 22.6 20.8" fill="none" stroke="#e8ecf4" stroke-width="1.4" stroke-linecap="round" opacity="0.85"/><path d="M14 17.4C15 12 17.6 7.2 21.4 5.6C20.6 9.6 19.6 13.6 17.8 17Z" fill="#5e6a88" stroke="#2e3850" stroke-width="1" stroke-linejoin="round"/><path d="M27 18.6L30.4 19.4L27 20.2Z" fill="#f0a040"/><circle cx="24.4" cy="18.2" r="0.9" fill="#ffffff"/><path d="M6.4 19L2.4 17.4L3 20.8Z" fill="#4a5672"/>`);
// small water drip (teardrop)
P.drip = ps(`<circle cx="16" cy="19" r="10" fill="url(#g)"/><path d="M16 5C17.4 10 22 14.6 22 19.4A6 6 0 0 1 10 19.4C10 14.6 14.6 10 16 5Z" fill="#a6dcf2" stroke="#4f92c2" stroke-width="1.5" stroke-linejoin="round"/><path d="M16 21C19 21 20.4 19.6 20.6 18" fill="none" stroke="#6fb0dc" stroke-width="1.4" stroke-linecap="round" opacity="0.8"/><path d="M13 17.8C13 15.8 14 13.8 15 12.4" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/>`, glow('g', '#c8f0ff', 0.45));

// ---------- palette.json ----------
// banner = level-banner colour; accent = highlight colour on that sky; hud = HUD pill background (a deep tone of the
// sky that white text reads on); sky = measured mean of sky.svg (sheet.js prints it); skyTop = sky.svg top row
// (= gradient stop 0, for extending the sky upward in portrait); tint = ice-hole tint toward the season's floor cast.
const PALETTE_JSON = {
  spring: { banner: '#3a9e8c', accent: '#ffd66e', hud: '#2c6a74', sky: '#aecec4', skyTop: PAL.spring.sky[0][1], tint: '#a6cfca' },
  summer: { banner: '#e39a32', accent: '#fff0a0', hud: '#2e5c94', sky: '#b6bfc1', skyTop: PAL.summer.sky[0][1], tint: '#cfe0f0' },
  autumn: { banner: '#cf5a4a', accent: '#ffd08a', hud: '#5a3a78', sky: '#c8a6b7', skyTop: PAL.autumn.sky[0][1], tint: '#d2c8de' },
  winter: { banner: '#4f5cc4', accent: '#8cf2c4', hud: '#141a48', sky: '#20335f', skyTop: PAL.winter.sky[0][1], tint: '#8c94cc' },
};

// ---------- write ----------
const ZONES = ['spring', 'summer', 'autumn', 'winter'];
const SKY = { spring: skySpring, summer: skySummer, autumn: skyAutumn, winter: skyWinter };
const FAR = { spring: farSpring, summer: farSummer, autumn: farAutumn, winter: farWinter };
const GROUND = { spring: groundSpring, summer: groundSummer, autumn: groundAutumn, winter: groundWinter };
const HAZE = {
  spring: () => mistHaze('spring', 111, 9, [90, 190], [20, 42], [50, 170]),
  summer: hazeSummer,
  autumn: () => mistHaze('autumn', 131, 9, [90, 200], [22, 44], [50, 170]),
  winter: hazeWinter,
};
const files = {};
for (const z of ZONES) {
  files[`zones/${z}/sky.svg`] = SKY[z]();
  files[`zones/${z}/far.svg`] = FAR[z]().svg;
  files[`zones/${z}/haze.svg`] = HAZE[z]();
  files[`zones/${z}/ground.svg`] = GROUND[z]();
}
files['zones/palette.json'] = JSON.stringify(PALETTE_JSON, null, 2) + '\n';
const PARTICLES = ['sparkle', 'twinkle', 'dust', 'droplet', 'mote', 'shoot', 'spark', 'star', 'crumb', 'flake', 'leaf', 'fluff', 'bird', 'drip'];
for (const k of PARTICLES) files['particles/' + k + '.svg'] = P[k];
for (const [rel, data] of Object.entries(files)) {
  if (/<text|<script|<image|<filter|href=|@import|url\((?!#)/.test(data)) throw new Error('forbidden content in ' + rel);
  const p = path.join(OUT, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, data);
  const kb = Buffer.byteLength(data) / 1024; console.log(rel.padEnd(30), kb.toFixed(1) + ' KB', kb >= 60 ? 'TOO BIG' : '');
}
// remove particles that are no longer part of the set
const pdir = path.join(OUT, 'particles');
for (const fn of fs.readdirSync(pdir)) if (fn.endsWith('.svg') && !PARTICLES.includes(fn.slice(0, -4))) { fs.unlinkSync(path.join(pdir, fn)); console.log('removed particles/' + fn); }
module.exports = { PAL, PALETTE_JSON, PARTICLES };
