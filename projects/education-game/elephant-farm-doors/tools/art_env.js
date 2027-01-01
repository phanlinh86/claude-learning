// Toto's Snow Globes: ONE arctic coast in four weathers — environment, particle and arctic-item art generator
// (100 % original, procedurally laid out flat-cartoon SVG; no traced or copied art).
// Usage: node tools/art_env.js            Preview scenes + seam proof + sheets: node tools/env_scenes.js
//
// Writes
//   game/assets/default/env/{far,mid,ground}_{sunny,breezy,rain,rainbow}.svg (deletes the old *_{spring,summer,autumn,winter}.svg
//   and *_{morning,noon,sunset,night}.svg), env/sun.svg (soft butter sun, rounded rays, no face), env/moon.svg (kept, unused:
//   a pale disc), env/cloud1..3.svg (soft white clouds with a blue-grey belly; cloud3 = long and low), env/rainbow.svg (1000 × 500,
//   a soft pastel arc, centre (500, 500), outer radius 490, bands fade out toward the open bottom), env/log.svg (= Toto's seat:
//   a round packed-snow pouf / ice-block stool with a snow cap and little icicles)
//   game/assets/default/particles/{snow (powder flake), drift (64 × 16 wind-blown powder streak, head on the RIGHT), glint
//   (4-point ice sparkle), flake (six-armed snowflake), rain (12 × 48 streak, falls DOWN), drip (24 × 32 fat drop), sparkle,
//   star, puff (white-blue powder puff), confetti_a (tiny knitted pennant, white-grey for tinting), confetti_b (tiny snowflake,
//   white-grey), bubble / pollen (icy glitter, the 'bubbles' / 'pollen' bursts), and the legacy jungle sprites kept so old
//   weather tables still load: petal_a/b, leaf_a/b, mist, dew, plankton, firefly, dragonfly_s}
//   game/assets/default/items/animal_{bear,penguin,whale,owl,fish,bird,bee}.svg and home_{cave,iceberg,sea,tree,lake,nest,
//   pond,hive}.svg (128 × 128 stickers: white sticker border + a thin slate-ink outline around the whole silhouette; homes EMPTY).
//   The other letter-topic stickers (dog, cat, rabbit, duck, hen, spider; kennel, basket, bowl, hutch, coop, web) are older
//   static files and are left untouched.
//
// References looked at (ideas only): generic layered "cartoon arctic parallax background" compositions (sky → hazy snow
// mountains → ice shelf + sea with icebergs → snow hills → snow field), field-guide notes on the snow bunting (white body,
// black-and-white wings, warm buff winter cap), snowy owl (white, dark bars, yellow eyes, round head) and polar bear cubs.
// No Frozen / Pingu / Club Penguin / brand art.
//
// Tiling: every band edge is a sum of sines with INTEGER periods over W (f(0) = f(W)); every object crossing an edge is drawn
// again at x ± W (wrap()), so the left and right edges of each layer match exactly.
// All 4 weathers share ONE layout (same mountains, icebergs, hills, pines, igloo, cairn); only the colour cast and a few weather
// extras change (breezy powder streams + wind ripples, rain puddles + wet sheen, rainbow glints), so the 2.5 s crossfade is calm.
// Colour rule (DESIGN §3): pale snow / ice / sea pastels, far layers pulled toward the sky colour near the horizon — always calmer
// than the answer colours (#E84A4A #3C8DE8 #FFD23F #4CC26B #FF9A2E #9B6BE0 #FF8FC0).
//
// Layer geometry (svg coords) — sizes and anchors unchanged, so render.js keeps working:
//   far    0 0 1200 420 : transparent top; hazy snow mountains (peaks y ≈ 60..150), a front glacier range (peaks ≈ 170..215),
//                         an ice-shelf coast (top y ≈ 292..304, OPAQUE y ≥ 296), the SEA strip y 336..420 (far horizon line =
//                         y 336) with small far icebergs floating on it (waterlines y 350..372).
//   mid    0 0 1200 360 : transparent top; snow hills (tops y ≈ 120..228), snow pines on the hills, little icebergs floating
//                         at the waterline y 206 in the low gaps (mid y = far y − 160 on screen for every k, so they sit on the
//                         far sea), a snow plain y 232..360 (OPAQUE y ≥ 230) with an igloo (base y 300), a stone cairn, a frozen
//                         inlet (ellipse at y ≈ 306).
//   ground 0 0 1200 260 : transparent above the snow edge (edge y 37..43; little snow mounds up to y ≈ 16); opaque y ≥ 46;
//                         the snow fades into GROUND_FILL over y 222 → 260.
//   log    0 0 320 140  : Toto's snow pouf. Seat top centre = (160, 34) (top face y 21..51, x 64..256), bottom y ≈ 128.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const W = 1200;
const INK = '#2E3A4A';   // deep slate-ink outline (DESIGN §3)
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
  sunny: { top: '#9FD4F2', bottom: '#E4F4FB' },
  breezy: { top: '#B2DAEE', bottom: '#E8F2F7' },
  rain: { top: '#A9BCC9', bottom: '#D8E2E8' },
  rainbow: { top: '#A7DAF3', bottom: '#F2F7EC' },
};
// haze = the sky colour just above the mountains (≈ 75 % down the gradient)
const HAZE = Object.fromEntries(MOODS.map(m => [m, mix(SKY[m].top, SKY[m].bottom, 0.75)]));
const HAZE_BASE = { farB: 0.6, farF: 0.4, farS: 0.3, sea: 0.1, mid0: 0.16, mid1: 0.06, ground: 0 };
const HAZE_K = { sunny: [1, 0], breezy: [1.1, 0.02], rain: [1.15, 0.04], rainbow: [0.92, 0] };
const hazeAmt = (layer, m) => Math.min(0.86, HAZE_BASE[layer] * HAZE_K[m][0] + HAZE_K[m][1]);
// weather colour cast on every surface (before the haze): [toward, amount, desaturate]
const CAST = { sunny: ['#FFF8E6', 0.07, 0], breezy: ['#E2ECF3', 0.1, 0.1], rain: ['#8494A2', 0.15, 0.22], rainbow: ['#F6F4FF', 0.05, 0] };
const COMMON = {
  snow: '#FBFDFF', snowSh: '#DCE9F2', snowSh2: '#C8DAE8', snowLt: '#FFFFFF',
  ice: '#CFE6F2', iceLt: '#EAF5FB', glacier: '#A9CDE0', deep: '#7FA8C2',
  sea: '#8FB9CF', seaLt: '#B6D6E5', seaDk: '#7AA6BE',
  mtn: '#C9DAE6', mtnSh: '#A9C1D3', rock: '#8E9AA6', rockSh: '#76838F', rockLt: '#AEB8C2',
  pine: '#7FA69B', pineSh: '#668C82', pineLt: '#98BCB0', trunk: '#9C8873',
  cream: '#FFF4E2', puddle: '#B3C9D6', puddleLt: '#DCE8EF',
  line: '#7189A0',
};
function castC(c, m) { const [to, a, ds] = CAST[m]; return mix(desat(c, ds), to, a); }
function pal(layer, m) {
  const o = {}, h = hazeAmt(layer, m);
  for (const [k, v] of Object.entries(COMMON)) o[k] = mix(castC(v, m), HAZE[m], h);
  o.ol = mix(castC(COMMON.line, m), HAZE[m], Math.min(0.9, h * 1.2));
  o.hl = mix('#FFFFFF', HAZE[m], h * 0.5);
  o.haze = HAZE[m]; o.m = m; o.h = h;
  if (m === 'rain') { o.sea = mix(o.sea, '#7A8FA0', 0.18); o.seaDk = mix(o.seaDk, '#7A8FA0', 0.18); }
  return o;
}

// ---------------- arctic props ----------------
// a snowy mountain on `base`: apex (x + sk·w, base − h), feet x ± w. Lit left half, shaded right, snow cap with scalloped drips.
function mtnPath(x, base, h, w, sk = 0) {
  const ax = x + sk * w;
  return `M${f(x - w)} ${f(base)}Q${f(x - w * 0.5)} ${f(base - h * 0.46)} ${f(ax - w * 0.1)} ${f(base - h * 0.94)}Q${f(ax)} ${f(base - h * 1.04)} ${f(ax + w * 0.1)} ${f(base - h * 0.93)}Q${f(x + w * 0.52)} ${f(base - h * 0.44)} ${f(x + w)} ${f(base)}Z`;
}
function mtnLeft(x, base, h, w, sk = 0) {
  const ax = x + sk * w;
  return `M${f(x - w)} ${f(base)}Q${f(x - w * 0.5)} ${f(base - h * 0.46)} ${f(ax - w * 0.1)} ${f(base - h * 0.94)}Q${f(ax - w * 0.02)} ${f(base - h)} ${f(ax + w * 0.02)} ${f(base - h * 0.99)}L${f(ax + w * 0.08)} ${f(base - h * 0.7)}L${f(ax - w * 0.04)} ${f(base - h * 0.46)}L${f(ax + w * 0.1)} ${f(base - h * 0.22)}L${f(ax + w * 0.02)} ${f(base)}Z`;
}
function mountain(x, base, h, w, cols, sk = 0, cap = 0.45) {
  const [lit, shade, snow, snowS] = cols, ax = x + sk * w, ay = base - h;
  let o = P(mtnPath(x, base, h, w, sk), shade) + P(mtnLeft(x, base, h, w, sk), lit);
  const cb = ay + h * cap, cx = ax + (x - ax) * cap;
  o += P(mtnPath(cx, cb, h * cap, w * cap, sk), snowS) + P(mtnLeft(cx, cb, h * cap, w * cap, sk), snow);
  const cw = w * cap * 0.9, n = 5;
  for (let k = 0; k < n; k++) {
    const dx = ax - cw * 0.8 + (k + 0.5) * cw * 1.6 / n, dy = cb - h * cap * 0.06, rr = cw * 0.2 * (k % 2 ? 0.75 : 1.15), dd = rr * (k % 2 ? 1.5 : 2.3);
    o += P(`M${f(dx - rr)} ${f(dy - 3)}Q${f(dx - rr * 0.2)} ${f(dy + dd)} ${f(dx + rr * 0.15)} ${f(dy + dd * 0.9)}Q${f(dx + rr * 0.5)} ${f(dy + dd * 0.4)} ${f(dx + rr)} ${f(dy - 3)}Z`, dx < ax + w * 0.03 ? snow : snowS);
  }
  return o;
}
// an iceberg on the waterline `base`: type 'tab' (flat top) or 'peak'; lit left, shaded right, a soft edge line + reflection
function iceberg(x, base, h, w, C, type, seed = 1, refl = true) {
  const r = rng(seed * 97 + 13), lit = C.iceLt, shade = C.glacier, edge = C.ol;
  let pts;
  if (type === 'tab') {
    const j = () => (r() - 0.5) * h * 0.12;
    pts = [[x - w, base], [x - w * 0.95, base - h * 0.55], [x - w * 0.88, base - h + j()], [x - w * 0.4, base - h * 1.03 + j()], [x + w * 0.15, base - h + j()],
      [x + w * 0.62, base - h * 1.02 + j()], [x + w * 0.9, base - h * 0.96], [x + w * 0.98, base - h * 0.5], [x + w, base]];
  } else {
    pts = [[x - w, base], [x - w * 0.7, base - h * 0.42], [x - w * 0.36, base - h * 0.62], [x - w * 0.08, base - h], [x + w * 0.22, base - h * 0.8],
      [x + w * 0.42, base - h * 0.86], [x + w * 0.72, base - h * 0.42], [x + w, base]];
  }
  const top = pts.reduce((b, p) => (p[1] < b[1] ? p : b), pts[0]);
  let o = refl ? ell(x, base + h * 0.12, w * 0.95, h * 0.14, C.iceLt, ' opacity="0.35"') : '';
  o += P(poly(pts), shade);
  const li = pts.filter(p => p[0] <= top[0] + 0.5);
  li.push([top[0] + w * 0.12, base - h * 0.55], [top[0] - w * 0.04, base - h * 0.2], [top[0] + w * 0.06, base]);
  o += P(poly(li), lit);
  if (type === 'tab') o += strokeP(line(pts.slice(2, 7).map(p => [p[0], p[1] + h * 0.07])), C.snowLt, Math.max(2, h * 0.08), ' opacity="0.9"');
  o += strokeP(poly(pts).replace(/Z$/, ''), edge, Math.max(1.2, h * 0.025), ' opacity="0.7"');
  o += strokeP(`M${f(x - w * 1.05)} ${f(base + 1)}L${f(x + w * 1.05)} ${f(base + 1)}`, C.hl, Math.max(1.4, h * 0.03), ' opacity="0.8"');
  return o;
}
// a snowy pine (base = ground point): trunk, 3 tiers in muted teal-green, each with a scalloped snow cap
function pine(x, base, h, C, seed = 1) {
  const r = rng(seed), wd = h * 0.36;
  let o = ell(x + 4, base + 2, wd * 0.9, 4, C.snowSh2, ' opacity="0.6"');
  o += rect(x - h * 0.04, base - h * 0.16, h * 0.08, h * 0.17, C.trunk, h * 0.02);
  const tiers = [[0.18, 0.56, 1], [0.42, 0.78, 0.78], [0.64, 1, 0.54]];
  for (const [b0, t0, ws] of tiers) {
    const yb = base - h * b0, yt = base - h * t0, hw = wd * ws;
    const d = `M${f(x)} ${f(yt)}Q${f(x + hw * 0.4)} ${f(yt + (yb - yt) * 0.45)} ${f(x + hw)} ${f(yb)}Q${f(x)} ${f(yb + h * 0.05)} ${f(x - hw)} ${f(yb)}Q${f(x - hw * 0.4)} ${f(yt + (yb - yt) * 0.45)} ${f(x)} ${f(yt)}Z`;
    o += P(d, C.pine, ` stroke="${C.ol}" stroke-width="${f(Math.max(1, h * 0.018))}" stroke-linejoin="round"`);
    o += P(`M${f(x)} ${f(yt)}Q${f(x + hw * 0.4)} ${f(yt + (yb - yt) * 0.45)} ${f(x + hw)} ${f(yb)}Q${f(x + hw * 0.3)} ${f(yb + h * 0.02)} ${f(x + hw * 0.05)} ${f(yb)}Z`, C.pineSh, ' opacity="0.8"');
    // snow cap: covers the top ~55 % of the tier, wavy lower edge
    const cy = yt + (yb - yt) * (0.45 + r() * 0.12), cw2 = hw * ((cy - yt) / (yb - yt)) * 1.02;
    o += P(`M${f(x)} ${f(yt - 1)}Q${f(x + cw2 * 0.5)} ${f(yt + (cy - yt) * 0.5)} ${f(x + cw2)} ${f(cy)}Q${f(x + cw2 * 0.6)} ${f(cy + h * 0.05)} ${f(x + cw2 * 0.25)} ${f(cy - h * 0.01)}Q${f(x)} ${f(cy + h * 0.05)} ${f(x - cw2 * 0.3)} ${f(cy)}Q${f(x - cw2 * 0.65)} ${f(cy + h * 0.045)} ${f(x - cw2)} ${f(cy)}Q${f(x - cw2 * 0.5)} ${f(yt + (cy - yt) * 0.5)} ${f(x)} ${f(yt - 1)}Z`, C.snow);
  }
  return o;
}
// a little igloo (base = ground line): block dome, entrance tunnel facing the viewer-right
function igloo(x, base, R, C) {
  let o = ell(x + R * 0.2, base + 3, R * 1.35, R * 0.16, C.snowSh2, ' opacity="0.7"');
  const dome = `M${f(x - R)} ${f(base)}A${f(R)} ${f(R * 0.86)} 0 0 1 ${f(x + R)} ${f(base)}Z`;
  o += P(dome, C.snow, ` stroke="${C.ol}" stroke-width="2"`);
  o += P(`M${f(x + R * 0.15)} ${f(base - R * 0.85)}A${f(R)} ${f(R * 0.86)} 0 0 1 ${f(x + R)} ${f(base)}L${f(x + R * 0.55)} ${f(base)}Q${f(x + R * 0.7)} ${f(base - R * 0.5)} ${f(x + R * 0.15)} ${f(base - R * 0.85)}Z`, C.snowSh, ' opacity="0.9"');
  // block rows
  const rows = [0.22, 0.44, 0.64, 0.8];
  let bl = '';
  rows.forEach((u, i) => {
    const yy = base - R * 0.86 * u, hw = R * Math.sqrt(1 - u * u);
    bl += `M${f(x - hw)} ${f(yy)}L${f(x + hw)} ${f(yy)}`;
    const y0 = i ? base - R * 0.86 * rows[i - 1] : base, n = 5 - i;
    for (let k = 0; k < n; k++) { const xx = x - hw + (k + (i % 2 ? 0.75 : 0.35)) * (2 * hw / n); bl += `M${f(xx)} ${f(yy)}L${f(xx)} ${f(y0)}`; }
  });
  o += strokeP(bl, C.snowSh2, 1.4);
  // tunnel
  const tx = x + R * 0.55, tr = R * 0.42;
  o += P(`M${f(tx - tr)} ${f(base)}L${f(tx - tr)} ${f(base - tr * 0.75)}A${f(tr)} ${f(tr * 0.75)} 0 0 1 ${f(tx + tr * 1.3)} ${f(base - tr * 0.75)}L${f(tx + tr * 1.3)} ${f(base)}Z`, C.snow, ` stroke="${C.ol}" stroke-width="1.8"`);
  o += P(`M${f(tx + tr * 0.05)} ${f(base)}L${f(tx + tr * 0.05)} ${f(base - tr * 0.55)}A${f(tr * 0.55)} ${f(tr * 0.5)} 0 0 1 ${f(tx + tr * 1.1)} ${f(base - tr * 0.55)}L${f(tx + tr * 1.1)} ${f(base)}Z`, C.deep, ' opacity="0.75"');
  o += ell(x - R * 0.35, base - R * 0.58, R * 0.22, R * 0.08, C.snowLt, ' opacity="0.9" transform="rotate(-28 ' + f(x - R * 0.35) + ' ' + f(base - R * 0.58) + ')"');
  return o;
}
// a stone cairn (generic stacked rounded stones) with snow caps
function cairn(x, base, s, C) {
  let o = ell(x + 3, base + 2, 22 * s, 4 * s, C.snowSh2, ' opacity="0.6"');
  const st = [[0, 9, 20, 9], [-1, 24, 15, 7.5], [2, 37, 11, 6], [0, 47, 7, 5]];
  for (const [dx, dy, rx, ry] of st) {
    o += ell(x + dx * s, base - dy * s, rx * s, ry * s, C.rock, ` stroke="${C.ol}" stroke-width="1.6"`);
    o += ell(x + dx * s + rx * s * 0.25, base - dy * s + ry * s * 0.25, rx * s * 0.7, ry * s * 0.55, C.rockSh, ' opacity="0.55"');
    o += P(`M${f(x + dx * s - rx * s * 0.8)} ${f(base - dy * s - ry * s * 0.35)}Q${f(x + dx * s)} ${f(base - dy * s - ry * s * 1.35)} ${f(x + dx * s + rx * s * 0.8)} ${f(base - dy * s - ry * s * 0.35)}Q${f(x + dx * s)} ${f(base - dy * s - ry * s * 0.55)} ${f(x + dx * s - rx * s * 0.8)} ${f(base - dy * s - ry * s * 0.35)}Z`, C.snow);
  }
  return o;
}
// little pebbles half buried in snow
const pebbles = (x, y, s, C, r) => { let t = ''; for (let i = 0; i < 3; i++) { const px = x + (i - 1) * 9 * s + (r() - 0.5) * 4, rx = (3.5 + r() * 3) * s, col = [C.rock, C.rockLt, C.rockSh][i]; t += ell(px + 1, y + 1.5, rx * 1.1, rx * 0.5, C.snowSh2, ' opacity="0.7"') + ell(px, y, rx, rx * 0.6, col, ` stroke="${C.ol}" stroke-width="1"`) + P(`M${f(px - rx)} ${f(y - rx * 0.1)}Q${f(px)} ${f(y - rx * 0.9)} ${f(px + rx)} ${f(y - rx * 0.1)}Q${f(px)} ${f(y - rx * 0.35)} ${f(px - rx)} ${f(y - rx * 0.1)}Z`, C.snow); } return t; };
// a trail of little paw prints (hare / fox) from (x0, y0) along dx per step
function prints(x0, y0, n, dx, s, col, seed) {
  const r = rng(seed); let t = '';
  for (let i = 0; i < n; i++) { const x = x0 + i * dx, y = y0 + Math.sin(i * 0.9) * 3 * s + (i % 2 ? 4 * s : -4 * s); t += wrap(x, 10, X => ell(X, y, 3.2 * s, 1.6 * s, col) + ell(X + 4 * s * Math.sign(dx), y - 0.6 * s, 2.2 * s, 1.2 * s, col)); }
  return t;
}
const sparkles = (list, col, a = 0.9) => list.map(([x, y, s]) => wrap(x, s, X => P(star4(X, y, s), col, ` opacity="${a}"`))).join('');

// ---------------- FAR: hazy snow mountains, glacier range, ice-shelf coast, sea with far icebergs (0 0 1200 420) ----------------
const FAR_SEA = 336;
const BACK_MTN = [[40, 270, 170, 0.05], [230, 300, 200, -0.08], [420, 250, 160, 0.1], [600, 320, 210, 0], [800, 260, 170, -0.06], [985, 290, 190, 0.08], [1160, 240, 150, -0.05]];
const FRONT_MTN = [[130, 160, 130, 0.08], [330, 140, 120, -0.1], [510, 175, 140, 0.05], [705, 150, 125, -0.05], [890, 168, 140, 0.1], [1070, 145, 120, -0.08]];
const FAR_BERGS = [[90, 356, 16, 34, 'tab'], [268, 364, 22, 30, 'peak'], [470, 352, 13, 40, 'tab'], [655, 370, 26, 34, 'peak'], [842, 358, 15, 28, 'tab'], [1030, 366, 20, 40, 'peak']];
function far(m) {
  const B = pal('farB', m), F = pal('farF', m), S = pal('farS', m), SE = pal('sea', m);
  let o = '', defs = '';
  // back range (hazy, tall)
  for (const [x, h, w, sk] of BACK_MTN) o += wrap(x, w + 2, X => mountain(X, 340, h, w, [B.mtn, B.mtnSh, B.snow, B.snowSh], sk, 0.5));
  if (m === 'breezy') for (const [x, h, w, sk] of BACK_MTN) {   // powder streaming off the peaks (to the right)
    const ax = x + sk * w, ay = 340 - h;
    o += wrap(ax, 120, X => P(`M${f(X - 4)} ${f(ay + 4)}Q${f(X + 40)} ${f(ay - 10)} ${f(X + 110)} ${f(ay - 4)}Q${f(X + 50)} ${f(ay + 2)} ${f(X + 6)} ${f(ay + 12)}Z`, '#FFFFFF', ' opacity="0.55"') + P(`M${f(X + 10)} ${f(ay + 14)}Q${f(X + 50)} ${f(ay + 8)} ${f(X + 90)} ${f(ay + 12)}Q${f(X + 50)} ${f(ay + 16)} ${f(X + 14)} ${f(ay + 20)}Z`, '#FFFFFF', ' opacity="0.35"'));
  }
  // haze veil over the back range
  defs += lg('fh', 0, 0, 0, 1, [[0, B.haze, 0], [0.55, B.haze, 0.25], [1, B.haze, 0.7]]);
  o += rect(0, 120, W, 220, 'url(#fh)');
  // front glacier range
  for (const [x, h, w, sk] of FRONT_MTN) o += wrap(x, w + 2, X => mountain(X, 330, h, w, [F.ice, F.glacier, F.snow, F.snowSh], sk, 0.55));
  // the ice-shelf coast: opaque from y 296
  const shelf = x => 298 + wave([[3, 2, 0.5], [2, 5, 1.7], [1.2, 11, 0.3]])(x);
  o += P(bandD(shelf, FAR_SEA + 2), S.ice);
  o += P(bandD(x => shelf(x) + 9, FAR_SEA + 2), S.glacier, ' opacity="0.55"');
  o += P(bandD(shelf, shelf(0) + 0), S.snow);
  o += strokeP(edgeLine(shelf, 1.5), S.snow, 6) + strokeP(edgeLine(shelf, 6), S.snowSh, 2.2, ' opacity="0.8"');
  let cracks = ''; const rc = rng(5);
  for (let x = 30; x < W; x += 55 + rc() * 40) { const y0 = shelf(x) + 12; cracks += `M${f(x)} ${f(y0)}L${f(x + 2)} ${f(FAR_SEA - 2)}`; }
  o += strokeP(cracks, S.glacier, 1.6, ' opacity="0.8"');
  // the sea strip
  defs += lg('fs', 0, 0, 0, 1, [[0, SE.seaLt], [1, SE.sea]]);
  o += rect(0, FAR_SEA, W, 420 - FAR_SEA, 'url(#fs)');
  o += strokeP(`M0 ${FAR_SEA + 0.8}L${W} ${FAR_SEA + 0.8}`, SE.hl, 1.6, ' opacity="0.7"');
  let sh = ''; const rs = rng(m === 'rain' ? 9 : 8);
  for (let i = 0; i < 40; i++) { const x = rs() * W, y = FAR_SEA + 8 + rs() * 76, l = 10 + rs() * 28; sh += wrap(x, l, X => `M${f(X)} ${f(y)}L${f(X + l)} ${f(y)}`); }
  o += strokeP(sh, m === 'rain' ? SE.seaLt : SE.hl, 1.6, ` opacity="${m === 'rain' ? 0.45 : 0.6}"`);
  for (const [x, y, h, w, t] of FAR_BERGS) o += wrap(x, w + 4, X => iceberg(X, y, h, w, SE, t, x));
  if (m === 'sunny' || m === 'rainbow') o += sparkles([[140, 380, 5], [380, 396, 4], [560, 384, 5], [760, 400, 4], [930, 380, 5], [1120, 392, 4]], '#FFFFFF', 0.95);
  return svg(W, 420, `<!-- arctic far ${m}; ice shelf top y≈298 (opaque ≥ 296), sea horizon y ${FAR_SEA} -->` + o, defs);
}

// ---------------- MID: snow hills, pines, little icebergs, igloo, cairn, frozen inlet (0 0 1200 360) ----------------
const MID_OPAQUE = 230, MID_WL = 206;
const HILLS = [[110, 138, 105], [425, 162, 85], [760, 128, 115], [1040, 158, 90]];   // x, top y, half-width (gaps at x ≈ 270, 600, 905, 1180 show the far sea)
const PINES = [[72, 0.85], [108, 1.1], [146, 0.8], [412, 0.9], [446, 0.75], [716, 0.9], [756, 1.15], [800, 0.85], [1026, 0.95], [1062, 0.75]];
const MID_BERGS = [[262, 32, 40, 'peak'], [598, 22, 46, 'tab'], [910, 36, 40, 'peak'], [1185, 20, 34, 'tab']];
function mid(m) {
  const C = pal('mid0', m), N = pal('mid1', m);
  let o = '', defs = '';
  // the low shore band (≤ 228 everywhere → opaque from 230)
  const shore = x => 222 + wave([[3, 3, 0.4], [2, 7, 1.9]])(x);
  // little icebergs at the waterline, in the low gaps between hills (they float on the far layer's sea)
  for (const [x, h, w, t] of MID_BERGS) o += wrap(x, w + 4, X => iceberg(X, MID_WL, h, w, C, t, x + 3));
  // hills: round snow humps with a blue shadow on the right
  const hillD = (X, top, hw) => `M${f(X - hw * 1.25)} ${f(shore(X) + 4)}C${f(X - hw * 0.8)} ${f(top + 26)} ${f(X - hw * 0.45)} ${f(top)} ${f(X)} ${f(top)}C${f(X + hw * 0.45)} ${f(top)} ${f(X + hw * 0.8)} ${f(top + 26)} ${f(X + hw * 1.25)} ${f(shore(X) + 4)}Z`;
  for (const [x, top, hw] of HILLS) o += wrap(x, hw * 1.3, X => P(hillD(X, top, hw), C.snow, ` stroke="${C.ol}" stroke-width="1.6"`) + P(`M${f(X + hw * 0.1)} ${f(top + 2)}C${f(X + hw * 0.55)} ${f(top + 4)} ${f(X + hw * 0.85)} ${f(top + 30)} ${f(X + hw * 1.22)} ${f(shore(X) + 4)}L${f(X + hw * 0.5)} ${f(shore(X) + 4)}C${f(X + hw * 0.6)} ${f(top + 40)} ${f(X + hw * 0.45)} ${f(top + 16)} ${f(X + hw * 0.1)} ${f(top + 2)}Z`, C.snowSh, ' opacity="0.9"'));
  if (m === 'breezy') for (const [x, top, hw] of HILLS) o += wrap(x, 140, X => P(`M${f(X - 6)} ${f(top + 2)}Q${f(X + 50)} ${f(top - 12)} ${f(X + 130)} ${f(top - 6)}Q${f(X + 60)} ${f(top + 2)} ${f(X + 4)} ${f(top + 10)}Z`, '#FFFFFF', ' opacity="0.6"'));
  // pines on the hills
  const hillTop = x => { let y = shore(x); for (const [hx, top, hw] of HILLS) for (const X of [hx - W, hx, hx + W]) { const u = (x - X) / (hw * 1.15); if (Math.abs(u) < 1) y = Math.min(y, top + (shore(x) - top) * u * u); } return y; };
  PINES.forEach(([x, s], i) => { o += wrap(x, 40, X => pine(X, hillTop(x) + 10, 74 * s, C, i + 3)); });
  // the shore / snow plain
  defs += lg('mp', 0, 215, 0, 360, [[0, N.snow], [0.55, N.snow], [1, N.snowSh]], ' gradientUnits="userSpaceOnUse"');
  o += P(bandD(shore, 360), 'url(#mp)');
  o += strokeP(edgeLine(shore), N.ol, 1.4, ' opacity="0.6"') + strokeP(edgeLine(shore, 4), N.snowSh, 2, ' opacity="0.7"');
  // soft drift shadows across the plain
  let dr = ''; for (const [x, y, w] of [[120, 262, 170], [470, 252, 140], [760, 270, 190], [1040, 256, 150], [300, 330, 220], [880, 338, 200]]) dr += wrap(x, w, X => P(`M${f(X - w)} ${f(y)}Q${f(X)} ${f(y - 14)} ${f(X + w)} ${f(y)}Q${f(X)} ${f(y - 4)} ${f(X - w)} ${f(y)}Z`, N.snowSh, ' opacity="0.8"'));
  o += dr;
  // frozen inlet (flat ice with shine and cracks)
  const inlet = X => { let t = ell(X, 306, 130, 19, N.snowSh2) + ell(X, 304, 122, 15, m === 'rain' ? N.puddle : N.ice) + ell(X - 30, 300, 70, 5, N.iceLt, ' opacity="0.85"');
    t += strokeP(`M${f(X - 70)} ${f(306)}L${f(X - 40)} ${f(302)}L${f(X - 10)} ${f(308)}M${f(X + 20)} ${f(300)}L${f(X + 50)} ${f(307)}L${f(X + 84)} ${f(303)}`, N.snowLt, 1.6, ' opacity="0.9"');
    if (m !== 'breezy') t += ell(X + 40, 309, 40, 3, '#FFFFFF', ' opacity="0.5"');
    return t; };
  o += wrap(330, 135, inlet);
  // igloo + cairn + pebbles + a hare trail
  o += wrap(610, 90, X => igloo(X, 302, 58, N));
  o += wrap(1005, 36, X => cairn(X, 296, 1.3, N));
  const rp = rng(21); for (const [x, y] of [[180, 286], [820, 300], [1120, 320], [520, 340]]) o += wrap(x, 26, X => pebbles(X, y, 1.3, N, rp));
  o += prints(700, 336, 14, 26, 0.9, N.snowSh2, 3);
  if (m === 'rain' || m === 'rainbow') {   // meltwater puddles with a sky reflection
    for (const [x, y, w] of [[150, 318, 46], [800, 318, 36], [1120, 290, 30]]) o += wrap(x, w, X => ell(X, y, w, w * 0.18, N.puddle) + ell(X - w * 0.2, y - w * 0.05, w * 0.5, w * 0.06, N.puddleLt, ' opacity="0.9"'));
    o += strokeP(edgeLine(shore, 10), '#FFFFFF', 1.4, ' opacity="0.55"');   // wet sheen
  }
  if (m === 'sunny' || m === 'rainbow') o += sparkles([[200, 248, 4], [420, 270, 3.5], [700, 252, 4], [960, 276, 3.5], [1140, 250, 4], [60, 300, 3.5]], '#FFFFFF', 0.95);
  return svg(W, 360, `<!-- arctic mid ${m}; waterline y ${MID_WL}, shore top ≈ ${222}±5, opaque ≥ ${MID_OPAQUE} -->` + o, defs);
}

// ---------------- GROUND: soft snow field with blue shadows, mounds, pebbles, footprints (0 0 1200 260) ----------------
function ground(m) {
  const C = pal('ground', m);
  let o = '', defs = '';
  const edge = x => 40 + wave([[2.5, 2, 0.3], [1.4, 5, 1.1], [0.8, 13, 2]])(x);
  // snow mounds poking above the edge
  const MOUNDS = [[90, 24, 70], [380, 18, 90], [640, 28, 60], [905, 20, 100], [1140, 26, 70]];
  for (const [x, top, hw] of MOUNDS) o += wrap(x, hw + 2, X => P(`M${f(X - hw)} ${f(edge(X - hw) + 4)}C${f(X - hw * 0.6)} ${f(top)} ${f(X + hw * 0.5)} ${f(top - 2)} ${f(X + hw)} ${f(edge(X + hw) + 4)}Z`, C.snow, ` stroke="${C.snowSh2}" stroke-width="2"`) + P(`M${f(X + hw * 0.15)} ${f(top + 1)}C${f(X + hw * 0.6)} ${f(top + 2)} ${f(X + hw * 0.85)} ${f(top + 12)} ${f(X + hw)} ${f(edge(X + hw) + 4)}L${f(X + hw * 0.45)} ${f(edge(X) + 4)}Z`, C.snowSh, ' opacity="0.7"'));
  defs += lg('gs', 0, 36, 0, 260, [[0, C.snow], [0.35, C.snow], [0.72, mix(C.snow, C.snowSh, 0.6)], [0.86, C.snowSh], [1, GROUND_FILL[m]]], ' gradientUnits="userSpaceOnUse"');
  o += P(bandD(edge, 260), 'url(#gs)');
  o += strokeP(edgeLine(edge), C.snowSh2, 2.2) + strokeP(edgeLine(edge, 3), '#FFFFFF', 2.4, ' opacity="0.9"');
  // gentle blue shadow waves
  let sh = ''; for (const [x, y, w] of [[160, 82, 200], [560, 96, 240], [960, 78, 210], [360, 150, 260], [820, 168, 280], [80, 200, 200], [600, 214, 220]]) sh += wrap(x, w, X => P(`M${f(X - w)} ${f(y)}Q${f(X - w * 0.2)} ${f(y - 16)} ${f(X + w)} ${f(y)}Q${f(X)} ${f(y - 5)} ${f(X - w)} ${f(y)}Z`, C.snowSh, ' opacity="0.75"'));
  o += sh;
  // pebbles, tiny snow tufts, footprints
  const rp = rng(31); for (const [x, y] of [[240, 70, 1], [520, 130, 1.1], [760, 62, 0.9], [1060, 120, 1.1], [130, 160, 1], [940, 190, 1]]) o += wrap(x, 20, X => pebbles(X, y, 1, C, rp));
  o += prints(40, 110, 22, 52, 1.3, C.snowSh2, 7) + prints(700, 196, 12, -46, 1.1, C.snowSh2, 9);
  if (m === 'breezy') {   // wind ripples + low streaming powder
    let wr = ''; for (const [x, y, l] of [[100, 120, 90], [420, 76, 120], [660, 150, 100], [980, 104, 110], [300, 196, 90], [860, 220, 120]]) wr += wrap(x, l, X => `M${f(X)} ${f(y)}Q${f(X + l * 0.5)} ${f(y - 6)} ${f(X + l)} ${f(y)}`);
    o += strokeP(wr, C.snowSh2, 2, ' opacity="0.8"');
    for (const [x, top, hw] of MOUNDS) o += wrap(x, hw + 60, X => P(`M${f(X - 4)} ${f(top + 1)}Q${f(X + 40)} ${f(top - 9)} ${f(X + hw + 50)} ${f(top - 3)}Q${f(X + 40)} ${f(top + 3)} ${f(X + 4)} ${f(top + 7)}Z`, '#FFFFFF', ' opacity="0.65"'));
  }
  if (m === 'rain' || m === 'rainbow') {   // meltwater puddles
    const PUD = m === 'rain' ? [[300, 92, 60], [700, 128, 74], [1020, 84, 50], [140, 190, 56], [880, 206, 64]] : [[700, 128, 60], [140, 190, 46]];
    for (const [x, y, w] of PUD) o += wrap(x, w + 2, X => ell(X, y + 2, w + 3, w * 0.2 + 2, C.snowSh2, ' opacity="0.8"') + ell(X, y, w, w * 0.2, C.puddle) + ell(X - w * 0.25, y - w * 0.06, w * 0.45, w * 0.05, C.puddleLt) + (m === 'rain' ? ell(X + w * 0.25, y + 1, w * 0.18, w * 0.05, 'none', ` stroke="${C.puddleLt}" stroke-width="1.4"`) : ''));
    o += strokeP(edgeLine(edge, 7), '#FFFFFF', 1.6, ' opacity="0.6"');
  }
  if (m === 'sunny' || m === 'rainbow') o += sparkles([[200, 58, 5], [470, 104, 4], [690, 70, 5], [880, 140, 4], [1110, 66, 5], [60, 132, 4], [560, 176, 4.5], [1000, 172, 4]], '#FFFFFF', 0.95)
    + sparkles([[330, 64, 3], [790, 100, 3], [1160, 150, 3]], m === 'sunny' ? '#FFF2C8' : '#FCE6F0', 0.95);
  return svg(W, 260, `<!-- arctic snow field ${m}; snow edge y 37..43, opaque ≥ 46, fades to GROUND_FILL 222 → 260 -->` + o, defs);
}
const GROUND_FILL = Object.fromEntries(MOODS.map(m => [m, mix(pal('ground', m).snowSh, pal('ground', m).snowSh2, 0.35)]));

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
  const defs = rg('mg', [[0, '#FFFFFF', 0.7], [0.45, '#F4F8FC', 0.25], [1, '#F4F8FC', 0]]);
  return svg(200, 200, circ(100, 100, 99, 'url(#mg)') + circ(100, 100, 38, '#F6F9FC', ' stroke="#D6E2EC" stroke-width="3"') + circ(86, 90, 7, '#E6EEF5') + circ(112, 112, 5, '#E6EEF5'), defs);
}
// soft clouds (300 × 160) with a blue-grey belly
function cloud(i) {
  const shapes = [
    [[78, 102, 40], [126, 78, 52], [182, 86, 46], [226, 106, 34], [150, 112, 44], [104, 116, 30]],
    [[70, 108, 30], [112, 90, 42], [160, 76, 50], [208, 96, 38], [244, 112, 24], [150, 116, 36]],
    [[50, 112, 20], [86, 102, 28], [128, 94, 34], [174, 96, 32], [216, 104, 26], [252, 112, 18], [150, 116, 26]],
  ][i];
  const flat = i === 2 ? 122 : 130, xs = shapes.map(q => q[0]), x0 = Math.min(...xs), x1 = Math.max(...xs);
  const clip = `<clipPath id="cc${i}"><rect x="${x0 - 60}" y="-20" width="${x1 - x0 + 120}" height="${flat + 20}" rx="18"/></clipPath>`;
  const body = (dy, col) => shapes.map(([x, y, r]) => circ(x, y + dy, r, col)).join('');
  let o = clip + `<g clip-path="url(#cc${i})">` + body(0, '#D6E4EE') + body(-7, '#FFFFFF') + '</g>';
  o += shapes.slice(1, 3).map(([x, y, r]) => ell(x - r * 0.3, y - r * 0.5, r * 0.4, r * 0.18, '#FFFFFF', ' opacity="0.9"')).join('');
  return svg(300, 160, o);
}
// soft pastel rainbow (1000 × 500): centre (500, 500), outer radius 490, inner ≈ 382; the bands fade toward the open bottom
function rainbow() {
  const bands = ['#F7B7BE', '#F9CFA6', '#F8E7A8', '#C4E6C2', '#B5D8F1', '#CFC2EC'];
  const bw = 18;
  let o = '', R = 490;
  o += strokeP(`M${500 - R + 3} 500A${R - 3} ${R - 3} 0 0 1 ${500 + R - 3} 500`, '#FFFFFF', 6, ' opacity="0.7"');
  bands.forEach((c, i) => { const r = R - 6 - bw * (i + 0.5); o += `<path d="M${f(500 - r)} 500A${f(r)} ${f(r)} 0 0 1 ${f(500 + r)} 500" fill="none" stroke="${c}" stroke-width="${bw + 0.6}"/>`; });
  const rIn = R - 6 - bw * 6 - 3;
  o += strokeP(`M${f(500 - rIn)} 500A${f(rIn)} ${f(rIn)} 0 0 1 ${f(500 + rIn)} 500`, '#FFFFFF', 6, ' opacity="0.55"');
  const defs = lg('rf', 0, 0, 0, 1, [[0, '#FFFFFF'], [0.55, '#FFFFFF'], [1, '#FFFFFF', 0]]) + '<mask id="rm"><rect width="1000" height="500" fill="url(#rf)"/></mask>';
  return svg(1000, 500, `<g mask="url(#rm)">${o}</g>`, defs);
}

// Toto's seat (env/log.svg keeps its name): a round packed-snow pouf / ice-block stool with a puffy snow cap.
// Seat top centre (160, 34) (top face x 64..256, y 21..51), bottom y ≈ 128.
function log() {
  const ice = '#CFE6F2', iceSh = '#A9CDE0', iceLt = '#EAF5FB', deep = '#7FA8C2', snow = '#FBFDFF', snowSh = '#DCE9F2', ol = INK;
  let o = ell(162, 129, 132, 8, INK, ' opacity="0.14"');
  // little snow mounds at the base (behind)
  o += P('M22 128Q34 104 60 110Q76 114 80 128Z', snow, ` stroke="${ol}" stroke-width="3.4" stroke-linejoin="round"`);
  o += P('M240 128Q248 108 272 106Q294 108 300 128Z', snow, ` stroke="${ol}" stroke-width="3.4" stroke-linejoin="round"`);
  // the drum body of packed ice blocks
  const body = 'M66 38C64 66 64 96 66 116Q160 136 254 116C256 96 256 66 254 38Z';
  o += P(body, ice, ` stroke="${ol}" stroke-width="5" stroke-linejoin="round"`);
  o += `<clipPath id="lc"><path d="${body}"/></clipPath><g clip-path="url(#lc)">`;
  o += P('M206 30L270 30L270 140L214 140Q224 90 206 30Z', iceSh, ' opacity="0.75"');
  o += P('M60 30L104 30Q88 80 98 140L60 140Z', iceLt, ' opacity="0.8"');
  // block seams: two curved courses + offset verticals
  o += strokeP('M60 76Q160 92 260 76M60 104Q160 122 260 104', deep, 2.6, ' opacity="0.7"');
  o += strokeP('M112 54L110 82M178 56L178 86M232 52L232 80M86 82L86 110M146 88L146 118M212 86L212 114M120 112L118 136M190 116L190 136', deep, 2.4, ' opacity="0.65"');
  o += strokeP('M80 60q10 -3 18 0M150 66q12 -3 20 0M96 94q10 -3 18 0M164 100q12-3 20 0', '#FFFFFF', 2.4, ' opacity="0.8"');
  o += '</g>';
  // the top face (seat) of smooth snow
  o += ell(160, 36, 96, 15, snow, ` stroke="${ol}" stroke-width="4.5"`);
  o += ell(176, 39, 62, 7, snowSh, ' opacity="0.8"') + ell(128, 32, 30, 4, '#FFFFFF');
  // puffy snow cap draping over the rim, with little icicles under it
  const capD = 'M64 38C70 45 82 48 98 50C122 53 140 54 160 54C184 54 208 52 226 49C240 47 250 43 256 37C260 46 256 56 246 56Q238 66 228 60Q216 70 204 61Q192 70 180 62Q168 70 156 62Q144 70 132 62Q120 70 108 61Q96 68 88 59Q76 64 72 55Q62 52 64 38Z';
  o += P(capD, snow, ` stroke="${ol}" stroke-width="3.6" stroke-linejoin="round"`);
  o += strokeP('M96 58q10 4 20 1M150 63q10 3 20 0M206 58q8 3 16-1', snowSh, 2.6);
  for (const [x, y, l] of [[90, 62, 13], [118, 66, 9], [168, 67, 15], [196, 66, 10], [236, 60, 12]]) o += P(`M${x - 4.5} ${y}L${x + 4.5} ${y}L${x} ${y + l}Z`, iceLt, ` stroke="${ol}" stroke-width="2.4" stroke-linejoin="round"`);
  // a few sparkles
  o += P(star4(232, 92, 7), '#FFFFFF') + P(star4(90, 100, 5), '#FFFFFF');
  return svg(320, 140, o);
}

// ---------------- particles (0 0 32 32 unless noted) ----------------
const S = (b, d = '') => svg(32, 32, b, d);
const PARTICLES = {
  // ---- arctic weather ----
  // powder flake: a soft white glow, a white core with a faint ice-blue rim (reads on pale sky)
  snow: () => S(circ(16, 16, 14, 'url(#sn)') + circ(16, 16, 5.4, '#FFFFFF', ' stroke="#C9DDEB" stroke-width="1"'), rg('sn', [[0, '#FFFFFF', 0.9], [0.5, '#F2F8FC', 0.35], [1, '#F2F8FC', 0]])),
  // wind-blown powder streak (64 × 16), head on the RIGHT, thin tail to the left
  drift: () => svg(64, 16, P('M2 9Q24 4 50 5.5Q61 6 61 9Q61 12 50 12Q26 12.5 2 9Z', 'url(#dr)', ' stroke="#C4D8E6" stroke-width="0.8" stroke-opacity="0.8"') + ell(52, 8.6, 7, 3, '#FFFFFF', ' opacity="0.95"') + circ(40, 4, 1.4, '#FFFFFF', ' opacity="0.8"') + circ(30, 13, 1.1, '#FFFFFF', ' opacity="0.7"'), lg('dr', 0, 0, 1, 0, [[0, '#FFFFFF', 0.1], [0.5, '#F4F9FD', 0.85], [1, '#FFFFFF', 1]])),
  // 4-point ice sparkle with a pale blue edge
  glint: () => S(circ(16, 16, 10, '#F0F8FF', ' opacity="0.6"') + P(star4(16, 16, 14, 0.16), '#FFFFFF', ' stroke="#9EC6DE" stroke-width="1.1" stroke-linejoin="round"') + P(star4(16, 16, 6, 0.2), '#FFFFFF', ' transform="rotate(45 16 16)"') + circ(16, 16, 2.4, '#FFFFFF')),
  // six-armed snowflake: white arms over a slate-blue outline
  flake: () => S(strokeP(flakeD(16, 16, 13), '#8DB0C8', 4.2) + strokeP(flakeD(16, 16, 13), '#FFFFFF', 2.2) + circ(16, 16, 3, '#FFFFFF', ' stroke="#8DB0C8" stroke-width="1"')),
  // a raindrop streak (12 × 48), falling DOWN
  rain: () => svg(12, 48, P('M6 2C6.8 14 8.6 30 8.6 40A2.6 2.6 0 0 1 3.4 40C3.4 30 5.2 14 6 2Z', 'url(#rn)', ' stroke="#7F9CB2" stroke-width="0.9" stroke-opacity="0.9"') + circ(5.2, 40, 0.9, '#FFFFFF', ' opacity="0.9"'), lg('rn', 0, 0, 0, 1, [[0, '#E2EEF5', 0.1], [0.5, '#A8C2D4', 0.9], [1, '#F4FAFD', 1]])),
  // a fat drop (24 × 32) falling from an icicle
  drip: () => svg(24, 32, P('M12 2C14 9 21 15 21 21A9 9 0 0 1 3 21C3 15 10 9 12 2Z', '#DCEEF7', ' stroke="#8AAFC6" stroke-width="1.5"') + P('M8 19Q8 15 11 12', 'none', ' stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"') + circ(15.5, 24, 1.6, '#FFFFFF', ' opacity="0.8"')),
  // 4-point twinkle with a thin pale-gold edge
  sparkle: () => S(circ(16, 16, 9, '#FFF6DC', ' opacity="0.55"') + `<path d="M16 2Q18 14 30 16Q18 18 16 30Q14 18 2 16Q14 14 16 2Z" fill="#FFFFFF" stroke="#E4C680" stroke-width="1.1" stroke-linejoin="round"/>` + circ(16, 16, 3, '#FFF4D2')),
  star: () => S(`<path d="M16 3L19.8 11.2L28.4 12.2L22 18.2L23.7 27L16 22.6L8.3 27L10 18.2L3.6 12.2L12.2 11.2Z" fill="#FFE08A" stroke="#D3A245" stroke-width="1.8" stroke-linejoin="round"/><path d="M12.5 13.5L15 9" stroke="#FFF3C6" stroke-width="2" stroke-linecap="round"/>`),
  // powder-snow puff: a soft white-blue cloud with a few powder bits (near-white, tints well to #F4FAFF)
  puff: () => S(`<path d="M5 22a6 6 0 0 1 3-10a7 7 0 0 1 13-2.5a6 6 0 0 1 5 10a5 5 0 0 1-5 6.5H10a5 5 0 0 1-5-4Z" fill="#E2EEF6" opacity="0.9" transform="translate(0 1.5)"/><path d="M5 22a6 6 0 0 1 3-10a7 7 0 0 1 13-2.5a6 6 0 0 1 5 10a5 5 0 0 1-5 6.5H10a5 5 0 0 1-5-4Z" fill="#FFFFFF" opacity="0.95"/>`
    + ell(13, 13, 3.4, 1.8, '#FFFFFF') + [[3, 12, 2], [28, 9, 1.6], [27, 27, 1.8], [5, 28, 1.5], [17, 3, 1.6]].map(([x, y, r]) => circ(x, y, r, '#F4F9FD', ' stroke="#D4E4EF" stroke-width="0.6"')).join('')),
  // tiny knitted pennant (a) / tiny snowflake (b) — white/grey so the renderer can tint them
  confetti_a: () => S(P('M6 5L27 9L9 27Z', '#FFFFFF', ' stroke="#D8D8D8" stroke-width="1.2" stroke-linejoin="round"') + strokeP('M10 10l3 3 3-3M10 15l3 3 3-3M15 11l3 3 3-3', '#DADADA', 1.2) + strokeP('M6 4L5 29', '#BDBDBD', 1.8)),
  confetti_b: () => S(strokeP(flakeD(16, 16, 13), '#DADADA', 4) + strokeP(flakeD(16, 16, 13), '#FFFFFF', 2.2)),
  // icy glitter (the 'bubbles' burst and the 'pollen' motes)
  bubble: () => S(circ(16, 16, 15, 'url(#bb)') + P(star4(16, 16, 11, 0.16), '#FFFFFF', ' stroke="#A9CCE2" stroke-width="1" stroke-linejoin="round"') + circ(16, 16, 3, '#FFFFFF', ' stroke="#BFD9EA" stroke-width="0.8"'), rg('bb', [[0, '#F2FAFF', 0.9], [0.35, '#E2F1FB', 0.45], [1, '#E2F1FB', 0]])),
  pollen: () => S(circ(16, 16, 15, 'url(#p)') + circ(16, 16, 3.6, '#FFFFFF') + circ(15, 15, 1.4, '#FFFFFF'), rg('p', [[0, '#F4FAFF', 0.95], [0.3, '#DDEEF9', 0.45], [1, '#DDEEF9', 0]])),
  // ---- legacy jungle sprites (kept so an old weather table still loads; not used by the arctic weathers) ----
  petal_a: () => S(`<path d="M16 29C9 25 5 18 7 11C8 6 12 4 14.5 7L16 9L17.5 7C20 4 24 6 25 11C27 18 23 25 16 29Z" fill="#F7CBD6" stroke="#D99AAE" stroke-width="1.3" stroke-linejoin="round"/>`),
  petal_b: () => S(blossom(16, 16, 15, '#F6C6D2', '#F2D27E', ' stroke="#D99AAE" stroke-width="1.1"') + circ(16, 16, 4.4, '#F2D27E', ' stroke="#D2A84E" stroke-width="0.9"')),
  leaf_a: () => S(P(leafD(16, 30, 28, 20, 0), '#9CC388', ' stroke="#5F8A52" stroke-width="1.4" stroke-linejoin="round"') + strokeP('M16 29L16 6', '#6F9A5E', 1.2)),
  leaf_b: () => S(P(leafD(16, 30, 28, 20, 0), '#E4B46C', ' stroke="#A97A3E" stroke-width="1.4" stroke-linejoin="round"') + strokeP('M16 29L16 6', '#BF8E4E', 1.2)),
  mist: () => svg(64, 40, ell(32, 22, 31, 16, 'url(#mi)') + ell(24, 20, 16, 11, 'url(#mi)') + ell(42, 18, 15, 10, 'url(#mi)'), rg('mi', [[0, '#FFFFFF', 0.9], [0.5, '#FFFFFF', 0.45], [1, '#FFFFFF', 0]])),
  dew: () => S(circ(16, 16, 12, 'url(#dw)') + P('M16 9C17 12 20 14.5 20 17.5A4 4 0 0 1 12 17.5C12 14.5 15 12 16 9Z', '#EAF6FA', ' stroke="#9CC3D2" stroke-width="1"') + P(star4(22, 9, 5), '#FFFFFF'), rg('dw', [[0, '#FFFFFF', 0.6], [1, '#FFFFFF', 0]])),
  plankton: () => S(circ(16, 16, 6, '#FFFFFF', ' opacity="0.9"') + circ(16, 16, 12, 'url(#pk)'), rg('pk', [[0, '#FFFFFF', 0.6], [1, '#FFFFFF', 0]])),
  firefly: () => S(circ(16, 16, 16, 'url(#ff)') + circ(16, 16, 4.6, '#FFFBE0') + circ(16, 16, 2.4, '#FFFFFF'), rg('ff', [[0, '#FFF6C8', 0.95], [0.3, '#FFEFB0', 0.5], [1, '#FFEFB0', 0]])),
  dragonfly_s: () => svg(64, 64, strokeP(flakeD(32, 32, 24), '#8DB0C8', 5) + strokeP(flakeD(32, 32, 24), '#FFFFFF', 2.8)),
};

// ---------------- arctic items: 128 × 128 stickers ----------------
// Style: every part = shade fill + the lighter fill shifted up-left and clipped (leaves a darker crescent lower-right) + an
// outline in a darker ink tone of the fill; a white sticker border (stroke 14 around the merged silhouette) with a thin
// slate-ink line around the whole silhouette (bold read at 65 px on the globe's pale-blue glass) and a faint drop shadow.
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
};
const ARCTIC_ITEMS = ['animal_bear', 'animal_penguin', 'animal_whale', 'animal_owl', 'animal_fish', 'animal_bird', 'home_cave', 'home_iceberg', 'home_sea', 'home_tree', 'home_lake', 'home_nest'];

// ---------------- write ----------------
function main() {
  const env = path.join(A, 'env'), par = path.join(A, 'particles'), items = path.join(A, 'items');
  fs.mkdirSync(env, { recursive: true }); fs.mkdirSync(par, { recursive: true }); fs.mkdirSync(items, { recursive: true });
  for (const old of ['morning', 'noon', 'sunset', 'night', 'spring', 'summer', 'autumn', 'winter']) for (const l of ['far', 'mid', 'ground']) { const p = path.join(env, `${l}_${old}.svg`); if (fs.existsSync(p)) fs.unlinkSync(p); }
  const out = {};
  for (const m of MOODS) { out[`far_${m}`] = far(m); out[`mid_${m}`] = mid(m); out[`ground_${m}`] = ground(m); }
  out.sun = sun(); out.moon = moon(); [0, 1, 2].forEach(i => { out['cloud' + (i + 1)] = cloud(i); }); out.log = log(); out.rainbow = rainbow();
  for (const [n, s] of Object.entries(out)) fs.writeFileSync(path.join(env, n + '.svg'), s);
  for (const [n, fn] of Object.entries(PARTICLES)) fs.writeFileSync(path.join(par, n + '.svg'), fn());
  for (const [n, fn] of Object.entries(ITEMS)) fs.writeFileSync(path.join(items, n + '.svg'), fn().svg(ITEM_FIT[n]));
  console.log('env:', Object.keys(out).map(n => `${n} ${(out[n].length / 1024).toFixed(1)}k`).join(', '));
  console.log('particles:', Object.keys(PARTICLES).join(', '));
  console.log('items:', Object.keys(ITEMS).join(', '));
  console.log('GROUND_FILL (render.js FLOOR):', JSON.stringify(GROUND_FILL));
}
if (require.main === module) main();
module.exports = { rawItem, MOODS, GROUND_FILL, HAZE, SKY, MID_OPAQUE, FAR_SEA, MID_WL, ITEM_NAMES: Object.keys(ITEMS), ARCTIC_ITEMS, PARTICLE_NAMES: Object.keys(PARTICLES) };
