// Kai's Pirate Island Hide & Seek: environment + particle art generator (original, procedurally laid out flat-cartoon SVGs).
// Writes game/assets/default/env/{far,island,beach}_{sunny,breezy,rain,rainbow}.svg, island_glow.svg, chest, bench,
// ship(+_lit), lantern(+_on), rainbow, sun, cloud_a..c, cloud_rain  and  game/assets/default/particles/{mote, sparkle,
// bubble, leaf, sand, drop, splash, star, puff, coin, gem, confetti_a, confetti_b, firefly}.svg        (DESIGN §0, §4.3)
// Usage: node tools/art_env.js        Preview scenes + seam proof: node tools/env_scenes.js
//
// Tiling: every object that crosses the left/right edge of a tileable file is drawn again at x±1200 (wrap()); edge
// curves use whole-number periods over 1200 px, so the left and right edges match exactly. The four weathers share ONE
// layout per layer; the weather changes the light (TONE[w]) and the shapes that react to it: breezy palms lean and
// stream to the right + whitecaps, rain palms droop a little + greyer sea + damp sand with puddles, rainbow = fresh
// colours, wet shine and puddles that reflect the rainbow.
// Lit windows / lanterns are exempt from the rain tint; island_glow.svg holds ONLY them + halos so the renderer can draw
// it after its darkness overlay (alpha = ambient.lamps).
// Colour rule (DESIGN §0.2): calmer and less saturated than every answer colour — the hiding places and hats must pop.
//
// Layer geometry (render.js: far bottom = hz − 20, island bottom = hz + 30, both × k; beach bottom = H + 4):
//   far_*    0 0 1200 420 : sky transparent; sea horizon at y = FAR_HORIZON (318); sea opaque from 318 to 420.
//   island_* 0 0 1200 360 : transparent above; shallows fade in from y 250 (opaque from 276); shoreline (foam) at
//            y ≈ SHORE (300 ± 3); sand below it, opaque to 360 (matches GROUND[w][0]). Jetty deck top y = 258.
//   beach_*  0 0 1200 300 : y 0..48 fades in from transparent over GROUND; y 50..205 calm sand (hiding places);
//            y 205..300 shells, pebbles, grass tufts (Kai, chest, bench stand here). Puddles (rain/rainbow) in 120..290.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const W = 1200;
const WEATHERS = ['sunny', 'breezy', 'rain', 'rainbow'];
const FAR_HORIZON = 318, SHORE_Y = 300, JETTY_DECK = 258;
const f = n => (Math.round(n * 10) / 10).toString();

// ---------------- helpers ----------------
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const P = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const circ = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${extra}/>`;
const ell = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${extra}/>`;
const strokeP = (d, col, w, extra = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const SW = (col, w) => ` stroke="${col}" stroke-width="${f(w)}" stroke-linejoin="round"`;
const poly = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z';
const line = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L');
const polyI = pts => 'M' + pts.map(p => Math.round(p[0]) + ' ' + Math.round(p[1])).join('L') + 'Z';
const lineI = pts => 'M' + pts.map(p => Math.round(p[0]) + ' ' + Math.round(p[1])).join('L');
function svg(w, h, body, defs = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
}
function wrap(x, half, fn) { let o = fn(x); if (x + half > W) o += fn(x - W); if (x - half < 0) o += fn(x + W); return o; }
const stops = s => s.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a !== 1 ? ` stop-opacity="${a}"` : ''}/>`).join('');
const rg = (id, s, extra = '') => `<radialGradient id="${id}"${extra}>${stops(s)}</radialGradient>`;
const lgr = (id, s, extra = '') => `<linearGradient id="${id}"${extra}>${stops(s)}</linearGradient>`;
const VERT = ' x1="0" y1="0" x2="0" y2="1"';
// a tileable wavy edge: y(x) = base + Σ a·sin(2πkx/1200 + p), integer k
const waveY = (base, terms) => x => base + terms.reduce((s, [a, k, p]) => s + a * Math.sin(2 * Math.PI * k * x / W + p), 0);
const edgePts = (fy, step = 20, x0 = 0, x1 = W) => { const pts = []; for (let x = x0; x <= x1; x += step) pts.push([x, fy(x)]); return pts; };

// ---------------- colour + weather light ----------------
const hx = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const toHex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
const mixC = (a, b, u) => { const x = hx(a), y = hx(b); return toHex(x.map((v, i) => v + (y[i] - v) * u)); };
const desat = (c, u) => { const [r, g, b] = hx(c), l = 0.3 * r + 0.59 * g + 0.11 * b; return toHex([r, g, b].map(v => v + (l - v) * u)); };
const mul = (c, k) => toHex(hx(c).map(v => v * k));
// sky per weather (DESIGN §0.2): [top, bottom]
const SKY = { sunny: ['#7CC8F2', '#E4F6FF'], breezy: ['#9ACFEA', '#EAF4F2'], rain: ['#8E9DAE', '#C9D2DA'], rainbow: ['#86CDEB', '#F3F1E2'] };
const skyBot = w => SKY[w][1];
const TONE = {
  sunny: c => c,
  breezy: c => mixC(c, '#E8F3F1', 0.07),
  rain: c => mul(mixC(desat(c, 0.28), '#8592A2', 0.12), 0.96),
  rainbow: c => mixC(c, '#FFF9EC', 0.05),
};
const tone = (w, haze = 0) => c => { let x = TONE[w](c); if (haze) x = mixC(x, skyBot(w), haze); return x; };
// per-weather shape parameters
const WX = {
  sunny: { lean: 0, wind: 0, droop: 0, caps: 0, wet: 0, puddles: 0 },
  breezy: { lean: 0.11, wind: 0.85, droop: 0, caps: 1, wet: 0, puddles: 0 },
  rain: { lean: 0.02, wind: 0.2, droop: 0.55, caps: 0.25, wet: 1, puddles: 1 },
  rainbow: { lean: 0, wind: 0.08, droop: 0.12, caps: 0, wet: 0.4, puddles: 0.5 },
};
// base palette (DESIGN §0.2)
const C = {
  sand: '#F6E3B4', sand2: '#E9CF94', wetSand: '#D9BE84', sandLine: '#D8BC82', sandHi: '#FBF0D2',
  drift: '#D9A46A', drift2: '#A8743F', drift3: '#6E4A28',
  palm: '#9CBF7A', palm2: '#6E9A57', palmLine: '#557A45', trunk: '#C79D6C', trunkSh: '#A57C50', trunkLine: '#7F5C3B', nut: '#8A6440',
  seaFar: '#8FD3E0', seaNear: '#5FB3C9', shallow: '#A3DDDC', foam: '#F5FBF7',
  rock: '#B8B2A6', rock2: '#8E877A', rockLine: '#75705F', moss: '#A9C08A', moss2: '#8DA872',
  hill: '#93B47C', hillSh: '#7F9F6B', hillHi: '#A8C48E', bank: '#A9C08A',
  cream: '#FFF4DC', blush: '#F2B9A0',
  bamboo: '#D9B57E', bambooLine: '#A9864F', thatch: '#CDB278', thatchSh: '#B0955C', thatchLine: '#8E7644', door: '#8B5E3C',
  shell: ['#F8E4D6', '#F2CDB8', '#EFE6D8'], shellLine: '#C9A08A', pebble: ['#CFC8BB', '#BDB5A7', '#D8CDBD'],
  grass: '#A9BE7E', grass2: '#8DA766',
};
const LIT = { glass: '#FFD98E', core: '#FFF1C8', bar: '#A9763F', halo: '#FFD58A' };

// sea colour in the far layer at layer y (horizon 318 → bottom 420); the island shallows fade in from these
const farSea = (w, y) => {
  const u = Math.max(0, Math.min(1, (y - FAR_HORIZON) / (420 - FAR_HORIZON)));
  let top = mixC(C.seaFar, skyBot(w), 0.38), bot = mixC(C.seaFar, C.seaNear, 0.55);
  if (w === 'rain') { top = mixC(top, '#A7B2BA', 0.35); bot = mixC(bot, '#93A3AC', 0.35); }
  return TONE[w](mixC(top, bot, Math.pow(u, 0.8)));
};

// ================= palm tree =================
// one frond: serrated leaf along a quadratic curve. ang in degrees (svg: 0 = right, −90 = up)
function frond(T, x0, y0, ang, L, wx, s, front) {
  const wind = wx.wind, droop = wx.droop;
  let a = ang; if (wind) a = a + (10 - a) * wind * 0.5;
  const r = a * Math.PI / 180, dx = Math.cos(r), dy = Math.sin(r);
  const grav = L * (0.26 + droop * 0.42) * Math.abs(dx) + L * droop * 0.12;
  const ex = x0 + dx * L, ey = y0 + dy * L + grav, cx = x0 + dx * L * 0.55, cy = y0 + dy * L * 0.55 - L * (0.14 - droop * 0.08);
  const N = 14, up = [], lo = [], rib = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, mt = 1 - t;
    const px = mt * mt * x0 + 2 * mt * t * cx + t * t * ex, py = mt * mt * y0 + 2 * mt * t * cy + t * t * ey;
    const tx = 2 * mt * (cx - x0) + 2 * t * (ex - cx), ty = 2 * mt * (cy - y0) + 2 * t * (ey - cy), tl = Math.hypot(tx, ty) || 1;
    let nx = -ty / tl, ny = tx / tl; if (ny > 0) { nx = -nx; ny = -ny; }   // n points "up"
    const wmax = 11 * s * (L / 70), wv = wmax * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.08)), 0.75) * (i % 2 ? 1 : 0.55) * (i < 2 ? 0.5 : 1);
    // leaflets sweep backwards a little: shift the edge points towards the base
    const back = (i % 2 ? 2.2 : 0) * s;
    up.push([px + nx * wv - tx / tl * back, py + ny * wv - ty / tl * back]);
    lo.push([px - nx * wv * 0.9 - tx / tl * back, py - ny * wv * 0.9 - ty / tl * back]);
    rib.push([px, py]);
  }
  const col = T(front ? C.palm : mixC(C.palm, C.palm2, 0.45)), dark = T(front ? C.palm2 : mixC(C.palm2, C.palmLine, 0.35)), ln = T(C.palmLine);
  let o = P(polyI([...up, ...lo.slice().reverse()]), col, SW(ln, 1.8 * s));
  o += P(polyI([...rib, ...lo.slice().reverse()]), dark, ' opacity="0.85"');
  o += strokeP(lineI(rib), ln, 1.5 * s, ' opacity="0.8"');
  return o;
}
function palm(T, x, b, h, lean, wx, s = 1) {
  const L = lean + wx.lean * Math.sign(lean + 0.3);   // breezy: trunks lean downwind (right)
  const tx = x + L * h, ty = b - h, cx = x + L * h * 0.12, cy = b - h * 0.55;
  let o = ell(x, b + 1, 18 * s, 4 * s, '#000000', ' opacity="0.08"');
  // tapered trunk
  const N = 14, lft = [], rgt = [], rings = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, mt = 1 - t, px = mt * mt * x + 2 * mt * t * cx + t * t * tx, py = mt * mt * b + 2 * mt * t * cy + t * t * ty;
    const ddx = 2 * mt * (cx - x) + 2 * t * (tx - cx), ddy = 2 * mt * (cy - b) + 2 * t * (ty - cy), dl = Math.hypot(ddx, ddy) || 1, nx = -ddy / dl, ny = ddx / dl;
    const wv = (8.5 - 3.5 * t) * s;
    lft.push([px + nx * wv, py + ny * wv]); rgt.push([px - nx * wv, py - ny * wv]);
    if (i > 0 && i < N) rings.push([px + nx * wv * 0.95, py + ny * wv * 0.95, px - nx * wv * 0.95, py - ny * wv * 0.95]);
  }
  o += P(poly([...lft, ...rgt.slice().reverse()]), T(C.trunk), SW(T(C.trunkLine), 2.2 * s));
  o += P(poly([...lft.map((p, i) => [p[0] * 0.55 + rgt[i][0] * 0.45, p[1] * 0.55 + rgt[i][1] * 0.45]), ...rgt.slice().reverse()]), T(C.trunkSh), ' opacity="0.7"');
  o += strokeP(rings.map(([a, b2, c, d]) => `M${f(a)} ${f(b2)}Q${f((a + c) / 2)} ${f((b2 + d) / 2 + 2.5 * s)} ${f(c)} ${f(d)}`).join(''), T(C.trunkLine), 1.4 * s, ' opacity="0.65"');
  // crown
  const Lf = h * 0.44 * s / s;
  const backA = [-118, -84, -146, -54], frontA = [-150, -24, 6, -176];
  o += backA.map((a, i) => frond(T, tx, ty, a, Lf * (0.82 + (i % 2) * 0.1), wx, s, false)).join('');
  o += circ(tx - 5 * s, ty + 5 * s, 5.5 * s, T(C.nut), SW(T(C.trunkLine), 1.2)) + circ(tx + 4 * s, ty + 6 * s, 5 * s, T(C.nut), SW(T(C.trunkLine), 1.2)) + circ(tx, ty + 10 * s, 4.6 * s, T(mixC(C.nut, '#5E4128', 0.3)));
  o += frontA.map((a, i) => frond(T, tx, ty, a, Lf * (1 - (i % 2) * 0.08), wx, s, true)).join('');
  o += circ(tx, ty, 4 * s, T(C.palm2));
  return o;
}

// ================= far_<w>.svg (0 0 1200 420) =================
function genFar(w) {
  const wx = WX[w], Ti = tone(w, w === 'rain' ? 0.5 : 0.4), Tl = tone(w, 0.3), r = rng(11);
  let defs = '', o = '';
  // sea: opaque from the horizon to the bottom
  defs += lgr('sea', [[0, farSea(w, FAR_HORIZON)], [0.35, farSea(w, 354)], [1, farSea(w, 420)]], VERT);
  o += `<rect x="0" y="${FAR_HORIZON}" width="${W}" height="${421 - FAR_HORIZON}" fill="url(#sea)"/>`;
  // far islands sitting on the horizon (one big green peak, a lighthouse islet, a tiny islet)
  const hzY = FAR_HORIZON + 1;
  const isl = (cx, hw, top, shoulder, col, sh) => {
    const L = cx - hw, R = cx + hw;
    const d = `M${f(L)} ${hzY}C${f(L + hw * 0.35)} ${f(hzY - (hzY - shoulder) * 0.9)} ${f(cx - hw * 0.45)} ${f(shoulder)} ${f(cx - hw * 0.25)} ${f(shoulder - 8)}C${f(cx - hw * 0.12)} ${f(top + 4)} ${f(cx - hw * 0.04)} ${f(top)} ${f(cx + hw * 0.02)} ${f(top)}C${f(cx + hw * 0.16)} ${f(top)} ${f(cx + hw * 0.3)} ${f((top + hzY) * 0.5 - 10)} ${f(cx + hw * 0.5)} ${f(hzY - (hzY - top) * 0.32)}C${f(cx + hw * 0.7)} ${f(hzY - 18)} ${f(R - hw * 0.12)} ${f(hzY - 4)} ${f(R)} ${hzY}Z`;
    let s = P(d, col);
    s += P(`M${f(cx + hw * 0.02)} ${f(top)}C${f(cx + hw * 0.16)} ${f(top)} ${f(cx + hw * 0.3)} ${f((top + hzY) * 0.5 - 10)} ${f(cx + hw * 0.5)} ${f(hzY - (hzY - top) * 0.32)}C${f(cx + hw * 0.7)} ${f(hzY - 18)} ${f(R - hw * 0.12)} ${f(hzY - 4)} ${f(R)} ${hzY}H${f(cx + hw * 0.12)}C${f(cx + hw * 0.08)} ${f(hzY - 40)} ${f(cx + hw * 0.14)} ${f(top + 40)} ${f(cx + hw * 0.02)} ${f(top)}Z`, sh, ' opacity="0.7"');
    return s;
  };
  // tiny far palms on the big island's shoulder
  const farPalm = (x, y, hh, col) => {
    const lean = (wx.wind ? 0.25 : 0.1);
    let s = strokeP(`M${f(x)} ${f(y)}Q${f(x + hh * lean * 0.3)} ${f(y - hh * 0.5)} ${f(x + hh * lean)} ${f(y - hh)}`, col, 2.2);
    for (const a of [-160, -120, -60, -20, 10, 200]) { const aa = (a + (wx.wind ? (10 - (a > 90 ? a - 360 : a)) * 0.45 : 0)) * Math.PI / 180; const ex = x + hh * lean + Math.cos(aa) * hh * 0.42, ey = y - hh + Math.sin(aa) * hh * 0.42 + hh * 0.12; s += strokeP(`M${f(x + hh * lean)} ${f(y - hh)}Q${f((x + hh * lean + ex) / 2)} ${f(y - hh - 4 + (ey - y + hh) * 0.2)} ${f(ex)} ${f(ey)}`, col, 2.6); }
    return s;
  };
  o += isl(612, 170, 206, 266, Ti(C.hill), Ti(C.hillSh));
  // a little bay of beach at its foot + tiny palms
  o += P(`M500 ${hzY}Q540 ${hzY - 8} 590 ${hzY - 7}Q650 ${hzY - 8} 690 ${hzY}Z`, Ti(C.sand2), ' opacity="0.9"');
  for (const [x, hh] of [[526, 30], [546, 36], [668, 28], [478, 26]]) o += farPalm(x, hzY - 4, hh, Ti(C.palm2));
  // lighthouse islet
  o += isl(846, 84, 272, 292, Ti(C.rock), Ti(C.rock2));
  o += P(`M776 ${hzY}Q816 ${hzY - 14} 856 ${hzY - 12}Q896 ${hzY - 12} 926 ${hzY}Z`, Ti(C.moss), ' opacity="0.9"');
  {
    const lx = 848, by = 278, T2 = tone(w, 0.22), lit = w === 'rain';
    o += P(`M${lx - 11} ${by}L${lx - 7} ${by - 58}H${lx + 7}L${lx + 11} ${by}Z`, T2(C.cream), SW(T2('#C9B89A'), 1.6));
    for (const yy of [by - 14, by - 38]) o += P(`M${f(lx - 10.2 + (by - yy - 8) * 0.07)} ${yy}H${f(lx + 10.2 - (by - yy - 8) * 0.07)}L${f(lx + 9.6 - (by - yy) * 0.07)} ${yy - 9}H${f(lx - 9.6 + (by - yy) * 0.07)}Z`, T2(C.blush));
    o += `<rect x="${lx - 9}" y="${by - 62}" width="18" height="5" rx="1.5" fill="${T2('#9E8D78')}"/>`;
    o += `<rect x="${lx - 6}" y="${by - 74}" width="12" height="12" rx="2" fill="${lit ? LIT.glass : T2('#E8F1F0')}" stroke="${T2('#8E7E6C')}" stroke-width="1.4"/>`;
    o += P(`M${lx - 8} ${by - 74}Q${lx} ${by - 86} ${lx + 8} ${by - 74}Z`, T2(C.blush), SW(T2('#B7826E'), 1.2));
    if (lit) { defs += rg('lh', [[0, LIT.halo, 0.75], [1, LIT.halo, 0]]); o += circ(lx, by - 68, 30, 'url(#lh)'); }
  }
  // tiny islet
  o += P(`M1000 ${hzY}Q1030 ${hzY - 16} 1060 ${hzY - 15}Q1090 ${hzY - 14} 1112 ${hzY}Z`, Ti(C.hillSh)) + farPalm(1056, hzY - 12, 24, Ti(C.palm2));
  // a far headland strip at the right (wraps) — low and hazy
  o += wrap(160, 150, xx => P(`M${xx - 120} ${hzY}Q${xx - 70} ${hzY - 22} ${xx - 10} ${hzY - 26}Q${xx + 60} ${hzY - 28} ${xx + 120} ${hzY}Z`, tone(w, 0.6)(C.hill)));
  // tiny sailboat near the horizon (cream sail; heeled when breezy)
  {
    const bx = 392, by = FAR_HORIZON + 8, T2 = tone(w, 0.15), heel = wx.wind ? 12 : 0;
    o += `<g transform="rotate(${heel} ${bx} ${by})">`;
    o += P(`M${bx - 16} ${by - 3}H${bx + 16}L${bx + 11} ${by + 4}H${bx - 11}Z`, T2(C.drift2), SW(T2(C.drift3), 1.2));
    o += strokeP(`M${bx} ${by - 3}V${by - 34}`, T2(C.drift3), 1.6);
    o += P(`M${bx + 1.5} ${by - 32}Q${bx + 15} ${by - 18} ${bx + 15} ${by - 6}H${bx + 1.5}Z`, T2(C.cream), SW(T2('#CDBB9C'), 1));
    o += P(`M${bx - 1.5} ${by - 26}Q${bx - 10} ${by - 14} ${bx - 11} ${by - 6}H${bx - 1.5}Z`, T2('#F3E6CC'), SW(T2('#CDBB9C'), 1));
    o += '</g>';
  }
  // horizon sheen + reflections under the islands
  o += `<rect x="0" y="${FAR_HORIZON}" width="${W}" height="2.5" fill="${TONE[w]('#FFFFFF')}" opacity="${w === 'rain' ? 0.25 : 0.55}"/>`;
  for (const [x0, x1] of [[450, 780], [770, 930]]) o += strokeP(`M${x0} ${hzY + 5}H${x1}M${x0 + 30} ${hzY + 10}H${x1 - 40}`, Tl(C.hillSh), 2, ' opacity="0.25"');
  // wave streaks (shorter and sparser near the horizon), whitecaps when breezy
  let st = '', caps = '';
  for (let i = 0; i < 90; i++) {
    const u = Math.pow(r(), 0.7), y = FAR_HORIZON + 8 + u * 96, x = r() * W, l = 8 + u * 34;
    st += wrap(x, l, xx => `M${f(xx - l / 2)} ${f(y)}h${f(l)}`);
    if (wx.caps && r() < 0.5 * wx.caps + 0.1 * (u > 0.4)) caps += wrap(x, 12, xx => `M${f(xx - 5 - u * 5)} ${f(y + 1)}l${f(4 + u * 4)} ${f(-3 - u * 2)}l${f(3 + u * 4)} ${f(3 + u * 2)}`);
  }
  o += strokeP(st, TONE[w]('#E9F7F7'), 1.8, ` opacity="${w === 'rain' ? 0.35 : 0.6}"`);
  if (caps) o += strokeP(caps, '#FFFFFF', 2.2, ' opacity="0.85"');
  // sunny/rainbow sun glints
  if (w === 'sunny' || w === 'rainbow') { let gl = ''; const rr = rng(4); for (let i = 0; i < 26; i++) { const x = rr() * W, y = FAR_HORIZON + 10 + rr() * 80; gl += wrap(x, 4, xx => `M${f(xx - 3)} ${f(y)}h6`); } o += strokeP(gl, '#FFFFFF', 2.4, ' opacity="0.8"'); }
  // rain: a soft mist veil over the far islands
  if (w === 'rain') { defs += lgr('mist', [[0, skyBot(w), 0], [0.6, skyBot(w), 0.45], [1, skyBot(w), 0.1]], VERT); o += `<rect x="0" y="180" width="${W}" height="${FAR_HORIZON + 12 - 180}" fill="url(#mist)"/>`; }
  return svg(W, 420, o, defs);
}

// ================= island_<w>.svg (0 0 1200 360) + island_glow.svg =================
const SHORE = waveY(SHORE_Y, [[2.5, 3, 0.4], [1.5, 7, 1.9]]);
// [x, base, height, lean, scale]
const PALMS_BACK = [[40, 284, 130, -0.1, 0.8], [282, 278, 120, 0.1, 0.8], [960, 282, 130, -0.08, 0.8], [1110, 280, 118, 0.12, 0.8]];
const PALMS_FRONT = [[110, 298, 165, 0.16, 0.95], [196, 300, 132, -0.18, 0.9], [356, 299, 112, -0.3, 0.85], [905, 300, 140, 0.24, 0.92], [1040, 299, 168, -0.1, 0.95], [1165, 300, 126, 0.2, 0.88]];
const HUTS = [[250, 291, 0.95], [1010, 292, 0.8]];
const JETTY = { x0: 470, x1: 740, lanterns: [518, 630, 722] };
function hut(T, x, b, s, lit, glows) {
  const w = 96 * s, h = 60 * s, x0 = x - w / 2, x1 = x + w / 2, top = b - h;
  let o = ell(x, b + 1, w * 0.6, 4 * s, '#000000', ' opacity="0.08"');
  // stilts
  for (const sx of [x0 + 8 * s, x1 - 8 * s]) o += `<rect x="${f(sx - 3 * s)}" y="${f(b - 10 * s)}" width="${f(6 * s)}" height="${f(11 * s)}" fill="${T(C.drift2)}"/>`;
  o += `<rect x="${f(x0)}" y="${f(top)}" width="${f(w)}" height="${f(h - 8 * s)}" rx="${f(3 * s)}" fill="${T(C.bamboo)}" stroke="${T(C.bambooLine)}" stroke-width="2"/>`;
  let bl = ''; for (let xx = x0 + 8 * s; xx < x1 - 2; xx += 8 * s) bl += `M${f(xx)} ${f(top + 3)}V${f(b - 10 * s)}`;
  o += strokeP(bl, T(C.bambooLine), 1.3, ' opacity="0.6"');
  o += `<rect x="${f(x1 - w * 0.22)}" y="${f(top + 1)}" width="${f(w * 0.22 - 1)}" height="${f(h - 10 * s)}" fill="${T(C.bambooLine)}" opacity="0.25"/>`;
  // porch plank
  o += `<rect x="${f(x0 - 6 * s)}" y="${f(b - 10 * s)}" width="${f(w + 12 * s)}" height="${f(4 * s)}" rx="1.5" fill="${T(C.drift)}" stroke="${T(C.drift2)}" stroke-width="1.2"/>`;
  // door + window
  o += P(`M${f(x - 30 * s)} ${f(b - 10 * s)}V${f(top + 18 * s)}H${f(x - 12 * s)}V${f(b - 10 * s)}Z`, T(C.door), SW(T('#5C3B24'), 1.4));
  const wx0 = x + 6 * s, wy0 = top + 14 * s, ww = 22 * s, wh = 18 * s;
  glows.push({ kind: 'win', x: wx0 + ww / 2, y: wy0 + wh / 2, w: ww, h: wh });
  o += `<rect x="${f(wx0)}" y="${f(wy0)}" width="${f(ww)}" height="${f(wh)}" rx="2" fill="${lit ? LIT.glass : T('#6E5A42')}" stroke="${T(C.bambooLine)}" stroke-width="2"/>`;
  if (lit) o += `<rect x="${f(wx0 + 4 * s)}" y="${f(wy0 + 4 * s)}" width="${f(ww - 8 * s)}" height="${f(wh - 8 * s)}" fill="${LIT.core}" opacity="0.8"/>`;
  o += strokeP(`M${f(wx0 + ww / 2)} ${f(wy0)}V${f(wy0 + wh)}`, lit ? LIT.bar : T(C.bambooLine), 1.6);
  // palm-leaf thatch roof (with a fringe)
  const eave = top + 4 * s, peak = top - 34 * s, ov = 14 * s;
  o += P(`M${f(x0 - ov)} ${f(eave + 4 * s)}Q${f(x - w * 0.2)} ${f(peak + 4 * s)} ${f(x)} ${f(peak)}Q${f(x + w * 0.2)} ${f(peak + 4 * s)} ${f(x1 + ov)} ${f(eave + 4 * s)}Z`, T(C.thatch), SW(T(C.thatchLine), 2.2));
  o += P(`M${f(x)} ${f(peak)}Q${f(x + w * 0.2)} ${f(peak + 4 * s)} ${f(x1 + ov)} ${f(eave + 4 * s)}H${f(x + 10 * s)}Z`, T(C.thatchSh), ' opacity="0.6"');
  let fr = ''; for (let xx = x0 - ov + 4; xx < x1 + ov - 2; xx += 6 * s) fr += `M${f(xx)} ${f(eave + 2 * s)}l${f(1.5 * s)} ${f(7 * s)}`;
  o += strokeP(fr, T(C.thatchLine), 1.8 * s);
  let tl = ''; for (const u of [0.3, 0.55, 0.78]) tl += `M${f(x - (w / 2 + ov) * u)} ${f(peak + (eave - peak) * u + 2)}Q${f(x)} ${f(peak + (eave - peak) * u * 0.7)} ${f(x + (w / 2 + ov) * u)} ${f(peak + (eave - peak) * u + 2)}`;
  o += strokeP(tl, T(C.thatchLine), 1.3, ' opacity="0.55"');
  return o;
}
function rocks(T, x, b, s, wx, seed) {
  const r = rng(seed); let o = '';
  const bs = [[-22, 0, 26, 20], [10, 2, 32, 26], [36, 4, 18, 13]];
  for (const [dx, dy, rx, ry] of bs) {
    const cx = x + dx * s, cy = b + dy * s, a = rx * s, bb = ry * s;
    const d = `M${f(cx - a)} ${f(cy)}C${f(cx - a)} ${f(cy - bb * 0.9)} ${f(cx - a * 0.4)} ${f(cy - bb * 1.05)} ${f(cx + a * 0.1)} ${f(cy - bb)}C${f(cx + a * 0.7)} ${f(cy - bb * 0.95)} ${f(cx + a)} ${f(cy - bb * 0.5)} ${f(cx + a)} ${f(cy)}Z`;
    o += P(d, T(C.rock), SW(T(C.rockLine), 2));
    o += P(`M${f(cx + a * 0.15)} ${f(cy - bb * 0.98)}C${f(cx + a * 0.7)} ${f(cy - bb * 0.9)} ${f(cx + a)} ${f(cy - bb * 0.5)} ${f(cx + a)} ${f(cy)}H${f(cx + a * 0.3)}Q${f(cx + a * 0.4)} ${f(cy - bb * 0.5)} ${f(cx + a * 0.15)} ${f(cy - bb * 0.98)}Z`, T(C.rock2), ' opacity="0.6"');
    o += P(`M${f(cx - a * 0.8)} ${f(cy - bb * 0.55)}Q${f(cx - a * 0.3)} ${f(cy - bb * 1.15)} ${f(cx + a * 0.3)} ${f(cy - bb * 0.92)}Q${f(cx - a * 0.1)} ${f(cy - bb * 0.7)} ${f(cx - a * 0.8)} ${f(cy - bb * 0.55)}Z`, T(C.moss));
    if (wx.wet) o += ell(cx - a * 0.35, cy - bb * 0.45, a * 0.22, bb * 0.08, '#FFFFFF', ` opacity="${0.35 + 0.3 * wx.wet}" transform="rotate(-20 ${f(cx - a * 0.35)} ${f(cy - bb * 0.45)})"`);
    else o += ell(cx - a * 0.4, cy - bb * 0.4, a * 0.16, bb * 0.07, '#FFFFFF', ' opacity="0.3"');
  }
  // foam around the foot
  o += strokeP(`M${f(x - 50 * s)} ${f(b + 2)}q${f(10 * s)} -4 ${f(20 * s)} 0t${f(20 * s)} 0t${f(20 * s)} 0t${f(20 * s)} 0t${f(20 * s)} 0`, T(C.foam), 2.6, ' opacity="0.85"');
  void r;
  return o;
}
function genIsland(w, glowOnly = false) {
  const wx = WX[w], T = tone(w), Th = tone(w, 0.16), Tb = tone(w, 0.08), lit = w === 'rain', glows = [];
  let defs = '', o = '';
  // shallows: fade in from the far sea colour, lighter turquoise towards the shore
  defs += lgr('sh', [[0, farSea(w, 362), 0], [0.24, farSea(w, 380), 1], [0.7, mixC(farSea(w, 410), TONE[w](C.shallow), 0.45)], [1, TONE[w](C.shallow)]], VERT);
  o += `<rect x="0" y="250" width="${W}" height="${f(SHORE_Y + 8 - 250)}" fill="url(#sh)"/>`;
  // shallow-water ripples + whitecaps
  let rip = '', caps = ''; const rr = rng(31);
  for (let i = 0; i < 46; i++) { const x = rr() * W, y = 278 + rr() * 18, l = 14 + rr() * 26; rip += wrap(x, l, xx => `M${f(xx - l / 2)} ${f(y)}q${f(l / 4)} -2.5 ${f(l / 2)} 0t${f(l / 2)} 0`); if (wx.caps && rr() < 0.55 * wx.caps) caps += wrap(x, 10, xx => `M${f(xx - 7)} ${f(y - 1)}l5 -4l5 4l4 -2`); }
  o += strokeP(rip, TONE[w]('#E6F7F4'), 1.8, ' opacity="0.7"');
  if (caps) o += strokeP(caps, '#FFFFFF', 2.4, ' opacity="0.9"');
  // hills (jungle-sage) behind the groves
  const hill = (x0, x1, px, py, sh) => {
    const d = `M${x0} ${SHORE_Y + 4}C${f(x0 + (px - x0) * 0.3)} ${f(SHORE_Y - 50)} ${f(px - (px - x0) * 0.45)} ${f(py)} ${px} ${py}C${f(px + (x1 - px) * 0.45)} ${f(py)} ${f(x1 - (x1 - px) * 0.3)} ${f(SHORE_Y - 46)} ${x1} ${SHORE_Y + 4}Z`;
    let s = P(d, Th(C.hill), SW(Th(C.hillSh), 2));
    s += P(`M${px} ${py}C${f(px + (x1 - px) * 0.45)} ${f(py)} ${f(x1 - (x1 - px) * 0.3)} ${f(SHORE_Y - 46)} ${x1} ${SHORE_Y + 4}H${f(px + (x1 - px) * 0.2)}C${f(px + (x1 - px) * 0.25)} ${f(py + 90)} ${f(px + 20)} ${f(py + 30)} ${px} ${py}Z`, Th(C.hillSh), ' opacity="0.55"');
    // canopy bumps along the ridge (soft jungle texture)
    const n = Math.round((x1 - x0) / 46); let bumps = '';
    for (let i = 1; i < n; i++) {
      const t = i / n, xx = x0 + (x1 - x0) * t, top = py + (SHORE_Y - py) * Math.pow(Math.abs(xx - px) / (xx < px ? px - x0 : x1 - px), 1.6) * 0.95;
      bumps += circ(xx, top + 16 + (i % 2) * 6, 17 + (i % 3) * 3, Th(C.hillHi), ' opacity="0.4"');
    }
    s += `<g>${bumps}</g>`;
    void sh;
    return s;
  };
  o += wrap(160, 240, xx => hill(xx - 180, xx + 230, xx, 176, 0)) + wrap(1040, 190, xx => hill(xx - 180, xx + 180, xx, 196, 1));
  o += wrap(1200, 60, xx => P(`M${xx - 60} ${SHORE_Y + 4}Q${xx - 20} ${SHORE_Y - 40} ${xx + 10} ${SHORE_Y - 42}Q${xx + 40} ${SHORE_Y - 40} ${xx + 60} ${SHORE_Y + 4}Z`, Th(C.hillSh)));
  // grassy bank at the groves' foot
  for (const [a, bnd] of [[0, 420], [840, 1200]]) o += P(poly([[a, SHORE_Y + 6], ...edgePts(x => SHORE_Y - 12 + 4 * Math.sin(x / 23) + 3 * Math.sin(x / 9), 10, a, bnd), [bnd, SHORE_Y + 6]]), Tb(C.bank));
  // back palms (slightly hazy) → huts → jetty → rocks → front palms
  for (const [x, b, h, l, s] of PALMS_BACK) o += wrap(x, h * 0.6, xx => palm(Th, xx, b, h, l, wx, s));
  for (const [x, b, s] of HUTS) o += hut(T, x, b, s, lit, glows);
  // jetty: side view, deck over the shallows, posts down into the water, a ramp to the shore
  {
    const { x0, x1 } = JETTY, dk = JETTY_DECK, dc = T(C.drift), d2 = T(C.drift2), d3 = T(C.drift3);
    let posts = '';
    for (let x = x0 + 6; x <= x1; x += 38) { posts += `<rect x="${x - 4}" y="${dk + 4}" width="8" height="${SHORE_Y - 6 - dk}" rx="2" fill="${d2}" stroke="${d3}" stroke-width="1.4"/>`; posts += ell(x, SHORE_Y - 4, 11, 2.4, TONE[w]('#E6F7F4'), ' opacity="0.8"'); }
    o += posts;
    o += P(`M${x0 - 34} ${SHORE_Y + 2}L${x0} ${dk + 2}H${x0 + 14}L${x0 - 18} ${SHORE_Y + 2}Z`, dc, SW(d3, 1.6));
    o += `<rect x="${x0}" y="${dk}" width="${x1 - x0}" height="9" rx="2" fill="${dc}" stroke="${d3}" stroke-width="1.8"/>`;
    let pl = ''; for (let x = x0 + 18; x < x1; x += 18) pl += `M${x} ${dk + 1}V${dk + 8}`;
    o += strokeP(pl, d2, 1.2, ' opacity="0.8"');
    o += `<rect x="${x0}" y="${dk + 6}" width="${x1 - x0}" height="3" fill="${d2}" opacity="0.6"/>`;
    // rope rail
    let rope = `M${x0 + 6} ${dk - 16}`; for (let x = x0 + 6; x < x1 - 30; x += 76) rope += `Q${x + 38} ${dk - 8} ${x + 76} ${dk - 16}`;
    for (let x = x0 + 6; x <= x1 - 20; x += 76) o += `<rect x="${x - 2.5}" y="${dk - 20}" width="5" height="20" rx="1.5" fill="${d2}"/>`;
    o += strokeP(rope, T('#C9B48A'), 1.8);
    // lantern posts (glow file: the lantern glass)
    for (const lx of JETTY.lanterns) {
      o += `<rect x="${lx - 3}" y="${dk - 46}" width="6" height="46" rx="2" fill="${d2}" stroke="${d3}" stroke-width="1.2"/>`;
      o += strokeP(`M${lx} ${dk - 44}h10v5`, d3, 2);
      o += `<rect x="${lx + 5}" y="${dk - 38}" width="10" height="13" rx="2.5" fill="${lit ? LIT.glass : T('#E9E2CF')}" stroke="${T('#8A6A3E')}" stroke-width="1.5"/>`;
      o += P(`M${lx + 4} ${dk - 38}h12l-2 -3h-8z`, T('#8A6A3E'));
      glows.push({ kind: 'lan', x: lx + 10, y: dk - 31.5 });
    }
    // bollard
    o += `<rect x="${x1 - 12}" y="${dk - 10}" width="9" height="10" rx="3" fill="${d2}" stroke="${d3}" stroke-width="1.2"/>`;
  }
  o += rocks(T, 405, SHORE_Y - 2, 0.85, wx, 1) + rocks(T, 860, SHORE_Y - 1, 0.75, wx, 2);
  for (const [x, b, h, l, s] of PALMS_FRONT) o += wrap(x, h * 0.62, xx => palm(T, xx, b, h, l, wx, s));
  // the shore: wet sand band + dry sand to the bottom (opaque from SHORE down)
  const shore = edgePts(SHORE, 10);
  const wetC = TONE[w](mixC(C.wetSand, C.sand2, 0.35 - 0.25 * wx.wet)), dryC = GROUND_OF(w)[0];
  defs += lgr('sd', [[0, wetC], [0.45, mixC(wetC, dryC, 0.6)], [1, dryC]], VERT);
  o += P(poly([[0, 361], ...shore, [W, 361]]), 'url(#sd)');
  // foam lines along the water's edge
  o += strokeP(line(edgePts(x => SHORE(x) - 1.5 + 1.2 * Math.sin(2 * Math.PI * 17 * x / W), 10)), TONE[w](C.foam), 3.4, ' opacity="0.95"');
  o += strokeP(line(edgePts(x => SHORE(x) + 7 + 2 * Math.sin(2 * Math.PI * 11 * x / W + 1), 10)), TONE[w](C.foam), 1.8, ' opacity="0.5"');
  if (wx.wet) o += strokeP(line(edgePts(x => SHORE(x) + 16 + 2 * Math.sin(2 * Math.PI * 7 * x / W + 2), 12)), '#FFFFFF', 1.6, ` opacity="${0.2 * wx.wet + 0.1}"`);
  if (!glowOnly) return svg(W, 360, o, defs);
  // glow-only file: lit windows + jetty lantern glass + soft halos; transparent elsewhere
  let g = '';
  for (const q of glows) g += circ(q.x, q.y, q.kind === 'win' ? 34 : 26, 'url(#wg)');
  for (const q of glows) {
    if (q.kind === 'win') g += `<rect x="${f(q.x - q.w / 2)}" y="${f(q.y - q.h / 2)}" width="${f(q.w)}" height="${f(q.h)}" rx="2" fill="${LIT.glass}"/><rect x="${f(q.x - q.w / 2 + 4)}" y="${f(q.y - q.h / 2 + 4)}" width="${f(q.w - 8)}" height="${f(q.h - 8)}" fill="${LIT.core}" opacity="0.85"/>` + strokeP(`M${f(q.x)} ${f(q.y - q.h / 2)}V${f(q.y + q.h / 2)}`, LIT.bar, 1.6);
    else g += `<rect x="${f(q.x - 5)}" y="${f(q.y - 6.5)}" width="10" height="13" rx="2.5" fill="${LIT.glass}"/>` + circ(q.x, q.y, 3, LIT.core);
  }
  return svg(W, 360, g, rg('wg', [[0, LIT.halo, 0.6], [0.4, LIT.halo, 0.22], [1, LIT.halo, 0]]));
}

// ================= beach_<w>.svg (0 0 1200 300) =================
// ground fill under the beach tile (renderer: gradient from hz to the bottom of the screen): [near shore, near viewer]
function GROUND_OF(w) { const wx = WX[w], damp = c => mixC(c, C.wetSand, 0.3 * wx.wet); return [TONE[w](damp(mixC(C.sand, C.sand2, 0.55))), TONE[w](damp(mixC(C.sand, C.sand2, 0.3)))]; }
function genBeach(w) {
  const wx = WX[w], T = tone(w), r = rng(23), G = GROUND_OF(w);
  const sandA = G[1], sandB = mixC(G[1], TONE[w](mixC(C.sand2, C.wetSand, 0.3 + 0.3 * wx.wet)), 0.5);
  let defs = lgr('fade', [[0, sandA, 0], [0.75, sandA, 1]], VERT) + lgr('sb', [[0, sandA], [0.55, sandA], [1, sandB]], VERT);
  let o = `<rect x="0" y="0" width="${W}" height="56" fill="url(#fade)"/><rect x="0" y="42" width="${W}" height="258" fill="url(#sb)"/>`;
  // very soft wind ripples in the sand (calm, low contrast)
  let rip = '';
  for (let i = 0; i < 30; i++) {
    const x = r() * W, y = 70 + r() * 210, l = 40 + r() * 70, a = 2 + r() * 2;
    rip += wrap(x, l, xx => `M${f(xx - l / 2)} ${f(y)}q${f(l / 4)} ${f(-a)} ${f(l / 2)} 0t${f(l / 2)} 0`);
  }
  o += strokeP(rip, T(C.sandLine), 1.6, ` opacity="${0.35 + 0.15 * wx.wet}"`);
  let hi = ''; for (let i = 0; i < 24; i++) { const x = r() * W, y = 72 + r() * 210, l = 30 + r() * 50; hi += wrap(x, l, xx => `M${f(xx - l / 2)} ${f(y + 2.5)}q${f(l / 4)} -2 ${f(l / 2)} 0`); }
  o += strokeP(hi, T(C.sandHi), 1.6, ' opacity="0.6"');
  // sand speckles
  let sp = ''; for (let i = 0; i < 120; i++) { const x = r() * W, y = 58 + r() * 238; sp += `M${f(x)} ${f(y)}h0.1`; }
  o += strokeP(sp, T(C.sandLine), 2.4, ' opacity="0.55"');
  // breezy: pale sand wisps streaming right
  if (wx.wind > 0.5) { let wi = ''; for (let i = 0; i < 16; i++) { const x = r() * W, y = 60 + r() * 220, l = 50 + r() * 60; wi += wrap(x, l, xx => `M${f(xx - l / 2)} ${f(y)}q${f(l * 0.5)} -5 ${f(l)} -3`); } o += strokeP(wi, T(C.sandHi), 2.2, ' opacity="0.75"'); }
  // puddles (rain: many grey-sky puddles; rainbow: a few with a rainbow reflection)
  if (wx.puddles) {
    const PUD = [[110, 165, 62, 9], [430, 236, 74, 10], [690, 150, 50, 7], [905, 262, 82, 11], [1110, 205, 56, 8], [300, 278, 46, 6], [600, 284, 40, 5]];
    const list = w === 'rain' ? PUD : [PUD[1], PUD[3], PUD[4]];
    list.forEach(([x, y, rx, ry], i) => {
      o += wrap(x, rx + 4, xx => {
        let s = ell(xx, y + 1.5, rx + 3, ry + 2, T(C.wetSand), ' opacity="0.75"');
        s += ell(xx, y, rx, ry, w === 'rain' ? mixC(SKY.rain[1], SKY.rain[0], 0.35) : mixC(SKY.rainbow[0], '#FFFFFF', 0.25));
        if (w === 'rainbow') { const cols = ['#F2B9B0', '#F6D4A8', '#F3EBB0', '#BFE0B8', '#B6D3EA', '#CBBFE3']; cols.forEach((c, k) => { s += strokeP(`M${f(xx - rx * 0.62)} ${f(y + ry * 0.55 - k * 1.6)}Q${f(xx)} ${f(y - ry * 0.75 - k * 1.6)} ${f(xx + rx * 0.62)} ${f(y + ry * 0.55 - k * 1.6)}`, c, 1.6, ' opacity="0.9"'); }); }
        s += strokeP(`M${f(xx - rx * 0.55)} ${f(y - ry * 0.35)}h${f(rx * 0.35)}M${f(xx + rx * 0.15)} ${f(y + ry * 0.2)}h${f(rx * 0.25)}`, '#FFFFFF', 1.8, ' opacity="0.8"');
        s += ell(xx, y, rx, ry, 'none', SW(T(C.sandLine), 1.4) + ' opacity="0.6"');
        return s;
      });
      void i;
    });
  }
  // rainbow/rain: wet shine streaks
  if (wx.wet) { let sh = ''; for (let i = 0; i < 18; i++) { const x = r() * W, y = 80 + r() * 200, l = 16 + r() * 30; sh += wrap(x, l, xx => `M${f(xx - l / 2)} ${f(y)}h${f(l)}`); } o += strokeP(sh, '#FFFFFF', 2, ` opacity="${0.25 + 0.25 * wx.wet}"`); }
  // shells + pebbles (mostly in the lower band; only a few tiny ones in the calm band)
  const shell = (x, y, s, k) => {
    const c = T(C.shell[k % 3]), ln = T(C.shellLine);
    if (k % 2 === 0) {   // scallop
      let d = `M${f(x)} ${f(y + 5 * s)}L${f(x - 9 * s)} ${f(y - 2 * s)}Q${f(x - 8 * s)} ${f(y - 9 * s)} ${f(x)} ${f(y - 9.5 * s)}Q${f(x + 8 * s)} ${f(y - 9 * s)} ${f(x + 9 * s)} ${f(y - 2 * s)}Z`;
      let s2 = P(d, c, SW(ln, 1.4)) + strokeP(`M${f(x)} ${f(y + 4 * s)}V${f(y - 8 * s)}M${f(x)} ${f(y + 4 * s)}L${f(x - 5 * s)} ${f(y - 7 * s)}M${f(x)} ${f(y + 4 * s)}L${f(x + 5 * s)} ${f(y - 7 * s)}`, ln, 1, ' opacity="0.7"');
      return s2 + `<rect x="${f(x - 3 * s)}" y="${f(y + 3.5 * s)}" width="${f(6 * s)}" height="${f(3 * s)}" rx="1" fill="${c}" stroke="${ln}" stroke-width="1"/>`;
    }
    // little spiral snail shell
    return ell(x, y, 8 * s, 5.5 * s, c, SW(ln, 1.4)) + strokeP(`M${f(x + 5 * s)} ${f(y)}A${f(5 * s)} ${f(3.6 * s)} 0 1 0 ${f(x - 1 * s)} ${f(y + 3 * s)}A${f(3 * s)} ${f(2 * s)} 0 1 1 ${f(x + 1 * s)} ${f(y - 1 * s)}`, ln, 1.1);
  };
  const SH = [[60, 262, 1.1], [235, 290, 0.9], [372, 252, 1], [540, 272, 1.2], [745, 296, 0.9], [830, 240, 1], [1012, 276, 1.15], [1165, 254, 0.9], [160, 120, 0.6], [640, 96, 0.55], [980, 140, 0.6]];
  SH.forEach(([x, y, s], i) => { o += wrap(x, 12 * s, xx => ell(xx, y + 5 * s, 9 * s, 2.5 * s, '#000000', ' opacity="0.06"') + shell(xx, y, s, i)); });
  let pb = ''; for (let i = 0; i < 26; i++) { const x = r() * W, y = 215 + r() * 80, rx = 2.5 + r() * 4, k = i % 3; pb += wrap(x, rx, xx => ell(xx, y, rx, rx * 0.7, T(C.pebble[k]), SW(T(C.rockLine), 0.8) + ' opacity="0.9"')); }
  o += pb;
  // beach-grass tufts along the very bottom and a few in the lower band (bend with the wind)
  const tuft = (x, y, s) => {
    let d = ''; const bend = 4 + wx.wind * 12 - wx.droop * 2;
    for (const [dx, hh, a] of [[-6, 20, -7], [-2, 28, -2], [2, 24, 4], [6, 17, 9], [0, 14, -10]]) d += `M${f(x + dx * s)} ${f(y)}q${f((a * 0.4 + bend * 0.5) * s)} ${f(-hh * 0.55 * s)} ${f((a + bend) * s)} ${f(-hh * s)}`;
    return strokeP(d, T(C.grass2), 3.4 * s) + strokeP(d, T(C.grass), 2 * s);
  };
  for (let i = 0; i < 12; i++) { const x = i * 100 + 30 + r() * 50, y = 296 + r() * 4; o += wrap(x, 22, xx => tuft(xx, y, 1 + r() * 0.3)); }
  for (const [x, y] of [[300, 232], [690, 222], [1060, 236], [480, 300], [880, 300]]) o += wrap(x, 20, xx => tuft(xx, y, 0.8));
  return svg(W, 300, o, defs);
}

// ================= props =================
function genChest() {      // 0 0 200 140, anchor (100,132), burst origin (100,62) = top of the coin heap
  const wd = '#B98250', wdSh = '#9A6A3E', wdL = '#6E4A28', br = '#D9B05A', brSh = '#B08A3E', brL = '#86672B';
  const gold = '#EEC65C', goldSh = '#D2A63E', goldL = '#A8822E', goldHi = '#FFF0B8';
  let o = ell(100, 132, 84, 7, '#000000', ' opacity="0.12"');
  // open lid tilted back (behind the heap): inside face visible
  o += P('M34 82L44 22Q100 8 156 22L166 82Z', wdSh, SW(wdL, 3.5));
  o += P('M42 78L50 30Q100 18 150 30L158 78Z', '#7E5534');
  for (const x of [72, 128]) o += P(`M${x - 6} 80L${x - 4 + (x - 100) * 0.12} 24L${x + 4 + (x - 100) * 0.12} 23L${x + 6} 80Z`, brSh, ' opacity="0.9"');
  o += P('M44 22Q100 8 156 22L157 28Q100 15 43 28Z', br, SW(brL, 1.6));
  // coin heap
  o += P('M36 86Q44 70 62 66Q80 56 100 56Q122 56 138 66Q156 70 164 86Z', goldSh, SW(goldL, 2.6));
  o += P('M44 84Q52 72 68 68Q84 60 100 60Q118 60 132 68Q148 72 156 84Z', gold);
  const coins = [[60, 74], [76, 66], [92, 62], [108, 61], [124, 66], [140, 74], [70, 80], [88, 74], [104, 70], [120, 74], [136, 80], [100, 66], [80, 82], [116, 82]];
  for (const [x, y] of coins) o += ell(x, y, 8, 4.2, gold, SW(goldL, 1.5)) + ell(x, y - 0.6, 5, 2.4, 'none', SW(goldSh, 1.1));
  // a few upright coins + a gem-free glint
  o += ell(84, 60, 4, 7, gold, SW(goldL, 1.5)) + ell(118, 60, 3.2, 6.5, goldSh, SW(goldL, 1.4));
  o += ell(92, 58, 6, 2, goldHi, ' opacity="0.9"') + ell(130, 68, 4, 1.4, goldHi, ' opacity="0.8"');
  // chest body (front face)
  o += P('M28 84H172V126Q172 131 167 131H33Q28 131 28 126Z', wd, SW(wdL, 3.5));
  o += P('M142 86H170V126Q170 129 166 129H142Z', wdSh, ' opacity="0.8"');
  o += strokeP('M32 99H168M32 114H168', wdSh, 1.8, ' opacity="0.8"');
  o += P('M28 84H172V92H28Z', mixC(wd, '#FFFFFF', 0.12), SW(wdL, 2.5));
  // brass bands + corners + lock plate
  for (const x of [56, 144]) o += `<rect x="${x - 7}" y="84" width="14" height="47" fill="${br}" stroke="${brL}" stroke-width="2"/>` + circ(x, 98, 2, brL) + circ(x, 120, 2, brL);
  o += P('M86 88H114V112Q100 120 86 112Z', br, SW(brL, 2.2)) + circ(100, 100, 4, '#5C4220') + P('M98 101H102L103 109H97Z', '#5C4220');
  o += ell(92, 92, 4, 1.6, '#FFF1C4', ' opacity="0.8"');
  o += ell(44, 90, 10, 2, '#FFFFFF', ' opacity="0.25"');
  return svg(200, 140, o);
}
function genBench() {      // 0 0 360 90, anchor (180,84): a driftwood log bench on two stones
  const wd = '#D9B48A', wdSh = '#BC946A', wdL = '#8A6844', wdHi = '#EBD2B0', ring = '#E9CFA6';
  let o = ell(180, 84, 168, 6, '#000000', ' opacity="0.12"');
  // stones
  for (const x of [80, 280]) o += P(`M${x - 30} 86Q${x - 32} 60 ${x - 8} 56Q${x + 20} 52 ${x + 30} 66Q${x + 36} 82 ${x + 28} 86Z`, '#B8B2A6', SW('#7E786A', 3)) + P(`M${x + 6} 57Q${x + 22} 56 ${x + 30} 66Q${x + 36} 82 ${x + 28} 86H${x + 8}Q${x + 14} 70 ${x + 6} 57Z`, '#9E978A', ' opacity="0.7"') + P(`M${x - 24} 64Q${x - 10} 54 ${x + 8} 57Q${x - 6} 62 ${x - 24} 64Z`, '#A9C08A');
  // log (slightly curvy driftwood), bark grain, knots, a stub branch
  const log = 'M30 30Q100 22 180 24Q262 22 330 30Q346 34 346 46Q346 60 330 62Q262 68 180 66Q100 68 30 62Q14 58 14 46Q14 34 30 30Z';
  o += P(log, wd, SW(wdL, 4));
  o += P('M30 52Q100 58 180 56Q262 58 334 52Q344 50 345 46Q346 60 330 62Q262 68 180 66Q100 68 30 62Q16 58 15 48Z', wdSh, ' opacity="0.8"');
  o += strokeP('M44 34Q120 28 200 30T320 34M50 42Q130 38 220 40T314 44M64 50Q150 48 240 50', wdHi, 2.4, ' opacity="0.8"');
  o += strokeP('M90 56Q150 60 210 58M240 58Q280 60 310 56', wdL, 1.6, ' opacity="0.5"');
  o += ell(126, 44, 7, 4, wdSh, SW(wdL, 1.6)) + ell(126, 44, 3, 1.6, wdL) + ell(250, 40, 5, 3, wdSh, SW(wdL, 1.4));
  // cut end rings (right)
  o += ell(336, 46, 10, 15, ring, SW(wdL, 3)) + ell(336, 46, 6, 9.5, 'none', SW(wdSh, 1.4)) + ell(336, 46, 2.6, 4, 'none', SW(wdSh, 1.2));
  // stub branch on the back
  o += P('M210 26Q214 10 228 6Q234 6 232 12Q222 16 222 26Z', wd, SW(wdL, 2.6));
  return svg(360, 90, o);
}
function genShip(lit) {    // 0 0 260 200: a small wooden pirate ship moored in the shallows (NO skull); waterline y≈182
  const hull = '#B98250', hullSh = '#94653C', hullL = '#5E3F24', hullHi = '#D7A877', trim = '#E9D2A6', sail = '#FBF0D8', sailSh = '#EADBBC', sailL = '#BFA882', patch = '#E7D4B0';
  const defs = lit ? rg('sg', [[0, LIT.halo, 0.75], [0.5, LIT.halo, 0.25], [1, LIT.halo, 0]]) : '';
  let o = '';
  // water patch the ship floats in
  o += ell(130, 186, 128, 12, '#A3DDDC', ' opacity="0.9"') + ell(130, 184, 112, 7, '#C6ECE8', ' opacity="0.8"');
  // masts + yard
  o += `<rect x="124" y="14" width="7" height="160" rx="2" fill="${hullSh}" stroke="${hullL}" stroke-width="1.8"/>`;
  o += `<rect x="186" y="66" width="5" height="100" rx="2" fill="${hullSh}" stroke="${hullL}" stroke-width="1.5"/>`;
  o += strokeP('M82 30H174M92 96H164', hullL, 4);
  // main square sail (bellied, cream, two patches)
  o += P('M86 32Q128 26 170 32Q178 62 166 94Q128 100 90 94Q78 62 86 32Z', sail, SW(sailL, 2.6));
  o += P('M140 30Q160 30 170 32Q178 62 166 94Q154 96 142 97Q152 64 140 30Z', sailSh, ' opacity="0.8"');
  o += `<rect x="100" y="46" width="16" height="13" rx="1.5" fill="${patch}" stroke="${sailL}" stroke-width="1.3" stroke-dasharray="3 2" transform="rotate(-6 108 52)"/>`;
  o += `<rect x="138" y="68" width="13" height="11" rx="1.5" fill="${patch}" stroke="${sailL}" stroke-width="1.3" stroke-dasharray="3 2" transform="rotate(5 144 74)"/>`;
  o += strokeP('M92 62Q128 68 166 62', sailL, 1.2, ' opacity="0.5"');
  // small rear sail + jib
  o += P('M192 70Q222 96 226 150H193Z', sail, SW(sailL, 2.2)) + P('M206 100Q222 120 226 150H210Z', sailSh, ' opacity="0.7"');
  o += P('M120 104L60 150H120Z', sail, SW(sailL, 2.2)) + strokeP('M128 20L36 140', hullL, 1.4, ' opacity="0.8"');
  // pennant (teal-grey)
  o += P('M131 14L162 20L131 27Z', '#86AFAB', SW('#5E8783', 1.5)) + circ(127.5, 13, 4, trim, SW(hullL, 1.4));
  // hull
  o += P('M18 140H234Q240 140 238 146L222 178Q216 184 206 184H58Q46 184 40 176L16 148Q14 140 18 140Z', hull, SW(hullL, 3.5));
  o += P('M20 160H236L222 178Q216 184 206 184H58Q46 184 40 176Z', hullSh, ' opacity="0.75"');
  o += P('M10 128H66L64 140H18Z', hull, SW(hullL, 3)) + P('M196 130H244L238 142H196Z', hull, SW(hullL, 3));   // raised bow + stern decks
  o += strokeP('M18 140H236', trim, 4) + strokeP('M24 166H230', hullHi, 2, ' opacity="0.6"');
  let pl = ''; for (const y of [150, 172]) pl += `M${y === 150 ? 22 : 44} ${y}H${y === 150 ? 234 : 220}`;
  o += strokeP(pl, hullL, 1.4, ' opacity="0.5"');
  // railing posts
  let rl = ''; for (let x = 74; x <= 190; x += 14) rl += `M${x} 140V128`;
  o += strokeP(rl, hullL, 2.4) + strokeP('M70 128H194', hullHi, 3);
  // portholes
  for (const x of [72, 102, 132, 162, 192]) {
    if (lit) o += circ(x, 156, 14, 'url(#sg)');
    o += circ(x, 156, 6.5, lit ? LIT.glass : '#6E5A42', SW('#D9B05A', 2.4));
    if (lit) o += circ(x, 156, 3.2, LIT.core, ' opacity="0.9"'); else o += circ(x - 2, 154, 1.6, '#FFFFFF', ' opacity="0.5"');
  }
  // stern lantern
  o += strokeP('M240 128V112h-6', hullL, 2);
  if (lit) o += circ(234, 120, 26, 'url(#sg)');
  o += `<rect x="229" y="113" width="10" height="13" rx="2.5" fill="${lit ? LIT.glass : '#E9E2CF'}" stroke="#86672B" stroke-width="1.5"/>` + P('M228 113h12l-2 -3h-8z', '#86672B');
  if (lit) o += circ(234, 119.5, 3, LIT.core);
  // anchor rope + bow ripples
  o += strokeP('M22 138Q12 160 16 184', '#C9B48A', 1.8);
  o += strokeP('M30 190q10 -4 20 0t20 0M196 190q10 -4 20 0t20 0', '#F5FBF7', 2.4, ' opacity="0.9"');
  return svg(260, 200, o, defs);
}
function genLantern(on) {  // 0 0 48 120: driftwood post (base y 118) with a ship lantern hanging from an arm; glass centre (31, 34)
  const defs = on ? rg('lh', [[0, '#FFE6A8', 0.8], [0.5, '#FFDB8F', 0.3], [1, '#FFDB8F', 0]]) + rg('lgl', [[0, '#FFF8E2'], [0.6, '#FFE4A6'], [1, '#F6C77E']], ' cx="0.45" cy="0.45" r="0.6"') : '';
  let o = '';
  if (on) o += circ(31, 36, 17, 'url(#lh)');
  o += P('M10 118Q8 70 12 18Q16 14 20 18Q22 70 22 118Z', '#C9A57A', SW('#7E5E3C', 2));
  o += P('M17 22Q20 70 20 116H22Q22 70 20 18Z', '#A8865E', ' opacity="0.8"');
  o += strokeP('M13 40Q15 60 13 80M15 92Q16 102 15 112', '#9E7C55', 1.2, ' opacity="0.7"');
  o += strokeP('M15 20Q24 15 34 17V22', '#6E4A28', 2.6);
  // lantern: cap, cage, glass, base
  o += P('M24 26H38L35 22H27Z', '#8A6A3E', SW('#5C4220', 1.2)) + circ(31, 21, 2.2, '#8A6A3E');
  o += `<rect x="25" y="26" width="12" height="16" rx="3" fill="${on ? 'url(#lgl)' : '#E6E0CF'}" stroke="#86672B" stroke-width="1.8"/>`;
  o += strokeP('M31 26V42', '#86672B', 1.4, ' opacity="0.8"');
  if (on) o += circ(31, 34, 3.4, '#FFFBEE', ' opacity="0.95"');
  o += P('M24 42H38L36 46H26Z', '#8A6A3E', SW('#5C4220', 1.2));
  o += ell(28, 30, 1.6, 3, '#FFFFFF', ' opacity="0.7"');
  o += ell(16, 118, 12, 2.5, '#000000', ' opacity="0.1"');
  return svg(48, 120, o, defs);
}
function genRainbow() {    // 0 0 1200 520: pastel arc, centre (600, 560), ends fade into the sea
  const cols = ['#F2A9A4', '#F6C69A', '#F3E2A0', '#B9DDB0', '#A9CDE6', '#B4B4E2', '#CDB2DF'];
  const defs = lgr('rf', [[0, '#FFFFFF', 1], [0.55, '#FFFFFF', 1], [1, '#FFFFFF', 0]], VERT) + '<mask id="rm"><rect x="0" y="0" width="1200" height="520" fill="url(#rf)"/></mask>' +
    '<filter id="rb" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="2.5"/></filter>';
  // elliptical arc (flatter than a semicircle): outer rx 580, ry 520, centre (600, 548)
  const RX = 580, RY = 520, bw = 20;
  let g = '';
  cols.forEach((c, i) => { const rx = RX - i * bw, ry = RY - i * bw; g += `<path d="M${600 - rx} 548A${rx} ${ry} 0 0 1 ${600 + rx} 548" fill="none" stroke="${c}" stroke-width="${bw + 1}"/>`; });
  g += `<path d="M${600 - RX - 12} 548A${RX + 12} ${RY + 12} 0 0 1 ${600 + RX + 12} 548" fill="none" stroke="#FFFFFF" stroke-width="7" opacity="0.4"/>`;
  return svg(1200, 520, `<g mask="url(#rm)" opacity="0.78"><g filter="url(#rb)">${g}</g></g>`, defs);
}
function genSun() {
  const defs = rg('glow', [[0, '#FFF3C8', 0.9], [0.45, '#FFEBB0', 0.45], [1, '#FFEBB0', 0]]) + rg('disc', [[0, '#FFF9DC'], [0.7, '#FFE9A8'], [1, '#F7D584']], ' cx="0.4" cy="0.38" r="0.65"');
  let o = circ(100, 100, 100, 'url(#glow)');
  let rays = ''; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + Math.PI / 12, r0 = 64, r1 = i % 2 ? 78 : 88; rays += `M${f(100 + Math.cos(a) * r0)} ${f(100 + Math.sin(a) * r0)}L${f(100 + Math.cos(a) * r1)} ${f(100 + Math.sin(a) * r1)}`; }
  o += strokeP(rays, '#FFE8A8', 11, ' opacity="0.9"');
  o += circ(100, 100, 55, '#EFCB78') + circ(100, 100, 51, 'url(#disc)');
  o += ell(82, 78, 14, 8, '#FFFEF4', ' opacity="0.85" transform="rotate(-30 82 78)"');
  o += strokeP('M80 98Q86 92 92 98M108 98Q114 92 120 98', '#B98A4A', 3.4) + strokeP('M88 112Q100 122 112 112', '#B98A4A', 3.4);
  o += ell(76, 110, 6, 3.5, '#F6B8A0', ' opacity="0.7"') + ell(124, 110, 6, 3.5, '#F6B8A0', ' opacity="0.7"');
  return svg(200, 200, o, defs);
}
const cp = (x, y, r) => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 1 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 1 ${f(-2 * r)} 0Z`;
function genCloud(puffs, bottom, CL) {
  const left = puffs.reduce((m, p) => (p[0] - p[2] < m[0] - m[2] ? p : m)), right = puffs.reduce((m, p) => (p[0] + p[2] > m[0] + m[2] ? p : m));
  const hb = 36, x0 = left[0] - left[2] * 0.55, x1 = right[0] + right[2] * 0.55;
  const d = puffs.map(([x, y, r]) => cp(x, y, r)).join('') + `M${f(x0 + hb / 2)} ${f(bottom - hb)}H${f(x1 - hb / 2)}a${hb / 2} ${hb / 2} 0 0 1 0 ${hb}H${f(x0 + hb / 2)}a${hb / 2} ${hb / 2} 0 0 1 0 ${-hb}Z`;
  let o = `<clipPath id="cc"><path d="${d}"/></clipPath>`;
  o += `<path d="${d}" fill="${CL.sh2}" stroke="${CL.rim}" stroke-width="3" stroke-linejoin="round"/>`;
  o += `<g clip-path="url(#cc)"><path d="${d}" fill="${CL.sh}" transform="translate(0 -6)"/><path d="${d}" fill="${CL.base}" transform="translate(0 -13)"/></g>`;
  o += strokeP(`M${f(puffs[1][0] - 18)} ${f(puffs[1][1] - 8)}q10 -8 22 -4`, CL.hi, 4, ' opacity="0.9"');
  return svg(320, 170, o);
}
const CLW = { base: '#FFFFFF', sh: '#F3F6F8', sh2: '#E6ECF0', rim: '#D9E1E7', hi: '#FFFFFF' };
const CLR = { base: '#C7CDD4', sh: '#B5BDC6', sh2: '#A3ACB7', rim: '#949EAA', hi: '#D8DDE2' };
const genClouds = () => ({
  cloud_a: genCloud([[70, 108, 34], [124, 82, 46], [186, 74, 52], [242, 100, 38], [160, 114, 36]], 150, CLW),
  cloud_b: genCloud([[56, 118, 26], [98, 100, 36], [150, 98, 40], [204, 104, 32], [254, 118, 24]], 148, CLW),
  cloud_c: genCloud([[84, 104, 38], [142, 70, 56], [204, 86, 44], [248, 112, 30], [130, 116, 34]], 152, CLW),
  cloud_rain: genCloud([[54, 112, 34], [104, 82, 48], [166, 66, 58], [228, 84, 46], [272, 112, 32], [160, 116, 40]], 152, CLR),
});

// ================= particles (0 0 32 32, centred) =================
function genParticles() {
  const p = {};
  const S = (body, defs) => svg(32, 32, body, defs);
  p.mote = S(circ(16, 16, 13, 'url(#mt)') + circ(16, 16, 3.6, '#FFFDF4'), rg('mt', [[0, '#FFF6E2', 0.9], [0.45, '#FFF1DA', 0.4], [1, '#FFF1DA', 0]]));
  p.sparkle = S(`${P('M16 1Q17.6 14.4 31 16Q17.6 17.6 16 31Q14.4 17.6 1 16Q14.4 14.4 16 1Z', '#F2F2F2')}${P('M16 7Q16.9 15.1 25 16Q16.9 16.9 16 25Q15.1 16.9 7 16Q15.1 15.1 16 7Z', '#FFFFFF')}`);
  p.bubble = S(circ(16, 16, 13, 'url(#bb)', SW('#E3F1F4', 1.6)) + P('M8 13A9 9 0 0 1 14 7.5', 'none', ' stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round"') + circ(21, 22, 1.8, '#FFFFFF', ' opacity="0.8"'),
    rg('bb', [[0, '#FFFFFF', 0.05], [0.75, '#E6F5F6', 0.25], [1, '#DDEFF2', 0.6]]));
  // sage palm leaflet
  p.leaf = S(P('M4 24Q8 10 26 5Q24 20 8 27Z', '#A3C283', SW('#6E9A57', 1.6)) + strokeP('M6 25Q14 15 25 6', '#6E9A57', 1.3) + P('M6 25Q14 15 25 6Q22 19 8 27Z', '#88AD6A', ' opacity="0.6"'));
  // 2–3 sand grains
  p.sand = S(ell(10, 18, 3.6, 3, '#E9CF94', SW('#C9A86A', 1)) + ell(20, 12, 3, 2.5, '#F2DDAA', SW('#C9A86A', 1)) + ell(22, 22, 2.4, 2, '#DCC082', SW('#B8975A', 0.9)));
  // tall pale raindrop streak
  p.drop = S(P('M16 1Q18 14 18.6 24Q18.6 30 16 30Q13.4 30 13.4 24Q14 14 16 1Z', '#EAF3FA', ' opacity="0.95"') + P('M16 4Q16.8 16 17 25', 'none', ' stroke="#FFFFFF" stroke-width="1.2" stroke-linecap="round"') + P('M13.4 24Q13.4 30 16 30Q18.6 30 18.6 24', 'none', ' stroke="#B9D3E6" stroke-width="1"'));
  // little crown splash ring
  p.splash = S(ell(16, 25, 12, 4, 'none', ' stroke="#E8F3FA" stroke-width="2.2"') + ell(16, 25, 6, 2, 'none', ' stroke="#FFFFFF" stroke-width="1.4" opacity="0.8"') +
    strokeP('M7 22L4 14M11 20L10 10M16 19.5V8M21 20L22 10M25 22L28 14', '#EEF6FB', 2) + circ(4, 12, 1.6, '#FFFFFF') + circ(10, 8, 1.6, '#FFFFFF') + circ(16, 6, 1.8, '#FFFFFF') + circ(22, 8, 1.6, '#FFFFFF') + circ(28, 12, 1.6, '#FFFFFF'));
  p.firefly = S(circ(16, 16, 15, 'url(#ff)') + circ(16, 16, 3.4, '#FFF8DA'), rg('ff', [[0, '#FFE9A6', 0.95], [0.35, '#FFDF8E', 0.45], [1, '#FFD27A', 0]]));
  const sp = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 6.4 : 14; sp.push([16 + Math.cos(a) * r, 17 + Math.sin(a) * r]); }
  p.star = S(`<path d="${poly(sp)}" fill="#EDEDED" stroke="#EDEDED" stroke-width="3" stroke-linejoin="round"/>` + `<path d="${poly(sp.map(([x, y]) => [16 + (x - 16) * 0.55, 17 + (y - 17) * 0.55]))}" fill="#FFFFFF"/>`);
  p.puff = S(`${circ(11, 18, 8, 'url(#pf)')}${circ(19, 14, 10, 'url(#pf)')}${circ(21, 21, 7, 'url(#pf)')}`, rg('pf', [[0, '#FFFFFF', 0.95], [0.7, '#F7F4EE', 0.8], [1, '#EEE8DE', 0]]));
  // gold coin, front view, with a rim
  p.coin = S(circ(16, 16, 13.5, '#E6B84A', SW('#9E7624', 1.8)) + circ(16, 16, 10, '#F2C95E', SW('#C1932F', 1.4)) + P('M13 10.5H19L17.4 21.5H14.6Z', '#D8A940', ' opacity="0.9"') + ell(11.5, 11, 3, 1.8, '#FFF1BE', ' opacity="0.9" transform="rotate(-40 11.5 11)"'));
  // white faceted gem (tinted by code)
  p.gem = S(P('M8 9H24L29 15L16 29L3 15Z', '#F4F4F4', SW('#BDBDBD', 1.4)) + P('M8 9L11.5 15H20.5L24 9Z', '#FFFFFF') + P('M3 15H11.5L16 29Z', '#E2E2E2') + P('M29 15H20.5L16 29Z', '#D3D3D3') + P('M11.5 15H20.5L16 29Z', '#ECECEC') + strokeP('M3 15H29M11.5 15L16 9M20.5 15L16 9', '#CFCFCF', 0.9) + P('M10 11L12 13L14 11Z', '#FFFFFF'));
  p.confetti_a = S(`<g transform="rotate(20 16 16)"><rect x="8" y="11" width="16" height="10" rx="2.5" fill="#FFFFFF"/><rect x="8" y="16.5" width="16" height="4.5" rx="2" fill="#D9D9D9"/></g>`);
  p.confetti_b = S(`${strokeP('M5 20Q9 10 13 18T21 16T27 10', '#DADADA', 4.4)}${strokeP('M5 19.4Q9 9.4 13 17.4T21 15.4T27 9.4', '#FFFFFF', 2.6)}`);
  return p;
}

const GROUND = Object.fromEntries(WEATHERS.map(w => [w, GROUND_OF(w)]));

// ---------------- write ----------------
const TIMES_OLD = ['morning', 'noon', 'sunset', 'night'];
const OLD = [...TIMES_OLD.flatMap(t => ['far_' + t, 'village_' + t, 'street_' + t]), 'village_glow', 'fountain', 'candy_shop', 'candy_shop_night', 'lamp', 'lamp_on', 'moon'];
const OLD_P = ['crumb', 'sprinkle', 'petal', 'snow'];
function build() {
  const env = { ...genClouds(), sun: genSun(), rainbow: genRainbow(), chest: genChest(), bench: genBench(), ship: genShip(false), ship_lit: genShip(true),
    lantern: genLantern(false), lantern_on: genLantern(true), island_glow: genIsland('rain', true) };
  for (const w of WEATHERS) { env['far_' + w] = genFar(w); env['island_' + w] = genIsland(w); env['beach_' + w] = genBeach(w); }
  return { env, particles: genParticles() };
}
if (require.main === module) {
  const { env, particles } = build();
  const envD = path.join(A, 'env'), parD = path.join(A, 'particles');
  fs.mkdirSync(envD, { recursive: true }); fs.mkdirSync(parD, { recursive: true });
  for (const k of OLD) fs.rmSync(path.join(envD, k + '.svg'), { force: true });
  for (const k of OLD_P) fs.rmSync(path.join(parD, k + '.svg'), { force: true });
  for (const [k, v] of Object.entries(env)) fs.writeFileSync(path.join(envD, k + '.svg'), v);
  for (const [k, v] of Object.entries(particles)) fs.writeFileSync(path.join(parD, k + '.svg'), v);
  let bad = 0;
  for (const [k, v] of [...Object.entries(env).map(([k, v]) => ['env/' + k, v]), ...Object.entries(particles).map(([k, v]) => ['particles/' + k, v])]) {
    const kb = Buffer.byteLength(v) / 1024, blur = (v.match(/feGaussianBlur/g) || []).length;
    const m = v.match(/width="(\d+)" height="(\d+)" viewBox="0 0 (\d+) (\d+)"/), okBox = m && m[1] === m[3] && m[2] === m[4];
    const forb = /<text|<script|href=|@import|font|NaN|undefined/.test(v) || blur > 1;
    if (forb || !okBox || kb > 160) bad++;
    console.log(`${k.padEnd(24)} ${kb.toFixed(1)} KB${kb > 160 ? '  TOO BIG' : ''}${forb ? '  FORBIDDEN' : ''}${okBox ? '' : '  BAD VIEWBOX'}`);
  }
  if (bad) { console.error(bad, 'file(s) failed checks'); process.exit(1); }
}
module.exports = { C, TONE, SKY, GROUND, WEATHERS, FAR_HORIZON, SHORE_Y, JETTY_DECK, build };
