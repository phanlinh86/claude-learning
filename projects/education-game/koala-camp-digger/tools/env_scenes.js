// Lala's Little Digger: mountain-lake CAMP environment RECIPE + preview scenes + seam test (Playwright + canvas).
// Run after tools/art_env.js:   node tools/env_scenes.js [filter]      (filter e.g. "night", "720x1556", "seams", "sheet")
// Writes docs/art/env_<1556x720|960x720|720x1556>_<mood>.png, docs/art/env_seams.png, docs/art/env_particles.png and
// prints the SKY / GROUND_BOTTOM / … tables to paste into render.js.
//
// WHAT CHANGED versus the old desert recipe (fox-oasis-dig):
//   - moods are morning | noon | sunset | night (index 0..3); every table is keyed by them (L.sun ALSO carries the old
//     spring/summer/autumn/winter keys as aliases so unchanged render code keeps working; prefer L.sun.night for the moon).
//   - far layer = snowy mountains + forested foothills + the LAKE; FAR_HORIZON (now = LAKE_TOP 612) is the far shore line.
//     L.heatY is kept as an alias of the new L.lakeY (the lake's far shore on screen).
//   - heat shimmer → LAKE MIST: RECIPE.HEAT has alpha 0 (render's _heat() draws nothing; amb.heat is 0 anyway). Draw the
//     morning mist band with RECIPE.MIST at L.mist = {y0, y1} (centred on the lake line, NOT on sandY − 90).
//   - the oasis pool (L.pool) is gone → NEW L.fire = {xs, y, r} (campfire flame bases on screen, for a flicker glow ×
//     ambient.fire, colour FIRE_GLOW) and L.tent = {xs, y, r} (tent door centres: warm LIT glow at night × ambient.stars).
//     The SVGs already contain a static glow for sunset / night; the code glow is the soft flicker on top (optional).
//   - milky band kept for night (MILKY unchanged); the night moonlight glow over the field stays (see pageScene).
//   - SKY: morning / sunset have 3 stops. GROUND_BOTTOM / RIM: new colours (see the printed tables).
//
// ================================== RECIPE (render.js copies this; all numbers are logical px) ==================
// const R = require('./env_scenes.js').RECIPE   — in the game, paste RECIPE.envLayout / RECIPE.tileXs verbatim (pure
// functions, no DOM, no requires; they read FAR_ANCHOR, FAR_HORIZON, MID_FIRE, MID_TENT) and the tables RECIPE.SKY /
// GROUND_BOTTOM / RIM / MILKY / MIST / FIRE_GLOW.
//   L = RECIPE.envLayout(W, H, ins)           (ins = safe-area insets {top,left,right,bottom}, may be omitted)
//   0 sandY  = the dig-site horizon. Landscape H=720 → 338 (0.47 H); portrait → 0.53 H (720×1556 → 825).
//   1 sky    : vertical linear gradient with SKY[m] stops from y 0 to y = L.sandY over the whole screen.
//   1b night : stars (particles/star) in y ∈ [0, L.starsY1] + the soft MILKY band (code, as before), behind the moon.
//   2 sun / moon: drawImage(env/sun.svg | env/moon.svg) centred at L.sun[m] = {x, y, size} (night = the full moon).
//   2b clouds: env/cloud_a|b (300×140, puffy) at scale L.clouds.s, centre y ∈ [L.clouds.y0, L.clouds.y1].
//   3 far    : tile far_m (L.far.w × L.far.h) at x ∈ tileXs(L.far.x0, L.far.w, W), top y = L.far.y.
//              Snowy ranges, foothill forest, far shore FAR_HORIZON (612) → screen L.lakeY, lake down to sandY.
//   3b mist  : morning (ambient.mist): a soft horizontal band y ∈ [L.mist.y0, L.mist.y1], colour MIST.color, peak alpha
//              MIST.alpha × mist at the middle (0 at the edges), drift a few px with sin(t); BEFORE the mid layer.
//   4 mid    : tile mid_m (L.mid ...) — the near shore + camp; bases (viewBox y 290) land on sandY + 8.
//              Campfire L.fire, tent door L.tent (screen px) for code glows.
//   5 ground : tile ground_m (L.ground ...) — its horizon line (viewBox y 30) = sandY; then
//              fillRect(0, L.ground.fillY, W, H − fillY) with GROUND_BOTTOM[m] (always needed: the tile is ≤ 260·kg tall).
//   Scale rule: background layers (far, mid) ×1.36 on tall portrait (H/W > 1.6) and ×1.15 on other portrait, and the far
//   layer ×1.25 MORE on tall portrait (NEW) so the mountains fill the sky; ground scale kg = clamp((H − sandY) / 260 × 0.7, 1, 1.8).
//   Every layer is uniformly scaled (k) so KD.Assets.exact(name, round(w·rs), round(h·rs)) can pre-render it once.
//   Mood crossfade: draw both moods' stacks with alpha (1 − mix) / mix (same geometry).
//   Night: the render's soft cool MOONLIGHT glow over the dig field stays (rgba(228,224,242,≈0.18), see pageScene).
// Landscape H=720 (W any): sandY 338; far k 0.56 (y −48, peak top ≈ y 160, lakeY ≈ 295); mid k 0.74 (y 131, pine tops
//   ≈ y 178…, tent top ≈ y 254); ground k 1.03 (y 307, fillY ≈ 572).
// Portrait 720×1556: sandY 825; far k 0.952 (= 0.56 × 1.36 × 1.25; far y 168, peak top ≈ 522, lakeY ≈ 751); mid k 1.0;
//   ground k 1.8. 960×720-class landscape is the same as 1556×720. Non-tall portrait (iPad, H/W ≤ 1.6): far k 0.644.
// =================================================================================================================
'use strict';
const fs = require('fs');
const path = require('path');
const ENV = require('./art_env.js');
const FAR_ANCHOR = ENV.FAR_ANCHOR, FAR_HORIZON = ENV.FAR_HORIZON, MID_FIRE = ENV.MID_FIRE, MID_TENT = ENV.MID_TENT;

/** Pure layout of the environment layers for a W × H screen. ins = safe-area insets (logical px). */
function envLayout(W, H, ins) {
  ins = ins || { top: 0, left: 0, right: 0, bottom: 0 };
  const portrait = H > W, tall = H / W > 1.6;
  const sandY = Math.round(H * (portrait ? 0.53 : 0.47));
  const kp = portrait ? (tall ? 1.36 : 1.15) : 1;         // skill rule: background layers ×1.36 on tall portrait
  const kf = 0.56 * kp * (tall ? 1.25 : 1), km = 0.74 * kp;   // tall portrait: mountains ×1.25 more so they fill the sky
  const kg = Math.max(1, Math.min(1.8, (H - sandY) / 260 * 0.7));
  const cx = W / 2;
  // the far tile is placed so the tallest peak stands at 68 % (landscape: right of the bubble) / 30 % (portrait)
  const far = { k: kf, w: 1200 * kf, h: 720 * kf, x0: Math.round(W * (portrait ? 0.3 : 0.68) - FAR_ANCHOR.x * kf), y: sandY - 690 * kf };
  const mid = { k: km, w: 1200 * km, h: 300 * km, x0: Math.round(cx - 520 * km), y: sandY + 8 - 290 * km };
  const ground = { k: kg, w: 1200 * kg, h: 260 * kg, x0: Math.round(cx - 640 * kg), y: sandY - 30 * kg };
  ground.fillY = ground.y + 258 * kg;
  const hillTop = far.y + FAR_ANCHOR.y * kf;               // highest far-layer pixel (the tallest snowy peak)
  const lakeY = far.y + FAR_HORIZON * kf;                  // the far shore of the lake on screen
  const heatY = lakeY;                                     // old name (heat shimmer) kept as an alias
  const mist = { y0: lakeY - 26 * kp, y1: lakeY + 30 * kp };
  const xsOf = (ax) => tileXs(mid.x0, mid.w, W + mid.w).map(x => x + ax * km);
  const fire = { xs: xsOf(MID_FIRE.x), y: mid.y + MID_FIRE.y * km, r: MID_FIRE.r * km };
  const tent = { xs: xsOf(MID_TENT.door.x), y: mid.y + MID_TENT.door.y * km, r: 60 * km };
  // sun / moon: landscape → the free sky between the bubble (right edge) and the HUD; portrait → the band between the
  // bunting (layout.shelf) bottom and the peaks.
  let sun;
  if (!portrait) {
    const bx = ins.left + 24 + Math.min(560, W - ins.right - 200 - ins.left - 24), hx = W - ins.right - 160, span = hx - bx;
    const s = 140;
    sun = {
      morning: { x: bx + span * 0.2, y: ins.top + 100, size: s },          // low morning sun
      noon: { x: bx + span * 0.42, y: ins.top + 64, size: s * 1.1 },       // high noon sun
      sunset: { x: bx + span * 0.86, y: ins.top + 116, size: s * 1.1 },    // low warm sun near the peaks
      night: { x: bx + span * 0.3, y: ins.top + 70, size: s * 0.9 },       // the full moon
    };
  } else {
    const shelfBottom = ins.top + 110 + 124 + 14 + 92, gapMid = (shelfBottom + hillTop) / 2, s = Math.min(160, Math.max(110, hillTop - shelfBottom));
    sun = {
      morning: { x: W * 0.78, y: gapMid + 10, size: s },
      noon: { x: W * 0.72, y: gapMid - 22, size: s * 1.1 },
      sunset: { x: W * 0.84, y: gapMid + 24, size: s * 1.1 },
      night: { x: W * 0.76, y: gapMid - 10, size: s * 0.9 },
    };
  }
  sun.spring = sun.morning; sun.summer = sun.noon; sun.autumn = sun.sunset; sun.winter = sun.night;   // old-name aliases
  const clouds = portrait
    ? { y0: ins.top + 360, y1: Math.max(ins.top + 380, hillTop - 50), s: 0.7 }
    : { y0: ins.top + 30, y1: ins.top + 100, s: 0.6 };
  const aurora = portrait
    ? { y0: ins.top + 30, y1: hillTop + 40, amp: 34 }
    : { y0: ins.top + 4, y1: hillTop + 60, amp: 22 };
  const milky = portrait
    ? { y0: ins.top + 120, y1: Math.max(ins.top + 200, hillTop - 160), w: 150 }
    : { y0: hillTop + 10, y1: ins.top + 20, w: 120 };
  return { portrait, tall, sandY, kp, far, mid, ground, hillTop, lakeY, heatY, mist, fire, tent, sun, clouds, aurora, milky, starsY1: Math.min(sandY - 60, hillTop + 40) };
}
/** x positions to tile a layer of width tw whose reference tile starts at x0 so that [0, W) is covered. */
function tileXs(x0, tw, W) { const out = []; let x = x0 - Math.ceil((x0 + 0.01) / tw) * tw; for (; x < W; x += tw) out.push(x); return out; }

// no sky aurora at the lake (kept so old render code reads strength 0)
const AURORA = {
  morning: { strength: 0, alpha: 0, blend: 'source-over', colors: ['#FFFFFF', '#FFFFFF', '#FFFFFF'] },
  noon: { strength: 0, alpha: 0, blend: 'source-over', colors: ['#FFFFFF', '#FFFFFF', '#FFFFFF'] },
  sunset: { strength: 0, alpha: 0, blend: 'source-over', colors: ['#FFFFFF', '#FFFFFF', '#FFFFFF'] },
  night: { strength: 0, alpha: 0, blend: 'lighter', colors: ['#FFFFFF', '#FFFFFF', '#FFFFFF'] },
};
// night milky band (code, 'lighter', × ambient.stars); morning lake mist (× ambient.mist); campfire / tent code glows
const MILKY = { color: '#C9C3EA', alpha: 0.16 };
const MIST = { color: '#FBF8F4', alpha: 0.55 };
const HEAT = { color: '#FFFFFF', alpha: 0, h: 26 };        // heat shimmer retired (alpha 0)
const FIRE_GLOW = { color: '#FFC98A', alpha: 0.28 };       // × ambient.fire, radial, radius L.fire.r × 2.4, flicker ±15 %
const TENT_GLOW = { color: '#F6D48A', alpha: 0.22 };       // × ambient.stars, radial at L.tent, radius L.tent.r

const RECIPE = {
  MOODS: ENV.MOODS,
  SKY: ENV.SKY,                     // { mood: [[offset, colour], …] } from y 0 to sandY
  SAND: ENV.SAND,                   // dig-site sand near the horizon (reference / tints)
  GROUND_BOTTOM: ENV.GROUND_BOTTOM, // fill colour below the ground tile
  RIM: ENV.RIM,                     // rim-light colour per mood (moonlit at night)
  LAKE: ENV.LAKE,                   // lake water [far, mid, near] per mood (reference)
  AURORA,                           // all strengths 0
  MILKY, MIST, HEAT, FIRE_GLOW, TENT_GLOW,
  TILES: { far: [1200, 720, 690], mid: [1200, 300, 290], ground: [1200, 260, 30] }, // [w, h, line that maps to sandY]
  FAR_ANCHOR,                       // tallest peak tip in far-tile coords (x placement + hillTop)
  FAR_HORIZON,                      // the lake's far shore in far-tile coords (= LAKE_TOP)
  MID_FIRE, MID_TENT,               // campfire + tent in mid-tile coords
  envLayout, tileXs,
};
module.exports = { RECIPE, envLayout, tileXs };
if (require.main !== module) return;

// ----------------------------------------------------------------------------------------------------- previews
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const ART = path.join(ROOT, 'docs/art');
const MOODS = ENV.MOODS;
const PARTS = ['snow', 'sand', 'dust', 'petal', 'fluff', 'leaf_a', 'leaf_b', 'sparkle', 'star', 'mote', 'confetti_a', 'confetti_b', 'dot', 'feather', 'drop', 'heart'];
const NAMES = ['env/sun', 'env/moon', 'env/cloud_a', 'env/cloud_b', ...MOODS.flatMap(s => ['far', 'mid', 'ground'].map(l => `env/${l}_${s}`)), ...PARTS.map(p => 'particles/' + p)];
const SRC = {}; for (const n of NAMES) SRC[n] = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n + '.svg')).toString('base64');
const VPS = [[1556, 720], [960, 720], [720, 1556]];
const HATS = { morning: ['#E84A4A', '#3C8DE8', '#FFD23F', '#4CC26B'], noon: ['#FF9A2E', '#8E44AD', '#FF8FC0', '#3C8DE8'], sunset: ['#4CC26B', '#E84A4A', '#3C8DE8', '#FF9A2E'], night: ['#FFD23F', '#FF8FC0', '#4CC26B', '#E84A4A'] };

// placeholder UI (DESIGN §2, zero insets) — only for judging the previews
function uiLayout(W, H) {
  const portrait = H > W, groundY = H - (portrait ? 26 : 14), item = 110 * (H / W > 1.6 ? 1.15 : 1);
  const bubble = portrait ? { x: 24, y: 110, w: W - 48, h: 124 } : { x: 24, y: 18, w: Math.min(560, W - 200 - 24), h: 122 };
  const shelf = portrait ? { x: 24, y: bubble.y + bubble.h + 14, w: W - 48, h: 92 } : { x: 24, y: 152, w: W - 48, h: 92 };
  const mounds = [];
  if (!portrait) {
    const x0 = 250, x1 = W - 30;
    for (const [y, n] of [[groundY - 188, 3], [groundY - 18, 4]]) for (let i = 0; i < n; i++) mounds.push({ x: x0 + (x1 - x0) * (i + 0.5) / n + (i % 2 ? 14 : -10), y });
  } else {
    const rows = []; for (let y = groundY - 18; y >= shelf.y + shelf.h + item + 40 && rows.length < 4; y -= 170) rows.push(y);
    rows.forEach((y, r) => { const x0 = r === 0 ? 220 : 30, x1 = W - 30, n = r === 0 ? 2 : 3; for (let i = 0; i < n; i++) mounds.push({ x: x0 + (x1 - x0) * (i + 0.5) / n + (i % 2 ? 12 : -8), y }); });
  }
  mounds.sort((a, b) => a.y - b.y);
  return { portrait, groundY, bubble, shelf, mounds, item, bun: portrait ? { x: 104, y: groundY - 4, h: 200 } : { x: 118, y: groundY - 4, h: 230 } };
}

function pageScene({ mood, W, H, L, U, src, sky, groundBottom, hats, milky, mist, fireGlow, tentGlow }) {
  const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = s; });
  const tileXs = (x0, tw, W) => { const out = []; let x = x0 - Math.ceil((x0 + 0.01) / tw) * tw; for (; x < W; x += tw) out.push(x); return out; };
  return (async () => {
    const im = {}; for (const k of Object.keys(src)) im[k] = await load(src[k]);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, L.sandY); for (const [o, col] of sky) gr.addColorStop(o, col);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const winter = mood === 'night';
    if (winter) for (let i = 0; i < 46; i++) { const s = 10 + rnd() * 14; g.globalAlpha = 0.5 + rnd() * 0.5; g.drawImage(im['particles/star'], rnd() * W - s / 2, rnd() * L.starsY1 - s / 2, s, s); }
    g.globalAlpha = 1;
    // ---- winter milky band (approximation of what the render should draw)
    if (winter) {
      const M = L.milky; g.save(); g.globalCompositeOperation = 'lighter';
      const ang = Math.atan2(M.y1 - M.y0, W), len = Math.hypot(W, M.y1 - M.y0);
      g.translate(0, M.y0); g.rotate(ang);
      const mg = g.createLinearGradient(0, -M.w / 2, 0, M.w / 2);
      const n = parseInt(milky.color.slice(1), 16), rgb = `${n >> 16},${(n >> 8) & 255},${n & 255}`;
      mg.addColorStop(0, `rgba(${rgb},0)`); mg.addColorStop(0.5, `rgba(${rgb},${milky.alpha})`); mg.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = mg; g.fillRect(-20, -M.w / 2, len + 40, M.w);
      for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,255,255,${0.25 + rnd() * 0.4})`; g.fillRect(rnd() * len, (rnd() - 0.5) * M.w * 0.6, 1.6, 1.6); }
      g.restore();
    }
    const sn = L.sun[mood], si = winter ? im['env/moon'] : im['env/sun'];
    if (!winter) { const gl = g.createRadialGradient(sn.x, sn.y, sn.size * 0.2, sn.x, sn.y, sn.size * 1.2); const warm = mood === 'sunset' ? '255,205,150' : '255,250,225'; gl.addColorStop(0, `rgba(${warm},0.45)`); gl.addColorStop(1, `rgba(${warm},0)`); g.fillStyle = gl; g.beginPath(); g.arc(sn.x, sn.y, sn.size * 1.2, 0, 7); g.fill(); }
    g.drawImage(si, sn.x - sn.size / 2, sn.y - sn.size / 2, sn.size, sn.size);
    const nC = winter ? 1 : mood === 'noon' ? 2 : 3;
    for (let i = 0; i < nC; i++) {
      const ci = im[i % 2 ? 'env/cloud_b' : 'env/cloud_a'], s = L.clouds.s * (0.8 + 0.4 * rnd()), x = (i + 0.3 + rnd() * 0.4) * W / nC, y = L.clouds.y0 + rnd() * (L.clouds.y1 - L.clouds.y0);
      g.globalAlpha = winter ? 0.2 : mood === 'sunset' ? 0.75 : 0.9; g.drawImage(ci, x - 150 * s, y - 70 * s, 300 * s, 140 * s);
    }
    g.globalAlpha = 1;
    const lay = (name, Ly) => { for (const x of tileXs(Ly.x0, Ly.w, W)) g.drawImage(im[name], x, Ly.y, Ly.w + 0.5, Ly.h); };
    lay('env/far_' + mood, L.far);
    if (mood === 'morning') { // lake mist approximation: a soft band centred on the far shore
      const n = parseInt(mist.color.slice(1), 16), rgb = `${n >> 16},${(n >> 8) & 255},${n & 255}`;
      const mg = g.createLinearGradient(0, L.mist.y0, 0, L.mist.y1);
      mg.addColorStop(0, `rgba(${rgb},0)`); mg.addColorStop(0.5, `rgba(${rgb},${mist.alpha})`); mg.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = mg; g.fillRect(0, L.mist.y0, W, L.mist.y1 - L.mist.y0);
    }
    lay('env/mid_' + mood, L.mid);
    { // code glows (approximation): campfire flicker × ambient.fire, tent door at night
      const amb = { morning: 0.2, noon: 0.1, sunset: 0.6, night: 1 }[mood];
      const rgbOf = c => { const n = parseInt(c.slice(1), 16); return `${n >> 16},${(n >> 8) & 255},${n & 255}`; };
      g.save(); g.globalCompositeOperation = 'lighter';
      for (const x of L.fire.xs) { const r = L.fire.r * 2.4, gl = g.createRadialGradient(x, L.fire.y, 2, x, L.fire.y, r); gl.addColorStop(0, `rgba(${rgbOf(fireGlow.color)},${fireGlow.alpha * amb})`); gl.addColorStop(1, `rgba(${rgbOf(fireGlow.color)},0)`); g.fillStyle = gl; g.fillRect(x - r, L.fire.y - r, 2 * r, 2 * r); }
      if (mood === 'night') for (const x of L.tent.xs) { const r = L.tent.r, gl = g.createRadialGradient(x, L.tent.y, 2, x, L.tent.y, r); gl.addColorStop(0, `rgba(${rgbOf(tentGlow.color)},${tentGlow.alpha})`); gl.addColorStop(1, `rgba(${rgbOf(tentGlow.color)},0)`); g.fillStyle = gl; g.fillRect(x - r, L.tent.y - r, 2 * r, 2 * r); }
      g.restore();
    }
    lay('env/ground_' + mood, L.ground);
    g.fillStyle = groundBottom; g.fillRect(0, L.ground.fillY - 1, W, H - L.ground.fillY + 1);
    if (winter) { // the render's soft moonlight glow over the drift field (approximation)
      const lg = g.createRadialGradient(W * 0.58, H * 0.8, 20, W * 0.58, H * 0.8, Math.max(W, H) * 0.55);
      lg.addColorStop(0, 'rgba(228,220,239,0.2)'); lg.addColorStop(1, 'rgba(228,220,239,0)'); g.fillStyle = lg; g.fillRect(0, L.sandY, W, H - L.sandY);
    }
    // ---- placeholders: bubble, HUD, aurora ribbon (shelf) with finds, drifts with peeking hats, Lala
    const rr = (x, y, w, h, r, fill, st, lw = 4) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); if (st) { g.lineWidth = lw; g.strokeStyle = st; g.stroke(); } };
    rr(U.bubble.x, U.bubble.y, U.bubble.w, U.bubble.h, 26, 'rgba(255,255,255,0.93)');
    rr(W - 160, 16, 144, 64, 20, 'rgba(255,255,255,0.9)');
    const sh = U.shelf, my = sh.y + sh.h * 0.5;
    // camp bunting placeholder (rope with a sag + small muted flags)
    g.save(); g.lineWidth = 3; g.strokeStyle = '#8A7354'; g.beginPath();
    for (let x = sh.x; x <= sh.x + sh.w; x += 8) { const u = (x - sh.x) / sh.w, y = sh.y + 14 + Math.sin(u * Math.PI) * 16; x === sh.x ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke();
    const fc = ['#F1E3C6', '#7FA3A3', '#C9A1A1', '#D9C9A3'];
    for (let k = 0; k < 14; k++) { const u = (k + 0.5) / 14, x = sh.x + u * sh.w, y = sh.y + 14 + Math.sin(u * Math.PI) * 16; g.fillStyle = fc[k % 4]; g.beginPath(); g.moveTo(x - 9, y); g.lineTo(x + 9, y); g.lineTo(x, y + 18); g.closePath(); g.fill(); }
    g.restore();
    const bucket = (x, y, s, col) => { // enamel mug placeholder: straight body + light rim + round handle
      g.lineWidth = 4; g.strokeStyle = 'rgba(40,30,30,0.45)';
      g.beginPath(); g.arc(x + s * 0.36, y - s * 0.42, s * 0.2, -1.4, 1.4); g.stroke();
      rr(x - s * 0.36, y - s * 0.78, s * 0.72, s * 0.78, 8, col, 'rgba(40,30,30,0.45)');
      rr(x - s * 0.38, y - s * 0.82, s * 0.76, s * 0.1, 5, '#F4F1EA', 'rgba(40,30,30,0.35)', 2);
    };
    for (let i = 0; i < 4; i++) bucket(sh.x + sh.w / 2 + (i - 1.5) * 76, my + 34, 40, hats[i]);
    U.mounds.forEach((m, i) => {
      const w = U.item * 1.55, h0 = U.item * 0.62, col = hats[i % hats.length];
      g.save(); g.globalAlpha = 0.25; g.fillStyle = winter ? '#3E3A5E' : '#8E6B42'; g.beginPath(); g.ellipse(m.x + 6, m.y + 2, w * 0.55, 12, 0, 0, 7); g.fill(); g.restore();
      bucket(m.x, m.y - h0 * 0.5, U.item * 0.85, col);
      g.beginPath(); g.moveTo(m.x - w / 2, m.y); g.bezierCurveTo(m.x - w * 0.42, m.y - h0 * 1.05, m.x - w * 0.2, m.y - h0, m.x, m.y - h0 * 0.98); g.bezierCurveTo(m.x + w * 0.2, m.y - h0, m.x + w * 0.42, m.y - h0 * 1.05, m.x + w / 2, m.y); g.closePath();
      g.fillStyle = winter ? '#A9A6BE' : '#E9D8B4'; g.fill(); g.lineWidth = 4; g.strokeStyle = winter ? '#635F80' : '#9C845C'; g.stroke();
      g.save(); g.clip(); g.fillStyle = winter ? '#8F8BA8' : '#CDB68A'; g.beginPath(); g.ellipse(m.x + w * 0.3, m.y, w * 0.32, h0 * 0.6, 0, 0, 7); g.fill(); g.restore();
      g.beginPath(); g.ellipse(m.x - w * 0.16, m.y - h0 * 0.7, w * 0.14, h0 * 0.12, -0.3, 0, 7); g.fillStyle = winter ? '#DCD8EC' : '#F7EEDA'; g.fill();
    });
    const b = U.bun; g.lineWidth = 5; g.strokeStyle = '#575A66'; g.fillStyle = '#A7AAB4';
    g.beginPath(); g.ellipse(b.x, b.y - b.h * 0.3, b.h * 0.26, b.h * 0.3, 0, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.ellipse(b.x + b.h * 0.04, b.y - b.h * 0.7, b.h * 0.24, b.h * 0.2, 0, 0, 7); g.fill(); g.stroke();
    for (const dx of [-0.14, 0.2]) { g.beginPath(); g.moveTo(b.x + b.h * (dx - 0.08), b.y - b.h * 0.82); g.lineTo(b.x + b.h * dx, b.y - b.h * 1.15); g.lineTo(b.x + b.h * (dx + 0.08), b.y - b.h * 0.82); g.closePath(); g.fill(); g.stroke(); }
    // a few mood particles
    const pk = { morning: ['petal', 'snow'], noon: ['fluff', 'snow'], sunset: ['leaf_a', 'leaf_b'], night: ['mote', 'mote'] }[mood];
    for (let i = 0; i < 14; i++) { const p = im['particles/' + pk[i % 2]], s = 16 + (i % 4) * 6, x = (i * 0.618 % 1) * W, y = (winter ? 0.05 : 0.3) * H + ((i * 0.37) % 1) * H * 0.65; g.drawImage(p, x, y, s, s); }
    return c.toDataURL('image/png');
  })();
}

function pageSeams({ src, list }) {
  const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = s; });
  return (async () => {
    let total = 0; for (const [, w, h] of list) total += h / 2 * (1200 / w) + 12;
    const out = document.createElement('canvas'); out.width = 1800; out.height = Math.ceil(total);
    const o = out.getContext('2d'); o.fillStyle = '#556'; o.fillRect(0, 0, out.width, out.height);
    const scores = []; let y = 0;
    for (const [n, w, h, zy, bg] of list) {
      const im = await load(src[n]);
      const c = document.createElement('canvas'); c.width = 2 * w; c.height = h; const g = c.getContext('2d');
      g.fillStyle = bg; g.fillRect(0, 0, 2 * w, h);
      g.drawImage(im, 0, 0, w, h); g.drawImage(im, w, 0, w, h);
      const d = g.getImageData(0, 0, 2 * w, h).data;
      const col = (x1, x2) => { let t = 0; for (let yy = 0; yy < h; yy++) { const i = (yy * 2 * w + x1) * 4, j = (yy * 2 * w + x2) * 4; for (let q = 0; q < 3; q++) t += Math.abs(d[i + q] - d[j + q]); } return t / h; };
      const seam = col(w - 1, w); let sum = 0; for (let x = 50; x < w - 50; x++) sum += col(x, x + 1);
      const avg = sum / (w - 100);
      scores.push(`${n.padEnd(22)} seam=${seam.toFixed(2)} interiorAvg=${avg.toFixed(2)} ${seam <= Math.max(1.5, avg * 3) ? 'OK' : 'CHECK'}`);
      const dh = h / 2 * (1200 / w);
      o.drawImage(c, 0, y, 1200, dh);
      o.save(); o.setLineDash([6, 6]); o.strokeStyle = 'red'; o.lineWidth = 1.5; o.beginPath(); o.moveTo(600, y); o.lineTo(600, y + dh); o.stroke(); o.restore();
      const zh = Math.min(h, dh / 4);
      o.imageSmoothingEnabled = false; o.drawImage(c, w - 74, Math.max(0, Math.min(h - zh, zy)), 148, zh, 1210, y, 592, zh * 4 > dh ? dh : zh * 4); o.imageSmoothingEnabled = true;
      o.save(); o.setLineDash([8, 6]); o.strokeStyle = 'red'; o.lineWidth = 2; o.beginPath(); o.moveTo(1506, y); o.lineTo(1506, y + dh); o.stroke(); o.restore();
      y += dh + 12;
    }
    return { url: out.toDataURL('image/png'), scores };
  })();
}

function pageParticles({ src, parts, extras }) {
  const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = s; });
  return (async () => {
    const c = document.createElement('canvas'); c.width = 20 + parts.length * 110; c.height = 560; const g = c.getContext('2d');
    g.fillStyle = '#BFE6F2'; g.fillRect(0, 0, c.width, 130); g.fillStyle = '#1C2450'; g.fillRect(0, 130, c.width, 130); g.fillStyle = '#E9D3A2'; g.fillRect(0, 260, c.width, 300);
    let x = 20;
    for (const p of parts) { const im = await load(src['particles/' + p]); for (const y0 of [0, 130, 260]) g.drawImage(im, x, y0 + 17, 90, 90); x += 110; }
    x = 20; for (const e of extras) { const im = await load(src[e]); const w = e.includes('cloud') ? 300 : 200, h = e.includes('cloud') ? 140 : 200; const k = 160 / Math.max(w, h); g.fillStyle = e.includes('moon') ? '#1C2450' : '#8FD0F0'; g.fillRect(x - 6, 384, w * k + 12, h * k + 12); g.drawImage(im, x, 390, w * k, h * k); x += w * k + 30; }
    return c.toDataURL('image/png');
  })();
}

(async () => {
  fs.mkdirSync(ART, { recursive: true });
  const b = await chromium.launch(); const pg = await b.newPage();
  await pg.setContent('<html><body style="margin:0"></body></html>');
  const save = (url, file) => fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  const only = process.argv[2];
  for (const [W, H] of VPS) for (const m of MOODS) {
    const vp = `${W}x${H}`; if (only && !`${vp}_${m}`.includes(only)) continue;
    const U = uiLayout(W, H), L = envLayout(W, H);
    save(await pg.evaluate(pageScene, { mood: m, W, H, L, U, src: SRC, sky: ENV.SKY[m], groundBottom: ENV.GROUND_BOTTOM[m], hats: HATS[m], milky: MILKY, mist: MIST, fireGlow: FIRE_GLOW, tentGlow: TENT_GLOW }), path.join(ART, `env_${vp}_${m}.png`));
    if (m === 'morning') console.log(vp, JSON.stringify({ sandY: L.sandY, hillTop: Math.round(L.hillTop), lakeY: Math.round(L.lakeY), mist: L.mist, fire: { y: Math.round(L.fire.y), xs: L.fire.xs.map(Math.round), r: Math.round(L.fire.r) }, tent: { y: Math.round(L.tent.y), xs: L.tent.xs.map(Math.round) }, kf: L.far.k, km: L.mid.k, kg: +L.ground.k.toFixed(2), farY: Math.round(L.far.y), midY: Math.round(L.mid.y), groundY: Math.round(L.ground.y), fillY: Math.round(L.ground.fillY), sun: L.sun.morning, milky: L.milky }));
  }
  if (!only || only === 'sheet') save(await pg.evaluate(pageParticles, { src: SRC, parts: PARTS, extras: ['env/sun', 'env/moon', 'env/cloud_a', 'env/cloud_b'] }), path.join(ART, 'env_particles.png'));
  if (!only || only === 'seams') {
    const list = MOODS.flatMap(s => [['env/far_' + s, 1200, 720, 560, ENV.SKY[s][ENV.SKY[s].length - 1][1]], ['env/mid_' + s, 1200, 300, 180, ENV.SKY[s][ENV.SKY[s].length - 1][1]], ['env/ground_' + s, 1200, 260, 0, ENV.GROUND_BOTTOM[s]]]);
    const sm = await pg.evaluate(pageSeams, { src: SRC, list }); save(sm.url, path.join(ART, 'env_seams.png')); console.log(sm.scores.join('\n'));
  }
  await b.close();
  console.log('--- paste into render.js ---');
  console.log('const SKY = ' + JSON.stringify(ENV.SKY) + ';');
  console.log('const GROUND_BOTTOM = ' + JSON.stringify(ENV.GROUND_BOTTOM) + ';');
  console.log('const RIM = ' + JSON.stringify(ENV.RIM) + ';');
  console.log('const FAR_ANCHOR = ' + JSON.stringify(FAR_ANCHOR) + ', FAR_HORIZON = ' + FAR_HORIZON + ', MID_FIRE = ' + JSON.stringify(MID_FIRE) + ', MID_TENT = ' + JSON.stringify(MID_TENT) + ';');
  console.log('const MILKY = ' + JSON.stringify(MILKY) + ', MIST = ' + JSON.stringify(MIST) + ', HEAT = ' + JSON.stringify(HEAT) + ', FIRE_GLOW = ' + JSON.stringify(FIRE_GLOW) + ', TENT_GLOW = ' + JSON.stringify(TENT_GLOW) + ';');
  console.log('wrote', ART);
})().catch(e => { console.error(e); process.exit(1); });
