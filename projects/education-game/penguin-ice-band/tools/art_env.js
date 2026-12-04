// Lumi's Ice Band: ARCTIC COAST environment + particle art generator (100 % original, hand-laid flat SVG; DESIGN §0.1, §0.2).
// Writes game/assets/default/env/{far,mid,ground}_{sunny,breezy,rain,rainbow}.svg, env/{sun,moon,cloud_a,cloud_b,rainbow}.svg
// and game/assets/default/particles/*.svg (glint, drift, flake, drop, splash + mote, sparkle, star, dust, note, mist, dot,
// confetti_a, confetti_b, firefly, ember, leaf, butterfly). Nothing is deleted here (old files are removed by hand).
// Usage: node tools/art_env.js        Preview scenes + seam proof + recipe: node tools/env_scenes.js
//
// Tiling: every layer is 1200 wide. Every shape that crosses x = 0 / 1200 is drawn twice (x and x ∓ 1200, `both`), wavy
// edges use sines with an integer number of periods per tile — both edges match pixel for pixel (docs/art/env_seams.png).
// Colour rule: calm pastel ice / snow / slate, clearly less saturated than the answer drums. The SEA is not in these files:
// the renderer paints it (render.js SEA table) from the horizon down to below the shore line.
//
// Layer anchors (env_scenes.js / render.js envLayout() has the screen maths):
//   far    0 0 1200 720 : transparent sky; snowy mountains (tops ≈ 330…470), a distant ice shelf + icebergs, ALL standing on
//                         the horizon line FAR_HZ = 640; transparent below it.
//   mid    0 0 1200 300 : distant floes, small icebergs, an igloo on a floe, a tiny fishing hut, sitting on the waterline
//                         MID_WL = 262 (a thin waterline shadow reaches ≈ 270); transparent elsewhere.
//   ground 0 0 1200 260 : the snowy shore; its wavy snow edge averages GROUND_LINE = 30 (≈ 16…40, banks bulge up to ≈ 12),
//                         a thin ice rim lies on the water just above the edge; the snow fills down to 260.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const W = 1200;
const MOODS = ['sunny', 'breezy', 'rain', 'rainbow'];
const FAR_HZ = 640, MID_WL = 262, GROUND_LINE = 30;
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
const line = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L');
const stops = s => s.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a !== 1 ? ` stop-opacity="${a}"` : ''}/>`).join('');
const rg = (id, s, extra = '') => `<radialGradient id="${id}"${extra}>${stops(s)}</radialGradient>`;
const lg = (id, s, extra = '') => `<linearGradient id="${id}"${extra}>${stops(s)}</linearGradient>`;
const V = ' x1="0" y1="0" x2="0" y2="1"';
function svg(w, h, body, defs = '', comment = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${comment ? `<!-- ${comment} -->` : ''}${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
}
const both = (fn, x, half) => fn(x) + (x + half > W ? fn(x - W) : '') + (x - half < 0 ? fn(x + W) : '');
const arc = (cx, cy, r, a0, a1) => { const p = a => [cx + r * Math.cos(a), cy + r * Math.sin(a)]; const [x0, y0] = p(a0), [x1, y1] = p(a1); return T`M${x0} ${y0}A${r} ${r} 0 ${Math.abs(a1 - a0) > Math.PI ? 1 : 0} 1 ${x1} ${y1}`; };
const D2R = Math.PI / 180;
const TAU = Math.PI * 2;
function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function star4(cx, cy, r, k = 0.18) { return T`M${cx} ${cy - r}Q${cx + r * k} ${cy - r * k} ${cx + r} ${cy}Q${cx + r * k} ${cy + r * k} ${cx} ${cy + r}Q${cx - r * k} ${cy + r * k} ${cx - r} ${cy}Q${cx - r * k} ${cy - r * k} ${cx} ${cy - r}Z`; }
function star5(cx, cy, r, ri = 0.48, rot = -90) { const pts = []; for (let k = 0; k < 10; k++) { const a = (rot + k * 36) * D2R, rr = k % 2 ? r * ri : r; pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]); } return poly(pts); }

// ---------------- palettes ----------------
// sky gradient per mood (DESIGN §0.4); render paints it from y 0 to the horizon (E.skyY1 = E.sea.y0)
const SKY = {
  sunny: [[0, '#8FD3F5'], [1, '#E6F7FF']],
  breezy: [[0, '#A9C9E6'], [1, '#EAF2FA']],
  rain: [[0, '#8C9DB4'], [1, '#C9D4E2']],
  rainbow: [[0, '#9FD8F2'], [1, '#F1FAFF']],
};
// the sea band (render.js SEA): gradient top (at the horizon) → bottom (at the shore), shimmer line colour.
// Muted grey-teal blues, clearly calmer than the answer blue #3C8DE8 so a blue drum still pops on its floe.
const SEA = {
  sunny: { top: '#AFD6E8', bottom: '#86B9D2', line: '#EAF7FD' },
  breezy: { top: '#B3CCDE', bottom: '#8AABC4', line: '#F0F6FB' },
  rain: { top: '#A2B1C1', bottom: '#7F92A6', line: '#CED8E3' },
  rainbow: { top: '#B9E0EE', bottom: '#8DC1D8', line: '#F4FCFF' },
};
// mountains: [lit, shade, snow, snowShade]; ice: [lit, shade, edge]; shelf: [face, shade, edge, top]
const PAL = {
  sunny: { back: ['#CFDFEC', '#B7CBDD', '#F1F7FB', '#DCE8F2'], range: ['#B4CBDF', '#98B3CB', '#F7FBFE', '#D3E3F0'],
    ice: ['#F7FCFF', '#C6DFF0', '#93B8D2'], shelf: ['#E8F3FA', '#C0DAEB', '#93B8D2', '#FBFEFF'], haze: '#E6F7FF', hazeA: 0.55 },
  breezy: { back: ['#D4DEE8', '#BDCBD9', '#F2F6FA', '#DEE6EE'], range: ['#B9C9D9', '#A0B3C7', '#F6F9FB', '#D7E1EA'],
    ice: ['#F4F8FB', '#CAD9E6', '#98B1C7'], shelf: ['#E8EFF5', '#C3D3E1', '#98B1C7', '#FAFCFE'], haze: '#EAF2FA', hazeA: 0.62 },
  rain: { back: ['#AAB6C4', '#97A4B4', '#CBD3DD', '#B6C0CD'], range: ['#95A3B4', '#808FA2', '#C6CFDA', '#AEB9C7'],
    ice: ['#D5DFE8', '#AABBCB', '#7E93A8'], shelf: ['#CBD7E2', '#A6B6C6', '#7E93A8', '#DCE4EC'], haze: '#C9D4E2', hazeA: 0.7 },
  rainbow: { back: ['#D5E2F1', '#C1CDE8', '#F6F9FE', '#E1E7F6'], range: ['#BFD2EA', '#A9BCE0', '#FBFCFF', '#DCE4F6'],
    ice: ['#FAFDFF', '#CBDDF2', '#9DBDDA'], shelf: ['#EEF6FC', '#C9DBF0', '#9DBDDA', '#FFFFFF'], haze: '#F1FAFF', hazeA: 0.5 },
};
// the snowy shore (ground tile): top, bottom (= GROUND_BOTTOM, the fill below the tile), soft shade, ice rim, rim line
const SNOW = {
  sunny: { top: '#FBFDFF', bot: '#DCE8F2', shade: '#C8DAE9', rim: '#DDF0FA', rimLine: '#9DC2DA', hi: '#FFFFFF' },
  breezy: { top: '#F8FBFD', bot: '#DEE7EF', shade: '#CAD7E3', rim: '#E2EEF6', rimLine: '#A2BCD0', hi: '#FFFFFF' },
  rain: { top: '#E2E9EF', bot: '#B9C5D1', shade: '#AAB8C6', rim: '#C8D6E2', rimLine: '#8297AB', hi: '#F2F6F9' },
  rainbow: { top: '#FDFEFF', bot: '#E3ECF6', shade: '#CCD6EE', rim: '#E2F3FB', rimLine: '#A3C3DD', hi: '#FFFFFF' },
};
const GROUND_BOTTOM = Object.fromEntries(MOODS.map(m => [m, SNOW[m].bot]));
// warm accent light per mood (render may use it as the drums' rim light; never darkens)
const RIM = { sunny: '#FFFFFF', breezy: '#F4F8FF', rain: '#E6EEF6', rainbow: '#FFF6FA' };

// =====================================================================================================
// shared shapes
// =====================================================================================================
// a snowy mountain standing on `base`: apex (x, base − h), feet x ± w. Rounded flat-cartoon outline (quadratics).
function mtnPath(x, base, h, w, sk = 0) {
  const ax = x + sk * w;
  return T`M${x - w} ${base}Q${x - w * 0.5} ${base - h * 0.46} ${ax - w * 0.1} ${base - h * 0.94}Q${ax} ${base - h * 1.04} ${ax + w * 0.1} ${base - h * 0.93}Q${x + w * 0.52} ${base - h * 0.44} ${x + w} ${base}Z`;
}
function mtnLeft(x, base, h, w, sk = 0) {   // the lit (left) half: same left edge, then a zig-zag ridge line down the middle
  const ax = x + sk * w;
  return T`M${x - w} ${base}Q${x - w * 0.5} ${base - h * 0.46} ${ax - w * 0.1} ${base - h * 0.94}Q${ax - w * 0.02} ${base - h * 1.0} ${ax + w * 0.02} ${base - h * 0.99}L${ax + w * 0.08} ${base - h * 0.7}L${ax - w * 0.04} ${base - h * 0.46}L${ax + w * 0.1} ${base - h * 0.22}L${ax + w * 0.02} ${base}Z`;
}
function mountain(x, base, h, w, pal, opt = {}) {
  const [lit, shade, snow, snowS] = pal, sk = opt.sk || 0, ax = x + sk * w, ay = base - h;
  let o = P(mtnPath(x, base, h, w, sk), shade);
  o += P(mtnLeft(x, base, h, w, sk), lit);
  // snow cap: the same mountain scaled about the apex (edges coincide near the top), with drips below
  const s = opt.cap || 0.42, cb = ay + h * s;
  o += P(mtnPath(ax + (x - ax) * s, cb, h * s, w * s, sk), snowS);
  o += P(mtnLeft(ax + (x - ax) * s, cb, h * s, w * s, sk), snow);
  // drips (scalloped lower edge of the snow)
  const cw = w * s * 0.92, n = 5;
  for (let k = 0; k < n; k++) {
    const dx = ax - cw * 0.8 + (k + 0.5) * cw * 1.6 / n, dy = cb - h * s * 0.05, rr = cw * 0.2 * (k % 2 ? 0.75 : 1.15), dd = rr * (k % 2 ? 1.6 : 2.4);
    o += P(T`M${dx - rr} ${dy - 3}Q${dx - rr * 0.2} ${dy + dd} ${dx + rr * 0.15} ${dy + dd * 0.9}Q${dx + rr * 0.5} ${dy + dd * 0.4} ${dx + rr} ${dy - 3}Z`, dx < ax + w * 0.03 ? snow : snowS);
  }
  if (opt.edge) o += S(mtnPath(x, base, h, w, sk).replace(/Z$/, ''), opt.edge, opt.edgeW || 2, ` opacity="${opt.edgeA || 0.5}"`);
  return o;
}
// an iceberg standing on `base`: type 'tab' (flat-topped) or 'peak'; lit left, shaded right, edge line
function iceberg(x, base, h, w, pal, type, seed = 1) {
  const [lit, shade, edge] = pal, r = rng(seed * 97 + 13);
  let pts;
  if (type === 'tab') {
    const j = () => (r() - 0.5) * h * 0.12;
    pts = [[x - w, base], [x - w * 0.97, base - h * 0.55], [x - w * 0.9, base - h + j()], [x - w * 0.4, base - h * 1.03 + j()], [x + w * 0.15, base - h + j()],
      [x + w * 0.62, base - h * 1.02 + j()], [x + w * 0.92, base - h * 0.96], [x + w, base - h * 0.5], [x + w * 1.02, base]];
  } else {
    pts = [[x - w, base], [x - w * 0.7, base - h * 0.42], [x - w * 0.36, base - h * 0.62], [x - w * 0.08, base - h], [x + w * 0.22, base - h * 0.82],
      [x + w * 0.42, base - h * 0.86], [x + w * 0.72, base - h * 0.44], [x + w, base]];
  }
  const top = pts.reduce((b, p) => (p[1] < b[1] ? p : b), pts[0]);
  let o = P(poly(pts), shade, OL(edge, Math.max(1.6, h * 0.025)));
  // lit facet: left part up to the top point, then a crease line back down
  const li = pts.filter(p => p[0] <= top[0] + 0.5);
  li.push([top[0] + w * 0.12, base - h * 0.55], [top[0] - w * 0.04, base - h * 0.2], [top[0] + w * 0.06, base]);
  o += P(poly(li), lit);
  if (type === 'tab') {   // snowy top strip + a couple of vertical cracks
    const tp = pts.slice(2, 7);
    o += S(line(tp.map(p => [p[0], p[1] + h * 0.07])), mix(lit, '#FFFFFF', 0.6), Math.max(2, h * 0.08), ' opacity="0.9"');
    for (const u of [-0.55, -0.1, 0.45]) o += S(T`M${x + u * w} ${base - h * 0.78}L${x + u * w + w * 0.04} ${base - h * 0.35}`, edge, Math.max(1.2, h * 0.02), ' opacity="0.45"');
  } else {
    o += S(T`M${top[0]} ${top[1] + 2}L${top[0] + w * 0.12} ${base - h * 0.55}L${top[0] - w * 0.04} ${base - h * 0.2}`, edge, Math.max(1.2, h * 0.02), ' opacity="0.4"');
    o += S(T`M${x - w * 0.62} ${base - h * 0.42}L${x - w * 0.36} ${base - h * 0.58}`, '#FFFFFF', Math.max(1.6, h * 0.03), ' opacity="0.85"');
  }
  o += S(poly(pts).replace(/Z$/, ''), edge, Math.max(1.6, h * 0.025));
  return o;
}
function sparkles(list, col = '#FFFFFF', a = 0.9) { return list.map(([x, y, s]) => both(xx => P(star4(xx, y, s), col, ` opacity="${a}"`), x, s)).join(''); }

// =====================================================================================================
// FAR (0 0 1200 720): snowy mountains, a distant ice shelf, icebergs — standing on FAR_HZ, transparent below
// =====================================================================================================
function far(m) {
  const pal = PAL[m], HZ = FAR_HZ;
  let o = '', defs = '';
  // ---- 1 back range (hazy, tall)
  const back = [[60, 200, 170, 0.05], [300, 330, 240, -0.08], [520, 210, 150, 0.12], [780, 260, 210, 0.04], [1000, 170, 150, -0.06], [1130, 230, 160, 0.08]];
  for (const [x, h, w, sk] of back) o += both(xx => mountain(xx, HZ, h, w, pal.back, { sk, cap: 0.46 }), x, w + 4);
  // breezy: snow streaming off the back peaks (to the right, the wind's way)
  if (m === 'breezy') {
    for (const [x, h, w, sk] of back) {
      const ax = x + sk * w, ay = HZ - h;
      o += both(xx => {
        const a = xx + sk * w;
        return P(T`M${a - 4} ${ay + 6}Q${a + 60} ${ay - 18} ${a + 190} ${ay - 10}Q${a + 110} ${ay + 2} ${a + 4} ${ay + 18}Z`, '#FFFFFF', ' opacity="0.55"') +
          P(T`M${a + 8} ${ay + 16}Q${a + 80} ${ay + 2} ${a + 150} ${ay + 8}Q${a + 80} ${ay + 14} ${a + 12} ${ay + 26}Z`, '#FFFFFF', ' opacity="0.35"');
      }, ax, 200);
    }
  }
  // haze over the back range (sky-bottom colour, transparent at the top) → depth
  defs += lg('hz', [[0, pal.haze, 0], [1, pal.haze, pal.hazeA]], V);
  o += R(0, HZ - 260, W, 260, 'url(#hz)');
  // ---- 2 front range (lower, crisper)
  const front = [[180, 130, 170, 0.06], [420, 96, 130, -0.05], [650, 175, 190, 0.08], [900, 110, 150, -0.04], [1110, 140, 150, 0.02]];
  for (const [x, h, w, sk] of front) o += both(xx => mountain(xx, HZ, h, w, pal.range, { sk, cap: 0.4, edge: mix(pal.range[1], '#5B6B85', 0.25), edgeW: 1.6, edgeA: 0.35 }), x, w + 4);
  if (m === 'breezy') for (const [x, h, w, sk] of front) { const ax = x + sk * w, ay = HZ - h; o += both(xx => P(T`M${xx + sk * w} ${ay + 4}Q${xx + sk * w + 50} ${ay - 10} ${xx + sk * w + 120} ${ay - 4}Q${xx + sk * w + 60} ${ay + 6} ${xx + sk * w + 2} ${ay + 14}Z`, '#FFFFFF', ' opacity="0.5"'), ax, 130); }
  defs += lg('hz2', [[0, pal.haze, 0], [1, pal.haze, pal.hazeA * 0.55]], V);
  o += R(0, HZ - 120, W, 120, 'url(#hz2)');
  // ---- 3 the distant ice shelf: long flat-topped cliffs on the horizon (two pieces)
  const [face, sh, edge, topc] = pal.shelf;
  const shelf = (x0, x1, h, seed) => {
    const r = rng(seed), pts = [[x0, HZ], [x0 + 6, HZ - h * 0.7], [x0 + 14, HZ - h]];
    for (let x = x0 + 40; x < x1 - 30; x += 34 + r() * 20) pts.push([x, HZ - h - (r() - 0.5) * 5]);
    pts.push([x1 - 16, HZ - h * 0.96], [x1 - 4, HZ - h * 0.55], [x1, HZ]);
    let s = P(poly(pts), face, OL(edge, 1.6));
    // right end shading + vertical crevasse stripes
    s += P(poly([[x1 - 70, HZ], [x1 - 60, HZ - h * 0.98], [x1 - 16, HZ - h * 0.96], [x1 - 4, HZ - h * 0.55], [x1, HZ]]), sh, ' opacity="0.9"');
    for (let x = x0 + 26; x < x1 - 80; x += 18 + r() * 22) { const hh = h * (0.4 + r() * 0.45); s += S(T`M${x} ${HZ - h + 7}L${x + 1.5} ${HZ - h + 7 + hh}`, sh, 2.2 + r() * 2, ' opacity="0.75"'); }
    s += S(line(pts.slice(2, -2).map(p => [p[0], p[1] + 3])), topc, 5);
    s += S(poly(pts).replace(/Z$/, ''), edge, 1.6);
    return s;
  };
  o += shelf(640, 1110, 44, 5) + shelf(40, 300, 32, 9);
  // ---- 4 icebergs in front of the shelf
  const bergs = [[360, 70, 46, 'peak', 1], [560, 46, 52, 'tab', 2], [1160, 58, 40, 'peak', 3], [860, 30, 34, 'tab', 4], [160, 40, 30, 'peak', 5]];
  for (const [x, h, w, t, sd] of bergs) o += both(xx => iceberg(xx, HZ, h, w, pal.ice, t, sd), x, w + 4);
  // ---- 5 mood touches
  if (m === 'rainbow') o += sparkles([[320, HZ - 268, 9], [700, HZ - 150, 7], [828, HZ - 262, 10], [355, HZ - 64, 6], [1150, HZ - 50, 6], [560, HZ - 44, 5], [1060, HZ - 212, 7]]);
  if (m === 'sunny') o += sparkles([[350, HZ - 62, 6], [700, HZ - 152, 6], [1158, HZ - 52, 5]], '#FFFFFF', 0.85);
  // a crisp horizon line (exactly on FAR_HZ; nothing below it)
  o += R(0, HZ - 1.5, W, 1.5, mix(pal.ice[2], pal.haze, 0.4), ' opacity="0.7"');
  return svg(1200, 720, o, defs, `arctic far ${m}; horizon y ${HZ}`);
}

// =====================================================================================================
// MID (0 0 1200 300): distant floes, small icebergs, an igloo on a floe, a tiny fishing hut — on MID_WL
// =====================================================================================================
function floe(x, w, pal, opt = {}) {
  const [lit, shade, edge] = pal, WL = MID_WL, th = opt.th || Math.max(4, w * 0.09), ry = w * 0.17, top = WL - th;
  let o = E(x, WL + 2, w * 1.04, ry * 0.7, edge, ' opacity="0.22"');                       // waterline shadow
  o += P(T`M${x - w} ${top}L${x - w} ${WL - ry * 0.2}Q${x} ${WL + ry * 0.75} ${x + w} ${WL - ry * 0.2}L${x + w} ${top}Z`, shade, OL(edge, 1.4));
  o += E(x, top, w, ry, lit, OL(edge, 1.4));
  o += S(T`M${x - w * 0.7} ${top - ry * 0.45}Q${x - w * 0.2} ${top - ry * 0.85} ${x + w * 0.3} ${top - ry * 0.7}`, '#FFFFFF', 2, ' opacity="0.9"');
  if (opt.shimmer !== false) o += S(T`M${x - w * 0.5} ${WL + ry * 0.9 + 3}L${x + w * 0.3} ${WL + ry * 0.9 + 3}`, '#FFFFFF', 1.6, ' opacity="0.45"');
  return { o, top };
}
function igloo(x, base, r, pal, m) {
  const [lit, shade, edge] = pal, rain = m === 'rain';
  let o = P(T`M${x - r} ${base}A${r} ${r * 0.92} 0 0 1 ${x + r} ${base}Z`, shade, OL(edge, 1.8));
  o += P(T`M${x - r} ${base}A${r} ${r * 0.92} 0 0 1 ${x + r * 0.18} ${base - r * 0.9}Q${x - r * 0.05} ${base - r * 0.5} ${x + r * 0.05} ${base}Z`, lit);
  // block rows (arcs) + staggered joints
  for (const k of [0.33, 0.62]) {
    const yy = base - r * 0.92 * k, hw = r * Math.sqrt(1 - k * k);
    o += S(T`M${x - hw} ${yy}Q${x} ${yy - r * 0.06} ${x + hw} ${yy}`, edge, 1.3, ' opacity="0.55"');
  }
  for (const [u, k0, k1] of [[-0.6, 0, 0.33], [-0.1, 0, 0.33], [0.45, 0, 0.33], [-0.35, 0.33, 0.62], [0.2, 0.33, 0.62], [0, 0.62, 0.86]]) {
    const y0 = base - r * 0.92 * k0, y1 = base - r * 0.92 * k1;
    o += S(T`M${x + u * r} ${y0 - 1}L${x + u * r * 0.95} ${y1 + 1}`, edge, 1.2, ' opacity="0.5"');
  }
  // entrance tunnel on the left
  const tx = x - r * 0.78, tr = r * 0.36;
  o += P(T`M${tx - tr} ${base}A${tr} ${tr} 0 0 1 ${tx + tr} ${base}Z`, lit, OL(edge, 1.6));
  o += P(T`M${tx - tr * 0.55} ${base}A${tr * 0.55} ${tr * 0.6} 0 0 1 ${tx + tr * 0.55} ${base}Z`, rain ? '#5E6E82' : '#6A8299');
  o += S(arc(x - r * 0.12, base - r * 0.05, r * 0.78, 200 * D2R, 250 * D2R), '#FFFFFF', 2.4, ' opacity="0.85"');
  return o;
}
function hut(x, base, w, m) {
  const rain = m === 'rain';
  const wall = rain ? '#9C8682' : '#C2A094', wallS = rain ? '#86716E' : '#A6847A', ol = rain ? '#5E4E4C' : '#7A5E56';
  const h = w * 0.62, top = base - h;
  let o = R(x - w / 2, top, w, h, wall, OL(ol, 1.6));
  o += R(x + w * 0.12, top + 1, w * 0.38 - 1, h - 2, wallS);
  for (let k = 1; k < 4; k++) o += S(T`M${x - w / 2 + 1} ${top + h * k / 4}L${x + w / 2 - 1} ${top + h * k / 4}`, ol, 0.9, ' opacity="0.35"');
  o += R(x - w * 0.36, base - h * 0.62, w * 0.2, h * 0.62, mix(ol, wall, 0.3), OL(ol, 1.2));            // door
  o += R(x + w * 0.04, top + h * 0.24, w * 0.22, h * 0.26, rain ? '#F2DDA8' : '#E6F1F8', OL(ol, 1.2));  // window (rain: warm light)
  // roof with a thick snow cap
  const ro = w * 0.14;
  o += P(T`M${x - w / 2 - ro} ${top + 2}L${x} ${top - h * 0.62}L${x + w / 2 + ro} ${top + 2}Z`, rain ? '#6D7484' : '#7D8796', OL(rain ? '#4F5563' : '#5B6577', 1.6));
  o += P(T`M${x - w / 2 - ro - 1} ${top + 1}Q${x - w * 0.3} ${top - h * 0.16} ${x} ${top - h * 0.66}Q${x + w * 0.3} ${top - h * 0.16} ${x + w / 2 + ro + 1} ${top + 1}Q${x + w * 0.3} ${top - h * 0.02} ${x + w * 0.1} ${top + 3}Q${x - w * 0.2} ${top - h * 0.1} ${x - w / 2 - ro - 1} ${top + 1}Z`, '#FFFFFF', OL(rain ? '#B4C0CC' : '#C9DAE8', 1.2));
  // chimney + smoke (breezy: smoke blown to the right)
  const cx = x + w * 0.26, cy = top - h * 0.28;
  o += R(cx - 3.5, cy - 10, 7, 12, rain ? '#6D7484' : '#7D8796', OL(rain ? '#4F5563' : '#5B6577', 1.2)) + R(cx - 4.5, cy - 12, 9, 3.5, '#FFFFFF');
  const wind = m === 'breezy' ? 1 : m === 'rain' ? 0.4 : 0.12;
  for (let k = 0; k < 3; k++) o += C(cx + k * (3 + wind * 12), cy - 16 - k * (8 - wind * 5), 3.6 + k * 1.6, '#FFFFFF', ` opacity="${0.75 - k * 0.18}"`);
  // a fishing rod poking out over the water, with its line
  o += S(T`M${x + w / 2 - 2} ${base - h * 0.4}Q${x + w * 0.9} ${base - h * 1.0} ${x + w * 1.25} ${base - h * 0.95}`, '#8A7462', 1.6);
  o += S(T`M${x + w * 1.25} ${base - h * 0.95}L${x + w * 1.25} ${MID_WL + 1}`, '#F2F6FA', 0.9, ' opacity="0.9"');
  o += C(x + w * 1.25, MID_WL - 1, 1.8, '#E9EEF3', OL('#8A7462', 0.8));
  return o;
}
function mid(m) {
  const pal = PAL[m].ice, WL = MID_WL;
  let o = '';
  // small icebergs on the waterline (behind the floes)
  for (const [x, h, w, t, sd] of [[140, 64, 40, 'peak', 11], [640, 44, 46, 'tab', 12], [1040, 56, 34, 'peak', 13], [1110, 30, 30, 'tab', 14]]) {
    o += both(xx => E(xx, WL + 2, w * 1.08, 4, pal[2], ' opacity="0.22"') + iceberg(xx, WL, h, w, pal, t, sd) +
      S(T`M${xx - w * 0.6} ${WL + 6}L${xx + w * 0.4} ${WL + 6}`, '#FFFFFF', 1.4, ' opacity="0.4"'), x, w + 6);
  }
  // distant small floes (thin)
  for (const [x, w] of [[40, 34], [250, 26], [520, 30], [760, 22], [900, 38], [1180, 24]]) o += both(xx => floe(xx, w, pal, { th: 3 }).o, x, w + 4);
  // the igloo on its floe
  { const fl = floe(390, 92, pal); o += fl.o + igloo(400, fl.top + 2, 44, pal, m); }
  // the fishing hut on its floe
  { const fl = floe(820, 70, pal); o += fl.o + hut(808, fl.top + 2, 40, m); }
  if (m === 'rainbow') o += sparkles([[150, WL - 58, 6], [420, WL - 50, 5], [650, WL - 40, 4], [1040, WL - 50, 5]]);
  if (m === 'sunny') o += sparkles([[140, WL - 56, 4.5], [650, WL - 40, 4]], '#FFFFFF', 0.85);
  return svg(1200, 300, o, '', `arctic mid ${m}; waterline y ${WL}`);
}

// =====================================================================================================
// GROUND (0 0 1200 260): the snowy shore — ice rim on the water, snow edge, banks, pebbles, cotton grass
// =====================================================================================================
const BANKS = [[170, 150, 16], [610, 210, 20], [960, 130, 13]];   // [x, half-width, height above the edge]
function shoreEdge(x) {
  let y = GROUND_LINE + 5 * Math.sin(TAU * 2 * x / W + 0.7) + 3 * Math.sin(TAU * 5 * x / W + 2.1);
  for (const [bx, bw, bh] of BANKS) {
    let d = ((x - bx) % W + W) % W; if (d > W / 2) d -= W;
    if (Math.abs(d) < bw) y -= bh * 0.5 * (1 + Math.cos(Math.PI * d / bw));
  }
  return y;
}
function ground(m) {
  const S0 = SNOW[m], rnd = rng(311 + MOODS.indexOf(m) * 7);
  let o = '', defs = '';
  defs += lg('gr', [[0, S0.top], [0.3, S0.top], [1, S0.bot]], ' gradientUnits="userSpaceOnUse" x1="0" y1="20" x2="0" y2="260"');
  const xs = []; for (let x = 0; x <= W; x += 6) xs.push(x);
  const edge = xs.map(x => [x, shoreEdge(x)]);
  // 1 the thin ice rim lying on the water in front of the snow (top ≈ edge − 10)
  const rimTop = xs.map(x => [x, shoreEdge(x) - 8 - 2.5 * Math.sin(TAU * 9 * x / W)]);
  o += P(poly([...rimTop, ...edge.slice().reverse().map(([x, y]) => [x, y + 4])]), S0.rim, ' opacity="0.92"');
  o += S(line(rimTop), S0.rimLine, 1.6, ' opacity="0.55"');
  o += S(line(rimTop.map(([x, y]) => [x, y + 2.2])), '#FFFFFF', 1.6, ' opacity="0.8"');
  // 2 the snow body
  o += P(poly([...edge, [W, 260], [0, 260]]), 'url(#gr)');
  // soft shade just under the snow lip + the lip highlight
  o += S(line(edge.map(([x, y]) => [x, y + 8])), S0.shade, 4, ' opacity="0.22"');
  o += S(line(edge.map(([x, y]) => [x, y + 1.6])), S0.hi, 3, ' opacity="0.95"');
  // banks: a soft blue shade on their right slope, following the snow edge
  for (const [bx, bw, bh] of BANKS) o += both(xx => {
    const top = [], bot = [];
    for (let u = 0.05; u <= 1.0001; u += 0.05) { const x = xx + u * bw, e = shoreEdge(((x % W) + W) % W) + 4, th = (bh * 0.9 + 4) * Math.sin(Math.PI * Math.min(1, u * 1.1)); top.push([x, e]); bot.push([x, e + th]); }
    return P(poly([...top, ...bot.reverse()]), S0.shade, ' opacity="0.35"');
  }, bx, bw);
  // 3 rows of soft snow mounds (shade crescent under a cover ellipse in the same gradient)
  const rows = [[84, 7, 110, 13, 0.5], [134, 6, 140, 17, 0.5], [186, 5, 180, 22, 0.55], [238, 4, 210, 26, 0.55]];
  rows.forEach(([y, n, rx, ry, a], ri) => {
    for (let k = 0; k < n; k++) {
      const x = (k + (ri % 2 ? 0.5 : 0.15) + ((k * 7 + ri * 3) % 5) * 0.04) * W / n, yy = y + ((k * 13 + ri) % 5) - 2;
      o += both(xx => E(xx + rx * 0.05, yy + ry * 0.22, rx, ry, S0.shade, ` opacity="${a * 0.6}"`) + E(xx, yy, rx * 0.98, ry * 0.92, 'url(#gr)') +
        S(T`M${xx - rx * 0.7} ${yy - ry * 0.45}Q${xx - rx * 0.3} ${yy - ry * 1.02} ${xx + rx * 0.1} ${yy - ry * 0.92}`, S0.hi, 2.4, ' opacity="0.85"'), x, rx + 4);
    }
  });
  // 4 rain: shallow puddles on the shore (before the pebbles / grass)
  if (m === 'rain') {
    for (const [x, y, rx] of [[90, 96, 46], [380, 150, 62], [700, 112, 40], [930, 200, 70], [1130, 140, 38]]) {
      const ry = rx * 0.22;
      o += both(xx => E(xx, y, rx, ry, '#9EB0C1', OL('#8396AA', 1.4)) + E(xx - rx * 0.1, y - ry * 0.15, rx * 0.78, ry * 0.6, '#B3C3D2') +
        S(T`M${xx - rx * 0.55} ${y - ry * 0.2}L${xx - rx * 0.1} ${y - ry * 0.2}M${xx + rx * 0.05} ${y + ry * 0.25}L${xx + rx * 0.45} ${y + ry * 0.25}`, '#E4ECF2', 1.6, ' opacity="0.8"'), x, rx + 2);
    }
  }
  // 5 pebbles (grey, half snowed-in), little clusters
  const PEB = m === 'rain' ? ['#8E98A4', '#737E8C', '#A9B2BC'] : ['#A7AFB9', '#88929F', '#C3CAD2'];
  const pebs = [[60, 168], [300, 96], [455, 226], [690, 176], [820, 92], [1010, 236], [1150, 190]];
  for (const [px, py] of pebs) {
    const n = 2 + Math.floor(rnd() * 2), sc = 0.8 + (py - 90) / 150 * 0.6;
    const parts = []; for (let k = 0; k < n; k++) parts.push([(k - (n - 1) / 2) * 15 * sc + (rnd() - 0.5) * 4, (k % 2) * 4 * sc, (7 + rnd() * 5) * sc]);
    o += both(xx => parts.map(([dx, dy, r]) => {
      const cx = xx + dx, cy = py + dy;
      return E(cx + 1, cy + r * 0.5, r * 1.15, r * 0.3, S0.shade, ' opacity="0.6"') + E(cx, cy, r, r * 0.68, PEB[0], OL(PEB[1], 1.3)) +
        E(cx - r * 0.3, cy - r * 0.26, r * 0.32, r * 0.16, PEB[2]) + P(T`M${cx - r * 0.75} ${cy - r * 0.32}Q${cx} ${cy - r * 0.95} ${cx + r * 0.7} ${cy - r * 0.38}Q${cx} ${cy - r * 0.5} ${cx - r * 0.75} ${cy - r * 0.32}Z`, S0.hi);
    }).join(''), px, 40);
  }
  // 6 arctic cotton grass tufts (muted sage blades, white fluffy heads)
  const BL = m === 'rain' ? '#8E9A88' : '#A2AE90', BLd = m === 'rain' ? '#76826F' : '#86936F';
  const tufts = [[120, 120], [395, 192], [540, 118], [760, 230], [880, 150], [1080, 104]];
  const lean = m === 'breezy' ? 10 : m === 'rain' ? 3 : 2;
  for (const [tx, ty] of tufts) {
    const sc = 0.8 + (ty - 100) / 140 * 0.5;
    o += both(xx => {
      let s = E(xx, ty + 1, 14 * sc, 3.2 * sc, S0.shade, ' opacity="0.55"');
      for (const [dx, hh, bend] of [[-7, 14, -6], [-3, 18, -2], [2, 16, 4], [6, 12, 7]]) s += S(T`M${xx + dx * sc * 0.5} ${ty}Q${xx + dx * sc} ${ty - hh * sc * 0.6} ${xx + (dx + bend) * sc} ${ty - hh * sc}`, BL, 1.8 * sc);
      for (const [dx, hh] of [[-4, 30], [3, 36], [9, 26]]) {
        const hx = xx + (dx + lean * hh / 36) * sc, hy = ty - hh * sc;
        s += S(T`M${xx + dx * 0.3 * sc} ${ty}Q${xx + dx * sc} ${ty - hh * sc * 0.5} ${hx} ${hy}`, BLd, 1.2 * sc);
        s += C(hx + lean * 0.12 * sc, hy - 1, 4.4 * sc, '#FFFFFF', OL(m === 'rain' ? '#B9C3CD' : '#D4DCE4', 1)) + C(hx - 1.2 * sc, hy - 2.2 * sc, 1.6 * sc, S0.hi);
      }
      return s;
    }, tx, 26);
  }
  // 7 mood touches
  if (m === 'breezy') {   // wind-blown snow streaks hugging the drifts
    for (let i = 0; i < 9; i++) {
      const x = (i + 0.3) * W / 9 + (rnd() - 0.5) * 50, y = 64 + rnd() * 170, L = 50 + rnd() * 50;
      o += both(xx => S(T`M${xx} ${y}Q${xx + L * 0.5} ${y - 5} ${xx + L} ${y - 1}`, S0.hi, 2.4, ' opacity="0.9"') + S(T`M${xx + L * 0.1} ${y + 4}Q${xx + L * 0.5} ${y} ${xx + L * 0.8} ${y + 3}`, S0.shade, 1.4, ' opacity="0.5"'), x, L + 4);
    }
  }
  if (m === 'rainbow' || m === 'sunny') {
    const n = m === 'rainbow' ? 16 : 9;
    for (let i = 0; i < n; i++) { const x = (i + 0.5) * W / n + (rnd() - 0.5) * 40, y = 60 + rnd() * 185, s = 3 + rnd() * 3.5; o += both(xx => P(star4(xx, y, s), m === 'rainbow' && i % 3 === 1 ? '#FFF1F7' : '#FFFFFF', ' opacity="0.95"'), x, s); }
  }
  for (let i = 0; i < 20; i++) { const x = 10 + rnd() * (W - 20), y = 60 + rnd() * 190; o += both(xx => C(xx, y, 1 + rnd() * 0.8, S0.hi, ' opacity="0.8"'), x, 3); }
  return svg(1200, 260, o, defs, `arctic shore ${m}; snow edge ≈ y ${GROUND_LINE}`);
}

// =====================================================================================================
// SUN, MOON, CLOUDS, RAINBOW
// =====================================================================================================
function sun() {
  const d = rg('h', [[0, '#FFF8E2', 0.9], [0.45, '#FFF4DA', 0.4], [1, '#FFF4DA', 0]]);
  let rays = '';
  for (let k = 0; k < 12; k++) { const a = k * 30 * D2R; rays += S(T`M${100 + 56 * Math.cos(a)} ${100 + 56 * Math.sin(a)}L${100 + (k % 2 ? 66 : 72) * Math.cos(a)} ${100 + (k % 2 ? 66 : 72) * Math.sin(a)}`, '#FFF1C8', 5, ' opacity="0.8"'); }
  return svg(200, 200, C(100, 100, 98, 'url(#h)') + rays + C(100, 100, 46, '#FFF0C4', OL('#F0D8A4', 4)) + C(100, 100, 38, '#FFF9E6') + E(86, 84, 13, 8, '#FFFFFF', ' opacity="0.85" transform="rotate(-35 86 84)"'), d);
}
function moon() {
  const d = rg('g', [[0, '#ECE8FF', 0.5], [0.5, '#DCD8FF', 0.18], [1, '#DCD8FF', 0]]);
  const cres = 'M100 54A46 46 0 1 0 140 122.6A40 40 0 0 1 100 54Z';
  return svg(200, 200, C(100, 100, 98, 'url(#g)') + P(cres, '#FBF4DE', OL('#DCD0B0', 3.5)) +
    P('M88 63Q67 76 65 100Q65 117 74 130', 'none', OL('#FFFFFF', 4) + ' opacity="0.65"') + C(78, 112, 4, '#EADFC0') + C(92, 136, 3, '#EADFC0') + C(70, 90, 2.6, '#EADFC0'), d);
}
// white puffy cloud with a NEUTRAL cool-grey underside: render tints it per mood ('source-atop'), so a grey tint gives a
// soft rain cloud whose shading survives (the shade is darker than the top in every tint).
function cloud(type) {
  const blobs = type === 'a' ? [[66, 92, 34], [114, 70, 46], [170, 62, 44], [214, 82, 36], [250, 98, 26], [38, 104, 22]] : [[58, 94, 26], [98, 78, 34], [146, 72, 40], [194, 84, 32], [234, 98, 24], [34, 106, 18]];
  const sh = '#D9DFE8', ol = '#C9D1DD';
  const base = 'M22 104Q22 126 46 126L258 126Q280 126 278 106L272 96L26 96Z';
  let o = P(base, sh, OL(ol, 3));
  for (const [x, y, r] of blobs) o += C(x, y, r, sh, OL(ol, 3));
  o += P(base, sh);
  for (const [x, y, r] of blobs) o += C(x, y, r, sh);
  for (const [x, y, r] of blobs) o += C(x - r * 0.1, y - r * 0.13, r * 0.85, '#FFFFFF');
  o += P('M32 104Q36 114 52 114L248 114Q266 114 268 104Z', '#FFFFFF');
  o += S('M40 120L262 120', '#C5CEDA', 3, ' opacity="0.7"');
  o += E(type === 'a' ? 104 : 90, type === 'a' ? 50 : 60, 16, 7, '#FFFFFF') + S(arc(type === 'a' ? 160 : 140, type === 'a' ? 55 : 66, 34, 205 * D2R, 255 * D2R), '#FFFFFF', 3);
  return svg(300, 140, o);
}
function rainbow() {
  // the celebration rainbow: soft pastel bands with white edges, little snowy ice floes at both feet (0 0 600 300)
  const bands = ['#F4A9B6', '#F8C9A2', '#F6E2A4', '#C0E2BE', '#AACFEE', '#C8B9EC'];
  const cx = 300, cy = 286, r0 = 262, bw = 18;
  let o = S(arc(cx, cy, r0 + 2, Math.PI, 2 * Math.PI), '#FFFFFF', 6, ' opacity="0.8"');
  bands.forEach((col, i) => { o += S(arc(cx, cy, r0 - bw * (i + 0.5), Math.PI, 2 * Math.PI), col, bw + 0.8); });
  o += S(arc(cx, cy, r0 - bw * 6 - 2, Math.PI, 2 * Math.PI), '#FFFFFF', 4, ' opacity="0.7"');
  o += S(arc(cx, cy, r0 - bw * 1.5, 205 * D2R, 250 * D2R), '#FFFFFF', 4, ' opacity="0.55"');
  const foot = fx => {
    let s = E(fx, 284, 74, 13, '#C6DFF0', OL('#93B8D2', 2.5)) + R(fx - 74, 270, 148, 14, '#C6DFF0') + E(fx, 270, 74, 13, '#F7FCFF', OL('#93B8D2', 2.5));
    for (const [x, y, r] of [[fx - 34, 264, 18], [fx - 6, 256, 24], [fx + 26, 262, 18]]) s += C(x, y, r, '#E6F1F8', OL('#BCD3E4', 2)) ;
    for (const [x, y, r] of [[fx - 34, 264, 18], [fx - 6, 256, 24], [fx + 26, 262, 18]]) s += C(x - r * 0.1, y - r * 0.12, r * 0.82, '#FFFFFF');
    return s + P(star4(fx + 40, 240, 7), '#FFFFFF');
  };
  o += foot(cx - (r0 - bw * 3)) + foot(cx + (r0 - bw * 3));
  return svg(600, 300, o);
}

// =====================================================================================================
// PARTICLES (0 0 32 32; mist 0 0 64 32). Mostly white / pale so the renderer's tint (multiply) works.
// =====================================================================================================
function flakePath(cx, cy, r) {
  let d = '';
  for (let k = 0; k < 6; k++) {
    const a = (k * 60 - 90) * D2R, c = Math.cos(a), s = Math.sin(a), px = -s, py = c;
    d += T`M${cx} ${cy}L${cx + c * r} ${cy + s * r}`;
    const b = r * 0.55, bl = r * 0.3;
    d += T`M${cx + c * b} ${cy + s * b}L${cx + c * (b + bl * 0.7) + px * bl} ${cy + s * (b + bl * 0.7) + py * bl}M${cx + c * b} ${cy + s * b}L${cx + c * (b + bl * 0.7) - px * bl} ${cy + s * (b + bl * 0.7) - py * bl}`;
  }
  return d;
}
function particles() {
  const out = {};
  out.mist = svg(64, 32, E(32, 17, 31, 12, 'url(#m)') + E(22, 15, 16, 8, 'url(#m)') + E(44, 18, 16, 8, 'url(#m)'),
    rg('m', [[0, '#FFFFFF', 0.7], [0.6, '#FFFFFF', 0.3], [1, '#FFFFFF', 0]]));
  out.mote = svg(32, 32, C(16, 16, 15, 'url(#m)') + C(16, 16, 3, '#FFFFFF', ' opacity="0.95"'), rg('m', [[0, '#F4FAFF', 0.85], [0.4, '#EEF6FF', 0.3], [1, '#EEF6FF', 0]]));
  out.sparkle = svg(32, 32, C(16, 16, 15, 'url(#k)') + P(star4(16, 16, 15, 0.12), '#FFFFFF') + P(star4(16, 16, 8, 0.14), '#FFFFFF') + C(16, 16, 2.4, '#FFFFFF'),
    rg('k', [[0, '#F2F9FF', 0.65], [1, '#F2F9FF', 0]]));
  out.star = svg(32, 32, C(16, 16, 15, 'url(#t)') + P(star5(16, 17, 12, 0.48), '#FFF6D8', OL('#EED9A0', 1.2)) + C(14, 14, 2.4, '#FFFFFF'),
    rg('t', [[0, '#FFF6DA', 0.5], [1, '#FFF6DA', 0]]));
  // glint: a crisp sun sparkle on the snow (white core, faint warm-gold halo, a small second sparkle)
  out.glint = svg(32, 32, C(14, 16, 13, 'url(#g)') + P(star4(14, 16, 12, 0.1), '#FFFFFF') + P(star4(14, 16, 6, 0.12), '#FFFDF2') +
    P(star4(25, 7, 4.5, 0.14), '#FFFFFF', ' opacity="0.9"') + C(14, 16, 1.8, '#FFFFFF'),
    rg('g', [[0, '#FFF3C8', 0.7], [0.5, '#FFF3C8', 0.22], [1, '#FFF3C8', 0]]));
  // drift: a wind-blown snow puff with a trailing tail (moves → right)
  out.drift = svg(32, 32, P('M2 18Q10 13 20 13.5L20 21.5Q10 22 2 18Z', 'url(#d)') + C(22, 17.5, 6.2, '#E8EFF6') + C(26.5, 16.5, 4.2, '#E8EFF6') +
    C(21.4, 16.6, 5.2, '#FFFFFF') + C(26, 15.8, 3.4, '#FFFFFF') + C(10, 15.5, 1.4, '#FFFFFF', ' opacity="0.8"') + C(6, 20, 1.1, '#FFFFFF', ' opacity="0.7"'),
    lg('d', [[0, '#FFFFFF', 0], [1, '#FFFFFF', 0.85]], ' x1="0" y1="0" x2="1" y2="0"'));
  // flake: a 6-point snowflake (white, soft cool outline so it reads on white sky / snow)
  out.flake = svg(32, 32, C(16, 16, 15, 'url(#f)') + S(flakePath(16, 16, 12.5), '#B9D0E2', 4.2) + S(flakePath(16, 16, 12.5), '#FFFFFF', 2.2) + C(16, 16, 2.6, '#FFFFFF', OL('#B9D0E2', 1)),
    rg('f', [[0, '#FFFFFF', 0.45], [1, '#FFFFFF', 0]]));
  // drop: a vertical rain streak (thin tail on top → round head at the bottom), pale blue-white
  out.drop = svg(32, 32, P('M16 1Q16.6 14 18.6 24Q19 29 16 29.6Q13 29 13.4 24Q15.4 14 16 1Z', 'url(#r)', OL('#9DB5CB', 0.9)) + E(15.2, 25, 1, 1.8, '#FFFFFF', ' opacity="0.9"'),
    lg('r', [[0, '#EAF3FB', 0], [0.5, '#EAF3FB', 0.7], [1, '#F4F9FD', 1]], V));
  // splash: droplets jumping out of a ring (water / shore)
  out.splash = svg(32, 32, E(16, 25, 12.5, 4.2, 'none', OL('#FFFFFF', 2) + ' opacity="0.9"') + E(16, 25, 6.5, 2.1, 'none', OL('#E3EEF7', 1.3) + ' opacity="0.8"') +
    S('M8.5 22Q7 16 5 13M23.5 22Q25 16 27 13M16 21Q16 14 16 10', '#FFFFFF', 1.8, ' opacity="0.85"') +
    C(4.6, 11.4, 2.2, '#FFFFFF', OL('#A9C3DA', 0.8)) + C(27.4, 11.4, 2.2, '#FFFFFF', OL('#A9C3DA', 0.8)) + C(16, 7.6, 2.5, '#FFFFFF', OL('#A9C3DA', 0.8)) + C(10.5, 9.5, 1.4, '#FFFFFF') + C(21.6, 9, 1.5, '#FFFFFF'));
  // firefly → a tiny 6-point glitter snowflake with a soft white-gold glow (rainbow chapter surprise)
  out.firefly = svg(32, 32, C(16, 16, 15, 'url(#ff)') + S(flakePath(16, 16, 8.5), '#FFF6D6', 2.4) + C(16, 16, 2.4, '#FFFFF6'),
    rg('ff', [[0, '#FFF6D0', 0.8], [0.4, '#FFF3C4', 0.3], [1, '#FFF3C4', 0]]));
  // ember → a tiny pale ice crumb with a cool glow (unused)
  out.ember = svg(32, 32, C(16, 16, 15, 'url(#e)') + P(poly([[11, 19], [14, 11], [21, 12], [22, 19], [16, 22]]), '#EEF6FC', OL('#B5CDE0', 1.2)) + P(poly([[14, 11], [21, 12], [17, 15]]), '#FFFFFF'),
    rg('e', [[0, '#E4F1FB', 0.6], [0.5, '#E4F1FB', 0.2], [1, '#E4F1FB', 0]]));
  // leaf → a pale willow leaf (unused here)
  out.leaf = svg(32, 32, `<g transform="rotate(-30 16 16)">` + P('M16 4Q25 9 24 18Q22.5 26 16 28Q9.5 26 8 18Q7 9 16 4Z', '#D6E2C8', OL('#9FB08C', 1.4)) +
    P('M16 4Q25 9 24 18Q22.5 26 16 28Q21 18 16 4Z', '#C3D2B2', ' opacity="0.8"') + S('M16 6L16 26', '#9FB08C', 1) + `</g>`);
  // butterfly → pale arctic butterfly (unused here)
  out.butterfly = svg(32, 32, P('M15.5 15Q8 4 3.5 8Q1 13 7 16Q2 21 6.5 25Q11 27 15.5 18Z', '#E8EEF8', OL('#A9B6CC', 1.4)) +
    P('M16.5 15Q24 4 28.5 8Q31 13 25 16Q30 21 25.5 25Q21 27 16.5 18Z', '#DDE6F4', OL('#A9B6CC', 1.4)) +
    C(7.5, 11, 2.2, '#F4DDE6') + C(24.5, 11, 2.2, '#F4DDE6') + R(15, 10, 2, 13, '#6E7A8E', ' rx="1"') + S('M15.6 10.5Q14 7 12.5 6M16.4 10.5Q18 7 19.5 6', '#6E7A8E', 1));
  out.dot = svg(32, 32, C(16, 16, 13, '#FFFFFF') + P('M3 16a13 13 0 1 0 26 0a13 13 0 1 0 -26 0ZM3.6 14.8a11.2 11.2 0 1 0 22.4 0a11.2 11.2 0 1 0 -22.4 0Z', '#DADADA', ' fill-rule="evenodd"') + E(11.5, 11, 4.2, 2.8, '#FFFFFF', ' transform="rotate(-35 11.5 11)"'));
  out.confetti_a = svg(32, 32, `<g transform="rotate(18 16 16)"><rect x="8" y="11" width="16" height="10" rx="2.5" fill="#FFFFFF"/><rect x="8" y="16.5" width="16" height="4.5" rx="2" fill="#D8D8D8"/></g>`);
  out.confetti_b = svg(32, 32, S('M5 21Q9 11 13 19T21 17T27 11', '#DADADA', 4.6) + S('M5 20.3Q9 10.3 13 18.3T21 16.3T27 10.3', '#FFFFFF', 2.6));
  // dust → a snow puff (white with a cool blue-grey underside; tintable)
  out.dust = svg(32, 32, C(11, 19, 7.5, '#DCE6EF') + C(17, 14, 9, '#DCE6EF') + C(23, 19.5, 6.5, '#DCE6EF') + R(5, 19, 23, 7.5, '#DCE6EF', ' rx="3.7"') +
    C(10.2, 18, 6, '#FFFFFF') + C(16.2, 12.8, 7.4, '#FFFFFF') + C(22.4, 18.5, 5, '#FFFFFF') + C(6, 10, 1.4, '#FFFFFF') + C(27, 9, 1.2, '#FFFFFF') + C(24, 5, 1, '#FFFFFF'));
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
  wr(env, 'sun', sun()); wr(env, 'moon', moon()); wr(env, 'cloud_a', cloud('a')); wr(env, 'cloud_b', cloud('b')); wr(env, 'rainbow', rainbow());
  const ps = particles();
  for (const k of Object.keys(ps)) wr(par, k, ps[k]);
  console.log('wrote env (' + MOODS.length * 3 + ' layers + sun, moon, clouds, rainbow) and particles: ' + Object.keys(ps).join(', '));
}
module.exports = { MOODS, SKY, SEA, GROUND_BOTTOM, RIM, FAR_HZ, MID_WL, GROUND_LINE, SNOW, PAL };
if (require.main === module) main();
