// Toto's Rainy Garden Puzzle: cosy back-garden environment + particle art generator (100 % original, hand-laid flat SVG).
// Writes game/assets/default/env/{far,mid,ground,tree}_{sunny,breezy,rain,rainbow}.svg,
// env/{sun,cloud_a,cloud_b,cloud_rain,rainbow}.svg and game/assets/default/particles/{sparkle,mote,leaf_a,leaf_b,fluff,rain,
// splash,droplet,star,confetti_a,confetti_b,dot,dust,petal}.svg; deletes the old particles/{sand,banana}.svg.
//                                                                                           (DESIGN §0.1, §0.4, §0.5, §3)
// Usage: node tools/art_env.js        Preview scenes + seam proof + recipe: node tools/env_scenes.js
//
// Tiling: every layer is 1200 wide. Periodic things use periods that divide 1200, and every prop that crosses x = 0 / 1200
// is drawn twice (x and x ∓ 1200), so both edges match pixel for pixel (see docs/art/env_seams.png).
// Colour rule: calm, light, slightly desaturated garden; no saturated answer hue (red/blue/yellow/green/orange/purple/pink)
// anywhere in the scenery — the bright puzzle pieces must pop in front of it.
//
// Layer anchors (env_scenes.js envLayout() has the screen maths):
//   far    0 0 1200 720 : transparent sky; HORIZON = 560 (render: → L.horizonY) = the foot of the far hills. Above it: two
//                         bands of soft rolling hills with hedgerows and far round trees, the cottage (x 200, muted red-brown
//                         roof, lit window), the glass greenhouse (x 640), little far trees. 560…720 = the near meadow
//                         (MEADOW[m].deep → MEADOW[m].mid at the bottom; the render continues it with a fill MEADOW.mid →
//                         MEADOW.near down behind the fence — RECIPE.SEA keeps that table under its old name).
//   mid    0 0 1200 300 : transparent above; the lawn behind the fence starts at y 236 (MEADOW.near → LAWN), props stand on
//                         PY = 272: cream picket fence all along, the garden shed (x 510), hedges, a bench (x 290), a compost
//                         box (x 900), hollyhock clumps (muted pastels). MID_BASE = 298 → L.shoreY.
//   ground 0 0 1200 260 : transparent above GROUND_LINE = 40 (= L.shoreY); soft lawn LAWN[m] → LAWN_BOTTOM[m] with faint
//                         mowing stripes, a row of stepping stones near the top, clover / tiny daisies (rain/rainbow:
//                         puddles). The bottom ~150 px stays calm (washing line + flower bed live there). Render fills below
//                         with LAWN_BOTTOM[m] (RECIPE.SAND_BOTTOM keeps that table under its old name).
//   tree   0 0 260 420  : a round leafy fruit tree, crown centre (128, 150), base anchor PALM = (130, 416); the render
//                         rotates it about the base by wind and mirrors it with flip.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const W = 1200;
const MOODS = ['sunny', 'breezy', 'rain', 'rainbow'];
const MID_BASE = 298, GROUND_LINE = 40, FAR_BOTTOM = 720, HORIZON = 560, WL = 236, PY = 272;
const PALM = { w: 260, h: 420, ax: 130, ay: 416 };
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
const poly = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z';
const stops = s => s.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a !== 1 ? ` stop-opacity="${a}"` : ''}/>`).join('');
const rg = (id, s, extra = '') => `<radialGradient id="${id}"${extra}>${stops(s)}</radialGradient>`;
const lg = (id, s, extra = '') => `<linearGradient id="${id}"${extra}>${stops(s)}</linearGradient>`;
const V = ' x1="0" y1="0" x2="0" y2="1"';
function svg(w, h, body, defs = '', comment = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${comment ? `<!-- ${comment} -->` : ''}${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
}
/** draw fn(x) and its wrapped copy when the prop (half-width `half`) crosses the tile edge */
const both = (fn, x, half) => fn(x) + (x + half > W ? fn(x - W) : '') + (x - half < 0 ? fn(x + W) : '');
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const g = (inner, extra = '') => `<g${extra}>${inner}</g>`;
/** a closed blob made of circles (as one path) — for hedges, tree crowns, far trees */
const blob = list => list.map(([x, y, r]) => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`).join('');
/** periodic hill line: y(x) = base + Σ a·sin(2π k x / 1200 + p), sampled; closed down to `bottom` */
/** blob with ONE outer outline (stroke drawn under the fill, so the inner circle seams do not show) */
const blobOL = (list, fill, ol, w) => P(blob(list), ol, OL(ol, 2 * w)) + P(blob(list), fill);
function hill(base, waves, bottom, step = 10) {
  const yAt = x => base + waves.reduce((s, [a, k, p]) => s + a * Math.sin(2 * Math.PI * k * x / W + p), 0);
  const pts = []; for (let x = 0; x <= W; x += step) pts.push([x, yAt(x)]);
  return { d: 'M0 ' + f(bottom) + 'L' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L') + 'L1200 ' + f(bottom) + 'Z', yAt };
}

// ---------------- palettes ----------------
const SKY = {                                  // DESIGN §0.1 — render paints it from y 0 to L.skyY1 (= horizon)
  sunny: [[0, '#86CDF0'], [1, '#E2F4FB']],
  breezy: [[0, '#9CCFEA'], [1, '#E8F4F6']],
  rain: [[0, '#8FA3B8'], [1, '#CBD6DE']],
  rainbow: [[0, '#86C9EE'], [1, '#FBE9D6']],
};
// near meadow: deep (at the foot of the hills, tile y 560) → mid (far-tile bottom = start of the render's fill) → near (behind
// the fence, = top of the mid tile's lawn)
const MEADOW = {
  sunny: { deep: '#B4D59C', mid: '#ADD194', near: '#A8CF8C' },
  breezy: { deep: '#B6D5A0', mid: '#AFD198', near: '#AACE90' },
  rain: { deep: '#9DB394', mid: '#98B08D', near: '#94AD88' },
  rainbow: { deep: '#B8D79E', mid: '#B0D396', near: '#AACF8D' },
};
const LAWN = { sunny: '#A9CF86', breezy: '#AACF89', rain: '#92AE80', rainbow: '#ABD188' };
const LAWN_SHADE = { sunny: '#8DB86C', breezy: '#8FB870', rain: '#7A9869', rainbow: '#8EBA6E' };
const LAWN_BOTTOM = { sunny: '#9FC87C', breezy: '#A0C87F', rain: '#88A577', rainbow: '#A1CA7E' };
const TINT = { sunny: ['#FFFFFF', 0], breezy: ['#F4FAFC', 0.05], rain: ['#8E9AAE', 0.24], rainbow: ['#FFF4E6', 0.06] };
const HAZE = { sunny: '#D3ECF4', breezy: '#DDEEF2', rain: '#C3CCD6', rainbow: '#EEEDE6' };
const RIM = { sunny: '#FFFFFF', breezy: '#FFFFFF', rain: '#E6ECF2', rainbow: '#FFF6EA' };
const tone = (m, c, haze = 0) => mix(mix(c, TINT[m][0], TINT[m][1]), HAZE[m], haze);
const dk = (c, t = 0.3) => mix(c, '#3C3842', t), lt = (c, t = 0.3) => mix(c, '#FFFFFF', t);
const WOOD = '#C9A47C', CREAM = '#EFE3CC', CREAM_D = '#C4B08E', ROOF = '#B97A62', WALL = '#F2E6D0', STONE = '#D2CCC0';
const LEAF = { c: '#8DBE84', s: '#73A46E', l: '#B0D6A2' };   // muted sage leaf green (NOT answer green #4CC26B)
const HOLLY = ['#EDC3C8', '#F3E2C6', '#DCCDE8', '#F2CEB8'];  // dusty rose, cream, lilac, peach — pastel, never answer colours
const GLOW = '#FFE6AE';

// =====================================================================================================
// FAR (0 0 1200 720): rolling hills, hedgerows, far trees, cottage, greenhouse, near meadow
// =====================================================================================================
function farTree(m, x, y, r, col, seedN) {
  const q = rng(seedN), dkc = dk(col, 0.12);
  const parts = [[x, y - r * 0.9, r * 0.62], [x - r * 0.42, y - r * 0.55, r * 0.5], [x + r * 0.42, y - r * 0.5, r * 0.52], [x + (q() - 0.5) * r * 0.3, y - r * 1.25, r * 0.42]];
  return R(x - r * 0.08, y - r * 0.4, r * 0.16, r * 0.5, dk(col, 0.35)) + P(blob(parts), col) +
    P(blob([[x + r * 0.2, y - r * 0.42, r * 0.42], [x + r * 0.45, y - r * 0.55, r * 0.35]]), dkc, ' opacity="0.55"') +
    C(x - r * 0.25, y - r * 1.15, r * 0.2, lt(col, 0.3), ' opacity="0.6"');
}
function cottage(m, x, by) {
  const wall = tone(m, WALL, 0.08), wallD = dk(wall, 0.14), ol = tone(m, '#A68F74', 0.05);
  const roof = tone(m, ROOF, 0.06), roofD = dk(roof, 0.18), roofL = lt(roof, 0.22);
  const w = 150, h = 74, rh = 64, x0 = x - w / 2, x1 = x + w / 2, ty = by - h;
  const rain = m === 'rain';
  let s = '';
  // glow halo of the window (warmer in the rain)
  if (rain) s += C(x - 34, ty + 34, 46, 'url(#glow)');
  // chimney
  s += R(x + 34, ty - rh + 6, 18, 40, tone(m, '#B9A08A', 0.08), OL(ol, 2.4)) + R(x + 31, ty - rh + 2, 24, 8, tone(m, '#A88E78', 0.08), OL(ol, 2.4));
  // walls + side shade
  s += R(x0, ty, w, h, wall, OL(ol, 3)) + R(x1 - 26, ty + 2, 24, h - 3, wallD, ' opacity="0.5"');
  // roof (rounded overhang)
  s += P(T`M${x0 - 14} ${ty + 4}Q${x0 - 16} ${ty - 2} ${x0 - 8} ${ty - 6}L${x - 8} ${ty - rh}Q${x} ${ty - rh - 5} ${x + 8} ${ty - rh}L${x1 + 8} ${ty - 6}Q${x1 + 16} ${ty - 2} ${x1 + 14} ${ty + 4}Z`, roof, OL(roofD, 3));
  s += P(T`M${x0 - 6} ${ty - 3}L${x - 6} ${ty - rh + 4}L${x - 1} ${ty - rh + 6}L${x0 + 10} ${ty - 3}Z`, roofL, ' opacity="0.55"');
  let tiles = ''; for (let k = 1; k <= 3; k++) { const yy = ty - rh * k / 4; const dx = (rh * k / 4) * (w / 2 + 8) / rh; tiles += T`M${x - (w / 2 + 8) + dx + 4} ${yy + 2}L${x + (w / 2 + 8) - dx - 4} ${yy + 2}`; }
  s += S(tiles, roofD, 2, ' opacity="0.5"');
  // lit window (left) with cross bars + flower box
  const wx = x - 50, wy = ty + 18;
  s += R(wx, wy, 32, 30, tone(m, GLOW, 0) , OL(ol, 2.6)) + S(T`M${wx + 16} ${wy}L${wx + 16} ${wy + 30}M${wx} ${wy + 15}L${wx + 32} ${wy + 15}`, ol, 2.2);
  s += R(wx - 3, wy + 30, 38, 7, tone(m, '#B89A78', 0.05), OL(ol, 2)) + P(blob([[wx + 4, wy + 29, 4], [wx + 13, wy + 28, 4.5], [wx + 23, wy + 29, 4], [wx + 31, wy + 28, 4]]), tone(m, '#9FC08F', 0.05));
  s += C(wx + 9, wy + 26, 2.4, tone(m, '#F0C6CC', 0.05)) + C(wx + 26, wy + 26, 2.4, tone(m, '#EDE0F0', 0.05));
  // round window in the gable
  s += C(x, ty - 24, 9, tone(m, rain ? GLOW : '#DCEAF0', 0.05), OL(ol, 2.4));
  // door (muted sage) with step
  s += P(T`M${x + 2} ${by}L${x + 2} ${ty + 30}Q${x + 2} ${ty + 16} ${x + 18} ${ty + 16}Q${x + 34} ${ty + 16} ${x + 34} ${ty + 30}L${x + 34} ${by}Z`, tone(m, '#A9BFA4', 0.06), OL(ol, 2.6));
  s += C(x + 28, ty + 46, 2, ol) + R(x - 2, by - 3, 40, 5, tone(m, STONE, 0.05), OL(ol, 1.6));
  // little round bush beside the door
  s += blobOL([[x0 + 4, by - 10, 13], [x0 + 20, by - 14, 12], [x0 + 34, by - 9, 11]], tone(m, '#A4C893', 0.08), tone(m, '#86AE78', 0.08), 2);
  return s;
}
function greenhouse(m, x, by) {
  const fr = tone(m, '#F7F6F1', 0.02), frD = tone(m, '#A9B3AE', 0.05);
  const glass = tone(m, m === 'rain' ? '#C9D8DC' : '#DFF0F2', 0.05);
  const w = 130, h = 48, rh = 40, x0 = x - w / 2, x1 = x + w / 2, ty = by - h;
  let s = '';
  // base wall (brick-ish soft)
  s += R(x0, by - 12, w, 12, tone(m, '#D9C3AE', 0.08), OL(frD, 2.4));
  // glass body + roof
  s += P(T`M${x0} ${by - 12}L${x0} ${ty}L${x} ${ty - rh}L${x1} ${ty}L${x1} ${by - 12}Z`, glass, OL(frD, 2.6) + ' fill-opacity="0.92"');
  // plants inside
  s += P(blob([[x0 + 22, by - 18, 9], [x0 + 40, by - 20, 11], [x - 6, by - 17, 8], [x + 26, by - 21, 12], [x1 - 22, by - 18, 9]]), tone(m, '#A9CB96', 0.1), ' opacity="0.8"');
  // frame bars
  let bars = '';
  for (let k = 1; k < 5; k++) { const xx = x0 + w * k / 5; const yt = xx < x ? ty - rh * (xx - x0) / (w / 2) : ty - rh * (x1 - xx) / (w / 2); bars += T`M${xx} ${by - 12}L${xx} ${yt}`; }
  bars += T`M${x0} ${ty}L${x1} ${ty}M${x0} ${ty + h / 2 - 6}L${x1} ${ty + h / 2 - 6}`;
  s += S(bars, fr, 3.4) + S(bars, frD, 1, ' opacity="0.35"');
  s += S(T`M${x0} ${by - 12}L${x0} ${ty}L${x} ${ty - rh}L${x1} ${ty}L${x1} ${by - 12}`, fr, 3.6);
  // glints
  s += S(T`M${x0 + 10} ${ty + 22}L${x0 + 20} ${ty + 8}M${x0 + 14} ${ty + 26}L${x0 + 22} ${ty + 15}M${x + 34} ${ty - 6}L${x + 42} ${ty - 16}`, '#FFFFFF', 2.4, ' opacity="0.85"');
  // door
  s += R(x - 9, ty + 6, 18, h - 18, lt(glass, 0.25), OL(fr, 2.6));
  return s;
}
function far(m) {
  const rain = m === 'rain';
  const M = MEADOW[m];
  const back = hill(452, [[22, 1, 0.6], [12, 3, 2.1], [6, 5, 0.3]], 720);
  const midH = hill(510, [[18, 2, 1.4], [10, 3, 4.0], [5, 6, 1.1]], 720);
  const front = hill(548, [[9, 2, 3.1], [5, 4, 0.2]], 720);
  const cBack = tone(m, '#C6DFC0', 0.42), cMid = tone(m, '#B7D7A6', 0.22), cFront = M.deep;
  let s = '';
  s += P(back.d, cBack);
  // far trees on the back hills (hazy)
  const q = rng(11);
  let ft = '';
  for (let x = 20; x < W; x += 70 + q() * 50) { const yy = back.yAt(x) + 8, r = 13 + q() * 8; ft += both(xx => farTree(m, xx, back.yAt(xx) + 8, r, tone(m, '#AFCFA6', 0.36), (x | 0) + 3), x, r); }
  s += ft;
  s += P(midH.d, cMid);
  // hedgerows on the middle hills: soft darker bumpy lines (periodic)
  let hr = '';
  for (let x = 0; x < W; x += 16) hr += `M${f(x - 9)} ${f(midH.yAt(x) + 22)}a9 7 0 1 1 18 0Z`;
  s += P(hr, tone(m, '#A3C996', 0.2), ' opacity="0.85"');
  // round trees on the middle hills
  for (const [x, r, sd] of [[90, 26, 1], [140, 20, 2], [470, 30, 3], [520, 22, 4], [980, 28, 5], [1035, 21, 6], [1170, 24, 7]]) s += both(xx => farTree(m, xx, midH.yAt(xx) + 14, r, tone(m, '#9FC796', 0.14), sd), x, r);
  s += P(front.d, cFront);
  // cottage + greenhouse sit on the front hill
  s += cottage(m, 200, front.yAt(200) + 18);
  s += greenhouse(m, 640, front.yAt(640) + 14);
  // a few round trees on the front meadow
  for (const [x, r, sd] of [[330, 34, 8], [380, 26, 9], [520, 30, 10], [880, 36, 11], [1110, 30, 12]]) s += both(xx => farTree(m, xx, front.yAt(xx) + 20, r, tone(m, '#95C08A', 0.06), sd), x, r);
  // near meadow gradient down to the tile bottom
  s += R(0, 600, W, 120, 'url(#mg)');
  // soft mown stripes on the meadow
  let st = ''; for (let x = 0; x < W; x += 100) st += T`M${x} 720L${x + 40} 600L${x + 80} 600L${x + 40} 720Z`;
  s += P(st, lt(M.mid, 0.12), ' opacity="0.35"');
  const defs = lg('mg', [[0, M.deep, 0], [0.25, M.deep], [1, M.mid]], V) +
    (rain ? rg('glow', [[0, '#FFE2A2', 0.75], [0.5, '#FFE2A2', 0.25], [1, '#FFE2A2', 0]]) : '');
  return svg(W, FAR_BOTTOM, s, defs, `sky ${SKY[m][0][1]} ${SKY[m][SKY[m].length - 1][1]}`);
}

// =====================================================================================================
// MID (0 0 1200 300): picket fence, shed, hedges, bench, compost box, hollyhocks
// =====================================================================================================
function fence(m) {
  const c = tone(m, CREAM), cd = tone(m, CREAM_D), cs = dk(c, 0.1);
  const top = PY - 64;
  let s = R(0, top + 16, W, 9, c, OL(cd, 2.2)) + R(0, top + 44, W, 9, c, OL(cd, 2.2));   // rails
  let pk = '', sh = '';
  for (let x = 12; x < W; x += 24) {   // 50 pickets, period 24 divides 1200
    pk += T`M${x - 7} ${PY}L${x - 7} ${top + 6}Q${x} ${top - 6} ${x + 7} ${top + 6}L${x + 7} ${PY}Z`;
    sh += T`M${x + 2} ${PY}L${x + 2} ${top + 4}Q${x + 6} ${top + 2} ${x + 7} ${top + 6}L${x + 7} ${PY}Z`;
  }
  s += P(pk, c, OL(cd, 2.2)) + P(sh, cs, ' opacity="0.45"');
  return s;
}
function hedge(m, x, w, h, seedN) {
  const q = rng(seedN), col = tone(m, '#98C28C'), cd = tone(m, '#7CA874'), ol = dk(cd, 0.2), cl = lt(col, 0.25);
  const parts = []; const n = Math.max(3, Math.round(w / 26));
  for (let i = 0; i < n; i++) { const t = i / (n - 1), xx = x - w / 2 + t * w, r = h * (0.38 + q() * 0.12); parts.push([xx, PY - r * 0.9 - q() * h * 0.2, r]); }
  parts.push([x, PY - h * 0.5, w * 0.36]);
  let s = blobOL(parts, col, ol, 2.6);
  s += P(blob(parts.map(([a, b, r]) => [a + r * 0.25, b + r * 0.3, r * 0.6])), cd, ' opacity="0.55"');
  s += P(blob(parts.slice(0, -1).map(([a, b, r]) => [a - r * 0.25, b - r * 0.3, r * 0.3])), cl, ' opacity="0.7"');
  s += R(x - w / 2 - 6, PY - 6, w + 12, 8, ol, ' opacity="0.2" rx="4"');
  return s;
}
function hollyhock(m, x, h, ci, seedN) {
  const q = rng(seedN), stem = tone(m, '#8DB47E'), stemD = dk(stem, 0.25);
  const fc = tone(m, HOLLY[ci % HOLLY.length]), fd = dk(fc, 0.16), fcc = tone(m, '#F6EBC8');
  const lean = (q() - 0.5) * 10;
  let s = S(T`M${x} ${PY}Q${x + lean * 0.3} ${PY - h * 0.5} ${x + lean} ${PY - h}`, stemD, 5) + S(T`M${x} ${PY}Q${x + lean * 0.3} ${PY - h * 0.5} ${x + lean} ${PY - h}`, stem, 3);
  // leaves at the bottom
  s += P(T`M${x} ${PY - 10}Q${x - 26} ${PY - 26} ${x - 30} ${PY - 8}Q${x - 14} ${PY - 2} ${x} ${PY - 10}Z`, stem, OL(stemD, 1.8));
  s += P(T`M${x} ${PY - 18}Q${x + 26} ${PY - 36} ${x + 30} ${PY - 16}Q${x + 14} ${PY - 8} ${x} ${PY - 18}Z`, stem, OL(stemD, 1.8));
  // flowers up the stem, smaller near the top + buds
  const n = 5;
  for (let i = 0; i < n; i++) {
    const t = 0.32 + i * 0.13, yy = PY - h * t, xx = x + lean * t * t + (i % 2 ? 6 : -6), r = 11 - i * 1.3;
    s += C(xx, yy, r, fc, OL(fd, 1.8)) + C(xx, yy, r * 0.35, fcc) + C(xx - r * 0.35, yy - r * 0.35, r * 0.25, lt(fc, 0.5), ' opacity="0.8"');
  }
  s += C(x + lean, PY - h, 4, stem, OL(stemD, 1.4)) + C(x + lean * 0.9 - 3, PY - h + 10, 4.5, lt(fc, 0.1), OL(fd, 1.4));
  return s;
}
function shed(m, x) {
  const wall = tone(m, '#BCCFC8'), wallD = dk(wall, 0.12), ol = tone(m, '#7F928C');
  const roof = tone(m, '#9C8A80'), roofD = dk(roof, 0.2);
  const w = 120, h = 92, x0 = x - w / 2, x1 = x + w / 2, ty = PY - h;
  let s = E(x, PY + 1, w * 0.6, 5, '#5E6E58', ' opacity="0.18"');
  s += R(x0, ty, w, h, wall, OL(ol, 3));
  let planks = ''; for (let xx = x0 + 15; xx < x1; xx += 15) planks += T`M${xx} ${ty + 4}L${xx} ${PY - 2}`;
  s += S(planks, wallD, 1.6, ' opacity="0.7"');
  s += R(x1 - 20, ty + 2, 18, h - 3, wallD, ' opacity="0.4"');
  // roof: a gentle slope with overhang
  s += P(T`M${x0 - 14} ${ty + 6}L${x0 - 6} ${ty - 30}L${x1 + 6} ${ty - 30}L${x1 + 14} ${ty + 6}Z`, roof, OL(roofD, 3));
  s += S(T`M${x0 - 10} ${ty - 12}L${x1 + 10} ${ty - 12}`, roofD, 2, ' opacity="0.5"');
  // door (cream) with a little heart-free plain knob, and a window with a curtain
  s += R(x0 + 14, ty + 26, 36, h - 26, tone(m, '#E9DDC6'), OL(ol, 2.6)) + S(T`M${x0 + 14} ${ty + 54}L${x0 + 50} ${ty + 54}`, ol, 1.6, ' opacity="0.6"') + C(x0 + 43, ty + 62, 2.6, ol);
  const wx = x0 + 64, wy = ty + 22;
  s += R(wx, wy, 38, 30, tone(m, m === 'rain' ? GLOW : '#DDEBEE'), OL(ol, 2.6)) + S(T`M${wx + 19} ${wy}L${wx + 19} ${wy + 30}M${wx} ${wy + 15}L${wx + 38} ${wy + 15}`, ol, 2);
  s += S(T`M${wx + 3} ${wy + 2}L${wx + 10} ${wy + 12}`, '#FFFFFF', 2, ' opacity="0.8"');
  // a climbing plant on the corner
  s += S(T`M${x1 - 4} ${PY}Q${x1 + 6} ${PY - 40} ${x1 - 6} ${PY - 70}Q${x1 - 14} ${PY - 90} ${x1 - 2} ${ty - 6}`, tone(m, '#86AE79'), 3);
  for (const [dx, dy] of [[2, -20], [-6, -46], [-10, -76], [0, -96]]) s += E(x1 + dx, PY + dy, 7, 4.5, tone(m, '#9CC48E'), OL(tone(m, '#7DA671'), 1.4) + ` transform="rotate(-30 ${f(x1 + dx)} ${f(PY + dy)})"`);
  return s;
}
function bench(m, x) {
  const c = tone(m, '#CBA882'), cd = dk(c, 0.28), cl = lt(c, 0.25);
  let s = E(x, PY + 1, 52, 4, '#5E6E58', ' opacity="0.18"');
  s += R(x - 44, PY - 30, 7, 30, cd, ' rx="2"') + R(x + 37, PY - 30, 7, 30, cd, ' rx="2"');
  s += R(x - 50, PY - 34, 100, 9, c, OL(cd, 2.2) + ' rx="3"') + R(x - 46, PY - 62, 92, 8, c, OL(cd, 2.2) + ' rx="3"') + R(x - 46, PY - 50, 92, 8, c, OL(cd, 2.2) + ' rx="3"');
  s += R(x - 44, PY - 64, 6, 32, cd, ' rx="2"') + R(x + 38, PY - 64, 6, 32, cd, ' rx="2"');
  s += S(T`M${x - 44} ${PY - 32}L${x + 40} ${PY - 32}`, cl, 1.6, ' opacity="0.7"');
  // a folded cream cushion
  s += P(T`M${x - 30} ${PY - 34}Q${x - 30} ${PY - 46} ${x - 16} ${PY - 46}L${x - 2} ${PY - 46}Q${x + 6} ${PY - 46} ${x + 4} ${PY - 34}Z`, tone(m, '#F2E4CF'), OL(tone(m, '#C9B392'), 2));
  return s;
}
function compost(m, x) {
  const c = tone(m, '#B9946E'), cd = dk(c, 0.28);
  let s = E(x, PY + 1, 40, 4, '#5E6E58', ' opacity="0.18"');
  s += blobOL([[x - 14, PY - 44, 12], [x + 6, PY - 46, 14], [x + 22, PY - 42, 10]], tone(m, '#9FBE88'), tone(m, '#7F9F6C'), 2);
  for (let i = 0; i < 4; i++) s += R(x - 34, PY - 12 - i * 12, 68, 10, i % 2 ? lt(c, 0.08) : c, OL(cd, 2) + ' rx="2"');
  s += R(x - 36, PY - 50, 7, 50, cd, ' rx="2"') + R(x + 29, PY - 50, 7, 50, cd, ' rx="2"');
  return s;
}
function tuft(m, x, y, sc = 1, col) {
  col = col || tone(m, '#86B474');
  return P(T`M${x - 9 * sc} ${y}Q${x - 8 * sc} ${y - 9 * sc} ${x - 12 * sc} ${y - 15 * sc}Q${x - 3 * sc} ${y - 9 * sc} ${x - 1 * sc} ${y - 3 * sc}Q${x} ${y - 13 * sc} ${x + 2 * sc} ${y - 19 * sc}Q${x + 5 * sc} ${y - 10 * sc} ${x + 4 * sc} ${y - 3 * sc}Q${x + 8 * sc} ${y - 10 * sc} ${x + 13 * sc} ${y - 13 * sc}Q${x + 9 * sc} ${y - 5 * sc} ${x + 9 * sc} ${y}Z`, col);
}
function mid(m) {
  const M = MEADOW[m], L = LAWN[m];
  let s = '';
  // lawn behind and under the fence: opaque from WL down, MEADOW.near → LAWN at the base line
  s += R(0, WL, W, 300 - WL, 'url(#lw)');
  s += fence(m);
  // hedges
  s += both(x => hedge(m, x, 150, 70, 3), 60, 80) + both(x => hedge(m, x, 110, 56, 4), 650, 60) + both(x => hedge(m, x, 130, 64, 5), 1060, 70);
  // hollyhock clumps
  let hh = '';
  const clumps = [[160, 0], [184, 1], [208, 3], [372, 2], [394, 0], [770, 1], [792, 3], [815, 0], [1150, 2], [1176, 1]];
  clumps.forEach(([x, ci], i) => { const hgt = 128 + ((i * 37) % 40); hh += both(xx => hollyhock(m, xx, hgt, ci, 40 + i), x, 34); });
  s += hh;
  s += shed(m, 510);
  s += bench(m, 290);
  s += compost(m, 920);
  // grass tufts along the fence foot
  let tf = ''; for (let x = 20; x < W; x += 60) tf += both(xx => tuft(m, xx, PY + 3, 0.9), x + ((x * 7) % 23), 14);
  s += tf;
  const defs = lg('lw', [[0, M.near], [0.55, M.near], [1, L]], V);
  return svg(W, 300, s, defs);
}

// =====================================================================================================
// GROUND (0 0 1200 260): soft lawn, stepping stones, clover; rain/rainbow puddles
// =====================================================================================================
function stone(m, x, y, rx, ry, rot, wet) {
  const c = tone(m, wet ? '#C4C1BA' : '#DAD3C6'), cd = dk(c, 0.2), cl = lt(c, 0.35);
  return g(E(0, 3, rx, ry, cd, ' opacity="0.45"') + E(0, 0, rx, ry, c, OL(cd, 2)) + E(-rx * 0.25, -ry * 0.3, rx * 0.45, ry * 0.32, cl, ' opacity="0.6"') + (wet ? E(rx * 0.2, -ry * 0.1, rx * 0.25, ry * 0.18, '#FFFFFF', ' opacity="0.5"') : ''),
    ` transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)})"`);
}
function puddle(m, x, y, rx, ry) {
  const sky = m === 'rain' ? '#B8C6D2' : '#CFE7F2', ed = dk(LAWN_SHADE[m], 0.1);
  return E(x, y + 2, rx + 4, ry + 3, ed, ' opacity="0.4"') + E(x, y, rx, ry, tone(m, sky), OL(tone(m, '#A6B9C4'), 1.6)) +
    E(x - rx * 0.3, y - ry * 0.25, rx * 0.4, ry * 0.22, '#FFFFFF', ' opacity="0.55"') +
    (m === 'rainbow' ? E(x + rx * 0.2, y + ry * 0.1, rx * 0.35, ry * 0.18, '#F6E2DA', ' opacity="0.6"') : '') +
    E(x + rx * 0.15, y + ry * 0.05, rx * 0.55, ry * 0.45, 'none', OL('#FFFFFF', 1.2) + ' opacity="0.45"');
}
function ground(m) {
  const L = LAWN[m], LS = LAWN_SHADE[m], LB = LAWN_BOTTOM[m];
  const wet = m === 'rain' || m === 'rainbow';
  let s = R(0, GROUND_LINE, W, 260 - GROUND_LINE, 'url(#gl)');
  // faint wide mowing stripes (period 200)
  let st = ''; for (let x = 0; x < W; x += 200) st += T`M${x} ${GROUND_LINE}L${x + 100} ${GROUND_LINE}L${x + 130} 260L${x + 30} 260Z`;
  s += P(st, lt(L, 0.25), ' opacity="0.22"');
  // soft shadow line under the fence
  s += R(0, GROUND_LINE, W, 6, LS, ' opacity="0.35"');
  // stepping stones: a gentle wandering row near the top (period 1200, wraps)
  const q = rng(21);
  let ss = '';
  for (let x = 30; x < W; x += 75) {
    const y = 74 + 10 * Math.sin(2 * Math.PI * x / 600), rx = 24 + q() * 5, ry = 11 + q() * 2, rot = (q() - 0.5) * 14;
    ss += both(xx => stone(m, xx, y, rx, ry, rot, wet), x, rx + 2);
  }
  s += ss;
  // clover patches and tiny daisies (white / cream, sparse; calmer lower down)
  const q2 = rng(33); let cl = '', dz = '';
  for (let i = 0; i < 26; i++) {
    const x = q2() * W, y = 104 + q2() * 70;
    cl += both(xx => tuft(m, xx, y, 0.65 + q2() * 0.3, mix(LS, L, 0.3)), x, 10);
  }
  for (let i = 0; i < 18; i++) {
    const x = q2() * W, y = 52 + q2() * 120;
    dz += both(xx => C(xx - 3, y, 2.6, '#FBF8EE') + C(xx + 3, y, 2.6, '#FBF8EE') + C(xx, y - 3, 2.6, '#FBF8EE') + C(xx, y + 3, 2.6, '#FBF8EE') + C(xx, y, 1.8, tone(m, '#F2DFA6')), x, 6);
  }
  s += g(cl, ' opacity="0.8"') + g(dz, m === 'rain' ? ' opacity="0.7"' : '');
  if (wet) s += puddle(m, 250, 128, 46, 10) + puddle(m, 860, 140, 34, 8) + puddle(m, 1130, 112, 22, 6) + (m === 'rain' ? puddle(m, 560, 160, 28, 7) : '');
  const defs = lg('gl', [[0, L], [0.4, mix(L, LB, 0.5)], [1, LB]], V);
  return svg(W, 260, s, defs);
}

// =====================================================================================================
// TREE (0 0 260 420): round leafy garden fruit tree
// =====================================================================================================
function tree(m) {
  const rain = m === 'rain', rbw = m === 'rainbow', breezy = m === 'breezy';
  const tc = tone(m, rain ? '#A5856A' : '#B8946F'), td = dk(tc, 0.32);
  const L0 = rain ? { c: '#76A274', s: '#5E8A61', l: '#96BE90' } : LEAF;
  const lc = tone(m, L0.c), ls = tone(m, L0.s), ll = tone(m, L0.l), lo = dk(ls, 0.32);
  const cx = 128, cy = 150, sx = breezy ? 6 : 0;   // breezy: crown pushed a touch downwind
  let s = E(130, 414, 58, 7, '#4E6A48', ' opacity="0.2"');
  // trunk with a root flare + two branches into the crown
  s += P(T`M104 416Q118 404 118 380L120 270Q112 240 92 214L102 208Q122 228 128 250Q136 222 162 204L170 212Q146 236 142 270L142 380Q142 404 156 416Z`, tc, OL(td, 3));
  s += P(T`M132 412Q136 400 136 380L137 276Q140 250 160 220L164 224Q146 252 142 276L142 380Q142 402 150 412Z`, dk(tc, 0.12), ' opacity="0.7"');
  s += S('M124 380Q122 340 124 300M126 360L132 352', lt(tc, 0.3), 2.2, ' opacity="0.6"');
  // crown: back (shade) blob, main blob, highlight blobs
  const back = [[cx + sx - 70, cy + 22, 52], [cx + sx + 72, cy + 26, 50], [cx + sx, cy + 56, 60], [cx + sx - 40, cy - 52, 48], [cx + sx + 44, cy - 48, 50], [cx + sx, cy - 82, 46]];
  const main = [[cx + sx - 62, cy + 10, 48], [cx + sx + 62, cy + 12, 48], [cx + sx, cy + 36, 58], [cx + sx - 34, cy - 50, 46], [cx + sx + 38, cy - 44, 48], [cx + sx, cy - 72, 44], [cx + sx, cy - 8, 66]];
  s += blobOL(back, ls, lo, 3.2);
  s += blobOL(main, lc, lo, 3.2);
  // inner shade (lower right) + highlight (upper left)
  s += P(blob([[cx + sx + 50, cy + 30, 34], [cx + sx + 10, cy + 58, 36], [cx + sx + 70, cy - 4, 24]]), ls, ' opacity="0.55"');
  s += P(blob([[cx + sx - 44, cy - 56, 24], [cx + sx - 62, cy - 10, 20], [cx + sx - 10, cy - 84, 20]]), ll, ' opacity="0.8"');
  // leaf curls
  s += S(T`M${cx + sx - 30} ${cy + 2}q5 6 12 4M${cx + sx + 22} ${cy - 34}q5 6 12 4M${cx + sx - 12} ${cy + 42}q5 6 12 4M${cx + sx + 52} ${cy + 18}q4 5 10 3M${cx + sx - 70} ${cy - 34}q4 5 10 3`, lo, 2, ' opacity="0.4"');
  // fruit: soft apricot (muted, not answer orange)
  const fr = tone(m, '#F2C3A0'), frd = dk(fr, 0.25);
  for (const [dx, dy] of [[-52, 16], [30, -30], [58, 40], [-18, 52], [-36, -38], [8, 8], [80, -6]]) {
    const x = cx + sx + dx, y = cy + dy;
    s += C(x, y, 9.5, fr, OL(frd, 2)) + C(x - 3, y - 3, 3, '#FFFFFF', ' opacity="0.7"') + S(T`M${x} ${y - 9}L${x + 2} ${y - 13}`, td, 1.8) + E(x + 5, y - 13, 4, 2, lc, ` transform="rotate(-25 ${f(x + 5)} ${f(y - 13)})"`);
  }
  if (rain) {   // wet: drips hanging from the crown edge + shiny streaks
    for (const [x, y] of [[66, 204], [118, 214], [176, 206], [210, 160], [44, 150], [154, 76]]) s += P(T`M${x} ${y - 6}Q${x + 4} ${y + 1} ${x} ${y + 3}Q${x - 4} ${y + 1} ${x} ${y - 6}Z`, '#E9F2F7', OL('#B9CCD8', 1) + ' opacity="0.95"');
    s += S(T`M${cx - 58} ${cy - 20}q10 -14 26 -16M${cx + 20} ${cy - 86}q12 -6 24 0`, '#E9F2F7', 2.6, ' opacity="0.6"');
  }
  if (rbw) {    // sparkly: a few small four-point glints on the crown
    const tw = (x, y, r) => P(T`M${x} ${y - r}Q${x + r * 0.15} ${y - r * 0.15} ${x + r} ${y}Q${x + r * 0.15} ${y + r * 0.15} ${x} ${y + r}Q${x - r * 0.15} ${y + r * 0.15} ${x - r} ${y}Q${x - r * 0.15} ${y - r * 0.15} ${x} ${y - r}Z`, '#FFFDF4');
    s += tw(cx - 50, cy - 64, 9) + tw(cx + 66, cy - 30, 7) + tw(cx - 70, cy + 34, 6) + tw(cx + 22, cy + 64, 7) + tw(cx + 4, cy - 104, 6);
    s += C(cx - 50, cy - 64, 12, '#FFFFFF', ' opacity="0.25"');
  }
  return svg(260, 420, s);
}

// =====================================================================================================
// SUN, CLOUDS, RAINBOW
// =====================================================================================================
function sun() {
  const d = rg('h', [[0, '#FFF6DC', 0.9], [0.45, '#FFF2CF', 0.42], [1, '#FFF2CF', 0]]);
  let rays = ''; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, r0 = 54, r1 = i % 2 ? 66 : 72; rays += T`M${100 + Math.cos(a) * r0} ${100 + Math.sin(a) * r0}L${100 + Math.cos(a) * r1} ${100 + Math.sin(a) * r1}`; }
  return svg(200, 200, C(100, 100, 98, 'url(#h)') + S(rays, '#FFF0C4', 6) + C(100, 100, 46, '#FFF2CC', OL('#F2DCA6', 4)) + C(100, 100, 38, '#FFF8E2') + E(86, 84, 13, 8, '#FFFFFF', ' opacity="0.85" transform="rotate(-35 86 84)"'), d);
}
function cloud(type) {
  const blobs = type === 'a' || type === 'rain' ? [[70, 92, 38], [118, 70, 50], [172, 62, 44], [214, 84, 36], [250, 100, 26], [40, 108, 22]] : [[60, 96, 28], [100, 80, 36], [148, 74, 40], [196, 86, 32], [236, 100, 24], [34, 108, 18]];
  let body = '';
  for (const [x, y, rr] of blobs) body += `M${x - rr} ${y}a${rr} ${rr} 0 1 0 ${2 * rr} 0a${rr} ${rr} 0 1 0 ${-2 * rr} 0Z`;
  body += `M20 106Q20 124 44 124L262 124Q282 124 280 108L276 98L22 98Z`;
  const shade = `M20 112Q24 128 46 128L260 128Q282 128 282 112Q270 118 250 116Q200 122 150 116Q100 122 60 116Q34 118 20 112Z`;
  if (type === 'rain') {   // grey-lilac rain cloud: darker belly, soft lighter top
    return svg(300, 140, P(body, '#BDBCCE') + P('M20 100Q24 128 46 128L260 128Q282 128 282 104Q270 112 250 110Q200 116 150 110Q100 116 60 110Q34 112 20 100Z', '#A4A3BA') +
      E(112, 52, 30, 10, '#D2D1E0', ' opacity="0.9"') + E(176, 46, 22, 8, '#D2D1E0', ' opacity="0.8"'));
  }
  return svg(300, 140, P(body, '#FFFFFF') + P(shade, '#E6ECF3', ' opacity="0.9"') + E(108, 58, 22, 9, '#FFFFFF', ' opacity="0.9"'));
}
function rainbow() {
  // a soft semi-transparent arc centred at (600, 600), bands outer → inner, legs fade out towards the bottom
  const bands = ['#F2B3AE', '#F5CDA4', '#F4E3A8', '#C4E2B6', '#B2D6EC', '#C8BEE6'];
  const R0 = 560, bw = 17;
  let arcs = '';
  bands.forEach((c, i) => { const rr = R0 - bw * (i + 0.5); arcs += `<path d="${T`M${600 - rr} 600A${rr} ${rr} 0 0 1 ${600 + rr} 600`}" fill="none" stroke="${c}" stroke-width="${bw + 1}"/>`; });
  const defs = `<filter id="b" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="2.2"/></filter>` +
    `<linearGradient id="fd" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="600">${stops([[0, '#FFFFFF'], [0.62, '#FFFFFF'], [1, '#FFFFFF', 0]])}</linearGradient>` +
    `<mask id="mk" maskUnits="userSpaceOnUse" x="0" y="0" width="1200" height="600"><rect x="0" y="0" width="1200" height="600" fill="url(#fd)"/></mask>`;
  return svg(1200, 600, g(g(arcs, ' filter="url(#b)"'), ' opacity="0.55" mask="url(#mk)"'), defs);
}

// =====================================================================================================
// PARTICLES (0 0 32 32)
// =====================================================================================================
function particles() {
  const out = {};
  out.mote = svg(32, 32, C(16, 16, 15, 'url(#m)') + C(16, 16, 3, '#FFFBEE', ' opacity="0.9"'), rg('m', [[0, '#FFF7E2', 0.8], [0.4, '#FFF1D4', 0.3], [1, '#FFF1D4', 0]]));
  out.sparkle = svg(32, 32, C(16, 16, 15, 'url(#k)') + P('M16 1Q17.7 14.3 31 16Q17.7 17.7 16 31Q14.3 17.7 1 16Q14.3 14.3 16 1Z', '#FFF6DA') + P('M16 7.5Q16.9 15.1 24.5 16Q16.9 16.9 16 24.5Q15.1 16.9 7.5 16Q15.1 15.1 16 7.5Z', '#FFFFFF'),
    rg('k', [[0, '#FFF8E0', 0.6], [1, '#FFF8E0', 0]]));
  const starPts = (cx, cy, ro, ri) => { const p = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? ri : ro; p.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]); } return p; };
  out.star = svg(32, 32, C(16, 16, 15, 'url(#t)') + P(poly(starPts(16, 16.8, 11.5, 5.4)), '#FFF3CF', OL('#FFF3CF', 2.4)) + P(poly(starPts(15.6, 16.2, 6.5, 3)), '#FFFFFF'),
    rg('t', [[0, '#FFF6DA', 0.45], [1, '#FFF6DA', 0]]));
  out.dot = svg(32, 32, C(16, 16, 13, '#FFFFFF') + P('M3 16a13 13 0 1 0 26 0a13 13 0 1 0 -26 0ZM3.6 14.8a11.2 11.2 0 1 0 22.4 0a11.2 11.2 0 1 0 -22.4 0Z', '#DADADA', ' fill-rule="evenodd"') + E(11.5, 11, 4.2, 2.8, '#FFFFFF', ' transform="rotate(-35 11.5 11)"'));
  out.confetti_a = svg(32, 32, `<g transform="rotate(18 16 16)"><rect x="8" y="11" width="16" height="10" rx="2.5" fill="#FFFFFF"/><rect x="8" y="16.5" width="16" height="4.5" rx="2" fill="#D8D8D8"/></g>`);
  out.confetti_b = svg(32, 32, S('M5 21Q9 11 13 19T21 17T27 11', '#DADADA', 4.6) + S('M5 20.3Q9 10.3 13 18.3T21 16.3T27 10.3', '#FFFFFF', 2.6));
  // garden leaves: a round sage leaf and a lighter oval leaf (muted, never answer green)
  out.leaf_a = svg(32, 32, `<g transform="rotate(-20 16 16)">` + P('M4 17Q9 5 22 6Q29 7 29 15Q24 26 12 25Q6 24 4 17Z', LEAF.c, OL('#5C8A5A', 1.6)) +
    P('M4 17Q16 18 29 15Q24 26 12 25Q6 24 4 17Z', LEAF.s, ' opacity="0.45"') + S('M3 18Q15 16 27 11M12 16.5L15 11M18 15L21 9.5M14 17L17 21M20 15.5L23 19', '#5C8A5A', 1.1, ' opacity="0.85"') + `</g>`);
  out.leaf_b = svg(32, 32, `<g transform="rotate(30 16 16)">` + P('M16 3Q25 10 24 19Q22 27 16 29Q10 27 8 19Q7 10 16 3Z', LEAF.l, OL('#6A9A64', 1.6)) +
    P('M16 3Q25 10 24 19Q22 27 16 29Q19 16 16 3Z', LEAF.c, ' opacity="0.6"') + S('M16 30L16 6M16 13L12.5 10.5M16 18L11.5 15M16 13L19.5 10.5M16 18L20.5 15', '#6A9A64', 1.1) + `</g>`);
  // fluff: a dandelion seed — a thin stem, a tiny seed and a soft white parachute of fine rays
  let rays = ''; for (let i = 0; i < 11; i++) { const a = Math.PI * (1.08 + i * 0.084); rays += T`M16 13L${16 + Math.cos(a) * 12} ${13 + Math.sin(a) * 11}`; }
  let tips = ''; for (let i = 0; i < 11; i++) { const a = Math.PI * (1.08 + i * 0.084); tips += C(16 + Math.cos(a) * 12, 13 + Math.sin(a) * 11, 1.6, '#FFFFFF', ' opacity="0.9"'); }
  out.fluff = svg(32, 32, C(16, 9, 10, 'url(#fl)') + S(rays, '#FFFFFF', 1.1, ' opacity="0.95"') + tips + S('M16 13L16 25', '#E3DCCB', 1.4) + E(16, 27, 1.6, 2.6, '#C9B48E'),
    rg('fl', [[0, '#FFFFFF', 0.55], [1, '#FFFFFF', 0]]));
  // rain: a slanted soft streak (white-blue, fades at the tail)
  out.rain = svg(32, 32, S('M22 2L10 30', 'url(#r)', 3.2), `<linearGradient id="r" gradientUnits="userSpaceOnUse" x1="22" y1="2" x2="10" y2="30">${stops([[0, '#FFFFFF', 0], [0.5, '#EEF4F8', 0.7], [1, '#FFFFFF', 0.95]])}</linearGradient>`);
  // splash: a flat ring with two tiny hops
  out.splash = svg(32, 32, E(16, 22, 13, 5, 'none', OL('#FFFFFF', 2.2) + ' opacity="0.9"') + E(16, 22, 7, 2.6, 'none', OL('#FFFFFF', 1.4) + ' opacity="0.6"') + C(8, 13, 1.8, '#FFFFFF') + C(24, 12, 1.6, '#FFFFFF') + C(16, 9, 1.4, '#FFFFFF', ' opacity="0.8"'));
  // droplet: a teardrop with a highlight
  out.droplet = svg(32, 32, P('M16 3Q24 15 24 20Q24 28 16 28Q8 28 8 20Q8 15 16 3Z', '#DDEEF6', OL('#A8C9DA', 1.6)) + E(12.5, 19, 2, 3.6, '#FFFFFF', ' opacity="0.9"'));
  // dust: soft light garden-earth puff
  out.dust = svg(32, 32, C(13, 18, 10, 'url(#d)') + C(20, 14, 10, 'url(#d)') + C(19, 21, 9, 'url(#d)'), rg('d', [[0, '#F6F0E2', 0.9], [0.6, '#E2D6BE', 0.45], [1, '#E2D6BE', 0]]));
  // petal: a soft pink-white flower petal with a notch and a crease
  out.petal = svg(32, 32, `<g transform="rotate(-25 16 16)">` + P('M16 29Q6 22 7 12Q8 4 13 4Q15 4 16 7Q17 4 19 4Q24 4 25 12Q26 22 16 29Z', '#F8E1E7', OL('#D9AEBB', 1.5)) +
    P('M16 29Q22 22 23 13Q24 7 20 5Q24 12 16 29Z', '#EFC9D4', ' opacity="0.7"') + S('M16 27Q15 18 16 9', '#E3B9C5', 1.1, ' opacity="0.8"') + E(12, 12, 2.2, 4, '#FFFFFF', ' opacity="0.8" transform="rotate(15 12 12)"') + `</g>`);
  return out;
}

// =====================================================================================================
function main() {
  const env = path.join(A, 'env'), par = path.join(A, 'particles');
  fs.mkdirSync(env, { recursive: true }); fs.mkdirSync(par, { recursive: true });
  const wr = (dir, n, s) => fs.writeFileSync(path.join(dir, n + '.svg'), s);
  for (const m of MOODS) { wr(env, 'far_' + m, far(m)); wr(env, 'mid_' + m, mid(m)); wr(env, 'ground_' + m, ground(m)); wr(env, 'tree_' + m, tree(m)); }
  wr(env, 'sun', sun()); wr(env, 'cloud_a', cloud('a')); wr(env, 'cloud_b', cloud('b')); wr(env, 'cloud_rain', cloud('rain')); wr(env, 'rainbow', rainbow());
  const ps = particles();
  for (const k of Object.keys(ps)) wr(par, k, ps[k]);
  for (const old of ['sand', 'banana']) { const p = path.join(par, old + '.svg'); if (fs.existsSync(p)) fs.unlinkSync(p); }
  console.log('wrote env (' + MOODS.length * 4 + ' layers + sun, clouds, rainbow) and particles: ' + Object.keys(ps).join(', '));
}
// SEA / SAND / SAND_BOTTOM are the old table names the render copies: SEA = MEADOW (far fill), SAND = LAWN, SAND_BOTTOM = LAWN_BOTTOM
module.exports = { MOODS, SKY, MEADOW, LAWN, LAWN_SHADE, LAWN_BOTTOM, SEA: MEADOW, SAND: LAWN, SAND_SHADE: LAWN_SHADE, SAND_BOTTOM: LAWN_BOTTOM, RIM, HAZE, MID_BASE, GROUND_LINE, FAR_BOTTOM, HORIZON, WL, PY, PALM };
if (require.main === module) main();
