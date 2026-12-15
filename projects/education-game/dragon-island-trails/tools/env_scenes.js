// Bon's Treasure Trails: Dragon Rock cove environment recipe + preview scenes + seam test (Playwright + canvas).
// Run after tools/art_env.js:   node tools/env_scenes.js [filter]      (filter: e.g. "720x1556", "rain", "sheet", "seams")
// Writes docs/art/env_<1556x720|960x720|720x1556>_<mood>.png, docs/art/env_seams.png, docs/art/env_particles.png.
// The previews run the real DT.Weather (game/js/weather.js) for 4 s per mood, so rain / rings / glints / leaves are true to the game.
//
// RECIPE (render.js reproduces it; copy envLayout() + tileXs() + the 5 tables below verbatim — pure, no DOM, no requires):
//   L = envLayout(W, H, groundY)      (groundY = world.layout.groundY = the line Bon's feet stand on)
//   L.wallY = groundY − L.band        (the WATER'S EDGE: where the sea meets the beach = the foot of the mid layer)
//   a = weather.ambient. Every layer is uniformly scaled, so DT.Assets.exact(name, round(w·rs), round(h·rs)) can pre-render it.
//   1 sky    : vertical linear gradient a.skyTop (y 0) → a.skyBottom (y = L.wallY); fill the whole screen.   (no lilac, no stars)
//   2 sun    : p = L.sun(m) (crossfade the position between envFrom / env with envMix):
//              drawImage(sun.svg, p.x − p.s/2, p.y − p.s/2, p.s, p.s) alpha a.sun.                          (no moon)
//   3 clouds : k = L.cloudK, sprite 320k × 140k, drift x = ((c.x·W + a.cloudX + 320k) mod (W + 640k)) − 320k
//              (a.cloudX = the weather's drift offset in px: 6 px/s × cloudSpeed, ≈ 3.4× faster when breezy),
//              y = c.y = the sprite's vertical CENTRE (draw at y − 70k).
//              white : cloud_a / cloud_b at L.clouds[i] {x (fraction of W), y, v 'a'|'b'}, alpha a.clouds;
//              extra : cloud_a / cloud_b at L.moreClouds[i], alpha a.extraClouds (breezy: more clouds);
//              rain  : cloud_rain at L.rainClouds[i] {x, y}, alpha a.rainClouds (drawn after the white ones).
//   4 rainbow: rainbow.svg at L.rainbow {x, y, w, h} (top-left + size), alpha a.rainbow (only > 0.01). Drawn BEHIND the far
//              layer so it rises from behind the sea (the SVG's legs also fade out towards its bottom).
//   5 far    : tile far_m    (L.far.w × L.far.h) at x ∈ tileXs(L.far.x0, L.far.w, W), top y = L.far.y  (the open sea, Dragon
//              Rock arch at L.archX, the ship, the palm island; the sea is opaque from the horizon L.horizonY down).
//   6 mid    : tile mid_m    (L.mid ...): base (vb y 290) lands at wallY + 3; the cave (vb x 200) sits at L.caveX (landscape
//              0.07·W: behind Bon's corner; portrait 0.2·W).
//   7 ground : tile ground_m (L.ground ...): vb y 0 = wallY, vb y 150 = groundY; then fillRect(0, L.ground.fillY, W,
//              H − fillY) with LAWN[m] (= the SAND colour) when the screen is taller than the tile.
//   (crossfade 5–7 per mood stack: draw envFrom's stack at 1, then env's stack at alpha envMix — geometry is identical.)
//   8 lamps (a.lamps 0..1 — rain: the 2 rope-bridge lanterns + the warm cave mouth): for every l in L.lamps(W) {x, y, s, pool},
//              with globalCompositeOperation 'lighter': glow.svg centred on (l.x, l.y), size 170·km·l.s, alpha
//              0.6·lamps·flicker (flicker = 0.94 + 0.06·sin(7t + l.x)); and if l.pool, a warm pool on the sand: glow.svg centre
//              (l.x, wallY + 0.3·(groundY − wallY)), w 240·km, h 56·km, alpha 0.4·lamps. Restore 'source-over'.
//              (mid_rain bakes lit lantern glass + a warm cave interior too.)
//   9 tint   : if a.tint, fillRect(0, 0, W, H) with it (a light colour wash over the backdrop only).
//  10 weather.particles with layer 'back' (rain rings on the sea / tide pools, sun glints on the sea, motes, blown leaves and
//              sand grains) — then the game (lantern rope, map, Bon …) — then weather.particles with layer 'front' (RAIN
//              streaks + rainbow drops: they fall over the map and Bon, alpha ≤ 0.35, thinned to 30 % inside the keep boxes;
//              and every burst: splash, sand, petals, sparkles, confetti, firework, feathers, coins).
//              Draw each: translate(x, y) · rotate(rot) · scale(flipX ?? 1, sy ?? 1) · sprite size × size centred;
//              p.tint → the white sprite tinted with p.color (multiply, as Assets.tinted).
//   Weather wiring: weather.resize(W, H, groundY, layout.keep) then weather.setGround(L.groundBand.y0, L.groundBand.y1,
//              L.puddles(W), L.seaBand) after every layout change. a.rain → audio rain loop gain; a.wind (0..1) → palm / flag /
//              lantern sway + gust sound.
'use strict';
const fs = require('fs');
const path = require('path');

// sun placement per weather: landscape x = fx·W, y = fy·wallY (between the bubble and the HUD); portrait x = fx·W, y = top px
const SUN_POS = {
  sunny: { fx: 0.72, fy: 0.15 },
  breezy: { fx: 0.64, fy: 0.13 },
  rain: { fx: 0.6, fy: 0.1 },        // hidden behind the rain clouds (alpha 0)
  rainbow: { fx: 0.8, fy: 0.17 },    // the rainbow faces away from it
};
const SUN_POS_PORT = { sunny: { fx: 0.2, top: 58 }, breezy: { fx: 0.3, top: 56 }, rain: { fx: 0.5, top: 52 }, rainbow: { fx: 0.16, top: 60 } };
const LAMPS = [{ x: 200, y: 206, s: 1.5, pool: false }, { x: 456, y: 160, s: 1, pool: true }, { x: 610, y: 152, s: 1, pool: true }];   // = art_env.js MID_LAMPS (mid vb px)
const PUDDLES = [{ x: 132, y: 66, rx: 62, ry: 13 }, { x: 512, y: 104, rx: 78, ry: 16 }, { x: 812, y: 58, rx: 48, ry: 10 }, { x: 1062, y: 112, rx: 70, ry: 15 }];   // = art_env.js POOLS (tide pools, ground vb px)
const LAWN = { sunny: '#EACD98', breezy: '#E9CE9B', rain: '#D0BE99', rainbow: '#EBCD99' };   // = art_env.js SAND (sand fill below the ground tile)
const ENV_ANCHORS = { archVb: 340, caveVb: 200, horizonVb: 430 };   // = art_env.js ARCH_X, CAVE_X, HORIZON

/** Pure layout of the environment layers for a W × H screen whose feet line is groundY.
 *  Returns { portrait, wallY, band, archX, caveX, horizonY, far, mid, ground: {k, w, h, x0, y[, fillY]}, cloudK, clouds[],
 *  moreClouds[], rainClouds[], sun(m) → {x, y, s}, lamps(W) → [{x, y, s, pool}], puddles(W) → [{x, y, rx, ry}],
 *  rainbow {x, y, w, h}, groundBand {y0, y1}, seaBand {y0, y1} }.   Tile x positions: tileXs(layer.x0, layer.w, W). */
function envLayout(W, H, groundY) {
  const portrait = H > W;
  const band = portrait ? 180 : 150;                           // beach visible between the water's edge and the feet line
  const wallY = Math.round(groundY - band);                    // the water's edge
  const kg = band / 150;                                       // ground: vb 0 → wallY, vb 150 → groundY
  const km = portrait ? 1.2 : 0.82;                            // mid: cliff ≈ 230 px tall (landscape), 340 (portrait)
  const kf = portrait ? 1.3 : 0.84;                            // far
  const cx = W / 2;
  // Dragon Rock (far vb x 340): its arch right of Bon's cliff, above Bon's head (landscape) / right of the cliff (portrait)
  const archX = portrait ? 0.62 * W : 0.25 * W;
  const far = { k: kf, w: 1200 * kf, h: 720 * kf, x0: archX - 340 * kf, y: wallY + 30 * kf - 720 * kf };
  const horizonY = far.y + 430 * kf;
  // Bon's cave (mid vb x 200) behind Bon's corner
  const caveX = portrait ? 0.2 * W : 0.07 * W;
  const mid = { k: km, w: 1200 * km, h: 300 * km, x0: caveX - 200 * km, y: wallY + 3 - 290 * km };
  const ground = { k: kg, w: 1200 * kg, h: 260 * kg, x0: cx - 600 * kg, y: groundY - 150 * kg };
  ground.fillY = ground.y + 258 * kg;
  const cloudK = portrait ? 0.75 : 0.62;
  const clouds = portrait
    ? [{ x: 0.04, y: 40, v: 'a' }, { x: 0.6, y: 70, v: 'b' }, { x: 0.06, y: wallY - 520, v: 'b' }]
    : [{ x: 0.30, y: wallY * 0.12, v: 'a' }, { x: 0.74, y: wallY * 0.3, v: 'b' }, { x: 0.02, y: wallY * 0.42, v: 'b' }];
  const moreClouds = portrait
    ? [{ x: 0.36, y: 24, v: 'b' }, { x: 0.5, y: wallY - 470, v: 'a' }, { x: -0.2, y: wallY - 420, v: 'a' }]
    : [{ x: 0.52, y: wallY * 0.05, v: 'b' }, { x: 0.9, y: wallY * 0.2, v: 'a' }, { x: 0.16, y: wallY * 0.3, v: 'a' }];
  const rainClouds = portrait
    ? [{ x: 0.42, y: 30 }, { x: -0.12, y: 86 }, { x: 0.52, y: wallY - 500 }, { x: -0.1, y: wallY - 430 }]
    : [{ x: 0.12, y: wallY * 0.06 }, { x: 0.5, y: wallY * 0.1 }, { x: 0.84, y: wallY * 0.16 }, { x: 0.66, y: wallY * 0.4 }];
  const ks = portrait ? 0.9 : 1;
  const sun = m => {
    const s = 190 * ks, q = SUN_POS[m] || SUN_POS.sunny;
    if (!portrait) return { x: q.fx * W, y: q.fy * wallY, s };
    const p = SUN_POS_PORT[m] || SUN_POS_PORT.sunny; return { x: p.fx * W, y: p.top, s };
  };
  const lamps = (Wd = W) => {
    const out = [];
    for (const tx of tileXs(mid.x0, mid.w, Wd)) for (const l of LAMPS) { const x = tx + l.x * km; if (x > -150 && x < Wd + 150) out.push({ x, y: mid.y + l.y * km, s: l.s, pool: l.pool }); }
    return out;
  };
  const puddles = (Wd = W) => {
    const out = [];
    for (const tx of tileXs(ground.x0, ground.w, Wd)) for (const p of PUDDLES) { const x = tx + p.x * kg; if (x > -p.rx * kg && x < Wd + p.rx * kg) out.push({ x, y: ground.y + p.y * kg, rx: p.rx * kg, ry: p.ry * kg }); }
    return out;
  };
  // rainbow.svg (1200 × 600, arc centre (600, 600), outer radius 560): R = the outer radius on screen; its feet stand on the sea
  const rfoot = horizonY + 20;
  const R = portrait ? 0.56 * W : Math.min(0.4 * W, rfoot - 60), rk = R / 560;
  const rcx = portrait ? 0.5 * W : 0.56 * W;
  const rainbow = { x: rcx - 600 * rk, y: rfoot - 600 * rk, w: 1200 * rk, h: 600 * rk };
  const groundBand = { y0: wallY + 26 * kg, y1: groundY + 8 };
  const seaBand = { y0: horizonY + 4, y1: wallY + 2 };
  return { portrait, wallY, band, archX, caveX, horizonY, far, mid, ground, cloudK, clouds, moreClouds, rainClouds, sun, lamps, puddles, rainbow, groundBand, seaBand };
}
/** x positions to tile a layer of width tw whose reference tile starts at x0 so that [0, W) is covered. */
function tileXs(x0, tw, W) { const out = []; let x = x0 - Math.ceil((x0 + 0.01) / tw) * tw; for (; x < W; x += tw) out.push(x); return out; }

// placeholder UI layout (DESIGN §2, zero insets) — only for judging the previews: bubble, HUD, map (600 × 400 · s), Bon, lantern rope
function uiLayout(W, H) {
  const portrait = H > W, groundY = H - (portrait ? 30 : 18), F = 18;
  const hud = { x: W - 160, y: 0, w: 160, h: 96 };
  if (!portrait) {
    const bubble = { x: 24, y: 18, w: Math.min(560, W - 200 - 24), h: 122 };
    const top = bubble.y + bubble.h + 16 + F, bottom = groundY - 20 - F, mW = 180;
    const s = Math.min((bottom - top) / 400, (W - 48 - mW - 8 - 2 * F) / 600, 1.6);
    const gw = mW + 8 + 2 * F + 600 * s, gx = 24 + Math.max(0, (W - 48 - gw) / 2);
    const bed = { x: gx + mW + 8 + F, y: top + Math.max(0, (bottom - top - 400 * s) / 2), w: 600 * s, h: 400 * s, s };
    const bon = { x: Math.max(130, gx + mW / 2), y: groundY - 6, h: 250 };
    const border = { x: 24, y: top, w: bed.x - F - 34, h: 70 };
    return { portrait, groundY, bubble, hud, bed, bon, border, keep: [bed, bubble, hud] };
  }
  const bubble = { x: 24, y: 110, w: W - 48, h: 124 };
  const s = (W - 48 - 2 * F) / 600, bed = { x: 24 + F, y: bubble.y + bubble.h + 16 + F, w: 600 * s, h: 400 * s, s };
  const border = { x: W * 0.36, y: bed.y + bed.h + F + 12, w: W * 0.64 - 24, h: 70 };
  const bon = { x: 120, y: groundY - 6, h: 210 };
  return { portrait, groundY, bubble, hud, bed, bon, border, keep: [bed, bubble, hud] };
}

module.exports = { envLayout, tileXs, uiLayout, SUN_POS, SUN_POS_PORT, LAMPS, PUDDLES, LAWN, ENV_ANCHORS };
if (require.main !== module) return;

// ----------------------------------------------------------------------------------------------------- previews
const { chromium } = require('playwright');
const ARTENV = require('./art_env.js');
const { MOODS, SAND, PARTICLES } = ARTENV;
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const ART = path.join(ROOT, 'docs/art');
for (const m of MOODS) if (LAWN[m] !== SAND[m]) throw new Error(`LAWN.${m} ${LAWN[m]} ≠ art_env SAND ${SAND[m]} — update the table`);
if (JSON.stringify(LAMPS) !== JSON.stringify(ARTENV.MID_LAMPS)) throw new Error('LAMPS ≠ art_env MID_LAMPS — update the table');
if (JSON.stringify(PUDDLES) !== JSON.stringify(ARTENV.POOLS)) throw new Error('PUDDLES ≠ art_env POOLS — update the table');
if (ENV_ANCHORS.archVb !== ARTENV.ARCH_X || ENV_ANCHORS.caveVb !== ARTENV.CAVE_X || ENV_ANCHORS.horizonVb !== ARTENV.HORIZON) throw new Error('ENV_ANCHORS ≠ art_env');
const DT = require('../tests/unit/load.js').load(['rng.js', 'weather.js']);
const NAMES = ['env/sun', 'env/cloud_a', 'env/cloud_b', 'env/cloud_rain', 'env/glow', 'env/rainbow', ...MOODS.flatMap(s => ['far', 'mid', 'ground'].map(l => `env/${l}_${s}`)), ...PARTICLES.map(p => 'particles/' + p)];
const SRC = {}; for (const n of NAMES) SRC[n] = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n + '.svg')).toString('base64');
const VPS = [[1556, 720], [960, 720], [720, 1556]];
const PATHS = { sunny: ['#E84A4A', '#3C8DE8', '#FFD23F'], breezy: ['#4CC26B', '#FF9A2E', '#8E44AD'], rain: ['#3C8DE8', '#FFD23F', '#E84A4A'], rainbow: ['#FF8FC0', '#4CC26B', '#8E44AD'] };

function pageScene({ mood, W, H, L, U, src, amb, parts, sand, paths, sunP, lamps, tileXsSrc, fireworkDemo }) {
  const tileXs = eval('(' + tileXsSrc + ')');
  const load = s => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error('bad image ' + s.slice(0, 60))); i.src = s; });
  return (async () => {
    const im = {}; for (const k of Object.keys(src)) im[k] = await load(src[k]);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    // 1 sky
    const gr = g.createLinearGradient(0, 0, 0, L.wallY); gr.addColorStop(0, amb.skyTop); gr.addColorStop(1, amb.skyBottom);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // 2 sun
    if (amb.sun > 0.01) { g.globalAlpha = amb.sun; g.drawImage(im['env/sun'], sunP.x - sunP.s / 2, sunP.y - sunP.s / 2, sunP.s, sunP.s); }
    g.globalAlpha = 1;
    // 3 clouds
    const k = L.cloudK, cw = 320 * k, M = W + 2 * cw;
    const cxf = fx => (((fx * W + amb.cloudX + cw) % M) + M) % M - cw;
    if (amb.clouds > 0.01) { g.globalAlpha = amb.clouds; for (const cl of L.clouds) g.drawImage(im['env/cloud_' + cl.v], cxf(cl.x), cl.y - 70 * k, cw, 140 * k); }
    if (amb.extraClouds > 0.01) { g.globalAlpha = amb.extraClouds; for (const cl of L.moreClouds) g.drawImage(im['env/cloud_' + cl.v], cxf(cl.x), cl.y - 70 * k, cw, 140 * k); }
    if (amb.rainClouds > 0.01) { g.globalAlpha = amb.rainClouds; for (const cl of L.rainClouds) g.drawImage(im['env/cloud_rain'], cxf(cl.x), cl.y - 70 * k, cw, 140 * k); }
    // 4 rainbow
    if (amb.rainbow > 0.01) { g.globalAlpha = amb.rainbow; const r = L.rainbow; g.drawImage(im['env/rainbow'], r.x, r.y, r.w, r.h); }
    g.globalAlpha = 1;
    // 5–7 layers
    const lay = (name, Ly) => { for (const x of tileXs(Ly.x0, Ly.w, W)) g.drawImage(im[name], x, Ly.y, Ly.w + 0.5, Ly.h); };
    lay('env/far_' + mood, L.far); lay('env/mid_' + mood, L.mid); lay('env/ground_' + mood, L.ground);
    if (L.ground.fillY < H) { g.fillStyle = sand; g.fillRect(0, L.ground.fillY, W, H - L.ground.fillY); }
    // 8 lamps
    if (amb.lamps > 0.01) {
      g.save(); g.globalCompositeOperation = 'lighter'; const km = L.mid.k;
      for (const l of lamps) {
        g.globalAlpha = 0.6 * amb.lamps; const s = 170 * km * l.s; g.drawImage(im['env/glow'], l.x - s / 2, l.y - s / 2, s, s);
        if (l.pool) { g.globalAlpha = 0.4 * amb.lamps; const pw = 240 * km, ph = 56 * km, py = L.wallY + 0.3 * (U.groundY - L.wallY); g.drawImage(im['env/glow'], l.x - pw / 2, py - ph / 2, pw, ph); }
      }
      g.restore();
    }
    // 9 tint
    if (amb.tint) { g.fillStyle = amb.tint; g.fillRect(0, 0, W, H); }
    // particles
    const sprite = (p) => {
      if (!(p.alpha > 0.01)) return;
      let img = im['particles/' + p.sprite];
      if (p.tint && p.color) {
        const t = document.createElement('canvas'); t.width = t.height = 64; const q = t.getContext('2d');
        q.drawImage(img, 0, 0, 64, 64); q.globalCompositeOperation = 'multiply'; q.fillStyle = p.color; q.fillRect(0, 0, 64, 64);
        q.globalCompositeOperation = 'destination-in'; q.drawImage(img, 0, 0, 64, 64); img = t;
      }
      g.save(); g.translate(p.x, p.y); g.rotate(p.rot || 0); g.scale(p.flipX == null ? 1 : (Math.abs(p.flipX) < 0.15 ? 0.15 * Math.sign(p.flipX || 1) : p.flipX), p.sy || 1);
      g.globalAlpha = Math.min(1, p.alpha); g.drawImage(img, -p.size / 2, -p.size / 2, p.size, p.size); g.restore();
    };
    for (const p of parts) if (p.layer === 'back') sprite(p);
    // ---- placeholders: bubble, HUD, the parchment treasure map, lantern rope, Bon
    const rr = (x, y, w, h, r, fill, st, lw = 4) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); if (st) { g.lineWidth = lw; g.strokeStyle = st; g.stroke(); } };
    rr(U.bubble.x, U.bubble.y, U.bubble.w, U.bubble.h, 26, 'rgba(255,255,255,0.93)');
    rr(U.hud.x + 8, 12, U.hud.w - 24, 64, 20, 'rgba(255,255,255,0.9)');
    const b = U.bed, F = 14, rain = mood === 'rain';
    g.save(); g.globalAlpha = 0.22; g.fillStyle = '#5A4630'; g.beginPath(); g.roundRect(b.x - F + 6, b.y - F + 12, b.w + 2 * F, b.h + 2 * F, 14); g.fill(); g.restore();
    // torn-edge parchment: a wobbly outline
    g.beginPath();
    const edge = (x0, y0, x1, y1, n, sd) => { for (let i = 0; i <= n; i++) { const t = i / n, j = Math.sin(t * 37 + sd) * 3 + Math.sin(t * 91 + sd * 2) * 2; const nx = -(y1 - y0), ny = x1 - x0, nl = Math.hypot(nx, ny); g.lineTo(x0 + (x1 - x0) * t + nx / nl * j, y0 + (y1 - y0) * t + ny / nl * j); } };
    g.moveTo(b.x - F, b.y - F); edge(b.x - F, b.y - F, b.x + b.w + F, b.y - F, 40, 1); edge(b.x + b.w + F, b.y - F, b.x + b.w + F, b.y + b.h + F, 30, 2); edge(b.x + b.w + F, b.y + b.h + F, b.x - F, b.y + b.h + F, 40, 3); edge(b.x - F, b.y + b.h + F, b.x - F, b.y - F, 30, 4); g.closePath();
    g.fillStyle = rain ? '#E6D7B4' : '#F4E7C6'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#CDAE78'; g.stroke();
    const sw = g.createRadialGradient(b.x, b.y + b.h, 10, b.x, b.y + b.h, b.w * 0.35); sw.addColorStop(0, 'rgba(207,230,232,0.8)'); sw.addColorStop(1, 'rgba(207,230,232,0)'); g.fillStyle = sw; g.fillRect(b.x - F, b.y - F, b.w + 2 * F, b.h + 2 * F);
    for (const [sx, sy] of [[b.x - 4, b.y - 4], [b.x + b.w + 4, b.y - 4], [b.x - 4, b.y + b.h + 4], [b.x + b.w + 4, b.y + b.h + 4]]) { g.beginPath(); g.ellipse(sx, sy, 16, 12, 0.4, 0, 7); g.fillStyle = '#F6E7D6'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#B9997A'; g.stroke(); }
    // sample routes: three dash routes (answer colours, white rim), a gold star-coin start, a flag at the end; + a neutral brown route + sparkle trail
    g.lineCap = 'round';
    const route = (yy, i) => x => [b.x + b.w * x, yy + Math.sin(x * 12 + i) * b.h * 0.05];
    for (let i = 0; i < 3; i++) {
      const yy = b.y + b.h * (0.2 + i * 0.3), pt = route(yy, i);
      for (let x = 0.12; x < 0.86; x += 0.043) { const [x0, y0] = pt(x), [x1, y1] = pt(x + 0.022); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.lineWidth = 16 * b.s; g.strokeStyle = '#FFFFFF'; g.stroke(); g.lineWidth = 11 * b.s; g.strokeStyle = paths[i]; g.stroke(); }
      const [sx, sy] = pt(0.08); g.beginPath(); g.arc(sx, sy, 20 * b.s, 0, 7); g.fillStyle = '#F7B733'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#C4841A'; g.stroke();
      const [fx, fy] = pt(0.92); g.fillStyle = '#E8D2A0'; g.beginPath(); g.ellipse(fx, fy + 16, 26, 9, 0, 0, 7); g.fill(); g.strokeStyle = '#6E5236'; g.lineWidth = 4; g.beginPath(); g.moveTo(fx, fy + 14); g.lineTo(fx, fy - 30); g.stroke(); g.fillStyle = paths[i]; g.beginPath(); g.moveTo(fx, fy - 30); g.lineTo(fx + 30, fy - 22); g.lineTo(fx, fy - 12); g.fill();
    }
    { const pt = route(b.y + b.h * 0.2, 0); g.strokeStyle = 'rgba(247,183,51,0.9)'; g.lineWidth = 16 * b.s; g.beginPath(); for (let x = 0.08; x < 0.4; x += 0.01) { const [px, py] = pt(x); x === 0.08 ? g.moveTo(px, py) : g.lineTo(px, py); } g.stroke(); g.strokeStyle = '#FFF4D6'; g.lineWidth = 5 * b.s; g.stroke(); }
    g.setLineDash([12, 14]); g.strokeStyle = '#8A5A34'; g.lineWidth = 6; g.beginPath(); g.moveTo(b.x + b.w * 0.1, b.y + b.h * 0.93); g.lineTo(b.x + b.w * 0.7, b.y + b.h * 0.93); g.stroke(); g.setLineDash([]);
    // lantern rope + 8 lanterns (4 lit in answer colours)
    const bd = U.border, ry = bd.y + 18;
    g.strokeStyle = '#6E5236'; g.lineWidth = 4; g.beginPath(); g.moveTo(bd.x, ry); g.quadraticCurveTo(bd.x + bd.w / 2, ry + 26, bd.x + bd.w, ry); g.stroke();
    for (let i = 0; i < 8; i++) { const t = (i + 0.5) / 8, lx = bd.x + bd.w * t, ly = ry + 26 * 4 * t * (1 - t) * 0.5 + 18; g.fillStyle = i < 4 ? paths[i % 3] : '#EDE2C8'; g.beginPath(); g.ellipse(lx, ly, 12, 15, 0, 0, 7); g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#6E5236'; g.stroke(); }
    // Bon blob (mint dragon + navy bandana)
    const n = U.bon; g.beginPath(); g.ellipse(n.x, n.y - n.h * 0.36, n.h * 0.32, n.h * 0.36, 0, 0, 7); g.fillStyle = '#9FDCC8'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#3F7F70'; g.stroke();
    g.beginPath(); g.ellipse(n.x, n.y - n.h * 0.74, n.h * 0.3, n.h * 0.1, 0, 0, 7); g.fillStyle = '#2F4A6E'; g.fill();
    for (const p of parts) if (p.layer === 'front') sprite(p);
    return c.toDataURL('image/png');
  })();
}

function pageSeams({ src, list }) {
  const load = s => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error('bad image ' + s.slice(0, 60))); i.src = s; });
  return (async () => {
    let total = 0; for (const [, w, h] of list) total += h / 2 + 12;
    const out = document.createElement('canvas'); out.width = 1800; out.height = Math.ceil(total);
    const o = out.getContext('2d'); o.fillStyle = '#444'; o.fillRect(0, 0, out.width, out.height);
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
      const dh = h / 2;
      o.drawImage(c, 0, y, 1200, dh);
      o.save(); o.setLineDash([6, 6]); o.strokeStyle = 'red'; o.lineWidth = 1.5; o.beginPath(); o.moveTo(600, y); o.lineTo(600, y + dh); o.stroke(); o.restore();
      const zh = Math.min(h, dh / 2);
      o.imageSmoothingEnabled = false; o.drawImage(c, w - 74, Math.max(0, Math.min(h - zh, zy)), 148, zh, 1210, y, 592, Math.min(dh, zh * 4)); o.imageSmoothingEnabled = true;
      o.save(); o.setLineDash([8, 6]); o.strokeStyle = 'red'; o.lineWidth = 2; o.beginPath(); o.moveTo(1506, y); o.lineTo(1506, y + dh); o.stroke(); o.restore();
      y += dh + 12;
    }
    return { url: out.toDataURL('image/png'), scores };
  })();
}

function pageParticles({ src, parts }) {
  const load = s => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error('bad image ' + s.slice(0, 60))); i.src = s; });
  return (async () => {
    const n = parts.length, c = document.createElement('canvas'); c.width = 20 + n * 110; c.height = 470; const g = c.getContext('2d');
    g.fillStyle = '#E9F7FF'; g.fillRect(0, 0, c.width, 120); g.fillStyle = '#5AACC6'; g.fillRect(0, 120, c.width, 120); g.fillStyle = '#EACD98'; g.fillRect(0, 240, c.width, 230);
    let x = 20;
    for (const p of parts) { const im = await load(src['particles/' + p]); for (const y0 of [0, 120, 240]) g.drawImage(im, x, y0 + 14, 88, 88); x += 110; }
    const tint = async (name, col, x, y) => {
      const im = await load(src['particles/' + name]);
      const t = document.createElement('canvas'); t.width = t.height = 88; const q = t.getContext('2d');
      q.drawImage(im, 0, 0, 88, 88); q.globalCompositeOperation = 'multiply'; q.fillStyle = col; q.fillRect(0, 0, 88, 88);
      q.globalCompositeOperation = 'destination-in'; q.drawImage(im, 0, 0, 88, 88);
      g.drawImage(t, x, y, 88, 88);
    };
    const cols = ['#E84A4A', '#3C8DE8', '#FFD23F', '#4CC26B', '#FF9A2E', '#8E44AD', '#FF8FC0'];
    for (let i = 0; i < 7; i++) { await tint('petal', cols[i], 20 + i * 110, 356); await tint('spark', cols[i], 20 + (i + 7) * 110, 356); }
    return c.toDataURL('image/png');
  })();
}

(async () => {
  fs.mkdirSync(ART, { recursive: true });
  const b = await chromium.launch(); const pg = await b.newPage();
  await pg.setContent('<html><body style="margin:0"></body></html>');
  const save = (url, file) => fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  const only = process.argv[2];
  for (const [W, H] of VPS) for (const [mi, m] of MOODS.entries()) {
    const vp = `${W}x${H}`; if (only && !`${vp}_${m}`.includes(only)) continue;
    const U = uiLayout(W, H), L = envLayout(W, H, U.groundY);
    // the real weather: 4 s into the mood, with the keep boxes + pools + sea wired as render will
    const wx = new DT.Weather({ width: W, height: H, seed: 5 + mi, groundY: U.groundY, keep: U.keep });
    wx.setGround(L.groundBand.y0, L.groundBand.y1, L.puddles(W), L.seaBand);
    wx.setWeather(mi, { instant: true }); for (let t = 0; t < 240; t++) wx.update(1 / 60);
    if (m === 'rainbow') { const bx = U.bon.x, by = U.bon.y - U.bon.h - 140; wx.addFirework(bx + 60, Math.max(140, by), ['#F7B733', '#FFE59A', '#FF8FC0', '#3C8DE8']); for (let t = 0; t < 22; t++) wx.update(1 / 60); }
    if (m === 'breezy') { wx.addCoins(U.bed.x + U.bed.w * 0.5, U.bed.y + U.bed.h * 0.5, 6); wx.addFeathers(U.bed.x + U.bed.w * 0.8, U.bed.y + 40, 5); for (let t = 0; t < 14; t++) wx.update(1 / 60); }
    const amb = JSON.parse(JSON.stringify(wx.ambient)), parts = JSON.parse(JSON.stringify(wx.particles));
    const Lp = { wallY: L.wallY, far: L.far, mid: L.mid, ground: L.ground, cloudK: L.cloudK, clouds: L.clouds, moreClouds: L.moreClouds, rainClouds: L.rainClouds, rainbow: L.rainbow };
    save(await pg.evaluate(pageScene, { mood: m, W, H, L: Lp, U, src: SRC, amb, parts, sand: LAWN[m], paths: PATHS[m], sunP: L.sun(m), lamps: L.lamps(W), tileXsSrc: tileXs.toString() }), path.join(ART, `env_${vp}_${m}.png`));
    if (m === 'rain') console.log(vp, JSON.stringify({ groundY: U.groundY, wallY: L.wallY, horizonY: Math.round(L.horizonY), kf: L.far.k, km: L.mid.k, kg: L.ground.k, particles: parts.length }));
  }
  if (!only || only === 'sheet') save(await pg.evaluate(pageParticles, { src: SRC, parts: PARTICLES }), path.join(ART, 'env_particles.png'));
  if (!only || only === 'seams') {
    const list = MOODS.flatMap(s => [['env/far_' + s, 1200, 720, 300, '#888'], ['env/mid_' + s, 1200, 300, 40, '#888'], ['env/ground_' + s, 1200, 260, 100, '#888']]);
    const sm = await pg.evaluate(pageSeams, { src: SRC, list }); save(sm.url, path.join(ART, 'env_seams.png')); console.log(sm.scores.join('\n'));
  }
  await b.close(); console.log('wrote', ART);
})().catch(e => { console.error(e); process.exit(1); });
