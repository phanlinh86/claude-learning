// Visual QA for the environment art (DESIGN.md §2, §4). Renders with Playwright into tools/art-environment/out/:
//   env_<floor>.png   composed 960×540 scene: sky (cover), far (static, stage x480 = file x960), floor, toy boxes at
//                     the §2 layout (burrow_back, a coloured toy placeholder 140×150 clipped to y < by+4s with a gold
//                     coin, burrow_front), a placeholder home shelf at (480,136), near frame, faint guides.
//   env_all.png       the four floors 2×2 at 640×360 each (copied to docs/art/environment.png).
//   env_wide.png      the four floors as a 1260×540 (21:9) screen: stage centred, letterbox covered like render.js.
//   env_tall.png      the four floors as a 960×760 screen (floor band 380–540 repeated below like render.js).
//   env_seams.png     far/floor: the end of one copy next to the start of the next (seam at each cell's centre).
//   env_parts.png     toy boxes at 2× (empty and with a toy) + all particles at 2.5× on light and dark.
// Usage: node tools/art-environment/sheet.js   (after node tools/art-environment/gen.js)
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const A = path.resolve(__dirname, '../../game/assets/default');
const OUT = path.resolve(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const FL = ['blocks', 'plush', 'trains', 'attic'];
const LAYOUT = {
  blocks: [[330, 0.86, [280, 480, 680]], [460, 1, [230, 480, 730]]],
  plush: [[315, 0.84, [225, 395, 565, 735]], [460, 1, [165, 375, 585, 795]]],
  trains: [[280, 0.74, [330, 480, 630]], [375, 0.87, [250, 480, 710]], [480, 1, [190, 480, 770]]],
};
LAYOUT.attic = LAYOUT.trains;
const PARTS = ['plane', 'feather', 'bubble', 'confetti_0', 'confetti_1', 'steam', 'balloon', 'glow', 'sparkle', 'star_tw'];

const lib = `
const A = ${JSON.stringify('file://' + A)};
const LAYOUT = ${JSON.stringify(LAYOUT)};
const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => { console.log('MISSING ' + s); r(null); }; i.src = s; });
const loadC = async b => { const o = {}; for (const l of ['sky','far','floor','near','burrow_back','burrow_front']) o[l] = await load(A + '/levels/' + b + '/' + l + '.svg'); return o; };
const TOYS = [['#d79a4c','#8a5a24'], ['#6cb8ec','#2f6f9c'], ['#c7a0e2','#7c56a0']];
function toy(c, bx, by, s, h, k, sleepy) {
  // coloured toy placeholder in the 140x150 box, bottom-centre at (bx, by+25s+(1-h)140s), clipped to y < by+4s
  const [col, line] = TOYS[k % 3];
  const bot = by + 25*s + (1-h)*140*s, left = bx - 70*s, top = bot - 150*s;
  c.save(); c.beginPath(); c.rect(bx - 100*s, -10, 200*s, by + 4*s + 10); c.clip();
  c.fillStyle = col; c.strokeStyle = line; c.lineWidth = 3*s;
  c.beginPath(); c.ellipse(left + 70*s, top + 104*s, 50*s, 48*s, 0, 0, 7); c.fill(); c.stroke();
  c.beginPath(); c.arc(left + 70*s, top + 52*s, 40*s, 0, 7); c.fill(); c.stroke();
  c.beginPath(); c.arc(left + 38*s, top + 20*s, 13*s, 0, 7); c.arc(left + 102*s, top + 20*s, 13*s, 0, 7); c.fill(); c.stroke();
  c.fillStyle = '#fff'; c.beginPath(); c.arc(left + 56*s, top + 48*s, 8*s, 0, 7); c.arc(left + 84*s, top + 48*s, 8*s, 0, 7); c.fill();
  c.fillStyle = '#2a2a3a'; c.beginPath(); c.arc(left + 57*s, top + 49*s, 4*s, 0, 7); c.arc(left + 85*s, top + 49*s, 4*s, 0, 7); c.fill();
  if (!sleepy) { c.fillStyle = k % 5 === 4 ? '#ff5fa8' : '#ffcf33'; c.strokeStyle = '#d99a12'; c.beginPath(); c.arc(left + 70*s, top + 94*s, 31*s, 0, 7); c.fill(); c.stroke(); }
  c.restore();
}
function shelf(c) {
  c.fillStyle = '#c98a52'; c.strokeStyle = '#7a4a24'; c.lineWidth = 3;
  c.beginPath(); c.roundRect(390, 128, 180, 16, 5); c.fill(); c.stroke();
  c.fillStyle = '#e8443a'; c.fillRect(450, 118, 60, 8);   // Quill's board stand-in
  c.fillStyle = '#a8672e'; c.beginPath(); c.arc(480, 92, 26, 0, 7); c.fill();
}
function scene(c, L, layout, guides) {
  c.drawImage(L.sky, 0, 0, 960, 540);
  c.drawImage(L.far, -480, 0, 1920, 540);
  c.drawImage(L.floor, -480, 0, 1920, 540);
  shelf(c);
  const hs = [1, 0.6, 1, 0.3, 1, 0.85, 0, 1, 0.5];
  let k = 0;
  for (const [by, s, xs] of layout) for (const bx of xs) {
    c.drawImage(L.burrow_back, bx - 85*s, by - 45*s, 170*s, 90*s);
    if (hs[k % hs.length] > 0) toy(c, bx, by, s, hs[k % hs.length], k, k === 3);
    c.drawImage(L.burrow_front, bx - 85*s, by - 45*s, 170*s, 90*s);
    k++;
  }
  c.drawImage(L.near, 0, 0, 960, 540);
  if (guides) {
    c.save(); c.setLineDash([6, 6]); c.lineWidth = 1;
    c.strokeStyle = 'rgba(255,0,255,.5)'; c.beginPath(); c.moveTo(0, 70.5); c.lineTo(960, 70.5); c.stroke();
    c.strokeStyle = 'rgba(255,140,0,.5)'; c.strokeRect(120.5, 70.5, 720, 469);
    c.strokeStyle = 'rgba(0,200,255,.5)'; c.beginPath(); c.moveTo(0, 260.5); c.lineTo(960, 260.5); c.stroke();
    c.restore();
  }
}
// like render.js: sky cover, far + floor tiled with stage x480 = file x960, floor band 380–540 repeated below, near on the stage
function screen(c, L, layout, bw, bh) {
  const k = Math.min(bw / 960, bh / 540), ox = (bw - 960 * k) / 2, oy = (bh - 540 * k) / 2;
  const sc = Math.max(bw / 960, bh / 540); c.drawImage(L.sky, (bw - 960 * sc) / 2, (bh - 540 * sc) / 2, 960 * sc, 540 * sc);
  const tw = 1920 * k; let x0 = ox + (480 - 960) * k; while (x0 > 0) x0 -= tw;
  for (let x = x0; x < bw; x += tw) {
    c.drawImage(L.far, x, oy, tw, 540 * k);
    c.drawImage(L.floor, x, oy, tw, 540 * k);
    for (let y = oy + 539 * k; y < bh; y += 160 * k - 1) c.drawImage(L.floor, 0, 380, 1920, 160, x, y, tw, 160 * k);
  }
  c.save(); c.translate(ox, oy); c.scale(k, k);
  shelf(c);
  let i = 0;
  for (const [by, s, xs] of layout) for (const bx of xs) {
    c.drawImage(L.burrow_back, bx - 85*s, by - 45*s, 170*s, 90*s); toy(c, bx, by, s, 1, i, false); c.drawImage(L.burrow_front, bx - 85*s, by - 45*s, 170*s, 90*s); i++;
  }
  c.drawImage(L.near, 0, 0, 960, 540);
  c.restore();
}
`;

async function shot(page, body, file, w, h) {
  await page.setViewportSize({ width: w, height: h });
  const f = path.join(OUT, '_page.html');
  fs.writeFileSync(f, `<!doctype html><html><body style="margin:0;background:#222"><canvas id="c" width="${w}" height="${h}"></canvas><script>${lib}
    (async () => { const c = document.getElementById('c').getContext('2d'); ${body}; document.title = 'done'; })();</script></body></html>`);
  await page.goto('file://' + f);
  await page.waitForFunction(() => document.title === 'done', null, { timeout: 30000 });
  await page.screenshot({ path: path.join(OUT, file), clip: { x: 0, y: 0, width: w, height: h } });
  console.log('wrote', file);
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  page.on('console', m => console.log('[page]', m.text()));
  page.on('pageerror', e => console.log('[pageerror]', e.message));
  for (const fl of FL)
    await shot(page, `const L = await loadC(${JSON.stringify(fl)}); scene(c, L, LAYOUT[${JSON.stringify(fl)}], true);`, `env_${fl}.png`, 960, 540);
  await shot(page, `const F = ${JSON.stringify(FL)};
    const off = document.createElement('canvas'); off.width = 960; off.height = 540; const o = off.getContext('2d');
    for (let i = 0; i < 4; i++) { const L = await loadC(F[i]); o.clearRect(0, 0, 960, 540); scene(o, L, LAYOUT[F[i]], false); c.drawImage(off, (i % 2) * 640, Math.floor(i / 2) * 360, 640, 360); }`, 'env_all.png', 1280, 720);
  await shot(page, `const F = ${JSON.stringify(FL)};
    const off = document.createElement('canvas'); off.width = 1260; off.height = 540; const o = off.getContext('2d');
    for (let i = 0; i < 4; i++) { const L = await loadC(F[i]); screen(o, L, LAYOUT[F[i]], 1260, 540); c.drawImage(off, 0, i * 540); }`, 'env_wide.png', 1260, 2160);
  await shot(page, `const F = ${JSON.stringify(FL)};
    const off = document.createElement('canvas'); off.width = 960; off.height = 760; const o = off.getContext('2d');
    for (let i = 0; i < 4; i++) { const L = await loadC(F[i]); screen(o, L, LAYOUT[F[i]], 960, 760); c.drawImage(off, (i % 2) * 480, Math.floor(i / 2) * 380, 480, 380); }`, 'env_tall.png', 960, 760);
  // seams: each cell = last 240 px of the layer + first 240 px (the wrap point)
  await shot(page, `
    const F = ${JSON.stringify(FL)};
    c.fillStyle = '#556'; c.fillRect(0, 0, 1920, 720);
    for (let i = 0; i < 4; i++) { const L = await loadC(F[i]); const x0 = i * 480;
      c.drawImage(L.sky, 0, 0, 960, 540, x0, 0, 480, 270);
      c.drawImage(L.far, 1680, 60, 240, 270, x0, 0, 240, 270); c.drawImage(L.far, 0, 60, 240, 270, x0 + 240, 0, 240, 270);
      c.drawImage(L.floor, 1680, 90, 240, 450, x0, 270, 240, 450); c.drawImage(L.floor, 0, 90, 240, 450, x0 + 240, 270, 240, 450);
      c.fillStyle = 'red'; for (const y of [0, 262, 270, 712]) c.fillRect(x0 + 239, y, 2, 8);
      c.fillStyle = '#fff'; c.fillRect(x0, 268, 480, 2); }`, 'env_seams.png', 1920, 720);
  await shot(page, `
    const F = ${JSON.stringify(FL)};
    for (let r = 0; r < 4; r++) { const L = await loadC(F[r]);
      c.drawImage(L.floor, 860, 250, 600, 150, 0, r * 200, 1200, 200);
      [0, 1].forEach(i => { const bx = 200 + i * 400, by = r * 200 + 120, s = 1.6;
        c.drawImage(L.burrow_back, bx - 85*s, by - 45*s, 170*s, 90*s); if (i) toy(c, bx, by, s, 0.8, r, false); c.drawImage(L.burrow_front, bx - 85*s, by - 45*s, 170*s, 90*s); }); }
    c.fillStyle = '#e8d4a8'; c.fillRect(1200, 0, 600, 400); c.fillStyle = '#434b8c'; c.fillRect(1200, 400, 600, 400);
    const P = ${JSON.stringify(PARTS)}; let x = 1210, y = 20;
    for (const p of P) { const im = await load(A + '/particles/' + p + '.svg'); if (!im) continue;
      const k = 2.5, w = im.naturalWidth * k, h = im.naturalHeight * k;
      if (x + w > 1795) { x = 1210; y += 160; }
      c.drawImage(im, x, y, w, h); c.drawImage(im, x, y + 400, w, h); x += w + 12; }`, 'env_parts.png', 1800, 800);
  fs.unlinkSync(path.join(OUT, '_page.html'));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
