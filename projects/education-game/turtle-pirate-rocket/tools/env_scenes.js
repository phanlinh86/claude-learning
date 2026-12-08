// Coco's Coconut Rocket: lagoon environment RECIPE + preview scenes + seam test (Playwright + canvas).
// Run after tools/art_env.js:   node tools/env_scenes.js [filter]      (filter e.g. "rain", "720x1556", "seams")
// Writes docs/art/env_<mood>_<WxH>.png, docs/art/env_seams.png, docs/art/env_sky.png (sun / clouds / rainbow / particles), prints a
// placement check (beach props vs the slingshot / map keep boxes, the parrot perch, the dolphin lane) and a contrast table (answer
// colours vs the sea around the fake islands; the landing circle is cream, so the real check is thing-vs-circle, which is fixed).
//
// ================================== RECIPE (render.js copies this; all numbers are logical px) ==================
// render.js pastes envLayout / tileXs / drawEnv verbatim (pure, no DOM at load, no requires) plus the tables
// (MOODS, SKY, SEA, K, SUN, CLOUDS, RAINBOW, PARTICLES, TILES, ROWS) and `const RECIPE_TABLES = { SKY, SEA, SUN, CLOUDS, RAINBOW };`.
//   L = envLayout(W, H, ins, layout)     pass world.layout (reads horizonY, canopyY, sky, sea, play, bubble, hud, hudKeep, home;
//                                        every field falls back to the DESIGN §2 formula)
//   drawEnv(g, L, m, img, opt) draws, in this order:
//   0 sky     : vertical gradient SKY[m] from y 0 to L.horizonY (fillRect 0 … horizonY).
//   1 sea     : vertical gradient SEA[m].far (at horizonY) → SEA[m].near (at L.canopyY), fillRect horizonY … H (the beach covers
//               the rest). CR.CanopyArt.drawSea adds the animated surface later (it does NOT refill by default).
//   2 sun     : env/sun.svg (200×200) centred at L.suns[m] {x, y, size} + a soft radial glow (r 1.3·size); SUN[m].a (rain 0)
//               × opt.sunA (weather.ambient.sunA). Placed 'high': landscape in the gap between bubble and HUD (else just under
//               the HUD), portrait under the bubble on the right; always above the horizon. L.sunX = the glint column for drawSea.
//   3 rainbow : env/rainbow.svg (1000×500, feet = row 500) at L.rainbow {x (left), y (top), w, h}, its feet ON the horizon,
//               clipped to y < horizonY; alpha = opt.rainbowA (weather.ambient.rainbow) else RAINBOW[m].a (rainbow mood 0.85).
//   4 clouds  : opt.clouds [{kind 'a'|'b'|'rain', x, y, s, a}] (centres, from weather.clouds placed into L.clouds {y0, y1, s}):
//               env/cloud_<kind>.svg (300×140) × s, CLOUDS[m].alpha, 'source-atop' tint CLOUDS[m].tint (via opt.cloudImg).
//               CLOUDS[m].kinds is the kind cycle for the weather's clouds (rain: rain clouds mostly), n = how many.
//   5 far     : tile env/far_<m> (L.far.w × L.far.h) at x ∈ tileXs(L.far.x0, L.far.w, W), top y = L.far.y, so its bottom row
//               (FAR_BASE 240) lands exactly on horizonY.
//   6 mid     : tile env/mid_<m> at L.mid (top row = horizonY), transparent sea texture.
//   Scale rule (skill rule): k = K[layer] × kp, kp = 1 landscape, 1.15 portrait, 1.36 tall portrait (H/W > 1.6).
//   Every layer is uniformly scaled → CR.Assets.exact(name, round(w·rs), round(h·rs)) once per size.
//   Mood crossfade (2.5 s): draw the old mood's stack, then the new one with globalAlpha = mix (opt.alpha; CanopyArt opt.alpha).
// Then (DESIGN §7): CR.CanopyArt.drawSea(ctx, layout, m, {t, wind, rain, sunX: L.sunX, quality, alpha}) → ripples → back
//   particles → trail → sandbars → islands → splashes → CR.CanopyArt.drawCanopy(ctx, layout, m, {t, wind, quality, dpr: rs, alpha})
//   → map on its post → slingshot back → parrot / dolphin / fish → … CanopyArt.drawLianas (corner fronds) may go right after
//   drawEnv (behind everything else) — the fronds stay above play.y0, behind the HUD / bubble.
// =================================================================================================================
'use strict';
const fs = require('fs');
const path = require('path');
const ENV = require('./art_env.js');

const MOODS = ['sunny', 'breezy', 'rain', 'rainbow'];
const SKY = {                 // = tools/art_env.js SKY (asserted below), DESIGN §3
  sunny: [[0, '#A9D8F2'], [1, '#E6F4F7']],
  breezy: [[0, '#9CCBE4'], [1, '#DCEFF2']],
  rain: [[0, '#8E9DAE'], [1, '#B9C4CE']],
  rainbow: [[0, '#A7D5EE'], [1, '#F1F0E2']],
};
const SEA = {                 // = tools/art_env.js SEA = CanopyArt SEA; far = at the horizon, near = at the shoreline
  sunny: { far: '#5FB0BC', near: '#8FD3D1' },
  breezy: { far: '#5AA7B6', near: '#88CBCB' },
  rain: { far: '#6A8F97', near: '#7FA9AE' },
  rainbow: { far: '#63B4C0', near: '#94D6D3' },
};
const K = { far: 1.3, mid: 0.7 };
// sun per mood: fx shifts it inside its slot (0 left … 1 right)
const SUN = {
  sunny: { a: 1, size: 100, glow: '255,248,222', fx: 0.65 },
  breezy: { a: 0.95, size: 92, glow: '255,250,230', fx: 0.4 },
  rain: { a: 0, size: 92, glow: '235,238,240', fx: 0.5 },
  rainbow: { a: 0.95, size: 96, glow: '255,244,226', fx: 0.85 },
};
const CLOUDS = {
  sunny: { n: 3, alpha: 0.95, kinds: ['a', 'b'], tint: null },
  breezy: { n: 5, alpha: 0.95, kinds: ['b', 'a', 'b'], tint: 'rgba(236,244,248,0.2)' },
  rain: { n: 5, alpha: 1, kinds: ['rain', 'rain', 'b'], tint: 'rgba(122,136,154,0.32)' },
  rainbow: { n: 3, alpha: 0.9, kinds: ['b', 'a'], tint: 'rgba(255,240,224,0.22)' },
};
const RAINBOW = { sunny: { a: 0 }, breezy: { a: 0 }, rain: { a: 0 }, rainbow: { a: 0.85 } };
// weather particles per mood (names in particles/): back = behind the islands, front = in front (few, small)
const PARTICLES = {
  sunny: { back: ['sparkle', 'mote'], front: ['petal'], n: 12 },
  breezy: { back: ['leaf', 'petal'], front: ['leaf'], n: 18 },
  rain: { back: ['drop'], front: ['drop'], n: 40 },
  rainbow: { back: ['sparkle', 'bubble'], front: ['bubble'], n: 16 },
  burst: ['star', 'sparkle', 'confetti_a', 'confetti_b', 'dot', 'bubble', 'shell'],
};
const TILES = { far: [1200, 240], mid: [1200, 120], cloud: [300, 140], sun: [200, 200], rainbow: [1000, 500] };
const ROWS = { farBase: 240, midFade: 90, farFocus: 625 };

/** Pure layout of the background for a W × H screen. ins = safe-area insets; layout = world.layout. */
function envLayout(W, H, ins, layout) {
  ins = ins || { top: 0, left: 0, right: 0, bottom: 0 };
  const lay = layout || {};
  const portrait = H > W, tall = H / W > 1.6;
  const play = lay.play || { y0: ins.top + (portrait ? 244 : 162) };
  const hm = lay.home ? (lay.home.x0 != null ? lay.home : { x0: lay.home.x, x1: lay.home.x + lay.home.w, y0: lay.home.y, y1: lay.home.y + lay.home.h }) : null;
  const canopyY = Math.round(lay.canopyY != null ? lay.canopyY : (portrait ? H - ins.bottom - Math.round(280 * (tall ? 1.15 : 1)) + 30 : H - ins.bottom - 70));
  const skyY0 = lay.sky && lay.sky.y0 != null ? lay.sky.y0 : play.y0;
  const horizonY = Math.round(lay.horizonY != null ? lay.horizonY : skyY0 + 0.26 * (canopyY - skyY0));
  const sx0 = lay.sea && lay.sea.x0 != null ? lay.sea.x0 : (portrait ? ins.left : (hm ? hm.x1 : ins.left + 272));
  const sx1 = lay.sea && lay.sea.x1 != null ? lay.sea.x1 : W - ins.right;
  const kp = portrait ? (tall ? 1.36 : 1.15) : 1;            // skill rule: background layers ×1.36 on tall portrait
  const kf = K.far * kp, km = K.mid * kp;
  // the far strip: the lighthouse (tile x 470) … ship (780) group lands in the middle of the sea (FAR_FOCUS 625)
  const far = { k: kf, w: 1200 * kf, h: 240 * kf, x0: Math.round((sx0 + sx1) / 2 - ROWS.farFocus * kf), y: horizonY - 240 * kf };
  const mid = { k: km, w: 1200 * km, h: 120 * km, x0: Math.round(W * 0.5 - 600 * km), y: horizonY };
  const sky = { y0: 0, y1: horizonY };
  const sea = { x0: sx0, x1: sx1, y0: horizonY, y1: canopyY };
  // HUD: the logical keep box together with the MEASURED DOM HUD (world.hudKeep)
  const hud0 = lay.hud || { x: W - ins.right - 160, y: 0, w: 160 + ins.right, h: ins.top + 96 };
  const hk = lay.hudKeep && lay.hudKeep[0];
  const hud = hk ? { x: Math.min(hud0.x, hk.x), y: 0, w: Math.max(hud0.x + hud0.w, hk.x + hk.w) - Math.min(hud0.x, hk.x), h: Math.max(hud0.y + hud0.h, hk.y + hk.h) } : hud0;
  const bub = lay.bubble || (portrait ? { x: ins.left + 24, y: ins.top + 110, w: W - ins.left - ins.right - 48, h: 124 } : { x: ins.left + 24, y: ins.top + 18, w: Math.min(700, W - ins.left - 224), h: 134 });
  // sun per mood ('high', always above the horizon with a margin)
  const suns = {};
  for (const m of Object.keys(SUN)) {
    const S = SUN[m], size = Math.round(S.size * (portrait ? 1.05 : 1));
    let x, y;
    if (portrait) {
      x = sx0 + (0.55 + 0.35 * S.fx) * (sx1 - sx0);
      y = Math.max(bub.y + bub.h, hud.y + hud.h) + 0.7 * size;
    } else {
      const gx0 = bub.x + bub.w + 12, gx1 = hud.x - 12;
      if (gx1 - gx0 >= size + 20) { x = gx0 + size / 2 + 10 + S.fx * (gx1 - gx0 - size - 20); y = ins.top + Math.max(size * 0.62, (play.y0 - ins.top) * 0.45); }
      else {   // no gap: just under the HUD at the right edge (right of the bubble when possible, else under the bubble)
        x = sx1 - size * 0.75 - (1 - S.fx) * 30;
        y = (x - size * 0.6 > bub.x + bub.w ? hud.y + hud.h : Math.max(hud.y + hud.h, bub.y + bub.h)) + size * 0.62;
      }
    }
    y = Math.min(y, horizonY - size * 0.62);
    suns[m] = { x: Math.round(x), y: Math.round(y), size };
  }
  // rainbow: a wide arc over the sea, feet on the horizon, top below the screen top
  const rw = Math.round(Math.min((portrait ? 0.96 : 0.72) * (sx1 - sx0), 2 * (horizonY - ins.top - 14)));
  const rcx = portrait ? (sx0 + sx1) / 2 - 0.04 * W : sx0 + 0.42 * (sx1 - sx0);
  const rainbow = { x: Math.round(rcx - rw / 2), y: horizonY - rw / 2, w: rw, h: rw / 2 };
  const clouds = { y0: ins.top + 26, y1: Math.max(ins.top + 44, horizonY - (portrait ? 70 : 54)), s: (portrait ? 0.46 : 0.42) * Math.sqrt(kp) };
  return { W, H, portrait, tall, kp, horizonY, canopyY, far, mid, sky, sea, sun: suns.sunny, suns, sunX: suns.sunny.x, rainbow, clouds, _g: null };
}
/** x positions to tile a layer of width tw whose reference tile starts at x0 so that [0, W) is covered. */
function tileXs(x0, tw, W) { const out = []; let x = x0 - Math.ceil((x0 + 0.01) / tw) * tw; for (; x < W; x += tw) out.push(x); return out; }
/** Draw the background for mood m. img(name) → a drawable for 'env/far_sunny' etc. (Image or CR.Assets.exact canvas).
 *  opt = { clouds: [{kind:'a'|'b'|'rain', x, y, s, a?}] (centres), cloudImg(kind, m) → tinted drawable (optional), alpha,
 *  sunA (0..1 multiplier, weather.ambient.sunA), rainbowA (0..1, weather.ambient.rainbow; default RAINBOW[m].a) }.
 *  Pure canvas; gradients cached on L per context. */
function drawEnv(g, L, m, img, opt) {
  opt = opt || {};
  const W = L.W, R = RECIPE_TABLES, hz = L.horizonY;
  g.save(); if (opt.alpha != null) g.globalAlpha = opt.alpha;
  const a0 = g.globalAlpha;
  const tile = (name, Ly) => { const im = img(name); if (!im) return; for (const x of tileXs(Ly.x0, Ly.w, W)) g.drawImage(im, Math.floor(x), Math.round(Ly.y), Math.ceil(Ly.w) + 1, Math.round(Ly.h)); };
  if (!L._g || L._g.ctx !== g) L._g = { ctx: g, sky: {}, sea: {}, glow: {} };
  // 0 sky, 1 sea
  let gr = L._g.sky[m];
  if (!gr) { gr = g.createLinearGradient(0, 0, 0, hz); for (const [o, c] of R.SKY[m]) gr.addColorStop(o, c); L._g.sky[m] = gr; }
  g.fillStyle = gr; g.fillRect(0, 0, W, hz + 1);
  let gs = L._g.sea[m];
  if (!gs) { gs = g.createLinearGradient(0, hz, 0, L.canopyY); gs.addColorStop(0, R.SEA[m].far); gs.addColorStop(1, R.SEA[m].near); L._g.sea[m] = gs; }
  g.fillStyle = gs; g.fillRect(0, hz, W, L.H - hz);
  g.save(); g.beginPath(); g.rect(0, 0, W, hz); g.clip();
  // 2 sun + glow
  const sm = R.SUN[m], sn = L.suns[m], ba = sm.a * (opt.sunA == null ? 1 : opt.sunA);
  if (ba > 0.01) {
    let gl = L._g.glow[m];
    if (!gl) { gl = g.createRadialGradient(sn.x, sn.y, sn.size * 0.2, sn.x, sn.y, sn.size * 1.3); gl.addColorStop(0, `rgba(${sm.glow},0.45)`); gl.addColorStop(1, `rgba(${sm.glow},0)`); L._g.glow[m] = gl; }
    g.globalAlpha = a0 * ba; g.fillStyle = gl; g.beginPath(); g.arc(sn.x, sn.y, sn.size * 1.3, 0, 7); g.fill();
    const si = img('env/sun'); if (si) g.drawImage(si, sn.x - sn.size / 2, sn.y - sn.size / 2, sn.size, sn.size);
    g.globalAlpha = a0;
  }
  // 3 rainbow (feet on the horizon)
  const ra = opt.rainbowA != null ? opt.rainbowA : R.RAINBOW[m].a;
  if (ra > 0.01) { const im = img('env/rainbow'), rb = L.rainbow; if (im) { g.globalAlpha = a0 * ra; g.drawImage(im, rb.x, rb.y, rb.w, rb.h); g.globalAlpha = a0; } }
  g.restore();
  // 4 clouds
  const cc = R.CLOUDS[m];
  for (const c of opt.clouds || []) {
    const im = opt.cloudImg ? opt.cloudImg(c.kind, m) : img('env/cloud_' + c.kind), w = 300 * c.s, h = 140 * c.s;
    if (!im) continue;
    g.globalAlpha = a0 * cc.alpha * (c.a == null ? 1 : c.a); g.drawImage(im, c.x - w / 2, c.y - h / 2, w, h);
  }
  g.globalAlpha = a0;
  // 5 far (bottom on the horizon), 6 mid (top on the horizon)
  tile('env/far_' + m, L.far); tile('env/mid_' + m, L.mid);
  g.restore();
}
// the tables drawEnv reads (render.js: `const RECIPE_TABLES = { SKY, SEA, SUN, CLOUDS, RAINBOW };`)
const RECIPE_TABLES = { SKY, SEA, SUN, CLOUDS, RAINBOW };

const RECIPE = {
  MOODS,                       // ['sunny','breezy','rain','rainbow'] = weather 0..3
  SKY, SEA, K, SUN, CLOUDS, RAINBOW, PARTICLES, TILES, ROWS,
  HAZE: ENV.HAZE,              // the horizon haze per mood (title / Talk-time backdrops)
  envLayout, tileXs, drawEnv,
};
module.exports = { RECIPE, envLayout, tileXs, drawEnv, fakeLayout };
// the literal tables must match the generator
{ const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (!eq(SKY, ENV.SKY) || !eq(SEA, ENV.SEA) || ROWS.farBase !== ENV.FAR_BASE || TILES.far[1] !== ENV.FAR_H || TILES.mid[1] !== ENV.MID_H || ROWS.midFade !== ENV.MID_FADE) throw new Error('RECIPE tables out of sync with tools/art_env.js'); }

/** A DESIGN §2 layout for previews / tests (world.js computes the real one). ins in logical px. */
function fakeLayout(W, H, ins, age) {
  ins = Object.assign({ top: 0, left: 0, right: 0, bottom: 0 }, ins || {});
  const portrait = H > W, tall = H / W > 1.6, phone = Math.max(W, H) / Math.min(W, H) > 1.9;
  const bx = ins.left + 24;
  const bubble = portrait ? { x: bx, y: ins.top + 110, w: W - bx - ins.right - 24, h: phone ? 150 : 124 } : { x: bx, y: ins.top + 18, w: Math.min(phone ? 960 : 700, W - ins.right - 200 - bx), h: 134 };
  const hud = { x: W - ins.right - 160, y: 0, w: 160 + ins.right, h: ins.top + 96 };
  const band = portrait ? Math.max(bubble.y + bubble.h, hud.y + hud.h) : bubble.y + bubble.h;
  const play = { x0: ins.left, y0: band + 10, x1: W - ins.right, y1: H - ins.bottom - (portrait ? 26 : 14) };
  let home, pad, canopyY, map;
  if (!portrait) {
    const homeW = 272;
    home = { x0: 0, x1: ins.left + homeW, y0: play.y0, y1: H };
    pad = { x: ins.left + 150, y: H - ins.bottom - 70 };
    canopyY = H - ins.bottom - 70;
    map = { x0: ins.left + 14, x1: ins.left + 234, y0: play.y0 + 6, y1: play.y0 + 156 };
  } else {
    const homeH = Math.round(280 * (tall ? 1.15 : 1));
    home = { x0: 0, x1: W, y0: H - ins.bottom - homeH, y1: H };
    pad = { x: ins.left + 170, y: H - ins.bottom - 80 };
    canopyY = home.y0 + 30;
    map = { x1: W - ins.right - 14, x0: W - ins.right - 234, y1: home.y0 - 8, y0: home.y0 - 158 };
  }
  const sky = portrait ? { x0: ins.left, x1: W - ins.right, y0: play.y0, y1: canopyY } : { x0: home.x1, x1: W - ins.right, y0: play.y0, y1: canopyY };
  const horizonY = Math.round(sky.y0 + 0.26 * (canopyY - sky.y0));
  const sea = { x0: sky.x0, x1: sky.x1, y0: horizonY, y1: canopyY };
  const sling = { lx: pad.x - 70, ly: pad.y - 120, rx: pad.x + 70, ry: pad.y - 120, postY: pad.y + 30 };
  const slots = [0, 1, 2, 3].map(j => ({ x: map.x0 + 34 + j * 50, y: map.y0 + (j % 2 ? 50 : 100) }));
  const mapX = { x: map.x1 - 26, y: map.y0 + 40 };
  const S = (age || 4) <= 4 ? 190 : 176, itemH = 0.55 * S;
  const rocketH = phone ? 165 : 150;
  return { W, H, ins, portrait, tall, phone, bubble, hud, play, home, sky, canopyY, horizonY, sea, pad, sling, map, slots, mapX, rocketH, S, itemH };
}
if (require.main !== module) return;

// ----------------------------------------------------------------------------------------------------- previews
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const ART = path.join(ROOT, 'docs/art');
const PARTS = ['mote', 'sparkle', 'star', 'leaf', 'petal', 'drop', 'bubble', 'confetti_a', 'confetti_b', 'dot', 'shell'];
const NAMES = ['env/sun', 'env/cloud_a', 'env/cloud_b', 'env/cloud_rain', 'env/rainbow', ...MOODS.flatMap(s => ['far', 'mid'].map(l => `env/${l}_${s}`)), ...PARTS.map(p => 'particles/' + p)];
const SRC = {}; for (const n of NAMES) SRC[n] = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n + '.svg')).toString('base64');
const VPS = [[1556, 720], [960, 720], [720, 1556]];
const INS = { '1556x720': { left: 108, right: 108, bottom: 38, top: 0 }, '720x1556': { top: 108, bottom: 62, left: 0, right: 0 } };
const PAL = { red: ['#E84A4A', '#A8282E', '#F7A0A0'], blue: ['#3C8DE8', '#1F5BA8', '#A6CCF5'], yellow: ['#FFD23F', '#C99A12', '#FFEB9C'], green: ['#4CC26B', '#2A8343', '#A8E6B8'], orange: ['#FF9A2E', '#C4650C', '#FFCB8E'], purple: ['#8E44AD', '#6840A8', '#D2BDF3'] };
const COLS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple'];
const hit = (a, b, m = 0) => a.x < b.x + b.w + m && a.x + a.w + m > b.x && a.y < b.y + b.h + m && a.y + a.h + m > b.y;

/** fake islands: 3 farthest-point island tops in the sea (DESIGN §2: tops in [horizonY + 50, canopyY − 0.30·S]) */
function fakeIsles(L, n) {
  const S = L.S, sk = L.sea;
  const keep = [L.bubble, L.hud, { x: L.map.x0 - 12, y: L.map.y0 - 12, w: L.map.x1 - L.map.x0 + 24, h: L.map.y1 - L.map.y0 + 24 }, { x: L.pad.x - 110, y: L.sling.ly - 40, w: 220, h: 200 }];
  const x0 = sk.x0 + 30 + S / 2, x1 = sk.x1 - 30 - S / 2, y0 = L.horizonY + 50, y1 = L.canopyY - 0.3 * S;
  let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const pts = [];
  for (let k = 0; k < n; k++) {
    let best = null, bd = -1;
    for (let q = 0; q < 400; q++) {
      const p = { x: x0 + rnd() * (x1 - x0), y: y0 + rnd() * (y1 - y0) };
      const b = { x: p.x - S / 2, y: p.y - L.itemH, w: S, h: L.itemH + 0.3 * S };
      if (keep.some(r => hit(b, r, 20))) continue;
      let d = 1e9; for (const o of pts) d = Math.min(d, Math.hypot(p.x - o.x, p.y - o.y));
      if (d > bd) { bd = d; best = p; }
    }
    if (best) pts.push(best);
  }
  return pts;
}

function pageScene({ mood, W, H, L, E, isles, src, cols, parts, fns, t }) {
  const RECIPE_TABLES = fns.tables;
  const drawEnv = new Function('RECIPE_TABLES', 'tileXs', 'return ' + fns.drawEnv)(RECIPE_TABLES, new Function('return ' + fns.tileXs)());
  const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = s; });
  return (async () => {
    const im = {}; for (const k of Object.keys(src)) im[k] = await load(src[k]);
    const CA = window.CR.CanopyArt; CA._reset();
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const cc = RECIPE_TABLES.CLOUDS[mood];
    const cloudImg = kind => { const o = document.createElement('canvas'); o.width = 300; o.height = 140; const x = o.getContext('2d'); x.drawImage(im['env/cloud_' + kind], 0, 0); if (cc.tint) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = cc.tint; x.fillRect(0, 0, 300, 140); } return o; };
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const clouds = []; for (let i = 0; i < cc.n; i++) clouds.push({ kind: cc.kinds[i % cc.kinds.length], s: E.clouds.s * (0.8 + 0.4 * rnd()), x: (i + 0.3 + rnd() * 0.4) * W / cc.n, y: E.clouds.y0 + rnd() * (E.clouds.y1 - E.clouds.y0) });
    drawEnv(g, E, mood, n => im[n], { clouds, cloudImg });
    CA.drawLianas(g, L, mood, { t });
    CA.drawSea(g, L, mood, { t, sunX: E.suns[mood].x });
    // back particles (few)
    const pk = parts[mood];
    for (let i = 0; i < 9; i++) { const name = pk.back[i % pk.back.length], s = 16 + (i % 3) * 6, x = ((i * 0.61 + 0.27) % 1) * W, y = L.play.y0 + ((i * 0.43 + 0.2) % 1) * (L.canopyY - L.play.y0); g.drawImage(im['particles/' + name], x, y, s, s); }
    // contrast samples of the sea around the islands (before they are drawn)
    const dat = g.getImageData(0, 0, W, H).data, samples = [];
    for (const p of isles) for (let q = 0; q < 16; q++) { const a = q / 16 * 6.283, x = Math.round(p.x + Math.cos(a) * L.S * 0.62), y = Math.round(p.y - L.itemH * 0.3 + Math.sin(a) * L.itemH * 0.8); if (x < 0 || y < 0 || x >= W || y >= H) continue; const i = (y * W + x) * 4; samples.push([dat[i], dat[i + 1], dat[i + 2]]); }
    // fake islands: submerged teal, sand top, foam ring, cream landing circle + an answer-coloured ball
    const S = L.S;
    isles.forEach((p, i) => {
      const x = p.x, y = p.y, w = S;
      g.fillStyle = 'rgba(60,120,130,0.35)'; g.beginPath(); g.ellipse(x, y + w * 0.12, w * 0.56, w * 0.2, 0, 0, 7); g.fill();
      g.fillStyle = '#D9BE86'; g.strokeStyle = '#A88B58'; g.lineWidth = 4; g.beginPath(); g.ellipse(x, y + 8, w * 0.5, w * 0.17, 0, 0, 7); g.fill(); g.stroke();
      g.fillStyle = '#EED9A8'; g.beginPath(); g.ellipse(x, y, w * 0.47, w * 0.14, 0, 0, 7); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 4; g.beginPath(); g.ellipse(x, y + w * 0.1, w * 0.52, w * 0.15, 0, 0.1, 3.04); g.stroke();
      g.fillStyle = '#F6EBCF'; g.strokeStyle = '#C9AE7A'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y - 2, w * 0.3, w * 0.09, 0, 0, 7); g.fill(); g.stroke();
      const col = cols[i % cols.length], r = L.itemH * 0.38;
      g.fillStyle = col[0]; g.strokeStyle = col[1]; g.lineWidth = 4; g.beginPath(); g.arc(x, y - r - 4, r, 0, 7); g.fill(); g.stroke();
      g.fillStyle = col[2]; g.beginPath(); g.ellipse(x - r * 0.35, y - r * 1.4, r * 0.28, r * 0.16, -0.6, 0, 7); g.fill();
    });
    // the beach
    CA.drawCanopy(g, L, mood, { t });
    // fake map on its post (post down to the sand), the slingshot + rocket, the parrot at the perch, the dolphin lane
    const m = L.map, mx = (m.x0 + m.x1) / 2, foot = CA.shoreY(L, mx) + 18;
    g.fillStyle = '#B89470'; g.strokeStyle = '#6E5236'; g.lineWidth = 3; g.fillRect(mx - 6, m.y1 - 4, 12, foot - m.y1); g.strokeRect(mx - 6, m.y1 - 4, 12, foot - m.y1);
    g.fillStyle = '#F1E2BD'; g.strokeStyle = '#8E7046'; g.beginPath(); g.roundRect(m.x0, m.y0, m.x1 - m.x0, m.y1 - m.y0, 10); g.fill(); g.stroke();
    g.setLineDash([4, 6]); g.strokeStyle = '#8E7046'; g.beginPath(); L.slots.forEach((s, j) => (j ? g.lineTo(s.x, s.y) : g.moveTo(s.x, s.y))); g.lineTo(L.mapX.x, L.mapX.y); g.stroke(); g.setLineDash([]);
    const sl = L.sling, pd = L.pad, rh = L.rocketH;
    for (const [x, y] of [[sl.lx, sl.ly], [sl.rx, sl.ry]]) { g.fillStyle = '#B89470'; g.strokeStyle = '#6E5236'; g.lineWidth = 3; g.beginPath(); g.roundRect(x - 8, y, 16, sl.postY - y, 6); g.fill(); g.stroke(); }
    g.fillStyle = '#9A6A48'; g.strokeStyle = '#5A3C28'; g.beginPath(); g.ellipse(pd.x, pd.y - rh * 0.45, 30, rh * 0.45, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#8FCDB8'; g.beginPath(); g.arc(pd.x, pd.y - rh * 0.92, 22, 0, 7); g.fill(); g.stroke();
    g.strokeStyle = '#7C8E4E'; g.lineWidth = 7; g.beginPath(); g.moveTo(sl.lx, sl.ly + 6); g.lineTo(pd.x, pd.y - rh * 0.3); g.lineTo(sl.rx, sl.ry + 6); g.stroke();
    const tp = CA.toucanPerch(L);
    g.fillStyle = '#6FA89A'; g.strokeStyle = '#3F6A60'; g.lineWidth = 3; g.beginPath(); g.ellipse(tp.x, tp.y - 30, 22, 28, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#F3B27A'; g.beginPath(); g.ellipse(tp.x - 2, tp.y - 22, 12, 16, 0, 0, 7); g.fill();
    const ln = CA.gibbonLiana(L);
    g.setLineDash([10, 8]); g.strokeStyle = 'rgba(143,169,191,0.9)'; g.lineWidth = 2; g.beginPath(); g.moveTo(ln.x0, ln.y); g.lineTo(ln.x1, ln.y); g.stroke(); g.setLineDash([]);
    // UI placeholders
    const rr = (r, fill) => { g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, 22); g.fillStyle = fill; g.fill(); };
    rr(L.bubble, 'rgba(255,255,255,0.93)'); rr(L.hud, 'rgba(255,255,255,0.9)');
    for (let i = 0; i < 5; i++) { const name = pk.front[i % pk.front.length], s = 18 + (i % 3) * 6, x = ((i * 0.71 + 0.33) % 1) * W, y = L.play.y0 + ((i * 0.37 + 0.5) % 1) * (L.canopyY - L.play.y0); g.drawImage(im['particles/' + name], x, y, s, s); }
    // debug: safe area, horizon + shoreline
    g.setLineDash([6, 6]); g.lineWidth = 1.5;
    g.strokeStyle = 'rgba(200,40,80,0.4)'; g.beginPath(); g.moveTo(0, L.canopyY); g.lineTo(W, L.canopyY); g.moveTo(0, L.horizonY); g.lineTo(W, L.horizonY); g.stroke();
    g.strokeStyle = 'rgba(120,60,60,0.35)'; const ins = L.ins; g.strokeRect(ins.left + 0.5, ins.top + 0.5, W - ins.left - ins.right - 1, H - ins.top - ins.bottom - 1);
    g.setLineDash([]);
    return { url: c.toDataURL('image/png'), samples, props: CA.homeProps(L), keep: CA.keepBoxes(L), lane: ln, perch: tp };
  })();
}

function pageSeams({ src, list }) {
  const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = s; });
  return (async () => {
    let total = 0; for (const [, w, h] of list) total += h + 12;
    const out = document.createElement('canvas'); out.width = 1200; out.height = Math.ceil(total);
    const o = out.getContext('2d'); o.fillStyle = '#556'; o.fillRect(0, 0, out.width, out.height);
    const scores = []; let y = 0;
    for (const [n, w, h, bg] of list) {
      const im = await load(src[n]);
      const c = document.createElement('canvas'); c.width = 2 * w; c.height = h; const g = c.getContext('2d');
      g.fillStyle = bg; g.fillRect(0, 0, 2 * w, h); g.drawImage(im, 0, 0, w, h); g.drawImage(im, w, 0, w, h);
      const d = g.getImageData(0, 0, 2 * w, h).data;
      const col = (x1, x2) => { let t = 0; for (let yy = 0; yy < h; yy++) { const i = (yy * 2 * w + x1) * 4, j = (yy * 2 * w + x2) * 4; for (let q = 0; q < 3; q++) t += Math.abs(d[i + q] - d[j + q]); } return t / h; };
      const seam = col(w - 1, w); let sum = 0; for (let x = 50; x < w - 50; x++) sum += col(x, x + 1);
      const avg = sum / (w - 100);
      scores.push(`${n.padEnd(18)} seam=${seam.toFixed(2)} interiorAvg=${avg.toFixed(2)} ${seam <= Math.max(1.5, avg * 3) ? 'OK' : 'CHECK'}`);
      o.drawImage(c, w - 600, 0, 1200, h, 0, y, 1200, h);
      o.save(); o.setLineDash([6, 6]); o.strokeStyle = 'red'; o.lineWidth = 1.5; o.beginPath(); o.moveTo(600, y); o.lineTo(600, y + h); o.stroke(); o.restore();
      y += h + 12;
    }
    return { url: out.toDataURL('image/png'), scores };
  })();
}

function pageSky({ src, parts, skies }) {
  const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = s; });
  return (async () => {
    const c = document.createElement('canvas'); c.width = 1500; c.height = 4 * 180; const g = c.getContext('2d');
    let row = 0;
    for (const [m, stops] of Object.entries(skies)) {
      const gr = g.createLinearGradient(0, row * 180, 0, row * 180 + 180); for (const [o, col] of stops) gr.addColorStop(o, col);
      g.fillStyle = gr; g.fillRect(0, row * 180, 1500, 180);
      let x = 20;
      for (const n of ['env/sun', 'env/cloud_a', 'env/cloud_b', 'env/cloud_rain', 'env/rainbow']) { const im = await load(src[n]); const w = n.includes('cloud') ? 300 * 0.55 : n.includes('rainbow') ? 280 : 140, h = n.includes('cloud') ? 140 * 0.55 : n.includes('rainbow') ? 140 : 140; g.drawImage(im, x, row * 180 + 20, w, h); x += w + 14; }
      for (const p of parts) { const im = await load(src['particles/' + p]); g.drawImage(im, x, row * 180 + 66, 40, 40); x += 46; }
      row++;
    }
    return c.toDataURL('image/png');
  })();
}

const hexRgb = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
const lum = rgb => { const a = rgb.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; };
const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

(async () => {
  global.window = global; global.CR = {};
  require(path.join(ROOT, 'game/js/canopy_art.js'));
  if (!global.CR.CanopyArt || global.CR.CanopyArt.homeProps(fakeLayout(960, 720)).length < 4) throw new Error('CanopyArt not node-safe');
  fs.mkdirSync(ART, { recursive: true });
  const only = process.argv[2];
  if (!only) for (const fn of fs.readdirSync(ART)) if (/^env_/.test(fn)) fs.unlinkSync(path.join(ART, fn));
  const b = await chromium.launch(); const pg = await b.newPage();
  await pg.setContent('<html><body style="margin:0"></body></html>');
  await pg.addScriptTag({ content: fs.readFileSync(path.join(ROOT, 'game/js/canopy_art.js'), 'utf8') });
  const save = (url, file) => fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  const fns = { drawEnv: drawEnv.toString(), tileXs: tileXs.toString(), tables: RECIPE_TABLES };
  const rows = [], issues = [];
  const jobs = [];
  for (const [W, H] of VPS) for (const m of MOODS) jobs.push([W, H, m, null]);
  for (const [vp, ins] of Object.entries(INS)) { const [W, H] = vp.split('x').map(Number); jobs.push([W, H, 'sunny', ins]); }
  for (const [W, H, m, ins] of jobs) {
    const vp = `${W}x${H}`, tag = `${m}_${vp}${ins ? '_ins' : ''}`; if (only && !tag.includes(only)) continue;
    const L = fakeLayout(W, H, ins), E = envLayout(W, H, L.ins, L), isles = fakeIsles(L, 3);
    const r = await pg.evaluate(pageScene, { mood: m, W, H, L, E, isles, src: SRC, cols: COLS.map(k => PAL[k]), parts: PARTICLES, fns, t: 1.3 });
    save(r.url, path.join(ART, `env_${tag}.png`));
    // placement: every solid beach part clear of the slingshot / map / post keep boxes (≥ 2 px); parrot box clear of the keep
    // boxes except the sling post it may stand on; lane inside the sea
    for (const p of r.props) {
      if (p.behind) continue;
      for (const k of r.keep) if (p.kind !== 'perch' && hit(p, k, 2)) issues.push(`${tag}: ${p.kind} @${Math.round(p.x)},${Math.round(p.y)} touches the ${k.n} box`);
      if (p.kind === 'perch') for (const k of r.keep) if (k.n !== 'sling' && hit(p, k, 0)) issues.push(`${tag}: parrot box touches the ${k.n} box`);
      for (const [n, q] of [['hud', L.hud], ['bubble', L.bubble]]) if (hit(p, q, 4)) issues.push(`${tag}: ${p.kind} under the ${n}`);
    }
    if (r.lane.y <= L.horizonY || r.lane.y >= L.canopyY - 60 || r.lane.x0 < L.sea.x0 || r.lane.x1 > L.sea.x1) issues.push(`${tag}: dolphin lane outside the sea`);
    if (E.suns[m].y + E.suns[m].size * 0.5 > L.horizonY) issues.push(`${tag}: sun dips under the horizon`);
    const res = {};
    const pct = (arr, p) => arr.slice().sort((x, y) => x - y)[Math.floor(p * (arr.length - 1))];
    for (const [k, [base, dark]] of Object.entries(PAL)) res[k] = r.samples.length ? pct(r.samples.map(q => Math.max(cr(hexRgb(base), q), cr(hexRgb(dark), q))), 0.05) : 0;
    rows.push([tag, res]);
  }
  if (rows.length) {
    console.log('answer colour vs the sea around the islands: 5th-percentile WCAG contrast (best of base / dark)');
    for (const [tag, res] of rows) console.log(tag.padEnd(22), Object.entries(res).map(([k, v]) => `${k.slice(0, 3)} ${v.toFixed(1)}`).join('  '));
    console.log(issues.length ? 'PLACEMENT ISSUES:\n  ' + issues.join('\n  ') : 'placement: hut / boat / castle / palms / perch clear the sling + map + post keep boxes, HUD and bubble; lane in the sea; suns above the horizon');
  }
  if (!only || only === 'seams') {
    const last = s => SKY[s][SKY[s].length - 1][1];
    const list = MOODS.flatMap(s => [['env/far_' + s, 1200, 240, last(s)], ['env/mid_' + s, 1200, 120, SEA[s].far]]);
    const sm = await pg.evaluate(pageSeams, { src: SRC, list }); save(sm.url, path.join(ART, 'env_seams.png')); console.log(sm.scores.join('\n'));
    save(await pg.evaluate(pageSky, { src: SRC, parts: PARTS, skies: SKY }), path.join(ART, 'env_sky.png'));
  }
  await b.close(); console.log('wrote', ART);
})().catch(e => { console.error(e); process.exit(1); });
