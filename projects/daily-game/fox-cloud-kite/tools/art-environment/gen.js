// Fen's Kite Kingdom: environment art generator (4 planet skies + cloud banks + props + particles).
// Writes original, hand-written, procedurally-laid-out SVGs (seeded, deterministic). No text, fonts, scripts or external refs.
// Usage: node tools/art-environment/gen.js [assetsDir]
// Contract: docs/DESIGN.md §3, §4.2, §4.3.
//  - ground.svg  512x512 OPAQUE open sky seen from above, seamless in x AND y (every element that crosses an edge is
//    re-emitted at ±512 on the opposite side; band waves use wavelengths 512/k). Calm, low-contrast pastel field with faint
//    mist swirls and tiny specks. No orange/red-orange (Fen) and no saturated ruby/topaz/amethyst/emerald (the gems).
//  - edge.svg    512x72 transparent cloud-bank strip, seamless in x. y=0 = outside, y≈56–70 = puffy lobes facing the
//    play area. Solid from y=0 down to the lobes so 3 rows stacked 52 px apart outward read as one soft wall.
//  - decor_N.svg 128x128 props, base at y≈112. decor_0 = the planet itself, partly behind a cloud puff.
//  - particles   32x32 centred (streak 96x16).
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
const op = a => ` opacity="${Math.round(a * 100) / 100}"`;
const grad = (tag, id, stops, attrs = '') => `<${tag} id="${id}"${attrs}>${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a !== undefined ? ` stop-opacity="${a}"` : ''}/>`).join('')}</${tag}>`;
const rad = (id, stops, attrs = '') => grad('radialGradient', id, stops, attrs);
const lin = (id, stops, x1 = 0, y1 = 0, x2 = 0, y2 = 1) => grad('linearGradient', id, stops, ` x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"`);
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
const pwave = (seed, amps, P = T) => { const r = rng(seed); const ph = amps.map(() => r() * 6.283); return x => amps.reduce((s, [a, k], i) => s + a * Math.sin(x / P * k * 6.283 + ph[i]), 0); };
// emit fn(X,Y) at every periodic copy of (x,y) that can touch the W×H tile (rr = bounding radius)
function wrap(x, y, rr, fn, W = T, H = T, wrapY = true) {
  let o = '';
  for (const dx of [-W, 0, W]) for (const dy of (wrapY ? [-H, 0, H] : [0])) {
    const X = x + dx, Y = y + dy;
    if (X + rr < 0 || X - rr > W || Y + rr < 0 || Y - rr > H) continue;
    o += fn(X, Y);
  }
  return o;
}
// emit fn(dy) for the y-periodic copies of a full-width band centred at y (rr = half height bound)
const wrapY = (y, rr, fn) => [-T, 0, T].filter(dy => y + dy + rr >= 0 && y + dy - rr <= T).map(fn).join('');
function scatter(seed, n, minD, W = T, H = T, wrapY = true) {
  const r = rng(seed); const pts = []; let tries = 0;
  const wd = (a, b) => { let dx = Math.abs(a[0] - b[0]), dy = Math.abs(a[1] - b[1]); dx = Math.min(dx, W - dx); if (wrapY) dy = Math.min(dy, H - dy); return Math.hypot(dx, dy); };
  while (pts.length < n && tries++ < n * 200) {
    const p = [r() * W, r() * H];
    if (pts.every(q => wd(p, q) >= minD)) pts.push(p);
  }
  return pts;
}
// closed band between two periodic curves y=top(x), y=bot(x) over x = 0..512
function bandPath(top, bot, step = 8, x0 = 0, x1 = T) {
  let d = `M${x0} ${f(top(x0))}`;
  for (let x = x0 + step; x <= x1; x += step) d += `L${x} ${f(top(x))}`;
  for (let x = x1; x >= x0; x -= step) d += `L${x} ${f(bot(x))}`;
  return d + 'Z';
}
// 4-point twinkle star path
const star4 = (x, y, R, r = R * 0.22) => `M${f(x)} ${f(y - R)}Q${f(x + r)} ${f(y - r)} ${f(x + R)} ${f(y)}Q${f(x + r)} ${f(y + r)} ${f(x)} ${f(y + R)}Q${f(x - r)} ${f(y + r)} ${f(x - R)} ${f(y)}Q${f(x - r)} ${f(y - r)} ${f(x)} ${f(y - R)}Z`;
// 5-point star path (rounded a bit by the stroke join)
const star5 = (x, y, R, k = 0.48, rot = 0) => { let d = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + rot + i * Math.PI / 5, rr = i % 2 ? R * k : R; d += (i ? 'L' : 'M') + f(x + Math.cos(a) * rr) + ' ' + f(y + Math.sin(a) * rr); } return d + 'Z'; };
// a mist curl: a gentle wave that ends in a spiral (the "swirl" of a soft cloud wisp seen from above)
function curlPath(x, y, L, a, R, sg) {
  const dx = Math.cos(a), dy = Math.sin(a), nx = -dy * sg, ny = dx * sg; const pts = [];
  for (let i = 0; i <= 8; i++) { const t = i / 8, w = Math.sin(t * Math.PI) * L * 0.09; pts.push([x + dx * L * t - nx * w, y + dy * L * t - ny * w]); }
  const ex = x + dx * L, ey = y + dy * L, cx = ex + nx * R, cy = ey + ny * R; const a0 = Math.atan2(ey - cy, ex - cx);
  for (let i = 1; i <= 14; i++) { const u = i / 14, ang = a0 + sg * u * Math.PI * 1.45, rr = R * (1 - 0.62 * u); pts.push([cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr]); }
  return smooth(pts, false);
}

// =====================================================================================
// PALETTES (per planet)
// =====================================================================================
const PAL = {
  moon: {    // lilac-blue evening sky, silver-white/lilac clouds
    base: '#9fa8e8', light: '#b2b9f0', deep: '#8f98dc', mist: '#ffffff', speck: '#fbf6e2', mistA: 0.2,
    cl: { out: '#8a87c2', shade: '#c7c6ec', mid: '#e3e2f8', light: '#f6f5ff', hi: '#ffffff', shadow: '#5258a8' },
  },
  mars: {    // warm peach-pink sunset sky, coral-cream clouds
    base: '#f3a99a', light: '#f8bcae', deep: '#e7998d', mist: '#fff6f0', speck: '#fff6dc', mistA: 0.22,
    cl: { out: '#c27b6f', shade: '#f2c3b4', mid: '#fcdccf', light: '#fff1e9', hi: '#ffffff', shadow: '#a0504c' },
  },
  saturn: {  // soft gold sky with faint ring bands, cream-gold clouds
    base: '#efcf8a', light: '#f5dca5', deep: '#e3be76', mist: '#fffaf0', speck: '#fffbea', mistA: 0.22, bandL: '#f8e3b2', bandD: '#ddb66c',
    cl: { out: '#b2914f', shade: '#efdcab', mid: '#faecc9', light: '#fff9e8', hi: '#ffffff', shadow: '#8c6a2a' },
  },
  neptune: { // deep teal night sky with faint aurora, pale blue clouds
    base: '#2f7f9a', light: '#3a8ca6', deep: '#26718b', mist: '#c4ecf4', speck: '#eafcff', mistA: 0.13, auroraG: '#72e6b6', auroraV: '#a996f2',
    cl: { out: '#5b8db5', shade: '#aacfe9', mid: '#cfe5f6', light: '#eaf6ff', hi: '#ffffff', shadow: '#0b3346' },
  }
};

// =====================================================================================
// GROUND: open sky seen from above, tileable in x and y
// =====================================================================================
function ground(name, P, seed) {
  const r = rng(seed); let body = `<rect width="512" height="512" fill="${P.base}"/>`;
  let defs = rad('gl', [[0, P.light, 0.85], [0.6, P.light, 0.4], [1, P.light, 0]]) + rad('gd', [[0, P.deep, 0.75], [0.6, P.deep, 0.35], [1, P.deep, 0]]) +
    rad('gm', [[0, P.mist, 0.5], [0.55, P.mist, 0.22], [1, P.mist, 0]]);
  // big soft light/dark patches (very low contrast)
  scatter(seed + 1, 8, 140).forEach(([x, y], i) => {
    const rx = 90 + r() * 70, ry = 70 + r() * 50, g = i % 2 ? 'gd' : 'gl';
    body += wrap(x, y, Math.max(rx, ry), (X, Y) => ell(X, Y, rx, ry, `url(#${g})`));
  });
  // Saturn: faint ring-band stripes (periodic wavy bands, slightly tilted by a 1-cycle wave so they tile)
  if (name === 'saturn') {
    const tilt = pwave(seed + 20, [[10, 1], [3, 2]]);
    [[30, 40, P.bandL, 0.4], [118, 12, P.bandD, 0.26], [212, 30, P.bandL, 0.34], [330, 46, P.bandL, 0.3], [420, 10, P.bandD, 0.22]].forEach(([y0, h, c, a], k) => {
      const w = pwave(seed + 30 + k, [[3, 2], [1.5, 5]]);
      const top = x => y0 + tilt(x) + w(x), bot = x => y0 + h + tilt(x) + w(x) * 0.6;
      body += wrapY(y0 + h / 2, h / 2 + 20, dy => pth(bandPath(x => top(x) + dy, x => bot(x) + dy), c, op(a)));
      // thin bright line inside the band
      if (c === P.bandL) body += wrapY(y0 + h / 2, h / 2 + 20, dy => stk(linePathY(x => top(x) + h * 0.45 + dy), '#fff6dc', 1.2, op(0.25)));
    });
  }
  // Neptune: faint aurora ribbons (green + violet), periodic
  if (name === 'neptune') {
    defs += lin('ag', [[0, P.auroraG, 0], [0.5, P.auroraG, 0.55], [1, P.auroraG, 0]]) + lin('av', [[0, P.auroraV, 0], [0.5, P.auroraV, 0.5], [1, P.auroraV, 0]]);
    [[90, 'ag', 0.32, 30], [250, 'av', 0.26, 26], [400, 'ag', 0.22, 22]].forEach(([y0, g, a, h], k) => {
      const w = pwave(seed + 40 + k, [[34, 1], [14, 2], [6, 3]]), hh = pwave(seed + 50 + k, [[h * 0.4, 2], [h * 0.2, 3]]);
      for (const [kk, aa] of [[1.9, 0.35], [1.25, 0.5], [0.6, 0.7]]) body += wrapY(y0, 90, dy => pth(bandPath(x => y0 + dy + w(x) - (h + hh(x)) * kk / 2, x => y0 + dy + w(x) + (h + hh(x)) * kk / 2), `url(#${g})`, op(a * aa)));
    });
  }
  // soft mist puffs
  scatter(seed + 2, 6, 170).forEach(([x, y]) => {
    const rx = 60 + r() * 40, ry = 30 + r() * 18;
    body += wrap(x, y, rx, (X, Y) => ell(X, Y, rx, ry, 'url(#gm)', op(P.mistA * 2.2)));
  });
  // mist swirls: thin soft curls, a wider faint stroke + a thinner brighter one
  scatter(seed + 3, 8, 160).forEach(([x, y], i) => {
    const L = 60 + r() * 60, a = (r() - 0.5) * 0.9 + (i % 2 ? Math.PI : 0), R = 12 + r() * 9, sg = r() < 0.5 ? 1 : -1;
    body += wrap(x, y, L + R * 2 + 10, (X, Y) => { const d = curlPath(X, Y, L, a, R, sg); return stk(d, P.mist, 9, op(P.mistA * 0.7)) + stk(d, P.mist, 3, op(P.mistA * 1.3)); });
  });
  // short soft mist dashes between the curls
  scatter(seed + 4, 14, 90).forEach(([x, y]) => {
    const L = 20 + r() * 26, bend = (r() - 0.5) * 8;
    body += wrap(x, y, L, (X, Y) => stk(`M${f(X - L / 2)} ${f(Y)}Q${f(X)} ${f(Y + bend)} ${f(X + L / 2)} ${f(Y)}`, P.mist, 3, op(P.mistA * 1.1)));
  });
  // tiny faint specks and a few little twinkles
  scatter(seed + 5, name === 'neptune' ? 34 : 22, 48).forEach(([x, y], i) => {
    const s = 1 + r() * 1.3, a = (name === 'neptune' ? 0.55 : 0.5) + r() * 0.25;
    body += wrap(x, y, 8, (X, Y) => (i % 6 === 0 ? pth(star4(X, Y, 4.5 + s), P.speck, op(a)) : circ(X, Y, s, P.speck, op(a))));
  });
  return svg(512, 512, body, defs);
}
const linePathY = (fn, step = 8) => { let d = `M0 ${f(fn(0))}`; for (let x = step; x <= T; x += step) d += `L${x} ${f(fn(x))}`; return d; };

// =====================================================================================
// EDGE: cloud-bank strip 512x72, tileable in x; y 0 = outside, the puffy lobes at the bottom face the play area
// =====================================================================================
function edge(name, P, seed) {
  const C = P.cl, r = rng(seed); let o = '';
  const W72 = (x, rr, fn) => wrap(x, 0, rr, X => fn(X), T, 72, false);
  // periodic lobe layout along the play-facing side (lobes 16..21 px radius, centred y≈49..52)
  const n = 22, lobes = [];
  for (let i = 0; i < n; i++) lobes.push([(i + 0.5 + (r() - 0.5) * 0.35) * T / n, 49 + (r() - 0.5) * 5, 15.5 + r() * 5.5]);
  // back puffs (the outside of the bank, partly covered by the next row when stacked)
  const backs = []; const nb = 11;
  for (let i = 0; i < nb; i++) backs.push([(i + r() * 0.6) * T / nb, 22 + (r() - 0.5) * 10, 22 + r() * 8]);
  const each = (arr, fn) => arr.map(([x, y, rr]) => W72(x, rr + 4, X => fn(X, y, rr))).join('');
  // soft shadow cast on the sky just under the lobes
  o += each(lobes, (X, y, rr) => ell(X + 2, y + 7, rr * 1.05, rr * 0.8, C.shadow, op(0.1)));
  // solid body (so stacked rows read as one wall)
  o += `<rect x="0" y="0" width="512" height="44" fill="${C.mid}"/>`;
  // back puffs: outline-ish shade ring, then body, then a light cap toward the outside
  o += each(backs, (X, y, rr) => circ(X, y, rr + 1.5, C.shade));
  o += each(backs, (X, y, rr) => circ(X, y + 1, rr, C.mid));
  o += each(backs, (X, y, rr) => circ(X - rr * 0.12, y - rr * 0.18, rr * 0.7, C.light, op(0.85)));
  // front lobes: a soft union outline, shade, body offset up (leaves a shade crescent facing the play area), highlight
  o += each(lobes, (X, y, rr) => circ(X, y, rr + 2.2, C.out, op(0.55)));
  o += each(lobes, (X, y, rr) => circ(X, y, rr, C.shade));
  o += each(lobes, (X, y, rr) => circ(X, y - rr * 0.16, rr * 0.86, C.mid));
  o += each(lobes, (X, y, rr) => circ(X - rr * 0.1, y - rr * 0.3, rr * 0.62, C.light));
  o += each(lobes, (X, y, rr) => ell(X - rr * 0.28, y - rr * 0.42, rr * 0.3, rr * 0.17, C.hi, op(0.9)));
  // light rim just inside the lower edge of each lobe (catches light from the open sky)
  o += each(lobes, (X, y, rr) => stk(`M${f(X - rr * 0.62)} ${f(y + rr * 0.56)}Q${f(X)} ${f(y + rr * 0.98)} ${f(X + rr * 0.62)} ${f(y + rr * 0.56)}`, C.hi, 1.6, op(0.55)));
  // a few faint sparkles in the cloud body
  scatter(seed + 7, 7, 60, T, 30, false).forEach(([x, y]) => { o += W72(x, 6, X => pth(star4(X, 8 + y, 3.2), C.hi, op(0.8))); });
  return svg(512, 72, o);
}

// =====================================================================================
// DECOR: 128x128 props, base at y≈112
// =====================================================================================
// a small cloud puff that props sit on (bottom ≈ 114)
function puffBase(C, cx = 64, w = 1, y = 103) {
  const p = [[-30, 4, 12], [-15, -2, 15], [3, -4, 16], [20, -1, 14], [33, 4, 10]].map(([dx, dy, rr]) => [cx + dx * w, y + dy, rr * Math.min(1.15, w)]);
  let o = ell(cx, 113, 40 * w, 4.5, C.shadow, op(0.16));
  o += p.map(([x, yy, rr]) => circ(x, yy, rr + 2, C.out, op(0.7))).join('');
  o += p.map(([x, yy, rr]) => circ(x, yy, rr, C.shade)).join('');
  o += p.map(([x, yy, rr]) => circ(x - rr * 0.08, yy - rr * 0.16, rr * 0.84, C.mid)).join('');
  o += p.map(([x, yy, rr]) => circ(x - rr * 0.18, yy - rr * 0.3, rr * 0.5, C.light)).join('');
  o += p.slice(1, 3).map(([x, yy, rr]) => ell(x - rr * 0.32, yy - rr * 0.48, rr * 0.28, rr * 0.15, C.hi, op(0.9))).join('');
  return o;
}
const sleepyFace = (x, y, s, ink, cheek) =>
  stk(`M${f(x - 13 * s)} ${f(y)}q${f(5 * s)} ${f(4.5 * s)} ${f(10 * s)} 0M${f(x + 3 * s)} ${f(y)}q${f(5 * s)} ${f(4.5 * s)} ${f(10 * s)} 0`, ink, 2.6 * s) +
  ell(x - 13 * s, y + 7 * s, 4.6 * s, 2.8 * s, cheek, op(0.6)) + ell(x + 13 * s, y + 7 * s, 4.6 * s, 2.8 * s, cheek, op(0.6)) +
  stk(`M${f(x - 4.5 * s)} ${f(y + 8 * s)}q${f(4.5 * s)} ${f(4.5 * s)} ${f(9 * s)} 0`, ink, 2.4 * s);

// ---- planets (decor_0) ----
function planetMoon(P) {
  const C = P.cl, ink = '#6e6a5c'; let o = '';
  o += circ(64, 58, 43, '#fffbe8', op(0.25)) + circ(64, 58, 40, '#e9e3d0', OL('#948d78', 3));
  o += pth('M64 18a40 40 0 0 1 0 80a52 52 0 0 0 0 -80Z', '#d2cab3', op(0.7));        // soft shading on the right
  o += ell(50, 36, 13, 8, '#fffdf2', op(0.8));
  [[40, 48, 7], [84, 40, 5], [86, 72, 8], [46, 80, 5], [70, 30, 3.5]].forEach(([x, y, rr]) => { o += circ(x, y, rr, '#d0c8b0', OL('#a59d86', 1.8)) + ell(x + rr * 0.2, y + rr * 0.25, rr * 0.6, rr * 0.45, '#c2b9a0'); });
  o += sleepyFace(64, 60, 1, ink, '#f2a2a6');
  return o + puffBase(C, 64, 1.12, 104);
}
function planetMars(P) {
  const C = P.cl, ink = '#6b2a1c'; let o = '';
  o += circ(64, 58, 43, '#ffd2b8', op(0.25)) + circ(64, 58, 40, '#d9663f', OL('#8a3420', 3));
  o += pth('M64 18a40 40 0 0 1 0 80a52 52 0 0 0 0 -80Z', '#b6553a', op(0.75));
  o += pth('M36 44Q50 36 60 46Q70 52 84 46Q92 50 90 56Q78 60 66 56Q52 52 38 56Z', '#b85536', op(0.6));
  o += pth('M44 82Q58 76 74 82Q66 88 52 88Z', '#b85536', op(0.55));
  o += pth('M44 25Q64 13 84 25Q76 32 64 30Q52 32 44 25Z', '#fff6f2', OL('#c9a49a', 1.8));   // polar cap
  o += ell(48, 40, 9, 5, '#ef9a76', op(0.8));
  o += sleepyFace(64, 60, 1, ink, '#ffb0a0');
  return o + puffBase(C, 64, 1.12, 104);
}
function planetSaturn(P) {
  const C = P.cl, ink = '#6e4a14'; let o = '';
  const ring = (front) => `<g transform="rotate(-14 64 60)">` + (front
    ? stk('M8 60A56 15 0 0 0 120 60', '#a88444', 10) + stk('M8 60A56 15 0 0 0 120 60', '#f3dfa8', 7) + stk('M10 60A54 13 0 0 0 118 60', '#d8b268', 2)
    : stk('M8 60A56 15 0 0 1 120 60', '#a88444', 10) + stk('M8 60A56 15 0 0 1 120 60', '#e8cf92', 7) + stk('M10 60A54 13 0 0 1 118 60', '#c9a35a', 2)) + '</g>';
  o += ring(false);
  o += circ(64, 60, 31, '#e9b65a', OL('#9c7330', 3));
  o += pth('M64 29a31 31 0 0 1 0 62a40 40 0 0 0 0 -62Z', '#d49e44', op(0.75));
  o += stk('M36 48Q64 44 92 48', '#f7d98e', 4, op(0.8)) + stk('M34 72Q64 76 94 72', '#cf9a40', 4, op(0.6));
  o += ell(52, 40, 9, 5, '#fff0c4', op(0.8));
  o += sleepyFace(64, 58, 0.85, ink, '#f5a088');
  o += ring(true);
  return o + puffBase(C, 64, 1.12, 104);
}
function planetNeptune(P) {
  const C = P.cl, ink = '#173a6e'; let o = '';
  o += circ(64, 58, 44, '#9fd8ff', op(0.22)) + circ(64, 58, 40, '#4f86e0', OL('#24478f', 3));
  o += pth('M64 18a40 40 0 0 1 0 80a52 52 0 0 0 0 -80Z', '#3f6fc8', op(0.75));
  o += stk('M30 42Q48 36 64 42Q80 48 98 40', '#7fb0f2', 4.5, op(0.8)) + stk('M28 76Q46 82 64 76Q82 70 100 78', '#3c66bf', 4.5, op(0.8));
  o += pth(curlPath(76, 84, 10, 0, 4, -1), 'none', ` stroke="#9cc6ff" stroke-width="2.4" stroke-linecap="round"` + op(0.8));
  o += ell(50, 34, 10, 5.5, '#c8e2ff', op(0.75));
  o += sleepyFace(64, 58, 1, ink, '#ff9fc0');
  return o + puffBase(C, 64, 1.12, 104);
}

// ---- kingdom props ----
function turret(P, T) {   // T: {wall, wallD, roof, roofD, flag, win}
  const C = P.cl; let o = '';
  o += pth('M46 104V56Q46 52 50 52H78Q82 52 82 56V104Z', T.wall, OL(T.wallD));
  o += pth('M70 54H80V102H70Z', T.wallD, op(0.25));                                                  // side shade
  [[62, 1], [74, 0], [54, 0], [66, 1]].forEach(([y, k], i) => { o += stk(`M${48 + (i % 2) * 8} ${y + 10}h10`, T.wallD, 1.6, op(0.45)); });
  o += pth('M58 98V82Q64 74 70 82V98Z', T.win, OL(T.wallD, 2.4));                                    // door
  o += pth('M60 64Q64 58 68 64V72H60Z', T.glow, OL(T.wallD, 2));                                     // window
  o += pth('M40 56L64 18L88 56Q64 62 40 56Z', T.roof, OL(T.roofD));                                  // cone roof
  o += pth('M64 18L88 56Q78 59 70 59Z', T.roofD, op(0.3));
  o += stk('M50 50Q58 40 62 28', '#ffffff', 2.4, op(0.45));
  o += stk('M64 19V5', T.roofD, 2.4);                                                                // pennant pole
  o += pth('M65 5Q76 6 86 9Q76 12 65 14Z', T.flag, OL(T.flagD, 2));
  o += circ(64, 5, 2.4, '#ffe08a', OL(T.roofD, 1.2));
  return o + puffBase(C, 64, 1, 104);
}
function lantern(P, L) {
  const C = P.cl; let o = '';
  o += circ(84, 58, 24, L.glow, op(0.22)) + circ(84, 58, 15, L.glow, op(0.3));
  o += stk('M46 104V24Q46 16 54 16H78Q84 16 84 22V30', L.post, 6) + stk('M46 104V24Q46 16 54 16H78Q84 16 84 22V30', L.postL, 2.2, op(0.7));
  o += pth('M74 38H94L90 32H78Z', L.cap, OL(L.capD, 2.2));                                           // lantern top
  o += pth('M76 38H92Q96 56 90 74H78Q72 56 76 38Z', L.glass, OL(L.capD, 2.6));                       // glowing body
  o += ell(84, 56, 5.5, 10, '#fffbe0', op(0.85)) + ell(84, 58, 2.6, 4.2, '#ffffff');
  o += stk('M78 38V74M90 38V74', L.capD, 1.4, op(0.5));
  o += pth('M77 74H91L88 79H80Z', L.cap, OL(L.capD, 2.2));
  o += circ(84, 30, 2.4, L.cap, OL(L.capD, 1.4));
  return o + puffBase(C, 56, 0.95, 104);
}
function mailbox(P, M) {
  const C = P.cl; let o = '';
  o += pth('M60 104V66H68V104Z', M.post, OL(M.postD, 2.6));
  o += pth('M36 70V48Q36 34 50 34H78Q92 34 92 48V70Z', M.box, OL(M.boxD));
  o += pth('M78 34Q92 34 92 48V70H80Z', M.boxD, op(0.22));
  o += ell(46, 42, 6, 3.5, '#ffffff', op(0.5));
  o += pth(star5(58, 52, 10, 0.5), M.star, OL(M.starD, 2.2));                                        // star on the side
  o += stk('M86 50V24', M.postD, 3) + pth('M87 24H102V34H87Z', M.flag, OL(M.flagD, 2));             // little flag, up
  o += stk('M36 60H40', M.boxD, 2.4);
  return o + puffBase(C, 64, 0.95, 104);
}
function kitePost(P, K) {
  const C = P.cl; let o = '';
  o += pth('M38 104V60H46V104Z', K.post, OL(K.postD, 2.6)) + pth('M36 60H48V54H36Z', K.postD, OL(K.postD, 2));
  o += stk('M44 60Q62 54 76 40', '#ffffff', 1.6, op(0.9));                                          // string
  o += pth('M86 10L104 32L86 58L70 32Z', K.kite, OL(K.kiteD));
  o += pth('M86 10L104 32L86 32Z', K.kite2) + pth('M86 32L70 32L86 58Z', K.kite2);
  o += pth('M86 10L104 32L86 58L70 32Z', 'none', OL(K.kiteD));
  o += stk('M86 12V56M72 32H102', K.kiteD, 1.6, op(0.6));
  o += stk('M86 58Q80 68 88 76Q96 84 90 94', K.kiteD, 1.6);                                         // tail + bows
  [[83, 67, -20], [91, 81, 20], [89, 93, -10]].forEach(([x, y, a]) => { o += `<g transform="rotate(${a} ${x} ${y})">` + pth(`M${x} ${y}l-6 -4v8Z M${x} ${y}l6 -4v8Z`, K.bow, OL(K.kiteD, 1.4)) + '</g>'; });
  return o + puffBase(C, 52, 0.9, 104);
}
function balloon(P, B) {
  const C = P.cl; let o = '<g transform="translate(0 -6)">';
  o += stk('M50 62L56 84M78 62L72 84', B.rope, 1.8);
  o += pth('M64 6Q96 6 96 36Q96 54 78 64H50Q32 54 32 36Q32 6 64 6Z', B.a, OL(B.d));
  o += pth('M64 6Q76 8 76 36Q76 54 70 64H58Q52 54 52 36Q52 8 64 6Z', B.b, OL(B.d, 2));
  o += pth('M78 64Q96 54 96 36Q96 20 86 12Q90 30 82 50Q78 58 72 64Z', B.d, op(0.2));
  o += ell(44, 24, 5, 9, '#ffffff', op(0.45));
  o += pth('M50 64H78V68H50Z', B.b, OL(B.d, 2));
  o += pth('M54 84H74L72 96H56Z', B.basket, OL(B.basketD, 2.6)) + stk('M55 89H73', B.basketD, 1.4, op(0.6)) + '</g>';
  return o + puffBase(C, 64, 0.85, 108);
}
function bridge(P, R) {
  const C = P.cl; let o = '';
  const bands = R.bands; const w = 7;
  bands.forEach((c, i) => {
    const rr = 54 - i * w;
    o += stk(`M${f(64 - rr + 6)} 104A${rr} ${rr} 0 0 1 ${f(64 + rr * 0.55)} ${f(104 - rr * 0.835)}`, R.out, w + 2.6);
  });
  bands.forEach((c, i) => {
    const rr = 54 - i * w;
    o += stk(`M${f(64 - rr + 6)} 104A${rr} ${rr} 0 0 1 ${f(64 + rr * 0.55)} ${f(104 - rr * 0.835)}`, c, w);
  });
  o += stk('M20 92A46 46 0 0 1 52 54', '#ffffff', 2.4, op(0.5));
  // a cloud puff hiding the end of the stub (top right)
  const p = [[90, 52, 13], [102, 48, 11], [96, 40, 11], [108, 56, 8]];
  o += p.map(([x, y, rr]) => circ(x, y, rr + 2, C.out, op(0.7))).join('') + p.map(([x, y, rr]) => circ(x, y, rr, C.shade)).join('') +
    p.map(([x, y, rr]) => circ(x - 1, y - 2, rr * 0.82, C.mid)).join('') + p.map(([x, y, rr]) => circ(x - 2, y - 4, rr * 0.45, C.light)).join('');
  return o + puffBase(C, 34, 0.75, 104);
}

const D = {
  moon: [
    planetMoon,
    P => turret(P, { wall: '#dcd9f4', wallD: '#6f6aa6', roof: '#8d7fd8', roofD: '#4e4497', flag: '#ffd36e', flagD: '#a8801a', win: '#7067ad', glow: '#fff1a8' }),
    P => mailbox(P, { box: '#7f92e6', boxD: '#3e4c9a', post: '#c9c3ea', postD: '#6a64a2', star: '#ffe48a', starD: '#b08a1e', flag: '#f7f3ff', flagD: '#6a64a2' }),
    P => kitePost(P, { post: '#c9c3ea', postD: '#6a64a2', kite: '#7fd6e0', kite2: '#b6ecf0', kiteD: '#2f7d8a', bow: '#f7f3ff' }),
  ],
  mars: [
    planetMars,
    P => balloon(P, { a: '#f6e7da', b: '#f08f78', d: '#9c4a3c', rope: '#9c4a3c', basket: '#c9925e', basketD: '#7a4e2a' }),
    P => turret(P, { wall: '#fde8dc', wallD: '#a65a48', roof: '#e0786a', roofD: '#8f3c32', flag: '#ffffff', flagD: '#a65a48', win: '#b06454', glow: '#fff1c4' }),
    P => mailbox(P, { box: '#e98a7a', boxD: '#93453a', post: '#f3d2c4', postD: '#a0675a', star: '#fff2c8', starD: '#b48a4a', flag: '#ffffff', flagD: '#a0675a' }),
  ],
  saturn: [
    planetSaturn,
    P => bridge(P, { out: '#a88a58', bands: ['#f4a7b4', '#f8cf8e', '#bfe3a8', '#a8d4f0', '#c9b6f0'] }),
    P => turret(P, { wall: '#fff4dc', wallD: '#a88446', roof: '#d9a24c', roofD: '#8a6020', flag: '#8fd0e8', flagD: '#3c7d96', win: '#b2884a', glow: '#fff8d0' }),
    P => lantern(P, { post: '#8a6a3a', postL: '#c9a66a', cap: '#c08a3a', capD: '#6e4a16', glass: '#ffe9a8', glow: '#fff3b8' }),
  ],
  neptune: [
    planetNeptune,
    P => turret(P, { wall: '#dceefa', wallD: '#3f6f96', roof: '#5aa6c8', roofD: '#24577a', flag: '#ffe48a', flagD: '#a8801a', win: '#4a7aa4', glow: '#fff1a8' }),
    P => balloon(P, { a: '#e8f6ff', b: '#7fc8e8', d: '#2f5f84', rope: '#cfe6f6', basket: '#d4a56e', basketD: '#7a5428' }),
    P => lantern(P, { post: '#c6dff0', postL: '#ffffff', cap: '#7aa8cc', capD: '#2b5476', glass: '#fff0a6', glow: '#fff6c0' }),
  ]
};

// =====================================================================================
// PARTICLES (32x32 centred; streak 96x16)
// =====================================================================================
const PARTS = {
  glint: () => svg(32, 32, circ(16, 16, 9, 'url(#gg)') + pth(star4(16, 16, 14, 2.2), '#fff6d2') + pth(star4(16, 16, 7, 1.4), '#ffffff', ` transform="rotate(45 16 16)"` + op(0.8)) + circ(16, 16, 2.4, '#ffffff'),
    rad('gg', [[0, '#fff3c0', 0.8], [1, '#fff3c0', 0]])),
  wisp: () => svg(32, 32, ell(16, 21, 12, 4, '#8a8fc8', op(0.12)) +
    circ(10, 18, 6, '#e9ebf8') + circ(16, 14, 8, '#e9ebf8') + circ(22, 17, 6, '#e9ebf8') + pth('M5 19Q5 23 10 23H22Q27 23 27 19Z', '#e9ebf8') +
    circ(10, 17, 5, '#ffffff') + circ(16, 13, 7, '#ffffff') + circ(22, 16, 5, '#ffffff') + pth('M6 18Q6 21.5 10 21.5H22Q26 21.5 26 18Z', '#ffffff') + ell(13.5, 10.5, 2.6, 1.5, '#f4f6ff')),
  dust: () => svg(32, 32, circ(16, 16, 11, 'url(#dg)') + circ(16, 16, 4.6, '#ffc09a') + circ(14.6, 14.6, 1.6, '#fff0e4', op(0.9)),
    rad('dg', [[0, '#ffa98a', 0.85], [0.55, '#ff9f8a', 0.45], [1, '#ff9f8a', 0]])),
  seed: () => { let o = ''; const cx = 16, cy = 12;
    for (let i = 0; i < 11; i++) { const a = -Math.PI + 0.15 + i * (Math.PI - 0.3) / 10 + 0.0, ex = cx + Math.cos(a) * 11, ey = cy + Math.sin(a) * 9; o += stk(`M${cx} ${cy + 2}L${f(ex)} ${f(ey)}`, '#ffffff', 0.9, op(0.9)) + circ(ex, ey, 1.4, '#ffffff'); }
    o += stk(`M${cx} ${cy + 2}V25`, '#e8dcc4', 1.2) + ell(cx, 27, 1.8, 3, '#c49a64', OL('#8a6436', 1));
    return svg(32, 32, circ(cx, cy, 10, '#ffffff', op(0.18)) + o); },
  ringbit: () => svg(32, 32, pth('M9 10L18 5L27 11L25 22L15 27L6 20Z', '#e8eef8', OL('#7d8fae', 1.6)) +
    pth('M9 10L18 5L18 15Z', '#ffffff') + pth('M18 5L27 11L18 15Z', '#f6e6b8') + pth('M27 11L25 22L18 15Z', '#c9d6ea') + pth('M25 22L15 27L18 15Z', '#b4c4de') + pth('M15 27L6 20L18 15Z', '#d8e2f2') + pth('M6 20L9 10L18 15Z', '#f2e4c0') +
    pth('M9 10L18 5L27 11L25 22L15 27L6 20Z', 'none', OL('#7d8fae', 1.6)) + circ(12, 10, 1.3, '#ffffff')),
  snow: () => { let o = circ(16, 16, 10, 'url(#sn)');
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 - Math.PI / 2, c = Math.cos(a), s = Math.sin(a), px = (t, d) => [16 + c * t - s * d, 16 + s * t + c * d];
      const arm = `M16 16L${f(px(12, 0)[0])} ${f(px(12, 0)[1])}M${f(px(7, 0)[0])} ${f(px(7, 0)[1])}L${f(px(10, 3.4)[0])} ${f(px(10, 3.4)[1])}M${f(px(7, 0)[0])} ${f(px(7, 0)[1])}L${f(px(10, -3.4)[0])} ${f(px(10, -3.4)[1])}`;
      o += stk(arm, '#8fb8d8', 3.4, op(0.55)); }
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 - Math.PI / 2, c = Math.cos(a), s = Math.sin(a), px = (t, d) => [16 + c * t - s * d, 16 + s * t + c * d];
      const arm = `M16 16L${f(px(12, 0)[0])} ${f(px(12, 0)[1])}M${f(px(7, 0)[0])} ${f(px(7, 0)[1])}L${f(px(10, 3.4)[0])} ${f(px(10, 3.4)[1])}M${f(px(7, 0)[0])} ${f(px(7, 0)[1])}L${f(px(10, -3.4)[0])} ${f(px(10, -3.4)[1])}`;
      o += stk(arm, '#f2f9ff', 1.8); }
    return svg(32, 32, o + circ(16, 16, 2.6, '#ffffff', OL('#a8cbe6', 1)), rad('sn', [[0, '#e8f4ff', 0.6], [1, '#e8f4ff', 0]])); },
  streak: () => svg(96, 16, pth('M2 8.5Q26 4.4 52 5.2Q78 6.2 94 8Q78 10.8 52 11.4Q26 11.8 2 8.5Z', 'url(#sg)') + pth('M20 8.4Q48 7.2 76 8Q48 9.4 20 8.4Z', '#ffffff', op(0.7)),
    lin('sg', [[0, '#ffffff', 0], [0.3, '#ffffff', 0.8], [0.75, '#ffffff', 0.85], [1, '#ffffff', 0]], 0, 0, 1, 0)),
  ripple: () => svg(32, 32, `<path d="M26.4 10A12 12 0 1 1 9 6.3" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity="0.92"/>` +
    `<path d="M22 22.5A8.5 8.5 0 0 1 8.6 12" fill="none" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round" opacity="0.45"/>`),
  sparkle: () => svg(32, 32, pth(star4(16, 16, 15, 2.8), '#ffd54a', OL('#c98d10', 1.2)) + pth(star4(16, 16, 8, 1.6), '#fff6c8') + circ(16, 16, 2.4, '#ffffff'))
};

// =====================================================================================
// WRITE
// =====================================================================================
const LEVELS = ['moon', 'mars', 'saturn', 'neptune'];
const SEEDS = { moon: 11, mars: 23, saturn: 37, neptune: 53 };
const bdir = path.join(OUT, 'biomes'), pdir = path.join(OUT, 'particles');
for (const old of ['sunny', 'rain', 'wind', 'snow']) fs.rmSync(path.join(bdir, old), { recursive: true, force: true });
for (const old of ['drop', 'petal', 'leaf', 'steam', 'bubble', 'splash']) fs.rmSync(path.join(pdir, old + '.svg'), { force: true });
let n = 0;
for (const L of LEVELS) {
  const d = path.join(bdir, L); fs.mkdirSync(d, { recursive: true }); const P = PAL[L];
  fs.writeFileSync(path.join(d, 'ground.svg'), ground(L, P, SEEDS[L])); n++;
  fs.writeFileSync(path.join(d, 'edge.svg'), edge(L, P, SEEDS[L] + 100)); n++;
  D[L].forEach((fn, i) => { fs.writeFileSync(path.join(d, `decor_${i}.svg`), svg(128, 128, fn(P))); n++; });
}
fs.mkdirSync(pdir, { recursive: true });
for (const [k, fn] of Object.entries(PARTS)) { fs.writeFileSync(path.join(pdir, k + '.svg'), fn()); n++; }
console.log(`wrote ${n} files into ${OUT}`);
