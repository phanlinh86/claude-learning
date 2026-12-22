// Bibo's City Rocket: city-skyline environment + particle art generator (100 % original, procedurally laid-out flat SVG).
// Usage: node tools/art_env.js          Preview scenes + seam proof + RECIPE: node tools/env_scenes.js
// Writes game/assets/default/env/{far,mid}_{spring,summer,autumn,winter}.svg, env/{sun,moon,cloud_a,cloud_b}.svg and
// game/assets/default/particles/{mote,sparkle,star,leaf,petal,butterfly,snow,confetti_a,confetti_b,dot,firefly,dust,mist}.svg.
// (DESIGN §0 CITY DELTA, §3, §4.4)
//
// Look: Bibo lives on a rooftop in a calm, friendly city.
//   far  = a hazy skyline far away in blue-grey / cream: slim towers, a TV tower with a round pod, a little suspension bridge,
//          a clock tower, and a solid band of far roofs (seasonal: snow lines on every flat top in winter, lit dots at dusk).
//   mid  = two rows of townhouses / apartment blocks with window grids, gables, chimneys, water tanks on legs, rooftop pot
//          plants, and street trees between the houses (spring blossom / summer green / autumn ochre / winter bare + snow).
//   The near street (shops, lamps, trees) + Bibo's building are canvas code (game/js/city_art.js).
// Colour rule (DESIGN §3): calm, muted, greyer / creamier than every answer colour; aerial haze towards the season's sky.
// All 4 seasons share ONE layout (only palette + seasonal dressing change) so the 2.5 s mood crossfade never "jumps".
//
// Tiling: every edge line is a sum of sines with INTEGER periods over W (f(0) = f(W)); every object that crosses x = 0 / 1200 is
// drawn again at x ± 1200 (wrap()); window patterns use userSpace periods that divide 1200, so both edges match pixel for
// pixel (docs/art/env_seams.png).
//
// Layer anchors (unchanged from the jungle build, env_scenes.js envLayout() has the screen maths):
//   far 0 0 1200 720 : transparent top; TV-tower tip ≈ 236, tall towers ≈ 300…470, clock-tower spire ≈ 352, bridge pylons
//                      ≈ 430, near-far blocks ≈ 450…520, solid roof band from FAR_SOLID = 540 down. Row FAR_BASE = 640 sits on
//                      mid row MID_FAR = 150 (hidden behind the mid houses).
//   mid 0 0 1200 300 : transparent top; water tanks / back apartment tops ≈ 18…80, front townhouse roofs ≈ 74…118, solid from
//                      MID_SOLID = 126 down. Row MID_BASE = 300 sits ROWS.midDrop (40) px below layout.canopyY.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const W = 1200;
const MOODS = ['spring', 'summer', 'autumn', 'winter'];
const FAR_SOLID = 540, FAR_BASE = 640, FAR_TOP = 300, MID_FAR = 150, MID_SOLID = 126, MID_BASE = 300, MID_DROP = 40;
const f = n => (Math.round(n * 10) / 10).toString();

// ---------------- helpers ----------------
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const wave = terms => x => terms.reduce((s, [a, k, p]) => s + a * Math.sin(2 * Math.PI * k * x / W + p), 0);   // k integer → periodic
const P = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const circ = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${extra}/>`;
const ell = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${extra}/>`;
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}"${extra}/>`;
const strokeP = (d, col, w, extra = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const OL = (col, w) => ` stroke="${col}" stroke-width="${f(w)}" stroke-linejoin="round" stroke-linecap="round"`;
const poly = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z';
const rot = (x, y, a) => ` transform="rotate(${f(a)} ${f(x)} ${f(y)})"`;
const stops = s => s.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a !== 1 ? ` stop-opacity="${f(a)}"` : ''}/>`).join('');
const rg = (id, s, extra = '') => `<radialGradient id="${id}"${extra}>${stops(s)}</radialGradient>`;
function svg(w, h, body, defs = '', comment = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${comment ? `<!-- ${comment} -->` : ''}${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
}
function wrap(x, half, fn) { let o = fn(x); if (x + half > W) o += fn(x - W); if (x - half < 0) o += fn(x + W); return o; }
/** closed path of a periodic edge y(x) filled down to `bottom` */
function bandD(yf, bottom, step = 6) { const pts = [[-4, bottom], [-4, yf(0)]]; for (let x = 0; x <= W; x += step) pts.push([x, yf(x)]); pts.push([W + 4, yf(W)], [W + 4, bottom]); return poly(pts); }
const hex = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
const mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase();

// ---------------- palettes (DESIGN §0 + §3) ----------------
// sky per season: [[offset, colour]…] from y 0 to layout.canopyY (render's gradient). winter = DESIGN §0 exact (NOT a night sky)
const SKY = {
  spring: [[0, '#A9D3EA'], [0.62, '#E4EADF'], [1, '#F8E6CC']],    // soft blue → peach
  summer: [[0, '#80C2E6'], [1, '#DCEFF3']],                       // clear warm blue
  autumn: [[0, '#A89CC8'], [0.55, '#E2C0B8'], [1, '#F4D3AE']],     // lilac → rose-beige → apricot afternoon
  winter: [[0, '#AFC3D6'], [1, '#E4ECF2']],                       // pale grey-blue (DESIGN exact)
};
const skyTop = m => SKY[m][0][1], skyBot = m => SKY[m][SKY[m].length - 1][1];
// what distance fades into (≈ the lower sky); the grade is a season colour wash over everything
const HAZE = { spring: '#ECE6DC', summer: '#D6EAF1', autumn: '#EBD3C4', winter: '#E0E8F0' };
const GRADE = { spring: ['#FFE6D4', 0.05], summer: ['#FFFFFF', 0], autumn: ['#EDB98E', 0.11], winter: ['#C9D5E4', 0.12] };
const RIM = { spring: '#FFF4E4', summer: '#FFFBEE', autumn: '#FFE2BE', winter: '#FFFFFF' };
const HAZE_AMT = { far0: 0.6, far1: 0.46, far2: 0.36, mid0: 0.26, mid1: 0.12 };
function tone(base, layer, m) { const c = mix(base, HAZE[m], HAZE_AMT[layer]); const [g, t] = GRADE[m]; return t ? mix(c, g, t) : c; }
// day base colours: muted cream / sand / blue-grey / sage / dusty rose-beige facades; terracotta + slate roofs
const BASE = {
  cream: '#E8DCC6', sand: '#DCC9A8', stone: '#C9C1B4', bluegrey: '#A9B6C2', slate: '#8F9AA6', teal: '#9DB6B2', sage: '#BCC7AE',
  rose: '#DCC0B2', brick: '#B88A78', terra: '#BE8E76', roofGrey: '#9DA0A6', ink: '#7A7680', glass: '#B9CBD2', glassSh: '#9FB4BE',
  white: '#F6F2EA', iron: '#6E7276', tank: '#B9A68C', tankSh: '#9E8C74', plant: '#94AE82', plantSh: '#7D9870', pot: '#C49A7E',
};
const TREE = {   // street trees per season (DESIGN §0): never answer green / orange / pink
  spring: { c: '#F1D3D3', s: '#E2BCBC', hi: '#FBEAE6', leaf: '#B9CC9E', trunk: '#8C7262' },
  summer: { c: '#8FB07A', s: '#7B9C69', hi: '#AEC897', leaf: '#8FB07A', trunk: '#80664F' },
  autumn: { c: '#C9A060', s: '#B8875A', hi: '#DDBE84', leaf: '#C9A060', trunk: '#80664F' },
  winter: { c: null, s: null, hi: null, leaf: null, trunk: '#8A7768' },
};
const SNOW = '#FBFCFE', SNOW_SH = '#D9E2EC';
const LIT = '#F6DCA0';   // warm lit window (winter dusk)
function pal(layer, m) { const o = {}; for (const [k, v] of Object.entries(BASE)) o[k] = tone(v, layer, m); o.rim = mix(RIM[m], HAZE[m], HAZE_AMT[layer] * 0.4); const T = TREE[m]; o.tree = {}; for (const [k, v] of Object.entries(T)) o.tree[k] = v && tone(v, layer, m); o.snow = mix(SNOW, HAZE[m], HAZE_AMT[layer] * 0.3); o.snowSh = mix(SNOW_SH, HAZE[m], HAZE_AMT[layer] * 0.3); o.lit = mix(LIT, HAZE[m], HAZE_AMT[layer] * 0.5); return o; }
const RIMDIR = { spring: -1, summer: 0, autumn: 1, winter: -1 };   // the side the light comes from
/** a snow cap on a flat top from x0 to x1 at y (rounded, little drips) */
function snowCap(x0, x1, y, C, th = 5) {
  const w = x1 - x0; let d = `M${f(x0 - 2)} ${f(y + 1)}Q${f(x0 - 2)} ${f(y - th)} ${f(x0 + 4)} ${f(y - th)}L${f(x1 - 4)} ${f(y - th)}Q${f(x1 + 2)} ${f(y - th)} ${f(x1 + 2)} ${f(y + 1)}`;
  const n = Math.max(1, Math.round(w / 22));
  for (let i = n; i >= 0; i--) { const x = x0 + (i / n) * w; d += `L${f(x)} ${f(y + 1 + (i % 2 ? th * 0.55 : 0))}`; }
  return P(d + 'Z', C.snow) + strokeP(`M${f(x0 + 2)} ${f(y + 1.2)}L${f(x1 - 2)} ${f(y + 1.2)}`, C.snowSh, 1.2, ' opacity="0.8"');
}
/** a snow cap along a gable (apex x, top y, half width hw, roof height rh) */
function snowGable(x, top, hw, rh, C) {
  const t = 5;
  return P(`M${f(x - hw - 2)} ${f(top + rh + 1)}L${f(x)} ${f(top - 2)}L${f(x + hw + 2)} ${f(top + rh + 1)}L${f(x + hw - 4)} ${f(top + rh + 2)}L${f(x)} ${f(top + t + 2)}L${f(x - hw + 4)} ${f(top + rh + 2)}Z`, C.snow);
}

// =====================================================================================================
// FAR (0 0 1200 720)
// =====================================================================================================
// back towers [x centre, width, top, roof kind]; kinds: flat | step | ant (antenna) | dome
const TOWERS = [[60, 54, 380, 'step'], [150, 40, 430, 'flat'], [400, 60, 342, 'ant'], [470, 44, 410, 'flat'], [590, 46, 446, 'dome'],
  [905, 58, 372, 'step'], [980, 42, 420, 'ant'], [1060, 66, 356, 'flat'], [1135, 40, 440, 'dome']];
const TV = { x: 250, tip: 236, pod: 330 };
const CLOCK = { x: 830, top: 352 };
const BRIDGE = { x0: 620, x1: 800, deck: 528, top: 432 };
function far(m) {
  const C0 = pal('far0', m), C1 = pal('far1', m), C2 = pal('far2', m), win = m === 'winter', dir = RIMDIR[m];
  let o = '', defs = '';
  // window patterns (period 10 × 14 → divides 1200): faint lighter windows; winter: a few warm dots
  defs += `<pattern id="w0" patternUnits="userSpaceOnUse" x="0" y="0" width="10" height="14"><rect x="3" y="4" width="4" height="6" fill="${mix(C0.bluegrey, '#FFFFFF', 0.35)}" opacity="0.55"/></pattern>`;
  defs += `<pattern id="w1" patternUnits="userSpaceOnUse" x="0" y="0" width="12" height="15"><rect x="3.5" y="4" width="5" height="7" fill="${win ? C1.lit : mix(C1.cream, '#FFFFFF', 0.4)}" opacity="${win ? 0.8 : 0.6}"/></pattern>`;
  // 1. back towers (hazy blue-grey)
  const R0 = rng(3);
  for (const [x, w, top, kind] of TOWERS) {
    const col = R0() < 0.5 ? C0.bluegrey : C0.stone, sh = mix(col, C0.slate, 0.35), hw = w / 2;
    o += wrap(x, hw + 10, X => {
      let s = rect(X - hw, top, w, 720 - top, col) + rect(X - hw, top + 8, w, 720 - top, 'url(#w0)');
      s += rect(dir < 0 ? X + hw * 0.4 : X - hw, top, hw * 0.6, 720 - top, sh, ' opacity="0.55"');
      if (kind === 'step') s += rect(X - hw * 0.62, top - 22, w * 0.62, 24, col) + rect(X - hw * 0.3, top - 38, w * 0.3, 18, col);
      if (kind === 'ant') s += rect(X - hw * 0.5, top - 14, w * 0.5, 16, col) + rect(X - 1.5, top - 54, 3, 42, col) + circ(X, top - 56, 3, col);
      if (kind === 'dome') s += P(`M${f(X - hw)} ${f(top + 1)}Q${f(X - hw)} ${f(top - hw * 0.9)} ${f(X)} ${f(top - hw * 0.95)}Q${f(X + hw)} ${f(top - hw * 0.9)} ${f(X + hw)} ${f(top + 1)}Z`, col);
      if (win) {
        if (kind === 'step') s += snowCap(X - hw * 0.3, X + hw * 0.3, top - 38, C0, 3) + snowCap(X - hw * 0.62, X - hw * 0.3, top - 22, C0, 3) + snowCap(X + hw * 0.3, X + hw * 0.62, top - 22, C0, 3) + snowCap(X - hw, X - hw * 0.62, top, C0, 3) + snowCap(X + hw * 0.62, X + hw, top, C0, 3);
        else if (kind === 'flat') s += snowCap(X - hw, X + hw, top, C0, 4);
        else if (kind === 'ant') s += snowCap(X - hw * 0.5, X + hw * 0.5, top - 14, C0, 3);
        else s += P(`M${f(X - hw * 0.7)} ${f(top - hw * 0.55)}Q${f(X)} ${f(top - hw * 1.15)} ${f(X + hw * 0.7)} ${f(top - hw * 0.55)}Q${f(X)} ${f(top - hw * 0.8)} ${f(X - hw * 0.7)} ${f(top - hw * 0.55)}Z`, C0.snow);
      }
      return s;
    });
  }
  // 2. the TV tower: a slim tapering shaft, a round pod with a ring of windows, a needle
  {
    const { x, tip, pod } = TV, col = C0.cream, sh = mix(C0.cream, C0.slate, 0.3);
    o += P(`M${f(x - 7)} 720L${f(x - 4)} ${f(pod + 20)}L${f(x + 4)} ${f(pod + 20)}L${f(x + 7)} 720Z`, col);
    o += P(`M${f(x + 1)} 720L${f(x + 1)} ${f(pod + 20)}L${f(x + 4)} ${f(pod + 20)}L${f(x + 7)} 720Z`, sh, ' opacity="0.6"');
    o += ell(x, pod + 14, 13, 6, sh) + ell(x, pod, 20, 17, col) + P(`M${f(x - 20)} ${f(pod)}Q${f(x)} ${f(pod + 8)} ${f(x + 20)} ${f(pod)}Q${f(x + 18)} ${f(pod + 14)} ${f(x)} ${f(pod + 17)}Q${f(x - 18)} ${f(pod + 14)} ${f(x - 20)} ${f(pod)}Z`, sh);
    o += rect(x - 17, pod - 4, 34, 5, mix(C0.bluegrey, '#FFFFFF', win ? 0 : 0.25), ' rx="2.5"');
    if (win) o += rect(x - 15, pod - 3, 30, 3, C0.lit, ' rx="1.5" opacity="0.85"');
    o += rect(x - 2, pod - 34, 4, 20, col) + rect(x - 1, tip, 2, pod - 30 - tip, col) + circ(x, tip, 2.2, mix(C0.rose, C0.cream, 0.3));
    if (win) o += P(`M${f(x - 18)} ${f(pod - 8)}Q${f(x)} ${f(pod - 22)} ${f(x + 18)} ${f(pod - 8)}Q${f(x)} ${f(pod - 15)} ${f(x - 18)} ${f(pod - 8)}Z`, C0.snow);
  }
  // 3. the little suspension bridge (two pylons, a sagging cable, hangers, the deck)
  {
    const { x0, x1, deck, top } = BRIDGE, col = C1.teal, sh = mix(C1.teal, C1.slate, 0.35), ca = mix(C1.teal, C1.slate, 0.2);
    let s = '';
    const pa = x0 + 36, pb = x1 - 36;
    // cables: side spans + the main sag
    const cab = `M${f(x0 - 30)} ${f(deck - 4)}Q${f((x0 - 30 + pa) / 2)} ${f(deck - 20)} ${f(pa)} ${f(top + 8)}Q${f((pa + pb) / 2)} ${f(deck + 60)} ${f(pb)} ${f(top + 8)}Q${f((pb + x1 + 30) / 2)} ${f(deck - 20)} ${f(x1 + 30)} ${f(deck - 4)}`;
    s += strokeP(cab, ca, 2.4);
    for (let x = pa + 12; x < pb; x += 12) { const u = (x - pa) / (pb - pa), y = (1 - u) * (1 - u) * (top + 8) + 2 * u * (1 - u) * (deck + 60) + u * u * (top + 8); s += rect(x - 0.6, y, 1.2, deck - y, ca, ' opacity="0.8"'); }
    for (const px of [pa, pb]) { s += rect(px - 7, top, 14, 720 - top, col) + rect(px + (dir < 0 ? 1 : -7), top, 6, 720 - top, sh, ' opacity="0.6"') + rect(px - 9, top - 4, 18, 8, col, ' rx="2"') + rect(px - 7, top + 30, 14, 5, sh); if (win) s += snowCap(px - 9, px + 9, top - 4, C1, 3); }
    s += rect(x0 - 40, deck, x1 - x0 + 80, 8, col) + rect(x0 - 40, deck + 8, x1 - x0 + 80, 3, sh);
    if (win) s += snowCap(x0 - 40, x1 + 40, deck, C1, 3);
    o += s;
  }
  // 4. near-far blocks (a step clearer, with window grids), a gap left for the bridge
  const R1 = rng(17), hb = wave([[14, 3, 0.7], [8, 7, 2.1]]);
  for (let x = 10; x < W; x += 0) {
    const w = 46 + R1() * 40, top = 470 + hb(x) + R1() * 34, kind = R1();
    if (x + w > BRIDGE.x0 - 20 && x < BRIDGE.x1 + 20) { x = BRIDGE.x1 + 20; continue; }
    const col = [C1.cream, C1.sand, C1.bluegrey, C1.stone, C1.rose][(R1() * 5) | 0], sh = mix(col, C1.slate, 0.3);
    const X0 = x;
    o += wrap(X0 + w / 2, w / 2 + 12, X => {
      const xl = X - w / 2;
      let s = rect(xl, top, w, 720 - top, col) + rect(xl + 4, top + 10, w - 8, 720 - top, 'url(#w1)');
      s += rect(dir < 0 ? xl + w * 0.78 : xl, top, w * 0.22, 720 - top, sh, ' opacity="0.5"');
      if (kind < 0.35) { s += P(`M${f(xl - 3)} ${f(top + 1)}L${f(X)} ${f(top - w * 0.32)}L${f(xl + w + 3)} ${f(top + 1)}Z`, mix(C1.terra, C1.slate, 0.2)); if (win) s += snowGable(X, top - w * 0.32, w / 2 + 3, w * 0.32, C1); }
      else { s += rect(xl - 2, top - 3, w + 4, 5, mix(col, C1.white, 0.3)); if (kind > 0.75) s += rect(X + w * 0.12, top - 18, 12, 15, C1.tank) + rect(X + w * 0.12 + 2, top - 22, 8, 4, C1.tankSh); if (win) s += snowCap(xl - 2, xl + w + 2, top - 3, C1, 4); }
      return s;
    });
    x += w + 4 + R1() * 26;
  }
  // 5. the clock tower (in front of the blocks): a slim stone tower, a round clock face, a pointed roof
  {
    const { x, top } = CLOCK, col = C1.cream, sh = mix(C1.cream, C1.slate, 0.3), roof = mix(C1.terra, C1.slate, 0.25);
    o += rect(x - 20, top + 54, 40, 720 - top, col) + rect(x + (dir < 0 ? 6 : -20), top + 54, 14, 720 - top, sh, ' opacity="0.6"');
    o += rect(x - 24, top + 52, 48, 7, sh) + rect(x - 23, top + 100, 46, 6, sh);
    o += circ(x, top + 78, 15, mix(C1.white, C1.cream, 0.2), OL(sh, 2.5)) + strokeP(`M${f(x)} ${f(top + 78)}L${f(x)} ${f(top + 68)}M${f(x)} ${f(top + 78)}L${f(x + 7)} ${f(top + 81)}`, C1.ink, 2);
    o += rect(x - 6, top + 122, 12, 20, sh, ' rx="6"') + rect(x - 6, top + 160, 12, 20, sh, ' rx="6"');
    o += P(`M${f(x - 25)} ${f(top + 54)}L${f(x)} ${f(top)}L${f(x + 25)} ${f(top + 54)}Z`, roof) + rect(x - 1, top - 14, 2, 16, roof) + circ(x, top - 15, 2.5, roof);
    if (win) o += snowGable(x, top, 25, 54, C1) + snowCap(x - 24, x + 24, top + 100, C1, 3);
  }
  // 6. the far roof band (solid from FAR_SOLID): little gables, chimneys, domes
  const band = wave([[5, 4, 0.3], [3, 11, 1.7], [2, 23, 0.4]]);
  const yb = x => 528 + band(x);
  o += P(bandD(yb, 720, 6), C2.stone);
  const R2 = rng(29);
  for (let x = 0; x < W; x += 34 + R2() * 30) {
    const w = 26 + R2() * 26, top = yb(x) - 8 - R2() * 18, k = R2(), col = [C2.cream, C2.sand, C2.stone, C2.rose, C2.bluegrey][(R2() * 5) | 0];
    o += wrap(x, w / 2 + 6, X => {
      let s = rect(X - w / 2, top, w, 720 - top, col);
      if (k < 0.45) { s += P(`M${f(X - w / 2 - 2)} ${f(top + 1)}L${f(X)} ${f(top - w * 0.36)}L${f(X + w / 2 + 2)} ${f(top + 1)}Z`, mix(C2.terra, C2.stone, 0.25)); if (win) s += snowGable(X, top - w * 0.36, w / 2 + 2, w * 0.36, C2); }
      else if (win) s += snowCap(X - w / 2, X + w / 2, top, C2, 3);
      if (k > 0.8) s += rect(X + w * 0.2, top - 10, 5, 10, mix(col, C2.brick, 0.4));
      s += rect(X - w / 2 + 4, top + 8, w - 8, 720 - top, 'url(#w1)', ' opacity="0.6"');
      return s;
    });
  }
  o += rect(-4, FAR_SOLID + 26, W + 8, 720 - FAR_SOLID - 26, C2.stone, ' opacity="0.65"');
  return svg(W, 720, o, defs, `sky ${skyTop(m)} ${skyBot(m)}`);
}

// =====================================================================================================
// MID (0 0 1200 300)
// =====================================================================================================
function windows(xl, w, top, bottom, C, R, lit, cw = 24, rh = 30) {
  // a grid of tall windows with a sill (and shutters on some houses); lit = chance of a warm window
  const n = Math.max(1, Math.floor((w - 10) / cw)), gap = (w - n * cw) / 2;
  let s = '';
  for (let y = top; y + 18 < bottom; y += rh) for (let i = 0; i < n; i++) {
    const x = xl + gap + i * cw + cw / 2;
    const on = R() < lit;
    s += rect(x - 6, y, 12, 17, on ? C.lit : C.glass, ' rx="2"') + rect(x - 6, y, 12, 6, on ? mix(C.lit, '#FFFFFF', 0.3) : C.glassSh, ' rx="2" opacity="0.6"');
    s += rect(x - 8, y + 17, 16, 2.6, C.white);
  }
  return s;
}
function treeMid(x, base, s, C, m, R) {
  // a street tree between houses: trunk + crown (blossom / green / ochre) or bare branches with snow
  const T = C.tree;
  let o = P(`M${f(x - 4 * s)} ${f(base)}L${f(x - 2.5 * s)} ${f(base - 44 * s)}L${f(x + 2.5 * s)} ${f(base - 44 * s)}L${f(x + 4 * s)} ${f(base)}Z`, T.trunk);
  const cy = base - 62 * s, r = 26 * s;
  if (m === 'winter') {
    const br = [[0, -44, -16, -78], [0, -50, 14, -82], [-6, -60, -24, -70], [6, -62, 24, -72], [0, -44, 2, -88]];
    let d = ''; for (const [x0, y0, x1, y1] of br) d += `M${f(x + x0 * s)} ${f(base + y0 * s)}Q${f(x + (x0 + x1) * 0.5 * s)} ${f(base + (y0 + y1) * 0.5 * s - 4)} ${f(x + x1 * s)} ${f(base + y1 * s)}`;
    o += strokeP(d, T.trunk, 2.6 * s);
    for (const [, , x1, y1] of br) o += ell(x + x1 * s, base + y1 * s - 1, 4 * s, 2 * s, C.snow);
    return o;
  }
  const lumps = [[0, 0, 1], [-0.7, 0.3, 0.7], [0.7, 0.3, 0.7], [-0.35, -0.45, 0.68], [0.4, -0.4, 0.66]];
  for (const [dx, dy, k] of lumps) o += circ(x + dx * r, cy + dy * r, r * k * 0.82, T.s);
  for (const [dx, dy, k] of lumps) o += circ(x + dx * r - 1.5, cy + dy * r - 2.5, r * k * 0.7, T.c);
  o += ell(x - r * 0.35, cy - r * 0.45, r * 0.3, r * 0.16, T.hi, rot(x - r * 0.35, cy - r * 0.45, -25));
  if (m === 'spring') for (let i = 0; i < 4; i++) o += ell(x + (R() - 0.5) * r * 1.6, cy + (R() - 0.2) * r, 3 * s, 1.8 * s, T.leaf, rot(x, cy, R() * 180));
  return o;
}
function mid(m) {
  const B = MID_BASE, C0 = pal('mid0', m), C1 = pal('mid1', m), win = m === 'winter', dir = RIMDIR[m];
  let o = '';
  // 1. back row: apartment blocks (taller, hazier) with water tanks and rooftop plants
  const hb = wave([[8, 2, 1.1], [5, 5, 0.2]]);
  o += P(bandD(x => 92 + hb(x) * 0.4, B, 8), C0.stone);
  const R0 = rng(5);
  for (let x = 0; x < W;) {
    const w = 70 + R0() * 50, top = 34 + hb(x) + R0() * 30, col = [C0.cream, C0.bluegrey, C0.sand, C0.stone, C0.rose][(R0() * 5) | 0], deco = R0();
    const lit = win ? 0.28 : 0, seed = (R0() * 1e9) | 0;
    o += wrap(x + w / 2, w / 2 + 16, X => {
      const xl = X - w / 2, r = rng(seed);
      let s = rect(xl, top, w, B - top, col) + rect(dir < 0 ? xl + w * 0.8 : xl, top, w * 0.2, B - top, mix(col, C0.slate, 0.3), ' opacity="0.45"');
      s += rect(xl - 3, top - 4, w + 6, 6, mix(col, C0.white, 0.35));
      s += windows(xl + 4, w - 8, top + 12, 210, C0, r, lit, 20, 26);
      if (deco < 0.4) {   // a water tank on legs
        const tx = xl + w * 0.3;
        s += strokeP(`M${f(tx - 7)} ${f(top - 4)}L${f(tx - 5)} ${f(top - 14)}M${f(tx + 7)} ${f(top - 4)}L${f(tx + 5)} ${f(top - 14)}`, C0.iron, 1.6);
        s += rect(tx - 10, top - 34, 20, 21, C0.tank, ' rx="3"') + rect(tx + 2, top - 34, 8, 21, C0.tankSh, ' rx="3" opacity="0.7"') + P(`M${f(tx - 11)} ${f(top - 33)}L${f(tx)} ${f(top - 42)}L${f(tx + 11)} ${f(top - 33)}Z`, mix(C0.tankSh, C0.slate, 0.3));
        if (win) s += P(`M${f(tx - 12)} ${f(top - 32)}L${f(tx)} ${f(top - 44)}L${f(tx + 12)} ${f(top - 32)}L${f(tx)} ${f(top - 38)}Z`, C0.snow);
      } else if (deco < 0.7) {   // rooftop pot plants
        for (const k of [0.62, 0.8]) { const px = xl + w * k; s += rect(px - 5, top - 10, 10, 7, C0.pot, ' rx="1.5"') + circ(px, top - 14, 7, win ? C0.plantSh : C0.plant) + (win ? ell(px, top - 19, 6, 3, C0.snow) : ''); }
      }
      if (win) s += snowCap(xl - 3, xl + w + 3, top - 4, C0, 4);
      return s;
    });
    x += w + 6 + R0() * 20;
  }
  // 2. front row: townhouses (gables / flat roofs, chimneys, shutters), with street trees between some of them
  const hf = wave([[6, 3, 0.4], [4, 7, 1.9]]);
  o += P(bandD(x => MID_SOLID - 4 + hf(x) * 0.3, B, 8), C1.stone);
  const R1 = rng(9);
  const trees = [];
  for (let x = 0; x < W;) {
    const w = 64 + R1() * 40, top = 92 + hf(x) + R1() * 16, kind = R1(), col = [C1.cream, C1.sand, C1.sage, C1.rose, C1.bluegrey, C1.cream][(R1() * 6) | 0];
    const shut = R1() < 0.5, lit = win ? 0.4 : 0, seed = (R1() * 1e9) | 0;
    o += wrap(x + w / 2, w / 2 + 14, X => {
      const xl = X - w / 2, r = rng(seed), sh = mix(col, C1.slate, 0.3);
      let s = rect(xl, top, w, B - top, col, OL(mix(col, C1.ink, 0.35), 1.6));
      s += rect(dir < 0 ? xl + w * 0.82 : xl, top, w * 0.18, B - top, sh, ' opacity="0.4"');
      if (kind < 0.45) {   // gable roof (terracotta / slate) + a round attic window
        const rh = w * 0.34, rc = kind < 0.25 ? C1.terra : C1.roofGrey;
        s += P(`M${f(xl - 5)} ${f(top + 2)}L${f(X)} ${f(top - rh)}L${f(xl + w + 5)} ${f(top + 2)}Z`, rc, OL(mix(rc, C1.ink, 0.35), 1.6));
        s += P(`M${f(X)} ${f(top - rh)}L${f(xl + w + 5)} ${f(top + 2)}L${f(X + 4)} ${f(top + 2)}Z`, mix(rc, C1.ink, 0.15), ' opacity="0.5"');
        s += circ(X, top - rh * 0.4, 4.5, win ? C1.lit : C1.glass, OL(C1.white, 1.6));
        s += rect(X + w * 0.22, top - rh * 0.7, 7, 14, mix(C1.brick, col, 0.2));
        if (win) s += snowGable(X, top - rh, w / 2 + 5, rh, C1) + snowCap(X + w * 0.22, X + w * 0.22 + 7, top - rh * 0.7, C1, 3);
      } else {             // flat roof with a cornice, a chimney or a pot plant
        s += rect(xl - 4, top - 5, w + 8, 7, mix(col, C1.white, 0.4), OL(mix(col, C1.ink, 0.3), 1.2));
        if (kind > 0.75) s += rect(xl + w * 0.15, top - 18, 8, 13, mix(C1.brick, col, 0.2)) + rect(xl + w * 0.15 - 1.5, top - 20, 11, 3, mix(C1.brick, C1.ink, 0.2));
        else s += rect(xl + w * 0.7 - 5, top - 13, 10, 8, C1.pot, ' rx="1.5"') + circ(xl + w * 0.7, top - 17, 7.5, win ? C1.plantSh : C1.plant) + circ(xl + w * 0.7 - 3, top - 19, 3, mix(C1.plant, C1.white, 0.3));
        if (win) s += snowCap(xl - 4, xl + w + 4, top - 5, C1, 5) + (kind > 0.75 ? snowCap(xl + w * 0.15 - 1.5, xl + w * 0.15 + 9.5, top - 20, C1, 3) : ell(xl + w * 0.7, top - 23, 6, 3, C1.snow));
      }
      // windows (with teal shutters on some)
      const n = Math.max(1, Math.floor((w - 12) / 26)), gap = (w - n * 26) / 2;
      for (let y = top + 12; y + 20 < 272; y += 34) for (let i = 0; i < n; i++) {
        const cx = xl + gap + i * 26 + 13, on = r() < lit;
        s += rect(cx - 6.5, y, 13, 19, on ? C1.lit : C1.glass, ' rx="2"' + OL(C1.white, 1.4));
        s += rect(cx - 6.5, y, 13, 7, on ? mix(C1.lit, '#FFFFFF', 0.3) : C1.glassSh, ' rx="2" opacity="0.55"');
        if (shut) s += rect(cx - 11, y, 4, 19, C1.teal, ' rx="1"') + rect(cx + 7, y, 4, 19, C1.teal, ' rx="1"');
        s += rect(cx - 8.5, y + 19, 17, 3, C1.white);
      }
      return s;
    });
    if (R1() < 0.5) trees.push(x + w + 3);
    x += w + 8 + R1() * 6;
  }
  const Rt = rng(41);
  for (const tx of trees) { const s = 0.9 + Rt() * 0.25, seed = (Rt() * 1e9) | 0; o += wrap(tx, 40, X => treeMid(X, 200, s, C1, m, rng(seed))); }
  // 3. deeper base (hidden behind the near street, keeps the bottom opaque)
  o += rect(-4, 220, W + 8, B - 220, C1.stone, ' opacity="0.6"');
  return svg(W, B, o, '', `sky ${skyTop(m)} ${skyBot(m)}`);
}

// =====================================================================================================
// SKY: sun, moon, clouds
// =====================================================================================================
function sun() {
  const d = rg('h', [[0, '#FFF6DC', 0.9], [0.45, '#FFF2CF', 0.4], [1, '#FFF2CF', 0]]);
  let rays = '';
  for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, r0 = 56, r1 = k % 2 ? 70 : 76, w = 0.12; rays += `M${f(100 + Math.cos(a - w) * r0)} ${f(100 + Math.sin(a - w) * r0)}Q${f(100 + Math.cos(a) * (r1 + 4))} ${f(100 + Math.sin(a) * (r1 + 4))} ${f(100 + Math.cos(a + w) * r0)} ${f(100 + Math.sin(a + w) * r0)}Z`; }
  return svg(200, 200, circ(100, 100, 98, 'url(#h)') + P(rays, '#FFF0C4', ' opacity="0.9"') + circ(100, 100, 48, '#FFF1C6', OL('#F2D9A0', 4)) + circ(100, 100, 40, '#FFF7DE') +
    ell(86, 84, 13, 8, '#FFFFFF', ' opacity="0.85"' + rot(86, 84, -35)), d, 'sun: centre (100,100), soft rounded rays, no face');
}
function moon() {
  const d = rg('mg', [[0, '#E9F0FF', 0.55], [0.5, '#C9D8F2', 0.18], [1, '#C9D8F2', 0]]) +
    `<mask id="cr" maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="200"><rect width="200" height="200" fill="#000"/><circle cx="100" cy="100" r="46" fill="#FFF"/></mask>`;
  let b = circ(100, 100, 98, 'url(#mg)');
  b += '<g mask="url(#cr)">' + circ(100, 100, 46, '#F4EDD2') + circ(124, 90, 44, '#E2DDC8', ' opacity="0.55"') + circ(92, 106, 40, '#FBF6E4') +
    circ(80, 88, 7, '#EAE2C4') + circ(104, 124, 5.5, '#EAE2C4') + circ(70, 116, 3.6, '#EAE2C4') + circ(114, 78, 4, '#E6DEC2') + '</g>';
  b += circ(100, 100, 46, 'none', OL('#DCD2B2', 2.5));
  b += ell(84, 80, 10, 6, '#FFFFFF', ' opacity="0.75"' + rot(84, 80, -35));
  return svg(200, 200, b, d, 'moon: centre (100,100), disc r 46, cool halo, no face (kept for an optional winter-dusk moon)');
}
function cloud(type) {
  // white art (render tints it per season with a 'source-atop' overlay); soft cool-grey shade, no outline
  const blobs = type === 'a' ? [[66, 92, 34], [112, 70, 46], [166, 60, 44], [212, 80, 36], [250, 98, 26], [38, 106, 22]] : [[60, 96, 26], [98, 78, 34], [146, 70, 40], [194, 84, 32], [234, 100, 22], [32, 108, 16]];
  let sh = '', lit = '', hi = '';
  for (const [x, y, r] of blobs) { sh += circ(x, y, r, '#E4E9F1'); lit += circ(x - r * 0.1, y - r * 0.14, r * 0.86, '#FFFFFF'); if (r > 30) hi += ell(x - r * 0.34, y - r * 0.44, r * 0.3, r * 0.14, '#FFFFFF', rot(x - r * 0.34, y - r * 0.44, -26)); }
  const base = P('M22 104Q20 126 46 126L258 126Q282 126 280 106L276 96L24 96Z', '#E4E9F1') + P('M26 102Q26 118 48 118L254 118Q276 118 274 104L270 96L28 96Z', '#FFFFFF');
  return svg(300, 140, sh + base + lit + hi, '', `cloud_${type}: centre (150,70)`);
}

// =====================================================================================================
// PARTICLES (0 0 32 32; mist 0 0 64 32)
// =====================================================================================================
function particles() {
  const out = {};
  out.mist = svg(64, 32, ell(32, 17, 31, 12, 'url(#m)') + ell(22, 15, 16, 8, 'url(#m)') + ell(44, 18, 16, 8, 'url(#m)'),
    rg('m', [[0, '#FFFFFF', 0.7], [0.6, '#FFFFFF', 0.3], [1, '#FFFFFF', 0]]));
  out.mote = svg(32, 32, circ(16, 16, 15, 'url(#m)') + circ(16, 16, 3, '#FFFBEE', ' opacity="0.9"'), rg('m', [[0, '#FFF7E2', 0.8], [0.4, '#FFF1D4', 0.3], [1, '#FFF1D4', 0]]));
  out.sparkle = svg(32, 32, circ(16, 16, 15, 'url(#k)') + P('M16 1Q17.7 14.3 31 16Q17.7 17.7 16 31Q14.3 17.7 1 16Q14.3 14.3 16 1Z', '#FFF6DA') + P('M16 7.5Q16.9 15.1 24.5 16Q16.9 16.9 16 24.5Q15.1 16.9 7.5 16Q15.1 15.1 16 7.5Z', '#FFFFFF'),
    rg('k', [[0, '#FFF8E0', 0.6], [1, '#FFF8E0', 0]]));
  out.star = svg(32, 32, circ(16, 16, 15, 'url(#t)') + P('M16 3Q17.2 14.8 29 16Q17.2 17.2 16 29Q14.8 17.2 3 16Q14.8 14.8 16 3Z', '#FFF4D2') + circ(16, 16, 3.2, '#FFFFFF'),
    rg('t', [[0, '#FFF6DA', 0.5], [1, '#FFF6DA', 0]]));
  // petal: a street-tree blossom petal, muted blossom #F1D3D3 with a notched tip (calmer than answer pink)
  out.petal = svg(32, 32, `<g transform="rotate(-25 16 16)">` + P('M16 29Q7 23 7.5 13Q8.5 5 13.5 4.5L16 8L18.5 4.5Q23.5 5 24.5 13Q25 23 16 29Z', '#F4DCD8', OL('#CFAFAA', 1.4)) +
    P('M16 29Q22.5 23 24 15Q23 24 16 29Z', '#E8C6C2') + P('M16 29Q13.5 24 14 19Q16 20.5 18 19Q18.5 24 16 29Z', '#EDCFC2', ' opacity="0.8"') + ell(12, 11.5, 2, 3.4, '#FFFFFF', ' opacity="0.8"') + `</g>`);
  // leaf: an autumn street-tree leaf (rounded lobes), muted amber / ochre — never answer orange / yellow
  out.leaf = svg(32, 32, `<g transform="rotate(-20 16 16)">` +
    P('M16 3Q19 7 21.5 6.5Q22 10 26.5 10.5Q25 14 28 17Q24 18.5 24.5 22Q20.5 21 18 24.5L16 29L14 24.5Q11.5 21 7.5 22Q8 18.5 4 17Q7 14 5.5 10.5Q10 10 10.5 6.5Q13 7 16 3Z', '#D0A262', OL('#8E6A42', 1.5)) +
    P('M16 3Q19 7 21.5 6.5Q22 10 26.5 10.5Q25 14 28 17Q24 18.5 24.5 22Q20.5 21 18 24.5L16 29Z', '#BC8A58', ' opacity="0.7"') +
    strokeP('M16 31L16 7M16 18L10 12M16 18L22 12M16 23L9.5 19M16 23L22.5 19', '#8E6A42', 1.1) + ell(11.5, 12.5, 1.8, 3, '#EED6A8', ' opacity="0.8"') + `</g>`);
  // butterfly: pale aqua with cream spots (low chroma, never answer blue)
  out.butterfly = svg(32, 32, P('M15.5 15Q8 3.5 3.5 7.5Q1 13 7 16Q2 21 6.5 25Q11 27 15.5 18Z', '#BFDCDA', OL('#7FA3A2', 1.4)) +
    P('M16.5 15Q24 3.5 28.5 7.5Q31 13 25 16Q30 21 25.5 25Q21 27 16.5 18Z', '#B2D3D2', OL('#7FA3A2', 1.4)) +
    circ(7.5, 10.5, 2, '#F6F0DE') + circ(24.5, 10.5, 2, '#F6F0DE') + circ(8, 21.5, 1.4, '#F6F0DE') + circ(24, 21.5, 1.4, '#F6F0DE') +
    rect(15, 10, 2, 13, '#6E5A4C', ' rx="1"') + strokeP('M15.6 10.5Q14 7 12.5 6M16.4 10.5Q18 7 19.5 6', '#6E5A4C', 1));
  // snow: a soft six-armed snowflake, cream-white #F7FBFF with a pale blue glow #CFE3F5 (DESIGN §0)
  {
    let arms = '', tips = '';
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3 - Math.PI / 2, c = Math.cos(a), s = Math.sin(a), px = (r, o) => [16 + c * r - s * o, 16 + s * r + c * o];
      const [x1, y1] = px(11.5, 0), [b1, b2] = [px(7, 0), px(10, 3.2)], [b3] = [px(10, -3.2)];
      arms += `M16 16L${f(x1)} ${f(y1)}M${f(b1[0])} ${f(b1[1])}L${f(b2[0])} ${f(b2[1])}M${f(b1[0])} ${f(b1[1])}L${f(b3[0])} ${f(b3[1])}`;
      const t = px(12, 0); tips += circ(t[0], t[1], 1.5, '#F7FBFF');
    }
    out.snow = svg(32, 32, circ(16, 16, 15.5, 'url(#s)') + strokeP(arms, '#B9CFE3', 3.6) + strokeP(arms, '#F7FBFF', 2) + tips + circ(16, 16, 2.6, '#FFFFFF'),
      rg('s', [[0, '#CFE3F5', 0.75], [0.45, '#CFE3F5', 0.3], [1, '#CFE3F5', 0]]));
  }
  // firefly: kept for the trail / stone sparkles (a warm glowing dot)
  out.firefly = svg(32, 32, circ(16, 16, 15.5, 'url(#f)') + circ(16, 16, 4.2, '#FFF3CF') + circ(16, 16, 2.4, '#FFFFF4'),
    rg('f', [[0, '#FFEBB8', 0.85], [0.3, '#FBE3AE', 0.45], [0.7, '#F6DCA8', 0.12], [1, '#F6DCA8', 0]]));
  out.dot = svg(32, 32, circ(16, 16, 13, '#FFFFFF') + P('M3 16a13 13 0 1 0 26 0a13 13 0 1 0 -26 0ZM3.6 14.8a11.2 11.2 0 1 0 22.4 0a11.2 11.2 0 1 0 -22.4 0Z', '#DADADA', ' fill-rule="evenodd"') + ell(11.5, 11, 4.2, 2.8, '#FFFFFF', ' transform="rotate(-35 11.5 11)"'));
  out.confetti_a = svg(32, 32, `<g transform="rotate(18 16 16)"><rect x="8" y="11" width="16" height="10" rx="2.5" fill="#FFFFFF"/><rect x="8" y="16.5" width="16" height="4.5" rx="2" fill="#D8D8D8"/></g>`);
  out.confetti_b = svg(32, 32, strokeP('M5 21Q9 11 13 19T21 17T27 11', '#DADADA', 4.6) + strokeP('M5 20.3Q9 10.3 13 18.3T21 16.3T27 10.3', '#FFFFFF', 2.6));
  out.dust = svg(32, 32, circ(13, 18, 10, 'url(#d)') + circ(20, 14, 10, 'url(#d)') + circ(19, 21, 9, 'url(#d)'), rg('d', [[0, '#F7F1EA', 0.9], [0.6, '#ECE2D6', 0.45], [1, '#ECE2D6', 0]]));
  return out;
}

// =====================================================================================================
function main() {
  const env = path.join(A, 'env'), par = path.join(A, 'particles');
  fs.mkdirSync(env, { recursive: true }); fs.mkdirSync(par, { recursive: true });
  const wr = (dir, n, s) => fs.writeFileSync(path.join(dir, n + '.svg'), s);
  const ps = particles();
  for (const m of MOODS) { wr(env, 'far_' + m, far(m)); wr(env, 'mid_' + m, mid(m)); }
  wr(env, 'sun', sun()); wr(env, 'moon', moon()); wr(env, 'cloud_a', cloud('a')); wr(env, 'cloud_b', cloud('b'));
  for (const k of Object.keys(ps)) wr(par, k, ps[k]);
  // sanity: no <text>, no scripts, no fonts, no external refs, ≤ 1 blur, width/height = viewBox
  for (const dir of [env, par]) for (const fn of fs.readdirSync(dir)) {
    const s = fs.readFileSync(path.join(dir, fn), 'utf8');
    if (/<text|<script|font|href=|url\((?!#)|feGaussianBlur[\s\S]*feGaussianBlur|NaN|undefined|Infinity/.test(s)) throw new Error('SVG rule broken in ' + fn);
    const mm = s.match(/width="(\d+)" height="(\d+)" viewBox="0 0 (\d+) (\d+)"/);
    if (!mm || mm[1] !== mm[3] || mm[2] !== mm[4]) throw new Error('size != viewBox in ' + fn);
  }
  let kb = 0; for (const fn of fs.readdirSync(env)) kb += fs.statSync(path.join(env, fn)).size;
  console.log('wrote env (' + fs.readdirSync(env).length + ' files, ' + Math.round(kb / 1024) + ' KB): ' + fs.readdirSync(env).join(' ') + '\nparticles: ' + Object.keys(ps).join(', '));
}
module.exports = { MOODS, SKY, HAZE, GRADE, RIM, FAR_SOLID, FAR_BASE, FAR_TOP, MID_FAR, MID_SOLID, MID_BASE, MID_DROP };
if (require.main === module) main();
