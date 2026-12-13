// Environment art generator for Quill's Toy Tower (DESIGN.md §2–§4 "Environment", "Particles", §5 Weather).
// Writes game/assets/default/levels/<floor>/{sky,far,floor,near,burrow_back,burrow_front}.svg,
// levels/palette.json and particles/*.svg. 100% original, deterministic (seeded RNG).
// Floors of the toy-shop tower: blocks (Block Workshop), plush (Plushie Loft),
// trains (Marble Run Room), attic (Starry Attic).
// Usage: node tools/art-environment/gen.js
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../game/assets/default');
const LV = path.join(ROOT, 'levels');
const PT = path.join(ROOT, 'particles');
const W = 1920;          // width of the tileable layers (stage x 480 = file x 960)
const HZ = 206;          // where the back wall meets the floor (top of the floor boards)
const SX = x => x + 480; // stage x → file x (far/floor)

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
const dark = (c, t = 0.3) => mix(c, '#2a2238', t);
const lite = (c, t = 0.4) => mix(c, '#ffffff', t);
const rr = (x, y, w, h, r, a) => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(r)}" ${a}/>`;
const st = (c, w = 3) => `stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
// draw something near a tile edge twice so the tile wraps (fn called once, copy shifted by ±W)
function tile(x, r, fn) {
  const one = fn(x);
  let s = one;
  if (x - r < 0) s += `<g transform="translate(${W},0)">${one}</g>`;
  if (x + r > W) s += `<g transform="translate(${-W},0)">${one}</g>`;
  return s;
}
// 4-point twinkle and 5-point star paths
const twinkle = (x, y, r, k = 0.2) => `M${f(x)},${f(y - r)}Q${f(x + r * k)},${f(y - r * k)} ${f(x + r)},${f(y)}Q${f(x + r * k)},${f(y + r * k)} ${f(x)},${f(y + r)}Q${f(x - r * k)},${f(y + r * k)} ${f(x - r)},${f(y)}Q${f(x - r * k)},${f(y - r * k)} ${f(x)},${f(y - r)}Z`;
function star5(x, y, r, rot = 0, inner = 0.48) {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = (-90 + rot + i * 36) * Math.PI / 180, R = i % 2 ? r * inner : r;
    d += `${i ? 'L' : 'M'}${f(x + Math.cos(a) * R)},${f(y + Math.sin(a) * R)}`;
  }
  return d + 'Z';
}
const moonD = (x, y, r) => `M${f(x + r * 0.25)},${f(y - r * 0.97)}A${r} ${r} 0 1 0 ${f(x + r * 0.25)},${f(y + r * 0.97)}A${f(r * 0.8)} ${f(r * 0.8)} 0 1 1 ${f(x + r * 0.25)},${f(y - r * 0.97)}Z`;
function cloud(x, y, k, fill, extra = '') {
  return `<g fill="${fill}" ${extra}><ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(46 * k)}" ry="${f(13 * k)}"/><circle cx="${f(x - 20 * k)}" cy="${f(y - 8 * k)}" r="${f(14 * k)}"/><circle cx="${f(x + 6 * k)}" cy="${f(y - 14 * k)}" r="${f(19 * k)}"/><circle cx="${f(x + 28 * k)}" cy="${f(y - 4 * k)}" r="${f(12 * k)}"/></g>`;
}
function write(p, s) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, s);
  return s.length;
}

// ---------- small toy pieces (used in far/near) ----------
// a building block: front face + top face, painted inset square (no letters)
function block(x, y, s, col, o = {}) { // (x,y) = bottom-left of the front face
  const line = o.line || dark(col, 0.35), top = lite(col, 0.35), sw = o.sw || 2.5;
  const d = s * 0.22;
  let g = `<path d="M${f(x)},${f(y - s)} L${f(x + d)},${f(y - s - d)} L${f(x + s + d)},${f(y - s - d)} L${f(x + s)},${f(y - s)}Z" fill="${top}" ${st(line, sw)}/>`;
  g += `<path d="M${f(x + s)},${f(y)} L${f(x + s + d)},${f(y - d)} L${f(x + s + d)},${f(y - s - d)} L${f(x + s)},${f(y - s)}Z" fill="${dark(col, 0.15)}" ${st(line, sw)}/>`;
  g += rr(x, y - s, s, s, s * 0.06, `fill="${col}" ${st(line, sw)}`);
  if (o.inset !== false) {
    const m = s * 0.22;
    if (o.shape === 'circle') g += `<circle cx="${f(x + s / 2)}" cy="${f(y - s / 2)}" r="${f(s * 0.24)}" fill="${o.paint || lite(col, 0.45)}"/>`;
    else if (o.shape === 'tri') g += `<path d="M${f(x + s / 2)},${f(y - s + m)} L${f(x + s - m)},${f(y - m)} L${f(x + m)},${f(y - m)}Z" fill="${o.paint || lite(col, 0.45)}" stroke-linejoin="round"/>`;
    else g += rr(x + m, y - s + m, s - 2 * m, s - 2 * m, s * 0.08, `fill="none" stroke="${o.paint || lite(col, 0.45)}" stroke-width="${f(Math.max(1.5, s * 0.07))}"`);
  }
  return g;
}
// a cubby shelf unit (bottom at y)
function cubbies(x, y, w, h, cols, rows, wood, inner, line, sw = 2.5) {
  let g = rr(x, y - h, w, h, 5, `fill="${wood}" ${st(line, sw)}`);
  const p = 7, cw = (w - p * (cols + 1)) / cols, ch = (h - p * (rows + 1)) / rows;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++)
    g += rr(x + p + c * (cw + p), y - h + p + r * (ch + p), cw, ch, 3, `fill="${inner}"`);
  g += rr(x - 4, y - h - 6, w + 8, 8, 3, `fill="${lite(wood, 0.2)}" ${st(line, sw)}`);
  return { g, cell: (c, r) => [x + p + c * (cw + p), y - h + p + r * (ch + p), cw, ch] };
}

// ======================================================================
// FLOOR DEFINITIONS
// ======================================================================
const PAL = {
  blocks: { sky: '#cfe6f3', ground: '#e4d2b6', accent: '#7fb3d6', banner: '#34506e' },
  plush: { sky: '#f0dbea', ground: '#ecdfd3', accent: '#c99ad0', banner: '#5e3462' },
  trains: { sky: '#cdeadf', ground: '#dcc6a6', accent: '#5aa894', banner: '#264f46' },
  attic: { sky: '#434b8c', ground: '#5c619f', accent: '#a8b4ec', banner: '#2c2a5c' },
};

// ======================================================================
// SKY (960×540, opaque back wall)
// ======================================================================
function skyBlocks() {
  let defs = lin('wall', [[0, '#dcf0fa'], [1, '#c6e1f1']]) + lin('glass', [[0, '#8fcdf0'], [1, '#d6f1fb']]) +
    lin('beam', [[0, '#ffffff', 0.32], [1, '#ffffff', 0]]);
  let b = `<rect width="960" height="540" fill="url(#wall)"/>`;
  for (let x = 12; x < 960; x += 52) b += `<rect x="${x}" y="0" width="24" height="540" fill="#ffffff" opacity=".16"/>`;
  for (let x = 38; x < 960; x += 52) for (let y = 30; y < 540; y += 60) b += `<circle cx="${x}" cy="${y + ((x / 52) % 2) * 30}" r="2.2" fill="#a9cbe2" opacity=".55"/>`;
  b += `<rect x="0" y="0" width="960" height="14" fill="#eef8fc"/><rect x="0" y="14" width="960" height="4" fill="#b3d2e6"/>`;
  // big window (left of Quill's shelf)
  const wx = 70, wy = 34, ww = 236, wh = 150;
  defs += `<clipPath id="win"><rect x="${wx + 12}" y="${wy + 12}" width="${ww - 24}" height="${wh - 24}" rx="6"/></clipPath>`;
  b += rr(wx, wy, ww, wh, 12, `fill="#fbf7ee" ${st('#b8a88c')}`);
  b += `<rect x="${wx + 12}" y="${wy + 12}" width="${ww - 24}" height="${wh - 24}" rx="6" fill="url(#glass)"/>`;
  b += `<g clip-path="url(#win)">${cloud(wx + 70, wy + 64, 1.0, '#ffffff', 'opacity=".95"')}${cloud(wx + 178, wy + 100, 0.6, '#ffffff', 'opacity=".8"')}` +
    `<circle cx="${wx + 196}" cy="${wy + 40}" r="16" fill="#fff8e2"/><circle cx="${wx + 196}" cy="${wy + 40}" r="28" fill="#fff8e2" opacity=".35"/>` +
    `<path d="M${wx},${wy + wh} Q${wx + 60},${wy + 104} ${wx + 120},${wy + 118} T${wx + 240},${wy + 112} V${wy + wh}Z" fill="#b5dcc0"/></g>`;
  b += `<rect x="${wx + ww / 2 - 4}" y="${wy + 10}" width="8" height="${wh - 20}" fill="#fbf7ee" ${st('#c9bb9f', 1.5)}/>`;
  b += `<rect x="${wx + 10}" y="${wy + wh / 2 - 4}" width="${ww - 20}" height="8" fill="#fbf7ee" ${st('#c9bb9f', 1.5)}/>`;
  b += rr(wx - 14, wy + wh - 4, ww + 28, 12, 4, `fill="#f3ead8" ${st('#b8a88c')}`);
  // soft curtains
  const cur = (x, dir) => `<path d="M${x},${wy - 10} h${dir * 34} q${dir * -8},70 ${dir * 4},${wh + 6} q${dir * -20},6 ${dir * -38},0 q${dir * -4},${-wh * 0.6} 0,${-wh - 12}Z" fill="#f4cdbd" ${st('#d6a593')}/>` +
    `<path d="M${x + dir * 12},${wy} q${dir * -4},60 ${dir * 2},${wh}" fill="none" stroke="#e3b2a1" stroke-width="3" stroke-linecap="round"/>`;
  b += cur(wx - 18, 1) + cur(wx + ww + 18, -1);
  b += rr(wx - 34, wy - 16, ww + 68, 8, 4, `fill="#c9b08c" ${st('#9e8664', 2)}`);
  // sunbeam from the window onto the floor (very soft)
  b += `<path d="M${wx + 20},${wy + wh} L${wx + ww - 10},${wy + wh} L${wx + ww + 250},540 L${wx + 150},540Z" fill="url(#beam)"/>`;
  // a small framed picture (abstract hills + sun, no text) on the right
  b += rr(636, 40, 112, 82, 6, `fill="#f6efe0" ${st('#b8a88c')}`) + rr(646, 50, 92, 62, 3, `fill="#e7f3f8"`) +
    `<path d="M646,112 L646,94 Q672,74 696,92 Q718,78 738,90 L738,112Z" fill="#a9d3b4"/><circle cx="718" cy="68" r="9" fill="#f6c8a8"/>`;
  return svg(960, 540, b, defs);
}
function skyPlush() {
  const rng = RNG(21);
  let defs = lin('wall', [[0, '#f5e0ee'], [0.6, '#ecd8ee'], [1, '#e4d3ec']]);
  let b = `<rect width="960" height="540" fill="url(#wall)"/>`;
  // wallpaper pattern: little clouds and crescent moons on a staggered grid
  for (let r = 0; r < 9; r++) for (let c = 0; c < 11; c++) {
    const x = c * 96 + (r % 2) * 48 + 20, y = r * 64 + 28;
    if ((r + c) % 2) b += cloud(x, y, 0.38, '#ffffff', 'opacity=".42"');
    else b += `<path d="${moonD(x, y - 4, 9)}" fill="#d7bfe0" opacity=".7"/>`;
    b += `<circle cx="${x + 30}" cy="${y + 20}" r="1.8" fill="#ffffff" opacity=".6"/>`;
  }
  b += `<rect x="0" y="0" width="960" height="16" fill="#f8eaf3"/><path d="M0,18 H960" stroke="#dcbfd8" stroke-width="4"/>`;
  // a scalloped fabric bunting along the top (soft)
  let sc = '';
  for (let x = -10; x < 970; x += 40) sc += `<path d="M${x},18 q20,24 40,0Z" fill="${(x / 40) % 2 ? '#f9d2dc' : '#d9e7f5'}" opacity=".85"/>`;
  b += sc;
  // round mirror-like moon frame on the right wall
  b += `<circle cx="822" cy="104" r="48" fill="#f7eef6" ${st('#cfa9c8')}/><circle cx="822" cy="104" r="38" fill="#dcd2f0"/>` +
    `<path d="${moonD(818, 104, 24)}" fill="#fbf6e9"/>` + cloud(842, 126, 0.42, '#ffffff', 'opacity=".9"');
  // small window with a night-ish lilac sky on the left
  b += rr(92, 46, 150, 120, 60, `fill="#f7eef6" ${st('#cfa9c8')}`) + rr(104, 58, 126, 100, 52, `fill="#cfd6f2"`) +
    cloud(150, 116, 0.7, '#ffffff', 'opacity=".9"') + `<path d="M167,58 V158 M104,112 H230" stroke="#f7eef6" stroke-width="7"/>`;
  void rng;
  return svg(960, 540, b, defs);
}
function skyTrains() {
  let defs = lin('wall', [[0, '#d6f1e6'], [1, '#bfe2d6']]);
  let b = `<rect width="960" height="540" fill="url(#wall)"/>`;
  for (let x = 0; x < 960; x += 30) b += `<rect x="${x}" y="0" width="3" height="540" fill="#ffffff" opacity=".35"/>`;
  b += `<rect x="0" y="0" width="960" height="14" fill="#e9f8f2"/><rect x="0" y="14" width="960" height="4" fill="#9fcfc0"/>`;
  // train posters (simple shapes, no text)
  const poster = (x, y, w, h, bg, body, roof, wheel) => {
    let g = rr(x, y, w, h, 6, `fill="#fbf7ee" ${st('#8fb2a6')}`) + rr(x + 8, y + 8, w - 16, h - 16, 3, `fill="${bg}"`);
    const gx = x + 18, gy = y + h - 30, L = w - 36;
    g += `<path d="M${x + 8},${gy + 12} H${x + w - 8}" stroke="#9e8a72" stroke-width="3"/>`;
    g += rr(gx, gy - 22, L * 0.42, 22, 4, `fill="${body}"`) + rr(gx + L * 0.46, gy - 18, L * 0.24, 18, 3, `fill="${roof}"`) + rr(gx + L * 0.74, gy - 18, L * 0.26, 18, 3, `fill="${body}"`);
    g += rr(gx + L * 0.06, gy - 34, L * 0.1, 14, 2, `fill="${roof}"`) + rr(gx + L * 0.22, gy - 30, L * 0.16, 10, 3, `fill="${roof}"`);
    for (const t of [0.08, 0.3, 0.52, 0.64, 0.8, 0.92]) g += `<circle cx="${f(gx + L * t)}" cy="${gy + 4}" r="5" fill="${wheel}"/>`;
    g += `<circle cx="${f(gx + L * 0.12)}" cy="${gy - 44}" r="5" fill="#ffffff" opacity=".85"/><circle cx="${f(gx + L * 0.18)}" cy="${gy - 54}" r="7" fill="#ffffff" opacity=".7"/>`;
    return g;
  };
  b += poster(726, 48, 150, 104, '#dff0f6', '#7cb98c', '#e7a35f', '#4a5470');
  // wall clock (tick marks only, no numerals)
  const cx = 230, cy = 58;
  b += `<circle cx="${cx}" cy="${cy + 3}" r="40" fill="#8db8aa" opacity=".4"/><circle cx="${cx}" cy="${cy}" r="38" fill="#fbf7ee" ${st('#4f8a7a', 5)}/>`;
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, r0 = i % 3 ? 29 : 25; b += `<path d="M${f(cx + Math.cos(a) * r0)},${f(cy + Math.sin(a) * r0)}L${f(cx + Math.cos(a) * 32)},${f(cy + Math.sin(a) * 32)}" stroke="#4f8a7a" stroke-width="${i % 3 ? 2 : 3.5}" stroke-linecap="round"/>`; }
  b += `<path d="M${cx},${cy} L${cx + 14},${cy - 12} M${cx},${cy} L${cx - 4},${cy - 24}" stroke="#3c5a66" stroke-width="4" stroke-linecap="round"/><circle cx="${cx}" cy="${cy}" r="4" fill="#e98a76"/>`;
  return svg(960, 540, b, defs);
}
function skyAttic() {
  const rng = RNG(44);
  let defs = lin('wall', [[0, '#3a4282'], [0.55, '#464f92'], [1, '#535b9e']]) + lin('sky2', [[0, '#2f3770'], [1, '#4b4f98']]) +
    rad('glowS', [[0, '#c9d0ff', 0.35], [1, '#c9d0ff', 0]]) + lin('beam', [[0, '#d8dcff', 0.16], [1, '#d8dcff', 0]]);
  let b = `<rect width="960" height="540" fill="url(#wall)"/>`;
  // slanted roof: boards running down from a ridge, and two big rafters
  for (let i = -14; i <= 14; i++) {
    const x0 = 480 + i * 34, x1 = 480 + i * 92;
    b += `<path d="M${x0},-4 L${x1},560" stroke="#353d78" stroke-width="2.5" opacity=".7"/>`;
  }
  for (let y = 40; y < 540; y += 46) b += `<path d="M0,${y + 30} Q480,${y - 10} 960,${y + 30}" stroke="#3f4788" stroke-width="2" fill="none" opacity=".5"/>`;
  b += `<path d="M-20,270 L300,-10 L340,-10 L20,300Z" fill="#5a5f9e" ${st('#343b74')}/><path d="M980,270 L660,-10 L620,-10 L940,300Z" fill="#5a5f9e" ${st('#343b74')}/>`;
  b += `<path d="M-20,280 L310,-6" stroke="#7a7fbc" stroke-width="3" opacity=".7"/><path d="M980,280 L650,-6" stroke="#7a7fbc" stroke-width="3" opacity=".7"/>`;
  // skylight (right of the piggy bank, away from Quill's shelf)
  const P = [[606, 30], [826, 30], [856, 168], [586, 168]];
  const pd = `M${P.map(p => p.join(',')).join(' L')}Z`;
  defs += `<clipPath id="sk"><path d="${pd}"/></clipPath>`;
  b += `<circle cx="720" cy="100" r="170" fill="url(#glowS)"/>`;
  b += `<path d="${pd}" fill="url(#sky2)"/>`;
  let stars = '';
  for (let i = 0; i < 40; i++) { const x = rng.range(590, 856), y = rng.range(34, 166), r = rng.range(0.8, 2); stars += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="#f6f3ea" opacity="${f(rng.range(0.5, 1))}"/>`; }
  for (const [x, y, r] of [[640, 60, 7], [790, 120, 6], [700, 140, 4], [760, 56, 5]]) stars += `<path d="${twinkle(x, y, r)}" fill="#f8f5ff"/>`;
  stars += `<path d="${moonD(668, 104, 18)}" fill="#f4efd8"/>`;
  b += `<g clip-path="url(#sk)">${stars}</g>`;
  b += `<path d="${pd}" fill="none" ${st('#c7a77e', 10)}/><path d="${pd}" fill="none" ${st('#8a6c52', 2)}/>`;
  b += `<path d="M716,30 L721,168 M596,99 L841,99" stroke="#c7a77e" stroke-width="7"/>`;
  b += `<path d="M586,168 L856,168 L980,540 L420,540Z" fill="url(#beam)"/>`;
  // a small round window on the left wall
  b += `<circle cx="175" cy="88" r="40" fill="#2f3770" ${st('#c7a77e', 9)}/><path d="M175,48 V128 M135,88 H215" stroke="#c7a77e" stroke-width="5"/>`;
  for (const [x, y] of [[160, 72], [194, 104], [190, 70], [156, 108]]) b += `<circle cx="${x}" cy="${y}" r="1.8" fill="#f6f3ea"/>`;
  return svg(960, 540, b, defs);
}

// ======================================================================
// FAR (1920×540, transparent, tileable) — furniture + toys along the back wall
// Stage x = file x − 480. Keep file x 860–1060 low (Quill's shelf at stage (480,136)).
// ======================================================================
function farBlocks() {
  const C = { wood: '#e6cfae', inner: '#b9a58e', line: '#a08566' };
  const B = ['#e9aaa2', '#9fc3de', '#b8d6a6', '#c9b4dc', '#f2c9a4'];
  let b = '';
  // cubby units with blocks inside
  const unit = (x, w, h, cols, rows, seed) => tile(x + w / 2, w / 2 + 20, X => {
    const r = RNG(seed), u = cubbies(X - w / 2, HZ + 2, w, h, cols, rows, C.wood, C.inner, C.line);
    let g = u.g;
    for (let rr_ = 0; rr_ < rows; rr_++) for (let c = 0; c < cols; c++) {
      const [cx, cy, cw, ch] = u.cell(c, rr_); const k = r.next();
      if (k < 0.75) { const s = Math.min(cw, ch) * 0.62; g += block(cx + 4, cy + ch - 2, s, r.pick(B), { sw: 2, shape: r.pick(['sq', 'circle', 'tri']) }); if (k < 0.35 && cw > s * 1.9) g += block(cx + s + 8, cy + ch - 2, s * 0.8, r.pick(B), { sw: 2, shape: 'circle' }); }
      else g += `<circle cx="${f(cx + cw / 2)}" cy="${f(cy + ch - 12)}" r="10" fill="${r.pick(B)}" ${st(C.line, 2)}/>`;
    }
    return g;
  });
  // stacked block tower
  const tower = (x, n, s, seed) => tile(x, s * 1.5, X => {
    const r = RNG(seed); let g = '', y = HZ + 2, sz = s;
    for (let i = 0; i < n; i++) { g += block(X - sz / 2 + r.range(-4, 4), y, sz, B[(seed + i) % B.length], { shape: ['sq', 'circle', 'tri'][i % 3] }); y -= sz + sz * 0.02; sz *= 0.9; }
    return g;
  });
  // rocking horse (simple original shapes)
  const horse = (x, k) => tile(x, 80 * k, X => {
    const L = '#a6876a', body = '#efdcc0';
    let g = `<path d="M${X - 64 * k},${HZ - 8 * k} Q${X},${HZ + 14 * k} ${X + 64 * k},${HZ - 8 * k}" fill="none" stroke="#c99a7a" stroke-width="${8 * k}" stroke-linecap="round"/>`;
    g += `<path d="M${X - 30 * k},${HZ - 4 * k} L${X - 24 * k},${HZ - 40 * k} M${X + 30 * k},${HZ - 4 * k} L${X + 24 * k},${HZ - 40 * k}" stroke="${L}" stroke-width="${7 * k}" stroke-linecap="round"/>`;
    g += `<ellipse cx="${X}" cy="${HZ - 50 * k}" rx="${42 * k}" ry="${18 * k}" fill="${body}" ${st(L, 2.5)}/>`;
    g += `<path d="M${X + 26 * k},${HZ - 58 * k} Q${X + 40 * k},${HZ - 90 * k} ${X + 48 * k},${HZ - 96 * k} L${X + 70 * k},${HZ - 84 * k} Q${X + 72 * k},${HZ - 76 * k} ${X + 62 * k},${HZ - 76 * k} L${X + 50 * k},${HZ - 78 * k} Q${X + 46 * k},${HZ - 60 * k} ${X + 34 * k},${HZ - 48 * k}Z" fill="${body}" ${st(L, 2.5)}/>`;
    g += `<path d="M${X + 46 * k},${HZ - 96 * k} Q${X + 30 * k},${HZ - 92 * k} ${X + 26 * k},${HZ - 62 * k}" fill="none" stroke="#e7a49a" stroke-width="${6 * k}" stroke-linecap="round"/>`;
    g += `<path d="M${X - 40 * k},${HZ - 54 * k} q${-16 * k},${4 * k} ${-20 * k},${22 * k}" fill="none" stroke="#e7a49a" stroke-width="${6 * k}" stroke-linecap="round"/>`;
    g += `<circle cx="${X + 56 * k}" cy="${HZ - 88 * k}" r="${2.5 * k}" fill="#6f5a48"/><rect x="${X - 14 * k}" y="${HZ - 70 * k}" width="${24 * k}" height="${10 * k}" rx="${4 * k}" fill="#9fc3de"/>`;
    return g;
  });
  // (positions in file x; stage x = file − 480)
  b += unit(SX(8), 150, 66, 3, 2, 3) + tower(SX(-110), 4, 34, 1);
  b += tower(SX(206), 3, 30, 2);                   // under the window (top ~ y 120)
  b += horse(SX(330), 0.95);
  b += unit(SX(690), 180, 60, 3, 2, 7) + tower(SX(838), 5, 34, 3);
  b += unit(SX(-330), 200, 96, 4, 3, 9) + horse(SX(-560), 1.0) + tower(SX(-720), 4, 36, 4);
  // little blocks on the floor line under Quill's shelf (low)
  b += tile(SX(520), 40, X => block(X - 10, HZ + 2, 24, B[1], { shape: 'circle' }) + block(X + 18, HZ + 2, 20, B[0], { shape: 'tri' }));
  return svg(W, 540, b);
}
function farPlush() {
  const B = ['#f5c4d0', '#c4daf0', '#d8cdef', '#c8e6d4', '#f6d8bf'];
  let b = '';
  const pillow = (x, y, w, h, col, rot = 0) => `<g transform="rotate(${rot} ${f(x)} ${f(y)})"><path d="M${f(x - w / 2)},${f(y - h / 2 + 4)} Q${f(x)},${f(y - h / 2 - 6)} ${f(x + w / 2)},${f(y - h / 2 + 4)} Q${f(x + w / 2 + 6)},${f(y)} ${f(x + w / 2)},${f(y + h / 2 - 4)} Q${f(x)},${f(y + h / 2 + 6)} ${f(x - w / 2)},${f(y + h / 2 - 4)} Q${f(x - w / 2 - 6)},${f(y)} ${f(x - w / 2)},${f(y - h / 2 + 4)}Z" fill="${col}" ${st(dark(col, 0.25), 2.5)}/>` +
    `<path d="M${f(x - w / 2 + 8)},${f(y - h / 2 + 8)} Q${f(x)},${f(y - h / 2 + 1)} ${f(x + w / 2 - 8)},${f(y - h / 2 + 8)}" fill="none" stroke="${lite(col, 0.5)}" stroke-width="3" stroke-linecap="round"/></g>`;
  // a low daybed with pillows
  const bed = (x, w, seed) => tile(x, w / 2 + 40, X => {
    const r = RNG(seed);
    let g = rr(X - w / 2, HZ - 50, w, 52, 14, `fill="#e8d6e6" ${st('#b79bb4', 2.5)}`) + rr(X - w / 2 - 10, HZ - 92, 22, 94, 10, `fill="#dcc6dc" ${st('#b79bb4', 2.5)}`) + rr(X + w / 2 - 12, HZ - 92, 22, 94, 10, `fill="#dcc6dc" ${st('#b79bb4', 2.5)}`);
    g += rr(X - w / 2 + 6, HZ - 62, w - 12, 20, 9, `fill="#f4e6f1" ${st('#b79bb4', 2.5)}`);
    for (let i = 0; i < 3; i++) g += pillow(X - w / 3 + i * w / 3 + r.range(-6, 6), HZ - 76, 44, 30, r.pick(B), r.range(-10, 10));
    return g;
  });
  // plush whale (generic, original)
  const whale = (x, k, col) => tile(x, 70 * k, X => {
    const L = dark(col, 0.3);
    return `<path d="M${X - 50 * k},${HZ} Q${X - 60 * k},${HZ - 52 * k} ${X - 6 * k},${HZ - 56 * k} Q${X + 40 * k},${HZ - 56 * k} ${X + 46 * k},${HZ - 18 * k} L${X + 66 * k},${HZ - 40 * k} Q${X + 72 * k},${HZ - 20 * k} ${X + 56 * k},${HZ - 6 * k} Q${X + 52 * k},${HZ} ${X + 40 * k},${HZ}Z" fill="${col}" ${st(L, 2.5)}/>` +
      `<path d="M${X - 52 * k},${HZ - 14 * k} Q${X - 6 * k},${HZ - 4 * k} ${X + 42 * k},${HZ - 14 * k}" fill="none" stroke="${lite(col, 0.5)}" stroke-width="${3 * k}" stroke-dasharray="${5 * k} ${4 * k}"/>` +
      `<circle cx="${X - 28 * k}" cy="${HZ - 32 * k}" r="${3 * k}" fill="#5a4a66"/><circle cx="${X - 36 * k}" cy="${HZ - 24 * k}" r="${4 * k}" fill="#f2b8c6" opacity=".8"/>`;
  });
  // round plush chick-ball and a star pillow
  const ball = (x, r_, col) => tile(x, r_ + 10, X => `<circle cx="${X}" cy="${HZ - r_ + 2}" r="${r_}" fill="${col}" ${st(dark(col, 0.25), 2.5)}/><circle cx="${X - r_ * 0.35}" cy="${HZ - r_ * 1.1}" r="${r_ * 0.12}" fill="#5a4a66"/><circle cx="${X + r_ * 0.25}" cy="${HZ - r_ * 1.1}" r="${r_ * 0.12}" fill="#5a4a66"/><path d="M${X - r_ * 0.1},${HZ - r_ * 0.9} l${r_ * 0.16},${r_ * 0.1} l${-r_ * 0.16},${r_ * 0.1}Z" fill="#f2b48c"/><path d="M${X - r_ * 0.7},${HZ - r_ * 1.5} q${r_ * 0.2},${-r_ * 0.4} ${r_ * 0.4},${-r_ * 0.1}" fill="none" stroke="${dark(col, 0.25)}" stroke-width="2.5" stroke-linecap="round"/>`);
  const starP = (x, y, r_, col) => tile(x, r_ + 6, X => `<path d="${star5(X, y, r_, 8, 0.55)}" fill="${col}" ${st(dark(col, 0.25), 2.5)}/>`);
  // a wall cloud shelf with small plushies (stays out of x 860–1060)
  const cshelf = (x, y, seed) => tile(x, 90, X => {
    const r = RNG(seed);
    let g = `<path d="M${X - 80},${y} h160 q14,0 10,-10 q-8,-20 -30,-14 q-10,-24 -40,-16 q-20,-18 -44,0 q-30,-6 -50,14 q-18,0 -14,16 q2,10 8,10Z" fill="#fbf3f8" ${st('#d2b3cc', 2.5)}/>`;
    for (let i = 0; i < 3; i++) { const cx = X - 50 + i * 50, col = r.pick(B); g += `<circle cx="${cx}" cy="${y - 34}" r="14" fill="${col}" ${st(dark(col, 0.25), 2)}/><circle cx="${cx - 9}" cy="${y - 46}" r="6" fill="${col}" ${st(dark(col, 0.25), 2)}/><circle cx="${cx + 9}" cy="${y - 46}" r="6" fill="${col}" ${st(dark(col, 0.25), 2)}/><circle cx="${cx - 4}" cy="${y - 36}" r="1.8" fill="#5a4a66"/><circle cx="${cx + 4}" cy="${y - 36}" r="1.8" fill="#5a4a66"/>`; }
    return g;
  });
  b += bed(SX(170), 220, 5) + whale(SX(380), 1.0, '#bcd6ee');
  b += cshelf(SX(690), 130, 6) + ball(SX(760), 26, '#f6dcb6') + starP(SX(840), HZ - 30, 30, '#d8cdef') + pillow(SX(640), HZ - 16, 56, 34, '#c8e6d4', -6);
  b += bed(SX(-300), 240, 8) + whale(SX(-560), 1.1, '#f5c4d0') + ball(SX(-80), 30, '#c8e6d4') + cshelf(SX(-120), 120, 9) + starP(SX(-700), HZ - 28, 28, '#f6d8bf');
  b += tile(SX(540), 50, X => pillow(X - 6, HZ - 10, 48, 26, '#c4daf0', 4) + pillow(X + 36, HZ - 12, 36, 24, '#f5c4d0', -8));
  return svg(W, 540, b);
}
function farTrains() {
  const B = ['#e99a8a', '#86bfa0', '#8fb8d8', '#e7b37f', '#c6a8d6'];
  const wood = '#d9c3a0', line = '#8e7a5c';
  let b = '';
  // a wall shelf with little wagons
  const wagon = (x, y, w, col) => rr(x, y - 16, w, 13, 3, `fill="${col}" ${st(dark(col, 0.3), 2)}`) + `<circle cx="${f(x + w * 0.25)}" cy="${y - 2}" r="4" fill="#5a6176"/><circle cx="${f(x + w * 0.75)}" cy="${y - 2}" r="4" fill="#5a6176"/>`;
  const engine = (x, y, col) => rr(x, y - 16, 26, 13, 3, `fill="${col}" ${st(dark(col, 0.3), 2)}`) + rr(x + 14, y - 28, 12, 14, 2, `fill="${col}" ${st(dark(col, 0.3), 2)}`) + rr(x + 3, y - 24, 6, 9, 1, `fill="#5a6176"`) + `<circle cx="${x + 7}" cy="${y - 2}" r="4" fill="#5a6176"/><circle cx="${x + 20}" cy="${y - 2}" r="4" fill="#5a6176"/>`;
  const wshelf = (x, y, w, seed) => tile(x, w / 2 + 10, X => {
    const r = RNG(seed);
    let g = rr(X - w / 2, y, w, 9, 3, `fill="${wood}" ${st(line, 2.5)}`) + `<path d="M${X - w / 2 + 14},${y + 9} v14 h10 M${X + w / 2 - 14},${y + 9} v14 h-10" fill="none" stroke="${line}" stroke-width="3" stroke-linejoin="round"/>`;
    let cx = X - w / 2 + 8; g += engine(cx, y, r.pick(B)); cx += 32;
    while (cx < X + w / 2 - 34) { g += wagon(cx, y, 26, r.pick(B)); cx += 31; }
    return g;
  });
  // marble run frame: posts + zigzag ramps + marbles
  const run = (x, seed) => tile(x, 90, X => {
    const r = RNG(seed), top = 92;
    let g = rr(X - 74, HZ - 8, 148, 10, 3, `fill="${wood}" ${st(line, 2.5)}`);
    for (const dx of [-62, 62]) g += rr(X + dx - 5, top, 10, HZ - top - 6, 4, `fill="${wood}" ${st(line, 2.5)}`);
    g += rr(X - 5, top + 20, 10, HZ - top - 26, 4, `fill="${wood}" ${st(line, 2.5)}`);
    const ys = [top + 14, top + 44, top + 74, top + 104];
    ys.forEach((y, i) => { const d = i % 2 ? 1 : -1; g += `<path d="M${X - 62 * d},${y} L${X + 62 * d},${y + 18}" stroke="${r.pick(B)}" stroke-width="9" stroke-linecap="round"/><path d="M${X - 62 * d},${y - 4} L${X + 62 * d},${y + 14}" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity=".55"/>`; });
    for (const [t, i] of [[0.3, 0], [0.7, 2], [0.5, 3]]) { const d = i % 2 ? 1 : -1, y = ys[i]; const mx = X - 62 * d + 124 * d * t, my = y + 18 * t - 9; g += `<circle cx="${f(mx)}" cy="${f(my)}" r="6" fill="${B[(i + 2) % 5]}" ${st('#5a6176', 1.5)}/><circle cx="${f(mx - 2)}" cy="${f(my - 2)}" r="1.8" fill="#ffffff"/>`; }
    g += `<path d="M${X - 74},${HZ - 8} q-8,-4 -10,-14" fill="none" stroke="${line}" stroke-width="3" stroke-linecap="round"/>`;
    return g;
  });
  // low toy cabinet with a parked train on top
  const cab = (x, w, seed) => tile(x, w / 2 + 10, X => {
    const r = RNG(seed);
    let g = rr(X - w / 2, HZ - 58, w, 60, 6, `fill="${wood}" ${st(line, 2.5)}`);
    const n = Math.round(w / 70);
    for (let i = 0; i < n; i++) g += rr(X - w / 2 + 8 + i * ((w - 16) / n), HZ - 50, (w - 16) / n - 8, 44, 4, `fill="${lite(wood, 0.18)}" ${st(line, 2)}`) + `<circle cx="${f(X - w / 2 + 8 + (i + 0.5) * ((w - 16) / n) - 4)}" cy="${HZ - 28}" r="3" fill="${line}"/>`;
    let cx = X - w / 2 + 10; g += engine(cx, HZ - 58, r.pick(B)); cx += 32;
    while (cx < X + w / 2 - 34) { g += wagon(cx, HZ - 58, 26, r.pick(B)); cx += 31; }
    return g;
  });
  b += run(SX(80), 2) + cab(SX(300), 190, 3) + wshelf(SX(250), 110, 200, 4);
  b += cab(SX(760), 170, 5) + run(SX(-170), 6) + cab(SX(-420), 220, 7) + wshelf(SX(-440), 112, 220, 8);
  // a small signal post under Quill's shelf, kept low
  b += tile(SX(560), 20, X => rr(X - 3, HZ - 34, 6, 36, 2, `fill="#8a8fa6"`) + rr(X - 8, HZ - 44, 16, 14, 4, `fill="#5a6176"`) + `<circle cx="${X}" cy="${HZ - 37}" r="4" fill="#9fdcb0"/>`);
  return svg(W, 540, b);
}
function farAttic() {
  const box = '#8f84b4', boxL = '#5f5788', tape = '#b4abd2';
  let b = '';
  // cardboard boxes (stacks)
  const cbox = (x, y, w, h) => rr(x, y - h, w, h, 3, `fill="${box}" ${st(boxL, 2.5)}`) + `<path d="M${f(x + w / 2)},${f(y - h)} v${f(h * 0.4)}" stroke="${tape}" stroke-width="6"/>` + `<path d="M${f(x)},${f(y - h + 7)} h${f(w)}" stroke="${boxL}" stroke-width="1.5" opacity=".6"/>`;
  const stack = (x, seed, o2) => tile(x, 90, X => {
    const r = RNG(seed); let g = '', y = HZ + 2;
    const n = o2 || r.int(2, 3);
    for (let i = 0; i < n; i++) { const w = r.range(70, 100) * (1 - i * 0.15), h = r.range(40, 56) * (1 - i * 0.1); g += cbox(X - w / 2 + r.range(-10, 10), y, w, h); y -= h; }
    return g;
  });
  // rocking chair (silhouette with a little cushion)
  const chair = (x, k) => tile(x, 70 * k, X => {
    const L = '#4a4f88', c = '#6f75b2';
    let g = `<path d="M${X - 52 * k},${HZ - 6 * k} Q${X},${HZ + 12 * k} ${X + 50 * k},${HZ - 4 * k}" fill="none" stroke="${c}" stroke-width="${7 * k}" stroke-linecap="round"/>`;
    g += `<path d="M${X - 30 * k},${HZ - 2 * k} L${X - 26 * k},${HZ - 52 * k} M${X + 28 * k},${HZ} L${X + 26 * k},${HZ - 52 * k}" stroke="${c}" stroke-width="${6 * k}" stroke-linecap="round"/>`;
    g += rr(X - 36 * k, HZ - 60 * k, 70 * k, 10 * k, 4 * k, `fill="${c}" ${st(L, 2)}`);
    g += `<path d="M${X - 34 * k},${HZ - 58 * k} L${X - 44 * k},${HZ - 140 * k} Q${X - 22 * k},${HZ - 152 * k} ${X + 4 * k},${HZ - 140 * k} L${X - 2 * k},${HZ - 58 * k}" fill="none" stroke="${c}" stroke-width="${6 * k}" stroke-linejoin="round" stroke-linecap="round"/>`;
    for (let i = 1; i < 4; i++) g += `<path d="M${X - 32 * k - i * 2.6 * k},${HZ - 60 * k - i * 20 * k} L${X - 2 * k - i * 0.4 * k},${HZ - 60 * k - i * 20 * k}" stroke="${c}" stroke-width="${4 * k}" stroke-linecap="round"/>`;
    g += rr(X - 30 * k, HZ - 72 * k, 56 * k, 14 * k, 7 * k, `fill="#b0a0d0" ${st(L, 2)}`);
    return g;
  });
  // star mobiles hanging from the roof
  const mobile = (x, y, seed) => tile(x, 60, X => {
    const r = RNG(seed);
    let g = `<path d="M${X},0 V${y}" stroke="#9aa0d0" stroke-width="2"/><path d="M${X - 44},${y} Q${X},${y - 8} ${X + 44},${y}" fill="none" stroke="#c7a77e" stroke-width="3" stroke-linecap="round"/>`;
    for (const [dx, l] of [[-44, 26], [0, 40], [44, 20]]) {
      g += `<path d="M${X + dx},${y - (dx ? 0 : 4)} V${y + l}" stroke="#9aa0d0" stroke-width="1.5"/>`;
      if (r.next() < 0.6) g += `<path d="${star5(X + dx, y + l + 9, 10, r.range(-10, 10))}" fill="#e6e2ff" ${st('#9aa0d0', 2)}/>`;
      else g += `<path d="${moonD(X + dx, y + l + 10, 10)}" fill="#e6e2ff" ${st('#9aa0d0', 2)}/>`;
    }
    return g;
  });
  // an old trunk
  const trunk = (x, w) => tile(x, w / 2 + 10, X => rr(X - w / 2, HZ - 42, w, 44, 5, `fill="#7a6f9e" ${st('#4f4878', 2.5)}`) + `<path d="M${X - w / 2},${HZ - 30} Q${X},${HZ - 60} ${X + w / 2},${HZ - 30}" fill="#8a80ae" ${st('#4f4878', 2.5)}/>` + `<path d="M${X - w / 4},${HZ - 46} V${HZ} M${X + w / 4},${HZ - 46} V${HZ}" stroke="#a79fca" stroke-width="5"/>`);
  b += stack(SX(40), 3, 2) + chair(SX(300), 1.0) + mobile(SX(-140), 96, 4);
  b += stack(SX(760), 5, 2) + trunk(SX(880), 110) + mobile(SX(1080), 104, 6);
  b += stack(SX(-300), 7) + chair(SX(-560), 0.95) + trunk(SX(-760), 120) + stack(SX(-860), 8);
  b += tile(SX(570), 50, X => cbox(X - 30, HZ + 2, 56, 30));
  return svg(W, 540, b);
}

// ======================================================================
// FLOOR (1920×540, tileable; transparent above the skirting board)
// ======================================================================
// horizontal floor boards: rows get taller toward the viewer
function boards(rng, o) {
  let y = HZ + 6, h = 9, i = 0, b = '';
  while (y < 560) {
    const y2 = y + h;
    if (i % 2 && o.alt) b += `<rect x="-2" y="${f(y)}" width="${W + 4}" height="${f(h)}" fill="${o.alt}" opacity="${o.altOp || 0.5}"/>`;
    b += `<path d="M-2,${f(y2)} H${W + 2}" stroke="${o.line}" stroke-width="${f(1 + h * 0.06)}" opacity="${o.lineOp || 0.55}"/>`;
    // staggered joints
    const n = Math.round(W / (o.joint || 240)), off = rng.range(0, W / n);
    for (let k = 0; k < n; k++) { const x = (off + k * (W / n) + rng.range(-30, 30) + W) % W; b += tile(x, 2, X => `<path d="M${f(X)},${f(y + 1)} V${f(y2 - 1)}" stroke="${o.line}" stroke-width="${f(1 + h * 0.05)}" opacity="${o.lineOp || 0.55}"/>`); }
    // a few soft grain streaks
    for (let k = 0; k < 6; k++) { const x = rng.range(0, W), l = rng.range(60, 180) * (0.6 + h / 40); b += tile(x, l, X => `<path d="M${f(X)},${f(y + h * 0.5)} q${f(l / 2)},${f(-h * 0.12)} ${f(l)},0" fill="none" stroke="${o.grain}" stroke-width="${f(1 + h * 0.05)}" stroke-linecap="round" opacity=".35"/>`); }
    y = y2; h = Math.min(h * 1.16 + 1, 40); i++;
  }
  return b;
}
function skirting(col, line, top = HZ - 14) {
  return `<rect x="-2" y="${top}" width="${W + 4}" height="${HZ + 8 - top}" fill="${col}"/><path d="M-2,${top} H${W + 2}" stroke="${line}" stroke-width="3"/><path d="M-2,${top + 5} H${W + 2}" stroke="${lite(col, 0.5)}" stroke-width="2"/>` +
    `<path d="M-2,${HZ + 6} H${W + 2}" stroke="${line}" stroke-width="3"/>`;
}
function rug(cx, cy, rx, ry, rings, o = {}) {
  let s = `<ellipse cx="${cx}" cy="${cy + 6}" rx="${rx + 6}" ry="${ry + 4}" fill="${o.shadow || '#000000'}" opacity=".07"/>`;
  rings.forEach(([col, k], i) => { s += `<ellipse cx="${cx}" cy="${cy}" rx="${f(rx * k)}" ry="${f(ry * k)}" fill="${col}"${i === 0 && o.line ? ` stroke="${o.line}" stroke-width="3"` : ''}/>`; });
  if (o.stitch) s += `<ellipse cx="${cx}" cy="${cy}" rx="${f(rx - 10)}" ry="${f(ry - 6)}" fill="none" stroke="${o.stitch}" stroke-width="2.5" stroke-dasharray="10 8" opacity=".8"/>`;
  return s;
}
function floorBlocks() {
  const rng = RNG(301);
  let defs = lin('fl', [[0, '#dcc6a4'], [0.25, '#e4d0b0'], [1, '#e8d6b8']]);
  let b = `<rect x="-2" y="${HZ}" width="${W + 4}" height="${540 - HZ}" fill="url(#fl)"/>`;
  b += boards(rng, { line: '#c9b08c', grain: '#d4bc98', alt: '#eadbc0', altOp: 0.4, joint: 260 });
  b += skirting('#f4efe4', '#b8a88c');
  b += `<rect x="-2" y="${HZ + 7}" width="${W + 4}" height="10" fill="#a08566" opacity=".12"/>`;
  b += rug(960, 312, 520, 66, [['#cfe4d8', 1], ['#d9ebe0', 0.84], ['#cfe4d8', 0.64], ['#dcede3', 0.44]], { line: '#b5d0c0', stitch: '#eef7f1' });
  // the round rug's repeated copy (tile partner) is not needed: rx 520 stays within the 1920 tile
  return svg(W, 540, b, defs);
}
function floorPlush() {
  const rng = RNG(302);
  let defs = lin('fl', [[0, '#e4d6cc'], [0.25, '#ebdfd4'], [1, '#efe5db']]);
  let b = `<rect x="-2" y="${HZ}" width="${W + 4}" height="${540 - HZ}" fill="url(#fl)"/>`;
  // fluffy carpet: lots of soft little curls, sparser and bigger toward the viewer
  let curls = '';
  for (let i = 0; i < 480; i++) {
    const y = HZ + 10 + Math.pow(rng.next(), 0.9) * (540 - HZ - 4), k = 0.5 + (y - HZ) / 300, x = rng.range(0, W);
    const col = rng.next() < 0.5 ? '#f6eee6' : '#dccbbf';
    curls += tile(x, 10, X => `<path d="M${f(X)},${f(y)} q${f(3 * k)},${f(-4 * k)} ${f(6 * k)},0" fill="none" stroke="${col}" stroke-width="${f(1.6 * k)}" stroke-linecap="round" opacity=".7"/>`);
  }
  b += curls;
  b += skirting('#f8eef5', '#cfa9c8');
  b += `<rect x="-2" y="${HZ + 7}" width="${W + 4}" height="10" fill="#b79bb4" opacity=".14"/>`;
  // a big soft round play mat
  b += rug(960, 310, 500, 64, [['#e5d9ef', 1], ['#ece3f3', 0.78], ['#e5d9ef', 0.56]], { line: '#d3c3e2', stitch: '#f7f2fb' });
  // floor cushions near the wall (between the back-row toy boxes, low contrast)
  const cush = (x, y, w, col) => tile(x, w, X => `<ellipse cx="${X}" cy="${y + 8}" rx="${w * 0.55}" ry="${w * 0.14}" fill="#000" opacity=".05"/>` + `<path d="M${X - w / 2},${y} Q${X - w / 2 - 6},${y - w * 0.2} ${X - w / 2 + 6},${y - w * 0.26} Q${X},${y - w * 0.36} ${X + w / 2 - 6},${y - w * 0.26} Q${X + w / 2 + 6},${y - w * 0.2} ${X + w / 2},${y} Q${X},${y + w * 0.12} ${X - w / 2},${y}Z" fill="${col}" ${st(dark(col, 0.2), 2.5)}/>` + `<circle cx="${X}" cy="${y - w * 0.13}" r="3" fill="${dark(col, 0.2)}"/>`);
  for (const [sx, y, w, col] of [[-120, 238, 80, '#f3d6de'], [110, 232, 64, '#d6e4f2'], [850, 236, 76, '#d9ecdc'], [-420, 240, 90, '#efe0f6'], [1180, 238, 70, '#f7e2cf']]) b += cush(SX(sx), y, w, col);
  return svg(W, 540, b, defs);
}
function floorTrains() {
  const rng = RNG(303);
  let defs = lin('fl', [[0, '#d2b996'], [0.25, '#dac4a2'], [1, '#e0ccac']]);
  let b = `<rect x="-2" y="${HZ}" width="${W + 4}" height="${540 - HZ}" fill="url(#fl)"/>`;
  b += boards(rng, { line: '#bfa37e', grain: '#ccb28e', alt: '#e2cfb0', altOp: 0.35, joint: 220 });
  b += skirting('#e9f6f0', '#7fb3a4');
  b += `<rect x="-2" y="${HZ + 7}" width="${W + 4}" height="10" fill="#8e7a5c" opacity=".14"/>`;
  // wooden toy train track oval (wide, flat), centred under the play area
  const cx = 960, cy = 318, rx = 560, ry = 74;
  let tr = `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="#e8d8bc" stroke-width="26"/>`;
  // grooves
  tr += `<ellipse cx="${cx}" cy="${cy}" rx="${rx - 6}" ry="${ry - 4}" fill="none" stroke="#c7ad88" stroke-width="2.5"/><ellipse cx="${cx}" cy="${cy}" rx="${rx + 6}" ry="${ry + 4}" fill="none" stroke="#c7ad88" stroke-width="2.5"/>`;
  tr += `<ellipse cx="${cx}" cy="${cy}" rx="${rx + 13}" ry="${ry + 13}" fill="none" stroke="#b89c78" stroke-width="2" opacity=".7"/><ellipse cx="${cx}" cy="${cy}" rx="${rx - 13}" ry="${ry - 13}" fill="none" stroke="#b89c78" stroke-width="2" opacity=".7"/>`;
  // track joints
  for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2, x0 = cx + Math.cos(a) * (rx - 13), y0 = cy + Math.sin(a) * (ry - 13), x1 = cx + Math.cos(a) * (rx + 13), y1 = cy + Math.sin(a) * (ry + 13); tr += `<path d="M${f(x0)},${f(y0)} L${f(x1)},${f(y1)}" stroke="#c7ad88" stroke-width="2"/>`; }
  b += tr;
  // a little station platform and some stray marbles near the wall
  b += tile(SX(-240), 80, X => rr(X - 70, 222, 140, 16, 4, `fill="#cfe7de" ${st('#7fb3a4', 2.5)}`) + rr(X - 60, 238, 120, 6, 2, `fill="#a9cfc2"`));
  for (const [sx, y, col] of [[40, 250, '#8fb8d8'], [880, 262, '#e99a8a'], [-60, 268, '#86bfa0'], [1120, 252, '#c6a8d6']]) b += tile(SX(sx), 10, X => `<circle cx="${X}" cy="${y}" r="5" fill="${col}" ${st(dark(col, 0.3), 1.5)}/><circle cx="${X - 1.6}" cy="${y - 1.6}" r="1.5" fill="#fff"/>`);
  return svg(W, 540, b, defs);
}
function floorAttic() {
  const rng = RNG(304);
  let defs = lin('fl', [[0, '#4c5192'], [0.3, '#575c9c'], [1, '#5e63a2']]);
  let b = `<rect x="-2" y="${HZ}" width="${W + 4}" height="${540 - HZ}" fill="url(#fl)"/>`;
  b += boards(rng, { line: '#464a88', grain: '#5c61a0', alt: '#5a5f9f', altOp: 0.5, joint: 340 });
  b += skirting('#5a5f9e', '#343b74');
  b += `<rect x="-2" y="${HZ + 7}" width="${W + 4}" height="10" fill="#262c5e" opacity=".22"/>`;
  // skylight moonlight patch on the floor (stage x ~ 640–860)
  b += tile(SX(760), 220, X => `<path d="M${X - 170},250 L${X + 130},250 L${X + 210},300 L${X - 120},300Z" fill="#9aa2e0" opacity=".12"/>`);
  // star rug
  b += rug(960, 314, 500, 64, [['#6c70b0', 1], ['#7479b6', 0.8]], { line: '#4a4f8e', stitch: '#9399d0', shadow: '#10143a' });
  let stars = '';
  const r2 = RNG(9);
  for (let i = 0; i < 26; i++) {
    const a = r2.range(0, Math.PI * 2), d = Math.sqrt(r2.next()) * 0.86, x = 960 + Math.cos(a) * 500 * d, y = 314 + Math.sin(a) * 64 * d;
    stars += `<path d="${star5(x, y, r2.range(5, 8), r2.range(0, 30))}" transform="translate(0,${f(y * 0.6)}) scale(1,0.4)" fill="#a7acdc" opacity=".8"/>`;
  }
  b += stars;
  return svg(W, 540, b, defs);
}

// ======================================================================
// NEAR (960×540 edge frame; keep x 120–840, y 70–540 clear)
// Every piece is complete inside 0..960 × 0..540 (render draws this layer over the stage only,
// so anything crossing the stage edge would show a hard cut on wide or tall screens). Only strings reach y 0.
// ======================================================================
function nearBlocks() {
  const B = ['#e98478', '#6fa8d6', '#8cc47a', '#b996d8', '#f0a36e'];
  let b = '';
  const towerN = (x, y, sizes, seed) => { let g = ''; const jit = [0, 5, -4, 3]; sizes.forEach((s, i) => { g += block(x - s / 2 + jit[i % 4], y, s, B[(seed + i) % 5], { sw: 3, shape: ['sq', 'circle', 'tri'][(i + seed) % 3] }); y -= s; }); return g; };
  b += `<ellipse cx="62" cy="538" rx="62" ry="6" fill="#8a6a46" opacity=".18"/><ellipse cx="898" cy="538" rx="62" ry="6" fill="#8a6a46" opacity=".18"/>`;
  b += towerN(50, 538, [84, 68, 54], 0) + block(88, 538, 26, B[3], { sw: 2.5, shape: 'circle' });
  b += towerN(906, 538, [80, 66, 52, 40], 2) + block(846, 538, 26, B[0], { sw: 2.5, shape: 'tri' });
  // paper bunting pinned in the top corners
  const bunt = (x0, x1, y0, y1, dir) => {
    let g = `<path d="M${x0},${y0} Q${(x0 + x1) / 2},${(y0 + y1) / 2 + 26} ${x1},${y1}" fill="none" stroke="#8d7a66" stroke-width="2.5"/>`;
    for (let i = 0; i < 5; i++) {
      const t = (i + 0.5) / 5, x = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * (x0 + x1) / 2 + t * t * x1, y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * ((y0 + y1) / 2 + 26) + t * t * y1;
      const c = B[(i + (dir > 0 ? 0 : 2)) % 5];
      g += `<path d="M${f(x - 13)},${f(y - 2)} L${f(x + 13)},${f(y - 2)} L${f(x)},${f(y + 24)}Z" fill="${c}" ${st(dark(c, 0.3), 2)}/>`;
    }
    return g + `<circle cx="${x0}" cy="${y0}" r="5" fill="#c9b08c" ${st('#8d7a66', 2)}/><circle cx="${x1}" cy="${y1}" r="5" fill="#c9b08c" ${st('#8d7a66', 2)}/>`;
  };
  b += bunt(10, 214, 12, 6, 1) + bunt(950, 746, 12, 6, -1);
  return svg(960, 540, b);
}
function nearPlush() {
  let b = '';
  const pil = (x, y, w, h, col, rot) => { const L = dark(col, 0.3); return `<g transform="rotate(${rot} ${x} ${y})"><path d="M${x - w / 2},${y - h / 2 + 8} Q${x},${y - h / 2 - 12} ${x + w / 2},${y - h / 2 + 8} Q${x + w / 2 + 12},${y} ${x + w / 2},${y + h / 2 - 8} Q${x},${y + h / 2 + 12} ${x - w / 2},${y + h / 2 - 8} Q${x - w / 2 - 12},${y} ${x - w / 2},${y - h / 2 + 8}Z" fill="${col}" ${st(L)}/>` +
    `<path d="M${x - w / 2 + 12},${y - h / 2 + 12} Q${x},${y - h / 2 - 2} ${x + w / 2 - 12},${y - h / 2 + 12} Q${x + w / 2 + 2},${y} ${x + w / 2 - 12},${y + h / 2 - 12} Q${x},${y + h / 2 + 2} ${x - w / 2 + 12},${y + h / 2 - 12} Q${x - w / 2 - 2},${y} ${x - w / 2 + 12},${y - h / 2 + 12}Z" fill="none" stroke="${lite(col, 0.45)}" stroke-width="2.5" stroke-dasharray="7 6"/>` +
    `<circle cx="${x}" cy="${y}" r="5" fill="${L}"/></g>`; };
  b += `<ellipse cx="62" cy="534" rx="60" ry="7" fill="#8a5a70" opacity=".15"/><ellipse cx="898" cy="534" rx="60" ry="7" fill="#8a5a70" opacity=".15"/>`;
  b += pil(58, 452, 92, 74, '#f0a8bd', -10) + pil(62, 502, 100, 56, '#9cc8ea', 4);
  b += pil(902, 448, 88, 74, '#a8d8b4', 12) + pil(898, 500, 100, 56, '#f2c39a', -5);
  // a little fabric swag (valance) pinned in each top corner
  const swag = (x0, x1) => {
    const m = (x0 + x1) / 2, dir = x1 > x0 ? 1 : -1;
    return `<path d="M${x0},10 Q${m},70 ${x1},10 Q${m},44 ${x0},10Z" fill="#f6d2e2" ${st('#d49ab4')}/>` +
      `<path d="M${x0},12 Q${x0 + dir * 18},70 ${x0 + dir * 8},120 Q${x0 + dir * 26},104 ${x0 + dir * 30},120 Q${x0 + dir * 34},60 ${x0},12Z" fill="#f2c4d8" ${st('#d49ab4')}/>` +
      `<path d="M${x0 + dir * 30},26 Q${m},58 ${x1 - dir * 20},20" fill="none" stroke="#e3b4c9" stroke-width="3" stroke-linecap="round"/>` +
      `<circle cx="${x0}" cy="12" r="9" fill="#c9a6e2" ${st('#9a78b4', 2.5)}/><circle cx="${x1}" cy="12" r="7" fill="#c9a6e2" ${st('#9a78b4', 2.5)}/>`;
  };
  b += swag(14, 230) + swag(946, 730);
  return svg(960, 540, b);
}
function nearTrains() {
  let b = '';
  // tunnel (a small grassy hill with a stone arch) at the bottom left
  b += `<ellipse cx="60" cy="536" rx="60" ry="7" fill="#4f6a5a" opacity=".2"/>`;
  b += `<path d="M6,538 Q2,420 60,410 Q118,420 114,538Z" fill="#8cc49a" ${st('#4f8a63')}/>`;
  b += `<path d="M28,538 V488 Q60,450 92,488 V538Z" fill="#3c4a54" ${st('#2c3640')}/>`;
  for (let i = 0; i < 7; i++) { const a = Math.PI + i * Math.PI / 6, x = 60 + Math.cos(a) * 38, y = 492 + Math.sin(a) * 36; b += rr(x - 8, y - 5.5, 16, 11, 3, `fill="#d9c3a0" ${st('#8e7a5c', 2)}`); }
  b += `<path d="M22,430 Q50,414 92,420" fill="none" stroke="#b5e0be" stroke-width="5" stroke-linecap="round"/>`;
  for (const [x, y, r] of [[30, 420, 12], [88, 422, 10]]) b += `<circle cx="${x}" cy="${y}" r="${r}" fill="#7ab889" ${st('#4f8a63', 2.5)}/>`;
  // signal post at the right
  b += rr(892, 300, 14, 226, 4, `fill="#a9aec4" ${st('#5f6580')}`) + rr(868, 288, 62, 30, 6, `fill="#f4efe4" ${st('#5f6580')}`) + `<path d="M876,296 L922,310 M876,310 L922,296" stroke="#e98478" stroke-width="5" stroke-linecap="round"/>`;
  b += rr(874, 330, 50, 104, 14, `fill="#4c5268" ${st('#2f3448')}`);
  for (const [y, c] of [[356, '#f28b7c'], [382, '#f5d08a'], [408, '#8fdcaa']]) b += `<circle cx="899" cy="${y}" r="10" fill="${c}" ${st('#2f3448', 2)}/><circle cx="895" cy="${y - 3}" r="3" fill="#ffffff" opacity=".7"/>`;
  b += rr(866, 514, 66, 24, 6, `fill="#8e7a5c" ${st('#5e4f3a')}`);
  // garland of tiny flags pinned in the top corners
  const flags = (x0, x1, dir) => { let g = `<path d="M${x0},10 Q${(x0 + x1) / 2},40 ${x1},6" fill="none" stroke="#5f6580" stroke-width="2.5"/>`; for (let i = 0; i < 5; i++) { const t = (i + 0.5) / 5, x = x0 + (x1 - x0) * t, y = 10 + 30 * t * (1 - t) * 2 - 2 * t; const c = ['#e98478', '#86bfa0', '#8fb8d8', '#e7b37f', '#c6a8d6'][(i + (dir > 0 ? 0 : 2)) % 5]; g += rr(x - 9, y, 18, 20, 3, `fill="${c}" ${st(dark(c, 0.3), 2)}`); } return g + `<circle cx="${x0}" cy="10" r="5" fill="#a9aec4" ${st('#5f6580', 2)}/><circle cx="${x1}" cy="6" r="5" fill="#a9aec4" ${st('#5f6580', 2)}/>`; };
  b += flags(10, 200, 1) + flags(950, 760, -1);
  return svg(960, 540, b);
}
function nearAttic() {
  let b = '';
  // star mobiles hanging on strings from the roof, in both top corners
  const mob = (cx, y, items) => {
    let g = `<path d="M${cx},0 V${y}" stroke="#c7c2ec" stroke-width="2"/><path d="M${cx - 40},${y} Q${cx},${y - 8} ${cx + 40},${y}" fill="none" stroke="#c7a77e" stroke-width="3.5" stroke-linecap="round"/>`;
    for (const [dx, l, kind] of items) {
      const x = cx + dx;
      g += `<path d="M${x},${y - (dx ? 0 : 4)} V${y + l}" stroke="#c7c2ec" stroke-width="1.8"/>`;
      g += kind === 's' ? `<path d="${star5(x, y + l + 12, 13, 6)}" fill="#f1eeff" ${st('#9a96d0', 2.5)}/>` : `<path d="${moonD(x, y + l + 13, 13)}" fill="#f1eeff" ${st('#9a96d0', 2.5)}/>`;
    }
    return g;
  };
  b += mob(62, 120, [[-40, 30, 's'], [0, 52, 'm'], [40, 22, 's']]) + mob(898, 96, [[-40, 22, 's'], [0, 44, 's'], [40, 30, 'm']]);
  // stacks of old star-painted toy boxes in the bottom corners
  const ch = (x, y, w, h, col) => rr(x, y - h, w, h, 6, `fill="${col}" ${st(dark(col, 0.35))}`) + `<path d="M${x + w * 0.5 - 8},${y - h} v${h}" stroke="${lite(col, 0.3)}" stroke-width="5"/>` + `<path d="${star5(x + w * 0.25, y - h * 0.5, 9, 0)}" fill="${lite(col, 0.55)}"/>`;
  b += `<ellipse cx="62" cy="536" rx="64" ry="7" fill="#10143a" opacity=".3"/><ellipse cx="898" cy="536" rx="64" ry="7" fill="#10143a" opacity=".3"/>`;
  b += ch(4, 538, 112, 74, '#8a7fc0') + ch(14, 464, 84, 52, '#6f8fc4');
  b += ch(844, 538, 112, 80, '#6f8fc4') + ch(866, 458, 80, 48, '#a07db8');
  return svg(960, 540, b);
}

// ======================================================================
// TOY BOXES (170×90, anchor = rim centre (85,45))
// back  = contact shadow + full top rim + dark inside (+ things standing behind, e.g. a lid).
// front = "throat" fade over the opening below the clip line (by+4s) + front part of the rim + front wall + detail.
// Toys (140 wide) are clipped to y < 49 in box space.
// ======================================================================
const CX = 85, CY = 45;
// rectangular box (crate / wagon / chest): outer top rim and inner opening as rounded rects
const OR = { x: 12, y: 22, w: 146, h: 40, r: 10 }, IR = { x: 24, y: 30, w: 122, h: 24, r: 6 };
const rrD = R => { const { x, y, w, h, r } = R; return `M${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x + r}Q${x},${y + h} ${x},${y + h - r}V${y + r}Q${x},${y} ${x + r},${y}Z`; };
function rectBox(o) {
  const defs = lin('th', [[0, o.hole, 0], [1, o.hole, 1]], 0, CY - 4, 0, CY + 4, 'userSpaceOnUse') +
    `<clipPath id="fr"><rect x="0" y="${CY + 1}" width="170" height="60"/></clipPath><clipPath id="in"><path d="${rrD(IR)}"/></clipPath>` + (o.defs || '');
  const wallTop = OR.y + OR.h - 10, wallBot = o.wallBot || 82;
  // ---- back
  let back = `<ellipse cx="${CX}" cy="${wallBot - 4}" rx="80" ry="12" fill="${o.shadow}" opacity=".22"/>`;
  back += o.behind || '';
  back += `<path d="${rrD(OR)}" fill="${o.rim}" ${st(o.line)}/>`;
  back += `<path d="M${OR.x + 10},${OR.y + 4} H${OR.x + OR.w - 10}" stroke="${o.rimHi}" stroke-width="3" stroke-linecap="round"/>`;
  back += o.backDeco || '';
  back += `<path d="${rrD(IR)}" fill="${o.hole}" ${st(o.line)}/>`;
  back += `<g clip-path="url(#in)"><rect x="${IR.x}" y="${IR.y}" width="${IR.w}" height="9" fill="${o.inner}"/><path d="M${IR.x},${IR.y + 9} H${IR.x + IR.w}" stroke="${o.hole}" stroke-width="2" opacity=".6"/></g>`;
  // ---- front
  let front = `<g clip-path="url(#in)"><rect x="${IR.x}" y="${CY - 4}" width="${IR.w}" height="${IR.h}" fill="url(#th)"/></g>`;
  // front wall (below the rim)
  front += `<path d="M${OR.x},${wallTop} V${wallBot - 6} Q${OR.x},${wallBot} ${OR.x + 6},${wallBot} H${OR.x + OR.w - 6} Q${OR.x + OR.w},${wallBot} ${OR.x + OR.w},${wallBot - 6} V${wallTop}Z" fill="${o.wall}" ${st(o.line)}/>`;
  front += o.wallDeco || '';
  // front half of the top rim (rim minus opening, y > CY)
  front += `<g clip-path="url(#fr)"><path d="${rrD(OR)} ${rrD(IR)}" fill="${o.rim}" fill-rule="evenodd"/><path d="${rrD(OR)}" fill="none" ${st(o.line)}/><path d="${rrD(IR)}" fill="none" ${st(o.line)}/></g>`;
  front += `<path d="M${IR.x + 4},${IR.y + IR.h + 4} H${IR.x + IR.w - 4}" stroke="${o.rimHi}" stroke-width="2.5" stroke-linecap="round" opacity=".8"/>`;
  front += o.detail || '';
  return { back: svg(170, 90, back, `<clipPath id="in"><path d="${rrD(IR)}"/></clipPath>`), front: svg(170, 90, front, defs) };
}
function boxBlocks() {
  // natural-wood crate with painted block faces (no letters) and a little block in front
  const line = '#7e5f42', wall = '#d4ae84';
  let wallDeco = `<path d="M${OR.x + 2},64 H${OR.x + OR.w - 2} M${OR.x + 2},73 H${OR.x + OR.w - 2}" stroke="#b48c62" stroke-width="2"/>`;
  wallDeco += rr(OR.x, 52, 14, 30, 4, `fill="#bf9670" ${st(line, 2.5)}`) + rr(OR.x + OR.w - 14, 52, 14, 30, 4, `fill="#bf9670" ${st(line, 2.5)}`);
  for (const [x, c, sh] of [[42, '#7fb2de', 'c'], [77, '#ec8f80', 's'], [112, '#94c784', 't']]) {
    wallDeco += rr(x, 59, 18, 18, 3, `fill="${c}" ${st(dark(c, 0.3), 2)}`);
    wallDeco += sh === 'c' ? `<circle cx="${x + 9}" cy="68" r="4.5" fill="${lite(c, 0.5)}"/>` : sh === 't' ? `<path d="M${x + 9},62.5 L${x + 14.5},73 L${x + 3.5},73Z" fill="${lite(c, 0.5)}"/>` : rr(x + 4.5, 63.5, 9, 9, 1.5, `fill="none" stroke="${lite(c, 0.5)}" stroke-width="2"`);
  }
  const detail = block(140, 88, 20, '#b996d8', { sw: 2.2, shape: 'circle' });
  return rectBox({ shadow: '#5a4128', rim: '#e3c49c', rimHi: '#f2dcbc', line, hole: '#3a2a22', inner: '#6e5240', wall, wallDeco, detail });
}
function boxTrains() {
  // open toy train wagon: red body, cream trim, dark chassis and two wheel pairs
  const line = '#8a3a32', wall = '#df6e5a';
  let wallDeco = `<path d="M${OR.x + 2},60 H${OR.x + OR.w - 2}" stroke="#f4e3cc" stroke-width="4"/>`;
  for (let x = 30; x <= 140; x += 22) wallDeco += `<circle cx="${x}" cy="70" r="2.2" fill="#f4c2b2"/>`;
  wallDeco += `<path d="M${OR.x + 14},${54} V78 M${OR.x + OR.w - 14},54 V78" stroke="${line}" stroke-width="2" opacity=".5"/>`;
  const wheel = x => `<circle cx="${x}" cy="82" r="7.5" fill="#4a5470" ${st('#2c3348', 2.5)}/><circle cx="${x}" cy="82" r="2.5" fill="#c4c9d8"/>`;
  const detail = rr(20, 76, 130, 5, 2, `fill="#3c4258"`) + wheel(36) + wheel(58) + wheel(112) + wheel(134) +
    `<path d="M${OR.x - 2},70 h-6 M${OR.x + OR.w + 2},70 h6" stroke="#4a5470" stroke-width="4" stroke-linecap="round"/>`;
  return rectBox({ shadow: '#4a3030', rim: '#ec8a74', rimHi: '#f8c2b0', line, hole: '#3a2026', inner: '#7a3a3a', wall, wallDeco, detail, wallBot: 78 });
}
function boxAttic() {
  // star-painted wooden chest; the open lid stands behind (back layer)
  const line = '#6a3a30', wall = '#b0664f';
  const lid = `<path d="M18,30 L22,6 Q24,-2 34,0 L136,0 Q146,-2 148,6 L152,30Z" fill="#9a5644" ${st(line)}/>` +
    `<path d="M28,26 L31,9 Q32,5 38,5 L132,5 Q138,5 139,9 L142,26Z" fill="#c98068"/>` +
    `<path d="${star5(48, 16, 6, 0)}" fill="#f4e6b8"/><path d="${star5(122, 16, 6, 10)}" fill="#f4e6b8"/>` +
    `<path d="M22,8 L148,8" stroke="#e0c59a" stroke-width="3" opacity=".7"/>`;
  let wallDeco = `<path d="M${OR.x + 26},53 V80 M${OR.x + OR.w - 26},53 V80" stroke="#e0c59a" stroke-width="5"/>`;
  for (const [x, y, r] of [[28, 70, 5], [62, 64, 4], [108, 66, 4], [142, 70, 5], [84, 75, 3]]) wallDeco += `<path d="${star5(x, y, r, 8)}" fill="#f4e6b8"/>`;
  const detail = rr(76, 58, 18, 16, 4, `fill="#e0c59a" ${st('#8a6a44', 2)}`) + `<path d="${star5(85, 66, 5.5, 0)}" fill="#fff6d4" ${st('#8a6a44', 1.2)}/>`;
  return rectBox({ shadow: '#10143a', rim: '#c47a5f', rimHi: '#e3a88c', line, hole: '#2a1824', inner: '#6a3a3a', wall, wallDeco, detail, behind: lid });
}
function boxPlush() {
  // round fabric toy bin (ellipse rim, as the fork's burrows) with a stitched band and a pom-pom
  const RX = 72, RY = 24, OX = 56, OY = 15, D = 26;
  const line = '#3f7f7a', fab = '#7cc2ba', fabD = '#63aca4', band = '#f6ead8';
  const defs = lin('th', [[0, '#24343a', 0], [1, '#24343a', 1]], 0, CY - 3, 0, CY + 5, 'userSpaceOnUse');
  let back = `<ellipse cx="${CX}" cy="${CY + D + 2}" rx="${RX + 6}" ry="${RY - 8}" fill="#5a4040" opacity=".18"/>`;
  back += `<ellipse cx="${CX}" cy="${CY}" rx="${RX}" ry="${RY}" fill="#8fd0c8" ${st(line)}/><path d="M${CX - RX + 12},${CY - 9} Q${CX},${CY - RY - 4} ${CX + RX - 12},${CY - 9}" fill="none" stroke="#c4ece6" stroke-width="3" stroke-linecap="round"/>`;
  back += `<ellipse cx="${CX}" cy="${CY}" rx="${RX - 7}" ry="${RY - 4}" fill="none" stroke="${band}" stroke-width="2" stroke-dasharray="5 4"/>`;
  back += `<ellipse cx="${CX}" cy="${CY}" rx="${OX}" ry="${OY}" fill="#24343a" ${st(line)}/>`;
  back += `<path d="M${CX - OX + 4},${CY - 3} A${OX - 4} ${OY - 2} 0 0 1 ${CX + OX - 4},${CY - 3} A${OX - 4} ${OY - 7} 0 0 0 ${CX - OX + 4},${CY - 3}Z" fill="#3f6a6a" opacity=".9"/>`;
  const wallD = `M${CX - RX},${CY} L${CX - RX + 4},${CY + D} A${RX - 4} ${RY - 6} 0 0 0 ${CX + RX - 4},${CY + D} L${CX + RX},${CY} A${RX} ${RY} 0 0 1 ${CX - RX},${CY}Z`;
  let front = `<path d="M${CX - OX},${CY} A${OX} ${OY} 0 0 0 ${CX + OX},${CY}Z" fill="url(#th)"/>`;
  front += `<path d="${wallD}" fill="${fab}" ${st(line)}/>`;
  front += `<clipPath id="wc"><path d="${wallD}"/></clipPath>`;
  // stitched band + soft fold shading
  front += `<g clip-path="url(#wc)"><path d="M${CX - RX},${CY + 8} A${RX} ${RY} 0 0 0 ${CX + RX},${CY + 8} L${CX + RX},${CY + 18} A${RX} ${RY} 0 0 1 ${CX - RX},${CY + 18}Z" fill="${band}"/>` +
    `<path d="M${CX - RX},${CY + 10.5} A${RX} ${RY} 0 0 0 ${CX + RX},${CY + 10.5} M${CX - RX},${CY + 15.5} A${RX} ${RY} 0 0 0 ${CX + RX},${CY + 15.5}" fill="none" stroke="#e7a8b8" stroke-width="1.6" stroke-dasharray="4 3"/>` +
    `<path d="M${CX + 30},${CY} h60 v60 h-60Z" fill="${fabD}" opacity=".45"/><path d="M${CX - 50},${CY + 24} q2,4 0,8 M${CX - 18},${CY + 28} q2,3 0,6 M${CX + 16},${CY + 28} q2,3 0,6" fill="none" stroke="${fabD}" stroke-width="2" stroke-linecap="round"/></g>`;
  front += `<path d="M${CX - RX + 4},${CY + D} A${RX - 4} ${RY - 6} 0 0 0 ${CX + RX - 4},${CY + D}" fill="none" ${st(line)}/>`;
  // front of the rim (lip): a rolled fabric edge
  const lipD = `M${CX - RX},${CY} A${RX} ${RY} 0 0 0 ${CX + RX},${CY} L${CX + OX},${CY} A${OX} ${OY} 0 0 1 ${CX - OX},${CY}Z`;
  front += `<path d="${lipD}" fill="#8fd0c8"/><path d="M${CX - RX},${CY} A${RX} ${RY} 0 0 0 ${CX + RX},${CY}" fill="none" ${st(line)}/><path d="M${CX - OX},${CY} A${OX} ${OY} 0 0 0 ${CX + OX},${CY}" fill="none" ${st(line)}/>`;
  front += `<path d="M${CX - RX + 8},${CY + 4} A${RX - 7} ${RY - 4} 0 0 0 ${CX + RX - 8},${CY + 4}" fill="none" stroke="${band}" stroke-width="2" stroke-dasharray="5 4"/>`;
  // pom-pom + a fabric tag
  front += `<path d="M${CX + 46},${CY + 22} l10,14 l-14,0Z" fill="#f7c3d0" ${st('#c77f94', 2)}/>`;
  front += `<circle cx="${CX + 64}" cy="${CY + 32}" r="9" fill="#f6b4c6" ${st('#c77f94', 2.2)}/><circle cx="${CX + 61}" cy="${CY + 29}" r="3" fill="#ffe2ea"/>`;
  return { back: svg(170, 90, back), front: svg(170, 90, front, defs) };
}

// ======================================================================
// PARTICLES
// ======================================================================
function particles() {
  const p = {};
  p.plane = svg(48, 32,
    `<path d="M46,14 L3,4 L16,15Z" fill="#ffffff" ${st('#8fa8c4', 1.8)}/><path d="M46,14 L16,15 L10,28Z" fill="#dbe7f3" ${st('#8fa8c4', 1.8)}/><path d="M46,14 L16,15 L19,20Z" fill="#b9cde2" ${st('#8fa8c4', 1.4)}/><path d="M16,15 L22,17" stroke="#8fa8c4" stroke-width="1.2"/>`);
  p.feather = svg(32, 32,
    `<g transform="rotate(-30 16 16)"><path d="M16,2 C24,6 25,18 17,28 L15,28 C8,18 8,6 16,2Z" fill="#fbeef4" ${st('#d7a9bd', 1.6)}/>` +
    `<path d="M16,4 Q17,16 16,30" fill="none" stroke="#c48aa4" stroke-width="1.5" stroke-linecap="round"/>` +
    `<path d="M16.5,9 l5,-2 M16.8,14 l6,-2 M16.8,19 l5,-1.5 M15.6,11 l-5,-2 M15.6,16 l-5.5,-1.5 M15.8,21 l-4.5,-1" stroke="#e5c3d2" stroke-width="1.1" stroke-linecap="round"/></g>`);
  p.bubble = svg(32, 32,
    `<circle cx="16" cy="16" r="14" fill="url(#bb)" stroke="#a7d4ef" stroke-width="1.6" opacity=".95"/><path d="M6,13 A10.5 10.5 0 0 1 13,6" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round"/><circle cx="21" cy="22" r="2" fill="#ffffff" opacity=".8"/>` +
    `<path d="M26,18 A10 10 0 0 1 18,26" fill="none" stroke="#f2b6dc" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>`,
    rad('bb', [[0, '#ffffff', 0.05], [0.75, '#cdeaff', 0.18], [1, '#bfe0ff', 0.45]]));
  p.confetti_0 = svg(16, 16, `<rect x="4" y="2" width="8" height="12" rx="1.5" fill="#ff8a7a" stroke="#d65f52" stroke-width="1.2" transform="rotate(18 8 8)"/><rect x="5.5" y="3.5" width="2" height="9" rx="1" fill="#ffc2b8" transform="rotate(18 8 8)"/>`);
  p.confetti_1 = svg(16, 16, `<path d="M8,1.5 L14.5,13.5 L1.5,13.5Z" fill="#5cc8c0" stroke="#348f88" stroke-width="1.2" stroke-linejoin="round"/><path d="M8,5 L10.5,10" stroke="#a6ebe4" stroke-width="1.4" stroke-linecap="round"/>`);
  p.steam = svg(64, 48,
    `<g fill="url(#sm)"><circle cx="20" cy="28" r="15"/><circle cx="36" cy="20" r="17"/><circle cx="48" cy="30" r="13"/><circle cx="32" cy="34" r="12"/></g>` +
    `<path d="M24,18 Q30,10 38,12" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" opacity=".7"/>`,
    rad('sm', [[0, '#ffffff', 0.9], [0.65, '#f4f8fb', 0.6], [1, '#eef4f8', 0]]));
  p.balloon = svg(40, 60,
    `<path d="M20,46 Q16,52 22,55 Q26,57 21,60" fill="none" stroke="#c7c2ec" stroke-width="1.5" stroke-linecap="round"/>` +
    `<path d="M20,2 C32,2 37,12 37,20 C37,32 27,41 20,42 C13,41 3,32 3,20 C3,12 8,2 20,2Z" fill="#ff8f78" ${st('#c95f4e', 2)}/>` +
    `<path d="M17,42 L23,42 L24,46 L16,46Z" fill="#e06e5c" ${st('#c95f4e', 1.5)}/>` +
    `<ellipse cx="13" cy="14" rx="4" ry="7" fill="#ffd3c6" opacity=".85" transform="rotate(20 13 14)"/>`);
  p.glow = svg(24, 24, `<circle cx="12" cy="12" r="12" fill="url(#gl)"/><circle cx="12" cy="12" r="2.8" fill="#fffdf2"/>`,
    rad('gl', [[0, '#fff8e6', 0.95], [0.3, '#fff2d8', 0.5], [1, '#fff2d8', 0]]));
  p.sparkle = svg(32, 32, `<path d="${twinkle(16, 16, 15, 0.16)}" fill="#fffbea" stroke="#efd9a8" stroke-width="1.5" stroke-linejoin="round"/><path d="${twinkle(16, 16, 7, 0.2)}" fill="#ffffff" transform="rotate(45 16 16)"/><circle cx="16" cy="16" r="2.6" fill="#ffffff"/>`);
  p.star_tw = svg(24, 24, `<circle cx="12" cy="12" r="8" fill="url(#st)"/><path d="${twinkle(12, 12, 11, 0.18)}" fill="#f4f2ff"/><circle cx="12" cy="12" r="2" fill="#ffffff"/>`,
    rad('st', [[0, '#dfe4ff', 0.8], [1, '#dfe4ff', 0]]));
  return p;
}

// ---------- main ----------
const FLOORS = {
  blocks: { sky: skyBlocks, far: farBlocks, floor: floorBlocks, near: nearBlocks, box: boxBlocks },
  plush: { sky: skyPlush, far: farPlush, floor: floorPlush, near: nearPlush, box: boxPlush },
  trains: { sky: skyTrains, far: farTrains, floor: floorTrains, near: nearTrains, box: boxTrains },
  attic: { sky: skyAttic, far: farAttic, floor: floorAttic, near: nearAttic, box: boxAttic },
};
const sizes = [];
for (const [name, F] of Object.entries(FLOORS)) {
  const bx = F.box();
  const out = { sky: F.sky(), far: F.far(), floor: F.floor(), near: F.near(), burrow_back: bx.back, burrow_front: bx.front };
  for (const [k, s] of Object.entries(out)) {
    if (/<text|<image|<script|href=|feGaussianBlur/.test(s)) throw new Error(`forbidden element in ${name}/${k}`);
    sizes.push([`${name}/${k}.svg`, write(path.join(LV, name, `${k}.svg`), s)]);
  }
}
write(path.join(LV, 'palette.json'), JSON.stringify(PAL, null, 2) + '\n');
for (const [k, s] of Object.entries(particles())) sizes.push([`particles/${k}.svg`, write(path.join(PT, `${k}.svg`), s)]);
for (const [n, b] of sizes) if (b > 150 * 1024) console.warn('TOO BIG', n, b);
console.log(sizes.map(([n, b]) => `${n} ${(b / 1024).toFixed(1)}KB`).join('\n'));
