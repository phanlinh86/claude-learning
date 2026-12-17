// Mimo's Oasis Tower: composed desert-oasis preview scenes + seam test + asset sheet (Playwright + canvas, no network).
// Run after tools/art_env.js:   node tools/env_scenes.js [filter]
// Writes docs/art/env_scene_<1556x720|960x720|720x1556>_<morning|noon|sunset|night>.png, docs/art/env_seams.png (each
// tileable layer drawn twice side by side, seam marked + 4x zoom on the join), docs/art/env_sheet.png (palm, rock, cloud
// ride, sun, moon, clouds, particles on each sky) and prints seam scores + the RECIPE.
//
// RECIPE = what render.js should do (logical px; landscape H = 720, portrait W = 720). All layers bottom-anchored: screen
// y of the layer's BOTTOM edge = bottom·H, scale k (1 landscape, 1.36 portrait) → drawn size 1200k × hk, tiled from the
// centre (tile centre at W/2):
//   sky gradient (DESIGN §3, 0 → 0.85H landscape / 0.78H portrait) → stars (night) → sun / moon → clouds (tinted) →
//   far → FARFILL below far → mid → GROUNDFILL from mid bottom − 2 down → ground → palm (crown over the coconut end) →
//   seesaw → sandstone rock (top y 18 at tower.baseTop) → blocks → cloud ride + mango → Mimo → particles.
// Night needs no extra tint over the layers (darkness is baked in); if the renderer still wants one, keep it ≤ 0.12 and
// apply it to sky/far/mid only (never the ground band under the crates, crates, Mimo or the bubble).
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { GROUNDFILL, FARFILL, SKY, MOODS, PALM } = require('./art_env.js');
const ROOT = path.join(__dirname, '..');
const A = path.join(ROOT, 'game/assets/default');
const ART = path.join(ROOT, 'docs/art');

const PARTS = ['sparkle', 'dew', 'pollen', 'petal', 'leaf', 'fluff', 'firefly', 'puff', 'dust', 'confetti_a', 'confetti_b', 'star', 'butterfly'];
const ENV1 = ['cloud_a', 'cloud_b', 'cloud_c', 'sun', 'moon', 'rock', 'cloud_ride', 'palm'];
const NAMES = [...ENV1.map(n => 'env/' + n), ...MOODS.flatMap(m => ['far', 'mid', 'ground'].map(l => `env/${l}_${m}`)), ...PARTS.map(p => 'particles/' + p)];
const SRC = {}; for (const n of NAMES) SRC[n] = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n + '.svg')).toString('base64');

// per mood: sun/moon position (fraction of W, H), cloud tint [colour, amount] + alpha, stars, particles
const AMB = {
  morning: { sun: [0.13, 0.33, 1], moon: 0, stars: 0, cloud: ['#FFE3D2', 0.35], cloudA: 0.95, rot: 0.2, parts: [['dew', 6, 16], ['sparkle', 4, 18], ['butterfly', 2, 26]] },
  noon: { sun: [0.66, 0.1, 1], moon: 0, stars: 0, cloud: ['#FFFFFF', 0], cloudA: 1, rot: 0.5, parts: [['pollen', 8, 14], ['butterfly', 3, 26], ['leaf', 3, 20]] },
  sunset: { sun: [0.86, 0.42, 1], moon: 0, stars: 0, cloud: ['#FFC2A2', 0.45], cloudA: 0.95, rot: 0.8, parts: [['fluff', 6, 26], ['pollen', 5, 12]] },
  night: { sun: 0, moon: [0.8, 0.14], stars: 1, cloud: ['#5A6496', 0.7], cloudA: 0.55, rot: 1.1, parts: [['firefly', 10, 22], ['star', 3, 16]] },
};
const RECIPE = {
  landscape: { k: 1, far: 0.76, mid: 0.86, ground: 1.0, sky: 0.85, clouds: [['a', 0.18, 0.2, 1], ['b', 0.5, 0.1, 0.8], ['c', 0.8, 0.24, 0.9]] },
  portrait: { k: 1.36, far: 0.72, mid: 0.80, ground: 1.0, sky: 0.78, clouds: [['a', 0.26, 0.17, 1.1], ['b', 0.74, 0.1, 0.9], ['c', 0.5, 0.33, 1]] },
};
const VPS = [[1556, 720], [960, 720], [720, 1556]];
const COLORS = { red: ['#E84A4A', '#A8282E', '#F7A0A0'], blue: ['#3C8DE8', '#1F5BA8', '#A6CCF5'], yellow: ['#FFD23F', '#C99A12', '#FFEB9C'], green: ['#4CC26B', '#2A8343', '#A8E6B8'],
  orange: ['#FF9A2E', '#C4650C', '#FFCB8E'], purple: ['#8E44AD', '#6840A8', '#D2BDF3'] };

function pageScene({ W, H, mood, R, sky, ground, farfill, src, amb, colors, palm }) {
  const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = s; });
  return (async () => {
    const im = {}; for (const k of Object.keys(src)) im[k] = await load(src[k]);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const portrait = H > W, k = R.k;
    const sk = g.createLinearGradient(0, 0, 0, H * R.sky); sk.addColorStop(0, sky[0]); sk.addColorStop(1, sky[1]);
    g.fillStyle = sk; g.fillRect(0, 0, W, H);
    const spr = (img, x, y, w, a = 1, h, rot = 0) => { h = h || w * img.height / img.width; g.save(); g.globalAlpha = a; g.translate(x, y); g.rotate(rot); g.drawImage(img, -w / 2, -h / 2, w, h); g.restore(); };
    const tinted = (img, col, amt) => { const o = document.createElement('canvas'); o.width = img.width * 2; o.height = img.height * 2; const q = o.getContext('2d'); q.drawImage(img, 0, 0, o.width, o.height); if (amt > 0) { q.globalCompositeOperation = 'source-atop'; q.globalAlpha = amt; q.fillStyle = col; q.fillRect(0, 0, o.width, o.height); } return o; };
    if (amb.stars) { let s = 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; for (let i = 0; i < 70; i++) { const x = r() * W, y = r() * H * 0.5, rr = 0.8 + r() * 1.6; g.globalAlpha = 0.5 + r() * 0.5; g.fillStyle = '#FFF6D8'; g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill(); } g.globalAlpha = 1; for (let i = 0; i < 6; i++) spr(im['particles/star'], (0.1 + i * 0.16) * W, (0.06 + (i % 3) * 0.09) * H, 18, 0.9); }
    if (amb.sun) spr(im['env/sun'], amb.sun[0] * W, amb.sun[1] * H, portrait ? 250 : 230, amb.sun[2]);
    if (amb.moon) spr(im['env/moon'], amb.moon[0] * W, amb.moon[1] * H, portrait ? 170 : 150);
    for (const [kk, x, y, s] of R.clouds) { const t = tinted(im['env/cloud_' + kk], amb.cloud[0], amb.cloud[1]); spr(t, x * W, y * H, 320 * s, amb.cloudA, 170 * s); }
    const tile = (name, bottom) => { const img = im[name], tw = img.width * k, th = img.height * k, byy = bottom * H; const x0 = (((W / 2 - tw / 2) % tw) + tw) % tw - tw; /* tile CENTRE at W/2 */ const xs = []; for (let x = x0 - tw; x < W; x += tw) { g.drawImage(img, Math.round(x), Math.round(byy - th), Math.ceil(tw) + 1, th); xs.push(x); } return { top: byy - th, xs }; };
    tile('env/far_' + mood, R.far); const fb = R.far * H; g.fillStyle = farfill; g.fillRect(0, fb - 1, W, H - fb + 1);
    tile('env/mid_' + mood, R.mid);
    const mb = R.mid * H; g.fillStyle = ground; g.fillRect(0, mb - 2, W, H - mb + 2);
    tile('env/ground_' + mood, R.ground + 2 / H);
    // ---- DESIGN §2 layout stand-ins (age 4: S 124, LW 139, LH 99, no insets) ----
    const LW = 139, LH = 99, groundY = H - (portrait ? 40 : 28);
    const tx = portrait ? 0.58 * W : Math.max(0.42 * W, 400);
    const baseW = LW + 60, ks = baseW / 220;
    const baseTop = portrait ? groundY - LH - 150 : groundY - 98 * ks;
    // sprites that are not baked per mood get the renderer's wash (ENV_NOTES): sunset #F2A878 0.15, night #262A64 (palm 0.4, rock 0.2)
    const wash = (img, nightA) => mood === 'night' ? tinted(img, '#262A64', nightA) : mood === 'sunset' ? tinted(img, '#F2A878', 0.15) : img;
    // palm seesaw stand-in (DESIGN §2): pivot right of the tower on the stand level, coconut end nearer the tower
    const sw = { x: portrait ? tx + LW / 2 + 110 : tx + LW / 2 + 150, y: portrait ? groundY - LH - 40 : groundY - 20, len: 190, tilt: 0.18 };
    const hitX = sw.x - Math.cos(sw.tilt) * sw.len / 2, hitY = sw.y - Math.sin(sw.tilt) * sw.len / 2;
    const ph = portrait ? 0.36 * H : 0.6 * H, ps = Math.min(ph / 520, (sw.y - 40) / (palm.base.y - palm.crown.y + 40));
    const pbx = hitX - (palm.crown.x - palm.base.x) * ps, pby = Math.min(groundY - 30, sw.y + 6);
    g.drawImage(wash(im['env/palm'], 0.4), pbx - palm.base.x * ps, pby - palm.base.y * ps, 300 * ps, 520 * ps);
    g.save(); g.translate(sw.x, sw.y); g.fillStyle = '#CDB38A'; g.strokeStyle = '#8E7656'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 0); g.lineTo(-26, 44); g.lineTo(26, 44); g.closePath(); g.fill(); g.stroke();
    g.rotate(sw.tilt); g.fillStyle = '#B98A5A'; g.strokeStyle = '#6E4A2C'; g.beginPath(); g.roundRect(-sw.len / 2, -14, sw.len, 14, 7); g.fill(); g.stroke();
    g.fillStyle = '#C9B27E'; g.beginPath(); g.roundRect(sw.len / 2 - 56, -20, 52, 8, 4); g.fill(); g.stroke(); g.restore();
    g.fillStyle = '#8A5A34'; g.beginPath(); g.arc(hitX + 6, hitY - 26, 12, 0, 7); g.fill();
    g.drawImage(wash(im['env/rock'], 0.2), tx - 130 * ks, baseTop - 18 * ks, 260 * ks, 120 * ks);
    if (portrait) { g.fillStyle = '#C9A872'; g.fillRect(tx - 10, baseTop + 98 * ks, 20, groundY - baseTop - 98 * ks); } // (portrait: the renderer decides the stand)
    const crate = (x, y, col, rot = 0) => {
      g.save(); g.translate(x, y); g.rotate(rot); const r = 0.16 * LH;
      g.lineWidth = 5; g.strokeStyle = col[1]; g.fillStyle = col[0]; g.beginPath(); g.roundRect(-LW / 2, -LH / 2, LW, LH, r); g.fill(); g.stroke();
      g.fillStyle = col[2]; g.beginPath(); g.roundRect(-LW / 2 + 3, -LH / 2 + 3, LW - 6, LH * 0.14, [r, r, 3, 3]); g.fill();
      g.strokeStyle = col[1]; g.globalAlpha = 0.35; g.lineWidth = 2.5; for (const yy of [-0.12, 0.16]) { g.beginPath(); g.moveTo(-LW / 2 + 8, yy * LH); g.lineTo(LW / 2 - 8, yy * LH); g.stroke(); } g.globalAlpha = 1;
      g.fillStyle = col[1]; for (const [ax, ay] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.beginPath(); g.arc(ax * (LW / 2 - 12), ay * (LH / 2 - 14) + 4, 3, 0, 7); g.fill(); }
      g.restore();
    };
    const order = Object.keys(colors), col = i => colors[order[i % order.length]];
    for (let i = 0; i < 3; i++) crate(tx + (i === 1 ? 4 : 0), baseTop - LH / 2 - i * LH, col(i));
    // goal (4 crates): cloud ride 150 px, mango stand-in sitting at its (100,30)
    const goalY = baseTop - 4 * LH - 8; const cs = 0.75;
    g.drawImage(im['env/cloud_ride'], tx - 100 * cs, goalY - 30 * cs, 200 * cs, 200 * cs);
    g.save(); g.translate(tx, goalY); g.fillStyle = '#F5B83D'; g.strokeStyle = '#B67A16'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(-26, -44, -14, -62); g.lineTo(14, -62); g.quadraticCurveTo(26, -44, 0, 0); g.fill(); g.stroke();
    g.fillStyle = '#8DB596'; g.beginPath(); g.ellipse(-6, -72, 6, 14, -0.4, 0, 7); g.ellipse(6, -72, 6, 14, 0.4, 0, 7); g.fill(); g.restore();
    // tray: answer colours on the ground band
    const slots = [];
    if (portrait) { const x0 = LW / 2 + 20, x1 = W - LW / 2 - 20; for (let i = 0; i < 4; i++) slots.push([x0 + (x1 - x0) * i / 3, groundY - LH / 2 - 6]); }
    else { const dx1 = tx + LW / 2 + (W > 1200 ? 240 : 60); let x = dx1 + 30 + LW / 2, y = groundY - LH / 2 - 6, n = 0; while (n < 6) { if (x > W - LW / 2 - 16) { x = dx1 + 30 + LW / 2; y -= LH + 40; } slots.push([x, y]); x += LW + 20; n++; } }
    slots.forEach(([x, y], i) => crate(x, y, col(3 + i)));
    // Mimo stand-in (oat cream, lilac overalls)
    const kh = portrait ? 300 : 330, kx = portrait ? 110 : 120, ky = portrait ? baseTop + 70 : groundY - 4;
    g.lineWidth = 4; g.strokeStyle = '#9C7B5C';
    g.fillStyle = '#B6A7C9'; g.beginPath(); g.ellipse(kx, ky - kh * 0.2, kh * 0.2, kh * 0.2, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#F3E6D3'; g.beginPath(); g.arc(kx, ky - kh * 0.58, kh * 0.22, 0, 7); g.fill(); g.stroke();
    for (const dx of [-0.08, 0.08]) { g.beginPath(); g.ellipse(kx + dx * kh, ky - kh * 0.88, kh * 0.05, kh * 0.14, dx, 0, 7); g.fill(); g.stroke(); }
    // particles
    let q = 0; for (const [p, n, sz] of amb.parts) for (let j = 0; j < n; j++, q++) spr(im['particles/' + p], ((q * 0.1137 + 0.05) % 1) * W, (0.1 + ((q * 0.173) % 0.55)) * H, sz, 0.95, 0, p === 'leaf' ? q : 0);
    // HUD + bubble stand-ins
    g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.roundRect(W - 160, 16, 144, 64, 20); g.fill();
    g.beginPath(); g.roundRect(portrait ? 20 : 180, portrait ? 30 : 14, portrait ? W - 200 : 360, portrait ? 96 : 70, 22); g.fill();
    return c.toDataURL('image/png');
  })();
}

function pageSeams({ src, list }) {
  const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = s; });
  return (async () => {
    const out = document.createElement('canvas'); out.width = 1810; out.height = list.reduce((a, [, h]) => a + h / 2 + 12, 0); const o = out.getContext('2d');
    o.fillStyle = '#7FA7C9'; o.fillRect(0, 0, out.width, out.height);
    const scores = []; let y = 0;
    for (const [n, h, zy] of list) {
      const im = await load(src[n]);
      const c = document.createElement('canvas'); c.width = 2400; c.height = h; const g = c.getContext('2d');
      g.drawImage(im, 0, 0, 1200, h); g.drawImage(im, 1200, 0, 1200, h);
      const d = g.getImageData(0, 0, 2400, h).data;
      const col = (x1, x2) => { let t = 0; for (let yy = 0; yy < h; yy++) { const i = (yy * 2400 + x1) * 4, j = (yy * 2400 + x2) * 4; for (let q = 0; q < 4; q++) t += Math.abs(d[i + q] - d[j + q]); } return t / h; };
      const seam = col(1199, 1200); let sum = 0; for (let x = 100; x < 1100; x++) sum += col(x, x + 1);
      scores.push(`${n.padEnd(22)} seam=${seam.toFixed(2)} interiorAvg=${(sum / 1000).toFixed(2)} ${seam <= Math.max(1, sum / 1000 * 3) ? 'OK' : 'CHECK'}`);
      o.drawImage(c, 0, y, 1200, h / 2);
      o.save(); o.setLineDash([6, 6]); o.strokeStyle = 'red'; o.lineWidth = 1.5; o.beginPath(); o.moveTo(600, y); o.lineTo(600, y + h / 2); o.stroke(); o.restore();
      const zh = Math.min(h - zy, (h / 2) / 4);
      o.imageSmoothingEnabled = false; o.drawImage(c, 1126, zy, 148, zh, 1210, y, 592, zh * 4); o.imageSmoothingEnabled = true;
      o.save(); o.setLineDash([8, 6]); o.strokeStyle = 'red'; o.lineWidth = 2; o.beginPath(); o.moveTo(1506, y); o.lineTo(1506, y + zh * 4); o.stroke(); o.restore();
      y += h / 2 + 12;
    }
    return { url: out.toDataURL('image/png'), scores };
  })();
}

function pageSheet({ src, parts, skies }) {
  const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = s; });
  return (async () => {
    const im = {}; for (const k of Object.keys(src)) im[k] = await load(src[k]);
    const c = document.createElement('canvas'); c.width = 1400; c.height = 1000; const g = c.getContext('2d');
    skies.forEach(([a, b], i) => { const sk = g.createLinearGradient(0, 0, 0, 1000); sk.addColorStop(0, a); sk.addColorStop(1, b); g.fillStyle = sk; g.fillRect(i * 350, 0, 350, 1000); });
    g.drawImage(im['env/rock'], 40, 30, 520, 240);
    g.strokeStyle = 'rgba(220,0,0,0.8)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(40 + 40, 30 + 36); g.lineTo(40 + 480, 30 + 36); g.stroke(); // top y=18 (x2)
    g.fillStyle = 'red'; g.beginPath(); g.arc(40 + 260, 30 + 232, 4, 0, 7); g.fill(); // anchor (130,116)
    g.drawImage(im['env/cloud_ride'], 600, 20, 300, 300); g.beginPath(); g.arc(600 + 150, 20 + 45, 4, 0, 7); g.fill(); // (100,30)
    // palm 1:1 with its anchors: trunk base (80,512), crown (210,90), coconuts
    const px = 1070, py = 40; g.drawImage(im['env/palm'], px, py, 300, 520);
    g.strokeStyle = 'rgba(220,0,0,0.5)'; g.lineWidth = 1; g.strokeRect(px, py, 300, 520);
    g.fillStyle = 'red'; for (const [x, y] of [[80, 512], [210, 90]]) { g.beginPath(); g.arc(px + x, py + y, 4, 0, 7); g.fill(); }
    g.fillStyle = 'blue'; for (const [x, y] of [[195, 110], [215, 118], [232, 108]]) { g.beginPath(); g.arc(px + x, py + y, 2.5, 0, 7); g.fill(); }
    g.drawImage(im['env/sun'], 40, 330, 200, 200); g.drawImage(im['env/moon'], 900, 360, 160, 160);
    ['cloud_a', 'cloud_b', 'cloud_c'].forEach((n, i) => g.drawImage(im['env/' + n], 240 + i * 220, 360, 220, 117));
    parts.forEach((p, i) => { const x = 40 + i * 104, y = 640; g.drawImage(im['particles/' + p], x, y, 64, 64); g.drawImage(im['particles/' + p], x + 16, y + 90, 32, 32); g.drawImage(im['particles/' + p], x + 16, y + 150, 32, 32); });
    return c.toDataURL('image/png');
  })();
}

(async () => {
  fs.mkdirSync(ART, { recursive: true });
  const b = await chromium.launch(); const pg = await b.newPage();
  await pg.setContent('<html><body style="margin:0"></body></html>');
  // keep each PNG ≤ 400 KB (DESIGN §4.3): big files are re-saved as a 256-colour dithered PNG (python3 + Pillow)
  const shrink = file => { if (fs.statSync(file).size > 380000) require('child_process').execFileSync('python3', ['-c', 'import sys;from PIL import Image;f=sys.argv[1];Image.open(f).convert("RGB").quantize(256,dither=Image.Dither.FLOYDSTEINBERG).save(f,optimize=True)', file]); };
  const save = (url, file) => { fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64')); shrink(file); };
  const only = process.argv[2];
  for (const [W, H] of VPS) for (const m of MOODS) {
    const vp = `${W}x${H}`; if (only && !`${vp}_${m}`.includes(only)) continue;
    const R = H > W ? RECIPE.portrait : RECIPE.landscape;
    save(await pg.evaluate(pageScene, { W, H, mood: m, R, sky: SKY[m], ground: GROUNDFILL[m], farfill: FARFILL[m], src: SRC, amb: AMB[m], colors: COLORS, palm: PALM }), path.join(ART, `env_scene_${vp}_${m}.png`));
  }
  if (!only) {
    const list = MOODS.flatMap(m => [['env/far_' + m, 420, 200], ['env/mid_' + m, 380, 180], ['env/ground_' + m, 260, 40]]);
    const sm = await pg.evaluate(pageSeams, { src: SRC, list }); save(sm.url, path.join(ART, 'env_seams.png')); console.log(sm.scores.join('\n'));
    save(await pg.evaluate(pageSheet, { src: SRC, parts: PARTS, skies: MOODS.map(m => SKY[m]) }), path.join(ART, 'env_sheet.png'));
  }
  await b.close(); console.log('wrote', ART);
  console.log('RECIPE', JSON.stringify({ landscape: RECIPE.landscape, portrait: RECIPE.portrait, palm: PALM, groundfill: GROUNDFILL, farfill: FARFILL, sky: SKY }));
})().catch(e => { console.error(e); process.exit(1); });
