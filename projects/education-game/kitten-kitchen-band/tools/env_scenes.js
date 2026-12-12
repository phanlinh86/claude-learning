// Miu's Kitchen Band: BAKERY KITCHEN environment RECIPE + preview scenes + seam test (Playwright + canvas).
// Run after tools/art_env.js:   node tools/env_scenes.js [filter]      (filter e.g. "rain", "720x1556", "seams", "sheet")
// Writes tests/out/env/env_<view>_<mood>.png (views 1556x720, 1180x820, 960x720, 852x393, 1600x720, 720x1556, 820x1180 as CSS sizes →
// logical, short side 720; placeholder pots / Miu from the real world layout), tests/out/env/env_seams.png, env_particles.png
// (copy the ones worth keeping to docs/art/). Asserts that render.js envLayout() returns exactly what this file's copy returns
// (the tables must stay mirrored) and that the sun sits in a fully visible pane. The K.3 invariant: node tools/check_kitchen.js.
//
// ================================== RECIPE (render.js copies this verbatim; all numbers are logical px) ===========
//   * MOODS sunny | breezy | rain | rainbow (weather 0..3 = chapters 1..4). The weather is OUTSIDE: drawn only in the panes.
//   * E = envLayout(W, H, ins)   (ins = safe-area insets {top,left,right,bottom}, may be omitted); kp = 1 | 1.15 | 1.36 (tall)
//       front counter: lip  E.ground.lip = H − ins.bottom − LIP_UP (8 landscape, 10 portrait);
//                      back edge E.campY = E.counter.top = lip − TOP (90 landscape | 138 portrait | 163 tall); ground tile k = TOP / 120
//       far  (k 0.85 landscape | 1.15 portrait | 1.5 tall): bottom = campY + 24·k (under the counter); x: landscape the tile centre
//            (between the windows) at W/2, portrait a window centred at W/2.  mid (k 0.62·kp): worktop MID_WL 250 lands 30·k above campY;
//            E.sinks[] = the sink(s) on screen {x, y = the sink rim} (soap bubbles rise from there).
//       ground: its back edge GROUND_LINE 30 on campY, lip 150 on E.ground.lip; GROUND_BOTTOM fill below fillY.
//       E.panes[] = the window glass on screen {cx, r, spring, top, bot, side, full}; E.skyY0/skyY1 = highest pane top / lowest bottom.
//       E.sun[m]: snapped into the nearest FULLY visible pane (SUN[m].x wanted, .y fraction of the pane height, .dx offset in
//            half-widths away from the curtain side; hi = avoid the speech bubble in landscape); size ≤ 0.95 × r.
//       E.rainbow {x, y, w, h}: the rainbow.svg box behind the glass (between two panes in landscape, one pane in portrait).
//       E.clouds {y0, y1, s}: the cloud band (inside the top of the panes); E.sea kept for old readers {y0: skyY1, y1/shore: campY}.
//   * draw order (render.js _backdrop): WALL fill → clip to the panes (each: a rect from the bottom up to the spring line + half
//       circle of radius r) → sky (weather skyTop/Mid/Bottom or SKY[m]) → sun → clouds (tinted CLOUDS[m]) → rainbow → weather tint →
//       pane particles (p.pane: raindrops, drips) → unclip → far → mid → ground (+ GROUND_BOTTOM) → ½ the weather tint.
// =================================================================================================================
'use strict';
const fs = require('fs');
const path = require('path');

// ---------------------------------------------------- verbatim copy of the render.js header tables + envLayout()
const MOODS = ['sunny', 'breezy', 'rain', 'rainbow'];
// tools/env_scenes.js RECIPE tables (bakery kitchen; DESIGN §K.3). SKY = inside the window panes (pane top → pane bottom; the
// weather's ambient skyTop / skyMid / skyBottom win when present — the same colours, crossfaded)
const SKY = { sunny: [[0, '#8FD3F5'], [0.45, '#B9E5F9'], [1, '#E6F7FF']], breezy: [[0, '#A9C9E6'], [0.45, '#C9DDF0'], [1, '#EAF2FA']],
  rain: [[0, '#8C9DB4'], [0.45, '#AAB8CA'], [1, '#C9D4E2']], rainbow: [[0, '#9FD8F2'], [0.45, '#C8EAF8'], [1, '#F1FAFF']] };
// the plaster wall behind / above the far tile: [screen top, the far tile's plaster colour (reached at the far tile top)]
const WALL = { sunny: ['#E8D5B4', '#F5E5C5'], breezy: ['#E6D5B7', '#F3E5C7'], rain: ['#CFBDA0', '#DBCBAF'], rainbow: ['#E7D5B4', '#F4E5C5'] };
const GROUND_BOTTOM = { sunny: '#EFE3CB', breezy: '#EEE3CD', rain: '#D6C9B5', rainbow: '#EFE3CC' };
// window glass in far-tile coords (2 per 1200 tile): centre x, half width r (= arch radius), arch spring line, bottom; side = the
// curtain side (window 0 left, window 1 right) — the sun sits in the other half of the pane
const PANES = [{ cx: 300, r: 146, spring: 246, bot: 478, side: -1 }, { cx: 900, r: 146, spring: 246, bot: 478, side: 1 }];
// far: scale per orientation, its bottom overlaps the counter by FAR_DROP tile px; mid: worktop MID_WL sits MID_UP tile px above the
// counter's back edge, the sink at SINK_X; ground: back edge GROUND_LINE, front lip GROUND_LIP (tile px), the lip lands LIP_UP px
// above the bottom safe edge and the counter top is TOP px deep on screen (landscape shallow: the shelves come down to 124 px
// above the bottom edge). kp = 1 landscape, 1.15 portrait, 1.36 tall portrait (skill rule) scales the mid layer.
const ENV = { FAR: { landscape: 0.85, portrait: 1.15, tall: 1.5 }, MID: 0.62, FAR_DROP: 24, MID_WL: 250, MID_UP: 30, GROUND_LINE: 30, GROUND_LIP: 150, SINK_X: 540,
  LIP_UP: { landscape: 8, portrait: 10, tall: 10 }, TOP: { landscape: 90, portrait: 138, tall: 163 }, MOODS };
// sun: wanted x (fraction of the safe width) → snapped to the nearest fully visible pane; y = fraction of the pane (top of the
// arch → pane bottom); size capped at 0.95 × the pane half-width; dx = offset from the pane centre in half-widths, away from
// the curtain side; hi = high in the sky: avoid panes under the speech bubble (landscape)
const SUN = { sunny: { x: .62, y: .28, dx: .42, size: 150, hi: 1 }, breezy: { x: .78, y: .26, dx: .42, size: 130, hi: 1 },
  rain: { x: .7, y: .3, dx: .42, size: 120, hi: 1 }, rainbow: { x: .86, y: .3, dx: .42, size: 140, hi: 1 } };
// the rainbow behind the glass: centred between the two adjacent full panes nearest x (landscape; outer radius pair × pane
// height), else on one pane (outer radius one × its half-width); its feet stand on the pane bottom (hidden by the town)
const RAINBOW = { x: .6, pair: 0.95, one: 1.25 };
// sunbeams slanting from each pane into the room (over the far / mid / ground layers): strength per mood, slant = dx per dy,
// rgb colour; each pane gives two shafts (split by the centre mullion) fading from the pane middle to the counter top
const BEAMS = { sunny: 0.28, breezy: 0.1, rain: 0, rainbow: 0.16, slant: 0.42, rgb: '255,246,214' };
const CLOUDS = { sunny: { alpha: .95, tint: null }, breezy: { alpha: .9, tint: 'rgba(214,226,238,0.3)' },
  rain: { alpha: .95, tint: 'rgba(112,126,148,0.55)' }, rainbow: { alpha: .9, tint: 'rgba(255,238,246,0.2)' } };
/* ---------- env recipe: copied verbatim from tools/env_scenes.js (pure) ---------- */
function envLayout(W, H, ins) {
  ins = ins || { top: 0, left: 0, right: 0, bottom: 0 };
  const portrait = H > W, tall = H / W > 1.6, ok = portrait ? (tall ? 'tall' : 'portrait') : 'landscape';
  const cw = W - ins.left - ins.right;
  const kp = portrait ? (tall ? 1.36 : 1.15) : 1;          // skill rule: background layers ×1.36 on tall portrait
  const kf = ENV.FAR[ok], km = ENV.MID * kp, kg = ENV.TOP[ok] / (ENV.GROUND_LIP - ENV.GROUND_LINE);   // far: one big window in portrait
  // the front counter: its lip just above the bottom safe edge; its back edge (campY) TOP px higher
  const lip = Math.round(H - ins.bottom - ENV.LIP_UP[ok]);
  const campY = Math.round(lip - ENV.TOP[ok]);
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
    panes.push({ cx, r, spring, top: spring - r, bot, side: p.side, full: cx - r >= ins.left - 2 && cx + r <= W - ins.right + 2 });
  }
  const skyY0 = panes.length ? Math.min(...panes.map(p => p.top)) : far.y, skyY1 = panes.length ? Math.max(...panes.map(p => p.bot)) : far.y;
  // the sun snapped into the nearest fully visible pane (high ones avoid the speech bubble in landscape), off the curtain side
  const bx = ins.left + 24 + Math.min(560, W - ins.right - 200 - ins.left - 24);
  const pick = s => {
    const want = ins.left + s.x * cw; let best = null, bd = Infinity;
    for (const p of panes) {
      const d = Math.abs(p.cx - want) + (p.full ? 0 : 1e5) + (s.hi && !portrait && p.cx - p.r < bx ? 5e4 : 0);
      if (d < bd) { bd = d; best = p; }
    }
    if (!best) return { x: ins.left + s.x * cw, y: far.y + 300 * kf, size: s.size, pane: -1 };
    return { x: best.cx - best.side * s.dx * best.r, y: best.top + s.y * (best.bot - best.top), size: Math.min(s.size, 0.95 * best.r), pane: panes.indexOf(best) };
  };
  const sun = {};
  for (const m of ENV.MOODS) sun[m] = pick(SUN[m]);
  // the rainbow (an arc of the 600×300 rainbow.svg: centre (300, 286), outer radius 262)
  const full = panes.filter(p => p.full);
  let rb = null, want = ins.left + RAINBOW.x * cw, bd = Infinity;
  if (!portrait) for (let i = 0; i + 1 < full.length; i++) {
    const a = full[i], b = full[i + 1], c = (a.cx + b.cx) / 2;
    if (Math.abs(c - want) < bd) { bd = Math.abs(c - want); rb = { cx: c, R: RAINBOW.pair * (a.bot - a.top), base: a.bot }; }
  }
  if (!rb) { const p = full.slice().sort((a, b) => Math.abs(a.cx - want) - Math.abs(b.cx - want))[0] || panes[0]; if (p) rb = { cx: p.cx, R: RAINBOW.one * p.r, base: p.bot }; }
  const rainbow = rb ? { x: rb.cx - 300 * rb.R / 262, y: rb.base - 286 * rb.R / 262, w: 600 * rb.R / 262, h: 300 * rb.R / 262 } : null;
  // the sink(s) on the back counter (soap bubbles rise from there in the rainbow chapter)
  const sinks = [];
  for (const tx of tileXs(mid.x0, mid.w, W)) { const x = tx + ENV.SINK_X * km; if (x > ins.left && x < W - ins.right) sinks.push({ x, y: mid.wl - 30 * km }); }
  // the wall sconces of the far tiles (art_env.js sconceAt at tile x 0 / 600 / 1200: shade + arm + plate y 210…340): the cookie
  // lights keep clear of them (world.setSconces; QA visual P3-7)
  const sconces = [];
  for (const tx of tileXs(far.x0, far.w, W)) for (const sx of [0, 600, 1200]) {
    const x = Math.round(tx + sx * kf);
    if (x > -40 * kf && x < W + 40 * kf && !sconces.some(q => Math.abs(q.x - x) < 2)) sconces.push({ x, hw: Math.round(34 * kf), y0: Math.round(far.y + 210 * kf), y1: Math.round(far.y + 340 * kf) });
  }
  const clouds = { y0: skyY0 + 40 * kf, y1: skyY0 + 170 * kf, s: 0.5 * kp };
  const sea = { y0: skyY1, y1: campY, shore: campY };      // no sea: kept for old readers (weather bands: setShore / setSea)
  return { portrait, tall, campY, streetY: campY, sandY: campY, kp, far, mid, ground, panes, wallTop: far.y, skyY0, skyY1, sea, lake: sea,
    counter: { top: campY, lip }, sinks, sconces, rainbow, hillTop: skyY0, sun, clouds, stars: { y0: skyY0, y1: skyY1, n: 0 }, clock: [], volcano: [], starsY1: skyY1 };
}
function tileXs(x0, tw, W) { const out = []; let x = x0 - Math.ceil((x0 + 0.01) / tw) * tw; for (; x < W; x += tw) out.push(x); return out; }

const RECIPE = {
  MOODS, SKY, WALL, GROUND_BOTTOM, PANES, ENV, SUN, RAINBOW, BEAMS, CLOUDS,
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
let KB = null;
try { KB = load(['rng.js', 'content.js', 'world.js', 'weather.js', 'render.js']); } catch (e) { console.warn('could not load game modules (' + e.message + '): no mirror check, fallback layout'); }
// the tables must stay mirrored: render.js envLayout == this copy
const VIEWS = [   // [name, css w, css h, css insets] → logical (short side 720)
  ['1556x720', 1556, 720, null], ['1180x820', 1180, 820, null], ['960x720', 960, 720, null],
  ['852x393', 852, 393, { top: 0, bottom: 21, left: 47, right: 47 }], ['1600x720', 1600, 720, null], ['720x1556', 720, 1556, { top: 47, bottom: 34, left: 0, right: 0 }], ['820x1180', 820, 1180, { top: 24, bottom: 20, left: 0, right: 0 }],
];
function logical(w, h, ins) {
  const portrait = h > w, s = 720 / Math.min(w, h), L = Math.max(960, Math.min(1600, Math.round(720 * Math.max(w, h) / Math.min(w, h))));
  const W = portrait ? 720 : L, H = portrait ? L : 720, k = portrait ? W / w : H / h;
  const I = ins ? { top: ins.top * k, bottom: ins.bottom * k, left: ins.left * k, right: ins.right * k } : { top: 0, bottom: 0, left: 0, right: 0 };
  return { W, H, ins: I, s };
}
if (KB && KB.Renderer && KB.Renderer.envLayout) {
  for (const [, w, h, ins] of VIEWS) for (const i2 of [null, ins, { top: 47, bottom: 34, left: 0, right: 0 }]) {
    const { W, H, ins: I } = logical(w, h, i2);
    if (JSON.stringify(KB.Renderer.envLayout(W, H, I)) !== JSON.stringify(envLayout(W, H, I))) { console.error('render.js envLayout differs from tools/env_scenes.js at', W, H, I); process.exit(1); }
    const E = envLayout(W, H, I);   // invariant: the sun sits inside a fully visible pane
    for (const m of MOODS) { const s = E.sun[m], p = E.panes[s.pane]; if (!p || !p.full || Math.abs(s.x - p.cx) > p.r || s.y < p.top || s.y > p.bot) { console.error('sun not in a pane', W, H, m); process.exit(1); } }
  }
}

// ----------------------------------------------------------------------------------------------------- previews
const { chromium } = require('playwright');
const A = path.join(ROOT, 'game/assets/default');
const ART = path.join(ROOT, 'tests/out/env');
const PARTS = ['mote', 'glint', 'leaf', 'drop', 'drip', 'sparkle', 'dust', 'splash', 'star', 'confetti_a', 'confetti_b', 'dot', 'note', 'firefly', 'flake', 'drift', 'mist', 'ember', 'butterfly'];
const NAMES = ['env/sun', 'env/cloud_a', 'env/cloud_b', 'env/rainbow', ...MOODS.flatMap(s => ['far', 'mid', 'ground'].map(l => `env/${l}_${s}`)), ...PARTS.map(p => 'particles/' + p)];
const SRC = {}; for (const n of NAMES) SRC[n] = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n + '.svg')).toString('base64');
const COLS = { sunny: ['#E84A4A', '#3C8DE8', '#FFD23F', '#4CC26B', '#8E44AD'], breezy: ['#3C8DE8', '#FF9A2E', '#E84A4A', '#4CC26B', '#FFD23F'],
  rain: ['#FFD23F', '#3C8DE8', '#E84A4A', '#8E44AD', '#4CC26B'], rainbow: ['#4CC26B', '#E84A4A', '#3C8DE8', '#FF9A2E', '#FFD23F'] };

/** the real world.js layout for a 4-pot round (pads, Miu, frying pan, bubble, HUD, cookie lights), or a rough stand-in */
function uiLayout(W, H, ins) {
  try {
    const L = KB.World.computeLayout(W, H, ins, {}, 4, null, 4, 1, false), pads = KB.World.padsFor(L, 4, {}, 7);
    return { real: true, pads, item: L.item, cush: L.cushion, miu: L.miu, cymbal: L.cymbal, bubble: L.bubble, garland: L.garland, groundY: L.groundY };
  } catch (e) {
    const portrait = H > W, gy = H - ins.bottom - (portrait ? 26 : 14), item = 112;
    const pads = portrait ? [[.25, .45], [.72, .42], [.3, .6], [.7, .62]].map(([x, y]) => ({ x: W * x, y: H * y })) : [0.32, 0.5, 0.68, 0.86].map((x, i) => ({ x: W * x, y: 330 + (i % 2) * 60 }));
    return { real: false, pads, item, cush: { w: 1.3 * item }, miu: { x: ins.left + (portrait ? 104 : 118), y: gy - 4, h: portrait ? 230 : 230 }, cymbal: { x: portrait ? W - 120 : ins.left + 298, y: gy - 6 },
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
    {
      const sn = E.sun[mood], sa = mood === 'rain' ? 0.15 : 1, warm = mood === 'rain' ? '236,240,248' : '255,248,220';
      const glow = g.createRadialGradient(sn.x, sn.y, sn.size * 0.2, sn.x, sn.y, sn.size * 1.3);
      glow.addColorStop(0, `rgba(${warm},${0.45 * sa})`); glow.addColorStop(1, `rgba(${warm},0)`);
      g.fillStyle = glow; g.beginPath(); g.arc(sn.x, sn.y, sn.size * 1.3, 0, 7); g.fill();
      g.globalAlpha = sa; g.drawImage(im['env/sun'], sn.x - sn.size / 2, sn.y - sn.size / 2, sn.size, sn.size); g.globalAlpha = 1;
    }
    for (let i = 0; i < 5; i++) {   // a few clouds (weather owns the real ones), tinted like render._cloud
      const ci = im[i % 2 ? 'env/cloud_b' : 'env/cloud_a'], s = E.clouds.s * (0.8 + 0.4 * rnd()), x = (i + 0.2 + rnd() * 0.6) * W / 5, y = E.clouds.y0 + rnd() * (E.clouds.y1 - E.clouds.y0);
      const w = 300 * s, h = 140 * s, off = document.createElement('canvas'); off.width = Math.ceil(w); off.height = Math.ceil(h); const o2 = off.getContext('2d');
      o2.drawImage(ci, 0, 0, w, h); if (cloud.tint) { o2.globalCompositeOperation = 'source-atop'; o2.fillStyle = cloud.tint; o2.fillRect(0, 0, w, h); }
      g.globalAlpha = cloud.alpha; g.drawImage(off, x - w / 2, y - h / 2); g.globalAlpha = 1;
    }
    if (mood === 'rainbow' && E.rainbow) { g.globalAlpha = 0.64; g.drawImage(im['env/rainbow'], E.rainbow.x, E.rainbow.y, E.rainbow.w, E.rainbow.h); g.globalAlpha = 1; }
    if (mood === 'rain') for (let i = 0; i < 60; i++) {   // pane rain: slanted streaks + a few drips
      const x = rnd() * W, y = E.skyY0 + rnd() * (E.skyY1 - E.skyY0), s = 18 + rnd() * 10;
      g.save(); g.translate(x, y); g.rotate(-0.25); g.globalAlpha = 0.6; g.drawImage(im[i % 6 ? 'particles/drop' : 'particles/drip'], -s / 2, -s / 2, s, s); g.restore();
    }
    g.restore();
    // 3. layers
    const lay = (name, Ly) => { for (const x of tileXs(Ly.x0, Ly.w, W)) g.drawImage(im[name], x, Ly.y, Ly.w + 0.5, Ly.h); };
    lay('env/far_' + mood, E.far); lay('env/mid_' + mood, E.mid); lay('env/ground_' + mood, E.ground);
    if (E.ground.fillY < H) { g.fillStyle = R.GROUND_BOTTOM[mood]; g.fillRect(0, E.ground.fillY - 1, W, H - E.ground.fillY + 1); }
    // ---- placeholders: bubble, HUD, cookie lights, shelves + pots (answer colours), Miu (grey blob), frying-pan stand
    const rr = (x, y, w, h, r, fill) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); };
    rr(U.bubble.x, U.bubble.y, U.bubble.w, U.bubble.h, 26, 'rgba(255,255,255,0.93)');
    rr(W - 160, 16, 144, 64, 20, 'rgba(255,255,255,0.9)');
    const G = U.garland;
    g.strokeStyle = '#F3E6CF'; g.lineWidth = 3; g.beginPath(); g.moveTo(G.x0, G.y); g.quadraticCurveTo((G.x0 + G.x1) / 2, G.y + 44, G.x1, G.y); g.stroke();
    for (let i = 0; i < 6; i++) { const u = (i + 1) / 7, x = G.x0 + (G.x1 - G.x0) * u, y = G.y + 22 * 4 * u * (1 - u); g.fillStyle = '#D9A86C'; g.beginPath(); g.arc(x, y + 14, 16, 0, 7); g.fill(); g.fillStyle = i < 2 ? cols[i] : '#FFF6DC'; g.beginPath(); g.arc(x, y + 10, 9, 0, 7); g.fill(); }
    U.pads.forEach((pd, i) => {
      const w = U.cush.w || 1.25 * U.item, s = U.item, col = cols[i % cols.length];
      // shelf plank + brackets, pot holder, pot (answer colour) with a lid
      rr(pd.x - 0.5 * w, pd.y + 0.14 * s, w, 0.1 * s, 3, '#B88A5E'); g.fillStyle = '#5B5048'; g.fillRect(pd.x - 0.36 * w, pd.y + 0.24 * s, 5, 0.12 * s); g.fillRect(pd.x + 0.36 * w - 5, pd.y + 0.24 * s, 5, 0.12 * s);
      rr(pd.x - 0.42 * s, pd.y, 0.84 * s, 0.14 * s, 6, '#EED9C2');
      rr(pd.x - 0.5 * s, pd.y - 0.62 * s, s, 0.62 * s, 0.14 * s, col); g.strokeStyle = 'rgba(40,20,20,0.35)'; g.lineWidth = 4; g.stroke();
      g.fillStyle = '#FFF6E6'; g.fillRect(pd.x - 0.5 * s, pd.y - 0.62 * s, s, 0.05 * s);
      g.fillStyle = col; g.beginPath(); g.ellipse(pd.x, pd.y - 0.64 * s, 0.46 * s, 0.18 * s, 0, Math.PI, 0); g.fill(); g.stroke();
      g.fillStyle = '#FFF6E6'; g.beginPath(); g.arc(pd.x, pd.y - 0.84 * s, 0.07 * s, 0, 7); g.fill();
    });
    const Cy = U.cymbal; rr(Cy.x - 36, Cy.y - 8, 72, 8, 3, '#9E7550'); rr(Cy.x - 4, Cy.y - 120, 8, 114, 3, '#9E7550'); g.fillStyle = '#C8794A'; g.beginPath(); g.arc(Cy.x, Cy.y - 70, 38, 0, 7); g.fill(); g.fillStyle = '#4A4A52'; g.beginPath(); g.arc(Cy.x, Cy.y - 70, 28, 0, 7); g.fill();
    const Pd = U.miu; g.fillStyle = '#BDB7C9'; g.strokeStyle = '#5F5A70'; g.lineWidth = 5;
    g.beginPath(); g.ellipse(Pd.x, Pd.y - Pd.h * 0.3, Pd.h * 0.26, Pd.h * 0.3, 0, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.arc(Pd.x + 10, Pd.y - Pd.h * 0.72, Pd.h * 0.2, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#FFFFFF'; g.beginPath(); g.ellipse(Pd.x + 10, Pd.y - Pd.h * 0.95, Pd.h * 0.16, Pd.h * 0.1, 0, 0, 7); g.fill(); g.stroke();
    // the counter edges + world groundY (debug lines on the right)
    g.lineWidth = 2; g.setLineDash([6, 6]);
    for (const [y, col] of [[E.campY, '#C0392B'], [E.ground.lip, '#2471A3'], [U.groundY, '#1E8449']]) { g.strokeStyle = col; g.beginPath(); g.moveTo(W - 60, y); g.lineTo(W, y); g.stroke(); }
    g.setLineDash([]);
    // a few mood particles
    const pk = { sunny: ['mote', 'glint'], breezy: ['leaf', 'mote'], rain: ['mote', 'mote'], rainbow: ['sparkle', 'mote'] }[mood];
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
    g.fillStyle = '#F1E2CB'; g.fillRect(0, 0, c.width, 130); g.fillStyle = '#E4CBA5'; g.fillRect(0, 130, c.width, 130); g.fillStyle = '#8C9DB4'; g.fillRect(0, 260, c.width, 140);
    let x = 20;
    for (const p of parts) { const im = await load(src['particles/' + p]); for (const y0 of [0, 130, 260]) p === 'mist' ? g.drawImage(im, x - 20, y0 + 25, 128, 64) : g.drawImage(im, x, y0 + 17, 88, 88); x += 110; }   // wall / counter / rain sky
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
    if (m === 'sunny') console.log(name, `${W}x${H}`, JSON.stringify({ campY: E.campY, lip: E.ground.lip, worldGroundY: U.groundY, realLayout: U.real, farY: E.far.y, midWL: E.mid.wl, panes: E.panes.length, kf: +E.far.k.toFixed(3) }));
  }
  if (!only || only === 'sheet') save(await pg.evaluate(pageParticles, { src: SRC, parts: PARTS, extras: ['env/sun', 'env/cloud_a', 'env/cloud_b', 'env/rainbow'] }), path.join(ART, 'env_particles.png'));
  if (!only || only === 'seams') {
    const list = MOODS.flatMap(s => [['env/far_' + s, 1200, 720, 300, '#FF00FF'], ['env/mid_' + s, 1200, 300, 120, WALL[s][1]], ['env/ground_' + s, 1200, 260, 60, WALL[s][1]]]);
    const sm = await pg.evaluate(pageSeams, { src: SRC, list }); save(sm.url, path.join(ART, 'env_seams.png')); console.log(sm.scores.join('\n'));
  }
  await b.close(); console.log('wrote', ART);
})().catch(e => { console.error(e); process.exit(1); });
