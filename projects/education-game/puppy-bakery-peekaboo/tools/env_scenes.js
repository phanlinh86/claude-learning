// Pudi's Peekaboo Bakery: BAKERY KITCHEN environment RECIPE + preview scenes + seam test (Playwright + canvas).
// Run after tools/art_env.js:   node tools/env_scenes.js [filter]      (filter e.g. "night", "720x1556", "seams", "sheet")
// Writes docs/art/env_<view>_<mood>.png (views 1556x720, 1180x820, 960x720, 852x393, 720x1556, 820x1180 as CSS sizes →
// logical, short side 720), docs/art/env_seams.png, docs/art/env_particles.png. Asserts that render.js envLayout() returns
// exactly what this file's copy returns (the tables must stay mirrored) and that the sun / moon sit in a visible pane.
//
// ================================== RECIPE (render.js copies this verbatim; all numbers are logical px) ===========
//   * MOODS morning | noon | sunset | night (weather 0..3 = chapters 1..4).
//   * E = envLayout(W, H, ins)   (ins = safe-area insets {top,left,right,bottom}, may be omitted); kp = 1 | 1.15 | 1.36 (tall)
//       front counter: lip  E.ground.lip = H − ins.bottom − LIP_UP (8 landscape, 10 portrait);
//                      back edge E.campY = lip − (GROUND_LIP − GROUND_LINE) × kp  (= 120 × kp above the lip)
//       far  (k 0.85 landscape | 1.15 portrait | 1.5 tall): bottom = campY + 24·k (under the counter); x: landscape the tile centre (between the windows) at W/2,
//            portrait a window centred at W/2.  mid (k 0.62·kp): worktop MID_WL 250 lands 30·k above campY.
//       ground (k = kp): its back edge GROUND_LINE 30 on campY, lip 150 on E.ground.lip; GROUND_BOTTOM fill below fillY.
//       E.panes[] = the window glass on screen {cx, r, spring, top, bot, full}; E.skyY0/skyY1 = highest pane top / lowest bottom.
//       E.sun[m] / E.moon: snapped into the nearest FULLY visible pane (SUN[m].x wanted, .y fraction of the pane height, .dx
//            offset in half-widths off the centre mullion; hi = avoid the speech bubble in landscape); size ≤ 0.95 × r.
//       E.sea = {y0: skyY1, y1: campY, shore: campY} kept only for old readers (no sea is drawn).
//   * DRAW ORDER: WALL[m] fill over the whole screen (gradient screen top → far.y) → clip to E.panes (arch = rect below the spring
//       line + half circle of radius r) → SKY[m] gradient skyY0 → skyY1, stars, sun / moon, clouds (tinted CLOUDS[m]) → unclip →
//       far → mid → ground (+ GROUND_BOTTOM) → the weather tint.
// =================================================================================================================
'use strict';
const fs = require('fs');
const path = require('path');

// ---------------------------------------------------- verbatim copy of the render.js header tables + envLayout()
const MOODS = ['morning', 'noon', 'sunset', 'night'];
// tools/env_scenes.js RECIPE tables (bakery kitchen; DESIGN §0.7). SKY = inside the window panes (pane top → pane bottom)
const SKY = { morning: [[0, '#F4C3CF'], [0.55, '#FBDCD6'], [1, '#FFEEDC']], noon: [[0, '#86C7EE'], [0.6, '#BFE3F7'], [1, '#E4F5FC']],
  sunset: [[0, '#B98AC0'], [0.5, '#F2A992'], [1, '#FFD7A6']], night: [[0, '#18204A'], [0.6, '#2B3568'], [1, '#3D4A86']] };
// the plaster wall behind / above the far tile: [screen top, the far tile's plaster colour (reached at the far tile top)]
const WALL = { morning: ['#E5D1B9', '#F1E0CA'], noon: ['#E4D2B8', '#F1E2CB'], sunset: ['#E5CCAD', '#F1DABD'], night: ['#C5B39B', '#D0C0AA'] };
const GROUND_BOTTOM = { morning: '#EEE0CA', noon: '#EEE2CB', sunset: '#EEDABD', night: '#CEC0AA' };
// window glass in far-tile coords (2 per 1200 tile): centre x, half width r (= arch radius), arch spring line, bottom
const PANES = [{ cx: 300, r: 146, spring: 246, bot: 478 }, { cx: 900, r: 146, spring: 246, bot: 478 }];
// far: scale per orientation, its bottom overlaps the counter by FAR_DROP tile px; mid: worktop MID_WL sits MID_UP tile px above the
// counter's back edge; ground: back edge GROUND_LINE, front lip GROUND_LIP (tile px), the lip lands LIP_UP px above the
// bottom safe edge. kp = 1 landscape, 1.15 portrait, 1.36 tall portrait (skill rule) scales every layer.
const ENV = { FAR: { landscape: 0.85, portrait: 1.15, tall: 1.5 }, MID: 0.62, FAR_DROP: 24, MID_WL: 250, MID_UP: 30, GROUND_LINE: 30, GROUND_LIP: 150,
  LIP_UP: { landscape: 8, portrait: 10, tall: 10 }, MOODS };
// sun / moon: wanted x (fraction of the safe width) → snapped to the nearest fully visible pane; y = fraction of the pane
// (top of the arch → pane bottom); size capped at 0.95 × the pane half-width. hi = high in the sky: avoid panes under the bubble.
// dx = offset from the pane centre in pane half-widths (keeps it off the centre mullion)
const SUN = { morning: { x: .2, y: .6, dx: -.45, size: 140, hi: 0 }, noon: { x: .62, y: .26, dx: .42, size: 150, hi: 1 },
  sunset: { x: .85, y: .66, dx: .4, size: 170, hi: 0 }, night: { x: .75, y: .26, dx: .42, size: 130, hi: 1 } };
const MOON = { x: .75, y: .26, dx: .42, size: 120, hi: 1 };
const STARS = { density: 1 / 1900, max: 260, r: [0.7, 2.1], twinkle: 0.35 };
const CLOUDS = { morning: { alpha: .85, tint: 'rgba(255,214,226,0.35)' }, noon: { alpha: .95, tint: null },
  sunset: { alpha: .85, tint: 'rgba(255,190,170,0.42)' }, night: { alpha: .3, tint: 'rgba(84,94,160,0.62)' } };
/* ---------- env recipe: copied verbatim from tools/env_scenes.js (pure) ---------- */
function envLayout(W, H, ins) {
  ins = ins || { top: 0, left: 0, right: 0, bottom: 0 };
  const portrait = H > W, tall = H / W > 1.6, ok = portrait ? (tall ? 'tall' : 'portrait') : 'landscape';
  const cw = W - ins.left - ins.right;
  const kp = portrait ? (tall ? 1.36 : 1.15) : 1;          // skill rule: background layers ×1.36 on tall portrait
  const kf = ENV.FAR[ok], km = ENV.MID * kp, kg = kp;   // far: its own scale per orientation (portrait: one big window)
  // the front counter: its lip just above the bottom safe edge; its back edge (campY) (LIP − LINE) × kg higher
  const lip = Math.round(H - ins.bottom - ENV.LIP_UP[ok]);
  const campY = Math.round(lip - (ENV.GROUND_LIP - ENV.GROUND_LINE) * kg);
  const far = { k: kf, w: 1200 * kf, h: 720 * kf, x0: Math.round(W / 2 - (portrait ? 300 : 600) * kf), y: Math.round(campY + ENV.FAR_DROP * kf - 720 * kf) };   // portrait: one window centred
  const mid = { k: km, w: 1200 * km, h: 300 * km, x0: Math.round(W / 2 - 600 * km), y: Math.round(campY - (ENV.MID_UP + ENV.MID_WL) * km) };
  mid.wl = Math.round(mid.y + ENV.MID_WL * km);
  const ground = { k: kg, w: 1200 * kg, h: 260 * kg, x0: Math.round(W / 2 - 600 * kg), y: campY - ENV.GROUND_LINE * kg, lip };
  ground.fillY = ground.y + 258 * kg;
  // the window panes on screen (every far tile that shows); full = not cut by a screen / safe-area side
  const panes = [];
  for (const tx of tileXs(far.x0, far.w, W)) for (const p of PANES) {
    const cx = tx + p.cx * kf, r = p.r * kf, spring = far.y + p.spring * kf, bot = far.y + p.bot * kf;
    if (cx + r <= 0 || cx - r >= W) continue;
    panes.push({ cx, r, spring, top: spring - r, bot, full: cx - r >= ins.left - 2 && cx + r <= W - ins.right + 2 });
  }
  const skyY0 = panes.length ? Math.min(...panes.map(p => p.top)) : far.y, skyY1 = panes.length ? Math.max(...panes.map(p => p.bot)) : far.y;
  // sun / moon snapped into the nearest fully visible pane (high ones avoid the speech bubble in landscape)
  const bx = ins.left + 24 + Math.min(560, W - ins.right - 200 - ins.left - 24);
  const pick = s => {
    const want = ins.left + s.x * cw; let best = null, bd = Infinity;
    for (const p of panes) {
      const d = Math.abs(p.cx - want) + (p.full ? 0 : 1e5) + (s.hi && !portrait && p.cx - p.r < bx ? 5e4 : 0);
      if (d < bd) { bd = d; best = p; }
    }
    if (!best) return { x: ins.left + s.x * cw, y: far.y + 300 * kf, size: s.size, pane: -1 };
    return { x: best.cx + s.dx * best.r, y: best.top + s.y * (best.bot - best.top), size: Math.min(s.size, 0.95 * best.r), pane: panes.indexOf(best) };
  };
  const sun = {};
  for (const m of ENV.MOODS) sun[m] = pick(SUN[m]);
  const moon = pick(MOON);
  const stars = { y0: skyY0, y1: skyY1, n: Math.min(STARS.max, Math.round(W * skyY1 * STARS.density)) };
  const clouds = { y0: skyY0 + 40 * kf, y1: skyY0 + 170 * kf, s: 0.5 * kp };
  const sea = { y0: skyY1, y1: campY, shore: campY };      // no sea: kept for old readers (done-scene rainbow, weather bands)
  return { portrait, tall, campY, streetY: campY, sandY: campY, kp, far, mid, ground, panes, wallTop: far.y, skyY0, skyY1, sea, lake: sea,
    hillTop: skyY0, sun, moon, stars, clouds, clock: [], volcano: [], starsY1: skyY1 };
}
function tileXs(x0, tw, W) { const out = []; let x = x0 - Math.ceil((x0 + 0.01) / tw) * tw; for (; x < W; x += tw) out.push(x); return out; }

const RECIPE = {
  MOODS, SKY, WALL, GROUND_BOTTOM, PANES, ENV, SUN, MOON, STARS, CLOUDS,
  TILES: { far: [1200, 720], mid: [1200, 300, ENV.MID_WL], ground: [1200, 260, ENV.GROUND_LINE, ENV.GROUND_LIP] }, // [w, h, anchor lines]
  envLayout, tileXs,
};
module.exports = { RECIPE, envLayout, tileXs };
if (require.main !== module) return;

// ----------------------------------------------------------------------------------------------------- checks
const ENVART = require('./art_env.js');
for (const m of MOODS) {   // the art generator and the tables agree
  if (JSON.stringify(ENVART.SKY[m]) !== JSON.stringify(SKY[m]) || JSON.stringify(ENVART.WALL[m]) !== JSON.stringify(WALL[m]) || ENVART.GROUND_BOTTOM[m] !== GROUND_BOTTOM[m]) { console.error('art_env.js tables differ from the RECIPE for', m); process.exit(1); }
}
const ROOT = path.join(__dirname, '..');
const { load } = require(path.join(ROOT, 'tests/unit/load.js'));
let PB = null;
try { PB = load(['rng.js', 'content.js', 'world.js', 'weather.js', 'render.js']); } catch (e) { console.warn('could not load game modules (' + e.message + '): no mirror check, fallback layout'); }
// the tables must stay mirrored: render.js envLayout == this copy
const VIEWS = [   // [name, css w, css h, css insets] → logical (short side 720)
  ['1556x720', 1556, 720, null], ['1180x820', 1180, 820, null], ['960x720', 960, 720, null],
  ['852x393', 852, 393, { top: 0, bottom: 21, left: 47, right: 47 }], ['720x1556', 720, 1556, { top: 47, bottom: 34, left: 0, right: 0 }], ['820x1180', 820, 1180, { top: 24, bottom: 20, left: 0, right: 0 }],
];
function logical(w, h, ins) {
  const portrait = h > w, s = 720 / Math.min(w, h), L = Math.max(960, Math.min(1600, Math.round(720 * Math.max(w, h) / Math.min(w, h))));
  const W = portrait ? 720 : L, H = portrait ? L : 720, k = portrait ? W / w : H / h;
  const I = ins ? { top: ins.top * k, bottom: ins.bottom * k, left: ins.left * k, right: ins.right * k } : { top: 0, bottom: 0, left: 0, right: 0 };
  return { W, H, ins: I, s };
}
if (PB && PB.Renderer && PB.Renderer.envLayout) {
  for (const [, w, h, ins] of VIEWS) for (const i2 of [null, ins, { top: 47, bottom: 34, left: 0, right: 0 }]) {
    const { W, H, ins: I } = logical(w, h, i2);
    if (JSON.stringify(PB.Renderer.envLayout(W, H, I)) !== JSON.stringify(envLayout(W, H, I))) { console.error('render.js envLayout differs from tools/env_scenes.js at', W, H, I); process.exit(1); }
    const E = envLayout(W, H, I);   // invariants: the sun / moon sit inside a fully visible pane; the wall covers above the far tile
    for (const m of MOODS) { const s = E.sun[m], p = E.panes[s.pane]; if (!p || !p.full || Math.abs(s.x - p.cx) > p.r || s.y < p.top || s.y > p.bot) { console.error('sun not in a pane', W, H, m); process.exit(1); } }
    if (!E.panes[E.moon.pane] || !E.panes[E.moon.pane].full) { console.error('moon not in a pane', W, H); process.exit(1); }
  }
}

// ----------------------------------------------------------------------------------------------------- previews
const { chromium } = require('playwright');
const A = path.join(ROOT, 'game/assets/default');
const ART = path.join(ROOT, 'docs/art');
const PARTS = ['dust', 'mote', 'mist', 'sparkle', 'star', 'firefly', 'confetti_a', 'confetti_b', 'dot', 'note', 'glint', 'drift', 'flake', 'drop', 'splash', 'ember', 'leaf', 'butterfly'];
const NAMES = ['env/sun', 'env/moon', 'env/cloud_a', 'env/cloud_b', 'env/rainbow', ...MOODS.flatMap(s => ['far', 'mid', 'ground'].map(l => `env/${l}_${s}`)), ...PARTS.map(p => 'particles/' + p)];
const SRC = {}; for (const n of NAMES) SRC[n] = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n + '.svg')).toString('base64');
const COLS = { morning: ['#E84A4A', '#3C8DE8', '#FFD23F', '#4CC26B', '#8E44AD'], noon: ['#3C8DE8', '#FF9A2E', '#FF8FC0', '#4CC26B', '#E84A4A'],
  sunset: ['#FFD23F', '#3C8DE8', '#E84A4A', '#8E44AD', '#4CC26B'], night: ['#4CC26B', '#E84A4A', '#3C8DE8', '#FF9A2E', '#FFD23F'] };

/** the real world.js layout for a 4-pot round (pads, Pudi, bell, bubble, HUD, cupcake shelf), or a rough stand-in */
function uiLayout(W, H, ins) {
  try {
    const L = PB.World.computeLayout(W, H, ins, {}, 4, null, 4, 1, false), pads = PB.World.padsFor(L, 4, {}, 7);
    return { real: true, pads, item: L.item, cush: L.cushion, pudi: L.pudi, cymbal: L.cymbal, bubble: L.bubble, garland: L.garland, groundY: L.groundY };
  } catch (e) {
    const portrait = H > W, gy = H - ins.bottom - (portrait ? 26 : 14), item = 112;
    const pads = portrait ? [[.25, .45], [.72, .42], [.3, .6], [.7, .62]].map(([x, y]) => ({ x: W * x, y: H * y })) : [0.32, 0.5, 0.68, 0.86].map((x, i) => ({ x: W * x, y: 330 + (i % 2) * 60 }));
    return { real: false, pads, item, cush: { w: 1.3 * item }, pudi: { x: ins.left + (portrait ? 104 : 118), y: gy - 4, h: portrait ? 230 : 230 }, cymbal: { x: portrait ? W - 120 : ins.left + 298, y: gy - 6 },
      bubble: portrait ? { x: 24, y: ins.top + 110, w: W - 48, h: 124 } : { x: ins.left + 24, y: 18, w: Math.min(560, W - 224 - ins.left), h: 134 }, garland: { x0: 60, x1: W - 60, y: portrait ? ins.top + 318 : 198 }, groundY: gy };
  }
}

function pageScene({ mood, W, H, E, U, src, R, cols, cloud }) {
  const load = s => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error('bad image ' + s.slice(0, 60))); i.src = s; });
  const tileXs = (x0, tw, W) => { const out = []; let x = x0 - Math.ceil((x0 + 0.01) / tw) * tw; for (; x < W; x += tw) out.push(x); return out; };
  return (async () => {
    const im = {}; for (const k of Object.keys(src)) im[k] = await load(src[k]);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    // 1. wall
    const wc = R.WALL[mood];
    if (E.far.y > 24) { const gr = g.createLinearGradient(0, 0, 0, E.far.y); gr.addColorStop(0, wc[0]); gr.addColorStop(1, wc[1]); g.fillStyle = gr; } else g.fillStyle = wc[1];
    g.fillRect(0, 0, W, H);
    // 2. through the windows
    g.save(); g.beginPath();
    for (const p of E.panes) { g.moveTo(p.cx - p.r, p.bot); g.lineTo(p.cx - p.r, p.spring); g.arc(p.cx, p.spring, p.r, Math.PI, 0); g.lineTo(p.cx + p.r, p.bot); g.closePath(); }
    g.clip();
    const gr = g.createLinearGradient(0, E.skyY0, 0, E.skyY1); for (const [o, col] of R.SKY[mood]) gr.addColorStop(o, col);
    g.fillStyle = gr; g.fillRect(0, E.skyY0 - 2, W, E.skyY1 - E.skyY0 + 4);
    let seed = 12345; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    if (mood === 'night') {
      g.fillStyle = '#FFF8E6';
      for (let i = 0; i < E.stars.n; i++) { const x = rnd() * W, y = rnd() * E.stars.y1, r = 0.7 + 1.4 * rnd() * rnd(); g.globalAlpha = 0.6 + 0.4 * rnd(); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
      g.globalAlpha = 1; const m = E.moon; g.drawImage(im['env/moon'], m.x - m.size / 2, m.y - m.size / 2, m.size, m.size);
    } else {
      const sn = E.sun[mood], warm = mood === 'sunset' ? '255,196,140' : mood === 'morning' ? '255,226,190' : '255,248,220';
      const glow = g.createRadialGradient(sn.x, sn.y, sn.size * 0.2, sn.x, sn.y, sn.size * 1.3);
      glow.addColorStop(0, `rgba(${warm},0.45)`); glow.addColorStop(1, `rgba(${warm},0)`);
      g.fillStyle = glow; g.beginPath(); g.arc(sn.x, sn.y, sn.size * 1.3, 0, 7); g.fill();
      g.drawImage(im['env/sun'], sn.x - sn.size / 2, sn.y - sn.size / 2, sn.size, sn.size);
    }
    for (let i = 0; i < 5; i++) {   // a few clouds (weather owns the real ones), tinted like render._cloud
      const ci = im[i % 2 ? 'env/cloud_b' : 'env/cloud_a'], s = E.clouds.s * (0.8 + 0.4 * rnd()), x = (i + 0.2 + rnd() * 0.6) * W / 5, y = E.clouds.y0 + rnd() * (E.clouds.y1 - E.clouds.y0);
      const w = 300 * s, h = 140 * s, off = document.createElement('canvas'); off.width = Math.ceil(w); off.height = Math.ceil(h); const o2 = off.getContext('2d');
      o2.drawImage(ci, 0, 0, w, h); if (cloud.tint) { o2.globalCompositeOperation = 'source-atop'; o2.fillStyle = cloud.tint; o2.fillRect(0, 0, w, h); }
      g.globalAlpha = cloud.alpha; g.drawImage(off, x - w / 2, y - h / 2); g.globalAlpha = 1;
    }
    g.restore();
    // 3. layers
    const lay = (name, Ly) => { for (const x of tileXs(Ly.x0, Ly.w, W)) g.drawImage(im[name], x, Ly.y, Ly.w + 0.5, Ly.h); };
    lay('env/far_' + mood, E.far); lay('env/mid_' + mood, E.mid); lay('env/ground_' + mood, E.ground);
    if (E.ground.fillY < H) { g.fillStyle = R.GROUND_BOTTOM[mood]; g.fillRect(0, E.ground.fillY - 1, W, H - E.ground.fillY + 1); }
    // ---- placeholders: bubble, HUD, cupcake shelf, pots (neutral) + peekers (answer colours), Pudi (grey blob), bell
    const rr = (x, y, w, h, r, fill) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); };
    rr(U.bubble.x, U.bubble.y, U.bubble.w, U.bubble.h, 26, 'rgba(255,255,255,0.93)');
    rr(W - 160, 16, 144, 64, 20, 'rgba(255,255,255,0.9)');
    const G = U.garland, by = G.y + 26;
    rr(G.x0, by, G.x1 - G.x0, 18, 4, '#B88A5E'); g.fillStyle = '#FFF6E6'; for (let x = G.x0; x < G.x1; x += 16) { g.beginPath(); g.arc(x + 8, by + 18, 8, 0, Math.PI); g.fill(); }
    for (let i = 0; i < 6; i++) { const x = G.x0 + (G.x1 - G.x0) * (i + 0.5) / 6; rr(x - 18, by - 26, 36, 26, 4, '#F6EBD3'); g.fillStyle = i < 2 ? cols[i] : '#E9C29A'; g.beginPath(); g.ellipse(x, by - 30, 22, 14, 0, 0, 7); g.fill(); }
    U.pads.forEach((pd, i) => {
      const w = U.cush.w || 1.3 * U.item, ry = 0.11 * w, s = U.item, col = cols[i % cols.length];
      // shelf + pot back + peeker + pot front (neutral)
      rr(pd.x - 0.6 * w, pd.y + 0.62 * w, 1.2 * w, 16, 3, '#B88A5E');
      g.fillStyle = '#3A2E26'; g.beginPath(); g.ellipse(pd.x, pd.y, w / 2, ry, 0, 0, 7); g.fill();
      g.fillStyle = col; g.beginPath(); g.ellipse(pd.x, pd.y - 0.36 * s, 0.46 * s, 0.44 * s, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(40,20,20,0.35)'; g.lineWidth = 4; g.stroke();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(pd.x - 0.15 * s, pd.y - 0.42 * s, 0.08 * s, 0, 7); g.arc(pd.x + 0.15 * s, pd.y - 0.42 * s, 0.08 * s, 0, 7); g.fill();
      g.fillStyle = ['#F4ECDD', '#E3E9EE', '#E6D3B0', '#E9DCC8'][i % 4]; g.beginPath(); g.moveTo(pd.x - w / 2, pd.y); g.quadraticCurveTo(pd.x - w / 2, pd.y + 0.62 * w, pd.x, pd.y + 0.62 * w); g.quadraticCurveTo(pd.x + w / 2, pd.y + 0.62 * w, pd.x + w / 2, pd.y); g.ellipse(pd.x, pd.y, w / 2, ry, 0, 0, Math.PI); g.fill();
      g.strokeStyle = '#A8957A'; g.lineWidth = 3; g.stroke();
    });
    const Cy = U.cymbal; rr(Cy.x - 40, Cy.y - 40, 80, 40, 6, '#8E5F3A'); g.fillStyle = '#D8B26A'; g.beginPath(); g.ellipse(Cy.x, Cy.y - 40, 36, 30, 0, Math.PI, 0); g.fill(); g.strokeStyle = '#9C7838'; g.lineWidth = 3; g.stroke();
    const Pd = U.pudi; g.fillStyle = '#BDB7C9'; g.strokeStyle = '#5F5A70'; g.lineWidth = 5;
    g.beginPath(); g.ellipse(Pd.x, Pd.y - Pd.h * 0.3, Pd.h * 0.26, Pd.h * 0.3, 0, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.arc(Pd.x + 10, Pd.y - Pd.h * 0.72, Pd.h * 0.2, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#FFFFFF'; g.beginPath(); g.ellipse(Pd.x + 10, Pd.y - Pd.h * 0.95, Pd.h * 0.16, Pd.h * 0.1, 0, 0, 7); g.fill(); g.stroke();
    // the counter edges + world groundY (debug lines on the right)
    g.lineWidth = 2; g.setLineDash([6, 6]);
    for (const [y, col] of [[E.campY, '#C0392B'], [E.ground.lip, '#2471A3'], [U.groundY, '#1E8449']]) { g.strokeStyle = col; g.beginPath(); g.moveTo(W - 60, y); g.lineTo(W, y); g.stroke(); }
    g.setLineDash([]);
    // a few mood particles
    const pk = { morning: ['mote', 'dust'], noon: ['mist', 'mote'], sunset: ['mote', 'sparkle'], night: ['mote', 'firefly'] }[mood];
    for (let i = 0; i < 14; i++) { const name = pk[i % 2], s = 18 + (i % 4) * 5, x = (i * 0.618 % 1) * W, y = ((i * 0.37 + 0.05) % 1) * H * 0.8; name === 'mist' ? g.drawImage(im['particles/mist'], x - s, y - s / 2, 2 * s, s) : g.drawImage(im['particles/' + name], x - s / 2, y - s / 2, s, s); }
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
      y += dh + 12;
    }
    return { url: out.toDataURL('image/png'), scores };
  })();
}

function pageParticles({ src, parts, extras }) {
  const load = s => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error('bad image ' + s.slice(0, 60))); i.src = s; });
  return (async () => {
    const c = document.createElement('canvas'); c.width = 110 * parts.length + 20; c.height = 600; const g = c.getContext('2d');
    g.fillStyle = '#F1E2CB'; g.fillRect(0, 0, c.width, 130); g.fillStyle = '#E4CBA5'; g.fillRect(0, 130, c.width, 130); g.fillStyle = '#2B3568'; g.fillRect(0, 260, c.width, 140);
    let x = 20;
    for (const p of parts) { const im = await load(src['particles/' + p]); for (const y0 of [0, 130, 260]) p === 'mist' ? g.drawImage(im, x - 20, y0 + 25, 128, 64) : g.drawImage(im, x, y0 + 17, 88, 88); x += 110; }
    g.fillStyle = '#86C7EE'; g.fillRect(0, 400, c.width, 200);
    x = 20; for (const e of extras) { const im = await load(src[e]); const w = e.includes('cloud') ? 300 : e.includes('rainbow') ? 600 : 200, h = e.includes('cloud') ? 140 : e.includes('rainbow') ? 300 : 200; const k = (e.includes('rainbow') ? 340 : 160) / Math.max(w, h); g.drawImage(im, x, 410, w * k, h * k); x += w * k + 40; }
    return c.toDataURL('image/png');
  })();
}

(async () => {
  fs.mkdirSync(ART, { recursive: true });
  const b = await chromium.launch(); const pg = await b.newPage();
  await pg.setContent('<html><body style="margin:0"></body></html>');
  const save = (url, file) => fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  const only = process.argv[2];
  for (const [name, w, h, ins] of VIEWS) for (const m of MOODS) {
    if (only && !`${name}_${m}`.includes(only)) continue;
    const { W, H, ins: I } = logical(w, h, ins), E = envLayout(W, H, I), U = uiLayout(W, H, I);
    save(await pg.evaluate(pageScene, { mood: m, W, H, E, U, src: SRC, R: { SKY, WALL, GROUND_BOTTOM }, cols: COLS[m], cloud: CLOUDS[m] }), path.join(ART, `env_${name}_${m}.png`));
    if (m === 'morning') console.log(name, `${W}x${H}`, JSON.stringify({ campY: E.campY, lip: E.ground.lip, worldGroundY: U.groundY, realLayout: U.real, farY: E.far.y, midWL: E.mid.wl, panes: E.panes.length, kf: +E.far.k.toFixed(3) }));
  }
  if (!only || only === 'sheet') save(await pg.evaluate(pageParticles, { src: SRC, parts: PARTS, extras: ['env/sun', 'env/moon', 'env/cloud_a', 'env/cloud_b', 'env/rainbow'] }), path.join(ART, 'env_particles.png'));
  if (!only || only === 'seams') {
    const list = MOODS.flatMap(s => [['env/far_' + s, 1200, 720, 300, '#FF00FF'], ['env/mid_' + s, 1200, 300, 120, WALL[s][1]], ['env/ground_' + s, 1200, 260, 60, WALL[s][1]]]);
    const sm = await pg.evaluate(pageSeams, { src: SRC, list }); save(sm.url, path.join(ART, 'env_seams.png')); console.log(sm.scores.join('\n'));
  }
  await b.close(); console.log('wrote', ART);
})().catch(e => { console.error(e); process.exit(1); });
