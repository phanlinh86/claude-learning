// Bonbon's Candy Chime Tower: environment art generator (four candy-land seasons).
// Writes original, hand-authored SVGs (seeded, deterministic). No <text>, fonts, scripts, <image> or external refs.
// Usage: node gen.js [assetsDir]
// Contract: docs/DESIGN.md §4, §5.2.
//  - levels/<zone>/sky.svg     960x540 opaque daytime pastel gradient + cotton-candy clouds + the sun/moon (SUN below);
//                              tiles in x; x 380–580 / y 150–540 calm.
//  - levels/<zone>/far.svg     960x540 distant candy landscape; transparent above ~y 280 (a few landmarks poke higher),
//                              opaque below y 410; tiles in x; x 380–580 holds only low hills (no props).
//  - levels/<zone>/ground.svg  960x180 candy meadow; surface line y 40 (flat everywhere), props only at x < 300 /
//                              x > 660, never above y 0; the last 24 px are the flat `groundBottom` colour.
// Also writes tools/art-environment/lights.json: {zone: [{x, y, r}]} = lit cottage windows in far.svg coords
// (winter only; the other seasons are daytime and have none).
// Tileability: every shape that crosses an edge is emitted again at ±960 (wrapG / wrap); every wavy line is a sum of
// sines with whole periods over 960 px, so the first and last columns match; gradients are vertical only.
// Sun strip rule (render.js sky2 trick): the sky is copied with the strip [SUN.x − 2.9r, SUN.x + 2.9r] replaced by
// the strip 400 px away, so the halo stays inside 2.5r and no cloud/star crosses those strip edges (placeClear()).
const fs = require('fs');
const path = require('path');
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../game/assets/default'));
const W = 960, H = 540, GH = 180, SURF = 40;
const f = n => (Math.round(n * 10) / 10).toString();

// ---------- helpers ----------
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const svg = (w, h, body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const toHex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = hex(a), B = hex(b); return toHex(A.map((v, i) => v + (B[i] - v) * t)); };
const dark = (c, t = 0.25) => mix(c, '#5a3a5a', t);
const lite = (c, t = 0.3) => mix(c, '#ffffff', t);
const OL = (c, w = 2) => ` stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
const circ = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${extra}/>`;
const ell = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${extra}/>`;
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}"${extra}/>`;
const pth = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const stk = (d, col, w, extra = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const op = a => ` opacity="${a}"`;
const stops = s => s.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a !== undefined ? ` stop-opacity="${a}"` : ''}/>`).join('');
const rad = (id, s, extra = '') => `<radialGradient id="${id}"${extra}>${stops(s)}</radialGradient>`;
const lin = (id, s, x1 = 0, y1 = 0, x2 = 0, y2 = 1, extra = '') => `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"${extra}>${stops(s)}</linearGradient>`;
const twinkle = (cx, cy, R, k = 0.22) => {
  let d = '';
  for (let i = 0; i < 4; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 2, b = a + Math.PI / 2;
    const x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R, nx = cx + Math.cos(b) * R, ny = cy + Math.sin(b) * R;
    const m = a + Math.PI / 4, qx = cx + Math.cos(m) * R * k, qy = cy + Math.sin(m) * R * k;
    d += (i ? '' : `M${f(x)} ${f(y)}`) + `Q${f(qx)} ${f(qy)} ${f(nx)} ${f(ny)}`;
  }
  return d + 'Z';
};
const wrap = (x, rr, fn) => [-W, 0, W].map(dx => x + dx).filter(X => X + rr > 0 && X - rr < W).map(fn).join('');
const wrapG = (x0, x1, body) => body + (x0 < 0 ? `<g transform="translate(${W} 0)">${body}</g>` : '') + (x1 > W ? `<g transform="translate(${-W} 0)">${body}</g>` : '');
const prof = (base, terms) => x => base + terms.reduce((s, [a, k, p]) => s + a * Math.sin(2 * Math.PI * k * x / W + p), 0);
const profLine = (fy, step = 4, x0 = 0, x1 = W) => { let d = ''; for (let x = x0; x <= x1 + 0.01; x += step) d += (d ? 'L' : 'M') + f(x) + ' ' + f(fy(x)); return d; };
const band = (fy, yb = H) => profLine(fy) + `L${W} ${yb}L0 ${yb}Z`;
const spiral = (cx, cy, R, turns = 2.2, a0 = 0) => { let d = ''; const n = 48; for (let i = 0; i <= n; i++) { const t = i / n, a = a0 + t * turns * 2 * Math.PI, r = R * (0.08 + 0.92 * t); d += (i ? 'L' : 'M') + f(cx + Math.cos(a) * r) + ' ' + f(cy + Math.sin(a) * r); } return d; };
const write = (rel, s) => { const p = path.join(OUT, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };
let UID = 0; const uid = p => p + (UID++);

// ---------- zones ----------
const ZONES = ['spring', 'summer', 'autumn', 'winter'];
// The sun / moon in sky.svg coords (renderer: PLANET table → x, y, r; c = halo rgb for the additive glow).
const SUN = {
  spring: { x: 214, y: 104, r: 48, c: '255,236,170' },
  summer: { x: 752, y: 100, r: 56, c: '255,236,150' },
  autumn: { x: 230, y: 190, r: 54, c: '255,196,130' },
  winter: { x: 736, y: 100, r: 44, c: '235,225,255' },
};
// top/mid/bot = sky gradient (DESIGN §5.2); cloud/cloudSh = cotton-candy cloud and its underside;
// gTop/gLip/gEdge/gA/gB/gBottom = ground frosting, its lip, its drip edge, cream band, cake body, flat bottom colour.
const Z = {
  spring: {
    top: '#bfe6ff', mid: '#dcecfb', bot: '#ffe0ef', haze: '#fff0f6', cloud: '#ffffff', cloudSh: '#ffd3e6', cloudHi: '#ffffff',
    gTop: '#a8e6bc', gLip: '#e4fbe9', gEdge: '#78c79b', gA: '#fff3df', gB: '#f8cbd8', gBottom: '#e3a2b8',
  },
  summer: {
    top: '#8fd3ff', mid: '#c4e8fb', bot: '#fff4c9', haze: '#fffbe6', cloud: '#ffffff', cloudSh: '#ffe6b3', cloudHi: '#ffffff',
    gTop: '#fff0c8', gLip: '#fffdf2', gEdge: '#e8c27c', gA: '#ffe0a0', gB: '#f4c98a', gBottom: '#dca66e',
  },
  autumn: {
    top: '#ffc89a', mid: '#ffd4b4', bot: '#ffdccf', haze: '#fff0e8', cloud: '#fff6ee', cloudSh: '#ffc4b0', cloudHi: '#ffffff',
    gTop: '#f6c48a', gLip: '#ffe8c8', gEdge: '#d39159', gA: '#fff0dc', gB: '#eab890', gBottom: '#c98c6c',
  },
  winter: {
    top: '#5a5f9e', mid: '#8f86c8', bot: '#c7b8f0', haze: '#ddd2fa', cloud: '#efe8ff', cloudSh: '#bcaeea', cloudHi: '#ffffff',
    gTop: '#f6f3ff', gLip: '#ffffff', gEdge: '#c3b6ee', gA: '#e3daff', gB: '#c9bcf0', gBottom: '#a596d6',
  },
};

// ---------- sky ----------
function stripEdges(zone) {
  const P = SUN[zone], half = P.r * 2.9, x0 = Math.max(0, P.x - half), x1 = Math.min(960, P.x + half), d = P.x < 480 ? 400 : -400;
  return [x0, x1, x0 + d, x1 + d];
}
// nudge x right until the half-width hw doesn't cross a strip edge (with a margin) and (if low) stays out of the calm column
function placeClear(zone, x, y, hw, hh) {
  const E = stripEdges(zone);
  for (let k = 0; k < 400; k++, x += 4) {
    const X = ((x % W) + W) % W;
    const xs = [X - W, X, X + W];
    const bad = E.some(e => xs.some(c => e > c - hw - 4 && e < c + hw + 4))
      || (y + hh > 150 && xs.some(c => c + hw > 372 && c - hw < 588));
    if (!bad) return X;
  }
  throw new Error('no clear spot for cloud at ' + x + ',' + y + ' in ' + zone);
}
function cloud(p, x, y, s) {
  // a soft cotton-candy puff: flat-ish bottom, three/four bumps on top, rosy underside, one highlight
  const b = [[-46, 2, 24], [-16, -12, 32], [20, -16, 28], [48, -2, 21], [64, 8, 13], [-66, 10, 12]];
  let body = '';
  for (const [dx, dy, r] of b) body += circ(x + dx * s, y + dy * s, r * s, p.cloudSh);
  body += ell(x, y + 10 * s, 76 * s, 15 * s, p.cloudSh);
  let top = '';
  for (const [dx, dy, r] of b) top += circ(x + dx * s, y + (dy - 4) * s, r * s * 0.96, p.cloud);
  top += ell(x, y + 4 * s, 72 * s, 12 * s, p.cloud);
  const hi = ell(x - 20 * s, y - 28 * s, 14 * s, 6 * s, p.cloudHi, op(0.8)) + ell(x + 18 * s, y - 30 * s, 9 * s, 4 * s, p.cloudHi, op(0.6));
  return `<g opacity="0.92">${body}${top}${hi}</g>`;
}
function sunSpring(x, y, r) {
  let rays = '';
  for (let i = 0; i < 12; i++) { const a = i * 30 * Math.PI / 180; rays += ell(x + Math.cos(a) * r * 1.32, y + Math.sin(a) * r * 1.32, r * 0.2, r * 0.13, '#ffe48a', ` transform="rotate(${f(i * 30)} ${f(x + Math.cos(a) * r * 1.32)} ${f(y + Math.sin(a) * r * 1.32)})"`); }
  return rays + circ(x, y, r, '#fff1a6', OL('#f2c86a', 3)) + circ(x - r * 0.08, y - r * 0.08, r * 0.82, '#fff8c8', op(0.7))
    + ell(x - r * 0.38, y - r * 0.42, r * 0.22, r * 0.12, '#ffffff', op(0.85) + ` transform="rotate(-30 ${f(x - r * 0.38)} ${f(y - r * 0.42)})"`)
    + stk(`M${f(x - r * 0.42)} ${f(y - r * 0.02)}Q${f(x - r * 0.3)} ${f(y - r * 0.18)} ${f(x - r * 0.18)} ${f(y - r * 0.02)}`, '#c98a4a', 3)
    + stk(`M${f(x + r * 0.18)} ${f(y - r * 0.02)}Q${f(x + r * 0.3)} ${f(y - r * 0.18)} ${f(x + r * 0.42)} ${f(y - r * 0.02)}`, '#c98a4a', 3)
    + stk(`M${f(x - r * 0.22)} ${f(y + r * 0.26)}Q${f(x)} ${f(y + r * 0.48)} ${f(x + r * 0.22)} ${f(y + r * 0.26)}`, '#c98a4a', 3)
    + ell(x - r * 0.56, y + r * 0.22, r * 0.14, r * 0.09, '#ffb0c4', op(0.8)) + ell(x + r * 0.56, y + r * 0.22, r * 0.14, r * 0.09, '#ffb0c4', op(0.8));
}
function sunLemon(x, y, r) {
  let seg = '';
  for (let i = 0; i < 10; i++) {
    const a0 = (i * 36 + 4) * Math.PI / 180, a1 = ((i + 1) * 36 - 4) * Math.PI / 180, ri = r * 0.12, ro = r * 0.74;
    seg += pth(`M${f(x + Math.cos(a0) * ri)} ${f(y + Math.sin(a0) * ri)}L${f(x + Math.cos(a0) * ro)} ${f(y + Math.sin(a0) * ro)}A${f(ro)} ${f(ro)} 0 0 1 ${f(x + Math.cos(a1) * ro)} ${f(y + Math.sin(a1) * ro)}Z`, '#fff1a0', ` stroke="#fff1a0" stroke-width="3" stroke-linejoin="round"`);
    const am = (a0 + a1) / 2;
    seg += ell(x + Math.cos(am) * r * 0.5, y + Math.sin(am) * r * 0.5, r * 0.07, r * 0.03, '#fffbe0', op(0.9) + ` transform="rotate(${f(am * 180 / Math.PI)} ${f(x + Math.cos(am) * r * 0.5)} ${f(y + Math.sin(am) * r * 0.5)})"`);
  }
  return circ(x, y, r, '#ffe066', OL('#efbd3a', 3)) + circ(x, y, r * 0.86, '#fffbea') + circ(x, y, r * 0.8, '#ffe98a') + seg
    + circ(x, y, r * 0.1, '#fffbea') + pth(`M${f(x - r * 0.7)} ${f(y - r * 0.5)}A${f(r * 0.93)} ${f(r * 0.93)} 0 0 1 ${f(x - r * 0.1)} ${f(y - r * 0.92)}`, 'none', OL('#ffffff', 4) + op(0.75));
}
function sunCaramel(x, y, r) {
  return circ(x, y, r, 'url(#sunc)', OL('#e8a05a', 3))
    + pth(`M${f(x - r * 0.95)} ${f(y - r * 0.25)}Q${f(x - r * 0.5)} ${f(y - r * 0.05)} ${f(x)} ${f(y - r * 0.2)}T${f(x + r * 0.95)} ${f(y - r * 0.25)}`, 'none', OL('#ffe2b8', 4) + op(0.7))
    + pth(`M${f(x - r * 0.85)} ${f(y + r * 0.25)}Q${f(x - r * 0.4)} ${f(y + r * 0.45)} ${f(x + r * 0.1)} ${f(y + r * 0.28)}T${f(x + r * 0.88)} ${f(y + r * 0.3)}`, 'none', OL('#f6c08a', 4) + op(0.7))
    + ell(x - r * 0.4, y - r * 0.5, r * 0.22, r * 0.11, '#ffffff', op(0.8) + ` transform="rotate(-30 ${f(x - r * 0.4)} ${f(y - r * 0.5)})"`);
}
function moonMint(x, y, r) {
  let sw = '';
  for (let i = 0; i < 6; i++) { const a = i * 60 * Math.PI / 180, b = a + 0.45; sw += pth(`M${f(x)} ${f(y)}L${f(x + Math.cos(a) * r * 0.9)} ${f(y + Math.sin(a) * r * 0.9)}A${f(r * 0.9)} ${f(r * 0.9)} 0 0 1 ${f(x + Math.cos(b) * r * 0.9)} ${f(y + Math.sin(b) * r * 0.9)}Z`, '#ffc6d8', op(0.75)); }
  return circ(x, y, r, '#fff6fb', OL('#d9c8f0', 3)) + sw + circ(x, y, r * 0.18, '#fff6fb')
    + circ(x + r * 0.3, y + r * 0.32, r * 0.1, '#ece2f6', op(0.7)) + ell(x - r * 0.4, y - r * 0.48, r * 0.2, r * 0.1, '#ffffff', op(0.9) + ` transform="rotate(-30 ${f(x - r * 0.4)} ${f(y - r * 0.48)})"`);
}
const SUN_DRAW = { spring: sunSpring, summer: sunLemon, autumn: sunCaramel, winter: moonMint };
// [x, y, scale] wanted positions (nudged by placeClear)
const CLOUDS = {
  spring: [[560, 70, 0.8], [860, 150, 1.0], [110, 262, 0.7], [700, 300, 0.62], [330, 40, 0.55], [40, 380, 0.55]],
  summer: [[200, 80, 0.95], [470, 46, 0.6], [930, 230, 0.7], [250, 300, 0.7], [690, 300, 0.55]],
  autumn: [[620, 80, 0.9], [880, 200, 0.75], [380, 50, 0.6], [80, 330, 0.55], [700, 320, 0.6]],
  winter: [[250, 90, 0.8], [520, 60, 0.6], [900, 250, 0.6], [150, 300, 0.55], [640, 330, 0.5]],
};
function sky(zone) {
  const p = Z[zone], S = SUN[zone], R = rng(1000 + ZONES.indexOf(zone) * 77);
  let defs = lin('sk', [['0', p.top], ['0.48', p.mid], ['1', p.bot]]);
  defs += lin('hz', [['0', p.haze, 0], ['1', p.haze, 0.6]]);
  defs += rad('halo', [['0', '#ffffff', zone === 'winter' ? 0.42 : 0.6], ['0.4', '#ffffff', zone === 'winter' ? 0.18 : 0.28], ['1', '#ffffff', 0]]);
  defs += rad('sunc', [['0', '#ffe9c4'], ['0.7', '#ffcf8f'], ['1', '#f9b877']], ' cx="0.42" cy="0.4"');
  let o = rect(0, 0, W, H, 'url(#sk)') + rect(0, 360, W, 180, 'url(#hz)');
  // winter: soft sugar stars (twinkles) in the upper sky
  if (zone === 'winter') {
    const E = stripEdges(zone);
    for (let i = 0; i < 46; i++) {
      const x = R() * W, y = 14 + Math.pow(R(), 1.4) * 250, r = 1.4 + R() * 2.6;
      if (y > 150 && x > 372 && x < 588) continue;
      if (Math.hypot(x - S.x, y - S.y) < S.r * 1.7) continue;
      if (E.some(e => Math.abs(e - x) < r * 2 + 4)) continue;
      if (x < r * 3 || x > W - r * 3) continue;
      o += r > 3 ? pth(twinkle(x, y, r * 1.8, 0.2), '#fff8e8', op(f(0.6 + R() * 0.35))) : circ(x, y, r * 0.6, '#fff8e8', op(f(0.5 + R() * 0.4)));
    }
  }
  // the sun / moon with its halo (halo radius 2.5r < the 2.9r strip render.js swaps out on repeated tiles)
  o += circ(S.x, S.y, S.r * 2.5, 'url(#halo)') + SUN_DRAW[zone](S.x, S.y, S.r);
  // spring/summer: two faint candy-stripe bands in the haze (pastel rainbow ribbon) — uniform in x
  if (zone === 'spring') o += rect(0, 430, W, 14, '#ffd0e4', op(0.35)) + rect(0, 444, W, 12, '#d6f0ff', op(0.35));
  for (const [x0, y, s] of CLOUDS[zone]) {
    const hw = 80 * s, x = placeClear(zone, x0, y, hw, 24 * s);
    o += wrapG(x - hw, x + hw, cloud(p, x, y, s));
  }
  return svg(W, H, o, defs);
}

// ---------- far props ----------
const dome = (x, y0, w, h) => `M${f(x - w)} ${f(y0)}C${f(x - w)} ${f(y0 - h * 0.78)} ${f(x - w * 0.55)} ${f(y0 - h)} ${f(x)} ${f(y0 - h)}C${f(x + w * 0.55)} ${f(y0 - h)} ${f(x + w)} ${f(y0 - h * 0.78)} ${f(x + w)} ${f(y0)}Z`;
function gumdrop(R, x, y0, w, h, col, hz) {
  const c = mix(col, hz, 0.45);
  let s = pth(dome(x, y0, w, h), c, OL(mix(c, '#b88aa8', 0.25), 1.5));
  s += pth(`M${f(x - w * 0.55)} ${f(y0 - h * 0.72)}Q${f(x - w * 0.3)} ${f(y0 - h * 0.96)} ${f(x + w * 0.05)} ${f(y0 - h * 0.95)}`, 'none', OL('#ffffff', 4) + op(0.55));
  for (let i = 0; i < 6; i++) { const a = R(), b = R(); s += circ(x + (a - 0.5) * w * 1.4, y0 - h * (0.15 + b * 0.6), 1.6, '#ffffff', op(0.55)); }
  return s;
}
function blossomTree(x, yb, s, hz) {
  const tr = mix('#d9a88c', hz, 0.25), c1 = mix('#ffbfd8', hz, 0.2), c2 = mix('#ffd9ea', hz, 0.2), sh = mix('#f49cc0', hz, 0.25);
  let t = stk(`M${f(x)} ${f(yb)}Q${f(x - 3 * s)} ${f(yb - 22 * s)} ${f(x + 2 * s)} ${f(yb - 40 * s)}`, tr, 6 * s);
  t += stk(`M${f(x + 1 * s)} ${f(yb - 26 * s)}L${f(x + 12 * s)} ${f(yb - 38 * s)}`, tr, 3.5 * s);
  const puffs = [[-16, -50, 15], [0, -62, 19], [17, -52, 15], [-6, -44, 13], [10, -42, 12]];
  for (const [dx, dy, r] of puffs) t += circ(x + dx * s, y0(yb, dy, s), r * s, sh);
  for (const [dx, dy, r] of puffs) t += circ(x + dx * s, y0(yb, dy - 3, s), r * s * 0.94, c1);
  t += circ(x - 5 * s, yb - 68 * s, 7 * s, c2) + circ(x - 14 * s, yb - 56 * s, 5 * s, c2) + circ(x + 12 * s, yb - 58 * s, 4 * s, c2);
  return t;
  function y0(b, dy, k) { return b + dy * k; }
}
function lollipop(x, yb, h, col, hz) {
  const c = mix(col, hz, 0.3), r = h * 0.28;
  return stk(`M${f(x)} ${f(yb)}L${f(x)} ${f(yb - h + r)}`, mix('#ffffff', hz, 0.2), 2.6) + ell(x + 4, yb - h * 0.3, 4, 2, mix('#8fd6a4', hz, 0.3), ` transform="rotate(-30 ${f(x + 4)} ${f(yb - h * 0.3)})"`)
    + circ(x, yb - h, r, mix('#ffffff', hz, 0.15), OL(mix(c, '#7a5a7a', 0.2), 1.4)) + stk(spiral(x, yb - h, r * 0.85, 2.3), c, r * 0.32);
}
function iceTree(x, yb, s, col, hz) {
  const cone = mix('#f2cf98', hz, 0.25), coneL = mix('#d9ac6e', hz, 0.25), sc = mix(col, hz, 0.25), scL = lite(sc, 0.45);
  let t = pth(`M${f(x)} ${f(yb)}L${f(x - 11 * s)} ${f(yb - 40 * s)}L${f(x + 11 * s)} ${f(yb - 40 * s)}Z`, cone, OL(coneL, 1.5));
  t += stk(`M${f(x - 7 * s)} ${f(yb - 38 * s)}L${f(x + 4 * s)} ${f(yb - 14 * s)}M${f(x + 7 * s)} ${f(yb - 38 * s)}L${f(x - 4 * s)} ${f(yb - 14 * s)}M${f(x - 1 * s)} ${f(yb - 40 * s)}L${f(x + 7 * s)} ${f(yb - 24 * s)}M${f(x + 1 * s)} ${f(yb - 40 * s)}L${f(x - 7 * s)} ${f(yb - 24 * s)}`, coneL, 1.2);
  t += circ(x, yb - 52 * s, 16 * s, sc, OL(mix(sc, '#8a6a7a', 0.25), 1.5));
  t += pth(`M${f(x - 16 * s)} ${f(yb - 48 * s)}Q${f(x - 12 * s)} ${f(yb - 38 * s)} ${f(x - 7 * s)} ${f(yb - 44 * s)}Q${f(x - 2 * s)} ${f(yb - 36 * s)} ${f(x + 4 * s)} ${f(yb - 43 * s)}Q${f(x + 10 * s)} ${f(yb - 37 * s)} ${f(x + 16 * s)} ${f(yb - 48 * s)}Z`, sc);
  t += ell(x - 6 * s, yb - 60 * s, 6 * s, 3 * s, scL, op(0.8)) + circ(x + 2 * s, yb - 69 * s, 3.5 * s, mix('#ff8aa0', hz, 0.3));
  return t;
}
function waferHut(x, yb, s, roof, hz) {
  const wall = mix('#f4d6a0', hz, 0.25), wl = mix('#d6ae72', hz, 0.25), rf = mix(roof, hz, 0.25), id = uid('hr');
  let t = rect(x - 24 * s, yb - 32 * s, 48 * s, 32 * s, wall, OL(wl, 1.5) + ' rx="2"');
  for (let i = 1; i < 4; i++) t += stk(`M${f(x - 24 * s + i * 12 * s)} ${f(yb - 32 * s)}L${f(x - 24 * s + i * 12 * s)} ${f(yb)}`, wl, 1, op(0.6));
  t += stk(`M${f(x - 24 * s)} ${f(yb - 16 * s)}L${f(x + 24 * s)} ${f(yb - 16 * s)}`, wl, 1, op(0.6));
  t += rect(x - 6 * s, yb - 18 * s, 12 * s, 18 * s, mix('#c98f60', hz, 0.3), ' rx="5"');
  const rp = `M${f(x - 31 * s)} ${f(yb - 30 * s)}L${f(x)} ${f(yb - 54 * s)}L${f(x + 31 * s)} ${f(yb - 30 * s)}Z`;
  t += `<clipPath id="${id}"><path d="${rp}"/></clipPath>` + pth(rp, mix('#ffffff', hz, 0.15));
  let st = ''; for (let i = -3; i <= 3; i++) st += pth(`M${f(x)} ${f(yb - 56 * s)}L${f(x + (i * 9 - 3) * s)} ${f(yb - 28 * s)}L${f(x + (i * 9 + 1.5) * s)} ${f(yb - 28 * s)}Z`, rf);
  t += `<g clip-path="url(#${id})">${st}</g>` + pth(rp, 'none', OL(mix(rf, '#7a5060', 0.2), 1.5));
  return t;
}
function caramelTree(R, x, yb, s, hz) {
  const tr = mix('#b8876a', hz, 0.2), fo = mix('#f2ad6e', hz, 0.16), foL = mix('#ffd6a8', hz, 0.2), ap = mix('#f07f7f', hz, 0.25), car = mix('#e5a050', hz, 0.2);
  let t = stk(`M${f(x)} ${f(yb)}L${f(x)} ${f(yb - 34 * s)}M${f(x)} ${f(yb - 22 * s)}L${f(x - 9 * s)} ${f(yb - 32 * s)}`, tr, 5 * s);
  t += circ(x, yb - 52 * s, 25 * s, mix(fo, '#c07a4a', 0.15)) + circ(x - 2 * s, yb - 55 * s, 23 * s, fo) + ell(x - 9 * s, yb - 64 * s, 9 * s, 5 * s, foL, op(0.8));
  for (const [dx, dy] of [[-12, -46], [8, -60], [12, -42], [-2, -38], [-14, -60]]) {
    const ax = x + dx * s, ay = yb + dy * s, r = 4.2 * s;
    t += circ(ax, ay, r, ap) + pth(`M${f(ax - r)} ${f(ay)}A${f(r)} ${f(r)} 0 0 1 ${f(ax + r)} ${f(ay)}Q${f(ax + r * 0.4)} ${f(ay + r * 0.5)} ${f(ax)} ${f(ay)}Q${f(ax - r * 0.5)} ${f(ay + r * 0.6)} ${f(ax - r)} ${f(ay)}Z`, car);
  }
  return t;
}
function windmill(x, yb, s, hz) {
  const tw = mix('#e8b47c', hz, 0.22), twD = mix('#c48a56', hz, 0.22), cap = mix('#d98a64', hz, 0.22), bl = mix('#fff1dc', hz, 0.15), blD = mix('#d8b08a', hz, 0.2);
  let t = pth(`M${f(x - 22 * s)} ${f(yb)}L${f(x - 13 * s)} ${f(yb - 82 * s)}L${f(x + 13 * s)} ${f(yb - 82 * s)}L${f(x + 22 * s)} ${f(yb)}Z`, tw, OL(twD, 1.5));
  for (const k of [0.3, 0.55, 0.8]) t += stk(`M${f(x - 22 * s + 9 * s * k)} ${f(yb - 82 * s * (1 - k) - 0)}L${f(x + 22 * s - 9 * s * k)} ${f(yb - 82 * s * (1 - k))}`, twD, 1.4, op(0.5));
  t += rect(x - 6 * s, yb - 18 * s, 12 * s, 18 * s, mix('#a8704a', hz, 0.3), ' rx="5"') + circ(x, yb - 52 * s, 5 * s, mix('#fff3c0', hz, 0.2), OL(twD, 1.2));
  t += pth(dome(x, yb - 80 * s, 17 * s, 16 * s), cap, OL(mix(cap, '#7a4a3a', 0.2), 1.5));
  const hx = x, hy = yb - 88 * s;
  for (let i = 0; i < 4; i++) {
    const a = 20 + i * 90;
    t += `<g transform="rotate(${a} ${f(hx)} ${f(hy)})">${rect(hx - 1.5 * s, hy - 52 * s, 3 * s, 48 * s, blD)}${rect(hx + 1.5 * s, hy - 50 * s, 12 * s, 38 * s, bl, OL(blD, 1.2) + ' rx="2"')}${stk(`M${f(hx + 1.5 * s)} ${f(hy - 31 * s)}L${f(hx + 13.5 * s)} ${f(hy - 31 * s)}`, blD, 1)}</g>`;
  }
  t += circ(hx, hy, 5 * s, mix('#f07f7f', hz, 0.2), OL(mix('#b85a5a', hz, 0.2), 1.2));
  return t;
}
function peppermint(x, yb, w, h, hz, stripes = true) {
  const id = uid('pm'), base = mix('#fbf6ff', hz, 0.3), st = mix('#f6a9c6', hz, 0.58), ol = mix('#b9a8de', hz, 0.2);
  const d = `M${f(x - w)} ${f(yb)}Q${f(x - w * 0.42)} ${f(yb - h * 0.62)} ${f(x - w * 0.13)} ${f(yb - h * 0.96)}Q${f(x)} ${f(yb - h * 1.06)} ${f(x + w * 0.13)} ${f(yb - h * 0.96)}Q${f(x + w * 0.42)} ${f(yb - h * 0.62)} ${f(x + w)} ${f(yb)}Z`;
  let t = `<clipPath id="${id}"><path d="${d}"/></clipPath>` + pth(d, base);
  if (stripes) { let s = ''; for (let k = -12; k < 12; k++) { const x0 = x + k * 34; s += pth(`M${f(x0)} ${f(yb - h * 1.1)}L${f(x0 + 10)} ${f(yb - h * 1.1)}L${f(x0 + 10 - h * 0.7)} ${f(yb + 4)}L${f(x0 - h * 0.7)} ${f(yb + 4)}Z`, st); } t += `<g clip-path="url(#${id})">${s}</g>`; }
  // shaded right flank + snow cap
  t += `<g clip-path="url(#${id})">${pth(`M${f(x + w * 0.05)} ${f(yb - h * 1.1)}L${f(x + w * 1.1)} ${f(yb + 4)}L${f(x + w * 1.1)} ${f(yb - h * 1.2)}Z`, mix('#8f80c8', hz, 0.3), op(0.22))}</g>`;
  const cy = yb - h * 0.72;
  t += pth(`M${f(x - w * 0.2)} ${f(cy + h * 0.06)}Q${f(x - w * 0.13)} ${f(yb - h * 0.98)} ${f(x)} ${f(yb - h * 1.01)}Q${f(x + w * 0.13)} ${f(yb - h * 0.98)} ${f(x + w * 0.2)} ${f(cy + h * 0.06)}Q${f(x + w * 0.14)} ${f(cy + h * 0.12)} ${f(x + w * 0.08)} ${f(cy + h * 0.04)}Q${f(x)} ${f(cy + h * 0.14)} ${f(x - w * 0.08)} ${f(cy + h * 0.05)}Q${f(x - w * 0.14)} ${f(cy + h * 0.13)} ${f(x - w * 0.2)} ${f(cy + h * 0.06)}Z`, '#ffffff', op(0.92));
  return t + pth(d, 'none', OL(ol, 1.5) + op(0.7));
}
function sugarPine(x, yb, s, hz) {
  const c = mix('#9fd8c4', hz, 0.3), cD = mix('#6fb8a4', hz, 0.3);
  let t = rect(x - 2.5 * s, yb - 8 * s, 5 * s, 8 * s, mix('#c4967a', hz, 0.3));
  for (const [y, w] of [[-8, 18], [-24, 14], [-38, 10]]) {
    const ty = yb + y * s, tip = ty - 22 * s;
    t += pth(`M${f(x - w * s)} ${f(ty)}L${f(x)} ${f(tip)}L${f(x + w * s)} ${f(ty)}Q${f(x)} ${f(ty + 3 * s)} ${f(x - w * s)} ${f(ty)}Z`, c, OL(cD, 1.3));
    t += pth(`M${f(x - w * 0.45 * s)} ${f(tip + 10 * s)}L${f(x)} ${f(tip)}L${f(x + w * 0.45 * s)} ${f(tip + 10 * s)}Q${f(x)} ${f(tip + 13 * s)} ${f(x - w * 0.45 * s)} ${f(tip + 10 * s)}Z`, '#ffffff', op(0.9));
  }
  return t + pth(twinkle(x, yb - 62 * s, 4 * s), '#fff4c0');
}
function cottage(x, yb, s, hz, lights) {
  const wall = mix('#e2b184', hz, 0.2), wD = mix('#b98660', hz, 0.2), ic = '#ffffff', win = '#ffe7a0';
  let t = rect(x + 10 * s, yb - 56 * s, 9 * s, 18 * s, wall, OL(wD, 1.3)) + rect(x + 9 * s, yb - 58 * s, 11 * s, 5 * s, ic);
  t += rect(x - 26 * s, yb - 34 * s, 52 * s, 34 * s, wall, OL(wD, 1.5));
  t += stk(`M${f(x - 24 * s)} ${f(yb - 6 * s)}Q${f(x - 20 * s)} ${f(yb - 9 * s)} ${f(x - 16 * s)} ${f(yb - 6 * s)}T${f(x - 8 * s)} ${f(yb - 6 * s)}M${f(x + 8 * s)} ${f(yb - 6 * s)}Q${f(x + 12 * s)} ${f(yb - 9 * s)} ${f(x + 16 * s)} ${f(yb - 6 * s)}T${f(x + 24 * s)} ${f(yb - 6 * s)}`, ic, 1.6, op(0.9));
  t += rect(x - 6 * s, yb - 20 * s, 12 * s, 20 * s, mix('#c47c62', hz, 0.2), ' rx="6"') + circ(x + 3 * s, yb - 10 * s, 1.2 * s, ic);
  for (const wx of [-17, 17]) {
    t += rect(x + wx * s - 5 * s, yb - 26 * s, 10 * s, 10 * s, win, OL(ic, 1.6) + ' rx="1.5"') + stk(`M${f(x + wx * s)} ${f(yb - 26 * s)}L${f(x + wx * s)} ${f(yb - 16 * s)}M${f(x + wx * s - 5 * s)} ${f(yb - 21 * s)}L${f(x + wx * s + 5 * s)} ${f(yb - 21 * s)}`, ic, 1.2);
    lights.push({ x: Math.round(x + wx * s), y: Math.round(yb - 21 * s), r: Math.round(7 * s) });
  }
  // frosting roof with drips
  const rp = `M${f(x - 32 * s)} ${f(yb - 32 * s)}L${f(x)} ${f(yb - 58 * s)}L${f(x + 32 * s)} ${f(yb - 32 * s)}`;
  t += pth(rp + 'Z', mix('#f6a9c6', hz, 0.3)) + stk(rp, ic, 7 * s);
  for (const dx of [-24, -12, 0, 12, 24]) { const dy = -32 + Math.abs(dx) * 0 - (24 - Math.abs(dx)) * 26 / 32; t += ell(x + dx * s, yb + (dy + 4) * s, 2.6 * s, 4 * s, ic); }
  t += stk(`M${f(x - 32 * s)} ${f(yb - 32 * s)}L${f(x + 32 * s)} ${f(yb - 32 * s)}`, ic, 3 * s);
  return t;
}

// ---------- far ----------
function far(zone) {
  const p = Z[zone], R = rng(2000 + ZONES.indexOf(zone) * 131), lights = [], hz = p.bot;
  let o = '', defs = '';
  const calm = x => x > 360 && x < 600;
  if (zone === 'spring') {
    // back: hazy gumdrop hills in a row (mixed into the sky's bottom colour)
    o += pth(band(prof(352, [[6, 2, 0.4], [4, 5, 1.1]])), mix('#e4d4f4', hz, 0.5));
    const cols = ['#ffc1d9', '#c2edd3', '#d8c8ff', '#ffe0a8'];
    const back = [[30, 70, 62], [140, 64, 50], [250, 74, 66], [360, 58, 40], [470, 66, 46], [580, 60, 42], [690, 72, 64], [800, 60, 54], [905, 70, 60]];
    back.forEach(([x, w, h], i) => { const b = gumdrop(R, x, 360, w, h, cols[i % 4], hz); o += wrapG(x - w, x + w, b); });
    // mid meadow with blossom trees and lollipop flowers
    o += pth(band(prof(372, [[5, 3, 0.2], [3, 7, 2.0]])), mix('#cfeed6', hz, 0.3));
    o += stk(profLine(prof(372, [[5, 3, 0.2], [3, 7, 2.0]])), '#ffffff', 3, op(0.45));
    for (const [x, s] of [[70, 0.95], [190, 0.8], [290, 1.0], [670, 0.9], [790, 1.05], [910, 0.8]]) o += wrapG(x - 30 * s, x + 30 * s, blossomTree(x, 378 + R() * 6, s, hz));
    const lp = ['#ff8fb8', '#8fd6ff', '#ffcf5a', '#b79cff'];
    for (const [x, h] of [[20, 26], [130, 22], [240, 28], [330, 20], [620, 22], [730, 26], [850, 22], [945, 24]]) o += wrapG(x - 10, x + 10, lollipop(x, 396, h, lp[(x / 10 | 0) % 4], hz));
    // front band (opaque)
    const fr = prof(400, [[4, 2, 1.3], [3, 6, 0.1]]);
    o += pth(band(fr), mix('#bfe6c8', hz, 0.22)) + stk(profLine(fr), '#ffffff', 3, op(0.5));
    for (let i = 0; i < 40; i++) { const x = R() * W, y = 412 + R() * 120; if (x > 6 && x < W - 6) o += circ(x, y, 2 + R() * 2, ['#ffd0e2', '#fff3c4', '#e0d4ff'][i % 3], op(0.8)); }
  }
  if (zone === 'summer') {
    // far shore hills (peach)
    o += pth(band(prof(336, [[8, 2, 0.7], [5, 4, 2.2], [3, 9, 0.3]])), mix('#ffc9a8', hz, 0.38)) + stk(profLine(prof(336, [[8, 2, 0.7], [5, 4, 2.2], [3, 9, 0.3]])), '#ffffff', 2.5, op(0.55));
    for (const [x, s] of [[60, 0.45], [150, 0.4], [300, 0.42], [640, 0.42], [780, 0.45], [880, 0.4]]) o += wrapG(x - 10, x + 10, iceTree(x, 344, s, ['#ffb4cc', '#bde8c8', '#fff0a0'][(x / 10 | 0) % 3], mix(hz, '#ffffff', 0.2)));
    // lemonade lake
    defs += lin('lake', [['0', '#fff3b0'], ['0.5', '#ffe98e'], ['1', '#ffe27e']]);
    o += rect(0, 346, W, 90, 'url(#lake)');
    for (let r = 0; r < 6; r++) { const y = 356 + r * 12; o += stk(profLine(prof(y, [[1.6, 8 + r * 2, r * 0.9]]), 8), '#ffffff', 2, op(f(0.55 - r * 0.05)) + ` stroke-dasharray="${26 + r * 6} ${34 + r * 5}" stroke-dashoffset="${r * 17}"`); }
    for (const x of [110, 260, 700, 860]) o += ell(x, 380 + (x % 3) * 10, 9, 3, '#ffe56a', op(0.7)) + ell(x, 379 + (x % 3) * 10, 6, 1.6, '#fffbe0', op(0.9));
    // near shore: sugar sand with ice-cream trees and wafer huts
    const fr = prof(408, [[4, 2, 0.5], [3, 5, 1.7]]);
    o += stk(profLine(prof(403, [[4, 2, 0.5], [3, 5, 1.7]])), '#ffffff', 5, op(0.7)) + pth(band(fr), mix('#fbd8b4', hz, 0.15)) + stk(profLine(fr), '#fff6e8', 3, op(0.8));
    o += wrapG(90, 160, waferHut(125, 412, 1.0, '#ff9ec0', hz)) + wrapG(770, 840, waferHut(805, 412, 0.92, '#8fcfff', hz));
    for (const [x, s] of [[40, 0.95], [220, 1.05], [300, 0.8], [660, 0.85], [720, 1.0], [905, 0.9]]) o += wrapG(x - 18 * s, x + 18 * s, iceTree(x, 414, s, ['#ffb4cc', '#bde8c8', '#fff0a0', '#d6c4ff'][(x / 20 | 0) % 4], hz));
    for (let i = 0; i < 34; i++) { const x = R() * W, y = 424 + R() * 110; if (x > 6 && x < W - 6) o += circ(x, y, 1.6 + R() * 1.8, ['#ffffff', '#ffd0dc', '#d6f0ff'][i % 3], op(0.75)); }
  }
  if (zone === 'autumn') {
    o += pth(band(prof(330, [[10, 2, 0.1], [6, 3, 1.9], [3, 7, 0.6]])), mix('#c79a84', hz, 0.42));
    o += stk(profLine(prof(330, [[10, 2, 0.1], [6, 3, 1.9], [3, 7, 0.6]])), mix('#f6d2b0', hz, 0.2), 2.5, op(0.6));
    for (const [x, s] of [[30, 0.42], [120, 0.38], [300, 0.4], [620, 0.36], [870, 0.42]]) o += wrapG(x - 12, x + 12, caramelTree(R, x, 336 + (x % 5), s, mix(hz, '#ffffff', 0.25)));
    // toffee windmill on the back hill (right side, out of the calm column)
    o += windmill(770, 344, 1.0, mix(hz, '#ffffff', 0.1));
    const mid = prof(362, [[7, 2, 2.4], [4, 5, 0.9]]);
    o += pth(band(mid), mix('#d9ab8c', hz, 0.3)) + stk(profLine(mid), mix('#fff0dc', hz, 0.1), 3, op(0.6));
    // caramel drizzle on the chocolate hill
    o += stk(profLine(prof(376, [[5, 4, 0.4], [3, 9, 1.0]]), 6), mix('#f2c48a', hz, 0.3), 3, op(0.6) + ' stroke-dasharray="60 40"');
    for (const [x, s] of [[60, 0.9], [175, 1.05], [300, 0.85], [650, 0.9], [880, 1.0]]) o += wrapG(x - 26 * s, x + 26 * s, caramelTree(R, x, 384 + R() * 6, s, hz));
    const fr = prof(402, [[4, 2, 2.1], [3, 6, 0.4]]);
    o += pth(band(fr), mix('#ecc8a8', hz, 0.22)) + stk(profLine(fr), '#fff4e8', 3, op(0.55));
    for (let i = 0; i < 30; i++) { const x = R() * W, y = 420 + R() * 110; if (x > 8 && x < W - 8) o += pth(`M${f(x)} ${f(y - 4)}Q${f(x + 3.5)} ${f(y + 1)} ${f(x)} ${f(y + 2.5)}Q${f(x - 3.5)} ${f(y + 1)} ${f(x)} ${f(y - 4)}Z`, '#c49078', op(0.45)); }
    for (let i = 0; i < 26; i++) { const x = R() * W, y = 418 + R() * 110; if (x > 10 && x < W - 10) o += ell(x, y, 4, 2, ['#f6a070', '#f2c060', '#e8807a'][i % 3], op(0.55) + ` transform="rotate(${f(R() * 180)} ${f(x)} ${f(y)})"`); }
  }
  if (zone === 'winter') {
    const hzW = mix(hz, '#ffffff', 0.15);
    // peppermint mountains (back row, low ones in the calm column without stripes)
    o += peppermint(480, 362, 120, 52, mix(hzW, p.mid, 0.25), false);
    for (const [x, w, h] of [[80, 128, 122], [270, 104, 92], [700, 112, 100], [880, 136, 130]]) o += wrapG(x - w, x + w, peppermint(x, 362, w, h, mix(hzW, p.mid, 0.12)));
    const mid = prof(366, [[6, 2, 0.9], [4, 5, 2.6]]);
    o += pth(band(mid), mix('#e4dcfb', hz, 0.2)) + stk(profLine(mid), '#ffffff', 3, op(0.7));
    for (const [x, s] of [[30, 0.9], [235, 0.8], [300, 0.95], [650, 0.85], [720, 1.0], [935, 0.75]]) o += wrapG(x - 18 * s, x + 18 * s, sugarPine(x, 384 + (x % 4), s, hz));
    o += wrapG(100, 180, cottage(140, 392, 1.0, hz, lights)) + wrapG(790, 870, cottage(830, 390, 0.9, hz, lights));
    const fr = prof(404, [[4, 2, 0.3], [3, 7, 1.5]]);
    o += pth(band(fr), mix('#efeaff', hz, 0.12)) + stk(profLine(fr), '#ffffff', 3, op(0.8));
    for (let i = 0; i < 30; i++) { const x = R() * W, y = 418 + R() * 110; if (x > 6 && x < W - 6) o += circ(x, y, 1.4 + R() * 1.6, '#ffffff', op(0.8)); }
  }
  return { s: svg(W, H, o, defs), lights };
}

// ---------- ground props (bottom on the surface y 40, never above y 0) ----------
function lolliFlower(x, h, col, ol) {
  const r = 9;
  return stk(`M${f(x)} ${SURF + 1}L${f(x)} ${f(SURF - h + r)}`, '#fffaf2', 3.4) + stk(`M${f(x)} ${SURF + 1}L${f(x)} ${f(SURF - h + r)}`, '#d8c8c0', 1, op(0.6))
    + ell(x + 6, SURF - 8, 6, 3, '#7fd09a', OL('#4f9a70', 1.4) + ` transform="rotate(-25 ${f(x + 6)} ${SURF - 8})"`)
    + circ(x, SURF - h, r, '#ffffff', OL(ol, 2.4)) + stk(spiral(x, SURF - h, r * 0.82, 2.2, 1), col, 3.4) + ell(x - 3, SURF - h - 4, 2.6, 1.4, '#ffffff', op(0.9));
}
function gumdropShroom(x) {
  return rect(x - 7, SURF - 18, 14, 19, '#fff3df', OL('#d8b896', 2.2) + ' rx="5"') + pth(dome(x, SURF - 14, 22, 24), '#ff8fb4', OL('#d0507e', 2.6))
    + ell(x - 8, SURF - 30, 6, 3, '#ffd0e0', op(0.9)) + circ(x + 8, SURF - 24, 2, '#ffffff') + circ(x - 12, SURF - 19, 1.8, '#ffffff') + circ(x + 2, SURF - 33, 1.8, '#ffffff') + circ(x + 15, SURF - 17, 1.5, '#ffffff');
}
function picnic(x) {
  const id = uid('pc'), d = `M${f(x - 44)} ${SURF + 2}L${f(x - 32)} ${SURF - 10}L${f(x + 40)} ${SURF - 10}L${f(x + 50)} ${SURF + 2}Z`;
  let c = ''; for (let i = 0; i < 8; i++) c += pth(`M${f(x - 44 + i * 12)} ${SURF + 2}L${f(x - 32 + i * 9)} ${SURF - 10}L${f(x - 27.5 + i * 9)} ${SURF - 10}L${f(x - 38 + i * 12)} ${SURF + 2}Z`, '#ff9fc0', op(0.85));
  c += rect(x - 50, SURF - 6, 104, 4, '#ff9fc0', op(0.7));
  return `<clipPath id="${id}"><path d="${d}"/></clipPath>` + pth(d, '#ffffff') + `<g clip-path="url(#${id})">${c}</g>` + pth(d, 'none', OL('#d8708e', 2.2))
    + rect(x + 2, SURF - 26, 26, 16, '#f2c58a', OL('#b8864e', 2.2) + ' rx="3"') + stk(`M${f(x + 6)} ${SURF - 26}Q${f(x + 15)} ${SURF - 38} ${f(x + 24)} ${SURF - 26}`, '#b8864e', 2.4)
    + stk(`M${f(x + 3)} ${SURF - 18}L${f(x + 27)} ${SURF - 18}`, '#b8864e', 1.4) + circ(x - 12, SURF - 13, 5, '#ff6f8a', OL('#c04a64', 1.6)) + stk(`M${f(x - 12)} ${SURF - 18}l2 -4`, '#6fbf7f', 1.6);
}
function umbrella(x) {
  const id = uid('um'), cy = SURF - 30, d = `M${f(x - 38)} ${f(cy + 4)}Q${f(x - 36)} ${f(cy - 26)} ${f(x)} ${f(cy - 28)}Q${f(x + 36)} ${f(cy - 26)} ${f(x + 38)} ${f(cy + 4)}Q${f(x + 28)} ${f(cy - 2)} ${f(x + 19)} ${f(cy + 4)}Q${f(x + 10)} ${f(cy - 2)} ${f(x)} ${f(cy + 4)}Q${f(x - 10)} ${f(cy - 2)} ${f(x - 19)} ${f(cy + 4)}Q${f(x - 28)} ${f(cy - 2)} ${f(x - 38)} ${f(cy + 4)}Z`;
  let s = ''; for (const k of [-2, 0, 2]) s += pth(`M${f(x)} ${f(cy - 30)}L${f(x + (k - 0.5) * 19)} ${f(cy + 6)}L${f(x + (k + 0.5) * 19)} ${f(cy + 6)}Z`, '#ff8fb4');
  return stk(`M${f(x + 3)} ${SURF + 1}L${f(x)} ${f(cy - 26)}`, '#c8a07a', 3) + `<clipPath id="${id}"><path d="${d}"/></clipPath>` + pth(d, '#ffffff')
    + `<g clip-path="url(#${id})">${s}</g>` + pth(d, 'none', OL('#d0607e', 2.4)) + circ(x, cy - 29, 2.6, '#ffd23f', OL('#c09a2a', 1.4)) + ell(x - 14, cy - 18, 7, 3, '#ffffff', op(0.6) + ` transform="rotate(-25 ${f(x - 14)} ${f(cy - 18)})"`);
}
function sandcastle(x) {
  const c = '#ffe2a8', o = '#c99a5a';
  let s = rect(x - 26, SURF - 18, 52, 19, c, OL(o, 2.2) + ' rx="2"');
  for (const [dx, h] of [[-20, 28], [0, 34], [20, 28]]) {
    s += rect(x + dx - 7, SURF - h, 14, h - 16, c, OL(o, 2.2));
    for (const k of [-5, 0, 5]) s += rect(x + dx + k - 2.4, SURF - h - 4, 4.8, 5, c, OL(o, 1.6));
  }
  s += stk(`M${f(x)} ${SURF - 38}L${f(x)} ${SURF - 46}`, o, 1.6) + pth(`M${f(x)} ${SURF - 46}L${f(x + 9)} ${SURF - 43.5}L${f(x)} ${SURF - 41}Z`, '#ff6f9a');
  s += rect(x - 5, SURF - 10, 10, 11, '#e8bc7a', ' rx="5"');
  for (const [dx, dy] of [[-16, -8], [14, -12], [-4, -24], [22, -6]]) s += rect(x + dx, SURF + dy, 3, 1.6, ['#ff8fb4', '#6fa8ff', '#3fcf9a', '#ffd23f'][(dx + 20) % 4], ' rx="0.8"');
  return s;
}
function bucket(x) {
  return pth(`M${f(x - 12)} ${SURF - 20}L${f(x + 12)} ${SURF - 20}L${f(x + 9)} ${SURF + 1}L${f(x - 9)} ${SURF + 1}Z`, '#6fc8ff', OL('#3a86c0', 2.2))
    + rect(x - 13, SURF - 22, 26, 5, '#b6e4ff', OL('#3a86c0', 2) + ' rx="2"') + stk(`M${f(x - 11)} ${SURF - 20}Q${f(x)} ${SURF - 34} ${f(x + 11)} ${SURF - 20}`, '#3a86c0', 1.8)
    + stk(`M${f(x + 18)} ${SURF + 1}L${f(x + 26)} ${SURF - 22}`, '#ffd23f', 3) + pth(`M${f(x + 24)} ${SURF - 22}L${f(x + 31)} ${SURF - 32}L${f(x + 33)} ${SURF - 20}Z`, '#ffd23f', OL('#c09a2a', 1.6));
}
function pumpkinCandy(x, r) {
  return ell(x, SURF - r * 0.8, r * 1.15, r * 0.82, '#ffab5c', OL('#cc6e2e', 2.4)) + ell(x, SURF - r * 0.8, r * 0.5, r * 0.8, 'none', OL('#e08a40', 1.6))
    + stk(`M${f(x)} ${f(SURF - r * 1.6)}L${f(x)} ${f(SURF - r * 0.05)}`, '#e08a40', 1.6) + stk(`M${f(x)} ${f(SURF - r * 1.6)}q1 -5 5 -6`, '#5fae6a', 3)
    + ell(x - r * 0.5, SURF - r * 1.15, r * 0.25, r * 0.12, '#ffe0b8', op(0.9));
}
function leafPile(R, x) {
  let s = pth(dome(x, SURF + 2, 36, 26), '#f6a868', OL('#c8703e', 2.2));
  for (let i = 0; i < 24; i++) {
    const a = R() * Math.PI, rr = R() * 0.85, lx = x + Math.cos(a) * 30 * rr, ly = SURF + 2 - Math.sin(a) * 22 * rr - 4, rot = R() * 360, c = ['#ff9a5a', '#ffc85a', '#f07070', '#ffb070'][i % 4];
    s += `<g transform="rotate(${f(rot)} ${f(lx)} ${f(ly)})">${pth(`M${f(lx - 7)} ${f(ly)}Q${f(lx)} ${f(ly - 5)} ${f(lx + 7)} ${f(ly)}Q${f(lx)} ${f(ly + 5)} ${f(lx - 7)} ${f(ly)}Z`, c, OL(dark(c, 0.3), 1.2))}${stk(`M${f(lx - 6)} ${f(ly)}L${f(lx + 6)} ${f(ly)}`, dark(c, 0.3), 0.9)}</g>`;
  }
  return s;
}
function cart(x) {
  let s = stk(`M${f(x + 26)} ${SURF - 16}L${f(x + 44)} ${SURF - 6}`, '#a8704a', 3);
  s += pth(`M${f(x - 26)} ${SURF - 30}L${f(x + 26)} ${SURF - 30}L${f(x + 22)} ${SURF - 12}L${f(x - 22)} ${SURF - 12}Z`, '#d9a06a', OL('#9a6438', 2.2));
  s += stk(`M${f(x - 24)} ${SURF - 21}L${f(x + 24)} ${SURF - 21}M${f(x - 8)} ${SURF - 30}L${f(x - 8)} ${SURF - 12}M${f(x + 8)} ${SURF - 30}L${f(x + 8)} ${SURF - 12}`, '#9a6438', 1.4);
  for (const [dx, c] of [[-14, '#ff6f7f'], [0, '#ff8a6a'], [14, '#ff6f7f']]) s += circ(x + dx, SURF - 34, 6, c, OL('#c0404a', 1.6)) + pth(`M${f(x + dx - 6)} ${SURF - 34}A6 6 0 0 1 ${f(x + dx + 6)} ${SURF - 34}Q${f(x + dx)} ${SURF - 31} ${f(x + dx - 6)} ${SURF - 34}Z`, '#f2b45a') + stk(`M${f(x + dx)} ${SURF - 40}L${f(x + dx + 1)} ${SURF - 39 - 0}`, '#fff3df', 2);
  s += circ(x - 12, SURF - 8, 8, '#c98a54', OL('#8a5430', 2.2)) + circ(x - 12, SURF - 8, 2.4, '#8a5430') + circ(x + 12, SURF - 8, 8, '#c98a54', OL('#8a5430', 2.2)) + circ(x + 12, SURF - 8, 2.4, '#8a5430');
  return s;
}
function snowMound(x, w, h) { return pth(dome(x, SURF + 2, w, h), '#ffffff', OL('#c8bcef', 2.2)) + pth(`M${f(x - w * 0.6)} ${f(SURF - h * 0.55)}Q${f(x - w * 0.2)} ${f(SURF - h * 0.95)} ${f(x + w * 0.2)} ${f(SURF - h * 0.92)}`, 'none', OL('#ffffff', 3)) + pth(`M${f(x + w * 0.1)} ${f(SURF)}Q${f(x + w * 0.7)} ${f(SURF - h * 0.2)} ${f(x + w * 0.85)} ${f(SURF - h * 0.5)}`, 'none', OL('#e0d6fb', 3)); }
function caneFence(x0, n) {
  let s = '';
  const x1 = x0 + (n - 1) * 26;
  s += rect(x0 - 6, SURF - 22, x1 - x0 + 12, 5, '#ffffff', OL('#d06080', 1.8) + ' rx="2.5"') + rect(x0 - 6, SURF - 11, x1 - x0 + 12, 5, '#ffffff', OL('#d06080', 1.8) + ' rx="2.5"');
  for (let i = 0; i < n; i++) {
    const x = x0 + i * 26, d = `M${f(x)} ${SURF + 1}L${f(x)} ${SURF - 28}Q${f(x)} ${SURF - 36} ${f(x + 6)} ${SURF - 36}Q${f(x + 12)} ${SURF - 36} ${f(x + 12)} ${SURF - 30}`;
    s += stk(d, '#d06080', 7.4) + stk(d, '#ffffff', 5) + stk(d, '#ff5f87', 5, ' stroke-dasharray="4 4.2"');
  }
  return s;
}
function sled(x) {
  const g = '#d9a06a', go = '#9a6438';
  return stk(`M${f(x - 30)} ${SURF - 1}L${f(x + 28)} ${SURF - 1}Q${f(x + 38)} ${SURF - 1} ${f(x + 38)} ${SURF - 10}Q${f(x + 38)} ${SURF - 16} ${f(x + 32)} ${SURF - 15}`, '#ff6f8f', 3.2)
    + stk(`M${f(x - 18)} ${SURF - 1}L${f(x - 18)} ${SURF - 8}M${f(x + 18)} ${SURF - 1}L${f(x + 18)} ${SURF - 8}`, '#ff6f8f', 3)
    + rect(x - 30, SURF - 16, 62, 9, g, OL(go, 2.2) + ' rx="4"') + stk(`M${f(x - 26)} ${SURF - 11.5}Q${f(x - 22)} ${SURF - 15} ${f(x - 18)} ${SURF - 11.5}T${f(x - 10)} ${SURF - 11.5}T${f(x - 2)} ${SURF - 11.5}T${f(x + 6)} ${SURF - 11.5}T${f(x + 14)} ${SURF - 11.5}T${f(x + 22)} ${SURF - 11.5}`, '#ffffff', 1.8)
    + circ(x - 10, SURF - 20, 4.5, '#ff8fb4', OL('#c0507a', 1.4)) + circ(x + 2, SURF - 21, 4.5, '#8fd8ff', OL('#4a8ac0', 1.4)) + circ(x + 13, SURF - 20, 4.5, '#ffe06a', OL('#c09a2a', 1.4));
}
function tufts(R, xs, col) { let s = ''; for (const x of xs) s += stk(`M${f(x - 4)} ${SURF + 1}Q${f(x - 4)} ${SURF - 5} ${f(x - 7)} ${SURF - 8}M${f(x)} ${SURF + 1}L${f(x + 0.5)} ${SURF - 9}M${f(x + 4)} ${SURF + 1}Q${f(x + 4)} ${SURF - 5} ${f(x + 7)} ${SURF - 7}`, col, 2); return s; }

// ---------- ground ----------
function ground(zone) {
  const p = Z[zone], R = rng(3000 + ZONES.indexOf(zone) * 97);
  let o = '', defs = '';
  // cake body: cream band, the season's sponge, a wavy edge into the flat bottom colour (last 24 px exactly gBottom)
  o += rect(0, SURF, W, GH - SURF, p.gB);
  o += rect(0, 70, W, 12, p.gA);
  const be = prof(146, [[3, 5, 0.2], [2, 11, 1.4]]);
  o += pth(band(be, GH), p.gBottom) + stk(profLine(be), lite(p.gB, 0.35), 2.4, op(0.7));
  // sprinkles / sugar dots in the sponge
  const spc = zone === 'winter' ? ['#ffffff', '#ffc0d6', '#bfe8ff'] : ['#ffffff', '#ffb0c8', '#b8e6ff', '#fff0a0', '#c0f0d0'];
  for (let i = 0; i < 70; i++) {
    const x = R() * W, y = 88 + R() * 50, rot = R() * 180;
    if (x < 6 || x > W - 6) continue;
    o += rect(x - 3.5, y - 1.2, 7, 2.4, spc[i % spc.length], op(0.85) + ' rx="1.2"' + ` transform="rotate(${f(rot)} ${f(x)} ${f(y)})"`);
  }
  for (let i = 0; i < 26; i++) { const x = R() * W, y = 150 + R() * 4; if (x > 4 && x < W - 4) o += circ(x, y, 1.4, lite(p.gBottom, 0.3), op(0.6)); }
  // frosting top with drips (whole-period edge)
  const te = prof(60, [[2.5, 6, 0.3], [1.5, 13, 2.1]]);
  { let d = `M0 ${SURF}L${W} ${SURF}`; for (let x = W; x >= -0.01; x -= 4) d += `L${f(x)} ${f(te(x))}`; o += pth(d + 'Z', p.gTop); }
  for (let i = 0; i < 22; i++) {
    const x = 20 + i * 43.6 + (R() - 0.5) * 16, len = 6 + R() * 12, w = 4 + R() * 3;
    o += wrap(x, w + 1, X => pth(`M${f(X - w)} ${f(te(X) - 4)}L${f(X - w)} ${f(te(X) + len - w)}A${f(w)} ${f(w)} 0 0 0 ${f(X + w)} ${f(te(X) + len - w)}L${f(X + w)} ${f(te(X) - 4)}Z`, p.gTop));
  }
  o += stk(profLine(te), p.gEdge, 1.6, op(0.0));
  // surface lip (the line we build on, y 40)
  o += rect(0, SURF, W, 3.5, p.gLip) + rect(0, SURF + 3.5, W, 1.5, p.gEdge, op(0.35));
  // a few sugar sparkles in the frosting
  for (let i = 0; i < 24; i++) { const x = R() * W, y = 47 + R() * 9; if (x > 4 && x < W - 4) o += circ(x, y, 1.3, '#ffffff', op(0.8)); }
  // side props (x < 300 or x > 660; x 300–660 stays flat and clear)
  let pr = '';
  if (zone === 'spring') {
    pr += tufts(R, [18, 150, 268, 690, 830, 940], '#78c79b');
    pr += picnic(100) + gumdropShroom(232) + lolliFlower(282, 30, '#ff8fb8', '#d0607e') + lolliFlower(196, 24, '#8fc8ff', '#4a8ac0');
    pr += lolliFlower(680, 28, '#ffcf5a', '#c09a2a') + gumdropShroom(760) + lolliFlower(800, 34, '#b79cff', '#7a5ac8') + lolliFlower(880, 26, '#ff8fb8', '#d0607e');
    pr += wrap(950, 12, X => lolliFlower(X, 22, '#8fe0b0', '#3f9a6a'));
  }
  if (zone === 'summer') {
    pr += umbrella(150) + bucket(250) + sandcastle(730) + umbrella(860);
    pr += wrap(950, 20, X => pumpkinShell(X)) + pumpkinShell(40) + pumpkinShell(670);
  }
  if (zone === 'autumn') {
    pr += leafPile(R, 120) + pumpkinCandy(220, 13) + pumpkinCandy(252, 9) + pumpkinCandy(684, 10);
    pr += cart(790) + leafPile(R, 920) + wrap(10, 14, X => pumpkinCandy(X, 9));
  }
  if (zone === 'winter') {
    pr += snowMound(70, 44, 22) + caneFence(170, 5) + snowMound(690, 28, 14) + sled(780) + snowMound(900, 40, 24) + wrap(960, 30, X => snowMound(X, 26, 12));
  }
  o += pr;
  return svg(W, GH, o, defs);
}
// a little seashell candy (summer)
function pumpkinShell(x) {
  let s = pth(`M${f(x - 10)} ${SURF + 1}Q${f(x - 12)} ${SURF - 12} ${f(x)} ${SURF - 14}Q${f(x + 12)} ${SURF - 12} ${f(x + 10)} ${SURF + 1}Z`, '#ffc8d8', OL('#d07a98', 2));
  for (const k of [-6, -2, 2, 6]) s += stk(`M${f(x)} ${SURF}L${f(x + k * 1.3)} ${SURF - 12}`, '#d07a98', 1.2);
  return s;
}

// ---------- main ----------
const lightsOut = {};
for (const z of ZONES) {
  write(`levels/${z}/sky.svg`, sky(z));
  const fr = far(z); write(`levels/${z}/far.svg`, fr.s); lightsOut[z] = fr.lights;
  write(`levels/${z}/ground.svg`, ground(z));
}
fs.writeFileSync(path.join(__dirname, 'lights.json'), JSON.stringify(lightsOut) + '\n');
console.log('wrote', ZONES.length * 3, 'level layers into', OUT);
console.log('groundBottom', JSON.stringify(Object.fromEntries(ZONES.map(z => [z, Z[z].gBottom]))));
console.log('sun', JSON.stringify(SUN));
module.exports = { Z, SUN };
