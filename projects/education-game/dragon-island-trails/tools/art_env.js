// Bon's Treasure Trails: Dragon Rock cove environment + particle art generator (100 % original, hand-laid flat-cartoon SVG).
// Writes game/assets/default/env/{far,mid,ground}_{sunny,breezy,rain,rainbow}.svg,
//        env/{sun,cloud_a,cloud_b,cloud_rain,glow,rainbow}.svg
//        game/assets/default/particles/{rain,drop,ripple,splash,sparkle,star,firefly,petal,leaf_a,mote,confetti_a,confetti_b,
//        soil,puff,feather,coin,sand,spark}.svg   and deletes the rainy-garden files that are no longer used
//        (env/{far,mid,ground}_{morning,noon,sunset,night}.svg, env/moon.svg).                  (DESIGN §0.3, §0.5, §4.3)
// Usage: node tools/art_env.js        Preview scenes + seam proof: node tools/env_scenes.js
//
// Tiling: every tileable layer is 1200 wide. Periodic patterns use periods that divide 1200, and every prop that crosses
// x = 0 / 1200 is drawn twice (at x and x -/+ 1200), so the left and right edges match pixel for pixel.
// Geometry is identical in all four weathers (only colours / wetness / whitecaps / lit lanterns change), so render can
// crossfade the moods layer by layer.
// Colour rule: calm, slightly hazy teal sea, warm sandstone, muted palm greens, pale warm sand; no answer hue in a large
// area, so the parchment map (#F4E7C6) and the answer colours pop. The sand (#EBCF9C…) is warmer and darker than the map.
//
// Layer anchors (viewBox px; env_scenes.js envLayout() has the screen maths):
//   far     0 0 1200 720 : the open sea: horizon at y HORIZON (430), everything above is transparent sky except the tall
//                          sea-stack ARCH (the sleeping-dragon rock, centre ARCH_X) and the ship's masts; the distant palm
//                          island (ISLE_X), the anchored pirate ship (SHIP_X); the sea runs to y 720 (opaque).
//   mid     0 0 1200 300 : the shore line props, bases on y 290 (MID_BASE) = the water's edge: the cliff with Bon's round cave
//                          (CAVE_X, nest inside), two sea stacks joined by a rope bridge with 2 lanterns, palms, big
//                          tropical leaves, beach grass, a pier post with a rope coil.
//   ground  0 0 1200 260 : y 0 = the water's edge (foam + wet sand), then the dry beach; tide pools (POOLS, for rain
//                          ripples), shells, driftwood, beach grass; GROUND_LINE = 150 = groundY (Bon's feet).
//                          Bottom row colour = SAND[m] (render fills below the tile with it).
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const W = 1200;
const MOODS = ['sunny', 'breezy', 'rain', 'rainbow'];
const MID_BASE = 290, GROUND_LINE = 150, HORIZON = 430;
const ARCH_X = 340, SHIP_X = 66, ISLE_X = 1120;
const CAVE_X = 200, CAVE_Y = 196;
// warm lights in mid viewBox px (render copies these): the cave mouth (big soft glow, no pool) + the 2 bridge lanterns
const MID_LAMPS = [{ x: CAVE_X, y: 206, s: 1.5, pool: false }, { x: 456, y: 160, s: 1, pool: true }, { x: 610, y: 152, s: 1, pool: true }];
// tide pools in the ground tile (ellipse centre + radii, ground viewBox px) — weather ripples land on them
const POOLS = [{ x: 132, y: 66, rx: 62, ry: 13 }, { x: 512, y: 104, rx: 78, ry: 16 }, { x: 812, y: 58, rx: 48, ry: 10 }, { x: 1062, y: 112, rx: 70, ry: 15 }];
const PUDDLES = POOLS;   // baseline name (weather.setGround puddles)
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
const VLG = ' x1="0" y1="0" x2="0" y2="1"';
function svg(w, h, body, defs = '', comment = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${comment ? `<!-- ${comment} -->` : ''}${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
}
// draw fn(x) once, plus a wrapped copy if it crosses an edge (l / r = horizontal extent left / right of x)
const wrap = (fn, x, l, r) => fn(x) + (x + r > W ? fn(x - W) : '') + (x - l < 0 ? fn(x + W) : '');
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const circ = (x, y, r) => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;

// ---------------- palettes ----------------
// exact sky gradient per weather (DESIGN §0.3); render paints top → bottom (y 0 → the water's edge line)
const SKY = { sunny: ['#7EC8F0', '#E9F7FF'], breezy: ['#9CD3EE', '#F2F8F2'], rain: ['#8FA6B8', '#D5DEE4'], rainbow: ['#8ACFEF', '#FFF0D8'] };
const SKY_LILAC = '#B58FC4';   // kept for the recipe (unused: ambient.skyLilac = 0 in every weather)
const INK = '#3E3A4A';
// weather grading of the daylight-authored colours: rain = cool grey-blue and a bit darker
const GRADE = { sunny: ['#FFF4DC', 0.04], breezy: ['#E8F3F0', 0.07], rain: ['#7F93A6', 0.24], rainbow: ['#FFE8CC', 0.07] };
const g8 = (c, m) => mix(c, GRADE[m][0], GRADE[m][1]);
const dk = (c, t = 0.36) => mix(c, INK, t), lt = (c, t = 0.35) => mix(c, '#FFFFFF', t);
const LIT = '#FFD98A', LIT2 = '#FFEBB8';
// sea per weather: far (horizon) → near (the shallows at the water's edge)
const SEA = { sunny: ['#5AACC6', '#94D8D2'], breezy: ['#5EA9C0', '#97D4CD'], rain: ['#738F9E', '#A2BAB8'], rainbow: ['#5CB1C8', '#9CDCD4'] };
// sand tone at the bottom of the ground tile (render fills the screen below the tile with it)
const SAND_DAY = '#E9CB95';
const SAND = {}; for (const m of MOODS) SAND[m] = g8(SAND_DAY, m);
const LAWN = SAND;   // baseline name (same role)
// rock (sandstone, warm grey) and greens (muted, calmer than answer green)
const ROCK = '#BBA88F', ROCK_D = '#98856E', ROCK_O = '#6E5D4C', ROCK_L = '#D6C7AF';
const PALM = '#74A36C', PALM_D = '#4F7C52', PALM_L = '#94BE84', TRUNK = '#A98A66', TRUNK_D = '#7C6248';
const MOSS = '#93B07C';

// =====================================================================================================
// palm + leaf helpers (shared by far / mid)
// =====================================================================================================
// a palm: trunk from (x, base) curving to the crown (x + lean, base − h), fronds around the crown
function palm(x, base, h, lean, col, opts = {}) {
  const { trunk = TRUNK, trunkD = TRUNK_D, leaf = PALM, leafD = PALM_D, leafL = PALM_L, w0 = 14, outline = true, nuts = '#7A5A3E', seed = 1 } = col;
  const r = rng(seed), cx = x + lean, cy = base - h, qx = x + lean * 0.15, qy = base - h * 0.55;
  let s = '';
  // trunk: tapered segments along a quadratic
  const pt = t => [(1 - t) * (1 - t) * x + 2 * (1 - t) * t * qx + t * t * cx, (1 - t) * (1 - t) * base + 2 * (1 - t) * t * qy + t * t * cy];
  let left = [], right = [];
  for (let k = 0; k <= 12; k++) {
    const t = k / 12, [px, py] = pt(t), [nx, ny] = pt(Math.min(1, t + 0.01)), [ox, oy] = pt(Math.max(0, t - 0.01));
    const dx = nx - ox, dy = ny - oy, L = Math.hypot(dx, dy) || 1, wv = w0 * (1 - 0.4 * t) / 2;
    left.push([px - dy / L * wv, py + dx / L * wv]); right.push([px + dy / L * wv, py - dx / L * wv]);
  }
  s += P(poly(left.concat(right.reverse())), trunk, outline ? st(trunkD, 2.4) : '');
  let rings = ''; for (let k = 1; k < 12; k++) { const [px, py] = pt(k / 12); rings += `M${f(px - w0 * 0.42 * (1 - 0.4 * k / 12))} ${f(py + 1)}q${f(w0 * 0.42 * (1 - 0.4 * k / 12))} 3 ${f(w0 * 0.84 * (1 - 0.4 * k / 12))} 0`; }
  s += S(rings, trunkD, 1.4, ' opacity="0.6"');
  // fronds: angles (0 = right), length; each a curved leaf with a notched lower edge
  const fr = opts.fronds || [[-170, 1], [-140, 0.9], [-105, 0.75], [-70, 0.8], [-35, 0.95], [-8, 1], [160, 0.7], [20, 0.75]];
  const Lf = opts.len || h * 0.5;
  const fronds = fr.map(([a, k]) => {
    const ang = a * Math.PI / 180, L = Lf * k * (0.92 + r() * 0.16), droop = 0.55;
    const tx = cx + Math.cos(ang) * L, ty = cy + Math.sin(ang) * L * 0.75 + L * droop * 0.5;
    const mx = cx + Math.cos(ang) * L * 0.55, my = cy + Math.sin(ang) * L * 0.55 - L * 0.12;
    const nxv = -(ty - cy), nyv = tx - cx, nl = Math.hypot(nxv, nyv) || 1, wd = L * 0.16;
    const ux = nxv / nl * wd, uy = nyv / nl * wd;
    const up = `M${f(cx)} ${f(cy)}Q${f(mx - ux)} ${f(my - uy)} ${f(tx)} ${f(ty)}`;
    const body = up + `Q${f(mx + ux * 0.9)} ${f(my + uy * 0.9)} ${f(cx)} ${f(cy)}Z`;
    // notches: short strokes from the midrib to the lower edge in the frond's dark colour
    let notch = '';
    for (let t = 0.3; t < 0.95; t += 0.13) {
      const bx = (1 - t) * (1 - t) * cx + 2 * (1 - t) * t * mx + t * t * tx, by = (1 - t) * (1 - t) * cy + 2 * (1 - t) * t * my + t * t * ty;
      notch += `M${f(bx)} ${f(by)}l${f(ux * 0.9 * (1 - t))} ${f(uy * 0.9 * (1 - t))}`;
    }
    return { body, mid: up, notch, back: a < -90 || a > 90 };
  });
  for (const fd of fronds) if (fd.back) s += P(fd.body, leafD, outline ? st(mix(leafD, INK, 0.3), 2) : '');
  if (nuts) s += C(cx - 5, cy + 5, w0 * 0.42, nuts) + C(cx + 5, cy + 6, w0 * 0.4, nuts) + C(cx, cy + 9, w0 * 0.38, mix(nuts, INK, 0.15));
  for (const fd of fronds) if (!fd.back) s += P(fd.body, leaf, outline ? st(leafD, 2) : '') + S(fd.notch, leafD, 1.3, ' opacity="0.8"') + S(fd.mid, leafL, 1.4, ' opacity="0.8"');
  return s;
}
// a clump of big tropical (banana-like) leaves fanning up from (x, base)
function leafClump(x, base, size, col, seed, n = 5) {
  const { leaf, leafD, leafL } = col, r = rng(seed);
  let s = '';
  for (let k = 0; k < n; k++) {
    const a = -Math.PI / 2 + (k - (n - 1) / 2) * 0.42 + (r() - 0.5) * 0.2, L = size * (0.75 + r() * 0.35);
    const tx = x + Math.cos(a) * L, ty = base + Math.sin(a) * L * 0.92, bx = x + Math.cos(a) * L * 0.18, by = base + Math.sin(a) * L * 0.18;
    const nx = -Math.sin(a), ny = Math.cos(a), wd = L * 0.24;
    const mx = (bx + tx) / 2, my = (by + ty) / 2;
    const body = `M${f(x)} ${f(base)}L${f(bx)} ${f(by)}C${f(mx + nx * wd * 1.3)} ${f(my + ny * wd * 1.3)} ${f(tx + nx * wd * 0.4)} ${f(ty + ny * wd * 0.4)} ${f(tx)} ${f(ty)}C${f(tx - nx * wd * 0.4)} ${f(ty - ny * wd * 0.4)} ${f(mx - nx * wd * 1.3)} ${f(my - ny * wd * 1.3)} ${f(bx)} ${f(by)}Z`;
    const c = k % 2 ? leafL : leaf;
    s += P(body, c, st(leafD, 2));
    s += P(`M${f(bx)} ${f(by)}C${f(mx + nx * wd * 1.3)} ${f(my + ny * wd * 1.3)} ${f(tx + nx * wd * 0.4)} ${f(ty + ny * wd * 0.4)} ${f(tx)} ${f(ty)}L${f(mx)} ${f(my)}Z`, leafD, ' opacity="0.22"');
    let veins = `M${f(bx)} ${f(by)}L${f(tx)} ${f(ty)}`;
    for (let t = 0.22; t < 0.9; t += 0.14) {
      const vx = bx + (tx - bx) * t, vy = by + (ty - by) * t, ww = wd * 1.05 * Math.sin(Math.PI * Math.min(1, t * 1.05));
      veins += `M${f(vx)} ${f(vy)}l${f(nx * ww + Math.cos(a) * 6)} ${f(ny * ww + Math.sin(a) * 6)}M${f(vx)} ${f(vy)}l${f(-nx * ww + Math.cos(a) * 6)} ${f(-ny * ww + Math.sin(a) * 6)}`;
    }
    s += S(veins, leafD, 1.3, ' opacity="0.55"');
  }
  return s;
}
// beach grass: thin blades fanning up
function grass(x, base, h, col, seed) {
  const r = rng(seed); let d = '';
  for (let k = 0; k < 7; k++) { const a = (k - 3) * 0.2 + (r() - 0.5) * 0.15, L = h * (0.6 + r() * 0.5); d += `M${f(x + (k - 3) * 1.6)} ${f(base)}q${f(Math.sin(a) * L * 0.2)} ${f(-L * 0.6)} ${f(Math.sin(a) * L)} ${f(-Math.cos(a) * L)}`; }
  return S(d, col, 2);
}

// =====================================================================================================
// FAR: the open sea + the Dragon Rock arch + the palm island + the anchored ship (0 0 1200 720), bottom anchored
// =====================================================================================================
function far(m) {
  const B = 720, H0 = HORIZON, q = c => g8(c, m), rain = m === 'rain', breezy = m === 'breezy';
  const [seaFar, seaNear] = SEA[m], skyB = SKY[m][1];
  const haze = (c, t) => mix(q(c), skyB, t);
  let o = '', defs = '';
  defs += lg('sea', [[0, mix(seaFar, skyB, 0.2)], [0.08, seaFar], [0.45, mix(seaFar, seaNear, 0.55)], [1, seaNear]], ` gradientUnits="userSpaceOnUse" x1="0" y1="${H0}" x2="0" y2="${B}"`);
  // ---- distant hazy headlands on the horizon (very soft)
  const hd = haze('#7FA6A2', rain ? 0.55 : 0.62);
  for (const [x0, w, h] of [[560, 170, 20], [740, 120, 13], [880, 150, 17]]) o += wrap(xx => P(`M${f(xx)} ${f(H0 + 1)}Q${f(xx + w * 0.3)} ${f(H0 - h)} ${f(xx + w * 0.55)} ${f(H0 - h * 0.8)}Q${f(xx + w * 0.8)} ${f(H0 - h * 0.6)} ${f(xx + w)} ${f(H0 + 1)}Z`, hd), x0, 4, w + 4);
  // ---- the distant palm island (two palms), hazy
  {
    const ix = ISLE_X, base = H0 + 3, hz = rain ? 0.42 : 0.38;
    let s = P(`M${f(ix - 74)} ${f(base)}Q${f(ix - 40)} ${f(base - 26)} ${f(ix)} ${f(base - 28)}Q${f(ix + 44)} ${f(base - 26)} ${f(ix + 78)} ${f(base)}Z`, haze('#86AE7A', hz));
    s += P(`M${f(ix - 74)} ${f(base)}Q${f(ix)} ${f(base - 9)} ${f(ix + 78)} ${f(base)}Z`, haze('#E8D2A4', hz));
    const pc = { trunk: haze(TRUNK, hz), trunkD: haze(TRUNK_D, hz), leaf: haze(PALM, hz), leafD: haze(PALM_D, hz), leafL: haze(PALM_L, hz), w0: 5, outline: false, nuts: null };
    s += palm(ix - 18, base - 22, 56, -10, { ...pc, seed: 3 }, { len: 26 }) + palm(ix + 20, base - 22, 44, 9, { ...pc, seed: 4 }, { len: 22 });
    o += wrap(xx => `<g transform="translate(${f(xx - ix)} 0)">${s}</g>`, ix, 90, 90);
  }
  // ---- the sea (opaque from the horizon down)
  o += R(0, H0, W, B - H0, 'url(#sea)');
  o += R(0, H0, W, 3, lt(seaFar, 0.35), ' opacity="0.7"');
  // gentle swell bands (periods divide 1200)
  for (const [y, a, k] of [[470, 6, 3], [530, 8, 4], [610, 10, 2]]) {
    let d = `M0 ${f(y)}`; for (let x = 0; x <= W; x += 20) d += `L${x} ${f(y + a * Math.sin(x / W * k * 2 * Math.PI))}`;
    o += P(d + `L${W} ${B}L0 ${B}Z`, lt(seaNear, 0.12), ` opacity="${rain ? 0.12 : 0.16}"`);
  }
  // wave dashes: rows nearer = longer, more opaque; fixed rng per row, wrapped
  const rw = rng(4040), waveCol = rain ? lt(seaNear, 0.25) : '#FFFFFF';
  let waves = '';
  [[448, 10, 0.3, 12], [468, 16, 0.34, 11], [494, 22, 0.38, 10], [526, 28, 0.42, 9], [566, 34, 0.46, 8], [612, 42, 0.5, 7], [664, 50, 0.52, 6], [708, 58, 0.5, 5]].forEach(([y, len, a, n]) => {
    for (let k = 0; k < n; k++) {
      const x = (k + rw()) * W / n, yy = y + (rw() - 0.5) * 8, L = len * (0.7 + rw() * 0.6), lw = 1.4 + (y - H0) / 120;
      waves += wrap(xx => S(`M${f(xx - L / 2)} ${f(yy)}q${f(L / 2)} ${f(-lw * 2.2)} ${f(L)} 0`, waveCol, lw, ` opacity="${f(rain ? a * 0.6 : a)}"`), x, L / 2 + 2, L / 2 + 2);
    }
  });
  o += waves;
  // breezy: whitecaps (little foamy crests) all over the sea
  if (breezy) {
    const rc = rng(77);
    for (let k = 0; k < 34; k++) {
      const y = H0 + 18 + rc() * (B - H0 - 30), s0 = 0.5 + (y - H0) / (B - H0) * 1.2, x = rc() * W;
      o += wrap(xx => P(`M${f(xx - 9 * s0)} ${f(y)}Q${f(xx - 3 * s0)} ${f(y - 6 * s0)} ${f(xx + 4 * s0)} ${f(y - 4 * s0)}Q${f(xx + 1 * s0)} ${f(y - 1 * s0)} ${f(xx + 9 * s0)} ${f(y)}Z`, '#FFFFFF', ' opacity="0.85"'), x, 10 * s0, 10 * s0);
    }
  }
  // sunny / rainbow: a soft light path on the water + a few baked sparkles
  if (!rain) {
    const rs = rng(99);
    for (let k = 0; k < 16; k++) {
      const x = rs() * W, y = H0 + 10 + rs() * 140, s0 = 2 + rs() * 3;
      o += wrap(xx => P(`M${f(xx)} ${f(y - s0 * 2)}L${f(xx + s0 * 0.5)} ${f(y - s0 * 0.5)}L${f(xx + s0 * 2)} ${f(y)}L${f(xx + s0 * 0.5)} ${f(y + s0 * 0.5)}L${f(xx)} ${f(y + s0 * 2)}L${f(xx - s0 * 0.5)} ${f(y + s0 * 0.5)}L${f(xx - s0 * 2)} ${f(y)}L${f(xx - s0 * 0.5)} ${f(y - s0 * 0.5)}Z`, '#FFFFFF', ` opacity="${breezy ? 0.5 : 0.75}"`), x, 8, 8);
    }
  }
  // rain: soft dimples on the water
  if (rain) {
    const rd = rng(31);
    for (let k = 0; k < 40; k++) { const x = rd() * W, y = H0 + 20 + rd() * (B - H0 - 30), s0 = 0.6 + (y - H0) / (B - H0); o += wrap(xx => E(xx, y, 6 * s0, 1.8 * s0, 'none', st(lt(seaNear, 0.35), 1.2) + ' opacity="0.6"'), x, 8, 8); }
  }

  // ---- the anchored pirate ship (patched cream sails, navy pennant with a cream dot)
  {
    const sx = SHIP_X, wl = 455, hz = rain ? 0.22 : 0.14;
    const hull = haze('#8C6A4C', hz), hullD = haze('#664B35', hz), hullL = haze('#A9845F', hz), trim = haze('#E8D7B2', hz);
    const sail = haze('#F4EAD2', hz * 0.8), sailD = haze('#DCCBA6', hz), patch = haze('#E5D2A8', hz), patch2 = haze('#EFE0BE', hz), mast = haze('#7A5B40', hz), rope = haze('#7E6A55', hz);
    const navy = haze('#2F4A6E', hz), dot = haze('#F6EBD2', hz);
    let s = '';
    s += E(sx + 4, wl + 6, 84, 7, mix(seaFar, '#2E4A58', 0.35), ' opacity="0.35"');   // reflection
    // anchor chain from the bow into the sea
    s += S(`M${f(sx - 70)} ${f(wl - 16)}Q${f(sx - 92)} ${f(wl - 2)} ${f(sx - 100)} ${f(wl + 10)}`, rope, 2.2, ' stroke-dasharray="3 3"');
    // masts + yards
    s += S(`M${f(sx - 18)} ${f(wl - 14)}V${f(wl - 132)}M${f(sx + 30)} ${f(wl - 14)}V${f(wl - 104)}`, mast, 4.2);
    s += S(`M${f(sx - 52)} ${f(wl - 26)}L${f(sx - 104)} ${f(wl - 44)}`, mast, 3.4);   // bowsprit
    s += S(`M${f(sx - 104)} ${f(wl - 44)}L${f(sx - 18)} ${f(wl - 128)}M${f(sx - 18)} ${f(wl - 128)}L${f(sx + 30)} ${f(wl - 100)}L${f(sx + 70)} ${f(wl - 26)}`, rope, 1.2, ' opacity="0.8"');
    // sails (bellied) with patches + stitches
    const sailShape = (x0, y0, w, h, belly) => `M${f(x0)} ${f(y0)}Q${f(x0 + w / 2)} ${f(y0 - 4)} ${f(x0 + w)} ${f(y0)}Q${f(x0 + w + belly)} ${f(y0 + h / 2)} ${f(x0 + w)} ${f(y0 + h)}Q${f(x0 + w / 2)} ${f(y0 + h + 4)} ${f(x0)} ${f(y0 + h)}Q${f(x0 + belly)} ${f(y0 + h / 2)} ${f(x0)} ${f(y0)}Z`;
    const belly = breezy ? 9 : 5;
    for (const [x0, y0, w, h] of [[sx - 44, wl - 124, 52, 40], [sx - 48, wl - 80, 60, 46], [sx + 10, wl - 98, 40, 32], [sx + 6, wl - 62, 48, 36]]) {
      s += P(sailShape(x0, y0, w, h, belly), sail, st(sailD, 2));
      s += P(`M${f(x0 + w * 0.62)} ${f(y0 + 2)}Q${f(x0 + w + belly)} ${f(y0 + h / 2)} ${f(x0 + w * 0.62)} ${f(y0 + h - 2)}Z`, sailD, ' opacity="0.35"');
      s += S(`M${f(x0 - 3)} ${f(y0 - 1)}H${f(x0 + w + 3)}`, mast, 2.6);
    }
    // patches (squares with stitch dashes)
    for (const [px, py, pw, ph, c] of [[sx - 30, wl - 112, 14, 12, patch], [sx - 22, wl - 66, 18, 14, patch2], [sx + 22, wl - 52, 13, 12, patch], [sx + 18, wl - 92, 11, 10, patch2]]) {
      s += R(px, py, pw, ph, c, st(sailD, 1.2) + ' rx="1.5"') + R(px + 2, py + 2, pw - 4, ph - 4, 'none', st(mix(sailD, INK, 0.2), 0.9) + ' stroke-dasharray="2 2" rx="1"');
    }
    // pennant (navy, cream dot) — flutters further when breezy
    const fl = breezy ? 30 : 22;
    s += P(`M${f(sx - 18)} ${f(wl - 132)}Q${f(sx - 18 + fl * 0.5)} ${f(wl - 136)} ${f(sx - 18 + fl)} ${f(wl - 128)}Q${f(sx - 18 + fl * 0.5)} ${f(wl - 126)} ${f(sx - 18)} ${f(wl - 120)}Z`, navy) + C(sx - 18 + fl * 0.35, wl - 128, 2.4, dot);
    // hull: a rounded boat with a raised stern (right), cream trim line, 4 portholes
    s += P(`M${f(sx - 72)} ${f(wl - 24)}L${f(sx + 56)} ${f(wl - 24)}L${f(sx + 62)} ${f(wl - 40)}L${f(sx + 80)} ${f(wl - 40)}L${f(sx + 76)} ${f(wl - 8)}Q${f(sx + 60)} ${f(wl + 4)} ${f(sx)} ${f(wl + 4)}Q${f(sx - 52)} ${f(wl + 2)} ${f(sx - 72)} ${f(wl - 24)}Z`, hull, st(hullD, 2.4));
    s += S(`M${f(sx - 68)} ${f(wl - 17)}Q${f(sx)} ${f(wl - 12)} ${f(sx + 77)} ${f(wl - 20)}`, trim, 3);
    s += S(`M${f(sx - 60)} ${f(wl - 8)}Q${f(sx)} ${f(wl - 2)} ${f(sx + 70)} ${f(wl - 9)}`, hullL, 2, ' opacity="0.6"');
    for (let k = 0; k < 4; k++) s += C(sx - 36 + k * 22, wl - 5 + Math.abs(k - 1.5) * 0.6, 3.2, hullD) + C(sx - 36.8 + k * 22, wl - 6, 1.2, trim, ' opacity="0.7"');
    s += R(sx + 58, wl - 46, 24, 6, hullL, st(hullD, 1.6) + ' rx="2"');   // stern rail
    // waterline foam
    s += S(`M${f(sx - 70)} ${f(wl + 1)}Q${f(sx)} ${f(wl + 8)} ${f(sx + 76)} ${f(wl - 2)}`, '#FFFFFF', 2.2, ' opacity="0.7"');
    o += wrap(xx => `<g transform="translate(${f(xx - sx)} 0)">${s}</g>`, sx, 110, 90);
  }

  // ---- Dragon Rock: a tall sea-stack arch whose smooth ridge is a sleeping dragon's back (head resting low on the left,
  //      friendly closed eye, rounded back plates of moss, the tall shoulder on the right); the sea shows through the arch
  {
    const ax = ARCH_X, dx = 0, base = 612, lift = -64;   // drawn around x 300, then moved to ARCH_X and lifted (smaller, farther)
    const rock = mix(q(ROCK), skyB, 0.1), rockD = mix(q(ROCK_D), skyB, 0.08), rockO = mix(q(ROCK_O), skyB, 0.06), rockL = mix(q(ROCK_L), skyB, 0.1);
    const moss = mix(q(MOSS), skyB, 0.08), mossD = mix(q(dk(MOSS, 0.3)), skyB, 0.06), mossL = mix(q(lt(MOSS, 0.25)), skyB, 0.08);
    const X = v => f(v + dx);
    const outer = `M${X(150)} ${base}C${X(146)} 560 ${X(150)} 500 ${X(170)} 470C${X(184)} 448 ${X(220)} 438 ${X(246)} 444C${X(268)} 420 ${X(286)} 362 ${X(318)} 320C${X(342)} 286 ${X(366)} 254 ${X(394)} 254C${X(424)} 256 ${X(444)} 286 ${X(450)} 330C${X(456)} 400 ${X(452)} 520 ${X(460)} ${base}Z`;
    const hole = `M${X(250)} ${base}C${X(250)} 548 ${X(268)} 492 ${X(300)} 488C${X(332)} 486 ${X(348)} 540 ${X(350)} ${base}Z`;
    let s = '';
    s += E(305, base + 10, 170, 10, mix(seaFar, '#2E4A58', 0.4), ' opacity="0.3"');   // reflection
    s += P(outer + hole, rock, st(rockO, 3.6) + ' fill-rule="evenodd"');
    // right-side shade (the shoulder) + the arch's inner shade
    s += P(`M${X(404)} 262C${X(432)} 272 ${X(446)} 300 ${X(450)} 330C${X(456)} 400 ${X(452)} 520 ${X(460)} ${base}L${X(418)} ${base}C${X(414)} 520 ${X(420)} 400 ${X(410)} 330Z`, rockD, ' opacity="0.75"');
    s += P(`M${X(300)} 488C${X(332)} 486 ${X(348)} 540 ${X(350)} ${base}L${X(338)} ${base}C${X(336)} 546 ${X(326)} 500 ${X(300)} 488Z`, rockD, ' opacity="0.8"');
    s += P(`M${X(150)} ${base}C${X(146)} 560 ${X(150)} 500 ${X(170)} 470L${X(180)} 480C${X(166)} 510 ${X(164)} 560 ${X(168)} ${base}Z`, rockD, ' opacity="0.45"');
    // soft strata lines
    s += S(`M${X(190)} 540Q${X(220)} 534 ${X(246)} 540M${X(366)} 420Q${X(396)} 412 ${X(430)} 420M${X(360)} 470Q${X(392)} 464 ${X(436)} 472M${X(372)} 540Q${X(404)} 532 ${X(440)} 540M${X(300)} 400Q${X(320)} 392 ${X(348)} 398M${X(400)} 340Q${X(420)} 334 ${X(440)} 342`, rockD, 2.2, ' opacity="0.6"');
    // highlight along the ridge (upper-left light)
    s += S(`M${X(176)} 470C${X(190)} 452 ${X(220)} 446 ${X(244)} 452M${X(262)} 432C${X(282)} 380 ${X(300)} 350 ${X(322)} 324C${X(344)} 296 ${X(364)} 270 ${X(390)} 266`, rockL, 4, ' opacity="0.75"');
    // the sleeping face on the head end: a closed-eye smile line, a nostril dimple, a soft cheek
    s += S(`M${X(196)} 466Q${X(205)} 474 ${X(216)} 466`, rockO, 2.8) + S(`M${X(214)} 463l4 -3M${X(206)} 462l1 -4`, rockO, 1.8, ' opacity="0.8"');
    s += E(+X(168), 486, 3.2, 2.2, rockO, ' opacity="0.7"');
    s += E(+X(214), 484, 7, 4, '#E8A99A', ' opacity="0.35"');
    // little horn nubs behind the eye
    s += P(`M${X(228)} 446Q${X(230)} 426 ${X(242)} 430Q${X(241)} 440 ${X(239)} 447Z`, rockL, st(rockO, 2));
    s += grass(294, 418, 12, mossD, 8) + grass(306, 420, 9, moss, 9) + grass(186, 520, 10, mossD, 10);
    // rounded moss plates along the back (the dragon's spikes, soft)
    const ridge = [[262, 420, 12], [284, 382, 15], [306, 346, 17], [330, 312, 18], [356, 282, 18], [384, 262, 17], [414, 266, 14], [436, 290, 11]];
    for (const [px, py, r0] of ridge) {
      const nx = px - 330, ny = py - 420, L = Math.hypot(nx, ny) || 1;   // plates point away from a centre inside the rock
      const ux = nx / L, uy = ny / L, tipx = px + ux * r0 * 1.3, tipy = py + uy * r0 * 1.3 - 4;
      s += P(`M${X(px - uy * r0 * 0.8)} ${f(py + ux * r0 * 0.8)}Q${X(tipx - uy * r0 * 0.55)} ${f(tipy + ux * r0 * 0.55)} ${X(tipx)} ${f(tipy)}Q${X(tipx + uy * r0 * 0.55)} ${f(tipy - ux * r0 * 0.55)} ${X(px + uy * r0 * 0.8)} ${f(py - ux * r0 * 0.8)}Z`, rockL, st(rockO, 2.6));
      s += P(`M${X(tipx)} ${f(tipy)}Q${X(tipx + uy * r0 * 0.55)} ${f(tipy - ux * r0 * 0.55)} ${X(px + uy * r0 * 0.8)} ${f(py - ux * r0 * 0.8)}L${X(px)} ${f(py)}Z`, rock, ' opacity="0.7"');
    }
    // grass tufts on the shoulder top + a tiny tail curl stone in the water at the right
    s += grass(392, 258, 16, mossD, 5) + grass(420, 268, 12, mossD, 6);
    s += P(`M${X(472)} ${base}C${X(470)} 590 ${X(486)} 578 ${X(498)} 586C${X(508)} 592 ${X(500)} 604 ${X(492)} 600C${X(500)} 606 ${X(506)} ${base} ${X(506)} ${base}Z`, rock, st(rockO, 2.6));
    // a small rock at the head
    s += P(`M${X(110)} ${base}Q${X(114)} 592 ${X(128)} 590Q${X(140)} 592 ${X(142)} ${base}Z`, rock, st(rockO, 2.4));
    // foam at the feet
    s += S(`M${X(106)} ${base - 1}Q${X(150)} ${base + 6} ${X(250)} ${base - 1}M${X(350)} ${base - 1}Q${X(420)} ${base + 6} ${X(512)} ${base - 1}`, '#FFFFFF', 3, ` opacity="${rain ? 0.55 : 0.8}"`);
    o += wrap(xx => `<g transform="translate(${f(xx - 300)} ${lift})">${s}</g>`, ax, 200, 215);
  }
  return svg(W, 720, o, defs, `sky ${SKY[m][0]} ${SKY[m][1]}`);
}

// =====================================================================================================
// MID: the cliff with Bon's cave, sea stacks + rope bridge, palms, big leaves (0 0 1200 300), bases on y 290
// =====================================================================================================
const STACKS = [{ x: 470, w: 58, top: 182 }, { x: 600, w: 66, top: 172 }];
const PALMS = [{ x: 694, h: 236, lean: 30, seed: 11 }, { x: 830, h: 190, lean: -26, seed: 12 }, { x: 1040, h: 214, lean: 22, seed: 13 }, { x: 52, h: 110, lean: -16, seed: 14, top: 84 }];
function mid(m) {
  const B = MID_BASE, q = c => g8(c, m), rain = m === 'rain';
  let o = '', defs = '';
  const rock = q(ROCK), rockD = q(ROCK_D), rockO = q(ROCK_O), rockL = q(ROCK_L);
  const moss = q(MOSS), mossD = q(dk(MOSS, 0.3));
  const greens = { leaf: q(PALM), leafD: q(PALM_D), leafL: q(PALM_L) };
  const pcol = { trunk: q(TRUNK), trunkD: q(TRUNK_D), ...greens, nuts: q('#7A5A3E') };
  defs += rg('cave', rain ? [[0, '#D8A35E'], [0.55, '#8E6440'], [1, '#4E3A2C']] : [[0, '#7C6048'], [0.6, '#5A4434'], [1, '#3E3028']], ' cx="0.5" cy="0.75" r="0.75"');
  if (rain) defs += rg('lampHalo', [[0, LIT2, 0.9], [0.3, LIT, 0.5], [1, LIT, 0]]);

  // ---- 1 the cliff (left), wrapped: rounded sandstone mass with a grassy cap
  {
    const cliff = `M-60 ${B}L-60 130C-46 100 0 80 60 76C140 70 220 76 270 102C306 122 322 170 328 222C330 252 334 274 340 ${B}Z`;
    const fn = dx => {
      const T = `translate(${dx} 0)`;
      let s = `<g transform="${T}">`;
      s += P(cliff, rock, st(rockO, 3.6));
      s += P(`M270 102C306 122 322 170 328 222C330 252 334 274 340 ${B}L306 ${B}C304 240 300 160 270 102Z`, rockD, ' opacity="0.6"');
      s += S('M-40 150Q0 142 60 152M-40 210Q20 200 90 212M270 150Q296 146 316 156M282 252Q310 246 332 254M-50 262Q-20 254 40 264', rockD, 2.4, ' opacity="0.6"');
      s += S('M-40 112C-20 96 20 88 80 86', rockL, 4, ' opacity="0.7"');
      // grassy cap with soft drips of moss
      s += P('M-60 124C-46 96 0 76 60 72C140 66 220 72 272 98C278 106 272 112 262 108C244 116 236 104 218 110C204 118 194 106 174 112C160 120 146 106 124 112C104 120 94 106 72 110C54 118 40 106 18 112C0 120 -12 108 -30 114C-44 120 -52 116 -60 136Z', moss, st(mossD, 2.4));
      s += S('M-44 104Q-10 84 60 80', q(lt(MOSS, 0.3)), 3, ' opacity="0.7"');
      // the cave mouth: stone rim ring, warm interior, a sand floor, Bon's nest
      const cx = CAVE_X, cy = CAVE_Y, rx = 60, ry = 64, fl = 266;
      const mouth = `M${cx - rx} ${fl}V${cy}A${rx} ${ry} 0 0 1 ${cx + rx} ${cy}V${fl}Z`;
      s += P(`M${cx - rx - 14} ${fl + 4}V${cy}A${rx + 14} ${ry + 14} 0 0 1 ${cx + rx + 14} ${cy}V${fl + 4}Z`, rockL, st(rockO, 2.6));
      s += S(`M${cx - rx - 7} ${cy + 20}V${cy}A${rx + 7} ${ry + 7} 0 0 1 ${cx + rx + 7} ${cy}V${cy + 20}`, rockD, 1.6, ' stroke-dasharray="10 9" opacity="0.6"');
      s += P(mouth, 'url(#cave)', st(rockO, 3));
      // hanging lantern inside the cave roof (lit in the rain)
      s += S(`M${cx + 24} ${cy - ry + 6}V${cy - 22}`, '#5A4434', 1.6);
      s += P(poly([[cx + 16, cy - 22], [cx + 32, cy - 22], [cx + 30, cy - 2], [cx + 18, cy - 2]]), rain ? LIT2 : '#C9B48E', st('#5A4434', 1.8)) + R(cx + 15, cy - 25, 18, 4, '#5A4434', ' rx="1.5"');
      if (rain) s += C(cx + 24, cy - 12, 22, 'url(#lampHalo)');
      // sand floor + Bon's cosy nest (woven twigs, cream lining, a little pillow and a shell)
      s += P(`M${cx - rx} ${fl}Q${cx} ${fl - 22} ${cx + rx} ${fl}Z`, q('#E3C48E'));
      const nest = q('#A07A52'), nestD = q('#6E5236'), lining = q('#FFF1D0');
      s += E(cx - 4, 250, 42, 15, nest, st(nestD, 2.4));
      s += E(cx - 4, 245, 32, 8, lining, st(q('#EAD3A6'), 1.6)) + E(cx + 12, 242, 10, 5, q('#F6EBD2'), st(q('#D9C49C'), 1.2));
      s += C(cx + 12, 242, 1.6, q('#2F4A6E'), ' opacity="0.6"') + C(cx + 17, 241, 1.4, q('#2F4A6E'), ' opacity="0.6"');
      let tw = ''; for (let k = 0; k < 9; k++) { const a = -0.9 + k * 0.23; tw += `M${f(cx - 4 + Math.cos(a + Math.PI) * 40)} ${f(252 + Math.sin(a) * 3)}l${f(14 + (k % 3) * 4)} ${f(-4 + (k % 2) * 7)}`; }
      s += S(tw, nestD, 1.6, ' opacity="0.8"') + S(`M${cx - 44} 252Q${cx - 4} 266 ${cx + 36} 252`, nestD, 1.8, ' opacity="0.7"');
      s += P(`M${cx + 40} ${fl - 4}q6 -10 12 0z`, q('#F3D9C4'), st(q('#C9A88E'), 1.2));
      // big leaves framing the cave (right side) + ferns on the left
      s += leafClump(cx + 96, B, 66, greens, 41, 4) + leafClump(cx - 104, B, 56, greens, 42, 4);
      s += `</g>`;
      return s;
    };
    o += fn(0) + fn(W);   // the cliff crosses x = 0 (drawn at −60…340 and again at +1200)
  }
  // a small palm on the cliff top (wrapped with the cliff)
  for (const p of PALMS.filter(p => p.top)) o += wrap(xx => palm(xx, p.top + 6, p.h, p.lean, { ...pcol, w0: 10, seed: p.seed }, { len: 54 }), p.x, 90, 90);

  // ---- 2 the two sea stacks + the rope bridge between them, with 2 lanterns on posts
  {
    const [s1, s2] = STACKS;
    let s = '';
    for (const sk of STACKS) {
      const { x, w, top } = sk, hw = w / 2;
      const body = `M${f(x - hw - 8)} ${B}C${f(x - hw - 2)} ${f(B - 60)} ${f(x - hw - 6)} ${f(top + 60)} ${f(x - hw + 2)} ${f(top + 16)}Q${f(x - hw + 6)} ${f(top)} ${f(x)} ${f(top - 2)}Q${f(x + hw - 4)} ${f(top)} ${f(x + hw)} ${f(top + 18)}C${f(x + hw + 6)} ${f(top + 70)} ${f(x + hw + 2)} ${f(B - 70)} ${f(x + hw + 10)} ${B}Z`;
      s += P(body, rock, st(rockO, 3.2));
      s += P(`M${f(x + hw * 0.35)} ${f(top + 4)}Q${f(x + hw - 4)} ${f(top + 4)} ${f(x + hw)} ${f(top + 18)}C${f(x + hw + 6)} ${f(top + 70)} ${f(x + hw + 2)} ${f(B - 70)} ${f(x + hw + 10)} ${B}H${f(x + hw * 0.4)}C${f(x + hw * 0.5)} ${f(B - 80)} ${f(x + hw * 0.6)} ${f(top + 60)} ${f(x + hw * 0.35)} ${f(top + 4)}Z`, rockD, ' opacity="0.6"');
      s += S(`M${f(x - hw + 4)} ${f(top + 60)}Q${f(x)} ${f(top + 54)} ${f(x + hw - 2)} ${f(top + 62)}M${f(x - hw)} ${f(top + 120)}Q${f(x)} ${f(top + 114)} ${f(x + hw + 2)} ${f(top + 122)}`, rockD, 2, ' opacity="0.55"');
      s += S(`M${f(x - hw + 6)} ${f(top + 30)}Q${f(x - hw + 2)} ${f(top + 80)} ${f(x - hw + 4)} ${f(top + 140)}`, rockL, 3.4, ' opacity="0.6"');
      // grassy top
      s += P(`M${f(x - hw)} ${f(top + 12)}Q${f(x)} ${f(top - 14)} ${f(x + hw)} ${f(top + 14)}Q${f(x + hw * 0.5)} ${f(top + 6)} ${f(x + hw * 0.2)} ${f(top + 12)}Q${f(x - hw * 0.3)} ${f(top + 4)} ${f(x - hw)} ${f(top + 12)}Z`, moss, st(mossD, 2));
      s += grass(x - hw * 0.5, top + 2, 14, mossD, x) + grass(x + hw * 0.4, top + 4, 12, mossD, x + 1);
    }
    // rope bridge: deck planks hanging on a catenary between the stack tops, two hand ropes + vertical hangers
    const ax = s1.x + s1.w / 2 - 6, ay = s1.top + 4, bx = s2.x - s2.w / 2 + 6, by = s2.top + 4, sag = 22;
    const deck = t => [ax + (bx - ax) * t, ay + (by - ay) * t + sag * 4 * t * (1 - t)];
    const hand = t => [ax + (bx - ax) * t, ay - 30 + (by - ay) * t + sag * 0.55 * 4 * t * (1 - t)];
    const rope = q('#8E7656'), ropeD = q('#5E4A34'), plank = q('#B08C64'), plankD = q('#7A5E40');
    let dd = '', hd = '', hang = '';
    for (let k = 0; k <= 20; k++) { const [x, y] = deck(k / 20); dd += (k ? 'L' : 'M') + f(x) + ' ' + f(y); const [hx, hy] = hand(k / 20); hd += (k ? 'L' : 'M') + f(hx) + ' ' + f(hy); if (k % 2 === 0 && k > 0 && k < 20) hang += `M${f(hx)} ${f(hy)}L${f(x)} ${f(y)}`; }
    s += S(hd, ropeD, 2.6) + S(hang, rope, 1.4);
    for (let k = 1; k < 11; k++) {
      const t = k / 11, [x, y] = deck(t), [x2, y2] = deck(t + 0.01), a = Math.atan2(y2 - y, x2 - x) * 180 / Math.PI;
      s += `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(a)})">` + R(-4, -2, 8, 8, plank, st(plankD, 1.4) + ' rx="1.5"') + '</g>';
    }
    s += S(dd, ropeD, 2.4);
    // posts on the stack tops + lantern arms
    for (const [px, py, side, L] of [[ax + 2, ay, -1, MID_LAMPS[1]], [bx - 2, by, 1, MID_LAMPS[2]]]) {
      s += R(px - 4, py - 40, 8, 44, plank, st(plankD, 1.8) + ' rx="2"') + C(px, py - 41, 5, plankD);
      s += S(`M${f(px)} ${f(py - 34)}H${f(L.x)}V${f(L.y - 14)}`, ropeD, 2.4);
      const lx = L.x, ly = L.y;
      if (rain) s += C(lx, ly, 26, 'url(#lampHalo)');
      s += P(poly([[lx - 9, ly - 10], [lx, ly - 18], [lx + 9, ly - 10]]), ropeD);
      s += P(poly([[lx - 7, ly - 10], [lx + 7, ly - 10], [lx + 6, ly + 9], [lx - 6, ly + 9]]), rain ? LIT2 : q('#EDE2C8'), st(ropeD, 1.8));
      s += rain ? E(lx, ly, 3, 5, '#FFF8E2') : R(lx - 4, ly - 7, 2.4, 12, '#FFFFFF', ' opacity="0.6"');
      s += R(lx - 7, ly + 9, 14, 3, ropeD, ' rx="1"');
    }
    // foam at the stack feet
    s += S(`M${f(s1.x - 50)} ${B - 1}Q${f(s1.x)} ${B + 4} ${f(s1.x + 50)} ${B - 1}M${f(s2.x - 54)} ${B - 1}Q${f(s2.x)} ${B + 4} ${f(s2.x + 54)} ${B - 1}`, '#FFFFFF', 3, ' opacity="0.75"');
    o += s;
    o += leafClump(536, B, 50, greens, 51, 4);
  }

  // ---- 3 the pier post with a rope coil (shore edge)
  {
    const px = 968, wood = q('#9C7A56'), woodD = q('#6A5038'), rope = q('#C9B08A'), ropeD = q('#8E7656');
    o += wrap(xx => {
      let s = R(xx - 11, B - 76, 22, 80, wood, st(woodD, 2.4) + ' rx="4"') + E(xx, B - 76, 11, 4, q('#B8966E'), st(woodD, 1.8));
      s += S(`M${f(xx - 6)} ${f(B - 60)}V${f(B - 10)}`, woodD, 1.4, ' opacity="0.6"');
      for (let k = 0; k < 3; k++) s += E(xx, B - 48 + k * 6, 13, 4, rope, st(ropeD, 1.4));
      s += E(xx + 26, B - 4, 16, 5, rope, st(ropeD, 1.6)) + E(xx + 26, B - 7, 10, 3, 'none', st(ropeD, 1.4));
      return s;
    }, px, 20, 46);
  }

  // ---- 4 palms on the beach + big leaves + beach grass
  for (const p of PALMS.filter(p => !p.top)) o += wrap(xx => palm(xx, B, p.h, p.lean, { ...pcol, seed: p.seed }), p.x, 140, 160);
  for (const [x, s0, seed] of [[760, 60, 61], [930, 56, 62], [1110, 50, 64], [384, 48, 63]]) o += wrap(xx => leafClump(xx, B, s0, greens, seed, 4), x, 60, 60);
  const gcol = q('#A9A86E');
  for (const x of [410, 520, 660, 890, 990, 1180]) o += wrap(xx => grass(xx, B, 22, gcol, x), x, 12, 12);
  return svg(W, 300, o, defs);
}

// =====================================================================================================
// GROUND: foam edge + wet sand + dry beach, tide pools, shells, driftwood, beach grass (0 0 1200 260)
// =====================================================================================================
function shell(x, y, s, kind, col) {
  const { c, d } = col;
  if (kind === 0) {   // scallop
    let o = P(`M${f(x)} ${f(y + 6 * s)}L${f(x - 9 * s)} ${f(y - 2 * s)}Q${f(x)} ${f(y - 12 * s)} ${f(x + 9 * s)} ${f(y - 2 * s)}Z`, c, st(d, 1.4));
    for (const a of [-0.6, -0.2, 0.2, 0.6]) o += S(`M${f(x)} ${f(y + 5 * s)}L${f(x + Math.sin(a) * 9 * s)} ${f(y - Math.cos(a) * 8 * s)}`, d, 1, ' opacity="0.6"');
    return o + R(x - 3 * s, y + 4 * s, 6 * s, 3 * s, c, st(d, 1) + ' rx="1"');
  }
  if (kind === 1) return E(x, y, 8 * s, 5 * s, c, st(d, 1.4)) + S(`M${f(x - 5 * s)} ${f(y)}q${f(3 * s)} ${f(-4 * s)} ${f(6 * s)} ${f(-1 * s)}q${f(-1 * s)} ${f(3 * s)} ${f(-3 * s)} ${f(2 * s)}`, d, 1.2);   // spiral
  // a tiny starfish (pale peach, rounded)
  let d5 = ''; for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = (k % 2 ? 3.2 : 8) * s; d5 += (k ? 'L' : 'M') + f(x + Math.cos(a) * r) + ' ' + f(y + Math.sin(a) * r * 0.7); }
  return P(d5 + 'Z', c, st(d, 1.4));
}
function ground(m) {
  const q = c => g8(c, m), rain = m === 'rain';
  const sand = q('#EFD4A2'), sandD = q('#D9B983'), wet = q(rain ? '#CDAE7C' : '#D8BC8A'), sky = SKY[m];
  let o = '', defs = '';
  defs += lg('sand', [[0, wet], [0.12, q('#E6C994')], [0.3, sand], [1, SAND[m]]], VLG);
  o += R(0, 0, W, 260, 'url(#sand)');
  // rain: the whole beach is a touch darker / damp
  if (rain) o += R(0, 0, W, 260, '#6E7E8E', ' opacity="0.06"');
  // the sea's edge: shallow water sheet + scalloped foam line (period 40 / 60 → seamless)
  o += R(0, 0, W, 7, lt(SEA[m][1], 0.1), ' opacity="0.9"');
  let sc = ''; for (let x = 0; x < W; x += 40) sc += C(x + 20, 6, 11, lt(SEA[m][1], 0.1));
  o += `<g opacity="0.85">${sc}</g>`;
  let fo = 'M0 9'; for (let x = 0; x < W; x += 60) fo += `Q${x + 15} 14 ${x + 30} 10Q${x + 45} 6 ${x + 60} 9`;
  o += S(fo, '#FFFFFF', 3.6, ' opacity="0.9"');
  let fo2 = 'M0 19'; for (let x = 0; x < W; x += 100) fo2 += `Q${x + 25} 22 ${x + 50} 19Q${x + 75} 16 ${x + 100} 19`;
  o += S(fo2, '#FFFFFF', 1.6, ' opacity="0.4"');
  // wet sheen band
  o += R(0, 16, W, 10, sky[1], ` opacity="${rain ? 0.12 : 0.18}"`);
  // wind ripple lines + speckles (fixed rng, wrapped)
  const rr = rng(212);
  for (let k = 0; k < 46; k++) {
    const x = rr() * W, y = 34 + rr() * 220, L = 14 + rr() * 24, s0 = 0.7 + y / 260 * 0.6, dark = rr() < 0.5;
    o += wrap(xx => S(`M${f(xx - L / 2)} ${f(y)}q${f(L / 2)} ${f(-3 * s0)} ${f(L)} 0`, dark ? sandD : '#FFFFFF', 1.4 * s0, ` opacity="${dark ? 0.45 : 0.4}"`), x, L, L);
  }
  let sp = ''; for (let k = 0; k < 150; k++) { const x = rr() * W, y = 28 + rr() * 230, r = 0.8 + rr() * 1.4, c = rr() < 0.7 ? sandD : '#FFFFFF'; sp += wrap(xx => C(xx, y, r, c, ' opacity="0.6"'), x, 2, 2); }
  o += sp;
  // tide pools: a ring of round pebbles, water mirroring the sky + sea, a tuft of seaweed / a starfish
  const peb = q('#B9AC98'), pebD = q('#8E8270'), pebL = q('#D6CCBA');
  const water = mix(sky[1], SEA[m][1], 0.55), waterD = mix(SEA[m][1], SEA[m][0], 0.5);
  POOLS.forEach((p, i) => {
    const r0 = rng(300 + i);
    const stones = []; for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2 + r0() * 0.2; stones.push([Math.cos(a) * (p.rx + 4), Math.sin(a) * (p.ry + 3), 4 + r0() * 4]); }
    o += wrap(xx => {
      let s = E(xx, p.y + 2, p.rx + 9, p.ry + 6, sandD, ' opacity="0.6"');
      s += E(xx, p.y, p.rx, p.ry, waterD) + E(xx + p.rx * 0.04, p.y + p.ry * 0.18, p.rx * 0.93, p.ry * 0.76, water);
      s += E(xx - p.rx * 0.3, p.y - p.ry * 0.2, p.rx * 0.32, p.ry * 0.14, '#FFFFFF', ' opacity="0.55"') + E(xx + p.rx * 0.3, p.y + p.ry * 0.25, p.rx * 0.16, p.ry * 0.1, '#FFFFFF', ' opacity="0.4"');
      for (const [sx, sy, sr] of stones) if (sy < 0) s += E(xx + sx, p.y + sy, sr * 1.3, sr * 0.8, peb, st(pebD, 1.2));
      for (const [sx, sy, sr] of stones) if (sy >= 0) s += E(xx + sx, p.y + sy, sr * 1.3, sr * 0.8, peb, st(pebD, 1.2)) + E(xx + sx - sr * 0.3, p.y + sy - sr * 0.3, sr * 0.5, sr * 0.25, pebL, ' opacity="0.8"');
      if (i % 2 === 0) s += shell(xx + p.rx * 0.35, p.y + 1, 0.9 + p.ry / 30, 2, { c: q('#F2B48C'), d: q('#C98A66') });
      else s += S(`M${f(xx - p.rx * 0.4)} ${f(p.y + 3)}q-3 -8 2 -14M${f(xx - p.rx * 0.36)} ${f(p.y + 3)}q4 -7 1 -15`, q('#7FA27A'), 2.2, ' opacity="0.9"');
      return s;
    }, p.x, p.rx + 14, p.rx + 14);
  });
  // driftwood (grey-brown, smooth) at two spots
  const dw = q('#B7A48C'), dwD = q('#857460'), dwL = q('#D3C4AE');
  for (const [x, y, L, a] of [[318, 52, 120, -6], [930, 136, 96, 8]]) o += wrap(xx => {
    let s = `<g transform="rotate(${a} ${f(xx)} ${f(y)})">`;
    s += E(xx, y + 7, L * 0.52, 5, sandD, ' opacity="0.55"');
    s += P(`M${f(xx - L / 2)} ${f(y - 4)}Q${f(xx)} ${f(y - 10)} ${f(xx + L / 2)} ${f(y - 5)}Q${f(xx + L / 2 + 6)} ${f(y)} ${f(xx + L / 2)} ${f(y + 5)}Q${f(xx)} ${f(y + 8)} ${f(xx - L / 2)} ${f(y + 5)}Q${f(xx - L / 2 - 5)} ${f(y)} ${f(xx - L / 2)} ${f(y - 4)}Z`, dw, st(dwD, 2));
    s += S(`M${f(xx + L * 0.12)} ${f(y - 6)}l12 -16l6 2M${f(xx - L * 0.2)} ${f(y - 6)}l-8 -10`, dwD, 4) + S(`M${f(xx + L * 0.12)} ${f(y - 6)}l12 -16`, dw, 2);
    s += S(`M${f(xx - L * 0.4)} ${f(y - 1)}Q${f(xx)} ${f(y - 4)} ${f(xx + L * 0.4)} ${f(y - 1)}`, dwL, 2, ' opacity="0.8"');
    s += S(`M${f(xx - L * 0.3)} ${f(y + 3)}q${f(L * 0.2)} -2 ${f(L * 0.4)} 0`, dwD, 1.2, ' opacity="0.6"');
    return s + '</g>';
  }, x, L * 0.6, L * 0.6);
  // shells scattered (cream / blush / lilac-grey), bigger towards the viewer
  const rsh = rng(515), shellCols = [{ c: q('#F8EBD8'), d: q('#C9AE8E') }, { c: q('#F4D8C8'), d: q('#C99C88') }, { c: q('#E8E0EA'), d: q('#A99CAE') }];
  for (let k = 0; k < 22; k++) {
    const x = rsh() * W, y = 30 + rsh() * 220, s0 = 0.7 + y / 260 * 0.9, kind = rsh() < 0.55 ? 0 : 1, col = shellCols[k % 3];
    o += wrap(xx => shell(xx, y, s0, kind, col), x, 12, 12);
  }
  // beach grass tufts in a few spots (behind the pools on the dry sand)
  const gcol = q('#A6A46A'), gcolD = q('#7E7E4E');
  for (const [x, y, h] of [[40, 34, 24], [58, 40, 18], [690, 30, 22], [706, 36, 16], [1160, 70, 26], [1178, 76, 18], [420, 200, 30], [440, 208, 22]]) o += wrap(xx => grass(xx, y, h, (x | 0) % 2 ? gcol : gcolD, x), x, 14, 14);
  return svg(W, 260, o, defs);
}

// =====================================================================================================
// single props: sun, clouds (white + rain), glow, rainbow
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
const CLOUD_BLOBS = {
  a: [[86, 92, 46], [140, 70, 56], [204, 82, 46], [250, 100, 32], [52, 108, 26]],
  b: [[70, 98, 34], [118, 80, 44], [176, 66, 50], [232, 88, 38], [272, 106, 22]],
  rain: [[64, 94, 36], [112, 72, 48], [170, 60, 54], [226, 78, 44], [268, 100, 28], [140, 98, 40]],
};
function cloud(v) {
  const blobs = CLOUD_BLOBS[v];
  let d = ''; for (const [x, y, r] of blobs) d += circ(x, y, r);
  const rain = v === 'rain';
  const base = rain ? '#B3C0CC' : '#F9FBFC', under = rain ? '#93A3B3' : '#D6E3EC', belly = rain ? '#A0AFBE' : '#E8EFF4', hi = rain ? '#CBD5DE' : '#FFFFFF';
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
// the legs fade out towards the bottom (mask) so it can rise from behind the sea at any alpha.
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
// particles (32 x 32). Sprites that render tints (p.tint) are white / light grey: confetti_a, confetti_b, petal, puff, spark,
// sparkle, star, mote.
// =====================================================================================================
const particles = {
  // a thin vertical rain streak (render rotates it by p.rot and stretches it by p.sy): faint grey-blue underlay, white core
  rain: () => svg(32, 32, S('M16 2V30', '#5A7890', 4, ' opacity="0.7"') + S('M16 2V30', 'url(#rs)', 2.2),
    lg('rs', [[0, '#FFFFFF', 0.2], [0.4, '#F2F8FC', 0.85], [1, '#FFFFFF', 1]], ' gradientUnits="userSpaceOnUse" x1="16" y1="2" x2="16" y2="30"')),
  // a round sea-water drop (pale teal, catch-light)
  drop: () => svg(32, 32, P('M16 3Q24 14 24 20A8 8 0 0 1 8 20Q8 14 16 3Z', '#C6ECEA', st('#4FA9B8', 2)) + E(13, 19, 2.4, 3.6, '#FFFFFF', ' opacity="0.9"') + P('M19 24A5 5 0 0 0 21.5 19.5', 'none', ' stroke="#8CCFD0" stroke-width="1.6" stroke-linecap="round"')),
  // a flat ripple ring (in perspective)
  ripple: () => svg(32, 32, E(16, 16, 14.5, 5.6, 'none', st('#FFFFFF', 1.8) + ' opacity="0.9"') + E(16, 16.6, 8, 3, 'none', st('#FFFFFF', 1.2) + ' opacity="0.6"') + E(16, 17.4, 14.5, 5.6, 'none', st('#4F8A96', 1) + ' opacity="0.25"')),
  // a sea-water crown splash
  splash: () => svg(32, 32, P('M4 26Q8 24 9 18Q11 22 12.5 16Q14 21 16 12Q18 21 19.5 16Q21 22 23 18Q24 24 28 26Z', '#C6ECEA', st('#4FA9B8', 1.6)) +
    E(16, 26, 12, 3, '#8CCFD0', ' opacity="0.8"') + C(9, 11, 2.2, '#C6ECEA', st('#4FA9B8', 1.2)) + C(16, 6, 2.6, '#C6ECEA', st('#4FA9B8', 1.2)) + C(23, 10, 2, '#C6ECEA', st('#4FA9B8', 1.2)) +
    P('M12 22Q13 19 14 18', 'none', ' stroke="#FFFFFF" stroke-width="1.4" stroke-linecap="round"')),
  sparkle: () => svg(32, 32, C(16, 16, 15, 'url(#kg)') + P('M16 1Q17.7 14.3 31 16Q17.7 17.7 16 31Q14.3 17.7 1 16Q14.3 14.3 16 1Z', '#FFF8E6') + P('M16 7.5Q16.9 15.1 24.5 16Q16.9 16.9 16 24.5Q15.1 16.9 7.5 16Q15.1 15.1 16 7.5Z', '#FFFFFF'),
    rg('kg', [[0, '#FFF6DC', 0.6], [1, '#FFF6DC', 0]])),
  star: () => svg(32, 32, P('M16 2.8L19.8 11.6L29.3 12.5L22.1 18.8L24.2 28.1L16 23.2L7.8 28.1L9.9 18.8L2.7 12.5L12.2 11.6Z', '#FFF1C4', st('#FFF1C4', 3)) + P('M15.4 8L17.6 13L23 13.5L18.9 17.1L20.1 22.5L15.4 19.7L10.7 22.5L11.9 17.1L7.8 13.5L13.2 13Z', '#FFFFFF')),
  // a warm lantern ember (kept for the sprite list; no fireflies in this game)
  firefly: () => svg(32, 32, C(16, 16, 16, 'url(#ff)') + C(16, 16, 5, '#FFF1C8') + C(15, 15, 2.4, '#FFFFFF'),
    rg('ff', [[0, '#FFE2A0', 1], [0.35, '#FFD07A', 0.6], [1, '#FFD07A', 0]])),
  // a white petal (tinted by render; flag-pop confetti petals)
  petal: () => svg(32, 32, `<g transform="rotate(-20 16 16)">${P('M16 29Q5 23 6 13Q7 5 12.5 3.5L16 8L19.5 3.5Q25 5 26 13Q27 23 16 29Z', '#FFFFFF', st('#D9D9D9', 1.8))}${P('M16 26Q22.5 21.5 21.5 14Q20.5 9 18 8L16 10.5Z', '#EDEDED', ' opacity="0.9"')}${S('M16 12V24', '#E2E2E2', 1.3)}</g>`),
  // a palm leaflet (muted tropical green) blown about on breezy days
  leaf_a: () => svg(32, 32, `<g transform="rotate(35 16 16)">${P('M16 1Q23 9 21 19Q19 27 16 31Q13 27 11 19Q9 9 16 1Z', '#94BE84', st('#4F7C52', 1.8))}${P('M16 1Q23 9 21 19Q19 27 16 31Z', '#74A36C', ' opacity="0.7"')}${S('M16 4V30M16 11L12.5 8.5M16 11L19.5 8.5M16 17L12 14M16 17L20 14M16 23L12.5 20.5M16 23L19.5 20.5', '#4F7C52', 1.1)}</g>`),
  // a soft glowing mote (sun dust / after-rain sparkle)
  mote: () => svg(32, 32, C(16, 16, 15, 'url(#mg)') + C(16, 16, 3.4, '#FFFFFF', ' opacity="0.9"'), rg('mg', [[0, '#FFFFFF', 0.8], [0.4, '#FFF6E0', 0.35], [1, '#FFF6E0', 0]])),
  confetti_a: () => svg(32, 32, `<g transform="rotate(18 16 16)">${R(8, 11, 16, 10, '#FFFFFF', ' rx="2.5"')}${R(8, 16.5, 16, 4.5, '#D8D8D8', ' rx="2"')}</g>`),
  confetti_b: () => svg(32, 32, S('M5 21Q9 11 13 19T21 17T27 11', '#DADADA', 4.6) + S('M5 20.3Q9 10.3 13 18.3T21 16.3T27 10.3', '#FFFFFF', 2.6)),
  // a damp sand crumb cluster (the crab's sand hole) — name kept: 'soil'
  soil: () => svg(32, 32, P('M7 18L10 11L17 8L24 11L26 18L21 24L12 25Z', '#DDBE8C', st('#A8875A', 2)) + P('M11 15L13 11L18 10L21 12L17 15Z', '#F0D9AE', ' opacity="0.9"') + C(18, 19, 1.8, '#B8966A') + C(12, 20, 1.4, '#B8966A') + C(26, 7, 2.2, '#DDBE8C', st('#A8875A', 1.2)) + C(5, 26, 1.8, '#DDBE8C', st('#A8875A', 1.2))),
  // a soft round puff (sand dust / mist; render tints it)
  puff: () => svg(32, 32, C(12, 18, 9, 'url(#pf)') + C(19, 14, 10, 'url(#pf)') + C(21, 21, 7.5, 'url(#pf)') + C(17, 15, 3, '#FFFFFF', ' opacity="0.5"'),
    rg('pf', [[0, '#FFFFFF', 0.85], [0.55, '#F1F1F1', 0.5], [1, '#F1F1F1', 0]])),
  // a seagull feather (white, grey tip, quill)
  feather: () => svg(32, 32, `<g transform="rotate(-30 16 16)">${P('M16 2Q22 8 21 17Q20 24 16 27Q12 24 11 17Q10 8 16 2Z', '#FFFFFF', st('#B9C2CA', 1.6))}${P('M16 2Q22 8 21 11L16 9Z', '#9AA6B0', ' opacity="0.8"')}${P('M16 16L20.6 13M16 21L19.8 18.5M16 12L12 9.5M16 19L11.6 16', 'none', ' stroke="#D6DDE2" stroke-width="1.1" stroke-linecap="round"')}${S('M16 6V31', '#B9C2CA', 1.4)}</g>`),
  // a gold coin glint (DESIGN gold #F7B733 / #C4841A / #FFE59A)
  coin: () => svg(32, 32, C(16, 16, 12.5, '#F7B733', st('#C4841A', 2.4)) + C(16, 16, 8, 'none', st('#C4841A', 1.4) + ' opacity="0.7"') +
    P('M16 10.5L17.4 14.6L21.5 16L17.4 17.4L16 21.5L14.6 17.4L10.5 16L14.6 14.6Z', '#FFE59A') + E(11.5, 10.5, 3.2, 1.8, '#FFFFFF', ' opacity="0.75" transform="rotate(-40 11.5 10.5)"')),
  // fine blown sand grains (breezy)
  sand: () => svg(32, 32, C(9, 17, 4.2, '#EBCF9C', st('#B8925E', 1.4)) + C(19, 10, 3.2, '#F2DCB0', st('#B8925E', 1.2)) + C(24, 20, 3.6, '#E2C38E', st('#A8844F', 1.2)) + C(15, 25, 2.6, '#EBCF9C', st('#B8925E', 1.1)) + C(8, 15.5, 1.2, '#FFFFFF', ' opacity="0.7"')),
  // a firework / breath spark: white 4-point star with a soft halo (render tints it)
  spark: () => svg(32, 32, C(16, 16, 14, 'url(#sk)') + P('M16 3L18 14L29 16L18 18L16 29L14 18L3 16L14 14Z', '#FFFFFF') + C(16, 16, 3, '#FFFFFF'),
    rg('sk', [[0, '#FFFFFF', 0.75], [0.5, '#FFFFFF', 0.25], [1, '#FFFFFF', 0]])),
};
// rainy-garden files no longer used by the cove
const OBSOLETE = ['env/moon.svg', 'env/light.svg', ...['morning', 'noon', 'sunset', 'night'].flatMap(s => ['far', 'mid', 'ground'].map(l => `env/${l}_${s}.svg`))];

module.exports = { MOODS, SKY, SKY_LILAC, SEA, SAND, LAWN, GROUND_LINE, MID_BASE, MID_LAMPS, CAVE_X, ARCH_X, SHIP_X, ISLE_X, HORIZON, POOLS, PUDDLES, RAINBOW, LIT, PARTICLES: Object.keys(particles) };
if (require.main === module) {
  const out = (rel, s) => { fs.writeFileSync(path.join(A, rel), s); };
  for (const m of MOODS) { out(`env/far_${m}.svg`, far(m)); out(`env/mid_${m}.svg`, mid(m)); out(`env/ground_${m}.svg`, ground(m)); }
  out('env/sun.svg', sun()); out('env/cloud_a.svg', cloud('a')); out('env/cloud_b.svg', cloud('b'));
  out('env/cloud_rain.svg', cloud('rain')); out('env/glow.svg', glow()); out('env/rainbow.svg', rainbow());
  for (const [k, fn] of Object.entries(particles)) out(`particles/${k}.svg`, fn());
  for (const rel of OBSOLETE) { const p = path.join(A, rel); if (fs.existsSync(p)) { fs.unlinkSync(p); console.log('deleted', rel); } }
  console.log('wrote env + particles to', A);
}
