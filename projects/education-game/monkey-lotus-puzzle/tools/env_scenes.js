// Tibu's Lotus Pond Puzzle: JUNGLE LOTUS POND environment RECIPE + preview scenes + seam test (Playwright + canvas).
// Run after tools/art_env.js:   node tools/env_scenes.js [filter]      (filter e.g. "winter", "720x1556", "seams", "sheet", "env")
// Writes docs/art/env_<1556x720|960x720|720x1556>_<season>.png (the REAL game: render.js + weather.js + the current world /
// puzzle art, booted with ?autostart=1&mute=1&novoice=1&level=<season>), docs/art/env_bare_<vp>_<season>.png (the backdrop only:
// the same renderer with an empty round), docs/art/env_seams.png, docs/art/env_particles.png.
//
// ================================== RECIPE (render.js copies this; all numbers are logical px) ==================
// render.js pastes envLayout / tileXs verbatim (pure, no DOM, no requires) plus the colour tables printed by tools/art_env.js
// (WATER_BOTTOM, SHIMMER, FAR_FILL, BANK; SKY = the weather's skies as a fallback).
//   * MOODS = spring | summer | autumn (rainy) | winter (misty) (weather 0..3) → tiles env/{far,mid,ground}_<season>.svg.
//   * One jungle seen from the side: far = hazy hills, emergent trees, a far waterfall (transparent above y 360, opaque from
//     y 600); mid = palms, bananas, elephant ears, ferns, blossom trees standing on the far bank (plant base MID_BASE y 212,
//     opaque from y 196); ground = the mossy BANK strip (top edge y ≈ 28) over the calm jade-teal POND (water line GROUND_LINE
//     y 56 → the tile bottom; filled below with WATER_BOTTOM[m]).
//
//   L = RECIPE.envLayout(W, H, ins, ui)   ins = safe-area insets (may be omitted); ui = world.layout (board, bubble, hud,
//                                         tray.rows, item, tibu, frame) → exact; without ui the spots are estimated. Cache key:
//                                         W, H, ins, board x/y/w/h, tray.rows[0].line.
//   shoreY  = the WATER LINE on screen (= ground y 56): max(board bottom + frame + 34, 0.62 H landscape / 0.60 H portrait),
//             but ≤ tray.rows[0].line − 0.75 item (the first pond row is always on the water) and ≤ H − 90. L.water = {y0: shoreY,
//             y1: H} → render passes it to weather.setWater (rain rings / summer glints on the pond).
//   ground  : tile ground_m (1200·kg × 260·kg, kg 1 landscape / 1.15 portrait) at y = shoreY − 56·kg, x0 = W/2 − 600·kg, plain
//             repeat (not mirrored); then fillRect(0, fillY = ground.y + 258·kg, W, H − fillY) with WATER_BOTTOM[m].
//   mid     : tile mid_m (1200·km × 300·km) with its plant base (y 212) at midBase = shoreY − 22·kg; odd tiles MIRRORED.
//   far     : tile far_m (1200·kf × 720·kf) with its hill top (y 430) at hillTop = midBase − 150·km (landscape) or
//             max(ins.top + 150, board top − 26·kf) (portrait: the crowns peek out above the board); odd tiles MIRRORED.
//   gap     : when gap.y1 > gap.y0 (the far tile ends above the mid's opaque band: tall portraits) fill [gap.y0, gap.y1] with the
//             FAR_FILL[m] gradient right after the far tiles.
//   sky     : gradient skyY0 (= ins.top) → skyY1 (= shoreY): ambient skyTop → skyMid → skyBottom; fill the whole screen first.
//   sun     = { x, y, size }: landscape centred in the free column right of the board below the HUD; portrait in the gap between
//             the bubble and the board, right side. Draw env/sun.svg + a warm glow with alpha ambient.sunA (summer +8 % and 6 px
//             higher); the pale winter sun = env/moon.svg at the same spot with alpha ambient.moonA; sunbeams (ambient.rays ×
//             sunA, colour raysColor, 'lighter') fan down-left from it.
//   clouds  = { y0, y1, s }: weather clouds drift at y0…y1 (upper sky), sprite 300 × 160 at scale c.s · s / 0.6.
//   mist    = [y far, y mid, y water]: with ambient.mist > 0 draw a soft drifting fog band after the far layer, after the mid layer
//             and after the ground (half heights 46·kf, 40·km, 30·kg; strengths mist, 0.85 mist, 0.7 mist).
//   nearBank= Tibu's feet {x, y, h}: render draws a mossy corner of the bank (moss cap, earthy side, pebbles, grass, a reed clump,
//             a slow ripple ring) under Tibu in the backdrop (BANK[m] colours; right edge x + 0.44 h, top y − 0.035 h).
//   TINT    : ambient.tint over the whole backdrop LAST (the board, pieces, Tibu, leaves are drawn after it: answers never dim).
//   Pond rows (render, not the RECIPE): for every world line a soft SHIMMER[m] band (radial, 0.2 item tall) along ln.y from
//   ln.x0 − 0.35 item to the rock's right edge + 0.25 item, with drifting white highlight dashes; weather kind 'ring' particles
//   (rain on the pond) are stroked as flattened ellipses (r × 0.32 r) in SHIMMER[m].
//   Scale rule: far / mid ×1.36 on tall portrait (H/W > 1.6), ×1.15 on other portrait; every layer is uniformly scaled so
//   LP.Assets.exact(name, round(w·rs), round(h·rs)) can pre-render it once. Season crossfade: draw both seasons' stacks with
//   alpha 1 / mix (same geometry).
// =================================================================================================================
'use strict';
const fs = require('fs');
const path = require('path');
const ENV = require('./art_env.js');

const TILE = { far: [1200, 720], mid: [1200, 300], ground: [1200, 260] };
const FAR_HILLTOP = 430, FAR_OPAQUE = 600, MID_BASE = 212, MID_OPAQUE = 196, GROUND_LINE = 56, BANK_TOP = 28;
/** Pure layout of the jungle-pond layers for a W × H screen. ins = safe-area insets; ui = world.layout (optional: board, bubble,
 *  hud, tray.rows, item, tibu) → the water line sits above the first pond row and below the board; without ui it is estimated. */
function envLayout(W, H, ins, ui) {
  ins = ins || { top: 0, left: 0, right: 0, bottom: 0 };
  const portrait = H > W, tall = H / W > 1.6;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const kp = portrait ? (tall ? 1.36 : 1.15) : 1;          // skill rule: background layers ×1.36 on tall portrait
  const kf = kp, km = kp, kg = portrait ? 1.15 : 1;
  const fr = (ui && ui.frame) || 22, item = (ui && ui.item) || 112;
  const B = ui && ui.board, rows = (ui && ui.tray && ui.tray.rows) || [], row0 = rows[0];
  const boardT = B ? B.y - fr : (portrait ? 0.24 * H : ins.top + 26);
  const boardB = B ? B.y + B.h + fr : (portrait ? 0.6 * H : 0.6 * H);
  // the WATER LINE (far bank front edge = ground y GROUND_LINE): just under the board, always above the first pond row
  let shoreY = Math.round(Math.max(boardB + 34, H * (portrait ? 0.6 : 0.62)));
  if (row0 && row0.line) shoreY = Math.min(shoreY, Math.round(row0.line - 0.75 * item));
  shoreY = Math.min(shoreY, H - ins.bottom - 90);
  const midBase = shoreY - 22 * kg;                         // the far-bank plants stand just behind the bank's top edge
  const hillTop = portrait ? Math.max(ins.top + 150, boardT - 26 * kf) : midBase - 150 * km;
  const far = { k: kf, w: 1200 * kf, h: 720 * kf, x0: Math.round(W / 2 - 600 * kf), y: Math.round(hillTop - FAR_HILLTOP * kf) };
  const mid = { k: km, w: 1200 * km, h: 300 * km, x0: Math.round((ins.left || 0) + 40 - 70 * km), y: Math.round(midBase - MID_BASE * km) };
  const ground = { k: kg, w: 1200 * kg, h: 260 * kg, x0: Math.round(W / 2 - 600 * kg), y: shoreY - GROUND_LINE * kg };
  ground.fillY = ground.y + 258 * kg;
  // the gap between the far tile's bottom and the mid tile's opaque band (tall portraits): FAR_FILL gradient
  const gap = { y0: Math.round(far.y + 720 * kf) - 1, y1: Math.round(mid.y + (MID_OPAQUE + 4) * km) };
  const bankTop = shoreY - (GROUND_LINE - BANK_TOP) * kg;
  // the sun: landscape in the free column right of the board (below the HUD); portrait in the gap bubble → board, right side
  const hud = ui && ui.hud ? ui.hud : { x: W - ins.right - 160, y: ins.top, w: 160, h: 96 };
  const hudB = hud.y + hud.h;
  let sun, clouds;
  if (!portrait) {
    const bx = B ? B.x + B.w + fr : W - ins.right - Math.max(170, 0.2 * W);
    const x0 = bx + 8, x1 = W - ins.right - 4;
    if (x1 - x0 >= 100) { const s = clamp((x1 - x0) * 0.62, 72, 124); sun = { x: (x0 + x1) / 2, y: Math.max(hudB + s * 0.62, ins.top + 70), size: s }; }
    else {   // no free column: in the sky strip above the board, between the bubble and the HUD
      const bub = ui && ui.bubble ? ui.bubble : { x: ins.left + 12, y: ins.top + 18, w: 206, h: 168 };
      const s = clamp((boardT - ins.top) * 0.8, 60, 100), xa = bub.x + bub.w + s * 0.7, xb = hud.x - s * 0.7;
      sun = { x: xb > xa ? xa + 0.62 * (xb - xa) : (W - ins.right) * 0.6, y: Math.max(ins.top + s * 0.55, (ins.top + boardT) / 2), size: s };
    }
    clouds = { y0: ins.top + 40, y1: Math.max(ins.top + 60, hillTop - 50), s: 0.5 };
  } else {
    const bub = ui && ui.bubble ? ui.bubble : { x: 24, y: ins.top + 110, w: W - 48, h: 124 };
    const g0 = bub.y + bub.h + 6, g1 = Math.max(g0 + 40, boardT - 4);
    const s = clamp((g1 - g0) * 0.85, 64, 104);
    sun = { x: W - ins.right - Math.max(70, 0.17 * W), y: g0 + Math.min(s * 0.62, (g1 - g0) * 0.48), size: s };
    clouds = { y0: ins.top + 36, y1: Math.max(ins.top + 60, boardT - 60), s: 0.46 };
  }
  // the near bank under Tibu (a mossy corner of the bank at the bottom left: Tibu's feet stand on its top)
  const tb = ui && ui.tibu ? ui.tibu : { x: ins.left + 118, y: H - ins.bottom - 18, h: 230 };
  const nearBank = { x: tb.x, y: tb.y, h: tb.h };
  return { portrait, tall, kp, shoreY, waterY: shoreY, bankTop, midBase, hillTop, horizonY: shoreY, skyY0: ins.top, skyY1: shoreY,
    far, mid, ground, gap, sun, clouds, nearBank,
    mist: [hillTop + 80 * kf, midBase - 70 * km, shoreY + 10 * kg],
    water: { y0: shoreY, y1: H } };
}
/** x positions to tile a layer of width tw whose reference tile starts at x0 so that [0, W) is covered. */
function tileXs(x0, tw, W) { const out = []; let x = x0 - Math.ceil((x0 + 0.01) / tw) * tw; for (; x < W; x += tw) out.push(x); return out; }

const RECIPE = {
  MOODS: ENV.MOODS, SKY: ENV.SKY, WATER_BOTTOM: ENV.WATER_BOTTOM, SHIMMER: ENV.SHIMMER, FAR_FILL: ENV.FAR_FILL, BANK: ENV.BANK,
  TILE, FAR_HILLTOP, FAR_OPAQUE, MID_BASE, MID_OPAQUE, GROUND_LINE, BANK_TOP, envLayout, tileXs,
};
module.exports = { RECIPE, envLayout, tileXs };
if (require.main !== module) return;

// ----------------------------------------------------------------------------------------------------- previews
const { chromium } = require('playwright');
const serve = require('../tests/e2e/serve.js');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const ART = path.join(ROOT, 'docs/art');
const MOODS = ENV.MOODS;
const PARTS = ENV.PARTICLE_NAMES;
const VPS = [[1556, 720], [960, 720], [720, 1556]];
const save = (buf, file) => fs.writeFileSync(file, buf);

function pageSeams({ src, list }) {
  const load = s => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('bad image')); i.src = s; });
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
function pageSheet({ src, parts, extras }) {
  const load = s => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('bad image')); i.src = s; });
  return (async () => {
    const c = document.createElement('canvas'); c.width = parts.length * 92 + 40; c.height = 620; const g = c.getContext('2d');
    const bands = ['#BFE3EE', '#9FCFC4', '#F6EBDC']; bands.forEach((b, i) => { g.fillStyle = b; g.fillRect(0, i * 100, c.width, 100); });
    g.fillStyle = '#E9E2D6'; g.fillRect(0, 300, c.width, 320);
    let x = 20;
    for (const p of parts) { const im = await load(src['particles/' + p]); const k = 76 / Math.max(im.width, im.height); for (let b = 0; b < 3; b++) g.drawImage(im, x + (80 - im.width * k) / 2, b * 100 + 12, im.width * k, im.height * k); x += 92; }
    x = 20; for (const e of extras) { const im = await load(src[e]); const k = Math.min(260 / im.height, 300 / im.width); g.fillStyle = '#A9DDF0'; g.fillRect(x, 320, im.width * k, im.height * k); g.drawImage(im, x, 320, im.width * k, im.height * k); x += im.width * k + 16; }
    return c.toDataURL('image/png');
  })();
}

(async () => {
  fs.mkdirSync(ART, { recursive: true });
  for (const f of fs.readdirSync(ART)) if (/^env_.*_(morning|noon|sunset|night|sunny|breezy|rain|rainbow)\.png$/.test(f)) fs.unlinkSync(path.join(ART, f));
  const only = process.argv[2];
  const srv = await serve();
  const b = await chromium.launch();
  const errors = [];
  for (const [W, H] of VPS) for (let mi = 0; mi < 4; mi++) {
    const m = MOODS[mi], vp = `${W}x${H}`;
    if (only && !`${vp}_${m}`.includes(only) && only !== 'env') continue;
    const pg = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    pg.on('console', msg => { if (msg.type() === 'error') errors.push(`${vp} ${m}: ${msg.text()}`); });
    pg.on('pageerror', e => errors.push(`${vp} ${m}: ${e.message}`));
    await pg.goto(srv.url + `index.html?autostart=1&mute=1&novoice=1&seed=3&age=4&lang=en&level=${mi}`);
    // wait for the round: the pieces stand on their leaves (or 9 s)
    await pg.waitForFunction(() => { const d = window.LP && LP.debug; if (!d || !d.world) return false; const w = d.world; return (w.pieces || []).length && w.pieces.every(p => p.state === 'rest'); }, null, { timeout: 12000 }).catch(() => {});
    await pg.evaluate(mi => { const d = LP.debug; d.weather.setWeather(mi, { instant: true }); }, mi);
    await pg.waitForTimeout(2200);
    if (only !== 'env') save(await pg.screenshot(), path.join(ART, `env_${vp}_${m}.png`));
    // the bare backdrop: the same renderer with an empty round (no board / pieces / Tibu)
    const bare = await pg.evaluate(() => {
      const d = LP.debug, R = d.render(), w = d.world, c = document.getElementById('game');
      const fake = { layout: w.layout, alpha: 1, lines: (w.lines || []).map(l => Object.assign({}, l, { a: 1 })), pieces: [], slots: [], leaves: [], flowers: [], tibu: null, board: null, state: 'round' };
      const L2 = Object.assign({}, w.layout, { tibu: w.layout.tibu });
      fake.layout = L2;
      R.draw(fake, d.weather, { dt: 0.016, lang: 'en' });
      return c.toDataURL('image/png');
    });
    save(Buffer.from(bare.split(',')[1], 'base64'), path.join(ART, `env_bare_${vp}_${m}.png`));
    if (mi === 0 && W === 960) console.log(vp, JSON.stringify(envLayout(W, H, null, await pg.evaluate(() => JSON.parse(JSON.stringify(LP.debug.world.layout))))).slice(0, 600));
    await pg.close();
  }
  const SRC = {};
  for (const n of [...MOODS.flatMap(s => ['far', 'mid', 'ground'].map(l => `env/${l}_${s}`)), 'env/sun', 'env/moon', 'env/cloud_a', 'env/cloud_b', 'env/cloud_grey', ...PARTS.map(p => 'particles/' + p)])
    SRC[n] = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n + '.svg')).toString('base64');
  const pg = await b.newPage(); await pg.setContent('<html><body style="margin:0"></body></html>');
  if (!only || only === 'sheet') { const u = await pg.evaluate(pageSheet, { src: SRC, parts: PARTS, extras: ['env/sun', 'env/moon', 'env/cloud_a', 'env/cloud_b', 'env/cloud_grey'] }); save(Buffer.from(u.split(',')[1], 'base64'), path.join(ART, 'env_particles.png')); }
  if (!only || only === 'seams') {
    const list = MOODS.flatMap(s => [['env/far_' + s, 1200, 720, 520, ENV.SKY[s].bottom], ['env/mid_' + s, 1200, 300, 120, ENV.SKY[s].bottom], ['env/ground_' + s, 1200, 260, 40, '#888888']]);
    const sm = await pg.evaluate(pageSeams, { src: SRC, list }); save(Buffer.from(sm.url.split(',')[1], 'base64'), path.join(ART, 'env_seams.png')); console.log(sm.scores.join('\n'));
  }
  await b.close(); srv.close();
  if (errors.length) console.log('PAGE ERRORS:\n' + [...new Set(errors)].join('\n'));
  console.log('wrote', ART);
})().catch(e => { console.error(e); process.exit(1); });
