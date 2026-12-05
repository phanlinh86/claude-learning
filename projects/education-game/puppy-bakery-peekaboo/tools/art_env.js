// Pudi's Peekaboo Bakery: BAKERY KITCHEN environment + particle art generator (100 % original, hand-laid flat SVG; DESIGN §0.7).
// Writes game/assets/default/env/{far,mid,ground}_{morning,noon,sunset,night}.svg, env/{sun,moon,cloud_a,cloud_b,rainbow}.svg
// and game/assets/default/particles/*.svg (dust = flour puff, mote = warm dust mote, mist = steam wisp, sparkle, star, dot,
// note, confetti_a/b, firefly = twinkle star; glint, drift, flake, drop, splash, ember, leaf, butterfly kept harmless).
// Usage: node tools/art_env.js        Preview scenes + seam proof + recipe: node tools/env_scenes.js
//
// Tiling: every layer is 1200 wide. Every shape that crosses x = 0 / 1200 is drawn twice (`both`) and repeating patterns use
// periods that divide 1200, so both edges match pixel for pixel (docs/art/env_seams.png).
// Colour rule: calm, warm and DESATURATED (plaster, cream, maple, dusty sage tiles) so the answer colours on the cookies pop.
//
// Layer anchors (env_scenes.js / render.js envLayout() has the screen maths):
//   far    0 0 1200 720 : the back wall. Plaster with two big ARCHED WINDOWS per tile (window centres x 300 / 900) whose glass is
//                         TRANSPARENT (render.js RECIPE PANES: glass x cx ± 146, arch spring y 246 (r 146, top y 100), bottom
//                         y 478); inside the glass bottoms an opaque town roofline (y ≈ 392…478). Wall sconces between the windows
//                         (x 0 / 600), a wooden chair rail at y 528…544, dusty sage subway tiles below. Opaque everywhere else.
//   mid    0 0 1200 300 : the back counter: its worktop line MID_WL = 250 (things stand on it), cream cabinet face below; a brick
//                         bread oven, jars, a stand mixer, a bread basket, a utensil rail, herbs, a cake stand. Transparent above.
//   ground 0 0 1200 260 : the front butcher-block counter: transparent 0…22, its back edge GROUND_LINE = 30, maple top surface
//                         30…150 (Pudi + the bell stand on it), the rounded front lip GROUND_LIP 150…172, a cream painted front
//                         panel 172…260 (render fills GROUND_BOTTOM below the tile).
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const W = 1200;
const MOODS = ['morning', 'noon', 'sunset', 'night'];
const MID_WL = 250, GROUND_LINE = 30, GROUND_LIP = 150;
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
// sky inside the window panes, top → bottom of the glass (render.js SKY copies this)
const SKY = {
  morning: [[0, '#F4C3CF'], [0.55, '#FBDCD6'], [1, '#FFEEDC']],
  noon: [[0, '#86C7EE'], [0.6, '#BFE3F7'], [1, '#E4F5FC']],
  sunset: [[0, '#B98AC0'], [0.5, '#F2A992'], [1, '#FFD7A6']],
  night: [[0, '#18204A'], [0.6, '#2B3568'], [1, '#3D4A86']],
};
// base kitchen colours (noon); every mood is this mixed toward MOODTINT[m] (night: a warm lamp-lit dimming)
const BASE = {
  plaster: '#F1E2CB', plasterLo: '#EAD7BD', speck: '#DCC6A8', reveal: '#E0C9AB', revealD: '#CDB290',
  frame: '#FAF4E9', frameD: '#E0D3BD', frameL: '#B9A687',
  rail: '#C9A47C', railD: '#9E7B57', railL: '#E3C7A2',
  tile: '#D3DDD6', tileHi: '#E3EAE4', tileLo: '#C2CEC6', grout: '#B3C1B9',
  brick: '#D2A891', brickD: '#B68A74', brickL: '#E4C2AE', mortar: '#EADBC8',
  cab: '#EFE4D0', cabD: '#D6C6AA', cabL: '#FAF3E6', cabLine: '#C2AE8D', worktop: '#E6DCCB', worktopD: '#C9BBA3',
  maple: '#E4CBA5', mapleAlt: '#DDC197', mapleGrain: '#C9A97F', mapleJoint: '#BE9C72', mapleBack: '#A98A69',
  lip: '#D7B68C', lipHi: '#F0DCBC', lipLo: '#AE8C64',
  panel: '#EEE2CB', panelD: '#D8C7AA', panelL: '#FAF2E3', panelLine: '#C9B48F',
  steel: '#D9DEE2', steelD: '#A9B1B9', steelL: '#F4F6F8', wood: '#D2AE84', woodD: '#9E7A56', woodL: '#EBD2B0',
  wicker: '#D3B07E', wickerD: '#A98352', bread: '#DDA66C', breadD: '#B37C46', breadL: '#F0CB98',
  herb: '#9DB58F', herbD: '#748E68', terra: '#CF9A7E', terraD: '#A97A61', sage: '#B9C7B0',
  glass: '#E6EEF0', glassD: '#B9C8CE', cream: '#FBF6EC', brass: '#CDB07A', brassD: '#9F8352', shade: '#F6EEDD',
};
const MOODTINT = { morning: ['#F3C4BC', 0.07], noon: ['#FFFFFF', 0], sunset: ['#F0A35C', 0.13], night: ['#4E3628', 0.2] };
const PAL = Object.fromEntries(MOODS.map(m => [m, Object.fromEntries(Object.entries(BASE).map(([k, c]) => [k, mix(c, MOODTINT[m][0], MOODTINT[m][1])]))]));
// per mood light: wash = soft window light on the plaster; lamp = the sconce glow (night strongest); oven = the oven mouth glow
const LIGHT = {
  morning: { wash: '#FFE4D8', washA: 0.5, lamp: 0.18, oven: 0.45, beams: 0.0 },
  noon: { wash: '#FFF6DA', washA: 0.55, lamp: 0.0, oven: 0.4, beams: 0.13 },
  sunset: { wash: '#FFCF98', washA: 0.5, lamp: 0.35, oven: 0.6, beams: 0.1 },
  night: { wash: '#FFD28E', washA: 0.0, lamp: 1, oven: 0.9, beams: 0 },
};
// the little town seen through the window bottoms (opaque, in the far SVG)
const TOWN = {
  morning: { far: '#D9C3CE', roof: ['#C8A5B2', '#B99CB0', '#CDAFA8'], wall: ['#EAD6D8', '#E3CFD6', '#EFDCD4'], win: '#F6E8E6', tree: ['#B8C4B2', '#A9B7A6'], lit: 0 },
  noon: { far: '#C9DCE6', roof: ['#C99A86', '#9AA9BC', '#C2A27F'], wall: ['#F3E8DA', '#EDE4D6', '#F5EDE0'], win: '#CFE0EA', tree: ['#A3BE98', '#91AE88'], lit: 0 },
  sunset: { far: '#D9A7A6', roof: ['#AC7C8A', '#9A7186', '#B98A84'], wall: ['#D9AFA4', '#CFA6A4', '#E0B9A6'], win: '#FFDDA8', tree: ['#9E8E7C', '#8E8072'], lit: 0.35 },
  night: { far: '#2C3466', roof: ['#262C57', '#2E3462', '#232850'], wall: ['#353C6C', '#3A4172', '#323866'], win: '#FFD98A', tree: ['#25304F', '#1F2946'], lit: 1 },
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
  // mullions: centre bar, the spring-line bar, a lower bar and two arch spokes
  const bar = (d) => S(d, p.frameL, 15) + S(d, p.frame, 10);
  o += bar(T`M${cx} ${G.top + 4}L${cx} ${G.bot}`) + bar(T`M${cx - G.r} ${G.spring}L${cx + G.r} ${G.spring}`) + bar(T`M${cx - G.r} 368L${cx + G.r} 368`);
  o += bar(T`M${cx} ${G.spring}L${cx - G.r * 0.707} ${G.spring - G.r * 0.707}`) + bar(T`M${cx} ${G.spring}L${cx + G.r * 0.707} ${G.spring - G.r * 0.707}`);
  o += C(cx, G.spring, 9, p.frame, OL(p.frameL, 2.5));
  // glass sheen (soft diagonal light streaks; night: very faint)
  const sh = m === 'night' ? 0.05 : 0.14;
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
  return o;
}
function sconceAt(x, m) {
  const p = PAL[m], L = LIGHT[m];
  let o = '';
  if (L.lamp > 0) o += C(x, 252, 150, 'url(#lampGlow)', op(Math.min(1, L.lamp)));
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
  // windows, sconces between them, noon sunbeams
  WIN.forEach((cx, i) => { o += windowAt(cx, m, i); });
  if (L.beams > 0) for (const cx of WIN) o += P(poly([[cx - 140, 478], [cx + 146, 478], [cx + 330, 720], [cx + 30, 720]]), '#FFF8DE', op(L.beams));
  o += both(x => sconceAt(x, m), 0, 40) + sconceAt(600, m);
  const washDefs = WIN.map(cx => rg('washF' + cx, [[0, L.wash, L.washA], [0.55, L.wash, L.washA * 0.3], [1, L.wash, 0]], ` gradientUnits="userSpaceOnUse" cx="${cx}" cy="300" r="330"`)).join('');
  return svg(1200, 720, o, defs + washDefs, `bakery back wall, mood ${m}; panes transparent (RECIPE PANES); sky ${SKY[m].map(s => s[1]).join(' ')}`);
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
function herbs(x, m) {
  const p = PAL[m], b = MID_WL - 4;
  let o = '';
  for (let k = 0; k < 9; k++) { const a = (-160 + k * 17.5) * D2R, lx = x + Math.cos(a) * 30, ly = b - 44 + Math.sin(a) * 34; o += S(T`M${x} ${b - 40}L${lx} ${ly}`, p.herbD, 3) + E(lx, ly, 9, 6, k % 2 ? p.herb : mix(p.herb, '#FFFFFF', 0.15), OL(p.herbD, 1.5)); }
  o += P(T`M${x - 26} ${b - 44}L${x + 26} ${b - 44}L${x + 20} ${b}L${x - 20} ${b}Z`, p.terra, OL(p.terraD, 3)) + R(x - 29, b - 50, 58, 11, p.terra, OL(p.terraD, 3) + ' rx="3"');
  return o;
}
function cakeStand(x, m) {
  const p = PAL[m], b = MID_WL - 4;
  let o = R(x - 8, b - 30, 16, 30, p.cream, OL(p.frameL, 3)) + E(x, b - 2, 34, 6, p.cream, OL(p.frameL, 3)) + R(x - 62, b - 38, 124, 10, p.cream, OL(p.frameL, 3) + ' rx="5"');
  o += R(x - 44, b - 86, 88, 48, mix(p.breadL, '#FFFFFF', 0.35), OL(p.breadD, 3) + ' rx="8"') + P(T`M${x - 44} ${b - 72}Q${x - 30} ${b - 62} ${x - 18} ${b - 72}T${x + 8} ${b - 72}T${x + 34} ${b - 72}T${x + 44} ${b - 74}L${x + 44} ${b - 86}L${x - 44} ${b - 86}Z`, p.cream);
  o += P(T`M${x - 58} ${b - 38}Q${x - 62} ${b - 132} ${x} ${b - 134}Q${x + 62} ${b - 132} ${x + 58} ${b - 38}Z`, '#FFFFFF', op(0.22) + OL(p.glassD, 3));
  o += C(x, b - 140, 7, p.glass, OL(p.glassD, 2.5)) + S(T`M${x - 40} ${b - 60}Q${x - 44} ${b - 110} ${x - 14} ${b - 124}`, '#FFFFFF', 4, op(0.6));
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
  o += oven(150, m) + jars(300, m) + mixer(500, m) + basket(675, m) + rail(830, 1080, m) + canister(830, m) + herbs(1020, m) + cakeStand(1120, m);
  // contact shadows
  for (const [x, w] of [[150, 110], [340, 90], [490, 64], [675, 76], [830, 34], [1020, 24], [1120, 40]]) o += E(x, MID_WL - 3, w, 3, '#000000', op(0.08));
  return svg(1200, 300, o, defs, `bakery back counter, mood ${m}; worktop line ${MID_WL}`);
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
  // a tea towel draped over the lip: cream, two dusty slate stripes near its hem (never an answer colour)
  const tx = 980, tc = mix('#AEBBCB', MOODTINT[m][0], MOODTINT[m][1]);
  o += P(T`M${tx - 38} 142L${tx + 38} 142L${tx + 42} 236Q${tx + 2} 242 ${tx - 36} 234Z`, p.cream, OL(p.panelLine, 3));
  o += P(T`M${tx - 37} 206L${tx + 41} 208L${tx + 41.5} 216L${tx - 36.6} 214Z`, tc) + P(T`M${tx - 36.4} 220L${tx + 41.7} 222L${tx + 41.8} 228L${tx - 36.2} 226Z`, tc);
  o += S(T`M${tx - 20} 160L${tx - 18} 230M${tx + 14} 160L${tx + 18} 232`, p.panelLine, 2, op(0.45));
  o += R(tx - 42, 138, 84, 16, p.cream, OL(p.panelLine, 2.5) + ' rx="7"');
  return svg(1200, 260, o, defs, `bakery front counter, mood ${m}; back edge ${GROUND_LINE}, lip ${GROUND_LIP}; bottom fill ${GROUND_BOTTOM[m]}`);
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
  // mote → a warm dust mote in a sunbeam (pale gold glow, cream core)
  out.mote = svg(32, 32, C(16, 16, 15, 'url(#m)') + C(16, 16, 3, '#FFFBEE', op(0.95)), rg('m', [[0, '#FFF1CF', 0.85], [0.4, '#FFEBC0', 0.3], [1, '#FFEBC0', 0]]));
  out.sparkle = svg(32, 32, C(16, 16, 15, 'url(#k)') + P(star4(16, 16, 15, 0.12), '#FFFFFF') + P(star4(16, 16, 8, 0.14), '#FFFFFF') + C(16, 16, 2.4, '#FFFFFF'),
    rg('k', [[0, '#FFF6E2', 0.65], [1, '#FFF6E2', 0]]));
  out.star = svg(32, 32, C(16, 16, 15, 'url(#t)') + P(star5(16, 17, 12, 0.48), '#FFF6D8', OL('#EED9A0', 1.2)) + C(14, 14, 2.4, '#FFFFFF'),
    rg('t', [[0, '#FFF6DA', 0.5], [1, '#FFF6DA', 0]]));
  // glint → a warm sugar sparkle (unused by the bakery weather; harmless)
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
  // drop → a drop of water / milk (harmless)
  out.drop = svg(32, 32, P('M16 3Q22 14 22 20Q22 28 16 28Q10 28 10 20Q10 14 16 3Z', '#F6F8FA', OL('#C3CCD6', 1.2)) + E(13.5, 19, 1.8, 3, '#FFFFFF'));
  // splash → a little flour splash (harmless)
  out.splash = svg(32, 32, E(16, 25, 12.5, 4.2, '#FFFFFF', op(0.6)) + S('M8.5 22Q7 16 5 13M23.5 22Q25 16 27 13M16 21Q16 14 16 10', '#FFFFFF', 2, op(0.85)) +
    C(4.6, 11.4, 2.2, '#FFFFFF', OL('#E0D6C6', 0.8)) + C(27.4, 11.4, 2.2, '#FFFFFF', OL('#E0D6C6', 0.8)) + C(16, 7.6, 2.5, '#FFFFFF', OL('#E0D6C6', 0.8)));
  // firefly → a tiny 5-point twinkle star with a pale-gold glow (night chapter surprise)
  out.firefly = svg(32, 32, C(16, 16, 15, 'url(#ff)') + P(star5(16, 16.6, 8.5, 0.46), '#FFF6CF', OL('#F2DC92', 1)) + C(16, 16, 2.2, '#FFFFFA'),
    rg('ff', [[0, '#FFF3B0', 0.85], [0.4, '#FFF3B0', 0.32], [1, '#FFF3B0', 0]]));
  // ember → a warm crumb with a soft glow (harmless)
  out.ember = svg(32, 32, C(16, 16, 15, 'url(#e)') + P(poly([[11, 19], [14, 11], [21, 12], [22, 19], [16, 22]]), '#E9C090', OL('#B98856', 1.2)) + P(poly([[14, 11], [21, 12], [17, 15]]), '#F6DDB6'),
    rg('e', [[0, '#FFE2B0', 0.6], [0.5, '#FFE2B0', 0.2], [1, '#FFE2B0', 0]]));
  // leaf → a little herb leaf (harmless)
  out.leaf = svg(32, 32, `<g transform="rotate(-30 16 16)">` + P('M16 4Q25 9 24 18Q22.5 26 16 28Q9.5 26 8 18Q7 9 16 4Z', '#C2D2B4', OL('#8FA382', 1.4)) +
    P('M16 4Q25 9 24 18Q22.5 26 16 28Q21 18 16 4Z', '#B0C2A2', ' opacity="0.8"') + S('M16 6L16 26', '#8FA382', 1) + `</g>`);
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
  wr(env, 'sun', sun()); wr(env, 'moon', moon()); wr(env, 'cloud_a', cloud('a')); wr(env, 'cloud_b', cloud('b')); wr(env, 'rainbow', rainbow());
  const ps = particles();
  for (const k of Object.keys(ps)) wr(par, k, ps[k]);
  console.log('wrote env (' + MOODS.length * 3 + ' layers + sun, moon, clouds, rainbow) and particles: ' + Object.keys(ps).join(', '));
}
module.exports = { MOODS, SKY, WALL, GROUND_BOTTOM, MID_WL, GROUND_LINE, GROUND_LIP, WIN, GLASS, PAL, TOWN, LIGHT };
if (require.main === module) main();
