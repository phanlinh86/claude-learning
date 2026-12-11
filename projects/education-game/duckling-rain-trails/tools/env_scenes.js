// Bibi's Rain Trails: rainy back-garden environment recipe + preview scenes + seam test (Playwright + canvas).
// Run after tools/art_env.js:   node tools/env_scenes.js [filter]      (filter: e.g. "720x1556", "night", "sheet", "seams")
// Writes docs/art/env_<1556x720|960x720|720x1556>_<mood>.png, docs/art/env_seams.png, docs/art/env_particles.png.
// The previews run the real RT.Weather (game/js/weather.js) for 4 s per mood, so rain / ripples / fireflies are true to the game.
//
// RECIPE (render.js reproduces it; copy envLayout() + tileXs() + the 4 tables below verbatim — pure, no DOM, no requires):
//   L = envLayout(W, H, groundY)      (groundY = world.layout.groundY = the line Bibi's feet stand on)
//   L.wallY = groundY − L.band        (the foot of the garden wall = the back edge of the lawn)
//   a = weather.ambient. Every layer is uniformly scaled, so RT.Assets.exact(name, round(w·rs), round(h·rs)) can pre-render it.
//   1 sky    : vertical linear gradient a.skyTop (y 0) → a.skyBottom (y = L.wallY); fill the whole screen.
//              Then SKY_LILAC (#B58FC4) at alpha 0.55·a.skyLilac (y 0) → alpha 0 (y = 0.45·wallY) (sunset).
//   2 stars  : weather.stars, particles/star.svg size 2·r, alpha a.stars · tw.
//   3 sun / moon: p = L.sun(m) (crossfade the position between envFrom / env with envMix):
//              drawImage(sun.svg, p.x − p.s/2, p.y − p.s/2, p.s, p.s) alpha a.sun; moon.svg at L.sun('night') alpha a.moon.
//   4 clouds : k = L.cloudK, sprite 320k × 140k, all drift +6 px/s (x = ((c.x·W + t·6 + 320k) mod (W + 640k)) − 320k),
//              y = c.y = the sprite's vertical CENTRE (draw at y − 70k).
//              white : cloud_a / cloud_b at L.clouds[i] {x (fraction of W), y, v 'a'|'b'}, alpha a.clouds;
//              rain  : cloud_rain at L.rainClouds[i] {x, y}, alpha a.rainClouds (drawn after the white ones).
//   5 rainbow: rainbow.svg at L.rainbow {x, y, w, h} (top-left + size), alpha a.rainbow (only > 0.01). Drawn BEHIND the far
//              layer so it rises from behind the hills (the SVG's legs also fade out towards its bottom).
//   6 far    : tile far_m    (L.far.w × L.far.h) at x ∈ tileXs(L.far.x0, L.far.w, W), top y = L.far.y.   Parallax opt. camX·0.15
//   7 mid    : tile mid_m    (L.mid ...): wall foot (vb y 290) lands at wallY + 3; the gate (vb x 300) sits at
//              L.gateX (landscape 0.88·W: right of the bed; portrait 0.62·W).
//   8 ground : tile ground_m (L.ground ...): vb y 0 = wallY, vb y 150 = groundY; then fillRect(0, L.ground.fillY, W,
//              H − fillY) with LAWN[m] when the screen is taller than the tile.
//   (crossfade 6–8 per mood stack: draw envFrom's stack at 1, then env's stack at alpha envMix — geometry is identical.)
//   9 night gate lanterns (a.lamps 0..1): for every lantern l in L.lamps(W) (mid tiles × MID_LAMPS), with
//              globalCompositeOperation 'lighter': glow.svg centred on (l.x, l.y), size 170·km, alpha 0.6·lamps·flicker
//              (flicker = 0.94 + 0.06·sin(7t + l.x)); and a warm pool on the lawn: glow.svg centre (l.x, wallY + 0.3·(groundY −
//              wallY)), w 240·km, h 56·km, alpha 0.4·lamps. Restore 'source-over'. (mid_night bakes a small halo too.)
//  10 tint   : if a.tint, fillRect(0, 0, W, H) with it (a light colour wash over the backdrop only).
//  11 weather.particles with layer 'back' (ripples on the lawn / puddles, motes, petals, fireflies, twinkles) — then the
//              game (bed, Bibi, flower box …) — then weather.particles with layer 'front' (RAIN streaks + sunset drops:
//              they fall over the bed and Bibi, alpha ≤ 0.35, thinned to 30 % inside the keep boxes; and every burst).
//              Draw each: translate(x, y) · rotate(rot) · scale(flipX ?? 1, sy ?? 1) · sprite size × size centred;
//              p.tint → the white sprite tinted with p.color (multiply, as Assets.tinted).
//   Weather wiring: weather.resize(W, H, groundY, layout.keep) then weather.setGround(L.groundBand.y0, L.groundBand.y1,
//              L.puddles(W)) after every layout change. a.rain → audio rain loop gain; a.lamps → night crickets.
'use strict';
const fs = require('fs');
const path = require('path');

// sun / moon placement per mood: landscape x = fx·W, y = fy·wallY; portrait x = fx·W, y = top px or wallY − dy
const SUN_POS = {
  morning: { fx: 0.13, fy: 0.36 },   // pale, low at the left, in the drizzle
  noon: { fx: 0.66, fy: 0.13 },      // high behind the rain clouds (alpha 0.3)
  sunset: { fx: 0.9, fy: 0.4 },      // low at the right, the rainbow faces it
  night: { fx: 0.84, fy: 0.24 },     // moon upper right, below the HUD
};
const SUN_POS_PORT = { morning: { fx: 0.16, top: 60 }, noon: { fx: 0.6, top: 52 }, sunset: { fx: 0.84, dy: 470 }, night: { fx: 0.2, top: 60 } };
const LAMPS = [{ x: 199, y: 162 }, { x: 401, y: 162 }];   // = art_env.js MID_LAMPS (lantern glass centres, mid vb px)
const PUDDLES = [{ x: 150, y: 96, rx: 74, ry: 15 }, { x: 468, y: 62, rx: 50, ry: 10 }, { x: 760, y: 112, rx: 88, ry: 17 }, { x: 1040, y: 58, rx: 56, ry: 11 }];   // = art_env.js PUDDLES (ground vb px)
const LAWN = { morning: '#A2B587', noon: '#96AC88', sunset: '#A8AA7C', night: '#54626A' };   // = art_env.js LAWN

/** Pure layout of the environment layers for a W × H screen whose feet line is groundY.
 *  Returns { portrait, wallY, band, gateX, far, mid, ground: {k, w, h, x0, y[, fillY]}, cloudK, clouds[], rainClouds[],
 *  sun(m) → {x, y, s}, lamps(W) → [{x, y}], puddles(W) → [{x, y, rx, ry}], rainbow {x, y, w, h}, groundBand {y0, y1} }.
 *  Tile x positions: tileXs(layer.x0, layer.w, W). */
function envLayout(W, H, groundY) {
  const portrait = H > W;
  const band = portrait ? 180 : 150;                           // lawn visible between the wall foot and the feet line
  const wallY = Math.round(groundY - band);
  const kg = band / 150;                                       // ground: vb 0 → wallY, vb 150 → groundY
  const km = portrait ? 1.2 : 0.82;                            // mid: wall ≈ 120 px tall (landscape), 180 (portrait)
  const kf = portrait ? 1.3 : 0.84;                            // far
  const cx = W / 2;
  const far = { k: kf, w: 1200 * kf, h: 720 * kf, x0: cx - 600 * kf, y: wallY + 30 * kf - 720 * kf };
  // the gate (mid vb x 300) goes where the bed leaves the garden free: right of the bed (landscape) / 0.62·W (portrait)
  const gateX = portrait ? 0.62 * W : 0.88 * W;
  const mid = { k: km, w: 1200 * km, h: 300 * km, x0: gateX - 300 * km, y: wallY + 3 - 290 * km };
  const ground = { k: kg, w: 1200 * kg, h: 260 * kg, x0: cx - 600 * kg, y: groundY - 150 * kg };
  ground.fillY = ground.y + 258 * kg;
  const cloudK = portrait ? 0.75 : 0.62;
  const clouds = portrait
    ? [{ x: 0.04, y: 40, v: 'a' }, { x: 0.6, y: 70, v: 'b' }, { x: 0.06, y: wallY - 520, v: 'b' }]
    : [{ x: 0.30, y: wallY * 0.12, v: 'a' }, { x: 0.74, y: wallY * 0.3, v: 'b' }, { x: 0.02, y: wallY * 0.42, v: 'b' }];
  const rainClouds = portrait
    ? [{ x: 0.42, y: 30 }, { x: -0.12, y: 86 }, { x: 0.52, y: wallY - 500 }, { x: -0.1, y: wallY - 430 }]
    : [{ x: 0.12, y: wallY * 0.06 }, { x: 0.5, y: wallY * 0.1 }, { x: 0.84, y: wallY * 0.16 }, { x: 0.66, y: wallY * 0.4 }];
  const ks = portrait ? 0.9 : 1;
  const sun = m => {
    const s = (m === 'night' ? 150 : 190) * ks;
    if (!portrait) return { x: SUN_POS[m].fx * W, y: SUN_POS[m].fy * wallY, s };
    const p = SUN_POS_PORT[m]; return { x: p.fx * W, y: p.top != null ? p.top : wallY - p.dy, s };
  };
  const lamps = (Wd = W) => {
    const out = [];
    for (const tx of tileXs(mid.x0, mid.w, Wd)) for (const l of LAMPS) { const x = tx + l.x * km; if (x > -100 && x < Wd + 100) out.push({ x, y: mid.y + l.y * km }); }
    return out;
  };
  const puddles = (Wd = W) => {
    const out = [];
    for (const tx of tileXs(ground.x0, ground.w, Wd)) for (const p of PUDDLES) { const x = tx + p.x * kg; if (x > -p.rx * kg && x < Wd + p.rx * kg) out.push({ x, y: ground.y + p.y * kg, rx: p.rx * kg, ry: p.ry * kg }); }
    return out;
  };
  // rainbow.svg (1200 × 600, arc centre (600, 600), outer radius 560): R = the outer radius on screen
  const R = portrait ? 0.6 * W : Math.min(0.36 * W, 0.8 * wallY), rk = R / 560;
  const rcx = portrait ? 0.5 * W : 0.3 * W, rfoot = portrait ? wallY - 0.1 * W : wallY + 10;
  const rainbow = { x: rcx - 600 * rk, y: rfoot - 600 * rk, w: 1200 * rk, h: 600 * rk };
  const groundBand = { y0: wallY + 16 * kg, y1: groundY + 8 };
  return { portrait, wallY, band, gateX, far, mid, ground, cloudK, clouds, rainClouds, sun, lamps, puddles, rainbow, groundBand };
}
/** x positions to tile a layer of width tw whose reference tile starts at x0 so that [0, W) is covered. */
function tileXs(x0, tw, W) { const out = []; let x = x0 - Math.ceil((x0 + 0.01) / tw) * tw; for (; x < W; x += tw) out.push(x); return out; }

// placeholder UI layout (DESIGN §2, zero insets) — only for judging the previews: bubble, HUD, bed (600 × 400 · s), Bibi, flower box
function uiLayout(W, H) {
  const portrait = H > W, groundY = H - (portrait ? 30 : 18), F = 18;
  const hud = { x: W - 160, y: 0, w: 160, h: 96 };
  if (!portrait) {
    const bubble = { x: 24, y: 18, w: Math.min(560, W - 200 - 24), h: 122 };
    const top = bubble.y + bubble.h + 16 + F, bottom = groundY - 20 - F, mW = 180;
    const s = Math.min((bottom - top) / 400, (W - 48 - mW - 8 - 2 * F) / 600, 1.6);
    const gw = mW + 8 + 2 * F + 600 * s, gx = 24 + Math.max(0, (W - 48 - gw) / 2);
    const bed = { x: gx + mW + 8 + F, y: top + Math.max(0, (bottom - top - 400 * s) / 2), w: 600 * s, h: 400 * s, s };
    const bibi = { x: Math.max(130, gx + mW / 2), y: groundY - 6, h: 250 };
    const border = { x: 24, y: top, w: bed.x - F - 34, h: 70 };
    return { portrait, groundY, bubble, hud, bed, bibi, border, keep: [bed, bubble, hud] };
  }
  const bubble = { x: 24, y: 110, w: W - 48, h: 124 };
  const s = (W - 48 - 2 * F) / 600, bed = { x: 24 + F, y: bubble.y + bubble.h + 16 + F, w: 600 * s, h: 400 * s, s };
  const border = { x: W * 0.36, y: bed.y + bed.h + F + 12, w: W * 0.64 - 24, h: 70 };
  const bibi = { x: 120, y: groundY - 6, h: 210 };
  return { portrait, groundY, bubble, hud, bed, bibi, border, keep: [bed, bubble, hud] };
}

module.exports = { envLayout, tileXs, uiLayout, SUN_POS, SUN_POS_PORT, LAMPS, PUDDLES, LAWN };
if (require.main !== module) return;

// ----------------------------------------------------------------------------------------------------- previews
const { chromium } = require('playwright');
const { MOODS, SKY_LILAC, LAWN: LAWN_ART, PARTICLES } = require('./art_env.js');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const ART = path.join(ROOT, 'docs/art');
for (const m of MOODS) if (LAWN[m] !== LAWN_ART[m]) throw new Error(`LAWN.${m} ${LAWN[m]} ≠ art_env ${LAWN_ART[m]} — update the table`);
const RT = require('../tests/unit/load.js').load(['rng.js', 'weather.js']);
const NAMES = ['env/sun', 'env/moon', 'env/cloud_a', 'env/cloud_b', 'env/cloud_rain', 'env/glow', 'env/rainbow', ...MOODS.flatMap(s => ['far', 'mid', 'ground'].map(l => `env/${l}_${s}`)), ...PARTICLES.map(p => 'particles/' + p)];
const SRC = {}; for (const n of NAMES) SRC[n] = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n + '.svg')).toString('base64');
const VPS = [[1556, 720], [960, 720], [720, 1556]];
const PATHS = { morning: ['#E84A4A', '#3C8DE8', '#FFD23F'], noon: ['#4CC26B', '#FF9A2E', '#8E44AD'], sunset: ['#3C8DE8', '#FFD23F', '#E84A4A'], night: ['#FF9A2E', '#4CC26B', '#8E44AD'] };

function pageScene({ mood, W, H, L, U, src, amb, stars, parts, lilac, lawn, paths, sunP, moonP, lamps, tileXsSrc }) {
  const tileXs = eval('(' + tileXsSrc + ')');
  const load = s => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error('bad image ' + s.slice(0, 60))); i.src = s; });
  return (async () => {
    const im = {}; for (const k of Object.keys(src)) im[k] = await load(src[k]);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const night = mood === 'night';
    // 1 sky
    let gr = g.createLinearGradient(0, 0, 0, L.wallY); gr.addColorStop(0, amb.skyTop); gr.addColorStop(1, amb.skyBottom);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    if (amb.skyLilac > 0.01) { gr = g.createLinearGradient(0, 0, 0, L.wallY * 0.45); gr.addColorStop(0, `rgba(181,143,196,${0.55 * amb.skyLilac})`); gr.addColorStop(1, 'rgba(181,143,196,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, L.wallY); }
    // 2 stars
    for (const s of stars) { g.globalAlpha = amb.stars * s.tw; g.drawImage(im['particles/star'], s.x - s.r, s.y - s.r, 2 * s.r, 2 * s.r); }
    g.globalAlpha = 1;
    // 3 sun / moon
    if (amb.sun > 0.01) { g.globalAlpha = amb.sun; g.drawImage(im['env/sun'], sunP.x - sunP.s / 2, sunP.y - sunP.s / 2, sunP.s, sunP.s); }
    if (amb.moon > 0.01) { g.globalAlpha = amb.moon; g.drawImage(im['env/moon'], moonP.x - moonP.s / 2, moonP.y - moonP.s / 2, moonP.s, moonP.s); }
    g.globalAlpha = 1;
    // 4 clouds
    const k = L.cloudK;
    if (amb.clouds > 0.01) { g.globalAlpha = amb.clouds; for (const cl of L.clouds) g.drawImage(im['env/cloud_' + cl.v], cl.x * W, cl.y - 70 * k, 320 * k, 140 * k); }
    if (amb.rainClouds > 0.01) { g.globalAlpha = amb.rainClouds; for (const cl of L.rainClouds) g.drawImage(im['env/cloud_rain'], cl.x * W, cl.y - 70 * k, 320 * k, 140 * k); }
    // 5 rainbow
    if (amb.rainbow > 0.01) { g.globalAlpha = amb.rainbow; const r = L.rainbow; g.drawImage(im['env/rainbow'], r.x, r.y, r.w, r.h); }
    g.globalAlpha = 1;
    // 6–8 layers
    const lay = (name, Ly) => { for (const x of tileXs(Ly.x0, Ly.w, W)) g.drawImage(im[name], x, Ly.y, Ly.w + 0.5, Ly.h); };
    lay('env/far_' + mood, L.far); lay('env/mid_' + mood, L.mid); lay('env/ground_' + mood, L.ground);
    if (L.ground.fillY < H) { g.fillStyle = lawn; g.fillRect(0, L.ground.fillY, W, H - L.ground.fillY); }
    // 9 lanterns
    if (amb.lamps > 0.01) {
      g.save(); g.globalCompositeOperation = 'lighter'; const km = L.mid.k;
      for (const l of lamps) {
        g.globalAlpha = 0.6 * amb.lamps; const s = 170 * km; g.drawImage(im['env/glow'], l.x - s / 2, l.y - s / 2, s, s);
        g.globalAlpha = 0.4 * amb.lamps; const pw = 240 * km, ph = 56 * km, py = L.wallY + 0.3 * (U.groundY - L.wallY); g.drawImage(im['env/glow'], l.x - pw / 2, py - ph / 2, pw, ph);
      }
      g.restore();
    }
    // 10 tint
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
    // ---- placeholders: bubble, HUD, the garden bed, flower box, Bibi
    const rr = (x, y, w, h, r, fill, st, lw = 4) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); if (st) { g.lineWidth = lw; g.strokeStyle = st; g.stroke(); } };
    rr(U.bubble.x, U.bubble.y, U.bubble.w, U.bubble.h, 26, 'rgba(255,255,255,0.93)');
    rr(U.hud.x + 8, 12, U.hud.w - 24, 64, 20, 'rgba(255,255,255,0.9)');
    const b = U.bed, F = 18;
    g.save(); g.globalAlpha = 0.25; g.fillStyle = '#334'; g.beginPath(); g.roundRect(b.x - F + 4, b.y - F + 10, b.w + 2 * F, b.h + 2 * F, 26); g.fill(); g.restore();
    rr(b.x - F, b.y - F, b.w + 2 * F, b.h + 2 * F, 26, night ? '#6E5A44' : '#B98A5A', night ? '#4A3B2C' : '#8E6238', 4);
    rr(b.x, b.y, b.w, b.h, 16, night ? '#D3C8AF' : '#EFE2C6');
    if (night) { const rg = g.createRadialGradient(b.x + b.w / 2, b.y + b.h * 0.4, 10, b.x + b.w / 2, b.y + b.h * 0.4, b.w * 0.7); rg.addColorStop(0, 'rgba(255,217,138,0.22)'); rg.addColorStop(1, 'rgba(255,217,138,0)'); g.fillStyle = rg; g.fillRect(b.x, b.y, b.w, b.h); }
    // sample paths: three raindrop rows (answer colours) ending in a bud + one water-blue ribbon
    for (let i = 0; i < 3; i++) {
      const yy = b.y + b.h * (0.2 + i * 0.3);
      for (let x = 0.08; x < 0.86; x += 0.045) { const px = b.x + b.w * x, py = yy + Math.sin(x * 12 + i) * b.h * 0.05; g.beginPath(); g.arc(px, py, 7 * b.s, 0, 7); g.fillStyle = paths[i]; g.fill(); g.lineWidth = 2 * b.s; g.strokeStyle = '#FFFFFF'; g.stroke(); }
      g.beginPath(); g.arc(b.x + b.w * 0.08, yy + Math.sin(0.96 + i) * b.h * 0.05, 20 * b.s, 0, 7); g.fillStyle = paths[i]; g.fill(); g.lineWidth = 4 * b.s; g.strokeStyle = '#FFFFFF'; g.stroke();
      g.beginPath(); g.arc(b.x + b.w * 0.92, yy, 22 * b.s, 0, 7); g.fillStyle = paths[i]; g.fill();
    }
    g.lineCap = 'round'; g.strokeStyle = '#4FB3E8'; g.lineWidth = 20 * b.s; g.beginPath(); g.moveTo(b.x + b.w * 0.08, b.y + b.h * 0.2); g.lineTo(b.x + b.w * 0.4, b.y + b.h * 0.2 + Math.sin(0.4 * 12) * b.h * 0.05); g.stroke();
    // flower box (blue-grey wood) + Bibi blob
    const bd = U.border; rr(bd.x, bd.y + bd.h - 34, bd.w, 34, 8, '#8FA3AD', '#6B7F89', 3);
    const n = U.bibi; g.beginPath(); g.ellipse(n.x, n.y - n.h * 0.36, n.h * 0.32, n.h * 0.36, 0, 0, 7); g.fillStyle = '#FFF1C2'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#B8925A'; g.stroke();
    g.beginPath(); g.ellipse(n.x, n.y - n.h * 0.74, n.h * 0.3, n.h * 0.1, 0, 0, 7); g.fillStyle = '#4E9A9A'; g.fill();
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
    g.fillStyle = '#DCE8EE'; g.fillRect(0, 0, c.width, 120); g.fillStyle = '#1F2A52'; g.fillRect(0, 120, c.width, 120); g.fillStyle = '#AFC394'; g.fillRect(0, 240, c.width, 230);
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
    for (let i = 0; i < 7; i++) { await tint('petal', cols[i], 20 + i * 110, 356); await tint('confetti_a', cols[i], 20 + (i + 7) * 110, 356); }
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
    // the real weather: 4 s into the mood, with the keep boxes + puddles wired as render will
    const wx = new RT.Weather({ width: W, height: H, seed: 5 + mi, groundY: U.groundY, keep: U.keep });
    wx.setGround(L.groundBand.y0, L.groundBand.y1, L.puddles(W));
    wx.setWeather(mi, { instant: true }); for (let t = 0; t < 240; t++) wx.update(1 / 60);
    const amb = JSON.parse(JSON.stringify(wx.ambient)), parts = JSON.parse(JSON.stringify(wx.particles)), stars = JSON.parse(JSON.stringify(wx.stars));
    const Lp = { wallY: L.wallY, far: L.far, mid: L.mid, ground: L.ground, cloudK: L.cloudK, clouds: L.clouds, rainClouds: L.rainClouds, rainbow: L.rainbow };
    save(await pg.evaluate(pageScene, { mood: m, W, H, L: Lp, U, src: SRC, amb, stars, parts, lilac: SKY_LILAC, lawn: LAWN[m], paths: PATHS[m], sunP: L.sun(m), moonP: L.sun('night'), lamps: L.lamps(W), tileXsSrc: tileXs.toString() }), path.join(ART, `env_${vp}_${m}.png`));
    if (m === 'noon') console.log(vp, JSON.stringify({ groundY: U.groundY, wallY: L.wallY, kf: L.far.k, km: L.mid.k, kg: L.ground.k, bed: U.bed, particles: parts.length }));
  }
  if (!only || only === 'sheet') save(await pg.evaluate(pageParticles, { src: SRC, parts: PARTICLES }), path.join(ART, 'env_particles.png'));
  if (!only || only === 'seams') {
    const list = MOODS.flatMap(s => [['env/far_' + s, 1200, 720, 300, '#888'], ['env/mid_' + s, 1200, 300, 40, '#888'], ['env/ground_' + s, 1200, 260, 100, '#888']]);
    const sm = await pg.evaluate(pageSeams, { src: SRC, list }); save(sm.url, path.join(ART, 'env_seams.png')); console.log(sm.scores.join('\n'));
  }
  await b.close(); console.log('wrote', ART);
})().catch(e => { console.error(e); process.exit(1); });
