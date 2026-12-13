// Momo's Farm Tower: calm pastel sunny-farm environment + particle art generator (original, procedurally laid out
// flat-cartoon SVGs).                                                                                    (DESIGN §3, §4.3)
// Writes game/assets/default/env/{far,mid,ground}_{morning,noon,sunset,night}.svg, windmill_sails, rock (hay bale),
// cloud_ride, beam, trolley, sun, moon, cloud_a..c  and  game/assets/default/particles/{sparkle, dew, pollen, petal, leaf,
// fluff, firefly, puff, dust, confetti_a, confetti_b, star, butterfly}.svg ; deletes the old reef-only files.
// Usage: node tools/art_env.js        Preview scenes + seam proof: node tools/env_scenes.js
//
// Tiling: every object that may cross the left/right edge of a tileable file is drawn again at x±W (wrap()); edge curves
// are sums of sines with whole-number periods over W, so left and right edges match exactly.
// Moods share ONE layout per layer; colours are mapped per mood by tone(): morning = soft peach haze, noon = base,
// sunset = warm gold wash + rim light on the RIGHT sides + long shadows to the LEFT, night = deep blue-violet, low contrast,
// warm lit windows (#FFD98A) and a few baked fireflies.
// Colour rule (DESIGN §3): calm pastel, fills HSV saturation ≤ 0.45 (checked + printed below; the warm window glow and
// the firefly cores are the only allowed exceptions); grass = soft sage-olive, never near the answer green #4CC26B.
// The mid layer's meadow bottom = GROUNDFILL[mood] = the ground layer's top colour, so mid → ground has no visible seam and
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
const dk = (c, k = 0.3) => mix(c, '#2E2638', k);
const lt = (c, k = 0.3) => mix(c, '#FFFDF6', k);
const ridge = (x, base, comps) => comps.reduce((y, [a, k, p]) => y + a * Math.sin(TAU * k * x / W + p), base);
const hsvSat = h => { const c = hex(h), mx = Math.max(...c), mn = Math.min(...c); return mx ? (mx - mn) / mx : 0; };
/** closed band under a periodic ridge, from x −20 … W+20 down to `bottom` */
function hillPath(base, comps, bottom, step = 10) {
  const pts = []; for (let x = -20; x <= W + 20; x += step) pts.push([x, ridge(x, base, comps)]);
  return 'M-20 ' + f(bottom) + 'L' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L') + `L${W + 20} ${f(bottom)}Z`;
}

// ---------------- moods ----------------
const SKY = { morning: ['#AEDCF2', '#FCE9D2'], noon: ['#8CCBF0', '#E6F5FB'], sunset: ['#F5A47C', '#FCE0A8'], night: ['#1E2A52', '#4A5A8C'] };
// tone(): every base (noon) colour is pulled towards the mood colour
const MT = { morning: ['#FFE4CC', 0.13], noon: ['#FFFFFF', 0], sunset: ['#EFA77C', 0.22], night: ['#262A64', 0.58] };
// night: colours are re-mapped through a deep blue-violet luminance ramp (keeps 22 % of the day hue) → low contrast, never grey
const NIGHT_RAMP = ['#1C2150', '#A3AADB'];
const lum = c => { const [r, g, b] = hex(c); return (0.3 * r + 0.59 * g + 0.11 * b) / 255; };
const tone = (m, c, extra = 0) => m === 'night' ? mix(mix(mix(NIGHT_RAMP[0], NIGHT_RAMP[1], lum(c) * 0.8), c, 0.22), NIGHT_RAMP[0], extra)
  : mix(c, MT[m][0], Math.min(0.92, MT[m][1] + extra));
const HAZE = { morning: '#F4E6D8', noon: '#DDEFF5', sunset: '#F8D9B0', night: '#3E4B7C' };
const GLOW = '#FFD98A';
const lit = m => m === 'sunset' || m === 'night';
const RIM = { morning: '#FFF1DE', noon: '#FFFFFF', sunset: '#FFD9A0', night: '#8C97C8' };
// shadow direction: morning sun low-LEFT → shadows to the right; sunset low-RIGHT → long shadows to the left
const SHADOW = { morning: [0.9, 0.16], noon: [0, 0.2], sunset: [-1.8, 0.26], night: [0, 0.12] };
const shadowCol = m => m === 'night' ? '#141A3A' : m === 'sunset' ? '#7A5060' : '#566A48';

// grass (DESIGN §3): soft sage-olive #B9D39A / #A3C283
const GRASS = '#B9D39A', GRASS_D = '#A3C283';
const GROUNDFILL = Object.fromEntries(MOODS.map(m => [m, tone(m, GRASS)]));
const FARBASE = ['#BCD3BC', '#B4CFA6', '#ABC897'];
const farCol = (m, row) => mix(tone(m, FARBASE[row]), HAZE[m], [0.5, 0.36, 0.24][row]);
const FARFILL = Object.fromEntries(MOODS.map(m => [m, farCol(m, 2)]));

// ---------------- shared farm bits ----------------
function longShadow(m, x, by, w, h = 8) { // soft ground shadow; sunset stretches it far to the left
  const [dx, a] = SHADOW[m]; const len = w * (1 + Math.abs(dx));
  return E(x + dx * w * 0.6, by + 2, len, h, shadowCol(m), ` opacity="${a}"`);
}
function windowGlow(m, x, y, r) { return lit(m) ? C(x, y, r, 'url(#wglow)', m === 'night' ? '' : ' opacity="0.6"') : ''; }
function win(m, x, y, w, h, trim, ol) { // a small 4-pane window, glows warm at sunset / night
  const glass = lit(m) ? GLOW : tone(m, '#DCE7EA');
  let s = windowGlow(m, x + w / 2, y + h / 2, w * 1.4);
  s += R(x, y, w, h, glass, OL(trim, 3) + ' rx="2"');
  s += S(`M${f(x + w / 2)} ${f(y)}V${f(y + h)}M${f(x)} ${f(y + h / 2)}H${f(x + w)}`, trim, 2);
  if (!lit(m)) s += S(`M${f(x + 3)} ${f(y + h / 2 - 3)}L${f(x + w / 2 - 3)} ${f(y + 3)}`, '#FFFFFF', 1.6, ' opacity="0.8"');
  void ol; return s;
}
function rim(m, d, w = 3) { return m === 'sunset' ? S(d, RIM.sunset, w, ' opacity="0.85"') : m === 'morning' ? '' : ''; }

function barn(m, x, by) {
  const wall = tone(m, '#C98F80'), wallD = dk(wall, 0.16), ol = dk(wall, 0.42), wl = lt(wall, 0.18);
  const roof = tone(m, '#8F7C88'), roofD = dk(roof, 0.25), roofL = lt(roof, 0.25);
  const trim = tone(m, '#F7EEDF'), trimD = dk(trim, 0.2);
  const w = 176, h = 92, x0 = x - w / 2, x1 = x + w / 2, ty = by - h;
  let s = longShadow(m, x, by, w * 0.6, 9);
  // gable wall
  const gable = [[x0, by], [x0, ty], [x0 + 16, ty - 42], [x, ty - 70], [x1 - 16, ty - 42], [x1, ty], [x1, by]];
  s += P(poly(gable), wall, OL(ol, 3.5));
  let bd = ''; for (let xx = x0 + 14; xx < x1 - 4; xx += 14) bd += `M${f(xx)} ${f(by - 3)}L${f(xx)} ${f(ty - 40 + Math.abs(xx - x) * 0.42)}`;
  s += S(bd, wallD, 1.6, ' opacity="0.45"');
  s += P(poly([[x1 - 30, by - 2], [x1 - 30, ty + 2], [x1 - 2, ty + 2], [x1 - 2, by - 2]]), wallD, ' opacity="0.35"'); // cel shade right
  s += P(poly([[x0 + 4, ty + 6], [x0 + 18, ty - 34], [x0 + 26, ty - 32], [x0 + 12, ty + 8]]), wl, ' opacity="0.55"');
  // gambrel roof edge
  const rp = [[x0 - 12, ty + 6], [x0 + 4, ty - 44], [x, ty - 76], [x1 - 4, ty - 44], [x1 + 12, ty + 6]];
  s += S(line(rp), dk(roofD, 0.2), 17) + S(line(rp), roof, 11);
  s += S(line(rp.slice(0, 3).map(([a, b]) => [a + 1, b - 4])), roofL, 2.4, ' opacity="0.7"');
  s += rim(m, line(rp.slice(2).map(([a, b]) => [a, b - 4])), 3);
  // hay-loft door
  const lw = 34, lh = 28, ly = ty - 40;
  s += windowGlow(m, x, ly + lh / 2, 46);
  s += R(x - lw / 2, ly, lw, lh, lit(m) ? GLOW : tone(m, '#7F6157'), OL(trim, 3.5) + ' rx="2"');
  if (!lit(m)) s += P(`M${f(x - 14)} ${f(ly + lh)}Q${f(x - 8)} ${f(ly + 12)} ${f(x)} ${f(ly + 16)}Q${f(x + 7)} ${f(ly + 9)} ${f(x + 14)} ${f(ly + lh)}Z`, tone(m, '#E8CF8A'));
  else s += S(`M${f(x)} ${f(ly)}V${f(ly + lh)}`, trimD, 2);
  // big doors with the X
  const dw = 70, dh = 62, dx = x - dw / 2, dy = by - dh;
  s += R(dx - 4, dy - 4, dw + 8, dh + 4, trim, OL(trimD, 2));
  s += R(dx, dy, dw, dh, tone(m, '#B57F72'));
  if (m === 'night') s += R(x - 3, dy + 4, 6, dh - 4, GLOW, ' opacity="0.8"'); // light through the door gap
  s += S(`M${f(dx)} ${f(dy)}L${f(dx + dw / 2)} ${f(by)}L${f(dx + dw)} ${f(dy)}M${f(dx)} ${f(by)}L${f(dx + dw / 2)} ${f(dy)}L${f(dx + dw)} ${f(by)}M${f(x)} ${f(dy)}V${f(by)}`, trim, 4.5);
  // side windows
  for (const wx of [x0 + 16, x1 - 38]) s += win(m, wx, ty + 18, 22, 20, trim, ol);
  s += rim(m, `M${f(x1)} ${f(ty)}V${f(by - 2)}`, 3.5);
  // weather vane: a little rooster-free arrow + ball
  const vc = tone(m, '#8D8078');
  s += S(`M${f(x)} ${f(ty - 82)}V${f(ty - 102)}M${f(x - 10)} ${f(ty - 94)}H${f(x + 10)}`, vc, 2.4) + P(`M${f(x + 12)} ${f(ty - 94)}l-6 -4v8Z`, vc) + C(x, ty - 104, 3, vc);
  return s;
}
function silo(m, x, by) {
  const c = tone(m, '#DAD6CF'), cd = dk(c, 0.14), ol = dk(c, 0.42), w = 56, h = 150, x0 = x - w / 2, ty = by - h;
  let s = longShadow(m, x, by, w * 0.7, 6);
  s += R(x0, ty, w, h, c, OL(ol, 3));
  s += R(x0 + w * 0.62, ty + 2, w * 0.36, h - 3, cd, ' opacity="0.5"');
  let b = ''; for (let y = ty + 20; y < by - 6; y += 20) b += `M${f(x0 + 1.5)} ${f(y)}H${f(x0 + w - 1.5)}`;
  s += S(b, ol, 1.5, ' opacity="0.35"');
  s += S(`M${f(x0 + 9)} ${f(ty + 10)}V${f(by - 10)}`, '#FFFFFF', 3, ` opacity="${m === 'night' ? 0.15 : 0.5}"`);
  const dome = tone(m, '#A9B4B5');
  s += P(`M${f(x0 - 4)} ${f(ty + 2)}Q${f(x0 - 2)} ${f(ty - 36)} ${f(x)} ${f(ty - 38)}Q${f(x0 + w + 2)} ${f(ty - 36)} ${f(x0 + w + 4)} ${f(ty + 2)}Z`, dome, OL(dk(dome, 0.4), 3));
  s += S(`M${f(x0 + 6)} ${f(ty - 6)}Q${f(x0 + 9)} ${f(ty - 26)} ${f(x - 4)} ${f(ty - 31)}`, '#FFFFFF', 3, ` opacity="${m === 'night' ? 0.2 : 0.55}"`);
  s += C(x, ty - 40, 4, dome, OL(dk(dome, 0.4), 2));
  s += rim(m, `M${f(x0 + w)} ${f(ty + 4)}V${f(by - 2)}`, 3);
  return s;
}
// the windmill TOWER (sails = separate sprite, hub at WINDMILL_HUB)
const WINDMILL_HUB = { x: 330, y: 104 };
function windTower(m, x, by) {
  const body = tone(m, '#EFE4D0'), bodyD = dk(body, 0.13), ol = dk(body, 0.45);
  const cap = tone(m, '#A88C7E'), capD = dk(cap, 0.25);
  const top = 128, bw = 50, tw = 30;
  const xl = y => x - tw - (bw - tw) * (y - top) / (by - top), xr = y => x + tw + (bw - tw) * (y - top) / (by - top);
  let s = longShadow(m, x, by, 60, 8);
  s += P(poly([[xl(by), by], [xl(top), top], [xr(top), top], [xr(by), by]]), body, OL(ol, 3.5));
  s += P(poly([[x + 8, by - 2], [x + 6, top + 2], [xr(top) - 2, top + 2], [xr(by) - 2, by - 2]]), bodyD, ' opacity="0.55"');
  s += S(`M${f(xl(top) + 6)} ${f(top + 8)}L${f(xl(by) + 9)} ${f(by - 8)}`, '#FFFFFF', 4, ` opacity="${m === 'night' ? 0.12 : 0.5}"`);
  // stone courses (soft)
  let st = ''; for (let y = top + 26; y < by - 8; y += 26) st += `M${f(xl(y) + 3)} ${f(y)}L${f(xr(y) - 3)} ${f(y)}`;
  s += S(st, ol, 1.4, ' opacity="0.22"');
  // gallery (little balcony) ring
  const gy = 200;
  s += R(xl(gy) - 12, gy - 4, xr(gy) - xl(gy) + 24, 8, tone(m, '#C8A67E'), OL(dk(tone(m, '#C8A67E'), 0.4), 2.5) + ' rx="3"');
  let rl = ''; for (let xx = xl(gy) - 8; xx <= xr(gy) + 9; xx += 10) rl += `M${f(xx)} ${f(gy - 4)}V${f(gy - 18)}`;
  rl += `M${f(xl(gy) - 10)} ${f(gy - 18)}H${f(xr(gy) + 10)}`;
  s += S(rl, dk(tone(m, '#C8A67E'), 0.35), 2.2);
  // windows + door
  s += win(m, x - 9, 152, 18, 20, tone(m, '#F7EEDF'), ol);
  s += win(m, x - 10, 214, 20, 18, tone(m, '#F7EEDF'), ol);
  const door = tone(m, '#9C7866');
  s += P(`M${f(x - 14)} ${f(by)}V${f(by - 26)}Q${f(x - 14)} ${f(by - 40)} ${f(x)} ${f(by - 40)}Q${f(x + 14)} ${f(by - 40)} ${f(x + 14)} ${f(by - 26)}V${f(by)}Z`, m === 'night' ? mix(door, GLOW, 0.25) : door, OL(dk(door, 0.4), 2.5));
  // cap: a rounded hood
  s += P(`M${f(x - 40)} ${f(top + 4)}Q${f(x - 38)} ${f(top - 52)} ${f(x)} ${f(top - 54)}Q${f(x + 38)} ${f(top - 52)} ${f(x + 40)} ${f(top + 4)}Z`, cap, OL(capD, 3.5));
  s += P(`M${f(x + 6)} ${f(top - 50)}Q${f(x + 34)} ${f(top - 44)} ${f(x + 37)} ${f(top + 2)}H${f(x + 14)}Z`, capD, ' opacity="0.35"');
  s += S(`M${f(x - 30)} ${f(top - 6)}Q${f(x - 28)} ${f(top - 38)} ${f(x - 8)} ${f(top - 46)}`, lt(cap, 0.5), 3, ' opacity="0.7"');
  s += C(x, top - 58, 4.5, cap, OL(capD, 2));
  // axle housing where the sails attach (hub point = WINDMILL_HUB, drawn sprite covers the centre)
  s += C(WINDMILL_HUB.x, WINDMILL_HUB.y, 12, tone(m, '#8E7466'), OL(dk(tone(m, '#8E7466'), 0.4), 2.5));
  s += rim(m, `M${f(xr(top))} ${f(top + 4)}L${f(xr(by))} ${f(by - 2)}`, 3.5);
  return s;
}
function fence(m, from, to, y0) { // posts every 50 px (tileable), two rails
  const c = tone(m, '#D9BE95'), ol = dk(c, 0.42), hi = lt(c, 0.35);
  let posts = '', rails = '';
  for (let x = from; x <= to; x += 50) {
    const hgt = 38 + ((x * 7) % 5);
    posts += P(`M${f(x - 5)} ${f(y0 + 36)}V${f(y0 + 36 - hgt + 5)}Q${f(x)} ${f(y0 + 36 - hgt - 2)} ${f(x + 5)} ${f(y0 + 36 - hgt + 5)}V${f(y0 + 36)}Z`, c, OL(ol, 2.4));
    posts += S(`M${f(x - 2)} ${f(y0 + 33)}V${f(y0 + 36 - hgt + 7)}`, hi, 1.4, ' opacity="0.8"');
  }
  for (const ry of [y0 + 8, y0 + 22]) rails += R(from - 4, ry, to - from + 8, 6, c, OL(ol, 2) + ' rx="3"');
  return longShadow(m, (from + to) / 2, y0 + 36, (to - from) / 2 * 0.5, 3) + rails + posts;
}
function hayRound(m, x, by, r) { // round bale seen end-on: a spiral face
  const c = tone(m, '#E8CF8A'), cd = tone(m, '#CFB27A'), ol = dk(cd, 0.38);
  let s = longShadow(m, x, by, r, 5) + C(x, by - r, r, c, OL(ol, 3));
  const sp = []; for (let t = 0; t <= 1; t += 0.04) { const a = t * TAU * 2.6, rr = 2 + t * r * 0.78; sp.push([x + Math.cos(a) * rr, by - r + Math.sin(a) * rr]); }
  s += S(line(sp), cd, 2.2, ' opacity="0.9"');
  s += P(`M${f(x + r * 0.2)} ${f(by - 2)}A${f(r)} ${f(r)} 0 0 0 ${f(x + r)} ${f(by - r)}A${f(r * 0.9)} ${f(r * 0.9)} 0 0 1 ${f(x + r * 0.2)} ${f(by - 2)}Z`, cd, ' opacity="0.45"');
  s += rim(m, `M${f(x + r * 0.6)} ${f(by - r * 1.8)}A${f(r)} ${f(r)} 0 0 1 ${f(x + r)} ${f(by - r)}`, 2.5);
  return s;
}
function hayBlock(m, x, by, w, h) {
  const c = tone(m, '#E8CF8A'), cd = tone(m, '#CFB27A'), ol = dk(cd, 0.38);
  let s = longShadow(m, x, by, w / 2, 4) + R(x - w / 2, by - h, w, h, c, OL(ol, 2.6) + ' rx="5"');
  s += R(x - w / 2 + 2, by - h + 2, w - 4, h * 0.22, lt(c, 0.35), ' rx="3" opacity="0.8"');
  s += S(`M${f(x - w * 0.22)} ${f(by - h + 1)}V${f(by - 1)}M${f(x + w * 0.22)} ${f(by - h + 1)}V${f(by - 1)}`, tone(m, '#B08C62'), 2.4);
  let st = ''; const r = rng(x | 0); for (let i = 0; i < 7; i++) { const sx = x - w / 2 + 6 + r() * (w - 12), sy = by - h + 8 + r() * (h - 14); st += `M${f(sx)} ${f(sy)}l${f(5 + r() * 4)} ${f(-1 + r() * 2)}`; }
  s += S(st, cd, 1.4, ' opacity="0.8"');
  s += rim(m, `M${f(x + w / 2)} ${f(by - h + 4)}V${f(by - 3)}`, 2.5);
  return s;
}
function appleTree(m, x, by) {
  const tr = tone(m, '#A9876A'), trD = dk(tr, 0.4);
  const leaf = tone(m, '#A6C48E'), leafD = dk(leaf, 0.16), leafOl = dk(leaf, 0.36), leafL = lt(leaf, 0.3);
  let s = longShadow(m, x, by, 80, 8);
  s += P(`M${f(x - 10)} ${f(by)}Q${f(x - 7)} ${f(by - 60)} ${f(x - 4)} ${f(by - 96)}L${f(x + 6)} ${f(by - 96)}Q${f(x + 8)} ${f(by - 60)} ${f(x + 12)} ${f(by)}Z`, tr, OL(trD, 3));
  s += S(`M${f(x)} ${f(by - 70)}L${f(x - 26)} ${f(by - 108)}M${f(x + 2)} ${f(by - 80)}L${f(x + 30)} ${f(by - 112)}`, tr, 7) + S(`M${f(x)} ${f(by - 70)}L${f(x - 26)} ${f(by - 108)}`, trD, 1.5, ' opacity="0.4"');
  const blobs = [[0, -150, 58], [-46, -124, 42], [46, -122, 44], [-24, -176, 38], [28, -178, 40], [0, -112, 40]];
  s += blobs.map(([dx, dy, r]) => C(x + dx, by + dy, r + 3.5, leafOl)).join('');
  s += blobs.map(([dx, dy, r]) => C(x + dx, by + dy, r, leaf)).join('');
  s += P(`M${f(x + 6)} ${f(by - 96)}Q${f(x + 70)} ${f(by - 98)} ${f(x + 82)} ${f(by - 140)}Q${f(x + 58)} ${f(by - 110)} ${f(x + 4)} ${f(by - 102)}Z`, leafD, ' opacity="0.7"');
  s += C(x + 46, by - 128, 34, leafD, ' opacity="0.4"');
  s += E(x - 30, by - 180, 22, 12, leafL, ' opacity="0.6" transform="rotate(-25 ' + f(x - 30) + ' ' + f(by - 180) + ')"');
  const fruit = tone(m, '#F2B4A4'), fruitOl = dk(fruit, 0.35);
  for (const [dx, dy] of [[-40, -128], [-10, -160], [22, -138], [48, -114], [-30, -100], [34, -172], [8, -112], [-56, -150]]) {
    s += C(x + dx, by + dy, 6.5, fruit, OL(fruitOl, 1.8)) + C(x + dx - 2, by + dy - 2, 1.8, '#FFFFFF', ` opacity="${m === 'night' ? 0.3 : 0.8}"`);
  }
  if (m === 'sunset') s += S(`M${f(x + 58)} ${f(by - 176)}A58 58 0 0 1 ${f(x + 90)} ${f(by - 120)}`, RIM.sunset, 4, ' opacity="0.7"');
  return s;
}
function sunflower(m, x, by, h, sz, seedN) {
  const st = tone(m, '#8EAF78'), stD = dk(st, 0.35), pet = tone(m, '#F2DC8E'), petD = dk(pet, 0.3), cen = tone(m, '#8F7057');
  const r = rng(seedN), hx = x + (r() - 0.5) * 8, hy = by - h;
  let s = S(`M${f(x)} ${f(by)}Q${f(x + 3)} ${f(by - h * 0.5)} ${f(hx)} ${f(hy)}`, stD, 6) + S(`M${f(x)} ${f(by)}Q${f(x + 3)} ${f(by - h * 0.5)} ${f(hx)} ${f(hy)}`, st, 3.4);
  for (const [k, side] of [[0.45, -1], [0.65, 1]]) { const ly = by - h * k, lx = x + 2; s += P(`M${f(lx)} ${f(ly)}Q${f(lx + side * 14)} ${f(ly - 14)} ${f(lx + side * 22)} ${f(ly - 4)}Q${f(lx + side * 12)} ${f(ly + 4)} ${f(lx)} ${f(ly)}Z`, st, OL(stD, 1.6)); }
  let pts = ''; for (let i = 0; i < 12; i++) { const a = i * TAU / 12 + r() * 0.1; pts += E(hx + Math.cos(a) * sz * 0.72, hy + Math.sin(a) * sz * 0.72, sz * 0.42, sz * 0.2, pet, OL(petD, 1.3) + ` transform="rotate(${f(a * 180 / Math.PI)} ${f(hx + Math.cos(a) * sz * 0.72)} ${f(hy + Math.sin(a) * sz * 0.72)})"`); }
  s += pts + C(hx, hy, sz * 0.46, cen, OL(dk(cen, 0.35), 1.6)) + C(hx - sz * 0.14, hy - sz * 0.14, sz * 0.12, lt(cen, 0.35));
  return s;
}
function bush(m, x, by, w, seedN, col = '#A9C48F') {
  const c = tone(m, col), ol = dk(c, 0.3), r = rng(seedN); let s = '', o = '';
  const n = Math.max(2, Math.round(w / 22));
  const bl = []; for (let i = 0; i < n; i++) { const t = n === 1 ? 0.5 : i / (n - 1); bl.push([x - w / 2 + t * w, by - 10 - Math.sin(t * Math.PI) * w * 0.18 - r() * 6, 14 + Math.sin(t * Math.PI) * w * 0.14 + r() * 4]); }
  o = bl.map(([a, b, rr]) => C(a, b, rr + 2.6, ol)).join(''); s = bl.map(([a, b, rr]) => C(a, b, rr, c)).join('');
  s += bl.filter((_, i) => i % 2 === 0).map(([a, b, rr]) => C(a - rr * 0.3, b - rr * 0.35, rr * 0.35, lt(c, 0.28), ' opacity="0.7"')).join('');
  return o + s + R(x - w / 2 - 6, by - 10, w + 12, 10, c);
}
function pond(m, x, y) {
  const water = tone(m, '#BFDCDD'), rimC = tone(m, '#C4B79A'), ol = dk(rimC, 0.35);
  let s = E(x, y, 104, 19, rimC, OL(ol, 2.5)) + E(x, y + 1, 96, 15, water);
  s += E(x - 10, y - 4, 70, 5, lt(water, 0.5), ` opacity="${m === 'night' ? 0.25 : 0.7}"`);
  if (m === 'sunset') s += E(x + 30, y + 3, 40, 3, RIM.sunset, ' opacity="0.7"');
  if (m === 'night') s += E(x + 20, y + 2, 26, 3, '#E6E9F7', ' opacity="0.35"');
  const pad = tone(m, '#A7C48F');
  s += P(`M${f(x + 44)} ${f(y + 5)}a13 5 0 1 1 1 0.1l-1 -4Z`, pad, OL(dk(pad, 0.3), 1.4)) + P(`M${f(x - 62)} ${f(y + 3)}a10 4 0 1 1 1 0.1l-1 -3Z`, pad, OL(dk(pad, 0.3), 1.4));
  s += C(x + 50, y + 1, 3, tone(m, '#F6D2DA'));
  // reeds at the left end
  const rd = tone(m, '#98B07C'), cat = tone(m, '#A9876A');
  s += S(`M${f(x - 98)} ${f(y + 6)}Q${f(x - 100)} ${f(y - 22)} ${f(x - 104)} ${f(y - 40)}M${f(x - 90)} ${f(y + 6)}Q${f(x - 90)} ${f(y - 20)} ${f(x - 86)} ${f(y - 34)}M${f(x - 94)} ${f(y + 6)}L${f(x - 95)} ${f(y - 26)}`, rd, 3);
  s += E(x - 104, y - 38, 3, 8, cat) + E(x - 86, y - 33, 3, 7, cat);
  // a little cream duck
  const dc = tone(m, '#FBF4E2'), dol = dk(dc, 0.42), bill = tone(m, '#E8C08E');
  const dx = x + 8, dy = y - 3;
  s += P(`M${f(dx - 16)} ${f(dy)}Q${f(dx - 18)} ${f(dy - 12)} ${f(dx - 6)} ${f(dy - 11)}Q${f(dx + 2)} ${f(dy - 10)} ${f(dx + 4)} ${f(dy - 6)}Q${f(dx + 4)} ${f(dy - 20)} ${f(dx + 12)} ${f(dy - 20)}Q${f(dx + 19)} ${f(dy - 20)} ${f(dx + 18)} ${f(dy - 12)}Q${f(dx + 16)} ${f(dy - 6)} ${f(dx + 14)} ${f(dy)}Z`, dc, OL(dol, 2));
  s += P(`M${f(dx + 18)} ${f(dy - 15)}l7 1.5l-7 2.5Z`, bill, OL(dk(bill, 0.35), 1.2)) + C(dx + 13, dy - 15, 1.6, '#3A2E2A');
  s += P(`M${f(dx - 10)} ${f(dy - 8)}Q${f(dx - 3)} ${f(dy - 9)} ${f(dx)} ${f(dy - 4)}`, 'none', OL(dol, 1.4));
  s += E(dx, dy + 1, 18, 2.5, lt(water, 0.4), ' opacity="0.8"');
  return s;
}
function tuft(m, x, y, sc = 1, col) { // tiny grass blades
  const c = col || tone(m, GRASS_D);
  return S(`M${f(x - 6 * sc)} ${f(y)}Q${f(x - 5 * sc)} ${f(y - 7 * sc)} ${f(x - 9 * sc)} ${f(y - 12 * sc)}M${f(x)} ${f(y)}Q${f(x)} ${f(y - 9 * sc)} ${f(x + 1 * sc)} ${f(y - 15 * sc)}M${f(x + 6 * sc)} ${f(y)}Q${f(x + 6 * sc)} ${f(y - 7 * sc)} ${f(x + 10 * sc)} ${f(y - 11 * sc)}`, c, 2.2 * Math.max(0.8, sc));
}
function clover(m, x, y, s = 1, pink = false) {
  const c = tone(m, pink ? '#F6D9E2' : '#FBF8EE'), ol = dk(c, 0.25);
  let o = ''; for (let i = 0; i < 5; i++) { const a = i * TAU / 5 - Math.PI / 2; o += C(x + Math.cos(a) * 3.2 * s, y + Math.sin(a) * 3.2 * s, 2.6 * s, c, OL(ol, 0.8)); }
  return o + C(x, y, 1.6 * s, tone(m, '#EED48E'));
}
function pebble(m, x, y, r, rot) {
  const c = tone(m, '#D6D0C2'), ol = dk(c, 0.32);
  return E(x, y, r * 1.3, r * 0.8, c, OL(ol, 1.6) + ` transform="rotate(${f(rot)} ${f(x)} ${f(y)})"`) + E(x - r * 0.35, y - r * 0.3, r * 0.45, r * 0.22, '#FFFFFF', ` opacity="${m === 'night' ? 0.2 : 0.6}"`);
}
function firefly(x, y, r) { return C(x, y, r * 3.2, 'url(#ffglow)') + C(x, y, r, '#FFF3B8'); }

// ---------------- FAR (0 0 1200 420) ----------------
const FAR_ROWS = [
  [248, [[20, 1, 0.3], [10, 2, 1.0], [6, 3, 2.2]]],
  [292, [[16, 1, 2.1], [11, 2, 0.2], [5, 4, 1.0]]],
  [334, [[12, 2, 1.5], [8, 3, 0.4], [3, 5, 2.0]]],
];
function far(m) {
  let defs = RG('wglow', [[0, GLOW, 0.75], [1, GLOW, 0]]);
  let s = '';
  const r = rng(11);
  FAR_ROWS.forEach(([base, comps], row) => {
    const col = farCol(m, row), id = 'h' + row;
    defs += `<clipPath id="${id}"><path d="${hillPath(base, comps, 420)}"/></clipPath>`;
    // tree line along the back of this row (before the hill so trunks hide)
    if (row < 2) {
      const tc = mix(col, dk(tone(m, '#90AE8A'), 0.1), row === 0 ? 0.28 : 0.36);
      let tl = '';
      const segs = row === 0 ? [[60, 300], [520, 760], [980, 1140]] : [[200, 420], [700, 900]];
      for (const [a, b] of segs) for (let x = a; x <= b; x += 13 + r() * 6) { const y = ridge(x, base, comps) + 4, rr = (row === 0 ? 8 : 10) + r() * 5; tl += wrap(x, rr, xx => C(xx, y - rr * 0.5, rr, tc)); }
      s += tl;
    }
    s += P(hillPath(base, comps, 420), col);
    // patchwork fields (row 1 and 2): slanted bands clipped to the hill, slightly lighter/darker + crop dots
    if (row > 0) {
      let fb = ''; let x = 0; let k = 0;
      const widths = row === 1 ? [130, 90, 160, 110, 140, 120, 100, 150, 160] : [170, 120, 150, 140, 110, 180, 130, 200];
      const total = widths.reduce((a, b) => a + b, 0), sc = W / total;
      for (const w0 of widths) {
        const w = w0 * sc, tnt = [lt(col, 0.14), dk(col, 0.06), mix(col, tone(m, '#D8CF9E'), 0.3), col][k % 4];
        const sk = (k % 2 ? 1 : -1) * 30;
        const band = xx => P(poly([[xx, 420], [xx + sk, base - 40], [xx + w + sk, base - 40], [xx + w, 420]]), tnt);
        fb += band(x) + band(x - W) + band(x + W);
        if (k % 3 === 1) { // crop rows
          let cr = ''; for (let i = 1; i < 5; i++) { const xx = x + w * i / 5; cr += `M${f(xx)} 420L${f(xx + sk)} ${f(base - 40)}`; }
          fb += S(cr, dk(tnt, 0.08), 1.4, ' opacity="0.5"');
          let cr2 = ''; for (let i = 1; i < 5; i++) { const xx = x + w * i / 5 - W; cr2 += `M${f(xx)} 420L${f(xx + sk)} ${f(base - 40)}`; } fb += S(cr2, dk(tnt, 0.08), 1.4, ' opacity="0.5"');
        }
        x += w; k++;
      }
      // hedgerow lines between rows
      s += `<g clip-path="url(#${id})">${fb}</g>`;
    }
    // soft light edge on the ridge
    const rp = []; for (let x = -20; x <= W + 20; x += 10) rp.push([x, ridge(x, base, comps) + 1.5]);
    s += S(line(rp), lt(col, m === 'night' ? 0.08 : 0.3), 2.4, ' opacity="0.8"');
    if (row === 0) { // lone round trees on the back ridge
      for (const tx of [380, 860, 1180]) { const y = ridge(tx, base, comps); const tc = mix(col, tone(m, '#8FAD88'), 0.42); s += wrap(tx, 20, xx => S(`M${f(xx)} ${f(y + 4)}V${f(y - 10)}`, mix(col, tone(m, '#9C8470'), 0.5), 3) + C(xx, y - 20, 13, tc) + C(xx - 4, y - 24, 4, lt(tc, 0.2))); }
    }
    if (row === 1) { // the far farmhouse + silo
      const hx = 1010, by = ridge(hx, base, comps) + 8;
      const wall = mix(tone(m, '#EFE2D2'), HAZE[m], 0.25), roof = mix(tone(m, '#B88C84'), HAZE[m], 0.3), ol = dk(wall, 0.3);
      s += R(hx - 26, by - 26, 52, 26, wall, OL(ol, 1.6));
      s += P(poly([[hx - 31, by - 25], [hx, by - 46], [hx + 31, by - 25]]), roof, OL(dk(roof, 0.3), 1.6));
      s += R(hx + 12, by - 50, 6, 12, roof);
      for (const wx of [hx - 18, hx + 8]) { s += windowGlow(m, wx + 4, by - 16, 12); s += R(wx, by - 20, 9, 8, lit(m) ? GLOW : mix(tone(m, '#C9D4D6'), HAZE[m], 0.2)); }
      const sc = mix(tone(m, '#D3D2CE'), HAZE[m], 0.3);
      s += R(hx + 40, by - 52, 18, 52, sc, OL(dk(sc, 0.25), 1.4)) + P(`M${f(hx + 39)} ${f(by - 51)}Q${f(hx + 49)} ${f(by - 66)} ${f(hx + 59)} ${f(by - 51)}Z`, mix(tone(m, '#AEB7B8'), HAZE[m], 0.3));
      if (m === 'night') s += P(`M${f(hx + 12)} ${f(by - 52)}q-6 -10 2 -18q8 -8 0 -18`, 'none', OL(lt(HAZE.night, 0.2), 3) + ' opacity="0.35"'); // chimney smoke
    }
  });
  // a hazy veil at the very top of the hills so the far layer melts into the sky
  return svg(W, 420, s, defs, 'far farm hills: bottom-anchored, tileable');
}

// ---------------- MID (0 0 1200 380) ----------------
const MEADOW = [[5, 1, 0.4], [3, 3, 1.1], [2, 4, 2.0]];
const MEADOW_BASE = 232;
function mid(m) {
  const g0 = GROUNDFILL[m];
  let defs = RG('wglow', [[0, GLOW, 0.7], [1, GLOW, 0]]) + RG('ffglow', [[0, '#FFF3A8', 0.75], [1, '#FFE98A', 0]]);
  defs += LG('meadow', [[0, mix(lt(g0, 0.12), HAZE[m], 0.25)], [0.35, g0], [1, g0]]);
  let s = '';
  // back bushes / tree line on the meadow horizon
  s += wrap(40, 80, x => bush(m, x, ridge(x, MEADOW_BASE, MEADOW) + 6, 120, 3, '#A9C48F'));
  s += bush(m, 560, ridge(560, MEADOW_BASE, MEADOW) + 6, 110, 4, '#AFC895');
  s += bush(m, 1110, ridge(1110, MEADOW_BASE, MEADOW) + 6, 90, 5, '#A9C48F');
  // the meadow
  s += P(hillPath(MEADOW_BASE, MEADOW, 380), 'url(#meadow)');
  const mp = []; for (let x = -20; x <= W + 20; x += 10) mp.push([x, ridge(x, MEADOW_BASE, MEADOW) + 1.2]);
  s += S(line(mp), lt(g0, m === 'night' ? 0.06 : 0.35), 2.2, ' opacity="0.8"');
  // buildings
  s += windTower(m, WINDMILL_HUB.x, 270);
  s += silo(m, 886, 268);
  s += barn(m, 760, 270);
  s += hayBlock(m, 652, 272, 46, 26) + hayBlock(m, 640, 248, 40, 24);
  // fence (tileable posts every 50 px) — gaps behind the windmill and barn
  s += fence(m, -50, 250, 236) + fence(m, 400, 600, 236) + fence(m, 950, 1250, 236);
  // hay bales, apple tree, sunflowers
  s += hayRound(m, 1112, 280, 24) + hayRound(m, 1158, 282, 20);
  s += appleTree(m, 1010, 276);
  s += sunflower(m, 214, 276, 66, 13, 1) + sunflower(m, 238, 278, 84, 15, 2) + sunflower(m, 262, 277, 58, 12, 3);
  s += sunflower(m, 1062, 278, 60, 11, 4);
  s += pond(m, 520, 284);
  // tufts + a few clover along the meadow
  const r = rng(77);
  for (let i = 0; i < 26; i++) { const x = (i + r() * 0.6) * W / 26, y = 286 + r() * 60; if (x > 410 && x < 630 && y < 302) continue; s += wrap(x, 12, xx => tuft(m, xx, y, 0.8 + r() * 0.4)); }
  for (let i = 0; i < 10; i++) { const x = r() * W, y = 300 + r() * 60; s += wrap(x, 8, xx => clover(m, xx, y, 0.8, i % 3 === 0)); }
  if (m === 'night') for (const [x, y, rr] of [[230, 180, 2.4], [470, 150, 2], [620, 210, 2.6], [1000, 170, 2.2], [1150, 230, 2], [80, 228, 2.2]]) s += firefly(x, y, rr);
  return svg(W, 380, s, defs, `mid farm: windmill hub {x:${WINDMILL_HUB.x}, y:${WINDMILL_HUB.y}} (draw env/windmill_sails.svg centred here)`);
}

// ---------------- GROUND (0 0 1200 260) ----------------
const GROUND_EDGE = [[3, 2, 0.5], [2, 5, 1.0], [1.2, 9, 2.4]];
const GROUND_TOP = 72;
function ground(m) {
  const g0 = GROUNDFILL[m], g1 = tone(m, GRASS_D);
  let defs = LG('gr', [[0, lt(g0, m === 'night' ? 0.04 : 0.12)], [0.12, g0], [1, g1]]) + RG('ffglow', [[0, '#FFF3A8', 0.75], [1, '#FFE98A', 0]]);
  let s = P(hillPath(GROUND_TOP, GROUND_EDGE, 260, 8), 'url(#gr)');
  // soft mowed stripes (very low contrast) to give the band a gentle depth without busy detail
  for (const [y, h, a] of [[118, 22, 0.16], [176, 26, 0.12]]) s += R(-10, y, W + 20, h, lt(g0, 0.3), ` opacity="${a}"`);
  const ep = []; for (let x = -20; x <= W + 20; x += 8) ep.push([x, ridge(x, GROUND_TOP, GROUND_EDGE) + 1]);
  s += S(line(ep), lt(g0, m === 'night' ? 0.08 : 0.4), 2.6, ' opacity="0.9"');
  const r = rng(5);
  // blades poking up along the top edge (tileable)
  const bc = dk(g0, 0.12);
  for (let i = 0; i < 40; i++) { const x = (i + r() * 0.8) * W / 40, y = ridge(x, GROUND_TOP, GROUND_EDGE) + 4; s += wrap(x, 12, xx => tuft(m, xx, y, 0.9 + r() * 0.5, i % 2 ? bc : g1)); }
  // clover patches near the top edge and near the bottom edge
  for (let i = 0; i < 14; i++) { const x = r() * W, y = (i % 2 ? 84 + r() * 18 : 228 + r() * 22); s += wrap(x, 10, xx => clover(m, xx, y, 0.9 + r() * 0.3, i % 4 === 0)); }
  // pebbles at the edges
  for (let i = 0; i < 12; i++) { const x = r() * W, y = i % 3 === 0 ? 88 + r() * 10 : 240 + r() * 14; s += wrap(x, 10, xx => pebble(m, xx, y, 3 + r() * 3, r() * 60 - 30)); }
  // sparse, faint grass flicks in the calm middle band
  let fl = ''; for (let i = 0; i < 30; i++) { const x = r() * W, y = 110 + r() * 110; fl += wrap(x, 6, xx => `M${f(xx)} ${f(y)}q1 -4 -1 -7M${f(xx + 4)} ${f(y)}q0 -4 2 -6`); }
  s += S(fl, dk(g1, 0.08), 1.6, ' opacity="0.35"');
  if (m === 'sunset') s += S(line(ep.map(([a, b]) => [a, b + 2])), RIM.sunset, 2, ' opacity="0.5"');
  if (m === 'night') for (const [x, y, rr] of [[140, 46, 2.2], [700, 40, 2], [1060, 54, 2.4]]) s += firefly(x, y, rr);
  return svg(W, 260, s, defs, 'ground: short calm grass; grass top edge ~y 72, crates rest near y 232');
}

// ---------------- single sprites ----------------
function windmillSails() {
  const wood = '#EFE0C2', ol = '#A58A64', spar = '#B89870', lat = '#D2BC94', cx = 110, cy = 110;
  let s = '';
  for (let i = 0; i < 4; i++) {
    const a = i * 90 - 45;
    let g = '';
    g += R(-5, -104, 10, 96, spar, OL(dk(spar, 0.35), 2.5) + ' rx="3"');           // the spar (stock)
    g += R(5, -100, 26, 80, wood, OL(ol, 3) + ' rx="4"');                               // sail frame on one side
    let l = ''; for (let y = -88; y < -20; y += 13) l += `M7 ${y}H29`; l += 'M18 -98V-22';
    g += S(l, lat, 2.2);
    g += R(7, -98, 9, 76, '#FFFFFF', ' opacity="0.35" rx="3"');
    g += R(-11, -104, 6, 80, dk(wood, 0.05), OL(ol, 2) + ' rx="2" opacity="0.9"');     // narrow leading board
    s += `<g transform="translate(${cx} ${cy}) rotate(${a})">${g}</g>`;
  }
  s += C(cx, cy, 15, '#A27C62', OL('#6E5244', 3)) + C(cx, cy, 6, '#C9A68A') + C(cx - 4, cy - 4, 3, '#FFFFFF', ' opacity="0.6"');
  return svg(220, 220, s, '', 'windmill sails: rotation centre (110,110)');
}
function hayBale() { // env/rock.svg — a big round bale lying on its side; flat top y 18 across x 20–240; anchor (130,116)
  const c = '#E8CF8A', cd = '#C9A85E', ol = '#9E7F43', hi = '#F6E5B4';
  let s = E(130, 113, 116, 6, '#6E5A3A', ' opacity="0.25"');
  s += P('M20 18H232Q252 18 252 65Q252 112 232 112H28Q8 112 8 65Q8 18 20 18Z', c, OL(ol, 4));
  s += P('M24 92H236Q248 86 250 70V100Q246 112 232 112H28Q12 112 9 96Z', cd, ' opacity="0.55"'); // underside shade
  s += R(22, 22, 200, 12, hi, ' rx="6" opacity="0.8"');                                        // top highlight (flat)
  // straw texture
  const r = rng(9); let st = '';
  for (let i = 0; i < 70; i++) { const x = 22 + r() * 200, y = 36 + r() * 70, a = (r() - 0.5) * 0.5, l = 7 + r() * 8; st += `M${f(x)} ${f(y)}l${f(Math.cos(a) * l)} ${f(Math.sin(a) * l)}`; }
  s += S(st, cd, 1.6, ' opacity="0.85"');
  let st2 = ''; for (let i = 0; i < 30; i++) { const x = 24 + r() * 196, y = 26 + r() * 76; st2 += `M${f(x)} ${f(y)}l${f(6 + r() * 5)} ${f((r() - 0.5) * 3)}`; }
  s += S(st2, hi, 1.4, ' opacity="0.9"');
  // twine bands wrap round the bale
  for (const x of [72, 130, 188]) s += S(`M${x} 19Q${x + 3} 65 ${x} 111`, '#B98F5A', 3.2) + S(`M${x - 1} 22Q${x + 2} 65 ${x - 1} 108`, '#E2C392', 1.2, ' opacity="0.8"');
  // the right end: spiral face (3/4 view)
  s += E(226, 65, 22, 45, c, OL(ol, 3));
  const sp = []; for (let t = 0; t <= 1; t += 0.03) { const a = t * TAU * 2.4, k = 2 + t * 18; sp.push([226 + Math.cos(a) * k, 65 + Math.sin(a) * k * 2.05]); }
  s += S(line(sp), cd, 2, ' opacity="0.9"');
  s += P('M226 20A22 45 0 0 1 248 65A22 45 0 0 1 226 110A18 40 0 0 0 242 65A18 40 0 0 0 226 20Z', cd, ' opacity="0.5"');
  // a few loose strands on top + at the bottom
  s += S('M40 112q-6 3 -12 2M210 112q5 3 12 1', cd, 2);
  return svg(260, 120, s, '', 'hay bale on its side: flat top y 18 (x 20-240), anchor (130,116)');
}
function cloudRide() { // white smiling cloud; carrot sits at (100,30)
  const c = '#FFFCF5', sh = '#E5DCF0', ol = '#B9AECB';
  const puffs = [[100, 62, 34], [58, 86, 32], [142, 86, 32], [30, 116, 24], [170, 116, 24], [100, 100, 44]];
  let s = E(100, 150, 74, 6, '#9A8FB5', ' opacity="0.18"');
  s += puffs.map(([x, y, r]) => C(x, y, r + 4, ol)).join('') + R(28, 112, 144, 30, ol, ' rx="15"');
  s += puffs.map(([x, y, r]) => C(x, y, r, c)).join('') + R(32, 112, 136, 26, c, ' rx="13"');
  s += P('M34 130Q100 150 166 130Q168 136 160 138H40Q32 136 34 130Z', sh);
  s += E(76, 50, 14, 8, '#FFFFFF', ' transform="rotate(-25 76 50)"');
  // face
  s += S('M80 98q6 -7 12 0M108 98q6 -7 12 0', '#5A4A5E', 3.4);
  s += S('M90 110q10 9 20 0', '#5A4A5E', 3.2);
  s += E(72, 112, 8, 5, '#F5B5BE', ' opacity="0.8"') + E(128, 112, 8, 5, '#F5B5BE', ' opacity="0.8"');
  // seat: a tiny soft dip where the carrot rests
  s += E(100, 32, 14, 3, sh, ' opacity="0.7"');
  return svg(200, 200, s, '', 'cloud ride: carrot bottom sits at (100,30)');
}
function beam() { // tileable hay-loft beam 600x60
  const pine = '#DDB57E', d = '#B98A52', ol = '#8E6436', top = '#EED2A2';
  let s = R(-2, 10, 604, 42, pine) + R(-2, 10, 604, 9, top) + R(-2, 44, 604, 8, d, ' opacity="0.55"');
  s += S('M-2 10H602M-2 52H602', ol, 3.5) + S('M-2 19H602', dk(top, 0.15), 1.2, ' opacity="0.6"');
  // grain: periodic over 600
  const gr = (base, a, k, p) => { const pts = []; for (let x = -4; x <= 604; x += 6) pts.push([x, base + a * Math.sin(TAU * k * x / 600 + p)]); return line(pts); };
  s += S(gr(27, 2, 2, 0.4) + gr(35, 1.6, 3, 1.3) + gr(41, 1.2, 1, 2.1), d, 1.6, ' opacity="0.6"');
  for (const [x, y] of [[110, 31], [420, 37]]) s += E(x, y, 9, 4, d, OL(dk(d, 0.25), 1.2) + ' opacity="0.85"') + E(x, y, 4, 1.6, dk(d, 0.3));
  for (const x of [0, 150, 300, 450, 600]) { s += R(x - 9, 14, 18, 34, '#9AA0AC', OL('#5F6573', 2) + ' rx="3"'); s += C(x, 22, 2.6, '#D6DAE2') + C(x, 40, 2.6, '#D6DAE2'); }
  return svg(600, 60, s, '', 'hay-loft beam: tileable horizontally');
}
function trolley() { // rope leaves at (40,52)
  const iron = '#8E97A6', ironD = '#5E6676', wood = '#C99A68', woodD = '#8E6436';
  let s = '';
  for (const x of [22, 58]) s += C(x, 12, 10, iron, OL(ironD, 3)) + C(x, 12, 3.5, '#D6DAE2');
  s += R(14, 14, 52, 9, iron, OL(ironD, 2.5) + ' rx="3"');
  s += R(18, 22, 44, 20, wood, OL(woodD, 3) + ' rx="5"') + R(22, 25, 36, 5, '#E8C79A', ' rx="2" opacity="0.8"');
  s += C(40, 34, 7, '#B7BDC8', OL(ironD, 2.5)) + C(40, 34, 2.4, ironD);
  s += S('M40 41V50', '#C9A777', 4) + C(40, 51, 3, '#C9A777', OL('#8E6F45', 1.5));
  return svg(80, 60, s, '', 'trolley: rope leaves at (40,52)');
}
function sun() {
  const defs = RG('sg', [[0, '#FFF6D6', 0.95], [0.45, '#FFEFB8', 0.55], [1, '#FFE9A8', 0]]);
  let s = C(100, 100, 98, 'url(#sg)');
  let rays = ''; for (let i = 0; i < 12; i++) { const a = i * TAU / 12; rays += `M${f(100 + Math.cos(a) * 58)} ${f(100 + Math.sin(a) * 58)}L${f(100 + Math.cos(a) * 70)} ${f(100 + Math.sin(a) * 70)}`; }
  s += S(rays, '#FFE7A0', 6, ' opacity="0.8"');
  s += C(100, 100, 46, '#FFE59A', OL('#F2CC79', 3)) + C(100, 100, 38, '#FFF0BE') + C(86, 86, 12, '#FFFBEA', ' opacity="0.8"');
  return svg(200, 200, s, defs, 'soft sun');
}
function moon() {
  const defs = RG('mg', [[0, '#FFF6D8', 0.45], [1, '#FFF6D8', 0]]);
  let s = C(80, 80, 78, 'url(#mg)');
  const d = 'M98 26A56 56 0 1 0 128 118A44 44 0 1 1 98 26Z';
  s += P(d, '#FFF1C4', OL('#E3C98A', 3.5));
  s += C(62, 118, 5, '#EEDCA6', ' opacity="0.7"') + C(58, 52, 3.5, '#EEDCA6', ' opacity="0.7"');
  s += S('M42 76q6 5 12 0', '#7A6A55', 3) + S('M46 96q7 6 14 0', '#7A6A55', 3) + E(38, 88, 6, 3.6, '#F5B5A8', ' opacity="0.75"');
  s += S('M54 44Q62 34 76 30', '#FFFFFF', 3, ' opacity="0.7"');
  return svg(160, 160, s, defs, 'sleepy crescent moon');
}
function cloud(kind) {
  const L = { a: [[80, 104, 46], [140, 80, 58], [205, 92, 50], [256, 112, 36], [120, 118, 40]], b: [[90, 108, 40], [150, 86, 48], [210, 104, 42]], c: [[70, 112, 34], [124, 92, 44], [184, 86, 52], [240, 106, 40]] }[kind];
  const xs = L.map(p => p[0]), x0 = Math.min(...xs) - 30, x1 = Math.max(...xs) + 30;
  let s = L.map(([x, y, r]) => C(x, y, r, '#FFFFFF')).join('') + R(x0, 112, x1 - x0, 32, '#FFFFFF', ' rx="16"');
  s += P(`M${x0 + 4} 132Q${(x0 + x1) / 2} 150 ${x1 - 4} 132V140Q${x1 - 6} 144 ${x1 - 16} 144H${x0 + 16}Q${x0 + 6} 144 ${x0 + 4} 140Z`, '#E8E8F2', ' opacity="0.9"');
  s += L.slice(0, 2).map(([x, y, r]) => E(x - r * 0.3, y - r * 0.45, r * 0.35, r * 0.18, '#FFFFFF', ' opacity="0.9"')).join('');
  return svg(320, 170, s, '', 'white cloud (tinted by the renderer)');
}

// ---------------- particles (0 0 32 32) ----------------
function particles() {
  const p = {};
  const star4 = (x, y, s, col) => P(`M${x} ${y - s}Q${x + s * 0.2} ${y - s * 0.2} ${x + s} ${y}Q${x + s * 0.2} ${y + s * 0.2} ${x} ${y + s}Q${x - s * 0.2} ${y + s * 0.2} ${x - s} ${y}Q${x - s * 0.2} ${y - s * 0.2} ${x} ${y - s}Z`, col);
  p.sparkle = svg(32, 32, C(16, 16, 9, '#FFF6D0', ' opacity="0.35"') + star4(16, 16, 14, '#FFF3C2') + star4(16, 16, 8, '#FFFFFF'));
  p.dew = svg(32, 32, P('M16 4Q24 15 24 20A8 8 0 0 1 8 20Q8 15 16 4Z', '#DDF0F7', OL('#A7CADB', 1.8)) + E(13, 18, 2.2, 3.4, '#FFFFFF') + star4(23, 8, 5, '#FFFFFF'));
  p.pollen = svg(32, 32, RG('pg', [[0, '#FFF4C0', 1], [0.6, '#F8E39A', 0.8], [1, '#F8E39A', 0]]).replace(/^/, '<defs>').replace(/$/, '</defs>') + C(16, 16, 14, 'url(#pg)') + C(16, 16, 5, '#F6E2A0') + C(14.5, 14.5, 1.8, '#FFFFFF'));
  p.petal = svg(32, 32, P('M16 3C24 8 26 18 16 29C6 18 8 8 16 3Z', '#F8D6DF', OL('#DDA8B6', 1.6)) + S('M16 7V24', '#E9BAC6', 1.4) + E(13, 12, 2, 4, '#FFFFFF', ' opacity="0.7"'));
  p.leaf = svg(32, 32, P('M5 26C5 12 14 4 28 4C28 18 20 27 5 26Z', '#AFC793', OL('#7F9A68', 1.8)) + S('M6 25Q16 16 26 6M14 17l-1 -6M19 12l5 1M10 21l6 1', '#8AA673', 1.4));
  p.fluff = svg(32, 32, (() => { let s = S('M16 30V16', '#C6BCA8', 1.6); let r = ''; for (let i = 0; i < 12; i++) { const a = Math.PI + i * Math.PI / 11; r += `M16 14L${f(16 + Math.cos(a) * 12)} ${f(14 + Math.sin(a) * 12)}`; } s += S(r, '#FFFFFF', 1.3, ' opacity="0.95"'); for (let i = 0; i < 12; i++) { const a = Math.PI + i * Math.PI / 11; s += C(16 + Math.cos(a) * 12, 14 + Math.sin(a) * 12, 1.6, '#FFFFFF'); } return s + C(16, 15, 2.2, '#D9CFB8'); })());
  p.firefly = svg(32, 32, RG('fg', [[0, '#FFF6B0', 1], [0.35, '#FFE98A', 0.75], [1, '#FFE07A', 0]]).replace(/^/, '<defs>').replace(/$/, '</defs>') + C(16, 16, 15, 'url(#fg)') + C(16, 16, 4.2, '#FFFBE0'));
  p.puff = svg(32, 32, C(11, 19, 8, '#F1E4C4', ' opacity="0.9"') + C(20, 15, 9, '#F5EAD0', ' opacity="0.9"') + C(22, 22, 6.5, '#EBDDBA', ' opacity="0.9"') + C(17, 13, 3, '#FFFFFF', ' opacity="0.7"'));
  p.dust = svg(32, 32, S('M6 22L26 10', '#C9A85E', 4.4) + S('M6 22L26 10', '#EED596', 2.4) + S('M14 20l5 4', '#E0C27A', 1.8));
  p.confetti_a = svg(32, 32, P('M16 3C25 8 27 18 16 29C5 18 7 8 16 3Z', '#FFFFFF') + P('M16 29C24 20 24 11 19 6C22 12 21 21 16 29Z', '#DADADA') + E(12.5, 12, 2, 3.6, '#FFFFFF'));
  p.confetti_b = svg(32, 32, (() => { let s = ''; for (let i = 0; i < 5; i++) { const a = i * TAU / 5 - Math.PI / 2; s += C(16 + Math.cos(a) * 7, 16 + Math.sin(a) * 7, 6.4, '#FFFFFF'); } return s + C(16, 16, 4.6, '#DCDCDC') + C(16, 16, 3, '#F2F2F2'); })());
  p.star = svg(32, 32, (() => { const pts = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 6.4 : 14; pts.push([16 + Math.cos(a) * r, 17 + Math.sin(a) * r]); } return P(poly(pts), '#FFF0B0', OL('#E8C86A', 1.8)) + C(13, 13, 2, '#FFFFFF'); })());
  p.butterfly = svg(32, 32, P('M16 15C10 3 2 6 4 13C5 17 11 17 16 16Z', '#E6CCF0', OL('#B497C4', 1.5)) + P('M16 15C22 3 30 6 28 13C27 17 21 17 16 16Z', '#E6CCF0', OL('#B497C4', 1.5)) +
    P('M16 17C11 18 6 22 8 26C10 28 14 24 16 19Z', '#F7D3DF', OL('#C99AAE', 1.5)) + P('M16 17C21 18 26 22 24 26C22 28 18 24 16 19Z', '#F7D3DF', OL('#C99AAE', 1.5)) +
    C(9, 11, 2, '#FFF6FB') + C(23, 11, 2, '#FFF6FB') + E(16, 18, 1.8, 6.5, '#8C7486') + S('M15 11Q13 6 11 5M17 11Q19 6 21 5', '#8C7486', 1.1));
  return p;
}

// ---------------- main ----------------
const OLD = ['env/cloud_rain', 'env/rays', 'env/surface', 'env/rainbow', 'env/jelly_ride',
  ...['sunny', 'breezy', 'rain', 'rainbow'].flatMap(m => ['far', 'mid', 'ground'].map(l => `env/${l}_${m}`)),
  'particles/bubble', 'particles/splash', 'particles/raindrop', 'particles/sugar', 'particles/wrapper_a', 'particles/wrapper_b', 'particles/blossom'];
function main() {
  const out = {};
  for (const m of MOODS) { out[`env/far_${m}`] = far(m); out[`env/mid_${m}`] = mid(m); out[`env/ground_${m}`] = ground(m); }
  out['env/windmill_sails'] = windmillSails(); out['env/rock'] = hayBale(); out['env/cloud_ride'] = cloudRide();
  out['env/beam'] = beam(); out['env/trolley'] = trolley(); out['env/sun'] = sun(); out['env/moon'] = moon();
  for (const k of ['a', 'b', 'c']) out['env/cloud_' + k] = cloud(k);
  const parts = particles(); for (const k of Object.keys(parts)) out['particles/' + k] = parts[k];
  fs.mkdirSync(path.join(A, 'env'), { recursive: true }); fs.mkdirSync(path.join(A, 'particles'), { recursive: true });
  let bad = [];
  for (const [k, v] of Object.entries(out)) {
    if (/<text|<script|href=|font-family|@import|url\((?!#)/.test(v)) throw new Error('forbidden content in ' + k);
    if ((v.match(/feGaussianBlur/g) || []).length > 1) throw new Error('too many blurs in ' + k);
    fs.writeFileSync(path.join(A, k + '.svg'), v);
    if (k.startsWith('env/') && /_(morning|noon|sunset|night)$/.test(k)) {
      const cols = [...new Set((v.match(/#[0-9A-F]{6}/gi) || []).map(c => c.toUpperCase()))].filter(c => c !== GLOW && !['#FFF3A8', '#FFE98A', '#FFF3B8'].includes(c));
      const hi = cols.filter(c => hsvSat(c) > 0.45); if (hi.length) bad.push(k + ': ' + hi.join(' '));
    }
  }
  for (const o of OLD) { const p = path.join(A, o + '.svg'); if (fs.existsSync(p)) fs.unlinkSync(p); }
  console.log('wrote', Object.keys(out).length, 'svgs;', bad.length ? 'SATURATION > 0.45:\n  ' + bad.join('\n  ') : 'all env layer colours saturation ≤ 0.45');
  console.log('windmill hub (mid_* units):', JSON.stringify(WINDMILL_HUB));
  console.log('GROUNDFILL', JSON.stringify(GROUNDFILL)); console.log('FARFILL', JSON.stringify(FARFILL));
}
module.exports = { MOODS, SKY, GROUNDFILL, FARFILL, GROUND: GROUNDFILL, WINDMILL_HUB, HAZE };
if (require.main === module) main();
