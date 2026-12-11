// Bibi's Rain Trails: rainy back-garden environment + particle art generator (100 % original, hand-laid flat-cartoon SVG).
// Writes game/assets/default/env/{far,mid,ground}_{morning,noon,sunset,night}.svg,
//        env/{sun,moon,cloud_a,cloud_b,cloud_rain,glow,rainbow}.svg
//        game/assets/default/particles/{rain,drop,ripple,splash,sparkle,star,firefly,petal,leaf_a,mote,confetti_a,confetti_b,
//        soil,puff}.svg   and deletes the bakery's env/particle files that are no longer used.          (DESIGN §3, §4.3)
// Usage: node tools/art_env.js        Preview scenes + seam proof: node tools/env_scenes.js
//
// Tiling: every tileable layer is 1200 wide. Periodic patterns use periods that divide 1200, and every prop that crosses
// x = 0 / 1200 is drawn twice (at x and x -/+ 1200), so the left and right edges match pixel for pixel.
// Geometry is identical in all four moods (only colours change; night adds lit lanterns + lit far windows at the same
// spots), so render can crossfade moods layer by layer.
// Colour rule (DESIGN §3): calm, slightly desaturated sage greens, weathered brick and wood; no answer hue in a large area,
// so the light sandy bed (#EFE2C6) and the answer colours pop.
//
// Layer anchors (viewBox px; env_scenes.js envLayout() has the screen maths) — same contract as Tobi's Chalk Dots:
//   far     0 0 1200 720 : what is seen over the garden wall: soft hills, round tree crowns, poplars, neighbours' roofs
//                          with chimneys; base y 720; everything above y ≈ 240 is transparent.
//   mid     0 0 1200 300 : the old brick garden wall (coping at y 140–154), a tall clipped hedge behind it, the arched
//                          wooden GATE in a brick gateway (centre GATE_X = 300) with two hanging lanterns (MID_LAMPS),
//                          a rain barrel, a zinc watering can, two bean-pole wigwams, a wheelbarrow, potted shrubs, ferns;
//                          bases on y 290 (MID_BASE) = the foot of the wall.
//   ground  0 0 1200 260 : y 0 = foot of the wall (a strip of soil + fern tufts), then the lawn; a stepping-stone path
//                          with puddles that mirror the sky (PUDDLES, for ripples); GROUND_LINE = 150 = groundY.
//                          Bottom row colour = LAWN[m] (render fills below the tile with it; = chalk-dots' ROAD[]).
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const W = 1200;
const MOODS = ['morning', 'noon', 'sunset', 'night'];
const MID_BASE = 290, GROUND_LINE = 150;
const GATE_X = 300;
const MID_LAMPS = [{ x: 199, y: 162 }, { x: 401, y: 162 }];   // lantern glass centres in mid viewBox px (render copies these)
// puddles in the ground tile (ellipse centre + radii, ground viewBox px) — weather ripples land on them (env_scenes L.puddles)
const PUDDLES = [{ x: 150, y: 96, rx: 74, ry: 15 }, { x: 468, y: 62, rx: 50, ry: 10 }, { x: 760, y: 112, rx: 88, ry: 17 }, { x: 1040, y: 58, rx: 56, ry: 11 }];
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
// exact sky gradient per mood (DESIGN §3, rainy day); render paints top → bottom (y 0 → the wall foot line)
const SKY = { morning: ['#C9DDE6', '#FFF1DA'], noon: ['#9DB9CC', '#DCE8EE'], sunset: ['#F6A982', '#FFE3B6'], night: ['#1F2A52', '#46527E'] };
const SKY_LILAC = '#B58FC4';
const INK = '#3E3A4A';
// mood grading of the (soft-daylight-authored) garden colours: noon = the rain shower (cool grey-blue, a bit darker)
const GRADE = { morning: ['#FFF1DA', 0.1], noon: ['#8FA3B5', 0.18], sunset: ['#E99A73', 0.2], night: ['#26305C', 0.6] };
const g8 = (c, m) => mix(c, GRADE[m][0], GRADE[m][1]);
const dk = (c, t = 0.36) => mix(c, INK, t), lt = (c, t = 0.35) => mix(c, '#FFFFFF', t);
const LIT = '#FFD98A', LIT2 = '#FFEBB8', DARKWIN = '#3A4472';
// lawn tone at the bottom of the ground tile (render fills the screen below the tile with it)
const LAWN_DAY = '#98AE7E';
const LAWN = {}; for (const m of MOODS) LAWN[m] = g8(LAWN_DAY, m);
const ROAD = LAWN;   // chalk-dots name (same role)

// distant scenery: haze colour mixes toward the sky bottom
const FAR_INK = { morning: '#7C9488', noon: '#6C8290', sunset: '#8C7480', night: '#151C3C' };
const farCol = (m, t) => mix(SKY[m][1], FAR_INK[m], t);

// =====================================================================================================
// FAR: over the garden wall (0 0 1200 720), bottom anchored
// =====================================================================================================
// periodic hill line (periods 1200, 600, 400 → seamless)
const hill = (x, base, a) => base - a * (0.55 * Math.sin(x / W * 2 * Math.PI + 0.7) + 0.3 * Math.sin(x / W * 4 * Math.PI + 2.1) + 0.15 * Math.sin(x / W * 6 * Math.PI + 0.4));
function hillPath(base, a) { let d = `M0 720L0 ${f(hill(0, base, a))}`; for (let x = 10; x <= W; x += 10) d += `L${x} ${f(hill(x, base, a))}`; return d + `L${W} 720Z`; }

function far(m) {
  const B = 720, night = m === 'night';
  const back = farCol(m, night ? 0.3 : 0.22), midc = farCol(m, night ? 0.42 : 0.34), front = farCol(m, night ? 0.55 : 0.46);
  const frontD = mix(front, FAR_INK[m], 0.25), frontL = mix(front, SKY[m][1], night ? 0.12 : 0.3);
  let o = '';
  // --- back hills (far, very hazy) + a band of tiny tree dots on them
  o += P(hillPath(470, 60), back);
  { const r = rng(17); for (let x = 0; x < W; x += 22) { const y = hill(x, 470, 60) + 4, rr = 7 + r() * 6; if (r() < 0.55) o += wrap(xx => C(xx, y - rr * 0.5, rr, mix(back, FAR_INK[m], 0.12)), x, 14, 14); } }
  // --- middle hills with hedgerow lines
  o += P(hillPath(540, 44), midc);
  { let d = ''; for (let x = 0; x < W; x += 10) { const y = hill(x + 300, 575, 30); d += (x ? 'L' : 'M') + f(x) + ' ' + f(y); } o += S(d + `L${W} ${f(hill(W + 300, 575, 30))}`, mix(midc, FAR_INK[m], 0.18), 5, ' opacity="0.7"'); }
  // --- front: neighbours' cottage roofs, poplars, big round trees (fixed positions, identical in every mood)
  const parts = [];
  const roof = (x0, w, h, ridge, seed, chimney) => xx => {
    const top = B - h, rr = rng(seed);
    let s = R(xx, top + ridge, w, h - ridge, front);                                                       // wall
    s += P(poly([[xx - 10, top + ridge + 2], [xx + w * 0.18, top], [xx + w * 0.82, top], [xx + w + 10, top + ridge + 2]]), frontD);   // roof
    s += P(poly([[xx + w * 0.18, top], [xx + w * 0.5, top], [xx + w * 0.42, top + ridge + 2], [xx - 10, top + ridge + 2]]), mix(frontD, SKY[m][1], night ? 0.06 : 0.12));
    if (chimney) s += R(xx + w * chimney, top - 22, 14, 26, frontD) + R(xx + w * chimney - 2, top - 25, 18, 5, frontD);
    // small windows (lit at night)
    for (let k = 0; k < Math.floor(w / 34); k++) {
      const wx = xx + 12 + k * 34, wy = top + ridge + 14, on = rr() < 0.6;
      s += R(wx, wy, 12, 14, night ? (on ? LIT : DARKWIN) : frontL, night ? (on ? ' opacity="0.9"' : '') : ' opacity="0.6"');
    }
    return s;
  };
  const tree = (cx, cy, r, seed) => xx => {   // round crown on a short trunk: 4–5 blobs + a light side
    const q = rng(seed); let s = R(xx + cx - 4, cy + r * 0.6, 8, B - cy - r * 0.6, frontD);
    const blobs = [[0, 0, r], [-r * 0.6, r * 0.25, r * 0.7], [r * 0.62, r * 0.2, r * 0.72], [-r * 0.2, -r * 0.45, r * 0.65], [r * 0.3, -r * 0.35, r * 0.6]];
    for (const [dx, dy, rr] of blobs) s += C(xx + cx + dx, cy + dy, rr * (0.95 + q() * 0.1), front);
    s += C(xx + cx - r * 0.35, cy - r * 0.35, r * 0.42, frontL, ' opacity="0.55"');
    return s;
  };
  const poplar = (cx, h, w) => xx => { const top = B - h; return E(xx + cx, top + h * 0.42, w / 2, h * 0.42, front) + E(xx + cx - w * 0.14, top + h * 0.34, w * 0.18, h * 0.28, frontL, ' opacity="0.5"') + R(xx + cx - 3, top + h * 0.8, 6, h * 0.2, frontD); };
  parts.push([40, 150, tree(70, B - 330, 64, 3)]);
  parts.push([150, 130, roof(150, 130, 286, 34, 11, 0.7)]);
  parts.push([300, 30, poplar(14, 420, 34)]);
  parts.push([330, 30, poplar(14, 380, 30)]);
  parts.push([380, 180, tree(90, B - 300, 70, 5)]);
  parts.push([560, 170, roof(560, 170, 300, 38, 13, 0.25)]);
  parts.push([740, 140, tree(70, B - 350, 60, 7)]);
  parts.push([880, 120, roof(880, 120, 270, 30, 19, 0.6)]);
  parts.push([1010, 30, poplar(14, 400, 32)]);
  parts.push([1060, 190, tree(95, B - 320, 72, 9)]);
  for (const [bx, bw, fn] of parts) o += wrap(fn, bx, 12, bw + 12);
  // front hill band (in front of the trunks) + solid base so no sky shows below
  o += P(hillPath(640, 22), front);
  o += R(0, 660, W, 60, front);
  return svg(W, 720, o, '', `sky ${SKY[m][0]} ${SKY[m][1]}`);
}

// =====================================================================================================
// MID: brick garden wall + gate + garden props (0 0 1200 300), bases on y 290
// =====================================================================================================
const BRICK = ['#B98A73', '#B3826D', '#C2957D', '#AD7E6C', '#BE8F7A'];
const MORTAR = '#D8CCBC', COPING = '#CBC3B6';
const HEDGE = '#6E8D63';
const WOOD = '#9C7A5A';
const WALL_TOP = 140, BR_H = 15, BR_W = 40;
const HEDGE_SPANS = [[-60, 150, 58], [420, 560, 40], [760, 900, 66], [1080, 1270, 50]];   // [x0, x1, top y] behind the wall
const BARREL_X = 520, CAN_X = 574, BEANS = [656, 742], BARROW_X = 900, POTS = [96, 1168], FERNS = [36, 470, 812, 1010, 1104];

function mid(m) {
  const B = MID_BASE, night = m === 'night', q = c => g8(c, m);
  let o = '', defs = '';
  if (night) defs += rg('lampHalo', [[0, LIT2, 0.9], [0.3, LIT, 0.5], [1, LIT, 0]]) + rg('wallWash', [[0, LIT, 0.32], [1, LIT, 0]]);
  defs += lg('wet', [[0, '#3E4A5A', 0.0], [0.5, '#3E4A5A', 0.08], [1, '#3E4A5A', 0.14]], ' x1="0" y1="0" x2="0" y2="1"');
  const hedge = q(HEDGE), hedgeD = q(dk(HEDGE, 0.25)), hedgeL = q(lt(HEDGE, 0.2)), hedgeO = q(dk(HEDGE, 0.42));

  // ---- 1 tall clipped hedge behind the wall (bumpy top, leaf dabs)
  const r1 = rng(808);
  for (const [x0, x1, ty] of HEDGE_SPANS) {
    const bumps = []; for (let x = x0 + 14; x < x1 - 8; x += 22) bumps.push([x, ty + 6 + r1() * 8, 16 + r1() * 6]);
    const dabs = []; for (let k = 0; k < (x1 - x0) / 10; k++) dabs.push([x0 + 8 + r1() * (x1 - x0 - 16), ty + 14 + r1() * (WALL_TOP - ty - 10), 4 + r1() * 4, r1() < 0.5]);
    const fn = dx => {
      let s = P(rtop(x0 + dx, ty + 10, x1 - x0, WALL_TOP + 20 - ty - 10, 14), hedge, st(hedgeO, 3));
      for (const [bx, by, br] of bumps) s += C(bx + dx, by + 4, br, hedge);
      s += R(x0 + dx + 3, ty + 12, x1 - x0 - 6, WALL_TOP - ty, hedge);
      for (const [bx, by, br, light] of dabs) s += E(bx + dx, by, br * 1.4, br, light ? hedgeL : hedgeD, ` opacity="${light ? 0.55 : 0.45}"`);
      s += R(x1 + dx - 16, ty + 16, 12, WALL_TOP - ty, hedgeD, ' opacity="0.35" rx="6"');
      return s;
    };
    o += fn(0) + (x1 > W ? fn(-W) : '') + (x0 < 0 ? fn(W) : '');
  }

  // ---- 2 the brick wall: mortar, staggered bricks (period 40 → seamless), wet streaks, coping stones
  o += R(0, WALL_TOP + 12, W, B - WALL_TOP - 12, q(MORTAR));
  const rb = rng(4242);
  for (let row = 0, y = WALL_TOP + 14; y < B; row++, y += BR_H) {
    const off = (row % 2) * BR_W / 2, hh = Math.min(BR_H, B - y);
    for (let x = -BR_W + off; x < W; x += BR_W) {
      const col = q(BRICK[Math.floor(rb() * BRICK.length)]), hi = rb() < 0.25;
      const draw = xx => R(xx + 1.3, y + 1.3, BR_W - 2.6, hh - 2.6, col, ' rx="2"') + (hi ? R(xx + 4, y + 2.6, BR_W * 0.4, 1.6, '#FFFFFF', ' opacity="0.14" rx="0.8"') : '');
      o += draw(x) + (x + BR_W > W ? draw(x - W) : '') + (x < 0 ? draw(x + W) : '');
    }
  }
  o += R(0, WALL_TOP + 12, W, B - WALL_TOP - 12, 'url(#wet)');   // rain-darkened lower wall
  // drip streaks below the coping (period 150)
  let drips = ''; for (let x = 37; x < W; x += 150) drips += R(x, WALL_TOP + 14, 5, 26, q('#8E7A70'), ' opacity="0.22" rx="2.5"') + R(x + 64, WALL_TOP + 14, 4, 16, q('#8E7A70'), ' opacity="0.18" rx="2"');
  o += drips;
  // coping stones (period 60), a slight overhang + shadow line
  o += R(0, WALL_TOP + 12, W, 5, q('#7E6A62'), ' opacity="0.35"');
  for (let x = 0; x < W; x += 60) o += R(x + 0.8, WALL_TOP, 58.4, 13, q(COPING), st(q(dk(COPING, 0.3)), 1.6) + ' rx="3"') + R(x + 5, WALL_TOP + 2, 26, 2.2, '#FFFFFF', ' opacity="0.3" rx="1"');
  // moss on the coping (soft green tufts, fixed)
  const rm = rng(55); for (let k = 0; k < 14; k++) { const x = rm() * W, w = 10 + rm() * 16; o += wrap(xx => E(xx, WALL_TOP + 1, w, 4, q('#8DA872'), ' opacity="0.85"'), x, w, w); }

  // ---- 3 ivy cascading over the wall (two patches)
  const ivy = q('#6F8F5F'), ivyL = q('#8EAA76'), ivyD = q(dk('#6F8F5F', 0.3));
  for (const [ix, len, seed] of [[960, 110, 31], [120, 80, 37]]) {
    const ri = rng(seed); let s0 = '';
    const strands = []; for (let k = 0; k < 4; k++) strands.push([ix + k * 16 - 24, len * (0.5 + ri() * 0.5)]);
    o += wrap(xx => {
      let s = '';
      for (const [sx, L] of strands) {
        const dx = sx - ix + xx;
        s += S(`M${f(dx)} ${f(WALL_TOP + 4)}Q${f(dx + 8)} ${f(WALL_TOP + L * 0.5)} ${f(dx - 2)} ${f(WALL_TOP + L)}`, ivyD, 2);
        for (let t = 0.1; t < 1; t += 0.16) {
          const lx = dx + 6 * Math.sin(t * 5) + (t * 8), ly = WALL_TOP + 4 + L * t;
          s += P(`M${f(lx)} ${f(ly - 6)}L${f(lx + 6)} ${f(ly)}L${f(lx)} ${f(ly + 5)}L${f(lx - 6)} ${f(ly)}Z`, (t * 10 | 0) % 2 ? ivy : ivyL, st(ivyD, 1));
        }
      }
      return s;
    }, ix, 40, 50);
    s0 = s0;
  }

  // ---- 4 the gateway: two brick pillars with stone caps + ball finials, a brick arch over the arched wooden gate
  const gx = GATE_X, pL = gx - 75, pR = gx + 41, pw = 34, capY = 90, gw = 82, gL = gx - 41, archCY = 176;
  {
    const brickA = q('#B48571'), brickB = q('#C0927C'), mort = q(MORTAR), ol = q(dk('#B48571', 0.4));
    // fill between pillars above the gate, then pillars
    let s = R(pL, capY + 12, 150, B - capY - 12, mort, st(ol, 3));
    for (let y = capY + 14, row = 0; y < B; y += BR_H, row++) {
      const off = (row % 2) * 9;
      for (let x = pL + 1 - off; x < pL + 150; x += 18) {
        const x0 = Math.max(pL + 1.5, x + 1), x1 = Math.min(pL + 148.5, x + 17);
        if (x1 > x0) s += R(x0, y + 1, x1 - x0, BR_H - 2, (row + Math.round(x / 18)) % 3 ? brickA : brickB, ' rx="1.5"');
      }
    }
    s += R(pL, capY + 12, 150, B - capY - 12, 'url(#wet)');
    // arch ring of lighter voussoir bricks
    const r0 = gw / 2, r1 = r0 + 15;
    s += P(`M${f(gL - 15)} ${f(archCY)}A${f(r1)} ${f(r1)} 0 0 1 ${f(gL + gw + 15)} ${f(archCY)}H${f(gL + gw)}A${f(r0)} ${f(r0)} 0 0 0 ${f(gL)} ${f(archCY)}Z`, q('#C9A28A'), st(ol, 2.2));
    let vs = ''; for (let k = 1; k < 9; k++) { const a = Math.PI + k * Math.PI / 9; vs += `M${f(gx + Math.cos(a) * r0)} ${f(archCY + Math.sin(a) * r0)}L${f(gx + Math.cos(a) * r1)} ${f(archCY + Math.sin(a) * r1)}`; }
    s += S(vs, ol, 1.6, ' opacity="0.7"');
    // keystone
    s += P(poly([[gx - 8, archCY - r1 - 4], [gx + 8, archCY - r1 - 4], [gx + 6, archCY - r0 + 2], [gx - 6, archCY - r0 + 2]]), q(COPING), st(ol, 2));
    // the wooden gate (vertical boards, arched top), strap hinges, ring pull
    const wood = q(WOOD), woodD = q(dk(WOOD, 0.35)), woodL = q(lt(WOOD, 0.18));
    s += P(arch(gL, archCY - r0, gw, B - archCY + r0), wood, st(woodD, 3));
    let boards = ''; for (let k = 1; k < 6; k++) boards += `M${f(gL + k * gw / 6)} ${f(archCY - Math.sqrt(Math.max(0, r0 * r0 - (k * gw / 6 - r0) ** 2)) + 2)}V${f(B - 2)}`;
    s += S(boards, woodD, 2, ' opacity="0.75"');
    for (let k = 0; k < 6; k += 2) s += R(gL + k * gw / 6 + 3, archCY - 10, 4, B - archCY - 2, woodL, ' opacity="0.35" rx="2"');
    const iron = q('#4F5560');
    for (const hy of [archCY + 8, B - 30]) s += R(gL + 2, hy, gw * 0.62, 7, iron, ' rx="3"') + C(gL + gw * 0.62, hy + 3.5, 4.5, iron);
    s += C(gL + gw - 16, archCY + 46, 7, 'none', st(iron, 3)) + C(gL + gw - 16, archCY + 39, 3, iron);
    s += R(gL - 2, B - 4, gw + 4, 4, q('#8E8A84'));
    // pillars (darker bricks, stone caps, ball finials)
    for (const px of [pL, pR]) {
      s += R(px, capY + 8, pw, B - capY - 8, mort, st(ol, 2.5));
      for (let y = capY + 10, row = 0; y < B; y += BR_H, row++) {
        if (row % 2) s += R(px + 1.5, y + 1, pw / 2 - 2, BR_H - 2, brickA, ' rx="1.5"') + R(px + pw / 2 + 0.5, y + 1, pw / 2 - 2, BR_H - 2, brickB, ' rx="1.5"');
        else s += R(px + 1.5, y + 1, pw - 3, BR_H - 2, row % 4 ? brickB : brickA, ' rx="1.5"');
      }
      s += R(px + pw - 7, capY + 10, 6, B - capY - 10, q('#7E6058'), ' opacity="0.25"');
      s += R(px - 5, capY, pw + 10, 12, q(COPING), st(q(dk(COPING, 0.35)), 2) + ' rx="2"') + R(px - 2, capY - 5, pw + 4, 6, q(COPING), st(q(dk(COPING, 0.35)), 1.6) + ' rx="2"');
      s += C(px + pw / 2, capY - 15, 11, q(COPING), st(q(dk(COPING, 0.35)), 2)) + C(px + pw / 2 - 4, capY - 19, 3.5, '#FFFFFF', ' opacity="0.45"');
    }
    // the gateway's top course between the pillars
    s += R(pL + pw, capY + 8, 150 - 2 * pw, 8, q(COPING), st(q(dk(COPING, 0.35)), 1.6));
    // hanging lanterns on iron brackets (MID_LAMPS)
    for (const L of MID_LAMPS) {
      const side = L.x < gx ? -1 : 1, wallX = side < 0 ? pL : pR + pw, lx = L.x, ly = L.y;
      if (night) s += C(lx, ly, 46, 'url(#wallWash)') + C(lx, ly, 26, 'url(#lampHalo)');
      s += S(`M${f(wallX)} ${f(ly - 40)}H${f(lx)}V${f(ly - 26)}M${f(wallX)} ${f(ly - 30)}Q${f(wallX + side * 14)} ${f(ly - 32)} ${f(wallX + side * 16)} ${f(ly - 40)}`, iron, 2.6);
      s += R(wallX - (side < 0 ? 4 : 0), ly - 46, 4, 14, iron);
      s += P(poly([[lx - 12, ly - 13], [lx, ly - 26], [lx + 12, ly - 13]]), iron);                      // roof
      s += P(poly([[lx - 9, ly - 13], [lx + 9, ly - 13], [lx + 7, ly + 12], [lx - 7, ly + 12]]), night ? LIT2 : q('#E6E3D8'), st(iron, 2));
      if (night) s += E(lx, ly, 4, 6, '#FFF8E2');
      else s += R(lx - 6, ly - 10, 3, 16, '#FFFFFF', ' opacity="0.55"');
      s += S(`M${f(lx)} ${f(ly - 13)}V${f(ly + 12)}`, iron, 1.4) + R(lx - 9, ly + 12, 18, 4, iron, ' rx="1.5"') + C(lx, ly + 19, 2.4, iron);
    }
    o += s;
  }

  // ---- 5 potted round shrubs (terracotta toned down to a dusty clay)
  const pot = q('#B99178'), potD = q(dk('#B99178', 0.35)), shrub = q('#7A9768'), shrubD = q(dk('#7A9768', 0.3)), shrubL = q(lt('#7A9768', 0.25));
  for (const px of POTS) o += wrap(xx => {
    let s = E(xx, B + 2, 30, 4, q('#5E5A52'), ' opacity="0.2"');
    s += C(xx, B - 66, 30, shrub, st(shrubD, 3)) + C(xx - 10, B - 76, 10, shrubL, ' opacity="0.7"') + C(xx + 12, B - 56, 9, shrubD, ' opacity="0.4"');
    s += P(`M${f(xx - 24)} ${f(B - 40)}H${f(xx + 24)}L${f(xx + 18)} ${f(B)}H${f(xx - 18)}Z`, pot, st(potD, 2.5)) + R(xx - 27, B - 44, 54, 9, lt(pot, 0.1), st(potD, 2) + ' rx="3"');
    s += R(xx - 14, B - 32, 6, 26, '#FFFFFF', ' opacity="0.16" rx="3"');
    return s;
  }, px, 32, 32);

  // ---- 6 the rain barrel (wooden staves, zinc hoops, full of rainwater) + a zinc watering can
  {
    const bx = BARREL_X, bw = 64, bh = 88, top = B - bh;
    const wood = q('#8E6E52'), woodD = q(dk('#8E6E52', 0.38)), woodL = q(lt('#8E6E52', 0.2)), hoop = q('#737A82'), hoopD = q(dk('#737A82', 0.3));
    let s = E(bx, B + 3, 40, 5, q('#5E5A52'), ' opacity="0.22"');
    s += P(`M${f(bx - bw / 2)} ${f(top + 6)}Q${f(bx - bw / 2 - 7)} ${f(top + bh / 2)} ${f(bx - bw / 2)} ${f(B - 2)}H${f(bx + bw / 2)}Q${f(bx + bw / 2 + 7)} ${f(top + bh / 2)} ${f(bx + bw / 2)} ${f(top + 6)}Z`, wood, st(woodD, 3));
    let staves = ''; for (let k = -2; k <= 2; k++) staves += `M${f(bx + k * 11)} ${f(top + 8)}Q${f(bx + k * 13.5)} ${f(top + bh / 2)} ${f(bx + k * 11)} ${f(B - 3)}`;
    s += S(staves, woodD, 1.6, ' opacity="0.6"') + P(`M${f(bx - 24)} ${f(top + 10)}Q${f(bx - 30)} ${f(top + bh / 2)} ${f(bx - 24)} ${f(B - 6)}H${f(bx - 16)}Q${f(bx - 21)} ${f(top + bh / 2)} ${f(bx - 16)} ${f(top + 10)}Z`, woodL, ' opacity="0.45"');
    for (const hy of [top + 18, B - 18]) s += S(`M${f(bx - bw / 2 - 3)} ${f(hy)}Q${f(bx)} ${f(hy + 6)} ${f(bx + bw / 2 + 3)} ${f(hy)}`, hoop, 5) + S(`M${f(bx - bw / 2 - 3)} ${f(hy - 1.5)}Q${f(bx)} ${f(hy + 4.5)} ${f(bx + bw / 2 + 3)} ${f(hy - 1.5)}`, lt(hoop, 0.3), 1.2, ' opacity="0.7"');
    // rim + water surface mirroring the sky
    s += E(bx, top + 6, bw / 2 + 1, 8, wood, st(woodD, 2.5)) + E(bx, top + 7, bw / 2 - 5, 5, q(mix(SKY[m][1], '#7E98AC', 0.35)));
    s += E(bx - 8, top + 6, 9, 1.6, '#FFFFFF', ' opacity="0.5"');
    // brass-free tap (iron) + a little drip
    s += R(bx + 6, B - 30, 12, 6, hoop, st(hoopD, 1.4) + ' rx="2"') + R(bx + 14, B - 30, 4, 11, hoop, st(hoopD, 1.2));
    s += P('M' + f(bx + 16) + ' ' + f(B - 14) + 'q2.4 3.6 0 5.2q-2.4 -1.6 0 -5.2Z', q('#BFDCEB'), st(q('#7FA6BE'), 1));
    // watering can (zinc grey), rose spout to the right
    const cx = CAN_X, cz = q('#9AA5AC'), czD = q(dk('#9AA5AC', 0.36)), czL = q(lt('#9AA5AC', 0.3));
    s += E(cx + 4, B + 2, 24, 3.4, q('#5E5A52'), ' opacity="0.2"');
    s += S(`M${f(cx + 12)} ${f(B - 22)}L${f(cx + 34)} ${f(B - 42)}`, cz, 5) + S(`M${f(cx + 12)} ${f(B - 22)}L${f(cx + 34)} ${f(B - 42)}`, czD, 1.2, ' opacity="0.5"');
    s += P(poly([[cx + 32, B - 46], [cx + 40, B - 49], [cx + 42, B - 39], [cx + 35, B - 38]]), cz, st(czD, 1.6));
    s += S(`M${f(cx - 14)} ${f(B - 34)}Q${f(cx - 2)} ${f(B - 54)} ${f(cx + 10)} ${f(B - 34)}`, czD, 3.4);
    s += R(cx - 16, B - 34, 30, 34, cz, st(czD, 2.2) + ' rx="4"') + R(cx - 12, B - 30, 5, 26, czL, ' opacity="0.6" rx="2.5"');
    s += R(cx - 17, B - 26, 32, 3, czD, ' opacity="0.45"') + R(cx - 17, B - 10, 32, 3, czD, ' opacity="0.45"');
    o += s;
  }

  // ---- 7 bean poles: two wigwams of canes tied at the top, climbing vines with heart leaves, cream flowers, pods
  {
    const cane = q('#C4A878'), caneD = q(dk('#C4A878', 0.38)), vine = q('#6E8E5C'), leaf = q('#7FA06A'), leafL = q('#9DB884'), leafD = q(dk('#7FA06A', 0.35)), flower = q('#F3EBDC'), pod = q('#8CAE6E');
    BEANS.forEach((bx, bi) => {
      const top = 66 + bi * 10, spread = [-36, -13, 13, 36];
      const rv = rng(70 + bi);
      let s = E(bx, B + 2, 44, 4, q('#5E5A52'), ' opacity="0.2"');
      // canes (back two thinner + darker)
      spread.forEach((sx, k) => { s += S(`M${f(bx + sx)} ${f(B)}L${f(bx + sx * 0.12)} ${f(top)}`, k === 1 || k === 2 ? caneD : cane, k === 1 || k === 2 ? 3 : 4); });
      s += S(`M${f(bx - 6)} ${f(top + 2)}L${f(bx - 9)} ${f(top - 10)}M${f(bx + 5)} ${f(top + 2)}L${f(bx + 9)} ${f(top - 9)}`, cane, 3.4);
      s += E(bx, top + 4, 6, 3.5, q('#B49B72'), st(caneD, 1.2));   // twine knot
      // vines spiralling up the two front canes
      for (const sx of [spread[0], spread[3]]) {
        let d = '', pts = [];
        for (let t = 0; t <= 1.0001; t += 0.05) {
          const x = bx + sx + (sx * 0.12 - sx) * t * 0.9, y = B - (B - top - 14) * t * 0.92, wob = 5 * Math.sin(t * 22 + bi);
          d += (t ? 'L' : 'M') + f(x + wob) + ' ' + f(y); pts.push([x + wob, y, t]);
        }
        s += S(d, vine, 2.2);
        pts.forEach(([x, y, t], i) => {
          if (i % 2 || i === 0) return;
          const side = (i / 2) % 2 ? 1 : -1, lx = x + side * 7, ly = y - 1, sz = 7 - t * 2.5;
          s += P(`M${f(lx)} ${f(ly + sz)}C${f(lx - sz * 1.4)} ${f(ly)} ${f(lx - sz * 0.7)} ${f(ly - sz * 1.1)} ${f(lx)} ${f(ly - sz * 0.4)}C${f(lx + sz * 0.7)} ${f(ly - sz * 1.1)} ${f(lx + sz * 1.4)} ${f(ly)} ${f(lx)} ${f(ly + sz)}Z`, rv() < 0.45 ? leafL : leaf, st(leafD, 1.2));
          if (rv() < 0.28) s += C(x - side * 5, y + 3, 2.6, flower, st(q('#C9BFAA'), 0.8));
          else if (rv() < 0.22) s += S(`M${f(x - side * 4)} ${f(y + 2)}q${f(-side * 2)} 8 ${f(-side * 1)} 15`, pod, 2.6);
        });
      }
      o += s;
    });
  }

  // ---- 8 the wheelbarrow (zinc tray, wooden handles, one wheel at the front-right) with a little seedling in soil
  {
    const xx = BARROW_X, tray = q('#8FA0A6'), trayD = q(dk('#8FA0A6', 0.38)), trayL = q(lt('#8FA0A6', 0.3)), wood = q('#A07E5E'), woodD = q(dk('#A07E5E', 0.38));
    const soil = q('#7E6450'), tire = q('#4F5560');
    let s = E(xx + 4, B + 2, 60, 5, q('#5E5A52'), ' opacity="0.22"');
    s += S(`M${f(xx - 62)} ${f(B - 34)}L${f(xx + 30)} ${f(B - 40)}`, woodD, 6) + S(`M${f(xx - 62)} ${f(B - 34)}L${f(xx + 30)} ${f(B - 40)}`, wood, 3.4);   // handle
    s += S(`M${f(xx - 34)} ${f(B - 36)}L${f(xx - 40)} ${f(B - 1)}M${f(xx - 12)} ${f(B - 38)}L${f(xx - 10)} ${f(B - 1)}`, woodD, 4);              // legs
    s += P(`M${f(xx - 46)} ${f(B - 72)}H${f(xx + 44)}L${f(xx + 30)} ${f(B - 36)}H${f(xx - 30)}Z`, tray, st(trayD, 2.6));                      // tray
    s += E(xx - 1, B - 72, 45, 6, soil, st(trayD, 2)) + C(xx - 14, B - 74, 3, q(dk('#7E6450', 0.2))) + C(xx + 12, B - 73, 2.4, q(dk('#7E6450', 0.2)));
    s += S(`M${f(xx + 2)} ${f(B - 74)}V${f(B - 88)}`, q('#6E8E5C'), 2.2);
    s += P(`M${f(xx + 2)} ${f(B - 86)}Q${f(xx - 10)} ${f(B - 96)} ${f(xx - 12)} ${f(B - 88)}Q${f(xx - 4)} ${f(B - 82)} ${f(xx + 2)} ${f(B - 86)}Z`, q('#86A86E'), st(q('#5E7E4E'), 1.2));
    s += P(`M${f(xx + 2)} ${f(B - 86)}Q${f(xx + 14)} ${f(B - 96)} ${f(xx + 16)} ${f(B - 88)}Q${f(xx + 8)} ${f(B - 82)} ${f(xx + 2)} ${f(B - 86)}Z`, q('#9DB884'), st(q('#5E7E4E'), 1.2));
    s += R(xx - 38, B - 66, 34, 5, trayL, ' opacity="0.45" rx="2.5"');
    s += S(`M${f(xx + 28)} ${f(B - 40)}L${f(xx + 44)} ${f(B - 20)}`, woodD, 4);
    s += C(xx + 46, B - 19, 18, tire) + C(xx + 46, B - 19, 10, q('#A3ABB0'), st(q('#6E767C'), 2)) + C(xx + 46, B - 19, 3, tire);
    o += s;
  }

  // ---- 9 fern clumps at the wall foot
  const fern = q('#7E9E6A'), fernD = q(dk('#7E9E6A', 0.3));
  for (const fx of FERNS) o += wrap(xx => {
    let s = '';
    for (const [a, L] of [[-1.15, 30], [-0.6, 38], [0, 40], [0.6, 38], [1.15, 30]]) {
      const ex = xx + Math.sin(a) * L, ey = B - Math.cos(a) * L * 0.9;
      s += S(`M${f(xx)} ${f(B)}Q${f(xx + Math.sin(a) * L * 0.4)} ${f(B - L * 0.75)} ${f(ex)} ${f(ey)}`, fernD, 2);
      for (let t = 0.25; t < 0.95; t += 0.14) {
        const px = xx + (ex - xx) * t, py = B + (ey - B) * t - 4 * Math.sin(t * 3);
        s += E(px - 4, py + 1, 5 * (1.1 - t), 2.2, fern, ` transform="rotate(${f(-30 + a * 20)} ${f(px - 4)} ${f(py + 1)})"`) + E(px + 4, py + 1, 5 * (1.1 - t), 2.2, fern, ` transform="rotate(${f(30 + a * 20)} ${f(px + 4)} ${f(py + 1)})"`);
      }
    }
    return s;
  }, fx, 40, 40);

  // plinth shadow line at the wall foot
  o += R(0, B - 3, W, 3, q('#6E5E56'), ' opacity="0.3"');
  return svg(W, 300, o, defs);
}

// =====================================================================================================
// GROUND: soil strip + lawn + stepping stones + puddles (0 0 1200 260)
// =====================================================================================================
const STONES = (() => {   // stepping stones along a gentle wave (period 1200), getting bigger towards the viewer
  const out = [], r = rng(606);
  for (let k = 0; k < 12; k++) {
    const x = k * 100 + 30 + r() * 30, y = 78 + 34 * Math.sin(k / 12 * 2 * Math.PI * 2 + 0.6) + r() * 8;
    const s = 0.75 + (y - 40) / 140 * 0.55;
    out.push({ x, y, rx: 30 * s, ry: 11 * s, rot: (r() - 0.5) * 10 });
  }
  return out;
})();
function ground(m) {
  const q = c => g8(c, m), night = m === 'night';
  const lawn = q('#AFC394'), lawnB = q('#A5BA8A'), lawnD = q('#8FA677'), soil = q('#8A7260'), soilD = q('#76604F');
  let o = '', defs = '';
  // lawn: soft vertical gradient (far = lighter / hazier) + gentle mowing bands (period-free horizontal bands)
  defs += lg('lawn', [[0, q('#B6C89C')], [0.55, lawn], [1, LAWN[m]]], ' x1="0" y1="0" x2="0" y2="1"');
  o += R(0, 0, W, 260, 'url(#lawn)');
  for (const [y, h] of [[34, 18], [78, 24], [130, 30], [196, 36]]) o += R(0, y, W, h, lawnB, ' opacity="0.45"');
  // soil strip at the wall foot + contact shadow
  o += R(0, 0, W, 16, soil) + R(0, 14, W, 4, soilD, ' opacity="0.5"') + R(0, 0, W, 5, '#2E2A30', ' opacity="0.22"');
  const rs = rng(21);
  let pebbles = ''; for (let k = 0; k < 40; k++) { const x = rs() * W, y = 5 + rs() * 8; pebbles += wrap(xx => E(xx, y, 2.4, 1.5, q('#A89482'), ' opacity="0.8"'), x, 3, 3); }
  o += pebbles;
  // a soft wet sheen along the lawn's top (rain), period-free
  o += R(0, 18, W, 6, '#FFFFFF', ` opacity="${night ? 0.03 : 0.08}"`);
  // puddles mirroring the sky: darker rim, sky-coloured water, two highlight streaks
  const water = night ? '#6C7AAE' : mix(SKY[m][1], SKY[m][0], 0.45), waterD = night ? '#3E4A78' : mix(SKY[m][0], '#5F7486', 0.35);   // night: moonlit
  for (const p of PUDDLES) o += wrap(xx => {
    let s = E(xx, p.y + 1.5, p.rx + 5, p.ry + 3.5, lawnD, ' opacity="0.65"');
    s += E(xx, p.y, p.rx, p.ry, waterD) + E(xx + p.rx * 0.05, p.y + p.ry * 0.15, p.rx * 0.92, p.ry * 0.78, water);
    s += E(xx - p.rx * 0.32, p.y - p.ry * 0.25, p.rx * 0.3, p.ry * 0.14, '#FFFFFF', ` opacity="${night ? 0.25 : 0.55}"`);
    s += E(xx + p.rx * 0.28, p.y + p.ry * 0.25, p.rx * 0.18, p.ry * 0.1, '#FFFFFF', ` opacity="${night ? 0.18 : 0.4}"`);
    return s;
  }, p.x, p.rx + 6, p.rx + 6);
  // stepping stones (flat grey-beige, a darker lower lip + a light top highlight, a few moss specks)
  const stone = q('#D3CCC0'), stoneD = q('#ADA597'), stoneL = q('#E6E0D6');
  for (const s0 of STONES) o += wrap(xx => {
    const tr = ` transform="rotate(${f(s0.rot)} ${f(xx)} ${f(s0.y)})"`;
    return `<g${tr}>` + E(xx, s0.y + s0.ry * 0.35, s0.rx, s0.ry, stoneD) + E(xx, s0.y, s0.rx, s0.ry, stone) +
      E(xx - s0.rx * 0.25, s0.y - s0.ry * 0.3, s0.rx * 0.45, s0.ry * 0.3, stoneL, ' opacity="0.8"') +
      C(xx + s0.rx * 0.45, s0.y + s0.ry * 0.1, 2.2, q('#9AB27E'), ' opacity="0.8"') + '</g>';
  }, s0.x, s0.rx + 4, s0.rx + 4);
  // grass tufts + clover + tiny white daisies (fixed rng), kept sparse in the lower calm band
  const rt = rng(77);
  const tuft = (x, y, s, col) => S(`M${f(x - 5 * s)} ${f(y)}q${f(1 * s)} ${f(-7 * s)} ${f(-3 * s)} ${f(-11 * s)}M${f(x)} ${f(y)}q0 ${f(-8 * s)} ${f(1 * s)} ${f(-14 * s)}M${f(x + 5 * s)} ${f(y)}q${f(-1 * s)} ${f(-7 * s)} ${f(3 * s)} ${f(-11 * s)}`, col, 2.2 * Math.min(1.2, s));
  for (let k = 0; k < 46; k++) {
    const x = rt() * W, y = 24 + rt() * 220, s = 0.7 + (y / 260) * 0.8, kind = rt();
    let fn;
    if (kind < 0.6) { const col = rt() < 0.5 ? lawnD : q('#9DB386'); fn = xx => tuft(xx, y, s, col); }
    else if (kind < 0.82) fn = xx => { let s2 = ''; for (const [dx, dy] of [[-3, -2], [3, -2], [0, 2]]) s2 += C(xx + dx * s, y + dy * s, 3.2 * s, q('#90AA7A')); return s2; };
    else fn = xx => { let s2 = ''; for (let a = 0; a < 5; a++) s2 += E(xx + Math.cos(a * 1.2566) * 3 * s, y + Math.sin(a * 1.2566) * 2 * s, 2.4 * s, 1.6 * s, night ? q('#E8E4D8') : '#F6F3EA'); return s2 + C(xx, y, 1.5 * s, q('#D9B870')); };
    o += wrap(fn, x, 14, 14);
  }
  return svg(W, 260, o, defs);
}

// =====================================================================================================
// single props: sun, moon, clouds (white + rain), glow, rainbow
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
  o += P('M80 34A46 46 0 1 0 122 98A40 40 0 1 1 80 34Z', '#F6EFD6', st('#D8CFB2', 4));
  o += C(64, 96, 6, '#E7DFC3') + C(58, 70, 4, '#E7DFC3') + C(80, 112, 4.5, '#E7DFC3');
  o += P('M66 44A38 38 0 0 0 46 70', 'none', ` stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" opacity="0.7"`);
  return svg(160, 160, o, d);
}
const CLOUD_BLOBS = {
  a: [[86, 92, 46], [140, 70, 56], [204, 82, 46], [250, 100, 32], [52, 108, 26]],
  b: [[70, 98, 34], [118, 80, 44], [176, 66, 50], [232, 88, 38], [272, 106, 22]],
  rain: [[64, 94, 36], [112, 72, 48], [170, 60, 54], [226, 78, 44], [268, 100, 28], [140, 98, 40]],
};
function cloud(v) {
  const blobs = CLOUD_BLOBS[v];
  let d = ''; for (const [x, y, r] of blobs) d += circ(x, y, r);
  const rain = v === 'rain';
  const base = rain ? '#AEBBC8' : '#F7F9FB', under = rain ? '#8E9DAE' : '#D3DEE8', belly = rain ? '#9AA9B9' : '#E6EDF3', hi = rain ? '#C7D1DB' : '#FFFFFF';
  let o = `<g transform="translate(0 4)">${P(d, under)}${R(30, 100, 260, 32, under, ' rx="16"')}</g>`;
  o += P(d, base) + R(30, 100, 260, 32, base, ' rx="16"');
  o += R(44, 116, 232, 13, belly, ' rx="6.5" opacity="0.55"');
  o += E(blobs[1][0] - 12, blobs[1][1] - 22, 24, 11, hi, rain ? ' opacity="0.8"' : '');
  if (rain) o += E(blobs[2][0] + 8, blobs[2][1] - 30, 18, 8, hi, ' opacity="0.6"');
  return svg(320, 140, o);
}
function glow() {
  return svg(256, 256, C(128, 128, 128, 'url(#g)'), rg('g', [[0, '#FFE6A8', 0.9], [0.25, '#FFD98A', 0.55], [0.6, '#FFD98A', 0.18], [1, '#FFD98A', 0]]));
}
// a soft pastel arc (0 0 1200 600): centre (600, 600), outer radius 560, 6 bands of 16 px, white haze on both edges;
// the legs fade out towards the bottom (mask) so it can rise from behind the hills at any alpha.
const RAINBOW = { cx: 600, cy: 600, r: 560, band: 16 };
function rainbow() {
  const bands = ['#F2A7A2', '#F6C79C', '#F4E3A2', '#BBDCAE', '#A9CBE6', '#BDB2DD'];
  const { cx, cy, r, band } = RAINBOW;
  const arcD = rr => `M${f(cx - rr)} ${f(cy)}A${f(rr)} ${f(rr)} 0 0 1 ${f(cx + rr)} ${f(cy)}`;
  let o = S(arcD(r - band * 3), '#FFFFFF', band * 6 + 22, ' opacity="0.22" stroke-linecap="butt"');
  bands.forEach((c, i) => { o += S(arcD(r - band * (i + 0.5)), c, band + 0.8, ' stroke-linecap="butt" opacity="0.9"'); });
  o += S(arcD(r - 1), '#FFFFFF', 2.4, ' opacity="0.35" stroke-linecap="butt"');
  const defs = lg('rbf', [[0, '#FFFFFF'], [0.55, '#FFFFFF'], [1, '#FFFFFF', 0]], ' gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="600"') +
    `<mask id="rbm" maskUnits="userSpaceOnUse" x="0" y="0" width="1200" height="600"><rect x="0" y="0" width="1200" height="600" fill="url(#rbf)"/></mask>`;
  return svg(1200, 600, `<g mask="url(#rbm)">${o}</g>`, defs);
}

// =====================================================================================================
// particles (32 x 32). Sprites that render tints (p.tint) are white / light grey: confetti_a, confetti_b, petal, puff.
// =====================================================================================================
const particles = {
  // a thin vertical rain streak (render rotates it by p.rot and stretches it by p.sy): faint grey-blue underlay so it reads
  // on the pale sky, white core
  rain: () => svg(32, 32, S('M16 2V30', '#5A7890', 4, ' opacity="0.7"') + S('M16 2V30', 'url(#rs)', 2.2),
    lg('rs', [[0, '#FFFFFF', 0.2], [0.4, '#F2F8FC', 0.85], [1, '#FFFFFF', 1]], ' gradientUnits="userSpaceOnUse" x1="16" y1="2" x2="16" y2="30"')),
  // a round raindrop (water blue, catch-light)
  drop: () => svg(32, 32, P('M16 3Q24 14 24 20A8 8 0 0 1 8 20Q8 14 16 3Z', '#BDE6FA', st('#4FB3E8', 2)) + E(13, 19, 2.4, 3.6, '#FFFFFF', ' opacity="0.9"') + P('M19 24A5 5 0 0 0 21.5 19.5', 'none', ' stroke="#8ACCF0" stroke-width="1.6" stroke-linecap="round"')),
  // a flat ripple ring (already in perspective: 30 × 12)
  ripple: () => svg(32, 32, E(16, 16, 14.5, 5.6, 'none', st('#FFFFFF', 1.8) + ' opacity="0.9"') + E(16, 16.6, 8, 3, 'none', st('#FFFFFF', 1.2) + ' opacity="0.6"') + E(16, 17.4, 14.5, 5.6, 'none', st('#5F86A2', 1) + ' opacity="0.25"')),
  // a water crown splash
  splash: () => svg(32, 32, P('M4 26Q8 24 9 18Q11 22 12.5 16Q14 21 16 12Q18 21 19.5 16Q21 22 23 18Q24 24 28 26Z', '#BDE6FA', st('#4FB3E8', 1.6)) +
    E(16, 26, 12, 3, '#8ACCF0', ' opacity="0.8"') + C(9, 11, 2.2, '#BDE6FA', st('#4FB3E8', 1.2)) + C(16, 6, 2.6, '#BDE6FA', st('#4FB3E8', 1.2)) + C(23, 10, 2, '#BDE6FA', st('#4FB3E8', 1.2)) +
    P('M12 22Q13 19 14 18', 'none', ' stroke="#FFFFFF" stroke-width="1.4" stroke-linecap="round"')),
  sparkle: () => svg(32, 32, C(16, 16, 15, 'url(#kg)') + P('M16 1Q17.7 14.3 31 16Q17.7 17.7 16 31Q14.3 17.7 1 16Q14.3 14.3 16 1Z', '#FFF8E6') + P('M16 7.5Q16.9 15.1 24.5 16Q16.9 16.9 16 24.5Q15.1 16.9 7.5 16Q15.1 15.1 16 7.5Z', '#FFFFFF'),
    rg('kg', [[0, '#FFF6DC', 0.6], [1, '#FFF6DC', 0]])),
  star: () => svg(32, 32, P('M16 2.8L19.8 11.6L29.3 12.5L22.1 18.8L24.2 28.1L16 23.2L7.8 28.1L9.9 18.8L2.7 12.5L12.2 11.6Z', '#FFF1C4', st('#FFF1C4', 3)) + P('M15.4 8L17.6 13L23 13.5L18.9 17.1L20.1 22.5L15.4 19.7L10.7 22.5L11.9 17.1L7.8 13.5L13.2 13Z', '#FFFFFF')),
  firefly: () => svg(32, 32, C(16, 16, 16, 'url(#ff)') + C(16, 16, 5.6, '#FBFFD0') + C(15, 15, 2.6, '#FFFFFF'),
    rg('ff', [[0, '#F6FFB8', 1], [0.35, '#E6F08A', 0.7], [1, '#E6F08A', 0]])),
  // a white petal (tinted by render with the flower's colour; untinted = a pale blossom petal)
  petal: () => svg(32, 32, `<g transform="rotate(-20 16 16)">${P('M16 29Q5 23 6 13Q7 5 12.5 3.5L16 8L19.5 3.5Q25 5 26 13Q27 23 16 29Z', '#FFFFFF', st('#D9D9D9', 1.8))}${P('M16 26Q22.5 21.5 21.5 14Q20.5 9 18 8L16 10.5Z', '#EDEDED', ' opacity="0.9"')}${S('M16 12V24', '#E2E2E2', 1.3)}</g>`),
  // a small sage-green leaf
  leaf_a: () => svg(32, 32, `<g transform="rotate(28 16 16)">${P('M16 2Q26 9 25 18Q24 26 16 29Q8 26 7 18Q6 9 16 2Z', '#9DBB84', st('#5E7E4E', 2))}${P('M16 2Q26 9 25 18Q24 26 16 29Z', '#86A86E', ' opacity="0.6"')}${S('M16 6V31M16 13L11 9M16 13L21 9M16 19L10 15M16 19L22 15', '#5E7E4E', 1.3)}</g>`),
  // a soft glowing mote (drizzle shimmer / pollen)
  mote: () => svg(32, 32, C(16, 16, 15, 'url(#mg)') + C(16, 16, 3.4, '#FFFFFF', ' opacity="0.9"'), rg('mg', [[0, '#FFFFFF', 0.8], [0.4, '#FFF6E0', 0.35], [1, '#FFF6E0', 0]])),
  confetti_a: () => svg(32, 32, `<g transform="rotate(18 16 16)">${R(8, 11, 16, 10, '#FFFFFF', ' rx="2.5"')}${R(8, 16.5, 16, 4.5, '#D8D8D8', ' rx="2"')}</g>`),
  confetti_b: () => svg(32, 32, S('M5 21Q9 11 13 19T21 17T27 11', '#DADADA', 4.6) + S('M5 20.3Q9 10.3 13 18.3T21 16.3T27 10.3', '#FFFFFF', 2.6)),
  // a brown soil crumb cluster (mole)
  soil: () => svg(32, 32, P('M7 18L10 11L17 8L24 11L26 18L21 24L12 25Z', '#8A6A4E', st('#5E4632', 2)) + P('M11 15L13 11L18 10L21 12L17 15Z', '#A88A6C', ' opacity="0.8"') + C(18, 19, 2.2, '#6E523A') + C(12, 20, 1.5, '#6E523A') + C(26, 7, 2.2, '#8A6A4E', st('#5E4632', 1.2)) + C(5, 26, 1.8, '#8A6A4E', st('#5E4632', 1.2))),
  // a soft round puff (dust / mist; render may tint it, e.g. soil brown)
  puff: () => svg(32, 32, C(12, 18, 9, 'url(#pf)') + C(19, 14, 10, 'url(#pf)') + C(21, 21, 7.5, 'url(#pf)') + C(17, 15, 3, '#FFFFFF', ' opacity="0.5"'),
    rg('pf', [[0, '#FFFFFF', 0.85], [0.55, '#F1F1F1', 0.5], [1, '#F1F1F1', 0]])),
};
// bakery files no longer used by the garden
const OBSOLETE = ['env/light.svg', ...['spring', 'summer', 'autumn', 'winter'].flatMap(s => ['far', 'mid', 'ground'].map(l => `env/${l}_${s}.svg`)),
  ...['crumb', 'flour', 'sprinkle_a', 'sprinkle_b', 'steam', 'snow', 'leaf_b'].map(p => `particles/${p}.svg`)];

module.exports = { MOODS, SKY, SKY_LILAC, LAWN, ROAD, GROUND_LINE, MID_BASE, MID_LAMPS, GATE_X, PUDDLES, RAINBOW, LIT, PARTICLES: Object.keys(particles) };
if (require.main === module) {
  const out = (rel, s) => { fs.writeFileSync(path.join(A, rel), s); };
  for (const m of MOODS) { out(`env/far_${m}.svg`, far(m)); out(`env/mid_${m}.svg`, mid(m)); out(`env/ground_${m}.svg`, ground(m)); }
  out('env/sun.svg', sun()); out('env/moon.svg', moon()); out('env/cloud_a.svg', cloud('a')); out('env/cloud_b.svg', cloud('b'));
  out('env/cloud_rain.svg', cloud('rain')); out('env/glow.svg', glow()); out('env/rainbow.svg', rainbow());
  for (const [k, fn] of Object.entries(particles)) out(`particles/${k}.svg`, fn());
  for (const rel of OBSOLETE) { const p = path.join(A, rel); if (fs.existsSync(p)) { fs.unlinkSync(p); console.log('deleted', rel); } }
  console.log('wrote env + particles to', A);
}
