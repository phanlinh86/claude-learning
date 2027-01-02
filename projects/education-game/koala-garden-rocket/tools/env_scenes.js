// Mika's Garden Rocket: back-garden environment RECIPE + preview scenes + seam test (Playwright + canvas).
// Run after tools/art_env.js:   node tools/env_scenes.js [filter]      (filter e.g. "winter", "720x1556", "seams")
// Writes docs/art/env_<mood>_<WxH>[_ins].png, docs/art/env_seams.png, docs/art/env_sky.png (sun / moon / clouds / particles),
// prints a placement check (treehouse props vs the pad / vine keep boxes, HUD, bubble, inside the home rect) and a contrast table
// (answer colours vs the sky behind the fake flowers; the flower discs are cream, so the real check is thing-vs-disc, which is fixed).
// Scenes with a rain shower pass opt.rain to drawCanopy (puddle rings) and draw a few fake rain streaks.
//
// ================================== RECIPE (render.js copies this; all numbers are logical px) ==================
// render.js pastes envLayout / tileXs / drawEnv verbatim (pure, no DOM at load, no requires) plus the RECIPE tables
// (MOODS, SKY, K, SUN, CLOUDS, STARS, PARTICLES, TILES, ROWS). Then `const RECIPE_TABLES = { SKY, SUN, CLOUDS, STARS };`.
//   L = RECIPE.envLayout(W, H, ins, layout)       pass world.layout (reads canopyY, play, bubble, hud, home)
//   0 sky     : vertical gradient SKY[m] (2–3 stops; night = DESIGN exact) from y 0 to L.sky.y1 = layout.canopyY; fillRect the
//               whole screen (the near canopy covers everything below canopyY).
//   1 stars   : night (or opt.starsA 0..1 while crossfading, e.g. weather.ambient.stars): opt.stars [{x, y, r, a}] (weather's)
//               or the seeded L.stars, twinkling with opt.t; drawn above the sky, under the moon / clouds.
//   2 sun/moon: L.sun = {x, y, size} per mood (L.suns[m]); SUN[m] = {body: 'sun'|'moon', a, size, glow}: env/sun.svg or
//               env/moon.svg (200×200) centred, + a soft radial glow (r 1.3·size). morning: low, left of the sky (over the far
//               hills); noon: high in the gap beside the speech bubble (landscape) / above the bubble (portrait); sunset: low on
//               the right, sinking behind the far hills (drawn before them); night: the moon high like noon. opt.sunA multiplies.
//   3 clouds  : env/cloud_a | cloud_b (300×140) × L.clouds.s, centre y ∈ [L.clouds.y0, L.clouds.y1]; CLOUDS[m] = {n, alpha,
//               kinds, tint} ('source-atop' tint; night: soft blue-grey).
//   4 far     : tile far_m (L.far.w × L.far.h) at x ∈ tileXs(L.far.x0, L.far.w, W), top y = L.far.y.
//   5 mid     : tile mid_m at L.mid (same tiling). Its bottom row (MID_BASE 300) lands ROWS.midDrop·kp px BELOW canopyY, so the
//               near hedge (KG.GardenArt.drawCanopy, hedge top ≥ canopyY − 20) always hides its bottom edge.
//   Scale rule (skill rule): k = K[layer] × kp, kp = 1 landscape, 1.15 portrait, 1.36 tall portrait (H/W > 1.6).
//   Every layer is uniformly scaled → KG.Assets.exact(name, round(w·k·rs), round(h·k·rs)) once per size.
//   Mood crossfade (2.5 s): draw the old mood's stack, then the new one with globalAlpha = mix (drawEnv opt.alpha,
//   GardenArt opt.alpha).
// Then (DESIGN §7): KG.GardenArt.drawLianas(ctx, layout, m, {t, alpha}) → back particles → trail → stones → isles →
//   KG.GardenArt.drawCanopy(ctx, layout, m, {t, night, rain: ambient.rain, quality, dpr: rs, alpha, noPlatform: true}) →
//   IsleArt.drawPlatform → vine + jars → …
// =================================================================================================================
'use strict';
const fs = require('fs');
const path = require('path');
const ENV = require('./art_env.js');

const MOODS = ['spring', 'summer', 'autumn', 'winter'];
const SKY = {                 // = tools/art_env.js SKY (asserted below); winter = DESIGN §0 exact (pale grey-blue, NOT night)
  spring: [[0, '#A9D3EA'], [0.62, '#E4EADF'], [1, '#F8E6CC']],
  summer: [[0, '#80C2E6'], [1, '#DCEFF3']],
  autumn: [[0, '#C9C3C8'], [0.55, '#DFD0CA'], [1, '#EFD9C2']],
  winter: [[0, '#AFC3D6'], [1, '#E4ECF2']],
};
const K = { far: 0.6, mid: 0.62 };
// sun per season (winter: a pale, hazy sun; env/moon.svg stays only for an optional dusk moon). place: 'low' = over the far
// skyline at fx of the sky width, fy·size above the far roof line (autumn: sinking behind it); 'high' = the gap beside the
// bubble (landscape) / above the bubble (portrait), fx shifts it within the gap
const SUN = {
  spring: { body: 'sun', a: 0.95, size: 104, glow: '255,240,214', place: 'low', fx: 0.2, fy: 0.55 },
  summer: { body: 'sun', a: 1, size: 96, glow: '255,250,226', place: 'high', fx: 0.6, fy: 0 },
  autumn: { body: 'sun', a: 0.7, size: 118, glow: '255,226,196', place: 'low', fx: 0.78, fy: -0.02 },
  winter: { body: 'sun', a: 0.6, size: 92, glow: '255,255,250', place: 'high', fx: 0.4, fy: 0 },
};
const CLOUDS = {
  spring: { n: 3, alpha: 0.92, kinds: ['a', 'b'], tint: 'rgba(255,232,214,0.25)' },
  summer: { n: 3, alpha: 0.96, kinds: ['b', 'a'], tint: null },
  autumn: { n: 3, alpha: 0.9, kinds: ['b', 'a'], tint: 'rgba(200,194,204,0.35)' },
  winter: { n: 4, alpha: 0.9, kinds: ['b', 'a'], tint: 'rgba(196,208,222,0.4)' },
};
const STARS = { night: 0, color: '255,250,232', density: 1 / 9000, max: 90 };   // no stars in the city seasons (winter is day)
// weather particles per season (names in particles/): back = behind the isles, front = in front (few, small)
const PARTICLES = {
  spring: { back: ['petal', 'mote'], front: ['butterfly', 'petal'], n: 14 },
  summer: { back: ['mote', 'sparkle'], front: ['butterfly'], n: 14 },
  autumn: { back: ['leaf', 'mote'], front: ['leaf'], n: 18 },
  winter: { back: ['snow', 'mote'], front: ['snow'], n: 30 },
};
const TILES = { far: [1200, 720], mid: [1200, 300], cloud: [300, 140], sun: [200, 200], moon: [200, 200] };
// far row farBase (640) sits on mid row midFar (150); mid row midBase (300) is midDrop px below canopyY; farTop = highest far art
const ROWS = { midBase: 300, midSolid: 126, midFar: 150, farBase: 640, farSolid: 540, farTop: 290, midDrop: 40 };

/** Pure layout of the background for a W × H screen. ins = safe-area insets; layout = world.layout. */
function envLayout(W, H, ins, layout) {
  ins = ins || { top: 0, left: 0, right: 0, bottom: 0 };
  const portrait = H > W, tall = H / W > 1.6;
  const lay = layout || {};
  const play = lay.play || { y0: ins.top + (portrait ? 244 : 162) };
  const hm = lay.home ? (lay.home.x0 != null ? lay.home : { x0: lay.home.x, x1: lay.home.x + lay.home.w, y0: lay.home.y, y1: lay.home.y + lay.home.h }) : null;
  const canopyY = Math.round(lay.canopyY != null ? lay.canopyY : (portrait ? H - ins.bottom - Math.round(280 * (tall ? 1.15 : 1)) + 30 : H - ins.bottom - 70));
  const kp = portrait ? (tall ? 1.36 : 1.15) : 1;            // skill rule: background layers ×1.36 on tall portrait
  const kf = K.far * kp, km = K.mid * kp;
  const mid = { k: km, w: 1200 * km, h: 300 * km, x0: Math.round(W * 0.5 - 600 * km), y: canopyY + ROWS.midDrop * kp - 300 * km };
  const far = { k: kf, w: 1200 * kf, h: 720 * kf, x0: Math.round(W * (portrait ? 0.55 : 0.6) - 690 * kf), y: mid.y + ROWS.midFar * km - ROWS.farBase * kf };
  const sky = { y0: 0, y1: canopyY };
  // fix round 2 (visual P2-1): the MEASURED DOM HUD (world.hudKeep — 485 logical px wide on a phone) together with the logical
  // keep box, so the moon / the noon sun never sit behind the star + dots pills
  const hud0 = lay.hud || { x: W - ins.right - 160, y: 0, w: 160 + ins.right, h: ins.top + 96 };
  const hk = lay.hudKeep && lay.hudKeep[0];
  const hud = hk ? { x: Math.min(hud0.x, hk.x), y: 0, w: Math.max(hud0.x + hud0.w, hk.x + hk.w) - Math.min(hud0.x, hk.x), h: Math.max(hud0.y + hud0.h, hk.y + hk.h) } : hud0;
  const bub = lay.bubble || (portrait ? { x: ins.left + 24, y: ins.top + 110, w: W - ins.left - ins.right - 48, h: 124 } : { x: ins.left + 24, y: ins.top + 18, w: Math.min(700, W - ins.left - 224), h: 134 });
  const sx0 = portrait ? ins.left : (hm ? hm.x1 : ins.left + 272), sx1 = W - ins.right;
  const hill = far.y + (ROWS.farTop + 40) * kf;                 // ≈ the far dome line on screen
  // sun / moon per mood
  const suns = {};
  for (const m of Object.keys(SUN)) {
    const S = SUN[m], size = Math.round(S.size * (portrait ? 1.05 : 1));
    let x, y;
    if (S.place === 'low') { x = sx0 + S.fx * (sx1 - sx0); y = hill - S.fy * size; y = Math.max(y, play.y0 + size * 0.6); }
    else if (portrait) {
      x = ins.left + Math.max(size * 0.7, S.fx * (hud.x - ins.left)); y = ins.top + Math.max(size * 0.55, (bub.y - ins.top) * 0.5);
      // no room left of the HUD (or the body would touch it): the sky band under the bubble, on the left (the vine is on the right)
      if (x + size * 0.5 + 12 > hud.x && y - size * 0.5 < hud.y + hud.h) { x = ins.left + 0.7 * size; y = bub.y + bub.h + 0.75 * size; }
    } else {
      const gx0 = bub.x + bub.w + 12, gx1 = hud.x - 12;
      if (gx1 - gx0 >= size + 20) { x = gx0 + size / 2 + 10 + S.fx * (gx1 - gx0 - size - 20); y = ins.top + Math.max(size * 0.6, (play.y0 - ins.top) * 0.42); }
      else { x = hud.x - size * 0.55 - (1 - S.fx) * 40; y = Math.max(hud.y + hud.h, bub.y + bub.h) + size * 0.65; }
    }
    suns[m] = { x, y, size };
  }
  const clouds = { y0: ins.top + 26, y1: Math.max(ins.top + 44, (portrait ? bub.y + bub.h + 140 : play.y0 + 60)), s: portrait ? 0.46 : 0.42 };
  // a seeded star field in the sky above the hills (weather may pass its own)
  const stars = [];
  let s = (W * 73856093 ^ H * 19349663) >>> 0; const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const n = Math.min(STARS.max, Math.round(W * hill * STARS.density));
  for (let i = 0; i < n; i++) stars.push({ x: rnd() * W, y: ins.top + 6 + Math.pow(rnd(), 1.3) * (hill - ins.top - 30), r: 0.8 + rnd() * rnd() * 1.8, ph: rnd() * 6.283, sp: 0.6 + rnd() * 1.6 });
  return { W, H, portrait, tall, kp, canopyY, far, mid, sky, sun: suns.noon, suns, clouds, stars, _g: null };
}
/** x positions to tile a layer of width tw whose reference tile starts at x0 so that [0, W) is covered. */
function tileXs(x0, tw, W) { const out = []; let x = x0 - Math.ceil((x0 + 0.01) / tw) * tw; for (; x < W; x += tw) out.push(x); return out; }
/** Draw the background for mood m. img(name) → a drawable for 'env/far_summer' etc. (Image or KG.Assets.exact canvas).
 *  opt = { clouds: [{kind:'a'|'b', x, y, s, a?}] (centres, from weather.clouds), cloudImg(kind, m) → tinted drawable (optional),
 *  alpha, sunA (0..1 multiplier, weather.ambient.sunA), moonA (night body multiplier, weather.ambient.moonA), stars ([{x, y, r, a}]
 *  from the weather; default L.stars), starsA (0..1; default 1 at night, else 0; weather.ambient.stars), t (s, twinkle) }.
 *  Pure canvas; gradients cached on L per context. */
function drawEnv(g, L, m, img, opt) {
  opt = opt || {};
  const W = L.W, R = RECIPE_TABLES;
  g.save(); if (opt.alpha != null) g.globalAlpha = opt.alpha;
  const a0 = g.globalAlpha;
  const tile = (name, Ly) => { const im = img(name); if (!im) return; for (const x of tileXs(Ly.x0, Ly.w, W)) g.drawImage(im, Math.floor(x), Math.round(Ly.y), Math.ceil(Ly.w) + 1, Math.round(Ly.h)); };
  if (!L._g || L._g.ctx !== g) L._g = { ctx: g, sky: {}, glow: {} };
  // 0 sky (the bottom stop continues below canopyY; the near canopy covers it)
  let gr = L._g.sky[m];
  if (!gr) { gr = g.createLinearGradient(0, L.sky.y0, 0, L.sky.y1); for (const [o, c] of R.SKY[m]) gr.addColorStop(o, c); L._g.sky[m] = gr; }
  g.fillStyle = gr; g.fillRect(0, 0, W, L.H);
  // 1 stars
  const sa = opt.starsA != null ? opt.starsA : (m === 'winter' ? R.STARS.night : 0);
  if (sa > 0.01) {
    const t = opt.t || 0, list = opt.stars || L.stars;
    g.fillStyle = 'rgb(' + R.STARS.color + ')';
    for (const s of list) {
      const tw = s.a != null ? s.a : 0.55 + 0.45 * Math.sin(t * s.sp + s.ph);
      g.globalAlpha = a0 * sa * Math.max(0, tw);
      g.beginPath(); g.arc(s.x, s.y, s.r, 0, 6.283); g.fill();
      if (s.r > 1.9) { g.fillRect(s.x - s.r * 2.6, s.y - 0.5, s.r * 5.2, 1); g.fillRect(s.x - 0.5, s.y - s.r * 2.6, 1, s.r * 5.2); }
    }
    g.globalAlpha = a0;
  }
  // 2 sun / moon + glow
  const sm = R.SUN[m], sn = (L.suns && L.suns[m]) || L.sun, ba = sm.a * (sm.body === 'moon' ? (opt.moonA == null ? 1 : opt.moonA) : (opt.sunA == null ? 1 : opt.sunA));
  if (ba > 0.01) {
    let gl = L._g.glow[m];
    if (!gl) { gl = g.createRadialGradient(sn.x, sn.y, sn.size * 0.2, sn.x, sn.y, sn.size * 1.3); gl.addColorStop(0, `rgba(${sm.glow},0.45)`); gl.addColorStop(1, `rgba(${sm.glow},0)`); L._g.glow[m] = gl; }
    g.globalAlpha = a0 * ba; g.fillStyle = gl; g.beginPath(); g.arc(sn.x, sn.y, sn.size * 1.3, 0, 7); g.fill();
    const si = img('env/' + sm.body); if (si) g.drawImage(si, sn.x - sn.size / 2, sn.y - sn.size / 2, sn.size, sn.size);
    g.globalAlpha = a0;
  }
  // 3 clouds
  const cc = R.CLOUDS[m];
  for (const c of opt.clouds || []) {
    const im = opt.cloudImg ? opt.cloudImg(c.kind, m) : img('env/cloud_' + c.kind), w = 300 * c.s, h = 140 * c.s;
    if (!im) continue;
    g.globalAlpha = a0 * cc.alpha * (c.a == null ? 1 : c.a); g.drawImage(im, c.x - w / 2, c.y - h / 2, w, h);
  }
  g.globalAlpha = a0;
  // 4 far, 5 mid
  tile('env/far_' + m, L.far); tile('env/mid_' + m, L.mid);
  g.restore();
}
// the tables drawEnv reads (render.js: `const RECIPE_TABLES = { SKY, SUN, CLOUDS, STARS };`)
const RECIPE_TABLES = { SKY, SUN, CLOUDS, STARS };

const RECIPE = {
  MOODS,                       // ['spring','summer','autumn','winter'] = weather 0..3
  SKY,                         // { mood: [[0, top], …, [1, bottom]] } from y 0 to canopyY
  HAZE: ENV.HAZE,              // distance haze per mood (code-drawn distant things, title / Talk-time backdrop)
  K, SUN, CLOUDS, STARS, PARTICLES, TILES, ROWS,
  envLayout, tileXs, drawEnv,
};
module.exports = { RECIPE, envLayout, tileXs, drawEnv, fakeLayout };
// the literal tables must match the generator
{ const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (!eq(SKY, ENV.SKY) || ROWS.midBase !== ENV.MID_BASE || ROWS.midFar !== ENV.MID_FAR || ROWS.farBase !== ENV.FAR_BASE || ROWS.midSolid !== ENV.MID_SOLID || ROWS.farSolid !== ENV.FAR_SOLID || ROWS.midDrop !== ENV.MID_DROP) throw new Error('RECIPE tables out of sync with tools/art_env.js'); }

/** A DESIGN §2 layout for previews / tests (world.js computes the real one). ins in logical px. */
function fakeLayout(W, H, ins, age) {
  ins = Object.assign({ top: 0, left: 0, right: 0, bottom: 0 }, ins || {});
  const portrait = H > W, tall = H / W > 1.6, phone = Math.max(W, H) / Math.min(W, H) > 1.9;
  const bx = ins.left + 24;
  const bubble = portrait ? { x: bx, y: ins.top + 110, w: W - bx - ins.right - 24, h: phone ? 150 : 124 } : { x: bx, y: ins.top + 18, w: Math.min(phone ? 960 : 700, W - ins.right - 200 - bx), h: 134 };
  const hud = { x: W - ins.right - 160, y: 0, w: 160 + ins.right, h: ins.top + 96 };
  const band = portrait ? Math.max(bubble.y + bubble.h, hud.y + hud.h) : bubble.y + bubble.h;
  const play = { x0: ins.left, y0: band + 10, x1: W - ins.right, y1: H - ins.bottom - (portrait ? 26 : 14) };
  let home, pad, vine, canopyY;
  if (!portrait) {
    const homeW = W < 1000 ? 244 : 272;
    home = { x0: 0, x1: ins.left + homeW, y0: play.y0, y1: H };
    pad = { x: ins.left + 150, y: H - ins.bottom - 70 };
    canopyY = H - ins.bottom - 70;
    vine = { x: ins.left + 44, y0: play.y0 + 6 };
  } else {
    const homeH = Math.round(280 * (tall ? 1.15 : 1));
    home = { x0: 0, x1: W, y0: H - ins.bottom - homeH, y1: H };
    pad = { x: ins.left + 170, y: H - ins.bottom - 80 };
    canopyY = home.y0 + 30;
    vine = { x: W - ins.right - 60, y0: home.y0 - 4 * 56 - 70 };
  }
  vine.y1 = vine.y0 + 46 + 56 * 3 + 12;
  const slots = [0, 1, 2, 3].map(j => ({ x: vine.x, y: vine.y0 + 46 + 56 * j }));
  const vineBox = { x: vine.x - 36, y: vine.y0 - 12, w: 72, h: 46 + 56 * 3 + 60 + 24 };
  const platform = { x0: pad.x - 84, x1: pad.x + 84, y: pad.y };
  const S = (age || 4) <= 4 ? 190 : 176, itemH = 0.55 * S, hitR = Math.max(phone ? 92 : 0, 0.6 * (S * 0.85) + 14);
  const sky = portrait ? { x0: ins.left, x1: W - ins.right, y0: play.y0, y1: canopyY } : { x0: home.x1, x1: W - ins.right, y0: play.y0, y1: canopyY };
  const rocketH = phone ? 165 : 150;
  return { W, H, ins, portrait, tall, phone, bubble, hud, play, home, sky, canopyY, pad, platform, vine, slots, vineBox, rocketH, mikaH: 0.62 * rocketH, S, itemH, hitR };
}
if (require.main !== module) return;

// ----------------------------------------------------------------------------------------------------- previews
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const ART = path.join(ROOT, 'docs/art');
const PARTS = ['mote', 'sparkle', 'star', 'leaf', 'petal', 'butterfly', 'snow', 'confetti_a', 'confetti_b', 'dot', 'firefly', 'dust', 'mist'];
const NAMES = ['env/sun', 'env/moon', 'env/cloud_a', 'env/cloud_b', ...MOODS.flatMap(s => ['far', 'mid'].map(l => `env/${l}_${s}`)), ...PARTS.map(p => 'particles/' + p)];
const SRC = {}; for (const n of NAMES) SRC[n] = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n + '.svg')).toString('base64');
// logical sizes (short side 720): iPhone landscape / iPad landscape-ish 4:3 / iPhone portrait / iPad 1180×820 / iPad 820×1180
const VPS = [[1556, 720], [960, 720], [720, 1556], [1036, 720], [720, 1036]];
// inset variants (iPhone notch in logical px: 59 / 34 / 21 CSS px × 720/393)
const INS = { '1556x720': { left: 108, right: 108, bottom: 38, top: 0 }, '720x1556': { top: 108, bottom: 62, left: 0, right: 0 } };
const PAL = { red: ['#E84A4A', '#A8282E', '#F7A0A0'], blue: ['#3C8DE8', '#1F5BA8', '#A6CCF5'], yellow: ['#FFD23F', '#C99A12', '#FFEB9C'], green: ['#4CC26B', '#2A8343', '#A8E6B8'], orange: ['#FF9A2E', '#C4650C', '#FFCB8E'], purple: ['#8E44AD', '#6840A8', '#D2BDF3'] };
const RAIN = { spring: 0.35, summer: 0, autumn: 0.5, winter: 0 };   // preview: spring shower + autumn drizzle (puddle rings)
const COLS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple'];

/** fake isles: 3 farthest-point homes in the sky rect (DESIGN §2 rules, simplified) */
function fakeIsles(L, n) {
  const sk = L.sky, S = L.S, foot = 0.45 * S;
  const keep = [L.bubble, L.hud, L.vineBox, { x: L.pad.x - 90, y: L.pad.y - L.rocketH - 30, w: 180, h: L.rocketH + 30 }];
  const x0 = sk.x0 + 40 + S / 2, x1 = sk.x1 - 40 - S / 2, y0 = Math.max(sk.y0, L.bubble.y + L.bubble.h + 40) + L.itemH, y1 = L.canopyY - 24 - foot;
  let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const pts = [];
  for (let k = 0; k < n; k++) {
    let best = null, bd = -1;
    for (let q = 0; q < 400; q++) {
      const p = { x: x0 + rnd() * (x1 - x0), y: y0 + rnd() * (y1 - y0) };
      const b = { x: p.x - S / 2, y: p.y - L.itemH, w: S, h: L.itemH + foot };
      if (keep.some(r => b.x < r.x + r.w + 40 && b.x + b.w + 40 > r.x && b.y < r.y + r.h + 40 && b.y + b.h + 40 > r.y)) continue;
      let d = 1e9; for (const o of pts) d = Math.min(d, Math.hypot(p.x - o.x, p.y - o.y));
      if (d > bd) { bd = d; best = p; }
    }
    if (best) pts.push(best);
  }
  return pts;
}

function pageScene({ mood, W, H, L, E, isles, src, cols, parts, fns, t, rain }) {
  const RECIPE_TABLES = fns.tables;
  const drawEnv = new Function('RECIPE_TABLES', 'tileXs', 'return ' + fns.drawEnv)(RECIPE_TABLES, new Function('return ' + fns.tileXs)());
  const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = s; });
  return (async () => {
    const im = {}; for (const k of Object.keys(src)) im[k] = await load(src[k]);
    window.KG.Assets = { img: k => im[k] || null };
    const CA = window.KG.GardenArt; CA._reset();
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const cc = RECIPE_TABLES.CLOUDS[mood];
    const cloudImg = kind => { const o = document.createElement('canvas'); o.width = 300; o.height = 140; const x = o.getContext('2d'); x.drawImage(im['env/cloud_' + kind], 0, 0); if (cc.tint) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = cc.tint; x.fillRect(0, 0, 300, 140); } return o; };
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const clouds = []; for (let i = 0; i < cc.n; i++) clouds.push({ kind: cc.kinds[i % cc.kinds.length], s: E.clouds.s * (0.8 + 0.4 * rnd()), x: (i + 0.3 + rnd() * 0.4) * W / cc.n, y: E.clouds.y0 + rnd() * (E.clouds.y1 - E.clouds.y0) });
    drawEnv(g, E, mood, n => im[n], { clouds, cloudImg, t });
    CA.drawLianas(g, L, mood, { t });
    // back particles (few)
    const pk = parts[mood];
    for (let i = 0; i < 9; i++) { const name = pk.back[i % pk.back.length], s = name === 'mist' ? 60 : 16 + (i % 3) * 6, x = ((i * 0.61 + 0.27) % 1) * W, y = L.play.y0 + ((i * 0.43 + 0.2) % 1) * (L.canopyY - L.play.y0); g.drawImage(im['particles/' + name], x, y, s, name === 'mist' ? s / 2 : s); }
    // contrast samples of the backdrop around the isles (before the isles are drawn)
    const dat = g.getImageData(0, 0, W, H).data, samples = [];
    for (const p of isles) for (let q = 0; q < 16; q++) { const a = q / 16 * 6.283, x = Math.round(p.x + Math.cos(a) * L.S * 0.62), y = Math.round(p.y - L.itemH * 0.4 + Math.sin(a) * L.itemH * 0.9); if (x < 0 || y < 0 || x >= W || y >= H) continue; const i = (y * W + x) * 4; samples.push([dat[i], dat[i + 1], dat[i + 2]]); }
    // fake giant flowers (stem from behind the hedge, pale petals, a honey-cream disc + an answer-coloured ball)
    const S = L.S;
    isles.forEach((p, i) => {
      const x = p.x, y = p.y, w = S;
      g.strokeStyle = '#5E7A52'; g.lineWidth = w * 0.07 + 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y + w * 0.1); g.quadraticCurveTo(x + w * 0.06, (y + L.canopyY) / 2, x - w * 0.02, L.canopyY + 40); g.stroke();
      g.strokeStyle = '#8FAE78'; g.lineWidth = w * 0.07; g.beginPath(); g.moveTo(x, y + w * 0.1); g.quadraticCurveTo(x + w * 0.06, (y + L.canopyY) / 2, x - w * 0.02, L.canopyY + 40); g.stroke();
      const tint = ['#F6E2D8', '#F8EFD0', '#ECE6EE'][i % 3];
      for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283; g.save(); g.translate(x + Math.cos(a) * w * 0.46, y + Math.sin(a) * w * 0.16); g.rotate(a); g.fillStyle = k % 2 ? '#FBF5EA' : tint; g.strokeStyle = '#C9B89A'; g.lineWidth = 2.5; g.beginPath(); g.ellipse(0, 0, w * 0.2, w * 0.085, 0, 0, 7); g.fill(); g.stroke(); g.restore(); }
      g.fillStyle = '#F2E3B8'; g.strokeStyle = '#A98F5A'; g.lineWidth = 3; g.beginPath(); g.ellipse(x, y, w * 0.46, w * 0.16, 0, 0, 7); g.fill(); g.stroke();
      const col = cols[i % cols.length], r = L.itemH * 0.38;
      g.fillStyle = col[0]; g.strokeStyle = col[1]; g.lineWidth = 4; g.beginPath(); g.arc(x, y - r - 4, r, 0, 7); g.fill(); g.stroke();
      g.fillStyle = col[2]; g.beginPath(); g.ellipse(x - r * 0.35, y - r * 1.4, r * 0.28, r * 0.16, -0.6, 0, 7); g.fill();
    });
    // the garden foreground + home corner (as render.js does it: GardenArt without its own deck, then IsleArt's platform)
    const IA = window.KG.IsleArt && window.KG.IsleArt.drawPlatform ? window.KG.IsleArt : null;
    CA.drawCanopy(g, L, mood, { t, noPlatform: !!IA, rain });
    if (IA) IA.drawPlatform(g, L.platform.x0, L.platform.x1, L.platform.y, { padX: L.pad.x, t });
    // jar string + 4 jars (fake) + the watering-can rocket box on the pad + a robin on the perch
    const v = L.vine;
    g.strokeStyle = '#9C8A6C'; g.lineWidth = 2.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(v.x, v.y0); g.lineTo(v.x, v.y1); g.stroke();
    L.slots.forEach((s, j) => { const col = cols[(j + 2) % cols.length]; g.strokeStyle = '#9C8A6C'; g.lineWidth = 2; g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x, s.y + 8); g.stroke(); g.fillStyle = 'rgba(221,239,242,0.85)'; g.strokeStyle = '#8E9EA2'; g.lineWidth = 3; g.beginPath(); g.roundRect(s.x - 20, s.y + 12, 40, 44, 12); g.fill(); g.stroke(); g.fillStyle = '#F3ECDF'; g.fillRect(s.x - 18, s.y + 8, 36, 8); g.fillStyle = col[0]; g.beginPath(); g.arc(s.x, s.y + 36, 11, 0, 7); g.fill(); });
    const pd = L.pad, rh = L.rocketH;
    g.fillStyle = '#C6CFCB'; g.strokeStyle = '#687571'; g.lineWidth = 3; g.beginPath(); g.roundRect(pd.x - 26, pd.y - rh + 20, 52, rh - 24, 16); g.fill(); g.stroke();
    g.fillStyle = '#9DB78A'; g.strokeStyle = '#5E7A52'; g.beginPath(); g.moveTo(pd.x - 26, pd.y - 44); g.quadraticCurveTo(pd.x - 60, pd.y - 20, pd.x - 46, pd.y - 2); g.lineTo(pd.x - 26, pd.y - 14); g.fill(); g.stroke(); g.beginPath(); g.moveTo(pd.x + 26, pd.y - 44); g.quadraticCurveTo(pd.x + 60, pd.y - 20, pd.x + 46, pd.y - 2); g.lineTo(pd.x + 26, pd.y - 14); g.fill(); g.stroke();
    g.fillStyle = '#A9A5A8'; g.strokeStyle = '#5C585C'; g.beginPath(); g.arc(pd.x, pd.y - rh + 24, 24, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#C98F72'; g.strokeStyle = '#85573F'; g.beginPath(); g.moveTo(pd.x - 20, pd.y - rh + 8); g.lineTo(pd.x - 14, pd.y - rh - 14); g.lineTo(pd.x + 14, pd.y - rh - 14); g.lineTo(pd.x + 20, pd.y - rh + 8); g.closePath(); g.fill(); g.stroke();
    const tp = CA.robinPerch(L);
    g.fillStyle = '#9A7458'; g.strokeStyle = '#5E4636'; g.beginPath(); g.ellipse(tp.x, tp.y - 26, 20, 22, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#D9906E'; g.beginPath(); g.ellipse(tp.x - 6, tp.y - 22, 11, 13, 0, 0, 7); g.fill();
    g.fillStyle = '#6E5A4C'; g.beginPath(); g.moveTo(tp.x - 18, tp.y - 38); g.lineTo(tp.x - 28, tp.y - 35); g.lineTo(tp.x - 18, tp.y - 32); g.fill();
    // a light shower (fake rain streaks, as the weather draws them)
    if (rain > 0) { g.strokeStyle = 'rgba(226,236,244,0.35)'; g.lineWidth = 1.6; g.lineCap = 'round'; let q = 3; const rr = () => (q = (q * 16807) % 2147483647) / 2147483647; g.beginPath(); for (let i = 0; i < Math.round(55 * rain); i++) { const x = rr() * W, y = L.play.y0 + rr() * (L.canopyY - L.play.y0), len = 14 + rr() * 12; g.moveTo(x, y); g.lineTo(x + len * 0.15, y + len); } g.stroke(); }
    // UI placeholders
    const rr = (r, fill) => { g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, 22); g.fillStyle = fill; g.fill(); };
    rr(L.bubble, 'rgba(255,255,255,0.93)'); rr(L.hud, 'rgba(255,255,255,0.9)');
    // front particles (few)
    for (let i = 0; i < 5; i++) { const name = pk.front[i % pk.front.length], s = 18 + (i % 3) * 6, x = ((i * 0.71 + 0.33) % 1) * W, y = L.play.y0 + ((i * 0.37 + 0.5) % 1) * (L.canopyY - L.play.y0); g.drawImage(im['particles/' + name], x, y, s, s); }
    // debug: safe area + canopy line + keep boxes
    g.setLineDash([6, 6]); g.lineWidth = 1.5;
    g.strokeStyle = 'rgba(200,40,80,0.45)'; g.beginPath(); g.moveTo(0, L.canopyY); g.lineTo(W, L.canopyY); g.stroke();
    g.strokeStyle = 'rgba(120,60,60,0.35)'; const ins = L.ins; g.strokeRect(ins.left + 0.5, ins.top + 0.5, W - ins.left - ins.right - 1, H - ins.top - ins.bottom - 1);
    g.setLineDash([]);
    return { url: c.toDataURL('image/png'), samples, props: CA.homeProps(L), keep: CA.keepBoxes(L), lian: CA.possumLiana(L), perch: tp };
  })();
}

function pageSeams({ src, list }) {
  const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = s; });
  return (async () => {
    let total = 0; for (const [, w, h] of list) total += h / 2 + 12;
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
      o.drawImage(c, w - 600, 0, 1200, h, 0, y, 1200, h / 2);
      o.save(); o.setLineDash([6, 6]); o.strokeStyle = 'red'; o.lineWidth = 1.5; o.beginPath(); o.moveTo(600, y); o.lineTo(600, y + h / 2); o.stroke(); o.restore();
      y += h / 2 + 12;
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
      for (const n of ['env/sun', 'env/moon', 'env/cloud_a', 'env/cloud_b']) { const im = await load(src[n]); const w = n.includes('cloud') ? 300 * 0.55 : 140, h = n.includes('cloud') ? 140 * 0.55 : 140; g.drawImage(im, x, row * 180 + 20, w, h); x += w + 14; }
      for (const p of parts) { const im = await load(src['particles/' + p]); const s = p === 'mist' ? 96 : 48; g.drawImage(im, x, row * 180 + 66, s, p === 'mist' ? 48 : s); x += s + 8; }
      row++;
    }
    return c.toDataURL('image/png');
  })();
}

const hexRgb = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
const lum = rgb => { const a = rgb.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; };
const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const hit = (a, b, m = 0) => a.x < b.x + b.w + m && a.x + a.w + m > b.x && a.y < b.y + b.h + m && a.y + a.h + m > b.y;

(async () => {
  global.KG = {};
  require(path.join(ROOT, 'game/js/garden_art.js'));
  // node-safe check: plans + props work without a DOM; drawing without a canvas is a no-op on a null ctx
  if (!global.KG.GardenArt || global.KG.GardenArt.homeProps(fakeLayout(960, 720)).length < 5) throw new Error('GardenArt not node-safe');
  fs.mkdirSync(ART, { recursive: true });
  for (const fn of fs.readdirSync(ART)) if (/^env_(scene_|seams|sky)/.test(fn) || /^env_(morning|noon|sunset|night|spring|summer|autumn|winter)_/.test(fn)) fs.unlinkSync(path.join(ART, fn));
  const b = await chromium.launch(); const pg = await b.newPage();
  await pg.setContent('<html><body style="margin:0"></body></html>');
  await pg.addScriptTag({ content: fs.readFileSync(path.join(ROOT, 'game/js/garden_art.js'), 'utf8') });
  // the isle artist's launch platform (optional: the scenes fall back to GardenArt's own planks)
  try { await pg.addScriptTag({ content: fs.readFileSync(path.join(ROOT, 'game/js/isle_art.js'), 'utf8') }); } catch (e) { console.log('(isle_art.js not loaded: GardenArt planks)'); }
  const save = (url, file) => fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  const only = process.argv[2];
  const fns = { drawEnv: drawEnv.toString(), tileXs: tileXs.toString(), tables: RECIPE_TABLES };
  const rows = [], issues = [];
  const jobs = [];
  for (const [W, H] of VPS) for (const m of MOODS) jobs.push([W, H, m, null]);
  for (const [vp, ins] of Object.entries(INS)) { const [W, H] = vp.split('x').map(Number); for (const m of ['summer', 'winter']) jobs.push([W, H, m, ins]); }
  for (const [W, H, m, ins] of jobs) {
    const vp = `${W}x${H}`, tag = `${m}_${vp}${ins ? '_ins' : ''}`; if (only && !tag.includes(only)) continue;
    const L = fakeLayout(W, H, ins), E = envLayout(W, H, L.ins, L), isles = fakeIsles(L, 3);
    const r = await pg.evaluate(pageScene, { mood: m, W, H, L, E, isles, src: SRC, cols: COLS.map(k => PAL[k]), parts: PARTICLES, fns, t: 1.3, rain: RAIN[m] });
    save(r.url, path.join(ART, `env_${tag}.png`));
    // placement: every solid treehouse part clear of the pad / vine keep boxes (≥ 2 px), the HUD / bubble, inside the home rect
    const home = { x: L.home.x0, y: L.home.y0, w: L.home.x1 - L.home.x0, h: L.home.y1 - L.home.y0 };
    for (const p of r.props) {
      if (p.behind) continue;
      for (const k of r.keep) if (hit(p, k, 2)) issues.push(`${tag}: ${p.kind} @${Math.round(p.x)},${Math.round(p.y)} touches the ${k.n} box`);
      for (const [n, q] of [['hud', L.hud], ['bubble', L.bubble]]) if (hit(p, q, 4)) issues.push(`${tag}: ${p.kind} under the ${n}`);
      const inside = L.portrait ? (p.y >= L.canopyY - 120 && p.x >= -1 && p.x + p.w <= W + 1) : (p.x + p.w <= home.x + home.w + 1);
      if (!inside && p.kind !== 'ladder') issues.push(`${tag}: ${p.kind} leaves the home ${L.portrait ? 'band' : 'column'}`);
    }
    if (r.lian.y < L.play.y0 || r.lian.y > L.play.y0 + 120) issues.push(`${tag}: washing line middle y ${Math.round(r.lian.y)} outside the top band`);
    const res = {};
    const pct = (arr, p) => arr.slice().sort((x, y) => x - y)[Math.floor(p * (arr.length - 1))];
    for (const [k, [base, dark]] of Object.entries(PAL)) res[k] = r.samples.length ? pct(r.samples.map(q => Math.max(cr(hexRgb(base), q), cr(hexRgb(dark), q))), 0.05) : 0;
    rows.push([tag, res]);
  }
  if (rows.length) {
    console.log('answer colour vs the backdrop around the isles: 5th-percentile WCAG contrast (best of base / dark)');
    for (const [tag, res] of rows) console.log(tag.padEnd(22), Object.entries(res).map(([k, v]) => `${k.slice(0, 3)} ${v.toFixed(1)}`).join('  '));
    console.log(issues.length ? 'PLACEMENT ISSUES:\n  ' + issues.join('\n  ') : 'placement: every shed roof / pots / perch box clears the pad + vine keep boxes, HUD and bubble, inside home');
  }
  if (!only || only === 'seams') {
    const last = s => SKY[s][SKY[s].length - 1][1];
    const list = MOODS.flatMap(s => [['env/far_' + s, 1200, 720, last(s)], ['env/mid_' + s, 1200, 300, last(s)]]);
    const sm = await pg.evaluate(pageSeams, { src: SRC, list }); save(sm.url, path.join(ART, 'env_seams.png')); console.log(sm.scores.join('\n'));
    save(await pg.evaluate(pageSky, { src: SRC, parts: PARTS, skies: SKY }), path.join(ART, 'env_sky.png'));
  }
  await b.close(); console.log('wrote', ART);
})().catch(e => { console.error(e); process.exit(1); });
