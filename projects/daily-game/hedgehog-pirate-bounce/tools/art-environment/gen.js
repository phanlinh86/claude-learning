#!/usr/bin/env node
// Pip's Windy Treasure — environment art generator (100 % original SVG, written from code).
// Writes into game/assets/default/ (DESIGN.md section 4, "Environment"):
//   levels/<z>/sky.svg  (960x540, cover-fit, opaque; horizon / sea line at art y ~330)
//   levels/<z>/far.svg  (960x300, horizontally tileable, transparent above; its bottom sits 56 px above the ground line,
//                        i.e. far art y 300 = near art y 94)
//   levels/<z>/near.svg (960x200, tileable; the boardwalk plank top is exactly art y 150 = world y 0; fill to 200)
//   levels/palette.json { "<z>": { skyTop, skyBottom, ink, bar, glow, ground, ground2 } }
//   bricks/<z>.svg, <z>_tough.svg, <z>_crack.svg, gem.svg (treasure chest), magnet.svg (compass block)   (140x50)
//   particles/petal, leaf, spray, sand, snow, twinkle, mist, mote (32x32), glow (64x64), chip_<z> (24x24)
// Biomes (morning -> moonlit night): beach (Palm Beach), jungle (Jungle Cove), cliffs (Windy Cliffs), frost (Frosty Isle).
// Usage: node tools/art-environment/gen.js [assetsDir]
// Style: flat base + one shadow + one highlight; outlines 3-4 px in a darker shade of the fill (never pure black).
// The play area stays calm and low-contrast: no big bright red, white or yellow shapes in the sky (the beach ball is
// red/yellow/white/blue, Pip's sail coral-red/white, the coins gold/silver/copper).
'use strict';
const fs = require('fs');
const path = require('path');
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../game/assets/default'));
const ZONES = ['beach', 'jungle', 'cliffs', 'frost'];
const W = 960;

// ---------- helpers ----------
function RNG(seed) {
  let a = seed >>> 0;
  const next = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { next, range: (lo, hi) => lo + (hi - lo) * next(), int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)), pick: arr => arr[Math.floor(next() * arr.length)], chance: p => next() < p };
}
const f = n => (Math.round(n * 10) / 10).toString();
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const hex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return hex(A.map((v, i) => v + (B[i] - v) * t)); };
const DEEP = '#2a1c30';
const dark = (c, t) => mix(c, DEEP, t);          // darker shade (toward warm plum, never pure black)
const light = (c, t) => mix(c, '#ffffff', t);
// ids are unique per file: every id is prefixed with the current file's slug (set by gen())
let CUR = 'x';
const id = n => `${CUR}-${n}`;
const url = n => `url(#${id(n)})`;
const svg = (w, h, body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
const circle = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${extra}/>`;
const ell = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${extra}/>`;
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}"${extra}/>`;
const rr = (x, y, w, h, r, fill, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(r)}" fill="${fill}"${extra}/>`;
const line = (x1, y1, x2, y2, col, sw, extra = '') => `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${col}" stroke-width="${f(sw)}" stroke-linecap="round"${extra}/>`;
const pth = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const spath = (d, col, sw, extra = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f(sw)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const stroke = (col, sw) => ` stroke="${col}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"`;
const poly = pts => 'M' + pts.map(([x, y]) => f(x) + ' ' + f(y)).join(' L') + ' Z';
const written = [];
const write = (rel, s) => { const p = path.join(OUT, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); written.push(rel); };
const gen = (rel, fn, ...a) => { CUR = rel.replace(/\.svg$/, '').replace(/[^a-z0-9]+/gi, '-'); write(rel, fn(...a)); };
const blur = (n, sd) => `<filter id="${id(n)}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="${Math.min(4, sd)}"/></filter>`;
const radial = (n, stops) => `<radialGradient id="${id(n)}" cx=".5" cy=".5" r=".5">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</radialGradient>`;
const vgrad = (n, stops) => `<linearGradient id="${id(n)}" x1="0" y1="0" x2="0" y2="1">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? '' : ` stop-opacity="${a}"`}/>`).join('')}</linearGradient>`;
// periodic curve over 0..960 (integer periods) -> value and slope match at x = 0 and x = 960
const wave = (base, terms) => x => base + terms.reduce((s, [a, k, ph]) => s + a * Math.sin(2 * Math.PI * k * x / W + ph), 0);
function curvePath(fn, bottom, step = 8) {
  let d = `M${-step} ${f(bottom)} L${-step} ${f(fn(-step))}`;
  for (let x = 0; x <= W + step; x += step) d += ` L${x} ${f(fn(x))}`;
  return d + ` L${W + step} ${f(bottom)} Z`;
}
function topLine(fn, col, sw = 3, step = 8, extra = '') {
  let d = `M${-step} ${f(fn(-step))}`; for (let x = 0; x <= W + step; x += step) d += ` L${x} ${f(fn(x))}`;
  return `<path d="${d}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linejoin="round"${extra}/>`;
}
// a filled hill band with its own outline on top
const band = (fn, bottom, fill, out, sw = 3) => pth(curvePath(fn, bottom), fill) + topLine(fn, out, sw);
// draw at x and again at x +- 960 when the shape crosses a tile edge, so the tile wraps exactly
function wrapDraw(x, halfW, draw) {
  halfW += 16;   // generous margin: outlines, leaves and leans reach past the nominal half-width
  let s = draw(x);
  if (x - halfW < 0) s += draw(x + W);
  if (x + halfW > W) s += draw(x - W);
  return s;
}
function star4(cx, cy, R, r) {
  let d = '';
  for (let i = 0; i < 8; i++) { const a = (-90 + i * 45) * Math.PI / 180, q = i % 2 ? r : R; d += (i ? 'L' : 'M') + f(cx + q * Math.cos(a)) + ' ' + f(cy + q * Math.sin(a)); }
  return d + 'Z';
}
function star5(cx, cy, R, r) {
  let d = '';
  for (let i = 0; i < 10; i++) { const a = (-90 + i * 36) * Math.PI / 180, q = i % 2 ? r : R; d += (i ? 'L' : 'M') + f(cx + q * Math.cos(a)) + ' ' + f(cy + q * Math.sin(a)); }
  return d + 'Z';
}
function starfield(r, n, y0, y1, col, maxOp = 0.7, avoid = null) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const x = r.range(6, 954), y = r.range(y0, y1), big = r.chance(0.08);
    if (avoid && avoid(x, y)) continue;
    // stars fade toward the horizon so the play area stays calm
    const op = f(r.range(0.25, maxOp) * (1 - 0.55 * (y - y0) / Math.max(1, y1 - y0)));
    s += big ? pth(star4(x, y, 4, 1.1), col, ` opacity="${op}"`) : circle(x, y, r.range(0.7, 1.4), col, ` opacity="${op}"`);
  }
  return s;
}
// soft flat-bottomed cloud (sky only, low alpha)
function softCloud(x, y, w, col, op, shade) {
  const h = w * 0.22;
  let s = `<g opacity="${op}">`;
  s += rr(x - w / 2, y - h * 0.5, w, h, h * 0.5, col);
  s += circle(x - w * 0.2, y - h * 0.5, h * 0.75, col) + circle(x + w * 0.05, y - h * 0.8, h * 0.95, col) + circle(x + w * 0.27, y - h * 0.45, h * 0.6, col);
  if (shade) s += rr(x - w / 2 + 4, y + h * 0.1, w - 8, h * 0.4, h * 0.2, shade);
  return s + '</g>';
}
// a leaf shape from S to E, bulging by width w on both sides of the curve through C
function leafShape(sx, sy, cx, cy, ex, ey, w) {
  const dx = ex - sx, dy = ey - sy, L = Math.hypot(dx, dy) || 1, nx = -dy / L * w, ny = dx / L * w;
  return `M${f(sx)} ${f(sy)} Q${f(cx + nx)} ${f(cy + ny)} ${f(ex)} ${f(ey)} Q${f(cx - nx)} ${f(cy - ny)} ${f(sx)} ${f(sy)} Z`;
}
// cartoon palm tree: curved tapered trunk with rings, drooping fronds, coconuts. s = scale (1 = ~125 px tall)
function palm(x, base, s, lean, P) {
  const tx = x + lean * s, ty = base - 92 * s, cx = x + lean * 0.15 * s, cy = base - 46 * s;
  const tw = 7 * s, tt = 4 * s;
  let t = pth(`M${f(x - tw)} ${f(base)} Q${f(cx - tw * 0.8)} ${f(cy)} ${f(tx - tt)} ${f(ty)} L${f(tx + tt)} ${f(ty)} Q${f(cx + tw * 0.8)} ${f(cy)} ${f(x + tw)} ${f(base)} Z`, P.trunk, stroke(P.trunkO, 2.5));
  // trunk rings
  for (let i = 1; i < 8; i++) {
    const u = i / 8, px = (1 - u) * (1 - u) * x + 2 * u * (1 - u) * cx + u * u * tx, py = (1 - u) * (1 - u) * base + 2 * u * (1 - u) * cy + u * u * ty, hw = tw + (tt - tw) * u;
    t += spath(`M${f(px - hw + 1)} ${f(py)} Q${f(px)} ${f(py + 2.5 * s)} ${f(px + hw - 1)} ${f(py)}`, P.trunkO, 1.6, ' opacity=".7"');
  }
  // fronds: [angle deg (0 = right, 90 = down), length]
  const fr = [[-150, 44], [-112, 36], [-68, 36], [-30, 44], [12, 42], [168, 42]];
  const leaf = (a, len, col, out) => {
    const r = a * Math.PI / 180, dx = Math.cos(r), dy = Math.sin(r), L = len * s;
    const ex = tx + dx * L, ey = ty + dy * L + L * 0.38 * Math.abs(dx), mx = tx + dx * L * 0.55, my = ty + dy * L * 0.55 - L * 0.22;
    return pth(leafShape(tx, ty, mx, my, ex, ey, 7.5 * s), col, stroke(out, 2.2)) + spath(`M${f(tx)} ${f(ty)} Q${f(mx)} ${f(my)} ${f(ex)} ${f(ey)}`, out, 1.4, ' opacity=".8"');
  };
  for (const [a, l] of fr.slice(0, 4)) t += leaf(a, l, P.leafS, P.leafO);
  for (const [a, l] of fr.slice(4)) t += leaf(a, l, P.leaf, P.leafO);
  for (const [a, l] of [[-128, 30], [-50, 30]]) t += leaf(a, l, P.leafL, P.leafO);
  for (const [dx, dy] of [[-4, 5], [3, 6], [0, 2]]) t += circle(tx + dx * s, ty + dy * s, 3.6 * s, P.nut, stroke(dark(P.nut, 0.4), 1.4));
  return t;
}
// round outlined canopy tree (3-5 lobes) + trunk; s = scale (1 = ~70 px tall)
function canopyTree(x, base, s, P, vines) {
  let t = rr(x - 5 * s, base - 34 * s, 10 * s, 36 * s, 3 * s, P.trunk, stroke(dark(P.trunk, 0.35), 2.5));
  const lobes = [[0, -52, 22], [-18, -42, 17], [18, -43, 17], [-28, -32, 12], [28, -33, 12]];
  for (const [dx, dy, r] of lobes) t += circle(x + dx * s, base + dy * s, r * s + 3, P.out);
  for (const [dx, dy, r] of lobes) t += circle(x + dx * s, base + dy * s, r * s, P.leaf);
  t += ell(x + 3 * s, base - 30 * s, 32 * s, 8 * s, P.leafS, ' opacity=".9"');
  t += ell(x - 8 * s, base - 62 * s, 9 * s, 5 * s, P.leafL);
  if (vines) for (const [dx, len] of [[-22, 30], [-6, 22], [14, 34], [26, 18]]) {
    const vx = x + dx * s, vy = base - 30 * s, L = len * s;
    t += spath(`M${f(vx)} ${f(vy)} Q${f(vx + 4 * s)} ${f(vy + L * 0.5)} ${f(vx)} ${f(vy + L)}`, P.vine, 2);
    for (let k = 1; k <= 2; k++) t += ell(vx + (k % 2 ? 3 : -3) * s, vy + L * k / 2.4, 2.6 * s, 1.5 * s, P.leafL, ' opacity=".9"');
  }
  return t;
}
// friendly pirate ship (no skull): rounded hull, portholes, two masts, sails set or furled, a teal pennant with a star
function ship(x, wy, s, o) {
  const p = (dx, dy) => f(x + dx * s) + ' ' + f(wy + dy * s);
  let t = '';
  // masts + rigging
  const masts = [[-10, -96], [24, -80]];
  for (const [mx, top] of masts) t += line(x + mx * s, wy - 22 * s, x + mx * s, wy + top * s, o.mast, 3.2 * s);
  t += line(x - 10 * s, wy - 96 * s, x + 58 * s, wy - 28 * s, o.rope, 1.2 * s, ' opacity=".8"') + line(x - 10 * s, wy - 96 * s, x - 50 * s, wy - 32 * s, o.rope, 1.2 * s, ' opacity=".8"');
  if (o.furled) {
    for (const [mx, top] of masts) for (const k of [0.3, 0.68]) {
      const yy = wy + (top + (-22 - top) * k) * s, hw = (k < 0.5 ? 20 : 26) * s;
      t += line(x + mx * s - hw, yy, x + mx * s + hw, yy, o.mast, 2.4 * s) + rr(x + mx * s - hw + 2, yy - 1, hw * 2 - 4, 4.5 * s, 2.2 * s, o.sail, stroke(o.sailO, 1.2));
    }
  } else {
    for (const [mx, top] of masts) {
      const t0 = wy + (top + 8) * s, b0 = wy - 30 * s, hw = 22 * s, mid = (t0 + b0) / 2, bx = x + mx * s;
      const top1 = t0 + (b0 - t0) * 0.0, bot1 = mid + 2 * s;
      for (const [a, b, w2] of [[top1, bot1, hw * 0.8], [bot1 + 3 * s, b0, hw]]) {
        t += pth(`M${f(bx - w2)} ${f(a)} Q${f(bx)} ${f(a - 3 * s)} ${f(bx + w2)} ${f(a)} Q${f(bx + w2 + 5 * s)} ${f((a + b) / 2)} ${f(bx + w2)} ${f(b)} Q${f(bx)} ${f(b + 3 * s)} ${f(bx - w2)} ${f(b)} Q${f(bx - w2 + 5 * s)} ${f((a + b) / 2)} ${f(bx - w2)} ${f(a)} Z`, o.sail, stroke(o.sailO, 1.6));
        t += pth(`M${f(bx + w2 * 0.2)} ${f(a + 1)} L${f(bx + w2)} ${f(a)} Q${f(bx + w2 + 5 * s)} ${f((a + b) / 2)} ${f(bx + w2)} ${f(b)} L${f(bx + w2 * 0.2)} ${f(b)} Z`, o.sailS, ' opacity=".7"');
      }
    }
  }
  // pennant at the main mast top (teal, a tiny yellow star)
  const fx = x - 10 * s, fy = wy - 96 * s;
  t += pth(`M${p(-10, -96)} L${p(10, -92)} L${p(-10, -87)} Z`, o.flag, stroke(dark(o.flag, 0.4), 1.2)) + circle(fx + 5 * s, fy + 4.5 * s, 1.6 * s, '#f4d36a');
  // hull
  const hull = `M${p(-56, -32)} L${p(-34, -32)} L${p(-32, -22)} L${p(46, -22)} L${p(64, -30)} Q${p(56, -6)} ${p(38, 0)} L${p(-38, 0)} Q${p(-52, -8)} ${p(-56, -32)} Z`;
  t += pth(hull, o.hull, stroke(o.hullO, 2.6 * Math.min(1, s + 0.2)));
  t += pth(`M${p(-50, -14)} L${p(52, -14)} Q${p(44, -2)} ${p(38, 0)} L${p(-38, 0)} Q${p(-48, -5)} ${p(-50, -14)} Z`, dark(o.hull, 0.22), ' opacity=".8"');
  t += line(x - 52 * s, wy - 19 * s, x + 54 * s, wy - 19 * s, o.trim, 3 * s);
  for (const wx of [-24, -6, 12, 30]) t += circle(x + wx * s, wy - 10 * s, 3 * s, o.win, stroke(o.hullO, 1.1));
  t += rect(x - 52 * s, wy - 30 * s, 14 * s, 5 * s, o.win, ' opacity=".9"');
  if (o.snow) t += rr(x - 56 * s, wy - 35 * s, 23 * s, 4 * s, 2 * s, o.snow) + rr(x - 30 * s, wy - 25 * s, 74 * s, 4 * s, 2 * s, o.snow);
  return t;
}

// ---------- palette ----------
// skyTop/skyBottom: fallback gradient + HUD; ink: HUD text; bar: HUD pill; glow: accent;
// ground/ground2: the fill under the near layer (top -> bottom), matching the near layer's bottom edge colour.
const PAL = {
  beach:  { skyTop: '#4f97d4', skyBottom: '#b2dcee', ink: '#1d3a56', bar: '#f2faff', glow: '#ffb44a', ground: '#d2aa70', ground2: '#b08650' },
  jungle: { skyTop: '#4e948c', skyBottom: '#ddd49a', ink: '#203a24', bar: '#f4f8e4', glow: '#ffd25a', ground: '#3d5a32', ground2: '#2a3f24' },
  cliffs: { skyTop: '#574a8c', skyBottom: '#f4ad86', ink: '#3a2244', bar: '#fff1ea', glow: '#ff9466', ground: '#6a4c5c', ground2: '#4a3444' },
  frost:  { skyTop: '#0c193c', skyBottom: '#2c4e86', ink: '#14244d', bar: '#eaf2ff', glow: '#8fe4ff', ground: '#97acd0', ground2: '#6a82b0' },
};

// ================= SKIES (960x540; sea from art y 330) =================
const HZ = 330;
function sea(top, bot, glint, r, n) {
  let b = rect(0, HZ, 960, 210, `url(#${id('sea')})`);
  b += line(0, HZ + 0.5, 960, HZ + 0.5, glint, 1.6, ' opacity=".55"');
  for (let i = 0; i < n; i++) { const y = r.range(HZ + 8, 520), w = r.range(14, 46) * (0.6 + (y - HZ) / 300), x = r.range(10, 950); b += rr(x - w / 2, y, w, 2.2, 1.1, glint, ` opacity="${f(r.range(0.2, 0.4))}"`); }
  void top; void bot;
  return b;
}
function skyBeach() {
  const r = RNG(11), P = PAL.beach;
  const defs = vgrad('sg', [[0, P.skyTop], [0.36, '#76b4e2'], [0.61, P.skyBottom]]) + vgrad('sea', [[0, '#6fbcd0'], [0.3, '#4fa2c0'], [1, '#3f86aa']]) +
    radial('halo', [[0, '#fff4d0', 0.6], [0.35, '#ffe9b8', 0.22], [1, '#ffe9b8', 0]]);
  let b = rect(0, 0, 960, 540, url('sg'));
  // soft morning sun high on the left, pale and small (the play area stays calm)
  b += circle(150, 96, 110, url('halo')) + circle(150, 96, 24, '#fdeec4', ' opacity=".75"') + circle(146, 92, 16, '#fff6dc', ' opacity=".5"');
  b += softCloud(450, 110, 210, '#ffffff', 0.34, '#cfe4f2') + softCloud(790, 172, 170, '#ffffff', 0.3, '#cfe4f2') + softCloud(250, 238, 130, '#ffffff', 0.26) + softCloud(900, 66, 110, '#ffffff', 0.24);
  // hazy far islands on the horizon
  b += pth(`M40 ${HZ} Q90 ${HZ - 26} 150 ${HZ - 18} Q200 ${HZ - 34} 250 ${HZ} Z`, '#86b8c8') + pth(`M800 ${HZ} Q850 ${HZ - 20} 900 ${HZ - 12} Q940 ${HZ - 18} 975 ${HZ} Z`, '#8fbfcc');
  b += sea('#6fbcd0', '#3f86aa', '#e2f6fa', r, 22);
  // a tiny friendly pirate ship far out in the bay (beige sails, teal pennant)
  b += ship(560, HZ + 6, 0.42, { hull: '#8a5a3e', hullO: '#5a3a2a', trim: '#4a9a9a', win: '#e8d29a', mast: '#6a4a32', rope: '#6a5a4a', sail: '#efe4cc', sailS: '#d8cbb0', sailO: '#a8987a', flag: '#3aa0a0' });
  b += rr(532, HZ + 7, 60, 2, 1, '#2f7090', ' opacity=".5"');
  return svg(960, 540, b, defs);
}
function skyJungle() {
  const r = RNG(22), P = PAL.jungle;
  const defs = vgrad('sg', [[0, P.skyTop], [0.3, '#76ae96'], [0.5, '#b8c896'], [0.61, P.skyBottom]]) + vgrad('sea', [[0, '#8cbfa4'], [0.3, '#5fa294'], [1, '#3f8078']]) +
    radial('halo', [[0, '#fff0b0', 0.55], [0.4, '#f8dc8a', 0.2], [1, '#f8dc8a', 0]]);
  let b = rect(0, 0, 960, 540, url('sg'));
  // hazy golden afternoon sun on the right
  b += circle(790, 150, 120, url('halo')) + circle(790, 150, 24, '#f6e4a8', ' opacity=".6"');
  for (const [x, y, w, o] of [[260, 160, 360, 0.18], [640, 236, 300, 0.16], [160, 280, 240, 0.16], [820, 300, 220, 0.14]]) b += rr(x - w / 2, y - 5, w, 10, 5, '#fff2c0', ` opacity="${o}"`);
  b += softCloud(460, 90, 200, '#f4f4d8', 0.26) + softCloud(120, 150, 140, '#f4f4d8', 0.2);
  // a far green island (no volcano) on the horizon, hazy
  b += pth(`M90 ${HZ} Q150 ${HZ - 40} 230 ${HZ - 52} Q300 ${HZ - 70} 360 ${HZ - 48} Q420 ${HZ - 30} 470 ${HZ} Z`, '#7fa886');
  b += pth(`M150 ${HZ - 2} Q230 ${HZ - 40} 300 ${HZ - 54} Q340 ${HZ - 40} 400 ${HZ - 24} L420 ${HZ} Z`, '#8db492', ' opacity=".8"');
  b += pth(`M720 ${HZ} Q780 ${HZ - 26} 840 ${HZ - 22} Q890 ${HZ - 30} 930 ${HZ} Z`, '#88ae8c');
  b += sea('#8cbfa4', '#3f8078', '#e8f4d0', r, 20);
  return svg(960, 540, b, defs);
}
function skyCliffs() {
  const r = RNG(33), P = PAL.cliffs;
  const defs = vgrad('sg', [[0, P.skyTop], [0.26, '#8a5a98'], [0.45, '#d4809a'], [0.61, P.skyBottom]]) + vgrad('sea', [[0, '#d898a0'], [0.3, '#a07090'], [1, '#6a4e80']]) +
    radial('halo', [[0, '#ffd0a8', 0.6], [0.4, '#ffb090', 0.22], [1, '#ffb090', 0]]);
  let b = rect(0, 0, 960, 540, url('sg'));
  b += starfield(r, 12, 8, 80, '#fff0f8', 0.4);
  // big soft sun sinking into the sea on the left (peach, not red)
  b += circle(220, 316, 170, url('halo')) + circle(220, 316, 50, '#ffc29a') + circle(214, 308, 40, '#ffd2b0', ' opacity=".6"');
  // long sunset cloud streaks
  for (const [x, y, w, c, o] of [[300, 110, 320, '#f0a0b8', 0.3], [700, 170, 380, '#f6aaa8', 0.28], [520, 250, 260, '#f8b8a4', 0.26], [120, 200, 200, '#e898b0', 0.24], [860, 280, 200, '#f8c0a0', 0.24]])
    b += rr(x - w / 2, y - 6, w, 12, 6, c, ` opacity="${o}"`) + rr(x - w * 0.3, y - 13, w * 0.45, 9, 4.5, c, ` opacity="${o * 0.8}"`) + rr(x - w * 0.4, y + 5, w * 0.7, 4, 2, '#8a5a98', ` opacity="${o * 0.6}"`);
  // a far headland on the right with two sea stacks
  b += pth(`M640 ${HZ} Q700 ${HZ - 20} 760 ${HZ - 44} L820 ${HZ - 52} Q880 ${HZ - 50} 920 ${HZ - 36} L975 ${HZ - 30} L975 ${HZ} Z`, '#9a6a8a');
  b += rr(590, HZ - 22, 14, 24, 4, '#9a6a8a') + rr(612, HZ - 14, 10, 16, 3, '#a27292');
  b += sea('#d898a0', '#6a4e80', '#ffd8c0', r, 18);
  // the sun's glittering path on the sea
  for (let i = 0; i < 9; i++) { const y = HZ + 6 + i * 14, w = 50 - i * 2 + (i % 2) * 14; b += rr(220 - w / 2 + (i % 3 - 1) * 8, y, w, 3, 1.5, '#ffd0a8', ` opacity="${f(0.55 - i * 0.04)}"`); }
  return svg(960, 540, b, defs);
}
function skyFrost() {
  const r = RNG(44), P = PAL.frost;
  const defs = vgrad('sg', [[0, P.skyTop], [0.4, '#172e66'], [0.61, P.skyBottom]]) + vgrad('sea', [[0, '#27467c'], [0.3, '#1c3666'], [1, '#132650']]) +
    radial('halo', [[0, '#cfe0ff', 0.25], [0.4, '#a8c4f0', 0.08], [1, '#a8c4f0', 0]]) + radial('mn', [[0, '#c4d2ec', 1], [1, '#a8b8dc', 1]]) + blur('au', 4);
  let b = rect(0, 0, 960, 540, url('sg'));
  const mx = 812, my = 92, mr = 32;
  b += starfield(r, 140, 6, 320, '#e2ebff', 0.8, (x, y) => Math.hypot(x - mx, y - my) < mr + 26);
  // soft aurora ribbons (teal-green and lilac, low alpha, blurred)
  const ribbon = (y0, amp, th, col, op, k, ph) => {
    const top = wave(y0, [[amp, k, ph], [amp * 0.4, k * 2 + 1, ph * 2]]), thick = x => th * (0.6 + 0.4 * Math.sin(2 * Math.PI * 2 * x / W + ph));
    let d = `M0 ${f(top(0))}`; for (let x = 16; x <= 960; x += 16) d += ` L${x} ${f(top(x))}`;
    for (let x = 960; x >= 0; x -= 16) d += ` L${x} ${f(top(x) + thick(x))}`;
    return pth(d + 'Z', col, ` opacity="${op}" filter="url(#${id('au')})"`);
  };
  b += ribbon(70, 26, 46, '#58d8b0', 0.2, 1, 0.6) + ribbon(96, 20, 26, '#7af0c8', 0.16, 1, 1.0) + ribbon(150, 22, 30, '#8aa0ff', 0.13, 2, 2.4);
  // moon: silver-blue, gentle craters, soft halo
  b += circle(mx, my, 140, url('halo'));
  b += circle(mx, my, mr + 3, '#7a8cb8') + circle(mx, my, mr, url('mn'));
  for (const [dx, dy, cr] of [[-11, -9, 6], [9, 11, 5], [-4, 16, 3], [14, -12, 3]]) b += circle(mx + dx, my + dy, cr, '#b0c0e0', ' opacity=".8"');
  b += ell(mx - 13, my - 18, 8, 4, '#e2eaf8', ` opacity=".5" transform="rotate(-30 ${mx - 13} ${my - 18})"`);
  b += rr(mx - 130, my + 28, 200, 9, 4.5, '#2a4478', ' opacity=".5"');
  // a dark snowy island on the horizon
  b += pth(`M60 ${HZ} Q120 ${HZ - 28} 190 ${HZ - 34} Q250 ${HZ - 30} 300 ${HZ} Z`, '#2c4a7a') + pth(`M130 ${HZ - 26} Q190 ${HZ - 38} 250 ${HZ - 26} Q190 ${HZ - 30} 130 ${HZ - 26} Z`, '#6f8cbc', ' opacity=".7"');
  b += sea('#27467c', '#132650', '#8fa8d8', r, 16);
  // the moon's path on the water
  for (let i = 0; i < 8; i++) { const y = HZ + 6 + i * 16, w = 30 + (i % 2) * 16; b += rr(mx - w / 2 + (i % 3 - 1) * 6, y, w, 2.5, 1.2, '#b8c8ec', ` opacity="${f(0.5 - i * 0.04)}"`); }
  return svg(960, 540, b, defs);
}

// ================= FAR (960x300, tileable; bottom = 56 px above the ground line) =================
function grassTufts(r, n, yFn, col, out, y0 = 0, y1 = 0, hmin = 6, hmax = 11) {
  let t = '';
  for (let i = 0; i < n; i++) {
    const x = r.range(0, 960), y = yFn(x) + r.range(y0, y1), h = r.range(hmin, hmax);
    t += wrapDraw(x, 9, xx => `<path d="M${f(xx - 6)} ${f(y)} L${f(xx - 3)} ${f(y - h * 0.8)} L${f(xx)} ${f(y - 2)} L${f(xx + 2)} ${f(y - h)} L${f(xx + 4)} ${f(y - 2)} L${f(xx + 7)} ${f(y - h * 0.7)} L${f(xx + 8)} ${f(y)} Z" fill="${col}"${stroke(out, 1.5)}/>`);
  }
  return t;
}
function hut(x, by, s) {
  const out = '#6a4a2a', wall = '#c99a62', wallS = '#a87c48', roof = '#c2a058', roofO = '#7a6230';
  let t = '';
  for (const dx of [-24, -8, 8, 24]) t += line(x + dx * s, by, x + dx * s, by - 18 * s, '#8a6440', 4 * s);
  t += rect(x - 30 * s, by - 20 * s, 60 * s, 4 * s, '#a07444', stroke(out, 2));
  t += rect(x - 24 * s, by - 50 * s, 48 * s, 30 * s, wall, stroke(out, 2.5)) + rect(x + 10 * s, by - 48 * s, 12 * s, 27 * s, wallS, ' opacity=".8"');
  for (let k = 1; k < 6; k++) t += line(x - 24 * s + k * 8 * s, by - 49 * s, x - 24 * s + k * 8 * s, by - 21 * s, '#a07a48', 1, ' opacity=".7"');
  t += rr(x - 6 * s, by - 40 * s, 12 * s, 19 * s, 5 * s, '#5a3e2a', stroke(out, 1.5));
  t += rect(x - 20 * s, by - 44 * s, 9 * s, 8 * s, '#3f8a8a', stroke(out, 1.5));
  t += pth(`M${f(x - 36 * s)} ${f(by - 46 * s)} L${f(x)} ${f(by - 72 * s)} L${f(x + 36 * s)} ${f(by - 46 * s)} Q${f(x)} ${f(by - 40 * s)} ${f(x - 36 * s)} ${f(by - 46 * s)} Z`, roof, stroke(roofO, 2.5));
  for (let k = -3; k <= 3; k++) t += line(x + k * 9 * s, by - 45 * s, x + k * 9 * s + 1, by - 40 * s, roofO, 1.6);
  t += pth(`M${f(x + 6 * s)} ${f(by - 68 * s)} L${f(x + 32 * s)} ${f(by - 48 * s)} L${f(x + 18 * s)} ${f(by - 46 * s)} Z`, '#a88844', ' opacity=".6"');
  return t;
}
function farBeach() {
  const r = RNG(111);
  const back = wave(210, [[7, 2, 0.3], [4, 5, 1.7]]);
  const front = wave(246, [[6, 3, 2.1], [3, 7, 0.5]]);
  const haze = '#b2dcee';
  const PB = { trunk: mix('#b08458', haze, 0.35), trunkO: mix('#7a5636', haze, 0.35), leaf: mix('#4fa266', haze, 0.35), leafS: mix('#3b8452', haze, 0.35), leafL: mix('#72bc7c', haze, 0.35), leafO: mix('#2f6a44', haze, 0.35), nut: mix('#7a5236', haze, 0.35) };
  const PF = { trunk: '#b08458', trunkO: '#74522f', leaf: '#4fa266', leafS: '#3b8452', leafL: '#74bc7c', leafO: '#2c6440', nut: '#7a5236' };
  let b = band(back, 300, '#ead8aa', '#cfb682');
  b += grassTufts(r, 16, back, '#a8b878', '#8a9a5e', 2, 8);
  for (const [x, s, l] of [[70, 0.7, -10], [180, 0.62, 12], [330, 0.72, 8], [500, 0.66, -12], [760, 0.7, 10], [880, 0.6, -8]]) b += wrapDraw(x, 60, xx => palm(xx, back(xx) + 4, s, l, PB));
  b += hut(610, back(610) + 4, 0.9);
  b += band(front, 300, '#e2c48e', '#c4a46c');
  b += grassTufts(r, 18, front, '#8eaa62', '#6a8a48', 1, 4, 7, 12);
  for (const [x, s, l] of [[130, 0.95, 16], [430, 1.0, -14], [840, 0.92, 12]]) b += wrapDraw(x, 70, xx => palm(xx, front(xx) + 6, s, l, PF));
  for (let i = 0; i < 10; i++) { const x = r.range(0, 960), y = front(x) + r.range(14, 48); b += wrapDraw(x, 4, xx => ell(xx, y, 3, 2, '#f4e6cc', stroke('#c8a87a', 1))); }
  return svg(960, 300, b);
}
function farJungle() {
  const r = RNG(222);
  const back = wave(152, [[12, 2, 1.2], [7, 4, 0.3], [4, 7, 2.6]]);
  const front = wave(224, [[9, 2, 0.1], [6, 3, 1.9], [3, 8, 0.7]]);
  const TB = { trunk: '#6a6048', leaf: '#5e9a6a', leafS: '#4f8a5e', leafL: '#7ab084', out: '#467a54', vine: '#4f8a5a' };
  const TF = { trunk: '#5e4632', leaf: '#3f8a4a', leafS: '#33783e', leafL: '#5ea65e', out: '#2a5a34', vine: '#2f6a3a' };
  let b = band(back, 300, '#6a9e72', '#55885e');
  for (const x of [40, 125, 205, 300, 430, 760, 850, 930]) { const sc = 0.6 + r.range(0, 0.3), dy = r.range(8, 22); b += wrapDraw(x, 40, xx => canopyTree(xx, back(xx) + dy, sc, TB, false)); }
  // rocky cliff with a little waterfall
  const wx = 610, lip = 132;
  b += pth(`M530 300 L536 ${lip + 30} Q548 ${lip - 4} 590 ${lip - 6} L640 ${lip - 8} Q676 ${lip - 2} 690 ${lip + 26} L700 300 Z`, '#7a8a72', stroke('#56664e', 3));
  b += pth(`M640 ${lip - 8} Q676 ${lip - 2} 690 ${lip + 26} L700 300 L660 300 Q664 ${lip + 30} 640 ${lip - 8} Z`, '#66765e', ' opacity=".8"');
  for (const [x1, y1, x2, y2] of [[548, 170, 560, 200], [672, 160, 680, 200], [556, 220, 566, 250]]) b += line(x1, y1, x2, y2, '#5e6e56', 2);
  b += pth(`M536 ${lip + 30} Q548 ${lip - 4} 590 ${lip - 6} L640 ${lip - 8} Q676 ${lip - 2} 690 ${lip + 26} Q676 ${lip + 4} 640 ${lip + 2} L590 ${lip + 4} Q552 ${lip + 6} 536 ${lip + 30} Z`, '#4f8a4a');
  b += rr(wx - 17, lip - 2, 34, 300 - lip, 8, '#9ed4d2', stroke('#6aa8b0', 2.5));
  for (const dx of [-9, 0, 8]) b += rr(wx + dx - 2, lip + 6 + (dx + 9) * 2, 4, 120, 2, '#d0ecea', ' opacity=".7"');
  for (const [dx, dy, rx] of [[-22, 0, 16], [0, -6, 20], [22, 0, 16]]) b += ell(wx + dx, front(wx) + dy - 2, rx, 9, '#cfe8e4', ' opacity=".75"');
  // vines hanging along a back branch line
  b += band(front, 300, '#3f7a46', '#2f6438');
  // front: big vine-hung canopy trees mixed with leaning jungle palms (and a hanging vine curtain between them)
  const PJ = { trunk: '#8a6a48', trunkO: '#5a4430', leaf: '#3f9a4a', leafS: '#2f7e3c', leafL: '#64b462', leafO: '#245a30', nut: '#6a4a2e' };
  for (const [x, l] of [[180, 14], [410, -16], [720, 12], [935, -12]]) { const sc = 0.95 + r.range(0, 0.15); b += wrapDraw(x, 70, xx => palm(xx, front(xx) + 10, sc, l, PJ)); }
  for (const x of [60, 290, 520, 850]) { const sc = 1.0 + r.range(-0.08, 0.12); b += wrapDraw(x, 45, xx => canopyTree(xx, front(xx) + 16, sc, TF, true)); }
  // a couple of big leaves and ferns on the front band
  for (let i = 0; i < 14; i++) { const x = r.range(0, 960), y = front(x) + r.range(10, 50); b += wrapDraw(x, 14, xx => pth(leafShape(xx, y, xx + 6, y - 10, xx + 14, y - 14, 4), '#4f9a52', stroke('#2a5a34', 1.4)) + pth(leafShape(xx, y, xx - 6, y - 9, xx - 13, y - 11, 4), '#46904a', stroke('#2a5a34', 1.4))); }
  return svg(960, 300, b);
}
function lighthouse(x, by, s) {
  const out = '#6a3e50', wall = '#f0d6c4', stripe = '#c8818c', cap = '#3f7a84';
  let t = '';
  const H = 96 * s, bw = 17 * s, tw = 11 * s, top = by - H;
  const at = k => [bw + (tw - bw) * k];
  t += pth(`M${f(x - bw)} ${f(by)} L${f(x - tw)} ${f(top)} L${f(x + tw)} ${f(top)} L${f(x + bw)} ${f(by)} Z`, wall, stroke(out, 3));
  for (const [k0, k1] of [[0.2, 0.38], [0.58, 0.76]]) {
    const w0 = at(k0)[0], w1 = at(k1)[0], y0 = by - H * k0, y1 = by - H * k1;
    t += pth(`M${f(x - w0 + 1)} ${f(y0)} L${f(x - w1 + 1)} ${f(y1)} L${f(x + w1 - 1)} ${f(y1)} L${f(x + w0 - 1)} ${f(y0)} Z`, stripe);
  }
  t += pth(`M${f(x + 3 * s)} ${f(by)} L${f(x + 2 * s)} ${f(top)} L${f(x + tw)} ${f(top)} L${f(x + bw)} ${f(by)} Z`, '#a8707e', ' opacity=".3"');
  t += rr(x - 5 * s, by - 18 * s, 10 * s, 18 * s, 5 * s, '#6a4a5a', stroke(out, 1.6));
  t += circle(x, by - 50 * s, 3.6 * s, '#ffd89a', stroke(out, 1.4));
  // gallery, lantern room with a soft warm glow, dome
  t += rect(x - tw - 5 * s, top - 4 * s, (tw + 5 * s) * 2, 5 * s, cap, stroke(out, 2));
  t += circle(x, top - 14 * s, 26 * s, `url(#${id('lg')})`);
  t += rect(x - 8 * s, top - 20 * s, 16 * s, 16 * s, '#ffe0a0', stroke(out, 2)) + line(x, top - 20 * s, x, top - 4 * s, out, 1.4);
  t += pth(`M${f(x - 11 * s)} ${f(top - 20 * s)} Q${f(x)} ${f(top - 36 * s)} ${f(x + 11 * s)} ${f(top - 20 * s)} Z`, cap, stroke(out, 2)) + circle(x, top - 33 * s, 2.4 * s, cap, stroke(out, 1.2));
  return t;
}
function cottage(x, by, s) {
  const out = '#5a3a48';
  return rect(x - 18 * s, by - 22 * s, 36 * s, 22 * s, '#e0c0b0', stroke(out, 2.5)) + rect(x + 6 * s, by - 20 * s, 10 * s, 19 * s, '#c8a49a', ' opacity=".8"') +
    pth(`M${f(x - 24 * s)} ${f(by - 20 * s)} L${f(x)} ${f(by - 38 * s)} L${f(x + 24 * s)} ${f(by - 20 * s)} Z`, '#3f7a84', stroke(out, 2.5)) +
    rect(x - 12 * s, by - 16 * s, 8 * s, 7 * s, '#ffd89a', stroke(out, 1.4)) + rect(x + 2 * s, by - 13 * s, 8 * s, 13 * s, '#7a4e5a', stroke(out, 1.4));
}
function farCliffs() {
  const r = RNG(333);
  const back = wave(176, [[9, 2, 2.0], [5, 3, 0.4], [3, 6, 1.3]]);
  const front = wave(214, [[8, 2, 1.0], [4, 5, 2.4]]);
  const defs = radial('lg', [[0, '#ffe2a8', 0.75], [0.4, '#ffc890', 0.3], [1, '#ffc890', 0]]);
  // back headland: grass cap + rock face
  let b = pth(curvePath(back, 300), '#9aa266') + topLine(back, '#7a8450', 3);
  const backRock = x => back(x) + 12 + 3 * Math.sin(2 * Math.PI * 12 * x / W);
  b += pth(curvePath(backRock, 300), '#b08494') + topLine(backRock, '#8e6676', 2.5);
  b += lighthouse(250, back(250) + 6, 1);
  b += cottage(300, back(300) + 6, 0.9);
  for (let i = 0; i < 6; i++) { const x = r.range(0, 960); b += wrapDraw(x, 8, xx => line(xx, backRock(xx) + 14, xx + 3, backRock(xx) + 50, '#9a7282', 2)); }
  // front cliffs with a gap (the sea shows through) and a rope bridge across it
  const g0 = 580, g1 = 712, drop = 300;
  const cliffPath = (fn, off) => {
    let d = `M-8 ${drop} L-8 ${f(fn(-8) + off)}`;
    for (let x = 0; x <= g0; x += 8) d += ` L${x} ${f(fn(x) + off)}`;
    d += ` L${g0 + 10} ${f(fn(g0) + off + 40)} L${g0 + 4} ${drop} Z M${g1 - 4} ${drop} L${g1 - 10} ${f(fn(g1) + off + 40)}`;
    for (let x = g1; x <= W + 8; x += 8) d += ` L${x} ${f(fn(x) + off)}`;
    return d + ` L${W + 8} ${drop} Z`;
  };
  b += pth(cliffPath(front, 0), '#7a8a48', stroke('#5a6a36', 3));
  const fr = x => front(x) + 11 + 3 * Math.sin(2 * Math.PI * 16 * x / W);
  b += pth(cliffPath(fr, 0), '#8a6070', stroke('#6a4658', 2.5));
  for (const x of [40, 140, 260, 380, 500, 760, 860, 930]) b += wrapDraw(x, 6, xx => line(xx, fr(xx) + 16, xx - 4, fr(xx) + 70, '#74505e', 2.5) + line(xx + 18, fr(xx) + 30, xx + 16, fr(xx) + 64, '#74505e', 2));
  // rope bridge (sagging), planks + hand ropes + hangers
  const ax = g0 - 6, ay = front(g0) - 2, bx = g1 + 6, byy = front(g1) - 2, sag = 22;
  const deck = u => [ax + (bx - ax) * u, ay + (byy - ay) * u + sag * 4 * u * (1 - u)];
  const hand = u => { const [x, y] = deck(u); return [x, y - 16 + 6 * 4 * u * (1 - u) * 0.5]; };
  let dd = '', hd = '';
  for (let i = 0; i <= 24; i++) { const u = i / 24, [x, y] = deck(u), [hx, hy] = hand(u); dd += (i ? ' L' : 'M') + f(x) + ' ' + f(y); hd += (i ? ' L' : 'M') + f(hx) + ' ' + f(hy); }
  for (let i = 1; i < 22; i++) { const [x, y] = deck(i / 22); b += rr(x - 2.6, y - 1, 5.2, 7, 1.2, '#b48660', stroke('#6a4a3a', 1.2)); }
  for (let i = 1; i < 8; i++) { const [x, y] = deck(i / 8), [hx, hy] = hand(i / 8); b += line(x, y, hx, hy, '#8a6a4a', 1.4); }
  b += spath(dd, '#7a5a40', 2.2) + spath(hd, '#8a6a4a', 2);
  for (const px of [ax, bx]) { const py = px === ax ? ay : byy; b += rect(px - 3, py - 22, 6, 24, '#7a5236', stroke('#4e3424', 1.5)); }
  b += grassTufts(r, 18, front, '#8a9a54', '#5a6a36', 0, 3);
  // little wildflowers on the grass caps (muted)
  for (let i = 0; i < 14; i++) { const x = r.range(0, 960); if (x > g0 - 10 && x < g1 + 10) continue; b += wrapDraw(x, 4, xx => circle(xx, front(xx) + 4, 2.2, '#f0c0d0', stroke('#a87088', 0.8))); }
  return svg(960, 300, b, defs);
}
function pine(x, by, s, P) {
  let t = rect(x - 3 * s, by - 10 * s, 6 * s, 12 * s, P.trunk, stroke(dark(P.trunk, 0.4), 1.5));
  const tiers = [[0, 30, 22], [-14, 24, 18], [-27, 18, 14]];
  for (const [dy, w, h] of tiers) {
    const yb = by - 8 * s + dy * s, yt = yb - h * s * 1.4;
    t += pth(`M${f(x - w * s)} ${f(yb)} L${f(x)} ${f(yt)} L${f(x + w * s)} ${f(yb)} Q${f(x)} ${f(yb + 4 * s)} ${f(x - w * s)} ${f(yb)} Z`, P.leaf, stroke(P.out, 2));
    t += pth(`M${f(x)} ${f(yt)} L${f(x + w * s)} ${f(yb)} Q${f(x + w * 0.5 * s)} ${f(yb + 2 * s)} ${f(x + 2 * s)} ${f(yb + 2 * s)} Z`, P.leafS, ' opacity=".8"');
    // snow cap: a scalloped band under the tier tip
    const cw = w * 0.55 * s, cy = yt + h * s * 0.7;
    t += pth(`M${f(x - cw)} ${f(cy)} L${f(x)} ${f(yt + 1)} L${f(x + cw)} ${f(cy)} Q${f(x + cw * 0.5)} ${f(cy + 3 * s)} ${f(x)} ${f(cy)} Q${f(x - cw * 0.5)} ${f(cy + 3 * s)} ${f(x - cw)} ${f(cy)} Z`, P.snow);
  }
  return t;
}
function farFrost() {
  const r = RNG(444);
  const back = wave(176, [[12, 2, 0.8], [6, 3, 2.4], [3, 7, 0.2]]);
  const water = 242;
  const defs = vgrad('wt', [[0, '#2a4a80'], [1, '#1c3462']]) + radial('wg', [[0, '#ffd27a', 0.5], [1, '#ffd27a', 0]]);
  let b = band(back, 300, '#6c84b2', '#8ea4cc', 3);
  b += pth(curvePath(x => back(x) + 18 + 4 * Math.sin(2 * Math.PI * 5 * x / W), 300), '#5a70a0', ' opacity=".6"');
  const PB = { trunk: '#3a3450', leaf: '#28466a', leafS: '#1f3a5a', out: '#18304e', snow: '#a8bcdc' };
  const PF = { trunk: '#3a3450', leaf: '#1f3e5e', leafS: '#183250', out: '#12284a', snow: '#c4d2ea' };
  for (const x of [40, 90, 150, 300, 350, 460, 760, 820, 900]) { const sc = 0.75 + r.range(-0.05, 0.15); b += wrapDraw(x, 34, xx => pine(xx, back(xx) + 12, sc, PB)); }
  // icy hill crossing the tile edge (drawn at x and x - 960 so it wraps), fill + open top outline + a sheen
  const hillTop = `M780 ${water} Q820 ${water - 52} 880 ${water - 56} Q930 ${water - 50} 960 ${water - 38} Q990 ${water - 26} 1030 ${water}`;
  for (const dx of [0, -960]) b += `<g transform="translate(${dx} 0)">` + pth(hillTop + ' Z', '#8ea4cc') + spath(hillTop, '#6a82b0', 2.5) + spath(`M820 ${water - 30} Q860 ${water - 50} 900 ${water - 48}`, '#c4d4ec', 3, ' opacity=".7"') + '</g>';
  // water band with ice floes and moon shimmer
  b += rect(-10, water, 980, 70, url('wt')) + line(-10, water, 970, water, '#4a6aa0', 2.5);
  for (let i = 0; i < 12; i++) { const x = r.range(30, 930), y = water + r.range(10, 54), w = r.range(16, 36); b += wrapDraw(x, w, xx => rr(xx - w / 2, y, w, 2.2, 1.1, '#7a96c8', ' opacity=".5"')); }
  for (const [x, w] of [[200, 34], [420, 22], [880, 28]]) b += ell(x, water + 14, w, 4, '#b8c8e4', stroke('#7a92bc', 1.5));
  // little ice pier on posts + the moored ship with lantern windows
  const sx = 560;
  b += circle(sx - 10, water - 20, 60, url('wg'));
  b += ship(sx, water + 8, 0.85, { hull: '#5a4250', hullO: '#2e2034', trim: '#3f8a8a', win: '#ffd27a', mast: '#4a3a40', rope: '#6a6a80', sail: '#bcb8c8', sailS: '#a09cb0', sailO: '#7a7690', flag: '#3aa0a0', furled: true, snow: '#c8d6ee' });
  b += rect(sx - 52, water + 10, 104, 3, '#2a4a7a', ' opacity=".6"');
  for (const wxx of [-24, -6, 12, 30]) b += rr(sx + wxx * 0.85 - 2, water + 14, 4, 10, 2, '#ffd27a', ' opacity=".35"');
  const px = 650;
  b += rect(px, water - 10, 110, 8, '#6a6488', stroke('#3a3658', 2)) + rr(px, water - 13, 110, 4, 2, '#c8d6ee');
  for (const q of [px + 8, px + 56, px + 102]) b += rect(q - 3, water - 2, 6, 22, '#4a4668', stroke('#2a2848', 1.5));
  b += spath(`M${sx + 50} ${water - 14} Q${sx + 72} ${water - 2} ${px + 8} ${water - 12}`, '#8a8aa0', 1.6);
  b += line(px + 94, water - 10, px + 94, water - 34, '#4a4668', 3) + circle(px + 94, water - 37, 4, '#ffd27a', stroke('#6a5a40', 1.2)) + circle(px + 94, water - 37, 14, url('wg'));
  return svg(960, 300, b, defs);
}

// ================= NEAR (960x200, tileable; world y = 0 = plank top at art y 150) =================
// The back band starts at y ~86..92 (the far layer ends at near art y 94). Above y ~100 stays sparse except the
// outer 120 px (the tile edges = the screen edges in the renderer).
// boardwalk: plank top surface 150..157 (seams every 48 px, none on the tile edge), fascia board 157..168, posts below.
function boardwalk(r, P) {
  let t = '';
  for (let k = 0; k < 8; k++) { const x = 60 + k * 120; t += rect(x - 7, 164, 14, 40, P.post, stroke(P.postO, 2.5)) + rect(x + 1, 168, 4, 32, P.postO, ' opacity=".35"'); }
  const cols = []; for (let i = 0; i < 20; i++) cols.push(mix(P.top, P.top2, r.next() * 0.8));
  for (let i = 0; i <= 20; i++) { const x = i * 48 - 24, c = cols[i % 20]; t += rect(x, 150, 48, 8, c) + rect(x + 1, 150, 46, 2.2, light(c, 0.3), ' opacity=".8"'); }
  for (let i = 0; i < 20; i++) t += line(i * 48 + 24, 150.8, i * 48 + 24, 157, P.gap, 1.8);
  t += rect(-2, 157, 964, 12, P.face) + line(-2, 157.5, 962, 157.5, P.gap, 1.6) + rect(-2, 164, 964, 5, dark(P.face, 0.18), ' opacity=".7"') + line(-2, 169, 962, 169, P.postO, 2.2);
  for (let i = 0; i < 4; i++) { const x = i * 240 + 120; t += line(x, 158, x, 168, P.gap, 1.6); }
  for (let i = 0; i < 8; i++) { const x = i * 120 + 60; t += circle(x - 8, 163, 1.6, P.postO) + circle(x + 8, 163, 1.6, P.postO); }
  return t;
}
function shell(x, y, s, col) { return pth(`M${f(x - 6 * s)} ${f(y)} Q${f(x - 7 * s)} ${f(y - 8 * s)} ${f(x)} ${f(y - 9 * s)} Q${f(x + 7 * s)} ${f(y - 8 * s)} ${f(x + 6 * s)} ${f(y)} Z`, col, stroke(dark(col, 0.35), 1.2)) + line(x, y, x, y - 8 * s, dark(col, 0.25), 0.9) + line(x - 3 * s, y, x - 4 * s, y - 6 * s, dark(col, 0.25), 0.9) + line(x + 3 * s, y, x + 4 * s, y - 6 * s, dark(col, 0.25), 0.9); }
function starfish(x, y, s, col) { return pth(star5(x, y, 7 * s, 3.2 * s), col, stroke(dark(col, 0.35), 1.3)) + circle(x, y, 1.4 * s, light(col, 0.4)); }
function crab(x, by, s) {
  const c = '#ec7a4c', o = '#9a4226';
  let t = '';
  for (const d of [-1, 1]) {
    for (const k of [0, 1, 2]) t += spath(`M${f(x + d * 8 * s)} ${f(by - 4 * s)} l${f(d * (6 + k * 2) * s)} ${f((2 + k) * s)}`, o, 2 * s);
    t += spath(`M${f(x + d * 10 * s)} ${f(by - 8 * s)} q${f(d * 6 * s)} ${f(-6 * s)} ${f(d * 8 * s)} ${f(-12 * s)}`, o, 2.4 * s);
    t += pth(`M${f(x + d * 18 * s)} ${f(by - 20 * s)} a${f(5 * s)} ${f(5 * s)} 0 1 ${d > 0 ? 1 : 0} ${f(d * 1 * s)} ${f(8 * s)} l${f(-d * 3 * s)} ${f(-3 * s)} Z`, c, stroke(o, 1.4));
  }
  t += ell(x, by - 7 * s, 11 * s, 7 * s, c, stroke(o, 1.8)) + ell(x - 3 * s, by - 10 * s, 4 * s, 2 * s, light(c, 0.35), ' opacity=".8"');
  for (const d of [-1, 1]) t += line(x + d * 3 * s, by - 12 * s, x + d * 4 * s, by - 17 * s, o, 1.4 * s) + circle(x + d * 4 * s, by - 18 * s, 2.4 * s, '#ffffff', stroke(o, 1)) + circle(x + d * 4.4 * s, by - 18 * s, 1.1 * s, '#3b2a20');
  t += spath(`M${f(x - 3 * s)} ${f(by - 6 * s)} Q${f(x)} ${f(by - 4 * s)} ${f(x + 3 * s)} ${f(by - 6 * s)}`, o, 1.2);
  return t;
}
function duneGrass(x, by, s, col, out) {
  let t = '';
  for (let i = -3; i <= 3; i++) { const h = (34 - Math.abs(i) * 5) * s, lean = i * 5 * s; t += pth(leafShape(x + i * 3 * s, by, x + i * 3 * s + lean * 0.3, by - h * 0.6, x + i * 3 * s + lean, by - h, 2.2 * s), i % 2 ? col : dark(col, 0.12), stroke(out, 1.3)); }
  return t;
}
function nearBeach() {
  const r = RNG(1111), P = PAL.beach;
  const backB = wave(89, [[3, 2, 0.3], [1.5, 5, 1.9]]);
  const defs = vgrad('sd', [[0, '#e6c88e'], [1, P.ground]]) + vgrad('bk', [[0, '#e8cf9a'], [1, '#dcbc84']]);
  let b = pth(curvePath(backB, 200), url('bk')) + topLine(backB, '#c8a872', 3);
  b += grassTufts(r, 14, backB, '#9ab06a', '#748a4a', 4, 22, 5, 9);
  for (let i = 0; i < 14; i++) { const x = r.range(0, 960), y = backB(x) + r.range(18, 50); b += wrapDraw(x, 4, xx => circle(xx, y, 1.4, '#c8a46e', ' opacity=".7"')); }
  // edge decorations (outer 120 px): dune grass, a starfish, a cute crab
  b += wrapDraw(0, 60, xx => duneGrass(xx - 30, 150, 1.25, '#8eaa5e', '#5e7a3e') + duneGrass(xx + 34, 150, 0.9, '#9ab868', '#5e7a3e') + crab(xx + 70, 140, 0.9) + starfish(xx - 72, 136, 1, '#f0a070'));
  for (const [x, c] of [[260, '#f4d8c8'], [520, '#f0c8b8'], [760, '#f6e0cc']]) b += shell(x, 120 + r.range(0, 10), 1, c);
  // under the deck: sand
  b += rect(-2, 166, 964, 34, url('sd'));
  b += boardwalk(r, { top: '#e8c08a', top2: '#d8aa74', face: '#c48a54', gap: '#8a5a34', post: '#a87444', postO: '#6a4424' });
  for (let i = 0; i < 12; i++) { const x = r.range(0, 960), y = r.range(178, 196); b += wrapDraw(x, 6, xx => (i % 3 ? circle(xx, y, 1.6, '#b8925e') : shell(xx, y + 2, 0.6, '#f4dcc8'))); }
  return svg(960, 200, b, defs);
}
function fern(x, by, s, col, out) {
  let t = '';
  for (const [a, len] of [[-150, 46], [-120, 52], [-90, 56], [-60, 52], [-30, 46]]) {
    const r = a * Math.PI / 180, L = len * s, ex = x + Math.cos(r) * L, ey = by + Math.sin(r) * L * 0.9, mx = x + Math.cos(r) * L * 0.5, my = by + Math.sin(r) * L * 0.62 - 6 * s;
    t += pth(leafShape(x, by, mx, my, ex, ey, 6.5 * s), col, stroke(out, 1.6)) + spath(`M${f(x)} ${f(by)} Q${f(mx)} ${f(my)} ${f(ex)} ${f(ey)}`, out, 1.1, ' opacity=".7"');
  }
  return t;
}
function nearJungle() {
  const r = RNG(2222), P = PAL.jungle;
  const backB = wave(89, [[3, 2, 2.2], [1.5, 4, 0.9]]);
  const defs = vgrad('md', [[0, '#4e6a3a'], [1, P.ground]]) + vgrad('bk', [[0, '#3f7444'], [1, '#33623a']]);
  let b = pth(curvePath(backB, 200), url('bk')) + topLine(backB, '#2c5634', 3);
  for (let i = 0; i < 16; i++) { const x = r.range(0, 960), y = backB(x) + r.range(14, 46); b += wrapDraw(x, 12, xx => pth(leafShape(xx, y, xx + 5, y - 8, xx + 12, y - 10, 3.5), '#4f8a4c', stroke('#2c5634', 1.2))); }
  // big ferns and a hanging vine at the tile edges
  b += wrapDraw(0, 80, xx => fern(xx - 36, 150, 1.15, '#4f9a4e', '#2a5a30') + fern(xx + 40, 150, 0.95, '#5aa458', '#2a5a30'));
  for (const x of [240, 480, 720]) b += fern(x, 150, 0.42, '#55a052', '#2a5a30');
  // mossy earth under the deck, a few stones
  b += rect(-2, 166, 964, 34, url('md'));
  b += boardwalk(r, { top: '#c8a06a', top2: '#b48a58', face: '#94683e', gap: '#5a3e24', post: '#7a5434', postO: '#4a321e' });
  for (let i = 0; i < 9; i++) { const x = 30 + i * 105 + r.range(-10, 10); b += ell(x, 156, 6, 2, '#6aa050', ' opacity=".8"'); }
  for (let i = 0; i < 8; i++) { const x = r.range(0, 960), y = r.range(182, 196); b += wrapDraw(x, 8, xx => ell(xx, y, 7, 4, '#5e6a54', stroke('#3e4a36', 1.2))); }
  return svg(960, 200, b, defs);
}
function ropeCoil(x, by, s) {
  let t = '';
  for (let k = 0; k < 3; k++) t += ell(x, by - (4 + k * 5) * s, (16 - k * 2) * s, 5 * s, '#d0a46a', stroke('#7a5432', 2));
  return t + ell(x, by - 16 * s, 6 * s, 2 * s, '#7a5432');
}
function nearCliffs() {
  const r = RNG(3333), P = PAL.cliffs;
  const backB = wave(90, [[3, 2, 1.0], [1.5, 5, 2.8]]);
  const defs = vgrad('rk', [[0, '#8a6474'], [1, P.ground]]) + vgrad('bk', [[0, '#7a8a4a'], [0.25, '#7a8a4a'], [0.26, '#9a7484'], [1, '#86606e']]);
  let b = pth(curvePath(backB, 200), url('bk')) + topLine(backB, '#5a6a36', 3);
  for (let i = 0; i < 8; i++) { const x = r.range(0, 960), dy = r.range(0, 14); b += wrapDraw(x, 14, xx => ell(xx, backB(xx) + 34 + dy, 12, 5, '#a07a8a', stroke('#7a5666', 1.2))); }
  b += grassTufts(r, 16, backB, '#8a9a54', '#5a6a36', 1, 3);
  b += wrapDraw(0, 40, xx => ropeCoil(xx + 46, 150, 1.1) + duneGrass(xx - 40, 150, 1, '#8a9a54', '#5a6a36'));
  // rock under the deck
  b += rect(-2, 166, 964, 34, url('rk'));
  for (let i = 0; i < 7; i++) { const x = r.range(0, 960); b += wrapDraw(x, 10, xx => line(xx, 172, xx + 6, 196, '#5e4250', 2)); }
  b += boardwalk(r, { top: '#dcaa84', top2: '#c8946e', face: '#a8705a', gap: '#6a4234', post: '#8a5a48', postO: '#56362e' });
  // rope rail: posts every 160 px, ropes swag between them (seam-exact: 6 bays per tile)
  const swag = (x0, y0) => spath(`M${x0} ${y0} Q${x0 + 80} ${y0 + 14} ${x0 + 160} ${y0}`, '#7a5432', 3.2) + spath(`M${x0} ${y0} Q${x0 + 80} ${y0 + 14} ${x0 + 160} ${y0}`, '#d4a870', 1.6);
  for (let k = -1; k < 6; k++) { const x0 = 80 + k * 160; b += swag(x0, 124) + swag(x0, 138); }
  for (let k = 0; k < 6; k++) { const x = 80 + k * 160; b += rr(x - 4, 118, 8, 33, 2, '#8a5a48', stroke('#56362e', 2)) + circle(x, 118, 4.5, '#a06a54', stroke('#56362e', 1.5)); }
  return svg(960, 200, b, defs);
}
function snowTuft(x, y, w, col, out) { return pth(`M${f(x - w)} ${f(y)} Q${f(x - w * 0.6)} ${f(y - w * 0.55)} ${f(x - w * 0.1)} ${f(y - w * 0.35)} Q${f(x + w * 0.3)} ${f(y - w * 0.75)} ${f(x + w)} ${f(y)} Z`, col, stroke(out, 1.6)); }
function nearFrost() {
  const r = RNG(4444), P = PAL.frost;
  const backB = wave(89, [[3, 2, 0.6], [1.5, 5, 1.5]]);
  const defs = vgrad('sn', [[0, '#b4c6e2'], [1, P.ground]]) + vgrad('bk', [[0, '#a8bce0'], [1, '#8ea4cc']]) + radial('lg', [[0, '#ffd27a', 0.5], [1, '#ffd27a', 0]]);
  let b = pth(curvePath(backB, 200), url('bk')) + topLine(backB, '#7088b4', 3);
  for (let i = 0; i < 10; i++) { const x = r.range(0, 960), y = backB(x) + r.range(20, 50), w = r.range(10, 20); b += wrapDraw(x, w, xx => snowTuft(xx, y, w, '#c4d4ec', '#8ea4cc')); }
  for (let i = 0; i < 18; i++) { const x = r.range(0, 960), y = backB(x) + r.range(6, 56); b += wrapDraw(x, 3, xx => circle(xx, y, 1.2, '#e8f0ff', ' opacity=".7"')); }
  // a snowy pine sapling and a warm lantern post at the tile edges
  b += wrapDraw(0, 70, xx => pine(xx - 50, 150, 1.25, { trunk: '#4a3a50', leaf: '#2a4c6e', leafS: '#203e5c', out: '#162c4a', snow: '#d4e0f2' }) +
    line(xx + 44, 150, xx + 44, 104, '#4a4668', 4) + rr(xx + 37, 92, 14, 14, 3, '#ffd27a', stroke('#5a4a3a', 2)) + circle(xx + 44, 99, 22, url('lg')) + pth(`M${xx + 35} 92 L${xx + 44} 85 L${xx + 53} 92 Z`, '#3a3658', stroke('#2a2848', 1.5)) + snowTuft(xx + 44, 86, 8, '#e4ecf8', '#a8bcdc'));
  // snow under the deck
  b += rect(-2, 166, 964, 34, url('sn'));
  b += boardwalk(r, { top: '#8e98bc', top2: '#7e88ae', face: '#625c84', gap: '#3a3658', post: '#4e4a70', postO: '#2e2c4c' });
  // frost along the plank tops (thin, below the plank top line), snow on the fascia, icicles under it
  for (let i = 0; i <= 20; i++) b += rr(i * 48 - 22, 150.2, 44, 2.2, 1.1, '#dfe8f6', ' opacity=".75"');
  for (let k = 0; k < 8; k++) { const x = 60 + k * 120; b += snowTuft(x, 166, 10, '#e0e8f6', '#9fb2d4'); }
  for (let i = 0; i < 24; i++) { const x = i * 40 + 12 + (i % 3) * 5, h = 5 + (i * 7) % 6; b += pth(`M${x - 2.5} 169 L${x} ${169 + h} L${x + 2.5} 169 Z`, '#c8daf2', stroke('#8ea4cc', 0.8)); }
  for (let i = 0; i < 8; i++) { const x = r.range(0, 960), y = r.range(180, 194), w = r.range(10, 18); b += wrapDraw(x, w, xx => snowTuft(xx, y, w, '#c4d4ec', '#8ea4cc')); }
  return svg(960, 200, b, defs);
}

// ================= BRICKS (140x50, drawn 1.4 x 0.5 u, read at 84x30) =================
const crackLines = (col, lit, set = 0) => {
  const S = [['M70 4 L64 17 L73 25 L62 36 L67 46', 'M64 17 L50 12 L40 20', 'M73 25 L89 21 L98 29', 'M62 36 L48 41'],
    ['M30 4 L36 16 L28 26 L35 38', 'M36 16 L50 20', 'M100 46 L96 34 L106 26 L100 14', 'M96 34 L84 30']][set];
  return S.map(d => spath(d, lit, 4.6, ' opacity=".5" transform="translate(1 1.2)"') + spath(d, col, 3)).join('');
};
const nail = (x, y, c) => circle(x, y, 1.8, c);
// --- beach: wooden crate / iron-banded crate ---
function brickBeach(kind) {
  const tough = kind !== 'block';
  const wood = tough ? '#c08046' : '#e0a660', woodS = tough ? '#9a6234' : '#bf844a', woodL = tough ? '#d89a5e' : '#f4c88c', out = tough ? '#5e3418' : '#7a4822';
  let s = rr(3, 3, 134, 44, 5, wood, stroke(out, 3.5));
  s += rect(5, 5, 130, 4, woodL, ' opacity=".75"') + rect(5, 37, 130, 8, woodS, ' opacity=".6"');
  for (const y of [17, 31]) s += line(22, y, 118, y, out, 2, ' opacity=".5"');
  // end boards and a diagonal brace (reads as "crate" at 84x30)
  for (const x of [5, 118]) s += rect(x, 5, 17, 40, woodS, stroke(out, 2.2));
  s += pth('M22 40 L28 45 L118 10 L112 5 Z', woodL, stroke(out, 2.2));
  for (const x of [13, 127]) for (const y of [11, 39]) s += nail(x, y, out);
  if (!tough) return svg(140, 50, s);
  const steel = '#9aa6b8', steelO = '#3e4658';
  const bandV = x => rect(x - 6, 3, 12, 44, steel, stroke(steelO, 2.4)) + rect(x - 4, 5, 3, 40, '#d0d8e4', ' opacity=".8"') + circle(x, 10, 1.9, steelO) + circle(x, 25, 1.9, steelO) + circle(x, 40, 1.9, steelO);
  const corner = (x, y, sx, sy) => pth(`M${x} ${y} l${sx * 16} 0 l0 ${sy * 5} l${-sx * 11} 0 l0 ${sy * 11} l${-sx * 5} 0 Z`, steel, stroke(steelO, 1.8));
  s += bandV(48);
  if (kind === 'tough') {
    s += bandV(92);
    s += corner(4, 4, 1, 1) + corner(136, 4, -1, 1) + corner(4, 46, 1, -1) + corner(136, 46, -1, -1);
  } else {
    s += crackLines('#3a1e0c', '#f0b878');
    s += corner(4, 4, 1, 1) + corner(4, 46, 1, -1);
    // the right band has sprung loose and swings outward
    s += spath('M92 3 L92 22 Q100 32 112 44', steelO, 13) + spath('M92 3 L92 22 Q100 32 112 44', steel, 8.6);
    s += pth('M118 5 L135 5 L132 21 L120 18 Z', '#7a4a26', ' opacity=".55"');   // a plank knocked out
  }
  return svg(140, 50, s);
}
// --- jungle: banana crate with leaves / double crate tied with a vine ---
function banana(x, y, rot, s = 1) {
  return `<g transform="translate(${f(x)} ${f(y)}) rotate(${rot}) scale(${s})">` + pth('M-13 -3 Q0 11 13 -5 L14 -8 Q1 4 -12 -7 Z', '#f6d24a', stroke('#9a7414', 1.6)) + pth('M-12 -4 Q0 6 12 -6', 'none', stroke('#ffe890', 1.4) + ' opacity=".8"') + circle(14, -7, 1.6, '#6a4a1a') + '</g>';
}
function crateBox(x, y, w, h, wood, woodS, woodL, out) {
  let s = rr(x, y, w, h, 4, wood, stroke(out, 3.2));
  s += rect(x + 2, y + 2, w - 4, 3, woodL, ' opacity=".75"') + rect(x + 2, y + h - 6, w - 4, 4, woodS, ' opacity=".7"');
  for (const xx of [x + 2, x + w - 15]) s += rect(xx, y + 2, 13, h - 4, woodS, stroke(out, 1.8));
  for (const xx of [x + 8.5, x + w - 8.5]) s += nail(xx, y + h / 2, out);
  return s;
}
function brickJungle(kind) {
  let s = '';
  const leaf = (x, y, a, L, c = '#4f9a3a') => { const r = a * Math.PI / 180, ex = x + Math.cos(r) * L, ey = y + Math.sin(r) * L, mx = x + Math.cos(r) * L * 0.5, my = y + Math.sin(r) * L * 0.5 - 4; return pth(leafShape(x, y, mx, my, ex, ey, 5.5), c, stroke('#2a5a24', 1.6)) + spath(`M${f(x)} ${f(y)} Q${f(mx)} ${f(my)} ${f(ex)} ${f(ey)}`, '#2a5a24', 1); };
  if (kind === 'block') {
    s += leaf(24, 22, -150, 22) + leaf(116, 22, -30, 22) + leaf(70, 20, -100, 18, '#5aa844');
    s += banana(46, 17, -14, 1.05) + banana(58, 14, -4, 1.05) + banana(86, 15, 8, 1.05) + banana(98, 18, 18, 1.05);
    s += crateBox(3, 20, 134, 27, '#b0603a', '#8e4a2c', '#cc7a50', '#5a2c18');
    s += pth('M70 27 m-8 5 q8 -10 16 0 q-8 5 -16 0 Z', '#f6d24a', stroke('#9a7414', 1.2));   // banana stencil
  } else {
    s += crateBox(3, 3, 134, 22, '#a85a36', '#88462a', '#c4744a', '#52281a');
    s += crateBox(3, 25, 134, 22, '#965030', '#783e26', '#b0663e', '#4a2416');
    // a green vine rope tied around both crates, with a leaf
    s += rect(64, 3, 10, 44, '#5a8a3a', stroke('#2e5424', 2)) + line(66, 8, 72, 14, '#2e5424', 1.2) + line(66, 22, 72, 28, '#2e5424', 1.2) + line(66, 36, 72, 42, '#2e5424', 1.2);
    s += leaf(74, 8, -30, 20) + leaf(64, 8, -150, 16, '#5aa844');
    if (kind === 'crack') {
      s += crackLines('#2e1208', '#e89a6a', 1);
      s += `<g transform="rotate(-10 104 36)">${rr(84, 31, 40, 7, 2, '#b0663e', stroke('#4a2416', 1.8))}</g>`;   // a loose plank
    }
  }
  return svg(140, 50, s);
}
// --- cliffs: small barrel lying sideways tied with rope / big iron-hooped barrel ---
function barrel(y0, y1, wood, woodS, woodL, out, hoops, hoopC, hoopO, kind) {
  const xl = 5, xr = 124, bul = 5, cy = (y0 + y1) / 2, hy = (y1 - y0) / 2;
  let s = pth(`M${xl} ${y0 + bul} Q70 ${y0 - bul} ${xr} ${y0 + bul} L${xr} ${y1 - bul} Q70 ${y1 + bul} ${xl} ${y1 - bul} Q${xl - 3} ${cy} ${xl} ${y0 + bul} Z`, wood, stroke(out, 3.4));
  s += pth(`M${xl + 2} ${y1 - bul - 6} Q70 ${y1 + bul - 6} ${xr} ${y1 - bul - 6} L${xr} ${y1 - bul} Q70 ${y1 + bul} ${xl} ${y1 - bul} Z`, woodS, ' opacity=".7"');
  s += pth(`M${xl + 4} ${y0 + bul + 2} Q70 ${y0 - bul + 2} ${xr - 4} ${y0 + bul + 2}`, 'none', stroke(woodL, 3) + ' opacity=".8"');
  for (const k of [-0.36, 0.36]) s += spath(`M${xl + 3} ${f(cy + k * hy * 1.2)} Q70 ${f(cy + k * hy * 1.45)} ${xr} ${f(cy + k * hy * 1.2)}`, out, 1.6, ' opacity=".55"');
  for (const x of hoops) { const t = (x - 70) / 60, e = bul * (1 - t * t); s += spath(`M${x} ${f(y0 + bul - e + 1)} Q${x - 3} ${cy} ${x} ${f(y1 - bul + e - 1)}`, hoopO, 8) + spath(`M${x} ${f(y0 + bul - e + 1)} Q${x - 3} ${cy} ${x} ${f(y1 - bul + e - 1)}`, hoopC, 4.6); }
  // barrel head facing us on the right
  s += ell(xr + 1, cy, 11, hy - 1, woodL, stroke(out, 3)) + ell(xr + 1, cy, 6.5, hy - 7, 'none', stroke(woodS, 1.6)) + line(xr + 1, y0 + 4, xr + 1, y1 - 4, woodS, 1.2);
  void kind;
  return s;
}
function brickCliffs(kind) {
  let s = '';
  if (kind === 'block') {
    s += barrel(9, 42, '#dc9e60', '#b87e48', '#f2c28a', '#6e4420', [30, 96], '#8a96a6', '#4a5262');
    // rope tied around the middle with a knot
    s += rect(58, 6, 9, 40, '#e0bc80', stroke('#8a6232', 1.8)) + line(59, 12, 66, 17, '#a87c44', 1.2) + line(59, 24, 66, 29, '#a87c44', 1.2) + line(59, 36, 66, 41, '#a87c44', 1.2);
    s += circle(62.5, 27, 4.5, '#e0bc80', stroke('#8a6232', 1.8)) + spath('M66 29 q8 6 6 14', '#8a6232', 4) + spath('M66 29 q8 6 6 14', '#e0bc80', 2);
  } else {
    s += barrel(3, 47, '#8e5232', '#703e26', '#aa6a44', '#44240f', [22, 50, 96], '#a4b0c0', '#2c3240');
    s += rect(72, 3, 8, 44, '#d8b276', stroke('#7a5428', 1.8)) + line(73, 10, 79, 15, '#9a7038', 1.2) + line(73, 24, 79, 29, '#9a7038', 1.2) + line(73, 38, 79, 43, '#9a7038', 1.2);
    for (const x of [22, 56, 92]) s += circle(x - 1, 25, 1.8, '#d0d8e4');
    if (kind === 'crack') {
      s += crackLines('#2e160a', '#f0b480');
      s += spath('M100 9 Q114 2 130 8', '#52301a', 7) + spath('M100 9 Q114 2 130 8', '#c4844e', 4);   // a stave springs up
    }
  }
  return svg(140, 50, s);
}
// --- frost: ice block with a frosty crate inside / thick ice ---
function brickFrost(kind) {
  const tough = kind !== 'block';
  const ice = tough ? '#4f86c0' : '#c4e6f6', iceS = tough ? '#3a6aa4' : '#9ccce8', iceL = tough ? '#b8d8f0' : '#eef9fe', out = tough ? '#1e4478' : '#5a96c4';   // visual QA: tough much darker (greyscale-distinct)
  let s = rr(3, 3, 134, 44, 8, ice, stroke(out, 3.5));
  // the crate frozen inside
  const cw = '#c49a6a', co = '#7a5a3a', op = tough ? 0.42 : 0.6;
  s += `<g opacity="${op}">` + rr(34, 11, 72, 28, 3, cw, stroke(co, 2)) + rect(36, 13, 12, 24, '#a87e52') + rect(92, 13, 12, 24, '#a87e52') + pth('M48 35 L52 37 L92 15 L88 13 Z', '#dab68a', stroke(co, 1.4)) + '</g>';
  // facets: a light one top-left, a shade bottom-right
  s += pth('M6 6 L60 6 L40 20 L6 26 Z', iceL, ' opacity=".55"') + pth('M134 44 L76 44 L100 32 L134 26 Z', iceS, ' opacity=".7"');
  s += rr(12, 8, 30, 3, 1.5, '#ffffff', ' opacity=".85"') + rr(110, 36, 16, 2.4, 1.2, '#ffffff', ' opacity=".6"');
  s += pth(star4(120, 12, 5, 1.2), '#ffffff', ' opacity=".9"');
  if (tough) {
    s += rr(9, 9, 122, 32, 5, 'none', stroke('#dff2fc', 2.4) + ' opacity=".8"');
    // two frost-iron bands so the tough block reads by shape too
    s += rect(22, 4, 8, 42, '#5d6f86') + rect(110, 4, 8, 42, '#5d6f86') + rect(23, 4, 2.5, 42, '#9fb2c8') + rect(111, 4, 2.5, 42, '#9fb2c8');
    // a snowy cap with drips
    s += pth('M6 8 Q20 1 36 5 Q52 0 70 4 Q88 0 104 5 Q120 1 134 8 L134 11 Q120 8 112 12 Q106 17 102 11 Q86 8 70 10 Q54 8 40 11 Q34 16 30 10 Q18 8 6 12 Z', '#f2f8ff', stroke('#a8c8e4', 1.4));
    if (kind === 'crack') s += crackLines('#1e4a7a', '#ffffff') + pth('M118 30 L132 26 L134 40 L122 42 Z', '#5a8ec0', ' opacity=".7"');
  } else {
    s += pth('M6 6 Q30 2 60 5 Q90 2 134 6 L134 9 Q100 6 70 8 Q36 6 6 10 Z', '#f6fbff', ' opacity=".9"');
  }
  return svg(140, 50, s);
}
// --- any biome: small treasure chest with coins peeking out ---
function brickGem() {
  const defs = radial('cg', [[0, '#fff0b0', 0.95], [0.5, '#ffd25a', 0.4], [1, '#ffd25a', 0]]);
  const wood = '#a65c34', woodS = '#7e4024', woodL = '#c27a4a', out = '#4a2412', gold = '#f2c23e', goldO = '#9a6a14';
  // open lid tilted back (we see its dark inside and a gold rim), behind the coins
  let s = pth('M12 22 L16 5 Q70 -3 124 5 L128 22 Z', '#5a2c18', stroke(out, 3)) + pth('M16 5 Q70 -3 124 5', 'none', stroke(gold, 3)) + pth('M22 9 Q70 3 118 9 L120 20 L20 20 Z', '#3e1e10', ' opacity=".6"');
  s += ell(70, 18, 58, 12, url('cg'));
  // a heap of coins peeking over the rim (gold, silver, rose-copper; each with a star)
  const coin = (x, y, c, o, r = 7.5) => circle(x, y, r, c, stroke(o, 1.8)) + pth(star5(x, y, r * 0.5, r * 0.22), light(c, 0.5)) + circle(x - r * 0.45, y - r * 0.45, r * 0.22, '#ffffff', ' opacity=".8"');
  const C = [[gold, goldO], ['#d8e2ec', '#6a7888'], ['#f0a080', '#9a5032']];
  for (const [x, y, k] of [[30, 20, 0], [46, 16, 1], [62, 13, 0], [78, 14, 2], [94, 16, 0], [110, 20, 1], [38, 22, 2], [70, 19, 0], [102, 22, 0], [54, 21, 0], [86, 21, 1]]) s += coin(x, y, C[k][0], C[k][1]);
  // chest base
  s += rr(6, 24, 128, 23, 4, wood, stroke(out, 3.4)) + rect(8, 39, 124, 6, woodS, ' opacity=".7"') + rect(8, 26, 124, 3, woodL, ' opacity=".8"');
  for (const x of [28, 112]) s += rect(x - 5, 24, 10, 23, gold, stroke(goldO, 1.8));
  s += rr(61, 27, 18, 14, 3, gold, stroke(goldO, 2)) + circle(70, 32.5, 2.4, out) + rect(69, 33.5, 2, 5, out) + rr(63, 28, 5, 3, 1.5, '#fff0b8', ' opacity=".9"');
  s += pth(star4(124, 12, 5.5, 1.3), '#fff8d8') + pth(star4(16, 30, 4, 1), '#fff8d8', ' opacity=".9"');
  return svg(140, 50, s, defs);
}
// --- any biome: block with a golden compass emblem and a soft warm pulse ring ---
function brickMagnet() {
  const defs = radial('lg', [[0, '#ffe2a0', 0.9], [0.5, '#ffc060', 0.35], [1, '#ffc060', 0]]);
  let s = rr(3, 3, 134, 44, 10, '#1f6276', stroke('#f2b844', 4));
  s += rr(8, 8, 124, 34, 7, 'none', stroke('#164656', 2));
  s += rr(8, 32, 124, 10, 6, '#164e60', ' opacity=".8"') + rr(14, 9, 52, 3, 1.5, '#3e8aa0', ' opacity=".7"');
  // soft warm pulse rings
  s += ell(70, 25, 54, 18, 'none', stroke('#ffcf78', 2) + ' opacity=".3"') + ell(70, 25, 38, 15, 'none', stroke('#ffcf78', 2.2) + ' opacity=".5"');
  s += circle(70, 25, 24, url('lg'));
  // compass: gold ring, cream face, ticks, red/silver needle, gold hub
  s += circle(70, 25, 16, '#f2c23e', stroke('#8a5e12', 2.4)) + circle(70, 25, 11.5, '#fdf3dc', stroke('#c8963a', 1.2));
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, r0 = k % 2 ? 9.5 : 8.2; s += line(70 + r0 * Math.cos(a), 25 + r0 * Math.sin(a), 70 + 11 * Math.cos(a), 25 + 11 * Math.sin(a), '#a8782a', 1.2); }
  s += pth('M70 15 L74 25 L66 25 Z', '#e0483a', stroke('#8a2a20', 1)) + pth('M70 35 L74 25 L66 25 Z', '#b8c4d0', stroke('#5a6878', 1));
  s += circle(70, 25, 2.4, '#f2c23e', stroke('#8a5e12', 1)) + circle(64, 19, 2, '#ffffff', ' opacity=".8"');
  for (const x of [20, 120]) s += pth(star4(x, 25, 6, 1.6), '#f2c23e', stroke('#8a5e12', 0.8));
  return svg(140, 50, s, defs);
}

// ================= PARTICLES =================
function pPetal() { return svg(32, 32, pth('M16 3 C26 6 29 18 19 28 C17 30 14 30 12 28 C3 19 6 6 16 3 Z', '#f78aa0', stroke('#c04a68', 1.8)) + pth('M16 3 C22 8 23 20 16 29 C24 24 28 10 16 3 Z', '#e8708a', ' opacity=".7"') + spath('M14 26 Q13 18 15 8', '#ffd0da', 1.6, ' opacity=".9"') + circle(15, 27, 2.2, '#c04a68', ' opacity=".8"')); }
function pLeaf() {
  return svg(32, 32, pth(leafShape(4, 28, 14, 12, 28, 4, 7), '#5aa84e', stroke('#2c6430', 1.8)) + pth(leafShape(4, 28, 18, 18, 28, 4, 3.2), '#4a9442', ' opacity=".6"') + spath('M4 28 Q14 14 28 4', '#2c6430', 1.4) + spath('M12 18 L9 13 M17 13 L14 8 M15 17 L21 18 M20 11 L25 12', '#3e7e3a', 1));
}
function pSpray() { return svg(32, 32, circle(12, 18, 6, '#e8f6fc', stroke('#9ccde6', 1.4) + ' opacity=".9"') + circle(21, 12, 4.5, '#e8f6fc', stroke('#9ccde6', 1.2) + ' opacity=".85"') + circle(22, 23, 3.4, '#e8f6fc', stroke('#9ccde6', 1.1) + ' opacity=".8"') + circle(8, 8, 2.4, '#e8f6fc', ' opacity=".7"') + circle(10, 16, 1.8, '#ffffff') + circle(20, 11, 1.3, '#ffffff')); }
function pSand() { return svg(32, 32, `<defs>${blur('b', 1.4)}</defs>` + rr(3, 13, 26, 6, 3, '#f0d6a0', ` opacity=".8" filter="url(#${id('b')})"`) + rr(8, 14.5, 18, 3, 1.5, '#e2c080', ' opacity=".9"') + circle(6, 20, 1.2, '#d8b478') + circle(26, 12, 1, '#d8b478')); }
function pSnow() {
  let s = '';
  for (let k = 0; k < 6; k++) {
    const a = k * Math.PI / 3, ex = 16 + 12 * Math.cos(a), ey = 16 + 12 * Math.sin(a), mx = 16 + 7.5 * Math.cos(a), my = 16 + 7.5 * Math.sin(a);
    s += line(16, 16, ex, ey, '#a8c4e8', 4.2) + line(16, 16, ex, ey, '#ffffff', 2.2);
    for (const d of [-1, 1]) { const b = a + d * 0.7; s += line(mx, my, mx + 4 * Math.cos(b), my + 4 * Math.sin(b), '#ffffff', 1.6); }
  }
  return svg(32, 32, s + circle(16, 16, 2.6, '#ffffff', stroke('#a8c4e8', 1)));
}
function pTwinkle() { return svg(32, 32, `<defs>${blur('b', 2)}</defs>` + circle(16, 16, 7, '#fff2c0', ` opacity=".5" filter="url(#${id('b')})"`) + pth(star4(16, 16, 14, 3), '#fff4cc') + pth(star4(16, 16, 7, 2), '#ffffff')); }
function pMist() { return svg(32, 32, `<defs>${blur('b', 3)}</defs>` + ell(16, 17, 12, 6, '#e0f0ea', ` opacity=".55" filter="url(#${id('b')})"`) + ell(12, 15, 6, 4, '#f0faf6', ` opacity=".5" filter="url(#${id('b')})"`)); }
function pMote() { const defs = radial('r', [[0, '#fff0c0', 0.9], [0.3, '#ffd88a', 0.45], [1, '#ffd08a', 0]]); return svg(32, 32, circle(16, 16, 14, url('r')) + circle(16, 16, 2.6, '#fff6e0'), defs); }
function pGlow() { const defs = radial('r', [[0, '#ffffff', 0.9], [0.3, '#fff6e0', 0.45], [1, '#fff6e0', 0]]); return svg(64, 64, circle(32, 32, 32, url('r')), defs); }
function pChip(z) {
  let s;
  if (z === 'beach') s = pth('M3 15 L17 4 L21 8 L8 20 Z', '#e0a660', stroke('#7a4822', 1.8)) + line(7, 15, 16, 8, '#f4c88c', 1.4);
  else if (z === 'jungle') s = pth(leafShape(3, 20, 10, 8, 21, 4, 5), '#5aa844', stroke('#2a5a24', 1.6)) + spath('M3 20 Q10 9 21 4', '#2a5a24', 1) + circle(18, 17, 3, '#f6d24a', stroke('#9a7414', 1));
  else if (z === 'cliffs') s = pth('M3 9 Q12 4 21 9 L20 15 Q12 10 4 15 Z', '#cc8e54', stroke('#6a4020', 1.6)) + rect(9, 6, 4, 8, '#7a8898', ' opacity=".9"');
  else s = pth('M5 14 L10 4 L20 8 L18 19 L9 21 Z', '#c4e6f6', stroke('#5a96c4', 1.6)) + pth('M10 4 L20 8 L13 12 Z', '#ffffff', ' opacity=".7"');
  return svg(24, 24, s);
}

// ================= write =================
const SKY = { beach: skyBeach, jungle: skyJungle, cliffs: skyCliffs, frost: skyFrost };
const FAR = { beach: farBeach, jungle: farJungle, cliffs: farCliffs, frost: farFrost };
const NEAR = { beach: nearBeach, jungle: nearJungle, cliffs: nearCliffs, frost: nearFrost };
const BRICK = { beach: brickBeach, jungle: brickJungle, cliffs: brickCliffs, frost: brickFrost };
for (const z of ZONES) {
  gen(`levels/${z}/sky.svg`, SKY[z]);
  gen(`levels/${z}/far.svg`, FAR[z]);
  gen(`levels/${z}/near.svg`, NEAR[z]);
  gen(`bricks/${z}.svg`, BRICK[z], 'block');
  gen(`bricks/${z}_tough.svg`, BRICK[z], 'tough');
  gen(`bricks/${z}_crack.svg`, BRICK[z], 'crack');
  gen(`particles/chip_${z}.svg`, pChip, z);
}
gen('bricks/gem.svg', brickGem);
gen('bricks/magnet.svg', brickMagnet);
const PARTS = { petal: pPetal, leaf: pLeaf, spray: pSpray, sand: pSand, snow: pSnow, twinkle: pTwinkle, mist: pMist, mote: pMote, glow: pGlow };
for (const [k, fn] of Object.entries(PARTS)) gen(`particles/${k}.svg`, fn);
const palOut = {}; for (const z of ZONES) palOut[z] = { ...PAL[z] };
write('levels/palette.json', JSON.stringify(palOut, null, 2) + '\n');

// remove obsolete farm-fork environment assets (never the character artist's files)
const OBSOLETE = ['particles/seed.svg', 'particles/firefly.svg'];
for (const old of ['orchard', 'meadow', 'patch', 'pond']) OBSOLETE.push(`levels/${old}`, `bricks/${old}.svg`, `bricks/${old}_tough.svg`, `bricks/${old}_crack.svg`, `particles/chip_${old}.svg`);
for (const rel of OBSOLETE) { const p = path.join(OUT, rel); if (fs.existsSync(p)) fs.rmSync(p, { recursive: true, force: true }); }

// guard: nothing forbidden in the output, and every id is unique within its file
for (const rel of written) {
  const s = fs.readFileSync(path.join(OUT, rel), 'utf8');
  if (/<text|<script|<image|href=|@import|font-family|<style/i.test(s)) throw new Error('forbidden content in ' + rel);
  const ids = [...s.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
  if (new Set(ids).size !== ids.length) throw new Error('duplicate id in ' + rel);
  for (const m of s.matchAll(/url\(#([^)]+)\)/g)) if (!ids.includes(m[1])) throw new Error(`missing id ${m[1]} in ${rel}`);
}
console.log(`wrote ${written.length} files into ${path.relative(process.cwd(), OUT) || '.'}`);
console.log('palette (renderer fallback, incl. ground/ground2):');
for (const z of ZONES) console.log('  ' + z.padEnd(7), JSON.stringify(PAL[z]));
