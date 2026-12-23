// Kem's Candy Hide & Seek: environment preview scenes + seam test (Playwright + canvas).
// Run after tools/art_env.js:   node tools/env_scenes.js [filter]
// Writes docs/art/scene_<1556x720|960x720|720x1556>_<morning|noon|sunset|night>.png and docs/art/env_seams.png
// (each tileable layer drawn twice side by side, seam marked + 4x zoom on the join) and prints seam scores + RECIPE.
//
// The scene mirrors render.js's backdrop geometry (DESIGN §2): hz = max(0.28H, backRow.y − 0.55·backSpotH);
// far bottom = hz − 20 (k 1, portrait 1.25) → village bottom = hz + 30 (same k) → GROUND gradient from hz + 20 → street
// bottom = H + 4 (k = max(1, (H − hz)/300·0.55)). Night: darkness overlay (0.30 navy) over the BACKDROP only, then
// village_glow (alpha = lamps), then props/places/friends at full brightness.
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { GROUND, SKY, TIMES } = require('./art_env.js');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const ART = path.join(ROOT, 'docs/art');

const NAMES = ['env/cloud_a', 'env/cloud_b', 'env/cloud_c', 'env/sun', 'env/moon', 'env/fountain', 'env/bench', 'env/candy_shop', 'env/candy_shop_night',
  'env/lamp', 'env/lamp_on', 'env/village_glow',
  ...TIMES.flatMap(t => ['far', 'village', 'street'].map(l => `env/${l}_${t}`)),
  ...['mote', 'sparkle', 'bubble', 'petal', 'firefly', 'star', 'puff', 'crumb', 'sprinkle', 'confetti_a', 'confetti_b', 'snow'].map(p => 'particles/' + p)];
const SRC = {}; for (const n of NAMES) SRC[n] = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n + '.svg')).toString('base64');

// per-time ambience used by the preview (suggested values for weather.js)
const AMB = {
  morning: { sun: [0.18, 0.16], moon: 0, cloudTint: null, cloudA: 0.9, darkness: 0, lamps: 0, parts: ['mote', 'mote', 'sparkle'] },
  noon: { sun: [0.55, 0.10], moon: 0, cloudTint: null, cloudA: 0.95, darkness: 0, lamps: 0, parts: ['sparkle', 'bubble', 'bubble'] },
  sunset: { sun: [0.84, 0.30], moon: 0, cloudTint: '#F7B9A6', cloudA: 0.9, darkness: 0.06, lamps: 0.4, parts: ['petal', 'petal', 'firefly'] },
  night: { sun: null, moon: [0.80, 0.14], cloudTint: '#7E7FB8', cloudA: 0.55, darkness: 0.30, lamps: 1, parts: ['star', 'firefly', 'firefly'] },
};
const VPS = [[1556, 720], [960, 720], [720, 1556]];

function pageScene({ W, H, t, sky, ground, src, amb }) {
  const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = s; });
  return (async () => {
    const im = {}; for (const k of Object.keys(src)) im[k] = await load(src[k]);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const portrait = H > W, tall = H / W > 1.6, scale = tall ? 1.15 : 1, spotW = 220 * scale;
    const groundY = H - (portrait ? 40 : 28);
    const rows = portrait ? [{ y: 0.47 * H, s: 0.88 }, { y: 0.62 * H, s: 0.94 }, { y: groundY - 300, s: 1 }] : [{ y: 0.58 * H, s: 0.86 }, { y: groundY - 150, s: 1 }];
    const hz = Math.max(H * 0.28, rows[0].y - spotW * 0.8 * rows[0].s * 0.55);
    const sk = g.createLinearGradient(0, 0, 0, hz);
    sky.forEach((col, i) => sk.addColorStop(sky.length === 3 ? [0, 0.4, 1][i] : i, col));
    g.fillStyle = sk; g.fillRect(0, 0, W, H);
    const spr = (img, x, y, w, a = 1) => { const h = w * img.height / img.width; g.save(); g.globalAlpha = a; g.drawImage(img, x - w / 2, y - h / 2, w, h); g.restore(); };
    // night stars (back layer)
    if (t === 'night') for (let i = 0; i < 40; i++) spr(im['particles/star'], ((i * 0.618) % 1) * W, ((i * 0.377) % 1) * hz * 0.8 + 10, 8 + (i % 3) * 4, 0.6 + (i % 2) * 0.3);
    if (amb.sun) spr(im['env/sun'], amb.sun[0] * W, Math.max(70, Math.min(hz - 120, amb.sun[1] * H)), 170);
    if (amb.moon) spr(im['env/moon'], amb.moon[0] * W, Math.max(80, amb.moon[1] * H), 140);
    const clouds = portrait ? [['a', 0.22, 0.20, 300], ['b', 0.62, 0.10, 240], ['c', 0.40, 0.31, 220]] : [['a', 0.18, 0.12, 300], ['b', 0.50, 0.08, 240], ['c', 0.66, 0.24, 210]];
    for (const [k, x, y, w] of clouds) {
      const img = im['env/cloud_' + k];
      if (!amb.cloudTint) { spr(img, x * W, y * H, w, amb.cloudA); continue; }
      // tint by code: draw into an offscreen, multiply-ish with source-atop
      const h = w * img.height / img.width, o = document.createElement('canvas'); o.width = w; o.height = h; const og = o.getContext('2d');
      og.drawImage(img, 0, 0, w, h); og.globalCompositeOperation = 'source-atop'; og.globalAlpha = 0.45; og.fillStyle = amb.cloudTint; og.fillRect(0, 0, w, h);
      g.save(); g.globalAlpha = amb.cloudA; g.drawImage(o, x * W - w / 2, y * H - h / 2); g.restore();
    }
    const tile = (name, bottomY, k) => { const img = im[name], tw = img.width * k, th = img.height * k; const x0 = -(((W - tw) / 2 % tw + tw) % tw);
      for (let x = x0 - tw; x < W; x += tw) g.drawImage(img, Math.round(x), Math.round(bottomY - th), Math.ceil(tw) + 1, th); };
    const kB = portrait ? 1.25 : 1, kS = Math.max(1, (H - hz) / 300 * 0.55);
    tile('env/far_' + t, hz - 20, kB);
    tile('env/village_' + t, hz + 30, kB);
    const gr = g.createLinearGradient(0, hz, 0, H); gr.addColorStop(0, ground[0]); gr.addColorStop(1, ground[1]);
    g.fillStyle = gr; g.fillRect(0, hz + 20, W, H - hz);
    tile('env/street_' + t, H + 4, kS);
    if (amb.darkness) { g.fillStyle = `rgba(20,22,60,${amb.darkness})`; g.fillRect(0, 0, W, H); }
    if (amb.lamps) { g.save(); g.globalAlpha = amb.lamps; tile('env/village_glow', hz + 30, kB); g.restore(); }
    // ---- camp props (fountain centre on the ground at x = W − 150) ----
    const C = { x: W - 150, y: groundY - 10 }, cw = 150, k = cw / 200;
    const tw = cw * 1.25, th = tw * 200 / 260;
    g.drawImage(im[amb.lamps >= 0.5 ? 'env/candy_shop_night' : 'env/candy_shop'], C.x + cw * 0.05 - tw / 2, C.y - th - cw * 0.25, tw, th);
    const lampH = 110, lampW = lampH * 48 / 120, lx = C.x - cw * 0.62;
    g.drawImage(im[amb.lamps >= 0.5 ? 'env/lamp_on' : 'env/lamp'], lx - lampW / 2, C.y - 4 - lampH, lampW, lampH);
    const bw = 200; g.drawImage(im['env/bench'], C.x - 175 - bw / 2, C.y + 4 - bw * 84 / 360, bw, bw * 90 / 360);
    g.drawImage(im['env/fountain'], C.x - cw / 2, C.y - 132 * k, cw, 140 * k);
    // spray stand-in from (100,60)
    g.strokeStyle = 'rgba(230,248,255,0.9)'; g.lineWidth = 5;
    for (const dx of [-28, 0, 28]) { g.beginPath(); g.moveTo(C.x, C.y - 72 * k); g.quadraticCurveTo(C.x + dx * 0.5, C.y - 72 * k - 60, C.x + dx * 1.6, C.y - 92 * k * 0.4); g.stroke(); }
    // hiding places (grey boxes) + answer hats peeking (contrast check) + a warm pool at night
    const lay = portrait ? [[0, 2], [1, 2], [2, 2]] : [[0, 3], [1, 3]];
    lay.forEach(([ri, n]) => {
      const r = rows[ri], w = spotW * r.s, h = 0.8 * w;
      const x0 = portrait ? spotW * 0.6 : (ri === 0 ? spotW * 0.6 : 250), x1 = portrait ? W - spotW * 0.6 : (ri === 0 ? W - spotW * 0.6 : W - 260);
      for (let i = 0; i < n; i++) {
        const x = portrait ? x0 + (x1 - x0) * (i + (ri % 2 ? 0.35 : 0.15)) / (n - 0.5) : x0 + (x1 - x0) / n * (i + (ri === 0 ? 0.3 : 0.5));
        if (amb.darkness) { const pg = g.createRadialGradient(x, r.y - h, 5, x, r.y - h, w * 0.7); pg.addColorStop(0, 'rgba(255,214,140,0.35)'); pg.addColorStop(1, 'rgba(255,214,140,0)'); g.fillStyle = pg; g.fillRect(x - w, r.y - h - w, 2 * w, 2 * w); }
        g.fillStyle = 'rgba(150,140,150,0.6)'; g.strokeStyle = 'rgba(90,80,90,0.7)'; g.lineWidth = 2;
        g.beginPath(); g.roundRect(x - w / 2, r.y - h, w, h, 18); g.fill(); g.stroke();
        const ans = [['#E84A4A', '#A8282E'], ['#3C8DE8', '#1F5BA8'], ['#FFD23F', '#C99A12'], ['#4CC26B', '#2A8343'], ['#FF9A2E', '#C4650C'], ['#9B6BE0', '#6840A8']][(ri * 3 + i) % 6];
        g.fillStyle = ans[0]; g.strokeStyle = ans[1]; g.lineWidth = 3;
        g.beginPath(); g.moveTo(x - 24, r.y - h + 6); g.lineTo(x, r.y - h - 50); g.lineTo(x + 24, r.y - h + 6); g.closePath(); g.fill(); g.stroke();
      }
    });
    // Kem stand-in (feet at x 120, groundY − 6)
    const ph = (portrait ? 250 : 230) * scale;
    g.fillStyle = '#FFF4D6'; g.strokeStyle = '#B38A4A'; g.lineWidth = 3; g.beginPath(); g.roundRect(120 - 55, groundY - 6 - ph, 110, ph, 50); g.fill(); g.stroke();
    g.fillStyle = '#4FB8BE'; g.fillRect(120 - 45, groundY - 6 - ph * 0.62, 90, 14);
    // particles
    amb.parts.forEach((p, j) => { for (let q = 0; q < 4; q++) spr(im['particles/' + p], ((j * 4 + q) * 0.0837 % 1) * W, (0.12 + ((j * 4 + q) * 0.137 % 0.5)) * H, 26, 0.95); });
    // HUD + bubble stand-ins
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath(); g.roundRect(W - 160, 16, 144, 64, 20); g.fill();
    const bx = 24, by = portrait ? 120 : 20, bwid = portrait ? W - 48 : Math.min(640, W - 24 - 440);
    g.beginPath(); g.roundRect(bx, by, bwid, portrait ? 124 : 122, 26); g.fill();
    // ruler: horizon + ground line
    g.fillStyle = 'rgba(255,0,0,0.6)'; g.fillRect(0, hz, 14, 2); g.fillRect(0, groundY, 14, 2);
    return { url: c.toDataURL('image/png'), hz };
  })();
}

function pageSeams({ src, list, sky }) {
  const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = s; });
  return (async () => {
    let total = 0; for (const [, h] of list) total += h / 2 + 12;
    const out = document.createElement('canvas'); out.width = 1800; out.height = total;
    const o = out.getContext('2d'); o.fillStyle = '#9FCDEB'; o.fillRect(0, 0, out.width, out.height);
    const scores = []; let y = 0;
    for (const [n, h, zy, bg] of list) {
      const im = await load(src[n]);
      const c = document.createElement('canvas'); c.width = 2400; c.height = h; const g = c.getContext('2d');
      g.fillStyle = bg; g.fillRect(0, 0, 2400, h);
      g.drawImage(im, 0, 0, 1200, h); g.drawImage(im, 1200, 0, 1200, h);
      const d = g.getImageData(0, 0, 2400, h).data;
      const col = (x1, x2) => { let t = 0; for (let yy = 0; yy < h; yy++) { const i = (yy * 2400 + x1) * 4, j = (yy * 2400 + x2) * 4; for (let q = 0; q < 4; q++) t += Math.abs(d[i + q] - d[j + q]); } return t / h; };
      const seam = col(1199, 1200); let sum = 0; for (let x = 100; x < 1100; x++) sum += col(x, x + 1);
      scores.push(`${n.padEnd(22)} seam=${seam.toFixed(2)} interiorAvg=${(sum / 1000).toFixed(2)} ${seam <= Math.max(1, sum / 1000 * 3) ? 'OK' : 'CHECK'}`);
      o.drawImage(c, 0, y, 1200, h / 2);
      o.save(); o.setLineDash([6, 6]); o.strokeStyle = 'red'; o.lineWidth = 1.5; o.beginPath(); o.moveTo(600, y); o.lineTo(600, y + h / 2); o.stroke(); o.restore();
      const zh = (h / 2) / 4;
      o.imageSmoothingEnabled = false; o.drawImage(c, 1126, zy, 148, zh, 1210, y, 592, zh * 4); o.imageSmoothingEnabled = true;
      o.save(); o.setLineDash([8, 6]); o.strokeStyle = 'red'; o.lineWidth = 2; o.beginPath(); o.moveTo(1506, y); o.lineTo(1506, y + zh * 4); o.stroke(); o.restore();
      y += h / 2 + 12;
    }
    return { url: out.toDataURL('image/png'), scores };
  })();
}

(async () => {
  fs.mkdirSync(ART, { recursive: true });
  const b = await chromium.launch(); const pg = await b.newPage();
  await pg.setContent('<html><body style="margin:0"></body></html>');
  const save = (url, file) => fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  const only = process.argv[2];
  for (const [W, H] of VPS) for (const t of TIMES) {
    const vp = `${W}x${H}`; if (only && !`${vp}_${t}`.includes(only)) continue;
    const r = await pg.evaluate(pageScene, { W, H, t, sky: SKY[t], ground: GROUND[t], src: SRC, amb: AMB[t] });
    save(r.url, path.join(ART, `scene_${vp}_${t}.png`)); console.log(vp, t, 'horizon', Math.round(r.hz));
  }
  if (!only) {
    const list = TIMES.flatMap(t => [['env/far_' + t, 420, 270, SKY[t].at(-1)], ['env/village_' + t, 360, 250, SKY[t].at(-1)], ['env/street_' + t, 300, 240, GROUND[t][0]]]);
    list.push(['env/village_glow', 360, 230, '#2A2F60']);
    const sm = await pg.evaluate(pageSeams, { src: SRC, list }); save(sm.url, path.join(ART, 'env_seams.png')); console.log(sm.scores.join('\n'));
  }
  await b.close(); console.log('wrote', ART);
  console.log('GROUND', JSON.stringify(GROUND)); console.log('AMB', JSON.stringify(AMB));
})().catch(e => { console.error(e); process.exit(1); });
