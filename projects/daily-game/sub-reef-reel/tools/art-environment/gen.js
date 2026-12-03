// Bloop's Reef Reel: environment art generator — the four floors of the Reef Tower + hatch ends + particles.
// Writes original, hand-authored SVGs (seeded, deterministic). No <text>, fonts, scripts, <image> or external refs.
// Usage: node gen.js [assetsDir]
// Contract: docs/DESIGN.md §2, §3, §4.2, §4.3.
//  - levels/<lvl>/sky.svg    960x200 opaque, tiles in x. The floor's back wall (rooftop: open bright water + surface);
//                            a back-floor strip from ≈ y152 down (only seen in the hatch / behind the far props).
//  - levels/<lvl>/far.svg    960x200 transparent, tiles in x. Props standing on the back floor, bottom ≈ y165.
//  - levels/<lvl>/dock.svg   960x80  transparent above y4; coral-stone balcony top at y10 (= SURFACE_Y), carved front
//                            to ≈ y48, posts every 160 px (x = 80 + 160k) down to ≈ y65.
//  - levels/<lvl>/water.svg  960x400 opaque, soft only (stretched).
//  - levels/<lvl>/reef.svg   960x320 transparent, garden bed top ≈ y286 (= FLOOR_Y), x 320–640 kept ≤ 60 px tall.
//  - dock_gap.svg 96x80 (gap x 16..80, svg y10 = SURFACE_Y), particles/*.svg 32x32.
// Tileability: every edge-crossing shape is emitted again at ±960 (wrap); every wavy edge is a sum of sines with whole
// periods over 960 px (prof), so the first and last sample are identical. Repeating patterns use periods dividing 960.
// Colour rule: saturated pink / mint / purple / orange / gold are the shells' and the pufferfish's colours. They may
// appear on the walls above the balcony, but under water everything is muted toward the water colour, and the calm
// play column (reef x 320–640) holds only sand, pebbles, low blue-teal sea grass and pale sand dollars.
const fs = require('fs');
const path = require('path');
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../game/assets/default'));
const W = 960;
const f = n => (Math.round(n * 10) / 10).toString();

// ---------- helpers ----------
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const svg = (w, h, body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const toHex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = hex(a), B = hex(b); return toHex(A.map((v, i) => v + (B[i] - v) * t)); };
const dark = (c, t = 0.42) => mix(c, '#14263a', t);   // outline / shade: a deep sea-navy tone of the fill, never black
const lite = (c, t = 0.35) => mix(c, '#ffffff', t);
const OL = (c, w = 3) => ` stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
const circ = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${extra}/>`;
const ell = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${extra}/>`;
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}"${extra}/>`;
const pth = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const stk = (d, col, w, extra = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const stops = s => s.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a !== undefined ? ` stop-opacity="${a}"` : ''}/>`).join('');
const rad = (id, s, extra = '') => `<radialGradient id="${id}"${extra}>${stops(s)}</radialGradient>`;
const lin = (id, s, x1 = 0, y1 = 0, x2 = 0, y2 = 1, extra = '') => `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"${extra}>${stops(s)}</linearGradient>`;
const star5 = (cx, cy, R, r, rot = -90) => { let d = ''; for (let i = 0; i < 10; i++) { const a = (rot + i * 36) * Math.PI / 180, q = i % 2 ? r : R; d += (i ? 'L' : 'M') + f(cx + Math.cos(a) * q) + ' ' + f(cy + Math.sin(a) * q); } return d + 'Z'; };
const twinkle = (cx, cy, R, k = 0.22) => { // 4-point concave sparkle
  let d = '';
  for (let i = 0; i < 4; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 2, b = a + Math.PI / 2;
    const x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R, nx = cx + Math.cos(b) * R, ny = cy + Math.sin(b) * R;
    const m = a + Math.PI / 4, qx = cx + Math.cos(m) * R * k, qy = cy + Math.sin(m) * R * k;
    d += (i ? '' : `M${f(x)} ${f(y)}`) + `Q${f(qx)} ${f(qy)} ${f(nx)} ${f(ny)}`;
  }
  return d + 'Z';
};
// emit fn(X) for every horizontal copy (x, x±960) whose [X-rr, X+rr] touches the tile
const wrap = (x, rr, fn) => [-W, 0, W].map(dx => x + dx).filter(X => X + rr > 0 && X - rr < W).map(fn).join('');
// periodic profile: base + Σ a·sin(2π k x / 960 + p)  (k integer => seamless)
const prof = (base, terms) => x => base + terms.reduce((s, [a, k, p]) => s + a * Math.sin(2 * Math.PI * k * x / W + p), 0);
const profPath = (fy, yBottom, step = 6, x0 = 0, x1 = W) => { let d = `M${x0} ${yBottom}`; for (let x = x0; x <= x1 + 0.01; x += step) d += `L${f(x)} ${f(fy(x))}`; return d + `L${x1} ${yBottom}Z`; };
const profLine = (fy, step = 6, x0 = 0, x1 = W) => { let d = ''; for (let x = x0; x <= x1 + 0.01; x += step) d += (d ? 'L' : 'M') + f(x) + ' ' + f(fy(x)); return d; };
const poly = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z';
const write = (rel, s) => { const p = path.join(OUT, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };
const tr = (x, y, body, extra = '') => `<g transform="translate(${f(x)} ${f(y)})${extra}">${body}</g>`;
let UID = 0; const uid = p => p + (++UID);

// =====================================================================================
// PALETTES (one per floor of the Reef Tower)
// =====================================================================================
const PAL = {
  cellar: { // warm sandy stone, dim lantern light
    wall: [['0', '#d9b680'], ['0.55', '#c99f68'], ['1', '#b08552']], block: '#d6b47e', mortar: '#9c7446',
    floor: '#a87c4c', floorL: '#c49865', window: ['#2f7b84', '#173f4e'],
    stone: '#e4c48c', stoneD: '#b08552', stoneL: '#f5e3b8', tuft: '#e08a6a', barn: '#f3ead6',
    water: ['#5fb3b0', '#1f5566'], sand: '#d9c08e', sandSh: '#b39a6c', under: 0.38,
  },
  lobby: { // teal-green coral hall with kelp curtains
    wall: [['0', '#4fae8e'], ['0.6', '#3c977a'], ['1', '#2e8069']], trim: '#cdeccb', panel: '#368a70',
    floor: '#2a6f5c', floorL: '#5cae8c', window: ['#2d8a9a', '#16505e'], kelp: '#5aa83f',
    stone: '#8fcfa2', stoneD: '#4d9474', stoneL: '#d2f0d4', tuft: '#f0b36a', barn: '#eef7e6',
    water: ['#6fd0bf', '#1d6b78'], sand: '#cfd3a4', sandSh: '#a2a97c', under: 0.38,
  },
  library: { // indigo-violet, coral shelves of shell books, bubble lamps
    wall: [['0', '#5d52ad'], ['0.6', '#4a4093'], ['1', '#3a3278']], shelf: '#e0897c', shelfD: '#a8566a',
    floor: '#30295f', floorL: '#5a4f9c', lamp: '#ffe6a3',
    stone: '#b3a6e6', stoneD: '#6e5fae', stoneL: '#e2dbfa', tuft: '#ff9fb8', barn: '#f1edff',
    water: ['#5b8fc4', '#1d2f6b'], sand: '#a7aacd', sandSh: '#7d80ac', under: 0.42,
  },
  rooftop: { // the top of the tower: open bright water and the sea surface shimmering above
    sky: [['0', '#f4ffff'], ['0.12', '#c9f7fb'], ['0.5', '#9fe6f0'], ['1', '#86d9e8']],
    floor: '#f0c9a6', floorL: '#ffe7cf',
    stone: '#ffd9bd', stoneD: '#d49a7c', stoneL: '#fff2e4', tuft: '#ff8f7a', barn: '#ffffff',
    water: ['#8be6e6', '#2a8fb0'], sand: '#f3e5c0', sandSh: '#d2c093', under: 0.2,
  },
};
const LVLS = Object.keys(PAL);

// =====================================================================================
// SKY 960x200 (opaque, tileable) — back wall of each floor
// =====================================================================================
function backFloor(P, top = 152) { // the strip of back floor under the props (mostly hidden behind the balcony)
  const fy = prof(top, [[0.8, 3, 0.4], [0.4, 8, 1.2]]);
  return pth(profPath(fy, 200), P.floor) + stk(profLine(fy, 6), P.floorL, 2.4, ' opacity="0.9"')
    + stk(profLine(x => fy(x) + 4, 6), dark(P.floor, 0.2), 2, ' opacity="0.45"');
}
function porthole(x, y, R, P, r) {
  const id = uid('pw'), cid = uid('pc');
  const defs = lin(id, [['0', P.window[0]], ['1', P.window[1]]]) + `<clipPath id="${cid}">${circ(x, y, R, "#fff")}</clipPath>`;
  let o = circ(x, y, R + 9, '#000000', ' opacity="0.12"') // soft inset shadow on the wall
    + circ(x, y, R + 7, '#c79a52', OL('#7d5a2c', 3)) + circ(x, y, R + 2.5, '#e5bf74');
  o += circ(x, y, R, `url(#${id})`, OL('#7d5a2c', 2));
  let inner = '';
  // a tiny distant fish silhouette and bubbles behind the glass
  inner += ell(x - R * 0.2, y + R * 0.25, R * 0.28, R * 0.13, '#5fb3b0', ' opacity="0.55"') + pth(`M${f(x - R * 0.46)} ${f(y + R * 0.25)}l${f(-R * 0.16)} ${f(-R * 0.12)}v${f(R * 0.24)}Z`, '#5fb3b0', ' opacity="0.55"');
  for (let i = 0; i < 3; i++) inner += circ(x + R * (0.25 + 0.12 * i), y + R * (0.4 - 0.32 * i), R * (0.05 + 0.02 * i), 'none', OL('#bdf2f0', 1.2) + ' opacity="0.8"');
  o += `<g clip-path="url(#${cid})">${inner}</g>`;
  o += stk(`M${f(x - R * 0.7)} ${f(y - R * 0.15)}A${f(R * 0.72)} ${f(R * 0.72)} 0 0 1 ${f(x - R * 0.1)} ${f(y - R * 0.72)}`, '#ffffff', 3, ' opacity="0.55"');
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.39; o += circ(x + Math.cos(a) * (R + 4.6), y + Math.sin(a) * (R + 4.6), 1.6, '#8a6430'); }
  return { defs, body: o };
}
function lantern(x, top, len, P) {
  const y = top + len;
  let o = circ(x, y + 12, 46, 'url(#lg)');
  o += stk(`M${x} ${top}V${y - 4}`, '#6e4e2a', 1.6) + stk(`M${x} ${top}V${y - 4}`, '#b08a52', 1, ' stroke-dasharray="2 2"');
  o += pth(`M${x - 9} ${y + 2}L${x - 5} ${y - 4}H${x + 5}L${x + 9} ${y + 2}Z`, '#8a6334', OL('#5a3d1c', 1.6));
  o += rect(x - 9, y + 2, 18, 20, '#ffd98a', OL('#8a6334', 2) + ' rx="5"') + rect(x - 5, y + 5, 10, 14, '#fff3c4', ' rx="4"');
  o += stk(`M${x} ${y + 2}V${y + 22}M${x - 9} ${y + 12}H${x + 9}`, '#8a6334', 1.4, ' opacity="0.7"');
  o += rect(x - 10, y + 21, 20, 4, '#8a6334', OL('#5a3d1c', 1.4) + ' rx="2"');
  o += ell(x - 4, y + 8, 1.6, 3, '#ffffff', ' opacity="0.8"');
  return o;
}
function archPath(x, top, w, h) { const r = w / 2; return `M${f(x - r)} ${f(top + h)}V${f(top + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + r)} ${f(top + r)}V${f(top + h)}Z`; }
function residentFish(x, y, s, body, fin, flip) { // a round friendly fish face peeking in from the window side
  const k = flip ? -1 : 1;
  let o = `<g transform="translate(${f(x)} ${f(y)}) scale(${f(k * s)} ${f(s)})">`;
  o += pth('M-30 0Q-38 -12 -46 -10Q-40 0 -46 10Q-38 12 -30 0Z', fin, OL(dark(fin, 0.4), 2));
  o += ell(0, 0, 32, 22, body, OL(dark(body, 0.4), 2.4));
  o += pth('M-2 -21Q8 -32 18 -19Z', fin, OL(dark(fin, 0.4), 2));
  o += ell(-6, 8, 18, 8, lite(body, 0.35), ' opacity="0.7"');
  o += circ(14, -4, 7, '#ffffff', OL(dark(body, 0.5), 1.6)) + circ(15.5, -3.5, 4, '#1d2a3a') + circ(17, -5.5, 1.5, '#ffffff');
  o += stk('M22 7Q26 10 29 6', dark(body, 0.5), 1.8);
  o += ell(4, 2, 4, 2.4, '#ff9fae', ' opacity="0.5"');
  return o + '</g>';
}
function kelpCurtain(x, top, h, side, P, r) { // hanging kelp ribbons gathered at the bottom with a tie-back
  const c = P.kelp, cd = dark(c, 0.35);
  let o = '';
  for (let i = 0; i < 3; i++) {
    const x0 = x + side * i * 7, sw = 5 + i * 2, tie = top + h * 0.62;
    let L = `M${f(x0 - 5)} ${top}`, R = `L${f(x0 + 5)} ${top}`;
    const pts = []; for (let t = 0; t <= 1.001; t += 0.1) { const yy = top + t * h, pinch = Math.abs(yy - tie) < h * 0.08 ? 0.35 : 1, w = (5 + 2 * Math.sin(t * 9 + i)) * pinch, cx = x0 + Math.sin(t * 6 + i * 1.7) * sw * (yy < tie ? t : 1 - t) - side * (yy > tie ? 0 : (yy - top) / (tie - top)) * 0; pts.push([cx, yy, w]); }
    L = 'M' + pts.map(p => f(p[0] - p[2]) + ' ' + f(p[1])).join('L'); R = pts.slice().reverse().map(p => 'L' + f(p[0] + p[2]) + ' ' + f(p[1])).join('');
    o += pth(L + R + 'Z', i === 1 ? lite(c, 0.12) : c, OL(cd, 1.8));
    o += stk('M' + pts.map(p => f(p[0]) + ' ' + f(p[1] + 2)).join('L'), lite(c, 0.4), 1.2, ' opacity="0.7"');
  }
  o += ell(x + side * 7, top + h * 0.62, 12, 4, '#e8c66a', OL('#a8873a', 1.6)); // shell tie-back
  return o;
}
function shellBook(x, base, w, h, c, r) {
  let o = rect(x, base - h, w, h, c, OL(dark(c, 0.4), 1.6) + ' rx="2"');
  o += rect(x + 1.5, base - h + 4, w - 3, 2, lite(c, 0.5), ' opacity="0.8"') + rect(x + 1.5, base - 7, w - 3, 2, lite(c, 0.5), ' opacity="0.8"');
  // a tiny shell emblem on the spine
  const cy = base - h / 2, s = Math.min(w * 0.32, 4);
  o += pth(`M${f(x + w / 2 - s)} ${f(cy + s * 0.6)}Q${f(x + w / 2)} ${f(cy - s * 1.6)} ${f(x + w / 2 + s)} ${f(cy + s * 0.6)}Z`, lite(c, 0.65));
  o += rect(x + w - 3, base - h + 1, 2, h - 2, dark(c, 0.15), ' opacity="0.45"');
  return o;
}
function bubbleLamp(x, top, len, R) {
  const y = top + len;
  return circ(x, y, R * 3.2, 'url(#blg)')
    + stk(`M${x} ${top}V${f(y - R)}`, '#c7b8ff', 1.4, ' opacity="0.8"')
    + circ(x, y, R, '#fff2c4', ' fill-opacity="0.55"' + OL('#fff7da', 2))
    + circ(x, y + R * 0.1, R * 0.55, '#ffe08a', ' opacity="0.9"') + circ(x, y + R * 0.1, R * 0.3, '#fffbe8')
    + pth(`M${f(x - R * 0.7)} ${f(y - R * 0.1)}A${f(R * 0.72)} ${f(R * 0.72)} 0 0 1 ${f(x - R * 0.1)} ${f(y - R * 0.7)}`, 'none', OL('#ffffff', 2.2) + ' opacity="0.9"')
    + rect(x - R * 0.35, y - R - 3, R * 0.7, 4, '#d39a6a', OL('#8a5a3a', 1.2) + ' rx="1.5"');
}
function sky(L) {
  const P = PAL[L], li = LVLS.indexOf(L), r = rng(11 + li * 97);
  let defs = '', b = '';
  if (L === 'cellar') {
    defs += lin('wl', P.wall) + rad('lg', [['0', '#ffe2a0', 0.55], ['0.4', '#ffcf7a', 0.2], ['1', '#ffcf7a', 0]]);
    b += rect(0, 0, W, 200, 'url(#wl)');
    // sandstone blocks: rows of 30 px, 96 px long, every other row offset half a block (period 960)
    for (let j = 0; j < 6; j++) {
      const y0 = j * 30 - 8, off = (j % 2) * 48;
      for (let k = 0; k <= 10; k++) {
        const x = k * 96 + off - 48, t = (r() - 0.5) * 0.16, c = t > 0 ? lite(P.block, t) : dark(P.block, -t);
        if (x + 96 < 0 || x > W) continue;
        b += wrap(x + 48, 50, X => rect(X - 46, y0 + 2, 92, 26, c, OL(P.mortar, 1.6) + ' rx="7" opacity="0.95"') + rect(X - 40, y0 + 5, 60, 3, '#fff3d6', ' rx="1.5" opacity="0.35"'));
      }
    }
    // a few sand dribbles and pits on the blocks
    for (let i = 0; i < 40; i++) { const x = r() * W, y = 6 + r() * 140, rr = 1 + r() * 1.4; b += wrap(x, 3, X => circ(X, y, rr, P.mortar, ' opacity="0.35"')); }
    for (const x of [130, 450, 770]) { const pw = porthole(x, 76, 30, P, r); defs += pw.defs; b += pw.body; }
    for (const [x, len] of [[290, 18], [610, 30], [930, 22]]) b += wrap(x, 50, X => lantern(X, 0, len, P));
    b += backFloor(P);
  } else if (L === 'lobby') {
    defs += lin('wl', P.wall) + rad('wg', [['0', '#c8fff0', 0.25], ['1', '#c8fff0', 0]]);
    b += rect(0, 0, W, 200, 'url(#wl)');
    // wall panels (period 80) and a scalloped cornice
    for (let x = 0; x < W; x += 80) b += rect(x + 6, 24, 68, 118, P.panel, ' rx="10" opacity="0.45"') + stk(`M${x + 10} 30V136`, lite(P.wall[0][1], 0.3), 1.4, ' opacity="0.35"');
    b += rect(0, 0, W, 16, dark(P.wall[2][1], 0.2));
    for (let x = 0; x < W; x += 24) b += pth(`M${x} 14Q${x + 12} 32 ${x + 24} 14Z`, P.trim, OL(dark(P.trim, 0.45), 1.4)) + stk(`M${x + 12} 16V24`, dark(P.trim, 0.3), 1, ' opacity="0.6"');
    b += rect(0, 13, W, 3, P.trim);
    // arched windows with fish residents peeking in, kelp curtains either side
    const wins = [[160, 0], [480, 1], [800, 2]];
    const fishCols = [['#7cc0f0', '#4f8fd0'], ['#f6d36a', '#e7a54a'], ['#ffb08a', '#e7805e']];
    for (const [x, k] of wins) {
      const id = uid('wg'), cid = uid('wc'), top = 36, w = 84, h = 104;
      defs += lin(id, [['0', P.window[0]], ['1', P.window[1]]]) + `<clipPath id="${cid}"><path d="${archPath(x, top, w, h)}"/></clipPath>`;
      let o = circ(x, top + 50, 80, 'url(#wg)');
      o += pth(archPath(x, top - 6, w + 12, h + 8), P.trim, OL(dark(P.trim, 0.45), 2.4));
      o += pth(archPath(x, top, w, h), `url(#${id})`, OL(dark(P.window[1], 0.2), 2));
      let inner = '';
      for (let i = 0; i < 4; i++) inner += circ(x - 20 + i * 14, top + 90 - i * 18, 2 + i % 2, 'none', OL('#bff4ee', 1.2) + ' opacity="0.7"');
      inner += pth(`M${x - 50} ${top + h}Q${x - 20} ${top + 80} ${x + 10} ${top + 96}Q${x + 30} ${top + 84} ${x + 50} ${top + h}Z`, '#1d5c58', ' opacity="0.6"');
      const [bc, fc] = fishCols[k];
      inner += residentFish(x + (k % 2 ? -36 : 36), top + 46 + k * 8, 0.78, bc, fc, k % 2 === 0);
      o += `<g clip-path="url(#${cid})">${inner}</g>`;
      o += stk(`M${x} ${top}V${top + h}M${x - w / 2} ${top + 58}H${x + w / 2}`, P.trim, 3, ' opacity="0.85"');
      o += stk(`M${x - 30} ${top + 50}Q${x - 28} ${top + 22} ${x - 10} ${top + 12}`, '#ffffff', 3, ' opacity="0.4"');
      o += rect(x - w / 2 - 10, top + h, w + 20, 8, P.trim, OL(dark(P.trim, 0.45), 2) + ' rx="3"');
      o += kelpCurtain(x - w / 2 - 6, 16, 120, 1, P, r) + kelpCurtain(x + w / 2 + 6, 16, 120, -1, P, r);
      b += wrap(x, 80, X => tr(X - x, 0, o));
    }
    // little starfish wall decorations between windows
    for (const x of [0, 320, 640]) b += wrap(x, 14, X => pth(star5(X, 58, 11, 5), '#f2a86a', OL('#b5683a', 1.8)) + circ(X - 2, 55, 1.6, '#ffe0c0'));
    b += backFloor(P);
    // tiled floor dots (period 40)
    for (let x = 0; x < W; x += 40) b += ell(x + 20, 168, 12, 3, P.floorL, ' opacity="0.35"');
  } else if (L === 'library') {
    defs += lin('wl', P.wall) + rad('blg', [['0', '#ffe9a8', 0.5], ['0.35', '#ffd88a', 0.18], ['1', '#ffd88a', 0]]);
    b += rect(0, 0, W, 200, 'url(#wl)');
    // faint wallpaper of tiny bubbles (period 48)
    for (let x = 0; x < W; x += 48) for (let y = 12; y < 150; y += 36) b += circ(x + ((y / 36) % 2) * 24 + 12, y, 2.2, 'none', OL('#8f86d8', 1) + ' opacity="0.45"');
    // three coral bookshelf units
    const BC = ['#f2a07a', '#6fc6c0', '#f4d58a', '#9fb4f2', '#f0f0e0', '#e88fa6', '#9fd98a', '#c8a2e8'];
    for (const cx of [160, 480, 800]) {
      const w = 236, x0 = cx - w / 2;
      let o = rect(x0 - 4, 14, w + 8, 140, dark(P.wall[2][1], 0.25), ' rx="14" opacity="0.6"');
      // coral frame: knobbly sides and top
      o += rect(x0 - 8, 10, 14, 146, P.shelf, OL(P.shelfD, 2.4) + ' rx="7"') + rect(x0 + w - 6, 10, 14, 146, P.shelf, OL(P.shelfD, 2.4) + ' rx="7"');
      const topD = `M${x0 - 10} 22` + Array.from({ length: 12 }, (_, i) => `Q${f(x0 - 10 + (i + 0.5) * (w + 20) / 12)} ${i % 2 ? 4 : 8} ${f(x0 - 10 + (i + 1) * (w + 20) / 12)} 16`).join('') + `V24H${x0 - 10}Z`;
      o += pth(topD, P.shelf, OL(P.shelfD, 2.4));
      for (const [sx, sy] of [[x0 - 2, 40], [x0 + w, 70], [x0 - 2, 110], [x0 + w, 132]]) o += circ(sx, sy, 2.4, lite(P.shelf, 0.4));
      for (const sy of [56, 100, 144]) {
        // books on this shelf
        let x = x0 + 10;
        while (x < x0 + w - 14) {
          const bw = 8 + Math.floor(r() * 6), bh = 22 + r() * 14, c = BC[Math.floor(r() * BC.length)];
          if (r() < 0.1 && x < x0 + w - 40) { // a real spiral shell lying on the shelf
            o += pth(`M${f(x)} ${sy - 2}Q${f(x + 6)} ${sy - 16} ${f(x + 22)} ${sy - 9}Q${f(x + 26)} ${sy - 3} ${f(x + 20)} ${sy - 2}Z`, '#f6e6cc', OL('#b8956a', 1.4)) + stk(`M${f(x + 8)} ${sy - 4}Q${f(x + 12)} ${sy - 12} ${f(x + 18)} ${sy - 6}`, '#d3b48a', 1.2);
            x += 28; continue;
          }
          if (r() < 0.12) { o += `<g transform="rotate(14 ${f(x + bw)} ${sy - 1})">${shellBook(x, sy - 1, bw, bh, c, r)}</g>`; x += bw + 10; continue; }
          o += shellBook(x, sy - 1, bw, bh, c, r); x += bw + 1;
        }
        o += rect(x0, sy - 2, w, 7, P.shelf, OL(P.shelfD, 2) + ' rx="3"') + rect(x0 + 4, sy - 1, w - 8, 1.6, lite(P.shelf, 0.45), ' opacity="0.8"');
      }
      b += wrap(cx, w / 2 + 12, X => tr(X - cx, 0, o));
    }
    for (const [x, len, R] of [[320, 36, 13], [640, 56, 11], [0, 46, 14]]) b += wrap(x, 50, X => bubbleLamp(X, 0, len, R));
    b += backFloor(P);
    for (let x = 0; x < W; x += 60) b += stk(`M${x + 8} 172Q${x + 30} 166 ${x + 52} 172`, P.floorL, 2, ' opacity="0.4"'); // carpet pattern
  } else { // rooftop: open bright water, sea surface shimmering at the top, sun rays
    defs += lin('sk', P.sky) + lin('ry', [['0', '#ffffff', 0.5], ['0.7', '#ffffff', 0.1], ['1', '#ffffff', 0]])
      + rad('sun', [['0', '#ffffff', 0.9], ['0.35', '#fffbe0', 0.45], ['1', '#fffbe0', 0]]);
    b += rect(0, 0, W, 200, 'url(#sk)');
    // the sun's glow seen through the surface
    b += wrap(700, 150, X => ell(X, 8, 150, 70, 'url(#sun)'));
    // sun rays fanning down from the sun spot
    for (const [x, w, dx] of [[560, 34, -90], [640, 50, -40], [700, 28, 10], [760, 46, 60], [850, 30, 120], [120, 40, 40], [300, 30, -20], [30, 26, 70]])
      b += wrap(x, w + Math.abs(dx) + 10, X => pth(`M${X} 0L${X + w} 0L${f(X + w + dx + w * 0.6)} 190L${f(X + dx - w * 0.3)} 190Z`, 'url(#ry)'));
    // surface: a light wavy band at the top with a bright rim and shimmering ripples beneath it
    const s1 = prof(22, [[4, 6, 0.3], [2.5, 11, 1.7], [1.2, 23, 0.9]]);
    { let d = 'M0 0'; for (let x = 0; x <= W; x += 6) d += `L${x} ${f(s1(x))}`; b += pth(d + `L${W} 0Z`, '#f6ffff', ' opacity="0.95"'); }
    b += stk(profLine(s1, 6), '#ffffff', 3);
    b += stk(profLine(x => s1(x) + 6, 6), '#e2fbff', 2, ' opacity="0.8"');
    // shimmer: little bright caustic squiggles under the surface (denser near the top)
    for (let i = 0; i < 70; i++) {
      const x = r() * W, y = 34 + Math.pow(r(), 1.7) * 110, l = 10 + r() * 22 * (1 - y / 200), a = 0.25 + 0.6 * (1 - y / 150);
      b += wrap(x, l + 4, X => stk(`M${f(X - l / 2)} ${f(y)}Q${f(X - l / 4)} ${f(y - 3)} ${f(X)} ${f(y)}T${f(X + l / 2)} ${f(y)}`, '#ffffff', 1.8, ` opacity="${f(Math.max(0.15, a))}"`));
    }
    // a distant school of tiny fish (soft blue silhouettes)
    for (const [cx, cy] of [[220, 96], [520, 70]]) for (let i = 0; i < 9; i++) {
      const x = cx + (i % 3) * 16 + Math.floor(i / 3) * 8, y = cy + Math.floor(i / 3) * 9 + (i % 3) * 2;
      b += wrap(x, 8, X => ell(X, y, 5, 2.4, '#5fb6cf', ' opacity="0.45"') + pth(`M${f(X - 5)} ${f(y)}l-3.5 -2.5v5Z`, '#5fb6cf', ' opacity="0.45"'));
    }
    // far below: hazy pale coral tower tops
    const hz = prof(140, [[6, 3, 0.8], [3, 7, 2.1], [2, 13, 0.2]]);
    b += pth(profPath(hz, 200), '#a9e3ea', ' opacity="0.8"');
    b += backFloor(P, 154);
    for (let x = 0; x < W; x += 32) b += pth(`M${x} 158Q${x + 16} 150 ${x + 32} 158`, P.floorL, OL(dark(P.floor, 0.25), 1.2) + ' opacity="0.8"'); // scalloped roof tiles
  }
  return svg(W, 200, b, defs);
}

// =====================================================================================
// FAR 960x200 (transparent, tileable): props standing on the back floor, bottom ≈ y165.
// =====================================================================================
const BASE = 165;
const shadow = (x, w) => ell(x, BASE, w, 4, '#14263a', ' opacity="0.22"');
function barrel(x, w, h, c, noShadow) {
  const top = BASE - h, ol = dark(c, 0.45);
  let o = (noShadow ? '' : shadow(x, w * 0.6)) + pth(`M${f(x - w / 2)} ${f(top + 4)}Q${f(x - w / 2 - 5)} ${f(top + h / 2)} ${f(x - w / 2)} ${f(BASE - 2)}H${f(x + w / 2)}Q${f(x + w / 2 + 5)} ${f(top + h / 2)} ${f(x + w / 2)} ${f(top + 4)}Z`, c, OL(ol, 2.4));
  for (let i = 1; i < 4; i++) o += stk(`M${f(x - w / 2 + 3 + i * (w - 6) / 4)} ${f(top + 5)}V${f(BASE - 3)}`, dark(c, 0.2), 1.4, ' opacity="0.6"');
  for (const yy of [top + h * 0.22, top + h * 0.78]) o += stk(`M${f(x - w / 2 - 3)} ${f(yy)}Q${x} ${f(yy + 3)} ${f(x + w / 2 + 3)} ${f(yy)}`, '#8a8f96', 3.4) + stk(`M${f(x - w / 2 - 2)} ${f(yy - 1)}Q${x} ${f(yy + 2)} ${f(x + w / 2 + 2)} ${f(yy - 1)}`, '#c7ccd2', 1.2);
  o += ell(x, top + 4, w / 2, 4, lite(c, 0.25), OL(ol, 2)) + rect(x + w / 2 - 9, top + 8, 4, h - 14, dark(c, 0.15), ' opacity="0.35"');
  o += stk(`M${f(x - w / 2 + 4)} ${f(top + 10)}V${f(BASE - 8)}`, '#ffffff', 1.6, ' opacity="0.35"');
  return o;
}
function anchor(x, h) {
  const top = BASE - h, c = '#7d8a96', ol = dark(c, 0.5);
  let o = shadow(x, 24);
  const d = `M${x} ${top + 14}V${BASE - 6}M${x - 20} ${BASE - 22}Q${x - 18} ${BASE - 4} ${x} ${BASE - 5}Q${x + 18} ${BASE - 4} ${x + 20} ${BASE - 22}M${x - 11} ${top + 22}H${x + 11}`;
  o += stk(d, ol, 9) + stk(d, c, 5.6) + stk(`M${x - 1.5} ${top + 24}V${BASE - 10}`, '#c8d2da', 1.4, ' opacity="0.8"');
  o += pth(`M${x - 24} ${BASE - 26}L${x - 20} ${BASE - 18}L${x - 15} ${BASE - 25}Z`, c, OL(ol, 1.6)) + pth(`M${x + 24} ${BASE - 26}L${x + 20} ${BASE - 18}L${x + 15} ${BASE - 25}Z`, c, OL(ol, 1.6));
  o += circ(x, top + 8, 7, 'none', OL(ol, 5)) + circ(x, top + 8, 7, 'none', OL(c, 2.6));
  // a little barnacle and a sea-grass ribbon on the anchor
  o += circ(x + 5, BASE - 34, 2.4, '#efe4cc', OL('#a8977a', 1)) + stk(`M${x - 4} ${top + 30}q-6 6 -2 12t-3 10`, '#6fa85a', 2.4);
  return o;
}
function ropeCoil(x, w) {
  const c = '#d8b779', ol = dark(c, 0.45);
  let o = shadow(x, w * 0.55);
  for (let i = 0; i < 4; i++) o += ell(x, BASE - 5 - i * 5, w / 2 - i * 2, 6, c, OL(ol, 1.8)) + ell(x, BASE - 5 - i * 5 - 1, w / 2 - i * 2 - 2, 3.2, 'none', OL(lite(c, 0.3), 1) + ' stroke-dasharray="3 3"');
  o += ell(x, BASE - 22, w / 2 - 10, 3, dark(c, 0.35));
  o += stk(`M${f(x + w / 2 - 4)} ${BASE - 8}q10 2 16 -1`, ol, 4.2) + stk(`M${f(x + w / 2 - 4)} ${BASE - 8}q10 2 16 -1`, c, 2.6);
  return o;
}
function crab(x, s, c) { // sleepy crab, eyes closed, snoozing bubbles
  const ol = dark(c, 0.45);
  let o = `<g transform="translate(${f(x)} ${BASE}) scale(${s})">` + ell(0, 0, 26, 4, '#14263a', ' opacity="0.22"');
  for (const k of [-1, 1]) for (let i = 0; i < 3; i++) o += stk(`M${k * (10 + i * 4)} -8l${k * 8} 3l${k * 2} 5`, ol, 3.4) + stk(`M${k * (10 + i * 4)} -8l${k * 8} 3l${k * 2} 5`, c, 1.8);
  o += ell(0, -11, 20, 11, c, OL(ol, 2.4)) + ell(-5, -15, 8, 3, lite(c, 0.4), ' opacity="0.6"');
  for (const k of [-1, 1]) {
    o += stk(`M${k * 16} -12q${k * 8} -2 ${k * 11} -9`, ol, 3.6) + stk(`M${k * 16} -12q${k * 8} -2 ${k * 11} -9`, c, 2);
    o += ell(k * 29, -24, 7, 5, c, OL(ol, 2)) + stk(`M${k * 25} -25l${k * 7} 1`, ol, 1.4);
    o += stk(`M${k * 6} -20V-27`, ol, 3) + circ(k * 6, -28, 3.6, '#fff8ee', OL(ol, 1.4)) + stk(`M${k * 6 - 2.4} -28q2.4 2 4.8 0`, ol, 1.3);
  }
  o += stk('M-4 -8q4 2 8 0', ol, 1.4) + ell(-11, -9, 3, 1.6, '#ff9fae', ' opacity="0.6"') + ell(11, -9, 3, 1.6, '#ff9fae', ' opacity="0.6"');
  for (const [bx, by, br] of [[16, -40, 2.4], [22, -50, 3.2], [30, -62, 4]]) o += circ(bx, by, br, 'none', OL('#e8fbff', 1.3) + ' opacity="0.85"');
  return o + '</g>';
}
function crate(x, w, c) {
  const ol = dark(c, 0.45), top = BASE - w;
  return shadow(x, w * 0.6) + rect(x - w / 2, top, w, w - 2, c, OL(ol, 2.2) + ' rx="3"') + stk(`M${f(x - w / 2 + 3)} ${f(top + 3)}L${f(x + w / 2 - 3)} ${f(BASE - 5)}M${f(x - w / 2)} ${f(top + w / 2)}H${f(x + w / 2)}`, ol, 1.6, ' opacity="0.6"') + rect(x - w / 2 + 3, top + 3, w - 6, 3, lite(c, 0.35), ' opacity="0.7"');
}
function anemonePot(x, s, pot, ten) {
  const ol = dark(pot, 0.45);
  let o = `<g transform="translate(${f(x)} ${BASE}) scale(${s})">` + ell(0, 0, 20, 3.6, '#14263a', ' opacity="0.22"');
  for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + (i - 4) * 0.28, l = 18 + (i % 3) * 5, ex = Math.cos(a) * l, ey = -24 + Math.sin(a) * l; o += stk(`M0 -22Q${f(ex * 0.4 + (i % 2 ? 4 : -4))} ${f(-24 + Math.sin(a) * l * 0.5)} ${f(ex)} ${f(ey)}`, dark(ten, 0.3), 5.4) + stk(`M0 -22Q${f(ex * 0.4 + (i % 2 ? 4 : -4))} ${f(-24 + Math.sin(a) * l * 0.5)} ${f(ex)} ${f(ey)}`, ten, 3.4) + circ(ex, ey, 3, lite(ten, 0.4), OL(dark(ten, 0.3), 1.2)); }
  o += pth('M-16 -24H16L12 -2Q0 2 -12 -2Z', pot, OL(ol, 2.2)) + rect(-18, -28, 36, 7, lite(pot, 0.15), OL(ol, 2) + ' rx="3"') + stk('M-11 -18V-6', '#ffffff', 1.6, ' opacity="0.45"');
  return o + '</g>';
}
function receptionDesk(x) { // a big clam-shell reception desk with a little bell and a shell-lamp
  const c = '#f3dfc0', ol = '#a88a62';
  let o = shadow(x, 70);
  o += pth(`M${x - 66} ${BASE - 2}V${BASE - 34}Q${x} ${BASE - 46} ${x + 66} ${BASE - 34}V${BASE - 2}Z`, c, OL(ol, 2.6));
  for (let i = -5; i <= 5; i++) o += stk(`M${x + i * 11} ${BASE - 4}Q${x + i * 11.6} ${BASE - 24} ${x + i * 12} ${f(BASE - 38 - (5 - Math.abs(i)) * 0.8)}`, '#dcc29a', 2, ' opacity="0.9"');
  o += rect(x - 70, BASE - 44, 140, 8, '#e8b98c', OL(ol, 2.2) + ' rx="4"') + rect(x - 64, BASE - 43, 110, 2, '#fff1dc', ' opacity="0.8"');
  // bell
  o += pth(`M${x + 30} ${BASE - 44}Q${x + 30} ${BASE - 56} ${x + 38} ${BASE - 56}Q${x + 46} ${BASE - 56} ${x + 46} ${BASE - 44}Z`, '#f2c95a', OL('#a8822e', 1.6)) + circ(x + 38, BASE - 58, 2, '#f2c95a', OL('#a8822e', 1));
  // tiny scallop lamp
  o += stk(`M${x - 40} ${BASE - 44}V${BASE - 64}`, '#a88a62', 2) + pth(`M${x - 52} ${BASE - 62}Q${x - 40} ${BASE - 80} ${x - 28} ${BASE - 62}Z`, '#ffd7b0', OL('#c08a5e', 1.6)) + ell(x - 40, BASE - 60, 14, 6, '#fff2c0', ' opacity="0.35"');
  return o;
}
function littleDoor(x) {
  const c = '#3c6f8f', ol = dark(c, 0.4);
  let o = rect(x - 26, BASE - 74, 52, 72, '#cdeccb', OL('#5f9a7a', 2) + ' rx="24"');
  o += pth(`M${x - 20} ${BASE - 2}V${BASE - 48}A20 20 0 0 1 ${x + 20} ${BASE - 48}V${BASE - 2}Z`, c, OL(ol, 2.4));
  o += circ(x, BASE - 48, 8, '#8fd8e0', OL('#c8a04e', 2.6)) + stk(`M${x - 4} ${BASE - 51}q3 -3 6 -1`, '#ffffff', 1.4, ' opacity="0.8"');
  o += circ(x + 12, BASE - 26, 2.6, '#f2c95a', OL('#a8822e', 1)) + stk(`M${x - 12} ${BASE - 40}V${BASE - 8}`, lite(c, 0.25), 1.6, ' opacity="0.6"');
  return o;
}
function spongeChair(x, s, flip) {
  const c = '#e9cf63', ol = dark(c, 0.45), k = flip ? -1 : 1;
  let o = `<g transform="translate(${f(x)} ${BASE}) scale(${f(k * s)} ${s})">` + ell(0, 0, 34, 4, '#14263a', ' opacity="0.22"');
  o += pth('M-28 -2V-46Q-28 -60 -14 -60H-2Q6 -60 6 -50V-34H24Q32 -34 32 -26V-2Z', c, OL(ol, 2.4));
  o += pth('M-12 -2V-26H32V-2Z', lite(c, 0.12), OL(ol, 2)) + pth('M-32 -2V-30Q-32 -36 -24 -36Q-18 -36 -18 -30V-2Z', dark(c, 0.08), OL(ol, 2));
  for (const [hx, hy, hr] of [[-20, -48, 3], [-8, -52, 2.2], [-14, -40, 2], [6, -18, 2.6], [18, -14, 2], [-24, -18, 2.2], [26, -24, 1.6], [-4, -42, 1.6]]) o += circ(hx, hy, hr, dark(c, 0.25), ' opacity="0.7"');
  o += stk('M-22 -54Q-14 -58 -6 -56', '#ffffff', 1.6, ' opacity="0.6"');
  return o + '</g>';
}
function ladder(x) {
  const c = '#d58a72', ol = dark(c, 0.45);
  let o = shadow(x + 10, 18);
  const L = `M${x - 12} ${BASE - 2}L${x + 2} 26M${x + 12} ${BASE - 2}L${x + 26} 26`;
  o += stk(L, ol, 6) + stk(L, c, 3.6);
  for (let i = 1; i < 9; i++) { const t = i / 9, y = BASE - 2 - t * (BASE - 28); o += stk(`M${f(x - 12 + t * 14)} ${f(y)}H${f(x + 12 + t * 14)}`, ol, 4.6) + stk(`M${f(x - 12 + t * 14)} ${f(y)}H${f(x + 12 + t * 14)}`, lite(c, 0.15), 2.4); }
  o += circ(x - 12, BASE - 1, 3.4, '#7d8a96', OL('#4a5560', 1.2)) + circ(x + 12, BASE - 1, 3.4, '#7d8a96', OL('#4a5560', 1.2));
  return o;
}
function bookStack(x, n, r) {
  const BC = ['#f2a07a', '#6fc6c0', '#f4d58a', '#9fb4f2', '#e88fa6', '#9fd98a', '#f0f0e0'];
  let o = shadow(x, 22), y = BASE - 1;
  for (let i = 0; i < n; i++) {
    const w = 34 + r() * 12, h = 7 + r() * 3, dx = (r() - 0.5) * 8, c = BC[Math.floor(r() * BC.length)];
    o += rect(x - w / 2 + dx, y - h, w, h, c, OL(dark(c, 0.4), 1.6) + ' rx="2"') + rect(x - w / 2 + dx + 3, y - h + 2, w - 10, 1.4, lite(c, 0.55), ' opacity="0.8"') + rect(x + w / 2 + dx - 5, y - h + 1, 3, h - 2, '#fff8ea');
    y -= h;
  }
  return o;
}
function tubeChimney(x, h, c, r) { // coral chimney: a cluster of tubes, little bubbles puffing out
  const ol = dark(c, 0.45);
  let o = shadow(x, 26);
  for (const [dx, hh, w] of [[-12, h * 0.7, 12], [10, h * 0.85, 13], [0, h, 15]]) {
    const top = BASE - hh, X = x + dx;
    o += pth(`M${f(X - w / 2)} ${BASE - 1}L${f(X - w / 2 + 1)} ${f(top + 4)}H${f(X + w / 2 - 1)}L${f(X + w / 2)} ${BASE - 1}Z`, c, OL(ol, 2.2));
    o += ell(X, top + 4, w / 2 + 1, 4, lite(c, 0.2), OL(ol, 2)) + ell(X, top + 4.6, w / 2 - 2, 2.2, dark(c, 0.35));
    for (let y = top + 14; y < BASE - 4; y += 10) o += stk(`M${f(X - w / 2 + 1)} ${f(y)}q${f(w / 2)} 3 ${f(w - 2)} 0`, dark(c, 0.2), 1.2, ' opacity="0.6"');
    o += stk(`M${f(X - w / 2 + 4)} ${f(top + 12)}V${BASE - 8}`, '#ffffff', 1.6, ' opacity="0.45"');
  }
  for (const [bx, by, br] of [[2, BASE - h - 10, 3], [-3, BASE - h - 22, 4], [4, BASE - h - 36, 5]]) o += circ(x + bx, by, br, '#ffffff', ' fill-opacity="0.2"' + OL('#ffffff', 1.4) + ' opacity="0.85"');
  return o;
}
function seaFanAntenna(x, h, c) {
  const ol = dark(c, 0.45), top = BASE - h;
  let o = shadow(x, 10) + stk(`M${x} ${BASE - 1}V${top + 30}`, '#7d8a96', 4) + stk(`M${x} ${BASE - 1}V${top + 30}`, '#c8d2da', 1.6);
  let fan = '';
  for (let i = -4; i <= 4; i++) fan += stk(`M${x} ${top + 32}Q${x + i * 5} ${top + 18} ${x + i * 9} ${f(top + 4 + Math.abs(i) * 1.6)}`, c, 2.4);
  for (let k = 1; k <= 3; k++) fan += stk(`M${x - 9 * k} ${f(top + 32 - k * 8 + k)}Q${x} ${f(top + 26 - k * 9)} ${x + 9 * k} ${f(top + 32 - k * 8 + k)}`, c, 1.4, ' opacity="0.85"');
  o += `<g>${fan.replace(new RegExp(c, 'g'), ol).replace(/stroke-width="2.4"/g, 'stroke-width="4.4"').replace(/stroke-width="1.4"/g, 'stroke-width="3"')}${fan}</g>`;
  o += rect(x - 7, BASE - 10, 14, 9, '#8f9aa5', OL('#4a5560', 1.6) + ' rx="2"');
  return o;
}
function kelpFlag(x, h) {
  const top = BASE - h;
  let o = shadow(x, 10) + stk(`M${x} ${BASE - 1}V${top}`, '#8a6e4e', 4) + stk(`M${x} ${BASE - 1}V${top}`, '#c8a27a', 1.6) + circ(x, top - 2, 3.4, '#f2c95a', OL('#a8822e', 1.2));
  const d = `M${x + 1} ${top + 4}Q${x + 18} ${top - 2} ${x + 34} ${top + 6}T${x + 66} ${top + 8}Q${x + 50} ${top + 16} ${x + 34} ${top + 20}T${x + 1} ${top + 26}Z`;
  o += pth(d, '#5aa83f', OL('#2f6b2a', 2.2)) + stk(`M${x + 4} ${top + 15}Q${x + 24} ${top + 10} ${x + 40} ${top + 13}T${x + 58} ${top + 10}`, '#a8e07a', 1.6, ' opacity="0.8"');
  return o;
}
function far(L) {
  const li = LVLS.indexOf(L); let r = rng(201 + li * 31);
  let b = '';
  const put = (x, rr, s) => { b += wrap(x, Math.max(rr, 60), X => tr(X - x, 0, s)); };
  if (L === 'cellar') {
    put(60, 40, barrel(46, 36, 46, '#b9824e') + barrel(82, 32, 38, '#a87444') + tr(0, -38, barrel(64, 28, 30, '#c48e58', true)));
    put(200, 30, crate(200, 34, '#c9a066') + crate(226, 24, '#b38a55'));
    put(350, 30, anchor(350, 70));
    put(500, 30, ropeCoil(500, 50));
    put(690, 50, crab(690, 1.6, '#e98a6c'));
    put(860, 40, barrel(842, 34, 44, '#b9824e') + ropeCoil(888, 34) + crate(915, 22, '#c9a066'));
    // sand heaps
    for (const [x, w] of [[130, 40], [430, 30], [610, 46], [770, 34]]) put(x, w, pth(`M${x - w} ${BASE}Q${x} ${BASE - 14} ${x + w} ${BASE}Z`, '#cfae78', OL('#a8844e', 1.6)));
  } else if (L === 'lobby') {
    put(110, 30, anemonePot(110, 1.1, '#d98f6a', '#ff9fb6'));
    put(300, 80, receptionDesk(300));
    put(470, 30, anemonePot(470, 0.9, '#7aa7d8', '#ffd27a'));
    put(640, 30, littleDoor(640));
    put(800, 30, anemonePot(800, 1.2, '#e8b45e', '#c9a2ff'));
    put(905, 30, anemonePot(905, 0.8, '#d98f6a', '#8fe0b8'));
  } else if (L === 'library') {
    put(170, 50, spongeChair(170, 1.0, false) + bookStack(236, 4, r));
    put(420, 40, ladder(420));
    put(560, 30, bookStack(560, 6, r) + bookStack(600, 3, r));
    put(770, 50, spongeChair(770, 1.0, true));
    put(900, 30, bookStack(900, 5, r));
    put(60, 24, bookStack(60, 3, r));
  } else {
    put(110, 30, tubeChimney(110, 70, '#f4a48a', r));
    put(320, 30, seaFanAntenna(320, 96, '#ff8f9a'));
    put(500, 70, kelpFlag(500, 104));
    put(660, 30, tubeChimney(660, 56, '#ffc07a', r));
    put(860, 30, seaFanAntenna(860, 80, '#b89aff'));
    // little rooftop railing posts (period 40 between the props would be busy: just a few)
    for (const [x, c] of [[220, '#ffb36a'], [410, '#7fd0c0'], [770, '#ff9fae'], [960, '#7fd0c0']]) put(x, 30, shadow(x, 16) + brainCoral(x, BASE, 34, 22, c));
    for (const x of [250, 560, 740]) put(x, 20, seaGrass(x, BASE, 30, 5, '#5fb88a', r));
  }
  return svg(W, 200, b);
}

// =====================================================================================
// DOCK 960x80 (transparent above y4, tileable). Coral-stone balcony top at y10 (SURFACE_Y), front to ≈ y48,
// posts every 160 px (x = 80 + 160k) down to ≈ y65. The renderer cuts x 448..512 (the hatch).
// =====================================================================================
const POSTS = [80, 240, 400, 560, 720, 880];
const inGap = (x, m = 0) => x > 440 - m && x < 520 + m;
function post(x, P) {
  const w = 20, y0 = 30, y1 = 64, c = P.stone, ol = dark(P.stoneD, 0.35);
  let o = pth(`M${x - w / 2} ${y0}V${y1 - 6}Q${x - w / 2} ${y1} ${x} ${y1}Q${x + w / 2} ${y1} ${x + w / 2} ${y1 - 6}V${y0}Z`, 'url(#pg)', OL(ol, 2.6));
  for (const y of [42, 54]) o += stk(`M${x - w / 2 + 1} ${y}Q${x} ${y + 3} ${x + w / 2 - 1} ${y}`, P.stoneD, 1.8, ' opacity="0.8"');
  o += stk(`M${x - w / 2 + 4} ${y0 + 6}V${y1 - 8}`, '#ffffff', 2, ' opacity="0.5"');
  o += circ(x + 4, 58, 2.6, P.barn, OL(dark(P.barn, 0.4), 1)) + circ(x - 3, 61, 1.8, P.barn, OL(dark(P.barn, 0.4), 1));
  return o;
}
function tuft(x, y, s, c) { // little coral tuft sitting on the balcony top (stays below svg y 4)
  const ol = dark(c, 0.4), d = `M${x} ${y}V${y - 4 * s}M${x} ${y - 2 * s}L${x - 3 * s} ${y - 5 * s}M${x} ${y - 2.6 * s}L${x + 3 * s} ${y - 5.4 * s}`;
  return stk(d, ol, 3.4) + stk(d, c, 1.8) + circ(x, y - 4 * s, 1.2, lite(c, 0.4)) + circ(x - 3 * s, y - 5 * s, 1.1, lite(c, 0.4)) + circ(x + 3 * s, y - 5.4 * s, 1.1, lite(c, 0.4));
}
function dock(L) {
  const P = PAL[L], li = LVLS.indexOf(L), r = rng(301 + li * 13);
  const ol = dark(P.stoneD, 0.35);
  let defs = lin('st', [['0', P.stoneL], ['0.3', P.stone], ['1', P.stoneD]]) + lin('pg', [['0', P.stone], ['1', P.stoneD]], 0, 0, 1, 0)
    + lin('cap', [['0', P.stoneL], ['1', P.stone]]) + lin('sh', [['0', '#0d2a40', 0.25], ['1', '#0d2a40', 0]]);
  let b = rect(0, 47, W, 10, 'url(#sh)');
  for (const x of POSTS) b += wrap(x, 22, X => post(X, P));
  // carved front slab: top y14, wavy rounded bottom ≈ y47
  const bot = prof(47, [[0.8, 3, li], [0.6, 12, 1], [0.5, 30, 0.3]]);
  b += pth(`M0 14H${W}` + Array.from({ length: 121 }, (_, i) => `L${W - i * 8} ${f(bot(W - i * 8))}`).join('') + 'Z', 'url(#st)');
  b += stk(profLine(bot, 8), ol, 3);
  // carved round holes (period 40) with inner shadow + rim light
  for (let x = 20; x < W; x += 40) {
    if (inGap(x, 4)) continue;
    b += circ(x, 31, 5.4, dark(P.stoneD, 0.45), ' opacity="0.75"') + pth(`M${x - 5.4} 31A5.4 5.4 0 0 1 ${x + 5.4} 31`, 'none', OL(dark(P.stoneD, 0.6), 1.4) + ' opacity="0.7"') + pth(`M${x - 5.4} 32A5.4 5.4 0 0 0 ${x + 5.4} 32`, 'none', OL(P.stoneL, 1.4) + ' opacity="0.9"');
  }
  // a carved groove line + little scallop pattern under the cap
  b += stk(`M0 22H${W}`, P.stoneD, 1.4, ' opacity="0.55"');
  for (let x = 0; x < W; x += 20) if (!inGap(x + 10, 2)) b += pth(`M${x} 22Q${x + 10} 28 ${x + 20} 22`, 'none', OL(P.stoneD, 1.2) + ' opacity="0.5"');
  // barnacle clusters and pores on the front
  for (let i = 0; i < 26; i++) { const x = r() * W, y = 36 + r() * 8, br = 2 + r() * 1.4; if (inGap(x, 6)) continue; b += wrap(x, 5, X => circ(X, y, br, P.barn, OL(dark(P.barn, 0.45), 1.1)) + circ(X, y, 0.8, dark(P.barn, 0.5))); }
  for (let i = 0; i < 60; i++) { const x = r() * W, y = 16 + r() * 28; if (inGap(x)) continue; b += wrap(x, 2, X => circ(X, y, 0.9, P.stoneD, ' opacity="0.5"')); }
  // cap rail: rounded, slightly bumpy top at y10
  const itop = prof(10, [[0.4, 6, li], [0.3, 17, 1.3]]);
  b += pth(`M0 ${f(itop(0))}` + Array.from({ length: 161 }, (_, i) => `L${i * 6} ${f(itop(i * 6))}`).join('') + `L${W} 17Q${W} 19 ${W} 19H0Z`, 'url(#cap)', OL(ol, 2.6));
  b += stk(profLine(x => itop(x) + 2.2, 6), '#ffffff', 1.6, ' opacity="0.75"');
  // coral tufts on the top (never in the gap, never above y4)
  for (let i = 0; i < 14; i++) { const x = 20 + i * 68 + r() * 24; if (inGap(x, 14)) continue; const s = 0.55 + r() * 0.2; b += wrap(x, 8, X => tuft(X, itop(x) + 0.8, s, P.tuft)); }
  // tiny sea-grass sprigs hanging under the slab
  for (let i = 0; i < 12; i++) { const x = 30 + i * 80 + r() * 20; if (inGap(x, 10) || POSTS.some(p => Math.abs(p - x) < 16)) continue; b += wrap(x, 6, X => stk(`M${f(X)} ${f(bot(x) - 1)}q3 5 -1 9t1 6`, '#5f9a6a', 2, ' opacity="0.8"')); }
  return svg(W, 80, b, defs);
}

// =====================================================================================
// WATER 960x400 (opaque, stretched once). Soft only.
// =====================================================================================
function water(L) {
  const P = PAL[L], [t, bt] = P.water;
  let defs = lin('wg', [['0', lite(t, 0.1)], ['0.06', t], ['0.5', mix(t, bt, 0.58)], ['1', bt]]);
  let b = rect(0, 0, W, 400, 'url(#wg)');
  defs += lin('ui', [['0', '#ffffff', 0.18], ['1', '#ffffff', 0]]);
  b += rect(0, 0, W, 46, 'url(#ui)');
  if (L === 'lobby' || L === 'rooftop') {
    const a = L === 'rooftop' ? 0.24 : 0.13;
    defs += lin('ry', [['0', '#ffffff', a], ['0.7', '#ffffff', a * 0.25], ['1', '#ffffff', 0]]);
    const rays = L === 'rooftop' ? [[40, 70, 110], [250, 44, 90], [440, 80, 120], [650, 54, 130], [830, 76, 100]] : [[90, 50, 130], [360, 34, 100], [620, 56, 120], [860, 40, 90]];
    for (const [x, w, sl] of rays) b += pth(`M${x} 0L${x + w} 0L${f(x + w + sl * 1.25)} 320L${f(x + sl)} 320Z`, 'url(#ry)');
  }
  if (L === 'cellar') { defs += rad('lw', [['0', '#ffd99a', 0.12], ['1', '#ffd99a', 0]]); b += ell(160, 10, 260, 90, 'url(#lw)') + ell(800, 10, 260, 90, 'url(#lw)'); }
  if (L === 'library') { defs += rad('lw', [['0', '#b8a8ff', 0.14], ['1', '#b8a8ff', 0]]); b += ell(480, 0, 560, 150, 'url(#lw)'); }
  if (L === 'rooftop') { defs += rad('fz', [['0', '#f0fffd', 0.18], ['1', '#f0fffd', 0]]); b += ell(480, 30, 560, 110, 'url(#fz)'); }
  defs += lin('fd', [['0', bt, 0], ['1', dark(bt, 0.2), 0.5]]);
  b += rect(0, 320, W, 80, 'url(#fd)');
  return svg(W, 400, b, defs);
}

// =====================================================================================
// REEF 960x320 (transparent, tileable). Garden bed top ≈ y286. Calm column x 320–640: ≤ 60 px tall, blue-teal only.
// =====================================================================================
const CALM0 = 320, CALM1 = 640;
function seaGrass(x, base, h, n, c, r, lean = 0) {
  let o = '';
  for (let i = 0; i < n; i++) {
    const dx = (i - (n - 1) / 2) * 4, hh = h * (0.55 + r() * 0.45), bend = (r() - 0.5) * 16 + lean, w = 2.2 + r() * 1.4;
    const tx = x + dx + bend, ty = base - hh;
    const d = `M${f(x + dx - w)} ${f(base)}Q${f(x + dx - w + bend * 0.2)} ${f(base - hh * 0.55)} ${f(tx)} ${f(ty)}Q${f(x + dx + w + bend * 0.3)} ${f(base - hh * 0.5)} ${f(x + dx + w)} ${f(base)}Z`;
    o += pth(d, i % 2 ? c : lite(c, 0.12), OL(dark(c, 0.35), 1.4));
  }
  return o;
}
function kelpStalk(x, base, h, c, r) {
  const cd = dark(c, 0.35), ph = r() * 6, pts = [];
  for (let y = 0; y <= h; y += 10) pts.push([x + Math.sin(y / 34 + ph) * 8 * (y / h), base - y]);
  const d = 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L');
  let o = stk(d, cd, 6) + stk(d, c, 3.6);
  pts.forEach((p, i) => {
    if (i < 2 || i % 2) return;
    const k = (i / 2) % 2 ? 1 : -1, L = 18 + r() * 10;
    o += pth(`M${f(p[0])} ${f(p[1])}Q${f(p[0] + k * L * 0.6)} ${f(p[1] - 14)} ${f(p[0] + k * L)} ${f(p[1] - 6)}Q${f(p[0] + k * L * 0.5)} ${f(p[1] + 2)} ${f(p[0])} ${f(p[1])}Z`, lite(c, 0.1), OL(cd, 1.6));
    if (i % 4 === 0) o += circ(p[0] + k * 3, p[1] - 3, 3.2, lite(c, 0.3), OL(cd, 1.2));
  });
  return o;
}
function branchCoral(x, base, h, c, r) {
  const ol = dark(c, 0.4);
  let segs = [];
  const grow = (x0, y0, a, len, w, depth) => {
    const x1 = x0 + Math.cos(a) * len, y1 = y0 + Math.sin(a) * len;
    segs.push([x0, y0, x1, y1, w]);
    if (depth > 0) { grow(x1, y1, a - 0.45 - r() * 0.2, len * 0.72, w * 0.75, depth - 1); grow(x1, y1, a + 0.4 + r() * 0.2, len * 0.7, w * 0.75, depth - 1); }
  };
  grow(x, base, -Math.PI / 2, h * 0.38, 9, 3);
  let o = segs.map(([a, b2, c2, d, w]) => stk(`M${f(a)} ${f(b2)}L${f(c2)} ${f(d)}`, ol, w + 3)).join('');
  o += segs.map(([a, b2, c2, d, w]) => stk(`M${f(a)} ${f(b2)}L${f(c2)} ${f(d)}`, c, w)).join('');
  o += segs.filter(s => s[4] < 4).map(([, , c2, d, w]) => circ(c2, d, w * 0.55, lite(c, 0.4))).join('');
  return o;
}
function fanCoral(x, base, w, h, c) {
  const ol = dark(c, 0.4), top = base - h;
  let fan = '';
  for (let i = -5; i <= 5; i++) fan += `M${x} ${base}Q${f(x + i * w / 18)} ${f(base - h * 0.5)} ${f(x + i * w / 11)} ${f(top + Math.abs(i) * h * 0.05)}`;
  for (let k = 1; k <= 4; k++) fan += `M${f(x - w * k / 9)} ${f(base - h * k / 4.6 + k * 2)}Q${x} ${f(base - h * k / 4.2 - h * 0.12)} ${f(x + w * k / 9)} ${f(base - h * k / 4.6 + k * 2)}`;
  return stk(fan, ol, 4.2) + stk(fan, c, 2.2) + stk(`M${x} ${base}V${f(base - h * 0.2)}`, ol, 7) + stk(`M${x} ${base}V${f(base - h * 0.2)}`, c, 4);
}
function tubeSponge(x, base, h, c, r) {
  const ol = dark(c, 0.4);
  let o = '';
  for (const [dx, hh, w] of [[-11, h * 0.65, 11], [9, h * 0.8, 12], [0, h, 14]]) {
    const X = x + dx, top = base - hh;
    o += pth(`M${f(X - w / 2)} ${base}Q${f(X - w / 2 - 2)} ${f(top + hh / 2)} ${f(X - w / 2 + 1)} ${f(top + 3)}H${f(X + w / 2 - 1)}Q${f(X + w / 2 + 2)} ${f(top + hh / 2)} ${f(X + w / 2)} ${base}Z`, c, OL(ol, 2.2));
    o += ell(X, top + 3, w / 2, 3.4, lite(c, 0.2), OL(ol, 1.8)) + ell(X, top + 3.6, w / 2 - 2.4, 1.8, dark(c, 0.4));
    o += stk(`M${f(X - w / 2 + 3)} ${f(top + 10)}V${base - 4}`, '#ffffff', 1.4, ' opacity="0.35"');
  }
  return o;
}
function brainCoral(x, base, w, h, c) {
  const ol = dark(c, 0.4);
  let o = pth(`M${f(x - w / 2)} ${base}Q${f(x - w / 2)} ${f(base - h)} ${x} ${f(base - h)}Q${f(x + w / 2)} ${f(base - h)} ${f(x + w / 2)} ${base}Z`, c, OL(ol, 2.4));
  for (let k = 1; k <= 3; k++) { const yy = base - h * k / 4; o += stk(`M${f(x - w * (0.48 - k * 0.08))} ${f(yy)}q${f(w * 0.08)} -4 ${f(w * 0.16)} 0t${f(w * 0.16)} 0t${f(w * 0.16)} 0t${f(w * 0.16)} 0`, dark(c, 0.22), 1.6, ' opacity="0.8"'); }
  o += ell(x - w * 0.18, base - h * 0.75, w * 0.14, h * 0.08, '#ffffff', ' opacity="0.35"');
  return o;
}
function rock(x, base, w, h, c) {
  const ol = dark(c, 0.4);
  return pth(`M${f(x - w / 2)} ${base}Q${f(x - w / 2 + 2)} ${f(base - h * 0.8)} ${f(x - w * 0.1)} ${f(base - h)}Q${f(x + w * 0.35)} ${f(base - h * 0.95)} ${f(x + w / 2)} ${base}Z`, c, OL(ol, 2.2))
    + pth(`M${f(x + w * 0.05)} ${f(base - h * 0.96)}Q${f(x + w * 0.35)} ${f(base - h * 0.9)} ${f(x + w / 2)} ${base}H${f(x + w * 0.15)}Z`, dark(c, 0.15), ' opacity="0.5"')
    + ell(x - w * 0.18, base - h * 0.72, w * 0.12, h * 0.07, '#ffffff', ' opacity="0.35"');
}
function starfish(x, y, R, c, rot) { return pth(star5(x, y, R, R * 0.45, rot), c, OL(dark(c, 0.4), 1.8)) + circ(x, y, R * 0.18, lite(c, 0.35)); }
function sandDollar(x, y, R, c) {
  let o = ell(x, y, R, R * 0.45, c, OL(dark(c, 0.3), 1.2));
  for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / 5; o += stk(`M${x} ${y}l${f(Math.cos(a) * R * 0.55)} ${f(Math.sin(a) * R * 0.25)}`, dark(c, 0.2), 0.9, ' opacity="0.7"'); }
  return o;
}
function amphora(x, base, c) { // a half-buried old clay pot (cellar)
  const ol = dark(c, 0.4);
  return `<g transform="rotate(-24 ${x} ${base})">` + pth(`M${x - 14} ${base}Q${x - 22} ${base - 26} ${x - 8} ${base - 40}V${base - 48}H${x + 8}V${base - 40}Q${x + 22} ${base - 26} ${x + 14} ${base}Z`, c, OL(ol, 2.2))
    + ell(x, base - 48, 10, 3, dark(c, 0.3), OL(ol, 1.6)) + stk(`M${x - 8} ${base - 40}q-10 4 -8 14`, ol, 2.6) + stk(`M${x - 15} ${base - 22}q15 4 30 0`, lite(c, 0.3), 1.6, ' opacity="0.7"') + '</g>';
}
function reef(L) {
  const P = PAL[L], li = LVLS.indexOf(L); let r = rng(401 + li * 53);
  const under = (c, k = P.under) => mix(c, P.water[1], k);     // colours seen through the water
  let defs = lin('sd', [['0', P.sand], ['1', P.sandSh]]);
  let back = '', mid = '', front = '';
  const bed = prof(286, [[2.2, 2, li], [1.4, 5, 1.7], [0.6, 13, 0.4]]);
  const put = (layer, x, rr, fn) => { const sd = Math.floor(r() * 1e9), r0 = r; const s = wrap(x, Math.max(rr, 110), X => { r = rng(sd); return tr(X - x, 0, fn(x)); }); r = r0; if (layer === 0) back += s; else if (layer === 1) mid += s; else front += s; };
  const grassC = under('#3f9f9a', 0.3);  // blue-teal sea grass: the only plant in the calm column
  if (L === 'cellar') {
    put(0, 60, 40, x => seaGrass(x, bed(x) + 4, 110, 6, under('#8a9a4a'), r, 4));
    put(0, 250, 30, x => seaGrass(x, bed(x) + 4, 80, 5, under('#8a9a4a'), r, -3));
    put(0, 740, 40, x => seaGrass(x, bed(x) + 4, 120, 6, under('#8a9a4a'), r, 2));
    put(1, 130, 40, x => amphora(x, bed(x) + 8, under('#c9805a')));
    put(1, 200, 40, x => rock(x, bed(x) + 4, 70, 40, under('#c2a27a')) + rock(x + 34, bed(x) + 4, 36, 22, under('#a8906c')));
    put(1, 830, 50, x => rock(x, bed(x) + 4, 90, 56, under('#c2a27a')) + brainCoral(x + 50, bed(x) + 4, 40, 26, under('#e0a070')));
    put(1, 690, 40, x => tubeSponge(x, bed(x) + 4, 54, under('#d98f6a'), r));
    put(0, 880, 40, x => seaGrass(x, bed(x) + 4, 90, 5, under('#8a9a4a'), r, -2));
    put(1, 280, 30, x => brainCoral(x, bed(x) + 4, 36, 22, under('#d9a06a')));
    put(2, 900, 20, x => starfish(x, bed(x) + 10, 12, under('#e88a5a', 0.3), -70));
    put(2, 20, 20, x => starfish(x, bed(x) + 12, 10, under('#e8a05a', 0.35), -100));
  } else if (L === 'lobby') {
    for (const [x, h] of [[30, 250], [90, 200], [170, 270], [240, 180], [700, 230], [770, 280], [850, 210], [920, 260]]) put(0, x, 40, x2 => kelpStalk(x2, bed(x2) + 6, h, under('#5aa83f', 0.35), r));
    put(1, 130, 40, x => rock(x, bed(x) + 4, 64, 36, under('#7fa088')));
    put(1, 810, 40, x => rock(x, bed(x) + 4, 74, 44, under('#7fa088')) + seaGrass(x + 30, bed(x) + 4, 50, 4, under('#6fbf5a'), r));
    put(1, 270, 30, x => brainCoral(x, bed(x) + 4, 44, 28, under('#e0b070')));
    put(2, 690, 20, x => starfish(x, bed(x) + 12, 11, under('#f0905a', 0.3), -80));
    put(1, 40, 30, x => tubeSponge(x, bed(x) + 4, 60, under('#e0a070'), r));
    put(1, 900, 30, x => brainCoral(x, bed(x) + 4, 46, 28, under('#d98f9a')));
  } else if (L === 'library') {
    put(0, 60, 40, x => tubeSponge(x, bed(x) + 4, 120, under('#8a7ad8'), r));
    put(0, 230, 40, x => fanCoral(x, bed(x) + 4, 90, 130, under('#d27aa8')));
    put(0, 760, 50, x => fanCoral(x, bed(x) + 4, 110, 150, under('#9a7ad8')));
    put(0, 890, 40, x => tubeSponge(x, bed(x) + 4, 90, under('#d98f9a'), r));
    put(1, 150, 40, x => brainCoral(x, bed(x) + 4, 60, 36, under('#a89ad0')));
    put(1, 690, 40, x => rock(x, bed(x) + 4, 70, 40, under('#7a7aa8')) + seaGrass(x - 30, bed(x) + 4, 40, 4, grassC, r));
    put(1, 840, 30, x => rock(x, bed(x) + 4, 50, 28, under('#8a88b8')));
    put(1, 280, 30, x => tubeSponge(x, bed(x) + 4, 70, under('#6fa8d8'), r));
    put(2, 200, 20, x => starfish(x, bed(x) + 12, 11, under('#f0a07a', 0.35), -80));
    // glowing anemone bulbs (soft blue, not purple) at the edges
    for (const x of [110, 300, 660, 940]) put(2, x, 12, x2 => circ(x2, bed(x2) - 4, 14, 'url(#gl)') + circ(x2, bed(x2) - 2, 4, '#bfe6ff', OL('#6a90c8', 1.2)) + circ(x2 - 6, bed(x2) + 1, 3, '#bfe6ff', OL('#6a90c8', 1.2)) + circ(x2 + 6, bed(x2) + 1, 3, '#bfe6ff', OL('#6a90c8', 1.2)));
    defs += rad('gl', [['0', '#cfe8ff', 0.55], ['1', '#cfe8ff', 0]]);
  } else {
    put(0, 50, 50, x => branchCoral(x, bed(x) + 4, 150, under('#ff8f7a'), r));
    put(0, 200, 50, x => fanCoral(x, bed(x) + 4, 100, 120, under('#f2b89a')));
    put(0, 780, 50, x => branchCoral(x, bed(x) + 4, 170, under('#f08f7e'), r));
    put(0, 900, 50, x => fanCoral(x, bed(x) + 4, 90, 110, under('#ff8f7a')));
    put(1, 120, 40, x => brainCoral(x, bed(x) + 4, 56, 34, under('#f6c46a')));
    put(1, 270, 30, x => tubeSponge(x, bed(x) + 4, 60, under('#e8b48a'), r));
    put(1, 700, 40, x => rock(x, bed(x) + 4, 66, 36, under('#d8c2a0')) + seaGrass(x + 30, bed(x) + 4, 60, 5, under('#6fbf8a'), r));
    put(1, 850, 30, x => brainCoral(x, bed(x) + 4, 44, 26, under('#e8d0a0')));
    put(2, 240, 20, x => starfish(x, bed(x) + 12, 12, under('#ff7a6a', 0.3), -60));
    put(2, 760, 20, x => starfish(x, bed(x) + 10, 10, under('#ffa06a', 0.3), -95));
  }
  // calm column: low blue-teal sea-grass tufts, pale pebbles, pale sand dollars (all ≤ 60 px tall)
  for (const [x, h, n] of [[345, 34, 4], [420, 22, 3], [545, 28, 4], [612, 40, 5]]) front += seaGrass(x, bed(x) + 6, h, n, grassC, r);
  for (const x of [380, 500, 585]) front += sandDollar(x, bed(x) + 10 + (x % 7), 7, lite(P.sand, 0.35));
  front += rock(470, bed(470) + 4, 30, 14, mix(P.sandSh, P.water[1], 0.3)) + rock(565, bed(565) + 4, 22, 10, mix(P.sandSh, P.water[1], 0.25));
  // garden bed
  let sand = pth(profPath(bed, 320, 6), 'url(#sd)') + stk(profLine(bed, 6), dark(P.sand, 0.25), 3);
  sand += stk(profLine(x => bed(x) + 3, 6), lite(P.sand, 0.45), 1.6, ' opacity="0.8"');
  for (let i = 0; i < 90; i++) {
    const x = r() * W, y = bed(x) + 8 + r() * 24, s = 1.2 + r() * 2.6;
    const c = r() < 0.5 ? P.sandSh : lite(P.sand, 0.45);
    sand += wrap(x, s + 2, X => ell(X, y, s * 1.3, s, c, ' opacity="0.85"'));
  }
  for (let i = 0; i < 14; i++) { const x = r() * W, y = bed(x) + 12 + r() * 16; sand += wrap(x, 14, X => stk(`M${f(X - 10)} ${f(y)}Q${f(X)} ${f(y - 3)} ${f(X + 10)} ${f(y)}`, dark(P.sand, 0.14), 1.4, ' opacity="0.55"')); }
  return svg(W, 320, back + mid + sand + front, defs);
}

// =====================================================================================
// DOCK GAP 96x80 (shared). Gap x 16..80; svg y10 = SURFACE_Y. Rounded coral-stone ends of the hatch.
// The outer part (x 0..8) fades through a mask into the floor's own balcony underneath.
// =====================================================================================
function dockGap() {
  const c = '#e9dcc6', cd = '#b5a084', cl = '#fbf4e8', ol = dark(cd, 0.35);
  const defs = lin('ge', [['0', cl], ['0.35', c], ['1', cd]]) + lin('gc', [['0', cl], ['1', c]])
    + `<linearGradient id="fade" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="8" y2="0">${stops([['0', '#ffffff', 0], ['1', '#ffffff', 1]])}</linearGradient>`
    + '<mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="96" height="80">' + rect(0, 0, 96, 80, 'url(#fade)') + '</mask>';
  const side = mirror => `<g${mirror ? ' transform="translate(96 0) scale(-1 1)"' : ''}>`
    + '<g mask="url(#m)">'
    + pth('M0 14H10Q16 14 16 20V40Q16 48 8 48H0Z', 'url(#ge)')                       // rounded stone end face
    + pth('M0 9.5Q10 9 14 10Q18.5 11.5 18 15.5Q17.5 19 13 19H0Z', 'url(#gc)')         // cap rail end, rounded over the hatch
    + '</g>'
    + stk('M10 14Q16 14 16 20V40Q16 48 8 48H6', ol, 2.4)
    + stk('M8 9.2Q12 9.3 14 10Q18.5 11.5 18 15.5Q17.5 19 13 19H8', ol, 2.2)
    + stk('M9 11.6Q13 11.6 15 12.6', '#ffffff', 1.4, ' opacity="0.9"')
    + stk('M13 23V40', cl, 1.4, ' opacity="0.7"')
    // a ring of little pearls/barnacles around the hatch edge + a small coral tuft
    + circ(14.4, 26, 1.8, '#ffffff', OL('#a89a86', 0.9)) + circ(14.6, 33, 1.6, '#ffffff', OL('#a89a86', 0.9)) + circ(13.6, 40, 1.8, '#ffffff', OL('#a89a86', 0.9))
    + tuft(10, 9.6, 1.0, '#ff9a86')
    + '</g>';
  return svg(96, 80, side(false) + side(true), defs);
}

// =====================================================================================
// PARTICLES 32x32
// =====================================================================================
const particles = {
  bubble_s: () => svg(32, 32, circ(16, 16, 11, '#e2fbff', ' fill-opacity="0.18"' + OL('#e0fbff', 2)) + pth('M9.5 13A7.5 7.5 0 0 1 15 8.5', 'none', OL('#ffffff', 2.4)) + circ(20.5, 20.5, 1.4, '#ffffff', ' opacity="0.7"')),
  mote: () => svg(32, 32, circ(16, 16, 12, 'url(#g)') + circ(16, 16, 4.2, '#f4dfb4') + circ(14.8, 14.8, 1.4, '#fff8e8', ' opacity="0.9"'), rad('g', [['0', '#f6e2b8', 0.8], ['0.4', '#e8cc96', 0.35], ['1', '#e8cc96', 0]])),
  plankton: () => svg(32, 32, circ(16, 16, 13, 'url(#g)') + circ(16, 16, 3.4, '#f4fff0') + pth(twinkle(16, 16, 7, 0.25), '#e8ffd8', ' opacity="0.8"'), rad('g', [['0', '#d8ffc8', 0.85], ['0.35', '#9cf0a8', 0.35], ['1', '#9cf0a8', 0]])),
  kelp_bit: () => svg(32, 32, `<g transform="rotate(-30 16 16)">` + pth('M16 3Q26 10 22 20Q19 27 16 29Q13 27 10 20Q6 10 16 3Z', '#5aa83f', OL('#2f6b2a', 1.8)) + stk('M16 6Q17 17 16 28', '#a8e07a', 1.2, ' opacity="0.9"') + stk('M16 13l4 -3M16 19l-4 -3M16 23l3.4 -2.6', '#a8e07a', 1, ' opacity="0.7"') + '</g>'),
  lamp: () => svg(32, 32, circ(16, 16, 15, 'url(#g)') + circ(16, 16, 7.5, '#fff2c4', ' fill-opacity="0.6"' + OL('#fff7da', 1.6)) + circ(16, 16.5, 4, '#ffe08a') + circ(16, 16.5, 2, '#fffbe8') + pth('M11 15A5.2 5.2 0 0 1 15 11', 'none', OL('#ffffff', 1.6)), rad('g', [['0', '#ffe9a8', 0.75], ['0.5', '#ffd88a', 0.3], ['1', '#ffd88a', 0]])),
  ray: () => svg(32, 32, ell(16, 16, 5, 15, 'url(#g)') + ell(16, 16, 1.6, 9, '#ffffff', ' opacity="0.7"'), rad('g', [['0', '#ffffff', 0.85], ['0.5', '#f2feff', 0.35], ['1', '#f2feff', 0]])),
  ring: () => svg(32, 32, circ(16, 16, 13, 'none', OL('#ffffff', 1.8) + ' opacity="0.9"') + circ(16, 16, 8, 'none', OL('#ffffff', 1.2) + ' opacity="0.55"')),
  sparkle: () => svg(32, 32, pth(twinkle(16, 16, 14, 0.2), '#fffbe0', OL('#ffd86b', 1.4)) + circ(16, 16, 3, '#ffffff')),
  drop: () => svg(32, 32, pth('M16 3Q24 14 24 20A8 8 0 0 1 8 20Q8 14 16 3Z', '#cdeefb', OL('#5aa8d0', 2)) + ell(12.8, 19, 1.8, 3.2, '#ffffff', ' opacity="0.85"')),
  star: () => svg(32, 32, pth(star5(16, 17, 14, 6.4), '#ffe36e', OL('#d39a1e', 2)) + pth(star5(16, 17, 7, 3.2), '#fff6bf') + circ(12.5, 12.5, 1.6, '#ffffff')),
  puff: () => svg(32, 32, circ(11, 19, 8, 'url(#pg)') + circ(21, 19, 8.5, 'url(#pg)') + circ(16, 12.5, 9, 'url(#pg)'), rad('pg', [['0', '#ffffff', 0.95], ['0.6', '#ffffff', 0.8], ['1', '#ffffff', 0]])),
  heart: () => svg(32, 32, pth('M16 27Q4 19 4 11.5Q4 5 10 5Q14 5 16 9Q18 5 22 5Q28 5 28 11.5Q28 19 16 27Z', '#ff8fb8', OL('#c4457a', 2)) + ell(10.5, 10.5, 3, 2, '#ffffff', ' opacity="0.85"') + pth('M20 22Q25 17 25.5 12.5', 'none', OL('#e86a9c', 1.6) + ' opacity="0.6"')),
};

// =====================================================================================
// (Nothing is deleted here: the old candy-land folders are removed by the integrator.)
for (const L of LVLS) {
  write(`levels/${L}/sky.svg`, sky(L));
  write(`levels/${L}/far.svg`, far(L));
  write(`levels/${L}/dock.svg`, dock(L));
  write(`levels/${L}/water.svg`, water(L));
  write(`levels/${L}/reef.svg`, reef(L));
}
write('dock_gap.svg', dockGap());
for (const [k, fn] of Object.entries(particles)) write(`particles/${k}.svg`, fn());
// sanity: forbidden content in what we wrote
const mine = [...LVLS.flatMap(L => ['sky', 'far', 'dock', 'water', 'reef'].map(n => `levels/${L}/${n}.svg`)), 'dock_gap.svg', ...Object.keys(particles).map(k => `particles/${k}.svg`)];
for (const rel of mine) {
  const s = fs.readFileSync(path.join(OUT, rel), 'utf8');
  if (/<text|<script|<image|href=|@import|font-family|NaN|undefined/i.test(s)) throw new Error('forbidden content in ' + rel);
}
console.log('environment art written to', OUT, `(${mine.length} files)`);
