// Mika's Garden Rocket: back-garden environment + particle art generator (100 % original, procedurally laid-out flat SVG).
// Usage: node tools/art_env.js          Preview scenes + seam proof + RECIPE: node tools/env_scenes.js
// Writes game/assets/default/env/{far,mid}_{spring,summer,autumn,winter}.svg, env/{sun,moon,cloud_a,cloud_b}.svg and
// game/assets/default/particles/{mote,sparkle,star,leaf,petal,butterfly,snow,confetti_a,confetti_b,dot,firefly,dust,mist}.svg.
// (DESIGN §00 GARDEN DELTA, §3, §4.4)
//
// Look: a cosy rainy-day back garden through the year, like a page of a picture book.
//   far  = soft rolling hills far away: a hazy ridge, two rolling hills covered in a patchwork of little fields edged by
//          hedgerows, round trees along the hedgerows and crests, a few far cottages with chimneys (seasonal: fresh / lush /
//          stubble + ochre / snow-covered fields with dark hedgerows; lit cottage windows in winter).
//   mid  = the neighbours' gardens: a back band of big round garden trees, an apple tree, a weeping willow, a little
//          greenhouse, a neighbour's shed, a rose arch, fence lines and shrubs (spring blossom / summer green / autumn ochre +
//          amber / winter bare + evergreen + snow).
//   The near garden (hedge, picket fence, beds, pots, birdbath, lawn, puddles) + Mika's home corner are canvas code
//   (game/js/garden_art.js).
// Colour rule (DESIGN §3): calm, muted, greyer / yellower than every answer colour; aerial haze towards the season's sky.
// All 4 seasons share ONE layout (only palette + seasonal dressing change) so the 2.5 s mood crossfade never "jumps".
//
// Tiling: every edge line is a sum of sines with INTEGER periods over W (f(0) = f(W)); every object that crosses x = 0 / 1200 is
// drawn again at x ± 1200 (wrap()); field cells that cross the seam are drawn at x − 1200 as well, so both edges match pixel
// for pixel (docs/art/env_seams.png).
//
// Layer anchors (unchanged since the jungle build; env_scenes.js envLayout() has the screen maths):
//   far 0 0 1200 720 : transparent top; ridge trees ≈ 300…340, far ridge ≈ 340…380, hill A ≈ 400…440, hill B ≈ 460…500,
//                      near-far band solid from FAR_SOLID = 540 down. Row FAR_BASE = 640 sits on mid row MID_FAR = 150
//                      (hidden behind the mid gardens).
//   mid 0 0 1200 300 : transparent top; tree crowns ≈ 14…90, fences ≈ 150…200, solid from MID_SOLID = 126 down. Row
//                      MID_BASE = 300 sits ROWS.midDrop (40) px below layout.canopyY (the hedge hides it).
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const W = 1200;
const MOODS = ['spring', 'summer', 'autumn', 'winter'];
const FAR_SOLID = 540, FAR_BASE = 640, FAR_TOP = 300, MID_FAR = 150, MID_SOLID = 126, MID_BASE = 300, MID_DROP = 40;
const f = n => (Math.round(n * 10) / 10).toString();

// ---------------- helpers ----------------
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const wave = terms => x => terms.reduce((s, [a, k, p]) => s + a * Math.sin(2 * Math.PI * k * x / W + p), 0);   // k integer → periodic
const P = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const circ = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${extra}/>`;
const ell = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${extra}/>`;
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}"${extra}/>`;
const strokeP = (d, col, w, extra = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const OL = (col, w) => ` stroke="${col}" stroke-width="${f(w)}" stroke-linejoin="round" stroke-linecap="round"`;
const poly = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z';
const line = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L');
const rot = (x, y, a) => ` transform="rotate(${f(a)} ${f(x)} ${f(y)})"`;
const stops = s => s.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a !== 1 ? ` stop-opacity="${f(a)}"` : ''}/>`).join('');
const rg = (id, s, extra = '') => `<radialGradient id="${id}"${extra}>${stops(s)}</radialGradient>`;
function svg(w, h, body, defs = '', comment = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${comment ? `<!-- ${comment} -->` : ''}${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
}
function wrap(x, half, fn) { let o = fn(x); if (x + half > W) o += fn(x - W); if (x - half < 0) o += fn(x + W); return o; }
/** closed path of a periodic edge y(x) filled down to `bottom` */
function bandD(yf, bottom, step = 6) { const pts = [[-4, bottom], [-4, yf(0)]]; for (let x = 0; x <= W; x += step) pts.push([x, yf(x)]); pts.push([W + 4, yf(W)], [W + 4, bottom]); return poly(pts); }
const hex = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
const mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase();

// ---------------- palettes (DESIGN §00 + §3) ----------------
// sky per season: [[offset, colour]…] from y 0 to layout.canopyY (render's gradient). autumn + winter = DESIGN §00 exact ends
const SKY = {
  spring: [[0, '#A9D3EA'], [0.62, '#E4EADF'], [1, '#F8E6CC']],    // soft blue → peach
  summer: [[0, '#80C2E6'], [1, '#DCEFF3']],                       // clear warm blue
  autumn: [[0, '#C9C3C8'], [0.55, '#DFD0CA'], [1, '#EFD9C2']],     // soft grey → apricot (a drizzly afternoon)
  winter: [[0, '#AFC3D6'], [1, '#E4ECF2']],                       // pale grey-blue (DESIGN exact)
};
const skyTop = m => SKY[m][0][1], skyBot = m => SKY[m][SKY[m].length - 1][1];
// what distance fades into (≈ the lower sky); the grade is a season colour wash over everything
const HAZE = { spring: '#E9E8DC', summer: '#D6EAF0', autumn: '#E6DAD2', winter: '#E0E8F0' };
const GRADE = { spring: ['#FFE6D4', 0.05], summer: ['#FFFFFF', 0], autumn: ['#E8C8A8', 0.08], winter: ['#C9D5E4', 0.12] };
const HAZE_AMT = { far0: 0.62, far1: 0.46, far2: 0.34, mid0: 0.28, mid1: 0.13 };
function tone(base, layer, m) { const c = mix(base, HAZE[m], HAZE_AMT[layer]); const [g, t] = GRADE[m]; return t ? mix(c, g, t) : c; }
// fields per season (patchwork): calm, greyer than answer green / yellow
const FIELDS = {
  spring: ['#B6CA98', '#C9D6A8', '#A7BE8C', '#DCD9A8', '#C8B596', '#BFD0A0'],
  summer: ['#A6BE88', '#C4CE96', '#D8CC96', '#98B27E', '#B7C690', '#CFC08C'],
  autumn: ['#C8B47E', '#B9A47A', '#A9AC84', '#CFAE84', '#BFA680', '#B4B08A'],
  winter: ['#F2F5F8', '#E6ECF1', '#EDF1F5', '#DCE3E8', '#F6F8FA', '#E2E8EC'],
};
const HEDGEROW = { spring: '#7E9A6E', summer: '#71916A', autumn: '#8E8A5C', winter: '#7A8A80' };
const HILL = { spring: '#A9C08E', summer: '#9DB884', autumn: '#B8AA7E', winter: '#E8EDF2' };
const TREE = {   // garden trees per season: never answer green / orange / pink / yellow
  spring: { c: '#A9C08C', s: '#93AD7A', hi: '#C4D6A6', ol: '#6E8A5E', bl: '#F1D3D3', bls: '#E2BCBC', blh: '#FBEAE6', trunk: '#8C7262' },
  summer: { c: '#8FB07A', s: '#7B9C69', hi: '#AEC897', ol: '#5E7A50', bl: '#8FB07A', bls: '#7B9C69', blh: '#AEC897', trunk: '#80664F' },
  autumn: { c: '#C9A060', s: '#B8875A', hi: '#DDBE84', ol: '#86623E', bl: '#B6A468', bls: '#A08E5A', blh: '#CDBE88', trunk: '#80664F' },
  winter: { c: '#8FA196', s: '#7A8D82', hi: '#A8B8AE', ol: '#5E6E66', bl: null, bls: null, blh: null, trunk: '#8A7768' },
};
const SNOW = '#FBFCFE', SNOW_SH = '#D9E2EC';
const LIT = '#F6DCA0';   // warm lit window (winter)
const BASE = {
  cream: '#EDE3D0', stone: '#CFC6B6', slate: '#8F9AA6', roofBrown: '#A07E6A', thatch: '#BFA27E', roofGrey: '#9DA2A8', chimney: '#B0907C',
  glass: '#C8D8DC', glassSh: '#A9BFC6', frame: '#F4EFE6', fence: '#B8A68C', fenceSh: '#A08E76', fenceOl: '#7E6E5A', picket: '#EFE8DA',
  pale: '#DCE5E6', shedWall: '#B9C2B0', shedRoof: '#9C8474', arch: '#EFE8DA', rose: '#EFD6D2', roseSh: '#DDB9B4', apple: '#CF9484', ink: '#6E6A66',
};
function pal(layer, m) {
  const o = {}; for (const [k, v] of Object.entries(BASE)) o[k] = tone(v, layer, m);
  o.tree = {}; for (const [k, v] of Object.entries(TREE[m])) o.tree[k] = v && tone(v, layer, m);
  o.fields = FIELDS[m].map(c => tone(c, layer, m)); o.row = tone(HEDGEROW[m], layer, m); o.hill = tone(HILL[m], layer, m);
  o.snow = mix(SNOW, HAZE[m], HAZE_AMT[layer] * 0.3); o.snowSh = mix(SNOW_SH, HAZE[m], HAZE_AMT[layer] * 0.3); o.lit = mix(LIT, HAZE[m], HAZE_AMT[layer] * 0.4);
  return o;
}

// ---------------- shared drawing bits ----------------
/** a lumpy round crown (one-step shade + lit lumps + a soft upper-left highlight); k = lump set */
function crown(x, cy, r, T, R, o = {}) {
  const lumps = o.lumps || [[0, 0, 1], [-0.62, 0.28, 0.66], [0.62, 0.26, 0.66], [-0.32, -0.46, 0.64], [0.36, -0.42, 0.62], [0, 0.42, 0.62]];
  const c = o.c || T.c, s = o.s || T.s, hi = o.hi || T.hi;
  let out = '';
  if (o.ol) { let d = ''; for (const [dx, dy, k] of lumps) d += circ(x + dx * r, cy + dy * r, r * k * 0.84 + o.olw, o.ol); out += d; }
  for (const [dx, dy, k] of lumps) out += circ(x + dx * r, cy + dy * r, r * k * 0.84, s);
  for (const [dx, dy, k] of lumps) if (dy < 0.35) out += circ(x + dx * r - r * 0.06, cy + dy * r - r * 0.1, r * k * 0.7, c);
  out += ell(x - r * 0.34, cy - r * 0.46, r * 0.3, r * 0.15, hi, ' opacity="0.9"' + rot(x - r * 0.34, cy - r * 0.46, -25));
  if (o.dots) for (let i = 0; i < o.dots.n; i++) { const a = R() * Math.PI * 2, d = Math.sqrt(R()) * r * 0.78; out += circ(x + Math.cos(a) * d, cy + Math.sin(a) * d * 0.85, o.dots.r * (0.8 + R() * 0.4), o.dots.c[i % o.dots.c.length]); }
  if (o.snow) for (const [dx, dy, k] of lumps) if (dy < 0) out += ell(x + dx * r - r * 0.05, cy + dy * r - r * k * 0.62, r * k * 0.55, r * k * 0.22, o.snow);
  return out;
}
/** a bare tree: trunk + forked branches (winter) with little snow blobs on the ends */
function bareTree(x, base, h, col, R, snow, w = 1) {
  let d = `M${f(x)} ${f(base)}L${f(x)} ${f(base - h * 0.45)}`;
  const ends = [];
  const br = (x0, y0, a, len, depth) => {
    const x1 = x0 + Math.sin(a) * len, y1 = y0 - Math.cos(a) * len;
    d += `M${f(x0)} ${f(y0)}Q${f((x0 + x1) / 2 + Math.cos(a) * len * 0.08)} ${f((y0 + y1) / 2)} ${f(x1)} ${f(y1)}`;
    if (depth > 0) { br(x1, y1, a - 0.38 - R() * 0.2, len * 0.66, depth - 1); br(x1, y1, a + 0.34 + R() * 0.2, len * 0.62, depth - 1); } else ends.push([x1, y1]);
  };
  br(x, base - h * 0.45, -0.5, h * 0.34, 2); br(x, base - h * 0.45, 0.45, h * 0.36, 2); br(x, base - h * 0.42, 0.04, h * 0.42, 1);
  let o = strokeP(d, col, 2.6 * w);
  o += P(`M${f(x - 3.4 * w)} ${f(base + 1)}L${f(x - 2 * w)} ${f(base - h * 0.45)}L${f(x + 2 * w)} ${f(base - h * 0.45)}L${f(x + 3.4 * w)} ${f(base + 1)}Z`, col);
  if (snow) for (const [ex, ey] of ends) o += ell(ex, ey - 0.5, 3.6 * w, 1.8 * w, snow);
  return o;
}
function snowCap(x0, x1, y, C, th = 4) {
  const w = x1 - x0; let d = `M${f(x0 - 2)} ${f(y + 1)}Q${f(x0 - 2)} ${f(y - th)} ${f(x0 + 4)} ${f(y - th)}L${f(x1 - 4)} ${f(y - th)}Q${f(x1 + 2)} ${f(y - th)} ${f(x1 + 2)} ${f(y + 1)}`;
  const n = Math.max(1, Math.round(w / 18));
  for (let i = n; i >= 0; i--) { const x = x0 + (i / n) * w; d += `L${f(x)} ${f(y + 1 + (i % 2 ? th * 0.55 : 0))}`; }
  return P(d + 'Z', C.snow);
}
/** a snow cap along a gable (apex x, top y, half width hw, roof height rh) */
function snowGable(x, top, hw, rh, C) {
  return P(`M${f(x - hw - 2)} ${f(top + rh + 1)}L${f(x)} ${f(top - 2)}L${f(x + hw + 2)} ${f(top + rh + 1)}L${f(x + hw - 4)} ${f(top + rh + 2)}L${f(x)} ${f(top + 6)}L${f(x - hw + 4)} ${f(top + rh + 2)}Z`, C.snow);
}

// =====================================================================================================
// FAR (0 0 1200 720)
// =====================================================================================================
/** a patchwork hill: top edge topF, bands of fields separated by hedgerows, cells split by slanted seams */
function patchwork(topF, bottom, C, m, seed, bands, o = {}) {
  const R = rng(seed);
  const curves = [topF];
  let acc = 0;
  for (let k = 0; k < bands.length; k++) { acc += bands[k]; const wv = wave([[2.5 + R() * 2, 2 + ((R() * 4) | 0), R() * 6], [1.5, 7 + ((R() * 5) | 0), R() * 6]]), a0 = acc; curves.push(x => topF(x) + a0 + wv(x)); }
  curves.push(() => bottom);
  let s = P(bandD(topF, bottom, 6), C.hill);
  let rows = '', seams = '', furrow = '';
  for (let k = 0; k < curves.length - 1; k++) {
    const top = curves[k], bot = curves[k + 1], last = k === curves.length - 2;
    const xs = []; for (let x = R() * 60; x < W - 30; x += 90 + R() * 120) xs.push(x);
    const slant = (R() - 0.5) * 30;
    for (let i = 0; i < xs.length; i++) {
      const xa = xs[i], xb = i + 1 < xs.length ? xs[i + 1] : xs[0] + W, col = C.fields[(R() * C.fields.length) | 0], stripes = R() < 0.45, sd = (R() * 1e9) | 0;
      const cell = X => {
        const pts = [];
        for (let u = 0; u <= 1.0001; u += 1 / 8) { const x = xa + (xb - xa) * u; pts.push([x + X, top(x)]); }
        for (let u = 1; u >= -0.0001; u -= 1 / 8) { const x = xa + slant + (xb - xa) * u; pts.push([x + X, last ? bottom + 2 : bot(x)]); }
        let c = P(poly(pts), col);
        if (stripes && !last) {   // crop rows along the band
          const r2 = rng(sd); let d = '';
          for (let q = 1; q < 4; q++) { const t = q / 4; d += `M${f(xa + slant * t + X + 4)} ${f(top(xa) + (bot(xa) - top(xa)) * t)}`; for (let u = 0.125; u <= 1.0001; u += 0.125) { const x = xa + (xb - xa) * u; d += `L${f(x + slant * t + X - (u > 0.99 ? 4 : 0))} ${f(top(x) + (bot(x) - top(x)) * t)}`; } }
          c += strokeP(d, mix(col, r2() < 0.5 ? '#FFFFFF' : C.row, 0.18), 1.4, ' opacity="0.8"');
        }
        return c;
      };
      s += cell(0); if (xb > W - 2 || xb + slant > W - 2) s += cell(-W);
      // the seam between cells: a thin hedgerow
      if (!last || o.seamsToBottom) for (const X of [0, xa < 40 ? W : null, xa > W - 40 ? -W : null]) if (X != null) seams += `M${f(xa + X)} ${f(top(xa))}L${f(xa + slant + X)} ${f(last ? bottom : bot(xa))}`;
    }
    if (k > 0) { let d = `M-4 ${f(top(0))}`; for (let x = 0; x <= W; x += 8) d += `L${f(x)} ${f(top(x))}`; rows += d + `L${W + 4} ${f(top(W))}`; }
  }
  s += strokeP(seams, C.row, o.rowW || 2.2, ' opacity="0.85"') + strokeP(rows, C.row, o.rowW ? o.rowW + 0.6 : 2.8);
  // little hedgerow bushes along the rows
  if (o.bushes) { const Rb = rng(seed + 7); for (let k = 1; k < curves.length - 1; k++) for (let x = Rb() * 30; x < W; x += 16 + Rb() * 26) s += wrap(x, 6, X => circ(X, curves[k](x) - 1.5, 2.4 + Rb() * 1.6, C.row)); }
  return { s, curves };
}
function cottage(x, base, w, C, m, R, roofKind) {
  const win = m === 'winter', h = w * 0.55, rh = w * 0.48, wall = C.cream, roof = roofKind === 0 ? C.roofBrown : roofKind === 1 ? C.thatch : C.roofGrey;
  let s = rect(x - w / 2, base - h, w, h + 2, wall) + rect(x + w * 0.22, base - h, w * 0.28, h + 2, mix(wall, C.slate, 0.18), ' opacity="0.7"');
  s += rect(x + w * 0.18, base - h - rh * 0.9, w * 0.13, rh * 0.5, C.chimney);
  s += P(`M${f(x - w / 2 - 3)} ${f(base - h + 1)}L${f(x)} ${f(base - h - rh)}L${f(x + w / 2 + 3)} ${f(base - h + 1)}Z`, roof);
  s += P(`M${f(x)} ${f(base - h - rh)}L${f(x + w / 2 + 3)} ${f(base - h + 1)}L${f(x + 3)} ${f(base - h + 1)}Z`, mix(roof, C.slate, 0.22), ' opacity="0.6"');
  const wc = win ? C.lit : C.glass;
  s += rect(x - w * 0.32, base - h * 0.66, w * 0.16, h * 0.3, wc) + rect(x + w * 0.02, base - h * 0.66, w * 0.16, h * 0.3, wc);
  s += rect(x - w * 0.07, base - h * 0.42, w * 0.13, h * 0.42, mix(roof, C.slate, 0.3));
  if (win) s += snowGable(x, base - h - rh, w / 2 + 3, rh, C) + ell(x + w * 0.245, base - h - rh * 0.9, w * 0.09, 2, C.snow);
  return s;
}
function far(m) {
  const C0 = pal('far0', m), C1 = pal('far1', m), C2 = pal('far2', m), win = m === 'winter';
  let o = '';
  // 1. the far ridge (very hazy) with a fringe of tiny round trees
  const rA = wave([[16, 2, 0.6], [9, 5, 2.2], [4, 11, 0.9]]), yA = x => 362 + rA(x);
  o += P(bandD(yA, 720, 6), C0.hill);
  { const R = rng(3); for (let x = R() * 20; x < W; x += 14 + R() * 30) { const r = 5 + R() * 6, y = yA(x) + 2; o += wrap(x, r + 2, X => (win ? ell(X, y - r * 0.6, r * 0.7, r * 1.1, C0.tree.c) + ell(X, y - r * 1.2, r * 0.5, r * 0.35, C0.snow) : circ(X, y - r * 0.5, r, C0.tree.c))); } }
  // 2. hill A: a patchwork of fields edged by hedgerows, trees on the crest, two cottages
  const rB = wave([[22, 1, 2.0], [12, 3, 0.4], [6, 7, 1.3]]), yB = x => 420 + rB(x);
  const hb = patchwork(yB, 720, C1, m, 11, [22, 26, 34], { rowW: 1.8, bushes: false });
  o += hb.s;
  { const R = rng(19); for (let x = 30 + R() * 40; x < W; x += 60 + R() * 110) { const r = 8 + R() * 6, y = yB(x) + 3, sd = (R() * 1e9) | 0; o += wrap(x, r + 4, X => (win ? bareTree(X, y + 1, r * 2.6, C1.tree.trunk, rng(sd), C1.snow, 0.55) : circ(X, y - r * 0.9, r, C1.tree.s) + circ(X - r * 0.15, y - r * 1.05, r * 0.78, C1.tree.c) + rect(X - 1, y - r * 0.2, 2, r * 0.4, C1.tree.trunk))); } }
  for (const [x, w, k] of [[260, 30, 0], [905, 26, 1]]) o += wrap(x, w, X => cottage(X, yB(x) + 16, w, C1, m, rng(x), k));
  // 3. hill B (a step nearer): bigger fields, hedgerow bushes, round trees along the rows, two more cottages
  const rC = wave([[18, 2, 3.1], [10, 4, 1.0], [5, 9, 2.6]]), yC = x => 482 + rC(x);
  const hc = patchwork(yC, 720, C2, m, 23, [24, 30, 40], { rowW: 2.2, bushes: true });
  o += hc.s;
  { const R = rng(29);
    for (let x = R() * 50; x < W; x += 70 + R() * 120) {
      const k = 1 + ((R() * 2) | 0), y = hc.curves[k](x) + 1, r = 10 + R() * 7, sd = (R() * 1e9) | 0, bl = m === 'spring' && R() < 0.4, am = m === 'autumn' && R() < 0.5;
      o += wrap(x, r + 4, X => {
        if (win) return bareTree(X, y, r * 2.8, C2.tree.trunk, rng(sd), C2.snow, 0.6);
        const T = C2.tree, c = bl ? T.bl : am ? T.s : T.c, s = bl ? T.bls : am ? mix(T.s, T.ol, 0.3) : T.s;
        return rect(X - 1.4, y - r * 0.5, 2.8, r * 0.6, T.trunk) + circ(X, y - r * 1.1, r, s) + circ(X - r * 0.14, y - r * 1.26, r * 0.78, c) + ell(X - r * 0.38, y - r * 1.6, r * 0.28, r * 0.14, bl ? T.blh : T.hi, rot(X - r * 0.38, y - r * 1.6, -25));
      });
    }
    for (const [x, w, k] of [[560, 38, 2], [1110, 34, 0]]) o += wrap(x, w, X => cottage(X, yC(x) + 18, w, C2, m, rng(x), k));
  }
  // 4. the near-far band (solid from FAR_SOLID): a soft rolling field edge with a dark hedgerow and clumps of trees
  const rD = wave([[7, 3, 0.3], [4, 8, 1.7], [2, 17, 0.4]]), yD = x => 530 + rD(x);
  o += P(bandD(yD, 720, 6), mix(C2.fields[0], C2.hill, 0.5));
  o += strokeP(line(Array.from({ length: 151 }, (_, i) => [i * 8, yD(i * 8)])), C2.row, 3.4);
  { const R = rng(41); for (let x = R() * 30; x < W; x += 20 + R() * 34) { const r = 6 + R() * 8, y = yD(x); o += wrap(x, r + 2, X => circ(X, y - r * 0.35, r, win ? C2.tree.s : C2.row) + (win ? ell(X, y - r * 1.05, r * 0.7, r * 0.3, C2.snow) : circ(X - r * 0.2, y - r * 0.55, r * 0.6, mix(C2.row, '#FFFFFF', 0.12)))); } }
  o += rect(-4, FAR_SOLID + 20, W + 8, 720 - FAR_SOLID - 20, mix(C2.fields[0], C2.hill, 0.5));
  return svg(W, 720, o, '', `sky ${skyTop(m)} ${skyBot(m)}`);
}

// =====================================================================================================
// MID (0 0 1200 300): the neighbours' gardens
// =====================================================================================================
function fenceRun(x0, x1, top, bottom, C, m, kind) {
  // a run of garden fence: 'panel' (weathered wood boards + posts) or 'picket' (cream pickets on two rails)
  let s = '';
  const win = m === 'winter';
  if (kind === 'panel') {
    s += rect(x0, top, x1 - x0, bottom - top, C.fence);
    let d = ''; for (let x = x0 + 9; x < x1; x += 9) d += `M${f(x)} ${f(top + 2)}L${f(x)} ${f(bottom)}`;
    s += strokeP(d, C.fenceSh, 1.2, ' opacity="0.8"');
    for (let x = x0; x <= x1 + 0.1; x += 60) s += rect(x - 3.5, top - 5, 7, bottom - top + 5, C.fenceOl, ' rx="1.5"');
    s += rect(x0, top - 1, x1 - x0, 3, mix(C.fence, '#FFFFFF', 0.25));
    if (win) s += rect(x0 - 1, top - 4, x1 - x0 + 2, 4, C.snow, ' rx="2"');
  } else {
    s += rect(x0, top + 9, x1 - x0, 4, C.picket) + rect(x0, bottom - 12, x1 - x0, 4, C.picket);
    for (let x = x0 + 3; x < x1 - 2; x += 11) { s += P(`M${f(x)} ${f(bottom)}L${f(x)} ${f(top + 3)}L${f(x + 3)} ${f(top)}L${f(x + 6)} ${f(top + 3)}L${f(x + 6)} ${f(bottom)}Z`, C.picket); if (win) s += ell(x + 3, top + 1, 3.4, 1.6, C.snow); }
  }
  return s;
}
function greenhouse(x, base, w, C, m) {
  const h = w * 0.42, rh = w * 0.3, win = m === 'winter', fr = C.frame, gl = C.glass;
  let s = rect(x - w / 2, base - 10, w, 10, C.stone);
  s += rect(x - w / 2 + 2, base - 10 - h, w - 4, h, gl, ' opacity="0.95"');
  // plants inside (soft green blobs behind the glass)
  if (!win) for (let i = 0; i < 5; i++) s += circ(x - w * 0.38 + i * w * 0.19, base - 14 - (i % 2) * 6, 7 + (i % 3) * 2, mix(C.tree.c, gl, 0.45));
  s += P(`M${f(x - w / 2)} ${f(base - 10 - h)}L${f(x)} ${f(base - 10 - h - rh)}L${f(x + w / 2)} ${f(base - 10 - h)}Z`, mix(gl, '#FFFFFF', 0.2));
  // reflections
  s += P(`M${f(x - w * 0.34)} ${f(base - 12)}L${f(x - w * 0.18)} ${f(base - 8 - h)}L${f(x - w * 0.1)} ${f(base - 8 - h)}L${f(x - w * 0.26)} ${f(base - 12)}Z`, '#FFFFFF', ' opacity="0.45"');
  // the white frame: glazing bars, the ridge, a door
  let d = `M${f(x - w / 2 + 2)} ${f(base - 10)}L${f(x - w / 2 + 2)} ${f(base - 10 - h)}L${f(x)} ${f(base - 10 - h - rh)}L${f(x + w / 2 - 2)} ${f(base - 10 - h)}L${f(x + w / 2 - 2)} ${f(base - 10)}M${f(x - w / 2 + 2)} ${f(base - 10 - h)}L${f(x + w / 2 - 2)} ${f(base - 10 - h)}`;
  for (let i = 1; i < 6; i++) { const xx = x - w / 2 + 2 + i * (w - 4) / 6; d += `M${f(xx)} ${f(base - 10)}L${f(xx)} ${f(base - 10 - h)}`; const u = Math.abs(xx - x) / (w / 2); d += `M${f(xx)} ${f(base - 10 - h)}L${f(xx)} ${f(base - 10 - h - rh * (1 - u))}`; }
  d += `M${f(x - w / 2 + 2)} ${f(base - 10 - h * 0.5)}L${f(x + w / 2 - 2)} ${f(base - 10 - h * 0.5)}`;
  s += strokeP(d, fr, 2.2);
  if (win) s += snowGable(x, base - 10 - h - rh, w / 2, rh, C);
  return s;
}
function neighbourShed(x, base, w, C, m) {
  const h = w * 0.62, rh = w * 0.34, win = m === 'winter';
  let s = rect(x - w / 2, base - h, w, h, C.shedWall);
  let d = ''; for (let xx = x - w / 2 + 7; xx < x + w / 2; xx += 7) d += `M${f(xx)} ${f(base - h + 2)}L${f(xx)} ${f(base)}`;
  s += strokeP(d, mix(C.shedWall, C.ink, 0.18), 1, ' opacity="0.7"');
  s += rect(x + w * 0.1, base - h * 0.7, w * 0.26, h * 0.3, win ? C.lit : C.glass, ' rx="1.5"') + rect(x - w * 0.32, base - h * 0.78, w * 0.26, h * 0.78, mix(C.shedWall, C.ink, 0.25));
  s += P(`M${f(x - w / 2 - 5)} ${f(base - h + 1)}L${f(x)} ${f(base - h - rh)}L${f(x + w / 2 + 5)} ${f(base - h + 1)}Z`, C.shedRoof);
  if (win) s += snowGable(x, base - h - rh, w / 2 + 5, rh, C);
  return s;
}
function roseArch(x, base, w, h, C, m, R) {
  const win = m === 'winter', col = C.arch;
  let s = strokeP(`M${f(x - w / 2)} ${f(base)}L${f(x - w / 2)} ${f(base - h + w / 2)}A${f(w / 2)} ${f(w / 2)} 0 0 1 ${f(x + w / 2)} ${f(base - h + w / 2)}L${f(x + w / 2)} ${f(base)}`, col, 5);
  s += strokeP(`M${f(x - w / 2 + 7)} ${f(base)}L${f(x - w / 2 + 7)} ${f(base - h + w / 2)}A${f(w / 2 - 7)} ${f(w / 2 - 7)} 0 0 1 ${f(x + w / 2 - 7)} ${f(base - h + w / 2)}L${f(x + w / 2 - 7)} ${f(base)}`, col, 2.5, ' opacity="0.8"');
  // climbing leaves (+ pale roses in spring / summer)
  const pts = []; for (let i = 0; i < 22; i++) { const u = i / 21, a = Math.PI * (1 - u); const px = u < 0.3 ? x - w / 2 : u > 0.7 ? x + w / 2 : x + Math.cos(a) * w / 2; const py = u < 0.3 ? base - (u / 0.3) * (h - w / 2) : u > 0.7 ? base - ((1 - u) / 0.3) * (h - w / 2) : base - h + w / 2 - Math.sin(a) * w / 2; pts.push([px, py]); }
  for (const [px, py] of pts) { if (R() < 0.25) continue; s += win ? '' : circ(px + (R() - 0.5) * 6, py + (R() - 0.5) * 6, 4 + R() * 3, C.tree.s); }
  if (m === 'spring' || m === 'summer') for (const [px, py] of pts) if (R() < 0.35) s += circ(px + (R() - 0.5) * 8, py + (R() - 0.5) * 8, 2.8, C.rose);
  if (win) s += P(`M${f(x - w / 2 - 3)} ${f(base - h + w / 2)}A${f(w / 2 + 3)} ${f(w / 2 + 3)} 0 0 1 ${f(x + w / 2 + 3)} ${f(base - h + w / 2)}L${f(x + w / 2 - 2)} ${f(base - h + w / 2 + 2)}A${f(w / 2 - 2)} ${f(w / 2 - 4)} 0 0 0 ${f(x - w / 2 + 2)} ${f(base - h + w / 2 + 2)}Z`, C.snow);
  return s;
}
function willow(x, base, r, C, m, R) {
  const T = C.tree, win = m === 'winter', cy = base - r * 1.65;
  let s = P(`M${f(x - 6)} ${f(base)}Q${f(x - 4)} ${f(cy + r * 0.6)} ${f(x - 14)} ${f(cy + r * 0.1)}L${f(x + 12)} ${f(cy + r * 0.1)}Q${f(x + 4)} ${f(cy + r * 0.6)} ${f(x + 6)} ${f(base)}Z`, T.trunk);
  const col = win ? mix(T.trunk, '#C9B58E', 0.35) : m === 'autumn' ? mix(T.c, '#C8BC80', 0.5) : mix(T.c, '#C6CC96', 0.35);
  const sh = win ? T.trunk : m === 'autumn' ? T.s : T.s;
  if (!win) s += ell(x, cy, r, r * 0.62, sh) + ell(x - r * 0.08, cy - r * 0.1, r * 0.86, r * 0.5, col);
  // hanging strands
  let d = '', d2 = '';
  for (let i = 0; i < 30; i++) { const u = i / 29, a = Math.PI * (0.05 + 0.9 * u), sx = x - Math.cos(a) * r * 0.98, sy = cy - Math.sin(a) * r * 0.45 + r * 0.25, len = r * (0.75 + R() * 0.55) * (0.6 + 0.4 * Math.sin(a)); const end = sy + len, bend = (sx - x) * 0.12; const seg = `M${f(sx)} ${f(sy)}Q${f(sx + bend)} ${f(sy + len * 0.6)} ${f(sx + bend * 1.4)} ${f(end)}`; if (i % 2) d += seg; else d2 += seg; }
  s += strokeP(d2, win ? mix(T.trunk, '#C9B58E', 0.3) : sh, win ? 1.8 : 4.2) + strokeP(d, col, win ? 1.6 : 3.6);
  if (!win) s += ell(x - r * 0.35, cy - r * 0.3, r * 0.28, r * 0.11, T.hi, ' opacity="0.9"' + rot(x - r * 0.35, cy - r * 0.3, -15));
  return s;
}
function appleTree(x, base, r, C, m, R) {
  const T = C.tree, win = m === 'winter';
  if (win) return bareTree(x, base, r * 2.6, T.trunk, R, C.snow, 1.2);
  let s = P(`M${f(x - 7)} ${f(base)}Q${f(x - 5)} ${f(base - r)} ${f(x - 12)} ${f(base - r * 1.4)}L${f(x + 10)} ${f(base - r * 1.4)}Q${f(x + 4)} ${f(base - r)} ${f(x + 7)} ${f(base)}Z`, T.trunk);
  const dots = m === 'spring' ? { n: 26, r: 3.2, c: [C.rose, mix(C.rose, '#FFFFFF', 0.4)] } : m === 'summer' ? { n: 9, r: 4, c: [C.apple, mix(C.apple, T.c, 0.3)] } : { n: 7, r: 4, c: [C.apple, mix(C.apple, T.s, 0.3)] };
  s += crown(x, base - r * 1.75, r, T, R, { dots });
  return s;
}
function mid(m) {
  const B = MID_BASE, C0 = pal('mid0', m), C1 = pal('mid1', m), win = m === 'winter';
  let o = '';
  // 1. back band: big round garden trees (hazier) — a continuous crown line, evergreens in winter
  const hb = wave([[10, 2, 1.1], [6, 5, 0.2], [3, 11, 2.0]]);
  o += P(bandD(x => 92 + hb(x) * 0.5, B, 8), m === 'autumn' ? mix(C0.tree.s, '#8E8E62', 0.55) : mix(C0.tree.s, C0.tree.ol, 0.2));
  { const R = rng(5); const T = C0.tree;
    for (let x = R() * 20; x < W; x += 46 + R() * 44) {
      const r = 30 + R() * 18, cy = 78 + hb(x) + R() * 14, sd = (R() * 1e9) | 0, bl = m === 'spring' && R() < 0.3, am = m === 'autumn' ? R() : 1;
      o += wrap(x, r * 1.7, X => {
        const Rr = rng(sd);
        if (win) return crown(X, cy, r, T, Rr, { snow: C0.snow });
        if (bl) return crown(X, cy, r, T, Rr, { c: T.bl, s: T.bls, hi: T.blh });
        if (am < 0.45) return crown(X, cy, r, T, Rr, { c: mix(T.c, '#A9A878', 0.45), s: mix(T.s, '#8E8E62', 0.45) });
        return crown(X, cy, r, T, Rr);
      });
    }
  }
  // 2. neighbours' fence lines (panel / picket) along the back of their lawns
  const hf = wave([[3, 3, 0.4], [2, 7, 1.9]]);
  o += P(bandD(x => 168 + hf(x), B, 8), tone(m === 'winter' ? '#E6ECF0' : m === 'autumn' ? '#B9B482' : '#A9BC8A', 'mid1', m));
  { const runs = [[0, 250, 'panel'], [250, 420, 'picket'], [420, 760, 'panel'], [760, 900, 'picket'], [900, 1200, 'panel']];
    for (const [a, b, k] of runs) o += fenceRun(a, b, 146 + (k === 'picket' ? 6 : 0), 190, C1, m, k); }
  // 3. the gardens in front of the fences
  { const R = rng(9);
    o += wrap(150, 90, X => appleTree(X, 200, 44, C1, m, rng(77)));
    o += wrap(352, 50, X => neighbourShed(X, 196, 74, C1, m));
    o += wrap(520, 120, X => willow(X, 204, 66, C1, m, rng(91)));
    o += wrap(745, 80, X => greenhouse(X, 200, 132, C1, m));
    o += wrap(935, 44, X => roseArch(X, 198, 52, 86, C1, m, rng(103)));
    o += wrap(1100, 70, X => (win ? bareTree(X, 200, 100, C1.tree.trunk, rng(111), C1.snow, 1.1) : rect(X - 5, 150, 10, 50, C1.tree.trunk) + crown(X, 124, 40, C1.tree, rng(111), m === 'autumn' ? { c: C1.tree.s, s: mix(C1.tree.s, C1.tree.ol, 0.35) } : {})));
    // shrubs along the fences
    for (let x = R() * 30; x < W; x += 40 + R() * 50) {
      const r = 12 + R() * 9, y = 200 - r * 0.3, sd = (R() * 1e9) | 0;
      if ([[150, 40], [352, 42], [745, 70], [935, 36]].some(([c, h]) => Math.abs(x - c) < h)) continue;
      o += wrap(x, r * 1.6, X => crown(X, y, r, C1.tree, rng(sd), win ? { c: C1.tree.c, s: C1.tree.s, snow: C1.snow } : m === 'spring' && sd % 3 === 0 ? { c: C1.tree.bl, s: C1.tree.bls, hi: C1.tree.blh } : {}));
    }
  }
  // 4. deeper base (hidden behind the near hedge, keeps the bottom opaque)
  o += rect(-4, 206, W + 8, B - 206, tone(m === 'winter' ? '#E6ECF0' : m === 'autumn' ? '#B9B482' : '#A9BC8A', 'mid1', m));
  return svg(W, B, o, '', `sky ${skyTop(m)} ${skyBot(m)}`);
}

// =====================================================================================================
// SKY: sun, moon, clouds
// =====================================================================================================
function sun() {
  const d = rg('h', [[0, '#FFF6DC', 0.9], [0.45, '#FFF2CF', 0.4], [1, '#FFF2CF', 0]]);
  let rays = '';
  for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, r0 = 56, r1 = k % 2 ? 70 : 76, w = 0.12; rays += `M${f(100 + Math.cos(a - w) * r0)} ${f(100 + Math.sin(a - w) * r0)}Q${f(100 + Math.cos(a) * (r1 + 4))} ${f(100 + Math.sin(a) * (r1 + 4))} ${f(100 + Math.cos(a + w) * r0)} ${f(100 + Math.sin(a + w) * r0)}Z`; }
  return svg(200, 200, circ(100, 100, 98, 'url(#h)') + P(rays, '#FFF0C4', ' opacity="0.9"') + circ(100, 100, 48, '#FFF1C6', OL('#F2D9A0', 4)) + circ(100, 100, 40, '#FFF7DE') +
    ell(86, 84, 13, 8, '#FFFFFF', ' opacity="0.85"' + rot(86, 84, -35)), d, 'sun: centre (100,100), soft rounded rays, no face');
}
function moon() {
  const d = rg('mg', [[0, '#E9F0FF', 0.55], [0.5, '#C9D8F2', 0.18], [1, '#C9D8F2', 0]]) +
    `<mask id="cr" maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="200"><rect width="200" height="200" fill="#000"/><circle cx="100" cy="100" r="46" fill="#FFF"/></mask>`;
  let b = circ(100, 100, 98, 'url(#mg)');
  b += '<g mask="url(#cr)">' + circ(100, 100, 46, '#F4EDD2') + circ(124, 90, 44, '#E2DDC8', ' opacity="0.55"') + circ(92, 106, 40, '#FBF6E4') +
    circ(80, 88, 7, '#EAE2C4') + circ(104, 124, 5.5, '#EAE2C4') + circ(70, 116, 3.6, '#EAE2C4') + circ(114, 78, 4, '#E6DEC2') + '</g>';
  b += circ(100, 100, 46, 'none', OL('#DCD2B2', 2.5));
  b += ell(84, 80, 10, 6, '#FFFFFF', ' opacity="0.75"' + rot(84, 80, -35));
  return svg(200, 200, b, d, 'moon: centre (100,100), disc r 46, cool halo, no face (kept for an optional winter-dusk moon)');
}
function cloud(type) {
  // near-white art (render tints it per season with a 'source-atop' overlay). a = a fluffy fair-weather cloud; b = a soft
  // rain cloud: flatter, with a cool grey belly and a few faint rain wisps underneath
  const blobs = type === 'a' ? [[66, 92, 34], [112, 70, 46], [166, 60, 44], [212, 80, 36], [250, 98, 26], [38, 106, 22]] : [[58, 90, 28], [98, 72, 36], [148, 62, 42], [198, 74, 36], [240, 90, 26], [30, 100, 18]];
  const shC = type === 'a' ? '#E4E9F1' : '#CDD4DE', litC = type === 'a' ? '#FFFFFF' : '#F3F5F8';
  let sh = '', lit = '', hi = '';
  for (const [x, y, r] of blobs) { sh += circ(x, y, r, shC); lit += circ(x - r * 0.1, y - r * 0.16, r * 0.84, litC); if (r > 30) hi += ell(x - r * 0.34, y - r * 0.44, r * 0.3, r * 0.14, '#FFFFFF', rot(x - r * 0.34, y - r * 0.44, -26)); }
  const base = type === 'a' ? P('M22 104Q20 126 46 126L258 126Q282 126 280 106L276 96L24 96Z', shC) + P('M26 102Q26 118 48 118L254 118Q276 118 274 104L270 96L28 96Z', litC)
    : P('M16 98Q14 118 40 118L262 118Q286 118 284 100L280 88L20 88Z', shC) + P('M22 96Q22 108 44 108L256 108Q278 108 276 98L272 88L26 88Z', mix(litC, shC, 0.35));
  let wisps = '';
  if (type === 'b') { let d = ''; for (let i = 0; i < 9; i++) { const x = 52 + i * 24 + (i % 2) * 6; d += `M${x} ${118 + (i % 3) * 2}L${x - 4} ${130 + (i % 2) * 5}`; } wisps = strokeP(d, '#C6CFDA', 2.2, ' opacity="0.55"'); }
  return svg(300, 140, wisps + sh + base + lit + hi, '', `cloud_${type}: centre (150,70)${type === 'b' ? ', soft rain cloud' : ''}`);
}

// =====================================================================================================
// PARTICLES (0 0 32 32; mist 0 0 64 32)
// =====================================================================================================
function particles() {
  const out = {};
  out.mist = svg(64, 32, ell(32, 17, 31, 12, 'url(#m)') + ell(22, 15, 16, 8, 'url(#m)') + ell(44, 18, 16, 8, 'url(#m)'),
    rg('m', [[0, '#FFFFFF', 0.7], [0.6, '#FFFFFF', 0.3], [1, '#FFFFFF', 0]]));
  out.mote = svg(32, 32, circ(16, 16, 15, 'url(#m)') + circ(16, 16, 3, '#FFFBEE', ' opacity="0.9"'), rg('m', [[0, '#FFF7E2', 0.8], [0.4, '#FFF1D4', 0.3], [1, '#FFF1D4', 0]]));
  out.sparkle = svg(32, 32, circ(16, 16, 15, 'url(#k)') + P('M16 1Q17.7 14.3 31 16Q17.7 17.7 16 31Q14.3 17.7 1 16Q14.3 14.3 16 1Z', '#FFF6DA') + P('M16 7.5Q16.9 15.1 24.5 16Q16.9 16.9 16 24.5Q15.1 16.9 7.5 16Q15.1 15.1 16 7.5Z', '#FFFFFF'),
    rg('k', [[0, '#FFF8E0', 0.6], [1, '#FFF8E0', 0]]));
  out.star = svg(32, 32, circ(16, 16, 15, 'url(#t)') + P('M16 3Q17.2 14.8 29 16Q17.2 17.2 16 29Q14.8 17.2 3 16Q14.8 14.8 16 3Z', '#FFF4D2') + circ(16, 16, 3.2, '#FFFFFF'),
    rg('t', [[0, '#FFF6DA', 0.5], [1, '#FFF6DA', 0]]));
  // petal: an apple-blossom petal, muted blossom #F1D3D3 with a notched tip and a cream base (calmer than answer pink)
  out.petal = svg(32, 32, `<g transform="rotate(-25 16 16)">` + P('M16 29Q6.5 23.5 7 13Q8 4.5 13.5 4L16 7.5L18.5 4Q24 4.5 25 13Q25.5 23.5 16 29Z', '#F4DCD8', OL('#CFAFAA', 1.4)) +
    P('M16 29Q22.5 23 24 15Q23 24 16 29Z', '#E8C6C2') + P('M16 29Q13.5 24.5 14 20Q16 21.5 18 20Q18.5 24.5 16 29Z', '#F6ECDC', ' opacity="0.9"') + ell(12, 11.5, 2, 3.4, '#FFFFFF', ' opacity="0.8"') + `</g>`);
  // leaf: a garden (apple / beech) leaf, oval with a pointed tip and a stalk, muted amber / ochre — never answer orange / yellow
  out.leaf = svg(32, 32, `<g transform="rotate(-30 16 16)">` +
    P('M16 2.5Q25.5 8.5 24.5 17.5Q23.5 25 16 27.5Q8.5 25 7.5 17.5Q6.5 8.5 16 2.5Z', '#D0A262', OL('#8E6A42', 1.5)) +
    P('M16 2.5Q25.5 8.5 24.5 17.5Q23.5 25 16 27.5Z', '#BC8A58', ' opacity="0.7"') +
    strokeP('M16 31L16 5M16 11L11.5 8.5M16 11L20.5 8.5M16 16.5L10.5 13.5M16 16.5L21.5 13.5M16 22L11 19.5M16 22L21 19.5', '#8E6A42', 1.1) + ell(12, 12, 1.8, 3.2, '#EED6A8', ' opacity="0.8"') + `</g>`);
  // butterfly: pale aqua with cream spots (low chroma, never answer blue)
  out.butterfly = svg(32, 32, P('M15.5 15Q8 3.5 3.5 7.5Q1 13 7 16Q2 21 6.5 25Q11 27 15.5 18Z', '#BFDCDA', OL('#7FA3A2', 1.4)) +
    P('M16.5 15Q24 3.5 28.5 7.5Q31 13 25 16Q30 21 25.5 25Q21 27 16.5 18Z', '#B2D3D2', OL('#7FA3A2', 1.4)) +
    circ(7.5, 10.5, 2, '#F6F0DE') + circ(24.5, 10.5, 2, '#F6F0DE') + circ(8, 21.5, 1.4, '#F6F0DE') + circ(24, 21.5, 1.4, '#F6F0DE') +
    rect(15, 10, 2, 13, '#6E5A4C', ' rx="1"') + strokeP('M15.6 10.5Q14 7 12.5 6M16.4 10.5Q18 7 19.5 6', '#6E5A4C', 1));
  // snow: a soft six-armed snowflake, cream-white #F7FBFF with a pale blue glow #CFE3F5 (DESIGN §0)
  {
    let arms = '', tips = '';
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3 - Math.PI / 2, c = Math.cos(a), s = Math.sin(a), px = (r, o) => [16 + c * r - s * o, 16 + s * r + c * o];
      const [x1, y1] = px(11.5, 0), [b1, b2] = [px(7, 0), px(10, 3.2)], [b3] = [px(10, -3.2)];
      arms += `M16 16L${f(x1)} ${f(y1)}M${f(b1[0])} ${f(b1[1])}L${f(b2[0])} ${f(b2[1])}M${f(b1[0])} ${f(b1[1])}L${f(b3[0])} ${f(b3[1])}`;
      const t = px(12, 0); tips += circ(t[0], t[1], 1.5, '#F7FBFF');
    }
    out.snow = svg(32, 32, circ(16, 16, 15.5, 'url(#s)') + strokeP(arms, '#B9CFE3', 3.6) + strokeP(arms, '#F7FBFF', 2) + tips + circ(16, 16, 2.6, '#FFFFFF'),
      rg('s', [[0, '#CFE3F5', 0.75], [0.45, '#CFE3F5', 0.3], [1, '#CFE3F5', 0]]));
  }
  // firefly: kept for the trail / stone sparkles (a warm glowing dot)
  out.firefly = svg(32, 32, circ(16, 16, 15.5, 'url(#f)') + circ(16, 16, 4.2, '#FFF3CF') + circ(16, 16, 2.4, '#FFFFF4'),
    rg('f', [[0, '#FFEBB8', 0.85], [0.3, '#FBE3AE', 0.45], [0.7, '#F6DCA8', 0.12], [1, '#F6DCA8', 0]]));
  out.dot = svg(32, 32, circ(16, 16, 13, '#FFFFFF') + P('M3 16a13 13 0 1 0 26 0a13 13 0 1 0 -26 0ZM3.6 14.8a11.2 11.2 0 1 0 22.4 0a11.2 11.2 0 1 0 -22.4 0Z', '#DADADA', ' fill-rule="evenodd"') + ell(11.5, 11, 4.2, 2.8, '#FFFFFF', ' transform="rotate(-35 11.5 11)"'));
  out.confetti_a = svg(32, 32, `<g transform="rotate(18 16 16)"><rect x="8" y="11" width="16" height="10" rx="2.5" fill="#FFFFFF"/><rect x="8" y="16.5" width="16" height="4.5" rx="2" fill="#D8D8D8"/></g>`);
  out.confetti_b = svg(32, 32, strokeP('M5 21Q9 11 13 19T21 17T27 11', '#DADADA', 4.6) + strokeP('M5 20.3Q9 10.3 13 18.3T21 16.3T27 10.3', '#FFFFFF', 2.6));
  out.dust = svg(32, 32, circ(13, 18, 10, 'url(#d)') + circ(20, 14, 10, 'url(#d)') + circ(19, 21, 9, 'url(#d)'), rg('d', [[0, '#F7F1EA', 0.9], [0.6, '#ECE2D6', 0.45], [1, '#ECE2D6', 0]]));
  return out;
}

// =====================================================================================================
function main() {
  const env = path.join(A, 'env'), par = path.join(A, 'particles');
  fs.mkdirSync(env, { recursive: true }); fs.mkdirSync(par, { recursive: true });
  const wr = (dir, n, s) => fs.writeFileSync(path.join(dir, n + '.svg'), s);
  const ps = particles();
  for (const m of MOODS) { wr(env, 'far_' + m, far(m)); wr(env, 'mid_' + m, mid(m)); }
  wr(env, 'sun', sun()); wr(env, 'moon', moon()); wr(env, 'cloud_a', cloud('a')); wr(env, 'cloud_b', cloud('b'));
  for (const k of Object.keys(ps)) wr(par, k, ps[k]);
  // sanity: no <text>, no scripts, no fonts, no external refs, ≤ 1 blur, width/height = viewBox
  for (const dir of [env, par]) for (const fn of fs.readdirSync(dir)) {
    const s = fs.readFileSync(path.join(dir, fn), 'utf8');
    if (/<text|<script|font|href=|url\((?!#)|feGaussianBlur[\s\S]*feGaussianBlur|NaN|undefined|Infinity/.test(s)) throw new Error('SVG rule broken in ' + fn);
    const mm = s.match(/width="(\d+)" height="(\d+)" viewBox="0 0 (\d+) (\d+)"/);
    if (!mm || mm[1] !== mm[3] || mm[2] !== mm[4]) throw new Error('size != viewBox in ' + fn);
  }
  let kb = 0; for (const fn of fs.readdirSync(env)) kb += fs.statSync(path.join(env, fn)).size;
  console.log('wrote env (' + fs.readdirSync(env).length + ' files, ' + Math.round(kb / 1024) + ' KB): ' + fs.readdirSync(env).join(' ') + '\nparticles: ' + Object.keys(ps).join(', '));
}
module.exports = { MOODS, SKY, HAZE, GRADE, FAR_SOLID, FAR_BASE, FAR_TOP, MID_FAR, MID_SOLID, MID_BASE, MID_DROP };
if (require.main === module) main();
