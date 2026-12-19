// Gizmo's Apple Splash: environment art generator — the four floors of the Ember Lighthouse (a tiki lighthouse on the
// slope of Old Ember, a sleepy friendly volcano) + hatch ends + particles.
// Writes original, hand-authored SVGs (deterministic). No <text>, fonts, scripts, <image> or external refs.
// Usage: node gen.js [assetsDir]
// Contract: docs/DESIGN.md §2, §3, §4.1 (dock_gap), §4.2, §4.3.
//  - levels/<lvl>/sky.svg    960x200 opaque, tiles in x. What you see from the balcony (sky, sea, Old Ember, frame).
//  - levels/<lvl>/far.svg    960x200 transparent, tiles in x. Props along the back, bottom ≈ y165.
//  - levels/<lvl>/dock.svg   960x80  transparent above y4; balcony top at y10 (= SURFACE_Y), front to ≈ y50,
//                            posts every 160 px (x = 80 + 160k) down to ≈ y65.
//  - levels/<lvl>/water.svg  960x400 opaque, soft only (stretched once to W x (H-170)).
//  - levels/<lvl>/reef.svg   960x320 transparent, pool bed top ≈ y286 (= FLOOR_Y), x 320–640 kept ≤ 60 px tall.
//  - dock_gap.svg 96x80 (gap x 16..80, svg y10 = SURFACE_Y), particles/*.svg 32x32.
// Tileability: every edge-crossing shape is emitted again at ±960 (wrap); every wavy edge is a sum of sines with whole
// periods over 960 px (prof), so the first and last sample are identical. Repeating patterns use periods dividing 960.
// Colour rule: red / lime / yellow / gold are the apples' colours and violet is Snippy the crab's. They may appear above
// the balcony, but under water everything is muted toward the water colour, and the calm play column (reef x 320–640)
// holds only sand, pebbles, shells and low blue-teal grass.
const fs = require('fs');
const path = require('path');
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../game/assets/default'));
const W = 960;
const f = n => (Math.round(n * 10) / 10).toString();

// ---------- helpers ----------
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const svg = (w, h, body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const toHex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = hex(a), B = hex(b); return toHex(A.map((v, i) => v + (B[i] - v) * t)); };
const dark = (c, t = 0.42) => mix(c, '#1f1a2e', t);   // outline / shade: a deep plum-navy tone of the fill, never black
const lite = (c, t = 0.35) => mix(c, '#ffffff', t);
const OL = (c, w = 3) => ` stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
const circ = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${extra}/>`;
const ell = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${extra}/>`;
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}"${extra}/>`;
const pth = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const stk = (d, col, w, extra = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const stops = s => s.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a !== undefined ? ` stop-opacity="${a}"` : ''}/>`).join('');
const rad = (id, s, extra = '') => `<radialGradient id="${id}"${extra}>${stops(s)}</radialGradient>`;
const lin = (id, s, x1 = 0, y1 = 0, x2 = 0, y2 = 1, extra = '') => `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"${extra}>${stops(s)}</linearGradient>`;
const star5 = (cx, cy, R, r, rot = -90) => { let d = ''; for (let i = 0; i < 10; i++) { const a = (rot + i * 36) * Math.PI / 180, q = i % 2 ? r : R; d += (i ? 'L' : 'M') + f(cx + Math.cos(a) * q) + ' ' + f(cy + Math.sin(a) * q); } return d + 'Z'; };
const twinkle = (cx, cy, R, k = 0.22) => { // 4-point concave sparkle
  let d = '';
  for (let i = 0; i < 4; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 2, b = a + Math.PI / 2;
    const x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R, nx = cx + Math.cos(b) * R, ny = cy + Math.sin(b) * R;
    const m = a + Math.PI / 4, qx = cx + Math.cos(m) * R * k, qy = cy + Math.sin(m) * R * k;
    d += (i ? '' : `M${f(x)} ${f(y)}`) + `Q${f(qx)} ${f(qy)} ${f(nx)} ${f(ny)}`;
  }
  return d + 'Z';
};
// emit fn(X) for every horizontal copy (x, x±960) whose [X-rr, X+rr] touches the tile
const wrap = (x, rr, fn) => [-W, 0, W].map(dx => x + dx).filter(X => X + rr > 0 && X - rr < W).map(fn).join('');
// periodic profile: base + Σ a·sin(2π k x / 960 + p)  (k integer => seamless)
const prof = (base, terms) => x => base + terms.reduce((s, [a, k, p]) => s + a * Math.sin(2 * Math.PI * k * x / W + p), 0);
const profPath = (fy, yBottom, step = 6, x0 = 0, x1 = W) => { let d = `M${x0} ${yBottom}`; for (let x = x0; x <= x1 + 0.01; x += step) d += `L${f(x)} ${f(fy(x))}`; return d + `L${x1} ${yBottom}Z`; };
const profLine = (fy, step = 6, x0 = 0, x1 = W) => { let d = ''; for (let x = x0; x <= x1 + 0.01; x += step) d += (d ? 'L' : 'M') + f(x) + ' ' + f(fy(x)); return d; };
const write = (rel, s) => { const p = path.join(OUT, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };
const tr = (x, y, body, extra = '') => `<g transform="translate(${f(x)} ${f(y)})${extra}">${body}</g>`;
const grp = (body, extra) => `<g${extra}>${body}</g>`;
// place a prop once (string built once) and wrap its copies: identical on both sides of the seam
const placer = () => { let out = ''; const put = (x, rr, s) => { out += wrap(x, rr, X => tr(X - x, 0, s)); }; return { put, get: () => out }; };

// quadratic Bézier sample + a ribbon (leaf / trunk) built around it; wfn(t, i) = half width
const bez = (C, Q, T, t) => { const u = 1 - t; return [u * u * C[0] + 2 * u * t * Q[0] + t * t * T[0], u * u * C[1] + 2 * u * t * Q[1] + t * t * T[1]]; };
function ribbon(C, Q, T, wfn, n = 20, wfnR) {
  const L = [], R = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = bez(C, Q, T, t), a = bez(C, Q, T, Math.max(0, t - 0.01)), b = bez(C, Q, T, Math.min(1, t + 0.01));
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    const wl = wfn(t, i), wr = (wfnR || wfn)(t, i);
    L.push([p[0] + nx * wl, p[1] + ny * wl]); R.push([p[0] - nx * wr, p[1] - ny * wr]);
  }
  return 'M' + L.map(p => f(p[0]) + ' ' + f(p[1])).join('L') + 'L' + R.reverse().map(p => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z';
}
const qline = (C, Q, T) => `M${f(C[0])} ${f(C[1])}Q${f(Q[0])} ${f(Q[1])} ${f(T[0])} ${f(T[1])}`;

// =====================================================================================
// PALETTES (one per floor of the Ember Lighthouse)
// =====================================================================================
const PAL = {
  cellar: { water: ['#7fe0e6', '#1f6f9a'], sand: '#f1dca6', sandSh: '#cfb27c', under: 0.4 },   // Lagoon Dock
  lobby: { water: ['#6fcfe0', '#1d5f8a'], sand: '#dccfae', sandSh: '#ad9f82', under: 0.42 },    // Banana Loft
  library: { water: ['#9adbe3', '#2f6f96'], sand: '#d3cabd', sandSh: '#a69c90', under: 0.4 },   // Hot-Spring Terrace
  rooftop: { water: ['#3b5fa8', '#0f1f4d'], sand: '#3a4676', sandSh: '#252e5a', under: 0.3 },   // Starry Lookout
};
const LVLS = Object.keys(PAL);

// =====================================================================================
// SHARED SCENERY PIECES
// =====================================================================================
function cloud(x, y, s, c, sh, op = 1) {
  const B = [[-30, 2, 13], [-14, -8, 17], [6, -13, 20], [25, -5, 15], [40, 3, 10]];
  let o = ell(x + 4 * s, y + 9 * s, 46 * s, 9 * s, sh, ' opacity="0.9"');
  for (const [dx, dy, r] of B) o += circ(x + dx * s, y + dy * s + 3 * s, r * s, sh);
  for (const [dx, dy, r] of B) o += circ(x + dx * s, y + dy * s, r * s, c);
  o += ell(x + 4 * s, y + 6 * s, 44 * s, 8 * s, c);
  o += ell(x - 2 * s, y - 16 * s, 9 * s, 4 * s, '#ffffff', ' opacity="0.7"');
  return grp(o, op < 1 ? ` opacity="${op}"` : '');
}
// Old Ember: a rounded, sleepy, friendly volcano (closed eyes, small smile). opts: {body, rim, slope, crater, glow, face}
function volcano(x, base, w, h, o) {
  const id = 'vc' + Math.round(x) + Math.round(base);
  const top = base - h, cw = w * 0.12;
  const d = `M${f(x - w / 2)} ${base}C${f(x - w * 0.3)} ${f(base - h * 0.3)} ${f(x - w * 0.19)} ${f(top + h * 0.04)} ${f(x - cw)} ${f(top)}`
    + `Q${f(x)} ${f(top + h * 0.09)} ${f(x + cw)} ${f(top)}C${f(x + w * 0.19)} ${f(top + h * 0.04)} ${f(x + w * 0.3)} ${f(base - h * 0.3)} ${f(x + w / 2)} ${base}Z`;
  let s = `<clipPath id="${id}"><path d="${d}"/></clipPath>`;
  let b = '';
  if (o.glow) b += ell(x, top, w * 0.4, h * 0.55, `url(#${o.glow})`);
  b += pth(d, o.body);
  let inner = '';
  // shaded right flank, light left flank
  inner += pth(`M${f(x + w * 0.02)} ${f(top + 2)}C${f(x + w * 0.12)} ${f(top + h * 0.3)} ${f(x + w * 0.16)} ${f(base - h * 0.3)} ${f(x + w * 0.1)} ${base}H${f(x + w / 2)}V${f(top)}Z`, o.shade, ' opacity="0.55"');
  inner += pth(`M${f(x - cw * 0.8)} ${f(top + 3)}C${f(x - w * 0.16)} ${f(top + h * 0.25)} ${f(x - w * 0.24)} ${f(base - h * 0.35)} ${f(x - w * 0.36)} ${f(base - h * 0.1)}`, 'none', OL(o.rim, 3) + ' opacity="0.6"');
  // gentle ridges
  for (const k of [-0.2, -0.07, 0.08, 0.21]) inner += stk(`M${f(x + k * w * 0.35)} ${f(top + h * 0.12)}Q${f(x + k * w * 0.7)} ${f(top + h * 0.5)} ${f(x + k * w * 1.25)} ${f(base - h * 0.18)}`, o.shade, 2, ' opacity="0.35"');
  // jungle on the lower slopes (soft scalloped edge)
  if (o.slope) {
    const sy = base - h * 0.34;
    let sd = `M${f(x - w / 2 - 4)} ${base + 4}V${f(sy + 8)}`;
    for (let i = 0; i < 12; i++) { const x0 = x - w / 2 + i * w / 12, x1 = x0 + w / 12, yy = sy + Math.abs(i - 5.5) * h * 0.012 + (i % 2) * 3; sd += `L${f(x0)} ${f(yy + 4)}Q${f((x0 + x1) / 2)} ${f(yy - 7)} ${f(x1)} ${f(yy + 4)}`; }
    inner += pth(sd + `V${base + 4}Z`, o.slope) + stk(`M${f(x - w * 0.3)} ${f(sy + 10)}q12 -6 24 -2`, lite(o.slope, 0.3), 2, ' opacity="0.6"');
  }
  // sleepy face
  if (o.face) {
    const fy = top + h * 0.42, ex = w * 0.075, er = w * 0.028, fc = o.face;
    inner += stk(`M${f(x - ex - er)} ${f(fy)}Q${f(x - ex)} ${f(fy + er * 0.9)} ${f(x - ex + er)} ${f(fy)}`, fc, Math.max(1.4, w * 0.008));
    inner += stk(`M${f(x + ex - er)} ${f(fy)}Q${f(x + ex)} ${f(fy + er * 0.9)} ${f(x + ex + er)} ${f(fy)}`, fc, Math.max(1.4, w * 0.008));
    inner += stk(`M${f(x - er * 0.8)} ${f(fy + er * 1.5)}Q${f(x)} ${f(fy + er * 2.3)} ${f(x + er * 0.8)} ${f(fy + er * 1.5)}`, fc, Math.max(1.2, w * 0.007));
    inner += ell(x - ex * 1.55, fy + er * 1.3, er * 1.0, er * 0.55, o.cheek || '#ff9fa8', ' opacity="0.45"') + ell(x + ex * 1.55, fy + er * 1.3, er * 1.0, er * 0.55, o.cheek || '#ff9fa8', ' opacity="0.45"');
  }
  b += `<g clip-path="url(#${id})">${inner}</g>`;
  b += ell(x, top + 1.5, cw * 0.9, h * 0.035 + 1, o.crater);
  if (o.lip) b += stk(`M${f(x - cw)} ${f(top)}Q${f(x)} ${f(top + h * 0.09)} ${f(x + cw)} ${f(top)}`, o.lip, 2.4);
  return { defs: s, body: b };
}
function palm(x, base, h, lean, pc) {
  const top = [x + lean, base - h], C = [x, base], Q = [x - lean * 0.3, base - h * 0.55];
  let o = ell(x, base, 20, 4, '#3a2a1a', ' opacity="0.18"');
  const trunk = ribbon(C, Q, top, t => 7.5 - 3.5 * t, 16);
  o += pth(trunk, pc.trunk, OL(dark(pc.trunk, 0.45), 2.4));
  for (let t = 0.06; t < 0.95; t += 0.075) { const p = bez(C, Q, top, t), w = 7.5 - 3.5 * t; o += stk(`M${f(p[0] - w)} ${f(p[1] + 1)}Q${f(p[0])} ${f(p[1] + 4)} ${f(p[0] + w)} ${f(p[1] + 1)}`, dark(pc.trunk, 0.25), 1.6, ' opacity="0.8"'); }
  o += stk(qline([x - 3, base - 6], [x - lean * 0.3 - 3, base - h * 0.55], [top[0] - 2, top[1] + 8]), lite(pc.trunk, 0.35), 1.8, ' opacity="0.7"');
  const frond = (a, L, col) => {
    const ca = Math.cos(a * Math.PI / 180), sa = Math.sin(a * Math.PI / 180);
    const T = [top[0] + ca * L, top[1] + sa * L + L * 0.38], Qf = [top[0] + ca * L * 0.55, top[1] + sa * L * 0.55 - L * 0.22];
    const side = ca >= 0 ? 1 : -1;
    const jag = (t, i) => (i % 2 ? 1.45 : 0.45) * 8 * Math.pow(Math.sin(Math.PI * Math.min(1, t)), 0.6);
    const smooth = t => 4 * Math.pow(Math.sin(Math.PI * t), 0.8);
    const dpath = side > 0 ? ribbon(top, Qf, T, smooth, 22, jag) : ribbon(top, Qf, T, jag, 22, smooth);
    return pth(dpath, col, OL(dark(col, 0.45), 1.8)) + stk(qline(top, Qf, T), lite(col, 0.35), 1.4, ' opacity="0.8"');
  };
  const back = [[-150, 0.62], [-25, 0.6], [-95, 0.42]], front = [[-175, 0.55], [-128, 0.66], [-55, 0.66], [-5, 0.56]];
  for (const [a, k] of back) o += frond(a, h * k, dark(pc.leaf, 0.18));
  o += circ(top[0] - 4, top[1] + 5, 4.6, pc.nut, OL(dark(pc.nut, 0.4), 1.4)) + circ(top[0] + 4, top[1] + 6, 4.4, pc.nut, OL(dark(pc.nut, 0.4), 1.4)) + circ(top[0], top[1] + 9, 4.2, dark(pc.nut, 0.1), OL(dark(pc.nut, 0.4), 1.4));
  for (const [a, k] of front) o += frond(a, h * k, pc.leaf);
  return o;
}
function bush(x, base, w, c) {
  let o = '';
  const B = [[-0.38, 0.45], [-0.12, 0.7], [0.16, 0.62], [0.38, 0.42]];
  for (const [dx, r] of B) o += circ(x + dx * w, base - r * w * 0.42, r * w * 0.42, c, OL(dark(c, 0.4), 2));
  o += rect(x - w * 0.55, base - w * 0.2, w * 1.1, w * 0.2, c);
  for (const [dx, r] of B) o += circ(x + dx * w - r * w * 0.12, base - r * w * 0.6, r * w * 0.12, lite(c, 0.3), ' opacity="0.7"');
  return o;
}
function catenary(x0, y0, x1, y1, sag, n = 16) { const pts = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + sag * 4 * t * (1 - t)]); } return pts; }
const ptsD = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L');

// =====================================================================================
// SKY 960x200 (opaque, tileable)
// =====================================================================================
function skyCellar() { // Lagoon Dock: bright morning, sea horizon, distant Old Ember with a tiny puff cloud
  const r = rng(11);
  let defs = lin('sk', [['0', '#5fc0f0'], ['0.35', '#93d8f8'], ['0.6', '#d6f3fb']])
    + rad('sun', [['0', '#fffbe8', 1], ['0.2', '#fff3c2', 0.75], ['0.55', '#fff3c2', 0.18], ['1', '#fff3c2', 0]])
    + lin('sea', [['0', '#63cfe0'], ['0.25', '#3db4d2'], ['1', '#2a92bf']]);
  let b = rect(0, 0, W, 200, 'url(#sk)');
  b += wrap(160, 150, X => circ(X, 40, 150, 'url(#sun)') + circ(X, 40, 22, '#fffbe6') + circ(X, 40, 17, '#ffffff', ' opacity="0.7"'));
  for (const [x, y, s, op] of [[40, 38, 0.95, 1], [310, 70, 0.7, 0.95], [470, 30, 1.05, 1], [880, 58, 0.8, 0.95], [760, 22, 0.55, 0.9]]) b += wrap(x, 60 * s, X => cloud(X, y, s, '#ffffff', '#cbe9f7', op));
  // distant islands
  b += wrap(110, 120, X => pth(`M${X - 110} 121Q${X - 50} 104 ${X} 108Q${X + 50} 103 ${X + 110} 121Z`, '#9ccbc6')) + wrap(110, 60, X => pth(`M${X - 30} 112q10 -10 18 -2`, 'none', OL('#bfe0d8', 1.6)));
  b += wrap(900, 70, X => pth(`M${X - 66} 121Q${X - 20} 110 ${X + 10} 112Q${X + 40} 110 ${X + 66} 121Z`, '#a5d2cb'));
  // Old Ember, hazy in the distance, with a tiny friendly puff
  const v = volcano(620, 124, 330, 92, { body: '#ac9fbc', shade: '#8e80a6', rim: '#d6ccdf', slope: '#8cc4ab', crater: '#857596', lip: '#c9bfd6', face: '#7c6c92', cheek: '#f0a3b4' });
  defs += v.defs; b += v.body;
  b += cloud(626, 20, 0.36, '#ffffff', '#e3eef6') + cloud(648, 7, 0.22, '#ffffff', '#e3eef6', 0.85);
  // sea
  b += rect(0, 120, W, 80, 'url(#sea)');
  b += stk(`M0 120.5H${W}`, '#f2fdff', 1.6, ' opacity="0.9"');
  for (let i = 0; i < 50; i++) { const x = r() * W, y = 124 + Math.pow(r(), 1.3) * 60, l = 4 + r() * 12 * (y - 110) / 60; b += wrap(x, l, X => stk(`M${f(X - l / 2)} ${f(y)}H${f(X + l / 2)}`, '#ffffff', 1.4, ` opacity="${f(0.35 + r() * 0.4)}"`)); }
  b += wrap(160, 50, X => ell(X, 126, 40, 3, '#fff8dc', ' opacity="0.6"') + ell(X, 133, 26, 2, '#fff8dc', ' opacity="0.45"'));
  return svg(W, 200, b, defs);
}
function bananaLeaf(C, Q, T, w, col, tears, r) {
  const ol = dark(col, 0.45);
  const d = ribbon(C, Q, T, t => w * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.06)), 0.55), 26);
  let o = pth(d, col, OL(ol, 2.2));
  // lighter half
  o += pth(ribbon(C, Q, T, t => w * 0.92 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.06)), 0.55), 26, () => 0), lite(col, 0.14), ' opacity="0.9"');
  // side veins
  for (let t = 0.12; t < 0.92; t += 0.07) {
    const p = bez(C, Q, T, t), a = bez(C, Q, T, t - 0.01), b2 = bez(C, Q, T, t + 0.01), dx = b2[0] - a[0], dy = b2[1] - a[1], l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l;
    const ww = w * 0.85 * Math.pow(Math.sin(Math.PI * (t * 0.92 + 0.06)), 0.55);
    for (const k of [1, -1]) o += stk(`M${f(p[0])} ${f(p[1])}L${f(p[0] + nx * ww * k + dx / l * ww * 0.5)} ${f(p[1] + ny * ww * k + dy / l * ww * 0.5)}`, dark(col, 0.15), 1, ' opacity="0.45"');
  }
  // tears (the classic split banana-leaf edge)
  for (const [t, k] of tears) {
    const p = bez(C, Q, T, t), a = bez(C, Q, T, t - 0.01), b2 = bez(C, Q, T, t + 0.01), dx = b2[0] - a[0], dy = b2[1] - a[1], l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l;
    const ww = w * Math.pow(Math.sin(Math.PI * (t * 0.92 + 0.06)), 0.55);
    o += stk(`M${f(p[0] + nx * ww * k * 1.05 + dx / l * ww * 0.6)} ${f(p[1] + ny * ww * k * 1.05 + dy / l * ww * 0.6)}L${f(p[0] + nx * ww * k * 0.3)} ${f(p[1] + ny * ww * k * 0.3)}`, ol, 2.4);
  }
  o += stk(qline(C, Q, T), '#d8f0a8', 2.6) + stk(qline(C, Q, T), dark(col, 0.1), 0.8, ' opacity="0.5"');
  return o;
}
function skyLobby() { // Banana Loft: soft green-gold sky through big banana leaves, lighthouse stripes on the frame
  const r = rng(23);
  let defs = lin('sk', [['0', '#b4e4cf'], ['0.4', '#d8f0c2'], ['0.72', '#f6eaa8'], ['1', '#fbe2a0']])
    + rad('gl', [['0', '#fff8d0', 0.9], ['0.5', '#fff2b8', 0.35], ['1', '#fff2b8', 0]]);
  let b = rect(0, 0, W, 200, 'url(#sk)');
  b += wrap(480, 260, X => ell(X, 112, 260, 90, 'url(#gl)'));
  // distant jungle canopies: |sin| bumps with whole periods (seamless)
  const can = (base, a, k, p, extra) => x => base - a * Math.abs(Math.sin(Math.PI * k * x / W + p)) + extra(x);
  const c1 = can(104, 16, 11, 0.4, prof(0, [[5, 3, 1.1], [3, 7, 0.2]])), c2 = can(124, 12, 17, 1.3, prof(0, [[4, 4, 2.2], [2, 9, 0.7]]));
  b += pth(profPath(c1, 200, 4), '#bfe0b0') + stk(profLine(c1, 4), '#d8eec8', 2, ' opacity="0.8"');
  b += pth(profPath(c2, 200, 4), '#9fd09a') + stk(profLine(c2, 4), '#bfe4b0', 2, ' opacity="0.8"');
  // a distant palm or two on the canopy line
  // butterflies far away (tiny)
  for (const [x, y, c] of [[300, 60, '#ffb07a'], [820, 48, '#8fd0ff']]) b += wrap(x, 10, X => pth(`M${X} ${y}q-6 -7 -8 -1q2 4 8 1zM${X} ${y}q6 -7 8 -1q-2 4 -8 1z`, c, OL(dark(c, 0.4), 0.8)));
  // frame: top beam + two lighthouse-striped pillars (period 480)
  for (const px of [240, 720]) {
    let o = rect(px - 15, 0, 30, 200, '#fff4e6', OL('#9a5a4a', 2.4));
    for (let y = 18; y < 200; y += 40) o += rect(px - 15, y, 30, 20, '#e2665c');
    o += rect(px + 5, 0, 10, 200, '#1f1a2e', ' opacity="0.12"') + rect(px - 11, 0, 4, 200, '#ffffff', ' opacity="0.45"');
    o += stk(`M${px - 15} 0V200M${px + 15} 0V200`, '#9a5a4a', 2.4);
    b += o;
  }
  // banana leaves hanging in through the window from the eaves
  const LV = [[40, 1, 118, '#5cb85c'], [400, 1, 96, '#64bf62'], [600, -1, 110, '#58b25a'], [930, -1, 104, '#4ea85a']];
  for (const [x, dir, L, col] of LV) {
    const C = [x, 4], Q = [x + dir * L * 0.75, 14], T = [x + dir * L * 0.52, L * 0.9];
    const s = bananaLeaf(C, Q, T, 20, col, [[0.35, 1], [0.55, -1], [0.72, 1]], r);
    b += wrap(x, L + 30, X => tr(X - x, 0, s));
  }
  b += rect(0, 0, W, 12, '#b98652') + rect(0, 10, W, 4, '#8a5c36') + rect(0, 2, W, 3, '#dcae78', ' opacity="0.8"');
  for (let x = 0; x < W; x += 48) b += circ(x + 24, 7, 1.6, '#7a4f2c');
  return svg(W, 200, b, defs);
}
function skyLibrary() { // Hot-Spring Terrace: warm peach-pink sunset sky, steam haze, warm rocks
  const r = rng(37);
  let defs = lin('sk', [['0', '#ee9aae'], ['0.3', '#f7b3a6'], ['0.58', '#ffd0a2'], ['0.78', '#ffe2b4']])
    + rad('sun', [['0', '#fff6d8', 1], ['0.18', '#ffe8b8', 0.8], ['0.5', '#ffd8a0', 0.25], ['1', '#ffd8a0', 0]])
    + rad('st', [['0', '#ffffff', 0.55], ['1', '#ffffff', 0]]);
  let b = rect(0, 0, W, 200, 'url(#sk)');
  b += wrap(300, 190, X => circ(X, 104, 190, 'url(#sun)') + circ(X, 104, 30, '#fff1c8') + circ(X, 104, 24, '#fff8e2', ' opacity="0.8"'));
  // long sunset clouds
  for (const [x, y, w] of [[90, 34, 120], [470, 22, 150], [720, 52, 110], [880, 26, 80], [560, 66, 70]]) b += wrap(x, w + 10, X => ell(X, y + 3, w, 7, '#f6a7a8', ' opacity="0.8"') + ell(X - w * 0.1, y, w * 0.85, 7, '#fcc6bc') + ell(X - w * 0.2, y - 2, w * 0.45, 3, '#ffe6cc', ' opacity="0.85"'));
  // birds
  for (const [x, y, s] of [[200, 58, 1], [222, 66, 0.8], [640, 40, 0.9], [662, 48, 0.7]]) b += wrap(x, 10, X => stk(`M${f(X - 6 * s)} ${f(y - 2 * s)}Q${f(X - 3 * s)} ${f(y - 5 * s)} ${X} ${y}Q${f(X + 3 * s)} ${f(y - 5 * s)} ${f(X + 6 * s)} ${f(y - 2 * s)}`, '#a8637a', 1.6));
  // distant mountains, then warm rock terraces
  const m1 = prof(98, [[12, 2, 0.6], [8, 5, 2.1], [4, 11, 0.4]]);
  b += pth(profPath(m1, 200, 4), '#e2a2a6', ' opacity="0.85"');
  const m2 = prof(122, [[7, 3, 1.4], [4, 7, 0.1], [2, 16, 2.4]]);
  b += pth(profPath(m2, 200, 4), '#c98580') + stk(profLine(m2, 4), '#e8aa98', 2, ' opacity="0.8"');
  // terrace ledges: flat light lips on the rock
  for (const [x, w] of [[120, 90], [430, 120], [760, 100]]) { const y = m2(x) + 8; b += wrap(x, w / 2 + 4, X => rect(X - w / 2, y, w, 6, '#e9b2a0', ' rx="3"') + rect(X - w / 2 + 4, y + 6, w - 8, 10, '#a86e70', ' opacity="0.5" rx="3"') + ell(X, y + 2, w * 0.35, 1.6, '#e8f6f2', ' opacity="0.6"')); }
  // steam haze rising from the springs
  for (let i = 0; i < 10; i++) { const x = i * 96 + r() * 40, y = 112 + r() * 30, w = 60 + r() * 40; b += wrap(x, w, X => ell(X, y, w, 16 + r() * 8, 'url(#st)')); }
  for (const [x, y] of [[140, 80], [470, 70], [790, 86]]) b += wrap(x, 30, X => stk(`M${X} ${y + 40}q-10 -12 0 -22t0 -22`, '#ffffff', 5, ' opacity="0.35"') + stk(`M${X + 12} ${y + 44}q-8 -10 0 -18t0 -18`, '#ffffff', 4, ' opacity="0.25"'));
  b += rect(0, 150, W, 50, '#a46a68');
  return svg(W, 200, b, defs);
}
function skyRooftop() { // Starry Lookout: deep navy night, stars, a soft moon, Old Ember glowing gently orange at the top
  const r = rng(53);
  let defs = lin('sk', [['0', '#0a1234'], ['0.45', '#16235a'], ['0.62', '#24346f']])
    + rad('mn', [['0', '#fff6dc', 0.6], ['0.3', '#e8ecff', 0.18], ['1', '#e8ecff', 0]])
    + rad('vg', [['0', '#ffb86a', 0.85], ['0.35', '#ff9a5a', 0.35], ['1', '#ff9a5a', 0]])
    + rad('mw', [['0', '#c8d4ff', 0.18], ['1', '#c8d4ff', 0]])
    + lin('sea', [['0', '#243a78'], ['1', '#122454']]);
  let b = rect(0, 0, W, 200, 'url(#sk)');
  // a faint milky band
  b += wrap(480, 480, X => ell(X, 40, 420, 26, 'url(#mw)'));
  // stars
  for (let i = 0; i < 120; i++) { const x = r() * W, y = Math.pow(r(), 1.3) * 118, s = 0.5 + r() * 1.1, c = r() < 0.15 ? '#ffe9c4' : r() < 0.3 ? '#cfe2ff' : '#ffffff'; b += wrap(x, 3, X => circ(X, y, s, c, ` opacity="${f(0.5 + r() * 0.5)}"`)); }
  for (let i = 0; i < 12; i++) { const x = r() * W, y = 8 + r() * 90, R = 3.5 + r() * 3; b += wrap(x, R + 1, X => pth(twinkle(X, y, R, 0.2), '#fffbe8', ' opacity="0.95"')); }
  // the moon
  b += wrap(820, 110, X => circ(X, 44, 110, 'url(#mn)') + circ(X, 44, 21, '#fff4d6', OL('#e2d2a8', 1.6)) + circ(X - 6, 39, 4, '#efdfb6', ' opacity="0.8"') + circ(X + 7, 50, 3, '#efdfb6', ' opacity="0.8"') + circ(X + 4, 34, 2, '#efdfb6', ' opacity="0.7"') + pth(`M${X - 15} 48A16 16 0 0 0 ${X + 6} 62`, 'none', OL('#ffffff', 1.4) + ' opacity="0.5"'));
  // Old Ember asleep, a warm glow at the crater, a soft puff and little Zs
  const v = volcano(290, 132, 300, 96, { body: '#2f2b5e', shade: '#211d47', rim: '#52508c', slope: '#253d55', crater: '#ffb070', lip: '#ffd59a', face: '#6e6aa8', cheek: '#ff9aa0', glow: 'vg' });
  defs += v.defs; b += v.body;
  b += ell(290, 36, 30, 3, '#ffcf8a', ' opacity="0.55"');
  b += cloud(298, 26, 0.32, '#8e7fae', '#6e5f92', 0.75) + ell(296, 31, 14, 3, '#ffb070', ' opacity="0.35"');
  for (const [x, y, s] of [[340, 30, 4], [352, 18, 5.5], [366, 4, 7]]) b += stk(`M${x - s} ${y - s}H${x + s}L${x - s} ${y + s}H${x + s}`, '#c8ccff', 1.6, ' opacity="0.7"');
  // sea with moon path + warm glimmer under the volcano
  b += rect(0, 128, W, 72, 'url(#sea)') + stk(`M0 128.5H${W}`, '#5a74b8', 1.4, ' opacity="0.8"');
  for (let i = 0; i < 16; i++) { const y = 133 + i * 4, l = 30 - i * 1.2 + r() * 8; b += wrap(820, l, X => stk(`M${f(X - l / 2 + (r() - 0.5) * 8)} ${y}h${f(l)}`, '#fff2cc', 1.6, ` opacity="${f(0.75 - i * 0.035)}"`)); }
  for (let i = 0; i < 6; i++) { const y = 134 + i * 5, l = 16 - i * 2; b += stk(`M${290 - l / 2} ${y}h${l}`, '#ffb070', 1.4, ` opacity="${f(0.55 - i * 0.07)}"`); }
  for (let i = 0; i < 26; i++) { const x = r() * W, y = 134 + r() * 50; b += wrap(x, 6, X => stk(`M${f(X - 4)} ${f(y)}h8`, '#7d93d0', 1.2, ' opacity="0.45"')); }
  return svg(W, 200, b, defs);
}

// =====================================================================================
// FAR 960x200 (transparent, tileable): things along the back, bottom ≈ y165.
// =====================================================================================
const BASE = 165;
const shadow = (x, w, y = BASE) => ell(x, y, w, 4, '#1f1a2e', ' opacity="0.2"');
function woodPost(x, top, c = '#a8784a', w = 10) {
  const ol = dark(c, 0.45);
  return rect(x - w / 2, top, w, BASE - top, c, OL(ol, 2) + ' rx="3"') + ell(x, top + 1, w / 2, 2.4, lite(c, 0.3), OL(ol, 1.4)) + rect(x - w / 2 + 2, top + 5, 2, BASE - top - 8, '#ffffff', ' opacity="0.3"')
    + stk(`M${x - w / 2} ${top + 10}l${w} 3M${x - w / 2} ${top + 14}l${w} 3`, '#c9a46a', 1.6);
}
function hut(x) { // beach hut on stilts with a thatched roof
  const wall = '#e7c48e', ol = '#8a5e34';
  let o = shadow(x, 54);
  for (const dx of [-36, -12, 12, 36]) o += rect(x + dx - 3, 118, 6, BASE - 118, '#a8784a', OL(ol, 1.6));
  o += rect(x - 46, 110, 92, 8, '#c9955e', OL(ol, 2)) + stk(`M${x - 44} 114H${x + 44}`, '#e8bd84', 1.2);
  o += rect(x - 40, 70, 80, 42, wall, OL(ol, 2.2));
  for (let dx = -32; dx <= 32; dx += 10) o += stk(`M${x + dx} 72V110`, '#c9a06a', 1.4, ' opacity="0.8"');
  o += rect(x - 30, 80, 20, 16, '#5fb7c8', OL(ol, 2) + ' rx="3"') + stk(`M${x - 20} 80V96M${x - 30} 88H${x - 10}`, ol, 1.4) + stk(`M${x - 27} 84l5 -2`, '#ffffff', 1.4, ' opacity="0.8"');
  o += pth(`M${x + 6} 112V86Q${x + 17} 78 ${x + 28} 86V112Z`, '#7fc3c2', OL(ol, 2)) + circ(x + 24, 99, 1.6, '#f2c95a');
  // flower box
  o += rect(x - 33, 96, 26, 5, '#b98652', OL(ol, 1.2)) + circ(x - 28, 95, 2.4, '#ff9fae') + circ(x - 20, 94, 2.4, '#ffffff') + circ(x - 13, 95, 2.4, '#ff9fae');
  // thatch roof
  const roof = `M${x - 58} 76Q${x - 30} 70 ${x} 40Q${x + 30} 70 ${x + 58} 76Q${x + 30} 82 ${x} 78Q${x - 30} 82 ${x - 58} 76Z`;
  o += pth(roof, '#e0b45e', OL('#9a7434', 2.4));
  for (let i = -5; i <= 5; i++) o += stk(`M${x + i * 4} 44Q${x + i * 8} 62 ${x + i * 10.5} 78`, '#b88c3e', 1.2, ' opacity="0.8"');
  for (let i = 0; i < 12; i++) { const dx = -54 + i * 9.8; o += stk(`M${f(x + dx)} ${f(76 + (Math.abs(dx) < 30 ? 2 : 0))}l1 6`, '#b88c3e', 1.6); }
  o += stk(`M${x - 20} 58Q${x} 50 ${x + 6} 46`, '#f6d68c', 2, ' opacity="0.8"');
  // a little ladder
  o += stk(`M${x + 50} 118L${x + 58} ${BASE}M${x + 60} 116L${x + 68} ${BASE - 2}`, '#a8784a', 2.6);
  for (let k = 1; k < 4; k++) o += stk(`M${x + 50 + k * 2} ${118 + k * 11}h10`, '#a8784a', 2);
  return o;
}
function ropeFence(xs, top, sag) {
  let o = '';
  for (let i = 0; i + 1 < xs.length; i++) { const pts = catenary(xs[i], top + 6, xs[i + 1], top + 6, sag); o += stk(ptsD(pts), '#8a6638', 3.2) + stk(ptsD(pts), '#d9b87a', 1.6, ' stroke-dasharray="3 2"'); }
  for (const x of xs) o += shadow(x, 8) + woodPost(x, top);
  return o;
}
function farCellar() {
  const P = placer();
  const pc = { trunk: '#c49464', leaf: '#4fae5a', nut: '#8a5a34' };
  // a soft sandy beach along the back
  const sand = prof(140, [[3, 2, 0.4], [2, 5, 1.2], [1, 11, 0.3]]);
  let b = pth(profPath(sand, 200, 6), '#f4dfaa') + stk(profLine(sand, 6), '#fff2cc', 2.4) + stk(profLine(x => sand(x) + 3, 6), '#e8f8f6', 1.4, ' opacity="0.7"');
  b += pth(profPath(x => sand(x) + 14, 200, 6), '#e8cc90', ' opacity="0.6"');
  P.put(70, 110, palm(70, 160, 128, 18, pc) + bush(90, 160, 46, '#5eb26a'));
  P.put(230, 80, hut(230));
  P.put(410, 60, ropeFence([340, 410, 480], 120, 10) + grp(circ(470, 120, 9, '#ff9a6a', OL('#b8603a', 1.8)) + stk('M462 116l16 8M462 124l16 -8', '#ffffff', 2.4), ''));
  P.put(600, 90, palm(600, 160, 116, -22, pc) + palm(656, 162, 84, 10, { ...pc, leaf: '#5bb860' }) + bush(628, 162, 40, '#56a866'));
  P.put(770, 60, ropeFence([730, 800], 124, 8) + bush(820, 162, 30, '#5eb26a'));
  P.put(900, 110, palm(900, 160, 140, -14, pc));
  // shells and a starfish on the sand
  for (const [x, c] of [[160, '#ffd0c0'], [520, '#fff0d6'], [700, '#ffc6a8']]) P.put(x, 8, pth(`M${x - 5} 150Q${x} 140 ${x + 5} 150Z`, c, OL(dark(c, 0.35), 1.2)));
  P.put(540, 10, pth(star5(540, 148, 6, 2.8, -80), '#ffa27a', OL('#c0643e', 1.2)));
  return svg(W, 200, b + P.get());
}
function bananaPlant(x, h, r, flip = 1) {
  const pot = '#b97c4e', pol = dark(pot, 0.45);
  const top = [x + flip * 4, BASE - h];
  let o = shadow(x, 26);
  // back leaves
  const leaf = (a, L, w, col) => { const ca = Math.cos(a * Math.PI / 180), sa = Math.sin(a * Math.PI / 180); const T = [top[0] + ca * L, top[1] + sa * L + L * 0.32], Q = [top[0] + ca * L * 0.6, top[1] + sa * L * 0.6 - L * 0.3]; return bananaLeaf(top, Q, T, w, col, [[0.4, 1], [0.62, -1]], r); };
  o += leaf(-160 * flip + (flip < 0 ? 180 : 0) - 0, h * 0.75, 14, '#4a9e56');
  o += leaf(flip > 0 ? -30 : -150, h * 0.8, 15, '#4a9e56');
  // stem
  o += pth(ribbon([x, BASE - 20], [x + flip * 2, BASE - h * 0.5], top, t => 8 - 3 * t, 12), '#a7b86c', OL('#5f7040', 2));
  o += stk(qline([x - 3, BASE - 24], [x + flip * 2 - 3, BASE - h * 0.5], [top[0] - 2, top[1] + 6]), '#d4e0a0', 1.6, ' opacity="0.8"');
  // bunch of bananas + the maroon bud
  const bx = top[0] + flip * 14, by = top[1] + 22;
  o += stk(`M${top[0]} ${top[1] + 8}Q${bx} ${top[1] + 6} ${bx} ${by - 6}`, '#7d9a52', 3);
  for (let row = 0; row < 3; row++) for (let k = -2; k <= 2; k++) {
    const cx = bx + k * 4.2, cy = by + row * 9;
    o += pth(`M${f(cx)} ${f(cy)}q${f(-6 - Math.abs(k))} 4 ${f(-3 + k)} 12q${f(3 + Math.abs(k))} -4 ${f(4 - k * 0.5)} -12Z`, '#ffd84a', OL('#b88a20', 1.2));
  }
  o += stk(`M${bx} ${by + 26}V${by + 34}`, '#7d9a52', 2) + pth(`M${bx} ${by + 33}q-6 6 0 16q6 -10 0 -16Z`, '#b0445e', OL('#6e2a3e', 1.4));
  // front leaves
  o += leaf(flip > 0 ? -95 : -85, h * 0.62, 13, '#5cb85c');
  o += leaf(flip > 0 ? 5 : 175, h * 0.6, 13, '#58b25a');
  // woven planter
  o += pth(`M${x - 22} ${BASE - 26}H${x + 22}L${x + 17} ${BASE - 1}H${x - 17}Z`, pot, OL(pol, 2.2));
  for (let y = BASE - 21; y < BASE - 2; y += 5) o += stk(`M${x - 20} ${y}H${x + 20}`, dark(pot, 0.2), 1.2, ' opacity="0.6" stroke-dasharray="4 2"');
  o += rect(x - 24, BASE - 30, 48, 6, lite(pot, 0.15), OL(pol, 2) + ' rx="3"');
  return o;
}
function hangingVine(x, len, c, r) {
  let o = '';
  const pts = []; for (let y = 0; y <= len; y += 6) pts.push([x + Math.sin(y / 18 + x) * 5, y]);
  o += stk(ptsD(pts), dark(c, 0.3), 2.2);
  pts.forEach((p, i) => { if (i < 1 || i % 2) return; const k = (i / 2) % 2 ? 1 : -1; o += pth(`M${f(p[0])} ${f(p[1])}q${k * 8} -4 ${k * 9} 4q-${k * 4} 5 -${k * 9} -4Z`, i % 4 ? c : lite(c, 0.15), OL(dark(c, 0.4), 1.1)); });
  return o;
}
function hammock(x0, x1) {
  let o = woodPost(x0, 70, '#9a6a40', 12) + woodPost(x1, 70, '#9a6a40', 12) + shadow(x0, 8) + shadow(x1, 8);
  const mid = (x0 + x1) / 2;
  o += stk(`M${x0} 82L${x0 + 22} 108M${x1} 82L${x1 - 22} 108`, '#d9b87a', 2) + stk(`M${x0} 82L${x0 + 22} 116M${x1} 82L${x1 - 22} 116`, '#d9b87a', 1.4);
  const d = `M${x0 + 22} 106Q${mid} 150 ${x1 - 22} 106L${x1 - 22} 118Q${mid} 162 ${x0 + 22} 118Z`;
  o += pth(d, '#7fd0c8', OL('#3f8a86', 2));
  for (const k of [0.25, 0.5, 0.75]) { const xx = x0 + 22 + (x1 - x0 - 44) * k; o += stk(`M${f(xx)} ${f(106 + 44 * 4 * k * (1 - k) * 0.5 + 1)}v12`, '#fff4e0', 4, ' opacity="0.9"'); }
  o += ell(x0 + 44, 116, 14, 7, '#ffd9b0', OL('#c0905a', 1.6)) + stk(`M${x0 + 34} 114q10 -3 20 0`, '#ffffff', 1.2, ' opacity="0.7"');
  return o;
}
function farLobby() {
  const r = rng(61), P = placer();
  for (const [x, len] of [[120, 70], [470, 52], [830, 86]]) P.put(x, 16, hangingVine(x, len, '#5aae5a', r));
  P.put(90, 90, bananaPlant(90, 112, r, 1));
  P.put(350, 90, bananaPlant(350, 92, r, -1));
  P.put(630, 110, hammock(560, 700));
  P.put(850, 90, bananaPlant(850, 118, r, -1));
  for (const [x, y, c] of [[205, 92, '#ff9a5a'], [760, 70, '#6fc2ff'], [480, 110, '#ffb0d0']]) P.put(x, 12, pth(`M${x} ${y}q-9 -11 -12 -1q3 6 12 1zM${x} ${y}q9 -11 12 -1q-3 6 -12 1z`, c, OL(dark(c, 0.4), 1.2)) + pth(`M${x} ${y}q-7 3 -6 8q4 0 6 -8zM${x} ${y}q7 3 6 8q-4 0 -6 -8z`, lite(c, 0.25), OL(dark(c, 0.4), 1)) + stk(`M${x} ${y - 4}v9`, '#3a2a3a', 1.4));
  // low ferns along the floor
  for (const x of [200, 470, 760]) P.put(x, 30, bush(x, BASE, 34, '#68b864'));
  return svg(W, 200, P.get());
}
function lavaStack(x, n, r) {
  let o = shadow(x, 26), y = BASE;
  for (let i = 0; i < n; i++) {
    const w = 62 - i * 11 + r() * 8, h = 24 - i * 3 + r() * 4, dx = (r() - 0.5) * 6, c = ['#7a5f62', '#8c6c68', '#6e5558'][i % 3];
    o += ell(x + dx, y - h / 2, w / 2, h / 2, c, OL(dark(c, 0.4), 2.2)) + ell(x + dx - w * 0.12, y - h * 0.72, w * 0.22, h * 0.16, lite(c, 0.35), ' opacity="0.8"');
    for (let k = 0; k < 3; k++) o += circ(x + dx + (r() - 0.5) * w * 0.6, y - h * (0.3 + r() * 0.3), 1.2, dark(c, 0.3), ' opacity="0.7"');
    y -= h - 2;
  }
  return o;
}
function tikiTorch(x, h) {
  const top = BASE - h;
  let o = shadow(x, 8) + circ(x, top - 10, 34, 'url(#fl)');
  o += rect(x - 3, top + 10, 6, h - 10, '#b48650', OL('#6e4a2a', 1.6));
  for (let y = top + 24; y < BASE - 4; y += 18) o += stk(`M${x - 3} ${y}h6`, '#6e4a2a', 1.4);
  o += pth(`M${x - 9} ${top}H${x + 9}L${x + 6} ${top + 12}H${x - 6}Z`, '#c9955e', OL('#6e4a2a', 1.8)) + stk(`M${x - 8} ${top + 4}h16M${x - 7} ${top + 8}h14`, '#8a5e34', 1, ' opacity="0.8"');
  o += pth(`M${x} ${top - 26}Q${x + 10} ${top - 10} ${x + 7} ${top - 2}Q${x} ${top + 3} ${x - 7} ${top - 2}Q${x - 10} ${top - 12} ${x} ${top - 26}Z`, '#ffa84a', OL('#e07a3a', 1.4));
  o += pth(`M${x} ${top - 17}Q${x + 5} ${top - 8} ${x + 3} ${top - 3}Q${x} ${top} ${x - 3} ${top - 3}Q${x - 5} ${top - 9} ${x} ${top - 17}Z`, '#ffe9a0');
  return o;
}
function bambooFence(x0, x1, top) {
  let o = '';
  for (let x = x0; x <= x1; x += 12) {
    const t = top + ((x / 12) % 3) * 3;
    o += rect(x - 5, t, 10, BASE - t, '#cdb070', OL('#8a7040', 1.6) + ' rx="3"') + rect(x - 3, t + 3, 2, BASE - t - 6, '#f0dca0', ' opacity="0.7"');
    for (let y = t + 22; y < BASE - 6; y += 22) o += stk(`M${x - 5} ${y}h10`, '#8a7040', 1.4);
  }
  o += stk(`M${x0 - 6} ${top + 18}H${x1 + 6}M${x0 - 6} ${top + 44}H${x1 + 6}`, '#8a6638', 3) + stk(`M${x0 - 6} ${top + 18}H${x1 + 6}M${x0 - 6} ${top + 44}H${x1 + 6}`, '#d9b87a', 1.4, ' stroke-dasharray="3 2"');
  return o;
}
function steamPool(x) { // a tiny bubbling rock pool with a curl of steam
  return ell(x, BASE - 2, 26, 6, '#8a6a70', OL('#5a4450', 1.8)) + ell(x, BASE - 3, 20, 3.6, '#bfeef0') + ell(x - 6, BASE - 4, 6, 1.2, '#ffffff', ' opacity="0.8"')
    + stk(`M${x - 4} ${BASE - 10}q-8 -10 0 -18t0 -18`, '#ffffff', 5, ' opacity="0.45"') + stk(`M${x + 8} ${BASE - 12}q-6 -8 0 -14t0 -14`, '#ffffff', 4, ' opacity="0.35"');
}
function fern(x, c) {
  let o = '';
  for (const a of [-150, -120, -90, -60, -30]) { const ca = Math.cos(a * Math.PI / 180), sa = Math.sin(a * Math.PI / 180), L = 34; const T = [x + ca * L, BASE + sa * L + 10], Q = [x + ca * L * 0.5, BASE + sa * L * 0.8]; o += pth(ribbon([x, BASE], Q, T, (t, i) => (i % 2 ? 4.5 : 2) * Math.sin(Math.PI * t), 14), c, OL(dark(c, 0.4), 1.4)); }
  return o;
}
function farLibrary() {
  const r = rng(71), P = placer();
  let defs = rad('fl', [['0', '#ffd890', 0.7], ['0.4', '#ffb070', 0.25], ['1', '#ffb070', 0]]);
  P.put(100, 110, bambooFence(10, 200, 96));
  P.put(640, 160, bambooFence(560, 840, 100));
  P.put(120, 40, lavaStack(120, 4, r));
  P.put(390, 40, lavaStack(390, 3, r) + lavaStack(430, 2, r));
  P.put(720, 40, lavaStack(720, 4, r));
  P.put(260, 30, tikiTorch(260, 92));
  P.put(530, 30, tikiTorch(530, 80));
  P.put(860, 30, tikiTorch(860, 96));
  P.put(320, 40, steamPool(320) + fern(296, '#5fa868'));
  P.put(610, 40, steamPool(612));
  P.put(930, 30, fern(930, '#5fa868'));
  return svg(W, 200, P.get(), defs);
}
function lampHouse(x) { // the big lamp room of the lighthouse: glass, iron frame, a dome cap, the warm lamp
  const ol = '#1e2246';
  let o = circ(x, 82, 120, 'url(#lw)');
  o += rect(x - 60, 128, 120, 37, '#d8dcea', OL('#5c6690', 2.4)) + rect(x - 60, 128, 120, 6, '#ffffff', ' opacity="0.4"');
  for (let k = -2; k <= 2; k++) o += circ(x + k * 22, 146, 2, '#8a94b8');
  o += rect(x - 52, 52, 104, 76, '#ffe6a8', ' fill-opacity="0.35"') + rect(x - 52, 52, 104, 76, 'url(#gl2)');
  o += ell(x, 92, 26, 30, '#fff1c2', ' opacity="0.95"') + ell(x, 92, 14, 18, '#ffffff') + pth(`M${x - 26} 92h52`, 'none', OL('#e8c070', 2));
  for (let k = -2; k <= 2; k++) o += stk(`M${x + k * 26} 52V128`, '#3a3f6e', 3.4);
  o += stk(`M${x - 52} 52V128M${x + 52} 52V128M${x - 54} 90H${x + 54}`, '#3a3f6e', 3);
  o += pth(`M${x - 62} 52Q${x - 58} 18 ${x} 14Q${x + 58} 18 ${x + 62} 52Z`, '#c4504e', OL('#6a2430', 2.4)) + pth(`M${x - 40} 40Q${x - 34} 24 ${x - 10} 20`, 'none', OL('#ef8a80', 2.4) + ' opacity="0.8"');
  o += rect(x - 66, 48, 132, 7, '#2e3462', OL(ol, 1.6) + ' rx="2"') + stk(`M${x} 14V4`, '#3a3f6e', 3) + circ(x, 3, 3.4, '#ffd27a', OL('#a8822e', 1.2));
  return o;
}
function telescope(x) {
  const c = '#d6a95a', ol = '#7a5420';
  let o = shadow(x, 22);
  o += stk(`M${x} 112L${x - 18} ${BASE}M${x} 112L${x + 18} ${BASE}M${x} 112V${BASE}`, '#5a6488', 3.4);
  o += `<g transform="rotate(-28 ${x} 108)">` + rect(x - 34, 100, 58, 15, c, OL(ol, 2) + ' rx="4"') + rect(x + 22, 97, 14, 21, lite(c, 0.15), OL(ol, 2) + ' rx="3"') + rect(x - 44, 103, 12, 9, dark(c, 0.15), OL(ol, 1.6) + ' rx="2"') + rect(x - 30, 103, 48, 3, '#fff0c8', ' opacity="0.7" rx="1.5"') + ell(x + 36, 107.5, 2.4, 9, '#cfe6ff', OL(ol, 1.2)) + '</g>';
  o += circ(x, 110, 4, '#8a94b8', OL('#3a3f6e', 1.4));
  return o;
}
function farRooftop() {
  const P = placer();
  let defs = rad('lw', [['0', '#ffe2a0', 0.5], ['0.35', '#ffcf80', 0.18], ['1', '#ffcf80', 0]]) + lin('gl2', [['0', '#ffffff', 0.25], ['0.5', '#ffffff', 0], ['1', '#ffe0a0', 0.2]], 0, 0, 1, 1);
  let b = '';
  P.put(150, 130, lampHouse(150));
  b += P.get();
  // railing: top rail y100, mid rail y132, posts every 40 px (seamless)
  const rl = placer();
  let rail = '';
  for (let x = 20; x < W; x += 40) rail += rect(x - 2.5, 100, 5, BASE - 100, '#d6dcee', OL('#46507a', 1.4)) + circ(x, 100, 3.4, '#e8ecf8', OL('#46507a', 1.2));
  rail += rect(0, 97, W, 6, '#e8ecf8', ' stroke="#46507a" stroke-width="1.6"') + rect(0, 130, W, 4, '#d6dcee', ' stroke="#46507a" stroke-width="1.2"') + rect(0, 98, W, 1.6, '#ffffff', ' opacity="0.8"');
  // string lights: swags of period 240 hanging from the top rail
  const BC = ['#fff2c4', '#ffc8a0', '#a8e8ff', '#ffb8d0'];
  let lights = '';
  for (let k = 0; k < 4; k++) {
    const x0 = k * 240, pts = catenary(x0, 98, x0 + 240, 98, 26, 24);
    lights += stk(ptsD(pts), '#2a3058', 1.4);
    pts.forEach((p, i) => { if (i === 0 || i === 24 || i % 4) return; const c = BC[(i / 4 + k) % 4]; lights += circ(p[0], p[1] + 6, 10, c, ' opacity="0.22"') + stk(`M${f(p[0])} ${f(p[1])}v2`, '#2a3058', 2) + circ(p[0], p[1] + 6, 4.2, c, OL(dark(c, 0.35), 1.1)) + circ(p[0] - 1.4, p[1] + 4.6, 1.3, '#ffffff'); });
  }
  b += rail + lights;
  const P2 = placer();
  P2.put(600, 50, telescope(600));
  P2.put(820, 30, ell(820, BASE - 1, 18, 4, '#1f1a2e', ' opacity="0.25"') + pth(`M806 ${BASE - 2}L804 ${BASE - 22}H836L834 ${BASE - 2}Z`, '#c4504e', OL('#6a2430', 1.8)) + bush(820, BASE - 20, 30, '#3f7a6a'));
  P2.put(380, 40, rect(360, BASE - 22, 40, 22, '#8a6a4a', OL('#4a3424', 1.8) + ' rx="3"') + stk(`M360 ${BASE - 12}h40`, '#4a3424', 1.4) + rect(366, BASE - 34, 28, 12, '#7a5e44', OL('#4a3424', 1.6) + ' rx="2"') + circ(380, BASE - 40, 5, '#ffd27a', ' opacity="0.9"') + circ(380, BASE - 40, 12, '#ffd27a', ' opacity="0.2"'));
  b += P2.get();
  return svg(W, 200, b, defs);
}

// =====================================================================================
// DOCK 960x80 (transparent above y4, tileable). Balcony top at y10 (SURFACE_Y), front to ≈ y50,
// posts every 160 px (x = 80 + 160k) down to ≈ y65. The renderer cuts x 448..512 (the hatch).
// =====================================================================================
const POSTS = [80, 240, 400, 560, 720, 880];
const inGap = (x, m = 0) => x > 448 - m && x < 512 + m;
function dockShadow() { return lin('dsh', [['0', '#0d2a40', 0.28], ['1', '#0d2a40', 0]]); }
function dockWood() { // Lagoon Dock: wooden planks
  const r = rng(301);
  const c = '#c98d55', c2 = '#bb7f4a', top = '#e8b97e', ol = '#6e4626';
  let defs = dockShadow() + lin('pl', [['0', '#f2c890'], ['1', '#d9a368']]);
  let b = rect(0, 50, W, 10, 'url(#dsh)');
  // fascia planks: two rows (18–34, 34–50); joints every 120 px, second row offset 60
  b += rect(0, 18, W, 16, c) + rect(0, 34, W, 15, c2);
  b += stk(`M0 34H${W}`, ol, 1.6, ' opacity="0.7"') + stk(`M0 49H${W}`, ol, 2.6);
  for (let x = 0; x < W; x += 120) { b += stk(`M${x} 19V33`, ol, 1.6, ' opacity="0.7"') + stk(`M${x + 60} 35V48`, ol, 1.6, ' opacity="0.7"'); }
  for (let x = 0; x < W; x += 60) for (const y of [22, 30, 38, 45]) { const xx = x + ((y < 34) === ((x / 60) % 2 === 0) ? 6 : 54); b += circ(xx, y, 1.3, '#5a3a20', ' opacity="0.8"'); }
  // grain
  for (let i = 0; i < 40; i++) { const x = r() * W, y = 21 + r() * 26, l = 14 + r() * 30; if (Math.abs(y - 34) < 2) continue; b += wrap(x, l, X => stk(`M${f(X - l / 2)} ${f(y)}q${f(l / 2)} ${f((r() - 0.5) * 3)} ${f(l)} 0`, '#a86e3c', 1, ' opacity="0.6"')); }
  b += rect(0, 19, W, 2, '#e8b07a', ' opacity="0.7"') + rect(0, 35, W, 2, '#dca06a', ' opacity="0.6"');
  // deck top (plank ends seen from the side) y10..18
  b += rect(0, 10, W, 9, 'url(#pl)') + stk(`M0 10H${W}`, ol, 2.4) + stk(`M0 18.5H${W}`, ol, 2) + rect(0, 11.5, W, 1.6, '#fff0d0', ' opacity="0.8"');
  for (let x = 12; x < W; x += 24) b += stk(`M${x} 12V18`, '#a8723e', 1.2, ' opacity="0.7"');
  // posts: round pilings with rope lashing
  for (const x of POSTS) {
    b += rect(x - 11, 14, 22, 50, '#b07c4a', OL(ol, 2.4) + ' rx="9"') + rect(x - 7, 18, 4, 42, '#e0ae78', ' opacity="0.7" rx="2"') + rect(x + 4, 18, 5, 42, '#7a5030', ' opacity="0.35" rx="2"');
    for (const y of [40, 46]) b += stk(`M${x - 12} ${y}q12 4 24 0`, '#7a5a30', 4) + stk(`M${x - 12} ${y}q12 4 24 0`, '#e3c88e', 2.2);
    b += ell(x, 14, 11, 3.4, '#e8b97e', OL(ol, 2));
  }
  return svg(W, 80, b, defs);
}
function dockBamboo() { // Banana Loft: bamboo poles lashed with rope
  const c = '#d8bf72', cd = '#a88a46', cl = '#f6e8b0', ol = '#6e5a2a';
  let defs = dockShadow() + lin('bb', [['0', cl], ['0.45', c], ['1', cd]]);
  let b = rect(0, 50, W, 10, 'url(#dsh)');
  const pole = (y, h, per, off) => {
    let o = rect(0, y, W, h, 'url(#bb)') + stk(`M0 ${y}H${W}M0 ${y + h}H${W}`, ol, 1.8) + rect(0, y + h * 0.22, W, 1.4, '#ffffff', ' opacity="0.55"');
    for (let x = off; x < W + per; x += per) if (x <= W) o += wrap(x, 4, X => stk(`M${X} ${y + 0.5}V${y + h - 0.5}`, ol, 2.2) + stk(`M${X + 2} ${y + 1}V${y + h - 1}`, cl, 1.2, ' opacity="0.8"'));
    return o;
  };
  b += pole(19, 10, 96, 30) + pole(29, 10, 96, 78) + pole(39, 10, 96, 54);
  b += pole(9, 11, 80, 40);
  for (const x of POSTS) {
    b += rect(x - 9, 12, 18, 52, 'url(#bbv)', OL(ol, 2) + ' rx="4"') + rect(x - 5, 14, 3, 46, cl, ' opacity="0.7"');
    for (const y of [30, 52]) b += stk(`M${x - 9} ${y}h18`, ol, 2);
    b += ell(x, 12, 9, 3, '#e8d08a', OL(ol, 1.6)) + ell(x, 12, 5, 1.6, '#8a7036');
    // X lashing
    b += stk(`M${x - 13} 16L${x + 13} 26M${x + 13} 16L${x - 13} 26`, '#7a5a30', 3.6) + stk(`M${x - 13} 16L${x + 13} 26M${x + 13} 16L${x - 13} 26`, '#e3c88e', 2);
    b += stk(`M${x - 13} 36L${x + 13} 46M${x + 13} 36L${x - 13} 46`, '#7a5a30', 3.6) + stk(`M${x - 13} 36L${x + 13} 46M${x + 13} 36L${x - 13} 46`, '#e3c88e', 2);
  }
  defs += lin('bbv', [['0', cl], ['0.4', c], ['1', cd]], 0, 0, 1, 0);
  // a few little leaves tucked into the lashings
  for (const x of [160, 640, 800]) b += pth(`M${x} 9q8 -5 14 -1q-6 5 -14 1Z`, '#6cbf5c', OL('#3a7a3a', 1.2));
  return svg(W, 80, b, defs);
}
function dockStone() { // Hot-Spring Terrace: smooth warm stone slabs
  const r = rng(321);
  const ol = '#7a4a3e';
  let defs = dockShadow() + lin('cap', [['0', '#fbe0c2'], ['1', '#eec49c']]) + lin('blk', [['0', '#e9bc94'], ['1', '#cf9a76']]) + lin('pg', [['0', '#e6b88e'], ['1', '#c08a68']], 0, 0, 1, 0);
  let b = rect(0, 50, W, 10, 'url(#dsh)');
  for (const x of POSTS) b += pth(`M${x - 12} 40V60Q${x - 12} 66 ${x} 66Q${x + 12} 66 ${x + 12} 60V40Z`, 'url(#pg)', OL(ol, 2.4)) + stk(`M${x - 7} 44V60`, '#ffe4c8', 2, ' opacity="0.6"');
  // front blocks (period 80, rows offset 40)
  b += rect(0, 19, W, 31, '#9a6a54');
  for (const [y, h, off] of [[19.5, 15, 0], [35, 14.5, 40]]) for (let x = off - 80; x < W; x += 80) {
    const t = (((x + 80) * 7 + Math.round(y) * 3) % 5) / 5 - 0.4, c1 = t > 0 ? lite('#e6b98c', t * 0.35) : dark('#e6b98c', -t * 0.18);
    b += wrap(x + 40, 42, X => rect(X - 39, y + 0.5, 78, h - 1, c1, OL(ol, 1.2) + ' rx="2.5"') + rect(X - 36, y + 2, 50, 1.8, '#fff3e0', ' opacity="0.6" rx="0.9"') + rect(X - 37, y + h - 4, 74, 2.2, '#b07a5c', ' opacity="0.35" rx="1"'));
  }
  b += stk(`M0 50H${W}`, ol, 2.6);
  for (let i = 0; i < 30; i++) { const x = r() * W, y = 22 + r() * 24; b += wrap(x, 2, X => circ(X, y, 0.9 + r() * 0.6, '#a87060', ' opacity="0.45"')); }
  // smooth rounded cap at y10
  b += rect(0, 10, W, 9.5, 'url(#cap)') + stk(`M0 10H${W}`, ol, 2.4) + stk(`M0 19.5H${W}`, ol, 2) + rect(0, 12, W, 1.8, '#ffffff', ' opacity="0.7"');
  for (let x = 0; x < W; x += 160) b += stk(`M${x + 120} 11V19`, ol, 1.4, ' opacity="0.5"');
  // little pebble inlays on the cap's front lip
  for (let x = 40; x < W; x += 80) if (!inGap(x, 6)) b += ell(x, 15.5, 3, 1.8, '#8fd0d8', OL('#4a8890', 0.8));
  return svg(W, 80, b, defs);
}
function dockIron() { // Starry Lookout: painted lighthouse iron, red and white panels with rivets
  const red = '#c9534f', wht = '#e4e8f2', ol = '#2a2c4e';
  let defs = dockShadow();
  let b = rect(0, 50, W, 10, 'url(#dsh)');
  for (const x of POSTS) {
    b += rect(x - 9, 30, 18, 32, red, OL(ol, 2.2) + ' rx="4"') + rect(x - 9, 52, 18, 5, wht) + stk(`M${x - 9} 52h18M${x - 9} 57h18`, ol, 1.2) + rect(x - 5, 32, 3, 28, '#ffffff', ' opacity="0.35"');
    b += rect(x - 12, 60, 24, 5, '#3a3f6e', OL(ol, 1.4) + ' rx="2"') + circ(x - 6, 62.5, 1, '#8a94b8') + circ(x + 6, 62.5, 1, '#8a94b8');
  }
  // panels: width 80, alternating red/white (period 160)
  for (let x = 0; x < W; x += 80) {
    const c = (x / 80) % 2 ? red : wht;
    b += rect(x, 18, 80, 30, c) + rect(x, 18, 80, 3, '#ffffff', ' opacity="0.35"') + rect(x, 42, 80, 6, '#1f1a2e', ' opacity="0.12"');
    b += stk(`M${x} 18V48`, ol, 1.8);
    for (const y of [22, 44]) for (let k = 8; k < 80; k += 16) b += circ(x + k, y, 1.4, dark(c, 0.3)) + circ(x + k - 0.4, y - 0.4, 0.5, '#ffffff', ' opacity="0.7"');
  }
  b += rect(0, 48, W, 3, '#3a3f6e') + stk(`M0 48H${W}M0 51H${W}`, ol, 1.4);
  // white iron cap rail at y10
  b += rect(0, 10, W, 8, wht) + stk(`M0 10H${W}`, ol, 2.4) + stk(`M0 18H${W}`, ol, 2) + rect(0, 11.6, W, 1.6, '#ffffff', ' opacity="0.9"');
  for (let x = 20; x < W; x += 40) b += circ(x, 15, 1.2, '#8a94b8');
  return svg(W, 80, b, defs);
}

// =====================================================================================
// WATER 960x400 (opaque, stretched once). Soft only.
// =====================================================================================
function water(L) {
  const P = PAL[L], [t, bt] = P.water;
  let defs = lin('wg', [['0', lite(t, 0.12)], ['0.05', t], ['0.5', mix(t, bt, 0.55)], ['1', bt]]);
  let b = rect(0, 0, W, 400, 'url(#wg)');
  const glint = L === 'library' ? '#fff0e0' : L === 'rooftop' ? '#c8d8ff' : '#ffffff';
  defs += lin('ui', [['0', glint, L === 'rooftop' ? 0.12 : 0.2], ['1', glint, 0]]);
  b += rect(0, 0, W, 50, 'url(#ui)');
  if (L === 'cellar' || L === 'lobby') {
    const a = L === 'cellar' ? 0.2 : 0.15, c = L === 'cellar' ? '#ffffff' : '#fffbe0';
    defs += lin('ry', [['0', c, a], ['0.7', c, a * 0.25], ['1', c, 0]]);
    const rays = L === 'cellar' ? [[20, 70, 110], [230, 44, 90], [420, 80, 120], [640, 54, 130], [820, 76, 100]] : [[90, 50, 130], [360, 34, 100], [620, 56, 120], [860, 40, 90]];
    for (const [x, w, sl] of rays) b += pth(`M${x} 0L${x + w} 0L${f(x + w + sl * 1.25)} 320L${f(x + sl)} 320Z`, 'url(#ry)');
  }
  if (L === 'library') { // milky spring: soft pale clouds of minerals
    defs += rad('mk', [['0', '#f4fbff', 0.22], ['1', '#f4fbff', 0]]) + rad('wm', [['0', '#ffe2c8', 0.12], ['1', '#ffe2c8', 0]]);
    b += ell(200, 60, 320, 110, 'url(#mk)') + ell(760, 90, 340, 120, 'url(#mk)') + ell(480, 210, 420, 120, 'url(#mk)') + ell(480, 0, 520, 80, 'url(#wm)');
  }
  if (L === 'lobby') { defs += rad('gg', [['0', '#fff2b0', 0.2], ['1', '#fff2b0', 0]]); b += ell(480, 0, 560, 90, 'url(#gg)'); }
  if (L === 'rooftop') { defs += rad('mg', [['0', '#b8c8ff', 0.16], ['1', '#b8c8ff', 0]]); b += ell(480, 40, 540, 140, 'url(#mg)'); }
  defs += lin('fd', [['0', bt, 0], ['1', dark(bt, 0.2), 0.5]]);
  b += rect(0, 320, W, 80, 'url(#fd)');
  return svg(W, 400, b, defs);
}

// =====================================================================================
// REEF 960x320 (transparent, tileable). Pool bed top ≈ y286. Calm column x 320–640: ≤ 60 px tall, muted only.
// =====================================================================================
const CALM0 = 320, CALM1 = 640;
function seaGrass(x, base, h, n, c, r, lean = 0) {
  let o = '';
  for (let i = 0; i < n; i++) {
    const dx = (i - (n - 1) / 2) * 4, hh = h * (0.55 + r() * 0.45), bend = (r() - 0.5) * 16 + lean, w = 2.2 + r() * 1.4;
    const tx = x + dx + bend, ty = base - hh;
    const d = `M${f(x + dx - w)} ${f(base)}Q${f(x + dx - w + bend * 0.2)} ${f(base - hh * 0.55)} ${f(tx)} ${f(ty)}Q${f(x + dx + w + bend * 0.3)} ${f(base - hh * 0.5)} ${f(x + dx + w)} ${f(base)}Z`;
    o += pth(d, i % 2 ? c : lite(c, 0.12), OL(dark(c, 0.35), 1.4));
  }
  return o;
}
function rock(x, base, w, h, c) {
  const ol = dark(c, 0.4);
  return pth(`M${f(x - w / 2)} ${base}Q${f(x - w / 2 + 2)} ${f(base - h * 0.8)} ${f(x - w * 0.1)} ${f(base - h)}Q${f(x + w * 0.35)} ${f(base - h * 0.95)} ${f(x + w / 2)} ${base}Z`, c, OL(ol, 2.2))
    + pth(`M${f(x + w * 0.05)} ${f(base - h * 0.96)}Q${f(x + w * 0.35)} ${f(base - h * 0.9)} ${f(x + w / 2)} ${base}H${f(x + w * 0.15)}Z`, dark(c, 0.15), ' opacity="0.5"')
    + ell(x - w * 0.18, base - h * 0.72, w * 0.12, h * 0.07, '#ffffff', ' opacity="0.35"');
}
function stone(x, base, w, h, c, hl = 0.35) { // smooth rounded pebble/stone
  const ol = dark(c, 0.4);
  return ell(x, base - h / 2, w / 2, h / 2, c, OL(ol, 2)) + ell(x + w * 0.08, base - h * 0.3, w * 0.38, h * 0.22, dark(c, 0.12), ' opacity="0.5"') + ell(x - w * 0.16, base - h * 0.7, w * 0.16, h * 0.1, '#ffffff', ` opacity="${hl}"`);
}
function starfish(x, y, R, c, rot) { return pth(star5(x, y, R, R * 0.45, rot), c, OL(dark(c, 0.4), 1.8)) + circ(x, y, R * 0.18, lite(c, 0.35)); }
function scallop(x, y, s, c) {
  let o = pth(`M${f(x)} ${f(y + 2 * s)}L${f(x - 7 * s)} ${f(y - 3 * s)}Q${f(x)} ${f(y - 11 * s)} ${f(x + 7 * s)} ${f(y - 3 * s)}Z`, c, OL(dark(c, 0.35), 1.2));
  for (const k of [-4, -1.5, 1.5, 4]) o += stk(`M${f(x)} ${f(y + 1.5 * s)}L${f(x + k * s)} ${f(y - 6 * s)}`, dark(c, 0.18), 0.9, ' opacity="0.7"');
  return o + rect(x - 2.5 * s, y + 0.5 * s, 5 * s, 2.5 * s, c, OL(dark(c, 0.35), 1) + ' rx="1"');
}
function coneShell(x, y, s, c) {
  return pth(`M${f(x - 8 * s)} ${f(y)}Q${f(x - 2 * s)} ${f(y - 9 * s)} ${f(x + 8 * s)} ${f(y - 3 * s)}Q${f(x + 2 * s)} ${f(y + 2 * s)} ${f(x - 8 * s)} ${f(y)}Z`, c, OL(dark(c, 0.35), 1.2))
    + stk(`M${f(x - 4 * s)} ${f(y - 3 * s)}l${f(3 * s)} ${f(2 * s)}M${f(x)} ${f(y - 5 * s)}l${f(3 * s)} ${f(2.4 * s)}`, dark(c, 0.2), 1, ' opacity="0.7"');
}
function ribbonPlant(x, base, h, n, c, r) { // vallisneria-like water plant
  let o = '';
  for (let i = 0; i < n; i++) {
    const dx = (i - (n - 1) / 2) * 5, hh = h * (0.6 + r() * 0.4), sw = (r() - 0.5) * 30;
    const C = [x + dx, base], Q = [x + dx + sw, base - hh * 0.6], T = [x + dx - sw * 0.4, base - hh];
    o += pth(ribbon(C, Q, T, t => 3.4 * (1 - t * 0.7), 14), i % 2 ? c : lite(c, 0.12), OL(dark(c, 0.35), 1.3));
  }
  return o;
}
function roundLeafPlant(x, base, h, c, r) { // stems with round pads
  let o = '';
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i - 2) * 0.35, L = h * (0.6 + r() * 0.4), ex = x + Math.cos(a) * L * 0.6, ey = base + Math.sin(a) * L;
    o += stk(`M${x} ${base}Q${f(x + (ex - x) * 0.2)} ${f(base - L * 0.5)} ${f(ex)} ${f(ey)}`, dark(c, 0.25), 2.2);
    o += ell(ex, ey, 9, 6, i % 2 ? c : lite(c, 0.12), OL(dark(c, 0.38), 1.4)) + stk(`M${f(ex)} ${f(ey)}l-5 -2M${f(ex)} ${f(ey)}l5 -2`, dark(c, 0.2), 0.9, ' opacity="0.7"');
  }
  return o;
}
function vent(x, base, c, gl) { // little bubble vent on the spring bed
  let o = pth(`M${x - 16} ${base}Q${x - 10} ${base - 14} ${x - 4} ${base - 16}H${x + 4}Q${x + 10} ${base - 14} ${x + 16} ${base}Z`, c, OL(dark(c, 0.4), 2));
  o += ell(x, base - 16, 4.6, 2, dark(c, 0.45)) + ell(x - 6, base - 10, 3, 2, '#ffffff', ' opacity="0.25"');
  for (const [dx, dy, rr] of [[1, -24, 2.4], [-2, -34, 3], [2, -46, 3.6]]) o += circ(x + dx, base + dy, rr, gl, ' fill-opacity="0.15"' + OL(gl, 1.2) + ' opacity="0.85"');
  return o;
}
function starPebble(x, y, R, c) { return circ(x, y, R * 2.4, 'url(#sg)') + pth(star5(x, y, R, R * 0.55, -90), c, OL(dark(c, 0.3), 1.2)) + circ(x - R * 0.2, y - R * 0.2, R * 0.22, '#ffffff', ' opacity="0.9"'); }
function reef(L) {
  const P = PAL[L], li = LVLS.indexOf(L); let r = rng(401 + li * 53);
  const under = (c, k = P.under) => mix(c, P.water[1], k);     // colours seen through the water
  let defs = lin('sd', [['0', P.sand], ['1', P.sandSh]]);
  let back = '', mid = '', front = '';
  const bed = prof(286, [[2.2, 2, li], [1.4, 5, 1.7], [0.6, 13, 0.4]]);
  const put = (layer, x, rr, fn) => { const s = fn(x); const w = wrap(x, Math.max(rr, 110), X => tr(X - x, 0, s)); if (layer === 0) back += w; else if (layer === 1) mid += w; else front += w; };
  const grassC = under('#3f9fa6', 0.3);  // blue-teal grass: the only plant in the calm column
  if (L === 'cellar') {
    put(0, 60, 40, x => seaGrass(x, bed(x) + 4, 120, 7, under('#5a9e8a'), r, 4));
    put(0, 230, 30, x => seaGrass(x, bed(x) + 4, 84, 5, under('#5a9e8a'), r, -3));
    put(0, 740, 40, x => seaGrass(x, bed(x) + 4, 130, 7, under('#5a9e8a'), r, 2));
    put(0, 880, 40, x => seaGrass(x, bed(x) + 4, 96, 5, under('#5a9e8a'), r, -2));
    put(1, 150, 50, x => rock(x, bed(x) + 4, 74, 42, under('#c8ae88')) + rock(x + 36, bed(x) + 4, 38, 22, under('#b09878')));
    put(1, 820, 60, x => rock(x, bed(x) + 4, 92, 54, under('#c8ae88')) + seaGrass(x - 40, bed(x) + 4, 50, 4, under('#5a9e8a'), r));
    put(2, 900, 20, x => starfish(x, bed(x) + 10, 12, under('#f08a5a', 0.3), -70));
    put(2, 250, 20, x => starfish(x, bed(x) + 12, 10, under('#f0a06a', 0.35), -100));
    put(2, 690, 16, x => scallop(x, bed(x) + 12, 1.3, under('#ffd6c8', 0.25)) + coneShell(x + 26, bed(x) + 14, 1.1, under('#fff0d8', 0.25)));
    put(2, 70, 16, x => scallop(x, bed(x) + 14, 1.1, under('#ffe0b8', 0.25)));
  } else if (L === 'lobby') {
    put(0, 40, 40, x => ribbonPlant(x, bed(x) + 6, 190, 7, under('#4f9e86'), r));
    put(0, 180, 40, x => ribbonPlant(x, bed(x) + 6, 140, 5, under('#5aa892'), r));
    put(0, 790, 40, x => ribbonPlant(x, bed(x) + 6, 200, 7, under('#4f9e86'), r));
    put(0, 910, 40, x => ribbonPlant(x, bed(x) + 6, 150, 5, under('#5aa892'), r));
    put(1, 110, 40, x => roundLeafPlant(x, bed(x) + 4, 70, under('#64b08a'), r));
    put(1, 700, 40, x => roundLeafPlant(x, bed(x) + 4, 80, under('#64b08a'), r));
    // pebble heaps
    const PB = ['#c9b8a0', '#a8b4b8', '#d8c8b0', '#9aa8b0', '#c0a890'];
    for (const [x, n] of [[250, 6], [860, 7], [20, 4], [690, 4]]) put(1, x, 50, x2 => { let o = ''; for (let i = 0; i < n; i++) { const w = 14 + r() * 14, px = x2 + (i - n / 2) * 11 + r() * 4; o += stone(px, bed(px) + 6 - (i % 2) * 6, w, w * 0.62, under(PB[i % PB.length], 0.3)); } return o; });
  } else if (L === 'library') {
    const SC = ['#6a7288', '#5e667c', '#767c90', '#545c72'];
    for (const [x, w, h] of [[60, 90, 60], [150, 60, 38], [240, 46, 30], [720, 70, 44], [810, 100, 66], [905, 64, 40]]) put(1, x, w / 2 + 6, x2 => stone(x2, bed(x2) + 8, w, h, under(SC[Math.round(x) % 4], 0.25), 0.3));
    put(0, 20, 60, x => vent(x + 90, bed(x + 90) + 4, under('#7a8094', 0.25), '#e8fbff'));
    put(2, 270, 24, x => vent(x, bed(x) + 4, under('#7a8094', 0.25), '#e8fbff'));
    put(2, 680, 24, x => vent(x, bed(x) + 4, under('#7a8094', 0.25), '#e8fbff'));
    // pale mineral crust rims (milky) around the stones
    for (const x of [110, 770, 860]) put(2, x, 30, x2 => ell(x2, bed(x2) + 6, 26, 3, '#eef8fa', ' opacity="0.55"'));
  } else {
    defs += rad('sg', [['0', '#d6f0ff', 0.55], ['1', '#d6f0ff', 0]]);
    const SC = ['#3a4782', '#43508c', '#34407a'];
    for (const [x, w, h] of [[70, 84, 52], [170, 50, 30], [790, 66, 40], [880, 90, 58]]) put(1, x, w / 2 + 6, x2 => stone(x2, bed(x2) + 8, w, h, SC[Math.round(x) % 3], 0.3) + stk(`M${f(x2 - w * 0.4)} ${f(bed(x2) + 8 - h * 0.55)}Q${f(x2 - w * 0.2)} ${f(bed(x2) + 8 - h * 0.98)} ${f(x2 + w * 0.1)} ${f(bed(x2) + 8 - h * 0.98)}`, '#9fb8ff', 1.6, ' opacity="0.55"'));
    put(0, 250, 40, x => seaGrass(x, bed(x) + 4, 100, 6, '#2f5670', r, -2));
    put(0, 720, 40, x => seaGrass(x, bed(x) + 4, 120, 6, '#2f5670', r, 3));
    put(0, 20, 40, x => seaGrass(x, bed(x) + 4, 90, 5, '#2f5670', r, 2));
    for (const [x, R, c] of [[120, 6, '#cfeaff'], [230, 5, '#ffe0c8'], [700, 5.5, '#cfeaff'], [840, 6.5, '#e0f4ff'], [930, 4.5, '#ffe0c8']]) put(2, x, 20, x2 => starPebble(x2, bed(x2) + 12, R, c));
  }
  // calm column: low blue-teal grass, pale pebbles, small pale shells (all ≤ 60 px tall, muted)
  const calmGrass = L === 'rooftop' ? '#2f5670' : grassC;
  for (const [x, h, n] of [[345, 34, 4], [420, 22, 3], [545, 28, 4], [612, 40, 5]]) front += seaGrass(x, bed(x) + 6, h, n, calmGrass, r);
  if (L === 'rooftop') {
    for (const [x, R] of [[390, 4], [500, 4.5], [585, 3.6]]) front += starPebble(x, bed(x) + 14, R, '#d6ecff');
  } else {
    const pale = lite(P.sand, 0.3);
    front += scallop(385, bed(385) + 14, 0.9, mix(pale, P.water[1], 0.15)) + coneShell(500, bed(500) + 16, 0.9, mix('#fff4e4', P.water[1], 0.15));
  }
  front += stone(470, bed(470) + 8, 28, 14, mix(P.sandSh, P.water[1], 0.3), 0.25) + stone(568, bed(568) + 8, 22, 11, mix(P.sandSh, P.water[1], 0.25), 0.25);
  // pool bed
  let sand = pth(profPath(bed, 320, 6), 'url(#sd)') + stk(profLine(bed, 6), dark(P.sand, 0.25), 3);
  sand += stk(profLine(x => bed(x) + 3, 6), lite(P.sand, L === 'rooftop' ? 0.2 : 0.45), 1.6, ' opacity="0.8"');
  for (let i = 0; i < 90; i++) {
    const x = r() * W, y = bed(x) + 8 + r() * 24, s = 1.2 + r() * 2.6;
    const c = r() < 0.5 ? P.sandSh : lite(P.sand, L === 'rooftop' ? 0.15 : 0.45);
    sand += wrap(x, s + 2, X => ell(X, y, s * 1.3, s, c, ' opacity="0.85"'));
  }
  if (L === 'rooftop') for (let i = 0; i < 30; i++) { const x = r() * W, y = bed(x) + 8 + r() * 24; sand += wrap(x, 2, X => circ(X, y, 0.9, '#bcd8ff', ' opacity="0.8"')); }
  for (let i = 0; i < 14; i++) { const x = r() * W, y = bed(x) + 12 + r() * 16; sand += wrap(x, 14, X => stk(`M${f(X - 10)} ${f(y)}Q${f(X)} ${f(y - 3)} ${f(X + 10)} ${f(y)}`, dark(P.sand, 0.14), 1.4, ' opacity="0.55"')); }
  return svg(W, 320, back + mid + sand + front, defs);
}

// =====================================================================================
// DOCK GAP 96x80 (shared). Gap x 16..80; svg y10 = SURFACE_Y. Rounded driftwood ends of the hatch with a rope wrap.
// The outer part (x 0..8) fades through a mask into the floor's own balcony underneath.
// =====================================================================================
function dockGap() {
  const c = '#c99a68', cd = '#9a6c44', cl = '#f0cc98', ol = '#5e3c22';
  const defs = lin('ge', [['0', cd], ['0.45', c], ['1', cd]], 0, 0, 1, 0) + lin('gc', [['0', cl], ['1', c]])
    + `<linearGradient id="fade" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="8" y2="0">${stops([['0', '#ffffff', 0], ['1', '#ffffff', 1]])}</linearGradient>`
    + '<mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="96" height="80">' + rect(0, 0, 96, 80, 'url(#fade)') + '</mask>';
  const side = mirror => `<g${mirror ? ' transform="translate(96 0) scale(-1 1)"' : ''}>`
    + '<g mask="url(#m)">'
    + pth('M0 16H9Q16 16 16 23V46Q16 52 9 52H0Z', 'url(#ge)')                      // rounded wooden end post
    + pth('M0 9.5Q10 9 14 10Q18.5 11.5 18 15.5Q17.5 19 13 19H0Z', 'url(#gc)')        // cap end, rounded over the hatch
    + '</g>'
    + stk('M8 16Q16 16 16 23V46Q16 52 9 52H6', ol, 2.4)
    + stk('M7 9.2Q12 9.3 14 10Q18.5 11.5 18 15.5Q17.5 19 13 19H7', ol, 2.2)
    + stk('M9 11.6Q13 11.6 15 12.6', '#fff4dc', 1.4, ' opacity="0.9"')
    + stk('M12.5 24V44', cl, 1.4, ' opacity="0.7"')
    // rope wrap
    + stk('M5 28Q11 30 17 28M5 33Q11 35 17 33M5 38Q11 40 17 38', '#7a5a30', 3.6)
    + stk('M5 28Q11 30 17 28M5 33Q11 35 17 33M5 38Q11 40 17 38', '#e8cf98', 2)
    + circ(14.6, 47, 1.4, '#5a3a20') + circ(13.6, 22, 1.4, '#5a3a20')
    + '</g>';
  return svg(96, 80, side(false) + side(true), defs);
}

// =====================================================================================
// PARTICLES 32x32
// =====================================================================================
const particles = {
  bubble_s: () => svg(32, 32, circ(16, 16, 11, '#e2fbff', ' fill-opacity="0.18"' + OL('#e0fbff', 2)) + pth('M9.5 13A7.5 7.5 0 0 1 15 8.5', 'none', OL('#ffffff', 2.4)) + circ(20.5, 20.5, 1.4, '#ffffff', ' opacity="0.7"')),
  mote: () => svg(32, 32, circ(16, 16, 12, 'url(#g)') + circ(16, 16, 3.8, '#fff8e4') + circ(15, 15, 1.4, '#ffffff'), rad('g', [['0', '#fff4d0', 0.9], ['0.4', '#ffe6a8', 0.35], ['1', '#ffe6a8', 0]])),
  plankton: () => svg(32, 32, circ(16, 16, 13, 'url(#g)') + circ(16, 16, 3.6, '#fbffd8') + circ(15.2, 15.2, 1.4, '#ffffff'), rad('g', [['0', '#f2ffb0', 0.9], ['0.35', '#d6f07a', 0.4], ['1', '#d6f07a', 0]])),
  kelp_bit: () => svg(32, 32, `<g transform="rotate(-30 16 16)">` + pth(ribbon([16, 29], [24, 16], [16, 3], (t, i) => (i % 2 ? 6 : 3.2) * Math.sin(Math.PI * t), 14), '#62b85a', OL('#2f6e34', 1.4)) + stk('M16 29Q24 16 16 3', '#c8eea0', 1.2) + '</g>'),
  lamp: () => svg(32, 32, circ(16, 16, 15, 'url(#g)') + ell(16, 17, 7, 8, '#ffc870', OL('#b0683a', 1.4)) + ell(16, 17.5, 4, 5, '#fff0b8') + rect(11.5, 7, 9, 3, '#8a5a34', OL('#5a3a20', 1) + ' rx="1.2"') + rect(12.5, 24.5, 7, 2.6, '#8a5a34', OL('#5a3a20', 1) + ' rx="1.2"') + stk('M11 14Q12 11 14 10.5', '#ffffff', 1.4, ' opacity="0.8"'), rad('g', [['0', '#ffd890', 0.8], ['0.5', '#ffb870', 0.3], ['1', '#ffb870', 0]])),
  ray: () => svg(32, 32, ell(16, 16, 5, 15, 'url(#g)') + ell(16, 16, 1.6, 9, '#ffffff', ' opacity="0.7"'), rad('g', [['0', '#ffffff', 0.85], ['0.5', '#f2feff', 0.35], ['1', '#f2feff', 0]])),
  ring: () => svg(32, 32, circ(16, 16, 13, 'none', OL('#ffffff', 1.8) + ' opacity="0.9"') + circ(16, 16, 8, 'none', OL('#ffffff', 1.2) + ' opacity="0.55"')),
  sparkle: () => svg(32, 32, pth(twinkle(16, 16, 14, 0.2), '#fffbe0', OL('#ffd86b', 1.4)) + circ(16, 16, 3, '#ffffff')),
  drop: () => svg(32, 32, pth('M16 3Q24 14 24 20A8 8 0 0 1 8 20Q8 14 16 3Z', '#cdeefb', OL('#5aa8d0', 2)) + ell(12.8, 19, 1.8, 3.2, '#ffffff', ' opacity="0.85"')),
  star: () => svg(32, 32, pth(star5(16, 17, 14, 6.4), '#ffe36e', OL('#d39a1e', 2)) + pth(star5(16, 17, 7, 3.2), '#fff6bf') + circ(12.5, 12.5, 1.6, '#ffffff')),
  puff: () => svg(32, 32, circ(11, 19, 8, 'url(#pg)') + circ(21, 19, 8.5, 'url(#pg)') + circ(16, 12.5, 9, 'url(#pg)'), rad('pg', [['0', '#ffffff', 0.95], ['0.6', '#ffffff', 0.8], ['1', '#ffffff', 0]])),
  heart: () => svg(32, 32, pth('M16 27Q4 19 4 11.5Q4 5 10 5Q14 5 16 9Q18 5 22 5Q28 5 28 11.5Q28 19 16 27Z', '#ff8fb8', OL('#c4457a', 2)) + ell(10.5, 10.5, 3, 2, '#ffffff', ' opacity="0.85"') + pth('M20 22Q25 17 25.5 12.5', 'none', OL('#e86a9c', 1.6) + ' opacity="0.6"')),
  leaf: () => svg(32, 32, `<g transform="rotate(-35 16 16)">` + stk('M16 30V25', '#8a5a2c', 2.4) + pth('M16 26Q5 18 9 9Q13 3 16 3Q19 3 23 9Q27 18 16 26Z', '#5cbf4a', OL('#2f7a32', 1.8)) + pth('M16 25Q8 18 10.5 10Q13 5 16 4Z', '#7fd468', ' opacity="0.8"') + stk('M16 25V6', '#2f7a32', 1.2) + stk('M16 18l-4 -3M16 18l4 -3M16 12l-3 -2.4M16 12l3 -2.4', '#2f7a32', 0.9, ' opacity="0.8"') + '</g>'),
};

// =====================================================================================
const SKY = { cellar: skyCellar, lobby: skyLobby, library: skyLibrary, rooftop: skyRooftop };
const FAR = { cellar: farCellar, lobby: farLobby, library: farLibrary, rooftop: farRooftop };
const DOCK = { cellar: dockWood, lobby: dockBamboo, library: dockStone, rooftop: dockIron };
for (const L of LVLS) {
  write(`levels/${L}/sky.svg`, SKY[L]());
  write(`levels/${L}/far.svg`, FAR[L]());
  write(`levels/${L}/dock.svg`, DOCK[L]());
  write(`levels/${L}/water.svg`, water(L));
  write(`levels/${L}/reef.svg`, reef(L));
}
write('dock_gap.svg', dockGap());
for (const [k, fn] of Object.entries(particles)) write(`particles/${k}.svg`, fn());
// sanity: forbidden content in what we wrote
const mine = [...LVLS.flatMap(L => ['sky', 'far', 'dock', 'water', 'reef'].map(n => `levels/${L}/${n}.svg`)), 'dock_gap.svg', ...Object.keys(particles).map(k => `particles/${k}.svg`)];
for (const rel of mine) {
  const s = fs.readFileSync(path.join(OUT, rel), 'utf8');
  if (/<text|<script|<image|href=|@import|font-family|NaN|undefined/i.test(s)) throw new Error('forbidden content in ' + rel);
}
console.log('environment art written to', OUT, `(${mine.length} files)`);
