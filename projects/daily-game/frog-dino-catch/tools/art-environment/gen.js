// Pebble's Dino Catch: environment art generator (one dinosaur valley in four seasons + particles).
// Writes original, hand-authored, procedurally laid-out SVGs (seeded, deterministic).
// Usage: node gen.js [assetsDir]
// Contract: docs/DESIGN.md §2, §3, §4.2, §4.3. Static SIDE view of one little valley stream:
//   sky.svg     opaque: sky gradient + Mama's far bank (top edge ≈ 304, her feet walk at 318) + the stream (y 372 → 540)
//   hills.svg   far mountain / hills and trees whose bottoms sit on the far bank (≈ 305), low contrast
//   clouds.svg  960x220 tileable soft cloud strip (drawn at y 40, drifting)
//   reeds.svg   960x80 tileable band drawn at y 300..380: grass fringe + tufts covering Mama's feet, reeds at the water
//   ground.svg  Pebble's meadow: wet pebbles + foam at the near bank edge (≈ 440), grass to the floor (492) and below;
//               seamless when mirrored (all edges use cosine terms => zero slope at x 0 / 960); props at x < 120 / > 840
// The play band (y 300..480) is calm, mid-toned and low-saturated (dusty sage / teal-grey / khaki / frost) so the
// leaf-green frog, the sky-blue / coral / mint / gold eggs and lavender-blue Mama always win.
// sky.svg: the outer 14 px columns and the top 10 px rows hold nothing but the gradient bands (they get stretched).
const fs = require('fs');
const path = require('path');
const OUT = process.argv[2] || path.join(__dirname, '../../game/assets/default');
const W = 960, H = 540;
const BANK = 304, BANK_FOOT = 372, NEAR = 440;
const f = n => (Math.round(n * 10) / 10).toString();

// ---------- helpers ----------
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function svg(body, defs = '', w = W, h = H) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
}
const circ = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${extra}/>`;
const ell = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${extra}/>`;
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}"${extra}/>`;
const pth = (d, fill, extra = '') => d ? `<path d="${d}" fill="${fill}"${extra}/>` : '';
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
const strokeP = (d, col, w, extra = '') => d ? `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>` : '';
const stops = s => s.map(([o, c, a]) => `<stop offset="${f(o * 1000) / 1000}" stop-color="${c}"${a !== undefined ? ` stop-opacity="${a}"` : ''}/>`).join('');
const lin = (id, s, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops(s)}</linearGradient>`;
const linU = (id, x1, y1, x2, y2, s) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}">${stops(s)}</linearGradient>`;
const rad = (id, s, extra = '') => `<radialGradient id="${id}"${extra}>${stops(s)}</radialGradient>`;
const poly = pts => pts.map((p, i) => (i ? 'L' : 'M') + f(p[0]) + ' ' + f(p[1])).join('');
const twinkle = (x, y, R, k = 0.16) => `M${f(x)} ${f(y - R)}Q${f(x + R * k)} ${f(y - R * k)} ${f(x + R)} ${f(y)}Q${f(x + R * k)} ${f(y + R * k)} ${f(x)} ${f(y + R)}Q${f(x - R * k)} ${f(y + R * k)} ${f(x - R)} ${f(y)}Q${f(x - R * k)} ${f(y - R * k)} ${f(x)} ${f(y - R)}Z`;
const starPath = (x, y, R, r, rot = -90) => { const p = []; for (let i = 0; i < 10; i++) { const a = (rot + i * 36) * Math.PI / 180, q = i % 2 ? r : R; p.push([x + Math.cos(a) * q, y + Math.sin(a) * q]); } return poly(p) + 'Z'; };
const edgeAt = (pts, x) => { for (let i = 1; i < pts.length; i++) if (pts[i][0] >= x) { const a = pts[i - 1], b = pts[i], t = (x - a[0]) / ((b[0] - a[0]) || 1); return a[1] + (b[1] - a[1]) * t; } return pts[pts.length - 1][1]; };
const bandDown = (pts, yB) => poly(pts) + `L${f(pts[pts.length - 1][0])} ${yB}L${f(pts[0][0])} ${yB}Z`;
const dot = (x, y, r) => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0`;
// an edge from cosine terms with integer cycle counts: tiles with period 960 AND has zero slope at x = 0 / 960
// (so a mirrored copy joins without a kink)
function cosEdge(x0, x1, base, terms, step = 4) { const pts = []; for (let x = x0; x <= x1 + 0.01; x += step) { let y = base; for (const [amp, n] of terms) y += amp * Math.cos(2 * Math.PI * n * x / W); pts.push([x, y]); } return pts; }
// wrap-around placement for tileable strips
const wrap = (x, w, fn) => { for (const dx of [-W, 0, W]) { const X = x + dx; if (X + w < -20 || X - w > W + 20) continue; fn(X); } };
// a soft cluster of round lumps (canopies, bushes, clouds); returns [x, y, r] list
function lumps(cx, cy, rx, ry, n, seed, rMin = 0.45, rMax = 0.7) {
  const r = rng(seed); const L = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + r() * 0.6, k = 0.55 + r() * 0.35; const R = Math.min(rx, ry) * (rMin + r() * (rMax - rMin)); L.push([cx + Math.cos(a) * rx * k * 0.75, cy + Math.sin(a) * ry * k * 0.7, R]); }
  L.push([cx, cy, Math.min(rx, ry) * 0.75]);
  return L;
}
const lumpsD = (L, dx = 0, dy = 0, k = 1) => L.map(([x, y, R]) => dot(x + dx, y + dy, R * k)).join('');

// ---------- palettes ----------
// sky: gradient stops over y 0..BANK+6 ; bank: [y, colour] down the far bank ; water: [y, colour] for the stream
const PAL = {
  sunny: { // Spring Blossom
    sky: [[0, '#93c4e4'], [0.3, '#acd3ec'], [0.62, '#d6e8f0'], [0.86, '#f1e5e8'], [1, '#f5e2e3']],
    haze: '#eee3e8',
    bank: [[300, '#c3cdb1'], [312, '#b2c1a6'], [345, '#a2b39c'], [372, '#93a38f']], bankLip: '#d9dfc6', bankOut: '#7f8f7b',
    earth: '#a3958a', earthSh: '#887b72', stone: '#bdb7ae', stoneSh: '#9f9890',
    water: [[372, '#7f9aa3'], [384, '#8ea9af'], [410, '#9fb9ba'], [440, '#b0c8c3'], [540, '#bad0c8']], waterHi: '#f1f6f2', waterSh: '#6f8b94',
    hl: { far: '#d6c6c2', farSh: '#c6b3b0', farHi: '#e8dcd8', mid: '#b4c4ad', midSh: '#a2b39e', near: '#a8b9a1', nearSh: '#97a993', out: '#86957f',
      trunk: '#a08a80', trunkSh: '#86716b', bl: '#efc4d2', blSh: '#dfa8bc', blHi: '#fae2ea', blOut: '#c08b9f',
      fr: '#8ea98f', frHi: '#b2c9ae', frOut: '#6f8a72' },
    cl: { a: '#ffffff', b: '#dbe6f2', hi: '#ffffff', op: 0.9 },
    rd: { grass: '#8ea38a', grassHi: '#bccab0', grassSh: '#7a8f78', reed: '#8aa08c', reedHi: '#b9cbb3', flower: ['#f3c4d4', '#ffffff', '#d9cdee'], centre: '#f4dca0' },
    gr: { lip: '#b2a591', lipSh: '#978b7a', pebble: '#bdb8b0', pebbleSh: '#9d978f', foam: '#f6faf7',
      m0: '#a6c0a2', m1: '#98b596', m2: '#8aa98d', m3: '#7d9b88', blade: '#7f977f', bladeHi: '#c3d3ba', edge: '#7d927a' },
  },
  rain: { // Summer Showers
    sky: [[0, '#6c868c'], [0.32, '#87a0a1'], [0.66, '#adbab3'], [0.88, '#cbcbbd'], [1, '#d4cfbf']],
    haze: '#c9cbbf',
    bank: [[300, '#a3b19c'], [312, '#93a491'], [345, '#85978a'], [372, '#788a81']], bankLip: '#bac3ac', bankOut: '#66786e',
    earth: '#918679', earthSh: '#79706a', stone: '#a6a49c', stoneSh: '#8a8983',
    water: [[372, '#6c8086'], [384, '#7a8f93'], [410, '#8a9ea0'], [440, '#9aadac'], [540, '#a4b5b2']], waterHi: '#e6eeec', waterSh: '#5d7178',
    hl: { far: '#a2aea8', farSh: '#929f9a', farHi: '#bcc5bf', mid: '#93a596', midSh: '#859889', near: '#879c8c', nearSh: '#78907f', out: '#677c6d',
      trunk: '#8c8074', trunkSh: '#766c62', fr: '#7b9a85', frHi: '#a4bea9', frOut: '#5d7a66', bl: '#c6a4b4', blSh: '#b08ea0', blHi: '#dcc0cc', blOut: '#8f7080' },
    cl: { a: '#eef0f0', b: '#9fb0b2', hi: '#fafbfb', op: 0.95 },
    rd: { grass: '#7a8f80', grassHi: '#a6b8a6', grassSh: '#66796c', reed: '#738a7c', reedHi: '#a2b7a5', flower: ['#ffffff', '#d4c7ea', '#ffffff'], centre: '#eed99a' },
    gr: { lip: '#9e9384', lipSh: '#837a6f', pebble: '#a7a59f', pebbleSh: '#8b8a85', foam: '#eef3f2',
      m0: '#93a998', m1: '#879e8d', m2: '#7b9283', m3: '#6f877a', blade: '#6c8473', bladeHi: '#adc1ad', edge: '#68806f', puddle: '#a9b6b6', puddleRim: '#7f8c84', puddleHi: '#e9eeea' },
  },
  wind: { // Autumn Breeze
    sky: [[0, '#eecbbd'], [0.3, '#f3c9aa'], [0.62, '#f1bb8e'], [0.86, '#eaa97b'], [1, '#e6a378']],
    haze: '#f0c3a2',
    bank: [[300, '#cdb594'], [312, '#c0a788'], [345, '#b19a80'], [372, '#a08c78']], bankLip: '#dfcaa8', bankOut: '#8f7a66',
    earth: '#a08676', earthSh: '#866f63', stone: '#b9aba0', stoneSh: '#9c8f86',
    water: [[372, '#8d8f8e'], [384, '#9a9d98'], [410, '#a9aba2'], [440, '#b7b6aa'], [540, '#bfbdaf']], waterHi: '#fbf1e4', waterSh: '#7a7c7e',
    hl: { far: '#dcae9c', farSh: '#cf9e8e', farHi: '#ecc6b4', mid: '#c9a98c', midSh: '#b89a80', near: '#bfa186', nearSh: '#ad9179', out: '#94786a',
      trunk: '#8f7268', trunkSh: '#775e57', mp: '#d98557', mpSh: '#c46e4c', mpHi: '#eca779', mpOut: '#9f5a44', mp2: '#cf9a5c', mp2Sh: '#b9844e', mp2Hi: '#e5b67c', mp2Out: '#94673e',
      fr: '#a6a17e', frHi: '#c6c09c', frOut: '#82805f' },
    cl: { a: '#fff4ea', b: '#e7bfac', hi: '#ffffff', op: 0.88 },
    rd: { grass: '#ab9878', grassHi: '#d4c2a0', grassSh: '#927f64', reed: '#a29271', reedHi: '#cdbd98', flower: ['#c8b3dc', '#f2ece4', '#c8b3dc'], centre: '#e6c88a' },
    gr: { lip: '#ad9a86', lipSh: '#927f6f', pebble: '#bbaea4', pebbleSh: '#9e9188', foam: '#fbf4ea',
      m0: '#b8b08e', m1: '#aba584', m2: '#9e9a7b', m3: '#8f8c72', blade: '#8c8764', bladeHi: '#d1c9a4', edge: '#857f60' },
  },
  snow: { // Winter Snow
    sky: [[0, '#47487f'], [0.3, '#5d5a96'], [0.6, '#8b7cb5'], [0.85, '#c0a2c8'], [1, '#d2b6cf']],
    haze: '#c4aecf',
    bank: [[300, '#e6e6f2'], [312, '#d8d9ea'], [345, '#cacce0'], [372, '#b7bad3']], bankLip: '#f6f6fc', bankOut: '#9a9dbc',
    earth: '#8d89a3', earthSh: '#77738f', stone: '#a7a6bd', stoneSh: '#8d8ca6',
    water: [[372, '#5d6690'], [384, '#68729a'], [410, '#7781a6'], [440, '#8790b2'], [540, '#8f98b8']], waterHi: '#e2e6fb', waterSh: '#4e5680',
    hl: { far: '#bab2d6', farSh: '#a59cc8', farHi: '#d8d2ea', mid: '#c9c8e0', midSh: '#b2b2d0', near: '#d4d5e8', nearSh: '#bcbdd8', out: '#8d8fb2',
      trunk: '#7b6f86', trunkSh: '#665c74', pn: '#647a94', pnSh: '#566a84', pnHi: '#7d93aa', pnOut: '#475973', snow: '#f4f5fd', snowSh: '#d2d5ec',
      pool: '#8fb0bf', poolHi: '#d6e8ee', rock: '#9a96b0', rockSh: '#827e9a', steam: '#ffffff' },
    cl: { a: '#c5bce2', b: '#7d72aa', hi: '#ece8ff', op: 0.6 },
    rd: { grass: '#aeb1cb', grassHi: '#e9eaf6', grassSh: '#9295b4', reed: '#9a9db9', reedHi: '#dcdeef', flower: ['#ffffff', '#ffffff', '#ffffff'], centre: '#e8e6f6', snow: '#f7f8ff' },
    gr: { lip: '#9893ab', lipSh: '#7f7a94', pebble: '#aba9bf', pebbleSh: '#8f8da8', foam: '#e9edff', ice: '#dfe6f6',
      m0: '#d0d3e5', m1: '#c4c7dc', m2: '#b7bbd3', m3: '#a9adc8', blade: '#a3a7c3', bladeHi: '#f2f3fb', edge: '#9a9ebc', snow: '#f6f7ff', snowSh: '#d6d9ee' },
  },
};
const ramp = (s, y) => { if (y <= s[0][0]) return s[0][1]; for (let i = 1; i < s.length; i++) if (y <= s[i][0]) return mix(s[i - 1][1], s[i][1], (y - s[i - 1][0]) / (s[i][0] - s[i - 1][0])); return s[s.length - 1][1]; };
const bankAt = (z, y) => ramp(PAL[z].bank, y);
const waterAt = (z, y) => ramp(PAL[z].water, y);

// =====================================================================================
// SKY (opaque 960x540): sky gradient + sun / stars, the far bank and the stream
// =====================================================================================
const M = 16; // keep details out of the stretched outer columns
// far-bank top edge: gentle, cosine terms, flat-ish at the edges
const bankEdge = z => cosEdge(-8, 968, BANK, [[1.6, 3], [1.0, 7], [0.6, 13]]);
function skyBase(z, extra = '') {
  const c = PAL[z];
  const skyStops = c.sky.map(([o, col]) => [o, col]);
  const bankStops = c.bank.map(([y, col]) => [(y - 296) / (BANK_FOOT + 6 - 296), col]);
  const wStops = c.water.map(([y, col]) => [(y - BANK_FOOT) / (H - BANK_FOOT), col]);
  let defs = linU('sk', 0, 0, 0, BANK + 6, skyStops) + linU('bk', 0, 296, 0, BANK_FOOT + 6, bankStops) + linU('wt', 0, BANK_FOOT, 0, H, wStops) +
    linU('hz', 0, BANK - 40, 0, BANK + 2, [[0, c.haze, 0], [0.75, c.haze, 0.7], [1, c.haze, 0.9]]) +
    linU('wsh', 0, BANK_FOOT, 0, BANK_FOOT + 22, [[0, c.waterSh, 0.55], [1, c.waterSh, 0]]) + extra;
  let o = rect(0, 0, W, BANK + 8, 'url(#sk)');
  o += rect(0, BANK - 40, W, 44, 'url(#hz)');
  o += rect(0, BANK_FOOT - 2, W, H - BANK_FOOT + 2, 'url(#wt)');
  const be = bankEdge(z);
  // bank body (top edge wavy), then the earthy face that drops into the water
  const face = cosEdge(-8, 968, BANK_FOOT - 8, [[2.2, 5], [1.2, 12]]);
  o += pth(bandDown(be, BANK_FOOT + 2), 'url(#bk)');
  o += strokeP(poly(be.map(([x, y]) => [x, y + 1.6])), c.bankLip, 2.6, ' opacity="0.9"');
  o += pth(poly(face) + `L968 ${BANK_FOOT + 3}L-8 ${BANK_FOOT + 3}Z`, c.earth);
  o += pth(poly(face.map(([x, y]) => [x, y + 4.5])) + `L968 ${BANK_FOOT + 3}L-8 ${BANK_FOOT + 3}Z`, c.earthSh);
  o += strokeP(poly(face), c.bankOut, 1.6, ' opacity="0.7"');
  // shadow of the bank on the water + a soft reflection band
  o += rect(0, BANK_FOOT, W, 22, 'url(#wsh)');
  return { defs, o, be, face };
}
// stones along the far bank foot (inside the margins) + calm ripple lines on the stream
function farStones(z, seed) {
  const c = PAL[z]; const r = rng(seed); let a = '', b = '';
  for (let x = M + 10; x < W - M - 10; x += 26 + r() * 40) { const w = 7 + r() * 9, y = BANK_FOOT - 1 + r() * 2; a += `M${f(x - w)} ${f(y + 1)}Q${f(x - w)} ${f(y - w * 0.55)} ${f(x)} ${f(y - w * 0.6)}Q${f(x + w)} ${f(y - w * 0.5)} ${f(x + w)} ${f(y + 1)}Z`; b += `M${f(x - w * 0.6)} ${f(y - w * 0.3)}q${f(w * 0.4)} ${f(-w * 0.25)} ${f(w * 0.8)} ${f(-0.1 * w)}`; }
  return pth(a, c.stone, ` stroke="${c.stoneSh}" stroke-width="1.2"`) + strokeP(b, mix(c.stone, '#ffffff', 0.5), 1.2, ' opacity="0.8"');
}
function ripples(z, seed, op = 0.45, y0 = 382, y1 = 438, n = 22) {
  const c = PAL[z]; const r = rng(seed); let hi = '', sh = '';
  for (let i = 0; i < n; i++) {
    const t = i / n, y = y0 + (y1 - y0) * t + r() * 3, L = 16 + t * 46 + r() * 30, x = M + r() * (W - 2 * M - L);
    const d = `M${f(x)} ${f(y)}q${f(L / 4)} -1.6 ${f(L / 2)} 0t${f(L / 2)} 0`;
    if (i % 3 === 2) sh += d; else hi += d;
  }
  return strokeP(hi, c.waterHi, 1.6, ` opacity="${op}"`) + strokeP(sh, c.waterSh, 1.6, ` opacity="${op * 0.6}"`);
}
function skySunny() {
  const { defs, o: base } = skyBase('sunny', rad('sunG', [[0, '#fffdf2', 0.9], [0.3, '#fff6e0', 0.45], [1, '#fff6e0', 0]]) + rad('glint', [[0, '#ffffff', 0.5], [1, '#ffffff', 0]]));
  let o = base;
  o += circ(218, 96, 120, 'url(#sunG)') + circ(218, 96, 30, '#fff8e6', ' opacity="0.95"');
  // pale blossom-pink wisps near the horizon
  const r = rng(5); let w = ''; for (let i = 0; i < 7; i++) { const x = 60 + r() * 800, y = 236 + r() * 40, L = 80 + r() * 120; w += `M${f(x)} ${f(y)}q${f(L / 2)} -4 ${f(L)} 0`; }
  o += strokeP(w, '#f8dbe3', 5, ' opacity="0.55"');
  o += farStones('sunny', 12) + ripples('sunny', 11, 0.5);
  o += ell(218, 396, 70, 7, 'url(#glint)');
  // a few blossom petals floating on the stream
  let pt = ''; for (let i = 0; i < 9; i++) { const x = 40 + r() * 880, y = 390 + r() * 44; pt += `M${f(x - 3)} ${f(y)}q3 -2.6 6 0q-3 2 -6 0Z`; }
  o += pth(pt, '#f3c6d4', ' opacity="0.85"');
  return svg(o, defs);
}
function skyRain() {
  const c = PAL.rain;
  const { defs, o: base } = skyBase('rain', linU('curtain', 0, 120, 0, 300, [[0, '#7f9496', 0], [0.4, '#7f9496', 0.3], [1, '#7f9496', 0.05]]) + rad('brk', [[0, '#f1efe2', 0.6], [1, '#f1efe2', 0]]));
  let o = base;
  o += ell(640, 190, 260, 100, 'url(#brk)'); // where the rain clears (rainbow side)
  const r = rng(21); let cur = '';
  for (const [x, w] of [[60, 150], [300, 90], [790, 120]]) for (let i = 0; i < Math.floor(w / 9); i++) { const xx = x + i * 9 + r() * 4; cur += `M${f(xx)} 130L${f(xx - 18)} 296`; }
  o += strokeP(cur, 'url(#curtain)', 3, ' opacity="0.8"');
  o += farStones('rain', 22) + ripples('rain', 23, 0.4);
  // rain rings on the stream
  let rings = ''; for (let i = 0; i < 16; i++) { const x = 30 + r() * 900, y = 384 + r() * 50, s = 0.7 + (y - 384) / 70; rings += `M${f(x - 6 * s)} ${f(y)}a${f(6 * s)} ${f(1.8 * s)} 0 1 0 ${f(12 * s)} 0a${f(6 * s)} ${f(1.8 * s)} 0 1 0 ${f(-12 * s)} 0`; }
  o += strokeP(rings, c.waterHi, 1.1, ' opacity="0.5"');
  return svg(o, defs);
}
function skyWind() {
  const { defs, o: base } = skyBase('wind', rad('sunW', [[0, '#fff2dc', 0.85], [1, '#fff2dc', 0]]) + rad('glintW', [[0, '#fff0d8', 0.6], [1, '#fff0d8', 0]]));
  let o = base;
  o += circ(760, 214, 130, 'url(#sunW)') + circ(760, 218, 28, '#fff0da', ' opacity="0.9"'); // low warm sun
  const r = rng(31); let sl = '';
  for (let i = 0; i < 9; i++) { const x = 40 + r() * 760, y = 40 + r() * 170, L = 60 + r() * 110; sl += `M${f(x)} ${f(y)}q${f(L * 0.5)} -5 ${f(L)} 0`; }
  o += strokeP(sl, '#fff6ec', 2, ' opacity="0.4"');
  o += farStones('wind', 32) + ripples('wind', 33, 0.45, 382, 438, 28);
  o += ell(760, 396, 90, 8, 'url(#glintW)');
  // a few fallen maple leaves drifting on the water (tiny)
  let lf = ''; for (let i = 0; i < 7; i++) { const x = 50 + r() * 860, y = 388 + r() * 46; lf += `M${f(x - 4)} ${f(y)}l4 -2.6l4 2.6l-4 1.6Z`; }
  o += pth(lf, '#d98e5e', ' opacity="0.8"');
  return svg(o, defs);
}
function skySnow() {
  const c = PAL.snow;
  const { defs, o: base } = skyBase('snow', rad('moonG', [[0, '#f4efff', 0.5], [1, '#f4efff', 0]]) + rad('moonW', [[0, '#eef0ff', 0.45], [1, '#eef0ff', 0]]));
  let o = base;
  const r = rng(41); let st = '', tw = '';
  for (let i = 0; i < 44; i++) { const x = M + r() * (W - 2 * M), y = 14 + Math.pow(r(), 1.5) * 190; if (Math.hypot(x - 180, y - 78) < 56) continue; if (i % 8 === 0) tw += twinkle(x, y, 4 + r() * 2.5, 0.14); else st += dot(x, y, 1.1 + r() * 0.5); }
  o += pth(st, '#fff8ea', ' opacity="0.85"') + pth(tw, '#fffbea', ' opacity="0.95"');
  o += circ(180, 78, 86, 'url(#moonG)');
  o += pth('M192 52A28 28 0 1 0 192 104A21 21 0 1 1 192 52Z', '#fbf6e8', ' stroke="#d9d2f0" stroke-width="2"');
  // frozen rim along the far bank foot, thin ice plates, moonlight on the water
  o += farStones('snow', 42);
  let ice = ''; for (let x = M + 6; x < W - M - 30; x += 50 + r() * 70) { const L = 30 + r() * 50, y = BANK_FOOT + 3 + r() * 4; ice += `M${f(x)} ${f(y)}q${f(L / 2)} 4 ${f(L)} 0q${f(-L / 2)} -2 ${f(-L)} 0Z`; }
  o += pth(ice, '#dfe4f8', ' opacity="0.75"');
  o += ripples('snow', 43, 0.4);
  o += ell(180, 400, 60, 6, 'url(#moonW)');
  void c;
  return svg(o, defs);
}

// =====================================================================================
// HILLS (960x540 transparent): far mountain, rolling hills, trees on the far bank (bottoms ≈ 305)
// The silhouettes come down to the bank level near x 0 / 960 so wide screens (flat bank beyond) look fine.
// =====================================================================================
const BY = 306;
function hillPath(x0, x1, by, h, seed, lumpsN = 3) {
  const r = rng(seed); const w = x1 - x0; let d = `M${f(x0)} ${f(by)}`;
  const pts = []; for (let i = 0; i <= lumpsN; i++) pts.push([x0 + w * (i + 0.5) / (lumpsN + 1) + (r() - 0.5) * w * 0.08, by - h * (0.6 + r() * 0.4) * Math.sin(Math.PI * (i + 0.5) / (lumpsN + 1))]);
  let px = x0, py = by;
  for (const [x, y] of pts) { d += `Q${f((px + x) / 2)} ${f(Math.min(py, y) - h * 0.12)} ${f(x)} ${f(y)}`; px = x; py = y; }
  d += `Q${f((px + x1) / 2)} ${f(py)} ${f(x1)} ${f(by)}Z`;
  return d;
}
function mountain(cx, by, w, h, c, o2 = {}) {
  const d = `M${f(cx - w / 2)} ${f(by)}C${f(cx - w * 0.3)} ${f(by - h * 0.55)} ${f(cx - w * 0.12)} ${f(by - h)} ${f(cx)} ${f(by - h)}C${f(cx + w * 0.14)} ${f(by - h)} ${f(cx + w * 0.3)} ${f(by - h * 0.5)} ${f(cx + w / 2)} ${f(by)}Z`;
  let o = pth(d, c.far);
  o += pth(`M${f(cx + w * 0.02)} ${f(by - h * 0.99)}C${f(cx + w * 0.16)} ${f(by - h * 0.9)} ${f(cx + w * 0.3)} ${f(by - h * 0.45)} ${f(cx + w / 2)} ${f(by)}L${f(cx + w * 0.1)} ${f(by)}C${f(cx + w * 0.16)} ${f(by - h * 0.4)} ${f(cx + w * 0.06)} ${f(by - h * 0.7)} ${f(cx + w * 0.02)} ${f(by - h * 0.99)}Z`, c.farSh);
  if (o2.cap) o += pth(`M${f(cx - w * 0.13)} ${f(by - h * 0.8)}C${f(cx - w * 0.08)} ${f(by - h * 0.97)} ${f(cx + w * 0.08)} ${f(by - h * 1.01)} ${f(cx + w * 0.14)} ${f(by - h * 0.78)}Q${f(cx + w * 0.06)} ${f(by - h * 0.84)} ${f(cx + w * 0.02)} ${f(by - h * 0.76)}Q${f(cx - w * 0.04)} ${f(by - h * 0.84)} ${f(cx - w * 0.13)} ${f(by - h * 0.8)}Z`, o2.cap);
  else o += strokeP(`M${f(cx - w * 0.2)} ${f(by - h * 0.62)}C${f(cx - w * 0.12)} ${f(by - h * 0.9)} ${f(cx - w * 0.05)} ${f(by - h * 0.98)} ${f(cx)} ${f(by - h * 0.99)}`, c.farHi, 3, ' opacity="0.7"');
  return o;
}
function rollingHill(x0, x1, by, h, col, sh, out, seed, o2 = {}) {
  let o = pth(hillPath(x0, x1, by, h, seed), col, out ? ` stroke="${out}" stroke-width="1.6" stroke-linejoin="round"` : '');
  // cel shade: lower band
  o += pth(hillPath(x0 + (x1 - x0) * 0.08, x1, by, h * 0.45, seed + 7, 2), sh, ' opacity="0.7"');
  if (o2.snow) o += pth(hillPath(x0 + (x1 - x0) * 0.1, x1 - (x1 - x0) * 0.1, by - h * 0.25, h * 0.75, seed, 3), o2.snow, ' opacity="0.9"');
  return o;
}
// blossom tree: soft trunk with two branches, pink lump canopy (cel shade + highlight)
function blossomTree(x, by, s, c, seed) {
  const top = by - 70 * s;
  let o = strokeP(`M${f(x)} ${f(by)}Q${f(x + 3 * s)} ${f(by - 34 * s)} ${f(x - 2 * s)} ${f(top + 10 * s)}M${f(x + 1 * s)} ${f(by - 34 * s)}Q${f(x + 14 * s)} ${f(by - 46 * s)} ${f(x + 20 * s)} ${f(top + 8 * s)}`, c.trunkSh, 7 * s);
  o += strokeP(`M${f(x)} ${f(by)}Q${f(x + 3 * s)} ${f(by - 34 * s)} ${f(x - 2 * s)} ${f(top + 10 * s)}M${f(x + 1 * s)} ${f(by - 34 * s)}Q${f(x + 14 * s)} ${f(by - 46 * s)} ${f(x + 20 * s)} ${f(top + 8 * s)}`, c.trunk, 4.6 * s);
  const L = lumps(x + 6 * s, top, 44 * s, 32 * s, 7, seed, 0.5, 0.72);
  o += pth(lumpsD(L, 0, 0, 1.06), c.blOut, ' opacity="0.55"');
  o += pth(lumpsD(L), c.bl);
  o += pth(lumpsD(L.filter(p => p[1] > top), 3 * s, 5 * s, 0.75), c.blSh, ' opacity="0.9"');
  o += pth(lumpsD(L.filter(p => p[1] < top + 2), -3 * s, -4 * s, 0.45), c.blHi, ' opacity="0.9"');
  // a few tiny 5-dot blossoms
  const r = rng(seed + 3); let fl = ''; for (let i = 0; i < 7; i++) { const a = r() * Math.PI * 2, k = r() * 0.8; fl += dot(x + 6 * s + Math.cos(a) * 34 * s * k, top + Math.sin(a) * 22 * s * k, 1.6 * s); }
  return o + pth(fl, '#ffffff', ' opacity="0.85"');
}
// cycad: short smooth trunk with growth rings, a crown of arching feather fronds
function frond(x, y, ang, len, s, col, out, hi, droop = 0.35) {
  const a = ang * Math.PI / 180, ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len + len * droop;
  const cx = x + Math.cos(a) * len * 0.55, cy = y + Math.sin(a) * len * 0.55 - len * 0.12;
  let leaflets = ''; const n = 7;
  for (let i = 1; i <= n; i++) { const t = i / (n + 1); const px = (1 - t) * (1 - t) * x + 2 * (1 - t) * t * cx + t * t * ex, py = (1 - t) * (1 - t) * y + 2 * (1 - t) * t * cy + t * t * ey; const L = (1 - t * 0.6) * 9 * s; leaflets += `M${f(px)} ${f(py)}l${f(-L * 0.5)} ${f(L * 0.9)}M${f(px)} ${f(py)}l${f(L * 0.6)} ${f(L * 0.8)}`; }
  return strokeP(leaflets, out, 3.6 * s, ' opacity="0.7"') + strokeP(leaflets, col, 2.2 * s) + strokeP(`M${f(x)} ${f(y)}Q${f(cx)} ${f(cy)} ${f(ex)} ${f(ey)}`, out, 2.6 * s) + strokeP(`M${f(x)} ${f(y)}Q${f(cx)} ${f(cy)} ${f(ex)} ${f(ey)}`, hi, 1.2 * s);
}
function cycad(x, by, s, c) {
  const h = 34 * s, tw = 7 * s;
  let o = pth(`M${f(x - tw)} ${f(by)}Q${f(x - tw * 0.8)} ${f(by - h * 0.6)} ${f(x - tw * 0.6)} ${f(by - h)}L${f(x + tw * 0.6)} ${f(by - h)}Q${f(x + tw * 0.8)} ${f(by - h * 0.6)} ${f(x + tw)} ${f(by)}Z`, c.trunk, ` stroke="${c.trunkSh}" stroke-width="${f(1.6 * s)}" stroke-linejoin="round"`);
  let rings = ''; for (let i = 1; i < 5; i++) { const y = by - h * i / 5; rings += `M${f(x - tw * 0.85)} ${f(y)}q${f(tw * 0.85)} ${f(2 * s)} ${f(tw * 1.7)} 0`; }
  o += strokeP(rings, c.trunkSh, 1.2 * s, ' opacity="0.75"');
  const ty = by - h;
  for (const a of [-170, -140, -110, -70, -40, -10]) o += frond(x, ty, a, 34 * s, s, a < -90 ? c.fr : mix(c.fr, c.frHi, 0.3), c.frOut, c.frHi);
  return o;
}
// tree fern (summer): slim trunk, a crown of long arching fronds
function treeFern(x, by, s, c, lean = 0) {
  const tx = x + lean * s, ty = by - 74 * s;
  let o = strokeP(`M${f(x)} ${f(by)}Q${f(x + lean * 0.2 * s)} ${f(by - 40 * s)} ${f(tx)} ${f(ty)}`, c.trunkSh, 7 * s) + strokeP(`M${f(x)} ${f(by)}Q${f(x + lean * 0.2 * s)} ${f(by - 40 * s)} ${f(tx)} ${f(ty)}`, c.trunk, 4.6 * s);
  for (const [a, l] of [[-178, 52], [-150, 58], [-122, 46], [-95, 38], [-62, 48], [-32, 58], [-4, 52]]) o += frond(tx, ty, a, l * s, s * 1.05, a > -95 ? mix(c.fr, c.frHi, 0.25) : c.fr, c.frOut, c.frHi, 0.42);
  return o;
}
// low fern clump at the bank
function fernClump(x, by, s, c) { let o = ''; for (const a of [-160, -125, -90, -55, -20]) o += frond(x, by - 2, a, 26 * s, s * 0.8, c.fr, c.frOut, c.frHi, 0.5); return o; }
// maple (autumn): trunk + branches + a round lumpy canopy in orange / amber, with a few leaves falling
function maple(x, by, s, c, seed, two) {
  const k = two ? '2' : ''; const col = c['mp' + k], sh = c['mp' + k + 'Sh'], hi = c['mp' + k + 'Hi'], out = c['mp' + k + 'Out'];
  const top = by - 66 * s;
  const tr = `M${f(x)} ${f(by)}Q${f(x - 2 * s)} ${f(by - 30 * s)} ${f(x)} ${f(top + 14 * s)}M${f(x)} ${f(by - 30 * s)}Q${f(x - 14 * s)} ${f(by - 40 * s)} ${f(x - 20 * s)} ${f(top + 12 * s)}M${f(x)} ${f(by - 36 * s)}Q${f(x + 12 * s)} ${f(by - 44 * s)} ${f(x + 18 * s)} ${f(top + 10 * s)}`;
  let o = strokeP(tr, c.trunkSh, 7 * s) + strokeP(tr, c.trunk, 4.4 * s);
  const L = lumps(x, top, 46 * s, 36 * s, 8, seed, 0.48, 0.7);
  o += pth(lumpsD(L, 0, 0, 1.06), out, ' opacity="0.5"') + pth(lumpsD(L), col);
  o += pth(lumpsD(L.filter(p => p[1] > top - 4), 3 * s, 6 * s, 0.72), sh, ' opacity="0.9"');
  o += pth(lumpsD(L.filter(p => p[1] < top), -4 * s, -5 * s, 0.42), hi, ' opacity="0.85"');
  // gaps showing branches (a little sky-coloured shade would look like holes; use the shade tone instead)
  return o;
}
// snowy pine (winter): rounded stacked tiers with snow on each
function pine(x, by, s, c) {
  let o = rect(x - 3 * s, by - 12 * s, 6 * s, 12 * s, c.trunk, ` stroke="${c.trunkSh}" stroke-width="${f(1.2 * s)}"`);
  const tiers = [[by - 8 * s, 26], [by - 28 * s, 21], [by - 46 * s, 15], [by - 62 * s, 9]];
  for (const [y, w0] of tiers) {
    const w = w0 * s, hgt = 26 * s;
    const d = `M${f(x - w)} ${f(y)}Q${f(x - w * 0.5)} ${f(y - hgt * 0.45)} ${f(x - 1.5 * s)} ${f(y - hgt)}Q${f(x)} ${f(y - hgt - 2 * s)} ${f(x + 1.5 * s)} ${f(y - hgt)}Q${f(x + w * 0.5)} ${f(y - hgt * 0.45)} ${f(x + w)} ${f(y)}Q${f(x)} ${f(y + 4 * s)} ${f(x - w)} ${f(y)}Z`;
    o += pth(d, c.pn, ` stroke="${c.pnOut}" stroke-width="${f(1.4 * s)}" stroke-linejoin="round"`);
    o += pth(`M${f(x + 1 * s)} ${f(y - hgt + 2)}Q${f(x + w * 0.5)} ${f(y - hgt * 0.45)} ${f(x + w - 1)} ${f(y - 0.5)}Q${f(x + w * 0.4)} ${f(y + 2 * s)} ${f(x + 2 * s)} ${f(y + 1.5 * s)}Z`, c.pnSh);
    // snow cap on the tier: scalloped
    o += pth(`M${f(x - w * 0.82)} ${f(y - hgt * 0.1)}Q${f(x - w * 0.45)} ${f(y - hgt * 0.5)} ${f(x - 1.5 * s)} ${f(y - hgt)}Q${f(x)} ${f(y - hgt - 2.5 * s)} ${f(x + 1.5 * s)} ${f(y - hgt)}Q${f(x + w * 0.45)} ${f(y - hgt * 0.5)} ${f(x + w * 0.82)} ${f(y - hgt * 0.1)}q${f(-w * 0.2)} ${f(-hgt * 0.12)} ${f(-w * 0.32)} ${f(hgt * 0.02)}q${f(-w * 0.25)} ${f(-hgt * 0.2)} ${f(-w * 0.5)} ${f(-hgt * 0.02)}q${f(-w * 0.25)} ${f(-hgt * 0.2)} ${f(-w * 0.5)} 0Q${f(x - w * 0.6)} ${f(y - hgt * 0.22)} ${f(x - w * 0.82)} ${f(y - hgt * 0.1)}Z`, c.snow, ` stroke="${c.snowSh}" stroke-width="${f(0.8 * s)}"`);
  }
  return o;
}
function hotSpring(x, by, c) {
  // a shallow rock-ringed pool on the far bank with soft steam curls rising (gentle, not smoke)
  let o = '';
  o += ell(x, by - 2, 62, 9, c.rockSh) + ell(x, by - 4, 56, 7, c.pool) + ell(x - 14, by - 6, 22, 2, c.poolHi, ' opacity="0.9"');
  let rocks = ''; for (const [dx, w, hh] of [[-62, 12, 9], [-46, 9, 7], [-24, 8, 5], [24, 9, 6], [46, 10, 8], [64, 13, 10]]) rocks += `M${f(x + dx - w)} ${f(by)}Q${f(x + dx - w)} ${f(by - hh)} ${f(x + dx)} ${f(by - hh)}Q${f(x + dx + w)} ${f(by - hh)} ${f(x + dx + w)} ${f(by)}Z`;
  o += pth(rocks, c.rock, ` stroke="${c.rockSh}" stroke-width="1.4" stroke-linejoin="round"`);
  o += pth(`M${f(x - 74)} ${f(by - 6)}q12 -7 26 -4q-8 4 -26 4ZM${f(x + 52)} ${f(by - 9)}q12 -6 24 -1q-10 3 -24 1Z`, c.snow);
  let st = ''; for (const [dx, h0, ph] of [[-30, 70, 0], [-6, 92, 1], [18, 78, 2], [40, 60, 0.5]]) { let d = `M${f(x + dx)} ${f(by - 8)}`; for (let k = 1; k <= 4; k++) d += `q${f((k % 2 ? 10 : -10) * (1 + ph * 0.1))} ${f(-h0 / 8)} 0 ${f(-h0 / 4)}`; st += d; }
  o += strokeP(st, c.steam, 7, ' opacity="0.22"') + strokeP(st, c.steam, 3, ' opacity="0.35"');
  return o;
}
function fadePal(c, k, haze) { const o = {}; for (const [kk, v] of Object.entries(c)) o[kk] = typeof v === 'string' && v[0] === '#' ? mix(v, haze, k) : v; return o; }
function hills(z) {
  const P0 = PAL[z], c = P0.hl, far = fadePal(c, 0.35, P0.haze), mid = fadePal(c, 0.18, P0.haze);
  let defs = '', o = '';
  if (z === 'rain') { // faint rainbow behind everything, fading toward the bank
    defs += linU('rbF', 0, 60, 0, BY, [[0, '#ffffff', 1], [0.65, '#ffffff', 0.8], [1, '#ffffff', 0]]);
    defs += `<mask id="rbM" maskUnits="userSpaceOnUse" x="0" y="0" width="960" height="320"><rect x="0" y="0" width="960" height="320" fill="url(#rbF)"/></mask>`;
    const cols = ['#e3a0a0', '#e8c294', '#e3d79c', '#a9cca4', '#9fbfd8', '#b2a2d2'];
    let rb = ''; cols.forEach((col, i) => { rb += `<circle cx="630" cy="350" r="${270 - i * 7}" fill="none" stroke="${col}" stroke-width="7.5"/>`; });
    o += `<g mask="url(#rbM)" opacity="0.3">${rb}</g>`;
  }
  // far mountains / ridges (hazy)
  if (z === 'sunny') { o += mountain(700, BY, 360, 150, far, { cap: mix('#ffffff', P0.haze, 0.3) }) + mountain(500, BY, 240, 92, fadePal(c, 0.5, P0.haze)); }
  if (z === 'rain') { o += mountain(220, BY, 380, 120, far) + mountain(760, BY, 300, 96, fadePal(c, 0.45, P0.haze)); }
  if (z === 'wind') { o += mountain(640, BY, 400, 130, far) + mountain(300, BY, 280, 90, fadePal(c, 0.48, P0.haze)); }
  if (z === 'snow') { o += mountain(300, BY, 420, 160, far, { cap: mix(c.snow, P0.haze, 0.25) }) + mountain(760, BY, 340, 120, far, { cap: mix(c.snow, P0.haze, 0.25) }); }
  // rolling mid hills (taper to the bank level at the edges)
  const snow = z === 'snow' ? mix(c.snow, P0.haze, 0.15) : null;
  o += rollingHill(-30, 420, BY, 58, mid.mid, mid.midSh, null, 3, { snow }) + rollingHill(380, 990, BY, 46, mid.mid, mid.midSh, null, 9, { snow });
  o += rollingHill(130, 560, BY + 1, 30, c.near, c.nearSh, null, 17, { snow: z === 'snow' ? c.snow : null });
  // trees (x 40 .. 920)
  if (z === 'sunny') {
    o += blossomTree(150, BY - 1, 1.12, mid, 31) + blossomTree(868, BY - 1, 1.2, mid, 37) + blossomTree(560, BY - 6, 0.66, far, 41);
    o += cycad(56, BY, 1, c) + cycad(360, BY - 1, 0.85, mid) + cycad(760, BY, 0.95, c);
    o += blossomTree(256, BY, 0.8, c, 33);
  }
  if (z === 'rain') {
    o += treeFern(70, BY, 1.12, c, -6) + treeFern(250, BY, 0.9, mid, 8) + treeFern(706, BY, 1, mid, -4) + treeFern(886, BY, 1.18, c, 6);
    o += fernClump(160, BY, 1, c) + fernClump(420, BY, 0.8, mid) + fernClump(560, BY, 0.9, c) + fernClump(800, BY, 0.85, c);
  }
  if (z === 'wind') {
    o += maple(120, BY - 1, 1.15, c, 51) + maple(276, BY - 2, 0.82, mid, 53, true) + maple(560, BY - 4, 0.6, far, 55) + maple(720, BY - 3, 0.74, far, 57, true) + maple(860, BY - 1, 1.2, c, 59);
    o += fernClump(400, BY, 0.8, mid) + fernClump(610, BY, 0.85, c);
  }
  if (z === 'snow') {
    o += pine(62, BY, 1.2, c) + pine(112, BY, 0.85, mid) + pine(230, BY - 2, 0.7, far) + pine(840, BY, 1.15, c) + pine(892, BY, 0.9, mid) + pine(780, BY - 2, 0.7, far);
    o += hotSpring(560, BY, c);
  }
  return svg(o, defs);
}

// =====================================================================================
// CLOUDS (960x220, transparent, tileable, no outlines; drawn at y 40)
// =====================================================================================
function cumulus(x, y, w, h, seed) {
  const r = rng(seed); const n = 3 + Math.floor(r() * 3); const L = [];
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; const R = h * (0.42 + 0.5 * Math.sin(Math.PI * t)) * (0.85 + r() * 0.3); L.push([x - w * 0.42 + w * 0.84 * t, y - R * 0.5, R]); }
  return L;
}
const cloudD = (L, x, y, w, h, dy = 0, k = 1) => L.map(([lx, ly, R]) => `M${f(lx - R * k)} ${f(ly + dy)}a${f(R * k)} ${f(R * k * 0.9)} 0 1 0 ${f(2 * R * k)} 0a${f(R * k)} ${f(R * k * 0.9)} 0 1 0 ${f(-2 * R * k)} 0`).join('') +
  `M${f(x - w / 2)} ${f(y + dy)}a${f(w / 2)} ${f(h * 0.28 * k)} 0 1 0 ${f(w)} 0a${f(w / 2)} ${f(h * 0.28 * k)} 0 1 0 ${f(-w)} 0`;
const lensD = (x, y, w, h) => `M${f(x - w / 2)} ${f(y)}Q${f(x - w * 0.1)} ${f(y - h)} ${f(x + w / 2)} ${f(y - h * 0.15)}Q${f(x)} ${f(y + h * 0.45)} ${f(x - w / 2)} ${f(y)}Z`;
function clouds(z, seed) {
  const c = PAL[z].cl; const r = rng(seed);
  let sh = '', body = '', hl = '';
  const nC = z === 'rain' ? 6 : z === 'snow' ? 4 : 5;
  for (let i = 0; i < nC; i++) {
    const x = i * (960 / nC) + r() * 50, y = (z === 'rain' ? 66 : 74) + r() * 46, w = (z === 'rain' ? 200 : z === 'snow' ? 150 : 120) + r() * 90, h = (z === 'rain' ? 46 : z === 'snow' ? 22 : 32) + r() * 14, sd = Math.floor(r() * 9999);
    wrap(x, w, X => { const L = cumulus(X, y, w, h, sd); sh += cloudD(L, X, y, w, h, 5); body += cloudD(L, X, y - 2, w * 0.97, h, 0, 0.93);
      const big = L.slice().sort((a, b) => b[2] - a[2]).slice(0, 2); hl += big.map(([lx, ly, R]) => `M${f(lx - R * 0.75)} ${f(ly - R * 0.25)}a${f(R * 0.5)} ${f(R * 0.32)} 0 1 1 ${f(R * 1.0)} 0a${f(R * 0.5)} ${f(R * 0.2)} 0 1 1 ${f(-R * 1.0)} 0`).join(''); });
  }
  if (z === 'wind' || z === 'snow') for (let i = 0; i < 5; i++) { const x = i * 192 + r() * 60, y = 104 + r() * 26, w = 150 + r() * 130, h = 9 + r() * 6; wrap(x, w, X => { sh += lensD(X, y + 3, w, h); body += lensD(X, y, w * 0.96, h * 0.9); }); }
  const defs = linU('cs', 0, 30, 0, 180, [[0, c.b], [1, mix(c.b, c.a, 0.35)]]);
  const o = `<g opacity="${c.op}"><path d="${sh}" fill="url(#cs)"/><path d="${body}" fill="${c.a}"/><path d="${hl}" fill="${c.hi}" opacity="0.38"/></g>`;
  return svg(o, defs, W, 220);
}

// =====================================================================================
// REEDS (960x80, transparent, tileable; drawn at world y 300..380)
// a grass fringe that covers Mama's feet (318), tufts and little flowers on the bank, reeds at the water's edge
// (base ≈ 372) whose bottoms fade into the stream.
// =====================================================================================
function tuft(x, by, h, n, lean, s = 1) { let d = ''; for (let k = 0; k < n; k++) { const t = n > 1 ? k / (n - 1) - 0.5 : 0; const hx = x + t * 9 * s, tx = hx + t * 14 * s + lean, ty = by - h * (1 - Math.abs(t) * 0.5); d += `M${f(hx)} ${f(by)}Q${f(hx + (tx - hx) * 0.3)} ${f(by - h * 0.5)} ${f(tx)} ${f(ty)}`; } return d; }
function flower(x, y, R, col, centre) { let p = ''; for (let i = 0; i < 5; i++) { const a = i * 72 * Math.PI / 180 - Math.PI / 2; p += dot(x + Math.cos(a) * R, y + Math.sin(a) * R, R * 0.75); } return pth(p, col, ` stroke="${mix(col, '#000000', 0.22)}" stroke-width="0.7"`) + circ(x, y, R * 0.6, centre); }
function reeds(z, seed) {
  const c = PAL[z].rd; const r = rng(seed); const Y0 = 300;
  let defs = linU('rf', 0, 0, 0, 80, [[0, '#ffffff', 1], [0.74, '#ffffff', 1], [1, '#ffffff', 0]]);
  defs += `<mask id="rm" maskUnits="userSpaceOnUse" x="-20" y="-20" width="1000" height="100"><rect x="-20" y="-20" width="1000" height="100" fill="url(#rf)"/></mask>`;
  // fringe band: front grass a shade darker than the bank, spiky top edge at local ≈ 14..20, fading out by local 46
  const fringeTop = []; for (let x = 0; x <= W; x += 6) { const k = Math.round(x / 6); const spike = k % 2 ? 0 : -5 - 2.5 * (0.5 + 0.5 * Math.sin(k * 1.7)); fringeTop.push([x, 21 + 1.6 * Math.sin(2 * Math.PI * 3 * x / W) + spike]); }
  const fStops = []; for (let ly = 10; ly <= 50; ly += 5) { const a = ly < 32 ? 1 : Math.max(0, 1 - (ly - 32) / 16); fStops.push([(ly - 10) / 40, mix(bankAt(z, Y0 + ly), c.grassSh, 0.32), +a.toFixed(3)]); }
  defs += linU('fr', 0, 10, 0, 50, fStops);
  let o = pth(poly(fringeTop) + `L${W} 52L0 52Z`, 'url(#fr)');
  // tufts on the bank (bases local 22..34)
  let tA = '', tB = '', tH = '';
  for (let x = 6; x < W; x += 24 + r() * 26) { const by = 24 + r() * 10, h = 9 + r() * 12, n = 3 + Math.floor(r() * 3), lean = (r() - 0.5) * 6; wrap(x, 20, X => { const d = tuft(X, by, h, n, lean); if (r() < 0.5) tA += d; else tB += d; tH += tuft(X + 1, by, h * 0.6, 2, lean); }); }
  o += strokeP(tA, c.grassSh, 2.4) + strokeP(tB, c.grass, 2.4) + strokeP(tH, c.grassHi, 1.1, ' opacity="0.8"');
  // little flowers on short stems
  let stems = '', fl = '';
  for (let x = 30; x < W; x += 60 + r() * 70) { const by = 26 + r() * 8, h = 10 + r() * 8, col = c.flower[Math.floor(r() * c.flower.length)], R = 2.2 + r() * 0.8; wrap(x, 10, X => { stems += `M${f(X)} ${f(by)}q1.5 ${f(-h / 2)} 0 ${f(-h)}`; fl += z === 'snow' ? pth(`M${f(X - 3)} ${f(by - h + 0.5)}q3 -4 6 0q-3 1.6 -6 0Z`, c.snow) : flower(X, by - h, R, col, c.centre); }); }
  o += strokeP(stems, c.grassSh, 1.3) + fl;
  // reeds at the water's edge (base local 70..76), slender curved blades, fading into the water (mask)
  let rA = '', rB = '', rH = '', pb = '';
  for (let x = 10; x < W; x += 46 + r() * 70) {
    const by = 72 + r() * 5, n = 3 + Math.floor(r() * 3);
    wrap(x, 30, X => { for (let k = 0; k < n; k++) { const h = 20 + r() * 22, lean = (k - n / 2) * 5 + (r() - 0.5) * 6, bx = X + (k - n / 2) * 3; const d = `M${f(bx)} ${f(by)}Q${f(bx + lean * 0.2)} ${f(by - h * 0.6)} ${f(bx + lean)} ${f(by - h)}`; if (k % 2) rA += d; else rB += d; if (k === 0) rH += `M${f(bx + 0.8)} ${f(by - 6)}Q${f(bx + lean * 0.2 + 0.8)} ${f(by - h * 0.6)} ${f(bx + lean * 0.9)} ${f(by - h * 0.92)}`; } if (r() < 0.45) { const w = 4 + r() * 5; pb += `M${f(X + 6 - w)} ${f(by + 1)}q0 ${f(-w * 0.8)} ${f(w)} ${f(-w * 0.8)}q${f(w)} 0 ${f(w)} ${f(w * 0.8)}Z`; } });
  }
  let rd = strokeP(rA, mix(c.reed, '#000000', 0.12), 3) + strokeP(rB, c.reed, 3) + strokeP(rH, c.reedHi, 1, ' opacity="0.8"');
  rd += pth(pb, PAL[z].stone, ` stroke="${PAL[z].stoneSh}" stroke-width="1"`);
  if (z === 'snow') { // frost tips on the reeds
    let fr = ''; for (let x = 18; x < W; x += 30 + r() * 30) wrap(x, 6, X => { fr += dot(X, 40 + r() * 20, 1.4); }); rd += pth(fr, c.snow, ' opacity="0.9"');
  }
  o += `<g mask="url(#rm)">${rd}</g>`;
  return svg(o, defs, W, 80);
}

// =====================================================================================
// GROUND (960x540, transparent above the near bank). Water's edge ≈ 440, grass from ≈ 450, floor 492.
// =====================================================================================
function pebbleD(x, y, w, h) { return `M${f(x - w)} ${f(y)}Q${f(x - w * 0.95)} ${f(y - h)} ${f(x - w * 0.1)} ${f(y - h)}Q${f(x + w)} ${f(y - h * 0.95)} ${f(x + w)} ${f(y - h * 0.1)}Q${f(x + w * 0.9)} ${f(y + h * 0.35)} ${f(x)} ${f(y + h * 0.3)}Q${f(x - w)} ${f(y + h * 0.35)} ${f(x - w)} ${f(y)}Z`; }
function groundBase(z, seed) {
  const P0 = PAL[z], c = P0.gr; const r = rng(seed);
  const wl = cosEdge(-8, 968, NEAR, [[1.6, 4], [1.0, 9], [0.6, 17]]);            // the water's edge
  const ge = cosEdge(-8, 968, 452, [[1.8, 3], [1.2, 8], [0.7, 14]]);              // the grass edge
  const mStops = [[0, c.m0], [0.3, c.m1], [0.65, c.m2], [1, c.m3]];
  let defs = linU('mg', 0, 448, 0, 540, mStops) + linU('lipG', 0, NEAR - 4, 0, 462, [[0, c.lipSh], [0.4, c.lip], [1, mix(c.lip, c.m0, 0.4)]]);
  defs += linU('sheet', 0, NEAR - 6, 0, NEAR + 12, [[0, waterAt(z, NEAR), 0.7], [1, waterAt(z, NEAR), 0]]);
  // muddy lip from the water's edge, then the meadow
  let o = pth(bandDown(wl, 541), 'url(#lipG)');
  o += strokeP(poly(wl), c.foam, 3.6, ' opacity="0.9"') + strokeP(poly(wl.map(([x, y]) => [x, y + 2.6])), mix(c.foam, P0.waterSh, 0.4), 1.2, ' opacity="0.5"');
  let bub = ''; for (let i = 0; i < 40; i++) { const x = r() * 960, y = edgeAt(wl, x) - 1 + r() * 4; bub += dot(x, y, 1.1 + r() * 0.5); }
  o += pth(bub, c.foam, ' opacity="0.75"');
  // wet pebbles along the lip (flat, irregular, grey; never egg-like)
  let pA = '', pS = '', pH = '';
  for (let x = 4; x < 960; x += 14 + r() * 22) { const w = 5 + r() * 7, h = w * (0.42 + r() * 0.12), y = edgeAt(wl, x) + 6 + r() * 4; pS += pebbleD(x + 1, y + 1.4, w, h); pA += pebbleD(x, y, w, h); pH += `M${f(x - w * 0.55)} ${f(y - h * 0.55)}q${f(w * 0.4)} ${f(-h * 0.35)} ${f(w * 0.8)} ${f(-h * 0.2)}`; }
  o += pth(pS, c.pebbleSh) + pth(pA, c.pebble, ` stroke="${c.pebbleSh}" stroke-width="1.1"`) + strokeP(pH, '#ffffff', 1.1, ' opacity="0.55"');
  // meadow: grass edge with blade spikes (symmetric so the mirrored join is clean)
  const spiky = []; for (let x = -8; x <= 968; x += 5) { const k = Math.round((x + 8) / 5); spiky.push([x, edgeAt(ge, x) + (k % 2 ? 0 : -4 - 2 * (0.5 + 0.5 * Math.cos(2 * Math.PI * 11 * x / W)))]); }
  o += pth(bandDown(spiky, 541), 'url(#mg)');
  o += strokeP(poly(spiky.map(([x, y]) => [x, y + 0.6])), c.edge, 1.4, ' opacity="0.55"');
  // a soft lighter band where the floor is (470..500) + a darker front strip
  defs += linU('flr', 0, 466, 0, 506, [[0, c.m0, 0], [0.5, mix(c.m0, '#ffffff', 0.18), 0.55], [1, c.m0, 0]]);
  o += rect(-8, 466, 976, 40, 'url(#flr)');
  const front = cosEdge(-8, 968, 520, [[3, 2], [2, 5]]);
  o += pth(bandDown(front, 541), c.m3, ' opacity="0.55"');
  // grass blade texture (short strokes), mostly below the floor
  let bl = '', bh = '';
  for (let i = 0; i < 70; i++) { const x = r() * 960, y = 462 + Math.pow(r(), 0.8) * 76, h = 4 + r() * 4; const d = `M${f(x - 3)} ${f(y - h)}Q${f(x - 1)} ${f(y - h * 0.3)} ${f(x)} ${f(y)}Q${f(x + 1)} ${f(y - h * 0.4)} ${f(x + 3.5)} ${f(y - h * 0.9)}M${f(x)} ${f(y)}V${f(y - h * 1.1)}`; if (i % 3) bl += d; else bh += d; }
  o += strokeP(bl, c.blade, 1.4, ' opacity="0.55"') + strokeP(bh, c.bladeHi, 1.2, ' opacity="0.55"');
  return { defs, o, c, r, wl, ge };
}
function rockProp(x, by, s, col, sh, out) { return pth(`M${f(x - 18 * s)} ${f(by)}Q${f(x - 18 * s)} ${f(by - 14 * s)} ${f(x - 4 * s)} ${f(by - 15 * s)}Q${f(x + 14 * s)} ${f(by - 16 * s)} ${f(x + 18 * s)} ${f(by)}Z`, col, ` stroke="${out}" stroke-width="1.6" stroke-linejoin="round"`) + pth(`M${f(x + 2 * s)} ${f(by - 14 * s)}Q${f(x + 14 * s)} ${f(by - 13 * s)} ${f(x + 17 * s)} ${f(by - 1)}L${f(x + 4 * s)} ${f(by - 1)}Z`, sh) + strokeP(`M${f(x - 12 * s)} ${f(by - 10 * s)}q${f(4 * s)} ${f(-4 * s)} ${f(9 * s)} ${f(-4 * s)}`, '#ffffff', 1.4, ' opacity="0.5"'); }
function edgeTuft(x, by, s, col, hi) { return strokeP(tuft(x, by, 16 * s, 5, 0, s), col, 2.4) + strokeP(tuft(x + 1, by, 10 * s, 3, 0, s), hi, 1.2, ' opacity="0.8"'); }
function groundSunny() {
  const g = groundBase('sunny', 52); const { c, r } = g; let o = g.o;
  const R = PAL.sunny.rd;
  o += rockProp(60, 512, 1.1, '#b9b4ac', '#a09a92', '#8c877f') + edgeTuft(96, 520, 1, c.blade, c.bladeHi) + edgeTuft(26, 534, 0.9, c.blade, c.bladeHi);
  o += edgeTuft(880, 516, 1.1, c.blade, c.bladeHi) + rockProp(916, 530, 0.8, '#b9b4ac', '#a09a92', '#8c877f');
  for (const [x, y, k] of [[34, 500, 0], [88, 506, 1], [112, 528, 2], [858, 506, 0], [904, 502, 2], [934, 520, 1], [70, 536, 1]]) o += strokeP(`M${x} ${y + 9}q1 -4 0 -9`, c.blade, 1.3) + flower(x, y, 2.8, R.flower[k], R.centre);
  // a few fallen petals over the meadow (small, pale)
  let pt = ''; for (let i = 0; i < 12; i++) { const x = r() * 960, y = 470 + r() * 64; pt += `M${f(x - 3)} ${f(y)}q3 -2.4 6 0q-3 2 -6 0Z`; }
  o += pth(pt, '#f3c6d4', ' opacity="0.9"');
  return svg(o, g.defs);
}
function groundRain() {
  const g = groundBase('rain', 62); const { c, r } = g; let o = g.o;
  const pud = (x, y, s) => ell(x, y, 34 * s, 5.5 * s, c.puddle, ` stroke="${c.puddleRim}" stroke-width="1.5"`) + ell(x - 8 * s, y - 1.4 * s, 14 * s, 1.5 * s, c.puddleHi, ' opacity="0.9"') + strokeP(`M${f(x + 6 * s)} ${f(y + 1)}a${f(6 * s)} ${f(1.6 * s)} 0 1 0 ${f(12 * s)} 0a${f(6 * s)} ${f(1.6 * s)} 0 1 0 ${f(-12 * s)} 0`, c.puddleHi, 0.9, ' opacity="0.7"');
  for (const [x, y, s] of [[70, 516, 1], [330, 526, 0.8], [640, 522, 0.9], [888, 514, 1.05]]) o += pud(x, y, s);
  o += edgeTuft(28, 504, 1.1, c.blade, c.bladeHi) + edgeTuft(934, 500, 1.1, c.blade, c.bladeHi);
  // a little fern sprig at each edge
  const hl = PAL.rain.hl; o += frond(110, 532, -120, 30, 0.8, hl.fr, hl.frOut, hl.frHi, 0.4) + frond(116, 532, -60, 28, 0.8, hl.fr, hl.frOut, hl.frHi, 0.4);
  o += frond(850, 534, -120, 28, 0.8, hl.fr, hl.frOut, hl.frHi, 0.4) + frond(856, 534, -64, 30, 0.8, hl.fr, hl.frOut, hl.frHi, 0.4);
  // wet glints
  let gl = ''; for (let i = 0; i < 16; i++) { const x = r() * 960, y = 470 + r() * 60; gl += `M${f(x)} ${f(y)}h${f(5 + r() * 6)}`; }
  o += strokeP(gl, c.puddleHi, 1.2, ' opacity="0.45"');
  return svg(o, g.defs);
}
const LEAF_D = 'M16 3L18.6 9.4L23.6 7.2L22.4 12.6L28.4 12.8L24.2 17.4L26.2 20.6L19.8 20.6L17.2 23.6L16 22L14.8 23.6L12.2 20.6L5.8 20.6L7.8 17.4L3.6 12.8L9.6 12.6L8.4 7.2L13.4 9.4Z';
function groundWind() {
  const g = groundBase('wind', 72); const { c, r } = g; let o = g.o;
  // fallen leaves: small, mostly near the edges, a few scattered thinly in the middle (below the floor line)
  const cols = [['#d98a5a', '#a35c3e'], ['#cf9a5c', '#94673e'], ['#c9744e', '#94503a']];
  let lv = ''; const leaves = [];
  for (let i = 0; i < 22; i++) { const edge = i < 14; const x = edge ? (i % 2 ? 10 + r() * 110 : 840 + r() * 110) : 140 + r() * 680; const y = edge ? 488 + r() * 46 : 506 + r() * 30; leaves.push([x, y, 0.6 + r() * 0.35, r() * 360, cols[i % 3]]); }
  for (const [x, y, s, rot, [col, out]] of leaves) lv += `<path d="${LEAF_D}" fill="${col}" stroke="${out}" stroke-width="1.6" stroke-linejoin="round" transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)}) scale(${f(s * 0.95)} ${f(s * 0.62)}) translate(-16 -14)"/>`;
  o += lv;
  o += edgeTuft(30, 506, 1.1, c.blade, c.bladeHi) + edgeTuft(930, 504, 1.1, c.blade, c.bladeHi);
  o += rockProp(890, 530, 0.85, '#bbaea4', '#9e9188', '#8a7e76');
  return svg(o, g.defs);
}
function groundSnow() {
  const g = groundBase('snow', 82); const { c, r } = g; let o = g.o;
  // thin ice at the water's edge
  let ice = ''; for (let x = 0; x < 960; x += 40 + r() * 60) { const L = 26 + r() * 40, y = edgeAt(g.wl, x) - 1.5; ice += `M${f(x)} ${f(y)}q${f(L / 2)} -3.4 ${f(L)} 0q${f(-L / 2)} 1.6 ${f(-L)} 0Z`; }
  o += pth(ice, c.ice, ' opacity="0.85"');
  // snow patches (soft drifts, bigger at the edges)
  for (const [x, y, w, h] of [[44, 500, 80, 18], [230, 524, 64, 8], [480, 532, 90, 7], [720, 522, 66, 8], [916, 498, 84, 18]]) {
    o += ell(x, y + 2, w * 0.55, h * 0.6, c.snowSh) + ell(x, y, w * 0.5, h * 0.5, c.snow) + ell(x - w * 0.15, y - h * 0.2, w * 0.2, h * 0.12, '#ffffff');
  }
  // snow along the grass edge
  let se = ''; for (let x = 0; x < 960; x += 30 + r() * 50) { const L = 20 + r() * 30, y = edgeAt(g.ge, x) - 1; se += `M${f(x)} ${f(y)}q${f(L / 2)} -4 ${f(L)} 0q${f(-L / 2)} 2.5 ${f(-L)} 0Z`; }
  o += pth(se, c.snow, ' opacity="0.9"');
  // frost glints
  let sp = ''; for (let i = 0; i < 18; i++) { const x = 20 + r() * 920, y = 476 + r() * 56; sp += twinkle(x, y, 2 + r() * 2); }
  o += pth(sp, '#ffffff', ' opacity="0.95"');
  o += rockProp(890, 528, 0.85, '#aba9bf', '#8f8da8', '#7e7c98') + pth('M876 514q14 -8 28 0q-14 3 -28 0Z', c.snow);
  o += edgeTuft(96, 530, 1, c.blade, c.bladeHi);
  return svg(o, g.defs);
}

// =====================================================================================
// PARTICLES (32x32 centred, soft transparent edges)
// =====================================================================================
const P = {};
const ps = (body, defs = '') => svg(body, defs, 32, 32);
const glow = (id, col, a = 0.8) => rad(id, [[0, col, a], [1, col, 0]]);
P.sparkle = ps(`<circle cx="16" cy="16" r="14" fill="url(#g)"/><path d="${twinkle(16, 16, 14, 0.13)}" fill="#ffffff" stroke="#ffd870" stroke-width="1"/><path d="${twinkle(16, 16, 6.5, 0.2)}" fill="#fff8dc"/>`, glow('g', '#fff2b8', 0.85));
P.twinkle = ps(`<circle cx="16" cy="16" r="12" fill="url(#g)"/><path d="${twinkle(16, 16, 10, 0.18)}" fill="#ffffff"/><path d="${twinkle(16, 16, 6, 0.3)}" fill="#fff6d0" transform="rotate(45 16 16)" opacity="0.8"/><circle cx="16" cy="16" r="2.2" fill="#ffffff"/>`, glow('g', '#fff0b0', 0.7));
// soft dust / straw puff: warm grey-cream lumps + two straw bits
P.puff = ps(`<circle cx="16" cy="17" r="15" fill="url(#g)"/><g fill="#d2c6b4" opacity="0.85"><circle cx="11" cy="19.5" r="6.5"/><circle cx="17.5" cy="14.5" r="7.5"/><circle cx="22.5" cy="20" r="6"/><circle cx="16" cy="22.5" r="5.5"/></g><g fill="#faf5ea"><circle cx="11" cy="18.5" r="5.4"/><circle cx="17" cy="13.5" r="6.4"/><circle cx="21.5" cy="18.8" r="5"/><circle cx="16" cy="20.5" r="4.6"/></g><circle cx="14.5" cy="11.8" r="2.2" fill="#ffffff"/><path d="M5 9l5 2M24 6l4 4" stroke="#c9a85e" stroke-width="1.6" stroke-linecap="round"/>`, glow('g', '#f2ece0', 0.5));
P.rain = ps(`<path d="M16 4C17.8 10 20.5 15 20.5 20.5A4.5 4.5 0 0 1 11.5 20.5C11.5 15 14.2 10 16 4Z" fill="#cfe3ea" stroke="#6f8f9c" stroke-width="1.4" stroke-linejoin="round"/><path d="M13.8 20Q13.9 16.5 15.2 13.6" fill="none" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round"/>`);
P.splash = ps(`<ellipse cx="16" cy="25" rx="11" ry="3" fill="#cfe3ea" opacity="0.55"/><path d="M6 25Q7 17 9 15M11 24Q12 15 13 11M16 24V9M21 24Q20 15 19 11M26 25Q25 17 23 15" fill="none" stroke="#cfe3ea" stroke-width="2.4" stroke-linecap="round"/><g fill="#eef7fa" stroke="#6f8f9c" stroke-width="0.9"><circle cx="9" cy="13" r="1.8"/><circle cx="13" cy="9" r="1.7"/><circle cx="16" cy="6.5" r="2"/><circle cx="19" cy="9" r="1.7"/><circle cx="23" cy="13" r="1.8"/></g>`);
{
  let arms = ''; for (let i = 0; i < 6; i++) { const a = i * 60; arms += `<g transform="rotate(${a} 16 16)"><path d="M16 16V4M16 8l-3 -3M16 8l3 -3M16 12l-2.4 -2.2M16 12l2.4 -2.2"/></g>`; }
  P.snowflake = ps(`<circle cx="16" cy="16" r="14" fill="url(#g)"/><g fill="none" stroke="#9fa6d8" stroke-width="3.4" stroke-linecap="round" opacity="0.55">${arms}</g><g fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round">${arms}</g><circle cx="16" cy="16" r="2.4" fill="#ffffff"/>`, glow('g', '#ffffff', 0.35));
}
P.streak = ps(`<path d="M2 14Q10 11 18 13.5T30 13" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity="0.85"/><path d="M7 19Q14 17 22 18.5" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.55"/><path d="M26 13q4 0 3 -3q-1 -2 -3 -1" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.7"/>`);
// orange maple leaf: 5 pointed lobes, a stem, veins, one highlight
P.leaf = ps(`<path d="${LEAF_D}" fill="#e8843f" stroke="#a5532a" stroke-width="1.3" stroke-linejoin="round"/><path d="M16 21.6V29M16 21L16 6.5M16 18L9.5 13M16 18L22.5 13M16 20L10 19.5M16 20L22 19.5" fill="none" stroke="#a5532a" stroke-width="1" stroke-linecap="round" opacity="0.75"/><path d="M12.4 11.2Q13.6 9.8 14.6 10.6" fill="none" stroke="#ffc98e" stroke-width="1.4" stroke-linecap="round"/>`);
// pink blossom petal: rounded teardrop with a notch at the tip, a vein and a highlight
P.petal = ps(`<path d="M16 28C10 24 7.5 17 9.5 11.5C10.8 8 13 5.6 14.6 5Q15.4 6.6 16 7.4Q16.6 6.6 17.4 5C19 5.6 21.2 8 22.5 11.5C24.5 17 22 24 16 28Z" fill="#f6bfd0" stroke="#d48aa4" stroke-width="1.3" stroke-linejoin="round"/><path d="M16 26Q15.4 18 16 10" fill="none" stroke="#e7a1ba" stroke-width="1" stroke-linecap="round" opacity="0.8"/><path d="M12 13Q12.6 10.4 14 9.2" fill="none" stroke="#fff1f5" stroke-width="1.6" stroke-linecap="round"/>`);
P.dizzy = ps(`<circle cx="16" cy="16" r="14" fill="url(#g)"/><path d="${starPath(16, 16.5, 11.5, 5.2)}" fill="#ffe25a" stroke="#c98a12" stroke-width="1.6" stroke-linejoin="round"/><path d="M12.5 12.5Q14.5 10.5 16 9.5" fill="none" stroke="#fff8c8" stroke-width="1.6" stroke-linecap="round"/>`, glow('g', '#fff2a0', 0.55));
P.mote = ps(`<circle cx="16" cy="16" r="12" fill="url(#g)"/><path d="${twinkle(16, 16, 7, 0.22)}" fill="#ffffff" opacity="0.9"/><circle cx="16" cy="16" r="2.6" fill="#fffbea"/>`, glow('g', '#fff8e0', 0.75));
// grass + dirt bits kicked up by a hop
P.sand = ps(`<g fill="#a8937a" stroke="#7a6652" stroke-width="1"><path d="M8 22q2 -3.4 5 -1.6q1.4 2.8 -1.6 4.2q-3 0.6 -3.4 -2.6Z"/><circle cx="21" cy="23.5" r="2.4"/><circle cx="15.5" cy="27" r="1.8"/><circle cx="26" cy="19" r="1.5"/></g><path d="M11 17Q12.5 11 9.5 6M17 19Q17 12 20.5 7.5M22.5 16Q25 12 27.5 11.5" fill="none" stroke="#5f8463" stroke-width="3" stroke-linecap="round"/><path d="M11 16Q12 11.5 10 8M17.3 17Q17.4 12 19.8 9" fill="none" stroke="#c2d6b4" stroke-width="1" stroke-linecap="round"/>`);

// ---------- palette.json: banner / accent / HUD pill colour readable on that sky / mean sky colour (sheet.js) ----------
const PALETTE_JSON = {
  sunny: { banner: '#d9668f', accent: '#ffe08a', hud: '#4e7f9e', sky: '#bbcfd3' },
  rain: { banner: '#3f7f7a', accent: '#f4c96a', hud: '#3f5b60', sky: '#9aaaa6' },
  wind: { banner: '#c8603a', accent: '#ffe2a8', hud: '#7a4a3a', sky: '#d6b89e' },
  snow: { banner: '#5a49a8', accent: '#cfe0ff', hud: '#2e2c62', sky: '#8c88b2' },
};

// ---------- write ----------
const SKY = { sunny: skySunny, rain: skyRain, wind: skyWind, snow: skySnow };
const GROUND = { sunny: groundSunny, rain: groundRain, wind: groundWind, snow: groundSnow };
const files = { 'zones/palette.json': JSON.stringify(PALETTE_JSON, null, 2) + '\n' };
[['sunny', 101], ['rain', 202], ['wind', 303], ['snow', 404]].forEach(([z, s]) => {
  files[`zones/${z}/sky.svg`] = SKY[z]();
  files[`zones/${z}/hills.svg`] = hills(z);
  files[`zones/${z}/clouds.svg`] = clouds(z, s);
  files[`zones/${z}/reeds.svg`] = reeds(z, s + 7);
  files[`zones/${z}/ground.svg`] = GROUND[z]();
});
for (const k of Object.keys(P)) files['particles/' + k + '.svg'] = P[k];
for (const [rel, data] of Object.entries(files)) {
  if (/<text|<script|<image|href=|@import|url\((?!#)|NaN|undefined/.test(data)) throw new Error('forbidden/broken content in ' + rel);
  const p = path.join(OUT, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, data);
  const kb = Buffer.byteLength(data) / 1024; console.log(rel.padEnd(30), kb.toFixed(1) + ' KB', kb >= 60 ? 'TOO BIG' : '');
}
// scaffold leftovers (pirate-beach layers)
for (const z of Object.keys(SKY)) for (const old of ['islands.svg', 'waves.svg', 'castle.svg', 'bank.svg']) { const p = path.join(OUT, 'zones', z, old); if (fs.existsSync(p)) fs.unlinkSync(p); }
module.exports = { PAL, PALETTE_JSON, bankAt, waterAt };
