// Tobi's Chalk Dots: café-terrace street environment + particle art generator (100 % original, hand-laid flat-cartoon SVG).
// Writes game/assets/default/env/{far,mid,ground}_{morning,noon,sunset,night}.svg, env/{sun,moon,cloud_a,cloud_b,glow}.svg
// and game/assets/default/particles/{firefly,feather,splash,dust}.svg (the other particles are kept as they are). (DESIGN §4.3)
// Usage: node tools/art_env.js        Preview scenes + seam proof: node tools/env_scenes.js
//
// Tiling: every tileable layer is 1200 wide. Periodic patterns use periods that divide 1200, and every prop that crosses
// x = 0 / 1200 is drawn twice (at x and x -/+ 1200), so the left and right edges match pixel for pixel.
// Geometry is identical in all four moods (only colours change; night adds lit glass + bulb halos at the same spots)
// so render can crossfade moods layer by layer.
// Colour rule (DESIGN §3): calm, warm, slightly desaturated street; no answer hue in a large area.
//
// Layer anchors (viewBox px; env_scenes.js envLayout() has the screen maths) — unchanged from Kiki's street:
//   far     0 0 1200 720 : skyline (rooftops, a Ferris wheel, a domed hall, a belfry clock tower, a spire); base y 720;
//                          everything above y ≈ 200 is transparent. Only the part above the café roofs is seen.
//   mid     0 0 1200 300 : café shopfronts with striped awnings, terrace tables, bay trees, string lights, a tram-stop
//                          pole and 2 globe lamps; bases on y 290 (MID_BASE) = the back edge of the sidewalk.
//                          Lamp globes: MID_LAMPS (for render's night glow) — same coordinates as before.
//   ground  0 0 1200 260 : y 0 = back edge of the sidewalk (wall line), cobbles to y 160, GROUND_LINE = 150 = groundY,
//                          curb 160–186, gutter 186–192, road 192–260 (dashed line at y 232). Bottom row = ROAD[m].
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const W = 1200;
const MOODS = ['morning', 'noon', 'sunset', 'night'];
const MID_BASE = 290, GROUND_LINE = 150;
const MID_LAMPS = [{ x: 300, y: 62 }, { x: 900, y: 62 }];   // globe centres in mid viewBox px (render.js copies these)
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
const rg = (id, stops, extra = '') => `<radialGradient id="${id}"${extra}>` + stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a !== 1 ? ` stop-opacity="${a}"` : ''}/>`).join('') + '</radialGradient>';
function svg(w, h, body, defs = '', comment = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${comment ? `<!-- ${comment} -->` : ''}${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
}
// draw fn(x) once, plus a wrapped copy if it crosses an edge (l / r = horizontal extent left / right of x)
const wrap = (fn, x, l, r) => fn(x) + (x + r > W ? fn(x - W) : '') + (x - l < 0 ? fn(x + W) : '');
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rtop = (x, y, w, h, r) => `M${f(x)} ${f(y + h)}V${f(y + r)}Q${f(x)} ${f(y)} ${f(x + r)} ${f(y)}H${f(x + w - r)}Q${f(x + w)} ${f(y)} ${f(x + w)} ${f(y + r)}V${f(y + h)}Z`;
const arch = (x, y, w, h) => `M${f(x)} ${f(y + h)}V${f(y + w / 2)}A${f(w / 2)} ${f(w / 2)} 0 0 1 ${f(x + w)} ${f(y + w / 2)}V${f(y + h)}Z`;
const circ = (x, y, r) => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;

// ---------------- palettes ----------------
// exact sky gradient per mood (DESIGN §3); render paints top → bottom (y 0 → the wall line); sunset also blends a lilac top
const SKY = { morning: ['#BFE3F2', '#FFF0D6'], noon: ['#79C3EC', '#D8F0FA'], sunset: ['#F7A97B', '#FFE3B0'], night: ['#1F2A52', '#46527E'] };
const SKY_LILAC = '#B58FC4';
const INK = '#3E3A4A';
// mood grading of the (noon-authored) street colours — unchanged, so ROAD[] in render.js stays valid
const GRADE = { morning: ['#FFF1D8', 0.12], noon: ['#FFFFFF', 0], sunset: ['#E99A73', 0.2], night: ['#26305C', 0.6] };
const g8 = (c, m) => mix(c, GRADE[m][0], GRADE[m][1]);
const dk = (c, t = 0.36) => mix(c, INK, t), lt = (c, t = 0.35) => mix(c, '#FFFFFF', t);
const LIT = '#FFD98A', LIT2 = '#FFEBB8', DARKWIN = '#3A4472';
const ROAD = {}; for (const m of MOODS) ROAD[m] = g8('#8C8A8F', m);   // fill below the ground tile

// distant skyline: haze colour mixes toward the sky bottom
const FAR_INK = { morning: '#8E9CB8', noon: '#7A8FA6', sunset: '#9C7088', night: '#151C3C' };
const farCol = (m, t) => mix(SKY[m][1], FAR_INK[m], t);

// =====================================================================================================
// FAR: distant skyline (0 0 1200 720), bottom anchored
// =====================================================================================================
function far(m) {
  const B = 720, night = m === 'night';
  const back = farCol(m, night ? 0.3 : 0.24), front = farCol(m, night ? 0.52 : 0.45);
  const frontD = mix(front, FAR_INK[m], 0.22), frontL = mix(front, SKY[m][1], night ? 0.14 : 0.32);
  const win = night ? LIT : mix(front, SKY[m][1], 0.4);
  let o = '';
  // --- back layer: rows of mansard rooftops with chimney pots (fixed rng → same in every mood)
  const r = rng(311);
  let x = -20;
  while (x < W - 20) {
    const w = 64 + r() * 52, h = 262 + r() * 70, rh = 26 + r() * 10, ch = r(), cx = x;
    o += wrap(xx => {
      let s = R(xx, B - h + rh, w, h - rh, back) + P(poly([[xx - 3, B - h + rh], [xx + 10, B - h], [xx + w - 10, B - h], [xx + w + 3, B - h + rh]]), back);
      if (ch < 0.75) s += R(xx + w * (0.2 + ch * 0.5), B - h - 18, 12, 20, back) + R(xx + w * (0.2 + ch * 0.5) - 2, B - h - 21, 16, 4, back);
      return s;
    }, cx, 4, w + 4);
    x += w * (0.78 + r() * 0.3);
  }
  // back lit windows (night only, few)
  if (night) { const q = rng(9); for (let i = 0; i < 34; i++) { const wx = q() * W, wy = B - 240 + q() * 60; o += R(wx, wy, 5, 7, LIT, ` opacity="${f(0.45 + q() * 0.35)}"`); } }

  // --- front layer: generic landmarks (no real buildings)
  const parts = [];
  const lit = (bx, by, bw, bh, seed) => {
    const q = rng(seed); let s = '';
    for (let yy = by + 16; yy < by + bh - 10 && yy < B - 40; yy += 24) for (let xx = bx + 10; xx < bx + bw - 14; xx += 18) {
      if (night ? q() < 0.24 : q() < 0.45) s += R(xx, yy, 7, 10, win, night ? ` opacity="${f(0.65 + q() * 0.3)}"` : ' opacity="0.5"');
      else q();
    }
    return s;
  };
  // 1 Ferris wheel (left): A-frame legs, rim, spokes, little gondolas
  parts.push([20, 280, xx => {
    const cx = xx + 140, cy = B - 430, Rr = 118;
    let s = S(`M${f(cx - 70)} ${f(B - 250)}L${f(cx)} ${f(cy)}L${f(cx + 70)} ${f(B - 250)}M${f(cx - 46)} ${f(B - 250)}L${f(cx)} ${f(cy)}L${f(cx + 46)} ${f(B - 250)}`, front, 7);
    let sp = ''; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; sp += `M${f(cx)} ${f(cy)}L${f(cx + Math.cos(a) * Rr)} ${f(cy + Math.sin(a) * Rr)}`; }
    s += S(sp, frontL, 2.5) + C(cx, cy, Rr, 'none', st(front, 7)) + C(cx, cy, Rr * 0.62, 'none', st(frontL, 3));
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6 + 0.26, gx = cx + Math.cos(a) * Rr, gy = cy + Math.sin(a) * Rr;
      s += S(`M${f(gx)} ${f(gy)}V${f(gy + 8)}`, front, 2) + P(rtop(gx - 9, gy + 7, 18, 14, 7), front);
      if (night) s += R(gx - 5, gy + 11, 10, 5, LIT, ' opacity="0.85"');
    }
    s += C(cx, cy, 12, frontD) + C(cx, cy, 5, frontL);
    if (night) for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12; s += C(cx + Math.cos(a) * Rr, cy + Math.sin(a) * Rr, 2.4, LIT2); }
    return s;
  }]);
  // 2 low block with a pitched roof
  parts.push([300, 120, xx => {
    const h = 300, top = B - h;
    return P(poly([[xx, B], [xx, top + 34], [xx + 60, top], [xx + 120, top + 34], [xx + 120, B]]), front) +
      R(xx + 92, top + 30, 28, h - 30, frontD, ' opacity="0.45"') + C(xx + 60, top + 30, 9, win, night ? '' : ' opacity="0.6"') + lit(xx, top + 44, 120, h - 44, 21);
  }]);
  // 3 grand domed hall: base block, colonnade drum, ribbed dome, lantern
  parts.push([440, 250, xx => {
    const cx = xx + 125, baseT = B - 300, drumT = baseT - 64, rD = 72;
    let s = P(rtop(xx, baseT, 250, 300, 6), front) + R(xx + 200, baseT + 6, 50, 294, frontD, ' opacity="0.4"');
    s += R(xx - 6, baseT - 6, 262, 10, frontD);
    s += R(cx - 82, drumT, 164, 64, front) + R(cx - 88, drumT - 6, 176, 9, frontD);
    let cols = ''; for (let i = 0; i < 8; i++) cols += R(cx - 70 + i * 19, drumT + 10, 8, 46, i < 6 ? frontL : frontD, ' opacity="0.65"');
    s += cols;
    s += P(`M${f(cx - rD)} ${f(drumT - 6)}A${f(rD)} ${f(rD * 1.05)} 0 0 1 ${f(cx + rD)} ${f(drumT - 6)}Z`, front);
    s += P(`M${f(cx + 18)} ${f(drumT - 6)}A${f(rD)} ${f(rD * 1.05)} 0 0 0 ${f(cx)} ${f(drumT - 6 - rD * 1.05)}A${f(rD)} ${f(rD * 1.05)} 0 0 1 ${f(cx + rD)} ${f(drumT - 6)}Z`, frontD, ' opacity="0.45"');
    s += S(`M${f(cx - 36)} ${f(drumT - 8)}Q${f(cx - 30)} ${f(drumT - 60)} ${f(cx)} ${f(drumT - 74)}M${f(cx - 62)} ${f(drumT - 10)}Q${f(cx - 54)} ${f(drumT - 46)} ${f(cx - 30)} ${f(drumT - 64)}`, frontL, 3, ' opacity="0.7"');
    s += R(cx - 10, drumT - 6 - rD * 1.05 - 26, 20, 28, front) + P(`M${f(cx - 13)} ${f(drumT - rD * 1.05 - 32)}L${f(cx)} ${f(drumT - rD * 1.05 - 54)}L${f(cx + 13)} ${f(drumT - rD * 1.05 - 32)}Z`, frontD);
    if (night) s += R(cx - 5, drumT - rD * 1.05 - 24, 10, 12, LIT);
    // arched windows on the base
    for (let i = 0; i < 5; i++) s += P(arch(xx + 22 + i * 44, baseT + 28, 20, 40), night ? (i % 2 ? LIT : DARKWIN) : win, night ? ' opacity="0.85"' : ' opacity="0.55"');
    return s;
  }]);
  // 4 round tree clumps (park)
  parts.push([700, 110, xx => {
    let s = '';
    for (const [dx, dy, rr] of [[20, -282, 30], [52, -300, 38], [88, -286, 30], [38, -270, 26]]) s += C(xx + dx, B + dy, rr, front);
    return s + C(xx + 44, B - 312, 14, frontL, ' opacity="0.5"');
  }]);
  // 5 belfry clock tower: square shaft, open belfry arch, clock face, copper-style pyramid cap
  parts.push([830, 76, xx => {
    const w = 76, h = 440, top = B - h, cx = xx + w / 2, fy = top + 70;
    let s = R(xx, top, w, h, front) + R(xx + 56, top, 20, h, frontD, ' opacity="0.45"');
    s += R(xx - 6, top - 6, w + 12, 10, frontD) + R(xx - 6, top + 104, w + 12, 8, frontD);
    s += P(arch(cx - 15, top + 8, 30, 38), night ? LIT2 : frontD, night ? ' opacity="0.9"' : '');
    s += P(poly([[xx - 8, top - 6], [cx, top - 74], [xx + w + 8, top - 6]]), frontD) + C(cx, top - 80, 5, frontD);
    s += C(cx, fy, 22, night ? LIT2 : mix('#FFF6E4', SKY[m][1], 0.35), st(frontD, 4));
    s += S(`M${f(cx)} ${f(fy)}V${f(fy - 14)}M${f(cx)} ${f(fy)}L${f(cx + 10)} ${f(fy + 3)}`, frontD, 3.5);
    s += lit(xx, top + 120, w, h - 120, 5);
    return s;
  }]);
  // 6 apartment block
  parts.push([920, 130, xx => {
    const h = 318, top = B - h;
    let s = P(poly([[xx, B], [xx, top + 28], [xx + 14, top], [xx + 116, top], [xx + 130, top + 28], [xx + 130, B]]), front);
    s += R(xx + 30, top - 22, 14, 24, front) + R(xx + 90, top - 18, 14, 20, front);
    return s + R(xx + 104, top + 28, 26, h - 28, frontD, ' opacity="0.45"') + lit(xx, top + 30, 130, h - 30, 6);
  }]);
  // 7 slim church spire crossing the right edge
  parts.push([1080, 150, xx => {
    const top = B - 330;
    let s = P(rtop(xx, top + 30, 150, 300, 4), front) + R(xx + 116, top + 34, 34, 296, frontD, ' opacity="0.45"');
    s += R(xx + 40, top - 40, 44, 74, front) + P(poly([[xx + 36, top - 38], [xx + 62, top - 190], [xx + 88, top - 38]]), front);
    s += P(poly([[xx + 62, top - 190], [xx + 88, top - 38], [xx + 70, top - 38]]), frontD, ' opacity="0.5"') + C(xx + 62, top - 196, 4, frontD);
    s += P(arch(xx + 53, top - 30, 18, 30), night ? LIT : frontD, night ? '' : ' opacity="0.6"');
    return s + lit(xx, top + 40, 150, 290, 7);
  }]);
  for (const [bx, bw, fn] of parts) o += wrap(fn, bx, 10, bw + 10);
  o += R(0, B - 250, W, 250, front);     // solid base so no sky shows under the silhouettes
  return svg(W, 720, o, '', `sky ${SKY[m][0]} ${SKY[m][1]}`);
}

// =====================================================================================================
// MID: café terrace street (0 0 1200 300), bases on y 290
// =====================================================================================================
const CREAM = '#F3E9D6';
const AWN = [['#C9958E', CREAM], ['#82A5A3', CREAM], ['#A4B394', CREAM]];   // dusty rose, dusty teal, sage (+ cream)
const BLD = [   // w, wall height, wall, roof kind, roof colour, shopfront wood, awning, shutters, continuous balcony
  { w: 230, h: 226, wall: '#EBE1CC', roof: 'mansard', rc: '#8E98A3', wood: '#6F8F8C', aw: 0, sh: '#93ADAA', bal: true },
  { w: 250, h: 204, wall: '#D6B9A8', roof: 'cornice', rc: '#C9B8A6', wood: '#7E7262', aw: 1, sh: '#EDE3D0', bal: false },
  { w: 220, h: 236, wall: '#E4D2AF', roof: 'mansard', rc: '#9097A6', wood: '#8F6F66', aw: 2, sh: '#B79C8F', bal: true },
  { w: 260, h: 212, wall: '#B7CBC5', roof: 'pitched', rc: '#B08A7C', wood: '#7E6A5E', aw: 0, sh: '#EDE3D0', bal: false },
  { w: 240, h: 230, wall: '#DED7C8', roof: 'mansard', rc: '#8E98A3', wood: '#6E8370', aw: 1, sh: '#A6B597', bal: true },
];
const TABLES = [70, 168, 395, 560, 645, 790, 1050];   // bistro table centres (avoid the lamps at 300 / 900)
const BAYS = [0, 230, 480, 700, 960];                  // potted bay trees between the shops
const TRAM_X = 1142;                                   // tram-stop pole
const GARLAND_Y = 168, GARLAND_SAG = 15, GARLAND_P = 120;   // café string lights: swags of 120 px

function mid(m) {
  const B = MID_BASE, night = m === 'night', q = c => g8(c, m);
  const r = rng(4242);           // fixed: identical geometry + lit pattern in every mood
  let o = '';
  let defs = '';
  if (night) defs += rg('lampHalo', [[0, LIT2, 0.85], [0.35, LIT, 0.45], [1, LIT, 0]]) + rg('bulbHalo', [[0, LIT2, 0.9], [0.4, LIT, 0.4], [1, LIT, 0]]);
  const winFill = litP => night ? (litP ? LIT : DARKWIN) : q('#C3D5DA');
  const iron = q('#4F5560'), ironL = q('#6E7480');
  let x0 = 0;
  BLD.forEach((b, bi) => {
    const decide = []; for (let i = 0; i < 16; i++) decide.push(r());
    const fn = xx => {
      const w = b.w, top = B - b.h, wall = q(b.wall), ol = q(dk(b.wall)), rc = q(b.rc), rol = q(dk(b.rc, 0.4));
      const trim = q(lt(b.wall, 0.45)), trimD = q(dk(b.wall, 0.14));
      let s = '';
      // ---- roof
      if (b.roof === 'mansard') {
        const rh = 46;
        s += P(poly([[xx - 3, top + 2], [xx + 16, top - rh], [xx + w - 16, top - rh], [xx + w + 3, top + 2]]), rc, st(rol, 3));
        let seams = ''; for (let k = 1; k < w / 20; k++) { const t = k * 20 / w; seams += `M${f(xx + t * w)} ${f(top)}L${f(xx + 16 + t * (w - 32))} ${f(top - rh + 2)}`; }
        s += S(seams, lt(rc, 0.18), 1.6, ' opacity="0.7"');
        // chimney stacks with pots
        for (const cx of [xx + 30, xx + w - 46]) s += R(cx, top - rh - 22, 18, 24, q('#C4A894'), st(q(dk('#C4A894')), 2.5)) + R(cx - 3, top - rh - 26, 24, 6, q('#B39582'), st(q(dk('#C4A894')), 2) + ' rx="2"') + R(cx + 4, top - rh - 34, 8, 9, q('#B58A74'), st(q(dk('#B58A74')), 1.8));
        // round dormers
        const nd = w > 225 ? 3 : 2;
        for (let k = 0; k < nd; k++) {
          const dx = xx + w * (k + 1) / (nd + 1);
          s += P(rtop(dx - 15, top - 36, 30, 36, 15), trim, st(ol, 2.5)) + P(rtop(dx - 9, top - 29, 18, 26, 9), winFill(decide[k] < 0.5));
          s += R(dx - 1, top - 29, 2, 26, trim);
        }
      } else if (b.roof === 'cornice') {
        s += R(xx - 6, top - 12, w + 12, 14, trim, st(ol, 2.5) + ' rx="2"');
        let bal = R(xx, top - 34, w, 6, trim, st(ol, 2));
        for (let k = 0; k < w / 14 - 1; k++) bal += R(xx + 8 + k * 14, top - 28, 6, 16, trim, st(ol, 1.5) + ' rx="3"');
        s += bal + R(xx + w - 60, top - 58, 20, 24, q('#C4A894'), st(q(dk('#C4A894')), 2.5));
      } else {
        s += P(poly([[xx - 8, top + 2], [xx + 24, top - 40], [xx + w - 24, top - 40], [xx + w + 8, top + 2]]), rc, st(rol, 3));
        let tiles = ''; for (let yy = top - 30; yy < top; yy += 10) tiles += `M${f(xx + 10)} ${f(yy)}H${f(xx + w - 10)}`;
        s += S(tiles, dk(rc, 0.12), 1.8, ' opacity="0.6"');
        s += P(rtop(xx + w / 2 - 18, top - 32, 36, 30, 18), trim, st(ol, 2.5)) + P(rtop(xx + w / 2 - 11, top - 25, 22, 23, 11), winFill(decide[2] < 0.6));
      }
      // ---- wall, shade, highlight
      s += R(xx, top, w, B - top, wall, st(ol, 3));
      s += R(xx + w - 12, top + 1.5, 10.5, B - top - 3, dk(wall, 0.1), ' opacity="0.75"');
      s += R(xx + 3, top + 4, 5, B - top - 110, lt(wall, 0.3), ' opacity="0.6"');
      s += R(xx - 2, top - 2, w + 4, 7, trimD);
      // belt course above the shop
      s += R(xx - 2, B - 116, w + 4, 8, trim, st(ol, 2));
      // ---- upper floors: tall French windows with shutters + iron balconies
      const n = w >= 250 ? 4 : 3, ww = 26, unit = ww + 24, gap = (w - n * unit) / (n + 1);
      let row = 0;
      for (let wy = B - 176; wy > top + 6; wy -= 66, row++) {
        for (let i = 0; i < n; i++) {
          const ux = xx + gap + i * (unit + gap), wx = ux + 12, litP = decide[(3 + row * 4 + i) % 16] < 0.6;
          const wh = 50;
          s += R(wx - 3, wy - 3, ww + 6, wh + 3, trim, st(ol, 2.2));
          s += R(wx, wy, ww, wh, winFill(litP));
          if (!night || litP) s += P(`M${f(wx + 3)} ${f(wy + 34)}L${f(wx + ww * 0.6)} ${f(wy + 5)}L${f(wx + ww * 0.8)} ${f(wy + 5)}L${f(wx + 6)} ${f(wy + 42)}Z`, night ? LIT2 : q('#E7F0F0'), ' opacity="0.65"');
          s += R(wx + ww / 2 - 1.2, wy, 2.4, wh, trim) + R(wx, wy + 18, ww, 2.2, trim);
          // shutters
          const shc = q(b.sh), shd = q(dk(b.sh, 0.3));
          for (const sx of [wx - 13, wx + ww + 2]) {
            s += R(sx, wy - 2, 11, wh + 2, shc, st(shd, 1.8) + ' rx="1.5"');
            s += S(`M${f(sx + 2)} ${f(wy + 8)}H${f(sx + 9)}M${f(sx + 2)} ${f(wy + 18)}H${f(sx + 9)}M${f(sx + 2)} ${f(wy + 28)}H${f(sx + 9)}M${f(sx + 2)} ${f(wy + 38)}H${f(sx + 9)}`, shd, 1.2, ' opacity="0.7"');
          }
          s += R(wx - 4, wy - 8, ww + 8, 5, trimD, ' rx="2"');   // little lintel
          // balcony rail (per window) on the first floor when not continuous
          if (row === 0 && !b.bal) {
            const by = wy + wh - 20;
            let bars = ''; for (let k = 1; k < 6; k++) bars += `M${f(wx - 4 + k * (ww + 8) / 6)} ${f(by)}V${f(by + 18)}`;
            s += S(bars, iron, 1.6) + S(`M${f(wx - 5)} ${f(by)}H${f(wx + ww + 5)}M${f(wx - 5)} ${f(by + 18)}H${f(wx + ww + 5)}`, iron, 2.4);
            // geranium-free: a small herb trough (muted sage)
            s += R(wx - 2, by - 6, ww + 4, 6, q('#9A7E68'), ' rx="2"') + E(wx + ww / 2, by - 7, ww / 2 + 1, 4, q('#97AE88'));
          }
        }
        // continuous balcony on the first floor
        if (row === 0 && b.bal) {
          const by = wy + 50 - 22;
          s += R(xx + 6, by + 22, w - 12, 6, trim, st(ol, 2));
          let bars = ''; for (let k = xx + 14; k < xx + w - 10; k += 9) bars += `M${f(k)} ${f(by)}V${f(by + 22)}`;
          let curls = ''; for (let k = xx + 18; k < xx + w - 18; k += 36) curls += `M${f(k)} ${f(by + 11)}a5 5 0 1 1 10 0a5 5 0 1 1 -10 0`;
          s += S(bars, iron, 1.4) + S(curls, iron, 1.4) + S(`M${f(xx + 8)} ${f(by)}H${f(xx + w - 8)}`, iron, 3);
        }
      }
      // ---- ground floor café front
      const gTop = B - 106, wood = q(b.wood), wol = q(dk(b.wood, 0.35)), woodL = q(lt(b.wood, 0.18));
      s += R(xx + 8, gTop, w - 16, 20, wood, st(wol, 2.5) + ' rx="2"');              // blank fascia (no text)
      s += R(xx + 16, gTop + 5, w - 32, 10, woodL, ' rx="2" opacity="0.6"');
      s += R(xx + 8, gTop + 20, w - 16, B - gTop - 20, wood, st(wol, 2.5));
      const dw = 34, dx = xx + w / 2 - dw / 2, kick = 18;
      const panes = [[xx + 16, dx - 8], [dx + dw + 8, xx + w - 16]];
      const glass = night ? LIT : q('#BFD1D6'), glassD = night ? '#E9B86A' : q('#A9BDC4');
      for (const [a0, a1] of panes) {
        const gy = gTop + 26, gh = B - kick - 4 - gy;
        s += R(a0, gy, a1 - a0, gh, glass, st(wol, 2));
        s += R(a0, gy, a1 - a0, 22, glassD, ' opacity="0.55"');                       // awning shade on the glass
        // interior hints: pendant bulbs + counter line + cake stand shapes
        for (let k = 0; k < 2; k++) { const px = a0 + (a1 - a0) * (k + 1) / 3; s += S(`M${f(px)} ${f(gy)}V${f(gy + 26)}`, wol, 1.2) + C(px, gy + 29, 3.4, night ? '#FFF6DA' : q('#E8DCC0')); }
        s += R(a0 + 2, gy + gh - 12, a1 - a0 - 4, 3, wol, ' opacity="0.35"');
        s += E(a0 + (a1 - a0) * 0.3, gy + gh - 16, 7, 4, q('#E3CDB0'), ' opacity="0.9"') + E(a0 + (a1 - a0) * 0.7, gy + gh - 16, 7, 4, q('#D9C6C2'), ' opacity="0.9"');
        if (!night) s += P(`M${f(a0 + 8)} ${f(gy + gh - 6)}L${f(a0 + (a1 - a0) * 0.42)} ${f(gy + 24)}L${f(a0 + (a1 - a0) * 0.52)} ${f(gy + 24)}L${f(a0 + 16)} ${f(gy + gh - 6)}Z`, q('#EAF2F2'), ' opacity="0.55"');
        s += R((a0 + a1) / 2 - 1.2, gy, 2.4, gh, wood);
        s += R(a0 - 2, B - kick - 4, a1 - a0 + 4, kick, wood, st(wol, 2)) + R(a0 + 4, B - kick, a1 - a0 - 8, kick - 8, woodL, ' opacity="0.45" rx="2"');
      }
      s += R(dx, gTop + 26, dw, B - gTop - 26, q(dk(b.wood, 0.12)), st(wol, 2));
      s += R(dx + 5, gTop + 30, dw - 10, 34, night ? LIT : q('#BFD1D6')) + C(dx + dw - 6, B - 30, 2.4, q('#E9D7A8'));
      s += R(dx - 4, B - 4, dw + 8, 4, q('#CFC6B6'));
      // ---- striped awning (projecting: a trapezoid getting wider + lower towards us) + scalloped valance
      const [a1c, a2c] = AWN[b.aw].map(q), aol = q(dk(AWN[b.aw][0], 0.3));
      const ax0 = xx + 14, ax1 = xx + w - 14, ay0 = gTop + 18, ay1 = gTop + 50, ex = 6;
      const nS = Math.round((ax1 - ax0) / 20), sw = (ax1 - ax0) / nS, bw = (ax1 - ax0 + 2 * ex) / nS;
      s += P(poly([[ax0 + 4, ay1 + 10], [ax1 - 4, ay1 + 10], [ax1 - 4, ay1 + 16], [ax0 + 4, ay1 + 16]]), wol, ' opacity="0.18"');
      s += P(poly([[ax0, ay0], [ax1, ay0], [ax1 + ex, ay1], [ax0 - ex, ay1]]), a2c, st(aol, 2.5));
      for (let k = 0; k < nS; k += 2) s += P(poly([[ax0 + k * sw, ay0], [ax0 + (k + 1) * sw, ay0], [ax0 - ex + (k + 1) * bw, ay1], [ax0 - ex + k * bw, ay1]]), a1c);
      s += P(poly([[ax0, ay0], [ax1, ay0], [ax1 + ex * 0.4, ay0 + 10], [ax0 - ex * 0.4, ay0 + 10]]), '#FFFFFF', ' opacity="0.16"');
      let val = '';
      for (let k = 0; k < nS; k++) val += P(`M${f(ax0 - ex + k * bw)} ${f(ay1)}H${f(ax0 - ex + (k + 1) * bw)}V${f(ay1 + 5)}A${f(bw / 2)} ${f(bw / 2.2)} 0 0 1 ${f(ax0 - ex + k * bw)} ${f(ay1 + 5)}Z`, k % 2 ? a2c : a1c);
      let valO = `M${f(ax0 - ex)} ${f(ay1)}V${f(ay1 + 5)}`; for (let k = 0; k < nS; k++) valO += `A${f(bw / 2)} ${f(bw / 2.2)} 0 0 0 ${f(ax0 - ex + (k + 1) * bw)} ${f(ay1 + 5)}`;
      s += val + S(valO + `V${f(ay1)}Z`, aol, 2.2) + S(`M${f(ax0)} ${f(ay0)}H${f(ax1)}`, aol, 3);
      if (night) s += P(poly([[ax0 - ex, ay1 - 12], [ax1 + ex, ay1 - 12], [ax1 + ex, ay1 + 6], [ax0 - ex, ay1 + 6]]), LIT, ' opacity="0.16"');
      // wall-lantern sconces flanking the door (lit at night)
      for (const lx of [dx - 6, dx + dw + 6]) s += R(lx - 1, gTop + 56, 2, 6, iron) + P(rtop(lx - 4, gTop + 61, 8, 11, 3), night ? LIT2 : q('#E6E2D6'), st(iron, 1.4));
      // plinth
      s += R(xx, B - 5, w, 5, dk(wall, 0.22));
      return s;
    };
    o += wrap(fn, x0, 10, b.w + 10);
    x0 += b.w;
  });

  // ---- café string lights (period 120 → seamless)
  let wire = '', bulbs = '', halos = '';
  for (let s0 = 0; s0 < W; s0 += GARLAND_P) {
    const xa = s0, xb = s0 + GARLAND_P, xm = (xa + xb) / 2;
    wire += `M${f(xa)} ${f(GARLAND_Y)}Q${f(xm)} ${f(GARLAND_Y + 2 * GARLAND_SAG)} ${f(xb)} ${f(GARLAND_Y)}`;
    for (let k = 1; k < 6; k++) {
      const t = k / 6, bx = xa + (xb - xa) * t, by = GARLAND_Y + 2 * GARLAND_SAG * 2 * t * (1 - t);
      bulbs += S(`M${f(bx)} ${f(by)}V${f(by + 4)}`, iron, 1.4);
      if (night) halos += C(bx, by + 8, 11, 'url(#bulbHalo)');
      bulbs += E(bx, by + 8, 3.6, 4.6, night ? '#FFF2C8' : q('#F4ECD6'), st(night ? '#F2C36E' : q('#B9AE97'), 1.2));
    }
  }
  o += S(wire, iron, 1.6) + halos + bulbs;

  // ---- potted bay trees between the shops (ball topiary in a zinc tub)
  const bay = q('#7E9A70'), bayD = q(dk('#7E9A70', 0.22)), bayL = q(lt('#7E9A70', 0.22)), bol = q(dk('#7E9A70', 0.42));
  const tub = q('#8E98A0'), tubD = q(dk('#8E98A0', 0.32));
  for (const bx of BAYS) o += wrap(xx => {
    let s = R(xx - 2, B - 58, 4, 34, q('#8E7462'));
    s += C(xx, B - 72, 19, bay, st(bol, 3)) + P(`M${f(xx + 4)} ${f(B - 55)}A19 19 0 0 0 ${f(xx + 17)} ${f(B - 80)}A22 22 0 0 1 ${f(xx + 4)} ${f(B - 55)}Z`, bayD, ' opacity="0.6"');
    s += E(xx - 7, B - 80, 7, 5, bayL, ' opacity="0.85"');
    s += P(`M${f(xx - 14)} ${f(B - 28)}H${f(xx + 14)}L${f(xx + 11)} ${f(B)}H${f(xx - 11)}Z`, tub, st(tubD, 2.5)) + R(xx - 16, B - 31, 32, 6, lt(tub, 0.15), st(tubD, 2) + ' rx="2"');
    return s;
  }, bx, 22, 22);

  // ---- bistro tables + chairs (round marble top on an iron stem; bentwood chairs facing each other)
  const top = q('#ECE6DA'), topD = q('#C9C1B2'), chair = q('#9C7B5A'), chairD = q(dk('#9C7B5A', 0.35)), seat = q('#C4A57C');
  for (const tx of TABLES) o += wrap(xx => {
    let s = E(xx, B + 5, 30, 3, q('#6E675E'), ' opacity="0.18"');
    for (const sd of [-1, 1]) {   // chairs
      const cx = xx + sd * 24;
      s += S(`M${f(cx - 7 * sd)} ${f(B + 3)}L${f(cx - 5 * sd)} ${f(B - 17)}M${f(cx + 7 * sd)} ${f(B + 3)}L${f(cx + 6 * sd)} ${f(B - 17)}`, chairD, 2.2);
      s += S(`M${f(cx + 7 * sd)} ${f(B - 17)}Q${f(cx + 11 * sd)} ${f(B - 30)} ${f(cx + 9 * sd)} ${f(B - 42)}`, chair, 3.2) + E(cx + 9 * sd, B - 42, 3, 2, chair);
      s += E(cx, B - 18, 10, 3.2, seat, st(chairD, 1.8));
    }
    s += S(`M${f(xx)} ${f(B - 26)}V${f(B + 1)}`, iron, 3) + E(xx, B + 2, 9, 2.6, iron);
    s += E(xx, B - 28, 17, 4.4, top, st(topD, 2)) + E(xx - 5, B - 29.2, 7, 1.4, '#FFFFFF', ' opacity="0.6"');
    s += R(xx + 3, B - 37, 7, 7, q('#F6F1E6'), st(q('#B7AE9E'), 1.2) + ' rx="1.5"') + S(`M${f(xx + 10)} ${f(B - 35)}q3 1 0 4`, q('#B7AE9E'), 1.2);
    return s;
  }, tx, 40, 40);

  // ---- tram-stop pole: a round sign with a tram pictogram (no text) + a blank timetable panel
  o += wrap(xx => {
    const post = q('#5F6B78'), pol = dk(post, 0.3), signY = 96, disc = q('#6E9390');
    let s = R(xx - 3.5, signY, 7, B - signY, post, st(pol, 1.8)) + R(xx - 7, B - 8, 14, 8, post, st(pol, 1.5) + ' rx="2"');
    s += R(xx - 14, signY + 70, 28, 40, q('#EDE6D6'), st(pol, 2) + ' rx="3"');
    s += S(`M${f(xx - 8)} ${f(signY + 80)}H${f(xx + 8)}M${f(xx - 8)} ${f(signY + 88)}H${f(xx + 4)}M${f(xx - 8)} ${f(signY + 96)}H${f(xx + 8)}`, q('#A9A497'), 2);
    s += C(xx, signY, 22, q(CREAM), st(pol, 2.5)) + C(xx, signY, 17, disc);
    // tram pictogram
    const tc = q(CREAM);
    s += P(rtop(xx - 10, signY - 6, 20, 15, 4), tc) + R(xx - 7, signY - 3, 6, 5, disc) + R(xx + 1, signY - 3, 6, 5, disc);
    s += S(`M${f(xx)} ${f(signY - 6)}L${f(xx - 4)} ${f(signY - 12)}H${f(xx + 4)}`, tc, 1.8) + C(xx - 5, signY + 10, 2, tc) + C(xx + 5, signY + 10, 2, tc);
    return s;
  }, TRAM_X, 24, 24);

  // ---- street lamps: a slim post with a frosted globe (centre = MID_LAMPS)
  const post = q('#5F6B78'), pol = dk(post, 0.3);
  for (const L of MID_LAMPS) {
    const xx = L.x, y = L.y;
    let s = '';
    if (night) s += C(xx, y, 58, 'url(#lampHalo)');
    s += R(xx - 4, y + 18, 8, B - y - 40, post, st(pol, 2));
    s += P(`M${f(xx - 12)} ${f(B)}L${f(xx - 8)} ${f(B - 30)}Q${f(xx)} ${f(B - 36)} ${f(xx + 8)} ${f(B - 30)}L${f(xx + 12)} ${f(B)}Z`, post, st(pol, 2));
    s += R(xx - 7, y + 70, 14, 5, post, st(pol, 1.5) + ' rx="2"') + R(xx - 7, y + 130, 14, 5, post, st(pol, 1.5) + ' rx="2"');
    s += S(`M${f(xx - 4)} ${f(y + 40)}q-14 -2 -14 -14M${f(xx + 4)} ${f(y + 40)}q14 -2 14 -14`, post, 3);    // little scrolls
    s += P(`M${f(xx - 9)} ${f(y + 22)}H${f(xx + 9)}L${f(xx + 6)} ${f(y + 13)}H${f(xx - 6)}Z`, post, st(pol, 2));
    s += C(xx, y, 15, night ? LIT2 : g8('#EEF1EF', m), st(pol, 2.5));
    if (night) s += C(xx, y, 8, '#FFF8E2');
    else s += E(xx - 5, y - 5, 4.5, 6.5, '#FFFFFF', ' opacity="0.8" transform="rotate(30 ' + f(xx - 5) + ' ' + f(y - 5) + ')"');
    s += P(`M${f(xx - 7)} ${f(y - 13)}Q${f(xx)} ${f(y - 22)} ${f(xx + 7)} ${f(y - 13)}Z`, post, st(pol, 1.8)) + C(xx, y - 22, 3, post);
    o += s;
  }
  return svg(W, 300, o, defs);
}

// =====================================================================================================
// GROUND: cobbled sidewalk + curb + road strip (0 0 1200 260)
// =====================================================================================================
function ground(m) {
  const q = c => g8(c, m);
  const pave = q('#D6CFC2'), joint = q('#C2BAAC'), curbT = q('#CEC6B9'), curbF = q('#BDB5A8'), gut = q('#7F7C80'), road = ROAD[m];
  const tones = [pave, q('#D9D2C6'), q('#D3CCBF'), q('#D7D0C3')];
  const hiA = m === 'night' ? 0.05 : 0.12;
  const r = rng(99);
  let o = R(0, 0, W, 162, joint);
  // cobble rows get taller towards the viewer (depth); width 40 → period 40 divides 1200; rows staggered by half
  const rows = [12, 14, 16, 18, 20, 22, 26, 32];   // sum 160
  let y = 0;
  rows.forEach((h, ri) => {
    const cw = 30 + ri * 2.5, n = Math.round(W / cw), ww = W / n, off = (ri % 2) * ww / 2;
    for (let k = -1; k < n; k++) {
      const x = k * ww + off, t = tones[Math.floor(r() * 4)];
      const rx = h / 2.6;
      const draw = xx => R(xx + 1.2, y + 1.2, ww - 2.4, h - 2.4, t, ` rx="${f(rx)}"`) + R(xx + rx * 0.8, y + 2.4, ww * 0.32, 1.6, '#FFFFFF', ` rx="0.8" opacity="${f(hiA)}"`);
      o += draw(x) + (x + ww > W ? draw(x - W) : '');
    }
    y += h;
  });
  // contact shadow along the wall line (furniture sits here)
  o += R(0, 0, W, 9, q('#A79E91'), ' opacity="0.42"') + R(0, 9, W, 6, q('#A79E91'), ' opacity="0.16"');
  // a round iron tree-grate-free drain cover, far from the centre
  o += E(1010, 130, 30, 11, q('#A8A196'), st(q('#8E877C'), 3)) + S('M990 130H1030M996 125H1024M996 135H1024', q('#8E877C'), 2.2);
  // curb (top face + front face), gutter, road
  o += R(0, 160, W, 12, curbT) + R(0, 160, W, 2.5, lt(curbT, 0.3)) + R(0, 172, W, 14, curbF) + R(0, 172, W, 2, dk(curbF, 0.12));
  let cj = ''; for (let x = 150; x < W; x += 300) cj += `M${f(x)} 161V186`;
  o += S(cj, dk(curbF, 0.15), 2, ' stroke-linecap="butt"');
  o += R(0, 186, W, 6, gut) + R(0, 192, W, 68, road);
  o += R(560, 176, 80, 14, q('#4F4D55'), ' rx="2"') + S('M572 178V188M586 178V188M600 178V188M614 178V188M628 178V188', q('#9A979E'), 2.5, ' stroke-linecap="butt"');
  // road texture: tram rail pair (period-free straight lines) + dashed centre line at the very bottom (period 100)
  o += R(0, 192, W, 4, dk(road, 0.12), ' opacity="0.5"');
  o += R(0, 208, W, 3, dk(road, 0.22), ' opacity="0.55"') + R(0, 207, W, 1.2, lt(road, 0.25), ' opacity="0.5"');
  o += R(0, 220, W, 3, dk(road, 0.22), ' opacity="0.55"') + R(0, 219, W, 1.2, lt(road, 0.25), ' opacity="0.5"');
  let dash = ''; for (let x = 20; x < W; x += 100) dash += R(x, 236, 60, 7, m === 'night' ? mix('#E9E4D8', '#26305C', 0.35) : q('#ECE6D8'), ' rx="3"');
  o += dash;
  return svg(W, 260, o);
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
  const d = rg('mh', [[0, '#FFF6DA', 0.55], [0.5, '#F4EED8', 0.18], [1, '#F4EED8', 0]]);
  let o = C(80, 80, 80, 'url(#mh)');
  // fat crescent: big disc minus offset disc
  o += P('M80 34A46 46 0 1 0 122 98A40 40 0 1 1 80 34Z', '#F6EFD6', st('#D8CFB2', 4));
  o += C(64, 96, 6, '#E7DFC3') + C(58, 70, 4, '#E7DFC3') + C(80, 112, 4.5, '#E7DFC3');
  o += P('M66 44A38 38 0 0 0 46 70', 'none', ` stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" opacity="0.7"`);
  return svg(160, 160, o, d);
}
function cloud(v) {
  const blobs = v === 'a'
    ? [[86, 92, 46], [140, 70, 56], [204, 82, 46], [250, 100, 32], [52, 108, 26]]
    : [[70, 98, 34], [118, 80, 44], [176, 66, 50], [232, 88, 38], [272, 106, 22]];
  let d = ''; for (const [x, y, r] of blobs) d += `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
  const flat = R(30, 100, 260, 32, '#FFFFFF', ' rx="16"');
  let o = `<g>${P(d, '#DCE6EF')}${R(30, 100, 260, 32, '#DCE6EF', ' rx="16"')}</g>`;
  o = `<g transform="translate(0 3)" opacity="0.9">${P(d, '#D3DFEA')}${R(30, 100, 260, 32, '#D3DFEA', ' rx="16"')}</g>`;
  o += P(d, '#FFFFFF') + flat;
  o += R(40, 116, 240, 14, '#E8EEF4', ' rx="7"');
  o += E(blobs[1][0] - 12, blobs[1][1] - 20, 22, 11, '#FFFFFF');
  return svg(320, 140, o);
}
function glow() {
  return svg(256, 256, C(128, 128, 128, 'url(#g)'), rg('g', [[0, '#FFE6A8', 0.9], [0.25, '#FFD98A', 0.55], [0.6, '#FFD98A', 0.18], [1, '#FFD98A', 0]]));
}

// =====================================================================================================
// particles (32 x 32)
// =====================================================================================================
const particles = {
  firefly: () => svg(32, 32, C(16, 16, 16, 'url(#ff)') + C(16, 16, 4.6, '#FFF3C4') + C(15, 15, 2, '#FFFFFF'),
    rg('ff', [[0, '#FFF1B8', 0.95], [0.3, '#FFD98A', 0.55], [1, '#FFD98A', 0]])),
  feather: () => svg(32, 32, `<g transform="rotate(-30 16 16)">${P('M16 3Q24 10 22 20Q20 27 16 30Q12 27 10 20Q8 10 16 3Z', '#C9C4D6', st('#8F8AA3', 1.6))}${P('M16 3Q24 10 22 20Q20 27 16 30Z', '#B3ADC4')}${P('M13 9Q11 15 12.5 21', 'none', ' stroke="#E6E3EE" stroke-width="2" stroke-linecap="round"')}${S('M16 6V31', '#8F8AA3', 1.6)}${S('M16 12L20 9M16 17L21 14M16 22L20 19', '#9E99B2', 1.1)}</g>`),
  splash: () => svg(32, 32, P('M16 5Q19 11 24 8Q22 14 28 16Q22 18 24 24Q19 21 16 27Q13 21 8 24Q10 18 4 16Q10 14 8 8Q13 11 16 5Z', '#FFFFFF', st('#DADADA', 1.4)) +
    E(13, 12.5, 3.4, 2.2, '#FFFFFF', ' transform="rotate(-35 13 12.5)"') + C(16, 16, 5.5, '#F2F2F2') + C(4, 6, 2, '#FFFFFF', st('#DADADA', 1)) + C(28, 27, 1.8, '#FFFFFF', st('#DADADA', 1))),
  // soft white chalk-dust puff: overlapping translucent discs + a few grains (no blur filter)
  dust: () => svg(32, 32, C(12, 18, 9, 'url(#cd)') + C(19, 14, 10, 'url(#cd)') + C(21, 21, 7.5, 'url(#cd)') +
    C(9, 9, 1.4, '#FFFFFF', ' opacity="0.75"') + C(26, 9, 1.1, '#FFFFFF', ' opacity="0.6"') + C(27, 26, 1.3, '#FFFFFF', ' opacity="0.7"') + C(6, 25, 1, '#FFFFFF', ' opacity="0.6"') + C(17, 15, 3, '#FFFFFF', ' opacity="0.55"'),
    rg('cd', [[0, '#FFFFFF', 0.8], [0.55, '#F4F1E8', 0.5], [1, '#F4F1E8', 0]])),
};

module.exports = { MOODS, SKY, SKY_LILAC, ROAD, GROUND_LINE, MID_BASE, MID_LAMPS, LIT, GARLAND_Y, GARLAND_SAG, GARLAND_P };
if (require.main === module) {
  const out = (rel, s) => { fs.writeFileSync(path.join(A, rel), s); };
  for (const m of MOODS) { out(`env/far_${m}.svg`, far(m)); out(`env/mid_${m}.svg`, mid(m)); out(`env/ground_${m}.svg`, ground(m)); }
  out('env/sun.svg', sun()); out('env/moon.svg', moon()); out('env/cloud_a.svg', cloud('a')); out('env/cloud_b.svg', cloud('b')); out('env/glow.svg', glow());
  for (const [k, fn] of Object.entries(particles)) out(`particles/${k}.svg`, fn());
  console.log('wrote env + particles to', A);
}
