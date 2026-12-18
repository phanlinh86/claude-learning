// Tutu's Mushroom Band: BACK-GARDEN environment + particle art generator (100 % original, hand-laid flat SVG; DESIGN §T.3/T.4).
// The whole scene is OUTDOORS (no window clip): render.js paints the sky, sun, clouds and rainbow full-bleed, then these layers.
// Writes game/assets/default/env/{far,mid,ground}_{sunny,breezy,rain,rainbow}.svg, env/{sun,cloud_a,cloud_b,rainbow}.svg and
// game/assets/default/particles/*.svg (mote = pollen, glint = sun glint, leaf = green-gold leaf, petal = small pink petal,
// drop = outdoor rain streak, splash = water splash crown, drip = a water bead, dust = moss / pollen puff, sparkle, star, dot,
// note, confetti_a/b, firefly = a twinkle, butterfly; mist, drift, flake, ember kept harmless for old emitters).
// Usage: node tools/art_env.js        Preview scenes + seam proof + recipe: node tools/env_scenes.js   Invariant: node tools/check_garden.js
//
// Tiling: every layer is 1200 wide. Every shape that crosses x = 0 / 1200 is drawn twice (`both`) and repeating patterns use
// periods that divide 1200, so both edges match pixel for pixel (docs/art/env_seams.png).
// Colour rule: calm sage / olive / cream, muted brick — never an answer colour (red, blue, yellow, green, orange, purple, pink)
// as a big area; flowers are small and pastel.
//
// Layer anchors (env_scenes.js / render.js envLayout() has the screen maths):
//   far    0 0 1200 480 : hills, a soft tree line, the cottage (x 780: round gable window, chimney, muted brick tiled roof; its
//                         windows glow warm in the rain), a washing line (breezy). Transparent above the hills; the meadow from
//                         FAR_BASE 440 down is opaque (render puts the lawn line E.lawnY on FAR_BASE; the lawn fill covers below).
//   mid    0 0 1200 300 : the picket fence + rounded hedge, garden shed, rain barrel, hollyhocks, sunflowers, a wheelbarrow and the
//                         FLOWER BED (x BED_X 900, butterflies start at y BED_Y 222). Fence base MID_BASE 250 = the lawn line;
//                         below it only grass tufts + shadows (the lawn fill is drawn by render.js in LAWN colours).
//   ground 0 0 1200 600 : the lawn in front (transparent over the lawn fill): tufts, clover, daisies, stepping stones; rain:
//                         puddles. Bottom-anchored at the screen bottom; render crops it at E.ground.crop (just under the fence).
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const W = 1200;
const MOODS = ['sunny', 'breezy', 'rain', 'rainbow'];
const FAR_H = 480, FAR_BASE = 440, MID_H = 300, MID_BASE = 250, GROUND_H = 600, BED_X = 900, BED_Y = 222;
const f = n => (Math.round(n * 10) / 10).toString();
const T = (s, ...v) => s.reduce((a, str, i) => a + str + (i < v.length ? (typeof v[i] === 'number' ? f(v[i]) : v[i]) : ''), '');

// ---------------- helpers ----------------
const hex = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
const mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase();
const P = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const R = (x, y, w, h, fill, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}"${extra}/>`;
const C = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${extra}/>`;
const E = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${extra}/>`;
const S = (d, col, w, extra = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const OL = (col, w) => ` stroke="${col}" stroke-width="${f(w)}" stroke-linejoin="round" stroke-linecap="round"`;
const op = a => ` opacity="${f(a * 100) / 100}"`;
const poly = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z';
const stops = s => s.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a !== 1 ? ` stop-opacity="${a}"` : ''}/>`).join('');
const rg = (id, s, extra = '') => `<radialGradient id="${id}"${extra}>${stops(s)}</radialGradient>`;
const lg = (id, s, extra = '') => `<linearGradient id="${id}"${extra}>${stops(s)}</linearGradient>`;
const V = ' x1="0" y1="0" x2="0" y2="1"';
function svg(w, h, body, defs = '', comment = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${comment ? `<!-- ${comment} -->` : ''}${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
}
/** draw fn(x) and its wrapped copy when the shape (half width `half`) crosses a tile edge */
const both = (fn, x, half) => fn(x) + (x + half > W ? fn(x - W) : '') + (x - half < 0 ? fn(x + W) : '');
const arc = (cx, cy, r, a0, a1) => { const p = a => [cx + r * Math.cos(a), cy + r * Math.sin(a)]; const [x0, y0] = p(a0), [x1, y1] = p(a1); return T`M${x0} ${y0}A${r} ${r} 0 ${Math.abs(a1 - a0) > Math.PI ? 1 : 0} 1 ${x1} ${y1}`; };
const D2R = Math.PI / 180;
function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function star4(cx, cy, r, k = 0.18) { return T`M${cx} ${cy - r}Q${cx + r * k} ${cy - r * k} ${cx + r} ${cy}Q${cx + r * k} ${cy + r * k} ${cx} ${cy + r}Q${cx - r * k} ${cy + r * k} ${cx - r} ${cy}Q${cx - r * k} ${cy - r * k} ${cx} ${cy - r}Z`; }
function star5(cx, cy, r, ri = 0.48, rot = -90) { const pts = []; for (let k = 0; k < 10; k++) { const a = (rot + k * 36) * D2R, rr = k % 2 ? r * ri : r; pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]); } return poly(pts); }
/** a group transform: rotate / skew about a base point */
const lean = (x, y, deg, body) => deg ? `<g transform="rotate(${f(deg)} ${f(x)} ${f(y)})">${body}</g>` : body;
const skew = (x, y, deg, body) => deg ? `<g transform="translate(${f(x)} ${f(y)}) skewX(${f(deg)}) translate(${f(-x)} ${f(-y)})">${body}</g>` : body;
/** a tileable ridge: y(x) = base + Σ a·sin(2π x / p + ph) (p divides 1200), closed down to yb */
function ridge(base, comps, yb) {
  const pts = [];
  for (let x = 0; x <= W; x += 10) { let y = base; for (const [a, p, ph] of comps) y += a * Math.sin(2 * Math.PI * x / p + ph); pts.push([x, y]); }
  return 'M0 ' + f(yb) + 'L' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L') + 'L' + W + ' ' + f(yb) + 'Z';
}
const ridgeY = (x, base, comps) => { let y = base; for (const [a, p, ph] of comps) y += a * Math.sin(2 * Math.PI * x / p + ph); return y; };

// ---------------- palettes ----------------
// sky gradients (identical to the weather's §0.4 skies; render.js RECIPE SKY mirrors these)
const SKY = { sunny: [[0, '#8FD3F5'], [0.45, '#B9E5F9'], [1, '#E6F7FF']], breezy: [[0, '#A9C9E6'], [0.45, '#C9DDF0'], [1, '#EAF2FA']],
  rain: [[0, '#8C9DB4'], [0.45, '#AAB8CA'], [1, '#C9D4E2']], rainbow: [[0, '#9FD8F2'], [0.45, '#C8EAF8'], [1, '#F1FAFF']] };
const BASE = {
  hillFar: '#CFDDBA', hillFarD: '#C0D2A8', hillMid: '#B8CE97', hillMidD: '#A6C186', meadow: '#C4D69C',
  treeL: '#AECA8C', tree: '#92B577', treeD: '#789E66', treeDD: '#64885A', trunk: '#8E7257', trunkD: '#715A45',
  cottage: '#F4EAD3', cottageD: '#DECDAE', roof: '#B8705A', roofD: '#985B4A', roofL: '#CA8A73', chimney: '#B07F6E', glass: '#C7DCE2',
  frame: '#FBF7EC', door: '#9FB79C', doorD: '#81997F', line: '#9A8C78',
  fence: '#F9F5EA', fenceD: '#E2D9C5', fenceOL: '#B6A98F', hedge: '#90B373', hedgeL: '#A9C78B', hedgeD: '#769C61', hedgeDD: '#638553',
  shed: '#C9A77F', shedD: '#A98962', shedOL: '#86694B', shedRoof: '#919E98', shedRoofD: '#76837D', shedDoor: '#A6BDA5',
  stem: '#7FA266', stemD: '#678A52', leaf: '#8DB06E', holly: '#EDC5CF', hollyD: '#D2A0AE', cream: '#F7E9CB', creamD: '#E2CB9F',
  petal: '#EFCB66', petalD: '#D6AA48', disc: '#8A6642', discD: '#6C4E33',
  barrel: '#B08C65', barrelD: '#8C6C4C', band: '#77695C', water: '#B7CCD4',
  tub: '#9AAEA7', tubD: '#7A8F88', handle: '#B9906A', wheel: '#6F655A',
  soil: '#A07E60', soilD: '#83664D', edge: '#DCD4C3', edgeD: '#BEB4A1',
  lawnTop: '#C4D69C', lawnBot: '#A0BE78', tuft: '#88AA64', tuftL: '#A8C584', clover: '#8BB068', cloverD: '#739A57',
  stone: '#DDD7C8', stoneD: '#C2BAA8', stoneL: '#ECE7DC', puddle: '#BFD0DA', puddleD: '#9DB3C2',
  ol: '#8C7B64',
};
const MOODTINT = { sunny: ['#FFF0C8', 0.06], breezy: ['#E6EFEA', 0.07], rain: ['#56677A', 0.2], rainbow: ['#FFF5F0', 0.03] };
const PAL = Object.fromEntries(MOODS.map(m => [m, Object.fromEntries(Object.entries(BASE).map(([k, c]) => [k, mix(c, MOODTINT[m][0], MOODTINT[m][1])]))]));
// the lawn fill render.js draws from the lawn line (fence base) to the screen bottom: [top, bottom] (mirrored in RECIPE LAWN)
const LAWN = Object.fromEntries(MOODS.map(m => [m, [PAL[m].lawnTop, PAL[m].lawnBot]]));
// flowers stay small and pastel (never an answer colour)
const FLOWERS = ['#F3D3DE', '#E6DCF2', '#FBEBC6', '#FFFFFF', '#F6DCCB'];

// =====================================================================================================
// FAR: hills, trees, cottage, washing line
// =====================================================================================================
const HILL_BACK = [[16, 1200, 0.6], [9, 400, 1.9], [4, 240, 0.4]], HILL_MID = [[14, 600, 2.2], [8, 300, 0.9], [3, 200, 2.7]];
function roundTree(x, base, h, w, p, opt = {}) {
  const cy = base - h * 0.62, r = w * 0.5;
  let o = '';
  if (opt.shadow) o += E(x + w * 0.42, base + 2, w * 0.62, 5, p.hillMidD, op(0.7));
  o += P(T`M${x - 4} ${base}L${x - 3} ${cy + r * 0.3}L${x + 3} ${cy + r * 0.3}L${x + 4} ${base}Z`, p.trunk);
  let c = C(x - r * 0.42, cy + r * 0.22, r * 0.62, p.treeD) + C(x + r * 0.45, cy + r * 0.2, r * 0.6, p.treeD) + C(x, cy - r * 0.18, r * 0.74, p.tree) +
    C(x - r * 0.38, cy + r * 0.12, r * 0.55, p.tree) + C(x + r * 0.36, cy + r * 0.1, r * 0.52, p.tree) +
    C(x - r * 0.18, cy - r * 0.38, r * 0.4, p.treeL) + C(x + r * 0.3, cy - r * 0.08, r * 0.22, p.treeL, op(0.7));
  if (opt.dew) c += P(star4(x + r * 0.2, cy - r * 0.5, 5, 0.15), '#FFFFFF', op(0.9));
  o += opt.lean ? skew(x, base, opt.lean, c) : c;
  return o;
}
function poplar(x, base, h, p, opt = {}) {
  let o = P(T`M${x - 3} ${base}L${x - 2} ${base - h * 0.3}L${x + 2} ${base - h * 0.3}L${x + 3} ${base}Z`, p.trunk);
  let c = E(x, base - h * 0.55, h * 0.16, h * 0.45, p.treeD) + E(x - h * 0.03, base - h * 0.6, h * 0.12, h * 0.38, p.tree) + E(x - h * 0.05, base - h * 0.72, h * 0.06, h * 0.2, p.treeL, op(0.8));
  o += opt.lean ? skew(x, base, opt.lean, c) : c;
  return o;
}
function bush(x, base, w, p) {
  return C(x - w * 0.3, base - w * 0.18, w * 0.3, p.hedgeD) + C(x + w * 0.25, base - w * 0.16, w * 0.3, p.hedgeD) + C(x, base - w * 0.3, w * 0.36, p.hedge) +
    C(x - w * 0.12, base - w * 0.42, w * 0.18, p.hedgeL) + R(x - w * 0.55, base - w * 0.16, w * 1.1, w * 0.16, p.hedgeD, ' rx="4"');
}
function cottage(x, base, m, p) {
  const rain = m === 'rain';
  let o = '';
  // chimney (behind the roof) + rain: a soft smoke wisp
  o += R(x + 30, base - 152, 20, 48, p.chimney, OL(p.roofD, 2)) + R(x + 27, base - 156, 26, 8, p.roofD, ' rx="2"');
  if (rain) for (const [dx, dy, r, a] of [[2, -166, 7, 0.55], [-4, -180, 9, 0.42], [4, -197, 11, 0.3], [-2, -216, 13, 0.18]]) o += C(x + 40 + dx, base + dy, r, '#EEF1F4', op(a));
  // walls
  o += R(x - 70, base - 74, 140, 74, p.cottage, OL(p.line, 2)) + R(x + 36, base - 74, 34, 74, p.cottageD, op(0.55));
  // roof: triangle + tile rows (scallops)
  const roofPts = [[x - 86, base - 70], [x, base - 146], [x + 86, base - 70]];
  o += P(poly(roofPts), p.roof, OL(p.roofD, 2.4));
  for (let k = 1; k <= 4; k++) {
    const y = base - 70 - k * 15, hw = 86 * (1 - k * 15 / 76);
    if (hw < 10) continue;
    let d = '';
    for (let xx = x - hw + 4; xx < x + hw - 8; xx += 12) d += T`M${xx} ${y}q6 6 12 0`;
    o += S(d, p.roofD, 1.6, op(0.55));
  }
  o += P(poly([[x, base - 146], [x + 86, base - 70], [x + 60, base - 70]]), p.roofD, op(0.25));
  o += S(T`M${x - 88} ${base - 69}L${x} ${base - 148}L${x + 88} ${base - 69}`, p.roofL, 3);
  // round gable window
  const gw = rain ? '#FFD98A' : p.glass;
  if (rain) o += C(x, base - 100, 30, 'url(#warm)');
  o += C(x, base - 100, 14, p.frame, OL(p.line, 2)) + C(x, base - 100, 10, gw) + S(T`M${x - 10} ${base - 100}L${x + 10} ${base - 100}M${x} ${base - 110}L${x} ${base - 90}`, p.frame, 2.4);
  if (!rain) o += E(x - 3, base - 104, 3.5, 2, '#FFFFFF', op(0.8));
  // door (arched) + step
  o += P(T`M${x - 44} ${base}L${x - 44} ${base - 34}A12 12 0 0 1 ${x - 20} ${base - 34}L${x - 20} ${base}Z`, p.door, OL(p.doorD, 2)) + C(x - 25, base - 18, 1.8, p.line) + R(x - 48, base - 2, 32, 4, p.stoneD, ' rx="2"');
  // window + flower box
  const wy = base - 56;
  if (rain) o += C(x + 22, wy + 14, 34, 'url(#warm)');
  o += R(x + 4, wy, 36, 28, p.frame, OL(p.line, 2) + ' rx="2"') + R(x + 8, wy + 4, 28, 20, gw) + S(T`M${x + 22} ${wy + 4}L${x + 22} ${wy + 24}M${x + 8} ${wy + 14}L${x + 36} ${wy + 14}`, p.frame, 2.2) +
    R(x + 2, wy + 28, 40, 7, p.shedD, ' rx="2"') + C(x + 10, wy + 27, 3.4, FLOWERS[0]) + C(x + 19, wy + 26, 3.4, FLOWERS[2]) + C(x + 28, wy + 27, 3.4, FLOWERS[1]) + C(x + 36, wy + 26, 3, FLOWERS[0]);
  return o;
}
function washingLine(x0, x1, base, p, flap) {
  const top = base - 84, mid = (x0 + x1) / 2;
  let o = R(x0 - 3, top, 6, 84, p.trunk) + R(x1 - 3, top, 6, 84, p.trunk) + S(T`M${x0} ${top + 4}Q${mid} ${top + 16} ${x1} ${top + 4}`, '#F4F0E6', 1.6);
  const cloth = (cx, w, h, col) => { const y = top + 4 + 12 * (1 - Math.pow((cx - mid) / ((x1 - x0) / 2), 2)) - 1, s = flap;
    return P(T`M${cx - w / 2} ${y}L${cx + w / 2} ${y}Q${cx + w / 2 + 10 * s} ${y + h * 0.5} ${cx + w / 2 + 16 * s} ${y + h * 0.9}Q${cx + 4 * s} ${y + h * 1.05} ${cx - w / 2 + 12 * s} ${y + h * 0.85}Q${cx - w / 2 + 4 * s} ${y + h * 0.5} ${cx - w / 2} ${y}Z`, col, OL(mix(col, '#7F7A70', 0.35), 1.4)) +
      R(cx - w / 2 + 3, y - 3, 3, 6, p.trunkD) + R(cx + w / 2 - 6, y - 3, 3, 6, p.trunkD); };
  o += cloth(x0 + 34, 44, 38, '#DDE6EA') + cloth(mid + 6, 32, 28, '#F3E9D6') + cloth(x1 - 32, 38, 32, '#D8E3CF');
  return o;
}
function far(m) {
  const p = PAL[m], breezy = m === 'breezy', rain = m === 'rain', sunny = m === 'sunny', rb = m === 'rainbow';
  const tl = breezy ? -14 : 0;
  let o = '';
  // back hills (hazy) + their shade
  o += P(ridge(300, HILL_BACK, FAR_H), p.hillFar) + P(ridge(318, HILL_BACK, FAR_H), p.hillFarD, op(0.5));
  // a few far trees on the back ridge
  for (const x of [60, 210, 520, 640, 1010, 1100]) o += both(xx => roundTree(xx, ridgeY(xx, 300, HILL_BACK) + 8, 34, 26, { ...p, tree: p.hillMidD, treeD: mix(p.hillMidD, p.treeD, 0.4), treeL: p.hillMid, trunk: p.hillMidD }, { lean: tl * 0.6 }), x, 20);
  // mid hills
  o += P(ridge(352, HILL_MID, FAR_H), p.hillMid) + P(ridge(372, HILL_MID, FAR_H), p.hillMidD, op(0.45));
  // hedgerow lines on the mid hill (soft field edges)
  o += S('M0 404Q150 396 300 402T600 400T900 404T1200 404', p.hedgeD, 6, op(0.4));
  // tree line clusters (behind the cottage area too)
  const trees = [[40, 400, 96, 74], [100, 404, 76, 60], [300, 396, 70, 56], [350, 402, 92, 70], [560, 404, 64, 50], [960, 402, 84, 64], [1030, 398, 104, 80], [1150, 404, 70, 54]];
  for (const [x, b, h, w] of trees) o += both(xx => roundTree(xx, b, h, w, p, { lean: tl, shadow: sunny, dew: rb && x % 3 === 0 }), x, w * 0.7);
  o += both(xx => poplar(xx, 402, 120, p, { lean: tl }), 640, 20) + both(xx => poplar(xx, 404, 104, p, { lean: tl }), 672, 18);
  // breezy: a washing line on the far side
  if (breezy) o += washingLine(410, 560, 414, p, 1);
  // the cottage (+ hedge either side of it)
  o += bush(694, 416, 46, p) + bush(870, 418, 52, p);
  if (sunny) o += P(T`M710 414L866 414L930 426L760 426Z`, p.hillMidD, op(0.5));
  o += cottage(780, 416, m, p);
  o += bush(720, 420, 30, p) + bush(846, 421, 34, p);
  // front meadow band (opaque, the lawn line sits on FAR_BASE 440)
  o += P(ridge(424, [[4, 600, 0.3], [2, 200, 1.1]], FAR_H), mix(p.meadow, p.hillMid, 0.5)) + R(0, FAR_BASE - 4, W, FAR_H - FAR_BASE + 4, p.meadow);
  // rain: everything a little wetter (cooler veil over the hills)
  if (rain) o += R(0, 250, W, FAR_H - 250, '#8996A6', op(0.06));
  const defs = rain ? rg('warm', [[0, '#FFE2A0', 0.75], [0.5, '#FFE2A0', 0.25], [1, '#FFE2A0', 0]]) : '';
  return svg(W, FAR_H, o, defs, `far ${m}: hills, trees, cottage; meadow from y ${FAR_BASE}`);
}

// =====================================================================================================
// MID: fence, hedge, shed, rain barrel, hollyhocks, sunflowers, wheelbarrow, flower bed
// =====================================================================================================
function hedgeRun(x0, x1, top, p, opt = {}) {   // opt.seed: shape + texture seed (NOT x0, so a wrapped copy matches)
  const sd = opt.seed || 1;
  let o = '', back = '', front = '', hi = '';
  const n = Math.max(2, Math.round((x1 - x0) / 34));
  for (let i = 0; i <= n; i++) {
    const x = x0 + (x1 - x0) * i / n, r = 26 + 8 * Math.sin(i * 2.3 + sd), y = top + r + 6 * Math.cos(i * 1.7 + sd);
    back += C(x, y + 8, r + 3, p.hedgeD); front += C(x, y, r, p.hedge); hi += C(x - r * 0.3, y - r * 0.35, r * 0.42, p.hedgeL, op(0.85));
    if (opt.dew && i % 2) hi += P(star4(x + r * 0.2, y - r * 0.5, 4.5, 0.15), '#FFFFFF', op(0.9));
    if (opt.wet && i % 2 === 0) hi += E(x - r * 0.2, y - r * 0.55, r * 0.35, 2.5, '#FFFFFF', op(0.45));
  }
  o += back + R(x0 - 10, top + 40, x1 - x0 + 20, MID_BASE - top - 40, p.hedgeD) + front + hi;
  // leaf texture
  let d = ''; const r = rng(sd * 7919 + 3);
  for (let i = 0; i < (x1 - x0) / 9; i++) { const x = x0 + r() * (x1 - x0), y = top + 22 + r() * (MID_BASE - top - 40); d += T`M${x} ${y}q4 -4 8 0`; }
  o += S(d, p.hedgeDD, 1.6, op(0.45));
  return o;
}
function fence(p, m) {
  const wet = m === 'rain';
  let o = R(0, 194, W, 9, p.fenceD, OL(p.fenceOL, 1.4)) + R(0, 226, W, 9, p.fenceD, OL(p.fenceOL, 1.4));
  for (let k = 0; k < 40; k++) {
    const x = 15 + 30 * k;
    o += P(T`M${x - 10} ${MID_BASE}L${x - 10} 186L${x} 174L${x + 10} 186L${x + 10} ${MID_BASE}Z`, p.fence, OL(p.fenceOL, 1.6)) +
      R(x + 4, 184, 5, MID_BASE - 186, p.fenceD, op(0.7));
    if (wet) o += S(T`M${x - 5} 188L${x - 5} 214`, '#FFFFFF', 1.6, op(0.75)) + (k % 3 === 0 ? E(x - 2, 236 + (k % 2) * 6, 1.8, 2.6, '#FFFFFF', op(0.9)) : '');
  }
  return o;
}
function shed(x, p, m) {
  const b = 260, w = 128, top = b - 104, peak = 84;
  let o = '';
  if (m === 'sunny') o += P(T`M${x + w / 2} ${b}L${x + w / 2 + 60} ${b + 10}L${x - w / 2 + 50} ${b + 10}L${x - w / 2} ${b}Z`, '#000000', op(0.08));
  o += R(x - w / 2, top, w, b - top, p.shed, OL(p.shedOL, 2.2));
  let planks = ''; for (let xx = x - w / 2 + 16; xx < x + w / 2; xx += 16) planks += T`M${xx} ${top + 4}L${xx} ${b - 2}`;
  o += S(planks, p.shedD, 1.6, op(0.6)) + R(x + w / 2 - 30, top, 30, b - top, p.shedD, op(0.35));
  // roof (corrugated, overhang)
  o += P(poly([[x - w / 2 - 12, top + 6], [x, peak], [x + w / 2 + 12, top + 6]]), p.shedRoof, OL(p.shedRoofD, 2.4));
  let cor = ''; for (let k = -4; k <= 4; k++) { const xx = x + k * 14; cor += T`M${x + k * 2} ${peak + 6}L${xx * 1.0} ${top + 4}`; }
  o += S(cor, p.shedRoofD, 1.4, op(0.55));
  // door + little window with a flower pot
  o += R(x - 46, top + 30, 40, b - top - 30, p.shedDoor, OL(p.shedOL, 2) + ' rx="2"') + S(T`M${x - 44} ${top + 50}L${x - 8} ${top + 72}`, mix(p.shedDoor, p.shedOL, 0.4), 2.4) + C(x - 13, top + 66, 2.2, p.band);
  o += R(x + 10, top + 24, 34, 28, p.frame, OL(p.shedOL, 2) + ' rx="2"') + R(x + 13, top + 27, 28, 22, m === 'rain' ? '#E9D9A8' : p.glass) + S(T`M${x + 27} ${top + 27}L${x + 27} ${top + 49}`, p.frame, 2);
  o += P(T`M${x + 18} ${top + 52}L${x + 36} ${top + 52}L${x + 33} ${top + 64}L${x + 21} ${top + 64}Z`, p.roofL, OL(p.roofD, 1.4)) + C(x + 23, top + 47, 4, p.leaf) + C(x + 31, top + 46, 4.4, p.leaf) + C(x + 27, top + 42, 3, FLOWERS[0]);
  // a garden rake leaning on the side
  o += S(T`M${x + w / 2 + 14} ${b}L${x + w / 2 + 2} ${top + 4}`, p.handle, 3.4) + S(T`M${x + w / 2 - 6} ${top + 2}L${x + w / 2 + 10} ${top + 6}M${x + w / 2 - 4} ${top + 2}l-2 8M${x + w / 2 + 2} ${top + 4}l-2 8M${x + w / 2 + 8} ${top + 5}l-2 8`, p.band, 2.4);
  return o;
}
function rainBarrel(x, p, m) {
  const b = 262, h = 66, w = 50;
  let o = '';
  if (m === 'sunny') o += E(x + 24, b + 2, 34, 5, '#000000', op(0.08));
  o += P(T`M${x - w / 2} ${b - h}Q${x - w / 2 - 5} ${b - h / 2} ${x - w / 2} ${b}L${x + w / 2} ${b}Q${x + w / 2 + 5} ${b - h / 2} ${x + w / 2} ${b - h}Z`, p.barrel, OL(p.barrelD, 2.2));
  let st = ''; for (let k = -2; k <= 2; k++) st += T`M${x + k * 10} ${b - h + 4}L${x + k * 10} ${b - 2}`;
  o += S(st, p.barrelD, 1.4, op(0.55)) + S(T`M${x - w / 2 - 2} ${b - h + 14}L${x + w / 2 + 2} ${b - h + 14}M${x - w / 2 - 2} ${b - 14}L${x + w / 2 + 2} ${b - 14}`, p.band, 3.4);
  o += E(x, b - h, w / 2, 6, p.barrelD, OL(p.barrelD, 1.6)) + E(x, b - h + 1, w / 2 - 4, 4, m === 'rain' || m === 'rainbow' ? mix(p.water, '#FFFFFF', 0.2) : p.water);
  if (m === 'rain') o += E(x - 6, b - h + 1, 6, 1.8, 'none', OL('#FFFFFF', 1)) + E(x + 8, b - h + 1.5, 4, 1.2, 'none', OL('#FFFFFF', 1));
  return o;
}
function hollyhock(x, h, col, colD, p, deg) {
  const b = MID_BASE + 2;
  let o = P(T`M${x - 2} ${b}L${x - 1.4} ${b - h}L${x + 1.4} ${b - h}L${x + 2} ${b}Z`, p.stem);
  o += P(T`M${x} ${b - 10}q-24 -6 -22 -24q14 0 22 16Z`, p.leaf, OL(p.stemD, 1.2)) + P(T`M${x} ${b - 18}q22 -8 20 -26q-14 2 -20 18Z`, p.leaf, OL(p.stemD, 1.2));
  for (let k = 0; k < 7; k++) {
    const y = b - h * 0.36 - k * h * 0.1, r = 9 - k * 0.9, sx = (k % 2 ? 1 : -1) * 4;
    o += C(x + sx, y, r, col, OL(colD, 1.2)) + C(x + sx, y, r * 0.32, colD);
  }
  o += C(x, b - h + 2, 3.4, p.leaf) + C(x + 1, b - h - 3, 2.4, p.leaf);
  return lean(x, b, deg, o);
}
function sunflower(x, h, p, deg, faceDeg) {
  const b = MID_BASE + 2, hy = b - h;
  let o = P(T`M${x - 2.6} ${b}L${x - 1.8} ${hy}L${x + 1.8} ${hy}L${x + 2.6} ${b}Z`, p.stem);
  o += P(T`M${x} ${b - h * 0.35}q-26 -2 -28 -20q18 -2 28 14Z`, p.leaf, OL(p.stemD, 1.2)) + P(T`M${x} ${b - h * 0.55}q24 -4 26 -22q-16 0 -26 16Z`, p.leaf, OL(p.stemD, 1.2));
  let head = '';
  for (let k = 0; k < 14; k++) { const a = k * 360 / 14; head += `<ellipse cx="${f(x)}" cy="${f(hy - 13)}" rx="4.6" ry="9" fill="${k % 2 ? p.petalD : p.petal}" transform="rotate(${f(a)} ${f(x)} ${f(hy)})"/>`; }
  head += C(x, hy, 9.5, p.disc, OL(p.discD, 1.4)) + C(x - 2.4, hy - 2.4, 3.2, mix(p.disc, '#FFFFFF', 0.2));
  o += `<g transform="rotate(${f(faceDeg || 0)} ${f(x)} ${f(hy)})">${head}</g>`;
  return lean(x, b, deg, o);
}
function wheelbarrow(x, p, m) {
  const b = 264;
  let o = '';
  if (m === 'sunny') o += E(x + 22, b + 2, 52, 5, '#000000', op(0.08));
  o += S(T`M${x + 20} ${b - 26}L${x + 66} ${b - 16}M${x + 10} ${b - 28}L${x + 62} ${b - 22}`, p.handle, 4.2) + S(T`M${x + 30} ${b - 22}L${x + 34} ${b}`, p.wheel, 3.4);
  o += P(T`M${x - 46} ${b - 52}L${x + 34} ${b - 52}L${x + 22} ${b - 22}L${x - 30} ${b - 22}Z`, p.tub, OL(p.tubD, 2.2)) + R(x - 48, b - 56, 84, 6, p.tubD, ' rx="3"');
  // a load of soil + a little seedling
  o += P(T`M${x - 40} ${b - 54}Q${x - 6} ${b - 70} ${x + 28} ${b - 54}Z`, p.soil) + S(T`M${x - 8} ${b - 62}l0 -10`, p.stem, 2) + E(x - 12, b - 73, 5, 2.6, p.leaf) + E(x - 3, b - 74, 5, 2.6, p.leaf);
  o += C(x - 32, b - 14, 14, p.wheel) + C(x - 32, b - 14, 8, mix(p.wheel, '#FFFFFF', 0.3)) + C(x - 32, b - 14, 3, p.wheel);
  if (m === 'rain') o += E(x - 6, b - 50, 22, 1.6, '#FFFFFF', op(0.5));
  return o;
}
function flowerBed(cx, p, m) {
  const b = 262, hw = 96;
  let o = '';
  // soil mound with an edge of little stones
  o += P(T`M${cx - hw} ${b}Q${cx - hw + 10} ${b - 26} ${cx} ${b - 28}Q${cx + hw - 10} ${b - 26} ${cx + hw} ${b}Z`, m === 'rain' ? p.soilD : p.soil, OL(p.soilD, 1.6));
  let stones = ''; for (let k = 0; k <= 12; k++) { const x = cx - hw + 6 + k * (2 * hw - 12) / 12; stones += E(x, b - 2, 8.5, 5, p.edge, OL(p.edgeD, 1.2)); }
  o += stones;
  // flowers: clumps of leaves + small pastel 5-petal blooms on short stems
  const r = rng(cx * 13 + 7);
  let leaves = '', blooms = '';
  for (let k = 0; k < 15; k++) {
    const x = cx - hw + 16 + k * (2 * hw - 32) / 14 + (r() - 0.5) * 6, h = 18 + r() * 24, y = b - 18 - h * (1 - Math.abs(x - cx) / hw * 0.4);
    leaves += S(T`M${x} ${b - 12}L${x + (r() - 0.5) * 6} ${y}`, p.stem, 1.8) + E(x - 5, b - 18, 7, 3.4, p.leaf, ` transform="rotate(-25 ${f(x - 5)} ${f(b - 18)})"`) + E(x + 5, b - 20, 7, 3.4, p.leaf, ` transform="rotate(25 ${f(x + 5)} ${f(b - 20)})"`);
    const col = FLOWERS[k % FLOWERS.length], rr = 5 + r() * 2;
    let pet = ''; for (let q = 0; q < 5; q++) { const a = (q * 72 - 90) * D2R; pet += C(x + Math.cos(a) * rr * 0.62, y + Math.sin(a) * rr * 0.62, rr * 0.55, col); }
    blooms += pet + C(x, y, rr * 0.36, k % 2 ? '#F1D27E' : '#E9B98F');
    if (m === 'rainbow' && k % 4 === 1) blooms += P(star4(x + 6, y - 8, 4.5, 0.15), '#FFFFFF', op(0.95));
  }
  o += leaves + blooms;
  return o;
}
function tufts(y0, y1, n, seed, p, scale = 1) {
  const r = rng(seed); let d = '', dl = '';
  for (let i = 0; i < n; i++) {
    const x = r() * W, y = y0 + r() * (y1 - y0), s = (0.7 + r() * 0.6) * scale;
    const one = xx => T`M${xx - 5 * s} ${y}l${2 * s} ${-8 * s}M${xx} ${y}l0 ${-11 * s}M${xx + 5 * s} ${y}l${-1.5 * s} ${-8 * s}`;
    d += both(one, x, 8 * s);
    if (i % 3 === 0) dl += both(xx => T`M${xx + 2 * s} ${y + 1}l${1 * s} ${-6 * s}`, x, 8 * s);
  }
  return S(d, p.tuft, 2 * scale) + S(dl, p.tuftL, 1.6 * scale);
}
function mid(m) {
  const p = PAL[m], breezy = m === 'breezy', rb = m === 'rainbow';
  const lw = breezy ? 13 : 0;
  let o = '';
  // the hedge rises behind the fence in long rounded runs (tileable: one run crosses the tile edge)
  o += both(xx => hedgeRun(xx - 150, xx + 150, 122, p, { dew: rb, wet: m === 'rain', seed: 3 }), 1110, 170) + hedgeRun(560, 760, 132, p, { dew: rb, wet: m === 'rain', seed: 5 });
  o += fence(p, m);
  // sunny: the fence's soft shadow on the lawn
  if (m === 'sunny') o += R(0, MID_BASE, W, 8, '#000000', op(0.06));
  // hollyhocks and sunflowers along the fence
  // (every tall plant is drawn with `both`: a leaning top may cross the tile edge)
  for (const [x, h, c, cd, k] of [[150, 196, p.holly, p.hollyD, 1], [176, 164, p.cream, p.creamD, 0.8], [204, 182, p.holly, p.hollyD, 1.1], [1166, 180, p.cream, p.creamD, 1], [1194, 150, p.holly, p.hollyD, 0.9]])
    o += both(xx => hollyhock(xx, h, c, cd, p, lw * k), x, 70);
  for (const [x, h, k, face] of [[612, 208, 0.7, -10], [646, 176, 1, 8], [584, 150, 0.6, -4]]) o += both(xx => sunflower(xx, h, p, lw * k, face), x, 70);
  // the shed + rain barrel, the wheelbarrow, the flower bed (butterflies start here: BED_X, BED_Y)
  o += shed(370, p, m) + rainBarrel(470, p, m);
  o += wheelbarrow(1060, p, m);
  o += flowerBed(BED_X, p, m);
  // a few low bushes softening the fence foot
  o += bush(40, 256, 40, p) + bush(272, 256, 34, p) + bush(738, 257, 42, p);
  // grass tufts along the fence foot (ground the objects)
  o += tufts(MID_BASE + 2, MID_BASE + 30, 70, 4242 + MOODS.indexOf(m), p, 1);
  return svg(W, MID_H, o, '', `mid ${m}: fence base y ${MID_BASE}, flower bed x ${BED_X} y ${BED_Y}`);
}

// =====================================================================================================
// GROUND: the lawn in front (transparent over render's lawn fill) — tufts, clover, daisies, stepping stones, puddles
// =====================================================================================================
function ground(m) {
  const p = PAL[m], rain = m === 'rain', rb = m === 'rainbow';
  const r = rng(9001);
  let o = '';
  // soft mown stripes (very faint, wide) for depth
  for (let k = 0; k < 4; k++) o += R(0, 120 + k * 130, W, 60, '#FFFFFF', op(0.05));
  // stepping stones: a gentle curve from the fence toward the front
  const stones = [];
  for (let k = 0; k < 7; k++) { const t = k / 6; stones.push([700 - 200 * t + 50 * Math.sin(t * 5), 150 + 420 * t, 22 + 26 * t]); }
  for (const [x, y, rx] of stones) {
    o += E(x, y + rx * 0.12, rx * 1.04, rx * 0.44, p.stoneD) + E(x, y, rx, rx * 0.4, p.stone) + E(x - rx * 0.25, y - rx * 0.12, rx * 0.45, rx * 0.14, p.stoneL, op(0.8));
    if (rain) o += E(x + rx * 0.2, y - rx * 0.05, rx * 0.35, rx * 0.08, '#FFFFFF', op(0.5));
  }
  // clover patches
  for (let i = 0; i < 22; i++) {
    const x = r() * W, y = 40 + r() * 540, s = 0.5 + y / 600 * 0.9;
    o += both(xx => { let c = ''; for (let q = 0; q < 4; q++) { const cx = xx + (q - 1.5) * 9 * s + (q % 2) * 3 * s, cy = y - (q % 2) * 6 * s;
      for (let l = 0; l < 3; l++) { const a = (l * 120 - 90) * D2R; c += C(cx + Math.cos(a) * 3.2 * s, cy + Math.sin(a) * 3.2 * s, 3.4 * s, l === 0 ? p.clover : p.cloverD); } } return c; }, x, 24 * s);
  }
  // grass tufts (bigger toward the front)
  o += tufts(20, 200, 40, 77, p, 0.7) + tufts(200, 400, 46, 78, p, 1) + tufts(400, 590, 50, 79, p, 1.35);
  // daisies
  for (let i = 0; i < 46; i++) {
    const x = r() * W, y = 30 + r() * 560, s = 0.55 + y / 600 * 0.85;
    o += both(xx => { let c = ''; for (let q = 0; q < 6; q++) { const a = q * 60 * D2R; c += E(xx + Math.cos(a) * 3.2 * s, y + Math.sin(a) * 1.8 * s, 2.4 * s, 1.5 * s, '#FFFFFF'); } return c + C(xx, y, 1.6 * s, '#F1D27E'); }, x, 7 * s);
  }
  // puddles (rain: big and shiny; rainbow: drying up with a glint)
  if (rain || rb) {
    const pk = rb ? 0.6 : 1;
    for (const [x, y, rx] of [[260, 470, 120], [990, 330, 90], [560, 560, 74], [1130, 520, 60]]) {
      const w = rx * pk;
      o += both(xx => E(xx, y + 3, w * 1.03, w * 0.22, p.puddleD, op(0.7)) + E(xx, y, w, w * 0.2, 'url(#pd)') + E(xx - w * 0.3, y - w * 0.05, w * 0.3, w * 0.04, '#FFFFFF', op(0.7)) +
        (rain ? E(xx + w * 0.25, y + w * 0.02, w * 0.18, w * 0.05, 'none', OL('#FFFFFF', 1.4) + op(0.8)) + E(xx - w * 0.1, y + w * 0.06, w * 0.1, w * 0.03, 'none', OL('#FFFFFF', 1.2) + op(0.7)) :
          P(star4(xx + w * 0.3, y - w * 0.12, 7, 0.14), '#FFFFFF', op(0.95))), x, w * 1.05);
    }
  }
  // rainbow: little wet glints in the grass
  if (rb) for (let i = 0; i < 14; i++) { const x = r() * W, y = 80 + r() * 500; o += both(xx => P(star4(xx, y, 4 + y / 120, 0.15), '#FFFFFF', op(0.85)), x, 8); }
  // rain: wet sheen streaks on the grass
  if (rain) for (let i = 0; i < 18; i++) { const x = r() * W, y = 60 + r() * 520; o += both(xx => E(xx, y, 16 + y / 30, 1.4, '#FFFFFF', op(0.25)), x, 40); }
  const defs = lg('pd', [[0, mix(SKY[m][0][1], '#FFFFFF', 0.25)], [1, mix(SKY[m][2][1], p.puddle, 0.4)]], V);
  return svg(W, GROUND_H, o, defs, `ground ${m}: lawn details, bottom-anchored`);
}

// =====================================================================================================
// SUN, CLOUDS, RAINBOW
// =====================================================================================================
function sun() {
  const d = rg('h', [[0, '#FFF7DC', 0.95], [0.5, '#FFF3D2', 0.35], [1, '#FFF3D2', 0]]) + rg('b', [[0, '#FFFBEA'], [0.7, '#FFF0BE'], [1, '#FBDF9A']], ' cx="0.42" cy="0.4" r="0.65"');
  let rays = '';
  for (let k = 0; k < 10; k++) { const a = (k * 36 + 18) * D2R, r0 = 58, r1 = k % 2 ? 72 : 80; rays += P(T`M${100 + r0 * Math.cos(a - 0.12)} ${100 + r0 * Math.sin(a - 0.12)}L${100 + r1 * Math.cos(a)} ${100 + r1 * Math.sin(a)}L${100 + r0 * Math.cos(a + 0.12)} ${100 + r0 * Math.sin(a + 0.12)}Z`, '#FFEFC0', OL('#FFEFC0', 6)); }
  return svg(200, 200, C(100, 100, 98, 'url(#h)') + rays + C(100, 100, 48, 'url(#b)', OL('#F2D594', 3)) + E(84, 82, 14, 8, '#FFFFFF', ' opacity="0.8" transform="rotate(-35 84 82)"'), d);
}
function cloud(type) {
  const blobs = type === 'a' ? [[62, 96, 30], [104, 74, 42], [156, 60, 48], [206, 78, 38], [246, 96, 26]] : [[60, 98, 24], [96, 82, 32], [140, 72, 38], [186, 82, 30], [226, 98, 22]];
  const sh = '#E4E8EF';
  const base = 'M30 106Q28 124 52 124L250 124Q274 124 270 104L262 96L36 96Z';
  let o = P(base, sh);
  for (const [x, y, r] of blobs) o += C(x, y, r, sh);
  for (const [x, y, r] of blobs) o += C(x - r * 0.08, y - r * 0.12, r * 0.88, '#FFFFFF');
  o += P('M38 104Q40 114 56 114L246 114Q262 114 262 104Z', '#FFFFFF');
  o += E(type === 'a' ? 150 : 132, type === 'a' ? 36 : 48, 18, 6, '#FFFFFF') + E(type === 'a' ? 96 : 92, type === 'a' ? 54 : 64, 10, 4, '#FFFFFF', op(0.8));
  return svg(300, 140, o);
}
function rainbow() {   // soft pastel bands over the hills (0 0 600 300; centre (300, 286), outer radius 262 — render.js RAINBOW maths)
  const bands = ['#F2B0BC', '#F6CDA8', '#F4E3A8', '#C6E2BF', '#B0D2EC', '#CBBEEA'];
  const cx = 300, cy = 286, r0 = 262, bw = 18;
  let o = S(arc(cx, cy, r0 + 3, Math.PI, 2 * Math.PI), '#FFFFFF', 7, ' opacity="0.55"');
  bands.forEach((col, i) => { o += S(arc(cx, cy, r0 - bw * (i + 0.5), Math.PI, 2 * Math.PI), col, bw + 0.8); });
  o += S(arc(cx, cy, r0 - bw * 6 - 3, Math.PI, 2 * Math.PI), '#FFFFFF', 5, ' opacity="0.5"');
  o += S(arc(cx, cy, r0 - bw * 1.2, 1.12 * Math.PI, 1.3 * Math.PI), '#FFFFFF', 4, ' opacity="0.45"');
  return svg(600, 300, o);
}

// =====================================================================================================
// PARTICLES (0 0 32 32; mist 0 0 64 32). Mostly white / pale so the renderer's tint works.
// =====================================================================================================
function particles() {
  const out = {};
  out.mist = svg(64, 32, S('M6 24Q18 18 30 20T58 14', 'url(#m)', 10) + S('M10 24Q20 19 30 21', '#FFFFFF', 3.4, op(0.45)),
    lg('m', [[0, '#FFFFFF', 0], [0.35, '#FFFFFF', 0.5], [0.75, '#FFFFFF', 0.35], [1, '#FFFFFF', 0]], ' x1="0" y1="0" x2="1" y2="0"'));
  // mote → a pollen grain drifting in the sun (soft gold-cream glow, cream core; tintable)
  out.mote = svg(32, 32, C(16, 16, 15, 'url(#m)') + C(16, 16, 3.2, '#FFF8DE', op(0.95)) + C(15, 15, 1.2, '#FFFFFF'), rg('m', [[0, '#FFEFC2', 0.85], [0.4, '#FFE9B6', 0.3], [1, '#FFE9B6', 0]]));
  out.sparkle = svg(32, 32, C(16, 16, 15, 'url(#k)') + P(star4(16, 16, 15, 0.12), '#FFFFFF') + P(star4(16, 16, 8, 0.14), '#FFFFFF') + C(16, 16, 2.4, '#FFFFFF'),
    rg('k', [[0, '#FFF6E2', 0.65], [1, '#FFF6E2', 0]]));
  out.star = svg(32, 32, C(16, 16, 15, 'url(#t)') + P(star5(16, 17, 12, 0.48), '#FFF6D8', OL('#EED9A0', 1.2)) + C(14, 14, 2.4, '#FFFFFF'),
    rg('t', [[0, '#FFF6DA', 0.5], [1, '#FFF6DA', 0]]));
  out.glint = svg(32, 32, C(14, 16, 13, 'url(#g)') + P(star4(14, 16, 12, 0.1), '#FFFFFF') + P(star4(14, 16, 6, 0.12), '#FFFDF2') +
    P(star4(25, 7, 4.5, 0.14), '#FFFFFF', ' opacity="0.9"') + C(14, 16, 1.8, '#FFFFFF'),
    rg('g', [[0, '#FFF3C8', 0.7], [0.5, '#FFF3C8', 0.22], [1, '#FFF3C8', 0]]));
  // drift → a dandelion seed floating (moves → right)
  out.drift = svg(32, 32, S('M8 24L18 13', '#E8E2D2', 1.2) + C(8, 24, 1.6, '#C9B58E') +
    S('M18 13l-3 -7M18 13l2 -8M18 13l6 -5M18 13l8 -1M18 13l7 4M18 13l-6 -4', '#FFFFFF', 1.1) + C(18, 13, 1.4, '#FFFFFF'));
  out.flake = svg(32, 32, C(16, 16, 15, 'url(#f)') + P(star4(16, 16, 8, 0.2), '#FFFBEA') + C(16, 16, 2, '#FFFFFF'), rg('f', [[0, '#FFF4D4', 0.5], [1, '#FFF4D4', 0]]));
  // drop → an outdoor rain streak (vertical; the weather rotates it by the wind): pale blue-white, long thin, bright head
  out.drop = svg(32, 32, P('M16 0.5Q16.6 12 17.8 24Q18.2 29.5 16 30Q13.8 29.5 14.2 24Q15.4 12 16 0.5Z', 'url(#r)', OL('#6F8FAE', 0.8)) + P('M16 6Q16.2 15 16.6 24L15.4 24Q15.8 15 16 6Z', '#FFFFFF', op(0.7)) + E(15.4, 25.5, 0.9, 2, '#FFFFFF', op(0.95)),
    lg('r', [[0, '#9DB8D2', 0], [0.4, '#8FAFCD', 0.85], [1, '#EAF3FB']], V));
  // drip → a water bead (harmless outdoors)
  out.drip = svg(32, 32, P('M16 5Q22 15 22 20A6 6 0 0 1 10 20Q10 15 16 5Z', '#E6F1F9', op(0.9) + OL('#88A6BE', 1.2)) + E(13.6, 19, 1.6, 2.6, '#FFFFFF') + E(16, 24.4, 3.4, 1.2, '#C6D8E6', op(0.7)));
  // splash → a water splash crown on the lawn: a flat ripple ring + droplets flying up (pale blue-white)
  out.splash = svg(32, 32, E(16, 26, 13, 3.8, 'none', OL('#DDEAF4', 1.8) + op(0.85)) + E(16, 26, 7, 2, '#EEF5FB', op(0.7)) +
    S('M9 25Q8 19 5.5 15M23 25Q24 19 26.5 15M13 24.5Q12.5 18 12 13M19 24.5Q19.5 18 20 13', '#EAF3FA', 1.8, op(0.9)) +
    C(5, 13, 2, '#F4F9FD', OL('#8FAAC2', 0.8)) + C(27, 13, 2, '#F4F9FD', OL('#8FAAC2', 0.8)) + C(12, 10.5, 1.8, '#F4F9FD', OL('#8FAAC2', 0.8)) + C(20, 10.5, 1.8, '#F4F9FD', OL('#8FAAC2', 0.8)) + C(16, 7, 1.5, '#FFFFFF', OL('#8FAAC2', 0.7)));
  out.firefly = svg(32, 32, C(16, 16, 15, 'url(#ff)') + P(star5(16, 16.6, 8.5, 0.46), '#FFF6CF', OL('#F2DC92', 1)) + C(16, 16, 2.2, '#FFFFFA'),
    rg('ff', [[0, '#FFF3B0', 0.85], [0.4, '#FFF3B0', 0.32], [1, '#FFF3B0', 0]]));
  // ember → a fluffy seed head (harmless)
  out.ember = svg(32, 32, C(16, 16, 15, 'url(#e)') + C(16, 16, 6, '#FFFFFF', op(0.85)) + C(16, 16, 2, '#E8D8B0'), rg('e', [[0, '#FFF8E6', 0.6], [1, '#FFF8E6', 0]]));
  // leaf → a small green-gold leaf (breezy; tumbles: drawn rotated by the weather)
  out.leaf = svg(32, 32, `<g transform="rotate(-30 16 16)">` + P('M16 3Q26 9 24.5 18Q23 26 16 29Q9 26 7.5 18Q6 9 16 3Z', 'url(#lf)', OL('#6F8F4A', 1.5)) +
    P('M16 3Q26 9 24.5 18Q23 26 16 29Q21.5 18 16 3Z', '#7E9E52', op(0.35)) + S('M16 5L16 30', '#6F8F4A', 1.3) +
    S('M16 12L11.5 9M16 17L10.5 14M16 22L11 19.5M16 12L20.5 9M16 17L21.5 14M16 22L21 19.5', '#6F8F4A', 0.9, op(0.7)) + `</g>`,
    lg('lf', [[0, '#C9CF6E'], [0.55, '#A6C46E'], [1, '#8DB466']], V));
  // petal → a small pale-pink petal (breezy; tintable-free: its own colour, soft rose edge, a notch at the tip)
  out.petal = svg(32, 32, `<g transform="rotate(25 16 16)">` + P('M16 4Q25 9 24 18Q22.5 26 16 28Q9.5 26 8 18Q7 9 16 4Z', 'url(#pt)', OL('#E2A5B8', 1.2)) +
    P('M16 4L14.4 7.4L16 6.6L17.6 7.4Z', '#FFFFFF', op(0.8)) + S('M16 9Q15 17 16 25', '#F1C3D1', 1.2, op(0.8)) + E(12.6, 14, 1.8, 4, '#FFFFFF', op(0.6)) + `</g>`,
    lg('pt', [[0, '#FCE3EB'], [1, '#F5C4D4']], V));
  out.butterfly = svg(32, 32, P('M15.5 15Q8 4 3.5 8Q1 13 7 16Q2 21 6.5 25Q11 27 15.5 18Z', '#F3E6F3', OL('#B9A8C2', 1.4)) +
    P('M16.5 15Q24 4 28.5 8Q31 13 25 16Q30 21 25.5 25Q21 27 16.5 18Z', '#E9DDF0', OL('#B9A8C2', 1.4)) +
    C(7.5, 11, 2.2, '#FFFFFF') + C(24.5, 11, 2.2, '#FFFFFF') + R(15, 10, 2, 13, '#6E6272', ' rx="1"') + S('M15.6 10.5Q14 7 12.5 6M16.4 10.5Q18 7 19.5 6', '#6E6272', 1));
  out.dot = svg(32, 32, C(16, 16, 13, '#FFFFFF') + P('M3 16a13 13 0 1 0 26 0a13 13 0 1 0 -26 0ZM3.6 14.8a11.2 11.2 0 1 0 22.4 0a11.2 11.2 0 1 0 -22.4 0Z', '#DADADA', ' fill-rule="evenodd"') + E(11.5, 11, 4.2, 2.8, '#FFFFFF', ' transform="rotate(-35 11.5 11)"'));
  out.confetti_a = svg(32, 32, `<g transform="rotate(18 16 16)"><rect x="8" y="11" width="16" height="10" rx="2.5" fill="#FFFFFF"/><rect x="8" y="16.5" width="16" height="4.5" rx="2" fill="#D8D8D8"/></g>`);
  out.confetti_b = svg(32, 32, S('M5 21Q9 11 13 19T21 17T27 11', '#DADADA', 4.6) + S('M5 20.3Q9 10.3 13 18.3T21 16.3T27 10.3', '#FFFFFF', 2.6));
  // dust → a soft moss / pollen puff (pale green-cream; tintable) + a few specks
  out.dust = svg(32, 32, C(11, 19, 7.5, '#E3EBCF') + C(17, 14, 9, '#E3EBCF') + C(23, 19.5, 6.5, '#E3EBCF') + R(5, 19, 23, 7.5, '#E3EBCF', ' rx="3.7"') +
    C(10.2, 18, 6, '#F8FAEE') + C(16.2, 12.8, 7.4, '#F8FAEE') + C(22.4, 18.5, 5, '#F8FAEE') + C(5, 9, 1.6, '#F3F6E2') + C(27, 8, 1.3, '#F3F6E2') + C(23, 4, 1.1, '#FFF6D8') + C(9, 4, 1, '#FFF6D8'));
  out.note = svg(32, 32, C(16, 16, 15, 'url(#n)') +
    P('M19 5L19 21.5', 'none', OL('#DCDCDC', 4.2)) + P('M19 5L19 21.5', 'none', OL('#FFFFFF', 2.4)) +
    P('M19 4.5Q25.5 6.5 26 12.5Q23.5 9.5 19.5 9.5Z', '#FFFFFF', OL('#DCDCDC', 1.2)) +
    E(14.5, 22.5, 5.6, 4.2, '#FFFFFF', OL('#DCDCDC', 1.4) + ' transform="rotate(-22 14.5 22.5)"') + E(13, 21.2, 2, 1.1, '#FFFFFF', ' transform="rotate(-22 13 21.2)"'),
    rg('n', [[0, '#FFFFFF', 0.4], [1, '#FFFFFF', 0]]));
  return out;
}

// =====================================================================================================
function main() {
  const env = path.join(A, 'env'), par = path.join(A, 'particles');
  fs.mkdirSync(env, { recursive: true }); fs.mkdirSync(par, { recursive: true });
  const wr = (dir, n, s) => fs.writeFileSync(path.join(dir, n + '.svg'), s);
  for (const m of MOODS) { wr(env, 'far_' + m, far(m)); wr(env, 'mid_' + m, mid(m)); wr(env, 'ground_' + m, ground(m)); }
  wr(env, 'sun', sun()); wr(env, 'cloud_a', cloud('a')); wr(env, 'cloud_b', cloud('b')); wr(env, 'rainbow', rainbow());
  const ps = particles();
  for (const k of Object.keys(ps)) wr(par, k, ps[k]);
  console.log('wrote env (' + MOODS.length * 3 + ' layers + sun, clouds, rainbow) and particles: ' + Object.keys(ps).join(', '));
}
module.exports = { MOODS, SKY, LAWN, PAL, FAR_H, FAR_BASE, MID_H, MID_BASE, GROUND_H, BED_X, BED_Y };
if (require.main === module) main();
