// Toto's Barn Doors: farm preview scenes (4 weathers) + seam proof + particle/prop sheet + farm-items contact sheet
// (Playwright + canvas). Run after tools/art_env.js:   node tools/env_scenes.js [filter]
//   filter e.g. "rain", "720x1556", "bare", "seams", "sheet", "items"; "fit" re-measures the item stickers
//   (then run tools/art_env.js again so the fit is applied)
// Writes docs/art/env_<1556x720|960x720|720x1556>_<sunny|breezy|rain|rainbow>.png, docs/art/env_bare_<mood>.png,
// docs/art/env_seams.png, docs/art/env_particles.png, docs/art/env_items.png (the six farm pairs first, then every other sticker
// the content tables reference, inside the hatch's warm hay nook #FFF6DE → #F3DFAE at 65 px and 3× = 195 px) and prints a seam
// score + opacity check per layer, a missing-sprite check against content.js and a bbox check per item sticker.
//
// ================================== DRAW RECIPE (render.js; logical px) ==================================
// Sky (weather owner, DESIGN §6, top → bottom over 0..groundY): sunny #8FD0F0 → #E8F6E8, breezy #A6D8EE → #EEF5E4,
//   rain #A3B8C2 → #D9E2DA, rainbow #A2D8F2 → #F4F6E2.
// Mood names for the layer files: sunny, breezy, rain, rainbow (far_/mid_/ground_<mood>.svg).
// Floor fill below the ground tile (render.js FLOOR) = GROUND_FILL from tools/art_env.js (printed by it):
//   sunny #A1C682, breezy #A3C78B, rain #9FB992, rainbow #9CC57D.
// Sun (200 × 200, soft disc + rounded rays, no face) at amb.sunX/Y; cloud1..3 (300 × 160) soft white cumulus with a faint
//   warm-grey belly; in rain draw them at alpha ≈ 0.9 tinted grey if wanted.
// Rainbow (env/rainbow.svg 1000 × 500, arc centre (500, 500), outer radius 490): drawn BEFORE the far layer, centre
//   (0.5·W, far-layer bottom y = gy − 26 − 100k), outer radius R = 0.42·max(W, H) → draw w = 2R·1000/980, h = w/2 at
//   (0.5·W − w/2, cy − h), alpha 0.55·amb.rainbow. The arc fades out toward its open bottom by itself.
// Layers — identical to render.js _jungle() (k = H > W·1.6 ? 1.36 : 1):
//   far    : 1200k × 420k at y = gy − 26 − 100k − 420k, parallax 0.15  (svg y ≥ 296 opaque)
//   mid    : 1200k × 360k at y = gy − 26 − 360k,        parallax 0.4   (svg y ≥ 230 opaque; mid y = far y − 160 on screen)
//   ground : 1200k × 260k at y = gy − 30 − 40k,         parallax 1     (svg y 40 = grass edge lands on gy − 30; opaque y ≥ 46)
//   fill   : FLOOR[mood] from gy − 30 + 220k to H.
// Hay-bale seat (env/log.svg, 320 × 140): render._log(x, y, h) draws w = 1.35h, hh = w·140/320 at (x − w/2, y − hh·34/140) →
//   the seat top centre (160, 34) lands on (x, y). Unchanged anchor.
// =====================================================================================================================
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const ART = path.join(ROOT, 'docs/art');
const { GROUND_FILL, MOODS, SKY, ITEM_NAMES, FARM_ITEMS, PARTICLE_NAMES, rawItem } = require('./art_env.js');

const AMB = {   // DESIGN §6 ambient
  sunny: { sun: [0.24, 0.10, 1], rays: [0.5, '255,248,225'], clouds: 1, parts: [['glint', 10, 'grass'], ['petal', 6, 'sky']] },
  breezy: { sun: [0.6, 0.12, 0.7], rays: [0.2, '255,250,235'], clouds: 3, parts: [['straw', 18, 'sky'], ['leaf', 10, 'sky'], ['petal', 6, 'sky']] },
  rain: { sun: [0.8, 0.12, 0.25], rays: [0, '255,255,255'], clouds: 3, grey: true, rain: 1, dark: 0.06, parts: [['drip', 8, 'sky']] },
  rainbow: { sun: [0.8, 0.10, 0.9], rays: [0.3, '255,248,235'], clouds: 2, rainbow: 1, parts: [['glint', 12, 'grass'], ['drip', 6, 'sky'], ['sparkle', 8, 'sky'], ['petal', 4, 'sky']] },
};
const PARTS = PARTICLE_NAMES;

// every sprite the content tables reference (content.js FD.ANIMALS / FD.HOMES / FD.FARM / FD.FARM_HOMES)
function contentSprites() {
  const src = fs.readFileSync(path.join(ROOT, 'game/js/content.js'), 'utf8');
  const arr = name => { const m = src.match(new RegExp('FD\\.' + name + '\\s*=\\s*\\[([^\\]]*)\\]')); return m ? [...m[1].matchAll(/'([a-z]+)'/g)].map(x => x[1]) : []; };
  const obj = name => { const m = src.match(new RegExp('FD\\.' + name + '\\s*=\\s*\\{([^}]*)\\}')); return m ? [...m[1].matchAll(/:\s*'([a-z]+)'/g)].map(x => x[1]) : []; };
  const out = new Set();
  arr('ANIMALS').concat(arr('FARM')).forEach(a => out.add('animal_' + a));
  obj('HOMES').concat(obj('FARM_HOMES')).forEach(h => out.add('home_' + h));
  return [...out];
}
const REF = contentSprites();
const OTHER_ITEMS = REF.filter(n => !FARM_ITEMS.includes(n));
const SHEET_ITEMS = FARM_ITEMS.concat(OTHER_ITEMS);
const missing = REF.filter(n => !fs.existsSync(path.join(A, 'items', n + '.svg')));

const NAMES = ['env/sun', 'env/moon', 'env/cloud1', 'env/cloud2', 'env/cloud3', 'env/log', 'env/rainbow', ...PARTS.map(p => 'particles/' + p)];
for (const m of MOODS) NAMES.push('env/far_' + m, 'env/mid_' + m, 'env/ground_' + m);
for (const it of new Set(ITEM_NAMES.concat(SHEET_ITEMS))) if (fs.existsSync(path.join(A, 'items', it + '.svg'))) NAMES.push('items/' + it);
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
    if (amb.rainbow) { const R = 0.42 * Math.max(W, H), w = 2 * R * 1000 / 980, cy = gy - 26 - 100 * k; g.globalAlpha = 0.55; g.drawImage(im['env/rainbow'], W / 2 - w / 2, cy - w / 2, w, w / 2); g.globalAlpha = 1; }
    ['cloud1', 'cloud2', 'cloud3'].slice(0, amb.clouds).forEach((n, i) => {
      const x = ((i + 0.4) / 3) * W, y = 56 + (i % 2) * 34, w = 300 * (0.7 + 0.15 * i);
      spr('env/' + n, x, y, w, 0.92);
      if (amb.grey) { g.save(); g.globalCompositeOperation = 'source-atop'; g.restore(); }
    });
    const lay2 = nm => { const l = L[nm]; for (let x = l.x0; x < W; x += l.w) g.drawImage(im[l.n], Math.round(x), Math.round(l.y), Math.round(l.w) + 1, Math.round(l.h)); };
    lay2('far');
    lay2('mid');
    if (amb.rays[0] > 0) {   // sun rays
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
    // barn-wall placeholder (DESIGN §1: red plank wall, cream sills, cream hatches with red doors; answer colours inside)
    if (!bare) {
      const bx = portrait ? 150 : 300, bw = portrait ? W - 190 : W - 300 - 60, by = portrait ? 300 : 110;
      const cols = portrait ? 3 : 4, rows = portrait ? 4 : 3, cw = portrait ? 140 : 118, gapX = Math.max(18, 0.16 * cw), gapY = Math.max(30, 0.24 * cw);
      const gx0 = bx + (bw - (cols * cw + (cols - 1) * gapX)) / 2, gy0 = by + 64;
      const ANS = ['#E84A4A', '#3C8DE8', '#FFD23F', '#4CC26B', '#FF9A2E', '#9B6BE0', '#FF8FC0'];
      g.strokeStyle = '#3A3340'; g.lineWidth = 3;
      g.fillStyle = '#C25A4C'; g.beginPath(); g.roundRect(bx, by, bw, gy + 4 - by, 10); g.fill(); g.stroke();
      g.strokeStyle = '#A34A3F'; g.lineWidth = 2; for (let xx = bx + 26; xx < bx + bw; xx += 26) { g.beginPath(); g.moveTo(xx, by + 4); g.lineTo(xx, gy); g.stroke(); }
      g.strokeStyle = '#3A3340'; g.lineWidth = 3;
      g.fillStyle = '#6E5A52'; g.beginPath(); g.roundRect(bx - 14, by - 34, bw + 28, 54, 8); g.fill(); g.stroke();
      g.fillStyle = '#F6EEDC'; g.fillRect(bx - 14, by + 14, bw + 28, 8);
      let q0 = 0;
      for (let r = 0; r < rows; r++) {
        const ry = gy0 + r * (cw + gapY);
        g.fillStyle = '#F3EAD6'; g.beginPath(); g.roundRect(gx0 - 0.3 * cw, ry + cw, cols * cw + (cols - 1) * gapX + 0.6 * cw, 0.12 * cw, 4); g.fill(); g.stroke();
        for (let q = 0; q < cols; q++) {
          const cx = gx0 + q * (cw + gapX) + cw / 2, open = (r + q) % 3 !== 1, fw = 0.86 * cw, fh = 0.84 * cw, fx = cx - fw / 2, fy = ry + cw - fh;
          g.fillStyle = '#F6EEDC'; g.beginPath(); g.roundRect(fx, fy, fw, fh, 0.08 * cw); g.fill(); g.stroke();
          const ix = fx + 0.08 * cw, iy = fy + 0.08 * cw, iw = fw - 0.16 * cw, ih = fh - 0.14 * cw;
          if (open) {
            const gr = g.createLinearGradient(0, iy, 0, iy + ih); gr.addColorStop(0, '#FFF6DE'); gr.addColorStop(1, '#F3DFAE');
            g.fillStyle = gr; g.fillRect(ix, iy, iw, ih); g.fillStyle = ANS[q0++ % ANS.length]; g.beginPath(); g.arc(cx, iy + ih / 2, cw * 0.15, 0, 7); g.fill(); g.stroke();
          } else {
            g.fillStyle = '#C8574A'; g.fillRect(ix, iy, iw, ih); g.strokeRect(ix, iy, iw / 2, ih); g.strokeRect(ix + iw / 2, iy, iw / 2, ih);
            g.strokeStyle = '#F6EEDC'; g.lineWidth = 3; g.beginPath(); g.moveTo(ix + 4, iy + 4); g.lineTo(ix + iw / 2 - 4, iy + ih - 4); g.moveTo(ix + iw - 4, iy + 4); g.lineTo(ix + iw / 2 + 4, iy + ih - 4); g.stroke();
            g.strokeStyle = '#3A3340'; g.lineWidth = 3;
          }
        }
      }
    }
    // hay-bale seat + Toto stand-in (blue-grey elephant blob + straw hat)
    const lo = portrait ? { x: 100, y: gy + 12, h: 140 } : { x: 110, y: gy + 10, h: 150 };
    const ls = 1.35 * lo.h / 320, li = im['env/log'];
    g.drawImage(li, lo.x - 160 * ls, lo.y - 34 * ls, 320 * ls, 140 * ls);
    g.fillStyle = '#B7C1CE'; g.strokeStyle = '#3A3340'; g.lineWidth = 4;
    g.beginPath(); g.ellipse(lo.x, lo.y - lo.h * 0.3, lo.h * 0.3, lo.h * 0.28, 0, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.arc(lo.x + 6, lo.y - lo.h * 0.66, lo.h * 0.22, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#E8C77A'; g.beginPath(); g.ellipse(lo.x + 6, lo.y - lo.h * 0.86, lo.h * 0.26, lo.h * 0.06, 0, 0, 7); g.fill(); g.stroke();
    if (amb.rain) { for (let i = 0; i < 80; i++) spr('particles/rain', rnd() * W, rnd() * gy, 22 + rnd() * 10, 0.7, 0.14); for (let i = 0; i < 6; i++) { const x = rnd() * W, y = gy + 6 + rnd() * 50; g.strokeStyle = 'rgba(235,245,250,.8)'; g.lineWidth = 1.6; g.beginPath(); g.ellipse(x, y, 10, 3, 0, 0, 7); g.stroke(); } }
    for (const [p, n, where] of amb.parts) for (let i = 0; i < n; i++) {
      const x = rnd() * W, y = where === 'grass' ? gy - 20 + rnd() * 70 : rnd() * gy;
      const sz = p === 'glint' ? 8 + rnd() * 8 : p === 'straw' ? 12 + rnd() * 8 : p === 'petal' ? 7 + rnd() * 4 : 10 + rnd() * 6;
      spr('particles/' + p, x, y, sz, 0.95, (p === 'straw' || p === 'leaf' || p === 'petal') ? rnd() * 6.28 : 0);
    }
    if (amb.dark) { g.fillStyle = `rgba(20,30,40,${amb.dark})`; g.fillRect(0, 0, W, H); }
    g.save(); g.setLineDash([10, 8]); g.strokeStyle = 'rgba(200,0,120,0.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, gy); g.lineTo(W, gy); g.stroke(); g.restore();
    return c.toDataURL('image/png');
  })();
}

function pageSeams({ src, moods }) {
  const load = s => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error('bad svg ' + s.slice(0, 60))); i.src = s; });
  return (async () => {
    const Ls = [['far', 420, 296], ['mid', 360, 230], ['ground', 260, 46]];   // name, height, opaque-from y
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
      const zh = (rowH - 12) / 4, zy = ln === 'ground' ? 20 : ln === 'mid' ? 180 : 260;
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
    const c = document.createElement('canvas'); c.width = Math.max(1560, parts.length * 110 + 20); c.height = 1000; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 240); gr.addColorStop(0, sky.sunny.top); gr.addColorStop(1, sky.sunny.bottom); g.fillStyle = gr; g.fillRect(0, 0, c.width, 240);
    let x = 10; for (const n of ['env/sun', 'env/cloud1', 'env/cloud2', 'env/cloud3', 'env/moon']) { const i = await load(src[n]); g.drawImage(i, x, 30); x += i.width + 10; }
    g.fillStyle = sky.rainbow.bottom; g.fillRect(0, 240, c.width, 300);
    const lgI = await load(src['env/log']); g.drawImage(lgI, 40, 280); g.drawImage(lgI, 420, 330, 160, 70);
    g.strokeStyle = 'red'; g.lineWidth = 2; g.beginPath(); g.moveTo(40 + 150, 280 + 34); g.lineTo(40 + 170, 280 + 34); g.moveTo(200, 304); g.lineTo(200, 324); g.stroke();
    const rb = await load(src['env/rainbow']); g.fillStyle = sky.rainbow.top; g.fillRect(640, 250, 520, 280); g.drawImage(rb, 650, 260, 500, 250);
    const bgs = [sky.sunny.top, sky.rain.top, '#F3DFAE'];
    for (let r = 0; r < 3; r++) { g.fillStyle = bgs[r]; g.fillRect(0, 560 + r * 140, c.width, 140); for (let i = 0; i < parts.length; i++) { const im = await load(src['particles/' + parts[i]]); const k = 100 / Math.max(im.width, im.height); g.drawImage(im, 14 + i * 110 + (100 - im.width * k) / 2, 578 + r * 140 + (100 - im.height * k) / 2, im.width * k, im.height * k); } }
    g.fillStyle = '#3A3340'; g.font = '12px sans-serif'; g.textAlign = 'center'; parts.forEach((p, i) => g.fillText(p, 64 + i * 110, 990));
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

// contact sheet: each sticker inside the hatch's warm hay nook at 3× (195 px) and at the in-game 65 px
function pageItems({ src, items }) {
  const load = s => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error('bad svg ' + s.slice(0, 60))); i.src = s; });
  return (async () => {
    const per = 6, n = items.length, rowsN = Math.ceil(n / per), cellW = 240, cellH = 340;
    const c = document.createElement('canvas'); c.width = per * cellW + 20; c.height = rowsN * cellH + 20; const g = c.getContext('2d');
    g.fillStyle = '#C25A4C'; g.fillRect(0, 0, c.width, c.height);
    const disc = (cx, cy, R) => { const gr = g.createLinearGradient(0, cy - R, 0, cy + R); gr.addColorStop(0, '#FFF6DE'); gr.addColorStop(1, '#F3DFAE'); g.fillStyle = gr; g.beginPath(); g.roundRect(cx - R, cy - R, 2 * R, 2 * R, R * 0.12); g.fill(); g.strokeStyle = '#F6EEDC'; g.lineWidth = 5; g.stroke(); };
    const bbox = [];
    for (let i = 0; i < n; i++) {
      const im = await load(src['items/' + items[i]]), col = i % per, row = (i / per) | 0;
      const x = 10 + col * cellW + cellW / 2, y = 10 + row * cellH;
      disc(x, y + 112, 112); g.drawImage(im, x - 97.5, y + 14.5, 195, 195);
      disc(x, y + 278, 46); g.drawImage(im, x - 32.5, y + 245.5, 65, 65);
      g.fillStyle = '#FFF4E2'; g.font = '13px sans-serif'; g.textAlign = 'center'; g.fillText(items[i], x + 0, y + 336);
      const cc = document.createElement('canvas'); cc.width = 128; cc.height = 128; const q = cc.getContext('2d'); q.drawImage(im, 0, 0, 128, 128);
      const d = q.getImageData(0, 0, 128, 128).data; let x0 = 128, y0 = 128, x1 = -1, y1 = -1;
      for (let yy = 0; yy < 128; yy++) for (let xx = 0; xx < 128; xx++) if (d[(yy * 128 + xx) * 4 + 3] > 200) { x0 = Math.min(x0, xx); x1 = Math.max(x1, xx); y0 = Math.min(y0, yy); y1 = Math.max(y1, yy); }
      bbox.push(`${items[i].padEnd(16)} bbox x ${x0}..${x1} y ${y0}..${y1} (w ${x1 - x0 + 1}, h ${y1 - y0 + 1})`);
    }
    return { url: c.toDataURL('image/png'), bbox };
  })();
}

(async () => {
  fs.mkdirSync(ART, { recursive: true });
  console.log('content sprites referenced:', REF.length, missing.length ? 'MISSING: ' + missing.join(', ') : 'all present');
  const b = await chromium.launch(); const pg = await b.newPage();
  await pg.setContent('<html><body style="margin:0"></body></html>');
  const save = (url, file) => fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  const only = process.argv[2];
  for (const [W, H] of SIZES) for (const m of MOODS) {
    const tag = `${W}x${H}_${m}`; if (only && !tag.includes(only)) continue;
    save(await pg.evaluate(pageScene, { W, H, mood: m, sky: SKY[m], amb: AMB[m], src: SRC, fill: GROUND_FILL[m], scroll: 700 }), path.join(ART, `env_${tag}.png`));
  }
  for (const m of MOODS) { const tag = `bare_${m}`; if (only && !tag.includes(only)) continue;   // the farm alone (no barn wall)
    save(await pg.evaluate(pageScene, { W: 1556, H: 720, mood: m, sky: SKY[m], amb: AMB[m], src: SRC, fill: GROUND_FILL[m], scroll: 300, bare: true }), path.join(ART, `env_${tag}.png`)); }
  if (!only || only === 'seams') { const sm = await pg.evaluate(pageSeams, { src: SRC, moods: MOODS }); save(sm.url, path.join(ART, 'env_seams.png')); console.log(sm.scores.join('\n')); }
  if (!only || only === 'sheet') save(await pg.evaluate(pageSheet, { src: SRC, parts: PARTS, sky: SKY }), path.join(ART, 'env_particles.png'));
  if (only === 'fit') {
    const raws = {}; for (const n of ITEM_NAMES) raws[n] = 'data:image/svg+xml;base64,' + Buffer.from(rawItem(n)).toString('base64');
    const fit = await pg.evaluate(pageFit, { raws }); fs.writeFileSync(path.join(ART, 'env_item_fit.json'), JSON.stringify(fit, null, 1) + '\n'); console.log(fit);
  }
  if (!only || only === 'items') { const it = await pg.evaluate(pageItems, { src: SRC, items: SHEET_ITEMS.filter(n => SRC['items/' + n]) }); save(it.url, path.join(ART, 'env_items.png')); console.log(it.bbox.join('\n')); }
  await b.close();
  try {
    require('child_process').execFileSync('python3', ['-c', "import sys,glob\nfrom PIL import Image\nfor p in glob.glob(sys.argv[1]+'/env_*.png'):\n  Image.open(p).convert('RGB').quantize(256, method=2, dither=0).save(p, optimize=True)", ART]);
  } catch (e) { console.warn('palette compression skipped:', e.message.split('\n')[0]); }
  console.log('wrote', ART);
})().catch(e => { console.error(e); process.exit(1); });
