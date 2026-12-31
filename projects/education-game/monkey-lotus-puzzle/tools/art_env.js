// Tibu's Lotus Pond Puzzle: ONE jungle lotus pond in four seasons — environment + particle art generator
// (100 % original, procedurally laid out flat-cartoon SVG; no traced or copied art). The jungle props (hills, emergent trees,
// far waterfall, palms, bananas, elephant ears, ferns, blossom trees, lianas) are ported from Bin's Jungle Blooms
// (../turtle-jungle-blooms/tools/art_env.js); the near ground is new: a mossy bank strip and a calm jade-teal lotus pond.
// Usage: node tools/art_env.js            Preview scenes + seam proof + sheet: node tools/env_scenes.js
//
// Writes (DESIGN §E.1 / §E.5)
//   game/assets/default/env/{far,mid,ground}_{spring,summer,autumn,winter}.svg (deletes the toy room: *_{morning,noon,sunset,night},
//   tree_*, windmill_wheel, nightlight), env/sun.svg, env/moon.svg (= the pale winter sun disc behind mist streaks),
//   env/cloud_a, cloud_b (soft white clouds), cloud_grey (an autumn rain cloud) — 300 × 160
//   game/assets/default/particles/{hay (water droplet), petal (blossom petal), rain (12 × 48 streak, falls DOWN), drip (24 × 32 fat
//   drop), mist (64 × 40 fog puff), dew, butterfly (64 × 64, top view, head UP: render scales x by flipX for the wing beat),
//   dragonfly (64 × 64, side view facing RIGHT), sparkle, mote, dot, star, confetti_a/b, splash (ripple ring), droplet, dust}
//
// Layer geometry (svg px; every layer tiles at x 0 / 1200: band edges are sums of sines with integer periods over W and every
// object crossing an edge is drawn again at x ± W):
//   far    0 0 1200 720 : transparent y < 360 (sky shows); hazy hills (top ≈ y 430), emergent trees (crowns ≈ y 350..410), the far
//                         waterfall cliff, canopy bands; OPAQUE y ≥ 600 (FAR_OPAQUE).
//   mid    0 0 1200 300 : transparent top; palms (crowns ≈ y 30), bananas, elephant ears, ferns, blossom trees standing on the far
//                         bank at MID_BASE y 212, a bushy back band (opaque y ≥ 196 = MID_OPAQUE); mossy verge below.
//   ground 0 0 1200 260 : grass / reeds over the bank top (y 0..30, transparent between); the mossy BANK strip (top edge ≈ y 26,
//                         earthy lip at ≈ y 50); the WATER LINE GROUND_LINE y 56 (= L.shoreY on screen); calm jade-teal pond water
//                         y 56 → 260 (#9FCFC4 → #7DB8B0, season-cast) with soft ripple lines and, in the far water (y 60..120 only),
//                         a few muted sage lotus pads and closed buds — never answer colours; the rows' water (lower) stays quiet.
//                         Render fills below y 260 with WATER_BOTTOM[m].
// Colour rule: every surface is a muted pastel pulled toward the season sky haze — calmer than the answer colours
// (#E84A4A #3C8DE8 #FFD23F #4CC26B #FF9A2E #8E44AD #FF8FC0).
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const W = 1200;
const INK = '#2E3A2C';   // deep forest-ink outline (DESIGN §3)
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
const lg = (id, x1, y1, x2, y2, stops) => `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">` + stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a !== 1 ? ` stop-opacity="${a}"` : ''}/>`).join('') + '</linearGradient>';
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
// outline trick: draw the group once with a thick stroke, then again plain on top → one clean outer outline
let OID = 0;   // geometry drawn once; a <use> (forward reference) behind it carries the thick outline stroke
const outlined = (body, col, w) => { const id = 'o' + (++OID).toString(36); return `<use href="#${id}" stroke="${col}" stroke-width="${f(w)}" stroke-linejoin="round"/><g id="${id}">${body}</g>`; };
// a compact pointed blade from p along unit (ux, uy), length len, half-width w, tip bent down by bend·len
const bladeD = (px, py, ux, uy, len, w, bend = 0) => { const tx = px + ux * len, ty = py + uy * len + bend * len, mx = px + ux * len * 0.45, my = py + uy * len * 0.45 + bend * len * 0.2; return `M${f(px)} ${f(py)}Q${f(mx - uy * w)} ${f(my + ux * w)} ${f(tx)} ${f(ty)}Q${f(mx + uy * w)} ${f(my - ux * w)} ${f(px)} ${f(py)}Z`; };
// a simple pointed leaf (base at x,y, pointing along rot degrees; 0 = up)
function leafD(x, y, L, Wd, rot) {
  const a = rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const T = (px, py) => [x + px * c - py * s, y + px * s + py * c];
  const p = [T(0, 0), T(Wd * 0.62, -L * 0.42), T(0, -L), T(-Wd * 0.62, -L * 0.42)];
  return `M${f(p[0][0])} ${f(p[0][1])}Q${f(p[1][0])} ${f(p[1][1])} ${f(p[2][0])} ${f(p[2][1])}Q${f(p[3][0])} ${f(p[3][1])} ${f(p[0][0])} ${f(p[0][1])}Z`;
}
// a heart leaf (elephant ear): attach point at x,y, tip pointing along rot degrees (0 = down)
function heartD(x, y, L, rot) {
  const a = rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const T = (px, py) => { const q = [x + px * c - py * s, y + px * s + py * c]; return f(q[0]) + ' ' + f(q[1]); };
  return `M${T(0, 0)}C${T(-0.3 * L, -0.28 * L)} ${T(-0.72 * L, 0.05 * L)} ${T(-0.5 * L, 0.42 * L)}C${T(-0.34 * L, 0.7 * L)} ${T(-0.1 * L, 0.85 * L)} ${T(0, L)}C${T(0.1 * L, 0.85 * L)} ${T(0.34 * L, 0.7 * L)} ${T(0.5 * L, 0.42 * L)}C${T(0.72 * L, 0.05 * L)} ${T(0.3 * L, -0.28 * L)} ${T(0, 0)}Z`;
}
// a tiny 5-petal blossom
function blossom(x, y, r, col, centre, extra = '') {
  let t = '';
  for (let k = 0; k < 5; k++) { const a = (k * 72 - 90) * Math.PI / 180; t += circ(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.5, col, extra); }
  return t + circ(x, y, r * 0.3, centre);
}

// ---------------- sky + palettes ----------------
const MOODS = ['spring', 'summer', 'autumn', 'winter'];
// DESIGN §6 sky (top → bottom/horizon over 0..groundY)
const SKY = {
  spring: { top: '#BFE3EE', bottom: '#E8F3DA' },
  summer: { top: '#A9DDF0', bottom: '#F4F0C8' },
  autumn: { top: '#A8BCC4', bottom: '#D9DEC8' },
  winter: { top: '#D5E2E2', bottom: '#EEF2E8' },
};
// haze = the sky colour just above the hills (≈ 80 % down the gradient)
const HAZE = Object.fromEntries(MOODS.map(m => [m, mix(SKY[m].top, SKY[m].bottom, 0.8)]));
const HAZE_BASE = { farB: 0.66, far0: 0.54, far1: 0.44, far2: 0.34, far3: 0.26, mid0: 0.2, mid1: 0.07, mid2: 0.03, ground: 0 };
// winter = misty: everything pulled further into the fog (but the ground stays readable); autumn a little hazier (rain)
const HAZE_K = { spring: [1, 0], summer: [0.92, 0], autumn: [1.12, 0.02], winter: [1.35, 0.08] };
const hazeAmt = (layer, m) => Math.min(0.86, HAZE_BASE[layer] * HAZE_K[m][0] + HAZE_K[m][1]);
// season colour cast on every surface (before the haze): [toward, amount, desaturate]
const CAST = { spring: ['#F2F8E4', 0.07, 0], summer: ['#FFF6D6', 0.12, 0], autumn: ['#71878C', 0.17, 0.16], winter: ['#DCE7EA', 0.24, 0.42] };
const COMMON = {
  leaf: '#8FAE7E', leafSh: '#759766', leafLt: '#B0C9A0',
  deep: '#6E8D66', deepSh: '#5A7855',
  fern: '#7FA06E', fernLt: '#A6C292',
  sage: '#A9C29A', sageSh: '#92AD83',
  palm: '#97B27F', palmSh: '#7A9866',
  banana: '#AEC68E', bananaSh: '#8EAA72',
  bark: '#8A6A4E', barkSh: '#6E523C', barkLt: '#A88464',
  trunk: '#A59C87', trunkSh: '#8B826F',
  earth: '#C9B08A', earthSh: '#B39870', earthLt: '#DDCBA8', earthDk: '#9E8463', path: '#D9C8A6',
  moss: '#9DB683', mossSh: '#84A06D', mossLt: '#BCD0A4',
  rock: '#BDB6A8', rockSh: '#A29B8E', rockLt: '#D6D0C4',
  pink: '#F3C6D0', pinkSh: '#E2A7B6', pinkLt: '#FBE3E8',
  cream: '#F6EEDB', gold: '#EAD08E',
  shroom: '#E8B49C', shroomSh: '#D29A82', stem: '#F2E6D0',
  amber: '#DDB070', amberSh: '#C4955A',
  water: '#BCD9D6', waterSh: '#9EC3C2', waterLt: '#E8F3EF',
  line: '#5E6E58',
  pond: '#9FCFC4', pondDeep: '#7DB8B0', pondLt: '#D4ECE5', pondSh: '#8CC2BA', pad: '#A9C29A', padSh: '#8FAE84', padLt: '#C4D6B6', bud: '#E6CDCD', budSh: '#CFB0B2',
  reed: '#A7B583', reedSh: '#8C9B6B', cattail: '#A88A68',
};
function castC(c, m) { const [to, a, ds] = CAST[m]; return mix(desat(c, ds), to, a); }
function pal(layer, m) {
  const o = {}, h = hazeAmt(layer, m);
  for (const [k, v] of Object.entries(COMMON)) o[k] = mix(castC(v, m), HAZE[m], h);
  o.ol = mix(castC(COMMON.line, m), HAZE[m], Math.min(0.9, h * 1.3));
  o.hl = mix(castC('#FFFFFF', m), HAZE[m], h);
  o.haze = HAZE[m]; o.m = m; o.h = h;
  return o;
}

// ---------------- jungle props (x, base = ground line, s = scale, C = palette) ----------------
// canopy band: a filled band plus round leafy bumps along its top, with soft highlights
function canopy(yf, bottom, fill, seed, r0, r1, step, lt, ltA = 0.45, extra = null) {
  const r = rng(seed); let o = '', hi = '';
  const n = Math.round(W / step), bumps = [];
  for (let i = 0; i < n; i++) { const x = i * step + (r() - 0.5) * step * 0.4, rr = r0 + r() * (r1 - r0); bumps.push([x, yf(x) + rr * 0.35, rr]); }
  o += P(bandD(yf, bottom), fill);
  for (const [x, y, rr] of bumps) {
    o += wrap(x, rr + 1, X => circ(X, y, rr, fill));
    if (lt) hi += wrap(x, rr + 1, X => ell(X - rr * 0.22, y - rr * 0.42, rr * 0.52, rr * 0.3, lt, ` opacity="${ltA}"`));
  }
  if (extra) bumps.forEach((b, i) => { o += extra(b, i); });
  return o + hi;
}
// a tall emergent rainforest tree (far): thin trunk, a few branches, a wide flat umbrella crown
function emergent(x, base, h, s, C, seed, m, layerKey) {
  const r = rng(seed), top = base - h;
  let o = P(tube([[x, base], [x + 4 * s, base - h * 0.5], [x - 2 * s, top + 10 * s]], [13 * s, 9 * s, 6 * s], 6), C.trunkSh);
  o += strokeP(`M${f(x - 2 * s)} ${f(top + 14 * s)}Q${f(x - 20 * s)} ${f(top + 4 * s)} ${f(x - 34 * s)} ${f(top - 2 * s)}M${f(x)} ${f(top + 16 * s)}Q${f(x + 22 * s)} ${f(top + 6 * s)} ${f(x + 36 * s)} ${f(top)}`, C.trunkSh, 4 * s);
  const pts = [];
  for (let k = -3; k <= 3; k++) pts.push([x + k * 17 * s + (r() - 0.5) * 6 * s, top - (10 - k * k) * 1.3 * s, (21 - Math.abs(k) * 2.2) * s * (0.9 + r() * 0.2)]);
  for (const [cx, cy, rr] of pts) o += circ(cx, cy + rr * 0.25, rr, C.deep);
  for (const [cx, cy, rr] of pts) o += ell(cx - rr * 0.2, cy - rr * 0.2, rr * 0.62, rr * 0.38, C.leaf, ' opacity="0.8"');
  if (m === 'spring') for (let i = 0; i < 5; i++) { const q = pts[Math.floor(r() * pts.length)]; o += circ(q[0] + (r() - 0.5) * q[2], q[1] + (r() - 0.6) * q[2] * 0.6, 4.5 * s, C.pink); }
  if (m === 'autumn') for (let i = 0; i < 3; i++) { const q = pts[Math.floor(r() * pts.length)]; o += circ(q[0] + (r() - 0.5) * q[2], q[1] + (r() - 0.6) * q[2] * 0.5, 6 * s, C.amber, ' opacity="0.8"'); }
  return o;
}
// a feathery frond (palm / fern): leaflets along a smooth rib
function frond(pts, s, cols, o = {}) {
  const d = spline(pts, null, o.n || 8); let t = '';
  const L = o.L || 26 * s, n = d.length, step = o.step || 2, w0 = o.w || 3.6 * s;
  for (let i = 2; i < n - 1; i += step) {
    const a = d[i - 1], b = d[i + 1]; let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const u = i / (n - 1), len = L * (0.3 + 0.7 * Math.sin(Math.PI * Math.min(0.98, u * 0.9 + 0.08)));
    for (const side of [-1, 1]) {
      const nx = -ty * side, ny = tx * side;
      const dx = nx * 0.72 + tx * 0.6, dy = ny * 0.72 + ty * 0.6 + (o.droop == null ? 0.35 : o.droop), dl = Math.hypot(dx, dy), ux = dx / dl, uy = dy / dl;
      const p = d[i];
      t += P(bladeD(p[0], p[1], ux, uy, len, w0 * 0.75, 0.14), cols[((i / step) | 0) % cols.length]);
    }
  }
  return t + strokeP(line(d), o.rib || cols[cols.length - 1], (o.ribW || 2.4) * s);
}
// a palm: curved ringed trunk, 7 drooping fronds, coconuts; returns { o, tips } (frond tips for lianas)
function palm(x, base, s, C, lean, seed) {
  const r = rng(seed), T = [x + lean * s, base - 182 * s];
  const tp = [[x, base + 2], [x + lean * 0.15 * s, base - 70 * s], [x + lean * 0.55 * s, base - 150 * s], T];
  let o = P(tube(tp, [17 * s, 15 * s, 12 * s, 10 * s], 8), C.trunk);
  const sd = spline(tp, [17 * s, 15 * s, 12 * s, 10 * s], 8); let rings = '';
  for (let i = 2; i < sd.length - 2; i += 2) { const [px, py, w] = sd[i]; rings += `M${f(px - w * 0.45)} ${f(py)}q${f(w * 0.45)} ${f(3 * s)} ${f(w * 0.9)} 0`; }
  o += strokeP(rings, C.trunkSh, 1.8 * s);
  o += P(tube(tp.map(p => [p[0] - 3 * s, p[1]]), [5 * s, 4 * s, 3 * s, 2 * s], 6), C.hl, ' opacity="0.25"');
  const tips = [];
  const fr = [[-170, 104], [-145, 112], [-118, 82], [-62, 82], [-35, 112], [-10, 104], [-90, 46]];
  let fo = '';
  fr.forEach(([ang, len], i) => {
    const a = (ang + (r() - 0.5) * 10) * Math.PI / 180, L = len * s;
    const p1 = [T[0] + Math.cos(a) * L * 0.4, T[1] + Math.sin(a) * L * 0.4 - 12 * s];
    const p2 = [T[0] + Math.cos(a) * L * 0.8, T[1] + Math.sin(a) * L * 0.72 + 6 * s];
    const p3 = [T[0] + Math.cos(a) * L * 1.0, T[1] + Math.sin(a) * L * 0.62 + 30 * s * Math.abs(Math.cos(a))];
    tips.push(p2);
    fo += frond([T, p1, p2, p3], s, i % 2 ? [C.palm, C.palmSh] : [C.palmSh, C.palm], { L: 30 * s, w: 4.4 * s, rib: C.palmSh, ribW: 2.6 });
  });
  o += outlined(fo, C.ol, 2.2 * s);
  for (const [dx, dy] of [[-6, 6], [5, 8], [0, 13]]) o += circ(T[0] + dx * s, T[1] + dy * s, 6 * s, C.barkSh, ` stroke="${C.ol}" stroke-width="${f(1.4 * s)}"`);
  return { o, tips };
}
// a hanging liana from (x, y0) down to y1 with little leaf pairs
function liana(x, y0, y1, s, C, seed) {
  const r = rng(seed), pts = [];
  const sway = (r() - 0.5) * 30 * s;
  for (let i = 0; i <= 8; i++) { const u = i / 8; pts.push([x + Math.sin(u * Math.PI) * sway + Math.sin(u * 9 + seed) * 3 * s, y0 + (y1 - y0) * u]); }
  let o = strokeP(line(spline(pts, null, 4)), C.ol, 4.2 * s) + strokeP(line(spline(pts, null, 4)), C.barkLt, 2.4 * s);
  for (let i = 1; i <= 8; i++) {
    const [px, py] = pts[i], side = i % 2 ? 1 : -1;
    o += P(leafD(px, py, 13 * s, 8 * s, side * 120), i % 3 ? C.fern : C.fernLt, ` stroke="${C.ol}" stroke-width="${f(1.1 * s)}"`);
  }
  return o;
}
// a banana plant: pseudo-stem + 5 big paddle leaves with tears
function banana(x, base, s, C, seed, m) {
  const r = rng(seed), T = [x, base - 74 * s];
  let o = P(tube([[x, base + 2], [x + 1 * s, base - 40 * s], T], [20 * s, 16 * s, 12 * s], 6), C.bananaSh, ` stroke="${C.ol}" stroke-width="${f(1.8 * s)}"`);
  o += strokeP(`M${f(x - 4 * s)} ${f(base - 4 * s)}L${f(x - 3 * s)} ${f(T[1] + 8 * s)}`, C.hl, 2 * s, ' opacity="0.35"');
  const LV = [[-160, 104], [-122, 120], [-86, 112], [-52, 124], [-18, 104]];
  let lv = '';
  LV.forEach(([ang, len], i) => {
    const a = (ang + (r() - 0.5) * 8) * Math.PI / 180, L = len * s;
    const p = [T, [T[0] + Math.cos(a) * L * 0.35, T[1] + Math.sin(a) * L * 0.35 - 8 * s], [T[0] + Math.cos(a) * L * 0.72, T[1] + Math.sin(a) * L * 0.72 - 2 * s], [T[0] + Math.cos(a) * L, T[1] + Math.sin(a) * L + 22 * s * Math.abs(Math.cos(a))]];
    const amber = m === 'autumn' && i === 4;
    const col = amber ? mix(C.banana, C.amber, 0.55) : i % 2 ? C.banana : mix(C.banana, C.bananaSh, 0.45);
    lv += P(tube(p, [4 * s, 30 * s, 32 * s, 3 * s], 8), col);
    const d = spline(p, null, 8);
    lv += strokeP(line(d), C.hl, 2 * s, ' opacity="0.5"');
    // a few tears from the edge toward the midrib
    let tears = '';
    for (const k of [9, 15, 21]) { if (r() < 0.35) continue; const q = d[k], qb = d[k + 1]; let tx = qb[0] - q[0], ty = qb[1] - q[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l; const side = r() < 0.5 ? 1 : -1, w = 14 * s; tears += `M${f(q[0] - ty * side * w)} ${f(q[1] + tx * side * w)}L${f(q[0] - ty * side * 3 * s + tx * 3 * s)} ${f(q[1] + tx * side * 3 * s + ty * 3 * s)}`; }
    lv += strokeP(tears, mix(col, C.ol, 0.35), 1.6 * s);
    if (m === 'autumn') lv += strokeP(line(d.slice(4, 14).map(q => [q[0] - 4 * s, q[1] - 6 * s])), C.hl, 1.6 * s, ' opacity="0.55"');   // wet sheen
  });
  o += outlined(lv, C.ol, 2.4 * s);
  return o;
}
// elephant-ear plant: heart leaves on curving stalks
function ears(x, base, s, C, seed, m) {
  const r = rng(seed); let o = '';
  const LV = [[-150, 66, 40], [-115, 92, 46], [-80, 100, 50], [-48, 86, 44], [-22, 60, 38]];
  LV.forEach(([ang, len, L], i) => {
    const a = (ang + (r() - 0.5) * 8) * Math.PI / 180, tip = [x + Math.cos(a) * len * s, base + Math.sin(a) * len * s];
    const stalk = tube([[x, base + 2], [x + Math.cos(a) * len * 0.5 * s, base + Math.sin(a) * len * 0.62 * s], tip], [5 * s, 4 * s, 3 * s], 6);
    const rot = (ang + 90) * 0.55 + 10;
    const col = i % 2 ? C.leaf : C.deep;
    let leaf = P(stalk, C.leafSh) + P(heartD(tip[0], tip[1], L * s, rot), col);
    // veins
    const rr = rot * Math.PI / 180, c = Math.cos(rr), sn = Math.sin(rr), Tq = (px, py) => [tip[0] + px * c - py * sn, tip[1] + px * sn + py * c];
    const L2 = L * s, v0 = Tq(0, 0.05 * L2), v1 = Tq(0, 0.9 * L2);
    let vd = `M${f(v0[0])} ${f(v0[1])}L${f(v1[0])} ${f(v1[1])}`;
    for (const u of [0.3, 0.55]) for (const sd of [-1, 1]) { const a0 = Tq(0, u * L2), a1 = Tq(sd * 0.36 * L2, (u + 0.16) * L2); vd += `M${f(a0[0])} ${f(a0[1])}L${f(a1[0])} ${f(a1[1])}`; }
    leaf += strokeP(vd, mix(col, C.hl, 0.4), 1.5 * s, ' opacity="0.8"');
    if (m === 'autumn') { const h0 = Tq(-0.18 * L2, 0.25 * L2), h1 = Tq(-0.3 * L2, 0.5 * L2); leaf += strokeP(`M${f(h0[0])} ${f(h0[1])}L${f(h1[0])} ${f(h1[1])}`, C.hl, 2.4 * s, ' opacity="0.55"'); }
    o += outlined(leaf, C.ol, 2.2 * s);
  });
  return o;
}
// a fern clump: arching fronds
function fern(x, base, s, C, seed) {
  const r = rng(seed); let o = '';
  const F = [[-160, 70], [-130, 84], [-104, 92], [-78, 90], [-50, 84], [-22, 70]];
  F.forEach(([ang, len], i) => {
    const a = (ang + (r() - 0.5) * 10) * Math.PI / 180, L = len * s;
    const p = [[x, base], [x + Math.cos(a) * L * 0.45, base + Math.sin(a) * L * 0.6 - 10 * s], [x + Math.cos(a) * L * 0.85, base + Math.sin(a) * L * 0.75], [x + Math.cos(a) * L * 1.05, base + Math.sin(a) * L * 0.45 + 16 * s]];
    o += frond(p, s, i % 2 ? [C.fern, C.fernLt] : [C.fernLt, C.fern], { L: 13 * s, w: 4 * s, droop: 0.15, rib: C.leafSh, ribW: 1.8, n: 8, step: 1 });
  });
  return outlined(o, C.ol, 1.8 * s);
}
// a small blossom tree: trunk + round canopy; seasonal flowers / leaves
function bloomTree(x, base, s, C, seed, m) {
  const r = rng(seed);
  let o = P(tube([[x, base + 2], [x - 4 * s, base - 50 * s], [x + 2 * s, base - 100 * s]], [16 * s, 12 * s, 8 * s], 6), C.bark, ` stroke="${C.ol}" stroke-width="${f(2 * s)}"`);
  o += strokeP(`M${f(x - 2 * s)} ${f(base - 70 * s)}Q${f(x - 26 * s)} ${f(base - 88 * s)} ${f(x - 40 * s)} ${f(base - 104 * s)}M${f(x)} ${f(base - 62 * s)}Q${f(x + 24 * s)} ${f(base - 80 * s)} ${f(x + 38 * s)} ${f(base - 98 * s)}`, C.bark, 6 * s);
  const cl = [];
  for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2 + r() * 0.4, d = i ? 32 * s : 0; cl.push([x + Math.cos(a) * d * 1.3, base - 128 * s + Math.sin(a) * d * 0.75, (26 + r() * 10) * s]); }
  let cn = '';
  const base0 = m === 'spring' ? mix(C.sage, C.pink, 0.35) : m === 'autumn' ? C.leaf : C.sage;
  for (const [cx, cy, rr] of cl) cn += circ(cx, cy, rr, base0);
  o += outlined(cn, C.ol, 2.4 * s);
  for (const [cx, cy, rr] of cl) o += ell(cx - rr * 0.25, cy - rr * 0.35, rr * 0.5, rr * 0.3, C.hl, ' opacity="0.3"');
  if (m === 'spring') for (let i = 0; i < 26; i++) { const q = cl[Math.floor(r() * cl.length)], a = r() * 7, d = r() * q[2] * 0.85; o += blossom(q[0] + Math.cos(a) * d, q[1] + Math.sin(a) * d, (6 + r() * 3) * s, i % 3 ? C.pink : C.pinkLt, C.gold, ` stroke="${C.pinkSh}" stroke-width="${f(0.6 * s)}"`); }
  else if (m === 'summer') for (let i = 0; i < 8; i++) { const q = cl[Math.floor(r() * cl.length)], a = r() * 7, d = r() * q[2] * 0.8; o += blossom(q[0] + Math.cos(a) * d, q[1] + Math.sin(a) * d, 6 * s, C.cream, C.gold); }
  else if (m === 'autumn') for (let i = 0; i < 9; i++) { const q = cl[Math.floor(r() * cl.length)], a = r() * 7, d = r() * q[2] * 0.8; o += P(leafD(q[0] + Math.cos(a) * d, q[1] + Math.sin(a) * d, 12 * s, 8 * s, r() * 360), C.amber, ` stroke="${C.amberSh}" stroke-width="${f(0.8 * s)}"`); }
  else for (let i = 0; i < 6; i++) { const q = cl[Math.floor(r() * cl.length)]; o += circ(q[0] + (r() - 0.5) * q[2], q[1] + (r() - 0.6) * q[2] * 0.6, 2 * s, '#FFFFFF', ' opacity="0.8"'); }
  return o;
}
// a round leafy bush
function bush(x, base, s, C, seed, m) {
  const r = rng(seed); let b = '';
  const cl = [[-30, -18, 22], [0, -30, 28], [30, -18, 22], [-14, -10, 20], [16, -10, 20]];
  for (const [dx, dy, rr] of cl) b += circ(x + dx * s, base + dy * s, rr * s, C.leaf);
  let o = outlined(b, C.ol, 2 * s);
  for (const [dx, dy, rr] of cl) o += ell(x + (dx - rr * 0.25) * s, base + (dy - rr * 0.35) * s, rr * 0.5 * s, rr * 0.3 * s, C.leafLt, ' opacity="0.55"');
  if (m === 'spring') for (let i = 0; i < 6; i++) o += blossom(x + (r() - 0.5) * 70 * s, base - (8 + r() * 36) * s, 6 * s, C.pink, C.gold, ` stroke="${C.pinkSh}" stroke-width="${f(0.6 * s)}"`);
  if (m === 'summer') for (let i = 0; i < 4; i++) o += blossom(x + (r() - 0.5) * 70 * s, base - (8 + r() * 36) * s, 5.5 * s, C.cream, C.gold);
  return o;
}
// a small mushroom pair
function shrooms(x, base, s, C) {
  let o = '';
  for (const [dx, h, rr] of [[0, 16, 10], [13, 10, 7]]) {
    const X = x + dx * s, top = base - h * s;
    o += rect(X - 3 * s, top, 6 * s, h * s, C.stem, 3 * s, ` stroke="${C.ol}" stroke-width="${f(1.3 * s)}"`);
    o += P(`M${f(X - rr * s)} ${f(top + 2 * s)}Q${f(X - rr * s)} ${f(top - rr * 0.95 * s)} ${f(X)} ${f(top - rr * 0.95 * s)}Q${f(X + rr * s)} ${f(top - rr * 0.95 * s)} ${f(X + rr * s)} ${f(top + 2 * s)}Z`, C.shroom, ` stroke="${C.ol}" stroke-width="${f(1.4 * s)}" stroke-linejoin="round"`);
    o += circ(X - rr * 0.35 * s, top - rr * 0.4 * s, 1.8 * s, C.stem) + circ(X + rr * 0.35 * s, top - rr * 0.25 * s, 1.4 * s, C.stem);
  }
  return o;
}
// grass blades
function tuft(x, base, s, col, ol, n = 5, seed = 1) {
  const r = rng(seed); let t = '';
  for (let i = 0; i < n; i++) { const dx = (i - (n - 1) / 2) * 4 * s, h = (12 + r() * 10) * s, lean = (i - (n - 1) / 2) * 3 * s; const L = Math.hypot(lean, h); t += P(bladeD(x + dx, base + 2, lean / L, -h / L, L, 2.2 * s, 0), col); }
  return ol ? outlined(t, ol, 1.2 * s) : t;
}
const pebbles = (x, y, s, C, r) => { let t = ''; for (let i = 0; i < 3; i++) { const px = x + (i - 1) * 9 * s + (r() - 0.5) * 4, rx = (4 + r() * 3) * s, col = [C.rock, C.rockLt, C.rockSh][i]; t += ell(px + 1, y + 1.5, rx, rx * 0.6, C.earthDk, ' opacity="0.45"') + ell(px, y, rx, rx * 0.62, col, ` stroke="${C.ol}" stroke-width="1"`) + ell(px - rx * 0.3, y - rx * 0.25, rx * 0.35, rx * 0.18, C.hl, ' opacity="0.6"'); } return t; };
// ---------------- FAR: hazy hills, emergent trees, a far waterfall, canopy bands (0 0 1200 720; content in y 300..720) ----------------
function far(m) {
  OID = 0;
  const CB = pal('farB', m), C0 = pal('far0', m), C1 = pal('far1', m), C2 = pal('far2', m), C3 = pal('far3', m);
  let o = '', defs = '';
  // back hills: two soft ridges with a bumpy canopy texture
  const hA = wave([[26, 1, 0.6], [14, 2, 2.2], [7, 5, 0.4]]);
  o += canopy(x => 168 + hA(x), 420, mix(CB.deep, CB.haze, 0.25), 3, 12, 20, 34, CB.hl, 0.25);
  const hB = wave([[18, 2, 1.4], [9, 3, 0.2], [5, 7, 2.8]]);
  o += canopy(x => 206 + hB(x), 420, CB.deep, 5, 12, 22, 38, CB.leaf, 0.4);
  // the waterfall cliff (x ≈ 760) behind the near canopy
  const wx = 760;
  o += wrap(wx, 120, X => {
    let t = P(`M${X - 110} 300C${X - 104} 230 ${X - 86} 150 ${X - 50} 128C${X - 20} 112 ${X + 30} 112 ${X + 62} 130C${X + 96} 152 ${X + 108} 230 ${X + 114} 300Z`, C0.rockSh);
    t += P(`M${X - 70} 150C${X - 90} 190 ${X - 98} 250 ${X - 100} 300L${X - 70} 300C${X - 74} 240 ${X - 70} 190 ${X - 56} 146Z`, C0.rockLt, ' opacity="0.5"');
    for (let i = 0; i < 7; i++) t += circ(X - 60 + i * 20, 126 - Math.sin(i / 6 * Math.PI) * 10, 16, C0.deep);
    for (let i = 0; i < 7; i++) t += ell(X - 64 + i * 20, 118 - Math.sin(i / 6 * Math.PI) * 10, 8, 4.5, C0.leaf, ' opacity="0.7"');
    // the falling water (pale, soft vertical streaks)
    t += P(`M${X - 12} 132L${X + 12} 132L${X + 24} 262L${X - 22} 262Z`, C0.waterLt);
    t += strokeP(`M${X - 6} 140L${X - 10} 258M${X + 4} 140L${X + 8} 258M${X + 12} 150L${X + 18} 256M${X - 14} 160L${X - 17} 256`, C0.water, 2.2, ' opacity="0.8"');
    return t;
  });
  // emergent trees (tall, thin) poking above the canopy
  [[110, 236, 1.0], [330, 208, 0.85], [560, 250, 1.1], [990, 224, 0.95], [1130, 196, 0.8]].forEach(([x, h, s], i) => { o += wrap(x, 80 * s, X => emergent(X, 300, h, s, C0, 11 + i, m)); });
  // mid canopy band with far palm silhouettes
  const h1 = wave([[8, 2, 0.4], [5, 3, 2.1], [3, 7, 1.1]]), r1 = x => 236 + h1(x);
  const rp = rng(9);
  for (let i = 0; i < 6; i++) {
    const x = 60 + i * 200 + rp() * 60, s = 0.42 + rp() * 0.12;
    o += wrap(x, 60, X => { let t = P(tube([[X, r1(x) + 10], [X + 6 * s * 10, r1(x) - 60 * s], [X + 10 * s * 10, r1(x) - 120 * s]], [7 * s, 5 * s, 4 * s], 5), C1.trunkSh); const T = [X + 10 * s * 10, r1(x) - 120 * s]; for (const a of [-160, -125, -90, -55, -20]) { const ar = a * Math.PI / 180; t += P(tube([T, [T[0] + Math.cos(ar) * 40 * s, T[1] + Math.sin(ar) * 40 * s - 8 * s], [T[0] + Math.cos(ar) * 74 * s, T[1] + Math.sin(ar) * 60 * s + 24 * s * Math.abs(Math.cos(ar))]], [4 * s, 12 * s, 2 * s], 5), C1.palmSh); } return t; });
  }
  o += canopy(r1, 420, C1.deep, 21, 14, 26, 44, C1.leaf, 0.55, m === 'spring' ? ([x, y, rr], i) => (i % 4 === 1 ? wrap(x, 12, X => circ(X + rr * 0.2, y - rr * 0.5, 5, C1.pink)) : '') : null);
  // the waterfall's plunge mist above the canopy
  o += wrap(wx, 60, X => [[-26, 240, 15], [-8, 236, 18], [12, 238, 16], [30, 242, 12]].map(([dx, y, rr]) => circ(X + dx, y, rr, C1.waterLt, ' opacity="0.75"')).join(''));
  // nearer canopy band
  const h2 = wave([[6, 2, 2.0], [4, 5, 0.3], [2, 11, 1.4]]), r2 = x => 268 + h2(x);
  o += canopy(r2, 420, C2.leaf, 31, 14, 24, 40, C2.leafLt, 0.55, m === 'spring' ? ([x, y, rr], i) => (i % 3 === 0 ? wrap(x, 12, X => circ(X - rr * 0.1, y - rr * 0.55, 5.5, C2.pink) + circ(X + rr * 0.35, y - rr * 0.2, 4, C2.pinkLt)) : '') : m === 'autumn' ? ([x, y, rr], i) => (i % 5 === 2 ? wrap(x, 12, X => circ(X, y - rr * 0.5, 7, C2.amber, ' opacity="0.8"')) : '') : null);
  // front band (opaque from y 300)
  const h3 = wave([[5, 2, 0.7], [3, 5, 2.4], [1.5, 9, 1.0]]), r3 = x => 292 + h3(x);
  o += canopy(r3, 420, C3.sage, 41, 12, 20, 32, C3.leafLt, 0.6);
  // winter: baked fog banks (the renderer adds drifting bands on top)
  if (m === 'winter') {
    defs += lg('fogA', 0, 0, 0, 1, [[0, '#FFFFFF', 0], [0.5, '#F6F9F6', 0.4], [1, '#FFFFFF', 0]]);
    o += rect(0, 180, W, 80, 'url(#fogA)') + rect(0, 250, W, 70, 'url(#fogA)');
  }
  if (m === 'autumn') { defs += lg('rainA', 0, 0, 0, 1, [[0, '#E8ECE6', 0], [1, '#E8ECE6', 0.25]]); o += rect(0, 140, W, 160, 'url(#rainA)'); }
  return svg(W, 720, `<g transform="translate(0 300)">${o}</g>`, defs);
}

// ---------------- MID: palms, bananas, elephant ears, ferns, blossom trees on the far bank (0 0 1200 300) ----------------
const MID = [
  ['palm', 70, 0.86, 22], ['ears', 170, 0.82], ['banana', 285, 0.86], ['fern', 380, 0.82], ['tree', 485, 0.86], ['bush', 560, 0.78],
  ['palm', 650, 0.8, -26], ['banana', 760, 0.78], ['ears', 855, 0.86], ['fern', 940, 0.78], ['tree', 1035, 0.82], ['palm', 1135, 0.74, 18],
];
const MID_BASE = 212, MID_OPAQUE = 196;
function mid(m) {
  OID = 0;
  const C0 = pal('mid0', m), C1 = pal('mid1', m), C2 = pal('mid2', m);
  let o = '';
  // bushy back band (opaque from y 196) with a few broad leaf silhouettes
  const hb = wave([[6, 2, 1.1], [4, 3, 0.2], [2, 7, 2.6], [1.4, 13, 0.6]]), back = x => 166 + hb(x);
  const rb = rng(21);
  for (let i = 0; i < 9; i++) { const x = 40 + i * 133 + rb() * 40, rot = -40 + rb() * 80; o += wrap(x, 50, X => P(leafD(X, back(x) + 20, 56, 26, rot), C0.deep) + strokeP(`M${f(X)} ${f(back(x) + 20)}l${f(Math.sin(rot * Math.PI / 180) * 44)} ${f(-Math.cos(rot * Math.PI / 180) * 44)}`, C0.leaf, 2)); }
  o += canopy(back, 300, C0.leafSh, 51, 12, 20, 36, C0.leaf, 0.5, m === 'spring' ? ([x, y, rr], i) => (i % 4 === 0 ? wrap(x, 14, X => blossom(X, y - rr * 0.5, 7, C0.pink, C0.gold)) : '') : null);
  // the plants on the far bank (base ≈ y 212); lianas from the palm fronds
  const lianas = [];
  for (const [k, x, s, lean] of MID) {
    const b = MID_BASE + ((x * 7) % 7) - 3;
    o += wrap(x, 140 * s, X => {
      if (k === 'palm') { const p = palm(X, b, s, C1, lean, x); if (X === x) lianas.push(...p.tips.filter((_, i) => i === 1 || i === 4).map(q => [q[0], q[1], s])); return p.o; }
      return k === 'ears' ? ears(X, b, s, C1, x, m) : k === 'banana' ? banana(X, b, s, C1, x, m) : k === 'fern' ? fern(X, b, s, C1, x) : k === 'tree' ? bloomTree(X, b, s, C1, x, m) : bush(X, b, s, C1, x, m);
    });
  }
  lianas.forEach(([x, y, s], i) => { const y1 = Math.min(MID_BASE - 16, y + 70 + (i % 3) * 26); o += wrap(x, 30, X => liana(X, y, y1, s, C1, 70 + i)); });
  // mossy verge (hidden behind the ground tile's bank on screen; kept so a gap never shows)
  const hf = wave([[3, 2, 2.4], [2, 4, 0.9], [1, 9, 0.2]]), front = x => 216 + hf(x);
  const rt = rng(29);
  for (let i = 0; i < 16; i++) { const x = 20 + i * 75 + rt() * 30; o += wrap(x, 16, X => tuft(X, front(x) + 4, 0.9, i % 2 ? C2.moss : C2.mossSh, C2.ol, 5, i)); }
  o += P(bandD(front, 300), C2.moss);
  o += strokeP(edgeLine(front, 1.5), C2.mossLt, 3, ' opacity="0.9"');
  return svg(W, 300, o);
}

// ---------------- GROUND: the mossy bank strip + the calm lotus pond (0 0 1200 260) ----------------
const GROUND_LINE = 56;   // the water line (bank front edge) → L.shoreY
// a far lotus pad lying on the water: a flat ellipse with a notch (the gap points at angle `notch` deg), a few veins
function farPad(x, y, rx, C, notch, seed) {
  const ry = rx * 0.3, a0 = (notch - 14) * Math.PI / 180, a1 = (notch + 14) * Math.PI / 180;
  const pt = a => [x + Math.cos(a) * rx, y + Math.sin(a) * ry];
  const p0 = pt(a0), p1 = pt(a1);
  let o = ell(x + rx * 0.06, y + ry * 0.55, rx * 0.96, ry * 0.9, C.pondSh, ' opacity="0.55"');   // soft shadow / reflection
  o += `<path d="M${f(x)} ${f(y)}L${f(p0[0])} ${f(p0[1])}A${f(rx)} ${f(ry)} 0 1 0 ${f(p1[0])} ${f(p1[1])}Z" fill="${C.pad}" stroke="${C.padSh}" stroke-width="1.4" stroke-linejoin="round"/>`;
  const r = rng(seed); let v = '';
  for (let k = 0; k < 5; k++) { const a = (notch + 50 + k * 52 + (r() - 0.5) * 10) * Math.PI / 180; v += `M${f(x)} ${f(y)}L${f(x + Math.cos(a) * rx * 0.8)} ${f(y + Math.sin(a) * ry * 0.8)}`; }
  o += strokeP(v, C.padLt, 1, ' opacity="0.8"');
  o += ell(x - rx * 0.3, y - ry * 0.35, rx * 0.32, ry * 0.25, C.padLt, ' opacity="0.55"');
  return o;
}
// a closed lotus bud on a stem rising from the water (muted, small)
function farBud(x, y, h, C, lean) {
  const tx = x + lean, ty = y - h;
  let o = strokeP(`M${f(x)} ${f(y)}Q${f(x + lean * 0.2)} ${f(y - h * 0.5)} ${f(tx)} ${f(ty)}`, C.reedSh, 2.2);
  o += P(`M${f(tx)} ${f(ty - 13)}Q${f(tx + 7)} ${f(ty - 5)} ${f(tx + 5)} ${f(ty + 1)}Q${f(tx)} ${f(ty + 4)} ${f(tx - 5)} ${f(ty + 1)}Q${f(tx - 7)} ${f(ty - 5)} ${f(tx)} ${f(ty - 13)}Z`, C.bud, ` stroke="${C.budSh}" stroke-width="1.2" stroke-linejoin="round"`);
  o += strokeP(`M${f(tx)} ${f(ty - 11)}Q${f(tx + 2)} ${f(ty - 4)} ${f(tx)} ${f(ty + 2)}`, C.budSh, 1, ' opacity="0.8"');
  o += ell(x, y + 1, 6, 1.6, C.pondLt, ' opacity="0.7"');
  return o;
}
// a reed / cattail clump at the water's edge
function reeds(x, base, s, C, seed) {
  const r = rng(seed); let o = '';
  for (let i = 0; i < 6; i++) {
    const dx = (i - 2.5) * 4 * s, h = (26 + r() * 22) * s, lean = (i - 2.5) * 2.4 * s + (r() - 0.5) * 4;
    const L = Math.hypot(lean, h);
    o += P(bladeD(x + dx, base + 2, lean / L, -h / L, L, 2.4 * s, 0), i % 2 ? C.reed : C.reedSh);
  }
  for (const [dx, h] of [[-3, 40], [5, 34]]) {
    const X = x + dx * s, T = base - h * s;
    o += strokeP(`M${f(X)} ${f(base)}L${f(X + 1)} ${f(T)}`, C.reedSh, 1.6 * s);
    o += rect(X - 2.4 * s, T + 1 * s, 4.8 * s, 11 * s, C.cattail, 2.4 * s, ` stroke="${C.ol}" stroke-width="${f(0.8 * s)}"`);
  }
  return outlined(o, C.ol, 1.1 * s);
}
function ground(m) {
  OID = 0;
  const C = pal('ground', m);
  let o = '', defs = '';
  const top = wave([[2.2, 1, 0.3], [1.4, 4, 2.0], [0.8, 9, 1.1]]), te = x => 28 + top(x);           // the bank's top edge
  const lip = wave([[1.6, 2, 1.2], [1.0, 5, 0.4], [0.6, 13, 2.2]]), wl = x => GROUND_LINE + lip(x);  // the water line
  defs += lg('wt', 0, 0, 0, 1, [[0, mix(C.pond, C.pondLt, 0.18)], [0.35, C.pond], [1, C.pondDeep]]);
  defs += lg('bk', 0, 0, 0, 1, [[0, C.moss], [0.6, mix(C.moss, C.mossSh, 0.5)], [1, C.earthSh]]);
  defs += lg('rf', 0, 0, 0, 1, [[0, C.mossSh, 0.55], [1, C.mossSh, 0]]);
  // --- the water (opaque from the water line down)
  o += rect(0, GROUND_LINE - 6, W, 260 - GROUND_LINE + 6, 'url(#wt)');
  // the bank's soft reflection just below the water line (wavy lower edge)
  { const pts = []; for (let x = 0; x <= W; x += 6) pts.push([x, wl(x) - 1]); for (let x = W; x >= 0; x -= 6) pts.push([x, wl(x) + 13 + 3 * Math.sin(2 * Math.PI * 17 * x / W) + 2 * Math.sin(2 * Math.PI * 6 * x / W)]); o += P(poly(pts), 'url(#rf)'); }
  // ripple lines: longer and denser near the bank (far), sparse and wide lower down (near)
  const rr = rng(61); let rip = '';
  for (let i = 0; i < 46; i++) {
    const u = Math.pow(rr(), 1.6), y = GROUND_LINE + 18 + u * 176, x = rr() * W, len = 18 + u * 46 + rr() * 22, a = 0.35 + 0.45 * (1 - u);
    rip += wrap(x, len, X => strokeP(`M${f(X - len / 2)} ${f(y)}q${f(len / 4)} ${f(-2.2)} ${f(len / 2)} 0t${f(len / 2)} 0`, C.pondLt, 1.6 + u * 0.8, ` opacity="${f(a)}"`));
  }
  o += rip;
  // far lotus pads + closed buds in clusters on the far water (y 62..112 only)
  const clusters = [[90, 74], [330, 84], [560, 70], [800, 88], [1030, 76]];
  const rp = rng(71);
  clusters.forEach(([cx, cy], ci) => {
    o += wrap(cx, 90, X => {
      let t = '';
      const n = 3 + (ci % 2);
      for (let k = 0; k < n; k++) {
        const px = X + (k - (n - 1) / 2) * 34 + (rp() - 0.5) * 12, py = cy + (k % 2) * 10 + (rp() - 0.5) * 6, rx = 13 + rp() * 9;
        t += farPad(px, py, rx, C, rp() * 360, ci * 10 + k);
      }
      if (ci % 2 === 0) t += farBud(X + 12, cy + 2, 26, C, 3);
      if (ci === 1 || ci === 4) t += farBud(X - 30, cy + 6, 20, C, -2);
      return t;
    });
  });
  // spring: a few blossom petals floating; summer: bright glints; autumn: ripple rings; winter: a pale mist sheet on the water
  if (m === 'spring') { const r = rng(81); for (let i = 0; i < 16; i++) { const x = r() * W, y = GROUND_LINE + 20 + r() * 150; o += wrap(x, 6, X => ell(X, y, 3.6, 1.8, C.pinkLt, ` stroke="${C.pinkSh}" stroke-width="0.7" transform="rotate(${f(r() * 40 - 20)} ${f(X)} ${f(y)})"`)); } }
  if (m === 'summer') { const r = rng(83); for (let i = 0; i < 20; i++) { const x = r() * W, y = GROUND_LINE + 14 + r() * 120, l = 6 + r() * 10; o += wrap(x, l, X => strokeP(`M${f(X - l)} ${f(y)}h${f(2 * l)}`, '#FFFFFF', 2, ' opacity="0.55"')); } }
  if (m === 'autumn') { const r = rng(85); for (let i = 0; i < 14; i++) { const x = r() * W, y = GROUND_LINE + 20 + r() * 160, rx = 8 + r() * 12; o += wrap(x, rx + 2, X => ell(X, y, rx, rx * 0.3, 'none', ` stroke="${C.pondLt}" stroke-width="1.4" opacity="0.7"`) + ell(X, y, rx * 0.5, rx * 0.15, 'none', ` stroke="${C.pondLt}" stroke-width="1" opacity="0.5"`)); } }
  // --- the mossy bank strip over the far edge of the water
  const rt = rng(41);
  for (let i = 0; i < 24; i++) { const x = 20 + i * 50 + rt() * 30; o += wrap(x, 18, X => tuft(X, te(x) + 6, 1.0, i % 2 ? C.moss : C.mossSh, C.ol, 5, 100 + i)); }
  for (const [x, s] of [[150, 0.42], [520, 0.38], [880, 0.46], [1100, 0.36]]) o += wrap(x, 50, X => fern(X, te(x) + 8, s, C, x));
  { const pts = []; for (let x = 0; x <= W; x += 4) pts.push([x, te(x)]); for (let x = W; x >= 0; x -= 4) pts.push([x, wl(x)]); o += P(poly(pts), 'url(#bk)'); }
  o += strokeP(edgeLine(te, 1.2), C.mossLt, 3, ' opacity="0.95"');
  // the earthy lip with little roots and pebbles where the bank meets the water
  o += strokeP(edgeLine(wl, -1.5), C.earthSh, 3.2, ' opacity="0.75"');
  const rd = rng(17);
  for (let i = 0; i < 16; i++) { const x = 40 + i * 75 + rd() * 30; o += wrap(x, 24, X => pebbles(X, wl(x) - 2, 0.75, C, rng(i + 9))); }
  for (const x of [250, 610, 970]) o += wrap(x, 24, X => shrooms(X, te(x) + 10, 0.8, C));
  // reed / cattail clumps standing at the water's edge
  for (const [x, s] of [[40, 0.95], [410, 0.8], [690, 0.9], [1150, 0.85]]) o += wrap(x, 30, X => reeds(X, wl(x) + 3, s, C, x));
  if (m === 'spring') { const r = rng(91); for (let i = 0; i < 10; i++) { const x = 30 + i * 118 + r() * 40; o += wrap(x, 10, X => blossom(X, te(x) + 9 + r() * 8, 5.5, i % 2 ? C.pink : C.cream, C.gold)); } }
  if (m === 'winter') {
    const rw = rng(55); for (let i = 0; i < 20; i++) { const x = 20 + i * 60 + rw() * 30, y = te(x) + 4 + rw() * 18; o += wrap(x, 6, X => circ(X, y, 1.6, '#FFFFFF', ' opacity="0.85"') + strokeP(`M${f(X - 4)} ${f(y)}h8M${f(X)} ${f(y - 4)}v8`, '#FFFFFF', 0.9, ' opacity="0.7"')); }
    defs += lg('fogW', 0, 0, 0, 1, [[0, '#FFFFFF', 0], [0.5, '#F6F9F7', 0.45], [1, '#FFFFFF', 0]]);
    o += rect(0, GROUND_LINE - 10, W, 60, 'url(#fogW)');
  }
  return svg(W, 260, o, defs);
}
const WATER_BOTTOM = Object.fromEntries(MOODS.map(m => [m, pal('ground', m).pondDeep]));
// the near bank under Tibu (drawn in canvas by render.js): moss top, earthy side, shade, grass
const BANK = Object.fromEntries(MOODS.map(m => { const C = pal('ground', m); return [m, { moss: C.moss, mossSh: C.mossSh, mossLt: C.mossLt, earth: C.earth, earthSh: C.earthSh, rock: C.rock, rockSh: C.rockSh, ol: C.ol, water: C.pondLt, reed: C.reed }]; }));
// the portrait gap fill between the far tile's bottom and the mid tile's opaque band (top → bottom)
const FAR_FILL = Object.fromEntries(MOODS.map(m => [m, [pal('far3', m).sage, pal('mid0', m).leafSh]]));
// the shimmer band colour under each pond row + ripple ring colour (render.js)
const SHIMMER = Object.fromEntries(MOODS.map(m => [m, pal('ground', m).pondLt]));

// ---------------- sky props ----------------
// soft warm sun: glow, butter disc, rounded rays (no face)
function sun() {
  const defs = rg('sg', [[0, '#FFF6D2', 0.9], [0.4, '#FFF0BE', 0.45], [1, '#FFF0BE', 0]]) + rg('sd', [[0, '#FFFBEA'], [0.6, '#FFEFB8'], [1, '#FBDF92']]);
  let o = circ(100, 100, 99, 'url(#sg)');
  for (let i = 0; i < 12; i++) { const a = i * 30 * Math.PI / 180, r0 = 52, r1 = i % 2 ? 66 : 74; o += strokeP(`M${f(100 + Math.cos(a) * r0)} ${f(100 + Math.sin(a) * r0)}L${f(100 + Math.cos(a) * r1)} ${f(100 + Math.sin(a) * r1)}`, '#FCE3A0', 7, ' opacity="0.85"'); }
  o += circ(100, 100, 42, 'url(#sd)', ' stroke="#F3CF7E" stroke-width="3"');
  o += ell(86, 84, 13, 7, '#FFFFFF', ' opacity="0.75" transform="rotate(-30 86 84)"');
  return svg(200, 200, o, defs);
}
// the pale winter sun behind mist (env/moon.svg keeps its name): soft glow, low-contrast disc, mist streaks across it
function moon() {
  const defs = rg('mg', [[0, '#FFFBEC', 0.75], [0.45, '#FAF4E2', 0.28], [1, '#FAF4E2', 0]]) + lg('ms', 0, 0, 1, 0, [[0, '#FFFFFF', 0], [0.25, '#FFFFFF', 0.8], [0.75, '#FFFFFF', 0.8], [1, '#FFFFFF', 0]]);
  let o = circ(100, 100, 99, 'url(#mg)');
  o += circ(100, 100, 40, '#FBF3DC') + circ(100, 100, 34, '#FFF9EA');
  o += rect(14, 104, 172, 11, 'url(#ms)', 5.5) + rect(30, 124, 140, 9, 'url(#ms)', 4.5) + rect(40, 78, 120, 6, 'url(#ms)', 3, ' opacity="0.6"');
  return svg(200, 200, o, defs);
}
// soft flat-cartoon clouds (300 × 160): a, b white; grey = an autumn rain cloud
function cloud(i, grey) {
  const shapes = [
    [[78, 102, 40], [126, 78, 52], [182, 86, 46], [226, 106, 34], [150, 112, 44], [104, 116, 30]],
    [[70, 108, 30], [112, 90, 42], [160, 76, 50], [208, 96, 38], [244, 112, 24], [150, 116, 36]],
  ][i];
  const flat = 130, xs = shapes.map(q => q[0]), x0 = Math.min(...xs), x1 = Math.max(...xs);
  const id = 'cc' + i + (grey ? 'g' : '');
  const clip = `<clipPath id="${id}"><rect x="${x0 - 60}" y="-20" width="${x1 - x0 + 120}" height="${flat + 20}" rx="18"/></clipPath>`;
  const body = (dy, col) => shapes.map(([x, y, r]) => circ(x, y + dy, r, col)).join('');
  const sh = grey ? '#B9C4C8' : '#DCE6EC', lt = grey ? '#DCE3E5' : '#FFFFFF', hl = grey ? '#EEF2F3' : '#FFFFFF';
  let o = clip + `<g clip-path="url(#${id})">` + body(0, sh) + body(-7, lt) + '</g>';
  o += shapes.slice(1, 3).map(([x, y, r]) => ell(x - r * 0.3, y - r * 0.5, r * 0.4, r * 0.18, hl, ' opacity="0.9"')).join('');
  return svg(300, 160, o);
}

// ---------------- particles (0 0 32 32 unless noted). Tintable by render (keep near-white): dot, confetti_a/b, mote, sparkle, star, dust
const S = (b, d = '') => svg(32, 32, b, d);
const PARTICLES = {
  // 4-point twinkle (sun glints on the water, party sparkles)
  sparkle: () => S(circ(16, 16, 15, 'url(#k)') + P('M16 1Q17.7 14.3 31 16Q17.7 17.7 16 31Q14.3 17.7 1 16Q14.3 14.3 16 1Z', '#FFF6DA') + P('M16 7.5Q16.9 15.1 24.5 16Q16.9 16.9 16 24.5Q15.1 16.9 7.5 16Q15.1 15.1 16 7.5Z', '#FFFFFF'), rg('k', [[0, '#FFF8E0', 0.6], [1, '#FFF8E0', 0]])),
  // a soft light mote (pollen / light)
  mote: () => S(circ(16, 16, 15, 'url(#m)') + circ(16, 16, 3, '#FFFBEE', ' opacity="0.9"'), rg('m', [[0, '#FFF7E2', 0.8], [0.4, '#FFF1D4', 0.3], [1, '#FFF1D4', 0]])),
  star: () => S(`<path d="M16 3L19.8 11.2L28.4 12.2L22 18.2L23.7 27L16 22.6L8.3 27L10 18.2L3.6 12.2L12.2 11.2Z" fill="#FFF6DA" stroke="#FFF0C4" stroke-width="1.8" stroke-linejoin="round"/><path d="M12.5 13.5L15 9" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>`),
  dot: () => S(circ(16, 16, 13, '#FFFFFF') + P('M3 16a13 13 0 1 0 26 0a13 13 0 1 0 -26 0ZM3.6 14.8a11.2 11.2 0 1 0 22.4 0a11.2 11.2 0 1 0 -22.4 0Z', '#DADADA', ' fill-rule="evenodd"') + ell(11.5, 11, 4.2, 2.8, '#FFFFFF', ' transform="rotate(-35 11.5 11)"')),
  // tiny petal (a) / tiny leaf (b) — white/grey so the renderer can tint them
  confetti_a: () => S(`<path d="M16 28C9 24 6 17 8 11C9 7 13 5 15 8L16 9.5L17 8C19 5 23 7 24 11C26 17 23 24 16 28Z" fill="#FFFFFF"/><path d="M16 25V13" stroke="#E2E2E2" stroke-width="1.6" stroke-linecap="round"/>`),
  confetti_b: () => S(P(leafD(16, 30, 28, 18, 0), '#FFFFFF') + strokeP('M16 28V7M16 19L12 15M16 14L20 11', '#E0E0E0', 1.5)),
  // a blossom petal (soft pink, cream vein + shine)
  petal: () => S(`<path d="M16 29C9 25 5 18 7 11C8 6 12 4 14.5 7L16 9L17.5 7C20 4 24 6 25 11C27 18 23 25 16 29Z" fill="#F7CBD6" stroke="#D99AAE" stroke-width="1.3" stroke-linejoin="round"/><path d="M16 26V13M16 20L12 16M16 20L20 16" stroke="#EBB0C0" stroke-width="1.1" fill="none" stroke-linecap="round"/><path d="M10 12Q11 9 13 9" stroke="#FFF0F4" stroke-width="1.6" fill="none" stroke-linecap="round"/>`),
  // a soft near-white leaf-dust puff (tinted sage by render)
  dust: () => S(circ(13, 18, 10, 'url(#d)') + circ(20, 14, 10, 'url(#d)') + circ(19, 21, 9, 'url(#d)'), rg('d', [[0, '#FFFFFF', 0.95], [0.6, '#F0F0EA', 0.5], [1, '#F0F0EA', 0]])),
  // hay = a WATER DROPLET (round, clear jade-white, a highlight) hopping off the pond
  hay: () => S(P('M16 4Q23.5 14 23.5 19.5A7.5 7.5 0 0 1 8.5 19.5Q8.5 14 16 4Z', '#E6F4F1', ' stroke="#8DBFB6" stroke-width="1.5"') + P('M12.2 18.6Q12.2 14.8 14.6 12', 'none', ' stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"') + circ(19, 22, 1.4, '#FFFFFF', ' opacity="0.85"')),
  // splash = a flat ripple ring with two tiny hops
  splash: () => S(ell(16, 22, 13, 5, 'none', ' stroke="#FFFFFF" stroke-width="2.2" opacity="0.9"') + ell(16, 22, 7, 2.6, 'none', ' stroke="#FFFFFF" stroke-width="1.4" opacity="0.6"') + circ(8, 13, 1.8, '#FFFFFF') + circ(24, 12, 1.6, '#FFFFFF') + circ(16, 9, 1.4, '#FFFFFF', ' opacity="0.8"')),
  // droplet = a little clear water drop (splash bursts)
  droplet: () => S(P('M16 3Q24 15 24 20Q24 28 16 28Q8 28 8 20Q8 15 16 3Z', '#E4F2EF', ' stroke="#9CC6BE" stroke-width="1.6" stroke-linejoin="round"') + ell(12.5, 19, 2, 3.6, '#FFFFFF', ' opacity="0.9"')),
  // a raindrop streak (12 × 48), falling DOWN: thin tail on top, round head at the bottom
  rain: () => svg(12, 48, P('M6 2C6.8 14 8.6 30 8.6 40A2.6 2.6 0 0 1 3.4 40C3.4 30 5.2 14 6 2Z', 'url(#rn)', ' stroke="#7E9EAB" stroke-width="0.9" stroke-opacity="0.9"') + circ(5.2, 40, 0.9, '#FFFFFF', ' opacity="0.9"'), lg('rn', 0, 0, 0, 1, [[0, '#E2EEF2', 0.1], [0.5, '#A9C2CC', 0.9], [1, '#F4FAFC', 1]])),
  // a fat drop (24 × 32) falling from the canopy
  drip: () => svg(24, 32, P('M12 2C14 9 21 15 21 21A9 9 0 0 1 3 21C3 15 10 9 12 2Z', '#D8ECF0', ' stroke="#8DB2BC" stroke-width="1.5"') + P('M8 19Q8 15 11 12', 'none', ' stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"') + circ(15.5, 24, 1.6, '#FFFFFF', ' opacity="0.8"')),
  // a soft fog puff (64 × 40), white — drawn with alpha ≤ 0.35
  mist: () => svg(64, 40, ell(32, 22, 31, 16, 'url(#mi)') + ell(24, 20, 16, 11, 'url(#mi)') + ell(42, 18, 15, 10, 'url(#mi)'), rg('mi', [[0, '#FFFFFF', 0.9], [0.5, '#FFFFFF', 0.45], [1, '#FFFFFF', 0]])),
  // dew: a tiny clear drop with a 4-point glint
  dew: () => S(circ(16, 16, 12, 'url(#dw)') + P('M16 9C17 12 20 14.5 20 17.5A4 4 0 0 1 12 17.5C12 14.5 15 12 16 9Z', '#EAF6F8', ' stroke="#9CC3CC" stroke-width="1"') + `<path d="M22 4Q22.6 8.4 27 9Q22.6 9.6 22 14Q21.4 9.6 17 9Q21.4 8.4 22 4Z" fill="#FFFFFF"/>` + circ(14.6, 16.6, 1, '#FFFFFF'), rg('dw', [[0, '#FFFFFF', 0.6], [1, '#FFFFFF', 0]])),
  // a little butterfly seen from above, head UP (64 × 64): muted peach-cream wings with a soft rose edge (not an answer colour)
  butterfly: () => {
    let o = '';
    for (const sd of [-1, 1]) {
      const T = (x, y) => `${f(32 + sd * x)} ${f(y)}`;
      o += `<path d="M${T(2, 28)}C${T(10, 10)} ${T(26, 6)} ${T(28, 16)}C${T(30, 26)} ${T(16, 30)} ${T(2, 31)}Z" fill="#F6DCC8" stroke="#C99A8E" stroke-width="1.6" stroke-linejoin="round"/>`;
      o += `<path d="M${T(2, 33)}C${T(14, 32)} ${T(24, 38)} ${T(20, 48)}C${T(16, 54)} ${T(6, 48)} ${T(2, 36)}Z" fill="#F2CFC2" stroke="#C99A8E" stroke-width="1.6" stroke-linejoin="round"/>`;
      o += circ(32 + sd * 20, 16, 3.2, '#FFF6EC') + circ(32 + sd * 13, 42, 2.4, '#FFF6EC') + ell(32 + sd * 14, 20, 6, 3, '#FBEBDD', ` opacity="0.8" transform="rotate(${-sd * 30} ${32 + sd * 14} 20)"`);
    }
    o += rect(30, 20, 4, 30, '#8A6E62', 2) + circ(32, 18, 3.2, '#8A6E62');
    o += strokeP('M31 16Q27 9 24 7M33 16Q37 9 40 7', '#8A6E62', 1.2) + circ(24, 7, 1.3, '#8A6E62') + circ(40, 7, 1.3, '#8A6E62');
    return svg(64, 64, o);
  },
  // a tiny dragonfly (64 × 64), facing RIGHT, upright: slim teal body, four clear wings, big eyes
  dragonfly: () => {
    let o = '';
    for (const [x, y, rx, ry, rot] of [[26, 24, 15, 5, -18], [40, 24, 14, 5, 18], [25, 34, 13, 4.4, 14], [40, 34, 12, 4.4, -14]]) o += ell(x, y, rx, ry, 'url(#wg)', ` stroke="#8CB4C2" stroke-width="1.2" transform="rotate(${rot} ${x} ${y})"`);
    o += P(tube([[6, 30], [20, 30], [34, 29.5], [44, 29]], [3, 3.6, 4.4, 6], 6), '#8FBDB4', ' stroke="#4F7A74" stroke-width="1.4"');
    o += strokeP('M14 30h1.6M20 30h1.6M26 29.8h1.6', '#5E9088', 1.4);
    o += ell(48, 29, 6, 5.6, '#9CCAC1', ' stroke="#4F7A74" stroke-width="1.4"') + circ(51, 26.6, 2.4, INK) + circ(50.3, 25.8, 0.8, '#FFFFFF') + strokeP('M50 32.5Q52 33.6 53.5 32', INK, 1);
    return svg(64, 64, o, lg('wg', 0, 0, 0, 1, [[0, '#FFFFFF', 0.85], [1, '#DDEFF4', 0.6]]));
  },
};

// ---------------- write ----------------
const OLD = {
  env: [...['morning', 'noon', 'sunset', 'night'].flatMap(m => ['far', 'mid', 'ground', 'tree'].map(l => `${l}_${m}`)), 'windmill_wheel', 'nightlight', 'log', 'cloud1', 'cloud2', 'cloud3'],
  particles: ['bubble', 'pollen', 'petal_a', 'petal_b', 'leaf_a', 'leaf_b', 'plankton', 'snow', 'firefly', 'puff', 'dragonfly_s', 'fluff'],
};
function main() {
  const env = path.join(A, 'env'), par = path.join(A, 'particles');
  fs.mkdirSync(env, { recursive: true }); fs.mkdirSync(par, { recursive: true });
  const out = {};
  for (const m of MOODS) { out[`far_${m}`] = far(m); out[`mid_${m}`] = mid(m); out[`ground_${m}`] = ground(m); }
  out.sun = sun(); out.moon = moon(); out.cloud_a = cloud(0); out.cloud_b = cloud(1); out.cloud_grey = cloud(0, true);
  for (const [n, s] of Object.entries(out)) fs.writeFileSync(path.join(env, n + '.svg'), s);
  for (const [n, fn] of Object.entries(PARTICLES)) fs.writeFileSync(path.join(par, n + '.svg'), fn());
  const gone = [];
  for (const [dir, list] of [[env, OLD.env], [par, OLD.particles]]) for (const n of list) { const p = path.join(dir, n + '.svg'); if (fs.existsSync(p)) { fs.unlinkSync(p); gone.push(path.relative(A, p)); } }
  console.log('env:', Object.keys(out).map(n => `${n} ${(out[n].length / 1024).toFixed(1)}k`).join(', '));
  console.log('particles:', Object.keys(PARTICLES).join(', '));
  if (gone.length) console.log('deleted:', gone.join(', '));
  console.log('RECIPE tables (render.js): WATER_BOTTOM', JSON.stringify(WATER_BOTTOM));
  console.log('SHIMMER', JSON.stringify(SHIMMER));
  console.log('FAR_FILL', JSON.stringify(FAR_FILL));
  console.log('BANK', JSON.stringify(BANK));
}
if (require.main === module) main();
module.exports = { MOODS, SKY, HAZE, WATER_BOTTOM, SHIMMER, BANK, FAR_FILL, MID_BASE, MID_OPAQUE, GROUND_LINE, FAR_OPAQUE: 600, FAR_HILLTOP: 430, PARTICLE_NAMES: Object.keys(PARTICLES), pal };
