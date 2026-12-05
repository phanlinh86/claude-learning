// Smidge's Castle Flip: environment art generator (4 castle chapters + particles).
// Writes original, hand-authored SVGs (seeded, deterministic). No <text>, fonts, scripts, <image> or external refs.
// Usage: node gen.js [assetsDir]
// Contract: docs/DESIGN.md §3, §4.2, §4.3.
//  - levels/<zone>/sky.svg       960x540 opaque outside sky, tiles in x (parallax 0.03).
//  - levels/<zone>/far.svg       960x540 outside landscape; transparent above ~y 200, opaque from y 500 down. Tiles (0.12).
//  - levels/<zone>/mid.svg       960x540 the corridor's back wall, opaque except 2 window holes (centres x 240 / 720,
//                                see HOLES below), tiles in x (0.6).
//  - levels/<zone>/building.svg  240x400 floor: top surface exactly y 16 (transparent above), opaque below, tiles every 240.
//  - levels/<zone>/rail.svg      240x160 ceiling: opaque y 0..144, smooth beam underside exactly y 144, tiles every 240.
//  - levels/<zone>/rail_end.svg  40x160 right end cap of a ceiling span (the renderer mirrors it for the left end).
//  - particles/*.svg             32x32 (wisp 64x32), centred, transparent edges.
// Tileability: every shape that crosses an edge is emitted again at ±width (wrapG); ridges use whole sine periods.
// Corridor rule (screen y ≈ 141..431 at 960x540): calm, muted, darker than the hero; no big lime / gold / aqua / coral
// areas (fireflies #d6ff4f / #ffd23d / #6ff0ff, Smidge coral #ff8a5c with teal wings #3cc6b8).
// "Haunted" = cute: candles, banners, books, the moon. No skulls, webs or faces; banners carry no letters or crests.
// Also writes tools/art-environment/palette.json ({zone: {wall, slab, bottom, floor, beam, ceil, skyTop, skyBottom,
// holes, windowY, windowX, winW}}) — render.js copies wall/slab/bottom/ceil/winY/winX/winW from it.
const fs = require('fs');
const path = require('path');
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../game/assets/default'));
const W = 960, H = 540, BW = 240, BH = 400, RW = 240, RH = 160, ROOF = 16, UNDER = 144;
const f = n => (Math.round(n * 10) / 10).toString();

// ---------- helpers ----------
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const svg = (w, h, body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const toHex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = hex(a), B = hex(b); return toHex(A.map((v, i) => v + (B[i] - v) * t)); };
const dark = (c, t = 0.45) => mix(c, '#1a1630', t);   // outline / shade: dark tone of the fill, never black
const lite = (c, t = 0.3) => mix(c, '#ffffff', t);
const OL = (c, w = 3) => ` stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
const circ = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${extra}/>`;
const ell = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${extra}/>`;
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}"${extra}/>`;
const rrect = (x, y, w, h, r, fill, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(r)}" fill="${fill}"${extra}/>`;
const pth = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const stk = (d, col, w, extra = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const op = a => ` opacity="${a}"`;
const stops = s => s.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a !== undefined ? ` stop-opacity="${a}"` : ''}/>`).join('');
const rad = (id, s, extra = '') => `<radialGradient id="${id}"${extra}>${stops(s)}</radialGradient>`;
const lin = (id, s, x1 = 0, y1 = 0, x2 = 0, y2 = 1, extra = '') => `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"${extra}>${stops(s)}</linearGradient>`;
const linU = (id, s, y1, y2) => lin(id, s, 0, y1, 0, y2, ' gradientUnits="userSpaceOnUse"');
const glow = (id, col, a = 0.5) => rad(id, [['0', col, a], ['0.45', col, a * 0.45], ['1', col, 0]]);
const star5 = (cx, cy, R, r, rot = -90) => { let d = ''; for (let i = 0; i < 10; i++) { const a = (rot + i * 36) * Math.PI / 180, q = i % 2 ? r : R; d += (i ? 'L' : 'M') + f(cx + Math.cos(a) * q) + ' ' + f(cy + Math.sin(a) * q); } return d + 'Z'; };
const twinkle = (cx, cy, R, k = 0.22) => {
  let d = '';
  for (let i = 0; i < 4; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 2, b = a + Math.PI / 2;
    const x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R, nx = cx + Math.cos(b) * R, ny = cy + Math.sin(b) * R;
    const m = a + Math.PI / 4, qx = cx + Math.cos(m) * R * k, qy = cy + Math.sin(m) * R * k;
    d += (i ? '' : `M${f(x)} ${f(y)}`) + `Q${f(qx)} ${f(qy)} ${f(nx)} ${f(ny)}`;
  }
  return d + 'Z';
};
// emit a group (absolute coords) again shifted by ±tw when it crosses an edge of a tile tw wide
const wrapG = (x0, x1, body, tw = W) => body + (x0 < 0 ? `<g transform="translate(${tw} 0)">${body}</g>` : '') + (x1 > tw ? `<g transform="translate(${-tw} 0)">${body}</g>` : '');
// periodic ridge: y(x) = base + Σ amp·sin(2πk·x/W + ph), whole periods → seamless
const ridgeY = (x, base, terms) => terms.reduce((y, [k, a, p]) => y + a * Math.sin(2 * Math.PI * k * x / W + p), base);
const ridge = (base, terms, bottom = H, step = 8) => { let d = `M0 ${bottom}`; for (let x = 0; x <= W; x += step) d += `L${x} ${f(ridgeY(x, base, terms))}`; return d + `L${W} ${bottom}Z`; };
const write = (rel, s) => { const p = path.join(OUT, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };
// path shapes
const archPath = (cx, hw, top, bot) => `M${f(cx - hw)} ${f(bot)}V${f(top + hw)}A${f(hw)} ${f(hw)} 0 0 1 ${f(cx + hw)} ${f(top + hw)}V${f(bot)}Z`;
const circPath = (cx, cy, r) => `M${f(cx - r)} ${f(cy)}A${f(r)} ${f(r)} 0 1 0 ${f(cx + r)} ${f(cy)}A${f(r)} ${f(r)} 0 1 0 ${f(cx - r)} ${f(cy)}Z`;
// a small candle with a teardrop flame (flame kept small: it must never read as a firefly)
const candle = (x, y, h, wax = '#efe2cc', s = 1) => rrect(x - 4 * s, y - h, 8 * s, h, 2 * s, wax, OL(dark(wax, 0.4), 1.4))
  + pth(`M${f(x)} ${f(y - h - 13 * s)}Q${f(x + 5 * s)} ${f(y - h - 5 * s)} ${f(x)} ${f(y - h - 1.5 * s)}Q${f(x - 5 * s)} ${f(y - h - 5 * s)} ${f(x)} ${f(y - h - 13 * s)}Z`, '#ffb45a')
  + ell(x, y - h - 5 * s, 1.8 * s, 3 * s, '#fff1c8');

// ---------- palettes ----------
const Z = {
  dawn: { // Ch1 Courtyard Hall: golden-pink evening
    sky: [['0', '#8e7fc0'], ['0.3', '#b98fbe'], ['0.55', '#e8a2b0'], ['0.78', '#fbbf9e'], ['1', '#ffdcaa']],
    wall: '#8f81a6', wallDk: '#807398', frame: '#bcb0cc', sill: '#ab9ec0',
    floor: '#b08a6a', slab: '#7d6252', below: '#5a4c5c', bottom: '#2e2434',
    ceil: '#8a7ea0', beam: '#6a4a3a', iron: '#4e4a5e',
  },
  noon: { // Ch2 Portrait Gallery: lavender twilight
    sky: [['0', '#363a80'], ['0.35', '#5c5aa0'], ['0.65', '#9884bc'], ['0.85', '#c9a2c6'], ['1', '#e8bccb']],
    wall: '#4f6e72', wallDk: '#435f63', frame: '#8a7a92', sill: '#7a6c84',
    floor: '#8a3e4a', slab: '#5a3c32', below: '#3c3038', bottom: '#1e1820',
    ceil: '#5a5874', beam: '#4e3428', iron: '#3e3c4e',
  },
  sunset: { // Ch3 Spellbook Library: violet dusk, rising moon, mist
    sky: [['0', '#1e1a48'], ['0.35', '#382c6e'], ['0.62', '#5e4288'], ['0.84', '#8a5e98'], ['1', '#a8749e']],
    wall: '#2f4f4a', wallDk: '#284440', frame: '#5e6a78', sill: '#55606e',
    floor: '#6a4530', slab: '#4e3428', below: '#2c2630', bottom: '#161218',
    ceil: '#3c4052', beam: '#3e2a22', iron: '#34343e',
  },
  night: { // Ch4 Moonlit Tower: indigo night, big friendly moon
    sky: [['0', '#080c28'], ['0.45', '#121a48'], ['0.8', '#1c2760'], ['1', '#26336e']],
    wall: '#323a63', wallDk: '#2a3157', frame: '#4c5482', sill: '#454c78',
    floor: '#4a4f72', slab: '#363a5a', below: '#22263e', bottom: '#10121e',
    ceil: '#2c3150', beam: '#43333a', iron: '#2c2c3c',
  },
};
Object.keys(Z).forEach(k => { Z[k].skyTop = Z[k].sky[0][1]; Z[k].skyBottom = Z[k].sky[Z[k].sky.length - 1][1]; });

// =====================================================================================
// SKY (only the band y ≈ 150..340 is ever seen, through the windows)
// =====================================================================================
function puffy(x, y, w, col, shade, a = 1) {
  const h = w * 0.3, rr = [0.18, 0.28, 0.24, 0.15];
  let sh = rrect(x - w / 2, y - h * 0.35 + 3, w, h * 0.7, h * 0.35, shade), c = '';
  for (let i = 0; i < 4; i++) { const cx = x - w / 2 + w * (0.18 + i * 0.22), r = w * rr[i]; sh += circ(cx, y - r * 0.55 + 3, r, shade); c += circ(cx, y - r * 0.55, r, col); }
  c += rrect(x - w / 2, y - h * 0.38, w, h * 0.66, h * 0.33, col);
  return wrapG(x - w * 0.62, x + w * 0.62, `<g${op(a)}>${sh}${c}</g>`);
}
const streak = (x, y, w, h, col, top, a) => wrapG(x - w / 2, x + w / 2, `<g${op(a)}>` + rrect(x - w / 2, y - h / 2, w, h, h / 2, col) + rrect(x - w * 0.42, y - h / 2, w * 0.7, h * 0.45, h * 0.22, top) + '</g>');
const bird = (x, y, s, col) => stk(`M${f(x - 6 * s)} ${f(y - 2 * s)}Q${f(x - 3 * s)} ${f(y - 4 * s)} ${f(x)} ${f(y)}Q${f(x + 3 * s)} ${f(y - 4 * s)} ${f(x + 6 * s)} ${f(y - 2 * s)}`, col, 1.6 * s);
function starField(R, n, y0, y1, col, rMax, aMax, avoid = []) {
  let b = '';
  for (let i = 0; i < n; i++) {
    const x = R() * W, y = y0 + Math.pow(R(), 1.2) * (y1 - y0), r = 0.5 + R() * R() * rMax, a = 0.3 + R() * aMax;
    if (avoid.some(([ax, ay, ar]) => Math.hypot(x - ax, y - ay) < ar)) continue;
    b += wrapG(x - r, x + r, circ(x, y, r, col, op(f(a))));
  }
  return b;
}

function skyDawn(P) {
  const defs = lin('g', P.sky) + glow('sh', '#ffe2b8', 0.55);
  let b = rect(0, 0, W, H, 'url(#g)');
  // low warm evening sun, half hidden behind the garden (far layer)
  b += wrapG(600 - 300, 600 + 300, ell(600, 286, 300, 130, 'url(#sh)'));
  b += circ(600, 280, 44, '#ffe4bc', op(0.8)) + circ(600, 280, 34, '#fff0d4') + ell(590, 270, 12, 7, '#fffaf0', op(0.8));
  for (const [x, y, w] of [[180, 252, 360], [760, 232, 320], [460, 264, 260]]) b += wrapG(x - w / 2, x + w / 2, ell(x, y, w / 2, 5, '#fff0e4', op(0.4)));
  for (const [x, y, w, a] of [[120, 80, 160, 0.85], [420, 56, 120, 0.75], [560, 120, 170, 0.8], [860, 96, 140, 0.85], [270, 200, 130, 0.65], [900, 196, 110, 0.6], [720, 176, 96, 0.55], [60, 226, 90, 0.5]]) b += puffy(x, y, w, '#fde3e4', '#d4a8c6', a);
  b += `<g${op(0.45)}>` + bird(330, 168, 1, '#6e5a8e') + bird(350, 160, 0.8, '#6e5a8e') + bird(810, 150, 0.9, '#6e5a8e') + '</g>';
  return svg(W, H, b, defs);
}
function skyNoon(P) {
  const R = rng(55);
  const defs = lin('g', P.sky) + glow('mg', '#fff4d8', 0.28)
    + `<mask id="cm"><rect width="${W}" height="${H}" fill="#fff"/><circle cx="392" cy="194" r="20" fill="#000"/></mask>`;
  let b = rect(0, 0, W, H, 'url(#g)');
  b += starField(R, 70, 10, 250, '#f2eeff', 1.1, 0.5, [[380, 200, 40]]);
  for (const [x, y, r] of [[110, 60, 4], [520, 120, 3.4], [760, 50, 4], [880, 190, 3], [230, 170, 3]]) b += pth(twinkle(x, y, r), '#fbf6ff', op(0.8));
  // thin crescent
  b += circ(380, 200, 50, 'url(#mg)') + `<g mask="url(#cm)">` + circ(380, 200, 22, '#fbf0d4') + '</g>';
  for (const [x, y, w, h] of [[150, 238, 300, 9], [640, 214, 340, 10], [880, 262, 220, 7], [420, 280, 260, 7]]) b += streak(x, y, w, h, '#b894c4', '#d6b2d4', 0.5);
  return svg(W, H, b, defs);
}
function skySunset(P) {
  const R = rng(66);
  const defs = lin('g', P.sky) + glow('mg', '#ffe8d0', 0.3) + rad('md', [['0', '#fff6e6'], ['0.8', '#f7e2cc'], ['1', '#eed2bc']]);
  let b = rect(0, 0, W, H, 'url(#g)');
  b += starField(R, 60, 10, 220, '#efe8ff', 1, 0.45, [[640, 236, 70]]);
  for (const [x, y, r] of [[160, 120, 3.4], [430, 70, 3.8], [880, 150, 3]]) b += pth(twinkle(x, y, r), '#f8f2ff', op(0.75));
  // big rising moon, low over the hills
  b += circ(640, 236, 120, 'url(#mg)');
  b += circ(640, 236, 44, 'url(#md)') + circ(626, 226, 8, '#ecd8c4', op(0.6)) + circ(656, 250, 10, '#ecd8c4', op(0.5)) + circ(648, 216, 4.5, '#ecd8c4', op(0.55));
  for (const [x, y, w, h] of [[180, 180, 320, 10], [520, 150, 260, 8], [860, 206, 260, 9], [340, 250, 300, 8], [760, 290, 160, 6]]) b += streak(x, y, w, h, '#4a3a7c', '#6a5296', 0.6);
  return svg(W, H, b, defs);
}
function skyNight(P) {
  const R = rng(77);
  const defs = lin('g', P.sky) + glow('mg', '#fff2cc', 0.3) + rad('md', [['0', '#f8f0da'], ['0.75', '#efe2c0'], ['1', '#dfcda4']]);
  let b = rect(0, 0, W, H, 'url(#g)');
  b += starField(R, 190, 4, 330, '#e8eaff', 1.4, 0.6, [[300, 206, 70]]);
  for (const [x, y, r] of [[120, 160, 5], [520, 190, 4.5], [640, 90, 4], [780, 250, 5], [900, 140, 4], [40, 290, 3.6], [460, 290, 3.6]]) b += pth(twinkle(x, y, r), '#fbf8ff', op(0.9));
  // big round friendly moon (no face): warm cream, soft craters, a wide halo
  b += circ(300, 206, 150, 'url(#mg)');
  b += circ(300, 206, 50, 'url(#md)');
  for (const [dx, dy, r, a] of [[-18, -14, 9, 0.5], [15, 17, 12, 0.4], [21, -20, 5, 0.5], [-23, 20, 6, 0.45], [3, -3, 4, 0.35]]) b += circ(300 + dx, 206 + dy, r, '#e2cfa4', op(a));
  b += pth(`M${300 - 38} ${206 - 22}A45 45 0 0 1 ${300 - 8} ${206 - 45}`, 'none', OL('#ffffff', 4) + op(0.4));
  // a few soft blue clouds drifting in front of the stars
  for (const [x, y, w, h] of [[640, 300, 300, 9], [120, 120, 240, 8], [880, 330, 200, 7]]) b += streak(x, y, w, h, '#2e3a78', '#3e4a8a', 0.7);
  return svg(W, H, b, defs);
}

// =====================================================================================
// FAR: the outside seen through the windows (y ≈ 160..340 matters). Opaque below y 500.
// =====================================================================================
function farDawn(P) {
  const R = rng(11);
  const defs = linU('lawn', [['0', '#b4b088'], ['1', '#7e8a6a']], 290, H) + linU('hz', [['0', P.skyBottom, 0], ['1', P.skyBottom, 0.45]], 230, 290);
  let b = '';
  // hazy distant hills + a far castle wall line
  b += pth(ridge(250, [[2, 10, 0.5], [3, 7, 2.1], [5, 4, 0.4]], 300), '#cfa2aa');
  b += pth(ridge(268, [[1, 6, 1.3], [4, 6, 0.7], [7, 3, 2.2]], 300), '#b49098');
  b += rect(0, 230, W, 62, 'url(#hz)');
  // the lawn
  b += rect(0, 288, W, H - 288, 'url(#lawn)');
  // low garden wall (stone) with a coping
  b += rect(0, 280, W, 14, '#c4a8aa') + rect(0, 278, W, 4, '#dcc4c0');
  for (let x = 0; x < W; x += 32) b += rect(x, 282, 1.4, 12, '#a68a90', op(0.7));
  // long hedges with rounded tops (muted sage)
  const hedge = (base, terms, col, sh) => pth(ridge(base, terms, H), col) + pth(ridge(base + 6, terms, H), sh, op(0.5));
  b += hedge(300, [[6, 3, 0.2], [12, 2, 1.1]], '#7d906e', '#6a7c5e');
  // gravel paths (two diagonal fans from the fountain)
  for (const cx of [480]) b += wrapG(cx - 300, cx + 300, pth(`M${cx - 30} 330L${cx + 30} 330L${cx + 260} ${H}L${cx - 260} ${H}Z`, '#d9c2a4', op(0.85)));
  // topiary: cones and balls in pots, alternating
  const topi = (x, y, s, kind) => {
    const g = '#7a8f6c', gd = '#5e7054', pot = '#b88a74';
    let t = rrect(x - 8 * s, y - 12 * s, 16 * s, 12 * s, 2 * s, pot, OL(dark(pot, 0.35), 1.4));
    if (kind) t += rect(x - 1.5 * s, y - 22 * s, 3 * s, 10 * s, '#7a6050') + circ(x, y - 32 * s, 13 * s, g, OL(gd, 1.6)) + ell(x - 4 * s, y - 37 * s, 5 * s, 3 * s, lite(g, 0.25), op(0.6));
    else t += pth(`M${f(x)} ${f(y - 52 * s)}Q${f(x + 15 * s)} ${f(y - 24 * s)} ${f(x + 13 * s)} ${f(y - 12 * s)}H${f(x - 13 * s)}Q${f(x - 15 * s)} ${f(y - 24 * s)} ${f(x)} ${f(y - 52 * s)}Z`, g, OL(gd, 1.6)) + ell(x - 4 * s, y - 34 * s, 3 * s, 8 * s, lite(g, 0.25), op(0.5));
    return wrapG(x - 20 * s, x + 20 * s, t);
  };
  [[60, 312, 1, 0], [150, 316, 1, 1], [330, 316, 1, 1], [400, 310, 0.9, 0], [580, 316, 1, 1], [640, 312, 1, 0], [800, 316, 1, 1], [890, 312, 0.9, 0]].forEach(([x, y, s, k]) => { b += topi(x, y, s, k); });
  // fountain at x 480: basin, pillar, upper bowl, water arcs
  const fx = 480, water = '#c4dcec', st = '#d4c0c4', sd = '#a48c96';
  let fo = ell(fx, 334, 70, 12, st, OL(sd, 2)) + ell(fx, 330, 62, 7, water) + rect(fx - 8, 290, 16, 40, st, OL(sd, 1.6));
  fo += ell(fx, 292, 30, 7, st, OL(sd, 1.6)) + ell(fx, 289, 25, 4, water) + rect(fx - 3, 270, 6, 20, st) + circ(fx, 268, 6, st, OL(sd, 1.4));
  fo += stk(`M${fx} 262Q${fx - 16} 252 ${fx - 26} 286M${fx} 262Q${fx + 16} 252 ${fx + 26} 286`, '#e4f0f8', 2.4, op(0.9));
  fo += stk(`M${fx - 22} 292Q${fx - 44} 296 ${fx - 52} 326M${fx + 22} 292Q${fx + 44} 296 ${fx + 52} 326`, '#e4f0f8', 2, op(0.8));
  b += fo;
  // flower dots on the lawn (soft pink / cream, tiny)
  for (let i = 0; i < 60; i++) { const x = R() * W, y = 340 + R() * 160; b += wrapG(x - 3, x + 3, circ(x, y, 1.6 + R() * 1.2, R() < 0.5 ? '#f0c4cc' : '#f4e6cc', op(0.8))); }
  return svg(W, H, b, defs);
}
function farNoon(P) {
  const R = rng(22);
  const defs = linU('hz', [['0', P.skyBottom, 0], ['1', P.skyBottom, 0.4]], 220, 300);
  let b = '';
  b += pth(ridge(248, [[1, 14, 0.4], [2, 10, 2.2], [5, 4, 1.0]]), '#8a78a8');
  b += pth(ridge(276, [[1, 12, 2.6], [3, 10, 0.8], [6, 4, 2.0]]), '#6e6696');
  b += rect(0, 220, W, 80, 'url(#hz)');
  // a distant village on the second ridge: little houses with warm windows, a chapel spire
  const house = (x, y, s, wall, roof) => {
    let h = rect(x - 9 * s, y - 14 * s, 18 * s, 14 * s, wall) + pth(`M${f(x - 11 * s)} ${f(y - 13 * s)}L${f(x)} ${f(y - 24 * s)}L${f(x + 11 * s)} ${f(y - 13 * s)}Z`, roof);
    h += rect(x - 5 * s, y - 10 * s, 3.5 * s, 4 * s, '#ffd88e') + (R() < 0.6 ? rect(x + 2 * s, y - 10 * s, 3.5 * s, 4 * s, '#ffcc7a', op(0.9)) : '');
    return h;
  };
  const village = (cx) => {
    let v = '';
    const y0 = ridgeY(cx, 276, [[1, 12, 2.6], [3, 10, 0.8], [6, 4, 2.0]]) + 6;
    // chapel
    v += rect(cx + 2, y0 - 46, 12, 46, '#9a90b4') + pth(`M${cx} ${y0 - 45}L${cx + 8} ${y0 - 68}L${cx + 16} ${y0 - 45}Z`, '#4e4672') + rect(cx + 6, y0 - 38, 4, 6, '#ffd88e');
    for (const [dx, s] of [[-70, 1], [-48, 0.85], [-28, 1.1], [30, 0.9], [50, 1.05], [72, 0.8], [-90, 0.75]]) v += house(cx + dx, y0 + 2 + Math.abs(dx) * 0.06, s, R() < 0.5 ? '#a89cbc' : '#968cb0', R() < 0.5 ? '#5a4c7a' : '#6a4e6e');
    for (const dx of [-104, -10, 88]) v += circ(cx + dx, y0 - 4, 9, '#4e5a7c') + circ(cx + dx + 8, y0 - 1, 7, '#465274');
    return wrapG(cx - 120, cx + 120, v);
  };
  b += village(300) + village(770);
  // front hills
  b += pth(ridge(318, [[1, 10, 1.1], [2, 9, 2.9], [4, 5, 0.3]]), '#555486');
  b += pth(ridge(360, [[1, 8, 0.2], [3, 8, 1.6], [5, 3, 2.8]]), '#47467a');
  // round trees along the front hill + a winding path
  for (let i = 0; i < 14; i++) { const x = i * 68 + R() * 30, y = ridgeY(x, 318, [[1, 10, 1.1], [2, 9, 2.9], [4, 5, 0.3]]) + 4, r = 9 + R() * 6; b += wrapG(x - r, x + r, rect(x - 1.5, y, 3, 8, '#3e3a5e') + circ(x, y - r * 0.6, r, '#4a5680') + circ(x - r * 0.3, y - r, r * 0.4, '#5a6690', op(0.6))); }
  b += pth(ridge(420, [[1, 6, 2.0], [2, 5, 0.7]]), '#3c3c6c');
  return svg(W, H, b, defs);
}
function farSunset(P) {
  const R = rng(33);
  const defs = linU('lake', [['0', '#6e5c9c'], ['1', '#3a3268']], 300, 400) + linU('mist', [['0', '#b49ac8', 0], ['0.5', '#b49ac8', 0.45], ['1', '#b49ac8', 0]], 0, 1);
  let b = '';
  const pines = (base, terms, col, h, spacing, seed) => {
    const Q = rng(seed); let s = pth(ridge(base + h * 0.3, terms, H), col);
    for (let x = 0; x < W; x += spacing) {
      const xx = x + Q() * spacing * 0.6, y = ridgeY(xx, base, terms) + h * 0.35, th = h * (0.7 + Q() * 0.5), w = th * 0.34;
      let t = rect(xx - w * 0.12, y - th * 0.12, w * 0.24, th * 0.14, dark(col, 0.2));
      for (let k = 0; k < 3; k++) { const ty = y - th * 0.1 - k * th * 0.28, tw = w * (1 - k * 0.24), tt = th * 0.42; t += pth(`M${f(xx)} ${f(ty - tt)}Q${f(xx + tw * 0.3)} ${f(ty - tt * 0.5)} ${f(xx + tw)} ${f(ty)}H${f(xx - tw)}Q${f(xx - tw * 0.3)} ${f(ty - tt * 0.5)} ${f(xx)} ${f(ty - tt)}Z`, col); }
      s += wrapG(xx - w, xx + w, t);
    }
    return s;
  };
  b += pines(262, [[1, 12, 0.8], [2, 8, 2.4], [5, 4, 0.2]], '#3e3672', 30, 22, 3);
  b += `<g${op(0.8)}>` + rect(0, 262, W, 34, 'url(#mist)') + '</g>';
  b += pines(284, [[1, 8, 2.2], [3, 6, 1.1], [6, 3, 0.4]], '#2e2a5c', 34, 26, 7);
  // the lake
  b += rect(0, 300, W, 100, 'url(#lake)') + rect(0, 300, W, 2, '#9a86c0', op(0.7));
  for (let i = 0; i < 26; i++) { const x = R() * W, y = 306 + Math.pow(R(), 1.4) * 80, w = 14 + R() * 40; b += wrapG(x - w / 2, x + w / 2, rrect(x - w / 2, y, w, 1.8, 0.9, '#c4b2dc', op(f(0.25 + R() * 0.35)))); }
  // a moonlit shimmer path (soft, centred where the moon sits in the sky tile)
  for (let i = 0; i < 8; i++) { const y = 306 + i * 9, w = 50 - i * 3; b += wrapG(640 - w, 640 + w, rrect(640 - w / 2 + (i % 2 ? 6 : -6), y, w, 2.4, 1.2, '#efe0d4', op(0.45))); }
  // mist ribbons over the water
  for (const [x, y, w] of [[200, 322, 360], [720, 344, 320], [470, 300, 260]]) b += wrapG(x - w / 2, x + w / 2, ell(x, y, w / 2, 7, '#c8b4dc', op(0.35)));
  // near shore with dark pines
  b += pines(400, [[1, 8, 0.6], [2, 6, 2.0], [4, 4, 1.4]], '#221f46', 70, 52, 11);
  return svg(W, H, b, defs);
}
function farNight(P) {
  const R = rng(44);
  const defs = linU('hz', [['0', P.skyBottom, 0], ['1', P.skyBottom, 0.35]], 260, 340);
  let b = '';
  b += pth(ridge(300, [[1, 14, 0.9], [2, 10, 2.6], [5, 4, 0.2]]), '#1e2652');
  // other castle towers: round towers with pointy cone roofs, little flags, warm lit windows
  const tower = (x, base, w, top, roofH, col, roof, lit) => {
    const rd = dark(col, 0.3);
    let t = rect(x - w / 2, top, w, base - top, col) + rect(x + w * 0.18, top, w * 0.32, base - top, rd, op(0.5));
    // crenel ring under the roof
    t += rect(x - w / 2 - 4, top - 6, w + 8, 8, lite(col, 0.06));
    t += pth(`M${f(x - w / 2 - 6)} ${f(top - 5)}L${f(x)} ${f(top - 5 - roofH)}L${f(x + w / 2 + 6)} ${f(top - 5)}Z`, roof) + pth(`M${f(x)} ${f(top - 5 - roofH)}L${f(x + w / 2 + 6)} ${f(top - 5)}H${f(x + w * 0.1)}Z`, dark(roof, 0.25), op(0.6));
    t += stk(`M${f(x)} ${f(top - 5 - roofH)}V${f(top - 18 - roofH)}`, '#6e6a8a', 1.6) + pth(`M${f(x)} ${f(top - 18 - roofH)}l12 3.5l-12 3.5Z`, '#8e6a9a');
    for (const [dy, dx] of lit) t += rrect(x + dx - 3, top + dy, 6, 9, 3, '#ffcf7a') + rrect(x + dx - 4.5, top + dy - 1.5, 9, 12, 4, '#ffcf7a', op(0.25));
    return wrapG(x - w / 2 - 8, x + w / 2 + 14, t);
  };
  const towers = [[90, 360, 40, 214, 44, [[20, -6], [56, 6]]], [250, 360, 54, 250, 52, [[24, 0], [66, -10]]], [420, 360, 34, 196, 40, [[22, 2], [70, -4]]],
    [610, 360, 48, 236, 50, [[26, -8], [30, 10]]], [790, 360, 38, 206, 46, [[20, 0], [64, 6]]], [900, 360, 30, 262, 32, [[22, 0]]]];
  // connecting walls with crenellations
  let wall = rect(0, 300, W, 60, '#28305e');
  for (let x = 0; x < W; x += 20) wall += rect(x, 292, 11, 10, '#28305e');
  for (const [x, , w, top, rh, lit] of towers) b += tower(x, 360, w, top, rh, '#2e3768', '#3c3270', lit);
  b += wall;
  for (const x of [170, 520, 700]) b += rrect(x - 3, 318, 6, 9, 3, '#ffcf7a', op(0.85));
  b += rect(0, 260, W, 80, 'url(#hz)');
  // dark wooded hill in front (opaque to the bottom)
  b += pth(ridge(352, [[1, 8, 2.0], [3, 7, 0.4], [6, 3, 1.7]]), '#161c40');
  for (let i = 0; i < 24; i++) { const x = i * 40 + R() * 20, y = ridgeY(x, 352, [[1, 8, 2.0], [3, 7, 0.4], [6, 3, 1.7]]) + 6, r = 8 + R() * 7; b += wrapG(x - r, x + r, circ(x, y, r, '#1a2148')); }
  return svg(W, H, b, defs);
}

// =====================================================================================
// MID: the corridor back wall, opaque except 2 window holes per 960 (centres x 240 and 720).
// =====================================================================================
const WX = [240, 720];
const HOLES = {
  dawn: { kind: 'arch', hw: 88, top: 160, bot: 336 },
  noon: { kind: 'arch', hw: 74, top: 166, bot: 332 },
  sunset: { kind: 'arch', hw: 72, top: 156, bot: 336 },
  night: { kind: 'circle', cy: 248, r: 84 },
};
const holePath = (h, cx, grow = 0) => h.kind === 'arch' ? archPath(cx, h.hw + grow, h.top - grow, h.bot + grow) : circPath(cx, h.cy, h.r + grow);
const holeRange = h => h.kind === 'circle' ? [h.cy - h.r, h.cy + h.r] : [h.top, h.bot];
const holeHW = h => h.kind === 'circle' ? h.r : h.hw;

// stone voussoir ring around a hole: ring fill + radial joints
function stoneFrame(h, cx, ring, col, ol) {
  let s = pth(holePath(h, cx, ring) + holePath(h, cx), col, ` fill-rule="evenodd"${OL(ol, 2.2)}`);
  let joints = '';
  if (h.kind === 'arch') {
    const cy = h.top + h.hw;
    for (let i = 1; i < 9; i++) { const a = Math.PI + i * Math.PI / 9, c = Math.cos(a), sn = Math.sin(a); joints += `M${f(cx + c * h.hw)} ${f(cy + sn * h.hw)}L${f(cx + c * (h.hw + ring))} ${f(cy + sn * (h.hw + ring))}`; }
    for (let y = cy + 30; y < h.bot; y += 34) for (const sd of [-1, 1]) joints += `M${f(cx + sd * h.hw)} ${f(y)}H${f(cx + sd * (h.hw + ring))}`;
  } else {
    for (let i = 0; i < 14; i++) { const a = i * Math.PI / 7, c = Math.cos(a), sn = Math.sin(a); joints += `M${f(cx + c * h.r)} ${f(h.cy + sn * h.r)}L${f(cx + c * (h.r + ring))} ${f(h.cy + sn * (h.r + ring))}`; }
  }
  s += stk(joints, ol, 1.6, op(0.7));
  // inner reveal (depth) and a top light edge
  s += pth(holePath(h, cx, 5) + holePath(h, cx), dark(col, 0.3), ' fill-rule="evenodd"');
  return s;
}
const sill = (h, cx, col, ol) => { const [, bot] = holeRange(h), hw = holeHW(h); return rrect(cx - hw - 22, bot + 4, 2 * hw + 44, 12, 3, col, OL(ol, 2)) + rect(cx - hw - 18, bot + 16, 2 * hw + 36, 4, dark(col, 0.35), op(0.6)); };
// a wall sconce with one candle and a soft warm glow (glow id 'cg' must be defined)
const sconce = (x, y, iron) => circ(x, y - 22, 34, 'url(#cg)') + pth(`M${x - 10} ${y}H${x + 10}L${x + 6} ${y + 6}H${x - 6}Z`, iron, OL(dark(iron, 0.4), 1.4))
  + stk(`M${x} ${y + 6}V${y + 16}Q${x} ${y + 22} ${x - 8} ${y + 22}`, iron, 2.4) + candle(x, y, 14, '#e8dccb');

function midLayer(z, P) {
  const h = HOLES[z], R = rng({ dawn: 101, noon: 202, sunset: 303, night: 404 }[z]);
  const holes = WX.map(x => holePath(h, x)).join('');
  const ol = dark(P.wall, 0.45);
  let defs = `<clipPath id="wc"><path clip-rule="evenodd" d="M0 0H${W}V${H}H0Z${holes}"/></clipPath>`
    + linU('sh', [['0', dark(P.wall, 0.5), 0.75], ['0.24', dark(P.wall, 0.3), 0.12], ['0.32', P.wall, 0], ['0.74', P.wall, 0], ['0.82', dark(P.wall, 0.3), 0.2], ['1', dark(P.wall, 0.5), 0.7]], 0, H)
    + glow('cg', '#ffc47a', 0.3);
  let wall = rect(0, 0, W, H, P.wall);
  let deco = '';                      // drawn on the wall (clipped out of the holes)
  let front = '';                     // frames and sills (drawn over the holes' edges)
  const blocks = (rowH, bw, line, hiA) => {   // stone blocks: mortar lines + a few lighter/darker stones
    let s = '';
    for (let y = 0, row = 0; y < H; y += rowH, row++) {
      s += rect(0, y, W, 2, line, op(0.7));
      for (let x = (row % 2 ? bw / 2 : 0); x < W; x += bw) s += rect(x, y, 2, rowH, line, op(0.7));
    }
    for (let i = 0; i < 40; i++) {
      const row = Math.floor(R() * (H / rowH)), col = Math.floor(R() * (W / bw)), x = col * bw + (row % 2 ? bw / 2 : 0) + 3, y = row * rowH + 3;
      s += wrapG(x, x + bw - 5, rrect(x, y, bw - 5, rowH - 5, 3, R() < 0.6 ? lite(P.wall, 0.07) : dark(P.wall, 0.08), op(0.7)));
    }
    return s;
  };

  if (z === 'dawn') {
    wall += blocks(36, 72, P.wallDk);
    // wainscot of warm wood below a moulding (y 372)
    const wood = '#7a5e66', wd = dark(wood, 0.35);
    wall += rect(0, 372, W, H - 372, wood) + rect(0, 366, W, 10, lite(P.wall, 0.2), OL(ol, 1.5));
    for (let x = 10; x < W; x += 80) wall += rrect(x, 388, 60, 130, 4, 'none', OL(wd, 1.8) + op(0.6));
    // hanging banners (plain, no letters / crests): rod, two-tone cloth with a swallow-tail hem, tassels
    const banner = (cx, c1, c2) => {
      let s = rect(cx - 44, 150, 88, 6, P.iron, OL(dark(P.iron, 0.4), 1.4)) + circ(cx - 46, 153, 5, P.iron) + circ(cx + 46, 153, 5, P.iron);
      const d = `M${cx - 34} 156H${cx + 34}V326L${cx} 304L${cx - 34} 326Z`;
      s += pth(d, c1, OL(dark(c1, 0.4), 2.4));
      s += pth(`M${cx - 12} 156H${cx + 12}V312L${cx} 304L${cx - 12} 312Z`, c2, op(0.9));
      s += pth(`M${cx} 190L${cx + 14} 214L${cx} 238L${cx - 14} 214Z`, lite(c1, 0.35), op(0.75));   // plain diamond
      s += rect(cx - 34, 172, 68, 3, lite(c1, 0.2), op(0.6)) + rect(cx + 18, 160, 10, 150, dark(c1, 0.15), op(0.35));
      for (const tx of [cx - 34, cx + 34]) s += stk(`M${tx} 326V338`, '#d8c08c', 2) + circ(tx, 341, 3.5, '#c8aa78');
      return s;
    };
    deco += banner(480, '#9a6478', '#7e8eaa') + wrapG(-50, 50, banner(0, '#6e7fa0', '#a8768a'));
    deco += sconce(384, 248, P.iron) + sconce(576, 248, P.iron) + wrapG(-150, -60, sconce(-96, 248, P.iron)) + wrapG(60, 150, sconce(96, 248, P.iron));
    for (const x of WX) front += stoneFrame(h, x, 20, P.frame, ol) + sill(h, x, P.sill, ol);
  } else if (z === 'noon') {
    // muted teal wood panelling: stiles, raised panels above + below a chair rail (y 360), a picture rail (y 136)
    for (let x = 0; x < W; x += 120) wall += rect(x - 6, 0, 12, H, P.wallDk) + rect(x - 6, 0, 2, H, lite(P.wall, 0.1), op(0.5));
    for (let x = 0; x < W; x += 120) wall += rrect(x + 14, 150, 92, 196, 5, lite(P.wall, 0.04), OL(dark(P.wall, 0.3), 2) + op(0.8)) + rrect(x + 22, 158, 76, 180, 3, 'none', OL(lite(P.wall, 0.12), 1.4) + op(0.5)) + rrect(x + 14, 382, 92, 140, 5, 'none', OL(dark(P.wall, 0.3), 2) + op(0.7));
    wall += rect(0, 354, W, 14, dark(P.wall, 0.18), OL(ol, 1.5)) + rect(0, 354, W, 3, lite(P.wall, 0.15)) + rect(0, 132, W, 8, dark(P.wall, 0.2));
    // framed landscape paintings (no faces): gilded-but-muted frames on cords from the picture rail
    const painting = (cx, cy, w, ht, kind) => {
      const fr = '#8a7650', fd = dark(fr, 0.45);
      let s = stk(`M${cx - w * 0.3} ${cy - ht / 2}L${cx} 138L${cx + w * 0.3} ${cy - ht / 2}`, '#2e3e40', 1.4) + circ(cx, 138, 3, fr);
      s += rrect(cx - w / 2 - 9, cy - ht / 2 - 9, w + 18, ht + 18, 3, fr, OL(fd, 2.2)) + rect(cx - w / 2 - 3, cy - ht / 2 - 3, w + 6, ht + 6, dark(fr, 0.25));
      const x0 = cx - w / 2, y0 = cy - ht / 2;
      const id = 'pc' + kind;
      defs += `<clipPath id="${id}"><rect x="${x0}" y="${y0}" width="${w}" height="${ht}"/></clipPath>`;
      let p = rect(x0, y0, w, ht, kind ? '#8a9ab8' : '#b89aa8') + rect(x0, y0 + ht * 0.45, w, ht, kind ? '#a8b4c4' : '#d4b0a8', op(0.6));
      if (kind === 0) {          // hills, a lake and a little tree
        p += circ(x0 + w * 0.72, y0 + ht * 0.3, 10, '#ecd8b8', op(0.9));
        p += pth(`M${x0} ${y0 + ht * 0.62}Q${x0 + w * 0.3} ${y0 + ht * 0.36} ${x0 + w * 0.6} ${y0 + ht * 0.58}T${x0 + w} ${y0 + ht * 0.5}V${y0 + ht}H${x0}Z`, '#6e8a72');
        p += rect(x0, y0 + ht * 0.74, w, ht * 0.1, '#8aa0b4') + pth(`M${x0} ${y0 + ht * 0.84}Q${x0 + w / 2} ${y0 + ht * 0.78} ${x0 + w} ${y0 + ht * 0.86}V${y0 + ht}H${x0}Z`, '#5a7460');
        p += rect(x0 + w * 0.24, y0 + ht * 0.5, 3, 14, '#5a4a40') + circ(x0 + w * 0.25, y0 + ht * 0.48, 10, '#4e6e5a');
      } else {                   // a little castle on a hill under a pale moon
        p += circ(x0 + w * 0.25, y0 + ht * 0.28, 8, '#f0e6cc', op(0.9));
        p += pth(`M${x0} ${y0 + ht * 0.7}Q${x0 + w / 2} ${y0 + ht * 0.46} ${x0 + w} ${y0 + ht * 0.68}V${y0 + ht}H${x0}Z`, '#5e7466');
        const tx = x0 + w * 0.6, ty = y0 + ht * 0.55;
        p += rect(tx - 14, ty - 14, 28, 14, '#7a7690') + rect(tx - 6, ty - 28, 12, 16, '#7a7690') + pth(`M${tx - 8} ${ty - 28}L${tx} ${ty - 40}L${tx + 8} ${ty - 28}Z`, '#6a4e6e') + rect(tx - 2, ty - 22, 4, 5, '#ecc890');
      }
      s += `<g clip-path="url(#${id})">${p}</g>` + rect(x0 + 4, y0 + 4, w - 8, 3, '#ffffff', op(0.18));
      return s;
    };
    deco += painting(480, 240, 132, 96, 0) + wrapG(-80, 80, painting(0, 244, 110, 120, 1));
    // standing candelabras on brackets beside the paintings (three small candles)
    const candelabra = (x, y) => {
      const ir = P.iron;
      let s = circ(x, y - 30, 40, 'url(#cg)') + stk(`M${x} ${y + 26}V${y}M${x - 18} ${y - 4}Q${x - 18} ${y + 8} ${x} ${y + 8}Q${x + 18} ${y + 8} ${x + 18} ${y - 4}`, ir, 3) + rrect(x - 10, y + 24, 20, 6, 2, ir);
      for (const dx of [-18, 0, 18]) s += rect(x + dx - 5, y - 4 - (dx ? 0 : 6), 10, 3, ir) + candle(x + dx, y - 4 - (dx ? 0 : 6), 12, '#e6dccb', 0.9);
      return s;
    };
    deco += candelabra(372, 252) + candelabra(588, 252) + wrapG(-150, -60, candelabra(-104, 252)) + wrapG(60, 150, candelabra(104, 252));
    for (const x of WX) front += stoneFrame(h, x, 16, P.frame, dark(P.frame, 0.45)) + sill(h, x, P.sill, dark(P.sill, 0.45));
  } else if (z === 'sunset') {
    // deep green-teal plaster with faint vertical stripes, a dark skirting
    for (let x = 0; x < W; x += 24) wall += rect(x, 0, 10, H, P.wallDk, op(0.45));
    wall += rect(0, 380, W, H - 380, dark(P.wall, 0.2)) + rect(0, 376, W, 6, lite(P.wall, 0.1));
    // tall bookshelves between the windows (muted spines, darkened inside)
    const shelf = (cx, hw, ladder) => {
      const x0 = cx - hw, x1 = cx + hw, wood = '#4a3428', wd = dark(wood, 0.4), inner = dark(wood, 0.35);
      let s = rect(x0 - 6, 112, x1 - x0 + 12, 330, wood, OL(wd, 2.5)) + rect(x0, 126, x1 - x0, 316, inner);
      s += pth(`M${x0 - 12} 116Q${cx} 92 ${x1 + 12} 116V124H${x0 - 12}Z`, wood, OL(wd, 2));   // arched crown
      const books = ['#7a4a52', '#4e5e7e', '#6a5276', '#4e6e66', '#8a6a4e', '#5a4a6a', '#6e5a52', '#3e5a6a'].map(c => mix(c, P.wall, 0.22));
      for (const sy of [196, 270, 344, 418]) {
        let x = x0 + 4;
        while (x < x1 - 10) {
          const w = 7 + R() * 8, ht = 40 + R() * 22, col = books[Math.floor(R() * books.length)], roll = R();
          if (roll < 0.06 && x < x1 - 40) {   // a little stack lying flat
            for (let k = 0; k < 3; k++) { const bc = books[(((k * 3 + Math.floor(x)) % 8) + 8) % 8]; s += rect(x, sy - 10 - k * 10, 26, 9, bc, OL(dark(bc, 0.35), 1)); }
            x += 30; continue;
          }
          if (roll > 0.93) { s += `<g transform="rotate(10 ${f(x)} ${sy})">` + rect(x, sy - ht, w, ht, col, OL(dark(col, 0.45), 1.2)) + '</g>'; x += w + 6; continue; }
          s += rect(x, sy - ht, w, ht, col, OL(dark(col, 0.45), 1.2)) + rect(x + 1.5, sy - ht + 7, w - 3, 2, lite(col, 0.3), op(0.55));
          x += w + 1.2;
        }
        s += rect(x0, sy, x1 - x0, 7, wood, OL(wd, 1.4));
      }
      if (ladder) {    // a rolling library ladder leaning on the shelf
        const lw = '#6a4a36', ld = dark(lw, 0.4);
        s += `<g transform="rotate(-8 ${cx + 40} 440)">` + rect(cx + 20, 150, 7, 290, lw, OL(ld, 1.6)) + rect(cx + 60, 150, 7, 290, lw, OL(ld, 1.6));
        for (let y = 176; y < 436; y += 34) s += rect(cx + 24, y, 40, 5, lw, OL(ld, 1.2));
        s += '</g>';
      }
      // a floating candle above each shelf (the library is a bit magic)
      s += candle(cx - hw * 0.5, 100, 14, '#e6dccb') + candle(cx + hw * 0.5, 94, 12, '#e6dccb');
      return s;
    };
    deco += shelf(480, 136, true) + wrapG(-110, 110, shelf(0, 100, false));
    for (const x of WX) front += stoneFrame(h, x, 18, P.frame, dark(P.frame, 0.5)) + sill(h, x, P.sill, dark(P.sill, 0.5));
  } else { // night: deep indigo stone, round windows, a carved spiral trim, a moon-and-stars tapestry
    wall += blocks(40, 80, P.wallDk);
    wall += rect(0, 132, W, 10, dark(P.wall, 0.2)) + rect(0, 378, W, 12, lite(P.wall, 0.08), OL(ol, 1.5));
    // stone spiral relief at x 0 (between the windows on the tile edge)
    const spiral = (cx, cy) => {
      let d = '';
      for (let t = 0; t <= 4.2 * Math.PI; t += 0.18) { const r = 4 + t * 4.2, x = cx + Math.cos(t) * r, y = cy + Math.sin(t) * r; d += (t ? 'L' : 'M') + f(x) + ' ' + f(y); }
      return stk(d, dark(P.wall, 0.3), 8) + stk(d, lite(P.wall, 0.14), 4);
    };
    deco += wrapG(-70, 70, spiral(0, 252) + circ(0, 252, 72, 'none', OL(dark(P.wall, 0.25), 6)) + circ(0, 252, 72, 'none', OL(lite(P.wall, 0.1), 2)));
    // tapestry between the windows: deep plum cloth with a crescent and little stars (plain shapes)
    const tap = (cx) => {
      const c1 = '#4a3a6a', c2 = '#5e4c84';
      let s = rect(cx - 52, 150, 104, 6, P.iron) + circ(cx - 54, 153, 5, P.iron) + circ(cx + 54, 153, 5, P.iron);
      s += pth(`M${cx - 44} 156H${cx + 44}V320Q${cx + 22} 330 ${cx} 320Q${cx - 22} 330 ${cx - 44} 320Z`, c1, OL(dark(c1, 0.4), 2.4));
      s += rect(cx - 36, 164, 72, 148, c2, op(0.5)) + rect(cx - 44, 170, 88, 3, '#8a7aa8', op(0.6)) + rect(cx - 44, 300, 88, 3, '#8a7aa8', op(0.6));
      s += `<mask id="tm"><rect x="${cx - 40}" y="200" width="80" height="80" fill="#fff"/><circle cx="${cx + 8}" cy="230" r="17" fill="#000"/></mask>`;
      s += `<g mask="url(#tm)">` + circ(cx - 2, 236, 20, '#d8cca8', op(0.75)) + '</g>';
      for (const [dx, dy, r] of [[22, 210, 5], [26, 266, 4], [-24, 280, 4.5], [-28, 196, 3.5]]) s += pth(star5(cx + dx, dy, r, r * 0.45), '#c8bcd8', op(0.7));
      for (let x = cx - 40; x <= cx + 40; x += 10) s += circ(x, 326, 2.4, '#8a7aa8');
      return s;
    };
    deco += tap(480);
    deco += sconce(378, 246, P.iron) + sconce(582, 246, P.iron);
    for (const x of WX) {
      front += stoneFrame(h, x, 20, P.frame, dark(P.frame, 0.45));
      front += rrect(x - 30, h.cy + h.r + 16, 60, 10, 3, P.sill, OL(dark(P.sill, 0.45), 2));   // keystone ledge
      // cross mullion (thin iron)
      front += rect(x - 1.5, h.cy - h.r, 3, 2 * h.r, '#3a3a52', op(0.85)) + rect(x - h.r, h.cy - 1.5, 2 * h.r, 3, '#3a3a52', op(0.85));
    }
  }
  // soft shading toward the ceiling and the floor (keeps the middle band calm and readable)
  const body = `<g clip-path="url(#wc)">${wall}${deco}${rect(0, 0, W, H, 'url(#sh)')}</g>` + front;
  return svg(W, H, body, defs);
}

// =====================================================================================
// BUILDING: the floor, 240x400, walking surface line y 16 (nothing above), opaque below; tiles every 240.
// =====================================================================================
function building(z, P) {
  const ol = dark(P.slab, 0.45);
  let defs = linU('bl', [['0', P.below], ['0.55', dark(P.below, 0.15)], ['1', P.bottom]], 104, 372) + glow('rg', '#ffb070', 0.32);
  let b = '';
  // walking surface y 16..40
  if (z === 'dawn') {        // warm flagstones
    b += rect(0, ROOF, BW, 24, P.floor) + rect(0, ROOF, BW, 3, lite(P.floor, 0.3)) + rect(0, 37, BW, 3, dark(P.floor, 0.3));
    for (const x of [0, 70, 130, 190]) b += rect(x, 19, 2, 18, dark(P.floor, 0.4), op(0.75));
    for (const [x, w] of [[8, 54], [76, 46], [138, 44], [196, 38]]) b += rect(x, 21, w, 2, lite(P.floor, 0.18), op(0.6));
  } else if (z === 'noon') { // dark wood boards with a red runner rug + cream border
    const wood = '#5a3c32';
    b += rect(0, ROOF, BW, 24, wood) + rect(0, ROOF, BW, 2, lite(wood, 0.25));
    b += rect(0, ROOF + 1, BW, 16, P.floor) + rect(0, ROOF + 1, BW, 2.5, lite(P.floor, 0.25)) + rect(0, ROOF + 15, BW, 2, dark(P.floor, 0.3));
    b += rect(0, ROOF + 5, BW, 1.6, '#d8b890', op(0.75)) + rect(0, ROOF + 12, BW, 1.6, '#d8b890', op(0.75));
    for (let x = 6; x < BW; x += 20) b += pth(`M${x} ${ROOF + 8.8}l4 -2.4l4 2.4l-4 2.4z`, '#c89a70', op(0.75));
    for (const x of [40, 160]) b += rect(x, 34, 1.6, 6, dark(wood, 0.4));
    b += rect(0, 37, BW, 3, dark(wood, 0.35));
  } else if (z === 'sunset') { // walnut planks
    b += rect(0, ROOF, BW, 24, P.floor) + rect(0, ROOF, BW, 3, lite(P.floor, 0.25)) + rect(0, 37, BW, 3, dark(P.floor, 0.3));
    for (const y of [24, 31]) b += rect(0, y, BW, 1.2, dark(P.floor, 0.3), op(0.7));
    for (const [x, y] of [[50, 19], [170, 19], [110, 25], [230, 25], [20, 32], [140, 32]]) b += rect(x, y, 1.6, 5.5, dark(P.floor, 0.45));
    for (const [x, y, w] of [[70, 21, 30], [180, 28, 26], [10, 28, 20]]) b += rrect(x, y, w, 1.2, 0.6, lite(P.floor, 0.15), op(0.6));
  } else {                   // slate tiles
    b += rect(0, ROOF, BW, 24, P.floor) + rect(0, ROOF, BW, 3, lite(P.floor, 0.28)) + rect(0, 37, BW, 3, dark(P.floor, 0.3));
    for (const x of [0, 60, 120, 180]) b += rect(x, 19, 2, 18, dark(P.floor, 0.45), op(0.8));
    for (const x of [30, 90, 150, 210]) b += rect(x - 18, 22, 22, 1.6, lite(P.floor, 0.15), op(0.6));
  }
  // slab front y 40..104: big dressed stones (period 120 / 240)
  b += rect(0, 40, BW, 64, P.slab) + rect(0, 40, BW, 4, dark(P.slab, 0.35));
  for (const [x, y, w, hh] of [[2, 46, 116, 26], [122, 46, 116, 26], [-58, 74, 116, 26], [62, 74, 116, 26], [182, 74, 116, 26]]) {
    b += wrapG(x, x + w, rrect(x, y, w, hh, 4, lite(P.slab, 0.06), OL(ol, 1.6)) + rect(x + 6, y + 3, w - 12, 2, lite(P.slab, 0.2), op(0.5)), BW);
  }
  b += rect(0, 100, BW, 4, dark(P.slab, 0.45));
  // the cellar below y 104..372: stone wall with a round cellar arch (barrel + candle glow), fading to the bottom
  b += rect(0, 104, BW, 296, 'url(#bl)');
  let m = '';
  for (let y = 104, row = 0; y < 340; y += 34, row++) { m += rect(0, y, BW, 2, dark(P.below, 0.35)); for (let x = row % 2 ? 30 : 0; x < BW; x += 60) m += rect(x, y, 2, 34, dark(P.below, 0.35)); }
  b += `<g${op(0.55)}>${m}</g>`;
  const ax = 120, inner = dark(P.below, 0.45);
  b += pth(archPath(ax, 62, 140, 380), lite(P.below, 0.08), OL(dark(P.below, 0.4), 2));
  b += pth(archPath(ax, 50, 152, 380), inner);
  b += ell(ax, 270, 70, 80, 'url(#rg)');
  for (let i = 1; i < 8; i++) { const a = Math.PI + i * Math.PI / 8; b += stk(`M${f(ax + Math.cos(a) * 50)} ${f(202 + Math.sin(a) * 50)}L${f(ax + Math.cos(a) * 62)} ${f(202 + Math.sin(a) * 62)}`, dark(P.below, 0.4), 1.4); }
  // a little barrel and a candle inside the arch (cosy, dim)
  const bar = mix(P.below, '#8a6a52', 0.5);
  b += ell(ax - 18, 268, 20, 26, bar, OL(dark(bar, 0.45), 1.8)) + stk(`M${ax - 37} 258H${ax + 1}M${ax - 37} 278H${ax + 1}`, dark(bar, 0.35), 2);
  b += candle(ax + 26, 292, 12, '#d8ccb8', 0.9);
  b += rect(0, 372, BW, 28, P.bottom);
  return svg(BW, BH, b, defs);
}

// =====================================================================================
// RAIL: the ceiling, 240x160, opaque y 0..144, beam underside exactly y 144; tiles every 240.
// Stone vault above (y 0..104), a sturdy dark-wood beam (104..144) with iron straps.
// =====================================================================================
function ceilingParts(z, P, x0, x1) {
  const ol = dark(P.ceil, 0.45), st = P.ceil;
  let s = rect(x0, 0, x1 - x0, 104, st);
  // stone courses (rows 26 tall, blocks 60 wide offset)
  for (let y = 0, row = 0; y < 104; y += 26, row++) {
    s += rect(x0, y, x1 - x0, 2, dark(st, 0.3), op(0.7));
    for (let x = (row % 2 ? 30 : 0); x < x1 + 60; x += 60) if (x >= x0 - 2 && x <= x1) s += rect(x, y, 2, 26, dark(st, 0.3), op(0.7));
  }
  for (const [x, y] of [[4, 3], [124, 29], [64, 55], [184, 3], [34, 29]]) if (x + 54 > x0 && x < x1) s += rrect(x, y, 54, 21, 3, lite(st, 0.06), op(0.7));
  // vault ribs: shallow stone arches springing from corbels every 120 (x 0 / 120)
  for (let cx = Math.floor(x0 / 120) * 120; cx <= x1 + 120; cx += 120) {
    s += stk(`M${cx - 60} 96Q${cx - 60} 34 ${cx} 30Q${cx + 60} 34 ${cx + 60} 96`, dark(st, 0.25), 7) + stk(`M${cx - 60} 94Q${cx - 60} 34 ${cx} 30Q${cx + 60} 34 ${cx + 60} 94`, lite(st, 0.12), 2.4);
  }
  s += rect(x0, 92, x1 - x0, 12, dark(st, 0.35));                            // shadow above the beam
  for (let cx = Math.floor(x0 / 120) * 120; cx <= x1 + 120; cx += 120) s += rrect(cx - 12, 84, 24, 20, 3, lite(st, 0.05), OL(ol, 1.6));   // corbels
  // dark-wood beam y 104..144
  const bm = P.beam;
  s += rect(x0, 104, x1 - x0, 40, bm) + rect(x0, 104, x1 - x0, 3, dark(bm, 0.35)) + rect(x0, 107, x1 - x0, 3, lite(bm, 0.2), op(0.7));
  for (const [y, a] of [[116, 0.45], [123, 0.3], [130, 0.4]]) s += rect(x0, y, x1 - x0, 1.2, dark(bm, 0.3), op(a));
  for (const [x, y, w] of [[30, 119, 40], [150, 127, 50], [100, 113, 24], [210, 120, 26]]) if (x + w > x0 && x < x1) s += rrect(x, y, w, 2, 1, dark(bm, 0.35), op(0.5));
  // iron straps with round rivets (period 120 at x 60 / 180)
  for (let px = Math.floor((x0 - 60) / 120) * 120 + 60; px < x1 + 20; px += 120) {
    s += rect(px - 9, 104, 18, 36, P.iron, OL(dark(P.iron, 0.45), 1.4)) + circ(px, 113, 2.2, lite(P.iron, 0.35)) + circ(px, 131, 2.2, lite(P.iron, 0.35));
  }
  // underside: dark line + light lip; ends exactly at y 144
  s += rect(x0, 137, x1 - x0, 2.5, dark(bm, 0.45), op(0.9)) + rect(x0, 139.5, x1 - x0, 4.5, lite(bm, 0.25));
  return s;
}
const rail = (z, P) => svg(RW, RH, ceilingParts(z, P, 0, RW));
function railEnd(z, P) {
  // the vault comes in from x 0 (matches rail.svg at x 0) and ends with a cut stone face at x 26; the beam runs on to
  // x 34 and ends with a rounded iron corner plate.
  const ol = dark(P.beam, 0.45);
  let b = `<clipPath id="ce"><path d="M0 0H22Q28 0 28 8V100H34V136Q34 144 26 144H0Z"/></clipPath>`;
  b += `<g clip-path="url(#ce)">${ceilingParts(z, P, 0, 40)}</g>`;
  b += rect(20, 0, 8, 100, dark(P.ceil, 0.35)) + stk('M28 4V100H34V136Q34 144 26 144', ol, 2.5);
  b += pth('M16 104H34V136Q34 144 26 144H16V136H26V112H16Z', P.iron, OL(dark(P.iron, 0.45), 1.6)) + circ(30, 120, 2, lite(P.iron, 0.35)) + circ(21, 140, 1.8, lite(P.iron, 0.35)) + circ(21, 108, 1.8, lite(P.iron, 0.35));
  return svg(40, RH, b);
}

// =====================================================================================
// PARTICLES (32x32, wisp 64x32), centred, transparent edges
// =====================================================================================
function particles() {
  const P = (name, body, defs = '', w = 32, h = 32) => write(`particles/${name}.svg`, svg(w, h, body, defs));
  const soft = (col, a = 0.5) => rad('g', [['0', col, a], ['1', col, 0]]);
  // petal: a soft pink blossom petal with a notch at the tip
  P('petal', `<g transform="rotate(-25 16 16)">` + pth('M16 4Q25 9 23 19Q21 27 16 28Q11 27 9 19Q7 9 16 4Z M16 4L14.5 7.5L16 6.4L17.5 7.5Z'.replace(/ M.*$/, ''), 'url(#pg)', OL('#d07892', 1.4))
    + pth('M16 4L14 8.6L16 7.4L18 8.6Z', '#f6b6c8') + stk('M16 9Q15 17 16 25', '#f08aa8', 1.1, op(0.6)) + ell(13, 14, 2.2, 4.5, '#ffffff', op(0.5)) + '</g>',
    lin('pg', [['0', '#ffd6e2'], ['1', '#f49ab4']]));
  // drop: a short, light-blue rain streak (vertical; the renderer slants it)
  P('drop', rrect(14.2, 3, 3.6, 26, 1.8, 'url(#dg)') + circ(16, 26.5, 2.4, '#e4f4ff', op(0.9)),
    lin('dg', [['0', '#bfe2ff', 0], ['0.6', '#bfe2ff', 0.6], ['1', '#e4f4ff', 0.95]]));
  P('mote', circ(16, 16, 14, 'url(#g)') + circ(16, 16, 3.2, '#fff0d8', op(0.9)), rad('g', [['0', '#ffe2b8', 0.85], ['0.4', '#ffc890', 0.32], ['1', '#ffc080', 0]]));
  P('sparkle', circ(16, 16, 14, 'url(#g)') + pth(twinkle(16, 16, 13, 0.18), '#f8f4ff') + circ(16, 16, 2, '#ffffff'), soft('#e6dcff', 0.5));
  P('star', circ(16, 16, 15, 'url(#g)') + pth(star5(16, 17, 11, 5), '#fff3c4', OL('#d8b060', 1.6)) + circ(13.5, 14, 1.6, '#ffffff', op(0.85)), soft('#fff6d0', 0.4));
  P('puff', circ(12, 18, 6.5, '#ffffff', op(0.9)) + circ(19, 15, 7.5, '#ffffff', op(0.95)) + circ(18, 21, 6.5, '#ece8f4', op(0.9)) + circ(11, 20.5, 5, '#f0eef6', op(0.85)) + circ(17, 13.5, 3, '#ffffff'));
  // bit_0..2: tiny glow sparks in the three firefly colours (catch bursts)
  ['#d6ff4f', '#ffd23d', '#6ff0ff'].forEach((c, i) => {
    P(`bit_${i}`, circ(16, 16, 15, 'url(#g)') + pth(twinkle(16, 16, 10, 0.24), c) + circ(16, 16, 3.4, '#ffffff'),
      rad('g', [['0', c, 0.85], ['0.4', c, 0.35], ['1', c, 0]]));
  });
  // wisp: a soft lavender mist wisp with a little curl (64x32)
  P('wisp', ell(30, 17, 28, 11, 'url(#g)') + ell(24, 15, 15, 6, 'url(#h)') + stk('M46 15Q54 12 56 17Q57 22 52 21', '#eee8ff', 3, op(0.18)),
    rad('g', [['0', '#d8ccf4', 0.6], ['0.6', '#bcaee6', 0.25], ['1', '#a898dc', 0]]) + rad('h', [['0', '#f4f0ff', 0.55], ['1', '#e6dcff', 0]]), 64, 32);
  P('glow', circ(16, 16, 16, 'url(#g)'), rad('g', [['0', '#ffffff', 1], ['0.25', '#ffffff', 0.7], ['0.6', '#ffffff', 0.2], ['1', '#ffffff', 0]]));
  // ember: a tiny orange flame spark
  P('ember', circ(16, 18, 13, 'url(#g)') + pth('M16 5Q23 14 21 20Q19 26 16 26Q13 26 11 20Q9 14 16 5Z', '#ff9a3c', OL('#d0622a', 1.2)) + pth('M16 12Q20 18 18.5 21.5Q17.5 24 16 24Q14.5 24 13.5 21.5Q12 18 16 12Z', '#ffd27a') + ell(16, 21, 1.8, 2.4, '#fff6dc'),
    rad('g', [['0', '#ffb060', 0.6], ['1', '#ff8a40', 0]]));
}

// =====================================================================================
const pal = {};
const FAR = { dawn: farDawn, noon: farNoon, sunset: farSunset, night: farNight };
const SKY = { dawn: skyDawn, noon: skyNoon, sunset: skySunset, night: skyNight };
for (const z of Object.keys(Z)) {
  const P = Z[z];
  write(`levels/${z}/sky.svg`, SKY[z](P));
  write(`levels/${z}/far.svg`, FAR[z](P));
  write(`levels/${z}/mid.svg`, midLayer(z, P));
  write(`levels/${z}/building.svg`, building(z, P));
  write(`levels/${z}/rail.svg`, rail(z, P));
  write(`levels/${z}/rail_end.svg`, railEnd(z, P));
  const hh = HOLES[z], hr = holeRange(hh);
  pal[z] = { wall: P.wall, slab: P.slab, bottom: P.bottom, floor: P.floor, beam: P.beam, ceil: P.ceil, skyTop: P.skyTop, skyBottom: P.skyBottom,
    holes: Object.assign({ cx: WX }, hh), windowY: hr, windowX: WX, winW: 2 * holeHW(hh) + 90 };
}
// remove particle files of the old game that no longer exist in the contract
for (const old of ['snow', 'flake', 'aurora', 'mist', 'seed', 'leaf', 'spark', 'bit_pink', 'bit_yellow', 'bit_cyan', 'shoot']) { const p = path.join(OUT, 'particles', old + '.svg'); if (fs.existsSync(p)) fs.unlinkSync(p); }
particles();
fs.writeFileSync(path.join(__dirname, 'palette.json'), JSON.stringify(pal, null, 2) + '\n');
console.log('environment art written to', OUT);
