// Rin's Moon Rover: environment + particle art generator (100 % original, hand-laid flat SVG; DESIGN §0.2, §0.5, §3, §4.4).
// Writes game/assets/default/env/{wall_<m>, bakery, crater, rock, flag, plant_<m>}.svg and the particles
// particles/{crumb, heart, stardust}.svg (every other particle is kept as it is). Any other (old) env file is deleted
// (flour, rollingpin, jar are gone).
// Usage: node tools/art_env.js      Preview scenes + RECIPE: node tools/env_scenes.js
//
// Look (general references studied for mood only — cartoon moon surfaces, picture-book space skylines; every shape here is
// our own): a deep calm night sky with tiny cream stars and one soft milky band; at the bottom edge a little planet's horizon
// (two layers of rounded hills + the near ground strip). The ringed planet, the far moon, the summer sun, the twinkles and
// the falling snow are drawn LIVE by MR.TableArt.drawWall (one instance each, they drift), so the SVG stays tileable.
//
// wall_<m>  0 0 1600 400. The WHOLE band is periodic (x 0 ≡ x 1600): hills are sums of sines with integer periods per 1600
//           units and every star / tree near an edge is repeated at ±1600 — the renderer tiles it sideways (RECIPE.TILE).
//           Far hill tops ≈ y 286..318, near hills ≈ y 322..356, ground strip y 380..400 = the season's ground base colour
//           (so the table below continues it without a seam). Sky colours in a comment <!-- sky #top #bottom -->.
// bakery    0 0 260 240 = Rin's rocket base: a round silver hangar (hatch at the bottom centre = the door, anchor (130, 236)),
//           a little parked rocket on the right (porthole centre (214, 104) r 12, glowing #FFC977), a radar dish on the left
//           (dish tip (40, 62)), a hatch puff origin (130, 168).
// crater 0 0 140 70 anchor (70, 64) · rock 0 0 90 60 anchor (45, 56) · flag 0 0 70 110 anchor (30, 106) (pole base)
// plant_<m> 0 0 120 140 anchor (60, 136): a space-greenhouse pot (silver pot + glass bubble) — spring blossom sprig, summer
//           sun-flower dish, autumn amber leaf sprig, winter frosty pine.
// Colour rule: nothing in a saturated answer hue (red #E84A4A, blue #3C8DE8, yellow #FFD23F, green #4CC26B, orange #FF9A2E,
// purple #8E44AD, pink #FF8FC0). Ground things are calm greys / lilac-greys / creams; crater + rock sprites use
// semi-transparent shading so they sit on every planet's dust.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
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
const stops = s => s.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a !== 1 ? ` stop-opacity="${a}"` : ''}/>`).join('');
const rg = (id, s, extra = '') => `<radialGradient id="${id}"${extra}>${stops(s)}</radialGradient>`;
const lg = (id, s, extra = '') => `<linearGradient id="${id}"${extra}>${stops(s)}</linearGradient>`;
const V = ' x1="0" y1="0" x2="0" y2="1"';
const op = a => ` opacity="${a}"`;
const rot = (a, x, y) => ` transform="rotate(${f(a)} ${f(x)} ${f(y)})"`;
function svg(w, h, body, defs = '', comment = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${comment ? `<!-- ${comment} -->` : ''}${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
}
const hsh = (a, b) => { let h = Math.imul(a * 374761393 + b * 668265263, 1274126177); h ^= h >>> 13; h = Math.imul(h, 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** repeat an element at x−1600 / x+1600 when it is within `m` of a tile edge (the band is periodic) */
const wrap = (x, m, fn) => fn(x) + (x < m ? fn(x + 1600) : '') + (x > 1600 - m ? fn(x - 1600) : '');

// ---------------- palettes (DESIGN §0.2) ----------------
const SKY_TOP = '#1F2550', SKY_MID = '#3B4280';
// the horizon glow at the bottom of the sky, per planet (the second sky colour)
const SKY = {
  spring: [SKY_TOP, '#5D5592'],
  summer: [SKY_TOP, '#6A5A86'],
  autumn: [SKY_TOP, '#5F4F7C'],
  winter: [SKY_TOP, '#4F5F94'],
};
const GROUND = { spring: '#ECE6DA', summer: '#F1E6CB', autumn: '#EBDCC9', winter: '#E1E6EC' };
const BOWL = { spring: '#DCD4C6', summer: '#E2D3B2', autumn: '#DBC7B0', winter: '#CBD3DD' };
const HILLS = {   // far hill, far outline, near hill, near shade, near outline, tree fill / shade / outline, trunk
  spring: { far: '#7D70AE', farOl: '#685C98', near: '#B4A7D8', nearSh: '#9C8FC6', nearOl: '#7F72AC', tree: '#F2D7DE', treeSh: '#E2BCC8', treeOl: '#B98FA3', trunk: '#8C7396' },
  summer: { far: '#B99A78', farOl: '#9C7F62', near: '#E9CF92', nearSh: '#D8B978', nearOl: '#B4955E', tree: null },
  autumn: { far: '#8F6670', farOl: '#76525C', near: '#B98370', nearSh: '#A26F5E', nearOl: '#835646', tree: '#D9A06A', treeSh: '#C08350', treeOl: '#9E6A40', trunk: '#6E4E48' },
  winter: { far: '#B7C2DD', farOl: '#98A5C6', near: '#EEF3FA', nearSh: '#CCD6E6', nearOl: '#9FAECB', tree: null },
};
const NEUTRAL = { silver: '#D4D2E0', silverSh: '#AEABC4', silverOl: '#6E6B8E', silverLt: '#ECEBF4', white: '#F6F4EE', whiteSh: '#D9D5E6', whiteOl: '#8A86A6',
  lilac: '#A9A3C4', lilacSh: '#8E88AE', warm: '#FFC977', cream: '#FFF4D6', glassOl: '#7C8FB0' };

// ---------------- sky band ----------------
/** periodic hill profile (integer harmonics of 1600) sampled every 8 units → a closed path down to y 400 */
function hillPath(base, waves) {
  const y = x => base + waves.reduce((s, [a, n, ph]) => s + a * Math.sin(2 * Math.PI * n * x / 1600 + ph), 0);
  let d = `M0 400L0 ${f(y(0))}`;
  for (let x = 8; x <= 1600; x += 8) d += `L${x} ${f(y(x))}`;
  return { d: d + 'L1600 400Z', ridge: d.replace(/^M0 400L/, 'M'), y };
}
function stars() {
  let o = '';
  for (let i = 0; i < 170; i++) {
    const x = hsh(i, 11) * 1600, y = 6 + Math.pow(hsh(11, i), 1.25) * 280, big = hsh(i, 12) > 0.9;
    const r = big ? 1.8 + hsh(i, 13) * 0.9 : 0.7 + hsh(i, 13) * 1.0, a = (0.45 + hsh(i, 14) * 0.5) * (1 - Math.max(0, (y - 200) / 160));
    const col = hsh(i, 15) < 0.7 ? '#FFFFFF' : '#FFF4D6';
    o += wrap(x, 4, xx => C(xx, y, r, col, op(a.toFixed(2))));
  }
  // a handful of soft four-point sparkles
  for (let i = 0; i < 12; i++) {
    const x = hsh(i, 21) * 1600, y = 20 + hsh(21, i) * 200, s = 5 + hsh(i, 22) * 4;
    o += wrap(x, 12, xx => C(xx, y, s * 1.3, '#FFF4D6', op(0.12)) +
      P(`M${f(xx)} ${f(y - s)}Q${f(xx + s * 0.16)} ${f(y - s * 0.16)} ${f(xx + s)} ${f(y)}Q${f(xx + s * 0.16)} ${f(y + s * 0.16)} ${f(xx)} ${f(y + s)}Q${f(xx - s * 0.16)} ${f(y + s * 0.16)} ${f(xx - s)} ${f(y)}Q${f(xx - s * 0.16)} ${f(y - s * 0.16)} ${f(xx)} ${f(y - s)}Z`, '#FFF8E6', op(0.85)));
  }
  return o;
}
function milkyBand() {   // a soft diagonal haze of tiny dots + two wide faint glows (periodic)
  let o = '';
  for (let i = 0; i < 8; i++) { const x = i * 200 + 60, y = 70 + Math.sin(i * 0.785) * 40; o += wrap(x, 190, xx => E(xx, y + (i % 2) * 26, 170, 30, '#9C95D8', op(0.03) + rot(-8, xx, y))); }
  for (let i = 0; i < 120; i++) { const x = hsh(i, 31) * 1600, y = 70 + Math.sin((x - 60) / 1600 * 6.283) * 40 + (hsh(31, i) - 0.5) * 60; o += wrap(x, 3, xx => C(xx, y, 0.6, '#E6E2FF', op(0.5))); }
  return o;
}
function springTree(x, y, s, H) {
  let o = S(`M${f(x)} ${f(y + 4)}L${f(x)} ${f(y - 20 * s)}`, H.trunk, 5 * s);
  const puffs = [[0, -34, 17], [-13, -26, 12], [13, -25, 13], [-6, -44, 11], [8, -42, 11]];
  o += puffs.map(([dx, dy, r]) => C(x + dx * s, y + dy * s, r * s + 2.4, H.treeOl)).join('');
  o += puffs.map(([dx, dy, r]) => C(x + dx * s, y + dy * s, r * s, H.tree)).join('');
  o += C(x + 6 * s, y - 24 * s, 10 * s, H.treeSh, op(0.9)) + C(x - 6 * s, y - 42 * s, 5 * s, '#FFFFFF', op(0.45));
  for (let i = 0; i < 4; i++) o += C(x + (hsh(i, x | 0) - 0.5) * 26 * s, y - (26 + hsh(x | 0, i) * 18) * s, 1.8 * s, '#FFFFFF', op(0.8));
  return o;
}
function amberTree(x, y, s, H) {
  let o = S(`M${f(x)} ${f(y + 4)}L${f(x)} ${f(y - 18 * s)}`, H.trunk, 5 * s);
  o += E(x, y - 34 * s, 17 * s + 2.6, 20 * s + 2.6, H.treeOl) + E(x, y - 34 * s, 17 * s, 20 * s, H.tree);
  o += P(`M${f(x + 2 * s)} ${f(y - 52 * s)}A${f(17 * s)} ${f(20 * s)} 0 0 1 ${f(x + 2 * s)} ${f(y - 15 * s)}A${f(12 * s)} ${f(18 * s)} 0 0 0 ${f(x + 2 * s)} ${f(y - 52 * s)}Z`, H.treeSh, op(0.9));
  o += E(x - 7 * s, y - 42 * s, 4 * s, 6 * s, '#F2CC9C', op(0.7));
  return o;
}
function horizon(m) {
  const H = HILLS[m];
  let o = '';
  const far = hillPath(304, [[10, 3, 0.4], [7, 7, 1.3], [4, 13, 2.2]]);
  const near = hillPath(342, [[11, 4, 2.0], [6, 9, 0.2], [3, 17, 1.1]]);
  o += P(far.d, H.far) + S(far.ridge, H.farOl, 3, op(0.8));
  // a few tiny far base silhouettes on the far ridge (little domes with a warm window dot) — story, low contrast
  for (const x of [230, 1010, 1420]) { const y = far.y(x) + 3; o += wrap(x, 20, xx => P(`M${f(xx - 13)} ${f(y)}A13 11 0 0 1 ${f(xx + 13)} ${f(y)}Z`, H.farOl) + C(xx + 3, y - 4, 1.8, '#FFE7A8', op(0.85))); }
  // trees between far and near (spring / autumn), drawn before the near hill so their trunks sink into it
  if (H.tree) {
    for (let i = 0; i < 15; i++) {
      const x = 40 + i * 106 + (hsh(i, 41) - 0.5) * 40, s = 0.85 + hsh(41, i) * 0.45, y = near.y(x) + 8;
      o += wrap(x, 40, xx => (m === 'spring' ? springTree : amberTree)(xx, y, s, H));
    }
  }
  o += P(near.d, H.near) + S(near.ridge, H.nearOl, 3.4);
  // soft shade on the hills' lower part + highlight dabs on the crests
  o += R(0, 360, 1600, 22, H.nearSh, op(0.55));
  for (let i = 0; i < 9; i++) { const x = 90 + i * 180, y = near.y(x) + 7; o += wrap(x, 30, xx => E(xx, y, 26, 3, '#FFFFFF', op(m === 'winter' ? 0.8 : 0.28))); }
  if (m === 'summer') {   // dune ripples
    for (let i = 0; i < 14; i++) { const x = 30 + i * 115, y = near.y(x) + 14 + (i % 3) * 5; o += wrap(x, 40, xx => S(`M${f(xx - 30)} ${f(y)}Q${f(xx)} ${f(y - 5)} ${f(xx + 30)} ${f(y)}`, H.nearOl, 2, op(0.45))); }
  }
  if (m === 'winter') {   // snowy hills: soft blue shadow scallops + a few frosty rocks
    for (let i = 0; i < 10; i++) { const x = 70 + i * 160, y = near.y(x) + 16; o += wrap(x, 40, xx => E(xx, y, 34, 5, H.nearSh, op(0.7))); }
    for (let i = 0; i < 6; i++) { const x = 140 + i * 260, y = near.y(x) + 12; o += wrap(x, 20, xx => E(xx, y, 12, 6, '#A9B5CC', OL('#8796B4', 2)) + E(xx - 1, y - 4, 10, 3, '#FFFFFF')); }
  }
  // the ground strip (= the table's base colour; no seam) with a soft lip and little craters
  const g = GROUND[m];
  o += P('M0 400L0 380' + Array.from({ length: 41 }, (_, i) => `L${i * 40} ${f(378 + 3 * Math.sin(i * 1.57))}`).join('') + 'L1600 380L1600 400Z', g);
  o += S('M0 380' + Array.from({ length: 41 }, (_, i) => `L${i * 40} ${f(378 + 3 * Math.sin(i * 1.57))}`).join(''), '#FFFFFF', 2, op(0.5));
  for (let i = 0; i < 7; i++) { const x = 110 + i * 230, y = 391; o += wrap(x, 20, xx => E(xx, y, 15, 3.6, BOWL[m]) + P(`M${f(xx - 15)} ${f(y)}A15 3.6 0 0 0 ${f(xx + 15)} ${f(y)}`, 'none', OL('#FFFFFF', 1.4) + op(0.6))); }
  return o;
}
function wall(m) {
  const defs = lg('sky', [[0, SKY_TOP], [0.55, SKY_MID], [0.82, SKY[m][1]], [1, SKY[m][1]]], V) +
    rg('hz', [[0, '#FFFFFF', 0.16], [1, '#FFFFFF', 0]], ' cx="0.5" cy="1" r="0.9"');
  let o = R(0, 0, 1600, 400, 'url(#sky)');
  o += R(0, 220, 1600, 120, 'url(#hz)');
  o += milkyBand() + stars() + horizon(m);
  return svg(1600, 400, o, defs, `sky ${SKY[m][0]} ${SKY[m][1]}`);
}

// ---------------- rocket base (the old bakery) ----------------
function bakery() {
  const N = NEUTRAL;
  let o = '';
  o += E(132, 230, 122, 11, '#38365A', op(0.14));
  // landing pad (a flat round pad with little cream lamps)
  o += E(130, 228, 118, 12, '#CFCBDD', OL('#8E8AAE', 3)) + E(130, 226, 104, 8, '#DEDBE8');
  for (let i = 0; i < 9; i++) { const a = Math.PI * (0.06 + i * 0.11), x = 130 + Math.cos(a) * 110, y = 228 + Math.sin(a) * 10; o += C(x, y, 2.6, N.cream, OL('#B5AC8C', 1)); }
  // radar dish on a little mast (left)
  o += S('M44 186L44 96', N.silverOl, 7) + S('M44 186L44 96', N.silver, 4);
  o += P('M18 70Q20 104 56 106Q62 74 18 70Z', N.silverLt, OL(N.silverOl, 3.4)) + P('M24 76Q28 98 52 100', 'none', OL(N.silverSh, 3));
  o += S('M36 88L42 64', N.silverOl, 2.6) + C(42, 62, 4, N.cream, OL(N.whiteOl, 2));
  // the hangar: a big round silver dome with panel lines
  o += P('M22 232L22 178A104 96 0 0 1 230 178L230 232Z', N.silver, OL(N.silverOl, 4));
  o += P('M170 108A104 96 0 0 1 230 178L230 232L196 232L196 180Q196 136 170 108Z', N.silverSh, op(0.75));
  o += S('M30 150A100 72 0 0 1 222 150', N.silverSh, 3, op(0.8)) + S('M54 108Q126 86 198 108', N.silverSh, 3, op(0.6));
  o += S('M126 84L126 150M76 98L70 150M176 98L182 150', N.silverSh, 2.6, op(0.6));
  o += P('M50 140A92 82 0 0 1 104 92', 'none', OL('#FFFFFF', 7) + op(0.55));
  // a row of round warm windows round the dome
  for (const x of [56, 92, 160, 196]) o += C(x, 164, 9, '#5F5C82', OL(N.silverOl, 2.6)) + C(x, 164, 6, '#FFE7A8') + C(x - 2, 162, 2.2, '#FFFFFF', op(0.85));
  // antenna on top (a tiny ball)
  o += S('M126 84L126 62', N.silverOl, 3.4) + C(126, 58, 5.5, N.cream, OL(N.whiteOl, 2.2));
  // the hatch (bottom centre, facing the viewer): rounded door with a slit window and a step
  o += P('M104 232L104 186A26 22 0 0 1 156 186L156 232Z', '#BDBAD2', OL(N.silverOl, 4));
  o += P('M130 166L130 232', 'none', OL('#8E8AAE', 2.4)) + R(114, 186, 32, 9, '#5F5C82', ` rx="4.5"${OL(N.silverOl, 2)}`) + R(117, 188, 26, 3, '#FFE7A8', ' rx="1.5"');
  o += R(96, 228, 68, 8, '#CFCBDD', ` rx="3"${OL('#8E8AAE', 2.4)}`);
  // the parked rocket (right): white body, lilac fins + nose, warm porthole
  const rx = 214;
  o += P(`M${rx - 34} 224L${rx - 20} 178L${rx - 20} 204Z`, N.lilac, OL(N.whiteOl, 3.4)) + P(`M${rx + 34} 224L${rx + 20} 178L${rx + 20} 204Z`, N.lilac, OL(N.whiteOl, 3.4));
  o += P(`M${rx - 22} 214L${rx - 22} 92Q${rx - 22} 46 ${rx} 22Q${rx + 22} 46 ${rx + 22} 92L${rx + 22} 214Z`, N.white, OL(N.whiteOl, 4));
  o += P(`M${rx + 8} 34Q${rx + 22} 52 ${rx + 22} 92L${rx + 22} 214L${rx + 8} 214Z`, N.whiteSh, op(0.8));
  o += P(`M${rx - 13} 46Q${rx} 28 ${rx} 22Q${rx} 28 ${rx + 13} 46Z`, N.lilac) + S(`M${rx - 14} 46Q${rx} 40 ${rx + 14} 46`, N.whiteOl, 2.6);
  o += C(rx, 104, 15, N.lilacSh, OL(N.whiteOl, 3)) + C(rx, 104, 12, 'url(#pw)') + P(`M${rx - 8} 98A10 10 0 0 1 ${rx - 1} 93`, 'none', OL('#FFFFFF', 2.6) + op(0.85));
  o += R(rx - 22, 150, 44, 8, N.lilac, op(0.9)) + R(rx - 4, 160, 8, 54, N.lilacSh, op(0.35));
  o += P(`M${rx - 16} 214L${rx + 16} 214L${rx + 12} 224L${rx - 12} 224Z`, '#8E88AE', OL(N.whiteOl, 3));
  o += P(`M${rx - 16} 60Q${rx - 18} 120 ${rx - 16} 200`, 'none', OL('#FFFFFF', 4) + op(0.7));
  const defs = rg('pw', [[0, '#FFF2CF'], [0.55, N.warm], [1, '#E8A860']]);
  return svg(260, 240, o, defs);
}

// ---------------- ground decorations ----------------
function crater() {
  let o = E(70, 40, 66, 26, '#5A5068', op(0.08));
  o += E(70, 38, 60, 23, '#FFFFFF', op(0.42));                  // the raised rim catching the light
  o += E(70, 39, 50, 18, '#6E6584', op(0.26));                  // the bowl (darker than every ground base)
  o += E(76, 43, 40, 13, '#FFFFFF', op(0.18));                  // the lit lower-right inner wall
  o += P('M22 38A48 17 0 0 1 116 33', 'none', OL('#5A5068', 3) + op(0.22));   // the shadowed upper inner rim
  o += P('M24 46A50 18 0 0 0 116 46', 'none', OL('#FFFFFF', 3) + op(0.6));    // the bright lower rim
  o += C(52, 40, 4, '#5A5068', op(0.14)) + C(92, 43, 2.6, '#5A5068', op(0.12));
  o += E(18, 52, 6, 3, '#5A5068', op(0.18)) + E(124, 54, 5, 2.4, '#5A5068', op(0.16)) + E(16, 51, 4, 1.4, '#FFFFFF', op(0.5));
  return svg(140, 70, o);
}
function pebble(x, y, rx, ry, a) {
  return E(x + 2, y + ry * 0.7, rx * 1.05, ry * 0.5, '#5A5068', op(0.16)) +
    E(x, y, rx, ry, '#C9C2B6', OL('#8E8799', 2.4) + rot(a, x, y)) + E(x + rx * 0.15, y + ry * 0.3, rx * 0.8, ry * 0.55, '#ADA597', op(0.6) + rot(a, x, y)) +
    E(x - rx * 0.3, y - ry * 0.35, rx * 0.35, ry * 0.22, '#FFFFFF', op(0.7) + rot(a, x, y));
}
function rock() {
  let o = pebble(36, 36, 22, 15, -8) + pebble(64, 42, 13, 9, 12) + pebble(20, 48, 8, 5.4, 0) + pebble(78, 52, 5, 3.4, 0);
  o += C(48, 30, 1.8, '#8E8799', op(0.5)) + C(30, 40, 1.4, '#8E8799', op(0.5));
  return svg(90, 60, o);
}
function flag() {
  let o = E(30, 104, 18, 5, '#5A5068', op(0.16)) + E(30, 102, 12, 4.4, '#CFCBDD', OL('#8E8AAE', 2));
  o += S('M30 102L30 12', '#6E6B8E', 6) + S('M30 102L30 12', '#D4D2E0', 3) + C(30, 10, 4.4, '#FFF4D6', OL('#8A86A6', 2));
  o += P('M32 16Q48 12 64 18Q60 30 64 44Q48 38 32 44Z', '#F3EEDF', OL('#8E88A8', 3));
  o += P('M32 36Q48 31 62 38L64 44Q48 38 32 44Z', '#E1DBEC', op(0.9));
  o += P('M52 22A9 9 0 1 0 52 38A7 7 0 1 1 52 22Z', '#A9A3C4');   // a little crescent moon
  o += P('M42 24L43.4 27.2L46.8 27.6L44.2 29.8L45 33.2L42 31.4L39 33.2L39.8 29.8L37.2 27.6L40.6 27.2Z', '#A9A3C4');
  return svg(70, 110, o);
}
function plant(m) {
  const N = NEUTRAL;
  let o = E(60, 134, 40, 5, '#5A5068', op(0.16));
  // the plant (drawn first; the glass bubble goes over it)
  if (m === 'spring') {   // a blossom sprig
    o += S('M60 94Q56 70 48 50M58 76Q70 62 78 44M54 62Q44 56 38 46', '#8C7396', 3.4);
    for (const [x, y, s] of [[48, 48, 1], [78, 42, 1.1], [38, 44, 0.8], [62, 34, 0.9], [70, 60, 0.75]]) {
      for (let j = 0; j < 5; j++) { const a = j / 5 * 6.283 - 1.57; o += C(x + Math.cos(a) * 5 * s, y + Math.sin(a) * 5 * s, 4.4 * s, '#F2D7DE', OL('#C9A0B2', 1.4)); }
      o += C(x, y, 2.4 * s, '#F4E2C0');
    }
  } else if (m === 'summer') {   // a sun-flower dish: a round flower turned up like a little solar dish
    o += S('M60 94Q58 74 60 54', '#8FA08A', 4.4) + P('M60 80Q44 72 38 80Q48 88 60 84Z', '#A9B89C', OL('#7E8E76', 2)) + P('M60 70Q76 62 82 70Q72 78 60 74Z', '#A9B89C', OL('#7E8E76', 2));
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, x = 60 + Math.cos(a) * 15, y = 42 + Math.sin(a) * 11; o += E(x, y, 7.4, 4, '#E9CF92', OL('#B99A5E', 1.6) + rot(a * 180 / Math.PI, x, y)); }
    o += E(60, 42, 11, 8, '#9C8A78', OL('#76665A', 2)) + E(57, 40, 4, 2.4, '#C4B4A0', op(0.9));
  } else if (m === 'autumn') {   // an amber leaf sprig
    o += S('M60 94Q60 66 58 36', '#7E5A44', 3.4);
    for (let j = 0; j < 4; j++) {
      const y = 44 + j * 12;
      o += E(48, y, 10, 5, j % 2 ? '#D9A06A' : '#C98E5E', OL('#9E6A40', 1.6) + rot(-30, 48, y)) + E(70, y - 4, 10, 5, j % 2 ? '#C98E5E' : '#D9A06A', OL('#9E6A40', 1.6) + rot(30, 70, y - 4));
    }
    o += E(58, 32, 6, 9, '#D9A06A', OL('#9E6A40', 1.6));
  } else {   // a frosty pine
    o += S('M60 96L60 28', '#7E6A60', 4);
    for (let j = 0; j < 5; j++) { const y = 36 + j * 11, w = 10 + j * 5; o += P(`M60 ${y - 8}L${60 - w} ${y + 8}L${60 + w} ${y + 8}Z`, j % 2 ? '#8FAFA6' : '#7E9F98', OL('#5E7E78', 1.8)); o += S(`M${60 - w + 3} ${y + 7}L${60 + w - 3} ${y + 7}`, '#FFFFFF', 2.4, op(0.9)); }
    o += C(50, 60, 1.8, '#FFFFFF') + C(68, 72, 1.8, '#FFFFFF') + C(58, 46, 1.6, '#FFFFFF') + P('M60 18L62.4 24L60 22.6L57.6 24Z', '#FFF4D6', OL('#B5AC8C', 1.2));
  }
  // the glass bubble (greenhouse) over the plant
  o += P('M26 96Q26 22 60 20Q94 22 94 96Z', '#D8ECF7', op(0.35));
  o += P('M26 96Q26 22 60 20Q94 22 94 96', 'none', OL(N.glassOl, 2.6) + op(0.8));
  o += S('M36 80Q34 40 54 28', '#FFFFFF', 4, op(0.75)) + S('M84 60Q86 72 84 82', '#FFFFFF', 2.6, op(0.5));
  // the pot: silver with a lilac band and two little feet
  o += R(34, 128, 10, 8, N.silverSh, ` rx="2"${OL(N.silverOl, 2)}`) + R(76, 128, 10, 8, N.silverSh, ` rx="2"${OL(N.silverOl, 2)}`);
  o += P('M24 96L96 96L88 130L32 130Z', N.silver, OL(N.silverOl, 3.4)) + R(20, 90, 80, 12, N.silverLt, ` rx="5"${OL(N.silverOl, 3)}`);
  o += R(29, 110, 62, 7, N.lilac, op(0.9)) + S('M36 104L39 124', '#FFFFFF', 3.4, op(0.6)) + C(60, 120, 2.6, N.cream, OL('#B5AC8C', 1));
  return svg(120, 140, o);
}

// ---------------- particles ----------------
function crumb() {   // a tiny moon-rock crumb (name kept: weather's "crumbs" burst)
  return svg(32, 32, P('M8 17L12 9L20 7.5L26 13L24.5 21L17 25.5L10 23Z', '#C9C2B6', OL('#8E8799', 1.8)) +
    P('M12 9L20 7.5L23 11L14 13Z', '#E4DFD6', op(0.9)) + C(17, 17, 1.8, '#8E8799', op(0.55)) + C(12.5, 19, 1.2, '#8E8799', op(0.5)) + C(21, 15, 1, '#FFFFFF', op(0.9)));
}
function heart() {
  return svg(32, 32, C(16, 16, 15, 'url(#h)') + P('M16 26.5Q6.5 20 5.5 13.6Q5 8.4 9.8 7.6Q13.8 7.2 16 11Q18.2 7.2 22.2 7.6Q27 8.4 26.5 13.6Q25.5 20 16 26.5Z', '#F7B8CC', OL('#D58AA4', 1.8)) +
    P('M16 26.5Q25.5 20 26.5 13.6Q25 19 16 24Z', '#EC9FB8', op(0.8)) + E(11, 12, 2.6, 1.8, '#FFFFFF', ` transform="rotate(-35 11 12)"` + op(0.9)),
  rg('h', [[0, '#FFE6EE', 0.7], [0.6, '#FFE6EE', 0.25], [1, '#FFE6EE', 0]]));
}
function stardust() {   // a soft cream twinkle
  return svg(32, 32, C(16, 16, 15, 'url(#s)') +
    P('M16 4Q17.2 14.8 28 16Q17.2 17.2 16 28Q14.8 17.2 4 16Q14.8 14.8 16 4Z', '#FFF4D6') +
    P('M16 9.5Q16.7 15.3 22.5 16Q16.7 16.7 16 22.5Q15.3 16.7 9.5 16Q15.3 15.3 16 9.5Z', '#FFFFFF') +
    C(25, 7, 1.4, '#FFF4D6', op(0.9)) + C(7, 24, 1.1, '#FFF4D6', op(0.8)),
  rg('s', [[0, '#FFF4D6', 0.75], [0.45, '#FFF4D6', 0.3], [1, '#FFF4D6', 0]]));
}

module.exports = { SEASONS, SKY, GROUND, BOWL, HILLS, NEUTRAL };
if (require.main === module) {
  const env = path.join(A, 'env'), par = path.join(A, 'particles');
  fs.mkdirSync(env, { recursive: true }); fs.mkdirSync(par, { recursive: true });
  const files = {};
  for (const m of SEASONS) { files['wall_' + m] = wall(m); files['plant_' + m] = plant(m); }
  files.bakery = bakery(); files.crater = crater(); files.rock = rock(); files.flag = flag();
  for (const fn of fs.readdirSync(env)) if (!files[fn.replace(/\.svg$/, '')]) fs.unlinkSync(path.join(env, fn));
  let kb = 0;
  for (const [k, v] of Object.entries(files)) { fs.writeFileSync(path.join(env, k + '.svg'), v); kb += v.length; }
  fs.writeFileSync(path.join(par, 'crumb.svg'), crumb()); fs.writeFileSync(path.join(par, 'heart.svg'), heart()); fs.writeFileSync(path.join(par, 'stardust.svg'), stardust());
  console.log('wrote env (' + Object.keys(files).length + ' files, ' + Math.round(kb / 1024) + ' KB) and particles: crumb, heart, stardust');
}
