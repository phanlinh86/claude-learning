// Coco's Oasis Dots: desert-oasis environment recipe + preview scenes + seam test (Playwright + canvas).
// Run after tools/art_env.js:   node tools/env_scenes.js [filter]
// Writes docs/art/env_<1556x720|960x720|720x1556>_<mood>.png, docs/art/env_seams.png, docs/art/env_particles.png.
//
// RECIPE (render.js reproduces it; copy envLayout() + tileXs() verbatim — pure, no DOM, no requires):
//   L = envLayout(W, H, groundY)          (groundY = world.layout.groundY = the line Coco / the star map's poles stand on)
//   L.wallY = groundY − L.band            (where the camp's near shore meets the meadow tile: the back edge of the meadow)
//   1 sky   : vertical linear gradient SKY[m][0] (y 0) → SKY[m][1] (y = L.wallY), fill the whole screen.
//             autumn: then a second gradient SKY_LILAC (#C6A0C8) alpha 0.55·ambient.skyLilac at y 0 → alpha 0 at
//             y = 0.45·wallY (source-over).
//   2 stars : (winter, ambient.stars) small twinkling particles/star.svg (6–14 px) in the top 45 % of the screen.
//   3 sun / moon: L.sun = {x, y, s} per mood: drawImage(sun.svg, x − s/2, y − s/2, s, s) alpha ambient.sun;
//             moon.svg the same at L.sun('winter') (its s is already smaller), alpha ambient.moon. Positions: SUN_POS
//             (landscape: fractions of W and of wallY) / SUN_POS_PORT (portrait), see L.sun(m).
//   4 clouds: cloud_a / cloud_b (320×140, k = L.cloudK) at L.clouds[i] = {x (fraction of W), y (px), v 'a'|'b'};
//             alpha ambient.clouds × CLOUD_ALPHA[m]; drift slowly (+6 px/s, wrap at W + 320k). Night: skip.
//   5 far   : tile far_m   (L.far.w × L.far.h) at x ∈ tileXs(L.far.x0, L.far.w, W), top y = L.far.y
//             (far base vb 720 lands at wallY + 30·kf, hidden behind the oasis). Parallax optional: x0 −= camX·0.15.
//   6 mid   : tile far → mid_m  (L.mid ...): oasis bases (vb y 290) land at wallY + 3.          Parallax: camX·0.5.
//   7 ground: tile ground_m (L.ground ...): vb y 0 = wallY, vb y 150 = groundY; then
//             fillRect(0, L.ground.fillY, W, H − fillY) with ROAD[m] (= deep sand) when the screen is taller than the tile.
//   8 winter glows (ambient.lamps 0..1): for every glow head in L.lamps(W) (mid tiles × MID_LAMPS = tent door + 2 lanterns):
//             globalCompositeOperation 'lighter', alpha 0.55·lamps: glow.svg centred on the head, size 150·km;
//             plus a light pool on the meadow: glow.svg squashed, centre (lampX, wallY + 0.35·(groundY − wallY)),
//             w 220·km, h 60·km, alpha 0.45·lamps. Restore 'source-over'. (the mid SVG already bakes small halos and the lit tent door)
//   Every layer is uniformly scaled (k) so OD.Assets.exact(name, round(w·rs), round(h·rs)) can pre-render it once.
//   Mood crossfade: draw both moods' layer stacks with alpha (1 − mix) / mix, or crossfade per layer (geometry is
//   identical in all moods, only colours change, so a per-layer crossfade looks clean).
'use strict';
const fs = require('fs');
const path = require('path');

// sun / moon placement per mood: x = fx·W, y = fy·wallY, size s = SUN_SIZE·k (k = 1 landscape, 0.9 portrait)
const SUN_POS = {   // = render.js SUN_POS (summer / winter sit in the gap between the bubble and the HUD)
  spring: { fx: 0.16, fy: 0.34, sun: 1, moon: 0 },     // low at the left, over the mesa (Coco's column)
  summer: { fx: 0.53, fy: 0.13, sun: 1, moon: 0 },     // high, big and bright
  autumn: { fx: 0.89, fy: 0.38, sun: 1, moon: 0 },     // low at the right, golden
  winter: { fx: 0.53, fy: 0.16, sun: 0, moon: 1 },     // the big moon
};
// portrait: the tile wall covers the sky and the dunes reach right up to its bottom edge, so a low sun (y = wallY − dy)
// would hide behind it; every sun / moon peeks out at the top above the speech bubble (y = top px).
const SUN_POS_PORT = {
  spring: { fx: 0.2, top: 60 }, summer: { fx: 0.2, top: 58 }, autumn: { fx: 0.44, top: 58 }, winter: { fx: 0.2, top: 60 },
};
const CLOUD_ALPHA = { spring: 0.75, summer: 1, autumn: 0.6, winter: 0 };

/** Pure layout of the environment layers for a W × H screen whose sidewalk line (feet line) is groundY.
 *  Returns { wallY, band, far, mid, ground: {k, w, h, x0, y[, fillY]}, cloudK, clouds[], sun(m) → {x, y, s},
 *  lamps(W) → [{x, y}] }. Tile x positions: tileXs(layer.x0, layer.w, W). */
function envLayout(W, H, groundY) {
  const portrait = H > W;
  const band = portrait ? 180 : 150;                           // paving visible above groundY
  const wallY = Math.round(groundY - band);
  const kg = band / 150;                                       // ground: vb 0 → wallY, vb 150 → groundY
  const km = portrait ? 1.2 : 0.82;                            // mid: houses ≈ 245 px tall (landscape)
  const kf = portrait ? 1.3 : 0.84;                           // far: landscape kept low so the sky stays open
  const cx = W / 2;
  const far = { k: kf, w: 1200 * kf, h: 720 * kf, x0: cx - 600 * kf, y: wallY + 30 * kf - 720 * kf };
  // portrait: the row is shifted so vb x ≈ −130…470 shows (camel, tent, lantern post, well, saguaro) below the tile wall
  const mid = { k: km, w: 1200 * km, h: 300 * km, x0: portrait ? 0.72 * W - 300 * km : cx - 600 * km, y: wallY + 3 - 290 * km };
  const ground = { k: kg, w: 1200 * kg, h: 260 * kg, x0: cx - 600 * kg, y: groundY - 150 * kg };
  ground.fillY = ground.y + 258 * kg;
  const cloudK = portrait ? 0.75 : 0.62;
  const clouds = portrait
    ? [{ x: 0.08, y: wallY * 0.16, v: 'a' }, { x: 0.62, y: wallY * 0.26, v: 'b' }, { x: 0.30, y: wallY * 0.44, v: 'b' }]
    : [{ x: 0.30, y: wallY * 0.30, v: 'a' }, { x: 0.74, y: wallY * 0.36, v: 'b' }, { x: 0.02, y: wallY * 0.12, v: 'b' }];
  const ks = portrait ? 0.9 : 1;
  const sun = m => {
    const s = (m === 'winter' ? 150 : 190) * ks;
    if (!portrait) return { x: SUN_POS[m].fx * W, y: SUN_POS[m].fy * wallY, s };
    const p = SUN_POS_PORT[m]; return { x: p.fx * W, y: p.top != null ? p.top : wallY - p.dy, s };
  };
  const lamps = (Wd = W) => {
    const out = [], LAMPS = [{ x: 150, y: 262 }, { x: 40, y: 214 }, { x: 292, y: 214 }];   // = art_env.js MID_LAMPS (tent door, tent lantern, well lantern)
    for (const tx of tileXs(mid.x0, mid.w, Wd)) for (const l of LAMPS) { const x = tx + l.x * km; if (x > -100 && x < Wd + 100) out.push({ x, y: mid.y + l.y * km }); }
    return out;
  };
  return { portrait, wallY, band, far, mid, ground, cloudK, clouds, sun, lamps };
}
/** x positions to tile a layer of width tw whose reference tile starts at x0 so that [0, W) is covered. */
function tileXs(x0, tw, W) { const out = []; let x = x0 - Math.ceil((x0 + 0.01) / tw) * tw; for (; x < W; x += tw) out.push(x); return out; }

// placeholder UI layout (DESIGN §2, zero insets) — only for judging the previews
function uiLayout(W, H) {
  const portrait = H > W, groundY = H - (portrait ? 30 : 18);
  if (!portrait) {
    const bubble = { x: 24, y: 18, w: Math.min(560, W - 200 - 24), h: 122 };
    const top = bubble.y + bubble.h + 16, bot = groundY - 40;
    const colL = 270, avail = W - colL - 170;
    let h = bot - top, w = h * 1.5; if (w > avail) { w = avail; h = w / 1.5; }
    const canvas = { x: colL + (avail - w) / 2, y: top + (bot - top - h) / 2, w, h };
    return { portrait, groundY, bubble, canvas, coco: { x: 130, y: groundY - 6, h: 250 }, pot: { x: W - 90, y: groundY - 2 } };
  }
  const bubble = { x: 24, y: 110, w: W - 48, h: 124 };
  const w = W - 40, h = w / 1.5 * 1.12;
  const canvas = { x: 20, y: bubble.y + bubble.h + 24, w, h };
  return { portrait, groundY, bubble, canvas, coco: { x: 110, y: groundY - 6, h: 210 }, pot: { x: W - 90, y: groundY - 2 } };
}

module.exports = { envLayout, tileXs, uiLayout, SUN_POS, SUN_POS_PORT, CLOUD_ALPHA };
if (require.main !== module) return;

// ----------------------------------------------------------------------------------------------------- previews
const { chromium } = require('playwright');
const { MOODS, SKY, SKY_LILAC, ROAD } = require('./art_env.js');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const ART = path.join(ROOT, 'docs/art');
const PARTS = ['mote', 'sparkle', 'petal', 'butterfly', 'leaf_a', 'leaf_b', 'wisp', 'star', 'snowflake', 'feather', 'dot', 'splash', 'puff', 'dust', 'confetti_a', 'confetti_b', 'bubble'];
const NAMES = ['env/sun', 'env/moon', 'env/cloud_a', 'env/cloud_b', 'env/glow', ...MOODS.flatMap(s => ['far', 'mid', 'ground'].map(l => `env/${l}_${s}`)), ...PARTS.map(p => 'particles/' + p)];
if (fs.existsSync(path.join(A, 'characters/coco_idle.svg'))) NAMES.push('characters/coco_idle');
const SRC = {}; for (const n of NAMES) SRC[n] = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n + '.svg')).toString('base64');
const VPS = [[1556, 720], [960, 720], [720, 1556]];
const DOTS = { spring: ['#E84A4A', '#3C8DE8', '#FFD23F'], summer: ['#4CC26B', '#FF9A2E', '#8E44AD'], autumn: ['#3C8DE8', '#FFD23F', '#E84A4A'], winter: ['#FF9A2E', '#4CC26B', '#8E44AD'] };

function pageScene({ mood, W, H, L, U, src, sky, lilac, road, dots, sunP, lamps, cloudA, tileXsSrc }) {
  const tileXs = eval('(' + tileXsSrc + ')');
  const load = s => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error('bad image ' + s.slice(0, 60))); i.src = s; });
  return (async () => {
    const im = {}; for (const k of Object.keys(src)) im[k] = await load(src[k]);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const night = mood === 'winter';
    // 1 sky
    let gr = g.createLinearGradient(0, 0, 0, L.wallY); gr.addColorStop(0, sky[0]); gr.addColorStop(1, sky[1]);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    if (mood === 'autumn') { gr = g.createLinearGradient(0, 0, 0, L.wallY * 0.45); gr.addColorStop(0, lilac + '8C'); gr.addColorStop(1, lilac + '00'); g.fillStyle = gr; g.fillRect(0, 0, W, L.wallY); }
    // 2 stars
    if (night) for (let i = 0; i < 26; i++) { const s = 6 + (i * 7) % 9, x = ((i * 0.6180339) % 1) * W, y = 20 + ((i * 0.381966 * 3.7) % 1) * H * 0.45; g.globalAlpha = 0.55 + (i % 3) * 0.2; g.drawImage(im['particles/star'], x, y, s, s); }
    g.globalAlpha = 1;
    // 3 sun / moon
    g.drawImage(im[night ? 'env/moon' : 'env/sun'], sunP.x - sunP.s / 2, sunP.y - sunP.s / 2, sunP.s, sunP.s);
    // 4 clouds
    if (cloudA > 0) { g.globalAlpha = cloudA; for (const cl of L.clouds) g.drawImage(im['env/cloud_' + cl.v], cl.x * W, cl.y, 320 * L.cloudK, 140 * L.cloudK); g.globalAlpha = 1; }
    // 5–7 layers
    const lay = (name, Ly) => { for (const x of tileXs(Ly.x0, Ly.w, W)) g.drawImage(im[name], x, Ly.y, Ly.w + 0.5, Ly.h); };
    lay('env/far_' + mood, L.far); lay('env/mid_' + mood, L.mid); lay('env/ground_' + mood, L.ground);
    if (L.ground.fillY < H) { g.fillStyle = road; g.fillRect(0, L.ground.fillY, W, H - L.ground.fillY); }
    // 8 lamps
    if (night) {
      g.save(); g.globalCompositeOperation = 'lighter';
      for (const l of lamps) {
        g.globalAlpha = 0.55; const s = 150 * L.mid.k; g.drawImage(im['env/glow'], l.x - s / 2, l.y - s / 2, s, s);
        g.globalAlpha = 0.45; const pw = 220 * L.mid.k, ph = 60 * L.mid.k, py = L.wallY + 0.35 * (U.groundY - L.wallY); g.drawImage(im['env/glow'], l.x - pw / 2, py - ph / 2, pw, ph);
      }
      g.restore();
    }
    // ---- placeholders: bubble, HUD, star map, Coco
    const rr = (x, y, w, h, r, fill, st, lw = 4) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); if (st) { g.lineWidth = lw; g.strokeStyle = st; g.stroke(); } };
    rr(U.bubble.x, U.bubble.y, U.bubble.w, U.bubble.h, 26, 'rgba(255,255,255,0.93)');
    rr(W - 160, 16, 144, 64, 20, 'rgba(255,255,255,0.9)');
    // the tile wall (the real OD.SandArt.drawBoard when sand_art.js loaded, else a flat placeholder), centred, ≈ 60 % wide
    let cv = U.canvas;
    if (!U.portrait) { const bw = W * 0.6, bh = Math.min(bw / 1.5, U.groundY - 70 - (U.bubble.y + U.bubble.h + 30)); cv = { x: (W - bh * 1.5) / 2, y: U.bubble.y + U.bubble.h + 30, w: bh * 1.5, h: bh }; }
    const SA = window.OD && window.OD.SandArt, box = { x: cv.x, y: cv.y, w: cv.w, h: cv.h, frame: 16 };
    let drew = false;
    if (SA) { try { SA.drawBoard(g, box, { groundY: U.groundY, night: night ? 1 : 0, winter: night ? 1 : 0, season: mood, time: 0.5 }); drew = true; } catch (e) { console.log('drawBoard: ' + e.message); } }
    if (!drew) rr(cv.x, cv.y, cv.w, cv.h, 10, '#1F4F5B', '#C29A62', 8);
    // sample: water streams + answer-colour pebble dots (board px 600 × 400)
    const s2 = cv.w / 600, pts = [[150, 110], [430, 90], [500, 280], [200, 310]];
    g.save(); g.translate(cv.x, cv.y); g.scale(s2, s2);
    let okLines = false;
    if (SA) { try { SA.drawChalkLine(g, pts[0][0], pts[0][1], pts[1][0], pts[1][1], 1, { seed: 1, time: 0.5 }); SA.drawChalkLine(g, pts[1][0], pts[1][1], pts[2][0], pts[2][1], 1, { seed: 2, time: 0.5 }); okLines = true; } catch (e) { /* placeholder */ } }
    if (!okLines) { g.lineCap = 'round'; for (const [lw, col] of [[18, 'rgba(110,205,230,0.30)'], [9, 'rgba(160,228,245,0.75)'], [4, '#F0FCFF']]) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(...pts[0]); g.lineTo(...pts[1]); g.lineTo(...pts[2]); g.stroke(); } }
    const names = { '#E84A4A': 'red', '#3C8DE8': 'blue', '#FFD23F': 'yellow', '#4CC26B': 'green', '#FF9A2E': 'orange', '#8E44AD': 'purple' };
    const cdot = (x, y, col, st2) => {
      if (SA) { try { SA.drawDot(g, x, y, col ? { kind: 'color', value: names[col] } : null, st2, { time: 0.5, mode: 'pick' }); return; } catch (e) { /* placeholder */ } }
      g.beginPath(); g.arc(x, y, st2 === 'done' ? 12 : 34, 0, 7); g.fillStyle = col || '#BFEFF5'; g.fill(); if (col) { g.lineWidth = 5; g.strokeStyle = '#FFF3DA'; g.stroke(); }
    };
    cdot(pts[2][0], pts[2][1], dots[0], 'active'); cdot(pts[3][0], pts[3][1], dots[1], 'decoy'); cdot(320, 210, dots[2], 'decoy');
    cdot(pts[0][0], pts[0][1], null, 'done'); cdot(pts[1][0], pts[1][1], null, 'done');
    g.restore();
    // Coco (the real idle SVG when present)
    const n = U.coco;
    if (im['characters/coco_idle']) { const sz = n.h * 1.14; g.drawImage(im['characters/coco_idle'], n.x - sz / 2, n.y - sz * 292 / 300, sz, sz); }
    else { g.beginPath(); g.ellipse(n.x, n.y - n.h * 0.38, n.h * 0.34, n.h * 0.38, 0, 0, 7); g.fillStyle = '#FFF1DC'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#6B4630'; g.stroke(); }
    // a few particles
    const pk = { spring: ['petal', 'butterfly', 'petal'], summer: ['sparkle', 'mote', 'sparkle'], autumn: ['leaf_a', 'leaf_b', 'wisp'], winter: ['snowflake', 'star', 'snowflake'] }[mood];
    for (let i = 0; i < 12; i++) { const p = im['particles/' + (i % 4 === 3 ? 'dust' : pk[i % 3])], s = 16 + (i % 4) * 5, x = (i * 0.618 % 1) * W, y = 150 + ((i * 0.37) % 1) * (L.wallY - 120); g.drawImage(p, x, y, s, s); }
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
    g.fillStyle = '#79C3EC'; g.fillRect(0, 0, c.width, 120); g.fillStyle = '#1F2A52'; g.fillRect(0, 120, c.width, 120); g.fillStyle = '#D9D2C5'; g.fillRect(0, 240, c.width, 230);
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
    for (let i = 0; i < 7; i++) { await tint('dot', cols[i], 20 + i * 110, 356); await tint('splash', cols[i], 20 + (i + 7) * 110, 356); }
    return c.toDataURL('image/png');
  })();
}

(async () => {
  fs.mkdirSync(ART, { recursive: true });
  const b = await chromium.launch(); const pg = await b.newPage();
  await pg.setContent('<html><body style="margin:0"></body></html>');
  pg.on('console', m => { if (/drawBoard/.test(m.text())) console.log('page:', m.text()); });
  // the real board / dots / streams (sand_art.js is Node- and browser-safe at load); a broken file just means placeholders
  try { await pg.addScriptTag({ path: path.join(ROOT, 'game/js/sand_art.js') }); } catch (e) { console.log('sand_art.js not loaded:', e.message); }
  const save = (url, file) => fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  const only = process.argv[2];
  const { CLOUD_ALPHA: CA } = module.exports;
  for (const [W, H] of VPS) for (const m of MOODS) {
    const vp = `${W}x${H}`; if (only && !`${vp}_${m}`.includes(only)) continue;
    const U = uiLayout(W, H), L = envLayout(W, H, U.groundY);
    const Lp = { wallY: L.wallY, far: L.far, mid: L.mid, ground: L.ground, cloudK: L.cloudK, clouds: L.clouds };
    save(await pg.evaluate(pageScene, { mood: m, W, H, L: Lp, U, src: SRC, sky: SKY[m], lilac: SKY_LILAC, road: ROAD[m], dots: DOTS[m], sunP: L.sun(m), lamps: L.lamps(W), cloudA: CA[m], tileXsSrc: tileXs.toString() }), path.join(ART, `env_${vp}_${m}.png`));
    if (m === 'summer') console.log(vp, JSON.stringify({ groundY: U.groundY, wallY: L.wallY, kf: L.far.k, km: L.mid.k, kg: L.ground.k }));
  }
  if (!only || only === 'sheet') save(await pg.evaluate(pageParticles, { src: SRC, parts: PARTS }), path.join(ART, 'env_particles.png'));
  if (!only || only === 'seams') {
    const list = MOODS.flatMap(s => [['env/far_' + s, 1200, 720, 300, SKY[s][1]], ['env/mid_' + s, 1200, 300, 40, SKY[s][1]], ['env/ground_' + s, 1200, 260, 100, '#888']]);
    const sm = await pg.evaluate(pageSeams, { src: SRC, list }); save(sm.url, path.join(ART, 'env_seams.png')); console.log(sm.scores.join('\n'));
  }
  await b.close(); console.log('wrote', ART);
})().catch(e => { console.error(e); process.exit(1); });
