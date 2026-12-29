// Coco's Oasis Dots: desert-oasis environment + particle art generator (100 % original, hand-laid flat-cartoon SVG).
// Writes game/assets/default/env/{far,mid,ground}_{spring,summer,autumn,winter}.svg, env/{sun,moon,cloud_a,cloud_b,glow}.svg
// and game/assets/default/particles/{feather,petal,leaf_a,leaf_b,butterfly,snowflake,wisp,dust,mote,sparkle}.svg (the other
// particles are kept as they are). (DESIGN §00 / §4.3)
// Usage: node tools/art_env.js        Preview scenes + seam proof: node tools/env_scenes.js
//
// Tiling: every tileable layer is 1200 wide. Periodic shapes are drawn with copies shifted by ±1200 (the viewBox clips
// them) and periodic curves use periods that divide 1200, so the left and right edges match pixel for pixel.
// Geometry is identical in all four seasons (only colours change; spring adds blooms, autumn date clusters + tumbleweed,
// winter the lit tent door, lit lanterns and the moon on the pool) so render can crossfade seasons layer by layer.
// Colour rule (DESIGN §00/§3): calm, warm, slightly desaturated; nothing in the scene uses an answer hue in a large area
// (sand is paler / yellower than the answer yellow, palms a soft sage-green, the pool a soft turquoise, the tent cream +
// dusty rose, the camel beige). Nothing looks like a round tappable disc.
//
// Layer anchors (viewBox px; env_scenes.js envLayout() has the screen maths) — same anchors as before:
//   far     0 0 1200 720 : sky stays transparent; distant golden dunes in 3 layers (crests y ≈ 300 / 370 / 425) with heat-
//                          haze bands, a flat-topped mesa at x 1000 and two small buttes (x 180, 560); base 720.
//   mid     0 0 1200 300 : the oasis: date palms (crowns y 40–120), the turquoise pool x 730–1070 (y 228–262) with reeds +
//                          lily pads, the resting camel (x 1135), the striped tent (x 150), the stone well with its little
//                          roof (x 330), a saguaro (x 440), cacti / agaves; a sand bank from y ≈ 262; bases on y 290.
//                          Glow heads: MID_LAMPS (for render's winter glow): tent door, tent lantern, well lantern.
//   ground  0 0 1200 260 : warm sand; y 0 = wall line, GROUND_LINE = 150 = groundY (feet line); wind ripples, pebbles,
//                          little flowers, dry tufts, palm-shadow pools; the bottom rows are ROAD[m] (= deep sand) so
//                          render's fill below the tile continues it.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const W = 1200;
const MOODS = ['spring', 'summer', 'autumn', 'winter'];
const MID_BASE = 290, GROUND_LINE = 150;
// glow heads in mid viewBox px (render.js envLayout() copies these): tent door, the tent's lantern post, the well lantern
const MID_LAMPS = [{ x: 150, y: 262 }, { x: 40, y: 214 }, { x: 292, y: 214 }];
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

// ---------------- palettes ----------------
// exact sky gradient per season (DESIGN §00); render paints top → bottom (y 0 → the wall line); autumn also blends a lilac top
const SKY = { spring: ['#CDEBF0', '#FFF2D8'], summer: ['#7CC6EE', '#E3F4FB'], autumn: ['#F2B27E', '#FFE6B8'], winter: ['#24305E', '#5A6894'] };
const SKY_LILAC = '#C6A0C8';
const INK = '#4A3F3A';
// season grading of the (summer-authored) oasis colours
const GRADE = { spring: ['#FFF4E0', 0.1], summer: ['#FFFFFF', 0], autumn: ['#F0A46E', 0.16], winter: ['#25306A', 0.56] };
const g8 = (c, m) => mix(c, GRADE[m][0], GRADE[m][1]);
const dk = (c, t = 0.36) => mix(c, INK, t), lt = (c, t = 0.35) => mix(c, '#FFFFFF', t);
const LIT = '#FFD98A', LIT2 = '#FFEBB8';
const SAND = '#EBD3A2', SAND_D = '#DEBF8A', SAND_L = '#F5E5C2';      // paler / yellower-softer than the answer yellow #FFD23F
const ROAD = {}; for (const m of MOODS) ROAD[m] = g8(SAND_D, m);     // fill below the ground tile (= the tile's bottom rows)
const GTOP = m => g8(mix(SAND, SAND_L, 0.25), m);                    // ground tile row 0 = the mid sand bank's bottom

// =====================================================================================================
// FAR: dunes + mesa (0 0 1200 720), bottom anchored
// =====================================================================================================
const DUNE = '#E5C084', DUNE_SH = '#CC9C62', DUNE_L = '#F4DDAE';
const MESA = '#D7A27A', MESA_SH = '#BC8460', MESA_L = '#EBC197', MESA_B = '#C9906A';
// ridge = base + Σ a·sin(2πx/P + φ) with P | 1200 → periodic
const RIDGES = {
  back: [318, [[13, 1200, 0.3], [9, 400, 1.7], [5, 300, 0.4]]],
  midd: [372, [[16, 600, 2.1], [8, 400, 0.2], [4, 240, 1.1]]],
  front: [428, [[12, 1200, 4.0], [9, 300, 0.9], [4, 200, 2.5]]],
};
const ridgeY = (k, x) => { const [b, t] = RIDGES[k]; let y = b; for (const [a, p, ph] of t) y += a * Math.sin(2 * Math.PI * x / p + ph); return y; };
const ridgePts = (k, x0 = -300, x1 = W + 300, dx = 4) => { const o = []; for (let x = x0; x <= x1; x += dx) o.push([x, ridgeY(k, x)]); return o; };
// lee (slip-face) shading: from every crest to the next trough on its right, a curved shadow down into the dune body
function duneShade(k, depth) {
  const q = ridgePts(k); let d = '';
  for (let i = 1; i < q.length - 1; i++) {
    if (q[i][1] < q[i - 1][1] && q[i][1] <= q[i + 1][1]) {
      let j = i + 1; while (j < q.length - 1 && q[j + 1][1] >= q[j][1]) j++;
      const pk = q[i], vl = q[j], foot = vl[1] + depth, mx = pk[0] + (vl[0] - pk[0]) * 0.18;
      d += 'M' + q.slice(i, j + 1).map(p => f(p[0]) + ' ' + f(p[1])).join('L') + `Q${f(vl[0] - (vl[0] - pk[0]) * 0.05)} ${f(foot)} ${f(vl[0] - (vl[0] - pk[0]) * 0.35)} ${f(foot)}Q${f(mx)} ${f(foot)} ${f(pk[0])} ${f(pk[1])}Z`;
    }
  }
  return d;
}
function mesa(cx, top, half, foot, footHalf, m, haze, id) {
  const q = c => mix(SKY[m][1], g8(c, m), haze);
  const lip = 6;
  const outline = `M${f(cx - footHalf)} ${foot}Q${f(cx - half - 18)} ${f(foot - 18)} ${f(cx - half - 4)} ${f(top + lip + 14)}L${f(cx - half - 2)} ${f(top + lip)}L${f(cx - half + 4)} ${f(top)}L${f(cx + half - 4)} ${f(top)}L${f(cx + half + 2)} ${f(top + lip)}L${f(cx + half + 4)} ${f(top + lip + 14)}Q${f(cx + half + 18)} ${f(foot - 18)} ${f(cx + footHalf)} ${foot}Z`;
  let o = `<clipPath id="${id}"><path d="${outline}"/></clipPath>`;
  o += P(outline, q(MESA));
  o += `<g clip-path="url(#${id})">`;
  // strata bands, the shaded right flank, the lit cap
  for (let i = 0; i < 4; i++) { const y = top + 18 + i * ((foot - top - 18) / 4.2); o += R(cx - footHalf, y, footHalf * 2, 3 + i, q(MESA_B), ' opacity="0.55"'); }
  o += P(`M${f(cx + half * 0.35)} ${top}L${f(cx + half + 10)} ${top}L${f(cx + footHalf + 4)} ${foot}L${f(cx + half * 0.1)} ${foot}Z`, q(MESA_SH), ' opacity="0.7"');
  o += R(cx - half - 6, top, half * 2 + 12, lip, q(MESA_L));
  o += '</g>';
  return o;
}
function far(m) {
  const B = 720, night = m === 'winter';
  const col = (c, t) => mix(SKY[m][1], g8(c, m), t);
  const back = col(DUNE, night ? 0.32 : 0.42), midd = col(DUNE, night ? 0.5 : 0.66), front = col(DUNE, night ? 0.66 : 0.86);
  const sh = (c, t) => col(DUNE_SH, t);
  const hazeC = night ? '#8A96C6' : SKY[m][1];
  const defs = lg('haze', [[0, hazeC, 0], [0.5, hazeC, night ? 0.3 : 0.65], [1, hazeC, 0]]) +
    lg('floor', [[0, front, 1], [1, col(SAND, night ? 0.7 : 0.92), 1]]);
  let o = '';
  // a few faint baked stars low over the dunes at night (render draws the main star field)
  if (night) { const r = rng(77); for (let i = 0; i < 30; i++) o += C(r() * W, 40 + r() * 210, 0.9 + r() * 1.3, '#F3F0FF', ` opacity="${f(0.35 + r() * 0.4)}"`); }
  // the mesa (x 1000) and two buttes (x 180, 560), hazed far away
  o += mesa(1000, 238, 66, 336, 132, m, night ? 0.34 : 0.48, 'ms1');
  o += mesa(180, 274, 34, 330, 82, m, night ? 0.3 : 0.4, 'ms2');
  o += mesa(560, 282, 24, 330, 60, m, night ? 0.3 : 0.38, 'ms3');
  if (night) o += S(`M934 238H1066M146 274H214M536 282H584`, '#E8EEFF', 2.5, ' opacity="0.55"');   // frosty mesa tops
  const ridge = k => { const q = ridgePts(k); return poly([[q[0][0], B], ...q, [q[q.length - 1][0], B]]); };
  const crest = k => line(ridgePts(k));
  // back dunes
  o += P(ridge('back'), back) + P(duneShade('back', 30), sh(DUNE_SH, night ? 0.36 : 0.44), ' opacity="0.55"');
  o += S(crest('back'), night ? '#E6ECFF' : col(DUNE_L, 0.6), night ? 2.2 : 2, ` opacity="${night ? 0.42 : 0.5}"`);
  o += R(0, 318, W, 46, 'url(#haze)');
  // middle dunes
  o += P(ridge('midd'), midd) + P(duneShade('midd', 34), sh(DUNE_SH, night ? 0.52 : 0.66), ' opacity="0.55"');
  o += S(crest('midd'), night ? '#E6ECFF' : col(DUNE_L, 0.85), night ? 2.4 : 2.2, ` opacity="${night ? 0.45 : 0.55}"`);
  o += R(0, 374, W, 46, 'url(#haze)', ' opacity="0.8"');
  // front dunes → the desert floor behind the oasis (shows between the palms)
  { const q = ridgePts('front'); o += P(poly([[q[0][0], B], ...q, [q[q.length - 1][0], B]]), 'url(#floor)'); }
  o += P(duneShade('front', 30), sh(DUNE_SH, night ? 0.6 : 0.8), ' opacity="0.45"');
  o += S(crest('front'), night ? '#E6ECFF' : col(DUNE_L, 1), night ? 2.4 : 2.4, ` opacity="${night ? 0.38 : 0.6}"`);
  // soft wind streaks on the floor
  const r = rng(31); let wst = '';
  for (let i = 0; i < 22; i++) { const x = r() * W, y = 452 + r() * 220, l = 30 + r() * 70; wst += wrap(z => `M${f(z)} ${f(y)}q${f(l / 2)} -3 ${f(l)} 0`, x, 0, l); }
  o += S(wst, night ? '#AFB6D8' : col(DUNE_L, 1), 2, ' opacity="0.45"');
  o += R(0, 430, W, 40, 'url(#haze)', ' opacity="0.5"');
  return svg(W, 720, o, defs, `desert dunes ${m}; sky ${SKY[m][0]} -> ${SKY[m][1]}`);
}

// =====================================================================================================
// MID: the oasis (0 0 1200 300), bases on y 290
// =====================================================================================================
const TRUNK = '#A98460', TRUNK_D = '#82603F', TRUNK_R = '#8E6C4C';
const FROND = { spring: '#7DB271', summer: '#6CA266', autumn: '#8E9E5E', winter: '#6CA266' };
const POOL = '#72C8C6', POOL_D = '#4FA8AE', POOL_L = '#C4EDE6';
const REED = '#93AE6C', REED_D = '#71904F', CATTAIL = '#8C6444';
const TENT_C = '#F0E4CC', TENT_R = '#D4A49A', TENT_O = '#9C7466';
const CAMEL = '#CDA67C', CAMEL_SH = '#B08860', CAMEL_O = '#80603F';
const STONE = '#D9C7A6', STONE_SH = '#BBA683', STONE_O = '#8F7A5C';
const WOOD = '#A8774D', WOOD_D = '#7C5434', WOOD_L = '#C99A6C';
const CACT = '#88AF7C', CACT_SH = '#6C9464', CACT_L = '#AAC99B', CACT_O = '#557A50';
const AGAVE = '#94B5A6', AGAVE_SH = '#759A8B';
const BLOOM = ['#F6A9C2', '#FFF4EE', '#F3C6D8'];

/** A date palm: curved trunk from (x, base) to the crown (x + lean, base − h); fronds droop from the crown. */
function palm(x, base, h, lean, m, o2 = {}) {
  const q = c => g8(c, m), haze = o2.haze || 0;
  const hz = c => haze ? mix(q(c), SKY[m][1], haze) : q(c);
  const fr = hz(FROND[m]), frD = hz(dk(FROND[m], 0.22)), frL = hz(lt(FROND[m], 0.22));
  const p0 = [x, base], p1 = [x + lean * 0.12, base - h * 0.55], p2 = [x + lean, base - h];
  const at = t => [(1 - t) * (1 - t) * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0], (1 - t) * (1 - t) * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]];
  const w0 = (o2.w || 15), w1 = w0 * 0.58, L = [], Rr = [], N = 14;
  for (let i = 0; i <= N; i++) {
    const t = i / N, a = at(t), b = at(Math.min(1, t + 0.01)), c0 = at(Math.max(0, t - 0.01));
    const dx = b[0] - c0[0], dy = b[1] - c0[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, hw = (w0 + (w1 - w0) * t) / 2;
    L.push([a[0] - nx * hw, a[1] - ny * hw]); Rr.push([a[0] + nx * hw, a[1] + ny * hw]);
  }
  let o = '';
  if (!haze) o += E(x + 6, base + 1, 26, 4, q('#B8996A'), ' opacity="0.35"');
  o += P(poly([...L, ...[...Rr].reverse()]), hz(TRUNK), st(hz(TRUNK_D), 1.6));
  const mid = []; for (let i = 0; i <= N; i++) { const a = at(i / N); mid.push(a); }
  o += P(poly([...mid, ...[...Rr].reverse()]), hz(TRUNK_D), ' opacity="0.35"');
  // ring scars (little chevrons up the trunk)
  let rings = '';
  for (let i = 1; i < N; i++) { const a = L[i], b = Rr[i], c = at(i / N); rings += `M${f(a[0])} ${f(a[1])}Q${f(c[0])} ${f(c[1] + 3)} ${f(b[0])} ${f(b[1])}`; }
  o += S(rings, hz(TRUNK_R), 1.4, ' opacity="0.8"');
  // fronds: angle (deg, 0 = right, −90 = up), length, back/front
  const cx = p2[0], cy = p2[1], FL = o2.frond || h * 0.46;
  const fronds = [[-158, 0.9, 1], [-22, 0.92, 1], [-120, 0.8, 1], [-62, 0.82, 1], [-92, 0.62, 1], [168, 0.95, 0], [12, 0.98, 0], [-142, 1, 0], [-38, 1, 0], [146, 0.78, 0], [34, 0.8, 0]];
  const frond = (deg, k, back) => {
    const a = deg * Math.PI / 180, Lf = FL * k, side = Math.cos(a) >= 0 ? 1 : -1;
    const droop = Lf * (0.22 + 0.5 * Math.abs(Math.cos(a))) * (Math.sin(a) > 0.2 ? 0.4 : 1);
    const tip = [cx + Math.cos(a) * Lf, cy + Math.sin(a) * Lf * 0.75 + droop];
    const mx = cx + Math.cos(a) * Lf * 0.55, my = cy + Math.sin(a) * Lf * 0.55 - Lf * 0.16;
    const nx = -(tip[1] - cy), ny = tip[0] - cx, nl = Math.hypot(nx, ny) || 1;
    const t = Lf * 0.1;
    const up = [mx - nx / nl * t * side * -1, my - ny / nl * t * side * -1];
    const c1 = back ? frD : fr;
    let s = P(`M${f(cx)} ${f(cy)}Q${f(mx)} ${f(my - t)} ${f(tip[0])} ${f(tip[1])}Q${f(mx)} ${f(my + t * 0.9)} ${f(cx)} ${f(cy + 3)}Z`, c1, st(back ? hz(dk(FROND[m], 0.36)) : frD, 1.2));
    // leaflets hanging from the frond (a comb of short strokes) → a feathery fringe
    let comb = '';
    for (let i = 2; i <= 9; i++) {
      const u = i / 10, bx = (1 - u) * (1 - u) * cx + 2 * (1 - u) * u * mx + u * u * tip[0], by = (1 - u) * (1 - u) * cy + 2 * (1 - u) * u * (my + t * 0.3) + u * u * tip[1];
      const ll = Lf * 0.16 * (1 - u * 0.5);
      comb += `M${f(bx)} ${f(by)}l${f(side * ll * 0.45)} ${f(ll)}`;
    }
    s += S(comb, c1, 3.2);
    s += S(`M${f(cx)} ${f(cy)}Q${f(mx)} ${f(my)} ${f(tip[0])} ${f(tip[1])}`, back ? frD : frL, 1.3, ' opacity="0.8"');
    return s;
  };
  for (const [d, k, b] of fronds) if (b) o += frond(d, k, 1);
  // date clusters (summer: green-gold, autumn: ripe amber-brown) hanging under the crown
  if ((m === 'autumn' || m === 'summer') && !o2.noDates) {
    const dc = m === 'autumn' ? q('#C77A40') : q('#C9B867'), dcd = m === 'autumn' ? q('#9A5A2E') : q('#9E9450');
    for (const s2 of [-1, 1]) {
      const bx = cx + s2 * 9, by = cy + 8;
      o += S(`M${f(cx)} ${f(cy + 2)}Q${f(bx)} ${f(by - 2)} ${f(bx + s2 * 2)} ${f(by + 6)}`, hz(TRUNK_D), 1.6);
      let dd = ''; const rr = rng(Math.round(x * 7 + s2 * 3));
      for (let i = 0; i < 9; i++) dd += E(bx + s2 * 2 + (rr() - 0.5) * 12, by + 6 + rr() * 14, 2.6, 3.2, dc, st(dcd, 0.8));
      o += hz === q ? dd : dd;
    }
  }
  for (const [d, k, b] of fronds) if (!b) o += frond(d, k, 0);
  o += E(cx, cy + 1, 6, 5, hz(TRUNK_D));
  return o;
}
function saguaro(x, base, h, m) {
  const q = c => g8(c, m), w = 18;
  const arms = [[-1, 0.42, 0.28, 0.66], [1, 0.56, 0.22, 0.82]];   // side, attach height, reach, top height (fractions of h)
  let d = `M${f(x)} ${f(base)}V${f(base - h + w / 2)}`;
  for (const [s, a, r, t] of arms) d += `M${f(x)} ${f(base - h * a)}H${f(x + s * h * r)}V${f(base - h * t)}`;
  let o = E(x + 4, base + 1, 22, 3.5, q('#B8996A'), ' opacity="0.35"');
  o += S(d, q(CACT_O), w + 3.2) + S(d, q(CACT), w);
  // shade (right half) + light ribs
  let sh = `M${f(x + 4)} ${f(base)}V${f(base - h + w / 2)}`;
  for (const [s, a, r, t] of arms) sh += `M${f(x + s * h * r + 4)} ${f(base - h * a - 3)}V${f(base - h * t)}`;
  o += S(sh, q(CACT_SH), w * 0.42, ' opacity="0.8"');
  let rib = `M${f(x - 4)} ${f(base - 4)}V${f(base - h + w / 2)}`;
  for (const [s, a, r, t] of arms) rib += `M${f(x + s * h * r - 3)} ${f(base - h * a - 6)}V${f(base - h * t)}`;
  o += S(rib, q(CACT_L), 2.2, ' opacity="0.9"');
  if (m === 'spring') {   // blooms on the tips
    for (const [px, py] of [[x, base - h + 4], [x - h * 0.28, base - h * 0.66 + 2], [x + h * 0.22, base - h * 0.82 + 2]]) {
      for (let k = 0; k < 5; k++) { const an = -Math.PI / 2 + k * 2 * Math.PI / 5; o += E(px + Math.cos(an) * 4, py - 4 + Math.sin(an) * 3, 3.4, 2.6, q(k % 2 ? BLOOM[1] : BLOOM[0])); }
      o += C(px, py - 4, 2, q('#F2D98E'));
    }
  }
  return o;
}
function barrel(x, base, r, m) {
  const q = c => g8(c, m);
  let o = E(x + 2, base + 1, r * 1.3, 3, q('#B8996A'), ' opacity="0.35"');
  o += E(x, base - r * 0.85, r, r * 0.9, q(CACT), st(q(CACT_O), 1.8));
  o += S(`M${f(x)} ${f(base - r * 1.7)}V${f(base - 2)}M${f(x - r * 0.5)} ${f(base - r * 1.55)}Q${f(x - r * 0.8)} ${f(base - r * 0.8)} ${f(x - r * 0.5)} ${f(base - 3)}M${f(x + r * 0.5)} ${f(base - r * 1.55)}Q${f(x + r * 0.8)} ${f(base - r * 0.8)} ${f(x + r * 0.5)} ${f(base - 3)}`, q(CACT_SH), 1.6, ' opacity="0.9"');
  o += E(x - r * 0.4, base - r * 1.2, r * 0.25, r * 0.4, q(CACT_L), ' opacity="0.6"');
  if (m === 'spring') { for (let k = 0; k < 4; k++) o += E(x - 6 + k * 4, base - r * 1.72 - (k % 2) * 2, 3, 2.4, q(BLOOM[k % 3])); }
  return o;
}
function agave(x, base, s, m) {
  const q = c => g8(c, m);
  let o = E(x, base + 1, s * 1.5, 3, q('#B8996A'), ' opacity="0.35"');
  const L = [[-80, 1], [-60, 0.9], [-100, 0.9], [-35, 0.7], [-145, 0.7], [-15, 0.5], [-165, 0.5]];
  for (const [d, k] of L.slice().reverse()) {
    const a = d * Math.PI / 180, tx = x + Math.cos(a) * s * 1.6 * k, ty = base + Math.sin(a) * s * 1.5 * k;
    const nx = Math.sin(a) * s * 0.16, ny = -Math.cos(a) * s * 0.16;
    o += P(`M${f(x - nx)} ${f(base - 2 - ny)}Q${f((x + tx) / 2 - nx)} ${f((base + ty) / 2 - ny)} ${f(tx)} ${f(ty)}Q${f((x + tx) / 2 + nx)} ${f((base + ty) / 2 + ny)} ${f(x + nx)} ${f(base - 2 + ny)}Z`, q(d < -90 ? AGAVE_SH : AGAVE), st(q(dk(AGAVE, 0.3)), 1.2));
  }
  return o;
}
function tumbleweed(x, base, r, m) {
  const q = c => g8(c, m), rr = rng(Math.round(x));
  let d = ''; for (let i = 0; i < 9; i++) { const a0 = rr() * 6.28, a1 = a0 + 1.5 + rr() * 2; d += `M${f(x + Math.cos(a0) * r)} ${f(base - r + Math.sin(a0) * r * 0.9)}Q${f(x + (rr() - 0.5) * r)} ${f(base - r + (rr() - 0.5) * r)} ${f(x + Math.cos(a1) * r)} ${f(base - r + Math.sin(a1) * r * 0.9)}`; }
  return E(x + 3, base + 1, r * 1.1, 2.5, q('#B8996A'), ' opacity="0.35"') + S(d, q('#B5935F'), 1.6) + S(d.split('M').slice(0, 5).join('M'), q('#D8BC88'), 1.1);
}
/** The striped desert tent (Bedouin-style, cream + dusty rose), front view, centred at x; lit = glowing door. */
function tent(x, base, m, lit) {
  const q = c => g8(c, m);
  const wl = x - 104, wr = x + 104, eave = base - 50;
  const roof = `M${f(wl - 8)} ${f(eave)}Q${f(x - 76)} ${f(base - 70)} ${f(x - 46)} ${f(base - 98)}Q${f(x)} ${f(base - 80)} ${f(x + 46)} ${f(base - 98)}Q${f(x + 76)} ${f(base - 70)} ${f(wr + 8)} ${f(eave)}Z`;
  const body = `M${f(wl)} ${f(eave)}L${f(wr)} ${f(eave)}L${f(wr + 4)} ${f(base)}L${f(wl - 4)} ${f(base)}Z`;
  let o = E(x + 10, base + 1, 128, 7, q('#B8996A'), ' opacity="0.4"');
  // guy ropes + pegs
  o += S(`M${f(x - 46)} ${f(base - 100)}L${f(wl - 34)} ${f(base + 1)}M${f(x + 46)} ${f(base - 100)}L${f(wr + 34)} ${f(base + 1)}`, q('#B9A07A'), 1.3, ' opacity="0.9"');
  o += R(wl - 36, base - 4, 3, 6, q(WOOD_D)) + R(wr + 33, base - 4, 3, 6, q(WOOD_D));
  o += `<clipPath id="tc"><path d="${body}"/></clipPath><clipPath id="tr"><path d="${roof}"/></clipPath>`;
  o += P(body, q(TENT_C));
  let stripes = ''; for (let sx = wl - 8; sx < wr + 8; sx += 36) stripes += R(sx, eave - 60, 18, 120, q(TENT_R));
  o += `<g clip-path="url(#tc)">${stripes}${R(wl - 10, eave, 230, 10, q(dk(TENT_C, 0.3)), ' opacity="0.25"')}</g>`;
  o += P(body, 'none', st(q(TENT_O), 2));
  // door: a dark (or lit) opening with tied-back flaps
  const door = `M${f(x - 22)} ${f(base)}L${f(x - 16)} ${f(eave + 6)}Q${f(x)} ${f(eave - 6)} ${f(x + 16)} ${f(eave + 6)}L${f(x + 22)} ${f(base)}Z`;
  o += P(door, lit ? 'url(#tentLit)' : q('#7A5A4E'), st(q(TENT_O), 1.6));
  o += P(`M${f(x - 16)} ${f(eave + 6)}L${f(x - 22)} ${f(base)}L${f(x - 34)} ${f(base)}L${f(x - 26)} ${f(eave + 14)}Z`, q(TENT_R), st(q(TENT_O), 1.4));
  o += P(`M${f(x + 16)} ${f(eave + 6)}L${f(x + 22)} ${f(base)}L${f(x + 34)} ${f(base)}L${f(x + 26)} ${f(eave + 14)}Z`, q(dk(TENT_R, 0.12)), st(q(TENT_O), 1.4));
  o += C(x - 27, base - 22, 2.4, q(TENT_O)) + C(x + 27, base - 22, 2.4, q(TENT_O));
  // roof: stripes, a scalloped valance, the poles' tips
  o += P(roof, q(TENT_C));
  let rs = ''; for (let sx = wl - 14; sx < wr + 14; sx += 36) rs += R(sx + 9, base - 110, 18, 70, q(TENT_R));
  o += `<g clip-path="url(#tr)">${rs}${P(`M${f(x)} ${f(base - 82)}Q${f(x + 46)} ${f(base - 104)} ${f(x + 46)} ${f(base - 104)}L${f(wr + 10)} ${f(eave)}L${f(x)} ${f(eave)}Z`, q(dk(TENT_C, 0.4)), ' opacity="0.18"')}</g>`;
  o += P(roof, 'none', st(q(TENT_O), 2));
  let sc = `M${f(wl - 8)} ${f(eave)}`; for (let sx = wl - 8; sx < wr + 8; sx += 18) sc += `q9 9 18 0`;
  o += P(sc + 'Z', q(TENT_R), st(q(TENT_O), 1.4));
  o += S(`M${f(x - 46)} ${f(base - 98)}V${f(base - 110)}M${f(x + 46)} ${f(base - 98)}V${f(base - 110)}`, q(WOOD_D), 3);
  o += C(x - 46, base - 111, 2.6, q(WOOD_L)) + C(x + 46, base - 111, 2.6, q(WOOD_L));
  o += P(`M${f(x - 46)} ${f(base - 94)}Q${f(x - 70)} ${f(base - 72)} ${f(wl + 4)} ${f(eave - 4)}`, 'none', ` stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" opacity="${m === 'winter' ? 0.08 : 0.35}"`);
  return o;
}
/** A resting camel (lying down, legs folded, head up, facing left), calm beige — not an answer colour. */
function camel(x, base, m) {
  const q = c => g8(c, m), O = st(q(CAMEL_O), 2);
  let o = E(x + 4, base + 1, 64, 6, q('#B8996A'), ' opacity="0.4"');
  o += P(`M${f(x + 46)} ${f(base - 30)}q10 4 8 20`, 'none', ` stroke="${q(CAMEL_O)}" stroke-width="3" stroke-linecap="round"`);   // tail
  o += R(x + 16, base - 12, 34, 12, q(CAMEL_SH), O + ' rx="6"');                                                                   // back leg folded
  // body with the hump
  o += P(`M${f(x - 44)} ${f(base - 4)}Q${f(x - 54)} ${f(base - 30)} ${f(x - 32)} ${f(base - 40)}Q${f(x - 14)} ${f(base - 76)} ${f(x + 14)} ${f(base - 70)}Q${f(x + 38)} ${f(base - 64)} ${f(x + 46)} ${f(base - 34)}Q${f(x + 54)} ${f(base - 6)} ${f(x + 36)} ${f(base - 3)}Z`, q(CAMEL), O);
  o += P(`M${f(x + 14)} ${f(base - 70)}Q${f(x + 38)} ${f(base - 64)} ${f(x + 46)} ${f(base - 34)}Q${f(x + 54)} ${f(base - 6)} ${f(x + 36)} ${f(base - 3)}L${f(x + 10)} ${f(base - 3)}Q${f(x + 26)} ${f(base - 40)} ${f(x + 14)} ${f(base - 70)}Z`, q(CAMEL_SH), ' opacity="0.55"');
  // a little saddle blanket (dusty teal + rose stripe)
  o += P(`M${f(x - 20)} ${f(base - 56)}Q${f(x + 2)} ${f(base - 72)} ${f(x + 26)} ${f(base - 60)}L${f(x + 28)} ${f(base - 36)}Q${f(x + 4)} ${f(base - 44)} ${f(x - 22)} ${f(base - 32)}Z`, q('#8FB3AE'), st(q('#5E7E7A'), 1.6));
  o += S(`M${f(x - 21)} ${f(base - 38)}Q${f(x + 3)} ${f(base - 50)} ${f(x + 27.5)} ${f(base - 42)}`, q(TENT_R), 3);
  // front leg folded under the chest
  o += R(x - 52, base - 11, 34, 11, q(CAMEL), O + ' rx="5.5"');
  // neck + head
  o += P(`M${f(x - 34)} ${f(base - 38)}Q${f(x - 52)} ${f(base - 50)} ${f(x - 56)} ${f(base - 76)}L${f(x - 44)} ${f(base - 80)}Q${f(x - 40)} ${f(base - 56)} ${f(x - 22)} ${f(base - 46)}Z`, q(CAMEL), O);
  o += P(`M${f(x - 42)} ${f(base - 84)}Q${f(x - 46)} ${f(base - 92)} ${f(x - 60)} ${f(base - 90)}Q${f(x - 76)} ${f(base - 88)} ${f(x - 80)} ${f(base - 78)}Q${f(x - 80)} ${f(base - 70)} ${f(x - 70)} ${f(base - 70)}Q${f(x - 52)} ${f(base - 68)} ${f(x - 42)} ${f(base - 74)}Z`, q(CAMEL), O);
  o += P(`M${f(x - 48)} ${f(base - 88)}l3 -8l4 7Z`, q(CAMEL_SH), st(q(CAMEL_O), 1.4));                                              // ear
  o += S(`M${f(x - 62)} ${f(base - 83)}q3 2.5 6 0`, q(CAMEL_O), 1.8);                                                                // calm closed eye
  o += S(`M${f(x - 78)} ${f(base - 76)}q2 1 3 0`, q(CAMEL_O), 1.5);                                                                  // nostril
  o += S(`M${f(x - 78)} ${f(base - 72)}q5 2 9 0`, q(CAMEL_O), 1.4, ' opacity="0.7"');                                                 // smile
  o += E(x - 2, base - 64, 9, 4, '#FFFFFF', ` opacity="${m === 'winter' ? 0.06 : 0.25}" transform="rotate(-20 ${f(x - 2)} ${f(base - 64)})"`);
  return o;
}
/** A Moroccan-style lantern hanging from (x, y) (hook); centre ≈ y + 12. */
function lantern(x, y, m, lit) {
  const q = c => g8(c, m);
  let o = S(`M${f(x)} ${f(y)}V${f(y + 4)}`, q('#5A4A40'), 1.4);
  o += P(`M${f(x - 5)} ${f(y + 7)}Q${f(x)} ${f(y + 1)} ${f(x + 5)} ${f(y + 7)}Z`, q('#9C7A4A'), st(q('#5A4A40'), 1.2));
  o += P(`M${f(x - 6)} ${f(y + 7)}L${f(x + 6)} ${f(y + 7)}L${f(x + 7)} ${f(y + 15)}L${f(x + 4)} ${f(y + 20)}L${f(x - 4)} ${f(y + 20)}L${f(x - 7)} ${f(y + 15)}Z`, lit ? LIT2 : q('#E8D8B4'), st(q('#5A4A40'), 1.4));
  if (lit) o += E(x, y + 13.5, 2.5, 4, '#FFFFFF', ' opacity="0.85"');
  else o += S(`M${f(x)} ${f(y + 8)}V${f(y + 19)}`, q('#9C7A4A'), 1, ' opacity="0.7"');
  o += R(x - 4, y + 20, 8, 2.4, q('#9C7A4A'), ' rx="1"');
  return o;
}
function lanternPost(x, base, m, lit) {
  const q = c => g8(c, m);
  let o = E(x, base + 1, 9, 2.5, q('#B8996A'), ' opacity="0.4"');
  o += R(x - 3, base - 92, 6, 92, q(WOOD_D), ' rx="2"') + R(x - 3, base - 92, 2, 92, q(WOOD_L), ' opacity="0.5"');
  o += S(`M${f(x)} ${f(base - 88)}H${f(x + 14)}`, q(WOOD_D), 4);
  o += lantern(x + 12, base - 88, m, lit);
  return o;
}
/** The round stone well with a little wooden gable roof, a crank and a bucket; lantern on the left eave. */
function well(x, base, m, lit) {
  const q = c => g8(c, m);
  let o = E(x + 4, base + 1, 46, 5, q('#B8996A'), ' opacity="0.4"');
  // posts
  o += R(x - 30, base - 104, 6, 70, q(WOOD_D), ' rx="2"') + R(x + 24, base - 104, 6, 70, q(WOOD_D), ' rx="2"');
  o += R(x - 30, base - 104, 2, 70, q(WOOD_L), ' opacity="0.6"') + R(x + 24, base - 104, 2, 70, q(WOOD_L), ' opacity="0.6"');
  // crank bar, rope, bucket
  o += S(`M${f(x - 27)} ${f(base - 88)}H${f(x + 34)}`, q(WOOD_D), 3.5) + S(`M${f(x + 34)} ${f(base - 88)}v8h5`, q(WOOD_D), 2.5);
  o += S(`M${f(x + 2)} ${f(base - 88)}V${f(base - 66)}`, q('#B9A07A'), 1.4);
  o += P(`M${f(x - 6)} ${f(base - 66)}L${f(x + 10)} ${f(base - 66)}L${f(x + 8)} ${f(base - 54)}L${f(x - 4)} ${f(base - 54)}Z`, q(WOOD), st(q(WOOD_D), 1.4));
  o += S(`M${f(x - 5)} ${f(base - 62)}H${f(x + 9)}`, q('#8A8F94'), 1.4);
  // stone drum (rim ellipse + stone courses)
  const top = base - 38;
  o += `<clipPath id="wd"><path d="M${f(x - 34)} ${f(top)}A34 8 0 0 0 ${f(x + 34)} ${f(top)}V${f(base - 4)}A34 8 0 0 1 ${f(x - 34)} ${f(base - 4)}Z"/></clipPath>`;
  o += P(`M${f(x - 34)} ${f(top)}A34 8 0 0 0 ${f(x + 34)} ${f(top)}V${f(base - 4)}A34 8 0 0 1 ${f(x - 34)} ${f(base - 4)}Z`, q(STONE));
  let stones = ''; const rr = rng(4);
  for (let row = 0; row < 4; row++) { const y = top + 2 + row * 9; for (let sx = x - 40 + (row % 2) * 9; sx < x + 34; sx += 17 + rr() * 3) stones += R(sx, y + 2, 15, 7, q(row % 2 ? STONE : lt(STONE, 0.12)), st(q(STONE_O), 1) + ' rx="3"'); }
  o += `<g clip-path="url(#wd)">${stones}${R(x + 8, top - 10, 30, 50, q(STONE_SH), ' opacity="0.45"')}</g>`;
  o += P(`M${f(x - 34)} ${f(top)}A34 8 0 0 0 ${f(x + 34)} ${f(top)}V${f(base - 4)}A34 8 0 0 1 ${f(x - 34)} ${f(base - 4)}Z`, 'none', st(q(STONE_O), 2));
  o += E(x, top, 34, 8, q(lt(STONE, 0.2)), st(q(STONE_O), 2)) + E(x, top + 1, 26, 5, q(m === 'winter' ? '#24394A' : '#4E7A80'));
  if (m !== 'winter') o += E(x - 6, top + 0.5, 10, 1.6, q(POOL_L), ' opacity="0.8"');
  // gable roof (wood with shingle lines)
  const rb = base - 100, ra = base - 128;
  o += P(`M${f(x - 44)} ${f(rb)}L${f(x)} ${f(ra)}L${f(x + 44)} ${f(rb)}L${f(x + 38)} ${f(rb + 6)}L${f(x)} ${f(ra + 8)}L${f(x - 38)} ${f(rb + 6)}Z`, q(WOOD), st(q(WOOD_D), 2));
  o += S(`M${f(x - 30)} ${f(rb - 2)}L${f(x - 8)} ${f(ra + 10)}M${f(x - 16)} ${f(rb - 6)}L${f(x - 2)} ${f(ra + 12)}M${f(x + 30)} ${f(rb - 2)}L${f(x + 8)} ${f(ra + 10)}M${f(x + 16)} ${f(rb - 6)}L${f(x + 2)} ${f(ra + 12)}`, q(WOOD_D), 1.3, ' opacity="0.7"');
  o += S(`M${f(x - 44)} ${f(rb)}L${f(x)} ${f(ra)}`, q(WOOD_L), 1.6, ' opacity="0.8"');
  // the lantern on the left eave (MID_LAMPS[2] ≈ its glass)
  o += S(`M${f(x - 40)} ${f(rb + 2)}L${f(x - 38)} ${f(rb + 8)}`, q(WOOD_D), 2);
  o += lantern(x - 38, rb + 2, m, lit);
  return o;
}
function reeds(x, base, n, m, seed) {
  const q = c => g8(c, m), r = rng(seed);
  let d = '', dd = '', heads = '';
  for (let i = 0; i < n; i++) {
    const rx = x + (r() - 0.5) * 34, h = 22 + r() * 30, bend = (r() - 0.5) * 10;
    const seg = `M${f(rx)} ${f(base)}Q${f(rx + bend * 0.3)} ${f(base - h * 0.6)} ${f(rx + bend)} ${f(base - h)}`; if (i % 2) dd += seg; else d += seg;
    if (i % 3 === 0) heads += R(rx + bend - 2, base - h - 2, 4.4, 10, q(CATTAIL), ' rx="2.2"');
  }
  return S(dd, q(REED_D), 2) + S(d, q(REED), 2.2) + heads;
}
function mid(m) {
  const q = c => g8(c, m), night = m === 'winter';
  const pool = night ? '#2E5C6A' : q(POOL), poolD = night ? '#234A58' : q(POOL_D), poolL = night ? '#5D8C9A' : q(POOL_L);
  const defs = lg('poolG', [[0, poolD, 1], [0.4, pool, 1], [1, mix(pool, poolL, 0.3), 1]]) +
    lg('bank', [[0, q(mix(SAND, SAND_D, 0.35)), 1], [0.45, q(SAND), 1], [1, GTOP(m), 1]]) +
    rg('tentLit', [[0, '#FFF4CF'], [0.6, LIT], [1, '#F2B25C']], ' cx="0.5" cy="0.8" r="0.75"') +
    rg('warm', [[0, LIT, 0.55], [0.5, LIT, 0.2], [1, LIT, 0]]);
  let o = '';
  // --- back palms behind the pool (hazier, shorter), crowns y ≈ 70–110
  for (const [px, h, ln] of [[810, 150, -14], [905, 176, 18], [1010, 160, -10], [610, 150, 12], [700, 168, -16]]) o += wrap(z => palm(z, 236, h, ln, m, { haze: 0.28, w: 12, noDates: true }), px, 90, 90);
  // --- the oasis pool (x 730–1070) with a wet-sand rim
  const PL = 728, PR = 1072, PY = 246;
  o += P(`M${PL - 14} ${PY + 6}Q${PL - 6} ${PY - 22} ${f((PL + PR) / 2)} ${PY - 22}Q${PR + 6} ${PY - 22} ${PR + 14} ${PY + 6}Z`, q(mix(SAND_D, '#A9885A', 0.25)));
  const poolD2 = `M${PL} ${PY + 8}Q${PL + 4} ${PY - 17} ${f((PL + PR) / 2)} ${PY - 18}Q${PR - 4} ${PY - 17} ${PR} ${PY + 8}Z`;
  o += P(poolD2, 'url(#poolG)');
  o += `<clipPath id="pc"><path d="${poolD2}"/></clipPath><g clip-path="url(#pc)">`;
  // reflections of the back palms (soft dark streaks), ripples, glints
  for (const px of [810, 905, 1010]) o += R(px - 14, PY - 16, 28, 26, night ? '#1C3A48' : q(dk(POOL, 0.25)), ' opacity="0.25"');
  const r2 = rng(5); let rip = '';
  for (let i = 0; i < 16; i++) { const rx = PL + 20 + r2() * (PR - PL - 60), ry = PY - 10 + r2() * 18, rw = 14 + r2() * 30; rip += `M${f(rx)} ${f(ry)}h${f(rw)}`; }
  o += S(rip, poolL, 2, ` opacity="${night ? 0.5 : 0.85}"`);
  if (night) o += S('M960 232h52M948 239h76M962 246h48M970 252h30', '#F4EED8', 2.2, ' opacity="0.6"');   // the moon on the water
  if (m === 'summer') for (const [gx, gy] of [[800, 236], [890, 244], [1000, 238], [1040, 248]]) o += P(`M${gx} ${gy - 5}L${gx + 1.2} ${gy - 1.2}L${gx + 5} ${gy}L${gx + 1.2} ${gy + 1.2}L${gx} ${gy + 5}L${gx - 1.2} ${gy + 1.2}L${gx - 5} ${gy}L${gx - 1.2} ${gy - 1.2}Z`, '#FFFFFF', ' opacity="0.9"');
  if (m === 'autumn') o += S('M820 236h60M840 243h70', '#FFE6B8', 2.2, ' opacity="0.6"');
  o += '</g>';
  // lily pads (+ a lotus in spring)
  for (const [lx, ly, s] of [[790, 250, 1], [826, 241, 0.8], [1018, 252, 1.1], [968, 240, 0.7]]) {
    o += P(`M${f(lx)} ${f(ly)}L${f(lx + 9 * s)} ${f(ly - 2 * s)}A${f(10 * s)} ${f(3.6 * s)} 0 1 1 ${f(lx + 9 * s)} ${f(ly + 1.6 * s)}Z`, night ? '#3E6A5A' : q('#86B676'), st(night ? '#2E5248' : q('#5E8E54'), 1));
    if (m === 'spring' && s >= 1) o += E(lx - 2, ly - 3, 3.6, 2.6, q(BLOOM[0])) + E(lx + 1, ly - 4, 2.6, 2.4, q(BLOOM[2])) + C(lx - 0.5, ly - 4, 1.2, q('#F2D98E'));
  }
  o += reeds(742, 256, 12, m, 3) + reeds(1062, 256, 10, m, 8) + reeds(880, 262, 5, m, 11);
  // --- the sand bank in front (from y ≈ 262) to the base, matching the ground tile's top row at y 290+
  const bank = []; for (let bx = -10; bx <= W + 10; bx += 20) bank.push([bx, 262 + 3 * Math.sin(bx * Math.PI * 2 / 400) + 2 * Math.sin(bx * Math.PI * 2 / 300 + 1)]);
  o += P(poly([...bank, [W + 10, 300], [-10, 300]]), 'url(#bank)');
  o += S(line(bank), q(SAND_L), 2, ' opacity="0.7"');
  // the bank's soft wind ripples
  let rp = ''; const r5 = rng(17);
  for (let i = 0; i < 18; i++) { const x = r5() * W, y = 270 + r5() * 18, l = 24 + r5() * 50; rp += wrap(z => `M${f(z)} ${f(y)}q${f(l / 2)} -3 ${f(l)} 0`, x, 0, l); }
  o += S(rp, q(SAND_D), 1.6, ' opacity="0.6"');
  // --- the front palms (bases on the bank) — some cast shadow pools
  const FRONT = [[60, 286, 210, 22], [236, 284, 190, -20], [520, 284, 200, 16], [1188, 286, 196, -18]];
  for (const [px, b, h, ln] of FRONT) o += wrap(z => E(z + ln + 10, 289, 56, 6, q('#C9A876'), ' opacity="0.35"'), px, 70, 90);
  // --- the camel resting right of the pool (x 1135)
  o += wrap(z => camel(z, 288, m), 1135, 84, 60);
  // --- the striped tent (x 150), the tent lantern post (MID_LAMPS[1]: x 40) and the well (x 330)
  for (const [px, b, h, ln] of FRONT.slice(0, 2)) o += wrap(z => palm(z, b, h, ln, m), px, 110, 110);
  o += tent(150, 290, m, night);
  o += lanternPost(28, 290, m, night);
  o += well(330, 290, m, night);
  // --- desert plants: a saguaro (x 440), barrels, agaves; autumn tumbleweed
  o += saguaro(440, 288, 92, m);
  o += wrap(z => palm(z, FRONT[2][1], FRONT[2][2], FRONT[2][3], m), FRONT[2][0], 110, 110);
  o += barrel(470, 290, 11, m) + barrel(640, 288, 9, m) + barrel(392, 291, 8, m);
  o += agave(600, 290, 16, m) + agave(1070, 290, 13, m) + wrap(z => agave(z, 291, 14, m), 8, 30, 30);
  o += wrap(z => palm(z, FRONT[3][1], FRONT[3][2], FRONT[3][3], m), FRONT[3][0], 110, 110);
  o += saguaro(700, 286, 64, m);
  if (m === 'autumn') o += tumbleweed(272, 291, 10, m) + tumbleweed(1000, 289, 9, m) + tumbleweed(560, 290, 8, m) + tumbleweed(380, 292, 7, m);
  // --- winter: warm glows (the lit tent door, the lanterns)
  if (night) {
    o += E(150, 266, 70, 34, 'url(#warm)');
    for (const L of MID_LAMPS.slice(1)) o += wrap(z => C(z, L.y, 24, 'url(#warm)'), L.x, 26, 26);
  }
  return svg(W, 300, o, defs, `desert oasis ${m}`);
}

// =====================================================================================================
// GROUND: warm sand (0 0 1200 260)
// =====================================================================================================
function ground(m) {
  const q = c => g8(c, m), night = m === 'winter';
  const defs = lg('gs', [[0, GTOP(m), 1], [0.55, q(mix(SAND, SAND_D, 0.4)), 1], [1, ROAD[m], 1]]);
  let o = R(0, 0, W, 260, 'url(#gs)') + R(0, 232, W, 28, ROAD[m]);
  // soft palm-shadow pools near the back (scalloped frond edges)
  for (const [x, y, rx] of [[170, 26, 110], [610, 18, 90], [980, 30, 120]]) o += wrap(z => {
    let d = `M${f(z - rx)} ${f(y)}`; for (let k = 0; k < 8; k++) { const a = Math.PI + k * Math.PI / 8; d += `Q${f(z + Math.cos(a + Math.PI / 16) * rx * 1.08)} ${f(y + Math.sin(a + Math.PI / 16) * 16)} ${f(z + Math.cos(a + Math.PI / 8) * rx)} ${f(y + Math.sin(a + Math.PI / 8) * 13)}`; }
    d += `Q${f(z)} ${f(y + 22)} ${f(z - rx)} ${f(y)}Z`;
    return P(d, q('#C9A876'), ' opacity="0.28"');
  }, x, rx + 10, rx + 10);
  // wind ripples: periodic wavy lines (P | 1200) as partial segments, a light crest over a soft trough line
  const r = rng(99);
  let crest = '', trough = '';
  for (let i = 0; i < 46; i++) {
    const y0 = 14 + r() * 236, x0 = r() * W, len = 120 + r() * 260, amp = 2 + y0 * 0.012, per = [200, 240, 300, 400][i % 4], ph = r() * 6.28;
    const seg = z => { let d = ''; for (let x = 0; x <= len; x += 10) { const X = z + x, Y = y0 + amp * Math.sin(2 * Math.PI * (x0 + x) / per + ph) - 1.5 * Math.sin(Math.PI * x / len); d += (x ? 'L' : 'M') + f(X) + ' ' + f(Y); } return d; };
    crest += wrap(seg, x0, 0, len);
    trough += wrap(z => seg(z).replace(/(-?\d+(\.\d+)?) (-?\d+(\.\d+)?)/g, (s, a, _, b) => a + ' ' + f(+b + 2.2 + y0 * 0.008)), x0, 0, len);
  }
  o += S(trough, q(mix(SAND_D, '#B08A56', 0.5)), 1.8, ' opacity="0.55"') + S(crest, q(lt(SAND_L, 0.3)), 2, ' opacity="0.9"');
  // pebbles (warm greys / terracotta, with a highlight)
  const PEB = ['#C9B596', '#B7A389', '#D2A382', '#BFB2A0'];
  for (let i = 0; i < 26; i++) {
    const x = r() * W, y = 16 + r() * 236, s = 2.6 + y * 0.022 + r() * 2.5, c = PEB[i % 4];
    o += wrap(z => E(z + 1, y + s * 0.5, s * 1.35, s * 0.35, q('#B8996A'), ' opacity="0.35"') + E(z, y, s * 1.25, s * 0.82, q(c), st(q(dk(c, 0.28)), 1.2)) + E(z - s * 0.4, y - s * 0.3, s * 0.45, s * 0.22, '#FFFFFF', ` opacity="${night ? 0.12 : 0.45}"`), x, s * 2, s * 2);
  }
  // dry grass tufts (more in autumn)
  let tuft = ''; const nT = m === 'autumn' ? 30 : 16;
  for (let i = 0; i < nT; i++) { const x = r() * W, y = 18 + r() * 230, s = 3 + y * 0.03; tuft += wrap(z => `M${f(z - s)} ${f(y)}Q${f(z - s * 0.8)} ${f(y - s * 1.2)} ${f(z - s * 1.3)} ${f(y - s * 2)}M${f(z)} ${f(y)}Q${f(z + s * 0.1)} ${f(y - s * 1.6)} ${f(z + s * 0.3)} ${f(y - s * 2.4)}M${f(z + s * 0.6)} ${f(y)}Q${f(z + s)} ${f(y - s * 1.1)} ${f(z + s * 1.6)} ${f(y - s * 1.7)}`, x, s * 2, s * 2); }
  o += S(tuft, q(m === 'autumn' ? '#C29A5C' : m === 'spring' ? '#9DB070' : '#B5A066'), 1.6, ' opacity="0.85"');
  // little desert flowers: spring lots (pink / white / lilac), summer a few, autumn / winter none
  const nF = m === 'spring' ? 30 : m === 'summer' ? 8 : 0, FL = ['#F6B3C8', '#FFF6EC', '#DCC8EC'];
  for (let i = 0; i < 30; i++) {
    const x = r() * W, y = 16 + r() * 230, s = 1.8 + y * 0.012, col = FL[i % 3];
    if (i >= nF) continue;
    o += wrap(z => { let fl = S(`M${f(z)} ${f(y + s * 0.6)}l${f(s * 0.3)} ${f(s * 2)}`, q('#8FAA6A'), 1.1); for (let k = 0; k < 5; k++) { const a = k * 2 * Math.PI / 5; fl += C(z + Math.cos(a) * s, y + Math.sin(a) * s * 0.8, s * 0.8, q(col)); } return fl + C(z, y, s * 0.5, q('#EAC86E')); }, x, s * 2, s * 2);
  }
  // autumn: a fallen date or two; winter: a faint frost glitter
  if (m === 'autumn') for (let i = 0; i < 6; i++) { const x = r() * W, y = 30 + r() * 200; o += wrap(z => E(z, y, 3, 2.2, q('#B06E3C'), st(q('#7E4A26'), 0.8)), x, 4, 4); }
  if (night) { let fr = ''; for (let i = 0; i < 40; i++) { const x = r() * W, y = 6 + r() * 220; fr += wrap(z => C(z, y, 0.9 + r() * 0.6, '#E6ECFF'), x, 2, 2); } o += `<g opacity="0.45">${fr}</g>`; }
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
function moon() {
  const d = rg('mh', [[0, '#FFF6DA', 0.5], [0.55, '#E8E6F4', 0.16], [1, '#E8E6F4', 0]]) +
    rg('mc', [[0, '#FFFBEC'], [0.75, '#F5EED6'], [1, '#E6DDBF']], ' cx="0.4" cy="0.36" r="0.75"');
  let o = C(80, 80, 80, 'url(#mh)');
  o += C(80, 80, 44, 'url(#mc)', st('#D9CFB0', 3.5));
  o += C(66, 92, 8, '#E9E0C4') + C(96, 66, 6, '#E9E0C4') + C(94, 100, 4.5, '#E9E0C4') + C(70, 64, 3.5, '#E9E0C4');
  o += P('M60 52A34 34 0 0 0 48 80', 'none', ' stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" opacity="0.75"');
  return svg(160, 160, o, d);
}
// desert clouds: long, flat-bottomed and wispy (fewer round puffs than a meadow cloud)
function cloud(v) {
  const blobs = v === 'a'
    ? [[92, 98, 30], [140, 84, 40], [196, 90, 32], [244, 102, 22], [56, 108, 18]]
    : [[74, 104, 22], [116, 92, 32], [168, 82, 38], [222, 96, 28], [266, 108, 16]];
  let d = ''; for (const [x, y, r] of blobs) d += `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
  let o = `<g transform="translate(0 3)" opacity="0.85">${P(d, '#DCE4EC')}${R(24, 100, 272, 22, '#DCE4EC', ' rx="11"')}</g>`;
  o += P(d, '#FFFFFF') + R(24, 100, 272, 22, '#FFFFFF', ' rx="11"');
  o += R(36, 112, 248, 9, '#EEF2F6', ' rx="4.5"');
  o += S('M10 128h70M240 130h64', '#FFFFFF', 4, ' opacity="0.7"');
  o += E(blobs[1][0] - 10, blobs[1][1] - 16, 16, 8, '#FFFFFF');
  return svg(320, 140, o);
}
function glow() {
  return svg(256, 256, C(128, 128, 128, 'url(#g)'), rg('g', [[0, '#FFE6A8', 0.9], [0.25, '#FFD98A', 0.55], [0.6, '#FFD98A', 0.18], [1, '#FFD98A', 0]]));
}

// =====================================================================================================
// particles (32 x 32)
// =====================================================================================================
const particles = {
  // the hoopoe's feather (world 'pigeonTap'): black-and-white barred with a peach-cinnamon base
  feather: () => svg(32, 32, `<g transform="rotate(-30 16 16)"><clipPath id="fc"><path d="M16 3Q24 10 22 20Q20 27 16 30Q12 27 10 20Q8 10 16 3Z"/></clipPath>${P('M16 3Q24 10 22 20Q20 27 16 30Q12 27 10 20Q8 10 16 3Z', '#FBF6EE')}<g clip-path="url(#fc)">${R(4, 2, 24, 4.5, '#3A3230')}${R(4, 10, 24, 4, '#3A3230')}${R(4, 17.5, 24, 3.5, '#3A3230')}${R(4, 24, 24, 8, '#E2A77A')}</g>${P('M16 3Q24 10 22 20Q20 27 16 30Q12 27 10 20Q8 10 16 3Z', 'none', st('#5A4636', 1.4))}${S('M16 6V31', '#5A4636', 1.4)}</g>`),
  // spring: a pink-white desert-flower petal
  petal: () => svg(32, 32, `<g transform="rotate(-20 16 16)">${P('M16 29Q5 23 6 13Q7 5 12.5 3.5L16 8L19.5 3.5Q25 5 26 13Q27 23 16 29Z', '#FCE6EE', st('#E6A8BE', 1.8))}${P('M16 26Q9.5 21.5 10.5 14Q11.5 9 14 8L16 10.5Z', '#FFFFFF', ' opacity="0.9"')}${S('M16 12V24', '#EEC0D0', 1.3)}</g>`),
  // spring: a tiny pale butterfly (cream wings with a lilac blush), wings slightly raised
  butterfly: () => svg(32, 32, P('M15 15Q9 4 4 7Q1 12 7 16Q2 21 7 25Q11 26 15 18Z', '#FFF3DC', st('#C8A9C9', 1.4)) + P('M17 15Q23 4 28 7Q31 12 25 16Q30 21 25 25Q21 26 17 18Z', '#F8E6F0', st('#C8A9C9', 1.4)) +
    E(8, 11, 2.2, 1.6, '#E6C6E4') + E(24, 11, 2.2, 1.6, '#E6C6E4') + E(16, 17, 1.6, 6, '#7C6260') + S('M15.5 11Q14 7 12 6M16.5 11Q18 7 20 6', '#7C6260', 1)),
  // autumn: dry palm-leaf bits (a straw-gold frond piece with leaflets, a tan one)
  leaf_a: () => svg(32, 32, `<g transform="rotate(-30 16 16)">${S('M4 16Q16 12 29 15', '#B88B4A', 2.2)}${S('M8 15L5 9M12 14L10 7M16 13.5L15 6.5M20 13.5L20 7M24 14L25 8.5M8 16L6 22M12 15.5L11 23M16 15L16 23.5M20 15L21 23M24 15.5L26 21', '#D9B26E', 2.4)}${S('M4 16Q16 12 29 15', '#9E7438', 1.2)}</g>`),
  leaf_b: () => svg(32, 32, `<g transform="rotate(20 16 16)">${P('M5 17Q15 9 28 12Q18 15 5 17Z', '#CDA56A', st('#94703E', 1.4))}${P('M5 17Q15 16 27 19Q16 22 5 17Z', '#BE9258', st('#94703E', 1.4))}${S('M5 17Q16 14 28 14', '#94703E', 1.2)}</g>`),
  // winter: a slow little snowflake (six soft arms)
  snowflake: () => { let d = ''; for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, c = Math.cos(a), s = Math.sin(a); d += `M16 16L${f(16 + c * 12)} ${f(16 + s * 12)}M${f(16 + c * 7)} ${f(16 + s * 7)}L${f(16 + c * 7 + Math.cos(a + 0.8) * 4)} ${f(16 + s * 7 + Math.sin(a + 0.8) * 4)}M${f(16 + c * 7)} ${f(16 + s * 7)}L${f(16 + c * 7 + Math.cos(a - 0.8) * 4)} ${f(16 + s * 7 + Math.sin(a - 0.8) * 4)}`; }
    return svg(32, 32, C(16, 16, 15, 'url(#sf)') + S(d, '#FFFFFF', 2.2) + C(16, 16, 2.4, '#FFFFFF'), rg('sf', [[0, '#FFFFFF', 0.45], [1, '#DDE6FF', 0]])); },
  // autumn: a sand wisp (a soft streak of blown sand, long and faint)
  wisp: () => svg(32, 32, P('M1 18Q10 13 20 15Q27 16 31 13Q27 18 19 19Q9 20 1 18Z', 'url(#wg)') + S('M4 17Q13 14 22 16', '#FFF1D2', 1, ' opacity="0.7"'),
    lg('wg', [[0, '#E8CB94', 0], [0.4, '#E8CB94', 0.8], [1, '#F3DFB8', 0.2]], ' x1="0" y1="0" x2="1" y2="0"')),
  // summer: heat-shimmer mote (a soft warm-white blob)
  mote: () => svg(32, 32, C(16, 16, 15, 'url(#mg)'), rg('mg', [[0, '#FFFFFF', 0.85], [0.45, '#FFF8E8', 0.4], [1, '#FFF8E8', 0]])),
  // sun glint / sparkle (4-point, white-gold)
  sparkle: () => svg(32, 32, C(16, 16, 15, 'url(#kg)') + P('M16 2Q17.4 14.6 30 16Q17.4 17.4 16 30Q14.6 17.4 2 16Q14.6 14.6 16 2Z', '#FFFCEE') + C(16, 16, 2.6, '#FFFFFF'),
    rg('kg', [[0, '#FFF6D0', 0.7], [0.4, '#FFF0C0', 0.25], [1, '#FFF0C0', 0]])),
  // droplet sparkle (world 'dust' = water droplet sparkles): a soft aqua droplet with a white shine + a tiny twinkle
  dust: () => svg(32, 32, C(16, 17, 15, 'url(#dg)') + P('M16 6Q22 14 22 19A6 6 0 0 1 10 19Q10 14 16 6Z', '#CFF4F8', st('#8FD6E2', 1.4)) + E(13.6, 18, 1.8, 3, '#FFFFFF', ' opacity="0.95"') +
    P('M26 4L26.8 7.2L30 8L26.8 8.8L26 12L25.2 8.8L22 8L25.2 7.2Z', '#FFFFFF'),
    rg('dg', [[0, '#E6FBFF', 0.75], [0.5, '#BFEFF5', 0.3], [1, '#BFEFF5', 0]])),
};

module.exports = { MOODS, SKY, SKY_LILAC, ROAD, GROUND_LINE, MID_BASE, MID_LAMPS, LIT };
if (require.main === module) {
  const out = (rel, s) => { fs.writeFileSync(path.join(A, rel), s); };
  for (const m of MOODS) { out(`env/far_${m}.svg`, far(m)); out(`env/mid_${m}.svg`, mid(m)); out(`env/ground_${m}.svg`, ground(m)); }
  out('env/sun.svg', sun()); out('env/moon.svg', moon()); out('env/cloud_a.svg', cloud('a')); out('env/cloud_b.svg', cloud('b')); out('env/glow.svg', glow());
  for (const [k, fn] of Object.entries(particles)) out(`particles/${k}.svg`, fn());
  console.log('wrote env + particles to', A);
  console.log('ROAD', JSON.stringify(ROAD));
}
