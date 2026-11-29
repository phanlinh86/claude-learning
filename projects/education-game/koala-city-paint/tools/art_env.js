// Kiki Paints the City: city-street environment + particle art generator (100 % original, hand-laid flat-cartoon SVG).
// Writes game/assets/default/env/{far,mid,ground}_{morning,noon,sunset,night}.svg, env/{sun,moon,cloud_a,cloud_b,glow}.svg
// and game/assets/default/particles/{firefly,feather,splash}.svg (the other particles are kept as they are).  (DESIGN §4.3)
// Usage: node tools/art_env.js        Preview scenes + seam proof: node tools/env_scenes.js
//
// Tiling: every tileable layer is 1200 wide. Periodic patterns use periods that divide 1200, and every prop that crosses
// x = 0 / 1200 is drawn twice (at x and x -/+ 1200), so the left and right edges match pixel for pixel.
// Geometry is identical in all four moods (only colours change) so render can crossfade moods layer by layer.
// Colour rule (DESIGN §3): calm, warm, slightly desaturated street; no answer hue in a large area.
//
// Layer anchors (viewBox px; env_scenes.js envLayout() has the screen maths):
//   far     0 0 1200 720 : skyline; base = y 720; everything above y ≈ 240 is transparent. Only the part above the
//                          townhouse roofs is ever seen (y < ≈ 440).
//   mid     0 0 1200 300 : townhouses, trees, 2 lamps; their bases stand on y 290 (MID_BASE) = the back edge of the
//                          sidewalk (where the walls meet the paving). Lamp heads: MID_LAMPS (for the night glow).
//   ground  0 0 1200 260 : y 0 = back edge of the sidewalk (wall line), paving to y 160, GROUND_LINE = 150 = groundY
//                          (the line Kiki / the easel / the pot stand on), curb 160–186, gutter 186–192, road 192–260
//                          (dashed line at y 236). Bottom row = ROAD[m] (fill below the tile with it).
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const W = 1200;
const MOODS = ['morning', 'noon', 'sunset', 'night'];
const MID_BASE = 290, GROUND_LINE = 150;
const MID_LAMPS = [{ x: 300, y: 62 }, { x: 900, y: 62 }];   // lantern centres in mid viewBox px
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
const lg = (id, stops, extra = '') => `<linearGradient id="${id}"${extra}>` + stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a !== 1 ? ` stop-opacity="${a}"` : ''}/>`).join('') + '</linearGradient>';
const V = ' x1="0" y1="0" x2="0" y2="1"';
function svg(w, h, body, defs = '', comment = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${comment ? `<!-- ${comment} -->` : ''}${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
}
// draw fn(x) once, plus a wrapped copy if it crosses an edge (x0..x1 = horizontal extent relative to x)
const wrap = (fn, x, l, r) => fn(x) + (x + r > W ? fn(x - W) : '') + (x - l < 0 ? fn(x + W) : '');
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// rounded-top rect path (only the top corners rounded)
const rtop = (x, y, w, h, r) => `M${f(x)} ${f(y + h)}V${f(y + r)}Q${f(x)} ${f(y)} ${f(x + r)} ${f(y)}H${f(x + w - r)}Q${f(x + w)} ${f(y)} ${f(x + w)} ${f(y + r)}V${f(y + h)}Z`;
const dome = (x, y, w, h) => `M${f(x)} ${f(y + h)}V${f(y + w / 2)}A${f(w / 2)} ${f(w / 2)} 0 0 1 ${f(x + w)} ${f(y + w / 2)}V${f(y + h)}Z`;

// ---------------- palettes ----------------
// exact sky gradient per mood (DESIGN §3); render paints top → bottom (y 0 → the wall line); sunset also blends a lilac top
const SKY = { morning: ['#BFE3F2', '#FFF0D6'], noon: ['#79C3EC', '#D8F0FA'], sunset: ['#F7A97B', '#FFE3B0'], night: ['#1F2A52', '#46527E'] };
const SKY_LILAC = '#B58FC4';
const INK = '#3E3A4A';
// mood grading of the (noon-authored) street colours
const GRADE = { morning: ['#FFF1D8', 0.12], noon: ['#FFFFFF', 0], sunset: ['#E99A73', 0.2], night: ['#26305C', 0.6] };
const g8 = (c, m) => mix(c, GRADE[m][0], GRADE[m][1]);
const dk = (c, t = 0.36) => mix(c, INK, t), lt = (c, t = 0.35) => mix(c, '#FFFFFF', t);
const LIT = '#FFD98A', LIT2 = '#FFEBB8', DARKWIN = '#3A4472';
const ROAD = {}; for (const m of MOODS) ROAD[m] = g8('#8C8A8F', m);   // fill below the ground tile

// distant skyline: haze colour mixes toward the sky bottom
const FAR_INK = { morning: '#93A0C2', noon: '#7D93AE', sunset: '#A27390', night: '#151C3C' };
const farCol = (m, t) => mix(SKY[m][1], FAR_INK[m], t);

// =====================================================================================================
// FAR: distant skyline (0 0 1200 720), bottom anchored
// =====================================================================================================
function far(m) {
  const B = 720, night = m === 'night';
  const back = farCol(m, night ? 0.32 : 0.26), front = farCol(m, night ? 0.55 : 0.44);
  const backL = mix(back, SKY[m][1], 0.25), frontL = mix(front, SKY[m][1], night ? 0.12 : 0.3), frontD = mix(front, FAR_INK[m], 0.18);
  const win = night ? LIT : mix(front, SKY[m][1], 0.45);
  let o = '';
  // --- back layer: soft block silhouettes (fixed rng → same in every mood)
  const r = rng(77);
  let x = -10;
  while (x < W - 30) {
    const w = 70 + r() * 60, h = 250 + r() * 170, rr = 6 + r() * 14, ant = r() < 0.3, cx = x;
    o += wrap(xx => P(rtop(xx, B - h, w, h, rr), back) + (ant ? R(xx + w / 2 - 2, B - h - 34, 4, 36, back) + C(xx + w / 2, B - h - 36, 4, back) : ''), cx, 0, w + 2);
    x += w * (0.75 + r() * 0.35);
  }
  // --- front layer: named landmarks (generic, no real buildings)
  const parts = [];
  const lit = (bx, by, bw, bh, seed) => {            // night: tiny lit windows; day: faint window grid
    const q = rng(seed); let s = '';
    for (let yy = by + 18; yy < B - 300 + 260 && yy < by + bh - 10; yy += 22) for (let xx = bx + 10; xx < bx + bw - 14; xx += 17) {
      if (night ? q() < 0.22 : q() < 0.5) s += R(xx, yy, 7, 10, win, night ? ` opacity="${f(0.7 + q() * 0.3)}"` : ' opacity="0.55"');
      else q();
    }
    return s;
  };
  const tower = (bx, w, h, kind, seed) => parts.push([bx, w, xx => {
    let s = '', top = B - h;
    if (kind === 'dome') s += P(dome(xx, top, w, h), front) + P(`M${f(xx + w * 0.62)} ${f(B)}V${f(top + w * 0.5)}A${f(w / 2)} ${f(w / 2)} 0 0 0 ${f(xx + w)} ${f(top + w / 2)}V${f(B)}Z`, frontD, ' opacity="0.5"');
    else s += P(rtop(xx, top, w, h, kind === 'round' ? 22 : 8), front) + R(xx + w * 0.72, top + 10, w * 0.28, h - 10, frontD, ' opacity="0.45"');
    s += R(xx + 5, top + (kind === 'dome' ? w * 0.3 : 10), 5, h - 40, frontL, ' opacity="0.55"');
    s += lit(xx, top + (kind === 'dome' ? w * 0.45 : 6), w, h, seed);
    return s;
  }]);
  // 1 rounded tower crossing the left edge
  tower(-30, 84, 395, 'round', 1);
  // 2 block with a water tower on its roof
  parts.push([140, 130, xx => {
    const h = 300, top = B - h, tx = xx + 72;
    let s = P(rtop(xx, top, 130, h, 6), front) + R(xx + 96, top + 8, 34, h - 8, frontD, ' opacity="0.45"') + lit(xx, top, 130, h, 2);
    // legs + cross braces
    s += S(`M${f(tx - 20)} ${f(top)}L${f(tx - 16)} ${f(top - 42)}M${f(tx + 20)} ${f(top)}L${f(tx + 16)} ${f(top - 42)}M${f(tx - 18)} ${f(top - 6)}L${f(tx + 17)} ${f(top - 36)}M${f(tx + 18)} ${f(top - 6)}L${f(tx - 17)} ${f(top - 36)}`, front, 4);
    s += P(rtop(tx - 26, top - 92, 52, 52, 6), front) + R(tx + 8, top - 86, 16, 46, frontD, ' opacity="0.45"');
    s += P(`M${f(tx - 32)} ${f(top - 90)}L${f(tx)} ${f(top - 122)}L${f(tx + 32)} ${f(top - 90)}Z`, frontD);
    s += S(`M${f(tx - 26)} ${f(top - 74)}H${f(tx + 26)}M${f(tx - 26)} ${f(top - 58)}H${f(tx + 26)}`, frontL, 2.5, ' opacity="0.6"');
    return s;
  }]);
  // 3 clock tower (round face, two hands, pointed roof) — no numbers, no text
  parts.push([318, 64, xx => {
    const h = 455, top = B - h, w = 64, cx = xx + w / 2, fy = top + 40;
    let s = P(`M${f(xx)} ${f(B)}V${f(top)}H${f(xx + w)}V${f(B)}Z`, front) + R(xx + 46, top, 18, h, frontD, ' opacity="0.45"');
    s += P(`M${f(xx - 6)} ${f(top + 2)}L${f(cx)} ${f(top - 62)}L${f(xx + w + 6)} ${f(top + 2)}Z`, frontD) + R(xx - 6, top - 2, w + 12, 8, frontD);
    s += C(cx, fy, 21, night ? LIT2 : mix('#FFF6E4', SKY[m][1], 0.35), st(frontD, 4));
    s += S(`M${f(cx)} ${f(fy)}V${f(fy - 13)}M${f(cx)} ${f(fy)}L${f(cx + 9)} ${f(fy + 4)}`, frontD, 3.5);
    s += C(cx, top - 66, 4, frontD) + lit(xx, top + 70, w, h - 70, 3);
    return s;
  }]);
  // 4 rounded block
  tower(400, 104, 335, 'round', 4);
  // 5 arch bridge (deck + parabolic arch + hangers + two pylons)
  parts.push([515, 290, xx => {
    const x0 = xx + 10, x1 = xx + 280, deck = B - 300, apex = B - 405, k = 4 * (deck - apex);
    const ay = t => deck - k * t * (1 - t);
    let s = R(xx, deck, 290, 16, front) + R(xx, deck + 12, 290, 5, frontD, ' opacity="0.6"');
    let d = ''; for (let i = 0; i <= 24; i++) { const t = i / 24; d += (i ? 'L' : 'M') + f(x0 + (x1 - x0) * t) + ' ' + f(ay(t)); }
    s += S(d, front, 13);
    let hg = ''; for (let i = 1; i < 12; i++) { const t = i / 12; hg += `M${f(x0 + (x1 - x0) * t)} ${f(ay(t))}V${f(deck)}`; }
    s += S(hg, front, 3);
    for (const px of [xx + 4, xx + 268]) s += P(rtop(px, deck - 24, 18, 260, 4), front);
    if (night) for (let i = 0; i < 9; i++) s += C(xx + 18 + i * 32, deck + 4, 2.6, LIT);
    return s;
  }]);
  // 6 domed tower
  tower(818, 72, 430, 'dome', 6);
  // 7 stepped block
  parts.push([895, 118, xx => {
    const h = 315, top = B - h;
    let s = P(poly([[xx, B], [xx, top + 30], [xx + 20, top + 30], [xx + 20, top + 12], [xx + 40, top + 12], [xx + 40, top], [xx + 78, top], [xx + 78, top + 12], [xx + 98, top + 12], [xx + 98, top + 30], [xx + 118, top + 30], [xx + 118, B]]), front);
    s += R(xx + 92, top + 30, 26, h - 30, frontD, ' opacity="0.45"') + lit(xx, top + 30, 118, h - 30, 7);
    return s;
  }]);
  // 8 slim tower with antenna
  parts.push([1028, 60, xx => {
    const h = 445, top = B - h;
    let s = P(rtop(xx, top, 60, h, 26), front) + R(xx + 44, top + 20, 16, h - 20, frontD, ' opacity="0.45"');
    s += R(xx + 28, top - 52, 4, 54, front) + C(xx + 30, top - 54, 5, night ? '#FFB38A' : front) + lit(xx, top + 18, 60, h, 8);
    return s;
  }]);
  // 9 wide block crossing the right edge
  tower(1105, 135, 285, 'flat', 9);
  for (const [bx, bw, fn] of parts) o += wrap(fn, bx, 0, bw + 8);
  // solid base so no sky shows under the silhouettes
  o += R(0, B - 250, W, 250, front);
  return svg(W, 720, o, '', `sky ${SKY[m][0]} ${SKY[m][1]}`);
}

// =====================================================================================================
// MID: townhouses + shopfronts, street trees in planters, two street lamps (0 0 1200 300), bases on y 290
// =====================================================================================================
const HOUSES = [  // w, wall height, wall colour, roof kind, roof colour, shop awning index | -1, windows per row
  { w: 150, h: 210, wall: '#E3CBA2', roof: 'gable', rc: '#A9786C', shop: 0, n: 2 },
  { w: 135, h: 236, wall: '#9FBDB4', roof: 'flat', rc: '#7D9690', shop: -1, n: 2 },
  { w: 165, h: 200, wall: '#D8B2A3', roof: 'mansard', rc: '#857C86', shop: 1, n: 3 },
  { w: 140, h: 244, wall: '#EEE2C9', roof: 'step', rc: '#C9B38E', shop: -1, n: 2 },
  { w: 155, h: 214, wall: '#BAC5A5', roof: 'gable', rc: '#8A7C78', shop: 2, n: 2 },
  { w: 125, h: 228, wall: '#D9C49B', roof: 'flat', rc: '#B39E78', shop: -1, n: 2 },
  { w: 175, h: 206, wall: '#C8A08D', roof: 'mansard', rc: '#7E8B92', shop: 3, n: 3 },
  { w: 155, h: 238, wall: '#ABB9C2', roof: 'gable', rc: '#A9786C', shop: -1, n: 2 },
];
const AWNINGS = [['#7FA9A3', '#F2E8D4'], ['#C98E7A', '#F2E8D4'], ['#A8B58F', '#F2E8D4'], ['#D6B676', '#F2E8D4']];
const GLASS = '#C6DADF', GLASS_HI = '#E9F2F2', DOOR = ['#8F6E5A', '#6E8C86', '#8C7088', '#7C8A6A'];
const FLOWERS = ['#F2B8B0', '#F5E3C0', '#F0C39C', '#E5B9CF'];
const TREES = [{ x: 78, s: 1 }, { x: 520, s: 1.08 }, { x: 1112, s: 0.95 }];

function mid(m) {
  const B = MID_BASE, night = m === 'night', q = c => g8(c, m);
  const r = rng(4242);           // fixed: identical geometry + lit pattern in every mood
  let o = '';
  let defs = '';
  if (night) defs += rg('lampHalo', [[0, LIT2, 0.85], [0.35, LIT, 0.45], [1, LIT, 0]]);
  const winFill = (litP) => night ? (litP ? LIT : DARKWIN) : q(GLASS);
  let x0 = 0;
  HOUSES.forEach((hs, hi) => {
    const decide = []; for (let i = 0; i < 12; i++) decide.push(r());   // per-house fixed random picks
    const fn = xx => {
      const w = hs.w, top = B - hs.h, wall = q(hs.wall), ol = q(dk(hs.wall)), rc = q(hs.rc), rol = q(dk(hs.rc));
      let s = '';
      // roof
      if (hs.roof === 'gable') s += P(poly([[xx - 4, top + 2], [xx + w / 2, top - 46], [xx + w + 4, top + 2]]), rc, st(rol, 3)) +
        C(xx + w / 2, top - 18, 9, winFill(decide[0] < 0.6), st(ol, 2.5));
      if (hs.roof === 'mansard') {
        s += P(poly([[xx - 2, top + 2], [xx + 14, top - 34], [xx + w - 14, top - 34], [xx + w + 2, top + 2]]), rc, st(rol, 3));
        for (const dx of [w * 0.3, w * 0.7]) s += P(rtop(xx + dx - 13, top - 30, 26, 28, 13), q('#F4EBDD'), st(ol, 2.5)) + P(rtop(xx + dx - 8, top - 24, 16, 22, 8), winFill(decide[1] < 0.5 || dx > w / 2));
      }
      if (hs.roof === 'step') {
        const c = wall;
        s += P(poly([[xx, top + 2], [xx, top - 12], [xx + 18, top - 12], [xx + 18, top - 26], [xx + 38, top - 26], [xx + 38, top - 40], [xx + w - 38, top - 40], [xx + w - 38, top - 26], [xx + w - 18, top - 26], [xx + w - 18, top - 12], [xx + w, top - 12], [xx + w, top + 2]]), c, st(ol, 3));
        s += C(xx + w / 2, top - 20, 8, winFill(decide[2] < 0.5), st(ol, 2.5));
      }
      // wall + one-step shade on the right + cornice
      s += R(xx, top, w, B - top, wall, st(ol, 3));
      s += R(xx + w - 12, top + 1.5, 10.5, B - top - 3, dk(wall, 0.12), ' opacity="0.8"');
      s += R(xx + 3, top + 4, 5, B - top - 80, lt(wall, 0.3), ' opacity="0.6"');
      if (hs.roof === 'flat') s += R(xx - 5, top - 10, w + 10, 14, rc, st(rol, 3) + ' rx="3"') + R(xx - 2, top + 4, w + 4, 5, dk(wall, 0.18));
      else s += R(xx - 2, top - 2, w + 4, 7, dk(wall, 0.15));
      // upper-floor windows (rows from y B-102 upward)
      const ww = hs.n === 3 ? 26 : 30, gap = (w - hs.n * ww) / (hs.n + 1);
      let row = 0;
      for (let wy = B - 148; wy > top + 8; wy -= 62, row++) {
        for (let i = 0; i < hs.n; i++) {
          const wx = xx + gap + i * (ww + gap), arch = (hi + row) % 3 === 0, litP = decide[(3 + row * 3 + i) % 12] < 0.62;
          const frame = q('#F4EBDD');
          s += (arch ? P(rtop(wx - 3, wy - 3, ww + 6, 46, (ww + 6) / 2), frame, st(ol, 2.5)) : R(wx - 3, wy - 3, ww + 6, 46, frame, st(ol, 2.5) + ' rx="3"'));
          s += (arch ? P(rtop(wx, wy, ww, 40, ww / 2), winFill(litP)) : R(wx, wy, ww, 40, winFill(litP), ' rx="2"'));
          if (!night || litP) s += P(`M${f(wx + 4)} ${f(wy + 30)}L${f(wx + ww * 0.55)} ${f(wy + 6)}L${f(wx + ww * 0.75)} ${f(wy + 6)}L${f(wx + 8)} ${f(wy + 36)}Z`, night ? LIT2 : q(GLASS_HI), ' opacity="0.7"');
          s += R(wx + ww / 2 - 1.2, wy, 2.4, 40, frame) + R(wx, wy + 19, ww, 2.4, frame);
          s += R(wx - 6, wy + 42, ww + 12, 6, q(dk('#F4EBDD', 0.1)), st(ol, 2) + ' rx="2"');      // sill
          // flower box on some windows (bottom row mostly)
          if (row === 0 && (i + hi) % 2 === 0) {
            s += R(wx - 4, wy + 47, ww + 8, 11, q('#B98A6E'), st(q(dk('#B98A6E')), 2) + ' rx="3"');
            for (let k = 0; k < 4; k++) s += C(wx + 1 + k * (ww - 2) / 3, wy + 46 - (k % 2) * 2, 4.2, q(FLOWERS[(k + hi) % 4])) + C(wx + 1 + k * (ww - 2) / 3, wy + 46 - (k % 2) * 2, 1.6, q('#F7EED8'));
            s += E(wx + ww / 2, wy + 49, ww / 2 + 2, 3, q('#8FAE84'));
          }
        }
      }
      // ground floor
      const gTop = B - 86;
      if (hs.shop >= 0) {
        const [a1, a2] = AWNINGS[hs.shop].map(q), aol = q(dk(AWNINGS[hs.shop][0]));
        // shop window + door
        const dw = 30, dx = xx + w - dw - 14, sw = dx - xx - 26;
        s += R(xx + 10, gTop + 18, sw + 6, B - gTop - 22, q('#F4EBDD'), st(ol, 2.5) + ' rx="3"');
        s += R(xx + 13, gTop + 21, sw, B - gTop - 34, night ? LIT : q(GLASS));
        s += P(`M${f(xx + 20)} ${f(B - 18)}L${f(xx + 20 + sw * 0.35)} ${f(gTop + 24)}L${f(xx + 20 + sw * 0.5)} ${f(gTop + 24)}L${f(xx + 26)} ${f(B - 18)}Z`, night ? LIT2 : q(GLASS_HI), ' opacity="0.6"');
        // little shapes on display (cakes / pots / books — plain blobs, no text)
        for (let k = 0; k < 3; k++) { const cx = xx + 24 + k * sw / 3 + sw / 9; s += E(cx, B - 20, 10, 6, q(['#E6C9A8', '#C9D6C0', '#E9C1BE'][(k + hi) % 3]), st(ol, 1.5)); }
        s += R(dx - 3, gTop + 14, dw + 6, B - gTop - 14, q('#F4EBDD'), st(ol, 2.5)) + R(dx, gTop + 17, dw, B - gTop - 17, q(DOOR[hs.shop]), st(q(dk(DOOR[hs.shop])), 2));
        s += R(dx + 5, gTop + 22, dw - 10, 22, night ? LIT : q(GLASS)) + C(dx + dw - 6, B - 34, 2.4, q('#E9D7A8'));
        // striped awning with scalloped edge
        const ax = xx + 4, aw = w - 8, ay = gTop - 10, ah = 22, nS = Math.round(aw / 18), sw2 = aw / nS;
        let stripes = '';
        for (let k = 0; k < nS; k++) stripes += P(`M${f(ax + k * sw2 + 3)} ${f(ay)}L${f(ax + (k + 1) * sw2 + 3)} ${f(ay)}L${f(ax + (k + 1) * sw2)} ${f(ay + ah)}L${f(ax + k * sw2)} ${f(ay + ah)}Z`, k % 2 ? a2 : a1);
        let sc = `M${f(ax)} ${f(ay + ah)}`; for (let k = 0; k < nS; k++) sc += `A${f(sw2 / 2)} ${f(sw2 / 2.4)} 0 0 0 ${f(ax + (k + 1) * sw2)} ${f(ay + ah)}`;
        s += P(`M${f(ax + 3)} ${f(ay)}H${f(ax + aw + 3)}L${f(ax + aw)} ${f(ay + ah)}H${f(ax)}Z`, a2, st(aol, 3)) + stripes;
        let scF = ''; for (let k = 0; k < nS; k++) scF += P(`M${f(ax + k * sw2)} ${f(ay + ah - 0.5)}A${f(sw2 / 2)} ${f(sw2 / 2.4)} 0 0 0 ${f(ax + (k + 1) * sw2)} ${f(ay + ah - 0.5)}Z`, k % 2 ? a2 : a1);
        s += scF + S(sc, aol, 2.5) + S(`M${f(ax + 3)} ${f(ay)}H${f(ax + aw + 3)}`, aol, 3) + R(ax + 2, ay + ah - 4, aw, 3, dk(a1, 0.2), ' opacity="0.25"');
      } else {
        // front door with a transom + steps, and one window
        const dw = 34, dx = xx + (hi % 2 ? w - dw - 22 : 22), wx = hi % 2 ? xx + 18 : xx + w - 58;
        s += P(rtop(dx - 4, gTop + 6, dw + 8, B - gTop - 10, (dw + 8) / 2), q('#F4EBDD'), st(ol, 2.5));
        s += P(rtop(dx, gTop + 10, dw, B - gTop - 14, dw / 2), q(DOOR[hi % 4]), st(q(dk(DOOR[hi % 4])), 2));
        s += P(rtop(dx + 5, gTop + 15, dw - 10, 14, (dw - 10) / 2), night ? LIT : q(GLASS)) + C(dx + dw - 7, B - 34, 2.4, q('#E9D7A8'));
        s += R(dx - 8, B - 7, dw + 16, 7, q('#CFC6B6'), st(q(dk('#CFC6B6')), 2));
        s += R(wx - 3, gTop + 18, 46, 46, q('#F4EBDD'), st(ol, 2.5) + ' rx="3"') + R(wx, gTop + 21, 40, 40, winFill(decide[11] < 0.7), ' rx="2"');
        s += R(wx + 19, gTop + 21, 2.4, 40, q('#F4EBDD')) + R(wx, gTop + 40, 40, 2.4, q('#F4EBDD'));
        if (!night) s += P(`M${f(wx + 4)} ${f(gTop + 50)}L${f(wx + 22)} ${f(gTop + 26)}L${f(wx + 30)} ${f(gTop + 26)}L${f(wx + 8)} ${f(gTop + 56)}Z`, q(GLASS_HI), ' opacity="0.7"');
        // shutters on the ground window (morning: opening = shown angled)
        s += R(wx - 15, gTop + 18, 11, 46, q(hs.wall === '#EEE2C9' ? '#9FBDB4' : dk(hs.wall, 0.18)), st(ol, 2) + ' rx="2"');
        s += R(wx + 47, gTop + 18, 11, 46, q(hs.wall === '#EEE2C9' ? '#9FBDB4' : dk(hs.wall, 0.18)), st(ol, 2) + ' rx="2"');
      }
      // plinth
      s += R(xx, B - 6, w, 6, dk(wall, 0.2));
      return s;
    };
    o += wrap(fn, x0, 6, hs.w + 6);
    x0 += hs.w;
  });
  // street trees in planters
  const leaf = { morning: '#9CBF8C', noon: '#94BC86', sunset: '#C4A660', night: '#8FA98A' }[m];
  const leafC = m === 'sunset' ? mix(leaf, GRADE.sunset[0], 0.1) : g8(leaf, m), leafD = dk(leafC, 0.22), leafL = lt(leafC, 0.25), lol = dk(leafC, 0.4);
  const bark = g8('#8E7462', m), pl = g8('#B9A58C', m);
  for (const t of TREES) o += wrap(xx => {
    const k = t.s, by = B;
    let s = R(xx - 4 * k, by - 120 * k, 8 * k, 120 * k - 20, bark, st(dk(bark), 2.5));
    s += S(`M${f(xx)} ${f(by - 80 * k)}L${f(xx + 18 * k)} ${f(by - 104 * k)}M${f(xx)} ${f(by - 92 * k)}L${f(xx - 16 * k)} ${f(by - 112 * k)}`, bark, 5 * k);
    const blobs = [[0, -150, 46], [-34, -128, 34], [34, -126, 36], [-16, -176, 32], [20, -172, 32]];
    let cr = ''; for (const [dx, dy, rr] of blobs) cr += `M${f(xx + dx * k - rr * k)} ${f(by + dy * k)}a${f(rr * k)} ${f(rr * k)} 0 1 0 ${f(2 * rr * k)} 0a${f(rr * k)} ${f(rr * k)} 0 1 0 ${f(-2 * rr * k)} 0Z`;
    s += P(cr, lol, ` stroke="${lol}" stroke-width="6"`) + P(cr, leafC);
    s += E(xx + 18 * k, by - 128 * k, 32 * k, 22 * k, leafD, ' opacity="0.55"') + E(xx - 20 * k, by - 168 * k, 18 * k, 12 * k, leafL, ' opacity="0.8"');
    if (m === 'noon' || m === 'morning') for (const [dx, dy] of [[-30, -140], [10, -184], [36, -150], [-8, -126], [24, -110], [-40, -116]]) s += C(xx + dx * k, by + dy * k, 5 * k, g8('#F4C6D2', m)) + C(xx + dx * k, by + dy * k, 2 * k, g8('#FBEFE6', m));
    if (m === 'sunset') for (const [dx, dy] of [[-30, -140], [12, -184], [36, -150], [-6, -122]]) s += C(xx + dx * k, by + dy * k, 5 * k, g8('#E3A04E', m));
    // planter box
    s += P(`M${f(xx - 26 * k)} ${f(by - 30 * k)}H${f(xx + 26 * k)}L${f(xx + 21 * k)} ${f(by)}H${f(xx - 21 * k)}Z`, pl, st(dk(pl), 3));
    s += R(xx - 29 * k, by - 34 * k, 58 * k, 8 * k, lt(pl, 0.15), st(dk(pl), 2.5) + ' rx="3"');
    return s;
  }, t.x, 80, 80);
  // street lamps (post base on the sidewalk back edge)
  const post = g8('#5F6B78', m), pol = dk(post, 0.3);
  for (const L of MID_LAMPS) {
    const xx = L.x, y = L.y;
    let s = '';
    if (night) s += C(xx, y, 58, 'url(#lampHalo)');
    s += R(xx - 4, y + 22, 8, B - y - 30, post, st(pol, 2));
    s += P(`M${f(xx - 11)} ${f(B)}L${f(xx - 7)} ${f(B - 26)}H${f(xx + 7)}L${f(xx + 11)} ${f(B)}Z`, post, st(pol, 2));
    s += R(xx - 8, y + 54, 16, 6, post, st(pol, 1.5) + ' rx="2"');
    // lantern: cap, glass, base
    s += P(`M${f(xx - 18)} ${f(y - 14)}L${f(xx)} ${f(y - 28)}L${f(xx + 18)} ${f(y - 14)}Z`, post, st(pol, 2.5)) + C(xx, y - 30, 3.5, post);
    s += P(`M${f(xx - 14)} ${f(y - 14)}H${f(xx + 14)}L${f(xx + 10)} ${f(y + 16)}H${f(xx - 10)}Z`, night ? LIT2 : g8('#E8EEF0', m), st(pol, 2.5));
    if (night) s += E(xx, y, 7, 10, '#FFF6DA');
    else s += P(`M${f(xx - 8)} ${f(y - 10)}L${f(xx - 3)} ${f(y - 10)}L${f(xx - 6)} ${f(y + 12)}L${f(xx - 9)} ${f(y + 12)}Z`, '#FFFFFF', ' opacity="0.7"');
    s += R(xx - 12, y + 16, 24, 6, post, st(pol, 2) + ' rx="2"');
    o += s;
  }
  return svg(W, 300, o, defs);
}

// =====================================================================================================
// GROUND: sidewalk paving + curb + road strip (0 0 1200 260)
// =====================================================================================================
function ground(m) {
  const q = c => g8(c, m);
  const pave = q('#D9D2C5'), joint = q('#C4BCAE'), hi = q('#E6E0D5'), curbT = q('#CFC7BA'), curbF = q('#BDB5A8'), gut = q('#7F7C80'), road = ROAD[m];
  const r = rng(99);
  let o = R(0, 0, W, 162, pave);
  // slabs: rows 0–52, 52–104, 104–160; joints every 100 (staggered by 50) — periods divide 1200
  const rows = [[0, 52], [52, 104], [104, 160]];
  rows.forEach(([y0, y1], ri) => {
    for (let x = (ri % 2) * 50 - 50; x < W; x += 100) {
      const v = r(); if (v < 0.35) o += R(Math.max(0, x + 2), y0 + 2, Math.min(96, W - x - 2, x + 98), y1 - y0 - 4, v < 0.18 ? mix(pave, '#FFFFFF', 0.12) : mix(pave, joint, 0.35), ' opacity="0.7"');
    }
    o += R(0, y1 - 2, W, 3, joint) + R(0, y1 + 1, W, 2, hi, ' opacity="0.8"');
    let d = ''; for (let x = (ri % 2) * 50; x < W + 1; x += 100) d += `M${f(x)} ${f(y0 + 1)}V${f(y1 - 2)}`;
    o += S(d, joint, 3, ' stroke-linecap="butt"');
  });
  // contact shadow along the wall line
  o += R(0, 0, W, 10, q('#A79E91'), ' opacity="0.45"') + R(0, 10, W, 6, q('#A79E91'), ' opacity="0.18"');
  // a round drain cover on the paving (far from the centre)
  o += E(1010, 128, 30, 11, q('#A8A196'), st(q('#8E877C'), 3)) + S('M990 128H1030M996 123H1024M996 133H1024', q('#8E877C'), 2.2);
  // a few tiny pebbles / cracks for life
  o += S('M190 78l10 6l-4 8M720 30l8 6', joint, 2) + C(420, 140, 2.5, joint) + C(860, 90, 2, joint);
  // curb (top face + front face), gutter, road
  o += R(0, 160, W, 12, curbT) + R(0, 160, W, 2.5, lt(curbT, 0.3)) + R(0, 172, W, 14, curbF) + R(0, 172, W, 2, dk(curbF, 0.12));
  let cj = ''; for (let x = 150; x < W; x += 300) cj += `M${f(x)} 161V186`;
  o += S(cj, dk(curbF, 0.15), 2, ' stroke-linecap="butt"');
  o += R(0, 186, W, 6, gut) + R(0, 192, W, 68, road);
  // drain grate cut into the curb
  o += R(560, 176, 80, 14, q('#4F4D55'), ' rx="2"') + S('M572 178V188M586 178V188M600 178V188M614 178V188M628 178V188', q('#9A979E'), 2.5, ' stroke-linecap="butt"');
  // road texture + dashed centre line (period 100)
  o += R(0, 192, W, 4, dk(road, 0.12), ' opacity="0.5"');
  let dash = ''; for (let x = 20; x < W; x += 100) dash += R(x, 232, 60, 7, m === 'night' ? mix('#E9E4D8', '#26305C', 0.35) : q('#ECE6D8'), ' rx="3"');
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
};

module.exports = { MOODS, SKY, SKY_LILAC, ROAD, GROUND_LINE, MID_BASE, MID_LAMPS, LIT };
if (require.main === module) {
  const out = (rel, s) => { fs.writeFileSync(path.join(A, rel), s); };
  for (const m of MOODS) { out(`env/far_${m}.svg`, far(m)); out(`env/mid_${m}.svg`, mid(m)); out(`env/ground_${m}.svg`, ground(m)); }
  out('env/sun.svg', sun()); out('env/moon.svg', moon()); out('env/cloud_a.svg', cloud('a')); out('env/cloud_b.svg', cloud('b')); out('env/glow.svg', glow());
  for (const [k, fn] of Object.entries(particles)) out(`particles/${k}.svg`, fn());
  console.log('wrote env + particles to', A);
}
