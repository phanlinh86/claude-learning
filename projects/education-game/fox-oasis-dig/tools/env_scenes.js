// Sasa's Oasis Dig: golden-desert oasis environment RECIPE + preview scenes + seam test (Playwright + canvas).
// Run after tools/art_env.js:   node tools/env_scenes.js [filter]      (filter e.g. "winter", "720x1556", "seams", "sheet")
// Writes docs/art/env_<1556x720|960x720|720x1556>_<mood>.png, docs/art/env_seams.png, docs/art/env_particles.png.
//
// ================================== RECIPE (render.js copies this; all numbers are logical px) ==================
// const R = require('./env_scenes.js').RECIPE   — in the game, paste RECIPE.envLayout / RECIPE.tileXs verbatim (pure
// functions, no DOM, no requires; they read FAR_ANCHOR, FAR_HORIZON, MID_POOL) and the tables RECIPE.SKY /
// GROUND_BOTTOM / RIM / MILKY / HEAT.
//   Moods: spring | summer | autumn | winter (index 0..3).
//   L = RECIPE.envLayout(W, H, ins)           (ins = safe-area insets {top,left,right,bottom}, may be omitted)
//   0 sandY  = the dig-site horizon. Landscape H=720 → 338 (0.47 H); portrait → 0.53 H (720×1556 → 825).
//   1 sky    : vertical linear gradient with SKY[m] stops from y 0 to y = L.sandY over the whole screen
//              (autumn has 3 stops: lilac top #C9AFC9 → #F2C48F at 0.45 → #F8E3C4).
//   1b winter: stars (particles/star) in y ∈ [0, L.starsY1] + the soft MILKY band (code): a diagonal soft strip from
//              (0, L.milky.y0) to (W, L.milky.y1), thickness L.milky.w, colour MILKY.color, peak alpha MILKY.alpha ×
//              ambient.stars, composite 'lighter'; drawn behind the moon. No aurora any more (AURORA strengths are 0).
//   2 sun / moon: drawImage(env/sun.svg | env/moon.svg) centred at L.sun[m] = {x, y, size} (winter = the crescent moon).
//              Summer sun is big (×1.15). Warm radial glow under the sun as before (autumn warmer).
//   2b clouds: env/cloud_a|b (300×140, wispy streaks) at scale L.clouds.s, centre y ∈ [L.clouds.y0, L.clouds.y1].
//   3 far    : tile far_m (L.far.w × L.far.h) at x ∈ tileXs(L.far.x0, L.far.w, W), top y = L.far.y.
//              Mesa + rock arch + buttes, desert floor line FAR_HORIZON (586) → screen L.heatY, dunes; line 690 → sandY.
//   3b heat shimmer (summer, ambient.heat): code draws it in the band y ∈ [L.heatY − HEAT.h, L.heatY + 8] (thin
//              horizontal wavy strips of HEAT.color at ≤ HEAT.alpha, displaced sideways with sin(t)), BEFORE the mid layer.
//   4 mid    : tile mid_m (L.mid ...) — the palm oasis; the props' bases (viewBox y 290) land on sandY + 8 (hidden by the
//              ground edge). The calm pool: centres L.pool.xs[i], y L.pool.y, radii L.pool.rx × L.pool.ry (screen px) —
//              e.g. for a sparkle / glint on the water or a moon reflection at night.
//   5 ground : tile ground_m (L.ground ...) — its horizon line (viewBox y 30) = sandY; then
//              fillRect(0, L.ground.fillY, W, H − fillY) with GROUND_BOTTOM[m] (always needed: the tile is ≤ 260·kg tall).
//   Scale rule: background layers (far, mid) ×1.36 on tall portrait (H/W > 1.6) and ×1.15 on other portrait so the dunes
//   and palms fill the sky; ground scale kg = clamp((H − sandY) / 260 × 0.7, 1, 1.8) so the prints / pebbles spread down.
//   Every layer is uniformly scaled (k) so FO.Assets.exact(name, round(w·rs), round(h·rs)) can pre-render it once.
//   Mood crossfade: draw both moods' stacks with alpha (1 − mix) / mix (same geometry).
//   Winter: the render's soft cool MOONLIGHT glow over the dune field stays (rgba(228,220,239,≈0.2), see pageScene).
// Landscape H=720 (W any): sandY 338; far k 0.56 (y −48, mesa top ≈ y 160, heatY ≈ 280); mid k 0.74 (y 124, palm tops
//   ≈ y 160…190, pool y ≈ 318); ground k 1.03 (y 307, fillY ≈ 572).
// Portrait 720×1556: sandY 825; far k 0.76 (mesa top ≈ 583, heatY ≈ 745); mid k 1.0; ground k 1.8.
// =================================================================================================================
'use strict';
const fs = require('fs');
const path = require('path');
const ENV = require('./art_env.js');
const FAR_ANCHOR = ENV.FAR_ANCHOR, FAR_HORIZON = ENV.FAR_HORIZON, MID_POOL = ENV.MID_POOL;

/** Pure layout of the environment layers for a W × H screen. ins = safe-area insets (logical px). */
function envLayout(W, H, ins) {
  ins = ins || { top: 0, left: 0, right: 0, bottom: 0 };
  const portrait = H > W, tall = H / W > 1.6;
  const sandY = Math.round(H * (portrait ? 0.53 : 0.47));
  const kp = portrait ? (tall ? 1.36 : 1.15) : 1;         // skill rule: background layers ×1.36 on tall portrait
  const kf = 0.56 * kp, km = 0.74 * kp;
  const kg = Math.max(1, Math.min(1.8, (H - sandY) / 260 * 0.7));
  const cx = W / 2;
  // the far tile is placed so the mesa stands at 68 % (landscape: right of the bubble) / 30 % (portrait)
  const far = { k: kf, w: 1200 * kf, h: 720 * kf, x0: Math.round(W * (portrait ? 0.3 : 0.68) - FAR_ANCHOR.x * kf), y: sandY - 690 * kf };
  const mid = { k: km, w: 1200 * km, h: 300 * km, x0: Math.round(cx - 520 * km), y: sandY + 8 - 290 * km };
  const ground = { k: kg, w: 1200 * kg, h: 260 * kg, x0: Math.round(cx - 640 * kg), y: sandY - 30 * kg };
  ground.fillY = ground.y + 258 * kg;
  const hillTop = far.y + FAR_ANCHOR.y * kf;               // highest far-layer pixel (the mesa top)
  const heatY = far.y + FAR_HORIZON * kf;                  // the far desert floor line: heat shimmer sits here
  const pool = { xs: tileXs(mid.x0, mid.w, W + mid.w).map(x => x + MID_POOL.x * km), y: mid.y + MID_POOL.y * km, rx: MID_POOL.rx * km, ry: MID_POOL.ry * km };
  // sun / moon: landscape → the free sky between the bubble (right edge) and the HUD; portrait → the band between the
  // aurora ribbon (layout.shelf) bottom and the peaks.
  let sun;
  if (!portrait) {
    const bx = ins.left + 24 + Math.min(560, W - ins.right - 200 - ins.left - 24), hx = W - ins.right - 160, span = hx - bx;
    const s = 140;
    sun = {
      spring: { x: bx + span * 0.2, y: ins.top + 96, size: s },          // low spring sun
      summer: { x: bx + span * 0.42, y: ins.top + 64, size: s * 1.15 },  // the big hot sun, high
      autumn: { x: bx + span * 0.86, y: ins.top + 112, size: s * 1.1 },  // low warm sun
      winter: { x: bx + span * 0.3, y: ins.top + 66, size: s * 0.9 },    // the moon
    };
  } else {
    const shelfBottom = ins.top + 110 + 124 + 14 + 92, gapMid = (shelfBottom + hillTop) / 2, s = Math.min(160, Math.max(110, hillTop - shelfBottom));
    sun = {
      spring: { x: W * 0.78, y: gapMid + 10, size: s },
      summer: { x: W * 0.72, y: gapMid - 22, size: s * 1.15 },
      autumn: { x: W * 0.84, y: gapMid + 24, size: s * 1.1 },
      winter: { x: W * 0.76, y: gapMid - 10, size: s * 0.9 },
    };
  }
  const clouds = portrait
    ? { y0: ins.top + 360, y1: Math.max(ins.top + 380, hillTop - 50), s: 0.7 }
    : { y0: ins.top + 30, y1: ins.top + 100, s: 0.6 };
  // the sky aurora band (kept for old code; AURORA strengths are 0) and the winter milky band (diagonal, code)
  const aurora = portrait
    ? { y0: ins.top + 30, y1: hillTop + 40, amp: 34 }
    : { y0: ins.top + 4, y1: hillTop + 60, amp: 22 };
  const milky = portrait
    ? { y0: ins.top + 120, y1: Math.max(ins.top + 200, hillTop - 160), w: 150 }
    : { y0: hillTop + 10, y1: ins.top + 20, w: 120 };
  return { portrait, tall, sandY, kp, far, mid, ground, hillTop, heatY, pool, sun, clouds, aurora, milky, starsY1: Math.min(sandY - 60, hillTop + 40) };
}
/** x positions to tile a layer of width tw whose reference tile starts at x0 so that [0, W) is covered. */
function tileXs(x0, tw, W) { const out = []; let x = x0 - Math.ceil((x0 + 0.01) / tw) * tw; for (; x < W; x += tw) out.push(x); return out; }

// no sky aurora in the desert (kept so old render code reads strength 0)
const AURORA = {
  spring: { strength: 0, alpha: 0, blend: 'source-over', colors: ['#FFFFFF', '#FFFFFF', '#FFFFFF'] },
  summer: { strength: 0, alpha: 0, blend: 'source-over', colors: ['#FFFFFF', '#FFFFFF', '#FFFFFF'] },
  autumn: { strength: 0, alpha: 0, blend: 'source-over', colors: ['#FFFFFF', '#FFFFFF', '#FFFFFF'] },
  winter: { strength: 0, alpha: 0, blend: 'lighter', colors: ['#FFFFFF', '#FFFFFF', '#FFFFFF'] },
};
// winter milky band (code, composite 'lighter', × ambient.stars) and the summer heat shimmer (× ambient.heat)
const MILKY = { color: '#C9C3EA', alpha: 0.16 };
const HEAT = { color: '#FFF6DC', alpha: 0.28, h: 26 };

const RECIPE = {
  MOODS: ENV.MOODS,
  SKY: ENV.SKY,                     // { mood: [[offset, colour], …] } from y 0 to sandY
  SNOW: ENV.SNOW,                   // dig-site snow near the horizon (for reference / tints)
  GROUND_BOTTOM: ENV.GROUND_BOTTOM, // fill colour below the ground tile (was SAND_BOTTOM)
  RIM: ENV.RIM,                     // rim-light colour per mood (moonlit in winter)
  AURORA,                           // all strengths 0 (no aurora in the desert)
  MILKY, HEAT,                      // winter milky band, summer heat shimmer
  TILES: { far: [1200, 720, 690], mid: [1200, 300, 290], ground: [1200, 260, 30] }, // [w, h, line that maps to sandY]
  FAR_ANCHOR,                       // mesa top in far-tile coords (x placement + hillTop)
  FAR_HORIZON,                      // far desert-floor line (heat shimmer) in far-tile coords
  MID_POOL,                         // the oasis pool in mid-tile coords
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
const PARTS = ['snow', 'sand', 'dust', 'petal', 'fluff', 'leaf_a', 'leaf_b', 'sparkle', 'star', 'mote', 'confetti_a', 'confetti_b', 'dot', 'feather', 'drop'];
const NAMES = ['env/sun', 'env/moon', 'env/cloud_a', 'env/cloud_b', ...MOODS.flatMap(s => ['far', 'mid', 'ground'].map(l => `env/${l}_${s}`)), ...PARTS.map(p => 'particles/' + p)];
const SRC = {}; for (const n of NAMES) SRC[n] = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n + '.svg')).toString('base64');
const VPS = [[1556, 720], [960, 720], [720, 1556]];
const HATS = { spring: ['#E84A4A', '#3C8DE8', '#FFD23F', '#4CC26B'], summer: ['#FF9A2E', '#8E44AD', '#FF8FC0', '#3C8DE8'], autumn: ['#4CC26B', '#E84A4A', '#3C8DE8', '#FF9A2E'], winter: ['#FFD23F', '#FF8FC0', '#4CC26B', '#E84A4A'] };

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

function pageScene({ mood, W, H, L, U, src, sky, groundBottom, hats, milky, heat }) {
  const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = s; });
  const tileXs = (x0, tw, W) => { const out = []; let x = x0 - Math.ceil((x0 + 0.01) / tw) * tw; for (; x < W; x += tw) out.push(x); return out; };
  return (async () => {
    const im = {}; for (const k of Object.keys(src)) im[k] = await load(src[k]);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, L.sandY); for (const [o, col] of sky) gr.addColorStop(o, col);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const winter = mood === 'winter';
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
    if (!winter) { const gl = g.createRadialGradient(sn.x, sn.y, sn.size * 0.2, sn.x, sn.y, sn.size * 1.2); const warm = mood === 'autumn' ? '255,205,150' : '255,250,225'; gl.addColorStop(0, `rgba(${warm},0.45)`); gl.addColorStop(1, `rgba(${warm},0)`); g.fillStyle = gl; g.beginPath(); g.arc(sn.x, sn.y, sn.size * 1.2, 0, 7); g.fill(); }
    g.drawImage(si, sn.x - sn.size / 2, sn.y - sn.size / 2, sn.size, sn.size);
    const nC = winter ? 1 : mood === 'summer' ? 2 : 3;
    for (let i = 0; i < nC; i++) {
      const ci = im[i % 2 ? 'env/cloud_b' : 'env/cloud_a'], s = L.clouds.s * (0.8 + 0.4 * rnd()), x = (i + 0.3 + rnd() * 0.4) * W / nC, y = L.clouds.y0 + rnd() * (L.clouds.y1 - L.clouds.y0);
      g.globalAlpha = winter ? 0.2 : mood === 'autumn' ? 0.75 : 0.9; g.drawImage(ci, x - 150 * s, y - 70 * s, 300 * s, 140 * s);
    }
    g.globalAlpha = 1;
    const lay = (name, Ly) => { for (const x of tileXs(Ly.x0, Ly.w, W)) g.drawImage(im[name], x, Ly.y, Ly.w + 0.5, Ly.h); };
    lay('env/far_' + mood, L.far);
    if (mood === 'summer') { // heat shimmer approximation: thin wavy light strips along the far desert floor
      const n = parseInt(heat.color.slice(1), 16), rgb = `${n >> 16},${(n >> 8) & 255},${n & 255}`;
      for (let k = 0; k < 6; k++) { const y = L.heatY - heat.h + k * (heat.h + 8) / 6; g.fillStyle = `rgba(${rgb},${heat.alpha * (0.5 + 0.5 * Math.sin(k * 1.7))})`; g.beginPath(); for (let x = 0; x <= W; x += 12) { const yy = y + Math.sin(x / 37 + k) * 1.6; x ? g.lineTo(x, yy) : g.moveTo(x, yy); } for (let x = W; x >= 0; x -= 12) g.lineTo(x, y + 2.2 + Math.sin(x / 37 + k + 0.6) * 1.6); g.fill(); }
    }
    lay('env/mid_' + mood, L.mid); lay('env/ground_' + mood, L.ground);
    g.fillStyle = groundBottom; g.fillRect(0, L.ground.fillY - 1, W, H - L.ground.fillY + 1);
    if (winter) { // the render's soft moonlight glow over the drift field (approximation)
      const lg = g.createRadialGradient(W * 0.58, H * 0.8, 20, W * 0.58, H * 0.8, Math.max(W, H) * 0.55);
      lg.addColorStop(0, 'rgba(228,220,239,0.2)'); lg.addColorStop(1, 'rgba(228,220,239,0)'); g.fillStyle = lg; g.fillRect(0, L.sandY, W, H - L.sandY);
    }
    // ---- placeholders: bubble, HUD, aurora ribbon (shelf) with finds, drifts with peeking hats, Sasa
    const rr = (x, y, w, h, r, fill, st, lw = 4) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); if (st) { g.lineWidth = lw; g.strokeStyle = st; g.stroke(); } };
    rr(U.bubble.x, U.bubble.y, U.bubble.w, U.bubble.h, 26, 'rgba(255,255,255,0.93)');
    rr(W - 160, 16, 144, 64, 20, 'rgba(255,255,255,0.9)');
    const sh = U.shelf, my = sh.y + sh.h * 0.5;
    // flying carpet placeholder (muted plum rug with cream border)
    g.save(); g.beginPath(); for (let x = sh.x; x <= sh.x + sh.w; x += 8) { const y = my + Math.sin((x - sh.x) / 70) * 4; x === sh.x ? g.moveTo(x, y) : g.lineTo(x, y); }
    for (let x = sh.x + sh.w; x >= sh.x; x -= 8) g.lineTo(x, my + 26 + Math.sin((x - sh.x) / 70) * 4); g.closePath(); g.fillStyle = '#7E4E63'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#F1E3C6'; g.stroke(); g.restore();
    const bucket = (x, y, s, col) => { // sand bucket placeholder: tapered body + rim + handle
      g.lineWidth = 4; g.strokeStyle = 'rgba(60,30,10,0.45)';
      g.beginPath(); g.arc(x, y - s * 0.7, s * 0.36, Math.PI, 0); g.stroke();
      g.beginPath(); g.moveTo(x - s * 0.4, y - s * 0.72); g.lineTo(x + s * 0.4, y - s * 0.72); g.lineTo(x + s * 0.3, y); g.lineTo(x - s * 0.3, y); g.closePath(); g.fillStyle = col; g.fill(); g.stroke();
      rr(x - s * 0.46, y - s * 0.8, s * 0.92, s * 0.14, 6, col, 'rgba(60,30,10,0.45)');
    };
    for (let i = 0; i < 4; i++) bucket(sh.x + sh.w / 2 + (i - 1.5) * 76, my + 2, 48, hats[i]);
    U.mounds.forEach((m, i) => {
      const w = U.item * 1.55, h0 = U.item * 0.62, col = hats[i % hats.length];
      g.save(); g.globalAlpha = 0.25; g.fillStyle = winter ? '#3E3A5E' : '#8E6B42'; g.beginPath(); g.ellipse(m.x + 6, m.y + 2, w * 0.55, 12, 0, 0, 7); g.fill(); g.restore();
      bucket(m.x, m.y - h0 * 0.5, U.item * 0.85, col);
      g.beginPath(); g.moveTo(m.x - w / 2, m.y); g.bezierCurveTo(m.x - w * 0.42, m.y - h0 * 1.05, m.x - w * 0.2, m.y - h0, m.x, m.y - h0 * 0.98); g.bezierCurveTo(m.x + w * 0.2, m.y - h0, m.x + w * 0.42, m.y - h0 * 1.05, m.x + w / 2, m.y); g.closePath();
      g.fillStyle = winter ? '#B7A9C4' : '#F0DCAE'; g.fill(); g.lineWidth = 4; g.strokeStyle = winter ? '#6E6386' : '#A88752'; g.stroke();
      g.save(); g.clip(); g.fillStyle = winter ? '#9C8FB0' : '#D9BD86'; g.beginPath(); g.ellipse(m.x + w * 0.3, m.y, w * 0.32, h0 * 0.6, 0, 0, 7); g.fill(); g.restore();
      g.beginPath(); g.ellipse(m.x - w * 0.16, m.y - h0 * 0.7, w * 0.14, h0 * 0.12, -0.3, 0, 7); g.fillStyle = winter ? '#E4DCEF' : '#FBEED0'; g.fill();
    });
    const b = U.bun; g.lineWidth = 5; g.strokeStyle = '#8A633F'; g.fillStyle = '#E7C394';
    g.beginPath(); g.ellipse(b.x, b.y - b.h * 0.3, b.h * 0.26, b.h * 0.3, 0, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.ellipse(b.x + b.h * 0.04, b.y - b.h * 0.7, b.h * 0.24, b.h * 0.2, 0, 0, 7); g.fill(); g.stroke();
    for (const dx of [-0.14, 0.2]) { g.beginPath(); g.moveTo(b.x + b.h * (dx - 0.08), b.y - b.h * 0.82); g.lineTo(b.x + b.h * dx, b.y - b.h * 1.15); g.lineTo(b.x + b.h * (dx + 0.08), b.y - b.h * 0.82); g.closePath(); g.fill(); g.stroke(); }
    // a few mood particles
    const pk = { spring: ['petal', 'mote'], summer: ['fluff', 'mote'], autumn: ['leaf_a', 'snow'], winter: ['star', 'mote'] }[mood];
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
    save(await pg.evaluate(pageScene, { mood: m, W, H, L, U, src: SRC, sky: ENV.SKY[m], groundBottom: ENV.GROUND_BOTTOM[m], hats: HATS[m], milky: MILKY, heat: HEAT }), path.join(ART, `env_${vp}_${m}.png`));
    if (m === 'spring') console.log(vp, JSON.stringify({ sandY: L.sandY, hillTop: Math.round(L.hillTop), heatY: Math.round(L.heatY), pool: { y: Math.round(L.pool.y), xs: L.pool.xs.map(Math.round), rx: Math.round(L.pool.rx) }, kf: L.far.k, km: L.mid.k, kg: +L.ground.k.toFixed(2), farY: Math.round(L.far.y), midY: Math.round(L.mid.y), groundY: Math.round(L.ground.y), fillY: Math.round(L.ground.fillY), sun: L.sun.spring, milky: L.milky }));
  }
  if (!only || only === 'sheet') save(await pg.evaluate(pageParticles, { src: SRC, parts: PARTS, extras: ['env/sun', 'env/moon', 'env/cloud_a', 'env/cloud_b'] }), path.join(ART, 'env_particles.png'));
  if (!only || only === 'seams') {
    const list = MOODS.flatMap(s => [['env/far_' + s, 1200, 720, 560, ENV.SKY[s][ENV.SKY[s].length - 1][1]], ['env/mid_' + s, 1200, 300, 180, ENV.SKY[s][ENV.SKY[s].length - 1][1]], ['env/ground_' + s, 1200, 260, 0, ENV.GROUND_BOTTOM[s]]]);
    const sm = await pg.evaluate(pageSeams, { src: SRC, list }); save(sm.url, path.join(ART, 'env_seams.png')); console.log(sm.scores.join('\n'));
  }
  await b.close(); console.log('wrote', ART);
})().catch(e => { console.error(e); process.exit(1); });
