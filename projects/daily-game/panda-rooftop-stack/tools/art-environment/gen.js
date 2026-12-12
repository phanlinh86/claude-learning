// Tofu's Cupcake Skyline: environment art generator (4 planets + particles).
// Writes original, hand-authored SVGs (seeded, deterministic). No <text>, fonts, scripts, <image> or external refs.
// Usage: node gen.js [assetsDir]
// Contract: docs/DESIGN.md §4, §5.2, §5.3.
//  - levels/<zone>/sky.svg     960x540 opaque night gradient + stars + the planet; tiles in x; x 380–580 / y 150–540 calm.
//  - levels/<zone>/far.svg     960x540 city skyline; transparent above ~y 280, opaque below y 470; tiles in x.
//  - levels/<zone>/ground.svg  960x180 rooftop; surface line y 40 (flat everywhere), props only at x < 300 / x > 660,
//                              never above y 0; the last 24 px are the flat `groundBottom` colour.
//  - particles/*.svg           32x32, centred, transparent edges.
// Also writes tools/art-environment/lights.json: {zone: [{x, y, r}]} = lit windows in far.svg coords, so the renderer
// may add a soft twinkle on a few of them (optional).
// Tileability: every shape that crosses an edge is emitted again at ±960 (wrapG / wrap); every wavy line is a sum of
// sines with whole periods over 960 px, so the first and last columns match.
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
const dark = (c, t = 0.35) => mix(c, '#140c2a', t);
const lite = (c, t = 0.3) => mix(c, '#ffffff', t);
const OL = (c, w = 3) => ` stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
const circ = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${extra}/>`;
const ell = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${extra}/>`;
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}"${extra}/>`;
const pth = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const stk = (d, col, w, extra = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const op = a => ` opacity="${a}"`;
const stops = s => s.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a !== undefined ? ` stop-opacity="${a}"` : ''}/>`).join('');
const rad = (id, s, extra = '') => `<radialGradient id="${id}"${extra}>${stops(s)}</radialGradient>`;
const lin = (id, s, x1 = 0, y1 = 0, x2 = 0, y2 = 1, extra = '') => `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"${extra}>${stops(s)}</linearGradient>`;
const glow = (id, col, a = 0.5) => rad(id, [['0', col, a], ['0.4', col, a * 0.45], ['1', col, 0]]);
const star5 = (cx, cy, R, r, rot = -90) => { let d = ''; for (let i = 0; i < 10; i++) { const a = (rot + i * 36) * Math.PI / 180, q = i % 2 ? r : R; d += (i ? 'L' : 'M') + f(cx + Math.cos(a) * q) + ' ' + f(cy + Math.sin(a) * q); } return d + 'Z'; };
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
const write = (rel, s) => { const p = path.join(OUT, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };
let UID = 0; const uid = p => p + (UID++);

// ---------- zone palettes ----------
// sky: top→bottom gradient (DESIGN §5.2); far1 = back row, far2 = front row (both darker than the ground and
// low-contrast); gCap/gTop/gBottom = the rooftop parapet cap, the roof face and the flat colour at the very bottom.
const Z = {
  moon: {
    top: '#1f2a5c', mid: '#2b3772', bot: '#3b4a8a', haze: '#5a6aa8', star: '#fff6dc',
    far1: '#2f3b74', far2: '#252f63', rim: '#6d7cc0', winOff: '#34407a', win: '#ffd98a',
    gCap: '#7480b8', gTop: '#4d5791', gMid: '#3a4379', gBottom: '#272d5a', line: '#2a3164',
  },
  mars: {
    top: '#3a1f4a', mid: '#64305e', bot: '#a0507a', haze: '#c27896', star: '#ffe8e0',
    far1: '#6b3560', far2: '#53284e', rim: '#c8809c', winOff: '#5e2f58', win: '#ffcf86',
    gCap: '#b07890', gTop: '#7c4766', gMid: '#5f3553', gBottom: '#3b2040', line: '#43234a',
  },
  saturn: {
    top: '#2a2060', mid: '#3f2e80', bot: '#6a4aa8', haze: '#8c70c4', star: '#fff4e0',
    far1: '#45348a', far2: '#352873', rim: '#9a84d6', winOff: '#3c2e7c', win: '#ffdc90',
    gCap: '#9484cc', gTop: '#5d4c9c', gMid: '#47397f', gBottom: '#2d2457', line: '#30265e',
  },
  neptune: {
    top: '#0f2f4f', mid: '#1a4566', bot: '#2f6f8f', haze: '#5a98b0', star: '#e8fbff',
    far1: '#1f5472', far1c: '#1f5472', far2: '#17435e', rim: '#6fb0c8', winOff: '#1d4a66', win: '#ffdc8e',
    gCap: '#6aa2b6', gTop: '#38708a', gMid: '#2a5870', gBottom: '#173749', line: '#183e52',
  },
};
const ZONES = Object.keys(Z);
const PLANET = { moon: [235, 138, 68], mars: [748, 150, 58], saturn: [222, 132, 54], neptune: [742, 128, 56] };

// calm column: x 380–580 below y 150 only gets tiny dim stars
const inCalm = (x, y, pad = 0) => x > 380 - pad && x < 580 + pad && y > 150 - pad;
function stars(R, n, y0, y1, col, rmin, rmax, aMin, aMax, avoid) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const x = R() * W, y = y0 + R() * (y1 - y0); let r = rmin + R() * (rmax - rmin), a = aMin + R() * (aMax - aMin);
    if (avoid.some(([ax, ay, ar]) => Math.hypot(x - ax, y - ay) < ar)) continue;
    if (inCalm(x, y, 6)) { r = Math.min(r, 0.9); a = Math.min(a, 0.35); }
    s += wrap(x, r, X => circ(X, y, r, col, op(f(a))));
  }
  return s;
}
function twinkles(R, n, y0, y1, col, rmin, rmax, avoid) {
  let s = '', k = 0, guard = 0;
  while (k < n && guard++ < 800) {
    const x = 16 + R() * (W - 32), y = y0 + R() * (y1 - y0), r = rmin + R() * (rmax - rmin);
    if (inCalm(x, y, 30) || avoid.some(([ax, ay, ar]) => Math.hypot(x - ax, y - ay) < ar)) continue;
    s += circ(x, y, r * 1.3, col, op(0.12)) + pth(twinkle(x, y, r, 0.18), col, op(0.85)); k++;
  }
  return s;
}

// ---------- planets ----------
function moonPlanet(x, y, r) {
  const c = uid('mc'), h = uid('mh');
  let defs = `<clipPath id="${c}"><circle cx="${x}" cy="${y}" r="${r}"/></clipPath>` + glow(h, '#fff0c8', 0.32);
  let o = circ(x, y, r * 2.3, `url(#${h})`) + circ(x, y, r + 7, '#fff3d6', op(0.12));
  o += circ(x, y, r, '#f2e4c0');
  o += `<g clip-path="url(#${c})">`;
  o += circ(x + r * 0.42, y + r * 0.36, r * 1.02, '#e2cfa2', op(0.7));
  for (const [dx, dy, cr] of [[-0.45, -0.38, 0.16], [0.5, -0.5, 0.1], [0.58, 0.18, 0.13], [-0.62, 0.3, 0.09], [0.1, 0.72, 0.1], [-0.2, -0.75, 0.07]]) {
    o += circ(x + dx * r, y + dy * r, cr * r, '#e6d2a4', op(0.8)) + circ(x + dx * r - cr * r * 0.2, y + dy * r - cr * r * 0.2, cr * r * 0.75, '#efdfb8', op(0.8));
  }
  o += '</g>';
  o += circ(x, y, r, 'none', OL('#d8c08c', 3));
  o += ell(x - r * 0.42, y - r * 0.55, r * 0.22, r * 0.1, '#ffffff', op(0.6) + ` transform="rotate(-30 ${f(x - r * 0.42)} ${f(y - r * 0.55)})"`);
  // a sleepy happy face
  const ey = y + r * 0.02, ex = r * 0.3;
  o += stk(`M${f(x - ex - 9)} ${f(ey)}Q${f(x - ex)} ${f(ey + 8)} ${f(x - ex + 9)} ${f(ey)}`, '#8a6a4a', 3.2);
  o += stk(`M${f(x + ex - 9)} ${f(ey)}Q${f(x + ex)} ${f(ey + 8)} ${f(x + ex + 9)} ${f(ey)}`, '#8a6a4a', 3.2);
  o += stk(`M${f(x - 10)} ${f(y + r * 0.32)}Q${f(x)} ${f(y + r * 0.32 + 9)} ${f(x + 10)} ${f(y + r * 0.32)}`, '#8a6a4a', 3);
  o += ell(x - r * 0.52, y + r * 0.26, 9, 5.5, '#ffaab0', op(0.6)) + ell(x + r * 0.52, y + r * 0.26, 9, 5.5, '#ffaab0', op(0.6));
  return { o, defs };
}
function marsPlanet(x, y, r) {
  const c = uid('pc'), h = uid('ph');
  let defs = `<clipPath id="${c}"><circle cx="${x}" cy="${y}" r="${r}"/></clipPath>` + glow(h, '#ff9a6a', 0.4);
  let o = circ(x, y, r * 2.2, `url(#${h})`);
  o += circ(x, y, r, '#e2774f');
  o += `<g clip-path="url(#${c})">`;
  o += pth(`M${x - r} ${f(y - r * 0.2)}Q${f(x - r * 0.3)} ${f(y - r * 0.4)} ${f(x + r * 0.2)} ${f(y - r * 0.18)}T${x + r} ${f(y - r * 0.25)}L${x + r} ${f(y + r * 0.05)}Q${f(x + r * 0.2)} ${f(y + r * 0.12)} ${f(x - r * 0.2)} ${f(y - r * 0.02)}T${x - r} ${f(y + r * 0.02)}Z`, '#c95b3f', op(0.75));
  o += pth(`M${x - r} ${f(y + r * 0.35)}Q${f(x)} ${f(y + r * 0.2)} ${x + r} ${f(y + r * 0.42)}L${x + r} ${f(y + r * 0.58)}Q${f(x)} ${f(y + r * 0.4)} ${x - r} ${f(y + r * 0.52)}Z`, '#f0946a', op(0.7));
  o += circ(x + r * 0.45, y + r * 0.4, r * 1.0, '#a8463a', op(0.35));
  o += ell(x - r * 0.1, y - r * 0.92, r * 0.5, r * 0.2, '#fbe6dc', op(0.85));
  for (const [dx, dy, cr] of [[-0.45, 0.1, 0.12], [0.35, -0.48, 0.09], [0.15, 0.62, 0.08]]) o += circ(x + dx * r, y + dy * r, cr * r, '#b9533c', op(0.8));
  o += '</g>' + circ(x, y, r, 'none', OL('#9c4a3c', 3));
  o += ell(x - r * 0.42, y - r * 0.45, r * 0.2, r * 0.09, '#ffffff', op(0.45) + ` transform="rotate(-35 ${f(x - r * 0.42)} ${f(y - r * 0.45)})"`);
  // little moon friend
  const mx = x - r * 1.55, my = y + r * 0.75;
  o += circ(mx, my, 11, '#c9aaa4', OL('#8a6a70', 2.4)) + circ(mx + 3, my + 2, 3, '#a88a88') + circ(mx - 4, my - 3, 2, '#a88a88');
  return { o, defs };
}
function saturnPlanet(x, y, r) {
  const c = uid('sc'), h = uid('sh');
  const rx = r * 2.05, ry = r * 0.5, tilt = -14;
  let defs = `<clipPath id="${c}"><circle cx="0" cy="0" r="${r}"/></clipPath>` + glow(h, '#ffd98a', 0.36);
  let o = circ(x, y, r * 2.4, `url(#${h})`);
  const arc = (sweep, k, col, w, a) => stk(`M${f(-rx * k)} 0A${f(rx * k)} ${f(ry * k)} 0 0 ${sweep} ${f(rx * k)} 0`, col, w, op(a));
  const ring = sweep => arc(sweep, 1.0, '#e8c98a', 9, 0.9) + arc(sweep, 0.86, '#f8e2b0', 7, 0.95) + arc(sweep, 1.12, '#c9a46a', 4, 0.7) + arc(sweep, 0.76, '#d8b67e', 2.5, 0.6);
  o += `<g transform="translate(${x} ${y}) rotate(${tilt})">`;
  o += ring(1);
  o += circ(0, 0, r, '#f0c264');
  o += `<g clip-path="url(#${c})">`;
  o += rect(-r, -r * 0.55, r * 2, r * 0.16, '#f8d98e', op(0.8)) + rect(-r, -r * 0.18, r * 2, r * 0.2, '#d9a04e', op(0.6)) + rect(-r, r * 0.25, r * 2, r * 0.14, '#f8d98e', op(0.7)) + rect(-r, r * 0.58, r * 2, r * 0.18, '#d9a04e', op(0.55));
  o += circ(r * 0.45, r * 0.4, r * 1.0, '#b77a3a', op(0.3));
  o += '</g>' + circ(0, 0, r, 'none', OL('#b98a40', 3));
  o += ell(-r * 0.42, -r * 0.5, r * 0.22, r * 0.09, '#ffffff', op(0.5) + ` transform="rotate(-25 ${f(-r * 0.42)} ${f(-r * 0.5)})"`);
  o += ring(0);
  o += '</g>';
  return { o, defs };
}
function neptunePlanet(x, y, r) {
  const c = uid('nc'), h = uid('nh');
  let defs = `<clipPath id="${c}"><circle cx="0" cy="0" r="${r}"/></clipPath>` + glow(h, '#8fd2ff', 0.38);
  let o = circ(x, y, r * 2.3, `url(#${h})`);
  const rx = r * 1.7, ry = r * 0.36;
  const arc = (sweep, col, w, a) => stk(`M${f(-rx)} 0A${f(rx)} ${f(ry)} 0 0 ${sweep} ${f(rx)} 0`, col, w, op(a));
  o += `<g transform="translate(${x} ${y}) rotate(18)">`;
  o += arc(1, '#bfe6ff', 3, 0.45);
  o += circ(0, 0, r, '#5aa6dc');
  o += `<g clip-path="url(#${c})">`;
  o += pth(`M${-r} ${f(-r * 0.45)}Q0 ${f(-r * 0.6)} ${r} ${f(-r * 0.42)}L${r} ${f(-r * 0.3)}Q0 ${f(-r * 0.46)} ${-r} ${f(-r * 0.32)}Z`, '#8ccaf0', op(0.8));
  o += pth(`M${-r} ${f(r * 0.1)}Q0 ${f(-r * 0.05)} ${r} ${f(r * 0.12)}L${r} ${f(r * 0.3)}Q0 ${f(r * 0.12)} ${-r} ${f(r * 0.28)}Z`, '#4a8ccc', op(0.7));
  o += ell(r * 0.25, r * 0.48, r * 0.2, r * 0.1, '#3a74b4', op(0.9)) + ell(r * 0.22, r * 0.45, r * 0.12, r * 0.05, '#7ab8e8', op(0.8));
  o += circ(r * 0.42, r * 0.4, r * 1.0, '#2c5c9c', op(0.35));
  o += '</g>' + circ(0, 0, r, 'none', OL('#3a6aa0', 3));
  o += ell(-r * 0.42, -r * 0.5, r * 0.22, r * 0.09, '#ffffff', op(0.5) + ` transform="rotate(-50 ${f(-r * 0.42)} ${f(-r * 0.5)})"`);
  o += arc(0, '#d8f0ff', 3, 0.55);
  o += '</g>';
  return { o, defs };
}
const PLANET_FN = { moon: moonPlanet, mars: marsPlanet, saturn: saturnPlanet, neptune: neptunePlanet };

// soft night cloud (flat bottom), wrap-safe
function cloud(x, y, s, col, a) {
  const bumps = [[-34, -6, 16], [-14, -15, 20], [10, -18, 22], [32, -9, 16], [48, -3, 10]];
  let o = `<g opacity="${a}">` + ell(x + 6 * s, y, 58 * s, 8 * s, col);
  for (const [dx, dy, r] of bumps) o += circ(x + dx * s, y + dy * s, r * s, col);
  return wrapG(x - 60 * s, x + 66 * s, o + '</g>');
}

// ---------- sky ----------
function sky(zone) {
  const p = Z[zone], R = rng(1000 + ZONES.indexOf(zone) * 77);
  const [px, py, pr] = PLANET[zone];
  const g = uid('sg'), hz = uid('hz');
  let defs = lin(g, [['0', p.top], ['0.55', p.mid], ['1', p.bot]]) + lin(hz, [['0', p.haze, 0], ['1', p.haze, 0.35]]);
  let o = rect(0, 0, W, H, `url(#${g})`) + rect(0, 300, W, 240, `url(#${hz})`);
  const avoid = [[px, py, pr * (zone === 'saturn' ? 2.3 : 1.6)]];
  // zone mood layer (behind the stars)
  if (zone === 'moon') {
    o += cloud(640, 120, 1.0, '#3a4888', 0.55) + cloud(840, 220, 0.8, '#3c4a8c', 0.45) + cloud(90, 250, 0.9, '#3e4c8e', 0.45);
  } else if (zone === 'mars') {
    for (const [y, a, k, ph] of [[95, 0.07, 1, 0.4], [210, 0.06, 2, 1.7], [300, 0.05, 1, 3.1]]) {
      const fy = prof(y, [[10, k, ph], [5, 3, ph * 2]]);
      o += stk(profLine(fy, 8), '#e9a0b8', 14, op(a)) + stk(profLine(fy, 8), '#f8c8d6', 4, op(a * 1.4));
    }
  } else if (zone === 'saturn') {
    // a faint milky band, diagonal-ish but whole-period in x
    const fy = prof(120, [[60, 1, 0.8]]);
    o += stk(profLine(fy, 8), '#9b84dc', 70, op(0.13)) + stk(profLine(fy, 8), '#c4b2f0', 24, op(0.12));
    o += stars(R, 120, 40, 260, '#e8dcff', 0.5, 1.0, 0.2, 0.55, avoid);
    // a tiny far planet
    o += circ(640, 70, 9, '#b9a6e8', OL('#7d6ab8', 2)) + ell(638, 66, 4, 2, '#ffffff', op(0.5));
  } else if (zone === 'neptune') {
    for (const [y, a, k, ph, col] of [[70, 0.14, 1, 0.3, '#6fe0c8'], [105, 0.1, 2, 2.2, '#7fd8f0']]) {
      const fy = prof(y, [[16, k, ph], [6, 3, ph]]);
      o += stk(profLine(fy, 8), col, 28, op(a * 0.6)) + stk(profLine(fy, 8), col, 8, op(a));
    }
  }
  o += stars(R, 170, 4, 400, p.star, 0.6, 1.5, 0.3, 0.85, avoid);
  o += stars(R, 26, 10, 260, p.star, 1.6, 2.3, 0.6, 0.95, avoid);
  o += twinkles(R, 9, 20, 300, p.star, 5, 8, avoid);
  const pl = PLANET_FN[zone](px, py, pr);
  defs += pl.defs; o += pl.o;
  return svg(W, H, o, defs);
}

// ---------- far city ----------
// windows: grid in a building; lit ones are recorded for lights.json
function windows(ctx, x, w, top, bottom, o) {
  const { R, p, lights } = ctx; let s = '';
  const ww = o.ww || 6, wh = o.wh || 8, gx = o.gx || 13, gy = o.gy || 15, padX = o.padX || 8, padT = o.padT || 10;
  const cols = Math.max(1, Math.floor((w - 2 * padX + (gx - ww)) / gx)), x0 = x + (w - (cols * gx - (gx - ww))) / 2;
  const calm = x + w / 2 > 370 && x + w / 2 < 590;
  for (let y = top + padT; y + wh < Math.min(bottom, 478); y += gy) {
    for (let i = 0; i < cols; i++) {
      const wx = x0 + i * gx, lit = R() < (calm ? 0.12 : (o.lit ?? 0.34));
      if (lit) {
        s += rect(wx - 1, y - 1, ww + 2, wh + 2, p.win, op(0.14)) + rect(wx, y, ww, wh, p.win, op(calm ? 0.45 : (o.alpha ?? 0.85)) + ' rx="1"');
        const cx = ((wx + ww / 2) % W + W) % W;
        if (!calm) lights.push({ x: Math.round(cx), y: Math.round(y + wh / 2), r: Math.round(Math.max(ww, wh) * 0.9) });
      } else s += rect(wx, y, ww, wh, p.winOff, op(0.9) + ' rx="1"');
    }
  }
  return s;
}
// a building: roof ∈ flat | pitch | gable | dome | step; col = wall colour
function building(ctx, b) {
  const { p } = ctx, { x, w, top, col } = b, base = 540;
  let o = '';
  const rimA = b.back ? 0.22 : 0.32;
  if (b.roof === 'pitch') {
    const rh = b.rh || w * 0.38;
    o += pth(`M${f(x - 3)} ${top}L${f(x + w / 2)} ${f(top - rh)}L${f(x + w + 3)} ${top}Z`, b.roofCol || dark(col, 0.12));
    o += stk(`M${f(x - 3)} ${top}L${f(x + w / 2)} ${f(top - rh)}L${f(x + w + 3)} ${top}`, p.rim, 1.6, op(rimA));
    if (b.chimney) { const cx = x + w * (b.chimney > 0 ? 0.72 : 0.22); o += rect(cx, top - rh * 0.75, 8, rh * 0.75, col) + rect(cx - 1.5, top - rh * 0.75 - 3, 11, 4, lite(col, 0.12)); }
  } else if (b.roof === 'gable') {
    o += pth(`M${f(x)} ${top}L${f(x)} ${f(top - 6)}Q${f(x + w / 2)} ${f(top - w * 0.36)} ${f(x + w)} ${f(top - 6)}L${f(x + w)} ${top}Z`, b.roofCol || dark(col, 0.1));
    o += stk(`M${f(x)} ${f(top - 6)}Q${f(x + w / 2)} ${f(top - w * 0.36)} ${f(x + w)} ${f(top - 6)}`, p.rim, 1.6, op(rimA));
  } else if (b.roof === 'dome') {
    o += pth(`M${f(x + 2)} ${top}A${f(w / 2 - 2)} ${f(w * 0.36)} 0 0 1 ${f(x + w - 2)} ${top}Z`, b.roofCol || dark(col, 0.08));
    o += stk(`M${f(x + 2)} ${top}A${f(w / 2 - 2)} ${f(w * 0.36)} 0 0 1 ${f(x + w - 2)} ${top}`, p.rim, 1.6, op(rimA));
    o += rect(x + w / 2 - 1, top - w * 0.36 - 9, 2, 10, col);
  } else if (b.roof === 'step') {
    o += rect(x + w * 0.18, top - 22, w * 0.64, 23, col) + rect(x + w * 0.34, top - 36, w * 0.32, 15, col);
    o += rect(x + w / 2 - 1, top - 62, 2, 27, col) + circ(x + w / 2, top - 63, 2.2, '#ff8a8a', op(0.6));
    o += stk(`M${f(x + w * 0.18)} ${f(top - 22)}L${f(x + w * 0.82)} ${f(top - 22)}M${f(x + w * 0.34)} ${f(top - 36)}L${f(x + w * 0.66)} ${f(top - 36)}`, p.rim, 1.4, op(rimA));
  }
  o += rect(x, top, w, base - top, col);
  if (b.roof === 'flat' || b.roof === 'step') { o += rect(x - 2, top - 3, w + 4, 5, lite(col, 0.08)); o += stk(`M${f(x - 2)} ${f(top - 3)}L${f(x + w + 2)} ${f(top - 3)}`, p.rim, 1.4, op(rimA)); }
  if (b.win !== false) o += windows(ctx, x, w, top, base, b.win || {});
  return wrapG(x - 6, x + w + 6, o);
}
// fill [x0, x1) with buildings: fn(R, x) -> {w, ...rest}
function row(ctx, gen) {
  let o = '', x = 0;
  while (x < W - 4) { const b = gen(x); b.w = Math.min(b.w, W - x); if (W - x - b.w < 24) b.w = W - x; o += building(ctx, { ...b, x }); x += b.w + (b.gap || 0); }
  return o;
}
const calmAt = (x, w) => x + w > 372 && x < 588;
function waterTower(x, roofY, col, rim) {
  let o = '';
  o += stk(`M${x - 14} ${roofY}L${x - 10} ${roofY - 22}M${x + 14} ${roofY}L${x + 10} ${roofY - 22}M${x - 12} ${roofY - 8}L${x + 12} ${roofY - 16}M${x + 12} ${roofY - 8}L${x - 12} ${roofY - 16}`, col, 2.4);
  o += rect(x - 16, roofY - 48, 32, 27, col, ' rx="3"') + pth(`M${x - 18} ${roofY - 47}L${x} ${roofY - 62}L${x + 18} ${roofY - 47}Z`, col);
  o += stk(`M${x - 18} ${roofY - 47}L${x} ${roofY - 62}L${x + 18} ${roofY - 47}`, rim, 1.5, op(0.35));
  o += stk(`M${x - 16} ${roofY - 38}L${x + 16} ${roofY - 38}M${x - 16} ${roofY - 29}L${x + 16} ${roofY - 29}`, lite(col, 0.1), 1.2);
  return o;
}
function tree(x, y, r, col, hi) { return rect(x - 1.5, y, 3, r * 0.9, dark(col, 0.2)) + circ(x, y - r * 0.2, r, col) + circ(x - r * 0.5, y + r * 0.1, r * 0.7, col) + circ(x + r * 0.5, y + r * 0.15, r * 0.7, col) + circ(x - r * 0.3, y - r * 0.5, r * 0.35, hi, op(0.35)); }

function far(zone) {
  const p = Z[zone], R = rng(2000 + ZONES.indexOf(zone) * 131), lights = [], ctx = { R, p, lights };
  let defs = '', o = '';
  const mist = uid('mist'); defs += lin(mist, [['0', p.haze, 0], ['1', p.haze, 0.22]]);
  const bot = uid('fb'); defs += lin(bot, [['0', p.far2, 0], ['0.4', p.far2, 1]]);
  if (zone === 'moon') {
    // back: brick terraces and blocks, a water tower
    o += row(ctx, x => { const w = 52 + R() * 40, calm = calmAt(x, w); return { w, top: calm ? 392 + R() * 14 : 312 + R() * 46, col: p.far1, back: true, roof: R() < 0.5 ? 'flat' : 'pitch', chimney: R() < 0.6 ? 1 : 0, win: { lit: 0.22, alpha: 0.6 } }; });
    o += waterTower(800, 334, p.far1, p.rim) + rect(784, 334, 32, 8, p.far1);
    o += rect(0, 380, W, 100, `url(#${mist})`);
    // front: little terrace houses with chimneys
    o += row(ctx, x => { const w = 40 + R() * 30, calm = calmAt(x, w); return { w, top: calm ? 426 + R() * 6 : 380 + R() * 34, col: p.far2, roof: calm ? 'flat' : (R() < 0.75 ? 'pitch' : 'gable'), rh: 16 + R() * 8, chimney: R() < 0.7 ? (R() < 0.5 ? 1 : -1) : 0, win: { gx: 12, gy: 16, padT: 8, lit: 0.32 } }; });
  } else if (zone === 'mars') {
    // back: terracotta roofs and a domed market hall
    o += row(ctx, x => { const w = 56 + R() * 44, calm = calmAt(x, w); return { w, top: calm ? 394 + R() * 10 : 318 + R() * 44, col: p.far1, back: true, roof: R() < 0.7 ? 'pitch' : 'flat', roofCol: '#7a3a58', rh: 18 + R() * 10, win: { lit: 0.22, alpha: 0.6 } }; });
    o += building(ctx, { x: 120, w: 96, top: 300, col: p.far1, back: true, roof: 'dome', roofCol: '#7e3e5e', win: { lit: 0.3, alpha: 0.65, gx: 16 } });
    o += rect(0, 380, W, 100, `url(#${mist})`);
    // front: shops with striped awnings + the bakery with a glowing cupcake sign
    let x = 0; const shops = [];
    while (x < W - 4) { let w = 54 + R() * 30; if (W - x - w < 30) w = W - x; shops.push([x, w]); x += w; }
    for (const [sx, w] of shops) {
      const calm = calmAt(sx, w), top = calm ? 428 : 386 + R() * 22;
      o += building(ctx, { x: sx, w, top, col: p.far2, roof: calm ? 'flat' : (R() < 0.6 ? 'pitch' : 'flat'), roofCol: '#6e3352', rh: 14 + R() * 6, win: { gy: 14, padT: 7, lit: 0.36 } });
      if (!calm) {
        // awning (muted stripes)
        const ay = top + 30, n = Math.max(3, Math.round(w / 12)), sw = (w - 6) / n; let a = '';
        for (let i = 0; i < n; i++) a += pth(`M${f(sx + 3 + i * sw)} ${ay}L${f(sx + 3 + (i + 1) * sw)} ${ay}L${f(sx + 3 + (i + 1) * sw)} ${ay + 9}Q${f(sx + 3 + (i + 0.5) * sw)} ${ay + 14} ${f(sx + 3 + i * sw)} ${ay + 9}Z`, i % 2 ? '#c890a0' : '#9a4a68', op(0.85));
        o += wrapG(sx, sx + w, a);
      }
    }
    // bakery cupcake sign (no text): a rounded board with a dim, flat cupcake mark, on the roof at x ~ 720.
    // Muted on purpose (visual QA P1-2): a bright pink cupcake with a cherry here looked like one you can catch.
    const bx = 728, by = 368, gid = uid('bg'); defs += glow(gid, '#ffb4d2', 0.22);
    o += circ(bx, by, 34, `url(#${gid})`);
    o += stk(`M${bx - 12} ${by + 20}L${bx - 12} ${by + 34}M${bx + 12} ${by + 20}L${bx + 12} ${by + 34}`, p.far2, 3);
    o += rect(bx - 20, by - 20, 40, 40, '#3a1d3c', OL('#8a5a7a', 2) + ' rx="9"');
    o += pth(`M${bx - 9} ${by + 1}L${bx + 9} ${by + 1}L${bx + 6} ${by + 13}L${bx - 6} ${by + 13}Z`, '#c98aa8', op(0.55));
    o += `<g opacity="0.55">` + circ(bx - 5, by - 2, 6, '#c98aa8') + circ(bx + 5, by - 2, 6, '#c98aa8') + circ(bx, by - 8, 6.5, '#c98aa8') + `</g>`;
  } else if (zone === 'saturn') {
    // back: tall towers with setbacks and antennas
    o += row(ctx, x => { const w = 50 + R() * 36, calm = calmAt(x, w); return { w, top: calm ? 388 + R() * 12 : 292 + R() * 60, col: p.far1, back: true, roof: calm ? 'flat' : (R() < 0.45 ? 'step' : 'flat'), win: { lit: 0.3, alpha: 0.6, gx: 11, gy: 13, ww: 5, wh: 7 } }; });
    o += rect(0, 380, W, 100, `url(#${mist})`);
    // front: mid-rise blocks, one with a rooftop garden; a park of round trees
    o += row(ctx, x => { const w = 46 + R() * 34, calm = calmAt(x, w); return { w, top: calm ? 430 : 372 + R() * 34, col: p.far2, roof: calm ? 'flat' : (R() < 0.3 ? 'dome' : 'flat'), win: { gx: 12, gy: 14, padT: 8, lit: 0.36 } }; });
    const gx0 = 150, gy0 = 370; // rooftop garden on a block
    o += building(ctx, { x: gx0, w: 90, top: gy0, col: p.far2, roof: 'flat', win: { gx: 12, gy: 14, padT: 22, lit: 0.36 } });
    for (const [dx, r] of [[12, 9], [30, 12], [52, 10], [74, 11]]) o += tree(gx0 + dx, gy0 - r * 0.6, r, '#3b4f7a', '#8cb8c8');
    for (let i = 0; i < 6; i++) o += circ(gx0 + 8 + i * 15, gy0 - 2, 1.6, '#ffd890', op(0.8));
    for (const [tx, r] of [[640, 15], [668, 19], [700, 14], [880, 16], [910, 20], [940, 14]]) o += wrapG(tx - r, tx + r, tree(tx, 446 - r * 0.4, r, '#2e3d6c', '#7ea8c0'));
    for (const lx of [654, 690, 896]) o += rect(lx - 1, 428, 2, 24, p.far2) + circ(lx, 427, 3, '#ffe0a0', op(0.85)) + circ(lx, 427, 7, '#ffe0a0', op(0.15));
  } else if (zone === 'neptune') {
    // far shore houses + warehouses
    o += row(ctx, x => { const w = 48 + R() * 40, calm = calmAt(x, w); return { w, top: calm ? 398 + R() * 8 : 340 + R() * 40, col: p.far1, back: true, roof: R() < 0.55 ? 'gable' : 'pitch', rh: 16, roofCol: '#1a4a66', win: { lit: 0.24, alpha: 0.6 } }; });
    // harbour cranes
    const crane = (cx, top, flip) => {
      const s = flip ? -1 : 1; let c = '';
      c += stk(`M${cx - 16} 420L${cx - 10} ${top}M${cx + 16} 420L${cx + 10} ${top}M${cx - 14} 400L${cx + 12} ${top + 50}M${cx + 14} 400L${cx - 12} ${top + 50}M${cx - 13} ${top + 50}L${cx + 13} ${top + 50}`, p.far1, 3.2);
      c += rect(cx - 14, top - 10, 28, 12, p.far1, ' rx="2"') + rect(cx - 6, top - 6, 7, 5, p.win, op(0.75));
      c += stk(`M${cx - 20 * s} ${top - 4}L${cx + 96 * s} ${top - 4}M${cx} ${top - 10}L${cx + 30 * s} ${top - 30}L${cx + 92 * s} ${top - 5}`, p.far1, 3);
      c += stk(`M${cx + 70 * s} ${top - 4}L${cx + 70 * s} ${top + 34}`, p.far1, 1.4) + rect(cx + 62 * s - (s < 0 ? 16 : 0), top + 34, 16, 10, '#2b5f7c');
      c += circ(cx + 30 * s, top - 31, 2.2, '#ff9a9a', op(0.8));
      return c;
    };
    p.far1 = mix(p.far1, p.rim, 0.22); o += crane(70, 300, false) + crane(880, 312, true); p.far1 = Z.neptune.far1c;
    o += rect(0, 380, W, 100, `url(#${mist})`);
    // water
    o += rect(0, 418, W, 122, '#164560');
    for (let i = 0; i < 36; i++) { const x = R() * W, y = 424 + R() * 40, w = 10 + R() * 28; o += wrap(x, w, X => rect(X, y, w, 1.6, '#5aa0bc', op(0.35 + R() * 0.2) + ' rx="1"')); }
    // reflections of lit windows (short warm dashes)
    for (let i = 0; i < 14; i++) { const x = R() * W; if (calmAt(x, 0)) continue; o += wrap(x, 6, X => rect(X - 3, 426 + R() * 20, 6, 1.8, p.win, op(0.35) + ' rx="1"')); }
    // lighthouse on a little rock at x 270, beam to the upper left (soft)
    const lx = 270, beam = uid('lb'); defs += lin(beam, [['0', '#fff2c0', 0.32], ['1', '#fff2c0', 0]], 1, 0, 0, 0);
    o += pth(`M${lx} 336L${lx - 250} 296L${lx - 250} 346Z`, `url(#${beam})`);
    o += ell(lx, 420, 42, 10, p.far2);
    o += pth(`M${lx - 15} 416L${lx - 9} 344L${lx + 9} 344L${lx + 15} 416Z`, '#c8d6de');
    o += pth(`M${lx - 13.6} 400L${lx + 13.6} 400L${lx + 12.4} 388L${lx - 12.4} 388Z`, '#a05a6a') + pth(`M${lx - 11.8} 376L${lx + 11.8} 376L${lx + 10.6} 364L${lx - 10.6} 364Z`, '#a05a6a');
    o += rect(lx - 12, 342, 24, 4, '#4a6a7c') + rect(lx - 8, 328, 16, 14, '#fff0b0', op(0.95) + ' rx="2"') + circ(lx, 335, 16, '#fff0b0', op(0.18));
    o += pth(`M${lx - 11} 329L${lx} 318L${lx + 11} 329Z`, '#a05a6a') + stk(`M${lx - 15} 416L${lx - 9} 344L${lx + 9} 344L${lx + 15} 416`, '#2a4a5c', 2, op(0.5));
    // boats with masts and tiny lights
    const boat = (bx, s, flip) => {
      let b = pth(`M${bx - 24 * s} ${418}L${bx + 24 * s} ${418}L${bx + 18 * s} ${428}L${bx - 18 * s} ${428}Z`, '#0f3248');
      b += rect(bx - 8 * s, 408, 14 * s, 10, '#0f3248') + rect(bx - 5 * s, 411, 4 * s, 3.5, p.win, op(0.85));
      b += stk(`M${bx + (flip ? -6 : 10) * s} 418L${bx + (flip ? -6 : 10) * s} ${418 - 38 * s}`, '#0f3248', 2);
      b += circ(bx + (flip ? -6 : 10) * s, 418 - 38 * s, 2, '#ffe0a0', op(0.8));
      return b;
    };
    o += boat(640, 1, false) + boat(760, 0.8, true) + boat(150, 0.75, false);
  }
  o += rect(0, 466, W, 74, `url(#${bot})`) + rect(0, 486, W, 54, p.far2);
  // lights for twinkles: keep it to a manageable number, spread out
  const sh = lights.map(l => [R(), l]).sort((a, b) => a[0] - b[0]).map(a => a[1]).filter(l => l.y < 440);
  const L = []; for (const l of sh) if (L.length < 28 && !L.some(m => Math.abs(m.x - l.x) < 24 && Math.abs(m.y - l.y) < 24)) L.push(l);
  return { s: svg(W, H, o, defs), lights: L };
}

// ---------- ground (rooftop) ----------
function pot(x, col, plant) {
  let o = pth(`M${x - 8} 28L${x + 8} 28L${x + 6} 40L${x - 6} 40Z`, col, OL(dark(col, 0.4), 2));
  if (plant === 'fern') o += stk(`M${x} 28Q${x - 9} 18 ${x - 12} 12M${x} 28Q${x + 1} 15 ${x + 3} 6M${x} 28Q${x + 8} 20 ${x + 12} 14`, '#5f9a7a', 3.4);
  else o += circ(x, 20, 8, '#5f9a7a', OL('#3c6a56', 2)) + circ(x - 3, 17, 2, '#ffb0c4') + circ(x + 3, 21, 2, '#ffe08a') + circ(x + 1, 15, 1.6, '#ffffff');
  return o;
}
function ground(zone) {
  const p = Z[zone], R = rng(3000 + ZONES.indexOf(zone) * 59);
  const gid = uid('gg'); let defs = lin(gid, [['0', p.gTop], ['0.55', p.gMid], ['1', p.gBottom]]);
  let o = '';
  // roof body: cap at y 40–52, face down to 156, then flat groundBottom 156–180
  o += rect(0, 50, W, 106, `url(#${gid})`) + rect(0, 155, W, 25, p.gBottom);
  // texture: tiles every 48 px (20 per width) so it tiles seamlessly
  let t = '';
  if (zone === 'moon') { for (let r = 0; r < 5; r++) { const y = 60 + r * 18; t += `M0 ${y}L${W} ${y}`; for (let x = (r % 2) * 24; x < W; x += 48) t += `M${x} ${y}L${x} ${y + 18}`; } }
  else if (zone === 'mars') { for (let x = 0; x < W; x += 32) t += `M${x} 52L${x} 150`; t += 'M0 100L960 100'; }
  else if (zone === 'saturn') { for (let r = 0; r < 3; r++) { const y = 60 + r * 30; t += `M0 ${y}L${W} ${y}`; for (let x = (r % 2) * 30; x < W; x += 60) t += `M${x} ${y}L${x} ${y + 30}`; } }
  else { for (let x = 0; x < W; x += 80) t += `M${x} 52L${x} 150`; t += 'M0 96L960 96'; }
  o += stk(t, p.line, 2, op(0.45));
  if (zone === 'neptune') for (let x = 40; x < W; x += 80) o += circ(x - 34, 58, 1.8, p.gCap, op(0.6)) + circ(x + 34, 58, 1.8, p.gCap, op(0.6));
  // parapet cap
  o += rect(0, 40, W, 12, p.gCap) + rect(0, 40, W, 3, lite(p.gCap, 0.25)) + rect(0, 50, W, 3, dark(p.gCap, 0.3), op(0.7));
  for (let x = 0; x < W; x += 60) o += rect(x, 43, 1.5, 7, dark(p.gCap, 0.25), op(0.5));
  // props (all between y 0 and 40, only at x < 300 / x > 660)
  let pr = '';
  if (zone === 'moon') {
    // chimney with a soft wisp
    pr += rect(110, 8, 30, 32, '#8a5a6a', OL('#4e3048', 2.5) + ' rx="2"') + rect(106, 4, 38, 7, '#a07888', OL('#4e3048', 2.5) + ' rx="2"');
    pr += stk('M112 20L138 20M112 30L138 30M124 12L124 20M118 20L118 30M132 20L132 30', '#6e4658', 1.5);
    // TV antenna
    pr += stk('M220 40L220 3M206 10L234 10M210 18L230 18M213 25L227 25M220 3L214 0.5', '#9aa0c8', 2.4) + rect(214, 34, 12, 6, '#6a70a0', ' rx="1"');
    // pots
    pr += pot(40, '#c97a5a', 'fern') + pot(64, '#d9a066', 'bush') + pot(268, '#c97a5a', 'bush');
    // vent with a sleeping cat
    pr += rect(740, 26, 54, 14, '#8890b8', OL('#4a5080', 2.4) + ' rx="3"') + stk('M748 32L786 32', '#5a6090', 1.6);
    pr += ell(767, 19, 20, 9, '#d8c8b8', OL('#6a5a60', 2.2));
    pr += stk('M749 22Q742 28 754 27Q766 26 776 26', '#d8c8b8', 5) + stk('M749 22Q742 28 754 27Q766 26 776 26', '#6a5a60', 1.2, op(0.4));
    pr += circ(781, 16, 7.5, '#d8c8b8', OL('#6a5a60', 2.2)) + pth('M776 11L777 4L782 9Z', '#d8c8b8', OL('#6a5a60', 1.8)) + pth('M783 9L788 4L788 12Z', '#d8c8b8', OL('#6a5a60', 1.8));
    pr += stk('M777 16Q779 18 781 16M783 16Q785 18 787 16', '#4a3a48', 1.4) + ell(786, 19, 1.8, 1.2, '#ff9aa8', op(0.8));
    pr += stk('M760 15Q766 12 772 15', '#b8a898', 1.6, op(0.8));
    pr += pot(860, '#d9a066', 'fern') + pot(900, '#c97a5a', 'bush');
    pr += rect(690, 30, 22, 10, '#8890b8', OL('#4a5080', 2) + ' rx="2"');
  } else if (zone === 'mars') {
    const lights = (x0, x1, sag) => {
      let s = stk(`M${x0} 40L${x0} 4M${x1} 40L${x1} 4`, '#8a6070', 3) + stk(`M${x0} 6Q${(x0 + x1) / 2} ${6 + sag * 2} ${x1} 6`, '#4a2a40', 1.4);
      const n = Math.round((x1 - x0) / 22);
      for (let i = 1; i < n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, y = 6 + 2 * t * (1 - t) * sag * 2; const c = ['#ffd27a', '#ff9ec4', '#9fe0ff', '#c8ff9a'][i % 4]; s += circ(x, y + 3, 5, c, op(0.25)) + circ(x, y + 3, 2.6, c); }
      return s;
    };
    pr += lights(24, 280, 10) + lights(680, 936, 10);
    // deck chairs
    const chair = (x, c) => stk(`M${x} 40L${x + 16} 16M${x + 22} 40L${x + 8} 24M${x + 4} 30L${x + 26} 30`, '#7a5060', 2.4) + pth(`M${x + 15} 16L${x + 19} 18L${x + 8} 32L${x + 3} 30Z`, c) + pth(`M${x + 4} 30L${x + 26} 30L${x + 24} 26L${x + 8} 26Z`, c);
    pr += chair(110, '#c88aa0') + chair(150, '#d8b070');
    // telescope on a tripod, pointing at Mars
    pr += stk('M832 40L842 20M852 40L842 20M842 40L842 20', '#a08a98', 2.4) + `<g transform="rotate(-28 842 18)">${rect(824, 13, 40, 10, '#b8a0b0', OL('#5a4050', 2) + ' rx="4"') + rect(862, 11, 6, 14, '#d8c0cc', OL('#5a4050', 2) + ' rx="2"')}</g>`;
    pr += pot(230, '#c97a5a', 'bush') + pot(900, '#d9a066', 'fern');
  } else if (zone === 'saturn') {
    const planter = (x, w) => {
      let s = rect(x, 26, w, 14, '#8a6a5a', OL('#4e3848', 2.2) + ' rx="2"') + rect(x + 2, 22, w - 4, 6, '#4a6a4a');
      for (let i = 0; i < w / 12; i++) { const fx = x + 6 + i * 12 + R() * 3, fy = 12 + R() * 8, c = ['#ffb0d0', '#ffe28a', '#b9a8ff', '#ffffff'][i % 4]; s += stk(`M${f(fx)} 24L${f(fx)} ${f(fy)}`, '#5f9a7a', 1.8) + circ(fx, fy, 3.4, c, OL(dark(c, 0.4), 1.2)) + circ(fx, fy, 1.2, '#f2b84b'); }
      return s;
    };
    pr += planter(30, 84) + planter(150, 96) + pot(270, '#c97a5a', 'fern');
    // bench
    pr += rect(700, 22, 58, 5, '#a88070', OL('#5a4050', 2) + ' rx="2"') + rect(700, 12, 58, 5, '#a88070', OL('#5a4050', 2) + ' rx="2"') + stk('M706 27L706 40M752 27L752 40M704 17L704 22M754 17L754 22', '#5a4050', 2.4);
    // fairy-light arch
    pr += stk('M840 40L840 18Q880 -14 920 18L920 40', '#8a7aa8', 3);
    for (let i = 0; i <= 8; i++) { const t = i / 8, a = Math.PI * (1 - t), x = 880 + Math.cos(a) * 40, y = 22 - Math.sin(a) * 20; const c = ['#ffd27a', '#ff9ec4', '#9fe0ff'][i % 3]; pr += circ(x, y, 5, c, op(0.25)) + circ(x, y, 2.4, c); }
    pr += pot(800, '#d9a066', 'bush');
  } else {
    // water tank on legs
    pr += stk('M106 40L110 24M146 40L142 24M108 34L144 28', '#4a7088', 2.6) + rect(100, 4, 52, 21, '#7aa4b8', OL('#2e5468', 2.4) + ' rx="6"') + stk('M104 12L148 12M104 18L148 18', '#5a8aa0', 1.4);
    // perch with a little sleepy seagull
    pr += rect(244, 20, 5, 20, '#8a7a70', OL('#4a3a40', 1.6)) + ell(246.5, 20, 7, 2.5, '#a08a80');
    pr += ell(247, 12, 9, 6, '#f4f6fa', OL('#6a7a8a', 1.8)) + circ(254, 7, 4.5, '#f4f6fa', OL('#6a7a8a', 1.8)) + pth('M258 7L263 8L258 9.5Z', '#f2b84b') + stk('M252 6Q253.5 7.5 255 6', '#3a4a5a', 1.2) + pth('M238 11L244 9L243 15Z', '#b8c4d0');
    // satellite dish
    pr += stk('M800 40L800 24M792 40L800 30L808 40', '#8aa0b0', 2.4) + `<g transform="rotate(-30 800 18)">${pth('M784 18Q800 34 816 18Z', '#c8d6e0', OL('#4a6070', 2))}</g>` + stk('M800 20L808 8', '#8aa0b0', 1.6) + circ(808, 8, 2, '#ff9a9a');
    // life ring on a post + crate
    pr += rect(880, 24, 4, 16, '#6a5a58') + circ(882, 20, 8, 'none', OL('#ff8a8a', 4)) + circ(882, 20, 8, 'none', ` stroke="#fff1f0" stroke-width="4" stroke-dasharray="6 6.6"`);
    pr += rect(700, 24, 22, 16, '#a08060', OL('#5a4040', 2) + ' rx="2"') + stk('M700 32L722 32', '#5a4040', 1.4) + pot(40, '#c97a5a', 'fern');
  }
  o += pr;
  return svg(W, GH, o, defs);
}

// ---------- particles (32x32, centred) ----------
function particles() {
  const P = {};
  const g = (id, col, a) => glow(id, col, a);
  P.star = svg(32, 32, pth(star5(16, 16.5, 13, 6), '#ffe27a', OL('#d9a03a', 2.2)) + ell(12.5, 12, 3, 1.8, '#ffffff', op(0.8)));
  P.sparkle = svg(32, 32, circ(16, 16, 12, 'url(#g)') + pth(twinkle(16, 16, 13, 0.16), '#ffffff') + circ(16, 16, 2.2, '#fffbe8'), g('g', '#ffffff', 0.55));
  P.puff = svg(32, 32, `<g opacity="0.85">${circ(11, 18, 7, '#ffffff')}${circ(19, 15, 8.5, '#ffffff')}${circ(22, 20, 6, '#ffffff')}${ell(16, 21, 11, 5, '#ffffff')}</g>` + circ(17, 12, 3, '#ffffff', op(0.9)) + ell(15, 23, 9, 2.5, '#dfe4f5', op(0.6)));
  P.heart = svg(32, 32, pth('M16 27C9 21 3.5 17 3.5 11C3.5 7 6.5 4.5 10 4.5C12.6 4.5 14.8 6 16 8.2C17.2 6 19.4 4.5 22 4.5C25.5 4.5 28.5 7 28.5 11C28.5 17 23 21 16 27Z', '#ff6f9a', OL('#c23a64', 2.2)) + ell(10, 10, 3, 2, '#ffffff', op(0.75)));
  P.spark = svg(32, 32, circ(16, 16, 15, 'url(#g)') + pth(twinkle(16, 16, 10, 0.25), '#ffc85a') + circ(16, 16, 3.5, '#fff6d0'), g('g', '#ffb040', 0.6));
  P.crumb = svg(32, 32, pth('M8 18Q7 11 14 10Q20 7 24 12Q27 17 23 22Q17 26 11 23Q8 22 8 18Z', '#e0a45e', OL('#9a6230', 2)) + pth('M11 14Q15 9 21 12Q19 15 14 16Z', '#ffa8d0') + rect(13, 18, 4, 1.8, '#7fe0c2', ' rx="0.9"') + rect(18, 16, 1.8, 4, '#ffe07a', ' rx="0.9"') + circ(12, 12.5, 1.2, '#ffffff', op(0.8)));
  P.sprinkle = svg(32, 32, `<g transform="rotate(-35 16 16)">${rect(6, 12, 20, 8, '#ff8fc8', OL('#c8508c', 2) + ' rx="4"')}${rect(9, 13.6, 10, 2, '#ffffff', op(0.7) + ' rx="1"')}</g>`);
  P.firefly = svg(32, 32, circ(16, 16, 15, 'url(#g)') + circ(16, 16, 4, '#e8ff8a') + circ(15, 15, 1.6, '#ffffff'), g('g', '#c8ff5a', 0.65));
  P.skylantern = svg(32, 32, circ(16, 17, 15, 'url(#g)') + pth('M10 6Q16 4 22 6L24 22Q16 25 8 22Z', '#ffb45a', OL('#c8703a', 1.8)) + pth('M12 8Q16 7 19 8L20 20Q16 21.5 12 20Z', '#ffd890', op(0.8)) + ell(16, 23, 6, 1.6, '#c8703a') + ell(16, 25.5, 2, 2.6, '#fff2b0'), g('g', '#ffb050', 0.5));
  let sn = ''; for (let i = 0; i < 6; i++) { const a = i * 60; sn += `<g transform="rotate(${a} 16 16)">${stk('M16 16L16 4M16 8.5L12.8 5.8M16 8.5L19.2 5.8', '#ffffff', 2.2)}</g>`; }
  P.snow = svg(32, 32, circ(16, 16, 14, 'url(#g)') + sn + circ(16, 16, 2.6, '#ffffff'), g('g', '#dff4ff', 0.35));
  P.magspark = svg(32, 32, circ(16, 16, 15, 'url(#g)') + stk('M5 20L11 12L15 19L20 9L27 14', '#9fb6ff', 4.4, op(0.6)) + stk('M5 20L11 12L15 19L20 9L27 14', '#f2f5ff', 1.8) + circ(27, 14, 2, '#ffffff') + circ(5, 20, 1.6, '#c8d4ff'), g('g', '#8a9cff', 0.55));
  P.shoot = svg(32, 32, pth('M2 19.5L24 14L25 18Z', 'url(#t)') + circ(25, 16, 7, 'url(#g)') + pth(twinkle(25, 16, 5.5, 0.25), '#ffffff'), lin('t', [['0', '#c8d8ff', 0], ['1', '#fffbe8', 0.95]], 0, 0, 1, 0) + g('g', '#fff4c8', 0.6));
  for (const [k, v] of Object.entries(P)) write(`particles/${k}.svg`, v);
  return Object.keys(P);
}

// ---------- main ----------
const lightsOut = {};
for (const z of ZONES) {
  write(`levels/${z}/sky.svg`, sky(z));
  const fr = far(z); write(`levels/${z}/far.svg`, fr.s); lightsOut[z] = fr.lights;
  write(`levels/${z}/ground.svg`, ground(z));
}
const parts = particles();
fs.writeFileSync(path.join(__dirname, 'lights.json'), JSON.stringify(lightsOut) + '\n');
console.log('wrote', ZONES.length * 3, 'level layers and', parts.length, 'particles into', OUT);
console.log('groundBottom', JSON.stringify(Object.fromEntries(ZONES.map(z => [z, Z[z].gBottom]))));
module.exports = { Z, PLANET };
