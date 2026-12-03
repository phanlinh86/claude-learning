// Bao's Dino Stones: Dino Valley environment + particle art generator (100 % original, procedurally laid out flat-cartoon SVG).
// Usage: node tools/art_env.js            Preview scenes + seam proof + sheets: node tools/env_scenes.js
// Writes game/assets/default/env/{far,mid,ground}_{spring,summer,autumn,winter}.svg, sun, moon, cloud1..3, log (= Bao's
// boulder) and game/assets/default/particles/{petal_a,petal_b,leaf_a,leaf_b,snow,pollen,firefly,sparkle,star,puff,
// confetti_a,confetti_b,dragonfly_s}. Removes the old jungle files (env: far/mid/ground_{morning,noon,sunset,night}).
//
// Shapes were drawn from general botanical knowledge (references looked at: cycad = stout scaly trunk + stiff comb-like
// fronds; tree fern = tall thin trunk + arching drooping fronds; ginkgo = sparse tiered crown of fan leaves, gold in autumn;
// cartoon prehistoric valleys = flat-topped layered mesas + a smoking volcano). Nothing is traced or copied.
//
// Tiling: every band edge is a sum of sines with INTEGER periods over W (f(0) = f(W)); every object that crosses an edge
// is drawn again at x ± W (wrap()), so the left and right edges of each layer match exactly.
// All 4 seasons share ONE layout (same mesas, volcano, trees, rocks, bones); only the palette and the season details change,
// so the crossfade between seasons never "jumps".
// Colour rule (DESIGN §3): the valley is calm, a little yellow, hazier with distance and always less saturated than the
// answer colours (#E84A4A #3C8DE8 #FFD23F #4CC26B #FF9A2E #9B6BE0 #FF8FC0).
//
// Layer geometry (svg coords) — unchanged from the jungle so render.js keeps working:
//   far    0 0 1200 420 : mesas, volcano (+ smoke curl up to y ≈ 20), tree-fern / cycad silhouettes; OPAQUE from y = 300.
//   mid    0 0 1200 360 : ginkgo trees, tree ferns, cycads, magnolia bushes, rocks, fossil bones; OPAQUE from y = 232.
//   ground 0 0 1200 260 : transparent above the floor edge (y 36..44, grass / snow tips up to y ≈ 22); opaque y 46 → 260.
//   log    0 0 320 140  : Bao's BOULDER. Seat top centre = (160, 34) (flat seat x 116..204), bottom of the rock y ≈ 130.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const W = 1200;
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
const lg = (id, x1, y1, x2, y2, stops) => `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">` + stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a !== 1 ? ` stop-opacity="${a}"` : ''}/>`).join('') + '</linearGradient>';
const rg = (id, stops, extra = '') => `<radialGradient id="${id}"${extra}>` + stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a !== 1 ? ` stop-opacity="${a}"` : ''}/>`).join('') + '</radialGradient>';
function mix(a, b, t) { const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); const x = p(a), y = p(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase(); }

// Tapered blade along a drooping curve (fern fronds, cycad fronds, grass). serr → serrated (alternating width).
function blade(x0, y0, ang, len, droop, wid, serr = 0, n = 16, curl = 0) {
  const pt = t => { const a = ang + curl * t * t; return [x0 + Math.cos(a) * len * t, y0 + Math.sin(a) * len * t + droop * t * t]; };
  const L = [], R = [], spine = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = pt(t), q = pt(Math.min(1, t + 0.01)), p0 = pt(Math.max(0, t - 0.01));
    const dx = q[0] - p0[0], dy = q[1] - p0[1], dl = Math.hypot(dx, dy) || 1, nx = -dy / dl, ny = dx / dl;
    let w = wid * Math.pow(Math.sin(Math.PI * Math.min(t * 1.08, 1)), 0.65) * (1 - 0.25 * t);
    if (serr && i % 2 && i < n) w *= 1 - serr;
    L.push([p[0] + nx * w, p[1] + ny * w]); R.push([p[0] - nx * w, p[1] - ny * w]); spine.push(p);
  }
  return { d: poly(L.concat(R.reverse())), spine };
}
// Ginkgo fan leaf (a wedge with a notch in its outer edge), stem at the origin, pointing up; rot in degrees.
function fanD(r) { return `M0 0L${f(-0.95 * r)} ${f(-0.72 * r)}Q${f(-0.62 * r)} ${f(-1.18 * r)} ${f(-0.1 * r)} ${f(-1.06 * r)}L0 ${f(-0.86 * r)}L${f(0.1 * r)} ${f(-1.06 * r)}Q${f(0.62 * r)} ${f(-1.18 * r)} ${f(0.95 * r)} ${f(-0.72 * r)}Z`; }
const fan = (x, y, r, rot, fill) => P(fanD(r), fill, ` transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)})"`);

// ---------------- palettes ----------------
// One base palette per season, then per layer a mix toward the season haze (aerial perspective).
const MOODS = ['spring', 'summer', 'autumn', 'winter'];
const HAZE = { spring: '#E9F0E0', summer: '#DCEDEE', autumn: '#F2E3CB', winter: '#E2E9F0' };
const RIM = { spring: '#FFF8E6', summer: '#FFFBE0', autumn: '#FFEACB', winter: '#FFFFFF' };
const HAZE_AMT = { far0: 0.62, far1: 0.5, far2: 0.4, far3: 0.32, mid0: 0.36, mid1: 0.24, mid2: 0.16, ground: 0.04 };
const COMMON = {
  mesa: '#DDB48E', mesaSh: '#C4987A', mesaLt: '#EBCBA8', mesaBand: '#CFA282',
  volcano: '#AE9C90', volcanoSh: '#958579', volcanoLt: '#C6B6A8',
  rock: '#B4AA9A', rockSh: '#988E80', rockLt: '#D0C7B8',
  trunk: '#9C7F63', trunkSh: '#7E654E', fernTrunk: '#8A7258',
  bone: '#EEE3CB', boneSh: '#D2C2A4',
  sand: '#E4CB9C', sandSh: '#D0B386', sandDeep: '#BC9C70', pebble: '#C8BCA8', pebbleSh: '#A99E8C',
  snow: '#F6F9FB', snowSh: '#D6E2EC', smoke: '#F4F0EA',
};
const SEASON = {
  spring: { meadow: '#AED897', meadowSh: '#95C682', meadowLt: '#C6E6B0', fern: '#86C46E', fernSh: '#6AAE5E', cycad: '#78B068', cycadSh: '#5E9A58',
    crown: '#9CD07C', crownSh: '#7DBA68', bush: '#79AE6C', bushSh: '#629A5E', bloom: '#F6BCD1', bloomSh: '#E79CB8', bloomLt: '#FFF2F5', grass: '#8EC872', grassLt: '#B6DE92' },
  summer: { meadow: '#9ED07A', meadowSh: '#86BC68', meadowLt: '#B8DE92', fern: '#6FB45E', fernSh: '#58A052', cycad: '#62A05A', cycadSh: '#4E8A4E',
    crown: '#7DBE62', crownSh: '#65A856', bush: '#5E9E5E', bushSh: '#4C8A52', bloom: '#FBF3E2', bloomSh: '#E9DCC0', bloomLt: '#FFFFFF', grass: '#7EBE60', grassLt: '#A6D47E' },
  autumn: { meadow: '#BFBE6E', meadowSh: '#AAA85E', meadowLt: '#D6D488', fern: '#C99A52', fernSh: '#B08046', cycad: '#7E9A58', cycadSh: '#668450',
    crown: '#EDC45A', crownSh: '#D9A645', bush: '#B98A52', bushSh: '#A07448', bloom: '#C9684E', bloomSh: '#A85440', bloomLt: '#E59A7E', grass: '#C9B062', grassLt: '#E0C97A' },
  winter: { meadow: '#EEF3F6', meadowSh: '#D3DFE8', meadowLt: '#FFFFFF', fern: '#7E9C86', fernSh: '#688A76', cycad: '#6E8E7A', cycadSh: '#5A7A6A',
    crown: '#F4F7FA', crownSh: '#D6E1EA', bush: '#7C9688', bushSh: '#667E74', bloom: '#E6E0D8', bloomSh: '#C8C0B4', bloomLt: '#FFFFFF', grass: '#9FB4A2', grassLt: '#C4D2C6' },
};
// winter rock/mesa: cooler, blue-grey
const WINTER = { mesa: '#C9B9AC', mesaSh: '#AD9F96', mesaLt: '#DCCFC4', mesaBand: '#B8A99E', volcano: '#9EA2AA', volcanoSh: '#868B94', volcanoLt: '#B6BAC2',
  rock: '#A9B1B8', rockSh: '#8E979F', rockLt: '#C6CDD3', sand: '#D9CDBA', sandSh: '#C4B7A2', sandDeep: '#AC9E88', trunk: '#8C7564', trunkSh: '#6E5A4C' };
function pal(layer, m) {
  const base = Object.assign({}, COMMON, m === 'winter' ? WINTER : {}, SEASON[m]);
  const o = {}; for (const [k, v] of Object.entries(base)) o[k] = mix(v, HAZE[m], HAZE_AMT[layer]);
  o.rim = mix(RIM[m], HAZE[m], HAZE_AMT[layer] * 0.4); o.haze = HAZE[m];
  return o;
}

// ---------------- plant / prop builders (shared by far + mid) ----------------
function treeFern(x, base, h, s, C, m, detail) {   // thin trunk + arching drooping fronds (+ a fiddlehead in spring)
  const top = [x + 6 * s, base - h];
  let t = P(`M${f(x - 7 * s)} ${f(base)}Q${f(x - 2 * s)} ${f(base - h * 0.5)} ${f(top[0] - 4 * s)} ${f(top[1])}L${f(top[0] + 4 * s)} ${f(top[1])}Q${f(x + 5 * s)} ${f(base - h * 0.5)} ${f(x + 8 * s)} ${f(base)}Z`, C.fernTrunk);
  if (detail) for (let i = 1; i < 9; i++) { const yy = base - h * i / 9, xx = x + (top[0] - x) * i / 9; t += strokeP(`M${f(xx - 5 * s)} ${f(yy)}l${f(5 * s)} ${f(3 * s)}l${f(5 * s)} -${f(3 * s)}`, C.trunkSh, 1.6 * s, ' opacity="0.7"'); }
  const fr = [[-2.9, 92, 64], [-2.45, 100, 44], [-1.95, 80, 26], [-1.2, 82, 26], [-0.7, 100, 44], [-0.25, 92, 64], [-3.05, 70, 70], [-0.1, 70, 70]];
  fr.forEach(([a, len, dr], i) => {
    const b = blade(top[0], top[1], a, len * s, dr * s, 13 * s, detail ? 0.6 : 0.3, detail ? 24 : 12);
    t += P(b.d, i % 2 ? C.fernSh : C.fern);
    if (detail) t += strokeP(line(b.spine), mix(C.fern, C.rim, 0.45), 1.4 * s, ' opacity="0.8"');
    if (m === 'winter') t += strokeP(line(b.spine.slice(2, 13).map(p => [p[0], p[1] - 3 * s])), C.snow, 4 * s);
  });
  t += circ(top[0], top[1] + 2 * s, 7 * s, C.trunkSh);
  if (m === 'spring' && detail) t += strokeP(`M${f(top[0] + 2 * s)} ${f(top[1])}q2 -22 14 -24q8 0 6 8q-2 5 -7 2`, C.fern, 3.4 * s);
  return t;
}
function cycad(x, base, s, C, m, detail) {   // stout scaly trunk + a crown of stiff comb-like fronds
  const th = 44 * s, top = base - th;
  let t = P(`M${f(x - 15 * s)} ${f(base)}Q${f(x - 18 * s)} ${f(top + 10 * s)} ${f(x - 11 * s)} ${f(top)}H${f(x + 11 * s)}Q${f(x + 18 * s)} ${f(top + 10 * s)} ${f(x + 15 * s)} ${f(base)}Z`, C.trunk);
  if (detail) for (let r = 0; r < 4; r++) for (let q = -1; q <= 1; q++) { const yy = top + 6 * s + r * 10 * s, xx = x + q * 9 * s + (r % 2) * 4 * s; t += P(`M${f(xx - 4 * s)} ${f(yy)}l${f(4 * s)} ${f(-4 * s)}l${f(4 * s)} ${f(4 * s)}l${f(-4 * s)} ${f(4 * s)}Z`, C.trunkSh, ' opacity="0.75"'); }
  const fr = [-2.85, -2.45, -2.05, -1.72, -1.42, -1.1, -0.7, -0.3];
  fr.forEach((a, i) => {
    const len = (i === 3 || i === 4 ? 66 : 58) * s, b = blade(x, top + 2 * s, a, len, 10 * s, 11 * s, detail ? 0.75 : 0.4, detail ? 22 : 12);
    t += P(b.d, i % 2 ? C.cycadSh : C.cycad);
    if (m === 'winter') t += strokeP(line(b.spine.slice(1, 10).map(p => [p[0], p[1] - 2.5 * s])), C.snow, 3.4 * s);
  });
  return t;
}
function rockShape(x, base, w, h, C, m, rim) {
  const d = `M${f(x - w / 2)} ${f(base)}C${f(x - w / 2 - 4)} ${f(base - h * 0.7)} ${f(x - w * 0.25)} ${f(base - h)} ${f(x + w * 0.05)} ${f(base - h)}C${f(x + w * 0.4)} ${f(base - h)} ${f(x + w / 2 + 4)} ${f(base - h * 0.55)} ${f(x + w / 2)} ${f(base)}Z`;
  let t = P(d, C.rock);
  t += P(`M${f(x + w * 0.12)} ${f(base)}C${f(x + w * 0.3)} ${f(base - h * 0.4)} ${f(x + w * 0.38)} ${f(base - h * 0.75)} ${f(x + w * 0.3)} ${f(base - h * 0.92)}C${f(x + w * 0.46)} ${f(base - h * 0.8)} ${f(x + w / 2 + 3)} ${f(base - h * 0.5)} ${f(x + w / 2)} ${f(base)}Z`, C.rockSh);
  t += ell(x - w * 0.12, base - h * 0.78, w * 0.18, h * 0.09, mix(C.rockLt, rim, 0.3), ` transform="rotate(-12 ${f(x - w * 0.12)} ${f(base - h * 0.78)})"`);
  if (m === 'winter') t += P(`M${f(x - w * 0.42)} ${f(base - h * 0.62)}C${f(x - w * 0.3)} ${f(base - h * 1.04)} ${f(x + w * 0.35)} ${f(base - h * 1.08)} ${f(x + w * 0.44)} ${f(base - h * 0.5)}Q${f(x + w * 0.3)} ${f(base - h * 0.6)} ${f(x + w * 0.2)} ${f(base - h * 0.66)}Q${f(x + w * 0.08)} ${f(base - h * 0.56)} ${f(x - w * 0.06)} ${f(base - h * 0.68)}Q${f(x - w * 0.25)} ${f(base - h * 0.56)} ${f(x - w * 0.42)} ${f(base - h * 0.62)}Z`, C.snow);
  return t;
}

// ---------------- FAR: mesas, volcano + smoke, tree-fern / cycad silhouettes, meadow band (0 0 1200 420) ----------------
const MESAS_BACK = [{ x: 150, w: 230, top: 206, s: 70 }, { x: 470, w: 150, top: 230, s: 50 }, { x: 1085, w: 190, top: 198, s: 60 }];
const MESAS_FRONT = [{ x: 330, w: 220, top: 252, s: 46 }, { x: 610, w: 120, top: 266, s: 34 }, { x: 990, w: 170, top: 258, s: 44 }];
const VOLC_X = 800, VOLC_TOP = 128;
const FAR_FERNS = [{ x: 60, h: 80, s: 0.52 }, { x: 545, h: 88, s: 0.56 }, { x: 1150, h: 76, s: 0.5 }];
const FAR_CYCADS = [{ x: 240, s: 0.55 }, { x: 690, s: 0.5 }, { x: 1010, s: 0.55 }, { x: 410, s: 0.45 }];
function mesa(M, C, m, base) {
  const xl = y => M.x - M.w / 2 - (y - M.top) / (base - M.top) * M.s, xr = y => M.x + M.w / 2 + (y - M.top) / (base - M.top) * M.s;
  const r = 10;
  let t = P(`M${f(xl(base))} ${f(base)}L${f(xl(M.top + r))} ${f(M.top + r)}Q${f(M.x - M.w / 2)} ${f(M.top)} ${f(M.x - M.w / 2 + r)} ${f(M.top)}H${f(M.x + M.w / 2 - r)}Q${f(M.x + M.w / 2)} ${f(M.top)} ${f(xr(M.top + r))} ${f(M.top + r)}L${f(xr(base))} ${f(base)}Z`, C.mesa);
  // shaded right face
  t += P(`M${f(M.x + M.w * 0.22)} ${f(base)}L${f(M.x + M.w * 0.3)} ${f(M.top + 14)}Q${f(M.x + M.w / 2 - 6)} ${f(M.top + 2)} ${f(xr(M.top + r))} ${f(M.top + r)}L${f(xr(base))} ${f(base)}Z`, C.mesaSh);
  // strata bands
  for (const [a, b] of [[0.2, 0.26], [0.42, 0.47], [0.64, 0.7]]) {
    const y1 = M.top + (base - M.top) * a, y2 = M.top + (base - M.top) * b;
    t += P(poly([[xl(y1) + 1, y1], [xr(y1) - 1, y1], [xr(y2) - 1, y2], [xl(y2) + 1, y2]]), C.mesaBand, ' opacity="0.8"');
  }
  // lit top plate
  t += P(`M${f(M.x - M.w / 2 + 2)} ${f(M.top + 6)}Q${f(M.x - M.w / 2 + 2)} ${f(M.top + 1)} ${f(M.x - M.w / 2 + r)} ${f(M.top + 1)}H${f(M.x + M.w / 2 - r)}Q${f(M.x + M.w / 2 - 2)} ${f(M.top + 1)} ${f(M.x + M.w / 2 - 2)} ${f(M.top + 6)}Z`, C.mesaLt);
  if (m === 'winter') { // snow cap with soft drips
    let d = `M${f(M.x - M.w / 2 - 1)} ${f(M.top + 8)}Q${f(M.x - M.w / 2)} ${f(M.top - 3)} ${f(M.x - M.w / 2 + r)} ${f(M.top - 3)}H${f(M.x + M.w / 2 - r)}Q${f(M.x + M.w / 2)} ${f(M.top - 3)} ${f(M.x + M.w / 2 + 2)} ${f(M.top + 8)}`;
    const n = Math.max(3, Math.round(M.w / 34));
    for (let i = n; i >= 0; i--) { const xx = M.x - M.w / 2 + M.w * i / n; d += `Q${f(xx + M.w / n / 2)} ${f(M.top + 10 + (i % 2 ? 9 : 3))} ${f(xx)} ${f(M.top + 8)}`; }
    t += P(d + 'Z', C.snow);
  } else if (m !== 'autumn') { // a grassy rim on the top
    t += P(`M${f(M.x - M.w / 2)} ${f(M.top + 5)}Q${f(M.x - M.w / 2)} ${f(M.top - 2)} ${f(M.x - M.w / 2 + r)} ${f(M.top - 2)}H${f(M.x + M.w / 2 - r)}Q${f(M.x + M.w / 2)} ${f(M.top - 2)} ${f(M.x + M.w / 2)} ${f(M.top + 5)}Q${f(M.x)} ${f(M.top + 9)} ${f(M.x - M.w / 2)} ${f(M.top + 5)}Z`, C.meadowSh);
  } else {
    t += P(`M${f(M.x - M.w / 2)} ${f(M.top + 5)}Q${f(M.x - M.w / 2)} ${f(M.top - 2)} ${f(M.x - M.w / 2 + r)} ${f(M.top - 2)}H${f(M.x + M.w / 2 - r)}Q${f(M.x + M.w / 2)} ${f(M.top - 2)} ${f(M.x + M.w / 2)} ${f(M.top + 5)}Q${f(M.x)} ${f(M.top + 9)} ${f(M.x - M.w / 2)} ${f(M.top + 5)}Z`, C.meadow);
  }
  return t;
}
function volcano(C, m, defs) {
  const x = VOLC_X, top = VOLC_TOP, base = 330, hw = 270, cw = 40;
  let t = '';
  if (m === 'winter') t += ell(x, top + 4, 120, 70, 'url(#vglow)');   // the warm glow behind the crater
  const body = `M${x - hw} ${base}C${x - hw * 0.55} ${base - 40} ${x - cw - 46} ${top + 70} ${x - cw} ${top + 6}Q${x - cw + 6} ${top - 2} ${x - cw + 14} ${top}Q${x} ${top + 6} ${x + cw - 14} ${top}Q${x + cw - 6} ${top - 2} ${x + cw} ${top + 6}C${x + cw + 46} ${top + 70} ${x + hw * 0.55} ${base - 40} ${x + hw} ${base}Z`;
  t += P(body, C.volcano);
  t += P(`M${x + 6} ${base}C${x + 30} ${top + 120} ${x + 22} ${top + 40} ${x + cw - 4} ${top + 4}Q${x + cw - 2} ${top + 2} ${x + cw} ${top + 6}C${x + cw + 46} ${top + 70} ${x + hw * 0.55} ${base - 40} ${x + hw} ${base}Z`, C.volcanoSh);
  // soft gullies
  for (const [dx, l] of [[-70, 120], [-20, 160], [60, 130]]) t += strokeP(`M${x + dx * 0.4} ${top + 30}Q${x + dx * 0.8} ${top + 30 + l * 0.5} ${x + dx * 1.3} ${top + 30 + l}`, mix(C.volcanoSh, C.volcano, 0.4), 6, ' opacity="0.7"');
  t += strokeP(`M${x - cw - 30} ${top + 60}Q${x - cw - 8} ${top + 26} ${x - cw + 4} ${top + 6}`, mix(C.volcanoLt, C.rim, 0.3), 5, ' opacity="0.8"');
  // crater lip
  const lip = m === 'winter' ? '#F4B888' : C.volcanoLt;
  t += ell(x, top + 2, cw - 6, 5, m === 'winter' ? mix('#E58E5A', C.haze, 0.2) : C.volcanoSh) + strokeP(`M${x - cw + 6} ${top + 3}Q${x} ${top + 10} ${x + cw - 6} ${top + 3}`, lip, 3);
  if (m === 'winter') {   // snow cap (wavy lower edge), the crater still glows warm
    let d = `M${x - cw - 1} ${top + 8}C${x - cw - 20} ${top + 34} ${x - cw - 34} ${top + 60} ${x - cw - 46} ${top + 82}`;
    const pts = [[-86, 90], [-60, 78], [-38, 96], [-12, 82], [14, 100], [40, 84], [62, 98], [86, 86]];
    for (const [dx, dy] of pts) d += `Q${x + dx - 12} ${top + dy + 12} ${x + dx} ${top + dy}`;
    d += `C${x + cw + 30} ${top + 56} ${x + cw + 16} ${top + 30} ${x + cw + 1} ${top + 8}Q${x} ${top + 14} ${x - cw - 1} ${top + 8}Z`;
    t += P(d, C.snow) + P(`M${x + 12} ${top + 12}C${x + 30} ${top + 40} ${x + 36} ${top + 70} ${x + 40} ${top + 84}Q${x + 52} ${top + 96} ${x + 62} ${top + 98}Q${x + 74} ${top + 88} ${x + 86} ${top + 86}C${x + cw + 30} ${top + 56} ${x + cw + 16} ${top + 30} ${x + cw + 1} ${top + 8}Z`, C.snowSh);
    t += ell(x, top + 2, cw - 8, 4, '#F2A26E');
  }
  // the smoke curl: puffs grow and fade as they rise, curling over to the right
  const smoke = m === 'winter' ? '#F8EEE6' : mix(COMMON.smoke, C.haze, 0.25), smokeSh = m === 'winter' ? '#E9D8CE' : mix(smoke, C.volcanoLt, 0.35);
  const puffs = [[0, -8, 10, 0.75], [-4, -26, 13, 0.7], [2, -46, 16, 0.64], [14, -64, 19, 0.58], [32, -78, 21, 0.5], [54, -84, 22, 0.42], [74, -78, 21, 0.34], [84, -62, 17, 0.26], [78, -50, 12, 0.2]];
  for (const [dx, dy, r, a] of puffs) t += circ(x + dx + 2, top + dy + 3, r, smokeSh, ` opacity="${f(a)}"`) + circ(x + dx, top + dy, r, smoke, ` opacity="${f(a)}"`);
  return t;
}
function far(m) {
  const C0 = pal('far0', m), C1 = pal('far1', m), C2 = pal('far2', m), C3 = pal('far3', m);
  let o = '', defs = '';
  if (m === 'winter') defs += rg('vglow', [[0, '#FFC28A', 0.75], [0.5, '#FFB27A', 0.3], [1, '#FFB27A', 0]]);
  // 1. a soft distant ridge
  const h0 = wave([[14, 2, 0.4], [8, 3, 2.1], [5, 7, 1.1]]);
  o += P(bandD(x => 262 + h0(x), 420), m === 'winter' ? C0.snowSh : C0.meadowSh);
  // 2. back mesas, the volcano, front mesas
  for (const M of MESAS_BACK) o += wrap(M.x, M.w / 2 + M.s, X => mesa(Object.assign({}, M, { x: X }), C0, m, 320));
  o += volcano(C1, m, defs);
  for (const M of MESAS_FRONT) o += wrap(M.x, M.w / 2 + M.s, X => mesa(Object.assign({}, M, { x: X }), C1, m, 320));
  // 3. tree-fern and cycad silhouettes standing on the meadow
  for (const T of FAR_FERNS) o += wrap(T.x, 70 * T.s, X => treeFern(X, 312, T.h, T.s, C1, m, false));
  for (const T of FAR_CYCADS) o += wrap(T.x, 50 * T.s, X => cycad(X, 312, T.s, C1, m, false));
  // 4. meadow band (opaque from y 300): gentle rolling hills with a light rim
  const h1 = wave([[9, 2, 0.7], [6, 5, 2.4], [3, 9, 1.0]]);
  o += P(bandD(x => 304 + h1(x), 420), C2.meadow);
  o += strokeP(line(Array.from({ length: 201 }, (_, i) => [i * 6, 306 + h1(i * 6)])), mix(C2.meadow, C2.rim, 0.45), 4, ' opacity="0.8"');
  // spring: tiny blossom trees dotted on the meadow; autumn: golden dots
  if (m === 'spring' || m === 'autumn') { const rb = rng(31); for (let i = 0; i < 9; i++) { const xx = 40 + i * 130 + rb() * 40, yy = 306 + h1(40 + i * 130) + rb() * 8; o += wrap(xx, 12, X => rect(X - 1.5, yy, 3, 12, C2.trunkSh) + circ(X - 5, yy, 7, m === 'spring' ? C2.bloom : C2.crown) + circ(X + 5, yy - 2, 8, m === 'spring' ? C2.bloomLt : C2.crownSh)); } }
  // 5. haze band over the meadow
  defs += lg('mist', 0, 0, 0, 1, [[0, HAZE[m], 0], [0.5, HAZE[m], 0.5], [1, HAZE[m], 0.2]]);
  o += rect(0, 270, W, 80, 'url(#mist)');
  // 6. front meadow band (y ≈ 360), a step closer
  const h2 = wave([[6, 2, 2.0], [5, 5, 0.3], [3, 11, 1.4]]);
  o += P(bandD(x => 356 + h2(x), 420), C3.meadowSh);
  o += strokeP(line(Array.from({ length: 201 }, (_, i) => [i * 6, 358 + h2(i * 6)])), mix(C3.meadowSh, C3.rim, 0.4), 3.5, ' opacity="0.8"');
  return svg(W, 420, o, defs);
}

// ---------------- MID: ginkgo trees, tree ferns, cycads, magnolia bushes, rocks, fossil bones (0 0 1200 360) ----------------
const GINKGOS = [{ x: 175, h: 230, s: 1 }, { x: 770, h: 262, s: 1.1 }];
const MID_FERNS = [{ x: 470, h: 214, s: 1 }, { x: 1050, h: 196, s: 0.95 }];
const MID_CYCADS = [{ x: 620, s: 1.05 }, { x: 330, s: 0.85 }, { x: 1170, s: 0.8 }];
const MAGNOLIAS = [{ x: 380, s: 1 }, { x: 905, s: 1.1 }, { x: 60, s: 0.9 }];
const ROCKS = [{ x: 545, w: 76, h: 46 }, { x: 990, w: 60, h: 36 }, { x: 255, w: 52, h: 30 }, { x: 1120, w: 84, h: 50 }];
const MID_OPAQUE = 232;
function ginkgo(x, B, h, s, C, m, r0) {
  const base = B - 34, top = base - h;
  let t = P(`M${f(x - 10 * s)} ${f(base)}Q${f(x - 6 * s)} ${f(base - h * 0.5)} ${f(x - 3 * s)} ${f(top + 20)}L${f(x + 3 * s)} ${f(top + 20)}Q${f(x + 6 * s)} ${f(base - h * 0.5)} ${f(x + 10 * s)} ${f(base)}Z`, C.trunk);
  t += P(`M${f(x + 2 * s)} ${f(base)}Q${f(x + 4 * s)} ${f(base - h * 0.5)} ${f(x + 3 * s)} ${f(top + 20)}L${f(x + 3 * s)} ${f(top + 20)}Q${f(x + 6 * s)} ${f(base - h * 0.5)} ${f(x + 10 * s)} ${f(base)}Z`, C.trunkSh);
  // tiered branches (ginkgo: short, upward, layered)
  const tiers = [[0.32, 62, -0.55], [0.48, 54, -0.6], [0.62, 46, -0.65], [0.76, 36, -0.75], [0.88, 24, -0.9]];
  const clumps = [];
  tiers.forEach(([u, len, a], i) => {
    for (const sd of [-1, 1]) {
      const y0 = base - h * (u + (sd > 0 ? 0.04 : 0)), l = len * s * (sd > 0 ? 0.92 : 1), ex = x + sd * l, ey = y0 + Math.sin(a) * l * 0.55;
      t += strokeP(`M${f(x)} ${f(y0)}Q${f(x + sd * l * 0.5)} ${f(y0 - 2)} ${f(ex)} ${f(ey)}`, C.trunk, (5 - i * 0.7) * s);
      if (m === 'winter') t += strokeP(`M${f(x + sd * l * 0.25)} ${f(y0 - 3.5)}Q${f(x + sd * l * 0.55)} ${f(y0 - 5.5)} ${f(ex - sd * 2)} ${f(ey - 3.5)}`, C.snow, 3.2 * s);
      clumps.push([x + sd * l * 0.72, ey - 6 * s, (24 - i * 2.4) * s]);
    }
  });
  clumps.push([x, top + 12, 20 * s]);
  if (m !== 'winter') {
    for (const [cx, cy, r] of clumps) t += ell(cx + 2, cy + 3, r * 1.15, r * 0.7, C.crownSh);
    for (const [cx, cy, r] of clumps) t += ell(cx, cy - 1, r, r * 0.6, C.crown) + ell(cx - r * 0.3, cy - r * 0.28, r * 0.5, r * 0.22, mix(C.crown, C.rim, 0.45));
    // fan leaves along the clump edges (the ginkgo signature)
    for (const [cx, cy, r] of clumps) for (let k = 0; k < 5; k++) { const a = -2.6 + k * 1.05; t += fan(cx + Math.cos(a) * r * 0.95, cy + Math.sin(a) * r * 0.55, 6.5 * s, (a + Math.PI / 2) * 57.3 + (r0() - 0.5) * 30, k % 2 ? C.crownSh : C.crown); }
  } else {
    for (const [cx, cy, r] of clumps.slice(-3)) t += ell(cx, cy + 2, r * 0.5, r * 0.18, C.snow);
  }
  return t;
}
function blossom(x, y, s, C, rot = 0) {   // a magnolia tulip-cup: three petals + a soft inner glow
  const tr = ` transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)}) scale(${f(s)})"`;
  return `<g${tr}>` + P('M0 2C-9 0 -11 -10 -7 -16C-4 -12 -2 -6 0 2Z', C.bloomSh) + P('M0 2C9 0 11 -10 7 -16C4 -12 2 -6 0 2Z', C.bloomSh)
    + P('M0 3C-6 -2 -6 -14 0 -19C6 -14 6 -2 0 3Z', C.bloom) + P('M-2 -10C-2 -14 -1 -16 0 -17', 'none', ` stroke="${C.bloomLt}" stroke-width="2" stroke-linecap="round"`) + '</g>';
}
function magnolia(x, B, s, C, m, r0) {
  const base = B - 30;
  const blobs = [[-34, -26, 26], [0, -42, 32], [34, -28, 26], [-16, -16, 24], [20, -14, 24]];
  let t = '';
  t += strokeP(`M${f(x)} ${f(base)}l${f(-6 * s)} ${f(-30 * s)}M${f(x)} ${f(base)}l${f(8 * s)} ${f(-28 * s)}`, C.trunk, 4 * s);
  for (const [dx, dy, r] of blobs) t += circ(x + dx * s, base + dy * s, r * s, C.bushSh);
  for (const [dx, dy, r] of blobs) t += circ(x + dx * s - 3 * s, base + dy * s - 4 * s, r * 0.82 * s, C.bush);
  for (const [dx, dy, r] of blobs.slice(0, 3)) t += ell(x + dx * s - r * 0.35 * s, base + dy * s - r * 0.45 * s, r * 0.35 * s, r * 0.16 * s, mix(C.bush, C.rim, 0.4));
  // leaves: a few pointed ovals on the outline
  for (let k = 0; k < 8; k++) { const a = -Math.PI + k * Math.PI / 7, bx = x + Math.cos(a) * 52 * s, by = base - 26 * s + Math.sin(a) * 34 * s; t += P(blade(bx, by, a, 14 * s, 0, 4.5 * s, 0, 8).d, k % 2 ? C.bushSh : C.bush); }
  if (m === 'spring') { const spots = [[-36, -40], [-4, -62], [26, -50], [44, -26], [-20, -22], [8, -30], [-48, -18], [30, -10]]; spots.forEach(([dx, dy], i) => { t += blossom(x + dx * s, base + dy * s, 0.95 * s, C, (r0() - 0.5) * 40); }); }
  if (m === 'summer') for (const [dx, dy] of [[-22, -50], [30, -36], [-40, -20]]) t += blossom(x + dx * s, base + dy * s, 0.8 * s, C, (r0() - 0.5) * 30);
  if (m === 'autumn') for (const [dx, dy, a] of [[-24, -52, -30], [22, -44, 20], [-42, -26, -60], [8, -24, 40], [40, -22, 70]]) t += P(blade(x + dx * s, base + dy * s, a / 57.3 - 1.57, 13 * s, 0, 4 * s, 0, 8).d, C.bloom);
  if (m === 'winter') {
    t += P(`M${f(x - 58 * s)} ${f(base - 24 * s)}C${f(x - 56 * s)} ${f(base - 62 * s)} ${f(x - 20 * s)} ${f(base - 84 * s)} ${f(x + 4 * s)} ${f(base - 76 * s)}C${f(x + 34 * s)} ${f(base - 74 * s)} ${f(x + 62 * s)} ${f(base - 54 * s)} ${f(x + 58 * s)} ${f(base - 26 * s)}Q${f(x + 44 * s)} ${f(base - 36 * s)} ${f(x + 30 * s)} ${f(base - 34 * s)}Q${f(x + 14 * s)} ${f(base - 46 * s)} ${f(x - 4 * s)} ${f(base - 38 * s)}Q${f(x - 24 * s)} ${f(base - 44 * s)} ${f(x - 36 * s)} ${f(base - 32 * s)}Q${f(x - 48 * s)} ${f(base - 34 * s)} ${f(x - 58 * s)} ${f(base - 24 * s)}Z`, C.snow);
    for (const [dx, dy] of [[-30, -30], [20, -26], [44, -18]]) t += ell(x + dx * s, base + dy * s, 2.8 * s, 4.5 * s, C.bloomSh);
  }
  return t;
}
function bones(x, B, C, m) {   // a friendly, half-buried rib arch + a big round-ended bone poking out of the bank
  const base = B - 34; let t = '';
  for (const [dx, r] of [[-44, 30], [-14, 38], [18, 34], [46, 24]]) t += strokeP(`M${f(x + dx - r * 0.55)} ${f(base + 6)}Q${f(x + dx - r * 0.5)} ${f(base - r * 1.2)} ${f(x + dx + r * 0.25)} ${f(base - r * 1.05)}Q${f(x + dx + r * 0.6)} ${f(base - r * 0.9)} ${f(x + dx + r * 0.5)} ${f(base + 6)}`, C.boneSh, 11) + strokeP(`M${f(x + dx - r * 0.55)} ${f(base + 6)}Q${f(x + dx - r * 0.5)} ${f(base - r * 1.2)} ${f(x + dx + r * 0.25)} ${f(base - r * 1.05)}Q${f(x + dx + r * 0.6)} ${f(base - r * 0.9)} ${f(x + dx + r * 0.5)} ${f(base + 6)}`, C.bone, 7.5);
  // spine along the top
  t += strokeP(`M${f(x - 70)} ${f(base - 14)}Q${f(x - 20)} ${f(base - 46)} ${f(x + 64)} ${f(base - 20)}`, C.boneSh, 8) + strokeP(`M${f(x - 70)} ${f(base - 14)}Q${f(x - 20)} ${f(base - 46)} ${f(x + 64)} ${f(base - 20)}`, C.bone, 5);
  if (m === 'winter') t += strokeP(`M${f(x - 60)} ${f(base - 22)}Q${f(x - 20)} ${f(base - 50)} ${f(x + 50)} ${f(base - 30)}`, C.snow, 4);
  return t;
}
function bigBone(x, y, rot, s, C) {
  const tr = ` transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)}) scale(${f(s)})"`;
  const shape = (col, k = 1) => `<g${tr}>` + rect(-34 * k, -6 * k, 68 * k, 12 * k, col, 6 * k) + circ(-34, -7, 9 * k, col) + circ(-34, 7, 9 * k, col) + circ(34, -7, 9 * k, col) + circ(34, 7, 9 * k, col) + '</g>';
  return shape(C.boneSh, 1.12) + shape(C.bone) + `<g${tr}>` + strokeP('M-22 -2H22', mix(C.bone, '#FFFFFF', 0.5), 3) + '</g>';
}
function mid(m) {
  const B = 360, C = pal('mid1', m), Cb = pal('mid0', m), Cf = pal('mid2', m);
  let o = '', defs = '';
  // 1. back meadow hills — opaque from MID_OPAQUE
  const hb = wave([[10, 2, 1.1], [7, 3, 0.2], [3, 7, 2.0]]), hc = wave([[8, 3, 2.6], [5, 5, 0.9], [2, 11, 0.3]]);
  o += P(bandD(x => 238 + hb(x), B), Cb.meadow);
  o += strokeP(line(Array.from({ length: 201 }, (_, i) => [i * 6, 240 + hb(i * 6)])), mix(Cb.meadow, Cb.rim, 0.5), 4, ' opacity="0.8"');
  const C1h = pal('mid1', m);
  o += P(bandD(x => 272 + hc(x), B), mix(Cb.meadowSh, C1h.meadowSh, 0.5));
  o += strokeP(line(Array.from({ length: 201 }, (_, i) => [i * 6, 274 + hc(i * 6)])), mix(Cb.meadow, Cb.rim, 0.4), 3.5, ' opacity="0.7"');
  // 2. ginkgo trees, tree ferns, cycads
  const r0 = rng(41);
  for (const g of GINKGOS) o += wrap(g.x, 80 * g.s, X => ginkgo(X, B, g.h, g.s, C, m, rng(Math.round(g.x))));
  for (const t of MID_FERNS) o += wrap(t.x, 110 * t.s, X => treeFern(X, B - 30, t.h, t.s, C, m, true));
  // 3. rocks + the fossil bones in the bank
  o += wrap(1095, 50, X => bigBone(X, B - 50, -24, 0.9, C));
  for (const R of ROCKS.slice(0, 2)) o += wrap(R.x, R.w / 2 + 4, X => rockShape(X, B - 28, R.w, R.h, C, m, C.rim));
  // 4. cycads + magnolia bushes (a step closer)
  for (const c of MID_CYCADS) o += wrap(c.x, 70 * c.s, X => cycad(X, B - 30, c.s, Cf, m, true));
  for (const g of MAGNOLIAS) o += wrap(g.x, 64 * g.s, X => magnolia(X, B, g.s, Cf, m, r0));
  for (const R of ROCKS.slice(2)) o += wrap(R.x, R.w / 2 + 4, X => rockShape(X, B - 24, R.w, R.h, Cf, m, Cf.rim));
  // 5. front fern / grass band (a step closer), with rims
  const hf = wave([[6, 2, 0.6], [4, 6, 1.9], [2, 13, 0.4]]), rf = rng(77);
  o += P(bandD(x => 318 + hf(x), B), Cf.meadowSh);
  o += strokeP(line(Array.from({ length: 201 }, (_, i) => [i * 6, 320 + hf(i * 6)])), mix(Cf.meadowSh, Cf.rim, 0.4), 3.5, ' opacity="0.85"');
  for (let x = 0; x < W; x += 100) {
    const xx = x + rf() * 40, rr = 20 + rf() * 12, yy = 324 + hf(xx);
    o += wrap(xx, rr + 6, X => circ(X - rr * 0.12, yy - rr * 0.16, rr, mix(Cf.meadowSh, Cf.rim, 0.3)) + circ(X, yy, rr, Cf.meadowSh));
  }
  const fernTuft = (x, s) => { let t = ''; for (let i = 0; i < 6; i++) { const a = -Math.PI + 0.45 + i * (Math.PI - 0.9) / 5, b = blade(x, B - 30, a, (40 + (i % 3) * 10) * s, 16 * s, 8 * s, 0.5, 18, (a < -Math.PI / 2 ? -0.4 : 0.4)); t += P(b.d, i % 2 ? Cf.fern : Cf.fernSh); if (m === 'winter') t += strokeP(line(b.spine.slice(2, 10).map(p => [p[0], p[1] - 2])), Cf.snow, 3); } return t; };
  o += wrap(690, 90, X => bones(X, B + 6, Cf, m));
  for (const [x, s] of [[120, 1], [520, 0.9], [610, 0.8], [790, 0.9], [1010, 1]]) o += wrap(x, 60 * s, X => fernTuft(X, s));
  // 6. a soft haze over the back, strongest in autumn (golden air) and winter
  const mistA = { spring: 0.24, summer: 0.12, autumn: 0.22, winter: 0.28 }[m];
  defs += lg('mm', 0, 0, 0, 1, [[0, HAZE[m], 0], [0.6, HAZE[m], mistA], [1, HAZE[m], mistA * 0.5]]);
  o += rect(0, 250, W, 110, 'url(#mm)');
  return svg(W, 360, o, defs);
}

// ---------------- GROUND: valley floor — grass (or snow) edge over warm sand (0 0 1200 260) ----------------
const TUFTS = [40, 132, 214, 300, 388, 470, 548, 640, 712, 800, 884, 968, 1046, 1130];
const PEBBLES = [[180, 120, 9], [196, 126, 5], [520, 150, 11], [840, 118, 8], [950, 162, 10], [1150, 136, 7], [380, 196, 9], [70, 170, 7], [700, 214, 8]];
const AMMONITES = [{ x: 610, y: 120, r: 13 }, { x: 1010, y: 200, r: 10 }, { x: 260, y: 208, r: 9 }];
function ground(m) {
  const C = pal('ground', m), winter = m === 'winter';
  let o = '', defs = '';
  const top = wave([[2.4, 4, 0.3], [1.4, 9, 2.0]]), te = x => 40 + top(x);
  // sand with a soft gradient into the deep
  defs += lg('soil', 0, 0, 0, 1, [[0, C.sand], [0.55, C.sandSh], [1, C.sandDeep]]);
  o += P(bandD(x => te(x) + 12, 260), 'url(#soil)');
  // strata streaks (period divides W)
  for (let x = 0; x < W; x += 150) o += rect(x + 20, 150 + (x % 300 ? 0 : 18), 70, 4, C.sandSh, 2, ' opacity="0.8"') + rect(x + 95, 196 + (x % 300 ? 12 : 0), 46, 4, C.sandDeep, 2, ' opacity="0.6"');
  // pebbles + little ammonite prints + a tiny bone
  for (const [x, y, r] of PEBBLES) o += wrap(x, r + 2, X => ell(X, y + 2, r, r * 0.62, C.sandDeep, ' opacity="0.5"') + ell(X, y, r, r * 0.64, C.pebble) + ell(X - r * 0.3, y - r * 0.25, r * 0.4, r * 0.22, mix(C.pebble, '#FFFFFF', 0.4)));
  for (const a of AMMONITES) o += wrap(a.x, a.r + 2, X => { let s = circ(X, a.y, a.r, mix(C.sandSh, C.sand, 0.3)); let d = `M${f(X)} ${f(a.y)}`; for (let i = 0; i <= 30; i++) { const t = i / 30 * 2.6 * Math.PI, rr = a.r * 0.15 + a.r * 0.75 * i / 30; d += `L${f(X + Math.cos(t) * rr)} ${f(a.y + Math.sin(t) * rr)}`; } return s + strokeP(d, C.sandDeep, 1.6, ' opacity="0.8"'); });
  o += wrap(430, 20, X => bigBone(X, 150, 12, 0.32, C));
  // the floor edge: grass band (or a thick soft snow blanket)
  const mb = wave([[4, 5, 1.2], [3, 12, 0.4], [2, 19, 2.2]]);
  const edge = (y0, dy, depth) => `M0 ${f(te(0) + y0)}` + Array.from({ length: 201 }, (_, i) => { const x = i * 6; return `L${f(x)} ${f(te(x) + y0)}`; }).join('') + Array.from({ length: 201 }, (_, i) => { const x = W - i * 6; return `L${f(x)} ${f(te(x) + depth + mb(x) * dy)}`; }).join('') + 'Z';
  const band = winter ? C.snow : C.meadow, bandSh = winter ? C.snowSh : C.meadowSh, bandHi = winter ? '#FFFFFF' : C.meadowLt;
  o += P(edge(winter ? -2 : 0, 1, winter ? 30 : 22), bandSh);
  o += P(edge(winter ? -2 : 0, 0.6, winter ? 22 : 15), band);
  o += strokeP(line(Array.from({ length: 201 }, (_, i) => [i * 6, te(i * 6) + (winter ? 1 : 3)])), mix(bandHi, C.rim, 0.3), 3, ' opacity="0.9"');
  if (winter) { // soft snow lumps on the edge + blue shadows
    const r = rng(9);
    for (let x = 30; x < W; x += 90) { const xx = x + r() * 30, rr = 14 + r() * 10; o += wrap(xx, rr, X => ell(X + 3, te(xx) + 4, rr, rr * 0.5, C.snowSh) + ell(X, te(xx) + 1, rr, rr * 0.48, C.snow)); }
  }
  // grass tufts on the edge (winter: little frosty tips poking out of the snow)
  const r = rng(3);
  for (const x of TUFTS) {
    const s = 0.8 + r() * 0.5, y = te(x) + 4;
    o += wrap(x, 30, X => { let t = ''; for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.34; t += P(blade(X + (i - 2) * 4 * s, y, a, (winter ? 10 : 16 + (i % 2 ? 0 : 6)) * s, 2, 3 * s, 0, 8, (i - 2) * 0.25).d, i % 2 ? C.grass : C.grassLt); } return t; });
  }
  // season details on the grass
  const rd = rng(17);
  if (m === 'spring') for (let i = 0; i < 16; i++) { const x = 30 + i * 74 + rd() * 30, y = te(x) + 8 + rd() * 8, c = i % 3 ? '#FFFFFF' : '#F6C4D6'; o += wrap(x, 8, X => { let s = ''; for (let k = 0; k < 5; k++) { const a = k * 1.2566 - 1.57; s += circ(X + Math.cos(a) * 3.4, y + Math.sin(a) * 3.4, 2.8, c); } return s + circ(X, y, 1.8, '#F4D46A'); }); }
  if (m === 'summer') for (let i = 0; i < 12; i++) { const x = 50 + i * 98 + rd() * 30, y = te(x) + 9 + rd() * 6; o += wrap(x, 6, X => circ(X, y, 3, '#F2DA7A') + circ(X, y, 1.4, '#E3B85A')); }
  if (m === 'autumn') for (let i = 0; i < 26; i++) { const x = 20 + i * 46 + rd() * 26, y = te(x) + 6 + rd() * 12, rot = (rd() - 0.5) * 140; const col = i % 3 === 0 ? '#E2A64A' : i % 3 === 1 ? '#EDC45A' : '#C9804A'; o += wrap(x, 8, X => fan(X, y + 5, 6.5, rot, col)); }
  if (winter) for (let i = 0; i < 14; i++) { const x = 40 + i * 84 + rd() * 30, y = te(x) + 12 + rd() * 6; o += wrap(x, 6, X => circ(X, y, 1.6, '#FFFFFF') + circ(X + 4, y - 2, 1, '#FFFFFF')); }
  return svg(W, 260, o, defs);
}
const GROUND_FILL = Object.fromEntries(MOODS.map(m => [m, pal('ground', m).sandDeep]));

// ---------------- sky props ----------------
function sun() {
  const defs = rg('sg', [[0, '#FFF7DA', 0.85], [0.5, '#FFE9A8', 0.35], [1, '#FFE9A8', 0]]);
  let o = circ(100, 100, 98, 'url(#sg)');
  for (let i = 0; i < 12; i++) o += `<rect x="95" y="14" width="10" height="${i % 2 ? 18 : 24}" rx="5" fill="#FFE59A" opacity="0.9" transform="rotate(${i * 30 + 15} 100 100)"/>`;
  o += circ(100, 100, 54, '#F6C95E') + circ(100, 100, 50, '#FFDF7E');
  o += `<path d="M146 112a50 50 0 0 1-78 26a54 54 0 0 0 78-26Z" fill="#F8CF66"/>`;
  o += ell(82, 80, 15, 9, '#FFF2C4', ' transform="rotate(-35 82 80)"');
  return svg(200, 200, o, defs);
}
function moon() {
  let defs = rg('mg', [[0, '#E6F0FF', 0.5], [0.55, '#C9DAF5', 0.16], [1, '#C9DAF5', 0]]);
  let o = circ(100, 100, 98, 'url(#mg)');
  defs += '<mask id="cr" maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="200"><rect width="200" height="200" fill="#000"/>'
    + circ(96, 100, 58, '#FFF') + circ(128, 84, 50, '#000') + '</mask>';
  o += '<g mask="url(#cr)">' + circ(96, 100, 58, '#F2EBCF') + circ(90, 106, 50, '#FBF6E2') + circ(66, 96, 6, '#E8DFBE') + circ(76, 128, 4.5, '#E8DFBE') + circ(58, 120, 3, '#E8DFBE') + circ(98, 146, 3.5, '#E8DFBE') + '</g>';
  return svg(200, 200, o, defs);
}
function cloudShape(blobs, base, body, shade, hi) {
  const g = (dy, col) => blobs.map(([x, y, r]) => circ(x, y + dy, r, col)).join('') + rect(base[0], base[1] + dy, base[2], base[3], col, base[3] / 2);
  return g(7, shade) + g(0, body) + blobs.slice(0, 2).map(([x, y, r]) => ell(x - r * 0.25, y - r * 0.35, r * 0.45, r * 0.25, hi)).join('');
}
const CLOUDS = [
  [[[95, 92, 38], [150, 70, 52], [210, 90, 38]], [50, 90, 210, 44]],
  [[[80, 96, 32], [128, 76, 42], [180, 66, 46], [232, 94, 32]], [46, 92, 214, 38]],
  [[[118, 86, 40], [172, 82, 44]], [70, 88, 150, 40]],
];
const cloud = i => svg(300, 160, cloudShape(CLOUDS[i][0], CLOUDS[i][1], '#FFFFFF', '#E6E9EE', '#FFFFFF'));

// Bao's boulder (env/log.svg keeps its name): a round, slightly flattened slate-grey rock — cooler than the sand-grey stones
// of the dig site so the two never read as the same object. Seat top centre (160, 34) (flat x 116..204), bottom y ≈ 130.
function log() {
  const ol = '#3A2E2A', rock = '#A3ABAE', rockSh = '#868F93', rockDk = '#727B80', rockLt = '#C8CED0', moss = '#9CC27A', mossSh = '#7EA662';
  let o = ell(162, 130, 128, 8, '#2E2A22', ' opacity="0.2"');
  const body = 'M160 34C206 33 252 42 270 76C284 104 266 128 230 129H92C54 128 36 106 48 78C62 44 112 35 160 34Z';
  o += P(body, ol, ` stroke="${ol}" stroke-width="8" stroke-linejoin="round"`);
  o += P(body, rock);
  o += P('M52 96C70 112 120 118 170 116C220 114 256 104 274 90C276 112 258 128 230 129H92C64 128 50 116 52 96Z', rockSh);
  o += P('M214 40C246 50 268 66 272 92C262 74 244 58 214 48Z', rockSh, ' opacity="0.7"');
  // a flat seat with a soft top light + highlights
  o += P('M98 42C120 36 200 35 226 42C200 46 124 47 98 42Z', rockLt);
  o += ell(84, 62, 18, 8, mix(rockLt, '#FFFFFF', 0.3), ' transform="rotate(-24 84 62)"');
  // cracks and speckles
  o += strokeP('M206 70l12 10l-4 12l10 8', rockDk, 3) + strokeP('M96 84l-8 10l6 8', rockDk, 3);
  for (const [x, y, r] of [[128, 72, 3], [150, 92, 2.4], [186, 66, 2.6], [236, 98, 2.2], [76, 104, 2.2], [112, 106, 2.8], [200, 104, 2.4]]) o += circ(x, y, r, rockDk, ' opacity="0.6"');
  // a little moss cushion on the left shoulder and a fern sprout on the right
  o += P('M56 70C60 54 78 44 96 42C92 50 86 52 80 58C72 58 66 66 56 70Z', mossSh) + P('M58 66C64 54 78 46 94 43C88 50 82 52 76 56C70 56 64 62 58 66Z', moss);
  o += P(blade(252, 58, -1.95, 28, 4, 4.4, 0.55, 12).d, mossSh) + P(blade(256, 58, -1.25, 24, 4, 4, 0.55, 12).d, moss);
  // a pebble at its foot
  o += ell(290, 124, 14, 8, ol) + ell(290, 123, 11.5, 6, rock) + ell(287, 121, 4, 2, rockLt);
  return svg(320, 140, o);
}

// ---------------- particles (0 0 32 32; dragonfly_s 0 0 64 64) ----------------
const S = b => svg(32, 32, b);
const PARTICLES = {
  // magnolia petals: a long spoon-shaped petal, pink at the base fading to white (a) / white with a pink blush (b)
  petal_a: () => svg(32, 32, `<path d="M16 2C24 6 26 18 21 26Q16 31 11 26C6 18 8 6 16 2Z" fill="url(#pa)" stroke="#E08AAE" stroke-width="1.3"/><path d="M16 27V11" stroke="#F3B6CC" stroke-width="1.2" stroke-linecap="round"/><path d="M12 9Q14 5 17 5" stroke="#FFFFFF" stroke-width="1.8" fill="none" stroke-linecap="round"/>`, lg('pa', 0, 0, 0, 1, [[0, '#FFF4F7'], [0.55, '#F8C4D8'], [1, '#EC94B8']])),
  petal_b: () => svg(32, 32, `<path d="M6 24C3 14 9 4 18 3Q26 3 27 10C28 18 20 26 12 28Q8 28 6 24Z" fill="url(#pb)" stroke="#E2A6BC" stroke-width="1.3"/><path d="M9 24Q15 15 23 8" stroke="#FFFFFF" stroke-width="1.8" fill="none" stroke-linecap="round"/>`, lg('pb', 0, 1, 1, 0, [[0, '#F4AECA'], [0.45, '#FCE6EE'], [1, '#FFFFFF']])),
  // golden ginkgo fan leaves (a: gold, b: amber), stem down-left
  leaf_a: () => S(`<g transform="translate(16 27) rotate(-14)"><path d="${fanD(15)}" fill="#F2C552" stroke="#C99632" stroke-width="1.5" stroke-linejoin="round"/><path d="M0 0L-8 -10M0 0L-3 -12M0 0L3 -12M0 0L8 -10" stroke="#D9A83E" stroke-width="1.1" stroke-linecap="round"/><path d="M-9 -11Q-5 -15 -1 -14" stroke="#FBE6A2" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M0 0L-2 5" stroke="#B9862E" stroke-width="1.8" stroke-linecap="round"/></g>`),
  leaf_b: () => S(`<g transform="translate(16 27) rotate(18)"><path d="${fanD(14)}" fill="#E9A445" stroke="#B87628" stroke-width="1.5" stroke-linejoin="round"/><path d="M0 0L-7 -10M0 0L-2.5 -11M0 0L2.5 -11M0 0L7 -10" stroke="#CF8C34" stroke-width="1.1" stroke-linecap="round"/><path d="M-8 -10Q-4 -14 0 -13" stroke="#F6CF8C" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M0 0L1 5" stroke="#A86A24" stroke-width="1.8" stroke-linecap="round"/></g>`),
  // a soft snowflake: a glow disc + a six-armed crystal with a pale blue edge so it reads on a pale winter sky
  snow: () => svg(32, 32, circ(16, 16, 15, 'url(#sn)') + [0, 60, 120].map(a => `<g transform="rotate(${a} 16 16)"><path d="M16 5V27M16 9L13 6.5M16 9L19 6.5M16 23L13 25.5M16 23L19 25.5" stroke="#9DB6D2" stroke-width="3.4" stroke-linecap="round" fill="none"/><path d="M16 5V27M16 9L13 6.5M16 9L19 6.5M16 23L13 25.5M16 23L19 25.5" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" fill="none"/></g>`).join('') + circ(16, 16, 3, '#FFFFFF'), rg('sn', [[0, '#FFFFFF', 0.85], [0.5, '#F2F7FC', 0.4], [1, '#F2F7FC', 0]])),
  pollen: () => svg(32, 32, circ(16, 16, 15, 'url(#p)') + circ(16, 16, 4.5, '#FFF6CF') + circ(14.8, 14.8, 1.6, '#FFFFFF'), rg('p', [[0, '#FFF0B0', 0.9], [0.4, '#FFE89A', 0.35], [1, '#FFE89A', 0]])),
  firefly: () => svg(32, 32, circ(16, 16, 16, 'url(#ff)') + circ(16, 16, 5.5, '#E9FF9C') + circ(16, 16, 3, '#FBFFE0'), rg('ff', [[0, '#DDFF7A', 0.9], [0.3, '#C4F25E', 0.45], [0.7, '#B6EC5A', 0.12], [1, '#B6EC5A', 0]])),
  sparkle: () => S(circ(16, 16, 9, '#FFF7D6', ' opacity="0.5"') + `<path d="M16 2Q18 14 30 16Q18 18 16 30Q14 18 2 16Q14 14 16 2Z" fill="#FFFFFF"/>` + circ(16, 16, 3, '#FFF3C2')),
  star: () => S(`<path d="M16 3L19.8 11.2L28.4 12.2L22 18.2L23.7 27L16 22.6L8.3 27L10 18.2L3.6 12.2L12.2 11.2Z" fill="#FFE08A" stroke="#E0B54F" stroke-width="1.8" stroke-linejoin="round"/><path d="M12.5 13.5L15 9" stroke="#FFF3C6" stroke-width="2" stroke-linecap="round"/>`),
  // soft sand-coloured dust puff (the landing of a stone)
  puff: () => S(`<path d="M6 22a6 6 0 0 1 3-11a7 7 0 0 1 13-2a6 6 0 0 1 4 11a5 5 0 0 1-5 6H11a5 5 0 0 1-5-4Z" fill="#D9C29A" transform="translate(0 1.5)"/><path d="M6 22a6 6 0 0 1 3-11a7 7 0 0 1 13-2a6 6 0 0 1 4 11a5 5 0 0 1-5 6H11a5 5 0 0 1-5-4Z" fill="#EEDFC2"/>` + ell(13, 12, 3.5, 2, '#FAF2E2') + ell(21, 13, 2.2, 1.4, '#FAF2E2')),
  confetti_a: () => S(`<rect x="9" y="5" width="14" height="22" rx="3" fill="#FFFFFF" transform="rotate(18 16 16)"/><rect x="16" y="5" width="7" height="22" rx="3" fill="#E4E4E4" transform="rotate(18 16 16)"/>`),
  confetti_b: () => S(`<path d="M5 20Q10 8 16 16T27 12" stroke="#FFFFFF" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M5 22Q10 10 16 18T27 14" stroke="#E2E2E2" stroke-width="2" fill="none" stroke-linecap="round" opacity="0.8"/>`),
  // a small friendly dragonfly seen from above, flying RIGHT (flipX for left). Body centre ≈ (34, 32).
  dragonfly_s: () => {
    const wing = (cx, cy, rx, ry, rot) => ell(cx, cy, rx, ry, 'url(#dw)', ` stroke="#7FB8C8" stroke-width="1.4" transform="rotate(${rot} ${cx} ${cy})"`) + ell(cx, cy - (cy < 32 ? 2 : -2), rx * 0.45, ry * 0.5, '#FFFFFF', ` opacity="0.55" transform="rotate(${rot} ${cx} ${cy})"`);
    let o = wing(36, 17, 5.5, 14, -18) + wing(36, 47, 5.5, 14, 18) + wing(28, 19, 5, 12.5, -34) + wing(28, 45, 5, 12.5, 34);
    o += rect(5, 29.5, 26, 5, '#2E6E6A', 2.5) + rect(6, 30.4, 24.5, 3.2, '#3FA7A3', 1.6);
    for (const x of [11, 16, 21, 26]) o += rect(x, 30, 1.4, 4, '#2E6E6A', 0.6, ' opacity="0.7"');
    o += ell(37, 32, 8, 5.5, '#2E6E6A') + ell(37, 32, 6.6, 4.3, '#4DBAB2') + ell(35, 30.4, 3, 1.4, '#9EE0DA');
    o += circ(47, 32, 6, '#2E6E6A') + circ(48.5, 28.2, 3.6, '#FFFFFF') + circ(48.5, 35.8, 3.6, '#FFFFFF') + circ(49.4, 28.4, 1.9, '#3A2E2A') + circ(49.4, 35.6, 1.9, '#3A2E2A') + circ(49.9, 27.8, 0.7, '#FFFFFF') + circ(49.9, 35, 0.7, '#FFFFFF');
    return svg(64, 64, o, lg('dw', 0, 0, 1, 1, [[0, '#E6F7FB', 0.85], [1, '#B8E2EC', 0.6]]));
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
  // remove the old jungle files (env/ and particles/ are owned by this generator)
  const old = [];
  for (const s of ['morning', 'noon', 'sunset', 'night']) for (const l of ['far', 'mid', 'ground']) old.push(path.join(env, `${l}_${s}.svg`));
  let removed = 0; for (const p of old) if (fs.existsSync(p)) { fs.unlinkSync(p); removed++; }
  console.log('env:', Object.keys(out).map(n => `${n} ${(out[n].length / 1024).toFixed(1)}k`).join(', '));
  console.log('particles:', Object.keys(PARTICLES).join(', ')); console.log('removed old files:', removed);
}
if (require.main === module) main();
module.exports = { MOODS, GROUND_FILL, HAZE, MID_OPAQUE };
