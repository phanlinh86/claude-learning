// Mimo's Oasis Tower: calm pastel DESERT OASIS environment + particle art generator (100 % original, procedurally laid out
// flat-cartoon SVGs).                                                                                    (DESIGN §3, §4.3)
// Writes game/assets/default/env/{far,mid,ground}_{morning,noon,sunset,night}.svg, palm, rock (flat sandstone rock),
// cloud_ride, sun, moon, cloud_a..c  and  game/assets/default/particles/{sparkle, dew, pollen (sand glint), petal,
// leaf (palm leaflet), fluff (sand wisp), firefly, puff (sand puff), dust (sand grain), confetti_a, confetti_b, star,
// butterfly}.svg ; deletes the farm-only files (beam, trolley, windmill_sails).
// Usage: node tools/art_env.js        Preview scenes + seam proof: node tools/env_scenes.js
//
// Tiling: every object that may cross the left/right edge of a tileable file is drawn again at x±W (wrap()); edge curves
// are sums of sines / |sines| with whole-number periods over W, so the left and right edges match exactly.
// Moods share ONE layout per layer; colours are mapped per mood by tone(): morning = soft peach haze, noon = base,
// sunset = warm apricot wash + rim light on the RIGHT sides + long shadows to the LEFT, night = deep blue-violet, low
// contrast, warm lit windows + a lantern (#FFD98A) and a few baked fireflies.
// Colour rule (DESIGN §3): calm pastel, fills HSV saturation ≤ 0.45 (checked + printed below; the warm window/lantern glow
// and the firefly cores are the only exceptions); sand is pale cream-beige, never answer yellow/orange.
// The mid layer's sand bottom = GROUNDFILL[mood] = the ground layer's top colour, so mid → ground has no visible seam and
// the renderer fills any gap below the mid tile with GROUNDFILL[mood]; FARFILL[mood] = the far layer's bottom colour.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const W = 1200;
const TAU = Math.PI * 2;
const MOODS = ['morning', 'noon', 'sunset', 'night'];
const f = n => (Math.round(n * 10) / 10).toString();

// ---------------- helpers ----------------
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const P = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const C = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${extra}/>`;
const E = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${extra}/>`;
const R = (x, y, w, h, fill, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}"${extra}/>`;
const S = (d, col, w, extra = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const OL = (col, w) => ` stroke="${col}" stroke-width="${f(w)}" stroke-linejoin="round" stroke-linecap="round"`;
const poly = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z';
const line = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L');
function svg(w, h, body, defs = '', comment = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${comment ? `<!-- ${comment} -->` : ''}${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
}
function wrap(x, half, fn) { let o = fn(x); if (x + half > W) o += fn(x - W); if (x - half < 0) o += fn(x + W); return o; }
const stops = s => s.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a !== 1 ? ` stop-opacity="${a}"` : ''}/>`).join('');
const RG = (id, s, extra = '') => `<radialGradient id="${id}"${extra}>${stops(s)}</radialGradient>`;
const LG = (id, s, extra = ' x1="0" y1="0" x2="0" y2="1"') => `<linearGradient id="${id}"${extra}>${stops(s)}</linearGradient>`;
const hex = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
const mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase();
const dk = (c, k = 0.3) => mix(c, '#3A2C30', k);
const lt = (c, k = 0.3) => mix(c, '#FFFDF6', k);
const hsvSat = h => { const c = hex(h), mx = Math.max(...c), mn = Math.min(...c); return mx ? (mx - mn) / mx : 0; };
/** periodic edge: smooth sines [a, k, p] + pointed dune crests [c, k, p] (|sin| → cusp on top) */
const ridge = (x, base, comps, cusps = []) => comps.reduce((y, [a, k, p]) => y + a * Math.sin(TAU * k * x / W + p), base)
  + cusps.reduce((y, [a, k, p]) => y + a * (Math.abs(Math.sin(Math.PI * k * x / W + p)) - 0.64), 0);
function bandPath(yf, bottom, step = 6) {
  const pts = []; for (let x = -20; x <= W + 20; x += step) pts.push([x, yf(x)]);
  return 'M-20 ' + f(bottom) + 'L' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L') + `L${W + 20} ${f(bottom)}Z`;
}
/** lee-side shade of a dune row: a crescent under the ridge where it slopes down towards `side` (+1 right, −1 left) */
function leePath(yf, depth, side, step = 6) {
  const top = [], bot = [];
  for (let x = -20; x <= W + 20; x += step) {
    const y = yf(x), sl = (yf(x + 2) - yf(x - 2)) / 4 * side, d = depth * Math.max(0, Math.min(1, sl * 3.2));
    top.push([x, y + 0.6]); bot.push([x, y + 0.6 + d]);
  }
  return 'M' + top.map(p => f(p[0]) + ' ' + f(p[1])).join('L') + 'L' + bot.reverse().map(p => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z';
}
const edgeLine = (yf, dy = 1.2, step = 6) => { const p = []; for (let x = -20; x <= W + 20; x += step) p.push([x, yf(x) + dy]); return line(p); };

// ---------------- moods ----------------
const SKY = { morning: ['#AEDCF2', '#FCE9D2'], noon: ['#8CCBF0', '#E9F6FA'], sunset: ['#F5A47C', '#FCE0A8'], night: ['#1E2A52', '#4A5A8C'] };
// tone(): every base (noon) colour is pulled towards the mood colour
const MT = { morning: ['#FFE6D4', 0.14], noon: ['#FFFFFF', 0], sunset: ['#E9A08A', 0.24], night: ['#262A64', 0.58] };
// night: colours are re-mapped through a deep blue-violet luminance ramp (keeps 22 % of the day hue) → low contrast
const NIGHT_RAMP = ['#1E2452', '#98A0D6'];
const lum = c => { const [r, g, b] = hex(c); return (0.3 * r + 0.59 * g + 0.11 * b) / 255; };
const tone = (m, c, extra = 0) => m === 'night' ? mix(mix(mix(NIGHT_RAMP[0], NIGHT_RAMP[1], lum(c) * 0.8), c, 0.22), NIGHT_RAMP[0], extra)
  : mix(c, MT[m][0], Math.min(0.92, MT[m][1] + extra));
const HAZE = { morning: '#F6E4D6', noon: '#E4EEF0', sunset: '#F8D2B4', night: '#3E4A7C' };
const GLOW = '#FFD98A';
const lit = m => m === 'sunset' || m === 'night';
const RIM = { morning: '#FFF1DE', noon: '#FFFFFF', sunset: '#FFDDB0', night: '#8C97C8' };
// shadow direction: morning sun low-LEFT → shadows to the right; sunset low-RIGHT → long shadows to the left
const SHADOW = { morning: [0.9, 0.16], noon: [0, 0.18], sunset: [-1.8, 0.24], night: [0, 0.12] };
const shadowCol = m => m === 'night' ? '#141A3A' : m === 'sunset' ? '#7A5060' : '#8A6A50';
const LEE = { morning: 1, noon: 1, sunset: -1, night: 1 };   // which dune slopes are in shade (sun left → right slopes)

// sand (DESIGN §3): pale #F0DFBA / #E3CB98 — never answer yellow/orange
const SAND = '#F0DFBA', SAND_D = '#E3CB98';
const GROUNDFILL = Object.fromEntries(MOODS.map(m => [m, tone(m, SAND)]));
const FARBASE = ['#EAD8BE', '#EBD5B0', '#E8D0A4'];
const farCol = (m, row) => mix(tone(m, FARBASE[row]), HAZE[m], [0.5, 0.34, 0.2][row]);
const FARFILL = Object.fromEntries(MOODS.map(m => [m, farCol(m, 2)]));

// ---------------- shared oasis bits ----------------
function longShadow(m, x, by, w, h = 8) { // soft ground shadow; sunset stretches it far to the left
  const [dx, a] = SHADOW[m]; const len = w * (1 + Math.abs(dx));
  return E(x + dx * w * 0.6, by + 2, len, h, shadowCol(m), ` opacity="${a}"`);
}
function windowGlow(m, x, y, r) { return lit(m) ? C(x, y, r, 'url(#wglow)', m === 'night' ? '' : ' opacity="0.6"') : ''; }
function archWin(m, x, y, w, h, trim) { // arched window; glows warm at sunset / night
  const glass = lit(m) ? GLOW : tone(m, '#8F7C80');
  const d = `M${f(x)} ${f(y + h)}V${f(y + w / 2)}A${f(w / 2)} ${f(w / 2)} 0 0 1 ${f(x + w)} ${f(y + w / 2)}V${f(y + h)}Z`;
  return windowGlow(m, x + w / 2, y + h / 2, w * 1.8) + P(d, glass, OL(trim, 2.6));
}
const rim = (m, d, w = 3) => m === 'sunset' ? S(d, RIM.sunset, w, ' opacity="0.85"') : '';

/** a date palm: trunk curving from base (bx,by) to crown (cx,cy); sc = scale (1 = palm.svg); box = [x0,y0,x1,y1] keeps
 *  the fronds inside; coco = coconut list; m = mood (palm.svg uses noon = base colours) */
function palmTree(m, bx, by, cx, cy, sc, opt = {}) {
  const box = opt.box || [-1e9, -1e9, 1e9, 1e9], seed = opt.seed || 1, r = rng(seed);
  const hz = c => opt.haze ? mix(c, HAZE[m], opt.haze) : c;
  const bark = hz(tone(m, '#C8A983')), barkD = hz(tone(m, '#A58764')), barkO = hz(dk(tone(m, '#8E7256'), 0.25));
  const leaf = hz(tone(m, '#9DB77E')), leafD = hz(tone(m, '#7F9A64')), leafO = hz(dk(leafD, 0.38)), leafL = lt(leaf, 0.32);
  let s = opt.noShadow ? '' : longShadow(m, bx + 6 * sc, by, 34 * sc, 6 * sc);
  // trunk (quadratic bezier, tapering), outlined, with chevron bark rings
  const k1 = [bx + (cx - bx) * 0.05, cy + (by - cy) * 0.42];
  const B = t => [(1 - t) * (1 - t) * bx + 2 * (1 - t) * t * k1[0] + t * t * cx, (1 - t) * (1 - t) * by + 2 * (1 - t) * t * k1[1] + t * t * cy];
  const Nn = t => { const a = B(Math.max(0, t - 0.01)), b = B(Math.min(1, t + 0.01)); const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); return [-dy / l, dx / l]; };
  const wid = t => (15 - 7 * t) * sc;
  const L = [], Rt = []; for (let i = 0; i <= 24; i++) { const t = i / 24 * 0.97, p = B(t), n = Nn(t), w = wid(t) * (i === 0 ? 1.25 : 1); L.push([p[0] + n[0] * w, p[1] + n[1] * w]); Rt.push([p[0] - n[0] * w, p[1] - n[1] * w]); }
  s += P(poly([...L, ...Rt.reverse()]), bark, OL(barkO, 3.2 * Math.max(0.6, sc)));
  Rt.reverse();
  // shade on the lower/right side of the trunk
  s += P(poly([...L.map((p, i) => { const q = B(i / 24 * 0.97); return [q[0] * 0.55 + p[0] * 0.45, q[1] * 0.55 + p[1] * 0.45]; }), ...L.slice().reverse()]), barkD, ' opacity="0.7"');
  let rings = ''; for (let i = 1; i < 22; i++) { const t = i / 23 * 0.95, p = B(t), n = Nn(t), w = wid(t) * 0.92, a = B(t + 0.012); const dd = [a[0] - p[0], a[1] - p[1]]; rings += `M${f(p[0] + n[0] * w)} ${f(p[1] + n[1] * w)}L${f(p[0] - dd[0] * 1.6)} ${f(p[1] - dd[1] * 1.6)}L${f(p[0] - n[0] * w)} ${f(p[1] - n[1] * w)}`; }
  s += S(rings, barkO, 1.6 * Math.max(0.6, sc), ' opacity="0.55"');
  s += S(line(Rt.slice(3, 20).map(p => [p[0] + 3 * sc, p[1]])), lt(bark, 0.45), 2.2 * sc, ` opacity="${m === 'night' ? 0.2 : 0.55}"`);
  if (m === 'sunset') s += S(line(L.slice(2, 22)), RIM.sunset, 2.4 * sc, ' opacity="0.8"');
  // fronds: [angle deg (0 = right, + = down), length, back?]
  const FR = opt.fronds || [[-165, 1.0, 1], [-30, 0.95, 1], [150, 0.85, 1], [25, 0.8, 1], [-118, 0.8, 0], [-66, 0.8, 0], [-150, 1.05, 0], [-10, 1.0, 0], [172, 0.95, 0], [8, 0.9, 0]];
  const frond = (a, len, back) => {
    const ar = a * Math.PI / 180, dir = [Math.cos(ar), Math.sin(ar)];
    let Lf = len * 120 * sc;
    const make = Lf => {
      const droop = Lf * (0.5 + 0.2 * Math.max(0, -dir[1]));
      const p0 = [cx, cy], p1 = [cx + dir[0] * Lf * 0.55, cy + dir[1] * Lf * 0.55 - Lf * 0.08], p2 = [cx + dir[0] * Lf, cy + dir[1] * Lf + droop];
      const q = t => [(1 - t) * (1 - t) * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0], (1 - t) * (1 - t) * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]];
      const N = 14, up = [], dn = [], mid = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N, p = q(t), a2 = q(Math.min(1, t + 0.02)), b2 = q(Math.max(0, t - 0.02)), dx = a2[0] - b2[0], dy = a2[1] - b2[1], l = Math.hypot(dx, dy) || 1;
        const nx = -dy / l, ny = dx / l, w0 = 20 * sc * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.05)), 0.75) * (t < 0.08 ? t / 0.08 : 1);
        const w = w0 * (i % 2 ? 1 : 0.6) + 0.4;   // zig-zag → leaflets
        const tip = 7 * sc * (i % 2 ? 1 : 0);      // leaflets point towards the tip
        up.push([p[0] + nx * w + dx / l * tip, p[1] + ny * w + dy / l * tip]); dn.push([p[0] - nx * w + dx / l * tip, p[1] - ny * w + dy / l * tip]); mid.push(p);
      }
      return { up, dn, mid };
    };
    let g = make(Lf);
    for (let it = 0; it < 30; it++) { const all = [...g.up, ...g.dn]; if (all.every(([x, y]) => x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3])) break; Lf *= 0.94; g = make(Lf); }
    const col = back ? leafD : leaf;
    let o = P(poly([...g.up, ...g.dn.reverse()]), col, OL(leafO, 2.2 * Math.max(0.6, sc)));
    o += S(line(g.mid), back ? dk(leafD, 0.2) : leafD, 2.4 * Math.max(0.6, sc));
    if (!back && m !== 'night') o += S(line(g.mid.slice(2, 9).map(([x, y], i) => [x * 0.6 + g.up[i + 2][0] * 0.4, y * 0.6 + g.up[i + 2][1] * 0.4])), leafL, 2 * sc, ' opacity="0.6"');
    if (!back && m === 'sunset' && dir[0] > 0) o += S(line(g.up.filter((_, i) => i % 2)), RIM.sunset, 1.6 * sc, ' opacity="0.7"');
    return o;
  };
  void r;
  s += FR.filter(q => q[2]).map(q => frond(...q)).join('');
  // crown boss
  s += C(cx, cy + 4 * sc, 13 * sc, barkD, OL(barkO, 2.4 * Math.max(0.6, sc)));
  if (opt.dates) for (const [dx, dy] of opt.dates) { // little hanging date clusters (muted amber-brown)
    const dc = tone(m, '#B49478'); s += S(`M${f(cx)} ${f(cy + 6 * sc)}Q${f(cx + dx * 0.5)} ${f(cy + dy * 0.4)} ${f(cx + dx)} ${f(cy + dy)}`, tone(m, '#C4A880'), 1.6 * sc);
    for (let i = 0; i < 6; i++) s += C(cx + dx + (i % 3 - 1) * 4 * sc, cy + dy + 3 * sc + Math.floor(i / 3) * 4 * sc, 2.8 * sc, dc, OL(dk(dc, 0.3), 0.8));
  }
  s += FR.filter(q => !q[2]).map(q => frond(...q)).join('');
  if (opt.coco) for (const [x, y, rr] of opt.coco) { // coconuts hanging just below the crown
    s += S(`M${f(cx)} ${f(cy + 6)}L${f(x)} ${f(y - rr * 0.7)}`, '#7E6A48', 3);
    s += C(x, y, rr, '#8A5A34', OL('#5A3A22', 3)) + P(`M${f(x + rr * 0.1)} ${f(y + rr * 0.95)}A${f(rr)} ${f(rr)} 0 0 0 ${f(x + rr * 0.95)} ${f(y + rr * 0.1)}A${f(rr * 0.8)} ${f(rr * 0.8)} 0 0 1 ${f(x + rr * 0.1)} ${f(y + rr * 0.95)}Z`, '#6E4628', ' opacity="0.8"');
    s += S(`M${f(x - rr * 0.6)} ${f(y - rr * 0.1)}q${f(rr * 0.3)} ${f(-rr * 0.2)} ${f(rr * 0.5)} ${f(-rr * 0.05)}M${f(x - rr * 0.2)} ${f(y + rr * 0.45)}q${f(rr * 0.3)} ${f(-rr * 0.15)} ${f(rr * 0.6)} ${f(0)}`, '#A97A50', 1.4);
    s += C(x - rr * 0.18, y - rr * 0.42, 1.6, '#3E2616') + C(x + rr * 0.18, y - rr * 0.46, 1.6, '#3E2616') + C(x, y - rr * 0.18, 1.6, '#3E2616');
    s += E(x - rr * 0.45, y - rr * 0.45, rr * 0.28, rr * 0.16, '#D2A57A', ` opacity="0.8" transform="rotate(-35 ${f(x - rr * 0.45)} ${f(y - rr * 0.45)})"`);
  }
  return s;
}

function domeHouse(m, x, by, w, h, opt = {}) { // low clay house; opt.dome = dome radius (0 = flat roof with parapet)
  const wall = tone(m, opt.col || '#E4BFA6'), wallD = dk(wall, 0.14), ol = dk(wall, 0.42), wl = lt(wall, 0.3);
  const trim = tone(m, '#F4E6D6');
  const x0 = x - w / 2, ty = by - h;
  let s = longShadow(m, x, by, w * 0.55, 7);
  s += P(`M${f(x0)} ${f(by)}V${f(ty + 6)}Q${f(x0)} ${f(ty)} ${f(x0 + 6)} ${f(ty)}H${f(x0 + w - 6)}Q${f(x0 + w)} ${f(ty)} ${f(x0 + w)} ${f(ty + 6)}V${f(by)}Z`, wall, OL(ol, 3));
  s += R(x0 + w * 0.7, ty + 3, w * 0.3 - 2, h - 4, wallD, ' opacity="0.5"');
  s += R(x0 + 4, ty + 4, 6, h - 10, wl, ' rx="3" opacity="0.6"');
  if (opt.dome) {
    const dr = opt.dome, dc = tone(m, opt.domeCol || '#EBD3BF'), dx = x + (opt.domeX || 0);
    s += R(dx - dr - 3, ty - 6, dr * 2 + 6, 8, wall, OL(ol, 2.4) + ' rx="3"');
    s += P(`M${f(dx - dr)} ${f(ty - 5)}A${f(dr)} ${f(dr * 0.95)} 0 0 1 ${f(dx + dr)} ${f(ty - 5)}Z`, dc, OL(dk(dc, 0.42), 3));
    s += P(`M${f(dx + dr * 0.2)} ${f(ty - 5 - dr * 0.92)}A${f(dr)} ${f(dr * 0.95)} 0 0 1 ${f(dx + dr)} ${f(ty - 5)}H${f(dx + dr * 0.45)}Z`, dk(dc, 0.14), ' opacity="0.5"');
    s += S(`M${f(dx - dr * 0.7)} ${f(ty - 10)}A${f(dr * 0.8)} ${f(dr * 0.8)} 0 0 1 ${f(dx - dr * 0.15)} ${f(ty - 4 - dr * 0.85)}`, '#FFFFFF', 2.6, ` opacity="${m === 'night' ? 0.15 : 0.55}"`);
    s += C(dx, ty - 7 - dr * 0.95, 3.4, dc, OL(dk(dc, 0.42), 1.8));
    s += rim(m, `M${f(dx + dr * 0.5)} ${f(ty - 5 - dr * 0.82)}A${f(dr)} ${f(dr * 0.95)} 0 0 1 ${f(dx + dr)} ${f(ty - 6)}`, 3);
  } else {
    s += R(x0 - 3, ty - 7, w + 6, 9, wall, OL(ol, 2.4) + ' rx="3"');
    for (let xx = x0 + 8; xx < x0 + w - 6; xx += 16) s += R(xx, ty - 13, 8, 7, wall, OL(ol, 2) + ' rx="2"');   // little crenellations
  }
  // door + windows
  const dw = opt.door || 18, ddx = x + (opt.doorX || 0) - dw / 2, dh = Math.min(h * 0.62, 34);
  const door = m === 'night' ? mix(tone(m, '#9C7A6A'), GLOW, 0.3) : tone(m, '#A9836F');
  s += P(`M${f(ddx)} ${f(by)}V${f(by - dh + dw / 2)}A${f(dw / 2)} ${f(dw / 2)} 0 0 1 ${f(ddx + dw)} ${f(by - dh + dw / 2)}V${f(by)}Z`, door, OL(dk(door, 0.4), 2.4));
  for (const wx of opt.wins || []) s += archWin(m, x + wx - 6, ty + h * 0.28, 12, 16, trim);
  s += rim(m, `M${f(x0 + w)} ${f(ty + 4)}V${f(by - 2)}`, 3);
  return s;
}
function tent(m, x, by) { // a wide low striped tent (muted stripes), scalloped front valance, warm opening
  const a = tone(m, '#DDB7A8'), b = tone(m, '#F3E6D2'), c = tone(m, '#B8C2B0'), ol = dk(tone(m, '#B99484'), 0.35);
  const w = 150, h = 62, x0 = x - w / 2, x1 = x + w / 2, ty = by - h;
  let s = longShadow(m, x, by, w * 0.55, 8);
  const body = `M${f(x0 - 8)} ${f(by)}L${f(x0 + 10)} ${f(ty + 18)}Q${f(x - 30)} ${f(ty + 6)} ${f(x)} ${f(ty)}Q${f(x + 30)} ${f(ty + 6)} ${f(x1 - 10)} ${f(ty + 18)}L${f(x1 + 8)} ${f(by)}Z`;
  s += `<clipPath id="tc${Math.round(x)}"><path d="${body}"/></clipPath>`;
  s += P(body, b, OL(ol, 3));
  let st = ''; const cols = [a, b, c, b]; for (let i = 0; i < 12; i++) { const sx = x0 - 8 + i * 14; st += P(poly([[sx, by], [x + (sx + 7 - x) * 0.6, ty - 4], [x + (sx + 7 + 14 - x) * 0.6, ty - 4], [sx + 14, by]]), cols[i % 4]); }
  s += `<g clip-path="url(#tc${Math.round(x)})">${st}${R(x0 + w * 0.6, ty, w * 0.5, h, dk(a, 0.2), ' opacity="0.22"')}</g>`;
  s += P(body, 'none', OL(ol, 3));
  // opening
  const ow = 34, oy = by - 40, glow = m === 'night' || m === 'sunset';
  if (glow) s += C(x, by - 18, 40, 'url(#wglow)');
  s += P(`M${f(x - ow / 2)} ${f(by)}L${f(x - 6)} ${f(oy)}H${f(x + 6)}L${f(x + ow / 2)} ${f(by)}Z`, glow ? mix(GLOW, '#F2D2A8', 0.3) : tone(m, '#8E7466'), OL(ol, 2.4));
  s += P(`M${f(x - 6)} ${f(oy)}L${f(x - ow / 2 - 12)} ${f(by - 6)}L${f(x - ow / 2 - 2)} ${f(by)}Z`, a, OL(ol, 2));   // tied-back flap
  // valance scallops
  let v = ''; for (let xx = x0 + 14; xx < x1 - 14; xx += 16) v += `M${f(xx)} ${f(ty + 16 + Math.abs(xx - x) * 0.04)}q8 9 16 0`;
  s += S(v, ol, 2.2, ' opacity="0.7"');
  // poles and ropes
  s += S(`M${f(x)} ${f(ty)}V${f(ty - 12)}M${f(x0 + 10)} ${f(ty + 18)}L${f(x0 - 22)} ${f(by - 2)}M${f(x1 - 10)} ${f(ty + 18)}L${f(x1 + 22)} ${f(by - 2)}`, tone(m, '#9C8268'), 1.8);
  s += C(x, ty - 13, 3, tone(m, '#C8A67A'));
  s += rim(m, `M${f(x)} ${f(ty)}Q${f(x + 30)} ${f(ty + 6)} ${f(x1 - 10)} ${f(ty + 18)}L${f(x1 + 8)} ${f(by)}`, 3);
  return s;
}
function lantern(m, x, by) { // a post with a hanging lantern; glows at sunset / night
  const post = tone(m, '#A88B6C'), ol = dk(post, 0.4), on = lit(m);
  let s = longShadow(m, x, by, 8, 3);
  s += S(`M${f(x)} ${f(by)}V${f(by - 74)}H${f(x + 18)}`, ol, 6) + S(`M${f(x)} ${f(by)}V${f(by - 74)}H${f(x + 18)}`, post, 3.4);
  if (on) s += C(x + 18, by - 56, 34, 'url(#wglow)');
  const lc = tone(m, '#9C8E86');
  s += S(`M${f(x + 18)} ${f(by - 74)}V${f(by - 68)}`, ol, 1.6);
  s += P(`M${f(x + 12)} ${f(by - 64)}H${f(x + 24)}L${f(x + 26)} ${f(by - 50)}Q${f(x + 18)} ${f(by - 44)} ${f(x + 10)} ${f(by - 50)}Z`, on ? GLOW : tone(m, '#E9DCC8'), OL(lc, 2));
  s += P(`M${f(x + 11)} ${f(by - 64)}L${f(x + 18)} ${f(by - 70)}L${f(x + 25)} ${f(by - 64)}Z`, lc);
  return s;
}
function well(m, x, by) { // round stone well with a little wooden frame + bucket
  const st = tone(m, '#DCC6A4'), stD = dk(st, 0.16), ol = dk(st, 0.45), wood = tone(m, '#B99A78'), woodO = dk(wood, 0.4);
  let s = longShadow(m, x, by, 34, 6);
  s += S(`M${f(x - 26)} ${f(by - 30)}V${f(by - 78)}M${f(x + 26)} ${f(by - 30)}V${f(by - 78)}`, woodO, 7) + S(`M${f(x - 26)} ${f(by - 30)}V${f(by - 78)}M${f(x + 26)} ${f(by - 30)}V${f(by - 78)}`, wood, 4);
  s += P(`M${f(x - 38)} ${f(by - 74)}L${f(x)} ${f(by - 96)}L${f(x + 38)} ${f(by - 74)}Z`, tone(m, '#C9A69A'), OL(dk(tone(m, '#C9A69A'), 0.4), 2.6));
  s += S(`M${f(x - 26)} ${f(by - 64)}H${f(x + 26)}`, woodO, 3) + S(`M${f(x)} ${f(by - 64)}V${f(by - 46)}`, tone(m, '#8E7A62'), 1.4);
  s += P(`M${f(x - 6)} ${f(by - 46)}H${f(x + 6)}L${f(x + 5)} ${f(by - 38)}H${f(x - 5)}Z`, tone(m, '#A9A6A0'), OL(dk(tone(m, '#A9A6A0'), 0.4), 1.6));
  s += P(`M${f(x - 30)} ${f(by - 32)}V${f(by - 4)}Q${f(x)} ${f(by + 6)} ${f(x + 30)} ${f(by - 4)}V${f(by - 32)}Z`, st, OL(ol, 3));
  s += E(x, by - 32, 30, 7, lt(st, 0.2), OL(ol, 2.6)) + E(x, by - 32, 22, 4, tone(m, '#8EA6A6'));
  let br = ''; for (const yy of [-22, -12]) br += `M${f(x - 30)} ${f(by + yy)}Q${f(x)} ${f(by + yy + 8)} ${f(x + 30)} ${f(by + yy)}`;
  for (const [xx, y0] of [[-16, -32], [8, -32], [-4, -22], [18, -22], [-20, -12], [4, -12]]) br += `M${f(x + xx)} ${f(by + y0 + 4)}v8`;
  s += S(br, stD, 1.6, ' opacity="0.7"');
  s += P(`M${f(x + 16)} ${f(by - 30)}V${f(by - 3)}Q${f(x + 24)} ${f(by)} ${f(x + 30)} ${f(by - 4)}V${f(by - 32)}Z`, stD, ' opacity="0.4"');
  s += rim(m, `M${f(x + 30)} ${f(by - 30)}V${f(by - 5)}`, 3);
  return s;
}
function pool(m, x, y) { // turquoise-pale oasis pool with a sand rim, reeds at both ends
  const water = tone(m, '#A9D9D2'), rimC = tone(m, '#E3CFA8'), ol = dk(rimC, 0.32);
  let s = E(x, y, 128, 22, rimC, OL(ol, 2.4)) + E(x, y + 2, 118, 17, water);
  s += E(x, y + 6, 100, 9, dk(water, 0.08), ' opacity="0.5"');
  s += E(x - 24, y - 4, 74, 4, lt(water, 0.55), ` opacity="${m === 'night' ? 0.25 : 0.8}"`);
  s += S(`M${f(x + 20)} ${f(y + 4)}h40M${f(x - 70)} ${f(y + 8)}h28`, lt(water, 0.6), 2, ' opacity="0.7"');
  if (m === 'sunset') s += E(x + 40, y + 4, 46, 3, RIM.sunset, ' opacity="0.75"');
  if (m === 'night') s += E(x + 30, y + 3, 26, 2.6, '#E6E9F7', ' opacity="0.45"');
  const rd = tone(m, '#A7B98A'), cat = tone(m, '#B0927A');
  for (const [rx, dir] of [[x - 120, -1], [x + 114, 1]]) {
    let d = ''; for (let i = 0; i < 6; i++) { const bx = rx + i * 4 * dir, h = 26 + ((i * 7) % 5) * 5; d += `M${f(bx)} ${f(y + 6)}Q${f(bx + dir * 2)} ${f(y - h * 0.5)} ${f(bx + dir * (3 + i))} ${f(y - h)}`; }
    s += S(d, dk(rd, 0.3), 3.6) + S(d, rd, 2.2);
    s += E(rx + dir * 6, y - 30, 2.6, 7, cat) + E(rx + dir * 17, y - 34, 2.6, 7, cat);
  }
  // two lily pads + a pale bloom
  const pad = tone(m, '#A9C291');
  s += P(`M${f(x + 54)} ${f(y + 6)}a12 4.5 0 1 1 1 0.1l-1 -4Z`, pad, OL(dk(pad, 0.3), 1.3)) + P(`M${f(x - 44)} ${f(y + 9)}a9 3.4 0 1 1 1 0.1l-1 -3Z`, pad, OL(dk(pad, 0.3), 1.3));
  s += C(x + 60, y + 2, 3, tone(m, '#F6D6D2'));
  return s;
}
function shrub(m, x, by, w, seedN, col = '#AFC093') {
  const c = tone(m, col), ol = dk(c, 0.32), r = rng(seedN);
  const n = Math.max(3, Math.round(w / 14));
  const bl = []; for (let i = 0; i < n; i++) { const t = i / (n - 1); bl.push([x - w / 2 + t * w, by - 8 - Math.sin(t * Math.PI) * w * 0.16 - r() * 5, 10 + Math.sin(t * Math.PI) * w * 0.12 + r() * 3]); }
  let s = longShadow(m, x, by, w * 0.4, 4);
  s += bl.map(([a, b, rr]) => C(a, b, rr + 2.4, ol)).join('') + bl.map(([a, b, rr]) => C(a, b, rr, c)).join('');
  s += bl.filter((_, i) => i % 2 === 0).map(([a, b, rr]) => C(a - rr * 0.3, b - rr * 0.35, rr * 0.35, lt(c, 0.3), ' opacity="0.7"')).join('');
  return s + R(x - w / 2 - 6, by - 8, w + 12, 8, c);
}
function cactus(m, x, by, h) { // a small round-armed cactus (muted sage), never answer green
  const c = tone(m, '#A9BF98'), ol = dk(c, 0.4), hi = lt(c, 0.35);
  let s = longShadow(m, x, by, 12, 4);
  const arm = (sx, dir, y0, hh) => S(`M${f(sx)} ${f(by - y0)}h${f(dir * 10)}v${f(-hh)}`, ol, 11) + S(`M${f(sx)} ${f(by - y0)}h${f(dir * 10)}v${f(-hh)}`, c, 6.5);
  s += arm(x, -1, h * 0.4, h * 0.3) + arm(x, 1, h * 0.55, h * 0.25);
  s += P(`M${f(x - 8)} ${f(by)}V${f(by - h + 8)}A8 8 0 0 1 ${f(x + 8)} ${f(by - h + 8)}V${f(by)}Z`, c, OL(ol, 2.6));
  s += S(`M${f(x - 3)} ${f(by - 4)}V${f(by - h + 8)}`, hi, 1.8, ` opacity="${m === 'night' ? 0.3 : 0.8}"`);
  s += C(x, by - h - 1, 3, tone(m, '#F2C9BC'));
  return s;
}
function tuft(m, x, y, sc = 1, col) { // a few dry desert grass blades
  const c = col || tone(m, '#B9B48A');
  return S(`M${f(x - 6 * sc)} ${f(y)}Q${f(x - 6 * sc)} ${f(y - 7 * sc)} ${f(x - 11 * sc)} ${f(y - 11 * sc)}M${f(x)} ${f(y)}Q${f(x)} ${f(y - 9 * sc)} ${f(x + 1 * sc)} ${f(y - 15 * sc)}M${f(x + 6 * sc)} ${f(y)}Q${f(x + 6 * sc)} ${f(y - 7 * sc)} ${f(x + 11 * sc)} ${f(y - 10 * sc)}`, c, 2 * Math.max(0.8, sc));
}
function pebble(m, x, y, r, rot) {
  const c = tone(m, '#D9C7AA'), ol = dk(c, 0.32);
  return E(x, y, r * 1.3, r * 0.8, c, OL(ol, 1.5) + ` transform="rotate(${f(rot)} ${f(x)} ${f(y)})"`) + E(x - r * 0.35, y - r * 0.3, r * 0.45, r * 0.22, '#FFFFFF', ` opacity="${m === 'night' ? 0.2 : 0.6}"`);
}
function firefly(x, y, r) { return C(x, y, r * 3.2, 'url(#ffglow)') + C(x, y, r, '#FFF3B8'); }
function camelSil(x, y, s, col, rider) { // tiny caravan camel silhouette, walking left→right, feet at y
  let o = S(`M${f(x - 6 * s)} ${f(y)}l${f(1 * s)} ${f(-9 * s)}M${f(x - 2 * s)} ${f(y)}l${f(-1 * s)} ${f(-9 * s)}M${f(x + 5 * s)} ${f(y)}l${f(1 * s)} ${f(-9 * s)}M${f(x + 9 * s)} ${f(y)}l${f(-1 * s)} ${f(-9 * s)}`, col, 1.6 * s);
  o += E(x + 1.5 * s, y - 11 * s, 9 * s, 4 * s, col) + C(x + 1 * s, y - 14 * s, 4.5 * s, col);
  o += S(`M${f(x + 9 * s)} ${f(y - 12 * s)}q${f(3 * s)} ${f(-2 * s)} ${f(4 * s)} ${f(-8 * s)}`, col, 2.4 * s) + E(x + 15 * s, y - 20 * s, 3 * s, 1.8 * s, col);
  if (rider) o += C(x + 1 * s, y - 21 * s, 2.4 * s, col) + P(`M${f(x - 2 * s)} ${f(y - 15 * s)}L${f(x + 1 * s)} ${f(y - 20 * s)}L${f(x + 4 * s)} ${f(y - 15 * s)}Z`, col);
  return o;
}

// ---------------- FAR (0 0 1200 420) ----------------
const FAR_ROWS = [
  [262, [[10, 1, 0.3], [6, 2, 1.0]], [[16, 3, 0.4], [8, 5, 1.7]]],
  [300, [[9, 1, 2.1], [5, 3, 0.2]], [[18, 2, 1.1], [9, 4, 0.3]]],
  [340, [[7, 2, 1.5], [4, 3, 0.4]], [[14, 3, 2.0], [6, 6, 0.9]]],
];
const farY = (row, x) => ridge(x, FAR_ROWS[row][0], FAR_ROWS[row][1], FAR_ROWS[row][2]);
function mesa(m, x, by, w, h, col) {
  const tw = w * 0.62, top = by - h, ol = dk(col, 0.14);
  let s = P(`M${f(x - w / 2)} ${f(by)}L${f(x - tw / 2 - 6)} ${f(top + 14)}Q${f(x - tw / 2)} ${f(top)} ${f(x - tw / 2 + 10)} ${f(top)}H${f(x + tw / 2 - 10)}Q${f(x + tw / 2)} ${f(top)} ${f(x + tw / 2 + 6)} ${f(top + 14)}L${f(x + w / 2)} ${f(by)}Z`, col);
  const sh = LEE[m] > 0 ? [[x + tw * 0.15, top + 2], [x + tw / 2 - 8, top + 2], [x + tw / 2 + 6, top + 14], [x + w / 2, by], [x + w * 0.1, by]] : [[x - tw * 0.15, top + 2], [x - tw / 2 + 8, top + 2], [x - tw / 2 - 6, top + 14], [x - w / 2, by], [x - w * 0.1, by]];
  s += P(poly(sh), ol, ' opacity="0.45"');
  let st = ''; for (const k of [0.32, 0.55]) { const y = top + h * k, ww = tw / 2 + (w - tw) / 2 * k + 4; st += `M${f(x - ww + 8)} ${f(y)}H${f(x + ww - 8)}`; }
  s += S(st, ol, 2, ' opacity="0.5"');
  s += S(`M${f(x - tw / 2 + 8)} ${f(top + 1.5)}H${f(x + tw / 2 - 8)}`, lt(col, m === 'night' ? 0.08 : 0.4), 2.2, ' opacity="0.8"');
  if (m === 'sunset') s += S(`M${f(x + tw / 2 - 6)} ${f(top + 2)}Q${f(x + tw / 2 + 2)} ${f(top + 4)} ${f(x + tw / 2 + 6)} ${f(top + 14)}L${f(x + w / 2 - 4)} ${f(by - 6)}`, RIM.sunset, 2.6, ' opacity="0.7"');
  return s;
}
function far(m) {
  const defs = RG('wglow', [[0, GLOW, 0.75], [1, GLOW, 0]]);
  let s = '';
  // distant mesas behind the dunes
  const mc = mix(tone(m, '#DDB9A6'), HAZE[m], 0.5), mc2 = mix(tone(m, '#D9BBA2'), HAZE[m], 0.58);
  s += wrap(180, 150, x => mesa(m, x, 290, 260, 96, mc));
  s += wrap(330, 80, x => mesa(m, x, 290, 120, 60, mc2));
  s += wrap(860, 110, x => mesa(m, x, 296, 200, 76, mc2));
  s += wrap(1080, 50, x => mesa(m, x, 296, 70, 92, mc));   // a lone butte
  FAR_ROWS.forEach((_, row) => {
    const col = farCol(m, row), yf = x => farY(row, x);
    s += P(bandPath(yf, 420), col);
    s += P(leePath(yf, [26, 34, 40][row], LEE[m]), dk(col, m === 'night' ? 0.1 : 0.08), ' opacity="0.8"');
    s += S(edgeLine(yf), lt(col, m === 'night' ? 0.08 : 0.45), 2.2, ' opacity="0.85"');
    if (row === 1) { // a faint caravan on the second dune row
      const cc = mix(col, tone(m, '#9C8270'), 0.42);
      for (const [cx, sc, rd] of [[620, 1, 1], [650, 0.95, 0], [678, 0.9, 0], [702, 0.62, 0]]) s += camelSil(cx, yf(cx) + 2, sc, cc, rd);
    }
    if (row === 2) { // a far palm cluster on the nearest far dunes
      const pc = mix(col, tone(m, '#8FA47A'), 0.45);
      for (const [px, h, lean] of [[960, 46, 6], [984, 38, -5], [300, 34, 4]]) {
        const by = yf(px) + 4;
        s += wrap(px, 30, x => { let o = S(`M${f(x)} ${f(by)}Q${f(x + lean * 0.3)} ${f(by - h * 0.6)} ${f(x + lean)} ${f(by - h)}`, pc, 3); for (const a of [-160, -120, -60, -20, 200]) { const ar = a * Math.PI / 180; o += S(`M${f(x + lean)} ${f(by - h)}q${f(Math.cos(ar) * 9)} ${f(Math.sin(ar) * 9 - 3)} ${f(Math.cos(ar) * 16)} ${f(Math.sin(ar) * 16 + 5)}`, pc, 3.2); } return o; });
      }
    }
  });
  return svg(W, 420, s, defs, 'far desert: mesas, soft dunes, faint caravan; bottom-anchored, tileable');
}

// ---------------- MID (0 0 1200 380) ----------------
const SANDRIDGE = [[4, 1, 0.4], [3, 3, 1.1]], SANDCUSP = [[6, 2, 0.8], [3, 5, 2.0]];
const MID_BASE = 236;
const midY = x => ridge(x, MID_BASE, SANDRIDGE, SANDCUSP);
// mid-layer lights (viewBox units) for render's warm glow list: windows, tent opening, lantern
const MID_LIGHTS = [];
function mid(m) {
  const g0 = GROUNDFILL[m];
  let defs = RG('wglow', [[0, GLOW, 0.7], [1, GLOW, 0]]) + RG('ffglow', [[0, '#FFF3A8', 0.75], [1, '#FFE98A', 0]]);
  defs += LG('sandm', [[0, mix(lt(g0, 0.1), HAZE[m], 0.2)], [0.3, g0], [1, g0]]);
  let s = '';
  // back palms + houses stand on / behind the near sand ridge
  s += wrap(1150, 110, x => palmTree(m, x - 10, 262, x + 14, 150, 0.62, { haze: 0.22, seed: 3, dates: [[10, 18]] }));
  s += domeHouse(m, 700, 262, 104, 58, { dome: 30, wins: [-30, 30], domeX: -10 });
  s += domeHouse(m, 800, 266, 86, 44, { wins: [26], doorX: -14, col: '#E8C8B2' });
  s += domeHouse(m, 870, 270, 62, 46, { dome: 20, wins: [], door: 16, col: '#E1BBA4', domeCol: '#EFD9C6' });
  s += palmTree(m, 610, 266, 590, 140, 0.72, { haze: 0.15, seed: 4, dates: [[-8, 18], [12, 16]] });
  s += palmTree(m, 380, 268, 404, 148, 0.66, { haze: 0.15, seed: 5, dates: [[8, 18]] });
  // the sand
  s += P(bandPath(midY, 380), 'url(#sandm)');
  s += P(leePath(midY, 16, LEE[m]), dk(g0, 0.06), ' opacity="0.7"');
  s += S(edgeLine(midY), lt(g0, m === 'night' ? 0.06 : 0.45), 2.2, ' opacity="0.85"');
  // buildings / things on the sand (feet below the ridge)
  s += well(m, 200, 300);
  s += tent(m, 1010, 296);
  s += lantern(m, 1100, 300);
  s += pool(m, 500, 300);
  s += palmTree(m, 300, 304, 330, 176, 0.78, { seed: 6, dates: [[10, 20]] });
  s += shrub(m, 940, 302, 58, 8) + shrub(m, 1160, 300, 46, 9, '#B5C29A') + wrap(70, 40, x => shrub(m, x, 304, 52, 10));
  s += cactus(m, 120, 312, 40) + cactus(m, 908, 314, 30);
  // tufts + pebbles along the sand
  const r = rng(77);
  for (let i = 0; i < 20; i++) { const x = (i + r() * 0.6) * W / 20, y = 318 + r() * 44; if (x > 360 && x < 640 && y < 330) continue; s += wrap(x, 12, xx => tuft(m, xx, y, 0.8 + r() * 0.4)); }
  for (let i = 0; i < 8; i++) { const x = r() * W, y = 330 + r() * 40; s += wrap(x, 8, xx => pebble(m, xx, y, 2.5 + r() * 2, r() * 60 - 30)); }
  if (m === 'night') for (const [x, y, rr] of [[230, 200, 2.4], [470, 180, 2], [640, 230, 2.6], [960, 200, 2.2], [1150, 240, 2], [80, 236, 2.2]]) s += firefly(x, y, rr);
  return svg(W, 380, s, defs, 'mid oasis: pool (x 500), palms, well, clay houses, striped tent, lantern; opaque sand from y ~236; tileable');
}

// ---------------- GROUND (0 0 1200 260) ----------------
const GROUND_EDGE = [[3, 2, 0.5], [2, 5, 1.0], [1.2, 9, 2.4]];
const GROUND_TOP = 72;
const RUG = { top: 150, bottom: 236 };   // the calm woven rug band where the blocks rest
function ground(m) {
  const g0 = GROUNDFILL[m], g1 = tone(m, SAND_D);
  const rugA = tone(m, '#E8C9B0'), rugB = tone(m, '#D9B69A'), rugC = tone(m, '#F2E2CF'), rugO = dk(rugB, 0.25);
  const defs = LG('gr', [[0, lt(g0, m === 'night' ? 0.04 : 0.14)], [0.12, g0], [1, mix(g0, g1, 0.6)]]) + RG('ffglow', [[0, '#FFF3A8', 0.75], [1, '#FFE98A', 0]]);
  const yf = x => ridge(x, GROUND_TOP, GROUND_EDGE);
  let s = P(bandPath(yf, 260, 8), 'url(#gr)');
  const ep = []; for (let x = -20; x <= W + 20; x += 8) ep.push([x, yf(x) + 1]);
  s += S(line(ep), lt(g0, m === 'night' ? 0.08 : 0.45), 2.6, ' opacity="0.9"');
  if (m === 'sunset') s += S(line(ep.map(([a, b]) => [a, b + 2])), RIM.sunset, 2, ' opacity="0.5"');
  // gentle wind ripples in the sand above the rug (whole-number periods → tileable)
  for (const [y, a, k, p] of [[96, 2.4, 6, 0.3], [112, 2, 8, 1.4], [128, 2.4, 5, 2.2], [246, 1.6, 9, 0.8]]) {
    const pts = []; for (let x = -20; x <= W + 20; x += 10) pts.push([x, y + a * Math.sin(TAU * k * x / W + p)]);
    s += S(line(pts), dk(g0, 0.07), 1.6, ' opacity="0.55"') + S(line(pts.map(([q, w]) => [q, w + 2])), lt(g0, 0.4), 1.4, ` opacity="${m === 'night' ? 0.2 : 0.5}"`);
  }
  // the woven rug: soft shadow, field, border stripes, a quiet diamond chain on the borders only (period 60 → tileable)
  const { top, bottom } = RUG;
  s += R(-10, top + 3, W + 20, bottom - top, shadowCol(m), ' opacity="0.12"');
  s += R(-10, top, W + 20, bottom - top, rugA);
  s += R(-10, top, W + 20, 13, rugB) + R(-10, bottom - 13, W + 20, 13, rugB);
  s += R(-10, top + 15, W + 20, 3, rugC, ' opacity="0.9"') + R(-10, bottom - 18, W + 20, 3, rugC, ' opacity="0.9"');
  let dia = ''; for (let x = 0; x <= W; x += 30) { for (const yc of [top + 6.5, bottom - 6.5]) dia += `M${x} ${f(yc - 4.5)}l6 4.5l-6 4.5l-6 -4.5Z`; }
  s += P(dia, rugC, ' opacity="0.75"');
  // a very faint weave texture in the field (horizontal hairlines)
  let wv = ''; for (let y = top + 24; y < bottom - 20; y += 8) wv += `M-10 ${y}H${W + 10}`;
  s += S(wv, rugB, 1, ' opacity="0.25"');
  s += S(`M-10 ${top}H${W + 10}M-10 ${bottom}H${W + 10}`, rugO, 2, ' opacity="0.55"');
  // pebbles + tufts only at the edges (top sand strip and under the rug)
  const r = rng(5);
  const bc = tone(m, '#B9B48A');
  for (let i = 0; i < 18; i++) { const x = (i + r() * 0.8) * W / 18, y = yf(x) + 8 + r() * 6; s += wrap(x, 12, xx => tuft(m, xx, y, 0.8 + r() * 0.4, i % 2 ? bc : dk(bc, 0.08))); }
  for (let i = 0; i < 14; i++) { const x = r() * W, y = i % 2 ? 86 + r() * 30 : 242 + r() * 12; s += wrap(x, 10, xx => pebble(m, xx, y, 2.6 + r() * 2.6, r() * 60 - 30)); }
  if (m === 'night') for (const [x, y, rr] of [[140, 46, 2.2], [700, 40, 2], [1060, 54, 2.4]]) s += firefly(x, y, rr);
  return svg(W, 260, s, defs, `ground: sand top edge ~y 72; woven rug y ${top}-${bottom}; blocks rest near y 232`);
}

// ---------------- single sprites ----------------
const PALM = { base: { x: 80, y: 512 }, crown: { x: 210, y: 90 }, coconuts: [[195, 110], [215, 118], [232, 108]], coconutR: 12 };
function palmSprite() {
  const body = palmTree('noon', PALM.base.x, PALM.base.y, PALM.crown.x, PALM.crown.y, 1.2, {
    box: [4, 4, 296, 330], seed: 21, noShadow: true,
    fronds: [[-170, 1.35, 1], [-134, 1.1, 1], [-40, 0.9, 1], [150, 1.0, 1], [-100, 0.75, 0], [-62, 0.8, 0], [-154, 1.4, 0], [-14, 0.95, 0], [172, 1.3, 0], [14, 0.9, 0], [40, 0.8, 1]],
    coco: [],   // the coconuts are drawn by code (render: crown spots that fall and regrow)
  });
  const s = E(PALM.base.x + 4, PALM.base.y + 2, 40, 6, '#6E5A3A', ' opacity="0.22"') + body;
  return svg(300, 520, s, '', `date palm leaning right: trunk base (80,512), crown (210,90), coconuts ${JSON.stringify(PALM.coconuts)}`);
}
function rock() { // env/rock.svg — flat sandstone rock; flat top y 18 across x 20–240; anchor (130,116)
  const c = '#E8CF9E', cd = '#C9A872', ol = '#9A7848', hi = '#F6E6C2';
  let s = E(130, 113, 118, 6, '#6E5A3A', ' opacity="0.25"');
  const body = 'M20 18H240Q252 18 253 30Q258 60 252 88Q250 112 230 113H30Q10 112 8 88Q2 60 7 30Q8 18 20 18Z';
  s += P(body, c, OL(ol, 4));
  s += P('M10 84Q60 98 130 96Q200 98 252 84Q250 110 230 112H30Q10 110 10 84Z', cd, ' opacity="0.55"');   // underside shade
  s += P('M200 22H240Q250 22 251 32Q256 60 251 86Q246 110 230 110H214Q228 70 200 22Z', cd, ' opacity="0.4"');   // right side
  s += P('M22 20H238Q246 20 247 28L245 34H15L13 28Q14 20 22 20Z', hi, ' opacity="0.9"');   // the flat top face
  // soft strata lines + a couple of cracks and pits
  s += S('M12 52Q70 47 130 52T248 50M10 72Q80 67 140 72T252 70M14 92Q60 88 110 92', cd, 2.4, ' opacity="0.8"');
  s += S('M16 55Q70 50 130 55T246 53M12 75Q80 70 140 75T250 73', hi, 1.4, ' opacity="0.6"');
  s += S('M70 34l4 10l-3 6M186 36l-3 9l4 5', ol, 1.6, ' opacity="0.5"');
  for (const [x, y, r] of [[48, 62, 2.4], [160, 84, 2], [214, 60, 2.6], [98, 82, 1.8]]) s += C(x, y, r, cd, ' opacity="0.8"');
  s += E(30, 112, 10, 5, cd, OL(ol, 2)) + E(232, 113, 7, 4, cd, OL(ol, 2));
  return svg(260, 120, s, '', 'flat sandstone rock: flat top y 18 (x 20-240), anchor (130,116)');
}
function cloudRide() { // white smiling cloud; mango sits at (100,30)
  const c = '#FFFCF5', sh = '#EADFEF', ol = '#BDAFC8';
  const puffs = [[100, 62, 34], [58, 86, 32], [142, 86, 32], [30, 116, 24], [170, 116, 24], [100, 100, 44]];
  let s = E(100, 150, 74, 6, '#9A8FB5', ' opacity="0.18"');
  s += puffs.map(([x, y, r]) => C(x, y, r + 4, ol)).join('') + R(28, 112, 144, 30, ol, ' rx="15"');
  s += puffs.map(([x, y, r]) => C(x, y, r, c)).join('') + R(32, 112, 136, 26, c, ' rx="13"');
  s += P('M34 130Q100 150 166 130Q168 136 160 138H40Q32 136 34 130Z', sh);
  s += E(76, 50, 14, 8, '#FFFFFF', ' transform="rotate(-25 76 50)"');
  s += S('M80 98q6 -7 12 0M108 98q6 -7 12 0', '#5A4A5E', 3.4);
  s += S('M90 110q10 9 20 0', '#5A4A5E', 3.2);
  s += E(72, 112, 8, 5, '#F5B5BE', ' opacity="0.8"') + E(128, 112, 8, 5, '#F5B5BE', ' opacity="0.8"');
  s += E(100, 32, 14, 3, sh, ' opacity="0.7"');
  return svg(200, 200, s, '', 'cloud ride: mango bottom sits at (100,30)');
}
function sun() {
  const defs = RG('sg', [[0, '#FFF6DC', 0.95], [0.45, '#FFF0C4', 0.55], [1, '#FFEBB4', 0]]);
  let s = C(100, 100, 98, 'url(#sg)');
  let rays = ''; for (let i = 0; i < 12; i++) { const a = i * TAU / 12; rays += `M${f(100 + Math.cos(a) * 58)} ${f(100 + Math.sin(a) * 58)}L${f(100 + Math.cos(a) * 70)} ${f(100 + Math.sin(a) * 70)}`; }
  s += S(rays, '#FFE9B0', 6, ' opacity="0.8"');
  s += C(100, 100, 46, '#FFE7A8', OL('#F2CF8A', 3)) + C(100, 100, 38, '#FFF2C8') + C(86, 86, 12, '#FFFBEA', ' opacity="0.8"');
  return svg(200, 200, s, defs, 'soft desert sun');
}
function moon() {
  const defs = RG('mg', [[0, '#FFF6D8', 0.45], [1, '#FFF6D8', 0]]);
  let s = C(80, 80, 78, 'url(#mg)');
  s += P('M98 26A56 56 0 1 0 128 118A44 44 0 1 1 98 26Z', '#FFF1C4', OL('#E3C98A', 3.5));
  s += C(62, 118, 5, '#EEDCA6', ' opacity="0.7"') + C(58, 52, 3.5, '#EEDCA6', ' opacity="0.7"');
  s += S('M42 76q6 5 12 0', '#7A6A55', 3) + S('M46 96q7 6 14 0', '#7A6A55', 3) + E(38, 88, 6, 3.6, '#F5B5A8', ' opacity="0.75"');
  s += S('M54 44Q62 34 76 30', '#FFFFFF', 3, ' opacity="0.7"');
  return svg(160, 160, s, defs, 'sleepy crescent moon');
}
function cloud(kind) { // soft flat-bottomed cloud (thin desert clouds), white — tinted by the renderer
  const L = { a: [[80, 108, 40], [140, 86, 52], [205, 96, 44], [256, 114, 30], [120, 120, 34]], b: [[90, 112, 34], [150, 92, 42], [210, 108, 36]], c: [[70, 116, 28], [124, 98, 38], [184, 92, 46], [240, 110, 34]] }[kind];
  const xs = L.map(p => p[0]), x0 = Math.min(...xs) - 30, x1 = Math.max(...xs) + 30;
  let s = L.map(([x, y, r]) => C(x, y, r, '#FFFFFF')).join('') + R(x0, 114, x1 - x0, 28, '#FFFFFF', ' rx="14"');
  s += P(`M${x0 + 4} 132Q${(x0 + x1) / 2} 148 ${x1 - 4} 132V136Q${x1 - 6} 142 ${x1 - 16} 142H${x0 + 16}Q${x0 + 6} 142 ${x0 + 4} 136Z`, '#ECE8F0', ' opacity="0.9"');
  s += L.slice(0, 2).map(([x, y, r]) => E(x - r * 0.3, y - r * 0.45, r * 0.35, r * 0.18, '#FFFFFF', ' opacity="0.9"')).join('');
  return svg(320, 170, s, '', 'white cloud (tinted by the renderer)');
}

// ---------------- particles (0 0 32 32) ----------------
function particles() {
  const p = {};
  const star4 = (x, y, s, col) => P(`M${x} ${y - s}Q${x + s * 0.2} ${y - s * 0.2} ${x + s} ${y}Q${x + s * 0.2} ${y + s * 0.2} ${x} ${y + s}Q${x - s * 0.2} ${y + s * 0.2} ${x - s} ${y}Q${x - s * 0.2} ${y - s * 0.2} ${x} ${y - s}Z`, col);
  const defsOf = d => `<defs>${d}</defs>`;
  p.sparkle = svg(32, 32, C(16, 16, 9, '#FFF6D0', ' opacity="0.35"') + star4(16, 16, 14, '#FFF3C2') + star4(16, 16, 8, '#FFFFFF'));
  p.dew = svg(32, 32, P('M16 4Q24 15 24 20A8 8 0 0 1 8 20Q8 15 16 4Z', '#DDF0F2', OL('#A7CAD0', 1.8)) + E(13, 18, 2.2, 3.4, '#FFFFFF') + star4(23, 8, 5, '#FFFFFF'));
  // pollen → a SAND GLINT: a tiny pale sand grain catching the light (soft halo + 4-point twinkle)
  p.pollen = svg(32, 32, defsOf(RG('pg', [[0, '#FFF8E4', 1], [0.55, '#F6E6C4', 0.6], [1, '#F6E6C4', 0]])) + C(16, 16, 14, 'url(#pg)') + star4(16, 16, 11, '#FFFBEE') + C(16, 16, 3.4, '#EED9AE') + C(15, 15, 1.4, '#FFFFFF'));
  p.petal = svg(32, 32, P('M16 3C24 8 26 18 16 29C6 18 8 8 16 3Z', '#F8D6D6', OL('#DDA8AE', 1.6)) + S('M16 7V24', '#E9BABE', 1.4) + E(13, 12, 2, 4, '#FFFFFF', ' opacity="0.7"'));
  // leaf → a little PALM LEAFLET: long, narrow, gently curved, with a midrib
  p.leaf = svg(32, 32, P('M3 27Q10 15 22 7Q27 4 30 3Q28 7 24 11Q13 22 3 27Z', '#A9C08A', OL('#7F9A64', 1.6)) + S('M4 26Q14 16 28 4.5', '#86A06C', 1.3) + S('M10 20Q16 13 22 9', '#D2E0BC', 1.1, ' opacity="0.8"'));
  // fluff → a SAND WISP: two soft curling streaks of pale sand with a few grains
  p.fluff = svg(32, 32, S('M3 20Q10 13 17 17T30 12', '#EEDDBB', 3.6, ' opacity="0.85"') + S('M6 25Q13 20 19 23T29 20', '#F5EAD2', 2.4, ' opacity="0.8"') + S('M5 20Q11 15 16 18', '#FFFBF0', 1.2, ' opacity="0.9"') +
    C(24, 9, 1.4, '#E2CB9E') + C(27, 17, 1.1, '#E2CB9E') + C(12, 27, 1.2, '#E2CB9E'));
  p.firefly = svg(32, 32, defsOf(RG('fg', [[0, '#FFF6B0', 1], [0.35, '#FFE98A', 0.75], [1, '#FFE07A', 0]])) + C(16, 16, 15, 'url(#fg)') + C(16, 16, 4.2, '#FFFBE0'));
  // puff → a pale SAND PUFF
  p.puff = svg(32, 32, C(11, 19, 8, '#EFE2C6', ' opacity="0.9"') + C(20, 15, 9, '#F5ECD8', ' opacity="0.9"') + C(22, 22, 6.5, '#E8D8B6', ' opacity="0.9"') + C(17, 13, 3, '#FFFFFF', ' opacity="0.7"') + C(7, 24, 1.3, '#D9C49A') + C(27, 26, 1.1, '#D9C49A'));
  // dust → a SAND GRAIN cluster (three rounded grains)
  p.dust = svg(32, 32, E(14, 17, 6, 4.6, '#E6CF9F', OL('#BF9F68', 1.6) + ' transform="rotate(-20 14 17)"') + E(22, 22, 3.6, 3, '#EAD7AE', OL('#BF9F68', 1.4)) + C(21, 11, 2.4, '#DCC38E', OL('#BF9F68', 1.2)) + C(12, 15, 1.6, '#FFF6DE'));
  p.confetti_a = svg(32, 32, P('M16 3C25 8 27 18 16 29C5 18 7 8 16 3Z', '#FFFFFF') + P('M16 29C24 20 24 11 19 6C22 12 21 21 16 29Z', '#DADADA') + E(12.5, 12, 2, 3.6, '#FFFFFF'));
  p.confetti_b = svg(32, 32, (() => { let s = ''; for (let i = 0; i < 5; i++) { const a = i * TAU / 5 - Math.PI / 2; s += C(16 + Math.cos(a) * 7, 16 + Math.sin(a) * 7, 6.4, '#FFFFFF'); } return s + C(16, 16, 4.6, '#DCDCDC') + C(16, 16, 3, '#F2F2F2'); })());
  p.star = svg(32, 32, (() => { const pts = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 6.4 : 14; pts.push([16 + Math.cos(a) * r, 17 + Math.sin(a) * r]); } return P(poly(pts), '#FFF0B0', OL('#E8C86A', 1.8)) + C(13, 13, 2, '#FFFFFF'); })());
  p.butterfly = svg(32, 32, P('M16 15C10 3 2 6 4 13C5 17 11 17 16 16Z', '#E6CCF0', OL('#B497C4', 1.5)) + P('M16 15C22 3 30 6 28 13C27 17 21 17 16 16Z', '#E6CCF0', OL('#B497C4', 1.5)) +
    P('M16 17C11 18 6 22 8 26C10 28 14 24 16 19Z', '#F7D3DF', OL('#C99AAE', 1.5)) + P('M16 17C21 18 26 22 24 26C22 28 18 24 16 19Z', '#F7D3DF', OL('#C99AAE', 1.5)) +
    C(9, 11, 2, '#FFF6FB') + C(23, 11, 2, '#FFF6FB') + E(16, 18, 1.8, 6.5, '#8C7486') + S('M15 11Q13 6 11 5M17 11Q19 6 21 5', '#8C7486', 1.1));
  return p;
}

// ---------------- main ----------------
const OLD = ['env/beam', 'env/trolley', 'env/windmill_sails'];
function main() {
  const out = {};
  for (const m of MOODS) { out[`env/far_${m}`] = far(m); out[`env/mid_${m}`] = mid(m); out[`env/ground_${m}`] = ground(m); }
  out['env/palm'] = palmSprite(); out['env/rock'] = rock(); out['env/cloud_ride'] = cloudRide();
  out['env/sun'] = sun(); out['env/moon'] = moon();
  for (const k of ['a', 'b', 'c']) out['env/cloud_' + k] = cloud(k);
  const parts = particles(); for (const k of Object.keys(parts)) out['particles/' + k] = parts[k];
  fs.mkdirSync(path.join(A, 'env'), { recursive: true }); fs.mkdirSync(path.join(A, 'particles'), { recursive: true });
  const bad = [];
  for (const [k, v] of Object.entries(out)) {
    if (/<text|<script|href=|font-family|@import|url\((?!#)/.test(v)) throw new Error('forbidden content in ' + k);
    if ((v.match(/feGaussianBlur/g) || []).length > 1) throw new Error('too many blurs in ' + k);
    fs.writeFileSync(path.join(A, k + '.svg'), v);
    if (k.startsWith('env/') && /_(morning|noon|sunset|night)$/.test(k)) {
      const cols = [...new Set((v.match(/#[0-9A-F]{6}/gi) || []).map(c => c.toUpperCase()))].filter(c => c !== GLOW && !['#FFF3A8', '#FFE98A', '#FFF3B8'].includes(c) && !c.startsWith('#141A3A'));
      const hi = cols.filter(c => hsvSat(c) > 0.45); if (hi.length) bad.push(k + ': ' + hi.map(c => c + '(' + hsvSat(c).toFixed(2) + ')').join(' '));
    }
  }
  for (const o of OLD) { const p = path.join(A, o + '.svg'); if (fs.existsSync(p)) fs.unlinkSync(p); }
  console.log('wrote', Object.keys(out).length, 'svgs;', bad.length ? 'SATURATION > 0.45:\n  ' + bad.join('\n  ') : 'all env layer colours saturation ≤ 0.45');
  console.log('GROUNDFILL', JSON.stringify(GROUNDFILL)); console.log('FARFILL', JSON.stringify(FARFILL));
}
module.exports = { MOODS, SKY, GROUNDFILL, FARFILL, GROUND: GROUNDFILL, HAZE, PALM, RUG };
if (require.main === module) main();
