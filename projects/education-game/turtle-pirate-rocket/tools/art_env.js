// Coco's Coconut Rocket: pirate-island lagoon environment + particle art generator (100 % original, procedurally laid-out flat SVG).
// Usage: node tools/art_env.js [--clean]     Preview scenes + seam proof + RECIPE: node tools/env_scenes.js
// Writes game/assets/default/env/{far,mid}_{sunny,breezy,rain,rainbow}.svg, env/{sun,cloud_a,cloud_b,cloud_rain,rainbow}.svg and
// game/assets/default/particles/{mote,sparkle,star,leaf,petal,drop,bubble,confetti_a,confetti_b,dot,shell}.svg.
// --clean also deletes the jungle-only files (env/{far,mid}_{morning,noon,sunset,night}.svg, env/moon.svg,
// particles/{firefly,butterfly,mist,dust}.svg) — run it once weather.js / assets.js / render.js no longer name them.  (DESIGN §3, §4.4)
//
// Look: a calm turquoise lagoon seen from Coco's beach.
//   far = the HORIZON strip (bottom row = layout.horizonY): a faint far coast, two hazy palm islands, a rocky islet with a striped
//         lighthouse, a toy-like pirate ship (round hull, puffy cream sails, a cream pennant with a little shell dot — no skull),
//         a tiny sandbar; a few far gulls on fair-weather moods.
//   mid = the sea-surface texture band right under the horizon (transparent): a bright horizon line + haze, rows of soft wave
//         dashes growing towards the viewer (perspective), glints (sunny / rainbow), whitecaps (breezy), rain dimples (rain).
//   The sea fill, the animated waves near the shore, the beach, palms, hut are canvas code (game/js/canopy_art.js).
// Colour rule (DESIGN §3): calm, muted, a bit grey / yellow; never an answer hue (red #E84A4A, blue #3C8DE8, yellow #FFD23F,
// green #4CC26B, orange #FF9A2E, purple #8E44AD, pink #FF8FC0). All 4 moods share ONE layout (only the palette changes) so the
// 2.5 s mood crossfade never jumps.
// Tiling: every object crossing x = 0 / 1200 is drawn again at x ± 1200 (wrap()); continuous lines are sums of sines with integer
// periods over W, so both edges match (docs/art/env_seams.png).
// Anchors: far 0 0 1200 240 — row FAR_BASE (240) = the horizon (layout.horizonY); art from ≈ y 100 (lighthouse top) down.
//          mid 0 0 1200 120 — row 0 = the horizon; transparent; its rows fade out from ≈ y 90.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const W = 1200;
const MOODS = ['sunny', 'breezy', 'rain', 'rainbow'];
const FAR_H = 240, FAR_BASE = 240, MID_H = 120, MID_FADE = 90;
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
const rot = (x, y, a) => ` transform="rotate(${f(a)} ${f(x)} ${f(y)})"`;
const stops = s => s.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a !== 1 ? ` stop-opacity="${f(a)}"` : ''}/>`).join('');
const lg = (id, s) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops(s)}</linearGradient>`;
const rg = (id, s, extra = '') => `<radialGradient id="${id}"${extra}>${stops(s)}</radialGradient>`;
function svg(w, h, body, defs = '', comment = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${comment ? `<!-- ${comment} -->` : ''}${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
}
function wrap(x, half, fn) { let o = fn(x); if (x + half > W) o += fn(x - W); if (x - half < 0) o += fn(x + W); return o; }
const hex = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
const mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase();
const sparkleD = (x, y, r) => `M${f(x)} ${f(y - r)}Q${f(x + r * 0.14)} ${f(y - r * 0.14)} ${f(x + r)} ${f(y)}Q${f(x + r * 0.14)} ${f(y + r * 0.14)} ${f(x)} ${f(y + r)}Q${f(x - r * 0.14)} ${f(y + r * 0.14)} ${f(x - r)} ${f(y)}Q${f(x - r * 0.14)} ${f(y - r * 0.14)} ${f(x)} ${f(y - r)}Z`;

// ---------------- palettes (DESIGN §3) ----------------
// sky per mood, y 0 → layout.horizonY; sea per mood, horizonY (far) → canopyY (near, the shoreline)
const SKY = {
  sunny: [[0, '#A9D8F2'], [1, '#E6F4F7']],
  breezy: [[0, '#9CCBE4'], [1, '#DCEFF2']],
  rain: [[0, '#8E9DAE'], [1, '#B9C4CE']],
  rainbow: [[0, '#A7D5EE'], [1, '#F1F0E2']],
};
const SEA = {
  sunny: { far: '#5FB0BC', near: '#8FD3D1' },
  breezy: { far: '#5AA7B6', near: '#88CBCB' },
  rain: { far: '#6A8F97', near: '#7FA9AE' },
  rainbow: { far: '#63B4C0', near: '#94D6D3' },
};
const skyTop = m => SKY[m][0][1], skyBot = m => SKY[m][SKY[m].length - 1][1];
// what distance fades into (≈ the lower sky at the horizon)
const HAZE = { sunny: '#DDEFF3', breezy: '#D3E9EE', rain: '#B3BFC9', rainbow: '#E9EEE3' };
const HAZE_AMT = { coast: 0.72, isle: 0.5, near: 0.32, ship: 0.16 };
const RIM = { sunny: '#FFF8E4', breezy: '#F6FBF6', rain: '#D8DEE4', rainbow: '#FFF3E2' };
const BASE = {
  isle: '#7E9C86', isleSh: '#6A8A76', palm: '#7FA06C', palmSh: '#6A8C5C', trunk: '#9A7A5C', sand: '#E4D3AE', sandSh: '#CDB98E',
  rock: '#9AA0A0', rockSh: '#7F8787', lh: '#F1E8D6', lhSh: '#D9CDB6', lhStripe: '#8696A8', lhRoof: '#6E7C8E', lhGlass: '#E8DDB0',
  hull: '#A07E60', hullSh: '#876850', hullOl: '#5E4632', band: '#EFE2C6', sail: '#F3EAD6', sailSh: '#DFD2B8', mast: '#7C6650', dot: '#C9A57E',
};
function tone(base, amt, m) { return mix(base, HAZE[m], amt); }
function pal(layer, m) { const o = {}; for (const [k, v] of Object.entries(BASE)) o[k] = tone(v, HAZE_AMT[layer], m); o.rim = mix(RIM[m], HAZE[m], HAZE_AMT[layer] * 0.4); return o; }

// =====================================================================================================
// FAR (0 0 1200 240): the horizon strip, bottom row = horizonY
// =====================================================================================================
const B = FAR_BASE;
function palmSil(x, y, h, lean, s, C) {
  // a tiny palm silhouette: curved trunk + 6 drooping fronds
  const tx = x + lean, ty = y - h;
  let o = strokeP(`M${f(x)} ${f(y)}Q${f(x + lean * 0.2)} ${f(y - h * 0.6)} ${f(tx)} ${f(ty)}`, C.trunk, 2.6 * s);
  for (const [a, l] of [[-2.9, 16], [-2.4, 13], [-1.9, 9], [-1.2, 9], [-0.7, 13], [-0.25, 16]]) {
    const ex = tx + Math.cos(a) * l * s, ey = ty + Math.sin(a) * l * s * 0.6 + 6 * s;
    o += P(`M${f(tx)} ${f(ty)}Q${f((tx + ex) / 2)} ${f(Math.min(ty, ey) - 5 * s)} ${f(ex)} ${f(ey)}Q${f((tx + ex) / 2)} ${f(Math.min(ty, ey) - 1 * s)} ${f(tx)} ${f(ty + 1.5 * s)}Z`, C.palm);
  }
  return o;
}
function island(x, hw, h, C, palms, bumps) {
  // a soft dome island with a sandy rim at the waterline; palms [dx, h, lean]
  let o = '';
  const pts = [];
  for (let i = 0; i <= 24; i++) {
    const u = i / 24, dx = (u - 0.5) * 2 * hw;
    let y = B - h * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(dx) / hw, 2)), 0.7);
    for (const [bx, bh, bw] of bumps || []) y -= bh * Math.exp(-Math.pow((dx - bx) / bw, 2));
    pts.push([x + dx, y]);
  }
  pts.push([x + hw, B], [x - hw, B]);
  o += P(poly(pts), C.isle);
  // shade on the right half
  const sh = pts.filter(p => p[0] >= x + hw * 0.1).slice(0, -2);
  if (sh.length > 2) o += P(poly(sh.concat([[x + hw, B], [x + hw * 0.25, B]])), C.isleSh, ' opacity="0.55"');
  o += P(`M${f(x - hw - 6)} ${B}Q${f(x)} ${f(B - 9)} ${f(x + hw + 6)} ${B}Z`, C.sand);
  o += P(`M${f(x - hw + 10)} ${B}Q${f(x + hw * 0.2)} ${f(B - 4)} ${f(x + hw + 4)} ${B}Z`, C.sandSh, ' opacity="0.6"');
  for (const [dx, ph, lean, s] of palms || []) {
    // the palm stands on the dome surface
    let top = B; for (const p of pts) if (Math.abs(p[0] - (x + dx)) < hw / 12 + 0.1) top = Math.min(top, p[1]);
    o += palmSil(x + dx, top + 3, ph, lean, s || 1, C);
  }
  return o;
}
function lighthouse(x, C, m) {
  // a rocky islet + a little striped lighthouse (cream + slate stripes), lamp room, round cap
  let o = '';
  o += P(`M${f(x - 46)} ${B}Q${f(x - 40)} ${f(B - 16)} ${f(x - 20)} ${f(B - 20)}Q${f(x + 4)} ${f(B - 26)} ${f(x + 26)} ${f(B - 17)}Q${f(x + 44)} ${f(B - 12)} ${f(x + 50)} ${B}Z`, C.rock);
  o += P(`M${f(x + 6)} ${f(B - 22)}Q${f(x + 28)} ${f(B - 17)} ${f(x + 44)} ${f(B - 10)}Q${f(x + 48)} ${f(B - 4)} ${f(x + 50)} ${B}L${f(x + 10)} ${B}Z`, C.rockSh, ' opacity="0.7"');
  const y0 = B - 22, top = B - 104, w0 = 15, w1 = 10;
  const body = `M${f(x - w0)} ${f(y0)}L${f(x - w1)} ${f(top)}L${f(x + w1)} ${f(top)}L${f(x + w0)} ${f(y0)}Z`;
  o += P(body, C.lh);
  // stripes (clipped by geometry: trapezoid slices)
  const at = (y) => w0 + (w1 - w0) * (y0 - y) / (y0 - top);
  for (const [ya, yb] of [[y0 - 14, y0 - 28], [y0 - 44, y0 - 58]]) o += P(`M${f(x - at(ya))} ${f(ya)}L${f(x - at(yb))} ${f(yb)}L${f(x + at(yb))} ${f(yb)}L${f(x + at(ya))} ${f(ya)}Z`, C.lhStripe);
  o += P(`M${f(x + 3)} ${f(y0)}L${f(x + 2)} ${f(top)}L${f(x + w1)} ${f(top)}L${f(x + w0)} ${f(y0)}Z`, C.lhSh, ' opacity="0.45"');
  // gallery + lamp room + cap
  o += rect(x - 14, top - 4, 28, 5, C.lhRoof, ' rx="2"');
  o += rect(x - 8, top - 17, 16, 13, C.lhGlass, ' rx="2"');
  o += strokeP(`M${f(x)} ${f(top - 17)}V${f(top - 4)}`, C.lhRoof, 1.4);
  o += P(`M${f(x - 11)} ${f(top - 17)}Q${f(x)} ${f(top - 32)} ${f(x + 11)} ${f(top - 17)}Z`, C.lhRoof);
  o += circ(x, top - 30, 2.4, C.lhRoof);
  // a little door + window
  o += P(`M${f(x - 4)} ${f(y0)}V${f(y0 - 8)}Q${f(x)} ${f(y0 - 12)} ${f(x + 4)} ${f(y0 - 8)}V${f(y0)}Z`, C.lhRoof, ' opacity="0.8"');
  o += circ(x - 1, y0 - 36, 2.2, C.lhRoof, ' opacity="0.7"');
  // the lamp glows softly in the rain
  if (m === 'rain') o = circ(x, top - 10, 30, 'url(#lamp)') + o + circ(x, top - 10, 5, '#FFF3CE', ' opacity="0.95"');
  return o;
}
function ship(x, C, m) {
  // a toy-like pirate ship: chunky round hull with a cream band and 3 portholes, two masts with puffy cream sails, a crow's nest,
  // a cream pennant with a little shell dot; no skull, no cannons. Waterline at B - 2.
  const y = B - 2;
  let o = '';
  const hull = `M${f(x - 62)} ${f(y - 30)}Q${f(x - 58)} ${f(y - 4)} ${f(x - 30)} ${f(y)}L${f(x + 40)} ${f(y)}Q${f(x + 62)} ${f(y - 6)} ${f(x + 70)} ${f(y - 34)}Q${f(x + 50)} ${f(y - 28)} ${f(x + 34)} ${f(y - 26)}L${f(x - 40)} ${f(y - 26)}Q${f(x - 52)} ${f(y - 27)} ${f(x - 62)} ${f(y - 30)}Z`;
  // masts first (behind the sails)
  const m1 = x - 16, m2 = x + 24;
  o += rect(m1 - 2, y - 104, 4, 80, C.mast, ' rx="2"') + rect(m2 - 2, y - 86, 4, 62, C.mast, ' rx="2"');
  // crow's nest + pennant
  o += P(`M${f(m1 - 7)} ${f(y - 100)}L${f(m1 + 7)} ${f(y - 100)}L${f(m1 + 5)} ${f(y - 92)}L${f(m1 - 5)} ${f(y - 92)}Z`, C.hullSh);
  o += P(`M${f(m1 + 1)} ${f(y - 116)}Q${f(m1 + 14)} ${f(y - 118)} ${f(m1 + 26)} ${f(y - 111)}Q${f(m1 + 14)} ${f(y - 107)} ${f(m1 + 1)} ${f(y - 106)}Z`, C.sail);
  o += circ(m1 + 9, y - 111.5, 2.4, C.dot);
  o += rect(m1 - 1, y - 118, 2, 18, C.mast);
  // sails: two puffy rounded squares on the big mast, one on the small mast (billowing to the right)
  const sail = (cx, y0, w, h) => {
    let s = P(`M${f(cx - w / 2)} ${f(y0)}Q${f(cx)} ${f(y0 - 4)} ${f(cx + w / 2)} ${f(y0)}Q${f(cx + w / 2 + 9)} ${f(y0 + h / 2)} ${f(cx + w / 2)} ${f(y0 + h)}Q${f(cx)} ${f(y0 + h + 4)} ${f(cx - w / 2)} ${f(y0 + h)}Q${f(cx - w / 2 + 6)} ${f(y0 + h / 2)} ${f(cx - w / 2)} ${f(y0)}Z`, C.sail);
    s += P(`M${f(cx + w * 0.12)} ${f(y0 + 1)}Q${f(cx + w / 2)} ${f(y0)} ${f(cx + w / 2)} ${f(y0)}Q${f(cx + w / 2 + 9)} ${f(y0 + h / 2)} ${f(cx + w / 2)} ${f(y0 + h)}Q${f(cx + w * 0.2)} ${f(y0 + h + 2)} ${f(cx + w * 0.12)} ${f(y0 + h + 1)}Q${f(cx + w * 0.26)} ${f(y0 + h / 2)} ${f(cx + w * 0.12)} ${f(y0 + 1)}Z`, C.sailSh, ' opacity="0.8"');
    s += rect(cx - w / 2 - 3, y0 - 2, w + 6, 3, C.mast, ' rx="1.5"');
    return s;
  };
  o += sail(m1, y - 88, 40, 26) + sail(m1, y - 58, 48, 28) + sail(m2, y - 76, 36, 44);
  // jib (triangle to the bow)
  o += P(`M${f(m2 + 4)} ${f(y - 84)}Q${f(m2 + 30)} ${f(y - 56)} ${f(m2 + 44)} ${f(y - 30)}L${f(m2 + 6)} ${f(y - 32)}Z`, C.sail);
  // hull
  o += P(hull, C.hull);
  o += P(`M${f(x - 60)} ${f(y - 22)}Q${f(x)} ${f(y - 18)} ${f(x + 66)} ${f(y - 25)}L${f(x + 64)} ${f(y - 19)}Q${f(x)} ${f(y - 12)} ${f(x - 58)} ${f(y - 16)}Z`, C.band);
  o += P(`M${f(x - 30)} ${f(y)}L${f(x + 40)} ${f(y)}Q${f(x + 58)} ${f(y - 5)} ${f(x + 64)} ${f(y - 16)}Q${f(x)} ${f(y - 10)} ${f(x - 50)} ${f(y - 12)}Q${f(x - 44)} ${f(y - 2)} ${f(x - 30)} ${f(y)}Z`, C.hullSh, ' opacity="0.75"');
  for (const dx of [-28, -2, 24]) o += circ(x + dx, y - 21, 3, C.hullOl, ' opacity="0.7"');
  // stern cabin
  o += P(`M${f(x - 62)} ${f(y - 30)}L${f(x - 64)} ${f(y - 42)}Q${f(x - 52)} ${f(y - 44)} ${f(x - 40)} ${f(y - 40)}L${f(x - 40)} ${f(y - 26)}Q${f(x - 52)} ${f(y - 27)} ${f(x - 62)} ${f(y - 30)}Z`, C.hullSh);
  o += rect(x - 58, y - 39, 10, 6, C.band, ' rx="2" opacity="0.9"');
  // a soft hull highlight on the light side + a little wake
  o += strokeP(`M${f(x - 52)} ${f(y - 27)}Q${f(x - 10)} ${f(y - 25)} ${f(x + 34)} ${f(y - 27)}`, C.rim, 1.6, ' opacity="0.7"');
  return o;
}
// tile coordinates (the strip is rendered at k ≈ 1.3 so ONE tile spans a landscape screen: no repeated ship / lighthouse)
const ISLES = [
  // [x, half-width, height, palms[[dx, h, lean, s]], bumps[[dx, h, w]]]
  [150, 80, 20, [[-36, 22, -3, 0.6], [-18, 27, 4, 0.65], [26, 18, 3, 0.55]], [[-22, 13, 24], [30, 6, 20]]],
  [330, 30, 7, [], []],
  [640, 40, 11, [[6, 19, -4, 0.55]], [[-10, 6, 16]]],
  [1010, 60, 15, [[-14, 22, 3, 0.6], [16, 18, -3, 0.5]], [[-6, 8, 20]]],
];
const LIGHT_X = 470, SHIP_X = 780, BAR_X = 900, OBJ_S = 0.55;
const scaled = (x, s, body) => `<g transform="translate(${f(x)} ${B}) scale(${s}) translate(${f(-x)} ${-B})">${body}</g>`;
function far(m) {
  const Cc = pal('coast', m), Ci = pal('isle', m), Cn = pal('near', m), Cs = pal('ship', m);
  let o = '', defs = '';
  // 1. a faint far coast along the whole horizon (periodic low humps, mostly 2–9 px tall)
  const hc = wave([[5, 3, 0.5], [3, 7, 2.1], [2, 13, 1.3]]);
  const pts = [[-4, B]];
  for (let x = 0; x <= W; x += 8) pts.push([x, B - Math.max(0, 3 + hc(x) * 0.6)]);
  pts.push([W + 4, B]);
  o += P(poly(pts), Cc.isle, ' opacity="0.5"');
  // 2. the hazy palm islands
  for (const [x, hw, h, palms, bumps] of ISLES) o += wrap(x, hw + 30, X => island(X, hw, h, Ci, palms, bumps));
  // 3. the tiny sandbar
  o += P(`M${BAR_X - 20} ${B}Q${BAR_X} ${B - 4} ${BAR_X + 20} ${B}Z`, Cn.sand);
  // 4. the lighthouse islet
  if (m === 'rain') defs += rg('lamp', [[0, '#FFF0C8', 0.75], [0.5, '#FFF0C8', 0.25], [1, '#FFF0C8', 0]]);
  o += scaled(LIGHT_X, OBJ_S, lighthouse(LIGHT_X, Cn, m));
  // 5. the pirate ship
  o += scaled(SHIP_X, OBJ_S, ship(SHIP_X, Cs, m));
  // 6. a few far gulls (fair weather)
  if (m !== 'rain') {
    const g = mix('#7C8A96', HAZE[m], 0.35);
    for (const [x, y, s] of [[260, 176, 0.6], [276, 168, 0.5], [560, 160, 0.55], [1100, 184, 0.5], [1116, 176, 0.45]]) o += strokeP(`M${f(x - 7 * s)} ${f(y - 2 * s)}Q${f(x - 3 * s)} ${f(y - 6 * s)} ${f(x)} ${f(y)}Q${f(x + 3 * s)} ${f(y - 6 * s)} ${f(x + 7 * s)} ${f(y - 2 * s)}`, g, 1.8 * s);
  }
  // 7. a soft haze line hugging the waterline (melts the bases into the sea)
  defs += lg('hz', [[0, HAZE[m], 0], [1, HAZE[m], m === 'rain' ? 0.55 : 0.35]]);
  o += rect(0, B - 6, W, 6, 'url(#hz)');
  return svg(W, FAR_H, o, defs, `sky ${skyTop(m)} ${skyBot(m)} sea ${SEA[m].near} ${SEA[m].far}`);
}

// =====================================================================================================
// MID (0 0 1200 120): sea-surface texture band, row 0 = the horizon (transparent)
// =====================================================================================================
function mid(m) {
  let o = '', defs = '';
  const S = SEA[m];
  const light = m === 'rain' ? '#DCE4E6' : '#FFFFFF', dark = mix(S.far, '#2E5E6A', 0.35);
  // 1. haze just under the horizon + a bright horizon line
  defs += lg('hz', [[0, HAZE[m], m === 'rain' ? 0.7 : 0.55], [1, HAZE[m], 0]]);
  o += rect(0, 0, W, 16, 'url(#hz)') + rect(0, 0, W, 1.6, light, ' opacity="0.7"');
  // 2. rows of soft wave dashes (perspective: rows spread and dashes grow downwards), fading out after MID_FADE
  const R = rng({ sunny: 3, breezy: 5, rain: 7, rainbow: 9 }[m]);
  const nRows = 11;
  let dl = '', dd = '';
  for (let r = 0; r < nRows; r++) {
    const u = r / (nRows - 1), y = 6 + Math.pow(u, 1.5) * 106, len = 8 + 34 * u, th = 1 + 2 * u;
    const fade = y > MID_FADE ? Math.max(0, 1 - (y - MID_FADE) / (MID_H - MID_FADE)) : 1;
    const step = 46 + 70 * u;
    const off = R() * step;
    for (let x = off; x < W + off; x += step * (0.8 + R() * 0.45)) {
      const xx = x % W, l = len * (0.7 + R() * 0.6), cr = (m === 'breezy' ? 2.6 : 1.6) * (0.5 + u);
      const a = (0.3 + 0.25 * u) * fade * (m === 'rain' ? 0.75 : 1);
      dl += wrap(xx, l, X => strokeP(`M${f(X - l / 2)} ${f(y)}Q${f(X)} ${f(y - cr)} ${f(X + l / 2)} ${f(y)}`, light, th, ` opacity="${f(a)}"`));
      if (u > 0.3) dd += wrap(xx + l * 0.3, l, X => strokeP(`M${f(X - l * 0.4)} ${f(y + th * 1.6)}Q${f(X)} ${f(y + th * 1.6 + cr * 0.6)} ${f(X + l * 0.4)} ${f(y + th * 1.6)}`, dark, th * 0.8, ` opacity="${f(0.14 * fade)}"`));
    }
  }
  o += dd + dl;
  // 3. mood touches
  const R2 = rng(41);
  if (m === 'sunny' || m === 'rainbow') {
    const col = m === 'rainbow' ? '#FFF6E6' : '#FFFDF2';
    for (let i = 0; i < 18; i++) { const x = R2() * W, y = 4 + Math.pow(R2(), 1.3) * 80, r = 2.2 + R2() * 3.2; o += wrap(x, r, X => P(sparkleD(X, y, r), col, ' opacity="0.85"')); }
  }
  if (m === 'breezy') {   // little whitecaps: a curl + 2 foam dots
    for (let i = 0; i < 22; i++) {
      const x = R2() * W, u = R2(), y = 10 + Math.pow(u, 1.3) * 80, s = 0.6 + u * 0.9;
      o += wrap(x, 14 * s, X => P(`M${f(X - 9 * s)} ${f(y)}Q${f(X - 2 * s)} ${f(y - 6 * s)} ${f(X + 6 * s)} ${f(y - 3 * s)}Q${f(X + 2 * s)} ${f(y - 1 * s)} ${f(X + 1 * s)} ${f(y + 1 * s)}Q${f(X - 4 * s)} ${f(y - 1 * s)} ${f(X - 9 * s)} ${f(y)}Z`, '#FFFFFF', ' opacity="0.85"') + circ(X + 9 * s, y - 1 * s, 1.2 * s, '#FFFFFF', ' opacity="0.7"'));
    }
  }
  if (m === 'rain') {     // rain dimples: tiny flat rings
    for (let i = 0; i < 46; i++) { const x = R2() * W, u = R2(), y = 6 + Math.pow(u, 1.2) * 84, rx = 3 + 6 * u; o += wrap(x, rx, X => ell(X, y, rx, rx * 0.3, 'none', OL('#E6ECEE', 1) + ' opacity="0.6"')); }
  }
  return svg(W, MID_H, o, defs, `sea texture ${m}: row 0 = horizonY; sea ${S.near} ${S.far}`);
}

// =====================================================================================================
// SKY: sun, clouds, rain cloud, rainbow
// =====================================================================================================
function sun() {
  const d = rg('h', [[0, '#FFF6DC', 0.9], [0.45, '#FFF2CF', 0.4], [1, '#FFF2CF', 0]]);
  let rays = '';
  for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, r0 = 56, r1 = k % 2 ? 70 : 76, w = 0.12; rays += `M${f(100 + Math.cos(a - w) * r0)} ${f(100 + Math.sin(a - w) * r0)}Q${f(100 + Math.cos(a) * (r1 + 4))} ${f(100 + Math.sin(a) * (r1 + 4))} ${f(100 + Math.cos(a + w) * r0)} ${f(100 + Math.sin(a + w) * r0)}Z`; }
  return svg(200, 200, circ(100, 100, 98, 'url(#h)') + P(rays, '#FFF0C4', ' opacity="0.9"') + circ(100, 100, 48, '#FFF1C6', OL('#F2D9A0', 4)) + circ(100, 100, 40, '#FFF7DE') +
    ell(86, 84, 13, 8, '#FFFFFF', ' opacity="0.85"' + rot(86, 84, -35)), d, 'sun: centre (100,100), soft rounded rays, no face');
}
function cloud(type) {
  // white art (render tints it per mood with a 'source-atop' overlay); soft cool-grey shade, no outline
  const blobs = type === 'a' ? [[66, 92, 34], [112, 70, 46], [166, 60, 44], [212, 80, 36], [250, 98, 26], [38, 106, 22]] : [[60, 96, 26], [98, 78, 34], [146, 70, 40], [194, 84, 32], [234, 100, 22], [32, 108, 16]];
  let sh = '', lit = '', hi = '';
  for (const [x, y, r] of blobs) { sh += circ(x, y, r, '#E4E9F1'); lit += circ(x - r * 0.1, y - r * 0.14, r * 0.86, '#FFFFFF'); if (r > 30) hi += ell(x - r * 0.34, y - r * 0.44, r * 0.3, r * 0.14, '#FFFFFF', rot(x - r * 0.34, y - r * 0.44, -26)); }
  const base = P('M22 104Q20 126 46 126L258 126Q282 126 280 106L276 96L24 96Z', '#E4E9F1') + P('M26 102Q26 118 48 118L254 118Q276 118 274 104L270 96L28 96Z', '#FFFFFF');
  return svg(300, 140, sh + base + lit + hi, '', `cloud_${type}: centre (150,70)`);
}
function cloudRain() {
  // a fuller, flatter rain cloud in soft greys (darker belly), same 300×140 box; render may tint it further
  const blobs = [[54, 88, 32], [96, 64, 44], [150, 52, 48], [204, 66, 42], [246, 88, 32], [28, 102, 20], [272, 102, 20]];
  let sh = '', lit = '', hi = '';
  for (const [x, y, r] of blobs) { sh += circ(x, y + 4, r, '#AEB8C4'); lit += circ(x - r * 0.08, y - r * 0.1, r * 0.86, '#D7DDE4'); if (r > 40) hi += ell(x - r * 0.3, y - r * 0.42, r * 0.32, r * 0.13, '#EEF1F4', rot(x - r * 0.3, y - r * 0.42, -22)); }
  const base = P('M14 100Q12 130 44 130L262 130Q292 130 288 102L280 90L20 90Z', '#AEB8C4') + P('M20 98Q20 120 46 120L256 120Q282 120 280 100L274 90L24 90Z', '#C4CCD5');
  return svg(300, 140, sh + base + lit + hi, '', 'cloud_rain: centre (150,70), soft grey');
}
function rainbow() {
  // a soft pastel arc: 6 bands (rose, peach, butter, mint, sky, lilac — all pale, far from the answer colours), centre (500, 500),
  // outer r 480, band 16; the feet fade out over the bottom 110 px; an inner soft glow
  const cols = ['#F2B8B2', '#F5CFA8', '#F3E5AA', '#C3E3B8', '#B6D4EC', '#CDBFE4'];
  const R0 = 480, bw = 16;
  let o = '';
  const defs = lg('fd', [[0, '#FFFFFF', 1], [0.74, '#FFFFFF', 1], [1, '#FFFFFF', 0]]) +
    `<mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="1000" height="500"><rect width="1000" height="500" fill="url(#fd)"/></mask>` +
    rg('gl', [[0, '#FFFFFF', 0], [0.82, '#FFFFFF', 0], [0.9, '#FFFDF4', 0.35], [1, '#FFFDF4', 0]], ' cx="500" cy="500" r="384" gradientUnits="userSpaceOnUse"');
  cols.forEach((c, i) => { const r = R0 - i * bw - bw / 2; o += `<path d="M${500 - r} 500A${r} ${r} 0 0 1 ${500 + r} 500" fill="none" stroke="${c}" stroke-width="${bw + 1}" opacity="0.78"/>`; });
  o += `<path d="M${500 - R0} 500A${R0} ${R0} 0 0 1 ${500 + R0} 500" fill="none" stroke="#FFFFFF" stroke-width="2" opacity="0.35"/>`;
  return svg(1000, 500, `<g mask="url(#m)">${circ(500, 500, 384, 'url(#gl)')}${o}</g>`, defs, 'rainbow: arc centre (500,500) outer r 480 inner r 384; feet = row 500 (horizonY)');
}

// =====================================================================================================
// PARTICLES (0 0 32 32)
// =====================================================================================================
function particles() {
  const out = {};
  out.mote = svg(32, 32, circ(16, 16, 15, 'url(#m)') + circ(16, 16, 3, '#FFFBEE', ' opacity="0.9"'), rg('m', [[0, '#FFF7E2', 0.8], [0.4, '#FFF1D4', 0.3], [1, '#FFF1D4', 0]]));
  out.sparkle = svg(32, 32, circ(16, 16, 15, 'url(#k)') + P('M16 1Q17.7 14.3 31 16Q17.7 17.7 16 31Q14.3 17.7 1 16Q14.3 14.3 16 1Z', '#FFF6DA') + P('M16 7.5Q16.9 15.1 24.5 16Q16.9 16.9 16 24.5Q15.1 16.9 7.5 16Q15.1 15.1 16 7.5Z', '#FFFFFF'),
    rg('k', [[0, '#FFF8E0', 0.6], [1, '#FFF8E0', 0]]));
  out.star = svg(32, 32, circ(16, 16, 15, 'url(#t)') + P('M16 3Q17.2 14.8 29 16Q17.2 17.2 16 29Q14.8 17.2 3 16Q14.8 14.8 16 3Z', '#FFF4D2') + circ(16, 16, 3.2, '#FFFFFF'),
    rg('t', [[0, '#FFF6DA', 0.5], [1, '#FFF6DA', 0]]));
  // petal: a plumeria (frangipani) petal, cream with a soft peach base
  out.petal = svg(32, 32, `<g transform="rotate(-25 16 16)">` + P('M16 3Q25 6 24.5 15Q23.5 24 16 29Q8.5 24 7.5 15Q7 6 16 3Z', '#FBF2E0', OL('#D9C3A0', 1.4)) +
    P('M16 29Q12 24 12.5 19Q16 21 19.5 19Q20 24 16 29Z', '#F3D2B0') + P('M16 29Q23.5 24 24.5 15Q24 23 16 29Z', '#EEDFC6') + ell(12.6, 10.5, 2.2, 3.6, '#FFFFFF', ' opacity="0.85"') + `</g>`);
  // leaf: a slim palm leaflet, muted sage (calmer than answer green)
  out.leaf = svg(32, 32, `<g transform="rotate(-38 16 16)">` + P('M16 2Q21 9 20.5 17Q19.5 25 16 30Q12.5 25 11.5 17Q11 9 16 2Z', '#A3BA86', OL('#6A8452', 1.5)) +
    P('M16 30Q19.5 25 20.5 17Q21 9 16 2Q18 16 16 30Z', '#8DA672', ' opacity="0.85"') + strokeP('M16 31L16 5', '#6A8452', 1.1) +
    ell(13.6, 12, 1.4, 4, '#E2EBCB', ' opacity="0.8"') + `</g>`);
  // drop: a raindrop (pale blue-grey, a highlight)
  out.drop = svg(32, 32, P('M16 3Q24 15 24 20Q24 28 16 28Q8 28 8 20Q8 15 16 3Z', '#DDEBF2', OL('#A6C2D0', 1.6)) + ell(12.5, 19, 2, 3.6, '#FFFFFF', ' opacity="0.9"'));
  // bubble: a round bubble ring with a highlight and a faint fill
  out.bubble = svg(32, 32, circ(16, 16, 13, '#E9F7F7', ' opacity="0.35"') + circ(16, 16, 13, 'none', OL('#FFFFFF', 2) + ' opacity="0.95"') +
    P('M8.5 12Q10 7.8 14.5 6.6', 'none', OL('#FFFFFF', 2.4)) + circ(21.5, 21, 1.8, '#FFFFFF', ' opacity="0.8"'));
  // shell: a tiny cream scallop shell with soft peach ribs (burst confetti; never an answer colour)
  out.shell = svg(32, 32, P('M16 27L7 22Q3 13 9 8Q16 3 23 8Q29 13 25 22Z', '#F4E4CF', OL('#C9A486', 1.5)) +
    strokeP('M16 26L10 9M16 26L16 6M16 26L22 9M16 26L6.5 15M16 26L25.5 15', '#DDB89A', 1.2) +
    P('M12.5 27Q16 24 19.5 27L18 29.5Q16 28.8 14 29.5Z', '#E8CDB2', OL('#C9A486', 1.2)) + ell(11.5, 11, 1.8, 2.8, '#FFFFFF', ' opacity="0.8"' + rot(11.5, 11, -30)));
  out.dot = svg(32, 32, circ(16, 16, 13, '#FFFFFF') + P('M3 16a13 13 0 1 0 26 0a13 13 0 1 0 -26 0ZM3.6 14.8a11.2 11.2 0 1 0 22.4 0a11.2 11.2 0 1 0 -22.4 0Z', '#DADADA', ' fill-rule="evenodd"') + ell(11.5, 11, 4.2, 2.8, '#FFFFFF', ' transform="rotate(-35 11.5 11)"'));
  out.confetti_a = svg(32, 32, `<g transform="rotate(18 16 16)"><rect x="8" y="11" width="16" height="10" rx="2.5" fill="#FFFFFF"/><rect x="8" y="16.5" width="16" height="4.5" rx="2" fill="#D8D8D8"/></g>`);
  out.confetti_b = svg(32, 32, strokeP('M5 21Q9 11 13 19T21 17T27 11', '#DADADA', 4.6) + strokeP('M5 20.3Q9 10.3 13 18.3T21 16.3T27 10.3', '#FFFFFF', 2.6));
  return out;
}

// =====================================================================================================
const OLD_ENV = ['far_morning', 'far_noon', 'far_sunset', 'far_night', 'mid_morning', 'mid_noon', 'mid_sunset', 'mid_night', 'moon'];
const OLD_PARTS = ['firefly', 'butterfly', 'mist', 'dust'];
function main() {
  const env = path.join(A, 'env'), par = path.join(A, 'particles');
  fs.mkdirSync(env, { recursive: true }); fs.mkdirSync(par, { recursive: true });
  const wr = (dir, n, s) => fs.writeFileSync(path.join(dir, n + '.svg'), s);
  if (process.argv.includes('--clean')) {
    for (const n of OLD_ENV) { const p = path.join(env, n + '.svg'); if (fs.existsSync(p)) fs.unlinkSync(p); }
    for (const n of OLD_PARTS) { const p = path.join(par, n + '.svg'); if (fs.existsSync(p)) fs.unlinkSync(p); }
  }
  const ps = particles();
  for (const m of MOODS) { wr(env, 'far_' + m, far(m)); wr(env, 'mid_' + m, mid(m)); }
  wr(env, 'sun', sun()); wr(env, 'cloud_a', cloud('a')); wr(env, 'cloud_b', cloud('b')); wr(env, 'cloud_rain', cloudRain()); wr(env, 'rainbow', rainbow());
  for (const k of Object.keys(ps)) wr(par, k, ps[k]);
  // sanity: no <text>, no scripts, no fonts, no external refs, width/height = viewBox
  for (const dir of [env, par]) for (const fn of fs.readdirSync(dir)) {
    const s = fs.readFileSync(path.join(dir, fn), 'utf8');
    if (/<text|<script|font|href=|url\((?!#)|NaN|undefined|Infinity/.test(s)) throw new Error('SVG rule broken in ' + fn);
    const mm = s.match(/width="(\d+)" height="(\d+)" viewBox="0 0 (\d+) (\d+)"/);
    if (!mm || mm[1] !== mm[3] || mm[2] !== mm[4]) throw new Error('size != viewBox in ' + fn);
  }
  let kb = 0; for (const fn of fs.readdirSync(env)) kb += fs.statSync(path.join(env, fn)).size;
  console.log('wrote env (' + fs.readdirSync(env).length + ' files, ' + Math.round(kb / 1024) + ' KB): ' + fs.readdirSync(env).join(' ') + '\nparticles: ' + Object.keys(ps).join(', '));
}
module.exports = { MOODS, SKY, SEA, HAZE, FAR_H, FAR_BASE, MID_H, MID_FADE, LIGHT_X, SHIP_X };
if (require.main === module) main();
