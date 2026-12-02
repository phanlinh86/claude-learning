// Visual QA for Kiko's Volcano Lagoon environment art. Writes into tests/out/art/ (gitignored) and copies all but the seam tests to docs/art/:
//  env_<level>_seam.png    ground tiled 3x3 at 512 (seams at the magenta ticks)
//  env_<level>_edge.png    edge tiled 3x horizontally (top), and 3 rows stacked outward 52 px apart (bottom) over water
//  env_<level>_scene.png   960x540 scene mirroring render.js: dark fill, ground as 384 px tiles, border strips on all
//                          4 sides (strip bottom on the arena edge, 3 rows outward), decor at the renderer's spots,
//                          the 4 star colours (pink/yellow/lavender/lime) + a brown/cream otter blob for contrast
//  env_<level>_decor.png   the 4 props big and at 84 px
//  env_particles.png       every particle at 4x and 1x on the 4 waters
// Usage: node tools/art-environment/sheet.js [assetsDir] [outDir]
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const A = path.resolve(process.argv[2] || path.join(__dirname, '../../game/assets/default'));
const OUT = path.resolve(process.argv[3] || path.join(__dirname, '../../tests/out/art'));
const DOCS = path.join(__dirname, '../../docs/art');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'kvl-env-'));
fs.mkdirSync(OUT, { recursive: true });
const LEVELS = ['sunny', 'rain', 'wind', 'snow'];
const DARK = { sunny: '#7a5a2e', rain: '#262d36', wind: '#4e4a40', snow: '#1b1d22' };   // recommended fill behind the strips
const PARTS = ['glint', 'petal', 'drop', 'ripple', 'leaf', 'streak', 'snow', 'steam', 'bubble', 'splash', 'sparkle'];
const LPART = { sunny: ['glint', 'petal', 'sparkle'], rain: ['drop', 'ripple', 'drop'], wind: ['leaf', 'streak', 'leaf'], snow: ['snow', 'steam', 'snow'] };
const DIM = { drop: [16, 48], streak: [96, 16] };

const page = lv => `<!doctype html><html><body style="margin:0;background:#fff">
<canvas id="seam" width="1536" height="1536"></canvas><br>
<canvas id="edge" width="1536" height="300"></canvas><br>
<canvas id="scene" width="960" height="540"></canvas><br>
<canvas id="decor" width="1040" height="260"></canvas>
<script>
const A = ${JSON.stringify('file://' + A)}, B = ${JSON.stringify(lv)}, PART = ${JSON.stringify(LPART[lv])}, DIM = ${JSON.stringify(DIM)}, DARK = ${JSON.stringify(DARK[lv])};
const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = s; });
(async () => {
  const d = A + '/biomes/' + B + '/';
  const ground = await load(d + 'ground.svg'), edge = await load(d + 'edge.svg');
  const decor = []; for (let i = 0; i < 4; i++) decor.push(await load(d + 'decor_' + i + '.svg'));
  const parts = {}; for (const p of new Set(PART)) parts[p] = await load(A + '/particles/' + p + '.svg');
  // (1) seam test 3x3
  let c = document.getElementById('seam').getContext('2d');
  for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) c.drawImage(ground, x * 512, y * 512, 512, 512);
  c.fillStyle = '#f0f'; for (const v of [512, 1024]) { c.fillRect(v - 1, 0, 2, 14); c.fillRect(0, v - 1, 14, 2); }
  // (2) edge: plain x3 tiling on dark, then 3-row outward stacking over the water exactly like render.js
  c = document.getElementById('edge').getContext('2d');
  c.fillStyle = DARK; c.fillRect(0, 0, 1536, 300);
  for (let x = 0; x < 3; x++) c.drawImage(edge, x * 512, 0, 512, 72);
  c.fillStyle = c.createPattern(ground, 'repeat'); c.fillRect(0, 230, 1536, 70);
  for (let row = 0; row < 3; row++) { const off = (row * 173) % 512; for (let x = -off; x < 768; x += 512) c.drawImage(edge, x, 230 - 72 - row * 52, 512, 72); }   // left: render.js order (inner row first)
  c.save(); c.beginPath(); c.rect(768, 0, 768, 300); c.clip();
  for (let row = 2; row >= 0; row--) { const off = (row * 173) % 512; for (let x = 768 - off; x < 1536; x += 512) c.drawImage(edge, x, 230 - 72 - row * 52, 512, 72); }   // right: outer row first (recommended)
  c.restore(); c.fillStyle = '#fff'; c.fillRect(767, 80, 2, 220);
  c.fillStyle = '#f0f'; for (const v of [512, 1024]) c.fillRect(v - 1, 0, 2, 10);
  // (3) scene (mirror render.js background())
  const W = 960, H = 540, ar = { x0: 28, y0: 76, x1: 932, y1: 516 };
  c = document.getElementById('scene').getContext('2d');
  c.fillStyle = DARK; c.fillRect(0, 0, W, H);
  const t = document.createElement('canvas'); t.width = t.height = 384; t.getContext('2d').drawImage(ground, 0, 0, 384, 384);
  c.fillStyle = c.createPattern(t, 'repeat'); c.fillRect(0, 0, W, H);
  const sides = [[ar.x0 - 72, ar.y0, 0, ar.x1 - ar.x0 + 144], [ar.x1, ar.y0 - 72, Math.PI / 2, ar.y1 - ar.y0 + 144], [ar.x1 + 72, ar.y1, Math.PI, ar.x1 - ar.x0 + 144], [ar.x0, ar.y1 + 72, -Math.PI / 2, ar.y1 - ar.y0 + 144]];
  for (const [ox, oy, a, len] of sides) for (let row = 0; row < 3; row++) { c.save(); c.translate(ox, oy); c.rotate(a); const off = (row * 173) % 512; for (let x = -off; x < len; x += 512) c.drawImage(edge, x, -72 - row * 52, 512, 72); c.restore(); }
  const AW = ar.x1 - ar.x0, AH = ar.y1 - ar.y0, s = 84, spots = [];
  const nS = Math.max(1, Math.round(AH / 260));
  for (let i = 0; i < nS; i++) { const y = ar.y0 + AH * (i + 0.6) / (nS + 0.2); spots.push([Math.max(ar.x0 - 30, 24), y, i % 2 === 0 ? 3 : 0, s, false]); spots.push([Math.min(ar.x1 + 30, W - 24), y + 40, i % 2 === 0 ? 1 : 2, s * 0.9, true]); }
  const nB = Math.max(1, Math.round(AW / 330));
  for (let i = 0; i < nB; i++) spots.push([ar.x0 + AW * (i + 0.5) / nB, ar.y1 + 50, [0, 2, 1][i % 3], s, i % 2 === 1]);
  spots.push([ar.x0 + AW * 0.30, ar.y0 - 18, 0, s * 0.8, false]); spots.push([ar.x0 + AW * 0.68, ar.y0 - 18, 2, s * 0.8, true]);
  for (const [x, y, k, sz, fl] of spots) { c.save(); c.translate(x, y); if (fl) c.scale(-1, 1); c.drawImage(decor[k], -sz / 2, -sz * 112 / 128, sz, sz); c.restore(); }
  const cx0 = (ar.x0 + ar.x1) / 2, cy0 = (ar.y0 + ar.y1) / 2, vg = c.createRadialGradient(cx0, cy0, Math.min(AW, AH) * 0.35, cx0, cy0, Math.hypot(W, H) / 2);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(10,40,50,0.25)'); c.fillStyle = vg; c.fillRect(0, 0, W, H);
  c.strokeStyle = 'rgba(10,30,50,0.12)'; c.lineWidth = 6; c.strokeRect(ar.x0 + 3, ar.y0 + 3, AW - 6, AH - 6);
  // placeholder stars (the 4 game colours) + Kiko blob (brown + cream)
  const star = (x, y, r, fill, out) => { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.55 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); c.fillStyle = fill; c.fill(); c.lineWidth = 3; c.strokeStyle = out; c.lineJoin = 'round'; c.stroke(); };
  const S = [['#ff6f9a', '#b0305c'], ['#ffd23f', '#a8801a'], ['#b48cff', '#5a3aa8'], ['#8fe05a', '#3f8a22']];
  const cx = 470, cy = 310;
  for (let i = 0; i < 7; i++) star(cx - 44 - i * 30, cy + Math.sin(i * 0.8) * 20, 16, S[i % 4][0], S[i % 4][1]);
  [[640, 170], [760, 260], [600, 420], [820, 450], [200, 150], [330, 450], [700, 340], [880, 120]].forEach(([x, y], i) => star(x, y, 17, S[i % 4][0], S[i % 4][1]));
  c.fillStyle = 'rgba(10,30,40,.20)'; c.beginPath(); c.ellipse(cx, cy + 8, 32, 20, 0, 0, 7); c.fill();
  c.fillStyle = '#8a5a3c'; c.strokeStyle = '#4e2f1c'; c.lineWidth = 3; c.beginPath(); c.ellipse(cx - 6, cy, 30, 20, 0, 0, 7); c.fill(); c.stroke();
  c.fillStyle = '#f3e2c4'; c.beginPath(); c.ellipse(cx + 16, cy, 15, 13, 0, 0, 7); c.fill(); c.stroke();
  c.fillStyle = '#8a5a3c'; c.beginPath(); c.ellipse(cx - 40, cy, 12, 6, 0, 0, 7); c.fill(); c.stroke();
  c.fillStyle = '#2a1a12'; c.beginPath(); c.arc(cx + 20, cy - 4, 2.6, 0, 7); c.fill(); c.beginPath(); c.arc(cx + 28, cy + 1, 2.4, 0, 7); c.fill();
  // particles
  let sd = 7; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 18; i++) { const k = PART[i % PART.length], p = parts[k], dm = DIM[k] || [32, 32], sc = 0.6 + r() * 0.5; c.globalAlpha = 0.85; c.drawImage(p, ar.x0 + r() * AW, ar.y0 + r() * AH, dm[0] * sc, dm[1] * sc); }
  c.globalAlpha = 1;
  c.fillStyle = 'rgba(255,255,255,.30)'; c.fillRect(0, 0, W, 64);   // HUD band mock
  // (4) decor
  c = document.getElementById('decor').getContext('2d');
  c.fillStyle = DARK; c.fillRect(0, 0, 1040, 260);
  for (let x = 0; x < 1040; x += 512) c.drawImage(edge, x, 180, 512, 72);
  decor.forEach((im, i) => { c.drawImage(im, 10 + i * 170, 20, 170, 170); c.drawImage(im, 700 + (i % 2) * 150, 10 + Math.floor(i / 2) * 120, 84, 84); });
  document.title = 'done';
})();
</script></body></html>`;

(async () => {
  const br = await chromium.launch(); const pg = await br.newPage();
  await pg.setViewportSize({ width: 1540, height: 2700 });
  const files = [];
  for (const b of LEVELS) {
    fs.writeFileSync(TMP + '/t.html', page(b));
    await pg.goto('file://' + TMP + '/t.html'); await pg.waitForFunction(() => document.title === 'done'); await pg.waitForTimeout(150);
    for (const k of ['seam', 'edge', 'scene', 'decor']) { const fn = `env_${b}_${k}.png`; await (await pg.$('#' + k)).screenshot({ path: path.join(OUT, fn) }); files.push(fn); }
  }
  const cell = p => { const [w, h] = DIM[p] || [32, 32], k = 128 / Math.max(w, h); return `<img src="file://${A}/particles/${p}.svg" style="width:${w * k}px;height:${h * k}px;outline:1px dashed rgba(0,0,0,.15)"><img src="file://${A}/particles/${p}.svg" style="width:${w}px;height:${h}px">`; };
  const row = s => `<div style="display:flex;gap:10px;align-items:center;background:url(file://${A}/biomes/${s}/ground.svg) 0 0/384px;padding:8px">` + PARTS.map(p => `<div style="display:flex;flex-direction:column;align-items:center;gap:4px;width:130px">${cell(p)}</div>`).join('') + '</div>';
  fs.writeFileSync(TMP + '/p.html', `<html><body style="margin:0;background:#fff">${LEVELS.map(row).join('')}</body></html>`);
  await pg.setViewportSize({ width: 1580, height: 760 }); await pg.goto('file://' + TMP + '/p.html'); await pg.waitForTimeout(400);
  await pg.screenshot({ path: path.join(OUT, 'env_particles.png'), fullPage: true }); files.push('env_particles.png');
  await br.close();
  fs.mkdirSync(DOCS, { recursive: true });
  for (const fn of files) if (!fn.endsWith('_seam.png')) fs.copyFileSync(path.join(OUT, fn), path.join(DOCS, fn));
  console.log('rendered', files.length, 'sheets into', OUT, 'and docs/art/');
})();
