// Tilly's Firefly Tower: environment art generator (four floors of a cosy, haunted-but-cute castle tower + particles).
// Writes original, hand-authored, procedurally laid-out SVGs (seeded, deterministic). Node, no deps.
// Usage: node gen.js [assetsDir]
// Contract: docs/DESIGN.md §2, §3, §4.2, §4.3. Static SIDE view, logical 960x540:
//   sky.svg    opaque back wall / night sky (top row ≈ palette skyTop, so the portrait extension is seamless)
//   far.svg    transparent: props (barrels, table, gears, bell …); bottoms rest behind the floor (y ≈ 495)
//   haze.svg   960x220 transparent, horizontally tileable (every shape is also drawn at x±960)
//   ground.svg transparent above a FLAT slide edge at y 489 (lighter lip 489–492, darker under-line 492.5–495),
//              fills to 540; texture only below y 500
// The play band y 250–480 stays calm, mid-toned and low contrast so the chocolate-brown otter (cream face, red cape),
// the iridescent bubbles with gold/mint/rose fireflies and the orange pumpkins always win: no round glowing orbs,
// no orange round shapes, no bubble-like circles there; candle flames are small teardrops; the moon sits high.
// Cosy, never scary: no skulls, bones, armour, fanged spiders or scary ghosts; cobwebs are soft and pale.
const fs = require('fs');
const path = require('path');
const OUT = process.argv[2] || path.join(__dirname, '../../game/assets/default');
const W = 960, H = 540, FLOOR = 489;
const f = n => (Math.round(n * 10) / 10).toString();
const TAU = Math.PI * 2;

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
const stops = s => s.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a !== undefined ? ` stop-opacity="${a}"` : ''}/>`).join('');
const lin = (id, s, x2 = 0, y2 = 1, extra = '') => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}"${extra}>${stops(s)}</linearGradient>`;
const linU = (id, s, x1, y1, x2, y2) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}">${stops(s)}</linearGradient>`;
const rad = (id, s, extra = '') => `<radialGradient id="${id}"${extra}>${stops(s)}</radialGradient>`;
const poly = pts => pts.map((p, i) => (i ? 'L' : 'M') + f(p[0]) + ' ' + f(p[1])).join('');
const twinkle = (x, y, R, k = 0.16) => `M${f(x)} ${f(y - R)}Q${f(x + R * k)} ${f(y - R * k)} ${f(x + R)} ${f(y)}Q${f(x + R * k)} ${f(y + R * k)} ${f(x)} ${f(y + R)}Q${f(x - R * k)} ${f(y + R * k)} ${f(x - R)} ${f(y)}Q${f(x - R * k)} ${f(y - R * k)} ${f(x)} ${f(y - R)}Z`;
const star5 = (cx, cy, R, r) => { const p = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r : R; p.push([cx + Math.cos(a) * q, cy + Math.sin(a) * q]); } return poly(p) + 'Z'; };
const ring = (cx, cy, r) => `M${f(cx - r)} ${f(cy)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;
// arched opening: straight sides from `bottom` up to the spring line, a semicircle on top
const archP = (cx, top, w, bottom) => `M${f(cx - w / 2)} ${f(bottom)}V${f(top + w / 2)}A${f(w / 2)} ${f(w / 2)} 0 0 1 ${f(cx + w / 2)} ${f(top + w / 2)}V${f(bottom)}Z`;
// small teardrop flame, round bottom at (x, y + 3s), tip at (x, y − 12s)
const flameP = (x, y, s) => `M${f(x)} ${f(y - 12 * s)}C${f(x + 2 * s)} ${f(y - 7 * s)} ${f(x + 5 * s)} ${f(y - 5 * s)} ${f(x + 5 * s)} ${f(y - 2 * s)}A${f(5 * s)} ${f(5 * s)} 0 0 1 ${f(x - 5 * s)} ${f(y - 2 * s)}C${f(x - 5 * s)} ${f(y - 5 * s)} ${f(x - 2 * s)} ${f(y - 7 * s)} ${f(x)} ${f(y - 12 * s)}Z`;
// a flame: warm outer teardrop + pale core; `glow` adds a faint, tall (never round) elliptical glow
function flame(x, y, s = 1, glow = 0) {
  let o = '';
  if (glow) o += ell(x, y - 5 * s, 9 * s, 15 * s, '#ffd88a', ` opacity="${glow}"`);
  return o + pth(flameP(x, y, s), '#ffbe54', ' stroke="#d9862a" stroke-width="0.8"') + pth(flameP(x, y + 0.6 * s, s * 0.55), '#fff2c4');
}
// a cream candle stick standing on (x, base), height h; flame on top
function candle(x, base, h, s = 1, glow = 0, wax = '#efe0c2') {
  const w = 7 * s, top = base - h;
  let o = rect(x - w / 2, top, w, h, wax, ` stroke="${mix(wax, '#5a3a22', 0.55)}" stroke-width="1.2"`);
  o += rect(x + w * 0.1, top + 1, w * 0.4 - 0.6, h - 2, mix(wax, '#8a6a4a', 0.25), ' opacity="0.7"');           // cel shade
  o += pth(`M${f(x - w / 2)} ${f(top + 1)}h${f(w)}v${f(3 * s)}q${f(-1.2 * s)} ${f(2.5 * s)} ${f(-2 * s)} 0q${f(-1.5 * s)} ${f(4 * s)} ${f(-2.6 * s)} 0Z`, mix(wax, '#ffffff', 0.4)); // wax drip
  o += strokeP(`M${f(x)} ${f(top)}v${f(-3 * s)}`, '#4a3020', 1.1);
  return o + flame(x, top - 2.5 * s, s, glow);
}
// soft pale cobweb spanning a corner: threads radiate from (cx, cy) between angles a0..a1, sagging rings between them
function cobweb(cx, cy, R, a0, a1, n = 6, rings = 4, op = 0.32) {
  let d = '';
  const ang = []; for (let i = 0; i < n; i++) ang.push(a0 + (a1 - a0) * i / (n - 1));
  for (const a of ang) d += `M${f(cx)} ${f(cy)}L${f(cx + Math.cos(a) * R)} ${f(cy + Math.sin(a) * R)}`;
  for (let k = 1; k <= rings; k++) {
    const rr = R * k / (rings + 0.4);
    for (let i = 0; i < n - 1; i++) {
      const p = [cx + Math.cos(ang[i]) * rr, cy + Math.sin(ang[i]) * rr], q = [cx + Math.cos(ang[i + 1]) * rr, cy + Math.sin(ang[i + 1]) * rr];
      const am = (ang[i] + ang[i + 1]) / 2, sag = rr * 0.8;
      d += `M${f(p[0])} ${f(p[1])}Q${f(cx + Math.cos(am) * sag)} ${f(cy + Math.sin(am) * sag)} ${f(q[0])} ${f(q[1])}`;
    }
  }
  return strokeP(d, '#f6ecdc', 1.3, ` opacity="${op}"`);
}
// brass gear with teeth, a spoked (cut-out) inner ring and a hub
function gear(cx, cy, R, teeth, rot, c) {
  const pts = [];
  for (let i = 0; i < teeth; i++) {
    const a = rot + i * TAU / teeth, s = TAU / teeth;
    for (const [da, rr] of [[-0.5, 0.82], [-0.28, 0.82], [-0.2, 1], [0.2, 1], [0.28, 0.82], [0.5, 0.82]]) pts.push([cx + Math.cos(a + da * s) * R * rr, cy + Math.sin(a + da * s) * R * rr]);
  }
  const inner = R * 0.6;
  let o = pth(poly(pts) + 'Z' + ring(cx, cy, inner), c.base, ` fill-rule="evenodd" stroke="${c.line}" stroke-width="2.5" stroke-linejoin="round"`);
  o += strokeP(`M${f(cx - R * 0.7)} ${f(cy - R * 0.25)}A${f(R * 0.72)} ${f(R * 0.72)} 0 0 1 ${f(cx + R * 0.25)} ${f(cy - R * 0.7)}`, c.hi, 2.4, ' opacity="0.7"');
  let sp = ''; for (let i = 0; i < 5; i++) { const a = rot * 1.7 + i * TAU / 5; sp += `M${f(cx + Math.cos(a) * R * 0.18)} ${f(cy + Math.sin(a) * R * 0.18)}L${f(cx + Math.cos(a) * inner * 1.02)} ${f(cy + Math.sin(a) * inner * 1.02)}`; }
  o += strokeP(sp, c.line, R * 0.16 + 2.5) + strokeP(sp, c.base, R * 0.16);
  o += circ(cx, cy, R * 0.2, c.base, ` stroke="${c.line}" stroke-width="2.5"`) + circ(cx, cy, R * 0.07, c.line);
  return o;
}
// a horizontally tileable strip: draw `fn(x)` at x and at x±960 wherever the shape (half-width hw) crosses an edge
function tile(x, hw, fn) { let o = fn(x); if (x - hw < 0) o += fn(x + W); if (x + hw > W) o += fn(x - W); return o; }

// ---------- palettes ----------
// sky/skyTop are measured from the rendered sky.svg by sheet.js (average wall colour / top-row colour)
const PALETTE = {
  cellar: { banner: '#b8762e', accent: '#ffd88a', hud: '#4a3020', sky: '#7a614c', skyTop: '#261b14', tint: '#d9a77a' },
  banquet: { banner: '#c08a2a', accent: '#ffe08a', hud: '#4a1620', sky: '#5d3038', skyTop: '#320e15', tint: '#e0a878' },
  clock: { banner: '#2f8e88', accent: '#ffcf7a', hud: '#1e3c44', sky: '#3e4957', skyTop: '#271e33', tint: '#c8a888' },
  belfry: { banner: '#6656c8', accent: '#c8c0ff', hud: '#1c1844', sky: '#302b56', skyTop: '#221c3d', tint: '#b8a8d8' }
};

// =====================================================================================
// SKY (opaque 960x540)
// =====================================================================================
// ---- cellar: warm amber stone vaults: three bays, pillars, soft arches, very faint mortar, dark top corners ----
function skyCellar() {
  let defs = lin('s', [[0, '#3a281c'], [0.18, '#5c4230'], [0.42, '#937459'], [0.7, '#a3856a'], [1, '#8a6e56']]) +
    linU('ceil', [[0, '#2c2018'], [1, '#4a382b']], 0, 0, 0, 240) + rad('vig', [[0, '#1a110b', 0.7], [1, '#1a110b', 0]]) +
    rad('glow', [[0, '#ffdca8', 0.13], [1, '#ffdca8', 0]]) +
    lin('pil', [[0, '#ab8f74'], [0.58, '#ab8f74'], [0.58, '#967b62'], [1, '#967b62']], 1, 0) +
    linU('pilF', [[0, '#000', 0.25], [0.35, '#000', 0], [1, '#000', 0]], 0, 160, 0, 540) +
    lin('slit', [[0, '#141a34'], [1, '#2c3150']]);
  let o = rect(0, 0, W, H, 'url(#s)');
  o += ell(480, 330, 470, 230, 'url(#glow)');
  // faint mortar courses inside each bay (and up into the arch)
  let m = '';
  for (let b = 0; b < 3; b++) {
    const x0 = b * 320, cx = x0 + 160;
    for (let y = 66, row = 0; y < 488; y += 32, row++) {
      let hw = 126; if (y < 170) { const dy = 170 - y; if (dy >= 124) continue; hw = Math.sqrt(124 * 124 - dy * dy) - 2; }
      m += `M${f(cx - hw)} ${y}H${f(cx + hw)}`;
      for (let x = cx - 126 + (row % 2) * 32; x < cx + hw; x += 64) if (x > cx - hw + 6 && y + 32 < 490) m += `M${f(x)} ${y}v32`;
    }
  }
  o += strokeP(m, '#4a3628', 1.4, ' opacity="0.11"');
  // ceiling spandrels between the arches (evenodd: the three arch openings are cut out)
  let ce = `M-2 -2H962V236H-2Z`;
  for (let b = 0; b < 3; b++) { const x0 = b * 320; ce += `M${x0 + 30} 236V170A130 130 0 0 1 ${x0 + 290} 170V236Z`; }
  o += pth(ce, 'url(#ceil)', ' fill-rule="evenodd"');
  // arch rims (voussoirs) with joints and a soft reveal shadow
  let rim = '', joints = '', rev = '';
  for (let b = 0; b < 3; b++) {
    const x0 = b * 320, cx = x0 + 160;
    rim += `M${x0 + 36} 180V170A124 124 0 0 1 ${x0 + 284} 170V180`;
    rev += `M${x0 + 44} 176V170A116 116 0 0 1 ${x0 + 276} 170V176`;
    for (let a = 180; a <= 360; a += 15) { const t = a * Math.PI / 180; joints += `M${f(cx + Math.cos(t) * 118)} ${f(170 + Math.sin(t) * 118)}L${f(cx + Math.cos(t) * 130)} ${f(170 + Math.sin(t) * 130)}`; }
  }
  o += strokeP(rim, '#b49a80', 12, ' opacity="0.55"') + strokeP(joints, '#5a4434', 1.4, ' opacity="0.45"') + strokeP(rev, '#3a2a1e', 4, ' opacity="0.22"');
  // a small high slit window in the middle bay (night outside, one tiny star)
  o += pth(archP(480, 84, 26, 140), '#a48a72', ' stroke="#5a4434" stroke-width="3"') + pth(archP(480, 90, 16, 136), 'url(#slit)') + pth(twinkle(477, 104, 2.6), '#fff4d6', ' opacity="0.9"');
  o += rect(462, 138, 36, 7, '#b49a80', ' rx="2" stroke="#5a4434" stroke-width="2"');
  // pillars (one-step cel shade), capitals, faint block joints
  let pj = '';
  for (const px of [0, 320, 640, 960]) {
    o += rect(px - 30, 164, 60, 380, 'url(#pil)') + rect(px - 30, 164, 60, 380, 'url(#pilF)');
    o += rect(px - 38, 156, 76, 12, '#b59b82', ' rx="3" stroke="#5e4836" stroke-width="2"') + rect(px - 34, 168, 68, 4, '#3a2a1e', ' opacity="0.25"');
    for (let y = 214, k = 0; y < 488; y += 50, k++) pj += `M${px - 30} ${y}h60M${px + (k % 2 ? -8 : 10)} ${y}v${-50}`;
    pj += `M${px - 30} 168V540M${px + 30} 168V540`;
  }
  o += strokeP(pj, '#5a4434', 1.6, ' opacity="0.28"');
  // dark top corners
  o += circ(0, -20, 430, 'url(#vig)') + circ(960, -20, 430, 'url(#vig)');
  return svg(o, defs);
}

// ---- banquet: deep red-wine walls, tall gold-trimmed windows (dusky blue evening), red-and-gold banners high up ----
function skyBanquet() {
  const r = rng(12);
  let defs = lin('s', [[0, '#2e1018'], [0.14, '#4a1a26'], [0.4, '#6a2a36'], [0.66, '#713340'], [1, '#5a2430']]) +
    lin('win', [[0, '#1e2a58'], [0.55, '#4a5a92'], [0.85, '#9a86a8'], [1, '#c99a98']]) +
    linU('wain', [[0, '#5e2832'], [1, '#4a1c26']], 0, 356, 0, 540) + rad('vig', [[0, '#14060a', 0.6], [1, '#14060a', 0]]) +
    lin('ban', [[0, '#a8323a'], [0.62, '#a8323a'], [0.62, '#8c2630'], [1, '#8c2630']], 1, 0) +
    rad('warm', [[0, '#ffcf8a', 0.12], [1, '#ffcf8a', 0]]);
  let o = rect(0, 0, W, H, 'url(#s)');
  o += ell(480, 150, 380, 220, 'url(#warm)');
  // faint damask diamonds on the upper wall
  let dm = ''; for (let y = 40; y < 350; y += 44) for (let x = (y / 44 % 2) * 30; x < W + 30; x += 60) dm += `M${x} ${y - 7}l5 7l-5 7l-5 -7Z`;
  o += pth(dm, '#d8a860', ' opacity="0.07"');
  // tall arched windows
  for (const cx of [110, 330, 630, 850]) {
    const w = 92, top = 54, bot = 246;
    o += pth(archP(cx, top - 8, w + 16, bot + 8), '#c9a04a', ' stroke="#6a4618" stroke-width="3"');
    o += pth(archP(cx, top, w, bot), 'url(#win)');
    // evening outside: tiny stars, a far hill line
    let st = ''; for (let i = 0; i < 6; i++) st += twinkle(cx - 36 + r() * 72, top + 24 + r() * 80, 1.4 + r() * 1.6, 0.2);
    o += pth(st, '#fff4d8', ' opacity="0.85"');
    o += pth(`M${cx - w / 2} ${bot}V${bot - 20}Q${cx - 20} ${bot - 34} ${cx + 6} ${bot - 22}T${cx + w / 2} ${bot - 26}V${bot}Z`, '#3a3060', ' opacity="0.85"');
    // mullions + transom
    o += strokeP(`M${cx} ${top}V${bot}M${cx - w / 2} ${top + 96}H${cx + w / 2}M${cx - w / 2} ${top + 150}H${cx + w / 2}`, '#7a5422', 3.5);
    o += strokeP(`M${cx - w / 2 + 8} ${top + 60}Q${cx - w / 2 + 10} ${top + 20} ${cx - 10} ${top + 10}`, '#ffffff', 3, ' opacity="0.25"');
    o += rect(cx - w / 2 - 14, bot + 6, w + 28, 9, '#d8b25a', ' rx="3" stroke="#6a4618" stroke-width="2.5"');
  }
  // banners between the window pairs (and two smaller ones at the window gaps), high up
  const banner = (cx, w, h) => {
    let b = rect(cx - w / 2 - 10, 14, w + 20, 6, '#c9a04a', ' rx="3" stroke="#6a4618" stroke-width="2"') + circ(cx - w / 2 - 12, 17, 4.5, '#d8b25a', ' stroke="#6a4618" stroke-width="1.5"') + circ(cx + w / 2 + 12, 17, 4.5, '#d8b25a', ' stroke="#6a4618" stroke-width="1.5"');
    const d = `M${cx - w / 2} 20V${20 + h}L${cx} ${20 + h - w * 0.4}L${cx + w / 2} ${20 + h}V20Z`;
    b += pth(d, 'url(#ban)', ' stroke="#5a1418" stroke-width="2.5" stroke-linejoin="round"');
    b += strokeP(`M${cx - w / 2 + 6} 24V${20 + h - 10}L${cx} ${20 + h - w * 0.4 - 8}L${cx + w / 2 - 6} ${20 + h - 10}V24`, '#e0b85e', 2.5);
    // gold emblem: a little tower with a star above it
    const ey = 20 + h * 0.42;
    b += pth(`M${cx - 9} ${ey + 12}V${ey - 2}h3v-4h3v4h6v-4h3v4h3V${ey + 12}Z`, '#e0b85e', ' stroke="#7a4e18" stroke-width="1.2"');
    b += pth(star5(cx, ey - 16, 6, 2.6), '#f0cc6a');
    return b;
  };
  o += banner(220, 62, 168) + banner(740, 62, 168);
  // ceiling moulding
  o += rect(0, 0, W, 12, '#3a1018') + rect(0, 10, W, 3, '#b08a44', ' opacity="0.8"');
  // wainscot panelling (muted, low contrast) with a gold dado rail
  o += rect(0, 356, W, 184, 'url(#wain)') + rect(0, 352, W, 6, '#b08a4a', ' opacity="0.7"') + rect(0, 358, W, 2, '#2e0e14', ' opacity="0.5"');
  let pn = ''; for (let x = 12; x < W; x += 96) pn += `M${x} 376h72v100h-72Z`;
  o += strokeP(pn, '#8a4a44', 2, ' opacity="0.5"') + strokeP(pn.replace(/M(\d+) 376/g, (m, x) => `M${+x + 2} 378`), '#2e0e14', 1.4, ' opacity="0.35"');
  o += circ(0, -30, 360, 'url(#vig)') + circ(960, -30, 360, 'url(#vig)');
  return svg(o, defs);
}

// ---- clock: teal-plum attic: slanted roof with rafters, a round attic window high up, a tie beam, wall boards ----
function skyClock() {
  const r = rng(22);
  let defs = lin('s', [[0, '#2a2240'], [0.3, '#3a3a58'], [0.55, '#46606a'], [0.8, '#4a666c'], [1, '#3e5660']]) +
    lin('glass', [[0, '#2a3a64'], [1, '#5a8aa0']]) + rad('vig', [[0, '#120c1e', 0.55], [1, '#120c1e', 0]]) +
    rad('cool', [[0, '#bfe8e0', 0.1], [1, '#bfe8e0', 0]]);
  let o = rect(0, 0, W, H, 'url(#s)');
  // vertical wall boards (very faint) and a few knots
  let bd = ''; for (let x = 24; x < W; x += 48) bd += `M${x} 0V540`;
  o += strokeP(bd, '#1e2e38', 1.6, ' opacity="0.16"');
  let kn = ''; for (let i = 0; i < 14; i++) { const x = 24 + Math.floor(r() * 20) * 48 + 14 + r() * 20, y = 200 + r() * 280; kn += `M${f(x - 3)} ${f(y)}a3 2 0 1 0 6 0a3 2 0 1 0 -6 0`; }
  o += strokeP(kn, '#1e2e38', 1.2, ' opacity="0.2"');
  o += ell(480, 130, 300, 160, 'url(#cool)');
  // round attic window high up (moonlit glass, mullion cross)
  o += circ(480, 96, 56, '#6a4a3e', ' stroke="#3a2428" stroke-width="3"') + circ(480, 96, 44, 'url(#glass)');
  let st = ''; for (const [x, y, s] of [[462, 76, 2.4], [500, 88, 1.8], [470, 116, 1.6], [497, 112, 2.2]]) st += twinkle(x, y, s, 0.2);
  o += pth(st, '#eaf6ff', ' opacity="0.9"');
  o += strokeP('M480 52V140M436 96H524', '#5a3a32', 5) + strokeP('M448 80A36 36 0 0 1 470 62', '#ffffff', 3, ' opacity="0.3"');
  // roof underside planks above the two slopes, rafters along the slopes
  const L = x => -40 + (480 - x) * 0.5;   // slope line y at x (left half mirrored)
  const yS = x => L(x < 480 ? x : 960 - x);
  const roofD = `M-4 -4H964V${f(yS(964))}L480 -40L-4 ${f(yS(-4))}Z`;
  o += pth(`M-4 -4H964V${f(yS(964) + 4)}L480 -36L-4 ${f(yS(-4) + 4)}Z`, '#221c32');
  let pl = ''; for (let k = 1; k < 7; k++) pl += `M-4 ${f(yS(-4) - k * 30)}L${f(480 - k * 60)} ${f(-40 - k * 30 + k * 30)}`;
  o += strokeP(pl, '#3a3050', 1.4, ' opacity="0.6"');
  o += pth(roofD, 'none');
  // rafters (thick wood bands along both slopes, one-step shade, a highlight)
  const raft = (x0, x1) => `M${f(x0)} ${f(yS(x0))}L${f(x1)} ${f(yS(x1))}`;
  o += strokeP(raft(-20, 470) + raft(490, 980), '#3a2830', 30) + strokeP(raft(-20, 470) + raft(490, 980), '#5e4450', 24) + strokeP(raft(-20, 470).replace(/(\d) (-?[\d.]+)/g, (m, a, b) => a + ' ' + (+b + 8)) + raft(490, 980).replace(/(\d) (-?[\d.]+)/g, (m, a, b) => a + ' ' + (+b + 8)), '#4a3440', 8, ' opacity="0.9"');
  o += strokeP(raft(-20, 470).replace(/(\d) (-?[\d.]+)/g, (m, a, b) => a + ' ' + (+b - 8)) + raft(490, 980).replace(/(\d) (-?[\d.]+)/g, (m, a, b) => a + ' ' + (+b - 8)), '#86687a', 2.5, ' opacity="0.8"');
  // tie beam across (the pigeon nest sits on it, far layer); posts at the sides
  o += rect(-4, 172, 968, 22, '#5a4048', ' stroke="#2e2028" stroke-width="2.5"') + rect(-4, 186, 968, 8, '#463038') + strokeP('M0 176H960', '#8a6c78', 2, ' opacity="0.7"');
  o += rect(70, 194, 22, 350, '#4e3a44', ' stroke="#2e2028" stroke-width="2"') + rect(868, 194, 22, 350, '#4e3a44', ' stroke="#2e2028" stroke-width="2"');
  o += rect(70, 194, 8, 350, '#3e2c36') + rect(868, 194, 8, 350, '#3e2c36');
  // braces from the posts to the beam
  o += strokeP('M92 250L150 194M868 250L810 194', '#4e3a44', 14) + strokeP('M92 250L150 194M868 250L810 194', '#2e2028', 1.5, ' opacity="0.6"');
  o += circ(0, -30, 380, 'url(#vig)') + circ(960, -30, 380, 'url(#vig)');
  return svg(o, defs);
}

// ---- belfry: deep plum-navy night: stars, a big pale moon high up (partly behind a cloud), stone arch pillars ----
function nightCloud(x, y, w, top, sh, op, seed) {
  const r = rng(seed), n = 4 + Math.floor(w / 70); let a = '', b = '';
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, bx = x - w / 2 + t * w, R = (0.5 - Math.abs(t - 0.5)) * w * 0.3 + 10 + r() * 8;
    a += circ(bx, y - R * 0.3, R, sh); b += circ(bx, y - R * 0.3 - 5, R, top);
  }
  a += ell(x, y + 4, w / 2 + 6, 11, sh); b += ell(x, y - 2, w / 2, 10, top);
  return `<g opacity="${op}">${a}${b}</g>`;
}
function skyBelfry() {
  const r = rng(32);
  let defs = lin('s', [[0, '#120e2e'], [0.35, '#201b46'], [0.62, '#2e2a5a'], [0.82, '#3a3466'], [1, '#2e2a54']]) +
    rad('mh', [[0, '#e8e0ff', 0.28], [0.5, '#c8c0ff', 0.1], [1, '#c8c0ff', 0]]) +
    lin('moon', [[0, '#fbf5e2'], [1, '#e8dcc0']], 1, 1) +
    lin('stone', [[0, '#3c3456'], [0.62, '#3c3456'], [0.62, '#2e2846'], [1, '#2e2846']], 1, 0) +
    lin('stoneR', [[0, '#2e2846'], [0.38, '#2e2846'], [0.38, '#3c3456'], [1, '#3c3456']], 1, 0);
  let o = rect(0, 0, W, H, 'url(#s)');
  // stars: dense high, fading by y 300
  let s = '';
  for (let i = 0; i < 150; i++) { const x = r() * W, y = Math.pow(r(), 1.5) * 320, R = 0.6 + r() * 1.3, a = (0.35 + r() * 0.6) * Math.max(0, 1 - y / 330); if (a > 0.06) s += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(R)}" opacity="${f(a)}"/>`; }
  o += `<g fill="#fff6dc">${s}</g>`;
  let tw = ''; for (const [x, y, R] of [[130, 60, 5], [560, 40, 4], [820, 120, 4.5], [420, 170, 3.5], [200, 210, 3], [760, 230, 3]]) tw += twinkle(x, y, R, 0.18);
  o += pth(tw, '#fff6dc', ' opacity="0.9"');
  // milky band, faint
  o += pth('M-10 230Q300 120 600 150T970 60V20Q640 100 300 80T-10 180Z', '#8a80c8', ' opacity="0.07"');
  // the moon: high (centre y 92), soft halo, a sleepy friendly face, half hidden behind a cloud on its lower right
  const mx = 300, my = 92, mr = 50;
  o += circ(mx, my, 125, 'url(#mh)');
  o += circ(mx, my, mr, 'url(#moon)', ' stroke="#c8b89a" stroke-width="2.5"');
  o += pth(`M${mx + 18} ${my - 46}A${mr} ${mr} 0 0 1 ${mx + 22} ${my + 45}A${mr * 1.15} ${mr * 1.15} 0 0 0 ${mx + 18} ${my - 46}Z`, '#d8caa8', ' opacity="0.7"');
  o += circ(mx - 22, my - 18, 7, '#e6d8b8', ' opacity="0.8"') + circ(mx + 14, my - 28, 4.5, '#e6d8b8', ' opacity="0.8"') + circ(mx - 30, my + 16, 4, '#e6d8b8', ' opacity="0.7"');
  o += strokeP(`M${mx - 20} ${my - 2}q6 5 12 0M${mx + 4} ${my - 2}q6 5 12 0`, '#8a7a5c', 2.4) + strokeP(`M${mx - 8} ${my + 12}q6 5 12 0`, '#8a7a5c', 2.2);
  o += ell(mx - 24, my + 8, 6, 3.5, '#f0b4a8', ' opacity="0.6"') + ell(mx + 18, my + 8, 6, 3.5, '#f0b4a8', ' opacity="0.6"');
  o += nightCloud(mx + 46, my + 52, 190, '#6e68a4', '#4e4880', 0.96, 5);
  o += nightCloud(700, 168, 150, '#4e4a86', '#3a3670', 0.7, 9) + nightCloud(120, 250, 120, '#3e3a74', '#302c62', 0.5, 13);
  // stone pillars at the sides with an arch springing in at the top corners (top-middle row stays sky)
  const pillar = (x0, x1, left) => {
    const grad = left ? 'url(#stone)' : 'url(#stoneR)';
    const sp = left ? `M-4 -4H200Q120 6 84 60Q64 100 ${x1} 150V544H-4Z` : `M964 -4H760Q840 6 876 60Q896 100 ${x0} 150V544H964Z`;
    let p = pth(sp, grad, ' stroke="#1c1834" stroke-width="3"');
    p += strokeP(left ? `M196 2Q118 12 82 64Q66 100 ${x1 - 3} 150` : `M764 2Q842 12 878 64Q894 100 ${x0 + 3} 150`, '#8a80b4', 3, ' opacity="0.6"');
    let j = ''; for (let y = 190, k = 0; y < 540; y += 46, k++) j += `M${x0} ${y}H${x1}M${(x0 + x1) / 2 + (k % 2 ? -10 : 10)} ${y}v-46`;
    p += strokeP(j, '#1c1834', 1.5, ' opacity="0.45"');
    // capital ledge with a little snow
    p += rect(x0 - (left ? 4 : 8), 150, x1 - x0 + 12, 12, '#4a4266', ' rx="2" stroke="#1c1834" stroke-width="2"') + pth(`M${x0 - (left ? 4 : 8)} 151q8 -7 16 -2q10 -6 18 -1q10 -6 ${x1 - x0 - 22} 2Z`, '#d8d4ee', ' opacity="0.85"');
    return p;
  };
  o += pillar(0, 56, true) + pillar(904, 960, false);
  return svg(o, defs);
}

// =====================================================================================
// FAR (960x540, transparent)
// =====================================================================================
// ---- cellar: barrels and a keg, a sack, shelves of jars, small candles, soft pale cobwebs, a little mouse hole ----
function barrel(x, b, w, h, c) {
  const L = x - w / 2, R = x + w / 2, t = b - h;
  const body = `M${f(L + 5)} ${f(t)}Q${f(L - 5)} ${f(b - h / 2)} ${f(L + 5)} ${f(b)}H${f(R - 5)}Q${f(R + 5)} ${f(b - h / 2)} ${f(R - 5)} ${f(t)}Z`;
  let o = pth(body, c.base, ` stroke="${c.line}" stroke-width="2.6" stroke-linejoin="round"`);
  o += pth(`M${f(x + w * 0.12)} ${f(t)}Q${f(x + w * 0.2)} ${f(b - h / 2)} ${f(x + w * 0.12)} ${f(b)}H${f(R - 5)}Q${f(R + 5)} ${f(b - h / 2)} ${f(R - 5)} ${f(t)}Z`, c.sh, ' opacity="0.8"');
  let st = ''; for (const k of [-0.3, 0, 0.3]) st += `M${f(x + k * w * 0.8)} ${f(t + 2)}Q${f(x + k * w * 1.05)} ${f(b - h / 2)} ${f(x + k * w * 0.8)} ${f(b - 2)}`;
  o += strokeP(st, c.line, 1.2, ' opacity="0.45"');
  for (const k of [0.18, 0.82]) { const y = t + h * k; o += strokeP(`M${f(L + 1.5)} ${f(y)}Q${f(x)} ${f(y + 4)} ${f(R - 1.5)} ${f(y)}`, c.hoop, 5) + strokeP(`M${f(L + 2)} ${f(y - 1.6)}Q${f(x)} ${f(y + 2.4)} ${f(R - 2)} ${f(y - 1.6)}`, c.hoopHi, 1.4, ' opacity="0.7"'); }
  o += ell(x, t, w / 2 - 5, 4.5, c.top, ` stroke="${c.line}" stroke-width="2"`);
  o += strokeP(`M${f(L + 3)} ${f(t + 14)}Q${f(L + 1)} ${f(b - h / 2)} ${f(L + 4)} ${f(b - 14)}`, c.hi, 2, ' opacity="0.6"');
  return o;
}
function jar(x, b, w, h, glass, fill) {
  const t = b - h;
  let o = rect(x - w / 2, t + 6, w, h - 6, glass, ` rx="${f(w * 0.3)}" stroke="#4e3e34" stroke-width="2" opacity="0.92"`);
  o += rect(x - w / 2 + 3, t + h * 0.45, w - 6, h * 0.55 - 3, fill, ` rx="${f(w * 0.25)}" opacity="0.75"`);
  o += rect(x - w * 0.3, t, w * 0.6, 8, '#c8b48e', ' rx="2" stroke="#5e4836" stroke-width="1.6"') + strokeP(`M${f(x - w * 0.3)} ${f(t + 5)}h${f(w * 0.6)}`, '#8a5a3a', 1.6);
  o += strokeP(`M${f(x - w / 2 + 5)} ${f(t + 12)}v${f(h * 0.4)}`, '#ffffff', 2.4, ' opacity="0.35"');
  return o;
}
function farCellar() {
  const wood = { base: '#8e7056', sh: '#775c46', line: '#4a3426', hoop: '#5a4a40', hoopHi: '#a8988a', top: '#a4866a', hi: '#b8987a' };
  let o = '';
  // cobwebs in the upper corners and in the arch corners next to the pillars
  // (no screen-corner webs: they were cut on iPad and doubled when mirrored on wide screens, visual QA P2)
  o += cobweb(96, 172, 60, -Math.PI / 2 + 0.2, -0.05, 5, 4, 0.3) + cobweb(864, 172, 60, Math.PI + 0.05, Math.PI * 1.5 - 0.2, 5, 4, 0.3);
  o += cobweb(352, 172, 46, -Math.PI / 2 + 0.2, -0.05, 4, 3, 0.26) + cobweb(608, 172, 46, Math.PI + 0.05, Math.PI * 1.5 - 0.2, 4, 3, 0.26);
  // candles on the pillar capitals (high, so a faint warm glow is fine)
  o += candle(310, 156, 22, 1, 0.3) + candle(330, 156, 14, 0.8, 0.25) + candle(650, 156, 20, 1, 0.3);
  // left: two barrels, a keg on top, a sack, a crate
  o += rect(196, 452, 56, 43, '#8a6e52', ' stroke="#4a3426" stroke-width="2.4"') + strokeP('M196 466H252M196 480H252M200 455L248 492', '#4a3426', 1.4, ' opacity="0.5"');
  o += barrel(66, 495, 74, 92, wood) + barrel(146, 495, 74, 92, wood) + barrel(106, 403, 56, 62, wood);
  o += pth('M236 495Q226 470 240 446Q246 434 256 438Q262 432 270 440Q284 452 280 495Z', '#a89878', ' stroke="#5a4a36" stroke-width="2.4" stroke-linejoin="round"') +
    strokeP('M244 446Q256 452 268 444', '#5a4a36', 2) + pth('M262 450Q276 470 270 495H280Q284 460 268 442Z', '#8e7e62', ' opacity="0.8"');
  o += candle(226, 452, 16, 0.85, 0);
  // right: a wooden shelf with jars and a candle
  for (const y of [338, 420]) {
    o += rect(704, y, 196, 8, '#8a6c52', ' rx="2" stroke="#4a3426" stroke-width="2.2"') + rect(704, y + 6, 196, 2, '#4a3426', ' opacity="0.4"');
    o += pth(`M716 ${y + 8}v14l14 -14Z M888 ${y + 8}v14l-14 -14Z`, '#6e5440', ' stroke="#4a3426" stroke-width="1.6" stroke-linejoin="round"');
  }
  o += jar(728, 338, 26, 38, '#8aa09a', '#6a8a6e') + jar(762, 338, 32, 46, '#a49ab4', '#8a7aa0') + jar(800, 338, 22, 30, '#9aaab4', '#c8b486') + candle(880, 338, 18, 0.9, 0);
  o += jar(740, 420, 30, 40, '#9ab0a4', '#b8a070') + jar(778, 420, 24, 32, '#b4a094', '#8e6a6a') + jar(818, 420, 34, 50, '#8ea4b0', '#6a8496') + jar(856, 420, 22, 28, '#a8a6c0', '#9a9ab8');
  o += candle(716, 420, 16, 0.85, 0);
  // floor crocks under the shelf
  o += pth('M760 495Q748 470 762 456H790Q804 470 792 495Z', '#9a7a62', ' stroke="#4a3426" stroke-width="2.2" stroke-linejoin="round"') + rect(758, 450, 36, 7, '#a8886e', ' rx="3" stroke="#4a3426" stroke-width="2"');
  o += pth('M812 495Q804 478 814 468H836Q846 478 838 495Z', '#8e8470', ' stroke="#4a3426" stroke-width="2.2" stroke-linejoin="round"');
  // a little mouse hole with a tiny door left ajar and a mat
  const mx = 540;
  o += pth(archP(mx, 462, 36, 494), '#a8907a', ' stroke="#5a4434" stroke-width="2.5"') + pth(archP(mx, 467, 26, 494), '#2a1c14');
  o += pth(`M${mx - 13} 494V480A13 13 0 0 1 ${mx - 4} 468L${mx - 4} 494Z`, '#8a5a3a', ' stroke="#4a2c1a" stroke-width="1.4"') + circ(mx - 6.5, 482, 1.3, '#e0c070');
  o += ell(mx + 2, 479, 6, 8, '#ffcf80', ' opacity="0.35"');
  o += rect(mx - 16, 492, 32, 3, '#a8503e', ' rx="1.5"');
  return svg(o);
}

// ---- banquet: a chandelier high up, a long party table with cloth, cakes and goblets, chair backs, candelabras ----
function cake(x, b) {
  let o = '';
  const tiers = [[38, 16, '#f2d4dc', '#d8a8b8'], [28, 14, '#f8e6ea', '#e0bcc6'], [18, 12, '#f2d4dc', '#d8a8b8']];
  // stand
  o += rect(x - 4, b - 10, 8, 10, '#d8b25a', ' stroke="#6a4618" stroke-width="1.6"') + ell(x, b - 10, 26, 3.5, '#e0c070', ' stroke="#6a4618" stroke-width="1.6"');
  let y = b - 13;
  for (const [w, h, c, sh] of tiers) {
    o += rect(x - w / 2, y - h, w, h, c, ` rx="3" stroke="#8a5a64" stroke-width="2"`) + rect(x + w * 0.1, y - h + 1, w * 0.4 - 1, h - 2, sh, ' opacity="0.7"');
    let d = `M${f(x - w / 2 + 1)} ${f(y - h + 3)}`; for (let i = 0; i < 4; i++) d += `q${f(w / 8)} ${f(5)} ${f(w / 4 - 0.5)} 0`;
    o += strokeP(d, '#ffffff', 2, ' opacity="0.85"');
    y -= h;
  }
  return o + candle(x, y, 9, 0.6, 0, '#f4d0dc');
}
function goblet(x, b, s = 1) {
  return pth(`M${f(x - 7 * s)} ${f(b - 26 * s)}H${f(x + 7 * s)}Q${f(x + 7 * s)} ${f(b - 12 * s)} ${f(x + 1.5 * s)} ${f(b - 10 * s)}V${f(b - 2 * s)}H${f(x + 6 * s)}V${f(b)}H${f(x - 6 * s)}V${f(b - 2 * s)}H${f(x - 1.5 * s)}V${f(b - 10 * s)}Q${f(x - 7 * s)} ${f(b - 12 * s)} ${f(x - 7 * s)} ${f(b - 26 * s)}Z`, '#d8b25a', ' stroke="#6a4618" stroke-width="1.8" stroke-linejoin="round"') +
    strokeP(`M${f(x - 4 * s)} ${f(b - 23 * s)}v${f(7 * s)}`, '#fff4c8', 1.6, ' opacity="0.8"');
}
function candelabra(x, b, h, s = 1) {
  const top = b - h;
  let o = pth(`M${f(x - 16 * s)} ${f(b)}Q${f(x)} ${f(b - 14 * s)} ${f(x + 16 * s)} ${f(b)}Z`, '#c9a04a', ' stroke="#6a4618" stroke-width="2"');
  o += strokeP(`M${f(x)} ${f(b - 8 * s)}V${f(top + 18 * s)}`, '#6a4618', 6 * s) + strokeP(`M${f(x)} ${f(b - 8 * s)}V${f(top + 18 * s)}`, '#d8b25a', 3.5 * s);
  const arm = `M${f(x - 22 * s)} ${f(top)}Q${f(x - 22 * s)} ${f(top + 18 * s)} ${f(x)} ${f(top + 18 * s)}Q${f(x + 22 * s)} ${f(top + 18 * s)} ${f(x + 22 * s)} ${f(top)}M${f(x)} ${f(top + 18 * s)}V${f(top - 2 * s)}`;
  o += strokeP(arm, '#6a4618', 6 * s) + strokeP(arm, '#d8b25a', 3.4 * s);
  for (const dx of [-22, 0, 22]) { const cx = x + dx * s, cy = dx ? top : top - 2 * s; o += rect(cx - 6 * s, cy - 2, 12 * s, 3, '#d8b25a', ' stroke="#6a4618" stroke-width="1.2"') + candle(cx, cy - 2, 16 * s, s * 0.85, 0); }
  return o;
}
function farBanquet() {
  let o = '';
  // chandelier (high: ring at y ~ 128)
  const cx = 480, ry = 128;
  o += ell(cx, 120, 170, 66, '#ffd890', ' opacity="0.1"');
  let ch = ''; for (let y = 2; y < 66; y += 9) ch += `M${cx - 3} ${y}a3 4.5 0 1 0 6 0a3 4.5 0 1 0 -6 0`;
  o += strokeP(ch, '#8a6420', 2.2);
  o += pth(`M${cx - 8} 66H${cx + 8}L${cx + 5} 82Q${cx + 12} 92 ${cx + 6} 104H${cx - 6}Q${cx - 12} 92 ${cx - 5} 82Z`, '#d8b25a', ' stroke="#6a4618" stroke-width="2"');
  // arms curving up to six candles
  const pts = [-104, -64, -24, 24, 64, 104];
  let arms = ''; for (const dx of pts) arms += `M${cx} 104Q${cx + dx * 0.6} ${ry + 18} ${cx + dx} ${ry - 4}`;
  o += strokeP(arms, '#6a4618', 6) + strokeP(arms, '#d8b25a', 3.4);
  o += ell(cx, ry + 6, 112, 14, 'none', ' stroke="#6a4618" stroke-width="6"') + ell(cx, ry + 6, 112, 14, 'none', ' stroke="#d8b25a" stroke-width="3.4"');
  // crystal drops (small pale teardrops) under the ring
  let dr = ''; for (let i = 0; i < 9; i++) { const t = (i + 0.5) / 9 * Math.PI, x = cx - Math.cos(t) * 110, y = ry + 6 + Math.sin(t) * 14 + 4; dr += `M${f(x)} ${f(y)}q3 6 0 8q-3 -2 0 -8Z`; }
  o += pth(dr, '#f4f0ff', ' stroke="#8a84a8" stroke-width="1" opacity="0.9"');
  for (const dx of pts) o += rect(cx + dx - 7, ry - 7, 14, 4, '#d8b25a', ' stroke="#6a4618" stroke-width="1.2"') + candle(cx + dx, ry - 7, 18, 0.95, 0.22);
  o += pth(`M${cx - 5} 104L${cx} 116L${cx + 5} 104Z`, '#d8b25a', ' stroke="#6a4618" stroke-width="1.6"');
  // tall floor candelabras at the sides
  o += candelabra(56, 495, 230, 1.05) + candelabra(904, 495, 230, 1.05);
  // chair backs behind the table
  for (const x of [190, 300, 410, 550, 660, 770]) {
    o += pth(`M${x - 22} 412V362Q${x - 22} 338 ${x} 334Q${x + 22} 338 ${x + 22} 362V412Z`, '#5a2a30', ' stroke="#2e1016" stroke-width="2.4"') +
      pth(`M${x - 14} 410V364Q${x - 14} 346 ${x} 343Q${x + 14} 346 ${x + 14} 364V410Z`, '#8a3a44', ' opacity="0.8"') + circ(x, 334, 3.5, '#c9a04a', ' stroke="#6a4618" stroke-width="1.2"');
  }
  // the long table: top, a dusty-rose cloth with a scalloped hem and a gold runner, legs below
  o += rect(150, 470, 14, 25, '#5a3226', ' stroke="#2e1610" stroke-width="2"') + rect(796, 470, 14, 25, '#5a3226', ' stroke="#2e1610" stroke-width="2"') + rect(474, 470, 12, 25, '#5a3226', ' stroke="#2e1610" stroke-width="2"');
  let hem = 'M126 410H834V462'; for (let x = 834; x > 126; x -= 32) hem += `Q${x - 16} ${x % 64 === 2 ? 476 : 474} ${x - 32} 462`;
  hem += 'Z';
  o += pth(hem, '#a87a7c', ' stroke="#5a2a32" stroke-width="2.6" stroke-linejoin="round"');
  let folds = ''; for (let x = 158; x < 834; x += 64) folds += `M${x} 418Q${x + 3} 444 ${x} 468`;
  o += strokeP(folds, '#7e5258', 2, ' opacity="0.55"');
  o += rect(126, 406, 708, 8, '#bf9496', ' rx="3" stroke="#5a2a32" stroke-width="2"');
  // a gold runner hanging over the front edge in the middle, pointed end with a little tassel
  o += pth('M420 412H540V446L480 466L420 446Z', '#b8903e', ' stroke="#6a4618" stroke-width="2.2" stroke-linejoin="round"') + strokeP('M428 416V443L480 459L532 443V416', '#e6c272', 1.6, ' opacity="0.8"') + strokeP('M480 466v8', '#6a4618', 2) + pth('M476 472h8l-1 8h-6Z', '#d8b25a', ' stroke="#6a4618" stroke-width="1.2"');
  // on the table: cakes, goblets, plates, a pie wedge, a jelly and a centre candelabra
  o += ell(260, 406, 30, 3.5, '#e8e0d8', ' stroke="#8a7a74" stroke-width="1.4"') + cake(260, 404);
  o += goblet(330, 405) + goblet(360, 405, 0.9);
  o += ell(410, 406, 22, 3, '#e8e0d8', ' stroke="#8a7a74" stroke-width="1.4"') + pth('M398 404L424 404L420 392Z', '#e8c890', ' stroke="#8a6040" stroke-width="1.6" stroke-linejoin="round"') + strokeP('M401 400L421 399', '#c87a8a', 2);
  o += candelabra(480, 405, 52, 0.75);
  o += ell(560, 406, 24, 3, '#e8e0d8', ' stroke="#8a7a74" stroke-width="1.4"') + pth('M544 404Q544 384 560 382Q576 384 576 404Z', '#c890c8', ' stroke="#6a3a6a" stroke-width="2"') + strokeP('M550 396Q560 400 570 396', '#f4d4f4', 1.8, ' opacity="0.8"') + pth('M556 383q4 -8 8 0Z', '#e05a6a');
  o += goblet(620, 405, 0.9) + goblet(650, 405);
  o += ell(714, 406, 30, 3.5, '#e8e0d8', ' stroke="#8a7a74" stroke-width="1.4"') + cake(714, 404);
  o += pth('M780 405L812 405L812 394L780 399Z', '#e8c890', ' stroke="#8a6040" stroke-width="1.6" stroke-linejoin="round"') + strokeP('M782 398L810 394', '#a86a4a', 2);
  return svg(o);
}

// ---- clock: big brass gears, a tall grandfather clock with pendulum, trunks, a rocking horse, a pigeon nest ----
function farClock() {
  const brass = { base: '#a88a52', line: '#5a4424', hi: '#d8c084' };
  const brass2 = { base: '#9a7e4c', line: '#5a4424', hi: '#cbb07a' };
  let o = '';
  // gears on the back wall (mostly above the play band)
  o += gear(196, 120, 64, 14, 0.1, brass) + gear(286, 196, 40, 10, 0.32, brass2) + gear(132, 214, 32, 9, 0.2, brass2) + gear(820, 100, 36, 10, 0.05, brass2);
  // pigeon nest on the tie beam (beam top y 172)
  const nx = 640;
  o += pth(`M${nx - 30} 172Q${nx - 32} 154 ${nx - 18} 150H${nx + 18}Q${nx + 32} 154 ${nx + 30} 172Z`, '#8a7050', ' stroke="#4a3624" stroke-width="2"');
  let tw = ''; for (let i = 0; i < 7; i++) tw += `M${nx - 30 + i * 2} ${158 + i * 2}L${nx + 30 - i} ${154 + (i % 3) * 4}`;
  o += strokeP(tw, '#5e4a34', 1.3, ' opacity="0.7"') + strokeP(`M${nx - 34} 160l10 4M${nx + 26} 156l12 -3M${nx - 22} 151l-6 -6`, '#6e5a40', 1.6);
  // sleeping pigeon (round, soft grey-lavender, head tucked, closed eye)
  o += ell(nx + 2, 142, 20, 14, '#a8a4bc', ' stroke="#4e4a64" stroke-width="2.2"') + pth(`M${nx - 6} 140Q${nx + 6} 130 ${nx + 20} 144Q${nx + 6} 150 ${nx - 6} 140Z`, '#8e8aa6');
  o += circ(nx - 12, 134, 8.5, '#b4b0c8', ' stroke="#4e4a64" stroke-width="2"') + strokeP(`M${nx - 16} 133q3 2.5 6 0`, '#3e3a50', 1.6) + pth(`M${nx - 20.5} 134l-4 1.5l4 1.2Z`, '#e0a070') + ell(nx - 14, 138, 2.6, 1.6, '#f0b0b8', ' opacity="0.7"');
  o += pth(`M${nx + 20} 140l10 -2l-2 8Z`, '#8e8aa6', ' stroke="#4e4a64" stroke-width="1.6" stroke-linejoin="round"');
  // grandfather clock (right)
  const gx = 800;
  o += rect(gx - 34, 470, 68, 25, '#5e4038', ' stroke="#2e1e1c" stroke-width="2.4"');
  o += rect(gx - 28, 268, 56, 204, '#6a4a3e', ' stroke="#2e1e1c" stroke-width="2.4"') + rect(gx + 6, 270, 20, 200, '#5a3c32', ' opacity="0.8"');
  o += pth(archP(gx, 288, 30, 440), '#30404a', ' stroke="#2e1e1c" stroke-width="2"') + pth(archP(gx, 288, 30, 440), '#7ab0b8', ' opacity="0.18"');
  o += strokeP(`M${gx} 300V410`, '#a88a52', 2.4) + ell(gx, 418, 8, 12, '#9a804c', ' stroke="#5a4424" stroke-width="2"') + strokeP(`M${gx - 3} 412v8`, '#d8c084', 1.4);
  o += strokeP(`M${gx - 11} 300Q${gx - 12} 360 ${gx - 9} 430`, '#ffffff', 2, ' opacity="0.25"');
  o += rect(gx - 36, 182, 72, 88, '#6a4a3e', ' rx="4" stroke="#2e1e1c" stroke-width="2.4"') + pth(`M${gx - 40} 184Q${gx} 150 ${gx + 40} 184Z`, '#5e4038', ' stroke="#2e1e1c" stroke-width="2.4" stroke-linejoin="round"');
  o += circ(gx, 160, 4, '#c9a04a', ' stroke="#5a4424" stroke-width="1.4"');
  o += circ(gx, 224, 27, '#a88a52', ' stroke="#5a4424" stroke-width="2"') + circ(gx, 224, 22, '#d8ceb4', ' stroke="#6a5a44" stroke-width="1.4"');
  let tk = ''; for (let i = 0; i < 12; i++) { const a = i * TAU / 12; tk += `M${f(gx + Math.cos(a) * 18)} ${f(224 + Math.sin(a) * 18)}L${f(gx + Math.cos(a) * 20.5)} ${f(224 + Math.sin(a) * 20.5)}`; }
  o += strokeP(tk, '#4a3a2a', 1.6) + strokeP(`M${gx} 224L${gx + 1} 210M${gx} 224L${gx + 10} 228`, '#3a2a1e', 2.2) + circ(gx, 224, 2, '#3a2a1e');
  // stacked trunks (left)
  o += rect(112, 438, 168, 57, '#6e6488', ' rx="5" stroke="#342c48" stroke-width="2.5"') + rect(200, 440, 78, 53, '#5e5478', ' opacity="0.8"');
  o += strokeP('M150 440V493M240 440V493', '#4a3e30', 6) + strokeP('M150 440V493M240 440V493', '#8a7a5e', 3);
  o += rect(186, 452, 18, 14, '#c9a04a', ' rx="2" stroke="#5a4424" stroke-width="1.6"') + strokeP('M114 444H278', '#9890b4', 2, ' opacity="0.6"');
  o += pth('M134 438V410Q134 394 196 392Q258 394 258 410V438Z', '#7a8a62', ' stroke="#3a4430" stroke-width="2.5"') + pth('M200 392Q258 394 258 410V438H200Z', '#68784f', ' opacity="0.8"');
  o += strokeP('M134 414Q196 404 258 414', '#c9a04a', 3) + rect(188, 418, 16, 12, '#c9a04a', ' rx="2" stroke="#5a4424" stroke-width="1.6"');
  // rocking horse (soft cream dapple, plum saddle) on curved rockers
  const hx = 380;
  o += strokeP(`M${hx - 56} 488Q${hx} 500 ${hx + 56} 488`, '#5a3a32', 7) + strokeP(`M${hx - 56} 488Q${hx} 500 ${hx + 56} 488`, '#8a5a48', 4);
  o += strokeP(`M${hx - 28} 492L${hx - 22} 456M${hx + 26} 492L${hx + 20} 456`, '#5a4a44', 6) + strokeP(`M${hx - 28} 492L${hx - 22} 456M${hx + 26} 492L${hx + 20} 456`, '#b8ac98', 3.6);
  o += pth(`M${hx - 34} 452Q${hx - 36} 432 ${hx - 10} 432H${hx + 22}Q${hx + 36} 432 ${hx + 34} 450Q${hx + 30} 464 ${hx} 462Q${hx - 32} 464 ${hx - 34} 452Z`, '#c4b8a2', ' stroke="#5a4a44" stroke-width="2.4"');
  o += pth(`M${hx + 22} 436L${hx + 30} 404Q${hx + 34} 394 ${hx + 44} 398L${hx + 56} 408Q${hx + 60} 414 ${hx + 54} 418L${hx + 40} 416L${hx + 36} 440Z`, '#c4b8a2', ' stroke="#5a4a44" stroke-width="2.4" stroke-linejoin="round"');
  o += pth(`M${hx + 28} 404Q${hx + 22} 418 ${hx + 22} 434L${hx + 18} 432Q${hx + 16} 414 ${hx + 26} 398Z`, '#7a5a6a', ' stroke="#4a3444" stroke-width="1.4"') + pth(`M${hx + 38} 396l3 -8l4 9Z`, '#c4b8a2', ' stroke="#5a4a44" stroke-width="1.6"');
  o += circ(hx + 44, 405, 1.8, '#3a2a2a') + strokeP(`M${hx - 34} 444Q${hx - 46} 448 ${hx - 46} 466`, '#7a5a6a', 4);
  o += pth(`M${hx - 12} 432Q${hx - 14} 448 ${hx - 6} 456H${hx + 12}Q${hx + 18} 448 ${hx + 14} 432Z`, '#7a4a6e', ' stroke="#3e2438" stroke-width="2"');
  let dp = ''; for (const [x, y] of [[-24, 446], [22, 446], [28, 438], [-28, 440], [46, 404]]) dp += ell(hx + x, y, 3, 2, '#a89a86', ' opacity="0.7"');
  o += dp;
  // books by the clock
  o += rect(852, 478, 54, 17, '#5e7a6e', ' rx="2" stroke="#2e3a34" stroke-width="2"') + rect(858, 464, 46, 14, '#8a5a6a', ' rx="2" stroke="#3e2430" stroke-width="2"') + rect(854, 452, 50, 12, '#a88a52', ' rx="2" stroke="#5a4424" stroke-width="2"');
  return svg(o);
}

// ---- belfry: a big friendly bronze bell from a beam high up, stone railing, snowy rooftops and tiny towers far below ----
function farBelfry() {
  const r = rng(44);
  let o = '';
  // far below: a hill line, tiny towers and snowy rooftops with warm little windows (low contrast)
  o += pth('M-10 404V352Q120 330 240 346T500 338T760 344T970 336V404Z', '#2a2650');
  const houses = [];
  for (let x = -10; x < 970;) { const w = 26 + r() * 30; houses.push([x, w]); x += w + 2 + r() * 6; }
  let roofs = '', walls = '', snow = '', win = '';
  for (const [x, w] of houses) {
    const base = 404, hgt = 14 + r() * 18, top = base - hgt - 22 - r() * 10;
    walls += `M${f(x)} ${base}V${f(base - hgt)}H${f(x + w)}V${base}Z`;
    roofs += `M${f(x - 3)} ${f(base - hgt)}L${f(x + w / 2)} ${f(top)}L${f(x + w + 3)} ${f(base - hgt)}Z`;
    snow += `M${f(x - 3)} ${f(base - hgt)}L${f(x + w / 2)} ${f(top)}L${f(x + w + 3)} ${f(base - hgt)}L${f(x + w * 0.78)} ${f(base - hgt - 4)}L${f(x + w * 0.6)} ${f(base - hgt)}L${f(x + w * 0.4)} ${f(base - hgt - 3)}L${f(x + w * 0.2)} ${f(base - hgt + 1)}Z`;
    if (r() < 0.75) win += `M${f(x + w * 0.3)} ${f(base - hgt + 5)}h4v5h-4Z`;
    if (r() < 0.4) win += `M${f(x + w * 0.62)} ${f(base - hgt + 5)}h4v5h-4Z`;
    if (r() < 0.3) walls += `M${f(x + w * 0.7)} ${f(base - hgt - 10)}h5v10h-5Z`;
  }
  // two tiny towers with pointed snowy roofs
  for (const [tx, th] of [[170, 76], [690, 88]]) {
    walls += `M${tx - 9} 404V${404 - th}H${tx + 9}V404Z`;
    roofs += `M${tx - 13} ${404 - th}L${tx} ${404 - th - 30}L${tx + 13} ${404 - th}Z`;
    snow += `M${tx - 13} ${404 - th}L${tx} ${404 - th - 30}L${tx + 13} ${404 - th}L${tx + 6} ${404 - th - 5}L${tx - 2} ${404 - th - 1}L${tx - 7} ${404 - th - 4}Z`;
    win += `M${tx - 2} ${404 - th + 12}h4v7h-4Z`;
  }
  o += pth(walls, '#363062') + pth(roofs, '#4a4278') + pth(snow, '#9690c0', ' opacity="0.85"') + pth(win, '#e8b866', ' opacity="0.75"');
  // stone railing (balustrade) with a snow cap
  let bal = '';
  for (let x = 78; x < 900; x += 44) bal += `M${x - 7} 418h14q-2 10 4 20q6 14 -2 26q-2 4 2 16h-20q4 -12 2 -16q-8 -12 -2 -26q6 -10 4 -20Z`;
  o += pth(bal, '#4e4670', ' stroke="#221c3a" stroke-width="2" stroke-linejoin="round"');
  let bhi = ''; for (let x = 78; x < 900; x += 44) bhi += `M${x - 4} 424q-4 10 -2 18`;
  o += strokeP(bhi, '#8a80b4', 2, ' opacity="0.55"');
  o += rect(40, 480, 880, 15, '#4e4670', ' stroke="#221c3a" stroke-width="2.2"');
  o += rect(40, 404, 880, 16, '#5a5280', ' rx="3" stroke="#221c3a" stroke-width="2.4"') + strokeP('M44 409H916', '#9a90c4', 2, ' opacity="0.6"');
  let sn = 'M38 406'; for (let x = 38; x < 922; x += 22) sn += `q11 ${-7 - (x * 7 % 5)} 22 0`;
  sn += 'V410H38Z';
  o += pth(sn, '#dcd8f0', ' stroke="#8a84b4" stroke-width="1.2"');
  // the beam across the top and the big friendly bell (centre-right, high)
  o += rect(40, 18, 880, 24, '#5a4048', ' stroke="#2a1c28" stroke-width="2.5"') + rect(40, 34, 880, 8, '#463038') + strokeP('M44 22H916', '#8a6c78', 2, ' opacity="0.7"');
  let bs = 'M40 19'; for (let x = 40; x < 920; x += 30) bs += `q15 -6 30 0`; bs += 'V22H40Z';
  o += pth(bs, '#dcd8f0', ' opacity="0.9"');
  const bx = 640, bt = 66;
  o += rect(bx - 22, 40, 44, 16, '#5a4048', ' rx="3" stroke="#2a1c28" stroke-width="2"') + pth(`M${bx - 12} 56h24v10h-24Z`, '#8a6030', ' stroke="#4a2e14" stroke-width="2"');
  const bell = `M${bx - 26} ${bt}Q${bx - 30} ${bt} ${bx - 32} ${bt + 30}Q${bx - 36} ${bt + 90} ${bx - 62} ${bt + 116}Q${bx - 66} ${bt + 128} ${bx - 50} ${bt + 128}H${bx + 50}Q${bx + 66} ${bt + 128} ${bx + 62} ${bt + 116}Q${bx + 36} ${bt + 90} ${bx + 32} ${bt + 30}Q${bx + 30} ${bt} ${bx + 26} ${bt}Q${bx} ${bt - 8} ${bx - 26} ${bt}Z`;
  o += ell(bx, bt + 70, 100, 90, '#c8c0ff', ' opacity="0.06"');
  o += pth(bell, '#b88a4e', ' stroke="#5a3a1c" stroke-width="3" stroke-linejoin="round"');
  o += pth(`M${bx + 10} ${bt - 3}Q${bx + 30} ${bt} ${bx + 32} ${bt + 30}Q${bx + 36} ${bt + 90} ${bx + 62} ${bt + 116}Q${bx + 66} ${bt + 128} ${bx + 50} ${bt + 128}H${bx + 22}Q${bx + 30} ${bt + 70} ${bx + 10} ${bt - 3}Z`, '#946a38', ' opacity="0.85"');
  o += strokeP(`M${bx - 20} ${bt + 10}Q${bx - 24} ${bt + 60} ${bx - 40} ${bt + 104}`, '#ecc88a', 4, ' opacity="0.75"');
  o += strokeP(`M${bx - 58} ${bt + 112}Q${bx} ${bt + 120} ${bx + 58} ${bt + 112}M${bx - 34} ${bt + 40}Q${bx} ${bt + 46} ${bx + 34} ${bt + 40}`, '#5a3a1c', 2, ' opacity="0.6"');
  // friendly face: happy closed eyes, rosy cheeks, a small smile
  o += strokeP(`M${bx - 22} ${bt + 66}q7 -7 14 0M${bx + 8} ${bt + 66}q7 -7 14 0`, '#3e2410', 3) + strokeP(`M${bx - 8} ${bt + 80}q8 8 16 0`, '#3e2410', 2.8);
  o += ell(bx - 26, bt + 78, 7, 4, '#e88a7a', ' opacity="0.65"') + ell(bx + 26, bt + 78, 7, 4, '#e88a7a', ' opacity="0.65"');
  o += ell(bx, bt + 134, 9, 8, '#946a38', ' stroke="#5a3a1c" stroke-width="2.4"');
  o += pth(`M${bx - 24} ${bt + 1}Q${bx} ${bt - 10} ${bx + 24} ${bt + 1}Q${bx + 12} ${bt + 6} ${bx} ${bt + 3}Q${bx - 12} ${bt + 6} ${bx - 24} ${bt + 1}Z`, '#e4e0f6');
  // a rope hanging down from the bell's side
  o += strokeP(`M${bx + 40} 40Q${bx + 78} 120 ${bx + 74} 230`, '#8a7050', 3.5) + strokeP(`M${bx + 40} 40Q${bx + 78} 120 ${bx + 74} 230`, '#c8b08a', 1.5, ' stroke-dasharray="3 4"');
  return svg(o);
}

// =====================================================================================
// HAZE (960x220, transparent, horizontally tileable)
// =====================================================================================
function mistHaze(seed, n, col, aMax, rxR, ryR, yR) {
  const r = rng(seed);
  let defs = rad('m', [[0, col, aMax], [0.6, col, aMax * 0.45], [1, col, 0]]), o = '';
  for (let i = 0; i < n; i++) {
    const x = r() * W, y = yR[0] + r() * (yR[1] - yR[0]), rx = rxR[0] + r() * (rxR[1] - rxR[0]), ry = ryR[0] + r() * (ryR[1] - ryR[0]);
    o += tile(x, rx, xx => ell(xx, y, rx, ry, 'url(#m)'));
  }
  return { defs, o };
}
function hazeCellar() {
  // candle-smoke mist: soft warm blobs plus a few long thin wisps (all gradients, no strokes or outlines)
  const a = mistHaze(101, 16, '#f4e2c8', 0.2, [90, 190], [16, 36], [40, 190]);
  const b = mistHaze(102, 7, '#fff0dc', 0.16, [140, 220], [5, 9], [50, 170]);
  return svg(a.o + b.o.replace(/url\(#m\)/g, 'url(#m2)'), a.defs + b.defs.replace('id="m"', 'id="m2"'), W, 220);
}
// soft light shafts: each shaft is a slanted band with a cross gradient (skewed so it follows the slant: no hard
// edges); the whole set fades in at the top and out at the bottom through a vertical mask
function shafts(seed, col, aMax, n, dx, wR, step) {
  const r = rng(seed), ang = Math.atan(dx / 220) * 180 / Math.PI;
  let defs = linU('fade', [[0, '#fff', 0], [0.25, '#fff', 1], [0.6, '#fff', 0.7], [1, '#fff', 0]], 0, 0, 0, 220) +
    `<mask id="mk" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="220"><rect width="${W}" height="220" fill="url(#fade)"/></mask>`, o = '';
  for (let i = 0; i < n; i++) {
    const x = i * step + r() * step * 0.4, w = wR[0] + r() * (wR[1] - wR[0]), a = aMax * (0.6 + r() * 0.4);
    o += tile(x, w + dx + 4, xx => {
      const id = 'g' + i + (xx === x ? '' : xx < x ? 'l' : 'r');
      defs += `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f(xx)}" y1="0" x2="${f(xx + w)}" y2="0" gradientTransform="skewX(${f(ang)})">${stops([[0, col, 0], [0.35, col, a], [0.65, col, a], [1, col, 0]])}</linearGradient>`;
      return pth(`M${f(xx)} 0H${f(xx + w)}L${f(xx + w + dx)} 220H${f(xx + dx)}Z`, `url(#${id})`);
    });
  }
  return { defs, o: `<g mask="url(#mk)">${o}</g>` };
}
function hazeBanquet() {
  const s = shafts(111, '#ffd9a0', 0.2, 6, 34, [50, 100], 160);
  const m = mistHaze(112, 8, '#ffcf9a', 0.12, [100, 180], [14, 26], [120, 200]);
  return svg(s.o + m.o, s.defs + m.defs, W, 220);
}
function hazeClock() {
  const s = shafts(121, '#e0f4e8', 0.2, 5, 130, [40, 80], 192);
  const m = mistHaze(122, 7, '#d8ecec', 0.1, [90, 160], [12, 22], [60, 190]);
  return svg(s.o + m.o, s.defs + m.defs, W, 220);
}
function hazeBelfry() {
  const r = rng(131);
  let defs = rad('w', [[0, '#e0dcff', 0.26], [0.55, '#c8c0f0', 0.1], [1, '#c8c0f0', 0]]), o = '';
  for (let i = 0; i < 12; i++) {
    const x = r() * W, y = 30 + r() * 170, rx = 110 + r() * 170, ry = 5 + r() * 9;
    o += tile(x, rx, xx => ell(xx, y, rx, ry, 'url(#w)'));
  }
  // thin bright edges on a few wisps
  let d = ''; for (let i = 0; i < 5; i++) { const x = r() * W, y = 40 + r() * 150, L = 80 + r() * 120; d += tile(x, L, xx => `M${f(xx - L)} ${f(y)}Q${f(xx)} ${f(y - 6)} ${f(xx + L)} ${f(y)}`); }
  o += strokeP(d, '#ece8ff', 2, ' opacity="0.12"');
  return svg(o, defs, W, 220);
}

// =====================================================================================
// GROUND (960x540, transparent above a flat slide edge at y 489)
// =====================================================================================
function groundBase(c) {
  const defs = linU('gg', [[0, c.top], [0.3, c.mid], [1, c.bot]], 0, FLOOR, 0, H);
  let o = rect(0, FLOOR, W, H - FLOOR, 'url(#gg)');
  o += rect(0, FLOOR, W, 3, c.lip);                            // lighter lip 489–492
  o += rect(0, FLOOR + 3.5, W, 2.5, c.line, ' opacity="0.6"');  // darker under-line 492.5–495
  return { defs, o };
}
function groundCellar() {
  const r = rng(61);
  let { defs, o } = groundBase({ top: '#7a6450', mid: '#6a5544', bot: '#4e3e32', lip: '#c4aa8a', line: '#3a2a20' });
  // worn flagstones in two rows (mortar = the darker base showing through)
  let st = '', hi = '', sh = '';
  for (const [y0, y1] of [[501, 518], [520, 541]]) {
    let x = -20 - r() * 40;
    while (x < W) {
      const w = 64 + r() * 70, x1 = Math.min(x + w, W + 20), j = () => (r() - 0.5) * 3;
      const col = ['#86705a', '#7e6852', '#8c7660', '#7a644e'][Math.floor(r() * 4)];
      const d = `M${f(x + 3)} ${f(y0 + j())}L${f(x1 - 3)} ${f(y0 + j())}Q${f(x1)} ${f(y0 + 1)} ${f(x1 - 1)} ${f(y0 + 4)}L${f(x1 - 1 + j())} ${f(y1 - 3)}Q${f(x1 - 2)} ${f(y1)} ${f(x1 - 5)} ${f(y1)}L${f(x + 4)} ${f(y1 + j())}Q${f(x + 1)} ${f(y1 - 1)} ${f(x + 1)} ${f(y1 - 4)}L${f(x + 1 + j())} ${f(y0 + 4)}Q${f(x)} ${f(y0)} ${f(x + 3)} ${f(y0)}Z`;
      st += pth(d, col);
      hi += `M${f(x + 5)} ${f(y0 + 1.6)}H${f(x1 - 6)}`;
      if (r() < 0.5) sh += `M${f(x + 10 + r() * (w - 30))} ${f(y0 + 4 + r() * (y1 - y0 - 8))}l${f(6 + r() * 10)} ${f(2 + r() * 3)}l${f(4 + r() * 6)} ${f(-2)}`;
      x = x1 + 2.5;
    }
  }
  o += st + strokeP(hi, '#b09a80', 1.4, ' opacity="0.6"') + strokeP(sh, '#4e3e32', 1.2, ' opacity="0.45"');
  return svg(o, defs);
}
function groundBanquet() {
  let { defs, o } = groundBase({ top: '#6a2830', mid: '#5a2028', bot: '#3e141a', lip: '#e6c272', line: '#4a2a10' });
  // gold runner edge 495–500
  o += rect(0, 495.5, W, 4, '#b08a3a') + rect(0, 495.5, W, 1.2, '#e6c272', ' opacity="0.7"');
  // polished checker tiles in gentle perspective (vanishing point at (480, 380)), below y 500
  const vy = 380, k = y => (y - vy) / (500 - vy), rows = [500, 511, 524, 541];
  let red = '', cream = '';
  for (let ri = 0; ri < 3; ri++) {
    const ya = rows[ri], yb = rows[ri + 1];
    for (let ci = -12; ci < 12; ci++) {
      const X0 = 480 + ci * 52, X1 = X0 + 52;
      const q = `M${f(480 + (X0 - 480) * k(ya))} ${ya}L${f(480 + (X1 - 480) * k(ya))} ${ya}L${f(480 + (X1 - 480) * k(yb))} ${yb}L${f(480 + (X0 - 480) * k(yb))} ${yb}Z`;
      if ((ci + ri) % 2 === 0) red += q; else cream += q;
    }
  }
  o += pth(red, '#8a2c36') + pth(cream, '#c8ae94');
  let gl = ''; for (const r0 of rows.slice(1, 3)) gl += `M0 ${r0}H960`;
  o += strokeP(gl, '#3e141a', 1.2, ' opacity="0.5"');
  // glossy reflections (soft diagonal streaks)
  let rf = ''; for (const x of [90, 260, 430, 610, 780, 920]) rf += `M${x} 503l-18 34h7l18 -34Z`;
  o += pth(rf, '#ffffff', ' opacity="0.12"');
  return svg(o, defs);
}
function groundClock() {
  const r = rng(81);
  let { defs, o } = groundBase({ top: '#8a7a5e', mid: '#7a6c54', bot: '#5a5040', lip: '#d8be86', line: '#3a3028' });
  const rows = [[501, 513], [514, 526], [527, 541]];
  let pl = '', seam = '', grain = '', nails = '';
  for (const [y0, y1] of rows) {
    let x = -r() * 120;
    while (x < W) {
      const w = 150 + r() * 120, col = ['#9a8664', '#8e7e5e', '#a08c68', '#8a7c60'][Math.floor(r() * 4)];
      pl += rect(x, y0, w - 2, y1 - y0, mix(col, '#5e7a70', 0.22), ' rx="1.5"');
      seam += `M${f(x + w - 1)} ${y0}V${y1}`;
      grain += `M${f(x + 10)} ${f(y0 + 3 + r() * (y1 - y0 - 6))}q${f(w * 0.3)} ${f((r() - 0.5) * 4)} ${f(w * 0.6)} 0`;
      nails += `<circle cx="${f(x + 7)}" cy="${f(y0 + 3.5)}" r="1.1"/><circle cx="${f(x + 7)}" cy="${f(y1 - 3.5)}" r="1.1"/>`;
      x += w;
    }
  }
  o += pl + strokeP(seam, '#3a3028', 1.6, ' opacity="0.8"') + strokeP(grain, '#5a4e3c', 1.1, ' opacity="0.45"') + `<g fill="#4a4034" opacity="0.55">${nails}</g>`;
  let hl = ''; for (const [y0] of rows) hl += `M0 ${y0 + 0.8}H960`;
  o += strokeP(hl, '#d8c494', 1, ' opacity="0.4"');
  return svg(o, defs);
}
function groundBelfry() {
  const r = rng(91);
  let { defs, o } = groundBase({ top: '#d8d4ee', mid: '#5a5278', bot: '#3a3458', lip: '#f4f2ff', line: '#6a6298' });
  // a thin snow layer face 495–500 then stone blocks below
  o += rect(0, 495.5, W, 5, '#cdc8e6');
  let st = '';
  for (const [y0, y1, off] of [[503, 520, 0], [522, 541, 40]]) for (let x = -off; x < W; x += 80) st += rect(x + 1.5, y0, 77, y1 - y0, ['#544c74', '#4e4670', '#58507a'][Math.floor(r() * 3)], ' rx="2"');
  o += rect(0, 500, W, 40, '#2e2848') + st;
  // snow pillows on the block tops (soft bumps, below 500)
  let sn = ''; for (let x = 0; x < W; x += 26 + r() * 20) sn += ell(x, 503 + r() * 1.5, 14 + r() * 10, 3.2, '#dcd8f2');
  o += sn;
  o += strokeP('M0 523H960', '#d0cce8', 1.6, ' opacity="0.35"');
  // sparkles in the snow
  let tw = ''; for (let i = 0; i < 18; i++) tw += twinkle(10 + r() * 940, 502 + r() * 34, 1.6 + r() * 2, 0.2);
  o += pth(tw, '#ffffff', ' opacity="0.8"');
  return svg(o, defs);
}

// =====================================================================================
// PARTICLES (32x32 centred, soft transparent edges)
// =====================================================================================
const P = {};
const ps = (body, defs = '') => svg(body, defs, 32, 32);
P.sparkle = ps(circ(16, 16, 12, 'url(#g)') + pth(twinkle(16, 16, 13, 0.14), '#ffe6a0') + pth(twinkle(16, 16, 7.5, 0.18), '#fffbe8'), rad('g', [[0, '#ffe8a8', 0.6], [1, '#ffe8a8', 0]]));
P.twinkle = ps(circ(16, 16, 9, 'url(#g)') + pth(twinkle(16, 16, 10, 0.12), '#f4f0ff') + pth(twinkle(16, 16, 5, 0.2), '#ffffff', ' transform="rotate(45 16 16)" opacity="0.8"'), rad('g', [[0, '#e8e4ff', 0.55], [1, '#e8e4ff', 0]]));
P.dust = ps(circ(13, 18, 8, 'url(#g)') + circ(19, 15, 9, 'url(#g)') + circ(17, 20, 7, 'url(#g)'), rad('g', [[0, '#cbbca6', 0.75], [0.6, '#cbbca6', 0.35], [1, '#cbbca6', 0]]));
P.droplet = ps(circ(16, 16, 7, 'url(#g)', ' stroke="#ffffff" stroke-width="1.6" stroke-opacity="0.9"') + strokeP('M11.5 14A5 5 0 0 1 15 10.6', '#ffffff', 1.8), rad('g', [[0, '#ffffff', 0.05], [0.7, '#bfe8ff', 0.25], [0.9, '#ffb8e4', 0.55], [1, '#fff0a0', 0.7]]));
P.mote = ps(circ(16, 16, 11, 'url(#g)') + circ(16, 16, 2.6, '#fff4d0'), rad('g', [[0, '#ffe0a0', 0.85], [0.35, '#ffcf80', 0.4], [1, '#ffcf80', 0]]));
P.shoot = ps(pth('M2 15L23 14.2L23 17.8L2 17Z', 'url(#t)') + circ(24, 16, 5, 'url(#g)') + pth(twinkle(24, 16, 5.5, 0.2), '#ffffff'), linU('t', [[0, '#fff6d8', 0], [1, '#fff6d8', 0.9]], 2, 0, 23, 0) + rad('g', [[0, '#fff2c8', 0.8], [1, '#fff2c8', 0]]));
P.spark = ps(circ(16, 16, 9, 'url(#g)') + pth('M16 4Q17.2 14.8 28 16Q17.2 17.2 16 28Q14.8 17.2 4 16Q14.8 14.8 16 4Z', '#ff5a4a') + pth(twinkle(16, 16, 6, 0.22), '#ffffff'), rad('g', [[0, '#ff8a7a', 0.6], [1, '#ff8a7a', 0]]));
P.star = ps(pth(star5(16, 16.5, 13, 6), '#ffd84a', ' stroke="#b07a10" stroke-width="2.2" stroke-linejoin="round"') + strokeP('M11.5 13.5L14 11', '#fff6c8', 2));
P.crumb = ps(pth('M16 6Q23 9 22 18Q20 26 16 27Q12 26 10 18Q9 9 16 6Z', '#f4e6c4', ' stroke="#a88a5a" stroke-width="1.8"') + strokeP('M16 9Q18 17 16 24', '#d8c49a', 1.4) + strokeP('M13 11Q12 15 12.6 18', '#ffffff', 1.4, ' opacity="0.8"'));
{ let d = ''; for (let i = 0; i < 6; i++) { const a = i * TAU / 6 - Math.PI / 2, c = Math.cos(a), s = Math.sin(a); d += `M16 16L${f(16 + c * 12)} ${f(16 + s * 12)}`; for (const [t, L] of [[0.5, 4], [0.78, 3]]) { const bx = 16 + c * 12 * t, by = 16 + s * 12 * t; for (const sg of [-1, 1]) { const b2 = a + sg * 0.75; d += `M${f(bx)} ${f(by)}L${f(bx + Math.cos(b2) * L)} ${f(by + Math.sin(b2) * L)}`; } } }
  P.flake = ps(strokeP(d, '#a8b4e0', 3.6, ' opacity="0.5"') + strokeP(d, '#ffffff', 1.8) + circ(16, 16, 2.2, '#ffffff')); }
P.leaf = ps(`<g transform="rotate(-30 16 16)">` + pth('M16 3Q22 8 21.5 16Q21 23 16.5 28Q10.5 24 10.5 16Q10.5 8 16 3Z', '#ecebf2', ' stroke="#9a98ac" stroke-width="1.5"') +
  pth('M13 12l-2.5 1.5M13 17l-2.5 1.5', 'none', ' stroke="#9a98ac" stroke-width="1.2"') + strokeP('M16 4Q16.6 16 16.5 30', '#b8b4c8', 1.4) + strokeP('M19 10Q20 15 19 20', '#ffffff', 1.4, ' opacity="0.9"') + '</g>');
{ const r = rng(7); let tuft = '';
  // a soft round dust bunny: overlapping fuzzy blobs + a few tiny curly tufts on the rim (no radiating lines)
  for (let i = 0; i < 9; i++) { const a = i * TAU / 9 + r() * 0.3, R = 7.5 + r() * 1.5, x = 16 + Math.cos(a) * R, y = 16.5 + Math.sin(a) * R * 0.85; tuft += `M${f(x)} ${f(y)}q${f(Math.cos(a + 1.2) * 2.2)} ${f(Math.sin(a + 1.2) * 2.2)} ${f(Math.cos(a) * 2.4)} ${f(Math.sin(a) * 2.4)}`; }
  P.fluff = ps(ell(16, 16.5, 13, 11.5, 'url(#g)') + circ(12, 17, 5.5, 'url(#h)') + circ(19.5, 15, 6, 'url(#h)') + circ(16, 19.5, 5.5, 'url(#h)') + circ(15, 13.5, 4.5, 'url(#h)') +
    strokeP(tuft, '#efe6da', 1, ' opacity="0.55"') + circ(13.5, 13.5, 1.8, '#ffffff', ' opacity="0.6"'),
    rad('g', [[0, '#eee4d6', 0.55], [0.7, '#eee4d6', 0.22], [1, '#eee4d6', 0]]) + rad('h', [[0, '#f6efe4', 0.9], [0.6, '#e6dccc', 0.6], [1, '#e6dccc', 0]])); }
P.bird = ps(
  pth('M13 17Q8 6 2 8Q5 11 4 14Q7 13 8 16Q10 15 13 19Z', '#6a4a8a', ' stroke="#3a2450" stroke-width="1.5" stroke-linejoin="round"') +
  pth('M19 17Q24 6 30 8Q27 11 28 14Q25 13 24 16Q22 15 19 19Z', '#6a4a8a', ' stroke="#3a2450" stroke-width="1.5" stroke-linejoin="round"') +
  pth('M11.5 12.5l1 -4l2.6 3ZM20.5 12.5l-1 -4l-2.6 3Z', '#6a4a8a', ' stroke="#3a2450" stroke-width="1.2" stroke-linejoin="round"') +
  circ(16, 17, 6.2, '#6a4a8a', ' stroke="#3a2450" stroke-width="1.6"') + ell(17.6, 17.6, 3.9, 3.4, '#f6e2c4') +
  circ(16.4, 17, 0.9, '#2a1a30') + circ(19.2, 17, 0.9, '#2a1a30') + ell(15.6, 19, 1, 0.6, '#f0a0a8', ' opacity="0.8"') + strokeP('M17.2 19q0.8 0.7 1.6 0', '#2a1a30', 0.7));
P.drip = ps(pth(flameP(16, 20, 1.15).replace(/^M/, 'M'), '#9ad4e8', ' stroke="#4a7c94" stroke-width="1.4" transform="rotate(0 16 16)"') + strokeP('M13.5 17Q13.5 14 15 12.5', '#ffffff', 1.4, ' opacity="0.85"'));
const PARTICLES = Object.keys(P);

// =====================================================================================
// WRITE
// =====================================================================================
const files = {
  'zones/cellar/sky.svg': skyCellar(), 'zones/cellar/far.svg': farCellar(), 'zones/cellar/haze.svg': hazeCellar(), 'zones/cellar/ground.svg': groundCellar(),
  'zones/banquet/sky.svg': skyBanquet(), 'zones/banquet/far.svg': farBanquet(), 'zones/banquet/haze.svg': hazeBanquet(), 'zones/banquet/ground.svg': groundBanquet(),
  'zones/clock/sky.svg': skyClock(), 'zones/clock/far.svg': farClock(), 'zones/clock/haze.svg': hazeClock(), 'zones/clock/ground.svg': groundClock(),
  'zones/belfry/sky.svg': skyBelfry(), 'zones/belfry/far.svg': farBelfry(), 'zones/belfry/haze.svg': hazeBelfry(), 'zones/belfry/ground.svg': groundBelfry(),
  'zones/palette.json': JSON.stringify(PALETTE, null, 2) + '\n'
};
for (const k of PARTICLES) files['particles/' + k + '.svg'] = P[k];
let bad = 0;
for (const [rel, data] of Object.entries(files)) {
  if (rel.endsWith('.svg') && /<text|<image|<script|<foreignObject|href=|@import|url\((?!#)/i.test(data)) { console.error('FORBIDDEN content in', rel); bad++; }
  if (rel.endsWith('.svg') && data.length > 40 * 1024) { console.error('TOO BIG', rel, data.length); bad++; }
  const p = path.join(OUT, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, data);
  console.log(rel.padEnd(28), (data.length / 1024).toFixed(1) + ' KB');
}
const pdir = path.join(OUT, 'particles');
for (const fn of fs.readdirSync(pdir)) if (fn.endsWith('.svg') && !PARTICLES.includes(fn.slice(0, -4))) { fs.unlinkSync(path.join(pdir, fn)); console.log('removed particles/' + fn); }
if (bad) process.exit(1);
