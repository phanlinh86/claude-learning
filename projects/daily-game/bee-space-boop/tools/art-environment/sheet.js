// Visual QA for the environment art (DESIGN.md §2, §4). Renders with Playwright into docs/art/:
//   env_<biome>.png   composed 960×540 scene: sky, far (offset 0 and parallax-shifted), floor (stage x480 = file x960),
//                     craters at the §2 layout (burrow_back, placeholder critter blob clipped to y < by+4s with a
//                     cupcake dot, burrow_front), a placeholder hive pod + Hum at (480,150), near frame, faint guides.
//   env_all.png       the four biomes 2×2 at 640×360 each.
//   env_wide.png      the four biomes as a 1260×540 (21:9 phone) screen, letterbox covered like render.js
//                     (far/floor tiled, near quarters hugging the corners).
//   env_tall.png      the four biomes as 960×1280 (iPad portrait-ish) screens, floor band 380–540 repeated below.
//   env_seams.png     far/floor: end of one tile next to the start of the next (seam at each cell's centre) + 3× zoom.
//   env_parts.png     craters at s 0.74 / 1.0 (actual size) and 1.3× zoom, empty and occupied, + all particles.
// Usage: node tools/art-environment/sheet.js   (after node tools/art-environment/gen.js)
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const A = path.resolve(__dirname, '../../game/assets/default');
const OUT = path.resolve(__dirname, '../../docs/art');
fs.mkdirSync(OUT, { recursive: true });
const BI = ['meadow', 'crystal', 'comet', 'jelly'];
const LAYOUT = {
  meadow: [[330, 0.86, [280, 480, 680]], [460, 1, [230, 480, 730]]],
  crystal: [[315, 0.84, [225, 395, 565, 735]], [460, 1, [165, 375, 585, 795]]],
  comet: [[280, 0.74, [330, 480, 630]], [375, 0.87, [250, 480, 710]], [480, 1, [190, 480, 770]]],
};
LAYOUT.jelly = LAYOUT.comet;
const PARTS = ['stardust', 'shooting', 'pebble', 'crystal_bit', 'snowflake', 'ice_glint', 'bubble', 'spore', 'glow', 'sparkle', 'crumb', 'star_tw'];

const lib = `
const A = ${JSON.stringify('file://' + A)};
const LAYOUT = ${JSON.stringify(LAYOUT)};
const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => { console.log('MISSING ' + s); r(null); }; i.src = s; });
const loadC = async b => { const o = {}; for (const l of ['sky','far','floor','near','burrow_back','burrow_front']) o[l] = await load(A + '/levels/' + b + '/' + l + '.svg'); return o; };
// critter placeholders: grey-lavender mouse, mint alien, lemon chick
const CR = [['#c4bcd8','#7d7398'], ['#5fd68a','#2f8a56'], ['#ffe45c','#c9a21c']];
function critter(c, bx, by, s, h, k, sleepy) {
  const [col, line] = CR[k % 3];
  const bot = by + 25*s + (1-h)*140*s, left = bx - 70*s, top = bot - 150*s;
  c.save(); c.beginPath(); c.rect(bx - 100*s, -10, 200*s, by + 4*s + 10); c.clip();
  c.fillStyle = col; c.strokeStyle = line; c.lineWidth = 3*s;
  c.beginPath(); c.ellipse(left + 70*s, top + 104*s, 50*s, 48*s, 0, 0, 7); c.fill(); c.stroke();
  c.beginPath(); c.arc(left + 70*s, top + 52*s, 40*s, 0, 7); c.fill(); c.stroke();
  c.beginPath(); c.arc(left + 38*s, top + 20*s, 13*s, 0, 7); c.arc(left + 102*s, top + 20*s, 13*s, 0, 7); c.fill(); c.stroke();
  c.fillStyle = '#fff'; c.beginPath(); c.arc(left + 56*s, top + 48*s, 8*s, 0, 7); c.arc(left + 84*s, top + 48*s, 8*s, 0, 7); c.fill();
  c.fillStyle = '#2a2a3a'; c.beginPath(); c.arc(left + 57*s, top + 49*s, 4*s, 0, 7); c.arc(left + 85*s, top + 49*s, 4*s, 0, 7); c.fill();
  if (!sleepy) { c.fillStyle = '#ff7eb6'; c.strokeStyle = '#2fb7b0'; c.lineWidth = 4*s; c.beginPath(); c.arc(left + 70*s, top + 94*s, 28*s, 0, 7); c.fill(); c.stroke(); }
  c.restore();
}
function pod(c) {   // hive pod at (480,150) + Hum blob (anchor 480,146)
  c.fillStyle = 'rgba(255,220,120,.25)'; c.beginPath(); c.ellipse(480, 172, 90, 16, 0, 0, 7); c.fill();
  c.fillStyle = '#e6a63c'; c.strokeStyle = '#8a5a24'; c.lineWidth = 3;
  c.beginPath(); c.ellipse(480, 152, 90, 20, 0, 0, 7); c.fill(); c.stroke();
  c.fillStyle = '#ffc928'; c.strokeStyle = '#5a3a22'; c.beginPath(); c.ellipse(480, 118, 40, 32, 0, 0, 7); c.fill(); c.stroke();
  c.fillStyle = '#5a3a22'; c.fillRect(466, 88, 8, 58); c.fillRect(486, 88, 8, 58);
}
function holes(c, L, layout, all) {
  const hs = [1, 0.6, 1, 0.3, 1, 0.85, 0, 1, 0.5];
  let k = 0;
  for (const [by, s, xs] of layout) for (const bx of xs) c.drawImage(L.burrow_back, bx - 85*s, by - 45*s, 170*s, 90*s);
  for (const [by, s, xs] of layout) for (const bx of xs) {
    const h = all ? 1 : hs[k % hs.length];
    if (h > 0) critter(c, bx, by, s, h, k, !all && k === 3);
    c.drawImage(L.burrow_front, bx - 85*s, by - 45*s, 170*s, 90*s);
    k++;
  }
}
function scene(c, L, layout, guides, farOff = 0) {
  c.drawImage(L.sky, 0, 0, 960, 540);
  for (let x = -480 + farOff - 1920; x < 960; x += 1920) c.drawImage(L.far, x, 0, 1920, 540);
  c.drawImage(L.floor, -480, 0, 1920, 540);
  pod(c);
  holes(c, L, layout, false);
  c.drawImage(L.near, 0, 0, 960, 540);
  if (guides) {
    c.save(); c.setLineDash([6, 6]); c.lineWidth = 1;
    c.strokeStyle = 'rgba(255,0,255,.5)'; c.beginPath(); c.moveTo(0, 70.5); c.lineTo(960, 70.5); c.stroke();
    c.strokeStyle = 'rgba(255,140,0,.5)'; c.strokeRect(120.5, 70.5, 720, 469);
    c.strokeStyle = 'rgba(0,200,255,.5)'; c.beginPath(); c.moveTo(0, 260.5); c.lineTo(960, 260.5); c.stroke();
    c.restore();
  }
}
// like render.js: sky cover, far + floor tiled (stage x480 = file x960), floor band 380–540 repeated below,
// near split in quarters that hug the screen corners with the middle row/column stretched between them
function screen(c, L, layout, bw, bh, ground) {
  const k = Math.min(bw / 960, bh / 540), ox = (bw - 960 * k) / 2, oy = (bh - 540 * k) / 2;
  const sc = Math.max(bw / 960, bh / 540); c.drawImage(L.sky, (bw - 960 * sc) / 2, (bh - 540 * sc) / 2, 960 * sc, 540 * sc);
  c.fillStyle = ground; c.fillRect(0, oy + 538 * k, bw, bh);
  const tw = 1920 * k; let x0 = ox + (480 - 960) * k; while (x0 > 0) x0 -= tw;
  for (let x = x0; x < bw; x += tw) {
    c.drawImage(L.far, x, oy, tw, 540 * k);
    c.drawImage(L.floor, x, oy, tw, 540 * k);
    for (let y = oy + 539 * k; y < bh; y += 160 * k - 1) c.drawImage(L.floor, 0, 380, 1920, 160, x, y, tw, 160 * k);
  }
  c.save(); c.translate(ox, oy); c.scale(k, k); pod(c); holes(c, L, layout, true); c.restore();
  const nr = L.near, hw = 480, hh = 270, qw = hw * k, qh = hh * k;
  const xl = ox > 2 ? 0 : ox, xr = ox > 2 ? bw - qw : ox + qw, yt = oy > 2 ? 0 : oy, yb = oy > 2 ? bh - qh : oy + qh;
  c.drawImage(nr, 0, 0, hw, hh, xl, yt, qw, qh); c.drawImage(nr, hw, 0, hw, hh, xr, yt, qw, qh);
  c.drawImage(nr, 0, hh, hw, hh, xl, yb, qw, qh); c.drawImage(nr, hw, hh, hw, hh, xr, yb, qw, qh);
  if (yb > yt + qh + 1) { c.drawImage(nr, 0, hh - 1, hw, 2, xl, yt + qh - 1, qw, yb - yt - qh + 2); c.drawImage(nr, hw, hh - 1, hw, 2, xr, yt + qh - 1, qw, yb - yt - qh + 2); }
  if (xr > xl + qw + 1) { c.drawImage(nr, hw - 1, 0, 2, hh, xl + qw - 1, yt, xr - xl - qw + 2, qh); c.drawImage(nr, hw - 1, hh, 2, hh, xl + qw - 1, yb, xr - xl - qw + 2, qh); }
}
`;

async function shot(page, body, file, w, h) {
  await page.setViewportSize({ width: Math.min(w, 2400), height: Math.min(h, 2400) });
  const f = path.join(OUT, '_page.html');
  fs.writeFileSync(f, `<!doctype html><html><body style="margin:0;background:#222"><canvas id="c" width="${w}" height="${h}"></canvas><script>${lib}
    (async () => { const c = document.getElementById('c').getContext('2d'); ${body}; document.title = 'done'; })();</script></body></html>`);
  await page.goto('file://' + f);
  await page.waitForFunction(() => document.title === 'done', null, { timeout: 60000 });
  await page.locator('#c').screenshot({ path: path.join(OUT, file) });
  console.log('wrote', file);
}

(async () => {
  const PAL = JSON.parse(fs.readFileSync(path.join(A, 'levels/palette.json'), 'utf8'));
  const browser = await chromium.launch();
  const page = await browser.newPage();
  page.on('console', m => console.log('[page]', m.text()));
  page.on('pageerror', e => console.log('[pageerror]', e.message));
  for (const b of BI)
    await shot(page, `const L = await loadC(${JSON.stringify(b)}); scene(c, L, LAYOUT[${JSON.stringify(b)}], true, 0);`, `env_${b}.png`, 960, 540);
  await shot(page, `const F = ${JSON.stringify(BI)};
    const off = document.createElement('canvas'); off.width = 960; off.height = 540; const o = off.getContext('2d');
    for (let i = 0; i < 4; i++) { const L = await loadC(F[i]); o.clearRect(0, 0, 960, 540); scene(o, L, LAYOUT[F[i]], false, 700); c.drawImage(off, (i % 2) * 640, Math.floor(i / 2) * 360, 640, 360); }`, 'env_all.png', 1280, 720);
  await shot(page, `const F = ${JSON.stringify(BI)}, P = ${JSON.stringify(PAL)};
    const off = document.createElement('canvas'); off.width = 1260; off.height = 540; const o = off.getContext('2d');
    for (let i = 0; i < 4; i++) { const L = await loadC(F[i]); screen(o, L, LAYOUT[F[i]], 1260, 540, P[F[i]].ground); c.drawImage(off, 0, i * 540); }`, 'env_wide.png', 1260, 2160);
  await shot(page, `const F = ${JSON.stringify(BI)}, P = ${JSON.stringify(PAL)};
    const off = document.createElement('canvas'); off.width = 960; off.height = 1280; const o = off.getContext('2d');
    for (let i = 0; i < 4; i++) { const L = await loadC(F[i]); screen(o, L, LAYOUT[F[i]], 960, 1280, P[F[i]].ground); c.drawImage(off, i * 480, 0, 480, 640); }`, 'env_tall.png', 1920, 640);
  // seams: each cell = last 240 px of the layer + first 240 px (the wrap point); below: 3× zoom on the seam
  await shot(page, `
    const F = ${JSON.stringify(BI)};
    c.fillStyle = '#556'; c.fillRect(0, 0, 1920, 1080);
    for (let i = 0; i < 4; i++) { const L = await loadC(F[i]); const x0 = i * 480;
      c.drawImage(L.sky, 0, 0, 960, 540, x0, 0, 480, 270);
      c.drawImage(L.far, 1680, 60, 240, 270, x0, 0, 240, 270); c.drawImage(L.far, 0, 60, 240, 270, x0 + 240, 0, 240, 270);
      c.drawImage(L.floor, 1680, 90, 240, 450, x0, 270, 240, 450); c.drawImage(L.floor, 0, 90, 240, 450, x0 + 240, 270, 240, 450);
      c.fillStyle = 'red'; for (const y of [0, 262, 270, 712]) c.fillRect(x0 + 239, y, 2, 8);
      // zoom: 80 px either side of the seam, y 150–270 of far+floor, at 3×
      const z = document.createElement('canvas'); z.width = 160; z.height = 120; const zc = z.getContext('2d');
      zc.drawImage(L.sky, 0, 150, 960, 120, 0, 0, 160, 120);
      for (const lay of [L.far, L.floor]) { zc.drawImage(lay, 1840, 150, 80, 120, 0, 0, 80, 120); zc.drawImage(lay, 0, 150, 80, 120, 80, 0, 80, 120); }
      c.imageSmoothingEnabled = false; c.drawImage(z, x0, 720, 480, 360); c.imageSmoothingEnabled = true;
      c.fillStyle = 'red'; c.fillRect(x0 + 239, 720, 2, 8); c.fillStyle = '#fff'; c.fillRect(x0, 268, 480, 2); }`, 'env_seams.png', 1920, 1080);
  await shot(page, `
    const F = ${JSON.stringify(BI)};
    for (let r = 0; r < 4; r++) { const L = await loadC(F[r]); const y0 = r * 220;
      c.drawImage(L.floor, 700, 240, 1220, 220, 0, y0, 1220, 220);
      // actual size: s 0.74 and 1.0, empty + occupied
      [[60, 0.74, 0], [180, 0.74, 1], [320, 1, 0], [470, 1, 1]].forEach(([bx, s, occ], j) => { const by = y0 + 150;
        c.drawImage(L.burrow_back, bx - 85*s, by - 45*s, 170*s, 90*s); if (occ) critter(c, bx, by, s, 1, j + r, false); c.drawImage(L.burrow_front, bx - 85*s, by - 45*s, 170*s, 90*s); });
      // 1.3× zoom: empty, half up, sleepy
      [[660, 0], [885, 0.55], [1105, 1]].forEach(([bx, h], j) => { const by = y0 + 150, s = 1.3;
        c.drawImage(L.burrow_back, bx - 85*s, by - 45*s, 170*s, 90*s); if (h) critter(c, bx, by, s, h, r + j, j === 1); c.drawImage(L.burrow_front, bx - 85*s, by - 45*s, 170*s, 90*s); }); }
    c.fillStyle = '#e8dcc4'; c.fillRect(1220, 0, 600, 440); c.fillStyle = '#3a3f72'; c.fillRect(1220, 440, 600, 440);
    const P = ${JSON.stringify(PARTS)}; let x = 1230, y = 20;
    for (const p of P) { const im = await load(A + '/particles/' + p + '.svg'); if (!im) continue;
      const k = 3, w = im.naturalWidth * k, h = im.naturalHeight * k;
      if (x + w > 1810) { x = 1230; y += 110; }
      c.drawImage(im, x, y, w, h); c.drawImage(im, x, y + 440, w, h); x += w + 14; }`, 'env_parts.png', 1820, 880);
  fs.unlinkSync(path.join(OUT, '_page.html'));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
