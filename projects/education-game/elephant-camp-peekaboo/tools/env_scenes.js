// Nunu's Camp Peekaboo: MOUNTAIN CAMPSITE MEADOW environment RECIPE + preview scenes + seam test (Playwright + canvas).
// Run after tools/art_env.js:   node tools/env_scenes.js [filter]      (filter e.g. "winter", "720x1556", "seams", "sheet")
// Writes docs/art/env_<view>_<mood>.png (views 1556x720, 960x720, 720x1556 + iPhone 852x393 / 393x852 + iPad 1180x820 /
// 820x1180 as CSS sizes → logical, short side 720), docs/art/env_seams.png, docs/art/env_particles.png. Asserts that render.js
// envLayout() returns exactly what this file's copy returns (the tables must stay mirrored) and that the meadow (campY)
// reaches up to every round's hole tops (world layout.meadowTop, else min pad y − 0.35 × hole width) in every viewport.
//
// ================================== RECIPE (render.js copies this verbatim; all numbers are logical px) ===========
//   * MOODS spring | summer | autumn | winter (weather mood index 0..3 = chapters 1..4; render takes ambient.moodIndex,
//     falling back to the names, old bakery names map by index).
//   * E = envLayout(W, H, ins, meadowTop)  (ins = safe-area insets, may be omitted; meadowTop = world layout.meadowTop or the
//     renderer's fallback: the highest hole top seen in this viewport = min(pad y) − 0.35 × cushion.w, only ever rising)
//       campY = ins.top + CAMP[landscape .5 | portrait .45 | tall .4] × safe height, raised to meadowTop, ≥ ins.top + 0.2 × safe h.
//       far  (0 0 1200 720): k = clamp(0.62 × (campY − ins.top) / 360, 0.5, 1.4) → highest peak (tile y 300) 62 % of the
//            sky height above campY; bottom FAR_DROP 60·k below campY (hidden).    mid (k 0.62·kp): MID_BASE 276 lands
//            10·kp above campY.    ground (k kp): GROUND_LINE 46 on campY; rows BODY0 130…260 repeated below the tile
//            (strip j shifted (0.37·(j+1)) mod 1 tile widths) over a GROUND_BOTTOM fill.
//       E.sun[m] = {x, y, size, a}: SUN[m].x of the safe width, .y of the sky height; winter pale (a .55).
//       E.sea = {y0: campY, y1: H, shore: campY} kept for old readers (main.js weather.setShore).
//   * DRAW ORDER: SKY[m] gradient (0 → campY) over the whole screen → sun glow + sun → weather clouds (tinted CLOUDS[m]) →
//       far → mid → ground (+ GROUND_BOTTOM + body strips) → MEADOW_SHADE[m] depth shade (campY + 40·kp → H) → weather tint.
//       Moods crossfade: from at 1, to at envMix.
// =================================================================================================================
'use strict';
const fs = require('fs');
const path = require('path');

// ---------------------------------------------------- verbatim copy of the render.js header tables + envLayout()
const MOODS = ['spring', 'summer', 'autumn', 'winter'];   // weather mood index 0..3 = chapters 1..4
const OLD_MOODS = ['morning', 'noon', 'sunset', 'night'];  // old weather names → same index (tolerated)
// tools/env_scenes.js RECIPE tables (mountain campsite meadow; DESIGN §0.7). SKY = full-width gradient, screen top → campY
const SKY = { spring: [[0, '#9FD3F2'], [1, '#E8F6F0']], summer: [[0, '#6EC1F0'], [1, '#D8F1FA']],
  autumn: [[0, '#F3C98F'], [1, '#FBE9CF']], winter: [[0, '#B9CDE3'], [1, '#EEF3F8']] };
// the meadow colour under the ground tile (the strip repeats on top of it)
const GROUND_BOTTOM = { spring: '#B9D19B', summer: '#B0CB8D', autumn: '#D3CA9C', winter: '#EDF2F7' };
// campY (the meadow top) = ins.top + CAMP[orientation] × safe height, raised to the world's meadowTop when that is higher,
// never above ins.top + CAMP_MIN × safe height. far: the highest peak (tile y FAR_PEAK) stands FAR_FILL × the sky height
// above campY (k clamped to FAR_K), its bottom FAR_DROP tile px below campY. mid: things stand on MID_BASE, MID_UP·kp px
// above campY. ground: its solid grass line GROUND_LINE on campY; rows BODY0…260 repeat below the tile (each strip shifted
// BODY_SHIFT tile widths). kp = 1 landscape, 1.15 portrait, 1.36 tall portrait (skill rule).
const ENV = { CAMP: { landscape: 0.5, portrait: 0.45, tall: 0.4 }, CAMP_MIN: 0.2, FAR_PEAK: 300, FAR_DROP: 60, FAR_FILL: 0.62, FAR_K: [0.5, 1.4],
  MID: 0.95, MID_BASE: 276, MID_UP: 10, GROUND_LINE: 46, BODY0: 130, BODY_SHIFT: 0.37, MOODS };
// sun: x = fraction of the safe width, y = fraction of the sky height (ins.top → campY), size × kp, a = alpha (winter pale);
// portrait: px / py instead (top-left, above the speech bubble; the HUD is top-right)
const SUN = { spring: { x: .76, y: .3, px: .2, py: .1, size: 112, a: 1, glow: '255,240,200' }, summer: { x: .62, y: .2, px: .3, py: .08, size: 126, a: 1, glow: '255,248,220' },
  autumn: { x: .8, y: .42, px: .16, py: .12, size: 118, a: .95, glow: '255,214,160' }, winter: { x: .7, y: .32, px: .24, py: .1, size: 100, a: .55, glow: '240,246,255' } };
const CLOUDS = { spring: { alpha: .95, tint: null }, summer: { alpha: 1, tint: null },
  autumn: { alpha: .9, tint: 'rgba(255,214,170,0.32)' }, winter: { alpha: .92, tint: 'rgba(205,218,236,0.4)' } };
// a soft depth shade over the near meadow (transparent at campY → this colour at the bottom)
const MEADOW_SHADE = { spring: 'rgba(96,120,64,0.10)', summer: 'rgba(90,116,56,0.11)', autumn: 'rgba(120,100,60,0.10)', winter: 'rgba(130,150,185,0.10)' };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
/* ---------- env recipe: copied verbatim from tools/env_scenes.js (pure) ---------- */
/** E = envLayout(W, H, ins, meadowTop): screen placement of the sky / far / mid / ground layers. meadowTop (optional) = the
 *  screen y the meadow must reach up to (world layout.meadowTop); the grass line campY is never lower than it. */
function envLayout(W, H, ins, meadowTop) {
  ins = ins || { top: 0, left: 0, right: 0, bottom: 0 };
  const portrait = H > W, tall = H / W > 1.6, ok = portrait ? (tall ? 'tall' : 'portrait') : 'landscape';
  const cw = W - ins.left - ins.right, top = ins.top, sh = H - ins.top - ins.bottom;
  const kp = portrait ? (tall ? 1.36 : 1.15) : 1;
  const mt = typeof meadowTop === 'number' && isFinite(meadowTop) ? meadowTop : null;
  let cy = top + ENV.CAMP[ok] * sh;
  if (mt !== null) cy = Math.min(cy, mt);
  const campY = Math.round(Math.max(cy, top + ENV.CAMP_MIN * sh)), skyH = campY - top;
  const kf = Math.min(ENV.FAR_K[1], Math.max(ENV.FAR_K[0], ENV.FAR_FILL * skyH / (720 - ENV.FAR_DROP - ENV.FAR_PEAK))), km = ENV.MID * kp, kg = kp;
  const far = { k: kf, w: 1200 * kf, h: 720 * kf, x0: Math.round(W / 2 - 600 * kf), y: Math.round(campY + ENV.FAR_DROP * kf - 720 * kf) };
  const mid = { k: km, w: 1200 * km, h: 300 * km, x0: Math.round(W / 2 - 520 * km), y: Math.round(campY - ENV.MID_UP * kp - ENV.MID_BASE * km) };
  mid.base = Math.round(mid.y + ENV.MID_BASE * km);
  const ground = { k: kg, w: 1200 * kg, h: 260 * kg, x0: Math.round(W / 2 - 600 * kg), y: Math.round(campY - ENV.GROUND_LINE * kg) };
  ground.fillY = ground.y + 260 * kg; ground.bodyY = ground.y + ENV.BODY0 * kg; ground.bodyH = (260 - ENV.BODY0) * kg;
  const sun = {};
  for (const m of ENV.MOODS) { const s = SUN[m]; sun[m] = { x: Math.round(ins.left + (portrait ? s.px : s.x) * cw), y: Math.round(top + (portrait ? s.py : s.y) * skyH), size: Math.round(s.size * (portrait ? 1 : kp)), a: s.a }; }
  const clouds = { y0: Math.round(top + 0.08 * skyH), y1: Math.round(top + 0.5 * skyH), s: 0.5 * kp };
  const sea = { y0: campY, y1: H, shore: campY };   // no sea: kept for old readers (main.js weather.setShore = the meadow top band)
  return { portrait, tall, campY, meadowY: campY, meadowTop: mt, streetY: campY, sandY: campY, kp, far, mid, ground, panes: [], wallTop: 0,
    skyY0: 0, skyY1: campY, sea, lake: sea, hillTop: Math.round(far.y + ENV.FAR_PEAK * kf), sun, moon: null, stars: { y0: 0, y1: campY, n: 0 },
    clouds, clock: [], volcano: [], starsY1: campY };
}
function tileXs(x0, tw, W) { const out = []; let x = x0 - Math.ceil((x0 + 0.01) / tw) * tw; for (; x < W; x += tw) out.push(x); return out; }
/** the mood name for a weather mood index (0..3) or name (new or old names); null when neither is usable */
function moodOf(idx, name) {
  if (typeof idx === 'number' && isFinite(idx)) return MOODS[((idx | 0) % 4 + 4) % 4];
  if (typeof name === 'string') { let i = MOODS.indexOf(name); if (i < 0) i = OLD_MOODS.indexOf(name); if (i >= 0) return MOODS[i]; }
  return null;
}

const RECIPE = {
  MOODS, SKY, GROUND_BOTTOM, ENV, SUN, CLOUDS, MEADOW_SHADE,
  TILES: { far: [1200, 720, ENV.FAR_PEAK], mid: [1200, 300, ENV.MID_BASE], ground: [1200, 260, ENV.GROUND_LINE, ENV.BODY0] }, // [w, h, anchor lines]
  envLayout, tileXs, moodOf,
};
module.exports = { RECIPE, envLayout, tileXs };
if (require.main !== module) return;

// ----------------------------------------------------------------------------------------------------- checks
let fails = 0;
const fail = (...a) => { fails++; console.error('FAIL', ...a); };
const ENVART = require('./art_env.js');
for (const m of MOODS) {   // the art generator and the tables agree
  if (JSON.stringify(ENVART.SKY[m]) !== JSON.stringify(SKY[m]) || ENVART.GROUND_BOTTOM[m] !== GROUND_BOTTOM[m]) fail('art_env.js tables differ from the RECIPE for', m);
}
if (ENVART.MID_BASE !== ENV.MID_BASE || ENVART.GROUND_LINE !== ENV.GROUND_LINE || ENVART.BODY0 !== ENV.BODY0 || ENVART.FAR_DROP !== ENV.FAR_DROP) fail('art_env.js anchors differ from ENV');
const ROOT = path.join(__dirname, '..');
const { load } = require(path.join(ROOT, 'tests/unit/load.js'));
let CP = null;
try { CP = load(['rng.js', 'content.js', 'world.js', 'weather.js', 'render.js']); } catch (e) { console.warn('could not load game modules (' + e.message + '): no mirror check, fallback layout'); }
const VIEWS = [   // [name, css w, css h, css insets] → logical (short side 720)
  ['1556x720', 1556, 720, null], ['960x720', 960, 720, null], ['720x1556', 720, 1556, { top: 47, bottom: 34, left: 0, right: 0 }],
  ['852x393', 852, 393, { top: 0, bottom: 21, left: 59, right: 59 }], ['393x852', 393, 852, { top: 59, bottom: 34, left: 0, right: 0 }],
  ['1180x820', 1180, 820, { top: 24, bottom: 20, left: 0, right: 0 }], ['820x1180', 820, 1180, { top: 24, bottom: 20, left: 0, right: 0 }],
];
function logical(w, h, ins) {
  const portrait = h > w, s = 720 / Math.min(w, h), L = Math.max(960, Math.min(1600, Math.round(720 * Math.max(w, h) / Math.min(w, h))));
  const W = portrait ? 720 : L, H = portrait ? L : 720, k = portrait ? W / w : H / h;
  const I = ins ? { top: ins.top * k, bottom: ins.bottom * k, left: ins.left * k, right: ins.right * k } : { top: 0, bottom: 0, left: 0, right: 0 };
  return { W, H, ins: I, s };
}
/** every round shape of a session in this viewport: world layout + pads for n 2..5 and a few seeds */
function rounds(W, H, I) {
  const out = [];
  if (!CP || !CP.World) return out;
  for (const n of [2, 3, 4, 5]) for (const seed of [1, 7, 42]) {
    try {
      const L = CP.World.computeLayout(W, H, I, {}, 4, null, n, 1), pads = CP.World.padsFor(L, n, {}, seed);
      const need = typeof L.meadowTop === 'number' && isFinite(L.meadowTop) ? L.meadowTop : Math.min(...pads.map(p => p.y)) - 0.35 * L.cushion.w;
      out.push({ n, seed, L, pads, need, worldField: typeof L.meadowTop === 'number' });
    } catch (e) { /* world mid-edit */ }
  }
  return out;
}
/** the renderer's meadowTop for this viewport (as render._envFor: layout.meadowTop, else the running min of the hole tops) */
const meadowFor = rs => rs.length ? Math.floor(Math.min(...rs.map(r => r.need)) / 4) * 4 : undefined;
if (CP && CP.Renderer && CP.Renderer.envLayout) {
  for (const [, w, h, ins] of VIEWS) for (const i2 of [null, ins]) for (const mt of [undefined, 300, 520, 900]) {
    const { W, H, ins: I } = logical(w, h, i2);
    if (JSON.stringify(CP.Renderer.envLayout(W, H, I, mt)) !== JSON.stringify(envLayout(W, H, I, mt))) fail('render.js envLayout differs from tools/env_scenes.js at', W, H, JSON.stringify(I), mt);
  }
} else fail('render.js envLayout not loadable');
for (const [name, w, h, ins] of VIEWS) {   // the meadow reaches every round's hole tops (each round's own need, unclamped)
  const { W, H, ins: I } = logical(w, h, ins), rs = rounds(W, H, I);
  let worst = -Infinity;
  for (const r of rs) {
    const E = envLayout(W, H, I, Math.floor(r.need / 4) * 4);
    worst = Math.max(worst, E.campY - r.need);
    if (E.campY > r.need + 0.5) fail(`meadow below the holes at ${name} n=${r.n} seed=${r.seed}: campY ${E.campY} > need ${r.need.toFixed(0)}`);
  }
  const E = envLayout(W, H, I, meadowFor(rs));
  console.log(`${name.padEnd(9)} ${W}x${H} campY ${E.campY} (session) worst campY−need ${isFinite(worst) ? worst.toFixed(0) : '—'} far k ${E.far.k.toFixed(2)} peaks y ${E.hillTop} ${rs.length && rs[0].worldField ? 'layout.meadowTop' : 'fallback pads'}`);
}

// ----------------------------------------------------------------------------------------------------- previews
const { chromium } = require('playwright');
const A = path.join(ROOT, 'game/assets/default');
const ART = path.join(ROOT, 'docs/art');
const PARTS = ['petal', 'leaf', 'flake', 'butterfly', 'firefly', 'mote', 'dust', 'sparkle', 'star', 'confetti_a', 'confetti_b', 'dot', 'note'];
const NAMES = ['env/sun', 'env/cloud_a', 'env/cloud_b', 'env/rainbow', ...MOODS.flatMap(s => ['far', 'mid', 'ground'].map(l => `env/${l}_${s}`)), ...PARTS.map(p => 'particles/' + p)];
const SRC = {}; for (const n of NAMES) SRC[n] = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n + '.svg')).toString('base64');
for (const n of ['characters/nunu_idle']) if (fs.existsSync(path.join(A, n + '.svg'))) SRC[n] = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n + '.svg')).toString('base64');
const COLS = { spring: ['red', 'blue', 'yellow', 'green', 'purple'], summer: ['green', 'orange', 'pink', 'blue', 'red'],
  autumn: ['yellow', 'blue', 'red', 'purple', 'green'], winter: ['green', 'red', 'blue', 'orange', 'yellow'] };
const HEX = { red: '#E84A4A', blue: '#3C8DE8', yellow: '#FFD23F', green: '#4CC26B', orange: '#FF9A2E', purple: '#8E44AD', pink: '#FF8FC0' };
const GAME_JS = ['rng.js', 'content.js', 'drum_art.js'].map(f => fs.readFileSync(path.join(ROOT, 'game/js', f), 'utf8')).join('\n;\n');

/** the real world.js layout for a 4-hole round (pads, Nunu, triangle, bubble, bunting), or a rough stand-in */
function uiLayout(W, H, ins, mood) {
  try {
    const L = CP.World.computeLayout(W, H, ins, {}, 4, null, 4, 1), pads = CP.World.padsFor(L, 4, {}, 7);
    return { real: true, pads, item: L.item, cush: L.cushion, nunu: L.nunu, cymbal: L.cymbal, bubble: L.bubble, garland: L.garland, groundY: L.groundY, hud: L.hud };
  } catch (e) {
    const portrait = H > W, gy = H - ins.bottom - 14, item = 112;
    const pads = portrait ? [[.25, .5], [.72, .48], [.3, .66], [.7, .68]].map(([x, y]) => ({ x: W * x, y: H * y })) : [0.32, 0.5, 0.68, 0.86].map((x, i) => ({ x: W * x, y: 430 + (i % 2) * 50 }));
    return { real: false, pads, item, cush: { w: 1.3 * item }, nunu: { x: ins.left + 118, y: gy, h: 230 }, cymbal: { x: ins.left + 298, y: gy },
      bubble: portrait ? { x: 24, y: ins.top + 110, w: W - 48, h: 124 } : { x: ins.left + 24, y: 18, w: Math.min(560, W - 224 - ins.left), h: 134 }, garland: { x0: 60, x1: W - 60, y: portrait ? ins.top + 318 : 198, sag: 40 }, groundY: gy };
  }
}

function pageScene({ mood, W, H, E, U, src, R, cols, hex }) {
  const load = s => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error('bad image ' + s.slice(0, 60))); i.src = s; });
  const tileXs = (x0, tw, W) => { const out = []; let x = x0 - Math.ceil((x0 + 0.01) / tw) * tw; for (; x < W; x += tw) out.push(x); return out; };
  return (async () => {
    const im = {}; for (const k of Object.keys(src)) im[k] = await load(src[k]);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const raster = (img, w, h) => { const o = document.createElement('canvas'); o.width = Math.max(1, Math.round(w)); o.height = Math.max(1, Math.round(h)); o.getContext('2d').drawImage(img, 0, 0, o.width, o.height); return o; };
    // 1. sky
    const gr = g.createLinearGradient(0, 0, 0, E.campY); for (const [o, col] of R.SKY[mood]) gr.addColorStop(o, col);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // 2. sun
    const S = R.SUN[mood], sn = E.sun[mood];
    const glow = g.createRadialGradient(sn.x, sn.y, sn.size * 0.2, sn.x, sn.y, sn.size * 1.4);
    glow.addColorStop(0, `rgba(${S.glow},${0.5 * S.a})`); glow.addColorStop(1, `rgba(${S.glow},0)`);
    g.fillStyle = glow; g.beginPath(); g.arc(sn.x, sn.y, sn.size * 1.4, 0, 7); g.fill();
    g.globalAlpha = S.a; g.drawImage(im['env/sun'], sn.x - sn.size / 2, sn.y - sn.size / 2, sn.size, sn.size); g.globalAlpha = 1;
    // 3. clouds (weather owns the real ones), tinted like render._cloud
    let seed = 12345; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const cloud = R.CLOUDS[mood];
    for (let i = 0; i < 4; i++) {
      const ci = im[i % 2 ? 'env/cloud_b' : 'env/cloud_a'], s = E.clouds.s / 0.6 * (0.55 + 0.4 * rnd()), x = (i + 0.2 + rnd() * 0.6) * W / 4, y = E.clouds.y0 + rnd() * (E.clouds.y1 - E.clouds.y0);
      const w = 300 * s, h = 140 * s, off = raster(ci, w, h), o2 = off.getContext('2d');
      if (cloud.tint) { o2.globalCompositeOperation = 'source-atop'; o2.fillStyle = cloud.tint; o2.fillRect(0, 0, off.width, off.height); }
      g.globalAlpha = cloud.alpha; g.drawImage(off, x - w / 2, y - h / 2, w, h); g.globalAlpha = 1;
    }
    // 4. layers (raster first, like CP.Assets.exact), the ground body strips
    const lay = (name, Ly) => { const t = raster(im[name], Ly.w, Ly.h); for (const x of tileXs(Ly.x0, Ly.w, W)) g.drawImage(t, x, Ly.y, Ly.w + 0.5, Ly.h); return t; };
    lay('env/far_' + mood, E.far); lay('env/mid_' + mood, E.mid);
    const Gd = E.ground;
    if (Gd.fillY < H) { g.fillStyle = R.GROUND_BOTTOM[mood]; g.fillRect(0, Gd.fillY - 1, W, H - Gd.fillY + 1); }
    const t = lay('env/ground_' + mood, Gd);
    if (Gd.fillY < H) {
      const sy = Math.round(t.height * R.ENV.BODY0 / 260), shh = t.height - sy, dh = Gd.h * shh / t.height;
      for (let j = 0, y = Gd.fillY; y < H; j++, y += dh) for (const x of tileXs(Gd.x0 + Gd.w * ((R.ENV.BODY_SHIFT * (j + 1)) % 1), Gd.w, W)) g.drawImage(t, 0, sy, t.width, shh, x, y - 0.5, Gd.w + 0.5, dh + 1);
    }
    const y0 = E.campY + 40 * E.kp, sh = g.createLinearGradient(0, y0, 0, H);
    sh.addColorStop(0, R.MEADOW_SHADE[mood].replace(/[\d.]+\)$/, '0)')); sh.addColorStop(1, R.MEADOW_SHADE[mood]);
    g.fillStyle = sh; g.fillRect(0, y0, W, H - y0);
    // ---- the play things on top: bubble + HUD (white boxes), bunting (real drawGarland if available), holes + peekers, Nunu
    const rr = (x, y, w, h, r, fill) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); };
    rr(U.bubble.x, U.bubble.y, U.bubble.w, U.bubble.h, 26, 'rgba(255,255,255,0.93)');
    rr(W - 160, 16, 144, 64, 20, 'rgba(255,255,255,0.9)');
    const DA = window.CP && window.CP.DrumArt;
    const G = Object.assign({ sag: 40 }, U.garland), lan = [];
    for (let i = 0; i < 8; i++) { const u = (i + 1) / 9, x = G.x0 + (G.x1 - G.x0) * u; lan.push({ x, y: G.y + 4 * G.sag * u * (1 - u), lit: i < 3 ? 1 : 0, color: i < 3 ? cols[i] : null, swing: 0 }); }
    let okG = false; if (DA && DA.drawGarland) { try { DA.drawGarland(g, G, lan, { t: 0, wind: 0.2 }); okG = true; } catch (e) { /* placeholder */ } }
    if (!okG) { g.strokeStyle = '#A88A62'; g.lineWidth = 3; g.beginPath(); g.moveTo(G.x0, G.y); g.quadraticCurveTo((G.x0 + G.x1) / 2, G.y + 2 * G.sag, G.x1, G.y); g.stroke(); }
    const Ls = U.pads.map((pd, i) => ({ pd, i })).sort((a, b) => a.pd.y - b.pd.y);
    for (const { pd, i } of Ls) {
      const w = U.cush.w || 1.3 * U.item, ry = 0.13 * w, s = U.item, col = cols[i % cols.length], kind = i % 4;
      // hole placeholder per DESIGN §0.4: dark opening, the peeker clipped at the front rim, a neutral mound front to y + 0.45 w
      g.fillStyle = 'rgba(40,30,20,0.18)'; g.beginPath(); g.ellipse(pd.x, pd.y + 0.45 * w, 0.56 * w, 0.07 * w, 0, 0, 7); g.fill();
      g.fillStyle = '#2A201A'; g.beginPath(); g.ellipse(pd.x, pd.y, w / 2, ry, 0, 0, 7); g.fill();
      g.save(); g.beginPath(); g.rect(pd.x - w, pd.y - 3 * s, 2 * w, 3 * s + ry * 0.6); g.clip();
      let ok = false;
      if (DA && DA.drawDrum) { try { g.save(); g.translate(pd.x, pd.y + 0.16 * s); DA.drawDrum(g, { kind: 'drum', color: col, big: true }, s, { face: 'boo' }); g.restore(); ok = true; } catch (e) { g.restore(); } }
      if (!ok) { g.fillStyle = hex[col]; g.beginPath(); g.ellipse(pd.x, pd.y - 0.36 * s, 0.42 * s, 0.44 * s, 0, 0, 7); g.fill(); }
      g.restore();
      const front = ['#8A6A4A', '#8E6A48', '#9A7552', '#A7A4A0'][kind], frontD = ['#5E4630', '#654A32', '#6E5038', '#77746F'][kind];
      g.fillStyle = front; g.strokeStyle = frontD; g.lineWidth = 3;
      g.beginPath(); g.moveTo(pd.x - w / 2, pd.y); g.ellipse(pd.x, pd.y, w / 2, ry, 0, Math.PI, 0, true); g.quadraticCurveTo(pd.x + w * 0.56, pd.y + 0.45 * w, pd.x, pd.y + 0.45 * w); g.quadraticCurveTo(pd.x - w * 0.56, pd.y + 0.45 * w, pd.x - w / 2, pd.y); g.fill(); g.stroke();
      if (kind === 0) { g.fillStyle = '#7FB069'; for (let k = -2; k <= 2; k++) { g.beginPath(); g.ellipse(pd.x + k * w * 0.18, pd.y + 0.2 * w + Math.abs(k) * 4, w * 0.08, w * 0.05, 0, 0, 7); g.fill(); } }
      if (mood === 'winter') { g.fillStyle = '#F7FAFF'; g.beginPath(); g.ellipse(pd.x, pd.y + ry * 0.9, w * 0.52, w * 0.07, 0, 0, Math.PI); g.fill(); }
    }
    const Nn = U.nunu, ni = im['characters/nunu_idle'];
    if (ni) { const k = Nn.h / 288; g.drawImage(ni, Nn.x - 150 * k, Nn.y - 292 * k, 300 * k, 300 * k); }
    else { g.fillStyle = '#A9A2A8'; g.beginPath(); g.ellipse(Nn.x, Nn.y - Nn.h * 0.35, Nn.h * 0.28, Nn.h * 0.35, 0, 0, 7); g.fill(); }
    // debug ticks on the right edge: campY (red), world groundY (green)
    g.lineWidth = 2; g.setLineDash([6, 6]);
    for (const [y, col] of [[E.campY, '#C0392B'], [U.groundY, '#1E8449']]) { g.strokeStyle = col; g.beginPath(); g.moveTo(W - 50, y); g.lineTo(W, y); g.stroke(); }
    g.setLineDash([]);
    // a few mood particles
    const pk = { spring: ['petal', 'butterfly'], summer: ['mote', 'butterfly'], autumn: ['leaf', 'leaf'], winter: ['flake', 'flake'] }[mood];
    for (let i = 0; i < 14; i++) { const name = pk[i % 2], s = 16 + (i % 4) * 5, x = (i * 0.618 % 1) * W, y = ((i * 0.37 + 0.05) % 1) * H * 0.85; g.save(); g.translate(x, y); g.rotate(i * 0.7); g.drawImage(im['particles/' + name], -s / 2, -s / 2, s, s); g.restore(); }
    return c.toDataURL('image/png');
  })();
}

function pageSeams({ src, list }) {
  const load = s => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error('bad image ' + s.slice(0, 60))); i.src = s; });
  return (async () => {
    let total = 0; for (const [, w, h] of list) total += h / 2 * (1200 / w) + 12;
    const out = document.createElement('canvas'); out.width = 1800; out.height = Math.ceil(total);
    const o = out.getContext('2d'); o.fillStyle = '#556'; o.fillRect(0, 0, out.width, out.height);
    const scores = []; let y = 0;
    for (const [n, w, h, zy, bg, vert] of list) {
      const im = await load(src[n]);
      const c = document.createElement('canvas'); c.width = 2 * w; c.height = h; const g = c.getContext('2d');
      g.fillStyle = bg; g.fillRect(0, 0, 2 * w, h);
      g.drawImage(im, 0, 0, w, h); g.drawImage(im, w, 0, w, h);
      const d = g.getImageData(0, 0, 2 * w, h).data;
      const col = (x1, x2) => { let t = 0; for (let yy = 0; yy < h; yy++) { const i = (yy * 2 * w + x1) * 4, j = (yy * 2 * w + x2) * 4; for (let q = 0; q < 3; q++) t += Math.abs(d[i + q] - d[j + q]); } return t / h; };
      const seam = col(w - 1, w); let sum = 0; for (let x = 50; x < w - 50; x++) sum += col(x, x + 1);
      const avg = sum / (w - 100);
      let msg = `${n.padEnd(22)} seam=${seam.toFixed(2)} interiorAvg=${avg.toFixed(2)} ${seam <= Math.max(1.5, avg * 3) ? 'OK' : 'CHECK'}`;
      if (vert) {   // the ground body strip must tile vertically: row 259 vs row BODY0 (and the interior average row step)
        const [r0, r1] = vert, row = (y1, y2) => { let t = 0; for (let xx = 0; xx < w; xx++) { const i = (y1 * 2 * w + xx) * 4, j = (y2 * 2 * w + xx) * 4; for (let q = 0; q < 3; q++) t += Math.abs(d[i + q] - d[j + q]); } return t / w; };
        const vs = row(r1 - 1, r0); let s2 = 0; for (let yy = r0 + 5; yy < r1 - 5; yy++) s2 += row(yy, yy + 1);
        const va = s2 / (r1 - r0 - 10);
        msg += `  vseam=${vs.toFixed(2)} vAvg=${va.toFixed(2)} ${vs <= Math.max(1.5, va * 3) ? 'OK' : 'CHECK'}`;
      }
      scores.push(msg);
      const dh = h / 2 * (1200 / w);
      o.drawImage(c, 0, y, 1200, dh);
      o.save(); o.setLineDash([6, 6]); o.strokeStyle = 'red'; o.lineWidth = 1.5; o.beginPath(); o.moveTo(600, y); o.lineTo(600, y + dh); o.stroke(); o.restore();
      const zh = Math.min(h, dh / 4);
      o.imageSmoothingEnabled = false; o.drawImage(c, w - 74, Math.max(0, Math.min(h - zh, zy)), 148, zh, 1210, y, 592, zh * 4 > dh ? dh : zh * 4); o.imageSmoothingEnabled = true;
      y += dh + 12;
    }
    return { url: out.toDataURL('image/png'), scores };
  })();
}

function pageParticles({ src, parts, extras, bgs }) {
  const load = s => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error('bad image ' + s.slice(0, 60))); i.src = s; });
  return (async () => {
    const c = document.createElement('canvas'); c.width = 110 * parts.length + 20; c.height = 330 + 200; const g = c.getContext('2d');
    bgs.forEach((b, i) => { g.fillStyle = b; g.fillRect(0, i * 110, c.width, 110); });
    let x = 20;
    for (const p of parts) { const im = await load(src['particles/' + p]); for (let i = 0; i < bgs.length; i++) g.drawImage(im, x + 6, i * 110 + 11, 88, 88); x += 110; }
    g.fillStyle = '#9FD3F2'; g.fillRect(0, 330, c.width, 200);
    x = 20; for (const e of extras) { const im = await load(src[e]); const w = e.includes('cloud') ? 300 : e.includes('rainbow') ? 600 : 200, h = e.includes('cloud') ? 140 : e.includes('rainbow') ? 300 : 200; const k = (e.includes('rainbow') ? 340 : 160) / Math.max(w, h); g.drawImage(im, x, 340, w * k, h * k); x += w * k + 40; }
    return c.toDataURL('image/png');
  })();
}

(async () => {
  fs.mkdirSync(ART, { recursive: true });
  const b = await chromium.launch(); const pg = await b.newPage();
  await pg.setContent('<html><body style="margin:0"></body></html>');
  try { await pg.addScriptTag({ content: 'window.CP = window.CP || {};\n' + GAME_JS }); } catch (e) { console.warn('drum_art not loadable in the page: placeholders (' + e.message + ')'); }
  const save = (url, file) => fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  const only = process.argv[2];
  for (const [name, w, h, ins] of VIEWS) for (const m of MOODS) {
    if (only && !`${name}_${m}`.includes(only)) continue;
    const { W, H, ins: I } = logical(w, h, ins), E = envLayout(W, H, I, meadowFor(rounds(W, H, I))), U = uiLayout(W, H, I, m);
    save(await pg.evaluate(pageScene, { mood: m, W, H, E, U, src: SRC, R: { SKY, GROUND_BOTTOM, SUN, CLOUDS, MEADOW_SHADE, ENV }, cols: COLS[m], hex: HEX }), path.join(ART, `env_${name}_${m}.png`));
  }
  if (!only || only === 'sheet') save(await pg.evaluate(pageParticles, { src: SRC, parts: PARTS, extras: ['env/sun', 'env/cloud_a', 'env/cloud_b', 'env/rainbow'], bgs: ['#B9D19B', '#D3CA9C', '#EDF2F7'] }), path.join(ART, 'env_particles.png'));
  if (!only || only === 'seams') {
    const list = MOODS.flatMap(s => [['env/far_' + s, 1200, 720, 420, '#FF00FF'], ['env/mid_' + s, 1200, 300, 150, SKY[s][1][1]], ['env/ground_' + s, 1200, 260, 20, SKY[s][1][1], [ENV.BODY0, 260]]]);
    const sm = await pg.evaluate(pageSeams, { src: SRC, list }); save(sm.url, path.join(ART, 'env_seams.png')); console.log(sm.scores.join('\n'));
    if (sm.scores.some(s => s.includes('CHECK'))) fail('seam check');
  }
  await b.close(); console.log('wrote', ART);
  if (fails) { console.error(fails, 'check(s) failed'); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
