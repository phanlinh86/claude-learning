// Lulu's Toy Box Puzzle: COSY TOY ROOM environment RECIPE + preview scenes + seam test (Playwright + canvas).
// Run after tools/art_env.js:   node tools/env_scenes.js [filter]      (filter e.g. "night", "720x1556", "seams", "sheet")
// Writes docs/art/env_<1556x720|960x720|720x1556>_<mood>.png, docs/art/env_seams.png, docs/art/env_particles.png.
//
// ================================== RECIPE (render.js copies this; all numbers are logical px) ==================
// render.js pastes envLayout / tileXs / midSpots / windmills / nightlights / lamps verbatim (pure, no DOM, no requires) plus the
// colour tables. Field names of the old recipe are KEPT (render code uses them); new fields are added.
//   * MOODS = morning | noon | sunset | night (weather 0..3) → tiles env/{far,mid,ground,tree}_<mood>.svg.
//   * The room is seen from the side: far = the BACK WALL (opaque except the 4 window panes), mid = furniture against the wall
//     (+ an opaque wall band: wainscot, skirting, back floor strip), ground = floorboards + the cream play rug, trees = potted
//     plants. The SKY only shows through the window panes.
//
//   L = RECIPE.envLayout(W, H, ins, ui)   ins = safe-area insets {top,left,right,bottom} (may be omitted);
//                                         ui = world.layout (optional: board / bubble / hud / tray.rows) → the sun & moon spots
//                                         avoid the board, bubble and HUD exactly, and on portrait the floor line sits above
//                                         the first tray row. Without ui they are estimated. Cache key: W, H, ins, and (when ui
//                                         is passed) board x/y/w/h + tray.rows[0].line.
//   shoreY  = the FLOOR LINE where the furniture stands (mid y 298 = MID_BASE; ground y 40 = GROUND_LINE): landscape
//             round(0.60 H) (720 → 432); portrait round(0.74 H) (1556 → 1151), but ≤ tray.rows[0].line − 70 when ui is given.
//   window  = { x, y, w, h } screen rect of the PRIMARY window's panes (union of the 4 panes, far px 392…808 × 146…490);
//             windows = every window's pane rect on screen (one per far tile). Landscape: the window is centred in the free
//             column right of the board (x = W − ins.right − 150); portrait: near the top (panes start at ins.top + 24),
//             centred at 0.42 W (left of the HUD).
//   far     : tile far_m (1200·kf × 720·kf) at x ∈ tileXs(L.far.x0, L.far.w, W), top y = L.far.y; odd tiles mirrored (the
//             window is symmetric about the tile centre, so mirrored tiles keep it in place).
//   wallFillY = L.far.y: render FIRSTLY (after sky / sun / moon / stars / clouds) fills [0, W) × [0, wallFillY) with WALL[m]
//             when wallFillY > 0 (tall portraits / insets) — the far tile's top 40 px are exactly WALL[m].
//   sea     : the WAINSCOT fill (old name kept): right AFTER the far tiles, when L.sea.y1 > L.sea.y0 fill [0, W) ×
//             [sea.y0, sea.y1] with SEA[m].mid → SEA[m].near (both = WAINSCOT[m]; the far tile ends in that plain colour, the
//             mid band starts with it). Landscape skips it (y1 ≤ y0).
//   mid     : tile mid_m — its line y 298 (MID_BASE) lands on shoreY; opaque wall band from mid y 238 down; odd tiles mirrored.
//   ground  : tile ground_m — its line y 40 (GROUND_LINE) = shoreY; transparent above; floorboards 40…72; the play rug from
//             72 to the tile bottom; then fillRect(0, L.ground.fillY, W, H − fillY) with SAND_BOTTOM[m] (= rug cream) when
//             fillY < H. Ground tiles are NOT mirrored (plain repeat).
//   SKY     : gradient from L.skyY0 (= pane top) to L.skyY1 (= pane bottom = horizonY): sky[m].skyTop → skyMid? → skyBottom
//             (SKY[m] = the same as stop lists); fill the whole screen with it (only the panes show it).
//   sun[m]  = { x, y, size } screen spot inside the visible part of the window (render draws env/sun.svg + its warm glow):
//             morning low on the left of the window, noon high, sunset low and big (partly under the sill = setting), night
//             = below the sill (hidden; the sun glides there while crossfading to night). moon = { x, y, size } (night: draw
//             env/moon.svg with alpha ambient.moonA, a soft cool halo; stars: twinkle anywhere in L.stars = the visible pane
//             region, they only show through the panes anyway).
//   clouds  = { y0, y1, s }: weather clouds drift at y0…y1 (inside the panes' height), sprite scale s (render: cs = s / 0.6).
//   trees   = potted plants [{x, y, s, flip}] (base points on the floor; drawn after mid and ground, sway by wind × 0.05).
//   WINDMILL: the paper pinwheel env/windmill_wheel.svg (200 × 200, centre anchor) on its stick in the pencil cup on the toy
//             shelf (mid layer): windmills(L, W) → [{x, y, size}] for every mid tile on screen (mirrored tiles at 1 − fx).
//             Draw it AFTER the mid layer (before ground). Spin = WINDMILL_SPIN.base + perWind × |wind| rad/s.
//   NIGHTLIGHT: nightlights(L, W) → [{x, y, w, h}]: env/nightlight.svg (160 × 200) drawn with its BASE (80, 196) at (x, y), size
//             w × h, right after the pinwheel, in every mood. Night: a soft lilac glow round it (lampA) + slowly turning star dots
//             projected on the wall above it (centre (x, y − 3 h), radius ≈ 0.35 × min(W, H), alpha starsA, behind the board).
//   LAMP    : lamps(L, W) → [{x, y, r}] = the table lamp's bulb on the shelf (mid art: unlit morning / noon, lit sunset / night)
//             → render draws the warm lamp pool AFTER the room tint: radial gradient at (x, y), radius r, warm
//             rgba(255,214,150, 0.32 × lampA) → 0, composite 'lighter' or 'screen'.
//   TINT[m] = the room light overlay (weather ambient.tint should use these): morning faint warm, noon none, sunset amber,
//             night rgba(40,44,96,0.35). Draw it over the backdrop only (never over the board / pieces / Lulu).
//   Scale rule: background layers (far, mid) ×1.36 on tall portrait (H/W > 1.6), ×1.15 on other portrait (kp; far
//   kf = 0.7·kp, mid km = 0.86·kp landscape, 0.72·kp portrait); ground kg = clamp((H − shoreY) / 220, 1, 1.8). Trees ×kp too. Every layer is uniformly
//   scaled so TB.Assets.exact(name, round(w·rs), round(h·rs)) can pre-render it once. Mood crossfade: draw both moods'
//   stacks with alpha (1 − mix) / mix (same geometry).
// =================================================================================================================
'use strict';
const fs = require('fs');
const path = require('path');
const ENV = require('./art_env.js');

// far / mid anchors (copied from art_env.js so render needs no requires)
const PANE_BOX = { x: 392, y: 146, w: 416, h: 344 };     // far px, symmetric about x 600
const MID_WALL = 238, MID_BASE = 298, GROUND_LINE = 40;
const WINDMILL_PX = { x: 50, y: 84, size: 72 };          // mid px (art_env WINDMILL)
const LAMP_PX = { x: 132, y: 100, r: 150 };              // mid px (art_env LAMP)
const NIGHTLIGHT_PX = { x: 214, y: 148, w: 46, h: 57.5 }; // mid px base point + sprite size (art_env NIGHTLIGHT)

/** Pure layout of the environment layers for a W × H screen. ins = safe-area insets; ui = world.layout (optional). */
function envLayout(W, H, ins, ui) {
  ins = ins || { top: 0, left: 0, right: 0, bottom: 0 };
  const portrait = H > W, tall = H / W > 1.6;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  let shoreY = Math.round(H * (portrait ? 0.74 : 0.60));
  const row0 = ui && ui.tray && ui.tray.rows && ui.tray.rows[0];
  if (portrait && row0 && row0.line) shoreY = Math.min(shoreY, Math.round(row0.line - 70));
  const kp = portrait ? (tall ? 1.36 : 1.15) : 1;          // skill rule: background layers ×1.36 on tall portrait
  const kf = 0.7 * kp, km = (portrait ? 0.72 : 0.86) * kp; // portrait furniture a bit smaller: the shelf top shows under the board
  const kg = clamp((H - shoreY) / 220, 1, 1.8);
  // the primary window: landscape in the free column right of the board, portrait near the top left of the HUD
  const winCX = portrait ? ins.left + 0.42 * (W - ins.left - ins.right) : W - ins.right - 150;
  const paneTop = ins.top + (portrait ? 24 : 30);
  const farY = Math.round(paneTop - PANE_BOX.y * kf);
  const far = { k: kf, w: 1200 * kf, h: 720 * kf, x0: Math.round(winCX - 600 * kf), y: farY };
  const midX = portrait ? ins.left + 150 : ins.left + 112;   // toy shelf centre (mid x 140) → the column above Lulu
  const mid = { k: km, w: 1200 * km, h: 300 * km, x0: Math.round(midX - 140 * km), y: shoreY - MID_BASE * km };
  const ground = { k: kg, w: 1200 * kg, h: 260 * kg, x0: Math.round(W / 2 - 600 * kg), y: shoreY - GROUND_LINE * kg };
  ground.fillY = ground.y + 258 * kg;
  const sea = { y0: Math.round(far.y + 720 * kf) - 1, y1: Math.round(mid.y + (MID_WALL + 2) * km) };
  const pane = r => ({ x: r + PANE_BOX.x * kf, y: far.y + PANE_BOX.y * kf, w: PANE_BOX.w * kf, h: PANE_BOX.h * kf });
  const window = pane(far.x0);
  const windows = tileXs(far.x0, far.w, W).map(pane).filter(p => p.x + p.w > 0 && p.x < W);
  const px0 = window.x, px1 = window.x + window.w, py0 = window.y, py1 = window.y + window.h;
  // UI boxes (exact when ui is passed, else estimates of world.js)
  const fr = (ui && ui.frame) || 22;
  const hud = ui && ui.hud ? ui.hud : { x: W - ins.right - 160, y: ins.top, w: 160, h: 96 };
  const hudB = hud.y + hud.h;
  let sun, moon, stars, clouds;
  if (!portrait) {
    const boardR = ui && ui.board ? ui.board.x + ui.board.w + fr : W - ins.right - Math.max(170, 0.2 * W);
    let vx0 = Math.max(px0, boardR + 4), vx1 = Math.min(px1, W - ins.right);
    if (vx1 - vx0 < 70) { vx0 = px0; vx1 = px1; }
    const vw = vx1 - vx0, vh = py1 - py0;
    const s = clamp(Math.min(vw, vh) * 0.5, 64, 120);
    const clearHud = (x, y, sz) => (x + sz * 0.5 > hud.x && y - sz * 0.5 < hudB) ? Math.max(y, hudB + sz * 0.5) : y;
    const mx = vx0 + 0.32 * vw, nx = vx0 + 0.5 * vw, sx = vx0 + 0.46 * vw;
    sun = {
      morning: { x: mx, y: clearHud(mx, py1 - 0.3 * vh, s), size: s },
      noon: { x: nx, y: clearHud(nx, py0 + 0.24 * vh, s * 0.9), size: s * 0.9 },
      sunset: { x: sx, y: py1 - 0.08 * vh, size: s * 1.3 },
      night: { x: sx, y: py1 + s * 0.9, size: s },
    };
    moon = { x: vx0 + 0.42 * vw, y: clearHud(vx0 + 0.42 * vw, py0 + 0.32 * vh, s * 0.9), size: s * 0.9 };
    stars = { x: vx0, y: py0, w: vw, h: vh };
    clouds = { y0: Math.max(py0 + 0.14 * vh, hudB - 10), y1: py0 + 0.6 * vh, s: 0.42 };
  } else {
    const bub = ui && ui.bubble ? ui.bubble : { x: 24, y: ins.top + 110, w: W - 48, h: 124 };
    const boardT = ui && ui.board ? ui.board.y - fr : bub.y + bub.h + 12;
    const t0 = py0, t1 = Math.min(py1, bub.y - 4);                     // top strip (above the bubble)
    const g0 = Math.max(py0, bub.y + bub.h + 4), g1 = Math.min(py1, boardT - 2);   // gap strip (bubble → board)
    const xr = Math.min(px1, W - ins.right), xt = Math.min(px1, hud.x - 8), pw = xr - px0;
    const th = Math.max(20, t1 - t0), gh = Math.max(20, g1 - g0);
    const s = clamp(Math.min(th, gh, 110) * 0.95, 60, 100);
    sun = {
      morning: { x: px0 + 0.24 * pw, y: g0 + 0.62 * gh, size: s },
      noon: { x: Math.min(px0 + 0.55 * pw, xt - s * 0.55), y: t0 + 0.52 * th, size: s * 0.92 },
      sunset: { x: px0 + 0.66 * pw, y: g1 - 0.06 * gh, size: s * 1.3 },
      night: { x: px0 + 0.66 * pw, y: g1 + s * 1.2, size: s },
    };
    moon = { x: px0 + 0.3 * pw, y: t0 + 0.5 * th, size: s * 0.9 };
    stars = { x: px0, y: py0, w: pw, h: py1 - py0 };
    clouds = { y0: t0 + 0.3 * th, y1: g0 + 0.4 * gh, s: 0.4 };
  }
  // potted plants (base points on the floor, s = scale of the 260 × 420 sprite, flip = mirror)
  let trees;
  if (!portrait) {
    const by = shoreY + 30;
    trees = [{ x: Math.round(W - ins.right - 34), y: by, s: W >= 1300 ? 0.62 : 0.54, flip: false }];
  } else {
    trees = [{ x: Math.round(W - ins.right - 0.05 * W), y: Math.round(shoreY + 30 * kp), s: 0.46 * kp, flip: true }];
  }
  return { portrait, tall, shoreY, streetY: shoreY, sandY: shoreY, horizonY: py1, kp, far, sea, mid, ground, wallFillY: far.y,
    skyY0: py0, skyY1: py1, window, windows, sun, moon, stars, clouds, trees, rainbow: null, clock: [], volcano: [], hillTop: py1, starsY1: py1 };
}
/** x positions to tile a layer of width tw whose reference tile starts at x0 so that [0, W) is covered. */
function tileXs(x0, tw, W) { const out = []; let x = x0 - Math.ceil((x0 + 0.01) / tw) * tw; for (; x < W; x += tw) out.push(x); return out; }
/** screen points of a mid-layer spot p = {x, y} (mid px) on every mid tile on screen; odd tiles are mirrored like the render's */
function midSpots(L, W, p, pad) {
  const M = L.mid, out = [];
  for (const x of tileXs(M.x0, M.w, W)) {
    const k = Math.round((x - M.x0) / M.w), sx = x + (k & 1 ? 1200 - p.x : p.x) * M.k;
    if (sx + pad > 0 && sx - pad < W) out.push({ x: sx, y: M.y + p.y * M.k, k: M.k });
  }
  return out;
}
const WINDMILL = { fx: WINDMILL_PX.x / 1200, fy: WINDMILL_PX.y / 300, fs: WINDMILL_PX.size / 1200, layer: 'mid' };   // fractions of the MID layer
function windmills(L, W) { return midSpots(L, W, WINDMILL_PX, 60).map(q => ({ x: q.x, y: q.y, size: WINDMILL_PX.size * q.k })); }
function nightlights(L, W) { return midSpots(L, W, NIGHTLIGHT_PX, 40).map(q => ({ x: q.x, y: q.y, w: NIGHTLIGHT_PX.w * q.k, h: NIGHTLIGHT_PX.h * q.k })); }
function lamps(L, W) { return midSpots(L, W, LAMP_PX, LAMP_PX.r).map(q => ({ x: q.x, y: q.y, r: LAMP_PX.r * q.k })); }

const RECIPE = {
  MOODS: ENV.MOODS,               // ['morning','noon','sunset','night'] = weather 0..3
  sky: ENV.SKYC,                  // { mood: { skyTop, skyMid?, skyBottom } } (weather ambient copies these)
  SKY: ENV.SKY,                   // { mood: [[offset, colour], …] } the same as gradient stops, from L.skyY0 to L.skyY1
  wall: ENV.WALL,                 // { mood: colour } plain wall colour = far tile y 0…40; fill above L.wallFillY with it
  WALL: ENV.WALL,                 // alias
  WAINSCOT: ENV.WAINSCOT,         // { mood: colour } the painted lower wall (far 570…720, mid band 238…270)
  SEA: ENV.SEA,                   // { mood: { mid, near } } the portrait gap fill between far and mid (both = WAINSCOT[m])
  MEADOW: ENV.SEA,                // alias (old name)
  SAND: ENV.SAND,                 // = rug cream (old name)
  LAWN: ENV.SAND,                 // alias
  SAND_BOTTOM: ENV.SAND_BOTTOM,   // = rug cream: fill below the ground tile
  PAVE_BOTTOM: ENV.SAND_BOTTOM,   // alias for older render code
  FLOOR: ENV.FLOOR,               // { mood: honey floorboard colour }
  RIM: ENV.RIM,                   // rim-light colour per mood
  TINT: ENV.TINT,                 // { mood: 'rgba(…)' } room light overlay (ambient.tint)
  LAMP_ON: ENV.LAMP_ON,           // { morning 0, noon 0, sunset 0.6, night 1 } = suggested ambient.lampA (the mid art's lamp is lit at sunset / night)
  TILES: { far: [1200, 720, 720], mid: [1200, 300, 298], ground: [1200, 260, 40] }, // [w, h, line that maps to its anchor]
  FAR_HORIZON: ENV.HORIZON,       // 490: far y of the pane bottom (→ L.horizonY = L.skyY1)
  PANES: ENV.PANES,               // [[x, y, w, h] × 4] the transparent panes in far px (symmetric about x 600)
  PANE_BOX,                       // { x 392, y 146, w 416, h 344 } union of the panes (far px) → L.window on screen
  FRAME: ENV.FRAME,               // outer window frame (far px)
  WALL_TOP: ENV.WALL_TOP,         // 40: far y 0…40 is plain WALL[m]
  MID_WALL,                       // 238: the mid tile is opaque from here down (wall band, skirting, back floor strip)
  PALM: ENV.PALM,                 // { w: 260, h: 420, ax: 130, ay: 416 } potted plant base anchor; rotate about it by wind × 0.05 rad
  WINDMILL,                       // { fx, fy, fs, layer: 'mid' } pinwheel centre + sprite box as fractions of the MID layer
  WINDMILL_PX,                    // { x 50, y 84, size 72 } the same in mid px
  WINDMILL_SPIN: { base: 0.6, perWind: 3 },   // rad/s = base + perWind × |ambient.wind|
  NIGHTLIGHT: NIGHTLIGHT_PX,      // { x 214, y 148, w 46, h 57.5 } night-light BASE point + sprite size (mid px); sprite anchor (80, 196) of 160 × 200
  LAMP: LAMP_PX,                  // { x 132, y 100, r 150 } table-lamp bulb + light-pool radius (mid px)
  envLayout, tileXs, midSpots, windmills, nightlights, lamps,
};
module.exports = { RECIPE, envLayout, tileXs, midSpots, windmills, nightlights, lamps };
if (require.main !== module) return;

// ----------------------------------------------------------------------------------------------------- previews
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const ART = path.join(ROOT, 'docs/art');
const MOODS = ENV.MOODS;
const PARTS = ['mote', 'sparkle', 'star', 'dot', 'confetti_a', 'confetti_b', 'petal', 'dust', 'hay', 'splash', 'droplet'];
const NAMES = ['env/sun', 'env/moon', 'env/cloud_a', 'env/cloud_b', 'env/windmill_wheel', 'env/nightlight', ...MOODS.flatMap(s => ['far', 'mid', 'ground', 'tree'].map(l => `env/${l}_${s}`)), ...PARTS.map(p => 'particles/' + p)];
const SRC = {}; for (const n of NAMES) SRC[n] = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n + '.svg')).toString('base64');
const VPS = [[1556, 720], [960, 720], [720, 1556]];
const PIECES = { morning: ['#E84A4A', '#3C8DE8', '#FFD23F', '#4CC26B'], noon: ['#FF9A2E', '#8E44AD', '#3C8DE8', '#4CC26B'], sunset: ['#3C8DE8', '#E84A4A', '#4CC26B', '#FFD23F'], night: ['#E84A4A', '#FF9A2E', '#4CC26B', '#8E44AD'] };

function uiLayout(W, H) {
  try {
    global.window = global; global.TB = global.TB || {};
    for (const f of ['rng', 'content', 'world']) { try { require(path.join(ROOT, 'game/js', f + '.js')); } catch (e) { /* optional */ } }
    const w = new global.TB.World({ seed: 1 }); w.setViewport(W, H, { top: 0, left: 0, right: 0, bottom: 0 });
    return JSON.parse(JSON.stringify(w.layout));
  } catch (e) { return null; }
}

function pageScene({ mood, W, H, L, U, src, sky, wall, sea, sandBottom, tint, lampOn, cols, tree, mills, nls, lps }) {
  const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => { throw new Error('bad image ' + s.slice(0, 60)); }; i.src = s; });
  const tileXs = (x0, tw, W) => { const out = []; let x = x0 - Math.ceil((x0 + 0.01) / tw) * tw; for (; x < W; x += tw) out.push(x); return out; };
  return (async () => {
    const im = {}; for (const k of Object.keys(src)) im[k] = await load(src[k]);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    // 1 sky (only the panes show it)
    const gr = g.createLinearGradient(0, L.skyY0, 0, L.skyY1); for (const [o, col] of sky) gr.addColorStop(o, col);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    // 2 stars + moon (night) / sun
    if (mood === 'night') {
      for (let i = 0; i < 90; i++) { const x = rnd() * W, y = L.stars.y + rnd() * L.stars.h, r = 0.8 + rnd() * 1.8; g.fillStyle = `rgba(255,248,225,${0.5 + rnd() * 0.5})`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
      for (let i = 0; i < 8; i++) { const x = L.stars.x + rnd() * L.stars.w, y = L.stars.y + rnd() * L.stars.h, s = 12 + rnd() * 8; g.drawImage(im['particles/star'], x - s / 2, y - s / 2, s, s); }
      const m = L.moon; const hg = g.createRadialGradient(m.x, m.y, m.size * 0.2, m.x, m.y, m.size * 1.1); hg.addColorStop(0, 'rgba(230,226,255,0.35)'); hg.addColorStop(1, 'rgba(230,226,255,0)');
      g.fillStyle = hg; g.beginPath(); g.arc(m.x, m.y, m.size * 1.1, 0, 7); g.fill(); g.drawImage(im['env/moon'], m.x - m.size / 2, m.y - m.size / 2, m.size, m.size);
    } else {
      const sn = L.sun[mood];
      const glow = g.createRadialGradient(sn.x, sn.y, sn.size * 0.2, sn.x, sn.y, sn.size * 1.25);
      const warm = mood === 'sunset' ? '255,196,150' : '255,248,220';
      glow.addColorStop(0, `rgba(${warm},0.45)`); glow.addColorStop(1, `rgba(${warm},0)`);
      g.fillStyle = glow; g.beginPath(); g.arc(sn.x, sn.y, sn.size * 1.25, 0, 7); g.fill();
      g.drawImage(im['env/sun'], sn.x - sn.size / 2, sn.y - sn.size / 2, sn.size, sn.size);
      if (mood === 'sunset') { g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(255,150,110,0.0)'; g.globalCompositeOperation = 'source-over'; }
    }
    // 3 clouds (through the window)
    const nC = mood === 'night' ? 2 : 4;
    for (let i = 0; i < nC; i++) {
      const ci = im[i % 2 ? 'env/cloud_b' : 'env/cloud_a'], s = L.clouds.s * (0.8 + 0.4 * rnd()), x = (i + 0.3 + rnd() * 0.4) * W / nC, y = L.clouds.y0 + rnd() * (L.clouds.y1 - L.clouds.y0);
      g.globalAlpha = mood === 'night' ? 0.25 : mood === 'sunset' ? 0.8 : 0.92; g.drawImage(ci, x - 150 * s, y - 70 * s, 300 * s, 140 * s);
    }
    g.globalAlpha = 1;
    // 4 wall fill above the far layer (tall portrait / insets)
    if (L.wallFillY > 0) { g.fillStyle = wall; g.fillRect(0, 0, W, L.wallFillY + 1); }
    // 5 far (odd tiles mirrored, like render.js) + the wainscot fill
    const lay = (name, Ly, mir) => { for (const x of tileXs(Ly.x0, Ly.w, W)) { const k = Math.round((x - Ly.x0) / Ly.w);
      if (mir && (k & 1)) { g.save(); g.translate(x + Ly.w, Ly.y); g.scale(-1, 1); g.drawImage(im[name], 0, 0, Ly.w + 0.5, Ly.h); g.restore(); } else g.drawImage(im[name], x, Ly.y, Ly.w + 0.5, Ly.h); } };
    lay('env/far_' + mood, L.far, true);
    if (L.sea.y1 > L.sea.y0) { const sg = g.createLinearGradient(0, L.sea.y0, 0, L.sea.y1); sg.addColorStop(0, sea.mid); sg.addColorStop(1, sea.near); g.fillStyle = sg; g.fillRect(0, L.sea.y0, W, L.sea.y1 - L.sea.y0); }
    // 6 mid + pinwheel + night-light
    lay('env/mid_' + mood, L.mid, true);
    for (const w of mills) { g.save(); g.translate(w.x, w.y); g.rotate(mood === 'noon' ? 0.5 : 0.12); g.drawImage(im['env/windmill_wheel'], -w.size / 2, -w.size / 2, w.size, w.size); g.restore(); }
    for (const n of nls) g.drawImage(im['env/nightlight'], n.x - n.w * 0.5, n.y - n.h * 0.98, n.w, n.h);
    // 7 ground (+ fill)
    lay('env/ground_' + mood, L.ground, false);
    if (L.ground.fillY < H) { g.fillStyle = sandBottom; g.fillRect(0, L.ground.fillY - 1, W, H - L.ground.fillY + 1); }
    // 8 potted plants
    for (const p of L.trees) { g.save(); g.translate(p.x, p.y); g.rotate(mood === 'noon' ? 0.02 : 0); g.scale(p.flip ? -p.s : p.s, p.s); g.drawImage(im['env/tree_' + mood], -tree.ax, -tree.ay, tree.w, tree.h); g.restore(); }
    // 9 room tint, then the lamp pool + night-light glow and its projected stars
    g.fillStyle = tint; g.fillRect(0, 0, W, H);
    if (lampOn > 0) {
      g.save(); g.globalCompositeOperation = 'lighter';
      for (const l of lps) { const lg = g.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r); lg.addColorStop(0, `rgba(255,214,150,${0.32 * lampOn})`); lg.addColorStop(1, 'rgba(255,214,150,0)'); g.fillStyle = lg; g.beginPath(); g.arc(l.x, l.y, l.r, 0, 7); g.fill(); }
      g.restore();
    }
    if (mood === 'night') {
      for (const n of nls) {
        const ng = g.createRadialGradient(n.x, n.y - n.h * 0.5, 0, n.x, n.y - n.h * 0.5, n.h * 1.6); ng.addColorStop(0, 'rgba(232,224,255,0.45)'); ng.addColorStop(1, 'rgba(232,224,255,0)');
        g.fillStyle = ng; g.beginPath(); g.arc(n.x, n.y - n.h * 0.5, n.h * 1.6, 0, 7); g.fill();
        const cx = n.x, cy = n.y - 3 * n.h, R = 0.35 * Math.min(W, H);
        for (let i = 0; i < 26; i++) { const a = i * 2.39996 + 0.3, rr = R * Math.sqrt((i + 0.5) / 26), s = 9 + (i % 3) * 4; g.globalAlpha = 0.45; g.drawImage(im['particles/star'], cx + Math.cos(a) * rr - s / 2, cy + Math.sin(a) * rr * 0.8 - s / 2, s, s); }
        g.globalAlpha = 1;
      }
    }
    // ---- placeholders ABOVE the tint: bubble, HUD, the wooden puzzle tray board, pieces on the rug, Lulu
    if (U) {
      const rr = (x, y, w, h, r, fill, st, lw = 4) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); if (st) { g.lineWidth = lw; g.strokeStyle = st; g.stroke(); } };
      rr(U.bubble.x, U.bubble.y, U.bubble.w, U.bubble.h, 26, 'rgba(255,255,255,0.93)');
      rr(U.hud.x + 8, U.hud.y + 14, U.hud.w - 24, U.hud.h - 30, 20, 'rgba(255,255,255,0.9)');
      const b = U.board, F = U.frame || 22;
      g.save(); g.shadowColor = 'rgba(70,50,30,0.25)'; g.shadowBlur = 18; g.shadowOffsetY = 8; rr(b.x - F, b.y - F, b.w + 2 * F, b.h + 2 * F, 26 + F, '#E2C08F'); g.restore();
      rr(b.x - F, b.y - F, b.w + 2 * F, b.h + 2 * F, 26 + F, '#E2C08F', '#A9804F', 4);
      rr(b.x, b.y, b.w, b.h, 26, '#FBF5E8', '#A9804F', 3);
      const slots = [[0.22, 0.42], [0.55, 0.58], [0.82, 0.36]], it = U.item;
      slots.forEach(([u, v], i) => {
        const x = b.x + u * b.w, y = b.y + v * b.h, s = it;
        g.beginPath(); g.roundRect(x - s / 2, y - s / 2, s, s, 22);
        if (i === 1) { g.fillStyle = cols[3]; g.fill(); g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,0.25)'; g.stroke(); }
        else { g.fillStyle = 'rgba(90,58,30,0.34)'; g.fill(); g.setLineDash([10, 8]); g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,0.55)'; g.stroke(); g.setLineDash([]); }
      });
      for (const row of (U.tray.rows || [])) {
        const n = Math.max(2, Math.floor((row.x1 - row.x0) / (it * 1.35)));
        for (let i = 0; i < n; i++) {
          const x = row.x0 + it * 0.7 + i * it * 1.35, y = row.line;
          g.fillStyle = 'rgba(110,80,50,0.18)'; g.beginPath(); g.ellipse(x, y + 4, it * 0.42, it * 0.07, 0, 0, 7); g.fill();
          g.beginPath(); g.roundRect(x - it * 0.45, y - it * 0.95, it * 0.9, it * 0.9, 18); g.fillStyle = cols[i % 4]; g.fill(); g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,0.28)'; g.stroke();
        }
        // the toy chest at the right end
        const cx = row.x1 + it * 0.1; g.fillStyle = '#A9BFD6'; g.strokeStyle = '#6F86A0'; g.lineWidth = 3; g.beginPath(); g.roundRect(cx, row.line - it * 0.75, it * 0.95, it * 0.75, 8); g.fill(); g.stroke();
      }
      const P = U.lulu; g.lineWidth = 5; g.strokeStyle = '#7A5636';
      g.fillStyle = '#D2A577'; g.beginPath(); g.ellipse(P.x, P.y - P.h * 0.25, P.h * 0.26, P.h * 0.24, 0, 0, 7); g.fill(); g.stroke();
      g.beginPath(); g.arc(P.x + P.h * 0.04, P.y - P.h * 0.66, P.h * 0.27, 0, 7); g.fill(); g.stroke();
      for (const dx of [-0.18, 0.26]) { g.beginPath(); g.arc(P.x + dx * P.h, P.y - P.h * 0.9, P.h * 0.08, 0, 7); g.fill(); g.stroke(); }
      g.fillStyle = '#F5E6CC'; g.beginPath(); g.ellipse(P.x + P.h * 0.06, P.y - P.h * 0.6, P.h * 0.12, P.h * 0.09, 0, 0, 7); g.fill();
    }
    // a few mood particles
    const pk = { morning: ['mote', 'mote'], noon: ['sparkle', 'mote'], sunset: ['mote', 'mote'], night: ['star', 'dot'] }[mood];
    for (let i = 0; i < 14; i++) { const p = im['particles/' + pk[i % 2]], s = 16 + (i % 4) * 5, x = (i * 0.618 % 1) * W, y = ((i * 0.37 + 0.05) % 1) * H; g.globalAlpha = 0.8; g.drawImage(p, x, y, s, s); }
    g.globalAlpha = 1;
    return c.toDataURL('image/png');
  })();
}

function pageSeams({ src, list }) {
  const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => { throw new Error('bad image ' + s.slice(0, 60)); }; i.src = s; });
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
      // mirrored join: column w−1 against itself mirrored is trivially equal; check the plain repeat (above) and that the
      // edge columns 0 and w−1 are alike (a mirrored neighbour then continues smoothly)
      const edge = col(0, w - 1);
      scores.push(`${n.padEnd(22)} seam=${seam.toFixed(2)} edge0vs1199=${edge.toFixed(2)} interiorAvg=${avg.toFixed(2)} ${seam <= Math.max(1.5, avg * 3) ? 'OK' : 'CHECK'}`);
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
  const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => { throw new Error('bad image ' + s.slice(0, 60)); }; i.src = s; });
  return (async () => {
    const c = document.createElement('canvas'); c.width = parts.length * 112 + 40; c.height = 1460; const g = c.getContext('2d');
    g.fillStyle = '#F6EBDC'; g.fillRect(0, 0, c.width, 120); g.fillStyle = '#5E5F86'; g.fillRect(0, 120, c.width, 120); g.fillStyle = '#F4EADB'; g.fillRect(0, 240, c.width, 120); g.fillStyle = '#E9E2D6'; g.fillRect(0, 360, c.width, 1100);
    let x = 20;
    for (const p of parts) { const im = await load(src['particles/' + p]); for (const y0 of [0, 120, 240]) g.drawImage(im, x, y0 + 12, 96, 96); x += 112; }
    x = 20; let y0 = 400; for (const e of extras) {
      const im = await load(src[e]); const w = e.includes('cloud') ? 300 : e.includes('tree') ? 260 : e.includes('nightlight') ? 160 : 200, h = e.includes('cloud') ? 140 : e.includes('tree') ? 420 : 200;
      const k = Math.min(300 / h, 330 / w); if (x + w * k > c.width) { x = 20; y0 += 340; }
      if (e.includes('moon')) { g.fillStyle = '#26305E'; g.fillRect(x, y0, w * k, h * k); }
      if (e.includes('sun') || e.includes('cloud')) { g.fillStyle = '#79C3EE'; g.fillRect(x, y0, w * k, h * k); }
      g.drawImage(im, x, y0, w * k, h * k); x += w * k + 16;
    }
    return c.toDataURL('image/png');
  })();
}

(async () => {
  fs.mkdirSync(ART, { recursive: true });
  for (const f of fs.readdirSync(ART)) if (/^env_.*_(sunny|breezy|rain|rainbow)\.png$/.test(f)) fs.unlinkSync(path.join(ART, f));
  const b = await chromium.launch(); const pg = await b.newPage();
  await pg.setContent('<html><body style="margin:0"></body></html>');
  const save = (url, file) => fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  const only = process.argv[2];
  for (const [W, H] of VPS) for (const m of MOODS) {
    const vp = `${W}x${H}`; if (only && !`${vp}_${m}`.includes(only)) continue;
    const U = uiLayout(W, H), L = envLayout(W, H, null, U);
    save(await pg.evaluate(pageScene, { mood: m, W, H, L, U, src: SRC, sky: ENV.SKY[m], wall: ENV.WALL[m], sea: ENV.SEA[m], sandBottom: ENV.SAND_BOTTOM[m], tint: ENV.TINT[m], lampOn: ENV.LAMP_ON[m], cols: PIECES[m], tree: ENV.PALM, mills: windmills(L, W), nls: nightlights(L, W), lps: lamps(L, W) }), path.join(ART, `env_${vp}_${m}.png`));
    if (m === 'morning') console.log(vp, JSON.stringify({ shoreY: L.shoreY, kf: +L.far.k.toFixed(3), km: +L.mid.k.toFixed(3), kg: +L.ground.k.toFixed(2), far: { x0: L.far.x0, y: L.far.y }, sea: L.sea, midY: Math.round(L.mid.y), groundY: Math.round(L.ground.y), fillY: Math.round(L.ground.fillY), window: L.window, sun: L.sun, moon: L.moon, trees: L.trees, windmills: windmills(L, W).map(w => ({ x: Math.round(w.x), y: Math.round(w.y), size: Math.round(w.size) })) }));
  }
  if (!only || only === 'sheet') save(await pg.evaluate(pageParticles, { src: SRC, parts: PARTS, extras: ['env/sun', 'env/moon', 'env/windmill_wheel', 'env/nightlight', 'env/cloud_a', 'env/cloud_b', ...MOODS.map(m => 'env/tree_' + m)] }), path.join(ART, 'env_particles.png'));
  if (!only || only === 'seams') {
    const list = MOODS.flatMap(s => [['env/far_' + s, 1200, 720, 480, ENV.SKY[s][0][1]], ['env/mid_' + s, 1200, 300, 150, ENV.WALL[s]], ['env/ground_' + s, 1200, 260, 40, '#888888']]);
    const sm = await pg.evaluate(pageSeams, { src: SRC, list }); save(sm.url, path.join(ART, 'env_seams.png')); console.log(sm.scores.join('\n'));
  }
  await b.close(); console.log('wrote', ART);
})().catch(e => { console.error(e); process.exit(1); });
