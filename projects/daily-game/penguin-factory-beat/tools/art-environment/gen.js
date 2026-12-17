// Pim's Leaf Factory: environment art generator (4 factory shifts + shared room props + particles).
// Writes original, hand-authored SVGs (seeded, deterministic). No <text>, fonts, scripts or external refs.
// Usage: node gen.js [assetsDir]
// Contract: docs/DESIGN.md §3, §4.2, §4.3.
//  - levels/<shift>/wallpaper.svg 256x256 opaque, seamless in x AND y (panel grid divides 256; panels that cross an
//    edge are re-emitted at ±256 via wrap()).
//  - levels/<shift>/window.svg    320x260 arched steel-grid window (4x3 panes); opaque inside the arch + sill,
//    transparent outside. Sky by time of day with the giant Robot Tree.
//  - levels/<shift>/floor.svg     512x192 opaque steel floor, seamless in x (all periods divide 512), top edge y=0.
//  - room/beam.svg 512x48 (tiles in x), room/pipe.svg 64x256 (tiles in y, centre x=32), room/lift.svg 120x60
//    (top surface y=12), room/decor_0..5.svg 160x160 (base y=150), room/lamp.svg 96x96 (hook (48,0)),
//    room/clock.svg 96x96 (centre (48,48), no hands).
//  - particles/*.svg 32x32 centred.
// Palette rule: walls/floors are low-contrast cool greys / lilac / blue / indigo, never green or copper-orange.
const fs = require('fs');
const path = require('path');
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../game/assets/default'));
const f = n => (Math.round(n * 10) / 10).toString();

// ---------- helpers ----------
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const svg = (w, h, body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const toHex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = hex(a), B = hex(b); return toHex(A.map((v, i) => v + (B[i] - v) * t)); };
const dark = (c, t = 0.45) => mix(c, '#1c2238', t);   // outline / shade: a dark cool tone of the fill, never black
const lite = (c, t = 0.35) => mix(c, '#ffffff', t);
const OL = (c, w = 3) => ` stroke="${c}" stroke-width="${f(w)}" stroke-linejoin="round" stroke-linecap="round"`;
const circ = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${extra}/>`;
const ell = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${extra}/>`;
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}"${extra}/>`;
const pth = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const stk = (d, col, w, extra = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const stops = s => s.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a !== undefined ? ` stop-opacity="${a}"` : ''}/>`).join('');
const rad = (id, s, extra = '') => `<radialGradient id="${id}"${extra}>${stops(s)}</radialGradient>`;
const lin = (id, s, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops(s)}</linearGradient>`;
const star5 = (cx, cy, R, r, rot = -90) => { let d = ''; for (let i = 0; i < 10; i++) { const a = (rot + i * 36) * Math.PI / 180, q = i % 2 ? r : R; d += (i ? 'L' : 'M') + f(cx + Math.cos(a) * q) + ' ' + f(cy + Math.sin(a) * q); } return d + 'Z'; };
const twinkle = (cx, cy, R, r) => { // 4-point concave sparkle
  let d = '';
  for (let i = 0; i < 4; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 2, b = a + Math.PI / 2;
    d += (i ? 'L' : 'M') + f(cx + Math.cos(a) * R) + ' ' + f(cy + Math.sin(a) * R) + `Q${f(cx + Math.cos(a + Math.PI / 4) * r)} ${f(cy + Math.sin(a + Math.PI / 4) * r)} ${f(cx + Math.cos(b) * R)} ${f(cy + Math.sin(b) * R)}`;
  }
  return d + 'Z';
};
const hexD = (cx, cy, r, rot = 0) => { let d = ''; for (let i = 0; i < 6; i++) { const a = (rot + i * 60) * Math.PI / 180; d += (i ? 'L' : 'M') + f(cx + Math.cos(a) * r) + ' ' + f(cy + Math.sin(a) * r); } return d + 'Z'; };
// emit fn(x, y) for each wrapped copy (radius rr) that touches the tile
function wrap(x, y, rr, fn, W, H, wrapX = true, wrapY = true) {
  let o = '';
  for (const dx of (wrapX ? [-W, 0, W] : [0])) for (const dy of (wrapY ? [-H, 0, H] : [0])) {
    const X = x + dx, Y = y + dy;
    if (X + rr < 0 || X - rr > W || Y + rr < 0 || Y - rr > H) continue;
    o += fn(X, Y);
  }
  return o;
}
// a leaf shape from base (x,y) along angle a (deg), length L, half-width w
const leafD = (x, y, a, L, w) => { const r = a * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); const P = (u, v) => f(x + u * c - v * s) + ' ' + f(y + u * s + v * c); return `M${P(0, 0)}C${P(L * 0.2, -w * 1.25)} ${P(L * 0.75, -w)} ${P(L, 0)}C${P(L * 0.75, w)} ${P(L * 0.2, w * 1.25)} ${P(0, 0)}Z`; };
const tinLeaf = (x, y, a, L, col, vein, ow = 1.4) => {
  const r = a * Math.PI / 180, ex = x + Math.cos(r) * L * 0.85, ey = y + Math.sin(r) * L * 0.85;
  return pth(leafD(x, y, a, L, L * 0.36), col, ow ? OL(dark(col, 0.45), ow) : '') + stk(`M${f(x)} ${f(y)}L${f(ex)} ${f(ey)}`, vein, Math.max(0.7, L * 0.07));
};
// small cute rivet (dome with a highlight)
const rivet = (x, y, r, col, ol) => circ(x, y, r, col, ol ? OL(ol, Math.max(0.8, r * 0.35)) : '') + circ(x - r * 0.3, y - r * 0.3, r * 0.38, lite(col, 0.55), ' opacity=".8"');
const write = (rel, s) => { const p = path.join(OUT, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };

// =====================================================================================
// SHIFT PALETTES (walls + floor + window frame)
// =====================================================================================
const SHIFTS = ['dawn', 'noon', 'sunset', 'night'];
const PAL = {
  //        wall panel  wall gap    rivet       floor plate floor dark  frame steel
  dawn:   { panel: '#bdb5cf', gap: '#a69dbd', ink: '#5d5378', floor: '#9d95b3', floorDk: '#7d7598', frame: '#8a80a6', glass: 0.10 },
  noon:   { panel: '#c4d0de', gap: '#aebccf', ink: '#4c5d78', floor: '#9fadc0', floorDk: '#7f8ea4', frame: '#8094b0', glass: 0.12 },
  sunset: { panel: '#cbc0ba', gap: '#b5a9a7', ink: '#66545c', floor: '#a69a9b', floorDk: '#867a7e', frame: '#957f92', glass: 0.10 },
  night:  { panel: '#474479', gap: '#3a376a', ink: '#1d1b45', floor: '#4f4c86', floorDk: '#3c396e', frame: '#6c6aa6', glass: 0.08 },
};

// =====================================================================================
// WALLPAPER 256x256: riveted steel panels (128x128 cells, second row offset by 64), soft seams, cute bolt heads
// =====================================================================================
function wallpaper(t) {
  const P = PAL[t], W = 256, night = t === 'night';
  const hi = lite(P.panel, night ? 0.07 : 0.22), lo = mix(P.panel, P.gap, 0.55), rv = mix(P.panel, P.ink, night ? 0.25 : 0.22), rvO = mix(P.panel, P.ink, night ? 0.5 : 0.42);
  let o = rect(0, 0, W, W, P.gap);
  const g = 3, rr = 7;
  const panel = (x, y, kind) => {
    let s = rect(x + g, y + g, 128 - 2 * g, 128 - 2 * g, P.panel, ` rx="${rr}"`);
    s += pth(`M${x + g + rr} ${y + g + 1.5}H${x + 128 - g - rr}`, 'none', ` stroke="${hi}" stroke-width="3" stroke-linecap="round" opacity=".9"`);
    s += pth(`M${x + g + 1.5} ${y + g + rr}V${y + 128 - g - rr}`, 'none', ` stroke="${hi}" stroke-width="2" stroke-linecap="round" opacity=".6"`);
    s += pth(`M${x + g + rr} ${y + 128 - g - 1.5}H${x + 128 - g - rr}`, 'none', ` stroke="${lo}" stroke-width="3" stroke-linecap="round"`);
    s += pth(`M${x + 128 - g - 1.5} ${y + g + rr}V${y + 128 - g - rr}`, 'none', ` stroke="${lo}" stroke-width="2" stroke-linecap="round" opacity=".7"`);
    for (const [u, v] of [[12, 12], [116, 12], [12, 116], [116, 116]]) s += rivet(x + u, y + v, 2.8, rv, rvO);
    if (kind === 1) { // vent: three rounded slots
      for (let i = 0; i < 3; i++) s += rect(x + 44, y + 54 + i * 9, 40, 4, lo, ' rx="2" opacity=".6"') + rect(x + 44, y + 54 + i * 9 + 3.4, 40, 1.2, hi, ' rx=".6" opacity=".5"');
    } else if (kind === 2) { // pair of pressed ribs
      for (const v of [46, 82]) s += rect(x + 24, y + v, 80, 2.6, lo, ' rx="1.3" opacity=".6"') + rect(x + 24, y + v + 2.6, 80, 1.4, hi, ' rx=".7" opacity=".6"');
    } else if (kind === 3) { // a cute hex bolt head with a slot
      s += pth(hexD(x + 64, y + 64, 7.5, 30), rv, OL(rvO, 1.4)) + circ(x + 64, y + 64, 4.2, lite(rv, 0.12)) + stk(`M${x + 61} ${y + 64}H${x + 67}`, rvO, 1.4) + circ(x + 61.5, y + 61, 1.2, lite(rv, 0.5), ' opacity=".8"');
    }
    return s;
  };
  o += panel(0, 0, 0) + panel(128, 0, 1);
  o += wrap(64, 128, 70, (X, Y) => panel(X - 64, Y, 2), W, W, true, false);
  o += wrap(192, 128, 70, (X, Y) => panel(X - 64, Y, 3), W, W, true, false);
  // a very soft horizontal light band (period 256, wraps) so the wall is not flat
  return svg(W, W, o);
}

// =====================================================================================
// FLOOR 512x192: steel tread plates, yellow/white safety line at the top
// =====================================================================================
function floor(t) {
  const P = PAL[t], W = 512, H = 192, night = t === 'night';
  const plate = P.floor, dk = P.floorDk, ink = mix(P.floor, P.ink, 0.6);
  const defs = lin('fg', [['0', lite(plate, night ? 0.06 : 0.08)], ['0.35', plate], ['1', dk]])
    + lin('fs', [['0', '#000', 0], ['1', '#000', 0]])
    + `<clipPath id="sl"><rect x="0" y="9" width="${W}" height="12"/></clipPath>`;
  let o = rect(0, 0, W, H, 'url(#fg)');
  // top lip (front edge of the stage)
  o += rect(0, 0, W, 4, lite(plate, night ? 0.22 : 0.4)) + rect(0, 4, W, 2, mix(plate, ink, 0.3));
  // safety line: yellow + white diagonal stripes, period 32 (divides 512)
  const Y = night ? '#d9c45e' : '#f0d66a', Wt = night ? '#c9cde6' : '#f6f4ee';
  o += rect(0, 9, W, 12, Wt);
  let st = '';
  for (let x = -16; x < W + 16; x += 32) st += pth(`M${x} 21L${x + 12} 9H${x + 28}L${x + 16} 21Z`, Y);
  o += `<g clip-path="url(#sl)">${st}</g>`;
  o += rect(0, 8, W, 1.5, mix(plate, ink, 0.45)) + rect(0, 21, W, 1.5, mix(plate, ink, 0.45));
  // plate seams every 128 (x = 0 is drawn at both edges so it wraps)
  for (const x of [0, 128, 256, 384, 512]) {
    o += rect(x - 1.5, 26, 3, H - 26, mix(plate, ink, 0.35)) + rect(x + 1.5, 26, 1.5, H - 26, lite(plate, 0.12), ' opacity=".7"');
  }
  o += rect(0, 25, W, 2, mix(plate, ink, 0.25));
  o += rect(0, 104, W, 2.5, mix(plate, ink, 0.28)) + rect(0, 106.5, W, 1.2, lite(plate, 0.1), ' opacity=".6"');
  // tread diamonds: short slanted lozenges alternating direction on a 16 px grid (periods divide 512)
  let tr = '';
  for (let row = 0; row < 10; row++) {
    const y = 36 + row * 15.6, sh = row % 2 ? 8 : 0;
    for (let x = sh; x < W; x += 16) {
      const dir = ((x - sh) / 16 + row) % 2 ? 1 : -1;
      tr += stk(`M${f(x + 5)} ${f(y + 2.5 * dir)}L${f(x + 11)} ${f(y - 2.5 * dir)}`, 'X', 2.6);
    }
  }
  o += tr.replace(/stroke="X"/g, `stroke="${mix(plate, ink, 0.18)}"`);
  o += tr.replace(/stroke="X"/g, `stroke="${lite(plate, 0.18)}"`).replace(/d="M([\d.]+) ([\d.-]+)L([\d.]+) ([\d.-]+)"/g, (m, a, b, c, d) => `d="M${f(+a - 0.6)} ${f(+b - 0.9)}L${f(+c - 0.6)} ${f(+d - 0.9)}"`).replace(/stroke-width="2.6"/g, 'stroke-width="1.1" opacity=".55"');
  // rivets beside the seams
  for (const x of [0, 128, 256, 384, 512]) for (const y of [34, 96, 116, 178]) for (const dx of [-7, 7]) {
    const X = x + dx; if (X < -4 || X > W + 4) continue;
    o += rivet(X, y, 2.6, mix(plate, ink, 0.12), mix(plate, ink, 0.45));
  }
  // depth shade: deeper rows darker
  o += rect(0, 110, W, 82, dk, ' opacity=".25"');
  return svg(W, H, o, defs);
}

// =====================================================================================
// WINDOW 320x260: arched steel-grid window with the sky and the giant Robot Tree
// =====================================================================================
const ARCH_OUT = 'M8 250V120A152 110 0 0 1 312 120V250Z';
const ARCH_IN = 'M24 244V122A136 98 0 0 1 296 122V244Z';
// giant Robot Tree: riveted metal trunk, knuckle-jointed branches, round crown, antenna light
function robotTree(cx, by, o) {
  const r = rng(o.seed || 7); let s = '';
  const tr = o.trunk, trO = o.trunkO || dark(tr, 0.4);
  if (o.glow) s += circ(cx, by - 128, 92, 'url(#tglow)');
  // crown blobs (behind branches)
  const crown = [[0, -132, 44], [-38, -118, 32], [38, -120, 33], [-22, -156, 30], [24, -158, 30], [0, -170, 26], [-52, -140, 22], [52, -144, 22]];
  if (o.crown) {
    for (const [dx, dy, rr] of crown) s += circ(cx + dx, by + dy, rr + 2.5, o.crownO);
    for (const [dx, dy, rr] of crown) s += circ(cx + dx, by + dy, rr, o.crown);
    if (o.crownHi) for (const [dx, dy, rr] of crown) s += circ(cx + dx - rr * 0.25, by + dy - rr * 0.3, rr * 0.55, o.crownHi, ' opacity=".55"');
  }
  // trunk (tapered, banded)
  s += pth(`M${cx - 16} ${by}L${cx - 9} ${by - 96}H${cx + 9}L${cx + 16} ${by}Z`, tr, OL(trO, 2.5));
  s += pth(`M${cx - 26} ${by + 1}Q${cx - 18} ${by - 10} ${cx - 14} ${by - 14}L${cx - 12} ${by + 1}Z`, tr, OL(trO, 2));
  s += pth(`M${cx + 26} ${by + 1}Q${cx + 18} ${by - 10} ${cx + 14} ${by - 14}L${cx + 12} ${by + 1}Z`, tr, OL(trO, 2));
  for (const v of [22, 50, 76]) { const w = 16 - v * 0.072; s += rect(cx - w - 1.5, by - v - 3, 2 * w + 3, 6, lite(tr, 0.1), ` rx="2"${OL(trO, 1.5)}`); }
  if (o.trunkHi) s += stk(`M${cx - 7} ${by - 8}L${cx - 4} ${by - 88}`, o.trunkHi, 2.4, ' opacity=".6"');
  // branches with round knuckles
  const br = [[cx, by - 92, cx - 44, by - 134], [cx, by - 92, cx + 46, by - 138], [cx, by - 94, cx - 4, by - 168], [cx - 2, by - 96, cx - 26, by - 158], [cx + 2, by - 96, cx + 28, by - 160]];
  for (const [x0, y0, x1, y1] of br) s += stk(`M${x0} ${y0}Q${f((x0 + x1) / 2 + (x1 - x0) * 0.1)} ${f((y0 + y1) / 2 + 12)} ${x1} ${y1}`, trO, 8) + stk(`M${x0} ${y0}Q${f((x0 + x1) / 2 + (x1 - x0) * 0.1)} ${f((y0 + y1) / 2 + 12)} ${x1} ${y1}`, tr, 4.5);
  for (const [, , x1, y1] of br) s += circ(x1, y1, 4.2, lite(tr, 0.1), OL(trO, 1.6));
  s += circ(cx, by - 94, 6.5, lite(tr, 0.1), OL(trO, 1.8));
  // antenna on top with a ball light
  s += stk(`M${cx - 4} ${by - 168}L${cx - 4} ${by - 196}`, trO, 2.4) + circ(cx - 4, by - 199, 4.4, o.bulb || '#ffe7a0', OL(trO, 1.4));
  if (o.bulbGlow) s += circ(cx - 4, by - 199, 11, o.bulb, ' opacity=".3"');
  // a friendly face on the trunk (two round lamps + small smile)
  if (o.face) s += circ(cx - 4.5, by - 62, 2.4, o.face) + circ(cx + 4.5, by - 62, 2.4, o.face) + stk(`M${cx - 4} ${by - 55}Q${cx} ${by - 52} ${cx + 4} ${by - 55}`, o.face, 1.4);
  // tin leaves
  for (let i = 0; i < o.nLeaves; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()), px = cx + Math.cos(a) * 58 * d, py = by - 140 + Math.sin(a) * 40 * d;
    s += tinLeaf(px, py, -130 + r() * 260, 11 + r() * 4, o.leaf, o.vein, 1.2);
  }
  // tiny lights (night)
  if (o.lights) for (let i = 0; i < o.lights; i++) {
    const a = r() * Math.PI * 2, d = 0.3 + 0.7 * Math.sqrt(r()), px = cx + Math.cos(a) * 56 * d, py = by - 140 + Math.sin(a) * 38 * d;
    s += circ(px, py, 5, '#ffe58a', ' opacity=".28"') + circ(px, py, 2, '#fff6c4');
  }
  return s;
}
const cloud = (x, y, s, col, ol) => {
  const d = `M${f(x - 30 * s)} ${f(y)}Q${f(x - 32 * s)} ${f(y - 14 * s)} ${f(x - 16 * s)} ${f(y - 14 * s)}Q${f(x - 10 * s)} ${f(y - 30 * s)} ${f(x + 6 * s)} ${f(y - 24 * s)}Q${f(x + 20 * s)} ${f(y - 32 * s)} ${f(x + 26 * s)} ${f(y - 16 * s)}Q${f(x + 38 * s)} ${f(y - 14 * s)} ${f(x + 34 * s)} ${f(y)}Z`;
  return pth(d, col, ol ? OL(ol, 1.8) : '');
};
const longCloud = (x, y, w, h, col) => rect(x, y, w, h, col, ` rx="${f(h / 2)}"`);
const hills = (pts, col, base = 260) => { let d = `M0 ${base}L0 ${pts[0]}`; const n = pts.length - 1; for (let i = 1; i <= n; i++) { const x0 = (i - 1) * 320 / n, x1 = i * 320 / n; d += `Q${f((x0 + x1) / 2)} ${f(Math.min(pts[i - 1], pts[i]) - 16)} ${f(x1)} ${pts[i]}`; } return pth(d + `L320 ${base}Z`, col); };

function windowSvg(t) {
  const P = PAL[t];
  const fr = P.frame, frO = dark(fr, 0.45), frHi = lite(fr, 0.35);
  let sky = '', defs = `<clipPath id="g"><path d="${ARCH_IN}"/></clipPath>`;
  const HZ = 214; // horizon / tree base
  if (t === 'dawn') {
    defs += lin('s', [['0', '#c9b4e6'], ['0.45', '#f4bdd2'], ['0.8', '#fcd2b4'], ['1', '#fde3c2']]) + rad('sun', [['0', '#fff4d6'], ['0.55', '#ffd9a6', 0.8], ['1', '#ffcf9c', 0]]);
    sky += rect(0, 0, 320, 260, 'url(#s)');
    sky += circ(232, 196, 70, 'url(#sun)') + circ(232, 200, 30, '#ffe4b0', OL('#f6b98e', 2.5)) + circ(224, 192, 10, '#fff2d8', ' opacity=".8"');
    sky += longCloud(40, 92, 74, 9, '#fbd7e2') + longCloud(200, 112, 64, 8, '#fde0d6') + longCloud(70, 136, 46, 7, '#fbe0e8');
    sky += hills([208, 190, 204, 186, 200], '#c8a7c8') + hills([226, 214, 222, 210, 224], '#ad8eb4');
    sky += robotTree(108, HZ, { seed: 3, trunk: '#8f78a6', trunkO: '#6c5785', crown: '#9a83b0', crownO: '#7c6694', crownHi: '#b29ac6', nLeaves: 9, leaf: '#8fd3a8', vein: '#c98a6a', bulb: '#ffd9b0', face: '#ffe2c4' });
    sky += rect(0, 222, 320, 40, '#9a7ea6');
  } else if (t === 'noon') {
    defs += lin('s', [['0', '#78c3f0'], ['0.7', '#b6e2fb'], ['1', '#dff3ff']]);
    sky += rect(0, 0, 320, 260, 'url(#s)');
    sky += circ(256, 64, 22, '#fff6c8', ' opacity=".55"') + circ(256, 64, 15, '#fff3b4', OL('#f1d77a', 2));
    sky += cloud(78, 86, 1.0, '#ffffff', '#cfe4f4') + cloud(226, 132, 0.8, '#ffffff', '#cfe4f4') + cloud(170, 58, 0.6, '#f6fbff', '#d6e8f6');
    sky += hills([206, 194, 204, 190, 200], '#a6cfe2') + hills([224, 214, 222, 212, 222], '#8ab8d0');
    sky += robotTree(118, HZ, { seed: 11, trunk: '#93a3bb', trunkO: '#5e6e88', trunkHi: '#c4d0e0', crown: '#7fc6b4', crownO: '#5d9d92', crownHi: '#a6dccb', nLeaves: 34, leaf: '#7ccaa0', vein: '#c07a52', bulb: '#ff9e9e', face: '#40506a' });
    // tiny friendly drone
    const dx = 238, dy = 168;
    sky += stk(`M${dx - 16} ${dy - 9}H${dx - 6}M${dx + 6} ${dy - 9}H${dx + 16}`, '#5e6e88', 2) + stk(`M${dx - 11} ${dy - 9}V${dy - 4}M${dx + 11} ${dy - 9}V${dy - 4}`, '#5e6e88', 1.6);
    sky += rect(dx - 13, dy - 5, 26, 11, '#f3f6fb', ` rx="5.5"${OL('#5e6e88', 1.8)}`) + circ(dx - 4, dy, 1.6, '#40506a') + circ(dx + 4, dy, 1.6, '#40506a') + stk(`M${dx - 2.5} ${dy + 3}Q${dx} ${dy + 4.5} ${dx + 2.5} ${dy + 3}`, '#40506a', 1.1);
    sky += rect(0, 222, 320, 40, '#7aa7c2');
  } else if (t === 'sunset') {
    defs += lin('s', [['0', '#b88bc4'], ['0.35', '#f2a0a0'], ['0.7', '#f8c07c'], ['1', '#fbd890']]) + rad('sun', [['0', '#fff0c0'], ['0.5', '#ffd27e', 0.7], ['1', '#ffc070', 0]]) + rad('tglow', [['0', '#ffe9a6', 0.85], ['0.55', '#ffd27e', 0.35], ['1', '#ffd27e', 0]]);
    sky += rect(0, 0, 320, 260, 'url(#s)');
    sky += circ(236, 170, 80, 'url(#sun)') + circ(236, 172, 32, '#ffd68a', OL('#f0a868', 2.5)) + circ(228, 164, 12, '#fff0c4', ' opacity=".8"');
    sky += longCloud(30, 74, 110, 10, '#f6b7b4') + longCloud(150, 98, 130, 9, '#f9c6a8') + longCloud(60, 124, 90, 8, '#fbcfa8') + longCloud(186, 146, 96, 7, '#fde0b4');
    sky += hills([204, 192, 202, 188, 198], '#c98f9c') + hills([224, 212, 222, 210, 222], '#a8758a');
    sky += robotTree(108, HZ, { seed: 5, glow: true, trunk: '#9a7290', trunkO: '#6e4f6a', trunkHi: '#f6c9a4', crown: '#b58aa6', crownO: '#8a6584', crownHi: '#f7c99a', nLeaves: 26, leaf: '#9be0a6', vein: '#d0905e', bulb: '#fff0b4', bulbGlow: true, face: '#ffe6c0' });
    sky += rect(0, 222, 320, 40, '#956a80');
  } else { // night
    defs += lin('s', [['0', '#151b48'], ['0.65', '#2b3470'], ['1', '#3d4684']]) + rad('moon', [['0', '#fff8dc', 0.5], ['1', '#fff8dc', 0]]);
    sky += rect(0, 0, 320, 260, 'url(#s)');
    const r = rng(42);
    for (let i = 0; i < 26; i++) { const x = 30 + r() * 260, y = 30 + r() * 160; if (Math.hypot(x - 228, y - 84) < 44 || Math.hypot(x - 110, y - 120) < 70) continue; sky += i % 5 === 0 ? pth(star5(x, y, 4.2, 1.8), '#fff4c8') : circ(x, y, 0.9 + r() * 1.1, '#e8ecff', ` opacity="${f(0.55 + r() * 0.45)}"`); }
    // a big friendly moon
    sky += circ(228, 84, 54, 'url(#moon)') + circ(228, 84, 30, '#fff3c8', OL('#e2cf92', 2.5)) + circ(218, 74, 9, '#fffbe6', ' opacity=".7"') + circ(240, 96, 5, '#f1e2b0') + circ(212, 98, 3.5, '#f1e2b0');
    sky += stk('M216 84Q220 80 224 84M232 84Q236 80 240 84', '#a08a5a', 2) + stk('M222 93Q228 98 234 93', '#a08a5a', 2) + circ(214, 90, 3, '#ffc6b8', ' opacity=".7"') + circ(242, 90, 3, '#ffc6b8', ' opacity=".7"');
    sky += hills([206, 194, 204, 190, 200], '#2c3468') + hills([224, 214, 222, 212, 222], '#232a5a');
    sky += robotTree(110, HZ, { seed: 9, trunk: '#4d5794', trunkO: '#262d60', trunkHi: '#7682c4', crown: '#434e8e', crownO: '#2c3468', crownHi: '#5a68aa', nLeaves: 18, leaf: '#78c8a4', vein: '#b08260', lights: 16, bulb: '#ffe58a', bulbGlow: true, face: '#ffe58a' });
    sky += rect(0, 222, 320, 40, '#1d2350');
  }
  // glass sheen
  sky += pth('M60 30L120 30L40 244H-20Z', '#ffffff', ` opacity="${P.glass}"`) + pth('M150 30L170 30L90 244H70Z', '#ffffff', ` opacity="${P.glass * 0.8}"`) + pth('M240 30L262 30L182 244H160Z', '#ffffff', ` opacity="${P.glass * 0.6}"`);
  // grid bars (4x3 panes), clipped to the glass
  let bars = '';
  for (const x of [92, 160, 228]) bars += rect(x - 3.5, 0, 7, 260, fr) + rect(x - 3.5, 0, 2, 260, frHi, ' opacity=".7"') + rect(x + 2.2, 0, 1.3, 260, frO, ' opacity=".6"');
  for (const y of [98, 172]) bars += rect(0, y - 3.5, 320, 7, fr) + rect(0, y - 3.5, 320, 2, frHi, ' opacity=".7"') + rect(0, y + 2.2, 320, 1.3, frO, ' opacity=".6"');
  for (const x of [92, 160, 228]) for (const y of [98, 172]) bars += circ(x, y, 3.4, lite(fr, 0.2), OL(frO, 1.2));
  let o = `<g clip-path="url(#g)">${sky}${bars}</g>`;
  // outer frame: arch ring (evenodd) + rivets
  o += pth(ARCH_OUT + ARCH_IN, fr, ` fill-rule="evenodd"${OL(frO, 3)}`);
  o += pth('M16 248V121A144 104 0 0 1 304 121', 'none', ` stroke="${frHi}" stroke-width="2" opacity=".6"`);
  for (let i = 0; i <= 8; i++) { const a = Math.PI + i * Math.PI / 8, x = 160 + Math.cos(a) * 144, y = 121 + Math.sin(a) * 104; o += rivet(x, y, 2.4, lite(fr, 0.1), frO); }
  for (const y of [160, 200, 236]) o += rivet(16, y, 2.4, lite(fr, 0.1), frO) + rivet(304, y, 2.4, lite(fr, 0.1), frO);
  // sill
  o += rect(2, 242, 316, 15, fr, ` rx="5"${OL(frO, 3)}`) + rect(8, 245, 304, 3, frHi, ' rx="1.5" opacity=".8"');
  return svg(320, 260, o, defs);
}

// =====================================================================================
// ROOM PROPS
// =====================================================================================
const STEEL = '#7f90a8', STEEL_O = dark(STEEL, 0.5);
function beam() { // 512x48, tiles in x: flanges y 4..12 and 36..44, web with round lightening holes (period 128)
  const W = 512, c = STEEL, o2 = STEEL_O, web = mix(STEEL, STEEL_O, 0.18);
  let webD = `M0 12H${W}V36H0Z`;
  for (let x = 64; x < W; x += 128) webD += `M${x + 9} 24A7 7 0 1 0 ${x - 7} 24A7 7 0 1 0 ${x + 7} 24Z`;
  let o = pth(webD, web, ' fill-rule="evenodd"');
  for (let x = 64; x < W; x += 128) o += circ(x, 24, 7, 'none', OL(o2, 2)) + pth(`M${x - 5} 26.5A6 6 0 0 0 ${x + 5} 26.5`, 'none', ` stroke="${lite(web, 0.3)}" stroke-width="1.6" opacity=".7"`);
  o += rect(0, 12, W, 3, dark(web, 0.18), ' opacity=".7"');
  // flanges
  for (const y of [3, 35]) {
    o += rect(0, y, W, 10, c) + rect(0, y, W, 1.8, o2) + rect(0, y + 8.2, W, 1.8, o2) + rect(0, y + 1.8, W, 2.2, lite(c, 0.35), ' opacity=".9"');
  }
  for (let x = 16; x < W; x += 32) { o += rivet(x, 8, 2.2, lite(c, 0.12), o2) + rivet(x, 40, 2.2, lite(c, 0.12), o2); }
  // small stiffener plates every 128 (between the holes)
  for (const x of [0, 128, 256, 384, 512]) o += rect(x - 3, 13, 6, 22, lite(web, 0.08)) + rect(x - 3, 13, 1.4, 22, lite(web, 0.3), ' opacity=".7"') + rect(x + 1.8, 13, 1.2, 22, o2, ' opacity=".5"');
  return svg(W, 48, o);
}
function pipe() { // 64x256 tiles in y, pastel teal, centre x=32, joint ring at y=128
  const c = '#8cc7cc', cO = dark(c, 0.48);
  const defs = lin('pg', [['0', dark(c, 0.18)], ['0.28', lite(c, 0.35)], ['0.45', c], ['1', dark(c, 0.25)]], 1, 0) + lin('rg', [['0', dark(c, 0.12)], ['0.3', lite(c, 0.45)], ['0.5', lite(c, 0.1)], ['1', dark(c, 0.3)]], 1, 0);
  let o = rect(18, 0, 28, 256, 'url(#pg)') + rect(17, 0, 2.5, 256, cO) + rect(44.5, 0, 2.5, 256, cO);
  o += rect(25, 0, 3, 256, '#ffffff', ' opacity=".35"');
  o += rect(12, 114, 40, 28, 'url(#rg)', ` rx="5"${OL(cO, 2.5)}`) + rect(12, 125.5, 40, 5, dark(c, 0.15), ' opacity=".35"');
  for (const x of [17, 47]) o += rivet(x, 120, 2, lite(c, 0.2), cO) + rivet(x, 136, 2, lite(c, 0.2), cO);
  o += rect(16, 116.5, 16, 2, '#ffffff', ' rx="1" opacity=".55"');
  return svg(64, 256, o, defs);
}
function lift() { // 120x60 hover-lift, top surface y=12
  const c = '#c9d4e6', cO = dark(c, 0.55), y = '#f0d66a';
  const defs = rad('lg', [['0', '#fff6c8', 0.95], ['0.5', '#ffe9a0', 0.45], ['1', '#ffe9a0', 0]]);
  let o = ell(34, 52, 16, 8, 'url(#lg)') + ell(86, 52, 16, 8, 'url(#lg)');
  o += pth('M18 30H102L94 44Q92 47 88 47H32Q28 47 26 44Z', mix(c, cO, 0.2), OL(cO, 2.5));
  o += ell(34, 46, 8, 3.2, '#fff4c0', OL(cO, 1.6)) + ell(86, 46, 8, 3.2, '#fff4c0', OL(cO, 1.6));
  o += rect(6, 12, 108, 20, c, ` rx="9"${OL(cO, 3)}`);
  o += rect(12, 14.5, 96, 3.2, lite(c, 0.6), ' rx="1.6"');
  // safety stripes band
  o += `<clipPath id="lc"><rect x="10" y="22" width="100" height="6" rx="3"/></clipPath>`;
  let st = rect(10, 22, 100, 6, '#ffffff', ' rx="3"'); for (let x = 4; x < 116; x += 12) st += pth(`M${x} 28L${x + 4} 22H${x + 10}L${x + 6} 28Z`, y);
  o += `<g clip-path="url(#lc)">${st}</g>` + rect(10, 22, 100, 6, 'none', ` rx="3"${OL(mix(c, cO, 0.4), 1.2)}`);
  o += rivet(16, 18, 1.8, lite(c, 0.2), cO) + rivet(104, 18, 1.8, lite(c, 0.2), cO);
  return svg(120, 60, o, defs);
}
// ---- decor 160x160, base y=150 ----
const shadow = (cx, w) => ell(cx, 150, w, 5, '#1c2238', ' opacity=".16"');
function decor0() { // sleepy helper robot on wheels
  const b = '#a9c7e4', bO = dark(b, 0.5), sc = '#3c4c70';
  let o = shadow(80, 44);
  o += circ(56, 138, 12, '#5f6f8c', OL(bO, 3)) + circ(56, 138, 4, '#a8b4c8') + circ(104, 138, 12, '#5f6f8c', OL(bO, 3)) + circ(104, 138, 4, '#a8b4c8');
  o += rect(36, 84, 88, 48, b, ` rx="18"${OL(bO, 3)}`) + rect(44, 88, 60, 6, lite(b, 0.5), ' rx="3" opacity=".8"');
  o += rect(64, 104, 32, 16, lite(b, 0.25), ` rx="6"${OL(bO, 2)}`) + circ(72, 112, 3, '#f7a8a0') + circ(80, 112, 3, '#f5d77a') + circ(88, 112, 3, '#9ad0f0');
  o += rect(72, 72, 16, 14, mix(b, bO, 0.25), OL(bO, 2.5));
  o += rect(44, 30, 72, 46, b, ` rx="20"${OL(bO, 3)}`) + rect(52, 38, 56, 30, sc, ` rx="12"${OL(bO, 2)}`);
  o += stk('M62 54Q67 58 72 54M88 54Q93 58 98 54', '#b8e4ff', 2.6) + circ(60, 62, 3.4, '#f6a6b4', ' opacity=".7"') + circ(100, 62, 3.4, '#f6a6b4', ' opacity=".7"');
  o += stk('M78 63Q80 64.5 82 63', '#b8e4ff', 2);
  o += stk('M80 30V18', bO, 3) + circ(80, 15, 5, '#f5d77a', OL(bO, 2));
  o += stk('M36 100Q24 108 26 122', b, 7) + stk('M124 100Q136 108 134 122', b, 7);
  // tiny sleepy "z" marks (drawn shapes)
  o += stk('M118 28H126L118 36H126', '#7d8fb0', 2.2) + stk('M130 14H136L130 20H136', '#7d8fb0', 1.8);
  return svg(160, 160, o);
}
function decor1() { // stack of crates (steel-blue + cream)
  const a = '#93a9c8', aO = dark(a, 0.5), b = '#d9d2c2', bO = dark(b, 0.55);
  const crate = (x, y, w, h, c, cO) => rect(x, y, w, h, c, ` rx="5"${OL(cO, 3)}`) + rect(x + 6, y + 6, w - 12, h - 12, 'none', ` rx="3"${OL(mix(c, cO, 0.35), 2)}`) + stk(`M${x + 8} ${y + 8}L${x + w - 8} ${y + h - 8}`, mix(c, cO, 0.35), 2.2) + rect(x + 4, y + 3, w - 8, 3, lite(c, 0.5), ' rx="1.5" opacity=".8"');
  let o = shadow(80, 64);
  o += crate(18, 96, 62, 54, a, aO) + crate(82, 96, 60, 54, b, bO) + crate(46, 46, 60, 52, b, bO);
  o += circ(76, 72, 7, lite(b, 0.4), OL(bO, 1.6)) + stk('M72 73L75 76L81 69', mix(b, bO, 0.5), 2);
  o += rect(52, 116, 18, 10, lite(a, 0.35), ` rx="2"${OL(aO, 1.4)}`);
  return svg(160, 160, o);
}
function decor2() { // gauge panel with a big dial on two legs
  const c = '#b9c3d8', cO = dark(c, 0.5);
  let o = shadow(80, 50);
  o += rect(44, 118, 8, 32, mix(c, cO, 0.3), OL(cO, 2.5)) + rect(108, 118, 8, 32, mix(c, cO, 0.3), OL(cO, 2.5));
  o += rect(28, 30, 104, 92, c, ` rx="12"${OL(cO, 3)}`) + rect(36, 36, 88, 4, lite(c, 0.5), ' rx="2" opacity=".8"');
  o += circ(80, 72, 30, '#fdf8ec', OL(cO, 3)) + circ(80, 72, 24, 'none', ` stroke="${mix('#fdf8ec', cO, 0.15)}" stroke-width="1.5"`);
  for (let i = 0; i <= 8; i++) { const a = (-210 + i * 30) * Math.PI / 180; o += stk(`M${f(80 + Math.cos(a) * 21)} ${f(72 + Math.sin(a) * 21)}L${f(80 + Math.cos(a) * 26)} ${f(72 + Math.sin(a) * 26)}`, i > 6 ? '#ef8d8d' : cO, 2); }
  o += pth('M80 72L96 58', 'none', OL('#e67a7a', 3.2)) + circ(80, 72, 4.5, '#5e6e8c');
  for (const [x, col] of [[46, '#9ad0f0'], [80, '#f5d77a'], [114, '#f6a6b4']]) o += circ(x, 112, 4.5, col, OL(cO, 1.6));
  o += rivet(36, 38, 2, lite(c, 0.2), cO) + rivet(124, 38, 2, lite(c, 0.2), cO);
  return svg(160, 160, o);
}
function decor3() { // potted tin-leaf sapling
  const pot = '#8fa6cc', pO = dark(pot, 0.5), stem = '#8995a8', sO = dark(stem, 0.5);
  let o = shadow(80, 34);
  o += stk('M80 112Q78 84 82 58Q84 44 80 30', sO, 6) + stk('M80 112Q78 84 82 58Q84 44 80 30', stem, 3.2);
  o += stk('M81 80Q96 72 106 60', sO, 5) + stk('M81 80Q96 72 106 60', stem, 2.6) + stk('M80 66Q66 60 56 48', sO, 5) + stk('M80 66Q66 60 56 48', stem, 2.6);
  for (const [x, y] of [[81, 80], [80, 66], [82, 50]]) o += circ(x, y, 3, lite(stem, 0.2), OL(sO, 1.4));
  const L = '#79c99a', V = '#c08a6a';
  o += tinLeaf(106, 60, -40, 26, L, V, 2.2) + tinLeaf(56, 48, -150, 24, L, V, 2.2) + tinLeaf(80, 30, -95, 26, lite(L, 0.08), V, 2.2) + tinLeaf(82, 90, -20, 20, L, V, 2.2) + tinLeaf(79, 98, 200, 18, L, V, 2.2);
  o += pth('M52 112H108L100 146Q99 150 95 150H65Q61 150 60 146Z', pot, OL(pO, 3)) + rect(48, 106, 64, 12, lite(pot, 0.12), ` rx="5"${OL(pO, 3)}`);
  o += rect(54, 108.5, 40, 3, lite(pot, 0.55), ' rx="1.5" opacity=".8"') + stk('M68 128Q80 136 92 128', lite(pot, 0.4), 2.4);
  return svg(160, 160, o);
}
function decor4() { // smiling oil can (sky blue)
  const c = '#8ec3ea', cO = dark(c, 0.5);
  let o = shadow(78, 40);
  o += stk('M110 82L140 54', cO, 9) + stk('M110 82L140 54', lite(c, 0.25), 5) + circ(141, 53, 3, '#d6e6f4', OL(cO, 1.6));
  o += stk('M54 86Q36 86 36 106Q36 124 54 124', cO, 9) + stk('M54 86Q36 86 36 106Q36 124 54 124', c, 5);
  o += pth('M50 92Q50 80 64 76H96Q110 80 110 92V138Q110 150 98 150H62Q50 150 50 138Z', c, OL(cO, 3));
  o += pth('M66 76Q70 58 80 56Q90 58 94 76Z', lite(c, 0.15), OL(cO, 3)) + rect(74, 46, 12, 12, '#d6e6f4', ` rx="3"${OL(cO, 2.5)}`);
  o += rect(56, 90, 8, 40, lite(c, 0.45), ' rx="4" opacity=".8"');
  o += circ(72, 108, 4, '#2d3a5c') + circ(90, 108, 4, '#2d3a5c') + circ(73.4, 106.6, 1.4, '#fff') + circ(91.4, 106.6, 1.4, '#fff');
  o += stk('M74 118Q81 125 88 118', '#2d3a5c', 2.6) + circ(66, 116, 4, '#f6a6b4', ' opacity=".7"') + circ(96, 116, 4, '#f6a6b4', ' opacity=".7"');
  return svg(160, 160, o);
}
function decor5() { // toolbox (soft lavender, yellow handle)
  const c = '#a99bd0', cO = dark(c, 0.5);
  let o = shadow(80, 56);
  o += pth('M62 90V74Q62 66 70 66H90Q98 66 98 74V90', 'none', OL(cO, 9)) + pth('M62 90V74Q62 66 70 66H90Q98 66 98 74V90', 'none', OL('#f0d66a', 5));
  o += rect(26, 104, 108, 46, c, ` rx="8"${OL(cO, 3)}`) + pth('M30 104L40 86H120L130 104Z', lite(c, 0.12), OL(cO, 3));
  o += rect(26, 104, 108, 8, mix(c, cO, 0.2), OL(cO, 2));
  o += rect(70, 108, 20, 14, '#f0d66a', ` rx="3"${OL(cO, 2)}`) + circ(80, 115, 2.2, cO);
  o += rect(34, 118, 30, 4, lite(c, 0.4), ' rx="2" opacity=".8"');
  // wrench + screwdriver peeking out
  o += stk('M46 88L52 70', '#b8c4d6', 6) + circ(52, 68, 6, 'none', OL('#b8c4d6', 4)) + stk('M106 88L112 66', '#f6a6b4', 5) + stk('M112 66L115 56', '#b8c4d6', 2.4);
  return svg(160, 160, o);
}
function lamp() { // 96x96 hanging lamp, hook (48,0)
  const c = '#7f90a8', cO = dark(c, 0.5);
  const defs = rad('lb', [['0', '#fffbe6'], ['1', '#ffe7a0']]) + rad('lgl', [['0', '#fff2c0', 0.7], ['1', '#fff2c0', 0]]);
  let o = '';
  for (let y = 2; y < 28; y += 7) o += ell(48, y + 3, 2.6, 3.8, 'none', OL(cO, 1.8));
  o += circ(48, 72, 22, 'url(#lgl)');
  o += rect(42, 28, 12, 8, mix(c, cO, 0.2), ` rx="2"${OL(cO, 2)}`);
  o += pth('M48 34Q22 36 14 64H82Q74 36 48 34Z', c, OL(cO, 3)) + pth('M40 40Q26 46 22 58', 'none', ` stroke="${lite(c, 0.5)}" stroke-width="3" stroke-linecap="round" opacity=".8"`);
  o += rect(12, 62, 72, 6, mix(c, cO, 0.25), ` rx="3"${OL(cO, 2)}`);
  o += pth('M36 68Q36 82 48 82Q60 82 60 68Z', 'url(#lb)', OL('#d9b96a', 2)) + ell(44, 72, 4, 3, '#ffffff', ' opacity=".8"');
  return svg(96, 96, o, defs);
}
function clock() { // 96x96, centre (48,48), no hands
  const c = '#8fa6cc', cO = dark(c, 0.5), face = '#fbf7ee';
  let o = circ(48, 50, 44, '#1c2238', ' opacity=".12"');
  o += circ(48, 48, 44, c, OL(cO, 3)) + pth('M14 40A35 35 0 0 1 56 13', 'none', ` stroke="${lite(c, 0.5)}" stroke-width="3" stroke-linecap="round" opacity=".8"`);
  o += circ(48, 48, 35, face, OL(mix(c, cO, 0.4), 2.5));
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, big = i % 3 === 0, r0 = big ? 25 : 28; o += stk(`M${f(48 + Math.sin(a) * r0)} ${f(48 - Math.cos(a) * r0)}L${f(48 + Math.sin(a) * 31.5)} ${f(48 - Math.cos(a) * 31.5)}`, big ? '#4c5d78' : '#9aa8c0', big ? 3.2 : 2); }
  o += pth('M22 40A27 27 0 0 1 40 22', 'none', ' stroke="#ffffff" stroke-width="4" stroke-linecap="round" opacity=".7"');
  o += circ(48, 48, 4.5, '#4c5d78') + circ(47, 47, 1.5, '#c4d0e0');
  for (const a of [45, 135, 225, 315]) { const r = a * Math.PI / 180; o += rivet(48 + Math.cos(r) * 39.5, 48 + Math.sin(r) * 39.5, 1.8, lite(c, 0.2), cO); }
  return svg(96, 96, o);
}

// =====================================================================================
// PARTICLES 32x32 (centred)
// =====================================================================================
const P32 = (body, defs) => svg(32, 32, body, defs);
const particles = {
  mote: () => P32(circ(16, 16, 12, 'url(#m)') + circ(16, 16, 3.2, '#fff3dc'), rad('m', [['0', '#fff3dc', 0.9], ['0.45', '#ffe2bc', 0.4], ['1', '#ffe2bc', 0]])),
  leaf: () => P32(pth(leafD(5, 26, -45, 27, 8.5), '#5fd08a', OL('#3a8a5c', 1.6)) + pth(leafD(8, 22, -48, 14, 3.4), '#9ee6b6', ' opacity=".8"') + stk('M5 26L22 9', '#c0784a', 1.4) + stk('M12 19L10 14M16 15L14 10M12 19L17 21M16 15L21 17', '#c0784a', 1) + stk('M5 26L2 29', '#3a8a5c', 1.6)),
  steam: () => P32(circ(11, 19, 7.5, '#ffffff', ' opacity=".9"') + circ(19, 14, 8.5, '#ffffff', ' opacity=".9"') + circ(22, 21, 6.5, '#ffffff', ' opacity=".9"') + circ(16, 21, 6, '#ffffff') + circ(17, 12, 3, '#ffffff') + ell(17, 24, 8, 2.4, '#e4eaf4', ' opacity=".8"') + circ(15, 11, 2.4, '#f6f9ff')),
  spark: () => P32(circ(16, 16, 10, 'url(#sg)') + pth(twinkle(16, 16, 13, 3), '#ffe066', OL('#e0a92c', 1.2)) + circ(16, 16, 2.2, '#fffbe0'), rad('sg', [['0', '#fff3a0', 0.7], ['1', '#fff3a0', 0]])),
  firefly: () => P32(circ(16, 16, 15, 'url(#ff)') + circ(16, 16, 4.2, '#f0ff96') + circ(15, 15, 1.8, '#ffffff'), rad('ff', [['0', '#efff8a', 0.85], ['0.35', '#dcf870', 0.4], ['1', '#dcf870', 0]])),
  star: () => P32(pth(star5(16, 17, 13, 6.2), '#fff4c8', ' stroke="#d9b45e" stroke-width="2" stroke-linejoin="round"') + pth(star5(16, 17, 7, 3.4), '#fffbea', ' opacity=".9"')),
  sparkle: () => P32(pth(twinkle(16, 16, 14, 4), '#fffbe8', OL('#e2c25a', 1.4)) + circ(16, 16, 2.4, '#ffffff')),
  note: () => P32(stk('M20 7V22', '#24357a', 4.6) + stk('M20 7V22', '#3a4fa0', 2) + stk('M20 7Q26 9 26 15', '#24357a', 4.6) + stk('M20 7Q26 9 26 15', '#3a4fa0', 2) + ell(14, 23, 7, 5.2, '#3a4fa0', ` transform="rotate(-22 14 23)"${OL('#24357a', 2)}`) + ell(12, 21.5, 2.5, 1.4, '#8fa0e0', ' transform="rotate(-22 12 21.5)"')),
  confetti: () => P32(`<g transform="rotate(-18 16 16)">${rect(10, 9, 12, 14, '#ffffff', ' rx="1.5"')}${rect(10, 18, 12, 5, '#e6e6e6', ' rx="1.5"')}</g>`),
  bolt: () => P32(circ(16, 16, 11, '#b7c2d2', OL('#5e6c84', 2)) + pth(hexD(16, 16, 6.5, 30), '#9aa7bb', OL('#5e6c84', 1.4)) + circ(16, 16, 2.8, '#5e6c84') + circ(12, 11.5, 2.4, '#eef2f8', ' opacity=".85"')),
};

// =====================================================================================
for (const t of SHIFTS) {
  write(`levels/${t}/wallpaper.svg`, wallpaper(t));
  write(`levels/${t}/window.svg`, windowSvg(t));
  write(`levels/${t}/floor.svg`, floor(t));
}
write('room/beam.svg', beam());
write('room/pipe.svg', pipe());
write('room/lift.svg', lift());
[decor0, decor1, decor2, decor3, decor4, decor5].forEach((fn, i) => write(`room/decor_${i}.svg`, fn()));
write('room/lamp.svg', lamp());
write('room/clock.svg', clock());
for (const [k, fn] of Object.entries(particles)) write(`particles/${k}.svg`, fn());
console.log('environment art written to', OUT);
