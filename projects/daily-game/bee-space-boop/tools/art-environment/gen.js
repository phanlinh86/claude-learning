// Environment art generator for Hum's Cupcake Moons (DESIGN.md §2–§4 "Environment", "Particles", §5 Weather).
// Writes game/assets/default/levels/<biome>/{sky,far,floor,near,burrow_back,burrow_front}.svg,
// levels/palette.json and particles/*.svg. 100% original, deterministic (seeded RNG).
// Biomes: meadow (Moon Meadow), crystal (Crystal Canyon), comet (Comet Ice Fields), jelly (Jelly Nebula).
// Usage: node tools/art-environment/gen.js
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../game/assets/default');
const LV = path.join(ROOT, 'levels');
const PT = path.join(ROOT, 'particles');
const W = 1920;           // width of the tileable layers (stage x 480 = file x 960)
const TAU = Math.PI * 2;

// ---------- helpers ----------
function RNG(seed) {
  let a = seed >>> 0;
  const next = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { next, range: (lo, hi) => lo + (hi - lo) * next(), int: (lo, hi) => Math.floor(lo + (hi - lo + 1) * next()), pick: arr => arr[Math.floor(next() * arr.length)] };
}
const f = n => (Math.round(n * 10) / 10).toString();
const svg = (w, h, body, defs = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">` +
  (defs ? `<defs>${defs}</defs>` : '') + body + '</svg>\n';
const stops = s => s.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a !== undefined ? ` stop-opacity="${a}"` : ''}/>`).join('');
const lin = (id, s, x1 = 0, y1 = 0, x2 = 0, y2 = 1, units = '') =>
  `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"${units ? ` gradientUnits="${units}"` : ''}>${stops(s)}</linearGradient>`;
const rad = (id, s, cx = 0.5, cy = 0.5, r = 0.5) => `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops(s)}</radialGradient>`;
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const toHex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = hex(a), B = hex(b); return toHex(A.map((v, i) => v + (B[i] - v) * t)); };
const dark = (c, t = 0.3) => mix(c, '#2a2448', t);
const lite = (c, t = 0.4) => mix(c, '#ffffff', t);
const st = (c, w = 3) => `stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
const blurF = (id, s) => `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${s}"/></filter>`;
// draw something near a tile edge twice so the tile wraps
function tile(x, r, fn) {
  const one = fn(x);
  let s = one;
  if (x - r < 0) s += `<g transform="translate(${W},0)">${one}</g>`;
  if (x + r > W) s += `<g transform="translate(${-W},0)">${one}</g>`;
  return s;
}
const twinkle = (x, y, r, k = 0.2) => `M${f(x)},${f(y - r)}Q${f(x + r * k)},${f(y - r * k)} ${f(x + r)},${f(y)}Q${f(x + r * k)},${f(y + r * k)} ${f(x)},${f(y + r)}Q${f(x - r * k)},${f(y + r * k)} ${f(x - r)},${f(y)}Q${f(x - r * k)},${f(y - r * k)} ${f(x)},${f(y - r)}Z`;
function star5(x, y, r, rot = 0, inner = 0.5) {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = (-90 + rot + i * 36) * Math.PI / 180, R = i % 2 ? r * inner : r;
    d += `${i ? 'L' : 'M'}${f(x + Math.cos(a) * R)},${f(y + Math.sin(a) * R)}`;
  }
  return d + 'Z';
}
// periodic height function (integer wave numbers → seamless over W)
const wave = (base, comps) => x => comps.reduce((y, [a, k, p]) => y + a * Math.sin(TAU * k * x / W + p), base);
// closed silhouette path from a height function, filled down to yb
function ridge(h, yb, step = 12) {
  let d = `M0,${yb}`;
  for (let x = 0; x <= W; x += step) d += `L${x},${f(h(x))}`;
  return d + `L${W},${yb}Z`;
}
// filled silhouette with an outline on the top edge only (an outline on the closing sides would show at the tile seam)
function ridgeS(h, yb, fill, line, w = 2.5, step = 12) {
  let t = '';
  for (let x = -step; x <= W + step; x += step) t += `${t ? 'L' : 'M'}${x},${f(h(x))}`;
  return `<path d="${ridge(h, yb, step)}" fill="${fill}"/><path d="${t}" fill="none" ${st(line, w)}/>`;
}
// smooth closed blob from radii around a centre
function blob(cx, cy, rx, ry, rng, n = 9, jit = 0.12) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU, k = 1 + rng.range(-jit, jit);
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  let d = '';
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    if (!i) { const z = pts[n - 1]; d += `M${f((z[0] + p[0]) / 2)},${f((z[1] + p[1]) / 2)}`; }
    d += `Q${f(p[0])},${f(p[1])} ${f(m[0])},${f(m[1])}`;
  }
  return d + 'Z';
}
function write(p, s) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, s);
  return s.length;
}
// star field (sky); skips a box (rects to avoid)
function stars(rng, n, y0, y1, cols, avoid = []) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const x = rng.range(6, 954), y = rng.range(y0, y1);
    if (avoid.some(([ax, ay, aw, ah]) => x > ax && x < ax + aw && y > ay && y < ay + ah)) continue;
    const c = rng.pick(cols), r = rng.range(0.8, 2.1), fade = 1 - 0.55 * (y - y0) / (y1 - y0);
    if (rng.next() < 0.12) s += `<path d="${twinkle(x, y, r * 3.2)}" fill="${c}" opacity="${f(0.85 * fade)}"/>`;
    else s += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${c}" opacity="${f(rng.range(0.45, 0.9) * fade)}"/>`;
  }
  return s;
}
// a soft round glow (radial gradient id must exist)
const glowC = (x, y, r, id, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="url(#${id})" ${extra}/>`;

// ======================================================================
// PALETTE
// ======================================================================
const PAL = {
  meadow: { sky: '#46468e', ground: '#d6cbb4', accent: '#8fd8cf', banner: '#3c3576' },
  crystal: { sky: '#34506e', ground: '#7d9fae', accent: '#b493ee', banner: '#2c3f5e' },
  comet: { sky: '#38498a', ground: '#cfdfee', accent: '#8ec9f0', banner: '#2b3c72' },
  jelly: { sky: '#4a3f86', ground: '#94769f', accent: '#86dbf2', banner: '#4a2c66' },
};

// ======================================================================
// SKY (960×540, opaque)
// The hive pod sits at (480,150) and Hum grows above it: the top centre stays plain.
// ======================================================================
function skyMeadow() {
  const rng = RNG(11);
  let defs = lin('bg', [[0, '#383c80'], [0.45, '#4f4a98'], [0.8, '#7563ae'], [1, '#8a70b4']]) +
    rad('halo', [[0, '#bfe8ff', 0.45], [0.55, '#9fd0ff', 0.18], [1, '#9fd0ff', 0]]) +
    rad('neb', [[0, '#b58ee0', 0.32], [1, '#b58ee0', 0]]) +
    rad('neb2', [[0, '#7fb8e6', 0.22], [1, '#7fb8e6', 0]]) +
    lin('sea', [[0, '#7fd0ea'], [1, '#3f8fc4']], 0, 0, 1, 1) +
    `<clipPath id="ec"><circle cx="812" cy="158" r="50"/></clipPath>`;
  let b = `<rect width="960" height="540" fill="url(#bg)"/>`;
  b += `<ellipse cx="230" cy="120" rx="260" ry="90" fill="url(#neb)"/><ellipse cx="640" cy="230" rx="300" ry="80" fill="url(#neb2)"/>`;
  b += stars(rng, 120, 6, 250, ['#ffffff', '#e8e4ff', '#d4f2ff'], [[760, 100, 110, 115]]);
  // Earth: simple blue-green ball with soft land blobs, white cloud streaks, terminator shade
  b += glowC(812, 158, 92, 'halo');
  b += `<circle cx="812" cy="158" r="50" fill="url(#sea)" ${st('#3a6ea8', 3)}/>`;
  b += `<g clip-path="url(#ec)"><path d="${blob(792, 140, 22, 16, RNG(3), 8, 0.25)}" fill="#7fd39a"/><path d="${blob(836, 178, 18, 13, RNG(4), 8, 0.3)}" fill="#6cc48c"/>` +
    `<path d="${blob(822, 118, 10, 6, RNG(5), 7, 0.3)}" fill="#86d9a2"/>` +
    `<path d="M772,160 q20,-8 44,-2 t40,0" fill="none" stroke="#ffffff" stroke-width="5" stroke-linecap="round" opacity=".7"/>` +
    `<path d="M790,190 q16,-6 34,0" fill="none" stroke="#ffffff" stroke-width="4" stroke-linecap="round" opacity=".6"/>` +
    `<circle cx="836" cy="174" r="56" fill="none" stroke="#2c4c86" stroke-width="22" opacity=".35"/>` +
    `<circle cx="796" cy="140" r="16" fill="#ffffff" opacity=".22"/></g>`;
  // small far moon on the left (lilac crescent)
  b += `<circle cx="120" cy="96" r="22" fill="#d9d0f2" opacity=".9"/><circle cx="130" cy="90" r="20" fill="#4a4890" opacity=".85"/>`;
  return svg(960, 540, b, defs);
}
function skyCrystal() {
  const rng = RNG(22);
  let defs = lin('bg', [[0, '#33506c'], [0.45, '#3d4a7a'], [0.85, '#58508e'], [1, '#685a98']]) +
    rad('halo', [[0, '#c9b4ff', 0.4], [1, '#c9b4ff', 0]]) +
    rad('aur', [[0, '#6fe0d0', 0.26], [1, '#6fe0d0', 0]]) +
    rad('aur2', [[0, '#b48cf0', 0.24], [1, '#b48cf0', 0]]) +
    lin('pl', [[0, '#e6b9d8'], [0.5, '#b394e0'], [1, '#7f78c6']], 0, 0, 1, 1) +
    `<clipPath id="pc"><circle cx="160" cy="150" r="44"/></clipPath>`;
  let b = `<rect width="960" height="540" fill="url(#bg)"/>`;
  b += `<ellipse cx="700" cy="130" rx="320" ry="70" fill="url(#aur)" transform="rotate(-8 700 130)"/>`;
  b += `<ellipse cx="560" cy="250" rx="340" ry="70" fill="url(#aur2)"/>`;
  b += stars(rng, 110, 6, 250, ['#ffffff', '#d8fff6', '#e8dcff'], [[90, 95, 140, 110]]);
  // ringed planet (left) — ring back half, planet, ring front half
  const ring = (front) => `<path d="${front ? 'M86,160 A78,20 0 0 0 234,140' : 'M86,160 A78,20 0 0 1 234,140'}" fill="none" stroke="${front ? '#9fe8de' : '#6fb8b6'}" stroke-width="7" stroke-linecap="round" opacity="${front ? 0.95 : 0.7}" transform="rotate(-4 160 150)"/>`;
  b += glowC(160, 150, 86, 'halo');
  b += ring(false);
  b += `<circle cx="160" cy="150" r="44" fill="url(#pl)" ${st('#6a5aa8', 3)}/>`;
  b += `<g clip-path="url(#pc)"><path d="M110,136 q50,-10 100,0" stroke="#f2d0e6" stroke-width="6" fill="none" opacity=".6"/>` +
    `<path d="M112,160 q48,8 96,-2" stroke="#8f84d4" stroke-width="7" fill="none" opacity=".55"/>` +
    `<circle cx="180" cy="168" r="48" fill="none" stroke="#4f4596" stroke-width="18" opacity=".3"/><circle cx="146" cy="134" r="12" fill="#ffffff" opacity=".25"/></g>`;
  b += ring(true);
  // tiny far moons
  b += `<circle cx="300" cy="70" r="6" fill="#bde9e2" opacity=".8"/><circle cx="880" cy="200" r="9" fill="#d6c6f6" opacity=".7"/>`;
  return svg(960, 540, b, defs);
}
function skyComet() {
  const rng = RNG(33);
  let defs = lin('bg', [[0, '#34478a'], [0.4, '#4862a6'], [0.75, '#6e98cc'], [1, '#8cb6e0']]) +
    lin('tail', [[0, '#e8f6ff', 0], [0.75, '#cdeaff', 0.4], [1, '#ffffff', 0.85]], 0, 0, 1, 0) +
    lin('tail2', [[0, '#bfe6ff', 0], [1, '#e4f4ff', 0.55]], 0, 0, 1, 0) +
    rad('head', [[0, '#ffffff', 1], [0.25, '#e6f6ff', 0.9], [0.6, '#a8dcff', 0.35], [1, '#a8dcff', 0]]) +
    rad('aur', [[0, '#a8e4ff', 0.22], [1, '#a8e4ff', 0]]) + blurF('b3', 3);
  let b = `<rect width="960" height="540" fill="url(#bg)"/>`;
  b += `<ellipse cx="700" cy="200" rx="330" ry="70" fill="url(#aur)"/>`;
  b += stars(rng, 110, 6, 240, ['#ffffff', '#e6f4ff'], []);
  // the big comet: head lower-left, tails stream up-left out of the frame (clear of top-centre)
  const hx = 262, hy = 132;
  const tail = (len, wid, ang, fill, op) => {
    const a = ang * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), nx = -uy, ny = ux;
    const ex = hx + ux * len, ey = hy + uy * len;
    return `<path d="M${f(hx + nx * 8)},${f(hy + ny * 8)} Q${f(hx + ux * len * 0.5 + nx * wid * 0.7)},${f(hy + uy * len * 0.5 + ny * wid * 0.7)} ${f(ex + nx * wid)},${f(ey + ny * wid)} L${f(ex - nx * wid * 0.4)},${f(ey - ny * wid * 0.4)} Q${f(hx + ux * len * 0.5 - nx * wid * 0.2)},${f(hy + uy * len * 0.5 - ny * wid * 0.2)} ${f(hx - nx * 8)},${f(hy - ny * 8)}Z" fill="${fill}" opacity="${op}"/>`;
  };
  // gradients run along the tail: use objectBoundingBox lin (left = far end, right = head) — tails point left
  b += `<g filter="url(#b3)">` + tail(400, 66, 198, 'url(#tail2)', 0.8) + tail(360, 38, 192, 'url(#tail)', 1) + tail(290, 18, 206, 'url(#tail2)', 0.8) + `</g>`;
  b += glowC(hx, hy, 46, 'head');
  b += `<circle cx="${hx}" cy="${hy}" r="11" fill="#ffffff" ${st('#bfe2fa', 2)}/>`;
  b += `<path d="${twinkle(hx, hy, 30, 0.12)}" fill="#ffffff" opacity=".75"/>`;
  // a few small icy moons
  b += `<circle cx="840" cy="120" r="16" fill="#dcefff" ${st('#9cc4e6', 2.5)}/><circle cx="846" cy="114" r="5" fill="#ffffff" opacity=".7"/><circle cx="834" cy="126" r="3" fill="#b5d4ee"/>`;
  b += `<circle cx="700" cy="60" r="5" fill="#e6f4ff" opacity=".8"/>`;
  return svg(960, 540, b, defs);
}
function skyJelly() {
  const rng = RNG(44);
  let defs = lin('bg', [[0, '#3b3c80'], [0.5, '#4c4590'], [1, '#6a569e']]) +
    rad('pk', [[0, '#f2a0d0', 0.5], [0.6, '#e08ac4', 0.2], [1, '#e08ac4', 0]]) +
    rad('tl', [[0, '#6fe0e0', 0.45], [0.6, '#5cc8d6', 0.18], [1, '#5cc8d6', 0]]) +
    rad('vi', [[0, '#a98cf0', 0.45], [1, '#a98cf0', 0]]) +
    lin('mn', [[0, '#bff0f0'], [1, '#86c8e6']], 0, 0, 1, 1);
  let b = `<rect width="960" height="540" fill="url(#bg)"/>`;
  // nebula clouds: layered soft radial blobs (pink left, teal right, violet low) — top-centre kept quiet
  const cl = [[150, 90, 210, 100, 'pk'], [250, 210, 200, 70, 'vi'], [80, 230, 150, 70, 'tl'], [790, 120, 220, 95, 'tl'], [700, 230, 230, 70, 'pk'],
    [900, 250, 160, 80, 'vi'], [470, 260, 260, 60, 'tl'], [340, 40, 120, 50, 'vi'], [640, 40, 120, 40, 'pk']];
  for (const [x, y, rx, ry, id] of cl) b += `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#${id})"/>`;
  b += stars(rng, 130, 6, 260, ['#ffffff', '#ffe6f6', '#dcfbff'], [[780, 110, 80, 80]]);
  // pastel striped moon (right)
  b += `<circle cx="820" cy="150" r="30" fill="url(#mn)" ${st('#5a90b8', 3)}/>` +
    `<path d="M794,140 q26,-6 52,0 M792,158 q28,6 56,0" stroke="#e6fbff" stroke-width="4" fill="none" opacity=".55" stroke-linecap="round"/>` +
    `<circle cx="810" cy="140" r="7" fill="#ffffff" opacity=".35"/>`;
  // drifting little bubbles in the sky
  for (const [x, y, r] of [[560, 120, 6], [600, 175, 4], [380, 150, 5], [120, 160, 7], [700, 90, 4]])
    b += `<circle cx="${x}" cy="${y}" r="${r}" fill="#dff6ff" fill-opacity=".18" stroke="#e8fbff" stroke-opacity=".55" stroke-width="1.5"/><circle cx="${x - r * 0.35}" cy="${y - r * 0.35}" r="${f(r * 0.25)}" fill="#fff" opacity=".7"/>`;
  return svg(960, 540, b, defs);
}

// ======================================================================
// FAR (1920×540, transparent, tileable) — distant horizon, y ≈ 150–300
// file x 860–1060 (stage 380–580) stays low so the hive pod at (480,150) reads cleanly.
// ======================================================================
const podDip = (x, depth = 26) => { const d = Math.abs(x - 960); return d < 160 ? depth * (0.5 + 0.5 * Math.cos(Math.PI * d / 160)) : 0; };
function farMeadow() {
  const rng = RNG(101);
  const h1 = wave(184, [[14, 3, 0.4], [7, 7, 1.9], [4, 13, 0.2]]);
  const h2 = wave(212, [[9, 4, 2.2], [6, 9, 0.7], [3, 17, 1.1]]);
  const H1 = x => h1(x) + podDip(x, 22), H2 = x => h2(x) + podDip(x, 6);
  let defs = lin('g1', [[0, '#a596d2'], [1, '#8d7fc0']], 0, 170, 0, 320, 'userSpaceOnUse') + lin('g2', [[0, '#b9a8dc'], [1, '#a090cc']], 0, 200, 0, 320, 'userSpaceOnUse');
  let b = ridgeS(H1, 330, 'url(#g1)', '#8475b6');
  // moon flowers on the back hills (stem + 5 round petals, softly glowing centre)
  const flower = (x, y, k, petal, core) => {
    let g = `<path d="M${f(x)},${f(y)} q${f(-2 * k)},${f(-7 * k)} 0,${f(-14 * k)}" stroke="#7b9fa0" stroke-width="${f(1.8 * k)}" fill="none" stroke-linecap="round"/>`;
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; g += `<circle cx="${f(x + Math.cos(a) * 3.2 * k)}" cy="${f(y - 14 * k + Math.sin(a) * 3.2 * k)}" r="${f(2.6 * k)}" fill="${petal}"/>`; }
    return g + `<circle cx="${f(x)}" cy="${f(y - 14 * k)}" r="${f(2 * k)}" fill="${core}"/>`;
  };
  for (let i = 0; i < 26; i++) {
    const x = rng.range(0, W); if (Math.abs(x - 960) < 140) continue;
    b += tile(x, 10, xx => flower(xx, H1(xx) + 4, rng.range(0.8, 1.1), '#d8f4ef', '#fff4c4'));
  }
  b += ridgeS(H2, 330, 'url(#g2)', '#9483c2');
  for (let i = 0; i < 22; i++) {
    const x = rng.range(0, W); if (Math.abs(x - 960) < 130) continue;
    b += tile(x, 12, xx => flower(xx, H2(xx) + 6, rng.range(1.1, 1.4), rng.pick(['#bfeee8', '#e6dcff', '#cfe9ff']), '#fff2c8'));
  }
  // soft round boulders on the ridge
  for (let i = 0; i < 9; i++) {
    const x = rng.range(0, W); if (Math.abs(x - 960) < 150) continue;
    const r = rng.range(7, 13);
    b += tile(x, r + 2, xx => `<ellipse cx="${f(xx)}" cy="${f(H2(xx) + r * 0.3)}" rx="${f(r)}" ry="${f(r * 0.7)}" fill="#a394cc" ${st('#8676b8', 2)}/>`);
  }
  return svg(W, 540, b, defs);
}
function farCrystal() {
  const rng = RNG(202);
  const h = wave(222, [[8, 3, 1.0], [5, 8, 2.1]]);
  let defs = lin('rk', [[0, '#5f7f98'], [1, '#4f6a88']], 0, 200, 0, 320, 'userSpaceOnUse') +
    lin('cA', [[0, '#9a86d8'], [1, '#6c6cb4']], 0, 0, 1, 0) + lin('cB', [[0, '#6fb8c4'], [1, '#4f8aa8']], 0, 0, 1, 0) +
    lin('cC', [[0, '#8698d8'], [1, '#5c6aa8']], 0, 0, 1, 0);
  // a crystal spire: tall hexagonal shard with a pointed top, two faces (lit left, shaded right)
  const spire = (x, yb, w, hgt, lean, fills) => {
    const tx = x + lean, ty = yb - hgt, sh = w * 0.22;
    const l = `M${f(x - w / 2)},${f(yb)} L${f(x - w / 2 + lean * 0.8)},${f(ty + w * 0.6)} L${f(tx)},${f(ty)} L${f(tx + sh * 0.2)},${f(ty + w * 0.7)} L${f(x + sh)},${f(yb)}Z`;
    const r = `M${f(x + sh)},${f(yb)} L${f(tx + sh * 0.2)},${f(ty + w * 0.7)} L${f(tx)},${f(ty)} L${f(x + w / 2 + lean * 0.8)},${f(ty + w * 0.6)} L${f(x + w / 2)},${f(yb)}Z`;
    return `<path d="${l}" fill="${fills[0]}"/><path d="${r}" fill="${fills[1]}"/>` +
      `<path d="M${f(x - w / 2)},${f(yb)} L${f(x - w / 2 + lean * 0.8)},${f(ty + w * 0.6)} L${f(tx)},${f(ty)} L${f(x + w / 2 + lean * 0.8)},${f(ty + w * 0.6)} L${f(x + w / 2)},${f(yb)}" fill="none" ${st(fills[2], 2.5)}/>` +
      `<path d="M${f(x - w * 0.3 + lean * 0.7)},${f(ty + w * 1.2)} L${f(x - w * 0.3 + lean * 0.3)},${f(yb - hgt * 0.35)}" stroke="#ffffff" stroke-opacity=".35" stroke-width="${f(Math.max(1.5, w * 0.08))}" stroke-linecap="round"/>`;
  };
  const sets = [['#9c8cd8', '#7470b8', '#5f5a9e'], ['#7fc0cc', '#5c94b0', '#4a7896'], ['#8c9ee0', '#6878b8', '#5462a0']];
  let back = '', front = '';
  // back row of slim spires (taller, hazier)
  for (let i = 0; i < 22; i++) {
    const x = (i + rng.range(-0.3, 0.3)) * W / 22, dd = Math.abs(x - 960);
    const hgt = dd < 170 ? rng.range(14, 26) : rng.range(36, 78), w = rng.range(14, 22), lean = rng.range(-6, 6), c = rng.pick(sets);
    back += tile(x, w + 8, xx => spire(xx, h(xx) + 8, w, hgt, lean, c));
  }
  // clusters in front (smaller, groups of 2–3)
  for (let i = 0; i < 12; i++) {
    const x0 = (i + rng.range(-0.25, 0.25)) * W / 12; if (Math.abs(x0 - 960) < 150) continue;
    const c = rng.pick(sets), n = rng.int(2, 3);
    for (let j = 0; j < n; j++) {
      const x = x0 + (j - (n - 1) / 2) * rng.range(12, 18), hgt = rng.range(22, 44) * (j === 1 ? 1.3 : 1), w = rng.range(12, 18), lean = (j - (n - 1) / 2) * 7;
      front += tile(x, w + 12, xx => spire(xx, h(xx) + 14, w, hgt, lean, [lite(c[0], 0.12), lite(c[1], 0.1), c[2]]));
    }
  }
  let b = `<g opacity=".78">${back}</g>`;
  b += ridgeS(h, 330, 'url(#rk)', '#47607c');
  b += front;
  return svg(W, 540, b, defs);
}
function farComet() {
  const rng = RNG(303);
  // icy ridges: two layers of rounded peaks with snow caps
  const hb = wave(178, [[16, 2, 0.3], [10, 5, 2.4], [6, 11, 1.2], [3, 23, 0.4]]);
  const hf = wave(206, [[10, 3, 1.4], [7, 7, 0.1], [4, 15, 2.6]]);
  const HB = x => hb(x) + podDip(x, 24), HF = x => hf(x) + podDip(x, 10);
  let defs = lin('ib', [[0, '#a2bfe6'], [1, '#7f9fd0']], 0, 150, 0, 300, 'userSpaceOnUse') +
    lin('if', [[0, '#c4daf2'], [1, '#9dbbe0']], 0, 190, 0, 300, 'userSpaceOnUse');
  let b = ridgeS(HB, 330, 'url(#ib)', '#7f9cc6', 2.5, 10);
  // snow caps on back ridge: offset band above, drawn as a lighter strip following the ridge
  let cap = `M0,${f(HB(0))}`;
  for (let x = 0; x <= W; x += 10) cap += `L${x},${f(HB(x) - 0.5)}`;
  for (let x = W; x >= 0; x -= 10) cap += `L${x},${f(HB(x) + 8 + 4 * Math.sin(TAU * 31 * x / W))}`;
  b += `<path d="${cap}Z" fill="#eef6fd" opacity=".85"/>`;
  b += ridgeS(HF, 330, 'url(#if)', '#8aa8d2', 2.5, 10);
  let cap2 = `M0,${f(HF(0))}`;
  for (let x = 0; x <= W; x += 10) cap2 += `L${x},${f(HF(x) - 0.5)}`;
  for (let x = W; x >= 0; x -= 10) cap2 += `L${x},${f(HF(x) + 6 + 3 * Math.sin(TAU * 41 * x / W + 1))}`;
  b += `<path d="${cap2}Z" fill="#f6fbff" opacity=".9"/>`;
  // ice spikes poking from the front ridge (rounded tips)
  for (let i = 0; i < 16; i++) {
    const x = rng.range(0, W); if (Math.abs(x - 960) < 150) continue;
    const hgt = rng.range(16, 30), w = rng.range(8, 13);
    b += tile(x, w + 2, xx => { const y = HF(xx) + 6; return `<path d="M${f(xx - w)},${f(y)} Q${f(xx - 2)},${f(y - hgt)} ${f(xx)},${f(y - hgt)} Q${f(xx + 2)},${f(y - hgt)} ${f(xx + w)},${f(y)}Z" fill="#e4f2fc" ${st('#93b6dc', 2)}/><path d="M${f(xx - w * 0.4)},${f(y - 3)} L${f(xx - 1)},${f(y - hgt * 0.8)}" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity=".8"/>`; });
  }
  return svg(W, 540, b, defs);
}
function farJelly() {
  const rng = RNG(404);
  const h = wave(228, [[7, 3, 0.8], [4, 9, 2.0]]);
  let defs = lin('gd', [[0, '#7a5c98'], [1, '#6a4e8a']], 0, 210, 0, 320, 'userSpaceOnUse') +
    rad('spot', [[0, '#d6fbff', 0.95], [1, '#9ce8f6', 0]]);
  // jelly mushroom: translucent dome on a soft stem, glowing dots, little drips
  const shroom = (x, yb, r, hgt, cap, dk, op) => {
    const cy = yb - hgt;
    let g = `<path d="M${f(x - r * 0.18)},${f(yb)} Q${f(x - r * 0.12)},${f(cy + r * 0.3)} ${f(x - r * 0.08)},${f(cy)} L${f(x + r * 0.08)},${f(cy)} Q${f(x + r * 0.12)},${f(cy + r * 0.3)} ${f(x + r * 0.18)},${f(yb)}Z" fill="${lite(dk, 0.25)}" opacity="${op}"/>`;
    g += `<path d="M${f(x - r)},${f(cy)} Q${f(x - r)},${f(cy - r * 0.95)} ${f(x)},${f(cy - r * 0.95)} Q${f(x + r)},${f(cy - r * 0.95)} ${f(x + r)},${f(cy)} Q${f(x + r * 0.7)},${f(cy + r * 0.22)} ${f(x + r * 0.45)},${f(cy + r * 0.06)} Q${f(x + r * 0.2)},${f(cy + r * 0.28)} ${f(x)},${f(cy + r * 0.08)} Q${f(x - r * 0.25)},${f(cy + r * 0.28)} ${f(x - r * 0.5)},${f(cy + r * 0.06)} Q${f(x - r * 0.75)},${f(cy + r * 0.22)} ${f(x - r)},${f(cy)}Z" fill="${cap}" fill-opacity="${op}" ${st(dk, 2.5)}/>`;
    g += `<path d="M${f(x - r * 0.62)},${f(cy - r * 0.35)} Q${f(x - r * 0.45)},${f(cy - r * 0.78)} ${f(x - r * 0.05)},${f(cy - r * 0.82)}" stroke="#ffffff" stroke-opacity=".45" stroke-width="${f(Math.max(2, r * 0.1))}" fill="none" stroke-linecap="round"/>`;
    for (const [dx, dy, s] of [[0.35, -0.45, 0.11], [-0.2, -0.3, 0.08], [0.6, -0.15, 0.07]])
      g += `<circle cx="${f(x + dx * r)}" cy="${f(cy + dy * r)}" r="${f(s * r * 2.2)}" fill="url(#spot)"/><circle cx="${f(x + dx * r)}" cy="${f(cy + dy * r)}" r="${f(s * r * 0.7)}" fill="#e8fdff"/>`;
    return g;
  };
  const cols = [['#c49ade', '#8c64b0'], ['#8ed0e6', '#5a8cb8'], ['#b0a2ec', '#7466b8'], ['#e2a6d6', '#a06aa8']];
  let back = '', front = '';
  for (let i = 0; i < 14; i++) {
    const x = (i + rng.range(-0.3, 0.3)) * W / 14, dd = Math.abs(x - 960), c = rng.pick(cols);
    const r = dd < 170 ? rng.range(14, 18) : rng.range(26, 42), hgt = dd < 170 ? rng.range(6, 12) : rng.range(26, 56);
    back += tile(x, r + 4, xx => shroom(xx, h(xx) + 6, r, hgt, c[0], c[1], 0.75));
  }
  for (let i = 0; i < 16; i++) {
    const x = rng.range(0, W); if (Math.abs(x - 960) < 140) continue;
    const c = rng.pick(cols), r = rng.range(12, 20), hgt = rng.range(10, 24);
    front += tile(x, r + 4, xx => shroom(xx, h(xx) + 16, r, hgt, lite(c[0], 0.1), c[1], 0.92));
  }
  let b = `<g opacity=".8">${back}</g>`;
  b += ridgeS(h, 330, 'url(#gd)', '#5c4280');
  b += front;
  return svg(W, 540, b, defs);
}

// ======================================================================
// FLOOR (1920×540, tileable; transparent above the horizon ~y 205–225)
// y 260–540 calm and low-contrast; the band y 380–540 is repeated below on tall screens (flat colour there).
// ======================================================================
function floorBase(o) {
  const h = wave(o.hz, o.waves);
  let defs = lin('gr', o.grad, 0, o.hz - 15, 0, 384, 'userSpaceOnUse') + (o.defs || '');
  let b = `<path d="${ridge(h, 541, 10)}" fill="url(#gr)"/>`;
  // horizon lip highlight
  let lip = '';
  for (let x = 0; x <= W; x += 10) lip += `${x ? 'L' : 'M'}${x},${f(h(x) + 1.5)}`;
  b += `<path d="${lip}" fill="none" stroke="${o.lip}" stroke-width="3" stroke-linecap="round" opacity=".8"/>`;
  return { h, defs, b };
}
// low-contrast craterlet (perspective: flatter + smaller near the horizon)
function craterlet(x, y, r, base, k = 1) {
  const ry = r * (0.28 + 0.12 * (y - 220) / 320);
  return `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(r)}" ry="${f(ry)}" fill="${dark(base, 0.12 * k)}"/>` +
    `<path d="M${f(x - r)},${f(y)} A${f(r)},${f(ry)} 0 0 0 ${f(x + r)},${f(y)}" fill="none" stroke="${lite(base, 0.3 * k)}" stroke-width="${f(Math.max(1.5, r * 0.12))}" stroke-linecap="round"/>` +
    `<path d="M${f(x - r * 0.9)},${f(y - ry * 0.2)} A${f(r * 0.95)},${f(ry * 0.9)} 0 0 1 ${f(x + r * 0.9)},${f(y - ry * 0.2)}" fill="none" stroke="${dark(base, 0.2 * k)}" stroke-width="${f(Math.max(1.2, r * 0.08))}" stroke-linecap="round" opacity=".7"/>`;
}
// scatter that keeps whole items inside one repeat band (avoid y 380 and 540 cuts)
function scatter(rng, n, fn, yMin = 232, rmax = 30) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const x = rng.range(0, W), y = rng.range(yMin, 528), sc = 0.45 + 0.55 * (y - 220) / 320;
    const r = fn.r(rng) * sc;
    if (Math.abs(y - 380) < r * 0.6 + 3 || y + r * 0.6 > 538) continue;
    s += tile(x, r + 4, xx => fn.d(xx, y, r, rng));
  }
  return s;
}
function floorMeadow() {
  const rng = RNG(111);
  const B = floorBase({ hz: 216, waves: [[4, 2, 0.5], [2.5, 5, 1.7]], grad: [[0, '#c8bfd6'], [0.4, '#d3c8bd'], [1, '#d6cbb4']], lip: '#ece4f2' });
  let b = B.b;
  // big soft dust patches (very low contrast)
  b += scatter(rng, 18, { r: r => r.range(60, 110), d: (x, y, r) => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(r)}" ry="${f(r * 0.28)}" fill="#c9bccd" opacity=".35"/>` });
  b += scatter(rng, 26, { r: r => r.range(14, 34), d: (x, y, r) => craterlet(x, y, r, '#d4c9b6') }, 236);
  // tiny pebbles and speckles
  b += scatter(rng, 70, { r: r => r.range(2, 5), d: (x, y, r) => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(r)}" ry="${f(r * 0.6)}" fill="#b6a9b8" opacity=".7"/>` });
  // a few little moon-flower sprouts (pale teal)
  b += scatter(rng, 18, { r: r => r.range(6, 9), d: (x, y, r) => `<path d="M${f(x)},${f(y)} q${f(-r * 0.3)},${f(-r * 0.8)} 0,${f(-r * 1.4)}" stroke="#93b8aa" stroke-width="1.8" fill="none" stroke-linecap="round"/><circle cx="${f(x)}" cy="${f(y - r * 1.5)}" r="${f(r * 0.35)}" fill="#c4ece4"/><circle cx="${f(x)}" cy="${f(y - r * 1.5)}" r="${f(r * 0.15)}" fill="#fff6d8"/>` }, 240);
  return svg(W, 540, b, B.defs);
}
function floorCrystal() {
  const rng = RNG(222);
  const B = floorBase({ hz: 220, waves: [[5, 3, 1.1], [2, 7, 0.2]], grad: [[0, '#6f8aa6'], [0.35, '#7896aa'], [1, '#7d9fae']], lip: '#a9c4d4' });
  let b = B.b;
  // rock strata: soft bands following the ground (very subtle)
  for (const [y, op] of [[248, 0.28], [282, 0.2], [326, 0.16]]) {
    const hh = wave(y, [[3, 4, y], [2, 9, y * 0.3]]);
    let d = ''; for (let x = 0; x <= W; x += 16) d += `${x ? 'L' : 'M'}${x},${f(hh(x))}`;
    b += `<path d="${d}" stroke="#93b4c2" stroke-width="3" fill="none" opacity="${op}" stroke-linecap="round"/>`;
  }
  b += scatter(rng, 16, { r: r => r.range(60, 110), d: (x, y, r) => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(r)}" ry="${f(r * 0.26)}" fill="#6f90a2" opacity=".35"/>` });
  // small crystal sprigs poking from the ground (low, muted)
  const sprig = (x, y, r, rng) => {
    const c = rng.pick([['#a796da', '#8a7cc4'], ['#8cc6d0', '#6ea6b8']]);
    let g = '';
    for (const [dx, hh, lean] of [[-r * 0.45, r * 1.1, -r * 0.35], [0, r * 1.7, 0], [r * 0.45, r * 1.0, r * 0.35]])
      g += `<path d="M${f(x + dx - r * 0.22)},${f(y)} L${f(x + dx + lean - r * 0.12)},${f(y - hh + r * 0.25)} L${f(x + dx + lean)},${f(y - hh)} L${f(x + dx + lean + r * 0.12)},${f(y - hh + r * 0.25)} L${f(x + dx + r * 0.22)},${f(y)}Z" fill="${c[0]}" ${st(c[1], 1.6)} opacity=".85"/>`;
    return g + `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(r * 0.8)}" ry="${f(r * 0.2)}" fill="#5f7f92" opacity=".5"/>`;
  };
  b += scatter(rng, 22, { r: r => r.range(7, 12), d: sprig }, 240);
  b += scatter(rng, 70, { r: r => r.range(2, 5), d: (x, y, r) => `<path d="M${f(x - r)},${f(y)} L${f(x)},${f(y - r * 0.8)} L${f(x + r)},${f(y)} L${f(x)},${f(y + r * 0.5)}Z" fill="#6a8a9e" opacity=".7"/>` });
  return svg(W, 540, b, B.defs);
}
function floorComet() {
  const rng = RNG(333);
  const B = floorBase({ hz: 214, waves: [[4, 2, 2.0], [3, 6, 0.9]], grad: [[0, '#b4cce6'], [0.35, '#c8dbee'], [1, '#cfdfee']], lip: '#ffffff' });
  let b = B.b;
  // wind-swept snow drifts: long soft blue shadows + white tops (low contrast)
  b += scatter(rng, 20, { r: r => r.range(70, 130), d: (x, y, r) => `<path d="M${f(x - r)},${f(y)} Q${f(x - r * 0.2)},${f(y - r * 0.16)} ${f(x + r)},${f(y)} Q${f(x)},${f(y + r * 0.06)} ${f(x - r)},${f(y)}Z" fill="#c5d9ec" opacity=".55"/><path d="M${f(x - r * 0.9)},${f(y - 1)} Q${f(x - r * 0.2)},${f(y - r * 0.15)} ${f(x + r * 0.7)},${f(y - r * 0.03)}" stroke="#f8fcff" stroke-width="2.5" fill="none" stroke-linecap="round" opacity=".8"/>` });
  // frozen puddles (pale ice sheens)
  b += scatter(rng, 9, { r: r => r.range(30, 55), d: (x, y, r) => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(r)}" ry="${f(r * 0.24)}" fill="#cde4f6" ${st('#b5cfe8', 1.6)}/><path d="M${f(x - r * 0.5)},${f(y - r * 0.05)} l${f(r * 0.3)},0 M${f(x + r * 0.1)},${f(y + r * 0.06)} l${f(r * 0.2)},0" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/>` }, 246);
  b += scatter(rng, 60, { r: r => r.range(2, 4), d: (x, y, r) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 0.6)}" fill="#ffffff" opacity=".9"/>` });
  b += scatter(rng, 40, { r: r => r.range(2, 5), d: (x, y, r) => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(r)}" ry="${f(r * 0.5)}" fill="#b4cbe2" opacity=".8"/>` });
  return svg(W, 540, b, B.defs);
}
function floorJelly() {
  const rng = RNG(444);
  const B = floorBase({ hz: 222, waves: [[5, 3, 0.3], [3, 8, 1.4]], grad: [[0, '#8a6ea8'], [0.35, '#9174a4'], [1, '#94769f']], lip: '#c7a8d8',
    defs: rad('gl', [[0, '#b6f0fa', 0.7], [0.5, '#9ce0f0', 0.25], [1, '#9ce0f0', 0]]) });
  let b = B.b;
  // wobbly jelly puddles (slightly lighter, glossy edge)
  b += scatter(rng, 16, { r: r => r.range(44, 90), d: (x, y, r) => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(r)}" ry="${f(r * 0.24)}" fill="#a184ae" opacity=".55"/><path d="M${f(x - r * 0.7)},${f(y - r * 0.12)} Q${f(x - r * 0.2)},${f(y - r * 0.22)} ${f(x + r * 0.3)},${f(y - r * 0.17)}" stroke="#c6aad2" stroke-width="2.2" fill="none" stroke-linecap="round" opacity=".7"/>` });
  // glowing spots (soft aqua dots with a halo)
  b += scatter(rng, 34, { r: r => r.range(4, 8), d: (x, y, r) => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(r * 2.4)}" ry="${f(r * 1.1)}" fill="url(#gl)"/><ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(r * 0.5)}" ry="${f(r * 0.3)}" fill="#d8faff" opacity=".85"/>` });
  // tiny jelly nubs
  b += scatter(rng, 26, { r: r => r.range(5, 9), d: (x, y, r) => `<path d="M${f(x - r)},${f(y)} Q${f(x - r)},${f(y - r * 1.2)} ${f(x)},${f(y - r * 1.2)} Q${f(x + r)},${f(y - r * 1.2)} ${f(x + r)},${f(y)}Z" fill="#a98ac0" ${st('#7c5f96', 1.5)}/><circle cx="${f(x - r * 0.35)}" cy="${f(y - r * 0.7)}" r="${f(r * 0.2)}" fill="#e6d4f0" opacity=".8"/>` }, 238);
  b += scatter(rng, 50, { r: r => r.range(2, 4), d: (x, y, r) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 0.55)}" fill="#7f6290" opacity=".7"/>` });
  return svg(W, 540, b, B.defs);
}

// ======================================================================
// NEAR (960×540 edge frame; keep x 120–840, y 70–540 clear except the edges)
// render.js splits the frame into quarters that hug the screen corners and stretches the middle row (y≈270)
// to bridge tall screens: so pieces sit in the four corners/edges and anything crossing y 270 is a vertical stalk.
// ======================================================================
function rock(x, y, rx, ry, fill, line, rng, hi = '#ffffff') {
  return `<path d="${blob(x, y, rx, ry, rng, 8, 0.12)}" fill="${fill}" ${st(line, 3)}/>` +
    `<path d="${blob(x + rx * 0.12, y + ry * 0.25, rx * 0.75, ry * 0.55, rng, 7, 0.1)}" fill="${dark(fill, 0.14)}"/>` +
    `<ellipse cx="${f(x - rx * 0.35)}" cy="${f(y - ry * 0.45)}" rx="${f(rx * 0.25)}" ry="${f(ry * 0.14)}" fill="${hi}" opacity=".45"/>`;
}
function nearMeadow() {
  const rng = RNG(121);
  let defs = rad('fg', [[0, '#fff6d0', 0.8], [1, '#c8f2ea', 0]]);
  let b = '';
  const flower = (x, y, len, bend, k, petal) => {
    let g = `<path d="M${f(x)},${f(y)} Q${f(x + bend)},${f(y - len * 0.5)} ${f(x + bend * 0.6)},${f(y - len)}" stroke="#6f9a90" stroke-width="${f(3.5 * k)}" fill="none" stroke-linecap="round"/>`;
    g += `<path d="M${f(x + bend * 0.4)},${f(y - len * 0.45)} q${f(10 * k)},${f(-10 * k)} ${f(20 * k)},${f(-6 * k)} q${f(-8 * k)},${f(8 * k)} ${f(-20 * k)},${f(6 * k)}Z" fill="#8fbcae" ${st('#6f9a90', 2)}/>`;
    const cx = x + bend * 0.6, cy = y - len;
    g += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(20 * k)}" fill="url(#fg)"/>`;
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3; g += `<ellipse cx="${f(cx + Math.cos(a) * 8 * k)}" cy="${f(cy + Math.sin(a) * 8 * k)}" rx="${f(6 * k)}" ry="${f(5 * k)}" fill="${petal}" ${st(dark(petal, 0.3), 2)}/>`; }
    return g + `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(5 * k)}" fill="#fff1c0" ${st('#d6c08c', 1.6)}/>`;
  };
  // left: tall flowers along the edge, boulders in the corner
  b += flower(26, 540, 215, 18, 1.1, '#cdeee8') + flower(66, 540, 150, -10, 0.95, '#e2d8fa') + flower(12, 540, 95, 14, 0.8, '#d2e8ff');
  b += rock(46, 520, 62, 34, '#a99cc6', '#7d6f9e', rng) + rock(110, 532, 34, 20, '#b5a9cf', '#8274a6', rng);
  b += `<circle cx="80" cy="512" r="7" fill="#8f82b2"/><circle cx="24" cy="500" r="5" fill="#9284b6"/>`;
  // right
  b += flower(934, 540, 205, -16, 1.05, '#e2d8fa') + flower(898, 540, 130, 10, 0.9, '#cdeee8');
  b += rock(916, 524, 58, 32, '#a99cc6', '#7d6f9e', rng) + rock(854, 534, 30, 16, '#b5a9cf', '#8274a6', rng);
  // top corners: a couple of hanging little stars (tiny, kept off the HUD pills)
  return svg(960, 540, b, defs);
}
function crystalCluster(x, y, k, rng, sets, n = 4, spread = 1) {
  let g = '';
  const shards = [];
  for (let i = 0; i < n; i++) shards.push({ dx: (i - (n - 1) / 2) * 16 * k * spread + rng.range(-4, 4) * k, h: rng.range(40, 90) * k * (i === Math.floor(n / 2) ? 1.35 : 1), w: rng.range(16, 24) * k, lean: (i - (n - 1) / 2) * rng.range(6, 12) * k, c: rng.pick(sets) });
  shards.sort((a, b) => a.h - b.h).reverse();
  for (const s of shards) {
    const bx = x + s.dx, tx = bx + s.lean, ty = y - s.h, w = s.w;
    g += `<path d="M${f(bx - w / 2)},${f(y)} L${f(tx - w / 2)},${f(ty + w * 0.5)} L${f(tx)},${f(ty)} L${f(tx + w / 2)},${f(ty + w * 0.5)} L${f(bx + w / 2)},${f(y)}Z" fill="${s.c[0]}" ${st(s.c[2], 3)}/>` +
      `<path d="M${f(bx + w * 0.1)},${f(y)} L${f(tx + w * 0.1)},${f(ty + w * 0.5)} L${f(tx)},${f(ty)} L${f(tx + w / 2)},${f(ty + w * 0.5)} L${f(bx + w / 2)},${f(y)}Z" fill="${s.c[1]}"/>` +
      `<path d="M${f(bx - w / 2)},${f(y)} L${f(tx - w / 2)},${f(ty + w * 0.5)} L${f(tx)},${f(ty)} L${f(tx + w / 2)},${f(ty + w * 0.5)} L${f(bx + w / 2)},${f(y)}" fill="none" ${st(s.c[2], 3)}/>` +
      `<path d="M${f(bx - w * 0.22)},${f(y - s.h * 0.15)} L${f(tx - w * 0.22)},${f(ty + w * 0.75)}" stroke="#ffffff" stroke-opacity=".55" stroke-width="${f(3 * k)}" stroke-linecap="round"/>`;
  }
  return g;
}
function nearCrystal() {
  const rng = RNG(222);
  const sets = [['#b9a6ec', '#9483d2', '#6a5ca6'], ['#94d4dc', '#6eb0c4', '#4a8296'], ['#a8b6ee', '#8090d0', '#5a66a8']];
  let defs = rad('cg', [[0, '#d6c8ff', 0.5], [1, '#d6c8ff', 0]]);
  let b = '';
  b += `<ellipse cx="50" cy="470" rx="90" ry="70" fill="url(#cg)"/><ellipse cx="915" cy="480" rx="80" ry="60" fill="url(#cg)"/>`;
  // tall shards up the left edge (cross y 270 as straight-ish columns), big cluster in the corner
  b += crystalCluster(18, 540, 1.9, rng, sets, 2, 0.9);
  b += rock(60, 530, 72, 26, '#6f8fa2', '#4a667c', rng);
  b += crystalCluster(58, 522, 1.0, rng, sets, 4) + crystalCluster(104, 540, 0.5, rng, sets, 3);
  b += crystalCluster(942, 540, 1.7, rng, sets, 2, 0.9);
  b += rock(905, 532, 66, 24, '#6f8fa2', '#4a667c', rng);
  b += crystalCluster(902, 524, 0.95, rng, sets, 4) + crystalCluster(860, 540, 0.5, rng, sets, 3);
  return svg(960, 540, b, defs);
}
function nearComet() {
  const rng = RNG(323);
  let b = '';
  const chunk = (x, y, w, h, tilt) => {
    const p = [[-w * 0.5, 0], [-w * 0.45, -h * 0.7], [-w * 0.1, -h], [w * 0.35, -h * 0.85], [w * 0.5, -h * 0.2], [w * 0.4, 0]];
    const rot = (dx, dy) => { const c = Math.cos(tilt), s = Math.sin(tilt); return [x + dx * c - dy * s, y + dx * s + dy * c]; };
    const P = p.map(([dx, dy]) => rot(dx, dy));
    // rounded polygon
    let d = '';
    for (let i = 0; i < P.length; i++) {
      const a = P[i], q = P[(i + 1) % P.length], m = [(a[0] + q[0]) / 2, (a[1] + q[1]) / 2];
      if (!i) { const z = P[P.length - 1]; d += `M${f((z[0] + a[0]) / 2)},${f((z[1] + a[1]) / 2)}`; }
      d += `Q${f(a[0])},${f(a[1])} ${f(m[0])},${f(m[1])}`;
    }
    const c = rot(-w * 0.05, -h * 0.5), t = rot(-w * 0.1, -h * 0.95);
    return `<path d="${d}Z" fill="#cfe6f8" ${st('#86a8d0', 3)}/>` +
      `<path d="M${f(c[0])},${f(c[1])} L${f(P[3][0])},${f(P[3][1])} L${f(P[4][0])},${f(P[4][1])} L${f(P[5][0])},${f(P[5][1])}Z" fill="#a9c8ea" opacity=".75"/>` +
      `<path d="M${f(P[1][0] + 6)},${f(P[1][1] + 4)} L${f(t[0])},${f(t[1] + 6)}" stroke="#ffffff" stroke-width="4" stroke-linecap="round" opacity=".85"/>`;
  };
  const snow = (x, y, rx, ry) => `<path d="M${f(x - rx)},${f(y + 2)} Q${f(x - rx * 0.9)},${f(y - ry)} ${f(x - rx * 0.3)},${f(y - ry)} Q${f(x)},${f(y - ry * 1.3)} ${f(x + rx * 0.4)},${f(y - ry * 0.9)} Q${f(x + rx)},${f(y - ry * 0.8)} ${f(x + rx)},${f(y + 2)}Z" fill="#f4f9fe" ${st('#a8c4e2', 3)}/>` +
    `<path d="M${f(x - rx * 0.6)},${f(y - ry * 0.55)} q${f(rx * 0.2)},${f(-ry * 0.25)} ${f(rx * 0.45)},${f(-ry * 0.3)}" stroke="#ffffff" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  // left: a tall icicle pillar up the edge + chunks + snow mound
  b += `<path d="M0,540 L0,316 Q14,306 26,320 Q36,350 40,400 Q46,470 58,540Z" fill="#d6eaf9" ${st('#8fb0d6', 3)}/><path d="M12,334 Q22,380 26,460" stroke="#ffffff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".8"/>`;
  b += chunk(70, 520, 70, 64, -0.15) + chunk(24, 532, 50, 40, 0.2);
  b += snow(70, 540, 86, 22) + snow(140, 542, 30, 10);
  // right
  b += `<path d="M960,540 L960,330 Q946,320 934,334 Q926,370 922,420 Q916,480 904,540Z" fill="#d6eaf9" ${st('#8fb0d6', 3)}/><path d="M948,350 Q940,400 936,470" stroke="#ffffff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".8"/>`;
  b += chunk(890, 522, 66, 58, 0.18) + chunk(940, 530, 44, 36, -0.2);
  b += snow(892, 540, 84, 20) + snow(822, 542, 28, 9);
  // sparkles on the ice
  for (const [x, y, r] of [[60, 470, 7], [902, 476, 6], [30, 360, 5], [936, 380, 5]]) b += `<path d="${twinkle(x, y, r)}" fill="#ffffff"/>`;
  return svg(960, 540, b);
}
function nearJelly() {
  const rng = RNG(424);
  let defs = rad('jg', [[0, '#c8f6ff', 0.75], [0.5, '#8fe0f2', 0.3], [1, '#8fe0f2', 0]]) +
    rad('pg', [[0, '#f0c8ff', 0.6], [1, '#f0c8ff', 0]]);
  let b = '';
  // glowing jelly plant: wavy stalk with round translucent bulbs
  const plant = (x, y, len, sway, k, bulb, line) => {
    let g = '', d = `M${f(x)},${f(y)}`, px = x, py = y;
    const pts = [];
    for (let i = 1; i <= 8; i++) { const t = i / 8, nx = x + Math.sin(t * 3.2) * sway * t, ny = y - len * t; d += `Q${f((px + nx) / 2 + sway * 0.2)},${f((py + ny) / 2)} ${f(nx)},${f(ny)}`; px = nx; py = ny; pts.push([nx, ny, t]); }
    g += `<path d="${d}" stroke="${line}" stroke-width="${f(6 * k)}" fill="none" stroke-linecap="round"/><path d="${d}" stroke="${lite(bulb, 0.2)}" stroke-width="${f(2.5 * k)}" fill="none" stroke-linecap="round" opacity=".8"/>`;
    for (const [bx, by, t] of pts) if (t > 0.3 && Math.round(t * 8) % 2 === 0) {
      const side = Math.round(t * 8) % 4 === 0 ? 1 : -1, r = (9 + 6 * (1 - t)) * k, cx = bx + side * r * 1.3, cy = by;
      g += `<path d="M${f(bx)},${f(by + 4)} Q${f(bx + side * r * 0.6)},${f(by + 6)} ${f(cx)},${f(cy + r * 0.5)}" stroke="${line}" stroke-width="${f(3 * k)}" fill="none" stroke-linecap="round"/>`;
      g += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r * 2)}" fill="url(#jg)"/><circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${bulb}" fill-opacity=".85" ${st(line, 2.5)}/><circle cx="${f(cx - r * 0.35)}" cy="${f(cy - r * 0.35)}" r="${f(r * 0.28)}" fill="#ffffff" opacity=".8"/>`;
    }
    const top = pts[pts.length - 1], R = 16 * k;
    g += `<circle cx="${f(top[0])}" cy="${f(top[1])}" r="${f(R * 2.2)}" fill="url(#jg)"/><path d="M${f(top[0] - R)},${f(top[1] + R * 0.3)} Q${f(top[0] - R)},${f(top[1] - R)} ${f(top[0])},${f(top[1] - R)} Q${f(top[0] + R)},${f(top[1] - R)} ${f(top[0] + R)},${f(top[1] + R * 0.3)} Q${f(top[0])},${f(top[1] + R * 0.7)} ${f(top[0] - R)},${f(top[1] + R * 0.3)}Z" fill="${bulb}" fill-opacity=".9" ${st(line, 3)}/>` +
      `<path d="M${f(top[0] - R * 0.55)},${f(top[1] - R * 0.2)} q${f(R * 0.3)},${f(-R * 0.5)} ${f(R * 0.7)},${f(-R * 0.55)}" stroke="#ffffff" stroke-width="${f(3 * k)}" fill="none" stroke-linecap="round" opacity=".75"/>`;
    return g;
  };
  b += plant(22, 545, 225, 22, 1.1, '#9fe4f4', '#4f88aa') + plant(70, 545, 150, -16, 0.9, '#d4b8f2', '#7a5ca8') + plant(98, 545, 80, 8, 0.65, '#9fe4f4', '#4f88aa');
  b += `<ellipse cx="60" cy="540" rx="90" ry="22" fill="#7a5c92" ${st('#5c4278', 3)}/>`;
  b += plant(940, 545, 215, -20, 1.05, '#d4b8f2', '#7a5ca8') + plant(896, 545, 135, 14, 0.9, '#9fe4f4', '#4f88aa') + plant(866, 545, 72, -8, 0.6, '#d4b8f2', '#7a5ca8');
  b += `<ellipse cx="904" cy="540" rx="90" ry="22" fill="#7a5c92" ${st('#5c4278', 3)}/>`;
  for (const [x, y, r] of [[40, 520, 6], [120, 528, 4], [880, 524, 6], [930, 530, 4]]) b += `<circle cx="${x}" cy="${y}" r="${r}" fill="#c8f6ff" opacity=".8"/>`;
  return svg(960, 540, b, defs);
}

// ======================================================================
// BURROWS (170×90, anchor rim centre (85,45)) — craters
// The critter is clipped at y < 49 (by + 4s); the opening's front lip reaches y ≈ 50 at the centre,
// so the front rim always hides the clip line. Opening: ellipse (85,40) rx 66 ry 10. Outer rim: (85,42) rx 82 ry 28.
// ======================================================================
const OPEN = { cx: 85, cy: 40, rx: 66, ry: 10 }, OUT = { cx: 85, cy: 42, rx: 82, ry: 28 };
const backRimD = `M${OUT.cx - OUT.rx},${OUT.cy} A${OUT.rx},${OUT.ry} 0 0 1 ${OUT.cx + OUT.rx},${OUT.cy} L${OPEN.cx + OPEN.rx},${OPEN.cy} A${OPEN.rx},${OPEN.ry} 0 0 0 ${OPEN.cx - OPEN.rx},${OPEN.cy}Z`;
const frontRimD = `M${OUT.cx - OUT.rx},${OUT.cy} A${OUT.rx},${OUT.ry} 0 0 0 ${OUT.cx + OUT.rx},${OUT.cy} L${OPEN.cx + OPEN.rx},${OPEN.cy} A${OPEN.rx},${OPEN.ry} 0 0 1 ${OPEN.cx - OPEN.rx},${OPEN.cy}Z`;
const openD = `M${OPEN.cx - OPEN.rx},${OPEN.cy} A${OPEN.rx},${OPEN.ry} 0 0 1 ${OPEN.cx + OPEN.rx},${OPEN.cy} A${OPEN.rx},${OPEN.ry} 0 0 1 ${OPEN.cx - OPEN.rx},${OPEN.cy}Z`;
function burrowPair(o) {
  // back: soft ground shadow, back rim, the dark opening with a lit far inner wall
  let defs = lin('hole', [[0, o.in1], [1, o.in2]]) + lin('rimB', [[0, lite(o.rim, 0.18)], [1, o.rim]]) + lin('rimF', [[0, o.rim], [1, dark(o.rim, 0.12)]]) + (o.defs || '');
  let back = `<ellipse cx="85" cy="50" rx="84" ry="30" fill="${o.shadow}" opacity="${o.shadowOp || 0.35}"/>`;
  back += (o.backExtra || '');
  back += `<path d="${backRimD}" fill="url(#rimB)" ${st(o.line, 3)}/>`;
  back += `<path d="${openD}" fill="url(#hole)" ${st(o.line, 3)}/>`;
  back += `<path d="M${OPEN.cx - OPEN.rx + 6},${OPEN.cy - 1} A${OPEN.rx - 6},${OPEN.ry - 3} 0 0 1 ${OPEN.cx + OPEN.rx - 6},${OPEN.cy - 1} A${OPEN.rx - 6},${OPEN.ry - 6} 0 0 0 ${OPEN.cx - OPEN.rx + 6},${OPEN.cy - 1}Z" fill="${o.wall}" opacity=".9"/>`;
  back += `<path d="M${OUT.cx - 60},${OUT.cy - 19} Q85,${OUT.cy - 27} ${OUT.cx + 40},${OUT.cy - 21}" stroke="${o.hi}" stroke-width="3.5" fill="none" stroke-linecap="round" opacity=".7"/>`;
  back += (o.backTop || '');
  // front: front rim + a highlight along the lip + a small detail
  let front = `<path d="${frontRimD}" fill="url(#rimF)" ${st(o.line, 3)}/>`;
  front += `<path d="M${OPEN.cx - OPEN.rx + 10},${OPEN.cy + 5} A${OPEN.rx - 8},${OPEN.ry} 0 0 0 ${OPEN.cx + OPEN.rx - 22},${OPEN.cy + 7}" stroke="${o.hi}" stroke-width="3" fill="none" stroke-linecap="round" opacity=".75"/>`;
  front += `<path d="M${OUT.cx - 66},${OUT.cy + 12} Q85,${OUT.cy + 30} ${OUT.cx + 66},${OUT.cy + 12}" stroke="${dark(o.rim, 0.2)}" stroke-width="3" fill="none" stroke-linecap="round" opacity=".45"/>`;
  front += (o.frontExtra || '');
  return { back: svg(170, 90, back, defs), front: svg(170, 90, front, defs) };
}
function burrowMeadow() {
  return burrowPair({ rim: '#b9add2', line: '#7b6f9c', hi: '#ece6f8', shadow: '#8a7aa0', in1: '#4c4472', in2: '#3a3460', wall: '#6e6496',
    frontExtra: `<ellipse cx="40" cy="62" rx="5" ry="2.4" fill="#9a8ebc"/><ellipse cx="118" cy="64" rx="7" ry="3" fill="#9a8ebc"/><ellipse cx="136" cy="56" rx="3.5" ry="1.8" fill="#9a8ebc"/>` +
      `<path d="${blob(150, 64, 9, 6, RNG(7), 7, 0.15)}" fill="#a99dc8" ${st('#7b6f9c', 2.5)}/><ellipse cx="147" cy="61" rx="3" ry="1.5" fill="#fff" opacity=".5"/>` +
      `<path d="M22,62 q-1,-8 1,-13" stroke="#7aa89a" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="23" cy="48" r="3.6" fill="#cdeee8" stroke="#7aa89a" stroke-width="1.5"/><circle cx="23" cy="48" r="1.4" fill="#fff4c8"/>`,
    backTop: `<ellipse cx="40" cy="25" rx="4" ry="1.8" fill="#9a8ebc"/><ellipse cx="128" cy="24" rx="5" ry="2" fill="#9a8ebc"/>` });
}
function burrowCrystal() {
  const tip = (x, y, h, w, lean, c) => `<path d="M${f(x - w / 2)},${f(y)} L${f(x + lean - w * 0.15)},${f(y - h + w * 0.4)} L${f(x + lean)},${f(y - h)} L${f(x + lean + w * 0.15)},${f(y - h + w * 0.4)} L${f(x + w / 2)},${f(y)}Z" fill="${c[0]}" ${st(c[2], 2.5)}/><path d="M${f(x + w * 0.08)},${f(y - 1)} L${f(x + lean + w * 0.08)},${f(y - h + w * 0.45)}" stroke="#ffffff" stroke-width="2" stroke-opacity=".6" stroke-linecap="round"/>`;
  const V = ['#c4b0f4', '#9a86da', '#6a5ca6'], T = ['#a6e2e8', '#76b8c8', '#4a8296'];
  let backTop = tip(28, 34, 16, 11, -4, V) + tip(42, 26, 22, 12, -2, T) + tip(130, 25, 20, 12, 3, V) + tip(146, 33, 13, 10, 4, T) + tip(86, 16, 12, 9, 0, V);
  // violet geode band inside the opening's far wall
  return burrowPair({ rim: '#86a6b4', line: '#4d6a7e', hi: '#c6dde6', shadow: '#4f6a80', in1: '#4a3f80', in2: '#30305e', wall: '#8f78d0',
    backTop,
    frontExtra: `<path d="M${OPEN.cx - OPEN.rx + 4},${OPEN.cy + 2} A${OPEN.rx - 4},${OPEN.ry - 1} 0 0 0 ${OPEN.cx + OPEN.rx - 4},${OPEN.cy + 2}" stroke="#a98ee6" stroke-width="3" fill="none" stroke-linecap="round" opacity=".9"/>` +
      tip(20, 60, 18, 12, -5, V) + tip(31, 64, 11, 9, -2, T) + tip(150, 60, 16, 11, 5, T) + tip(140, 66, 10, 8, 2, V) },
  );
}
function burrowComet() {
  const icicle = (x, y, l) => `<path d="M${f(x - 4)},${f(y)} Q${f(x)},${f(y + l)} ${f(x)},${f(y + l)} Q${f(x)},${f(y + l)} ${f(x + 4)},${f(y)}Z" fill="#e8f4fd" ${st('#6a8cba', 2)}/>`;
  return burrowPair({ rim: '#e2effa', line: '#6a8cba', hi: '#ffffff', shadow: '#7f9fcc', shadowOp: 0.5, in1: '#5a80b8', in2: '#3c5a92', wall: '#8fb8e4',
    backExtra: '',
    backTop: `<path d="M18,34 Q30,16 54,17 Q66,10 84,13 Q106,9 120,16 Q144,16 154,34" fill="none" stroke="#ffffff" stroke-width="4" stroke-linecap="round" opacity=".9"/>`,
    frontExtra: icicle(40, 62, 8) + icicle(56, 66, 6) + icicle(112, 66, 7) +
      `<path d="M138,64 Q140,52 150,52 Q160,52 160,62Z" fill="#f6fbff" ${st('#7f9fc8', 2.5)}/>` +
      `<path d="M14,58 L20,46 L28,56Z" fill="#cfe6f8" ${st('#7f9fc8', 2)}/>` +
      `<path d="${twinkle(150, 46, 4.5)}" fill="#ffffff"/>` });
}
function burrowJelly() {
  let defs = rad('jgl', [[0.55, '#9ce8f8', 0.55], [0.8, '#9ce8f8', 0.18], [1, '#9ce8f8', 0]]);
  const drop = (x, y, r) => `<path d="M${f(x)},${f(y - r * 1.6)} Q${f(x + r)},${f(y - r * 0.2)} ${f(x + r)},${f(y)} A${f(r)},${f(r)} 0 0 1 ${f(x - r)},${f(y)} Q${f(x - r)},${f(y - r * 0.2)} ${f(x)},${f(y - r * 1.6)}Z" fill="#a8e6f6" fill-opacity=".9" ${st('#4f88aa', 2)}/><circle cx="${f(x - r * 0.35)}" cy="${f(y - r * 0.2)}" r="${f(r * 0.28)}" fill="#fff" opacity=".85"/>`;
  return burrowPair({ rim: '#9fdcf0', line: '#4f88aa', hi: '#e6fbff', shadow: '#5c4278', in1: '#5a3f86', in2: '#3e2c66', wall: '#8a6cc4', defs,
    backExtra: `<ellipse cx="85" cy="44" rx="85" ry="44" fill="url(#jgl)"/>`,
    backTop: `<circle cx="34" cy="26" r="2.5" fill="#ffffff" opacity=".8"/><circle cx="120" cy="22" r="3" fill="#ffffff" opacity=".7"/><circle cx="138" cy="30" r="1.8" fill="#ffffff" opacity=".8"/>`,
    frontExtra: drop(30, 64, 5) + drop(138, 64, 6) + drop(152, 56, 3.5) +
      `<circle cx="64" cy="64" r="2.5" fill="#ffffff" opacity=".7"/><circle cx="106" cy="66" r="2" fill="#ffffff" opacity=".7"/>` });
}

// ======================================================================
// PARTICLES
// ======================================================================
function particles() {
  const P = {};
  P.stardust = svg(24, 24, `<circle cx="12" cy="12" r="11" fill="url(#g)"/><path d="${twinkle(12, 12, 8, 0.22)}" fill="#fff8e6"/><circle cx="12" cy="12" r="2.4" fill="#ffffff"/>`,
    rad('g', [[0, '#fff3c8', 0.75], [1, '#d6c8ff', 0]]));
  P.shooting = svg(96, 24, `<path d="M4,12 Q50,7 84,9.5 L84,14.5 Q50,17 4,12Z" fill="url(#t)"/><circle cx="84" cy="12" r="10" fill="url(#h)"/><path d="${twinkle(84, 12, 8, 0.2)}" fill="#ffffff"/><circle cx="84" cy="12" r="3" fill="#ffffff"/>`,
    lin('t', [[0, '#bfe0ff', 0], [0.7, '#e6f2ff', 0.55], [1, '#ffffff', 0.95]], 0, 0, 1, 0) + rad('h', [[0, '#ffffff', 0.9], [1, '#cfe8ff', 0]]));
  P.pebble = svg(24, 24, `<path d="${blob(12, 13, 9, 7.5, RNG(91), 7, 0.18)}" fill="#a99cc6" ${st('#6f6494', 2)}/><path d="${blob(13, 15, 5.5, 3.6, RNG(92), 6, 0.12)}" fill="#958ab6"/><ellipse cx="9" cy="10" rx="2.5" ry="1.5" fill="#ffffff" opacity=".55"/><circle cx="15" cy="11" r="1.4" fill="#7f74a4"/>`);
  P.crystal_bit = svg(24, 24, `<path d="M12,2 L19,9 L16,21 L8,21 L5,9Z" fill="#b9a6ec" ${st('#6a5ca6', 2)}/><path d="M12,2 L19,9 L16,21 L12,21Z" fill="#9483d2"/><path d="M5,9 L12,11 L19,9 M12,11 L12,21" fill="none" stroke="#6a5ca6" stroke-width="1.2" stroke-linejoin="round"/><path d="M8.5,9 L10,5.5" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" opacity=".8"/>`);
  let sf = '';
  for (let i = 0; i < 6; i++) { const a = i * 60; sf += `<g transform="rotate(${a} 12 12)"><path d="M12,12 L12,3" /><path d="M12,6.5 L9.6,4.4 M12,6.5 L14.4,4.4"/></g>`; }
  P.snowflake = svg(24, 24, `<g stroke="#ffffff" stroke-width="2" stroke-linecap="round" fill="none">${sf}</g><g stroke="#a8c8ea" stroke-width="0.8" stroke-linecap="round" fill="none" opacity=".7">${sf}</g><circle cx="12" cy="12" r="2.2" fill="#ffffff"/>`);
  P.ice_glint = svg(32, 32, `<circle cx="16" cy="16" r="14" fill="url(#g)"/><path d="${twinkle(16, 16, 14, 0.14)}" fill="#ffffff"/><path d="${twinkle(16, 16, 7, 0.2)}" fill="#e6f6ff" transform="rotate(45 16 16)"/><circle cx="16" cy="16" r="2" fill="#ffffff"/>`,
    rad('g', [[0, '#d8f2ff', 0.7], [1, '#a8dcff', 0]]));
  P.bubble = svg(32, 32, `<circle cx="16" cy="16" r="13" fill="url(#g)" stroke="#d8f8ff" stroke-width="1.8" stroke-opacity=".9"/><path d="M8.5,13 A8,8 0 0 1 14,7.6" stroke="#ffffff" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".9"/><circle cx="21" cy="21" r="1.6" fill="#ffffff" opacity=".7"/>`,
    rad('g', [[0, '#c8f0ff', 0.05], [0.75, '#b8e8ff', 0.22], [1, '#e0b8f0', 0.45]]));
  P.spore = svg(24, 24, `<circle cx="12" cy="12" r="11" fill="url(#g)"/><circle cx="12" cy="12" r="4.2" fill="#c6f6ff" stroke="#7fc6dc" stroke-width="1.2"/><circle cx="10.8" cy="10.8" r="1.4" fill="#ffffff"/>`,
    rad('g', [[0, '#a8f0ff', 0.8], [0.5, '#a8f0ff', 0.3], [1, '#d6b8ff', 0]]));
  P.glow = svg(24, 24, `<circle cx="12" cy="12" r="12" fill="url(#g)"/>`, rad('g', [[0, '#ffffff', 0.95], [0.35, '#fff6dc', 0.6], [1, '#fff6dc', 0]]));
  P.sparkle = svg(32, 32, `<path d="${twinkle(16, 16, 15, 0.16)}" fill="#ffffff"/><path d="${twinkle(16, 16, 9, 0.18)}" fill="#fff4c4" transform="rotate(45 16 16)"/><circle cx="16" cy="16" r="2.6" fill="#ffffff"/>`);
  P.crumb = svg(16, 16, `<path d="${blob(8, 8.5, 5.5, 4.8, RNG(93), 6, 0.2)}" fill="#e9b97a" ${st('#a8723c', 1.6)}/><circle cx="6.6" cy="7" r="1.3" fill="#fff0d0"/><circle cx="9.8" cy="9.6" r="1" fill="#ff8fc0"/>`);
  P.star_tw = svg(24, 24, `<path d="${star5(12, 12.6, 10.5, 0, 0.5)}" fill="#fff2b8" ${st('#e0b85a', 1.8)}/><circle cx="9.5" cy="9.5" r="1.6" fill="#ffffff" opacity=".9"/>`);
  return P;
}

// ======================================================================
const GEN = {
  meadow: { sky: skyMeadow, far: farMeadow, floor: floorMeadow, near: nearMeadow, burrow: burrowMeadow },
  crystal: { sky: skyCrystal, far: farCrystal, floor: floorCrystal, near: nearCrystal, burrow: burrowCrystal },
  comet: { sky: skyComet, far: farComet, floor: floorComet, near: nearComet, burrow: burrowComet },
  jelly: { sky: skyJelly, far: farJelly, floor: floorJelly, near: nearJelly, burrow: burrowJelly },
};
let total = 0;
const sizes = [];
for (const [bio, g] of Object.entries(GEN)) {
  const d = path.join(LV, bio);
  for (const k of ['sky', 'far', 'floor', 'near']) { const n = write(path.join(d, k + '.svg'), g[k]()); sizes.push([`${bio}/${k}`, n]); total += n; }
  const br = g.burrow();
  sizes.push([`${bio}/burrow_back`, write(path.join(d, 'burrow_back.svg'), br.back)]);
  sizes.push([`${bio}/burrow_front`, write(path.join(d, 'burrow_front.svg'), br.front)]);
}
write(path.join(LV, 'palette.json'), JSON.stringify(PAL, null, 2) + '\n');
for (const [k, s] of Object.entries(particles())) { const n = write(path.join(PT, k + '.svg'), s); sizes.push([`particles/${k}`, n]); }
const big = sizes.filter(([, n]) => n > 60000);
console.log(`wrote ${sizes.length} svg + palette.json; largest ${Math.max(...sizes.map(s => s[1]))} B${big.length ? '; OVER 60KB: ' + big.map(b => b[0]).join(', ') : ''}`);
