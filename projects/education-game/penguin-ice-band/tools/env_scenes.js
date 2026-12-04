// Lumi's Ice Band: ARCTIC COAST environment RECIPE + preview scenes + seam test (Playwright + canvas).
// Run after tools/art_env.js:   node tools/env_scenes.js [filter]      (filter e.g. "rain", "720x1556", "seams", "sheet")
// Writes docs/art/env_<1556x720|960x720|720x1556>_<mood>.png, docs/art/env_seams.png, docs/art/env_particles.png.
// Also asserts that render.js envLayout() returns exactly what this file's copy returns (the tables must stay mirrored).
//
// ================================== RECIPE (render.js copies this verbatim; all numbers are logical px) ===========
//   * MOODS sunny | breezy | rain | rainbow (weather 0..3 = chapters 1..4). No night (MOON / STARS kept, unused).
//   * E = envLayout(W, H, ins)   (ins = safe-area insets {top,left,right,bottom}, may be omitted)
//       E.sea = { y0 = the HORIZON, y1 = under the shore's snow edge, shore = the snow edge line }:
//         horizon y0 = ins.top + ENV.HZ[o] × (H − ins.top − ins.bottom)   (o = landscape 0.40 | portrait 0.40 | tall 0.32)
//         shore      = H − ins.bottom − ENV.SHORE[o]                     (landscape 116 | portrait 270 | tall 300)
//         y1         = shore + 30 × kg
//       Invariant (tools/check_sea.js): y0 ≤ highest floe top − 1.15 × item, and every floe lies inside [y0, y1].
//       E.skyY1 = E.sea.y0 (the sky gradient ends at the horizon); E.lake = E.sea (alias); E.campY = shore (alias).
//   * DRAW ORDER: sky (SKY[m], 0 → skyY1, last stop below) → sun E.sun[m] → clouds (cloud_a|b 300×140, tinted CLOUDS[m]) →
//       far tile → SEA band → mid tile → ground tile (+ GROUND_BOTTOM fill below E.ground.fillY).
//     SEA band: fillRect(0, E.sea.y0, W, E.sea.y1 − E.sea.y0) with a vertical linear gradient SEA[m].top (y0) → .bottom (y1);
//       then a few faint shimmer dashes in SEA[m].line (alpha ≈ 0.25–0.45, 1.5–2.5 px, longer and further apart lower down).
//   * far  (1200×720): tile at x ∈ tileXs(E.far.x0, E.far.w, W), top y E.far.y; its line FAR_HZ 640 lands on the horizon.
//   * mid  (1200×300): its waterline MID_WL 262 lands on E.mid.wl (= horizon + max(12, 9 % of the sea depth)).
//   * ground (1200×260): its snow edge GROUND_LINE 30 lands on E.sea.shore; kg = clamp((H − shore + 30) / 230, 1, 1.8).
//   * scales: far 0.62·kp, mid 0.7·kp (kp = 1 landscape, 1.15 portrait, 1.36 tall portrait).
//   * CLOUDS[m] = {alpha, tint|null}: the white cloud art is tinted 'source-atop' (rain = grey rain clouds).
// =================================================================================================================
'use strict';
const fs = require('fs');
const path = require('path');
const ENVART = require('./art_env.js');

// ---------------------------------------------------- verbatim copy of the render.js header tables + envLayout()
const MOODS = ['sunny', 'breezy', 'rain', 'rainbow'];
// tools/env_scenes.js RECIPE tables (arctic coast; DESIGN §0.1, §0.2, §0.4)
const SKY = { sunny: [[0, '#8FD3F5'], [1, '#E6F7FF']], breezy: [[0, '#A9C9E6'], [1, '#EAF2FA']],
  rain: [[0, '#8C9DB4'], [1, '#C9D4E2']], rainbow: [[0, '#9FD8F2'], [1, '#F1FAFF']] };
const GROUND_BOTTOM = { sunny: '#DCE8F2', breezy: '#DEE7EF', rain: '#B9C5D1', rainbow: '#E3ECF6' };
// the sea band: linear gradient top (at E.sea.y0 = horizon) → bottom (at E.sea.y1, under the shore), shimmer lines in `line`
const SEA = { sunny: { top: '#AFD6E8', bottom: '#86B9D2', line: '#EAF7FD' }, breezy: { top: '#B3CCDE', bottom: '#8AABC4', line: '#F0F6FB' },
  rain: { top: '#A2B1C1', bottom: '#7F92A6', line: '#CED8E3' }, rainbow: { top: '#B9E0EE', bottom: '#8DC1D8', line: '#F4FCFF' } };
// tile anchor lines: far horizon (far tile y), mid waterline (mid tile y), ground snow edge (ground tile y); HZ = horizon as a
// fraction of the safe height (landscape / portrait / tall portrait — keeps it ≥ 1.15 × item above the highest floe)
const ENV = { FAR_HZ: 640, MID_WL: 262, GROUND_LINE: 30, HZ: { landscape: 0.40, portrait: 0.40, tall: 0.32 },
  SHORE: { landscape: 116, portrait: 270, tall: 300 }, MOODS };
const SUN = { landscape: { sunny: { x: .72, y: .12, size: 150 }, breezy: { x: .62, y: .15, size: 140 }, rain: { x: .8, y: .14, size: 140 }, rainbow: { x: .86, y: .13, size: 150 } },
  portrait: { sunny: { x: .74, y: .15, size: 130 }, breezy: { x: .64, y: .17, size: 120 }, rain: { x: .78, y: .16, size: 120 }, rainbow: { x: .8, y: .15, size: 130 } } };
const MOON = { landscape: { x: .74, y: .13, size: 130 }, portrait: { x: .74, y: .2, size: 120 } };   // unused (no night)
const STARS = { density: 1 / 3800, max: 200, r: [0.7, 2.1], twinkle: 0.35 };                         // unused (starsA 0)
const CLOUDS = { sunny: { alpha: .95, tint: null }, breezy: { alpha: .9, tint: 'rgba(214,226,238,0.3)' },
  rain: { alpha: .95, tint: 'rgba(112,126,148,0.55)' }, rainbow: { alpha: .9, tint: 'rgba(255,238,246,0.2)' } };

function envLayout(W, H, ins) {
  ins = ins || { top: 0, left: 0, right: 0, bottom: 0 };
  const portrait = H > W, tall = H / W > 1.6, o = portrait ? 'portrait' : 'landscape', ok = portrait ? (tall ? 'tall' : 'portrait') : 'landscape';
  const cw = W - ins.left - ins.right, ch = H - ins.top - ins.bottom;
  // horizon (sea top) and the shore line (snow edge, where the sea meets the shore; Lumi stands below it)
  const hz = Math.round(ins.top + ENV.HZ[ok] * ch);
  const shore = Math.round(H - ins.bottom - ENV.SHORE[ok]);
  const kp = portrait ? (tall ? 1.36 : 1.15) : 1;          // skill rule: background layers ×1.36 on tall portrait
  const kf = 0.62 * kp, km = 0.7 * kp;
  const kg = Math.max(1, Math.min(1.8, (H - shore + 30) / 230));
  const far = { k: kf, w: 1200 * kf, h: 720 * kf, x0: Math.round(W * (portrait ? 0.5 : 0.6) - 600 * kf), y: hz - ENV.FAR_HZ * kf };
  const wl = hz + Math.max(12, Math.round(0.09 * (shore - hz)));  // the mid layer's waterline: a little below the horizon
  const mid = { k: km, w: 1200 * km, h: 300 * km, x0: Math.round(W * (portrait ? 0.5 : 0.45) - 400 * km), y: wl - ENV.MID_WL * km, wl };
  const ground = { k: kg, w: 1200 * kg, h: 260 * kg, x0: Math.round(W * 0.5 - 600 * kg), y: shore - ENV.GROUND_LINE * kg };
  ground.fillY = ground.y + 258 * kg;
  const sea = { y0: hz, y1: Math.round(shore + 30 * kg), shore };   // sea band: horizon → under the snow edge (behind ground)
  const skyY1 = hz, lake = sea, hillTop = Math.round(far.y + (ENV.FAR_HZ - 300) * kf);
  const sun = {};
  const bx = ins.left + 24 + Math.min(560, W - ins.right - 200 - ins.left - 24);
  for (const m of ENV.MOODS) {
    const s = SUN[o][m]; let x = ins.left + s.x * cw;
    if (!portrait) x = Math.max(x, bx + s.size * 0.5);
    sun[m] = { x, y: ins.top + s.y * ch, size: s.size };
  }
  const mo = MOON[o], moon = { x: ins.left + mo.x * cw, y: ins.top + mo.y * ch, size: mo.size };
  const stars = { y1: hz, n: Math.min(STARS.max, Math.round(W * hz * STARS.density)) };
  const clouds = portrait
    ? { y0: ins.top + 0.05 * H, y1: Math.min(ins.top + 0.28 * H, hz - 70), s: 0.5 }
    : { y0: ins.top + 30, y1: Math.min(ins.top + 150, hz - 70), s: 0.6 };
  return { portrait, tall, campY: shore, streetY: shore, sandY: shore, kp, far, mid, ground, sea, hillTop, skyY1, lake, sun, moon, stars, clouds, clock: [], volcano: [], starsY1: hz };
}
/** x positions to tile a layer of width tw whose reference tile starts at x0 so that [0, W) is covered. */
function tileXs(x0, tw, W) { const out = []; let x = x0 - Math.ceil((x0 + 0.01) / tw) * tw; for (; x < W; x += tw) out.push(x); return out; }

const RECIPE = {
  MOODS, SKY, GROUND_BOTTOM, SEA, ENV, SUN, MOON, STARS, CLOUDS,
  TILES: { far: [1200, 720, ENV.FAR_HZ], mid: [1200, 300, ENV.MID_WL], ground: [1200, 260, ENV.GROUND_LINE] }, // [w, h, anchor line]
  envLayout, tileXs,
};
module.exports = { RECIPE, envLayout, tileXs };
if (require.main !== module) return;

// ----------------------------------------------------------------------------------------------------- previews
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const ART = path.join(ROOT, 'docs/art');
const { load } = require(path.join(ROOT, 'tests/unit/load.js'));
const IB = load(['rng.js', 'content.js', 'world.js', 'weather.js', 'render.js']);
// the tables must stay mirrored: render.js envLayout == this copy
for (const [W, H] of [[1556, 720], [960, 720], [1600, 720], [720, 1556], [720, 1180], [720, 960]]) for (const ins of [null, { top: 47, bottom: 34, left: 0, right: 0 }, { top: 0, bottom: 21, left: 47, right: 47 }]) {
  if (JSON.stringify(IB.Renderer.envLayout(W, H, ins)) !== JSON.stringify(envLayout(W, H, ins))) { console.error('render.js envLayout differs from tools/env_scenes.js at', W, H, ins); process.exit(1); }
}
const PARTS = ['glint', 'drift', 'flake', 'drop', 'splash', 'mote', 'sparkle', 'star', 'dust', 'note', 'mist', 'dot', 'confetti_a', 'confetti_b', 'firefly', 'ember'];
const NAMES = ['env/sun', 'env/cloud_a', 'env/cloud_b', 'env/rainbow', ...MOODS.flatMap(s => ['far', 'mid', 'ground'].map(l => `env/${l}_${s}`)), ...PARTS.map(p => 'particles/' + p)];
const SRC = {}; for (const n of NAMES) SRC[n] = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n + '.svg')).toString('base64');
const VPS = [[1556, 720], [960, 720], [720, 1556]];
const DRUMS = { sunny: ['#E84A4A', '#3C8DE8', '#FFD23F', '#4CC26B', '#8E44AD'], breezy: ['#3C8DE8', '#FF9A2E', '#FF8FC0', '#4CC26B', '#E84A4A'],
  rain: ['#FFD23F', '#3C8DE8', '#E84A4A', '#8E44AD', '#4CC26B'], rainbow: ['#4CC26B', '#E84A4A', '#3C8DE8', '#FF9A2E', '#FFD23F'] };

/** The real game layout (world.js) for a 5-drum round: pads, Lumi, cymbal, bubble, HUD, lantern string. */
function uiLayout(W, H) {
  const w = new IB.World({ width: W, height: H, age: 5, seed: 3 });
  const L = IB.World.computeLayout(W, H, null, {}, 5, null, 5, 1, false), pads = IB.World.padsFor(L, 5, {}, 7);
  return { pads, item: L.item, cush: L.cushion, lumi: L.lumi, cymbal: L.cymbal, bubble: L.bubble, hud: L.hud, garland: L.garland, groundY: L.groundY, w: !!w };
}

function pageScene({ mood, W, H, E, U, src, sky, groundBottom, sea, cols, cloud }) {
  const load = s => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error('bad image ' + s.slice(0, 60))); i.src = s; });
  const tileXs = (x0, tw, W) => { const out = []; let x = x0 - Math.ceil((x0 + 0.01) / tw) * tw; for (; x < W; x += tw) out.push(x); return out; };
  return (async () => {
    const im = {}; for (const k of Object.keys(src)) im[k] = await load(src[k]);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, E.skyY1); for (const [o, col] of sky) gr.addColorStop(o, col);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    // sun (dimmer in the rain)
    const sn = E.sun[mood], sunA = mood === 'rain' ? 0.45 : 1;
    const glow = g.createRadialGradient(sn.x, sn.y, sn.size * 0.2, sn.x, sn.y, sn.size * 1.3);
    glow.addColorStop(0, `rgba(255,248,220,${0.45 * sunA})`); glow.addColorStop(1, 'rgba(255,248,220,0)');
    g.fillStyle = glow; g.beginPath(); g.arc(sn.x, sn.y, sn.size * 1.3, 0, 7); g.fill();
    g.globalAlpha = sunA; g.drawImage(im['env/sun'], sn.x - sn.size / 2, sn.y - sn.size / 2, sn.size, sn.size); g.globalAlpha = 1;
    // clouds (white art, tinted per mood like render._cloud)
    const n = { sunny: 3, breezy: 4, rain: 6, rainbow: 3 }[mood];
    for (let i = 0; i < n; i++) {
      const ci = im[i % 2 ? 'env/cloud_b' : 'env/cloud_a'], s = E.clouds.s * (0.8 + 0.5 * rnd()) * (mood === 'rain' ? 1.25 : 1), x = (i + 0.3 + rnd() * 0.4) * W / n, y = E.clouds.y0 + rnd() * (E.clouds.y1 - E.clouds.y0);
      const w = 300 * s, h = 140 * s;
      const off = document.createElement('canvas'); off.width = Math.ceil(w); off.height = Math.ceil(h); const o2 = off.getContext('2d');
      o2.drawImage(ci, 0, 0, w, h); if (cloud.tint) { o2.globalCompositeOperation = 'source-atop'; o2.fillStyle = cloud.tint; o2.fillRect(0, 0, w, h); }
      g.globalAlpha = cloud.alpha; g.drawImage(off, x - w / 2, y - h / 2);
    }
    g.globalAlpha = 1;
    const lay = (name, Ly) => { for (const x of tileXs(Ly.x0, Ly.w, W)) g.drawImage(im[name], x, Ly.y, Ly.w + 0.5, Ly.h); };
    lay('env/far_' + mood, E.far);
    // ---- the SEA band, exactly as the renderer draws it (RECIPE: gradient y0 → y1, faint shimmer dashes)
    const S = E.sea, sg = g.createLinearGradient(0, S.y0, 0, S.y1);
    sg.addColorStop(0, sea.top); sg.addColorStop(1, sea.bottom);
    g.fillStyle = sg; g.fillRect(0, S.y0, W, S.y1 - S.y0);
    g.strokeStyle = sea.line; g.lineCap = 'round';
    let sd = 99; const r2 = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const depth = S.y1 - S.y0, nLines = Math.round(W * depth / 9000);
    for (let i = 0; i < nLines; i++) {
      const t = Math.pow(r2(), 1.4), y = S.y0 + 4 + t * (depth - 8), len = 14 + t * 60 + r2() * 30, x = r2() * W;
      g.globalAlpha = 0.25 + 0.2 * r2(); g.lineWidth = 1.5 + t; g.beginPath(); g.moveTo(x, y); g.lineTo(x + len, y); g.stroke();
    }
    g.globalAlpha = 1;
    lay('env/mid_' + mood, E.mid); lay('env/ground_' + mood, E.ground);
    if (E.ground.fillY < H) { g.fillStyle = groundBottom; g.fillRect(0, E.ground.fillY - 1, W, H - E.ground.fillY + 1); }
    // ---- placeholders (real world.js layout): bubble, HUD, lantern string, floes + drums, Lumi (penguin blob), cymbal
    const rr = (x, y, w, h, r, fill) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); };
    rr(U.bubble.x, U.bubble.y, U.bubble.w, U.bubble.h, 26, 'rgba(255,255,255,0.93)');
    rr(W - 160, 16, 144, 64, 20, 'rgba(255,255,255,0.9)');
    const G = U.garland; g.strokeStyle = '#B8C8D8'; g.lineWidth = 2; g.beginPath(); g.moveTo(G.x0, G.y); g.quadraticCurveTo((G.x0 + G.x1) / 2, G.y + 2 * G.sag, G.x1, G.y); g.stroke();
    for (let i = 0; i < 5; i++) {
      const t = (i + 1) / 6, x = G.x0 + (G.x1 - G.x0) * t, y = G.y + 4 * G.sag * t * (1 - t) + 18, lit = i < 2;
      g.beginPath(); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; g.lineTo(x + 15 * Math.cos(a), y + 15 * Math.sin(a)); } g.closePath();
      g.fillStyle = lit ? '#FFE9A8' : 'rgba(240,248,255,0.6)'; g.fill(); g.strokeStyle = '#A9BED2'; g.lineWidth = 2.5; g.stroke();
    }
    U.pads.forEach((pd, i) => {
      const s = U.item, col = cols[i % cols.length], cw = U.cush.w, ch = U.cush.h;
      // floe: side face + top ellipse + ripple ring on the water
      g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 2; g.beginPath(); g.ellipse(pd.x, pd.y + ch * 0.7, cw * 0.68, ch * 0.42, 0, 0, 7); g.stroke();
      g.fillStyle = '#AFCFE6'; g.beginPath(); g.ellipse(pd.x, pd.y + ch * 0.45, cw * 0.5, ch * 0.42, 0, 0, 7); g.fill();
      g.fillStyle = '#BFD9EC'; g.fillRect(pd.x - cw * 0.5, pd.y + ch * 0.12, cw, ch * 0.33);
      g.fillStyle = '#F4FAFF'; g.beginPath(); g.ellipse(pd.x, pd.y + ch * 0.12, cw * 0.5, ch * 0.32, 0, 0, 7); g.fill(); g.strokeStyle = '#8FB3CC'; g.lineWidth = 2; g.stroke();
      const w = s, h = s * 0.86, x0 = pd.x - w / 2, top = pd.y - h;
      g.fillStyle = col; g.beginPath(); g.roundRect(x0, top + w * 0.14, w, h - w * 0.14, 10); g.fill();
      g.lineWidth = 4; g.strokeStyle = 'rgba(40,20,40,0.35)'; g.stroke();
      g.fillStyle = '#EEF6FC'; g.fillRect(x0, pd.y - 12, w, 10); g.fillRect(x0, top + w * 0.12, w, 9);
      g.fillStyle = '#FFF6E6'; g.beginPath(); g.ellipse(pd.x, top + w * 0.14, w / 2, w * 0.14, 0, 0, 7); g.fill(); g.strokeStyle = '#9DB4C8'; g.lineWidth = 3; g.stroke();
    });
    const Cy = U.cymbal; g.fillStyle = '#F4FAFF'; g.fillRect(Cy.x - 34, Cy.y - 24, 68, 24); g.strokeStyle = '#9AA0B4'; g.lineWidth = 5; g.beginPath(); g.moveTo(Cy.x, Cy.y - 24); g.lineTo(Cy.x, Cy.y - 120); g.stroke();
    g.fillStyle = '#D8B26A'; g.beginPath(); g.ellipse(Cy.x, Cy.y - 124, 46, 11, -0.12, 0, 7); g.fill(); g.strokeStyle = '#9C7838'; g.lineWidth = 3; g.stroke();
    const P = U.lumi; g.lineWidth = 5; g.strokeStyle = '#1C2338';
    g.fillStyle = '#34405E'; g.beginPath(); g.ellipse(P.x, P.y - P.h * 0.4, P.h * 0.3, P.h * 0.4, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#FBFCFF'; g.beginPath(); g.ellipse(P.x + P.h * 0.04, P.y - P.h * 0.32, P.h * 0.2, P.h * 0.28, 0, 0, 7); g.fill();
    g.fillStyle = '#CFC8E4'; g.fillRect(P.x - P.h * 0.27, P.y - P.h * 0.62, P.h * 0.54, P.h * 0.08);
    g.fillStyle = '#F2B48A'; g.beginPath(); g.ellipse(P.x - P.h * 0.08, P.y, P.h * 0.08, P.h * 0.03, 0, 0, 7); g.ellipse(P.x + P.h * 0.12, P.y, P.h * 0.08, P.h * 0.03, 0, 0, 7); g.fill();
    // a few mood particles (DESIGN §0.4)
    const pk = { sunny: ['glint', 'mote'], breezy: ['drift', 'flake'], rain: ['drop', 'splash'], rainbow: ['sparkle', 'flake'] }[mood];
    for (let i = 0; i < 18; i++) {
      const name = pk[i % 2], p = im['particles/' + name], s = 16 + (i % 4) * 5, x = (i * 0.618 % 1) * W;
      let y = ((i * 0.37 + 0.05) % 1) * H;
      if (name === 'splash') y = S.shore + 6 + (i % 3) * 30;
      g.save(); g.translate(x, y); if (name === 'drop') g.rotate(-0.18);
      g.drawImage(p, -s / 2, -s / 2, s, s); g.restore();
    }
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
      o.save(); o.setLineDash([8, 6]); o.strokeStyle = 'red'; o.lineWidth = 2; o.beginPath(); o.moveTo(1506, y); o.lineTo(1506, y + dh); o.stroke(); o.restore();
      y += dh + 12;
    }
    return { url: out.toDataURL('image/png'), scores };
  })();
}

function pageParticles({ src, parts, extras }) {
  const load = s => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error('bad image ' + s.slice(0, 60))); i.src = s; });
  return (async () => {
    const c = document.createElement('canvas'); c.width = 130 * parts.length + 20; c.height = 600; const g = c.getContext('2d');
    g.fillStyle = '#8FD3F5'; g.fillRect(0, 0, c.width, 130); g.fillStyle = '#86B9D2'; g.fillRect(0, 130, c.width, 130); g.fillStyle = '#F4F8FC'; g.fillRect(0, 260, c.width, 140);
    let x = 20;
    for (const p of parts) { const im = await load(src['particles/' + p]); for (const y0 of [0, 130, 260]) p === 'mist' ? g.drawImage(im, x - 24, y0 + 41, 144, 72) : g.drawImage(im, x, y0 + 17, 96, 96); x += 130; }
    g.fillStyle = '#9FD8F2'; g.fillRect(0, 400, c.width, 200);
    x = 20; for (const e of extras) { const im = await load(src[e]); const w = e.includes('cloud') ? 300 : e.includes('rainbow') ? 600 : 200, h = e.includes('cloud') ? 140 : e.includes('rainbow') ? 300 : 200; const k = (e.includes('rainbow') ? 340 : 160) / Math.max(w, h); g.drawImage(im, x, 410, w * k, h * k); x += w * k + 40; }
    // a grey-tinted rain cloud (like render's CLOUDS.rain tint)
    const im = await load(src['env/cloud_a']); const off = document.createElement('canvas'); off.width = 300; off.height = 140; const o2 = off.getContext('2d');
    o2.drawImage(im, 0, 0); o2.globalCompositeOperation = 'source-atop'; o2.fillStyle = 'rgba(112,126,148,0.55)'; o2.fillRect(0, 0, 300, 140); g.drawImage(off, x, 420, 240, 112);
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
    const U = uiLayout(W, H), E = envLayout(W, H);
    save(await pg.evaluate(pageScene, { mood: m, W, H, E, U, src: SRC, sky: SKY[m], groundBottom: GROUND_BOTTOM[m], sea: SEA[m], cols: DRUMS[m], cloud: CLOUDS[m] }), path.join(ART, `env_${vp}_${m}.png`));
    if (m === 'sunny') console.log(vp, JSON.stringify({ sea: E.sea, kf: +E.far.k.toFixed(3), km: +E.mid.k.toFixed(3), kg: +E.ground.k.toFixed(2), farY: Math.round(E.far.y), midWL: E.mid.wl, groundY: Math.round(E.ground.y), fillY: Math.round(E.ground.fillY), floeTop: Math.round(Math.min(...U.pads.map(p => p.y))), item: U.item }));
  }
  if (!only || only === 'sheet') save(await pg.evaluate(pageParticles, { src: SRC, parts: PARTS, extras: ['env/sun', 'env/cloud_a', 'env/cloud_b', 'env/rainbow'] }), path.join(ART, 'env_particles.png'));
  if (!only || only === 'seams') {
    const last = s => SKY[s][SKY[s].length - 1][1];
    const list = MOODS.flatMap(s => [['env/far_' + s, 1200, 720, 500, last(s)], ['env/mid_' + s, 1200, 300, 180, SEA[s].top], ['env/ground_' + s, 1200, 260, 0, SEA[s].bottom]]);
    const sm = await pg.evaluate(pageSeams, { src: SRC, list }); save(sm.url, path.join(ART, 'env_seams.png')); console.log(sm.scores.join('\n'));
  }
  await b.close(); console.log('wrote', ART);
})().catch(e => { console.error(e); process.exit(1); });
