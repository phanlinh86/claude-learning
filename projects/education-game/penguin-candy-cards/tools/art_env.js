// Popo's Star Pods: four little planets (one per season) — environment + particle art generator
// (100 % original, procedurally laid out flat-cartoon SVG).
// Usage: node tools/art_env.js            Preview scenes + seam proof + sheets: node tools/env_scenes.js
// Writes game/assets/default/env/{far,mid,ground}_{spring,summer,autumn,winter}.svg, sun (a friendly star), moon,
// cloud1..3 (= soft nebula wisps), log (= Popo's cratered asteroid seat with a tiny flag) and
// game/assets/default/particles/{petal_a,petal_b,leaf_a,leaf_b,snow,pollen (= star dust),firefly (= space glow-bug),sparkle,
// star,puff (= thruster mist),confetti_a,confetti_b,dragonfly_s (= tiny comet)}.
//
// References looked at (ideas only, nothing traced or copied): flat cartoon "alien planet" game backgrounds — layered rounded
// silhouettes that get dimmer with distance, a big ringed planet half-set on the horizon, crater dimples drawn as a dark
// oval with a light lower lip, clusters of pointed crystals, round lollipop plants, a little glass dome habitat.
//
// Tiling: every band edge is a sum of sines with INTEGER periods over W (f(0) = f(W)); every object that crosses an edge
// is drawn again at x ± W (wrap()), so the left and right edges of each layer match exactly.
// All 4 seasons share ONE layout (same hills, ringed planet, dome, crystals, plant spots, craters); only the palette and the
// season plant style change, so the crossfade between planets never "jumps".
// Colour rule (DESIGN §3): the sky is deep calm indigo (drawn by code); the far layers fade into that indigo with distance
// (space "haze"), and every surface is pastel — always calmer than the answer colours
// (#E84A4A #3C8DE8 #FFD23F #4CC26B #FF9A2E #9B6BE0 #FF8FC0) so the pods' pictures stay the brightest thing on screen.
//
// Layer geometry (svg coords) — unchanged from Bao's valley so render.js keeps working:
//   far    0 0 1200 420 : ringed planet + small moon low in the sky (top ≈ y 110), domed hills with craters; OPAQUE y ≥ 300.
//   mid    0 0 1200 360 : season plants, bulb sprouts, crystals, rocks, a tiny dome house, craters; OPAQUE y ≥ 232.
//   ground 0 0 1200 260 : transparent above the surface edge (y 36..44, sprouts / snow lumps up to y ≈ 22); opaque y 46 → 260.
//   log    0 0 320 140  : Popo's ASTEROID. Seat top centre = (160, 34) (flat seat x 116..204), bottom y ≈ 130, flag x ≈ 262.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const W = 1200;
const OL = '#2E2A44';   // deep plum-navy outline (never pure black)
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
function svg(w, h, body, defs = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
}
function wrap(x, half, fn) { let o = fn(x); if (x + half > W) o += fn(x - W); if (x - half < 0) o += fn(x + W); return o; }
function bandD(yf, bottom, step = 6) { const pts = [[0, bottom]]; for (let x = 0; x <= W; x += step) pts.push([x, yf(x)]); pts.push([W, bottom]); return poly(pts); }
const edgeLine = (yf, dy = 0) => line(Array.from({ length: 201 }, (_, i) => [i * 6, yf(i * 6) + dy]));
const lg = (id, x1, y1, x2, y2, stops) => `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">` + stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a !== 1 ? ` stop-opacity="${a}"` : ''}/>`).join('') + '</linearGradient>';
const rg = (id, stops, extra = '') => `<radialGradient id="${id}"${extra}>` + stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a !== 1 ? ` stop-opacity="${a}"` : ''}/>`).join('') + '</radialGradient>';
function mix(a, b, t) { const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); const x = p(a), y = p(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase(); }
// Tapered blade along a drooping curve (palm fronds, sprouts).
function blade(x0, y0, ang, len, droop, wid, n = 16, curl = 0) {
  const pt = t => { const a = ang + curl * t * t; return [x0 + Math.cos(a) * len * t, y0 + Math.sin(a) * len * t + droop * t * t]; };
  const L = [], R = [], spine = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = pt(t), q = pt(Math.min(1, t + 0.01)), p0 = pt(Math.max(0, t - 0.01));
    const dx = q[0] - p0[0], dy = q[1] - p0[1], dl = Math.hypot(dx, dy) || 1, nx = -dy / dl, ny = dx / dl;
    const w = wid * Math.pow(Math.sin(Math.PI * Math.min(t * 1.05, 1)), 0.6);
    L.push([p[0] + nx * w, p[1] + ny * w]); R.push([p[0] - nx * w, p[1] - ny * w]); spine.push(p);
  }
  return { d: poly(L.concat(R.reverse())), spine };
}
// a crater dimple: dark inner oval, a lighter lower lip and a soft rim highlight on the upper edge
function crater(x, y, rx, C, a = 1) {
  const ry = rx * 0.34;
  return ell(x, y, rx, ry, C.surfLt, ` opacity="${f(0.9 * a)}"`)
    + ell(x, y + ry * 0.12, rx * 0.84, ry * 0.74, C.surfDk, ` opacity="${f(a)}"`)
    + ell(x + rx * 0.08, y + ry * 0.3, rx * 0.62, ry * 0.42, C.surfSh, ` opacity="${f(a)}"`);
}

// ---------------- palettes ----------------
const MOODS = ['spring', 'summer', 'autumn', 'winter'];
// "space haze": with distance things sink into the (season-tinted) indigo sky
const HAZE = { spring: '#4A4479', summer: '#3E4C80', autumn: '#4E4272', winter: '#424C7C' };
const RIM = { spring: '#FFF3F7', summer: '#FFF8DC', autumn: '#FFE9CF', winter: '#FFFFFF' };
// far scenery fades toward a lighter dusty lilac (not the dark sky) so distant hills read pastel, not stone-grey
const FAR_HAZE = { spring: '#9A8EBE', summer: '#8E9AC4', autumn: '#A08CAC', winter: '#97A2C8' };
const HAZE_AMT = { sky: 0.42, far0: 0.44, far1: 0.34, far2: 0.26, mid0: 0.24, mid1: 0.12, mid2: 0.06, ground: 0 };
const COMMON = {
  ringPl: '#C9B6E4', ringPlSh: '#A994CF', ringPlBand: '#B8A2DA', ringPlLt: '#E6DAF6', ring: '#F1DDB8', ringSh: '#D6BE98',
  moon: '#DCD8EA', moonSh: '#BDB7D3', moonLt: '#F2EFF8',
  dome: '#D7D3E6', domeSh: '#B4AECB', domeLt: '#EEEBF6', glass: '#BFE6EE', glassSh: '#94CCD8', door: '#7FD1C7', doorSh: '#5FB4AA',
  window: '#FFE7A8', bulb: '#FFF1C4', metal: '#9AA3BC',
};
const SEASON = {
  spring: { surf: '#C9E7B8', surfSh: '#ACD49C', surfDk: '#94C388', surfLt: '#E2F3D6', deep: '#86B47E',
    hill: '#B6DCA6', hillSh: '#9CC98E',
    plant: '#F6C9D9', plantSh: '#E6A6BF', plantLt: '#FFE8F0', trunk: '#A98C9E', trunkSh: '#8E7286',
    bulb: '#F8D7E4', stem: '#8FC28A', crys: '#C4B4EC', crysSh: '#A08ED8', crysLt: '#EDE6FC',
    rock: '#B9B5CF', rockSh: '#9C97B6', rockLt: '#D6D3E6', dot: '#FFFFFF', dot2: '#F6C9D9', sprout: '#9CCB8C', sproutLt: '#BEE0AE' },
  summer: { surf: '#F3DFA2', surfSh: '#E2C686', surfDk: '#D1B072', surfLt: '#FAEDC6', deep: '#C49F6A',
    hill: '#EDD394', hillSh: '#DBBD7E',
    plant: '#8FCB8C', plantSh: '#6FB27A', plantLt: '#B8E0A8', trunk: '#C9A070', trunkSh: '#A9845A',
    bulb: '#F7E3A6', stem: '#8CC283', crys: '#9ED8E2', crysSh: '#76BCCB', crysLt: '#DDF5F8',
    rock: '#D8BD94', rockSh: '#BEA17A', rockLt: '#EAD6B4', dot: '#FFF4CF', dot2: '#F4C9A8', sprout: '#9BCB82', sproutLt: '#C0E09E' },
  autumn: { surf: '#E8B47A', surfSh: '#D49C66', surfDk: '#C08758', surfLt: '#F2CB9E', deep: '#A97650',
    hill: '#DFA874', hillSh: '#CB9262',
    plant: '#F0A55E', plantSh: '#D88948', plantLt: '#F8C690', trunk: '#9C7260', trunkSh: '#7F5A4C',
    bulb: '#F6CF8E', stem: '#B79A62', crys: '#F0C9B4', crysSh: '#D9A794', crysLt: '#FBE8DE',
    rock: '#C79C84', rockSh: '#AC8270', rockLt: '#DDBBA6', dot: '#F8C690', dot2: '#E9915A', sprout: '#C9A462', sproutLt: '#E2C27E' },
  winter: { surf: '#E6EEF6', surfSh: '#CAD8E7', surfDk: '#B4C6DA', surfLt: '#FFFFFF', deep: '#9EB2CB',
    hill: '#DCE6F1', hillSh: '#C2D2E3',
    plant: '#E4EEF7', plantSh: '#BFD3E6', plantLt: '#FFFFFF', trunk: '#8F8AA6', trunkSh: '#76718F',
    bulb: '#DDF0FA', stem: '#9DB2C6', crys: '#B8CDE0', crysSh: '#90AECB', crysLt: '#EEF5FB',
    rock: '#B8CDE0', rockSh: '#98B2CC', rockLt: '#DCE8F2', dot: '#FFFFFF', dot2: '#CFE3F4', sprout: '#A8BCCB', sproutLt: '#D6E4EE' },
};
function pal(layer, m) {
  const base = Object.assign({}, COMMON, SEASON[m]);
  const hz = layer.startsWith('far') ? FAR_HAZE[m] : HAZE[m];
  const o = {}; for (const [k, v] of Object.entries(base)) o[k] = mix(v, hz, HAZE_AMT[layer]);
  o.rim = mix(RIM[m], HAZE[m], HAZE_AMT[layer] * 0.35); o.haze = HAZE[m];
  return o;
}

// ---------------- season plants / props (shared by far + mid; one layout, season style) ----------------
// spring: blossom lollipop tree (clustered pink crown + tiny white flowers)
// summer: tiny palm-like plant (ringed curvy trunk + fat rounded fronds + two round fruits)
// autumn: round orange tree (big round crown)                winter: snowy round tree (white-blue crown, icy shade)
function plant(x, base, s, C, m, detail, r0) {
  let t = '';
  const sh = detail ? ell(x + 4 * s, base + 1, 34 * s, 6 * s, C.surfDk, ' opacity="0.55"') : '';
  t += sh;
  if (m === 'summer') {
    const top = [x + 16 * s, base - 108 * s];
    const trunk = `M${f(x - 8 * s)} ${f(base)}Q${f(x - 4 * s)} ${f(base - 60 * s)} ${f(top[0] - 5 * s)} ${f(top[1])}L${f(top[0] + 5 * s)} ${f(top[1] + 2 * s)}Q${f(x + 8 * s)} ${f(base - 56 * s)} ${f(x + 9 * s)} ${f(base)}Z`;
    t += P(trunk, C.trunk);
    if (detail) for (let i = 1; i < 8; i++) { const u = i / 8, yy = base - 108 * s * u, xx = x + (top[0] - x) * u * u; t += strokeP(`M${f(xx - 7 * s)} ${f(yy + 2 * s)}Q${f(xx)} ${f(yy - 2 * s)} ${f(xx + 7 * s)} ${f(yy + 2 * s)}`, C.trunkSh, 2.2 * s); }
    const fr = [[-2.95, 62, 34], [-2.4, 58, 22], [-1.85, 46, 14], [-1.25, 50, 16], [-0.7, 60, 24], [-0.15, 62, 36]];
    fr.forEach(([a, len, dr], i) => { const b = blade(top[0], top[1], a, len * s, dr * s, 12 * s, detail ? 18 : 10); t += P(b.d, i % 2 ? C.plantSh : C.plant); if (detail) t += strokeP(line(b.spine.slice(1, 14)), C.plantLt, 2 * s, ' opacity="0.8"'); });
    t += circ(top[0] - 6 * s, top[1] + 8 * s, 7 * s, C.bulb) + circ(top[0] + 6 * s, top[1] + 9 * s, 6.5 * s, mix(C.bulb, C.trunk, 0.25));
    return t;
  }
  // lollipop-style trees (spring / autumn / winter)
  const th = 64 * s, cy = base - th - 34 * s;
  t += P(`M${f(x - 7 * s)} ${f(base)}Q${f(x - 3 * s)} ${f(base - th * 0.6)} ${f(x - 4 * s)} ${f(base - th)}L${f(x + 4 * s)} ${f(base - th)}Q${f(x + 4 * s)} ${f(base - th * 0.6)} ${f(x + 8 * s)} ${f(base)}Z`, C.trunk);
  t += P(`M${f(x + 1 * s)} ${f(base)}Q${f(x + 2 * s)} ${f(base - th * 0.6)} ${f(x + 1 * s)} ${f(base - th)}L${f(x + 4 * s)} ${f(base - th)}Q${f(x + 4 * s)} ${f(base - th * 0.6)} ${f(x + 8 * s)} ${f(base)}Z`, C.trunkSh);
  if (detail) t += strokeP(`M${f(x)} ${f(base - th * 0.55)}q${f(-12 * s)} ${f(-8 * s)} ${f(-16 * s)} ${f(-22 * s)}`, C.trunk, 5 * s);
  const blobs = m === 'autumn'
    ? [[0, 0, 44]]
    : [[-24, 6, 26], [24, 6, 26], [-12, -18, 28], [14, -20, 27], [0, 4, 32]];
  const Rr = m === 'autumn' ? 1 : 1;
  for (const [dx, dy, r] of blobs) t += circ(x + dx * s + 3 * s, cy + dy * s + 4 * s, r * s * Rr, C.plantSh);
  for (const [dx, dy, r] of blobs) t += circ(x + dx * s, cy + dy * s, r * s * Rr, C.plant);
  // soft top light
  t += ell(x - 12 * s, cy - 22 * s, 16 * s, 8 * s, C.plantLt, ` opacity="0.9" transform="rotate(-20 ${f(x - 12 * s)} ${f(cy - 22 * s)})"`);
  if (m === 'autumn' && detail) t += P(`M${f(x + 18 * s)} ${f(cy + 34 * s)}A${f(44 * s)} ${f(44 * s)} 0 0 0 ${f(x + 42 * s)} ${f(cy - 10 * s)}A${f(50 * s)} ${f(50 * s)} 0 0 1 ${f(x + 18 * s)} ${f(cy + 34 * s)}Z`, C.plantSh);
  if (detail) {
    if (m === 'spring') for (let i = 0; i < 9; i++) { const a = r0() * 6.28, rr = r0() * 34 * s, xx = x + Math.cos(a) * rr, yy = cy - 4 * s + Math.sin(a) * rr * 0.8; for (let k = 0; k < 5; k++) { const b = k * 1.2566; t += circ(xx + Math.cos(b) * 2.6 * s, yy + Math.sin(b) * 2.6 * s, 2.2 * s, '#FFFFFF', ' opacity="0.92"'); } t += circ(xx, yy, 1.4 * s, '#F2C76E'); }
    if (m === 'autumn') for (let i = 0; i < 6; i++) { const a = r0() * 6.28, rr = 10 * s + r0() * 26 * s; t += ell(x + Math.cos(a) * rr, cy + Math.sin(a) * rr, 5 * s, 3 * s, i % 2 ? C.plantLt : C.dot2, ` transform="rotate(${f(r0() * 180)} ${f(x + Math.cos(a) * rr)} ${f(cy + Math.sin(a) * rr)})"`); }
    if (m === 'winter') { t += P(`M${f(x - 46 * s)} ${f(cy - 2 * s)}C${f(x - 40 * s)} ${f(cy - 50 * s)} ${f(x + 40 * s)} ${f(cy - 54 * s)} ${f(x + 48 * s)} ${f(cy - 4 * s)}Q${f(x + 34 * s)} ${f(cy - 12 * s)} ${f(x + 24 * s)} ${f(cy - 6 * s)}Q${f(x + 10 * s)} ${f(cy - 18 * s)} ${f(x - 6 * s)} ${f(cy - 10 * s)}Q${f(x - 24 * s)} ${f(cy - 18 * s)} ${f(x - 46 * s)} ${f(cy - 2 * s)}Z`, '#FFFFFF', ' opacity="0.95"'); for (let i = 0; i < 5; i++) t += circ(x - 30 * s + i * 15 * s, cy + 18 * s + (i % 2) * 8 * s, 2 * s, '#FFFFFF', ' opacity="0.8"'); }
  }
  return t;
}
// a little round "bulb sprout": curved stem with a glowing round bud (every planet; colour per season)
function bulbSprout(x, base, s, C, lean = 0.2) {
  const tx = x + lean * 30 * s, ty = base - 46 * s;
  let t = strokeP(`M${f(x)} ${f(base)}Q${f(x - 4 * s)} ${f(base - 26 * s)} ${f(tx)} ${f(ty)}`, C.stem, 4 * s);
  t += P(blade(x, base - 12 * s, -2.6, 16 * s, 3 * s, 4.5 * s, 10).d, C.stem) + P(blade(x, base - 16 * s, -0.5, 14 * s, 3 * s, 4 * s, 10).d, C.stem);
  t += circ(tx, ty - 7 * s, 13 * s, C.bulb, ' opacity="0.35"') + circ(tx, ty - 7 * s, 8.5 * s, C.bulb) + circ(tx - 2.6 * s, ty - 9.6 * s, 3 * s, '#FFFFFF', ' opacity="0.85"');
  return t;
}
// a cluster of pointed crystals (hexagonal prisms, a light facet + a white glint)
function crystals(x, base, s, C) {
  let t = ell(x, base + 1, 36 * s, 6 * s, C.surfDk, ' opacity="0.5"');
  const cs = [[-20, 46, -0.42, 11], [18, 40, 0.38, 10], [-6, 72, -0.08, 14], [6, 54, 0.16, 11], [-30, 26, -0.7, 8], [28, 24, 0.75, 7]];
  for (const [dx, h, a, w] of cs) {
    const bx = x + dx * s, ww = w * s, hh = h * s, tipx = bx + Math.sin(a) * hh, tipy = base - Math.cos(a) * hh;
    const sx = Math.cos(a) * ww, sy = Math.sin(a) * ww, nx = -Math.sin(a) * hh * 0.18, ny = Math.cos(a) * hh * 0.18;
    const L = [bx - sx, base - sy], R = [bx + sx, base + sy], Lt = [tipx - sx + nx, tipy - sy + ny], Rt = [tipx + sx + nx, tipy + sy + ny];
    t += P(poly([L, Lt, [tipx, tipy], Rt, R]), C.crysSh);
    t += P(poly([L, Lt, [tipx, tipy], [(L[0] + R[0]) / 2 + nx * 0.2, base]]), C.crys);
    t += P(poly([[Lt[0] * 0.6 + tipx * 0.4, Lt[1] * 0.6 + tipy * 0.4], [tipx, tipy], [(Lt[0] + tipx) / 2 + sx * 0.5, (Lt[1] + tipy) / 2 + 10 * s]]), C.crysLt, ' opacity="0.9"');
  }
  t += `<path d="M${f(x - 4 * s)} ${f(base - 60 * s)}l2 -6l2 6l6 2l-6 2l-2 6l-2 -6l-6 -2z" fill="#FFFFFF" opacity="0.9"/>`;
  return t;
}
function rockShape(x, base, w, h, C, m) {
  const d = `M${f(x - w / 2)} ${f(base)}C${f(x - w / 2 - 4)} ${f(base - h * 0.75)} ${f(x - w * 0.22)} ${f(base - h)} ${f(x + w * 0.05)} ${f(base - h)}C${f(x + w * 0.42)} ${f(base - h)} ${f(x + w / 2 + 4)} ${f(base - h * 0.55)} ${f(x + w / 2)} ${f(base)}Z`;
  let t = ell(x + 4, base + 1, w * 0.6, 5, C.surfDk, ' opacity="0.5"') + P(d, C.rock);
  t += P(`M${f(x + w * 0.12)} ${f(base)}C${f(x + w * 0.3)} ${f(base - h * 0.4)} ${f(x + w * 0.38)} ${f(base - h * 0.75)} ${f(x + w * 0.3)} ${f(base - h * 0.92)}C${f(x + w * 0.46)} ${f(base - h * 0.8)} ${f(x + w / 2 + 3)} ${f(base - h * 0.5)} ${f(x + w / 2)} ${f(base)}Z`, C.rockSh);
  t += ell(x - w * 0.12, base - h * 0.74, w * 0.18, h * 0.1, C.rockLt, ` transform="rotate(-12 ${f(x - w * 0.12)} ${f(base - h * 0.74)})"`);
  t += circ(x - w * 0.18, base - h * 0.36, w * 0.07, C.rockSh, ' opacity="0.8"') + circ(x + w * 0.02, base - h * 0.5, w * 0.045, C.rockSh, ' opacity="0.7"');
  if (m === 'winter') t += P(`M${f(x - w * 0.42)} ${f(base - h * 0.62)}C${f(x - w * 0.3)} ${f(base - h * 1.06)} ${f(x + w * 0.35)} ${f(base - h * 1.1)} ${f(x + w * 0.44)} ${f(base - h * 0.5)}Q${f(x + w * 0.2)} ${f(base - h * 0.66)} ${f(x)} ${f(base - h * 0.6)}Q${f(x - w * 0.22)} ${f(base - h * 0.7)} ${f(x - w * 0.42)} ${f(base - h * 0.62)}Z`, '#FFFFFF', ' opacity="0.95"');
  return t;
}
// the tiny dome house: a round base ring, a glass dome with frame ribs, a lit round window, a mint door and an antenna
function domeHouse(x, base, s, C, m) {
  const R = 62 * s, bh = 22 * s, by = base - bh;
  let t = ell(x + 6 * s, base + 2, R * 1.3, 8 * s, C.surfDk, ' opacity="0.55"');
  // antenna (behind the dome)
  t += strokeP(`M${f(x + 30 * s)} ${f(by - R * 0.78)}L${f(x + 44 * s)} ${f(by - R - 34 * s)}`, C.metal, 4 * s);
  t += circ(x + 44 * s, by - R - 38 * s, 12 * s, C.bulb, ' opacity="0.35"') + circ(x + 44 * s, by - R - 38 * s, 6 * s, C.bulb);
  // glass dome
  t += P(`M${f(x - R)} ${f(by)}A${f(R)} ${f(R)} 0 0 1 ${f(x + R)} ${f(by)}Z`, C.glass);
  t += P(`M${f(x + R * 0.15)} ${f(by)}A${f(R)} ${f(R)} 0 0 0 ${f(x + R)} ${f(by)}A${f(R)} ${f(R)} 0 0 1 ${f(x + R * 0.15)} ${f(by)}Z`, C.glassSh, ' opacity="0.5"');
  t += P(`M${f(x + R * 0.1)} ${f(by)}A${f(R * 0.9)} ${f(R)} 0 0 0 ${f(x + R)} ${f(by)}Z`, C.glassSh, ' opacity="0.55"');
  // inside: a warm lamp glow + a little round bed
  t += ell(x - R * 0.2, by - R * 0.3, R * 0.34, R * 0.3, C.window, ' opacity="0.55"');
  // frame ribs
  t += strokeP(`M${f(x - R)} ${f(by)}A${f(R)} ${f(R)} 0 0 1 ${f(x + R)} ${f(by)}`, C.dome, 5 * s);
  t += strokeP(`M${f(x)} ${f(by - R)}Q${f(x - R * 0.45)} ${f(by - R * 0.5)} ${f(x - R * 0.42)} ${f(by)}`, C.dome, 3.2 * s, ' opacity="0.85"');
  t += strokeP(`M${f(x)} ${f(by - R)}Q${f(x + R * 0.45)} ${f(by - R * 0.5)} ${f(x + R * 0.42)} ${f(by)}`, C.dome, 3.2 * s, ' opacity="0.85"');
  t += strokeP(`M${f(x - R * 0.86)} ${f(by - R * 0.5)}Q${f(x)} ${f(by - R * 0.62)} ${f(x + R * 0.86)} ${f(by - R * 0.5)}`, C.dome, 3.2 * s, ' opacity="0.85"');
  t += strokeP(`M${f(x - R * 0.7)} ${f(by - R * 0.42)}Q${f(x - R * 0.6)} ${f(by - R * 0.82)} ${f(x - R * 0.26)} ${f(by - R * 0.92)}`, '#FFFFFF', 4.5 * s, ' opacity="0.75"');
  if (m === 'winter') t += P(`M${f(x - R * 0.62)} ${f(by - R * 0.78)}A${f(R)} ${f(R)} 0 0 1 ${f(x + R * 0.62)} ${f(by - R * 0.78)}Q${f(x + R * 0.4)} ${f(by - R * 0.7)} ${f(x + R * 0.2)} ${f(by - R * 0.8)}Q${f(x)} ${f(by - R * 0.7)} ${f(x - R * 0.24)} ${f(by - R * 0.8)}Q${f(x - R * 0.44)} ${f(by - R * 0.7)} ${f(x - R * 0.62)} ${f(by - R * 0.78)}Z`, '#FFFFFF');
  // the base ring
  t += rect(x - R - 8 * s, by - 2 * s, 2 * R + 16 * s, bh + 2 * s, C.dome, 10 * s);
  t += rect(x - R - 8 * s, by + bh * 0.5, 2 * R + 16 * s, bh * 0.5, C.domeSh, 8 * s);
  t += rect(x - R - 4 * s, by + 1 * s, 2 * R + 8 * s, 4 * s, C.domeLt, 2 * s);
  for (let i = 0; i < 5; i++) t += circ(x - R * 0.8 + i * R * 0.4, by + bh * 0.45, 2.4 * s, C.domeSh);
  // round window + door
  t += circ(x + R * 0.5, by - R * 0.32, 11 * s, C.dome) + circ(x + R * 0.5, by - R * 0.32, 7.5 * s, C.window) + circ(x + R * 0.47, by - R * 0.36, 2.6 * s, '#FFFFFF', ' opacity="0.8"');
  t += P(`M${f(x - 30 * s)} ${f(base)}V${f(by - 14 * s)}A${f(14 * s)} ${f(14 * s)} 0 0 1 ${f(x - 2 * s)} ${f(by - 14 * s)}V${f(base)}Z`, C.doorSh);
  t += P(`M${f(x - 27 * s)} ${f(base)}V${f(by - 13 * s)}A${f(11 * s)} ${f(11 * s)} 0 0 1 ${f(x - 5 * s)} ${f(by - 13 * s)}V${f(base)}Z`, C.door);
  t += circ(x - 9 * s, by - 2 * s, 2 * s, C.domeLt);
  return t;
}

// ---------------- FAR: ringed planet + small moon low in the sky, domed hills with craters (0 0 1200 420) ----------------
const RP = { x: 300, y: 222, r: 92 };    // ringed planet (does not cross the tile edge → plain ids are fine)
const MN = { x: 905, y: 176, r: 26 };    // a small cratered moon
const FAR_DOMES = [{ x: 90, w: 190, h: 70 }, { x: 560, w: 240, h: 86 }, { x: 760, w: 150, h: 54 }, { x: 1060, w: 220, h: 78 }];
const FAR_PLANTS = [{ x: 210, s: 0.36 }, { x: 470, s: 0.3 }, { x: 680, s: 0.34 }, { x: 960, s: 0.3 }, { x: 1150, s: 0.36 }];
function ringedPlanet(C) {
  const { x, y, r } = RP, rx = 168, ry = 30, rot = -11;
  let t = '';
  t += `<g transform="rotate(${rot} ${x} ${y})">` + strokeP(`M${x - rx} ${y}A${rx} ${ry} 0 0 1 ${x + rx} ${y}`, C.ringSh, 13) + '</g>';
  t += `<clipPath id="rpc"><circle cx="${x}" cy="${y}" r="${r}"/></clipPath>`;
  t += circ(x, y, r, C.ringPl);
  t += `<g clip-path="url(#rpc)">`
    + ell(x, y - 40, r * 1.3, 10, C.ringPlBand, ` transform="rotate(${rot} ${x} ${y})"`)
    + ell(x, y + 6, r * 1.3, 16, C.ringPlBand, ` transform="rotate(${rot} ${x} ${y})"`)
    + ell(x, y + 52, r * 1.3, 9, C.ringPlBand, ` transform="rotate(${rot} ${x} ${y})"`)
    + circ(x + 34, y + 26, r, C.ringPlSh, ' opacity="0.55"')
    + ell(x - 40, y - 46, 26, 13, C.ringPlLt, ' opacity="0.8" transform="rotate(-30 260 176)"')
    + '</g>';
  t += `<g transform="rotate(${rot} ${x} ${y})">` + strokeP(`M${x - rx} ${y}A${rx} ${ry} 0 0 0 ${x + rx} ${y}`, C.ring, 13) + strokeP(`M${x - rx + 30} ${y + 14}A${rx - 6} ${ry - 4} 0 0 0 ${x + rx - 40} ${y + 12}`, mix(C.ring, C.rim, 0.5), 3, ' opacity="0.7"') + '</g>';
  return t;
}
function smallMoon(C) {
  const { x, y, r } = MN;
  return circ(x, y, r + 10, C.moonLt, ' opacity="0.12"') + circ(x, y, r, C.moon) + P(`M${x + r * 0.2} ${y - r * 0.98}A${r} ${r} 0 0 1 ${x + r * 0.2} ${y + r * 0.98}A${r * 0.8} ${r} 0 0 0 ${x + r * 0.2} ${y - r * 0.98}Z`, C.moonSh)
    + circ(x - 8, y - 6, 6, C.moonSh) + circ(x + 6, y + 10, 4, C.moonSh) + circ(x - 10, y + 12, 3, C.moonSh) + ell(x - 10, y - 14, 6, 3, C.moonLt, ' opacity="0.9"');
}
function domeHill(D, base, C, m) {   // a soft rounded mesa / dome with one or two crater dimples on its face
  const { x, w, h } = D;
  let t = P(`M${f(x - w / 2)} ${f(base)}C${f(x - w * 0.46)} ${f(base - h)} ${f(x - w * 0.2)} ${f(base - h * 1.04)} ${f(x)} ${f(base - h * 1.04)}C${f(x + w * 0.2)} ${f(base - h * 1.04)} ${f(x + w * 0.46)} ${f(base - h)} ${f(x + w / 2)} ${f(base)}Z`, C.hill);
  t += P(`M${f(x + w * 0.08)} ${f(base)}C${f(x + w * 0.2)} ${f(base - h * 0.6)} ${f(x + w * 0.22)} ${f(base - h * 0.9)} ${f(x + w * 0.16)} ${f(base - h)}C${f(x + w * 0.38)} ${f(base - h * 0.9)} ${f(x + w * 0.47)} ${f(base - h * 0.6)} ${f(x + w / 2)} ${f(base)}Z`, C.hillSh);
  t += strokeP(`M${f(x - w * 0.38)} ${f(base - h * 0.62)}C${f(x - w * 0.3)} ${f(base - h * 0.92)} ${f(x - w * 0.14)} ${f(base - h * 1.0)} ${f(x + w * 0.02)} ${f(base - h * 1.0)}`, C.rim, 3, ' opacity="0.45"');
  t += crater(x - w * 0.12, base - h * 0.45, w * 0.12, C, 0.8);
  if (w > 180) t += crater(x + w * 0.2, base - h * 0.22, w * 0.07, C, 0.7);
  if (m === 'winter') t += P(`M${f(x - w * 0.3)} ${f(base - h * 0.8)}C${f(x - w * 0.18)} ${f(base - h * 1.08)} ${f(x + w * 0.18)} ${f(base - h * 1.08)} ${f(x + w * 0.3)} ${f(base - h * 0.8)}Q${f(x + w * 0.15)} ${f(base - h * 0.86)} ${f(x)} ${f(base - h * 0.78)}Q${f(x - w * 0.15)} ${f(base - h * 0.88)} ${f(x - w * 0.3)} ${f(base - h * 0.8)}Z`, C.surfLt, ' opacity="0.9"');
  return t;
}
function far(m) {
  const Cs = pal('sky', m), C0 = pal('far0', m), C1 = pal('far1', m), C2 = pal('far2', m);
  let o = '', defs = '';
  // 1. the ringed planet and a small moon, low in the sky (they set behind the hills)
  o += ringedPlanet(Cs) + smallMoon(Cs);
  // 2. a soft distant ridge + domed hills
  const h0 = wave([[10, 2, 0.4], [6, 3, 2.1], [4, 7, 1.1]]);
  o += P(bandD(x => 276 + h0(x), 420), C0.hillSh);
  for (const D of FAR_DOMES) o += wrap(D.x, D.w / 2 + 4, X => domeHill(Object.assign({}, D, { x: X }), 300, C0, m));
  // 3. tiny season plant silhouettes on the next band
  const r = rng(11);
  for (const T of FAR_PLANTS) o += wrap(T.x, 60 * T.s, X => plant(X, 300, T.s, C1, m, false, r));
  // 4. the near plain (opaque from y 300): gentle rolling, rim light, small craters
  const h1 = wave([[5, 2, 0.7], [3, 5, 2.4], [1.5, 9, 1.0]]);
  o += P(bandD(x => 292 + h1(x), 420), C1.surf);
  o += strokeP(edgeLine(x => 292 + h1(x), 2), C1.rim, 3, ' opacity="0.45"');
  for (const [x, y, rr] of [[140, 322, 26], [430, 318, 18], [700, 326, 30], [1000, 320, 20]]) o += wrap(x, rr + 2, X => crater(X, y, rr, C1, 0.85));
  // 5. a faint indigo haze band at the foot of the hills (depth)
  defs += lg('mist', 0, 0, 0, 1, [[0, HAZE[m], 0], [0.55, HAZE[m], 0.28], [1, HAZE[m], 0.1]]);
  o += rect(0, 250, W, 90, 'url(#mist)');
  // 6. front band (y ≈ 352), a step closer
  const h2 = wave([[6, 2, 2.0], [4, 5, 0.3], [2, 11, 1.4]]);
  o += P(bandD(x => 352 + h2(x), 420), C2.surfSh);
  o += strokeP(edgeLine(x => 352 + h2(x), 2), C2.rim, 3, ' opacity="0.4"');
  return svg(W, 420, o, defs);
}

// ---------------- MID: plants, bulb sprouts, crystals, rocks, a dome house, craters (0 0 1200 360) ----------------
const MID_PLANTS = [{ x: 110, s: 1.05 }, { x: 330, s: 0.8 }, { x: 600, s: 1.15 }, { x: 1010, s: 0.9 }];
const MID_SPROUTS = [{ x: 205, s: 1, l: 0.3 }, { x: 236, s: 0.75, l: -0.2 }, { x: 700, s: 0.9, l: -0.25 }, { x: 1110, s: 1, l: 0.2 }, { x: 470, s: 0.8, l: 0.25 }];
const MID_CRYS = [{ x: 420, s: 1 }, { x: 1160, s: 0.85 }, { x: 735, s: 0.6 }];
const MID_ROCKS = [{ x: 268, w: 60, h: 34 }, { x: 548, w: 48, h: 28 }, { x: 955, w: 70, h: 40 }];
const DOME = { x: 840, s: 1 };
const MID_OPAQUE = 232;
function mid(m) {
  const C0 = pal('mid0', m), C1 = pal('mid1', m), C2 = pal('mid2', m);
  let o = '';
  // back plain (opaque from y 232)
  const hb = wave([[6, 2, 1.1], [4, 3, 0.2], [2, 7, 2.6]]), back = x => 218 + hb(x);
  o += P(bandD(back, 360), C0.surfSh);
  o += strokeP(edgeLine(back, 2), C0.rim, 3, ' opacity="0.4"');
  const r = rng(5);
  // objects standing on the back plain (base y ≈ 236)
  o += domeHouse(DOME.x, 240, DOME.s * 0.9, C1, m);
  for (const T of MID_PLANTS) o += wrap(T.x, 70 * T.s, X => plant(X, 250, T.s, C1, m, true, r));
  for (const Cc of MID_CRYS) o += wrap(Cc.x, 40 * Cc.s, X => crystals(X, 254, Cc.s, C1));
  for (const S of MID_SPROUTS) o += wrap(S.x, 40 * S.s, X => bulbSprout(X, 256, S.s, C1, S.l));
  // the front plain with craters + rocks
  const hf = wave([[5, 2, 2.4], [3, 4, 0.9], [2, 9, 0.2]]), front = x => 262 + hf(x);
  o += P(bandD(front, 360), C2.surf);
  o += strokeP(edgeLine(front, 2), C2.rim, 3, ' opacity="0.55"');
  for (const R of MID_ROCKS) o += wrap(R.x, R.w / 2 + 6, X => rockShape(X, front(R.x) + 18, R.w, R.h, C2, m));
  for (const [x, y, rr] of [[160, 312, 34], [410, 300, 22], [660, 318, 40], [880, 300, 20], [1080, 316, 30]]) o += wrap(x, rr + 2, X => crater(X, y, rr, C2));
  // a soft lower shade so the mid layer sits behind the ground
  const rd = rng(23);
  for (let i = 0; i < 18; i++) { const x = 30 + i * 66 + rd() * 20, y = front(x) + 12 + rd() * 50; o += wrap(x, 4, X => circ(X, y, 2 + rd() * 1.5, C2.surfDk, ' opacity="0.7"')); }
  return svg(W, 360, o);
}

// ---------------- GROUND: the planet surface (0 0 1200 260) ----------------
const PEBBLES = [[180, 112, 9], [196, 118, 5], [520, 150, 11], [840, 108, 8], [950, 168, 10], [1150, 126, 7], [380, 196, 9], [70, 170, 7], [700, 214, 8]];
const G_CRATERS = [[300, 92, 34], [640, 128, 46], [1010, 96, 30], [120, 210, 40], [880, 214, 34], [470, 230, 26]];
const SPROUTS = [40, 150, 262, 420, 560, 760, 900, 1080, 1160];
function ground(m) {
  const C = pal('ground', m), winter = m === 'winter';
  let o = '', defs = '';
  const top = wave([[2.4, 1, 0.3], [1.2, 4, 2.0], [0.8, 9, 1.1]]), te = x => 40 + top(x);
  defs += lg('soil', 0, 0, 0, 1, [[0, C.surf], [0.45, C.surfSh], [1, C.deep]]);
  o += P(bandD(te, 260), 'url(#soil)');
  // a lighter "rim" band along the edge (planet curvature catching starlight)
  const edge = (dy0, depth) => `M0 ${f(te(0) + dy0)}` + Array.from({ length: 201 }, (_, i) => `L${f(i * 6)} ${f(te(i * 6) + dy0)}`).join('') + Array.from({ length: 201 }, (_, i) => { const x = W - i * 6; return `L${f(x)} ${f(te(x) + depth + 3 * Math.sin(2 * Math.PI * 6 * x / W))}`; }).join('') + 'Z';
  o += P(edge(0, 22), C.surf);
  o += P(edge(0, 9), C.surfLt, ' opacity="0.7"');
  o += strokeP(edgeLine(te, 1.5), C.rim, 3, ' opacity="0.9"');
  // soft strata (period divides W)
  for (let x = 0; x < W; x += 150) o += rect(x + 20, 150 + (x % 300 ? 0 : 18), 70, 4, C.surfSh, 2, ' opacity="0.7"') + rect(x + 95, 190 + (x % 300 ? 12 : 0), 46, 4, C.deep, 2, ' opacity="0.45"');
  // craters + pebbles
  for (const [x, y, rr] of G_CRATERS) o += wrap(x, rr + 2, X => crater(X, y, rr, C));
  for (const [x, y, rr] of PEBBLES) o += wrap(x, rr + 2, X => ell(X + 1, y + 2, rr, rr * 0.62, C.deep, ' opacity="0.5"') + ell(X, y, rr, rr * 0.64, C.rock) + ell(X - rr * 0.3, y - rr * 0.25, rr * 0.4, rr * 0.22, C.rockLt));
  if (winter) { // soft snow lumps on the edge + tiny icy crystals
    const r = rng(9);
    for (let x = 30; x < W; x += 90) { const xx = x + r() * 30, rr = 14 + r() * 10; o += wrap(xx, rr, X => ell(X + 3, te(xx) + 4, rr, rr * 0.5, C.surfSh) + ell(X, te(xx) + 1, rr, rr * 0.48, '#FFFFFF')); }
  }
  // little sprouts on the edge (two leaves + a tiny round bud); winter: icy crystal spikes instead
  const r = rng(3);
  for (const x of SPROUTS) {
    const s = 0.8 + r() * 0.4, y = te(x) + 4;
    if (winter) o += wrap(x, 20, X => crystals(X, y + 2, 0.32 * s, C));
    else o += wrap(x, 20, X => P(blade(X, y, -2.3, 18 * s, 2, 5 * s, 10).d, C.sprout) + P(blade(X + 1, y, -0.8, 16 * s, 2, 4.6 * s, 10).d, C.sproutLt) + strokeP(`M${f(X)} ${f(y)}Q${f(X - 1)} ${f(y - 10 * s)} ${f(X + 2 * s)} ${f(y - 18 * s)}`, C.sprout, 2.4 * s) + circ(X + 2 * s, y - 21 * s, 4 * s, C.bulb) + circ(X + 1 * s, y - 22.4 * s, 1.4 * s, '#FFFFFF'));
  }
  // season details on the surface
  const rd = rng(17);
  if (m === 'spring') for (let i = 0; i < 16; i++) { const x = 30 + i * 74 + rd() * 30, y = te(x) + 10 + rd() * 10, c = i % 3 ? '#FFFFFF' : '#F6C9D9'; o += wrap(x, 8, X => { let s = ''; for (let k = 0; k < 5; k++) { const a = k * 1.2566 - 1.57; s += circ(X + Math.cos(a) * 3.4, y + Math.sin(a) * 3.4, 2.8, c); } return s + circ(X, y, 1.8, '#F2C76E'); }); }
  if (m === 'summer') for (let i = 0; i < 14; i++) { const x = 50 + i * 84 + rd() * 30, y = te(x) + 14 + rd() * 40; o += wrap(x, 8, X => (i % 2 ? strokeP(`M${f(X - 10)} ${f(y)}q5 -4 10 0t10 0`, C.surfDk, 2, ' opacity="0.7"') : `<path d="M${f(X)} ${f(y - 6)}l1.5 4.5l4.5 1.5l-4.5 1.5l-1.5 4.5l-1.5 -4.5l-4.5 -1.5l4.5 -1.5z" fill="#FFFBEA" opacity="0.95"/>`)); }
  if (m === 'autumn') for (let i = 0; i < 24; i++) { const x = 20 + i * 50 + rd() * 26, y = te(x) + 8 + rd() * 14, rot = (rd() - 0.5) * 160; const col = i % 3 === 0 ? '#E99A58' : i % 3 === 1 ? '#F2B676' : '#CF7E4E'; o += wrap(x, 8, X => P('M0 -7C5 -4 5 4 0 7C-5 4 -5 -4 0 -7Z', col, ` transform="translate(${f(X)} ${f(y)}) rotate(${f(rot)})"`) + strokeP(`M0 -5L0 5`, mix(col, '#7F5A4C', 0.4), 1, ` transform="translate(${f(X)} ${f(y)}) rotate(${f(rot)})"`)); }
  if (winter) for (let i = 0; i < 14; i++) { const x = 40 + i * 84 + rd() * 30, y = te(x) + 14 + rd() * 10; o += wrap(x, 6, X => circ(X, y, 1.8, '#FFFFFF') + circ(X + 5, y - 2, 1.1, '#FFFFFF')); }
  return svg(W, 260, o, defs);
}
const GROUND_FILL = Object.fromEntries(MOODS.map(m => [m, pal('ground', m).deep]));

// ---------------- sky props ----------------
// a friendly star (the sun): a warm glow, rounded rays and a sleepy smile
function sun() {
  const defs = rg('sg', [[0, '#FFF7DA', 0.85], [0.5, '#FFE9A8', 0.35], [1, '#FFE9A8', 0]]);
  let o = circ(100, 100, 98, 'url(#sg)');
  for (let i = 0; i < 12; i++) o += `<rect x="94" y="12" width="12" height="${i % 2 ? 18 : 25}" rx="6" fill="#FFE59A" opacity="0.92" transform="rotate(${i * 30 + 15} 100 100)"/>`;
  o += circ(100, 100, 55, '#F2C25A') + circ(100, 100, 51, '#FFDF7E');
  o += `<path d="M146 112a50 50 0 0 1-78 26a54 54 0 0 0 78-26Z" fill="#F8CF66"/>`;
  o += ell(80, 76, 14, 8, '#FFF2C4', ' transform="rotate(-35 80 76)"');
  // face: closed happy eyes, a small smile, peach cheeks
  o += strokeP('M80 98q6 -6 12 0', '#B9822F', 3.4) + strokeP('M108 98q6 -6 12 0', '#B9822F', 3.4);
  o += strokeP('M90 114q10 9 20 0', '#B9822F', 3.4);
  o += ell(76, 112, 7, 4.5, '#F6A88A', ' opacity="0.7"') + ell(124, 112, 7, 4.5, '#F6A88A', ' opacity="0.7"');
  return svg(200, 200, o, defs);
}
function moon() {
  let defs = rg('mg', [[0, '#E6E6FF', 0.5], [0.55, '#C9CDF5', 0.16], [1, '#C9CDF5', 0]]);
  let o = circ(100, 100, 98, 'url(#mg)');
  defs += '<mask id="cr" maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="200"><rect width="200" height="200" fill="#000"/>'
    + circ(96, 100, 58, '#FFF') + circ(128, 84, 50, '#000') + '</mask>';
  o += '<g mask="url(#cr)">' + circ(96, 100, 58, '#EDE8D6') + circ(90, 106, 50, '#FAF7EC') + circ(66, 96, 6, '#E3DCC8') + circ(76, 128, 4.5, '#E3DCC8') + circ(58, 120, 3, '#E3DCC8') + circ(98, 146, 3.5, '#E3DCC8') + '</g>';
  return svg(200, 200, o, defs);
}
// soft nebula wisps (cloud1..3 keep their names): overlapping glowing blobs + a few tiny stars, transparent edges
const NEB = [
  { blobs: [[100, 90, 62, 34, 0], [170, 72, 70, 38, 1], [226, 92, 50, 28, 0]], c: ['#C9A8EC', '#F2B8D8'] },
  { blobs: [[86, 96, 56, 30, 1], [140, 78, 64, 34, 0], [196, 70, 60, 34, 1], [240, 96, 44, 24, 0]], c: ['#9FD8E4', '#B9A6EA'] },
  { blobs: [[120, 86, 62, 34, 0], [178, 84, 56, 32, 1]], c: ['#EDB2D2', '#C3AEEC'] },
];
const cloud = i => {
  const N = NEB[i];
  const defs = N.c.map((c, k) => rg(`n${i}${k}`, [[0, c, 0.55], [0.6, c, 0.22], [1, c, 0]])).join('') + rg(`nc${i}`, [[0, '#FFFFFF', 0.4], [1, '#FFFFFF', 0]]);
  let o = '';
  for (const [x, y, rx, ry, k] of N.blobs) o += ell(x, y, rx * 1.35, ry * 1.35, `url(#n${i}${k})`);
  for (const [x, y, rx, ry] of N.blobs.slice(0, 2)) o += ell(x - rx * 0.1, y - ry * 0.1, rx * 0.5, ry * 0.4, `url(#nc${i})`);
  const r = rng(40 + i);
  for (let k = 0; k < 6; k++) { const x = 60 + r() * 180, y = 50 + r() * 70, s = 1 + r() * 1.6; o += circ(x, y, s, '#FFFFFF', ` opacity="${f(0.5 + r() * 0.4)}"`); }
  return svg(300, 160, o, defs);
};

// Popo's asteroid (env/log.svg keeps its name): a round blue-slate space rock with crater dimples and a tiny mint flag.
// Seat top centre (160, 34) (flat x 116..204), bottom y ≈ 130; the flag pole stands at x ≈ 262 (top y ≈ 4), clear of Popo.
function log() {
  const rock = '#959CC2', rockSh = '#7A81AA', rockDk = '#636A94', rockLt = '#BDC3E0';   // blue-slate: clearly not Popo's warm grey
  let o = ell(162, 130, 128, 8, '#1C1A30', ' opacity="0.25"');
  // flag (behind the rock edge)
  o += strokeP('M262 58L262 6', OL, 6) + strokeP('M262 58L262 6', '#D9DCE8', 3);
  o += P('M264 8L298 17L264 28Z', OL, ` stroke="${OL}" stroke-width="5" stroke-linejoin="round"`) + P('M264 8L298 17L264 28Z', '#7FD1C7');
  o += P('M264 19L298 17L264 28Z', '#5FB4AA');
  o += `<path d="M275 13.5l1.3 3l3.2 .3l-2.4 2l.8 3.2l-2.9 -1.7l-2.9 1.7l.8 -3.2l-2.4 -2l3.2 -.3z" fill="#FFFFFF"/>`;
  o += circ(262, 5, 3.6, OL) + circ(262, 5, 2.2, '#FFF1C4');
  const body = 'M160 34C206 33 252 42 270 76C284 104 266 128 230 129H92C54 128 36 106 48 78C62 44 112 35 160 34Z';
  o += P(body, OL, ` stroke="${OL}" stroke-width="8" stroke-linejoin="round"`);
  o += P(body, rock);
  o += P('M52 96C70 112 120 118 170 116C220 114 256 104 274 90C276 112 258 128 230 129H92C64 128 50 116 52 96Z', rockSh);
  o += P('M214 40C246 50 268 66 272 92C262 74 244 58 214 48Z', rockSh, ' opacity="0.7"');
  // flat seat with a soft top light + highlight
  o += P('M98 42C120 36 200 35 226 42C200 46 124 47 98 42Z', rockLt);
  o += ell(84, 62, 18, 8, mix(rockLt, '#FFFFFF', 0.35), ' transform="rotate(-24 84 62)"');
  // crater dimples (dark oval, light lower lip)
  const cr = (x, y, rx) => ell(x, y, rx, rx * 0.56, rockLt, ' opacity="0.9"') + ell(x, y + 0.6, rx * 0.8, rx * 0.42, rockDk) + ell(x + rx * 0.1, y + rx * 0.12, rx * 0.5, rx * 0.22, rockSh);
  o += cr(118, 80, 15) + cr(206, 74, 11) + cr(168, 100, 9) + cr(244, 98, 8) + cr(80, 100, 7);
  for (const [x, y, r] of [[140, 64, 2.6], [186, 58, 2.2], [100, 112, 2.2], [226, 112, 2.4], [150, 116, 2]]) o += circ(x, y, r, rockDk, ' opacity="0.6"');
  // a tiny pebble-moon at its foot
  o += ell(290, 124, 14, 8, OL) + ell(290, 123, 11.5, 6, rock) + ell(287, 121, 4, 2, rockLt);
  return svg(320, 140, o);
}

// ---------------- particles (0 0 32 32; dragonfly_s 0 0 64 64) ----------------
const S = b => svg(32, 32, b);
const PARTICLES = {
  // pink blossom: a single notched cherry-style petal (a) and a tiny 5-petal blossom (b)
  petal_a: () => svg(32, 32, `<path d="M16 29C8 24 6 14 10 6Q13 4 16 8Q19 4 22 6C26 14 24 24 16 29Z" fill="url(#pa)" stroke="#E08AAE" stroke-width="1.3" stroke-linejoin="round"/><path d="M16 27V13" stroke="#F3B6CC" stroke-width="1.2" stroke-linecap="round"/><path d="M11 12Q12 8 14 8" stroke="#FFFFFF" stroke-width="1.8" fill="none" stroke-linecap="round"/>`, lg('pa', 0, 0, 0, 1, [[0, '#FFF4F7'], [0.5, '#F9CADB'], [1, '#EE9CBE']])),
  petal_b: () => svg(32, 32, [0, 72, 144, 216, 288].map(a => `<path d="M16 16C12 12 11 6 14 3.5Q16 2.5 16 5Q16 2.5 18 3.5C21 6 20 12 16 16Z" fill="#F8C6D8" stroke="#E094B4" stroke-width="1.1" stroke-linejoin="round" transform="rotate(${a} 16 16)"/>`).join('') + circ(16, 16, 3.4, '#FFE9A8') + circ(15.2, 15.2, 1.2, '#FFFFFF')),
  // orange leaves (round-tree leaves): a: soft orange, b: rust; stem down-left
  leaf_a: () => S(`<g transform="rotate(-24 16 16)"><path d="M16 3C24 8 25 20 16 28C7 20 8 8 16 3Z" fill="#F2A65E" stroke="#C97C3E" stroke-width="1.5" stroke-linejoin="round"/><path d="M16 6V27M16 13L12 10M16 13L20 10M16 19L11.5 16M16 19L20.5 16" stroke="#D98A48" stroke-width="1.1" stroke-linecap="round" fill="none"/><path d="M12 9Q13 6 15 5" stroke="#FBD3A4" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M16 27L15 31" stroke="#A9683A" stroke-width="1.8" stroke-linecap="round"/></g>`),
  leaf_b: () => S(`<g transform="rotate(28 16 16)"><path d="M16 4C23 9 24 19 16 27C8 19 9 9 16 4Z" fill="#DD8650" stroke="#AE6236" stroke-width="1.5" stroke-linejoin="round"/><path d="M16 7V26M16 13L12.5 10.5M16 13L19.5 10.5M16 19L12 16.5M16 19L20 16.5" stroke="#C47442" stroke-width="1.1" stroke-linecap="round" fill="none"/><path d="M12.5 10Q13.5 7 15.5 6" stroke="#F4BE90" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M16 26L17 30.5" stroke="#94532E" stroke-width="1.8" stroke-linecap="round"/></g>`),
  // a soft snowflake: glow disc + six-armed crystal with a pale blue edge (reads on the dark sky and on white snow)
  snow: () => svg(32, 32, circ(16, 16, 15, 'url(#sn)') + [0, 60, 120].map(a => `<g transform="rotate(${a} 16 16)"><path d="M16 5V27M16 9L13 6.5M16 9L19 6.5M16 23L13 25.5M16 23L19 25.5" stroke="#9DB6D2" stroke-width="3.4" stroke-linecap="round" fill="none"/><path d="M16 5V27M16 9L13 6.5M16 9L19 6.5M16 23L13 25.5M16 23L19 25.5" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" fill="none"/></g>`).join('') + circ(16, 16, 3, '#FFFFFF'), rg('sn', [[0, '#FFFFFF', 0.85], [0.5, '#F2F7FC', 0.4], [1, '#F2F7FC', 0]])),
  // star dust: a tiny 4-point twinkle in a soft pale-gold glow
  pollen: () => svg(32, 32, circ(16, 16, 15, 'url(#p)') + `<path d="M16 7Q17 15 25 16Q17 17 16 25Q15 17 7 16Q15 15 16 7Z" fill="#FFF8DC"/>` + circ(16, 16, 2.4, '#FFFFFF'), rg('p', [[0, '#FFF0B8', 0.85], [0.4, '#FFE6A8', 0.3], [1, '#FFE6A8', 0]])),
  // a space glow-bug: a soft mint-white glowing orb
  firefly: () => svg(32, 32, circ(16, 16, 16, 'url(#ff)') + circ(16, 16, 5.5, '#C8F4EC') + circ(16, 16, 3, '#F4FFFC'), rg('ff', [[0, '#BDF2E8', 0.9], [0.3, '#9FE6DA', 0.45], [0.7, '#8FDDD0', 0.12], [1, '#8FDDD0', 0]])),
  sparkle: () => S(circ(16, 16, 9, '#FFF7D6', ' opacity="0.5"') + `<path d="M16 2Q18 14 30 16Q18 18 16 30Q14 18 2 16Q14 14 16 2Z" fill="#FFFFFF"/>` + circ(16, 16, 3, '#FFF3C2')),
  star: () => S(`<path d="M16 3L19.8 11.2L28.4 12.2L22 18.2L23.7 27L16 22.6L8.3 27L10 18.2L3.6 12.2L12.2 11.2Z" fill="#FFE08A" stroke="#D9A846" stroke-width="1.8" stroke-linejoin="round"/><path d="M12.5 13.5L15 9" stroke="#FFF3C6" stroke-width="2" stroke-linecap="round"/>`),
  // soft thruster mist (a pod settles): white-mint cloud puff
  puff: () => S(`<path d="M6 22a6 6 0 0 1 3-11a7 7 0 0 1 13-2a6 6 0 0 1 4 11a5 5 0 0 1-5 6H11a5 5 0 0 1-5-4Z" fill="#BFE9E2" transform="translate(0 1.5)"/><path d="M6 22a6 6 0 0 1 3-11a7 7 0 0 1 13-2a6 6 0 0 1 4 11a5 5 0 0 1-5 6H11a5 5 0 0 1-5-4Z" fill="#E6FAF6"/>` + ell(13, 12, 3.5, 2, '#FFFFFF') + ell(21, 13, 2.2, 1.4, '#FFFFFF')),
  // confetti stay white/grey: the renderer tints them
  confetti_a: () => S(`<rect x="9" y="5" width="14" height="22" rx="3" fill="#FFFFFF" transform="rotate(18 16 16)"/><rect x="16" y="5" width="7" height="22" rx="3" fill="#E4E4E4" transform="rotate(18 16 16)"/>`),
  confetti_b: () => S(`<path d="M5 20Q10 8 16 16T27 12" stroke="#FFFFFF" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M5 22Q10 10 16 18T27 14" stroke="#E2E2E2" stroke-width="2" fill="none" stroke-linecap="round" opacity="0.8"/>`),
  // a tiny comet flying RIGHT (flipX for left): pale-gold round head with a happy face, a sparkly fading tail. Head ≈ (44, 32).
  dragonfly_s: () => {
    const defs = lg('ct', 0, 0, 1, 0, [[0, '#FFE9A8', 0], [0.55, '#FFE9A8', 0.45], [1, '#FFF4CF', 0.95]]) + lg('ct2', 0, 0, 1, 0, [[0, '#C9B6F0', 0], [1, '#E6DCFF', 0.7]]) + rg('cg', [[0, '#FFF4CF', 0.7], [1, '#FFF4CF', 0]]);
    let o = circ(44, 32, 19, 'url(#cg)');
    o += P('M2 24Q22 22 40 23L44 32L40 41Q22 42 2 40Q16 32 2 24Z', 'url(#ct2)');
    o += P('M6 28Q24 25 42 25L44 32L42 39Q24 39 6 36Q18 32 6 28Z', 'url(#ct)');
    for (const [x, y, r] of [[12, 30, 1.6], [20, 36, 1.3], [26, 27, 1.5], [16, 25, 1]]) o += circ(x, y, r, '#FFFFFF', ' opacity="0.9"');
    o += circ(44, 32, 10.5, OL) + circ(44, 32, 8.4, '#FFE9A8') + circ(46, 34, 6, '#F7D98A', ' opacity="0.6"') + ell(41, 28.6, 3.6, 2, '#FFFBEA', ' transform="rotate(-30 41 28.6)"');
    o += circ(43.2, 31.4, 1.5, OL) + circ(48, 31.4, 1.5, OL) + strokeP('M43.6 35Q45.6 36.8 47.6 35', OL, 1.2) + circ(41.6, 34.4, 1.4, '#F6A88A', ' opacity="0.8"') + circ(49.6, 34.4, 1.4, '#F6A88A', ' opacity="0.8"');
    return svg(64, 64, o, defs);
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
module.exports = { MOODS, GROUND_FILL, HAZE, MID_OPAQUE };
