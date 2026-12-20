// Suri's Candy Cards: Candy Village four-season preview scenes + seam proof + particle/prop sheet (Playwright + canvas).
// Run after tools/art_env.js:   node tools/env_scenes.js [filter]      (filter e.g. "winter", "720x1556", "seams", "sheet", "items")
// Writes docs/art/env_<1556x720|960x720|720x1556>_<spring|summer|autumn|winter>.png, docs/art/env_seams.png,
// docs/art/env_particles.png, docs/art/env_items.png (items at 90 px on the cream sugar-paper card panel #FFF6E4) and prints a seam score + opacity check per layer.
//
// ================================== DRAW RECIPE (render.js; logical px) ==================================
// Day sky (weather owner, DESIGN §3, top → bottom over 0..groundY): spring #BFE3F2 → #F7E3EA, summer #A8D8F0 → #EAF5F2,
//   autumn #C9D9E6 → #F4E2C8, winter #CFDCE8 → #EEF2F6; no stars; horizon tint optional (≤ 0.3 alpha of the bottom colour).
// Floor fill below the ground tile (render.js FLOOR) = GROUND_FILL from tools/art_env.js — NEW values for the candy street:
//   { spring: '#D6C4AE', summer: '#DCC694', autumn: '#D4B998', winter: '#C9D3E0' }
// Clouds (cloud1..3, 300 × 160) are soft white puffs with a pale blue underside: alpha 0.8–1 on the day sky.
// Layers — identical to render.js _jungle() (k = H > W·1.6 ? 1.36 : 1), file names <layer>_<season>:
//   far    : 1200k × 420k at y = gy − 26 − 100k − 420k, parallax 0.15  (svg y ≥ 300 opaque)
//   mid    : 1200k × 360k at y = gy − 26 − 360k,        parallax 0.4   (svg y ≥ 232 opaque)
//   ground : 1200k × 260k at y = gy − 30 − 40k,         parallax 1     (svg y 40 = kerb edge lands on gy − 30; opaque y ≥ 46)
//   fill   : FLOOR[season] from gy − 30 + 220k to H.
// Marshmallow seat (env/log.svg, 320 × 140): render._log(x, y, h) draws w = 1.35h, hh = w·140/320 at (x − w/2, y − hh·34/140) →
//   the seat top centre (160, 34) lands on (x, y). Unchanged anchor.
// Draw order: sky → sun → clouds → far → mid → ground → fill → shop window → marshmallow → Suri → particles.
// =====================================================================================================================
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const ART = path.join(ROOT, 'docs/art');
const { GROUND_FILL, MOODS } = require('./art_env.js');

const SKY = {   // DESIGN §3 day skies; sun in every season (smaller/paler in winter), a faint day moon in autumn
  spring: { stops: ['#BFE3F2', '#F7E3EA'], horizon: '#F7E3EA', sun: [0.74, 0.13, 150], moon: null, clouds: 0.95 },
  summer: { stops: ['#A8D8F0', '#EAF5F2'], horizon: '#EAF5F2', sun: [0.76, 0.12, 170], moon: null, clouds: 0.9 },
  autumn: { stops: ['#C9D9E6', '#F4E2C8'], horizon: '#F4E2C8', sun: [0.72, 0.14, 150], moon: null, clouds: 0.95 },
  winter: { stops: ['#CFDCE8', '#EEF2F6'], horizon: '#EEF2F6', sun: [0.78, 0.13, 130], moon: null, clouds: 1 },
};
const PARTS = ['petal_a', 'petal_b', 'leaf_a', 'leaf_b', 'snow', 'pollen', 'firefly', 'sparkle', 'star', 'puff', 'confetti_a', 'confetti_b', 'dragonfly_s'];
const ITEMS = ['dog', 'cat', 'bird', 'fish', 'bee', 'rabbit', 'duck', 'hen', 'spider'].map(a => 'animal_' + a).concat(['kennel', 'basket', 'nest', 'pond', 'hive', 'hutch', 'coop', 'web', 'bowl'].map(h => 'home_' + h));
const NAMES = ['env/sun', 'env/moon', 'env/cloud1', 'env/cloud2', 'env/cloud3', 'env/log', ...PARTS.map(p => 'particles/' + p)];
for (const m of MOODS) NAMES.push('env/far_' + m, 'env/mid_' + m, 'env/ground_' + m);
for (const it of ITEMS) NAMES.push('items/' + it);
const SRC = {}; for (const n of NAMES) SRC[n] = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n + '.svg')).toString('base64');
const SIZES = [[1556, 720], [960, 720], [720, 1556]];

function pageScene({ W, H, mood, sky, src, fill, scroll, bare }) {
  const load = s => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error('bad svg ' + s.slice(0, 60))); i.src = s; });
  return (async () => {
    const im = {}; for (const k of Object.keys(src)) im[k] = await load(src[k]);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const portrait = H > W, gy = H - 90, k = H > W * 1.6 ? 1.36 : 1;
    const lay = (n, h, y, par) => ({ n: 'env/' + n + '_' + mood, w: 1200 * k, h: h * k, y, x0: -(((scroll * par) % (1200 * k)) + 1200 * k) % (1200 * k) });
    const L = { far: lay('far', 420, gy - 26 - 100 * k - 420 * k, 0.15), mid: lay('mid', 360, gy - 26 - 360 * k, 0.4), ground: lay('ground', 260, gy - 30 - 40 * k, 1), fillY: gy - 30 + 220 * k };
    // sky
    const sk = g.createLinearGradient(0, 0, 0, gy); sky.stops.forEach((s, i) => sk.addColorStop(i / (sky.stops.length - 1), s));
    g.fillStyle = sk; g.fillRect(0, 0, W, H);
    const hz = g.createLinearGradient(0, gy - 560 * k, 0, gy - 120 * k);
    hz.addColorStop(0, sky.horizon + '00'); hz.addColorStop(0.7, sky.horizon + '33'); hz.addColorStop(1, sky.horizon + '55');
    g.fillStyle = hz; g.fillRect(0, Math.max(0, gy - 560 * k), W, 440 * k);
    const spr = (n, x, y, w, a = 1, rot = 0) => { const i = im[n]; const h = w * i.height / i.width; g.save(); g.globalAlpha = a; g.translate(x, y); g.rotate(rot); g.drawImage(i, -w / 2, -h / 2, w, h); g.restore(); };
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    if (sky.sun) spr('env/sun', sky.sun[0] * W, Math.max(80, sky.sun[1] * H), sky.sun[2]);
    if (sky.moon) spr('env/moon', sky.moon[0] * W, sky.moon[1] * H, portrait ? 120 : 130);
    ['cloud1', 'cloud3', 'cloud2'].forEach((n, i) => spr('env/' + n, ((i + 0.4) / 3) * W, (portrait ? 170 : 60) + (i % 2) * 50, 280 * (1.05 - (i % 3) * 0.12), sky.clouds));
    for (const nm of ['far', 'mid', 'ground']) { const l = L[nm]; for (let x = l.x0; x < W; x += l.w) g.drawImage(im[l.n], Math.round(x), Math.round(l.y), Math.round(l.w) + 1, Math.round(l.h)); }
    if (L.fillY < H) { g.fillStyle = fill; g.fillRect(0, L.fillY - 1, W, H - L.fillY + 1); }
    // shop-window placeholder (DESIGN §1: gingerbread frame, mint/cream awning, wafer shelves, caramel cookie cards; some open)
    if (!bare) {
    const bx = portrait ? 150 : 300, bw = portrait ? W - 190 : W - 300 - 60, by = portrait ? 300 : 110;
    const cols = portrait ? 3 : 4, rows = portrait ? 4 : 3, cw = portrait ? 140 : 118, gapX = Math.max(18, 0.16 * cw), gapY = Math.max(30, 0.24 * cw);
    const gx0 = bx + (bw - (cols * cw + (cols - 1) * gapX)) / 2, gy0 = by + 64;
    const ANS = ['#E84A4A', '#3C8DE8', '#FFD23F', '#4CC26B', '#FF9A2E', '#9B6BE0', '#FF8FC0'];
    g.fillStyle = 'rgba(255,246,228,0.55)'; g.beginPath(); g.roundRect(bx, by, bw, gy + 4 - by, 18); g.fill();
    g.strokeStyle = '#C08A5A'; g.lineWidth = 12; g.beginPath(); g.roundRect(bx, by, bw, gy + 4 - by, 18); g.stroke();
    g.strokeStyle = '#4A2E3A'; g.lineWidth = 3; g.beginPath(); g.roundRect(bx - 6, by - 6, bw + 12, gy + 16 - by, 22); g.stroke();
    for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#FFF3DC' : '#9ED9C8'; g.fillRect(bx + i * bw / 12, by - 4, bw / 12 + 1, 40); }
    let q0 = 0;
    for (let r = 0; r < rows; r++) {
      const ry = gy0 + r * (cw + gapY);
      g.fillStyle = '#EED8B4'; g.beginPath(); g.roundRect(gx0 - 0.3 * cw, ry + cw, cols * cw + (cols - 1) * gapX + 0.6 * cw, 0.1 * cw, 6); g.fill(); g.stroke();
      for (let q = 0; q < cols; q++) {
        const cx = gx0 + q * (cw + gapX) + cw / 2, cy = ry + cw * 0.5, open = (r + q) % 3 !== 1;
        g.fillStyle = '#D9A066'; g.beginPath(); g.roundRect(cx - cw / 2, cy - cw / 2, cw, cw, cw * 0.14); g.fill(); g.stroke();
        g.fillStyle = open ? '#FFF6E4' : '#FFF8EE'; g.beginPath(); g.roundRect(cx - cw * 0.4, cy - cw * 0.4, cw * 0.8, cw * 0.8, cw * 0.1); g.fill();
        if (open) { g.fillStyle = ANS[q0++ % ANS.length]; g.beginPath(); g.arc(cx, cy, cw * 0.24, 0, 7); g.fill(); g.stroke(); }
        else { g.strokeStyle = '#9ED9C8'; g.lineWidth = 6; g.beginPath(); g.arc(cx, cy, cw * 0.18, 0, 5); g.stroke(); g.strokeStyle = '#4A2E3A'; g.lineWidth = 3; }
      }
    }
    }
    // log + Bao stand-in (cocoa blob) on it
    const lo = portrait ? { x: 100, y: gy + 12, h: 140 } : { x: 110, y: gy + 10, h: 150 };
    const ls = 1.3 * lo.h / 320, li = im['env/log'];
    g.drawImage(li, lo.x - 160 * ls, lo.y - 34 * ls, 320 * ls, 140 * ls);
    g.fillStyle = '#3E4C6E'; g.strokeStyle = '#4A2E3A'; g.lineWidth = 4;
    g.beginPath(); g.ellipse(lo.x, lo.y - lo.h * 0.3, lo.h * 0.28, lo.h * 0.3, 0, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.arc(lo.x + 6, lo.y - lo.h * 0.78, lo.h * 0.24, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#FBFAF7'; g.beginPath(); g.ellipse(lo.x + 14, lo.y - lo.h * 0.74, lo.h * 0.15, lo.h * 0.12, 0, 0, 7); g.fill();
    // particles per season
    const parts = { spring: ['petal_a', 'petal_b', 'pollen', 'petal_a', 'petal_b', 'pollen'], summer: ['dragonfly_s', 'sparkle', 'pollen', 'confetti_a', 'pollen', 'dragonfly_s'], autumn: ['leaf_a', 'leaf_b', 'leaf_a', 'leaf_b', 'leaf_a', 'puff'], winter: [] }[mood];
    parts.forEach((p, j) => spr('particles/' + p, 80 + j * (W - 160) / Math.max(1, parts.length - 1), (portrait ? 360 : 120) + ((j * 137) % 260), p === 'dragonfly_s' ? 46 : 26, 1, p === 'dragonfly_s' ? 0 : j * 0.8));
    if (mood === 'winter') for (let i = 0; i < 40; i++) spr('particles/snow', rnd() * W, rnd() * gy, 10 + rnd() * 12, 0.7 + rnd() * 0.3, rnd() * 3);
    // ground line marker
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
      scores.push(`${n.padEnd(20)} seam=${seam.toFixed(2)} interiorAvg=${(sum / 1000).toFixed(2)} ${seam <= sum / 1000 * 3 ? 'OK' : 'CHECK'}  holes(y≥${op})=${holes}`);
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

function pageSheet({ src, parts }) {
  const load = s => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error('bad svg ' + s.slice(0, 60))); i.src = s; });
  return (async () => {
    const c = document.createElement('canvas'); c.width = 1780; c.height = 900; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 240); gr.addColorStop(0, '#A8D8F0'); gr.addColorStop(1, '#EAF5F2'); g.fillStyle = gr; g.fillRect(0, 0, 1100, 240);
    g.fillStyle = '#C9D9E6'; g.fillRect(1100, 0, 680, 240);
    let x = 10; for (const n of ['env/sun', 'env/cloud1', 'env/cloud2', 'env/cloud3']) { const i = await load(src[n]); const s = n === 'env/sun' ? 1 : 0.85; g.drawImage(i, x, 30, i.width * s, i.height * s); x += i.width * s + 10; }
    g.drawImage(await load(src['env/moon']), 1200, 20);
    g.fillStyle = '#E6D8C6'; g.fillRect(0, 240, 1780, 220);
    const lgI = await load(src['env/log']); g.drawImage(lgI, 40, 280); g.drawImage(lgI, 420, 330, 160, 70);
    g.strokeStyle = 'red'; g.lineWidth = 2; g.beginPath(); g.moveTo(40 + 150, 280 + 34); g.lineTo(40 + 170, 280 + 34); g.moveTo(200, 304); g.lineTo(200, 324); g.stroke();
    const bgs = ['#BFE3F2', '#F4E2C8', '#D9A066'];
    for (let r = 0; r < 3; r++) { g.fillStyle = bgs[r]; g.fillRect(0, 470 + r * 140, 1780, 140); for (let i = 0; i < parts.length; i++) g.drawImage(await load(src['particles/' + parts[i]]), 14 + i * 134, 488 + r * 140, 104, 104); }
    return c.toDataURL('image/png');
  })();
}

function pageItems({ src, items }) {
  const load = s => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error('bad svg ' + s.slice(0, 60))); i.src = s; });
  return (async () => {
    const c = document.createElement('canvas'); c.width = 9 * 120 + 20; c.height = 2 * 130 + 20; const g = c.getContext('2d');
    g.fillStyle = '#F7E3EA'; g.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < items.length; i++) {
      const x = 10 + (i % 9) * 120 + 60, y = 10 + Math.floor(i / 9) * 130 + 65;
      g.fillStyle = '#D9A066'; g.beginPath(); g.roundRect(x - 60, y - 60, 120, 120, 17); g.fill(); g.fillStyle = '#FFF6E4'; g.beginPath(); g.roundRect(x - 50, y - 50, 100, 100, 12); g.fill();
      const im = await load(src['items/' + items[i]]); g.drawImage(im, x - 45, y - 45, 90, 90);
    }
    return c.toDataURL('image/png');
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
    save(await pg.evaluate(pageScene, { W, H, mood: m, sky: SKY[m], src: SRC, fill: GROUND_FILL[m], scroll: 700 }), path.join(ART, `env_${tag}.png`));
  }
  for (const m of MOODS) { const tag = `bare_${m}`; if (only && !tag.includes(only)) continue;   // the valley alone (no dig site)
    save(await pg.evaluate(pageScene, { W: 1556, H: 720, mood: m, sky: SKY[m], src: SRC, fill: GROUND_FILL[m], scroll: 300, bare: true }), path.join(ART, `env_${tag}.png`)); }
  if (!only || only === 'seams') { const sm = await pg.evaluate(pageSeams, { src: SRC, moods: MOODS }); save(sm.url, path.join(ART, 'env_seams.png')); console.log(sm.scores.join('\n')); }
  if (!only || only === 'sheet') save(await pg.evaluate(pageSheet, { src: SRC, parts: PARTS }), path.join(ART, 'env_particles.png'));
  if (!only || only === 'items') save(await pg.evaluate(pageItems, { src: SRC, items: ITEMS }), path.join(ART, 'env_items.png'));
  await b.close();
  // keep docs/art small: 256-colour palette PNGs (Pillow, if present; otherwise the full-colour files stay)
  try {
    require('child_process').execFileSync('python3', ['-c', "import sys,glob\nfrom PIL import Image\nfor p in glob.glob(sys.argv[1]+'/env_*.png'):\n  Image.open(p).convert('RGB').quantize(256, method=2, dither=0).save(p, optimize=True)", ART]);
  } catch (e) { console.warn('palette compression skipped:', e.message.split('\n')[0]); }
  console.log('wrote', ART);
})().catch(e => { console.error(e); process.exit(1); });
