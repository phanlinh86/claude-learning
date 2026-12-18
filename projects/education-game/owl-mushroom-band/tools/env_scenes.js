// Tutu's Mushroom Band: OUTDOOR BACK-GARDEN environment RECIPE + preview scenes + seam test (Playwright + canvas).
// Run after tools/art_env.js:   node tools/env_scenes.js [filter]      (filter e.g. "rain", "720x1556", "seams", "sheet")
// Writes docs/art/env_<view>_<mood>.png for 1556x720, 960x720, 1600x720, 720x1556 (CSS sizes → logical, short side 720) and
// tests/out/env/ for the other views (1180x820, 852x393, 820x1180); docs/art/env_seams.png, docs/art/env_particles.png.
// Placeholder mushrooms on stumps / Tutu / the crook / the bluebell vine come from the real world layout (TB.World).
// Asserts that render.js envLayout() returns exactly what this file's copy returns (the tables must stay mirrored) and that the
// art generator's LAWN / SKY tables match. The T.3 invariant: node tools/check_garden.js.
//
// ================================== RECIPE (render.js copies this verbatim; all numbers are logical px) ===========
//   * MOODS sunny | breezy | rain | rainbow (weather 0..3 = chapters 1..4). OUTDOORS: no clip, everything full-bleed.
//   * E = envLayout(W, H, ins)   (ins = safe-area insets {top,left,right,bottom}, may be omitted); kp = 1 | 1.15 | 1.36 (tall)
//       E.lawnY = the lawn line = the fence base = ins.top + LAWN_AT × safe height (0.58 landscape, 0.47 portrait). Stumps stand
//            below it (on the lawn), hills + sky above. E.lawn {y0: lawnY, y1: H − ins.bottom}; E.sea / E.lake = the same band
//            (shore = lawnY) for weather.setShore; E.counter {top: lawnY, lip: H − ins.bottom} for old readers.
//       far  (k 0.8 | 1.15 | 1.5): tile 1200×480, its meadow line FAR_BASE 440 on lawnY; E.far.hill = the top of the trees/roof.
//       mid  (k 0.72 | 0.86 | 1.0): tile 1200×300, fence base MID_BASE 250 on lawnY; E.sinks[] = the flower bed(s) on screen
//            {x, y} (butterflies start there: world.setSink).
//       ground (k 0.8 | 1.0 | 1.2): tile 1200×600 bottom-anchored at H, drawn only below E.ground.crop (= lawnY + 20·k_mid).
//       E.sun[m] {x, y, size}: landscape right of the speech bubble / left of the HUD at y ≈ 84 (above the bluebell vine);
//            portrait above the bubble. E.rainbow {x, y, w, h} = the rainbow.svg box, feet behind the hills.
//       E.clouds {y0, y1, s}: a suggested cloud band; E.panes = [], E.sconces = [] (no windows / lamps outdoors).
//   * draw order (render.js _backdrop): sky (weather skyTop/Mid/Bottom or SKY[m], 0 → lawnY, filled to H) → sun (+ glow) →
//       clouds (tinted CLOUDS[m]) → rainbow → far → LAWN fill (lawnY → H) → mid → ground (cropped) → sunbeams → weather tint;
//       then render draws every weather particle full-screen (rain over the whole garden).
// =================================================================================================================
'use strict';
const fs = require('fs');
const path = require('path');
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// ---------------------------------------------------- verbatim copy of the render.js header tables + envLayout()
const MOODS = ['sunny', 'breezy', 'rain', 'rainbow'];
// tools/env_scenes.js RECIPE tables (outdoor back garden; DESIGN §T.3). SKY = full-bleed, screen top → the lawn line (the
// weather's ambient skyTop / skyMid / skyBottom win when present — the same colours, crossfaded)
const SKY = { sunny: [[0, '#8FD3F5'], [0.45, '#B9E5F9'], [1, '#E6F7FF']], breezy: [[0, '#A9C9E6'], [0.45, '#C9DDF0'], [1, '#EAF2FA']],
  rain: [[0, '#8C9DB4'], [0.45, '#AAB8CA'], [1, '#C9D4E2']], rainbow: [[0, '#9FD8F2'], [0.45, '#C8EAF8'], [1, '#F1FAFF']] };
// the lawn fill (tools/art_env.js LAWN): [at the lawn line (fence base), at the screen bottom]
const LAWN = { sunny: ['#C8D89F', '#A6C17D'], breezy: ['#C6D8A1', '#A5C180'], rain: ['#AEC095', '#91AD78'], rainbow: ['#C6D79F', '#A3C07C'] };
// layout: the lawn line (fence base) sits LAWN_AT × the safe height below the safe top; far (1200×480 tile, its meadow line
// FAR_BASE on the lawn line), mid (1200×300, fence base MID_BASE on the lawn line, flower bed at BED_X / BED_Y), ground
// (1200×600, bottom-anchored at the screen bottom, cropped GROUND_CROP mid-tile px under the lawn line). Scales per orientation
// (portrait / tall portrait bigger so the hills fill the sky band). HILL = the highest tree / roof top in the far tile.
const ENV = { LAWN_AT: { landscape: 0.58, portrait: 0.47, tall: 0.47 }, FAR: { landscape: 1.0, portrait: 1.15, tall: 1.5 }, FAR_H: 480, FAR_BASE: 440, HILL: 250,
  MID: { landscape: 0.85, portrait: 0.95, tall: 1.05 }, MID_H: 300, MID_BASE: 250, BED_X: 900, BED_Y: 222,
  GROUND: { landscape: 0.8, portrait: 1.0, tall: 1.2 }, GROUND_H: 600, GROUND_CROP: 20, MOODS };
// sun: landscape x = fraction of the safe width, clamped between the speech bubble's right edge and the HUD (≈ hud px wide), y px
// below the safe top; when that gap is too narrow (iPad 4:3) it sits under the HUD instead (low: dx from the right safe edge,
// y, size). Portrait: px / py = left of the HUD pills, above the bubble; size ≤ psize. Always above the bluebell vine.
const SUN = { sunny: { x: .62, y: 84, px: .14, py: 58, size: 128 }, breezy: { x: .7, y: 80, px: .18, py: 56, size: 116 },
  rain: { x: .74, y: 86, px: .2, py: 58, size: 108 }, rainbow: { x: .8, y: 82, px: .12, py: 58, size: 120 }, hud: 330, psize: 96, low: { dx: 110, y: 138, size: 100 } };
// the rainbow over the hills (rainbow.svg 600×300: centre (300, 286), outer radius 262): centre x = fraction of the safe width,
// feet FEET far-tile px above the lawn line (hidden by the hills), outer radius R × (lawn line − safe top) landscape, pR × safe width portrait
const RAINBOW = { x: .5, px: .58, R: .74, pR: .5, FEET: 40 };
// sunbeams fanning down from the sun over the far / mid / ground layers: strength per mood, rgb, ray count, fan half-angle
const BEAMS = { sunny: 0.06, breezy: 0.03, rain: 0, rainbow: 0.04, rgb: '255,246,214', n: 7, fan: 0.9 };
const CLOUDS = { sunny: { alpha: .95, tint: null }, breezy: { alpha: .9, tint: 'rgba(214,226,238,0.3)' },
  rain: { alpha: .95, tint: 'rgba(112,126,148,0.55)' }, rainbow: { alpha: .9, tint: 'rgba(255,238,246,0.2)' } };
/* ---------- env recipe: copied verbatim from tools/env_scenes.js (pure) ---------- */
function envLayout(W, H, ins) {
  ins = ins || { top: 0, left: 0, right: 0, bottom: 0 };
  const portrait = H > W, tall = H / W > 1.6, ok = portrait ? (tall ? 'tall' : 'portrait') : 'landscape';
  const cw = W - ins.left - ins.right, sh = H - ins.top - ins.bottom;
  const kp = portrait ? (tall ? 1.36 : 1.15) : 1;
  const kf = ENV.FAR[ok], km = ENV.MID[ok], kg = ENV.GROUND[ok];
  // the lawn line = the fence base: mushrooms on stumps stand below it, the hills and the sky above
  const lawnY = Math.round(ins.top + ENV.LAWN_AT[ok] * sh), lip = Math.round(H - ins.bottom);
  const far = { k: kf, w: 1200 * kf, h: ENV.FAR_H * kf, x0: Math.round(W / 2 - 620 * kf), y: Math.round(lawnY - ENV.FAR_BASE * kf) };
  far.hill = Math.round(far.y + ENV.HILL * kf);
  const mid = { k: km, w: 1200 * km, h: ENV.MID_H * km, x0: Math.round(W / 2 - 600 * km), y: Math.round(lawnY - ENV.MID_BASE * km) };
  mid.wl = lawnY;
  const ground = { k: kg, w: 1200 * kg, h: ENV.GROUND_H * kg, x0: Math.round(W / 2 - 560 * kg), y: H - ENV.GROUND_H * kg, lip, fillY: H };
  ground.crop = Math.round(lawnY + ENV.GROUND_CROP * km);
  const lawn = { y0: lawnY, y1: lip, top: LAWN, fence: lawnY };
  // the sun high in the open sky: landscape right of the speech bubble and left of the HUD; portrait above the bubble
  const bx = ins.left + 24 + Math.min(560, W - ins.right - 200 - ins.left - 24);
  const sun = {};
  for (const m of ENV.MOODS) {
    const s = SUN[m];
    if (portrait) { const size = Math.min(s.size, SUN.psize); sun[m] = { x: Math.round(ins.left + s.px * cw), y: Math.round(ins.top + s.py), size }; }
    else {
      const lo = bx + 0.6 * s.size, hi = W - ins.right - SUN.hud - 0.6 * s.size;
      sun[m] = lo <= hi ? { x: Math.round(clamp(ins.left + s.x * cw, lo, hi)), y: Math.round(ins.top + s.y), size: s.size }
        : { x: Math.round(W - ins.right - SUN.low.dx), y: Math.round(ins.top + SUN.low.y), size: SUN.low.size };
    }
  }
  // the rainbow arching over the hills (its feet behind them)
  const base = lawnY - RAINBOW.FEET * kf, R = portrait ? RAINBOW.pR * cw : RAINBOW.R * (lawnY - ins.top), rcx = ins.left + (portrait ? RAINBOW.px : RAINBOW.x) * cw;
  const rainbow = { x: rcx - 300 * R / 262, y: base - 286 * R / 262, w: 600 * R / 262, h: 300 * R / 262 };
  // the flower bed(s) on screen (butterflies flutter up from there in the rainbow chapter; world.setSink)
  const sinks = [];
  for (const tx of tileXs(mid.x0, mid.w, W)) { const x = tx + ENV.BED_X * km; if (x > ins.left + 30 && x < W - ins.right - 30) sinks.push({ x, y: Math.round(mid.y + ENV.BED_Y * km) }); }
  // the cloud band (weather may use it): landscape near the top, portrait lower (between the bubble and the hills)
  const clouds = portrait ? { y0: ins.top + 0.12 * sh, y1: far.hill - 40 * kf, s: 0.5 * kp } : { y0: ins.top + 40, y1: Math.min(ins.top + 180, far.hill - 30), s: 0.5 };
  const sea = { y0: lawnY, y1: lip, shore: lawnY };      // the lawn (old readers: weather setShore / setSea)
  return { portrait, tall, kp, lawnY, lawn, campY: lawnY, streetY: lawnY, sandY: lawnY, far, mid, ground, panes: [], sconces: [], wallTop: 0, skyY0: 0, skyY1: lawnY, sea, lake: sea,
    counter: { top: lawnY, lip }, sinks, rainbow, hillTop: far.hill, sun, clouds, stars: { y0: 0, y1: lawnY, n: 0 }, clock: [], volcano: [], starsY1: lawnY };
}
function tileXs(x0, tw, W) { const out = []; let x = x0 - Math.ceil((x0 + 0.01) / tw) * tw; for (; x < W; x += tw) out.push(x); return out; }

const RECIPE = {
  MOODS, SKY, LAWN, ENV, SUN, RAINBOW, BEAMS, CLOUDS,
  TILES: { far: [1200, ENV.FAR_H, ENV.FAR_BASE], mid: [1200, ENV.MID_H, ENV.MID_BASE], ground: [1200, ENV.GROUND_H] }, // [w, h, anchor line]
  envLayout, tileXs,
};
module.exports = { RECIPE, envLayout, tileXs };
if (require.main !== module) return;

// ----------------------------------------------------------------------------------------------------- checks
const ENVART = require('./art_env.js');
for (const m of MOODS) {   // the art generator and the tables agree
  if (JSON.stringify(ENVART.SKY[m]) !== JSON.stringify(SKY[m]) || JSON.stringify(ENVART.LAWN[m]) !== JSON.stringify(LAWN[m])) { console.error('art_env.js tables differ from the RECIPE for', m); process.exit(1); }
}
if (ENVART.FAR_BASE !== ENV.FAR_BASE || ENVART.MID_BASE !== ENV.MID_BASE || ENVART.BED_X !== ENV.BED_X || ENVART.BED_Y !== ENV.BED_Y || ENVART.FAR_H !== ENV.FAR_H || ENVART.MID_H !== ENV.MID_H || ENVART.GROUND_H !== ENV.GROUND_H) { console.error('art_env.js anchors differ from the RECIPE'); process.exit(1); }
const ROOT = path.join(__dirname, '..');
const { load } = require(path.join(ROOT, 'tests/unit/load.js'));
let TB = null;
try { TB = load(['rng.js', 'content.js', 'world.js', 'weather.js', 'render.js']); } catch (e) { console.warn('could not load game modules (' + e.message + '): no mirror check, fallback layout'); }
const VIEWS = [   // [name, css w, css h, css insets, keep in docs/art] → logical (short side 720)
  ['1556x720', 1556, 720, null, 1], ['960x720', 960, 720, null, 1], ['1600x720', 1600, 720, null, 1], ['720x1556', 720, 1556, { top: 47, bottom: 34, left: 0, right: 0 }, 1],
  ['1180x820', 1180, 820, null, 0], ['852x393', 852, 393, { top: 0, bottom: 21, left: 47, right: 47 }, 0], ['820x1180', 820, 1180, { top: 24, bottom: 20, left: 0, right: 0 }, 0],
];
function logical(w, h, ins) {
  const portrait = h > w, s = 720 / Math.min(w, h), L = Math.max(960, Math.min(1600, Math.round(720 * Math.max(w, h) / Math.min(w, h))));
  const W = portrait ? 720 : L, H = portrait ? L : 720, k = portrait ? W / w : H / h;
  const I = ins ? { top: ins.top * k, bottom: ins.bottom * k, left: ins.left * k, right: ins.right * k } : { top: 0, bottom: 0, left: 0, right: 0 };
  return { W, H, ins: I, s };
}
if (TB && TB.Renderer && TB.Renderer.envLayout) {   // the tables must stay mirrored: render.js envLayout == this copy
  for (const [, w, h, ins] of VIEWS) for (const i2 of [null, ins, { top: 47, bottom: 34, left: 0, right: 0 }]) {
    const { W, H, ins: I } = logical(w, h, i2);
    if (JSON.stringify(TB.Renderer.envLayout(W, H, I)) !== JSON.stringify(envLayout(W, H, I))) { console.error('render.js envLayout differs from tools/env_scenes.js at', W, H, I); process.exit(1); }
  }
}

// ----------------------------------------------------------------------------------------------------- previews
const { chromium } = require('playwright');
const A = path.join(ROOT, 'game/assets/default');
const DOCS = path.join(ROOT, 'docs/art'), OUT = path.join(ROOT, 'tests/out/env');
const PARTS = ['mote', 'glint', 'leaf', 'petal', 'drop', 'splash', 'drip', 'sparkle', 'dust', 'star', 'confetti_a', 'confetti_b', 'dot', 'note', 'firefly', 'flake', 'drift', 'mist', 'ember', 'butterfly'];
const NAMES = ['env/sun', 'env/cloud_a', 'env/cloud_b', 'env/rainbow', ...MOODS.flatMap(s => ['far', 'mid', 'ground'].map(l => `env/${l}_${s}`)), ...PARTS.map(p => 'particles/' + p)];
const SRC = {}; for (const n of NAMES) SRC[n] = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n + '.svg')).toString('base64');
const COLS = { sunny: ['#E84A4A', '#3C8DE8', '#FFD23F', '#4CC26B', '#8E44AD'], breezy: ['#3C8DE8', '#FF9A2E', '#E84A4A', '#4CC26B', '#FFD23F'],
  rain: ['#FFD23F', '#3C8DE8', '#E84A4A', '#8E44AD', '#4CC26B'], rainbow: ['#4CC26B', '#E84A4A', '#3C8DE8', '#FF9A2E', '#FF8FC0'] };

/** the real world.js layout for a 4-mushroom round (pads, Tutu, crook, bubble, HUD, vine), or a rough stand-in */
function uiLayout(W, H, ins) {
  try {
    const L = TB.World.computeLayout(W, H, ins, {}, 4, null, 4, 1, false), pads = TB.World.padsFor(L, 4, {}, 7);
    return { real: true, pads, item: L.maxSize, cush: L.cushion, tutu: L.tutu, cymbal: L.cymbal, bubble: L.bubble, hud: L.hud, garland: L.garland, groundY: L.groundY };
  } catch (e) {
    const portrait = H > W, gy = H - ins.bottom - (portrait ? 26 : 14), item = 112;
    const pads = portrait ? [[.25, .55], [.72, .52], [.3, .7], [.7, .72]].map(([x, y]) => ({ x: W * x, y: H * y })) : [0.36, 0.53, 0.7, 0.87].map((x, i) => ({ x: W * x, y: 470 + (i % 2) * 40 }));
    return { real: false, pads, item, cush: { w: 1.25 * item, h: 0.32 * item }, tutu: { x: ins.left + (portrait ? 104 : 118), y: gy - 4, h: 230 }, cymbal: { x: portrait ? W - 120 : ins.left + 298, y: gy - 6 },
      bubble: portrait ? { x: 24, y: ins.top + 110, w: W - 48, h: 124 } : { x: ins.left + 24, y: 18, w: Math.min(560, W - 224 - ins.left), h: 134 }, hud: { x: W - 160, y: 0, w: 160, h: 96 }, garland: { x0: 60, x1: W - 60, y: portrait ? ins.top + 318 : 198, sag: 22 }, groundY: gy };
  }
}

function pageScene({ mood, W, H, E, U, src, R, cols, cloud }) {
  const load = s => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error('bad image ' + s.slice(0, 60))); i.src = s; });
  const tileXs = (x0, tw, W) => { const out = []; let x = x0 - Math.ceil((x0 + 0.01) / tw) * tw; for (; x < W; x += tw) out.push(x); return out; };
  return (async () => {
    const im = {}; for (const k of Object.keys(src)) im[k] = await load(src[k]);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    // 1. sky
    const gr = g.createLinearGradient(0, 0, 0, E.lawnY); for (const [o, col] of R.SKY[mood]) gr.addColorStop(o, col);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    let seed = 12345; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const sn = E.sun[mood], sa = mood === 'rain' ? 0.12 : 1;
    {
      const warm = mood === 'rain' ? '236,240,248' : '255,248,220';
      const glow = g.createRadialGradient(sn.x, sn.y, sn.size * 0.2, sn.x, sn.y, sn.size * 1.5);
      glow.addColorStop(0, `rgba(${warm},${0.5 * sa})`); glow.addColorStop(1, `rgba(${warm},0)`);
      g.fillStyle = glow; g.beginPath(); g.arc(sn.x, sn.y, sn.size * 1.5, 0, 7); g.fill();
      g.globalAlpha = sa; g.drawImage(im['env/sun'], sn.x - sn.size / 2, sn.y - sn.size / 2, sn.size, sn.size); g.globalAlpha = 1;
    }
    const nCl = { sunny: 3, breezy: 5, rain: 6, rainbow: 3 }[mood];
    for (let i = 0; i < nCl; i++) {   // a few clouds (weather owns the real ones), tinted like render._cloud
      const ci = im[i % 2 ? 'env/cloud_b' : 'env/cloud_a'], s = E.clouds.s * (0.8 + 0.5 * rnd()) * (mood === 'rain' ? 1.25 : 1), x = (i + 0.2 + rnd() * 0.6) * W / nCl, y = E.clouds.y0 + rnd() * (E.clouds.y1 - E.clouds.y0);
      const w = 300 * s, h = 140 * w / 300, off = document.createElement('canvas'); off.width = Math.ceil(w); off.height = Math.ceil(h); const o2 = off.getContext('2d');
      o2.drawImage(ci, 0, 0, w, h); if (cloud.tint) { o2.globalCompositeOperation = 'source-atop'; o2.fillStyle = cloud.tint; o2.fillRect(0, 0, w, h); }
      g.globalAlpha = cloud.alpha; g.drawImage(off, x - w / 2, y - h / 2); g.globalAlpha = 1;
    }
    if (mood === 'rainbow' && E.rainbow) { g.globalAlpha = 0.85; g.drawImage(im['env/rainbow'], E.rainbow.x, E.rainbow.y, E.rainbow.w, E.rainbow.h); g.globalAlpha = 1; }
    // 2. layers
    const lay = (name, Ly) => { for (const x of tileXs(Ly.x0, Ly.w, W)) g.drawImage(im[name], x, Ly.y, Ly.w + 0.5, Ly.h); };
    lay('env/far_' + mood, E.far);
    const lg = g.createLinearGradient(0, E.lawnY, 0, H); lg.addColorStop(0, R.LAWN[mood][0]); lg.addColorStop(1, R.LAWN[mood][1]);
    g.fillStyle = lg; g.fillRect(0, E.lawnY - 0.5, W, H - E.lawnY + 0.5);
    lay('env/mid_' + mood, E.mid);
    { const Ly = E.ground, t = im['env/ground_' + mood], cy = Math.max(Ly.y, Ly.crop), k = t.height / Ly.h, sy = (cy - Ly.y) * k;
      for (const x of tileXs(Ly.x0, Ly.w, W)) g.drawImage(t, 0, sy, t.width, t.height - sy, x, cy, Ly.w + 0.5, H - cy); }
    // sunbeams (as render.js)
    const BA = R.BEAMS[mood] * sa;
    if (BA > 0.005) {
      const ya = sn.y, yb = E.lawnY + 0.25 * (H - E.lawnY), n = R.BEAMS.n;
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < n; i++) {
        const a = Math.PI / 2 + R.BEAMS.fan * ((i + 0.5) / n * 2 - 1) + 0.25, w = 0.06 + 0.03 * (i % 2);
        const L = (yb - ya) / Math.max(0.2, Math.sin(a)), x1 = sn.x + Math.cos(a - w) * L, x2 = sn.x + Math.cos(a + w) * L;
        const bg = g.createLinearGradient(0, ya, 0, yb);
        bg.addColorStop(0, `rgba(${R.BEAMS.rgb},0)`); bg.addColorStop(0.3, `rgba(${R.BEAMS.rgb},${BA * (i % 2 ? 0.6 : 1)})`); bg.addColorStop(1, `rgba(${R.BEAMS.rgb},0)`);
        g.fillStyle = bg; g.beginPath(); g.moveTo(sn.x, ya); g.lineTo(x1, yb); g.lineTo(x2, yb); g.closePath(); g.fill();
      }
      g.restore();
    }
    if (mood === 'rain') { g.fillStyle = 'rgba(70,82,104,0.1)'; g.fillRect(0, 0, W, H); }
    // rain particles full-screen (+ splashes on the lawn)
    if (mood === 'rain') {
      for (let i = 0; i < 110; i++) { const x = rnd() * W, y = rnd() * H, s = 20 + rnd() * 10; g.save(); g.translate(x, y); g.rotate(0.18); g.globalAlpha = 0.75; g.drawImage(im['particles/drop'], -s / 2, -s / 2, s, s); g.restore(); }
      for (let i = 0; i < 14; i++) { const x = rnd() * W, y = Math.max(E.lawnY + 10, U.groundY - 120) + rnd() * 140, s = 22; g.globalAlpha = 0.85; g.drawImage(im['particles/splash'], x - s / 2, y - s / 2, s, s); g.globalAlpha = 1; }
    }
    // ---- placeholders: bubble, HUD, bluebell vine on bean poles, stumps + mushrooms (answer colours), Tutu (grey owl blob), crook + can
    const rr = (x, y, w, h, r, fill) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); };
    rr(U.bubble.x, U.bubble.y, U.bubble.w, U.bubble.h, 26, 'rgba(255,255,255,0.93)');
    rr(W - 160, 16, 144, 64, 20, 'rgba(255,255,255,0.9)');
    const G = U.garland;
    for (const px of [G.x0, G.x1]) { g.strokeStyle = '#C8AE76'; g.lineWidth = 7; g.beginPath(); g.moveTo(px, G.y - 6); g.lineTo(px + (px < W / 2 ? -6 : 6), U.groundY); g.stroke(); }
    g.strokeStyle = '#5E9A4E'; g.lineWidth = 4; g.beginPath(); g.moveTo(G.x0, G.y); g.quadraticCurveTo((G.x0 + G.x1) / 2, G.y + 44, G.x1, G.y); g.stroke();
    for (let i = 0; i < 6; i++) { const u = (i + 1) / 7, x = G.x0 + (G.x1 - G.x0) * u, y = G.y + 22 * 4 * u * (1 - u); g.fillStyle = i < 2 ? cols[i] : '#E9E6F2'; g.beginPath(); g.moveTo(x - 12, y + 34); g.quadraticCurveTo(x, y + 2, x + 12, y + 34); g.closePath(); g.fill(); }
    U.pads.forEach((pd, i) => {
      const s = U.item, w = U.cush.w || 1.25 * s, h = U.cush.h || 0.32 * s, col = cols[i % cols.length];
      // stump: top ellipse at the pad, bark side down to pd.y + h
      g.fillStyle = 'rgba(40,50,30,0.22)'; g.beginPath(); g.ellipse(pd.x, pd.y + h, w * 0.52, h * 0.22, 0, 0, 7); g.fill();
      g.fillStyle = '#8A6A4A'; g.beginPath(); g.moveTo(pd.x - w * 0.42, pd.y); g.lineTo(pd.x - w * 0.46, pd.y + h); g.quadraticCurveTo(pd.x, pd.y + h * 1.25, pd.x + w * 0.46, pd.y + h); g.lineTo(pd.x + w * 0.42, pd.y); g.fill();
      g.fillStyle = '#E7C894'; g.beginPath(); g.ellipse(pd.x, pd.y, w * 0.42, h * 0.28, 0, 0, 7); g.fill();
      g.fillStyle = '#8DBF6A'; g.beginPath(); g.ellipse(pd.x - w * 0.3, pd.y - 2, w * 0.14, h * 0.14, 0, 0, 7); g.fill();
      // mushroom: stalk + cap with white spots
      g.fillStyle = '#FFF3DE'; g.strokeStyle = '#5A4636'; g.lineWidth = 3;
      g.beginPath(); g.roundRect(pd.x - 0.19 * s, pd.y - 0.36 * s, 0.38 * s, 0.36 * s, 8); g.fill(); g.stroke();
      g.fillStyle = col; g.beginPath(); g.moveTo(pd.x - 0.5 * s, pd.y - 0.32 * s); g.bezierCurveTo(pd.x - 0.5 * s, pd.y - 0.98 * s, pd.x + 0.5 * s, pd.y - 0.98 * s, pd.x + 0.5 * s, pd.y - 0.32 * s); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#FFFDF6'; for (const [dx, dy, r] of [[-0.24, -0.5, 0.07], [0.05, -0.66, 0.08], [0.28, -0.46, 0.06]]) { g.beginPath(); g.arc(pd.x + dx * s, pd.y + dy * s, r * s, 0, 7); g.fill(); }
    });
    const Cy = U.cymbal; g.strokeStyle = '#2E2E33'; g.lineWidth = 5; g.beginPath(); g.moveTo(Cy.x, Cy.y); g.lineTo(Cy.x, Cy.y - 130); g.arc(Cy.x + 18, Cy.y - 130, 18, Math.PI, 0); g.stroke();
    g.fillStyle = '#AEB8BF'; g.beginPath(); g.roundRect(Cy.x + 12, Cy.y - 100, 44, 38, 8); g.fill();
    const Pd = U.tutu; g.fillStyle = '#B8977A'; g.strokeStyle = '#5A4636'; g.lineWidth = 5;
    g.beginPath(); g.ellipse(Pd.x, Pd.y - Pd.h * 0.4, Pd.h * 0.32, Pd.h * 0.4, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#F6EBDA'; g.beginPath(); g.ellipse(Pd.x + 8, Pd.y - Pd.h * 0.34, Pd.h * 0.2, Pd.h * 0.26, 0, 0, 7); g.fill();
    g.fillStyle = '#FFFFFF'; for (const dx of [-0.1, 0.14]) { g.beginPath(); g.arc(Pd.x + dx * Pd.h, Pd.y - Pd.h * 0.62, Pd.h * 0.09, 0, 7); g.fill(); g.stroke(); }
    // the lawn line / groundY ticks (debug, right edge)
    g.lineWidth = 2; g.setLineDash([6, 6]);
    for (const [y, col] of [[E.lawnY, '#C0392B'], [U.groundY, '#1E8449']]) { g.strokeStyle = col; g.beginPath(); g.moveTo(W - 40, y); g.lineTo(W, y); g.stroke(); }
    g.setLineDash([]);
    for (const s of E.sinks) { g.strokeStyle = '#8E44AD'; g.lineWidth = 2; g.beginPath(); g.arc(s.x, s.y, 8, 0, 7); g.stroke(); }
    // a few mood particles
    const pk = { sunny: ['mote', 'glint'], breezy: ['leaf', 'petal'], rain: ['drop', 'drop'], rainbow: ['sparkle', 'mote'] }[mood];
    for (let i = 0; i < 14; i++) { const name = pk[i % 2], s = 14 + (i % 4) * 5, x = (i * 0.618 % 1) * W, y = ((i * 0.37 + 0.05) % 1) * H * 0.8; g.drawImage(im['particles/' + name], x - s / 2, y - s / 2, s, s); }
    return c.toDataURL('image/png');
  })();
}

function pageSeams({ src, list }) {
  const load = s => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error('bad image ' + s.slice(0, 60))); i.src = s; });
  return (async () => {
    let total = 0; for (const [, w, h] of list) total += h / 2 * (1200 / w) + 12;
    const out = document.createElement('canvas'); out.width = 1800; out.height = Math.ceil(total);
    const o = out.getContext('2d'); o.fillStyle = '#556'; o.fillRect(0, 0, out.width, out.height);
    const scores = []; let y = 0, bad = 0;
    for (const [n, w, h, zy, bg] of list) {
      const im = await load(src[n]);
      const c = document.createElement('canvas'); c.width = 2 * w; c.height = h; const g = c.getContext('2d');
      g.fillStyle = bg; g.fillRect(0, 0, 2 * w, h);
      g.drawImage(im, 0, 0, w, h); g.drawImage(im, w, 0, w, h);
      const d = g.getImageData(0, 0, 2 * w, h).data;
      const col = (x1, x2) => { let t = 0; for (let yy = 0; yy < h; yy++) { const i = (yy * 2 * w + x1) * 4, j = (yy * 2 * w + x2) * 4; for (let q = 0; q < 3; q++) t += Math.abs(d[i + q] - d[j + q]); } return t / h; };
      const seam = col(w - 1, w); let sum = 0; for (let x = 50; x < w - 50; x++) sum += col(x, x + 1);
      const avg = sum / (w - 100);
      // a real seam = rows where the edge pair differs much more than both neighbouring pairs
      const px = (yy, x1, x2) => { let t = 0; const i = (yy * 2 * w + x1) * 4, j = (yy * 2 * w + x2) * 4; for (let q = 0; q < 3; q++) t += Math.abs(d[i + q] - d[j + q]); return t; };
      let breaks = 0; for (let yy = 0; yy < h; yy++) { const s0 = px(yy, w - 1, w); if (s0 > 40 && s0 > 3 * (px(yy, w - 2, w - 1) + px(yy, w, w + 1) + 5)) breaks++; }
      const ok = breaks <= 8; if (!ok) bad++;   // a few rows = a feature ending exactly on the edge (its wrapped copy lies off-canvas): fine
      scores.push(`${n.padEnd(22)} seam=${seam.toFixed(2)} interiorAvg=${avg.toFixed(2)} breakRows=${breaks} ${ok ? 'OK' : 'CHECK'}`);
      const dh = h / 2 * (1200 / w);
      o.drawImage(c, 0, y, 1200, dh);
      o.save(); o.setLineDash([6, 6]); o.strokeStyle = 'red'; o.lineWidth = 1.5; o.beginPath(); o.moveTo(600, y); o.lineTo(600, y + dh); o.stroke(); o.restore();
      const zh = Math.min(h, dh / 4);
      o.imageSmoothingEnabled = false; o.drawImage(c, w - 74, Math.max(0, Math.min(h - zh, zy)), 148, zh, 1210, y, 592, zh * 4 > dh ? dh : zh * 4); o.imageSmoothingEnabled = true;
      y += dh + 12;
    }
    return { url: out.toDataURL('image/png'), scores, bad };
  })();
}

function pageParticles({ src, parts, extras }) {
  const load = s => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error('bad image ' + s.slice(0, 60))); i.src = s; });
  return (async () => {
    const c = document.createElement('canvas'); c.width = 110 * parts.length + 20; c.height = 600; const g = c.getContext('2d');
    g.fillStyle = '#B9E5F9'; g.fillRect(0, 0, c.width, 130); g.fillStyle = '#A6C17D'; g.fillRect(0, 130, c.width, 130); g.fillStyle = '#8C9DB4'; g.fillRect(0, 260, c.width, 140);
    let x = 20;
    for (const p of parts) { const im = await load(src['particles/' + p]); for (const y0 of [0, 130, 260]) p === 'mist' ? g.drawImage(im, x - 20, y0 + 25, 128, 64) : g.drawImage(im, x, y0 + 17, 88, 88); x += 110; }   // sky / lawn / rain sky
    g.fillStyle = '#86C7EE'; g.fillRect(0, 400, c.width, 200);
    x = 20; for (const e of extras) { const im = await load(src[e]); const w = e.includes('cloud') ? 300 : e.includes('rainbow') ? 600 : 200, h = e.includes('cloud') ? 140 : e.includes('rainbow') ? 300 : 200; const k = (e.includes('rainbow') ? 340 : 160) / Math.max(w, h); g.drawImage(im, x, 410, w * k, h * k); x += w * k + 40; }
    return c.toDataURL('image/png');
  })();
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(DOCS, { recursive: true });
  const b = await chromium.launch(); const pg = await b.newPage();
  await pg.setContent('<html><body style="margin:0"></body></html>');
  const save = (url, file) => fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  const only = process.argv[2];
  for (const [name, w, h, ins, keep] of VIEWS) for (const m of MOODS) {
    if (only && !`${name}_${m}`.includes(only)) continue;
    const { W, H, ins: I } = logical(w, h, ins), E = envLayout(W, H, I), U = uiLayout(W, H, I);
    save(await pg.evaluate(pageScene, { mood: m, W, H, E, U, src: SRC, R: { SKY, LAWN, BEAMS }, cols: COLS[m], cloud: CLOUDS[m] }), path.join(keep ? DOCS : OUT, `env_${name}_${m}.png`));
    if (m === 'sunny') console.log(name, `${W}x${H}`, JSON.stringify({ lawnY: E.lawnY, worldGroundY: U.groundY, realLayout: U.real, farY: E.far.y, hill: E.far.hill, midY: E.mid.y, crop: E.ground.crop, beds: E.sinks.length, garland: U.garland.y }));
  }
  if (!only || only === 'sheet') save(await pg.evaluate(pageParticles, { src: SRC, parts: PARTS, extras: ['env/sun', 'env/cloud_a', 'env/cloud_b', 'env/rainbow'] }), path.join(DOCS, 'env_particles.png'));
  let bad = 0;
  if (!only || only === 'seams') {
    const list = MOODS.flatMap(s => [['env/far_' + s, 1200, ENV.FAR_H, 300, '#FF00FF'], ['env/mid_' + s, 1200, ENV.MID_H, 180, LAWN[s][0]], ['env/ground_' + s, 1200, ENV.GROUND_H, 300, LAWN[s][1]]]);
    const sm = await pg.evaluate(pageSeams, { src: SRC, list }); save(sm.url, path.join(DOCS, 'env_seams.png')); console.log(sm.scores.join('\n')); bad = sm.bad;
  }
  await b.close(); console.log('wrote', DOCS, '+', OUT);
  if (bad) { console.error(bad + ' seam(s) to CHECK'); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
