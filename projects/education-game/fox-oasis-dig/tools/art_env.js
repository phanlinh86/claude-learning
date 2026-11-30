// Sasa's Oasis Dig: golden-desert + palm-oasis environment and particle art generator (100 % original, hand-laid
// flat-cartoon SVG). Writes game/assets/default/env/{far,mid,ground}_{spring,summer,autumn,winter}.svg,
// env/{sun,moon,cloud_a,cloud_b}.svg and game/assets/default/particles/{snow,sand,dust,petal,fluff,leaf_a,leaf_b,sparkle,
// star,mote,confetti_a,confetti_b,dot,feather,drop}.svg. Any other env / particle file is deleted.
// Usage: node tools/art_env.js        Preview scenes + seam proof + recipe: node tools/env_scenes.js      (DESIGN §4.3)
//
// Tiling: every layer is 1200 wide. Height fields are sums of periodic bumps whose distance is measured modulo 1200,
// and every prop that crosses x = 0 / 1200 is drawn twice (at x and x -/+ 1200), so both edges match pixel for pixel.
// Colour rule (DESIGN §3): calm, a bit desaturated, yellower / greyer than the answer colours; palms muted olive; water
// turquoise (lighter / greener than answer blue). The dig-site sand is a touch darker than the code-drawn dunes
// (#F0DCAE; night #B7A9C4) so the dunes separate from the ground.
//
// Layer anchors (see env_scenes.js envLayout() for the screen maths):
//   far    0 0 1200 720 : far mesa (FAR_ANCHOR = its flat top), a rock arch, buttes, the flat desert floor whose line
//                         FAR_HORIZON = 586 is where the heat shimmer sits, back dunes, front dunes down to FAR_BASE = 690
//                         (lands on the dig-site horizon sandY) and below. Transparent above the rocks.
//   mid    0 0 1200 300 : the palm oasis: a back dune ridge, date palms, a sandstone dome house + wall, a sand bank with
//                         the calm POOL (MID_POOL, centre of the tile's left half), reeds, rocks; bases on MID_BASE = 290.
//   ground 0 0 1200 260 : the sandy dig site. Transparent above a soft edge (y ≈ 14…36); GROUND_LINE = 30 = horizon;
//                         the sand fades to GROUND_BOTTOM[m] at the bottom row (render fills below).
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const W = 1200;
const MOODS = ['spring', 'summer', 'autumn', 'winter'];
const FAR_BASE = 690, MID_BASE = 290, GROUND_LINE = 30, FAR_HORIZON = 586;
const FAR_ANCHOR = { x: 268, y: 372 };   // the mesa's flat top = highest far pixel (far-tile coords)
const MID_POOL = { x: 540, y: 260, rx: 150, ry: 15 };   // the oasis pool in mid-tile coords (centre + radii)
const f = n => (Math.round(n * 10) / 10).toString();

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
const line = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L');
const stops = s => s.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a !== 1 ? ` stop-opacity="${a}"` : ''}/>`).join('');
const rg = (id, s, extra = '') => `<radialGradient id="${id}"${extra}>${stops(s)}</radialGradient>`;
const lg = (id, s, extra = '') => `<linearGradient id="${id}"${extra}>${stops(s)}</linearGradient>`;
const V = ' x1="0" y1="0" x2="0" y2="1"';
function svg(w, h, body, defs = '', comment = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${comment ? `<!-- ${comment} -->` : ''}${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
}
// draw fn(x) once, plus a wrapped copy if it crosses an edge (half = half width of the thing)
const both = (fn, x, half) => fn(x) + (x + half > W ? fn(x - W) : '') + (x - half < 0 ? fn(x + W) : '');
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const sd = (x, c) => { let d = (x - c) % W; if (d > W / 2) d -= W; if (d < -W / 2) d += W; return d; };   // signed periodic
// periodic dune field: base + Σ h·bump; bump = [c, h, wl, wr] (asymmetric gaussian: gentle windward left, steeper lee right)
const dunes = (bumps, base) => x => base + bumps.reduce((s, [c, h, wl, wr]) => { const d = sd(x, c), w = d < 0 ? wl : (wr || wl); return s + h * Math.exp(-(d / w) * (d / w)); }, 0);
const fillUnder = (y, yb, step = 4) => { const p = [[0, yb]]; for (let x = 0; x <= W; x += step) p.push([x, y(x)]); p.push([W, yb]); return poly(p); };
const edge = (y, dy = 0, step = 4) => { const p = []; for (let x = 0; x <= W; x += step) p.push([x, y(x) + dy]); return line(p); };

// ---------------- palettes ----------------
// sky gradient stops per mood (render paints them from y 0 to the dig-site horizon sandY; below that, the last stop)
const SKY = {
  spring: [[0, '#BFE6F2'], [1, '#F3F1DE']],
  summer: [[0, '#8FD0F0'], [1, '#F7E9C4']],
  autumn: [[0, '#C9AFC9'], [0.45, '#F2C48F'], [1, '#F8E3C4']],
  winter: [[0, '#1C2450'], [1, '#3A4A7A']],
};
// dig-site sand near the horizon and its bottom colour (fill below the tile)
const SAND = { spring: '#E9D3A2', summer: '#EDD29C', autumn: '#E6CB9C', winter: '#9C90B0' };
const GROUND_BOTTOM = { spring: '#DDC291', summer: '#E2C38C', autumn: '#D9BA8C', winter: '#857A9C' };
// mood grading: base colours mixed toward TINT[m] by t, then far things hazed toward HAZE[m]
const TINT = { spring: ['#F4F2E4', 0.06], summer: ['#FFE9B8', 0.06], autumn: ['#C08A80', 0.12], winter: ['#3B4690', 0.5] };
const HAZE = { spring: '#EEEBD6', summer: '#F4E4C0', autumn: '#F2D5B4', winter: '#414E80' };
const RIM = { spring: '#FFF8E6', summer: '#FFF6DC', autumn: '#FFE4C4', winter: '#D9D3EE' };
const tone = (m, c, haze = 0) => mix(mix(c, TINT[m][0], TINT[m][1]), HAZE[m], haze);
const dk = (c, t = 0.3) => mix(c, '#3A2A22', t), lt = (c, t = 0.3) => mix(c, '#FFFFFF', t);
// base colours, all muted
const BASE = {
  dune: '#EBD39E', duneShade: '#D3AF77', duneDeep: '#C49C66',
  rock: '#C99A74', rockBand: '#B8876A', rockShade: '#A5775E', rockLight: '#E0B994',
  stone: '#E1C291', stoneShade: '#C49F6E', stoneOl: '#94714B', door: '#6E5038',
  palm: '#8DB26B', palmDk: '#5E8C4A', trunk: '#A8794D', trunkDk: '#7E5636',
  water: '#8FD6DF', waterMid: '#55B3C4', waterDeep: '#2F8095', foam: '#F4FCFD', wet: '#C8A673',
  pebble: '#B89C7E', pebbleShade: '#98806A', reed: '#9AAE6E', cattail: '#8E6A48',
  lilac: '#B9A6C9', cream: '#F3EBD3', coral: '#E7A89A', date: '#A9653B', dateDk: '#7F4528',
};
const LIT = '#F6D48A';   // lantern-lit windows (winter)

// =====================================================================================================
// FAR (0 0 1200 720), bottom anchored
// =====================================================================================================
// a sandstone mesa / butte: flat top, steep cliffs, talus skirt, strata bands, shaded right face, rim-lit top
function mesa(m, x, top, hw, base, haze, id) {
  const rk = tone(m, BASE.rock, haze), band = tone(m, BASE.rockBand, haze), sh = tone(m, BASE.rockShade, haze), li = tone(m, BASE.rockLight, haze);
  const ol = tone(m, mix(BASE.rockShade, '#6B4A3A', 0.3), haze);
  const h = base - top;
  const pts = [[x - hw * 1.7, base], [x - hw * 1.38, base - h * 0.16], [x - hw * 1.12, base - h * 0.42], [x - hw * 1.04, top + h * 0.22], [x - hw * 1.0, top + 8],
    [x - hw * 0.93, top + 1], [x - hw * 0.4, top - 2], [x + hw * 0.5, top], [x + hw * 0.92, top + 3], [x + hw * 1.0, top + 12], [x + hw * 1.05, top + h * 0.3],
    [x + hw * 1.16, base - h * 0.38], [x + hw * 1.45, base - h * 0.12], [x + hw * 1.8, base]];
  const d = poly(pts);
  let o = `<clipPath id="${id}"><path d="${d}"/></clipPath>`;
  let s = P(d, rk, OL(ol, 2.2));
  let g = '';
  // strata bands
  for (let k = 0; k < 4; k++) { const y0 = top + 16 + k * h * 0.16, hh = 6 + (k % 2) * 5; g += R(x - hw * 2, y0, hw * 4, hh, band, ' opacity="0.45"'); }
  // shaded right face (cliff) + talus shade
  g += P(poly([[x + hw * 0.62, top], [x + hw * 2, top], [x + hw * 2, base], [x + hw * 0.95, base], [x + hw * 0.72, base - h * 0.4]]), sh, ' opacity="0.7"');
  // vertical cracks (erosion gullies)
  let cr = '';
  for (const u of [-0.7, -0.35, 0.1, 0.45]) cr += `M${f(x + u * hw)} ${f(top + 6)}l${f(2)} ${f(h * 0.22)}l${f(-3)} ${f(h * 0.18)}`;
  g += S(cr, sh, 1.6, ' opacity="0.25"');
  s += `<g clip-path="url(#${id})">${g}</g>`;
  s += S(`M${f(x - hw * 0.95)} ${f(top + 2)}L${f(x + hw * 0.6)} ${f(top + 0.5)}`, li, 3, ' opacity="0.85"');
  return { defs: o, s };
}
// a natural rock arch (fin with a hole showing the sky through)
function arch(m, x, top, base, haze) {
  const rk = tone(m, BASE.rock, haze), sh = tone(m, BASE.rockShade, haze), li = tone(m, BASE.rockLight, haze), band = tone(m, BASE.rockBand, haze);
  const ol = tone(m, mix(BASE.rockShade, '#6B4A3A', 0.3), haze);
  const outer = `M${f(x - 128)} ${f(base)}Q${f(x - 112)} ${f(base - 40)} ${f(x - 104)} ${f(top + 60)}Q${f(x - 100)} ${f(top + 6)} ${f(x - 48)} ${f(top)}L${f(x + 46)} ${f(top - 3)}Q${f(x + 100)} ${f(top + 4)} ${f(x + 106)} ${f(top + 58)}Q${f(x + 112)} ${f(base - 40)} ${f(x + 136)} ${f(base)}Z`;
  const hole = `M${f(x - 62)} ${f(base + 1)}L${f(x - 62)} ${f(top + 96)}Q${f(x - 56)} ${f(top + 40)} ${f(x + 2)} ${f(top + 38)}Q${f(x + 58)} ${f(top + 40)} ${f(x + 64)} ${f(top + 96)}L${f(x + 64)} ${f(base + 1)}Z`;
  let s = P(outer + hole, rk, OL(ol, 2.2) + ' fill-rule="evenodd"');
  s += P(`M${f(x + 46)} ${f(top - 3)}Q${f(x + 100)} ${f(top + 4)} ${f(x + 106)} ${f(top + 58)}Q${f(x + 112)} ${f(base - 40)} ${f(x + 136)} ${f(base)}L${f(x + 64)} ${f(base)}L${f(x + 64)} ${f(top + 96)}Q${f(x + 60)} ${f(top + 54)} ${f(x + 36)} ${f(top + 42)}Z`, sh, ' opacity="0.7"');
  s += S(`M${f(x - 100)} ${f(top + 22)}L${f(x - 62)} ${f(top + 21)}M${f(x - 104)} ${f(top + 70)}L${f(x - 64)} ${f(top + 68)}M${f(x + 66)} ${f(top + 70)}L${f(x + 104)} ${f(top + 72)}`, band, 4, ' opacity="0.6"');
  s += S(`M${f(x - 94)} ${f(top + 8)}Q${f(x - 70)} ${f(top + 1)} ${f(x + 30)} ${f(top - 1)}`, li, 3, ' opacity="0.85"');
  return s;
}
// one dune range: lit body, lee-side shadow per crest, soft rim light, a few ripple strokes
function duneRange(m, crests, base, haze, id, rnd, yb = 720) {
  const y = dunes(crests, base);
  const lit = tone(m, BASE.dune, haze), shade = tone(m, BASE.duneShade, haze), deep = tone(m, BASE.duneDeep, haze);
  let defs = `<clipPath id="${id}"><path d="${fillUnder(y, yb)}"/></clipPath>`;
  defs += lg(id + 'g', [[0, lit], [1, mix(lit, deep, 0.35)]], V);
  let o = P(fillUnder(y, yb), `url(#${id}g)`);
  let g = '';
  for (const [c, h, wl, wr] of crests) {
    if (h > -14) continue;
    const ww = wr || wl, cy = y(c);
    // lee shadow: from the crest down the right slope, the boundary curving back down-left
    g += both(xx => P(`M${f(xx + 1)} ${f(cy)}Q${f(xx + ww * 0.7)} ${f(y(c + ww * 0.7))} ${f(xx + ww * 1.7)} ${f(y(c + ww * 1.7) + 2)}L${f(xx + ww * 1.2)} ${f(yb)}L${f(xx - ww * 0.15)} ${f(yb)}Q${f(xx - wl * 0.1)} ${f(cy + (yb - cy) * 0.35)} ${f(xx + 1)} ${f(cy)}Z`, shade), c, Math.max(wl, ww * 1.8));
  }
  // ripples on the lit faces
  let rp = '';
  for (let i = 0; i < 16; i++) { const x = rnd() * W, yy = y(x) + 8 + rnd() * 30, l = 24 + rnd() * 40; rp += both(xx => `M${f(xx - l / 2)} ${f(yy)}Q${f(xx)} ${f(yy - 4)} ${f(xx + l / 2)} ${f(yy + 1)}`, x, l / 2 + 2); }
  g += S(rp, deep, 1.6, ' opacity="0.35"');
  o += `<g clip-path="url(#${id})"><g opacity="${m === 'winter' ? 0.75 : 0.6}">${g}</g></g>`;
  o += S(edge(y, 1.6), RIM[m], 2.4, ` opacity="${m === 'winter' ? 0.7 : 0.75}"`);
  return { o, defs, y };
}
// a tiny far caravan: camels in a line (muted silhouettes)
function caravan(x, y, col, s = 1) {
  let o = '';
  const camel = (cx, cy) => {
    let d = `M${f(cx - 9 * s)} ${f(cy - 9 * s)}Q${f(cx - 6 * s)} ${f(cy - 17 * s)} ${f(cx - 1 * s)} ${f(cy - 13 * s)}Q${f(cx + 3 * s)} ${f(cy - 18 * s)} ${f(cx + 7 * s)} ${f(cy - 11 * s)}`;
    d += `Q${f(cx + 10 * s)} ${f(cy - 13 * s)} ${f(cx + 11 * s)} ${f(cy - 18 * s)}L${f(cx + 14 * s)} ${f(cy - 18 * s)}L${f(cx + 13 * s)} ${f(cy - 15 * s)}Q${f(cx + 11 * s)} ${f(cy - 8 * s)} ${f(cx + 6 * s)} ${f(cy - 6 * s)}Q${f(cx)} ${f(cy - 5 * s)} ${f(cx - 9 * s)} ${f(cy - 7 * s)}Z`;
    return P(d, col) + S(`M${f(cx - 7 * s)} ${f(cy - 7 * s)}L${f(cx - 8 * s)} ${f(cy)}M${f(cx - 4 * s)} ${f(cy - 6 * s)}L${f(cx - 3 * s)} ${f(cy)}M${f(cx + 3 * s)} ${f(cy - 6 * s)}L${f(cx + 2 * s)} ${f(cy)}M${f(cx + 6 * s)} ${f(cy - 7 * s)}L${f(cx + 7 * s)} ${f(cy)}`, col, 1.3 * s);
  };
  o += camel(x, y) + camel(x + 30 * s, y + 1) + camel(x + 60 * s, y + 2);
  o += C(x + 84 * s, y - 13 * s, 2.4 * s, col) + P(`M${f(x + 81 * s)} ${f(y)}L${f(x + 82 * s)} ${f(y - 10 * s)}Q${f(x + 84 * s)} ${f(y - 12 * s)} ${f(x + 86 * s)} ${f(y - 10 * s)}L${f(x + 87 * s)} ${f(y)}Z`, col);
  return o;
}
function far(m) {
  const r = rng(11 + MOODS.indexOf(m));
  const sky = SKY[m];
  let o = '', defs = '';
  const winter = m === 'winter';
  // 1 a very far low rocky ridge line (hazy)
  const ridge = dunes([[120, -22, 60, 40], [420, -14, 80], [640, -30, 50, 30], [760, -12, 60], [1000, -26, 70, 50]], FAR_HORIZON);
  o += P(fillUnder(ridge, 640), tone(m, BASE.rock, 0.68));
  // 2 the mesa (anchor), a small butte, the rock arch, a far butte
  const ms = mesa(m, FAR_ANCHOR.x, FAR_ANCHOR.y, 96, FAR_HORIZON + 6, 0.4, 'm1'); defs += ms.defs;
  const b1 = mesa(m, 470, 520, 26, FAR_HORIZON + 4, 0.5, 'm2'); defs += b1.defs;
  const b2 = mesa(m, 1100, 470, 42, FAR_HORIZON + 6, 0.46, 'm3'); defs += b2.defs;
  o += b1.s + ms.s + both(xx => arch(m, xx, 438, FAR_HORIZON + 4, 0.44), 860, 140) + b2.s;
  // soft haze along the desert floor (the heat-shimmer line FAR_HORIZON)
  defs += lg('hz', [[0, HAZE[m], 0], [0.55, HAZE[m], winter ? 0.5 : 0.7], [1, HAZE[m], 0.3]], V);
  o += R(0, FAR_HORIZON - 70, W, 96, 'url(#hz)');
  // flat desert floor band
  o += R(0, FAR_HORIZON, W, 720 - FAR_HORIZON, tone(m, BASE.dune, 0.42));
  o += R(0, FAR_HORIZON, W, 2, lt(tone(m, BASE.dune, 0.4), 0.4), ' opacity="0.8"');
  // 3 back dunes (hazy)
  const bd = duneRange(m, [[60, -34, 120, 60], [330, -22, 110, 50], [560, -40, 140, 70], [820, -26, 120, 50], [1020, -44, 150, 70]], 624, 0.3, 'db', r);
  o += bd.o; defs += bd.defs;
  // caravan walking on a back-dune shoulder
  { const cx = 640; o += caravan(cx, bd.y(cx + 40) + 3, tone(m, '#7D6450', winter ? 0.25 : 0.42), 1.1); }
  // 4 front far dunes (nearer, warmer, bigger)
  const fd = duneRange(m, [[180, -40, 170, 80], [470, -26, 130, 60], [700, -48, 180, 90], [980, -30, 140, 70]], 682, 0.14, 'df', r);
  o += fd.o; defs += fd.defs;
  return svg(1200, 720, o, defs, `sky ${sky[0][1]} ${sky[sky.length - 1][1]}${sky.length > 2 ? ' (stops ' + sky.map(s => s[0] + ':' + s[1]).join(' ') + ')' : ''}`);
}

// =====================================================================================================
// MID (0 0 1200 300): the palm oasis
// =====================================================================================================
// one date-palm frond along a quadratic curve, pinnate (zig-zag) edges, a rib
function frond(cx, cy, ang, L, wid, fill, ol, rib) {
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const droop = 0.18 + 0.42 * (1 - Math.max(0, sa));
  const ex = cx + ca * L, ey = cy - sa * L + droop * L;
  const qx = cx + ca * L * 0.55, qy = cy - sa * L * 0.55 - L * 0.26;
  const pt = t => [(1 - t) * (1 - t) * cx + 2 * (1 - t) * t * qx + t * t * ex, (1 - t) * (1 - t) * cy + 2 * (1 - t) * t * qy + t * t * ey];
  const tg = t => { const dx = 2 * (1 - t) * (qx - cx) + 2 * t * (ex - qx), dy = 2 * (1 - t) * (qy - cy) + 2 * t * (ey - qy), l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
  const n = 16, Lp = [], Rp = [];
  for (let i = 1; i < n; i++) {
    const t = i / n, p = pt(t), [tx, ty] = tg(t), nx = -ty, ny = tx;
    const w = wid * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.08)), 0.7) * (1 - 0.35 * t);
    const k = i % 2 ? 1 : 0.42, fw = i % 2 ? w * 0.55 : 0;
    Lp.push([p[0] + nx * w * k + tx * fw, p[1] + ny * w * k + ty * fw]);
    Rp.push([p[0] - nx * w * k + tx * fw, p[1] - ny * w * k + ty * fw]);
  }
  const pts = [[cx, cy], ...Lp, [ex, ey], ...Rp.reverse()];
  let ribd = `M${f(cx)} ${f(cy)}Q${f(qx)} ${f(qy)} ${f(ex)} ${f(ey)}`;
  return P(poly(pts), fill, OL(ol, 1.5)) + S(ribd, rib, 1.3, ' opacity="0.8"');
}
// a date palm: base (x, b), height h, lean (crown x offset), haze, mood
function palm(m, x, b, h, lean, haze, seed) {
  const r = rng(seed);
  const winter = m === 'winter', autumn = m === 'autumn', spring = m === 'spring', summer = m === 'summer';
  const trunk = tone(m, BASE.trunk, haze), trunkDk = tone(m, BASE.trunkDk, haze), trunkOl = tone(m, mix(BASE.trunkDk, '#3A2A22', 0.35), haze);
  const pl = spring ? '#93B970' : summer ? '#97AF67' : autumn ? '#93A564' : BASE.palm;
  const pd = spring ? '#5F8F4B' : summer ? '#62874A' : autumn ? '#687F45' : BASE.palmDk;
  const leaf = tone(m, pl, haze), leafDk = tone(m, pd, haze), leafOl = tone(m, mix(pd, '#2E3A22', 0.4), haze);
  const sc = h / 220;
  const tx = x + lean, ty = b - h;
  const qx = x + lean * 0.15, qy = b - h * 0.5;
  const tp = t => [(1 - t) * (1 - t) * x + 2 * (1 - t) * t * qx + t * t * tx, (1 - t) * (1 - t) * b + 2 * (1 - t) * t * qy + t * t * ty];
  const w0 = 10 * sc + 3, w1 = 6.5 * sc + 2;
  const Lp = [], Rp = [];
  for (let i = 0; i <= 12; i++) { const t = i / 12, p = tp(t), w = w0 + (w1 - w0) * t + (t < 0.08 ? (0.08 - t) * 40 * sc : 0); Lp.push([p[0] - w, p[1]]); Rp.push([p[0] + w, p[1]]); }
  let o = '';
  o += E(x + 4, b, w0 * 2.2, 3.5 * sc + 1, dk(tone(m, BASE.dune, haze), 0.25), ' opacity="0.35"');
  o += P(poly([...Lp, ...Rp.reverse()]), trunk, OL(trunkOl, 1.8));
  // shade right third
  const Sp = []; for (let i = 0; i <= 12; i++) { const t = i / 12, p = tp(t), w = w0 + (w1 - w0) * t; Sp.push([p[0] + w * 0.25, p[1]]); }
  for (let i = 12; i >= 0; i--) { const t = i / 12, p = tp(t), w = w0 + (w1 - w0) * t; Sp.push([p[0] + w - 0.8, p[1]]); }
  o += P(poly(Sp), trunkDk, ' opacity="0.55"');
  // leaf-base scars: chevrons up the trunk
  let sc2 = '';
  const nS = Math.round(h / (11 * Math.max(0.7, sc)));
  for (let i = 1; i < nS; i++) { const t = i / nS, p = tp(t), w = w0 + (w1 - w0) * t; sc2 += `M${f(p[0] - w + 1)} ${f(p[1] - 2)}Q${f(p[0])} ${f(p[1] + 3)} ${f(p[0] + w - 1)} ${f(p[1] - 2)}`; }
  o += S(sc2, trunkOl, 1.4, ' opacity="0.55"');
  o += S(line(Lp.slice(1, 11).map(p => [p[0] + 2.2, p[1]])), lt(trunk, 0.35), 1.6, ' opacity="0.6"');
  // crown
  const L = 0.46 * h, wid = 9 * sc + 3;
  const back = [160, 118, 70, 22, -18, 200].map(a => (a + (r() - 0.5) * 12) * Math.PI / 180);
  const front = [182, 140, 96, 48, 4, -30].map(a => (a + (r() - 0.5) * 12) * Math.PI / 180);
  for (const a of back) o += frond(tx, ty, a, L * (0.86 + r() * 0.2), wid, leafDk, leafOl, leafOl);
  // fruit / flower stalks under the crown
  if (!winter || true) {
    const fc = autumn ? tone(m, BASE.date, haze) : summer ? tone(m, '#B7A866', haze) : spring ? tone(m, '#EADFB8', haze) : tone(m, BASE.date, haze);
    const fo = autumn || winter ? tone(m, BASE.dateDk, haze) : summer ? tone(m, '#857A45', haze) : tone(m, '#B7A47A', haze);
    const nb = autumn ? 3 : 2;
    for (let k = 0; k < nb; k++) {
      const bx = tx + (k - (nb - 1) / 2) * 11 * sc, by = ty + 8 * sc;
      let st = `M${f(tx)} ${f(ty + 2)}Q${f(bx)} ${f(ty + 4)} ${f(bx)} ${f(by)}`;
      o += S(st, tone(m, '#B08A4E', haze), 1.6 * sc + 0.6);
      const nd = autumn ? 9 : 6;
      for (let j = 0; j < nd; j++) { const dx = (r() - 0.5) * 12 * sc, dy = by + 2 + r() * 14 * sc * (autumn ? 1.3 : 0.9); o += E(bx + dx, dy, 2.6 * sc + 0.6, 3.4 * sc + 0.8, fc, OL(fo, 0.9)); }
    }
  }
  for (const a of front) o += frond(tx, ty, a, L * (0.8 + r() * 0.24), wid, leaf, leafOl, leafDk);
  o += E(tx, ty, 6 * sc + 2, 5 * sc + 1.5, trunkDk, OL(trunkOl, 1.2));
  return o;
}
function house(m, x, b, haze) {
  const st = tone(m, BASE.stone, haze), sh = tone(m, BASE.stoneShade, haze), ol = tone(m, BASE.stoneOl, haze), li = tone(m, lt(BASE.stone, 0.4), haze);
  const winter = m === 'winter';
  let o = '';
  o += E(x + 20, b + 1, 140, 6, dk(tone(m, BASE.dune, haze), 0.25), ' opacity="0.35"');
  // low wall left + right (rounded caps)
  const wall = (x0, x1, hh) => `M${f(x0)} ${f(b)}L${f(x0)} ${f(b - hh + 5)}Q${f(x0)} ${f(b - hh)} ${f(x0 + 6)} ${f(b - hh)}L${f(x1 - 6)} ${f(b - hh)}Q${f(x1)} ${f(b - hh)} ${f(x1)} ${f(b - hh + 5)}L${f(x1)} ${f(b)}Z`;
  o += P(wall(x - 168, x - 56, 26), st, OL(ol, 2)) + S(`M${f(x - 165)} ${f(b - 24)}L${f(x - 60)} ${f(b - 24)}`, li, 2.2, ' opacity="0.8"');
  for (const wx of [-150, -120, -90]) o += P(`M${f(x + wx)} ${f(b - 26)}q5 -7 10 0Z`, st, OL(ol, 1.6));
  o += P(wall(x + 104, x + 176, 22), st, OL(ol, 2)) + P(`M${f(x + 150)} ${f(b)}L${f(x + 150)} ${f(b - 22)}L${f(x + 176)} ${f(b - 22)}L${f(x + 176)} ${f(b)}Z`, sh, ' opacity="0.5"');
  // annex (right, lower, flat roof with a parapet)
  o += P(`M${f(x + 50)} ${f(b)}L${f(x + 50)} ${f(b - 46)}L${f(x + 54)} ${f(b - 52)}L${f(x + 110)} ${f(b - 52)}L${f(x + 112)} ${f(b - 46)}L${f(x + 112)} ${f(b)}Z`, st, OL(ol, 2.2));
  o += P(`M${f(x + 86)} ${f(b)}L${f(x + 86)} ${f(b - 50)}L${f(x + 110)} ${f(b - 52)}L${f(x + 112)} ${f(b - 46)}L${f(x + 112)} ${f(b)}Z`, sh, ' opacity="0.6"');
  // main block
  o += P(`M${f(x - 62)} ${f(b)}L${f(x - 62)} ${f(b - 66)}Q${f(x - 62)} ${f(b - 72)} ${f(x - 56)} ${f(b - 72)}L${f(x + 54)} ${f(b - 72)}Q${f(x + 60)} ${f(b - 72)} ${f(x + 60)} ${f(b - 66)}L${f(x + 60)} ${f(b)}Z`, st, OL(ol, 2.4));
  o += P(`M${f(x + 28)} ${f(b)}L${f(x + 28)} ${f(b - 72)}L${f(x + 54)} ${f(b - 72)}Q${f(x + 60)} ${f(b - 72)} ${f(x + 60)} ${f(b - 66)}L${f(x + 60)} ${f(b)}Z`, sh, ' opacity="0.55"');
  // dome
  o += P(`M${f(x - 46)} ${f(b - 71)}Q${f(x - 46)} ${f(b - 122)} ${f(x - 6)} ${f(b - 124)}Q${f(x + 34)} ${f(b - 122)} ${f(x + 34)} ${f(b - 71)}Z`, st, OL(ol, 2.4));
  o += P(`M${f(x - 2)} ${f(b - 124)}Q${f(x + 34)} ${f(b - 120)} ${f(x + 34)} ${f(b - 71)}L${f(x + 10)} ${f(b - 71)}Q${f(x + 16)} ${f(b - 100)} ${f(x - 2)} ${f(b - 124)}Z`, sh, ' opacity="0.6"');
  o += S(`M${f(x - 38)} ${f(b - 88)}Q${f(x - 34)} ${f(b - 114)} ${f(x - 12)} ${f(b - 119)}`, li, 3.4, ' opacity="0.85"');
  o += S(`M${f(x - 6)} ${f(b - 124)}L${f(x - 6)} ${f(b - 134)}`, ol, 2.2) + C(x - 6, b - 136, 3, st, OL(ol, 1.4));
  // highlight top edge of the block
  o += S(`M${f(x - 58)} ${f(b - 69)}L${f(x + 24)} ${f(b - 69)}`, li, 2.4, ' opacity="0.8"');
  // door (arched) + windows
  const win = winter ? LIT : tone(m, BASE.door, haze);
  if (winter) {
    o += C(x - 34, b - 46, 22, 'url(#glow)') + C(x + 81, b - 30, 20, 'url(#glow)') + C(x + 4, b - 18, 26, 'url(#glow)');
  }
  o += P(`M${f(x - 6)} ${f(b)}L${f(x - 6)} ${f(b - 24)}Q${f(x - 6)} ${f(b - 38)} ${f(x + 6)} ${f(b - 38)}Q${f(x + 18)} ${f(b - 38)} ${f(x + 18)} ${f(b - 24)}L${f(x + 18)} ${f(b)}Z`, winter ? mix(LIT, '#E0A860', 0.35) : tone(m, BASE.door, haze), OL(ol, 1.8));
  const archWin = (wx, wy) => P(`M${f(wx - 6)} ${f(wy + 8)}L${f(wx - 6)} ${f(wy - 2)}Q${f(wx - 6)} ${f(wy - 9)} ${f(wx)} ${f(wy - 9)}Q${f(wx + 6)} ${f(wy - 9)} ${f(wx + 6)} ${f(wy - 2)}L${f(wx + 6)} ${f(wy + 8)}Z`, win, OL(ol, 1.6));
  o += archWin(x - 34, b - 46) + archWin(x + 81, b - 30);
  // little round vents on the dome base
  o += C(x - 26, b - 78, 2.4, tone(m, BASE.door, haze)) + C(x - 6, b - 79, 2.4, tone(m, BASE.door, haze)) + C(x + 14, b - 78, 2.4, tone(m, BASE.door, haze));
  return o;
}
function boulder(m, x, b, w, h, haze) {
  const c1 = tone(m, '#C8A983', haze), c2 = tone(m, '#A88B6C', haze), ol = tone(m, '#86694F', haze);
  const d = `M${f(x - w / 2)} ${f(b + 1)}Q${f(x - w / 2 - 3)} ${f(b - h * 0.7)} ${f(x - w * 0.12)} ${f(b - h)}Q${f(x + w * 0.32)} ${f(b - h * 1.05)} ${f(x + w / 2)} ${f(b - h * 0.4)}Q${f(x + w / 2 + 3)} ${f(b)} ${f(x + w / 2 - 4)} ${f(b + 1)}Z`;
  return E(x + 4, b + 1, w * 0.6, 3.5, dk(tone(m, BASE.dune, haze), 0.25), ' opacity="0.35"') + P(d, c1, OL(ol, 2)) +
    P(`M${f(x + w * 0.08)} ${f(b + 1)}Q${f(x + w * 0.36)} ${f(b - h * 0.45)} ${f(x + w * 0.3)} ${f(b - h * 0.9)}Q${f(x + w / 2 + 2)} ${f(b - h * 0.4)} ${f(x + w / 2 - 4)} ${f(b + 1)}Z`, c2, ' opacity="0.7"') +
    S(`M${f(x - w * 0.36)} ${f(b - h * 0.55)}Q${f(x - w * 0.25)} ${f(b - h * 0.9)} ${f(x + w * 0.02)} ${f(b - h * 0.93)}`, lt(c1, 0.45), 2.4, ' opacity="0.8"');
}
function reeds(m, x, b, sc, haze, seed) {
  const r = rng(seed);
  const rc = tone(m, BASE.reed, haze), rd = tone(m, '#6F8752', haze), ol = tone(m, '#55683D', haze), ct = tone(m, BASE.cattail, haze);
  let bl = '', bl2 = '', heads = '';
  for (let i = 0; i < 9; i++) {
    const u = (i - 4) / 4, hh = (26 + 18 * (1 - Math.abs(u)) + r() * 10) * sc, lx = x + u * 16 * sc, tx2 = lx + u * 9 * sc + (r() - 0.5) * 6;
    const d = `M${f(lx - 2.2 * sc)} ${f(b)}Q${f(lx)} ${f(b - hh * 0.6)} ${f(tx2)} ${f(b - hh)}Q${f(lx + 0.8)} ${f(b - hh * 0.5)} ${f(lx + 2.2 * sc)} ${f(b)}Z`;
    if (i % 2) bl += d; else bl2 += d;
  }
  for (const dx of [-6, 5]) { const hh = 46 * sc, hx = x + dx * sc; heads += S(`M${f(hx)} ${f(b)}L${f(hx + dx * 0.2)} ${f(b - hh)}`, rd, 1.4) + E(hx + dx * 0.2, b - hh - 1, 2.6 * sc + 0.4, 6.5 * sc, ct, OL(dk(ct, 0.3), 1)); }
  return P(bl2, rd, OL(ol, 1.2)) + heads + P(bl, rc, OL(ol, 1.2));
}
function flowers(m, x, b, sc, seed) {
  const r = rng(seed), cols = [BASE.lilac, BASE.cream, BASE.coral];
  let o = '';
  const lf = tone(m, '#8DA068', 0.05);
  o += P(`M${f(x - 10 * sc)} ${f(b)}Q${f(x - 6 * sc)} ${f(b - 7 * sc)} ${f(x)} ${f(b - 5 * sc)}Q${f(x + 6 * sc)} ${f(b - 8 * sc)} ${f(x + 11 * sc)} ${f(b)}Z`, lf, OL(dk(lf, 0.3), 1));
  for (let i = 0; i < 5; i++) {
    const fx = x + (i - 2) * 5 * sc + (r() - 0.5) * 3, fy = b - (6 + r() * 7) * sc, col = cols[(i + seed) % 3];
    o += S(`M${f(fx)} ${f(b - 2)}L${f(fx)} ${f(fy)}`, dk(lf, 0.15), 1);
    o += C(fx, fy, 2.6 * sc, col, OL(mix(col, '#5E4A50', 0.35), 0.8)) + C(fx, fy, 0.9 * sc, '#EED9A0');
  }
  return o;
}
function mid(m) {
  const r = rng(101 + MOODS.indexOf(m)), Y = MID_BASE;
  const winter = m === 'winter', spring = m === 'spring', autumn = m === 'autumn';
  let o = '', defs = '';
  if (winter) defs += rg('glow', [[0, LIT, 0.55], [0.45, LIT, 0.2], [1, LIT, 0]]);
  // 1 back dune ridge behind the oasis (hazy, calm)
  const bd = duneRange(m, [[880, -96, 190, 110], [160, -60, 160, 90], [470, -34, 140, 70]], 262, 0.22, 'mb', r, 300);
  o += bd.o; defs += bd.defs;
  // 2 back palms (smaller, hazier)
  const backP = [[300, 118, -10], [668, 128, 12], [1000, 108, -8], [1172, 122, 10]];
  for (const [x, h, le] of backP) o += both(xx => palm(m, xx, 252, h, le, 0.2, 500 + x), x, 90);
  // 3 the sandstone house with its walls (right half)
  o += both(xx => house(m, xx, 252, 0.04), 880, 180);
  // 4 the sand bank (continuous), the pool cut in it
  const yB = dunes([[100, -10, 90], [330, -6, 70], [880, -8, 120], [1060, -9, 80]], 252);
  const sand = tone(m, mix(SAND[m] ? BASE.dune : BASE.dune, '#E2C894', 0.3), 0);
  defs += lg('bk', [[0, lt(sand, 0.15)], [0.5, sand], [1, winter ? SAND.winter : SAND[m]]], V);
  o += P(fillUnder(yB, 300), 'url(#bk)');
  o += S(edge(yB, 1.4), RIM[m], 2.4, ` opacity="${winter ? 0.5 : 0.85}"`);
  // the pool: wet-sand rim, water gradient, highlight streaks, soft palm reflections
  const { x: px, y: py, rx, ry } = MID_POOL;
  const pool = (k, dy = 0) => { const pts = []; for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, wob = 1 + 0.04 * Math.sin(a * 3 + 1) + 0.03 * Math.sin(a * 5); pts.push([px + Math.cos(a) * rx * k * wob, py + dy + Math.sin(a) * ry * k * wob]); } return poly(pts); };
  const wtop = winter ? '#3D5A86' : tone(m, BASE.water, 0), wmid = winter ? '#2C4470' : tone(m, BASE.waterMid, 0), wdeep = winter ? '#22365E' : tone(m, BASE.waterDeep, 0.1);
  defs += lg('wt', [[0, wdeep], [0.5, wmid], [1, wtop]], V);
  o += P(pool(1.1, 1), tone(m, BASE.wet, 0.05));
  o += P(pool(1), 'url(#wt)', OL(tone(m, mix(BASE.wet, '#7E5E3C', 0.4), 0), 1.6));
  // reflections of the palms (soft olive streaks) + light ripples + a foam edge on the far shore
  const refl = winter ? '#2E4A5E' : tone(m, '#6F9A6A', 0.2);
  o += E(px - 160 + 150, py - 2, 12, 4, refl, ' opacity="0.5"') + E(px + 128, py - 1, 14, 4, refl, ' opacity="0.45"');
  o += S(`M${f(px - rx * 0.6)} ${f(py - 2)}L${f(px - rx * 0.1)} ${f(py - 2)}M${f(px + rx * 0.05)} ${f(py + 3)}L${f(px + rx * 0.5)} ${f(py + 3)}M${f(px - rx * 0.35)} ${f(py + 6)}L${f(px - rx * 0.05)} ${f(py + 6)}`, winter ? '#C9D3EE' : BASE.foam, 2, ` opacity="${winter ? 0.55 : 0.85}"`);
  o += S(`M${f(px - rx * 0.92)} ${f(py - ry * 0.45)}Q${f(px)} ${f(py - ry * 1.25)} ${f(px + rx * 0.92)} ${f(py - ry * 0.45)}`, winter ? '#8A9CC8' : BASE.foam, 1.8, ' opacity="0.6"');
  // 5 front palms around the pool + one by the house
  const frontP = [[372, 176, -22, 1], [436, 146, 14, 2], [716, 166, 18, 3], [1100, 158, -12, 4]];
  for (const [x, h, le, s] of frontP) o += both(xx => palm(m, xx, yB(x) + 6, h, le, 0, 700 + s * 13 + MOODS.indexOf(m)), x, 120);
  // 6 reeds at the pool ends, rocks, flowers
  o += reeds(m, px - rx + 6, py + 6, 1, 0, 31) + reeds(m, px + rx - 4, py + 7, 0.85, 0, 37);
  o += both(xx => reeds(m, xx, yB(250) + 10, 0.7, 0, 41), 250, 30);
  for (const [x, w, h] of [[190, 44, 26], [1012, 36, 20], [620, 22, 12], [24, 30, 18]]) o += both(xx => boulder(m, xx, yB(x) + 9, w, h, 0), x, w);
  if (spring) for (const [x, s] of [[150, 1], [280, 0.9], [470, 1], [770, 1.1], [960, 0.9], [1150, 1]]) o += both(xx => flowers(m, xx, yB(x) + 9, s, Math.round(x)), x, 20);
  if (autumn) { // a few fallen dates + a dry frond on the bank
    for (const [x, dy] of [[400, 10], [412, 12], [736, 11], [1092, 12]]) o += both(xx => E(xx, yB(x) + dy, 3, 2.2, tone(m, BASE.date, 0), OL(tone(m, BASE.dateDk, 0), 0.8)), x, 4);
    o += S(`M${f(300)} ${f(yB(300) + 12)}Q${f(330)} ${f(yB(300) + 6)} ${f(362)} ${f(yB(300) + 10)}`, tone(m, '#B49A5E', 0), 2.4);
  }
  return svg(1200, 300, o, defs);
}

// =====================================================================================================
// GROUND (0 0 1200 260): the sandy dig site
// =====================================================================================================
function ground(m) {
  const r = rng(201 + MOODS.indexOf(m));
  const sand = SAND[m], bot = GROUND_BOTTOM[m], winter = m === 'winter', spring = m === 'spring', summer = m === 'summer', autumn = m === 'autumn';
  let o = '', defs = '';
  defs += lg('sd', [[0, lt(sand, winter ? 0.1 : 0.3)], [0.1, sand], [1, bot]], V);
  // soft top edge (gentle sand swells, period 1200) with a feathered lip above it
  const yT = x => 28 + 3 * Math.sin(2 * Math.PI * x / 400 + 0.7) + 2 * Math.sin(2 * Math.PI * x / 150 + 2.1) + 1.2 * Math.sin(2 * Math.PI * x / 60);
  const lip = (dy, a) => { const p = [[0, 260]]; for (let x = 0; x <= W; x += 5) p.push([x, yT(x) - dy]); p.push([W, 260]); return P(poly(p), lt(sand, winter ? 0.05 : 0.2), ` opacity="${a}"`); };
  o += lip(10, 0.18) + lip(5, 0.35);
  const pts = [[0, 260]]; for (let x = 0; x <= W; x += 5) pts.push([x, yT(x)]); pts.push([W, 260]);
  o += P(poly(pts), 'url(#sd)');
  o += S(edge(yT, 1.2, 5), lt(sand, winter ? 0.25 : 0.6), 2.4, ` opacity="${winter ? 0.55 : 0.85}"`);
  // a few soft broad swells (very low contrast shading) so the field is not flat-flat
  let sw = '';
  for (const [x, y, w] of [[200, 120, 220], [640, 190, 260], [1000, 96, 200]]) sw += both(xx => E(xx, y, w, 24, dk(sand, 0.1)), x, w + 2);
  o += `<g opacity="0.16">${sw}</g>`;
  // wind ripples: groups of parallel wavy lines (light crest + soft shade)
  let rp = '';
  for (let g = 0; g < 7; g++) {
    const x = r() * W, y = 60 + r() * 170, l = 70 + r() * 90, n = 3 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) { const yy = y + k * 8, ll = l * (1 - Math.abs(k - (n - 1) / 2) * 0.18); rp += both(xx => `M${f(xx - ll / 2)} ${f(yy)}Q${f(xx - ll / 4)} ${f(yy - 4)} ${f(xx)} ${f(yy - 1)}T${f(xx + ll / 2)} ${f(yy - 1)}`, x + k * 3, ll / 2 + 8); }
  }
  o += S(rp, lt(sand, 0.45), 2, ` opacity="${winter ? 0.22 : 0.38}"`);
  o += `<g transform="translate(0 2.6)">` + S(rp, dk(sand, 0.14), 1.4, ` opacity="${winter ? 0.25 : 0.28}"`) + `</g>`;
  // footprints: a little fox trail (pad + 4 toes) and a tiny bird trail, very faint
  const fp = dk(sand, winter ? 0.2 : 0.16), fpA = winter ? 0.42 : 0.45;
  let prints = '';
  const foxPrint = (x, y, a) => `<g transform="rotate(${f(a)} ${f(x)} ${f(y)})">` + E(x, y, 4.6, 4, fp) + E(x - 4.6, y - 5.4, 1.7, 2.1, fp) + E(x - 1.6, y - 7.4, 1.8, 2.2, fp) + E(x + 1.6, y - 7.4, 1.8, 2.2, fp) + E(x + 4.6, y - 5.4, 1.7, 2.1, fp) + `</g>`;
  const birdPrint = (x, y, a) => `<g transform="rotate(${f(a)} ${f(x)} ${f(y)})">` + S(`M${f(x)} ${f(y)}L${f(x)} ${f(y - 8)}M${f(x)} ${f(y - 2)}L${f(x - 4.5)} ${f(y - 7)}M${f(x)} ${f(y - 2)}L${f(x + 4.5)} ${f(y - 7)}`, fp, 1.5) + `</g>`;
  for (let i = 0; i < 9; i++) { const x = 60 + i * 26, y = 218 - i * 13 + (i % 2) * 9; prints += both(xx => foxPrint(xx, y, 64), x, 10); }
  for (let i = 0; i < 9; i++) { const x = 700 + i * 24, y = 92 + (i % 2) * 8 + i * 2; prints += both(xx => birdPrint(xx, y, 84), x, 8); }
  o += `<g opacity="${fpA}">${prints}</g>`;
  // pebbles, half sunk in the sand
  const pb = tone(m, BASE.pebble, 0), pbs = tone(m, BASE.pebbleShade, 0);
  let rk = '';
  for (let i = 0; i < 16; i++) {
    const y = 48 + Math.pow(r(), 1.3) * 196, x = r() * W, s = (3 + r() * 4.5) * (0.7 + (y - 40) / 220 * 0.6);
    rk += both(xx => E(xx + 1.5, y + s * 0.45, s * 1.3, s * 0.4, dk(sand, 0.2), ' opacity="0.35"') +
      P(`M${f(xx - s * 1.2)} ${f(y + s * 0.3)}Q${f(xx - s * 1.1)} ${f(y - s * 0.75)} ${f(xx)} ${f(y - s * 0.8)}Q${f(xx + s * 1.2)} ${f(y - s * 0.6)} ${f(xx + s * 1.2)} ${f(y + s * 0.3)}Z`, pb, OL(dk(pb, 0.3), 1.1)) +
      P(`M${f(xx + s * 0.1)} ${f(y - s * 0.78)}Q${f(xx + s * 1.2)} ${f(y - s * 0.6)} ${f(xx + s * 1.2)} ${f(y + s * 0.3)}L${f(xx + s * 0.3)} ${f(y + s * 0.3)}Z`, pbs, ' opacity="0.6"') +
      E(xx - s * 0.4, y - s * 0.4, s * 0.35, s * 0.18, lt(pb, 0.5), ' opacity="0.8"') +
      E(xx, y + s * 0.32, s * 1.4, s * 0.28, sand), x, s * 1.5 + 2);
  }
  o += rk;
  // a few dry grass tufts near the back edge (muted straw / olive)
  const gc = spring ? tone(m, '#9DAE72', 0) : summer ? tone(m, '#B5A86E', 0) : autumn ? tone(m, '#B89A62', 0) : tone(m, '#8E9A78', 0);
  let tu = '';
  for (const [x, y, s] of [[90, 46, 1], [340, 40, 0.8], [520, 58, 0.9], [880, 44, 1.1], [1130, 52, 0.8], [760, 230, 1.2], [250, 200, 1]]) {
    tu += both(xx => { let d = ''; for (let i = 0; i < 5; i++) { const u = (i - 2) / 2, hh = (10 + 6 * (1 - Math.abs(u))) * s, lx = xx + u * 5 * s; d += `M${f(lx - 1.6 * s)} ${f(y)}Q${f(lx)} ${f(y - hh * 0.6)} ${f(lx + u * 6 * s)} ${f(y - hh)}Q${f(lx + 0.5)} ${f(y - hh * 0.5)} ${f(lx + 1.6 * s)} ${f(y)}Z`; } return P(d, gc, OL(dk(gc, 0.3), 1)); }, x, 14);
  }
  o += tu;
  if (spring) for (const [x, y] of [[180, 52, 1], [620, 46], [980, 60], [430, 224]]) o += both(xx => flowers(m, xx, y, 0.8, Math.round(x)), x, 14);
  if (autumn) { // a couple of dry palm bits blown over the sand
    for (const [x, y, a] of [[300, 150, -20], [840, 120, 30], [560, 236, 10]]) o += both(xx => `<g transform="rotate(${a} ${f(xx)} ${y})" opacity="0.8">` + S(`M${f(xx - 14)} ${y}L${f(xx + 14)} ${y}M${f(xx - 8)} ${y}l-4 -5M${f(xx - 2)} ${y}l-4 -5M${f(xx + 4)} ${y}l-4 -5M${f(xx - 8)} ${y}l-4 5M${f(xx - 2)} ${y}l-4 5M${f(xx + 4)} ${y}l-4 5`, tone(m, '#AE9058', 0), 1.6) + `</g>`, x, 18);
  }
  // sand sparkle: tiny warm glints + grain dots
  let dots = '', gl = '';
  for (let i = 0; i < 70; i++) { const x = r() * W, y = 40 + r() * 216, s = 0.8 + r() * 1.3; dots += both(xx => C(xx, y, s, 'd'), x, 3); }
  for (let i = 0; i < 14; i++) { const x = r() * W, y = 40 + r() * 216, s = 2 + r() * 2; gl += both(xx => P(`M${f(xx)} ${f(y - s)}L${f(xx + s * 0.25)} ${f(y - s * 0.25)}L${f(xx + s)} ${f(y)}L${f(xx + s * 0.25)} ${f(y + s * 0.25)}L${f(xx)} ${f(y + s)}L${f(xx - s * 0.25)} ${f(y + s * 0.25)}L${f(xx - s)} ${f(y)}L${f(xx - s * 0.25)} ${f(y - s * 0.25)}Z`, 'g'), x, s + 1); }
  o += dots.replace(/fill="d"/g, `fill="${dk(sand, 0.22)}" opacity="0.3"`) + gl.replace(/fill="g"/g, `fill="${winter ? '#E4DCEF' : '#FFFBEA'}" opacity="${winter ? 0.6 : 0.8}"`);
  // winter: a faint moon sheen near the horizon
  if (winter) { defs += lg('ms', [[0, '#E4DCEF', 0.3], [1, '#E4DCEF', 0]], V); o += R(0, 26, W, 70, 'url(#ms)'); }
  return svg(1200, 260, o, defs);
}

// =====================================================================================================
// SUN, MOON, CLOUDS
// =====================================================================================================
function sun() {   // a big warm desert sun (pale cream-gold, soft rays in the halo) — paler than answer yellow
  const d = rg('h', [[0, '#FFF4D0', 0.95], [0.42, '#FFEFC4', 0.45], [1, '#FFEFC4', 0]]) + rg('c', [[0, '#FFFBEA'], [0.7, '#FFF2C8'], [1, '#FBE3A6']], ' cx="0.42" cy="0.4" r="0.65"');
  let rays = '';
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + 0.13, r0 = 56, r1 = 76 + (i % 2) * 10; rays += `M${f(100 + Math.cos(a - 0.08) * r0)} ${f(100 + Math.sin(a - 0.08) * r0)}L${f(100 + Math.cos(a) * r1)} ${f(100 + Math.sin(a) * r1)}L${f(100 + Math.cos(a + 0.08) * r0)} ${f(100 + Math.sin(a + 0.08) * r0)}Z`; }
  return svg(200, 200, C(100, 100, 98, 'url(#h)') + P(rays, '#FFF0C6', ' opacity="0.75"') + C(100, 100, 48, 'url(#c)', OL('#EFD18E', 3.5)) + E(84, 82, 14, 8, '#FFFFFF', ' opacity="0.8" transform="rotate(-35 84 82)"'), d);
}
function moon() {   // a crescent moon with a soft glow
  const d = rg('h', [[0, '#F2ECD8', 0.5], [0.5, '#E6E2F2', 0.2], [1, '#E6E2F2', 0]]);
  const cres = 'M118 46A56 56 0 1 0 150 142A46 46 0 1 1 118 46Z';
  return svg(200, 200, C(100, 100, 98, 'url(#h)') + `<g transform="rotate(-18 100 100) translate(-14 0)">` + P(cres, '#F6F0D8', OL('#D8CFAE', 3.5)) +
    P('M118 46A56 56 0 0 0 66 140Q60 100 82 70Q98 52 118 46Z', '#FFFBEC', ' opacity="0.7"') + C(78, 112, 4, '#E6DDBC') + C(70, 92, 2.6, '#E6DDBC') + `</g>`, d);
}
function cloud(type) {   // wispy desert clouds: long soft streaks
  const streaks = type === 'a'
    ? [[150, 66, 120, 15], [112, 84, 92, 12], [196, 88, 80, 10], [150, 102, 128, 9]]
    : [[150, 74, 130, 12], [100, 90, 80, 10], [190, 92, 96, 11]];
  let o = '';
  for (const [x, y, rx, ry] of streaks) o += P(`M${f(x - rx)} ${f(y + ry * 0.4)}Q${f(x - rx * 0.6)} ${f(y - ry)} ${f(x)} ${f(y - ry)}Q${f(x + rx * 0.7)} ${f(y - ry * 0.9)} ${f(x + rx)} ${f(y + ry * 0.2)}Q${f(x + rx * 0.4)} ${f(y + ry * 0.9)} ${f(x)} ${f(y + ry * 0.7)}Q${f(x - rx * 0.6)} ${f(y + ry * 0.9)} ${f(x - rx)} ${f(y + ry * 0.4)}Z`, '#FFFFFF', ' opacity="0.78"');
  o += P(`M${f(60)} ${f(type === 'a' ? 108 : 98)}Q150 ${f(type === 'a' ? 114 : 104)} 250 ${f(type === 'a' ? 106 : 96)}`, 'none', OL('#E9E4F0', 3) + ' opacity="0.7"');
  return svg(300, 140, o);
}

// =====================================================================================================
// PARTICLES (0 0 32 32)
// =====================================================================================================
function particles() {
  const out = {};
  // snow = a drifting sand-grain cluster (golden, soft)
  out.snow = svg(32, 32, C(16, 16, 14, 'url(#g)') + C(12, 14, 3.2, '#E6C681', OL('#B8925A', 1.1)) + C(19, 12, 2.4, '#EFD59A', OL('#B8925A', 1)) + C(18, 20, 2.8, '#DDB972', OL('#A88752', 1)) + C(11, 21, 1.8, '#EBCF92') + C(23, 18, 1.6, '#E6C681'),
    rg('g', [[0, '#FBEED0', 0.55], [1, '#FBEED0', 0]]));
  // sand = a flung sand clump (golden with a darker side)
  out.sand = svg(32, 32, P('M7 20Q4 14 9 11Q11 6 17 8Q23 6 25 12Q29 15 26 21Q24 26 17 25Q9 27 7 20Z', '#E9CF96', OL('#A88752', 2)) +
    P('M26 21Q24 26 17 25Q11 26 8 22Q14 23 19 20Q24 18 27 15Q28 18 26 21Z', '#CFAE72') + C(19, 16, 1.6, '#C9A56A') + C(12, 19, 1.3, '#C9A56A') + E(13, 11.5, 3.6, 2, '#FBEED0'));
  out.dust = svg(32, 32, C(13, 18, 10, 'url(#d)') + C(20, 14, 10, 'url(#d)') + C(19, 21, 9, 'url(#d)'), rg('d', [[0, '#FBF1D8', 0.9], [0.6, '#F1E2BE', 0.45], [1, '#F1E2BE', 0]]));
  // spring petal: a tiny muted lilac desert-flower petal
  out.petal = svg(32, 32, `<g transform="rotate(-24 16 16)">` + P('M16 4Q24 9 22 19Q20 27 16 28Q12 27 10 19Q8 9 16 4Z', '#C3B2D2', OL('#8E7CA2', 1.6)) +
    P('M16 4Q24 9 22 19Q20 25 17 27Q19 15 16 4Z', '#AE9CC0', ' opacity="0.8"') + E(13.5, 12, 2.2, 4, '#EDE6F3', ' opacity="0.9"') + `</g>`);
  // summer fluff: a desert seed with a silky cream parachute
  {
    let hairs = '';
    for (let i = 0; i < 11; i++) { const a = -Math.PI * 0.95 + i * Math.PI * 0.9 / 10, l = 10 + (i % 3) * 1.6; hairs += `M16 20Q${f(16 + Math.cos(a) * l * 0.5)} ${f(20 + Math.sin(a) * l * 0.62)} ${f(16 + Math.cos(a) * l)} ${f(20 + Math.sin(a) * l)}`; }
    out.fluff = svg(32, 32, C(16, 14, 13, 'url(#c)') + S(hairs, '#EADFC4', 2.2) + S(hairs, '#FFFBEF', 1.1) + S('M16 20L16 27', '#B49A6A', 1.4) + E(16, 28, 1.6, 2.4, '#A88752'),
      rg('c', [[0, '#FFF8E6', 0.6], [1, '#FFF8E6', 0]]));
  }
  // autumn: a tiny palm-frond bit (olive, pinnate) + a dry curled leaf (ochre)
  {
    let lfl = '';
    for (let i = 0; i < 5; i++) { const y = 8 + i * 4.5; lfl += `M16 ${f(y)}Q${f(11)} ${f(y - 1)} ${f(7)} ${f(y - 4)}M16 ${f(y)}Q${f(21)} ${f(y - 1)} ${f(25)} ${f(y - 4)}`; }
    out.leaf_a = svg(32, 32, `<g transform="rotate(24 16 16)">` + S(lfl, '#6E7F45', 3.6) + S(lfl, '#9AA866', 2) + S('M16 4L16 30', '#7E6A44', 1.6) + `</g>`);
  }
  out.leaf_b = svg(32, 32, `<g transform="rotate(-20 16 16)">` + P('M16 3Q25 9 23 19Q21 27 16 29Q11 27 9 19Q7 9 16 3Z', '#C9A262', OL('#8A6A3C', 1.6)) +
    P('M16 3Q25 9 23 19Q21 26 17 28Q19 15 16 3Z', '#B08A50', ' opacity="0.8"') + S('M16 5L16 30M16 13L12 10M16 13L20 10M16 19L11 15.5M16 19L21 15.5', '#8A6A3C', 1.1) + `</g>`);
  out.sparkle = svg(32, 32, C(16, 16, 15, 'url(#k)') + P('M16 1Q17.7 14.3 31 16Q17.7 17.7 16 31Q14.3 17.7 1 16Q14.3 14.3 16 1Z', '#FFF6DE') + P('M16 7.5Q16.9 15.1 24.5 16Q16.9 16.9 16 24.5Q15.1 16.9 7.5 16Q15.1 15.1 16 7.5Z', '#FFFFFF'),
    rg('k', [[0, '#FFF6E0', 0.6], [1, '#FFF6E0', 0]]));
  const starPts = (cx, cy, ro, ri) => { const p = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? ri : ro; p.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]); } return p; };
  out.star = svg(32, 32, C(16, 16, 15, 'url(#t)') + P(poly(starPts(16, 16.8, 11.5, 5.4)), '#FFF6DA', OL('#FFF6DA', 2.4)) + P(poly(starPts(15.6, 16.2, 6.5, 3)), '#FFFFFF'),
    rg('t', [[0, '#FFF8E4', 0.45], [1, '#FFF8E4', 0]]));
  out.mote = svg(32, 32, C(16, 16, 15, 'url(#m)') + C(16, 16, 3, '#FFFFFF', ' opacity="0.9"'),
    rg('m', [[0, '#FFFBF0', 0.8], [0.4, '#FFF4E0', 0.3], [1, '#FFF4E0', 0]]));
  out.dot = svg(32, 32, C(16, 16, 13, '#FFFFFF') + P('M3 16a13 13 0 1 0 26 0a13 13 0 1 0 -26 0ZM3.6 14.8a11.2 11.2 0 1 0 22.4 0a11.2 11.2 0 1 0 -22.4 0Z', '#DADADA', ' fill-rule="evenodd"') + E(11.5, 11, 4.2, 2.8, '#FFFFFF', ' transform="rotate(-35 11.5 11)"'));
  out.confetti_a = svg(32, 32, `<g transform="rotate(18 16 16)"><rect x="8" y="11" width="16" height="10" rx="2.5" fill="#FFFFFF"/><rect x="8" y="16.5" width="16" height="4.5" rx="2" fill="#D8D8D8"/></g>`);
  out.confetti_b = svg(32, 32, S('M5 21Q9 11 13 19T21 17T27 11', '#DADADA', 4.6) + S('M5 20.3Q9 10.3 13 18.3T21 16.3T27 10.3', '#FFFFFF', 2.6));
  // feather: tiny white dove feather with a soft grey vane
  out.feather = svg(32, 32, `<g transform="rotate(-38 16 16)">` + P('M16 3Q23 9 22 18Q21 25 16 29Q11 25 10 18Q9 9 16 3Z', '#F8F8F6', OL('#A3AEB9', 1.6)) +
    P('M16 3Q23 9 22 18Q21 21 19 23Q18 12 16 3Z', '#D3DAE1', ' opacity="0.9"') + S('M16 6L16 31M16 14L12 11M16 18L11.5 15.5M16 14L20 11M16 18L20.5 15.5', '#A3AEB9', 1.1) + `</g>`);
  // drop: a turquoise water droplet (point up), foam highlight
  out.drop = svg(32, 32, P('M16 3Q18 9 23 15Q27 21 23 26Q20 30 16 30Q12 30 9 26Q5 21 9 15Q14 9 16 3Z', '#8FD6DF', OL('#2F8095', 1.8)) +
    P('M23 15Q27 21 23 26Q20 30 16 30Q20 26 21 21Q22 18 23 15Z', '#55B3C4', ' opacity="0.85"') + E(12.5, 19, 2, 4, '#F4FCFD', ' opacity="0.95" transform="rotate(20 12.5 19)"') + C(13.5, 25.5, 1.2, '#F4FCFD', ' opacity="0.8"'));
  return out;
}

// =====================================================================================================
function main() {
  const env = path.join(A, 'env'), par = path.join(A, 'particles');
  fs.mkdirSync(env, { recursive: true }); fs.mkdirSync(par, { recursive: true });
  const wr = (dir, n, s) => fs.writeFileSync(path.join(dir, n + '.svg'), s);
  const keepEnv = new Set(['sun', 'moon', 'cloud_a', 'cloud_b', ...MOODS.flatMap(m => ['far', 'mid', 'ground'].map(l => l + '_' + m))]);
  for (const fn of fs.readdirSync(env)) if (fn.endsWith('.svg') && !keepEnv.has(fn.slice(0, -4))) { fs.unlinkSync(path.join(env, fn)); console.log('removed old env', fn); }
  for (const m of MOODS) { wr(env, 'far_' + m, far(m)); wr(env, 'mid_' + m, mid(m)); wr(env, 'ground_' + m, ground(m)); }
  wr(env, 'sun', sun()); wr(env, 'moon', moon()); wr(env, 'cloud_a', cloud('a')); wr(env, 'cloud_b', cloud('b'));
  const ps = particles();
  for (const fn of fs.readdirSync(par)) if (fn.endsWith('.svg') && !ps[fn.slice(0, -4)]) { fs.unlinkSync(path.join(par, fn)); console.log('removed old particle', fn); }
  for (const k of Object.keys(ps)) wr(par, k, ps[k]);
  console.log('wrote env (' + MOODS.length * 3 + ' layers + sun, moon, clouds) and particles: ' + Object.keys(ps).join(', '));
}
module.exports = { MOODS, SKY, SAND, GROUND_BOTTOM, FAR_BASE, MID_BASE, GROUND_LINE, FAR_HORIZON, FAR_ANCHOR, MID_POOL, RIM };
if (require.main === module) main();
