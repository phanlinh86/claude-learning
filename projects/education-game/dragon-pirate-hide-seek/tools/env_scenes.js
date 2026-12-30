// Kai's Pirate Island Hide & Seek: environment preview scenes + seam test (Playwright + canvas).
// Run after tools/art_env.js:   node tools/env_scenes.js [filter]
// Writes docs/art/scene_<1556x720|960x720|720x1556>_<sunny|breezy|rain|rainbow>.png and docs/art/env_seams.png
// (each tileable layer drawn twice side by side, seam marked + 4x zoom on the join) and prints seam scores + AMB.
//
// The scene mirrors render.js's backdrop geometry (DESIGN §2): hz = max(0.28H, backRow.y − 0.55·backSpotH);
// far bottom = hz − 20 (k 1, portrait 1.25) → island bottom = hz + 30 (same k) → GROUND gradient from hz + 20 → beach
// bottom = H + 4 (k = max(1, (H − hz)/300·0.55)); tiles are aligned so tile x 520 sits at the screen centre.
// Rainbow (behind the far layer) sits on the sea horizon; rain: darkness overlay over the BACKDROP only, then
// island_glow (alpha = lamps), then props/places/friends at full brightness, then the rain drops in front.
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { GROUND, SKY, WEATHERS, FAR_HORIZON } = require('./art_env.js');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const ART = path.join(ROOT, 'docs/art');

const PARTS = ['mote', 'sparkle', 'bubble', 'leaf', 'sand', 'drop', 'splash', 'star', 'puff', 'coin', 'gem', 'confetti_a', 'confetti_b', 'firefly'];
const NAMES = ['env/cloud_a', 'env/cloud_b', 'env/cloud_c', 'env/cloud_rain', 'env/sun', 'env/rainbow', 'env/chest', 'env/bench', 'env/ship', 'env/ship_lit',
  'env/lantern', 'env/lantern_on', 'env/island_glow',
  ...WEATHERS.flatMap(w => ['far', 'island', 'beach'].map(l => `env/${l}_${w}`)), ...PARTS.map(p => 'particles/' + p)];
const SRC = {}; for (const n of NAMES) SRC[n] = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n + '.svg')).toString('base64');

// per-weather ambience used by the preview (suggested values for weather.js / render.js)
const AMB = {
  sunny: { sun: [0.2, 0.12], clouds: [['a', 0.36, 0.1, 0.7], ['b', 0.72, 0.16, 0.6]], cloudA: 0.95, darkness: 0, lamps: 0, rainbow: 0, rain: 0, parts: ['sparkle', 'sparkle', 'bubble'] },
  breezy: { sun: [0.5, 0.12], clouds: [['a', 0.12, 0.1, 0.8], ['b', 0.36, 0.2, 0.6], ['c', 0.62, 0.08, 0.75], ['b', 0.86, 0.18, 0.55], ['a', 0.98, 0.3, 0.5]], cloudA: 0.95, darkness: 0, lamps: 0, rainbow: 0, rain: 0, parts: ['leaf', 'leaf', 'sand'] },
  rain: { sun: null, clouds: [['rain', 0.1, 0.08, 1], ['rain', 0.42, 0.13, 0.9], ['rain', 0.72, 0.06, 1.05], ['rain', 0.95, 0.18, 0.85]], cloudA: 1, darkness: 0.14, lamps: 0.6, rainbow: 0, rain: 1, parts: [] },
  rainbow: { sun: [0.84, 0.3], clouds: [['a', 0.18, 0.1, 0.7], ['c', 0.52, 0.07, 0.6], ['b', 0.68, 0.22, 0.5]], cloudA: 0.9, darkness: 0, lamps: 0, rainbow: 1, rain: 0, parts: ['sparkle', 'bubble', 'sparkle'] },
};
const VPS = [[1556, 720], [960, 720], [720, 1556]];

function pageScene({ W, H, t, sky, ground, src, amb, FH }) {
  const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = s; });
  return (async () => {
    const im = {}; for (const k of Object.keys(src)) im[k] = await load(src[k]);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const portrait = H > W, tall = H / W > 1.6, scale = tall ? 1.15 : 1, spotW = 220 * scale;
    const groundY = H - (portrait ? 40 : 28);
    const rows = portrait ? [{ y: 0.47 * H, s: 0.88 }, { y: 0.62 * H, s: 0.94 }, { y: groundY - 300, s: 1 }] : [{ y: 0.58 * H, s: 0.86 }, { y: groundY - 150, s: 1 }];
    const hz = Math.max(H * 0.28, rows[0].y - spotW * 0.8 * rows[0].s * 0.55);
    const kB = portrait ? 1.25 : 1, kS = Math.max(1, (H - hz) / 300 * 0.55);
    const sk = g.createLinearGradient(0, 0, 0, hz); sk.addColorStop(0, sky[0]); sk.addColorStop(1, sky[1]);
    g.fillStyle = sk; g.fillRect(0, 0, W, H);
    const spr = (img, x, y, w, a = 1, rot = 0) => { const h = w * img.height / img.width; g.save(); g.globalAlpha = a; g.translate(x, y); g.rotate(rot); g.drawImage(img, -w / 2, -h / 2, w, h); g.restore(); };
    if (amb.sun) spr(im['env/sun'], amb.sun[0] * W, Math.max(70, Math.min(hz - 180, amb.sun[1] * H)), portrait ? 110 : 170);
    const seaY = hz - 20 - (420 - FH) * kB;   // screen y of the sea horizon
    if (amb.rainbow) { const rw = Math.min(W * 1.1, seaY * 1.2 * 1200 / 520), rh = rw * 520 / 1200; g.save(); g.globalAlpha = amb.rainbow; g.drawImage(im['env/rainbow'], W * 0.56 - rw / 2, seaY + 6 - rh, rw, rh); g.restore(); }
    for (const [k, x, y, s] of amb.clouds) spr(im['env/cloud_' + k], x * W, Math.min(hz - 160, y * H + 40), 320 * s * (portrait ? 0.85 : 1), amb.cloudA);
    const tile = (name, bottomY, k) => { const img = im[name], tw = img.width * k, th = img.height * k; let x0 = (W / 2 - 520 * k) % tw; if (x0 > 0) x0 -= tw;
      for (let x = x0 - tw; x < W; x += tw) g.drawImage(img, Math.round(x), Math.round(bottomY - th), Math.ceil(tw) + 1, th); };
    tile('env/far_' + t, hz - 20, kB);
    tile('env/island_' + t, hz + 30, kB);
    const gr = g.createLinearGradient(0, hz, 0, H); gr.addColorStop(0, ground[0]); gr.addColorStop(1, ground[1]);
    g.fillStyle = gr; g.fillRect(0, hz + 20, W, H - hz);
    tile('env/beach_' + t, H + 4, kS);
    if (amb.darkness) { g.fillStyle = `rgba(20,22,60,${amb.darkness})`; g.fillRect(0, 0, W, H); }
    if (amb.lamps) { g.save(); g.globalAlpha = amb.lamps; tile('env/island_glow', hz + 30, kB); g.restore(); }
    // ---- props (chest centre on the ground at x = W − 150) ----
    const C = { x: W - 150, y: groundY - 10 }, cw = 150, k = cw / 200, lit = amb.lamps >= 0.5;
    const tw = cw * 1.3, th = tw * 200 / 260;
    g.drawImage(im[lit ? 'env/ship_lit' : 'env/ship'], C.x + cw * 0.05 - tw / 2, C.y - th - cw * 0.25, tw, th);
    const lanH = 110, lanW = lanH * 48 / 120, lx = C.x - cw * 0.62;
    g.drawImage(im[lit ? 'env/lantern_on' : 'env/lantern'], lx - lanW / 2, C.y - 4 - lanH, lanW, lanH);
    const bw = 200; g.drawImage(im['env/bench'], C.x - 175 - bw / 2, C.y + 4 - bw * 84 / 360, bw, bw * 90 / 360);
    g.drawImage(im['env/chest'], C.x - cw / 2, C.y - 132 * k, cw, 140 * k);
    // treasure shimmer stand-in from (100,62): a few coins bobbing over the heap
    for (const [dx, dy, s] of [[-22, -26, 22], [6, -40, 20], [26, -20, 18]]) spr(im['particles/coin'], C.x + dx, C.y - 70 * k + dy, s, 0.95);
    // hiding places (grey boxes) + answer hats peeking (contrast check) + a warm pool when lamps are on
    const lay = portrait ? [[0, 2], [1, 2], [2, 2]] : [[0, 3], [1, 3]];
    lay.forEach(([ri, n]) => {
      const r = rows[ri], w = spotW * r.s, h = 0.8 * w;
      const x0 = portrait ? spotW * 0.6 : (ri === 0 ? spotW * 0.6 : 250), x1 = portrait ? W - spotW * 0.6 : (ri === 0 ? W - spotW * 0.6 : W - 260);
      for (let i = 0; i < n; i++) {
        const x = portrait ? x0 + (x1 - x0) * (i + (ri % 2 ? 0.35 : 0.15)) / (n - 0.5) : x0 + (x1 - x0) / n * (i + (ri === 0 ? 0.3 : 0.5));
        if (amb.lamps > 0.3) { const pg = g.createRadialGradient(x, r.y - h, 5, x, r.y - h, w * 0.7); pg.addColorStop(0, 'rgba(255,214,140,0.3)'); pg.addColorStop(1, 'rgba(255,214,140,0)'); g.fillStyle = pg; g.fillRect(x - w, r.y - h - w, 2 * w, 2 * w); }
        g.fillStyle = 'rgba(150,140,150,0.6)'; g.strokeStyle = 'rgba(90,80,90,0.7)'; g.lineWidth = 2;
        g.beginPath(); g.roundRect(x - w / 2, r.y - h, w, h, 18); g.fill(); g.stroke();
        const ans = [['#E84A4A', '#A8282E'], ['#3C8DE8', '#1F5BA8'], ['#FFD23F', '#C99A12'], ['#4CC26B', '#2A8343'], ['#FF9A2E', '#C4650C'], ['#9B6BE0', '#6840A8'], ['#FF8FC0', '#C9558A']][(ri * 3 + i) % 7];
        g.fillStyle = ans[0]; g.strokeStyle = ans[1]; g.lineWidth = 3;
        g.beginPath(); g.moveTo(x - 34, r.y - h + 6); g.quadraticCurveTo(x, r.y - h - 52, x + 34, r.y - h + 6); g.closePath(); g.fill(); g.stroke();
      }
    });
    // Kai stand-in (feet at x 120, groundY − 6)
    const ph = (portrait ? 250 : 230) * scale;
    g.fillStyle = '#A8DCCB'; g.strokeStyle = '#4E8C7C'; g.lineWidth = 3; g.beginPath(); g.roundRect(120 - 55, groundY - 6 - ph, 110, ph, 50); g.fill(); g.stroke();
    g.fillStyle = '#6B4A34'; g.fillRect(120 - 45, groundY - 6 - ph + 6, 90, 22);
    // weather particles
    amb.parts.forEach((p, j) => { for (let q = 0; q < 4; q++) spr(im['particles/' + p], ((j * 4 + q) * 0.0837 % 1) * W, (0.12 + ((j * 4 + q) * 0.137 % 0.5)) * H, 26, 0.95, q * 0.7); });
    if (amb.rain) {
      const hr = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
      for (let i = 0; i < 70; i++) { const x = hr(i) * W, y = hr(i + 99) * H; spr(im['particles/drop'], x, y, 16, 0.75, 0.18); }
      for (let i = 0; i < 12; i++) { const x = hr(i + 300) * W, y = groundY - 30 - hr(i + 500) * 220; spr(im['particles/splash'], x, y, 24, 0.85); }
    }
    // HUD + bubble stand-ins
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath(); g.roundRect(W - 160, 16, 144, 64, 20); g.fill();
    const bx = 24, by = portrait ? 120 : 20, bwid = portrait ? W - 48 : Math.min(640, W - 24 - 440);
    g.beginPath(); g.roundRect(bx, by, bwid, portrait ? 124 : 122, 26); g.fill();
    // rulers: sea horizon (blue), hz (red), ground line (red)
    g.fillStyle = 'rgba(0,0,255,0.6)'; g.fillRect(0, seaY, 14, 2);
    g.fillStyle = 'rgba(255,0,0,0.6)'; g.fillRect(0, hz, 14, 2); g.fillRect(0, groundY, 14, 2);
    return { url: c.toDataURL('image/png'), hz, seaY };
  })();
}

function pageSeams({ src, list }) {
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
  for (const [W, H] of VPS) for (const t of WEATHERS) {
    const vp = `${W}x${H}`; if (only && !`${vp}_${t}`.includes(only)) continue;
    const r = await pg.evaluate(pageScene, { W, H, t, sky: SKY[t], ground: GROUND[t], src: SRC, amb: AMB[t], FH: FAR_HORIZON });
    save(r.url, path.join(ART, `scene_${vp}_${t}.png`)); console.log(vp, t, 'hz', Math.round(r.hz), 'sea horizon', Math.round(r.seaY));
  }
  if (!only) {
    const list = WEATHERS.flatMap(t => [['env/far_' + t, 420, 270, SKY[t][1]], ['env/island_' + t, 360, 220, SKY[t][1]], ['env/beach_' + t, 300, 200, GROUND[t][0]]]);
    list.push(['env/island_glow', 360, 200, '#2A2F60']);
    const sm = await pg.evaluate(pageSeams, { src: SRC, list }); save(sm.url, path.join(ART, 'env_seams.png')); console.log(sm.scores.join('\n'));
  }
  await b.close(); console.log('wrote', ART);
  console.log('GROUND', JSON.stringify(GROUND)); console.log('AMB', JSON.stringify(AMB));
})().catch(e => { console.error(e); process.exit(1); });
