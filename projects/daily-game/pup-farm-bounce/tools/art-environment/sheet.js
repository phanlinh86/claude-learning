#!/usr/bin/env node
// Visual QA sheets for the environment art (Playwright + Chromium, already installed — never run `playwright install`).
// Serves game/assets/default over a tiny local HTTP server and writes PNGs to tests/out/art/ (gitignored):
//   seams.png        every far/near layer tiled twice side by side (seam at the centre, magenta tick) over its sky,
//                    plus a 4x zoom on the seam
//   scene_<z>.png    960x540 composed scene like render.js at 60 px/u: sky cover-fit, far (bottom 56 px above the
//                    ground line, offset 237 px), near (art y 150 at the ground line, screen y 500), a wall of the
//                    biome's blocks at 84x30 in the play band, a cream ball with a mint ring and a sunflower-yellow mat
//                    with a red rim (Cogsy stand-ins) for contrast checking, plus a few ambient particles
//   scenes.png       the four scenes in a 2x2 grid with guides (play area y 1 u and 8 u, ground line)
//   sheet.png        all blocks and particles at 2x on light and dark backgrounds
// Also prints a numeric seam check (mean channel delta across the seam vs. normal neighbour columns).
// Usage: node tools/art-environment/sheet.js
'use strict';
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const A = path.join(ROOT, 'game/assets/default');
const OUT = path.join(ROOT, 'tests/out/art');
fs.mkdirSync(OUT, { recursive: true });
const ZONES = ['orchard', 'meadow', 'patch', 'pond'];
const PARTS = { orchard: ['petal', 'mote'], meadow: ['seed', 'petal'], patch: ['leaf', 'twinkle'], pond: ['firefly', 'mist'] };

const lib = `
const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = '/a/' + s; });
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
const U = 60, GROUND = 500, sx = x => (960 - 16 * U) / 2 + x * U, sy = y => GROUND - y * U;
async function scene(c, z, opt = {}) {
  const g = c.getContext('2d');
  const sky = await load('levels/' + z + '/sky.svg'), far = await load('levels/' + z + '/far.svg'), near = await load('levels/' + z + '/near.svg');
  const s = Math.max(960 / 960, (GROUND + 24) / 540); g.drawImage(sky, (960 - 960 * s) / 2, GROUND + 24 - 540 * s, 960 * s, 540 * s);
  const p = opt.pal; const gr = g.createLinearGradient(0, GROUND + 40, 0, 540); gr.addColorStop(0, p.ground); gr.addColorStop(1, p.ground2); g.fillStyle = gr; g.fillRect(0, GROUND + 40, 960, 100);
  const tile = (im, h, top, off) => { let x = off % 960; if (x > 0) x -= 960; for (; x < 960; x += 960) g.drawImage(im, x, top, 960, h); };
  tile(far, 300, GROUND - 56 - 300, 237);
  tile(near, 200, GROUND - 150, 0);
  // block wall: 10 cols x 6 rows, 1.4 x 0.5 u (84 x 30 px), rows from y 7.7 u down
  const B = {}; for (const k of ['', '_tough', '_crack']) B[k] = await load('bricks/' + z + k + '.svg');
  B.g = await load('bricks/gem.svg'); B.m = await load('bricks/magnet.svg');
  const layout = ['bbtbbbbtbb', 'bgbbmbbbgb', 'tbbcbbcbbt', 'bb.bbbb.bb', '.btbgbbtb.', 'b..bbbb..b'];
  for (let r = 0; r < 6; r++) for (let i = 0; i < 10; i++) {
    const ch = layout[r][i]; if (ch === '.') continue;
    const im = ch === 'b' ? B[''] : ch === 't' ? B._tough : ch === 'c' ? B._crack : ch === 'g' ? B.g : B.m;
    const cx = sx(1.0 + 1.55 * i), cy = sy(7.7 - r * 0.6);
    g.drawImage(im, cx - 42, cy - 15, 84, 30);
  }
  const ps = []; for (const n of ${JSON.stringify(PARTS)}[z]) ps.push(await load('particles/' + n + '.svg'));
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 18; i++) { const im = ps[i % ps.length], sz = 12 + rnd() * 12; g.globalAlpha = .5 + rnd() * .5; g.drawImage(im, rnd() * 940, 60 + rnd() * 380, sz, sz); }
  g.globalAlpha = 1;
  const chip = await load('particles/chip_' + z + '.svg'); for (let i = 0; i < 5; i++) g.drawImage(chip, sx(11) + i * 16, sy(3.6) + (i % 2) * 12, 18, 18);
  // Cogsy stand-in: sunflower-yellow mat with a red rim at the bounce line (y 1.35 u), 228 px wide; real pup if present
  const pup = await load('pup_idle.svg');
  if (pup) g.drawImage(pup, 480 - 120, sy(1.35) - 14, 240, 100);
  g.fillStyle = '#d8402e'; g.beginPath(); g.roundRect(480 - 116, sy(1.35) - 2, 232, 16, 8); g.fill();
  g.fillStyle = '#ffd23a'; g.beginPath(); g.roundRect(480 - 113, sy(1.35) + 1, 226, 10, 5); g.fill();
  // ball stand-ins: cream core with a mint ring (radius 23 of 64 at 0.6 u = 36 px), one high and one low
  for (const [bx, by] of [[sx(9.6), sy(3.1)], [sx(3), sy(6.2)], [sx(13), sy(5)]]) {
    g.fillStyle = 'rgba(160,255,220,.25)'; g.beginPath(); g.arc(bx, by, 22, 0, 7); g.fill();
    g.fillStyle = '#5fd8b8'; g.beginPath(); g.arc(bx, by, 14, 0, 7); g.fill();
    g.fillStyle = '#fff6e0'; g.beginPath(); g.arc(bx, by, 10.5, 0, 7); g.fill();
  }
  const ball = await load('ball.svg'); if (ball) g.drawImage(ball, sx(6) - 18, sy(4) - 18, 36, 36);
  for (let k = 0; k < 3; k++) { const ff = await load('firefly_' + k + '.svg'); if (ff) g.drawImage(ff, sx(4 + k * 2.5) - 21, sy(2.6 + (k % 2) * 0.6) - 21, 42, 42); }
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
  // seams: each layer tiled twice over its sky (half scale, seam at x 480) + a 4x zoom around the seam
  await save('seams.png', `(async () => { const Z = ${JSON.stringify(ZONES)}; const c = canvas(1320, 4 * (150 + 100 + 12) + 20); const g = c.getContext('2d');
    g.fillStyle = '#333'; g.fillRect(0, 0, c.width, c.height); let y = 10;
    for (const z of Z) for (const L of ['far', 'near']) {
      const H = L === 'far' ? 300 : 200, sky = await load('levels/' + z + '/sky.svg'), im = await load('levels/' + z + '/' + L + '.svg');
      const t = canvas(1920, H), tg = t.getContext('2d'); for (let k = 0; k < 2; k++) { tg.drawImage(sky, 0, 540 - H, 960, H, k * 960, 0, 960, H); tg.drawImage(im, k * 960, 0, 960, H); }
      g.drawImage(t, 0, 0, 1920, H, 0, y, 960, H / 2);
      g.imageSmoothingEnabled = false; const y0 = L === 'far' ? 120 : 70, zh = H / 2 - 4;
      g.drawImage(t, 960 - 40, y0, 80, zh / 4 * 1, 980, y, 320, zh); g.imageSmoothingEnabled = true;
      g.fillStyle = '#f0f'; g.fillRect(1139, y, 2, 8); g.fillRect(479, y, 2, 8);
      y += H / 2 + 6; }
    return c.toDataURL(); })()`);
  const rep = await page.evaluate(`(async () => { const out = {};
    for (const z of ${JSON.stringify(ZONES)}) for (const L of ['far', 'near']) { const H = L === 'far' ? 300 : 200, im = await load('levels/' + z + '/' + L + '.svg');
      const t = canvas(1920, H), g = t.getContext('2d'); g.drawImage(im, 0, 0, 960, H); g.drawImage(im, 960, 0, 960, H);
      const col = x => g.getImageData(x, 0, 1, H).data; const d = (a, b) => { let sm = 0; for (let i = 0; i < a.length; i++) sm += Math.abs(a[i] - b[i]); return Math.round(sm / a.length * 100) / 100; };
      out[z + '/' + L] = { seam: d(col(959), col(960)), left: d(col(957), col(958)), right: d(col(961), col(962)) }; }
    return out; })()`);
  console.log('seam check (mean channel delta between adjacent columns; the seam should look like its neighbours):');
  for (const [k, v] of Object.entries(rep)) console.log('  ' + k.padEnd(14), 'seam', String(v.seam).padEnd(5), 'neighbours', v.left, v.right);
  // sheet: blocks at 1x (84x30) and 2x (280x100 = 2x art) per biome over its sky, then particles at 2x on light/dark
  await save('sheet.png', `(async () => { const Z = ${JSON.stringify(ZONES)}; const c = canvas(1600, 4 * 150 + 2 * 110 + 20); const g = c.getContext('2d');
    g.fillStyle = '#222'; g.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < 4; i++) {
      const sky = await load('levels/' + Z[i] + '/sky.svg'); g.drawImage(sky, 0, 80, 960, 160, 0, i * 150, 1600, 145);
      const names = [Z[i], Z[i] + '_tough', Z[i] + '_crack', 'gem', 'magnet'];
      for (let j = 0; j < 5; j++) { const im = await load('bricks/' + names[j] + '.svg'); const x = 10 + j * 318;
        g.drawImage(im, x, i * 150 + 8, 84, 30); g.drawImage(im, x + 4, i * 150 + 42, 280, 100);
        g.filter = 'grayscale(1)'; g.drawImage(im, x + 100, i * 150 + 8, 84, 30); g.filter = 'none'; } }
    const N = ['petal','seed','leaf','firefly','twinkle','mist','mote','glow','sparkle','puff','chip_orchard','chip_meadow','chip_patch','chip_pond'];
    const y0 = 4 * 150 + 10; g.fillStyle = '#efe8e0'; g.fillRect(0, y0, 1600, 110); g.fillStyle = '#1d2550'; g.fillRect(0, y0 + 110, 1600, 110);
    for (let i = 0; i < N.length; i++) { const im = await load('particles/' + N[i] + '.svg'); if (!im) continue; const w = N[i] === 'glow' ? 96 : N[i].startsWith('chip') ? 48 : 64;
      for (const yy of [y0, y0 + 110]) { g.drawImage(im, 10 + i * 112, yy + 8, w, w); g.drawImage(im, 10 + i * 112 + 70, yy + 80, w / 2, w / 2); } }
    return c.toDataURL(); })()`);
  await browser.close();
  srv.close();
}
main().catch(e => { console.error(e); process.exit(1); });
