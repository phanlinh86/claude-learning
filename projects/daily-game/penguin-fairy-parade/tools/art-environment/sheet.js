// Visual QA for Tuck's Egg Parade environment art. Renders into docs/art/:
//  env_<chapter>_seam.png   ground tiled 2x2 at 512 px (seams at the magenta ticks)
//  env_<chapter>_edge.png   edge tiled 3x in a row (top), then 3 rows stacked outward 52 px apart over the moss (as render.js does)
//  env_<chapter>_scene.png  960x540 composed scene: dark fill, ground as 384 px tiles, edge strips on all 4 sides rotated so the
//                           bottom faces inward, decor on the banks (landmark once), egg-coloured ovals + a navy/white Tuck blob
//  env_<chapter>_decor.png  the 4 props big (170 px) and at play size (84 px)
//  env_particles.png        every particle at 4x and 1x on the 4 floors
// Usage: node tools/art-environment/sheet.js [assetsDir] [outDir]
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const A = path.resolve(process.argv[2] || path.join(__dirname, '../../game/assets/default'));
const OUT = path.resolve(process.argv[3] || path.join(__dirname, '../../docs/art'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'tep-env-'));
fs.mkdirSync(OUT, { recursive: true });
const LEVELS = ['ring', 'brook', 'hollow', 'glade'];
const DARK = require('./gen.js').PAL;
const PARTS = ['petal', 'pollen', 'dew', 'bluepetal', 'leaf', 'firefly', 'glint', 'sparkle', 'ripple', 'shell', 'feather'];
const LPART = { ring: ['petal', 'pollen', 'petal'], brook: ['bluepetal', 'dew', 'glint'], hollow: ['leaf', 'pollen', 'leaf'], glade: ['firefly', 'glint', 'firefly'] };
const DIM = {};

const page = lv => `<!doctype html><html><body style="margin:0;background:#fff">
<canvas id="seam" width="1024" height="1024"></canvas><br>
<canvas id="edge" width="1536" height="300"></canvas><br>
<canvas id="scene" width="960" height="540"></canvas><br>
<canvas id="decor" width="1060" height="260"></canvas>
<script>
const A = ${JSON.stringify('file://' + A)}, B = ${JSON.stringify(lv)}, DK = ${JSON.stringify(DARK[lv].dark)}, PART = ${JSON.stringify(LPART[lv])}, DIM = ${JSON.stringify(DIM)};
const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = s; });
(async () => {
  const d = A + '/biomes/' + B + '/';
  const ground = await load(d + 'ground.svg'), edge = await load(d + 'edge.svg');
  const decor = []; for (let i = 0; i < 4; i++) decor.push(await load(d + 'decor_' + i + '.svg'));
  const parts = {}; for (const p of new Set(PART)) parts[p] = await load(A + '/particles/' + p + '.svg');
  // (1) seam test 2x2
  let c = document.getElementById('seam').getContext('2d');
  for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) c.drawImage(ground, x * 512, y * 512, 512, 512);
  c.fillStyle = '#f0f'; for (const v of [512]) { c.fillRect(v - 1, 0, 2, 14); c.fillRect(0, v - 1, 14, 2); }
  // (2) edge: plain x3 tiling over the sky, then 3 rows stacked outward (outer rows first) like render.js
  c = document.getElementById('edge').getContext('2d');
  c.fillStyle = c.createPattern(ground, 'repeat'); c.fillRect(0, 0, 1536, 300);
  for (let x = 0; x < 3; x++) c.drawImage(edge, x * 512, 0, 512, 72);
  for (let row = 2; row >= 0; row--) { const off = (row * 173) % 512; for (let x = -off; x < 1536; x += 512) c.drawImage(edge, x, 230 - 72 - row * 52, 512, 72); }
  c.fillStyle = '#f0f'; for (const v of [512, 1024]) c.fillRect(v - 1, 0, 2, 10);
  // (3) scene
  const W = 960, H = 540, ar = { x0: 28, y0: 76, x1: 932, y1: 516 };
  c = document.getElementById('scene').getContext('2d');
  c.fillStyle = DK; c.fillRect(0, 0, W, H);
  const t = document.createElement('canvas'); t.width = t.height = 384; t.getContext('2d').drawImage(ground, 0, 0, 384, 384);
  c.fillStyle = c.createPattern(t, 'repeat'); c.fillRect(0, 0, W, H);
  const sides = [[ar.x0 - 72, ar.y0, 0, ar.x1 - ar.x0 + 144], [ar.x1, ar.y0 - 72, Math.PI / 2, ar.y1 - ar.y0 + 144], [ar.x1 + 72, ar.y1, Math.PI, ar.x1 - ar.x0 + 144], [ar.x0, ar.y1 + 72, -Math.PI / 2, ar.y1 - ar.y0 + 144]];
  for (const [ox, oy, a, len] of sides) for (let row = 2; row >= 0; row--) { c.save(); c.translate(ox, oy); c.rotate(a); const off = (row * 173) % 512; for (let x = -off; x < len; x += 512) c.drawImage(edge, x, -72 - row * 52, 512, 72); c.restore(); }
  const AW = ar.x1 - ar.x0, AH = ar.y1 - ar.y0, s = 84;
  // decor: landmark once (top bank, between score and buttons, bigger), props on the side and bottom banks
  // same placement as render.js _decorSpots() for a 960x540 desktop arena (W <= 1000: the landmark sits on the bottom bank)
  const spots = [], nSide = Math.max(1, Math.round(AH / 260));
  for (let i = 0; i < nSide; i++) { const y = ar.y0 + AH * (i + 0.6) / (nSide + 0.2); if (i % 2 === 0) spots.push([Math.max(ar.x0 - 30, s * 0.5 + 2), y, 1, s, false]); spots.push([Math.min(ar.x1 + 30, W - s * 0.45 - 2), y + 40, i % 2 === 0 ? 2 : 3, s * 0.9, true]); }
  const nB = Math.max(1, Math.round(AW / 330));
  for (let i = 0; i < nB; i++) { const x = ar.x0 + AW * (i + 0.5) / nB; if (Math.abs(x - (ar.x0 + AW * 0.2)) < 90) continue; const k = [3, 's', 1, 2][i % 4]; if (k !== 's') spots.push([x, ar.y1 + 50, k, s, i % 2 === 1]); }
  spots.push([ar.x0 + AW * 0.2, ar.y1 + 30, 0, 92, false]);
  for (const [x, y, k, sz, fl] of spots) { c.save(); c.translate(x, y); if (fl) c.scale(-1, 1); c.drawImage(decor[k], -sz / 2, -sz * 112 / 128, sz, sz); c.restore(); }
  const cx0 = (ar.x0 + ar.x1) / 2, cy0 = (ar.y0 + ar.y1) / 2, vg = c.createRadialGradient(cx0, cy0, Math.min(AW, AH) * 0.35, cx0, cy0, Math.hypot(W, H) / 2);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(20,20,60,0.12)'); c.fillStyle = vg; c.fillRect(0, 0, W, H);
  // particles
  let sd = 7; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 22; i++) { const k = PART[i % PART.length], p = parts[k], dm = DIM[k] || [32, 32], sc = 0.5 + r() * 0.5; c.globalAlpha = 0.85; if (p) c.drawImage(p, ar.x0 + r() * AW, ar.y0 + r() * AH, dm[0] * sc, dm[1] * sc); }
  c.globalAlpha = 1;
  // placeholder eggs (pink, blue, lilac, coral, gold) in a parade + sleeping in the moss, and Tuck (navy/white blob, red scarf)
  const G = [['#ff7fa8', '#a83a60'], ['#5ab8ff', '#1f5f9a'], ['#b48cff', '#5a3aa8'], ['#ff8a4c', '#a0421a'], ['#ffcf2e', '#a26a00']];
  const egg = (x, y, k) => { c.fillStyle = 'rgba(20,30,20,.22)'; c.beginPath(); c.ellipse(x + 2, y + 15, 12, 5, 0, 0, 7); c.fill();
    c.beginPath(); c.ellipse(x, y, 13, 16, 0, 0, 7); c.fillStyle = G[k][0]; c.fill(); c.lineWidth = 3; c.strokeStyle = G[k][1]; c.stroke(); c.fillStyle = 'rgba(255,255,255,.6)'; c.beginPath(); c.arc(x - 5, y - 6, 4, 0, 7); c.fill(); };
  const fx = 480, fy = 300, tail = [];
  for (let i = 0; i < 7; i++) tail.push([fx - 46 - i * 32, fy + Math.sin(i * 0.9) * 22]);
  tail.forEach(([x, y], i) => egg(x, y, i === 3 ? 4 : i % 4));
  [[650, 170], [770, 260], [610, 430], [830, 440], [220, 160], [360, 450], [720, 350], [870, 140], [120, 300]].forEach(([x, y], i) => egg(x, y, i % 5));
  c.fillStyle = 'rgba(20,30,20,.25)'; c.beginPath(); c.ellipse(fx + 4, fy + 28, 26, 9, 0, 0, 7); c.fill();
  c.fillStyle = '#2b3a5c'; c.strokeStyle = '#18223a'; c.lineWidth = 3; c.beginPath(); c.ellipse(fx, fy, 26, 28, 0, 0, 7); c.fill(); c.stroke();
  c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(fx + 8, fy + 6, 15, 18, 0, 0, 7); c.fill();
  c.fillStyle = '#e5484d'; c.fillRect(fx - 24, fy - 8, 46, 7);
  c.fillStyle = '#ff9a2e'; c.beginPath(); c.moveTo(fx + 22, fy - 14); c.lineTo(fx + 34, fy - 10); c.lineTo(fx + 22, fy - 6); c.fill();
  c.fillStyle = 'rgba(255,255,255,.22)'; c.fillRect(0, 0, W, 64);   // HUD band mock
  // (4) decor
  c = document.getElementById('decor').getContext('2d');
  c.fillStyle = c.createPattern(ground, 'repeat'); c.fillRect(0, 0, 1060, 260);
  for (let x = 0; x < 1060; x += 512) c.drawImage(edge, x, 0, 512, 72);
  decor.forEach((im, i) => { c.drawImage(im, 10 + i * 170, 70, 170, 170); c.drawImage(im, 700 + (i % 2) * 170, 80 + Math.floor(i / 2) * 90, 84, 84); });
  document.title = 'done';
})();
</script></body></html>`;

(async () => {
  const br = await chromium.launch(); const pg = await br.newPage();
  await pg.setViewportSize({ width: 1540, height: 2200 });
  const files = [];
  for (const b of LEVELS) {
    fs.writeFileSync(TMP + '/t.html', page(b));
    await pg.goto('file://' + TMP + '/t.html'); await pg.waitForFunction(() => document.title === 'done'); await pg.waitForTimeout(150);
    for (const k of ['seam', 'edge', 'scene', 'decor']) { const fn = `env_${b}_${k}.png`; await (await pg.$('#' + k)).screenshot({ path: path.join(OUT, fn) }); files.push(fn); }
  }
  const cell = p => { const [w, h] = DIM[p] || [32, 32], k = 128 / Math.max(w, h); return `<img src="file://${A}/particles/${p}.svg" style="width:${w * k}px;height:${h * k}px;outline:1px dashed rgba(0,0,0,.15)"><img src="file://${A}/particles/${p}.svg" style="width:${w}px;height:${h}px">`; };
  const row = s => `<div style="display:flex;gap:6px;align-items:center;background:url(file://${A}/biomes/${s}/ground.svg) 0 0/384px;padding:8px">` + PARTS.map(p => `<div style="display:flex;flex-direction:column;align-items:center;gap:4px;width:132px">${cell(p)}</div>`).join('') + '</div>';
  fs.writeFileSync(TMP + '/p.html', `<html><body style="margin:0;background:#fff">${LEVELS.map(row).join('')}</body></html>`);
  await pg.setViewportSize({ width: 1560, height: 760 }); await pg.goto('file://' + TMP + '/p.html'); await pg.waitForTimeout(400);
  await pg.screenshot({ path: path.join(OUT, 'env_particles.png'), fullPage: true }); files.push('env_particles.png');
  await br.close();
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log('rendered', files.length, 'sheets into', OUT);
})();
