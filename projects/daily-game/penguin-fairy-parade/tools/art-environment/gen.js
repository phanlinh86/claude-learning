// Tuck's Egg Parade: environment art generator (4 fairy-forest chapters: moss floors + bush borders + props, and particles).
// Writes original, hand-written, procedurally-laid-out SVGs (seeded, deterministic). No text, fonts, scripts or external refs.
// Usage: node tools/art-environment/gen.js [assetsDir]
// Contract: docs/DESIGN.md §3, §4.2, §4.3.
//  - ground.svg  512x512 OPAQUE mossy forest floor seen from above, seamless in x AND y (every element that crosses an edge is
//    re-emitted at ±512 on the opposite side). Calm and low-contrast; no large areas in the egg colours or Tuck's colours.
//  - edge.svg    512x72 transparent bush/fern hedge strip, seamless in x. y=0 = outside, y≈48–70 = round bush lobes facing the
//    play area. Solid from y=0 down to the lobes so 3 rows stacked 52 px apart outward read as one soft hedge.
//  - decor_N.svg 128x128 props, base at y≈112. decor_0 = the chapter landmark.
//  - particles   32x32 centred.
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
const rot = (a, x, y) => ` transform="rotate(${f(a)} ${f(x)} ${f(y)})"`;
// almond leaf shape centred at (x,y), length L, width W, pointing along +x (rotate with rot())
const leafD = (x, y, L, W) => `M${f(x - L / 2)} ${f(y)}Q${f(x - L * 0.1)} ${f(y - W)} ${f(x + L / 2)} ${f(y)}Q${f(x - L * 0.1)} ${f(y + W)} ${f(x - L / 2)} ${f(y)}Z`;
const mix = (a, b, t) => { const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); const A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };

// =====================================================================================
// PALETTES (per chapter)
//  g*  = ground (moss floor), e* = edge (bush border), a* = chapter accent, dark = fill behind the strips
// =====================================================================================
const PAL = {
  ring: {   // The Mushroom Ring: fresh spring moss, pink toadstools
    base: '#a9d98a', light: '#c0e6a3', deep: '#93c977', tuft: '#98cc7b', tuftL: '#bfe5a2', blade: '#86bd6b', clover: '#8ec573', speck: '#f4f7de', flower: '#fffaf0', fcore: '#f2d66a',
    e: { body: '#4f8a4a', back: '#5d9a53', shade: '#4a8244', mid: '#6fae5c', light: '#8cc872', hi: '#b6e39a', out: '#3c6e3a', shadow: '#2f5a2c', fern: '#5a9e4e', fernD: '#3f7a3a' },
    acc: { cap: '#e98ea6', capD: '#b9607a', spot: '#fff4ea' }, dark: '#3b6b38'
  },
  brook: {  // The Bluebell Brook: cool mint-sage moss beside a brook
    base: '#a8d6c6', light: '#bde3d6', deep: '#95c8b6', tuft: '#9accba', tuftL: '#c0e6da', blade: '#88bba8', clover: '#93c6b2', speck: '#eef8f4', peb: '#c4d8cf', pebD: '#8fb4a5', pebL: '#e2eee8',
    e: { body: '#3f7f73', back: '#4c8f80', shade: '#3c786c', mid: '#5aa18e', light: '#79bca6', hi: '#a9dcc8', out: '#2e6359', shadow: '#24524a', fern: '#4f9988', fernD: '#336f63' },
    acc: { cap: '#8ea6ea', capD: '#5a6fb8', spot: '#dfe6ff' }, dark: '#2f6258'
  },
  hollow: { // The Honey Hollow: warm amber afternoon moss with fallen leaves
    base: '#e6c98a', light: '#f0d8a2', deep: '#d9b974', tuft: '#d8bc7c', tuftL: '#f3dfae', blade: '#c9aa66', clover: '#cdb070', speck: '#fff3d4', leaf: '#d2a466', leafD: '#b98b4e', leaf2: '#c9b06a',
    e: { body: '#7d7a3c', back: '#8c8743', shade: '#77733a', mid: '#9c9a4c', light: '#bbb865', hi: '#ddd68e', out: '#5e5b2c', shadow: '#5a4a22', fern: '#8f9446', fernD: '#676a30' },
    acc: { cap: '#e39a55', capD: '#a9622c', spot: '#ffe6c2' }, dark: '#5f5a2c'
  },
  glade: {  // The Moonlit Glade: deep blue moonlit moss with silver dew
    base: '#34477e', light: '#3f5590', deep: '#2c3d6e', tuft: '#30427a', tuftL: '#475e9a', blade: '#4a5f9c', clover: '#3e5590', speck: '#c4d2f4', dew: '#d6e2ff',
    e: { body: '#173a4e', back: '#1d4659', shade: '#1a3f52', mid: '#235a68', light: '#2f7480', hi: '#4f9aa2', out: '#10283a', shadow: '#0c1c30', fern: '#246470', fernD: '#15404e' },
    acc: { cap: '#7fe8e2', capD: '#2c9a9e', spot: '#e8fffc' }, dark: '#142c40'
  }
};

// =====================================================================================
// GROUND: mossy forest floor seen from above, tileable in x and y (every element crossing an edge is re-emitted at ±512)
// =====================================================================================
function ground(name, P, seed) {
  const r = rng(seed); let body = `<rect width="512" height="512" fill="${P.base}"/>`;
  const defs = rad('gl', [[0, P.light, 0.8], [0.6, P.light, 0.35], [1, P.light, 0]]) + rad('gd', [[0, P.deep, 0.8], [0.6, P.deep, 0.35], [1, P.deep, 0]]);
  // big soft light/dark patches (very low contrast)
  scatter(seed + 1, 9, 140).forEach(([x, y], i) => {
    const rx = 80 + r() * 70, ry = 60 + r() * 50;
    body += wrap(x, y, Math.max(rx, ry), (X, Y) => ell(X, Y, rx, ry, `url(#${i % 2 ? 'gd' : 'gl'})`));
  });
  // moss tufts: clusters of soft round lumps, shade below + light cap (light from the top-left)
  scatter(seed + 2, name === 'hollow' ? 18 : name === 'brook' ? 24 : 30, 70).forEach(([x, y]) => {
    const k = 3 + Math.floor(r() * 3), lumps = [];
    for (let i = 0; i < k; i++) lumps.push([x + (r() - 0.5) * 26, y + (r() - 0.5) * 18, 6 + r() * 6]);
    const a = (name === 'hollow' ? 0.32 : 0.45) + r() * 0.2;
    body += wrap(x, y, 36, (X, Y) => {
      const dx = X - x, dy = Y - y; let s = '';
      lumps.forEach(([lx, ly, lr]) => { s += circ(lx + dx + 1, ly + dy + 1.5, lr, P.tuft, op(a)); });
      lumps.forEach(([lx, ly, lr]) => { s += circ(lx + dx - lr * 0.25, ly + dy - lr * 0.3, lr * 0.55, P.tuftL, op(a * 0.8)); });
      return s;
    });
  });
  // short grass blades ("v" ticks)
  scatter(seed + 3, 46, 46).forEach(([x, y]) => {
    const h = 5 + r() * 5, a = 0.35 + r() * 0.2;
    body += wrap(x, y, 12, (X, Y) => stk(`M${f(X - 3)} ${f(Y - h)}L${f(X)} ${f(Y)}L${f(X + 3.5)} ${f(Y - h * 0.9)}M${f(X)} ${f(Y)}L${f(X + 0.3)} ${f(Y - h * 1.15)}`, P.blade, 1.5, op(a)));
  });
  if (name === 'ring' || name === 'brook') {   // faint clovers (three heart-ish leaves)
    scatter(seed + 4, name === 'ring' ? 16 : 8, 100).forEach(([x, y]) => {
      const s = 0.8 + r() * 0.5, a0 = r() * 6.28, al = 0.5 + r() * 0.2;
      body += wrap(x, y, 16, (X, Y) => {
        let o = ''; for (let i = 0; i < 3; i++) { const a = a0 + i * 2.094, cx = X + Math.cos(a) * 5 * s, cy = Y + Math.sin(a) * 5 * s; o += circ(cx, cy, 4.6 * s, P.clover, op(al)); }
        return o + circ(X, Y, 1.4 * s, P.tuftL, op(al));
      });
    });
  }
  if (name === 'ring') {   // a few tiny cream flowers
    scatter(seed + 5, 11, 120).forEach(([x, y]) => {
      const s = 0.9 + r() * 0.4;
      body += wrap(x, y, 10, (X, Y) => { let o = ''; for (let i = 0; i < 5; i++) { const a = i * 1.2566 + 0.3; o += circ(X + Math.cos(a) * 2.6 * s, Y + Math.sin(a) * 2.6 * s, 2 * s, P.flower, op(0.75)); } return o + circ(X, Y, 1.5 * s, P.fcore, op(0.85)); });
    });
  }
  if (name === 'brook') {  // faint pebble ovals
    scatter(seed + 6, 22, 80).forEach(([x, y]) => {
      const rx = 6 + r() * 9, ry = rx * (0.55 + r() * 0.25), a = r() * 180, al = 0.45 + r() * 0.2;
      body += wrap(x, y, rx + 3, (X, Y) => `<g${rot(a, X, Y)}>` + ell(X + 1, Y + 1.5, rx, ry, P.pebD, op(al * 0.55)) + ell(X, Y, rx, ry, P.peb, op(al)) + ell(X - rx * 0.25, Y - ry * 0.3, rx * 0.45, ry * 0.35, P.pebL, op(al * 0.9)) + '</g>');
    });
  }
  if (name === 'hollow') { // faint fallen leaves
    scatter(seed + 7, 20, 84).forEach(([x, y], i) => {
      const L = 16 + r() * 10, W = L * 0.36, a = r() * 360, c = i % 3 ? P.leaf : P.leaf2, al = 0.42 + r() * 0.18;
      body += wrap(x, y, L, (X, Y) => `<g${rot(a, X, Y)}>` + pth(leafD(X, Y, L, W), c, op(al)) + stk(`M${f(X - L / 2 - 3)} ${f(Y)}L${f(X + L * 0.35)} ${f(Y)}`, P.leafD, 1.2, op(al)) + '</g>');
    });
  }
  // tiny specks (glade: silver dew dots and a few faint twinkles)
  const nS = name === 'glade' ? 40 : 22;
  scatter(seed + 8, nS, 44).forEach(([x, y], i) => {
    const s = 0.9 + r() * 1.3, a = (name === 'glade' ? 0.45 : 0.4) + r() * 0.3, c = name === 'glade' ? P.dew : P.speck;
    body += wrap(x, y, 8, (X, Y) => (name === 'glade' && i % 7 === 0 ? pth(star4(X, Y, 4 + s), c, op(a * 0.8)) : circ(X, Y, s, c, op(a)) + (name === 'glade' && s > 1.6 ? circ(X - s * 0.3, Y - s * 0.3, s * 0.4, '#ffffff', op(a)) : '')));
  });
  return svg(512, 512, body, defs);
}

// =====================================================================================
// EDGE: bush / fern border strip 512x72, tileable in x; y 0 = outside, the round bush lobes at the bottom face the play area.
// Solid from y=0 to the lobes, so 3 rows stacked 52 px apart outward read as one soft hedge.
// Accents are seen from above (round caps / bells) so they read the same on all four rotated sides.
// =====================================================================================
function edge(name, P, seed) {
  const C = P.e, A = P.acc, r = rng(seed); let o = '';
  const W72 = (x, rr, fn) => wrap(x, 0, rr, X => fn(X), T, 72, false);
  const n = 18, lobes = [];
  for (let i = 0; i < n; i++) lobes.push([(i + 0.5 + (r() - 0.5) * 0.3) * T / n, 48 + (r() - 0.5) * 5, 15 + r() * 5]);
  const backs = [], nb = 10;
  for (let i = 0; i < nb; i++) backs.push([(i + r() * 0.6) * T / nb, 16 + (r() - 0.5) * 8, 22 + r() * 8]);
  const each = (arr, fn) => arr.map(([x, y, rr]) => W72(x, rr + 6, X => fn(X, y, rr))).join('');
  // soft shadow cast on the moss just below the lobes
  o += each(lobes, (X, y, rr) => ell(X + 2, y + 7, rr * 1.05, rr * 0.75, C.shadow, op(0.16)));
  // solid hedge body
  o += `<rect x="0" y="0" width="512" height="46" fill="${C.body}"/><rect x="0" y="0" width="512" height="10" fill="${mix(C.body, C.mid, 0.5)}"/>`;
  // back bushes (texture for the stacked outer rows)
  o += each(backs, (X, y, rr) => circ(X + 1, y + 2, rr + 1.5, C.shade));
  o += each(backs, (X, y, rr) => circ(X, y, rr, C.back));
  o += each(backs, (X, y, rr) => circ(X - rr * 0.18, y - rr * 0.2, rr * 0.62, C.mid, op(0.8)));
  // little leaf marks on the back bushes
  scatter(seed + 3, 26, 30, T, 36, false).forEach(([x, y]) => { const a = r() * 360; o += W72(x, 10, X => pth(leafD(X, y + 4, 10, 3.4), C.light, op(0.45) + rot(a, X, y + 4))); });
  // fern fronds poking toward the play area between lobes (drawn behind the front lobes)
  const ferns = [];
  for (let i = 0; i < 7; i++) ferns.push([(i + 0.3 + r() * 0.4) * T / 7, 0, 0]);
  o += ferns.map(([x]) => W72(x, 30, X => {
    const bend = (r() - 0.5) * 16, L = 24 + r() * 6, y0 = 40; let s = '';
    const pt = t => [X + bend * t * t, y0 + L * t];
    for (let k = 1; k <= 6; k++) {
      const t = k / 7, [px, py] = pt(t), w = 7.5 * (1 - t * 0.7);
      s += pth(leafD(px - w / 2 - 1, py, w, 2.4), C.fern, rot(-30, px, py)) + pth(leafD(px + w / 2 + 1, py, w, 2.4), C.fern, rot(30, px, py));
    }
    const [ex, ey] = pt(1);
    return s + stk(`M${f(X)} ${f(y0)}Q${f(X + bend * 0.3)} ${f(y0 + L * 0.6)} ${f(ex)} ${f(ey)}`, C.fernD, 1.6);
  })).join('');
  // front lobes: outline, shade, body shifted up (leaves a shade crescent toward the play area), light cap, highlight
  o += each(lobes, (X, y, rr) => circ(X, y, rr + 2, C.out, op(0.6)));
  o += each(lobes, (X, y, rr) => circ(X, y, rr, C.shade));
  o += each(lobes, (X, y, rr) => circ(X, y - rr * 0.14, rr * 0.88, C.mid));
  o += each(lobes, (X, y, rr) => circ(X - rr * 0.14, y - rr * 0.3, rr * 0.58, C.light, op(0.9)));
  o += each(lobes, (X, y, rr) => ell(X - rr * 0.3, y - rr * 0.42, rr * 0.26, rr * 0.15, C.hi, op(0.8)));
  // leaf marks on the lobes
  lobes.forEach(([x, y, rr]) => { for (let k = 0; k < 2; k++) { const a = r() * 360, dx = (r() - 0.5) * rr, dy = (r() - 0.2) * rr * 0.6; o += W72(x + dx, 8, X => pth(leafD(X, y + dy, 8, 2.6), C.hi, op(0.35) + rot(a, X, y + dy))); } });
  // soft light rim along the play-facing lower edge of each lobe
  o += each(lobes, (X, y, rr) => stk(`M${f(X - rr * 0.66)} ${f(y + rr * 0.58)}Q${f(X)} ${f(y + rr * 1.0)} ${f(X + rr * 0.66)} ${f(y + rr * 0.58)}`, C.hi, 1.6, op(0.45)));
  // chapter accents, seen from above, tucked into the hedge
  const spots = []; for (let i = 0; i < 5; i++) spots.push([(i + 0.25 + r() * 0.5) * T / 5, 40 + r() * 14]);
  spots.forEach(([x, y], i) => { o += W72(x, 24, X => accent(name, A, C, X, y, i, r)); });
  return svg(512, 72, o);
}
function accent(name, A, C, x, y, i, r) {
  if (name === 'ring' || name === 'glade') {    // toadstool caps from above: round cap, spots; glade = softly glowing
    const caps = [[0, 0, 7.5], [9, 5, 5], [-7, 6, 4]].slice(0, 2 + (i % 2));
    let o = '';
    if (name === 'glade') o += circ(x + 1, y + 3, 17, A.cap, op(0.16)) + circ(x + 1, y + 3, 11, A.cap, op(0.16));
    caps.forEach(([dx, dy, rr]) => {
      o += circ(x + dx + 1, y + dy + 1.5, rr + 1.4, C.shadow, op(0.3)) + circ(x + dx, y + dy, rr, A.cap, OL(A.capD, 1.6)) +
        circ(x + dx - rr * 0.3, y + dy - rr * 0.32, rr * 0.38, A.spot, op(name === 'glade' ? 0.9 : 0.85)) + circ(x + dx + rr * 0.38, y + dy + rr * 0.2, rr * 0.2, A.spot, op(0.8));
    });
    return o;
  }
  if (name === 'brook') {   // bluebell sprig: drooping bells along an arching stem
    let o = stk(`M${f(x - 8)} ${f(y + 4)}Q${f(x)} ${f(y - 8)} ${f(x + 10)} ${f(y + 2)}`, C.fernD, 1.6);
    [[-5, -0.5], [1, -2.5], [7, -0.5], [11, 3]].forEach(([dx, dy], k) => {
      const bx = x + dx, by = y + dy + 4;
      o += pth(`M${f(bx - 3.2)} ${f(by - 2)}Q${f(bx)} ${f(by - 5)} ${f(bx + 3.2)} ${f(by - 2)}L${f(bx + 3.6)} ${f(by + 2.2)}Q${f(bx + 2.2)} ${f(by + 1)} ${f(bx + 1.2)} ${f(by + 2.6)}Q${f(bx)} ${f(by + 1.2)} ${f(bx - 1.2)} ${f(by + 2.6)}Q${f(bx - 2.2)} ${f(by + 1)} ${f(bx - 3.6)} ${f(by + 2.2)}Z`, A.cap, OL(A.capD, 1.1)) +
        ell(bx - 1, by - 1.6, 1.2, 0.8, A.spot, op(0.9));
    });
    return o;
  }
  // hollow: a little cluster of orange autumn leaves lying on the hedge
  let o = '';
  [[0, 0, 20], [8, 4, -40], [-6, 5, 70]].slice(0, 2 + (i % 2)).forEach(([dx, dy, a]) => {
    const X = x + dx, Y = y + dy;
    o += `<g${rot(a + r() * 30, X, Y)}>` + pth(leafD(X, Y, 14, 5), A.cap, OL(A.capD, 1.2)) + stk(`M${f(X - 9)} ${f(Y)}L${f(X + 4)} ${f(Y)}`, A.capD, 1) + '</g>';
  });
  return o;
}

// =====================================================================================
// DECOR: 128x128 props, upright, seen from slightly above, base at y≈112
// =====================================================================================
const shadowBase = (cx, w, c = '#1e2a1e', a = 0.18) => ell(cx, 112, w, 5, c, op(a));
function grassTuft(x, y, c, cd, s = 1) {   // a little upright tuft of blades at the base of props
  return pth(`M${f(x - 8 * s)} ${f(y)}Q${f(x - 7 * s)} ${f(y - 8 * s)} ${f(x - 10 * s)} ${f(y - 13 * s)}Q${f(x - 3 * s)} ${f(y - 8 * s)} ${f(x - 2 * s)} ${f(y - 3 * s)}Q${f(x)} ${f(y - 11 * s)} ${f(x + 1 * s)} ${f(y - 16 * s)}Q${f(x + 4 * s)} ${f(y - 9 * s)} ${f(x + 3 * s)} ${f(y - 3 * s)}Q${f(x + 6 * s)} ${f(y - 8 * s)} ${f(x + 10 * s)} ${f(y - 11 * s)}Q${f(x + 8 * s)} ${f(y - 5 * s)} ${f(x + 8 * s)} ${f(y)}Z`, c, OL(cd, 1.8));
}
function mushroom(x, base, h, capW, cap, capD, spot, stem, stemD, glow) {
  const top = base - h; let o = '';
  if (glow) o += circ(x, top + 2, capW * 1.5, glow, op(0.18)) + circ(x, top + 2, capW * 1.05, glow, op(0.22));
  o += pth(`M${f(x - capW * 0.22)} ${f(base)}Q${f(x - capW * 0.3)} ${f(top + h * 0.5)} ${f(x - capW * 0.18)} ${f(top + 2)}L${f(x + capW * 0.18)} ${f(top + 2)}Q${f(x + capW * 0.3)} ${f(top + h * 0.5)} ${f(x + capW * 0.22)} ${f(base)}Z`, stem, OL(stemD, 2.6));
  o += pth(`M${f(x + capW * 0.05)} ${f(top + 6)}Q${f(x + capW * 0.2)} ${f(top + h * 0.5)} ${f(x + capW * 0.14)} ${f(base - 2)}`, 'none', ` stroke="${stemD}" stroke-width="1.4" opacity="0.35"`);
  o += pth(`M${f(x - capW)} ${f(top + 4)}Q${f(x - capW * 0.95)} ${f(top - capW * 0.9)} ${f(x)} ${f(top - capW * 0.92)}Q${f(x + capW * 0.95)} ${f(top - capW * 0.9)} ${f(x + capW)} ${f(top + 4)}Q${f(x)} ${f(top + 9)} ${f(x - capW)} ${f(top + 4)}Z`, cap, OL(capD, 2.8));
  o += pth(`M${f(x - capW * 0.86)} ${f(top + 3)}Q${f(x)} ${f(top + 7.5)} ${f(x + capW * 0.86)} ${f(top + 3)}Q${f(x)} ${f(top + 3.5)} ${f(x - capW * 0.86)} ${f(top + 3)}Z`, capD, op(0.35));
  o += ell(x - capW * 0.42, top - capW * 0.5, capW * 0.2, capW * 0.12, spot, op(0.95)) + circ(x + capW * 0.3, top - capW * 0.4, capW * 0.15, spot, op(0.95)) + circ(x - capW * 0.05, top - capW * 0.72, capW * 0.1, spot, op(0.95));
  o += ell(x - capW * 0.55, top - capW * 0.2, capW * 0.14, capW * 0.07, '#ffffff', op(0.45));
  return o;
}
function mushroomTrio(M) {
  return shadowBase(64, 44, M.sh) + grassTuft(36, 112, M.grass, M.grassD, 0.9) +
    mushroom(84, 111, 26, 17, M.cap, M.capD, M.spot, M.stem, M.stemD, M.glow) + mushroom(50, 112, 44, 24, M.cap, M.capD, M.spot, M.stem, M.stemD, M.glow) +
    mushroom(72, 113, 16, 11, M.cap, M.capD, M.spot, M.stem, M.stemD, M.glow) + grassTuft(98, 113, M.grass, M.grassD, 0.7);
}
function fairyDoor(D) {   // an arched little door in a knobbly root mound
  let o = shadowBase(64, 50, D.sh);
  o += pth('M12 112Q10 86 30 72Q44 52 66 54Q92 52 104 74Q118 88 116 112Z', D.root, OL(D.rootD, 3));
  o += pth('M20 104Q24 80 44 68Q54 62 64 62', 'none', ` stroke="${D.rootL}" stroke-width="4" stroke-linecap="round" opacity="0.7"`);
  o += stk('M92 66Q104 76 108 96M28 78Q20 92 20 108', D.rootD, 2, op(0.45));
  o += pth('M6 112Q16 104 24 110', 'none', OL(D.rootD, 2.5)) + pth('M104 110Q114 100 124 110', D.root, OL(D.rootD, 2.5));
  // door
  o += pth('M48 112V86Q48 68 64 68Q80 68 80 86V112Z', D.frame, OL(D.rootD, 2.6));
  o += pth('M52 112V87Q52 73 64 73Q76 73 76 87V112Z', D.door, OL(D.doorD, 2));
  o += stk('M60 75V111M68 75V111', D.doorD, 1.4, op(0.5));
  o += circ(71, 95, 2.2, D.knob, OL(D.doorD, 1));
  o += circ(64, 83, 4.6, D.win, OL(D.doorD, 1.6)) + stk('M64 78.5V87.5M59.5 83H68.5', D.doorD, 1.2);
  if (D.glow) o = circ(64, 83, 14, D.glow, op(0.22)) + o + circ(64, 83, 8, D.glow, op(0.25));
  // step and tiny flowers
  o += ell(64, 113, 18, 3.5, D.step, OL(D.rootD, 2));
  o += grassTuft(36, 112, D.grass, D.grassD, 0.8) + grassTuft(94, 112, D.grass, D.grassD, 0.75);
  o += flower(30, 97, 4, D.fl, D.flD, D.fc) + flower(100, 95, 3.4, D.fl, D.flD, D.fc);
  o += ell(44, 62, 8, 3, D.rootL, op(0.55));
  return o;
}
function flower(x, y, s, c, cd, core) {
  let o = stk(`M${f(x)} ${f(y + s)}L${f(x)} ${f(y + s * 3.2)}`, '#4f8a3a', 1.6);
  for (let i = 0; i < 5; i++) { const a = i * 1.2566 - 1.57; o += circ(x + Math.cos(a) * s * 0.9, y + Math.sin(a) * s * 0.9, s * 0.72, c, OL(cd, 1)); }
  return o + circ(x, y, s * 0.5, core, OL(cd, 0.8));
}
function flowerCluster(F) {
  let o = shadowBase(64, 46, F.sh);
  // leaves
  [[40, 104, -35], [86, 104, 35], [54, 98, -70], [76, 98, 70], [64, 102, -90]].forEach(([x, y, a]) => { o += pth(leafD(x, y, 30, 8), F.leaf, OL(F.leafD, 2.4) + rot(a, x, y)); });
  [[38, 76, 7, F.p1], [62, 62, 8, F.p2], [88, 72, 7, F.p1], [50, 88, 6, F.p2], [78, 90, 6, F.p1]].forEach(([x, y, s, c]) => {
    o += stk(`M${f(x)} ${f(y + 4)}Q${f(x + (64 - x) * 0.3)} ${f((y + 112) / 2)} ${f(64 + (x - 64) * 0.3)} 110`, F.stem, 2.4);
    for (let i = 0; i < 6; i++) { const a = i * 1.047; o += ell(x + Math.cos(a) * s * 1.05, y + Math.sin(a) * s * 1.05, s * 0.75, s * 0.52, c, OL(F.pD, 1.6) + rot(a * 57.3, x + Math.cos(a) * s * 1.05, y + Math.sin(a) * s * 1.05)); }
    o += circ(x, y, s * 0.55, F.core, OL(F.coreD, 1.4)) + circ(x - s * 0.15, y - s * 0.18, s * 0.2, '#ffffff', op(0.6));
  });
  return o;
}
function bluebells(B) {
  let o = shadowBase(64, 40, B.sh);
  [[46, 104, -60], [82, 104, 60], [64, 100, -90]].forEach(([x, y, a]) => { o += pth(leafD(x, y, 44, 6), B.leaf, OL(B.leafD, 2.2) + rot(a, x, y)); });
  [[44, 40, -1], [66, 30, 1], [88, 46, 1]].forEach(([tx, ty, sg]) => {
    const bx = 64 + (tx - 64) * 0.2; o += stk(`M${f(bx)} 110Q${f(tx - sg * 4)} ${f(ty + 30)} ${f(tx)} ${f(ty)}Q${f(tx + sg * 12)} ${f(ty - 6)} ${f(tx + sg * 18)} ${f(ty + 4)}`, B.stem, 2.6);
    for (let k = 0; k < 4; k++) {
      const t = k / 4, x = tx + sg * (18 * (1 - t) * 0.9) - sg * 2, y = ty + 10 + k * 13 - (1 - t) * 4, s = 6.5 - k * 0.6;
      o += stk(`M${f(x)} ${f(y - 7)}Q${f(x + sg * 2)} ${f(y - 10)} ${f(x + sg * 4)} ${f(y - 12)}`, B.stem, 1.6);
      o += pth(`M${f(x - s)} ${f(y - s * 0.5)}Q${f(x)} ${f(y - s * 1.6)} ${f(x + s)} ${f(y - s * 0.5)}L${f(x + s * 1.2)} ${f(y + s * 0.8)}Q${f(x + s * 0.7)} ${f(y + s * 0.4)} ${f(x + s * 0.4)} ${f(y + s * 1)}Q${f(x)} ${f(y + s * 0.5)} ${f(x - s * 0.4)} ${f(y + s * 1)}Q${f(x - s * 0.7)} ${f(y + s * 0.4)} ${f(x - s * 1.2)} ${f(y + s * 0.8)}Z`, B.bell, OL(B.bellD, 2));
      o += ell(x - s * 0.35, y - s * 0.55, s * 0.28, s * 0.18, B.bellL, op(0.9));
    }
  });
  return o;
}
function snailHouse(S) {   // a snail-shell cottage: spiral shell with a round window and a tiny door, moss on top
  let o = shadowBase(64, 46, S.sh);
  o += pth('M18 112Q14 100 26 98L96 98Q112 98 114 112Z', S.body, OL(S.bodyD, 2.8));  // the foot / base
  o += circ(62, 66, 36, S.shell, OL(S.shellD, 3));
  let sp = ''; for (let i = 0; i <= 40; i++) { const t = i / 40, a = -1.2 + t * 11, rr = 31 * (1 - t * 0.85); sp += (i ? 'L' : 'M') + f(62 + Math.cos(a) * rr) + ' ' + f(66 + Math.sin(a) * rr); }
  o += stk(sp, S.shellD, 2.2, op(0.55));
  o += pth('M34 46Q50 28 74 32', 'none', ` stroke="${S.shellL}" stroke-width="5" stroke-linecap="round" opacity="0.7"`);
  o += pth('M38 34Q52 22 70 28Q80 24 86 34Q76 38 62 36Q48 38 38 34Z', S.moss, OL(S.mossD, 2));
  o += circ(50, 34, 2.6, S.fl, OL(S.flD, 1)) + circ(76, 30, 2.2, S.fl, OL(S.flD, 1));
  o += circ(76, 70, 8, S.win, OL(S.shellD, 2.2)) + stk('M76 62V78M68 70H84', S.shellD, 1.4);
  o += pth('M44 98V84Q44 74 52 74Q60 74 60 84V98Z', S.door, OL(S.doorD, 2.2)) + circ(56, 88, 1.6, S.knob);
  // the snail head peeking (friendly), eye stalks
  o += pth('M96 98Q100 82 106 80Q114 80 114 92Q114 98 110 100Z', S.body, OL(S.bodyD, 2.6));
  o += stk('M104 82L100 70M110 82L113 70', S.bodyD, 2) + circ(100, 69, 3, S.body, OL(S.bodyD, 1.6)) + circ(113, 69, 3, S.body, OL(S.bodyD, 1.6));
  o += circ(100.5, 69.5, 1.3, '#3a2a2a') + circ(113.5, 69.5, 1.3, '#3a2a2a');
  o += stk('M104 90Q107 93 110 90', S.bodyD, 1.4) + ell(103, 88, 2, 1.2, S.cheek, op(0.6));
  return o;
}
function mossRock(R) {
  let o = shadowBase(64, 50, R.sh);
  o += pth('M14 112Q10 88 30 80Q40 60 64 62Q90 58 100 78Q118 86 114 112Z', R.rock, OL(R.rockD, 3));
  o += pth('M26 96Q30 80 46 74Q56 70 66 72', 'none', ` stroke="${R.rockL}" stroke-width="5" stroke-linecap="round" opacity="0.7"`);
  o += stk('M80 76Q88 88 86 104M40 90L48 100', R.rockD, 1.8, op(0.45));
  o += pth('M26 82Q36 64 58 64Q76 60 92 70Q98 76 88 78Q72 72 60 76Q40 74 30 86Z', R.moss, OL(R.mossD, 2.2));
  // fern on the right
  for (let side = -1; side <= 1; side += 2) {
    const x0 = side < 0 ? 24 : 104, dir = side;
    let s = stk(`M${x0} 112Q${x0 + dir * 4} 86 ${x0 + dir * 14} 66`, R.fernD, 2);
    for (let k = 1; k <= 6; k++) { const t = k / 7, px = x0 + dir * (14 * t * t + 4 * t), py = 112 - 46 * t, w = 12 * (1 - t * 0.6); s += pth(leafD(px - w / 2, py, w, 3), R.fern, OL(R.fernD, 1) + rot(-25, px, py)) + pth(leafD(px + w / 2, py, w, 3), R.fern, OL(R.fernD, 1) + rot(25, px, py)); }
    o += s;
  }
  o += flower(56, 64, 3.2, R.fl, R.flD, R.fc);
  return o;
}
function lanternStick(L) {   // a little lantern hanging from a curved stick
  let o = shadowBase(58, 28, L.sh);
  if (L.glow) o += circ(80, 58, 30, L.glow, op(0.16)) + circ(80, 58, 18, L.glow, op(0.22));
  o += stk('M50 112Q46 70 54 40Q60 24 80 26', L.stickD, 7) + stk('M50 112Q46 70 54 40Q60 24 80 26', L.stick, 4);
  o += stk('M80 26V38', L.metalD, 1.8);
  o += pth('M70 44Q80 34 90 44Z', L.metal, OL(L.metalD, 2.2));
  o += pth('M71 44H89L87 70H73Z', L.glass, OL(L.metalD, 2.4));
  o += ell(80, 57, 5, 7, L.flame, op(0.95)) + ell(80, 59, 2.5, 4, '#ffffff', op(0.8));
  o += stk('M80 44V70', L.metalD, 1.2, op(0.5));
  o += pth('M70 70H90L86 76H74Z', L.metal, OL(L.metalD, 2.2));
  o += grassTuft(50, 112, L.grass, L.grassD, 0.9) + flower(36, 100, 3.4, L.fl, L.flD, L.fc);
  return o;
}
function acornLamp(A) {   // a big acorn turned into a lamp on a stalk, little window glowing
  let o = shadowBase(64, 30, A.sh);
  o += circ(64, 60, 30, A.glow, op(0.14));
  o += stk('M64 112Q60 100 64 88', A.stalkD, 6) + stk('M64 112Q60 100 64 88', A.stalk, 3.2);
  o += pth('M40 52Q40 90 64 92Q88 90 88 52Z', A.nut, OL(A.nutD, 3));
  o += pth('M46 56Q48 80 60 86', 'none', ` stroke="${A.nutL}" stroke-width="4" stroke-linecap="round" opacity="0.7"`);
  o += pth('M34 54Q34 30 64 28Q94 30 94 54Q64 60 34 54Z', A.cap, OL(A.capD, 3));
  for (let i = 0; i < 5; i++) o += stk(`M${40 + i * 12} 50Q${44 + i * 12} 40 ${40 + i * 12 + 6} 34`, A.capD, 1.4, op(0.5));
  o += stk('M64 28Q66 18 72 16', A.capD, 3.4);
  o += pth('M56 64Q56 56 64 56Q72 56 72 64V76H56Z', A.win, OL(A.nutD, 2.2)) + stk('M64 56V76M56 66H72', A.nutD, 1.2);
  o += grassTuft(48, 112, A.grass, A.grassD, 0.8) + grassTuft(80, 112, A.grass, A.grassD, 0.7);
  return o;
}

// ---- landmarks (decor_0) ----
function cottage(P) {   // ring: a big friendly toadstool cottage
  let o = shadowBase(64, 52);
  // stem house
  o += pth('M34 112Q30 86 38 62L90 62Q98 86 94 112Z', '#f6ead0', OL('#a88a5e', 3));
  o += pth('M78 66Q86 88 84 110', 'none', ` stroke="#d8c29a" stroke-width="7" stroke-linecap="round" opacity="0.6"`);
  // door
  o += pth('M52 112V92Q52 80 62 80Q72 80 72 92V112Z', '#a0683c', OL('#6a4222', 2.6)) + stk('M62 82V111', '#6a4222', 1.4, op(0.5)) + circ(68, 98, 1.8, '#ffd76a', OL('#8a5a22', 0.8));
  o += ell(62, 113, 14, 3, '#c9b48e', OL('#8a7452', 1.8));
  // round window
  o += circ(83, 80, 6.5, '#ffe9a0', OL('#8a6a3e', 2.4)) + stk('M83 73.5V86.5M76.5 80H89.5', '#8a6a3e', 1.4);
  o += circ(44, 74, 4.2, '#ffe9a0', OL('#8a6a3e', 2));
  // cap
  o += pth('M8 66Q10 20 64 14Q118 20 120 66Q92 74 64 72Q36 74 8 66Z', '#e27892', OL('#9c3f5a', 3.2));
  o += pth('M12 64Q40 72 64 70Q88 72 116 64Q90 68 64 66Q38 68 12 64Z', '#b9536f', op(0.6));
  o += pth('M22 46Q30 24 58 20', 'none', ` stroke="#f6a8bb" stroke-width="6" stroke-linecap="round" opacity="0.8"`);
  [[34, 40, 7, 5], [64, 28, 8, 5.5], [94, 42, 7, 5], [52, 54, 5, 3.6], [82, 58, 5, 3.4], [18, 58, 3.6, 2.6], [108, 58, 3.6, 2.6]].forEach(([x, y, rx, ry]) => { o += ell(x, y, rx, ry, '#fff4ea', OL('#e0b8c0', 1)); });
  // chimney with a curl of smoke
  o += pth('M88 30V14H98V34Z', '#c9a27a', OL('#7a5838', 2.4)) + ell(93, 14, 6, 2.4, '#a07e5a', OL('#7a5838', 2));
  o += stk('M94 10Q88 4 96 0', '#ffffff', 2.6, op(0.55));
  o += grassTuft(28, 112, '#7cbf62', '#4a8a3c', 0.9) + grassTuft(102, 112, '#7cbf62', '#4a8a3c', 0.8) + flower(20, 100, 3.6, '#fffaf0', '#c9bfa8', '#f2d66a') + flower(110, 98, 3.2, '#ffd0dc', '#c98498', '#f2d66a');
  return o;
}
function bridge(P) {    // brook: an arched stone bridge over a short brook stub, bluebells at the ends
  let o = '';
  // water stub
  o += pth('M0 96Q30 90 64 94Q98 98 128 92V116Q96 120 64 116Q32 112 0 118Z', '#7cc0cc', OL('#3f8590', 2.6));
  o += stk('M14 104Q24 101 34 104M82 108Q92 105 102 108M50 110Q58 108 66 110', '#d8f2f4', 2, op(0.85));
  // bridge arch
  o += pth('M6 100Q14 50 64 46Q114 50 122 100L104 100Q100 70 64 68Q28 70 24 100Z', '#c4bdb0', OL('#6e675c', 3));
  o += pth('M24 100Q28 70 64 68Q100 70 104 100Q98 78 64 76Q30 78 24 100Z', '#4f6a70', op(0.55));
  // stones on the arch
  const stones = 7; for (let i = 0; i <= stones; i++) { const t = i / stones, a = Math.PI * (1 - t), cx = 64 + Math.cos(a) * 49, cy = 96 - Math.sin(a) * 42; const ix = 64 + Math.cos(a) * 40, iy = 96 - Math.sin(a) * 30; if (i > 0 && i < stones + 1) o += stk(`M${f(cx)} ${f(cy)}L${f(ix)} ${f(iy)}`, '#8e877a', 1.6, op(0.7)); }
  o += pth('M14 74Q30 52 64 50', 'none', ` stroke="#e6e0d4" stroke-width="4" stroke-linecap="round" opacity="0.8"`);
  // railing top moss
  o += pth('M30 60Q46 48 64 48Q82 48 96 58Q86 56 76 58Q64 52 50 56Q40 56 30 60Z', '#79b890', OL('#3f7a5a', 1.8));
  // bluebells at both ends
  const bell = (x, y, s) => pth(`M${f(x - s)} ${f(y)}Q${f(x)} ${f(y - s * 1.6)} ${f(x + s)} ${f(y)}L${f(x + s * 1.1)} ${f(y + s * 1.1)}Q${f(x)} ${f(y + s * 0.6)} ${f(x - s * 1.1)} ${f(y + s * 1.1)}Z`, '#8ea6ea', OL('#5a6fb8', 1.6));
  o += stk('M8 104Q6 86 14 78M118 104Q122 86 114 78', '#4f8a5a', 2.2);
  o += bell(16, 84, 4.6) + bell(10, 92, 4) + bell(112, 84, 4.6) + bell(118, 92, 4);
  o += grassTuft(4, 106, '#79b890', '#3f7a5a', 0.7) + grassTuft(124, 106, '#79b890', '#3f7a5a', 0.7);
  return o;
}
function stump(P) {     // hollow: a hollow tree stump with a tiny door and a honey pot
  let o = shadowBase(60, 54, '#5a3a18', 0.2);
  o += pth('M16 112Q22 92 22 60Q22 40 24 30L96 30Q98 40 98 60Q98 92 106 112Z', '#b27c48', OL('#6a4322', 3));
  o += stk('M38 38V104M58 34V106M78 38V104', '#8a5a30', 1.8, op(0.5));
  o += pth('M28 44Q28 80 30 104', 'none', ` stroke="#d09a62" stroke-width="5" stroke-linecap="round" opacity="0.6"`);
  o += pth('M6 112Q12 104 22 100L24 112Z', '#a06a3c', OL('#6a4322', 2.4)) + pth('M96 100Q110 102 116 112H98Z', '#a06a3c', OL('#6a4322', 2.4));
  // top with rings
  o += ell(60, 30, 36, 10, '#e6bf86', OL('#6a4322', 3));
  o += ell(60, 30, 24, 6.4, 'none', OL('#b88a52', 1.6)) + ell(60, 30, 12, 3.2, 'none', OL('#b88a52', 1.6));
  // moss on the rim
  o += pth('M26 28Q34 18 50 22Q56 20 60 24Q50 28 38 30Q30 32 26 28Z', '#9c9a4c', OL('#5e5b2c', 1.8));
  // hollow opening with a tiny round door
  o += pth('M44 112V80Q44 62 60 62Q76 62 76 80V112Z', '#4a2c16', OL('#3a200e', 2.4));
  o += pth('M49 112V82Q49 68 60 68Q71 68 71 82V112Z', '#7a9a4a', OL('#445a26', 2.2)) + circ(66, 92, 1.8, '#f2c24a') + circ(60, 78, 4, '#ffe9a0', OL('#445a26', 1.4));
  // honey pot
  o += pth('M90 112Q82 108 84 96Q86 88 96 86H110Q120 88 122 96Q124 108 116 112Z', '#c9874a', OL('#7a4a22', 2.6));
  o += pth('M92 86Q92 80 103 80Q114 80 114 86Z', '#e6a860', OL('#7a4a22', 2.2));
  o += pth('M90 88Q96 92 100 88Q104 96 108 88Q112 90 116 88Q110 84 103 84Q96 84 90 88Z', '#f2b640', OL('#b07a20', 1.4));
  o += pth('M88 100Q90 94 96 92', 'none', ` stroke="#eeb27a" stroke-width="3" stroke-linecap="round" opacity="0.8"`);
  o += stk('M96 80Q104 72 112 74', '#8a5a30', 2.2);   // a little wooden dipper handle
  o += grassTuft(18, 112, '#9c9a4c', '#5e5b2c', 0.8);
  return o;
}
function lanternTree(P) {   // glade: a small crooked tree with a crescent-moon lantern and glowing mushrooms
  let o = shadowBase(56, 44, '#0a1020', 0.3);
  o += circ(92, 56, 30, '#fff2b0', op(0.12)) + circ(92, 56, 18, '#fff2b0', op(0.18));
  o += pth('M36 112Q44 92 42 70Q40 48 30 34Q44 40 50 54Q56 36 72 26Q62 44 58 62Q56 88 66 112Z', '#4a4168', OL('#2a2240', 3));
  o += stk('M50 54Q70 30 96 34', '#2a2240', 6) + stk('M50 54Q70 30 96 34', '#4a4168', 3.4);
  o += pth('M44 74Q46 92 42 106', 'none', ` stroke="#6a5e8e" stroke-width="3.4" stroke-linecap="round" opacity="0.7"`);
  // leaf puffs (dark teal, quiet)
  [[28, 28, 12], [74, 20, 13], [100, 28, 10], [50, 18, 11]].forEach(([x, y, r]) => { o += circ(x, y, r, '#235a68', OL('#10283a', 2.4)) + circ(x - r * 0.25, y - r * 0.3, r * 0.5, '#2f7480'); });
  // lantern with a crescent moon
  o += stk('M92 34V42', '#8a7a4a', 1.8);
  o += pth('M82 46Q92 38 102 46Z', '#c9b27a', OL('#6e5e34', 2));
  o += pth('M83 46H101L99 68H85Z', '#fff2b0', OL('#6e5e34', 2.2));
  o += pth('M95 49A8 8 0 1 0 95 65A6 6 0 1 1 95 49Z', '#ffd84a', OL('#c99a20', 1));
  o += pth('M82 68H102L98 73H86Z', '#c9b27a', OL('#6e5e34', 2));
  // glowing mushrooms at the roots
  o += mushroom(24, 112, 18, 11, '#7fe8e2', '#2c9a9e', '#e8fffc', '#cfe8f0', '#5a7a90', '#7fe8e2') + mushroom(80, 112, 24, 13, '#7fe8e2', '#2c9a9e', '#e8fffc', '#cfe8f0', '#5a7a90', '#7fe8e2') + mushroom(96, 113, 13, 8, '#7fe8e2', '#2c9a9e', '#e8fffc', '#cfe8f0', '#5a7a90', '#7fe8e2');
  return o;
}

const D = {
  ring: [cottage,
    () => fairyDoor({ root: '#b88a5a', rootD: '#6e4a2a', rootL: '#d8aa78', frame: '#8a5e36', door: '#7cc06a', doorD: '#3f7a3a', knob: '#ffd76a', win: '#ffe9a0', step: '#c9b48e', grass: '#7cbf62', grassD: '#4a8a3c', fl: '#ffd0dc', flD: '#c98498', fc: '#f2d66a' }),
    () => mushroomTrio({ cap: '#e98ea6', capD: '#a44c66', spot: '#fff4ea', stem: '#f6ead0', stemD: '#a88a5e', grass: '#7cbf62', grassD: '#4a8a3c' }),
    () => flowerCluster({ leaf: '#7cbf62', leafD: '#3f7a3a', stem: '#5a9e4e', p1: '#fffaf0', p2: '#ffd0dc', pD: '#b89aa0', core: '#f2d66a', coreD: '#b08a20' })],
  brook: [bridge,
    () => snailHouse({ body: '#c8e0d0', bodyD: '#5a8a7a', shell: '#e6c9a0', shellD: '#8a6a44', shellL: '#f6e2c2', moss: '#79b890', mossD: '#3f7a5a', fl: '#8ea6ea', flD: '#5a6fb8', win: '#ffe9a0', door: '#7a9ed0', doorD: '#44608a', knob: '#ffd76a', cheek: '#f0a0a8' }),
    () => bluebells({ leaf: '#6aa88a', leafD: '#336f5a', stem: '#4f8a5a', bell: '#8ea6ea', bellD: '#4f62a8', bellL: '#dfe6ff' }),
    () => mossRock({ rock: '#b9c2bc', rockD: '#5e6a66', rockL: '#dce4de', moss: '#79b890', mossD: '#3f7a5a', fern: '#5aa18e', fernD: '#2e6359', fl: '#dfe6ff', flD: '#7a8ac0', fc: '#f2d66a' })],
  hollow: [stump,
    () => acornLamp({ nut: '#c98a50', nutD: '#7a4a22', nutL: '#e6b07a', cap: '#8a6038', capD: '#4e3218', stalk: '#8a9446', stalkD: '#555a28', win: '#ffe08a', glow: '#ffd27a', grass: '#9c9a4c', grassD: '#5e5b2c' }),
    () => mushroomTrio({ cap: '#d9894a', capD: '#8a4a1e', spot: '#ffe6c2', stem: '#f3e2c0', stemD: '#9a7a4e', grass: '#9c9a4c', grassD: '#5e5b2c' }),
    () => lanternStick({ stick: '#9a6a3c', stickD: '#5a3a1c', metal: '#a07a40', metalD: '#5e4218', glass: '#fff0c0', flame: '#ffc04a', glow: '#ffd27a', grass: '#9c9a4c', grassD: '#5e5b2c', fl: '#e39a55', flD: '#a9622c', fc: '#fff0c0' })],
  glade: [lanternTree,
    () => lanternStick({ stick: '#5a4e7a', stickD: '#2a2240', metal: '#8a94b8', metalD: '#3a4260', glass: '#fff6cc', flame: '#ffe37a', glow: '#fff2b0', grass: '#2f7480', grassD: '#15404e', fl: '#a8c0ff', flD: '#5a6aa8', fc: '#fff6cc', sh: '#0a1020' }),
    () => mushroomTrio({ cap: '#7fe8e2', capD: '#2c8a8e', spot: '#e8fffc', stem: '#cfe0ee', stemD: '#5a7090', grass: '#2f7480', grassD: '#15404e', glow: '#7fe8e2', sh: '#0a1020' }),
    () => fairyDoor({ root: '#4a4168', rootD: '#241e3a', rootL: '#6a5e8e', frame: '#3a3258', door: '#3e6a8e', doorD: '#1e3450', knob: '#ffd76a', win: '#fff2b0', glow: '#fff2b0', step: '#5a6a8a', grass: '#2f7480', grassD: '#15404e', fl: '#a8c0ff', flD: '#5a6aa8', fc: '#fff6cc', sh: '#0a1020' })]
};

// =====================================================================================
// PARTICLES (32x32 centred)
// =====================================================================================
const PARTS = {
  petal: () => svg(32, 32, pth('M16 28.5Q9 24 8.5 14Q8.5 5.5 13.2 4.2Q15 4.2 16 6Q17 4.2 18.8 4.2Q23.5 5.5 23.5 14Q23 24 16 28.5Z', '#ffc7d8', OL('#e58aa5', 1.4)) + pth('M10 14Q12 9 16 8', 'none', ` stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.7"`) + stk('M16 11Q15.4 19 16 25', '#f0a8bd', 1, op(0.7)) + ell(16, 24, 2.4, 1.8, '#fff0a8', op(0.7))),
  pollen: () => svg(32, 32, circ(16, 16, 12, 'url(#pg)') + circ(16, 16, 4.2, '#ffe07a', OL('#d9a830', 1)) + circ(14.8, 14.8, 1.4, '#ffffff', op(0.85)),
    rad('pg', [[0, '#ffe58a', 0.7], [0.5, '#ffe58a', 0.25], [1, '#ffe58a', 0]])),
  dew: () => svg(32, 32, circ(16, 18, 11, 'url(#dg)') + pth('M16 7Q22 15 22 19.5Q22 25 16 25Q10 25 10 19.5Q10 15 16 7Z', '#dff2ff', OL('#7ab0dc', 1.4) + op(0.95)) +
    ell(13.6, 18.5, 1.8, 3, '#ffffff') + circ(18.5, 21.5, 1, '#ffffff', op(0.8)), rad('dg', [[0, '#ffffff', 0.55], [1, '#cfe8ff', 0]])),
  bluepetal: () => svg(32, 32, pth('M8 10Q16 3 24 10L25 22Q21 20 19.5 24Q16 21 12.5 24Q11 20 7 22Z', '#9fb6ff', OL('#5a6fc0', 1.5)) +
    pth('M11 11Q15 7.5 19 8.5', 'none', ` stroke="#e6ecff" stroke-width="2" stroke-linecap="round" opacity="0.85"`) + stk('M16 6V3.5', '#4f8a5a', 1.6)),
  leaf: () => svg(32, 32, `<g${rot(-35, 16, 16)}>` + pth('M4 16Q9 7 17 7Q24 7 29 16Q24 25 17 25Q9 25 4 16Z', '#eab03a', OL('#93621a', 1.6)) +
    pth('M4 16L2 16', 'none', OL('#7a5014', 2)) + stk('M3 16L27 16M12 16L9 11M12 16L9 21M18 16L16 10.5M18 16L16 21.5M23 16L22 12M23 16L22 20', '#b07a1e', 1.1) +
    pth('M9 12Q14 8.5 19 9', 'none', ` stroke="#ffe29a" stroke-width="1.8" stroke-linecap="round" opacity="0.8"`) + '</g>'),
  firefly: () => svg(32, 32, circ(16, 16, 15.5, 'url(#fg)') + circ(16, 16, 4.2, '#f2ff9a', op(0.95)) + circ(16, 16, 2.2, '#ffffff'),
    rad('fg', [[0, '#e6ff7a', 0.85], [0.3, '#c8f060', 0.45], [0.65, '#a8e050', 0.14], [1, '#a8e050', 0]])),
  glint: () => svg(32, 32, circ(16, 16, 9, 'url(#gg)') + pth(star4(16, 16, 14, 2.2), '#fff8e0') + pth(star4(16, 16, 7, 1.4), '#ffffff', rot(45, 16, 16) + op(0.8)) + circ(16, 16, 2, '#ffffff'),
    rad('gg', [[0, '#fff2c0', 0.7], [1, '#fff2c0', 0]])),
  sparkle: () => svg(32, 32, pth(star4(16, 16, 15, 2.8), '#ffd54a', OL('#c98d10', 1.2)) + pth(star4(16, 16, 8, 1.6), '#fff6c8') + circ(16, 16, 2.4, '#ffffff')),
  ripple: () => svg(32, 32, `<path d="M26.4 10A12 12 0 1 1 9 6.3" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity="0.92"/>` +
    `<path d="M22 22.5A8.5 8.5 0 0 1 8.6 12" fill="none" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round" opacity="0.45"/>`),
  shell: () => svg(32, 32, pth('M5 14L9 10L12 14L16 9L19.5 13.5L23 9.5L27 14Q28 24 16 26Q4 24 5 14Z', '#fffaf0', OL('#cfc2a8', 1.6)) +
    pth('M8 17Q9 23 15 24', 'none', ` stroke="#e8dcc4" stroke-width="2.4" stroke-linecap="round"`) + pth('M21 15Q24 16 24 19', 'none', ` stroke="#ffffff" stroke-width="1.6" stroke-linecap="round"`)),
  feather: () => {   // a fluffy little down feather: soft plume with wispy edges and a thin curved quill
    let o = pth('M8 27Q6 18 12 11Q18 4 26 4Q27 11 22 18Q17 25 8 27Z', '#ffffff', OL('#cfd0e2', 1.3));
    for (let i = 0; i < 5; i++) { const t = 0.25 + i * 0.15, x = 8 + 17 * t, y = 27 - 22 * t; o += stk(`M${f(x)} ${f(y)}q${f(-4 - i * 0.4)} ${f(-1)} ${f(-6 - i * 0.3)} ${f(-5)}`, '#e8e8f4', 1.1) + stk(`M${f(x)} ${f(y)}q${f(2)} ${f(3)} ${f(6)} ${f(3.5)}`, '#e8e8f4', 1.1); }
    o += stk('M6 30Q11 20 24 6', '#bfc2d8', 1.4) + pth('M12 12Q15 8 20 6.5', 'none', ` stroke="#ffffff" stroke-width="2" stroke-linecap="round"`);
    o += circ(6.5, 24.5, 1.6, '#ffffff', OL('#d8d8e8', 0.6)) + circ(25, 14, 1.3, '#ffffff', OL('#d8d8e8', 0.6));
    return svg(32, 32, o); }
};

// =====================================================================================
// WRITE
// =====================================================================================
function writeAll() {
const LEVELS = ['ring', 'brook', 'hollow', 'glade'];
const SEEDS = { ring: 11, brook: 23, hollow: 37, glade: 53 };
const bdir = path.join(OUT, 'biomes'), pdir = path.join(OUT, 'particles');
for (const old of ['moon', 'mars', 'saturn', 'neptune']) fs.rmSync(path.join(bdir, old), { recursive: true, force: true });
for (const old of ['dust', 'seed', 'ringbit', 'snow', 'streak', 'wisp']) fs.rmSync(path.join(pdir, old + '.svg'), { force: true });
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
}
if (require.main === module) writeAll();
module.exports = { PAL };
