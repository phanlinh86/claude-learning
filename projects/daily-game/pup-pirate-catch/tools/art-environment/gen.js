// Rivet's Treasure Catch: environment art generator (4 weather levels of the pirate islands + particles).
// Writes original, hand-authored, procedurally laid-out SVGs (seeded, deterministic).
// Usage: node gen.js [assetsDir]
// Contract: docs/DESIGN.md §2, §3, §4.2, §4.3. Static SIDE view of one little harbour in four weathers:
//   sky.svg     opaque: sky gradient (y 0..280) + the sea from the horizon (y 280) to the bottom
//   islands.svg far islets sitting on the horizon (bottoms ≈ 285): palms, a striped lighthouse, a rocky arch
//   clouds.svg  960x220 tileable soft cloud strip (drawn at y 40, drifting)
//   waves.svg   960x80 tileable wave band (drawn at y 300..380), covers the ship's hull below the waterline 318
//   ground.svg  beach: foam + wet sand from y ≈ 440, dry sand edge avg ≈ 492, props only at x < 120 / x > 840
// The play band (y 300..480) stays calm, mid-toned and lower-saturated so the cream/teal pup, silver / copper /
// sea-green / gold coins and brown coconuts always win. The sea colour is ONE function of world y, shared by
// sky.svg and waves.svg, so the wave band melts into the sea with no visible stripe.
const fs = require('fs');
const path = require('path');
const OUT = process.argv[2] || path.join(__dirname, '../../game/assets/default');
const W = 960, H = 540, HORIZON = 280;
const f = n => (Math.round(n * 10) / 10).toString();

// ---------- helpers ----------
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function svg(body, defs = '', w = W, h = H) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
}
const circ = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${extra}/>`;
const ell = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${extra}/>`;
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}"${extra}/>`;
const pth = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
const strokeP = (d, col, w, extra = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const stops = s => s.map(([o, c, a]) => `<stop offset="${f(o * 1000) / 1000}" stop-color="${c}"${a !== undefined ? ` stop-opacity="${a}"` : ''}/>`).join('');
const lin = (id, s, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops(s)}</linearGradient>`;
const linU = (id, x1, y1, x2, y2, s) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}">${stops(s)}</linearGradient>`;
const rad = (id, s, extra = '') => `<radialGradient id="${id}"${extra}>${stops(s)}</radialGradient>`;
const poly = pts => pts.map((p, i) => (i ? 'L' : 'M') + f(p[0]) + ' ' + f(p[1])).join('');
const twinkle = (x, y, R, k = 0.16) => `M${f(x)} ${f(y - R)}Q${f(x + R * k)} ${f(y - R * k)} ${f(x + R)} ${f(y)}Q${f(x + R * k)} ${f(y + R * k)} ${f(x)} ${f(y + R)}Q${f(x - R * k)} ${f(y + R * k)} ${f(x - R)} ${f(y)}Q${f(x - R * k)} ${f(y - R * k)} ${f(x)} ${f(y - R)}Z`;
const starPath = (x, y, R, r, rot = -90) => { const p = []; for (let i = 0; i < 10; i++) { const a = (rot + i * 36) * Math.PI / 180, q = i % 2 ? r : R; p.push([x + Math.cos(a) * q, y + Math.sin(a) * q]); } return poly(p) + 'Z'; };
const edgeAvg = pts => { let s = 0, L = 0; for (let i = 1; i < pts.length; i++) { const dx = pts[i][0] - pts[i - 1][0]; s += (pts[i][1] + pts[i - 1][1]) / 2 * dx; L += dx; } return s / L; };
const edgeAt = (pts, x) => { for (let i = 1; i < pts.length; i++) if (pts[i][0] >= x) { const a = pts[i - 1], b = pts[i], t = (x - a[0]) / ((b[0] - a[0]) || 1); return a[1] + (b[1] - a[1]) * t; } return pts[pts.length - 1][1]; };
const bandUp = (pts, yB) => poly(pts) + `L${f(pts[pts.length - 1][0])} ${yB}L${f(pts[0][0])} ${yB}Z`;
// a periodic edge (period 960 / n): sum of sines with integer cycle counts => tiles seamlessly
function periodicEdge(x0, x1, base, terms, step = 4) { const pts = []; for (let x = x0; x <= x1 + 0.01; x += step) { let y = base; for (const [amp, n, ph] of terms) y += amp * Math.sin(2 * Math.PI * n * x / W + ph); pts.push([x, y]); } return pts; }

// ---------- palettes ----------
// sea: [worldY, colour] stops (shared by sky.svg and waves.svg)
const PAL = {
  sunny: {
    sky: [[0, '#4f9fe0'], [0.45, '#86c3ef'], [0.82, '#c2e4f5'], [1, '#e2f2f4']],
    sea: [[280, '#4fa6c2'], [296, '#5cb0c6'], [340, '#6dbcc8'], [400, '#86c9c9'], [440, '#a3d6cc'], [540, '#b8e2d2']],
    seaHi: '#e9fbf6', seaSh: '#3f8fac', foam: '#ffffff',
    haze: '#cfe9f2',
    isl: { hill: '#79ae8f', hillSh: '#62977d', sand: '#eadfc6', trunk: '#a89a86', frond: '#5c9b7a', frondHi: '#89c09a', rock: '#93a6ae', rockSh: '#7a8f99', out: '#4d7f6e', lhW: '#f4f1e9', lhR: '#d98c86', roof: '#5f7895', lamp: '#fff3c4' },
    cl: { a: '#ffffff', b: '#d6e9f6', hi: '#ffffff', op: 0.92 },
    gr: { wet: '#cfc5a6', wet2: '#c3bea4', dry: '#f2e6cb', dry2: '#e8d8b6', sh: '#dccaa4', out: '#c4ad86', hi: '#fbf5e6', grain: '#cdb892' },
  },
  rain: {
    sky: [[0, '#6c6d93'], [0.5, '#9998b8'], [0.85, '#bdbccf'], [1, '#cfd0da']],
    sea: [[280, '#73899a'], [296, '#7b919f'], [340, '#86999f'], [400, '#94a6a6'], [440, '#a6b5b0'], [540, '#b4c1bb']],
    seaHi: '#dfe7ea', seaSh: '#62788a', foam: '#eef2f6',
    haze: '#c3c5d4',
    isl: { hill: '#7c938c', hillSh: '#6a8079', sand: '#cfcabb', trunk: '#8f8a84', frond: '#647f74', frondHi: '#839a8e', rock: '#8a92a0', rockSh: '#757c8b', out: '#56636a', lhW: '#e6e5e8', lhR: '#bf8a8e', roof: '#5b6379', lamp: '#f3e6c0' },
    cl: { a: '#e8e8f0', b: '#9d9cb6', hi: '#f6f6fa', op: 0.95 },
    gr: { wet: '#a6a596', wet2: '#9a9a8e', dry: '#d9d1bd', dry2: '#cbc1a9', sh: '#c1b69d', out: '#a89c84', hi: '#ebe6da', grain: '#b2a68c' },
  },
  wind: {
    sky: [[0, '#4ea8ae'], [0.35, '#8cc4bb'], [0.68, '#efcfae'], [1, '#f8dcc0']],
    sea: [[280, '#4c98a2'], [296, '#58a2a8'], [340, '#6aaeab'], [400, '#86bdb0'], [440, '#a3cdb8'], [540, '#b6d8c2']],
    seaHi: '#f4fbf2', seaSh: '#3e8590', foam: '#ffffff',
    haze: '#f2d6bf',
    isl: { hill: '#8fae8c', hillSh: '#79987a', sand: '#efdcc0', trunk: '#ab9886', frond: '#679c7a', frondHi: '#93bf98', rock: '#a29ea4', rockSh: '#8a8590', out: '#5f7f6c', lhW: '#f6efe6', lhR: '#df8e7e', roof: '#5b7f8f', lamp: '#fff0c0', flagA: '#e8907a', flagB: '#f6e3c8', flagC: '#7cbcc0' },
    cl: { a: '#fff6ee', b: '#e7c3b3', hi: '#ffffff', op: 0.9 },
    gr: { wet: '#cdbfa5', wet2: '#c1b59f', dry: '#f4e2c6', dry2: '#ead2b0', sh: '#dfc5a0', out: '#c8ab84', hi: '#fcf3e4', grain: '#d0b48e' },
  },
  snow: {
    sky: [[0, '#1d1b4b'], [0.42, '#3b3880'], [0.78, '#7a64a8'], [1, '#b48aae']],
    sea: [[280, '#2c3874'], [296, '#33417c'], [340, '#3e4e8a'], [400, '#53629b'], [440, '#6876aa'], [540, '#7a88b6']],
    seaHi: '#c9d2f4', seaSh: '#232e63', foam: '#e6ecff',
    haze: '#9d84b4',
    isl: { hill: '#4d5788', hillSh: '#414a78', sand: '#a9a6c4', trunk: '#6e6888', frond: '#4b6680', frondHi: '#66829a', rock: '#5f6590', rockSh: '#4f5480', out: '#2e3462', lhW: '#d9dbef', lhR: '#b0778e', roof: '#3a3f6e', lamp: '#fff0b0', snow: '#eef1ff', snowSh: '#c2c8ec' },
    cl: { a: '#b9b1df', b: '#5e5794', hi: '#e6e2ff', op: 0.62 },
    gr: { wet: '#8a8eaa', wet2: '#7f839f', dry: '#dfe1ec', dry2: '#cfd2e2', sh: '#bfc3d8', out: '#a2a6c2', hi: '#f7f8ff', grain: '#b4b2c2', snow: '#f8faff', snowSh: '#d6dcf2' },
  },
};
function seaAt(z, y) { const s = PAL[z].sea; if (y <= s[0][0]) return s[0][1]; for (let i = 1; i < s.length; i++) if (y <= s[i][0]) return mix(s[i - 1][1], s[i][1], (y - s[i - 1][0]) / (s[i][0] - s[i - 1][0])); return s[s.length - 1][1]; }

// =====================================================================================
// SKY (opaque 960x540): sky gradient + sun / stars / moon + the sea from the horizon down
// =====================================================================================
function seaBase(z, extraDefs = '') {
  const c = PAL[z];
  const seaStops = c.sea.map(([y, col]) => [(y - HORIZON) / (H - HORIZON), col]);
  let defs = lin('sk', c.sky) + linU('sea', 0, HORIZON, 0, H, seaStops) + linU('hz', 0, HORIZON - 26, 0, HORIZON + 6, [[0, c.haze, 0], [0.8, c.haze, 0.75], [1, c.haze, 0]]) + extraDefs;
  let o = rect(0, 0, W, HORIZON + 1, 'url(#sk)') + rect(0, HORIZON, W, H - HORIZON, 'url(#sea)');
  o += rect(0, HORIZON - 26, W, 32, 'url(#hz)'); // soft horizon haze
  return { defs, o };
}
// faint calm shimmer lines across the far sea (rows get longer and fainter toward the viewer)
function seaShimmer(z, seed, op = 0.35, y0 = 286, y1 = 440, n = 26) {
  const c = PAL[z]; const r = rng(seed); let hi = '', sh = '';
  for (let i = 0; i < n; i++) {
    const t = i / n, y = y0 + (y1 - y0) * Math.pow(t, 1.4) + r() * 4, L = 14 + t * 50 + r() * 30, x = r() * (W - L);
    if (i % 3 === 2) sh += `M${f(x)} ${f(y)}h${f(L)}`; else hi += `M${f(x)} ${f(y)}h${f(L)}`;
  }
  return strokeP(hi, c.seaHi, 1.6, ` opacity="${op}"`) + strokeP(sh, c.seaSh, 1.6, ` opacity="${op * 0.6}"`);
}
function gulls(list, col, op) { let d = ''; for (const [x, y, s] of list) d += `M${f(x - 7 * s)} ${f(y - 1 * s)}q${f(3.5 * s)} ${f(-4 * s)} ${f(7 * s)} ${f(1 * s)}q${f(3.5 * s)} ${f(-5 * s)} ${f(7 * s)} ${f(-1 * s)}`; return strokeP(d, col, 1.8, ` opacity="${op}"`); }

function skySunny() {
  const c = PAL.sunny;
  const { defs, o: base } = seaBase('sunny', rad('sunG', [[0, '#fffbe6', 0.95], [0.25, '#fff4c8', 0.55], [1, '#fff4c8', 0]]) + rad('glintG', [[0, '#ffffff', 0.55], [1, '#ffffff', 0]]));
  let o = base;
  o += circ(132, 92, 150, 'url(#sunG)') + circ(132, 92, 36, '#fff6cf') + circ(132, 92, 30, '#fffbe8');
  // sun glints column on the far water under the sun
  o += ell(132, 298, 70, 16, 'url(#glintG)');
  const r = rng(5); let g = ''; for (let i = 0; i < 16; i++) { const y = 286 + i * 3.2 + r() * 2, w = 6 + r() * 16 * (1 - i / 22); const x = 132 + (r() - 0.5) * (30 + i * 5); g += `M${f(x - w / 2)} ${f(y)}h${f(w)}`; }
  o += strokeP(g, '#ffffff', 1.6, ' opacity="0.85"');
  o += seaShimmer('sunny', 11, 0.4);
  o += gulls([[300, 140, 1], [326, 128, 0.8], [690, 110, 0.9], [714, 122, 0.7]], '#6f8fa8', 0.55);
  return svg(o, defs);
}
function skyRain() {
  const c = PAL.rain;
  const { defs: d0, o: base } = seaBase('rain', linU('curtain', 0, 120, 0, 284, [[0, '#8a89a8', 0], [0.35, '#8a89a8', 0.35], [1, '#8a89a8', 0.1]]) + rad('brk', [[0, '#f2f0f6', 0.6], [1, '#f2f0f6', 0]]));
  let o = base;
  o += ell(690, 200, 300, 110, 'url(#brk)'); // the sky brightening where the rain is clearing (rainbow side)
  // distant rain curtains falling from the cloud bank down to the horizon (soft slanted stripes)
  const r = rng(21); let cur = '';
  for (const [x, w] of [[40, 140], [250, 90], [700, 160]]) for (let i = 0; i < Math.floor(w / 9); i++) { const xx = x + i * 9 + r() * 4; cur += `M${f(xx)} 120L${f(xx - 22)} 282`; }
  o += strokeP(cur, 'url(#curtain)', 3.2, ' opacity="0.8"');
  // a pale brightening behind the clouds on the right (the rainbow side)
  o += seaShimmer('rain', 22, 0.32);
  // tiny rain rings on the far sea
  let rings = ''; for (let i = 0; i < 18; i++) { const x = 20 + r() * 920, y = 292 + r() * 120, s = 0.6 + (y - 290) / 120; rings += `M${f(x - 5 * s)} ${f(y)}a${f(5 * s)} ${f(1.6 * s)} 0 1 0 ${f(10 * s)} 0a${f(5 * s)} ${f(1.6 * s)} 0 1 0 ${f(-10 * s)} 0`; }
  o += strokeP(rings, c.seaHi, 1.1, ' opacity="0.45"');
  return svg(o, d0);
}
function skyWind() {
  const c = PAL.wind;
  const { defs, o: base } = seaBase('wind', rad('sunW', [[0, '#fff3dc', 0.8], [1, '#fff3dc', 0]]));
  let o = base;
  o += circ(820, 228, 120, 'url(#sunW)') + circ(820, 232, 26, '#fff1d6', ' opacity="0.9"'); // low hazy sun
  // long speed lines in the sky (very soft)
  const r = rng(31); let sl = '';
  for (let i = 0; i < 10; i++) { const x = r() * 860, y = 30 + r() * 200, L = 60 + r() * 120; sl += `M${f(x)} ${f(y)}q${f(L * 0.5)} -5 ${f(L)} 0`; }
  o += strokeP(sl, '#ffffff', 2, ' opacity="0.35"');
  // choppy far sea: little whitecap chevrons
  let wc = ''; for (let i = 0; i < 34; i++) { const y = 288 + Math.pow(r(), 1.3) * 140, s = 0.5 + (y - 286) / 110, x = r() * 950; wc += `M${f(x)} ${f(y)}q${f(4 * s)} ${f(-3.5 * s)} ${f(9 * s)} 0q${f(-3 * s)} ${f(-1 * s)} ${f(-5 * s)} ${f(1.2 * s)}`; }
  o += strokeP(wc, c.foam, 1.4, ' opacity="0.55"');
  o += seaShimmer('wind', 32, 0.3);
  return svg(o, defs);
}
function skySnow() {
  const c = PAL.snow;
  const { defs, o: base } = seaBase('snow', rad('moonG', [[0, '#f4efff', 0.55], [1, '#f4efff', 0]]) + rad('beamSea', [[0, '#ffe9a8', 0.45], [1, '#ffe9a8', 0]]) + linU('moonCol', 0, 284, 0, 440, [[0, '#e8e4ff', 0.55], [1, '#e8e4ff', 0]]));
  let o = base;
  // stars (a few, small, some twinkle-shaped)
  const r = rng(41); let st = '', tw = '';
  for (let i = 0; i < 46; i++) { const x = r() * 960, y = 6 + Math.pow(r(), 1.5) * 200; if (Math.hypot(x - 120, y - 76) < 50) continue; if (i % 9 === 0) tw += twinkle(x, y, 4 + r() * 2.5, 0.14); else st += `M${f(x)} ${f(y)}m-1.2 0a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0 -2.4 0`; }
  o += pth(st, '#fff8e8', ' opacity="0.85"') + pth(tw, '#fffbe8', ' opacity="0.95"');
  // crescent moon top-left
  o += circ(120, 76, 90, 'url(#moonG)');
  o += pth('M132 48A30 30 0 1 0 132 104A23 23 0 1 1 132 48Z', '#fbf6e6', ' stroke="#d9d2f0" stroke-width="2"');
  // moonlight path on the sea + the lighthouse glow on the water (right)
  let mp = ''; for (let i = 0; i < 14; i++) { const y = 286 + i * 4 + r() * 2, w = 8 + r() * 14 * (1 - i / 20), x = 114 + (r() - 0.5) * (20 + i * 4); mp += `M${f(x - w / 2)} ${f(y)}h${f(w)}`; }
  o += strokeP(mp, '#efeaff', 1.6, ' opacity="0.7"');
  o += ell(848, 290, 90, 14, 'url(#beamSea)');
  o += seaShimmer('snow', 42, 0.32);
  return svg(o, defs);
}

// =====================================================================================
// ISLANDS (960x540 transparent): far islets on the horizon (bottoms ≈ 285), low contrast
// =====================================================================================
function leaf(tx, ty, ang, len, droop, wid, col, out, hi, snow) {
  const a = ang * Math.PI / 180, ex = tx + Math.cos(a) * len, ey = ty + Math.sin(a) * len + droop;
  const cx = tx + Math.cos(a) * len * 0.55, cy = ty + Math.sin(a) * len * 0.55 - len * 0.22;
  const nx = -Math.sin(a), ny = Math.cos(a);
  const up = [cx - nx * wid, cy - ny * wid - wid * 0.4], dn = [cx + nx * wid * 0.7, cy + ny * wid * 0.7];
  let o = pth(`M${f(tx)} ${f(ty)}Q${f(up[0])} ${f(up[1])} ${f(ex)} ${f(ey)}Q${f(dn[0])} ${f(dn[1])} ${f(tx)} ${f(ty)}Z`, col, ` stroke="${out}" stroke-width="1.2" stroke-linejoin="round"`);
  o += strokeP(`M${f(tx)} ${f(ty)}Q${f(cx)} ${f(cy - wid * 0.1)} ${f(ex)} ${f(ey)}`, hi, 1.1, ' opacity="0.9"');
  if (snow) o += strokeP(`M${f(tx + (ex - tx) * 0.05)} ${f(ty - 1)}Q${f(up[0])} ${f(up[1] - 0.5)} ${f(tx + (ex - tx) * 0.75)} ${f(ty + (ey - ty) * 0.75 - len * 0.1)}`, snow, wid * 0.7);
  return o;
}
function palm(x, by, h, lean, s, c, o2 = {}) {
  const tx = x + lean, ty = by - h;
  let o = strokeP(`M${f(x)} ${f(by)}Q${f(x + lean * 0.15)} ${f(by - h * 0.55)} ${f(tx)} ${f(ty)}`, c.out, 5.2 * s) + strokeP(`M${f(x)} ${f(by)}Q${f(x + lean * 0.15)} ${f(by - h * 0.55)} ${f(tx)} ${f(ty)}`, c.trunk, 3.2 * s);
  const angs = o2.bent ? [-30, -12, 4, 18, 32, -52] : [-165, -130, -95, -55, -18, 12];
  const droops = o2.bent ? [2, 4, 6, 8, 10, 0] : [8, 4, 0, 2, 6, 10];
  for (let i = 0; i < angs.length; i++) o += leaf(tx, ty, angs[i] + (o2.bent ? o2.bent : 0), (o2.bent ? 22 : 20) * s * (i === 2 ? 1.1 : 1), droops[i] * s, (o2.bent ? 4.4 : 3.4) * s, i % 2 ? c.frond : mix(c.frond, c.frondHi, 0.25), c.out, c.frondHi, o2.snow ? c.snow : null);
  return o;
}
function islet(x0, x1, by, h, c, o2 = {}) {
  const w = x1 - x0, cx = (x0 + x1) / 2 + (o2.skew || 0) * w;
  let o = ell((x0 + x1) / 2, by + 1, w * 0.56, 3.6, c.sand, ` opacity="0.95"`);
  const d = `M${f(x0)} ${f(by)}Q${f(x0 + w * 0.12)} ${f(by - h * 0.95)} ${f(cx)} ${f(by - h)}Q${f(x1 - w * 0.12)} ${f(by - h * 0.9)} ${f(x1)} ${f(by)}Z`;
  o += pth(d, c.hill, ` stroke="${c.out}" stroke-width="2" stroke-linejoin="round"`);
  // cel shade on the right flank
  o += pth(`M${f(cx + w * 0.08)} ${f(by - h * 0.96)}Q${f(x1 - w * 0.1)} ${f(by - h * 0.82)} ${f(x1 - 1.5)} ${f(by - 0.8)}L${f(cx + w * 0.12)} ${f(by - 0.8)}Q${f(cx + w * 0.22)} ${f(by - h * 0.5)} ${f(cx + w * 0.08)} ${f(by - h * 0.96)}Z`, c.hillSh);
  o += strokeP(`M${f(x0 + w * 0.2)} ${f(by - h * 0.62)}Q${f(x0 + w * 0.3)} ${f(by - h * 0.92)} ${f(cx - w * 0.06)} ${f(by - h * 0.98)}`, mix(c.hill, '#ffffff', 0.3), 2, ' opacity="0.8"');
  if (o2.snow) o += pth(`M${f(x0 + w * 0.1)} ${f(by - h * 0.55)}Q${f(x0 + w * 0.15)} ${f(by - h * 0.97)} ${f(cx)} ${f(by - h - 0.5)}Q${f(x1 - w * 0.15)} ${f(by - h * 0.92)} ${f(x1 - w * 0.08)} ${f(by - h * 0.5)}Q${f(x1 - w * 0.25)} ${f(by - h * 0.62)} ${f(cx + w * 0.1)} ${f(by - h * 0.66)}Q${f(cx - w * 0.05)} ${f(by - h * 0.56)} ${f(cx - w * 0.15)} ${f(by - h * 0.68)}Q${f(x0 + w * 0.25)} ${f(by - h * 0.5)} ${f(x0 + w * 0.1)} ${f(by - h * 0.55)}Z`, c.snow, ` stroke="${c.snowSh}" stroke-width="1.2"`);
  return o;
}
function rockArch(x, by, s, c, snow) {
  const P = (dx, dy) => `${f(x + dx * s)} ${f(by + dy * s)}`;
  const outer = `M${P(0, 0)}L${P(2, -26)}Q${P(8, -46)} ${P(32, -48)}Q${P(58, -46)} ${P(64, -26)}L${P(68, 0)}Z`;
  const inner = `M${P(20, 0)}Q${P(20, -26)} ${P(34, -28)}Q${P(48, -26)} ${P(49, 0)}Z`;
  let o = pth(outer + inner, c.rock, ` fill-rule="evenodd" stroke="${c.out}" stroke-width="2" stroke-linejoin="round"`);
  o += pth(`M${P(50, 0)}Q${P(50, -22)} ${P(42, -27)}Q${P(58, -30)} ${P(60, -14)}L${P(66, 0)}Z`, c.rockSh);
  o += strokeP(`M${P(8, -30)}Q${P(14, -42)} ${P(30, -44)}`, mix(c.rock, '#ffffff', 0.35), 2, ' opacity="0.8"');
  if (snow) o += pth(`M${P(4, -32)}Q${P(10, -50)} ${P(32, -50)}Q${P(58, -50)} ${P(63, -30)}Q${P(52, -38)} ${P(40, -36)}Q${P(30, -40)} ${P(20, -36)}Q${P(10, -36)} ${P(4, -32)}Z`, c.snow, ` stroke="${c.snowSh}" stroke-width="1.2"`);
  return o;
}
function lighthouse(x, by, s, c, lit) {
  const h = 62 * s, bw = 9 * s, tw = 6 * s, top = by - h;
  const at = t => [x - bw + (bw - tw) * t, x + bw - (bw - tw) * t];
  let o = '';
  // rocky base
  o += pth(`M${f(x - 26 * s)} ${f(by + 1)}Q${f(x - 20 * s)} ${f(by - 12 * s)} ${f(x - 4 * s)} ${f(by - 10 * s)}Q${f(x + 14 * s)} ${f(by - 14 * s)} ${f(x + 24 * s)} ${f(by + 1)}Z`, c.rock, ` stroke="${c.out}" stroke-width="2" stroke-linejoin="round"`);
  const [l0, r0] = at(0), [l1, r1] = at(1);
  o += pth(`M${f(l0)} ${f(by - 8 * s)}L${f(l1)} ${f(top)}L${f(r1)} ${f(top)}L${f(r0)} ${f(by - 8 * s)}Z`, c.lhW, ` stroke="${c.out}" stroke-width="2" stroke-linejoin="round"`);
  // stripes
  for (const [t0, t1] of [[0.12, 0.3], [0.48, 0.66]]) { const y0 = by - 8 * s - (h - 8 * s) * t0, y1 = by - 8 * s - (h - 8 * s) * t1; const [a0, b0] = at(t0), [a1, b1] = at(t1); o += pth(`M${f(a0 + 1)} ${f(y0)}L${f(a1 + 1)} ${f(y1)}L${f(b1 - 1)} ${f(y1)}L${f(b0 - 1)} ${f(y0)}Z`, c.lhR); }
  o += pth(`M${f(x + 1 * s)} ${f(by - 9 * s)}L${f(x + 1 * s)} ${f(top + 1)}L${f(r1 - 1)} ${f(top + 1)}L${f(r0 - 1)} ${f(by - 9 * s)}Z`, '#000000', ' opacity="0.08"');
  // gallery + lamp room + roof
  o += rect(x - 10 * s, top - 3 * s, 20 * s, 4 * s, c.roof, ` rx="${f(1.5 * s)}" stroke="${c.out}" stroke-width="1.5"`);
  o += rect(x - 6 * s, top - 13 * s, 12 * s, 10 * s, lit ? '#fff4c0' : c.lamp, ` stroke="${c.out}" stroke-width="1.5"`);
  o += strokeP(`M${f(x)} ${f(top - 13 * s)}V${f(top - 3 * s)}`, c.out, 1, ' opacity="0.6"');
  o += pth(`M${f(x - 8 * s)} ${f(top - 13 * s)}Q${f(x)} ${f(top - 24 * s)} ${f(x + 8 * s)} ${f(top - 13 * s)}Z`, c.roof, ` stroke="${c.out}" stroke-width="1.5" stroke-linejoin="round"`);
  o += circ(x, top - 23 * s, 1.8 * s, c.roof, ` stroke="${c.out}" stroke-width="1"`);
  return { o, lamp: [x, top - 8 * s] };
}
function flag(x, by, h, cols, out, wave = 1) {
  let o = strokeP(`M${f(x)} ${f(by)}V${f(by - h)}`, out, 2.2);
  const y = by - h + 1;
  o += pth(`M${f(x)} ${f(y)}q10 ${f(-3 * wave)} 20 1q8 3 16 4q-8 2 -16 5q-10 4 -20 3Z`, cols[0], ` stroke="${out}" stroke-width="1.2" stroke-linejoin="round"`);
  o += pth(`M${f(x)} ${f(y + 4.5)}q10 -1 20 -1q6 0 12 2q-6 1 -12 2q-10 1 -20 1Z`, cols[1], ' opacity="0.95"');
  return o;
}
function reflections(list, col, op) { // soft mirrored smudges under each islet on the water
  return `<g fill="${col}" opacity="${op}">` + list.map(([x0, x1]) => ell((x0 + x1) / 2, 288, (x1 - x0) * 0.42, 3.2, col)).join('') + '</g>';
}
function fadePal(c, k, haze) { const o = {}; for (const [kk, v] of Object.entries(c)) o[kk] = typeof v === 'string' && v[0] === '#' ? mix(v, haze, k) : v; return o; }
// one shared harbour geography, dressed per weather
function islands(z) {
  const P0 = PAL[z]; const c = P0.isl; const far = fadePal(c, 0.38, P0.haze); const by = 285;
  const snow = z === 'snow', bent = z === 'wind' ? 1 : 0, lit = z === 'snow';
  let defs = '', o = '';
  if (z === 'rain') {
    // faint rainbow behind everything, clipped at the horizon
    defs += `<clipPath id="hc"><rect x="0" y="0" width="960" height="281"/></clipPath>` + linU('rbF', 0, 40, 0, 281, [[0, '#ffffff', 1], [0.6, '#ffffff', 0.85], [1, '#ffffff', 0.15]]);
    defs += `<mask id="rbM" maskUnits="userSpaceOnUse" x="0" y="0" width="960" height="300"><rect x="0" y="0" width="960" height="300" fill="url(#rbF)"/></mask>`;
    const cols = ['#e89a9a', '#ecc08e', '#e8dc98', '#9fcf9e', '#92bce0', '#ad9ad6'];
    let rb = ''; cols.forEach((col, i) => { const R = 300 - i * 7; rb += `<circle cx="650" cy="330" r="${R}" fill="none" stroke="${col}" stroke-width="7.5"/>`; });
    o += `<g clip-path="url(#hc)" mask="url(#rbM)" opacity="0.22">${rb}</g>`;
  }
  // very far, hazy ridge (back row)
  const ridge = mix(c.hill, P0.haze, 0.62);
  o += pth(`M300 ${by - 1}Q330 ${by - 22} 372 ${by - 20}Q410 ${by - 30} 452 ${by - 16}Q474 ${by - 10} 490 ${by - 1}Z`, ridge);
  o += pth(`M600 ${by - 1}Q630 ${by - 16} 668 ${by - 14}Q700 ${by - 20} 734 ${by - 6}L742 ${by - 1}Z`, ridge);
  if (snow) o += pth(`M330 ${by - 17}Q350 ${by - 24} 372 ${by - 20}Q410 ${by - 30} 440 ${by - 20}Q410 ${by - 22} 392 ${by - 17}Q370 ${by - 14} 330 ${by - 17}Z`, mix(c.snow, P0.haze, 0.4));
  // left big palm island
  o += islet(30, 250, by, 34, c, { snow, skew: -0.05 });
  o += palm(92, by - 26, 46, bent ? 14 : -8, 1, c, { bent: bent ? 2 : 0, snow });
  o += palm(132, by - 32, 58, bent ? 18 : 6, 1.1, c, { bent: bent ? 6 : 0, snow });
  o += palm(178, by - 25, 40, bent ? 12 : 12, 0.9, c, { bent: bent ? 0 : 0, snow });
  if (z === 'wind') o += flag(214, by - 16, 34, [c.flagA, c.flagB], c.out);
  // a tiny far islet with one palm (hazier)
  o += islet(440, 500, by, 13, far, { snow }) + palm(468, by - 11, 26, bent ? 9 : 4, 0.65, far, { bent: bent ? 4 : 0, snow });
  // rocky arch (middle, low, far)
  o += rockArch(560, by, 0.75, far, snow);
  // lighthouse islet (right)
  o += islet(780, 930, by, 22, c, { snow, skew: 0.08 });
  const L = lighthouse(860, by - 16, 1, c, lit); o += L.o;
  o += palm(806, by - 14, 34, bent ? 12 : -6, 0.85, c, { bent: bent ? 3 : 0, snow });
  if (z === 'wind') o += flag(902, by - 14, 30, [c.flagC, c.flagB], c.out);
  if (z === 'sunny' || z === 'wind') o += reflections([[30, 250], [780, 930], [440, 500]], '#ffffff', 0.22);
  else o += reflections([[30, 250], [780, 930]], mix(c.hill, '#000000', 0.2), 0.25);
  if (lit) {
    // the lighthouse is ON: warm glow + two soft beams sweeping out over the sea
    const [lx, ly] = L.lamp;
    defs += rad('lampG', [[0, '#fff7cc', 0.95], [0.25, '#ffe9a0', 0.55], [1, '#ffe9a0', 0]]);
    defs += linU('beamL', lx, ly, lx - 420, ly, [[0, '#fff3c0', 0.6], [0.6, '#fff3c0', 0.16], [1, '#fff3c0', 0]]);
    defs += linU('beamR', lx, ly, lx + 140, ly, [[0, '#fff3c0', 0.55], [1, '#fff3c0', 0]]);
    o = o + pth(`M${f(lx)} ${f(ly - 3)}L${f(lx - 420)} ${f(ly - 58)}L${f(lx - 420)} ${f(ly + 24)}L${f(lx)} ${f(ly + 3)}Z`, 'url(#beamL)');
    o += pth(`M${f(lx)} ${f(ly - 3)}L${f(lx + 140)} ${f(ly - 26)}L${f(lx + 140)} ${f(ly + 10)}L${f(lx)} ${f(ly + 3)}Z`, 'url(#beamR)');
    o += circ(lx, ly, 46, 'url(#lampG)') + circ(lx, ly, 4.2, '#ffffff');
    // warm lit windows on the tower
    o += rect(lx - 1.6, ly + 24, 3.2, 4.5, '#ffe7a0', ' rx="1"') + rect(lx - 1.6, ly + 44, 3.2, 4.5, '#ffe7a0', ' rx="1"');
  } else {
    o += rect(858.4, by - 16 - 62 + 24, 3.2, 4.5, mix(c.out, '#ffffff', 0.4), ' rx="1"');
  }
  return svg(o, defs);
}

// =====================================================================================
// CLOUDS (960x220, transparent, tileable, no outlines; drawn at y 40)
// =====================================================================================
function cumulus(x, y, w, h, seed) {
  const r = rng(seed); const n = 3 + Math.floor(r() * 3); const lumps = [];
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; const R = h * (0.42 + 0.5 * Math.sin(Math.PI * t)) * (0.85 + r() * 0.3); lumps.push([x - w * 0.42 + w * 0.84 * t, y - R * 0.5, R]); }
  return lumps;
}
const lumpD = (L, x, y, w, h, dy = 0, k = 1) => L.map(([lx, ly, R]) => `M${f(lx - R * k)} ${f(ly + dy)}a${f(R * k)} ${f(R * k * 0.9)} 0 1 0 ${f(2 * R * k)} 0a${f(R * k)} ${f(R * k * 0.9)} 0 1 0 ${f(-2 * R * k)} 0`).join('') +
  `M${f(x - w / 2)} ${f(y + dy)}a${f(w / 2)} ${f(h * 0.28 * k)} 0 1 0 ${f(w)} 0a${f(w / 2)} ${f(h * 0.28 * k)} 0 1 0 ${f(-w)} 0`;
const lensD = (x, y, w, h) => `M${f(x - w / 2)} ${f(y)}Q${f(x - w * 0.1)} ${f(y - h)} ${f(x + w / 2)} ${f(y - h * 0.15)}Q${f(x)} ${f(y + h * 0.45)} ${f(x - w / 2)} ${f(y)}Z`;
function clouds(z, seed) {
  const c = PAL[z].cl; const r = rng(seed);
  let sh = '', body = '', hl = '';
  const put = (x, w, fn) => { for (const dx of [-W, 0, W]) { const X = x + dx; if (X + w < -40 || X - w > W + 40) continue; fn(X); } };
  const nC = z === 'rain' ? 6 : z === 'wind' ? 4 : 5;
  for (let i = 0; i < nC; i++) {
    const x = i * (960 / nC) + r() * 50, y = (z === 'rain' ? 70 : 78) + r() * 50, w = (z === 'rain' ? 190 : z === 'wind' ? 170 : 120) + r() * 100, h = (z === 'rain' ? 46 : z === 'wind' ? 24 : 34) + r() * 16, sd = Math.floor(r() * 9999);
    put(x, w, X => { const L = cumulus(X, y, w, h, sd); sh += lumpD(L, X, y, w, h, 5); body += lumpD(L, X, y - 2, w * 0.97, h, 0, 0.93);
      const big = L.slice().sort((a, b) => b[2] - a[2]).slice(0, 2); hl += big.map(([lx, ly, R]) => `M${f(lx - R * 0.75)} ${f(ly - R * 0.25)}a${f(R * 0.5)} ${f(R * 0.32)} 0 1 1 ${f(R * 1.0)} 0a${f(R * 0.5)} ${f(R * 0.2)} 0 1 1 ${f(-R * 1.0)} 0`).join(''); });
  }
  if (z === 'wind') for (let i = 0; i < 6; i++) { const x = i * 160 + r() * 60, y = 140 + r() * 40, w = 160 + r() * 140, h = 10 + r() * 6; put(x, w, X => { sh += lensD(X, y + 3, w, h); body += lensD(X, y, w * 0.96, h * 0.9); }); }
  const defs = linU('cs', 0, 30, 0, 180, [[0, c.b], [1, mix(c.b, c.a, 0.35)]]);
  const o = `<g opacity="${c.op}"><path d="${sh}" fill="url(#cs)"/><path d="${body}" fill="${c.a}"/><path d="${hl}" fill="${c.hi}" opacity="0.38"/></g>`;
  return svg(o, defs, W, 220);
}

// =====================================================================================
// WAVES (960x80, transparent, tileable; drawn at world y 300..380)
// =====================================================================================
function waves(z) {
  const c = PAL[z]; const choppy = z === 'wind', stormy = z === 'rain';
  // fill gradient = the sea colour at world y (300 + local y), alpha fading out in the bottom third
  const gs = []; for (let ly = 0; ly <= 80; ly += 8) { const a = ly < 44 ? 1 : Math.max(0, 1 - (ly - 44) / 34); gs.push([ly / 80, seaAt(z, 300 + ly), +a.toFixed(3)]); }
  let defs = linU('wf', 0, 0, 0, 80, gs);
  const rows = choppy ? [[10, 5, 12, 0.3, 2.2], [24, 6, 10, 2.1, 2.4], [40, 6.5, 8, 4.0, 2.6], [56, 6, 7, 1.0, 2.6]]
    : stormy ? [[11, 4.2, 9, 0.6, 1.6], [26, 5, 7, 2.6, 1.7], [42, 5.4, 6, 4.4, 1.8], [58, 5, 5, 1.4, 1.8]]
      : [[11, 3.6, 8, 0.4, 1.4], [26, 4.4, 6, 2.6, 1.5], [42, 4.8, 5, 4.6, 1.6], [58, 4.5, 4, 1.2, 1.6]];
  let o = '';
  rows.forEach(([base, amp, n, ph, sharp], k) => {
    const lam = W / n;
    const top = x => base - amp * Math.pow(0.5 + 0.5 * Math.cos(2 * Math.PI * x / lam + ph), sharp) + 1.2 * Math.sin(2 * Math.PI * x * 2 / W + k);
    const pts = []; for (let x = -4; x <= 964; x += 3) pts.push([x, top(x)]);
    const fade = 1 - k * 0.18;
    o += pth(bandUp(pts, 80), 'url(#wf)');
    // cel shade just under each crest line (darker sea), then the foam lip on each crest peak
    o += strokeP(poly(pts.map(([x, y]) => [x, y + 3.2])), c.seaSh, 2.4, ` opacity="${f(0.22 * fade * 100) / 100}"`);
    let foam = ''; const xs = [];
    const env = x => 0.5 + 0.5 * Math.sin(2 * Math.PI * (k % 2 ? 3 : 2) * x / W + k * 1.7);
    for (let i = -1; i <= n; i++) { const xc = (-ph / (2 * Math.PI)) * lam + i * lam; xs.push(xc); }
    for (const xc of xs) for (const dx of [-W, 0, W]) {
      const X = xc + dx; const e = env(X); if (e < (choppy ? 0.25 : 0.4)) continue; const hw = lam * (choppy ? 0.2 : 0.16) * (0.55 + 0.45 * e); if (X + hw < -10 || X - hw > W + 10) continue;
      foam += `M${f(X - hw)} ${f(top(X - hw) + 0.5)}Q${f(X)} ${f(top(X) - 2.4)} ${f(X + hw)} ${f(top(X + hw) + 0.5)}`;
      if (choppy) foam += `M${f(X + hw * 0.2)} ${f(top(X) + 1)}q${f(hw * 0.5)} -1.5 ${f(hw * 0.9)} 2.6`;
    }
    o += strokeP(foam, c.foam, choppy ? 2.6 : 2.2, ` opacity="${f((choppy ? 0.85 : 0.7) * fade * 100) / 100}"`);
    // soft highlight band between crests
    o += strokeP(poly(pts.map(([x, y]) => [x, y + 7])), c.seaHi, 1.3, ` opacity="${f(0.22 * fade * 100) / 100}" stroke-dasharray="${f(lam * 0.3)} ${f(lam * 0.7)}" stroke-dashoffset="${f(-lam * 0.2)}"`);
  });
  void defs;
  return svg(o, defs, W, 80);
}

// =====================================================================================
// GROUND (960x540, transparent above the beach). Foam + wet sand from ≈ 440, dry sand edge avg ≈ 492.
// =====================================================================================
function groundBase(z, seed) {
  const c = PAL[z].gr; const P0 = PAL[z]; const r = rng(seed);
  // waterline: gently wavy (periodic so the mirrored sides look fine), ~440
  const wl = periodicEdge(-8, 968, 441, [[2.2, 5, 0.4], [1.2, 11, 1.3]]);
  // dry sand edge: avg ~492, rising into little dunes at the outer edges (x < 110 / > 850)
  const dune = x => -18 * Math.exp(-Math.pow(x / 70, 2)) - 18 * Math.exp(-Math.pow((x - 960) / 70, 2));
  const de = periodicEdge(-8, 968, 494.6, [[2.4, 4, 1.1], [1.4, 9, 0.2]]).map(([x, y]) => [x, y + dune(x)]);
  let defs = lin('wetG', [[0, c.wet2], [0.45, c.wet], [1, mix(c.wet, c.dry2, 0.4)]]) + lin('dryG', [[0, c.dry], [0.4, c.dry], [1, c.dry2]]);
  defs += linU('sheet', 0, 436, 0, 468, [[0, seaAt(z, 440), 0.75], [0.5, seaAt(z, 440), 0.3], [1, seaAt(z, 440), 0]]);
  let o = pth(bandUp(wl, 541), 'url(#wetG)');
  // thin water sheet sliding over the wet sand + foam lace on top
  const sheetEdge = periodicEdge(-8, 968, 456, [[3.2, 6, 2.1], [1.4, 13, 0.7]]);
  o += pth(poly(wl) + `L968 ${f(sheetEdge[sheetEdge.length - 1][1])}` + poly(sheetEdge.slice().reverse()).replace('M', 'L') + 'Z', 'url(#sheet)');
  o += strokeP(poly(sheetEdge), P0.gr.hi, 1.6, ' opacity="0.45"');
  o += strokeP(poly(wl), P0.foam, 4.2, ' opacity="0.95"') + strokeP(poly(wl.map(([x, y]) => [x, y + 3])), mix(P0.foam, P0.seaSh, 0.35), 1.4, ' opacity="0.5"');
  let bub = ''; for (let i = 0; i < 46; i++) { const x = r() * 960, y = edgeAt(wl, x) + 2 + r() * 5; bub += `M${f(x)} ${f(y)}m-1.3 0a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0`; }
  o += pth(bub, P0.foam, ' opacity="0.8"');
  // wet sand sheen (sky reflection), faint horizontal streaks
  let sheen = ''; for (let i = 0; i < 14; i++) { const x = r() * 900, y = 462 + r() * 22, L = 30 + r() * 60; sheen += `M${f(x)} ${f(y)}h${f(L)}`; }
  o += strokeP(sheen, c.hi, 2, ' opacity="0.28"');
  // dry sand
  o += pth(bandUp(de, 541), 'url(#dryG)');
  const e2 = periodicEdge(-8, 968, 522, [[3, 3, 0.5], [2, 7, 2.2]]);
  o += pth(bandUp(e2, 541), c.sh, ' opacity="0.5"');
  o += strokeP(poly(de), c.out, 2.6, ' opacity="0.75"');
  o += strokeP(poly(de.map(([x, y]) => [x, y + 3.5])), c.hi, 2.2, ' opacity="0.85" stroke-dasharray="40 26"');
  // sand grain speckles, mostly low (below the floor line)
  let gr = ''; for (let i = 0; i < 90; i++) { const x = r() * 960, y = Math.max(edgeAt(de, x) + 8, 500) + r() * 38; gr += `M${f(x)} ${f(y)}m-0.9 0a0.9 0.9 0 1 0 1.8 0a0.9 0.9 0 1 0 -1.8 0`; }
  o += pth(gr, c.grain, ' opacity="0.6"');
  return { de, wl, defs, o, c, r };
}
function starfish(x, y, s, col, out, rot = 0) {
  const pts = []; for (let i = 0; i < 10; i++) { const a = (rot - 90 + i * 36) * Math.PI / 180, q = (i % 2 ? 4.2 : 10) * s; pts.push([x + Math.cos(a) * q, y + Math.sin(a) * q * 0.62]); }
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`; for (let i = 1; i <= 10; i++) { const p = pts[i % 10], q = pts[i - 1]; d += `Q${f((p[0] + q[0]) / 2 + (x - (p[0] + q[0]) / 2) * 0.1)} ${f((p[1] + q[1]) / 2)} ${f(p[0])} ${f(p[1])}`; }
  return pth(d + 'Z', col, ` stroke="${out}" stroke-width="1.6" stroke-linejoin="round"`) + circ(x - 1.5 * s, y - 1.2 * s, 1.4 * s, '#ffffff', ' opacity="0.6"');
}
function shell(x, y, s, col, out) {
  let o = pth(`M${f(x - 9 * s)} ${f(y)}Q${f(x - 9 * s)} ${f(y - 11 * s)} ${f(x)} ${f(y - 11 * s)}Q${f(x + 9 * s)} ${f(y - 11 * s)} ${f(x + 9 * s)} ${f(y)}Z`, col, ` stroke="${out}" stroke-width="1.5" stroke-linejoin="round"`);
  o += rect(x - 3 * s, y - 0.5, 6 * s, 3 * s, col, ` rx="1" stroke="${out}" stroke-width="1.2"`);
  let rib = ''; for (const k of [-6, -3, 0, 3, 6]) rib += `M${f(x + k * 0.4 * s)} ${f(y - 1)}L${f(x + k * s)} ${f(y - 9 * s + Math.abs(k) * 0.4 * s)}`;
  return o + strokeP(rib, out, 1, ' opacity="0.55"');
}
function sandcastle(x, by, s, c, o2 = {}) {
  const col = mix(c.dry2, c.sh, 0.4), sh = c.sh, out = c.out;
  let o = '';
  o += pth(`M${f(x - 26 * s)} ${f(by)}L${f(x - 22 * s)} ${f(by - 18 * s)}L${f(x + 22 * s)} ${f(by - 18 * s)}L${f(x + 26 * s)} ${f(by)}Z`, col, ` stroke="${out}" stroke-width="1.8" stroke-linejoin="round"`);
  for (const dx of [-16, 16]) o += pth(`M${f(x + dx * s - 7 * s)} ${f(by - 16 * s)}L${f(x + dx * s - 6 * s)} ${f(by - 34 * s)}h${f(3 * s)}v${f(3 * s)}h${f(2.5 * s)}v${f(-3 * s)}h${f(3 * s)}v${f(3 * s)}h${f(2.5 * s)}v${f(-3 * s)}h${f(1 * s)}L${f(x + dx * s + 7 * s)} ${f(by - 16 * s)}Z`, col, ` stroke="${out}" stroke-width="1.6" stroke-linejoin="round"`);
  o += pth(`M${f(x - 8 * s)} ${f(by - 16 * s)}L${f(x - 7 * s)} ${f(by - 42 * s)}h${f(14 * s)}L${f(x + 8 * s)} ${f(by - 16 * s)}Z`, col, ` stroke="${out}" stroke-width="1.6" stroke-linejoin="round"`);
  o += pth(`M${f(x - 4 * s)} ${f(by)}v${f(-8 * s)}a${f(4 * s)} ${f(4 * s)} 0 0 1 ${f(8 * s)} 0v${f(8 * s)}Z`, sh, ` stroke="${out}" stroke-width="1.2"`);
  o += pth(`M${f(x + 2 * s)} ${f(by - 18 * s)}L${f(x + 22 * s)} ${f(by - 18 * s)}L${f(x + 26 * s)} ${f(by)}L${f(x + 6 * s)} ${f(by)}Z`, '#000000', ' opacity="0.06"');
  // tiny flag on a stick (soft teal-blue so it doesn't compete)
  o += strokeP(`M${f(x)} ${f(by - 42 * s)}V${f(by - 56 * s)}`, out, 1.4) + pth(`M${f(x)} ${f(by - 56 * s)}l${f(10 * s)} ${f(3 * s)}l${f(-10 * s)} ${f(3 * s)}Z`, o2.flag || '#86b8c8', ` stroke="${out}" stroke-width="1"`);
  if (o2.snow) { o += pth(`M${f(x - 9 * s)} ${f(by - 41 * s)}q${f(9 * s)} ${f(-4 * s)} ${f(18 * s)} 0q${f(-3 * s)} ${f(4 * s)} ${f(-9 * s)} ${f(3 * s)}q${f(-6 * s)} 0 ${f(-9 * s)} ${f(-3 * s)}Z`, c.snow, ` stroke="${c.snowSh}" stroke-width="1"`); for (const dx of [-16, 16]) o += pth(`M${f(x + dx * s - 8 * s)} ${f(by - 33 * s)}q${f(8 * s)} ${f(-4 * s)} ${f(16 * s)} 0q${f(-8 * s)} ${f(4 * s)} ${f(-16 * s)} 0Z`, c.snow, ` stroke="${c.snowSh}" stroke-width="1"`); }
  return o;
}
function puddle(x, y, s, col, rim, hi) {
  return ell(x, y, 34 * s, 6 * s, col, ` stroke="${rim}" stroke-width="1.6"`) + ell(x - 8 * s, y - 1.6 * s, 14 * s, 1.6 * s, hi, ' opacity="0.9"') + ell(x + 16 * s, y + 1.2 * s, 5 * s, 1.1, hi, ' opacity="0.7"');
}
function groundSunny() {
  const g = groundBase('sunny', 52); const { c } = g; let o = g.o;
  o += starfish(58, 506, 1.1, '#e3a08e', '#b97462', 12) + shell(102, 520, 0.9, '#f3dcd2', '#c39b8c') + shell(30, 528, 0.7, '#e7e1ee', '#a49bb4');
  o += sandcastle(906, 506, 1, c) + shell(856, 526, 0.75, '#f3dcd2', '#c39b8c');
  return { svg: svg(o, g.defs), e: g.de, wl: g.wl };
}
function groundRain() {
  const g = groundBase('rain', 62); const { c, r } = g; let o = g.o;
  for (const [x, y, s] of [[70, 516, 1], [300, 524, 0.85], [640, 520, 0.95], [890, 514, 1.05]]) o += puddle(x, y, s, '#a3adbd', '#938a76', '#e8eef6');
  // raindrop dimples dotted on the dry sand
  let dm = ''; for (let i = 0; i < 40; i++) { const x = r() * 960, y = 504 + r() * 32; dm += `M${f(x - 2)} ${f(y)}q2 1.4 4 0`; }
  o += strokeP(dm, c.out, 1, ' opacity="0.5"');
  o += shell(118, 532, 0.8, '#dad4dc', '#9c94a2');
  // a little forgotten sand pail (soft blue), far right
  o += pth('M916 504l3 -20h22l3 20Z', '#8fb2c8', ' stroke="#5f7d92" stroke-width="1.6" stroke-linejoin="round"') + strokeP('M919 484q11 -14 22 0', '#5f7d92', 1.6) + ell(930, 484, 11, 2.4, '#6f8fa4');
  return { svg: svg(o, g.defs), e: g.de, wl: g.wl };
}
function groundWind() {
  const g = groundBase('wind', 72); const { c, r } = g; let o = g.o;
  // wind ripples across the dry sand (soft curved lines)
  let rp = ''; for (let i = 0; i < 26; i++) { const x = r() * 930, y = 504 + r() * 34, L = 22 + r() * 34; rp += `M${f(x)} ${f(y)}q${f(L * 0.25)} -3 ${f(L * 0.5)} 0t${f(L * 0.5)} 0`; }
  o += strokeP(rp, c.out, 1.4, ' opacity="0.55"') + strokeP(rp.replace(/M([\d.]+) ([\d.]+)/g, (m, a, b) => `M${a} ${f(+b + 2)}`), c.hi, 1.2, ' opacity="0.6"');
  o += starfish(60, 512, 1, '#e8a690', '#bf7d66', -14) + shell(892, 522, 0.85, '#f5e0d4', '#c79e8a');
  // a little windblown dune grass tuft at each edge
  for (const [x, y, s] of [[22, 486, 1], [938, 486, 1]]) { let gd = ''; for (let k = 0; k < 6; k++) gd += `M${f(x + (k - 3) * 3 * s)} ${f(y + 8)}q${f(6 * s)} ${f(-10 * s)} ${f(18 * s + k * 2)} ${f(-16 * s + k)}`; o += strokeP(gd, '#9bb88c', 2, ' opacity="0.9"'); }
  return { svg: svg(o, g.defs), e: g.de, wl: g.wl };
}
function groundSnow() {
  const g = groundBase('snow', 82); const { c, r } = g; let o = g.o;
  // snow patches (soft white drifts on the dry sand, bigger at the edges)
  for (const [x, y, w, h] of [[40, 496, 70, 16], [210, 520, 60, 8], [470, 530, 80, 7], [720, 518, 64, 8], [920, 494, 76, 16]]) {
    o += ell(x, y + 2, w * 0.55, h * 0.6, c.snowSh) + ell(x, y, w * 0.5, h * 0.5, c.snow) + ell(x - w * 0.15, y - h * 0.2, w * 0.2, h * 0.12, '#ffffff');
  }
  // frost glints
  let sp = ''; for (let i = 0; i < 18; i++) { const x = 20 + r() * 920, y = 504 + r() * 30; sp += twinkle(x, y, 2 + r() * 2); }
  o += pth(sp, '#ffffff', ' opacity="0.95"');
  // icy rim on the wet sand
  let ice = ''; for (let i = 0; i < 12; i++) { const x = r() * 920, y = 466 + r() * 18; ice += `M${f(x)} ${f(y)}h${f(20 + r() * 30)}`; }
  o += strokeP(ice, '#e8eeff', 1.8, ' opacity="0.55"');
  o += sandcastle(900, 508, 0.95, c, { snow: true, flag: '#9fb6e0' }) + starfish(66, 518, 0.95, '#c99aa8', '#8f6a80', 8);
  o += pth(`M72 511q6 -3 10 1`, 'none', ` stroke="${c.snow}" stroke-width="2.4" stroke-linecap="round"`);
  return { svg: svg(o, g.defs), e: g.de, wl: g.wl };
}

// =====================================================================================
// PARTICLES (32x32 centred, soft transparent edges)
// =====================================================================================
const P = {};
const ps = (body, defs = '') => svg(body, defs, 32, 32);
const glow = (id, col, a = 0.8) => rad(id, [[0, col, a], [1, col, 0]]);
P.sparkle = ps(`<circle cx="16" cy="16" r="14" fill="url(#g)"/><path d="${twinkle(16, 16, 14, 0.13)}" fill="#ffffff" stroke="#ffd870" stroke-width="1"/><path d="${twinkle(16, 16, 6.5, 0.2)}" fill="#fff8dc"/>`, glow('g', '#fff2b8', 0.85));
P.twinkle = ps(`<circle cx="16" cy="16" r="12" fill="url(#g)"/><path d="${twinkle(16, 16, 10, 0.18)}" fill="#ffffff"/><path d="${twinkle(16, 16, 6, 0.3)}" fill="#fff6d0" transform="rotate(45 16 16)" opacity="0.8"/><circle cx="16" cy="16" r="2.2" fill="#ffffff"/>`, glow('g', '#fff0b0', 0.7));
P.puff = ps(`<circle cx="16" cy="17" r="15" fill="url(#g)"/><g fill="#cfcac4" opacity="0.85"><circle cx="11" cy="19.5" r="6.5"/><circle cx="17.5" cy="14.5" r="7.5"/><circle cx="22.5" cy="20" r="6"/><circle cx="16" cy="22.5" r="5.5"/></g><g fill="#fbf8f2"><circle cx="11" cy="18.5" r="5.4"/><circle cx="17" cy="13.5" r="6.4"/><circle cx="21.5" cy="18.8" r="5"/><circle cx="16" cy="20.5" r="4.6"/></g><circle cx="14.5" cy="11.8" r="2.2" fill="#ffffff"/>`, glow('g', '#f2eee8', 0.5));
P.rain = ps(`<path d="M16 4C17.8 10 20.5 15 20.5 20.5A4.5 4.5 0 0 1 11.5 20.5C11.5 15 14.2 10 16 4Z" fill="#b2dcf6" stroke="#5f8fc0" stroke-width="1.4" stroke-linejoin="round"/><path d="M13.8 20Q13.9 16.5 15.2 13.6" fill="none" stroke="#f2fbff" stroke-width="1.6" stroke-linecap="round"/>`);
P.splash = ps(`<ellipse cx="16" cy="25" rx="11" ry="3" fill="#b2dcf6" opacity="0.55"/><path d="M6 25Q7 17 9 15M11 24Q12 15 13 11M16 24V9M21 24Q20 15 19 11M26 25Q25 17 23 15" fill="none" stroke="#b2dcf6" stroke-width="2.4" stroke-linecap="round"/><g fill="#e0f4ff" stroke="#5f8fc0" stroke-width="0.9"><circle cx="9" cy="13" r="1.8"/><circle cx="13" cy="9" r="1.7"/><circle cx="16" cy="6.5" r="2"/><circle cx="19" cy="9" r="1.7"/><circle cx="23" cy="13" r="1.8"/></g>`);
{
  let arms = ''; for (let i = 0; i < 6; i++) { const a = i * 60; arms += `<g transform="rotate(${a} 16 16)"><path d="M16 16V4M16 8l-3 -3M16 8l3 -3M16 12l-2.4 -2.2M16 12l2.4 -2.2"/></g>`; }
  P.snowflake = ps(`<circle cx="16" cy="16" r="14" fill="url(#g)"/><g fill="none" stroke="#9fb0e8" stroke-width="3.4" stroke-linecap="round" opacity="0.55">${arms}</g><g fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round">${arms}</g><circle cx="16" cy="16" r="2.4" fill="#ffffff"/>`, glow('g', '#ffffff', 0.35));
}
P.streak = ps(`<path d="M2 14Q10 11 18 13.5T30 13" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity="0.85"/><path d="M7 19Q14 17 22 18.5" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.55"/><path d="M26 13q4 0 3 -3q-1 -2 -3 -1" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.7"/>`);
// small palm-leaf bit: a slim frond piece with a midrib and a few notches
P.leaf = ps(`<path d="M4 22C8 13 17 7 28 8C25 15 16 22 4 22Z" fill="#7dbb7e" stroke="#3f7a52" stroke-width="1.4" stroke-linejoin="round"/><path d="M5 21.5Q15 15 26 9" fill="none" stroke="#c8ecc0" stroke-width="1.4" stroke-linecap="round"/><path d="M10 19.5l1.5 2.6M15 16.4l1.8 2.8M20 13.2l1.8 2.6M13 17.6l-1.6 -3M18 14.6l-1.4 -3.2" fill="none" stroke="#3f7a52" stroke-width="1" stroke-linecap="round" opacity="0.7"/>`);
P.dizzy = ps(`<circle cx="16" cy="16" r="14" fill="url(#g)"/><path d="${starPath(16, 16.5, 11.5, 5.2)}" fill="#ffe25a" stroke="#c98a12" stroke-width="1.6" stroke-linejoin="round"/><path d="M12.5 12.5Q14.5 10.5 16 9.5" fill="none" stroke="#fff8c8" stroke-width="1.6" stroke-linecap="round"/>`, glow('g', '#fff2a0', 0.55));
P.mote = ps(`<circle cx="16" cy="16" r="12" fill="url(#g)"/><path d="${twinkle(16, 16, 7, 0.22)}" fill="#ffffff" opacity="0.9"/><circle cx="16" cy="16" r="2.6" fill="#ffffff"/>`, glow('g', '#fffbe8', 0.75));
P.sand = ps(`<g fill="#d9c59e" stroke="#a88c62" stroke-width="0.9"><circle cx="12" cy="18" r="3.4"/><circle cx="18.5" cy="15" r="2.8"/><circle cx="20" cy="21" r="2.4"/><circle cx="14.5" cy="23" r="2"/><circle cx="9" cy="13.5" r="1.6"/><circle cx="24" cy="17" r="1.4"/></g><g fill="#fbf0da"><circle cx="11" cy="17" r="1"/><circle cx="17.8" cy="14.2" r="0.8"/></g>`);

// ---------- palette.json: banner / accent / HUD pill colour readable on that sky / mean sky colour (sheet.js) ----------
const PALETTE_JSON = {
  sunny: { banner: '#2f8fc8', accent: '#ffc93c', hud: '#24678e', sky: '#94cbdc' },
  rain: { banner: '#6c6aa6', accent: '#9fd6ff', hud: '#4a4a78', sky: '#9ca4b3' },
  wind: { banner: '#e07a58', accent: '#2fa6aa', hud: '#2c7880', sky: '#a0c4b6' },
  snow: { banner: '#5a49a8', accent: '#ffd970', hud: '#262a5e', sky: '#585892' },
};

// ---------- write ----------
const G = { sunny: groundSunny(), rain: groundRain(), wind: groundWind(), snow: groundSnow() };
const SKY = { sunny: skySunny, rain: skyRain, wind: skyWind, snow: skySnow };
const files = { 'zones/palette.json': JSON.stringify(PALETTE_JSON, null, 2) + '\n' };
[['sunny', 101], ['rain', 202], ['wind', 303], ['snow', 404]].forEach(([z, s]) => {
  files[`zones/${z}/sky.svg`] = SKY[z]();
  files[`zones/${z}/islands.svg`] = islands(z);
  files[`zones/${z}/clouds.svg`] = clouds(z, s);
  files[`zones/${z}/waves.svg`] = waves(z);
  files[`zones/${z}/ground.svg`] = G[z].svg;
});
for (const k of Object.keys(P)) files['particles/' + k + '.svg'] = P[k];
for (const [rel, data] of Object.entries(files)) {
  if (/<text|<script|<image|href=|@import|url\((?!#)/.test(data)) throw new Error('forbidden content in ' + rel);
  const p = path.join(OUT, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, data);
  const kb = Buffer.byteLength(data) / 1024; console.log(rel.padEnd(30), kb.toFixed(1) + ' KB', kb >= 60 ? 'TOO BIG' : '');
}
// scaffold leftovers from the cloud-kingdom version
for (const z of Object.keys(G)) for (const old of ['castle.svg', 'bank.svg']) { const p = path.join(OUT, 'zones', z, old); if (fs.existsSync(p)) fs.unlinkSync(p); }
for (const old of ['petal.svg', 'zap.svg']) { const p = path.join(OUT, 'particles', old); if (fs.existsSync(p)) fs.unlinkSync(p); }
for (const z of Object.keys(G)) {
  const e = G[z].e.filter(p => p[0] >= 0 && p[0] <= 960), mid = e.filter(p => p[0] >= 120 && p[0] <= 840), ys = mid.map(p => p[1]);
  const wl = G[z].wl.filter(p => p[0] >= 0 && p[0] <= 960).map(p => p[1]);
  console.log(`ground ${z}: waterline ${Math.min(...wl).toFixed(1)}..${Math.max(...wl).toFixed(1)}; dry-sand edge x120-840 ${Math.min(...ys).toFixed(1)}..${Math.max(...ys).toFixed(1)}, avg(all) ${edgeAvg(e).toFixed(1)}, edges x0 ${e[0][1].toFixed(1)} x960 ${e[e.length - 1][1].toFixed(1)}`);
}
module.exports = { PAL, PALETTE_JSON, seaAt };
