// Tansy's Dino Egg Dash: environment art generator (4 times of day in Dino Valley + particles).
// Writes original, hand-authored SVGs (deterministic). No <text>, fonts, scripts, <image>, filters or external refs.
// Usage: node gen.js [assetsDir]
// Contract: docs/DESIGN.md §2, §3, §4.2, §4.3.
//  - levels/<b>/sky.svg      960x540, transparent except décor, nothing below y 420, horizontally tileable.
//  - levels/<b>/far.svg      960x300 horizon band, transparent above ~y 60, rows y 280..300 opaque in palette.floorFar,
//                            bottom edge sits on horizonY in game; tileable.
//  - levels/<b>/prop_0..3    160x220 roadside props, base line y 214, centre x 80, transparent.
//                            0 fern clump, 1 cycad palm, 2 baby triceratops (asleep at night), 3 egg nest on a mossy stone.
//                            The same 4 objects are drawn once and re-lit per time of day (LIGHT[b]) so the valley is continuous.
//  - levels/palette.json     {b: {skyTop, skyBottom, floorFar, floorNear, path, pathEdge, divider, vig, haze, dark}}
//  - particles/*.svg         32x32 (mist 64x32), centred, transparent edges.
// Tileability: every shape that crosses x 0 or x 960 is emitted again shifted by ±960 (wrap()); bands are periodic
// (sine sums with integer periods over 960), so the left edge equals the right edge.
// Visible sky: in landscape only y 0..~0.4·VH of sky.svg shows (≈ 0..216 at 960x540, the far band covers ~66..216);
// in portrait up to y ≈ 300. So the main décor sits in y 0..200, secondary bits down to ~330.
// Play-area rule: backgrounds softer/less saturated than characters (Tansy is tangerine #f07a2a, so sunset stays pink/violet);
// the trail is a light packed-earth tint per time, never the egg colours (cream #fff4dc, mint #7fd8e6, pink #ff8fb3).
'use strict';
const fs = require('fs');
const path = require('path');
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../game/assets/default'));
const W = 960;
const f = n => (Math.round(n * 10) / 10).toString();

// ---------- helpers ----------
function rng(seed) { return () => { seed |= 0; seed = seed + 0x9E3779B9 | 0; let t = Math.imul(seed ^ seed >>> 16, 0x85EBCA6B); t = Math.imul(t ^ t >>> 13, 0xC2B2AE35); return ((t ^ t >>> 16) >>> 0) / 4294967296; }; }
const svg = (w, h, body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const toHex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = hex(a), B = hex(b); return toHex(A.map((v, i) => v + (B[i] - v) * t)); };
const dk = (c, t = 0.3, to = '#2e2236') => mix(c, to, t);
const lt = (c, t = 0.25) => mix(c, '#ffffff', t);
const circ = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}"${fill ? ` fill="${fill}"` : ''}${extra}/>`;
const ell = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${extra}/>`;
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}"${extra}/>`;
const rrect = (x, y, w, h, r, fill, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(r)}"${fill ? ` fill="${fill}"` : ''}${extra}/>`;
const pth = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const stk = (d, col, w, extra = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const stitch = (d, col, w = 1.4, da = '4 3.5', extra = '') => stk(d, col, w, ` stroke-dasharray="${da}"` + extra);
const SO = (c, w) => ` stroke="${c}" stroke-width="${f(w)}" stroke-linejoin="round" stroke-linecap="round"`;
const op = a => ` opacity="${a}"`;
const stops = s => s.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a !== undefined ? ` stop-opacity="${a}"` : ''}/>`).join('');
const rad = (id, s, extra = '') => `<radialGradient id="${id}"${extra}>${stops(s)}</radialGradient>`;
const linV = (id, s, y1, y2) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${y1}" x2="0" y2="${y2}">${stops(s)}</linearGradient>`;
const glow = (id, col, a = 0.5) => rad(id, [['0', col, a], ['0.45', col, a * 0.45], ['1', col, 0]]);
const poly = pts => pts.map((p, i) => (i ? 'L' : 'M') + f(p[0]) + ' ' + f(p[1])).join('') + 'Z';
const star5 = (cx, cy, R, r, rot = -90) => { const p = []; for (let i = 0; i < 10; i++) { const a = (rot + i * 36) * Math.PI / 180, q = i % 2 ? r : R; p.push([cx + Math.cos(a) * q, cy + Math.sin(a) * q]); } return poly(p); };
// a chunky rounded 5-point star (stroke in the same colour rounds the tips)
const starR = (cx, cy, R, col, extra = '', rot = -90) => pth(star5(cx, cy, R * 0.86, R * 0.44, rot), col, SO(col, R * 0.28) + extra);
const twinkle = (cx, cy, R, k = 0.2) => {
  let d = '';
  for (let i = 0; i < 4; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 2, b = a + Math.PI / 2, m = a + Math.PI / 4;
    if (!i) d += `M${f(cx + Math.cos(a) * R)} ${f(cy + Math.sin(a) * R)}`;
    d += `Q${f(cx + Math.cos(m) * R * k)} ${f(cy + Math.sin(m) * R * k)} ${f(cx + Math.cos(b) * R)} ${f(cy + Math.sin(b) * R)}`;
  }
  return d + 'Z';
};
// emit a group again shifted by ±W when its x range [x0, x1] crosses an edge of the tile
const wrap = (x0, x1, body) => body + (x0 < 0 ? `<g transform="translate(${W} 0)">${body}</g>` : '') + (x1 > W ? `<g transform="translate(${-W} 0)">${body}</g>` : '');
// periodic band: y(x) = y0 + Σ a·sin(2π k x / W + p), filled down to yb
const waveY = (y0, terms, x) => { let y = y0; for (const [k, a, p] of terms) y += a * Math.sin(2 * Math.PI * k * x / W + p); return y; };
const wave = (y0, terms, yb, step = 6) => { let d = ''; for (let x = 0; x <= W; x += step) d += (x ? 'L' : 'M') + f(x) + ' ' + f(waveY(y0, terms, x)); return d + `L${W} ${yb}L0 ${yb}Z`; };
const waveLine = (y0, terms, dy = 0) => { let d = ''; for (let x = 0; x <= W; x += 6) d += (x ? 'L' : 'M') + f(x) + ' ' + f(waveY(y0, terms, x) + dy); return d; };
const write = (rel, s) => { const p = path.join(OUT, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };
// bumpy outline through points going clockwise; each pair joined by an outward arc, the last back to the first by a line
const bumps = (pts, k = 0.62) => { let d = `M${f(pts[0][0])} ${f(pts[0][1])}`; for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], r = Math.hypot(x1 - x0, y1 - y0) * k; d += `A${f(r)} ${f(r)} 0 0 1 ${f(x1)} ${f(y1)}`; } return d + 'Z'; };
const cloudPts = (x, y, w, h, s = 1) => [[-0.4, 0.5], [-0.5, 0.08], [-0.24, -0.3], [0.06, -0.5], [0.34, -0.22], [0.5, 0.12], [0.4, 0.5]].map(([u, v]) => [x + u * w * s, y + 0.06 * h + (v - 0.06) * h * s]);
const leafD = (x, y, ang, L, Wd) => { const a = ang * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a), nx = -dy, ny = dx, tx = x + dx * L, ty = y + dy * L, mx = x + dx * L * 0.5, my = y + dy * L * 0.5;
  return { d: `M${f(x)} ${f(y)}Q${f(mx + nx * Wd)} ${f(my + ny * Wd)} ${f(tx)} ${f(ty)}Q${f(mx - nx * Wd)} ${f(my - ny * Wd)} ${f(x)} ${f(y)}Z`, vein: `M${f(x)} ${f(y)}L${f(x + dx * L * 0.85)} ${f(y + dy * L * 0.85)}`, half: `M${f(x)} ${f(y)}Q${f(mx - nx * Wd)} ${f(my - ny * Wd)} ${f(tx)} ${f(ty)}Z` }; };

// ---------- time-of-day palettes ----------
const Z = {
  dawn: {     // Misty Dawn: lavender → peach sky, misty sage valley, rosy packed-earth trail
    skyTop: '#c3b4dd', skyBottom: '#ffdccb', floorFar: '#e0d3cb', floorNear: '#a6c29c',
    path: '#e8cfb6', pathEdge: '#a98a78', divider: '#fbeee4', vig: 'rgba(90,60,90,0.15)', haze: '#f4e3e8', dark: '#3b2f5c'
  },
  noon: {     // Sunny Noon: clear blue, fresh green valley, sandy trail
    skyTop: '#82c3ea', skyBottom: '#e2f3f2', floorFar: '#c3dba0', floorNear: '#8fbd6c',
    path: '#e9d3a9', pathEdge: '#a5865b', divider: '#fbf3dc', vig: 'rgba(40,70,30,0.14)', haze: '#e6f2f2', dark: '#2a3552'
  },
  sunset: {   // Golden Sunset: violet → pink sky, mauve valley, rose-clay trail
    skyTop: '#8a72bd', skyBottom: '#fbbfba', floorFar: '#cfa9b6', floorNear: '#9c84a2',
    path: '#e6cbbb', pathEdge: '#94707f', divider: '#f8e6de', vig: 'rgba(70,40,90,0.18)', haze: '#b9a2cf', dark: '#2a2452'
  },
  night: {    // Starry Night: deep blue, blue-green valley, periwinkle trail (also darkened by the renderer's overlay)
    skyTop: '#121a45', skyBottom: '#3c4c8e', floorFar: '#3b4d7e', floorNear: '#2a385f',
    path: '#a3a6d2', pathEdge: '#5d659e', divider: '#e2e5fa', vig: 'rgba(6,8,30,0.30)', haze: '#1d2556', dark: '#0f1640'
  }
};
const BI = Object.keys(Z);

// how each time of day lights the props: mix toward a tint, then lift/lower
const LIGHT = {
  dawn: c => lt(mix(c, '#e6c4d8', 0.2), 0.12),
  noon: c => c,
  sunset: c => mix(c, '#a7739f', 0.26),
  night: c => dk(mix(c, '#3d4a86', 0.42), 0.12, '#141a40')
};

// ---------- shared shapes ----------
// friendly long-neck (sauropod) silhouette, feet at y, facing right (dir 1) or left (-1); graze: head down to the grass
function longNeck(x, y, s, col, dir = 1, graze = false) {
  const t = (px, py) => `${f(x + px * s * dir)} ${f(y + py * s)}`;
  let g = '';
  // tail (tapering, curling down behind)
  g += pth(`M${t(-14, -20)}C${t(-32, -22)} ${t(-46, -14)} ${t(-58, -4)}C${t(-44, -10)} ${t(-30, -10)} ${t(-14, -10)}Z`, col);
  // legs
  for (const lx of [-12, -4, 8, 15]) g += rrect(x + (lx * dir - 3.2) * s, y - 14 * s, 6.4 * s, 14 * s, 2.6 * s, col);
  g += ell(x + 1 * s * dir, y - 18 * s, 21 * s, 11 * s, col);
  // neck + head
  if (graze) {
    g += stk(`M${t(14, -22)}C${t(30, -30)} ${t(36, -16)} ${t(38, -4)}`, col, 7 * s);
    g += ell(x + 39 * s * dir, y - 3 * s, 6 * s, 4 * s, col);
  } else {
    g += stk(`M${t(14, -22)}C${t(24, -32)} ${t(24, -50)} ${t(30, -58)}`, col, 7 * s);
    g += ell(x + 34 * s * dir, y - 59 * s, 7 * s, 4.6 * s, col);
  }
  return g;
}
// small cycad/palm silhouette for the horizon
function palmSil(x, y, h, col) {
  let g = pth(`M${f(x - 3)} ${f(y)}L${f(x - 2)} ${f(y - h)}L${f(x + 2)} ${f(y - h)}L${f(x + 3)} ${f(y)}Z`, col);
  for (const a of [-160, -125, -95, -60, -25]) {
    const r = a * Math.PI / 180, ex = x + Math.cos(r) * h * 0.55, ey = y - h + Math.sin(r) * h * 0.3 + h * 0.18;
    const mx = x + Math.cos(r) * h * 0.3, my = y - h + Math.sin(r) * h * 0.45;
    g += stk(`M${f(x)} ${f(y - h)}Q${f(mx)} ${f(my)} ${f(ex)} ${f(ey)}`, col, Math.max(2.4, h * 0.1));
  }
  return g;
}
// friendly round pterosaur silhouette gliding (wings up = flap phase)
function ptero(x, y, s, col, up = 0) {
  const t = (px, py) => `${f(x + px * s)} ${f(y + py * s)}`;
  let g = '';
  g += pth(`M${t(-3, 0)}C${t(-12, -10 - up * 6)} ${t(-24, -10 - up * 8)} ${t(-34, -4 - up * 10)}C${t(-24, -2)} ${t(-12, 2)} ${t(-2, 4)}Z`, col);
  g += pth(`M${t(3, 0)}C${t(12, -10 - up * 6)} ${t(24, -10 - up * 8)} ${t(34, -4 - up * 10)}C${t(24, -2)} ${t(12, 2)} ${t(2, 4)}Z`, col);
  g += ell(x, y + 1 * s, 6 * s, 4.4 * s, col);
  g += circ(x + 5 * s, y - 2.5 * s, 3.6 * s, col);
  g += pth(`M${t(7, -4)}L${t(14, -2)}L${t(7, -0.5)}Z`, col);                       // little beak
  g += pth(`M${t(3, -5)}Q${t(-1, -10)} ${t(-4, -9)}Q${t(0, -6)} ${t(3, -3)}Z`, col);   // round crest
  return g;
}
// soft wispy cloud streak (long ellipses)
const streak = (x, y, w, h, col, a) => wrap(x - w, x + w, `<g fill="${col}"${op(a)}>${ell(x, y, w, h, col)}${ell(x - w * 0.35, y - h * 0.7, w * 0.45, h * 0.8, col)}${ell(x + w * 0.3, y - h * 0.5, w * 0.5, h * 0.7, col)}</g>`);
// puffy cloud with a flat-ish base and a soft shade
function puffy(x, y, w, h, top, shade, out) {
  let g = pth(bumps(cloudPts(x, y + 3, w, h)), shade, out ? SO(out, 1.6) : '');
  g += pth(bumps(cloudPts(x - 1, y - 2, w * 0.96, h * 0.9)), top);
  g += ell(x - w * 0.15, y - h * 0.24, w * 0.12, h * 0.1, '#ffffff', op(0.7));
  return wrap(x - w * 0.6, x + w * 0.6, g);
}
// a frond: a curved rachis with paired leaflets
function frond(x0, y0, ang, len, droop, leaf, col, out, ow = 1.3, n = 9, back = false) {
  const a = ang * Math.PI / 180, x2 = x0 + Math.cos(a) * len, y2 = y0 + Math.sin(a) * len + droop;
  const cx = x0 + Math.cos(a) * len * 0.55, cy = y0 + Math.sin(a) * len * 0.55 - droop * 0.2;
  const P = t => [(1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * x2, (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * y2];
  let d = '';
  for (let i = 1; i <= n; i++) {
    const t = 0.12 + 0.86 * i / n, [px, py] = P(t), [qx, qy] = P(Math.min(1, t + 0.02)), da = Math.atan2(qy - py, qx - px) * 180 / Math.PI;
    const L = leaf * (1 - 0.55 * Math.pow(t, 1.6)), Wd = L * 0.42;
    d += leafD(px, py, da - 52, L, Wd).d + leafD(px, py, da + 52, L, Wd).d;
  }
  const [ex, ey] = P(1);
  d += leafD(ex, ey, Math.atan2(y2 - cy, x2 - cx) * 180 / Math.PI, leaf * 0.5, leaf * 0.16).d;
  return pth(d, back ? dk(col, 0.15) : col, SO(out, ow)) + stk(`M${f(x0)} ${f(y0)}Q${f(cx)} ${f(cy)} ${f(x2)} ${f(y2)}`, out, 1.8);
}

// a periodic strip between two wavy lines (same terms, offset)
const band = (y0, y1, terms) => { let d = ''; for (let x = 0; x <= W; x += 6) d += (x ? 'L' : 'M') + f(x) + ' ' + f(waveY(y0, terms, x)); for (let x = W; x >= 0; x -= 6) d += 'L' + f(x) + ' ' + f(waveY(y1, terms, x)); return d + 'Z'; };

// ---------- SKY ----------
function sky(b) {
  const R = rng(b.length * 101 + 7);
  let body = '', defs = '';
  if (b === 'dawn') {
    defs += rad('sg', [['0', '#fff3dc', 0.95], ['0.35', '#ffd9c0', 0.55], ['1', '#ffc9c0', 0]]);
    // faint fading stars near the top
    for (let i = 0; i < 26; i++) { const x = R() * W, y = 6 + R() * 50; body += wrap(x - 4, x + 4, circ(x, y, 0.9 + R() * 1.1, '#ffffff', op(f(0.25 + R() * 0.35)))); }
    // half-risen sun: glow, disc, and mist streaks crossing its lower half
    body += circ(300, 104, 120, 'url(#sg)');
    body += circ(300, 104, 44, '#fff1d6', SO('#ffd9b8', 3)) + circ(300, 104, 34, '#fff8e8', op(0.8));
    // pink wispy clouds
    [[120, 46, 110, 7], [520, 34, 150, 8], [790, 62, 120, 7], [640, 96, 90, 5], [40, 84, 80, 5], [900, 24, 70, 5]].forEach(([x, y, w, h]) => { body += streak(x, y, w, h, '#ffc2cf', 0.55) + streak(x + 10, y - 3, w * 0.7, h * 0.5, '#fff0ee', 0.6); });
    // mist bands low in the sky
    [[112, 10, 0.45], [128, 8, 0.55], [150, 16, 0.5], [190, 22, 0.45], [240, 26, 0.4]].forEach(([y, h, a], i) => {
      defs += linV('mb' + i, [['0', '#fff4f2', 0], ['0.5', '#fff4f2', a * 0.6], ['1', '#fff4f2', 0]], y - h, y + h);
      body += rect(0, y - h, W, h * 2, `url(#mb${i})`);
    });
    body += streak(300, 118, 120, 6, '#ffffff', 0.75) + streak(330, 104, 80, 4, '#ffffff', 0.55) + streak(260, 132, 140, 7, '#fff2f2', 0.65) + streak(700, 124, 150, 6, '#fff2f2', 0.5);
  } else if (b === 'noon') {
    defs += rad('sg', [['0', '#fffbe6', 0.9], ['0.4', '#fff6cc', 0.4], ['1', '#fff6cc', 0]]);
    body += circ(140, 54, 90, 'url(#sg)') + circ(140, 54, 30, '#fff9dc', SO('#ffeeaa', 2.5)) + circ(134, 48, 9, '#ffffff', op(0.7));
    [[360, 70, 150, 50], [700, 48, 120, 42], [920, 120, 110, 36], [520, 150, 90, 28], [70, 160, 100, 30], [250, 190, 70, 20]].forEach(([x, y, w, h]) => { body += puffy(x, y, w, h, '#ffffff', '#d6e8f5', '#bcd6ea'); });
  } else if (b === 'sunset') {
    defs += rad('sg', [['0', '#ffe6c2', 0.95], ['0.3', '#ffc1b0', 0.55], ['1', '#f7a8b8', 0]]);
    body += circ(620, 112, 150, 'url(#sg)');
    body += circ(620, 112, 46, '#ffd6bc', SO('#f6a6b4', 3)) + circ(620, 112, 36, '#ffe6d0', op(0.8));
    // long pink / violet cloud streaks
    [[140, 40, 170, 9, '#c49ad6'], [480, 26, 160, 8, '#b08ccc'], [820, 50, 170, 9, '#c49ad6'], [300, 84, 190, 8, '#f3a5c0'], [700, 100, 160, 7, '#f6b3c4'], [60, 112, 140, 6, '#f3a5c0'], [520, 128, 120, 5, '#ffc9c9']].forEach(([x, y, w, h, c]) => { body += streak(x, y, w, h, c, 0.75) + streak(x + 14, y + 2, w * 0.6, h * 0.35, '#ffe6e6', 0.55); });
    // three friendly pterosaurs gliding
    body += ptero(230, 62, 1.25, '#5d4a86', 0.2) + ptero(310, 44, 0.95, '#6a5592', 0.8) + ptero(362, 80, 0.8, '#6f5a96', 0);
  } else {
    defs += rad('mg', [['0', '#fff8dc', 0.6], ['0.4', '#dfe4ff', 0.18], ['1', '#dfe4ff', 0]]);
    defs += linV('mw', [['0', '#b9c4ff', 0], ['0.5', '#c8cfff', 0.16], ['1', '#b9c4ff', 0]], 40, 150);
    // milky band: a gentle wavy strip across the tile (periodic)
    body += pth(band(62, 132, [[1, 26, 0.6], [2, 8, 1.4]]), 'url(#mw)');
    for (let i = 0; i < 70; i++) { const x = R() * W, y = 60 + R() * 70 + Math.sin(x / W * 2 * Math.PI + 0.6) * 26; body += wrap(x - 3, x + 3, circ(x, y, 0.6 + R() * 0.9, '#ffffff', op(f(0.3 + R() * 0.4)))); }
    // stars: dots, twinkles and a few rounded 5-point stars
    for (let i = 0; i < 90; i++) { const x = R() * W, y = 6 + R() * 250, r = 0.7 + R() * 1.4; body += wrap(x - 3, x + 3, circ(x, y, r, '#f4f2ff', op(f(0.45 + R() * 0.5)))); }
    for (let i = 0; i < 12; i++) { const x = R() * W, y = 14 + R() * 200, r = 4 + R() * 4; body += wrap(x - r, x + r, pth(twinkle(x, y, r, 0.22), '#fff8dc', op(0.85))); }
    for (const [x, y, r] of [[90, 40, 6], [470, 30, 5], [600, 140, 5], [860, 70, 6]]) body += wrap(x - r, x + r, starR(x, y, r, '#fff3c4', op(0.9)));
    // moon: a soft glow and a fat friendly crescent
    body += circ(760, 56, 90, 'url(#mg)');
    body += pth(`M772 16A42 42 0 1 0 798 84A34 34 0 1 1 772 16Z`, '#fff4cf', SO('#e8d79e', 2.5));
    body += circ(752, 72, 4, '#efe2b4', op(0.8)) + circ(742, 50, 2.6, '#efe2b4', op(0.8));
    // a few soft night clouds
    body += streak(220, 110, 140, 6, '#6c78b8', 0.35) + streak(560, 130, 160, 7, '#6c78b8', 0.3);
  }
  return svg(960, 540, body, defs);
}

// ---------- FAR (960x300 horizon band) ----------
const FARC = {   // back ridge, volcano, mid hills, front hills, silhouettes, accents
  dawn: { a: '#dcc6dc', v: '#cdb3cc', b: '#c5c3cb', c: '#c9cec0', sil: '#aea5bc', steam: '#ffffff', mist: '#fff3f3', mistA: 0.55 },
  noon: { a: '#a9cfd4', v: '#9ab9b8', b: '#9fca8e', c: '#b2d496', sil: '#6f9d78', steam: '#ffffff', mist: '#ffffff', mistA: 0.2 },
  sunset: { a: '#d3a9cc', v: '#b08bbb', b: '#a785b3', c: '#c09eb4', sil: '#76609a', steam: '#ffe2ea', mist: '#f6c8d8', mistA: 0.3 },
  night: { a: '#33437a', v: '#2b3a6c', b: '#35467a', c: '#394b7c', sil: '#243163', steam: '#9aa6d8', mist: '#7c88c4', mistA: 0.18 }
};
function far(b) {
  const C = FARC[b], P = Z[b], R = rng(b.length * 37 + 3);
  let body = '', defs = '';
  const A = [[1, 12, 0.3], [2, 9, 1.2], [5, 4, 2.0]], B = [[1, 8, 2.4], [3, 7, 0.4], [7, 3, 1.1]], Cc = [[2, 5, 1.6], [4, 3, 0.2], [9, 2, 2.7]];
  const YA = 178, YB = 216, YC = 250;
  defs += linV('fm', [['0', C.mist, 0], ['0.5', C.mist, C.mistA], ['1', C.mist, 0]], 186, 240);
  defs += linV('fb', [['0', P.floorFar, 0], ['1', P.floorFar, 1]], 250, 281);
  // back ridge
  body += pth(wave(YA, A, 300), C.a);
  // the sleepy volcano (once per tile)
  const vx = 690;
  {  // a low, sleepy cone: top y 132, base y 232; a closed-eye crater rim and a small steam puff
    const T = (px, py) => `${f(vx + px)} ${f(py)}`;
    body += pth(`M${T(-140, 232)}C${T(-84, 214)} ${T(-46, 160)} ${T(-24, 136)}Q${T(-12, 128)} ${T(0, 132)}Q${T(12, 128)} ${T(24, 136)}C${T(46, 160)} ${T(84, 214)} ${T(140, 232)}Z`, C.v);
    body += pth(`M${T(6, 134)}C${T(28, 160)} ${T(70, 210)} ${T(140, 232)}L${T(40, 232)}C${T(30, 190)} ${T(18, 160)} ${T(6, 134)}Z`, dk(C.v, 0.08), op(0.6));
    body += pth(`M${T(-24, 136)}Q${T(-12, 128)} ${T(0, 132)}Q${T(12, 128)} ${T(24, 136)}Q${T(0, 144)} ${T(-24, 136)}Z`, b === 'night' ? '#c77a8e' : lt(C.v, 0.25), op(b === 'night' ? 0.6 : 0.85));
    const sc = b === 'night' ? 0.5 : 0.85;
    body += `<g fill="${C.steam}"${op(sc)}>${circ(vx - 2, 122, 7)}${circ(vx + 8, 114, 8.5)}${circ(vx + 20, 108, 7)}${circ(vx + 4, 106, 6)}${circ(vx + 30, 102, 5)}</g>`;
  }
  // mist between the ridge and the hills
  body += rect(0, 186, W, 54, 'url(#fm)');
  // mid hills
  body += pth(wave(YB, B, 300), C.b);
  // long-necks on the mid hills (grazing family) — none crossing the tile edge
  const onB = x => waveY(YB, B, x) + 6;
  body += longNeck(250, onB(250), 0.95, C.sil, 1, false) + longNeck(300, onB(300) + 2, 0.6, C.sil, 1, true) + longNeck(470, onB(470) + 2, 0.75, C.sil, -1, true);
  // cycad silhouettes
  for (const [x, h] of [[90, 26], [118, 18], [560, 22], [870, 28], [905, 20], [380, 16]]) body += wrap(x - 18, x + 18, palmSil(x, waveY(YB, B, x) + 4, h, C.sil));
  // front hills to the floor
  body += pth(wave(YC, Cc, 300), C.c);
  for (const [x, h] of [[20, 20], [660, 24], [690, 16], [212, 14]]) body += wrap(x - 18, x + 18, palmSil(x, waveY(YC, Cc, x) + 4, h, dk(C.c, 0.18)));
  if (b === 'dawn') body += `<g transform="translate(0 44)">${rect(0, 186, W, 54, 'url(#fm)')}</g>`;
  body += rect(0, 250, W, 31, 'url(#fb)') + rect(0, 280, W, 20, P.floorFar);
  // night: glow dots (fireflies / glow-worms) on the hills
  if (b === 'night') {
    defs += glow('gd', '#ffe58a', 0.8);
    const seen = []; // keep dots ≥ 34 px apart so no two ever read as a pair of eyes
    for (let i = 0; i < 60 && seen.length < 20; i++) { const x = R() * W, y = waveY(YB, B, x) + 8 + R() * 44, r = 1.2 + R() * 1.2; if (seen.some(([u, v]) => Math.hypot(Math.min(Math.abs(u - x), W - Math.abs(u - x)), v - y) < 34)) continue; seen.push([x, y]); body += wrap(x - 8, x + 8, circ(x, y, r * 4, 'url(#gd)') + circ(x, y, r, '#fff6c8')); }
  }
  if (b === 'noon') { // little sunlit tops
    body += pth(band(YB, YB + 5, B), '#d9ecb0', op(0.5));
  }
  return svg(960, 300, body, defs);
}

// ---------- PROPS (160x220, base y 214, centre x 80) ----------
const PB = 214;
function props(b) {
  const L = LIGHT[b], night = b === 'night', out = c => dk(c, 0.42, '#2a2030');
  const shadow = (w, a = 0.2) => ell(80, PB - 1, w, w * 0.15, night ? '#0b1030' : '#3d2b38', op(a));
  const P = [];
  // 0: fern clump
  {
    const g0 = L('#62a24c'), g1 = L('#82c062'), o = out(L('#4f8a3c'));
    let g = shadow(60);
    for (const [a, l, d] of [[-150, 66, 26], [-122, 84, 18], [-100, 92, 8], [-78, 88, 10], [-56, 82, 18], [-30, 64, 26]]) g += frond(80, 204, a, l, d, 16, g0, o, 1.3, 7, true);
    for (const [a, l, d] of [[-165, 70, 40], [-138, 92, 30], [-108, 104, 14], [-86, 108, 12], [-62, 98, 22], [-14, 70, 40]]) g += frond(80, 208, a, l, d, 18, g1, o, 1.4, 8);
    g += ell(80, 209, 18, 6, L('#6a8a3a'), SO(o, 2));
    // a few curled fiddleheads
    P.push(g);
  }
  // 1: cycad palm (slim and tall, so it never reads as the stubby fern-tree obstacle)
  {
    const tr = L('#9b7b5a'), trd = L('#7a5d42'), o = out(tr), fr = L('#4f9a46'), fr2 = L('#66b05a'), fo = out(L('#3f7a38'));
    let g = shadow(34);
    g += pth('M68 214C66 180 70 140 74 104L86 104C90 140 94 180 92 214Z', tr, SO(o, 2.4));
    g += pth('M80 104L86 104C90 140 94 180 92 214L82 214C84 170 82 140 80 104Z', trd, op(0.6));
    // bark scales (diamond rows)
    for (let y = 110; y < 210; y += 9) { const hw = 6 + (y - 104) * 0.05; for (let k = -1; k <= 1; k++) g += stk(`M${f(80 + k * hw - 4)} ${f(y)}L${f(80 + k * hw)} ${f(y + 5)}L${f(80 + k * hw + 4)} ${f(y)}`, o, 1.3, op(0.55)); }
    for (const [a, l, d] of [[-170, 62, 38], [-140, 66, 26], [-112, 60, 14], [-68, 60, 14], [-40, 66, 26], [-10, 62, 38]]) g += frond(80, 104, a, l, d, 12, fr, fo, 1.2, 10, true);
    for (const [a, l, d] of [[-158, 66, 46], [-125, 64, 24], [-90, 56, 8], [-55, 64, 24], [-22, 66, 46]]) g += frond(80, 106, a, l, d, 13, fr2, fo, 1.3, 10);
    g += ell(80, 104, 11, 8, L('#b7924a'), SO(o, 2)) + ell(77, 101, 4, 2.4, '#ffffff', op(0.35));
    P.push(g);
  }
  // 2: baby triceratops sitting by the trail (napping at night)
  {
    const sk = L('#93b99c'), sh = L('#75a07f'), be = L('#d9e5c0'), fr = L('#e0ae84'), frs = L('#c98f68'), hn = L('#f4ead2'), o = out(L('#5d8668')), fo = out(fr);
    let g = shadow(58, 0.22);
    // tail curling on the ground
    g += pth('M118 196C138 196 150 200 152 190C154 182 146 178 142 184C148 186 146 194 136 192C128 190 122 188 116 188Z', sk, SO(o, 2.6));
    // body
    g += ell(92, 176, 46, 36, sk, SO(o, 3));
    g += pth('M100 142C126 146 140 168 136 194C128 208 112 212 96 212C120 196 124 166 100 142Z', sh, op(0.55));
    g += ell(82, 186, 26, 22, be);
    // back spots
    for (const [x, y, r] of [[104, 152, 5], [118, 162, 4], [92, 146, 3.5], [126, 178, 3.5]]) g += circ(x, y, r, sh);
    // hind leg (big haunch) + feet
    g += ell(118, 192, 20, 18, sk, SO(o, 2.6)) + ell(112, 210, 16, 6, sk, SO(o, 2.4));
    for (const tx of [102, 109, 116]) g += circ(tx, 212, 2.2, hn, SO(o, 1));
    // front legs
    g += rrect(56, 184, 15, 28, 7, sk, SO(o, 2.4)) + rrect(76, 188, 15, 25, 7, sh, SO(o, 2.4));
    for (const tx of [59, 64, 69, 79, 84, 89]) g += circ(tx, 211, 1.9, hn, SO(o, 0.9));
    // frill behind the head (scalloped)
    const fp = []; for (let i = 0; i <= 8; i++) { const a = (-200 + i * 27) * Math.PI / 180; fp.push([60 + Math.cos(a) * 38, 118 + Math.sin(a) * 34]); }
    g += pth(bumps(fp, 0.55), fr, SO(fo, 2.6));
    for (let i = 0; i < 7; i++) { const a = (-188 + i * 30) * Math.PI / 180; g += circ(60 + Math.cos(a) * 30, 118 + Math.sin(a) * 26, 3.4, frs); }
    // head
    g += pth('M86 124C92 146 82 164 58 166C36 168 18 158 18 144C18 128 32 116 50 112C68 108 82 112 86 124Z', sk, SO(o, 3));
    g += pth('M22 150C30 162 48 166 62 162C48 160 32 156 22 150Z', sh, op(0.6));
    // beak
    g += pth('M20 136C12 138 8 146 12 152C16 154 20 152 22 150Z', hn, SO(o, 2));
    // horns (soft and rounded)
    g += pth('M28 128C24 120 24 112 28 108C32 114 34 120 34 126Z', hn, SO(o, 2));
    g += pth('M52 112C50 100 52 88 58 82C62 92 62 104 60 112Z', hn, SO(o, 2));
    g += pth('M70 116C72 104 76 94 82 90C84 100 82 110 78 118Z', hn, SO(o, 2));
    // cheek + face
    g += ell(46, 150, 6, 3.6, L('#f2a0a0'), op(0.55));
    if (night) {
      g += stk('M44 132Q50 137 56 132', o, 2.4) + stk('M34 152Q40 156 46 154', o, 1.8);
      g += circ(16, 128, 4, '#dfeaff', SO('#9fb0e0', 1) + op(0.75)) + circ(10, 118, 2.4, '#dfeaff', op(0.6)); // sleepy bubble
    } else {
      g += ell(50, 132, 6.5, 7.5, '#2b2034') + circ(52.5, 129, 2.4, '#ffffff') + circ(48, 135.5, 1.1, '#ffffff');
      g += stk('M34 150Q41 156 48 151', o, 1.8);
    }
    g += circ(24, 140, 1.4, o);
    P.push(g);
  }
  // 3: nest of pale eggs on a mossy stone with a flower (night: glow mushrooms)
  {
    const st = L('#9aa6b8'), sts = L('#7c879c'), o = out(st), ms = L('#7fae5a'), mso = out(ms), ne = L('#b48a5a'), neo = out(ne), e1 = L('#e3dcea'), e2 = L('#e2ead6');
    let g = shadow(62);
    g += pth('M22 210C14 194 22 174 46 168C66 162 100 162 118 168C140 176 148 196 140 210Z', st, SO(o, 3));
    g += pth('M100 168C124 172 140 186 140 210L110 210C122 196 118 180 100 168Z', sts, op(0.6));
    g += ell(46, 186, 10, 5, lt(st, 0.35), op(0.5));
    // moss cap
    g += pth(bumps([[24, 190], [30, 176], [46, 168], [66, 164], [88, 164], [108, 166], [126, 172], [138, 186]], 0.6) .replace('Z', '') + 'Q80 176 24 190Z', ms, SO(mso, 2));
    // nest bowl with eggs
    g += ell(66, 160, 8.5, 11, e1, SO(dk(e1, 0.35), 2)) + ell(84, 156, 9, 12.5, e2, SO(dk(e2, 0.35), 2)) + ell(100, 161, 8, 10, e1, SO(dk(e1, 0.35), 2));
    for (const [x, y] of [[63, 155], [81, 150], [97, 156]]) g += ell(x, y, 2.4, 3.4, '#ffffff', op(0.7));
    g += pth('M48 160C50 176 66 182 82 182C100 182 114 176 116 160C104 170 60 170 48 160Z', ne, SO(neo, 2.4));
    for (let i = 0; i < 6; i++) g += stk(`M${50 + i * 11} ${f(163 + (i % 2) * 6)}L${62 + i * 11} ${f(169 - (i % 2) * 4)}`, neo, 1.4, op(0.75));
    g += stk('M44 160Q82 172 120 158', neo, 2.2);
    if (night) {
      const gl = '#c9f59a';
      g = `<defs>${glow('mg', gl, 0.55)}</defs>` + g;
      for (const [x, y, s] of [[130, 196, 1], [142, 202, 0.75], [30, 200, 0.85], [118, 204, 0.6]]) {
        g += circ(x, y - 12 * s, 18 * s, 'url(#mg)');
        g += rrect(x - 2.6 * s, y - 10 * s, 5.2 * s, 12 * s, 2.4 * s, '#d9dcef', SO('#6d7299', 1.2));
        g += pth(`M${f(x - 10 * s)} ${f(y - 9 * s)}Q${f(x)} ${f(y - 24 * s)} ${f(x + 10 * s)} ${f(y - 9 * s)}Z`, gl, SO('#6aa86a', 1.4));
        g += circ(x - 3 * s, y - 14 * s, 1.6 * s, '#ffffff', op(0.8));
      }
    } else {
      const pe = L('#a9b8f0'), pc = L('#ffd36a'), po = out(pe);
      g += stk('M30 188Q24 162 30 142', L('#5e8f45'), 2.4) + pth(leafD(27, 168, -150, 14, 5).d, ms, SO(mso, 1.2));
      for (let i = 0; i < 5; i++) { const a = (-90 + i * 72) * Math.PI / 180; g += circ(30 + Math.cos(a) * 6.5, 140 + Math.sin(a) * 6.5, 5.2, pe, SO(po, 1.3)); }
      g += circ(30, 140, 4, pc, SO(dk(pc, 0.4), 1.2));
    }
    P.push(g);
  }
  return P.map(x => svg(160, 220, x));
}

// ---------- PARTICLES ----------
function particles() {
  const P = {};
  const g1 = (id, col, a) => `<defs>${rad(id, [['0', col, a], ['0.55', col, a * 0.5], ['1', col, 0]])}</defs>`;
  P.dust = svg(32, 32, g1('d', '#efe1cc', 0.9) + circ(16, 16, 15, 'url(#d)') + circ(12, 17, 6, '#f6ecdc', op(0.7)) + circ(19, 14, 5, '#faf3e8', op(0.7)) + circ(17, 19, 4.5, '#e6d6bd', op(0.6)));
  P.sparkle = svg(32, 32, g1('g', '#ffffff', 0.5) + circ(16, 16, 14, 'url(#g)') + pth(twinkle(16, 16, 13, 0.18), '#ffffff', SO('#fff6dc', 0.8)) + circ(16, 16, 2.6, '#ffffff'));
  {
    const wing = (rot, len) => `<g transform="rotate(${rot} 16 13)">${ell(16 + len * 0.5, 13, len * 0.5, 2.6, '#dff6f4', SO('#5fb3ad', 0.8) + op(0.85))}${stk(`M17 13L${f(15 + len * 0.9)} 13`, '#9ad6d0', 0.5)}</g>`;
    P.dragonfly = svg(32, 32, wing(-12, 12) + wing(12, 12) + wing(168, 12) + wing(192, 12) +
      pth('M14.6 13L17.4 13L16.7 28Q16 29.4 15.3 28Z', '#22a19a', SO('#126a66', 0.7)) + stk('M15.2 18H16.8M15.3 22H16.7M15.4 25.5H16.6', '#126a66', 0.5, op(0.7)) + circ(16, 12, 2.6, '#2ab0a8', SO('#126a66', 0.8)) +
      circ(14.8, 8.4, 1.8, '#1b5f72') + circ(17.2, 8.4, 1.8, '#1b5f72') + circ(14.4, 8, 0.6, '#ffffff') + circ(16.8, 8, 0.6, '#ffffff'));
  }
  P.pollen = svg(32, 32, g1('p', '#fff1a6', 0.75) + circ(16, 16, 12, 'url(#p)') + circ(16, 16, 3.6, '#fff4b8') + stk('M16 10V22M10 16H22M12 12L20 20M20 12L12 20', '#fffbe0', 0.8, op(0.8)));
  P.mist = svg(64, 32, `<defs>${rad('m', [['0', '#ffffff', 0.7], ['0.6', '#ffffff', 0.3], ['1', '#ffffff', 0]])}</defs>` + ell(32, 17, 30, 10, 'url(#m)') + ell(22, 14, 18, 8, 'url(#m)') + ell(42, 15, 18, 7, 'url(#m)'));
  {
    const lf = leafD(5, 27, -48, 25, 6.5);
    let s = `<g transform="translate(1.5 1.5)">${pth(lf.d, '#2f5a32', op(0.2))}</g>` + pth(lf.d, '#7cc061', SO('#3f7a38', 1.3)) + pth(lf.half, '#5fa84c', op(0.6)) + stk(lf.vein, '#cdeeb0', 0.9);
    for (let i = 1; i < 5; i++) { const t = i / 5, x = 5 + Math.cos(-48 * Math.PI / 180) * 25 * t * 0.85, y = 27 + Math.sin(-48 * Math.PI / 180) * 25 * t * 0.85; s += stk(`M${f(x)} ${f(y)}l${f(3.5 * (1 - t) + 1)} ${f(2.2 * (1 - t) + 0.6)}M${f(x)} ${f(y)}l${f(-2.2 * (1 - t) - 0.6)} ${f(-3.5 * (1 - t) - 1)}`, '#cdeeb0', 0.6, op(0.8)); }
    P.leaf = svg(32, 32, s);
  }
  P.star = svg(32, 32, g1('t', '#fff3c4', 0.5) + circ(16, 16, 15, 'url(#t)') + starR(16, 16.8, 10, '#fff1bf') + circ(14, 14, 1.6, '#ffffff', op(0.9)));
  P.firefly = svg(32, 32, g1('f', '#ffe27a', 0.9) + circ(16, 16, 15, 'url(#f)') + circ(16, 16, 4, '#fff3b8') + circ(15, 15, 1.6, '#ffffff'));
  P.puff = svg(32, 32, `<g fill="#e6e4f0">${circ(11, 18, 7.6)}${circ(20.5, 18, 8.2)}${circ(16, 12, 7.6)}</g><g fill="#ffffff">${circ(11, 17, 6.4)}${circ(20.5, 16.8, 7)}${circ(15.6, 11.2, 6.4)}</g>` + ell(13, 9, 2.8, 1.6, '#ffffff'));
  P.ring = svg(32, 32, circ(16, 16, 12.5, 'none', SO('#ffffff', 2.2)) + circ(16, 16, 9.5, 'none', SO('#ffffff', 0.8) + op(0.45)));
  return P;
}

// ---------- write everything ----------
const KEYS = ['skyTop', 'skyBottom', 'floorFar', 'floorNear', 'path', 'pathEdge', 'divider', 'vig', 'haze', 'dark'];
const pal = {};
for (const b of BI) {
  write(`levels/${b}/sky.svg`, sky(b));
  write(`levels/${b}/far.svg`, far(b));
  props(b).forEach((p, i) => write(`levels/${b}/prop_${i}.svg`, p));
  pal[b] = Object.fromEntries(KEYS.map(k => [k, Z[b][k]]));
}
write('levels/palette.json', JSON.stringify(pal, null, 2) + '\n');
const PT = particles();
for (const [k, v] of Object.entries(PT)) write(`particles/${k}.svg`, v);
// remove the playroom leftovers from the fork
for (const d of ['meadow', 'pillows', 'crayon', 'stars']) fs.rmSync(path.join(OUT, 'levels', d), { recursive: true, force: true });
for (const n of ['butterfly', 'feather', 'confetti']) fs.rmSync(path.join(OUT, 'particles', n + '.svg'), { force: true });
console.log(`wrote ${BI.length * 6} level files + palette.json + ${Object.keys(PT).length} particles to ${OUT}`);
