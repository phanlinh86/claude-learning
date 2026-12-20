// Mochi's Snowy Kitchen: environment art generator (4 times of day in a warm winter kitchen + particles).
// Writes original, hand-authored SVGs (seeded, deterministic). No <text>, fonts, scripts, <image> or external refs.
// Usage: node gen.js [assetsDir]
// Contract: docs/DESIGN.md §3, §4.2, §4.3.
//  - levels/<zone>/sky.svg       960x540 opaque winter sky, tiles in x (parallax 0.03).
//  - levels/<zone>/far.svg       960x540 snowy outdoors; transparent above ~y 200, opaque from y 500 down. Tiles (0.12).
//  - levels/<zone>/mid.svg       960x540 the kitchen back wall, opaque except 2 window holes (centres x 240 / 720,
//                                see HOLES below), tiles in x (0.6).
//  - levels/<zone>/building.svg  240x400 countertop: top surface exactly y 16 (transparent above), cupboards below, tiles every 240.
//  - levels/<zone>/rail.svg      240x160 long shelf: opaque y 0..144, smooth plank underside exactly y 144, tiles every 240.
//  - levels/<zone>/rail_end.svg  40x160 right end of a shelf span with a carved bracket (the renderer mirrors it for the left end).
//  - particles/*.svg             32x32 (wisp 64x32), centred, transparent edges.
// Tileability: every shape that crosses an edge is emitted again at ±width (wrapG); ridges use whole sine periods.
// Corridor rule (screen y ≈ 141..431 at 960x540): calm, muted, mid-dark; no big white / pale-blue / leaf-green areas
// (Mochi is leaf green #7ed957 with a red hat #e9504b; snowflakes are white with #7fd6ff / #c9a8ff / #7ff0c8 tints).
// Cosy = cute: curtains, clock (no numbers), mugs, jars, fridge magnets; no knives, no flames, no letters or logos.
// Also writes tools/art-environment/palette.json ({zone: {wall, slab, bottom, floor, beam, ceil, counter, cupboard,
// shelf, sink, light, skyTop, skyBottom, holes, windowY, windowX, winW}}). render.js keeps a copy of
// wall/slab/bottom/ceil/winY/winX/winW in its PAL table. Kitchen meaning of the scaffold keys:
//   wall = back-wall tile colour, floor = counter top, slab = counter edge (sink sides), bottom = toe-kick / floor
//   below the cupboards, ceil = upper cabinets (fill above the shelf on tall screens), beam = shelf plank.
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
const dark = (c, t = 0.45) => mix(c, '#2a1a1e', t);   // outline / shade: warm dark tone of the fill, never black
const lite = (c, t = 0.3) => mix(c, '#fff8ee', t);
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
const heartPath = (cx, cy, s) => `M${f(cx)} ${f(cy + 7 * s)}C${f(cx - 9 * s)} ${f(cy + 1 * s)} ${f(cx - 8 * s)} ${f(cy - 7 * s)} ${f(cx - 3.5 * s)} ${f(cy - 6.5 * s)}C${f(cx - 1.5 * s)} ${f(cy - 6.3 * s)} ${f(cx)} ${f(cy - 4.5 * s)} ${f(cx)} ${f(cy - 3.5 * s)}C${f(cx)} ${f(cy - 4.5 * s)} ${f(cx + 1.5 * s)} ${f(cy - 6.3 * s)} ${f(cx + 3.5 * s)} ${f(cy - 6.5 * s)}C${f(cx + 8 * s)} ${f(cy - 7 * s)} ${f(cx + 9 * s)} ${f(cy + 1 * s)} ${f(cx)} ${f(cy + 7 * s)}Z`;
// emit a group (absolute coords) again shifted by ±tw when it crosses an edge of a tile tw wide
const wrapG = (x0, x1, body, tw = W) => body + (x0 < 0 ? `<g transform="translate(${tw} 0)">${body}</g>` : '') + (x1 > tw ? `<g transform="translate(${-tw} 0)">${body}</g>` : '');
// periodic ridge: y(x) = base + Σ amp·sin(2πk·x/W + ph), whole periods → seamless
const ridgeY = (x, base, terms) => terms.reduce((y, [k, a, p]) => y + a * Math.sin(2 * Math.PI * k * x / W + p), base);
const ridge = (base, terms, bottom = H, step = 8) => { let d = `M0 ${bottom}`; for (let x = 0; x <= W; x += step) d += `L${x} ${f(ridgeY(x, base, terms))}`; return d + `L${W} ${bottom}Z`; };
const write = (rel, s) => { const p = path.join(OUT, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };
const archPath = (cx, hw, top, bot) => `M${f(cx - hw)} ${f(bot)}V${f(top + hw)}A${f(hw)} ${f(hw)} 0 0 1 ${f(cx + hw)} ${f(top + hw)}V${f(bot)}Z`;
const rrPath = (x, y, w, h, r) => `M${f(x + r)} ${f(y)}H${f(x + w - r)}Q${f(x + w)} ${f(y)} ${f(x + w)} ${f(y + r)}V${f(y + h - r)}Q${f(x + w)} ${f(y + h)} ${f(x + w - r)} ${f(y + h)}H${f(x + r)}Q${f(x)} ${f(y + h)} ${f(x)} ${f(y + h - r)}V${f(y + r)}Q${f(x)} ${f(y)} ${f(x + r)} ${f(y)}Z`;

// ---------- palettes ----------
const Z = {
  dawn: { // Dawn · Breakfast: dusty-rose tiles, sage cupboards, pink-peach sunrise
    sky: [['0', '#8f82b4'], ['0.3', '#b088aa'], ['0.55', '#cf98a2'], ['0.78', '#e4aa98'], ['1', '#f0c09e']],
    wall: '#9c7f86', grout: '#8a6d75', frame: '#b8957a', sill: '#a98468',
    counter: '#c4925f', cupboard: '#7f9e9a', upper: '#86a29e', shelf: '#a8784e', bottom: '#3a2c30', back: '#6e5860',
    snow: '#d2b6ba', snowSh: '#a68898', sink: '#4e5a62', light: '#ffe2b0',
  },
  noon: { // Noon · Baking Time: blue-grey subway tiles, warm clay cupboards, clear winter sky
    sky: [['0', '#4c74a6'], ['0.4', '#6889b4'], ['0.75', '#88a4c4'], ['1', '#a2b8d0']],
    wall: '#5f7088', grout: '#53627a', frame: '#a98663', sill: '#9a7656',
    counter: '#b88a5c', cupboard: '#c98f6a', upper: '#c3906e', shelf: '#96683f', bottom: '#2a2630', back: '#46526a',
    snow: '#aab5c6', snowSh: '#7f8da6', sink: '#5a5f6e', light: '#fff0c8',
  },
  sunset: { // Sunset · Teatime: terracotta plaster, sage-green cupboards, orange-pink-violet sky
    sky: [['0', '#54447e'], ['0.32', '#84508a'], ['0.58', '#b8607e'], ['0.8', '#d8845e'], ['1', '#eaa66a']],
    wall: '#7e5546', grout: '#6e4a3d', frame: '#b08560', sill: '#9e7552',
    counter: '#a8774f', cupboard: '#6d8b74', upper: '#728e78', shelf: '#84583a', bottom: '#2a201c', back: '#5c3f35',
    snow: '#d2a898', snowSh: '#9c7688', sink: '#4a4a52', light: '#ffd49a',
  },
  night: { // Night · Midnight Snack: deep navy beadboard, blue cupboards, starry sky with a big moon
    sky: [['0', '#0b1230'], ['0.45', '#16224e'], ['0.8', '#22306a'], ['1', '#2c3b76']],
    wall: '#2f3a5e', grout: '#283252', frame: '#6a5a64', sill: '#5e4e58',
    counter: '#6f5a4c', cupboard: '#3f4f6e', upper: '#435373', shelf: '#5a4636', bottom: '#141626', back: '#232c4a',
    snow: '#8592bb', snowSh: '#5f6b96', sink: '#2c3148', light: '#ffd890',
  },
};
Object.keys(Z).forEach(k => { const P = Z[k]; P.skyTop = P.sky[0][1]; P.skyBottom = P.sky[P.sky.length - 1][1]; P.edge = dark(P.counter, 0.25); });

// =====================================================================================
// SKY (only the band y ≈ 165..300 is normally seen, through the windows)
// =====================================================================================
function puffy(x, y, w, col, shade, a = 1) {
  const h = w * 0.3, rr = [0.18, 0.28, 0.24, 0.15];
  let sh = rrect(x - w / 2, y - h * 0.35 + 3, w, h * 0.7, h * 0.35, shade), c = '';
  for (let i = 0; i < 4; i++) { const cx = x - w / 2 + w * (0.18 + i * 0.22), r = w * rr[i]; sh += circ(cx, y - r * 0.55 + 3, r, shade); c += circ(cx, y - r * 0.55, r, col); }
  c += rrect(x - w / 2, y - h * 0.38, w, h * 0.66, h * 0.33, col);
  return wrapG(x - w * 0.62, x + w * 0.62, `<g${op(a)}>${sh}${c}</g>`);
}
const streak = (x, y, w, h, col, top, a) => wrapG(x - w / 2, x + w / 2, `<g${op(a)}>` + rrect(x - w / 2, y - h / 2, w, h, h / 2, col) + rrect(x - w * 0.42, y - h / 2, w * 0.7, h * 0.45, h * 0.22, top) + '</g>');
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
  const defs = lin('g', P.sky) + glow('sh', '#ffe0bc', 0.45);
  let b = rect(0, 0, W, H, 'url(#g)');
  // low pale sunrise sun, half behind the garden
  b += wrapG(620 - 260, 620 + 260, ell(620, 290, 260, 120, 'url(#sh)'));
  b += circ(620, 284, 40, '#f8d8b8', op(0.7)) + circ(620, 284, 31, '#fae2c6');
  for (const [x, y, w] of [[180, 248, 360], [760, 236, 300], [470, 262, 240]]) b += wrapG(x - w / 2, x + w / 2, ell(x, y, w / 2, 4, '#fff0e6', op(0.4)));
  for (const [x, y, w, a] of [[120, 90, 160, 0.8], [420, 60, 120, 0.7], [560, 130, 160, 0.75], [860, 100, 140, 0.8], [280, 196, 120, 0.6], [900, 200, 100, 0.55], [740, 180, 90, 0.5], [60, 222, 84, 0.5]]) b += puffy(x, y, w, '#dbb4be', '#b088a6', a * 0.8);
  return svg(W, H, b, defs);
}
function skyNoon(P) {
  const defs = lin('g', P.sky) + glow('sg', '#fffbe8', 0.5);
  let b = rect(0, 0, W, H, 'url(#g)');
  // pale winter sun high up, softly glowing
  b += circ(820, 120, 90, 'url(#sg)') + circ(820, 120, 22, '#f4ecd4', op(0.8));
  for (const [x, y, w, a] of [[140, 120, 170, 0.6], [470, 80, 130, 0.5], [600, 200, 150, 0.55], [300, 230, 110, 0.5], [900, 236, 120, 0.45], [40, 200, 90, 0.4]]) b += puffy(x, y, w, '#c4d2e2', '#93a8c4', a * 0.8);
  return svg(W, H, b, defs);
}
function skySunset(P) {
  const R = rng(66);
  const defs = lin('g', P.sky) + glow('sg', '#ffc890', 0.45);
  let b = rect(0, 0, W, H, 'url(#g)');
  b += starField(R, 24, 6, 120, '#fbe8ff', 0.9, 0.35);
  // big low warm sun sinking behind the village
  b += wrapG(300 - 240, 300 + 240, ell(300, 284, 240, 130, 'url(#sg)'));
  b += circ(300, 282, 48, '#f4b47e', op(0.75)) + circ(300, 282, 38, '#f6c494');
  for (const [x, y, w, h] of [[160, 180, 300, 10], [560, 150, 260, 8], [860, 206, 240, 9], [420, 240, 280, 8], [740, 268, 180, 6]]) b += streak(x, y, w, h, '#b05a84', '#d8789a', 0.55);
  return svg(W, H, b, defs);
}
function skyNight(P) {
  const R = rng(77);
  const defs = lin('g', P.sky) + glow('mg', '#fff2cc', 0.3) + rad('md', [['0', '#ece2c4'], ['0.75', '#e2d4b0'], ['1', '#d0bc96']]);
  let b = rect(0, 0, W, H, 'url(#g)');
  b += starField(R, 170, 4, 320, '#e8eaff', 1.4, 0.55, [[640, 190, 60]]);
  for (const [x, y, r] of [[120, 170, 4.5], [380, 196, 4], [500, 110, 4], [830, 240, 4.5], [900, 150, 3.6], [40, 280, 3.2], [260, 270, 3.2]]) b += pth(twinkle(x, y, r), '#fbf8ff', op(0.85));
  // big round friendly moon (no face): warm cream, soft craters, a wide halo
  const mx = 640, my = 190, mr = 42;
  b += circ(mx, my, 140, 'url(#mg)') + circ(mx, my, mr, 'url(#md)');
  for (const [dx, dy, r, a] of [[-15, -11, 8, 0.45], [12, 14, 10, 0.38], [18, -17, 4.5, 0.45], [-19, 17, 5, 0.4], [3, -2, 3.5, 0.3]]) b += circ(mx + dx, my + dy, r, '#d6c29a', op(a));
  b += stk(`M${mx - 31} ${my - 18}A37 37 0 0 1 ${mx - 7} ${my - 37}`, '#ffffff', 3.5, op(0.3));
  for (const [x, y, w, h] of [[300, 300, 300, 9], [120, 120, 220, 8], [880, 316, 200, 7]]) b += streak(x, y, w, h, '#2a3672', '#384584', 0.7);
  return svg(W, H, b, defs);
}

// =====================================================================================
// FAR: the snowy outdoors seen through the windows (y ≈ 200..330 matters). Opaque below y 500.
// =====================================================================================
// a snowy pine: dark tiers, each with a snow cap on top
function pine(x, y, h, col, snow, snowA = 1) {
  const w = h * 0.36;
  let t = rect(x - w * 0.1, y - h * 0.12, w * 0.2, h * 0.14, dark(col, 0.25));
  for (let k = 0; k < 3; k++) {
    const ty = y - h * 0.1 - k * h * 0.27, tw = w * (1 - k * 0.26), tt = h * 0.4;
    t += pth(`M${f(x)} ${f(ty - tt)}Q${f(x + tw * 0.3)} ${f(ty - tt * 0.5)} ${f(x + tw)} ${f(ty)}H${f(x - tw)}Q${f(x - tw * 0.3)} ${f(ty - tt * 0.5)} ${f(x)} ${f(ty - tt)}Z`, col);
    t += pth(`M${f(x)} ${f(ty - tt)}Q${f(x + tw * 0.22)} ${f(ty - tt * 0.62)} ${f(x + tw * 0.62)} ${f(ty - tt * 0.3)}Q${f(x + tw * 0.3)} ${f(ty - tt * 0.18)} ${f(x)} ${f(ty - tt * 0.34)}Q${f(x - tw * 0.3)} ${f(ty - tt * 0.18)} ${f(x - tw * 0.62)} ${f(ty - tt * 0.3)}Q${f(x - tw * 0.22)} ${f(ty - tt * 0.62)} ${f(x)} ${f(ty - tt)}Z`, snow, op(snowA));
  }
  return wrapG(x - w, x + w, t);
}
// a snowy cottage: wall, snow roof, warm windows, a chimney
function cottage(x, y, s, wallC, roofC, snow, win, R) {
  let h = rect(x - 16 * s, y - 20 * s, 32 * s, 20 * s, wallC) + rect(x + 6 * s, y - 20 * s, 10 * s, 20 * s, dark(wallC, 0.15), op(0.5));
  h += rect(x + 7 * s, y - 36 * s, 6 * s, 12 * s, dark(wallC, 0.1));
  h += pth(`M${f(x - 20 * s)} ${f(y - 18 * s)}L${f(x)} ${f(y - 34 * s)}L${f(x + 20 * s)} ${f(y - 18 * s)}Z`, roofC);
  h += pth(`M${f(x - 21 * s)} ${f(y - 18 * s)}L${f(x)} ${f(y - 35 * s)}L${f(x + 21 * s)} ${f(y - 18 * s)}Q${f(x + 14 * s)} ${f(y - 15 * s)} ${f(x + 8 * s)} ${f(y - 19 * s)}Q${f(x)} ${f(y - 14 * s)} ${f(x - 8 * s)} ${f(y - 19 * s)}Q${f(x - 14 * s)} ${f(y - 15 * s)} ${f(x - 21 * s)} ${f(y - 18 * s)}Z`, snow);
  h += rrect(x + 6 * s, y - 38 * s, 8 * s, 3 * s, 1.5 * s, snow);
  h += circ(x - 7 * s, y - 10 * s, 9 * s, win, op(0.18)) + rrect(x - 10 * s, y - 13 * s, 6 * s, 6 * s, 1 * s, win) + (R() < 0.7 ? rrect(x + 3 * s, y - 13 * s, 6 * s, 6 * s, 1 * s, win, op(0.9)) : '');
  return wrapG(x - 22 * s, x + 22 * s, h);
}
const snowGround = (base, terms, P, id) => pth(ridge(base, terms), `url(#${id})`);
function farDawn(P) {
  const R = rng(11);
  const defs = linU('sn', [['0', P.snow], ['1', mix(P.snow, P.snowSh, 0.7)]], 286, H) + linU('hz', [['0', P.skyBottom, 0], ['1', P.skyBottom, 0.5]], 220, 290);
  let b = '';
  // distant snowy treeline
  b += pth(ridge(252, [[2, 9, 0.5], [3, 6, 2.1], [7, 3, 0.4]], H), '#b59aa8');
  for (let x = 6; x < W; x += 22) { const y = ridgeY(x, 252, [[2, 9, 0.5], [3, 6, 2.1], [7, 3, 0.4]]) + 6; b += pine(x + R() * 10, y, 22 + R() * 10, '#a08898', '#d6bcc2', 0.9); }
  b += rect(0, 220, W, 72, 'url(#hz)');
  // the snowy garden
  b += snowGround(286, [[1, 4, 1.1], [3, 3, 0.2]], P, 'sn');
  // snow-capped hedge row
  for (let x = 0; x < W; x += 60) {
    const hx = x + 30, hy = ridgeY(hx, 286, [[1, 4, 1.1], [3, 3, 0.2]]) + 4;
    b += wrapG(hx - 34, hx + 34, rrect(hx - 30, hy - 22, 60, 24, 12, '#6e7a68') + rrect(hx - 30, hy - 24, 60, 10, 5, P.snow) + circ(hx - 14, hy - 22, 7, P.snow) + circ(hx + 10, hy - 23, 8, P.snow));
  }
  // bird house on a post with a snow roof
  const bh = (x, y) => wrapG(x - 20, x + 20, rect(x - 2.5, y - 30, 5, 34, '#7a5c52') + rect(x - 11, y - 52, 22, 22, '#a8705a') + circ(x, y - 42, 4.5, '#4a3430')
    + pth(`M${x - 15} ${y - 50}L${x} ${y - 63}L${x + 15} ${y - 50}Z`, '#7a4c44') + pth(`M${x - 16} ${y - 50}L${x} ${y - 64}L${x + 16} ${y - 50}Q${x + 8} ${y - 47} ${x} ${y - 51}Q${x - 8} ${y - 47} ${x - 16} ${y - 50}Z`, P.snow)
    + rect(x - 6, y - 36, 12, 2.5, '#7a5c52'));
  b += bh(150, 318);
  // a snowman: three snow balls, dot eyes and dot buttons only, a little muted-red scarf
  const sm = (x, y) => {
    let s = circ(x, y - 18, 20, P.snow) + circ(x + 6, y - 14, 16, P.snowSh, op(0.35)) + circ(x, y - 46, 14, P.snow) + circ(x, y - 68, 10, P.snow) + circ(x + 4, y - 66, 8, P.snowSh, op(0.3));
    s += rrect(x - 11, y - 60, 22, 5, 2.5, '#a8585a') + rect(x + 3, y - 58, 5, 12, '#a8585a');
    s += circ(x - 3.5, y - 70, 1.6, '#4a3a40') + circ(x + 3.5, y - 70, 1.6, '#4a3a40') + circ(x, y - 48, 1.8, '#4a3a40') + circ(x, y - 40, 1.8, '#4a3a40');
    s += stk(`M${x - 12} ${y - 48}L${x - 26} ${y - 58}M${x + 12} ${y - 48}L${x + 25} ${y - 56}`, '#7a5c52', 2);
    return wrapG(x - 30, x + 30, s);
  };
  b += sm(560, 326);
  // a little snowy fence
  for (let x = 760; x < 900; x += 22) b += rrect(x - 3, 290, 6, 26, 2, '#9a7868') + rrect(x - 4, 288, 8, 4, 2, P.snow);
  b += rect(756, 298, 144, 4, '#9a7868') + rect(756, 296, 144, 2.5, P.snow);
  // soft snow mounds + sparkle dots
  for (let i = 0; i < 10; i++) { const x = R() * W, y = 340 + R() * 140, w = 40 + R() * 60; b += wrapG(x - w, x + w, ell(x, y, w, 6, P.snowSh, op(0.25))); }
  return svg(W, H, b, defs);
}
function farNoon(P) {
  const R = rng(22);
  const defs = linU('sn', [['0', P.snow], ['1', mix(P.snow, P.snowSh, 0.7)]], 300, H) + linU('hz', [['0', P.skyBottom, 0], ['1', P.skyBottom, 0.45]], 220, 300);
  let b = '';
  const T1 = [[1, 16, 0.4], [2, 10, 2.2], [5, 4, 1.0]], T2 = [[1, 12, 2.6], [3, 9, 0.8], [6, 3, 2.0]], T3 = [[1, 10, 1.1], [2, 8, 2.9], [4, 4, 0.3]];
  b += pth(ridge(240, T1), '#a9b6c8');
  for (let x = 10; x < W; x += 30) { const xx = x + R() * 12; b += pine(xx, ridgeY(xx, 240, T1) + 8, 18 + R() * 8, '#6c7f8e', '#bfcad8', 0.9); }
  b += rect(0, 220, W, 80, 'url(#hz)');
  b += pth(ridge(272, T2), '#bcc6d4');
  for (let x = 0; x < W; x += 46) { const xx = x + R() * 26; if (R() < 0.75) b += pine(xx, ridgeY(xx, 272, T2) + 8, 30 + R() * 12, '#4e6670', '#c9d2de'); }
  b += pth(ridge(308, T3), 'url(#sn)');
  for (const xx of [70, 120, 400, 455, 690, 740, 790]) b += pine(xx, ridgeY(xx, 308, T3) + 10, 52 + R() * 16, '#3d5558', P.snow);
  for (let i = 0; i < 10; i++) { const x = R() * W, y = 350 + R() * 140, w = 40 + R() * 60; b += wrapG(x - w, x + w, ell(x, y, w, 6, P.snowSh, op(0.25))); }
  return svg(W, H, b, defs);
}
function farSunset(P) {
  const R = rng(33);
  const defs = linU('sn', [['0', P.snow], ['1', mix(P.snow, P.snowSh, 0.7)]], 300, H) + linU('hz', [['0', P.skyBottom, 0], ['1', P.skyBottom, 0.4]], 230, 300);
  let b = '';
  const T1 = [[1, 10, 0.8], [2, 7, 2.4], [5, 3, 0.2]], T2 = [[1, 6, 2.2], [3, 5, 1.1]], T3 = [[1, 8, 0.6], [2, 6, 2.0], [4, 3, 1.4]];
  b += pth(ridge(262, T1), '#b98a9c');
  b += rect(0, 236, W, 64, 'url(#hz)');
  b += pth(ridge(288, T2), mix(P.snow, P.snowSh, 0.35));
  // the little snowy village on the slope: cottages with warm windows and a small tower
  const walls = ['#7d5e6e', '#8a6a68', '#6e5a72', '#86605e'], roofs = ['#6a3e4a', '#5a3e56', '#74464a'];
  const vil = cx => {
    let v = '';
    const y0 = ridgeY(cx, 288, T2) + 6;
    v += rect(cx + 6, y0 - 62, 18, 62, '#7a5a6a') + pth(`M${cx + 3} ${y0 - 60}L${cx + 15} ${y0 - 84}L${cx + 27} ${y0 - 60}Z`, '#5a3e56') + pth(`M${cx + 3} ${y0 - 60}L${cx + 15} ${y0 - 85}L${cx + 27} ${y0 - 60}Q${cx + 15} ${y0 - 64} ${cx + 3} ${y0 - 60}Z`, P.snow) + rrect(cx + 11, y0 - 50, 8, 10, 4, '#ffcc7a');
    for (const [dx, s] of [[-80, 0.9], [-46, 1.1], [-14, 0.85], [48, 1], [82, 0.8], [112, 0.95]]) v += cottage(cx + dx, y0 + 2 + Math.abs(dx) * 0.04, s, walls[Math.floor(R() * 4)], roofs[Math.floor(R() * 3)], P.snow, '#ffcc7a', R);
    return v;
  };
  b += vil(250) + vil(720);
  b += pth(ridge(318, T3), 'url(#sn)');
  for (const xx of [40, 90, 470, 520, 880]) b += pine(xx, ridgeY(xx, 318, T3) + 12, 50 + R() * 14, '#4e4058', P.snow);
  for (let i = 0; i < 10; i++) { const x = R() * W, y = 350 + R() * 140, w = 40 + R() * 60; b += wrapG(x - w, x + w, ell(x, y, w, 6, P.snowSh, op(0.25))); }
  return svg(W, H, b, defs);
}
function farNight(P) {
  const R = rng(44);
  const defs = linU('sn', [['0', P.snow], ['1', mix(P.snow, '#1a2040', 0.5)]], 300, H) + linU('hz', [['0', P.skyBottom, 0], ['1', P.skyBottom, 0.35]], 240, 310);
  let b = '';
  const T1 = [[1, 14, 0.9], [2, 9, 2.6], [5, 4, 0.2]], T2 = [[1, 7, 2.0], [3, 6, 0.4], [6, 3, 1.7]];
  b += pth(ridge(262, T1), '#3e4a7a');
  for (let x = 4; x < W; x += 24) { const xx = x + R() * 10; b += pine(xx, ridgeY(xx, 262, T1) + 8, 22 + R() * 10, '#26305a', '#55628f', 0.9); }
  b += rect(0, 240, W, 70, 'url(#hz)');
  b += pth(ridge(296, T2), mix(P.snow, P.snowSh, 0.4));
  for (const [x, s] of [[110, 1.1], [180, 0.9], [420, 1.2], [610, 1], [680, 0.85], [870, 1.05]]) b += cottage(x, ridgeY(x, 296, T2) + 6, s, '#3a3f66', '#2a2c50', P.snow, '#ffcf7a', R);
  b += pth(ridge(322, [[1, 8, 1.2], [2, 5, 0.3]]), 'url(#sn)');
  for (const xx of [30, 300, 345, 520, 780, 820]) b += pine(xx, ridgeY(xx, 322, [[1, 8, 1.2], [2, 5, 0.3]]) + 12, 54 + R() * 16, '#18223f', P.snow);
  for (let i = 0; i < 10; i++) { const x = R() * W, y = 350 + R() * 140, w = 40 + R() * 60; b += wrapG(x - w, x + w, ell(x, y, w, 6, P.snowSh, op(0.3))); }
  return svg(W, H, b, defs);
}

// =====================================================================================
// MID: the kitchen back wall, opaque except 2 window holes per 960 (centres x 240 and 720).
// =====================================================================================
const WX = [240, 720];
const HOLES = {
  dawn: { kind: 'rect', hw: 90, top: 170, bot: 322, r: 8 },
  noon: { kind: 'rect', hw: 92, top: 172, bot: 320, r: 6 },
  sunset: { kind: 'arch', hw: 84, top: 160, bot: 324 },
  night: { kind: 'rect', hw: 88, top: 172, bot: 320, r: 18 },
};
const holePath = (h, cx, g = 0) => h.kind === 'arch' ? archPath(cx, h.hw + g, h.top - g, h.bot + g) : rrPath(cx - h.hw - g, h.top - g, 2 * (h.hw + g), h.bot - h.top + 2 * g, h.r + g * 0.6);
const holeRange = h => [h.top, h.bot];

// wooden window frame: ring + inner reveal + thin cross mullion (only thin bars cross the hole)
function windowFrame(h, cx, P) {
  const fr = P.frame, ol = dark(fr, 0.45), ring = 13;
  let s = pth(holePath(h, cx, ring) + holePath(h, cx), fr, ` fill-rule="evenodd"${OL(ol, 2.4)}`);
  s += pth(holePath(h, cx, ring - 3) + holePath(h, cx, ring - 5), lite(fr, 0.25), ' fill-rule="evenodd"' + op(0.5));
  s += pth(holePath(h, cx, 4) + holePath(h, cx), dark(fr, 0.3), ' fill-rule="evenodd"');
  const my = h.kind === 'arch' ? h.top + h.hw + 10 : (h.top + h.bot) / 2;
  s += rect(cx - 2.5, h.top - 2, 5, h.bot - h.top + 4, fr, OL(ol, 1.2)) + rect(cx - h.hw - 2, my - 2.5, 2 * h.hw + 4, 5, fr, OL(ol, 1.2));
  return s;
}
function sill(h, cx, P, items) {
  const bot = h.bot, hw = h.hw, col = P.sill, ol = dark(col, 0.45);
  let s = rrect(cx - hw - 24, bot + 10, 2 * hw + 48, 11, 3, col, OL(ol, 2)) + rect(cx - hw - 20, bot + 21, 2 * hw + 40, 5, dark(col, 0.35), op(0.6)) + rect(cx - hw - 22, bot + 11.5, 2 * hw + 44, 2.5, lite(col, 0.25), op(0.7));
  for (const it of items) s += it(bot + 10);
  return s;
}
// little things that stand on the sill (base line y)
const herbPot = (x) => (y) => {
  const pot = '#b0644a', lf = '#6a7a4e', lf2 = '#566640';
  let s = '';
  for (const [dx, dy, a] of [[-9, -24, -30], [0, -30, 0], [9, -24, 30], [-4, -18, -15], [5, -19, 18]]) s += `<g transform="rotate(${a} ${f(x)} ${f(y - 12)})">` + ell(x, y - 12 + dy * 0.55, 4.5, 9, dy < -25 ? lf : lf2, OL(dark(lf, 0.4), 1.2)) + '</g>';
  s += pth(`M${x - 11} ${y - 16}H${x + 11}L${x + 8} ${y}H${x - 8}Z`, pot, OL(dark(pot, 0.45), 1.6)) + rect(x - 12, y - 18, 24, 5, lite(pot, 0.1), OL(dark(pot, 0.45), 1.4));
  return s;
};
const mug = (x, col, steam) => (y) => {
  let s = stk(`M${x + 8} ${y - 15}Q${x + 15} ${y - 15} ${x + 15} ${y - 9}Q${x + 15} ${y - 4} ${x + 8} ${y - 5}`, dark(col, 0.2), 3);
  s += rrect(x - 9, y - 19, 18, 19, 4, col, OL(dark(col, 0.45), 1.6)) + rect(x - 6, y - 16, 3, 12, lite(col, 0.3), op(0.6)) + circ(x, y - 10, 3.2, lite(col, 0.35), op(0.7));
  if (steam) s += stk(`M${x - 3} ${y - 24}Q${x - 7} ${y - 30} ${x - 2} ${y - 35}Q${x + 2} ${y - 40} ${x - 2} ${y - 45}`, '#e8dcd0', 2, op(0.35));
  return s;
};
const jarSmall = (x, col, lid) => (y) => rrect(x - 8, y - 20, 16, 20, 4, col, OL(dark(col, 0.45), 1.4)) + rrect(x - 9, y - 24, 18, 6, 2, lid, OL(dark(lid, 0.45), 1.2)) + rect(x - 5, y - 16, 2.5, 11, '#ffffff', op(0.2));
const cookiePlate = (x) => (y) => ell(x, y - 2, 16, 3.5, '#b8a8a0', OL('#7a6a66', 1.2)) + circ(x - 6, y - 7, 6, '#c08a50', OL('#7a5030', 1.2)) + circ(x + 5, y - 8, 6.5, '#b88048', OL('#7a5030', 1.2)) + circ(x - 7, y - 8, 1, '#5a3a2a') + circ(x + 6, y - 9, 1.1, '#5a3a2a') + circ(x + 3, y - 6, 1, '#5a3a2a');

function midLayer(z, P) {
  const h = HOLES[z], R = rng({ dawn: 101, noon: 202, sunset: 303, night: 404 }[z]);
  const holes = WX.map(x => holePath(h, x)).join('');
  let defs = `<clipPath id="wc"><path clip-rule="evenodd" d="M0 0H${W}V${H}H0Z${holes}"/></clipPath>`
    // soft shading: darker above (under the shelf) and toward the counter; the play band stays even and calm
    + linU('sh', [['0', dark(P.wall, 0.55), 0.8], ['0.24', dark(P.wall, 0.35), 0.28], ['0.34', P.wall, 0], ['0.72', P.wall, 0], ['0.8', dark(P.wall, 0.35), 0.22], ['1', dark(P.wall, 0.55), 0.7]], 0, H)
    + glow('lg', '#ffd9a0', 0.35);
  let wall = rect(0, 0, W, H, P.wall);
  let deco = '';                      // drawn on the wall (clipped out of the holes)
  let front = '';                     // frames, sills, curtains (drawn over the holes' edges)
  const speckle = (rowH, bw, offset, n, amt) => {   // a few tiles a touch lighter / darker
    let s = '';
    for (let i = 0; i < n; i++) {
      const row = Math.floor(R() * (H / rowH)), col = Math.floor(R() * (W / bw)), x = col * bw + (row % 2 ? offset : 0) + 1.5, y = row * rowH + 1.5;
      s += wrapG(x, x + bw - 3, rrect(x, y, bw - 3, rowH - 3, 2, R() < 0.55 ? lite(P.wall, amt) : dark(P.wall, amt), op(0.8)));
    }
    return s;
  };
  const grid = (rowH, bw, offset, line, a) => {
    let s = '';
    for (let y = 0, row = 0; y < H; y += rowH, row++) {
      s += rect(0, y, W, 1.6, line, op(a));
      for (let x = (row % 2 ? offset : 0); x < W; x += bw) s += rect(x, y, 1.6, rowH, line, op(a));
    }
    return s;
  };

  if (z === 'dawn') {
    // dusty-rose square tiles with soft grout
    wall += speckle(40, 40, 0, 70, 0.05) + grid(40, 40, 0, P.grout, 0.75);
    for (let i = 0; i < 18; i++) { const x = Math.floor(R() * 24) * 40 + 20, y = Math.floor(R() * 13) * 40 + 20; wall += wrapG(x - 6, x + 6, pth(heartPath(x, y, 0.9), lite(P.wall, 0.08), op(0.7))); }  // tiny heart tiles
    // wall clock between the windows (hands only, no numbers)
    const ck = (x, y) => {
      const wood = '#9a6a4e', face = '#cdb8a8';
      let s = circ(x, y + 3, 33, dark(P.wall, 0.3), op(0.4)) + circ(x, y, 33, wood, OL(dark(wood, 0.45), 2.6)) + circ(x, y, 26, face, OL(dark(face, 0.4), 1.6));
      for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; s += circ(x + Math.cos(a) * 20, y + Math.sin(a) * 20, i % 3 ? 1.4 : 2.4, '#7a5a5a'); }
      s += stk(`M${x} ${y}L${x + 9} ${y - 7}`, '#5a3e40', 3.2) + stk(`M${x} ${y}L${x - 2} ${y - 17}`, '#5a3e40', 2.2) + circ(x, y, 3, '#a8585a');
      s += circ(x, y - 40, 4, wood) + pth(`M${x - 10} ${y - 28}Q${x} ${y - 46} ${x + 10} ${y - 28}`, 'none', OL(wood, 3));
      return s;
    };
    deco += ck(480, 232);
    // a little mug rack on the tile-edge gap (x 0): a board with three hooks and three mugs
    const rack = (x, y) => {
      const wood = '#8e6448';
      let s = rrect(x - 66, y, 132, 12, 4, wood, OL(dark(wood, 0.45), 2)) + rect(x - 62, y + 2, 124, 2.5, lite(wood, 0.25), op(0.6));
      const cols = ['#c49a4a', '#6f8a8c', '#8a5a72'];
      [-40, 0, 40].forEach((dx, i) => {
        const mx = x + dx, c = cols[i];
        s += stk(`M${mx} ${y + 12}V${y + 20}Q${mx} ${y + 24} ${mx + 4} ${y + 24}`, '#6a5a52', 2.2);
        s += stk(`M${mx + 9} ${y + 30}Q${mx + 17} ${y + 30} ${mx + 17} ${y + 37}Q${mx + 17} ${y + 44} ${mx + 9} ${y + 43}`, dark(c, 0.2), 3.4);
        s += rrect(mx - 9, y + 24, 18, 24, 5, c, OL(dark(c, 0.45), 1.8)) + rect(mx - 6, y + 28, 3, 15, lite(c, 0.3), op(0.6)) + pth(heartPath(mx + 1, y + 36, 0.55), lite(c, 0.35), op(0.75));
      });
      return s;
    };
    // visual QA P2-3: faded back into the wall so it never reads like the real under-shelf hazards
    deco += '<g opacity="0.4">' + wrapG(-80, 80, rack(0, 206)) + '</g>';
    // gingham-ish curtains: a valance over the top and tie-back panels on both sides
    const cur = '#a86a72', curL = '#c8949a';
    const ging = (id, x0, y0, w, hh) => { defs += `<clipPath id="${id}"><rect x="${f(x0)}" y="${f(y0)}" width="${f(w)}" height="${f(hh)}"/></clipPath>`; let g = ''; for (let x = x0 + 4; x < x0 + w; x += 10) g += rect(x, y0, 5, hh, curL, op(0.35)); for (let y = y0 + 4; y < y0 + hh; y += 10) g += rect(x0, y, w, 5, curL, op(0.35)); return g; };
    for (const cx of WX) {
      const L0 = cx - h.hw - 18, R0 = cx + h.hw + 18;
      front += windowFrame(h, cx, P) + sill(h, cx, P, cx === 240 ? [herbPot(cx - 52), mug(cx + 50, '#c49a4a', true)] : [mug(cx - 50, '#8a5a72', false), herbPot(cx + 54)]);
      // side panels (gathered at y 262 by a tie)
      for (const [side, x0] of [[-1, L0], [1, R0]]) {
        const d = side < 0
          ? `M${x0 - 8} 166H${x0 + 30}Q${x0 + 34} 220 ${x0 + 14} 262Q${x0 + 26} 300 ${x0 + 30} 330H${x0 - 8}Z`
          : `M${x0 + 8} 166H${x0 - 30}Q${x0 - 34} 220 ${x0 - 14} 262Q${x0 - 26} 300 ${x0 - 30} 330H${x0 + 8}Z`;
        const id = `cp${cx}${side < 0 ? 'l' : 'r'}`;
        defs += `<clipPath id="${id}"><path d="${d}"/></clipPath>`;
        let g = ''; for (let x = x0 - 40; x < x0 + 40; x += 10) g += rect(x, 160, 5, 180, curL, op(0.32)); for (let y = 164; y < 340; y += 10) g += rect(x0 - 40, y, 80, 5, curL, op(0.32));
        front += pth(d, cur) + `<g clip-path="url(#${id})">${g}${stk(`M${x0 + side * -2} 176Q${x0 + side * 6} 220 ${x0 + side * -1} 260`, dark(cur, 0.3), 2, op(0.5))}</g>` + pth(d, 'none', OL(dark(cur, 0.45), 2));
        front += rrect(x0 + (side < 0 ? 4 : -22), 256, 18, 9, 4, '#c49a4a', OL(dark('#c49a4a', 0.45), 1.4));
      }
      // scalloped valance + rod
      let vd = `M${L0 - 10} 158H${R0 + 10}V180`;
      const n = 9, sw = (R0 + 10 - (L0 - 10)) / n;
      for (let i = n - 1; i >= 0; i--) { const x1 = L0 - 10 + i * sw; vd += `Q${f(x1 + sw / 2)} ${196} ${f(x1)} 180`; }
      vd += 'Z';
      defs += `<clipPath id="vl${cx}"><path d="${vd}"/></clipPath>`;
      front += pth(vd, cur) + `<g clip-path="url(#vl${cx})">${ging('vg' + cx, L0 - 10, 156, R0 - L0 + 20, 44)}</g>` + pth(vd, 'none', OL(dark(cur, 0.45), 2));
      front += rrect(L0 - 16, 153, R0 - L0 + 32, 6, 3, '#8e6448', OL(dark('#8e6448', 0.45), 1.4)) + circ(L0 - 17, 156, 4.5, '#c49a4a') + circ(R0 + 17, 156, 4.5, '#c49a4a');
    }
  } else if (z === 'noon') {
    // muted blue-grey subway tiles (48 × 24, half offset)
    wall += speckle(24, 48, 24, 90, 0.05) + grid(24, 48, 24, P.grout, 0.8);
    for (let y = 0; y < H; y += 24) wall += rect(0, y + 2, W, 2, lite(P.wall, 0.08), op(0.5));
    // hanging utensils on a brass rail between the windows (dark silhouettes)
    const sil = dark(P.wall, 0.38), silL = lite(P.wall, 0.12), brass = '#a88a5a';
    const rail = (cx, y) => {
      let s = rrect(cx - 104, y - 3, 208, 6, 3, brass, OL(dark(brass, 0.45), 1.4)) + circ(cx - 106, y, 5, dark(brass, 0.2)) + circ(cx + 106, y, 5, dark(brass, 0.2));
      const hook = x => stk(`M${x} ${y + 2}V${y + 8}Q${x} ${y + 13} ${x + 4} ${y + 12}`, dark(brass, 0.25), 1.8);
      // spoon
      let x = cx - 78; s += hook(x) + rrect(x - 2.5, y + 12, 5, 46, 2.5, sil) + ell(x, y + 66, 9, 13, sil) + ell(x - 3, y + 62, 2.5, 5, silL, op(0.4));
      // whisk
      x = cx - 38; s += hook(x) + rrect(x - 3, y + 12, 6, 28, 3, sil);
      for (const k of [6, 11, 15]) s += ell(x, y + 58, k * 0.75, 20, 'none', OL(sil, 2));
      // ladle
      x = cx; s += hook(x) + rrect(x - 2.5, y + 12, 5, 54, 2.5, sil) + pth(`M${x - 14} ${y + 64}A14 14 0 0 0 ${x + 14} ${y + 64}Z`, sil);
      // spatula (rounded, no edge)
      x = cx + 38; s += hook(x) + rrect(x - 2.5, y + 12, 5, 36, 2.5, sil) + rrect(x - 11, y + 46, 22, 26, 7, sil) + rect(x - 5, y + 52, 2, 14, P.wall, op(0.6)) + rect(x + 3, y + 52, 2, 14, P.wall, op(0.6));
      // rolling pin
      x = cx + 78; s += hook(x) + stk(`M${x} ${y + 12}V${y + 20}`, sil, 2) + rrect(x - 7, y + 20, 14, 52, 6, sil) + rrect(x - 3.5, y + 70, 7, 10, 3, sil) + rect(x - 4, y + 26, 2.5, 36, silL, op(0.35));
      return s;
    };
    deco += '<g opacity="0.4">' + rail(480, 192) + '</g>';   // visual QA P2-3: faded, not hazard-like
    // spice shelf with jars on the tile-edge gap (x 0)
    const spice = (cx, y) => {
      const wood = '#7e5a40';
      let s = '';
      const cols = ['#a8503a', '#b8903a', '#5e6e48', '#5a4440', '#b8a080', '#8a4a3a'];
      const lids = ['#7e5a40', '#a8845a', '#6a4a3a'];
      [-60, -36, -12, 12, 36, 60].forEach((dx, i) => {
        const x = cx + dx, hh = 26 + (i % 3) * 5, c = cols[i];
        s += rrect(x - 9, y - hh, 18, hh, 4, mix(c, P.wall, 0.25), OL(dark(c, 0.5), 1.4)) + rrect(x - 6, y - hh * 0.7, 12, hh * 0.6, 2, c, op(0.85)) + rrect(x - 10, y - hh - 6, 20, 7, 2, lids[i % 3], OL(dark(lids[i % 3], 0.45), 1.2)) + rect(x - 6, y - hh + 4, 2.5, hh - 8, '#ffffff', op(0.14));
      });
      s += rrect(cx - 80, y, 160, 9, 2, wood, OL(dark(wood, 0.45), 1.8)) + rect(cx - 78, y + 1.5, 156, 2, lite(wood, 0.25), op(0.6));
      for (const sx of [-58, 58]) s += pth(`M${cx + sx - 3} ${y + 9}H${cx + sx + 3}V${y + 26}Q${cx + sx + 3} ${y + 15} ${cx + sx - 10} ${y + 13}Z`, wood, OL(dark(wood, 0.45), 1.4));
      return s;
    };
    deco += wrapG(-90, 90, spice(0, 266));
    for (const cx of WX) front += windowFrame(h, cx, P) + sill(h, cx, P, cx === 240 ? [mug(cx - 46, '#c98a5a', true), jarSmall(cx + 52, '#7a8aa0', '#a8845a')] : [jarSmall(cx - 52, '#9a7a62', '#7e5a40'), mug(cx + 48, '#7a6a90', false)]);
  } else if (z === 'sunset') {
    // warm terracotta plaster: soft mottling, a tiled backsplash band low down (y ≥ 352)
    for (let i = 0; i < 46; i++) { const x = R() * W, y = R() * H, rx = 30 + R() * 70, ry = 20 + R() * 40; wall += wrapG(x - rx, x + rx, ell(x, y, rx, ry, R() < 0.5 ? lite(P.wall, 0.06) : dark(P.wall, 0.08), op(0.6))); }
    let bs = rect(0, 352, W, H - 352, dark(P.wall, 0.1));
    for (let y = 356, row = 0; y < H; y += 20, row++) { bs += rect(0, y, W, 1.5, dark(P.wall, 0.3), op(0.7)); for (let x = row % 2 ? 10 : 0; x < W; x += 20) bs += rect(x, y, 1.5, 20, dark(P.wall, 0.3), op(0.7)); }
    wall += bs + rect(0, 346, W, 8, '#9a6a4a', OL(dark('#9a6a4a', 0.45), 1.4)) + rect(0, 347, W, 2, lite('#9a6a4a', 0.25), op(0.6));
    // a blank calendar on a nail between the windows (grid, no numbers; one day marked with a heart)
    const cal = (cx, y) => {
      const pap = '#c6ae94', band = '#a2503e';
      let s = circ(cx, y - 12, 2.6, '#5a3e34') + stk(`M${cx} ${y - 12}L${cx - 18} ${y + 2}M${cx} ${y - 12}L${cx + 18} ${y + 2}`, '#5a3e34', 1.2);
      s += rrect(cx - 36, y + 3, 72, 96, 3, dark(P.wall, 0.3), op(0.4)) + rrect(cx - 38, y, 76, 96, 3, pap, OL(dark(pap, 0.45), 1.8)) + rrect(cx - 38, y, 76, 22, 3, band, OL(dark(band, 0.45), 1.6));
      for (const dx of [-18, 18]) s += rrect(cx + dx - 2, y - 5, 4, 10, 2, '#7a6a62');
      for (let i = 0; i <= 5; i++) s += rect(cx - 32 + i * 12.8, y + 30, 1.2, 60, dark(pap, 0.3), op(0.6));
      for (let j = 0; j <= 4; j++) s += rect(cx - 32, y + 30 + j * 15, 64, 1.2, dark(pap, 0.3), op(0.6));
      s += pth(heartPath(cx + 7, y + 52, 0.6), '#a2503e', op(0.85));
      return s;
    };
    deco += cal(480, 196);
    // framed fruit picture on the tile-edge gap (x 0)
    const pic = (cx, cy) => {
      const fr = '#8a5a3a', w = 112, hh = 88, x0 = cx - w / 2, y0 = cy - hh / 2;
      let s = rrect(x0 - 10, y0 - 10 + 4, w + 20, hh + 20, 4, dark(P.wall, 0.3), op(0.4)) + rrect(x0 - 10, y0 - 10, w + 20, hh + 20, 4, fr, OL(dark(fr, 0.45), 2.2)) + rect(x0 - 4, y0 - 4, w + 8, hh + 8, lite(fr, 0.15));
      s += rect(x0, y0, w, hh, '#5a4452') + rect(x0, y0 + hh * 0.66, w, hh * 0.34, '#6e5048');
      s += ell(cx, y0 + hh * 0.74, 38, 10, '#a8805a', OL(dark('#a8805a', 0.45), 1.4)) + pth(`M${cx - 38} ${y0 + hh * 0.74}Q${cx} ${y0 + hh * 1.02} ${cx + 38} ${y0 + hh * 0.74}Z`, '#a8805a', OL(dark('#a8805a', 0.45), 1.4));
      const ap = '#a84a46', pr = '#b0984a';
      s += pth(`M${cx + 14} ${y0 + hh * 0.7}Q${cx + 2} ${y0 + hh * 0.66} ${cx + 6} ${y0 + hh * 0.46}Q${cx + 10} ${y0 + hh * 0.3} ${cx + 18} ${y0 + hh * 0.3}Q${cx + 26} ${y0 + hh * 0.3} ${cx + 30} ${y0 + hh * 0.46}Q${cx + 34} ${y0 + hh * 0.66} ${cx + 22} ${y0 + hh * 0.7}Z`, pr, OL(dark(pr, 0.45), 1.4)) + stk(`M${cx + 18} ${y0 + hh * 0.3}L${cx + 20} ${y0 + hh * 0.22}`, '#5a3e2a', 1.6);
      s += circ(cx - 12, y0 + hh * 0.56, 15, ap, OL(dark(ap, 0.45), 1.4)) + ell(cx - 17, y0 + hh * 0.5, 4, 3, lite(ap, 0.3), op(0.6)) + ell(cx - 8, y0 + hh * 0.36, 5, 2.5, '#6a7a4e');
      s += circ(cx - 30, y0 + hh * 0.66, 5, '#8a3a40') + circ(cx - 22, y0 + hh * 0.68, 5, '#8a3a40');
      s += rect(x0 + 4, y0 + 4, w - 8, 2, '#ffffff', op(0.12));
      return s;
    };
    deco += wrapG(-80, 80, pic(0, 236));
    for (const cx of WX) front += windowFrame(h, cx, P) + sill(h, cx, P, cx === 240 ? [herbPot(cx - 50), cookiePlate(cx + 50)] : [mug(cx - 50, '#a2503e', true), herbPot(cx + 52)]);
  } else { // night: deep navy beadboard, the fridge side with magnets, a dim fairy-light garland
    for (let x = 0; x < W; x += 30) wall += rect(x, 0, 2, H, P.grout, op(0.9)) + rect(x + 2, 0, 2, H, lite(P.wall, 0.06), op(0.7)) + rect(x + 14, 0, 1, H, P.grout, op(0.3));
    wall += rect(0, 340, W, 10, dark(P.wall, 0.15)) + rect(0, 340, W, 2.5, lite(P.wall, 0.1));
    // fridge side between the windows (muted blue, plain shapes as magnets, a child's drawing with no letters)
    const fridge = (cx) => {
      const fc = '#46547e', x0 = cx - 72;
      let s = rect(x0 + 10, 112, 144, 440, dark(P.wall, 0.35), op(0.45));
      s += rrect(x0, 104, 144, 460, 16, fc, OL(dark(fc, 0.45), 2.4)) + rrect(x0 + 8, 112, 10, 420, 5, lite(fc, 0.12), op(0.8)) + rect(x0, 236, 144, 3, dark(fc, 0.3), op(0.7));
      // magnets
      s += circ(cx - 40, 168, 8, '#b85a58', OL(dark('#b85a58', 0.45), 1.4)) + circ(cx - 42, 166, 2.5, '#ffffff', op(0.3));
      s += pth(heartPath(cx + 44, 180, 1.1), '#c8828e', OL(dark('#c8828e', 0.45), 1.4));
      s += pth(star5(cx - 34, 300, 9, 4), '#c9a54a', OL(dark('#c9a54a', 0.45), 1.4));
      // a note (wavy lines, no letters)
      s += `<g transform="rotate(-6 ${cx + 30} 300)">` + rect(cx + 12, 276, 38, 44, '#a8a08a', OL(dark('#a8a08a', 0.4), 1.4)) + stk(`M${cx + 17} 290q4 -3 8 0t8 0t8 0M${cx + 17} 300q4 -3 8 0t8 0t6 0M${cx + 17} 310q4 -3 8 0t6 0`, '#6a6070', 1.3) + circ(cx + 31, 278, 4, '#6f8a8a') + '</g>';
      // a child's drawing: a little house under a smiling-less sun
      s += `<g transform="rotate(4 ${cx - 8} 214)">` + rect(cx - 36, 192, 56, 46, '#b0a690', OL(dark('#b0a690', 0.4), 1.4)) + circ(cx + 8, 204, 6, '#c9a04a') + stk(`M${cx - 26} 230V218L${cx - 16} 210L${cx - 6} 218V230Z`, '#a2503e', 1.8) + stk(`M${cx - 32} 231H${cx + 16}`, '#6a7a4e', 1.8) + circ(cx - 8, 193, 3.5, '#b85a58') + '</g>';
      return s;
    };
    deco += fridge(480);
    // a little framed moon picture on the tile-edge gap (x 0)
    const moonPic = (cx, cy) => {
      const fr = '#6a5a64';
      let s = rrect(cx - 40, cy - 46, 80, 92, 4, fr, OL(dark(fr, 0.45), 2)) + rect(cx - 32, cy - 38, 64, 76, '#1e2648');
      s += `<mask id="mm"><rect x="${cx - 32}" y="${cy - 38}" width="64" height="76" fill="#fff"/><circle cx="${cx + 8}" cy="${cy - 8}" r="15" fill="#000"/></mask>` + `<g mask="url(#mm)">${circ(cx - 2, cy - 4, 17, '#cfc29e')}</g>`;
      for (const [dx, dy] of [[-18, -26], [18, 20], [-20, 22], [20, -28]]) s += pth(star5(cx + dx, cy + dy, 4, 1.8), '#c9bfa0', op(0.8));
      return s;
    };
    deco += wrapG(-60, 60, moonPic(0, 240));
    for (const cx of WX) front += windowFrame(h, cx, P) + sill(h, cx, P, cx === 240 ? [mug(cx - 48, '#8a5a72', true), cookiePlate(cx + 48)] : [jarSmall(cx - 50, '#7a6a60', '#5a4a40'), mug(cx + 50, '#5a7a8a', false)]);
    // fairy-light garland: swags between hooks every 240 (x 120, 360, ...), small dim warm bulbs (amber / rose / gold)
    const bulbs = ['#e8b060', '#d98a86', '#e0c070', '#d89a5a'];
    let gl = '', bb = '';
    for (let hx = 120 - 240; hx < W + 120; hx += 240) {
      let d = `M${hx} 146`;
      for (let t = 1; t <= 24; t++) { const x = hx + t * 10, y = 146 + 20 * Math.sin(Math.PI * t / 24); d += `L${f(x)} ${f(y)}`; }
      gl += stk(d, '#4a4058', 1.6, op(0.9));
      for (let k = 1; k < 8; k++) {
        const t = k / 8, x = hx + 240 * t, y = 146 + 20 * Math.sin(Math.PI * t) + 5, c = bulbs[(k + Math.round(hx / 240)) & 3];
        bb += circ(x, y, 7, c, op(0.18)) + stk(`M${f(x)} ${f(y - 6)}V${f(y - 3)}`, '#4a4058', 1.6) + ell(x, y, 2.6, 3.4, c, op(0.85)) + circ(x - 0.8, y - 1, 0.9, '#fff4dc', op(0.6));
      }
      gl += circ(hx, 146, 2.6, '#6a5a64');
    }
    front += gl + bb;
  }
  const body = `<g clip-path="url(#wc)">${wall}${deco}${rect(0, 0, W, H, 'url(#sh)')}</g>` + front;
  return svg(W, H, body, defs);
}

// =====================================================================================
// BUILDING: the countertop, 240x400: top surface line y 16 (nothing above), counter edge, drawers, cupboard doors,
// toe-kick. Tiles every 240 (two cupboard bays of 120).
// =====================================================================================
function building(z, P) {
  const c = P.counter, cd = dark(c, 0.45), cup = P.cupboard, cupD = dark(cup, 0.45), knob = '#c4a066';
  let defs = linU('cb', [['0', lite(cup, 0.04)], ['1', dark(cup, 0.18)]], 100, 370);
  let b = '';
  // ---- counter top y 16..40
  if (z === 'night') {        // little square tiles on a wooden nose
    b += rect(0, ROOF, BW, 16, c);
    for (let x = 0; x < BW; x += 20) b += rect(x + 1, ROOF + 1, 18, 14, lite(c, 0.06), op(0.9)) + rect(x, ROOF, 1.2, 16, dark(c, 0.35));
    b += rect(0, ROOF, BW, 2, lite(c, 0.25)) + rect(0, ROOF + 15, BW, 1.2, dark(c, 0.35));
    const n = '#5a4636'; b += rect(0, 32, BW, 9, n) + rect(0, 32, BW, 2, lite(n, 0.25)) + rect(0, 39, BW, 2, dark(n, 0.35));
  } else {                    // butcher block: glued strips + a rounded front nose
    b += rect(0, ROOF, BW, 25, c) + rect(0, ROOF, BW, 2.5, lite(c, 0.3));
    const R = rng({ dawn: 7, noon: 8, sunset: 9 }[z]);
    for (let x = 0; x < BW; x += 30) b += rect(x, ROOF + 2.5, 1.2, 12, dark(c, 0.3), op(0.55));
    for (let x = 15; x < BW; x += 30) b += rect(x, ROOF + 2.5, 0.8, 12, dark(c, 0.2), op(0.35));
    b += rect(0, ROOF + 14, BW, 1.4, dark(c, 0.3), op(0.7));
    for (let i = 0; i < 6; i++) { const x = R() * 200 + 5, w = 14 + R() * 20; b += rrect(x, ROOF + 17 + R() * 5, w, 1.3, 0.6, dark(c, 0.2), op(0.5)); }
    for (let i = 0; i < 5; i++) { const x = R() * 210 + 5; b += rrect(x, ROOF + 5 + R() * 6, 10 + R() * 12, 1.1, 0.5, lite(c, 0.2), op(0.6)); }
    b += rect(0, 39, BW, 2, dark(c, 0.4));
  }
  // ---- shadow line under the counter
  b += rect(0, 41, BW, 6, dark(cup, 0.55));
  // ---- cupboard body y 47..370
  b += rect(0, 47, BW, 323, 'url(#cb)');
  for (const x0 of [0, 120]) {
    // drawer
    b += rrect(x0 + 6, 52, 108, 44, 5, lite(cup, 0.05), OL(cupD, 2)) + rect(x0 + 10, 55, 100, 2.5, lite(cup, 0.22), op(0.6));
    b += rrect(x0 + 42, 70, 36, 7, 3.5, knob, OL(dark(knob, 0.45), 1.4)) + rect(x0 + 45, 71, 30, 1.6, lite(knob, 0.4), op(0.7));
    // door
    b += rrect(x0 + 6, 102, 108, 262, 6, lite(cup, 0.04), OL(cupD, 2)) + rect(x0 + 10, 105, 100, 2.5, lite(cup, 0.22), op(0.55));
    const inset = (d) => pth(d, dark(cup, 0.06), OL(cupD, 1.6) + op(0.95));
    if (z === 'sunset') b += inset(`M${x0 + 20} 350V150A40 40 0 0 1 ${x0 + 100} 150V350Z`);
    else b += rrect(x0 + 20, 116, 80, 234, 5, dark(cup, 0.06), OL(cupD, 1.6));
    b += rect(x0 + 22, 118, 76, 2, lite(cup, 0.18), op(0.6));
    // cute cut-outs near the top of each door
    if (z === 'dawn') b += pth(heartPath(x0 + 60, 140, 1.3), dark(cup, 0.4));
    if (z === 'night') b += `<mask id="cm${x0}"><rect x="${x0 + 40}" y="122" width="40" height="40" fill="#fff"/><circle cx="${x0 + 65}" cy="136" r="8" fill="#000"/></mask><g mask="url(#cm${x0})">${circ(x0 + 60, 140, 10, dark(cup, 0.4))}</g>`;
    if (z === 'noon') b += rrect(x0 + 30, 126, 60, 6, 3, dark(cup, 0.18), op(0.7)) + rrect(x0 + 30, 334, 60, 6, 3, dark(cup, 0.18), op(0.7));
    // knob near the middle meeting edge of each bay
    const kx = x0 === 0 ? 102 : 138;
    b += circ(kx, 150, 6, knob, OL(dark(knob, 0.45), 1.4)) + circ(kx - 1.8, 148, 2, lite(knob, 0.5), op(0.8));
  }
  // cupboard side seams at the bay edges (x 0 / 120 / 240) and a soft gradient shadow near the counter
  for (const x of [0, 120, 240]) b += rect(x - 1, 47, 2, 323, cupD, op(0.6));
  // ---- toe-kick y 370..400
  b += rect(0, 368, BW, 4, dark(cup, 0.3)) + rect(0, 372, BW, 28, P.bottom);
  return svg(BW, BH, b, defs);
}

// =====================================================================================
// RAIL: the long shelf, 240x160: upper cabinets (y 0..56), scalloped trim, an open shelf with jars and plates
// (y 60..116), the sturdy plank (y 116..144) with a smooth underside exactly at y 144; tiles every 240.
// =====================================================================================
function shelfItems(z, P, R) {
  // things that stand on the plank top (base y 118); kept inside x 6..234 so nothing crosses the tile edge
  const base = 118;
  const jar = (x, w, hh, fill, lid) => rrect(x - w / 2, base - hh, w, hh, 5, mix(fill, P.back, 0.25), OL(dark(fill, 0.5), 1.4)) + rrect(x - w / 2 + 3, base - hh * 0.65, w - 6, hh * 0.58, 3, fill, op(0.9))
    + rrect(x - w / 2 - 1.5, base - hh - 6, w + 3, 7, 2.5, lid, OL(dark(lid, 0.45), 1.2)) + rect(x - w / 2 + 3, base - hh + 4, 2.5, hh - 9, '#ffffff', op(0.16));
  const plates = (x, col) => { let s = ''; for (let k = 0; k < 3; k++) s += circ(x + k * 5 - 5, base - 22, 22, mix(col, P.back, 0.15 * k), OL(dark(col, 0.45), 1.4)) + circ(x + k * 5 - 5, base - 22, 14, dark(col, 0.1), op(0.6)); return rect(x - 30, base - 4, 60, 4, dark(P.shelf, 0.3)) + s; };
  const bowls = (x, col) => ell(x, base - 5, 24, 5, dark(col, 0.2), OL(dark(col, 0.45), 1.2)) + pth(`M${x - 24} ${base - 16}Q${x} ${base + 4} ${x + 24} ${base - 16}Z`, col, OL(dark(col, 0.45), 1.4)) + pth(`M${x - 20} ${base - 24}Q${x} ${base - 6} ${x + 20} ${base - 24}Z`, lite(col, 0.12), OL(dark(col, 0.45), 1.4));
  const teapot = (x, col) => ell(x, base - 14, 18, 14, col, OL(dark(col, 0.45), 1.6)) + stk(`M${x + 16} ${base - 14}Q${x + 26} ${base - 18} ${x + 28} ${base - 26}`, col, 5) + stk(`M${x - 16} ${base - 20}Q${x - 26} ${base - 18} ${x - 18} ${base - 8}`, dark(col, 0.15), 3.5) + ell(x, base - 28, 9, 3, dark(col, 0.15)) + circ(x, base - 32, 3, dark(col, 0.2)) + ell(x - 6, base - 19, 4, 3, lite(col, 0.3), op(0.5));
  const pal = {
    dawn: [[jar, 24, 34, '#c49a4a', '#8e6448'], [plates, '#c9b6a8'], [jar, 18, 26, '#a86a72', '#8e6448'], [teapot, '#8a6a8e']],
    noon: [[jar, 24, 36, '#c8a878', '#7e5a40'], [bowls, '#a85a48'], [jar, 18, 28, '#a8503a', '#7e5a40'], [jar, 20, 22, '#6e6448', '#a8845a']],
    sunset: [[teapot, '#9a6a8a'], [jar, 22, 30, '#b89a50', '#6a4a3a'], [plates, '#bca89a'], [jar, 16, 24, '#8a3a40', '#6a4a3a']],
    night: [[jar, 24, 34, '#8a7a5a', '#5a4636'], [jar, 18, 24, '#7a5a6a', '#5a4636'], [bowls, '#5a6a8e'], [teapot, '#6a5a7e']],
  }[z];
  const xs = [30, 92, 150, 204];
  return pal.map(([fn, ...a], i) => fn(xs[i], ...a)).join('');
}
function shelfParts(z, P, x0, x1, withItems = true) {
  const up = P.upper, upD = dark(up, 0.45), pl = P.shelf, plD = dark(pl, 0.45), knob = '#c4a066';
  const w = x1 - x0;
  let s = '';
  // upper cabinets y 0..56, doors every 120 (x 0..120, 120..240)
  s += rect(x0, 0, w, 58, up);
  for (let dx = 0; dx < 240; dx += 120) {
    if (dx + 120 < x0 || dx > x1) continue;
    s += rrect(dx + 5, -10, 110, 60, 5, lite(up, 0.05), OL(upD, 2)) + rrect(dx + 18, -4, 84, 44, 4, dark(up, 0.06), OL(upD, 1.5)) + rect(dx + 20, 38, 80, 1.6, dark(up, 0.25), op(0.5));
    const kx = dx === 0 ? 104 : 136;
    s += circ(kx, 42, 4.5, knob, OL(dark(knob, 0.45), 1.2)) + circ(kx - 1.4, 40.6, 1.4, lite(knob, 0.5), op(0.8));
  }
  for (const x of [0, 120, 240]) if (x >= x0 - 1 && x <= x1 + 1) s += rect(x - 1, 0, 2, 56, upD, op(0.6));
  s += rect(x0, 54, w, 4, dark(up, 0.35));
  // open shelf back y 58..118 (dark, cosy) with a soft shadow under the cabinets
  s += rect(x0, 58, w, 60, P.back) + rect(x0, 58, w, 10, dark(P.back, 0.35), op(0.7));
  // scalloped trim under the cabinets (period 24 → seamless at 240)
  let d = `M${x0} 56H${x1}V62`;
  for (let x = Math.ceil(x1 / 24) * 24; x > x0 - 24; x -= 24) d += `Q${f(x - 12)} 74 ${f(x - 24)} 62`;
  d += 'Z';
  s += `<g><clipPath id="tc${x0}"><rect x="${x0}" y="0" width="${w}" height="160"/></clipPath><path clip-path="url(#tc${x0})" d="${d}" fill="${lite(up, 0.06)}"${OL(upD, 1.6)}/></g>`;
  if (withItems) s += shelfItems(z, P, null);
  // plank: top lip y 116..120, front face 120..144, smooth underside exactly at 144
  s += rect(x0, 115, w, 5, lite(pl, 0.2)) + rect(x0, 115, w, 1.4, plD, op(0.7));
  s += rect(x0, 120, w, 24, pl) + rect(x0, 120, w, 2, dark(pl, 0.3), op(0.7));
  for (const [y, a] of [[127, 0.35], [133, 0.25]]) s += rect(x0, y, w, 1.1, dark(pl, 0.3), op(a));
  for (const [x, y, ww] of [[24, 129, 40], [150, 125, 50], [96, 136, 26], [200, 131, 24]]) if (x + ww > x0 && x < x1) s += rrect(x, y, ww, 1.6, 0.8, dark(pl, 0.35), op(0.5));
  s += rect(x0, 139, w, 2.5, dark(pl, 0.35), op(0.8)) + rect(x0, 141.5, w, 2.5, dark(pl, 0.5));
  return s;
}
const rail = (z, P) => svg(RW, RH, shelfParts(z, P, 0, RW));
function railEnd(z, P) {
  // cabinets + open shelf come in from x 0 and end with a side panel at x ~24; the plank runs to x 38 with a
  // rounded end, held by a carved S-bracket that sits under the cabinet (y 60..118). Nothing hangs below y 144.
  const pl = P.shelf, plD = dark(pl, 0.45), up = P.upper, upD = dark(up, 0.45);
  let b = `<clipPath id="ce"><rect x="0" y="0" width="24" height="120"/></clipPath>`;
  b += `<g clip-path="url(#ce)">${shelfParts(z, P, 0, 40, false)}</g>`;
  // cabinet side panel
  b += rect(18, 0, 8, 58, dark(up, 0.15)) + stk('M26 0V58', upD, 2);
  // carved S-bracket (wood, rounded)
  const br = `M14 58H30Q34 58 34 63Q34 72 28 76Q22 80 24 90Q26 100 32 104Q38 108 38 116H14Z`;
  b += pth(br, lite(pl, 0.06), OL(plD, 2)) + circ(27, 68, 3, dark(pl, 0.25)) + stk('M24 84Q20 94 28 102', dark(pl, 0.3), 1.6);
  // plank end with a rounded front corner (strips clipped to the plank shape; underside stays at y 144)
  const pd = 'M0 115H34Q39 115 39 120V136Q39 144 31 144H0Z';
  b += `<clipPath id="pe"><path d="${pd}"/></clipPath><g clip-path="url(#pe)">` + rect(0, 115, 40, 29, pl) + rect(0, 115, 40, 5, lite(pl, 0.2)) + rect(0, 120, 40, 2, dark(pl, 0.3), op(0.7))
    + rect(0, 127, 40, 1.1, dark(pl, 0.3), op(0.35)) + rect(0, 133, 40, 1.1, dark(pl, 0.3), op(0.25)) + rect(0, 139, 40, 2.5, dark(pl, 0.35), op(0.8)) + rect(0, 141.5, 40, 2.5, dark(pl, 0.5)) + '</g>';
  b += stk('M0 115H34Q38 115 38 120V136Q38 142.6 32 142.8', plD, 2);
  return svg(40, RH, b);
}

// =====================================================================================
// PARTICLES (32x32, wisp 64x32), centred, transparent edges
// =====================================================================================
function particles() {
  const P = (name, body, defs = '', w = 32, h = 32) => write(`particles/${name}.svg`, svg(w, h, body, defs));
  const soft = (col, a = 0.5) => rad('g', [['0', col, a], ['1', col, 0]]);
  const flakeD = (cx, cy, R, br) => {   // six arms with a little V branch on each
    let d = '';
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3 - Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
      d += `M${f(cx)} ${f(cy)}L${f(cx + c * R)} ${f(cy + s * R)}`;
      const bx = cx + c * R * 0.55, by = cy + s * R * 0.55;
      for (const sd of [-1, 1]) { const b = a + sd * 0.8; d += `M${f(bx)} ${f(by)}L${f(bx + Math.cos(b) * R * br)} ${f(by + Math.sin(b) * R * br)}`; }
    }
    return d;
  };
  // petal: a small soft white snowflake (6 arms, soft blurred edge)
  P('petal', circ(16, 16, 15, 'url(#g)') + stk(flakeD(16, 16, 11, 0.4), '#e6f2ff', 3.6, op(0.45)) + stk(flakeD(16, 16, 11, 0.4), '#ffffff', 1.8) + circ(16, 16, 2.4, '#ffffff'),
    soft('#eef6ff', 0.45));
  // drop: a soft round white snow dot
  P('drop', circ(16, 16, 15, 'url(#g)'), rad('g', [['0', '#ffffff', 1], ['0.35', '#ffffff', 0.9], ['0.6', '#f2f8ff', 0.35], ['1', '#eef6ff', 0]]));
  // mote: a warm flour-dust mote (soft cream glow)
  P('mote', circ(16, 16, 14, 'url(#g)') + circ(16, 16, 2.8, '#fff6e6', op(0.9)), rad('g', [['0', '#fff2dc', 0.8], ['0.4', '#f6e2c0', 0.3], ['1', '#f0d8b0', 0]]));
  // sparkle: 4-point icy white-blue star
  P('sparkle', circ(16, 16, 14, 'url(#g)') + pth(twinkle(16, 16, 13, 0.18), '#f2faff') + circ(16, 16, 2, '#ffffff'), soft('#cdeaff', 0.5));
  P('star', circ(16, 16, 15, 'url(#g)') + pth(star5(16, 17, 11, 5), '#fff3c4', OL('#d8b060', 1.6)) + circ(13.5, 14, 1.6, '#ffffff', op(0.85)), soft('#fff6d0', 0.4));
  P('puff', circ(12, 18, 6.5, '#ffffff', op(0.9)) + circ(19, 15, 7.5, '#ffffff', op(0.95)) + circ(18, 21, 6.5, '#eef0f6', op(0.9)) + circ(11, 20.5, 5, '#f2f2f8', op(0.85)) + circ(17, 13.5, 3, '#ffffff'));
  // bit_0..2: tiny ice sparks in the three snowflake tints (catch bursts)
  ['#7fd6ff', '#c9a8ff', '#7ff0c8'].forEach((c, i) => {
    P(`bit_${i}`, circ(16, 16, 15, 'url(#g)') + pth(twinkle(16, 16, 10, 0.24), c) + circ(16, 16, 3.2, '#ffffff'),
      rad('g', [['0', c, 0.85], ['0.4', c, 0.35], ['1', c, 0]]));
  });
  // wisp: a soft white steam wisp with a little curl (64x32)
  P('wisp', ell(30, 17, 28, 11, 'url(#g)') + ell(24, 15, 15, 6, 'url(#h)') + stk('M44 16Q52 10 56 15Q59 21 52 21', '#ffffff', 3, op(0.22)),
    rad('g', [['0', '#ffffff', 0.55], ['0.6', '#f4f4f8', 0.22], ['1', '#eeeef4', 0]]) + rad('h', [['0', '#ffffff', 0.5], ['1', '#ffffff', 0]]), 64, 32);
  P('glow', circ(16, 16, 16, 'url(#g)'), rad('g', [['0', '#ffffff', 1], ['0.25', '#ffffff', 0.7], ['0.6', '#ffffff', 0.2], ['1', '#ffffff', 0]]));
  // ember: a tiny icy-blue frost sparkle (4 long + 4 short points)
  P('ember', circ(16, 16, 14, 'url(#g)') + `<g transform="rotate(45 16 16)">${pth(twinkle(16, 16, 7, 0.3), '#bfe8ff', op(0.9))}</g>` + pth(twinkle(16, 16, 12, 0.2), '#9fdcff') + circ(16, 16, 2.6, '#ffffff'),
    rad('g', [['0', '#8fd4ff', 0.6], ['1', '#7fd6ff', 0]]));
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
  pal[z] = {
    wall: P.wall, slab: P.edge, bottom: P.bottom, floor: P.counter, beam: P.shelf, ceil: dark(P.upper, 0.2),
    counter: P.counter, cupboard: P.cupboard, shelf: P.shelf, sink: P.sink, light: P.light,
    skyTop: P.skyTop, skyBottom: P.skyBottom,
    holes: Object.assign({ cx: WX }, hh), windowY: hr, windowX: WX, winW: 2 * hh.hw + 90,
  };
}
particles();
fs.writeFileSync(path.join(__dirname, 'palette.json'), JSON.stringify(pal, null, 2) + '\n');
console.log('environment art written to', OUT);
