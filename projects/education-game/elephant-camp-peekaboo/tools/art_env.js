// Nunu's Camp Peekaboo: MOUNTAIN CAMPSITE MEADOW environment + particle art generator, four seasons (100 % original,
// procedurally laid out flat-cartoon SVG; DESIGN §0.7). Shapes and season palettes adapted from our own
// ../fox-camp-hide-seek/tools/art_env.js (Pip's Camp, spring → winter) to this game's layer anchoring.
// Writes game/assets/default/env/{far,mid,ground}_{spring,summer,autumn,winter}.svg, env/{sun,cloud_a,cloud_b,rainbow}.svg
// and game/assets/default/particles/*.svg (petal, leaf, flake, butterfly, firefly, mote, dust = soil-and-grass puff,
// sparkle, star, confetti_a/b, dot, note).
// Usage: node tools/art_env.js        Preview scenes + seam proof + recipe check: node tools/env_scenes.js
//
// Tiling: every layer is 1200 wide; every shape that crosses x = 0 / 1200 is drawn again at x ∓ 1200 (wrap()), edge curves
// use whole periods over 1200 px, so the left and right edges match exactly (docs/art/env_seams.png). The four seasons
// share ONE layout per layer (fixed seeds); only colours and season dressing change, so a crossfade never "moves" things.
// Colour rule: calm and DESATURATED (blue-grey mountains, sage hills, cream/olive tents, a pale sage meadow) so the
// answer colours (#E84A4A #3C8DE8 #FFD23F #4CC26B #FF9A2E #8E44AD #FF8FC0) on the beanies / signs pop.
//
// Layer anchors (env_scenes.js / render.js envLayout() has the screen maths; campY = the meadow top line on screen):
//   far    0 0 1200 720 : sky-transparent above the mountains (peaks ≥ y 300); two mountain ranges with snow caps, a far
//                         pine ridge and a green hill band; opaque from the hills down. Its bottom FAR_DROP = 60 px sits
//                         below campY (hidden by the mid band and the meadow).
//   mid    0 0 1200 300 : transparent above; a wooded ridge, the campsite (two tents, a campfire with smoke, a wooden
//                         sign, a lake edge with a canoe, birches / pines). Things stand on MID_BASE = 276; below it a
//                         band in the meadow's far colour (it meets the ground layer without a seam).
//   ground 0 0 1200 260 : the MEADOW the holes stand on: transparent above a soft wavy grass edge (y 18…46); solid from
//                         GROUND_LINE = 46 (= campY) down. Rows BODY0 = 130 … 260 are VERTICALLY tileable too: the renderer
//                         repeats that strip below the tile (shifted sideways) so the meadow fills any screen height.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const W = 1200;
const MOODS = ['spring', 'summer', 'autumn', 'winter'];
const MID_BASE = 276, GROUND_LINE = 46, BODY0 = 130, FAR_DROP = 60;
const TAU = Math.PI * 2, D2R = Math.PI / 180;
const f = n => (Math.round(n * 10) / 10).toString();

// ---------------- helpers ----------------
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hex = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
const mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase();
const P = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const R = (x, y, w, h, fill, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}"${extra}/>`;
const C = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${extra}/>`;
const E = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${extra}/>`;
const S = (d, col, w, extra = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const OL = (col, w) => ` stroke="${col}" stroke-width="${f(w)}" stroke-linejoin="round" stroke-linecap="round"`;
const op = a => ` opacity="${Math.round(a * 100) / 100}"`;
const poly = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z';
const line = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L');
const cp = (x, y, r) => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 1 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 1 ${f(-2 * r)} 0Z`;
const ep = (x, y, rx, ry) => `M${f(x - rx)} ${f(y)}a${f(rx)} ${f(ry)} 0 1 1 ${f(2 * rx)} 0a${f(rx)} ${f(ry)} 0 1 1 ${f(-2 * rx)} 0Z`;
const stops = s => s.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a !== 1 ? ` stop-opacity="${a}"` : ''}/>`).join('');
const rg = (id, s, extra = '') => `<radialGradient id="${id}"${extra}>${stops(s)}</radialGradient>`;
const lg = (id, s, extra = '') => `<linearGradient id="${id}"${extra}>${stops(s)}</linearGradient>`;
const V = ' x1="0" y1="0" x2="0" y2="1"';
function svg(w, h, body, defs = '', comment = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${comment ? `<!-- ${comment} -->` : ''}${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
}
/** draw fn(x) and again at x ∓ 1200 when the shape (half width `half`) crosses an edge */
function wrap(x, half, fn) { let o = fn(x, 0); if (x + half > W) o += fn(x - W, 1); if (x - half < 0) o += fn(x + W, 2); return o; }
function star4(cx, cy, r, k = 0.18) { return `M${f(cx)} ${f(cy - r)}Q${f(cx + r * k)} ${f(cy - r * k)} ${f(cx + r)} ${f(cy)}Q${f(cx + r * k)} ${f(cy + r * k)} ${f(cx)} ${f(cy + r)}Q${f(cx - r * k)} ${f(cy + r * k)} ${f(cx - r)} ${f(cy)}Q${f(cx - r * k)} ${f(cy - r * k)} ${f(cx)} ${f(cy - r)}Z`; }
function star5(cx, cy, r, ri = 0.48, rot = -90) { const pts = []; for (let k = 0; k < 10; k++) { const a = (rot + k * 36) * D2R, rr = k % 2 ? r * ri : r; pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]); } return poly(pts); }

// ---------------- sky (render.js SKY copies this; DESIGN §0.7) ----------------
const SKY = {
  spring: [[0, '#9FD3F2'], [1, '#E8F6F0']],
  summer: [[0, '#6EC1F0'], [1, '#D8F1FA']],
  autumn: [[0, '#F3C98F'], [1, '#FBE9CF']],
  winter: [[0, '#B9CDE3'], [1, '#EEF3F8']],
};
// ---------------- season palettes (calm, muted) ----------------
// GROUND = the meadow body colour (render.js GROUND_BOTTOM: the fill below the meadow strip repeats)
const GROUND = { spring: '#B9D19B', summer: '#B0CB8D', autumn: '#D3CA9C', winter: '#EDF2F7' };
const PAL = {
  spring: {
    m: { far: '#B9CCDF', farSh: '#A6BCD3', near: '#A3B8CC', nearSh: '#8DA5BD', rim: '#869EB6', snow: '#F6F9FC', snowSh: '#DAE3EE', cap: [0.26, 0.17] },
    hz: '#D9ECEC',
    fo: { far: '#B9D4B0', farSh: '#A9C8A0', farTree: '#97BC97', farTreeSh: '#87AE88', mid: '#A3C48D', midSh: '#95B880', midLine: '#8BAE77',
      con: '#76A084', conSh: '#668F74', conHi: '#8DB298', leaf: ['#A2C68A', '#EBCFD7', '#B2D099'], leafSh: ['#8FB77A', '#D9B8C3', '#9FC088'], trunk: '#9A806B', trunkSh: '#836A58' },
    me: { base: GROUND.spring, far: '#C4D9A9', hi: '#CEE1B6', rim: '#A2BF87', tuft: '#9AB880', tuftD: '#8BAA72', deco: 'flowers' },
    tent: ['#E4D8BE', '#BCC09A'], water: '#A8D3E2', waterHi: '#D3EBF2',
  },
  summer: {
    m: { far: '#B2C8DC', farSh: '#9FB8CF', near: '#98B1C7', nearSh: '#839DB6', rim: '#7B96B0', snow: '#F6F9FC', snowSh: '#D9E3ED', cap: [0.14, 0.04] },
    hz: '#D4EBF0',
    fo: { far: '#B0CDA3', farSh: '#A1C194', farTree: '#8BB389', farTreeSh: '#7BA57A', mid: '#97BC80', midSh: '#89B073', midLine: '#80A66B',
      con: '#6A977A', conSh: '#5A876A', conHi: '#82AA8F', leaf: ['#8BB777', '#99C182', '#A6C68A'], leafSh: ['#79A766', '#86B071', '#93B779'], trunk: '#957B66', trunkSh: '#7E6654' },
    me: { base: GROUND.summer, far: '#BDD59F', hi: '#C6DCA9', rim: '#9AB77D', tuft: '#93B277', tuftD: '#84A36A', deco: 'clover' },
    tent: ['#E6DAC0', '#B7BC93'], water: '#9ACBE0', waterHi: '#CDE8F2',
  },
  autumn: {
    m: { far: '#C9BFC9', farSh: '#B8AEBB', near: '#B1A7B6', nearSh: '#9E94A6', rim: '#958BA0', snow: '#F8F5F4', snowSh: '#E2DBDF', cap: [0.18, 0.08] },
    hz: '#F6E2C6',
    fo: { far: '#D6CDA8', farSh: '#C9BF98', farTree: '#C2AE86', farTreeSh: '#B39F78', mid: '#CCBF8D', midSh: '#BFB280', midLine: '#B2A574',
      con: '#6F8E79', conSh: '#5F7E6A', conHi: '#84A28E', leaf: ['#D4AD68', '#C98F68', '#D9C287'], leafSh: ['#C09A56', '#B47B56', '#C6AE74'], trunk: '#8F7462', trunkSh: '#785F50' },
    me: { base: GROUND.autumn, far: '#DCD3A8', hi: '#E2DAB2', rim: '#BDB384', tuft: '#B2A879', tuftD: '#A2986B', deco: 'leaves' },
    tent: ['#E6D7BA', '#B9B48C'], water: '#B7CACC', waterHi: '#DCE6E4',
  },
  winter: {
    m: { far: '#CCD9E8', farSh: '#B8C9DD', near: '#B2C4D9', nearSh: '#9CB1CA', rim: '#93A9C4', snow: '#FAFCFE', snowSh: '#DFE7F1', cap: [0.6, 0.5] },
    hz: '#EAF0F6',
    fo: { far: '#E3EAF1', farSh: '#D5DFE9', farTree: '#A3B8B5', farTreeSh: '#93AAA7', mid: '#DCE5EE', midSh: '#CCD8E4', midLine: '#BFCDDB',
      con: '#7B9A93', conSh: '#6A8983', conHi: '#90ADA6', leaf: null, leafSh: null, trunk: '#9E8C7F', trunkSh: '#86766B', snow: '#F9FBFD', snowSh: '#DCE5EF' },
    me: { base: GROUND.winter, far: '#F3F6FA', hi: '#F8FAFC', rim: '#CFDAE6', tuft: '#B9AB93', tuftD: '#A89A83', deco: 'snow' },
    tent: ['#E8E0CE', '#BFC2A4'], water: '#D8E5F0', waterHi: '#F4F8FB',
  },
};
const GROUND_BOTTOM = GROUND;

// =====================================================================================================
// shared tree shapes (ported from the fox camp generator)
// =====================================================================================================
function conifer(x, y, s, c, sh, hi, trunk, snow) {
  let o = P(poly([[x - 4 * s, y + 2], [x - 3 * s, y - 16 * s], [x + 3 * s, y - 16 * s], [x + 4 * s, y + 2]]), trunk);
  for (let i = 0; i < 3; i++) {
    const w = (34 - i * 8) * s, yb = y - 10 * s - i * 25 * s, yt = yb - 40 * s;
    const body = `M${f(x - w)} ${f(yb)}L${f(x - 4 * s)} ${f(yt + 3 * s)}Q${f(x)} ${f(yt - 2 * s)} ${f(x + 4 * s)} ${f(yt + 3 * s)}L${f(x + w)} ${f(yb)}Q${f(x)} ${f(yb + 7 * s)} ${f(x - w)} ${f(yb)}Z`;
    o += P(body, c);
    o += P(`M${f(x + 1 * s)} ${f(yt + 1 * s)}L${f(x + 4 * s)} ${f(yt + 3 * s)}L${f(x + w)} ${f(yb)}Q${f(x + w * 0.5)} ${f(yb + 5.5 * s)} ${f(x + w * 0.05)} ${f(yb + 6.8 * s)}Z`, sh);
    if (hi && i === 2) o += P(`M${f(x - 3 * s)} ${f(yt + 6 * s)}L${f(x - w * 0.55)} ${f(yb - 4 * s)}L${f(x - w * 0.35)} ${f(yb - 4 * s)}Z`, hi, op(0.7));
    if (snow) {
      const d = 17 * s;
      o += P(`M${f(x - w * 0.42)} ${f(yt + d)}L${f(x - 3.5 * s)} ${f(yt + 3 * s)}Q${f(x)} ${f(yt - 2 * s)} ${f(x + 3.5 * s)} ${f(yt + 3 * s)}L${f(x + w * 0.42)} ${f(yt + d)}Q${f(x + w * 0.25)} ${f(yt + d - 5 * s)} ${f(x + w * 0.1)} ${f(yt + d + 2 * s)}Q${f(x - w * 0.12)} ${f(yt + d - 5 * s)} ${f(x - w * 0.42)} ${f(yt + d)}Z`, snow[0]);
      o += P(`M${f(x - w * 0.88)} ${f(yb - 1)}Q${f(x)} ${f(yb + 5 * s)} ${f(x + w * 0.88)} ${f(yb - 1)}Q${f(x)} ${f(yb + 1 * s)} ${f(x - w * 0.88)} ${f(yb - 1)}Z`, snow[1]);
    }
  }
  return o;
}
function broadleaf(x, y, s, c, sh, trunk, trunkSh, hiCol) {
  let o = P(`M${f(x - 5 * s)} ${f(y + 2)}Q${f(x - 3 * s)} ${f(y - 18 * s)} ${f(x - 2.5 * s)} ${f(y - 36 * s)}L${f(x + 2.5 * s)} ${f(y - 36 * s)}Q${f(x + 3 * s)} ${f(y - 18 * s)} ${f(x + 5 * s)} ${f(y + 2)}Z`, trunk);
  o += P(`M${f(x + 0.5 * s)} ${f(y + 2)}Q${f(x + 1 * s)} ${f(y - 18 * s)} ${f(x + 0.8 * s)} ${f(y - 36 * s)}L${f(x + 2.5 * s)} ${f(y - 36 * s)}Q${f(x + 3 * s)} ${f(y - 18 * s)} ${f(x + 5 * s)} ${f(y + 2)}Z`, trunkSh);
  const puffs = [[-15, -44, 16], [14, -46, 17], [0, -62, 20], [-2, -40, 15]];
  o += P(puffs.map(([u, v, r]) => cp(x + u * s, y + v * s, r * s)).join(''), sh);
  o += P(puffs.map(([u, v, r]) => cp(x + (u - 2.5) * s, y + (v - 3.5) * s, r * 0.86 * s)).join(''), c);
  if (hiCol) o += E(x - 7 * s, y - 70 * s, 6 * s, 3.4 * s, hiCol, op(0.5) + ` transform="rotate(-25 ${f(x - 7 * s)} ${f(y - 70 * s)})"`);
  return o;
}
function birch(x, y, s, c, sh, snow) {   // a slim white birch with a small crown (or bare + snow)
  let o = P(`M${f(x - 3.4 * s)} ${f(y + 2)}L${f(x - 2 * s)} ${f(y - 70 * s)}L${f(x + 2 * s)} ${f(y - 70 * s)}L${f(x + 3.4 * s)} ${f(y + 2)}Z`, '#EFEAE0');
  o += S(`M${f(x - 2.6 * s)} ${f(y - 14 * s)}h${f(3 * s)}M${f(x)} ${f(y - 30 * s)}h${f(2.6 * s)}M${f(x - 2.2 * s)} ${f(y - 46 * s)}h${f(2.6 * s)}M${f(x - 0.6 * s)} ${f(y - 60 * s)}h${f(2 * s)}`, '#7E766C', 1.6 * s);
  if (!c) {
    o += S(`M${f(x)} ${f(y - 52 * s)}Q${f(x - 10 * s)} ${f(y - 62 * s)} ${f(x - 14 * s)} ${f(y - 80 * s)}M${f(x + 1 * s)} ${f(y - 58 * s)}Q${f(x + 10 * s)} ${f(y - 66 * s)} ${f(x + 12 * s)} ${f(y - 84 * s)}`, '#9C8F84', 2 * s);
    if (snow) o += E(x - 13 * s, y - 80 * s, 4.5 * s, 2.2 * s, snow) + E(x + 12 * s, y - 84 * s, 4.5 * s, 2.2 * s, snow);
    return o;
  }
  const puffs = [[-9, -74, 12], [9, -78, 13], [0, -90, 14]];
  o += P(puffs.map(([u, v, r]) => cp(x + u * s, y + v * s, r * s)).join(''), sh);
  o += P(puffs.map(([u, v, r]) => cp(x + (u - 2) * s, y + (v - 2.5) * s, r * 0.85 * s)).join(''), c);
  return o;
}
function bareTree(x, y, s, trunk, trunkSh, snow) {
  let o = P(`M${f(x - 5 * s)} ${f(y + 2)}Q${f(x - 3 * s)} ${f(y - 24 * s)} ${f(x - 2 * s)} ${f(y - 44 * s)}L${f(x + 2 * s)} ${f(y - 44 * s)}Q${f(x + 3 * s)} ${f(y - 24 * s)} ${f(x + 5 * s)} ${f(y + 2)}Z`, trunk);
  const br = `M${f(x)} ${f(y - 26 * s)}Q${f(x - 10 * s)} ${f(y - 36 * s)} ${f(x - 18 * s)} ${f(y - 56 * s)}M${f(x - 10 * s)} ${f(y - 40 * s)}L${f(x - 4 * s)} ${f(y - 58 * s)}M${f(x + 1 * s)} ${f(y - 32 * s)}Q${f(x + 12 * s)} ${f(y - 42 * s)} ${f(x + 17 * s)} ${f(y - 60 * s)}M${f(x + 11 * s)} ${f(y - 44 * s)}L${f(x + 22 * s)} ${f(y - 50 * s)}M${f(x)} ${f(y - 44 * s)}L${f(x + 2 * s)} ${f(y - 66 * s)}`;
  o += S(br, trunk, 3.6 * s) + S(`M${f(x + 1.5 * s)} ${f(y)}L${f(x + 1.5 * s)} ${f(y - 40 * s)}`, trunkSh, 2 * s);
  o += E(x - 18 * s, y - 57 * s, 5 * s, 2.6 * s, snow) + E(x + 17 * s, y - 61 * s, 5 * s, 2.6 * s, snow) + E(x + 2 * s, y - 67 * s, 4.5 * s, 2.4 * s, snow) + E(x - 6 * s, y - 41 * s, 6 * s, 2.4 * s, snow);
  return o;
}
function surfY(bumps, x, base) {
  let y = base;
  for (const b of bumps) for (const dx of [0, -W, W]) {
    const u = (x - (b.x + dx)) / b.rx; if (Math.abs(u) < 1) { const ry = base - b.top; y = Math.min(y, base - ry * Math.sqrt(1 - u * u)); }
  }
  return y;
}
function band(bumps, base, bottom) {
  let fill = `M0 ${base}H${W}V${bottom}H0Z`, hi = '';
  for (const b of bumps) {
    const ry = base - b.top;
    fill += wrap(b.x, b.rx, x => ep(x, base, b.rx, ry));
    hi += wrap(b.x, b.rx, x => `M${f(x - b.rx * 0.7)} ${f(base - ry * 0.55)}Q${f(x - b.rx * 0.45)} ${f(b.top + ry * 0.04)} ${f(x - b.rx * 0.02)} ${f(b.top + ry * 0.07)}Q${f(x - b.rx * 0.4)} ${f(b.top + ry * 0.2)} ${f(x - b.rx * 0.7)} ${f(base - ry * 0.55)}Z`);
  }
  const pts = []; for (let x = 0; x <= W; x += 6) pts.push([x, surfY(bumps, x, base)]);
  return { fill, hi, rim: line(pts) };
}

// =====================================================================================================
// FAR (0 0 1200 720): mountains + far pine ridge + hills; transparent sky above
// =====================================================================================================
function mountainLayout() {
  const r = rng(11), far = [], near = [];
  for (let i = 0; i < 6; i++) far.push({ x: i * 200 + 40 + r() * 120, top: 318 + r() * 70, b: 185 + r() * 60, j: [r() - 0.5, r() - 0.5, r() - 0.5, r() - 0.5] });
  for (let i = 0; i < 5; i++) near.push({ x: i * 240 + 70 + r() * 100, top: 425 + r() * 55, b: 170 + r() * 50, j: [r() - 0.5, r() - 0.5, r() - 0.5, r() - 0.5] });
  far.sort((a, b) => a.top - b.top); near.sort((a, b) => a.top - b.top);
  return { far, near };
}
const MLAY = mountainLayout();
function peakGeom(p, base) {
  const x = p.x, t = p.top, h = base - t, b = p.b;
  const L1 = [x - b * 0.52, t + h * (0.5 + p.j[0] * 0.12)], R1 = [x + b * 0.48, t + h * (0.46 + p.j[1] * 0.12)];
  const body = `M${f(x - b)} ${f(base)}L${f(L1[0])} ${f(L1[1])}L${f(x - 11)} ${f(t + 9)}Q${f(x)} ${f(t - 3)} ${f(x + 11)} ${f(t + 9)}L${f(R1[0])} ${f(R1[1])}L${f(x + b)} ${f(base)}Z`;
  const ridge = [[x + 1, t + 2], [x + b * 0.06, t + h * 0.3], [x - b * 0.04 + p.j[2] * 8, t + h * 0.55], [x + b * 0.12, t + h * 0.8], [x + b * 0.05, base + 4]];
  const shade = poly([...ridge, [x + b + 8, base + 4], [x + b + 8, t - 6], [x + 1, t - 6]]);
  return { body, shade };
}
function capPoly(p, depth) {
  const x = p.x, t = p.top, b = p.b, pts = [[x - b, t - 10], [x + b, t - 10]], n = 7;
  for (let i = n; i >= 0; i--) { const u = i / n; pts.push([x + b * (u * 2 - 1) * 0.9, t + depth * (i % 2 ? 0.78 : 1.06) + (i === 3 || i === 4 ? depth * 0.12 : 0)]); }
  return poly(pts);
}
function hillLayout() {
  const r = rng(23), far = [], mid = [], farTrees = [];
  for (let i = 0; i < 6; i++) far.push({ x: i * 200 + 50 + r() * 100, top: 560 + r() * 34, rx: 150 + r() * 50 });
  for (let i = 0; i < 5; i++) mid.push({ x: i * 240 + 40 + r() * 120, top: 618 + r() * 26, rx: 170 + r() * 50 });
  for (let i = 0; i < 40; i++) farTrees.push({ x: r() * W, s: 0.34 + r() * 0.16, kind: r() < 0.78 ? 'con' : 'leaf', c: Math.floor(r() * 3) });
  farTrees.sort((a, b) => a.s - b.s);
  return { far, mid, farTrees };
}
const HLAY = hillLayout();
function far(m) {
  const C = PAL[m].m, F = PAL[m].fo, wint = m === 'winter';
  let defs = '', o = '', id = 0;
  const range = (peaks, base, fill, sh, capFrac, rimW) => {
    for (const p of peaks) {
      const capD = capFrac > 0 ? (base - p.top) * capFrac : 0;
      o += wrap(p.x, p.b + 10, xx => {
        const q = Object.assign({}, p, { x: xx }), g = peakGeom(q, base + 30), k = id++;
        defs += `<clipPath id="k${k}"><path d="${g.body}"/></clipPath>`;
        let s2 = P(g.body, fill) + `<g clip-path="url(#k${k})">${P(g.shade, sh)}`;
        if (capD > 0) {
          defs += `<clipPath id="c${k}"><path d="${capPoly(q, capD)}"/></clipPath>`;
          s2 += `<g clip-path="url(#c${k})">${P(`M${f(xx - p.b - 10)} 0H${f(xx + p.b + 10)}V720H${f(xx - p.b - 10)}Z`, C.snow)}${P(g.shade, C.snowSh)}</g>`;
        }
        s2 += '</g>';
        if (rimW) s2 += S(g.body.replace(/Z$/, ''), C.rim, rimW, op(0.4));
        return s2;
      });
    }
  };
  range(MLAY.far, 720, C.far, C.farSh, C.cap[0], 0);
  // aerial haze between the two ranges (the far range sinks into the sky colour)
  defs += lg('hz1', [[0, PAL[m].hz, 0], [1, PAL[m].hz, 0.55]], V);
  o += R(0, 430, W, 290, 'url(#hz1)');
  range(MLAY.near, 720, C.near, C.nearSh, C.cap[1], 2.5);
  defs += lg('hz2', [[0, PAL[m].hz, 0], [1, PAL[m].hz, 0.45]], V);
  o += R(0, 520, W, 200, 'url(#hz2)');
  // far pine ridge on a hill band, then a second (nearer) hill band
  const b1 = band(HLAY.far, 650, 720);
  o += P(b1.fill, F.far) + P(b1.hi, '#FFFFFF', op(0.12));
  for (const t of HLAY.farTrees) {
    const y = surfY(HLAY.far, t.x, 650) + 6;
    o += wrap(t.x, 30, xx => t.kind === 'con' || wint
      ? conifer(xx, y, t.s, F.farTree, F.farTreeSh, null, F.farTreeSh, wint ? [F.snow, F.snow] : null)
      : broadleaf(xx, y, t.s, F.leaf ? F.leaf[t.c] : F.farTree, F.leafSh ? F.leafSh[t.c] : F.farTreeSh, F.farTreeSh, F.farTreeSh, null));
  }
  const b2 = band(HLAY.mid, 690, 720);
  o += P(b2.fill, F.mid) + P(b2.hi, '#FFFFFF', op(0.14)) + S(b2.rim, F.midLine, 2.5, op(0.55));
  return svg(1200, 720, o, defs, `campsite far: mountains + hills, season ${m}; sky above is transparent (render SKY ${SKY[m].map(s => s[1]).join(' → ')})`);
}

// =====================================================================================================
// MID (0 0 1200 300): the campsite on the far side of the meadow. Things stand on MID_BASE.
// =====================================================================================================
function midLayout() {
  const r = rng(31), ridge = [], trees = [];
  for (let i = 0; i < 6; i++) ridge.push({ x: i * 200 + 60 + r() * 80, top: 226 + r() * 22, rx: 150 + r() * 40 });
  // groves leave room for the tents (x ≈ 250…520), the fire (≈ 600) and the lake (≈ 790…1090)
  const groves = [[72, 5, 1], [175, 2, 0.8], [560, 2, 0.75], [720, 3, 0.9], [1130, 4, 1]];
  for (const [gx, n, k] of groves) for (let i = 0; i < n; i++) trees.push({ x: gx + (i - (n - 1) / 2) * 34 + (r() - 0.5) * 16, s: (0.62 + r() * 0.34) * k, kind: r() < 0.5 ? 'con' : r() < 0.5 ? 'birch' : 'leaf', c: Math.floor(r() * 3), dy: r() * 8 });
  trees.sort((a, b) => a.dy - b.dy);
  return { ridge, trees };
}
const MDL = midLayout();
function tent(x, y, s, m, col, door) {   // an A-frame canvas tent, base centre (x, y)
  const p = PAL[m], c = col, sh = mix(col, '#5E5240', 0.16), ln = mix(col, '#4A3F30', 0.45), hi = mix(col, '#FFFFFF', 0.4);
  const X = u => f(x + (u - 130) * s), Y = v => f(y + (v - 192) * s);
  let o = E(x, y + 1, 118 * s, 6 * s, '#000000', op(0.1));
  o += S(`M${X(128)} ${Y(34)}L${X(18)} ${Y(192)}M${X(134)} ${Y(34)}L${X(246)} ${Y(192)}`, ln, 1.6 * s, op(0.7));
  o += P(`M${X(130)} ${Y(30)}L${X(34)} ${Y(192)}H${X(226)}Z`, c, OL(ln, 3.4 * s));
  o += P(`M${X(130)} ${Y(30)}L${X(226)} ${Y(192)}H${X(186)}Z`, sh);
  o += P(`M${X(130)} ${Y(30)}L${X(238)} ${Y(186)}L${X(226)} ${Y(192)}Z`, sh, OL(ln, 2.6 * s));
  o += P(`M${X(126)} ${Y(40)}L${X(74)} ${Y(132)}L${X(86)} ${Y(132)}Z`, hi, op(0.75));
  if (m === 'winter') {   // snow on the ridge + a snow hem
    o += P(`M${X(130)} ${Y(28)}L${X(84)} ${Y(106)}Q${X(98)} ${Y(98)} ${X(108)} ${Y(108)}Q${X(122)} ${Y(96)} ${X(136)} ${Y(106)}Q${X(152)} ${Y(96)} ${X(166)} ${Y(110)}Q${X(180)} ${Y(100)} ${X(184)} ${Y(104)}Z`, p.fo.snow, OL(p.fo.snowSh, 1.6 * s));
    o += P(`M${X(34)} ${Y(192)}Q${X(130)} ${Y(178)} ${X(232)} ${Y(190)}L${X(226)} ${Y(194)}H${X(34)}Z`, p.fo.snow);
  }
  const dr = door ? mix(col, '#3E3428', 0.55) : mix(col, '#3E3428', 0.42);
  o += P(`M${X(130)} ${Y(82)}L${X(96)} ${Y(192)}H${X(164)}Z`, dr) + P(`M${X(130)} ${Y(82)}L${X(164)} ${Y(192)}H${X(146)}Z`, mix(dr, '#000000', 0.12));
  o += P(`M${X(130)} ${Y(82)}L${X(96)} ${Y(192)}H${X(112)}Q${X(118)} ${Y(150)} ${X(130)} ${Y(82)}Z`, mix(col, '#FFFFFF', 0.1), OL(ln, 2 * s));
  o += S(`M${X(130)} ${Y(30)}L${X(130)} ${Y(16)}`, ln, 3.4 * s) + C(+X(130), +Y(14), 3.4 * s, ln);
  o += P(`M${X(131)} ${Y(16)}L${X(150)} ${Y(21)}L${X(131)} ${Y(26)}Z`, mix('#A9BF9A', col, 0.2), OL(ln, 1.2 * s));
  return o;
}
function campfire(x, y, s, m) {   // stones + crossed logs + a small calm flame + a smoke wisp (base centre x, y)
  const st = { c: '#ABA69E', sh: '#918C84', ln: '#716C65' }, wd = { c: '#9A6B4A', ln: '#5E3D29', end: '#DDB98E' };
  const X = u => x + (u - 100) * s, Y = v => y + (v - 128) * s;
  const stone = (u, v, rx, ry) => E(X(u), Y(v), rx * s, ry * s, st.c, OL(st.ln, 2.2 * s)) + E(X(u), Y(v) + ry * 0.35 * s, rx * 0.8 * s, ry * 0.45 * s, st.sh, op(0.7));
  let o = E(x, y, 86 * s, 9 * s, '#000000', op(0.1));
  // smoke (behind everything, rising, drifting right)
  o += S(`M${f(X(100))} ${f(Y(70))}Q${f(X(84))} ${f(Y(30))} ${f(X(108))} ${f(Y(-4))}T${f(X(120))} ${f(Y(-80))}`, m === 'winter' ? '#E9EEF3' : '#EEF0F0', 14 * s, op(0.45));
  o += S(`M${f(X(108))} ${f(Y(-4))}Q${f(X(132))} ${f(Y(-40))} ${f(X(120))} ${f(Y(-80))}`, '#FFFFFF', 7 * s, op(0.35));
  o += stone(48, 110, 17, 11) + stone(80, 103, 16, 10) + stone(120, 103, 16, 10) + stone(152, 110, 17, 11);
  // flame (muted warm, small: decoration, never an answer colour at full strength)
  o += P(`M${f(X(76))} ${f(Y(112))}Q${f(X(70))} ${f(Y(80))} ${f(X(90))} ${f(Y(58))}Q${f(X(92))} ${f(Y(76))} ${f(X(100))} ${f(Y(80))}Q${f(X(98))} ${f(Y(54))} ${f(X(112))} ${f(Y(40))}Q${f(X(116))} ${f(Y(70))} ${f(X(124))} ${f(Y(84))}Q${f(X(132))} ${f(Y(96))} ${f(X(124))} ${f(Y(112))}Z`, '#F0B070');
  o += P(`M${f(X(88))} ${f(Y(112))}Q${f(X(86))} ${f(Y(92))} ${f(X(98))} ${f(Y(78))}Q${f(X(102))} ${f(Y(92))} ${f(X(108))} ${f(Y(88))}Q${f(X(118))} ${f(Y(100))} ${f(X(112))} ${f(Y(112))}Z`, '#FCDDA0');
  const log = (u1, v1, u2, v2, r) => {
    const x1 = X(u1), y1 = Y(v1), x2 = X(u2), y2 = Y(v2), rr = r * s, dg = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
    return S(`M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}`, wd.ln, 2 * rr + 4 * s) + S(`M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}`, wd.c, 2 * rr) +
      E(x2, y2, rr * 0.6, rr + 1 * s, wd.end, OL(wd.ln, 2 * s) + ` transform="rotate(${f(dg)} ${f(x2)} ${f(y2)})"`);
  };
  o += log(52, 122, 136, 96, 8.5) + log(148, 122, 64, 96, 8.5);
  o += stone(30, 122, 18, 11) + stone(66, 126, 19, 11) + stone(100, 128, 19, 10) + stone(134, 126, 19, 11) + stone(170, 122, 18, 11);
  if (m === 'winter') for (const [u, v, rx] of [[30, 113, 14], [100, 120, 14], [170, 113, 14]]) o += E(X(u), Y(v), rx * s, 4 * s, PAL.winter.fo.snow);
  return o;
}
function sign(x, y, s, m) {   // a wooden trail sign: post + a board with a carved tent and an arrow (no text)
  const wd = '#C6A274', wdD = '#8E6A46', ln = '#6E5034';
  let o = E(x, y, 26 * s, 4 * s, '#000000', op(0.1));
  o += R(x - 4 * s, y - 70 * s, 8 * s, 70 * s, wd, OL(ln, 2.2 * s));
  o += P(`M${f(x - 34 * s)} ${f(y - 74 * s)}H${f(x + 26 * s)}L${f(x + 38 * s)} ${f(y - 62 * s)}L${f(x + 26 * s)} ${f(y - 50 * s)}H${f(x - 34 * s)}Z`, wd, OL(ln, 2.4 * s));
  o += S(`M${f(x - 30 * s)} ${f(y - 66 * s)}H${f(x + 20 * s)}`, mix(wd, '#FFFFFF', 0.3), 1.6 * s, op(0.8));
  o += P(`M${f(x - 18 * s)} ${f(y - 70 * s)}L${f(x - 27 * s)} ${f(y - 54 * s)}H${f(x - 9 * s)}Z`, wdD) + S(`M${f(x - 2 * s)} ${f(y - 62 * s)}H${f(x + 22 * s)}M${f(x + 16 * s)} ${f(y - 67 * s)}L${f(x + 22 * s)} ${f(y - 62 * s)}L${f(x + 16 * s)} ${f(y - 57 * s)}`, wdD, 2.6 * s);
  if (m === 'winter') o += P(`M${f(x - 35 * s)} ${f(y - 74 * s)}Q${f(x)} ${f(y - 82 * s)} ${f(x + 27 * s)} ${f(y - 74 * s)}Z`, PAL.winter.fo.snow);
  if (m === 'spring' || m === 'summer') for (const [dx, c] of [[-10, '#FFFFFF'], [8, '#F6E7B0']]) o += C(x + dx * s, y - 4 * s, 3 * s, c) + C(x + dx * s, y - 4 * s, 1.2 * s, '#E2C36E');
  return o;
}
function lake(x0, x1, y, m) {   // a lake edge behind the meadow: water band with shore, reeds and a canoe
  const p = PAL[m], cx = (x0 + x1) / 2, rx = (x1 - x0) / 2;
  let o = E(cx, y + 2, rx + 8, 22, mix(p.me.far, '#6E6A55', 0.12));
  o += E(cx, y, rx, 18, p.water) + E(cx - rx * 0.1, y - 4, rx * 0.7, 6, p.waterHi, op(0.7));
  o += S(`M${f(cx - rx * 0.6)} ${f(y + 6)}h${f(rx * 0.3)}M${f(cx + rx * 0.1)} ${f(y + 9)}h${f(rx * 0.35)}`, p.waterHi, 2.2, op(0.9));
  if (m === 'winter') o += S(`M${f(cx - rx * 0.7)} ${f(y - 2)}l${f(rx * 0.25)} -4M${f(cx + rx * 0.3)} ${f(y + 3)}l${f(rx * 0.3)} -5`, '#FFFFFF', 2.4, op(0.9));
  // canoe pulled up on the near shore (muted wood, never an answer colour)
  const kx = cx + rx * 0.35, ky = y + 12, hull = '#B98C66', hullD = '#8A6446', hullL = '#D7B48E';
  o += E(kx, ky + 6, 62, 5, '#000000', op(0.1));
  o += P(`M${f(kx - 64)} ${f(ky - 8)}Q${f(kx)} ${f(ky + 16)} ${f(kx + 64)} ${f(ky - 8)}Q${f(kx + 60)} ${f(ky + 2)} ${f(kx + 50)} ${f(ky + 4)}H${f(kx - 50)}Q${f(kx - 60)} ${f(ky + 2)} ${f(kx - 64)} ${f(ky - 8)}Z`, hull, OL(hullD, 2.4));
  o += S(`M${f(kx - 60)} ${f(ky - 6)}Q${f(kx)} ${f(ky + 6)} ${f(kx + 60)} ${f(ky - 6)}`, hullL, 2.6);
  o += S(`M${f(kx - 20)} ${f(ky - 1)}V${f(ky + 4)}M${f(kx + 20)} ${f(ky - 1)}V${f(ky + 4)}`, hullD, 2);
  o += S(`M${f(kx + 6)} ${f(ky - 14)}L${f(kx + 70)} ${f(ky + 4)}`, hullD, 3) + E(kx + 74, ky + 5, 8, 4, hull, OL(hullD, 2) + ` transform="rotate(16 ${f(kx + 74)} ${f(ky + 5)})"`);
  if (m === 'winter') o += P(`M${f(kx - 60)} ${f(ky - 7)}Q${f(kx)} ${f(ky + 2)} ${f(kx + 60)} ${f(ky - 7)}Q${f(kx)} ${f(ky - 3)} ${f(kx - 60)} ${f(ky - 7)}Z`, PAL.winter.fo.snow);
  // reeds on the left shore
  const rc = m === 'winter' ? '#B7AE9C' : m === 'autumn' ? '#B7A56F' : '#86A86E';
  for (let k = 0; k < 6; k++) { const rx2 = x0 + 18 + k * 7; o += S(`M${f(rx2)} ${f(y + 10)}Q${f(rx2 - 2)} ${f(y - 10)} ${f(rx2 + (k % 2 ? 3 : -3))} ${f(y - 22 - (k % 3) * 5)}`, rc, 2.2); if (k % 2 === 0) o += E(rx2 + (k % 2 ? 3 : -3), y - 18 - (k % 3) * 5, 2.4, 6, '#9C7E5C'); }
  return o;
}
function mid(m) {
  const p = PAL[m], F = p.fo, wint = m === 'winter';
  let o = '';
  // the wooded ridge behind the camp
  const rb = band(MDL.ridge, 286, 300);
  o += P(rb.fill, F.midSh) + P(rb.hi, '#FFFFFF', op(0.12));
  for (const t of MDL.trees) {
    const y = Math.min(MID_BASE - 4, surfY(MDL.ridge, t.x, 286) + 22 + t.dy);
    o += wrap(t.x, 40, xx => {
      if (t.kind === 'con') return conifer(xx, y, t.s, F.con, F.conSh, F.conHi, F.trunk, wint ? [F.snow, F.snowSh] : null);
      if (t.kind === 'birch') return birch(xx, y, t.s, wint ? null : F.leaf[(t.c + 1) % 3], wint ? null : F.leafSh[(t.c + 1) % 3], F.snow);
      if (wint) return bareTree(xx, y, t.s, F.trunk, F.trunkSh, F.snow);
      return broadleaf(xx, y, t.s, F.leaf[t.c], F.leafSh[t.c], F.trunk, F.trunkSh, '#FFFFFF');
    });
  }
  // the lake (behind the camp line), the camp things on MID_BASE
  o += lake(790, 1090, MID_BASE - 14, m);
  // the meadow's far band (meets the ground layer's edge; wavy top, period 1200)
  const top = x => MID_BASE - 8 + 4 * Math.sin(TAU * x / W * 3 + 0.4) + 2 * Math.sin(TAU * x / W * 8 + 1.3);
  const pts = []; for (let x = 0; x <= W; x += 10) pts.push([x, top(x)]);
  o += P(line(pts) + `L${W} 300L0 300Z`, p.me.far);
  o += sign(170, MID_BASE + 2, 0.9, m);
  o += tent(330, MID_BASE + 4, 0.62, m, p.tent[0], 0) + tent(478, MID_BASE + 6, 0.5, m, p.tent[1], 1);
  o += campfire(600, MID_BASE + 6, 0.5, m);
  // a stump seat + a little stack of firewood
  o += E(660, MID_BASE + 6, 20, 4, '#000000', op(0.1)) + R(646, MID_BASE - 14, 28, 20, '#A57A57', OL('#634430', 2)) + E(660, MID_BASE - 14, 14, 4, '#E2C49C', OL('#634430', 2));
  if (wint) o += E(660, MID_BASE - 16, 14, 4, F.snow);
  return svg(1200, 300, o, '', `campsite mid, season ${m}; things stand on y ${MID_BASE}; meadow far colour ${p.me.far} below`);
}

// =====================================================================================================
// GROUND (0 0 1200 260): the meadow
// =====================================================================================================
const edgeY = x => 32 + 7 * Math.sin(TAU * x / W * 2 + 0.7) + 5 * Math.sin(TAU * x / W * 3 + 1.9) + 2 * Math.sin(TAU * x / W * 7 + 0.3);
function meadowLayout() {
  const r = rng(57), tufts = [], decos = [], fringe = [], body = [];
  for (let i = 0; i < 34; i++) tufts.push({ x: r() * W, y: 56 + r() * (BODY0 - 56 - 8), s: 0.55 + r() * 0.35 });
  for (let i = 0; i < 42; i++) decos.push({ x: r() * W, y: 52 + r() * (BODY0 - 60), s: 0.6 + r() * 0.35, c: Math.floor(r() * 3), a: r() * 360, k: r() });
  // the vertically tileable strip BODY0…260: tufts + decos with a little more size (closer to the child)
  for (let i = 0; i < 40; i++) body.push({ x: r() * W, y: BODY0 + r() * (260 - BODY0), s: 0.85 + r() * 0.45, c: Math.floor(r() * 3), a: r() * 360, k: r(), tuft: r() < 0.5 });
  for (let x = 6; x < W; x += 15) fringe.push({ x: x + (r() - 0.5) * 6, h: 5 + r() * 6, l: r() < 0.5 });
  return { tufts, decos, fringe, body };
}
const MEL = meadowLayout();
function tuft(x, y, s, col) {
  return S(`M${f(x - 7 * s)} ${f(y - 7 * s)}Q${f(x - 3 * s)} ${f(y - 2 * s)} ${f(x - 1 * s)} ${f(y)}M${f(x)} ${f(y - 11 * s)}L${f(x)} ${f(y)}M${f(x + 7 * s)} ${f(y - 8 * s)}Q${f(x + 3 * s)} ${f(y - 2 * s)} ${f(x + 1 * s)} ${f(y)}`, col, 2.4 * s);
}
function deco(kind, d, x, y, s) {
  if (kind === 'flowers') {   // tiny daisies + pale blossoms (white / blush / cream: never an answer colour)
    if (d.k > 0.62) return '';
    const col = ['#FFFFFF', '#F4DCE2', '#FBF1CC'][d.c];
    let q = ''; for (let k = 0; k < 5; k++) { const a = k * TAU / 5 + d.a * D2R; q += C(x + Math.cos(a) * 3.4 * s, y + Math.sin(a) * 3.4 * s, 2.6 * s, col); }
    return q + C(x, y, 1.8 * s, '#E6CF8E');
  }
  if (kind === 'clover') {
    if (d.k > 0.6) return '';
    if (d.c === 0) { let q = ''; for (let k = 0; k < 8; k++) { const a = k * TAU / 8; q += E(x + Math.cos(a) * 3.5 * s, y + Math.sin(a) * 3.5 * s, 2.4 * s, 1.6 * s, '#FFFFFF', ` transform="rotate(${f(k * 45)} ${f(x + Math.cos(a) * 3.5 * s)} ${f(y + Math.sin(a) * 3.5 * s)})"`); } return q + C(x, y, 2 * s, '#EAD48E'); }
    return [0, 1, 2].map(k => { const a = -Math.PI / 2 + k * TAU / 3; return C(x + Math.cos(a) * 3.1 * s, y + Math.sin(a) * 3.1 * s, 3 * s, '#98B97C'); }).join('');
  }
  if (kind === 'leaves') {   // fallen leaves, desaturated ochre / rust / straw
    if (d.k > 0.7) return '';
    const ls = s * 1.4, [c, cd] = [['#D2B270', '#BA985C'], ['#C9997A', '#AF7F62'], ['#D8C792', '#BEAC79']][d.c];
    return `<g transform="rotate(${f(d.a)} ${f(x)} ${f(y)})">${P(`M${f(x - 7 * ls)} ${f(y)}Q${f(x)} ${f(y - 5.5 * ls)} ${f(x + 7 * ls)} ${f(y)}Q${f(x)} ${f(y + 5.5 * ls)} ${f(x - 7 * ls)} ${f(y)}Z`, c)}${S(`M${f(x - 6 * ls)} ${f(y)}L${f(x + 6 * ls)} ${f(y)}`, cd, 1.1)}</g>`;
  }
  // snow: soft drift shadows + a few glints
  if (d.k < 0.4) return E(x, y, 26 * s, 3.6 * s, '#DDE6F0', op(0.85)) + E(x - 4 * s, y - 1.6 * s, 20 * s, 2 * s, '#FFFFFF', op(0.8));
  if (d.k < 0.55) return C(x, y, 1.5, '#FFFFFF') + C(x + 9, y - 3, 1.1, '#FFFFFF');
  return '';
}
function ground(m) {
  const C2 = PAL[m].me, L = MEL, wint = m === 'winter';
  let o = '', defs = '';
  const pts = []; for (let x = 0; x <= W; x += 10) pts.push([x, edgeY(x)]);
  o += P(line(pts) + `L${W} 260L0 260Z`, C2.base);
  // the far part of the meadow is lighter (aerial perspective); it reaches the base colour above BODY0 so the strip tiles
  defs += lg('fa', [[0, C2.far, 1], [0.55, C2.far, 0.55], [1, C2.far, 0]], V);
  o += P(line(pts) + `L${W} ${BODY0 - 10}L0 ${BODY0 - 10}Z`, 'url(#fa)');
  const hiPts = pts.map(([x, y]) => [x, y + 3]), loPts = pts.map(([x, y]) => [x, y + 16]).reverse();
  o += P(poly([...hiPts, ...loPts]), C2.hi, op(0.7));
  if (wint) o += S(line(pts), C2.rim, 2.6);
  else {
    let fr = '';
    for (const b of L.fringe) {
      const y = edgeY(b.x) + 2;
      fr += wrap(b.x, 6, xx => `M${f(xx - 4)} ${f(y)}Q${f(xx + (b.l ? -2 : 2))} ${f(y - b.h * 0.6)} ${f(xx + (b.l ? -3 : 3))} ${f(y - b.h)}Q${f(xx + (b.l ? 1 : -1))} ${f(y - b.h * 0.4)} ${f(xx + 4)} ${f(y)}Z`);
    }
    o += P(fr, C2.far) + S(line(pts), C2.rim, 2.2, op(0.7));
  }
  // the near meadow (between the edge and BODY0): small tufts + season dressing
  for (const t of L.tufts) {
    const y = Math.max(t.y, edgeY(t.x) + 14);
    o += wrap(t.x, 10, xx => tuft(xx, y, t.s * (wint ? 0.75 : 1), C2.tuft));
  }
  for (const d of L.decos) {
    const y = Math.max(d.y, edgeY(d.x) + 12);
    o += wrap(d.x, 30, xx => deco(C2.deco, d, xx, y, d.s));
  }
  // the vertically tileable strip: everything that crosses BODY0 / 260 is drawn again 130 px up / down
  const H2 = 260 - BODY0;
  for (const d of L.body) {
    const draw = yy => wrap(d.x, 30, xx => d.tuft && !(wint && d.k < 0.6) ? tuft(xx, yy, d.s * (wint ? 0.8 : 1.05), C2.tuftD) : deco(C2.deco, d, xx, yy, d.s * 1.1));
    o += draw(d.y);
    if (d.y + 30 > 260) o += draw(d.y - H2);
    if (d.y - 30 < BODY0) o += draw(d.y + H2);
  }
  return svg(1200, 260, o, defs, `meadow, season ${m}; transparent above the grass edge (y ${f(Math.min(...pts.map(p => p[1])))}…${f(Math.max(...pts.map(p => p[1])))}); solid from ${GROUND_LINE}; rows ${BODY0}…260 tile vertically; base ${C2.base}`);
}

// =====================================================================================================
// SUN, CLOUDS, RAINBOW
// =====================================================================================================
function sun() {
  const d = rg('h', [[0, '#FFF8E2', 0.9], [0.45, '#FFF4DA', 0.38], [1, '#FFF4DA', 0]]) + rg('disc', [[0, '#FFFCEB'], [0.7, '#FFF3C9'], [1, '#FBE6AE']], ' cx="0.4" cy="0.38" r="0.65"');
  let rays = '';
  for (let k = 0; k < 12; k++) { const a = (k * 30 + 15) * D2R, r0 = 58, r1 = k % 2 ? 72 : 80; rays += `M${f(100 + r0 * Math.cos(a))} ${f(100 + r0 * Math.sin(a))}L${f(100 + r1 * Math.cos(a))} ${f(100 + r1 * Math.sin(a))}`; }
  return svg(200, 200, C(100, 100, 98, 'url(#h)') + S(rays, '#FFF0C2', 8, op(0.85)) + C(100, 100, 47, '#F6E3AA') + C(100, 100, 43, 'url(#disc)') + E(86, 84, 13, 8, '#FFFFFF', op(0.85) + ' transform="rotate(-35 86 84)"'), d);
}
function cloud(type) {
  const blobs = type === 'a' ? [[66, 92, 34], [114, 70, 46], [170, 62, 44], [214, 82, 36], [250, 98, 26], [38, 104, 22]] : [[58, 94, 26], [98, 78, 34], [146, 72, 40], [194, 84, 32], [234, 98, 24], [34, 106, 18]];
  const sh = '#E4E7EF', ol = '#D6DAE6';
  const base = 'M22 104Q22 126 46 126L258 126Q280 126 278 106L272 96L26 96Z';
  let o = P(base, sh, OL(ol, 3));
  for (const [x, y, r] of blobs) o += C(x, y, r, sh, OL(ol, 3));
  o += P(base, sh);
  for (const [x, y, r] of blobs) o += C(x, y, r, sh);
  for (const [x, y, r] of blobs) o += C(x - r * 0.1, y - r * 0.13, r * 0.85, '#FFFFFF');
  o += P('M32 104Q36 114 52 114L248 114Q266 114 268 104Z', '#FFFFFF');
  return svg(300, 140, o);
}
function rainbow() {   // a soft pastel rainbow (celebration art; 0 0 600 300)
  const arc = (cx, cy, r) => `M${f(cx - r)} ${f(cy)}A${f(r)} ${f(r)} 0 0 1 ${f(cx + r)} ${f(cy)}`;
  const bands = ['#F4A9B6', '#F8C9A2', '#F6E2A4', '#C0E2BE', '#AACFEE', '#C8B9EC'];
  let o = S(arc(300, 286, 264), '#FFFFFF', 6, op(0.8));
  bands.forEach((col, i) => { o += S(arc(300, 286, 262 - 18 * (i + 0.5)), col, 18.8); });
  o += S(arc(300, 286, 262 - 18 * 6 - 2), '#FFFFFF', 4, op(0.7));
  return svg(600, 300, o);
}

// =====================================================================================================
// PARTICLES (0 0 32 32, centred)
// =====================================================================================================
function particles() {
  const out = {};
  const S32 = (body, defs) => svg(32, 32, body, defs);
  // season particles (own colours, muted)
  out.petal = S32(P('M16 3Q25 9 24 19Q22 28 16 29Q10 28 8 19Q7 9 16 3Z', '#F6CAD6', OL('#E0A7B8', 1.5)) + P('M16 3Q14 7 16 9Q18 7 16 3Z', '#E0A7B8') + S('M12 13Q12 20 15 24', '#FCE6EC', 2.4));
  out.leaf = S32(`<g transform="rotate(15 16 16)">${P('M16 3Q19 7 19 10Q23 7 27 9Q25 13 23 15Q27 17 27 20Q22 21 19 20Q19 24 16 26Q13 24 13 20Q10 21 5 20Q5 17 9 15Q7 13 5 9Q9 7 13 10Q13 7 16 3Z', '#CF9F68', OL('#A47548', 1.5))}${S('M16 8V30M16 17L9 12M16 17L23 12', '#A47548', 1.3)}${P('M16 5Q18 8 18 11Q16 12 15 10Z', '#E2BC88', op(0.8))}</g>`);
  out.flake = S32(C(16, 16, 15, 'url(#sn)') + S('M16 5V27M6.5 10.5L25.5 21.5M6.5 21.5L25.5 10.5', '#BFD0E3', 3.8) + S('M16 5V27M6.5 10.5L25.5 21.5M6.5 21.5L25.5 10.5', '#FFFFFF', 2.2) +
    S('M16 9l-3 -3M16 9l3 -3M16 23l-3 3M16 23l3 3M9.9 12.5l-4 .8M9.9 12.5l-1.2 -3.9M22.1 19.5l4 -.8M22.1 19.5l1.2 3.9M9.9 19.5l-1.2 3.9M9.9 19.5l-4 -.8M22.1 12.5l1.2 -3.9M22.1 12.5l4 .8', '#FFFFFF', 1.6) +
    C(16, 16, 3, '#FFFFFF') + C(16, 16, 1.4, '#E3ECF6'), rg('sn', [[0, '#FFFFFF', 0.7], [0.5, '#EEF4FA', 0.35], [1, '#E6EEF7', 0]]));
  out.butterfly = S32(P('M15.5 15Q8 4 3.5 8Q1 13 7 16Q2 21 6.5 25Q11 27 15.5 18Z', '#F7EFC6', OL('#C9B47E', 1.4)) +
    P('M16.5 15Q24 4 28.5 8Q31 13 25 16Q30 21 25.5 25Q21 27 16.5 18Z', '#F3E8BC', OL('#C9B47E', 1.4)) +
    C(7.5, 11, 2.2, '#F2CFD8') + C(24.5, 11, 2.2, '#F2CFD8') + C(8.5, 21, 1.4, '#FFFFFF') + C(23.5, 21, 1.4, '#FFFFFF') + R(15, 10, 2, 13, '#6E6258', ' rx="1"') + S('M15.6 10.5Q14 7 12.5 6M16.4 10.5Q18 7 19.5 6', '#6E6258', 1));
  // firefly: a tiny round bug with a glowing yellow-green tail (DESIGN §0.5 colours)
  out.firefly = S32(C(16, 18, 15, 'url(#ff)') + E(16, 20, 5, 5.6, '#E9FF8A') + C(16, 20, 2.6, '#FBFFE0') + E(16, 13, 4, 3.6, '#5E5A50') +
    E(11.5, 12.5, 4.6, 2.6, '#FFFFFF', op(0.65) + ' transform="rotate(-25 11.5 12.5)"') + E(20.5, 12.5, 4.6, 2.6, '#FFFFFF', op(0.65) + ' transform="rotate(25 20.5 12.5)"') +
    S('M14.5 10Q13 7 11.5 6.5M17.5 10Q19 7 20.5 6.5', '#5E5A50', 1),
    rg('ff', [[0, '#F0FFB0', 0.9], [0.4, '#E9FF8A', 0.35], [1, '#E9FF8A', 0]]));
  // mote: a warm sun mote (pale gold glow, cream core)
  out.mote = S32(C(16, 16, 15, 'url(#m)') + C(16, 16, 3, '#FFFBEE', op(0.95)), rg('m', [[0, '#FFF1CF', 0.85], [0.4, '#FFEBC0', 0.3], [1, '#FFEBC0', 0]]));
  // dust: a puff of soil and grass bits (pale earthy puff + darker soil crumbs + two grass blades). Pale enough that a
  // multiply tint still reads; untinted it is already a soil puff.
  out.dust = S32(C(11, 19, 7.5, '#D9C6A8') + C(17, 14, 9, '#D9C6A8') + C(23, 19.5, 6.5, '#D9C6A8') + R(5, 19, 23, 7.5, '#D9C6A8', ' rx="3.7"') +
    C(10.2, 18, 6, '#EDE2CF') + C(16.2, 12.8, 7.4, '#F1E8D8') + C(22.4, 18.5, 5, '#EDE2CF') +
    C(4.5, 9, 1.9, '#8A6A4A') + C(27, 8, 1.6, '#7A5C40') + C(23, 3.8, 1.3, '#8A6A4A') + C(9, 4, 1.2, '#7A5C40') + C(28.5, 27, 1.4, '#8A6A4A') +
    S('M3 26Q5 22 4 18M29 17Q27 13 29.5 10', '#8DB36B', 1.8) + S('M13 4.5L15.5 1.8', '#7FA65E', 1.5));
  out.sparkle = S32(C(16, 16, 15, 'url(#k)') + P(star4(16, 16, 15, 0.12), '#FFFFFF') + P(star4(16, 16, 8, 0.14), '#FFFFFF') + C(16, 16, 2.4, '#FFFFFF'), rg('k', [[0, '#FFF6E2', 0.65], [1, '#FFF6E2', 0]]));
  out.star = S32(C(16, 16, 15, 'url(#t)') + P(star5(16, 17, 12, 0.48), '#FFF6D8', OL('#EED9A0', 1.2)) + C(14, 14, 2.4, '#FFFFFF'), rg('t', [[0, '#FFF6DA', 0.5], [1, '#FFF6DA', 0]]));
  out.dot = S32(C(16, 16, 13, '#FFFFFF') + P('M3 16a13 13 0 1 0 26 0a13 13 0 1 0 -26 0ZM3.6 14.8a11.2 11.2 0 1 0 22.4 0a11.2 11.2 0 1 0 -22.4 0Z', '#DADADA', ' fill-rule="evenodd"') + E(11.5, 11, 4.2, 2.8, '#FFFFFF', ' transform="rotate(-35 11.5 11)"'));
  out.confetti_a = S32(`<g transform="rotate(18 16 16)"><rect x="8" y="11" width="16" height="10" rx="2.5" fill="#FFFFFF"/><rect x="8" y="16.5" width="16" height="4.5" rx="2" fill="#D8D8D8"/></g>`);
  out.confetti_b = S32(S('M5 21Q9 11 13 19T21 17T27 11', '#DADADA', 4.6) + S('M5 20.3Q9 10.3 13 18.3T21 16.3T27 10.3', '#FFFFFF', 2.6));
  out.note = S32(C(16, 16, 15, 'url(#n)') + S('M19 5L19 21.5', '#DCDCDC', 4.2) + S('M19 5L19 21.5', '#FFFFFF', 2.4) +
    P('M19 4.5Q25.5 6.5 26 12.5Q23.5 9.5 19.5 9.5Z', '#FFFFFF', OL('#DCDCDC', 1.2)) +
    E(14.5, 22.5, 5.6, 4.2, '#FFFFFF', OL('#DCDCDC', 1.4) + ' transform="rotate(-22 14.5 22.5)"'), rg('n', [[0, '#FFFFFF', 0.4], [1, '#FFFFFF', 0]]));
  return out;
}

// =====================================================================================================
const ENV_FILES = () => {
  const env = { sun: sun(), cloud_a: cloud('a'), cloud_b: cloud('b'), rainbow: rainbow() };
  for (const m of MOODS) { env['far_' + m] = far(m); env['mid_' + m] = mid(m); env['ground_' + m] = ground(m); }
  return env;
};
// files this generator used to write that are gone now (bakery moods, moon, bakery-only particles)
const STALE = { env: ['moon', ...['morning', 'noon', 'sunset', 'night'].flatMap(m => ['far', 'mid', 'ground'].map(l => l + '_' + m))],
  particles: ['mist', 'glint', 'drift', 'drop', 'splash', 'ember'] };
function main() {
  const envD = path.join(A, 'env'), parD = path.join(A, 'particles');
  fs.mkdirSync(envD, { recursive: true }); fs.mkdirSync(parD, { recursive: true });
  const env = ENV_FILES(), ps = particles();
  let bad = 0;
  const check = (k, v) => {
    const kb = Buffer.byteLength(v) / 1024, m = v.match(/width="(\d+)" height="(\d+)" viewBox="0 0 (\d+) (\d+)"/), okBox = m && m[1] === m[3] && m[2] === m[4];
    const forb = /<text|<script|href=|@import|NaN|undefined/.test(v);
    if (forb || !okBox || kb > 160) { bad++; console.log(`${k.padEnd(22)} ${kb.toFixed(1)} KB${kb > 160 ? ' TOO BIG' : ''}${forb ? ' FORBIDDEN' : ''}${okBox ? '' : ' BAD VIEWBOX'}`); }
  };
  for (const [k, v] of Object.entries(env)) { check('env/' + k, v); fs.writeFileSync(path.join(envD, k + '.svg'), v); }
  for (const [k, v] of Object.entries(ps)) { check('particles/' + k, v); fs.writeFileSync(path.join(parD, k + '.svg'), v); }
  // a stale particle is only deleted when no game script still names it as a sprite ('name' in weather / render / main)
  const code = ['weather.js', 'render.js', 'main.js'].map(n => { try { return fs.readFileSync(path.join(ROOT, 'game/js', n), 'utf8'); } catch (e) { return ''; } }).join('\n');
  const used = n => new RegExp(`sprite\\s*[:=]\\s*'${n}'|SPRITES[^\\n]*'${n}'`).test(code);
  const keep = STALE.particles.filter(used);
  if (keep.length) console.log('kept (still used by the game code): ' + keep.join(', '));
  const del = process.argv.includes('--keep-stale') ? [] : [...STALE.env.map(n => path.join(envD, n + '.svg')), ...STALE.particles.filter(n => !used(n)).map(n => path.join(parD, n + '.svg'))].filter(fs.existsSync);
  for (const fpath of del) fs.unlinkSync(fpath);
  console.log(`wrote ${Object.keys(env).length} env files + ${Object.keys(ps).length} particles (${Object.keys(ps).join(', ')})${del.length ? '; deleted ' + del.map(p => path.basename(p)).join(', ') : ''}`);
  if (bad) { console.error(bad, 'file(s) failed checks'); process.exit(1); }
}
module.exports = { MOODS, SKY, GROUND, GROUND_BOTTOM, MID_BASE, GROUND_LINE, BODY0, FAR_DROP, PAL, edgeY };
if (require.main === module) main();
