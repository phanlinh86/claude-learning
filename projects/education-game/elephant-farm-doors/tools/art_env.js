// Toto's Barn Doors: ONE sunny farm in four weathers — environment, particle and farm-item art generator
// (100 % original, procedurally laid out flat-cartoon SVG; no traced or copied art).
// Usage: node tools/art_env.js            Preview scenes + seam proof + sheets: node tools/env_scenes.js
//
// Writes
//   game/assets/default/env/{far,mid,ground}_{sunny,breezy,rain,rainbow}.svg, env/sun.svg (soft butter sun, rounded rays, no
//   face), env/moon.svg (kept, unused), env/cloud1..3.svg (soft white cumulus with a faint warm-grey belly; cloud3 = long and
//   low), env/rainbow.svg (1000 × 500, soft pastel arc, centre (500, 500), outer radius 490, bands fade toward the open bottom),
//   env/log.svg (= Toto's seat: a round HAY BALE lying on its side, sage twine bands)
//   game/assets/default/particles/{straw (hay strand), leaf (small green leaf), petal (white daisy petal), glint (warm
//   sparkle), rain (12 × 48 streak, falls DOWN), drip (24 × 32 drop), sparkle, star, puff (warm hay dust #F3E2B8 + straw bits),
//   confetti_a (tiny gingham flag, grey-white for tinting), confetti_b (tiny daisy, grey-white), bubble / pollen (golden
//   glitter for the 'bubbles' / 'pollen' bursts), and kept legacy sprites so old tables still load: snow, drift, flake,
//   petal_a/b, leaf_a/b, mist, dew, plankton, firefly, dragonfly_s}
//   game/assets/default/items/: the farm friends animal_{cow,pig} + homes home_{barn,mud,coop} (NEW / redrawn here) and the
//   older generated stickers (bear, penguin, whale, owl, fish, bird, bee; cave, iceberg, sea, tree, lake, nest, pond, hive) —
//   128 × 128 stickers: white sticker border + a thin warm-ink line around the whole silhouette + faint drop shadow.
//   The remaining static letter-topic stickers (dog, cat, rabbit, duck, hen, spider; kennel, basket, bowl, hutch, web) are
//   older files; main() adds the same warm-ink silhouette line to them once (inkStatic, idempotent) so the set matches.
//
// References looked at (ideas only): generic layered "cartoon farm parallax background" compositions (sky → hazy hills →
// patchwork fields with hedgerows, a farmhouse and a windmill → meadow with round bales, a post-and-rail fence, a pond → a
// grassy yard with a dirt path). No brand / TV-show farm art (no Peppa Pig, no Shaun the Sheep, no tractor brands).
//
// Tiling: every band edge is a sum of sines with INTEGER periods over W (f(0) = f(W)); every object crossing an edge is drawn
// again at x ± W (wrap()), so the left and right edges of each layer match exactly.
// All 4 weathers share ONE layout; only the colour cast and a few weather extras change (breezy: bent grass, straw strands, the
// windmill sails turned; rain: greyer, wet path with puddles, ripples on the pond; rainbow: fresh, small puddles, glints), so
// the 2.5 s crossfade is calm.
// Colour rule (DESIGN §3): pale meadow greens / field golds, far layers pulled toward the sky colour — always calmer than the
// answer colours (#E84A4A #3C8DE8 #FFD23F #4CC26B #FF9A2E #9B6BE0 #FF8FC0). The barn wall is drawn by code in the centre, so
// the interest sits on the horizon band and the meadow edges.
//
// Layer geometry (svg coords) — sizes and anchors unchanged, so render.js keeps working:
//   far    0 0 1200 420 : transparent top; hazy back hills (crest y ≈ 186..242), a patchwork hill (crest y ≈ 240..288,
//                         OPAQUE y ≥ 296) with hedgerows, poplars, a farmhouse (x 196) and a windmill (x 900, sails to y ≈ 170),
//                         a low hedgerow band (y ≈ 324..348) down to the bottom.
//   mid    0 0 1200 360 : transparent top; orchard trees / a silo + shed / a big tree standing on the meadow edge
//                         (y 202..226, OPAQUE y ≥ 230), haystacks, round bales, a post-and-rail fence (top rail y 246, posts
//                         every 60 px, a gap for the track at x 450..510), the farm track (x ≈ 470 → 560), a pond at (700, 312).
//   ground 0 0 1200 260 : transparent above the grass edge (y 35..45; tufts poke up to ≈ 26); opaque y ≥ 46; a dirt path
//                         band y ≈ 96..157; the grass fades into GROUND_FILL over y ≈ 180 → 260.
//   log    0 0 320 140  : Toto's hay bale. Seat top centre = (160, 34) (top curve y 24 over x 92..238), bottom y ≈ 128.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const W = 1200;
const INK = '#3A3340';   // warm deep ink outline (DESIGN §3)
const f = n => (Math.round(n * 10) / 10).toString();

// ---------------- helpers ----------------
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const wave = terms => x => terms.reduce((s, [a, k, p]) => s + a * Math.sin(2 * Math.PI * k * x / W + p), 0);
const P = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const circ = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${extra}/>`;
const ell = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${extra}/>`;
const rect = (x, y, w, h, fill, rx = 0, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}"${rx ? ` rx="${f(rx)}"` : ''} fill="${fill}"${extra}/>`;
const strokeP = (d, col, w, extra = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const poly = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z';
const line = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L');
function svg(w, h, body, defs = '', xlink = false) {
  return `<svg xmlns="http://www.w3.org/2000/svg"${xlink ? ' xmlns:xlink="http://www.w3.org/1999/xlink"' : ''} width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
}
function wrap(x, half, fn) { let o = fn(x); if (x + half > W) o += fn(x - W); if (x - half < 0) o += fn(x + W); return o; }
function bandD(yf, bottom, step = 6) { const pts = [[0, bottom]]; for (let x = 0; x <= W; x += step) pts.push([x, yf(x)]); pts.push([W, bottom]); return poly(pts); }
const edgeLine = (yf, dy = 0, step = 6) => line(Array.from({ length: W / step + 1 }, (_, i) => [i * step, yf(i * step) + dy]));
const lg = (id, x1, y1, x2, y2, stops, extra = '') => `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"${extra}>` + stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a !== 1 ? ` stop-opacity="${a}"` : ''}/>`).join('') + '</linearGradient>';
const rg = (id, stops, extra = '') => `<radialGradient id="${id}"${extra}>` + stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a !== 1 ? ` stop-opacity="${a}"` : ''}/>`).join('') + '</radialGradient>';
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const toHex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
function mix(a, b, t) { const x = hex(a), y = hex(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); }
function desat(c, t) { const x = hex(c), l = 0.3 * x[0] + 0.59 * x[1] + 0.11 * x[2]; return toHex(x.map(v => v + (l - v) * t)); }
// Catmull-Rom through pts (+ per-point widths) → dense samples
function spline(pts, ws, n = 10) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const q = j => 0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3);
      out.push([q(0), q(1), ws ? ws[i] + (ws[i + 1] - ws[i]) * t : 0]);
    }
  }
  const L = pts[pts.length - 1]; out.push([L[0], L[1], ws ? ws[ws.length - 1] : 0]);
  return out;
}
// a tapered tube with round caps along a smooth centre line (filled path)
function tube(pts, ws, n = 10) {
  const d = spline(pts, ws, n), Lft = [], Rgt = [];
  for (let i = 0; i < d.length; i++) {
    const a = d[Math.max(0, i - 1)], b = d[Math.min(d.length - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const h = d[i][2] / 2; Lft.push([d[i][0] - ty * h, d[i][1] + tx * h]); Rgt.push([d[i][0] + ty * h, d[i][1] - tx * h]);
  }
  const nc = n < 6 ? 4 : 8, cap = (c, from, h) => { const pts2 = []; const a0 = Math.atan2(from[1] - c[1], from[0] - c[0]); for (let k = 1; k < nc; k++) { const a = a0 - Math.PI * k / nc; pts2.push([c[0] + Math.cos(a) * h, c[1] + Math.sin(a) * h]); } return pts2; };
  const e = d[d.length - 1], s = d[0];
  const pts2 = [...Lft, ...cap(e, Lft[Lft.length - 1], e[2] / 2), ...Rgt.reverse(), ...cap(s, Rgt[Rgt.length - 1], s[2] / 2)];
  return poly(pts2);
}
// a simple pointed leaf (base at x,y, pointing along rot degrees; 0 = up)
function leafD(x, y, L, Wd, rot) {
  const a = rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const T = (px, py) => [x + px * c - py * s, y + px * s + py * c];
  const p = [T(0, 0), T(Wd * 0.62, -L * 0.42), T(0, -L), T(-Wd * 0.62, -L * 0.42)];
  return `M${f(p[0][0])} ${f(p[0][1])}Q${f(p[1][0])} ${f(p[1][1])} ${f(p[2][0])} ${f(p[2][1])}Q${f(p[3][0])} ${f(p[3][1])} ${f(p[0][0])} ${f(p[0][1])}Z`;
}
// a tiny 5-petal blossom
function blossom(x, y, r, col, centre, extra = '') {
  let t = '';
  for (let k = 0; k < 5; k++) { const a = (k * 72 - 90) * Math.PI / 180; t += circ(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.5, col, extra); }
  return t + circ(x, y, r * 0.3, centre);
}
// a 4-point sparkle path
function star4(cx, cy, r, k = 0.2) { return `M${f(cx)} ${f(cy - r)}Q${f(cx + r * k)} ${f(cy - r * k)} ${f(cx + r)} ${f(cy)}Q${f(cx + r * k)} ${f(cy + r * k)} ${f(cx)} ${f(cy + r)}Q${f(cx - r * k)} ${f(cy + r * k)} ${f(cx - r)} ${f(cy)}Q${f(cx - r * k)} ${f(cy - r * k)} ${f(cx)} ${f(cy - r)}Z`; }
// a six-armed snowflake (stroke path) centred at cx, cy, radius r
function flakeD(cx, cy, r) {
  let d = '';
  for (let k = 0; k < 6; k++) {
    const a = (k * 60 - 90) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const X = (u, v) => f(cx + c * u - s * v), Y = (u, v) => f(cy + s * u + c * v);
    d += `M${f(cx)} ${f(cy)}L${X(r, 0)} ${Y(r, 0)}`;
    for (const [u, l] of [[0.55, 0.26], [0.8, 0.17]]) d += `M${X(r * u, 0)} ${Y(r * u, 0)}L${X(r * (u + l * 0.8), r * l)} ${Y(r * (u + l * 0.8), r * l)}M${X(r * u, 0)} ${Y(r * u, 0)}L${X(r * (u + l * 0.8), -r * l)} ${Y(r * (u + l * 0.8), -r * l)}`;
  }
  return d;
}


// ---------------- sky + palettes ----------------
const MOODS = ['sunny', 'breezy', 'rain', 'rainbow'];
// DESIGN §6 sky (top → bottom/horizon over 0..groundY)
const SKY = {
  sunny: { top: '#8FD0F0', bottom: '#E8F6E8' },
  breezy: { top: '#A6D8EE', bottom: '#EEF5E4' },
  rain: { top: '#A3B8C2', bottom: '#D9E2DA' },
  rainbow: { top: '#A2D8F2', bottom: '#F4F6E2' },
};
// haze = the sky colour just above the far hills (≈ 80 % down the gradient)
const HAZE = Object.fromEntries(MOODS.map(m => [m, mix(SKY[m].top, SKY[m].bottom, 0.8)]));
const HAZE_BASE = { far0: 0.5, far1: 0.4, far2: 0.26, mid0: 0.12, mid1: 0.05, ground: 0 };
const HAZE_K = { sunny: [1, 0], breezy: [1.05, 0.02], rain: [1.15, 0.05], rainbow: [0.88, 0] };
const hazeAmt = (layer, m) => Math.min(0.86, HAZE_BASE[layer] * HAZE_K[m][0] + HAZE_K[m][1]);
// weather colour cast on every surface (before the haze): [toward, amount, desaturate]
const CAST = { sunny: ['#FFF3D2', 0.06, 0], breezy: ['#E6EFEE', 0.08, 0.06], rain: ['#8D9CA0', 0.2, 0.26], rainbow: ['#FBFBEF', 0.02, -0.04] };
const COMMON = {
  hill: '#BFD9A8', hillLt: '#D2E6BC', hillSh: '#AACB94',
  meadow: '#A9CF8A', meadowLt: '#BDDC9C', meadowSh: '#95BE78', grassLt: '#CFE6A8', grassDk: '#86B06C',
  field: '#EBD9A0', field2: '#D6E3A6', field3: '#C4DA9C', field4: '#E4CF96', field5: '#DCE6B8', furrow: '#CDBB84',
  hedge: '#8DB478', hedgeSh: '#789F65', tree: '#93C07E', treeSh: '#78A866', treeLt: '#B5D898', trunk: '#9A7258',
  hay: '#E9C978', haySh: '#C9A55A', hayLt: '#F5DFA0', hayDk: '#B08E4C',
  path: '#D9BE93', pathSh: '#C4A57A', pathLt: '#E8D3AE',
  wood: '#A9775A', woodSh: '#8C5E46', woodLt: '#C49474',
  cream: '#FFF4E2', creamSh: '#E6D8BE', roof: '#B9776A', roofSh: '#9A5E53',
  silo: '#E4DCCB', siloSh: '#C8BCA6', metal: '#B3BCBE', metalSh: '#939DA0',
  water: '#A8D4DA', waterLt: '#D4ECEC', waterDk: '#88BCC3', reed: '#8FAE66', cattail: '#9A7050', pad: '#8CBF78',
  daisy: '#FFFDF6', daisyC: '#F2C94C', clover: '#8FBF7A', cloverLt: '#A8D28F', pebble: '#CFC3B2', pebbleSh: '#ADA08E',
  apple: '#E0907E', puddle: '#BCD6DE', puddleLt: '#E4F0F2',
  line: '#6C5A4E',
};
function castC(c, m) { const [to, a, ds] = CAST[m]; return mix(desat(c, ds), to, a); }
function pal(layer, m) {
  const o = {}, h = hazeAmt(layer, m);
  for (const [k, v] of Object.entries(COMMON)) o[k] = mix(castC(v, m), HAZE[m], h);
  o.ol = mix(castC(COMMON.line, m), HAZE[m], Math.min(0.9, h * 1.25));
  o.hl = mix('#FFFFFF', HAZE[m], h * 0.5);
  o.haze = HAZE[m]; o.m = m; o.h = h;
  if (m === 'rain') { o.path = mix(o.path, '#A89478', 0.25); o.pathLt = mix(o.pathLt, '#B8A88E', 0.3); o.puddle = mix(o.puddle, SKY.rain.top, 0.3); }
  if (m === 'rainbow') { o.puddle = mix(o.puddle, SKY.rainbow.top, 0.35); }
  return o;
}
const OLs = (c, w) => ` stroke="${c}" stroke-width="${f(w)}" stroke-linejoin="round" stroke-linecap="round"`;
// deterministic per-index hash in 0..1
const hsh = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// ---------------- farm props ----------------
// a round-canopy tree (base = ground point): trunk + 3–4 overlapping blobs, lit top-left, optional fruit dots
function roundTree(x, base, h, C, seed = 1, opt = {}) {
  const r = rng(seed), R = h * 0.34, cy = base - h + R * 1.05, ol = opt.ol === false ? '' : OLs(C.ol, Math.max(1, h * 0.016));
  let o = opt.shadow === false ? '' : ell(x + R * 0.15, base + 1.5, R * 0.95, R * 0.16, C.treeSh, ' opacity="0.5"');
  o += P(`M${f(x - h * 0.05)} ${f(base)}L${f(x - h * 0.035)} ${f(cy + R * 0.4)}L${f(x + h * 0.035)} ${f(cy + R * 0.4)}L${f(x + h * 0.05)} ${f(base)}Z`, C.trunk, ol);
  const blobs = [[-0.55, 0.25, 0.62], [0.55, 0.22, 0.64], [0, -0.28, 0.78], [0.05, 0.3, 0.7]];
  const canopy = blobs.map(([dx, dy, s]) => circ(x + dx * R, cy + dy * R, s * R, C.tree)).join('');
  o += `<g${ol}>${canopy}</g>` + canopy;
  o += circ(x + R * 0.34, cy + R * 0.38, R * 0.5, C.treeSh, ' opacity="0.55"') + circ(x - R * 0.3, cy - R * 0.42, R * 0.42, C.treeLt, ' opacity="0.75"');
  o += circ(x - R * 0.42, cy - R * 0.5, R * 0.16, '#FFFFFF', ' opacity="0.25"');
  if (opt.fruit) for (let i = 0; i < opt.fruit; i++) { const a = r() * Math.PI * 2, d = R * (0.3 + r() * 0.55); o += circ(x + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8, Math.max(1.6, R * 0.09), C.apple); }
  return o;
}
// a slim poplar (distant tree lines)
function poplar(x, base, h, col, colS) {
  const w = h * 0.2;
  return P(`M${f(x)} ${f(base - h)}Q${f(x + w)} ${f(base - h * 0.6)} ${f(x + w * 0.8)} ${f(base - h * 0.12)}Q${f(x)} ${f(base + 2)} ${f(x - w * 0.8)} ${f(base - h * 0.12)}Q${f(x - w)} ${f(base - h * 0.6)} ${f(x)} ${f(base - h)}Z`, col)
    + P(`M${f(x)} ${f(base - h)}Q${f(x + w)} ${f(base - h * 0.6)} ${f(x + w * 0.8)} ${f(base - h * 0.12)}Q${f(x + w * 0.3)} ${f(base)} ${f(x + w * 0.1)} ${f(base - h * 0.1)}Q${f(x + w * 0.35)} ${f(base - h * 0.6)} ${f(x)} ${f(base - h)}Z`, colS);
}
// a tiny far tree: one blob + a shaded blob
const tinyTree = (x, base, r, C) => circ(x, base - r * 1.1, r, C.tree) + circ(x + r * 0.35, base - r * 0.9, r * 0.65, C.treeSh) + rect(x - r * 0.12, base - r * 0.4, r * 0.24, r * 0.45, C.trunk);
// a little farmhouse (base = ground line, centre x, scale s): cream walls, muted roof, chimney, two windows, a door
function farmhouse(x, base, s, C) {
  const w = 44 * s, h = 24 * s, ol = OLs(C.ol, Math.max(0.8, 1.1 * s));
  let o = rect(x - w / 2 - 14 * s, base - h * 0.62, 16 * s, h * 0.62, C.creamSh, 0, ol);   // side wing
  o += P(`M${f(x - w / 2 - 16 * s)} ${f(base - h * 0.62)}L${f(x - w / 2 - 6 * s)} ${f(base - h * 0.98)}L${f(x - w / 2 + 2 * s)} ${f(base - h * 0.62)}Z`, C.roofSh, ol);
  o += rect(x + w * 0.22, base - h - 14 * s, 5 * s, 10 * s, C.roofSh, 0, ol);   // chimney
  o += rect(x - w / 2, base - h, w, h, C.cream, 0, ol);
  o += P(`M${f(x - w / 2 - 4 * s)} ${f(base - h)}L${f(x)} ${f(base - h - 16 * s)}L${f(x + w / 2 + 4 * s)} ${f(base - h)}Z`, C.roof, ol);
  o += P(`M${f(x)} ${f(base - h - 16 * s)}L${f(x + w / 2 + 4 * s)} ${f(base - h)}L${f(x + w * 0.12)} ${f(base - h)}Z`, C.roofSh, ' opacity="0.6"');
  for (const dx of [-0.32, 0.3]) o += rect(x + dx * w - 4 * s, base - h * 0.72, 8 * s, 7 * s, mix(C.water, C.cream, 0.2), 0, ol);
  o += rect(x - 3.5 * s, base - 11 * s, 7 * s, 11 * s, C.woodSh, 0, ol);
  return o;
}
// a little tower windmill (base centre x, ground y, tower height h, sail angle deg): cream tapered tower, cap, 4 lattice sails
function windmill(x, base, h, ang, C) {
  const bw = h * 0.36, tw = h * 0.2, ol = OLs(C.ol, Math.max(0.9, h * 0.018));
  let o = P(`M${f(x - bw / 2)} ${f(base)}L${f(x - tw / 2)} ${f(base - h)}L${f(x + tw / 2)} ${f(base - h)}L${f(x + bw / 2)} ${f(base)}Z`, C.silo, ol);
  o += P(`M${f(x + bw * 0.12)} ${f(base)}L${f(x + tw * 0.1)} ${f(base - h)}L${f(x + tw / 2)} ${f(base - h)}L${f(x + bw / 2)} ${f(base)}Z`, C.siloSh, ' opacity="0.7"');
  o += P(`M${f(x - 4 * h / 60)} ${f(base)}L${f(x - 4 * h / 60)} ${f(base - h * 0.2)}Q${f(x)} ${f(base - h * 0.27)} ${f(x + 4 * h / 60)} ${f(base - h * 0.2)}L${f(x + 4 * h / 60)} ${f(base)}Z`, C.woodSh, ol);
  o += rect(x - 3 * h / 60, base - h * 0.62, 6 * h / 60, 7 * h / 60, mix(C.water, C.cream, 0.2), 1, ol);
  o += P(`M${f(x - tw * 0.75)} ${f(base - h)}Q${f(x)} ${f(base - h - h * 0.3)} ${f(x + tw * 0.75)} ${f(base - h)}Z`, C.roofSh, ol);
  const hx = x, hy = base - h - h * 0.08, L = h * 0.78, sw = h * 0.14;
  for (let i = 0; i < 4; i++) {
    const a = (ang + i * 90) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const T = (u, v) => `${f(hx + c * u - s * v)} ${f(hy + s * u + c * v)}`;
    o += `<path d="M${T(0, -1)}L${T(L, -1)}L${T(L, 1)}L${T(0, 1)}Z" fill="${C.woodSh}"/>`;
    o += `<path d="M${T(L * 0.22, 1)}L${T(L, 1)}L${T(L, sw)}L${T(L * 0.22, sw)}Z" fill="${C.cream}" fill-opacity="0.85"${ol}/>`;
    o += `<path d="M${T(L * 0.48, 1)}L${T(L * 0.48, sw)}M${T(L * 0.74, 1)}L${T(L * 0.74, sw)}" stroke="${C.creamSh}" stroke-width="${f(Math.max(0.7, h * 0.012))}"/>`;
  }
  o += circ(hx, hy, h * 0.045, C.woodSh, ol);
  return o;
}
// a silo (domed cylinder) with bands, a side ladder
function silo(x, base, w, h, C) {
  const ol = OLs(C.ol, 1.4);
  let o = ell(x + 4, base + 1, w * 0.7, 4, C.meadowSh, ' opacity="0.6"');
  o += rect(x - w / 2, base - h, w, h, C.silo, 0, ol);
  o += rect(x + w * 0.12, base - h, w * 0.38, h, C.siloSh, 0, ' opacity="0.7"');
  o += rect(x - w * 0.42, base - h, w * 0.12, h, '#FFFFFF', 0, ' opacity="0.35"');
  for (let i = 1; i < 5; i++) o += strokeP(`M${f(x - w / 2)} ${f(base - h * i / 5)}L${f(x + w / 2)} ${f(base - h * i / 5)}`, C.siloSh, 1.4);
  o += P(`M${f(x - w / 2 - 2)} ${f(base - h)}Q${f(x - w / 2)} ${f(base - h - w * 0.62)} ${f(x)} ${f(base - h - w * 0.62)}Q${f(x + w / 2)} ${f(base - h - w * 0.62)} ${f(x + w / 2 + 2)} ${f(base - h)}Z`, C.metal, ol);
  o += P(`M${f(x + 2)} ${f(base - h - w * 0.62)}Q${f(x + w / 2)} ${f(base - h - w * 0.6)} ${f(x + w / 2 + 2)} ${f(base - h)}L${f(x + w * 0.1)} ${f(base - h)}Z`, C.metalSh, ' opacity="0.6"');
  o += strokeP(`M${f(x - w * 0.22)} ${f(base)}L${f(x - w * 0.22)} ${f(base - h + 4)}M${f(x - w * 0.36)} ${f(base)}L${f(x - w * 0.36)} ${f(base - h + 4)}`, C.woodSh, 1.2);
  return o;
}
// a little wooden tool shed beside the silo
function shed(x, base, w, h, C) {
  const ol = OLs(C.ol, 1.4);
  let o = rect(x - w / 2, base - h, w, h, C.woodLt, 0, ol);
  for (let i = 1; i < 5; i++) o += strokeP(`M${f(x - w / 2 + w * i / 5)} ${f(base - h + 2)}L${f(x - w / 2 + w * i / 5)} ${f(base - 1)}`, C.wood, 1.2);
  o += rect(x - w * 0.18, base - h * 0.7, w * 0.36, h * 0.7, C.woodSh, 0, ol);
  o += P(`M${f(x - w / 2 - 5)} ${f(base - h + 1)}L${f(x - w / 2 + 6)} ${f(base - h - 14)}L${f(x + w / 2 - 6)} ${f(base - h - 14)}L${f(x + w / 2 + 5)} ${f(base - h + 1)}Z`, C.metal, ol);
  return o;
}
// a round hay bale on the meadow seen from the side-front: round end on the left (spiral) + body
function bale(x, base, r, C, facing = 1) {
  const ol = OLs(C.ol, Math.max(1, r * 0.07)), L = r * 1.25;
  let o = ell(x + facing * L * 0.4, base + 1, r * 1.5, r * 0.22, C.meadowSh, ' opacity="0.7"');
  o += P(`M${f(x)} ${f(base - 2 * r)}L${f(x + facing * L)} ${f(base - 2 * r)}A${f(r * 0.55)} ${f(r)} 0 0 ${facing > 0 ? 1 : 0} ${f(x + facing * L)} ${f(base)}L${f(x)} ${f(base)}Z`, C.hay, ol);
  o += strokeP(`M${f(x + facing * L * 0.15)} ${f(base - r * 1.4)}L${f(x + facing * L * 0.9)} ${f(base - r * 1.4)}M${f(x + facing * L * 0.2)} ${f(base - r * 0.7)}L${f(x + facing * L * 0.95)} ${f(base - r * 0.7)}`, C.haySh, Math.max(0.8, r * 0.06), ' opacity="0.8"');
  o += rect(x + facing * L * 0.55 - r * 0.06, base - 2 * r + 1, r * 0.12, 2 * r - 2, mix(C.hay, '#8FBF8A', 0.55), 0, ' opacity="0.9"');
  o += ell(x, base - r, r * 0.6, r, C.hayLt, ol);
  o += strokeP(`M${f(x)} ${f(base - r)}m0 -${f(r * 0.2)}a${f(r * 0.12)} ${f(r * 0.2)} 0 1 1 -${f(r * 0.01)} 0M${f(x)} ${f(base - r * 1.5)}a${f(r * 0.32)} ${f(r * 0.5)} 0 1 1 -${f(r * 0.01)} 0M${f(x)} ${f(base - r * 1.82)}a${f(r * 0.5)} ${f(r * 0.82)} 0 1 1 -${f(r * 0.01)} 0`, C.haySh, Math.max(0.7, r * 0.05), ' opacity="0.8"');
  return o;
}
// a beehive haystack with a pole
function haystack(x, base, h, C) {
  const w = h * 0.5, ol = OLs(C.ol, 1.3);
  let o = ell(x + 3, base + 1, w * 1.1, 4, C.meadowSh, ' opacity="0.6"');
  o += strokeP(`M${f(x)} ${f(base - h - 8)}L${f(x)} ${f(base - h + 6)}`, C.woodSh, 2.2);
  const d = `M${f(x - w)} ${f(base)}Q${f(x - w * 1.05)} ${f(base - h * 0.6)} ${f(x)} ${f(base - h)}Q${f(x + w * 1.05)} ${f(base - h * 0.6)} ${f(x + w)} ${f(base)}Z`;
  o += P(d, C.hay, ol);
  o += P(`M${f(x + w * 0.2)} ${f(base - h * 0.98)}Q${f(x + w * 1.05)} ${f(base - h * 0.6)} ${f(x + w)} ${f(base)}L${f(x + w * 0.3)} ${f(base)}Q${f(x + w * 0.55)} ${f(base - h * 0.5)} ${f(x + w * 0.2)} ${f(base - h * 0.98)}Z`, C.haySh, ' opacity="0.55"');
  for (let i = 1; i < 4; i++) { const yy = base - h * i / 4.2, ww = w * (1 - Math.pow(i / 4.2, 1.6)) * 0.95; o += strokeP(`M${f(x - ww)} ${f(yy)}Q${f(x)} ${f(yy + 4)} ${f(x + ww)} ${f(yy)}`, C.haySh, 1.2, ' opacity="0.8"'); }
  return o;
}
// grass blades tuft (stroke path), bend = lean to the right in px
function tuft(x, y, h, bend, col, w = 1.6) {
  let d = '';
  for (const [dx, k] of [[-3, 0.7], [-1, 1], [1.5, 0.85], [3.5, 0.6]]) d += `M${f(x + dx)} ${f(y)}Q${f(x + dx + bend * 0.3)} ${f(y - h * k * 0.6)} ${f(x + dx * 1.6 + bend * k)} ${f(y - h * k)}`;
  if (TB) { const k = col + '|' + w; TB[k] = (TB[k] || '') + d; return ''; }
  return strokeP(d, col, w);
}
// batch every tuft of one colour / width into one path (TB on → tuft() collects; tuftFlush() draws them)
let TB = null;
const tuftFlush = () => { const o = Object.entries(TB || {}).map(([k, d]) => { const [c, w] = k.split('|'); return strokeP(d, c, +w); }).join(''); TB = null; return o; };
// daisies and clover are <use>s of two small symbols (symDefs) so the ground file stays small
const useAt = (id, x, y, sc) => `<use href="#${id}" xlink:href="#${id}" transform="translate(${f(x)} ${f(y)}) scale(${(Math.round(sc * 100) / 100)})"/>`;
const daisy = (x, y, r) => useAt('dz', x, y, r / 5);
const clover = (x, y, r) => useAt('cl', x, y, r / 4);
function symDefs(C) {
  let cl = ''; for (const a of [-90, 30, 150]) { const q = a * Math.PI / 180; cl += circ(Math.cos(q) * 2.2, Math.sin(q) * 2.2, 2.2, C.clover); }
  return `<g id="dz">${blossom(0, 0, 5, C.daisy, C.daisyC, OLs(mix(C.daisy, C.ol, 0.3), 0.5))}</g><g id="cl">${cl}${circ(-0.8, -2, 0.9, C.cloverLt)}</g>`;
}
const pebble = (x, y, r, C) => ell(x + 0.6, y + r * 0.35, r * 1.05, r * 0.5, C.pathSh, ' opacity="0.6"') + ell(x, y, r, r * 0.62, C.pebble, OLs(C.pebbleSh, 0.8)) + ell(x - r * 0.3, y - r * 0.22, r * 0.35, r * 0.18, '#FFFFFF', ' opacity="0.55"');
// a little straw strand lying on the ground / blown
const strawD = (x, y, L, a) => { const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180); return `M${f(x)} ${f(y)}Q${f(x + c * L * 0.5 - s * 2)} ${f(y + s * L * 0.5 + c * 2)} ${f(x + c * L)} ${f(y + s * L)}`; };
const sparkles = (list, col, a = 0.9) => list.map(([x, y, s]) => wrap(x, s, X => P(star4(X, y, s), col, ` opacity="${a}"`))).join('');

// ---------------- FAR: hazy back hills, patchwork hill with farmhouse + windmill, a low hedge band (0 0 1200 420) ----------------
const FAR_R0 = x => 214 + wave([[14, 2, 0.3], [9, 3, 1.2], [5, 7, 2.1]])(x);
const FAR_R1 = x => 264 + wave([[12, 2, 1.9], [8, 3, 0.4], [4, 7, 1.0]])(x);   // ≤ 288 → opaque from y 296
const FAR_R2 = x => 336 + wave([[6, 3, 0.7], [4, 5, 2.4], [2, 11, 0.9]])(x);
const FIELD_COLS = [0, 34, -22, 18, -30, 10, 26, -14];   // column offsets (8 × 150 = 1200, periodic)
function patchwork(C, ridge, seed) {
  const depths = [0, 10, 24, 42, 66, 100, 150], skew = 0.7, cols = 8, rowsN = depths.length - 1;
  const colX = i => 150 * i + FIELD_COLS[((i % cols) + cols) % cols];
  const FC = [C.field, C.field2, C.field3, C.field4, C.field5, C.hill];
  const pt = (xc, d) => { const x = xc + skew * d * (xc > 600 ? -1 : 1) * 0; return [xc + skew * d * 0.5, ridge(xc + skew * d * 0.5) + d]; };
  let o = '', hedges = '';
  for (let i = -1; i <= cols; i++) for (let r = 0; r < rowsN; r++) {
    const x0 = colX(i), x1 = colX(i + 1), d0 = depths[r], d1 = depths[r + 1];
    const top = [], bot = [];
    for (let k = 0; k <= 6; k++) { const t = k / 6, x = x0 + (x1 - x0) * t; top.push([x + skew * d0 * 0.5, ridge(x + skew * d0 * 0.5) + d0]); bot.push([x + skew * d1 * 0.5, ridge(x + skew * d1 * 0.5) + d1]); }
    const idx = ((i % cols) + cols) % cols, col = FC[Math.floor(hsh(idx * 7 + r * 13 + seed) * FC.length)];
    o += P(poly(top.concat(bot.reverse())), col);
    if (hsh(idx * 3 + r * 5 + seed) > 0.55 && r > 0) {   // furrow stripes
      let d = ''; for (let q = 1; q < 4; q++) { const dd = d0 + (d1 - d0) * q / 4; d += line(Array.from({ length: 7 }, (_, k) => { const x = x0 + (x1 - x0) * k / 6; return [x + skew * dd * 0.5, ridge(x + skew * dd * 0.5) + dd]; })); }
      o += strokeP(d, C.furrow, 0.9, ' opacity="0.55"');
    }
  }
  for (let r = 1; r < rowsN; r++) hedges += line(Array.from({ length: 111 }, (_, k) => { const x = -60 + k * 12; return [x + skew * depths[r] * 0.5, ridge(x + skew * depths[r] * 0.5) + depths[r]]; }));
  for (let i = 0; i <= cols; i++) { const x = colX(i); hedges += line(depths.map(d => [x + skew * d * 0.5, ridge(x + skew * d * 0.5) + d])); }
  o += strokeP(hedges, C.hedge, 2.2, ' opacity="0.85"');
  return o;
}
function far(m) {
  const C0 = pal('far0', m), C1 = pal('far1', m), C2 = pal('far2', m);
  let o = '';
  // back hills: soft, very hazy, with tiny tree dots along the crest
  o += P(bandD(FAR_R0, 420), C0.hill) + strokeP(edgeLine(FAR_R0, 1.5), C0.hillLt, 3, ' opacity="0.8"');
  for (let x = 20; x < W; x += 46) { const y = FAR_R0(x) + 5 + hsh(x) * 6; o += wrap(x, 8, X => circ(X, y, 4 + hsh(x + 1) * 3, C0.hillSh, ' opacity="0.8"')); }
  // patchwork hill
  const hillD = bandD(FAR_R1, 420);
  o += `<clipPath id="fh"><path d="${hillD}"/></clipPath>` + P(hillD, C1.hill) + `<g clip-path="url(#fh)">${patchwork(C1, FAR_R1, 3)}</g>`;
  o += strokeP(edgeLine(FAR_R1, 1.2), C1.hillLt, 2.6, ' opacity="0.9"');
  // poplar rows + tree clumps on the hill
  for (const [x0, n] of [[70, 4], [410, 3], [640, 5], [1090, 3]]) for (let i = 0; i < n; i++) { const x = x0 + i * 11, b = FAR_R1(x) + 8; o += wrap(x, 8, X => poplar(X, b, 20 + hsh(x) * 8, C1.tree, C1.treeSh)); }
  for (const x of [300, 520, 780, 1010]) { const b = FAR_R1(x) + 16; o += wrap(x, 20, X => tinyTree(X - 9, b, 7, C1) + tinyTree(X + 4, b + 2, 8.5, C1) + tinyTree(X + 15, b - 1, 6, C1)); }
  // farmhouse + windmill landmarks
  o += wrap(196, 40, X => tinyTree(X + 32, FAR_R1(196) + 24, 9, C1) + farmhouse(X, FAR_R1(196) + 24, 0.95, C1));
  const wa = m === 'breezy' ? 28 : m === 'rain' ? 8 : 14;
  o += wrap(900, 50, X => windmill(X, FAR_R1(900) + 28, 56, wa, C1));
  // low hedge band in front (meadows + a hedgerow), opaque to the bottom
  o += P(bandD(FAR_R2, 420), C2.meadowLt);
  o += P(bandD(x => FAR_R2(x) + 26, 420), C2.hill, ' opacity="0.7"');
  for (let x = 0; x < W; x += 30) { const y = FAR_R2(x) + 1; o += wrap(x, 18, X => circ(X, y, 9 + hsh(x + 5) * 5, C2.hedge)); }
  o += strokeP(edgeLine(FAR_R2, 4), C2.hedgeSh, 5, ' opacity="0.6"');
  for (const x of [120, 470, 735, 1005]) { const b = FAR_R2(x) + 4; o += wrap(x, 20, X => roundTree(X, b, 36 + hsh(x) * 10, C2, x, { ol: false, shadow: false })); }
  return svg(W, 420, o);
}

// ---------------- MID: meadow with orchard trees, silo + shed, haystacks, round bales, fence, pond, track (0 0 1200 360) ----------------
const MID_OPAQUE = 230;
const MID_EDGE = x => 214 + wave([[6, 2, 0.8], [4, 5, 2.2], [2, 11, 0.3]])(x);   // ≤ 226
const FENCE_Y = 246;   // top rail; posts every 60 px
const TRACK = [[470, 212], [482, 246], [520, 300], [560, 362]];
function mid(m) {
  const C = pal('mid0', m), N = pal('mid1', m);
  let o = '';
  // trees / silo / haystacks standing on the meadow edge (drawn first; the meadow hides their feet)
  for (const [x, s, fr] of [[64, 1.0, 5], [128, 0.78, 4], [1010, 0.92, 5], [1074, 1.1, 6], [1142, 0.74, 3]]) o += wrap(x, 50, X => roundTree(X, MID_EDGE(x) + 8, 104 * s, C, x, { fruit: fr }));
  o += wrap(318, 40, X => silo(X, MID_EDGE(318) + 6, 38, 96, C));
  o += wrap(366, 30, X => shed(X, MID_EDGE(366) + 6, 42, 30, C));
  o += wrap(760, 30, X => roundTree(X, MID_EDGE(760) + 8, 124, C, 760, {}));
  // the meadow
  o += `<linearGradient id="mg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.meadowLt}"/><stop offset="0.5" stop-color="${C.meadow}"/><stop offset="1" stop-color="${N.meadow}"/></linearGradient>`;
  o += P(bandD(MID_EDGE, 360), 'url(#mg)');
  o += strokeP(edgeLine(MID_EDGE, 1.5), C.grassLt, 3);
  o += P(bandD(x => MID_EDGE(x) + 44 + wave([[5, 2, 1.1], [3, 4, 0.2]])(x), 360), N.meadowSh, ' opacity="0.22"');   // mown stripes
  o += P(bandD(x => 300 + wave([[6, 2, 2.6], [3, 5, 0.9]])(x), 360), N.meadowSh, ' opacity="0.18"');
  o += P(bandD(x => 318 + wave([[6, 2, 2.6], [3, 5, 0.9]])(x), 360), N.meadowLt, ' opacity="0.25"');
  for (const [x, y] of [[612, 236], [644, 240]]) o += wrap(x, 30, X => haystack(X, y, 40, C));
  // the farm track (pale, fading down)
  const tl = spline(TRACK, [12, 20, 46, 80], 10), L = [], R = [];
  tl.forEach(([x, y, w]) => { L.push([x - w / 2, y]); R.push([x + w / 2, y]); });
  o += P(poly(L.concat(R.reverse())), N.path, ' opacity="0.9"');
  o += strokeP(line(tl.map(([x, y, w]) => [x - w * 0.18, y])) + line(tl.map(([x, y, w]) => [x + w * 0.18, y])), N.pathSh, 1.6, ' opacity="0.6"');
  // round bales in the field behind the fence
  for (const [x, y, r, fc] of [[196, 252, 13, 1], [232, 248, 10, 1], [860, 254, 14, -1], [902, 249, 10, -1]]) o += wrap(x, 30, X => bale(X, y, r, C, fc));
  // the post-and-rail fence (gap where the track crosses)
  const posts = []; for (let x = 30; x < W; x += 60) posts.push(x);
  const rail = (y0, t) => { let d = ''; for (const x of posts) { if (x === 450) continue; const xa = x, xb = x + 60, ya = y0 + Math.sin(x * 0.02) * 0.6, yb = y0 + Math.sin(xb * 0.02) * 0.6; d += `M${f(xa)} ${f(ya)}L${f(xb)} ${f(yb)}`; } return d + `M-30 ${f(y0)}L30 ${f(y0)}`; };
  for (const y of [FENCE_Y + 2, FENCE_Y + 14]) { o += strokeP(rail(y), C.ol, 6.4); o += strokeP(rail(y), N.wood, 4); o += strokeP(rail(y - 0.8), N.woodLt, 1.2, ' opacity="0.8"'); }
  for (const x of posts) o += wrap(x, 6, X => rect(X - 3.5, FENCE_Y - 4, 7, 30, N.wood, 1.5, OLs(C.ol, 1.3)) + rect(X - 3.5, FENCE_Y - 4, 3, 30, N.woodLt, 1, ' opacity="0.6"'));
  // the pond (in front of the fence)
  const px = 700, py = 312;
  o += ell(px, py + 2, 108, 24, N.meadowSh, ' opacity="0.7"');
  o += ell(px, py, 100, 19, N.water, OLs(mix(N.waterDk, N.ol, 0.3), 1.6));
  o += ell(px - 8, py - 5, 84, 11, N.waterLt, ' opacity="0.7"');
  o += strokeP(`M${px - 60} ${py + 4}q14 -3 28 0M${px + 10} ${py + 8}q16 -3 30 0M${px + 30} ${py - 6}q12 -2 22 0`, '#FFFFFF', 1.6, ' opacity="0.75"');
  o += ell(px + 52, py + 2, 11, 4, N.pad, OLs(mix(N.pad, N.ol, 0.4), 1)) + ell(px + 68, py + 7, 8, 3, N.pad, OLs(mix(N.pad, N.ol, 0.4), 1));
  if (m === 'rain') for (const [dx, dy, r] of [[-50, 2, 9], [20, -4, 7], [60, 6, 6], [-10, 8, 5]]) o += ell(px + dx, py + dy, r, r * 0.3, 'none', ` stroke="#FFFFFF" stroke-width="1.2" opacity="0.7"`);
  for (const [x, h, lean] of [[606, 30, -3], [614, 38, 0], [622, 26, 3], [784, 34, 2], [792, 26, 5]]) {
    o += strokeP(`M${x} ${py}Q${x + lean * 0.5} ${py - h * 0.5} ${x + lean} ${py - h}`, N.reed, 2.2);
    if (h > 29) o += `<path d="M${f(x + lean * 0.9)} ${f(py - h + 2)}l0 -9" stroke="${N.cattail}" stroke-width="4.4" stroke-linecap="round"/>`;
  }
  // grass tufts + daisies along the front meadow
  const bend = m === 'breezy' ? 7 : 1.5;
  TB = {};
  for (let x = 14; x < W; x += 37) { const y = 284 + hsh(x) * 60; if (Math.abs(x - px) < 120 && Math.abs(y - py) < 30) continue; o += wrap(x, 8, X => tuft(X, y, 8 + hsh(x + 2) * 5, bend, N.grassDk, 1.4)); }
  for (let x = 40; x < W; x += 83) { const y = 290 + hsh(x + 9) * 55; if (Math.abs(x - px) < 120 && Math.abs(y - py) < 30) continue; o += wrap(x, 5, X => daisy(X, y, 4, N)); }
  o += tuftFlush();
  if (m === 'breezy') for (const [x, y, a] of [[150, 150, -10], [420, 120, 8], [880, 170, -20], [1120, 110, 14]]) o += strokeP(strawD(x, y, 14, a), N.hayLt, 2.2, ' opacity="0.9"');
  if (m === 'rain' || m === 'rainbow') o += strokeP(edgeLine(MID_EDGE, 6), '#FFFFFF', 1.4, ` opacity="${m === 'rain' ? 0.35 : 0.5}"`);
  if (m === 'rainbow') o += sparkles([[96, 300, 5], [420, 320, 4], [980, 296, 5], [1160, 330, 4], [700, 300, 6]], '#FFFFFF');
  return svg(W, 360, o, symDefs(N), true);
}

// ---------------- GROUND: soft grass yard with a dirt path, clover, daisies, pebbles (0 0 1200 260) ----------------
const G_EDGE = x => 40 + wave([[2, 3, 0.5], [1.5, 7, 1.1], [1, 13, 2]])(x);   // ≤ 44.5
const P_TOP = x => 104 + wave([[5, 2, 0.3], [3, 5, 1.0]])(x);
const P_BOT = x => 150 + wave([[5, 2, 0.5], [2, 6, 2.0]])(x);
function ground(m) {
  const C = pal('ground', m);
  const fill = GROUND_FILL_OF(m);
  let o = `<linearGradient id="gg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(C.grassLt, C.meadow, 0.45)}"/><stop offset="0.28" stop-color="${C.meadow}"/><stop offset="0.7" stop-color="${mix(C.meadow, C.meadowSh, 0.5)}"/><stop offset="0.85" stop-color="${fill}"/><stop offset="1" stop-color="${fill}"/></linearGradient>`;
  o += P(bandD(G_EDGE, 260), 'url(#gg)');
  o += strokeP(edgeLine(G_EDGE, 2), '#FFFFFF', 2.4, ' opacity="0.35"');
  // the dirt path
  const pathD = (() => { const pts = []; for (let x = 0; x <= W; x += 6) pts.push([x, P_TOP(x)]); for (let x = W; x >= 0; x -= 6) pts.push([x, P_BOT(x)]); return poly(pts); })();
  o += P(pathD, C.path);
  o += `<clipPath id="pc"><path d="${pathD}"/></clipPath><g clip-path="url(#pc)">`;
  o += P(bandD(x => P_BOT(x) - 9, 260), C.pathSh, ' opacity="0.55"');
  o += strokeP(edgeLine(x => (P_TOP(x) + P_BOT(x)) / 2 - 2), C.pathLt, 14, ' opacity="0.7"');
  o += strokeP(edgeLine(x => P_TOP(x) + 14) + edgeLine(x => P_BOT(x) - 16), C.pathSh, 2, ' opacity="0.5"');
  for (let x = 10; x < W; x += 41) { const y = P_TOP(x) + 8 + hsh(x + 3) * (P_BOT(x) - P_TOP(x) - 16); o += wrap(x, 6, X => pebble(X, y, 2 + hsh(x) * 2.6, C)); }
  if (m === 'rain' || m === 'rainbow') {   // puddles on the path: sky reflection, a bright rim, a ring
    const list = m === 'rain' ? [[150, 30], [520, 24], [880, 34], [1110, 18]] : [[300, 22], [930, 26]];
    for (const [x, rx] of list) { const y = (P_TOP(x) + P_BOT(x)) / 2 + 4; o += wrap(x, rx + 4, X => ell(X, y, rx, rx * 0.28, C.puddle, OLs(C.pathSh, 1.4)) + ell(X - rx * 0.2, y - rx * 0.08, rx * 0.55, rx * 0.1, C.puddleLt, ' opacity="0.9"') + (m === 'rain' ? ell(X + rx * 0.3, y + 1, rx * 0.25, rx * 0.08, 'none', ' stroke="#FFFFFF" stroke-width="1" opacity="0.8"') : P(star4(X + rx * 0.4, y - 3, 4), '#FFFFFF'))); }
  }
  o += '</g>';
  o += strokeP(edgeLine(P_TOP, -1), C.grassDk, 2, ' opacity="0.45"') + strokeP(edgeLine(P_BOT, 1), C.grassDk, 2, ' opacity="0.35"');
  // path-edge grass fringe
  const bend = m === 'breezy' ? 6 : 1;
  TB = {};
  for (let x = 8; x < W; x += 23) { o += wrap(x, 8, X => tuft(X, P_TOP(x) + 2, 6 + hsh(x) * 4, bend, C.meadowSh, 1.4)); if (hsh(x + 7) > 0.5) o += wrap(x + 11, 8, X => tuft(X, P_BOT(x + 11) + 3, 6 + hsh(x + 1) * 4, bend, C.grassDk, 1.4)); }
  // tufts poking above the edge + clover + daisies in the top band
  for (let x = 6; x < W; x += 29) o += wrap(x, 8, X => tuft(X, G_EDGE(x) + 3, 9 + hsh(x + 4) * 7, bend * 1.3, C.meadowSh, 1.8));
  for (let x = 30; x < W; x += 71) { const y = 60 + hsh(x + 11) * 32; o += wrap(x, 12, X => clover(X, y, 4.4, C) + clover(X + 8, y + 3, 3.6, C) + clover(X - 6, y + 5, 3.2, C)); }
  for (let x = 52; x < W; x += 97) { const y = 58 + hsh(x + 21) * 34; o += wrap(x, 14, X => tuft(X, y + 4, 8, bend, C.grassDk) + daisy(X, y, 5, C) + daisy(X + 11, y + 6, 4, C)); }
  for (let x = 20; x < W; x += 89) { const y = 170 + hsh(x + 31) * 36; o += wrap(x, 14, X => clover(X, y, 4.6, C) + daisy(X + 14, y - 2, 4.6, C) + tuft(X + 6, y + 6, 8, bend, C.grassDk)); }
  for (let x = 66; x < W; x += 113) { const y = 75 + hsh(x + 41) * 18; o += wrap(x, 6, X => pebble(X, y, 2.6, C)); }
  o += tuftFlush();
  if (m === 'breezy') for (const [x, y, a] of [[90, 80, -8], [260, 178, 12], [470, 70, 4], [700, 190, -14], [930, 82, 18], [1130, 175, -4]]) o += wrap(x, 16, X => strokeP(strawD(X, y, 16, a), C.haySh, 3) + strokeP(strawD(X, y, 16, a), C.hayLt, 1.6));
  if (m === 'rain') o += strokeP(edgeLine(G_EDGE, 8), '#FFFFFF', 1.6, ' opacity="0.3"');
  if (m === 'rainbow' || m === 'rain') o += sparkles(m === 'rain' ? [[220, 70, 3], [760, 80, 3], [1040, 66, 3]] : [[110, 66, 5], [420, 78, 4], [640, 62, 5], [1000, 74, 4], [1180, 190, 4], [350, 185, 4]], '#FFFFFF', m === 'rain' ? 0.6 : 0.9);
  return svg(W, 260, o, symDefs(C), true);
}
function GROUND_FILL_OF(m) { const C = pal('ground', m); return mix(C.meadowSh, C.meadow, 0.3); }
const GROUND_FILL = Object.fromEntries(MOODS.map(m => [m, GROUND_FILL_OF(m)]));

// ---------------- sky props ----------------
function sun() {
  const defs = rg('sg', [[0, '#FFF8DA', 0.9], [0.4, '#FFF3C8', 0.45], [1, '#FFF3C8', 0]]) + rg('sd', [[0, '#FFFCEE'], [0.6, '#FFF2C2'], [1, '#FCE49E']]);
  let o = circ(100, 100, 99, 'url(#sg)');
  for (let i = 0; i < 12; i++) { const a = i * 30 * Math.PI / 180, r0 = 52, r1 = i % 2 ? 66 : 74; o += strokeP(`M${f(100 + Math.cos(a) * r0)} ${f(100 + Math.sin(a) * r0)}L${f(100 + Math.cos(a) * r1)} ${f(100 + Math.sin(a) * r1)}`, '#FCE6A8', 7, ' opacity="0.85"'); }
  o += circ(100, 100, 42, 'url(#sd)', ' stroke="#F1D287" stroke-width="3"');
  o += ell(86, 84, 13, 7, '#FFFFFF', ' opacity="0.75" transform="rotate(-30 86 84)"');
  return svg(200, 200, o, defs);
}
function moon() {   // kept for old callers (unused): a pale disc with a soft glow
  const defs = rg('mg', [[0, '#FFFFFF', 0.7], [0.45, '#F8F6EE', 0.25], [1, '#F8F6EE', 0]]);
  return svg(200, 200, circ(100, 100, 99, 'url(#mg)') + circ(100, 100, 38, '#FBF8EE', ' stroke="#E4DCC6" stroke-width="3"') + circ(86, 90, 7, '#EFE8D6') + circ(112, 112, 5, '#EFE8D6'), defs);
}
// soft round cumulus clouds (300 × 160), a faint warm-grey belly
function cloud(i) {
  const shapes = [
    [[78, 102, 40], [126, 78, 52], [182, 86, 46], [226, 106, 34], [150, 112, 44], [104, 116, 30]],
    [[70, 108, 30], [112, 90, 42], [160, 76, 50], [208, 96, 38], [244, 112, 24], [150, 116, 36]],
    [[50, 112, 20], [86, 102, 28], [128, 94, 34], [174, 96, 32], [216, 104, 26], [252, 112, 18], [150, 116, 26]],
  ][i];
  const flat = i === 2 ? 122 : 130, xs = shapes.map(q => q[0]), x0 = Math.min(...xs), x1 = Math.max(...xs);
  const clip = `<clipPath id="cc${i}"><rect x="${x0 - 60}" y="-20" width="${x1 - x0 + 120}" height="${flat + 20}" rx="18"/></clipPath>`;
  const body = (dy, col) => shapes.map(([x, y, r]) => circ(x, y + dy, r, col)).join('');
  let o = clip + `<g clip-path="url(#cc${i})">` + body(0, '#DCE3E6') + body(-7, '#FFFFFF') + '</g>';
  o += shapes.slice(1, 3).map(([x, y, r]) => ell(x - r * 0.3, y - r * 0.5, r * 0.4, r * 0.18, '#FFFFFF', ' opacity="0.9"')).join('');
  return svg(300, 160, o);
}
// soft pastel rainbow (1000 × 500): centre (500, 500), outer radius 490, inner ≈ 382; the bands fade toward the open bottom
function rainbow() {
  const bands = ['#F6B2B0', '#F8CDA0', '#F6E6A2', '#C6E4B6', '#B4D6EE', '#CDBFE8'];
  const bw = 18;
  let o = '', R = 490;
  o += strokeP(`M${500 - R + 3} 500A${R - 3} ${R - 3} 0 0 1 ${500 + R - 3} 500`, '#FFFFFF', 6, ' opacity="0.7"');
  bands.forEach((c, i) => { const r = R - 6 - bw * (i + 0.5); o += `<path d="M${f(500 - r)} 500A${f(r)} ${f(r)} 0 0 1 ${f(500 + r)} 500" fill="none" stroke="${c}" stroke-width="${bw + 0.6}"/>`; });
  const rIn = R - 6 - bw * 6 - 3;
  o += strokeP(`M${f(500 - rIn)} 500A${f(rIn)} ${f(rIn)} 0 0 1 ${f(500 + rIn)} 500`, '#FFFFFF', 6, ' opacity="0.55"');
  const defs = lg('rf', 0, 0, 0, 1, [[0, '#FFFFFF'], [0.55, '#FFFFFF'], [1, '#FFFFFF', 0]]) + '<mask id="rm"><rect width="1000" height="500" fill="url(#rf)"/></mask>';
  return svg(1000, 500, `<g mask="url(#rm)">${o}</g>`, defs);
}

// Toto's seat (env/log.svg keeps its name): a round HAY BALE lying on its side (axis left–right), its round end with the
// straw spiral facing the viewer on the left, two sage twine bands, loose straw ends and a few strands on the grass.
// Seat top centre (160, 34) (the bale's top curve y ≈ 22..30 over x 64..256), bottom y ≈ 128.
function log() {
  const hay = '#E9C978', haySh = '#C9A55A', hayLt = '#F5DFA0', hayDk = '#A8843F', twine = '#8FBF8A', twineSh = '#6E9E6A', ol = INK;
  let o = ell(166, 128, 136, 9, INK, ' opacity="0.16"');
  // body (cylinder side) from the round end (x ≈ 92) to the right, top at y ≈ 24
  const body = 'M92 24L238 24C262 24 276 50 276 76C276 102 262 126 238 126L92 126Z';
  o += P(body, hay, ` stroke="${ol}" stroke-width="5" stroke-linejoin="round"`);
  o += `<clipPath id="lc"><path d="${body}"/></clipPath><g clip-path="url(#lc)">`;
  o += P('M92 92L290 92L290 140L92 140Z', haySh, ' opacity="0.55"');
  o += P('M92 24L290 24L290 44L92 44Z', hayLt, ' opacity="0.75"');
  // straw texture: short horizontal dashes
  const r = rng(11); let d = '';
  for (let i = 0; i < 70; i++) { const x = 100 + r() * 170, y = 30 + r() * 92, L = 8 + r() * 14; d += `M${f(x)} ${f(y)}q${f(L / 2)} ${f(r() * 2 - 1)} ${f(L)} 0`; }
  o += strokeP(d, hayDk, 1.6, ' opacity="0.45"');
  let d2 = ''; for (let i = 0; i < 30; i++) { const x = 100 + r() * 160, y = 30 + r() * 50, L = 8 + r() * 10; d2 += `M${f(x)} ${f(y)}q${f(L / 2)} -1 ${f(L)} 0`; }
  o += strokeP(d2, '#FFF3C8', 1.6, ' opacity="0.7"');
  // twine bands
  for (const x of [150, 214]) o += `<path d="M${x} 20L${x} 130" stroke="${twineSh}" stroke-width="9"/><path d="M${x - 1.5} 20L${x - 1.5} 130" stroke="${twine}" stroke-width="5"/>`;
  o += '</g>';
  // round end (ellipse) with the spiral
  o += ell(92, 75, 32, 51, hayLt, ` stroke="${ol}" stroke-width="5"`);
  o += ell(96, 80, 24, 40, hay, ' opacity="0.6"');
  // one continuous rolled-straw spiral (visual QA P3: concentric rings read as tree rings)
  let sp = 'M92 75';
  for (let i = 1; i <= 140; i++) { const t = i / 140 * 3.6 * Math.PI * 2, k = t / (3.6 * Math.PI * 2); sp += `L${f(92 + 27 * k * Math.cos(t))} ${f(75 + 44 * k * Math.sin(t))}`; }
  o += strokeP(sp, haySh, 2.6, ' opacity="0.9"');
  o += strokeP('M80 50q-4 10 -2 20M104 96q4 -8 3 -18M74 92q6 6 14 8', hayDk, 1.8, ' opacity="0.6"');
  // loose straw ends poking out of the outline
  o += strokeP('M112 24l-6 -10M176 24l3 -11M232 26l8 -9M276 70l11 -4M272 104l10 5M66 60l-10 -4M72 112l-9 7M200 126l4 8', hayDk, 3.6);
  o += strokeP('M112 24l-6 -10M176 24l3 -11M232 26l8 -9M276 70l11 -4M272 104l10 5M66 60l-10 -4M72 112l-9 7M200 126l4 8', hayLt, 1.8);
  // a few strands lying on the grass
  o += strokeP('M30 128q14 -4 28 -1M258 130q16 -5 32 -2M286 124q8 -6 18 -4', hayDk, 3.2) + strokeP('M30 128q14 -4 28 -1M258 130q16 -5 32 -2M286 124q8 -6 18 -4', hayLt, 1.6);
  return svg(320, 140, o);
}

// ---------------- particles (0 0 32 32 unless noted) ----------------
const S = (b, d = '') => svg(32, 32, b, d);
const PARTICLES = {
  // ---- farm weather ----
  // a short hay strand (32 × 32, lies along the diagonal, ends slightly frayed)
  straw: () => S(strokeP('M4 24Q15 15 28 8', '#B08E4C', 4.4) + strokeP('M4 24Q15 15 28 8', '#F2D58A', 2.4) + strokeP('M24 10l4 -5M22 11.5l6 0', '#B08E4C', 1.6) + strokeP('M8 21q6 -4 10 -7', '#FFF3C8', 1, ' opacity="0.9"')),
  // a small green leaf
  leaf: () => S(P(leafD(16, 29, 26, 17, 18), '#9CCB84', ' stroke="#5E8C4E" stroke-width="1.4" stroke-linejoin="round"') + strokeP('M16 29Q18 18 24 6', '#6F9A5E', 1.2) + P(leafD(15, 25, 10, 5, 10), '#C2E0A8', ' opacity="0.7"')),
  // a white daisy petal (long oval, cream base)
  petal: () => S(`<path d="M16 29C11 24 10 14 12 8C13 4 19 4 20 8C22 14 21 24 16 29Z" fill="#FFFDF6" stroke="#CFC6B0" stroke-width="1.2" stroke-linejoin="round"/>` + strokeP('M16 26L16 10', '#ECE4D0', 1.1) + ell(14.2, 11, 1.4, 3, '#FFFFFF')),
  // a warm golden glint
  glint: () => S(circ(16, 16, 10, '#FFF8E2', ' opacity="0.6"') + P(star4(16, 16, 14, 0.16), '#FFFFFF', ' stroke="#E2C27A" stroke-width="1.1" stroke-linejoin="round"') + P(star4(16, 16, 6, 0.2), '#FFFFFF', ' transform="rotate(45 16 16)"') + circ(16, 16, 2.4, '#FFFFFF')),
  // a raindrop streak (12 × 48), falling DOWN
  rain: () => svg(12, 48, P('M6 2C6.8 14 8.6 30 8.6 40A2.6 2.6 0 0 1 3.4 40C3.4 30 5.2 14 6 2Z', 'url(#rn)', ' stroke="#7F9CB2" stroke-width="0.9" stroke-opacity="0.9"') + circ(5.2, 40, 0.9, '#FFFFFF', ' opacity="0.9"'), lg('rn', 0, 0, 0, 1, [[0, '#E2EEF5', 0.1], [0.5, '#A8C2D4', 0.9], [1, '#F4FAFD', 1]])),
  // a fat drop (24 × 32) falling from the barn eaves
  drip: () => svg(24, 32, P('M12 2C14 9 21 15 21 21A9 9 0 0 1 3 21C3 15 10 9 12 2Z', '#DCEEF7', ' stroke="#8AAFC6" stroke-width="1.5"') + P('M8 19Q8 15 11 12', 'none', ' stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"') + circ(15.5, 24, 1.6, '#FFFFFF', ' opacity="0.8"')),
  // 4-point twinkle with a thin pale-gold edge
  sparkle: () => S(circ(16, 16, 9, '#FFF6DC', ' opacity="0.55"') + `<path d="M16 2Q18 14 30 16Q18 18 16 30Q14 18 2 16Q14 14 16 2Z" fill="#FFFFFF" stroke="#E4C680" stroke-width="1.1" stroke-linejoin="round"/>` + circ(16, 16, 3, '#FFF4D2')),
  star: () => S(`<path d="M16 3L19.8 11.2L28.4 12.2L22 18.2L23.7 27L16 22.6L8.3 27L10 18.2L3.6 12.2L12.2 11.2Z" fill="#FFE08A" stroke="#D3A245" stroke-width="1.8" stroke-linejoin="round"/><path d="M12.5 13.5L15 9" stroke="#FFF3C6" stroke-width="2" stroke-linecap="round"/>`),
  // warm hay-dust puff (#F3E2B8) with a few straw bits
  puff: () => S(`<path d="M5 22a6 6 0 0 1 3-10a7 7 0 0 1 13-2.5a6 6 0 0 1 5 10a5 5 0 0 1-5 6.5H10a5 5 0 0 1-5-4Z" fill="#E2CC98" opacity="0.85" transform="translate(0 1.5)"/><path d="M5 22a6 6 0 0 1 3-10a7 7 0 0 1 13-2.5a6 6 0 0 1 5 10a5 5 0 0 1-5 6.5H10a5 5 0 0 1-5-4Z" fill="#F3E2B8" opacity="0.95"/>`
    + ell(13, 13, 3.4, 1.8, '#FBF2DA') + strokeP('M2 10l4 2M26 4l3 3M27 27l3 -2M3 28l4 -1', '#C9A55A', 1.4) + [[17, 3, 1.4], [30, 16, 1.2]].map(([x, y, r]) => circ(x, y, r, '#EED9A6')).join('')),
  // tiny gingham flag (a) / tiny daisy (b) — white/grey so the renderer can tint them
  confetti_a: () => S(`<clipPath id="ca"><path d="M7 5L28 11L9 27Z"/></clipPath><path d="M7 5L28 11L9 27Z" fill="#FFFFFF"/><g clip-path="url(#ca)" fill="#D2D2D2" opacity="0.85">`
    + [0, 1, 2, 3, 4, 5].map(i => rect(6 + i * 4, 3, 2, 26, '#D2D2D2') + rect(5, 4 + i * 4, 24, 2, '#D2D2D2')).join('') + '</g>'
    + P('M7 5L28 11L9 27Z', 'none', ' stroke="#BDBDBD" stroke-width="1.2" stroke-linejoin="round"') + strokeP('M6 4L5 29', '#A8A8A8', 1.8)),
  confetti_b: () => S(blossom(16, 16, 15, '#FFFFFF', '#CFCFCF', ' stroke="#CFCFCF" stroke-width="1"') + circ(16, 16, 4.6, '#D8D8D8', ' stroke="#B8B8B8" stroke-width="0.9"')),
  // golden glitter (the 'bubbles' burst) / warm pollen mote
  bubble: () => S(circ(16, 16, 15, 'url(#bb)') + P(star4(16, 16, 11, 0.16), '#FFFFFF', ' stroke="#E2C27A" stroke-width="1" stroke-linejoin="round"') + circ(16, 16, 3, '#FFFFFF', ' stroke="#EAD39A" stroke-width="0.8"'), rg('bb', [[0, '#FFF8E2', 0.9], [0.35, '#FBEFC8', 0.45], [1, '#FBEFC8', 0]])),
  pollen: () => S(circ(16, 16, 15, 'url(#p)') + circ(16, 16, 3.6, '#FFF6D6') + circ(15, 15, 1.4, '#FFFFFF'), rg('p', [[0, '#FFF6D8', 0.95], [0.3, '#F8E8B0', 0.45], [1, '#F8E8B0', 0]])),
  // ---- kept (unused by the farm weathers) so old weather tables still load ----
  snow: () => S(circ(16, 16, 14, 'url(#sn)') + circ(16, 16, 5.4, '#FFFFFF', ' stroke="#C9DDEB" stroke-width="1"'), rg('sn', [[0, '#FFFFFF', 0.9], [0.5, '#F2F8FC', 0.35], [1, '#F2F8FC', 0]])),
  drift: () => svg(64, 16, P('M2 9Q24 4 50 5.5Q61 6 61 9Q61 12 50 12Q26 12.5 2 9Z', 'url(#dr)', ' stroke="#D8CBA8" stroke-width="0.8" stroke-opacity="0.8"') + ell(52, 8.6, 7, 3, '#FFFFFF', ' opacity="0.95"'), lg('dr', 0, 0, 1, 0, [[0, '#FFFFFF', 0.1], [0.5, '#FBF4E2', 0.85], [1, '#FFFFFF', 1]])),
  flake: () => S(strokeP(flakeD(16, 16, 13), '#8DB0C8', 4.2) + strokeP(flakeD(16, 16, 13), '#FFFFFF', 2.2) + circ(16, 16, 3, '#FFFFFF', ' stroke="#8DB0C8" stroke-width="1"')),
  petal_a: () => S(`<path d="M16 29C11 24 10 14 12 8C13 4 19 4 20 8C22 14 21 24 16 29Z" fill="#FFFDF6" stroke="#CFC6B0" stroke-width="1.2" stroke-linejoin="round"/>`),
  petal_b: () => S(blossom(16, 16, 15, '#FFFDF6', '#F2C94C', ' stroke="#CFC6B0" stroke-width="1.1"') + circ(16, 16, 4.4, '#F2C94C', ' stroke="#C9A040" stroke-width="0.9"')),
  leaf_a: () => S(P(leafD(16, 30, 28, 20, 0), '#9CC388', ' stroke="#5F8A52" stroke-width="1.4" stroke-linejoin="round"') + strokeP('M16 29L16 6', '#6F9A5E', 1.2)),
  leaf_b: () => S(P(leafD(16, 30, 28, 20, 0), '#E4C478', ' stroke="#A98A3E" stroke-width="1.4" stroke-linejoin="round"') + strokeP('M16 29L16 6', '#BF9E4E', 1.2)),
  mist: () => svg(64, 40, ell(32, 22, 31, 16, 'url(#mi)') + ell(24, 20, 16, 11, 'url(#mi)') + ell(42, 18, 15, 10, 'url(#mi)'), rg('mi', [[0, '#FFFFFF', 0.9], [0.5, '#FFFFFF', 0.45], [1, '#FFFFFF', 0]])),
  dew: () => S(circ(16, 16, 12, 'url(#dw)') + P('M16 9C17 12 20 14.5 20 17.5A4 4 0 0 1 12 17.5C12 14.5 15 12 16 9Z', '#EAF6FA', ' stroke="#9CC3D2" stroke-width="1"') + P(star4(22, 9, 5), '#FFFFFF'), rg('dw', [[0, '#FFFFFF', 0.6], [1, '#FFFFFF', 0]])),
  plankton: () => S(circ(16, 16, 6, '#FFFFFF', ' opacity="0.9"') + circ(16, 16, 12, 'url(#pk)'), rg('pk', [[0, '#FFFFFF', 0.6], [1, '#FFFFFF', 0]])),
  firefly: () => S(circ(16, 16, 16, 'url(#ff)') + circ(16, 16, 4.6, '#FFFBE0') + circ(16, 16, 2.4, '#FFFFFF'), rg('ff', [[0, '#FFF6C8', 0.95], [0.3, '#FFEFB0', 0.5], [1, '#FFEFB0', 0]])),
  dragonfly_s: () => svg(64, 64, P(leafD(32, 34, 24, 12, -70), '#E8F2F4', ' stroke="#9CB8C0" stroke-width="1.4" opacity="0.9"') + P(leafD(32, 34, 24, 12, 70), '#E8F2F4', ' stroke="#9CB8C0" stroke-width="1.4" opacity="0.9"') + P(tube([[32, 18], [32, 50]], [6, 3]), '#8FAE66', ' stroke="#5E7A44" stroke-width="1.2"')),
};

// ---------------- items: 128 × 128 stickers ----------------
// Style: every part = shade fill + the lighter fill shifted up-left and clipped (leaves a darker crescent lower-right) + an
// outline in a darker ink tone of the fill; a white sticker border (stroke 14 around the merged silhouette) with a thin
// slate-ink line around the whole silhouette (bold read at 65 px in the warm hay nook) and a faint drop shadow.
// Homes are EMPTY.
const SP = d => `<path d="${d}"`;
const SE = (cx, cy, rx, ry, rot = 0) => `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}"${rot ? ` transform="rotate(${rot} ${f(cx)} ${f(cy)})"` : ''}`;
const SC_ = (cx, cy, r) => `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}"`;
class St {
  constructor(n) { this.n = n; this.defs = []; this.sil = []; this.body = []; this.k = 0; }
  part(sh, fill, o = {}) {
    const sw = o.sw == null ? 2.6 : o.sw, ol = o.ol || mix(fill, INK, 0.6), base = o.base || mix(fill, INK, 0.16), off = o.off || [-3, -4];
    if (o.sil !== false) this.sil.push(sh + '/>');
    if (o.shade === false && !o.inner) this.body.push(sh + ` fill="${fill}"/>`);
    else {
      const id = `${this.n}_c${++this.k}`; this.defs.push(`<clipPath id="${id}">${sh}/></clipPath>`);
      if (o.shade === false) this.body.push(sh + ` fill="${fill}"/><g clip-path="url(#${id})">${o.inner}</g>`);
      else this.body.push(sh + ` fill="${base}"/><g clip-path="url(#${id})"><g transform="translate(${off[0]} ${off[1]})">${sh} fill="${fill}"/></g>${o.inner || ''}</g>`);
    }
    if (sw > 0) this.body.push(sh + ` fill="none" stroke="${ol}" stroke-width="${sw}" stroke-linejoin="round"/>`);
    return this;
  }
  add(s) { this.body.push(s); return this; }
  eye(cx, cy, r, white = 0) {
    if (white) this.add(circ(cx, cy, white, '#FFFFFF', ` stroke="${INK}" stroke-width="2"`));
    return this.add(circ(cx, cy, r, INK) + circ(cx - r * 0.32, cy - r * 0.36, r * 0.4, '#FFFFFF') + circ(cx + r * 0.32, cy + r * 0.34, r * 0.16, '#FFFFFF'));
  }
  cheek(cx, cy, rx = 5.5, ry = 3.4) { return this.add(ell(cx, cy, rx, ry, '#F58FA6', ' opacity="0.6"')); }
  smile(d, sw = 2.4) { return this.add(strokeP(d, INK, sw)); }
  svg(fit = [1, 0, 0]) {
    const id = this.n + '_sil';
    const defs = this.defs.join('') + `<g id="${id}">${this.sil.join('')}</g>`;
    const tr = fit[0] === 1 && !fit[1] && !fit[2] ? '' : ` transform="translate(${f(fit[1])} ${f(fit[2])}) scale(${fit[0]})"`;
    const body = `<g${tr}><use href="#${id}" xlink:href="#${id}" transform="translate(0 3.4)" fill="${INK}" stroke="${INK}" stroke-width="14" stroke-linejoin="round" stroke-linecap="round" opacity=".18"/>`
      + `<use href="#${id}" xlink:href="#${id}" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="14" stroke-linejoin="round" stroke-linecap="round"/>`
      + `<use href="#${id}" xlink:href="#${id}" fill="${INK}" stroke="${INK}" stroke-width="4.4" stroke-linejoin="round" stroke-linecap="round"/>` + this.body.join('') + '</g>';
    return svg(128, 128, body, defs, true);
  }
}
// per-item [scale, tx, ty] so every sticker (border + shadow) is ≈ 118 px on its long side and centred; measured by
// `node tools/env_scenes.js fit` on the unfitted sticker (rawItem) and saved in docs/art/env_item_fit.json
const FIT_FILE = path.join(ROOT, 'docs/art/env_item_fit.json');
const ITEM_FIT = fs.existsSync(FIT_FILE) ? JSON.parse(fs.readFileSync(FIT_FILE, 'utf8')) : {};
function rawItem(n) { return ITEMS[n]().svg().replace('width="128" height="128" viewBox="0 0 128 128"', 'width="208" height="208" viewBox="-40 -40 208 208"'); }

const ITEMS = {
  // a polar bear cub sitting, front view: cream-white fur, round ears, big muzzle, black nose
  animal_bear: () => {
    const s = new St('bear'), fur = '#FBF6EC', mz = '#FFFFFF', ol = '#6F7C8C';
    s.part(SC_(34, 28, 12), fur, { ol, inner: circ(35, 29, 6, '#EFC6BE') });
    s.part(SC_(94, 28, 12), fur, { ol, inner: circ(93, 29, 6, '#EFC6BE') });
    s.part(SP('M30 106C26 82 40 66 64 66C88 66 102 82 98 106C96 118 82 122 64 122C46 122 32 118 30 106Z'), fur, { ol, inner: ell(64, 100, 18, 16, mz, ' opacity=".9"') });
    s.part(SP(tube([[44, 80], [40, 102]], [15, 14])), fur, { ol, shade: false });
    s.part(SP(tube([[84, 80], [88, 102]], [15, 14])), fur, { ol, shade: false });
    for (const x of [44, 84]) s.part(SE(x, 116, 15, 9), fur, { ol, inner: ell(x, 117, 6, 4, '#D9C6BC') + circ(x - 7, 112, 2, '#D9C6BC') + circ(x, 110, 2, '#D9C6BC') + circ(x + 7, 112, 2, '#D9C6BC') });
    s.part(SE(64, 48, 33, 29), fur, { ol, inner: ell(50, 30, 10, 5, '#FFFFFF', ' opacity=".9" transform="rotate(-20 50 30)"') });
    s.part(SE(64, 60, 15, 11), mz, { shade: false, ol, sw: 2 });
    s.add(P('M57 54Q64 49 71 54Q69 60 64 61Q59 60 57 54Z', INK) + circ(61.5, 53.5, 1.4, '#FFFFFF'));
    s.smile('M64 61Q60 67 56 65M64 61Q68 67 72 65', 2.2);
    s.eye(50, 44, 5, 0).eye(78, 44, 5, 0).cheek(42, 58, 5, 3.2).cheek(86, 58, 5, 3.2);
    return s;
  },
  // a penguin standing, front view: slate back, white face + belly, orange beak and feet, flippers out
  animal_penguin: () => {
    const s = new St('penguin'), bk = '#3E4D63', wh = '#FFFFFF', or = '#F59A3C';
    for (const x of [50, 78]) s.part(SE(x, 116, 12, 6), or, { shade: false, ol: '#A5571E' });
    s.part(SP(tube([[32, 62], [22, 78], [14, 92]], [14, 11, 7])), bk, { shade: false, ol: INK });
    s.part(SP(tube([[96, 62], [106, 78], [114, 92]], [14, 11, 7])), bk, { shade: false, ol: INK });
    s.part(SP('M64 12C90 12 102 40 102 72C102 100 88 116 64 116C40 116 26 100 26 72C26 40 38 12 64 12Z'), bk, { ol: INK, base: '#2F3C50', inner: ell(46, 28, 9, 5, '#5D6E86', ' transform="rotate(-30 46 28)"') });
    s.part(SP('M64 30C72 22 88 26 87 42C93 56 92 90 84 104C78 112 50 112 44 104C36 90 35 56 41 42C40 26 56 22 64 30Z'), wh, { ol: '#7C8A9A', sw: 2, base: '#E1E8EF' });
    s.part(SP('M55 52L73 52L64 63Z'), or, { shade: false, ol: '#A5571E', sw: 2 });
    s.eye(53, 43, 5, 0).eye(75, 43, 5, 0).cheek(47, 56, 5, 3).cheek(81, 56, 5, 3);
    return s;
  },
  // a friendly whale facing RIGHT, tail up on the left, pale belly with grooves, a little water spout
  animal_whale: () => {
    const s = new St('whale'), b = '#7EA8D4', belly = '#E6F0F8', sp = '#BFE4F6';
    s.part(SP('M84 42C84 32 78 24 70 20M84 42C84 32 90 24 98 20M84 42L84 26'), sp, { shade: false, sw: 0, sil: false });
    s.add(strokeP('M84 44C84 32 78 24 70 20M84 44C84 32 90 24 98 20M84 44L84 24', '#6FA9C9', 7) + strokeP('M84 44C84 32 78 24 70 20M84 44C84 32 90 24 98 20M84 44L84 24', sp, 3.6));
    s.part(SC_(68, 18, 4), sp, { shade: false, ol: '#6FA9C9', sw: 2 }).part(SC_(100, 18, 4), sp, { shade: false, ol: '#6FA9C9', sw: 2 }).part(SC_(84, 14, 4.4), sp, { shade: false, ol: '#6FA9C9', sw: 2 });
    s.part(SP('M34 80C26 70 18 60 8 52C5 62 8 70 14 75C7 77 4 84 4 92C14 88 26 86 36 88Z'), b, { ol: '#3D5F82' });
    s.part(SP('M28 82C28 60 52 46 78 46C104 46 122 60 122 80C122 98 104 108 78 108C54 108 28 102 28 82Z'), b, { ol: '#3D5F82',
      inner: P('M40 92C56 104 96 108 120 90C118 104 100 112 78 112C58 112 44 104 40 92Z', belly) + strokeP('M60 100q16 4 34 2M66 105q14 3 26 1', '#B8CCDD', 1.8) + ell(64, 58, 14, 5, '#A9C8E6', ' transform="rotate(-12 64 58)"') });
    s.part(SP('M70 92C66 102 58 108 50 110C54 102 58 96 64 90Z'), b, { ol: '#3D5F82' });
    s.eye(100, 74, 5, 0).smile('M106 86Q112 90 117 84').cheek(98, 86, 5, 3);
    return s;
  },
  // a snowy owl perched on a snowy branch, front view: white with dark bars, big yellow eyes, small dark beak
  animal_owl: () => {
    const s = new St('owl'), wh = '#FFFFFF', bar = '#5C6878', ol = '#6F7C8C';
    s.part(SP(tube([[6, 110], [64, 108], [122, 104]], [11, 11, 9])), '#9A7656', { shade: false, ol: '#5E4530' });
    s.part(SP('M10 104Q40 98 64 102Q92 98 120 98Q112 104 100 104Q86 106 76 104Q60 106 48 104Q30 108 10 104Z'), '#FFFFFF', { shade: false, ol: '#8FA3B6', sw: 1.8, sil: false });
    s.part(SE(34, 74, 13, 26, 12), wh, { ol, inner: strokeP('M30 62l6 3M28 74l7 3M30 86l6 3', bar, 2.6) });
    s.part(SE(94, 74, 13, 26, -12), wh, { ol, inner: strokeP('M98 62l-6 3M100 74l-7 3M98 86l-6 3', bar, 2.6) });
    s.part(SP('M30 64C30 34 44 18 64 18C84 18 98 34 98 64C98 92 84 106 64 106C44 106 30 92 30 64Z'), wh, { ol,
      inner: strokeP('M46 80l4 3 4-3M60 86l4 3 4-3M74 80l4 3 4-3M52 94l4 3 4-3M68 94l4 3 4-3M44 30l4 2M80 30l4-2', bar, 2.4) });
    s.add(ell(52, 46, 13, 12, '#F2F6FA') + ell(76, 46, 13, 12, '#F2F6FA'));
    for (const x of [51, 77]) s.add(circ(x, 46, 9.5, '#FFD23F', ` stroke="${INK}" stroke-width="2.4"`) + circ(x, 46, 5, INK) + circ(x - 2, 44, 1.8, '#FFFFFF'));
    s.add(P('M60 56L68 56L64 64Z', '#4A4440', ` stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"`));
    s.add(strokeP('M40 34Q50 30 58 36M88 34Q78 30 70 36', '#C9D3DC', 2.4));
    for (const x of [52, 76]) s.part(SP(`M${x - 9} 108C${x - 9} 100 ${x + 9} 100 ${x + 9} 108Z`), '#F2EDE4', { shade: false, ol, sw: 2 });
    return s;
  },
  // an arctic char-like fish facing RIGHT: teal-blue back with pale spots, peach-orange belly, coral fins
  animal_fish: () => {
    const s = new St('fish'), back = '#4F9EC4', belly = '#FFAA7E', fin = '#FF8A66';
    s.part(SP('M42 64C32 50 20 40 9 40C13 52 16 58 15 66C16 74 13 82 9 92C20 92 32 82 42 70Z'), fin, { inner: strokeP('M38 64C30 56 22 50 14 47M37 67H14M38 70C30 78 22 84 14 87', '#D9634A', 1.8, ' opacity=".6"') });
    s.part(SP('M58 44C60 28 78 20 94 30C88 35 85 40 84 46Z'), fin);
    s.part(SP('M38 66C38 46 58 36 78 36C102 36 120 50 120 66C120 82 102 96 78 96C58 96 38 86 38 66Z'), back, { ol: '#2C5F7E',
      inner: P('M36 70C52 74 90 76 124 66L124 100L36 100Z', belly) + strokeP('M38 70C56 74 90 76 124 66', '#F2F8FC', 2, ' opacity=".9"') + [[58, 52], [70, 46], [84, 46], [64, 62], [78, 58], [92, 56]].map(([x, y]) => circ(x, y, 2.6, '#DDEFF8')).join('') });
    s.part(SP('M74 74C84 74 90 82 86 92C78 90 72 82 74 74Z'), fin);
    s.eye(100, 58, 6.5, 10).smile('M106 76Q111 80 116 74').cheek(100, 76);
    s.part(SC_(112, 26, 4.6), '#E6F7FB', { shade: false, ol: '#7FB8C6', sw: 2 });
    s.part(SC_(104, 14, 3.2), '#E6F7FB', { shade: false, ol: '#7FB8C6', sw: 2 });
    return s;
  },
  // a snow bunting perched on a twig, facing RIGHT: plump white body, slate wing with a white patch, warm buff cap and chest
  animal_bird: () => {
    const s = new St('bird'), wh = '#FFFFFF', dk = '#3F4A5A', buff = '#EBBE8E', ol = '#6F7C8C';
    s.part(SP(tube([[6, 106], [64, 104], [122, 100]], [9, 9, 8])), '#9A7656', { shade: false, ol: '#5E4530' });
    s.add(strokeP('M58 96L56 104M70 96L70 104', '#5E5048', 3));
    s.part(SP('M34 76L6 66L12 84Z'), dk, { shade: false, ol: INK });
    s.part(SP('M24 74C24 54 42 42 62 42C88 42 104 58 104 76C104 94 88 102 64 102C42 102 24 92 24 74Z'), wh, { ol,
      inner: ell(80, 82, 18, 12, buff, ' opacity=".75"') });
    s.part(SP('M28 62C44 54 66 58 76 70C72 78 64 84 54 86L50 92L44 86L38 90L36 82C30 76 28 70 28 62Z'), dk, { ol: INK, inner: P('M34 62C46 58 60 60 70 68C60 68 46 68 34 66Z', '#FFFFFF') + strokeP('M42 76l10 4M50 72l12 4', '#5A6779', 2) });
    s.part(SC_(86, 48, 22), wh, { ol, inner: P('M64 46C66 30 80 24 94 28C100 30 104 34 106 40C96 36 80 36 64 46Z', buff) + ell(96, 58, 7, 5, buff, ' opacity=".8"') });
    s.part(SP('M105 46L120 51L105 56Z'), '#F3C04A', { shade: false, ol: '#9A6E1E', sw: 2 });
    s.eye(93, 47, 4.6, 0).cheek(86, 58, 4.6, 3);
    return s;
  },
  // a round bumblebee flying RIGHT (letter topics): yellow body, brown stripes, clear wings, smile
  animal_bee: () => {
    const s = new St('bee'), y = '#FFD23F', br = '#5A4030';
    s.part(SE(54, 40, 18, 26, -30), '#EEF8FC', { shade: false, ol: '#8DB8CC', sw: 2.4, inner: strokeP('M50 30q6 8 4 18', '#BFDDEA', 2) });
    s.part(SE(78, 36, 16, 24, 26), '#EEF8FC', { shade: false, ol: '#8DB8CC', sw: 2.4 });
    s.part(SP('M18 74L8 76L18 80Z'), br, { shade: false, sw: 1.8 });
    s.part(SP('M16 76C16 56 36 48 60 48C88 48 112 58 112 78C112 98 88 106 60 106C36 106 16 96 16 76Z'), y, {
      inner: P('M38 50C32 62 32 90 38 104L50 106C44 90 44 62 50 50Z', br) + P('M62 48C56 62 56 92 62 106L74 106C68 92 68 62 74 48Z', br) + ell(84, 92, 16, 6, '#FFE98A', ' opacity=".8"'),
    });
    s.add(strokeP('M94 52Q96 38 104 32M100 54Q106 44 114 42', br, 2.6) + circ(104, 31, 3.4, br) + circ(115, 42, 3.4, br));
    s.eye(94, 70, 5.5, 8.5).smile('M96 84Q102 89 107 82').cheek(88, 84, 4.6, 3);
    return s;
  },
  // ---------- homes (EMPTY) ----------
  // an ice cave: a faceted blue ice mound with a snow cap, icicles and a deep blue arched opening
  home_cave: () => {
    const s = new St('cave'), ice = '#AFD6EE', iceLt = '#DDF0FA', iceDk = '#86B6D6';
    s.part(SP('M4 106C14 100 40 98 64 98C90 98 114 100 124 106L124 118C96 122 32 122 4 118Z'), '#FFFFFF', { ol: '#8FA9BE', base: '#E3EDF4' });
    s.part(SP('M12 110C10 72 28 32 62 26C98 20 120 62 118 110Z'), ice, { ol: '#3F6C8E',
      inner: P('M24 92L40 56L58 70L46 104Z', iceLt, ' opacity=".9"') + P('M84 40L104 66L96 100L80 78Z', iceDk, ' opacity=".7"') + P('M60 34L74 30L68 50Z', iceLt) + P('M98 92L114 84L112 108Z', iceDk, ' opacity=".6"') });
    s.part(SP('M22 54C30 32 48 22 66 22C88 22 104 34 110 54C102 50 98 58 90 54C84 62 78 54 72 60C66 52 60 60 54 54C46 60 40 52 34 58C30 52 26 58 22 54Z'), '#FFFFFF', { ol: '#8FA9BE', base: '#E6EFF6', off: [-2, -3] });
    s.part(SP('M38 112C36 84 48 64 64 64C80 64 92 84 90 112Z'), '#2E5577', { shade: false, ol: INK, sw: 3, inner: P('M46 112C46 90 54 74 64 72C58 82 56 96 58 112Z', '#40688C') + ell(72, 104, 10, 3, '#1F4060', ' opacity=".6"') });
    for (const [x, y, l] of [[52, 68, 6], [64, 63, 8], [76, 68, 6]]) s.add(P(`M${x - 3.2} ${y - 1}L${x + 3.2} ${y - 1}L${x} ${y + l}Z`, '#EAF7FD', ' stroke="#3F6C8E" stroke-width="1.6" stroke-linejoin="round"'));
    s.add(P(star4(100, 44, 6), '#FFFFFF'));
    return s;
  },
  // an iceberg floating on a small round patch of sea: white-blue peaks above the waterline, the hidden part below
  home_iceberg: () => {
    const s = new St('iceberg');
    s.part(SE(64, 100, 60, 20), '#5EA8D8', { shade: false, ol: '#2D6A96', inner: P('M30 98L98 98L88 116L40 116Z', '#9CD0EE', ' opacity=".8"') + strokeP('M14 96q8-3 16 0M100 104q8-3 14 0M16 110q8-3 14 0', '#D6EEFA', 2.4) });
    s.part(SP('M18 98L26 70L40 60L52 22L66 46L78 30L92 62L104 72L112 98Z'), '#F4FAFE', { ol: '#4F7FA2', base: '#C6E1F2',
      inner: P('M52 22L58 58L44 98L18 98L26 70L40 60Z', '#FFFFFF') + P('M78 30L84 66L74 98L112 98L104 72L92 62Z', '#B8D9EE', ' opacity=".85"') + strokeP('M58 58L66 72M84 66L90 80', '#9CC3DD', 2) });
    s.add(strokeP('M16 98L112 98', '#FFFFFF', 3) + P(star4(46, 40, 6), '#FFFFFF'));
    return s;
  },
  // the sea: a big curling wave with a white foam crest over deep-blue sea
  home_sea: () => {
    const s = new St('sea');
    s.part(SP('M6 82C20 76 34 86 48 80C62 74 76 84 90 78C104 72 114 80 122 78L122 112C122 118 116 122 110 122L18 122C12 122 6 118 6 112Z'), '#3F92D2', { ol: '#1F5A8C',
      inner: strokeP('M14 96q10-4 20 0t20 0M62 106q10-4 20 0t20 0M20 114q10-4 20 0', '#8CC6EC', 2.6) });
    s.part(SP('M14 92C12 56 38 24 76 22C102 20 120 36 118 56C116 70 102 74 92 66C100 58 96 46 84 46C68 46 58 64 62 94Z'), '#5BB1E6', { ol: '#1F5A8C',
      inner: P('M24 90C24 62 44 38 70 34C50 46 40 66 40 92Z', '#8ACDF2', ' opacity=".8"') });
    s.part(SP('M58 30C74 18 104 18 116 38C120 46 118 56 112 62C110 52 104 48 98 52C100 44 94 38 86 40C84 34 76 32 70 36C66 32 62 32 58 30Z'), '#FFFFFF', { ol: '#6E9CC0', base: '#E2EFF8', off: [-2, -3] });
    for (const [x, y, r] of [[34, 34, 4.5], [24, 46, 3.4], [46, 22, 3.4], [110, 74, 3.6]]) s.part(SC_(x, y, r), '#FFFFFF', { shade: false, ol: '#6E9CC0', sw: 2 });
    return s;
  },
  // a snowy pine tree on a snow mound: three green tiers with scalloped snow caps, brown trunk
  home_tree: () => {
    const s = new St('tree'), g = '#3F9A6E', gD = '#2E7A55';
    s.part(SE(64, 114, 48, 10), '#FFFFFF', { ol: '#8FA9BE', base: '#E3EDF4' });
    s.part(SP('M56 112L56 92L72 92L72 112Z'), '#A0714A', { shade: false, ol: '#5E4530' });
    const tier = (top, bot, hw) => `M64 ${top}Q${64 + hw * 0.4} ${top + (bot - top) * 0.45} ${64 + hw} ${bot}Q64 ${bot + 8} ${64 - hw} ${bot}Q${64 - hw * 0.4} ${top + (bot - top) * 0.45} 64 ${top}Z`;
    const cap = (top, bot, hw) => { const cy = top + (bot - top) * 0.5, cw = hw * 0.5; return `M64 ${top - 1}Q${64 + cw * 0.5} ${top + (cy - top) * 0.5} ${64 + cw} ${cy}Q${64 + cw * 0.6} ${cy + 6} ${64 + cw * 0.25} ${cy - 1}Q64 ${cy + 6} ${64 - cw * 0.3} ${cy}Q${64 - cw * 0.65} ${cy + 5} ${64 - cw} ${cy}Q${64 - cw * 0.5} ${top + (cy - top) * 0.5} 64 ${top - 1}Z`; };
    for (const [t, b, hw] of [[46, 98, 46], [26, 74, 36], [6, 50, 26]]) {
      s.part(SP(tier(t, b, hw)), g, { ol: '#1F5A3E', inner: P(`M64 ${t}Q${64 + hw * 0.4} ${t + (b - t) * 0.45} ${64 + hw} ${b}L${64 + hw * 0.3} ${b + 2}Z`, gD, ' opacity=".6"') });
      // snow resting on the branch tips: a scalloped drape along the hem
      const L = 64 - hw * 0.96, R = 64 + hw * 0.96, yb = b + 1, n = 4, st = (R - L) / n;
      let d = `M${f(L)} ${f(yb - 2)}`;
      for (let i = 0; i < n; i++) d += `Q${f(L + st * (i + 0.5))} ${f(yb + 6)} ${f(L + st * (i + 1))} ${f(yb - 2)}`;
      d += `L${f(R - hw * 0.22)} ${f(yb - 9)}`;
      for (let i = n; i > 0; i--) d += `Q${f(L + st * (i - 0.5))} ${f(yb - 6 - (i % 2) * 4)} ${f(L + st * (i - 1) + (i === 1 ? hw * 0.22 : 0))} ${f(yb - 9)}`;
      d += 'Z';
      s.part(SP(d), '#FFFFFF', { ol: '#7F98AE', sw: 2, base: '#E6EFF6', off: [-1, -1.5], sil: false });
      if (t === 6) s.part(SP(cap(t, b, hw)), '#FFFFFF', { ol: '#7F98AE', sw: 2, base: '#E6EFF6', off: [-1.5, -2], sil: false });
    }
    return s;
  },
  // a frozen lake: a snowy bank around pale-blue ice with cracks, a round ice hole of dark water with a ripple, reeds
  home_lake: () => {
    const s = new St('lake');
        s.part(SE(64, 80, 60, 38), '#FFFFFF', { ol: '#8FA9BE', base: '#E3EDF4' });
    s.part(SE(64, 82, 50, 27), '#BFE2F4', { ol: '#4F86AE', inner: ell(52, 72, 30, 6, '#E6F5FC') + strokeP('M24 84L40 80L50 88M86 70L94 78L108 76M40 96L54 92', '#FFFFFF', 2.2) });
    s.part(SE(74, 88, 19, 11), '#2D6C9C', { ol: INK, sw: 2.6, inner: ell(74, 90, 11, 5, 'none', ' stroke="#6FAAD6" stroke-width="2"') + ell(70, 85, 6, 1.8, '#9CCBEA') });
    s.add(ell(74, 87.5, 21.5, 13, 'none', ' stroke="#FFFFFF" stroke-width="3"'));
    for (const [x, y, rx] of [[110, 70, 7], [104, 104, 6]]) s.part(SE(x, y, rx, rx * 0.65), '#9AA6B2', { inner: P(`M${x - rx} ${y - 1}Q${x} ${y - rx} ${x + rx} ${y - 1}Z`, '#FFFFFF') });
    return s;
  },
  // a twig nest with three pale eggs on a snowy branch — empty of birds
  home_nest: () => {
    const s = new St('nest'), tw = '#B0824E', twD = '#8A5F36';
    s.part(SP(tube([[6, 98], [64, 94], [122, 88]], [10, 10, 8])), '#8E6A48', { shade: false, ol: '#5E4530' });
    s.part(SP('M10 92Q30 86 50 90L40 94Q24 96 10 92ZM88 84Q106 80 120 82Q112 88 98 88Z'), '#FFFFFF', { shade: false, ol: '#8FA9BE', sw: 1.6, sil: false });
    for (const [x, y, r] of [[48, 54, 13], [64, 50, 13.5], [80, 54, 13]]) s.part(SE(x, y, r * 0.82, r), '#E4F1F6', { base: '#C3DCE6', ol: '#6E92A2', sw: 2, off: [-2, -2.5], inner: circ(x + 3, y + 3, 1.6, '#A9C8D4') + circ(x - 3, y - 4, 1.2, '#A9C8D4') });
    s.part(SP('M18 58C20 82 40 94 64 94C88 94 108 82 110 58C96 66 80 68 64 68C48 68 32 66 18 58Z'), tw, { ol: '#5E4530',
      inner: strokeP('M22 66Q44 76 64 74T106 66M26 76Q46 86 64 84T102 76M34 86Q50 92 64 90T94 86', twD, 2.6) + strokeP('M30 62l16 10M60 70l14 8M84 66l12 10M44 80l18 4', '#D6AA72', 2),
    });
    s.add(strokeP('M16 58l-8-6M112 58l8-8M24 60l-6-10', twD, 3));
    s.add(P('M20 60Q28 62 34 66Q26 66 20 60ZM92 66Q100 62 108 60Q102 66 92 66Z', '#FFFFFF', ' stroke="#8FA9BE" stroke-width="1.2"'));
    return s;
  },
  // a lily pad pond (land homes: duck) — kept for the letter-topic tables
  home_pond: () => {
    const s = new St('pond');
    s.part(SP(tube([[20, 70], [18, 40], [22, 16]], [5, 4, 3])), '#7FB456', { shade: false, sw: 2 });
    s.part(SE(22, 22, 4.5, 11), '#A0703F', { shade: false, sw: 2 });
    s.part(SP(tube([[30, 72], [32, 46], [30, 26]], [5, 4, 3])), '#7FB456', { shade: false, sw: 2 });
    s.part(SE(30, 32, 4.5, 11), '#A0703F', { shade: false, sw: 2 });
    s.part(SE(64, 84, 58, 32), '#A99D90', { shade: false });
    s.part(SE(64, 82, 50, 25), '#5FBDE6', { shade: false, ol: '#2F7FA6', inner: ell(64, 88, 46, 18, '#4AAAD8') + ell(40, 74, 12, 3.4, 'none', ' stroke="#B6E8F8" stroke-width="2.2"') + ell(94, 92, 10, 3, 'none', ' stroke="#B6E8F8" stroke-width="2"') });
    const pad = (x, y, r) => s.part(SP(`M${x} ${y}L${x + r * 0.9} ${y - r * 0.35}A${r} ${r * 0.55} 0 1 1 ${x + r * 0.95} ${y + r * 0.1}Z`), '#6DBE5A', { ol: '#3E7E3A', inner: strokeP(`M${x} ${y}l${-r * 0.6} ${-r * 0.2}M${x} ${y}l${-r * 0.5} ${r * 0.3}M${x} ${y}l${r * 0.2} ${r * 0.45}`, '#4FA048', 1.4) });
    pad(48, 82, 18); pad(84, 76, 15); pad(80, 96, 11);
    s.part(SE(48, 74, 9, 4.6), '#FFD0E0', { shade: false, ol: '#C86A8E', sw: 1.8 });
    for (const [dx, , r] of [[-6, -5, -30], [6, -5, 30], [0, -8, 0], [-9, 0, -60], [9, 0, 60]]) s.part(SP(leafD(48 + dx * 0.4, 76, 14, 8, r)), '#FFB0CC', { ol: '#C86A8E', sw: 1.6, sil: false });
    s.add(circ(48, 72, 3, '#FFE07A', ' stroke="#D9A830" stroke-width="1"'));
    const rocks = [[14, 82, 9, 7], [22, 104, 11, 7], [50, 114, 13, 7], [84, 114, 13, 7], [108, 102, 11, 7], [116, 80, 8, 7]];
    rocks.forEach(([x, y, rx, ry], i) => s.part(SE(x, y, rx, ry, (i * 23) % 40 - 20), ['#BDB1A3', '#C9BEB0', '#AFA294'][i % 3], { inner: ell(x - rx * 0.3, y - ry * 0.4, rx * 0.35, ry * 0.2, '#E2DACE', ' opacity=".9"') }));
    return s;
  },
  // a hanging beehive (land homes: bee) — kept for the letter-topic tables
  home_hive: () => {
    const s = new St('hive'), g = '#F6BE45', gD = '#D99A2E';
    s.part(SP(tube([[6, 16], [64, 14], [122, 20]], [10, 10, 9])), '#8E6A48', { shade: false });
    s.part(SP(leafD(26, 14, 18, 11, -50)), '#7FC36A', { shade: false, sw: 2 });
    s.part(SP(tube([[64, 16], [64, 28]], [8, 8])), '#8E6A48', { shade: false });
    s.part(SP('M64 24C84 24 98 40 102 60C106 82 98 108 78 114C70 116 58 116 50 114C30 108 22 82 26 60C30 40 44 24 64 24Z'), g, {
      inner: strokeP('M38 40Q64 48 90 40M28 58Q64 68 100 58M26 78Q64 88 102 78M32 96Q64 106 96 96', gD, 3) + ell(46, 44, 7, 12, '#FFDD8A', ' opacity=".8" transform="rotate(20 46 44)"'),
    });
    s.part(SE(64, 88, 11, 9), '#5A4030', { shade: false, ol: '#3E2C20', sw: 2.4 });
    s.part(SP('M84 106C86 112 86 118 82 120C78 118 78 112 80 106Z'), '#FFCE5A', { shade: false, ol: '#C98A20', sw: 1.8 });
    return s;
  },
  // ================= farm friends (DESIGN §5): cow ↔ barn, pig ↔ mud puddle, hen ↔ hen house (+ static duck/dog/rabbit) =================
  // a black-and-white calf standing, side 3/4 facing RIGHT: big head, pink muzzle, horn nubs, a little brass bell
  // (adapted from the same repo's ../kitten-balloon-farm/tools/art_animals.py cow, redrawn in this pipeline)
  animal_cow: () => {
    const s = new St('cow'), w = '#FFFFFF', sh = '#E4DFDA', dk = '#6B625E', spot = '#4A4246', spotO = '#2E272B', hoof = '#6A5248';
    s.part(SP(tube([[26, 76], [17, 81], [13, 90], [14, 97]], [5, 4.2, 3.6, 3.2])), w, { ol: dk, shade: false, sw: 2.2 });
    s.part(SE(14, 100, 5, 6.5), spot, { shade: false, ol: spotO, sw: 2 });
    for (const [x, h] of [[26, 24], [42, 22], [64, 22], [80, 24]]) s.part(`<rect x="${x}" y="${116 - h}" width="12" height="${h}" rx="6"`, w, { ol: dk, base: sh, off: [-2, -3], inner: rect(x - 2, 110, 16, 8, hoof) });
    s.part(SE(52, 84, 34, 21), w, { ol: dk, base: sh, inner: P('M30 70C36 62 50 64 50 74C50 84 38 86 32 82C26 78 26 74 30 70Z', spot) + ell(66, 101, 11, 8, spot, ' transform="rotate(10 66 101)"') + circ(22, 92, 6, spot) + ell(40, 69, 9, 3.5, '#FFFFFF', ' opacity=".6" transform="rotate(-10 40 69)"') });
    s.part(SE(70, 28, 4.5, 6.5, -20), '#F3E6C6', { shade: false, ol: '#A88E62', sw: 2 });
    s.part(SE(95, 27, 4.5, 6.5, 20), '#F3E6C6', { shade: false, ol: '#A88E62', sw: 2 });
    s.part(SE(52, 44, 12, 6.5, -18), spot, { shade: false, ol: spotO, inner: ell(54, 45, 7, 3.2, '#F4A9B8', ' transform="rotate(-18 54 45)"') });
    s.part(SE(112, 42, 10, 6, 22), spot, { shade: false, ol: spotO, inner: ell(110, 43, 5.5, 3, '#F4A9B8', ' transform="rotate(22 110 43)"') });
    s.part(SC_(70, 82, 6), '#EEC46A', { ol: '#A07A30', sw: 2, inner: circ(68, 80, 2, '#FFF1C4') });   // bell (behind the head)
    s.part(SE(82, 52, 28, 25), w, { ol: dk, base: sh, inner: P('M56 46C56 32 66 26 76 28C80 34 78 42 72 48C66 54 58 54 56 46Z', spot) + P('M84 28C82 33 86 35 88 31C90 35 94 33 92 28Z', spot) + ell(70, 36, 7, 3.5, '#FFFFFF', ' opacity=".6" transform="rotate(-25 70 36)"') });
    s.part(SE(88, 68, 20, 12), '#F7B7C2', { ol: '#C27585', base: '#EEA0AE', sil: false, off: [-2, -3], inner: ell(80, 62, 5, 2, '#FFFFFF', ' opacity=".55"') });
    s.add(ell(81, 67, 2.2, 3, '#B45E70') + ell(95, 67, 2.2, 3, '#B45E70') + strokeP('M82 74Q88 78 94 74', '#9C4A5C', 2));
    s.eye(70.8, 48, 6).eye(95.8, 47, 6).cheek(60, 60, 4.8, 3).cheek(107, 58, 4, 2.6);
    return s;
  },
  // a peachy-pink piglet standing, side 3/4 facing RIGHT: round body, curly tail, flop-tip ears, round snout ON the face,
  // a little mud splash on one leg (adapted from the same repo's kitten-balloon-farm pig; not the TV-pig profile)
  animal_pig: () => {
    const s = new St('pig'), p = '#FBC2C6', sh = '#EE9EA8', dk = '#B8606E', in_ = '#F29AAA', mud = '#9A6A48';
    s.part(SP(tube([[24, 80], [15, 78], [11, 71], [15, 66], [21, 67], [21, 72], [17, 73], [14, 70]], [4.6, 4.4, 4.2, 4, 3.8, 3.6, 3.4, 3.2], 8)), p, { ol: dk, shade: false, sw: 2 });
    for (const x of [26, 42, 64, 80]) s.part(`<rect x="${x}" y="98" width="12" height="16" rx="6"`, p, { ol: dk, base: sh, off: [-2, -3], inner: rect(x - 2, 108, 16, 8, '#D98894') + (x === 42 ? P('M40 104q4 -4 8 0q4 3 8 -1l0 14l-16 0Z', mud, ' opacity=".8"') : '') });
    s.part(SE(54, 84, 35, 24), p, { ol: dk, base: sh, inner: ell(40, 68, 10, 4, '#FFFFFF', ' opacity=".5" transform="rotate(-12 40 68)"') + ell(32, 96, 5, 3, mud, ' opacity=".55"') });
    s.part(SP('M62 40C58 30 56 20 60 14C68 18 76 24 80 32Z'), p, { ol: dk, base: sh, inner: P('M64 34C62 28 61 23 63 20C68 23 72 27 74 31Z', in_) });
    s.part(SP('M90 30C94 22 100 16 106 14C108 22 108 30 104 38Z'), p, { ol: dk, base: sh, inner: P('M95 29C98 24 101 21 104 20C105 25 104 30 102 34Z', in_) });
    s.part(SC_(84, 57, 27), p, { ol: dk, base: sh, inner: ell(72, 41, 7, 3.5, '#FFFFFF', ' opacity=".5" transform="rotate(-25 72 41)"') });
    s.part(SE(103, 64, 11, 10), '#F7A9B4', { ol: dk, base: '#EC94A2', off: [-2, -2], sil: false, inner: ell(100, 59, 3, 1.8, '#FFFFFF', ' opacity=".6"') });
    s.add(ell(99, 64, 2, 3.4, '#A8506A') + ell(107, 64, 2, 3.4, '#A8506A') + strokeP('M84 76Q90 81 96 77', '#A8406A', 2.2));
    s.eye(75.8, 51, 6).eye(93.6, 49, 5.6).cheek(70, 66, 5.5, 3.4);
    return s;
  },
  // a little red cow shed: gambrel roof, white trim, a big white-framed door with a white X, hay in the loft, a grass strip
  home_barn: () => {
    const s = new St('barn'), red = '#D2604F', redS = '#B24C40', trim = '#FFF8EC', roof = '#7A5C56', hay = '#EFCB70';
    s.part(`<rect x="8" y="108" width="112" height="10" rx="5"`, '#8CC77A', { ol: '#4E8A48', shade: false, sw: 2.2 });
    s.part(SP('M20 110L20 62L108 62L108 110Z'), red, { ol: '#7E3A32', base: redS, inner: strokeP('M34 64L34 108M48 64L48 108M80 64L80 108M94 64L94 108', redS, 1.8, ' opacity=".8"') });
    s.part(SP('M12 66L26 38L64 20L102 38L116 66L108 70L96 44L64 30L32 44L20 70Z'), roof, { ol: '#4A3430', shade: false });
    s.part(SP('M26 66L34 46L64 32L94 46L102 66Z'), red, { ol: '#7E3A32', base: redS, sil: false, inner: strokeP('M40 50L40 66M52 40L52 66M76 40L76 66M88 50L88 66', redS, 1.6, ' opacity=".8"') });
    s.add(strokeP('M12 66L26 38L64 20L102 38L116 66', trim, 3.2));
    // hay loft window with hay
    s.part(`<rect x="52" y="40" width="24" height="18" rx="2"`, '#6E4A3A', { ol: trim, shade: false, sw: 3, sil: false, inner: P('M52 58L52 50Q58 44 64 48Q70 43 76 50L76 58Z', hay) + strokeP('M56 50l-2 -5M64 47l0 -5M71 48l3 -5', '#C9A040', 1.6) });
    // big door: white frame + white X
    s.part(`<rect x="42" y="74" width="44" height="36" rx="1"`, redS, { ol: trim, shade: false, sw: 3.4, sil: false, inner: strokeP('M44 76L84 108M84 76L44 108', trim, 4) + strokeP('M64 74L64 110', trim, 2.6) });
    s.add(rect(18, 60, 92, 3.2, trim, 1.6) + strokeP('M20 110L20 62M108 62L108 110', trim, 3));
    s.part(SP('M96 110C96 102 100 98 106 98C112 98 116 102 116 110Z'), hay, { ol: '#A8843F', sw: 2, inner: strokeP('M100 104l4 -2M106 102l3 2M110 106l3 -2', '#C9A040', 1.4) });
    return s;
  },
  // a brown mud puddle with splashes, bubbles, a wet shine, a reed with a cattail and grass tufts at the rim
  home_mud: () => {
    const s = new St('mud'), mud = '#9A6A48', mudS = '#7E5338', mudL = '#B98A62', rim = '#8CC77A';
    s.part(SP('M10 92C8 80 24 72 44 72C56 68 80 68 92 72C110 74 122 82 120 94C118 106 100 112 80 112C64 116 40 116 26 110C14 106 10 100 10 92Z'), mudL, { ol: '#6A4630', shade: false });
    s.part(SP('M20 92C20 84 32 80 48 80C60 77 80 77 92 80C104 82 112 86 110 94C108 102 94 106 78 106C62 109 42 109 30 104C22 101 20 97 20 92Z'), mud, { ol: mudS, base: mudS, sil: false, sw: 1.6,
      inner: ell(52, 86, 18, 3.6, '#C9A07A', ' opacity=".7"') + ell(84, 98, 10, 2.4, '#C9A07A', ' opacity=".55"') + circ(70, 92, 3.2, 'none', ' stroke="#C9A07A" stroke-width="1.4"') + circ(38, 97, 2.2, 'none', ' stroke="#C9A07A" stroke-width="1.2"') });
    // a splash: ripple rings in the middle + round drops flying out in an arc, with little motion ticks
    s.add(ell(64, 90, 20, 6, 'none', ' stroke="#D2AA80" stroke-width="2.4"') + ell(64, 90, 32, 10, 'none', ' stroke="#C9A07A" stroke-width="1.6" opacity=".8"'));
    for (const [x, y, r] of [[38, 62, 3.6], [48, 46, 4.2], [64, 38, 4.6], [80, 46, 4.2], [90, 62, 3.6]]) s.part(SC_(x, y, r), '#B98A62', { ol: '#6A4630', shade: false, sw: 1.8, inner: circ(x - r * 0.35, y - r * 0.35, r * 0.38, '#E6C8A2') });
    s.add(strokeP('M31 56l-4 -4M43 38l-2 -5M64 28l0 -5M85 38l2 -5M97 56l4 -4', '#8A6448', 2));
    s.part(SP(tube([[16, 88], [18, 60], [22, 34]], [3.6, 3.2, 2.6])), '#8FAE66', { shade: false, ol: '#5E7A44', sw: 1.8 });
    s.part(`<rect x="17" y="22" width="9" height="20" rx="4.5" transform="rotate(8 21.5 32)"`, '#9A7050', { shade: false, ol: '#5E4230', sw: 1.8 });
    s.part(SP(leafD(14, 86, 26, 7, -24)), '#8FAE66', { shade: false, ol: '#5E7A44', sw: 1.8 });
    for (const [x, y] of [[104, 76], [112, 84], [30, 108], [60, 113]]) s.add(tuft(x, y, 9, 1, '#5E9A52', 2.2));
    return s;
  },
  // a little hen house: a butter-cream wooden house on stilts, a terracotta roof, a round pop-hole with straw, a slatted ramp,
  // a side nest box with an egg (clearly NOT the red cow barn)
  home_coop: () => {
    const s = new St('coop'), wall = '#F6DFA2', wallS = '#DDBE78', roofC = '#DE8A5C', wood = '#A9775A';
    s.part(SP(tube([[30, 98], [30, 116]], [5, 5])), wood, { shade: false, ol: '#6E4A36', sw: 2 });
    s.part(SP(tube([[84, 98], [84, 116]], [5, 5])), wood, { shade: false, ol: '#6E4A36', sw: 2 });
    s.part(SP('M66 88L108 116L118 112L78 86Z'), '#C49474', { ol: '#6E4A36', base: wood, inner: strokeP('M76 92l4 -4M86 99l4 -4M96 106l4 -4M105 112l4 -3', '#8C5E46', 2.2) });
    s.part(SP('M18 100L18 54L64 54L94 54L94 100Z'), wall, { ol: '#9A7A3E', base: wallS, inner: strokeP('M18 66L94 66M18 78L94 78M18 90L94 90', wallS, 1.6) });
    s.part(SP('M94 66L114 66L114 94L94 94Z'), wall, { ol: '#9A7A3E', base: wallS, inner: P('M96 80Q104 74 112 80L112 94L96 94Z', '#EFCB70') + ell(104, 84, 5, 6, '#FFFDF4', ' stroke="#C9B48A" stroke-width="1.2"') });
    s.part(SP('M92 66L116 60L118 66L96 70Z'), roofC, { ol: '#9A4E2E', shade: false, sw: 2 });
    s.part(SP('M10 58L56 24L102 58L96 62L56 32L16 62Z'), roofC, { ol: '#9A4E2E', base: '#C8744A' });
    s.part(SP('M22 56L56 30L90 56Z'), wall, { ol: '#9A7A3E', base: wallS, sil: false, sw: 2, inner: circ(56, 44, 5, '#FFFFFF', ' stroke="#9A7A3E" stroke-width="1.6"') + strokeP('M56 39L56 49M51 44L61 44', '#9A7A3E', 1.4) });
    s.part(`<rect x="52" y="70" width="22" height="26" rx="11"`, '#6E4A3A', { shade: false, ol: '#9A7A3E', sw: 2.4, sil: false, inner: P('M52 96L52 88Q58 82 63 86Q68 81 74 88L74 96Z', '#EFCB70') });
    s.part(`<rect x="26" y="70" width="16" height="13" rx="2"`, '#CFE6F0', { shade: false, ol: '#9A7A3E', sw: 2.4, sil: false, inner: strokeP('M34 70L34 83M26 76.5L42 76.5', '#9A7A3E', 1.4) });
    return s;
  },
};
// the six farm pairs (DESIGN §5) + the older generated stickers
const FARM_ITEMS = ['animal_cow', 'animal_pig', 'animal_hen', 'animal_duck', 'animal_dog', 'animal_rabbit', 'home_barn', 'home_mud', 'home_coop', 'home_pond', 'home_kennel', 'home_hutch'];
const ARCTIC_ITEMS = ['animal_bear', 'animal_penguin', 'animal_whale', 'animal_owl', 'animal_fish', 'animal_bird', 'home_cave', 'home_iceberg', 'home_sea', 'home_tree', 'home_lake', 'home_nest'];

// Add the warm-ink silhouette line (the St sticker look) to an older static sticker once: a copy of its <g id="X_sil"> with
// every stroke-width reduced by 9.6 (14 → 4.4 around the geometry), drawn right after the white border <use>.
function inkStatic(src) {
  if (src.includes('data-ink="1"')) return src;
  const m = src.match(/<g id="([a-z_]+)_sil">([\s\S]*?)<\/g>/);
  const wu = src.match(/<use href="#[a-z_]+_sil"[^>]*fill="#FFFFFF"[^>]*\/>/);
  if (!m || !wu) return src;
  const inner = m[2].replace(/stroke-width="([\d.]+)"/g, (_, w) => `stroke-width="${f(Math.max(1, +w - 9.6))}"`);
  const id = m[1] + '_silk';
  return src.replace(m[0], m[0] + `<g id="${id}">${inner}</g>`)
    .replace(wu[0], wu[0] + `\n<use data-ink="1" href="#${id}" xlink:href="#${id}" fill="${INK}" stroke="${INK}" stroke-width="4.4" stroke-linejoin="round" stroke-linecap="round"/>`);
}

// ---------------- write ----------------
function main() {
  const env = path.join(A, 'env'), par = path.join(A, 'particles'), items = path.join(A, 'items');
  fs.mkdirSync(env, { recursive: true }); fs.mkdirSync(par, { recursive: true }); fs.mkdirSync(items, { recursive: true });
  const out = {};
  for (const m of MOODS) { out[`far_${m}`] = far(m); out[`mid_${m}`] = mid(m); out[`ground_${m}`] = ground(m); }
  out.sun = sun(); out.moon = moon(); [0, 1, 2].forEach(i => { out['cloud' + (i + 1)] = cloud(i); }); out.log = log(); out.rainbow = rainbow();
  for (const [n, s] of Object.entries(out)) fs.writeFileSync(path.join(env, n + '.svg'), s);
  for (const [n, fn] of Object.entries(PARTICLES)) fs.writeFileSync(path.join(par, n + '.svg'), fn());
  for (const [n, fn] of Object.entries(ITEMS)) fs.writeFileSync(path.join(items, n + '.svg'), fn().svg(ITEM_FIT[n]));
  const inked = [];
  for (const fn of fs.readdirSync(items)) {
    if (!fn.endsWith('.svg') || ITEMS[fn.slice(0, -4)]) continue;
    const p = path.join(items, fn), a = fs.readFileSync(p, 'utf8'), b = inkStatic(a);
    if (a !== b) { fs.writeFileSync(p, b); inked.push(fn); }
  }
  console.log('env:', Object.keys(out).map(n => `${n} ${(out[n].length / 1024).toFixed(1)}k`).join(', '));
  console.log('particles:', Object.keys(PARTICLES).join(', '));
  console.log('items:', Object.keys(ITEMS).join(', '), inked.length ? '| ink line added: ' + inked.join(', ') : '');
  console.log('GROUND_FILL (render.js FLOOR):', JSON.stringify(GROUND_FILL));
}
if (require.main === module) main();
module.exports = { rawItem, MOODS, GROUND_FILL, HAZE, SKY, MID_OPAQUE, ITEM_NAMES: Object.keys(ITEMS), ARCTIC_ITEMS, FARM_ITEMS, PARTICLE_NAMES: Object.keys(PARTICLES) };
