// Coco's Star Camp: mountain-campsite environment + particle art generator (100 % original, hand-laid flat-cartoon SVG).
// Writes game/assets/default/env/{far,mid,ground}_{morning,noon,sunset,night}.svg, env/{sun,moon,cloud_a,cloud_b,glow}.svg
// and game/assets/default/particles/{firefly,feather,splash,leaf_a,leaf_b,petal}.svg (dust.svg belongs to the character
// artist; the other particles are kept as they are). (DESIGN §0 / §4.3)
// Usage: node tools/art_env.js        Preview scenes + seam proof: node tools/env_scenes.js
//
// Tiling: every tileable layer is 1200 wide. Periodic shapes are drawn with copies shifted by ±1200 (the viewBox clips
// them) and periodic curves use periods that divide 1200, so the left and right edges match pixel for pixel.
// Geometry is identical in all four moods (only colours change; sunset/night add the campfire flames + smoke, night adds
// lit tents / lanterns at the same spots) so render can crossfade moods layer by layer.
// Colour rule (DESIGN §0/§3): calm, slightly desaturated camp; no answer hue in a large area (the meadow is a soft
// yellow-green, the lake a grey-blue, the tents cream and sage, the ridges blue-violet).
//
// Layer anchors (viewBox px; env_scenes.js envLayout() has the screen maths) — same anchors as the old street:
//   far     0 0 1200 720 : layered mountain ridges (one snowy peak at x 600), mist bands, a forested foot ridge; base 720.
//                          Above y ≈ 160 transparent. Only y < ≈ 420 shows above the tree line.
//   mid     0 0 1200 300 : pine + birch wood edge (tops y 55–170), lake strip y 222–262 with a jetty (x 860) and a canoe
//                          (x 1150), near shore with the sage tent (x 140), campfire (x 330), signpost (x 440), cream tent
//                          (x 1030), two lanterns (x 40, 925); bases on y 290 (MID_BASE) = wall line.
//                          Glow heads: MID_LAMPS (for render's night glow).
//   ground  0 0 1200 260 : meadow; y 0 = wall line, GROUND_LINE = 150 = groundY (feet line); pale dirt path around
//                          y 60–100, stones, clover, pine cones; the bottom rows are ROAD[m] (= deep meadow) so render's
//                          fill below the tile continues it.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const W = 1200;
const MOODS = ['spring', 'summer', 'autumn', 'winter'];
const MID_BASE = 290, GROUND_LINE = 150;
// glow heads in mid viewBox px (render.js envLayout() copies these): the campfire flames and the two hanging lanterns
const MID_LAMPS = [{ x: 330, y: 258 }, { x: 40, y: 214 }, { x: 925, y: 214 }];
const f = n => (Math.round(n * 10) / 10).toString();

// ---------------- helpers ----------------
const hex = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
const mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase();
const P = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const R = (x, y, w, h, fill, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}"${extra}/>`;
const C = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${extra}/>`;
const E = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${extra}/>`;
const S = (d, col, w, extra = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f(w)}"${extra.includes('stroke-linecap') ? '' : ' stroke-linecap="round"'} stroke-linejoin="round"${extra}/>`;
const st = (col, w) => ` stroke="${col}" stroke-width="${f(w)}" stroke-linejoin="round"`;
const poly = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z';
const line = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L');
const rg = (id, stops, extra = '') => `<radialGradient id="${id}"${extra}>` + stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a !== 1 ? ` stop-opacity="${a}"` : ''}/>`).join('') + '</radialGradient>';
const lg = (id, stops, extra = ' x1="0" y1="0" x2="0" y2="1"') => `<linearGradient id="${id}"${extra}>` + stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a !== 1 ? ` stop-opacity="${a}"` : ''}/>`).join('') + '</linearGradient>';
function svg(w, h, body, defs = '', comment = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${comment ? `<!-- ${comment} -->` : ''}${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
}
// draw fn(x) once, plus a wrapped copy if it crosses an edge (l / r = horizontal extent left / right of x)
const wrap = (fn, x, l, r) => fn(x) + (x + r > W ? fn(x - W) : '') + (x - l < 0 ? fn(x + W) : '');
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// periodic ridge: key points [[x, y], …] with x in [0, 1200) → copies at ±1200 so the polygon tiles
const periodic = pts => { const s = [...pts].sort((a, b) => a[0] - b[0]); return [...s.map(p => [p[0] - W, p[1]]), ...s, ...s.map(p => [p[0] + W, p[1]])].filter(p => p[0] > -320 && p[0] < W + 320); };
const ridgePath = (pts, base) => { const q = periodic(pts); return poly([[q[0][0], base], ...q, [q[q.length - 1][0], base]]); };
// shaded facets: for each local peak, the slope towards the next valley on its right is in shadow
function facets(pts, base, k = 0.32) {
  const q = periodic(pts); let d = '';
  for (let i = 1; i < q.length - 1; i++) {
    if (q[i][1] < q[i - 1][1] && q[i][1] < q[i + 1][1]) {
      let j = i + 1; while (j < q.length - 1 && q[j + 1][1] > q[j][1]) j++;
      const pk = q[i], vl = q[j], mid = [pk[0] + (vl[0] - pk[0]) * k, base];
      d += poly([pk, ...q.slice(i + 1, j + 1), [vl[0], base], mid]);
    }
  }
  return d;
}

// ---------------- palettes ----------------
// exact sky gradient per mood (DESIGN §0); render paints top → bottom (y 0 → the wall line); sunset also blends a lilac top
const SKY = { spring: ['#CFE8EE', '#FFF1D9'], summer: ['#86C9EC', '#DDF2FA'], autumn: ['#F3A27E', '#FFE0AE'], winter: ['#1D2550', '#3E4A7C'] };
const SKY_LILAC = '#B190C6';
const INK = '#3B3F52';
// mood grading of the (noon-authored) camp colours
const GRADE = { spring: ['#FFF1D8', 0.12], summer: ['#FFFFFF', 0], autumn: ['#E8987A', 0.2], winter: ['#222C5A', 0.6] };
const g8 = (c, m) => mix(c, GRADE[m][0], GRADE[m][1]);
const dk = (c, t = 0.36) => mix(c, INK, t), lt = (c, t = 0.35) => mix(c, '#FFFFFF', t);
const LIT = '#FFD98A', LIT2 = '#FFEBB8';
const MEADOW = '#B2D08E', MEADOW_D = '#A2C482';                 // calm, yellower and softer than the answer green #4CC26B
const ROAD = {}; for (const m of MOODS) ROAD[m] = g8(MEADOW_D, m);   // fill below the ground tile (= the tile's bottom rows)

// mountains: blue-violet ink per mood, hazed toward the sky bottom with distance
const FAR_INK = { spring: '#7F88B4', summer: '#6F7FB2', autumn: '#86668F', winter: '#202860' };
const farCol = (m, t) => mix(SKY[m][1], FAR_INK[m], t);
const SNOW = { spring: ['#FBF7F0', '#CDD5EA'], summer: ['#F7F9FC', '#C7D1EA'], autumn: ['#FFEADB', '#D4AFC4'], winter: ['#B9C1E0', '#7E88B6'] };

// =====================================================================================================
// FAR: mountain ridges (0 0 1200 720), bottom anchored
// =====================================================================================================
// key points (x, y); all periodic over 1200. The snowy peak sits at x 600 (above the middle of the screen).
const BACK = [[0, 300], [70, 262], [150, 228], [230, 270], [300, 250], [360, 290], [430, 256], [480, 280], [760, 268], [820, 236], [880, 258], [960, 226], [1040, 262], [1110, 246]];
const MAIN = [[0, 336], [60, 318], [130, 280], [190, 300], [250, 268], [330, 322], [410, 304], [450, 290], [490, 262], [530, 220], [566, 178], [600, 140], [636, 176], [664, 196], [700, 236], [740, 270], [790, 312], [850, 290], [905, 270], [960, 300], [1030, 330], [1100, 304], [1150, 320]];
const FRONT = [[0, 392], [80, 372], [170, 384], [250, 360], [340, 392], [430, 380], [520, 398], [620, 376], [700, 392], [780, 366], [880, 390], [980, 374], [1080, 394], [1140, 378]];
function far(m) {
  const B = 720, night = m === 'winter';
  const back = farCol(m, night ? 0.22 : 0.3), main = farCol(m, night ? 0.34 : 0.52), front = farCol(m, night ? 0.6 : 0.7);
  const shade = c => mix(c, FAR_INK[m], night ? 0.3 : 0.24);
  const [snow, snowS] = SNOW[m];
  const mistC = night ? '#8C95C2' : SKY[m][1];
  const defs = lg('mist', [[0, mistC, 0], [0.5, mistC, night ? 0.35 : 0.7], [1, mistC, 0]]) +
    lg('fade', [[0, mix(farCol(m, night ? 0.66 : 0.8), '#5F8A78', night ? 0.1 : 0.22), 1], [1, farCol(m, night ? 0.75 : 0.86), 1]]);
  let o = '';
  // a few faint baked stars low over the ridges at night (render draws the main star field)
  if (night) { const q = rng(77); for (let i = 0; i < 30; i++) o += C(q() * W, 40 + q() * 200, 0.9 + q() * 1.3, '#F3F0FF', ` opacity="${f(0.35 + q() * 0.4)}"`); }
  o += P(ridgePath(BACK, B), back) + P(facets(BACK, B), shade(back), ' opacity="0.55"');
  o += R(0, 300, W, 70, 'url(#mist)');
  o += P(ridgePath(MAIN, B), main) + P(facets(MAIN, B), shade(main), ' opacity="0.7"');
  // snow cap on the big peak (+ its shadow side), and a whisper of snow on two shoulders
  // snowfield: follows the ridge from x 476 to 742 and comes down to y ≈ 300 in jagged tongues (the lower half is what
  // tall portrait shows under the star map)
  const cap = [[476, 276], [490, 262], [530, 220], [566, 178], [600, 140], [636, 176], [664, 196], [700, 236], [740, 270], [742, 272],
    [726, 284], [712, 276], [700, 300], [684, 280], [668, 306], [650, 282], [634, 312], [616, 284], [598, 316], [580, 286], [562, 306], [546, 280], [528, 300], [512, 280], [496, 290]];
  o += P(poly(cap), snow);
  o += P(poly([[600, 140], [636, 176], [664, 196], [700, 236], [740, 270], [742, 272], [726, 284], [712, 276], [700, 300], [684, 280], [668, 306], [650, 282], [634, 312], [616, 284], [604, 250], [612, 200], [603, 160]]), snowS);
  o += S('M566 178L548 206M530 220L516 248M636 176L650 214', snowS, 3, ' opacity="0.6"');
  o += P(poly([[600, 140], [588, 156], [572, 176], [590, 166]]), '#FFFFFF', ` opacity="${night ? 0.35 : 0.85}"`);
  for (const [x, y] of [[130, 280], [250, 268], [905, 270]]) o += wrap(xx => P(poly([[xx - 14, y + 13], [xx, y], [xx + 12, y + 11], [xx + 4, y + 9], [xx - 3, y + 15]]), snow, ' opacity="0.8"'), x, 16, 16);
  o += R(0, 345, W, 60, 'url(#mist)');
  o += P(ridgePath(FRONT, B), front) + P(facets(FRONT, B, 0.4), shade(front), ' opacity="0.6"');
  // forested foot ridge: a toothed band of tiny far pines
  const fr = rng(51); const teeth = []; let x = 0;
  while (x < W) { const h = 8 + fr() * 10; teeth.push([x, 428 - h * 0.15], [x + 5, 428 - h]); x += 10 + fr() * 3; }
  const tq = periodic(teeth.filter(p => p[0] < W));
  o += P(poly([[tq[0][0], B], ...tq.map(p => [p[0], p[1] + 0]), [tq[tq.length - 1][0], B]]), 'url(#fade)');
  o += R(0, 424, W, 50, 'url(#mist)', ' opacity="0.35"');
  return svg(W, 720, o, defs, `mountains ${m}; sky ${SKY[m][0]} -> ${SKY[m][1]}`);
}

// =====================================================================================================
// MID: wood edge, lake, camp (0 0 1200 300), bases on y 290
// =====================================================================================================
const PINE = '#5F8A78', BIRCH_LEAF = '#B4C48C', TRUNK = '#7A5A44', WOOD = '#B8916A', WOOD_D = '#8C6A4C', WOOD_L = '#D6B48C';
const LAKE = '#A9C7D2', STONE = '#B9B6AE';
const TENT_CREAM = ['#EDE2C8', '#D2C3A0', '#A8977A'], TENT_SAGE = ['#A3BB9E', '#84A081', '#5F7A5E'];
const BUNT = ['#D8AAA2', '#EDE3C8', '#93B5B1', '#E2CE9C'];   // dusty rose, cream, dusty teal, pale straw

// a pine: tiered zig-zag silhouette, right half shaded
function pine(x, base, h, w, col, sh, n = 4) {
  const top = base - h, L = [], Rr = [];
  for (let i = 1; i <= n; i++) {
    const y = top + h * (0.16 + 0.78 * i / n), hw = w / 2 * (0.32 + 0.68 * i / n);
    L.push([x - hw, y], [x - hw * 0.5, y - h * 0.07]); Rr.push([x + hw, y], [x + hw * 0.5, y - h * 0.07]);
  }
  L.pop(); Rr.pop();
  const sil = [[x, top], ...Rr, ...L.reverse()];
  const half = [[x, top], ...Rr, [x, top + h * 0.94]];
  return R(x - w * 0.05, base - h * 0.1, w * 0.1, h * 0.1, dk(TRUNK, 0.2)) + P(poly(sil), col) + P(poly(half), sh);
}
function birch(x, base, h, leaf, leafS, bark, mark) {
  let o = R(x - 3.5, base - h, 7, h, bark, ' rx="3"');
  for (let y = base - h + 12; y < base - 6; y += 15) o += R(x - 3.5, y, 4 + (y % 3), 2.4, mark);
  o += S(`M${f(x)} ${f(base - h * 0.55)}L${f(x + 14)} ${f(base - h * 0.75)}`, bark, 3);
  const cy = base - h - 4;
  o += E(x - 16, cy + 18, 24, 20, leafS) + E(x + 18, cy + 14, 22, 19, leafS) + E(x, cy, 26, 24, leaf) + E(x - 18, cy + 12, 18, 16, leaf) + E(x + 15, cy + 8, 18, 15, leaf);
  o += E(x - 7, cy - 8, 10, 6, lt(leaf, 0.3), ' opacity="0.7"');
  return o;
}
// canvas A-frame tent, 3/4 view: front triangle (door) at x, side roof to the right; lit = warm glow from inside
function tent(x, base, cols, m, lit) {
  const q = c => g8(c, m), [c0, c1, c2] = cols;
  const fw = 70, h = 104, sw = 74;                                // front half-width, height, side depth
  const peak = [x, base - h], backPeak = [x + sw, base - h - 8];
  let o = E(x + 36, base + 1, 118, 8, q('#6D8A5E'), ' opacity="0.35"');
  const wall = lit ? mix(c0, LIT2, 0.32) : q(c0), wallS = lit ? mix(q(c1), LIT, 0.3) : q(c1);
  // side roof (back, shaded) then front triangle
  o += P(poly([peak, backPeak, [x + fw + sw, base - 4], [x + fw, base]]), wallS, st(q(c2), 2.5));
  o += S(line([[x + fw * 0.5 + sw * 0.5, base - h * 0.5 - 4], [x + fw + sw * 0.5, base - 2]]), q(c2), 1.5, ' opacity="0.45"');
  o += P(poly([peak, [x + fw, base], [x - fw, base]]), wall, st(q(c2), 2.5));
  // door: open flaps tied back, dark (or glowing) inside
  const door = [[x, base - h + 26], [x + 29, base], [x - 29, base]];
  o += P(poly(door), lit ? 'url(#tentLit)' : q(dk(c2, 0.35)));
  o += P(poly([[x, base - h + 26], [x - 29, base], [x - 41, base], [x - 11, base - h + 36]]), lit ? mix(wall, '#FFFFFF', 0.25) : q(lt(c0, 0.2)), st(q(c2), 1.8));
  o += P(poly([[x, base - h + 26], [x + 29, base], [x + 39, base], [x + 11, base - h + 36]]), lit ? mix(wall, '#FFFFFF', 0.15) : q(c1), st(q(c2), 1.8));
  o += C(x - 15, base - 40, 3, q(dk(c2, 0.2))) + C(x + 15, base - 40, 3, q(dk(c2, 0.2)));
  // ridge pole tip + guy ropes + pegs
  o += S(line([[x, base - h], [x, base - h - 9]]), q(WOOD_D), 3) + S(line([[x + sw, base - h - 8], [x + sw, base - h - 16]]), q(WOOD_D), 3);
  o += S(line([[x, base - h - 4], [x - fw - 22, base + 1]]), q('#CFC3A6'), 1.4, ' opacity="0.9"') + S(line([[x + sw, base - h - 12], [x + fw + sw + 22, base - 2]]), q('#CFC3A6'), 1.4, ' opacity="0.9"');
  o += R(x - fw - 24, base - 4, 3, 6, q(WOOD_D)) + R(x + fw + sw + 20, base - 7, 3, 6, q(WOOD_D));
  // soft highlight on the front panel
  o += P(poly([[x - 4, base - h + 6], [x - 10, base - h + 18], [x - fw + 14, base - 6], [x - fw + 6, base - 6]]), '#FFFFFF', ` opacity="${m === 'winter' ? 0.06 : 0.18}"`);
  return o;
}
// a little bunting garland between two points (sag dip), flags in the muted bunting colours
function bunting(a, b, dip, m, n) {
  const q = c => g8(c, m), cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2 + dip;
  const at = t => [(1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * cx + t * t * b[0], (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * cy + t * t * b[1]];
  let o = S(`M${f(a[0])} ${f(a[1])}Q${f(cx)} ${f(cy)} ${f(b[0])} ${f(b[1])}`, q('#8C7A66'), 1.3);
  for (let i = 1; i <= n; i++) {
    const t0 = (i - 0.5) / (n + 0.5) * 0.98 + 0.01, p0 = at(t0), p1 = at(t0 + 0.6 / (n + 1));
    o += P(poly([p0, p1, [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2 + 9]]), q(BUNT[i % 4]));
  }
  return o;
}
function lanternPost(x, base, m, lit) {
  const q = c => g8(c, m);
  let o = R(x - 3, base - 92, 6, 92, q(WOOD_D), ' rx="2"') + R(x - 3, base - 92, 2, 92, q(WOOD_L), ' opacity="0.5"');
  o += S(`M${f(x)} ${f(base - 88)}H${f(x + 14)}`, q(WOOD_D), 4);              // little arm
  o += S(`M${f(x + 12)} ${f(base - 88)}V${f(base - 82)}`, q('#5A5250'), 1.5);
  const ly = base - 76;                                                         // lantern centre ≈ MID_LAMPS y (214)
  o += R(x + 5, ly - 8, 14, 3, q('#4E4A52'), ' rx="1"');
  o += R(x + 6, ly - 5, 12, 15, lit ? LIT2 : q('#D9DCD6'), st(q('#4E4A52'), 1.6) + ' rx="2.5"');
  if (lit) o += R(x + 9, ly - 2, 6, 9, '#FFFFFF', ' rx="2" opacity="0.8"');
  o += R(x + 5, ly + 10, 14, 3, q('#4E4A52'), ' rx="1"');
  o += E(x, base + 1, 9, 2.5, q('#6D8A5E'), ' opacity="0.35"');
  return o;
}
const LAMP_LANTERN_X = [40, 925];   // lantern x (= MID_LAMPS x); its post stands 12 px to the left

function mid(m) {
  const q = c => g8(c, m), night = m === 'winter', fire = m === 'autumn' || night;
  const pine1 = q(mix(PINE, SKY[m][1], 0.32)), pine1S = q(mix(dk(PINE, 0.15), SKY[m][1], 0.3));
  const pine2 = q(PINE), pine2S = q(dk(PINE, 0.22));
  const lake = q(LAKE), lakeD = q(dk(LAKE, 0.18)), lakeL = q(lt(LAKE, 0.45));
  const shore = q(MEADOW);
  let defs = lg('lakeG', [[0, lakeD, 1], [0.35, lake, 1], [1, lt(lake, 0.15), 1]]) +
    rg('tentLit', [[0, '#FFF4CF'], [0.6, LIT], [1, '#F2B25C']], ' cx="0.5" cy="0.75" r="0.7"') +
    rg('warm', [[0, LIT, 0.55], [0.5, LIT, 0.2], [1, LIT, 0]]) +
    rg('fireG', [[0, '#FFC66E', 0.6], [0.45, '#FFB35A', 0.22], [1, '#FFB35A', 0]]);
  let o = '';
  // --- back row of pines (hazier), tops ≈ y 70–140
  const r1 = rng(21); let x = -10;
  while (x < W) { const h = 120 + r1() * 46, w = 44 + r1() * 14, xx = x; o += wrap(z => pine(z, 214, h * 0.92, w, pine1, pine1S, 5), xx, w / 2, w / 2); x += 26 + r1() * 18; }
  // --- front row: pines + birches (fixed spots; low gaps behind the tents so the ridges show)
  const FRONTP = [[10, 150], [62, 112], [196, 128], [236, 160], [330, 118], [372, 146], [470, 132], [560, 150], [610, 118], [650, 162], [760, 140], [800, 112], [858, 150], [1000, 124], [1100, 156], [1150, 118]];
  const BIRCH = [[95, 100], [520, 116], [705, 104], [1060, 110]];
  const items = [...FRONTP.map(p => ['p', ...p]), ...BIRCH.map(p => ['b', ...p])].sort((a, b) => b[2] - a[2]);
  const bark = q('#EFEAE0'), mark = q('#5E5A5A'), leaf = q(BIRCH_LEAF), leafS = q(dk(BIRCH_LEAF, 0.16));
  for (const [k, px, h] of items) {
    if (k === 'p') o += wrap(z => pine(z, 218, h * 0.92, 0.42 * h + 6, pine2, pine2S, 5), px, 40, 40);
    else o += wrap(z => birch(z, 218, h * 0.92, leaf, leafS, bark, mark), px, 44, 44);
  }
  // --- lake strip y 222–262: reflections, ripples
  o += R(0, 212, W, 50, 'url(#lakeG)');
  o += R(0, 212, W, 6, q(dk(PINE, 0.3)), ' opacity="0.35"');
  const r2 = rng(5); let rip = '';
  for (let i = 0; i < 26; i++) { const rx = r2() * W, ry = 222 + r2() * 34, rw = 18 + r2() * 40; rip += wrap(z => `M${f(z)} ${f(ry)}h${f(rw)}`, rx, 0, rw); }
  o += S(rip, night ? '#C9D0EE' : lakeL, 2, ` opacity="${night ? 0.45 : 0.8}"`);
  if (night) o += S('M1060 230h60M1040 238h96M1068 246h44', '#F4EED8', 2.2, ' opacity="0.45"');   // moonlight on the water
  if (m === 'autumn') o += S('M1050 232h70M1030 240h96M1064 248h40', '#FFE0AE', 2.2, ' opacity="0.6"');
  // --- near shore: meadow strip from y 258 (gentle bank) to the base
  const bank = []; for (let bx = -10; bx <= W + 10; bx += 20) bank.push([bx, 260 + 2.5 * Math.sin(bx * Math.PI * 2 / 300)]);
  o += P(poly([...bank, [W + 10, 300], [-10, 300]]), shore);
  o += S(line(bank), q(dk(MEADOW, 0.12)), 2.5, ' opacity="0.6"');
  // --- shore grass tufts + a few flowers
  const r3 = rng(13); let tuft = '';
  for (let i = 0; i < 40; i++) { const tx = r3() * W, ty = 268 + r3() * 22, s = 4 + r3() * 4; tuft += wrap(z => `M${f(z - s)} ${f(ty)}L${f(z - s * 0.4)} ${f(ty - s * 1.6)}L${f(z)} ${f(ty)}L${f(z + s * 0.5)} ${f(ty - s * 1.4)}L${f(z + s)} ${f(ty)}`, tx, s, s); }
  o += S(tuft, q(dk(MEADOW, 0.18)), 1.6, ' opacity="0.8"');
  // --- jetty into the lake (x 880–940) + a canoe moored on the water (x 1150)
  const jq = c => q(c);
  o += '<g transform="translate(-45 0)">';
  o += R(888, 226, 4, 16, jq(WOOD_D)) + R(920, 226, 4, 16, jq(WOOD_D));
  o += P(poly([[884, 226], [928, 226], [944, 264], [870, 264]]), jq(WOOD));
  let pl = ''; for (let y = 232; y < 264; y += 6) { const t = (y - 226) / 38; pl += `M${f(884 - 14 * t)} ${f(y)}H${f(928 + 16 * t)}`; }
  o += S(pl, jq(WOOD_D), 1.4, ' stroke-linecap="butt" opacity="0.7"') + S('M884 226L870 264M928 226L944 264', jq(WOOD_D), 2);
  o += R(872, 262, 4, 10, jq(WOOD_D)) + R(938, 262, 4, 10, jq(WOOD_D)) + E(907, 228, 22, 2, '#FFFFFF', ' opacity="0.25"') + '</g>';
  o += wrap(z => {
    const cy = 246; let s = E(z, cy + 6, 50, 3, lakeD, ' opacity="0.5"');
    s += P(`M${f(z - 48)} ${f(cy - 6)}Q${f(z)} ${f(cy + 16)} ${f(z + 48)} ${f(cy - 6)}Q${f(z)} ${f(cy + 2)} ${f(z - 48)} ${f(cy - 6)}Z`, q('#C79A80'), st(q('#8E6450'), 2));
    s += S(`M${f(z - 40)} ${f(cy - 3)}Q${f(z)} ${f(cy + 4)} ${f(z + 40)} ${f(cy - 3)}`, q('#E8CDB6'), 1.6, ' opacity="0.8"');
    s += S(`M${f(z - 18)} ${f(cy - 12)}L${f(z + 16)} ${f(cy + 4)}`, q(WOOD_D), 2.5) + E(z + 19, cy + 5, 4, 2.5, q(WOOD_D));
    return s;
  }, 1150, 52, 52);
  // --- campfire ring (x 330) with log seats
  const cf = 330, cb = 276;
  if (fire) o += E(cf, cb, 70, 18, 'url(#fireG)');
  o += wrap(z => R(z - 22, cb - 7, 44, 11, q(WOOD), st(q(WOOD_D), 2) + ' rx="5"') + E(z + 22, cb - 1.5, 4, 5.5, q(WOOD_L), st(q(WOOD_D), 1.5)), cf - 62, 30, 30);
  o += wrap(z => R(z - 20, cb + 3, 40, 11, q(WOOD), st(q(WOOD_D), 2) + ' rx="5"') + E(z - 20, cb + 8.5, 4, 5.5, q(WOOD_L), st(q(WOOD_D), 1.5)), cf + 64, 30, 30);
  o += E(cf, cb + 2, 26, 7, q('#6E6A66'));
  o += S(`M${f(cf - 16)} ${f(cb + 2)}L${f(cf + 12)} ${f(cb - 10)}M${f(cf + 16)} ${f(cb + 2)}L${f(cf - 12)} ${f(cb - 10)}`, q(WOOD_D), 6);
  o += S(`M${f(cf - 16)} ${f(cb + 2)}L${f(cf + 12)} ${f(cb - 10)}`, q(WOOD), 3);
  if (fire) {
    o += P(`M${cf - 15} ${cb - 2}Q${cf - 18} ${cb - 18} ${cf - 6} ${cb - 26}Q${cf - 6} ${cb - 16} ${cf} ${cb - 14}Q${cf - 2} ${cb - 30} ${cf + 6} ${cb - 40}Q${cf + 8} ${cb - 26} ${cf + 14} ${cb - 22}Q${cf + 20} ${cb - 10} ${cf + 14} ${cb - 2}Z`, '#F0A04A');
    o += P(`M${cf - 9} ${cb - 2}Q${cf - 10} ${cb - 14} ${cf - 2} ${cb - 18}Q${cf} ${cb - 12} ${cf + 3} ${cb - 26}Q${cf + 10} ${cb - 14} ${cf + 9} ${cb - 2}Z`, '#FFD27A');
    o += P(`M${cf - 4} ${cb - 2}Q${cf - 4} ${cb - 9} ${cf + 1} ${cb - 13}Q${cf + 5} ${cb - 7} ${cf + 4} ${cb - 2}Z`, '#FFF3C9');
    o += S(`M${cf + 4} ${cb - 44}C${cf - 10} ${cb - 60} ${cf + 18} ${cb - 74} ${cf + 2} ${cb - 92}S${cf + 14} ${cb - 116} ${cf + 4} ${cb - 128}`, night ? '#A9B0CF' : '#F3E6DC', 5, ` opacity="${night ? 0.3 : 0.55}"`);
    o += C(cf + 8, cb - 52, 1.6, '#FFE3A0') + C(cf - 6, cb - 62, 1.3, '#FFE3A0', ' opacity="0.8"');
  }
  // stones of the ring (front half drawn over the logs)
  for (let i = 0; i < 9; i++) { const a = Math.PI * (0.05 + i * 0.9 / 8), sx = cf - Math.cos(a) * 26, sy = cb + 2 + Math.sin(a) * 7; o += E(sx, sy, 6, 4.2, q(STONE), st(q(dk(STONE, 0.3)), 1.4)); }
  // --- tents + bunting to the lantern posts
  o += tent(140, 290, TENT_SAGE, m, night);
  o += tent(1030, 290, TENT_CREAM, m, night);
  o += lanternPost(LAMP_LANTERN_X[0] - 12, 290, m, fire);
  o += lanternPost(LAMP_LANTERN_X[1] - 12, 290, m, fire);
  o += bunting([LAMP_LANTERN_X[0] - 12, 200], [140, 186], 12, m, 5);
  o += bunting([1030, 186], [LAMP_LANTERN_X[1] - 12, 200], 12, m, 4);
  // --- wooden signpost (x 440) with two arrow boards (tiny carved tent / wave marks, no text)
  const sx = 440, sb = 290;
  o += E(sx, sb + 1, 14, 3, q('#6D8A5E'), ' opacity="0.35"') + R(sx - 4, sb - 78, 8, 78, q(WOOD_D), ' rx="2"') + R(sx - 4, sb - 78, 3, 78, q(WOOD), ' opacity="0.6"');
  o += P(poly([[sx - 6, sb - 74], [sx + 34, sb - 74], [sx + 44, sb - 65], [sx + 34, sb - 56], [sx - 6, sb - 56]]), q(WOOD_L), st(q(WOOD_D), 2));
  o += P(poly([[sx + 6, sb - 50], [sx - 34, sb - 50], [sx - 44, sb - 41], [sx - 34, sb - 32], [sx + 6, sb - 32]]), q(WOOD_L), st(q(WOOD_D), 2));
  o += S(`M${sx + 6} ${sb - 60}L${sx + 13} ${sb - 70}L${sx + 20} ${sb - 60}Z`, q(WOOD_D), 1.8) + S(`M${sx - 30} ${sb - 41}q4 -4 8 0t8 0t8 0`, q(WOOD_D), 1.8);
  // --- winter: warm glows (tents, lanterns, fire) — the lit tent canvas is drawn by tent() already
  if (night) {
    o += E(140, 262, 92, 46, 'url(#warm)') + E(1030, 262, 92, 46, 'url(#warm)');
    for (const lx of LAMP_LANTERN_X) o += wrap(z => C(z, 214, 26, 'url(#warm)'), lx, 26, 26);
  } else if (m === 'autumn') for (const lx of LAMP_LANTERN_X) o += C(lx, 214, 16, 'url(#warm)', ' opacity="0.7"');
  return svg(W, 300, o, defs, `mountain camp ${m}`);
}

// =====================================================================================================
// GROUND: meadow + pale dirt path (0 0 1200 260)
// =====================================================================================================
function ground(m) {
  const q = c => g8(c, m), night = m === 'winter';
  const mead = q(MEADOW), meadD = q(MEADOW_D);
  const defs = lg('gm', [[0, mead, 1], [0.6, mix(mead, meadD, 0.6), 1], [1, meadD, 1]]);
  let o = R(0, 0, W, 260, 'url(#gm)') + R(0, 232, W, 28, ROAD[m]);
  o += R(0, 0, W, 6, q(dk(MEADOW, 0.2)), ' opacity="0.25"');
  // pale dirt path: centre y(x) = 74 + 16 sin(2πx/600) + 7 sin(2πx/400 + 1), half-thickness grows a little with depth
  const cy = x => 74 + 16 * Math.sin(2 * Math.PI * x / 600) + 7 * Math.sin(2 * Math.PI * x / 400 + 1);
  const top = [], bot = [];
  for (let x = -10; x <= W + 10; x += 10) { const c = cy(x), hw = 12 + (c - 50) * 0.12; top.push([x, c - hw]); bot.push([x, c + hw]); }
  o += P(poly([...top, ...bot.reverse().map(p => [p[0], p[1] + 3])]), q('#C9BA94'), ' opacity="0.7"');
  bot.reverse();
  o += P(poly([...top, ...[...bot].reverse()]), q('#E7DABB'));
  o += S(line(top.map(p => [p[0], p[1] + 2.5])), q('#F3EAD3'), 2, ' opacity="0.7"');
  const r = rng(99);
  let peb = '';
  for (let i = 0; i < 44; i++) { const x = r() * W, c = cy(x), y = c + (r() - 0.5) * 20, s = 1.4 + r() * 2.2; peb += wrap(z => E(z, y, s * 1.4, s, q('#CDBF9E')), x, 5, 5); }
  o += peb;
  // grass tufts (bigger towards the viewer)
  let tuft = '', tuftL = '';
  for (let i = 0; i < 120; i++) {
    const x = r() * W, y = 8 + r() * 248, s = 3 + y * 0.03 + r() * 2.5;
    if (Math.abs(y - cy(x)) < 22) { r(); continue; }
    const d = z => `M${f(z - s)} ${f(y)}L${f(z - s * 0.4)} ${f(y - s * 1.7)}L${f(z)} ${f(y)}L${f(z + s * 0.5)} ${f(y - s * 1.5)}L${f(z + s)} ${f(y)}`;
    if (r() < 0.75) tuft += wrap(d, x, s, s); else tuftL += wrap(d, x, s, s);
  }
  o += S(tuft, q(dk(MEADOW, 0.2)), 1.7, ' opacity="0.75"') + S(tuftL, q(lt(MEADOW, 0.35)), 1.6, ' opacity="0.8"');
  // clover patches (3 round leaves) + a few white clover heads and pale lilac / cream wildflowers
  const leafC = q('#94BC78'), leafD = q('#7FA866');
  const clover = (z, y, s) => { let c = ''; for (let k = 0; k < 3; k++) { const a = -Math.PI / 2 + k * 2 * Math.PI / 3; c += C(z + Math.cos(a) * s, y + Math.sin(a) * s, s, leafC); } return c + C(z, y, s * 0.45, leafD); };
  for (let i = 0; i < 26; i++) {
    const x = r() * W, y = 14 + r() * 236, s = 2.4 + y * 0.012;
    if (Math.abs(y - cy(x)) < 20) continue;
    o += wrap(z => clover(z, y, s) + clover(z + s * 3.2, y + s * 1.2, s * 0.85), x, s * 2, s * 6);
    if (r() < 0.5) o += wrap(z => C(z + s * 1.6, y - s * 2.6, s * 1.1, q('#F4F0E4')) + C(z + s * 1.3, y - s * 2.9, s * 0.45, '#FFFFFF', ' opacity="0.8"'), x, s * 3, s * 3);
  }
  for (let i = 0; i < 22; i++) {
    const x = r() * W, y = 16 + r() * 230, s = 1.8 + y * 0.01, col = r() < 0.5 ? q('#F6F1E2') : q('#D9CDE6');
    if (Math.abs(y - cy(x)) < 20) continue;
    o += wrap(z => { let fl = ''; for (let k = 0; k < 5; k++) { const a = k * 2 * Math.PI / 5; fl += C(z + Math.cos(a) * s, y + Math.sin(a) * s, s * 0.8, col); } return fl + C(z, y, s * 0.55, q('#E9D49A')); }, x, s * 2, s * 2);
  }
  // small stones (with a highlight) + pine cones
  for (let i = 0; i < 14; i++) {
    const x = r() * W, y = 18 + r() * 230, s = 4 + y * 0.03 + r() * 3;
    o += wrap(z => E(z + 1, y + s * 0.45, s * 1.3, s * 0.35, q('#7E9A66'), ' opacity="0.35"') + E(z, y, s * 1.2, s * 0.8, q(STONE), st(q(dk(STONE, 0.28)), 1.4)) + E(z - s * 0.35, y - s * 0.3, s * 0.45, s * 0.22, '#FFFFFF', ` opacity="${night ? 0.12 : 0.4}"`), x, s * 2, s * 2);
  }
  for (let i = 0; i < 9; i++) {
    const x = r() * W, y = 24 + r() * 220, s = 3.2 + y * 0.025, rot = -40 + r() * 80;
    if (Math.abs(y - cy(x)) < 18) continue;
    o += wrap(z => {
      let c = E(z + 1, y + s * 1.1, s * 1.6, s * 0.4, q('#7E9A66'), ' opacity="0.35"');
      let g = E(0, 0, s, s * 1.5, q('#9A6B45'), st(q('#6B4630'), 1.2));
      for (let k = -1; k <= 1; k++) g += S(`M${f(-s * 0.85)} ${f(k * s * 0.6 - s * 0.2)}L0 ${f(k * s * 0.6 + s * 0.15)}L${f(s * 0.85)} ${f(k * s * 0.6 - s * 0.2)}`, q('#6B4630'), 1);
      g += E(-s * 0.3, -s * 0.6, s * 0.25, s * 0.4, q('#C08E62'), ' opacity="0.7"');
      return c + `<g transform="translate(${f(z)} ${f(y)}) rotate(${f(rot)})">${g}</g>`;
    }, x, s * 2, s * 2);
  }
  return svg(W, 260, o, defs);
}

// =====================================================================================================
// single props: sun, moon, clouds, glow
// =====================================================================================================
function sun() {
  const d = rg('sh', [[0, '#FFF6D8', 0.95], [0.42, '#FFEDB0', 0.55], [0.7, '#FFE6A0', 0.16], [1, '#FFE6A0', 0]]) +
    rg('sc', [[0, '#FFFBEA'], [0.7, '#FFEFB4'], [1, '#FFE49A']], ' cx="0.4" cy="0.38" r="0.7"');
  let o = C(100, 100, 100, 'url(#sh)');
  let rays = ''; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; rays += poly([[100 + Math.cos(a - 0.09) * 54, 100 + Math.sin(a - 0.09) * 54], [100 + Math.cos(a) * 74, 100 + Math.sin(a) * 74], [100 + Math.cos(a + 0.09) * 54, 100 + Math.sin(a + 0.09) * 54]]); }
  o += P(rays, '#FFEAA6', ' opacity="0.85"');
  o += C(100, 100, 46, 'url(#sc)', st('#F7D98A', 4)) + E(84, 82, 14, 9, '#FFFFFF', ' opacity="0.7" transform="rotate(-35 84 82)"');
  return svg(200, 200, o, d);
}
// a big round full moon with a soft halo and gentle craters
function moon() {
  const d = rg('mh', [[0, '#FFF6DA', 0.5], [0.55, '#E8E6F4', 0.16], [1, '#E8E6F4', 0]]) +
    rg('mc', [[0, '#FFFBEC'], [0.75, '#F5EED6'], [1, '#E6DDBF']], ' cx="0.4" cy="0.36" r="0.75"');
  let o = C(80, 80, 80, 'url(#mh)');
  o += C(80, 80, 44, 'url(#mc)', st('#D9CFB0', 3.5));
  o += C(66, 92, 8, '#E9E0C4') + C(96, 66, 6, '#E9E0C4') + C(94, 100, 4.5, '#E9E0C4') + C(70, 64, 3.5, '#E9E0C4');
  o += P('M60 52A34 34 0 0 0 48 80', 'none', ' stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" opacity="0.75"');
  return svg(160, 160, o, d);
}
function cloud(v) {
  const blobs = v === 'a'
    ? [[86, 92, 46], [140, 70, 56], [204, 82, 46], [250, 100, 32], [52, 108, 26]]
    : [[70, 98, 34], [118, 80, 44], [176, 66, 50], [232, 88, 38], [272, 106, 22]];
  let d = ''; for (const [x, y, r] of blobs) d += `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
  let o = `<g transform="translate(0 3)" opacity="0.9">${P(d, '#D3DFEA')}${R(30, 100, 260, 32, '#D3DFEA', ' rx="16"')}</g>`;
  o += P(d, '#FFFFFF') + R(30, 100, 260, 32, '#FFFFFF', ' rx="16"');
  o += R(40, 116, 240, 14, '#E8EEF4', ' rx="7"');
  o += E(blobs[1][0] - 12, blobs[1][1] - 20, 22, 11, '#FFFFFF');
  return svg(320, 140, o);
}
function glow() {
  return svg(256, 256, C(128, 128, 128, 'url(#g)'), rg('g', [[0, '#FFE6A8', 0.9], [0.25, '#FFD98A', 0.55], [0.6, '#FFD98A', 0.18], [1, '#FFD98A', 0]]));
}

// =====================================================================================================
// particles (32 x 32) — camp versions; dust.svg is the character artist's (star sparkles)
// =====================================================================================================
const particles = {
  // a yellow-green firefly glow (matches Glim's light)
  firefly: () => svg(32, 32, C(16, 16, 16, 'url(#ff)') + C(16, 16, 4.6, '#F6FBC8') + C(15, 15, 2, '#FFFFFF'),
    rg('ff', [[0, '#F4FFB8', 0.95], [0.3, '#DCFF8C', 0.5], [1, '#DCFF8C', 0]])),
  // a tawny owl feather
  feather: () => svg(32, 32, `<g transform="rotate(-30 16 16)">${P('M16 3Q24 10 22 20Q20 27 16 30Q12 27 10 20Q8 10 16 3Z', '#C8AE8C', st('#8C6F52', 1.6))}${P('M16 3Q24 10 22 20Q20 27 16 30Z', '#B3967A')}${S('M11 13L15 12M10.5 18L15 17M11.5 23L15 22M17 12L21 13M17 17L21.5 18M17 22L20.5 23', '#8C6F52', 1.3)}${S('M16 6V31', '#7A5E44', 1.6)}</g>`),
  splash: () => svg(32, 32, P('M16 5Q19 11 24 8Q22 14 28 16Q22 18 24 24Q19 21 16 27Q13 21 8 24Q10 18 4 16Q10 14 8 8Q13 11 16 5Z', '#FFFFFF', st('#DADADA', 1.4)) +
    E(13, 12.5, 3.4, 2.2, '#FFFFFF', ' transform="rotate(-35 13 12.5)"') + C(16, 16, 5.5, '#F2F2F2') + C(4, 6, 2, '#FFFFFF', st('#DADADA', 1)) + C(28, 27, 1.8, '#FFFFFF', st('#DADADA', 1))),
  // sunset leaves: a golden birch leaf and a russet aspen leaf (muted, never the answer orange)
  leaf_a: () => svg(32, 32, `<g transform="rotate(-20 16 16)">${P('M16 3Q25 9 24.5 17Q24 25 16 29Q8 25 7.5 17Q7 9 16 3Z', '#DDB15C', st('#A47A2E', 1.8))}${P('M16 3Q25 9 24.5 17Q24 25 16 29Z', '#C99A45', ' opacity="0.6"')}${S('M16 6V31M16 13L11 10M16 13L21 10M16 19L10.5 16M16 19L21.5 16', '#A47A2E', 1.2)}</g>`),
  leaf_b: () => svg(32, 32, `<g transform="rotate(25 16 16)">${P('M16 4Q26 8 25 17Q23 25 16 27Q9 25 7 17Q6 8 16 4Z', '#C9825A', st('#8E5234', 1.8))}${P('M16 4Q26 8 25 17Q23 25 16 27Z', '#B56E48', ' opacity="0.6"')}${S('M16 7V31M16 14L11.5 11M16 14L20.5 11M16 20L11 17.5M16 20L21 17.5', '#8E5234', 1.2)}</g>`),
  // a cream alpine-flower petal with a pale lilac blush
  petal: () => svg(32, 32, `<g transform="rotate(-20 16 16)">${P('M16 29Q5 23 6 13Q7 5 12.5 3.5L16 8L19.5 3.5Q25 5 26 13Q27 23 16 29Z', '#FBF3E4', st('#D2C3DA', 1.8))}${P('M16 26Q9.5 21.5 10.5 14Q11.5 9 14 8L16 10.5Z', '#FFFFFF', ' opacity="0.9"')}${S('M16 12V24', '#DCCFE4', 1.3)}</g>`),
};

module.exports = { MOODS, SKY, SKY_LILAC, ROAD, GROUND_LINE, MID_BASE, MID_LAMPS, LIT };
if (require.main === module) {
  const out = (rel, s) => { fs.writeFileSync(path.join(A, rel), s); };
  for (const m of MOODS) { out(`env/far_${m}.svg`, far(m)); out(`env/mid_${m}.svg`, mid(m)); out(`env/ground_${m}.svg`, ground(m)); }
  out('env/sun.svg', sun()); out('env/moon.svg', moon()); out('env/cloud_a.svg', cloud('a')); out('env/cloud_b.svg', cloud('b')); out('env/glow.svg', glow());
  for (const [k, fn] of Object.entries(particles)) out(`particles/${k}.svg`, fn());
  console.log('wrote env + particles to', A);
}
