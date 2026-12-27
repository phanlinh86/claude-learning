// Lulu's Toy Box Puzzle: the COSY TOY ROOM environment + particle art generator (100 % original, hand-laid flat SVG).
// Writes game/assets/default/env/{far,mid,ground,tree}_{morning,noon,sunset,night}.svg,
// env/{sun,moon,cloud_a,cloud_b,windmill_wheel,nightlight}.svg and game/assets/default/particles/{mote,sparkle,star,dot,
// confetti_a,confetti_b,petal,dust,hay,splash,droplet}.svg.                                  (DESIGN §D.1, §D.4, §D.5, §3)
// Usage: node tools/art_env.js        Preview scenes + seam proof + recipe: node tools/env_scenes.js
//
// Tiling: every layer is 1200 wide. Periodic things use periods that divide 1200 and are mirror-symmetric inside their
// period, and every prop that crosses x = 0 / 1200 is drawn twice (x and x ∓ 1200) and is itself mirror-symmetric about the
// edge. So a tile joins its neighbour seamlessly both plainly (seam test) and MIRRORED (render mirrors odd far / mid tiles).
// Colour rule: calm, light, muted pastels (D.1 hexes); no saturated answer hue anywhere in the scenery — the bright puzzle
// pieces must pop in front of it. Mood lighting = tone(m, c): every colour is mixed toward the mood's light colour.
//
// Layer anchors (env_scenes.js envLayout() has the screen maths):
//   far    0 0 1200 720 : the BACK WALL, opaque except the 4 transparent window panes (PANES, symmetric about x 600 so a
//                         mirrored tile keeps the window in place). y 0…40 plain wall colour WALL[m] (render extends it
//                         upward); wallpaper (tiny dots + 4-point stars) 40…556; paper bunting 44…100; curtain rod 112; window
//                         frame 126…510, panes 146…490 (x 392…808); sill 508…526 with a potted cactus; crayon drawing (x 196),
//                         teddy wall clock (x 1012, hands per mood), cloud wall shelf centred on the tile edge (x 0 / 1200);
//                         chair rail 554…570; plain painted WAINSCOT[m] 570…720 (render fills the same colour from the far
//                         bottom down to the mid layer's wall band on portrait: RECIPE.SEA[m].mid/near = WAINSCOT[m]).
//   mid    0 0 1200 300 : furniture against the wall, transparent above it; an opaque band from MID_WALL = 238 down: wainscot
//                         (238…270), cream skirting board (270…286), back floor strip (286…300). Props stand on PY = 292.
//                         MID_BASE = 298 → L.shoreY. Toy shelf (x 18…262) carrying the pencil cup + PINWHEEL stick (WINDMILL),
//                         the table LAMP (on at sunset / night) and the NIGHTLIGHT spot; book stack, dollhouse, rocking horse,
//                         bed corner with a patchwork quilt, plush basket.
//   ground 0 0 1200 260 : transparent above GROUND_LINE = 40 (= L.shoreY); honey floorboards 40…72, the cream play rug from
//                         RUG_TOP = 72 (faded scalloped border 72…100, stitch line, soft diamond weave) to the tile bottom
//                         (render fills below the tile with RUG_BOTTOM[m] = RECIPE.SAND_BOTTOM[m]).
//   tree   0 0 260 420  : a big potted fiddle-leaf plant in a cream pot, base anchor PALM = (130, 416).
//   windmill_wheel 0 0 200 200 : 4-vane muted paper pinwheel, centre anchor (100, 100).
//   nightlight     0 0 160 200 : star projector night-light, base anchor (80, 196).
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const W = 1200;
const MOODS = ['morning', 'noon', 'sunset', 'night'];
const MID_BASE = 298, GROUND_LINE = 40, FAR_BOTTOM = 720, PY = 292, MID_WALL = 238, RUG_TOP = 72;
const WALL_TOP = 40;                                       // far y 0…40 = plain wall colour
const PANES = [[392, 146, 202, 166], [606, 146, 202, 166], [392, 324, 202, 166], [606, 324, 202, 166]];   // x, y, w, h (far px)
const PANE_BOX = { x: 392, y: 146, w: 416, h: 344 };       // union of the panes
const FRAME = { x: 370, y: 126, w: 460, h: 384 };          // outer window frame
const HORIZON = 490;                                       // far y of the pane bottom (→ L.horizonY / skyY1)
const PALM = { w: 260, h: 420, ax: 130, ay: 416 };
// mid-layer spots (mid px): pinwheel centre (on its stick in the pencil cup), lamp bulb, night-light base
const WINDMILL = { x: 50, y: 84, size: 72 };
const LAMP = { x: 132, y: 100, r: 150 };
const NIGHTLIGHT = { x: 214, y: 148, w: 46, h: 57.5 };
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
const rect = (x, y, w, h) => T`M${x} ${y}H${x + w}V${y + h}H${x}Z`;
const rrect = (x, y, w, h, r) => T`M${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h - r}Q${x + w} ${y + h} ${x + w - r} ${y + h}H${x + r}Q${x} ${y + h} ${x} ${y + h - r}V${y + r}Q${x} ${y} ${x + r} ${y}Z`;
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
const blob = list => list.map(([x, y, r]) => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`).join('');
const blobOL = (list, fill, ol, w) => P(blob(list), ol, OL(ol, 2 * w)) + P(blob(list), fill);
const starPts = (cx, cy, ro, ri, n = 5, rot = -Math.PI / 2) => { const p = []; for (let i = 0; i < 2 * n; i++) { const a = rot + i * Math.PI / n, rr = i % 2 ? ri : ro; p.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]); } return p; };
const star4 = (x, y, r) => T`M${x} ${y - r}Q${x + r * 0.18} ${y - r * 0.18} ${x + r} ${y}Q${x + r * 0.18} ${y + r * 0.18} ${x} ${y + r}Q${x - r * 0.18} ${y + r * 0.18} ${x - r} ${y}Q${x - r * 0.18} ${y - r * 0.18} ${x} ${y - r}Z`;

// ---------------- palettes ----------------
// sky = what the window shows (render paints it behind the far layer; ambient.skyTop/skyMid/skyBottom crossfade these)
const SKYC = {
  morning: { skyTop: '#9FD3F0', skyBottom: '#FCE9D2' },
  noon: { skyTop: '#79C3EE', skyBottom: '#DDF1FB' },
  sunset: { skyTop: '#B7A3D6', skyMid: '#F6B98A', skyBottom: '#F9DDB6' },
  night: { skyTop: '#26305E', skyBottom: '#4B4E86' },
};
const SKY = {};
for (const m of MOODS) { const c = SKYC[m]; SKY[m] = c.skyMid ? [[0, c.skyTop], [0.5, c.skyMid], [1, c.skyBottom]] : [[0, c.skyTop], [1, c.skyBottom]]; }
// mood light (mixed into every scenery colour): morning fresh warm, noon bright neutral, sunset warm amber, night dim blue-lilac
const LIGHT = { morning: ['#FFF0D8', 0.07], noon: ['#FFFFFF', 0.05], sunset: ['#EFA466', 0.17], night: ['#484C86', 0.43] };
const tone = (m, c, extra = 0) => { const t = LIGHT[m][1] + (m === 'night' ? extra : 0); return mix(c, LIGHT[m][0], Math.min(1, t)); };
const dk = (c, t = 0.3) => mix(c, '#3C3040', t), lt = (c, t = 0.3) => mix(c, '#FFFFFF', t);
// D.1 muted pastels
const PAL = { rose: '#E3C2C0', sage: '#C6D6BC', blue: '#C9D8E6', butter: '#F1E1B0', wood: '#D9B48A', lilac: '#D6CFE3', peach: '#EFCDB8' };
const WOOD = { c: '#D9B48A', s: '#C29A6E', l: '#E9CCA6', o: '#9E7A54' };
const CREAM = '#FFF8EE', CREAM_O = '#C9B79C';
const WALLB = '#F6EBDC', WALLDOT = '#EAD8C1', WAINSB = '#DCE3D3';
const FLOOR = { c: '#E2BE8C', s: '#C9A070', l: '#EBCD9F', line: '#B98F60' };
const RUG = { c: '#F4EADB', s: '#E8DAC5', st: '#D9C6AA' };
const GLOW = '#FFE3A6';
const WALL = {}, WAINSCOT = {}, RUG_BOTTOM = {}, FLOOR_C = {}, WAINS_FILL = {}, RIM = {}, TINT = {};
for (const m of MOODS) {
  WALL[m] = tone(m, WALLB);
  WAINSCOT[m] = tone(m, WAINSB);
  WAINS_FILL[m] = { mid: WAINSCOT[m], near: WAINSCOT[m] };   // render's "sea" fill (portrait gap between far and mid band)
  RUG_BOTTOM[m] = tone(m, RUG.c);
  FLOOR_C[m] = tone(m, FLOOR.c);
}
Object.assign(RIM, { morning: '#FFF6E6', noon: '#FFFFFF', sunset: '#FFE2C2', night: '#C9C6E6' });
// room light overlay render paints over the whole scenery (weather ambient.tint should use these)
Object.assign(TINT, { morning: 'rgba(255,226,170,0.05)', noon: 'rgba(255,255,255,0)', sunset: 'rgba(240,150,80,0.13)', night: 'rgba(40,44,96,0.35)' });
const CLOCK_TIME = { morning: [8, 0], noon: [12, 0], sunset: [17, 30], night: [20, 30] };
const LAMP_ON = { morning: 0, noon: 0, sunset: 0.6, night: 1 };

// =====================================================================================================
// FAR (0 0 1200 720): the back wall with the window
// =====================================================================================================
function bunting(m) {
  // 4 swags hanging from pins at x 0, 300, 600, 900 (1200): symmetric swags → seamless plain and mirrored
  const cols = [PAL.rose, PAL.sage, PAL.butter, PAL.blue, PAL.lilac].map(c => tone(m, c, 0.05));
  const ol = tone(m, '#B9A58C');
  let s = '';
  for (let k = 0; k < 4; k++) {
    const x0 = k * 300, x1 = x0 + 300, sag = 44;
    const yAt = t => 50 + 4 * sag * t * (1 - t);   // parabola 50 → 94 → 50
    s += S(T`M${x0} 50Q${x0 + 150} ${50 + 2 * sag} ${x1} 50`, ol, 2);
    for (let i = 0; i < 7; i++) {
      const t = (i + 0.5) / 7, x = x0 + t * 300, y = yAt(t), sl = (1 - 2 * t) * sag * 4 / 300;   // slope
      const ang = Math.atan(-sl * 1);
      const w2 = 15, h = 30;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const pt = (dx, dy) => [x + dx * ca - dy * sa, y + dx * sa + dy * ca];
      const col = cols[(k * 7 + i) % cols.length];
      s += P(poly([pt(-w2, 0), pt(w2, 0), pt(0, h)]), col, OL(ol, 1.4));
      s += P(poly([pt(-w2 + 4, 2), pt(-w2 + 9, 2), pt(-2, h - 8)]), '#FFFFFF', ' opacity="0.35"');
    }
    s += C(x0, 50, 3.4, tone(m, '#CDB89A'), OL(ol, 1.2));
  }
  s += C(1200, 50, 3.4, tone(m, '#CDB89A'), OL(ol, 1.2));
  return s;
}
function curtain(m, side) {
  // side −1 = left curtain (hangs from the rod x 292…404), +1 = right (mirror about x 600)
  const mx = x => side < 0 ? x : 1200 - x;
  const outerTop = 290, innerTop = 404, tieY = 352, bot = 548;
  const pts = [[outerTop, 108], [innerTop, 108], [innerTop - 6, 180], [376, tieY - 10], [372, tieY + 10], [400, 470], [410, bot], [282, bot], [300, 450], [326, tieY + 8], [322, tieY - 8], [300, 200]];
  const d = 'M' + mx(pts[0][0]) + ' ' + pts[0][1] + `L${f(mx(pts[1][0]))} ${pts[1][1]}` +
    T`Q${mx(408)} 140 ${mx(pts[2][0])} ${pts[2][1]}Q${mx(392)} 290 ${mx(pts[3][0])} ${pts[3][1]}L${mx(pts[4][0])} ${pts[4][1]}Q${mx(388)} 420 ${mx(pts[5][0])} ${pts[5][1]}Q${mx(410)} 520 ${mx(pts[6][0])} ${pts[6][1]}` +
    T`L${mx(pts[7][0])} ${pts[7][1]}Q${mx(290)} 500 ${mx(pts[8][0])} ${pts[8][1]}Q${mx(316)} 400 ${mx(pts[9][0])} ${pts[9][1]}L${mx(pts[10][0])} ${pts[10][1]}Q${mx(298)} 290 ${mx(pts[11][0])} ${pts[11][1]}Q${mx(286)} 150 ${mx(pts[0][0])} ${pts[0][1]}Z`;
  const ol = tone(m, '#98AE8F');
  let s = P(d, 'url(#gh)', OL(ol, 2.2));
  // folds
  const fold = [[318, 120, 330, 300], [350, 112, 352, 320], [384, 116, 380, 330], [306, 380, 296, 540], [340, 372, 346, 545], [372, 370, 392, 540]];
  for (const [x0, y0, x1, y1] of fold) s += S(T`M${mx(x0)} ${y0}Q${mx((x0 + x1) / 2 + 6)} ${(y0 + y1) / 2} ${mx(x1)} ${y1}`, ol, 1.6, ' opacity="0.45"');
  // hem shade + tie-back ribbon with a little bow
  s += P(T`M${mx(282)} ${bot}L${mx(410)} ${bot}L${mx(409)} ${bot - 8}Q${mx(346)} ${bot - 4} ${mx(283)} ${bot - 8}Z`, ol, ' opacity="0.35"');
  const tie = tone(m, '#E3C2C0'), tieO = tone(m, '#B98F8C');
  s += P(T`M${mx(318)} ${tieY - 7}Q${mx(350)} ${tieY - 2} ${mx(382)} ${tieY - 9}L${mx(380)} ${tieY + 7}Q${mx(350)} ${tieY + 12} ${mx(320)} ${tieY + 7}Z`, tie, OL(tieO, 1.6));
  const bx = mx(side < 0 ? 330 : 330);
  s += P(T`M${bx} ${tieY}L${bx - 12} ${tieY - 9}L${bx - 13} ${tieY + 8}Z`, tie, OL(tieO, 1.4)) + P(T`M${bx} ${tieY}L${bx + 12} ${tieY - 9}L${bx + 13} ${tieY + 8}Z`, tie, OL(tieO, 1.4)) + C(bx, tieY, 3.6, tie, OL(tieO, 1.4));
  return s;
}
function windowFrame(m) {
  const fc = tone(m, CREAM), fo = tone(m, CREAM_O), fs = tone(m, '#EDE1CF');
  let s = '';
  // soft shadow of the frame on the wall
  s += P(rrect(FRAME.x + 6, FRAME.y + 8, FRAME.w, FRAME.h, 10), tone(m, '#8C7558'), ' opacity="0.13"');
  // frame (outer minus the panes)
  const holes = PANES.map(([x, y, w, h]) => rect(x, y, w, h)).join('');
  s += P(rrect(FRAME.x, FRAME.y, FRAME.w, FRAME.h, 10) + holes, fc, ' fill-rule="evenodd"' + OL(fo, 3));
  // inner bevel shade on the bottom / right of each pane opening (on the frame) and a light line on the top / left
  for (const [x, y, w, h] of PANES) {
    s += P(T`M${x - 6} ${y + h}H${x + w + 6}V${y - 6}L${x + w} ${y}V${y + h}H${x}Z`, fs);
    s += S(T`M${x - 5} ${y + h + 4}V${y - 5}H${x + w + 5}`, '#FFFFFF', 1.6, ' opacity="0.7"');
  }
  // glass: faint edge tint inside each pane + two soft diagonal reflections (very low alpha: the sky stays readable)
  for (const [x, y, w, h] of PANES) {
    s += S(rect(x + 1.5, y + 1.5, w - 3, h - 3), tone(m, '#9FB6C9'), 3, ' opacity="0.18"');
    s += P(T`M${x + w * 0.12} ${y + h}L${x + w * 0.42} ${y}L${x + w * 0.52} ${y}L${x + w * 0.22} ${y + h}Z`, '#FFFFFF', ' opacity="0.10"');
    s += P(T`M${x + w * 0.3} ${y + h}L${x + w * 0.6} ${y}L${x + w * 0.64} ${y}L${x + w * 0.34} ${y + h}Z`, '#FFFFFF', ' opacity="0.08"');
  }
  // window latch
  s += R(592, 314, 16, 8, tone(m, '#D8C3A0'), OL(fo, 1.4) + ' rx="2"');
  // sill
  const sc = tone(m, CREAM), so = fo;
  s += P(T`M346 508H854Q860 508 860 514V522Q860 526 854 526H346Q340 526 340 522V514Q340 508 346 508Z`, sc, OL(so, 2.6));
  s += R(352, 526, 496, 7, tone(m, '#8C7558'), ' opacity="0.14"');
  s += S('M350 512H850', '#FFFFFF', 2, ' opacity="0.8"');
  // potted cactus on the sill (right) + a little stack: a tiny paper boat (left)
  const pot = tone(m, '#E8C8B6'), potO = tone(m, '#B48E7A'), cac = tone(m, '#AFC8A2'), cacO = tone(m, '#7F9C77');
  s += P(T`M731 466Q731 452 742 452Q753 452 753 466V506H731Z`, cac, OL(cacO, 2));
  s += P(T`M733 478Q722 478 722 468Q722 460 727 460Q731 460 731 468`, cac, OL(cacO, 2));
  s += P(T`M751 486Q762 486 762 474Q762 466 757 466Q753 466 753 474`, cac, OL(cacO, 2));
  s += S('M738 462V500M746 460V500', cacO, 1, ' opacity="0.6"');
  s += C(742, 451, 3.4, tone(m, '#EBC0C6'), OL(tone(m, '#C08E96'), 1));
  s += P('M724 490H760L756 508H728Z', pot, OL(potO, 2)) + R(722, 486, 40, 7, lt(pot, 0.2), OL(potO, 1.8) + ' rx="2"');
  const pb = tone(m, '#E6EDF3'), pbO = tone(m, '#9FB0C2');
  s += P('M448 494H492L484 506H456Z', pb, OL(pbO, 1.8)) + P('M470 494V468L486 492Z', pb, OL(pbO, 1.6)) + S('M470 494V466', pbO, 1.6);
  // curtain rod + finials
  const rod = tone(m, WOOD.c), rodO = tone(m, WOOD.o);
  s += R(282, 106, 636, 9, rod, OL(rodO, 2) + ' rx="4"');
  s += C(280, 110.5, 9, rod, OL(rodO, 2)) + C(920, 110.5, 9, rod, OL(rodO, 2)) + C(277, 107.5, 3, lt(rod, 0.5)) + C(917, 107.5, 3, lt(rod, 0.5));
  s += curtain(m, -1) + curtain(m, 1);
  return s;
}
function clock(m, x, y, r) {
  const [hh, mm] = CLOCK_TIME[m];
  const face = tone(m, '#FFF9EF'), rim = tone(m, '#D9B48A'), ol = tone(m, '#9E7A54'), ear = tone(m, '#D9B48A'), earIn = tone(m, '#F1DDC4');
  let s = E(x + 4, y + 6, r + 6, r + 6, tone(m, '#8C7558'), ' opacity="0.13"');
  s += C(x - r * 0.72, y - r * 0.72, r * 0.34, ear, OL(ol, 2.2)) + C(x + r * 0.72, y - r * 0.72, r * 0.34, ear, OL(ol, 2.2));
  s += C(x - r * 0.72, y - r * 0.72, r * 0.18, earIn) + C(x + r * 0.72, y - r * 0.72, r * 0.18, earIn);
  s += C(x, y, r, rim, OL(ol, 2.4)) + C(x, y, r * 0.82, face, OL(tone(m, '#D8C4A6'), 1.4));
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; s += C(x + Math.sin(a) * r * 0.68, y - Math.cos(a) * r * 0.68, i % 3 ? 1.6 : 2.8, tone(m, '#B9A48A')); }
  const ha = ((hh % 12) + mm / 60) * Math.PI / 6, ma = mm * Math.PI / 30, hc = tone(m, '#7D6A58');
  s += S(T`M${x} ${y}L${x + Math.sin(ha) * r * 0.42} ${y - Math.cos(ha) * r * 0.42}`, hc, 4.2);
  s += S(T`M${x} ${y}L${x + Math.sin(ma) * r * 0.62} ${y - Math.cos(ma) * r * 0.62}`, hc, 2.8);
  s += C(x, y, 3.6, tone(m, '#E3C2C0'), OL(hc, 1.2));
  s += E(x - r * 0.42, y - r * 0.45, r * 0.18, r * 0.08, '#FFFFFF', ` opacity="0.7" transform="rotate(-40 ${f(x - r * 0.42)} ${f(y - r * 0.45)})"`);
  return s;
}
function crayonDrawing(m, cx, cy) {
  const w = 112, h = 90, x = cx - w / 2, y = cy - h / 2;
  const fr = tone(m, WOOD.l), frO = tone(m, WOOD.o), paper = tone(m, '#FFFCF4');
  let s = R(x + 4, y + 6, w, h, tone(m, '#8C7558'), ' opacity="0.13" rx="3"');
  s += R(x, y, w, h, fr, OL(frO, 2.2) + ' rx="3"') + R(x + 7, y + 7, w - 14, h - 14, paper, OL(tone(m, '#E1D3BD'), 1));
  // hanging string + pin
  s += S(T`M${x + 14} ${y + 2}L${cx} ${y - 18}L${x + w - 14} ${y + 2}`, frO, 1.4) + C(cx, y - 18, 3, tone(m, '#E3C2C0'), OL(frO, 1));
  // crayon: hill, sun with wobbly rays, a little house, a teddy (muted crayon tints)
  const cr = c => tone(m, c);
  s += S(T`M${x + 9} ${y + h - 22}Q${cx - 14} ${y + h - 40} ${cx + 10} ${y + h - 26}T${x + w - 9} ${y + h - 30}`, cr('#A9C79E'), 3);
  s += S(T`M${x + 11} ${y + h - 14}L${x + w - 11} ${y + h - 15}`, cr('#BFD3A8'), 2.4, ' opacity="0.8"');
  s += C(x + w - 24, y + 22, 7, 'none', OL(cr('#EBCB7E'), 2.6));
  s += S(T`M${x + w - 24} ${y + 10}V${y + 7}M${x + w - 12} ${y + 22}H${x + w - 9}M${x + w - 33} ${y + 13}L${x + w - 35} ${y + 11}M${x + w - 15} ${y + 13}L${x + w - 13} ${y + 11}M${x + w - 33} ${y + 31}L${x + w - 35} ${y + 33}`, cr('#EBCB7E'), 2);
  const hx = x + 22, hy = y + h - 26;
  s += S(T`M${hx} ${hy}V${hy - 20}H${hx + 26}V${hy}`, cr('#C9B79C'), 2.4) + S(T`M${hx - 4} ${hy - 19}L${hx + 13} ${hy - 33}L${hx + 30} ${hy - 19}`, cr('#D9A8A6'), 2.6);
  s += S(T`M${hx + 10} ${hy}V${hy - 10}H${hx + 16}V${hy}`, cr('#A9BFD6'), 2);
  const tx = cx + 14, ty = y + h - 30;
  s += C(tx, ty - 12, 7, 'none', OL(cr('#C9A27A'), 2.4)) + C(tx - 6, ty - 19, 2.6, 'none', OL(cr('#C9A27A'), 2)) + C(tx + 6, ty - 19, 2.6, 'none', OL(cr('#C9A27A'), 2));
  s += E(tx, ty + 2, 6, 8, 'none', OL(cr('#C9A27A'), 2.4)) + C(tx - 2.5, ty - 13, 0.9, cr('#7D6A58')) + C(tx + 2.5, ty - 13, 0.9, cr('#7D6A58'));
  return s;
}
function teddyDrawing(m, cx, cy) {
  // a framed crayon portrait of a teddy face, mirror-symmetric about cx (it sits on the tile edge: seamless when mirrored)
  const w = 96, h = 84, x = cx - w / 2, y = cy - h / 2;
  const fr = tone(m, '#EAD9C0'), frO = tone(m, WOOD.o), paper = tone(m, '#FFFCF4'), cr = c => tone(m, c);
  let s = R(x + 3, y + 5, w, h, tone(m, '#8C7558'), ' opacity="0.12" rx="4"');
  s += R(x, y, w, h, fr, OL(frO, 2.2) + ' rx="4"') + R(x + 7, y + 7, w - 14, h - 14, paper, OL(tone(m, '#E1D3BD'), 1));
  s += S(T`M${x + 12} ${y + 2}L${cx} ${y - 16}L${x + w - 12} ${y + 2}`, frO, 1.4) + C(cx, y - 16, 3, tone(m, '#C6D6BC'), OL(frO, 1));
  const hy = cy + 4, bc = cr('#C9A27A');
  s += C(cx - 17, hy - 17, 7, 'none', OL(bc, 2.4)) + C(cx + 17, hy - 17, 7, 'none', OL(bc, 2.4));
  s += C(cx, hy, 21, 'none', OL(bc, 2.6)) + E(cx, hy + 7, 9, 6.5, 'none', OL(bc, 2));
  s += C(cx - 8, hy - 5, 2, cr('#7D6A58')) + C(cx + 8, hy - 5, 2, cr('#7D6A58')) + E(cx, hy + 4, 3, 2, cr('#7D6A58'));
  s += S(T`M${cx - 4} ${hy + 9}Q${cx} ${hy + 12} ${cx + 4} ${hy + 9}`, cr('#7D6A58'), 1.4);
  s += C(cx - 14, hy + 5, 3.4, cr('#EBB8B0'), ' opacity="0.8"') + C(cx + 14, hy + 5, 3.4, cr('#EBB8B0'), ' opacity="0.8"');
  for (const d of [-1, 1]) s += P(poly(starPts(cx + d * 34, y + 18, 5, 2.4)), 'none', OL(cr('#EBCB7E'), 1.6)) + C(cx + d * 34, y + h - 18, 3, 'none', OL(cr('#D9A8A6'), 1.6));
  return s;
}
function cloudShelf(m, cx) {
  // a cloud-shaped wall shelf centred on cx (symmetric), a jar of paper stars in the middle, two tiny wooden stars
  const c = tone(m, '#FFFBF4'), sh = tone(m, '#EDE3D6'), ol = tone(m, '#C9B79C'), y = 410;
  let s = E(cx + 4, y + 26, 82, 16, tone(m, '#8C7558'), ' opacity="0.10"');
  const parts = [[cx - 58, y + 14, 18], [cx - 30, y + 18, 24], [cx, y + 20, 26], [cx + 30, y + 18, 24], [cx + 58, y + 14, 18]];
  s += blobOL(parts, c, ol, 2);
  s += P(T`M${cx - 74} ${y + 12}H${cx + 74}V${y + 26}Q${cx} ${y + 34} ${cx - 74} ${y + 26}Z`, sh, ' opacity="0.0"');
  s += R(cx - 78, y - 2, 156, 12, c, OL(ol, 2) + ' rx="5"') + S(T`M${cx - 72} ${y + 1}H${cx + 72}`, '#FFFFFF', 1.6, ' opacity="0.9"');
  s += P(T`M${cx - 40} ${y + 30}Q${cx} ${y + 42} ${cx + 40} ${y + 30}`, 'none', OL(sh, 3));
  // jar
  const jar = tone(m, '#E3EDF2'), jarO = tone(m, '#A9BCC9');
  s += P(T`M${cx - 16} ${y - 2}V${y - 34}Q${cx - 16} ${y - 40} ${cx - 10} ${y - 40}H${cx + 10}Q${cx + 16} ${y - 40} ${cx + 16} ${y - 34}V${y - 2}Z`, jar, OL(jarO, 1.8) + ' opacity="0.95"');
  s += R(cx - 12, y - 46, 24, 7, tone(m, WOOD.l), OL(tone(m, WOOD.o), 1.4) + ' rx="2"');
  const sc = [PAL.butter, PAL.rose, PAL.blue, PAL.sage, PAL.lilac];
  [[cx - 8, y - 10], [cx + 6, y - 9], [cx - 1, y - 20], [cx + 8, y - 26], [cx - 8, y - 28]].forEach(([sx, sy], i) => { s += P(poly(starPts(sx, sy, 5.4, 2.6)), tone(m, sc[i]), OL(tone(m, '#B9A58C'), 0.8)); });
  s += S(T`M${cx - 11} ${y - 34}V${y - 8}`, '#FFFFFF', 2, ' opacity="0.6"');
  for (const d of [-1, 1]) s += P(poly(starPts(cx + d * 50, y - 11, 11, 5)), tone(m, WOOD.l), OL(tone(m, WOOD.o), 1.6));
  return s;
}
function far(m) {
  const wall = WALL[m], dot = tone(m, WALLDOT, -0.05);
  const defs = `<pattern id="wp" patternUnits="userSpaceOnUse" x="0" y="${WALL_TOP}" width="60" height="60">` +
    C(0, 0, 2.4, dot) + C(60, 0, 2.4, dot) + C(0, 60, 2.4, dot) + C(60, 60, 2.4, dot) + P(star4(30, 30, 5.2), dot) + `</pattern>` +
    `<pattern id="gh" patternUnits="userSpaceOnUse" x="0" y="0" width="18" height="18">` + R(0, 0, 18, 18, tone(m, '#F7F2E6')) +
    R(0, 0, 9, 18, tone(m, '#BFD3B6'), ' opacity="0.55"') + R(0, 0, 18, 9, tone(m, '#BFD3B6'), ' opacity="0.55"') + `</pattern>` +
    lg('rs', [[0, tone(m, '#6E5A44'), 0.16], [1, tone(m, '#6E5A44'), 0]], V);
  const holes = PANES.map(([x, y, w, h]) => rect(x, y, w, h)).join('');
  let s = '';
  // opaque wall with the pane holes; wallpaper (pattern) 40…556 with the same holes
  s += P(rect(0, 0, W, FAR_BOTTOM) + holes, wall, ' fill-rule="evenodd"');
  s += P(rect(0, WALL_TOP, W, 556 - WALL_TOP) + holes, 'url(#wp)', ' fill-rule="evenodd"');
  // a very soft fade from the plain top band into the wallpaper (so the 40 px band edge never reads as a line)
  s += R(0, WALL_TOP, W, 18, wall, ' opacity="0.5"');
  s += bunting(m);
  s += crayonDrawing(m, 190, 300);
  s += clock(m, 930, 420, 40);
  s += both(x => teddyDrawing(m, x, 262), 0, 60);
  s += both(x => cloudShelf(m, x), 0, 90);
  s += windowFrame(m);
  // chair rail + painted wainscot (plain colour at the bottom: render continues it on portrait)
  s += R(0, 570, W, 150, WAINSCOT[m]);
  s += R(0, 570, W, 22, 'url(#rs)');
  // faint bead-board grooves that fade out well above the bottom (period 40, symmetric)
  let gr = ''; for (let x = 20; x < W; x += 40) gr += T`M${x} 576V650`;
  s += `<path d="${gr}" stroke="${tone(m, '#B9C4B0')}" stroke-width="1.6" opacity="0.35" fill="none"/>`;
  s += R(0, 650, W, 30, WAINSCOT[m], ' opacity="0.6"');
  s += R(-4, 553, W + 8, 18, tone(m, CREAM), OL(tone(m, CREAM_O), 2)) + S('M0 557H1200', '#FFFFFF', 2, ' opacity="0.85"') + R(0, 571, W, 3, tone(m, '#8C7558'), ' opacity="0.12"');
  const sk = SKYC[m];
  return svg(1200, 720, s, defs, `toy room back wall (${m}); panes transparent; wall ${wall}; sky ${sk.skyTop} ${sk.skyMid || ''} ${sk.skyBottom}`);
}

// =====================================================================================================
// MID (0 0 1200 300): furniture against the wall + the wall band (wainscot, skirting, back floor strip)
// =====================================================================================================
function block(m, x, y, s, col, mark) {
  const c = tone(m, col), o = tone(m, dk(col, 0.35));
  let r = R(x, y, s, s, c, OL(o, 1.8) + ' rx="3"') + R(x + 2, y + 2, s - 4, 4, '#FFFFFF', ' opacity="0.35" rx="2"');
  const cx = x + s / 2, cy = y + s / 2 + 1, k = s * 0.24;
  if (mark === 'star') r += P(poly(starPts(cx, cy, k * 1.2, k * 0.55)), 'none', OL(o, 1.4) + ' opacity="0.7"');
  else if (mark === 'heart') r += S(T`M${cx} ${cy + k}C${cx - k * 1.6} ${cy} ${cx - k * 0.8} ${cy - k * 1.2} ${cx} ${cy - k * 0.4}C${cx + k * 0.8} ${cy - k * 1.2} ${cx + k * 1.6} ${cy} ${cx} ${cy + k}Z`, o, 1.4, ' opacity="0.7"');
  else if (mark === 'moon') r += S(T`M${cx + k * 0.4} ${cy - k}A${k} ${k} 0 1 0 ${cx + k * 0.4} ${cy + k}A${k * 0.7} ${k * 0.8} 0 1 1 ${cx + k * 0.4} ${cy - k}Z`, o, 1.4, ' opacity="0.7"');
  else r += C(cx, cy, k * 0.9, 'none', OL(o, 1.4) + ' opacity="0.7"');
  return r;
}
function lamp(m, x, baseY, on) {
  const wd = tone(m, WOOD.c), wo = tone(m, WOOD.o);
  const shadeOff = tone(m, '#F3E6D3'), shadeO = tone(m, '#C2A88A');
  const shade = on ? mix(shadeOff, '#FFE9B8', 0.75 * on + 0.15) : shadeOff;
  let s = '';
  if (on) s += C(x, baseY - 52, 70, 'url(#lg)', ` opacity="${f(on)}"`);
  s += P(T`M${x - 17} ${baseY}Q${x - 17} ${baseY - 8} ${x} ${baseY - 8}Q${x + 17} ${baseY - 8} ${x + 17} ${baseY}Z`, wd, OL(wo, 1.8));
  s += C(x, baseY - 20, 11, wd, OL(wo, 1.8)) + R(x - 2.6, baseY - 44, 5.2, 18, wd, OL(wo, 1.4));
  s += C(x - 3.5, baseY - 23, 3.4, lt(wd, 0.5), ' opacity="0.8"');
  s += P(T`M${x - 18} ${baseY - 74}H${x + 18}L${x + 28} ${baseY - 42}H${x - 28}Z`, shade, OL(shadeO, 2));
  // scalloped hem + dots
  let hem = ''; for (let i = 0; i < 7; i++) hem += T`M${x - 28 + i * 8} ${baseY - 42}a4 4 0 0 0 8 0`;
  s += S(hem, shadeO, 1.6);
  for (const dx of [-12, 0, 12]) s += C(x + dx, baseY - 58, 2.2, tone(m, '#E3C2C0'), ' opacity="0.85"');
  if (on) s += P(T`M${x - 20} ${baseY - 42}H${x + 20}L${x + 30} ${baseY - 34}H${x - 30}Z`, '#FFF1C8', ` opacity="${f(0.5 * on)}"`);
  return s;
}
function pencilCup(m, x, baseY) {
  const c = tone(m, PAL.blue), o = tone(m, '#8FA3B6');
  let s = '';
  // the pinwheel stick ends at the wheel centre (WINDMILL) — render draws the wheel there
  s += S(T`M${x + 1} ${baseY - 10}L${WINDMILL.x} ${WINDMILL.y}`, tone(m, '#E8D3B2'), 4.4) + S(T`M${x + 1} ${baseY - 10}L${WINDMILL.x} ${WINDMILL.y}`, tone(m, '#B49572'), 1, ' opacity="0.7"');
  // two crayons / pencils
  s += S(T`M${x - 7} ${baseY - 18}L${x - 13} ${baseY - 46}`, tone(m, '#E7C9A0'), 5) + P(T`M${x - 15.4} ${baseY - 45}L${x - 10.6} ${baseY - 47}L${x - 14.2} ${baseY - 55}Z`, tone(m, '#D9A8A6'));
  s += S(T`M${x + 8} ${baseY - 18}L${x + 14} ${baseY - 42}`, tone(m, '#C6D6BC'), 5) + P(T`M${x + 11.6} ${baseY - 42.4}L${x + 16.4} ${baseY - 41.6}L${x + 15.8} ${baseY - 50}Z`, tone(m, '#9DB592'));
  s += P(T`M${x - 14} ${baseY - 30}H${x + 14}L${x + 12} ${baseY}H${x - 12}Z`, c, OL(o, 1.8));
  s += S(T`M${x - 13} ${baseY - 22}H${x + 13}`, '#FFFFFF', 2, ' opacity="0.55"') + P(poly(starPts(x, baseY - 12, 5, 2.4)), tone(m, '#FFF7E8'), ' opacity="0.9"');
  return s;
}
function toyShelf(m) {
  const x0 = 18, x1 = 262, top = 150, wd = tone(m, WOOD.c), ws = tone(m, WOOD.s), wl = tone(m, WOOD.l), wo = tone(m, WOOD.o);
  let s = E((x0 + x1) / 2, PY, (x1 - x0) / 2 + 8, 5, tone(m, '#6E5A44'), ' opacity="0.16"');
  // carcass
  s += R(x0, top, x1 - x0, PY - top - 4, wd, OL(wo, 2.4) + ' rx="4"');
  s += R(x0 - 6, top - 8, x1 - x0 + 12, 12, wl, OL(wo, 2.2) + ' rx="4"');
  // cubbies 2 × 3 with back shade
  const cw = (x1 - x0 - 4 * 8) / 3, ch = (PY - top - 4 - 3 * 8) / 2;
  const cub = [];
  for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) { const cx = x0 + 8 + c * (cw + 8), cy = top + 8 + r * (ch + 8); cub.push([cx, cy]); s += R(cx, cy, cw, ch, ws, OL(dk(ws, 0.15), 1.2) + ' rx="2"') + R(cx, cy, cw, 6, tone(m, '#8C7050'), ' opacity="0.18"'); }
  // feet
  s += R(x0 + 6, PY - 6, 14, 6, wo) + R(x1 - 20, PY - 6, 14, 6, wo);
  // cubby contents
  const [a, b, c, d, e, h] = cub;
  s += block(m, a[0] + 6, a[1] + ch - 30, 26, PAL.rose, 'star') + block(m, a[0] + 36, a[1] + ch - 30, 26, PAL.sage, 'circle') + block(m, a[0] + 20, a[1] + ch - 56, 26, PAL.butter, 'heart');
  // toy box with a lid (powder blue)
  s += R(b[0] + 6, b[1] + 14, cw - 12, ch - 14, tone(m, PAL.blue), OL(tone(m, '#8FA3B6'), 1.8) + ' rx="3"') + R(b[0] + 4, b[1] + 10, cw - 8, 9, lt(tone(m, PAL.blue), 0.25), OL(tone(m, '#8FA3B6'), 1.6) + ' rx="2"');
  s += P(poly(starPts(b[0] + cw / 2, b[1] + ch / 2 + 9, 9, 4.2)), tone(m, '#FFF7E8'));
  // books standing
  const bk = [PAL.rose, PAL.butter, PAL.sage, PAL.lilac, PAL.blue];
  for (let i = 0; i < 5; i++) { const bw = 10, bh = ch - 6 - (i % 2) * 6; s += R(c[0] + 5 + i * (bw + 1.5), c[1] + ch - bh, bw, bh, tone(m, bk[i]), OL(tone(m, dk(bk[i], 0.35)), 1.3) + ' rx="1.5"') + R(c[0] + 7 + i * (bw + 1.5), c[1] + ch - bh + 8, 6, 2.4, '#FFFFFF', ' opacity="0.6"'); }
  // bottom row: a ball, a rose toy box, stacking rings
  s += C(d[0] + cw / 2, d[1] + ch - 21, 21, tone(m, PAL.peach), OL(tone(m, '#C29C86'), 1.8)) + S(T`M${d[0] + cw / 2 - 20} ${d[1] + ch - 26}Q${d[0] + cw / 2} ${d[1] + ch - 12} ${d[0] + cw / 2 + 20} ${d[1] + ch - 26}`, tone(m, '#FFF7E8'), 5) + C(d[0] + cw / 2 - 8, d[1] + ch - 32, 4, '#FFFFFF', ' opacity="0.6"');
  s += R(e[0] + 5, e[1] + 10, cw - 10, ch - 10, tone(m, PAL.rose), OL(tone(m, '#B98F8C'), 1.8) + ' rx="3"') + R(e[0] + cw / 2 - 9, e[1] + 22, 18, 6, tone(m, '#FFF7E8'), ' rx="3"');
  const rings = [PAL.sage, PAL.butter, PAL.rose, PAL.blue];
  const rx = h[0] + cw / 2; s += R(rx - 2.5, h[1] + 6, 5, ch - 6, tone(m, WOOD.l), OL(wo, 1));
  rings.forEach((col, i) => { s += E(rx, h[1] + ch - 6 - i * 10, 20 - i * 3.5, 6, tone(m, col), OL(tone(m, dk(col, 0.35)), 1.4)); });
  // on top: pencil cup with the pinwheel stick, the lamp, (the night-light sprite is drawn by render at NIGHTLIGHT)
  s += pencilCup(m, 50, top - 8);
  s += lamp(m, LAMP.x, top - 8, LAMP_ON[m]);
  s += E(NIGHTLIGHT.x, top - 8, 24, 3.4, tone(m, '#6E5A44'), ' opacity="0.14"');   // contact shadow for the night-light sprite
  return s;
}
function bookStack(m, x) {
  const bk = [[PAL.sage, 58], [PAL.rose, 52], [PAL.butter, 56], [PAL.blue, 48]];
  let s = E(x, PY, 34, 4, tone(m, '#6E5A44'), ' opacity="0.16"'), y = PY;
  bk.forEach(([c, w], i) => { const h = 10, dx = (i % 2 ? 3 : -2); y -= h; s += R(x - w / 2 + dx, y, w, h, tone(m, c), OL(tone(m, dk(c, 0.35)), 1.4) + ' rx="2"') + R(x - w / 2 + dx + 3, y + 3, w - 10, 2.4, '#FFFFFF', ' opacity="0.55"'); });
  return s;
}
function dollhouse(m, x0) {
  const w = 214, x1 = x0 + w, base = PY - 2, top = 150, peak = 72;
  const wall = tone(m, '#FBF3E6'), wallO = tone(m, '#BBA68A'), roof = tone(m, PAL.rose), roofO = tone(m, '#B48E8B'), win = tone(m, PAL.blue), winO = tone(m, '#8FA3B6');
  let s = E((x0 + x1) / 2, PY, w / 2 + 10, 5, tone(m, '#6E5A44'), ' opacity="0.16"');
  s += R(x0, top, w, base - top, wall, OL(wallO, 2.4));
  s += R(x0 + w / 2 - 3, top, 6, base - top, tone(m, '#E7DACA'));
  s += R(x0, top + (base - top) / 2 - 3, w, 6, tone(m, '#E7DACA'));
  // roof
  s += P(T`M${x0 - 14} ${top + 4}L${(x0 + x1) / 2} ${peak}L${x1 + 14} ${top + 4}Z`, roof, OL(roofO, 2.4));
  let sc = ''; for (let i = 0; i < 6; i++) { const yy = top - 12 - i * 13, half = (yy - peak) / (top + 4 - peak) * (w / 2 + 14); sc += T`M${(x0 + x1) / 2 - half + 6} ${yy}H${(x0 + x1) / 2 + half - 6}`; }
  s += S(sc, roofO, 1.4, ' opacity="0.45"');
  s += C((x0 + x1) / 2, top - 30, 13, win, OL(winO, 2)) + S(T`M${(x0 + x1) / 2 - 13} ${top - 30}H${(x0 + x1) / 2 + 13}M${(x0 + x1) / 2} ${top - 43}V${top - 17}`, winO, 1.6);
  s += R(x1 - 50, peak + 26, 18, 36, tone(m, '#E7DACA'), OL(wallO, 2));   // chimney
  // rooms: up-left window + curtains, up-right a tiny bed, down-left door, down-right a tiny table
  const ux = x0 + 18, uy = top + 14, mh = (base - top) / 2;
  s += R(ux, uy, 56, 40, win, OL(winO, 1.8) + ' rx="3"') + S(T`M${ux + 28} ${uy}V${uy + 40}M${ux} ${uy + 20}H${ux + 56}`, winO, 1.4);
  s += P(T`M${ux - 2} ${uy - 2}H${ux + 14}Q${ux + 8} ${uy + 20} ${ux - 2} ${uy + 42}Z`, tone(m, PAL.butter), OL(tone(m, '#C2B07E'), 1.2));
  s += P(T`M${ux + 58} ${uy - 2}H${ux + 42}Q${ux + 48} ${uy + 20} ${ux + 58} ${uy + 42}Z`, tone(m, PAL.butter), OL(tone(m, '#C2B07E'), 1.2));
  const bx = x0 + w / 2 + 22;
  s += R(bx, top + mh - 24, 60, 14, tone(m, PAL.lilac), OL(tone(m, '#A49BB6'), 1.4) + ' rx="3"') + R(bx - 4, top + mh - 38, 8, 28, tone(m, WOOD.c), OL(tone(m, WOOD.o), 1.2) + ' rx="2"') + E(bx + 12, top + mh - 26, 9, 5, '#FFFFFF', OL(tone(m, '#C9BFD3'), 1));
  s += R(x0 + 36, base - 52, 32, 52, tone(m, PAL.sage), OL(tone(m, '#8FA387'), 1.8) + ' rx="14"') + C(x0 + 61, base - 26, 2.4, tone(m, '#D8B56A'));
  s += R(x0 + 82, base - 44, 30, 26, win, OL(winO, 1.6) + ' rx="3"');
  const tx = x0 + w / 2 + 50;
  s += R(tx - 22, base - 26, 44, 5, tone(m, WOOD.c), OL(tone(m, WOOD.o), 1.2)) + R(tx - 18, base - 22, 4, 22, tone(m, WOOD.s)) + R(tx + 14, base - 22, 4, 22, tone(m, WOOD.s));
  s += E(tx - 6, base - 31, 6, 4, tone(m, PAL.rose)) + E(tx + 8, base - 30, 5, 3.4, '#FFFFFF', OL(tone(m, '#C9BFD3'), 1));
  return s;
}
function rockingHorse(m, cx) {
  const body = tone(m, '#F4ECDF'), bo = tone(m, '#B5A28A'), mane = tone(m, PAL.butter), maneO = tone(m, '#C2AE78'), wd = tone(m, WOOD.c), wo = tone(m, WOOD.o), sad = tone(m, PAL.sage), sadO = tone(m, '#8FA387');
  let s = E(cx, PY, 92, 5, tone(m, '#6E5A44'), ' opacity="0.16"');
  // rocker
  s += P(T`M${cx - 96} ${PY - 26}Q${cx} ${PY + 12} ${cx + 96} ${PY - 26}L${cx + 92} ${PY - 18}Q${cx} ${PY + 20} ${cx - 92} ${PY - 18}Z`, wd, OL(wo, 2.2));
  // legs
  for (const [lx, a] of [[-54, -0.25], [-30, -0.1], [28, 0.1], [52, 0.25]]) s += P(T`M${cx + lx - 5} ${PY - 82}L${cx + lx + 5} ${PY - 82}L${cx + lx + 5 + a * 40} ${PY - 10}L${cx + lx - 5 + a * 40} ${PY - 10}Z`, wd, OL(wo, 1.8));
  // body
  s += P(T`M${cx - 64} ${PY - 112}Q${cx - 70} ${PY - 78} ${cx - 44} ${PY - 74}H${cx + 40}Q${cx + 64} ${PY - 78} ${cx + 58} ${PY - 106}Q${cx + 50} ${PY - 124} ${cx + 20} ${PY - 122}H${cx - 40}Q${cx - 60} ${PY - 124} ${cx - 64} ${PY - 112}Z`, body, OL(bo, 2.4));
  // neck + head
  s += P(T`M${cx + 34} ${PY - 118}Q${cx + 42} ${PY - 160} ${cx + 60} ${PY - 178}Q${cx + 86} ${PY - 190} ${cx + 98} ${PY - 168}Q${cx + 104} ${PY - 154} ${cx + 92} ${PY - 148}Q${cx + 78} ${PY - 146} ${cx + 70} ${PY - 140}Q${cx + 62} ${PY - 128} ${cx + 58} ${PY - 108}Z`, body, OL(bo, 2.4));
  s += P(T`M${cx + 62} ${PY - 186}L${cx + 66} ${PY - 202}L${cx + 74} ${PY - 186}Z`, body, OL(bo, 2));
  s += C(cx + 80, PY - 170, 3.2, tone(m, '#5E4C42')) + C(cx + 81, PY - 171, 1, '#FFFFFF') + E(cx + 84, PY - 162, 5, 3, tone(m, '#F2C7C7'), ' opacity="0.8"');
  s += S(T`M${cx + 96} ${PY - 158}Q${cx + 86} ${PY - 154} ${cx + 74} ${PY - 158}`, bo, 1.6);
  // mane + tail (butter yarn)
  s += P(T`M${cx + 58} ${PY - 186}Q${cx + 36} ${PY - 170} ${cx + 32} ${PY - 124}Q${cx + 44} ${PY - 140} ${cx + 48} ${PY - 156}Q${cx + 52} ${PY - 172} ${cx + 64} ${PY - 180}Z`, mane, OL(maneO, 1.8));
  s += P(T`M${cx - 62} ${PY - 116}Q${cx - 86} ${PY - 114} ${cx - 90} ${PY - 88}Q${cx - 78} ${PY - 96} ${cx - 64} ${PY - 100}Z`, mane, OL(maneO, 1.8));
  // saddle + handle
  s += P(T`M${cx - 30} ${PY - 122}Q${cx - 4} ${PY - 132} ${cx + 22} ${PY - 122}L${cx + 18} ${PY - 98}Q${cx - 6} ${PY - 92} ${cx - 26} ${PY - 98}Z`, sad, OL(sadO, 2));
  s += S(T`M${cx + 56} ${PY - 150}H${cx + 44}`, wo, 3.4);
  s += E(cx - 40, PY - 112, 10, 4, '#FFFFFF', ' opacity="0.6"');
  return s;
}
function bedCorner(m, x0) {
  const x1 = x0 + 268, wd = tone(m, WOOD.l), wo = tone(m, WOOD.o), mat = tone(m, '#FBF6EE');
  let s = E((x0 + x1) / 2, PY, 140, 5, tone(m, '#6E5A44'), ' opacity="0.16"');
  // headboard (rounded) at the left
  s += P(T`M${x0} ${PY - 4}V${PY - 136}Q${x0} ${PY - 166} ${x0 + 30} ${PY - 166}Q${x0 + 60} ${PY - 166} ${x0 + 60} ${PY - 136}V${PY - 4}Z`, wd, OL(wo, 2.4));
  s += P(poly(starPts(x0 + 30, PY - 136, 11, 5)), tone(m, PAL.butter), OL(tone(m, '#C2AE78'), 1.4));
  // footboard low at the right
  s += R(x1 - 22, PY - 98, 22, 94, wd, OL(wo, 2.2) + ' rx="6"');
  // mattress + quilt (patchwork, scalloped hem)
  s += R(x0 + 50, PY - 92, x1 - x0 - 66, 22, mat, OL(tone(m, '#C9B79C'), 2) + ' rx="6"');
  const qx0 = x0 + 66, qx1 = x1 - 26, qy = PY - 82, qh = 56;
  const cols = [PAL.blue, PAL.butter, PAL.rose, PAL.sage, PAL.lilac, PAL.peach];
  let quilt = ''; const pw = (qx1 - qx0) / 6;
  for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) quilt += R(qx0 + i * pw, qy + j * qh / 2, pw, qh / 2, tone(m, cols[(i + j * 3) % 6]));
  s += `<g>${quilt}</g>` + R(qx0, qy, qx1 - qx0, qh, 'none', OL(tone(m, '#B5A28A'), 2) + ' rx="4"');
  let st = ''; for (let i = 1; i < 6; i++) st += T`M${qx0 + i * pw} ${qy + 3}V${qy + qh - 3}`; st += T`M${qx0 + 3} ${qy + qh / 2}H${qx1 - 3}`;
  s += S(st, '#FFFFFF', 1.4, ' stroke-dasharray="3 3" opacity="0.75"');
  let hem = ''; const nS = 10; for (let i = 0; i < nS; i++) hem += T`M${qx0 + i * (qx1 - qx0) / nS} ${qy + qh}a${(qx1 - qx0) / nS / 2} 6 0 0 0 ${(qx1 - qx0) / nS} 0`;
  s += P(hem, tone(m, PAL.blue), OL(tone(m, '#8FA3B6'), 1.4));
  // pillow + a soft star plush
  s += P(T`M${x0 + 62} ${PY - 104}Q${x0 + 60} ${PY - 124} ${x0 + 80} ${PY - 122}H${x0 + 128}Q${x0 + 142} ${PY - 122} ${x0 + 140} ${PY - 104}Q${x0 + 140} ${PY - 90} ${x0 + 124} ${PY - 90}H${x0 + 76}Q${x0 + 62} ${PY - 90} ${x0 + 62} ${PY - 104}Z`, tone(m, '#FFFDF8'), OL(tone(m, '#C9B79C'), 2));
  s += P(poly(starPts(x0 + 192, PY - 100, 20, 10, 5, -Math.PI / 2 - 0.2)), tone(m, PAL.butter), OL(tone(m, '#C2AE78'), 2));
  s += C(x0 + 187, PY - 101, 1.6, tone(m, '#7D6A58')) + C(x0 + 197, PY - 102, 1.6, tone(m, '#7D6A58')) + S(T`M${x0 + 189} ${PY - 96}Q${x0 + 192} ${PY - 93} ${x0 + 195} ${PY - 96}`, tone(m, '#7D6A58'), 1.2);
  // legs
  s += R(x0 + 60, PY - 10, 10, 8, wo) + R(x1 - 40, PY - 10, 10, 8, wo);
  return s;
}
function basket(m, cx) {
  const wk = tone(m, '#E2C99C'), wkO = tone(m, '#AF9467'), wkS = tone(m, '#CDB283');
  let s = E(cx, PY, 54, 5, tone(m, '#6E5A44'), ' opacity="0.16"');
  // plush toys peeking out: a soft dino (sage), a ball (rose), a plush star (butter) — no answer animals
  s += P(T`M${cx - 26} ${PY - 64}Q${cx - 34} ${PY - 104} ${cx - 10} ${PY - 110}Q${cx + 8} ${PY - 112} ${cx + 8} ${PY - 94}Q${cx + 8} ${PY - 82} ${cx - 2} ${PY - 64}Z`, tone(m, PAL.sage), OL(tone(m, '#8FA387'), 2));
  for (const [dx, dy] of [[-30, -84], [-27, -98], [-18, -108]]) s += P(T`M${cx + dx} ${PY + dy}l-7 -3l5 -5Z`, tone(m, '#AFC4A4'), OL(tone(m, '#8FA387'), 1.2));
  s += C(cx - 2, PY - 98, 2.6, tone(m, '#5E4C42')) + C(cx - 1.4, PY - 98.8, 0.8, '#FFFFFF') + E(cx + 2, PY - 92, 3, 1.8, tone(m, '#F2C7C7'), ' opacity="0.7"');
  s += C(cx + 24, PY - 68, 18, tone(m, PAL.rose), OL(tone(m, '#B98F8C'), 2)) + S(T`M${cx + 8} ${PY - 72}Q${cx + 24} ${PY - 60} ${cx + 41} ${PY - 72}`, tone(m, '#FFF7E8'), 4);
  s += P(poly(starPts(cx + 2, PY - 74, 16, 8, 5, -Math.PI / 2 + 0.3)), tone(m, PAL.butter), OL(tone(m, '#C2AE78'), 1.8));
  // basket body (woven)
  s += P(T`M${cx - 50} ${PY - 64}H${cx + 50}L${cx + 42} ${PY - 4}Q${cx + 40} ${PY} ${cx + 34} ${PY}H${cx - 34}Q${cx - 40} ${PY} ${cx - 42} ${PY - 4}Z`, wk, OL(wkO, 2.2));
  let wv = ''; for (let r = 0; r < 4; r++) wv += T`M${cx - 48 + r * 2} ${PY - 50 + r * 13}H${cx + 48 - r * 2}`;
  s += S(wv, wkS, 2.2);
  let vv = ''; for (let i = -4; i <= 4; i++) vv += T`M${cx + i * 10.5} ${PY - 62}L${cx + i * 9} ${PY - 2}`;
  s += S(vv, wkS, 1.4, ' opacity="0.7"');
  s += R(cx - 54, PY - 70, 108, 10, lt(wk, 0.15), OL(wkO, 2) + ' rx="5"');
  return s;
}
function mid(m) {
  const defs = rg('lg', [[0, GLOW, 0.75], [0.45, GLOW, 0.28], [1, GLOW, 0]]) + rg('ng', [[0, '#E8E0FF', 0.55], [1, '#E8E0FF', 0]]);
  let s = '';
  // the opaque wall band: wainscot (same colour as the far wainscot), cream skirting board, the back floor strip
  s += R(0, MID_WALL, W, 300 - MID_WALL, WAINSCOT[m]);
  s += R(-4, 270, W + 8, 16, tone(m, '#FBF3E6'), OL(tone(m, CREAM_O), 1.6)) + S('M0 273H1200', '#FFFFFF', 1.6, ' opacity="0.8"');
  s += R(0, 286, W, 14, tone(m, '#D6AE7C')) + R(0, 286, W, 3, tone(m, '#8C6A44'), ' opacity="0.25"');
  // furniture (none crosses the tile edge: mirrored joins stay clean)
  if (m === 'night') s += C(NIGHTLIGHT.x, NIGHTLIGHT.y - 30, 70, 'url(#ng)');
  s += toyShelf(m);
  s += bookStack(m, 300);
  s += dollhouse(m, 338);
  s += rockingHorse(m, 676);
  s += bedCorner(m, 800);
  s += basket(m, 1128);
  return svg(1200, 300, s, defs, `toy room furniture (${m}); wall band from y ${MID_WALL}; base y ${MID_BASE}`);
}

// =====================================================================================================
// GROUND (0 0 1200 260): floorboards + the play rug band
// =====================================================================================================
function ground(m) {
  const fc = tone(m, FLOOR.c), fs = tone(m, FLOOR.s), fl = tone(m, FLOOR.l), fline = tone(m, FLOOR.line);
  const rc = RUG_BOTTOM[m], rs = tone(m, RUG.s), rst = tone(m, RUG.st);
  let s = '';
  // floorboards: 2 rows (perspective: the nearer row taller), butt joints staggered (periods 300 / 240 divide 1200)
  s += R(0, GROUND_LINE, W, RUG_TOP - GROUND_LINE + 8, fc);
  s += R(0, GROUND_LINE, W, 4, fs, ' opacity="0.7"');
  s += S(T`M0 ${GROUND_LINE + 14}H1200`, fline, 1.6, ' opacity="0.8"');
  let j = ''; for (let x = 60; x < W; x += 300) j += T`M${x} ${GROUND_LINE + 2}V${GROUND_LINE + 14}`; for (let x = 180; x < W; x += 240) j += T`M${x} ${GROUND_LINE + 14}V${RUG_TOP}`;
  s += S(j, fline, 1.4, ' opacity="0.7"');
  let gr = ''; for (let x = 0; x < W; x += 100) gr += T`M${x + 14} ${GROUND_LINE + 22}q30 -2 60 0M${x + 40} ${GROUND_LINE + 9}q20 -1.5 40 0`;
  s += S(gr, fl, 1.4, ' opacity="0.7"');
  // rug: cream body, faded scalloped border (period 60, 4 alternating pastel tints → period 240), stitch line, weave dots
  s += R(0, RUG_TOP + 4, W, 260 - RUG_TOP - 4, rc);
  const cols = [PAL.rose, PAL.sage, PAL.butter, PAL.blue].map(c => mix(tone(m, c), rc, 0.58));
  let sc = '';
  for (let i = 0; i < 20; i++) { const x = i * 60; sc += P(T`M${x} ${RUG_TOP + 10}Q${x} ${RUG_TOP - 4} ${x + 30} ${RUG_TOP - 4}Q${x + 60} ${RUG_TOP - 4} ${x + 60} ${RUG_TOP + 10}V${RUG_TOP + 26}H${x}Z`, cols[i % 4]); }
  s += sc;
  s += R(0, RUG_TOP + 22, W, 12, rc);
  // scallop outlines + a cream band, then the stitch line
  let so = ''; for (let i = 0; i < 20; i++) { const x = i * 60; so += T`M${x} ${RUG_TOP + 10}Q${x} ${RUG_TOP - 4} ${x + 30} ${RUG_TOP - 4}Q${x + 60} ${RUG_TOP - 4} ${x + 60} ${RUG_TOP + 10}`; }
  s += S(so, rst, 1.8);
  let dots = ''; for (let i = 0; i < 20; i++) dots += C(i * 60 + 30, RUG_TOP + 8, 3.2, lt(rc, 0.4), ' opacity="0.9"');
  s += dots;
  s += S(T`M0 ${RUG_TOP + 24}H1200`, rst, 2, ' stroke-dasharray="8 4" opacity="0.7"');
  s += S(T`M0 ${RUG_TOP + 31}H1200`, rs, 3, ' opacity="0.6"');
  // soft weave: tiny diamonds in rows (period 60), fading toward the bottom (bottom 40 px plain = RUG_BOTTOM fill)
  let wv = '';
  for (let r = 0; r < 4; r++) { const y = RUG_TOP + 58 + r * 34, off = r % 2 ? 30 : 0; for (let x = off; x < W + 30; x += 60) wv += P(T`M${x} ${y - 4}L${x + 4} ${y}L${x} ${y + 4}L${x - 4} ${y}Z`, rs, ` opacity="${f(0.75 - r * 0.15)}"`); }
  s += wv;
  // the floor shadow just under the skirting (ties the floor to the wall)
  s += R(0, GROUND_LINE, W, 10, 'url(#fsh)');
  const defs = lg('fsh', [[0, tone(m, '#6E5034'), 0.28], [1, tone(m, '#6E5034'), 0]], V);
  return svg(1200, 260, s, defs, `floorboards + play rug (${m}); rug bottom ${rc}`);
}

// =====================================================================================================
// TREE = a big potted fiddle-leaf plant (0 0 260 420, base (130, 416))
// =====================================================================================================
function tree(m) {
  const lc = tone(m, '#A9C79E'), ls = tone(m, '#8FB386'), ll = tone(m, '#C8DDBC'), lo = tone(m, '#6F9168'), stem = tone(m, '#8AA47E');
  const pot = tone(m, '#F6EEE2'), potS = tone(m, '#E3D6C3'), potO = tone(m, '#B5A28A');
  let s = '';
  // stems
  s += S('M130 318Q128 250 118 196M130 318Q136 240 150 160M130 318Q124 270 92 238M130 318Q140 280 176 236M130 318Q132 220 128 120', stem, 4.4);
  // leaves: [x, y, len, angle(deg), width]
  const leaves = [[92, 238, 60, -150, 30], [176, 236, 62, -30, 30], [118, 196, 66, -120, 34], [150, 160, 68, -55, 34], [128, 120, 70, -92, 34],
    [100, 150, 56, -140, 28], [166, 112, 58, -40, 28], [124, 250, 50, -160, 26], [140, 214, 52, -20, 26], [112, 160, 48, -100, 24], [158, 196, 50, -70, 24], [84, 196, 52, -170, 26], [190, 186, 54, -10, 26], [140, 82, 52, -75, 26], [110, 92, 50, -112, 26]];
  for (const [x, y, len, ang, wdt] of leaves) {
    const a = ang * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), px = -sa, py = ca;
    const tip = [x + ca * len, y + sa * len], m1 = [x + ca * len * 0.45, y + sa * len * 0.45];
    const d = T`M${x} ${y}Q${m1[0] + px * wdt} ${m1[1] + py * wdt} ${tip[0]} ${tip[1]}Q${m1[0] - px * wdt * 0.9} ${m1[1] - py * wdt * 0.9} ${x} ${y}Z`;
    s += P(d, lc, OL(lo, 2));
    s += P(T`M${x} ${y}Q${m1[0] - px * wdt * 0.9} ${m1[1] - py * wdt * 0.9} ${tip[0]} ${tip[1]}Q${m1[0] - px * wdt * 0.2} ${m1[1] - py * wdt * 0.2} ${x} ${y}Z`, ls, ' opacity="0.7"');
    s += S(T`M${x + ca * 4} ${y + sa * 4}Q${m1[0] + px * 3} ${m1[1] + py * 3} ${tip[0] - ca * 6} ${tip[1] - sa * 6}`, ll, 1.6, ' opacity="0.9"');
    s += E(m1[0] + px * wdt * 0.35, m1[1] + py * wdt * 0.35, len * 0.12, wdt * 0.12, '#FFFFFF', ` opacity="0.35" transform="rotate(${f(ang)} ${f(m1[0] + px * wdt * 0.35)} ${f(m1[1] + py * wdt * 0.35)})"`);
  }
  // pot (cream, with a soft sage band and a little painted heart-free dot row)
  s += E(130, 416, 62, 5, tone(m, '#6E5A44'), ' opacity="0.18"');
  s += P('M76 318H184L172 410Q171 416 164 416H96Q89 416 88 410Z', pot, OL(potO, 2.6));
  s += P('M150 318H184L172 410Q171 416 164 416H150Q162 360 150 318Z', potS, ' opacity="0.7"');
  s += R(70, 306, 120, 18, lt(pot, 0.2), OL(potO, 2.4) + ' rx="6"');
  s += P('M82 352H178L176 368H84Z', tone(m, PAL.sage), ' opacity="0.8"');
  for (let i = 0; i < 5; i++) s += C(96 + i * 17, 388, 3, tone(m, PAL.rose), ' opacity="0.85"');
  s += E(96, 336, 6, 14, '#FFFFFF', ' opacity="0.4"');
  // soil peek
  s += E(130, 309, 52, 4, tone(m, '#8C6F55'), ' opacity="0.6"');
  return svg(260, 420, s);
}

// =====================================================================================================
// SUN, MOON, CLOUDS, NIGHT-LIGHT, PINWHEEL
// =====================================================================================================
function sun() {
  const d = rg('h', [[0, '#FFF6DC', 0.9], [0.45, '#FFF0C8', 0.42], [1, '#FFF0C8', 0]]);
  let rays = ''; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, r0 = 54, r1 = i % 2 ? 66 : 72; rays += T`M${100 + Math.cos(a) * r0} ${100 + Math.sin(a) * r0}L${100 + Math.cos(a) * r1} ${100 + Math.sin(a) * r1}`; }
  return svg(200, 200, C(100, 100, 98, 'url(#h)') + S(rays, '#FFEDB8', 6) + C(100, 100, 46, '#FFEFC0', OL('#F0D49A', 4)) + C(100, 100, 38, '#FFF6DC') + E(86, 84, 13, 8, '#FFFFFF', ' opacity="0.85" transform="rotate(-35 86 84)"'), d);
}
function moon() {
  // a friendly sleepy crescent (cream), soft halo, closed smiling eye, rosy cheek
  const defs = rg('mh', [[0, '#FFF6DA', 0.45], [0.55, '#E8E2FF', 0.18], [1, '#E8E2FF', 0]]);
  const cres = 'M118 30A72 72 0 1 0 170 132A58 58 0 1 1 118 30Z';
  let s = C(100, 100, 98, 'url(#mh)');
  s += P(cres, '#FFF3D2', OL('#E2CC98', 4));
  s += S('M100 40Q60 58 52 104', '#FFFFFF', 5, ' opacity="0.55"');
  s += S('M62 96Q70 104 78 96', '#9E8660', 3.6) + E(76, 116, 8, 5, '#F2B9AE', ' opacity="0.7"') + S('M78 128Q86 134 94 128', '#9E8660', 3);
  s += C(58, 140, 4, '#F2E3BC', ' opacity="0.9"') + C(84, 150, 3, '#F2E3BC', ' opacity="0.9"');
  return svg(200, 200, s, defs);
}
function cloud(type) {
  const blobs = type === 'a' ? [[70, 92, 38], [118, 70, 50], [172, 62, 44], [214, 84, 36], [250, 100, 26], [40, 108, 22]] : [[60, 96, 28], [100, 80, 36], [148, 74, 40], [196, 86, 32], [236, 100, 24], [34, 108, 18]];
  let body = blob(blobs);
  body += `M20 106Q20 124 44 124L262 124Q282 124 280 108L276 98L22 98Z`;
  const shade = `M20 112Q24 128 46 128L260 128Q282 128 282 112Q270 118 250 116Q200 122 150 116Q100 122 60 116Q34 118 20 112Z`;
  return svg(300, 140, P(body, '#FFFFFF') + P(shade, '#E9E3F0', ' opacity="0.95"') + E(108, 58, 22, 9, '#FFFFFF', ' opacity="0.9"'));
}
function nightlight() {
  // star projector: a lilac-cream dome with star cut-outs on a round cream base; base anchor (80, 196)
  const base = '#F6EEE2', baseO = '#A99DBA', dome = '#E6DEF2', domeS = '#D2C7E6', glow = '#FFF3D0';
  let s = E(80, 194, 58, 6, '#6E5A70', ' opacity="0.16"');
  s += P('M28 196Q24 196 24 190V168Q24 158 34 156H126Q136 158 136 168V190Q136 196 132 196Z', base, OL(baseO, 3));
  s += R(28, 164, 104, 6, '#FFFFFF', ' opacity="0.55" rx="3"');
  s += C(80, 180, 7, '#D6CFE3', OL(baseO, 2)) + C(78, 178, 2.2, '#FFFFFF');
  s += P('M30 158Q30 64 80 62Q130 64 130 158Z', dome, OL(baseO, 3));
  s += P('M80 62Q130 64 130 158H106Q112 92 80 62Z', domeS, ' opacity="0.7"');
  for (const [x, y, r] of [[80, 100, 13], [54, 126, 9], [106, 126, 9], [62, 88, 6], [98, 86, 6], [80, 140, 7]]) s += P(poly(starPts(x, y, r, r * 0.48)), glow, OL('#C9B48A', 1.2));
  s += E(52, 96, 6, 18, '#FFFFFF', ' opacity="0.5" transform="rotate(20 52 96)"');
  s += C(80, 60, 7, '#F2E3BC', OL(baseO, 2));
  return svg(160, 200, s);
}
function windmillWheel() {
  const cx = 100, cy = 100, R1 = 92;
  const ol = '#9C90AE';
  const vanes = [['#F1D0BD', '#DDB3A0'], ['#D8CFE8', '#BCB0D4'], ['#CCE3C6', '#AACBA3'], ['#F2E6C0', '#D9C894']];   // peach, lilac, mint, butter (muted)
  let s = C(cx, cy, 96, 'url(#wg)');
  for (let i = 0; i < 4; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 2;
    const p = (ang, r) => [cx + Math.cos(ang) * r, cy + Math.sin(ang) * r];
    const tip = p(a, R1), fold = p(a + Math.PI / 2 * 0.62, R1 * 0.62), base = p(a + Math.PI / 2, 10), c0 = p(a - 0.25, 8);
    const [col, shd] = vanes[i];
    s += P(T`M${c0[0]} ${c0[1]}L${tip[0]} ${tip[1]}Q${p(a + 0.55, R1 * 0.98)[0]} ${p(a + 0.55, R1 * 0.98)[1]} ${fold[0]} ${fold[1]}L${base[0]} ${base[1]}Z`, col, OL(ol, 2.6));
    s += P(T`M${tip[0]} ${tip[1]}Q${p(a + 0.4, R1 * 0.55)[0]} ${p(a + 0.4, R1 * 0.55)[1]} ${cx} ${cy}L${base[0]} ${base[1]}L${fold[0]} ${fold[1]}Q${p(a + 0.55, R1 * 0.98)[0]} ${p(a + 0.55, R1 * 0.98)[1]} ${tip[0]} ${tip[1]}Z`, shd, ' opacity="0.75"');
    s += S(T`M${p(a + 0.05, 22)[0]} ${p(a + 0.05, 22)[1]}L${p(a + 0.02, R1 * 0.78)[0]} ${p(a + 0.02, R1 * 0.78)[1]}`, '#FFFFFF', 3, ' opacity="0.6"');
  }
  s += C(cx, cy, 13, '#FBF5E8', OL(ol, 3)) + C(cx - 3.5, cy - 3.5, 4, '#FFFFFF') + C(cx, cy, 3.2, '#CFC3DC');
  return svg(200, 200, s, rg('wg', [[0, '#FFFFFF', 0.35], [0.7, '#FFFFFF', 0.12], [1, '#FFFFFF', 0]]));
}

// =====================================================================================================
// PARTICLES (0 0 32 32). Tintable by render (keep near-white): dot, confetti_a, confetti_b, mote, sparkle, star.
// =====================================================================================================
function particles() {
  const out = {};
  out.mote = svg(32, 32, C(16, 16, 15, 'url(#m)') + C(16, 16, 3, '#FFFBEE', ' opacity="0.9"'), rg('m', [[0, '#FFF7E2', 0.8], [0.4, '#FFF1D4', 0.3], [1, '#FFF1D4', 0]]));
  out.sparkle = svg(32, 32, C(16, 16, 15, 'url(#k)') + P('M16 1Q17.7 14.3 31 16Q17.7 17.7 16 31Q14.3 17.7 1 16Q14.3 14.3 16 1Z', '#FFF6DA') + P('M16 7.5Q16.9 15.1 24.5 16Q16.9 16.9 16 24.5Q15.1 16.9 7.5 16Q15.1 15.1 16 7.5Z', '#FFFFFF'),
    rg('k', [[0, '#FFF8E0', 0.6], [1, '#FFF8E0', 0]]));
  out.star = svg(32, 32, C(16, 16, 15, 'url(#t)') + P(poly(starPts(16, 16.8, 11.5, 5.4)), '#FFF3CF', OL('#FFF3CF', 2.4)) + P(poly(starPts(15.6, 16.2, 6.5, 3)), '#FFFFFF'),
    rg('t', [[0, '#FFF6DA', 0.45], [1, '#FFF6DA', 0]]));
  out.dot = svg(32, 32, C(16, 16, 13, '#FFFFFF') + P('M3 16a13 13 0 1 0 26 0a13 13 0 1 0 -26 0ZM3.6 14.8a11.2 11.2 0 1 0 22.4 0a11.2 11.2 0 1 0 -22.4 0Z', '#DADADA', ' fill-rule="evenodd"') + E(11.5, 11, 4.2, 2.8, '#FFFFFF', ' transform="rotate(-35 11.5 11)"'));
  out.confetti_a = svg(32, 32, `<g transform="rotate(18 16 16)"><rect x="8" y="11" width="16" height="10" rx="2.5" fill="#FFFFFF"/><rect x="8" y="16.5" width="16" height="4.5" rx="2" fill="#D8D8D8"/></g>`);
  out.confetti_b = svg(32, 32, S('M5 21Q9 11 13 19T21 17T27 11', '#DADADA', 4.6) + S('M5 20.3Q9 10.3 13 18.3T21 16.3T27 10.3', '#FFFFFF', 2.6));
  // petal = a tiny confetti STAR (soft gold with a pink-cream shine; not tinted by render)
  out.petal = svg(32, 32, `<g transform="rotate(-14 16 16)">` + P(poly(starPts(16, 17, 13, 6.2)), '#F7D98A', OL('#C9A458', 1.8)) + P(poly(starPts(15.4, 16, 7, 3.2)), '#FFF0C4') + C(12, 12, 2, '#FFFFFF', ' opacity="0.9"') + `</g>`);
  // dust: a soft cream puff (warm, for the toy room)
  out.dust = svg(32, 32, C(13, 18, 10, 'url(#d)') + C(20, 14, 10, 'url(#d)') + C(19, 21, 9, 'url(#d)'), rg('d', [[0, '#FFFBF2', 0.95], [0.6, '#EADFCC', 0.5], [1, '#EADFCC', 0]]));
  // hay = RUG FUZZ: a small fluffy cream tuft with a few soft fibre curls (beige edge so it reads on the cream rug)
  const fz = [[10, 19, 5.5], [15.5, 15, 6.5], [21.5, 17, 5.8], [16, 21, 6]];
  out.hay = svg(32, 32, P(blob(fz), '#D8C6AA', OL('#D8C6AA', 2.2) + ' opacity="0.8"') + P(blob(fz), '#F1E6D4') + P(blob(fz.map(([x, y, r]) => [x - 0.3, y - r * 0.2, r * 0.8])), '#FFFBF3') +
    S('M5 12Q7 9 9.5 11M24 9Q27 8 27.5 11.5M26 24Q29 25 28 28M6 25Q4 28 7 29', '#D3BF9F', 1.3) + E(13, 13, 2.2, 1.3, '#FFFFFF'));
  // splash: a flat ring with two tiny hops (kept: harmless)
  out.splash = svg(32, 32, E(16, 22, 13, 5, 'none', OL('#FFFFFF', 2.2) + ' opacity="0.9"') + E(16, 22, 7, 2.6, 'none', OL('#FFFFFF', 1.4) + ' opacity="0.6"') + C(8, 13, 1.8, '#FFFFFF') + C(24, 12, 1.6, '#FFFFFF') + C(16, 9, 1.4, '#FFFFFF', ' opacity="0.8"'));
  // droplet: a little soap-bubble droplet with a highlight (kept)
  out.droplet = svg(32, 32, P('M16 3Q24 15 24 20Q24 28 16 28Q8 28 8 20Q8 15 16 3Z', '#E6ECF6', OL('#B3C0D8', 1.6)) + E(12.5, 19, 2, 3.6, '#FFFFFF', ' opacity="0.9"'));
  return out;
}

// =====================================================================================================
const OLD = { env: ['far_sunny', 'far_breezy', 'far_rain', 'far_rainbow', 'mid_sunny', 'mid_breezy', 'mid_rain', 'mid_rainbow', 'ground_sunny', 'ground_breezy', 'ground_rain', 'ground_rainbow', 'tree_sunny', 'tree_breezy', 'tree_rain', 'tree_rainbow', 'cloud_rain', 'rainbow'],
  particles: ['rain', 'leaf_a', 'leaf_b', 'fluff'] };
function main() {
  const env = path.join(A, 'env'), par = path.join(A, 'particles');
  fs.mkdirSync(env, { recursive: true }); fs.mkdirSync(par, { recursive: true });
  const wr = (dir, n, s) => fs.writeFileSync(path.join(dir, n + '.svg'), s);
  for (const m of MOODS) { wr(env, 'far_' + m, far(m)); wr(env, 'mid_' + m, mid(m)); wr(env, 'ground_' + m, ground(m)); wr(env, 'tree_' + m, tree(m)); }
  wr(env, 'sun', sun()); wr(env, 'moon', moon()); wr(env, 'cloud_a', cloud('a')); wr(env, 'cloud_b', cloud('b')); wr(env, 'windmill_wheel', windmillWheel()); wr(env, 'nightlight', nightlight());
  const ps = particles();
  for (const k of Object.keys(ps)) wr(par, k, ps[k]);
  const gone = [];
  for (const [dir, list] of [[env, OLD.env], [par, OLD.particles]]) for (const n of list) { const p = path.join(dir, n + '.svg'); if (fs.existsSync(p)) { fs.unlinkSync(p); gone.push(path.relative(A, p)); } }
  console.log('wrote env (' + MOODS.length * 4 + ' layers + sun, moon, clouds, pinwheel, nightlight) and particles: ' + Object.keys(ps).join(', '));
  if (gone.length) console.log('deleted: ' + gone.join(', '));
}
module.exports = {
  MOODS, SKY, SKYC, WALL, WAINSCOT, WAINS_FILL, RUG_BOTTOM, FLOOR: FLOOR_C, RIM, TINT, LAMP_ON, CLOCK_TIME,
  SEA: WAINS_FILL, MEADOW: WAINS_FILL, SAND: RUG_BOTTOM, LAWN: RUG_BOTTOM, SAND_BOTTOM: RUG_BOTTOM, LAWN_BOTTOM: RUG_BOTTOM,
  MID_BASE, MID_WALL, GROUND_LINE, FAR_BOTTOM, HORIZON, WALL_TOP, PANES, PANE_BOX, FRAME, PY, RUG_TOP, PALM, WINDMILL, LAMP, NIGHTLIGHT,
};
if (require.main === module) main();
