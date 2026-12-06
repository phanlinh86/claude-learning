// Nana's Hay Wagon Puzzle: sunny little FARM environment + particle art generator (100 % original, hand-laid flat SVG).
// Writes game/assets/default/env/{far,mid,ground,tree}_{sunny,breezy,rain,rainbow}.svg,
// env/{sun,cloud_a,cloud_b,cloud_rain,rainbow,windmill_wheel}.svg and game/assets/default/particles/{sparkle,mote,leaf_a,
// leaf_b,fluff,hay,rain,splash,droplet,star,confetti_a,confetti_b,dot,dust,petal}.svg; deletes old particles/{sand,egg}.svg.
//                                                                                           (DESIGN §0.1, §0.4, §0.5, §3)
// Usage: node tools/art_env.js        Preview scenes + seam proof + recipe: node tools/env_scenes.js
//
// Tiling: every layer is 1200 wide. Periodic things use periods that divide 1200, and every prop that crosses x = 0 / 1200
// is drawn twice (x and x ∓ 1200), so both edges match pixel for pixel (see docs/art/env_seams.png).
// Colour rule: calm, light, slightly desaturated farm; no saturated answer hue (red/blue/yellow/green/orange/purple/pink)
// anywhere in the scenery — the bright puzzle pieces must pop in front of it. The barn is muted red-brown #B5645A.
//
// Layer anchors (env_scenes.js envLayout() has the screen maths):
//   far    0 0 1200 720 : transparent sky; HORIZON = 560 (render: → L.horizonY) = the foot of the far hills. Above it: two
//                         bands of rolling hills with a PATCHWORK of fields (sage / mint / pale wheat, hedgerow seams), far
//                         round trees; on the front hill the farmstead (mid-tile, so a mirrored neighbour tile never shows a
//                         second one beside it): silo (x 448), barn (x 540, white X door, hay-loft window that glows in the
//                         rain) and the wind-pump TOWER (x 636) whose head is at WINDMILL (636, 446):
//                         the render draws env/windmill_wheel.svg spinning there (RECIPE.WINDMILL). 560…720 = near meadow.
//   mid    0 0 1200 300 : transparent above; the meadow behind the fence starts at y 236 (MEADOW.near → LAWN), props stand on
//                         PY = 272: a wooden rail fence #D9B98C all along, the hen house (x 520), hay bales (round + square),
//                         a water trough (x 770), muted pastel sunflower clumps, round shrubs. MID_BASE = 298 → L.shoreY.
//   ground 0 0 1200 260 : transparent above GROUND_LINE = 40 (= L.shoreY); meadow grass LAWN[m] (#A9CF86) with faint mowing
//                         stripes, clover and tiny daisies; the DIRT FARM TRACK #D8C29A from TRACK_TOP ≈ 196 to the tile
//                         bottom (two soft wheel ruts, pebbles; rain/rainbow: puddles). The hay wagons roll on it
//                         (world layout.groundY lands at tile y ≈ 220…250 on every device). Render fills below the tile with
//                         LAWN_BOTTOM[m] (= the track colour; RECIPE.SAND_BOTTOM keeps that table under its old name).
//   tree   0 0 260 420  : a round apple tree with tiny pale fruit, base anchor PALM = (130, 416); the render rotates it about
//                         the base by wind and mirrors it with flip.
//   windmill_wheel 0 0 200 200 : the wind-pump wheel (16 blades, rims, hub), centre anchor (100, 100), wheel radius 94.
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
// the fence, = top of the mid tile's meadow)
const MEADOW = {
  sunny: { deep: '#B6D69A', mid: '#AFD292', near: '#AAD08B' },
  breezy: { deep: '#B8D69E', mid: '#B1D296', near: '#ABCF8E' },
  rain: { deep: '#9EB494', mid: '#99B18D', near: '#95AE88' },
  rainbow: { deep: '#BAD89C', mid: '#B2D494', near: '#ACD08C' },
};
const LAWN = { sunny: '#A9CF86', breezy: '#AACF89', rain: '#92AE80', rainbow: '#ABD188' };
const LAWN_SHADE = { sunny: '#8DB86C', breezy: '#8FB870', rain: '#7A9869', rainbow: '#8EBA6E' };
const GRASS_LOW = { sunny: '#A2CA7E', breezy: '#A3CA81', rain: '#8BA779', rainbow: '#A4CC80' };   // meadow just above the track
const TRACK = { sunny: '#D8C29A', breezy: '#DAC59E', rain: '#BBAA8A', rainbow: '#DAC49C' };        // dirt farm track
const TRACK_D = { sunny: '#C6AC80', breezy: '#C8AF84', rain: '#A69373', rainbow: '#C8AE82' };      // ruts / edge
const LAWN_BOTTOM = { sunny: '#D3BC92', breezy: '#D5BF96', rain: '#B6A584', rainbow: '#D5BE94' };  // = track bottom (render fill)
const TINT = { sunny: ['#FFFFFF', 0], breezy: ['#F4FAFC', 0.05], rain: ['#8E9AAE', 0.24], rainbow: ['#FFF4E6', 0.06] };
const HAZE = { sunny: '#D3ECF4', breezy: '#DDEEF2', rain: '#C3CCD6', rainbow: '#EEEDE6' };
const RIM = { sunny: '#FFFFFF', breezy: '#FFFFFF', rain: '#E6ECF2', rainbow: '#FFF6EA' };
const tone = (m, c, haze = 0) => mix(mix(c, TINT[m][0], TINT[m][1]), HAZE[m], haze);
const dk = (c, t = 0.3) => mix(c, '#3C3842', t), lt = (c, t = 0.3) => mix(c, '#FFFFFF', t);
const BARN = '#B5645A', FENCE = '#D9B98C', HAY = '#E6D08E', HAY_D = '#CDB16C', HAY_O = '#A88E55';
const LEAF = { c: '#8DBE84', s: '#73A46E', l: '#B0D6A2' };   // muted sage leaf green (NOT answer green #4CC26B)
const SUNF = { p: '#F0DFA2', pd: '#D2BD78', c: '#9C7A5A', cd: '#7A5C42' };   // muted pastel sunflower (NOT answer yellow)
const GLOW = '#FFE6AE';
const WINDMILL = { x: 636, y: 446, size: 112 };   // far-tile px: wheel centre + drawn sprite box (wheel radius ≈ 0.47 × size)

// =====================================================================================================
// FAR (0 0 1200 720): patchwork hills, hedgerows, far trees, silo, barn, wind-pump tower, near meadow
// =====================================================================================================
function farTree(m, x, y, r, col, seedN) {
  const q = rng(seedN), dkc = dk(col, 0.12);
  const parts = [[x, y - r * 0.9, r * 0.62], [x - r * 0.42, y - r * 0.55, r * 0.5], [x + r * 0.42, y - r * 0.5, r * 0.52], [x + (q() - 0.5) * r * 0.3, y - r * 1.25, r * 0.42]];
  return R(x - r * 0.08, y - r * 0.4, r * 0.16, r * 0.5, dk(col, 0.35)) + P(blob(parts), col) +
    P(blob([[x + r * 0.2, y - r * 0.42, r * 0.42], [x + r * 0.45, y - r * 0.55, r * 0.35]]), dkc, ' opacity="0.55"') +
    C(x - r * 0.25, y - r * 1.15, r * 0.2, lt(col, 0.3), ' opacity="0.6"');
}
/** patchwork fields clipped to a hill: slanted columns (period 1200/n) split once at the hill line + rowY; tileable */
function patchwork(m, id, hl, n, rowY, cols, haze, seedN) {
  const cw = W / n, q = rng(seedN);
  const pal = cols.map(c => tone(m, c, haze));
  let s = '', seams = '', rows = '';
  const split = x => hl.yAt(x) + rowY;
  for (let i = -1; i <= n; i++) {
    const k = ((i % n) + n) % n;
    const xa = i * cw, xb = xa + cw, sk = 26;       // the column leans: top edge shifted by sk
    const top = Math.min(hl.yAt(xa), hl.yAt(xb)) - 30;
    const c1 = pal[(k * 3) % pal.length], c2 = pal[(k * 3 + 2) % pal.length];
    s += P(poly([[xa + sk, top], [xb + sk, top], [xb + sk * 0.3, split(xb)], [xa + sk * 0.3, split(xa)]]), c1);
    s += P(poly([[xa + sk * 0.3, split(xa)], [xb + sk * 0.3, split(xb)], [xb - sk, 720], [xa - sk, 720]]), c2);
    seams += T`M${xa + sk} ${top}L${xa + sk * 0.3} ${split(xa)}L${xa - sk} 720`;
    // crop rows in the pale wheat fields
    if (k % 3 === 1) for (let j = 1; j < 5; j++) { const t = j / 5; rows += T`M${xa + sk + cw * t} ${top}L${xa + sk * 0.3 + cw * t} ${split(xa + cw * t)}`; }
  }
  for (let x = 0; x <= W; x += 20) seams += (x ? 'L' : 'M') + f(x) + ' ' + f(split(x));
  void q;
  return g(s + S(rows, dk(pal[1], 0.08), 1.6, ' opacity="0.35"') + S(seams, tone(m, '#93BA86', haze), 3.2, ' opacity="0.8"'), ` clip-path="url(#${id})"`);
}
function silo(m, x, by) {
  const c = tone(m, '#D3D6D2', 0.06), cd = dk(c, 0.16), ol = tone(m, '#8F948F', 0.04);
  const w = 46, h = 112, x0 = x - w / 2, ty = by - h;
  let s = R(x0, ty, w, h, c, OL(ol, 2.6));
  s += R(x0 + w * 0.62, ty + 2, w * 0.36, h - 3, cd, ' opacity="0.45"');
  let bands = ''; for (let y = ty + 18; y < by - 6; y += 18) bands += T`M${x0 + 1} ${y}L${x0 + w - 1} ${y}`;
  s += S(bands, ol, 1.4, ' opacity="0.45"');
  s += P(T`M${x0 - 3} ${ty + 2}Q${x0 - 2} ${ty - 30} ${x} ${ty - 32}Q${x0 + w + 2} ${ty - 30} ${x0 + w + 3} ${ty + 2}Z`, tone(m, '#C2C8C6', 0.05), OL(ol, 2.6));
  s += P(T`M${x0 + 6} ${ty - 4}Q${x0 + 8} ${ty - 22} ${x - 4} ${ty - 27}`, 'none', OL('#FFFFFF', 3) + ' opacity="0.55"');
  s += C(x, ty - 33, 3.5, tone(m, '#A9AFAC', 0.05), OL(ol, 1.6));
  s += S(T`M${x0 + 8} ${ty + 10}L${x0 + 8} ${by - 8}`, '#FFFFFF', 2.4, ' opacity="0.45"');
  return s;
}
function barn(m, x, by) {
  const rain = m === 'rain';
  const wall = tone(m, BARN, 0.04), wallD = dk(wall, 0.16), ol = tone(m, '#7E4640', 0.03), wl = lt(wall, 0.16);
  const roof = tone(m, '#8E7A70', 0.06), roofD = dk(roof, 0.2), roofL = lt(roof, 0.2);
  const trim = tone(m, '#F6F0E4', 0.03), trimD = tone(m, '#CFC4B2', 0.03);
  const w = 132, h = 64, x0 = x - w / 2, x1 = x + w / 2, ty = by - h;
  let s = '';
  if (rain) s += C(x, ty - 22, 40, 'url(#glow)');
  // gambrel (hip) roof outline: eave → knee → ridge
  const roofPts = [[x0 - 10, ty + 4], [x0 + 2, ty - 30], [x, ty - 52], [x1 - 2, ty - 30], [x1 + 10, ty + 4]];
  // gable wall (barn red-brown) under the roof
  s += P(poly([[x0, by], [x0, ty], [x0 + 10, ty - 28], [x, ty - 46], [x1 - 10, ty - 28], [x1, ty], [x1, by]]), wall, OL(ol, 3));
  // vertical boards
  let bd = ''; for (let xx = x0 + 11; xx < x1; xx += 11) bd += T`M${xx} ${by - 2}L${xx} ${ty - 22 + Math.abs(xx - x) * 0.3}`;
  s += S(bd, wallD, 1.3, ' opacity="0.45"');
  s += R(x1 - 22, ty + 2, 20, h - 3, wallD, ' opacity="0.4"');
  s += P(T`M${x0 + 4} ${ty + 2}L${x0 + 12} ${ty - 22}L${x0 + 18} ${ty - 20}L${x0 + 10} ${ty + 4}Z`, wl, ' opacity="0.5"');
  // roof edge band (dark grey-brown shingles) along the gambrel line
  s += S(T`M${roofPts[0][0]} ${roofPts[0][1]}L${roofPts[1][0]} ${roofPts[1][1]}L${roofPts[2][0]} ${roofPts[2][1]}L${roofPts[3][0]} ${roofPts[3][1]}L${roofPts[4][0]} ${roofPts[4][1]}`, roofD, 13);
  s += S(T`M${roofPts[0][0]} ${roofPts[0][1]}L${roofPts[1][0]} ${roofPts[1][1]}L${roofPts[2][0]} ${roofPts[2][1]}L${roofPts[3][0]} ${roofPts[3][1]}L${roofPts[4][0]} ${roofPts[4][1]}`, roof, 8.5);
  s += S(T`M${roofPts[0][0] + 1} ${roofPts[0][1] - 3}L${roofPts[1][0] + 1} ${roofPts[1][1] - 3}L${roofPts[2][0]} ${roofPts[2][1] - 3}`, roofL, 2, ' opacity="0.7"');
  // hay-loft window (glows in the rain) with white trim + a little hay peeking out
  const lw = 26, lh = 20, ly = ty - 30;
  s += R(x - lw / 2, ly, lw, lh, rain ? GLOW : tone(m, '#7E5A4A', 0.05), OL(trim, 3));
  if (!rain) s += P(T`M${x - 11} ${ly + lh}Q${x - 6} ${ly + 8} ${x} ${ly + 12}Q${x + 5} ${ly + 6} ${x + 11} ${ly + lh}Z`, tone(m, HAY, 0.05));
  else s += S(T`M${x} ${ly}L${x} ${ly + lh}M${x - lw / 2} ${ly + lh / 2}L${x + lw / 2} ${ly + lh / 2}`, trimD, 1.8);
  // the big doors with a white X
  const dw = 54, dh = 44, dx = x - dw / 2, dy = by - dh;
  s += R(dx - 3, dy - 3, dw + 6, dh + 3, trim, OL(trimD, 1.6));
  s += R(dx, dy, dw, dh, tone(m, '#A5594F', 0.04));
  s += S(T`M${dx} ${dy}L${dx + dw / 2} ${by}L${dx + dw} ${dy}M${dx} ${by}L${dx + dw / 2} ${dy}L${dx + dw} ${by}M${x} ${dy}L${x} ${by}`, trim, 3.6);
  s += S(T`M${dx} ${dy}L${dx + dw} ${dy}L${dx + dw} ${by}L${dx} ${by}Z`, trimD, 1.4, ' opacity="0.7"');
  // side windows with white trim
  for (const wx of [x0 + 14, x1 - 30]) { s += R(wx, ty + 14, 16, 14, rain ? GLOW : tone(m, '#E6EEF0', 0.05), OL(trim, 2.6)); s += S(T`M${wx + 8} ${ty + 14}L${wx + 8} ${ty + 28}`, trimD, 1.4); }
  // a tiny weather vane on the ridge
  s += S(T`M${x} ${ty - 56}L${x} ${ty - 70}M${x - 8} ${ty - 66}L${x + 8} ${ty - 66}`, tone(m, '#8A8078', 0.05), 2);
  s += P(T`M${x - 2} ${ty - 72}L${x + 9} ${ty - 75}L${x + 6} ${ty - 70}Z`, tone(m, '#8A8078', 0.05));
  return s;
}
/** the wind-pump tower: lattice legs + braces, a little platform and the head with the tail vane; the WHEEL is a sprite */
function windTower(m, x, hy, by) {
  const c = tone(m, '#C9BCA6', 0.06), ol = tone(m, '#8C7C66', 0.05), cl = lt(c, 0.3);
  const top = hy + 12, wb = 30, wt = 6;
  const xl = y => x - wt - (wb - wt) * (y - top) / (by - top), xr = y => x + wt + (wb - wt) * (y - top) / (by - top);
  let s = E(x, by + 1, 36, 4, '#5E6E58', ' opacity="0.18"');
  // braces (X between levels) behind the legs
  let br = ''; const lv = [top + 8, top + 34, top + 64, top + 98, by];
  for (let i = 0; i < lv.length - 1; i++) { const a = lv[i], b = lv[i + 1]; br += T`M${xl(a)} ${a}L${xr(b)} ${b}M${xr(a)} ${a}L${xl(b)} ${b}M${xl(b)} ${b}L${xr(b)} ${b}`; }
  s += S(br, ol, 3) + S(br, c, 1.4);
  // legs
  s += S(T`M${xl(top)} ${top}L${xl(by)} ${by}M${xr(top)} ${top}L${xr(by)} ${by}`, ol, 6) + S(T`M${xl(top)} ${top}L${xl(by)} ${by}M${xr(top)} ${top}L${xr(by)} ${by}`, c, 3.4);
  s += S(T`M${xl(top) + 0.8} ${top + 4}L${xl(by) + 1.5} ${by - 4}`, cl, 1.2, ' opacity="0.8"');
  // little platform
  s += R(x - 15, top + 4, 30, 6, c, OL(ol, 2) + ' rx="2"');
  // head: tail boom + vane (to the right, behind the wheel), gearbox
  s += S(T`M${x} ${hy}L${x + 66} ${hy - 2}`, ol, 6) + S(T`M${x} ${hy}L${x + 66} ${hy - 2}`, c, 3);
  s += P(T`M${x + 56} ${hy - 22}L${x + 92} ${hy - 26}Q${x + 98} ${hy - 2} ${x + 92} ${hy + 20}L${x + 56} ${hy + 16}Z`, tone(m, '#E9E1D0', 0.05), OL(ol, 2.6));
  s += S(T`M${x + 62} ${hy - 12}L${x + 90} ${hy - 14}M${x + 62} ${hy + 6}L${x + 90} ${hy + 8}`, ol, 1.2, ' opacity="0.5"');
  s += R(x - 9, hy - 7, 22, 14, tone(m, '#B8AA94', 0.05), OL(ol, 2.2) + ' rx="4"');
  // pump rod down to a tiny water tank at the foot
  s += S(T`M${x} ${top + 8}L${x} ${by - 14}`, ol, 1.6, ' opacity="0.7"');
  s += R(x + 14, by - 18, 30, 18, tone(m, '#B9C6C9', 0.06), OL(tone(m, '#7F8E93', 0.05), 2) + ' rx="3"');
  return s;
}
function far(m) {
  const rain = m === 'rain';
  const M = MEADOW[m];
  const back = hill(446, [[22, 1, 0.6], [12, 3, 2.1], [6, 5, 0.3]], 720);
  const midH = hill(506, [[16, 2, 1.4], [9, 3, 4.0], [5, 6, 1.1]], 720);
  const front = hill(550, [[8, 2, 3.1], [4, 4, 0.2]], 720);
  const cBack = tone(m, '#C9E0BC', 0.42), cMid = tone(m, '#BAD8A6', 0.2), cFront = M.deep;
  let s = '';
  // back hills + patchwork (hazy)
  s += P(back.d, cBack);
  s += patchwork(m, 'cb', back, 6, 26, ['#CFE3B8', '#E7DFB2', '#C2DCAE', '#D9E7C2', '#E3D9A8', '#C8DEB4'], 0.42, 5);
  const q = rng(11);
  let ft = '';
  for (let x = 40; x < W; x += 120 + q() * 60) { const r = 11 + q() * 6; ft += both(xx => farTree(m, xx, back.yAt(xx) + 4, r, tone(m, '#AFCFA6', 0.36), (x | 0) + 3), x, r); }
  s += ft;
  // middle hills + patchwork (clearer)
  s += P(midH.d, cMid);
  s += patchwork(m, 'cm', midH, 8, 22, ['#BFDBA8', '#E6DCA6', '#B2D49C', '#D2E5B8', '#DDD39C', '#BAD7A2', '#C9E0B2', '#E2D8A4'], 0.18, 6);
  for (const [x, r, sd] of [[380, 26, 3], [422, 19, 4], [760, 22, 1], [960, 28, 5], [1010, 20, 6], [1160, 24, 7]]) s += both(xx => farTree(m, xx, midH.yAt(xx) + 12, r, tone(m, '#9FC796', 0.14), sd), x, r);
  // front hill (meadow) and the farmstead
  s += P(front.d, cFront);
  s += silo(m, 448, front.yAt(448) + 16);
  s += barn(m, 540, front.yAt(540) + 20);
  s += windTower(m, WINDMILL.x, WINDMILL.y, front.yAt(WINDMILL.x) + 22);
  for (const [x, r, sd] of [[190, 30, 9], [236, 22, 10], [740, 26, 8], [900, 34, 11], [1100, 28, 12]]) s += both(xx => farTree(m, xx, front.yAt(xx) + 20, r, tone(m, '#95C08A', 0.06), sd), x, r);
  // near meadow gradient down to the tile bottom
  s += R(0, 600, W, 120, 'url(#mg)');
  let st = ''; for (let x = 0; x < W; x += 100) st += T`M${x} 720L${x + 40} 600L${x + 80} 600L${x + 40} 720Z`;
  s += P(st, lt(M.mid, 0.12), ' opacity="0.35"');
  const defs = lg('mg', [[0, M.deep, 0], [0.25, M.deep], [1, M.mid]], V) +
    `<clipPath id="cb"><path d="${back.d}"/></clipPath><clipPath id="cm"><path d="${midH.d}"/></clipPath>` +
    (rain ? rg('glow', [[0, '#FFE2A2', 0.75], [0.5, '#FFE2A2', 0.25], [1, '#FFE2A2', 0]]) : '');
  return svg(W, FAR_BOTTOM, s, defs, `sky ${SKY[m][0][1]} ${SKY[m][SKY[m].length - 1][1]}`);
}

// =====================================================================================================
// MID (0 0 1200 300): wooden rail fence, hen house, hay bales, water trough, sunflowers, shrubs
// =====================================================================================================
function fence(m) {
  const c = tone(m, FENCE), cd = dk(c, 0.3), cs = dk(c, 0.12), cl = lt(c, 0.3);
  const top = PY - 60;
  let s = '';
  // two split rails (slightly bowed per 100-px bay; period 100 divides 1200)
  let r1 = '', r2 = '';
  for (let x = 0; x < W; x += 100) { r1 += T`M${x} ${top + 14}Q${x + 50} ${top + 17} ${x + 100} ${top + 14}L${x + 100} ${top + 24}Q${x + 50} ${top + 27} ${x} ${top + 24}Z`; r2 += T`M${x} ${top + 36}Q${x + 50} ${top + 39} ${x + 100} ${top + 36}L${x + 100} ${top + 46}Q${x + 50} ${top + 49} ${x} ${top + 46}Z`; }
  s += P(r1 + r2, c, OL(cd, 2.2));
  let hl = ''; for (let x = 0; x < W; x += 100) hl += T`M${x + 6} ${top + 16.5}Q${x + 50} ${top + 19} ${x + 94} ${top + 16.5}M${x + 6} ${top + 38.5}Q${x + 50} ${top + 41} ${x + 94} ${top + 38.5}`;
  s += S(hl, cl, 1.8, ' opacity="0.8"');
  // posts every 100 px (rounded tops) with a shade side and a knot
  let pk = '', sh = '', kn = '';
  for (let x = 50; x < W; x += 100) {
    pk += T`M${x - 8} ${PY}L${x - 8} ${top + 2}Q${x} ${top - 8} ${x + 8} ${top + 2}L${x + 8} ${PY}Z`;
    sh += T`M${x + 2} ${PY}L${x + 2} ${top}Q${x + 6} ${top - 1} ${x + 8} ${top + 2}L${x + 8} ${PY}Z`;
    kn += T`M${x - 3} ${top + 30}a2.4 3 0 1 0 0.1 0Z`;
  }
  s += P(pk, c, OL(cd, 2.2)) + P(sh, cs, ' opacity="0.55"') + P(kn, cd, ' opacity="0.5"');
  return s;
}
function shrub(m, x, w, h, seedN) {
  const q = rng(seedN), col = tone(m, '#98C28C'), cd = tone(m, '#7CA874'), ol = dk(cd, 0.2), cl = lt(col, 0.25);
  const parts = []; const n = Math.max(3, Math.round(w / 26));
  for (let i = 0; i < n; i++) { const t = i / (n - 1), xx = x - w / 2 + t * w, r = h * (0.38 + q() * 0.12); parts.push([xx, PY - r * 0.9 - q() * h * 0.2, r]); }
  parts.push([x, PY - h * 0.5, w * 0.36]);
  let s = blobOL(parts, col, ol, 2.6);
  s += P(blob(parts.map(([a, b, r]) => [a + r * 0.25, b + r * 0.3, r * 0.6])), cd, ' opacity="0.55"');
  s += P(blob(parts.slice(0, -1).map(([a, b, r]) => [a - r * 0.25, b - r * 0.3, r * 0.3])), cl, ' opacity="0.7"');
  return s;
}
function sunflower(m, x, h, sz, seedN) {
  const q = rng(seedN), stem = tone(m, '#8DB47E'), stemD = dk(stem, 0.25);
  const pc = tone(m, SUNF.p), pd = tone(m, SUNF.pd), cc = tone(m, SUNF.c), cd = tone(m, SUNF.cd);
  const lean = (q() - 0.5) * 12, hx = x + lean, hy = PY - h;
  let s = S(T`M${x} ${PY}Q${x + lean * 0.2} ${PY - h * 0.5} ${hx} ${hy}`, stemD, 5.4) + S(T`M${x} ${PY}Q${x + lean * 0.2} ${PY - h * 0.5} ${hx} ${hy}`, stem, 3.2);
  for (const [t, d] of [[0.3, -1], [0.55, 1]]) { const ly = PY - h * t, lx = x + lean * t * 0.4; s += P(T`M${lx} ${ly}Q${lx + d * 22} ${ly - 18} ${lx + d * 28} ${ly - 4}Q${lx + d * 14} ${ly + 6} ${lx} ${ly}Z`, stem, OL(stemD, 1.8)); }
  // petals (12) around a seed centre, the head tilted a little to face the sun
  // two rings of pointed petals (back ring a shade darker), a seed centre
  const ring = (n, off, r0, r1, w, col) => { let pt = ''; for (let i = 0; i < n; i++) { const a = off + i * 2 * Math.PI / n + (q() - 0.5) * 0.08; const ax = Math.cos(a), ay = Math.sin(a);
    pt += T`M${hx + ax * r0 - ay * w} ${hy + ay * r0 + ax * w}Q${hx + ax * (r0 + r1) / 2 - ay * w * 1.4} ${hy + ay * (r0 + r1) / 2 + ax * w * 1.4} ${hx + ax * r1} ${hy + ay * r1}Q${hx + ax * (r0 + r1) / 2 + ay * w * 1.4} ${hy + ay * (r0 + r1) / 2 - ax * w * 1.4} ${hx + ax * r0 + ay * w} ${hy + ay * r0 - ax * w}Z`; }
    return P(pt, col, OL(pd, 1.5)); };
  s += ring(11, 0.28, sz * 0.4, sz * 1.25, sz * 0.2, mix(pc, pd, 0.45)) + ring(11, 0, sz * 0.4, sz * 1.18, sz * 0.22, pc);
  s += C(hx, hy, sz * 0.5, cc, OL(cd, 1.8)) + C(hx - sz * 0.16, hy - sz * 0.16, sz * 0.18, lt(cc, 0.3), ' opacity="0.8"');
  let dots = ''; for (let i = 0; i < 6; i++) { const a = i * 1.05; dots += C(hx + Math.cos(a) * sz * 0.3, hy + Math.sin(a) * sz * 0.3, 1.3, cd); }
  return s + dots;
}
function hayRound(m, x, r) {   // round bale seen from the side: a spiral face
  const c = tone(m, HAY), cd = tone(m, HAY_D), ol = tone(m, HAY_O), y = PY - r;
  let s = E(x + 6, PY + 1, r * 1.1, 4.5, '#5E6E58', ' opacity="0.2"');
  s += R(x, y - r, r * 0.9, 2 * r, cd, OL(ol, 2.4));                        // the bale's round body going back
  s += C(x + r * 0.9, y, r, cd, OL(ol, 2.4));
  s += C(x, y, r, c, OL(ol, 2.6));
  s += S(T`M${x} ${y}m0 ${-r * 0.2}a${r * 0.2} ${r * 0.2} 0 1 1 ${-r * 0.2} ${r * 0.24}a${r * 0.45} ${r * 0.45} 0 1 1 ${r * 0.62} ${r * 0.3}a${r * 0.7} ${r * 0.7} 0 1 1 ${-r * 1.1} ${-r * 0.7}`, ol, 1.6, ' opacity="0.55"');
  s += S(T`M${x + r * 0.35} ${y - r + 1}L${x + r * 1.2} ${y - r + 1}M${x + r * 0.4} ${y - r * 0.3}L${x + r * 1.4} ${y - r * 0.32}`, lt(c, 0.3), 1.6, ' opacity="0.7"');
  s += P(T`M${x - r * 0.55} ${y - r * 0.55}Q${x - r * 0.2} ${y - r * 0.9} ${x + r * 0.2} ${y - r * 0.82}`, 'none', OL(lt(c, 0.5), 2.2) + ' opacity="0.8"');
  // a few straws sticking out
  s += S(T`M${x - r * 0.95} ${y + r * 0.2}l-7 -3M${x - r * 0.85} ${y + r * 0.5}l-6 2M${x + r * 0.3} ${y - r}l2 -7`, ol, 1.3, ' opacity="0.8"');
  return s;
}
function hayBlock(m, x, w, h) {   // a square bale
  const c = tone(m, HAY), cd = tone(m, HAY_D), ol = tone(m, HAY_O), y = PY - h;
  let s = E(x, PY + 1, w * 0.6, 4, '#5E6E58', ' opacity="0.2"');
  s += P(T`M${x - w / 2} ${y}L${x - w / 2 + 10} ${y - 9}L${x + w / 2 + 10} ${y - 9}L${x + w / 2 + 10} ${PY - 9}L${x + w / 2} ${PY}Z`, cd, OL(ol, 2.2));
  s += R(x - w / 2, y, w, h, c, OL(ol, 2.4) + ' rx="3"');
  s += S(T`M${x - w / 2 + w * 0.3} ${y}L${x - w / 2 + w * 0.3} ${PY}M${x + w / 2 - w * 0.3} ${y}L${x + w / 2 - w * 0.3} ${PY}`, tone(m, '#B9A77E'), 2.2);
  let st = ''; for (let i = 0; i < 7; i++) { const yy = y + 5 + i * (h - 10) / 6; st += T`M${x - w / 2 + 4} ${yy}l${8 + (i % 3) * 3} 0M${x + 4} ${yy + 2}l${10 - (i % 2) * 4} 0`; }
  s += S(st, ol, 1.1, ' opacity="0.45"');
  return s;
}
function henHouse(m, x) {
  const wall = tone(m, '#E8DCC2'), wallD = dk(wall, 0.12), ol = tone(m, '#9E8A6C');
  const roof = tone(m, BARN, 0.08), roofD = dk(roof, 0.2);
  const w = 96, h = 56, x0 = x - w / 2, x1 = x + w / 2, by = PY - 22, ty = by - h;
  let s = E(x, PY + 1, w * 0.62, 5, '#5E6E58', ' opacity="0.2"');
  // legs
  s += R(x0 + 6, by - 4, 8, 26, wallD, OL(ol, 1.8)) + R(x1 - 14, by - 4, 8, 26, wallD, OL(ol, 1.8));
  // house + boards
  s += R(x0, ty, w, h, wall, OL(ol, 2.8));
  let bd = ''; for (let yy = ty + 12; yy < by; yy += 12) bd += T`M${x0 + 2} ${yy}L${x1 - 2} ${yy}`;
  s += S(bd, wallD, 1.3, ' opacity="0.6"') + R(x1 - 18, ty + 2, 16, h - 3, wallD, ' opacity="0.4"');
  // roof
  s += P(T`M${x0 - 12} ${ty + 6}L${x} ${ty - 34}L${x1 + 12} ${ty + 6}Z`, roof, OL(roofD, 2.8));
  s += S(T`M${x0 - 4} ${ty - 2}L${x - 4} ${ty - 28}`, lt(roof, 0.25), 2.2, ' opacity="0.6"');
  // round door (dark) + a little window
  s += P(T`M${x - 14} ${by}L${x - 14} ${ty + 26}Q${x - 14} ${ty + 12} ${x} ${ty + 12}Q${x + 14} ${ty + 12} ${x + 14} ${ty + 26}L${x + 14} ${by}Z`, tone(m, '#6E5A4A'), OL(ol, 2.2));
  s += R(x1 - 32, ty + 14, 16, 14, m === 'rain' ? GLOW : tone(m, '#DDEBEE'), OL(ol, 2));
  // ramp with slats
  s += P(T`M${x - 12} ${by}L${x + 12} ${by}L${x + 44} ${PY}L${x + 22} ${PY}Z`, tone(m, '#CDB28A'), OL(ol, 2));
  s += S(T`M${x + 6} ${by + 5}L${x + 20} ${by + 5}M${x + 14} ${by + 12}L${x + 28} ${by + 12}M${x + 22} ${by + 18}L${x + 36} ${by + 18}`, ol, 1.4, ' opacity="0.7"');
  // a straw tuft at the door
  s += P(T`M${x - 10} ${by}Q${x - 4} ${by - 8} ${x + 2} ${by}Q${x + 6} ${by - 6} ${x + 10} ${by}Z`, tone(m, HAY));
  return s;
}
function trough(m, x) {
  const c = tone(m, '#BCC7CB'), cd = dk(c, 0.18), ol = tone(m, '#7F8E93');
  const water = tone(m, m === 'rain' ? '#AFC1CC' : '#CFE7F1');
  const w = 92, h = 26, y = PY - 8 - h;
  let s = E(x, PY + 1, w * 0.6, 4, '#5E6E58', ' opacity="0.2"');
  s += R(x - w / 2 + 8, PY - 10, 6, 10, cd) + R(x + w / 2 - 14, PY - 10, 6, 10, cd);
  s += P(T`M${x - w / 2} ${y}L${x + w / 2} ${y}L${x + w / 2 - 8} ${y + h}Q${x} ${y + h + 6} ${x - w / 2 + 8} ${y + h}Z`, c, OL(ol, 2.4));
  s += E(x, y, w / 2, 6, water, OL(ol, 2.2)) + E(x - 14, y - 1, 14, 2, '#FFFFFF', ' opacity="0.7"');
  s += S(T`M${x - w / 2 + 10} ${y + 10}L${x + w / 2 - 12} ${y + 10}`, lt(c, 0.4), 1.6, ' opacity="0.8"');
  return s;
}
function tuft(m, x, y, sc = 1, col) {
  col = col || tone(m, '#86B474');
  return P(T`M${x - 9 * sc} ${y}Q${x - 8 * sc} ${y - 9 * sc} ${x - 12 * sc} ${y - 15 * sc}Q${x - 3 * sc} ${y - 9 * sc} ${x - 1 * sc} ${y - 3 * sc}Q${x} ${y - 13 * sc} ${x + 2 * sc} ${y - 19 * sc}Q${x + 5 * sc} ${y - 10 * sc} ${x + 4 * sc} ${y - 3 * sc}Q${x + 8 * sc} ${y - 10 * sc} ${x + 13 * sc} ${y - 13 * sc}Q${x + 9 * sc} ${y - 5 * sc} ${x + 9 * sc} ${y}Z`, col);
}
function mid(m) {
  const M = MEADOW[m], L = LAWN[m];
  let s = '';
  s += R(0, WL, W, 300 - WL, 'url(#lw)');
  s += fence(m);
  s += both(x => shrub(m, x, 140, 62, 3), 50, 75) + both(x => shrub(m, x, 100, 50, 4), 660, 55) + both(x => shrub(m, x, 120, 56, 5), 1080, 65);
  // sunflower clumps (muted pastel)
  let sf = '';
  [[150, 150, 17], [178, 122, 15], [204, 140, 16], [412, 132, 16], [438, 110, 14], [866, 146, 17], [894, 120, 15], [1150, 136, 16], [1176, 114, 14]]
    .forEach(([x, h, sz], i) => { sf += both(xx => sunflower(m, xx, h, sz, 40 + i), x, 30); });
  s += sf;
  s += henHouse(m, 540);
  s += hayRound(m, 286, 30) + hayBlock(m, 344, 58, 34);
  s += trough(m, 760);
  s += hayRound(m, 990, 26) + hayBlock(m, 1034, 50, 30);
  let tf = ''; for (let x = 20; x < W; x += 60) tf += both(xx => tuft(m, xx, PY + 3, 0.9), x + ((x * 7) % 23), 14);
  s += tf;
  const defs = lg('lw', [[0, M.near], [0.55, M.near], [1, L]], V);
  return svg(W, 300, s, defs);
}

// =====================================================================================================
// GROUND (0 0 1200 260): meadow, clover, daisies; the dirt farm track along the bottom; rain/rainbow puddles
// =====================================================================================================
const TRACK_TOP = 196;
function puddle(m, x, y, rx, ry, mud) {
  const sky = m === 'rain' ? '#B8C6D2' : '#CFE7F2', ed = mud ? TRACK_D[m] : dk(LAWN_SHADE[m], 0.1);
  return E(x, y + 2, rx + 4, ry + 3, ed, ' opacity="0.55"') + E(x, y, rx, ry, tone(m, sky), OL(tone(m, mud ? '#B3A58C' : '#A6B9C4'), 1.6)) +
    E(x - rx * 0.3, y - ry * 0.25, rx * 0.4, ry * 0.22, '#FFFFFF', ' opacity="0.55"') +
    (m === 'rainbow' ? E(x + rx * 0.2, y + ry * 0.1, rx * 0.35, ry * 0.18, '#F6E2DA', ' opacity="0.6"') : '') +
    E(x + rx * 0.15, y + ry * 0.05, rx * 0.55, ry * 0.45, 'none', OL('#FFFFFF', 1.2) + ' opacity="0.45"');
}
function ground(m) {
  const L = LAWN[m], LS = LAWN_SHADE[m], GL = GRASS_LOW[m], TR = TRACK[m], TD = TRACK_D[m], TB = LAWN_BOTTOM[m];
  const wet = m === 'rain' || m === 'rainbow';
  let s = R(0, GROUND_LINE, W, 260 - GROUND_LINE, 'url(#gl)');
  let st = ''; for (let x = 0; x < W; x += 200) st += T`M${x} ${GROUND_LINE}L${x + 100} ${GROUND_LINE}L${x + 130} ${TRACK_TOP}L${x + 30} ${TRACK_TOP}Z`;
  s += P(st, lt(L, 0.25), ' opacity="0.22"');
  s += R(0, GROUND_LINE, W, 6, LS, ' opacity="0.35"');
  // clover tufts + tiny daisies on the meadow
  const q2 = rng(33); let cl = '', dz = '';
  for (let i = 0; i < 30; i++) { const x = q2() * W, y = 70 + q2() * 110; cl += both(xx => tuft(m, xx, y, 0.65 + q2() * 0.3, mix(LS, L, 0.3)), x, 10); }
  for (let i = 0; i < 20; i++) {
    const x = q2() * W, y = 56 + q2() * 124;
    dz += both(xx => C(xx - 3, y, 2.6, '#FBF8EE') + C(xx + 3, y, 2.6, '#FBF8EE') + C(xx, y - 3, 2.6, '#FBF8EE') + C(xx, y + 3, 2.6, '#FBF8EE') + C(xx, y, 1.8, tone(m, '#F2DFA6')), x, 6);
  }
  s += g(cl, ' opacity="0.8"') + g(dz, m === 'rain' ? ' opacity="0.7"' : '');
  // the dirt track: a gently wavy grassy verge on top (period 300), dirt down to the tile bottom
  const edge = x => TRACK_TOP + 4 * Math.sin(2 * Math.PI * x / 300) + 2 * Math.sin(2 * Math.PI * x / 120 + 1);
  let tp = 'M0 260'; for (let x = 0; x <= W; x += 10) tp += 'L' + f(x) + ' ' + f(edge(x)); tp += 'L1200 260Z';
  let sh = 'M0 ' + f(edge(0) + 7); for (let x = 0; x <= W; x += 10) sh += 'L' + f(x) + ' ' + f(edge(x) + 7); for (let x = W; x >= 0; x -= 10) sh += 'L' + f(x) + ' ' + f(edge(x) - 1); sh += 'Z';
  s += P(tp, 'url(#tk)') + P(sh, TD, ' opacity="0.55"');
  // ruts (two soft darker bands) + a lighter crown between them
  s += R(0, 224, W, 7, TD, ' opacity="0.42"') + R(0, 246, W, 7, TD, ' opacity="0.42"') + R(0, 233, W, 9, lt(TR, 0.3), ' opacity="0.35"');
  // pebbles + small dirt dashes (periodic via both)
  const q3 = rng(41); let pb = '', ds = '';
  for (let i = 0; i < 22; i++) { const x = q3() * W, y = 210 + q3() * 46, r = 1.8 + q3() * 2.4;
    pb += both(xx => E(xx, y, r * 1.3, r, tone(m, '#E8DCC4'), OL(TD, 1)), x, 6); }
  for (let i = 0; i < 26; i++) { const x = q3() * W, y = 214 + q3() * 40; ds += both(xx => T`M${xx} ${y}l${8 + q3() * 8} 0`, x, 18); }
  s += pb + S(ds, TD, 1.6, ' opacity="0.5"');
  // grass tufts along the verge
  let vt = ''; for (let x = 15; x < W; x += 46) vt += both(xx => tuft(m, xx, edge(xx) + 4, 0.75 + ((x * 13) % 7) / 20, mix(LS, L, 0.2)), x + ((x * 11) % 17), 12);
  s += vt;
  if (wet) s += puddle(m, 250, 132, 44, 9) + puddle(m, 900, 150, 32, 7) + puddle(m, 640, 238, 40, 7, true) + (m === 'rain' ? puddle(m, 1110, 118, 24, 6) + puddle(m, 80, 244, 30, 6, true) : '');
  const defs = lg('gl', [[0, L], [0.5, mix(L, GL, 0.5)], [1, GL]], V) + lg('tk', [[0, TR], [0.6, TR], [1, TB]], ` gradientUnits="userSpaceOnUse" x1="0" y1="${TRACK_TOP}" x2="0" y2="260"`);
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
  // fruit: tiny pale blush apples (muted cream-rose, never answer red / pink)
  const fr = tone(m, '#F2D2BE'), frd = dk(fr, 0.28), frb = tone(m, '#E9B7A6');
  for (const [dx, dy] of [[-52, 16], [30, -30], [58, 40], [-18, 52], [-36, -38], [8, 8], [80, -6], [-70, -12], [40, 70], [-4, -96]]) {
    const x = cx + sx + dx, y = cy + dy;
    s += C(x, y, 6.5, fr, OL(frd, 1.6)) + P(T`M${x + 1} ${y - 5}A6 6 0 0 1 ${x + 5.5} ${y + 3}Q${x + 2} ${y + 5} ${x + 1} ${y - 5}Z`, frb, ' opacity="0.8"') + C(x - 2.2, y - 2.2, 1.8, '#FFFFFF', ' opacity="0.75"') + S(T`M${x} ${y - 6}L${x + 1.5} ${y - 9}`, td, 1.4);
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
  // hay: a little tumble of golden straw bits (pale straw, NOT answer yellow / orange)
  out.hay = svg(32, 32, S('M5 21L26 12', '#B39350', 3.6) + S('M5 21L26 12', '#EBD28C', 2.2) + S('M8 9L24 25', '#B39350', 3.4) + S('M8 9L24 25', '#E2C57A', 2) +
    S('M4 15Q14 13 28 18', '#B39350', 3) + S('M4 15Q14 13 28 18', '#F2DFA4', 1.6) + S('M14 4L17 28', '#B39350', 2.6) + S('M14 4L17 28', '#E8CF88', 1.3) +
    S('M9 19L12.5 18M20 14L23 12.8', '#FFF6D8', 1, ' opacity="0.9"'));
  return out;
}

// =====================================================================================================
// WINDMILL WHEEL (0 0 200 200, centre anchor (100, 100)): 16 slanted blades between two rims, a hub
// =====================================================================================================
function windmillWheel() {
  const cx = 100, cy = 100, R1 = 94, R2 = 84, r0 = 30, n = 16;
  const ol = '#8C7A66', rim = '#B8A68C', bl = ['#F6F0E2', '#D3DDCF'], bd = '#BDB39E', hub = BARN;
  let s = '', bls = '', spokes = '';
  for (let i = 0; i < n; i++) {
    const a = i * 2 * Math.PI / n, w0 = 0.06, w1 = 0.12, tw = 0.04;   // each blade fans out and twists a little
    const p = (r, d) => [cx + Math.cos(a + d) * r, cy + Math.sin(a + d) * r];
    const pts = [p(r0, -w0), p(R1 - 2, -w1 + tw), p(R1 - 2, w1 + tw), p(r0, w0)];
    bls += P(poly(pts), bl[i % 2], OL(ol, 1.8));
    bls += P(poly([p(r0, w0 * 0.2), p(R1 - 2, w1 * 0.3 + tw), p(R1 - 2, w1 + tw), p(r0, w0)]), bd, ' opacity="0.45"');
  }
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + 0.17; spokes += T`M${cx + Math.cos(a) * 12} ${cy + Math.sin(a) * 12}L${cx + Math.cos(a) * R2} ${cy + Math.sin(a) * R2}`; }
  s += S(spokes, ol, 5) + S(spokes, rim, 2.6);
  s += bls;
  s += C(cx, cy, R1, 'none', OL(ol, 5)) + C(cx, cy, R1, 'none', OL(rim, 2.6));
  s += C(cx, cy, 64, 'none', OL(ol, 2.4) + ' opacity="0.8"');
  s += C(cx, cy, r0, 'none', OL(ol, 4.4)) + C(cx, cy, r0, 'none', OL(rim, 2.2));
  s += C(cx, cy, 14, hub, OL(dk(hub, 0.3), 2.6)) + C(cx - 4, cy - 4, 4, lt(hub, 0.45), ' opacity="0.9"') + C(cx, cy, 3, dk(hub, 0.35));
  return svg(200, 200, s);
}

// =====================================================================================================
function main() {
  const env = path.join(A, 'env'), par = path.join(A, 'particles');
  fs.mkdirSync(env, { recursive: true }); fs.mkdirSync(par, { recursive: true });
  const wr = (dir, n, s) => fs.writeFileSync(path.join(dir, n + '.svg'), s);
  for (const m of MOODS) { wr(env, 'far_' + m, far(m)); wr(env, 'mid_' + m, mid(m)); wr(env, 'ground_' + m, ground(m)); wr(env, 'tree_' + m, tree(m)); }
  wr(env, 'sun', sun()); wr(env, 'cloud_a', cloud('a')); wr(env, 'cloud_b', cloud('b')); wr(env, 'cloud_rain', cloud('rain')); wr(env, 'rainbow', rainbow()); wr(env, 'windmill_wheel', windmillWheel());
  const ps = particles();
  for (const k of Object.keys(ps)) wr(par, k, ps[k]);
  for (const old of ['sand', 'egg']) { const p = path.join(par, old + '.svg'); if (fs.existsSync(p)) fs.unlinkSync(p); }
  console.log('wrote env (' + MOODS.length * 4 + ' layers + sun, clouds, rainbow, windmill wheel) and particles: ' + Object.keys(ps).join(', '));
}
// SEA / SAND / SAND_BOTTOM are the old table names the render copies: SEA = MEADOW (far fill), SAND = LAWN, SAND_BOTTOM = LAWN_BOTTOM
module.exports = { MOODS, SKY, MEADOW, LAWN, LAWN_SHADE, LAWN_BOTTOM, SEA: MEADOW, SAND: LAWN, SAND_SHADE: LAWN_SHADE, SAND_BOTTOM: LAWN_BOTTOM, RIM, HAZE, MID_BASE, GROUND_LINE, FAR_BOTTOM, HORIZON, WL, PY, PALM, WINDMILL, TRACK, TRACK_TOP };
if (require.main === module) main();
