// Bin's Jungle Blooms: jungle preview scenes (4 seasons) + seam proof + particle/prop sheet + jungle-items sheet
// (Playwright + canvas). Run after tools/art_env.js:   node tools/env_scenes.js [filter]
//   filter e.g. "winter", "720x1556", "bare", "seams", "sheet", "items"; "fit" re-measures the item stickers
//   (then run tools/art_env.js again so the fit is applied)
// Writes docs/art/env_<1556x720|960x720|720x1556>_<spring|summer|autumn|winter>.png, docs/art/env_bare_<mood>.png,
// docs/art/env_seams.png, docs/art/env_particles.png, docs/art/env_items.png (jungle items on the cream centre disc #FFF6E4 at
// 70 and 140 px) and prints a seam score + opacity check per layer and a bbox check per item sticker.
//
// ================================== DRAW RECIPE (render.js; logical px) ==================================
// Sky (weather owner, DESIGN §6, top → bottom over 0..groundY): spring #BFE3EE → #E8F3DA, summer #A9DDF0 → #F4F0C8,
//   autumn #A8BCC4 → #D9DEC8, winter #D5E2E2 → #EEF2E8.
// Floor fill below the ground tile (render.js FLOOR) = GROUND_FILL from tools/art_env.js (printed by it).
// Mood names for the layer files: spring, summer, autumn, winter (far_/mid_/ground_<mood>.svg).
// Sun (200 × 200, soft disc + rounded rays, no face) at amb.sunX; moon.svg (200 × 200) = pale winter sun behind mist streaks.
//   cloud1..3 (300 × 160) white puffy clouds (cloud3 long + low = a mist puff); autumn: draw them at alpha ≈ 0.85 and tint
//   grey-white if wanted.
// Layers — identical to render.js _jungle() (k = H > W·1.6 ? 1.36 : 1):
//   far    : 1200k × 420k at y = gy − 26 − 100k − 420k, parallax 0.15  (svg y ≥ 300 opaque)
//   (winter fog bands, amb.mist, between far and mid)
//   mid    : 1200k × 360k at y = gy − 26 − 360k,        parallax 0.4   (svg y ≥ 232 opaque)
//   ground : 1200k × 260k at y = gy − 30 − 40k,         parallax 1     (svg y 40 = moss edge lands on gy − 30; opaque y ≥ 46)
//   fill   : FLOOR[mood] from gy − 30 + 220k to H.
// Mossy stump seat (env/log.svg, 320 × 140): render._log(x, y, h) draws w = 1.35h, hh = w·140/320 at (x − w/2, y − hh·34/140) →
//   the seat top centre (160, 34) lands on (x, y). Unchanged anchor.
// =====================================================================================================================
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const ART = path.join(ROOT, 'docs/art');
const { GROUND_FILL, MOODS, SKY, JUNGLE_ITEMS, PARTICLE_NAMES, rawItem } = require('./art_env.js');

const AMB = {   // DESIGN §6 ambient: sun / pale-sun position, rays, rain, mist, darkness, tint, particles to scatter
  spring: { sun: [0.22, 0.10, 0.8], moon: null, rays: [0.5, '255,248,220'], clouds: 2, parts: ['petal_a', 'petal_b', 'pollen', 'petal_a', 'dragonfly_s', 'petal_b', 'pollen', 'petal_a', 'leaf_a'] },
  summer: { sun: [0.55, 0.08, 1], moon: null, rays: [1, '255,246,210'], clouds: 1, parts: ['pollen', 'dragonfly_s', 'pollen', 'leaf_a', 'pollen', 'dragonfly_s', 'pollen', 'leaf_a', 'firefly'] },
  autumn: { sun: [0.8, 0.12, 0.3], moon: null, rays: [0, '255,255,255'], clouds: 3, rain: 1, dark: 0.06, parts: ['drip', 'leaf_b', 'drip', 'leaf_b', 'drip', 'leaf_b', 'drip', 'leaf_b', 'drip'] },
  winter: { sun: null, moon: [0.7, 0.14], rays: [0, '255,255,255'], clouds: 2, mist: 1, tint: 'rgba(190,215,225,.08)', parts: ['dew', 'mist', 'dew', 'leaf_a', 'dew', 'mist', 'dew', 'dew', 'mist'] },
};
const PARTS = PARTICLE_NAMES;
const OLD_ITEMS = ['animal_dog', 'animal_cat', 'animal_bird', 'animal_rabbit'];   // letter-topic stickers kept from earlier games
const NAMES = ['env/sun', 'env/moon', 'env/cloud1', 'env/cloud2', 'env/cloud3', 'env/log', ...PARTS.map(p => 'particles/' + p)];
for (const m of MOODS) NAMES.push('env/far_' + m, 'env/mid_' + m, 'env/ground_' + m);
for (const it of JUNGLE_ITEMS.concat(OLD_ITEMS)) NAMES.push('items/' + it);
const SRC = {}; for (const n of NAMES) SRC[n] = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n + '.svg')).toString('base64');
const SIZES = [[1556, 720], [960, 720], [720, 1556]];

function pageScene({ W, H, mood, sky, amb, src, fill, scroll, bare }) {
  const load = s => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error('bad svg ' + s.slice(0, 60))); i.src = s; });
  return (async () => {
    const im = {}; for (const k of Object.keys(src)) im[k] = await load(src[k]);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const portrait = H > W, gy = H - 90, k = H > W * 1.6 ? 1.36 : 1;
    const lay = (n, h, y, par) => ({ n: 'env/' + n + '_' + mood, w: 1200 * k, h: h * k, y, x0: -(((scroll * par) % (1200 * k)) + 1200 * k) % (1200 * k) });
    const L = { far: lay('far', 420, gy - 26 - 100 * k - 420 * k, 0.15), mid: lay('mid', 360, gy - 26 - 360 * k, 0.4), ground: lay('ground', 260, gy - 30 - 40 * k, 1), fillY: gy - 30 + 220 * k };
    const sk = g.createLinearGradient(0, 0, 0, gy); sk.addColorStop(0, sky.top); sk.addColorStop(1, sky.bottom);
    g.fillStyle = sk; g.fillRect(0, 0, W, H);
    const spr = (n, x, y, w, a = 1, rot = 0) => { const i = im[n]; const h = w * i.height / i.width; g.save(); g.globalAlpha = a; g.translate(x, y); g.rotate(rot); g.drawImage(i, -w / 2, -h / 2, w, h); g.restore(); };
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    if (amb.sun) spr('env/sun', amb.sun[0] * W, Math.max(70, amb.sun[1] * H), 170, amb.sun[2]);
    if (amb.moon) spr('env/moon', amb.moon[0] * W, Math.max(70, amb.moon[1] * H), 140);
    ['cloud1', 'cloud2', 'cloud3'].slice(0, amb.clouds).forEach((n, i) => spr('env/' + n, ((i + 0.4) / 3) * W, 56 + (i % 2) * 34, 300 * (0.7 + 0.15 * i), mood === 'autumn' ? 0.85 : 0.9));
    const lay2 = nm => { const l = L[nm]; for (let x = l.x0; x < W; x += l.w) g.drawImage(im[l.n], Math.round(x), Math.round(l.y), Math.round(l.w) + 1, Math.round(l.h)); };
    lay2('far');
    if (amb.mist) for (let i = 0; i < 3; i++) {   // fog bands between far and mid (render.js amb.mist)
      const y = gy - 120 * k - i * 90 * k, gr = g.createLinearGradient(0, y - 40, 0, y + 40);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, `rgba(250,252,250,${0.32 * amb.mist})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, y - 40, W, 80); g.fillStyle = `rgba(250,252,250,${0.18 * amb.mist})`; g.beginPath(); g.ellipse((i * 0.37 + 0.2) * W, y, 320, 34, 0, 0, 7); g.fill();
    }
    lay2('mid');
    if (amb.rays[0] > 0) {   // sunbeams through the canopy
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 5; i++) {
        const x0 = W * (-0.05 + i / 4.4), w0 = 40 + 30 * ((i * 7) % 3) / 2, al = amb.rays[0] * 0.07;
        const gr = g.createLinearGradient(0, 0, 0, gy); gr.addColorStop(0, `rgba(${amb.rays[1]},${al})`); gr.addColorStop(0.7, `rgba(${amb.rays[1]},${al * 0.35})`); gr.addColorStop(1, `rgba(${amb.rays[1]},0)`);
        g.fillStyle = gr; const sl = 0.32 * gy; g.beginPath(); g.moveTo(x0, 0); g.lineTo(x0 + w0, 0); g.lineTo(x0 + w0 * 2.2 + sl, gy); g.lineTo(x0 + sl, gy); g.closePath(); g.fill();
      }
      g.restore();
    }
    lay2('ground');
    if (L.fillY < H) { g.fillStyle = fill; g.fillRect(0, L.fillY - 1, W, H - L.fillY + 1); }
    // jungle-tree placeholder (DESIGN §1: warm-brown trunk, one flat branch per row, buds / open flowers with cream centre discs)
    if (!bare) {
      const bx = portrait ? 150 : 300, bw = portrait ? W - 190 : W - 300 - 60, by = portrait ? 300 : 110;
      const cols = portrait ? 3 : 4, rows = portrait ? 4 : 3, cw = portrait ? 140 : 118, gapX = Math.max(18, 0.16 * cw), gapY = Math.max(30, 0.24 * cw);
      const gx0 = bx + (bw - (cols * cw + (cols - 1) * gapX)) / 2, gy0 = by + 64;
      const ANS = ['#E84A4A', '#3C8DE8', '#FFD23F', '#4CC26B', '#FF9A2E', '#9B6BE0', '#FF8FC0'];
      g.strokeStyle = '#2E3A2C'; g.lineWidth = 3;
      g.fillStyle = '#8A6A4E'; g.beginPath(); g.roundRect(bx + bw / 2 - 60, by, 120, gy + 4 - by, 30); g.fill(); g.stroke();
      g.fillStyle = '#7FA06E'; g.beginPath(); g.roundRect(bx, by - 40, bw, 80, 40); g.fill(); g.stroke();
      let q0 = 0;
      for (let r = 0; r < rows; r++) {
        const ry = gy0 + r * (cw + gapY);
        g.fillStyle = '#8A6A4E'; g.beginPath(); g.roundRect(gx0 - 0.3 * cw, ry + cw, cols * cw + (cols - 1) * gapX + 0.6 * cw, 0.14 * cw, 10); g.fill(); g.stroke();
        g.fillStyle = '#9DB683'; g.fillRect(gx0 - 0.3 * cw + 6, ry + cw + 1.5, cols * cw + (cols - 1) * gapX + 0.6 * cw - 12, 5);
        for (let q = 0; q < cols; q++) {
          const cx = gx0 + q * (cw + gapX) + cw / 2, open = (r + q) % 3 !== 1;
          g.fillStyle = '#7FAF6A'; g.beginPath(); g.ellipse(cx, ry + cw * 0.9, cw * 0.22, cw * 0.1, 0, 0, 7); g.fill(); g.stroke();
          if (open) {
            for (let p = 0; p < 6; p++) { const a = p / 6 * 6.283; g.fillStyle = '#F7E3CF'; g.beginPath(); g.ellipse(cx + Math.cos(a) * cw * 0.3, ry + cw * 0.5 + Math.sin(a) * cw * 0.3, cw * 0.2, cw * 0.13, a, 0, 7); g.fill(); g.stroke(); }
            g.fillStyle = '#FFF6E4'; g.beginPath(); g.arc(cx, ry + cw * 0.5, cw * 0.3, 0, 7); g.fill(); g.stroke();
            g.fillStyle = ANS[q0++ % ANS.length]; g.beginPath(); g.arc(cx, ry + cw * 0.5, cw * 0.17, 0, 7); g.fill(); g.stroke();
          } else { g.fillStyle = '#F7E3CF'; g.beginPath(); g.ellipse(cx, ry + cw * 0.62, cw * 0.31, cw * 0.32, 0, 0, 7); g.fill(); g.stroke(); }
        }
      }
    }
    // stump seat + Bin stand-in
    const lo = portrait ? { x: 100, y: gy + 12, h: 140 } : { x: 110, y: gy + 10, h: 150 };
    const ls = 1.35 * lo.h / 320, li = im['env/log'];
    g.drawImage(li, lo.x - 160 * ls, lo.y - 34 * ls, 320 * ls, 140 * ls);
    g.fillStyle = '#C08A55'; g.strokeStyle = '#2E3A2C'; g.lineWidth = 4;
    g.beginPath(); g.ellipse(lo.x, lo.y - lo.h * 0.3, lo.h * 0.3, lo.h * 0.28, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#B5CF98'; g.beginPath(); g.arc(lo.x + 6, lo.y - lo.h * 0.72, lo.h * 0.22, 0, 7); g.fill(); g.stroke();
    // rain streaks (autumn) behind the particles
    if (amb.rain) { for (let i = 0; i < 80; i++) spr('particles/rain', rnd() * W, rnd() * gy, 22 + rnd() * 10, 0.7, 0.14); for (let i = 0; i < 5; i++) { const x = rnd() * W, y = gy + 6 + rnd() * 50; g.strokeStyle = 'rgba(235,245,248,.7)'; g.lineWidth = 1.6; g.beginPath(); g.ellipse(x, y, 10, 3, 0, 0, 7); g.stroke(); } }
    amb.parts.forEach((p, j) => spr('particles/' + p, 80 + j * (W - 160) / Math.max(1, amb.parts.length - 1), (portrait ? 360 : 120) + ((j * 137) % 260), p === 'dragonfly_s' ? 40 : p === 'mist' ? 120 : p === 'firefly' ? 26 : 20, p === 'mist' ? 0.45 : 1, p.startsWith('petal') || p.startsWith('leaf') ? j : 0));
    if (mood === 'winter') for (let i = 0; i < 20; i++) spr('particles/dew', rnd() * W, rnd() * gy, 8 + rnd() * 6, 0.8);
    if (mood === 'spring' || mood === 'summer') for (let i = 0; i < 8; i++) spr('particles/pollen', rnd() * W, rnd() * gy, 7 + rnd() * 5, 0.7);
    if (amb.tint) { g.fillStyle = amb.tint; g.fillRect(0, 0, W, H); }
    if (amb.dark) { g.fillStyle = `rgba(20,30,40,${amb.dark})`; g.fillRect(0, 0, W, H); }
    g.save(); g.setLineDash([10, 8]); g.strokeStyle = 'rgba(200,0,120,0.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, gy); g.lineTo(W, gy); g.stroke(); g.restore();
    return c.toDataURL('image/png');
  })();
}

function pageSeams({ src, moods }) {
  const load = s => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error('bad svg ' + s.slice(0, 60))); i.src = s; });
  return (async () => {
    const Ls = [['far', 420, 300], ['mid', 360, 232], ['ground', 260, 46]];   // name, height, opaque-from y
    const rowOf = h => h / 2 + 12;
    let total = 0; for (const m of moods) for (const [, h] of Ls) total += rowOf(h);
    const out = document.createElement('canvas'); out.width = 1800; out.height = total;
    const o = out.getContext('2d'); o.fillStyle = '#E04AC0'; o.fillRect(0, 0, out.width, out.height);   // magenta: holes show
    const scores = []; let y = 0;
    for (const m of moods) for (const [ln, h, op] of Ls) {
      const n = 'env/' + ln + '_' + m, im = await load(src[n]), rowH = rowOf(h);
      const c = document.createElement('canvas'); c.width = 2400; c.height = h; const g = c.getContext('2d');
      g.drawImage(im, 0, 0, 1200, h); g.drawImage(im, 1200, 0, 1200, h);
      const d = g.getImageData(0, 0, 2400, h).data;
      const col = (x1, x2) => { let t = 0; for (let yy = 0; yy < h; yy++) { const i = (yy * 2400 + x1) * 4, j = (yy * 2400 + x2) * 4; for (let q = 0; q < 4; q++) t += Math.abs(d[i + q] - d[j + q]); } return t / h; };
      const seam = col(1199, 1200); let sum = 0; for (let x = 100; x < 1100; x++) sum += col(x, x + 1);
      let holes = 0; for (let yy = op; yy < h; yy++) for (let x = 0; x < 1200; x++) if (d[(yy * 2400 + x) * 4 + 3] < 250) holes++;
      let topOpaque = 0; for (let x = 0; x < 1200; x++) if (d[x * 4 + 3] > 0) topOpaque++;
      scores.push(`${n.padEnd(20)} seam=${seam.toFixed(2)} interiorAvg=${(sum / 1000).toFixed(2)} ${seam <= sum / 1000 * 3 ? 'OK' : 'CHECK'}  holes(y≥${op})=${holes}  topRowPixels=${topOpaque}`);
      o.drawImage(c, 0, y, 1200, h / 2);
      o.save(); o.setLineDash([6, 6]); o.strokeStyle = 'red'; o.lineWidth = 1.5; o.beginPath(); o.moveTo(600, y); o.lineTo(600, y + h / 2); o.stroke(); o.restore();
      const zh = (rowH - 12) / 4, zy = ln === 'ground' ? 20 : 150;
      o.imageSmoothingEnabled = false; o.drawImage(c, 1126, zy, 148, zh, 1210, y, 592, zh * 4); o.imageSmoothingEnabled = true;
      o.save(); o.setLineDash([8, 6]); o.strokeStyle = 'red'; o.lineWidth = 2; o.beginPath(); o.moveTo(1506, y); o.lineTo(1506, y + zh * 4); o.stroke(); o.restore();
      y += rowH;
    }
    return { url: out.toDataURL('image/png'), scores };
  })();
}

function pageSheet({ src, parts, sky }) {
  const load = s => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error('bad svg ' + s.slice(0, 60))); i.src = s; });
  return (async () => {
    const c = document.createElement('canvas'); c.width = parts.length * 110 + 20; c.height = 900; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 240); gr.addColorStop(0, sky.summer.top); gr.addColorStop(1, sky.summer.bottom); g.fillStyle = gr; g.fillRect(0, 0, 1240, 240);
    g.fillStyle = sky.winter.top; g.fillRect(1240, 0, c.width - 1240, 240);
    let x = 10; for (const n of ['env/sun', 'env/cloud1', 'env/cloud2', 'env/cloud3']) { const i = await load(src[n]); g.drawImage(i, x, 30); x += i.width + 10; }
    g.drawImage(await load(src['env/moon']), 1280, 20);
    g.fillStyle = sky.spring.bottom; g.fillRect(0, 240, c.width, 220);
    const lgI = await load(src['env/log']); g.drawImage(lgI, 40, 280); g.drawImage(lgI, 420, 330, 160, 70);
    g.strokeStyle = 'red'; g.lineWidth = 2; g.beginPath(); g.moveTo(40 + 150, 280 + 34); g.lineTo(40 + 170, 280 + 34); g.moveTo(200, 304); g.lineTo(200, 324); g.stroke();
    const bgs = [sky.summer.top, sky.autumn.top, '#FFF6E4'];
    for (let r = 0; r < 3; r++) { g.fillStyle = bgs[r]; g.fillRect(0, 470 + r * 140, c.width, 140); for (let i = 0; i < parts.length; i++) { const im = await load(src['particles/' + parts[i]]); const k = 100 / Math.max(im.width, im.height); g.drawImage(im, 14 + i * 110 + (100 - im.width * k) / 2, 488 + r * 140 + (100 - im.height * k) / 2, im.width * k, im.height * k); } }
    return c.toDataURL('image/png');
  })();
}

// measure each unfitted sticker (drawn in a 208 px box, origin at 40) → fit [scale, tx, ty] to a 118 px long side, centred
function pageFit({ raws }) {
  const load = s => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error('bad svg')); i.src = s; });
  return (async () => {
    const out = {};
    for (const [n, s] of Object.entries(raws)) {
      const im = await load(s), c = document.createElement('canvas'); c.width = 208; c.height = 208; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
      const d = g.getImageData(0, 0, 208, 208).data; let x0 = 208, y0 = 208, x1 = -1, y1 = -1;
      for (let y = 0; y < 208; y++) for (let x = 0; x < 208; x++) if (d[(y * 208 + x) * 4 + 3] > 8) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const w = x1 - x0 + 1, h = y1 - y0 + 1, sc = Math.min(1.12, 118 / Math.max(w, h)), cx = (x0 + x1 + 1) / 2 - 40, cy = (y0 + y1 + 1) / 2 - 40;
      out[n] = [Math.round(sc * 1000) / 1000, Math.round((64 - sc * cx) * 10) / 10, Math.round((64 - sc * cy) * 10) / 10];
    }
    return out;
  })();
}

function pageItems({ src, items }) {
  const load = s => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error('bad svg ' + s.slice(0, 60))); i.src = s; });
  return (async () => {
    const n = items.length, c = document.createElement('canvas'); c.width = n * 160 + 20; c.height = 380; const g = c.getContext('2d');
    g.fillStyle = '#8FAE7E'; g.fillRect(0, 0, c.width, c.height);
    const bbox = [];
    for (let i = 0; i < n; i++) {
      const im = await load(src['items/' + items[i]]);
      const x = 10 + i * 160 + 80;
      // 140 px on the cream centre disc colour
      g.fillStyle = '#FFF6E4'; g.beginPath(); g.roundRect(x - 76, 14, 152, 152, 22); g.fill();
      g.drawImage(im, x - 70, 20, 140, 140);
      // 70 px
      g.beginPath(); g.roundRect(x - 44, 190, 88, 88, 16); g.fill();
      g.drawImage(im, x - 35, 199, 70, 70);
      // bbox of the sticker in 128 px
      const cc = document.createElement('canvas'); cc.width = 128; cc.height = 128; const q = cc.getContext('2d'); q.drawImage(im, 0, 0, 128, 128);
      const d = q.getImageData(0, 0, 128, 128).data; let x0 = 128, y0 = 128, x1 = -1, y1 = -1;
      for (let yy = 0; yy < 128; yy++) for (let xx = 0; xx < 128; xx++) if (d[(yy * 128 + xx) * 4 + 3] > 200) { x0 = Math.min(x0, xx); x1 = Math.max(x1, xx); y0 = Math.min(y0, yy); y1 = Math.max(y1, yy); }
      bbox.push(`${items[i].padEnd(16)} bbox x ${x0}..${x1} y ${y0}..${y1} (w ${x1 - x0 + 1}, h ${y1 - y0 + 1})`);
      g.fillStyle = '#FFFFFF'; g.font = '13px sans-serif'; g.textAlign = 'center'; g.fillText(items[i], x, 300);
      g.fillStyle = '#FFF6E4';
    }
    // a strip at 56 px in a row like the HUD
    for (let i = 0; i < n; i++) { const x = 10 + i * 160 + 80; g.fillStyle = '#FFF6E4'; g.beginPath(); g.roundRect(x - 32, 312, 64, 64, 12); g.fill(); g.drawImage(await load(src['items/' + items[i]]), x - 28, 316, 56, 56); }
    return { url: c.toDataURL('image/png'), bbox };
  })();
}

(async () => {
  fs.mkdirSync(ART, { recursive: true });
  const b = await chromium.launch(); const pg = await b.newPage();
  await pg.setContent('<html><body style="margin:0"></body></html>');
  const save = (url, file) => fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  const only = process.argv[2];
  for (const [W, H] of SIZES) for (const m of MOODS) {
    const tag = `${W}x${H}_${m}`; if (only && !tag.includes(only)) continue;
    save(await pg.evaluate(pageScene, { W, H, mood: m, sky: SKY[m], amb: AMB[m], src: SRC, fill: GROUND_FILL[m], scroll: 700 }), path.join(ART, `env_${tag}.png`));
  }
  for (const m of MOODS) { const tag = `bare_${m}`; if (only && !tag.includes(only)) continue;   // the jungle alone (no tree)
    save(await pg.evaluate(pageScene, { W: 1556, H: 720, mood: m, sky: SKY[m], amb: AMB[m], src: SRC, fill: GROUND_FILL[m], scroll: 300, bare: true }), path.join(ART, `env_${tag}.png`)); }
  if (!only || only === 'seams') { const sm = await pg.evaluate(pageSeams, { src: SRC, moods: MOODS }); save(sm.url, path.join(ART, 'env_seams.png')); console.log(sm.scores.join('\n')); }
  if (!only || only === 'sheet') save(await pg.evaluate(pageSheet, { src: SRC, parts: PARTS, sky: SKY }), path.join(ART, 'env_particles.png'));
  if (only === 'fit') {
    const raws = {}; for (const n of JUNGLE_ITEMS) raws[n] = 'data:image/svg+xml;base64,' + Buffer.from(rawItem(n)).toString('base64');
    const fit = await pg.evaluate(pageFit, { raws }); fs.writeFileSync(path.join(ART, 'env_item_fit.json'), JSON.stringify(fit, null, 1) + '\n'); console.log(fit);
  }
  if (!only || only === 'items') { const it = await pg.evaluate(pageItems, { src: SRC, items: JUNGLE_ITEMS.concat(OLD_ITEMS) }); save(it.url, path.join(ART, 'env_items.png')); console.log(it.bbox.join('\n')); }
  await b.close();
  try {
    require('child_process').execFileSync('python3', ['-c', "import sys,glob\nfrom PIL import Image\nfor p in glob.glob(sys.argv[1]+'/env_*.png'):\n  Image.open(p).convert('RGB').quantize(256, method=2, dither=0).save(p, optimize=True)", ART]);
  } catch (e) { console.warn('palette compression skipped:', e.message.split('\n')[0]); }
  console.log('wrote', ART);
})().catch(e => { console.error(e); process.exit(1); });
