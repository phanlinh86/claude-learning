#!/usr/bin/env node
// Visual QA sheets for the environment art (Playwright + Chromium, already installed — never run `playwright install`).
// Serves game/assets/default over a tiny local HTTP server (no network) and writes PNGs to tests/out/art-env/ (gitignored):
//   seams_<z>.png    far and near layers tiled twice side by side (overview at 1x, seam marked) + a 2x zoom on the seam
//   scene_<z>.png    960x540 composed scene like render.js at 60 px/u: sky cover-fit (bottom at ground + 24), far (bottom
//                    56 px above the ground line, offset 237 px), near (art y 150 at the ground line, screen y 500), the
//                    biome's blocks at 84x30 in the real brick band (y 4.3..8 u) plus one extra low test row, a coral-red /
//                    white striped bar at the bounce line and a red-yellow placeholder ball (+ the real art if present)
//   scenes.png       the four scenes in a 2x2 grid with guides (play area y 1 u and 8 u, ground line)
//   bricks.png       every block at in-game size (84x30) over its own sky where the bricks sit, grey-scale copy, and 2x
//   particles.png    particles at 2x and 1x on light and dark backgrounds
// Also prints a numeric seam check (mean channel delta across the seam vs. neighbour columns).
// Usage: node tools/art-environment/sheet.js
'use strict';
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const A = path.join(ROOT, 'game/assets/default');
const OUT = path.join(ROOT, 'tests/out/art-env');
fs.mkdirSync(OUT, { recursive: true });
const ZONES = ['beach', 'jungle', 'cliffs', 'frost'];
const PARTS = { beach: ['petal', 'mote', 'sand'], jungle: ['leaf', 'mist'], cliffs: ['spray', 'leaf'], frost: ['snow', 'twinkle'] };

const lib = `
const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = '/a/' + s; });
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
const U = 60, GROUND = 500, sx = x => (960 - 16 * U) / 2 + x * U, sy = y => GROUND - y * U;
function placeholderBall(g, x, y, r) {
  g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(x, y, r + 5, 0, 7); g.fill();
  const cols = ['#e8402e', '#ffd23a', '#ffffff', '#3a8ee8'];
  for (let k = 0; k < 4; k++) { g.fillStyle = cols[k]; g.beginPath(); g.moveTo(x, y); g.arc(x, y, r, k * Math.PI / 2, (k + 1) * Math.PI / 2); g.fill(); }
}
async function scene(c, z, opt = {}) {
  const g = c.getContext('2d');
  const sky = await load('levels/' + z + '/sky.svg'), far = await load('levels/' + z + '/far.svg'), near = await load('levels/' + z + '/near.svg');
  const p = opt.pal;
  const sg = g.createLinearGradient(0, 0, 0, GROUND); sg.addColorStop(0, p.skyTop); sg.addColorStop(1, p.skyBottom); g.fillStyle = sg; g.fillRect(0, 0, 960, 540);
  const bottom = Math.max(GROUND + 24, 540 * 0.9), s = Math.max(1, bottom / 540); g.drawImage(sky, (960 - 960 * s) / 2, bottom - 540 * s, 960 * s, 540 * s);
  const gr = g.createLinearGradient(0, GROUND + 40, 0, 540); gr.addColorStop(0, p.ground); gr.addColorStop(1, p.ground2); g.fillStyle = gr; g.fillRect(0, GROUND + 40, 960, 100);
  const tile = (im, h, top, off) => { let x = off % 960; if (x > 0) x -= 960; for (; x < 960; x += 960) g.drawImage(im, x, top, 960, h); };
  tile(far, 300, GROUND - 56 - 300, opt.farOff === undefined ? 237 : opt.farOff);
  tile(near, 200, GROUND - 150, 0);
  const B = {}; for (const k of ['', '_tough', '_crack']) B[k] = await load('bricks/' + z + k + '.svg');
  B.g = await load('bricks/gem.svg'); B.m = await load('bricks/magnet.svg');
  // real brick band: 10 cols x 1.4 u, rows from y 7.75 u down to 4.55 u (+ one low test row at y 3.2 u)
  const layout = ['bbtbbbbtbb', 'bgbbmbbbgb', 'tbbcbbcbbt', 'bb.bbbb.bb', '.btbgbbtb.', 'b..bbbb..b'];
  const rows = layout.map((s, r) => [s, 7.75 - r * 0.64]); rows.push(['..b.t..c..', 3.2]);
  for (const [s, y] of rows) for (let i = 0; i < 10; i++) {
    const ch = s[i]; if (ch === '.') continue;
    const im = ch === 'b' ? B[''] : ch === 't' ? B._tough : ch === 'c' ? B._crack : ch === 'g' ? B.g : B.m;
    g.drawImage(im, sx(0.8 + 1.6 * i) - 42, sy(y) - 15, 84, 30);
  }
  const ps = []; for (const n of ${JSON.stringify(PARTS)}[z]) ps.push(await load('particles/' + n + '.svg'));
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 18; i++) { const im = ps[i % ps.length], sz = 12 + rnd() * 12; g.globalAlpha = .5 + rnd() * .5; g.drawImage(im, rnd() * 940, 60 + rnd() * 380, sz, sz); }
  g.globalAlpha = 1;
  const chip = await load('particles/chip_' + z + '.svg'); for (let i = 0; i < 5; i++) g.drawImage(chip, sx(11) + i * 16, sy(3.9) + (i % 2) * 12, 18, 18);
  // Pip stand-in: coral-red / white striped bar at the bounce line (y 1.35 u), 228 px wide; real Pip next to it if present
  const pip = await load('pip_idle.svg');
  if (pip) g.drawImage(pip, sx(11.5) - 120, sy(1.35) - 14, 240, 100);
  const bx = sx(4.5) - 114, by = sy(1.35);
  g.save(); g.beginPath(); g.roundRect(bx, by, 228, 12, 6); g.clip();
  for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#f0604a'; g.fillRect(bx + i * 19, by, 19, 12); } g.restore();
  g.strokeStyle = '#b07a3a'; g.lineWidth = 3; g.beginPath(); g.roundRect(bx, by, 228, 12, 6); g.stroke();
  g.fillStyle = '#8a5a3c'; g.beginPath(); g.ellipse(sx(4.5), sy(0.6), 40, 32, 0, 0, 7); g.fill();
  // ball stand-ins at several heights (against sky, far and brick rows), radius 18 px = 0.3 u
  for (const [x, y] of [[sx(9.6), sy(2.6)], [sx(2.6), sy(6.0)], [sx(13), sy(4.0)], [sx(7), sy(8.3)]]) placeholderBall(g, x, y, 12);
  const ball = await load('ball.svg'); if (ball) g.drawImage(ball, sx(6) - 18, sy(3.6) - 18, 36, 36);
  for (let k = 0; k < 3; k++) { const im = await load('coin_' + k + '.svg'); if (im) g.drawImage(im, sx(3.4 + k * 2.4) - 21, sy(2.4 + (k % 2) * 0.6) - 21, 42, 42); }
  if (opt.guides) { g.strokeStyle = 'rgba(255,0,255,.6)'; g.setLineDash([5, 5]); for (const y of [sy(1), sy(8), GROUND]) { g.beginPath(); g.moveTo(0, y); g.lineTo(960, y); g.stroke(); } g.setLineDash([]); }
  g.fillStyle = p.bar; g.globalAlpha = .92; g.beginPath(); g.roundRect(12, 8, 170, 30, 15); g.fill(); g.globalAlpha = 1;
  g.fillStyle = p.ink; g.font = '700 16px sans-serif'; g.fillText(z + ' 1234', 26, 29); g.fillStyle = p.glow; g.beginPath(); g.arc(166, 23, 7, 0, 7); g.fill();
}
`;

function serve() {
  return new Promise(res => {
    const srv = http.createServer((req, rsp) => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      if (u === '/') { rsp.writeHead(200, { 'content-type': 'text/html' }); return rsp.end(`<!doctype html><html><body style="margin:0"><script>${lib}</script></body></html>`); }
      if (u.startsWith('/a/')) {
        const p = path.join(A, u.slice(3));
        if (p.startsWith(A) && fs.existsSync(p)) { rsp.writeHead(200, { 'content-type': p.endsWith('.svg') ? 'image/svg+xml' : 'application/octet-stream' }); return rsp.end(fs.readFileSync(p)); }
      }
      rsp.writeHead(404); rsp.end();
    });
    srv.listen(0, '127.0.0.1', () => res(srv));
  });
}

async function main() {
  const srv = await serve();
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${srv.address().port}/`);
  const pal = JSON.parse(fs.readFileSync(path.join(A, 'levels/palette.json'), 'utf8'));
  const save = async (name, js) => {
    const url = await page.evaluate(js);
    fs.writeFileSync(path.join(OUT, name), Buffer.from(url.split(',')[1], 'base64'));
    console.log('wrote', path.relative(ROOT, path.join(OUT, name)));
  };
  for (const z of ZONES) await save(`scene_${z}.png`, `(async () => { const c = canvas(960, 540); await scene(c, '${z}', { pal: ${JSON.stringify(pal[z])} }); return c.toDataURL(); })()`);
  await save('scenes.png', `(async () => { const c = canvas(1930, 1090); const g = c.getContext('2d'); g.fillStyle = '#222'; g.fillRect(0, 0, 1930, 1090);
    const Z = ${JSON.stringify(ZONES)}, P = ${JSON.stringify(pal)};
    for (let i = 0; i < 4; i++) { const t = canvas(960, 540); await scene(t, Z[i], { pal: P[Z[i]], guides: true }); g.drawImage(t, (i % 2) * 970, Math.floor(i / 2) * 550); }
    return c.toDataURL(); })()`);
  // seams: per biome, far + near tiled twice over the matching sky strip (1x overview, seam at x 960 marked),
  // then a 2x zoom of the 220 px around the seam
  for (const z of ZONES) await save(`seams_${z}.png`, `(async () => {
    const sky = await load('levels/${z}/sky.svg'), Lr = { far: [300, 100], near: [200, 60] };
    const c = canvas(1920, 300 + 200 + 400 + 280 + 30); const g = c.getContext('2d'); g.fillStyle = '#333'; g.fillRect(0, 0, c.width, c.height);
    let y = 0; const tiles = {};
    for (const L of ['far', 'near']) { const H = Lr[L][0], im = await load('levels/${z}/' + L + '.svg');
      const t = canvas(1920, H), tg = t.getContext('2d'); for (let k = 0; k < 2; k++) { tg.drawImage(sky, 0, (L === 'far' ? 540 - 56 - 300 - 24 + 16 : 540 - 150 - 24 + 16) , 960, H, k * 960, 0, 960, H); tg.drawImage(im, k * 960, 0, 960, H); }
      tiles[L] = t; g.drawImage(t, 0, y); g.fillStyle = '#f0f'; g.fillRect(958, y, 4, 10); y += H + 5; }
    for (const L of ['far', 'near']) { const [H, y0] = Lr[L], t = tiles[L]; g.imageSmoothingEnabled = false;
      g.drawImage(t, 960 - 110, y0, 220, H - y0, 0, y, 440 * 2, (H - y0) * 2); g.imageSmoothingEnabled = true;
      g.fillStyle = '#f0f'; g.fillRect(439 * 2 - 1, y, 4, 10); y += (H - y0) * 2 + 5; }
    return c.toDataURL(); })()`);
  // seam heuristic: tile twice, compare the delta across the seam (columns 959|960) with the neighbour deltas; a
  // shape cut at the edge shows up as a seam delta far above its neighbours (look at seams_<z>.png to confirm)
  const rep = await page.evaluate(`(async () => { const out = {};
    for (const z of ${JSON.stringify(ZONES)}) for (const L of ['far', 'near']) { const H = L === 'far' ? 300 : 200, im = await load('levels/' + z + '/' + L + '.svg');
      const t = canvas(1920, H), g = t.getContext('2d'); g.drawImage(im, 0, 0, 960, H); g.drawImage(im, 960, 0, 960, H);
      const col = x => g.getImageData(x, 0, 1, H).data; const d = (a, b) => { let sm = 0; for (let i = 0; i < a.length; i++) sm += Math.abs(a[i] - b[i]); return Math.round(sm / a.length * 100) / 100; };
      const nb = []; for (const x of [955, 956, 957, 962, 963, 964]) nb.push(d(col(x), col(x + 1)));
      out[z + '/' + L] = { seam: d(col(959), col(960)), nbMax: Math.max(...nb), nbMean: Math.round(nb.reduce((a, b) => a + b, 0) / nb.length * 100) / 100 }; }
    return out; })()`);
  console.log('seam check (mean channel delta across the seam vs. the neighbouring column pairs):');
  for (const [k, v] of Object.entries(rep)) console.log('  ' + k.padEnd(13), 'seam', String(v.seam).padEnd(6), 'neighbours mean', String(v.nbMean).padEnd(6), 'max', v.nbMax, v.seam > 2 * v.nbMax + 1 ? '  <-- CHECK' : '  ok');
  // bricks at in-game size over the sky where they sit (screen y 20..250 = sky art y 36..266), grey-scale copy, 2x
  await save('bricks.png', `(async () => { const Z = ${JSON.stringify(ZONES)}; const c = canvas(1500, 4 * 190 + 10); const g = c.getContext('2d');
    g.fillStyle = '#222'; g.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < 4; i++) {
      const sky = await load('levels/' + Z[i] + '/sky.svg'); g.drawImage(sky, 0, 40, 960, 230, 0, i * 190, 1500, 185);
      const names = [Z[i], Z[i] + '_tough', Z[i] + '_crack', 'gem', 'magnet'];
      for (let j = 0; j < 5; j++) { const im = await load('bricks/' + names[j] + '.svg'); const x = 10 + j * 298;
        g.drawImage(im, x, i * 190 + 8, 84, 30); g.drawImage(im, x + 90, i * 190 + 8, 84, 30);
        g.filter = 'grayscale(1)'; g.drawImage(im, x + 180, i * 190 + 8, 84, 30); g.filter = 'none';
        g.drawImage(im, x, i * 190 + 46, 280, 100);
        g.drawImage(im, x, i * 190 + 150, 84, 30); } }
    return c.toDataURL(); })()`);
  await save('particles.png', `(async () => { const N = ['petal','leaf','spray','sand','snow','twinkle','mist','mote','glow','sparkle','puff','chip_beach','chip_jungle','chip_cliffs','chip_frost'];
    const c = canvas(1700, 240); const g = c.getContext('2d'); g.fillStyle = '#7fbde6'; g.fillRect(0, 0, 1700, 120); g.fillStyle = '#14244d'; g.fillRect(0, 120, 1700, 120);
    for (let i = 0; i < N.length; i++) { const im = await load('particles/' + N[i] + '.svg'); if (!im) continue; const w = N[i] === 'glow' ? 96 : N[i].startsWith('chip') ? 48 : 64;
      for (const yy of [0, 120]) { g.drawImage(im, 10 + i * 112, yy + 8, w, w); g.drawImage(im, 10 + i * 112 + 70, yy + 80, w / 2, w / 2); } }
    return c.toDataURL(); })()`);
  await browser.close();
  srv.close();
}
main().catch(e => { console.error(e); process.exit(1); });
