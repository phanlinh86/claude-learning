// Suri's Candy Cards: Candy Village in four seasons — environment + particle art generator
// (100 % original, procedurally laid out flat-cartoon SVG).
// Usage: node tools/art_env.js            Preview scenes + seam proof + sheets: node tools/env_scenes.js
// Writes game/assets/default/env/{far,mid,ground}_{spring,summer,autumn,winter}.svg, sun (friendly day sun), moon (pale day
// moon), cloud1..3 (soft white clouds), log (= Suri's big MARSHMALLOW seat with sprinkles) and
// game/assets/default/particles/{petal_a,petal_b (blossom), leaf_a,leaf_b (toffee / caramel leaves), snow, pollen (= sugar
// sparkle), firefly (= warm sugar glow, unused), sparkle, star, puff (= icing-sugar puff), confetti_a,confetti_b (= sprinkles,
// white/grey so the renderer can tint them), dragonfly_s (= tiny pastel butterfly)}.
//
// References looked at (ideas only, nothing traced or copied): generic flat "candy town" / gingerbread-village illustrations —
// wafer-textured walls, white icing drips along the eaves, gumdrops on chimneys, lollipop lamp posts, striped awnings,
// candy-cane fences, cobbles drawn as rounded cookies. No Candy Land / Candy Crush / Hansel & Gretel art.
//
// Tiling: every band edge is a sum of sines with INTEGER periods over W (f(0) = f(W)); every object that crosses an edge
// is drawn again at x ± W (wrap()), so the left and right edges of each layer match exactly.
// All 4 seasons share ONE layout (same hills, skyline, cottages, stand, lamps, fence, cobbles); only the palette and the
// season details change, so the crossfade between seasons never "jumps".
// Colour rule (DESIGN §3): pale daytime sky (drawn by code); far layers fade into the horizon colour of that sky with
// distance, every surface is a low-chroma creamy pastel — always calmer than the answer colours
// (#E84A4A #3C8DE8 #FFD23F #4CC26B #FF9A2E #9B6BE0 #FF8FC0) so the cards' pictures stay the brightest thing on screen.
//
// Layer geometry (svg coords) — unchanged from Popo's / Bao's layers so render.js keeps working:
//   far    0 0 1200 420 : whipped-cream mountains (top ≈ y 114), distant ridge + gingerbread skyline (top ≈ y 200), rolling hills with floss trees; OPAQUE y ≥ 300.
//   mid    0 0 1200 360 : cottages (top ≈ y 70), ice-cream stand, floss trees, lollipop lamps, candy-cane fence; OPAQUE y ≥ 232.
//   ground 0 0 1200 260 : transparent above the icing kerb (edge y 36..44, grass / snow lumps up to y ≈ 24); opaque y 46 → 260,
//                         cookie cobbles fade into GROUND_FILL over y 226 → 260.
//   log    0 0 320 140  : Suri's MARSHMALLOW. Seat top centre = (160, 34) (soft top y 26..58, x 62..258), bottom y ≈ 126.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const W = 1200;
const OL = '#4A2E3A';   // warm cocoa outline (characters / props); the village uses a softer mix of it
const f = n => (Math.round(n * 10) / 10).toString();

// ---------------- helpers ----------------
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const wave = terms => x => terms.reduce((s, [a, k, p]) => s + a * Math.sin(2 * Math.PI * k * x / W + p), 0);
const P = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const circ = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${extra}/>`;
const ell = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${extra}/>`;
const rect = (x, y, w, h, fill, rx = 0, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}"${rx ? ` rx="${f(rx)}"` : ''} fill="${fill}"${extra}/>`;
const strokeP = (d, col, w, extra = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
// peppermint stripes: a dashed stroke with butt caps laid over a plain stroke
const dashP = (d, col, w, on, off) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f(w)}" stroke-linecap="butt" stroke-linejoin="round" stroke-dasharray="${f(on)} ${f(off)}"/>`;
const poly = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z';
const line = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L');
function svg(w, h, body, defs = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
}
function wrap(x, half, fn) { let o = fn(x); if (x + half > W) o += fn(x - W); if (x - half < 0) o += fn(x + W); return o; }
function bandD(yf, bottom, step = 6) { const pts = [[0, bottom]]; for (let x = 0; x <= W; x += step) pts.push([x, yf(x)]); pts.push([W, bottom]); return poly(pts); }
const edgeLine = (yf, dy = 0) => line(Array.from({ length: 201 }, (_, i) => [i * 6, yf(i * 6) + dy]));
const lg = (id, x1, y1, x2, y2, stops) => `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">` + stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a !== 1 ? ` stop-opacity="${a}"` : ''}/>`).join('') + '</linearGradient>';
const rg = (id, stops, extra = '') => `<radialGradient id="${id}"${extra}>` + stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a !== 1 ? ` stop-opacity="${a}"` : ''}/>`).join('') + '</radialGradient>';
function mix(a, b, t) { const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); const x = p(a), y = p(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase(); }
// a soft cloud / floss blob outline from circles (union drawn as stacked circles)
const blobs = (list, fill, extra = '') => list.map(([x, y, r]) => circ(x, y, r, fill, extra)).join('');

// ---------------- palettes ----------------
const MOODS = ['spring', 'summer', 'autumn', 'winter'];
// DESIGN §3 day skies (top → bottom over 0..groundY); the haze colour = the sky near the horizon
const SKY = { spring: ['#BFE3F2', '#F7E3EA'], summer: ['#A8D8F0', '#EAF5F2'], autumn: ['#C9D9E6', '#F4E2C8'], winter: ['#CFDCE8', '#EEF2F6'] };
const HAZE = Object.fromEntries(MOODS.map(m => [m, mix(SKY[m][0], SKY[m][1], 0.72)]));
const HAZE_AMT = { farM: 0.62, far0: 0.46, far1: 0.36, far2: 0.26, far3: 0.18, mid0: 0.14, mid1: 0.06, mid2: 0.03, ground: 0 };
const COMMON = {
  wafer: '#EFD6AE', waferSh: '#DDBD8F', waferLn: '#D9B386',
  icing: '#FFFBF4', icingSh: '#EDE2D4',
  rose: '#F1CBC6', roseSh: '#E0AFAB', mint: '#C3E4D7', mintSh: '#A5D0C1', lilac: '#DDD0EB', lilacSh: '#C7B6DC', butter: '#F4E3B4', butterSh: '#E4CE95',
  door: '#C49A84', doorSh: '#A97F6C', window: '#FFF1CC', windowSh: '#F1DDAE',
  cane: '#FFF7EE', stripe: '#EDBDB8', stripe2: '#BFE2D5', gum: '#EEC3CC', gum2: '#C9E6DA',
  cone: '#E2BC8A', coneLn: '#C99E6E', line: '#A8877E',
};
const SEASON = {
  spring: { grass: '#CFE8B8', grassSh: '#B9DBA2', grassLt: '#E4F3D6', hill: '#D7ECC6', hillSh: '#C3E0AE',
    tree: '#F6CFDC', treeSh: '#EAB6C8', treeLt: '#FFE9F0', trunk: '#E3C3A0', trunkSh: '#CDA884', fruit: '#FFFFFF',
    mortar: '#E6D8C6', mortarDk: '#D6C4AE', stones: ['#F4DCD8', '#DDEBDA', '#F5EACB', '#E8E0F0'], kerb: '#FFF8EE', kerbSh: '#E9DCCB' },
  summer: { grass: '#D9EBB6', grassSh: '#C5DE9E', grassLt: '#EAF5D3', hill: '#E2EEC4', hillSh: '#CFE2AC',
    tree: '#C9E8D2', treeSh: '#AED7BD', treeLt: '#E6F6EC', trunk: '#E8C9A0', trunkSh: '#D2AE84', fruit: '#F7D3D3',
    mortar: '#EAD9AE', mortarDk: '#DCC694', stones: ['#F6E6B4', '#F3DCCB', '#E6EDCF', '#F7EEC9'], kerb: '#FFF8EA', kerbSh: '#EADBBF' },
  autumn: { grass: '#E5DCAA', grassSh: '#D6C990', grassLt: '#F1EAC6', hill: '#EED3A8', hillSh: '#E2C08E',
    tree: '#E7B27A', treeSh: '#D69C66', treeLt: '#F3CD9E', trunk: '#C9A27E', trunkSh: '#B08866', fruit: '#C98E5A',
    mortar: '#E5CFB4', mortarDk: '#D4B998', stones: ['#F1D6BC', '#EDDFC4', '#F2CDBB', '#E6D8C6'], kerb: '#FFF6E8', kerbSh: '#EAD8C0' },
  winter: { grass: '#F2F6FA', grassSh: '#DDE6F0', grassLt: '#FFFFFF', hill: '#ECF1F7', hillSh: '#D9E2EE',
    tree: '#EAF1F7', treeSh: '#D3DFEB', treeLt: '#FFFFFF', trunk: '#D8C0AA', trunkSh: '#BFA690', fruit: '#F2C6CC',
    mortar: '#DCE3EC', mortarDk: '#C9D3E0', stones: ['#E6EDF5', '#F2E0E6', '#DDEDE8', '#E8E2F2'], kerb: '#FFFFFF', kerbSh: '#DCE5EF' },
};
function pal(layer, m) {
  const base = Object.assign({}, COMMON, SEASON[m]);
  const o = {}; for (const [k, v] of Object.entries(base)) o[k] = Array.isArray(v) ? v.map(c => mix(c, HAZE[m], HAZE_AMT[layer])) : mix(v, HAZE[m], HAZE_AMT[layer]);
  o.ol = mix(COMMON.line, HAZE[m], HAZE_AMT[layer] * 1.4);   // soft cocoa outline, fades with distance
  o.snow = mix('#FFFFFF', HAZE[m], HAZE_AMT[layer] * 0.5); o.snowSh = mix('#DCE6F1', HAZE[m], HAZE_AMT[layer] * 0.5);
  o.haze = HAZE[m];
  return o;
}
const OUT = (C, w = 2.4) => ` stroke="${C.ol}" stroke-width="${w}" stroke-linejoin="round"`;

// ---------------- props ----------------
// candy-floss tree: a striped sugar-stick trunk and a puffy floss crown; season style
function flossTree(x, base, s, C, m, detail, r0) {
  let t = '';
  const th = 58 * s, cy = base - th - 30 * s;
  if (detail) t += ell(x + 4 * s, base + 1, 34 * s, 5 * s, C.grassSh, ' opacity="0.8"');
  // trunk (a little curved sugar stick)
  const tr = `M${f(x - 6 * s)} ${f(base)}Q${f(x - 3 * s)} ${f(base - th * 0.6)} ${f(x - 4 * s)} ${f(base - th)}L${f(x + 4 * s)} ${f(base - th)}Q${f(x + 3 * s)} ${f(base - th * 0.6)} ${f(x + 7 * s)} ${f(base)}Z`;
  t += P(tr, C.trunk, detail ? OUT(C, 2) : '');
  if (detail) for (let i = 1; i < 5; i++) t += strokeP(`M${f(x - 5 * s)} ${f(base - th * i / 5 + 3 * s)}L${f(x + 5 * s)} ${f(base - th * i / 5 - 3 * s)}`, C.trunkSh, 2.4 * s);
  const B = [[-26, 8, 24], [26, 8, 24], [-14, -16, 27], [15, -18, 26], [0, -30, 22], [0, 6, 30]];
  const sc = B.map(([dx, dy, r]) => [x + dx * s, cy + dy * s, r * s]);
  if (detail) t += blobs(sc.map(([a, b, r]) => [a, b, r + 1.4]), C.ol);   // outline = slightly bigger blobs behind
  t += blobs(sc.map(([a, b, r]) => [a + 3 * s, b + 3 * s, r]), C.treeSh);
  t += blobs(sc.map(([a, b, r]) => [a - 1 * s, b - 1.5 * s, r * 0.9]), C.tree);
  t += ell(x - 12 * s, cy - 24 * s, 13 * s, 7 * s, C.treeLt, ` opacity="0.95" transform="rotate(-20 ${f(x - 12 * s)} ${f(cy - 24 * s)})"`);
  if (!detail) return t;
  if (m === 'spring') for (let i = 0; i < 8; i++) { const a = r0() * 6.28, rr = r0() * 30 * s, xx = x + Math.cos(a) * rr, yy = cy - 4 * s + Math.sin(a) * rr * 0.8; for (let k = 0; k < 5; k++) { const b = k * 1.2566; t += circ(xx + Math.cos(b) * 2.6 * s, yy + Math.sin(b) * 2.6 * s, 2.1 * s, '#FFFFFF', ' opacity="0.95"'); } t += circ(xx, yy, 1.3 * s, '#F0D28E'); }
  if (m === 'summer') for (let i = 0; i < 6; i++) { const a = r0() * 6.28, rr = 8 * s + r0() * 24 * s; t += circ(x + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.8, 3.4 * s, C.fruit) + circ(x + Math.cos(a) * rr - 1, cy + Math.sin(a) * rr * 0.8 - 1, 1.1 * s, '#FFFFFF'); }
  if (m === 'autumn') for (let i = 0; i < 5; i++) {   // little caramel apples hanging in the crown
    const a = 0.3 + i * 0.6 + r0() * 0.3, rr = 14 * s + r0() * 16 * s, ax = x + Math.cos(a * 2.2) * rr, ay = cy + 6 * s + Math.sin(a * 1.7) * rr * 0.6;
    t += circ(ax, ay, 5.2 * s, C.ol) + circ(ax, ay, 4.4 * s, C.fruit) + circ(ax - 1.4 * s, ay - 1.6 * s, 1.4 * s, '#F8E0C2') + strokeP(`M${f(ax)} ${f(ay - 4.4 * s)}l${f(1.2 * s)} ${f(-4 * s)}`, C.trunk, 1.4 * s);
  }
  if (m === 'winter') {
    t += P(`M${f(x - 40 * s)} ${f(cy - 6 * s)}C${f(x - 34 * s)} ${f(cy - 56 * s)} ${f(x + 34 * s)} ${f(cy - 58 * s)} ${f(x + 42 * s)} ${f(cy - 8 * s)}Q${f(x + 30 * s)} ${f(cy - 16 * s)} ${f(x + 20 * s)} ${f(cy - 10 * s)}Q${f(x + 8 * s)} ${f(cy - 22 * s)} ${f(x - 6 * s)} ${f(cy - 14 * s)}Q${f(x - 22 * s)} ${f(cy - 22 * s)} ${f(x - 40 * s)} ${f(cy - 6 * s)}Z`, C.snow);
    for (let i = 0; i < 4; i++) t += circ(x - 22 * s + i * 15 * s, cy + 12 * s + (i % 2) * 8 * s, 2.2 * s, C.fruit);
  }
  return t;
}
// gumdrop (a little sugared dome) — on chimneys and roof tops
const gumdrop = (x, base, r, col, C) => P(`M${f(x - r)} ${f(base)}C${f(x - r)} ${f(base - r * 1.5)} ${f(x + r)} ${f(base - r * 1.5)} ${f(x + r)} ${f(base)}Z`, col, OUT(C, 1.8)) + circ(x - r * 0.35, base - r * 0.7, r * 0.22, '#FFFFFF', ' opacity="0.8"');
// a scalloped white icing strip along y from x0 to x1 with a few long drips
function icingEdge(x0, x1, y, s, C, seed) {
  const r = rng(seed); let d = `M${f(x0)} ${f(y - 5 * s)}L${f(x1)} ${f(y - 5 * s)}L${f(x1)} ${f(y)}`;
  const n = Math.max(3, Math.round((x1 - x0) / (14 * s))), step = (x1 - x0) / n;
  for (let i = n - 1; i >= 0; i--) {
    const xa = x0 + (i + 1) * step, xb = x0 + i * step, long = r() < 0.35, dep = (long ? 11 : 5) * s;
    d += `C${f(xa)} ${f(y + dep)} ${f(xb)} ${f(y + dep)} ${f(xb)} ${f(y)}`;
  }
  return P(d + 'Z', C.icing, OUT(C, 1.8));
}
// cottage: wafer walls, cream-iced roof, round window, arched door; variants gable / bun / tall
function cottage(x, base, s, C, m, v, roofCol, roofSh, gumCol, seed) {
  const narrow = v === 'tall', w = (narrow ? 84 : 112) * s, wh = (narrow ? 104 : 70) * s, top = base - wh, L = x - w / 2, R = x + w / 2;
  let t = ell(x + 6 * s, base + 2, w * 0.62, 6 * s, C.grassSh, ' opacity="0.9"');
  // chimney with a gumdrop (behind the roof)
  if (v !== 'bun') { const cx = x + w * 0.24; t += rect(cx - 7 * s, top - 52 * s, 14 * s, 36 * s, C.wafer, 2 * s, OUT(C, 2)) + rect(cx - 9 * s, top - 56 * s, 18 * s, 6 * s, C.icing, 3 * s, OUT(C, 1.6)) + gumdrop(cx, top - 56 * s, 7 * s, gumCol, C); }
  // walls with a waffle pattern
  t += rect(L, top, w, wh, C.wafer, 4 * s, OUT(C));
  let grid = '';
  for (let gx = L + 10 * s; gx < R - 4 * s; gx += 12 * s) grid += `M${f(gx)} ${f(top + 4 * s)}V${f(base - 3 * s)}`;
  for (let gy = top + 10 * s; gy < base - 4 * s; gy += 12 * s) grid += `M${f(L + 3 * s)} ${f(gy)}H${f(R - 3 * s)}`;
  t += strokeP(grid, C.waferLn, 1.3 * s, ' opacity="0.55"');
  t += rect(R - 16 * s, top + 2 * s, 14 * s, wh - 4 * s, C.waferSh, 3 * s, ' opacity="0.55"');
  // roof
  if (v === 'bun') {
    const rx = w / 2 + 12 * s, rh = 58 * s;
    t += P(`M${f(x - rx)} ${f(top + 6 * s)}C${f(x - rx)} ${f(top - rh * 1.25)} ${f(x + rx)} ${f(top - rh * 1.25)} ${f(x + rx)} ${f(top + 6 * s)}Z`, roofCol, OUT(C));
    t += P(`M${f(x + rx * 0.2)} ${f(top + 6 * s)}C${f(x + rx * 0.6)} ${f(top - rh * 0.6)} ${f(x + rx * 0.5)} ${f(top - rh * 0.85)} ${f(x + rx * 0.25)} ${f(top - rh * 0.92)}C${f(x + rx)} ${f(top - rh * 0.9)} ${f(x + rx)} ${f(top - rh * 0.3)} ${f(x + rx)} ${f(top + 6 * s)}Z`, roofSh, ' opacity="0.8"');
    const sr = rng(seed + 3); for (let i = 0; i < 9; i++) { const a = Math.PI * (0.12 + 0.76 * sr()), rr = 0.35 + 0.5 * sr(), px = x - Math.cos(a) * rx * rr, py = top - Math.sin(a) * rh * 0.9 * rr; t += rect(px - 3 * s, py - 1.2 * s, 6 * s, 2.4 * s, [C.icing, C.mint, C.butter, C.lilac][i % 4], 1.2 * s, ` transform="rotate(${f(sr() * 180)} ${f(px)} ${f(py)})"`); }
    t += ell(x - rx * 0.4, top - rh * 0.62, 14 * s, 6 * s, '#FFFFFF', ` opacity="0.45" transform="rotate(-25 ${f(x - rx * 0.4)} ${f(top - rh * 0.62)})"`);
    t += gumdrop(x, top - rh * 0.93, 9 * s, gumCol, C);
    if (m === 'winter') t += P(`M${f(x - rx * 0.78)} ${f(top - rh * 0.5)}C${f(x - rx * 0.6)} ${f(top - rh * 1.02)} ${f(x + rx * 0.6)} ${f(top - rh * 1.02)} ${f(x + rx * 0.78)} ${f(top - rh * 0.5)}Q${f(x + rx * 0.4)} ${f(top - rh * 0.62)} ${f(x + rx * 0.1)} ${f(top - rh * 0.55)}Q${f(x - rx * 0.3)} ${f(top - rh * 0.66)} ${f(x - rx * 0.78)} ${f(top - rh * 0.5)}Z`, C.snow, OUT(C, 1.6));
    t += icingEdge(x - rx - 2 * s, x + rx + 2 * s, top + 8 * s, s, C, seed);
  } else {
    const ov = 14 * s, rh = (narrow ? 72 : 60) * s, pk = top - rh;
    t += P(`M${f(L - ov)} ${f(top + 6 * s)}L${f(x - 8 * s)} ${f(pk + 4 * s)}Q${f(x)} ${f(pk - 3 * s)} ${f(x + 8 * s)} ${f(pk + 4 * s)}L${f(R + ov)} ${f(top + 6 * s)}Z`, roofCol, OUT(C));
    t += P(`M${f(x + 4 * s)} ${f(pk + 6 * s)}L${f(R + ov)} ${f(top + 6 * s)}L${f(x + 14 * s)} ${f(top + 6 * s)}Z`, roofSh, ' opacity="0.7"');
    // icing piped along both roof edges
    t += strokeP(`M${f(L - ov + 3 * s)} ${f(top + 3 * s)}L${f(x - 6 * s)} ${f(pk + 5 * s)}Q${f(x)} ${f(pk)} ${f(x + 6 * s)} ${f(pk + 5 * s)}L${f(R + ov - 3 * s)} ${f(top + 3 * s)}`, C.ol, 9 * s);
    t += strokeP(`M${f(L - ov + 3 * s)} ${f(top + 3 * s)}L${f(x - 6 * s)} ${f(pk + 5 * s)}Q${f(x)} ${f(pk)} ${f(x + 6 * s)} ${f(pk + 5 * s)}L${f(R + ov - 3 * s)} ${f(top + 3 * s)}`, C.icing, 6.4 * s);
    for (let i = 1; i < 4; i++) { const u = i / 4; t += circ(x - (x - L + ov) * u * 0.9, pk + rh * u * 0.95 + 10 * s, 3 * s, [C.mint, C.butter, C.lilac][i - 1]) + circ(x + (R + ov - x) * u * 0.9, pk + rh * u * 0.95 + 10 * s, 3 * s, [C.butter, C.lilac, C.mint][i - 1]); }
    if (m === 'winter') t += P(`M${f(x - 30 * s)} ${f(pk + 26 * s)}L${f(x - 6 * s)} ${f(pk + 2 * s)}Q${f(x)} ${f(pk - 5 * s)} ${f(x + 6 * s)} ${f(pk + 2 * s)}L${f(x + 30 * s)} ${f(pk + 26 * s)}Q${f(x + 14 * s)} ${f(pk + 20 * s)} ${f(x)} ${f(pk + 26 * s)}Q${f(x - 14 * s)} ${f(pk + 20 * s)} ${f(x - 30 * s)} ${f(pk + 26 * s)}Z`, C.snow, OUT(C, 1.6));
    t += icingEdge(L - ov, R + ov, top + 8 * s, s, C, seed);
    if (narrow) t += circ(x, pk + rh * 0.55, 9 * s, C.ol) + circ(x, pk + rh * 0.55, 7.6 * s, C.window) + strokeP(`M${f(x - 7 * s)} ${f(pk + rh * 0.55)}H${f(x + 7 * s)}`, C.icing, 1.6 * s);
  }
  // round window with an icing frame + a cross
  const wx = x - w * 0.22, wy = top + wh * (narrow ? 0.3 : 0.42), wr = 11 * s;
  t += circ(wx, wy, wr + 3.5 * s, C.icing, OUT(C, 2)) + circ(wx, wy, wr, C.window) + P(`M${f(wx)} ${f(wy - wr)}A${f(wr)} ${f(wr)} 0 0 1 ${f(wx + wr)} ${f(wy)}H${f(wx)}Z`, C.windowSh) + strokeP(`M${f(wx - wr)} ${f(wy)}H${f(wx + wr)}M${f(wx)} ${f(wy - wr)}V${f(wy + wr)}`, C.icing, 2.6 * s);
  if (narrow) { const wy2 = top + wh * 0.62; t += rect(wx - 10 * s, wy2 - 11 * s, 20 * s, 22 * s, C.icing, 4 * s, OUT(C, 2)) + rect(wx - 7 * s, wy2 - 8 * s, 14 * s, 16 * s, C.window, 3 * s) + strokeP(`M${f(wx)} ${f(wy2 - 8 * s)}V${f(wy2 + 8 * s)}`, C.icing, 2.2 * s); }
  // flower box / snow under the window
  if (!narrow) {
    t += rect(wx - 14 * s, wy + wr + 5 * s, 28 * s, 6 * s, C.waferSh, 2 * s, OUT(C, 1.6));
    if (m === 'spring' || m === 'summer') for (let i = 0; i < 4; i++) t += circ(wx - 10 * s + i * 6.7 * s, wy + wr + 3 * s, 3 * s, i % 2 ? C.rose : C.icing);
    if (m === 'winter') t += ell(wx, wy + wr + 4.5 * s, 15 * s, 3.2 * s, C.snow);
  }
  // arched door with a peppermint knob
  const dx = x + w * (narrow ? 0.12 : 0.2), dw = 26 * s, dh = 42 * s;
  t += P(`M${f(dx - dw / 2)} ${f(base)}V${f(base - dh + dw / 2)}A${f(dw / 2)} ${f(dw / 2)} 0 0 1 ${f(dx + dw / 2)} ${f(base - dh + dw / 2)}V${f(base)}Z`, C.door, OUT(C));
  t += P(`M${f(dx + 2 * s)} ${f(base)}V${f(base - dh + dw / 2 + 2 * s)}A${f(dw / 2 - 3 * s)} ${f(dw / 2 - 3 * s)} 0 0 1 ${f(dx + dw / 2 - 3 * s)} ${f(base - dh + dw / 2 + 4 * s)}V${f(base)}Z`, C.doorSh, ' opacity="0.6"');
  t += circ(dx - dw * 0.24, base - dh * 0.42, 2.8 * s, C.icing) + circ(dx - dw * 0.24, base - dh * 0.42, 1.2 * s, C.stripe);
  if (m === 'autumn') t += circ(dx, base - dh + 6 * s, 5 * s, C.trunk, ' opacity="0.9"');   // a little toffee wreath dot
  if (m === 'winter') for (let i = 0; i < 6; i++) { const ix = L - 8 * s + i * (w + 16 * s) / 5, ih = (5 + (i * 7) % 6) * s; t += P(`M${f(ix - 2.4 * s)} ${f(top + 12 * s)}L${f(ix)} ${f(top + 12 * s + ih)}L${f(ix + 2.4 * s)} ${f(top + 12 * s)}Z`, '#FFFFFF', ' opacity="0.95"'); }
  return t;
}
// ice-cream stand: striped awning on two candy-cane posts, a wafer counter with three tubs, a big cone sign on top
function iceStand(x, base, s, C, m) {
  const w = 104 * s, L = x - w / 2, R = x + w / 2, ch = 50 * s, aw = base - ch - 44 * s;   // awning bottom
  let t = ell(x + 6 * s, base + 2, w * 0.66, 6 * s, C.grassSh, ' opacity="0.9"');
  // posts
  for (const px of [L + 6 * s, R - 6 * s]) { t += strokeP(`M${f(px)} ${f(base - ch)}V${f(aw - 4 * s)}`, C.ol, 7 * s) + strokeP(`M${f(px)} ${f(base - ch)}V${f(aw - 4 * s)}`, C.cane, 4.6 * s) + dashP(`M${f(px)} ${f(base - ch)}V${f(aw - 4 * s)}`, C.stripe, 4.6 * s, 4 * s, 5 * s); }
  // the big cone sign (behind the awning top)
  const sx = x, sy = aw - 40 * s;
  t += P(`M${f(sx - 15 * s)} ${f(sy)}L${f(sx)} ${f(sy + 34 * s)}L${f(sx + 15 * s)} ${f(sy)}Z`, C.cone, OUT(C, 2));
  t += strokeP(`M${f(sx - 9 * s)} ${f(sy + 2 * s)}L${f(sx + 4 * s)} ${f(sy + 22 * s)}M${f(sx + 9 * s)} ${f(sy + 2 * s)}L${f(sx - 4 * s)} ${f(sy + 22 * s)}`, C.coneLn, 1.4 * s);
  t += circ(sx - 6 * s, sy - 6 * s, 12 * s, C.ol) + circ(sx - 6 * s, sy - 6 * s, 10.6 * s, C.mint) + circ(sx + 7 * s, sy - 4 * s, 11 * s, C.ol) + circ(sx + 7 * s, sy - 4 * s, 9.6 * s, C.rose);
  t += circ(sx, sy - 17 * s, 10 * s, C.ol) + circ(sx, sy - 17 * s, 8.8 * s, C.butter) + circ(sx - 3 * s, sy - 20 * s, 2.6 * s, '#FFFFFF', ' opacity="0.8"');
  t += circ(sx + 2 * s, sy - 27 * s, 3.6 * s, C.ol) + circ(sx + 2 * s, sy - 27 * s, 2.8 * s, C.stripe);
  if (m === 'winter') t += P(`M${f(sx - 9 * s)} ${f(sy - 22 * s)}Q${f(sx)} ${f(sy - 32 * s)} ${f(sx + 9 * s)} ${f(sy - 22 * s)}Q${f(sx)} ${f(sy - 18 * s)} ${f(sx - 9 * s)} ${f(sy - 22 * s)}Z`, C.snow);
  // awning: striped box with a scalloped hem
  const at = aw - 18 * s, n = 7, sw = (w + 16 * s) / n, a0 = L - 8 * s;
  let hem = `M${f(a0)} ${f(at)}H${f(a0 + n * sw)}V${f(aw)}`;
  for (let i = n - 1; i >= 0; i--) hem += `Q${f(a0 + (i + 0.5) * sw)} ${f(aw + 12 * s)} ${f(a0 + i * sw)} ${f(aw)}`;
  t += `<clipPath id="awn"><path d="${hem}Z"/></clipPath>`;
  t += P(hem + 'Z', C.icing, OUT(C));
  t += '<g clip-path="url(#awn)">';
  for (let i = 0; i < n; i += 2) t += rect(a0 + i * sw, at, sw, 30 * s, C.mint);
  t += rect(a0, at, n * sw, 4 * s, '#FFFFFF', 0, ' opacity="0.5"') + '</g>';
  t += P(hem + 'Z', 'none', OUT(C));
  if (m === 'winter') t += rect(a0 - 2 * s, at - 5 * s, n * sw + 4 * s, 8 * s, C.snow, 4 * s, OUT(C, 1.4));
  // counter
  t += rect(L, base - ch, w, ch, C.wafer, 4 * s, OUT(C));
  let grid = ''; for (let gx = L + 9 * s; gx < R - 3 * s; gx += 11 * s) grid += `M${f(gx)} ${f(base - ch + 12 * s)}V${f(base - 3 * s)}`;
  t += strokeP(grid, C.waferLn, 1.3 * s, ' opacity="0.6"');
  t += rect(L - 5 * s, base - ch - 2 * s, w + 10 * s, 10 * s, C.icing, 4 * s, OUT(C, 2));
  // tubs of ice cream on the counter
  [[-30, C.rose], [0, C.butter], [30, C.mint]].forEach(([dx, col]) => { const tx = x + dx * s, ty = base - ch - 2 * s; t += P(`M${f(tx - 11 * s)} ${f(ty)}C${f(tx - 12 * s)} ${f(ty - 14 * s)} ${f(tx + 12 * s)} ${f(ty - 14 * s)} ${f(tx + 11 * s)} ${f(ty)}Z`, col, OUT(C, 1.8)) + circ(tx - 3 * s, ty - 7 * s, 2 * s, '#FFFFFF', ' opacity="0.8"'); });
  // front: a round cone badge picture
  t += circ(x, base - ch * 0.45, 12 * s, C.icing, OUT(C, 1.8)) + P(`M${f(x - 5 * s)} ${f(base - ch * 0.45 - 1 * s)}L${f(x)} ${f(base - ch * 0.45 + 8 * s)}L${f(x + 5 * s)} ${f(base - ch * 0.45 - 1 * s)}Z`, C.cone) + circ(x, base - ch * 0.45 - 3 * s, 5 * s, C.rose);
  return t;
}
// a summer parasol with a little round table
function parasol(x, base, s, C, a, b) {
  const top = base - 74 * s;
  let t = ell(x, base + 1, 24 * s, 4 * s, C.grassSh, ' opacity="0.9"');
  t += strokeP(`M${f(x)} ${f(base)}V${f(top)}`, C.ol, 4.4 * s) + strokeP(`M${f(x)} ${f(base)}V${f(top)}`, C.cane, 2.6 * s);
  t += rect(x - 16 * s, base - 26 * s, 32 * s, 5 * s, C.icing, 2.5 * s, OUT(C, 1.6)) + strokeP(`M${f(x - 10 * s)} ${f(base - 22 * s)}L${f(x - 13 * s)} ${f(base)}M${f(x + 10 * s)} ${f(base - 22 * s)}L${f(x + 13 * s)} ${f(base)}`, C.ol, 2 * s);
  const R = 40 * s, n = 6;
  let d = `M${f(x - R)} ${f(top + 16 * s)}C${f(x - R)} ${f(top - 14 * s)} ${f(x + R)} ${f(top - 14 * s)} ${f(x + R)} ${f(top + 16 * s)}`;
  for (let i = n - 1; i >= 0; i--) d += `Q${f(x - R + (i + 0.5) * 2 * R / n)} ${f(top + 23 * s)} ${f(x - R + i * 2 * R / n)} ${f(top + 16 * s)}`;
  t += P(d + 'Z', a, OUT(C));
  for (let i = 1; i < n; i += 2) { const x0 = x - R + i * 2 * R / n, x1 = x0 + 2 * R / n; t += P(`M${f(x)} ${f(top - 7 * s)}L${f(x0)} ${f(top + 16 * s)}Q${f((x0 + x1) / 2)} ${f(top + 23 * s)} ${f(x1)} ${f(top + 16 * s)}Z`, b); }
  t += P(d + 'Z', 'none', OUT(C)) + circ(x, top - 7 * s, 3.4 * s, C.icing, OUT(C, 1.4));
  return t;
}
// lollipop street lamp: peppermint pole + a round swirl lollipop "lamp" with a soft glow
function lamp(x, base, s, C, m) {
  const top = base - 96 * s, r = 15 * s;
  let t = ell(x, base + 1, 12 * s, 3 * s, C.grassSh, ' opacity="0.9"');
  t += strokeP(`M${f(x)} ${f(base)}V${f(top + r)}`, C.ol, 7 * s) + strokeP(`M${f(x)} ${f(base)}V${f(top + r)}`, C.cane, 4.8 * s) + dashP(`M${f(x)} ${f(base)}V${f(top + r)}`, C.stripe2, 4.8 * s, 4 * s, 5 * s);
  t += rect(x - 7 * s, base - 6 * s, 14 * s, 6 * s, C.cane, 3 * s, OUT(C, 1.6));
  t += circ(x, top, r * 1.9, C.window, ' opacity="0.25"');
  t += circ(x, top, r, C.icing, OUT(C));
  // swirl
  let sp = ''; for (let i = 0; i <= 40; i++) { const a = i * 0.42, rr = r * 0.92 * i / 40; sp += (i ? 'L' : 'M') + f(x + Math.cos(a) * rr) + ' ' + f(top + Math.sin(a) * rr); }
  t += strokeP(sp, C.rose, 4.2 * s) + circ(x - r * 0.4, top - r * 0.45, r * 0.22, '#FFFFFF', ' opacity="0.9"');
  if (m === 'winter') t += P(`M${f(x - r * 0.9)} ${f(top - r * 0.4)}A${f(r)} ${f(r)} 0 0 1 ${f(x + r * 0.9)} ${f(top - r * 0.4)}Q${f(x)} ${f(top - r * 0.6)} ${f(x - r * 0.9)} ${f(top - r * 0.4)}Z`, C.snow);
  return t;
}
// one candy-cane picket (hook alternates direction)
function picket(x, base, h, s, C, dir) {
  const d = `M${f(x)} ${f(base)}V${f(base - h + 7 * s)}Q${f(x)} ${f(base - h)} ${f(x + dir * 6 * s)} ${f(base - h)}Q${f(x + dir * 12 * s)} ${f(base - h)} ${f(x + dir * 12 * s)} ${f(base - h + 6 * s)}`;
  return strokeP(d, C.ol, 7.6 * s) + strokeP(d, C.cane, 5.2 * s) + dashP(d, C.stripe, 5.2 * s, 3.6 * s, 4.4 * s);
}

// ---------------- FAR: distant ridge + gingerbread skyline + rolling hills with floss trees (0 0 1200 420) ----------------
const SKYLINE = [
  { x: 40, w: 46, h: 34, k: 'gable' }, { x: 92, w: 34, h: 50, k: 'tower' }, { x: 140, w: 52, h: 30, k: 'bun' },
  { x: 330, w: 44, h: 36, k: 'gable' }, { x: 372, w: 30, h: 58, k: 'tower' }, { x: 414, w: 48, h: 28, k: 'gable' },
  { x: 640, w: 50, h: 32, k: 'bun' }, { x: 690, w: 40, h: 44, k: 'gable' }, { x: 734, w: 28, h: 64, k: 'tower' }, { x: 776, w: 46, h: 30, k: 'gable' },
  { x: 990, w: 44, h: 36, k: 'gable' }, { x: 1036, w: 32, h: 52, k: 'tower' }, { x: 1082, w: 50, h: 30, k: 'bun' },
];
const FAR_HILLS = [{ x: 90, w: 300, h: 64 }, { x: 520, w: 360, h: 78 }, { x: 860, w: 260, h: 56 }, { x: 1140, w: 300, h: 70 }];
const FAR_TREES = [{ x: 30, s: 0.34 }, { x: 250, s: 0.3 }, { x: 470, s: 0.36 }, { x: 560, s: 0.3 }, { x: 930, s: 0.34 }, { x: 1130, s: 0.3 }];
function skyHouse(H, base, C, m, i) {
  const { x, w, h, k } = H, L = x - w / 2, top = base - h, roofs = [C.rose, C.mint, C.lilac, C.butter], rc = roofs[i % 4];
  let t = rect(L, top, w, h + 4, C.wafer);
  if (k === 'bun') t += P(`M${f(L - 4)} ${f(top + 2)}C${f(L - 4)} ${f(top - 30)} ${f(L + w + 4)} ${f(top - 30)} ${f(L + w + 4)} ${f(top + 2)}Z`, rc) + circ(x, top - 22, 4, C.gum);
  else if (k === 'tower') t += P(`M${f(L - 3)} ${f(top + 2)}L${f(x)} ${f(top - 26)}L${f(L + w + 3)} ${f(top + 2)}Z`, rc) + circ(x, top - 28, 3.4, C.gum2);
  else t += P(`M${f(L - 5)} ${f(top + 2)}L${f(x)} ${f(top - 22)}L${f(L + w + 5)} ${f(top + 2)}Z`, rc);
  t += rect(L - 4, top, w + 8, 3.4, C.icing, 1.7);   // icing eave
  if (m === 'winter') t += k === 'bun' ? ell(x, top - 16, w * 0.34, 5, C.snow) : P(`M${f(x - 9)} ${f(top - 13)}L${f(x)} ${f(top - (k === 'tower' ? 26 : 22))}L${f(x + 9)} ${f(top - 13)}Z`, C.snow);
  t += circ(x - w * 0.2, top + h * 0.42, 3.4, C.window) + rect(x + w * 0.08, top + h * 0.5, 7, h * 0.5, C.door, 3.5);
  if (k === 'tower') t += circ(x - w * 0.2, top + h * 0.2, 3, C.window);
  return t;
}
function farHill(D, base, C) {
  const { x, w, h } = D;
  let t = P(`M${f(x - w / 2)} ${f(base)}C${f(x - w * 0.34)} ${f(base - h)} ${f(x - w * 0.16)} ${f(base - h)} ${f(x)} ${f(base - h)}C${f(x + w * 0.16)} ${f(base - h)} ${f(x + w * 0.34)} ${f(base - h)} ${f(x + w / 2)} ${f(base)}Z`, C.hill);
  t += P(`M${f(x + w * 0.1)} ${f(base)}C${f(x + w * 0.22)} ${f(base - h * 0.6)} ${f(x + w * 0.2)} ${f(base - h * 0.92)} ${f(x + w * 0.12)} ${f(base - h)}C${f(x + w * 0.34)} ${f(base - h * 0.96)} ${f(x + w * 0.4)} ${f(base - h * 0.6)} ${f(x + w / 2)} ${f(base)}Z`, C.hillSh, ' opacity="0.7"');
  t += strokeP(`M${f(x - w * 0.34)} ${f(base - h * 0.66)}C${f(x - w * 0.26)} ${f(base - h * 0.94)} ${f(x - w * 0.1)} ${f(base - h * 1.0)} ${f(x + w * 0.04)} ${f(base - h * 1.0)}`, '#FFFFFF', 3, ' opacity="0.45"');
  return t;
}
// whipped-cream mountains far away: soft rounded mounds with a dripping icing cap (they give the tall portrait sky a horizon)
const MOUNTS = [{ x: 170, w: 560, h: 150 }, { x: 600, w: 420, h: 108 }, { x: 960, w: 600, h: 176 }];
function mount(D, base, C, m, seed) {
  const { x, w, h } = D, L = x - w / 2, R = x + w / 2, top = base - h;
  const d = `M${f(L)} ${f(base)}C${f(L + w * 0.18)} ${f(base - h * 0.5)} ${f(x - w * 0.2)} ${f(top)} ${f(x)} ${f(top)}C${f(x + w * 0.2)} ${f(top)} ${f(R - w * 0.18)} ${f(base - h * 0.5)} ${f(R)} ${f(base)}Z`;
  let t = P(d, C.hillSh);
  t += P(`M${f(x + w * 0.06)} ${f(top + 2)}C${f(x + w * 0.24)} ${f(top + h * 0.1)} ${f(R - w * 0.2)} ${f(base - h * 0.45)} ${f(R)} ${f(base)}L${f(x + w * 0.2)} ${f(base)}C${f(x + w * 0.22)} ${f(base - h * 0.5)} ${f(x + w * 0.16)} ${f(top + h * 0.3)} ${f(x + w * 0.06)} ${f(top + 2)}Z`, mix(C.hillSh, C.line, 0.12), ' opacity="0.5"');
  // icing cap: follows the top curve then drips
  const r = rng(seed), cw = w * 0.3, cy = top + h * 0.3;
  let cap = `M${f(x - cw)} ${f(cy)}C${f(x - cw * 0.6)} ${f(top + 2)} ${f(x - w * 0.08)} ${f(top - 1)} ${f(x)} ${f(top - 1)}C${f(x + w * 0.08)} ${f(top - 1)} ${f(x + cw * 0.6)} ${f(top + 2)} ${f(x + cw)} ${f(cy)}`;
  const n = 6; for (let i = n - 1; i >= 0; i--) { const xa = x - cw + i * 2 * cw / n, dep = (8 + r() * 16) * (h / 150); cap += `Q${f(xa + cw / n)} ${f(cy + dep)} ${f(xa)} ${f(cy)}`; }
  t += P(cap + 'Z', m === 'winter' ? '#FFFFFF' : C.icing, ' opacity="0.95"');
  t += ell(x - w * 0.08, top + h * 0.12, w * 0.07, h * 0.04, '#FFFFFF', ' opacity="0.9"');
  return t;
}
function far(m) {
  const CM = pal('farM', m), C0 = pal('far0', m), C1 = pal('far1', m), C2 = pal('far2', m), C3 = pal('far3', m);
  let o = '';
  // 0. whipped-cream mountains on the horizon
  MOUNTS.forEach((D, i) => { o += wrap(D.x, D.w / 2 + 2, X => mount(Object.assign({}, D, { x: X }), 290, CM, m, 70 + i)); });
  // 1. a soft distant ridge with the gingerbread skyline on it
  const h0 = wave([[9, 2, 0.4], [6, 3, 2.1], [3, 7, 1.1]]), ridge = x => 262 + h0(x);
  SKYLINE.forEach((H, i) => { o += wrap(H.x, H.w / 2 + 6, X => skyHouse(Object.assign({}, H, { x: X }), ridge(H.x) + 8, C0, m, i)); });
  o += P(bandD(ridge, 420), C0.hillSh);
  o += strokeP(edgeLine(ridge, 1.5), '#FFFFFF', 2.5, ' opacity="0.35"');
  // 2. rolling hills
  for (const D of FAR_HILLS) o += wrap(D.x, D.w / 2 + 4, X => farHill(Object.assign({}, D, { x: X }), 310, C1));
  // 3. tiny floss trees on the hills / plain
  const r = rng(11);
  for (const T of FAR_TREES) o += wrap(T.x, 60 * T.s, X => flossTree(X, 300 + (T.s > 0.33 ? -2 : 4), T.s, C2, m, false, r));
  // 4. the plain (opaque from y 300) with a light rim
  const h1 = wave([[5, 2, 0.7], [3, 5, 2.4], [1.5, 9, 1.0]]);
  o += P(bandD(x => 292 + h1(x), 420), C2.grass);
  o += strokeP(edgeLine(x => 292 + h1(x), 1.5), C2.grassLt, 3, ' opacity="0.8"');
  // 5. faint stripes of a candy field (rows of tiny gumdrop bushes)
  const rr = rng(13);
  for (let i = 0; i < 24; i++) { const x = 25 + i * 50 + rr() * 20, y = 312 + rr() * 26; o += wrap(x, 8, X => ell(X, y, 7, 4, i % 2 ? C2.grassSh : C2.tree, ' opacity="0.8"')); }
  // 6. front band (y ≈ 352), a step closer
  const h2 = wave([[6, 2, 2.0], [4, 5, 0.3], [2, 11, 1.4]]);
  o += P(bandD(x => 352 + h2(x), 420), C3.grassSh);
  o += strokeP(edgeLine(x => 352 + h2(x), 1.5), C3.grassLt, 3, ' opacity="0.7"');
  return svg(W, 420, o);
}

// ---------------- MID: cottages, ice-cream stand, floss trees, lollipop lamps, candy-cane fence (0 0 1200 360) ----------------
const COTTAGES = [
  { x: 150, s: 1, v: 'gable', roof: 'rose', gum: 'gum2', seed: 1 },
  { x: 470, s: 0.92, v: 'bun', roof: 'mint', gum: 'gum', seed: 2 },
  { x: 885, s: 1.04, v: 'tall', roof: 'lilac', gum: 'gum', seed: 3 },
  { x: 1080, s: 0.9, v: 'gable', roof: 'butter', gum: 'gum2', seed: 4 },
];
const STAND = { x: 690, s: 1 };
const MID_TREES = [{ x: 30, s: 0.95 }, { x: 310, s: 0.85 }, { x: 585, s: 0.8 }, { x: 990, s: 0.9 }];
const LAMPS = [{ x: 248, s: 1 }, { x: 818, s: 0.95 }, { x: 1170, s: 1 }];
const MID_OPAQUE = 232;
function mid(m) {
  const C0 = pal('mid0', m), C1 = pal('mid1', m), C2 = pal('mid2', m);
  let o = '';
  // back lawn (opaque from y 232)
  const hb = wave([[5, 2, 1.1], [3, 3, 0.2], [2, 7, 2.6]]), back = x => 220 + hb(x);
  o += P(bandD(back, 360), C0.grassSh);
  o += strokeP(edgeLine(back, 1.5), C0.grassLt, 3, ' opacity="0.7"');
  const r = rng(5);
  for (const T of MID_TREES) if (T.s < 0.9 && !(m === 'summer' && T.x === 585)) o +=   // summer: the parasols stand there
    wrap(T.x, 60 * T.s, X => flossTree(X, 236, T.s * 0.85, C0, m, true, r));
  // cottages + stand on the street line (base y 250)
  for (const H of COTTAGES) o += wrap(H.x, 90 * H.s, X => cottage(X, 252, H.s, C1, m, H.v, C1[H.roof], C1[H.roof + 'Sh'], C1[H.gum], H.seed));
  if (m === 'summer') o += parasol(STAND.x - 92, 256, 0.9, C1, C1.icing, C1.rose) + parasol(STAND.x + 78, 258, 0.85, C1, C1.icing, C1.mint);
  o += iceStand(STAND.x, 254, STAND.s, C1, m);
  for (const T of MID_TREES) if (T.s >= 0.9) o += wrap(T.x, 60 * T.s, X => flossTree(X, 262, T.s, C1, m, true, r));
  for (const Lp of LAMPS) o += wrap(Lp.x, 20, X => lamp(X, 268, Lp.s, C1, m));
  // front verge (y ≈ 266) where the fence stands
  const hf = wave([[3, 2, 2.4], [2, 4, 0.9], [1, 9, 0.2]]), front = x => 268 + hf(x);
  o += P(bandD(front, 360), C2.grass);
  o += strokeP(edgeLine(front, 1.5), C2.grassLt, 3, ' opacity="0.9"');
  // candy-cane picket fence with gaps at the doors and the stand
  const gaps = [[150 + 10, 196], [470 + 2, 504], [670, 712], [885 - 4, 928], [1080 + 8, 1112]];
  const fb = 306;
  let rails = '';
  const segs = []; let s0 = -20;
  for (const [a, b] of gaps) { segs.push([s0, a - 12]); s0 = b + 12; } segs.push([s0, W + 20]);
  for (const [a, b] of segs) { rails += `M${f(a)} ${f(fb - 18)}H${f(b)}`; }
  o += strokeP(rails, C2.ol, 6.6) + strokeP(rails, C2.cane, 4.2);
  for (const [a, b] of segs) for (let x = Math.ceil(a / 20) * 20; x <= b; x += 20) if (x > -10 && x < W + 10) o += picket(x - 6, fb, 34, 1, C2, 1);
  // the end segments run past both edges: identical pickets at x and x ± W → seamless
  // verge details
  const rd = rng(23);
  for (let i = 0; i < 20; i++) {
    const x = 20 + i * 60 + rd() * 20, y = fb + 8 + rd() * 30;
    if (m === 'spring') o += wrap(x, 6, X => { let s = ''; for (let k = 0; k < 5; k++) { const a = k * 1.2566 - 1.57; s += circ(X + Math.cos(a) * 3, y + Math.sin(a) * 3, 2.4, i % 3 ? '#FFFFFF' : C2.tree); } return s + circ(X, y, 1.5, '#F0D28E'); });
    else if (m === 'summer') o += wrap(x, 6, X => strokeP(`M${f(X - 5)} ${f(y)}q2 -7 5 -8M${f(X)} ${f(y)}q0 -8 1 -10M${f(X + 5)} ${f(y)}q-1 -6 -4 -8`, C2.grassSh, 1.8));
    else if (m === 'autumn') o += wrap(x, 6, X => P('M0 -5C4 -3 4 3 0 5C-4 3 -4 -3 0 -5Z', i % 2 ? C2.tree : C2.treeSh, ` transform="translate(${f(X)} ${f(y)}) rotate(${f(rd() * 180)})"`));
    else o += wrap(x, 6, X => ell(X, y, 7, 2.6, '#FFFFFF', ' opacity="0.9"'));
  }
  if (m === 'winter') { // snow along the fence rails and a soft snow verge
    for (const [a, b] of segs) o += strokeP(`M${f(a)} ${f(fb - 21)}H${f(b)}`, '#FFFFFF', 3.4, ' opacity="0.95"');
    const rs = rng(9);
    for (let x = 20; x < W; x += 70) { const xx = x + rs() * 20, rr = 16 + rs() * 10; o += wrap(xx, rr, X => ell(X + 2, front(xx) + 3, rr, rr * 0.4, C2.snowSh) + ell(X, front(xx) + 1, rr, rr * 0.38, '#FFFFFF')); }
  }
  return svg(W, 360, o);
}

// ---------------- GROUND: icing kerb + cobbled street of pastel cookie stones (0 0 1200 260) ----------------
const ROWS = [[58, 30, 20], [90, 34, 16], [126, 38, 15], [166, 42, 12], [210, 48, 10]];   // [top y, height, stones per 1200]
function ground(m) {
  const C = pal('ground', m), winter = m === 'winter';
  let o = '', defs = '';
  const top = wave([[2.2, 1, 0.3], [1.1, 4, 2.0], [0.7, 9, 1.1]]), te = x => 40 + top(x);
  defs += lg('mort', 0, 0, 0, 1, [[0, C.mortar], [1, C.mortarDk]]);
  defs += lg('fade', 0, 0, 0, 1, [[0, C.mortarDk, 0], [1, C.mortarDk, 1]]);
  o += P(bandD(te, 260), 'url(#mort)');
  // cookie cobbles (integer count per row → seamless; alternate rows offset by half a stone)
  const r = rng(31);
  ROWS.forEach(([y0, h, n], ri) => {
    const sw = W / n, off = ri % 2 ? sw / 2 : 0;
    for (let i = 0; i < n; i++) {
      const cx = off + (i + 0.5) * sw + (r() - 0.5) * 4, cy = y0 + h / 2 + (r() - 0.5) * 3, rx = sw / 2 - 3.5 - r() * 2, ry = h / 2 - 3 - r() * 1.5;
      const col = C.stones[(i * 3 + ri * 2 + (i % 3 === 0 ? 1 : 0)) % 4], dk = mix(col, C.mortarDk, 0.55), lt = mix(col, '#FFFFFF', 0.5);
      const dots = [[-0.4, -0.1], [0.15, 0.2], [0.35, -0.25]].map(([a, b]) => [a * rx * (0.8 + r() * 0.3), b * ry * 1.6]);
      o += wrap(cx, rx + 2, X => {
        let s = `<rect x="${f(X - rx)}" y="${f(cy - ry + 2)}" width="${f(2 * rx)}" height="${f(2 * ry)}" rx="${f(Math.min(rx, ry) * 0.85)}" fill="${dk}"/>`;
        s += `<rect x="${f(X - rx)}" y="${f(cy - ry)}" width="${f(2 * rx)}" height="${f(2 * ry)}" rx="${f(Math.min(rx, ry) * 0.85)}" fill="${col}" stroke="${mix(dk, C.ol, 0.25)}" stroke-width="1.4"/>`;
        s += ell(X - rx * 0.3, cy - ry * 0.45, rx * 0.42, ry * 0.22, lt, ' opacity="0.8"');
        for (const [dx, dy] of dots) s += circ(X + dx, cy + dy, 1.6 + h / 40, dk, ' opacity="0.75"');
        return s;
      });
    }
  });
  // icing kerb along the top edge: a cream band with a scalloped lower drip line
  const kerbD = () => {
    let d = `M0 ${f(te(0))}`; for (let x = 6; x <= W; x += 6) d += `L${x} ${f(te(x))}`;
    const n = 60, step = W / n; d += `L${W} ${f(te(W) + 12)}`;
    for (let i = n - 1; i >= 0; i--) { const xa = i * step, dep = (i % 5 === 2 ? 12 : i % 3 === 0 ? 7 : 5); d += `Q${f(xa + step / 2)} ${f(te(xa + step / 2) + 12 + dep)} ${f(xa)} ${f(te(xa) + 12)}`; }
    return d + 'Z';
  };
  o += P(kerbD(), C.kerbSh, ' transform="translate(0 2.5)"');
  o += P(kerbD(), C.kerb);
  o += strokeP(edgeLine(te, 2.5), '#FFFFFF', 2.5, ' opacity="0.9"');
  for (let i = 0; i < 40; i++) { const x = 15 + i * 30; o += circ(x, te(x) + 7, 1.6, [C.stones[0], C.stones[1], C.stones[2], C.stones[3]][i % 4] === C.kerb ? C.kerbSh : mix(C.stones[i % 4], C.mortarDk, 0.25), ' opacity="0.9"'); }
  // season details
  const rd = rng(17);
  if (m === 'spring' || m === 'summer') {   // grass tufts peeking over the kerb
    for (let i = 0; i < 22; i++) { const x = 20 + i * 55 + rd() * 20, y = te(x) + 2, s = 0.8 + rd() * 0.5; o += wrap(x, 12, X => P(`M${f(X - 9 * s)} ${f(y)}Q${f(X - 8 * s)} ${f(y - 8 * s)} ${f(X - 11 * s)} ${f(y - 13 * s)}Q${f(X - 3 * s)} ${f(y - 8 * s)} ${f(X - 2 * s)} ${f(y - 2 * s)}Q${f(X)} ${f(y - 12 * s)} ${f(X + 2 * s)} ${f(y - 16 * s)}Q${f(X + 4 * s)} ${f(y - 8 * s)} ${f(X + 4 * s)} ${f(y - 2 * s)}Q${f(X + 7 * s)} ${f(y - 9 * s)} ${f(X + 12 * s)} ${f(y - 11 * s)}Q${f(X + 9 * s)} ${f(y - 5 * s)} ${f(X + 9 * s)} ${f(y)}Z`, i % 2 ? C.grass : C.grassSh)); }
  }
  if (m === 'spring') for (let i = 0; i < 18; i++) { const x = 30 + i * 66 + rd() * 30, y = 70 + rd() * 150, rot = rd() * 360; o += wrap(x, 8, X => P('M0 6C-5 3 -5 -3 -2 -6Q0 -4 0 -4Q0 -4 2 -6C5 -3 5 3 0 6Z', i % 3 ? '#F8D3DF' : '#FFFFFF', ` transform="translate(${f(X)} ${f(y)}) rotate(${f(rot)})"`)); }
  if (m === 'summer') for (let i = 0; i < 16; i++) { const x = 40 + i * 74 + rd() * 30, y = 70 + rd() * 150; o += wrap(x, 8, X => `<path d="M${f(X)} ${f(y - 5)}l1.3 3.7l3.7 1.3l-3.7 1.3l-1.3 3.7l-1.3 -3.7l-3.7 -1.3l3.7 -1.3z" fill="#FFFDF2" opacity="0.95"/>`); }
  if (m === 'autumn') for (let i = 0; i < 26; i++) { const x = 20 + i * 46 + rd() * 26, y = (i % 4 === 0 ? te(20 + i * 46) + 6 : 66 + rd() * 160), rot = (rd() - 0.5) * 160; const col = ['#E3A66E', '#EDBF8C', '#D59660'][i % 3]; o += wrap(x, 8, X => P('M0 -7C5 -4 5 4 0 7C-5 4 -5 -4 0 -7Z', col, ` transform="translate(${f(X)} ${f(y)}) rotate(${f(rot)})"`) + strokeP('M0 -5L0 5', mix(col, '#8A5A40', 0.35), 1, ` transform="translate(${f(X)} ${f(y)}) rotate(${f(rot)})"`)); }
  if (winter) {   // snow lumps on the kerb + little snow drifts in the cobble joints
    const rs = rng(9);
    for (let x = 30; x < W; x += 80) { const xx = x + rs() * 30, rr = 16 + rs() * 12; o += wrap(xx, rr, X => ell(X + 3, te(xx) + 3, rr, rr * 0.46, C.kerbSh) + ell(X, te(xx), rr, rr * 0.44, '#FFFFFF')); }
    for (let i = 0; i < 22; i++) { const x = 30 + i * 54 + rs() * 20, y = 80 + rs() * 140; o += wrap(x, 14, X => ell(X, y, 12, 3.4, '#FFFFFF', ' opacity="0.85"')); }
  }
  // fade the street into the floor fill colour at the bottom (render.js fills below svg y 260 with GROUND_FILL)
  o += rect(0, 222, W, 38, 'url(#fade)');
  return svg(W, 260, o, defs);
}
const GROUND_FILL = Object.fromEntries(MOODS.map(m => [m, pal('ground', m).mortarDk]));

// ---------------- sky props ----------------
// a friendly day sun: soft glow, rounded rays, closed happy eyes and rosy cheeks (pale butter, never answer yellow)
function sun() {
  const defs = rg('sg', [[0, '#FFF9E2', 0.9], [0.5, '#FFF1C2', 0.4], [1, '#FFF1C2', 0]]);
  let o = circ(100, 100, 98, 'url(#sg)');
  for (let i = 0; i < 12; i++) o += `<rect x="94" y="12" width="12" height="${i % 2 ? 18 : 25}" rx="6" fill="#FCE7A6" opacity="0.95" transform="rotate(${i * 30 + 15} 100 100)"/>`;
  o += circ(100, 100, 56, '#E8C27A') + circ(100, 100, 52, '#FBE29C');
  o += `<path d="M147 112a51 51 0 0 1-79 27a55 55 0 0 0 79-27Z" fill="#F2D186"/>`;
  o += ell(80, 76, 14, 8, '#FFF6D8', ' transform="rotate(-35 80 76)"');
  o += strokeP('M80 98q6 -6 12 0', '#A87F4A', 3.4) + strokeP('M108 98q6 -6 12 0', '#A87F4A', 3.4);
  o += strokeP('M90 114q10 9 20 0', '#A87F4A', 3.4);
  o += ell(76, 112, 7, 4.5, '#F4B4A0', ' opacity="0.75"') + ell(124, 112, 7, 4.5, '#F4B4A0', ' opacity="0.75"');
  return svg(200, 200, o, defs);
}
// a pale daytime crescent moon (soft, reads on a light sky)
function moon() {
  let defs = rg('mg', [[0, '#FFFFFF', 0.45], [0.55, '#FFFFFF', 0.15], [1, '#FFFFFF', 0]]);
  let o = circ(100, 100, 98, 'url(#mg)');
  defs += '<mask id="cr" maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="200"><rect width="200" height="200" fill="#000"/>'
    + circ(96, 100, 58, '#FFF') + circ(128, 84, 50, '#000') + '</mask>';
  o += '<g mask="url(#cr)">' + circ(96, 100, 58, '#DCD6CC') + circ(92, 104, 52, '#FBF8F0') + circ(66, 96, 6, '#ECE6DA') + circ(76, 128, 4.5, '#ECE6DA') + circ(58, 120, 3, '#ECE6DA') + circ(98, 146, 3.5, '#ECE6DA') + '</g>';
  return svg(200, 200, o, defs);
}
// soft white clouds (300 × 160): stacked puffs, a pale blue-lilac underside, no outline
const CLOUDS = [
  [[70, 104, 34], [116, 84, 44], [172, 76, 52], [222, 96, 38], [252, 110, 26], [150, 112, 40]],
  [[64, 110, 28], [104, 92, 38], [150, 82, 42], [196, 88, 40], [236, 104, 30], [130, 114, 34], [190, 116, 30]],
  [[90, 104, 32], [140, 86, 44], [190, 96, 36], [222, 112, 24], [140, 116, 30]],
];
const cloud = i => {
  const B = CLOUDS[i];
  // flat-ish base: both the shade and the white body are clipped at y 128; the shade peeks out 6 px under the body
  const defs = `<clipPath id="cb${i}"><rect x="0" y="0" width="300" height="128" rx="0"/></clipPath><clipPath id="cw${i}"><rect x="0" y="0" width="300" height="121"/></clipPath>`;
  let o = `<g clip-path="url(#cb${i})">` + blobs(B.map(([x, y, r]) => [x + 2, y + 6, r]), '#DFE8F3') + '</g>';
  o += `<g clip-path="url(#cw${i})">` + blobs(B, '#FFFFFF') + '</g>';
  o += ell(B[1][0] - 8, B[1][1] - B[1][2] * 0.45, B[1][2] * 0.5, B[1][2] * 0.22, '#FFFFFF');
  o += ell(150, 116, 96, 6, '#EEF3F9', ' opacity="0.9"');
  return svg(300, 160, o, defs);
};

// Suri's seat (env/log.svg keeps its name): a big soft MARSHMALLOW (a squat cylinder) with a few sprinkles on top
// and a tiny marshmallow at its foot. Seat top centre (160, 34) (flat top x 64..256), bottom y ≈ 128.
function log() {
  const side = '#FCEDEA', sideSh = '#F0D3D0', top = '#FFFBF8', rim = '#EDD6D2', ol = OL;
  let o = ell(162, 130, 124, 8, '#4A2E3A', ' opacity="0.16"');
  // silhouette: a squat pillow-cylinder with soft rounded shoulders (top y ≈ 26, seat plane y ≈ 34, bottom ≈ 124)
  const body = 'M160 24C214 24 252 28 260 38C266 46 266 70 264 92C262 112 254 122 232 124C200 127 120 127 88 124C66 122 58 112 56 92C54 70 54 46 60 38C68 28 106 24 160 24Z';
  o += P(body, side, ` stroke="${ol}" stroke-width="7" stroke-linejoin="round"`);
  // right-side shade + left soft light
  o += P('M214 52C236 50 254 46 261 40C265 56 265 78 262 96C259 114 248 122 226 124C214 125 206 125 200 125C214 104 220 76 214 52Z', sideSh, ' opacity="0.85"');
  o += P('M66 58C68 80 70 100 78 116C68 112 62 102 61 88C60 74 61 62 66 58Z', '#FFFFFF', ' opacity="0.8"');
  // the soft top (lighter), its front edge drawn as a gentle rim line, never a dark ring
  o += P('M62 40C70 30 108 26 160 26C212 26 250 30 258 40C252 52 214 58 160 58C106 58 68 52 62 40Z', top);
  o += strokeP('M64 42C78 53 116 58 160 58C204 58 242 53 256 42', rim, 3.4);
  o += ell(132, 36, 50, 6, '#FFFFFF', ' opacity="0.95"');
  // powdered-sugar specks on the side
  for (const [x, y, r] of [[100, 84, 2], [140, 98, 1.6], [176, 78, 1.8], [226, 94, 1.6], [120, 110, 1.4], [196, 108, 1.5]]) o += circ(x, y, r, '#FFFFFF', ' opacity="0.95"');
  // sprinkles on the top (pastel, kept away from the centre where Suri sits)
  const spr = [[84, 40, 20, '#F2B8C4'], [100, 48, -30, '#BFE3D6'], [224, 36, 40, '#F4E0A6'], [238, 44, -15, '#D8C8EC'], [210, 50, 70, '#F2B8C4'], [96, 32, 80, '#F4E0A6']];
  for (const [x, y, a, c] of spr) o += `<rect x="${x - 6}" y="${y - 2.2}" width="12" height="4.4" rx="2.2" fill="${c}" stroke="#B88E8A" stroke-width="0.8" transform="rotate(${a} ${x} ${y})"/>`;
  // a tiny marshmallow at its foot
  const sm = 'M291 104C303 104 309 106 310 110C311 116 310 124 307 127C300 129 282 129 275 127C272 124 271 116 272 110C273 106 279 104 291 104Z';
  o += P(sm, side, ` stroke="${ol}" stroke-width="4.5" stroke-linejoin="round"`);
  o += strokeP('M274 111C280 115 302 115 308 111', rim, 2) + ell(287, 108, 8, 2, '#FFFFFF');
  o += `<rect x="294" y="106.5" width="8" height="3" rx="1.5" fill="#BFE3D6" transform="rotate(-20 298 108)"/>`;
  return svg(320, 140, o);
}

// ---------------- particles (0 0 32 32; dragonfly_s 0 0 64 64) ----------------
const S = b => svg(32, 32, b);
const PARTICLES = {
  // blossom: a single notched petal (a) and a tiny 5-petal blossom (b); rose-cream with a soft rose edge (reads on pale sky)
  petal_a: () => svg(32, 32, `<path d="M16 29C8 24 6 14 10 6Q13 4 16 8Q19 4 22 6C26 14 24 24 16 29Z" fill="url(#pa)" stroke="#D98AA8" stroke-width="1.4" stroke-linejoin="round"/><path d="M16 27V13" stroke="#F0B2C8" stroke-width="1.2" stroke-linecap="round"/><path d="M11 12Q12 8 14 8" stroke="#FFFFFF" stroke-width="1.8" fill="none" stroke-linecap="round"/>`, lg('pa', 0, 0, 0, 1, [[0, '#FFF4F7'], [0.5, '#F9CADB'], [1, '#EFA3C1']])),
  petal_b: () => svg(32, 32, [0, 72, 144, 216, 288].map(a => `<path d="M16 16C12 12 11 6 14 3.5Q16 2.5 16 5Q16 2.5 18 3.5C21 6 20 12 16 16Z" fill="#F8CADA" stroke="#D98EAE" stroke-width="1.1" stroke-linejoin="round" transform="rotate(${a} 16 16)"/>`).join('') + circ(16, 16, 3.4, '#FBE6A8') + circ(15.2, 15.2, 1.2, '#FFFFFF')),
  // toffee / caramel leaves: a = soft caramel, b = darker toffee with a glossy shine
  leaf_a: () => S(`<g transform="rotate(-24 16 16)"><path d="M16 3C24 8 25 20 16 28C7 20 8 8 16 3Z" fill="#E6B07A" stroke="#B5804E" stroke-width="1.5" stroke-linejoin="round"/><path d="M16 6V27M16 13L12 10M16 13L20 10M16 19L11.5 16M16 19L20.5 16" stroke="#C9935E" stroke-width="1.1" stroke-linecap="round" fill="none"/><path d="M12 9Q13 6 15 5" stroke="#F8DDBA" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M16 27L15 31" stroke="#9C6A42" stroke-width="1.8" stroke-linecap="round"/></g>`),
  leaf_b: () => S(`<g transform="rotate(28 16 16)"><path d="M16 4C23 9 24 19 16 27C8 19 9 9 16 4Z" fill="#CF955E" stroke="#9E6A3E" stroke-width="1.5" stroke-linejoin="round"/><path d="M16 7V26M16 13L12.5 10.5M16 13L19.5 10.5M16 19L12 16.5M16 19L20 16.5" stroke="#B57D4C" stroke-width="1.1" stroke-linecap="round" fill="none"/><path d="M12.5 10Q13.5 7 15.5 6" stroke="#F1CFA6" stroke-width="2.2" fill="none" stroke-linecap="round"/><ellipse cx="19" cy="20" rx="1.6" ry="2.6" fill="#E9BC8C" opacity="0.8"/><path d="M16 26L17 30.5" stroke="#8A5A38" stroke-width="1.8" stroke-linecap="round"/></g>`),
  // a soft snowflake: pale glow + six-armed crystal with a pale-blue edge (reads on the pale sky and on white snow)
  snow: () => svg(32, 32, circ(16, 16, 15, 'url(#sn)') + [0, 60, 120].map(a => `<g transform="rotate(${a} 16 16)"><path d="M16 5V27M16 9L13 6.5M16 9L19 6.5M16 23L13 25.5M16 23L19 25.5" stroke="#9DB6D2" stroke-width="3.4" stroke-linecap="round" fill="none"/><path d="M16 5V27M16 9L13 6.5M16 9L19 6.5M16 23L13 25.5M16 23L19 25.5" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" fill="none"/></g>`).join('') + circ(16, 16, 3, '#FFFFFF'), rg('sn', [[0, '#FFFFFF', 0.85], [0.5, '#F2F7FC', 0.4], [1, '#F2F7FC', 0]])),
  // sugar sparkle: a tiny sugar crystal (rounded diamond) with a golden-cream glint, soft warm glow
  pollen: () => svg(32, 32, circ(16, 16, 15, 'url(#p)') + `<path d="M16 8L23 16L16 24L9 16Z" fill="#FFFDF6" stroke="#E2C27E" stroke-width="1.4" stroke-linejoin="round"/><path d="M16 8L23 16L16 16Z" fill="#FFF1C9"/>` + circ(14, 14, 1.6, '#FFFFFF'), rg('p', [[0, '#FFF0C4', 0.85], [0.45, '#FCE6B4', 0.35], [1, '#FCE6B4', 0]])),
  // warm sugar glow (kept for compatibility; not used in the candy village)
  firefly: () => svg(32, 32, circ(16, 16, 16, 'url(#ff)') + circ(16, 16, 5.5, '#FFF0CC') + circ(16, 16, 3, '#FFFCF2'), rg('ff', [[0, '#FFE9B8', 0.9], [0.3, '#FFE2A6', 0.45], [0.7, '#FFDCA0', 0.12], [1, '#FFDCA0', 0]])),
  // a 4-point twinkle with a thin golden edge so it reads on a pale sky as well as on a dark card
  sparkle: () => S(circ(16, 16, 9, '#FFF2C6', ' opacity="0.55"') + `<path d="M16 2Q18 14 30 16Q18 18 16 30Q14 18 2 16Q14 14 16 2Z" fill="#FFFFFF" stroke="#E8C474" stroke-width="1.1" stroke-linejoin="round"/>` + circ(16, 16, 3, '#FFF1BE')),
  star: () => S(`<path d="M16 3L19.8 11.2L28.4 12.2L22 18.2L23.7 27L16 22.6L8.3 27L10 18.2L3.6 12.2L12.2 11.2Z" fill="#FFE08A" stroke="#D3A245" stroke-width="1.8" stroke-linejoin="round"/><path d="M12.5 13.5L15 9" stroke="#FFF3C6" stroke-width="2" stroke-linecap="round"/>`),
  // icing-sugar puff (a card lands): a soft cream-white cloud of powdered sugar, warm cream shade, a few sugar grains
  puff: () => S(`<path d="M6 22a6 6 0 0 1 3-11a7 7 0 0 1 13-2a6 6 0 0 1 4 11a5 5 0 0 1-5 6H11a5 5 0 0 1-5-4Z" fill="#EADBC6" transform="translate(0 1.5)"/><path d="M6 22a6 6 0 0 1 3-11a7 7 0 0 1 13-2a6 6 0 0 1 4 11a5 5 0 0 1-5 6H11a5 5 0 0 1-5-4Z" fill="#FFF8EE"/>` + ell(13, 12, 3.5, 2, '#FFFFFF') + ell(21, 13, 2.2, 1.4, '#FFFFFF') + circ(4, 12, 1.2, '#FFF8EE') + circ(28, 9, 1, '#FFF8EE') + circ(26, 27, 1.1, '#F2E6D4')),
  // sprinkles — white/grey so the renderer can tint them: a = a rod sprinkle, b = a round nonpareil-heart sprinkle
  confetti_a: () => S(`<g transform="rotate(32 16 16)"><rect x="5" y="11" width="22" height="10" rx="5" fill="#FFFFFF"/><rect x="5" y="16.5" width="22" height="4.5" rx="2.25" fill="#E2E2E2"/><rect x="8" y="12.4" width="9" height="2.4" rx="1.2" fill="#FFFFFF" opacity="0.9"/></g>`),
  confetti_b: () => S(`<path d="M16 27C8 21 4 16 4 11.5C4 7.5 7 5 10.3 5C12.8 5 14.8 6.4 16 8.4C17.2 6.4 19.2 5 21.7 5C25 5 28 7.5 28 11.5C28 16 24 21 16 27Z" fill="#FFFFFF"/><path d="M16 27C10 22 6.5 18 5.2 14.5C9 19 13 21.5 16 22.5C19 21.5 23 19 26.8 14.5C25.5 18 22 22 16 27Z" fill="#E2E2E2"/><ellipse cx="10" cy="10" rx="2.6" ry="1.6" fill="#FFFFFF" transform="rotate(-30 10 10)"/>`),
  // a tiny pastel butterfly flying RIGHT (flipX for left): rose-cream fore wings, mint hind wings, cocoa body. Head ≈ (45, 32).
  dragonfly_s: () => {   // seen from above, flying RIGHT: body along x, fore wings big (rose-cream), hind wings small (mint)
    const wing = (d, fill, dots) => P(d, fill, ` stroke="${OL}" stroke-width="2.2" stroke-linejoin="round"`) + dots.map(([x, y, r, c]) => circ(x, y, r, c)).join('');
    let o = '';
    o += wing('M30 31C22 30 12 24 11 15C10 8 17 5 24 8C32 12 35 22 33 30Z', '#F7C9D5', [[20, 14, 3.4, '#FFFFFF'], [26, 21, 2, '#EFA9BC']]);
    o += wing('M30 33C22 34 12 40 11 49C10 56 17 59 24 56C32 52 35 42 33 34Z', '#F7C9D5', [[20, 50, 3.4, '#FFFFFF'], [26, 43, 2, '#EFA9BC']]);
    o += wing('M29 31C24 26 22 18 27 15C33 12 38 19 36 30Z', '#C6E8DA', [[30, 20, 2.2, '#FFFFFF']]);
    o += wing('M29 33C24 38 22 46 27 49C33 52 38 45 36 34Z', '#C6E8DA', [[30, 44, 2.2, '#FFFFFF']]);
    o += ell(34, 32, 11, 3.8, OL) + ell(34, 31.6, 9.4, 2.5, '#8A6058');
    o += circ(45.5, 32, 4.4, OL) + circ(45.5, 32, 3.2, '#8A6058') + circ(46.6, 31, 1, '#FFFFFF');
    o += strokeP('M47 29Q51 23 55 22', OL, 1.5) + strokeP('M47 35Q51 41 55 42', OL, 1.5) + circ(55, 22, 1.8, OL) + circ(55, 42, 1.8, OL);
    return svg(64, 64, o);
  },
};

// ---------------- write ----------------
function main() {
  const env = path.join(A, 'env'), par = path.join(A, 'particles');
  fs.mkdirSync(env, { recursive: true }); fs.mkdirSync(par, { recursive: true });
  const out = {};
  for (const m of MOODS) { out[`far_${m}`] = far(m); out[`mid_${m}`] = mid(m); out[`ground_${m}`] = ground(m); }
  out.sun = sun(); out.moon = moon(); [0, 1, 2].forEach(i => { out['cloud' + (i + 1)] = cloud(i); }); out.log = log();
  for (const [n, s] of Object.entries(out)) fs.writeFileSync(path.join(env, n + '.svg'), s);
  for (const [n, fn] of Object.entries(PARTICLES)) fs.writeFileSync(path.join(par, n + '.svg'), fn());
  console.log('env:', Object.keys(out).map(n => `${n} ${(out[n].length / 1024).toFixed(1)}k`).join(', '));
  console.log('particles:', Object.keys(PARTICLES).join(', '));
  console.log('GROUND_FILL (render.js FLOOR):', JSON.stringify(GROUND_FILL));
}
if (require.main === module) main();
module.exports = { MOODS, GROUND_FILL, HAZE, SKY, MID_OPAQUE };
