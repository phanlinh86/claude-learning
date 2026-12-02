// Kiko's Volcano Lagoon: environment art generator (4 weather levels + particles).
// Writes original, hand-authored, procedurally-laid-out SVGs (seeded, deterministic).
// Usage: node tools/art-environment/gen.js [assetsDir]
// Contract: docs/DESIGN.md §3, §4.2, §4.3.
//  - ground.svg  512x512 opaque lagoon WATER, seamless in x AND y (every element that crosses an edge is
//    re-emitted at ±512 on the opposite side). Calm, low-contrast, only blue/teal/green-blue/white tones:
//    no pink / yellow / lavender / lime (the stars) and nothing brown/cream (Kiko).
//  - edge.svg    512x72 transparent shore strip, seamless in x (periodic waves use wavelengths 512/k; props
//    near the ends are wrapped). y=0 = outside, y≈56–72 = foam line facing the water. Solid from y=0 down
//    to the shoreline so 3 rows stacked 52 px apart outward read as one soft wall.
//  - decor_N.svg 128x128 props, base at y≈112 (windsock: pole base (64,112), sock pointing right).
//  - particles   32x32 centred (drop 16x48, streak 96x16).
const fs = require('fs');
const path = require('path');
const OUT = process.argv[2] || path.join(__dirname, '../../game/assets/default');
const T = 512;
const f = n => (Math.round(n * 10) / 10).toString();

// ---------- helpers ----------
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const svg = (w, h, body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
const circ = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${extra}/>`;
const ell = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${extra}/>`;
const pth = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const stk = (d, col, w, extra = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const OL = (c, w = 3) => ` stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
const op = a => ` opacity="${f(a * 100) / 100}"`;
const grad = (tag, id, stops, attrs = '') => `<${tag} id="${id}"${attrs}>${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a !== undefined ? ` stop-opacity="${a}"` : ''}/>`).join('')}</${tag}>`;
const rad = (id, stops, attrs = '') => grad('radialGradient', id, stops, attrs);
const lin = (id, stops, x2 = 0, y2 = 1) => grad('linearGradient', id, stops, ` x1="0" y1="0" x2="${x2}" y2="${y2}"`);
function smooth(pts, closed = true) {
  const m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; const n = pts.length;
  if (closed) {
    const s = m(pts[n - 1], pts[0]); let d = `M${f(s[0])} ${f(s[1])}`;
    for (let i = 0; i < n; i++) { const p = pts[i], q = m(p, pts[(i + 1) % n]); d += `Q${f(p[0])} ${f(p[1])} ${f(q[0])} ${f(q[1])}`; }
    return d + 'Z';
  }
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 1; i < n - 1; i++) { const q = m(pts[i], pts[i + 1]); d += `Q${f(pts[i][0])} ${f(pts[i][1])} ${f(q[0])} ${f(q[1])}`; }
  return d + `L${f(pts[n - 1][0])} ${f(pts[n - 1][1])}`;
}
function blob(cx, cy, rx, ry, seed, n = 10, jit = 0.12) {
  const r = rng(seed); const pts = [];
  for (let i = 0; i < n; i++) { const t = 2 * Math.PI * i / n, k = 1 + (r() - 0.5) * 2 * jit; pts.push([cx + Math.cos(t) * rx * k, cy + Math.sin(t) * ry * k]); }
  return smooth(pts);
}
const pwave = (seed, amps, P = T) => { const r = rng(seed); const ph = amps.map(() => r() * 6.283); return x => amps.reduce((s, [a, k], i) => s + a * Math.sin(x / P * k * 6.283 + ph[i]), 0); };
function wrap(x, y, rr, fn, W = T, H = T, wrapY = true) {
  let o = '';
  for (const dx of [-W, 0, W]) for (const dy of (wrapY ? [-H, 0, H] : [0])) {
    const X = x + dx, Y = y + dy;
    if (X + rr < 0 || X - rr > W || Y + rr < 0 || Y - rr > H) continue;
    o += fn(X, Y);
  }
  return o;
}
function scatter(seed, n, minD, W = T, H = T, wrapY = true) {
  const r = rng(seed); const pts = []; let tries = 0;
  const wd = (a, b) => { let dx = Math.abs(a[0] - b[0]), dy = Math.abs(a[1] - b[1]); dx = Math.min(dx, W - dx); if (wrapY) dy = Math.min(dy, H - dy); return Math.hypot(dx, dy); };
  while (pts.length < n && tries++ < n * 120) {
    const p = [r() * W, r() * H];
    if (pts.every(q => wd(p, q) >= minD)) pts.push(p);
  }
  return pts;
}
// a closed path through periodic samples y=fn(x) from x=0..512, closed down/up to yEnd
function bandPath(top, bot, step = 8) {
  let d = `M0 ${f(top(0))}`;
  for (let x = step; x <= T; x += step) d += `L${x} ${f(top(x))}`;
  for (let x = T; x >= 0; x -= step) d += `L${x} ${f(bot(x))}`;
  return d + 'Z';
}
const linePath = (fn, step = 8, x0 = 0, x1 = T) => { let d = `M${x0} ${f(fn(x0))}`; for (let x = x0 + step; x <= x1; x += step) d += `L${x} ${f(fn(x))}`; return d; };

// =====================================================================================
// PALETTES
// =====================================================================================
const PAL = {
  sunny: { // bright turquoise
    base: '#42c9cd', light: '#5ad6d6', deep: '#32b5c0', wave: '#8ee6e0', waveD: '#2aa3ae', glint: '#f2fffc',
    land: '#e8c787', landHi: '#f3dba6', landD: '#cfa765', wet: '#b99257', outline: '#8c6a3a', foam: '#ffffff', foamD: '#bff0ec',
    pebble: '#3b3842', pebbleHi: '#6c6878', leaf: '#3a9a4c', leafD: '#1f6a33', dark: '#7a5a2e'
  },
  rain: { // deeper blue-green, slightly grey
    base: '#4b8790', light: '#5a949b', deep: '#3f7883', wave: '#86b3b7', waveD: '#3a6d78', glint: '#dceff0',
    land: '#4e5864', landHi: '#6c7885', landD: '#3a424d', wet: '#323a44', outline: '#232a33', foam: '#e9f4f5', foamD: '#a7c6c9',
    pebble: '#5d6a77', pebbleHi: '#8996a3', leaf: '#3f8f5a', leafD: '#22593a', mud: '#5b5f55', puddle: '#7ea3b0', dark: '#262d36'
  },
  wind: { // teal-green, choppy with white caps
    base: '#2c9c86', light: '#3aac94', deep: '#238a77', wave: '#68c8b0', waveD: '#1c7c6a', glint: '#f2fffb', cap: '#f4fffc',
    land: '#cbbb98', landHi: '#ddd0b2', landD: '#a99977', wet: '#978766', outline: '#6c6150', foam: '#ffffff', foamD: '#bfe9df',
    rock: '#8a8a86', rockHi: '#adadaa', rockD: '#5f605e', grass: '#7c9a52', grassD: '#4f6a32', drift: '#b4aa98', driftD: '#7d7464', dark: '#4e4a40'
  },
  snow: { // deep warm teal, steam-pale patches
    base: '#2a7c80', light: '#348a8c', deep: '#226c72', wave: '#5fa7a6', waveD: '#1d6168', glint: '#e8fbf8', steam: '#cfeae6',
    land: '#383a43', landHi: '#50535e', landD: '#202228', wet: '#1a1c21', outline: '#131418', foam: '#f2fbfa', foamD: '#9fd0cc',
    snow: '#f5f9fc', snowD: '#c9d7e4', snowO: '#8597aa', dark: '#1b1d22'
  }
};

// =====================================================================================
// GROUND: calm water, tileable in x and y
// =====================================================================================
function ground(name, P, seed) {
  const r = rng(seed); let body = `<rect width="512" height="512" fill="${P.base}"/>`;
  const defs = rad('gl', [[0, P.light, 0.9], [0.6, P.light, 0.45], [1, P.light, 0]]) + rad('gd', [[0, P.deep, 0.8], [0.6, P.deep, 0.4], [1, P.deep, 0]]) +
    (P.steam ? rad('gs', [[0, P.steam, 0.42], [0.55, P.steam, 0.2], [1, P.steam, 0]]) : '');
  // big soft light/dark patches
  scatter(seed + 1, 7, 150).forEach(([x, y], i) => {
    const rx = 90 + r() * 70, ry = 60 + r() * 50, g = i % 2 ? 'gd' : 'gl';
    body += wrap(x, y, Math.max(rx, ry), (X, Y) => ell(X, Y, rx, ry, `url(#${g})`));
  });
  if (P.steam) scatter(seed + 2, 4, 220).forEach(([x, y]) => {
    const rx = 70 + r() * 40, ry = 44 + r() * 26;
    body += wrap(x, y, rx, (X, Y) => ell(X, Y, rx, ry, 'url(#gs)'));
  });
  // ripple crests: a light arc with a soft darker trough under it
  const nW = name === 'wind' ? 34 : name === 'rain' ? 26 : 28;
  scatter(seed + 3, nW, 62).forEach(([x, y]) => {
    const L = (name === 'wind' ? 26 : 34) + r() * 30, h = 4 + r() * 3, tilt = (r() - 0.5) * 6;
    const crest = (X, Y) => `M${f(X - L / 2)} ${f(Y + tilt)}Q${f(X)} ${f(Y - h * 2)} ${f(X + L / 2)} ${f(Y - tilt)}`;
    body += wrap(x, y, L, (X, Y) => stk(crest(X, Y + 3.5), P.waveD, 3, op(0.35)) + stk(crest(X, Y), P.wave, 2.6, op(0.55)));
  });
  // little flat dashes (texture between crests)
  scatter(seed + 4, 36, 40).forEach(([x, y]) => {
    const L = 8 + r() * 12;
    body += wrap(x, y, L, (X, Y) => stk(`M${f(X - L / 2)} ${f(Y)}L${f(X + L / 2)} ${f(Y)}`, P.wave, 2, op(0.3)));
  });
  if (name === 'wind') scatter(seed + 5, 16, 90).forEach(([x, y]) => { // white caps: short bright curls
    const L = 14 + r() * 10;
    body += wrap(x, y, L, (X, Y) => stk(`M${f(X - L / 2)} ${f(Y + 2)}Q${f(X - 2)} ${f(Y - 4)} ${f(X + L / 2)} ${f(Y - 1)}`, P.cap, 3, op(0.78)) +
      circ(X + L / 2 + 3, Y - 1, 1.6, P.cap, op(0.6)));
  });
  if (name === 'rain') scatter(seed + 6, 10, 110).forEach(([x, y]) => { // faint old rain rings
    const rr = 8 + r() * 8;
    body += wrap(x, y, rr * 1.6, (X, Y) => ell(X, Y, rr * 1.5, rr, 'none', ` stroke="${P.wave}" stroke-width="1.8"` + op(0.32)));
  });
  // glints: tiny soft specks
  scatter(seed + 7, name === 'rain' ? 8 : 14, 80).forEach(([x, y]) => {
    const s = 1.6 + r() * 1.6;
    body += wrap(x, y, 6, (X, Y) => ell(X, Y, s * 2.2, s * 0.9, P.glint, op(0.45)));
  });
  return svg(512, 512, body, defs);
}

// =====================================================================================
// EDGE: shore strip 512x72, tileable in x; y 0 = outside, bottom faces the water
// =====================================================================================
const W72 = (x, y, rr, fn) => wrap(x, y, rr, fn, T, 72, false);
function shoreBase(P, seed, shoreY = 57) {
  const sh = pwave(seed, [[2.6, 3], [1.8, 7], [1, 13]]);
  const S = x => shoreY + sh(x);
  const foamW = pwave(seed + 9, [[1.4, 5], [0.9, 17]]);
  let o = '';
  // the land mass (from the outside down to the shoreline)
  o += pth(bandPath(() => 0, x => S(x)), P.land);
  // gentle light top band so stacked rows read as layered terraces of one wall
  o += pth(bandPath(() => 0, x => 14 + sh(x) * 0.6), P.landHi, op(0.35));
  // wet rim just above the water + dark outline line (wall lip)
  o += pth(bandPath(x => S(x) - 7, x => S(x)), P.wet, op(0.75));
  // foam: soft translucent band over the water, then a white scalloped foam line
  o += pth(bandPath(x => S(x), x => S(x) + 10 + foamW(x) * 2), P.foamD, op(0.55));
  let d = `M0 ${f(S(0) + 1)}`; const n = 32;
  for (let i = 0; i < n; i++) { const x0 = i * T / n, x1 = (i + 1) * T / n; d += `Q${f((x0 + x1) / 2)} ${f(S((x0 + x1) / 2) + 9)} ${f(x1)} ${f(S(x1) + 1)}`; }
  o += stk(linePath(x => S(x) - 0.5, 8), P.outline, 2.4, op(0.65));
  o += stk(d, P.foam, 3.4, op(0.95));
  // foam dots
  const r = rng(seed + 3);
  for (let i = 0; i < 26; i++) { const x = (i + r() * 0.8) * T / 26; o += circ(x, S(x) + 12 + r() * 3, 1.3 + r() * 1.2, P.foam, op(0.7)); }
  return { o, S };
}

function edgeSunny(P) {
  const { o: base, S } = shoreBase(P, 101, 56); let o = base; const r = rng(102);
  // sand speckles and soft ripples
  scatter(103, 40, 18, T, 50, false).forEach(([x, y]) => { o += W72(x, y + 4, 3, (X, Y) => circ(X, Y, 1 + r() * 1.3, r() < 0.5 ? P.landD : P.landHi, op(0.8))); });
  for (let k = 0; k < 3; k++) { const yy = 22 + k * 10, w = pwave(110 + k, [[2, 4], [1, 9]]); o += stk(linePath(x => yy + w(x)), P.landD, 1.6, op(0.35)); }
  // black lava pebbles (clusters)
  scatter(104, 11, 40, T, 30, false).forEach(([x, y]) => {
    const rr = 4 + r() * 4, yy = 18 + y, s = 900 + Math.floor(r() * 1000);
    o += W72(x, yy, rr + 4, (X, Y) => pth(blob(X, Y, rr * 1.25, rr, s, 8, 0.15), P.pebble, OL('#24222a', 1.6)) + ell(X - rr * 0.35, Y - rr * 0.35, rr * 0.4, rr * 0.25, P.pebbleHi, op(0.8)));
  });
  // palm fronds poking in from the outside (top)
  [[30, 12, 0.35], [196, 8, Math.PI - 0.3], [350, 14, 0.25], [470, 6, Math.PI - 0.4]].forEach(([x, y, a], i) => {
    o += W72(x, y, 60, (X, Y) => frond(X, Y, a, 40 + (i % 2) * 6, i % 2 ? '#4aab58' : P.leaf, P.leafD));
  });
  return svg(512, 72, o);
}
// a top-down palm frond starting at (x,y) pointing at angle a
function frond(x, y, a, L, c, cd) {
  const ex = x + Math.cos(a) * L, ey = y + Math.sin(a) * L; const nx = -Math.sin(a), ny = Math.cos(a);
  let o = '';
  for (let i = 1; i <= 6; i++) {
    const t = i / 7, px = x + (ex - x) * t, py = y + (ey - y) * t, w = (1 - t * 0.6) * 12;
    for (const s of [-1, 1]) o += stk(`M${f(px)} ${f(py)}Q${f(px + nx * s * w * 0.6 + Math.cos(a) * 4)} ${f(py + ny * s * w * 0.6 + Math.sin(a) * 4)} ${f(px + nx * s * w + Math.cos(a) * 8)} ${f(py + ny * s * w + Math.sin(a) * 8)}`, cd, 6.4) + stk(`M${f(px)} ${f(py)}Q${f(px + nx * s * w * 0.6 + Math.cos(a) * 4)} ${f(py + ny * s * w * 0.6 + Math.sin(a) * 4)} ${f(px + nx * s * w + Math.cos(a) * 8)} ${f(py + ny * s * w + Math.sin(a) * 8)}`, c, 3.8);
  }
  o += stk(`M${f(x)} ${f(y)}L${f(ex)} ${f(ey)}`, '#c9a065', 2.4);
  return o;
}
function edgeRain(P) {
  const { o: base } = shoreBase(P, 201, 57); let o = base; const r = rng(202);
  // mud/moss patches between rocks
  scatter(203, 8, 55, T, 30, false).forEach(([x, y]) => { o += W72(x, y + 8, 30, (X, Y) => pth(blob(X, Y, 26, 9, 203 + Math.floor(x), 9, 0.2), P.mud, op(0.55))); });
  // puddles
  scatter(204, 4, 120, T, 10, false).forEach(([x, y]) => { o += W72(x, 30 + y, 22, (X, Y) => pth(blob(X, Y, 18, 7, 204 + Math.floor(x), 10, 0.15), P.puddle, OL(P.outline, 1.5)) + ell(X, Y, 8, 3, 'none', ` stroke="#d9eef3" stroke-width="1.2"` + op(0.8)) + ell(X - 6, Y - 2, 4, 1.2, '#e8f6f8', op(0.7))); });
  // wet rounded rocks along the shore lip
  scatter(205, 16, 30, T, 1, false).forEach(([x]) => {
    const rr = 7 + r() * 6, yy = 44 + r() * 6, s = 2000 + Math.floor(r() * 1000);
    o += W72(x, yy, rr + 6, (X, Y) => pth(blob(X, Y, rr * 1.3, rr, s, 9, 0.12), P.pebble, OL(P.outline, 2.2)) + ell(X - rr * 0.4, Y - rr * 0.4, rr * 0.5, rr * 0.25, P.pebbleHi, op(0.9)) + ell(X + rr * 0.2, Y - rr * 0.55, 1.4, 1, '#eaf6f8', op(0.9)));
  });
  // ferns from the outside
  [[30, 0.3], [150, -0.3], [300, 0.25], [430, -0.25]].forEach(([x, t]) => { o += W72(x, 0, 50, X => fernTop(X, 0, Math.PI / 2 + t, 36, P.leaf, P.leafD)); });
  return svg(512, 72, o);
}
function fernTop(x, y, a, L, c, cd) {
  let o = ''; const nx = -Math.sin(a), ny = Math.cos(a), bend = 0.25;
  const pt = t => { const aa = a + bend * t; return [x + Math.cos(a) * L * t + nx * bend * L * t * t * 0.5, y + Math.sin(a) * L * t + ny * bend * L * t * t * 0.5]; };
  for (let i = 1; i <= 8; i++) { const t = i / 9, [px, py] = pt(t), w = (1 - t) * 10 + 3; for (const s of [-1, 1]) o += ell(px + nx * s * w * 0.55, py + ny * s * w * 0.55, w * 0.55, 2.4, c, ` transform="rotate(${f(Math.atan2(ny * s, nx * s) * 57.3)} ${f(px + nx * s * w * 0.55)} ${f(py + ny * s * w * 0.55)})"`); }
  let d = `M${f(x)} ${f(y)}`; for (let i = 1; i <= 9; i++) { const [px, py] = pt(i / 9); d += `L${f(px)} ${f(py)}`; }
  return o + stk(d, cd, 1.8);
}
function edgeWind(P) {
  const { o: base } = shoreBase(P, 301, 57); let o = base; const r = rng(302);
  // pebbly sand texture
  scatter(303, 34, 18, T, 40, false).forEach(([x, y]) => { o += W72(x, y + 6, 3, (X, Y) => circ(X, Y, 1 + r() * 1.4, r() < 0.6 ? P.landD : P.landHi, op(0.8))); });
  // grey rocks (rocky shore)
  scatter(304, 12, 40, T, 26, false).forEach(([x, y]) => {
    const rr = 6 + r() * 7, yy = 22 + y, s = 3000 + Math.floor(r() * 1000);
    o += W72(x, yy, rr + 6, (X, Y) => pth(blob(X, Y, rr * 1.3, rr, s, 7, 0.18), P.rock, OL(P.rockD, 2)) + pth(blob(X - rr * 0.25, Y - rr * 0.3, rr * 0.7, rr * 0.4, s + 1, 6, 0.1), P.rockHi, op(0.85)));
  });
  // driftwood sticks
  [[120, 34, 0.15, 44], [330, 40, -0.1, 36], [470, 26, 0.3, 30]].forEach(([x, y, a, L]) => {
    o += W72(x, y, L, (X, Y) => `<g transform="rotate(${f(a * 57.3)} ${f(X)} ${f(Y)})">` + pth(`M${f(X - L / 2)} ${f(Y - 3)}Q${f(X)} ${f(Y - 5)} ${f(X + L / 2)} ${f(Y - 2.5)}L${f(X + L / 2)} ${f(Y + 2.5)}Q${f(X)} ${f(Y + 4)} ${f(X - L / 2)} ${f(Y + 3)}Z`, P.drift, OL(P.driftD, 1.6)) + stk(`M${f(X - L / 3)} ${f(Y)}L${f(X + L / 4)} ${f(Y - 0.5)}`, P.driftD, 1, op(0.7)) + '</g>');
  });
  // bent beach grass tufts (all leaning one way, top-down)
  scatter(305, 9, 54, T, 1, false).forEach(([x]) => {
    const yy = 6 + r() * 12;
    o += W72(x, yy, 30, (X, Y) => { let g = ''; for (let k = 0; k < 6; k++) { const ox = (k - 2.5) * 3, L = 18 + (k % 3) * 5; g += stk(`M${f(X + ox)} ${f(Y)}Q${f(X + ox + L * 0.4)} ${f(Y + L * 0.5)} ${f(X + ox + L)} ${f(Y + L * 0.55)}`, k % 2 ? P.grass : P.grassD, 2.4); } return g; });
  });
  return svg(512, 72, o);
}
function edgeSnow(P) {
  const { o: base } = shoreBase(P, 401, 57); let o = base; const r = rng(402);
  // black rock lumps with snow caps
  scatter(403, 9, 56, T, 26, false).forEach(([x, y]) => {
    const rr = 12 + r() * 6, yy = 14 + y, s = 4000 + Math.floor(r() * 1000);
    o += W72(x, yy, rr + 6, (X, Y) => pth(blob(X, Y, rr * 1.3, rr, s, 8, 0.14), P.landHi, OL(P.outline, 2)) +
      pth(`M${f(X - rr * 1.1)} ${f(Y - rr * 0.1)}Q${f(X - rr * 0.6)} ${f(Y - rr * 1.15)} ${f(X)} ${f(Y - rr)}Q${f(X + rr * 0.7)} ${f(Y - rr * 1.05)} ${f(X + rr * 1.15)} ${f(Y - rr * 0.15)}Q${f(X + rr * 0.6)} ${f(Y + rr * 0.1)} ${f(X + rr * 0.2)} ${f(Y - rr * 0.2)}Q${f(X - rr * 0.4)} ${f(Y + rr * 0.15)} ${f(X - rr * 1.1)} ${f(Y - rr * 0.1)}Z`, P.snow, OL(P.snowO, 1.2)));
  });
  // snow drift band at the outside
  o += pth(bandPath(() => 0, x => 9 + pwave(405, [[3, 4], [1.5, 11]])(x)), P.snow, op(0.95));
  o += stk(linePath(x => 9 + pwave(405, [[3, 4], [1.5, 11]])(x)), P.snowD, 1.6, op(0.9));
  // little warm steam vents near the water: a dark hole with a pale glow ring + puff
  [[120, 44], [370, 45]].forEach(([x, y]) => {
    o += W72(x, y, 22, (X, Y) => ell(X, Y, 10, 4.6, '#4d6f6c', OL(P.outline, 1.8)) + ell(X, Y, 6, 2.4, '#1f2a2c') +
      circ(X - 4, Y - 8, 7, '#ffffff', op(0.6)) + circ(X + 4, Y - 14, 6, '#ffffff', op(0.45)) + circ(X - 2, Y - 20, 5, '#ffffff', op(0.3)));
  });
  // small snow-capped rocks along the shore lip (the part that shows on narrow margins)
  scatter(407, 11, 40, T, 1, false).forEach(([x]) => {
    const rr = 6 + r() * 4, yy = 46 + r() * 4, s = 4500 + Math.floor(r() * 1000);
    o += W72(x, yy, rr + 5, (X, Y) => pth(blob(X, Y, rr * 1.3, rr, s, 8, 0.14), P.landHi, OL(P.outline, 1.8)) +
      pth(`M${f(X - rr * 1.1)} ${f(Y - rr * 0.1)}Q${f(X - rr * 0.5)} ${f(Y - rr * 1.2)} ${f(X + rr * 0.2)} ${f(Y - rr)}Q${f(X + rr * 1.0)} ${f(Y - rr * 0.9)} ${f(X + rr * 1.15)} ${f(Y - rr * 0.1)}Q${f(X)} ${f(Y - rr * 0.35)} ${f(X - rr * 1.1)} ${f(Y - rr * 0.1)}Z`, P.snow, OL(P.snowO, 1)));
  });
  // snow specks
  scatter(406, 26, 20, T, 40, false).forEach(([x, y]) => { o += W72(x, y + 12, 3, (X, Y) => circ(X, Y, 1 + r() * 1.2, P.snow, op(0.85))); });
  return svg(512, 72, o);
}

// =====================================================================================
// DECOR: 128x128 props, base at y≈112
// =====================================================================================
const shadow = (rx = 34, ry = 7) => ell(64, 112, rx, ry, '#000', op(0.18));
const eyes = (x, y, s = 1, gap = 9) => [x - gap / 2, x + gap / 2].map(ex => circ(ex, y, 3.2 * s, '#fff', OL('#2a2a2a', 1.2)) + circ(ex + 0.5 * s, y + 0.3 * s, 1.8 * s, '#22232a') + circ(ex + 1.1 * s, y - 0.7 * s, 0.7 * s, '#fff')).join('');
const D = {};
// ---- SUNNY ----
D.sunny = [
  // 0 palm tree
  () => {
    let o = shadow(30, 6); const tr = '#b07c4c', trD = '#6b4526';
    o += pth('M54 112Q58 80 66 44L74 46Q68 80 68 112Z', tr, OL(trD));
    for (let i = 0; i < 6; i++) { const y = 104 - i * 11, x = 61 + i * 1.7; o += stk(`M${f(x - 5)} ${f(y)}Q${f(x + 1)} ${f(y - 3)} ${f(x + 7)} ${f(y)}`, trD, 1.6, op(0.7)); }
    const leaf = (a, L, c) => { const ex = 70 + Math.cos(a) * L, ey = 42 + Math.sin(a) * L, mx = 70 + Math.cos(a) * L * 0.5, my = 42 + Math.sin(a) * L * 0.5 - 12; return pth(`M70 42Q${f(mx - Math.sin(a) * 12)} ${f(my + Math.cos(a) * 12 - 6)} ${f(ex)} ${f(ey)}Q${f(mx + Math.sin(a) * 8)} ${f(my - Math.cos(a) * 8 + 10)} 70 42Z`, c, OL('#1f6a33', 2.6)) + stk(`M70 42Q${f(mx)} ${f(my)} ${f(ex)} ${f(ey)}`, '#1f6a33', 1.4, op(0.8)); };
    [[-2.8, 46, '#3a9a4c'], [-0.3, 46, '#3a9a4c'], [-2.2, 40, '#49ad5a'], [-1.0, 42, '#49ad5a'], [-1.6, 34, '#56bb66']].forEach(([a, L, c]) => { o += leaf(a, L, c); });
    o += circ(64, 48, 6, '#7a5232', OL('#4a301c', 2)) + circ(75, 49, 6, '#7a5232', OL('#4a301c', 2)) + circ(70, 54, 6, '#8a6040', OL('#4a301c', 2));
    o += circ(62, 46, 1.6, '#b48a62') + circ(73, 47, 1.6, '#b48a62');
    return o;
  },
  // 1 big leaf "umbrella" with a coconut pile
  () => {
    let o = shadow(40, 7);
    o += stk('M70 110Q72 80 64 44', '#2c7a3c', 4);
    o += pth('M14 52Q30 18 66 16Q104 18 118 54Q106 46 96 52Q86 42 74 50Q64 40 52 50Q40 42 30 52Q22 46 14 52Z', '#41a552', OL('#1f6a33'));
    o += stk('M66 18L66 48M66 22Q44 28 30 50M66 22Q90 28 104 50', '#2a7d3a', 1.8, op(0.8));
    o += pth('M24 40Q40 22 64 20', 'none', ` stroke="#8fdc8a" stroke-width="3" stroke-linecap="round"` + op(0.6));
    [[40, 102, 11], [62, 104, 12], [84, 102, 11], [51, 88, 11], [73, 88, 11]].forEach(([x, y, r]) => {
      o += circ(x, y, r, '#8a5d38', OL('#4a301c', 2.6)) + pth(`M${x - r * 0.6} ${y - r * 0.2}Q${x} ${y - r * 0.9} ${x + r * 0.6} ${y - r * 0.3}`, 'none', ` stroke="#b8885c" stroke-width="2.2" stroke-linecap="round"`) + circ(x - 2, y + 2, 1.4, '#3e2716') + circ(x + 2, y + 2, 1.4, '#3e2716') + circ(x, y + 5, 1.4, '#3e2716');
    });
    return o;
  },
  // 2 shell pile
  () => {
    let o = shadow(36, 7);
    o += pth(blob(64, 106, 34, 10, 21, 10, 0.1), '#e7cd95', op(0.9));
    // conch
    o += pth('M30 104Q22 86 36 74Q52 66 62 80Q66 94 54 104Q42 110 30 104Z', '#f6dcc0', OL('#b2865e'));
    o += stk('M36 78Q48 80 52 92M32 88Q42 90 46 100', '#d6a87e', 2, op(0.9));
    o += pth('M56 84Q64 80 66 88Q62 92 56 90Z', '#f3c4a0', OL('#b2865e', 2));
    // scallop
    const sc = (x, y, s, c, cd) => { let g = pth(`M${x} ${y + 12 * s}L${x - 18 * s} ${y - 6 * s}Q${x} ${y - 20 * s} ${x + 18 * s} ${y - 6 * s}Z`, c, OL(cd, 2.6)); for (let k = -2; k <= 2; k++) g += stk(`M${x} ${y + 11 * s}L${f(x + k * 7 * s)} ${f(y - 11 * s)}`, cd, 1.4, op(0.6)); return g + pth(`M${x - 6 * s} ${y + 12 * s}h${12 * s}v${4 * s}h${-12 * s}Z`, c, OL(cd, 2)); };
    o += sc(86, 96, 1.1, '#fff4e6', '#b89878');
    o += sc(66, 104, 0.75, '#ffd9b8', '#c08860');
    // little spiral shell
    o += circ(102, 106, 7, '#e9e2d6', OL('#8e8272', 2)) + stk('M102 106m-3 0a3 3 0 1 1 3 3', '#8e8272', 1.4);
    return o;
  },
  // 3 crab (friendly)
  () => {
    let o = shadow(36, 7); const c = '#f2663f', cd = '#a8361c';
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) o += stk(`M${64 + s * 20} ${96 + k * 4}Q${64 + s * 34} ${92 + k * 6} ${64 + s * (38 + k * 2)} ${106 + k * 3}`, cd, 3.4);
    for (const s of [-1, 1]) {
      o += stk(`M${64 + s * 22} 88Q${64 + s * 34} 80 ${64 + s * 36} 70`, cd, 4);
      o += pth(`M${64 + s * 36} 74Q${64 + s * 50} 66 ${64 + s * 46} 54Q${64 + s * 40} 58 ${64 + s * 40} 62Q${64 + s * 34} 56 ${64 + s * 28} 62Q${64 + s * 26} 72 ${64 + s * 36} 74Z`, c, OL(cd));
    }
    o += pth(blob(64, 92, 26, 17, 33, 12, 0.04), c, OL(cd));
    o += ell(58, 85, 10, 5, '#ff9a72', op(0.8));
    o += stk('M56 78L54 66M72 78L74 66', cd, 3);
    o += circ(54, 62, 6, '#fff', OL(cd, 2)) + circ(74, 62, 6, '#fff', OL(cd, 2)) + circ(55, 63, 3, '#22232a') + circ(75, 63, 3, '#22232a') + circ(56, 61.5, 1.1, '#fff') + circ(76, 61.5, 1.1, '#fff');
    o += stk('M56 96Q64 102 72 96', '#7a2410', 2.4) + circ(48, 94, 3, '#ff9f9f', op(0.6)) + circ(80, 94, 3, '#ff9f9f', op(0.6));
    return o;
  }
];
// ---- RAIN ----
const fernUp = (x, y, a, L, c, cd, bend = 0.5) => { // a frond rising from (x,y); a = angle from vertical
  let o = ''; const pts = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10, aa = a + bend * t * Math.sign(a || 1); pts.push([x + Math.sin(aa) * L * t, y - Math.cos(a) * L * t + bend * 8 * t * t]); }
  for (let i = 2; i <= 9; i++) { const [px, py] = pts[i], w = (1 - i / 10) * 12 + 3; for (const s of [-1, 1]) o += ell(px + s * w * 0.55, py - 1, w * 0.6, 2.8, c, ` transform="rotate(${s * -25} ${f(px + s * w * 0.55)} ${f(py - 1)})"` + OL(cd, 1)); }
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`; pts.slice(1).forEach(p => { d += `L${f(p[0])} ${f(p[1])}`; });
  return o + stk(d, cd, 2.2);
};
D.rain = [
  // 0 fern clump
  () => {
    let o = shadow(34, 7);
    [[-0.9, 60], [0.9, 60], [-0.5, 74], [0.5, 74], [0, 82]].forEach(([a, L], i) => { o += fernUp(64, 110, a, L, i % 2 ? '#3f8f5a' : '#4ea366', '#22593a', 0.25); });
    o += pth(blob(64, 108, 14, 6, 41), '#4a3c32', OL('#2c231d', 2));
    o += circ(40, 70, 1.6, '#cfe8f0') + circ(90, 56, 1.6, '#cfe8f0') + circ(70, 40, 1.4, '#cfe8f0');
    return o;
  },
  // 1 mushroom ring under a big leaf
  () => {
    let o = shadow(44, 7);
    o += stk('M100 112Q104 70 90 40', '#2f7d47', 4);
    o += pth('M16 52Q34 22 70 26Q102 30 112 52Q92 42 70 46Q40 44 16 52Z', '#4aa266', OL('#22593a'));
    o += stk('M20 50Q50 36 108 50', '#2f7d47', 1.8, op(0.8));
    const mush = (x, s) => pth(`M${x - 4 * s} ${112}Q${x - 4 * s} ${112 - 14 * s} ${x - 3 * s} ${112 - 16 * s}L${x + 3 * s} ${112 - 16 * s}Q${x + 4 * s} ${112 - 14 * s} ${x + 4 * s} 112Z`, '#f4ead8', OL('#9a8468', 2)) +
      pth(`M${x - 13 * s} ${112 - 14 * s}Q${x - 12 * s} ${112 - 30 * s} ${x} ${112 - 31 * s}Q${x + 12 * s} ${112 - 30 * s} ${x + 13 * s} ${112 - 14 * s}Q${x} ${112 - 11 * s} ${x - 13 * s} ${112 - 14 * s}Z`, '#d9734a', OL('#8a3a1e', 2.4)) +
      circ(x - 5 * s, 112 - 23 * s, 2 * s, '#fff4e4') + circ(x + 4 * s, 112 - 26 * s, 1.6 * s, '#fff4e4') + circ(x + 6 * s, 112 - 19 * s, 1.4 * s, '#fff4e4');
    o += mush(40, 0.9) + mush(84, 0.8) + mush(62, 1.15);
    o += circ(30, 66, 1.6, '#cfe8f0') + circ(56, 60, 1.6, '#cfe8f0');
    return o;
  },
  // 2 frog on a rock
  () => {
    let o = shadow(40, 7);
    o += pth(blob(64, 98, 40, 16, 52, 11, 0.08), '#6a7683', OL('#33393f'));
    o += ell(52, 90, 16, 4, '#8f9ba7', op(0.8));
    const g = '#4cae6c', gd = '#21653a';
    o += pth('M40 86Q34 64 52 58Q64 52 76 58Q94 64 88 86Q64 92 40 86Z', g, OL(gd));
    o += ell(64, 78, 14, 8, '#c8ecc0', op(0.9));
    o += ell(38, 86, 9, 5, g, OL(gd, 2.4)) + ell(90, 86, 9, 5, g, OL(gd, 2.4));
    o += circ(52, 54, 8, g, OL(gd)) + circ(76, 54, 8, g, OL(gd));
    o += circ(52, 54, 5, '#fff') + circ(76, 54, 5, '#fff') + circ(53, 55, 3, '#22232a') + circ(77, 55, 3, '#22232a') + circ(54, 53.5, 1.1, '#fff') + circ(78, 53.5, 1.1, '#fff');
    o += stk('M54 68Q64 74 74 68', gd, 2.4) + circ(46, 66, 3, '#ff9f9f', op(0.5)) + circ(82, 66, 3, '#ff9f9f', op(0.5));
    o += circ(96, 60, 1.6, '#cfe8f0') + circ(30, 70, 1.6, '#cfe8f0');
    return o;
  },
  // 3 puddle with rain rings + pebbles
  () => {
    let o = '';
    o += pth(blob(64, 100, 50, 14, 61, 12, 0.08), '#4b4f49', op(0.35));
    o += pth(blob(64, 98, 46, 12, 62, 12, 0.08), '#7ea3b0', OL('#3a5560', 2.6));
    o += ell(54, 95, 22, 4, '#a9c8d2', op(0.6));
    o += ell(50, 98, 9, 3, 'none', ` stroke="#eaf6f8" stroke-width="1.6"`) + ell(50, 98, 16, 5.2, 'none', ` stroke="#eaf6f8" stroke-width="1.2"` + op(0.6));
    o += ell(82, 102, 6, 2, 'none', ` stroke="#eaf6f8" stroke-width="1.4"`) + ell(82, 102, 11, 3.6, 'none', ` stroke="#eaf6f8" stroke-width="1.1"` + op(0.55));
    [[18, 102, 6], [26, 92, 4], [110, 96, 6], [104, 106, 4]].forEach(([x, y, r]) => { o += pth(blob(x, y, r * 1.2, r, x * 3, 7), '#6a7683', OL('#33393f', 2)) + ell(x - r * 0.3, y - r * 0.4, r * 0.5, r * 0.25, '#9aa6b2'); });
    o += stk('M60 70L58 80M74 62L72 72', '#cfe8f0', 2, op(0.8));
    return o;
  }
];
// ---- WIND ----
D.wind = [
  // 0 windsock: pole base (64,112), sock to the right of the pole top
  () => {
    let o = shadow(14, 4);
    o += pth(blob(64, 110, 14, 5, 71, 9, 0.1), '#a99977', OL('#6c6150', 2));
    o += `<g id="pole">` + pth('M61.5 112L62 26L66 26L66.5 112Z', '#eeeae2', OL('#5d5a55', 2.4)) + circ(64, 24, 4, '#ff7a3d', OL('#a8461a', 2)) + `</g>`;
    // sock: a tapered tube from the pole top, pointing right, orange/white bands
    const x0 = 66, x1 = 116, yc = 36, h0 = 10, h1 = 5;
    const yt = x => yc - (h0 + (h1 - h0) * (x - x0) / (x1 - x0)) + Math.sin((x - x0) / 9) * 1.5;
    const yb = x => yc + (h0 + (h1 - h0) * (x - x0) / (x1 - x0)) + Math.sin((x - x0) / 9) * 1.5;
    let sock = '';
    const bands = 4; for (let i = 0; i < bands; i++) {
      const a = x0 + (x1 - x0) * i / bands, b = x0 + (x1 - x0) * (i + 1) / bands;
      sock += pth(`M${f(a)} ${f(yt(a))}L${f(b)} ${f(yt(b))}L${f(b)} ${f(yb(b))}L${f(a)} ${f(yb(a))}Z`, i % 2 ? '#ffffff' : '#ff7a3d');
    }
    sock += pth(`M${x0} ${f(yt(x0))}L${x1} ${f(yt(x1))}L${x1} ${f(yb(x1))}L${x0} ${f(yb(x0))}Z`, 'none', OL('#a8461a', 2.6));
    sock += ell(x0, yc, 3, h0, '#ff9a64', OL('#a8461a', 2.2));
    sock += stk(`M${x0 + 4} ${f(yt(x0) + 3)}L${x1 - 6} ${f(yt(x1 - 6) + 2)}`, '#ffffff', 2, op(0.5));
    sock += stk(`M${x1 + 3} ${yc - 3}l6 -1M${x1 + 3} ${yc + 3}l6 1`, '#ffffff', 2, op(0.7));
    o += `<g id="sock">${sock}</g>`;
    return o;
  },
  // 1 bent palm (leaning, fronds streaming right)
  () => {
    let o = shadow(34, 6); const tr = '#a98a68', trD = '#655038';
    o += pth('M34 112Q40 76 78 54L84 60Q50 80 44 112Z', tr, OL(trD));
    for (let i = 0; i < 5; i++) { const t = i / 5, x = 40 + t * 38, y = 104 - t * 46; o += stk(`M${f(x - 4)} ${f(y - 2)}l8 3`, trD, 1.4, op(0.7)); }
    const fr = (dy, L, c, curl) => pth(`M82 56Q${82 + L * 0.5} ${56 + dy - 14} ${82 + L} ${56 + dy + curl}Q${82 + L * 0.5} ${56 + dy + 6} 82 56Z`, c, OL('#4f6a32', 2.4)) + stk(`M82 56Q${82 + L * 0.5} ${56 + dy - 6} ${82 + L} ${56 + dy + curl}`, '#4f6a32', 1.2, op(0.8));
    o += fr(-14, 40, '#6e9a48', -2) + fr(10, 40, '#6e9a48', 10) + fr(-2, 44, '#86b05a', 4) + fr(-22, 26, '#86b05a', -8) + fr(20, 28, '#86b05a', 16);
    o += pth('M84 56Q70 44 58 48Q66 54 84 56Z', '#6e9a48', OL('#4f6a32', 2.4));
    o += circ(80, 62, 5, '#7a6040', OL('#45331f', 2)) + circ(88, 63, 4.5, '#86694a', OL('#45331f', 2));
    return o;
  },
  // 2 driftwood pile
  () => {
    let o = shadow(44, 7); const c = '#c2b8a6', cd = '#7d7464';
    const log = (x1, y1, x2, y2, w) => { const a = Math.atan2(y2 - y1, x2 - x1), nx = -Math.sin(a) * w, ny = Math.cos(a) * w; return pth(`M${f(x1 + nx)} ${f(y1 + ny)}L${f(x2 + nx)} ${f(y2 + ny)}Q${f(x2 + nx * 0.2 + Math.cos(a) * w)} ${f(y2)} ${f(x2 - nx)} ${f(y2 - ny)}L${f(x1 - nx)} ${f(y1 - ny)}Z`, c, OL(cd)) + ell(x1, y1, w * 0.45, w, '#d8cfbd', OL(cd, 2) + ` transform="rotate(${f(a * 57.3)} ${f(x1)} ${f(y1)})"`) + stk(`M${f(x1 + Math.cos(a) * 10)} ${f(y1 + Math.sin(a) * 10 - 1)}L${f(x2 - Math.cos(a) * 12)} ${f(y2 - Math.sin(a) * 12 - 1)}`, cd, 1.2, op(0.6)); };
    o += log(20, 104, 104, 98, 7) + log(30, 92, 96, 76, 6) + log(102, 108, 40, 84, 5.5);
    o += stk('M84 78Q90 66 98 64', cd, 3) + stk('M84 78Q90 66 98 64', c, 1.4);
    o += pth(blob(18, 110, 8, 4, 81), '#8a8a86', OL('#5f605e', 1.6));
    return o;
  },
  // 3 kite stuck in a bush
  () => {
    let o = shadow(40, 7);
    o += pth(blob(64, 94, 40, 22, 91, 12, 0.14), '#5f8f46', OL('#355a24'));
    [[44, 86, 12], [70, 80, 14], [88, 92, 10], [56, 100, 10]].forEach(([x, y, r]) => { o += pth(blob(x, y, r, r * 0.8, x + y, 9, 0.12), '#76a856', op(0.9)); });
    // kite (blue + orange)
    o += `<g transform="rotate(-18 72 52)">` + pth('M72 22L92 50L72 84L52 50Z', '#4fa0ff', OL('#1f5aa8')) + pth('M72 22L92 50L72 50Z', '#ff8a3d') + pth('M72 50L52 50L72 84Z', '#ff8a3d') + pth('M72 22L92 50L72 84L52 50Z', 'none', OL('#1f5aa8')) + stk('M72 22L72 84M52 50L92 50', '#1f3e6a', 1.6) + `</g>`;
    o += stk('M60 78Q48 90 56 100Q66 108 58 116', '#ffffff', 2, op(0.9));
    [[52, 88], [57, 102]].forEach(([x, y]) => { o += pth(`M${x} ${y}l-6 -3l0 6Z`, '#ff8a3d', OL('#a8461a', 1.2)) + pth(`M${x} ${y}l6 -3l0 6Z`, '#4fa0ff', OL('#1f5aa8', 1.2)); });
    return o;
  }
];
// ---- SNOW ----
const snowRock = (x, y, rx, ry, seed, P) => pth(blob(x, y, rx, ry, seed, 9, 0.1), P.landHi, OL(P.outline, 2.6)) +
  ell(x - rx * 0.3, y + ry * 0.2, rx * 0.4, ry * 0.25, '#5d616c', op(0.8)) +
  pth(`M${f(x - rx * 0.9)} ${f(y - ry * 0.25)}Q${f(x - rx * 0.6)} ${f(y - ry * 1.15)} ${f(x)} ${f(y - ry * 1.02)}Q${f(x + rx * 0.7)} ${f(y - ry * 1.1)} ${f(x + rx * 0.95)} ${f(y - ry * 0.3)}Q${f(x + rx * 0.5)} ${f(y - ry * 0.05)} ${f(x + rx * 0.2)} ${f(y - ry * 0.35)}Q${f(x - rx * 0.3)} ${f(y)} ${f(x - rx * 0.9)} ${f(y - ry * 0.25)}Z`, P.snow, OL(P.snowO, 1.8));
D.snow = [
  // 0 snowy rock pile
  P => { let o = shadow(42, 7); o += snowRock(40, 98, 24, 15, 1, P) + snowRock(88, 100, 22, 13, 2, P) + snowRock(64, 76, 20, 15, 3, P) + snowRock(100, 80, 10, 8, 4, P); return o; },
  // 1 snowman-ish rock stack (friendly cairn)
  P => {
    let o = shadow(30, 6);
    o += snowRock(64, 98, 26, 15, 11, P) + snowRock(64, 72, 19, 12, 12, P) + snowRock(64, 50, 14, 11, 13, P);
    o += stk('M46 70L30 60M30 60l-2 -6M30 60l-6 1', '#7a5a3c', 2.6) + stk('M82 70L98 58M98 58l1 -6M98 58l6 2', '#7a5a3c', 2.6);
    o += circ(59, 52, 2.2, '#f5f9fc') + circ(69, 52, 2.2, '#f5f9fc') + circ(59.5, 52.4, 1.2, '#22232a') + circ(69.5, 52.4, 1.2, '#22232a');
    o += stk('M59 57Q64 61 69 57', '#f5f9fc', 2) + circ(55, 57, 2.6, '#ff9fb0', op(0.55)) + circ(73, 57, 2.6, '#ff9fb0', op(0.55));
    o += pth('M50 62Q64 68 78 62L80 67Q64 73 48 67Z', '#3f9fb0', OL('#1f5866', 2)) + pth('M72 66l4 14l6 -2l-4 -13Z', '#3f9fb0', OL('#1f5866', 2));
    return o;
  },
  // 2 steam vent
  P => {
    let o = shadow(38, 7);
    o += pth(blob(64, 104, 36, 11, 21, 12, 0.1), P.landHi, OL(P.outline, 2.6));
    o += ell(64, 102, 20, 6, '#4f7f7c', OL(P.outline, 2)) + ell(64, 102, 12, 3.4, '#1f2f30');
    o += pth('M30 100Q36 90 48 94Q42 100 30 100Z', P.snow, OL(P.snowO, 1.6)) + pth('M80 94Q92 88 98 98Q88 100 80 94Z', P.snow, OL(P.snowO, 1.6));
    const puff = (x, y, r, a) => circ(x, y, r, '#ffffff', op(a));
    o += puff(60, 86, 10, 0.75) + puff(70, 80, 9, 0.7) + puff(62, 66, 12, 0.6) + puff(72, 54, 10, 0.5) + puff(64, 40, 12, 0.38) + puff(74, 28, 8, 0.25);
    o += stk('M54 88Q50 78 58 70', '#e6f4f2', 2, op(0.8));
    return o;
  },
  // 3 mountain goat kid peeking over a snowy rock
  P => {
    let o = shadow(40, 7);
    const fur = '#f3f1ec', furD = '#8f8a80';
    // head
    o += pth('M50 52Q48 82 64 86Q80 82 78 52Q64 42 50 52Z', fur, OL(furD));
    o += pth('M50 56Q36 50 34 58Q40 64 50 62Z', fur, OL(furD, 2.4)) + pth('M78 56Q92 50 94 58Q88 64 78 62Z', fur, OL(furD, 2.4));
    o += ell(41, 57, 4, 2, '#f2c3b4');
    o += ell(87, 57, 4, 2, '#f2c3b4');
    o += pth('M55 48Q52 36 58 32Q58 40 60 47Z', '#a89c88', OL('#6d6254', 2)) + pth('M73 48Q76 36 70 32Q70 40 68 47Z', '#a89c88', OL('#6d6254', 2));
    o += eyes(64, 62, 1.2, 13);
    o += ell(64, 76, 7, 5, '#e6e1d8') + ell(64, 74, 3, 2, '#d78f86') + stk('M61 79Q64 81 67 79', '#6d6254', 1.6);
    o += circ(53, 70, 3, '#ffb3b3', op(0.5)) + circ(75, 70, 3, '#ffb3b3', op(0.5));
    // rock in front (hides the neck)
    o += snowRock(64, 100, 44, 16, 31, P);
    o += pth('M40 90Q44 80 52 88Z', fur, OL(furD, 2)) + pth('M88 90Q84 80 76 88Z', fur, OL(furD, 2));
    return o;
  }
];

// =====================================================================================
// PARTICLES
// =====================================================================================
const PARTS = {
  glint: () => svg(32, 32, pth('M16 2Q17.4 14.6 30 16Q17.4 17.4 16 30Q14.6 17.4 2 16Q14.6 14.6 16 2Z', '#fffbe6') + circ(16, 16, 4, '#fff3c2', op(0.9)) + circ(16, 16, 2, '#ffffff')),
  petal: () => svg(32, 32, `<g transform="rotate(-20 16 16)">` + pth('M16 31Q11 25 9 16Q7 7 11 3.5Q13 2 15 3.5Q16.5 2 18 3.5Q20 2 22 4Q25 8 23 16Q21 25 16 31Z', 'url(#pg)', OL('#a8262c', 1.8)) + pth('M16 30Q14.5 25 15.5 20Q17 25 16 30Z', '#8a1a22', op(0.8)) + pth('M12 8Q14 6 15 8Q13 12 12 8Z', '#ffb0a0', op(0.8)) + '</g>', rad('pg', [[0, '#b0202c'], [0.35, '#e8403e'], [1, '#ff7060']], ' cx="0.5" cy="0.95" r="0.95"')),
  drop: () => svg(16, 48, pth('M8 2Q10 26 10.5 38Q10.5 45 8 45Q5.5 45 5.5 38Q6 26 8 2Z', 'url(#dg)') + ell(8, 40, 2.3, 3.6, '#f4fbff', op(0.9)), lin('dg', [[0, '#d8ecff', 0], [0.6, '#d8ecff', 0.6], [1, '#f4fbff', 0.95]])),
  ripple: () => svg(32, 32, circ(16, 16, 13, 'none', ` stroke="#ffffff" stroke-width="2.2"` + op(0.9)) + `<path d="M5 18A11.5 11.5 0 0 0 27 18" fill="none" stroke="#ffffff" stroke-width="1.2" opacity="0.45" stroke-linecap="round"/>`),
  leaf: () => svg(32, 32, pth('M3 25Q8 8 29 5Q24 22 3 25Z', '#4ea64f', OL('#24642c', 1.8)) + stk('M4 24Q14 15 28 6', '#24642c', 1.3) + stk('M10 19l2 -5M15 15l2 -6M20 12l2 -5M10 19l5 1M15 15l5 1M20 12l5 0', '#8fd07a', 1, op(0.7))),
  streak: () => svg(96, 16, stk('M4 9Q30 4 56 8Q76 11 86 6Q92 3 90 8', 'url(#sg)', 3) + stk('M18 13Q40 11 60 13', 'url(#sg)', 1.6, op(0.6)), `<linearGradient id="sg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.35" stop-color="#fff" stop-opacity="0.85"/><stop offset="0.8" stop-color="#fff" stop-opacity="0.9"/><stop offset="1" stop-color="#fff" stop-opacity="0.3"/></linearGradient>`),
  snow: () => { let o = circ(16, 16, 9, 'url(#snw)'); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; o += stk(`M16 16L${f(16 + Math.cos(a) * 11)} ${f(16 + Math.sin(a) * 11)}`, '#ffffff', 2, op(0.9)); } return svg(32, 32, o + circ(16, 16, 3.2, '#ffffff'), rad('snw', [[0, '#ffffff', 0.85], [0.6, '#eef6ff', 0.45], [1, '#eef6ff', 0]])); },
  steam: () => svg(32, 32, circ(14, 20, 9, 'url(#stm)') + circ(19, 13, 8, 'url(#stm)') + circ(13, 8, 5.5, 'url(#stm)') + stk('M12 26Q8 18 15 14Q21 10 16 5', '#ffffff', 1.6, op(0.45)), rad('stm', [[0, '#ffffff', 0.7], [0.6, '#ffffff', 0.35], [1, '#ffffff', 0]])),
  bubble: () => svg(32, 32, circ(16, 16, 11, 'url(#bbl)', ` stroke="#eafcff" stroke-width="1.8"`) + ell(12, 11.5, 3.6, 2.2, '#ffffff', ` transform="rotate(-35 12 11.5)"` + op(0.95)) + circ(21, 21, 1.4, '#ffffff', op(0.7)), rad('bbl', [[0, '#bfefff', 0.08], [0.8, '#bfefff', 0.25], [1, '#e6fbff', 0.55]])),
  splash: () => { let o = pth('M6 26Q8 18 10 24Q12 12 14 22Q16 8 18 22Q20 12 22 24Q24 18 26 26Q16 30 6 26Z', '#e8f8ff', OL('#7cc4dc', 1.6)); [[7, 12, 2], [12, 6, 2.2], [20, 5, 2], [25, 11, 1.8], [16, 3, 1.4]].forEach(([x, y, r]) => { o += circ(x, y, r, '#e8f8ff', OL('#7cc4dc', 1.2)); }); return svg(32, 32, o + stk('M12 24Q16 20 20 24', '#ffffff', 1.4, op(0.9))); },
  sparkle: () => svg(32, 32, pth('M16 1Q17.6 14.4 31 16Q17.6 17.6 16 31Q14.4 17.6 1 16Q14.4 14.4 16 1Z', '#ffffff', OL('#bfefff', 1)) + pth('M16 8Q16.8 15.2 24 16Q16.8 16.8 16 24Q15.2 16.8 8 16Q15.2 15.2 16 8Z', '#e6fbff') + circ(16, 16, 2.4, '#ffffff'))
};

// =====================================================================================
// WRITE
// =====================================================================================
const LEVELS = ['sunny', 'rain', 'wind', 'snow'];
const EDGES = { sunny: edgeSunny, rain: edgeRain, wind: edgeWind, snow: edgeSnow };
const SEEDS = { sunny: 11, rain: 23, wind: 37, snow: 53 };
const bdir = path.join(OUT, 'biomes'), pdir = path.join(OUT, 'particles');
for (const old of ['spring', 'summer', 'autumn', 'winter']) fs.rmSync(path.join(bdir, old), { recursive: true, force: true });
for (const old of ['spawn', 'fish', 'ray', 'kelp', 'jelly', 'sand']) fs.rmSync(path.join(pdir, old + '.svg'), { force: true });
let n = 0;
for (const L of LEVELS) {
  const d = path.join(bdir, L); fs.mkdirSync(d, { recursive: true }); const P = PAL[L];
  fs.writeFileSync(path.join(d, 'ground.svg'), ground(L, P, SEEDS[L])); n++;
  fs.writeFileSync(path.join(d, 'edge.svg'), EDGES[L](P)); n++;
  D[L].forEach((fn, i) => { fs.writeFileSync(path.join(d, `decor_${i}.svg`), svg(128, 128, fn(P))); n++; });
}
fs.mkdirSync(pdir, { recursive: true });
for (const [k, fn] of Object.entries(PARTS)) { fs.writeFileSync(path.join(pdir, k + '.svg'), fn()); n++; }
console.log(`wrote ${n} files into ${OUT}`);
