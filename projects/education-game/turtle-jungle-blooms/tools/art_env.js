// Bin's Jungle Blooms: ONE jungle in four seasons — environment, particle and jungle-item art generator
// (100 % original, procedurally laid out flat-cartoon SVG; no traced or copied art).
// Usage: node tools/art_env.js            Preview scenes + seam proof + sheets: node tools/env_scenes.js
//
// Writes
//   game/assets/default/env/{far,mid,ground}_{spring,summer,autumn,winter}.svg (deletes the old *_{morning,noon,sunset,night}.svg)
//   env/sun.svg (soft warm sun, rounded rays, no face), env/moon.svg (= the pale winter sun disc behind mist streaks),
//   env/cloud1..3.svg (soft white flat-cartoon clouds; cloud3 = a long low mist puff), env/log.svg (= Bin's seat: a big round
//   mossy tree stump with roots, a fern sprout and two little mushrooms)
//   game/assets/default/particles/{petal_a/b (pink blossom petal / tiny 5-petal blossom), leaf_a/b (green / amber leaf),
//   rain (12 × 48: a vertical raindrop streak, falls DOWN — rotate for slant), drip (fat drop, 24 × 32), mist (64 × 40 soft fog
//   puff, white), dew (tiny drop + glint), bubble (golden pollen sparkle), pollen (golden mote), puff (leaf-bit puff, near-white
//   so it tints to #A9C29A), confetti_a/b (tiny petal / tiny leaf, white-grey for tinting), sparkle, star, firefly (warm glow),
//   dragonfly_s (64 × 64 tiny dragonfly, facing RIGHT, upright), plankton (a dandelion-seed fluff), snow (soft fluff)}
//   game/assets/default/items/animal_{monkey,frog,parrot,bee,fish,tiger}.svg and home_{tree,pond,nest,hive,river,cave}.svg
//   (128 × 128 stickers with a white sticker border, homes EMPTY — no animal in them).
//
// References looked at (ideas only): generic layered "cartoon jungle parallax background" asset-store compositions (sky →
// misty hills with a far waterfall → mid foliage → ground strip) and botanical photos of banana plants, palms, elephant-ear
// leaves and fiddlehead ferns. No Jungle Book / Rio / Lion King / brand art.
//
// Tiling: every band edge is a sum of sines with INTEGER periods over W (f(0) = f(W)); every object crossing an edge is drawn
// again at x ± W (wrap()), so the left and right edges of each layer match exactly.
// All 4 seasons share ONE layout (same hills, trees, palms, bananas, roots); only the colour cast and a few seasonal extras
// change (spring blossoms, autumn amber leaves + puddles + wet sheen, winter baked fog + dew), so the 2.5 s crossfade is calm.
// Colour rule (DESIGN §3): far layers are pulled toward the sky colour near the horizon; every surface is a muted pastel —
// always calmer than the answer colours (#E84A4A #3C8DE8 #FFD23F #4CC26B #FF9A2E #9B6BE0 #FF8FC0).
//
// Layer geometry (svg coords) — unchanged from Suri's game so render.js keeps working:
//   far    0 0 1200 420 : transparent top; hazy hills (top ≈ y 130), emergent trees (crowns ≈ y 50..110), waterfall cliff,
//                         canopy bands, OPAQUE y ≥ 300.
//   mid    0 0 1200 360 : transparent top; palms (crowns ≈ y 40), bananas, elephant-ear leaves, ferns, blossom trees on a
//                         bushy back band (y ≈ 200), OPAQUE y ≥ 232; mossy verge from y ≈ 268.
//   ground 0 0 1200 260 : transparent above the moss edge (edge y 37..43, grass / ferns / mushrooms up to y ≈ 10); opaque
//                         y ≥ 46; the earth fades into GROUND_FILL over y 222 → 260.
//   log    0 0 320 140  : Bin's stump. Seat top centre = (160, 34) (cut face y 22..46, x 64..256), bottom y ≈ 130.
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

// ---------------- FAR: hazy hills, emergent trees, a far waterfall, canopy bands (0 0 1200 420) ----------------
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
  return svg(W, 420, o, defs);
}

// ---------------- MID: palms, bananas, elephant ears, ferns, blossom trees (0 0 1200 360) ----------------
const MID = [
  ['palm', 70, 1.0, 22], ['ears', 170, 0.95], ['banana', 285, 1.0], ['fern', 380, 0.95], ['tree', 485, 1.0], ['bush', 560, 0.9],
  ['palm', 650, 0.92, -26], ['banana', 760, 0.9], ['ears', 855, 1.0], ['fern', 940, 0.9], ['tree', 1035, 0.95], ['palm', 1135, 0.85, 18],
];
const MID_OPAQUE = 232;
function mid(m) {
  OID = 0;
  const C0 = pal('mid0', m), C1 = pal('mid1', m), C2 = pal('mid2', m);
  let o = '';
  // bushy back band (opaque from y 232) with a few broad leaf silhouettes
  const hb = wave([[6, 2, 1.1], [4, 3, 0.2], [2, 7, 2.6], [1.4, 13, 0.6]]), back = x => 206 + hb(x);
  const rb = rng(21);
  for (let i = 0; i < 9; i++) { const x = 40 + i * 133 + rb() * 40, rot = -40 + rb() * 80; o += wrap(x, 50, X => P(leafD(X, back(x) + 20, 64, 30, rot), C0.deep) + strokeP(`M${f(X)} ${f(back(x) + 20)}l${f(Math.sin(rot * Math.PI / 180) * 50)} ${f(-Math.cos(rot * Math.PI / 180) * 50)}`, C0.leaf, 2)); }
  o += canopy(back, 360, C0.leafSh, 51, 14, 22, 36, C0.leaf, 0.5, m === 'spring' ? ([x, y, rr], i) => (i % 4 === 0 ? wrap(x, 14, X => blossom(X, y - rr * 0.5, 7, C0.pink, C0.gold)) : '') : null);
  // the plants on the jungle floor (base ≈ y 262); lianas from the palm fronds
  const lianas = [];
  for (const [k, x, s, lean] of MID) {
    const b = 264 + ((x * 7) % 7) - 3;
    o += wrap(x, 140 * s, X => {
      if (k === 'palm') { const p = palm(X, b, s, C1, lean, x); if (X === x) lianas.push(...p.tips.filter((_, i) => i === 1 || i === 4).map(q => [q[0], q[1], s])); return p.o; }
      return k === 'ears' ? ears(X, b, s, C1, x, m) : k === 'banana' ? banana(X, b, s, C1, x, m) : k === 'fern' ? fern(X, b, s, C1, x) : k === 'tree' ? bloomTree(X, b, s, C1, x, m) : bush(X, b, s, C1, x, m);
    });
  }
  lianas.forEach(([x, y, s], i) => { const y1 = y + 90 + (i % 3) * 30; o += wrap(x, 30, X => liana(X, y, y1, s, C1, 70 + i)); });
  // mossy verge (y ≈ 268) with grass, small flowers, mushrooms
  const hf = wave([[3, 2, 2.4], [2, 4, 0.9], [1, 9, 0.2]]), front = x => 270 + hf(x);
  const rt = rng(29);
  for (let i = 0; i < 16; i++) { const x = 20 + i * 75 + rt() * 30; o += wrap(x, 16, X => tuft(X, front(x) + 4, 1, i % 2 ? C2.moss : C2.mossSh, C2.ol, 5, i)); }
  o += P(bandD(front, 360), C2.moss);
  o += strokeP(edgeLine(front, 1.5), C2.mossLt, 3, ' opacity="0.9"');
  o += P(bandD(x => 300 + hf(x * 2 % W) * 0.6 + 4 * Math.sin(2 * Math.PI * 5 * x / W), 360), C2.mossSh, ' opacity="0.5"');
  const rd = rng(23);
  for (let i = 0; i < 14; i++) {
    const x = 30 + i * 86 + rd() * 30, y = 284 + rd() * 50, k = i % 4;
    o += wrap(x, 20, X => k === 0 ? shrooms(X, y, 0.9, C2) : k === 1 ? pebbles(X, y, 0.9, C2, rng(i)) : k === 2 ? blossom(X, y - 2, 6, m === 'spring' ? C2.pink : C2.cream, C2.gold) + blossom(X + 12, y + 4, 5, C2.cream, C2.gold) : tuft(X, y, 0.8, C2.fern, C2.ol, 4, i));
  }
  return svg(W, 360, o);
}

// ---------------- GROUND: mossy edge + earth path with roots, pebbles, mushrooms, leaves (0 0 1200 260) ----------------
function ground(m) {
  OID = 0;
  const C = pal('ground', m);
  let o = '', defs = '';
  const top = wave([[2.2, 1, 0.3], [1.1, 4, 2.0], [0.7, 9, 1.1]]), te = x => 40 + top(x);
  defs += lg('ed', 0, 0, 0, 1, [[0, C.earth], [0.55, mix(C.earth, C.earthSh, 0.45)], [1, C.earthSh]]);
  defs += lg('fade', 0, 0, 0, 1, [[0, C.earthSh, 0], [1, C.earthSh, 1]]);
  // grass, little ferns and mushrooms peeking over the edge (behind the moss)
  const rt = rng(41);
  for (let i = 0; i < 22; i++) { const x = 20 + i * 55 + rt() * 30; o += wrap(x, 18, X => tuft(X, te(x) + 6, 1.15, i % 2 ? C.moss : C.mossSh, C.ol, 5, 100 + i)); }
  for (const [x, s] of [[150, 0.5], [520, 0.45], [880, 0.55], [1100, 0.42]]) o += wrap(x, 50, X => fern(X, te(x) + 8, s, C, x));
  for (const x of [330, 700, 1010]) o += wrap(x, 20, X => shrooms(X, te(x) + 4, 1.1, C));
  o += P(bandD(te, 260), 'url(#ed)');
  // the lighter footpath
  const pa = wave([[5, 2, 0.9], [3, 5, 2.2], [1.6, 11, 0.4]]), pb = wave([[4, 3, 1.7], [3, 4, 0.1], [1.4, 9, 2.6]]);
  { const pts = []; for (let x = 0; x <= W; x += 6) pts.push([x, 96 + pa(x)]); for (let x = W; x >= 0; x -= 6) pts.push([x, 172 + pb(x)]); o += P(poly(pts), C.path, ' opacity="0.75"'); }
  o += strokeP(edgeLine(x => 96 + pa(x), 0), C.earthLt, 2.4, ' opacity="0.8"') + strokeP(edgeLine(x => 172 + pb(x), 0), C.earthSh, 2.4, ' opacity="0.6"');
  // roots crossing from the edge (bark, sinking into the earth)
  const roots = [[[120, 44], [170, 70], [250, 84], [330, 82]], [[600, 46], [640, 76], [700, 104], [780, 116], [850, 112]], [[960, 44], [930, 72], [880, 92], [820, 98]]];
  roots.forEach((p, i) => { o += wrap(p[0][0], 260, X => { const q = p.map(([x, y]) => [x - p[0][0] + X, y]); return P(tube(q, q.map((_, j) => Math.max(4, 19 - j * 4.2)), 8), C.bark, ` stroke="${C.ol}" stroke-width="1.6"`) + strokeP(line(spline(q, null, 6).slice(0, -6).map(([x, y]) => [x, y - 3])), C.barkLt, 2, ' opacity="0.7"'); }); });
  // pebbles, small stones, fallen leaves / petals
  const rd = rng(17);
  for (let i = 0; i < 18; i++) {
    const x = 30 + i * 66 + rd() * 30, y = 66 + rd() * 140, rot = rd() * 360, k = i % 3, s = 1 + (y - 60) / 140 * 0.5;
    const leafCol = m === 'autumn' ? (i % 2 ? C.amber : C.leaf) : m === 'winter' ? C.sage : C.leaf;
    o += wrap(x, 20, X => k === 0 ? pebbles(X, y, s, C, rng(i + 9)) : k === 1 ? P(leafD(X, y, 16 * s, 10 * s, rot), leafCol, ` stroke="${C.ol}" stroke-width="1.1"`) + strokeP(leafD(X, y, 16 * s, 0.1, rot), mix(leafCol, C.ol, 0.3), 1)
      : m === 'spring' ? circ(X, y, 4 * s, C.pink, ` stroke="${C.pinkSh}" stroke-width="0.8"`) + circ(X + 9, y + 3, 3.4 * s, C.pinkLt, ` stroke="${C.pinkSh}" stroke-width="0.8"`) : ell(X, y, 3 * s, 2 * s, C.earthDk, ' opacity="0.6"') + ell(X + 8, y + 4, 2 * s, 1.4 * s, C.earthDk, ' opacity="0.5"'));
  }
  // moss strip over the edge (scalloped lower edge)
  { const pts = []; for (let x = 0; x <= W; x += 4) pts.push([x, te(x) - 1]); for (let x = W; x >= 0; x -= 4) pts.push([x, te(x) + 12 + 4 * Math.abs(Math.sin(2 * Math.PI * 40 * x / W)) + 2 * Math.sin(2 * Math.PI * 7 * x / W)]); o += P(poly(pts), C.moss); }
  o += strokeP(edgeLine(te, 1.2), C.mossLt, 3, ' opacity="0.95"');
  // autumn: rain puddles (sky reflection + ripple rings); winter: dew sparkles
  if (m === 'autumn') for (const [x, y, rx] of [[240, 132, 46], [700, 150, 58], [1050, 120, 38]]) o += wrap(x, rx + 4, X => ell(X, y, rx, rx * 0.28, C.waterSh, ` stroke="${C.earthDk}" stroke-width="1.6"`) + ell(X - rx * 0.1, y - rx * 0.04, rx * 0.84, rx * 0.2, C.water) + ell(X + rx * 0.3, y, rx * 0.22, rx * 0.06, 'none', ` stroke="${C.waterLt}" stroke-width="1.6"`) + strokeP(`M${f(X - rx * 0.6)} ${f(y - 2)}l${f(rx * 0.3)} 0`, C.waterLt, 2));
  if (m === 'winter') { const rw = rng(55); for (let i = 0; i < 22; i++) { const x = 20 + i * 55 + rw() * 30, y = 50 + rw() * 150; o += wrap(x, 6, X => circ(X, y, 1.8, '#FFFFFF', ' opacity="0.85"') + strokeP(`M${f(X - 4)} ${f(y)}h8M${f(X)} ${f(y - 4)}v8`, '#FFFFFF', 0.9, ' opacity="0.7"')); } }
  if (m === 'autumn') o += rect(0, 40, W, 220, '#5E7478', 0, ' opacity="0.05"');
  // fade into the floor colour (render.js fills below svg y 260 with GROUND_FILL)
  o += rect(0, 222, W, 38, 'url(#fade)');
  return svg(W, 260, o, defs);
}
const GROUND_FILL = Object.fromEntries(MOODS.map(m => [m, pal('ground', m).earthSh]));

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
// the pale winter sun behind mist (env/moon.svg keeps its name): soft glow, low-contrast disc, two mist streaks across it
function moon() {
  const defs = rg('mg', [[0, '#FFFBEC', 0.75], [0.45, '#FAF4E2', 0.28], [1, '#FAF4E2', 0]]) + lg('ms', 0, 0, 1, 0, [[0, '#FFFFFF', 0], [0.25, '#FFFFFF', 0.8], [0.75, '#FFFFFF', 0.8], [1, '#FFFFFF', 0]]);
  let o = circ(100, 100, 99, 'url(#mg)');
  o += circ(100, 100, 40, '#FBF3DC') + circ(100, 100, 34, '#FFF9EA');
  o += rect(14, 104, 172, 11, 'url(#ms)', 5.5) + rect(30, 124, 140, 9, 'url(#ms)', 4.5) + rect(40, 78, 120, 6, 'url(#ms)', 3, ' opacity="0.6"');
  return svg(200, 200, o, defs);
}
// soft flat-cartoon clouds (300 × 160); cloud3 = a long, low mist puff
function cloud(i) {
  const shapes = [
    [[78, 102, 40], [126, 78, 52], [182, 86, 46], [226, 106, 34], [150, 112, 44], [104, 116, 30]],
    [[70, 108, 30], [112, 90, 42], [160, 76, 50], [208, 96, 38], [244, 112, 24], [150, 116, 36]],
    [[50, 112, 20], [86, 102, 28], [128, 94, 34], [174, 96, 32], [216, 104, 26], [252, 112, 18], [150, 116, 26]],
  ][i];
  const flat = i === 2 ? 122 : 130, xs = shapes.map(q => q[0]), x0 = Math.min(...xs), x1 = Math.max(...xs);
  const clip = `<clipPath id="cc${i}"><rect x="${x0 - 60}" y="-20" width="${x1 - x0 + 120}" height="${flat + 20}" rx="18"/></clipPath>`;
  const body = (dy, col) => shapes.map(([x, y, r]) => circ(x, y + dy, r, col)).join('');
  let o = clip + `<g clip-path="url(#cc${i})">` + body(0, '#DCE6EC') + body(-7, '#FFFFFF') + '</g>';
  o += shapes.slice(1, 3).map(([x, y, r]) => ell(x - r * 0.3, y - r * 0.5, r * 0.4, r * 0.18, '#FFFFFF', ' opacity="0.9"')).join('');
  return svg(300, 160, o);
}

// Bin's seat (env/log.svg keeps its name): a big round mossy tree stump on spreading roots.
// Seat top centre (160, 34) (cut face x 64..256, y 22..46), bottom y ≈ 130.
function log() {
  const bark = '#9A7656', barkSh = '#7A5C42', barkLt = '#B8946F', wood = '#E9D2A8', woodSh = '#D4B88A', ring = '#C7A475', moss = '#9DBB86', mossSh = '#7FA26B', mossLt = '#BCD6A6', ol = INK;
  let o = ell(162, 131, 136, 8, INK, ' opacity="0.16"');
  // roots (behind the body)
  for (const p of [[[86, 100], [56, 116], [26, 128]], [[230, 100], [262, 114], [296, 128]], [[120, 112], [104, 124], [90, 131]], [[204, 112], [224, 124], [240, 131]]]) o += P(tube(p, [26, 18, 9], 8), bark, ` stroke="${ol}" stroke-width="4" stroke-linejoin="round"`);
  // trunk body
  const body = 'M66 36C64 64 62 96 58 120Q160 136 262 120C258 96 256 64 254 36Z';
  o += P(body, bark, ` stroke="${ol}" stroke-width="5" stroke-linejoin="round"`);
  o += P('M214 44C220 70 224 98 226 124Q244 123 260 119C256 94 255 66 254 40Z', barkSh, ' opacity="0.75"');
  o += P('M76 44C74 70 72 96 70 120Q80 122 92 123C90 96 90 70 92 46Z', barkLt, ' opacity="0.7"');
  o += strokeP('M110 54C108 78 110 98 106 122M150 58C152 82 148 104 152 126M190 54C194 80 190 100 194 124', barkSh, 2.6) + strokeP('M128 70c4 8 2 16-2 22M174 76c-3 8-1 14 3 20', barkLt, 2, ' opacity="0.8"');
  // the cut face (seat)
  o += ell(160, 36, 96, 15, wood, ` stroke="${ol}" stroke-width="4.5"`);
  o += ell(160, 36, 70, 10.5, 'none', ` stroke="${ring}" stroke-width="2"`) + ell(160, 36, 44, 6.8, 'none', ` stroke="${ring}" stroke-width="2"`) + ell(160, 36, 20, 3.2, 'none', ` stroke="${ring}" stroke-width="2"`);
  o += ell(130, 31, 22, 3, '#FFF3D8', ' opacity="0.8"');
  // moss draping over the front rim
  const capD = 'M64 38C70 44 80 47 96 49C120 52 140 53 160 53C184 53 210 51 228 48C240 46 250 43 256 37C258 44 254 52 246 52Q244 66 236 58Q228 70 220 58Q210 66 200 58Q192 72 182 60Q168 68 156 60Q146 72 134 60Q124 68 114 58Q104 70 96 57Q86 66 80 54Q66 56 64 38Z';
  o += P(capD, moss, ` stroke="${ol}" stroke-width="3.6" stroke-linejoin="round"`);
  o += strokeP('M92 52q8 3 16 1M150 56q8 2 16 0M206 52q8 2 14-2', mossLt, 2.4);
  o += P('M58 104Q62 96 72 98Q80 100 78 110Q70 114 58 112Z', moss, ` stroke="${ol}" stroke-width="2.6"`);
  o += P('M236 92Q246 86 256 92Q262 102 252 106Q240 106 236 92Z', moss, ` stroke="${ol}" stroke-width="2.6"`) + circ(248, 95, 2.4, mossLt);
  // a fern sprout on the left and two little mushrooms on the right root
  o += P(tube([[46, 116], [38, 96], [44, 82], [54, 84], [50, 92]], [5, 4.4, 3.6, 3, 2.4], 8), '#8FB97A', ` stroke="${ol}" stroke-width="2.2"`);
  for (const [x, y, side] of [[40, 106, -1], [42, 96, 1], [40, 112, 1]]) o += P(leafD(x, y, 14, 8, side * 70), '#A6C992', ` stroke="${ol}" stroke-width="1.8"`);
  for (const [x, h, r] of [[272, 18, 11], [288, 11, 8]]) {
    o += rect(x - 3.5, 124 - h, 7, h, '#F4E8D2', 3.5, ` stroke="${ol}" stroke-width="2.4"`);
    o += P(`M${x - r} ${126 - h}Q${x - r} ${124 - h - r} ${x} ${124 - h - r}Q${x + r} ${124 - h - r} ${x + r} ${126 - h}Z`, '#E9A88E', ` stroke="${ol}" stroke-width="2.8" stroke-linejoin="round"`);
    o += circ(x - r * 0.4, 122 - h - r * 0.4, 1.8, '#FFF3E4') + circ(x + r * 0.3, 123 - h - r * 0.2, 1.4, '#FFF3E4');
  }
  return svg(320, 140, o);
}

// ---------------- particles (0 0 32 32 unless noted) ----------------
const S = (b, d = '') => svg(32, 32, b, d);
const PARTICLES = {
  // golden pollen sparkle (pollen puffs out of a blooming flower) — upright, reads on sky and cream
  bubble: () => S(circ(16, 16, 15, 'url(#bb)') + `<path d="M16 5Q17.2 14.8 27 16Q17.2 17.2 16 27Q14.8 17.2 5 16Q14.8 14.8 16 5Z" fill="#FFF4C4" stroke="#E0B44E" stroke-width="1" stroke-linejoin="round"/>` + circ(16, 16, 3.4, '#FFE27A', ' stroke="#E0B44E" stroke-width="0.8"'), rg('bb', [[0, '#FFE9A0', 0.9], [0.35, '#FFE08A', 0.45], [1, '#FFE08A', 0]])),
  // golden pollen mote: a soft glow with a warm core
  pollen: () => S(circ(16, 16, 15, 'url(#p)') + circ(16, 16, 3.6, '#FFE9A2') + circ(15, 15, 1.4, '#FFFBEA'), rg('p', [[0, '#FFE7A0', 0.95], [0.3, '#FFDC85', 0.45], [1, '#FFDC85', 0]])),
  // pink blossom petal (a) / a tiny 5-petal blossom (b)
  petal_a: () => S(`<path d="M16 29C9 25 5 18 7 11C8 6 12 4 14.5 7L16 9L17.5 7C20 4 24 6 25 11C27 18 23 25 16 29Z" fill="#F7CBD6" stroke="#D99AAE" stroke-width="1.3" stroke-linejoin="round"/><path d="M16 26V13M16 20L12 16M16 20L20 16" stroke="#EBB0C0" stroke-width="1.1" fill="none" stroke-linecap="round"/><path d="M10 12Q11 9 13 9" stroke="#FFF0F4" stroke-width="1.6" fill="none" stroke-linecap="round"/>`),
  petal_b: () => S(blossom(16, 16, 15, '#F6C6D2', '#F2D27E', ' stroke="#D99AAE" stroke-width="1.1"') + circ(16, 16, 4.4, '#F2D27E', ' stroke="#D2A84E" stroke-width="0.9"') + circ(11, 9, 1.6, '#FFF2F5')),
  // small green leaf (a) / amber leaf (b), pointing UP
  leaf_a: () => S(P(leafD(16, 30, 28, 20, 0), '#9CC388', ' stroke="#5F8A52" stroke-width="1.4" stroke-linejoin="round"') + strokeP('M16 29L16 6M16 20L11 15M16 14L20 10', '#6F9A5E', 1.2) + strokeP('M12 14Q13 10 15 8', '#CDE5BE', 1.4)),
  leaf_b: () => S(P(leafD(16, 30, 28, 20, 0), '#E4B46C', ' stroke="#A97A3E" stroke-width="1.4" stroke-linejoin="round"') + strokeP('M16 29L16 6M16 20L11 15M16 14L20 10', '#BF8E4E', 1.2) + strokeP('M12 14Q13 10 15 8', '#F6DDA8', 1.4)),
  // a raindrop streak (12 × 48), falling DOWN: thin tail on top, round head at the bottom
  rain: () => svg(12, 48, P('M6 2C6.8 14 8.6 30 8.6 40A2.6 2.6 0 0 1 3.4 40C3.4 30 5.2 14 6 2Z', 'url(#rn)', ' stroke="#7E9EAB" stroke-width="0.9" stroke-opacity="0.9"') + circ(5.2, 40, 0.9, '#FFFFFF', ' opacity="0.9"'), lg('rn', 0, 0, 0, 1, [[0, '#E2EEF2', 0.1], [0.5, '#A9C2CC', 0.9], [1, '#F4FAFC', 1]])),
  // a fat drop (24 × 32) falling from the canopy
  drip: () => svg(24, 32, P('M12 2C14 9 21 15 21 21A9 9 0 0 1 3 21C3 15 10 9 12 2Z', '#D8ECF0', ' stroke="#8DB2BC" stroke-width="1.5"') + P('M8 19Q8 15 11 12', 'none', ' stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"') + circ(15.5, 24, 1.6, '#FFFFFF', ' opacity="0.8"')),
  // a soft fog puff (64 × 40), white — draw with alpha ≤ 0.45
  mist: () => svg(64, 40, ell(32, 22, 31, 16, 'url(#mi)') + ell(24, 20, 16, 11, 'url(#mi)') + ell(42, 18, 15, 10, 'url(#mi)'), rg('mi', [[0, '#FFFFFF', 0.9], [0.5, '#FFFFFF', 0.45], [1, '#FFFFFF', 0]])),
  // dew: a tiny clear drop with a 4-point glint
  dew: () => S(circ(16, 16, 12, 'url(#dw)') + P('M16 9C17 12 20 14.5 20 17.5A4 4 0 0 1 12 17.5C12 14.5 15 12 16 9Z', '#EAF6F8', ' stroke="#9CC3CC" stroke-width="1"') + `<path d="M22 4Q22.6 8.4 27 9Q22.6 9.6 22 14Q21.4 9.6 17 9Q21.4 8.4 22 4Z" fill="#FFFFFF"/>` + circ(14.6, 16.6, 1, '#FFFFFF'), rg('dw', [[0, '#FFFFFF', 0.6], [1, '#FFFFFF', 0]])),
  // dandelion-seed fluff (plankton keeps its file name)
  plankton: () => S(strokeP('M16 30L16 17', '#E6E0CF', 1.2) + circ(16, 30, 1.4, '#C9B99A') + [...Array(9)].map((_, i) => { const a = (-90 + (i - 4) * 22) * Math.PI / 180; return strokeP(`M16 17L${f(16 + Math.cos(a) * 12)} ${f(17 + Math.sin(a) * 12)}`, '#FFFFFF', 1.1, ' opacity="0.95"') + circ(16 + Math.cos(a) * 12, 17 + Math.sin(a) * 12, 1.2, '#FFFFFF'); }).join('')),
  // soft white fluff
  snow: () => S(circ(16, 16, 14, 'url(#sn)') + circ(16, 16, 5, '#FFFFFF'), rg('sn', [[0, '#FFFFFF', 0.85], [0.5, '#F6F8F4', 0.3], [1, '#F6F8F4', 0]])),
  // warm firefly glow
  firefly: () => S(circ(16, 16, 16, 'url(#ff)') + circ(16, 16, 4.6, '#F4FFB8') + circ(16, 16, 2.4, '#FFFFFF'), rg('ff', [[0, '#F2FFA8', 0.95], [0.3, '#E4F58A', 0.5], [0.7, '#D8EC7A', 0.12], [1, '#D8EC7A', 0]])),
  // 4-point twinkle with a thin golden edge
  sparkle: () => S(circ(16, 16, 9, '#FFF4D2', ' opacity="0.55"') + `<path d="M16 2Q18 14 30 16Q18 18 16 30Q14 18 2 16Q14 14 16 2Z" fill="#FFFFFF" stroke="#E2BE72" stroke-width="1.1" stroke-linejoin="round"/>` + circ(16, 16, 3, '#FFF1C6')),
  star: () => S(`<path d="M16 3L19.8 11.2L28.4 12.2L22 18.2L23.7 27L16 22.6L8.3 27L10 18.2L3.6 12.2L12.2 11.2Z" fill="#FFE08A" stroke="#D3A245" stroke-width="1.8" stroke-linejoin="round"/><path d="M12.5 13.5L15 9" stroke="#FFF3C6" stroke-width="2" stroke-linecap="round"/>`),
  // leaf-bit puff: a soft near-white cloud with little leaf flecks (the renderer tints it #A9C29A)
  puff: () => S(`<path d="M5 22a6 6 0 0 1 3-10a7 7 0 0 1 13-2.5a6 6 0 0 1 5 10a5 5 0 0 1-5 6.5H10a5 5 0 0 1-5-4Z" fill="#F2F2EC" opacity="0.9" transform="translate(0 1.5)"/><path d="M5 22a6 6 0 0 1 3-10a7 7 0 0 1 13-2.5a6 6 0 0 1 5 10a5 5 0 0 1-5 6.5H10a5 5 0 0 1-5-4Z" fill="#FFFFFB" opacity="0.92"/>`
    + ell(13, 13, 3.4, 1.8, '#FFFFFF') + [[3, 12, 0], [28, 8, 60], [27, 27, 130], [6, 28, 200], [17, 3, 280]].map(([x, y, r]) => P(leafD(x, y + 3, 6, 4, r), '#DCDCD2')).join('')),
  // tiny petal (a) / tiny leaf (b) — white/grey so the renderer can tint them
  confetti_a: () => S(`<path d="M16 28C9 24 6 17 8 11C9 7 13 5 15 8L16 9.5L17 8C19 5 23 7 24 11C26 17 23 24 16 28Z" fill="#FFFFFF"/><path d="M16 25V13" stroke="#E2E2E2" stroke-width="1.6" stroke-linecap="round"/>`),
  confetti_b: () => S(P(leafD(16, 30, 28, 18, 0), '#FFFFFF') + strokeP('M16 28V7M16 19L12 15M16 14L20 11', '#E0E0E0', 1.5)),
  // a tiny dragonfly (64 × 64), facing RIGHT, upright: slim teal body, four clear wings, big eyes
  dragonfly_s: () => {
    let o = '';
    for (const [x, y, rx, ry, rot] of [[26, 24, 15, 5, -18], [40, 24, 14, 5, 18], [25, 34, 13, 4.4, 14], [40, 34, 12, 4.4, -14]]) o += ell(x, y, rx, ry, 'url(#wg)', ` stroke="#8CB4C2" stroke-width="1.2" transform="rotate(${rot} ${x} ${y})"`);
    o += P(tube([[6, 30], [20, 30], [34, 29.5], [44, 29]], [3, 3.6, 4.4, 6], 6), '#7FB9B0', ' stroke="#3F6E68" stroke-width="1.4"');
    o += strokeP('M14 30h1.6M20 30h1.6M26 29.8h1.6', '#4F8A82', 1.4);
    o += ell(48, 29, 6, 5.6, '#8FC7BD', ' stroke="#3F6E68" stroke-width="1.4"') + circ(51, 26.6, 2.4, INK) + circ(50.3, 25.8, 0.8, '#FFFFFF') + strokeP('M50 32.5Q52 33.6 53.5 32', INK, 1);
    return svg(64, 64, o, lg('wg', 0, 0, 0, 1, [[0, '#FFFFFF', 0.85], [1, '#DDEFF4', 0.6]]));
  },
};

// ---------------- jungle items: 128 × 128 stickers ----------------
// Style (matches the existing animal_ / home_ stickers): every part = shade fill + the lighter fill shifted up-left and clipped
// (leaves a darker crescent lower-right) + an outline in a darker ink tone of the fill; a white sticker border (stroke 14
// around the merged silhouette) and a faint drop shadow. Recognisable at 70 px; homes are EMPTY.
const SP = d => `<path d="${d}"`;
const SE = (cx, cy, rx, ry, rot = 0) => `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}"${rot ? ` transform="rotate(${rot} ${f(cx)} ${f(cy)})"` : ''}`;
const SC_ = (cx, cy, r) => `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}"`;
class St {
  constructor(n) { this.n = n; this.defs = []; this.sil = []; this.body = []; this.k = 0; }
  part(sh, fill, o = {}) {
    const sw = o.sw == null ? 2.6 : o.sw, ol = o.ol || mix(fill, INK, 0.55), base = o.base || mix(fill, INK, 0.16), off = o.off || [-3, -4];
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
      + `<use href="#${id}" xlink:href="#${id}" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="14" stroke-linejoin="round" stroke-linecap="round"/>` + this.body.join('') + '</g>';
    return svg(128, 128, body, defs, true);
  }
}
// per-item [scale, tx, ty] so every sticker (border + shadow) is ≈ 118 px on its long side and centred; measured by
// `node tools/env_scenes.js fit` on the unfitted sticker (rawItem) and saved in docs/art/env_item_fit.json
const FIT_FILE = path.join(ROOT, 'docs/art/env_item_fit.json');
const ITEM_FIT = fs.existsSync(FIT_FILE) ? JSON.parse(fs.readFileSync(FIT_FILE, 'utf8')) : {};
function rawItem(n) { return ITEMS[n]().svg().replace('width="128" height="128" viewBox="0 0 128 128"', 'width="208" height="208" viewBox="-40 -40 208 208"'); }

const ITEMS = {
  // a little monkey sitting, waving one arm, curly tail
  animal_monkey: () => {
    const s = new St('monkey'), fur = '#A8744C', face = '#F3D2AC';
    s.part(SP(tube([[86, 104], [108, 100], [118, 84], [110, 72], [100, 78], [104, 86]], [9, 8, 7, 6, 5, 4.4])), fur, { shade: false });
    s.part(SP(tube([[48, 100], [38, 116]], [13, 12])), fur, { shade: false });
    s.part(SP(tube([[78, 100], [86, 116]], [13, 12])), fur, { shade: false });
    s.part(SP('M40 96C38 76 50 66 64 66C78 66 90 76 88 96C86 110 76 116 64 116C52 116 42 110 40 96Z'), fur, { inner: ell(64, 98, 15, 14, face) });
    s.part(SP(tube([[44, 80], [30, 70], [24, 52]], [12, 11, 10])), fur, { shade: false });
    s.part(SC_(24, 48, 8), face, { sw: 2.4 });
    s.part(SP(tube([[84, 82], [94, 96], [84, 106]], [12, 11, 10])), fur, { shade: false });
    s.part(SC_(30, 40, 13), fur, { inner: circ(31, 41, 7, face) });
    s.part(SC_(98, 40, 13), fur, { inner: circ(97, 41, 7, face) });
    s.part(SC_(64, 40, 30), fur, { inner: ell(52, 22, 10, 5, '#C99470', ' opacity=".8" transform="rotate(-25 52 22)"') });
    s.part(SP('M64 34C58 26 40 26 40 42C40 52 44 58 48 62C52 68 58 70 64 70C70 70 76 68 80 62C84 58 88 52 88 42C88 26 70 26 64 34Z'), face, { shade: false, ol: '#9C6E4E', sw: 2 });
    s.eye(54, 43, 5, 0).eye(74, 43, 5, 0);
    s.add(ell(61, 54, 1.6, 1.2, '#6E4A36') + ell(67, 54, 1.6, 1.2, '#6E4A36'));
    s.smile('M56 60Q64 67 72 60').cheek(47, 56, 4.6, 3).cheek(81, 56, 4.6, 3);
    return s;
  },
  // a round green frog, big eyes on top, wide smile, front feet
  animal_frog: () => {
    const s = new St('frog'), g = '#6DBE62', belly = '#E6F2B8';
    s.part(SP('M22 108C10 108 8 96 18 92C26 88 34 94 36 100Z'), g, { shade: false });
    s.part(SP('M106 108C118 108 120 96 110 92C102 88 94 94 92 100Z'), g, { shade: false });
    s.part(SP('M20 82C20 58 40 44 64 44C88 44 108 58 108 82C108 102 90 112 64 112C38 112 20 102 20 82Z'), g, { inner: ell(64, 94, 28, 16, belly) + circ(30, 70, 3, '#8FD07E') + circ(98, 68, 3.4, '#8FD07E') });
    s.part(SC_(42, 42, 17), g);
    s.part(SC_(86, 42, 17), g);
    s.eye(42, 40, 7.5, 11).eye(86, 40, 7.5, 11);
    s.smile('M38 70Q64 90 90 70', 3).cheek(32, 76, 6, 3.6).cheek(96, 76, 6, 3.6);
    s.add(circ(58, 60, 1.6, '#3C6E3A') + circ(70, 60, 1.6, '#3C6E3A'));
    for (const x of [42, 86]) s.part(SP(`M${x - 13} 112C${x - 14} 104 ${x - 6} 100 ${x} 102C${x + 6} 100 ${x + 14} 104 ${x + 13} 112Z`), g, { shade: false });
    return s;
  },
  // a parrot perched on a twig, facing RIGHT: red body, blue + yellow wing, cream curved beak
  animal_parrot: () => {
    const s = new St('parrot'), red = '#E8574A', blue = '#4A8FE0', yel = '#FFD04A';
    s.part(SP(tube([[8, 104], [64, 102], [120, 98]], [9, 9, 8])), '#9B7350', { shade: false });
    s.part(SP('M46 92C40 104 36 116 32 124C42 122 50 112 56 100Z'), blue, { shade: false });
    s.part(SP('M56 94C54 108 54 118 56 126C62 118 64 108 64 96Z'), red, { shade: false });
    s.part(SP('M40 70C40 44 56 26 76 26C96 26 106 42 104 60C102 82 90 100 68 100C52 100 40 88 40 70Z'), red, { inner: ell(80, 84, 14, 10, '#F5897A', ' opacity=".7"') });
    s.part(SP('M46 60C58 56 72 66 74 82C72 94 60 100 48 96C40 86 40 70 46 60Z'), yel, { inner: P('M44 78C54 80 64 88 68 98L52 100C46 94 42 86 44 78Z', blue) + strokeP('M50 70q8 2 14 8M48 82q8 2 14 8', '#D8A830', 1.8, ' opacity=".7"') });
    s.part(SP('M94 40C106 36 118 44 118 58C118 66 112 70 106 66C108 60 104 56 98 58Z'), '#F4E3C4', { ol: '#7A6448', inner: P('M100 58C104 56 108 60 106 66C102 68 98 64 100 58Z', '#3E3A34') });
    s.add(ell(86, 46, 9, 9, '#FFFFFF', ` stroke="${INK}" stroke-width="1.6"`)).eye(87, 45, 5, 0);
    s.cheek(84, 60, 4.6, 3);
    for (const x of [62, 76]) s.part(SP(tube([[x, 98], [x, 104]], [6, 6])), '#8A8A8A', { shade: false, sw: 2 });
    return s;
  },
  // a round bumblebee flying RIGHT: yellow body, brown stripes, clear wings, smile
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
  // a friendly river fish (sunny body, coral fins), facing RIGHT
  animal_fish: () => {
    const s = new St('fish'), fin = '#FF9A6A', body = '#FFC94A';
    s.part(SP('M42 64C32 50 20 40 9 40C13 52 16 58 15 66C16 74 13 82 9 92C20 92 32 82 42 70Z'), fin, { inner: strokeP('M38 64C30 56 22 50 14 47M37 67H14M38 70C30 78 22 84 14 87', '#D9714A', 1.8, ' opacity=".6"') });
    s.part(SP('M56 44C58 26 78 18 96 30C90 35 86 40 84 46Z'), fin, { inner: strokeP('M64 40C68 33 76 29 84 29', '#D9714A', 1.8, ' opacity=".6"') });
    s.part(SP('M38 66C38 46 58 36 78 36C102 36 120 50 120 66C120 82 102 96 78 96C58 96 38 86 38 66Z'), body, {
      inner: ell(80, 86, 30, 10, '#FFE7A6') + strokeP('M58 52q6 6 0 12M58 68q6 6 0 12M70 46q6 6 0 12M70 62q6 6 0 12M70 78q5 5 0 10', '#E9A52E', 2, ' opacity=".55"'),
    });
    s.part(SP('M76 70C86 70 92 78 88 89C80 87 74 79 76 70Z'), fin);
    s.eye(98, 58, 6.5, 10).smile('M104 76Q110 81 115 74').cheek(100, 78);
    s.part(SC_(110, 24, 4.6), '#E6F7FB', { shade: false, ol: '#7FB8C6', sw: 2 });
    s.part(SC_(101, 13, 3.2), '#E6F7FB', { shade: false, ol: '#7FB8C6', sw: 2 });
    return s;
  },
  // a tiger cub sitting, front view: orange, soft brown stripes, cream muzzle and belly, round ears
  animal_tiger: () => {
    const s = new St('tiger'), o = '#F49A3C', cr = '#FBEAD0', st = '#6B4630';
    s.part(SP(tube([[86, 108], [108, 104], [116, 88], [110, 80]], [9, 8, 7, 6])), o, { shade: false, inner: strokeP('M100 100l4 8M110 92l7 3', st, 3) });
    s.part(SP('M38 112C34 92 46 78 64 78C82 78 94 92 90 112Z'), o, { inner: ell(64, 102, 14, 14, cr) + strokeP('M42 92l8 4M86 92l-8 4M40 102l8 2M88 102l-8 2', st, 3) });
    for (const x of [50, 78]) s.part(SP(`M${x - 11} 116C${x - 12} 106 ${x - 6} 102 ${x} 102C${x + 6} 102 ${x + 12} 106 ${x + 11} 116Z`), cr, { shade: false, ol: '#B7895E', inner: strokeP(`M${x - 3} 110v4M${x + 3} 110v4`, '#B7895E', 1.6) });
    s.part(SC_(34, 30, 12), o, { inner: circ(35, 31, 6, '#F6B8A0') });
    s.part(SC_(94, 30, 12), o, { inner: circ(93, 31, 6, '#F6B8A0') });
    s.part(SP('M64 16C90 16 102 34 102 52C102 70 86 82 64 82C42 82 26 70 26 52C26 34 38 16 64 16Z'), o, {
      inner: strokeP('M64 18v10M56 20l2 8M72 20l-2 8M28 46l10 2M28 56l10-1M100 46l-10 2M100 56l-10-1', st, 3.4),
    });
    s.part(SP('M44 66C44 56 54 52 64 56C74 52 84 56 84 66C84 76 74 80 64 80C54 80 44 76 44 66Z'), cr, { shade: false, ol: '#C9965E', sw: 2 });
    s.eye(50, 48, 5.5, 0).eye(78, 48, 5.5, 0);
    s.add(P('M58 60Q64 56 70 60Q68 66 64 67Q60 66 58 60Z', '#E87F84', ` stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"`));
    s.smile('M64 67Q60 73 55 71M64 67Q68 73 73 71', 2.2).cheek(42, 64, 4.6, 3).cheek(86, 64, 4.6, 3);
    return s;
  },
  // a big leafy jungle tree (monkey's home): thick trunk, round canopy, a hanging liana — empty
  home_tree: () => {
    const s = new St('tree'), leaf = '#5DB360', leafLt = '#7FCB74', bark = '#A0714A';
    s.part(SP('M12 118C24 110 104 110 116 118L116 122L12 122Z'), '#8CCB6E', { shade: false });
    s.part(SP('M50 120C54 104 54 86 52 70L76 70C74 86 74 104 78 120C70 122 58 122 50 120Z'), bark, { inner: strokeP('M60 80v28M68 76c2 10 0 18 2 30', '#7E5636', 2.2) });
    s.part(SP(tube([[56, 84], [40, 74], [28, 72]], [8, 6, 5])), bark, { shade: false });
    s.part(SP('M22 62C10 58 8 40 20 32C20 16 36 8 50 14C58 4 76 4 82 14C96 8 112 18 110 34C122 40 120 60 106 64C102 76 86 80 76 72C68 80 56 80 50 72C40 80 24 76 22 62Z'), leaf, {
      inner: circ(40, 30, 12, leafLt) + circ(70, 22, 12, leafLt) + circ(96, 36, 10, leafLt) + circ(34, 58, 6, '#4C9A50') + circ(88, 60, 7, '#4C9A50') + circ(62, 46, 5, '#4C9A50'),
    });
    s.part(SP(tube([[92, 62], [96, 80], [92, 96], [96, 104]], [4, 4, 3.6, 3])), '#7FAF5A', { shade: false, sw: 2 });
    for (const [x, y, r] of [[95, 80, 60], [93, 92, -60]]) s.part(SP(leafD(x, y, 12, 8, r)), leafLt, { shade: false, sw: 1.8, sil: false });
    return s;
  },
  // a lily pad pond (frog's home): blue water, lily pads, a pink water lily, reeds, a stone rim — empty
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
    for (const [dx, dy, r] of [[-6, -5, -30], [6, -5, 30], [0, -8, 0], [-9, 0, -60], [9, 0, 60]]) s.part(SP(leafD(48 + dx * 0.4, 76, 14, 8, r)), '#FFB0CC', { ol: '#C86A8E', sw: 1.6, sil: false });
    s.add(circ(48, 72, 3, '#FFE07A', ' stroke="#D9A830" stroke-width="1"'));
    const rocks = [[14, 82, 9, 7], [22, 104, 11, 7], [50, 114, 13, 7], [84, 114, 13, 7], [108, 102, 11, 7], [116, 80, 8, 7]];
    rocks.forEach(([x, y, rx, ry], i) => s.part(SE(x, y, rx, ry, (i * 23) % 40 - 20), ['#BDB1A3', '#C9BEB0', '#AFA294'][i % 3], { inner: ell(x - rx * 0.3, y - ry * 0.4, rx * 0.35, ry * 0.2, '#E2DACE', ' opacity=".9"') }));
    return s;
  },
  // a twig nest on a branch with three pale eggs (parrot's home) — empty of birds
  home_nest: () => {
    const s = new St('nest'), tw = '#B0824E', twD = '#8A5F36';
    s.part(SP(tube([[6, 96], [64, 92], [122, 86]], [10, 10, 8])), '#8E6A48', { shade: false, inner: strokeP('M100 88l10-12', '#8E6A48', 4) });
    s.part(SP(leafD(112, 80, 18, 11, 40)), '#7FC36A', { shade: false, sw: 2 });
    for (const [x, y, r] of [[48, 54, 13], [64, 50, 13.5], [80, 54, 13]]) s.part(SE(x, y, r * 0.82, r), '#DDF0F2', { base: '#BFDDE2', ol: '#7EA2A8', sw: 2, off: [-2, -2.5], inner: circ(x + 3, y + 3, 1.6, '#A9CCD2') });
    s.part(SP('M18 58C20 82 40 94 64 94C88 94 108 82 110 58C96 66 80 68 64 68C48 68 32 66 18 58Z'), tw, {
      inner: strokeP('M22 66Q44 76 64 74T106 66M26 76Q46 86 64 84T102 76M34 86Q50 92 64 90T94 86', twD, 2.6) + strokeP('M30 62l16 10M60 70l14 8M84 66l12 10M44 80l18 4', '#D6AA72', 2),
    });
    s.add(strokeP('M16 58l-8-6M112 58l8-8M24 60l-6-10', twD, 3));
    return s;
  },
  // a hanging beehive (bee's home): a rounded golden dome with rings and a dark entrance, from a branch — empty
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
  // a winding river between grassy banks (fish's home): blue water with ripples and pebbles — empty
  home_river: () => {
    const s = new St('river');
    s.part(SP('M10 30C10 18 20 12 32 12L96 12C108 12 118 18 118 30L118 98C118 110 108 116 96 116L32 116C20 116 10 110 10 98Z'), '#8CCB6E', { inner: circ(30, 30, 6, '#A6DA86') + circ(100, 98, 7, '#A6DA86') + circ(98, 30, 4, '#6FB458') });
    s.part(SP('M58 12C46 28 50 44 66 54C84 66 86 84 66 98C56 106 50 112 48 116L86 116C88 108 96 100 104 90C116 74 108 54 90 44C76 36 72 24 82 12Z'), '#5FBDE6', {
      ol: '#2F7FA6', inner: strokeP('M66 20q6 4 0 8M62 48q8 4 14 4M86 70q4 6-2 10M66 100q6 2 10 0', '#B6E8F8', 2.4) + ell(84, 62, 6, 2.4, '#A8E0F4'),
    });
    for (const [x, y, r] of [[38, 74, 6], [30, 84, 4.5], [104, 40, 5], [110, 50, 3.6]]) s.part(SE(x, y, r * 1.3, r), '#C9BEB0', { shade: false, sw: 1.8 });
    for (const [x, y] of [[26, 52], [96, 100]]) s.part(SP(tube([[x, y], [x - 2, y - 14]], [4, 2])), '#4F9A48', { shade: false, sw: 1.6, sil: false });
    return s;
  },
  // a rocky cave with a dark arched opening (tiger's home), vines and ferns on top — empty
  home_cave: () => {
    const s = new St('cave'), rock = '#B3A595';
    s.part(SP('M6 104C14 98 40 96 64 96C90 96 114 98 122 104L122 116C96 120 32 120 6 116Z'), '#8CCB6E', { shade: false });
    s.part(SP('M12 108C10 72 28 28 62 22C96 18 120 58 118 108Z'), rock, {
      inner: P('M84 30C104 40 116 70 118 108L98 108C104 80 98 52 84 30Z', '#9A8C7E', ' opacity=".7"') + ell(40, 46, 12, 7, '#D3C8BA', ' opacity=".8" transform="rotate(-35 40 46)"')
        + circ(30, 84, 3, '#9A8C7E') + circ(100, 92, 3.4, '#9A8C7E') + circ(88, 44, 2.4, '#9A8C7E'),
    });
    s.part(SP('M42 110C40 84 50 64 66 64C82 64 92 84 90 110Z'), '#3A3A40', { shade: false, ol: INK, sw: 3, inner: P('M50 110C50 88 56 74 66 72C60 80 58 94 60 110Z', '#4E4E56') });
    s.part(SP('M30 36C40 22 66 14 86 22C96 26 102 34 104 42C96 40 90 34 82 36C74 30 66 36 58 34C48 32 40 40 30 36Z'), '#6DBE5A', { sil: false });
    s.part(SP(tube([[44, 30], [40, 48], [44, 62]], [4, 3.4, 2.6])), '#5AA84E', { shade: false, sw: 1.8, sil: false });
    s.part(SP(tube([[84, 30], [90, 46], [86, 58]], [4, 3.4, 2.6])), '#5AA84E', { shade: false, sw: 1.8, sil: false });
    for (const [x, y, r] of [[42, 46, -70], [44, 58, 70], [90, 44, 70], [86, 54, -70]]) s.part(SP(leafD(x, y, 11, 7, r)), '#7FCB74', { shade: false, sw: 1.6, sil: false });
    s.part(SP(tube([[108, 108], [112, 92], [106, 80]], [6, 5, 3])), '#5FAE6C', { shade: false });
    s.part(SE(22, 112, 8, 5), '#C9BDB0', { shade: false, sw: 2 });
    return s;
  },
};

// ---------------- write ----------------
function main() {
  const env = path.join(A, 'env'), par = path.join(A, 'particles'), items = path.join(A, 'items');
  fs.mkdirSync(env, { recursive: true }); fs.mkdirSync(par, { recursive: true }); fs.mkdirSync(items, { recursive: true });
  for (const old of ['morning', 'noon', 'sunset', 'night']) for (const l of ['far', 'mid', 'ground']) { const p = path.join(env, `${l}_${old}.svg`); if (fs.existsSync(p)) fs.unlinkSync(p); }
  const out = {};
  for (const m of MOODS) { out[`far_${m}`] = far(m); out[`mid_${m}`] = mid(m); out[`ground_${m}`] = ground(m); }
  out.sun = sun(); out.moon = moon(); [0, 1, 2].forEach(i => { out['cloud' + (i + 1)] = cloud(i); }); out.log = log();
  for (const [n, s] of Object.entries(out)) fs.writeFileSync(path.join(env, n + '.svg'), s);
  for (const [n, fn] of Object.entries(PARTICLES)) fs.writeFileSync(path.join(par, n + '.svg'), fn());
  for (const [n, fn] of Object.entries(ITEMS)) fs.writeFileSync(path.join(items, n + '.svg'), fn().svg(ITEM_FIT[n]));
  console.log('env:', Object.keys(out).map(n => `${n} ${(out[n].length / 1024).toFixed(1)}k`).join(', '));
  console.log('particles:', Object.keys(PARTICLES).join(', '));
  console.log('items:', Object.keys(ITEMS).join(', '));
  console.log('GROUND_FILL (render.js FLOOR):', JSON.stringify(GROUND_FILL));
}
if (require.main === module) main();
module.exports = { rawItem, MOODS, GROUND_FILL, HAZE, SKY, MID_OPAQUE, JUNGLE_ITEMS: Object.keys(ITEMS), PARTICLE_NAMES: Object.keys(PARTICLES) };
