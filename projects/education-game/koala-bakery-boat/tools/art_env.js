// Bubu's Teacup Boat: environment + particle art generator (100 % original, hand-laid flat SVG; DESIGN §0.2, §0.5, §3, §4.4).
// Writes game/assets/default/env/{wall_<m>, plant_<m>, bakery, crater, rock, flag}.svg (m ∈ sunny|breezy|rain|rainbow) and the
// particles particles/{droplet, ripple, bubble}.svg (every other particle is kept as it is). Any other (old) env file is
// deleted (wall_/plant_ spring|summer|autumn|winter …).
// Usage: node tools/art_env.js      Preview scenes + RECIPE: node tools/env_scenes.js
//
// Look (general references studied for mood only — flat top-down kitchen counters, picture-book bakery windows on a rainy
// day; every shape here is our own): a warm cream-tiled bakery back wall with two wooden shelves (jars, a rolling pin, a loaf,
// a teapot, hanging utensils), sage-cream gingham curtains and ONE big four-pane window in the middle; the weather plays in
// the window. The live parts (drifting / racing clouds, rain streaks + drops running down the glass, sparkles, the blowing
// curtain flaps, the lamp's warm flicker) are drawn by KB.TableArt.drawWall, so the SVG stays calm and static.
//
// wall_<m>  0 0 1600 400. Window opening x 520..1080, y 54..296 (mullions x 794..806, y 168..178), frame 494..1106 × 30..320,
//           sill y 296, curtains 436..520 / 1080..1164, wall lamp (1180, 96). The strips x 0..400 and 1200..1600 are periodic
//           (period 400: tiles 50, shelf boards run edge to edge, every object stays ≥ 20 from a strip edge) — the renderer
//           repeats them sideways (RECIPE.STRIP_L / STRIP_R). Bottom y 372..400 = the counter's back ledge (wood).
//           Sky colours in a comment <!-- sky #top #bottom -->.
// bakery    0 0 260 240 = the milk-jug dock: a big cream jug tipped on a sage-cream check tea towel, pouring a milk stream
//           into the canal start (the road root = the door anchor (130, 236)); a tiny wooden jetty and a cork bollard.
//           Jug mouth (186, 172) = "oven", stream landing (160, 226) = "chimney".
// crater 0 0 140 70 anchor (70, 64): a flour patch with a little sieve · rock 0 0 90 60 anchor (45, 56): a few sugar cubes ·
// flag 0 0 70 110 anchor (35, 104): a little stack of saucers with a teaspoon.
// plant_<m> 0 0 120 140 anchor (60, 136): a cream ceramic pot with a herb — sunny basil, breezy mint (leaning), rain rosemary
//           with raindrops, rainbow a little pot of pastel pansies.
// Colour rule: nothing in a saturated answer hue (red #E84A4A, blue #3C8DE8, yellow #FFD23F, green #4CC26B, orange #FF9A2E,
// purple #8E44AD, pink #FF8FC0). Greens are muted sage, pastels ≤ 0.5 saturation, the wood is honey / caramel.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const MOODS = ['sunny', 'breezy', 'rain', 'rainbow'];
const f = n => (Math.round(n * 10) / 10).toString();

// ---------------- helpers ----------------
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
const G = (tr, body) => `<g transform="${tr}">${body}</g>`;
function svg(w, h, body, defs = '', comment = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${comment ? `<!-- ${comment} -->` : ''}${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
}
const hsh = (a, b) => { let h = Math.imul(a * 374761393 + b * 668265263, 1274126177); h ^= h >>> 13; h = Math.imul(h, 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ---------------- palette (DESIGN §0.2) ----------------
const SKY = { sunny: ['#8FD0F0', '#DDF2FB'], breezy: ['#A9D7EE', '#E6F4F8'], rain: ['#8C9DB4', '#C7D1DE'], rainbow: ['#F4C9A8', '#CFE3F2'] };
const K = {
  tile: '#F6EEDF', tileLt: '#F9F3E8', grout: '#E8DCC6',
  wood: '#C9A06E', woodLt: '#DDB886', woodSh: '#AE8556', woodOl: '#8E6A42', honey: '#E9C99A',
  frame: '#FFFDF7', frameSh: '#EDE6D8', frameOl: '#CDBFA8',
  curtain: '#F4F2E4', check: '#DDE4C9', checkDk: '#C9D3AE', curtainOl: '#A9B28E',
  cream: '#FBF6EC', creamSh: '#EDE3D2', creamOl: '#A8987F', sage: '#B5C79A', sageDk: '#8FA676',
  jar: '#EAF0EE', jarOl: '#A9B4AE', lid: '#D9C29A', lamp: '#FFE3A8',
};
const OUT = {   // the view outside, per mood: far hill, near hill, roof colours, wall, tree, tree shade, trunk, lit windows
  sunny: { far: '#B9D8B4', near: '#A3C996', roofs: ['#D9B8A0', '#C9B9A6', '#B9C4A4', '#D8C2A8'], wall: '#FBF3E6', tree: '#93B985', treeSh: '#7FA673', trunk: '#9C7A5A', lit: 0 },
  breezy: { far: '#BCD8BC', near: '#A9CC9C', roofs: ['#D6BCA6', '#C9BCAA', '#B9C6A8', '#DAC6AE'], wall: '#FBF4E8', tree: '#9CC08C', treeSh: '#86AC79', trunk: '#9C7A5A', lit: 0 },
  rain: { far: '#9CAAB6', near: '#8FA39A', roofs: ['#A99C98', '#9EA0A6', '#98A496', '#AFA49A'], wall: '#D9DCDF', tree: '#7F9A86', treeSh: '#6E887A', trunk: '#7A6A60', lit: 1 },
  rainbow: { far: '#D9C9BF', near: '#B7C6AE', roofs: ['#D4B4A6', '#C2B4B4', '#B4C0AA', '#D6BEAE'], wall: '#F6E6DC', tree: '#9DB792', treeSh: '#88A27F', trunk: '#94765E', lit: 1 },
};
const O = { x0: 520, x1: 1080, y0: 54, y1: 296 };   // the glass opening

// ---------------- back wall ----------------
function tileDefs() {
  // 50 × 50 cream tiles with soft grout; patternUnits userSpaceOnUse from x 0 → periodic at 400
  return `<pattern id="tl" x="0" y="0" width="50" height="50" patternUnits="userSpaceOnUse">` +
    R(0, 0, 50, 50, K.grout) + R(1.5, 1.5, 47, 47, K.tile, ' rx="4"') + P('M5 8Q6 4 12 4L30 4', 'none', OL('#FFFFFF', 2) + op(0.7)) +
    `</pattern>` +
    `<pattern id="gh" x="0" y="0" width="16" height="16" patternUnits="userSpaceOnUse">` +
    R(0, 0, 16, 16, K.curtain) + R(0, 0, 8, 16, K.check, op(0.75)) + R(0, 0, 16, 8, K.check, op(0.75)) + R(0, 0, 8, 8, K.checkDk, op(0.55)) + `</pattern>`;
}
function jar(x, y, w, h, fill, extra) {   // a glass jar standing on the shelf at y (bottom), centre x
  let o = E(x, y, w * 0.55, 3, K.woodOl, op(0.18));
  o += P(`M${f(x - w / 2)} ${f(y - h + 12)}Q${f(x - w / 2)} ${f(y - h + 6)} ${f(x - w / 2 + 6)} ${f(y - h + 6)}L${f(x + w / 2 - 6)} ${f(y - h + 6)}Q${f(x + w / 2)} ${f(y - h + 6)} ${f(x + w / 2)} ${f(y - h + 12)}L${f(x + w / 2)} ${f(y - 4)}Q${f(x + w / 2)} ${f(y)} ${f(x + w / 2 - 4)} ${f(y)}L${f(x - w / 2 + 4)} ${f(y)}Q${f(x - w / 2)} ${f(y)} ${f(x - w / 2)} ${f(y - 4)}Z`, K.jar, OL(K.jarOl, 3));
  o += R(x - w / 2 + 4, y - h * 0.62, w - 8, h * 0.62 - 4, fill, ' rx="4"');   // contents
  if (extra) o += extra;
  o += R(x - w / 2 - 2, y - h, w + 4, 10, K.lid, ` rx="3"${OL('#A88F68', 2.6)}`);
  o += S(`M${f(x - w / 2 + 6)} ${f(y - h + 16)}L${f(x - w / 2 + 6)} ${f(y - 10)}`, '#FFFFFF', 3.4, op(0.75));
  o += R(x - w * 0.28, y - h * 0.42, w * 0.56, h * 0.22, '#FFF8EA', ` rx="3"${OL('#CDBB9C', 1.6)}`);   // a blank cream label
  return o;
}
function shelfL() {   // the left strip (x 0..400), periodic
  let o = '';
  // the shelf board + brackets
  o += R(0, 140, 400, 12, K.wood) + R(0, 140, 400, 4, K.woodLt) + R(0, 152, 400, 4, K.woodSh, op(0.6)) + S('M0 140L400 140M0 152L400 152', K.woodOl, 2, op(0.7));
  for (const x of [100, 300]) o += P(`M${x - 6} 156L${x + 6} 156L${x + 6} 166Q${x + 6} 184 ${x - 6} 190Z`, K.woodSh, OL(K.woodOl, 2.4));
  o += R(0, 156, 400, 8, '#B48A5A', op(0.12));   // soft shadow on the tiles under the board
  // on the shelf: a flour jar, a cookie jar, a rolling pin, a loaf
  o += jar(56, 140, 46, 70, '#FBF4E6');
  o += jar(124, 140, 50, 60, '#E8CFA0', C(112, 118, 7, '#D9B47A', OL('#B48F5A', 1.4)) + C(130, 112, 7, '#DDB87E', OL('#B48F5A', 1.4)) + C(138, 126, 6, '#D9B47A', OL('#B48F5A', 1.4)));
  o += E(232, 136, 52, 5, K.woodOl, op(0.15));
  o += R(186, 124, 92, 16, '#E7C896', ` rx="8"${OL('#A87F50', 3)}`) + R(170, 128, 18, 8, '#D8B27C', ` rx="4"${OL('#A87F50', 2.4)}`) + R(276, 128, 18, 8, '#D8B27C', ` rx="4"${OL('#A87F50', 2.4)}`);
  o += S('M194 129L270 129', '#FFF4DC', 2.6, op(0.8));
  o += P('M310 140Q306 106 342 102Q380 100 382 140Z', '#E3B67A', OL('#A87B48', 3));   // the loaf
  o += S('M326 116Q332 110 338 116M344 112Q350 106 356 112M362 116Q368 110 372 118', '#C99558', 2.6) + P('M318 128Q322 110 340 108', 'none', OL('#F6DDB0', 3) + op(0.7));
  // the utensil rail with a whisk, a wooden spoon and a ladle
  o += S('M30 226L370 226', K.woodOl, 5) + S('M30 226L370 226', K.woodLt, 2.4);
  o += S('M100 228L100 242', '#B9AE9C', 2.4) + P('M100 242Q84 262 92 286Q100 296 108 286Q116 262 100 242Z', 'none', OL('#B9AE9C', 2.4)) + S('M100 244Q92 266 100 292M100 244Q108 266 100 292', '#B9AE9C', 1.8) + R(96, 236, 8, 14, '#D8B27C', ` rx="3"${OL('#A87F50', 1.8)}`);
  o += S('M180 228L180 274', '#A87F50', 6) + S('M180 228L180 274', '#DDB886', 3) + E(180, 286, 9, 14, '#DDB886', OL('#A87F50', 2.6));
  o += S('M300 228L300 270', '#B9AE9C', 4) + P('M286 270Q286 290 300 290Q314 290 314 270Z', '#E4DED2', OL('#A89E8E', 2.6));
  return o;
}
function shelfR() {   // the right strip (x 1200..1600), periodic
  let o = '';
  o += R(1200, 140, 400, 12, K.wood) + R(1200, 140, 400, 4, K.woodLt) + R(1200, 152, 400, 4, K.woodSh, op(0.6)) + S('M1200 140L1600 140M1200 152L1600 152', K.woodOl, 2, op(0.7));
  for (const x of [1300, 1500]) o += P(`M${x - 6} 156L${x + 6} 156L${x + 6} 166Q${x + 6} 184 ${x - 6} 190Z`, K.woodSh, OL(K.woodOl, 2.4));
  o += R(1200, 156, 400, 8, '#B48A5A', op(0.12));
  // a sugar jar, a stack of bowls, a sage teapot, a little honey pot
  o += jar(1250, 140, 44, 64, '#FFFDF8', R(1236, 108, 10, 10, '#F4EEE2', OL('#D8CCB8', 1.2)) + R(1250, 112, 10, 10, '#F4EEE2', OL('#D8CCB8', 1.2)));
  o += E(1340, 138, 40, 4, K.woodOl, op(0.15));
  for (let i = 0; i < 3; i++) { const y = 138 - i * 12, w = 38 - i * 3; o += P(`M${1340 - w} ${y - 12}Q${1340 - w + 4} ${y} ${1340} ${y}Q${1340 + w - 4} ${y} ${1340 + w} ${y - 12}Z`, i % 2 ? K.cream : '#F1E8D8', OL(K.creamOl, 2.6)); }
  o += S('M1306 116L1374 116', K.sage, 3);
  // teapot
  o += E(1450, 138, 40, 4, K.woodOl, op(0.15));
  o += P('M1490 104Q1514 98 1518 80', 'none', OL(K.creamOl, 10)) + P('M1490 104Q1514 98 1518 80', 'none', OL(K.cream, 5));
  o += P('M1410 112Q1396 112 1398 124Q1402 132 1414 128', 'none', OL(K.creamOl, 8)) + P('M1410 112Q1396 112 1398 124Q1402 132 1414 128', 'none', OL(K.cream, 3.4));
  o += P('M1412 138Q1402 100 1450 96Q1498 100 1488 138Z', K.cream, OL(K.creamOl, 3));
  o += S('M1412 118Q1450 126 1490 118', K.sage, 4) + C(1434, 121, 2.6, K.sageDk) + C(1450, 123, 2.6, K.sageDk) + C(1466, 121, 2.6, K.sageDk);
  o += E(1450, 96, 22, 6, K.creamSh, OL(K.creamOl, 2.6)) + C(1450, 88, 5, K.cream, OL(K.creamOl, 2.4));
  o += P('M1420 130Q1418 110 1434 104', 'none', OL('#FFFFFF', 3) + op(0.75));
  o += jar(1550, 140, 38, 46, '#E9C487');
  // the rail: a little sieve, measuring spoons, a heart cookie cutter
  o += S('M1230 226L1570 226', K.woodOl, 5) + S('M1230 226L1570 226', K.woodLt, 2.4);
  o += S('M1290 228L1290 246', '#B9AE9C', 3) + C(1290, 266, 20, '#EDE7DC', OL('#A89E8E', 3)) + S('M1278 256L1302 276M1278 266L1296 284M1282 250L1306 270M1272 262L1288 280', '#C9C0B2', 1.4);
  for (let i = 0; i < 3; i++) { const x = 1400 + i * 18; o += S(`M${x} 228L${x} ${252 + i * 4}`, '#B9AE9C', 2.6) + E(x, 258 + i * 4, 6 + i, 5 + i, '#E4DED2', OL('#A89E8E', 2)); }
  o += S('M1520 228L1520 246', '#B9AE9C', 2.4) + P('M1520 290Q1496 272 1498 258Q1502 246 1514 250Q1520 252 1520 258Q1520 252 1526 250Q1538 246 1542 258Q1544 272 1520 290Z', 'none', OL('#C4A47A', 3.4));
  return o;
}
function outside(m) {   // the view through the glass (inside the opening clip)
  const Q = OUT[m];
  let o = R(O.x0, O.y0, O.x1 - O.x0, O.y1 - O.y0, 'url(#sky)');
  if (m === 'sunny') {
    o += C(650, 112, 52, '#FFF6D8', op(0.35)) + C(650, 112, 40, '#FFF3CC', op(0.5)) + C(650, 112, 30, '#FFE9A6', OL('#F2D48A', 3));
    o += C(642, 104, 10, '#FFFBEA', op(0.8));
  }
  if (m === 'breezy') {   // a little kite tugging in the wind (muted cream + sage)
    o += S('M940 110Q900 170 860 210Q830 240 800 250', '#B7A58C', 1.6, op(0.8));
    o += P('M940 88L962 110L940 134L920 110Z', '#FFF4D6', OL('#B79A70', 2.6) + rot(28, 940, 110)) + P('M940 88L940 134M920 110L962 110', 'none', OL('#D8C49C', 1.6) + rot(28, 940, 110));
    for (const [x, y] of [[912, 150], [890, 172], [868, 192]]) o += P(`M${x} ${y}l-6 -5l2 8z`, K.sage, OL(K.sageDk, 1.2));
  }
  if (m === 'rain') {   // a low soft grey cloud bank over the town
    for (let i = 0; i < 9; i++) { const x = 510 + i * 72, y = 60 + (i % 2) * 10; o += C(x, y, 46 + (i % 3) * 8, i % 2 ? '#A9B4C4' : '#B3BDCB'); }
    o += R(O.x0, O.y0, O.x1 - O.x0, 30, '#9AA6B8', op(0.6));
  }
  if (m === 'rainbow') {   // a pastel rainbow arc (≤ 0.5 saturation) + a soft low evening sun glow
    const cols = ['#F2C7B6', '#F5E2B8', '#D3E6C8', '#C8DCEE', '#DCCFEA'];
    cols.forEach((c, i) => { o += S(`M${600 + i * 14} 300A${f(220 - i * 14)} ${f(190 - i * 12)} 0 0 1 ${1040 - i * 14} 300`, c, 14, op(0.85)); });
    o += C(600, 236, 46, '#FFF1DA', op(0.45)) + C(600, 236, 24, '#FFE8C6', op(0.8));
  }
  // far hills, the little town, a tree, the near hill line
  o += P('M510 236Q580 206 650 228Q730 252 800 222Q880 196 960 226Q1030 248 1090 220L1090 300L510 300Z', Q.far);
  const houses = [[560, 254, 44, 34], [622, 248, 36, 40], [700, 258, 52, 30], [884, 252, 42, 36], [946, 258, 38, 30], [1030, 250, 46, 38]];
  houses.forEach(([x, y, w, h], i) => {
    const roof = Q.roofs[i % 4];
    o += R(x - w / 2, y, w, h + 10, Q.wall, OL('#B5A894', 2));
    o += P(`M${x - w / 2 - 6} ${y + 2}L${x} ${y - h * 0.55}L${x + w / 2 + 6} ${y + 2}Z`, roof, OL('#A08C7A', 2.4));
    o += R(x - 6, y + 10, 12, 12, Q.lit ? '#FFE7A8' : '#C9D8DE', ` rx="2"${OL('#B5A894', 1.6)}`);
    if (i % 2 === 0) o += R(x + w / 2 - 12, y - h * 0.4, 7, 14, Q.wall, OL('#B5A894', 1.6));
  });
  // the tree (breezy: leaning with the wind)
  const lean = m === 'breezy' ? 14 : 0;
  o += S(`M790 300Q790 262 ${790 + lean * 0.4} 238`, Q.trunk, 9);
  for (const [dx, dy, r] of [[0, -78, 30], [-22, -60, 22], [22, -58, 24], [0, -50, 22]]) o += C(790 + dx + lean, 300 + dy, r + 2.6, '#6E8A66', op(0.8));
  for (const [dx, dy, r] of [[0, -78, 30], [-22, -60, 22], [22, -58, 24], [0, -50, 22]]) o += C(790 + dx + lean, 300 + dy, r, Q.tree);
  o += C(802 + lean, 248, 16, Q.treeSh, op(0.9)) + C(780 + lean, 214, 8, '#FFFFFF', op(0.25));
  if (m === 'breezy') for (const [x, y, a] of [[850, 200, 30], [880, 180, -20], [910, 214, 60]]) o += E(x, y, 6, 3, Q.tree, OL(Q.treeSh, 1.2) + rot(a, x, y));
  if (m === 'rain') o += E(700, 292, 60, 4, '#C7D1DE', op(0.8)) + E(940, 293, 50, 3.4, '#C7D1DE', op(0.8));
  o += P('M510 280Q600 268 700 282Q800 292 900 278Q1000 268 1090 284L1090 300L510 300Z', Q.near);
  return o;
}
function windowAndCurtains(m) {
  let o = '';
  // the frame + its shadow on the tiles
  o += R(500, 38, 612, 290, '#B48A5A', ` rx="20"${op(0.1)}`);
  o += R(494, 30, 612, 290, K.frame, ` rx="18"${OL(K.frameOl, 4)}`);
  o += R(508, 42, 584, 266, K.frameSh, ' rx="12"');
  // the view (clipped)
  o += `<g clip-path="url(#op)">${outside(m)}</g>`;
  o += R(O.x0, O.y0, O.x1 - O.x0, O.y1 - O.y0, 'none', ` rx="10"${OL(K.frameOl, 3)}`);
  // mullions (the renderer redraws them over the live view)
  o += R(794, O.y0, 12, O.y1 - O.y0, K.frame, OL(K.frameOl, 2.4)) + R(O.x0, 168, O.x1 - O.x0, 10, K.frame, OL(K.frameOl, 2.4)) + R(795, 169, 10, 8, K.frame);
  // glass reflections
  o += P('M548 296L572 296L680 54L656 54Z', '#FFFFFF', op(0.12)) + P('M586 296L596 296L704 54L694 54Z', '#FFFFFF', op(0.1)) +
    P('M840 296L862 296L970 54L948 54Z', '#FFFFFF', op(0.12)) + P('M876 296L884 296L992 54L984 54Z', '#FFFFFF', op(0.1));
  // the sill
  o += R(474, 292, 652, 14, K.frame, ` rx="5"${OL(K.frameOl, 3)}`) + R(484, 306, 632, 10, K.frameSh, ` rx="3"${OL(K.frameOl, 2.4)}`);
  o += R(478, 316, 644, 6, '#B48A5A', ` rx="3"${op(0.1)}`);
  o += S('M486 296L1110 296', '#FFFFFF', 2.4, op(0.9));
  // the curtain rod
  o += S('M422 24L1178 24', K.woodOl, 8) + S('M422 24L1178 24', K.woodLt, 4) + C(420, 24, 8, K.wood, OL(K.woodOl, 2.6)) + C(1180, 24, 8, K.wood, OL(K.woodOl, 2.6));
  // two gingham curtains, tied back at y 206
  const curtain = (x0, x1, side) => {   // side −1 left (gathers to the left), +1 right
    const inner = side < 0 ? x1 : x0, outer = side < 0 ? x0 : x1, tie = 206, mid = (x0 + x1) / 2;
    const d = `M${outer} 24L${inner} 24Q${inner + side * 6} 120 ${mid + side * 10} ${tie}Q${inner + side * 4} 270 ${inner - side * 6} 330L${outer} 330Q${outer - side * 4} 270 ${mid - side * 16} ${tie}Q${outer - side * 2} 120 ${outer} 24Z`;
    let c = P(d, 'url(#gh)', OL(K.curtainOl, 3));
    c += S(`M${mid} 30Q${mid + side * 4} 120 ${mid} ${tie - 4}M${(mid + inner) / 2} 30Q${(mid + inner) / 2 + side * 8} 120 ${mid + side * 6} ${tie - 6}M${mid} ${tie + 8}Q${mid + side * 8} 270 ${mid + side * 4} 326`, K.curtainOl, 1.8, op(0.5));
    c += P(`M${inner - side * 2} 26Q${inner + side * 4} 110 ${mid + side * 8} ${tie - 4}`, 'none', OL('#FFFFFF', 3) + op(0.45));
    c += S(`M${f(mid - 20)} ${tie}Q${mid} ${tie + 8} ${f(mid + 20)} ${tie}`, K.wood, 7) + C(mid + side * 4, tie + 3, 6, K.woodLt, OL(K.woodOl, 2));
    for (let i = 0; i < 6; i++) { const x = x0 + 8 + i * (x1 - x0 - 16) / 5; c += C(x, 24, 4, K.woodLt, OL(K.woodOl, 1.6)); }
    return c;
  };
  o += curtain(436, 520, -1) + curtain(1080, 1164, 1);
  return o;
}
function lamp(m) {   // a little wall lamp to the right of the window (kept inside x < 1200: the strip from 1200 repeats)
  const on = m === 'rain';
  let o = '';
  if (on) o += `<g clip-path="url(#lc)">${E(1182, 150, 60, 90, 'url(#lp)')}</g>`;
  o += S('M1182 40L1182 72', K.woodOl, 4) + R(1175, 36, 14, 8, K.wood, ` rx="2"${OL(K.woodOl, 2)}`);
  o += P('M1168 98Q1168 72 1182 72Q1196 72 1196 98Z', on ? '#FFF0CC' : K.cream, OL(K.creamOl, 3));
  o += S('M1171 90L1193 90', K.sage, 3);
  o += E(1182, 99, 7, 4, on ? K.lamp : '#EFE6D6', OL(K.creamOl, 2));
  return o;
}
function wall(m) {
  const defs = tileDefs() + lg('sky', [[0, SKY[m][0]], [1, SKY[m][1]]], V) +
    `<clipPath id="op"><rect x="${O.x0}" y="${O.y0}" width="${O.x1 - O.x0}" height="${O.y1 - O.y0}" rx="10"/></clipPath>` +
    `<clipPath id="lc"><rect x="1110" y="0" width="88" height="400"/></clipPath>` + rg('lp', [[0, '#FFE3A8', 0.75], [0.6, '#FFE3A8', 0.25], [1, '#FFE3A8', 0]]) +
    lg('top', [[0, '#C9A06E', 0.16], [1, '#C9A06E', 0]], V);
  let o = R(0, 0, 1600, 400, 'url(#tl)');
  o += R(0, 0, 1600, 18, 'url(#top)');
  o += shelfL() + shelfR();
  o += windowAndCurtains(m) + lamp(m);
  // the counter's back ledge (wood) — the counter itself starts right under it
  o += R(0, 356, 1600, 8, '#B48A5A', op(0.14));
  o += R(0, 364, 1600, 36, K.wood) + R(0, 364, 1600, 7, K.woodLt) + R(0, 392, 1600, 8, K.woodSh, op(0.55));
  o += S('M0 364L1600 364', K.woodOl, 2.4, op(0.8)) + S('M0 371L1600 371', '#F2D8AE', 1.6, op(0.8));
  for (let i = 0; i < 8; i++) o += S(`M${i * 200 + 30} 382Q${i * 200 + 90} 378 ${i * 200 + 160} 383`, '#B8905E', 1.6, op(0.6));
  return svg(1600, 400, o, defs, `sky ${SKY[m][0]} ${SKY[m][1]}`);
}

// ---------------- milk-jug dock (the old bakery) ----------------
function bakery() {
  let o = '';
  o += E(128, 214, 118, 20, '#8E6A42', op(0.16));   // contact shadow
  // the folded tea towel (sage-cream check)
  o += P('M18 150Q14 136 30 132L206 116Q222 116 224 130L234 194Q236 208 220 210L44 222Q28 222 26 208Z', 'url(#tw)', OL('#A9B28E', 3));
  o += S('M30 140L210 124M34 202L222 186', '#C9D3AE', 4, op(0.9)) + P('M26 196Q22 214 44 216', 'none', OL('#FFFFFF', 2.6) + op(0.5));
  // the jug, tipped over (drawn upright, rotated 118° about its body centre so the mouth points down-right)
  const jug = P('M-46 70Q-70 30 -62 -8Q-54 -46 -34 -62L-38 -78Q-38 -86 -28 -86L28 -86Q42 -86 50 -96Q54 -82 40 -76L34 -62Q56 -44 62 -8Q70 30 46 70Q40 80 26 80L-26 80Q-40 80 -46 70Z', K.cream, OL(K.creamOl, 4)) +
    P('M30 -40Q60 -10 50 40Q44 70 26 78L46 70Q70 30 62 -8Q56 -44 34 -62Z', K.creamSh, op(0.9)) +
    P('M-60 6Q0 22 60 6L62 24Q0 40 -62 24Z', K.sage, OL(K.sageDk, 2)) + C(-30, 22, 3, '#FFFDF6') + C(0, 27, 3, '#FFFDF6') + C(30, 22, 3, '#FFFDF6') +
    P('M-48 -20Q-50 -48 -30 -60', 'none', OL('#FFFFFF', 6) + op(0.6)) +
    P('M-60 -30Q-104 -30 -100 6Q-96 40 -58 36', 'none', OL(K.creamOl, 14)) + P('M-60 -30Q-104 -30 -100 6Q-96 40 -58 36', 'none', OL(K.cream, 8)) +
    E(0, -82, 32, 7, '#FFF8EC', OL(K.creamOl, 3));
  o += G('translate(112 124) rotate(118)', jug);
  // the milk stream from the mouth into the canal start (the canal root is at (130, 236))
  o += P('M178 160Q196 178 178 206Q166 222 168 238L148 238Q148 220 160 204Q174 184 166 168Z', '#FFF8EC', OL('#D9CDB8', 2.6));
  o += S('M172 170Q182 186 170 206', '#FFFFFF', 3, op(0.9));
  // the little jetty (left of the canal start): three honey planks on two posts + a cork bollard
  o += E(52, 236, 46, 5, '#8E6A42', op(0.18));
  for (const [x, y] of [[16, 236], [88, 232]]) o += R(x - 5, y - 10, 10, 14, '#B48A5A', ` rx="3"${OL('#8E6A42', 2)}`);
  for (let i = 0; i < 3; i++) { const y = 204 + i * 10; o += R(6, y, 90, 9, i % 2 ? '#D9B27C' : '#E3C190', ` rx="3"${OL('#8E6A42', 2.2)}`); }
  o += C(14, 209, 1.4, '#8E6A42') + C(88, 209, 1.4, '#8E6A42') + C(14, 229, 1.4, '#8E6A42') + C(88, 229, 1.4, '#8E6A42');
  o += R(18, 188, 20, 16, '#D9B27C', ` rx="6"${OL('#8E6A42', 2.6)}`) + E(28, 188, 10, 4.6, '#E8C996', OL('#8E6A42', 2.2));
  o += C(24, 186, 1.4, '#B48A5A') + C(32, 189, 1.2, '#B48A5A') + S('M36 196Q46 200 54 196', '#E4DED2', 2.4);
  const defs = `<pattern id="tw" x="0" y="0" width="18" height="18" patternUnits="userSpaceOnUse">` + R(0, 0, 18, 18, '#F4F2E4') + R(0, 0, 9, 18, '#DDE4C9', op(0.8)) + R(0, 0, 18, 9, '#DDE4C9', op(0.8)) + R(0, 0, 9, 9, '#C9D3AE', op(0.6)) + `</pattern>`;
  return svg(260, 240, o, defs);
}

// ---------------- counter decorations ----------------
function crater() {   // a flour patch with a little sieve (0 0 140 70, anchor 70, 64)
  let o = P('M10 46Q4 30 26 26Q40 14 62 20Q82 10 102 22Q130 22 132 42Q138 58 112 60Q90 68 64 62Q36 68 22 60Q6 58 10 46Z', '#FBF4E6', op(0.95));
  o += P('M22 48Q30 34 52 34Q70 28 88 36', 'none', OL('#FFFFFF', 4) + op(0.7));
  for (let i = 0; i < 14; i++) o += C(12 + hsh(i, 3) * 120, 18 + hsh(3, i) * 46, 0.8 + hsh(i, 4) * 1.4, '#FFFFFF', op(0.9));
  o += C(6, 40, 2, '#FBF4E6') + C(136, 30, 1.6, '#FBF4E6') + C(124, 64, 2.2, '#FBF4E6');
  // the sieve, lying tilted on the patch (rim + mesh + handle)
  o += E(86, 46, 30, 13, '#8E6A42', op(0.14));
  o += S('M108 38L134 26', '#A87F50', 6) + S('M108 38L134 26', '#DDB886', 3);
  o += E(82, 38, 28, 14, '#DDB886', OL('#9A7650', 3)) + E(82, 38, 22, 10, '#EDE7DC', OL('#B9AE9C', 1.6));
  o += S('M64 34L100 42M66 40L96 46M68 30L98 36M72 46L90 48M74 28L92 30', '#C9C0B2', 1.2);
  o += E(76, 34, 10, 4, '#FFFFFF', op(0.6));
  return svg(140, 70, o);
}
function cube(x, y, s, a) {   // a sugar cube in 3/4 view, bottom-centre (x, y)
  const h = s * 0.5;
  const top = `M${f(x - s * 0.5)} ${f(y - s * 0.95)}L${f(x)} ${f(y - s * 1.2)}L${f(x + s * 0.5)} ${f(y - s * 0.95)}L${f(x)} ${f(y - s * 0.7)}Z`;
  const left = `M${f(x - s * 0.5)} ${f(y - s * 0.95)}L${f(x)} ${f(y - s * 0.7)}L${f(x)} ${f(y)}L${f(x - s * 0.5)} ${f(y - h * 0.5)}Z`;
  const right = `M${f(x + s * 0.5)} ${f(y - s * 0.95)}L${f(x)} ${f(y - s * 0.7)}L${f(x)} ${f(y)}L${f(x + s * 0.5)} ${f(y - h * 0.5)}Z`;
  let g = P(left, '#F1EBE0') + P(right, '#E2D8C8') + P(top, '#FFFDF8');
  g += P(`M${f(x - s * 0.5)} ${f(y - s * 0.95)}L${f(x)} ${f(y - s * 1.2)}L${f(x + s * 0.5)} ${f(y - s * 0.95)}L${f(x + s * 0.5)} ${f(y - h * 0.5)}L${f(x)} ${f(y)}L${f(x - s * 0.5)} ${f(y - h * 0.5)}Z`, 'none', OL('#BFB2A0', 2));
  g += S(`M${f(x)} ${f(y - s * 0.7)}L${f(x)} ${f(y)}M${f(x - s * 0.5)} ${f(y - s * 0.95)}L${f(x)} ${f(y - s * 0.7)}L${f(x + s * 0.5)} ${f(y - s * 0.95)}`, '#CFC4B2', 1.4);
  for (let i = 0; i < 4; i++) g += C(x + (hsh(i, s | 0) - 0.5) * s * 0.6, y - s * (0.9 + (hsh(s | 0, i) - 0.5) * 0.2), 0.9, '#E6DCCB');
  return G(`rotate(${a} ${f(x)} ${f(y)})`, g);
}
function rock() {   // a few sugar cubes (0 0 90 60, anchor 45, 56)
  let o = E(46, 54, 36, 5, '#8E6A42', op(0.14));
  o += cube(30, 52, 26, -4) + cube(58, 54, 24, 6) + cube(44, 32, 22, 2);
  o += C(76, 54, 1.6, '#FFFDF8', OL('#CFC4B2', 0.8)) + C(12, 52, 1.4, '#FFFDF8', OL('#CFC4B2', 0.8)) + C(70, 44, 1.1, '#FFFDF8');
  return svg(90, 60, o);
}
function flag() {   // a little stack of saucers + a teaspoon (0 0 70 110, anchor 35, 104)
  let o = E(36, 104, 32, 6, '#8E6A42', op(0.16));
  for (let i = 0; i < 6; i++) {
    const y = 100 - i * 9;
    o += E(35, y, 30, 8, i % 2 ? '#F1EBE0' : '#F7F2E8', OL('#A8987F', 2.2));
    o += P(`M7 ${y - 1}Q35 ${y + 9} 63 ${y - 1}`, 'none', OL(i % 2 ? '#E2D8C8' : '#EBE3D6', 1.6));
  }
  const yt = 100 - 5 * 9;
  o += E(35, yt - 2, 30, 8, '#FBF8F2', OL('#A8987F', 2.2)) + E(35, yt - 2, 18, 4.6, '#F1EBE0', OL('#CFC4B2', 1.4));
  o += E(35, yt - 2, 25, 6.6, 'none', OL('#D8B65E', 1.6) + op(0.85));
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; o += E(35 + Math.cos(a) * 22, yt - 2 + Math.sin(a) * 5.6, 2.4, 1.2, K.sage, rot(a * 57.3 + 90, 35 + Math.cos(a) * 22, yt - 2 + Math.sin(a) * 5.6)); }
  o += S(`M20 ${yt - 6}L52 ${yt - 1}`, '#B9AE9C', 3.4) + E(54, yt - 1, 6, 3.4, '#E4DED2', OL('#A89E8E', 1.6));
  o += S('M10 58Q12 64 14 70', '#FFFFFF', 2.4, op(0.7));
  return svg(70, 110, o);
}
function pot(extra = '') {   // a cream ceramic pot with a sage band (base at y 134)
  return E(60, 134, 34, 5, '#8E6A42', op(0.16)) +
    P('M30 96L90 96L84 132Q60 136 36 132Z', K.cream, OL(K.creamOl, 3)) + R(26, 90, 68, 12, '#F7F0E2', ` rx="5"${OL(K.creamOl, 3)}`) +
    R(33, 110, 54, 6, K.sage, op(0.9)) + S('M38 104L41 126', '#FFFFFF', 3, op(0.6)) + extra;
}
function leaf(x, y, l, w, a, fill, ol) {
  return P(`M0 0Q${f(l * 0.5)} ${f(-w)} ${f(l)} 0Q${f(l * 0.5)} ${f(w)} 0 0Z`, fill, OL(ol, 1.6) + ` transform="translate(${f(x)} ${f(y)}) rotate(${f(a)})"`) +
    S(`M${f(x)} ${f(y)}L${f(x + Math.cos(a / 57.3) * l * 0.8)} ${f(y + Math.sin(a / 57.3) * l * 0.8)}`, ol, 1, op(0.5));
}
function plant(m) {
  let o = '';
  if (m === 'sunny') {   // basil: big round sage leaves in pairs
    o += S('M60 96Q58 70 60 40', '#7E9A66', 3.6);
    for (const [y, l, a] of [[86, 26, 0], [70, 24, 10], [54, 20, 20], [40, 16, 30]]) { o += leaf(60, y, l, l * 0.45, 180 + a + 12, '#9DBC86', '#6F8E5C') + leaf(60, y, l, l * 0.45, -a - 12, '#93B57D', '#6F8E5C'); }
    o += leaf(60, 40, 14, 6, -90, '#A8C692', '#6F8E5C');
  } else if (m === 'breezy') {   // mint, leaning in the breeze
    o += S('M54 96Q54 70 66 46Q72 34 82 28', '#86A876', 3.2) + S('M64 96Q68 74 84 60', '#86A876', 2.8);
    for (const [x, y, a] of [[56, 82, -150], [56, 80, -20], [60, 64, -150], [62, 62, -10], [68, 48, -140], [70, 46, 0], [80, 32, -60], [78, 64, -30], [86, 58, 20]]) o += leaf(x, y, 16, 7, a, '#B3CE9F', '#7E9C6C');
    for (const [x, y] of [[90, 40], [98, 52]]) o += leaf(x, y, 10, 4.4, -20, '#B3CE9F', '#7E9C6C');
  } else if (m === 'rain') {   // rosemary sprigs with raindrops
    for (const [x0, x1, y1] of [[52, 40, 34], [60, 62, 26], [68, 80, 34]]) {
      o += S(`M${x0} 96Q${(x0 + x1) / 2} 64 ${x1} ${y1}`, '#7A8E6E', 2.6);
      for (let i = 0; i < 7; i++) { const t = 0.15 + i * 0.12, x = x0 + (x1 - x0) * t, y = 96 + (y1 - 96) * t; o += leaf(x, y, 9, 2.4, -150, '#8FA58A', '#687E64') + leaf(x, y, 9, 2.4, -30, '#8FA58A', '#687E64'); }
    }
    for (const [x, y] of [[42, 50], [70, 40], [80, 62], [52, 70]]) o += P(`M${x} ${y - 5}Q${x + 3.4} ${y} ${x} ${y + 2.6}Q${x - 3.4} ${y} ${x} ${y - 5}Z`, '#EAF2F6', OL('#A9B8C4', 1.2)) + C(x - 0.8, y - 0.6, 0.8, '#FFFFFF');
  } else {   // pastel pansies
    o += leaf(60, 92, 22, 8, -150, '#A3BC90', '#748E64') + leaf(60, 92, 22, 8, -30, '#A3BC90', '#748E64') + leaf(60, 90, 16, 6, -90, '#A3BC90', '#748E64');
    const cols = [['#E6D6EE', '#B9A4C6'], ['#F5E2C4', '#C9AE88'], ['#F1D4D0', '#C4A09C'], ['#F3EED8', '#C2B892']];
    for (const [i, [x, y, s]] of [[36, 70, 1], [80, 66, 1], [58, 52, 1.1], [62, 80, 0.85]].entries()) {
      const [c, ol] = cols[i];
      o += S(`M${x} ${y}L60 94`, '#7E9A6A', 2);
      for (let j = 0; j < 5; j++) { const a = j / 5 * 6.283 - 1.57; o += C(x + Math.cos(a) * 6 * s, y + Math.sin(a) * 6 * s, 6 * s, c, OL(ol, 1.4)); }
      o += C(x, y, 3.4 * s, '#F4E3B4', OL('#C8B27E', 1)) + S(`M${x - 3 * s} ${y + 3 * s}L${x} ${y + 1}L${x + 3 * s} ${y + 3 * s}`, ol, 1, op(0.7));
    }
  }
  return svg(120, 140, o + pot());
}

// ---------------- particles ----------------
function droplet() {   // a milk droplet
  return svg(32, 32, C(16, 18, 13, 'url(#d)') + P('M16 4Q24 15 24 20Q24 27 16 27Q8 27 8 20Q8 15 16 4Z', '#FFF8EC', OL('#D6C9B2', 1.8)) +
    P('M18 24Q22 22 22 18', 'none', OL('#EDE3D2', 1.8)) + E(13, 17, 2.2, 3.2, '#FFFFFF', rot(-20, 13, 17)),
  rg('d', [[0, '#FFFFFF', 0.5], [1, '#FFFFFF', 0]]));
}
function ripple() {   // a thin cream ring
  return svg(32, 32, E(16, 16, 14, 9, 'none', OL('#FFFDF6', 2.2) + op(0.95)) + E(16, 16.6, 14, 9, 'none', OL('#E8DCC6', 1) + op(0.6)) +
    E(16, 16, 8, 5, 'none', OL('#FFFDF6', 1.4) + op(0.6)));
}
function bubble() {   // a milk bubble: thin cream rim, pastel sheen, white highlight
  return svg(32, 32, C(16, 16, 13, 'url(#b)') + C(16, 16, 13, 'none', OL('#E4D8C4', 1.4)) +
    P('M6 19A11 11 0 0 0 24 25', 'none', OL('#DCCFEA', 1.8) + op(0.8)) + P('M24 25A11 11 0 0 0 27 13', 'none', OL('#C8DCEE', 1.8) + op(0.8)) +
    P('M10 9A9 9 0 0 1 17 6', 'none', OL('#FFFFFF', 2.4)) + C(21, 8.6, 1.4, '#FFFFFF'),
  rg('b', [[0, '#FFFFFF', 0.05], [0.7, '#F7EEF6', 0.25], [1, '#EAF2F7', 0.55]]));
}

module.exports = { MOODS, SKY, K, OUT };
if (require.main === module) {
  const env = path.join(A, 'env'), par = path.join(A, 'particles');
  fs.mkdirSync(env, { recursive: true }); fs.mkdirSync(par, { recursive: true });
  const files = {};
  for (const m of MOODS) { files['wall_' + m] = wall(m); files['plant_' + m] = plant(m); }
  files.bakery = bakery(); files.crater = crater(); files.rock = rock(); files.flag = flag();
  for (const fn of fs.readdirSync(env)) if (!files[fn.replace(/\.svg$/, '')]) fs.unlinkSync(path.join(env, fn));
  let kb = 0;
  for (const [k, v] of Object.entries(files)) { fs.writeFileSync(path.join(env, k + '.svg'), v); kb += v.length; }
  fs.writeFileSync(path.join(par, 'droplet.svg'), droplet()); fs.writeFileSync(path.join(par, 'ripple.svg'), ripple()); fs.writeFileSync(path.join(par, 'bubble.svg'), bubble());
  console.log('wrote env (' + Object.keys(files).length + ' files, ' + Math.round(kb / 1024) + ' KB) and particles: droplet, ripple, bubble');
}
