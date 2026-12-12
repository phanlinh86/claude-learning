// Miu's Kitchen Band: BAKERY KITCHEN environment + particle art generator (100 % original, hand-laid flat SVG; DESIGN §K.3/K.4).
// Ported from ../puppy-bakery-peekaboo (Pudi's Peekaboo Bakery) and re-moodded for the weather chapters sunny → breezy → rain →
// rainbow: the weather happens OUTSIDE, seen through two big arched windows per tile (render.js clips sky / sun / clouds /
// rainbow / raindrops to the panes).
// Writes game/assets/default/env/{far,mid,ground}_{sunny,breezy,rain,rainbow}.svg, env/{sun,cloud_a,cloud_b,rainbow}.svg and
// game/assets/default/particles/*.svg (mote = flour mote, glint = sun glint, leaf = green-gold leaf blown in, drop = rain streak
// on the glass, drip = a bead sliding down the glass, sparkle, star, dust = flour puff, splash = small flour puff, dot, note,
// confetti_a/b, firefly = soap-bubble glint; mist, drift, flake, ember, butterfly kept harmless for old emitters).
// Usage: node tools/art_env.js        Preview scenes + seam proof + recipe: node tools/env_scenes.js   Invariant: node tools/check_kitchen.js
//
// Tiling: every layer is 1200 wide. Every shape that crosses x = 0 / 1200 is drawn twice (`both`) and repeating patterns use
// periods that divide 1200, so both edges match pixel for pixel (docs/art/env_seams.png).
// Colour rule: calm, warm cream / butter plaster, maple, dusty sage tiles — never an answer colour as a big area.
//
// Layer anchors (env_scenes.js / render.js envLayout() has the screen maths):
//   far    0 0 1200 720 : the back wall. Plaster with two big ARCHED WINDOWS per tile (window centres x 300 / 900) whose glass is
//                         TRANSPARENT (render.js RECIPE PANES: glass x cx ± 146, arch spring y 246 (r 146, top y 100), bottom
//                         y 478); inside the glass bottoms an opaque little town (y ≈ 392…478); breezy: a leafy branch in the glass,
//                         rain: drops + trails on the glass. A curtain beside each window (breezy: blown in). Wall sconces between
//                         the windows (x 0 / 600; lit in the rain), a wooden chair rail at y 528…544, dusty sage subway tiles below.
//   mid    0 0 1200 300 : the back counter: its worktop line MID_WL = 250 (things stand on it), cream cabinet face below; a brick
//                         bread oven, jars, a farmhouse SINK with a brass tap (x SINK_X = 540; soap bubbles in the rainbow mood),
//                         a bread basket, a utensil rail, a flour canister + rolling pin, a stand mixer. Transparent above.
//   ground 0 0 1200 260 : the front butcher-block counter: transparent 0…22, its back edge GROUND_LINE = 30, maple top surface
//                         30…150 (Miu + the frying-pan stand + the chick on it), the rounded front lip GROUND_LIP 150…172, a cream
//                         painted front panel 172…260 (render fills GROUND_BOTTOM below the tile).
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const W = 1200;
const MOODS = ['sunny', 'breezy', 'rain', 'rainbow'];
const MID_WL = 250, GROUND_LINE = 30, GROUND_LIP = 150, SINK_X = 540;
const WIN = [300, 900];                                    // window centres in the far tile
const GLASS = { r: 146, spring: 246, top: 100, bot: 478 };  // pane = glass arch (render clips the sky to it)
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
const op = a => ` opacity="${f(a * 100) / 100}"`;
const poly = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z';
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
function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function star4(cx, cy, r, k = 0.18) { return T`M${cx} ${cy - r}Q${cx + r * k} ${cy - r * k} ${cx + r} ${cy}Q${cx + r * k} ${cy + r * k} ${cx} ${cy + r}Q${cx - r * k} ${cy + r * k} ${cx - r} ${cy}Q${cx - r * k} ${cy - r * k} ${cx} ${cy - r}Z`; }
function star5(cx, cy, r, ri = 0.48, rot = -90) { const pts = []; for (let k = 0; k < 10; k++) { const a = (rot + k * 36) * D2R, rr = k % 2 ? r * ri : r; pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]); } return poly(pts); }
/** an arch outline (sub-path): straight sides from `bot` up to the spring line, a half circle of radius r on top */
const archD = (cx, spring, r, bot) => T`M${cx - r} ${bot}L${cx - r} ${spring}A${r} ${r} 0 0 1 ${cx + r} ${spring}L${cx + r} ${bot}Z`;

// ---------------- palettes ----------------
// sky inside the window panes, top → bottom of the glass (DESIGN §0.4; = weather.js top / mid / bottom; render.js SKY copies this)
const SKY = {
  sunny: [[0, '#8FD3F5'], [0.45, '#B9E5F9'], [1, '#E6F7FF']],
  breezy: [[0, '#A9C9E6'], [0.45, '#C9DDF0'], [1, '#EAF2FA']],
  rain: [[0, '#8C9DB4'], [0.45, '#AAB8CA'], [1, '#C9D4E2']],
  rainbow: [[0, '#9FD8F2'], [0.45, '#C8EAF8'], [1, '#F1FAFF']],
};
// base kitchen colours (sunny); every mood is this mixed toward MOODTINT[m] (rain: a dimmer, lamp-lit warm grey)
const BASE = {
  plaster: '#F4E4C4', plasterLo: '#EDD9B6', speck: '#DEC7A2', reveal: '#E3CBA6', revealD: '#CFB28A',
  frame: '#FBF5E9', frameD: '#E2D4BC', frameL: '#BBA685',
  rail: '#C9A47C', railD: '#9E7B57', railL: '#E3C7A2',
  tile: '#D3DDD3', tileHi: '#E3EAE2', tileLo: '#C2CEC3', grout: '#B3C1B6',
  brick: '#D2A891', brickD: '#B68A74', brickL: '#E4C2AE', mortar: '#EADBC8',
  cab: '#EFE4D0', cabD: '#D6C6AA', cabL: '#FAF3E6', cabLine: '#C2AE8D', worktop: '#E6DCCB', worktopD: '#C9BBA3',
  maple: '#E4CBA5', mapleAlt: '#DDC197', mapleGrain: '#C9A97F', mapleJoint: '#BE9C72', mapleBack: '#A98A69',
  lip: '#D7B68C', lipHi: '#F0DCBC', lipLo: '#AE8C64',
  panel: '#EEE2CB', panelD: '#D8C7AA', panelL: '#FAF2E3', panelLine: '#C9B48F',
  steel: '#D9DEE2', steelD: '#A9B1B9', steelL: '#F4F6F8', wood: '#D2AE84', woodD: '#9E7A56', woodL: '#EBD2B0',
  wicker: '#D3B07E', wickerD: '#A98352', bread: '#DDA66C', breadD: '#B37C46', breadL: '#F0CB98',
  herb: '#9DB58F', herbD: '#748E68', terra: '#CF9A7E', terraD: '#A97A61', sage: '#B9C7B0',
  glass: '#E6EEF0', glassD: '#B9C8CE', cream: '#FBF6EC', brass: '#CDB07A', brassD: '#9F8352', shade: '#F6EEDD',
  enamel: '#FBFAF6', enamelD: '#CFC8BC', curtain: '#FBF3E4', curtainD: '#E3D2B6', curtainL: '#FFFFFF',
  leaf: '#9DBB7E', leafD: '#6F8F58', leafL: '#BFD39A', bark: '#8E765E', barkD: '#6C5644',
};
const MOODTINT = { sunny: ['#FFF4D0', 0.05], breezy: ['#E9F1EE', 0.07], rain: ['#5E5048', 0.17], rainbow: ['#FFF6F2', 0.03] };
const PAL = Object.fromEntries(MOODS.map(m => [m, Object.fromEntries(Object.entries(BASE).map(([k, c]) => [k, mix(c, MOODTINT[m][0], MOODTINT[m][1])]))]));
// per mood light: wash = soft window light on the plaster; lamp = the sconce glow (rain: lit); oven = the oven mouth glow;
// beams = slanting sunbeams from the windows; sheen = glass sheen; blown = the curtains blow in (breezy)
const LIGHT = {
  sunny: { wash: '#FFF3CF', washA: 0.6, lamp: 0.0, oven: 0.4, beams: 0.17, sheen: 0.14, blown: 0 },
  breezy: { wash: '#FFF8E4', washA: 0.4, lamp: 0.0, oven: 0.4, beams: 0.05, sheen: 0.14, blown: 1 },
  rain: { wash: '#FFD9A0', washA: 0.0, lamp: 1, oven: 0.85, beams: 0, sheen: 0.08, blown: 0 },
  rainbow: { wash: '#FFF6E6', washA: 0.55, lamp: 0.0, oven: 0.4, beams: 0.1, sheen: 0.16, blown: 0 },
};
// the little town seen through the window bottoms (opaque, in the far SVG)
const TOWN = {
  sunny: { far: '#C9DCE6', roof: ['#C99A86', '#9AA9BC', '#C2A27F'], wall: ['#F3E8DA', '#EDE4D6', '#F5EDE0'], win: '#CFE0EA', tree: ['#A3BE98', '#91AE88'], lit: 0 },
  breezy: { far: '#CCD9E2', roof: ['#BC9A8C', '#9CA9B9', '#B9A286'], wall: ['#EEE7DC', '#E8E2D8', '#F0EAE0'], win: '#D3DFE8', tree: ['#9DB894', '#8BA882'], lit: 0 },
  rain: { far: '#A9B4C2', roof: ['#8F8592', '#7F8A9C', '#958C8A'], wall: ['#C9C9CC', '#C2C3C8', '#CDCBCB'], win: '#FFDFA0', tree: ['#8A9A8C', '#7C8C80'], lit: 0.55 },
  rainbow: { far: '#CBE2EA', roof: ['#CFA08A', '#9EB0C4', '#C9AA86'], wall: ['#F6EDE0', '#F0E9DC', '#F8F1E6'], win: '#D6E8F0', tree: ['#A6C59A', '#94B48A'], lit: 0 },
};
const GROUND_BOTTOM = Object.fromEntries(MOODS.map(m => [m, PAL[m].panel]));
// the wall colour above / around the far tile (render.js WALL: [top of the screen, the far tile's plaster])
const WALL = Object.fromEntries(MOODS.map(m => [m, [mix(PAL[m].plaster, PAL[m].railD, 0.16), PAL[m].plaster]]));

// =====================================================================================================
// FAR: the back wall with two arched windows per tile
// =====================================================================================================
function townAt(cx, m, variant) {
  const t = TOWN[m], r = rng(variant ? 71 : 13), x0 = cx - GLASS.r, x1 = cx + GLASS.r, bot = GLASS.bot;
  let o = '';
  // a far hazy hill line
  o += P(T`M${x0} ${bot}L${x0} ${400}Q${cx - 60} ${382} ${cx + 10} ${396}T${x1} ${388}L${x1} ${bot}Z`, t.far);
  // houses with gable roofs, chimneys and little windows (different per window)
  const houses = variant ? [[-128, 46, 58], [-70, 38, 44], [-18, 54, 70], [44, 40, 50], [98, 50, 62]] : [[-136, 40, 52], [-84, 52, 66], [-20, 42, 48], [36, 56, 74], [104, 44, 54]];
  houses.forEach(([dx, w, h], i) => {
    const hx = cx + dx, top = bot - h * 0.62, roofTop = top - h * 0.38, wall = t.wall[i % 3], roof = t.roof[i % 3];
    if (i % 2 === 0) o += R(hx + w * 0.18, roofTop - 6, 9, 22, mix(roof, '#000000', 0.12));
    o += R(hx - w / 2, top, w, bot - top + 2, wall);
    o += P(poly([[hx - w / 2 - 5, top + 1], [hx, roofTop], [hx + w / 2 + 5, top + 1]]), roof);
    const wy = top + 10, ww = 8, wh = 11;
    for (const k of [-0.22, 0.22]) {
      const lit = t.lit > 0 && r() < 0.55 + 0.4 * t.lit;
      o += R(hx + k * w - ww / 2, wy, ww, wh, lit ? t.win : mix(wall, '#000000', 0.12), ' rx="1.5"');
      if (lit && t.lit > 0.5) o += C(hx + k * w, wy + wh / 2, 9, t.win, op(0.18));
    }
  });
  // round tree tops in front
  const trees = variant ? [[-100, 26], [8, 22], [126, 24]] : [[-112, 22], [-50, 26], [70, 24]];
  trees.forEach(([dx, rr], i) => { const tx = cx + dx; o += C(tx, bot - rr * 0.5, rr, t.tree[i % 2]) + C(tx + rr * 0.55, bot - rr * 0.2, rr * 0.75, t.tree[(i + 1) % 2]); });
  return `<g clip-path="url(#gl${variant})">${o}</g>`;
}
function windowAt(cx, m, variant) {
  const p = PAL[m], L = LIGHT[m], G = GLASS;
  let o = '';
  // the deep recess (wall thickness) + its shadowed top-left: a ring between the reveal arch and the glass
  o += P(archD(cx, G.spring, 182, 498) + archD(cx, G.spring, G.r, G.bot), p.reveal, ' fill-rule="evenodd"');
  o += P(T`M${cx - 182} 498L${cx - 182} ${G.spring}A182 182 0 0 1 ${cx} ${G.spring - 182}L${cx} ${G.spring - 168}A168 168 0 0 0 ${cx - 168} ${G.spring}L${cx - 168} 498Z`, p.revealD, op(0.5));
  // the cream window frame (ring) with a darker inner line
  o += P(archD(cx, G.spring, 164, 488) + archD(cx, G.spring, G.r, G.bot), p.frame, ' fill-rule="evenodd"' + OL(p.frameL, 3.5));
  o += S(T`M${cx - G.r} ${G.bot}L${cx - G.r} ${G.spring}A${G.r} ${G.r} 0 0 1 ${cx + G.r} ${G.spring}L${cx + G.r} ${G.bot}`, p.frameD, 5);
  // the town in the glass bottom (opaque)
  o += townAt(cx, m, variant);
  // breezy: a leafy branch outside, seen through the glass — drawn BEFORE the mullions so the bars cross over it (QA visual P3-1)
  if (m === 'breezy') o += `<g clip-path="url(#gs${variant})">` + branchAt(cx, variant, p) + `</g>`;
  // mullions: centre bar, the spring-line bar, a lower bar and two arch spokes
  const bar = (d) => S(d, p.frameL, 15) + S(d, p.frame, 10);
  o += bar(T`M${cx} ${G.top + 4}L${cx} ${G.bot}`) + bar(T`M${cx - G.r} ${G.spring}L${cx + G.r} ${G.spring}`) + bar(T`M${cx - G.r} 368L${cx + G.r} 368`);
  o += bar(T`M${cx} ${G.spring}L${cx - G.r * 0.707} ${G.spring - G.r * 0.707}`) + bar(T`M${cx} ${G.spring}L${cx + G.r * 0.707} ${G.spring - G.r * 0.707}`);
  o += C(cx, G.spring, 9, p.frame, OL(p.frameL, 2.5));
  // rain: drops + trails running down the glass
  if (m === 'rain') o += `<g clip-path="url(#gs${variant})">` + rainGlass(cx, variant) + `</g>`;
  // glass sheen (soft diagonal light streaks)
  const sh = L.sheen;
  o += `<g clip-path="url(#gs${variant})">` + P(poly([[cx - 120, 330], [cx - 64, 160], [cx - 40, 160], [cx - 96, 330]]), '#FFFFFF', op(sh)) +
    P(poly([[cx + 40, 360], [cx + 96, 190], [cx + 108, 190], [cx + 52, 360]]), '#FFFFFF', op(sh * 0.8)) + `</g>`;
  // the sill with its shadow
  o += R(cx - 200, 506, 400, 12, '#000000', op(0.07) + ' rx="6"');
  o += R(cx - 198, 486, 396, 22, p.frame, OL(p.frameL, 3) + ' rx="5"') + R(cx - 194, 500, 388, 5, p.frameD, ' rx="2"');
  // something on the sill: a herb pot (variant 0) or a little cream jug of lavender (variant 1)
  if (!variant) {
    const hx = cx + 112;
    for (let k = 0; k < 7; k++) { const a = (-150 + k * 20) * D2R; o += S(T`M${hx} 466Q${hx + Math.cos(a) * 14} ${466 + Math.sin(a) * 18} ${hx + Math.cos(a) * 26} ${466 + Math.sin(a) * 34}`, p.herbD, 4); }
    for (let k = 0; k < 7; k++) { const a = (-150 + k * 20) * D2R; o += E(hx + Math.cos(a) * 26, 466 + Math.sin(a) * 34, 7, 4.5, p.herb, OL(p.herbD, 1.5) + ` transform="rotate(${f(k * 20 - 60)} ${f(hx + Math.cos(a) * 26)} ${f(466 + Math.sin(a) * 34)})"`); }
    o += P(T`M${hx - 24} 460L${hx + 24} 460L${hx + 18} 488L${hx - 18} 488Z`, p.terra, OL(p.terraD, 3)) + R(hx - 27, 456, 54, 10, p.terra, OL(p.terraD, 3) + ' rx="3"');
  } else {
    const hx = cx - 118;
    for (const [dx, h] of [[-8, 44], [0, 52], [8, 46]]) { o += S(T`M${hx + dx * 0.4} 462L${hx + dx} ${462 - h}`, p.herbD, 2.5); for (let k = 0; k < 4; k++) o += E(hx + dx, 462 - h + k * 7, 3.6, 4.6, mix('#B4A6C8', MOODTINT[m][0], MOODTINT[m][1])); }
    o += P(T`M${hx - 16} 462Q${hx - 22} 486 ${hx - 12} 488L${hx + 12} 488Q${hx + 22} 486 ${hx + 16} 462Z`, p.cream, OL(p.frameL, 3));
    o += S(T`M${hx + 16} 466Q${hx + 30} 470 ${hx + 18} 482`, p.frameL, 3) + S(T`M${hx - 14} 472L${hx + 14} 472`, p.sage, 3);
  }
  // the curtain (window 0: left side, window 1: right side), on a little wooden rod above the arch
  o += curtainAt(cx, variant ? 1 : -1, m);
  return o;
}
/** a leafy branch growing into the glass from the top corner (side −1 left / +1 right): bark + muted green-gold leaves */
function branchAt(cx, variant, p) {
  const sd = variant ? 1 : -1, r = rng(variant ? 31 : 17);           // on the curtain side (the sun keeps the other half of the pane)
  const x0 = cx + sd * 170, y0 = 96;                                    // enters from outside the arch, top corner
  const pts = [[x0, y0], [cx + sd * 112, 146], [cx + sd * 62, 196], [cx + sd * 16, 230]];
  let o = S(T`M${pts[0][0]} ${pts[0][1]}C${pts[1][0]} ${pts[1][1]} ${pts[2][0]} ${pts[2][1]} ${pts[3][0]} ${pts[3][1]}`, p.barkD, 9) +
    S(T`M${pts[0][0]} ${pts[0][1]}C${pts[1][0]} ${pts[1][1]} ${pts[2][0]} ${pts[2][1]} ${pts[3][0]} ${pts[3][1]}`, p.bark, 5.5);
  // two twigs
  o += S(T`M${cx + sd * 104} 156Q${cx + sd * 100} 200 ${cx + sd * 88} 244`, p.bark, 4) + S(T`M${cx + sd * 52} 204Q${cx + sd * 34} 178 ${cx + sd * 14} 170`, p.bark, 3.5);
  // leaves along the branch and the twigs, blown to the right (the wind always blows right)
  const along = [[0.12, 0], [0.25, 1], [0.38, 0], [0.5, 1], [0.62, 0], [0.75, 1], [0.88, 0], [1, 1]];
  const bez = (t, k) => { const u = 1 - t; return u * u * u * pts[0][k] + 3 * u * u * t * pts[1][k] + 3 * u * t * t * pts[2][k] + t * t * t * pts[3][k]; };
  const leaf = (x, y, a, s, c) => `<g transform="rotate(${f(a)} ${f(x)} ${f(y)})">` + P(T`M${x} ${y}Q${x + s * 0.5} ${y - s * 0.42} ${x + s} ${y}Q${x + s * 0.5} ${y + s * 0.42} ${x} ${y}Z`, c, OL(p.leafD, 2)) + S(T`M${x + 2} ${y}L${x + s * 0.8} ${y}`, p.leafD, 1.2, op(0.6)) + `</g>`;
  for (const [t, up] of along) { const x = bez(t, 0), y = bez(t, 1); o += leaf(x, y, (up ? -30 : 30) + 10 * (r() - 0.5), 26 + 8 * r(), r() < 0.5 ? p.leaf : p.leafL); }
  for (const [x, y, a] of [[cx + sd * 100, 200, 60], [cx + sd * 88, 244, 75], [cx + sd * 30, 176, -20], [cx + sd * 14, 170, -40], [cx + sd * 16, 230, 10]]) o += leaf(x, y, a + 10 * (r() - 0.5), 24 + 6 * r(), r() < 0.5 ? p.leaf : p.leafL);
  // 40 px lower: off the arch spoke's diagonal, so the spoke crosses the branch instead of carrying it (QA visual P3-1)
  return `<g transform="translate(0 40)">` + o + `</g>`;
}
/** raindrops on the glass: beads with a highlight + a few wavy trails (white, translucent: the grey sky shows through) */
function rainGlass(cx, variant) {
  const r = rng(variant ? 91 : 57), G = GLASS;
  let o = '';
  for (let k = 0; k < 7; k++) {   // trails
    const x = cx - G.r + 14 + r() * (2 * G.r - 28), y0 = 150 + r() * 120, len = 60 + r() * 110;
    o += S(T`M${x} ${y0}Q${x + 3} ${y0 + len * 0.35} ${x - 1} ${y0 + len * 0.6}T${x + 1} ${y0 + len}`, '#FFFFFF', 2.2, op(0.32));
    o += E(x + 1, y0 + len + 3, 3.4, 4.4, '#F4F8FC', op(0.7) + OL('#9EAEC0', 1)) + C(x, y0 + len + 1.5, 1.2, '#FFFFFF');
  }
  for (let k = 0; k < 26; k++) {  // beads
    const x = cx - G.r + 8 + r() * (2 * G.r - 16), y = 120 + r() * 340, rr = 1.6 + r() * 2.6;
    o += E(x, y, rr, rr * 1.2, '#F4F8FC', op(0.55) + OL('#9EAEC0', 0.8)) + C(x - rr * 0.3, y - rr * 0.4, rr * 0.35, '#FFFFFF', op(0.9));
  }
  return o;
}
/** a sheer cream curtain on a small wooden rod above the window; side −1 = the left side, +1 = the right side.
 *  Calm moods: tied back beside the frame. Breezy: untied and blown INTO the room (billowing over the glass bottom corner). */
function curtainAt(cx, side, m) {
  const p = PAL[m], L = LIGHT[m], sd = side;
  const xo = cx + sd * 212, xi = cx + sd * 150;   // outer / inner edge at the rod
  let o = '';
  // the rod with round finials (spans the whole window)
  o += R(cx - 222, 48, 444, 9, p.wood, OL(p.woodD, 2.5) + ' rx="4.5"') + C(cx - 226, 52.5, 8, p.woodL, OL(p.woodD, 2.5)) + C(cx + 226, 52.5, 8, p.woodL, OL(p.woodD, 2.5));
  for (let k = 0; k < 5; k++) o += C(xo + (xi - xo) * (k + 0.5) / 5, 58, 4, 'none', OL(p.brassD, 2));
  if (!L.blown) {
    // tied back: hangs straight from the rod, pinched by a tie at y 380, flaring again to the sill
    const tie = 384, xt0 = cx + sd * 206, xt1 = cx + sd * 170;
    const d = T`M${xo} 60L${xi} 60Q${xi + sd * 4} 230 ${xt1} ${tie}Q${xi - sd * 2} 440 ${xi - sd * 4} 500Q${(xo + xi) / 2} 508 ${xo + sd * 4} 500Q${xo} 440 ${xt0} ${tie}Q${xo - sd * 2} 230 ${xo} 60Z`;
    o += P(d, p.curtain, OL(p.curtainD, 3));
    // soft folds
    for (const u of [0.3, 0.55, 0.78]) { const x = xo + (xi - xo) * u; o += S(T`M${x} 66Q${x + sd * 6} 230 ${xt0 + (xt1 - xt0) * u} ${tie - 6}`, p.curtainD, 2, op(0.6)); o += S(T`M${xt0 + (xt1 - xt0) * u} ${tie + 10}Q${x} 450 ${x - sd * 2} 496`, p.curtainD, 2, op(0.6)); }
    o += S(T`M${xi - sd * 6} 70Q${xi - sd * 4} 220 ${xt1 + sd * 4} ${tie - 10}`, p.curtainL, 3, op(0.8));
    // the tie: a dusty sage band with a small bow
    o += R(Math.min(xt0, xt1) - 6, tie - 7, Math.abs(xt1 - xt0) + 12, 14, p.sage, OL(mix(p.sage, '#000000', 0.25), 2) + ' rx="6"');
    o += P(T`M${(xt0 + xt1) / 2} ${tie}L${(xt0 + xt1) / 2 - 14} ${tie + 20}L${(xt0 + xt1) / 2 - 2} ${tie + 22}Z`, p.sage, OL(mix(p.sage, '#000000', 0.25), 2));
  } else {
    // blown in: untied; the top hangs along the frame, the lower half billows INTO the room over the glass corner, hem lifted
    const xb = cx + sd * 84, hem = 446;
    const d = T`M${xo} 60L${xi} 60Q${xi + sd * 2} 210 ${xi - sd * 18} 280Q${xb + sd * 6} 352 ${xb} 410Q${xb - sd * 4} ${hem - 8} ${xb + sd * 14} ${hem}` +
      T`Q${(xb + xo) / 2} ${hem + 22} ${(xb + xo) / 2 + sd * 30} ${hem + 10}Q${xo - sd * 8} ${hem + 26} ${xo + sd * 10} ${hem + 44}Q${xo - sd * 8} 330 ${xo} 60Z`;
    o += P(d, p.curtain, OL(p.curtainD, 3) + op(0.92));
    for (const u of [0.3, 0.55, 0.8]) { const x0 = xo + (xi - xo) * u, x1 = xo + (xb - xo) * u; o += S(T`M${x0} 66Q${x0 + sd * 2} 250 ${x1 + sd * 4} ${hem - 4 + 24 * (1 - u)}`, p.curtainD, 2, op(0.6)); }
    o += S(T`M${xi - sd * 5} 70Q${xi - sd * 4} 210 ${xi - sd * 22} 280Q${xb + sd * 4} 340 ${xb - sd * 6} 400`, p.curtainL, 3.2, op(0.85));
    // the tie hangs loose on a little hook
    o += C(cx + sd * 214, 384, 4, p.brass, OL(p.brassD, 1.5)) + S(T`M${cx + sd * 214} 388Q${cx + sd * 220} 410 ${cx + sd * 212} 430`, p.sage, 6) + S(T`M${cx + sd * 214} 388Q${cx + sd * 206} 412 ${cx + sd * 216} 436`, mix(p.sage, '#000000', 0.12), 5);
  }
  return o;
}
function sconceAt(x, m) {
  const p = PAL[m], L = LIGHT[m];
  let o = '';
  if (L.lamp > 0) o += C(x, 262, 185, 'url(#lampGlow)', op(Math.min(1, L.lamp)));
  o += E(x, 318, 13, 20, p.brass, OL(p.brassD, 3));                                         // back plate
  o += S(T`M${x} 314Q${x} 284 ${x} 276`, p.brassD, 7) + S(T`M${x} 314Q${x} 284 ${x} 276`, p.brass, 4);   // arm
  o += R(x - 8, 268, 16, 10, p.brass, OL(p.brassD, 2.5) + ' rx="2"');
  // the tulip glass shade (warm when lit)
  const lit = L.lamp > 0.5, sf = lit ? '#FFF0C8' : p.shade;
  o += P(T`M${x - 30} 270Q${x - 34} 230 ${x - 22} 214L${x + 22} 214Q${x + 34} 230 ${x + 30} 270Z`, sf, OL(p.frameL, 3));
  o += P(T`M${x - 22} 216Q${x - 26} 236 ${x - 20} 262`, 'none', OL('#FFFFFF', 3) + op(0.7));
  if (L.lamp > 0) o += E(x, 268, 26, 5, '#FFE6A8', op(0.5 + 0.5 * Math.min(1, L.lamp)));
  return o;
}
function far(m) {
  const p = PAL[m], L = LIGHT[m], r = rng(5);
  const defs = lg('pl', [[0, p.plaster], [0.6, p.plaster], [1, p.plasterLo]], V) +
    rg('wash', [[0, L.wash, L.washA], [0.6, L.wash, L.washA * 0.35], [1, L.wash, 0]]) +
    rg('lampGlow', [[0, '#FFE2A0', 0.75], [0.35, '#FFD68C', 0.32], [1, '#FFD68C', 0]]) +
    lg('tl', [[0, p.tileHi], [1, p.tileLo]], V) +
    WIN.map((cx, i) => `<clipPath id="gl${i}">${P(T`M${cx - GLASS.r} 380L${cx + GLASS.r} 380L${cx + GLASS.r} ${GLASS.bot}L${cx - GLASS.r} ${GLASS.bot}Z`, '#000')}</clipPath>` +
      `<clipPath id="gs${i}">${P(archD(cx, GLASS.spring, GLASS.r, GLASS.bot), '#000')}</clipPath>`).join('');
  let o = '';
  // plaster with holes for the glass (evenodd), then a soft window-light wash
  o += P(T`M0 0L${W} 0L${W} 540L0 540Z` + WIN.map(cx => archD(cx, GLASS.spring, GLASS.r, GLASS.bot)).join(''), 'url(#pl)', ' fill-rule="evenodd"');
  // plaster speckles (subtle texture), never inside a window
  for (let i = 0; i < 70; i++) {
    const x = r() * W, y = 20 + r() * 500, inWin = WIN.some(cx => Math.abs(x - cx) < 200 && y > 40);
    if (inWin) continue;
    o += both(xx => E(xx, y, 2 + r() * 5, 1.4 + r() * 2, p.speck, op(0.35 + 0.2 * r())), x, 8);
  }
  // window light on the wall (the clip keeps the glass clear): a ring path so the glass stays transparent
  if (L.washA > 0) for (const cx of WIN) o += P(T`M${cx - 330} 0L${cx + 330} 0L${cx + 330} 540L${cx - 330} 540Z` + archD(cx, GLASS.spring, GLASS.r, GLASS.bot), 'url(#washF' + cx + ')', ' fill-rule="evenodd"');
  // the wainscot: chair rail + dusty sage subway tiles (bricks 60 × 28; 1200 / 60 = 20 → tileable)
  o += R(0, 544, W, 176, 'url(#tl)');
  let gr = '';
  for (let row = 0, y = 544; y < 720; row++, y += 28) {
    gr += T`M0 ${y}L${W} ${y}`;
    for (let x = row % 2 ? 30 : 0; x <= W; x += 60) gr += T`M${x} ${y}L${x} ${y + 28}`;
    for (let x = row % 2 ? 30 : 0; x < W; x += 60) if (r() < 0.3) o += R(x + 6, y + 5, 48 * (0.4 + 0.3 * r()), 4, p.tileHi, op(0.8) + ' rx="2"');
  }
  o += S(gr, p.grout, 2.2);
  o += R(0, 544, W, 10, '#000000', op(0.06));
  o += R(0, 526, W, 20, p.rail, OL(p.railD, 3)) + R(0, 529, W, 5, p.railL, op(0.8)) + R(0, 544, W, 4, p.railD, op(0.5));
  // windows, sconces between them, sunbeams
  WIN.forEach((cx, i) => { o += windowAt(cx, m, i); });
  // (the sunbeams are drawn by render.js over the room: RECIPE BEAMS)
  o += both(x => sconceAt(x, m), 0, 40) + sconceAt(600, m);
  const washDefs = WIN.map(cx => rg('washF' + cx, [[0, L.wash, L.washA], [0.55, L.wash, L.washA * 0.3], [1, L.wash, 0]], ` gradientUnits="userSpaceOnUse" cx="${cx}" cy="300" r="330"`)).join('');
  return svg(1200, 720, o, defs + washDefs, `kitchen back wall, mood ${m}; panes transparent (RECIPE PANES); sky ${SKY[m].map(s => s[1]).join(' ')}`);
}

// =====================================================================================================
// MID: the back counter line
// =====================================================================================================
function oven(x, m) {   // a brick dome bread oven, x = centre, base on the worktop
  const p = PAL[m], L = LIGHT[m], b = MID_WL - 4;
  let o = '';
  o += C(x, b - 70, 120, 'url(#ovenGlow)', op(L.oven));
  // dome
  o += P(T`M${x - 104} ${b}L${x - 104} ${b - 100}Q${x - 104} ${b - 176} ${x} ${b - 178}Q${x + 104} ${b - 176} ${x + 104} ${b - 100}L${x + 104} ${b}Z`, p.brick, OL(p.brickD, 4));
  // brick courses (clipped by drawing short dashes inside)
  let br = '';
  for (let row = 0; row < 7; row++) {
    const y = b - 16 - row * 22, half = row < 4 ? 100 : Math.sqrt(Math.max(0, 1 - Math.pow((row - 3) / 4.4, 2))) * 100;
    br += T`M${x - half} ${y}L${x + half} ${y}`;
    for (let k = -3; k <= 3; k++) { const bx = x + k * 30 + (row % 2 ? 15 : 0); if (Math.abs(bx - x) < half - 6) br += T`M${bx} ${y}L${bx} ${y - 22}`; }
  }
  o += S(br, p.mortar, 2.4, op(0.75));
  o += P(T`M${x - 86} ${b - 112}Q${x - 76} ${b - 160} ${x - 20} ${b - 168}`, 'none', OL(p.brickL, 6) + op(0.7));
  // the oven mouth: arch, dark inside, warm fire glow, a few logs
  o += P(archD(x, b - 54, 46, b), p.brickD) + P(archD(x, b - 54, 38, b), '#3E2C24');
  o += E(x, b - 14, 30, 22, 'url(#fire)', op(0.35 + 0.65 * L.oven));
  o += R(x - 24, b - 12, 48, 8, '#7A5236', ' rx="4"') + R(x - 18, b - 18, 36, 7, '#8E6242', ' rx="3.5"');
  o += P(T`M${x - 10} ${b - 18}Q${x - 4} ${b - 40} ${x + 2} ${b - 30}Q${x + 8} ${b - 44} ${x + 12} ${b - 18}Z`, '#FFC56E', op(0.4 + 0.5 * L.oven));
  o += R(x - 54, b - 8, 108, 10, p.brickL, OL(p.brickD, 3) + ' rx="3"');
  // a little chimney flue
  o += R(x - 16, b - 214, 32, 40, p.brick, OL(p.brickD, 3.5)) + R(x - 20, b - 220, 40, 10, p.brickL, OL(p.brickD, 3) + ' rx="3"');
  return o;
}
function jars(x, m) {
  const p = PAL[m], b = MID_WL - 4;
  const sprink = ['#E7B7B2', '#B9CBE0', '#EAD9A6', '#BFD6B8', '#D7C0DD'].map(c => mix(c, MOODTINT[m][0], MOODTINT[m][1]));
  let o = '';
  [[0, 34, 62], [44, 28, 46], [82, 30, 72]].forEach(([dx, w, h], i) => {
    const jx = x + dx, r = rng(40 + i);
    o += R(jx - w, b - h, 2 * w, h, p.glass, OL(p.glassD, 3) + ' rx="10"');
    // contents (muted sprinkles / sugar / flour), lower 60 %
    o += R(jx - w + 4, b - h * 0.6, 2 * w - 8, h * 0.6 - 4, i === 1 ? p.cream : mix(p.cream, sprink[i], 0.35), ' rx="6"');
    if (i !== 1) for (let k = 0; k < 14; k++) o += R(jx - w + 7 + r() * (2 * w - 16), b - h * 0.55 + r() * (h * 0.5 - 8), 5, 2.2, sprink[k % 5], ` rx="1" transform="rotate(${f(r() * 180)} ${f(jx)} ${f(b - h * 0.3)})"` + op(0.9));
    o += R(jx - w - 2, b - h - 12, 2 * w + 4, 14, i === 1 ? p.wood : p.cab, OL(i === 1 ? p.woodD : p.cabLine, 3) + ' rx="5"');
    o += R(jx - w + 6, b - h + 6, 6, h - 16, '#FFFFFF', op(0.5) + ' rx="3"');
  });
  return o;
}
function mixer(x, m) {   // a stand mixer: base, column, head, steel bowl
  const p = PAL[m], b = MID_WL - 4, body = p.cab, bd = p.cabLine;
  let o = '';
  o += R(x - 58, b - 16, 116, 16, body, OL(bd, 3.5) + ' rx="7"');
  o += P(T`M${x + 22} ${b - 14}L${x + 30} ${b - 118}Q${x + 32} ${b - 134} ${x + 48} ${b - 132}L${x + 52} ${b - 14}Z`, body, OL(bd, 3.5));
  o += P(T`M${x - 66} ${b - 120}Q${x - 70} ${b - 152} ${x - 30} ${b - 156}L${x + 48} ${b - 156}Q${x + 66} ${b - 152} ${x + 62} ${b - 124}L${x + 56} ${b - 110}L${x - 54} ${b - 106}Z`, body, OL(bd, 3.5));
  o += S(T`M${x - 50} ${b - 146}L${x + 40} ${b - 148}`, '#FFFFFF', 4, op(0.65));
  o += R(x - 20, b - 108, 6, 30, p.steelD, ' rx="2"');
  o += P(T`M${x - 52} ${b - 78}L${x + 14} ${b - 78}L${x + 6} ${b - 22}Q${x - 18} ${b - 14} ${x - 44} ${b - 22}Z`, p.steel, OL(p.steelD, 3));
  o += E(x - 19, b - 78, 33, 6, p.steelL, OL(p.steelD, 2.5)) + S(T`M${x - 40} ${b - 66}L${x - 34} ${b - 30}`, '#FFFFFF', 4, op(0.7));
  o += C(x + 40, b - 140, 5, p.sage, OL(bd, 2));
  return o;
}
function basket(x, m) {   // wicker basket with loaves
  const p = PAL[m], b = MID_WL - 4;
  let o = '';
  const loaf = (lx, ly, w, h, rot) => `<g transform="rotate(${rot} ${f(lx)} ${f(ly)})">` + E(lx, ly, w, h, p.bread, OL(p.breadD, 3)) +
    S(T`M${lx - w * 0.45} ${ly - h * 0.1}Q${lx - w * 0.35} ${ly - h * 0.7} ${lx - w * 0.2} ${ly - h * 0.2}M${lx - w * 0.1} ${ly - h * 0.1}Q${lx} ${ly - h * 0.75} ${lx + w * 0.15} ${ly - h * 0.2}M${lx + w * 0.25} ${ly}Q${lx + w * 0.35} ${ly - h * 0.6} ${lx + w * 0.5} ${ly - h * 0.1}`, p.breadL, 3.5) + `</g>`;
  o += loaf(x - 32, b - 60, 46, 22, -18) + loaf(x + 28, b - 64, 50, 24, 14) + E(x - 4, b - 72, 18, 32, p.bread, OL(p.breadD, 3) + ` transform="rotate(-8 ${f(x - 4)} ${f(b - 72)})"`);   // a baguette standing
  o += P(T`M${x - 80} ${b - 52}L${x + 80} ${b - 52}L${x + 66} ${b}L${x - 66} ${b}Z`, p.wicker, OL(p.wickerD, 3.5));
  let wv = '';
  for (let y = b - 42; y < b; y += 10) wv += T`M${x - 74 + (b - y) * 0.1} ${y}L${x + 74 - (b - y) * 0.1} ${y}`;
  for (let k = -7; k <= 7; k++) wv += T`M${x + k * 10} ${b - 50}L${x + k * 9} ${b - 2}`;
  o += S(wv, p.wickerD, 1.8, op(0.55)) + R(x - 84, b - 58, 168, 10, p.wicker, OL(p.wickerD, 3) + ' rx="5"');
  // a checked cloth corner (dusty slate + cream: never an answer colour)
  o += P(T`M${x + 40} ${b - 56}L${x + 78} ${b - 56}L${x + 64} ${b - 28}Z`, mix('#B9C3CF', MOODTINT[m][0], MOODTINT[m][1]), OL(p.frameL, 2));
  return o;
}
function rail(x0, x1, m) {   // a wooden utensil rail on the wall with hanging tools (wood / steel)
  const p = PAL[m], y = 70;
  let o = R(x0, y - 7, x1 - x0, 14, p.wood, OL(p.woodD, 3) + ' rx="7"') + C(x0 + 10, y, 5, p.woodD) + C(x1 - 10, y, 5, p.woodD);
  const hook = hx => S(T`M${hx} ${y + 4}L${hx} ${y + 16}Q${hx} ${y + 22} ${hx - 5} ${y + 20}`, p.steelD, 3);
  // whisk
  let hx = x0 + 40; o += hook(hx) + R(hx - 4, y + 18, 8, 40, p.woodL, OL(p.woodD, 2.5) + ' rx="4"');
  for (const k of [-1, -0.4, 0.4, 1]) o += S(T`M${hx} ${y + 58}Q${hx + k * 22} ${y + 92} ${hx} ${y + 112}`, p.steelD, 2.5);
  // ladle
  hx = x0 + 100; o += hook(hx) + S(T`M${hx} ${y + 20}L${hx} ${y + 92}`, p.steelD, 5) + S(T`M${hx} ${y + 20}L${hx} ${y + 92}`, p.steel, 2.5) + P(T`M${hx - 18} ${y + 92}Q${hx - 18} ${y + 116} ${hx} ${y + 116}Q${hx + 18} ${y + 116} ${hx + 18} ${y + 92}Z`, p.steel, OL(p.steelD, 2.5));
  // wooden spoon
  hx = x0 + 150; o += hook(hx) + S(T`M${hx} ${y + 20}L${hx} ${y + 86}`, p.woodD, 6) + S(T`M${hx} ${y + 20}L${hx} ${y + 86}`, p.wood, 3) + E(hx, y + 100, 11, 17, p.wood, OL(p.woodD, 2.5));
  // spatula
  hx = x0 + 200; o += hook(hx) + S(T`M${hx} ${y + 20}L${hx} ${y + 80}`, p.woodD, 6) + S(T`M${hx} ${y + 20}L${hx} ${y + 80}`, p.wood, 3) + R(hx - 13, y + 80, 26, 30, p.steel, OL(p.steelD, 2.5) + ' rx="4"');
  return o;
}
function canister(x, m) {   // flour canister + a rolling pin
  const p = PAL[m], b = MID_WL - 4;
  let o = R(x - 30, b - 70, 60, 70, p.cream, OL(p.cabLine, 3) + ' rx="8"') + R(x - 33, b - 82, 66, 14, p.sage, OL(mix(p.sage, '#000000', 0.25), 3) + ' rx="6"') + C(x, b - 88, 6, p.sage, OL(mix(p.sage, '#000000', 0.25), 2.5));
  o += P(T`M${x - 10} ${b - 50}Q${x} ${b - 62} ${x + 10} ${b - 50}Q${x} ${b - 30} ${x - 10} ${b - 50}Z`, p.wood, op(0.6));   // a wheat stamp
  o += R(x + 44, b - 16, 96, 14, p.woodL, OL(p.woodD, 3) + ' rx="7"') + R(x + 34, b - 13, 14, 8, p.wood, OL(p.woodD, 2.5) + ' rx="4"') + R(x + 136, b - 13, 14, 8, p.wood, OL(p.woodD, 2.5) + ' rx="4"');
  return o;
}
function sink(x, m) {   // a white enamel farmhouse sink set in the worktop, a brass gooseneck tap, a dish rack, soap (rainbow: bubbles)
  const p = PAL[m], b = MID_WL - 4;
  let o = '';
  // the tap behind the sink: base, gooseneck, spout; two little cross handles
  const tx = x + 6;
  o += R(tx - 14, b - 30, 28, 14, p.brass, OL(p.brassD, 2.5) + ' rx="5"');
  o += S(T`M${tx} ${b - 28}L${tx} ${b - 112}Q${tx} ${b - 140} ${tx - 26} ${b - 140}Q${tx - 50} ${b - 140} ${tx - 50} ${b - 112}L${tx - 50} ${b - 98}`, p.brassD, 11);
  o += S(T`M${tx} ${b - 28}L${tx} ${b - 112}Q${tx} ${b - 140} ${tx - 26} ${b - 140}Q${tx - 50} ${b - 140} ${tx - 50} ${b - 112}L${tx - 50} ${b - 98}`, p.brass, 6.5);
  o += S(T`M${tx - 3} ${b - 40}L${tx - 3} ${b - 110}`, '#FFFFFF', 2, op(0.5)) + R(tx - 56, b - 100, 12, 8, p.brassD, ' rx="3"');
  for (const dx of [-30, 30]) o += R(tx + dx - 3, b - 40, 6, 14, p.brass, OL(p.brassD, 2) + ' rx="2"') + R(tx + dx - 12, b - 46, 24, 7, p.brass, OL(p.brassD, 2) + ' rx="3.5"') + C(tx + dx, b - 42.5, 3, p.cream);
  // the dish rack with plates standing (left)
  const rx = x - 74;
  for (let k = 0; k < 4; k++) o += E(rx - 18 + k * 12, b - 46, 6, 32, k % 2 ? p.cream : mix(p.cream, p.sage, 0.15), OL(p.frameL, 2.5));
  for (let k = 0; k < 4; k++) o += E(rx - 18 + k * 12, b - 46, 3, 22, 'none', OL(p.sage, 2) + op(0.8));
  o += R(rx - 34, b - 22, 66, 8, p.steel, OL(p.steelD, 2) + ' rx="3"') + S(T`M${rx - 30} ${b - 14}L${rx - 30} ${b - 4}M${rx + 28} ${b - 14}L${rx + 28} ${b - 4}`, p.steelD, 3);
  // soap bottle (pale lavender) + a sponge (peach) on the right
  const sx = x + 74;
  o += R(sx - 12, b - 44, 24, 40, mix('#CBBBDB', MOODTINT[m][0], MOODTINT[m][1]), OL(mix('#9C89B0', MOODTINT[m][0], MOODTINT[m][1]), 2.5) + ' rx="7"') +
    R(sx - 4, b - 56, 8, 13, p.cream, OL(p.frameL, 2)) + S(T`M${sx} ${b - 56}L${sx + 12} ${b - 60}`, p.frameL, 3) + R(sx - 6, b - 36, 4, 22, '#FFFFFF', op(0.55) + ' rx="2"');
  o += R(sx + 18, b - 16, 30, 14, mix('#F2C9A8', MOODTINT[m][0], MOODTINT[m][1]), OL(mix('#C99A78', MOODTINT[m][0], MOODTINT[m][1]), 2) + ' rx="4"');
  // the sink: an enamel apron rising a little above the worktop, a rounded rim, the dark basin opening seen from above
  o += R(x - 108, b - 26, 216, 34, p.enamel, OL(p.enamelD, 3) + ' rx="8"');
  o += R(x - 98, b - 22, 196, 8, mix(p.enamelD, '#7D8A96', 0.25), ' rx="4"') + R(x - 94, b - 14, 188, 3, '#FFFFFF', op(0.8) + ' rx="1.5"');
  o += S(T`M${x - 96} ${b}L${x + 96} ${b}`, p.enamelD, 2, op(0.6));
  if (m === 'rainbow') {   // soap bubbles rising from the sink (the live ones are world.fireflies)
    for (const [dx, dy, r] of [[-30, -44, 9], [-8, -70, 13], [22, -54, 7], [40, -96, 10], [-34, -110, 6], [8, -128, 8]]) {
      o += C(x + dx, b + dy, r, '#FFFFFF', op(0.16) + OL('#FFFFFF', 1.6)) + S(arc(x + dx, b + dy, r * 0.72, 200 * D2R, 290 * D2R), '#F7C6D6', 1.6, op(0.8)) +
        S(arc(x + dx, b + dy, r * 0.72, 20 * D2R, 100 * D2R), '#BFE0F2', 1.6, op(0.8)) + C(x + dx - r * 0.35, b + dy - r * 0.4, r * 0.18, '#FFFFFF');
    }
  }
  return o;
}
function mid(m) {
  const p = PAL[m], L = LIGHT[m];
  const defs = rg('ovenGlow', [[0, '#FFC772', 0.55], [0.4, '#FFB866', 0.2], [1, '#FFB866', 0]]) + rg('fire', [[0, '#FFE2A0', 1], [0.5, '#FFAF5E', 0.85], [1, '#E07A3E', 0]]) +
    lg('cabF', [[0, p.cabL], [0.25, p.cab], [1, p.cabD]], V);
  let o = '';
  // the back counter: cabinet face with door lines + knobs (period 150 → tileable), the worktop strip on top
  o += R(0, MID_WL + 2, W, 300 - MID_WL - 2, 'url(#cabF)');
  let dl = ''; for (let x = 0; x <= W; x += 150) dl += T`M${x} ${MID_WL + 8}L${x} 300`;
  o += S(dl, p.cabLine, 3);
  for (let x = 0; x < W; x += 150) { o += R(x + 12, MID_WL + 16, 126, 60, 'none', OL(p.cabLine, 2) + op(0.7) + ' rx="6"'); o += C(x + 75, MID_WL + 24, 4, p.brass, OL(p.brassD, 1.5)); }
  o += R(0, MID_WL - 6, W, 12, p.worktop, OL(p.worktopD, 3)) + R(0, MID_WL - 5, W, 3, '#FFFFFF', op(0.6));
  o += R(0, MID_WL + 6, W, 6, '#000000', op(0.08));
  // things on it (none crosses the seam)
  o += oven(150, m) + jars(285, m) + sink(SINK_X, m) + basket(750, m) + rail(800, 1050, m) + canister(880, m) + mixer(1110, m);
  // contact shadows
  for (const [x, w] of [[150, 110], [325, 90], [SINK_X, 120], [750, 76], [880, 34], [970, 56], [1100, 60]]) o += E(x, MID_WL - 3, w, 3, '#000000', op(0.08));
  return svg(1200, 300, o, defs, `kitchen back counter, mood ${m}; worktop line ${MID_WL}`);
}

// =====================================================================================================
// GROUND: the front butcher-block counter
// =====================================================================================================
function ground(m) {
  const p = PAL[m], r = rng(9);
  const defs = lg('pn', [[0, p.panelL], [0.3, p.panel], [1, p.panelD]], V) + lg('lp', [[0, p.lipHi], [0.45, p.lip], [1, p.lipLo]], V) +
    rg('fl', [[0, '#FFFFFF', 0.75], [0.6, '#FFFFFF', 0.35], [1, '#FFFFFF', 0]]);
  let o = '';
  // a soft shadow on whatever is behind, then the back edge
  o += R(0, 20, W, 12, '#000000', op(0.1));
  o += R(0, 24, W, 10, p.mapleBack, ' rx="2"');
  // the maple top: horizontal strips (butcher block), staggered joints (period 1200), grain lines
  const rows = [[32, 22], [54, 24], [78, 24], [102, 24], [126, 26]];
  rows.forEach(([y, h], i) => {
    o += R(0, y, W, h, i % 2 ? p.mapleAlt : p.maple);
    let j = '', gr = '';
    const step = [240, 300, 200, 400, 240][i], off = [0, 120, 60, 200, 150][i];
    for (let x = off; x < W + off; x += step) { j += T`M${x % W} ${y + 2}L${x % W} ${y + h - 2}`; if (x % W === 0) j += T`M${W} ${y + 2}L${W} ${y + h - 2}`; }
    for (let k = 0; k < 9; k++) { const gx = r() * W, gl = 60 + r() * 120, gy = y + 5 + r() * (h - 10); gr += gx + gl > W ? T`M${gx} ${gy}L${W} ${gy}M0 ${gy}L${gx + gl - W} ${gy}` : T`M${gx} ${gy}L${gx + gl} ${gy}`; }
    o += S(gr, p.mapleGrain, 1.6, op(0.55)) + S(j, p.mapleJoint, 2) + R(0, y, W, 1.5, '#FFFFFF', op(0.25));
  });
  // flour dustings + a few crumbs
  for (const [x, y, w] of [[260, 70, 70], [560, 118, 52], [880, 60, 60], [1130, 104, 80]]) {
    o += both(xx => E(xx, y, w, w * 0.32, 'url(#fl)'), x, w);
    for (let k = 0; k < 8; k++) { const dx = (r() - 0.5) * w * 1.4, dy = (r() - 0.5) * w * 0.4; o += both(xx => C(xx + dx, y + dy, 1.4 + r() * 1.6, '#FFFFFF', op(0.8)), x, w); }
  }
  for (let k = 0; k < 10; k++) o += C(r() * 1160 + 20, 40 + r() * 100, 1.8 + r() * 1.2, p.breadD, op(0.5));
  // a rolling pin lying on the top
  o += R(640, 72, 150, 20, p.woodL, OL(p.woodD, 3) + ' rx="10"') + R(622, 76, 22, 12, p.wood, OL(p.woodD, 2.5) + ' rx="6"') + R(786, 76, 22, 12, p.wood, OL(p.woodD, 2.5) + ' rx="6"') + R(652, 76, 120, 4, '#FFFFFF', op(0.5) + ' rx="2"');
  o += E(715, 96, 92, 4, '#000000', op(0.08));
  // the rounded front lip
  o += R(0, 148, W, 26, 'url(#lp)') + R(0, 150, W, 3, '#FFFFFF', op(0.45)) + R(0, 172, W, 3, p.lipLo);
  // the cream painted front panel: framed panels (period 300) + a shadow under the lip
  o += R(0, 175, W, 85, 'url(#pn)') + R(0, 175, W, 8, '#000000', op(0.1));
  for (let x = 0; x < W; x += 300) { o += R(x + 18, 192, 264, 56, 'none', OL(p.panelLine, 3) + ' rx="8"') + R(x + 22, 196, 256, 4, '#FFFFFF', op(0.45) + ' rx="2"'); o += R(x - 3, 175, 6, 85, p.panelD); }
  o += R(W - 3, 175, 6, 85, p.panelD);
  return svg(1200, 260, o, defs, `kitchen front counter, mood ${m}; back edge ${GROUND_LINE}, lip ${GROUND_LIP}; bottom fill ${GROUND_BOTTOM[m]}`);
}

// =====================================================================================================
// SUN, CLOUDS, RAINBOW
// =====================================================================================================
function sun() {
  const d = rg('h', [[0, '#FFF8E2', 0.9], [0.45, '#FFF4DA', 0.4], [1, '#FFF4DA', 0]]);
  let rays = '';
  for (let k = 0; k < 12; k++) { const a = k * 30 * D2R; rays += S(T`M${100 + 56 * Math.cos(a)} ${100 + 56 * Math.sin(a)}L${100 + (k % 2 ? 66 : 72) * Math.cos(a)} ${100 + (k % 2 ? 66 : 72) * Math.sin(a)}`, '#FFF1C8', 5, ' opacity="0.8"'); }
  return svg(200, 200, C(100, 100, 98, 'url(#h)') + rays + C(100, 100, 46, '#FFF0C4', OL('#F0D8A4', 4)) + C(100, 100, 38, '#FFF9E6') + E(86, 84, 13, 8, '#FFFFFF', ' opacity="0.85" transform="rotate(-35 86 84)"'), d);
}
function cloud(type) {
  const blobs = type === 'a' ? [[66, 92, 34], [114, 70, 46], [170, 62, 44], [214, 82, 36], [250, 98, 26], [38, 104, 22]] : [[58, 94, 26], [98, 78, 34], [146, 72, 40], [194, 84, 32], [234, 98, 24], [34, 106, 18]];
  const sh = '#E2E2EA', ol = '#D2D2DE';
  const base = 'M22 104Q22 126 46 126L258 126Q280 126 278 106L272 96L26 96Z';
  let o = P(base, sh, OL(ol, 3));
  for (const [x, y, r] of blobs) o += C(x, y, r, sh, OL(ol, 3));
  o += P(base, sh);
  for (const [x, y, r] of blobs) o += C(x, y, r, sh);
  for (const [x, y, r] of blobs) o += C(x - r * 0.1, y - r * 0.13, r * 0.85, '#FFFFFF');
  o += P('M32 104Q36 114 52 114L248 114Q266 114 268 104Z', '#FFFFFF');
  o += E(type === 'a' ? 104 : 90, type === 'a' ? 50 : 60, 16, 7, '#FFFFFF') + S(arc(type === 'a' ? 160 : 140, type === 'a' ? 55 : 66, 34, 205 * D2R, 255 * D2R), '#FFFFFF', 3);
  return svg(300, 140, o);
}
function rainbow() {   // the celebration rainbow: soft pastel bands, a little cloud puff at each foot (0 0 600 300)
  const bands = ['#F4A9B6', '#F8C9A2', '#F6E2A4', '#C0E2BE', '#AACFEE', '#C8B9EC'];
  const cx = 300, cy = 286, r0 = 262, bw = 18;
  let o = S(arc(cx, cy, r0 + 2, Math.PI, 2 * Math.PI), '#FFFFFF', 6, ' opacity="0.8"');
  bands.forEach((col, i) => { o += S(arc(cx, cy, r0 - bw * (i + 0.5), Math.PI, 2 * Math.PI), col, bw + 0.8); });
  o += S(arc(cx, cy, r0 - bw * 6 - 2, Math.PI, 2 * Math.PI), '#FFFFFF', 4, ' opacity="0.7"');
  const foot = fx => { let s = ''; for (const [x, y, r] of [[fx - 34, 270, 20], [fx - 4, 260, 27], [fx + 28, 270, 20]]) s += C(x, y, r, '#EDEAF3', OL('#D3CEDF', 2)); for (const [x, y, r] of [[fx - 34, 270, 20], [fx - 4, 260, 27], [fx + 28, 270, 20]]) s += C(x - r * 0.1, y - r * 0.12, r * 0.82, '#FFFFFF'); return s + P(star4(fx + 40, 236, 7), '#FFFFFF'); };
  o += foot(cx - (r0 - bw * 3)) + foot(cx + (r0 - bw * 3));
  return svg(600, 300, o);
}

// =====================================================================================================
// PARTICLES (0 0 32 32; mist 0 0 64 32). Mostly white / pale so the renderer's tint works.
// =====================================================================================================
function particles() {
  const out = {};
  // mist → a steam wisp: a soft S-curl rising (white, fading at both ends)
  out.mist = svg(64, 32, S('M6 26Q16 26 20 18T34 10T52 8T62 4', 'url(#m)', 9) + S('M8 26Q17 25 21 18T35 10', '#FFFFFF', 3.4, op(0.55)) + C(52, 9, 5, '#FFFFFF', op(0.3)),
    lg('m', [[0, '#FFFFFF', 0], [0.3, '#FFFFFF', 0.55], [0.75, '#FFFFFF', 0.4], [1, '#FFFFFF', 0]], ' x1="0" y1="0" x2="1" y2="0"'));
  // mote → a flour mote floating in a sunbeam (pale gold glow, cream core; tintable)
  out.mote = svg(32, 32, C(16, 16, 15, 'url(#m)') + C(16, 16, 3, '#FFFBEE', op(0.95)), rg('m', [[0, '#FFF1CF', 0.85], [0.4, '#FFEBC0', 0.3], [1, '#FFEBC0', 0]]));
  out.sparkle = svg(32, 32, C(16, 16, 15, 'url(#k)') + P(star4(16, 16, 15, 0.12), '#FFFFFF') + P(star4(16, 16, 8, 0.14), '#FFFFFF') + C(16, 16, 2.4, '#FFFFFF'),
    rg('k', [[0, '#FFF6E2', 0.65], [1, '#FFF6E2', 0]]));
  out.star = svg(32, 32, C(16, 16, 15, 'url(#t)') + P(star5(16, 17, 12, 0.48), '#FFF6D8', OL('#EED9A0', 1.2)) + C(14, 14, 2.4, '#FFFFFF'),
    rg('t', [[0, '#FFF6DA', 0.5], [1, '#FFF6DA', 0]]));
  // glint → a warm sun glint (sunny: on the glass / pots)
  out.glint = svg(32, 32, C(14, 16, 13, 'url(#g)') + P(star4(14, 16, 12, 0.1), '#FFFFFF') + P(star4(14, 16, 6, 0.12), '#FFFDF2') +
    P(star4(25, 7, 4.5, 0.14), '#FFFFFF', ' opacity="0.9"') + C(14, 16, 1.8, '#FFFFFF'),
    rg('g', [[0, '#FFF3C8', 0.7], [0.5, '#FFF3C8', 0.22], [1, '#FFF3C8', 0]]));
  // drift → a drifting flour wisp (moves → right)
  out.drift = svg(32, 32, P('M2 18Q10 13 20 13.5L20 21.5Q10 22 2 18Z', 'url(#d)') + C(22, 17.5, 6.2, '#EEE8DE') + C(26.5, 16.5, 4.2, '#EEE8DE') +
    C(21.4, 16.6, 5.2, '#FFFFFF') + C(26, 15.8, 3.4, '#FFFFFF') + C(10, 15.5, 1.4, '#FFFFFF', ' opacity="0.8"') + C(6, 20, 1.1, '#FFFFFF', ' opacity="0.7"'),
    lg('d', [[0, '#FFFFFF', 0], [1, '#FFFFFF', 0.85]], ' x1="0" y1="0" x2="1" y2="0"'));
  // flake → a sugar crystal sparkle (harmless)
  out.flake = svg(32, 32, C(16, 16, 15, 'url(#f)') + P(poly([[16, 6], [24, 14], [20, 25], [11, 24], [8, 13]]), '#FFFFFF', OL('#E4D9C6', 1.4)) + P(poly([[16, 6], [24, 14], [16, 15]]), '#FFF8EC'),
    rg('f', [[0, '#FFFFFF', 0.45], [1, '#FFFFFF', 0]]));
  // drop → a rain streak on / behind the glass (vertical, the weather rotates it by the wind; drawn only inside the panes)
  out.drop = svg(32, 32, P('M16 1Q16.6 14 18.4 24Q18.8 29 16 29.6Q13.2 29 13.6 24Q15.4 14 16 1Z', 'url(#r)', OL('#9DB5CB', 0.9)) + E(15.2, 25, 1, 1.8, '#FFFFFF', op(0.9)),
    lg('r', [[0, '#EAF3FB', 0], [0.5, '#EAF3FB', 0.7], [1, '#F4F9FD']], V));
  // drip → a water bead sliding down the glass with a faint wet trail above it (rain, pane)
  out.drip = svg(32, 32, P('M14.6 1L17.4 1L18 19L14 19Z', 'url(#t)') + C(16, 23, 6.4, '#EEF5FB', op(0.85) + OL('#93A9BF', 1.1)) +
    E(16, 25.6, 4.2, 2.2, '#C9D7E5', op(0.7)) + C(13.8, 20.6, 1.9, '#FFFFFF') + C(18.6, 25, 0.9, '#FFFFFF', op(0.8)),
    lg('t', [[0, '#FFFFFF', 0], [1, '#FFFFFF', 0.55]], V));
  // splash → a little flour splash (the landing-clatter puff)
  out.splash = svg(32, 32, E(16, 25, 12.5, 4.2, '#FFFFFF', op(0.6)) + S('M8.5 22Q7 16 5 13M23.5 22Q25 16 27 13M16 21Q16 14 16 10', '#FFFFFF', 2, op(0.85)) +
    C(4.6, 11.4, 2.2, '#FFFFFF', OL('#E0D6C6', 0.8)) + C(27.4, 11.4, 2.2, '#FFFFFF', OL('#E0D6C6', 0.8)) + C(16, 7.6, 2.5, '#FFFFFF', OL('#E0D6C6', 0.8)));
  // firefly → a tiny 5-point twinkle star with a pale-gold glow (harmless; the soap bubbles are drawn by DrumArt.drawFirefly)
  out.firefly = svg(32, 32, C(16, 16, 15, 'url(#ff)') + P(star5(16, 16.6, 8.5, 0.46), '#FFF6CF', OL('#F2DC92', 1)) + C(16, 16, 2.2, '#FFFFFA'),
    rg('ff', [[0, '#FFF3B0', 0.85], [0.4, '#FFF3B0', 0.32], [1, '#FFF3B0', 0]]));
  // ember → a warm crumb with a soft glow (harmless)
  out.ember = svg(32, 32, C(16, 16, 15, 'url(#e)') + P(poly([[11, 19], [14, 11], [21, 12], [22, 19], [16, 22]]), '#E9C090', OL('#B98856', 1.2)) + P(poly([[14, 11], [21, 12], [17, 15]]), '#F6DDB6'),
    rg('e', [[0, '#FFE2B0', 0.6], [0.5, '#FFE2B0', 0.2], [1, '#FFE2B0', 0]]));
  // leaf → a small green-gold leaf blown in through the window (breezy; tumbles: drawn rotated by the weather)
  out.leaf = svg(32, 32, `<g transform="rotate(-30 16 16)">` + P('M16 3Q26 9 24.5 18Q23 26 16 29Q9 26 7.5 18Q6 9 16 3Z', 'url(#lf)', OL('#6F8F4A', 1.5)) +
    P('M16 3Q26 9 24.5 18Q23 26 16 29Q21.5 18 16 3Z', '#7E9E52', op(0.35)) + S('M16 5L16 30', '#6F8F4A', 1.3) +
    S('M16 12L11.5 9M16 17L10.5 14M16 22L11 19.5M16 12L20.5 9M16 17L21.5 14M16 22L21 19.5', '#6F8F4A', 0.9, op(0.7)) + `</g>`,
    lg('lf', [[0, '#C9CF6E'], [0.55, '#A6C46E'], [1, '#8DB466']], ' x1="0" y1="0" x2="0" y2="1"'));
  out.butterfly = svg(32, 32, P('M15.5 15Q8 4 3.5 8Q1 13 7 16Q2 21 6.5 25Q11 27 15.5 18Z', '#F3EADF', OL('#BCAE9C', 1.4)) +
    P('M16.5 15Q24 4 28.5 8Q31 13 25 16Q30 21 25.5 25Q21 27 16.5 18Z', '#EDE2D4', OL('#BCAE9C', 1.4)) +
    C(7.5, 11, 2.2, '#F4DDE6') + C(24.5, 11, 2.2, '#F4DDE6') + R(15, 10, 2, 13, '#7A6E62', ' rx="1"') + S('M15.6 10.5Q14 7 12.5 6M16.4 10.5Q18 7 19.5 6', '#7A6E62', 1));
  out.dot = svg(32, 32, C(16, 16, 13, '#FFFFFF') + P('M3 16a13 13 0 1 0 26 0a13 13 0 1 0 -26 0ZM3.6 14.8a11.2 11.2 0 1 0 22.4 0a11.2 11.2 0 1 0 -22.4 0Z', '#DADADA', ' fill-rule="evenodd"') + E(11.5, 11, 4.2, 2.8, '#FFFFFF', ' transform="rotate(-35 11.5 11)"'));
  out.confetti_a = svg(32, 32, `<g transform="rotate(18 16 16)"><rect x="8" y="11" width="16" height="10" rx="2.5" fill="#FFFFFF"/><rect x="8" y="16.5" width="16" height="4.5" rx="2" fill="#D8D8D8"/></g>`);
  out.confetti_b = svg(32, 32, S('M5 21Q9 11 13 19T21 17T27 11', '#DADADA', 4.6) + S('M5 20.3Q9 10.3 13 18.3T21 16.3T27 10.3', '#FFFFFF', 2.6));
  // dust → a FLOUR PUFF (white with a warm cream underside; tintable) + a few flour specks
  out.dust = svg(32, 32, C(11, 19, 7.5, '#EFE6D8') + C(17, 14, 9, '#EFE6D8') + C(23, 19.5, 6.5, '#EFE6D8') + R(5, 19, 23, 7.5, '#EFE6D8', ' rx="3.7"') +
    C(10.2, 18, 6, '#FFFFFF') + C(16.2, 12.8, 7.4, '#FFFFFF') + C(22.4, 18.5, 5, '#FFFFFF') + C(5, 9, 1.6, '#FFFFFF') + C(27, 8, 1.3, '#FFFFFF') + C(23, 4, 1.1, '#FFFFFF') + C(9, 4, 1, '#FFFFFF'));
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
  wr(env, 'sun', sun()); wr(env, 'cloud_a', cloud('a')); wr(env, 'cloud_b', cloud('b')); wr(env, 'rainbow', rainbow());
  try { fs.unlinkSync(path.join(env, 'moon.svg')); } catch (e) { /* already gone */ }   // no night in the kitchen band
  const ps = particles();
  for (const k of Object.keys(ps)) wr(par, k, ps[k]);
  console.log('wrote env (' + MOODS.length * 3 + ' layers + sun, clouds, rainbow) and particles: ' + Object.keys(ps).join(', '));
}
module.exports = { MOODS, SKY, WALL, GROUND_BOTTOM, MID_WL, GROUND_LINE, GROUND_LIP, SINK_X, WIN, GLASS, PAL, TOWN, LIGHT };
if (require.main === module) main();
