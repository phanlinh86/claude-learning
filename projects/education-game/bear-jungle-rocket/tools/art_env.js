// Bobo's Jungle Rocket: jungle-treetop environment + particle art generator (100 % original, procedurally laid-out flat SVG).
// Usage: node tools/art_env.js          Preview scenes + seam proof + RECIPE: node tools/env_scenes.js
// Writes game/assets/default/env/{far,mid}_{morning,noon,sunset,night}.svg, env/{sun,moon,cloud_a,cloud_b}.svg and
// game/assets/default/particles/{mote,sparkle,star,leaf,petal,butterfly,confetti_a,confetti_b,dot,firefly,dust,mist}.svg.
// Every other env file (the camp: tents, campfire, pine, rock, flowers, windsock, rainbow, cloud_rain, far/mid_{sunny,breezy,
// rain,rainbow}) and the camp-only particles (feather, raindrop, splash, rainbow_sparkle) are deleted.  (DESIGN §3, §4.4)
//
// Look: we sit in the treetops of a calm rainforest valley.
//   far  = soft rounded karst domes far away (hazy), a forested ridge with a little waterfall, a few giant emergent trees with
//          umbrella crowns, and the far canopy band under a mist veil.
//   mid  = a rolling canopy of round, lumpy tree crowns (two rows, one-step cel shading + a soft upper-left highlight), a few
//          palms poking out, tiny pale blossoms.
//   The near canopy + Bobo's treehouse are canvas code (game/js/canopy_art.js).
// Colour rule (DESIGN §3): calm, muted, yellow-grey greens, aerial haze towards the mood's sky; never an answer hue.
// All 4 moods share ONE layout (only the palette changes) so the 2.5 s mood crossfade never "jumps".
//
// Tiling: every edge line is a sum of sines with INTEGER periods over W (f(0) = f(W)); every object that crosses x = 0 / 1200 is
// drawn again at x ± 1200 (wrap()), so both edges match pixel for pixel (docs/art/env_seams.png).
//
// Layer anchors (env_scenes.js envLayout() has the screen maths):
//   far 0 0 1200 720 : transparent top; karst domes ≈ y 290…420, emergent crowns ≈ 330…370, forest band from ≈ 515, solid from
//                      FAR_SOLID = 540 down. Row FAR_BASE = 640 sits on mid row MID_FAR = 150 (hidden behind the mid canopy).
//   mid 0 0 1200 300 : transparent top; palm tops ≈ 18…40, back crowns ≈ 36…80, front crowns ≈ 78…118, solid from MID_SOLID =
//                      126 down. Row MID_BASE = 300 sits ROWS.midDrop (40) px below layout.canopyY (the near canopy covers it).
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const W = 1200;
const MOODS = ['morning', 'noon', 'sunset', 'night'];
const FAR_SOLID = 540, FAR_BASE = 640, FAR_TOP = 300, MID_FAR = 150, MID_SOLID = 126, MID_BASE = 300, MID_DROP = 40;
const f = n => (Math.round(n * 10) / 10).toString();

// ---------------- helpers ----------------
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const wave = terms => x => terms.reduce((s, [a, k, p]) => s + a * Math.sin(2 * Math.PI * k * x / W + p), 0);   // k integer → periodic
const pd = (x, c) => { let d = x - c; d -= Math.round(d / W) * W; return d; };                                  // periodic distance
const P = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const circ = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${extra}/>`;
const ell = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${extra}/>`;
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}"${extra}/>`;
const strokeP = (d, col, w, extra = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const OL = (col, w) => ` stroke="${col}" stroke-width="${f(w)}" stroke-linejoin="round" stroke-linecap="round"`;
const poly = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z';
const line = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L');
const rot = (x, y, a) => ` transform="rotate(${f(a)} ${f(x)} ${f(y)})"`;
const stops = s => s.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a !== 1 ? ` stop-opacity="${f(a)}"` : ''}/>`).join('');
const lg = (id, s) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops(s)}</linearGradient>`;
const rg = (id, s, extra = '') => `<radialGradient id="${id}"${extra}>${stops(s)}</radialGradient>`;
function svg(w, h, body, defs = '', comment = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${comment ? `<!-- ${comment} -->` : ''}${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
}
function wrap(x, half, fn) { let o = fn(x); if (x + half > W) o += fn(x - W); if (x - half < 0) o += fn(x + W); return o; }
/** closed path of a periodic edge y(x) filled down to `bottom` */
function bandD(yf, bottom, step = 6) { const pts = [[-4, bottom], [-4, yf(0)]]; for (let x = 0; x <= W; x += step) pts.push([x, yf(x)]); pts.push([W + 4, yf(W)], [W + 4, bottom]); return poly(pts); }
const hex = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
const mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase();
/** tapered blade along a drooping curve (palm fronds); serr → serrated */
function blade(x0, y0, ang, len, droop, wid, serr = 0, n = 16) {
  const pt = t => [x0 + Math.cos(ang) * len * t, y0 + Math.sin(ang) * len * t + droop * t * t];
  const L = [], R = [], spine = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = pt(t), q = pt(Math.min(1, t + 0.01)), p0 = pt(Math.max(0, t - 0.01));
    const dx = q[0] - p0[0], dy = q[1] - p0[1], dl = Math.hypot(dx, dy) || 1, nx = -dy / dl, ny = dx / dl;
    let w = wid * Math.pow(Math.sin(Math.PI * Math.min(t * 1.08, 1)), 0.65) * (1 - 0.25 * t);
    if (serr && i % 2 && i < n) w *= 1 - serr;
    L.push([p[0] + nx * w, p[1] + ny * w]); R.push([p[0] - nx * w, p[1] - ny * w]); spine.push(p);
  }
  return { d: poly(L.concat(R.reverse())), spine };
}

// ---------------- palettes (DESIGN §3) ----------------
// sky per mood: [[offset, colour]…] from y 0 to layout.canopyY (render's gradient; night = DESIGN exact)
const SKY = {
  morning: [[0, '#A9CFE4'], [0.62, '#EAE6D6'], [1, '#F7E2C2']],    // soft blue → peach
  noon: [[0, '#86C2E2'], [1, '#DDEFF2']],                         // clear light blue
  sunset: [[0, '#A493C6'], [0.55, '#E3B2B6'], [1, '#F4C9A2']],     // lilac → rose → apricot
  night: [[0, '#24325A'], [1, '#3D4E7A']],                        // deep blue (DESIGN exact)
};
const skyTop = m => SKY[m][0][1], skyBot = m => SKY[m][SKY[m].length - 1][1];
// what distance fades into (≈ the lower sky); the grade is a mood colour wash over everything
const HAZE = { morning: '#F1E3CD', noon: '#D9ECEE', sunset: '#EDC3B8', night: '#4C5E8A' };
const GRADE = { morning: ['#FFE2BC', 0.08], noon: ['#FFFFFF', 0], sunset: ['#E79A84', 0.15], night: ['#1C2E52', 0.5] };
const RIM = { morning: '#FFF0D2', noon: '#F3FAE6', sunset: '#FFD3A8', night: '#9FB8DA' };
const HAZE_AMT = { far0: 0.68, far1: 0.55, far2: 0.44, mid0: 0.3, mid1: 0.17 };
function tone(base, layer, m) {
  const c = mix(base, HAZE[m], HAZE_AMT[layer]); const [g, t] = GRADE[m]; const o = t ? mix(c, g, t) : c;
  return m === 'night' ? mix(o, '#2A5560', layer.startsWith('mid') ? 0.16 : 0.08) : o;     // night: blue-teal, never grey mud
}
// day base colours: yellow-grey jungle greens (calmer than answer green #4CC26B), warm-grey rock, cocoa trunks
const BASE = {
  green: '#6F9A6A', greenSh: '#5E8A5E', greenDk: '#4E7556', greenLt: '#8BB07C', greenHi: '#A8C690', olive: '#8EA66C',
  teal: '#5E9184', tealSh: '#4F7D74', rock: '#9A9C8E', rockSh: '#82857A', trunk: '#7A5A44', trunkSh: '#634A3A', palm: '#7E9E68',
  palmSh: '#6A8A5C', bark: '#8E7A62',
};
const BLOSSOM = ['#F6EAD6', '#F2D6C4', '#E8DDEB'];   // pale cream / peach / lilac-grey (tiny; never answer colours)
function pal(layer, m) { const o = {}; for (const [k, v] of Object.entries(BASE)) o[k] = tone(v, layer, m); o.rim = mix(RIM[m], HAZE[m], HAZE_AMT[layer] * 0.4); o.blossom = BLOSSOM.map(c => tone(c, layer, m)); return o; }
const RIMDIR = { morning: -1, noon: 0, sunset: 1, night: 1 };   // the side the light comes from

// =====================================================================================================
// FAR (0 0 1200 720)
// =====================================================================================================
const DOMES = [[110, 318, 120], [300, 372, 90], [470, 292, 112], [640, 360, 84], [860, 330, 128], [1060, 350, 96]];   // [x, top, half-width]
const EMERGENT = [{ x: 70, top: 326, s: 1 }, { x: 395, top: 352, s: 0.82 }, { x: 630, top: 312, s: 1.08 }, { x: 1010, top: 340, s: 0.92 }];
const FALL_X = 790;
function far(m) {
  const C0 = pal('far0', m), C1 = pal('far1', m), C2 = pal('far2', m), dir = RIMDIR[m];
  let o = '', defs = '';
  // 1. karst domes (rounded tall hills far away) over a low range
  const base0 = wave([[10, 2, 0.4], [6, 5, 2.2], [3, 9, 1.0]]);
  const y0 = x => { let y = 432 + base0(x); for (const [cx, top, hw] of DOMES) { const d = Math.abs(pd(x, cx)) / hw; if (d < 1.15) y = Math.min(y, top + (432 - top) * Math.pow(Math.min(d, 1.15) / 1.15, 2.2) * 1.02); } return y; };
  o += P(bandD(y0, 720, 4), C0.teal);
  // a soft shade on the side of each dome away from the light + a sprinkle of tiny far trees on the slopes
  const side = dir === 0 ? 1 : -dir;
  const prof = (cx, top, hw, dx) => top + (432 - top) * Math.pow(Math.min(Math.abs(dx) / hw, 1.15) / 1.15, 2.2) * 1.02;
  let sh = '', dots = '';
  const rd = rng(31);
  for (const [cx, top, hw] of DOMES) {
    sh += wrap(cx, hw * 1.2, X => { const pts = []; for (let t = 0; t <= 1.001; t += 0.05) pts.push([X + side * t * hw * 1.1, prof(X, top, hw, t * hw * 1.1)]); pts.push([X + side * hw * 0.4, 440], [X + side * hw * 0.14, top + (432 - top) * 0.35]); return P(poly(pts), C0.tealSh); });
    for (let i = 0; i < 9; i++) { const dx = (rd() - 0.5) * hw * 1.4, y = prof(cx, top, hw, dx) + 8 + rd() * 40, r = 4 + rd() * 4; if (y > 436) continue; dots += wrap(cx + dx, r, X => circ(X, y, r, C0.tealSh)); }
  }
  o += `<g opacity="0.4">${sh}</g><g opacity="0.55">${dots}</g>`;
  // 2. forested ridge (bumpy line of small round crowns)
  const h1 = wave([[14, 2, 1.4], [8, 4, 0.3], [4, 11, 2.0]]);
  const y1 = x => 468 + h1(x);
  o += P(bandD(y1, 720, 6), C1.green);
  const r1 = rng(21);
  let bumps = '';
  for (let x = 0; x < W; x += 24) { const xx = x + r1() * 8, rr = 13 + r1() * 8, yy = y1(xx) + 6; bumps += wrap(xx, rr, X => circ(X, yy, rr, C1.green)); }
  o += bumps;
  // 3. the waterfall cliff (a mossy rounded rock face) on the ridge
  {
    const cx = FALL_X, top = 418;
    o += wrap(cx, 80, X => {
      let t = P(`M${X - 70} 540L${X - 62} ${top + 24}Q${X - 56} ${top} ${X - 28} ${top - 2}L${X + 30} ${top - 4}Q${X + 58} ${top - 2} ${X + 64} ${top + 22}L${X + 74} 540Z`, C1.rock);
      t += P(`M${X + 22} 540L${X + 36} ${top + 16}Q${X + 44} ${top} ${X + 56} ${top + 6}Q${X + 64} ${top + 12} ${X + 66} ${top + 26}L${X + 74} 540Z`, C1.rockSh);
      t += P(`M${X - 62} ${top + 24}Q${X - 56} ${top} ${X - 28} ${top - 2}L${X + 30} ${top - 4}Q${X + 58} ${top - 2} ${X + 64} ${top + 22}Q${X + 30} ${top + 10} ${X} ${top + 12}Q${X - 32} ${top + 12} ${X - 62} ${top + 24}Z`, C1.greenLt);
      const water = mix(C1.rim, '#FFFFFF', 0.45), waterSh = mix(water, C1.rock, 0.32);
      t += P(`M${X - 12} ${top + 8}Q${X} ${top + 5} ${X + 12} ${top + 8}L${X + 15} 516L${X - 15} 516Z`, waterSh);
      t += P(`M${X - 8} ${top + 8}Q${X} ${top + 6} ${X + 8} ${top + 8}L${X + 9} 516L${X - 10} 516Z`, water);
      for (const dx of [-4, 3]) t += strokeP(`M${X + dx} ${top + 20}V${500 + dx * 2}`, waterSh, 1.6, ' opacity="0.7"');
      t += ell(X, 518, 30, 9, water, ' opacity="0.8"') + ell(X - 14, 512, 14, 6, water, ' opacity="0.7"') + ell(X + 16, 513, 13, 5, water, ' opacity="0.7"');
      return t;
    });
  }
  // 4. giant emergent trees (thin pale trunks + broad umbrella crowns)
  const crown = (x, top, s, C) => {
    const ty = 560;
    let t = P(`M${f(x - 12 * s)} ${ty}Q${f(x - 5 * s)} ${f(ty - 30)} ${f(x - 4 * s)} ${f(top + 40 * s)}L${f(x + 4 * s)} ${f(top + 40 * s)}Q${f(x + 5 * s)} ${f(ty - 30)} ${f(x + 12 * s)} ${ty}Z`, C.bark);
    t += strokeP(`M${f(x)} ${f(top + 52 * s)}q${f(-12 * s)} ${f(-6 * s)} ${f(-24 * s)} ${f(-18 * s)}M${f(x)} ${f(top + 60 * s)}q${f(12 * s)} ${f(-6 * s)} ${f(22 * s)} ${f(-17 * s)}`, C.bark, 4 * s);
    const blobs = [[-46, 34, 22], [-26, 18, 27], [0, 10, 30], [26, 16, 28], [47, 32, 22], [-30, 42, 24], [0, 40, 30], [30, 42, 24]];
    for (const [dx, dy, r] of blobs) t += circ(x + dx * s, top + dy * s, r * s, C.greenSh);
    for (const [dx, dy, r] of blobs.slice(1, 4)) t += circ(x + dx * s + 5 * s * (dir || -1), top + dy * s - 6 * s, r * 0.62 * s, C.green);
    for (const [dx, dy, r] of blobs.slice(1, 4)) t += circ(x + dx * s + 9 * s * (dir || -1), top + dy * s - 11 * s, r * 0.28 * s, mix(C.green, C.rim, 0.3));
    return t;
  };
  for (const T of EMERGENT) o += wrap(T.x, 80 * T.s, x => crown(x, T.top, T.s, C2));
  // 5. far canopy band (opaque from FAR_SOLID): overlapping round crowns
  const h2 = wave([[9, 3, 0.7], [5, 7, 2.4], [3, 13, 0.1]]);
  const y2 = x => 524 + h2(x);
  o += P(bandD(x => y2(x) + 14, 720, 8), C2.green);
  const r2 = rng(11);
  let cb = '', ch = '';
  for (let x = 0; x < W; x += 34) {
    const xx = x + r2() * 10, rr = 22 + r2() * 14, yy = y2(xx) + rr * 0.55;
    cb += wrap(xx, rr, X => circ(X, yy, rr, C2.green));
    ch += wrap(xx, rr, X => circ(X + (dir || -1) * rr * 0.22, yy - rr * 0.3, rr * 0.5, mix(C2.green, C2.rim, 0.2)));
  }
  o += cb + `<g opacity="0.55">${ch}</g>`;
  // 6. mist veil over the far canopy (strongest in the morning)
  const mistA = { morning: 0.78, noon: 0.34, sunset: 0.5, night: 0.4 }[m];
  defs += lg('mist', [[0, HAZE[m], 0], [0.5, HAZE[m], mistA], [1, HAZE[m], mistA * 0.5]]);
  o += rect(0, 470, W, 100, 'url(#mist)');
  return svg(W, 720, o, defs, `sky ${skyTop(m)} ${skyBot(m)}`);
}

// =====================================================================================================
// MID (0 0 1200 300): rolling canopy of tree crowns
// =====================================================================================================
const PALMS = [{ x: 250, h: 84, lean: -14, s: 0.9 }, { x: 735, h: 90, lean: 16, s: 1 }, { x: 1090, h: 80, lean: -10, s: 0.82 }];
function lumpCrown(cx, top, r, C, dir, rnd, hiK = 0.3) {
  // a crown seen from the side-above: 5–7 overlapping circles, union outline, a shade crescent (away from the light) and a
  // soft highlight (towards the light)
  const n = 5 + ((rnd() * 3) | 0), circles = [];
  for (let i = 0; i < n; i++) { const a = -Math.PI + (i + 0.5) / n * Math.PI, rr = r * (0.5 + rnd() * 0.22); circles.push([cx + Math.cos(a) * r * 0.62, top + r * 0.9 + Math.sin(a) * r * 0.55, rr]); }
  circles.push([cx, top + r * 0.62, r * 0.66]);
  circles.push([cx, top + r * 1.25, r * 0.95]);
  const ol = mix(C.greenDk, '#2E4636', 0.25);
  let s = '';
  for (const [x, y, rr] of circles) s += circ(x, y, rr + 2, ol);
  for (const [x, y, rr] of circles) s += circ(x, y, rr, C.green);
  const sd = dir || 1;   // noon: shade on the right
  for (const [x, y, rr] of circles) s += circ(x + sd * rr * 0.22, y + rr * 0.28, rr * 0.78, C.greenSh, ' opacity="0.9"');
  for (const [x, y, rr] of circles) s += circ(x - sd * rr * 0.12, y - rr * 0.06, rr * 0.7, C.green);
  for (const [x, y, rr] of circles.slice(0, n)) if (rnd() < 0.7) s += ell(x - sd * rr * 0.28, y - rr * 0.36, rr * 0.34, rr * 0.2, mix(C.greenLt, C.rim, hiK), rot(x - sd * rr * 0.28, y - rr * 0.36, -sd * 20));
  return s;
}
function mid(m) {
  const B = MID_BASE, C0 = pal('mid0', m), C1 = pal('mid1', m), dir = RIMDIR[m];
  let o = '';
  // 1. back crown row (lighter, hazier), opaque below ≈ y 80
  const hb = wave([[10, 2, 1.1], [6, 5, 0.2], [3, 9, 2.3]]);
  o += P(bandD(x => 82 + hb(x) * 0.4, B, 8), C0.greenSh);
  const rb = rng(5);
  for (let x = 0; x < W; x += 62) {
    const xx = x + rb() * 18, rr = 30 + rb() * 14, top = 44 + hb(xx) + rb() * 10;
    const seed = (rb() * 1e9) | 0;
    o += wrap(xx, rr * 1.6, X => lumpCrown(X, top, rr, C0, dir, rng(seed), 0.2));
  }
  // 2. palms poking out of the canopy
  const palm = (x, h, lean, s, C) => {
    const top = [x + lean, 120 - h], ctl = [x + lean * 0.1, 120 - h * 0.55];
    const at = t => [(1 - t) * (1 - t) * x + 2 * (1 - t) * t * ctl[0] + t * t * top[0], (1 - t) * (1 - t) * 130 + 2 * (1 - t) * t * ctl[1] + t * t * top[1]];
    const Lp = [], Rp = [];
    for (let i = 0; i <= 16; i++) { const t = i / 16, p = at(t), w = (7 - 3 * t) * s; Lp.push([p[0] - w, p[1]]); Rp.push([p[0] + w, p[1]]); }
    let t = P(poly(Lp.concat(Rp.reverse())), C.bark);
    for (let i = 2; i < 12; i++) { const p = at(i / 12), w = (7 - 3 * i / 12) * s; t += strokeP(`M${f(p[0] - w + 1)} ${f(p[1])}q${f(w)} 3 ${f(2 * w - 2)} 0`, mix(C.bark, C.greenDk, 0.4), 1.4 * s); }
    const fr = [[-2.95, 66, 40], [-2.5, 70, 26], [-2.0, 40, 12], [-1.15, 40, 12], [-0.65, 70, 28], [-0.2, 66, 42]];
    fr.forEach(([a, len, dr], i) => {
      const b = blade(top[0], top[1], a, len * s, dr * s, 10 * s, 0.5, 18);
      t += P(b.d, i % 2 ? C.palmSh : C.palm);
      t += strokeP(line(b.spine), mix(C.palm, C.rim, 0.45), 1.2 * s, ' opacity="0.8"');
    });
    t += circ(top[0] - 4 * s, top[1] + 4 * s, 4 * s, mix(C.bark, C.greenDk, 0.3)) + circ(top[0] + 4 * s, top[1] + 5 * s, 4 * s, mix(C.bark, C.greenDk, 0.3));
    return t;
  };
  for (const p of PALMS) o += wrap(p.x + p.lean / 2, 110 * p.s, x => palm(x - p.lean / 2, p.h, p.lean, p.s, C0));
  // 3. front crown row (bigger, clearer), solid from MID_SOLID
  const hf = wave([[8, 3, 0.4], [5, 7, 1.9], [2, 12, 0.8]]);
  o += P(bandD(x => MID_SOLID - 6 + hf(x) * 0.3, B, 8), C1.greenSh);
  const rf = rng(9);
  const blos = [];
  for (let x = 0; x < W; x += 86) {
    const xx = x + rf() * 24, rr = 40 + rf() * 16, top = 82 + hf(xx) + rf() * 12;
    const seed = (rf() * 1e9) | 0;
    o += wrap(xx, rr * 1.6, X => lumpCrown(X, top, rr, C1, dir, rng(seed), 0.3));
    if (rf() < 0.55) blos.push([xx + (rf() - 0.5) * rr, top + rr * (0.5 + rf() * 0.5), (rf() * 3) | 0]);
  }
  // tiny pale blossoms (3-dot clusters)
  for (const [x, y, k] of blos) o += wrap(x, 8, X => circ(X, y, 2.6, C1.blossom[k]) + circ(X + 5, y + 2, 2.2, C1.blossom[k]) + circ(X + 1.5, y + 5, 2, C1.blossom[k]));
  // 4. deeper base (hidden behind the near canopy, keeps the bottom opaque)
  o += rect(-4, 200, W + 8, B - 200, C1.greenDk, ' opacity="0.55"');
  return svg(W, B, o, '', `sky ${skyTop(m)} ${skyBot(m)}`);
}

// =====================================================================================================
// SKY: sun, moon, clouds
// =====================================================================================================
function sun() {
  const d = rg('h', [[0, '#FFF6DC', 0.9], [0.45, '#FFF2CF', 0.4], [1, '#FFF2CF', 0]]);
  let rays = '';
  for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, r0 = 56, r1 = k % 2 ? 70 : 76, w = 0.12; rays += `M${f(100 + Math.cos(a - w) * r0)} ${f(100 + Math.sin(a - w) * r0)}Q${f(100 + Math.cos(a) * (r1 + 4))} ${f(100 + Math.sin(a) * (r1 + 4))} ${f(100 + Math.cos(a + w) * r0)} ${f(100 + Math.sin(a + w) * r0)}Z`; }
  return svg(200, 200, circ(100, 100, 98, 'url(#h)') + P(rays, '#FFF0C4', ' opacity="0.9"') + circ(100, 100, 48, '#FFF1C6', OL('#F2D9A0', 4)) + circ(100, 100, 40, '#FFF7DE') +
    ell(86, 84, 13, 8, '#FFFFFF', ' opacity="0.85"' + rot(86, 84, -35)), d, 'sun: centre (100,100), soft rounded rays, no face');
}
function moon() {
  // a soft cream crescent-ish moon (a full disc with a gentle shadow side), pale craters, a cool halo
  const d = rg('mg', [[0, '#E9F0FF', 0.55], [0.5, '#C9D8F2', 0.18], [1, '#C9D8F2', 0]]) +
    `<mask id="cr" maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="200"><rect width="200" height="200" fill="#000"/><circle cx="100" cy="100" r="46" fill="#FFF"/></mask>`;
  let b = circ(100, 100, 98, 'url(#mg)');
  b += '<g mask="url(#cr)">' + circ(100, 100, 46, '#F4EDD2') + circ(124, 90, 44, '#E2DDC8', ' opacity="0.55"') + circ(92, 106, 40, '#FBF6E4') +
    circ(80, 88, 7, '#EAE2C4') + circ(104, 124, 5.5, '#EAE2C4') + circ(70, 116, 3.6, '#EAE2C4') + circ(114, 78, 4, '#E6DEC2') + '</g>';
  b += circ(100, 100, 46, 'none', OL('#DCD2B2', 2.5));
  b += ell(84, 80, 10, 6, '#FFFFFF', ' opacity="0.75"' + rot(84, 80, -35));
  return svg(200, 200, b, d, 'moon: centre (100,100), disc r 46, cool halo, no face');
}
function cloud(type) {
  // white art (render tints it per mood with a 'source-atop' overlay); soft cool-grey shade, no outline
  const blobs = type === 'a' ? [[66, 92, 34], [112, 70, 46], [166, 60, 44], [212, 80, 36], [250, 98, 26], [38, 106, 22]] : [[60, 96, 26], [98, 78, 34], [146, 70, 40], [194, 84, 32], [234, 100, 22], [32, 108, 16]];
  let sh = '', lit = '', hi = '';
  for (const [x, y, r] of blobs) { sh += circ(x, y, r, '#E4E9F1'); lit += circ(x - r * 0.1, y - r * 0.14, r * 0.86, '#FFFFFF'); if (r > 30) hi += ell(x - r * 0.34, y - r * 0.44, r * 0.3, r * 0.14, '#FFFFFF', rot(x - r * 0.34, y - r * 0.44, -26)); }
  const base = P('M22 104Q20 126 46 126L258 126Q282 126 280 106L276 96L24 96Z', '#E4E9F1') + P('M26 102Q26 118 48 118L254 118Q276 118 274 104L270 96L28 96Z', '#FFFFFF');
  return svg(300, 140, sh + base + lit + hi, '', `cloud_${type}: centre (150,70)`);
}

// =====================================================================================================
// PARTICLES (0 0 32 32; mist 0 0 64 32)
// =====================================================================================================
function particles() {
  const out = {};
  out.mist = svg(64, 32, ell(32, 17, 31, 12, 'url(#m)') + ell(22, 15, 16, 8, 'url(#m)') + ell(44, 18, 16, 8, 'url(#m)'),
    rg('m', [[0, '#FFFFFF', 0.7], [0.6, '#FFFFFF', 0.3], [1, '#FFFFFF', 0]]));
  out.mote = svg(32, 32, circ(16, 16, 15, 'url(#m)') + circ(16, 16, 3, '#FFFBEE', ' opacity="0.9"'), rg('m', [[0, '#FFF7E2', 0.8], [0.4, '#FFF1D4', 0.3], [1, '#FFF1D4', 0]]));
  out.sparkle = svg(32, 32, circ(16, 16, 15, 'url(#k)') + P('M16 1Q17.7 14.3 31 16Q17.7 17.7 16 31Q14.3 17.7 1 16Q14.3 14.3 16 1Z', '#FFF6DA') + P('M16 7.5Q16.9 15.1 24.5 16Q16.9 16.9 16 24.5Q15.1 16.9 7.5 16Q15.1 15.1 16 7.5Z', '#FFFFFF'),
    rg('k', [[0, '#FFF8E0', 0.6], [1, '#FFF8E0', 0]]));
  out.star = svg(32, 32, circ(16, 16, 15, 'url(#t)') + P('M16 3Q17.2 14.8 29 16Q17.2 17.2 16 29Q14.8 17.2 3 16Q14.8 14.8 16 3Z', '#FFF4D2') + circ(16, 16, 3.2, '#FFFFFF'),
    rg('t', [[0, '#FFF6DA', 0.5], [1, '#FFF6DA', 0]]));
  // petal: a plumeria (frangipani) petal, cream with a soft peach base (far calmer than answer yellow / orange)
  out.petal = svg(32, 32, `<g transform="rotate(-25 16 16)">` + P('M16 3Q25 6 24.5 15Q23.5 24 16 29Q8.5 24 7.5 15Q7 6 16 3Z', '#FBF2E0', OL('#D9C3A0', 1.4)) +
    P('M16 29Q12 24 12.5 19Q16 21 19.5 19Q20 24 16 29Z', '#F3D2B0') + P('M16 29Q23.5 24 24.5 15Q24 23 16 29Z', '#EEDFC6') + ell(12.6, 10.5, 2.2, 3.6, '#FFFFFF', ' opacity="0.85"') + `</g>`);
  // leaf: a glossy jungle leaf with a drip tip, muted sage-olive (calmer than answer green); weather may tint it warm at sunset
  out.leaf = svg(32, 32, `<g transform="rotate(-30 16 16)">` + P('M16 2.5Q17.5 5 19 6Q25 10 24 18Q22.5 25 16 29Q9.5 25 8 18Q7 10 13 6Q14.5 5 16 2.5Z', '#A9BC86', OL('#6F8456', 1.6)) +
    P('M16 29Q22.5 25 24 18Q25 10 19 6Q21 17 16 29Z', '#93A872', ' opacity="0.85"') +
    strokeP('M16 31L16 6M16 12L12.2 9.6M16 16.5L10.8 13.4M16 21L11.2 18.2M16 12L19.8 9.6M16 16.5L21.2 13.4M16 21L20.8 18.2', '#6F8456', 1.1) +
    ell(12.2, 12, 1.9, 3.6, '#E4ECCB', ' opacity="0.85"') + `</g>`);
  // butterfly: a pale aqua jungle butterfly with cream spots (low chroma, never answer blue)
  out.butterfly = svg(32, 32, P('M15.5 15Q8 3.5 3.5 7.5Q1 13 7 16Q2 21 6.5 25Q11 27 15.5 18Z', '#BFDCDA', OL('#7FA3A2', 1.4)) +
    P('M16.5 15Q24 3.5 28.5 7.5Q31 13 25 16Q30 21 25.5 25Q21 27 16.5 18Z', '#B2D3D2', OL('#7FA3A2', 1.4)) +
    circ(7.5, 10.5, 2, '#F6F0DE') + circ(24.5, 10.5, 2, '#F6F0DE') + circ(8, 21.5, 1.4, '#F6F0DE') + circ(24, 21.5, 1.4, '#F6F0DE') +
    rect(15, 10, 2, 13, '#6E5A4C', ' rx="1"') + strokeP('M15.6 10.5Q14 7 12.5 6M16.4 10.5Q18 7 19.5 6', '#6E5A4C', 1));
  // firefly: a soft glowing dot (lime-cream, not answer yellow) with a warm core
  out.firefly = svg(32, 32, circ(16, 16, 15.5, 'url(#f)') + circ(16, 16, 4.2, '#F6F7C8') + circ(16, 16, 2.4, '#FFFFF0'),
    rg('f', [[0, '#EEF2A6', 0.85], [0.3, '#E2EC9A', 0.45], [0.7, '#DDE89A', 0.12], [1, '#DDE89A', 0]]));
  out.dot = svg(32, 32, circ(16, 16, 13, '#FFFFFF') + P('M3 16a13 13 0 1 0 26 0a13 13 0 1 0 -26 0ZM3.6 14.8a11.2 11.2 0 1 0 22.4 0a11.2 11.2 0 1 0 -22.4 0Z', '#DADADA', ' fill-rule="evenodd"') + ell(11.5, 11, 4.2, 2.8, '#FFFFFF', ' transform="rotate(-35 11.5 11)"'));
  out.confetti_a = svg(32, 32, `<g transform="rotate(18 16 16)"><rect x="8" y="11" width="16" height="10" rx="2.5" fill="#FFFFFF"/><rect x="8" y="16.5" width="16" height="4.5" rx="2" fill="#D8D8D8"/></g>`);
  out.confetti_b = svg(32, 32, strokeP('M5 21Q9 11 13 19T21 17T27 11', '#DADADA', 4.6) + strokeP('M5 20.3Q9 10.3 13 18.3T21 16.3T27 10.3', '#FFFFFF', 2.6));
  out.dust = svg(32, 32, circ(13, 18, 10, 'url(#d)') + circ(20, 14, 10, 'url(#d)') + circ(19, 21, 9, 'url(#d)'), rg('d', [[0, '#F7F1EA', 0.9], [0.6, '#ECE2D6', 0.45], [1, '#ECE2D6', 0]]));
  return out;
}

// =====================================================================================================
function main() {
  const env = path.join(A, 'env'), par = path.join(A, 'particles');
  fs.mkdirSync(env, { recursive: true }); fs.mkdirSync(par, { recursive: true });
  const wr = (dir, n, s) => fs.writeFileSync(path.join(dir, n + '.svg'), s);
  for (const fn of fs.readdirSync(env)) if (fn.endsWith('.svg')) fs.unlinkSync(path.join(env, fn));
  const ps = particles();
  for (const fn of fs.readdirSync(par)) if (fn.endsWith('.svg') && !ps[fn.slice(0, -4)]) fs.unlinkSync(path.join(par, fn));   // feather, raindrop, splash, rainbow_sparkle
  for (const m of MOODS) { wr(env, 'far_' + m, far(m)); wr(env, 'mid_' + m, mid(m)); }
  wr(env, 'sun', sun()); wr(env, 'moon', moon()); wr(env, 'cloud_a', cloud('a')); wr(env, 'cloud_b', cloud('b'));
  for (const k of Object.keys(ps)) wr(par, k, ps[k]);
  // sanity: no <text>, no scripts, no fonts, no external refs, ≤ 1 blur, width/height = viewBox
  for (const dir of [env, par]) for (const fn of fs.readdirSync(dir)) {
    const s = fs.readFileSync(path.join(dir, fn), 'utf8');
    if (/<text|<script|font|href=|url\((?!#)|feGaussianBlur[\s\S]*feGaussianBlur|NaN|undefined|Infinity/.test(s)) throw new Error('SVG rule broken in ' + fn);
    const mm = s.match(/width="(\d+)" height="(\d+)" viewBox="0 0 (\d+) (\d+)"/);
    if (!mm || mm[1] !== mm[3] || mm[2] !== mm[4]) throw new Error('size != viewBox in ' + fn);
  }
  let kb = 0; for (const fn of fs.readdirSync(env)) kb += fs.statSync(path.join(env, fn)).size;
  console.log('wrote env (' + fs.readdirSync(env).length + ' files, ' + Math.round(kb / 1024) + ' KB): ' + fs.readdirSync(env).join(' ') + '\nparticles: ' + Object.keys(ps).join(', '));
}
module.exports = { MOODS, SKY, HAZE, GRADE, RIM, FAR_SOLID, FAR_BASE, FAR_TOP, MID_FAR, MID_SOLID, MID_BASE, MID_DROP };
if (require.main === module) main();
