// Suri's Clam Pairs: ONE coral reef at four times of day — environment, particle and sea-item art generator
// (100 % original, procedurally laid out flat-cartoon SVG; no traced or copied art).
// Usage: node tools/art_env.js            Preview scenes + seam proof + sheets: node tools/env_scenes.js
//
// Writes
//   game/assets/default/env/{far,mid,ground}_{morning,noon,sunset,night}.svg  (deletes the old *_{spring,summer,autumn,winter}.svg)
//   env/sun.svg (the sun seen from underwater: soft bright disc + wavy shimmer rings), env/moon.svg (moon through the surface,
//   wobbly refracted edge), env/cloud1..3.svg (faint surface light-glimmer nets, white, meant for alpha ≤ 0.35),
//   env/log.svg (= Suri's seat: a round mossy rock with a little tube sponge and a sea star)
//   game/assets/default/particles/{bubble, plankton, petal_a/b (drifting seaweed bits), leaf_a/b (tiny fish, facing RIGHT),
//   snow (marine snow), pollen (light mote), firefly (bioluminescent dot), sparkle, star, puff (sand puff, near-white so it
//   tints to #EADBB8), confetti_a/b (tiny scallop shell / bubble ring, white-grey for tinting), dragonfly_s (tiny jellyfish, upright)}
//   game/assets/default/items/animal_{fish,octopus,crab,seahorse,starfish,turtle}.svg and
//   home_{cave,shell,coral,seagrass,rockpool,beach}.svg (128 × 128 stickers with a white sticker border, homes EMPTY).
//
// References looked at (ideas only): generic layered "cartoon underwater game background" stock compositions and a
// how-to-draw-a-coral-reef guide for kids (brain coral = dome with meander grooves, sea fan = flat branching fan, tube
// sponges = clustered open cylinders, staghorn = round-tipped branches). No Nemo / Dory / SpongeBob / Octonauts / Ariel art.
//
// Tiling: every band edge is a sum of sines with INTEGER periods over W (f(0) = f(W)); every object crossing an edge is drawn
// again at x ± W (wrap()), so the left and right edges of each layer match exactly.
// All 4 moods share ONE layout (same rocks, kelp, corals, shells); only the colour cast changes (+ night glow dots), so the
// 2.5 s crossfade never "jumps".
// Colour rule (DESIGN §3/§6): far layers are pulled toward the water colour at their height; every surface is a muted
// pastel — always calmer than the answer colours (#E84A4A #3C8DE8 #FFD23F #4CC26B #FF9A2E #9B6BE0 #FF8FC0).
//
// Layer geometry (svg coords) — unchanged so render.js keeps working:
//   far    0 0 1200 420 : transparent top; distant reef rocks (top ≈ y 140), kelp forest (top ≈ y 70), reef slope y ≈ 262,
//                         sandy plain OPAQUE y ≥ 300.
//   mid    0 0 1200 360 : transparent top; coral garden (tallest top ≈ y 96) on a rocky back band (y ≈ 214), OPAQUE y ≥ 232.
//   ground 0 0 1200 260 : transparent above the sand edge (edge y 37..43, seagrass / pebbles up to y ≈ 14); opaque y ≥ 46;
//                         the sand fades into GROUND_FILL over y 222 → 260.
//   log    0 0 320 140  : Suri's mossy rock. Seat top centre = (160, 34) (soft top y 24..40, x 62..258), bottom y ≈ 128.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const W = 1200;
const INK = '#24384A';   // deep sea-ink outline (characters / props / items)
const f = n => (Math.round(n * 10) / 10).toString();

// ---------------- helpers ----------------
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const wave = terms => x => terms.reduce((s, [a, k, p]) => s + a * Math.sin(2 * Math.PI * k * x / W + p), 0);
const P = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const circ = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${extra}/>`;
const ell = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${extra}/>`;
const rect = (x, y, w, h, fill, rx = 0, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}"${rx ? ` rx="${f(rx)}"` : ''} fill="${fill}"${extra}/>`;
const strokeP = (d, col, w, extra = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const poly = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z';
const line = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L');
function svg(w, h, body, defs = '', xlink = false) {
  return `<svg xmlns="http://www.w3.org/2000/svg"${xlink ? ' xmlns:xlink="http://www.w3.org/1999/xlink"' : ''} width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
}
function wrap(x, half, fn) { let o = fn(x); if (x + half > W) o += fn(x - W); if (x - half < 0) o += fn(x + W); return o; }
function bandD(yf, bottom, step = 6) { const pts = [[0, bottom]]; for (let x = 0; x <= W; x += step) pts.push([x, yf(x)]); pts.push([W, bottom]); return poly(pts); }
const edgeLine = (yf, dy = 0, step = 6) => line(Array.from({ length: W / step + 1 }, (_, i) => [i * step, yf(i * step) + dy]));
const lg = (id, x1, y1, x2, y2, stops) => `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">` + stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a !== 1 ? ` stop-opacity="${a}"` : ''}/>`).join('') + '</linearGradient>';
const rg = (id, stops, extra = '') => `<radialGradient id="${id}"${extra}>` + stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a !== 1 ? ` stop-opacity="${a}"` : ''}/>`).join('') + '</radialGradient>';
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const toHex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
function mix(a, b, t) { const x = hex(a), y = hex(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); }
function desat(c, t) { const x = hex(c), l = 0.3 * x[0] + 0.59 * x[1] + 0.11 * x[2]; return toHex(x.map(v => v + (l - v) * t)); }
// Catmull-Rom through pts (+ per-point widths) → dense samples
function spline(pts, ws, n = 10) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const q = j => 0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3);
      out.push([q(0), q(1), ws ? ws[i] + (ws[i + 1] - ws[i]) * t : 0]);
    }
  }
  const L = pts[pts.length - 1]; out.push([L[0], L[1], ws ? ws[ws.length - 1] : 0]);
  return out;
}
// a tapered tube with round caps along a smooth centre line (filled path)
function tube(pts, ws, n = 10) {
  const d = spline(pts, ws, n), Lft = [], Rgt = [];
  for (let i = 0; i < d.length; i++) {
    const a = d[Math.max(0, i - 1)], b = d[Math.min(d.length - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const h = d[i][2] / 2; Lft.push([d[i][0] - ty * h, d[i][1] + tx * h]); Rgt.push([d[i][0] + ty * h, d[i][1] - tx * h]);
  }
  const nc = n < 6 ? 4 : 8, cap = (c, from, h) => { const pts2 = []; const a0 = Math.atan2(from[1] - c[1], from[0] - c[0]); for (let k = 1; k < nc; k++) { const a = a0 - Math.PI * k / nc; pts2.push([c[0] + Math.cos(a) * h, c[1] + Math.sin(a) * h]); } return pts2; };
  const e = d[d.length - 1], s = d[0];
  const pts2 = [...Lft, ...cap(e, Lft[Lft.length - 1], e[2] / 2), ...Rgt.reverse(), ...cap(s, Rgt[Rgt.length - 1], s[2] / 2)];
  return poly(pts2);
}
// rounded n-point star path
function starD(cx, cy, R, r, n = 5, rot = -90, round = 0.22) {
  const pt = (i) => { const a = (rot + i * 180 / n) * Math.PI / 180, rr = i % 2 ? r : R; return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]; };
  const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  let d = '';
  for (let i = 0; i < 2 * n; i += 2) {
    const prev = pt((i - 1 + 2 * n) % (2 * n)), tip = pt(i), next = pt(i + 1);
    const a = lerp(prev, tip, 1 - round), b = lerp(tip, next, round);
    d += (i ? 'L' : 'M') + f(a[0]) + ' ' + f(a[1]) + `Q${f(tip[0])} ${f(tip[1])} ${f(b[0])} ${f(b[1])}`;
    const nn = pt((i + 2) % (2 * n)), aa = lerp(next, nn, 0);
    // soft inner corner
    const c1 = lerp(tip, next, 0.82), c2 = lerp(next, nn, 0.18);
    d += `L${f(c1[0])} ${f(c1[1])}Q${f(aa[0])} ${f(aa[1])} ${f(c2[0])} ${f(c2[1])}`;
  }
  return d + 'Z';
}

// ---------------- water + palettes ----------------
const MOODS = ['morning', 'noon', 'sunset', 'night'];
// DESIGN §6 water (top → bottom over 0..groundY) and the horizon tint
const WATER = {
  morning: { top: '#9ED7D3', bottom: '#5FA9B4', horizon: '#7DBDBF' },
  noon: { top: '#A8E6E6', bottom: '#4FB2C4', horizon: '#79CCD3' },
  sunset: { top: '#F2C4A6', bottom: '#6F9FB0', horizon: '#D9B9A6' },
  night: { top: '#2E5677', bottom: '#16324A', horizon: '#24486A' },
};
// haze = the water colour at the height of the far / mid layers (≈ 70 % down the gradient, nudged to the horizon tint)
const HAZE = Object.fromEntries(MOODS.map(m => [m, mix(mix(WATER[m].top, WATER[m].bottom, 0.66), WATER[m].horizon, 0.3)]));
const HAZE_AMT = { farB: 0.7, far0: 0.58, far1: 0.48, far2: 0.38, far3: 0.3, mid0: 0.26, mid1: 0.12, mid2: 0.06, ground: 0 };
// time-of-day colour cast on every surface (before the haze); night is also desaturated
const CAST = { morning: ['#CDEFE0', 0.14, 0], noon: ['#FFFFFF', 0.06, 0], sunset: ['#F7C7A3', 0.2, 0.05], night: ['#2B4C70', 0.5, 0.35] };
const COMMON = {
  sand: '#EADBB8', sandSh: '#D8C59E', sandLt: '#F6EDD6', sandDk: '#C9B38A',
  rock: '#B9AFA2', rockSh: '#A0968A', rockLt: '#D3CBC0',
  kelp: '#7FA88A', kelpSh: '#668F73', kelpLt: '#A3C4AA',
  moss: '#9DBB8E', mossSh: '#83A577',
  glass: '#A9D8CF', glassSh: '#8CC2B8',
  blush: '#EDB8A8', blushSh: '#D99E8D',
  lilac: '#CFC2DD', lilacSh: '#B6A7C8',
  butter: '#EEDCA8', butterSh: '#DAC58A',
  peach: '#F1C9A8', peachSh: '#DDAF8B',
  shell: '#F8EEE2', shellSh: '#E3CFBB',
  line: '#6F8088',
};
const GLOW = ['#B9FFF1', '#FFCDEE', '#FFF3B8'];   // night anemone / plankton glows (not cast — they are lights)
function castC(c, m) { const [to, a, ds] = CAST[m]; return mix(desat(c, ds), to, a); }
function pal(layer, m) {
  const o = {};
  for (const [k, v] of Object.entries(COMMON)) o[k] = mix(castC(v, m), HAZE[m], HAZE_AMT[layer]);
  o.ol = mix(castC(COMMON.line, m), HAZE[m], Math.min(0.9, HAZE_AMT[layer] * 1.35));
  o.hl = mix(castC('#FFFFFF', m), HAZE[m], HAZE_AMT[layer]);
  o.haze = HAZE[m]; o.night = m === 'night'; o.m = m;
  return o;
}
const OUT = (C, w = 2.2) => ` stroke="${C.ol}" stroke-width="${w}" stroke-linejoin="round"`;
const GLOW_DEFS = GLOW.map((c, i) => rg('gl' + i, [[0, c, 0.95], [0.35, c, 0.45], [1, c, 0]])).join('');

// ---------------- reef props (x, base = ground line, s = scale, C = palette) ----------------
// a soft glowing anemone dot (night)
function glowDot(x, y, s, i) {
  const c = GLOW[i % 3];
  let t = circ(x, y, 15 * s, `url(#gl${i % 3})`);
  for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + (k - 2) * 0.42; t += strokeP(`M${f(x)} ${f(y + 2 * s)}q${f(Math.cos(a) * 3 * s)} ${f(Math.sin(a) * 3 * s)} ${f(Math.cos(a) * 6 * s)} ${f(Math.sin(a) * 6 * s)}`, c, 1.6 * s, ' opacity="0.9"'); }
  return t + circ(x, y + 2 * s, 2.2 * s, '#FFFFFF', ' opacity="0.9"');
}
// rounded rock with a lighter top, moss patches and a few barnacles
function rock(x, base, s, C, seed, detail = true) {
  const r = rng(seed), w = 54 * s, h = 46 * s;
  const d = `M${f(x - w)} ${f(base)}C${f(x - w * 1.05)} ${f(base - h * 0.7)} ${f(x - w * 0.55)} ${f(base - h * 1.05)} ${f(x - w * 0.05)} ${f(base - h)}C${f(x + w * 0.5)} ${f(base - h * 0.98)} ${f(x + w * 1.02)} ${f(base - h * 0.62)} ${f(x + w)} ${f(base)}Z`;
  let t = ell(x + 6 * s, base + 2, w * 1.02, 6 * s, C.sandDk, ' opacity="0.55"');
  t += P(d, C.rock, detail ? OUT(C) : '');
  t += P(`M${f(x + w * 0.25)} ${f(base - h * 0.95)}C${f(x + w * 0.8)} ${f(base - h * 0.8)} ${f(x + w * 1.02)} ${f(base - h * 0.5)} ${f(x + w * 0.98)} ${f(base - 1)}L${f(x + w * 0.3)} ${f(base - 1)}C${f(x + w * 0.5)} ${f(base - h * 0.4)} ${f(x + w * 0.45)} ${f(base - h * 0.75)} ${f(x + w * 0.25)} ${f(base - h * 0.95)}Z`, C.rockSh, ' opacity="0.8"');
  t += ell(x - w * 0.35, base - h * 0.72, w * 0.3, h * 0.14, C.rockLt, ` opacity="0.9" transform="rotate(-18 ${f(x - w * 0.35)} ${f(base - h * 0.72)})"`);
  if (!detail) return t;
  // moss cap
  t += P(`M${f(x - w * 0.62)} ${f(base - h * 0.78)}C${f(x - w * 0.4)} ${f(base - h * 1.08)} ${f(x + w * 0.4)} ${f(base - h * 1.1)} ${f(x + w * 0.62)} ${f(base - h * 0.8)}Q${f(x + w * 0.4)} ${f(base - h * 0.74)} ${f(x + w * 0.25)} ${f(base - h * 0.84)}Q${f(x + w * 0.05)} ${f(base - h * 0.7)} ${f(x - w * 0.15)} ${f(base - h * 0.84)}Q${f(x - w * 0.4)} ${f(base - h * 0.7)} ${f(x - w * 0.62)} ${f(base - h * 0.78)}Z`, C.moss, OUT(C, 1.6));
  for (let i = 0; i < 3; i++) { const bx = x - w * 0.5 + r() * w, by = base - h * (0.25 + r() * 0.3); t += circ(bx, by, 3.4 * s, C.rockLt, OUT(C, 1.2)) + circ(bx, by, 1.2 * s, C.rockSh); }
  return t;
}
// brain coral: a dome with meandering grooves
function brain(x, base, s, C, col, seed) {
  const rx = 46 * s, ry = 40 * s, r = rng(seed);
  const d = `M${f(x - rx)} ${f(base)}C${f(x - rx * 1.02)} ${f(base - ry * 1.36)} ${f(x + rx * 1.02)} ${f(base - ry * 1.36)} ${f(x + rx)} ${f(base)}Z`;
  let t = ell(x + 5 * s, base + 2, rx * 1.05, 6 * s, C.sandDk, ' opacity="0.55"');
  t += P(d, C[col], OUT(C));
  t += P(`M${f(x + rx * 0.3)} ${f(base - ry * 0.96)}C${f(x + rx * 0.85)} ${f(base - ry * 0.82)} ${f(x + rx)} ${f(base - ry * 0.4)} ${f(x + rx * 0.98)} ${f(base - 1)}L${f(x + rx * 0.4)} ${f(base - 1)}C${f(x + rx * 0.6)} ${f(base - ry * 0.4)} ${f(x + rx * 0.55)} ${f(base - ry * 0.75)} ${f(x + rx * 0.3)} ${f(base - ry * 0.96)}Z`, C[col + 'Sh'], ' opacity="0.65"');
  let g = '';
  for (let j = 0; j < 5; j++) {
    const u = 0.14 + j * 0.17, yy = base - ry * u * 1.0, hw = rx * Math.sqrt(Math.max(0, 1 - u * u)) * 0.86, ph = r() * 6;
    const pts = []; for (let i = 0; i <= 24; i++) { const xx = x - hw + 2 * hw * i / 24; pts.push([xx, yy + 3.2 * s * Math.sin(i * 1.25 + ph)]); }
    g += line(pts);
  }
  t += strokeP(g, C[col + 'Sh'], 2.4 * s);
  t += ell(x - rx * 0.36, base - ry * 0.78, rx * 0.22, ry * 0.1, C.hl, ` opacity="0.55" transform="rotate(-24 ${f(x - rx * 0.36)} ${f(base - ry * 0.78)})"`);
  return t;
}
// sea fan: a flat branching fan with a faint lattice fill behind
function fan(x, base, s, C, col, seed) {
  const r = rng(seed);
  let t = P(`M${f(x - 6 * s)} ${f(base - 16 * s)}C${f(x - 70 * s)} ${f(base - 40 * s)} ${f(x - 64 * s)} ${f(base - 146 * s)} ${f(x)} ${f(base - 150 * s)}C${f(x + 64 * s)} ${f(base - 146 * s)} ${f(x + 70 * s)} ${f(base - 40 * s)} ${f(x + 6 * s)} ${f(base - 16 * s)}Z`, C[col], ' opacity="0.2"');
  let br = '';
  const grow = (x0, y0, a, len, dep) => {
    const x1 = x0 + Math.cos(a) * len, y1 = y0 + Math.sin(a) * len, mx = (x0 + x1) / 2 + (r() - 0.5) * 6 * s, my = (y0 + y1) / 2;
    br += `M${f(x0)} ${f(y0)}Q${f(mx)} ${f(my)} ${f(x1)} ${f(y1)}`;
    if (dep > 0) { grow(x1, y1, a - 0.34 - r() * 0.12, len * 0.74, dep - 1); grow(x1, y1, a + 0.34 + r() * 0.12, len * 0.74, dep - 1); }
  };
  grow(x, base, -Math.PI / 2, 34 * s, 4);
  t += strokeP(br, C.ol, 5.4 * s) + strokeP(br, C[col], 3.2 * s);
  return ell(x + 4 * s, base + 2, 18 * s, 4 * s, C.sandDk, ' opacity="0.55"') + t + rect(x - 7 * s, base - 8 * s, 14 * s, 10 * s, C.rockSh, 4 * s, OUT(C, 1.6));
}
// tube sponges: a cluster of open cylinders
function tubes(x, base, s, C, col) {
  let t = ell(x + 8 * s, base + 2, 44 * s, 6 * s, C.sandDk, ' opacity="0.55"');
  for (const [dx, h, rr] of [[-24, 62, 12], [24, 50, 11], [0, 90, 14], [42, 32, 9]]) {
    const cx = x + dx * s, top = base - h * s, R = rr * s;
    t += rect(cx - R, top, 2 * R, h * s + 2, C[col], R, OUT(C));
    t += rect(cx + R * 0.25, top + 6 * s, R * 0.6, h * s - 8 * s, C[col + 'Sh'], R * 0.3, ' opacity="0.7"');
    t += rect(cx - R * 0.65, top + 10 * s, R * 0.3, h * s * 0.55, C.hl, R * 0.15, ' opacity="0.45"');
    t += ell(cx, top + 5 * s, R * 0.72, 4.2 * s, mix(C[col + 'Sh'], C.ol, 0.45), OUT(C, 1.4));
  }
  return t;
}
// staghorn coral: round-tipped branches
function branch(x, base, s, C, col, seed) {
  const r = rng(seed); let br = '', tips = [];
  const grow = (x0, y0, a, len, dep) => {
    const x1 = x0 + Math.cos(a) * len, y1 = y0 + Math.sin(a) * len;
    br += `M${f(x0)} ${f(y0)}Q${f((x0 + x1) / 2 + Math.cos(a + 1.57) * 4 * s)} ${f((y0 + y1) / 2)} ${f(x1)} ${f(y1)}`;
    if (dep > 0) { grow(x1, y1, a - 0.45 - r() * 0.2, len * 0.78, dep - 1); grow(x1, y1, a + 0.4 + r() * 0.2, len * 0.72, dep - 1); } else tips.push([x1, y1]);
  };
  grow(x - 12 * s, base, -Math.PI / 2 - 0.35, 36 * s, 2); grow(x + 12 * s, base, -Math.PI / 2 + 0.3, 40 * s, 2);
  let t = ell(x, base + 2, 40 * s, 6 * s, C.sandDk, ' opacity="0.55"');
  t += strokeP(br, C.ol, 13.4 * s) + strokeP(br, C[col], 9.4 * s) + strokeP(br, C.hl, 2.4 * s, ` opacity="0.35" transform="translate(${f(-2 * s)} 0)"`);
  for (const [tx, ty] of tips) t += circ(tx, ty, 2.2 * s, C.hl, ' opacity="0.7"');
  return t;
}
// a seagrass tuft: tapered curved blades
function grass(x, base, s, C, seed, n = 6) {
  const r = rng(seed); let t = '';
  for (let i = 0; i < n; i++) {
    const dx = (i - (n - 1) / 2) * 7 * s, h = (46 + r() * 40) * s, lean = (i - (n - 1) / 2) * 7 * s + (r() - 0.5) * 10 * s;
    t += P(tube([[x + dx, base + 2], [x + dx + lean * 0.3, base - h * 0.45], [x + dx + lean, base - h]], [7 * s, 5.6 * s, 2 * s], s < 0.6 ? 4 : 7), i % 2 ? C.kelp : C.kelpLt, OUT(C, 1.5));
  }
  return t;
}
// a kelp strand (far silhouette): wavy stalk with blades and little float bulbs
function kelp(x0, base, height, s, C, seed) {
  const r = rng(seed), n = 9, pts = [];
  for (let i = 0; i <= n; i++) pts.push([x0 + Math.sin(i * 0.8 + seed) * 9 * s, base - height * i / n]);
  let t = P(tube(pts, pts.map((_, i) => (5 - i * 0.3) * s), 4), C.kelpSh);
  for (let i = 1; i < n; i++) {
    const [px, py] = pts[i], side = i % 2 ? 1 : -1, len = (26 - i) * s * (0.9 + r() * 0.3);
    t += P(tube([[px, py], [px + side * len * 0.5, py - len * 0.55], [px + side * len * 0.8, py - len * 1.05]], [7 * s, 8 * s, 1.5 * s], 4), i % 3 ? C.kelp : C.kelpSh);
    if (i % 3 === 1) t += circ(px + side * 4 * s, py - 2 * s, 3.4 * s, C.kelpLt);
  }
  const [tx, ty] = pts[n];
  t += P(tube([[tx, ty + 4], [tx + 5 * s, ty - 18 * s], [tx + 2 * s, ty - 34 * s]], [7 * s, 8 * s, 1.5 * s], 4), C.kelp);
  return t;
}
// distant reef rock mound with a bumpy top and coral knobs
function mound(x, base, w, h, C, seed) {
  const r = rng(seed), pts = [[x - w / 2, base + 2]];
  const ph = r() * 6;
  for (let i = 0; i <= 40; i++) { const u = i / 40; pts.push([x - w / 2 + w * u, base - h * Math.pow(Math.sin(Math.PI * u), 0.55) * (1 + 0.05 * Math.sin(u * 23 + ph))]); }
  pts.push([x + w / 2, base + 2]);
  let t = P(poly(pts), C.rockSh);
  t += strokeP(line(pts.slice(4, 22)), C.rockLt, 3, ' opacity="0.5"');
  for (let i = 0; i < 4; i++) { const u = 0.2 + r() * 0.6, bx = x - w / 2 + w * u, by = base - h * Math.pow(Math.sin(Math.PI * u), 0.55) + 2; t += ell(bx, by, 10 + r() * 10, 7 + r() * 6, C.rock); }
  return t;
}
// small shells / pebbles / starfish for the sand
function scallop(x, y, s, C, rot) {
  let t = `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)}) scale(${f(s)})">`;
  t += P('M0 6C-9 4 -11 -6 -6 -9Q0 -12 6 -9C11 -6 9 4 0 6Z', C.shell, ` stroke="${C.ol}" stroke-width="1.3" stroke-linejoin="round"`);
  t += strokeP('M0 5L0 -9M0 5L-5 -7M0 5L5 -7M0 5L-8 -3M0 5L8 -3', C.shellSh, 1.1);
  t += rect(-3, 4, 6, 3.4, C.shellSh, 1.2, ` stroke="${C.ol}" stroke-width="1"`);
  return t + '</g>';
}
function spiralShell(x, y, s, C, rot) {
  let t = `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)}) scale(${f(s)})">`;
  t += P('M-9 3C-10 -4 -4 -8 2 -7L10 -11L7 -3C9 3 4 8 -2 7C-6 7 -8 5 -9 3Z', C.peach, ` stroke="${C.ol}" stroke-width="1.3" stroke-linejoin="round"`);
  t += strokeP('M-1 2C-4 1 -3 -3 0 -3C3 -3 4 1 1 3', C.peachSh, 1.2) + ell(-6, 4, 2.4, 1.8, C.peachSh);
  return t + '</g>';
}
function starfish(x, y, s, C, rot) {
  return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)})">` + P(starD(0, 0, 13 * s, 5.6 * s, 5, -90, 0.28), C.blush, ` stroke="${C.ol}" stroke-width="1.6" stroke-linejoin="round"`)
    + P(starD(-0.6, -0.8, 8 * s, 3.6 * s, 5, -90, 0.3), mix(C.blush, C.hl, 0.25)) + [0, 72, 144, 216, 288].map(a => circ(Math.cos((a - 90) * Math.PI / 180) * 6 * s, Math.sin((a - 90) * Math.PI / 180) * 6 * s, 1.1 * s, C.blushSh)).join('') + '</g>';
}
const pebbles = (x, y, s, C, r) => { let t = ''; for (let i = 0; i < 3; i++) { const px = x + (i - 1) * 9 * s + (r() - 0.5) * 4, rx = (4 + r() * 3) * s, col = [C.rock, C.rockLt, C.sandDk][i]; t += ell(px + 1, y + 1.5, rx, rx * 0.6, C.sandDk, ' opacity="0.6"') + ell(px, y, rx, rx * 0.62, col, ` stroke="${C.ol}" stroke-width="1"`) + ell(px - rx * 0.3, y - rx * 0.25, rx * 0.35, rx * 0.18, C.hl, ' opacity="0.6"'); } return t; };

// ---------------- FAR: hazy reef rocks + kelp forest + sandy slope (0 0 1200 420) ----------------
const FAR_ROCKS = [{ x: 130, w: 400, h: 150 }, { x: 480, w: 300, h: 100 }, { x: 820, w: 440, h: 165 }, { x: 1110, w: 300, h: 112 }];
const KELP = [{ x: 40, n: 3 }, { x: 330, n: 4 }, { x: 620, n: 2 }, { x: 900, n: 4 }, { x: 1120, n: 2 }];
function far(m) {
  const CB = pal('farB', m), C0 = pal('far0', m), C1 = pal('far1', m), C2 = pal('far2', m), C3 = pal('far3', m);
  let o = '';
  FAR_ROCKS.forEach((D, i) => { o += wrap(D.x, D.w / 2 + 4, X => mound(X, 296, D.w, D.h, CB, 40 + i)); });
  // kelp forest
  KELP.forEach((K, i) => { for (let j = 0; j < K.n; j++) { const x = K.x + j * 26 - K.n * 10, h = 170 + ((i * 3 + j * 5) % 4) * 22; o += wrap(x, 50, X => kelp(X, 300, h, 1, C0, 7 + i * 5 + j)); } });
  // reef slope with rounded rock bumps and coral silhouettes
  const h0 = wave([[8, 2, 0.4], [5, 3, 2.1], [3, 7, 1.1]]), ridge = x => 262 + h0(x);
  const rr = rng(3);
  for (let i = 0; i < 10; i++) { const x = 40 + i * 120 + rr() * 40, rw = 30 + rr() * 26; o += wrap(x, rw + 2, X => ell(X, ridge(x) + 4, rw, rw * 0.6, C1.rockSh)); }
  o += P(bandD(ridge, 420), C1.sandDk);
  o += strokeP(edgeLine(ridge, 1.5), C1.sandLt, 2.5, ' opacity="0.4"');
  const rc = rng(5);
  for (let i = 0; i < 9; i++) {
    const x = 70 + i * 133 + rc() * 30, y = ridge(x) + 30, k = i % 3;
    o += wrap(x, 40, X => k === 0 ? brain(X, y, 0.4, C2, 'lilac', i) : k === 1 ? fan(X, y, 0.34, C2, 'blush', i) : branch(X, y, 0.4, C2, 'glass', i));
  }
  // the sandy plain (opaque from y 300)
  const h1 = wave([[5, 2, 0.7], [3, 5, 2.4], [1.5, 9, 1.0]]);
  o += P(bandD(x => 292 + h1(x), 420), C2.sandSh);
  o += strokeP(edgeLine(x => 292 + h1(x), 1.5), C2.sandLt, 3, ' opacity="0.7"');
  // faint ripple strokes on the plain
  let rip = ''; for (let j = 0; j < 3; j++) rip += edgeLine(x => 312 + j * 12 + 2.5 * Math.sin(2 * Math.PI * (16 + j * 3) * x / W + j), 0, 4);
  o += strokeP(rip, C2.sandLt, 1.8, ' opacity="0.45"');
  // front band (y ≈ 352), a step closer: rocks + seagrass tufts
  const h2 = wave([[6, 2, 2.0], [4, 5, 0.3], [2, 11, 1.4]]), fr = x => 352 + h2(x);
  const r3 = rng(13);
  for (let i = 0; i < 7; i++) { const x = 60 + i * 170 + r3() * 40; o += wrap(x, 40, X => (i % 2 ? rock(X, fr(x) + 8, 0.5, C3, i, false) : grass(X, fr(x) + 6, 0.5, C3, i, 5))); }
  o += P(bandD(fr, 420), C3.sand);
  o += strokeP(edgeLine(fr, 1.5), C3.sandLt, 3, ' opacity="0.6"');
  if (m === 'night') { const rg2 = rng(77); for (let i = 0; i < 7; i++) { const x = 80 + i * 165 + rg2() * 50, y = 250 + rg2() * 60; o += wrap(x, 12, X => glowDot(X, y, 0.55, i)); } }
  return svg(W, 420, o, m === 'night' ? GLOW_DEFS : '');
}

// ---------------- MID: coral garden (0 0 1200 360) ----------------
const MID = [
  ['rock', 40, 0.9], ['brain', 140, 1.0, 'lilac'], ['fan', 250, 1.0, 'blush'], ['tubes', 352, 0.95, 'peach'], ['grass', 425, 1],
  ['branch', 505, 1.0, 'glass'], ['rock', 610, 1.15], ['brain', 668, 0.7, 'butter'], ['fan', 770, 0.9, 'lilac'], ['tubes', 870, 1.0, 'butter'],
  ['brain', 975, 1.05, 'blush'], ['grass', 1050, 0.9], ['branch', 1128, 0.95, 'peach'],
];
const MID_OPAQUE = 232;
function mid(m) {
  const C0 = pal('mid0', m), C1 = pal('mid1', m), C2 = pal('mid2', m);
  let o = '';
  // rocky back band (opaque from y 232) with low coral silhouettes on it
  const hb = wave([[5, 2, 1.1], [3, 3, 0.2], [2, 7, 2.6], [1.4, 13, 0.6]]), back = x => 214 + hb(x);
  const rb = rng(21);
  for (let i = 0; i < 12; i++) { const x = 30 + i * 100 + rb() * 40, rw = 26 + rb() * 24; o += wrap(x, rw + 2, X => ell(X, back(x) + 6, rw, rw * 0.55, C0.rock)); }
  [[90, 'brain', 'peach'], [300, 'branch', 'lilac'], [560, 'fan', 'glass'], [720, 'brain', 'glass'], [940, 'branch', 'blush'], [1160, 'fan', 'butter']].forEach(([x, k, col], i) => {
    o += wrap(x, 40, X => k === 'brain' ? brain(X, back(x) + 14, 0.55, C0, col, i) : k === 'fan' ? fan(X, back(x) + 14, 0.55, C0, col, i) : branch(X, back(x) + 14, 0.6, C0, col, i));
  });
  o += P(bandD(back, 360), C0.rockSh);
  o += strokeP(edgeLine(back, 1.5), C0.rockLt, 3, ' opacity="0.6"');
  // the coral garden on the reef floor (base ≈ y 262)
  for (const [k, x, s, col] of MID) {
    const b = 262 + ((x * 7) % 9) - 4;
    o += wrap(x, 82 * s, X => k === 'rock' ? rock(X, b, s, C1, x) : k === 'brain' ? brain(X, b, s, C1, col, x) : k === 'fan' ? fan(X, b, s, C1, col, x)
      : k === 'tubes' ? tubes(X, b, s, C1, col) : k === 'branch' ? branch(X, b, s, C1, col, x) : grass(X, b, s, C1, x, 7));
  }
  // front sand verge (y ≈ 268)
  const hf = wave([[3, 2, 2.4], [2, 4, 0.9], [1, 9, 0.2]]), front = x => 268 + hf(x);
  o += P(bandD(front, 360), C2.sand);
  o += strokeP(edgeLine(front, 1.5), C2.sandLt, 3, ' opacity="0.9"');
  let rip = ''; for (let j = 0; j < 4; j++) rip += edgeLine(x => 290 + j * 17 + 3 * Math.sin(2 * Math.PI * (14 + j * 2) * x / W + j * 1.7), 0, 4);
  o += strokeP(rip, C2.sandSh, 2.2, ' opacity="0.7"');
  const rd = rng(23);
  for (let i = 0; i < 14; i++) {
    const x = 30 + i * 86 + rd() * 30, y = 284 + rd() * 56, k = i % 4, rot = rd() * 60 - 30;
    o += wrap(x, 30, X => k === 0 ? grass(X, y, 0.42, C2, i, 5) : k === 1 ? pebbles(X, y, 1, C2, rng(i)) : k === 2 ? scallop(X, y, 1, C2, rot) : spiralShell(X, y, 1, C2, rot));
  }
  if (m === 'night') { const rg2 = rng(91); for (let i = 0; i < 6; i++) { const x = 100 + i * 200 + rg2() * 60, y = 236 + rg2() * 40; o += wrap(x, 18, X => glowDot(X, y, 1.05, i + 1)); } }
  return svg(W, 360, o, m === 'night' ? GLOW_DEFS : '');
}

// ---------------- GROUND: rippled sand with shells, pebbles and starfish (0 0 1200 260) ----------------
function ground(m) {
  const C = pal('ground', m);
  let o = '', defs = m === 'night' ? GLOW_DEFS : '';
  const top = wave([[2.2, 1, 0.3], [1.1, 4, 2.0], [0.7, 9, 1.1]]), te = x => 40 + top(x);
  defs += lg('sd', 0, 0, 0, 1, [[0, C.sand], [0.6, mix(C.sand, C.sandSh, 0.5)], [1, C.sandSh]]);
  defs += lg('fade', 0, 0, 0, 1, [[0, C.sandSh, 0], [1, C.sandSh, 1]]);
  // seagrass + pebbles peeking over the edge (behind the sand)
  const rt = rng(41);
  for (let i = 0; i < 9; i++) { const x = 60 + i * 135 + rt() * 40; o += wrap(x, 30, X => grass(X, te(x) + 10, 0.36, C, 100 + i, 5)); }
  o += P(bandD(te, 260), 'url(#sd)');
  // ripples (integer periods → seamless): a shade line with a light line just above it
  const rows = [62, 86, 112, 140, 170, 202];
  rows.forEach((y, j) => {
    const k = 13 + j * 2, ph = j * 1.3, a = 3 + j * 0.6, yf = x => y + a * Math.sin(2 * Math.PI * k * x / W + ph) + 1.5 * Math.sin(2 * Math.PI * 3 * x / W + j);
    o += strokeP(edgeLine(yf, 0, 4), C.sandSh, 2.6 + j * 0.4, ' opacity="0.8"') + strokeP(edgeLine(yf, -2.4 - j * 0.3, 4), C.sandLt, 1.8 + j * 0.3, ' opacity="0.8"');
  });
  o += strokeP(edgeLine(te, 1.8), C.sandLt, 3, ' opacity="0.95"');
  o += strokeP(edgeLine(te, 5), C.sandSh, 1.6, ' opacity="0.45"');
  // shells, pebbles, starfish
  const rd = rng(17);
  for (let i = 0; i < 16; i++) {
    const x = 30 + i * 75 + rd() * 30, y = 64 + rd() * 140, rot = rd() * 80 - 40, k = i % 4, s = 1.1 + (y - 60) / 140 * 0.5;
    o += wrap(x, 20, X => k === 0 ? scallop(X, y, s, C, rot) : k === 1 ? pebbles(X, y, s, C, rng(i + 9)) : k === 2 ? spiralShell(X, y, s, C, rot) : ell(X, y, 3 * s, 2 * s, C.sandDk, ' opacity="0.7"') + ell(X + 8, y + 4, 2 * s, 1.4 * s, C.sandDk, ' opacity="0.6"'));
  }
  o += wrap(300, 30, X => starfish(X, 150, 1.6, C, 12));
  o += wrap(930, 30, X => starfish(X, 104, 1.3, C, -20));
  o += wrap(640, 30, X => pebbles(X, 210, 1.7, C, rng(5)));
  if (m === 'night') { const rg2 = rng(55); for (let i = 0; i < 7; i++) { const x = 90 + i * 170 + rg2() * 40, y = 70 + rg2() * 120; o += wrap(x, 18, X => glowDot(X, y, 0.95, i)); } }
  // fade into the floor colour (render.js fills below svg y 260 with GROUND_FILL)
  o += rect(0, 222, W, 38, 'url(#fade)');
  return svg(W, 260, o, defs);
}
const GROUND_FILL = Object.fromEntries(MOODS.map(m => [m, pal('ground', m).sandSh]));

// ---------------- sky (surface) props ----------------
// the sun seen from underwater: a soft bright disc with two wavy shimmer rings (no face)
function sun() {
  const defs = rg('sg', [[0, '#FFFFFF', 0.95], [0.22, '#FFF8DC', 0.75], [0.5, '#FFF3C8', 0.28], [1, '#FFF3C8', 0]]) + rg('sd', [[0, '#FFFFFF'], [0.7, '#FFFBEA'], [1, '#FFF2C4']]);
  let o = circ(100, 100, 99, 'url(#sg)');
  const ring = (r0, amp, n, ph) => { const pts = []; for (let i = 0; i <= 96; i++) { const a = i / 96 * Math.PI * 2; const r = r0 + amp * Math.sin(a * n + ph); pts.push([100 + Math.cos(a) * r, 100 + Math.sin(a) * r]); } return poly(pts); };
  o += strokeP(ring(72, 4, 9, 0.4), '#FFFFFF', 3, ' opacity="0.45"');
  o += strokeP(ring(56, 3, 12, 1.2), '#FFFFFF', 4, ' opacity="0.65"');
  o += P(ring(38, 1.6, 10, 0), 'url(#sd)');
  o += ell(88, 88, 12, 7, '#FFFFFF', ' opacity="0.9" transform="rotate(-30 88 88)"');
  return svg(200, 200, o, defs);
}
// the moon through the surface: pale disc with a softly wobbling edge + a silver shimmer ring
function moon() {
  const defs = rg('mg', [[0, '#EAF4FF', 0.6], [0.45, '#DCEBFA', 0.2], [1, '#DCEBFA', 0]]);
  const ring = (r0, amp, n, ph) => { const pts = []; for (let i = 0; i <= 96; i++) { const a = i / 96 * Math.PI * 2; const r = r0 + amp * Math.sin(a * n + ph); pts.push([100 + Math.cos(a) * r, 100 + Math.sin(a) * r]); } return poly(pts); };
  let o = circ(100, 100, 99, 'url(#mg)');
  o += strokeP(ring(64, 3, 10, 0.8), '#F2F8FF', 2.4, ' opacity="0.4"');
  o += circ(100, 100, 42, '#D7DEE8') + circ(99, 99, 39, '#F7F9FC') + strokeP(ring(48, 1.6, 9, 0.5), '#FFFFFF', 2, ' opacity="0.5"');
  o += circ(88, 94, 6, '#ECF0F5') + circ(110, 110, 4.4, '#ECF0F5') + circ(106, 86, 3, '#ECF0F5');
  o += ell(90, 82, 9, 5, '#FFFFFF', ' opacity="0.8" transform="rotate(-30 90 82)"');
  return svg(200, 200, o, defs);
}
// faint surface light-glimmer patches (300 × 160): a net of bright wavy caustic cells fading out at the edges
function cloud(i) {
  const r = rng(300 + i * 17), sites = [];
  for (let gy = 0; gy < 5; gy++) for (let gx = 0; gx < 9; gx++) sites.push([10 + gx * 36 + (gy % 2) * 16 + (r() - 0.5) * 18, 8 + gy * 36 + (r() - 0.5) * 16]);
  // Voronoi cell of each site (box clipped by the bisector half-planes), shrunk + rounded → a caustic net
  const clip = (pg, a, b, c) => { const o = []; for (let k = 0; k < pg.length; k++) { const p = pg[k], q = pg[(k + 1) % pg.length], vp = a * p[0] + b * p[1] - c, vq = a * q[0] + b * q[1] - c; if (vp <= 0) o.push(p); if ((vp < 0) !== (vq < 0)) { const t = vp / (vp - vq); o.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } } return o; };
  let d = '';
  for (const [sx, sy] of sites) {
    if (sx < 12 || sx > 288 || sy < 10 || sy > 150) continue;
    let pg = [[sx - 60, sy - 60], [sx + 60, sy - 60], [sx + 60, sy + 60], [sx - 60, sy + 60]];
    for (const [tx, ty] of sites) { if (tx === sx && ty === sy) continue; pg = clip(pg, tx - sx, ty - sy, (tx * tx + ty * ty - sx * sx - sy * sy) / 2); }
    const cx = pg.reduce((a, p) => a + p[0], 0) / pg.length, cy = pg.reduce((a, p) => a + p[1], 0) / pg.length;
    const q = pg.map(p => [cx + (p[0] - cx) * 0.8, cy + (p[1] - cy) * 0.8]), n = q.length;
    for (let k = 0; k < n; k++) { const p = q[k], nx = q[(k + 1) % n], m0 = [(q[(k + n - 1) % n][0] + p[0]) / 2, (q[(k + n - 1) % n][1] + p[1]) / 2], m1 = [(p[0] + nx[0]) / 2, (p[1] + nx[1]) / 2]; d += (k ? '' : `M${f(m0[0])} ${f(m0[1])}`) + `Q${f(p[0])} ${f(p[1])} ${f(m1[0])} ${f(m1[1])}`; }
    d += 'Z';
  }
  const defs = rg('cm' + i, [[0, '#FFFFFF'], [0.5, '#FFFFFF', 0.75], [1, '#FFFFFF', 0]]) + `<mask id="mk${i}" maskUnits="userSpaceOnUse" x="0" y="0" width="300" height="160"><ellipse cx="150" cy="80" rx="148" ry="78" fill="url(#cm${i})"/></mask>`;
  let o = ell(150, 80, 130, 60, '#FFFFFF', ' opacity="0.14"');
  o += `<g mask="url(#mk${i})">` + strokeP(d, '#FFFFFF', 2.8, ' opacity="0.95"') + '</g>';
  return svg(300, 160, o, defs);
}

// Suri's seat (env/log.svg keeps its name): a round mossy rock with a little tube sponge and a sea star.
// Seat top centre (160, 34) (soft flat top x 64..256), bottom y ≈ 128.
function log() {
  const rockC = '#BDB2A4', rockSh = '#A3988B', rockLt = '#D7CFC3', moss = '#9DBF8C', mossSh = '#82A874', ol = INK;
  let o = ell(162, 130, 128, 8, INK, ' opacity="0.16"');
  const body = 'M160 24C206 24 244 30 262 50C276 66 276 92 266 108C256 122 236 127 206 128C178 129 140 129 112 128C82 127 62 122 52 108C42 92 44 64 58 50C76 30 114 24 160 24Z';
  o += P('M250 120C246 102 258 90 276 90C294 90 306 104 302 120C298 128 256 128 250 120Z', rockSh, ` stroke="${ol}" stroke-width="4.4" stroke-linejoin="round"`);
  o += ell(270, 100, 9, 4, rockLt, ' opacity="0.8" transform="rotate(-20 270 100)"');
  o += P(body, rockC, ` stroke="${ol}" stroke-width="6" stroke-linejoin="round"`);
  o += P('M222 56C246 56 262 52 266 56C276 72 274 94 264 108C254 121 236 126 206 127C200 127 196 127 192 127C214 108 226 84 222 56Z', rockSh, ' opacity="0.8"');
  o += P('M62 66C60 88 66 104 80 118C64 112 54 100 53 86C52 76 56 70 62 66Z', rockLt, ' opacity="0.9"');
  o += ell(96, 74, 16, 6, rockLt, ' opacity="0.6" transform="rotate(-20 96 74)"');
  // a few cracks / pits
  o += strokeP('M110 96q10 -6 18 2M190 86q8 6 4 14', rockSh, 2.4) + circ(140, 108, 2.6, rockSh) + circ(232, 100, 2.2, mix(rockSh, INK, 0.2)) + circ(88, 84, 2, rockSh);
  // moss cap over the top (the seat)
  const capD = 'M60 48C76 30 114 24 160 24C206 24 244 30 260 48C258 58 250 60 244 56Q240 70 230 60Q222 72 210 62Q200 74 186 63Q174 72 160 64Q146 74 134 63Q120 72 108 62Q98 72 88 60Q80 70 72 58Q62 62 60 48Z';
  o += P(capD, moss, ` stroke="${ol}" stroke-width="4" stroke-linejoin="round"`);
  o += P('M74 40C96 30 128 28 160 28C196 28 226 31 248 40C230 36 196 34 160 34C126 34 98 36 74 40Z', '#BCD7AE', ' opacity="0.9"');
  o += strokeP('M80 50q6 4 12 0M150 54q6 4 12 0M214 50q6 4 12 0', mossSh, 2);
  // a little tube sponge growing on the right side
  for (const [x, top, r, c] of [[238, 66, 8, '#F1C9A8'], [253, 54, 9, '#F4D2B2'], [266, 76, 7, '#EDBBA0']]) {
    o += rect(x - r, top, 2 * r, 112 - top, c, r, ` stroke="${ol}" stroke-width="3.4"`);
    o += ell(x, top + 4, r * 0.65, 3.2, '#B98A70', ` stroke="${ol}" stroke-width="1.6"`);
    o += rect(x - r * 0.6, top + 9, r * 0.35, (112 - top) * 0.5, '#FFFFFF', 1.4, ' opacity="0.45"');
  }
  // the little sea star on the front face
  o += `<g transform="translate(98 100) rotate(-14)">` + P(starD(0, 0, 15, 6.4, 5, -90, 0.28), '#F1A58E', ` stroke="${ol}" stroke-width="3" stroke-linejoin="round"`)
    + P(starD(-0.8, -1, 9, 4, 5, -90, 0.3), '#F8C3B0') + [0, 72, 144, 216, 288].map(a => circ(Math.cos((a - 90) * Math.PI / 180) * 7, Math.sin((a - 90) * Math.PI / 180) * 7, 1.2, '#D9826C')).join('') + '</g>';
  // pebbles at the foot
  o += ell(36, 124, 10, 6, '#CFC6BA', ` stroke="${ol}" stroke-width="2.4"`) + ell(22, 128, 6, 4, '#B9AFA2', ` stroke="${ol}" stroke-width="2"`);
  return svg(320, 140, o);
}

// ---------------- particles (0 0 32 32; dragonfly_s 0 0 64 64) ----------------
const S = (b, d = '') => svg(32, 32, b, d);
const PARTICLES = {
  // clear bubble with a highlight (reads on light and on deep water)
  bubble: () => S(circ(16, 16, 12.5, 'url(#bb)') + circ(16, 16, 12.5, 'none', ' stroke="#FFFFFF" stroke-width="1.8" opacity="0.95"') + circ(16, 16, 13.6, 'none', ' stroke="#5E9EAE" stroke-width="0.9" opacity="0.45"')
    + strokeP('M9.5 12A7.5 7.5 0 0 1 15 8.2', '#FFFFFF', 2.4) + circ(21.5, 21, 1.6, '#FFFFFF', ' opacity="0.8"'), rg('bb', [[0, '#FFFFFF', 0.05], [0.75, '#DFF6FA', 0.22], [1, '#FFFFFF', 0.5]])),
  // soft glowing plankton dot
  plankton: () => S(circ(16, 16, 15, 'url(#pk)') + circ(16, 16, 3.2, '#F4FFFC'), rg('pk', [[0, '#DFFFF8', 1], [0.25, '#A8F4E6', 0.6], [0.6, '#8CE6DA', 0.15], [1, '#8CE6DA', 0]])),
  // drifting seaweed bits: a = a wavy kelp blade, b = a ruffled sea-lettuce leaf
  petal_a: () => S(`<path d="M8 28C6 22 11 18 10 12C9.5 8 12 4 16 3C18 7 16 10 17 14C18 19 14 23 13 28Z" fill="#8DBB97" stroke="#5E8A6C" stroke-width="1.4" stroke-linejoin="round"/><path d="M11 26C12 20 13 12 15 6" stroke="#B5D7BB" stroke-width="1.2" fill="none" stroke-linecap="round"/>`),
  petal_b: () => S(`<path d="M16 28C9 27 4 21 6 15C4 11 7 6 12 6C14 3 19 3 21 6C26 6 28 11 26 15C28 21 23 27 16 28Z" fill="#A9D3A0" stroke="#6E9C6A" stroke-width="1.4" stroke-linejoin="round"/><path d="M16 27V11M16 17L11 13M16 21L21 16" stroke="#7FAF79" stroke-width="1.2" fill="none" stroke-linecap="round"/><path d="M10 11Q12 8 15 8" stroke="#D6EDCF" stroke-width="1.6" fill="none" stroke-linecap="round"/>`),
  // tiny fish silhouettes facing RIGHT (a school): soft slate-teal, light eye
  leaf_a: () => S(`<path d="M27 16C24 11 18 9.5 13 11.5L6 7.5Q7 12 7.5 16Q7 20 6 24.5L13 20.5C18 22.5 24 21 27 16Z" fill="#5E8C9A" stroke="#3F6876" stroke-width="1.2" stroke-linejoin="round"/><path d="M14 13.5Q19 12 23 14" stroke="#8DB6C0" stroke-width="1.3" fill="none" stroke-linecap="round"/>` + circ(22.5, 15.3, 1.6, '#F2FAFB')),
  leaf_b: () => S(`<path d="M27 16C26 10.5 20 8.5 15 10.5C12.5 11.5 11 13 10 14L5.5 10Q6.5 13 6.5 16Q6.5 19 5.5 22L10 18C11 19 12.5 20.5 15 21.5C20 23.5 26 21.5 27 16Z" fill="#7FAAB4" stroke="#557F8A" stroke-width="1.2" stroke-linejoin="round"/><path d="M15 14Q18 13 20 15" stroke="#A9CDD4" stroke-width="1.3" fill="none" stroke-linecap="round"/>` + circ(22.5, 14.8, 1.6, '#F2FAFB')),
  // marine snow: a fuzzy off-white flake with a soft glow
  snow: () => S(circ(16, 16, 14, 'url(#sn)') + P('M13 13C14 11 18 11 19 13C21 14 20 18 18 19C16 21 12 20 12 17C11 15 12 14 13 13Z', '#FBF8F0') + circ(19.5, 12, 1.3, '#FBF8F0') + circ(11, 19.5, 1.1, '#FBF8F0'), rg('sn', [[0, '#FFFFFF', 0.7], [0.5, '#F2F7F4', 0.25], [1, '#F2F7F4', 0]])),
  // light mote: a soft warm-white glow point
  pollen: () => S(circ(16, 16, 15, 'url(#p)') + circ(16, 16, 3.4, '#FFFEF6'), rg('p', [[0, '#FFFBEA', 0.95], [0.3, '#FFF3C8', 0.45], [1, '#FFF3C8', 0]])),
  // bioluminescent dot: cyan-green glow (render adds an additive glow behind 'firefly')
  firefly: () => S(circ(16, 16, 16, 'url(#ff)') + circ(16, 16, 5, '#C8FFF0') + circ(16, 16, 2.6, '#FFFFFF'), rg('ff', [[0, '#B9FFF0', 0.95], [0.3, '#8FF2DD', 0.5], [0.7, '#7AE4D6', 0.12], [1, '#7AE4D6', 0]])),
  // 4-point twinkle with a thin pearl-gold edge (reads on water and on the pearly panel)
  sparkle: () => S(circ(16, 16, 9, '#FFF4D2', ' opacity="0.55"') + `<path d="M16 2Q18 14 30 16Q18 18 16 30Q14 18 2 16Q14 14 16 2Z" fill="#FFFFFF" stroke="#E2BE72" stroke-width="1.1" stroke-linejoin="round"/>` + circ(16, 16, 3, '#FFF1C6')),
  star: () => S(`<path d="M16 3L19.8 11.2L28.4 12.2L22 18.2L23.7 27L16 22.6L8.3 27L10 18.2L3.6 12.2L12.2 11.2Z" fill="#FFE08A" stroke="#D3A245" stroke-width="1.8" stroke-linejoin="round"/><path d="M12.5 13.5L15 9" stroke="#FFF3C6" stroke-width="2" stroke-linecap="round"/>`),
  // sand puff: a soft, loose near-white cloud of grains (the renderer tints it #EADBB8)
  puff: () => S(`<path d="M5 22a6 6 0 0 1 3-10a7 7 0 0 1 13-2.5a6 6 0 0 1 5 10a5 5 0 0 1-5 6.5H10a5 5 0 0 1-5-4Z" fill="#EFE7DA" opacity="0.9" transform="translate(0 1.5)"/><path d="M5 22a6 6 0 0 1 3-10a7 7 0 0 1 13-2.5a6 6 0 0 1 5 10a5 5 0 0 1-5 6.5H10a5 5 0 0 1-5-4Z" fill="#FFFCF6" opacity="0.92"/>`
    + ell(13, 13, 3.4, 1.8, '#FFFFFF') + [[3, 13, 1.2], [28, 10, 1], [27, 27, 1.1], [6, 28, 0.9], [17, 4, 0.9], [30, 18, 0.8]].map(([x, y, r]) => circ(x, y, r, '#F4EEE4')).join('')),
  // tiny scallop shell (a) / tiny bubble ring (b) — white/grey so the renderer can tint them
  confetti_a: () => S(`<path d="M16 26C7 24 4 14 9 8Q16 3 23 8C28 14 25 24 16 26Z" fill="#FFFFFF"/><path d="M16 25L16 6M16 25L10.5 8M16 25L21.5 8M16 25L6.5 13M16 25L25.5 13" stroke="#DCDCDC" stroke-width="1.6" stroke-linecap="round"/><rect x="12" y="23.5" width="8" height="5" rx="2" fill="#E4E4E4"/>`),
  confetti_b: () => S(circ(16, 16, 11, '#FFFFFF', ' opacity="0.35"') + circ(16, 16, 11, 'none', ' stroke="#FFFFFF" stroke-width="3.4"') + strokeP('M10 13A7 7 0 0 1 14 9.3', '#E6E6E6', 2.2) + circ(20.5, 20, 1.8, '#FFFFFF')),
  // tiny jellyfish, UPRIGHT (bell up, tentacles down; bell centre ≈ (32, 24)) — lilac-pink, translucent, a sleepy smile
  dragonfly_s: () => {
    let o = '';
    for (const [x, ph] of [[22, 0], [29, 1.4], [35, 0.6], [42, 2]]) { const pts = []; for (let i = 0; i <= 10; i++) pts.push([x + Math.sin(i * 0.9 + ph) * 2.6, 32 + i * 2.6]); o += strokeP(line(pts), '#C9A6E0', 2.6, ' opacity="0.85"'); }
    o += P('M14 32C12 18 22 9 32 9C42 9 52 18 50 32Q46 35 42 32Q38 35 34 32Q30 35 26 32Q22 35 18 32Q16 34 14 32Z', 'url(#jb)', ` stroke="#8E6AAE" stroke-width="2" stroke-linejoin="round"`);
    o += ell(25, 17, 6, 3.4, '#FFFFFF', ' opacity="0.75" transform="rotate(-30 25 17)"');
    o += circ(27, 24, 1.8, INK) + circ(37, 24, 1.8, INK) + strokeP('M29.5 27.5Q32 29.5 34.5 27.5', INK, 1.4) + ell(23.5, 27, 2.2, 1.3, '#F4A9C8', ' opacity="0.8"') + ell(40.5, 27, 2.2, 1.3, '#F4A9C8', ' opacity="0.8"');
    return svg(64, 64, o, lg('jb', 0, 0, 0, 1, [[0, '#F6E6FF', 0.95], [1, '#E2C2F2', 0.85]]));
  },
};

// ---------------- sea items: 128 × 128 stickers ----------------
// Style (matches the existing animal_ / home_ stickers): every part = shade fill + the lighter fill shifted up-left and clipped
// (leaves a darker crescent lower-right) + an outline in a darker sea-ink tone of the fill; a white sticker border (stroke 14
// around the merged silhouette) and a faint drop shadow. Recognisable at 70 px; homes are EMPTY.
const SP = d => `<path d="${d}"`;
const SE = (cx, cy, rx, ry, rot = 0) => `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}"${rot ? ` transform="rotate(${rot} ${f(cx)} ${f(cy)})"` : ''}`;
const SC_ = (cx, cy, r) => `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}"`;
class St {
  constructor(n) { this.n = n; this.defs = []; this.sil = []; this.body = []; this.k = 0; }
  part(sh, fill, o = {}) {
    const sw = o.sw == null ? 2.6 : o.sw, ol = o.ol || mix(fill, INK, 0.55), base = o.base || mix(fill, INK, 0.16), off = o.off || [-3, -4];
    if (o.sil !== false) this.sil.push(sh + '/>');
    if (o.shade === false && !o.inner) this.body.push(sh + ` fill="${fill}"/>`);
    else {
      const id = `${this.n}_c${++this.k}`; this.defs.push(`<clipPath id="${id}">${sh}/></clipPath>`);
      if (o.shade === false) this.body.push(sh + ` fill="${fill}"/><g clip-path="url(#${id})">${o.inner}</g>`);
      else this.body.push(sh + ` fill="${base}"/><g clip-path="url(#${id})"><g transform="translate(${off[0]} ${off[1]})">${sh} fill="${fill}"/></g>${o.inner || ''}</g>`);
    }
    if (sw > 0) this.body.push(sh + ` fill="none" stroke="${ol}" stroke-width="${sw}" stroke-linejoin="round"/>`);
    return this;
  }
  add(s) { this.body.push(s); return this; }
  eye(cx, cy, r, white = 0) {
    if (white) this.add(circ(cx, cy, white, '#FFFFFF', ` stroke="${INK}" stroke-width="2"`));
    return this.add(circ(cx, cy, r, INK) + circ(cx - r * 0.32, cy - r * 0.36, r * 0.4, '#FFFFFF') + circ(cx + r * 0.32, cy + r * 0.34, r * 0.16, '#FFFFFF'));
  }
  cheek(cx, cy, rx = 5.5, ry = 3.4) { return this.add(ell(cx, cy, rx, ry, '#F58FA6', ' opacity="0.6"')); }
  smile(d, sw = 2.4) { return this.add(strokeP(d, INK, sw)); }
  svg(fit = [1, 0, 0]) {
    const id = this.n + '_sil';
    const defs = this.defs.join('') + `<g id="${id}">${this.sil.join('')}</g>`;
    const tr = fit[0] === 1 && !fit[1] && !fit[2] ? '' : ` transform="translate(${f(fit[1])} ${f(fit[2])}) scale(${fit[0]})"`;
    const body = `<g${tr}><use href="#${id}" xlink:href="#${id}" transform="translate(0 3.4)" fill="#24384A" stroke="#24384A" stroke-width="14" stroke-linejoin="round" stroke-linecap="round" opacity=".18"/>`
      + `<use href="#${id}" xlink:href="#${id}" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="14" stroke-linejoin="round" stroke-linecap="round"/>` + this.body.join('') + '</g>';
    return svg(128, 128, body, defs, true);
  }
}
// per-item [scale, tx, ty] so every sticker (border + shadow) is ≈ 118 px on its long side and centred; measured by
// tools/env_scenes.js on the unfitted sticker (rawItem) and saved in docs/art/env_item_fit.json
const FIT_FILE = path.join(ROOT, 'docs/art/env_item_fit.json');
const ITEM_FIT = fs.existsSync(FIT_FILE) ? JSON.parse(fs.readFileSync(FIT_FILE, 'utf8')) : {};
function rawItem(n) { return ITEMS[n]().svg().replace('width="128" height="128" viewBox="0 0 128 128"', 'width="208" height="208" viewBox="-40 -40 208 208"'); }

const ITEMS = {
  // a friendly sea fish (sunny body, coral fins), facing RIGHT — reads as "fish" in every topic
  animal_fish: () => {
    const s = new St('fish'), fin = '#FF9A6A', body = '#FFC94A';
    s.part(SP('M42 64C32 50 20 40 9 40C13 52 16 58 15 66C16 74 13 82 9 92C20 92 32 82 42 70Z'), fin, { inner: strokeP('M38 64C30 56 22 50 14 47M37 67H14M38 70C30 78 22 84 14 87', '#D9714A', 1.8, ' opacity=".6"') });
    s.part(SP('M56 44C58 26 78 18 96 30C90 35 86 40 84 46Z'), fin, { inner: strokeP('M64 40C68 33 76 29 84 29', '#D9714A', 1.8, ' opacity=".6"') });
    s.part(SP('M38 66C38 46 58 36 78 36C102 36 120 50 120 66C120 82 102 96 78 96C58 96 38 86 38 66Z'), body, {
      inner: ell(80, 86, 30, 10, '#FFE7A6') + strokeP('M58 52q6 6 0 12M58 68q6 6 0 12M70 46q6 6 0 12M70 62q6 6 0 12M70 78q5 5 0 10', '#E9A52E', 2, ' opacity=".55"'),
    });
    s.part(SP('M76 70C86 70 92 78 88 89C80 87 74 79 76 70Z'), fin);
    s.eye(98, 58, 6.5, 10).smile('M104 76Q110 81 115 74').cheek(100, 78);
    s.part(SC_(110, 24, 4.6), '#E6F7FB', { shade: false, ol: '#7FB8C6', sw: 2 });
    s.part(SC_(101, 13, 3.2), '#E6F7FB', { shade: false, ol: '#7FB8C6', sw: 2 });
    return s;
  },
  // an octopus: round head, big eyes, six curly arms with suckers
  animal_octopus: () => {
    const s = new St('octopus'), c = '#B07FE0';
    const arms = [
      [[40, 60], [30, 78], [19, 92], [20, 106], [30, 104]],
      [[50, 64], [46, 84], [39, 102], [44, 114], [53, 109]],
      [[60, 66], [59, 88], [57, 108], [63, 118]],
      [[70, 66], [72, 88], [74, 108], [68, 118]],
      [[79, 64], [84, 84], [91, 102], [86, 113], [77, 108]],
      [[88, 60], [99, 78], [109, 92], [108, 106], [98, 104]],
    ];
    arms.forEach((p, i) => s.part(SP(tube(p, p.map((_, j) => Math.max(5, 17 - j * 3.2)))), i === 2 || i === 3 ? mix(c, INK, 0.06) : c));
    for (const [x, y] of [[24, 98], [28, 88], [44, 104], [47, 94], [86, 104], [83, 94], [104, 98], [100, 88], [58, 104], [72, 104]]) s.add(circ(x, y, 2.4, '#F1DBFA', ` stroke="${mix(c, INK, 0.45)}" stroke-width="1"`));
    s.part(SP('M64 10C90 10 102 30 102 48C102 64 88 74 64 74C40 74 26 64 26 48C26 30 38 10 64 10Z'), c, {
      inner: circ(84, 26, 4.5, '#C9A2EE') + circ(92, 38, 3, '#C9A2EE') + circ(40, 30, 3.4, '#C9A2EE') + ell(48, 24, 9, 5, '#E5D2FA', ' opacity=".9" transform="rotate(-30 48 24)"'),
    });
    s.eye(51, 49, 6.5, 9.5).eye(77, 49, 6.5, 9.5).smile('M57 62Q64 68 71 62').cheek(39, 61).cheek(89, 61);
    return s;
  },
  // a hermit crab (called "crab"): coral-red body, big claws, eyes on stalks, a spiral shell on its back
  animal_crab: () => {
    const s = new St('crab'), red = '#F06A4E', shell = '#F3DDB4';
    s.part(SP('M58 72C52 46 66 20 92 18C114 18 124 38 120 58C116 78 100 90 80 88C68 86 60 80 58 72Z'), shell, {
      inner: strokeP((() => { const pts = []; for (let i = 0; i <= 60; i++) { const a = i / 60 * Math.PI * 3.6, r = 3 + i * 0.42; pts.push([92 + Math.cos(a + 2.4) * r, 52 + Math.sin(a + 2.4) * r]); } return line(pts); })(), '#C99A66', 3.2)
        + ell(80, 30, 8, 4, '#FFF4DC', ' opacity=".9" transform="rotate(-30 80 30)"'),
    });
    s.add(ell(62, 78, 14, 11, '#8A5A4E'));
    // legs
    for (const p of [[[40, 92], [32, 106]], [[52, 95], [50, 110]], [[64, 92], [70, 106]]]) s.part(SP(tube(p, [7, 5])), red, { shade: false });
    // eye stalks + eyes
    s.part(SP(tube([[42, 72], [38, 52]], [6, 5])), red, { shade: false });
    s.part(SP(tube([[54, 70], [56, 50]], [6, 5])), red, { shade: false });
    s.part(SP('M28 82C28 70 38 64 50 64C62 64 70 72 70 84C70 94 60 100 49 100C38 100 28 94 28 82Z'), red);
    s.eye(37, 47, 5, 7.5).eye(57, 45, 5, 7.5);
    s.smile('M43 86Q49 91 55 86').cheek(35, 86, 4.6, 3).cheek(62, 86, 4.6, 3);
    // big claws
    s.part(SP(tube([[32, 84], [20, 80]], [9, 8])), red, { shade: false });
    s.part(SP('M8 70C0 76 2 94 14 98C22 100 30 94 30 86L21 84L30 79C30 72 18 64 8 70Z'), red);
    s.part(SP(tube([[60, 96], [72, 104]], [9, 8])), red, { shade: false });
    s.part(SP('M68 96C66 108 76 118 88 116C96 114 100 106 98 100L89 102L95 94C92 88 76 86 68 96Z'), red);
    return s;
  },
  // a seahorse: golden, curly tail, snout, little crown and back fin
  animal_seahorse: () => {
    const s = new St('seahorse'), c = '#FFB347';
    s.part(SP('M54 50C38 44 30 58 34 72C42 70 48 68 56 68Z'), '#FFD58F', { inner: strokeP('M52 54L38 58M52 60L36 66M52 66L40 70', '#E09A3E', 1.6, ' opacity=".6"') });
    s.part(SP(tube([[72, 30], [63, 44], [58, 60], [62, 76], [69, 90], [66, 102], [55, 110], [46, 103], [51, 94]], [30, 22, 27, 25, 17, 11, 8, 6, 5])), c, {
      inner: strokeP('M72 50q6 2 7 0M72 60q6 2 7 0M74 70q6 2 6 0M76 80q5 2 5 0', '#E39030', 2.2) + ell(74, 64, 7, 18, '#FFDDA0', ' opacity=".85"'),
    });
    s.part(SP(tube([[78, 30], [101, 37]], [11, 10])), c, { shade: false });
    s.part(SP(tube([[66, 16], [63, 6]], [7, 5])), '#FFD58F', { shade: false });
    s.part(SP(tube([[74, 16], [76, 7]], [7, 5])), '#FFD58F', { shade: false });
    s.part(SC_(71, 27, 15), c, { sil: true });
    s.eye(75, 25, 5.5, 8).smile('M90 41Q95 44 99 40', 2.2).cheek(81, 37, 4.5, 3);
    s.part(SC_(112, 26, 3.6), '#E6F7FB', { shade: false, ol: '#7FB8C6', sw: 2 });
    return s;
  },
  // a starfish with a happy face
  animal_starfish: () => {
    const s = new St('starfish'), c = '#FF8F5E';
    s.part(SP(starD(64, 68, 58, 25, 5, -86, 0.26)), c, {
      inner: [[0, 34], [72, 34], [144, 34], [216, 34], [288, 34], [36, 18], [108, 18], [180, 18], [252, 18], [324, 18]].map(([a, r], i) => i < 5 ? circ(64 + Math.cos((a - 86) * Math.PI / 180) * r, 68 + Math.sin((a - 86) * Math.PI / 180) * r, 3.4, '#FFC9A6') : '').join('')
        + [0, 72, 144, 216, 288].map(a => circ(64 + Math.cos((a - 86) * Math.PI / 180) * 46, 68 + Math.sin((a - 86) * Math.PI / 180) * 46, 2.6, '#FFC9A6')).join(''),
    });
    s.eye(54, 62, 5.5, 8).eye(74, 62, 5.5, 8).smile('M56 76Q64 83 72 76').cheek(46, 74, 5, 3.2).cheek(82, 74, 5, 3.2);
    return s;
  },
  // a sea turtle swimming RIGHT: green patterned shell, flippers, smiling head
  animal_turtle: () => {
    const s = new St('turtle'), skin = '#8FCB8C', shell = '#4FAE72';
    s.part(SP('M68 46C78 30 94 20 110 20C104 32 94 42 80 52Z'), mix(skin, INK, 0.08));
    s.part(SP('M38 80C26 84 15 94 12 104C24 106 38 98 46 88Z'), skin);
    s.part(SP(tube([[96, 66], [104, 60]], [16, 14])), skin, { shade: false, sw: 0 });
    s.part(SP('M98 46C110 44 120 52 120 62C120 72 110 78 100 76C92 74 86 68 86 60C86 52 90 47 98 46Z'), skin, { inner: circ(108, 70, 2, '#6FAE6E') + circ(114, 64, 1.6, '#6FAE6E') });
    s.part(SP('M14 76C16 50 38 32 62 32C88 32 106 50 106 74C90 84 36 86 14 76Z'), shell, {
      inner: [[40, 56], [62, 48], [84, 56], [50, 72], [74, 72], [28, 70], [96, 70]].map(([x, y]) => P(`M${x - 10} ${y}L${x - 5} ${y - 9}L${x + 5} ${y - 9}L${x + 10} ${y}L${x + 5} ${y + 9}L${x - 5} ${y + 9}Z`, '#7CC98D', ` stroke="#3E8E5C" stroke-width="1.6" stroke-linejoin="round"`)).join('')
        + ell(44, 42, 12, 5, '#B5E3BF', ' opacity=".8" transform="rotate(-20 44 42)"'),
    });
    s.part(SP('M10 76C34 88 88 88 110 74C110 80 104 86 98 88C76 96 40 96 22 90C14 86 10 82 10 76Z'), '#EBDCA2');
    s.part(SP('M80 86C92 92 104 104 112 114C98 116 82 110 70 94Z'), skin);
    s.eye(104, 56, 5, 7).smile('M108 66Q113 69 117 64', 2.2).cheek(99, 66, 4.2, 2.8);
    return s;
  },
  // a rock cave: a big rock mound with a dark arched opening (empty), moss and a sea-weed sprig
  home_cave: () => {
    const s = new St('cave'), rock = '#B3A595', sand = '#F0D9A4';
    s.part(SP('M6 104C14 98 40 96 64 96C90 96 114 98 122 104L122 116C96 120 32 120 6 116Z'), sand, { shade: false });
    s.part(SP('M12 108C10 72 28 28 62 22C96 18 120 58 118 108Z'), rock, {
      inner: P('M84 30C104 40 116 70 118 108L98 108C104 80 98 52 84 30Z', '#9A8C7E', ' opacity=".7"') + ell(40, 46, 12, 7, '#D3C8BA', ' opacity=".8" transform="rotate(-35 40 46)"')
        + circ(30, 84, 3, '#9A8C7E') + circ(100, 92, 3.4, '#9A8C7E') + circ(88, 44, 2.4, '#9A8C7E'),
    });
    s.part(SP('M42 110C40 84 50 64 66 64C82 64 92 84 90 110Z'), '#34404F', { shade: false, ol: '#24384A', sw: 3, inner: P('M50 110C50 88 56 74 66 72C60 80 58 94 60 110Z', '#4A5768') });
    s.part(SP('M34 34C44 22 66 16 82 22C78 30 70 28 64 32C56 28 50 36 42 36C38 38 34 38 34 34Z'), '#7FB26A', { sil: false });
    s.part(SP(tube([[108, 108], [112, 92], [106, 78], [110, 66]], [7, 6, 5, 3])), '#5FAE6C', { shade: false });
    s.part(SE(22, 112, 8, 5), '#C9BDB0', { shade: false, sw: 2 });
    return s;
  },
  // an empty spiral shell lying on its side, the opening facing us
  home_shell: () => {
    const s = new St('shell'), c = '#F6E0BC';
    s.part(SP('M22 86C14 62 30 30 64 24C82 20 100 14 116 8C114 24 112 40 108 52C116 78 98 108 66 110C44 112 28 102 22 86Z'), c, {
      inner: strokeP((() => { const pts = []; for (let i = 0; i <= 70; i++) { const a = i / 70 * Math.PI * 3.4, r = 4 + i * 0.5; pts.push([72 + Math.cos(-a - 0.6) * r, 58 + Math.sin(-a - 0.6) * r]); } return line(pts); })(), '#C99868', 3.6)
        + strokeP('M84 30L94 20M96 34L106 22M102 44L112 34', '#E3A97C', 3, ' opacity=".8"')
        + ell(48, 40, 12, 6, '#FFF4DE', ' opacity=".9" transform="rotate(-30 48 40)"'),
    });
    s.part(SP('M18 88C14 72 26 62 42 64C58 66 66 80 60 94C54 106 26 106 18 88Z'), '#F5B7A6');
    s.part(SP('M26 88C24 78 32 72 42 74C52 76 54 86 50 92C44 100 30 98 26 88Z'), '#9C5E62', { shade: false, ol: '#6E3E46', sw: 1.6, inner: ell(34, 84, 6, 4, '#7A4650') });
    return s;
  },
  // branching coral on a little rock (empty — no fish)
  home_coral: () => {
    const s = new St('coral'), c = '#FF8A80';
    const br = [
      [[64, 108], [62, 88], [63, 70], [60, 46], [58, 20]],
      [[62, 92], [46, 78], [34, 60], [30, 40]],
      [[40, 70], [24, 62], [16, 46]],
      [[64, 82], [80, 66], [92, 46], [96, 26]],
      [[86, 56], [104, 50], [112, 34]],
      [[61, 50], [72, 38], [76, 26]],
    ];
    br.forEach((p, i) => s.part(SP(tube(p, p.map((_, j) => (i === 0 ? 17 : 14) - j * 1.6))), c, { base: mix(c, INK, 0.12) }));
    for (const [x, y] of [[58, 24], [30, 44], [16, 50], [96, 30], [112, 38], [76, 30], [48, 76], [84, 62], [62, 60], [36, 60], [100, 50]]) s.add(circ(x, y, 2.4, '#FFD2C8'));
    s.part(SP('M30 118C28 102 44 96 64 96C86 96 102 102 100 118Z'), '#B9AFA2', { inner: ell(52, 102, 10, 4, '#D6CEC2') });
    return s;
  },
  // a clump of seagrass in the sand
  home_seagrass: () => {
    const s = new St('seagrass');
    const bl = [
      [[28, 108], [24, 80], [16, 54], [18, 30]], [[40, 108], [40, 76], [36, 44], [42, 16]], [[54, 108], [56, 70], [53, 36], [58, 8]],
      [[68, 108], [70, 76], [78, 46], [88, 22]], [[80, 108], [84, 82], [96, 60], [110, 48]], [[48, 108], [52, 88], [64, 62], [68, 40]],
      [[90, 108], [98, 94], [112, 84], [118, 84]],
    ];
    bl.forEach((p, i) => s.part(SP(tube(p, [11, 10, 8, 3])), i % 2 ? '#6CC67F' : '#4FB06A', { inner: strokeP(line(spline(p).map(q => [q[0] - 1, q[1]])), '#9FDDA9', 1.6, ' opacity=".7"') }));
    s.part(SP('M12 116C18 100 108 100 116 116Z'), '#F0D9A4', { inner: circ(34, 110, 2, '#D8BC84') + circ(92, 108, 2.4, '#D8BC84') });
    s.part(SE(100, 112, 7, 4.5), '#C9BDB0', { shade: false, sw: 2 });
    return s;
  },
  // a rock pool: a ring of rounded rocks around clear blue water (empty)
  home_rockpool: () => {
    const s = new St('rockpool');
    s.part(SE(64, 72, 54, 34), '#A99D90', { shade: false });
    s.part(SE(64, 72, 44, 24), '#5FBDE6', { shade: false, ol: '#2F7FA6', inner: ell(64, 78, 40, 18, '#4AAAD8') + ell(56, 68, 22, 9, 'none', ' stroke="#B6E8F8" stroke-width="2.4"') + ell(56, 68, 10, 4, 'none', ' stroke="#B6E8F8" stroke-width="2"') + ell(84, 80, 10, 3.4, '#A8E0F4', ' opacity=".8"') });
    const rocks = [[18, 66, 13, 11], [30, 48, 14, 10], [52, 40, 15, 9], [78, 40, 15, 9], [100, 50, 14, 10], [112, 70, 12, 11], [102, 92, 15, 11], [78, 102, 17, 10], [50, 102, 17, 10], [24, 90, 15, 11]];
    rocks.forEach(([x, y, rx, ry], i) => s.part(SE(x, y, rx, ry, (i * 23) % 40 - 20), ['#BDB1A3', '#C9BEB0', '#AFA294'][i % 3], { inner: ell(x - rx * 0.3, y - ry * 0.4, rx * 0.35, ry * 0.2, '#E2DACE', ' opacity=".9"') }));
    s.part(SP(tube([[22, 80], [16, 66], [20, 56]], [6, 5, 3])), '#5FAE6C', { shade: false, sw: 2 });
    return s;
  },
  // a sandy beach with a little sea and a nest of round turtle eggs (no turtle)
  home_beach: () => {
    const s = new St('beach');
    s.part(SP('M8 50C26 40 44 52 64 44C84 36 102 46 120 40L120 76L8 76Z'), '#5EC3E4', { shade: false, ol: '#2F86A8', inner: strokeP('M14 58q10 -5 20 0t20 0t20 0t20 0t20 0', '#A6E2F4', 2.4) });
    s.part(SP('M6 112C6 80 30 64 64 64C98 64 122 80 122 112Z'), '#F4D79C', { inner: P('M14 70Q24 64 34 70Q44 64 54 70Q64 64 74 70Q84 64 94 70Q104 64 114 70L120 62L8 62Z', '#FFFFFF') + circ(24, 100, 2, '#DDB878') + circ(104, 96, 2.2, '#DDB878') + circ(96, 106, 1.6, '#DDB878') });
    s.part(SE(64, 94, 32, 12), '#DDB878', { shade: false, ol: '#B38E52', sw: 2 });
    for (const [x, y, r] of [[50, 88, 9], [64, 84, 9.5], [78, 88, 9], [57, 96, 8.5], [72, 96, 8.5]]) s.part(SC_(x, y, r), '#FFFCF2', { base: '#E6DDCB', ol: '#A8977A', sw: 2, off: [-2, -2.5] });
    s.part(SP('M98 108C92 104 94 96 100 96L108 92L106 100C108 106 104 110 98 108Z'), '#F2B8A6', { shade: false, sw: 2 });
    return s;
  },
};

// ---------------- write ----------------
function main() {
  const env = path.join(A, 'env'), par = path.join(A, 'particles'), items = path.join(A, 'items');
  fs.mkdirSync(env, { recursive: true }); fs.mkdirSync(par, { recursive: true }); fs.mkdirSync(items, { recursive: true });
  for (const old of ['spring', 'summer', 'autumn', 'winter']) for (const l of ['far', 'mid', 'ground']) { const p = path.join(env, `${l}_${old}.svg`); if (fs.existsSync(p)) fs.unlinkSync(p); }
  const out = {};
  for (const m of MOODS) { out[`far_${m}`] = far(m); out[`mid_${m}`] = mid(m); out[`ground_${m}`] = ground(m); }
  out.sun = sun(); out.moon = moon(); [0, 1, 2].forEach(i => { out['cloud' + (i + 1)] = cloud(i); }); out.log = log();
  for (const [n, s] of Object.entries(out)) fs.writeFileSync(path.join(env, n + '.svg'), s);
  for (const [n, fn] of Object.entries(PARTICLES)) fs.writeFileSync(path.join(par, n + '.svg'), fn());
  for (const [n, fn] of Object.entries(ITEMS)) fs.writeFileSync(path.join(items, n + '.svg'), fn().svg(ITEM_FIT[n]));
  console.log('env:', Object.keys(out).map(n => `${n} ${(out[n].length / 1024).toFixed(1)}k`).join(', '));
  console.log('particles:', Object.keys(PARTICLES).join(', '));
  console.log('items:', Object.keys(ITEMS).join(', '));
  console.log('GROUND_FILL (render.js FLOOR):', JSON.stringify(GROUND_FILL));
}
if (require.main === module) main();
module.exports = { rawItem, MOODS, GROUND_FILL, HAZE, WATER, MID_OPAQUE, SEA_ITEMS: Object.keys(ITEMS), PARTICLE_NAMES: Object.keys(PARTICLES) };
