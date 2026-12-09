// Lala's Little Digger: mountain-lake CAMP environment + particle art generator (100 % original, hand-laid flat-cartoon
// SVG; web references were only used to study how flat camp scenes layer their ranges — nothing copied).
// Writes game/assets/default/env/{far,mid,ground}_{morning,noon,sunset,night}.svg, env/{sun,moon,cloud_a,cloud_b}.svg and
// game/assets/default/particles/{snow,sand,dust,petal,fluff,leaf_a,leaf_b,sparkle,star,mote,confetti_a,confetti_b,dot,
// feather,drop,heart}.svg. Any other env / particle file is deleted.
// Usage: node tools/art_env.js        Preview scenes + seam proof + recipe: node tools/env_scenes.js      (DESIGN §4.3)
//
// Tiling: every layer is 1200 wide. Height fields use periodic distances (modulo 1200) and integer-period sines, and every
// prop that crosses x = 0 / 1200 is drawn twice (at x and x -/+ 1200), so both edges match pixel for pixel.
// Colour rule (DESIGN §3): calm and a bit desaturated (blue-grey mountains, teal-grey pines, cream tent, pale sand) so the
// 7 answer colours pop; the campfire flame stays SMALL and muted (never a big answer-orange area).
//
// Layer anchors (see env_scenes.js envLayout() for the screen maths):
//   far    0 0 1200 720 : back range with snowy peaks (FAR_ANCHOR = the highest peak tip), front blue-grey range, a forested
//                         foothill band with a pine-serrated edge, the far shore LAKE_TOP = 612 (= FAR_HORIZON, where the
//                         lake mist sits), the calm lake below with mirrored reflections + shimmer strokes down to 720.
//                         FAR_BASE = 690 lands on the dig-site horizon sandY. Transparent above the mountains.
//   mid    0 0 1200 300 : the near shore: a low bank, pine clusters, the canvas tent (MID_TENT), stone-ring campfire
//                         (MID_FIRE), log bench, wooden canoe + paddle, rocks, reeds; bases on MID_BASE = 290.
//   ground 0 0 1200 260 : the sandy lakeshore dig site. Transparent above a soft edge (y ≈ 14…36); GROUND_LINE = 30 =
//                         horizon; the sand fades to GROUND_BOTTOM[m] at the bottom row (render fills below).
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const W = 1200;
const MOODS = ['morning', 'noon', 'sunset', 'night'];
const FAR_BASE = 690, MID_BASE = 290, GROUND_LINE = 30, LAKE_TOP = 612, FAR_HORIZON = LAKE_TOP;
const FAR_ANCHOR = { x: 268, y: 372 };                 // the tallest snowy peak tip = highest far pixel (far-tile coords)
const MID_TENT = { x: 330, y: 266, door: { x: 318, y: 238 } };   // tent base centre + door centre (night glow) in mid coords
const MID_FIRE = { x: 478, y: 272, r: 34 };            // campfire centre (flame base) + glow radius in mid coords
const f = n => (Math.round(n * 10) / 10).toString();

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
const line = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L');
const stops = s => s.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a !== 1 ? ` stop-opacity="${a}"` : ''}/>`).join('');
const rg = (id, s, extra = '') => `<radialGradient id="${id}"${extra}>${stops(s)}</radialGradient>`;
const lg = (id, s, extra = '') => `<linearGradient id="${id}"${extra}>${stops(s)}</linearGradient>`;
const V = ' x1="0" y1="0" x2="0" y2="1"';
function svg(w, h, body, defs = '', comment = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${comment ? `<!-- ${comment} -->` : ''}${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
}
// draw fn(x) once, plus a wrapped copy if it crosses an edge (half = half width of the thing)
const both = (fn, x, half) => fn(x) + (x + half > W ? fn(x - W) : '') + (x - half < 0 ? fn(x + W) : '');
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const sd = (x, c) => { let d = (x - c) % W; if (d > W / 2) d -= W; if (d < -W / 2) d += W; return d; };   // signed periodic
const per = (x, k, ph = 0) => Math.sin(2 * Math.PI * x * k / W + ph);                                     // integer-period sine
// periodic soft bumps: base + Σ h·gauss (asymmetric widths)
const bumps = (list, base) => x => base + list.reduce((s, [c, h, wl, wr]) => { const d = sd(x, c), w = d < 0 ? wl : (wr || wl); return s + h * Math.exp(-(d / w) * (d / w)); }, 0);
// periodic mountain range: base − max over peaks of a rounded-tip, slightly concave profile + small rocky jaggies
const range = (peaks, base, jag = 0) => x => {
  let best = 0, frac = 0;
  for (const [c, top, wl, wr, r = 16] of peaks) {
    const d = sd(x, c), w = d < 0 ? wl : wr, rr = Math.sqrt(d * d + r * r) - r, p = Math.max(0, 1 - rr / w), h = (base - top) * Math.pow(p, 1.25);
    if (h > best) { best = h; frac = p; }
  }
  return base - best + jag * frac * (0.6 * per(x, 37) + 0.4 * per(x, 91, 1));
};
const fillUnder = (y, yb, step = 3) => { const p = [[0, yb]]; for (let x = 0; x <= W; x += step) p.push([x, y(x)]); p.push([W, yb]); return poly(p); };
const edge = (y, dy = 0, step = 3) => { const p = []; for (let x = 0; x <= W; x += step) p.push([x, y(x) + dy]); return line(p); };

// ---------------- palettes ----------------
// sky gradient stops per mood (render paints them from y 0 to the dig-site horizon sandY; below that, the last stop)
const SKY = {
  morning: [[0, '#CFE3F0'], [0.62, '#ECE4E6'], [1, '#F6E9DA']],
  noon: [[0, '#8FCBEF'], [1, '#E4F2F6']],
  sunset: [[0, '#B99BC6'], [0.5, '#F3B98A'], [1, '#F9DEBB']],
  night: [[0, '#17204A'], [1, '#33447A']],
};
// dig-site sand near the horizon and its bottom colour (fill below the tile). Slightly darker than the code-drawn mounds
// (#E9D8B4; night #A9A6BE) so the mounds separate from the ground.
const SAND = { morning: '#E3CFA9', noon: '#E5D1AA', sunset: '#E4CBA3', night: '#9490AC' };
const GROUND_BOTTOM = { morning: '#D8C29A', noon: '#DAC59C', sunset: '#D7BD97', night: '#7F7B98' };
// mood grading: base colours mixed toward TINT[m] by t, then far things hazed toward HAZE[m]
const TINT = { morning: ['#F2D8D2', 0.07], noon: ['#FFFFFF', 0], sunset: ['#D39A86', 0.16], night: ['#2A3670', 0.56] };
const HAZE = { morning: '#E4E6EE', noon: '#D8EAF3', sunset: '#EEC4AC', night: '#3C4C80' };
const RIM = { morning: '#FFF4EA', noon: '#FFFFFF', sunset: '#FFDDB8', night: '#C9D0EE' };
// lake water per mood: [far-shore light, mid, near]
const LAKE = {
  morning: ['#D6E2EA', '#AFC7D4', '#93B3C3'],
  noon: ['#BFE0EC', '#8EC0D3', '#6FA7BE'],
  sunset: ['#F2CDB0', '#C9A7B1', '#9C8FA8'],
  night: ['#3E5286', '#2C3D6C', '#22315A'],
};
const tone = (m, c, haze = 0) => mix(mix(c, TINT[m][0], TINT[m][1]), HAZE[m], haze);
const dk = (c, t = 0.3) => mix(c, '#2E2A30', t), lt = (c, t = 0.3) => mix(c, '#FFFFFF', t);
const BASE = {
  mtnBack: '#A3B1C5', mtnBackSh: '#8494AE', mtnFront: '#8293AB', mtnFrontSh: '#677894',
  snow: '#F6F8FB', snowSh: '#D3DCEA',
  forest: '#5F8573', forestDk: '#476A5C', pine: '#5C8468', pineDk: '#3F6550', pineOl: '#2F4B3D', pineLt: '#86A88A',
  trunk: '#8A6143', trunkDk: '#5E4030',
  tent: '#EFE3C8', tentSh: '#D5C3A0', tentOl: '#9A8460', door: '#6E9A9A', doorDk: '#4B7272',
  wood: '#B08A62', woodDk: '#7E5A36', woodLt: '#D2AF84', canoe: '#B98A5E', canoeDk: '#86603E',
  stone: '#A8A79F', stoneSh: '#8A8980', stoneOl: '#6E6D66',
  grass: '#8FA26E', grassDk: '#6C8152', reed: '#9AA872',
  pebble: '#B9B2A6', pebbleSh: '#9A9387', needle: '#7D8B5E', needleDry: '#A98E62',
  lilac: '#C3B4D3', cream: '#F3EBD3', blush: '#E9C3BE',
};
const LIT = '#F6D48A';   // the warm glow inside the tent at night
const FIRE = { morning: 0.35, noon: 0.2, sunset: 0.75, night: 1 };   // flame size / glow per mood (small, muted)

// =====================================================================================================
// FAR (0 0 1200 720), bottom anchored: mountains + lake
// =====================================================================================================
function mountains(m, id, peaks, base, haze, col, colSh, snowY, jag) {
  const y = range(peaks, base, jag);
  const body = tone(m, col, haze), sh = tone(m, colSh, haze);
  const snow = tone(m, BASE.snow, haze * 0.8), snowSh = tone(m, BASE.snowSh, haze * 0.8);
  const ol = tone(m, dk(colSh, 0.25), haze);
  let defs = `<clipPath id="${id}"><path d="${fillUnder(y, 720)}"/></clipPath>`;
  // shaded right faces: from each tip down the right slope; the inner boundary is a soft ridge line going down-right
  let shd = '';
  for (const [c, top, wl, wr] of peaks) {
    shd += both(xx => {
      const pts = [[xx, top - 2]];
      for (let k = 1; k <= 12; k++) { const x = xx + wr * k / 12; pts.push([x, y(x) - 1]); }
      pts.push([xx + wr, 720], [xx + wr * 0.18, 720]);
      // the ridge from the base back up to the tip (a gentle zig-zag = rocky ridge)
      for (let k = 6; k >= 1; k--) { const t = k / 6; pts.push([xx + wr * 0.18 * t + (k % 2 ? 4 : -3), top + (720 - top) * t * 0.9]); }
      return poly(pts);
    }, c, Math.max(wl, wr) + 4);
  }
  defs += `<clipPath id="${id}s"><path d="${shd}"/></clipPath>`;
  const sl = x => snowY + 7 * per(x, 23) + 5 * per(x, 61, 2) + 4 * Math.abs(per(x, 140, 0.5));   // drippy snow line
  const snowPoly = (() => { const p = [[0, 0], [W, 0]]; for (let x = W; x >= 0; x -= 3) p.push([x, sl(x)]); return poly(p); })();
  let o = P(fillUnder(y, 720), body);
  let g = P(shd, sh, ' opacity="0.85"');
  g += P(snowPoly, snow);
  g += `<g clip-path="url(#${id}s)">${P(snowPoly, snowSh)}</g>`;
  // a few rocky gullies on the lit faces (soft)
  let gu = '';
  for (const [c, top, wl] of peaks) for (const u of [-0.55, -0.3]) gu += both(xx => { const x0 = xx + u * wl, y0 = y(x0) + 10; return `M${f(x0)} ${f(y0)}l${f(5)} ${f(26)}l${f(-3)} ${f(22)}`; }, c, wl);
  g += S(gu, sh, 2, ' opacity="0.35"');
  o += `<g clip-path="url(#${id})">${g}</g>`;
  o += S(edge(y, 1.2), RIM[m], 2.2, ` opacity="${m === 'night' ? 0.45 : 0.7}"`);
  o = `<g>${o}</g>` + S(edge(y, 0), ol, 1.2, ' opacity="0.35"');
  return { o, defs, y };
}
// forested foothills with a pine-serrated top edge (tiny triangle trees)
function forestBand(m, base, hills, haze, seed, col, colDk) {
  const r = rng(seed), y0 = bumps(hills, base);
  const trees = []; for (let x = 0; x < W; x += 8 + r() * 7) trees.push([x, 9 + r() * 15]);
  const top = x => { let best = y0(x); for (const [c, h] of trees) { const d = Math.abs(sd(x, c)), yy = y0(c) - h + d * h / 5.5; if (yy < best) best = yy; } return best; };
  const body = tone(m, col, haze), dark = tone(m, colDk, haze);
  let o = P(fillUnder(top, LAKE_TOP + 2, 1.5), body);
  // darker lower half (depth) + a few lighter tree tips catching the light
  o += P(fillUnder(x => y0(x) + 6, LAKE_TOP + 2, 3), dark, ' opacity="0.55"');
  return { o, top };
}
function far(m) {
  const r = rng(11 + MOODS.indexOf(m));
  const night = m === 'night', sunset = m === 'sunset', morning = m === 'morning';
  const sky = SKY[m];
  let o = '', defs = '';
  // 1 back range: tall, hazy, snowy (anchor peak at FAR_ANCHOR)
  const back = mountains(m, 'mb', [[FAR_ANCHOR.x, FAR_ANCHOR.y, 210, 190, 18], [604, 436, 170, 160], [905, 404, 190, 210, 20], [1120, 458, 140, 150]], 616, 0.5, BASE.mtnBack, BASE.mtnBackSh, 452, 3);
  o += back.o; defs += back.defs;
  // a soft haze between the ranges
  defs += lg('hz1', [[0, HAZE[m], 0], [1, HAZE[m], night ? 0.35 : 0.55]], V);
  o += R(0, 470, W, 150, 'url(#hz1)');
  // 2 front range: lower, bluer, a few snow caps on the tallest
  const front = mountains(m, 'mf', [[100, 486, 170, 150], [430, 470, 160, 180, 14], [760, 492, 150, 150], [1000, 462, 170, 160, 14]], 618, 0.26, BASE.mtnFront, BASE.mtnFrontSh, 500, 2.5);
  o += front.o; defs += front.defs;
  // 3 forested foothills along the far shore
  const fb = forestBand(m, LAKE_TOP, [[200, -30, 160, 120], [520, -14, 120], [800, -38, 170, 130], [1080, -20, 120]], 0.14, 71, BASE.forest, BASE.forestDk);
  // haze along the shore (= where render's lake mist sits)
  defs += lg('hz2', [[0, HAZE[m], 0], [0.7, HAZE[m], night ? 0.25 : 0.42], [1, HAZE[m], night ? 0.1 : 0.2]], V);
  o += R(0, LAKE_TOP - 90, W, 92, 'url(#hz2)');
  o += fb.o;
  // 4 the lake: gradient, reflections (mirrored + squashed), shimmer strokes, far-shore light line
  const [wl, wm, wn] = LAKE[m];
  defs += lg('lk', [[0, wl], [0.35, wm], [1, wn]], V);
  o += R(0, LAKE_TOP, W, 720 - LAKE_TOP, 'url(#lk)');
  const mirror = (yf, k) => { const p = [[0, LAKE_TOP]]; for (let x = 0; x <= W; x += 3) p.push([x, LAKE_TOP + (LAKE_TOP - yf(x)) * k]); p.push([W, LAKE_TOP]); return poly(p); };
  o += P(mirror(front.y, 0.62), mix(tone(m, BASE.mtnFront, 0.3), wm, 0.55), ' opacity="0.45"');
  o += P(mirror(fb.top, 0.75), mix(tone(m, BASE.forest, 0.14), wm, 0.4), ' opacity="0.6"');
  // gentle horizontal ripple lines breaking the reflection
  let rp = '';
  for (let i = 0; i < 26; i++) { const x = r() * W, yy = LAKE_TOP + 6 + Math.pow(r(), 0.8) * 96, l = 30 + r() * 80; rp += both(xx => `M${f(xx - l / 2)} ${f(yy)}L${f(xx + l / 2)} ${f(yy)}`, x, l / 2 + 2); }
  const shim = sunset ? '#FFE6BE' : night ? '#C9D2F0' : '#FFFFFF';
  o += S(rp, shim, 2, ` opacity="${sunset ? 0.7 : night ? 0.35 : 0.55}"`);
  o += R(0, LAKE_TOP - 0.5, W, 2.2, lt(wl, 0.4), ` opacity="${night ? 0.4 : 0.8}"`);
  return svg(1200, 720, o, defs, `sky ${sky[0][1]} ${sky[sky.length - 1][1]}${sky.length > 2 ? ' (stops ' + sky.map(s => s[0] + ':' + s[1]).join(' ') + ')' : ''}`);
}

// =====================================================================================================
// MID (0 0 1200 300): the near shore with the camp
// =====================================================================================================
// a pine tree: short trunk + n rounded tiers (bough tips curve up), right side shaded, left edges rim-lit
function pine(m, x, b, h, haze, seed) {
  const r = rng(seed), n = h > 120 ? 5 : 4;
  const pn = tone(m, BASE.pine, haze), pd = tone(m, BASE.pineDk, haze), po = tone(m, BASE.pineOl, haze), pl = tone(m, BASE.pineLt, haze);
  const tr = tone(m, BASE.trunk, haze), trd = tone(m, BASE.trunkDk, haze);
  let o = E(x + 4, b, h * 0.2, 3.5, dk(tone(m, BASE.grass, haze), 0.35), ' opacity="0.3"');
  o += R(x - h * 0.03, b - h * 0.2, h * 0.06, h * 0.2, tr, OL(trd, 1.4));
  for (let i = n - 1; i >= 0; i--) {
    const yt = b - h + i * h * 0.15, yb = b - h * 0.13 - (n - 1 - i) * (h * 0.74 / n), hw = h * (0.12 + 0.085 * i) * (0.92 + r() * 0.16), hh = yb - yt;
    const d = `M${f(x)} ${f(yt)}Q${f(x + hw * 0.42)} ${f(yt + hh * 0.55)} ${f(x + hw)} ${f(yb)}Q${f(x + hw * 0.5)} ${f(yb - hh * 0.1)} ${f(x)} ${f(yb - hh * 0.04)}Q${f(x - hw * 0.5)} ${f(yb - hh * 0.1)} ${f(x - hw)} ${f(yb)}Q${f(x - hw * 0.42)} ${f(yt + hh * 0.55)} ${f(x)} ${f(yt)}Z`;
    o += P(d, pn, OL(po, 1.8));
    o += P(`M${f(x + 1)} ${f(yt + 2)}Q${f(x + hw * 0.42)} ${f(yt + hh * 0.55)} ${f(x + hw - 1)} ${f(yb - 1)}Q${f(x + hw * 0.5)} ${f(yb - hh * 0.1)} ${f(x + hw * 0.08)} ${f(yb - hh * 0.05)}Z`, pd, ' opacity="0.6"');
    o += S(`M${f(x - 2)} ${f(yt + 3)}Q${f(x - hw * 0.4)} ${f(yt + hh * 0.55)} ${f(x - hw + 3)} ${f(yb - 2)}`, pl, 1.8, ' opacity="0.7"');
  }
  return o;
}
function rock(m, x, b, w, h, haze) {
  const c1 = tone(m, BASE.stone, haze), c2 = tone(m, BASE.stoneSh, haze), ol = tone(m, BASE.stoneOl, haze);
  const d = `M${f(x - w / 2)} ${f(b + 1)}Q${f(x - w / 2 - 3)} ${f(b - h * 0.7)} ${f(x - w * 0.12)} ${f(b - h)}Q${f(x + w * 0.32)} ${f(b - h * 1.05)} ${f(x + w / 2)} ${f(b - h * 0.4)}Q${f(x + w / 2 + 3)} ${f(b)} ${f(x + w / 2 - 4)} ${f(b + 1)}Z`;
  return E(x + 4, b + 1, w * 0.6, 3.5, '#000000', ' opacity="0.12"') + P(d, c1, OL(ol, 2)) +
    P(`M${f(x + w * 0.08)} ${f(b + 1)}Q${f(x + w * 0.36)} ${f(b - h * 0.45)} ${f(x + w * 0.3)} ${f(b - h * 0.9)}Q${f(x + w / 2 + 2)} ${f(b - h * 0.4)} ${f(x + w / 2 - 4)} ${f(b + 1)}Z`, c2, ' opacity="0.7"') +
    S(`M${f(x - w * 0.36)} ${f(b - h * 0.55)}Q${f(x - w * 0.25)} ${f(b - h * 0.9)} ${f(x + w * 0.02)} ${f(b - h * 0.93)}`, lt(c1, 0.45), 2.4, ' opacity="0.8"');
}
function tuft(m, x, b, s, col) {
  let d = '';
  for (let i = 0; i < 5; i++) { const u = (i - 2) / 2, hh = (10 + 6 * (1 - Math.abs(u))) * s, lx = x + u * 5 * s; d += `M${f(lx - 1.6 * s)} ${f(b)}Q${f(lx)} ${f(b - hh * 0.6)} ${f(lx + u * 6 * s)} ${f(b - hh)}Q${f(lx + 0.5)} ${f(b - hh * 0.5)} ${f(lx + 1.6 * s)} ${f(b)}Z`; }
  return P(d, col, OL(dk(col, 0.3), 1));
}
function reeds(m, x, b, sc, seed) {
  const r = rng(seed), rc = tone(m, BASE.reed, 0), rd = tone(m, BASE.grassDk, 0), ol = tone(m, dk(BASE.grassDk, 0.3), 0), ct = tone(m, '#8E6A48', 0);
  let bl = '', heads = '';
  for (let i = 0; i < 7; i++) { const u = (i - 3) / 3, hh = (22 + 16 * (1 - Math.abs(u)) + r() * 8) * sc, lx = x + u * 12 * sc, tx = lx + u * 8 * sc + (r() - 0.5) * 5; bl += `M${f(lx - 2 * sc)} ${f(b)}Q${f(lx)} ${f(b - hh * 0.6)} ${f(tx)} ${f(b - hh)}Q${f(lx + 0.8)} ${f(b - hh * 0.5)} ${f(lx + 2 * sc)} ${f(b)}Z`; }
  for (const dx of [-5, 6]) { const hh = 40 * sc, hx = x + dx * sc; heads += S(`M${f(hx)} ${f(b)}L${f(hx + dx * 0.2)} ${f(b - hh)}`, rd, 1.3) + E(hx + dx * 0.2, b - hh - 1, 2.4 * sc + 0.4, 6 * sc, ct, OL(dk(ct, 0.3), 1)); }
  return heads + P(bl, rc, OL(ol, 1.1));
}
function flowers(m, x, b, sc, seed) {
  const r = rng(seed), cols = [BASE.lilac, BASE.cream, BASE.blush];
  let o = tuft(m, x, b, sc * 0.7, tone(m, BASE.grass, 0));
  for (let i = 0; i < 4; i++) { const fx = x + (i - 1.5) * 5 * sc + (r() - 0.5) * 3, fy = b - (8 + r() * 6) * sc, col = cols[(i + seed) % 3]; o += C(fx, fy, 2.4 * sc, col, OL(mix(col, '#5E4A50', 0.35), 0.8)) + C(fx, fy, 0.8 * sc, '#EED9A0'); }
  return o;
}
// the canvas A-frame tent in 3/4 view (front face left, side panel going back right)
function tent(m, x, b) {
  const night = m === 'night';
  const c = tone(m, BASE.tent, 0), sh = tone(m, BASE.tentSh, 0), ol = tone(m, BASE.tentOl, 0), dr = tone(m, BASE.door, 0), drd = tone(m, BASE.doorDk, 0);
  const fl = [x - 80, b], fr = [x + 56, b], A = [x - 12, b - 100], B = [x + 58, b - 92], br = [x + 124, b - 6];
  let o = E(x + 22, b + 2, 118, 7, '#000000', ' opacity="0.14"');
  if (night) o += E(MID_TENT.door.x - MID_TENT.x + x, b - 30, 120, 70, 'url(#tg)');
  // guy ropes + pegs
  o += S(`M${f(A[0])} ${f(A[1])}L${f(x - 116)} ${f(b + 2)}M${f(B[0])} ${f(B[1])}L${f(x + 160)} ${f(b - 2)}`, tone(m, '#B9A985', 0), 1.3, ' opacity="0.8"');
  o += R(x - 118, b - 5, 3, 8, tone(m, BASE.woodDk, 0)) + R(x + 158, b - 9, 3, 8, tone(m, BASE.woodDk, 0));
  // side panel (shaded)
  o += P(poly([A, B, br, fr]), night ? mix(sh, LIT, 0.12) : sh, OL(ol, 2.4));
  o += S(`M${f((A[0] + fr[0]) / 2 + 10)} ${f((A[1] + fr[1]) / 2)}L${f((B[0] + br[0]) / 2 + 6)} ${f((B[1] + br[1]) / 2)}`, ol, 1.2, ' opacity="0.35"');
  // front face
  o += P(poly([fl, A, fr]), night ? mix(c, LIT, 0.22) : c, OL(ol, 2.4));
  // door: a teal-grey triangle, the left flap rolled back (cream curl); night = warm lit inside
  const d0 = [x - 40, b], d1 = [x - 12, b - 70], d2 = [x + 16, b];
  o += P(poly([d0, d1, d2]), night ? LIT : dr, OL(night ? mix(LIT, '#B98A40', 0.5) : drd, 1.8));
  if (night) o += P(poly([[x - 26, b], [x - 12, b - 40], [x + 2, b]]), lt(LIT, 0.45), ' opacity="0.8"');
  else o += P(poly([[x - 12, b - 70], [x - 4, b - 30], [x + 16, b]]), drd, ' opacity="0.45"');
  o += P(`M${f(x - 12)} ${f(b - 70)}Q${f(x - 30)} ${f(b - 40)} ${f(x - 44)} ${f(b - 2)}Q${f(x - 34)} ${f(b - 6)} ${f(x - 30)} ${f(b - 18)}Q${f(x - 22)} ${f(b - 44)} ${f(x - 12)} ${f(b - 70)}Z`, night ? mix(c, LIT, 0.3) : lt(c, 0.25), OL(ol, 1.4));
  o += C(x - 33, b - 16, 3, dr, OL(drd, 1));   // the rolled-flap tie
  // ridge pole tip + front rim light
  o += S(`M${f(A[0])} ${f(A[1])}L${f(A[0] - 3)} ${f(A[1] - 9)}`, tone(m, BASE.woodDk, 0), 3);
  o += S(`M${f(fl[0] + 6)} ${f(fl[1] - 6)}L${f(A[0] - 2)} ${f(A[1] + 8)}`, RIM[m], 2.4, ' opacity="0.7"');
  // a little pennant on the pole (dusty teal)
  o += P(`M${f(A[0] - 3)} ${f(A[1] - 9)}L${f(A[0] + 10)} ${f(A[1] - 5)}L${f(A[0] - 2)} ${f(A[1] - 1)}Z`, tone(m, '#7FA3A3', 0));
  return o;
}
// ring of stones, crossed logs, a SMALL muted flame (size by mood), smoke wisp in the day
function campfire(m, x, b) {
  const k = FIRE[m], night = m === 'night', sunset = m === 'sunset';
  const st = tone(m, BASE.stone, 0), sts = tone(m, BASE.stoneSh, 0), sto = tone(m, BASE.stoneOl, 0), wd = tone(m, BASE.wood, 0), wdd = tone(m, BASE.woodDk, 0);
  let o = '';
  if (k > 0.5) o += E(x, b - 6, MID_FIRE.r * 2.2 * k, MID_FIRE.r * 1.3 * k, 'url(#fg)');
  o += E(x, b + 1, 30, 7, '#000000', ' opacity="0.15"');
  // back stones
  for (const [dx, dy, s] of [[-22, -3, 6], [-8, -6, 5.5], [8, -6, 5.5], [22, -3, 6]]) o += E(x + dx, b + dy, s * 1.3, s * 0.95, sts, OL(sto, 1.4));
  // logs (crossed)
  o += S(`M${f(x - 16)} ${f(b - 2)}L${f(x + 12)} ${f(b - 11)}`, wd, 6.5) + S(`M${f(x + 16)} ${f(b - 2)}L${f(x - 12)} ${f(b - 11)}`, mix(wd, wdd, 0.3), 6.5);
  o += C(x - 16, b - 2, 3.2, tone(m, BASE.woodLt, 0), OL(wdd, 1)) + C(x + 16, b - 2, 3.2, tone(m, BASE.woodLt, 0), OL(wdd, 1));
  // flame (small, muted): outer peach, inner cream
  const fh = 8 + 18 * k, fw = 6 + 6 * k;
  const flame = (h, w, dx = 0) => `M${f(x + dx - w)} ${f(b - 8)}Q${f(x + dx - w * 1.1)} ${f(b - 8 - h * 0.45)} ${f(x + dx - w * 0.2)} ${f(b - 8 - h * 0.75)}Q${f(x + dx - w * 0.1)} ${f(b - 8 - h * 0.45)} ${f(x + dx + w * 0.15)} ${f(b - 8 - h)}Q${f(x + dx + w * 1.2)} ${f(b - 8 - h * 0.5)} ${f(x + dx + w)} ${f(b - 8)}Z`;
  o += P(flame(fh, fw), night || sunset ? '#EFAE6A' : tone(m, '#EDB57A', 0), OL(night || sunset ? '#C9803E' : tone(m, '#C99060', 0), 1.4));
  o += P(flame(fh * 0.55, fw * 0.5, 1), '#FBE7B0');
  // front stones
  for (const [dx, dy, s] of [[-28, 2, 6.5], [-12, 4, 6], [4, 4.5, 6], [20, 3, 6.5], [32, 0, 5]]) o += E(x + dx, b + dy, s * 1.35, s, st, OL(sto, 1.4)) + E(x + dx - s * 0.4, b + dy - s * 0.4, s * 0.5, s * 0.25, lt(st, 0.4), ' opacity="0.8"');
  // smoke wisp (day) / sparks (sunset/night)
  if (k < 0.5) o += S(`M${f(x + 1)} ${f(b - 20)}Q${f(x - 8)} ${f(b - 36)} ${f(x + 2)} ${f(b - 50)}Q${f(x + 12)} ${f(b - 64)} ${f(x + 4)} ${f(b - 80)}`, '#FFFFFF', 4, ' opacity="0.45"');
  else for (const [dx, dy] of [[-6, -38], [7, -46], [1, -56]]) o += C(x + dx, b + dy * (0.6 + 0.4 * k), 1.6, '#FCE3A6', ' opacity="0.85"');
  return o;
}
function bench(m, x, b) {
  const wd = tone(m, BASE.wood, 0), wdd = tone(m, BASE.woodDk, 0), wl = tone(m, BASE.woodLt, 0);
  let o = E(x, b + 1, 44, 5, '#000000', ' opacity="0.13"');
  for (const dx of [-26, 24]) o += R(x + dx - 7, b - 13, 14, 13, mix(wd, wdd, 0.25), OL(wdd, 1.6));
  o += `<rect x="${f(x - 42)}" y="${f(b - 27)}" width="84" height="15" rx="7.5" fill="${wd}"${OL(wdd, 2)}/>`;
  o += S(`M${f(x - 30)} ${f(b - 23)}L${f(x + 22)} ${f(b - 23)}M${f(x - 20)} ${f(b - 17)}L${f(x + 30)} ${f(b - 17)}`, wdd, 1.2, ' opacity="0.45"');
  o += E(x + 35, b - 19.5, 5.5, 7, wl, OL(wdd, 1.4)) + E(x + 35, b - 19.5, 2.4, 3.2, 'none', OL(wdd, 0.9));
  return o;
}
function canoe(m, x, b) {
  const h = tone(m, BASE.canoe, 0), hd = tone(m, BASE.canoeDk, 0), cr = tone(m, '#EADCC0', 0), wl = tone(m, BASE.woodLt, 0);
  let o = E(x, b + 2, 82, 6, '#000000', ' opacity="0.14"');
  // paddle leaning behind
  o += S(`M${f(x + 30)} ${f(b - 6)}L${f(x + 58)} ${f(b - 62)}`, hd, 3.2) + `<ellipse cx="${f(x + 60)}" cy="${f(b - 70)}" rx="6" ry="13" transform="rotate(26 ${f(x + 60)} ${f(b - 70)})" fill="${wl}"${OL(hd, 1.6)}/>`;
  const hull = `M${f(x - 80)} ${f(b - 28)}Q${f(x)} ${f(b - 16)} ${f(x + 80)} ${f(b - 28)}Q${f(x + 66)} ${f(b - 3)} ${f(x + 30)} ${f(b)}L${f(x - 30)} ${f(b)}Q${f(x - 66)} ${f(b - 3)} ${f(x - 80)} ${f(b - 28)}Z`;
  o += P(hull, h, OL(hd, 2.2));
  o += S(`M${f(x - 72)} ${f(b - 21)}Q${f(x)} ${f(b - 10)} ${f(x + 72)} ${f(b - 21)}`, cr, 3.6, ' opacity="0.9"');
  o += P(`M${f(x + 20)} ${f(b)}L${f(x + 30)} ${f(b)}Q${f(x + 66)} ${f(b - 3)} ${f(x + 80)} ${f(b - 28)}Q${f(x + 50)} ${f(b - 22)} ${f(x + 20)} ${f(b - 19)}Z`, hd, ' opacity="0.35"');
  o += S(`M${f(x - 78)} ${f(b - 28.5)}Q${f(x)} ${f(b - 16.5)} ${f(x + 78)} ${f(b - 28.5)}`, hd, 3);
  o += S(`M${f(x - 50)} ${f(b - 9)}Q${f(x - 20)} ${f(b - 5)} ${f(x + 10)} ${f(b - 6)}`, lt(h, 0.35), 2, ' opacity="0.7"');
  return o;
}
function mid(m) {
  const r = rng(101 + MOODS.indexOf(m)), Y = MID_BASE;
  const night = m === 'night', morning = m === 'morning';
  let o = '', defs = '';
  if (night) defs += rg('tg', [[0, LIT, 0.5], [0.45, LIT, 0.18], [1, LIT, 0]]);
  if (FIRE[m] > 0.5) defs += rg('fg', [[0, '#FFD39A', night ? 0.55 : 0.4], [0.5, '#FFC98A', night ? 0.2 : 0.14], [1, '#FFC98A', 0]]);
  // 1 back pines (hazier, smaller) — they stand just behind the shore line, leaving lake gaps between clusters
  for (const [x, h] of [[30, 150], [96, 176], [1150, 132], [700, 146], [760, 170], [828, 128], [560, 92], [1010, 104]]) o += both(xx => pine(m, xx, 262, h, 0.22, 300 + x), x, h * 0.5);
  // 2 the shore bank (continuous)
  const yB = bumps([[100, -6, 90], [330, -3, 70], [760, -7, 120], [1060, -4, 80]], 264);
  const sand = tone(m, mix(SAND[m], '#F4E7CC', 0.25), 0), grass = tone(m, BASE.grass, 0.05);
  defs += lg('bk', [[0, lt(sand, 0.15)], [0.35, sand], [1, SAND[m]]], V);
  o += P(fillUnder(yB, 300), 'url(#bk)');
  o += S(edge(yB, 0.8), mix(grass, sand, 0.3), 3.2, ' opacity="0.8"');
  o += S(edge(yB, 2.2), RIM[m], 1.6, ` opacity="${night ? 0.4 : 0.75}"`);
  // 3 front pines (clusters at the tile edge and around 700)
  for (const [x, h, s] of [[-20, 208, 1], [64, 168, 2], [1132, 186, 3], [668, 196, 4], [742, 150, 5], [1060, 118, 6]]) o += both(xx => pine(m, xx, yB(x) + 6, h, 0.02, 700 + s * 13), (x + W) % W, h * 0.4);
  // 4 the camp: tent, campfire, bench; canoe on the shore; rocks; reeds by the water
  o += both(xx => tent(m, xx, yB(MID_TENT.x) + 4), MID_TENT.x, 170);
  o += both(xx => bench(m, xx, yB(560) + 6), 560, 50);
  o += both(xx => campfire(m, xx, yB(MID_FIRE.x) + 6), MID_FIRE.x, 40);
  o += both(xx => canoe(m, xx, yB(930) + 6), 930, 90);
  for (const [x, w, h] of [[200, 40, 24], [236, 22, 13], [1030, 34, 20], [610, 20, 11], [860, 26, 14]]) o += both(xx => rock(m, xx, yB(x) + 7, w, h, 0), x, w);
  o += both(xx => reeds(m, xx, yB(1006) + 8, 0.9, 31), 1006, 24) + both(xx => reeds(m, xx, yB(180) + 8, 0.75, 37), 180, 20);
  const tc = tone(m, BASE.grass, 0);
  for (const [x, s] of [[130, 1], [270, 0.8], [420, 0.7], [640, 0.9], [860, 0.8], [1100, 1]]) o += both(xx => tuft(m, xx, yB(x) + 8, s, tc), x, 14);
  if (morning) for (const [x, s] of [[150, 1], [290, 0.9], [600, 1], [890, 1], [1120, 0.9]]) o += both(xx => flowers(m, xx, yB(x) + 9, s, Math.round(x)), x, 16);
  return svg(1200, 300, o, defs);
}

// =====================================================================================================
// GROUND (0 0 1200 260): the sandy lakeshore dig site
// =====================================================================================================
function ground(m) {
  const r = rng(201 + MOODS.indexOf(m));
  const sand = SAND[m], bot = GROUND_BOTTOM[m], night = m === 'night', morning = m === 'morning', sunset = m === 'sunset';
  let o = '', defs = '';
  defs += lg('sd', [[0, lt(sand, night ? 0.1 : 0.3)], [0.1, sand], [1, bot]], V);
  // soft top edge (gentle swells, period 1200) with a feathered lip above it
  const yT = x => 28 + 3 * per(x, 3, 0.7) + 2 * per(x, 8, 2.1) + 1.2 * per(x, 20);
  const lip = (dy, a) => { const p = [[0, 260]]; for (let x = 0; x <= W; x += 5) p.push([x, yT(x) - dy]); p.push([W, 260]); return P(poly(p), lt(sand, night ? 0.05 : 0.2), ` opacity="${a}"`); };
  o += lip(10, 0.18) + lip(5, 0.35);
  const pts = [[0, 260]]; for (let x = 0; x <= W; x += 5) pts.push([x, yT(x)]); pts.push([W, 260]);
  o += P(poly(pts), 'url(#sd)');
  o += S(edge(yT, 1.2, 5), lt(sand, night ? 0.25 : 0.6), 2.4, ` opacity="${night ? 0.55 : 0.85}"`);
  // a few broad swells (very low contrast)
  let sw = '';
  for (const [x, y, w] of [[200, 120, 220], [640, 190, 260], [1000, 96, 200]]) sw += both(xx => E(xx, y, w, 24, dk(sand, 0.1)), x, w + 2);
  o += `<g opacity="0.15">${sw}</g>`;
  // faint tracks: the toy digger's two wheel tracks (dashed tread) curving across + a koala paw trail
  const fp = dk(sand, night ? 0.2 : 0.16);
  let tracks = '';
  const trackY = (x, off) => 150 + 40 * per(x, 1, 0.4) + off;   // full-period curve → tileable
  for (const off of [-9, 9]) { const p = []; for (let x = 0; x <= W; x += 6) p.push([x, trackY(x, off)]); tracks += line(p); }
  o += S(tracks, fp, 5, ` stroke-dasharray="5 4" opacity="${night ? 0.28 : 0.3}"`);
  let prints = '';
  const paw = (x, y, a) => `<g transform="rotate(${f(a)} ${f(x)} ${f(y)})">` + E(x, y, 4.4, 3.6, fp) + E(x - 4.2, y - 5, 1.6, 2, fp) + E(x - 1.4, y - 6.6, 1.6, 2, fp) + E(x + 1.6, y - 6.6, 1.6, 2, fp) + E(x + 4.2, y - 5, 1.6, 2, fp) + `</g>`;
  for (let i = 0; i < 8; i++) { const x = 760 + i * 26, y = 236 - i * 12 + (i % 2) * 9; prints += both(xx => paw(xx, y, 64), x, 10); }
  o += `<g opacity="${night ? 0.4 : 0.42}">${prints}</g>`;
  // pebbles (cool grey), half sunk
  const pb = tone(m, BASE.pebble, 0), pbs = tone(m, BASE.pebbleSh, 0);
  let rk = '';
  for (let i = 0; i < 18; i++) {
    const y = 48 + Math.pow(r(), 1.3) * 196, x = r() * W, s = (3 + r() * 4.5) * (0.7 + (y - 40) / 220 * 0.6);
    rk += both(xx => E(xx + 1.5, y + s * 0.45, s * 1.3, s * 0.4, dk(sand, 0.2), ' opacity="0.35"') +
      P(`M${f(xx - s * 1.2)} ${f(y + s * 0.3)}Q${f(xx - s * 1.1)} ${f(y - s * 0.75)} ${f(xx)} ${f(y - s * 0.8)}Q${f(xx + s * 1.2)} ${f(y - s * 0.6)} ${f(xx + s * 1.2)} ${f(y + s * 0.3)}Z`, pb, OL(dk(pb, 0.3), 1.1)) +
      P(`M${f(xx + s * 0.1)} ${f(y - s * 0.78)}Q${f(xx + s * 1.2)} ${f(y - s * 0.6)} ${f(xx + s * 1.2)} ${f(y + s * 0.3)}L${f(xx + s * 0.3)} ${f(y + s * 0.3)}Z`, pbs, ' opacity="0.6"') +
      E(xx - s * 0.4, y - s * 0.4, s * 0.35, s * 0.18, lt(pb, 0.5), ' opacity="0.8"') +
      E(xx, y + s * 0.32, s * 1.4, s * 0.28, sand), x, s * 1.5 + 2);
  }
  o += rk;
  // pine needles: little pairs (V shapes), olive / dry brown
  let nd = '', nd2 = '';
  for (let i = 0; i < 20; i++) {
    const x = r() * W, y = 44 + r() * 210, a = r() * Math.PI, l = 8 + r() * 5, ca = Math.cos(a), sa = Math.sin(a), ca2 = Math.cos(a + 0.35), sa2 = Math.sin(a + 0.35);
    const d = both(xx => `M${f(xx)} ${f(y)}l${f(ca * l)} ${f(sa * l)}M${f(xx)} ${f(y)}l${f(ca2 * l)} ${f(sa2 * l)}`, x, l + 1);
    if (i % 3) nd += d; else nd2 += d;
  }
  o += S(nd, tone(m, BASE.needleDry, 0), 1.3, ' opacity="0.45"') + S(nd2, tone(m, BASE.needle, 0), 1.3, ' opacity="0.5"');
  // grass tufts along the back edge (the shore) and a few at the field edges
  const gc = tone(m, sunset ? '#9BA06A' : BASE.grass, 0);
  for (const [x, y, s] of [[60, 40, 1], [150, 36, 0.8], [330, 42, 0.9], [520, 38, 0.7], [700, 44, 1], [880, 38, 0.8], [1040, 42, 1.1], [1150, 36, 0.8], [40, 232, 1.2], [1170, 222, 1], [400, 246, 0.9]]) o += both(xx => tuft(m, xx, y, s, gc), x, 14);
  if (morning) for (const [x, y] of [[250, 48], [760, 46], [1100, 54]]) o += both(xx => flowers(m, xx, y, 0.8, Math.round(x)), x, 14);
  // sand sparkle: tiny glints + grain dots
  let dots = '', gl = '';
  for (let i = 0; i < 70; i++) { const x = r() * W, y = 40 + r() * 216, s = 0.8 + r() * 1.3; dots += both(xx => C(xx, y, s, 'd'), x, 3); }
  for (let i = 0; i < 12; i++) { const x = r() * W, y = 40 + r() * 216, s = 2 + r() * 2; gl += both(xx => P(`M${f(xx)} ${f(y - s)}L${f(xx + s * 0.25)} ${f(y - s * 0.25)}L${f(xx + s)} ${f(y)}L${f(xx + s * 0.25)} ${f(y + s * 0.25)}L${f(xx)} ${f(y + s)}L${f(xx - s * 0.25)} ${f(y + s * 0.25)}L${f(xx - s)} ${f(y)}L${f(xx - s * 0.25)} ${f(y - s * 0.25)}Z`, 'g'), x, s + 1); }
  o += dots.replace(/fill="d"/g, `fill="${dk(sand, 0.22)}" opacity="0.3"`) + gl.replace(/fill="g"/g, `fill="${night ? '#E4E0F2' : '#FFFBEA'}" opacity="${night ? 0.6 : 0.8}"`);
  // night: a faint moon sheen near the horizon
  if (night) { defs += lg('ms', [[0, '#E4E0F2', 0.28], [1, '#E4E0F2', 0]], V); o += R(0, 26, W, 70, 'url(#ms)'); }
  return svg(1200, 260, o, defs);
}

// =====================================================================================================
// SUN, MOON, CLOUDS
// =====================================================================================================
function sun() {   // a soft, pale cream-gold sun with a gentle halo (paler than answer yellow)
  const d = rg('h', [[0, '#FFF6DC', 0.9], [0.45, '#FFF1CF', 0.4], [1, '#FFF1CF', 0]]) + rg('c', [[0, '#FFFCEF'], [0.7, '#FFF3D0'], [1, '#FBE5B0']], ' cx="0.42" cy="0.4" r="0.65"');
  return svg(200, 200, C(100, 100, 98, 'url(#h)') + C(100, 100, 66, '#FFF6DE', ' opacity="0.45"') + C(100, 100, 50, 'url(#c)', OL('#F0D79C', 3.5)) + E(84, 82, 14, 8, '#FFFFFF', ' opacity="0.8" transform="rotate(-35 84 82)"'), d);
}
function moon() {   // a full round moon, soft craters, glow
  const d = rg('h', [[0, '#F2ECD8', 0.5], [0.5, '#E6E2F2', 0.18], [1, '#E6E2F2', 0]]) + rg('c', [[0, '#FFFBEC'], [0.75, '#F4EDD4'], [1, '#E9DFC0']], ' cx="0.4" cy="0.38" r="0.7"');
  return svg(200, 200, C(100, 100, 98, 'url(#h)') + C(100, 100, 52, 'url(#c)', OL('#D6CCAA', 3)) +
    C(118, 88, 10, '#E6DCBE') + C(84, 118, 7, '#E6DCBE') + C(112, 124, 5, '#E9E0C4') + C(88, 82, 4, '#E9E0C4') +
    P('M66 112A40 40 0 0 0 128 136Q90 140 66 112Z', '#E2D8B8', ' opacity="0.6"'), d);
}
function cloud(type) {   // puffy cumulus: union of circles, flat-ish bottom, a soft blue-grey underside
  const blobs = type === 'a'
    ? [[80, 92, 32], [122, 70, 42], [172, 66, 38], [212, 86, 30], [150, 96, 30], [240, 102, 20], [56, 106, 20]]
    : [[96, 88, 30], [140, 68, 36], [186, 82, 32], [222, 98, 22], [70, 102, 18], [150, 98, 28]];
  const clip = `<clipPath id="cb"><rect x="0" y="0" width="300" height="${type === 'a' ? 118 : 114}"/></clipPath>`;
  const all = col => blobs.map(([x, y, r]) => C(x, y, r, col)).join('');
  const body = `<g clip-path="url(#cb)"><g transform="translate(0 4)">${all('#D9E2EE')}</g>${all('#FFFFFF')}<g opacity="0.9">${blobs.slice(1, 3).map(([x, y, r]) => C(x - r * 0.25, y - r * 0.3, r * 0.45, '#FFFFFF')).join('')}</g></g>`;
  return svg(300, 140, `<g opacity="0.95">${body}</g>`, clip);
}

// =====================================================================================================
// PARTICLES (0 0 32 32)
// =====================================================================================================
function particles() {
  const out = {};
  // snow = drifting dandelion / pine pollen fluff (cream)
  {
    let hairs = ''; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; hairs += `M16 16L${f(16 + Math.cos(a) * 9)} ${f(16 + Math.sin(a) * 9)}`; }
    out.snow = svg(32, 32, C(16, 16, 14, 'url(#g)') + S(hairs, '#F7EFD8', 1.4) + C(16, 16, 2.6, '#E9D9AE', OL('#C9B27E', 0.8)), rg('g', [[0, '#FFF8E4', 0.6], [1, '#FFF8E4', 0]]));
  }
  // sand = a dumped clod bit (#E2CCA0 with a darker side)
  out.sand = svg(32, 32, P('M7 20Q4 14 9 11Q11 6 17 8Q23 6 25 12Q29 15 26 21Q24 26 17 25Q9 27 7 20Z', '#E2CCA0', OL('#9C845C', 2)) +
    P('M26 21Q24 26 17 25Q11 26 8 22Q14 23 19 20Q24 18 27 15Q28 18 26 21Z', '#CDB68A') + C(19, 16, 1.6, '#B9B2A6') + C(12, 19, 1.3, '#C4AE84') + E(13, 11.5, 3.6, 2, '#F7EEDA'));
  out.dust = svg(32, 32, C(13, 18, 10, 'url(#d)') + C(20, 14, 10, 'url(#d)') + C(19, 21, 9, 'url(#d)'), rg('d', [[0, '#FAF3E2', 0.9], [0.6, '#EFE3C6', 0.45], [1, '#EFE3C6', 0]]));
  // morning petal: a tiny muted lilac wildflower petal
  out.petal = svg(32, 32, `<g transform="rotate(-24 16 16)">` + P('M16 4Q24 9 22 19Q20 27 16 28Q12 27 10 19Q8 9 16 4Z', '#C9BCD8', OL('#9283A8', 1.6)) +
    P('M16 4Q24 9 22 19Q20 25 17 27Q19 15 16 4Z', '#B4A6C6', ' opacity="0.8"') + E(13.5, 12, 2.2, 4, '#F0EBF5', ' opacity="0.9"') + `</g>`);
  // noon fluff: a seed with a silky cream parachute
  {
    let hairs = '';
    for (let i = 0; i < 11; i++) { const a = -Math.PI * 0.95 + i * Math.PI * 0.9 / 10, l = 10 + (i % 3) * 1.6; hairs += `M16 20Q${f(16 + Math.cos(a) * l * 0.5)} ${f(20 + Math.sin(a) * l * 0.62)} ${f(16 + Math.cos(a) * l)} ${f(20 + Math.sin(a) * l)}`; }
    out.fluff = svg(32, 32, C(16, 14, 13, 'url(#c)') + S(hairs, '#EADFC4', 2.2) + S(hairs, '#FFFBEF', 1.1) + S('M16 20L16 27', '#A99A72', 1.4) + E(16, 28, 1.6, 2.4, '#8E7A52'),
      rg('c', [[0, '#FFF8E6', 0.6], [1, '#FFF8E6', 0]]));
  }
  // sunset: a tiny pine-needle sprig (olive) + an aspen leaf (muted ochre)
  out.leaf_a = svg(32, 32, `<g transform="rotate(24 16 16)">` + S('M16 28L16 8M16 12L9 5M16 12L23 5M16 18L8 12M16 18L24 12M16 24L10 19M16 24L22 19', '#5E6E42', 3) +
    S('M16 28L16 8M16 12L9 5M16 12L23 5M16 18L8 12M16 18L24 12M16 24L10 19M16 24L22 19', '#93A066', 1.4) + `</g>`);
  out.leaf_b = svg(32, 32, `<g transform="rotate(-20 16 16)">` + P('M16 5Q26 7 25 17Q23 26 16 28Q9 26 7 17Q6 7 16 5Z', '#D3B067', OL('#8F7240', 1.6)) +
    P('M16 5Q26 7 25 17Q23 25 17 27Q20 15 16 5Z', '#BC9A55', ' opacity="0.8"') + S('M16 7L16 31M16 14L11 11M16 14L21 11M16 20L10 17M16 20L22 17', '#8F7240', 1.1) + `</g>`);
  out.sparkle = svg(32, 32, C(16, 16, 15, 'url(#k)') + P('M16 1Q17.7 14.3 31 16Q17.7 17.7 16 31Q14.3 17.7 1 16Q14.3 14.3 16 1Z', '#FFF6DE') + P('M16 7.5Q16.9 15.1 24.5 16Q16.9 16.9 16 24.5Q15.1 16.9 7.5 16Q15.1 15.1 16 7.5Z', '#FFFFFF'),
    rg('k', [[0, '#FFF6E0', 0.6], [1, '#FFF6E0', 0]]));
  const starPts = (cx, cy, ro, ri) => { const p = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? ri : ro; p.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]); } return p; };
  out.star = svg(32, 32, C(16, 16, 15, 'url(#t)') + P(poly(starPts(16, 16.8, 11.5, 5.4)), '#FFF6DA', OL('#FFF6DA', 2.4)) + P(poly(starPts(15.6, 16.2, 6.5, 3)), '#FFFFFF'),
    rg('t', [[0, '#FFF8E4', 0.45], [1, '#FFF8E4', 0]]));
  // mote = a FIREFLY: warm yellow-green soft glow + a bright core (soft, small)
  out.mote = svg(32, 32, C(16, 16, 15.5, 'url(#m)') + C(16, 16, 5.2, '#EEF6A6') + C(15, 15, 2.4, '#FFFFF2'),
    rg('m', [[0, '#E6F28E', 0.95], [0.4, '#D6EA7C', 0.45], [1, '#D6EA7C', 0]]));
  out.dot = svg(32, 32, C(16, 16, 13, '#FFFFFF') + P('M3 16a13 13 0 1 0 26 0a13 13 0 1 0 -26 0ZM3.6 14.8a11.2 11.2 0 1 0 22.4 0a11.2 11.2 0 1 0 -22.4 0Z', '#DADADA', ' fill-rule="evenodd"') + E(11.5, 11, 4.2, 2.8, '#FFFFFF', ' transform="rotate(-35 11.5 11)"'));
  out.confetti_a = svg(32, 32, `<g transform="rotate(18 16 16)"><rect x="8" y="11" width="16" height="10" rx="2.5" fill="#FFFFFF"/><rect x="8" y="16.5" width="16" height="4.5" rx="2" fill="#D8D8D8"/></g>`);
  out.confetti_b = svg(32, 32, S('M5 21Q9 11 13 19T21 17T27 11', '#DADADA', 4.6) + S('M5 20.3Q9 10.3 13 18.3T21 16.3T27 10.3', '#FFFFFF', 2.6));
  // feather: a tiny brown robin feather
  out.feather = svg(32, 32, `<g transform="rotate(-38 16 16)">` + P('M16 3Q23 9 22 18Q21 25 16 29Q11 25 10 18Q9 9 16 3Z', '#A8968A', OL('#6E5E54', 1.6)) +
    P('M16 3Q23 9 22 18Q21 21 19 23Q18 12 16 3Z', '#8C7B6E', ' opacity="0.9"') + S('M16 6L16 31M16 14L12 11M16 18L11.5 15.5M16 14L20 11M16 18L20.5 15.5', '#6E5E54', 1.1) + `</g>`);
  // drop: a lake-water droplet (point up)
  out.drop = svg(32, 32, P('M16 3Q18 9 23 15Q27 21 23 26Q20 30 16 30Q12 30 9 26Q5 21 9 15Q14 9 16 3Z', '#A9CFDD', OL('#4F86A0', 1.8)) +
    P('M23 15Q27 21 23 26Q20 30 16 30Q20 26 21 21Q22 18 23 15Z', '#7FB2C6', ' opacity="0.85"') + E(12.5, 19, 2, 4, '#F4FAFD', ' opacity="0.95" transform="rotate(20 12.5 19)"') + C(13.5, 25.5, 1.2, '#F4FAFD', ' opacity="0.8"'));
  // heart: a soft pink heart for Lala's hug / cheer
  out.heart = svg(32, 32, C(16, 16, 15, 'url(#hh)') + P('M16 27Q5 19.5 5 12.5Q5 7 10.2 7Q13.8 7 16 10.6Q18.2 7 21.8 7Q27 7 27 12.5Q27 19.5 16 27Z', '#F5AFC6', OL('#C9718F', 2)) +
    P('M27 12.5Q27 19.5 16 27Q22 19 22.5 12Q23 9 21.8 7Q27 7 27 12.5Z', '#E595AF', ' opacity="0.8"') + E(10.8, 11.6, 2.6, 1.7, '#FFFFFF', ' opacity="0.85" transform="rotate(-30 10.8 11.6)"'),
    rg('hh', [[0, '#FFE3EC', 0.55], [1, '#FFE3EC', 0]]));
  return out;
}

// =====================================================================================================
function main() {
  const env = path.join(A, 'env'), par = path.join(A, 'particles');
  fs.mkdirSync(env, { recursive: true }); fs.mkdirSync(par, { recursive: true });
  const wr = (dir, n, s) => fs.writeFileSync(path.join(dir, n + '.svg'), s);
  const keepEnv = new Set(['sun', 'moon', 'cloud_a', 'cloud_b', ...MOODS.flatMap(m => ['far', 'mid', 'ground'].map(l => l + '_' + m))]);
  for (const fn of fs.readdirSync(env)) if (fn.endsWith('.svg') && !keepEnv.has(fn.slice(0, -4))) { fs.unlinkSync(path.join(env, fn)); console.log('removed old env', fn); }
  for (const m of MOODS) { wr(env, 'far_' + m, far(m)); wr(env, 'mid_' + m, mid(m)); wr(env, 'ground_' + m, ground(m)); }
  wr(env, 'sun', sun()); wr(env, 'moon', moon()); wr(env, 'cloud_a', cloud('a')); wr(env, 'cloud_b', cloud('b'));
  const ps = particles();
  for (const fn of fs.readdirSync(par)) if (fn.endsWith('.svg') && !ps[fn.slice(0, -4)]) { fs.unlinkSync(path.join(par, fn)); console.log('removed old particle', fn); }
  for (const k of Object.keys(ps)) wr(par, k, ps[k]);
  console.log('wrote env (' + MOODS.length * 3 + ' layers + sun, moon, clouds) and particles: ' + Object.keys(ps).join(', '));
}
module.exports = { MOODS, SKY, SAND, GROUND_BOTTOM, FAR_BASE, MID_BASE, GROUND_LINE, LAKE_TOP, FAR_HORIZON, FAR_ANCHOR, MID_TENT, MID_FIRE, RIM, LAKE, FIRE };
if (require.main === module) main();
