#!/usr/bin/env node
// Visual QA for Bao's Comet Nursery environment art (Playwright + Chromium, preinstalled; never run `playwright install`).
// Renders into docs/art/:
//   seams.png            far/near/ground per zone tiled twice side by side (½ scale, offset so the join sits mid-strip)
//                        + the join (x 960) magnified 2x in four height slices, magenta mark on the join
//   scene_<zone>.png     960x540 composed scene like render.js: sky cover-fit, far (parallax 0.2), near (0.5), ground,
//                        a rough placeholder pod (dark panel + walls) with placeholder eggs, Bao placeholder, HUD sample
//   scenes.png           the four scenes in a 2x2 grid (zone distinctness at a glance)
//   portrait_<zone>.png  390x844 portrait composition
//   parts.png            particles at 1x and 4x on each zone's sky colours and white
// Usage: node sheet.js [assetsDir] [outDir] [portraitZone]
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const A = path.resolve(process.argv[2] || path.join(__dirname, '../../game/assets/default'));
const OUT = path.resolve(process.argv[3] || path.join(__dirname, '../../docs/art'));
const PZ = process.argv[4] || 'comet';
fs.mkdirSync(OUT, { recursive: true });
const Z = ['sunny', 'meteor', 'breeze', 'comet'];
const PARTS = ['sparkle', 'star', 'glow', 'puff', 'shellbit', 'heart', 'streak', 'meteor', 'stardust', 'ribbon', 'twinkle'];
const PAL = JSON.parse(fs.readFileSync(path.join(A, 'levels/palette.json'), 'utf8'));

const common = `
const A = ${JSON.stringify('file://' + A)}, Z = ${JSON.stringify(Z)}, PARTS = ${JSON.stringify(PARTS)}, PAL = ${JSON.stringify(PAL)};
const cache = {};
const load = s => cache[s] || (cache[s] = new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => { console.log('MISSING ' + s); r(null); }; i.src = A + '/' + s; }));
const mark = (c, x0, y0, x1, y1) => { c.save(); c.strokeStyle = '#ff00ff'; c.lineWidth = 1; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); c.restore(); };
function tileX(c, im, off, y, w, h, VW) { let x0 = -(((off % w) + w) % w); for (let x = x0; x < VW; x += w) c.drawImage(im, x, y, w, h); }
const KR = [0.5, 0.66, 0.84, 1.04, 1.26, 1.5, 1.78, 2.1];
const KC = ['#cdeee0', '#8fc8f0', '#f6a8c8', '#c4b0ee', '#8ed07a', '#f59a6e', '#34408a', '#f2c84b'];
function pile(order) {
  const placed = [];
  for (const [k, x0] of order) {
    const r = KR[k - 1], x = Math.max(r, Math.min(9 - r, x0));
    let y = r;
    for (const p of placed) { const dx = Math.abs(p.x - x), d = p.r + r; if (dx < d) y = Math.max(y, p.y + Math.sqrt(d * d - dx * dx)); }
    placed.push({ k, r, x, y });
  }
  return placed;
}
const EGGS = pile([[8, 2.1], [7, 6.9], [6, 4.4], [5, 8.2], [4, 0.9], [3, 3.2], [1, 6.0], [2, 5.0], [1, 7.6], [3, 8.4], [2, 2.0], [4, 6.4], [1, 0.4]]);
function egg(c, X, Y, R, col) {
  c.save(); c.translate(X, Y); c.fillStyle = col; c.strokeStyle = 'rgba(40,30,60,.55)'; c.lineWidth = Math.max(2, R * 0.05);
  c.beginPath(); c.ellipse(0, 0, R * 104 / 116, R, 0, 0, 7); c.fill(); c.stroke();
  c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.ellipse(-R * 0.35, -R * 0.45, R * 0.18, R * 0.12, -0.5, 0, 7); c.fill();
  c.fillStyle = 'rgba(40,30,50,.8)'; c.beginPath(); c.arc(-R * 0.22, -R * 0.05, R * 0.07, 0, 7); c.arc(R * 0.22, -R * 0.05, R * 0.07, 0, 7); c.fill();
  c.restore();
}
// full scene, following render.js: landscape unit = min(VH/15.2, VW/22), groundPx = VH - 2u, L = max(.9, VH/560);
// portrait unit = min(VW/11, (VH-70)/15.2), groundPx = VH - 1u - spare, L = min(2, VH/700). horizon = groundPx + 0.3u.
async function scene(c, z, VW, VH, cam, portrait) {
  const unit = portrait ? Math.min(VW / 11, (VH - 70) / 15.2) : Math.min(VH / 15.2, VW / 22);
  const groundPx = portrait ? Math.round(VH - 1.0 * unit - Math.max(0, (VH - 70) - 15.7 * unit) * 0.3) : Math.round(VH - 2.0 * unit);
  const L = portrait ? Math.min(2, VH / 700) : Math.max(0.9, VH / 560), horizon = groundPx + 0.3 * unit;
  const nestLeft = VW / 2 - 4.5 * unit;
  const sky = await load('levels/' + z + '/sky.svg'), far = await load('levels/' + z + '/far.svg'), near = await load('levels/' + z + '/near.svg'), gr = await load('levels/' + z + '/ground.svg');
  const g0 = c.createLinearGradient(0, 0, 0, VH); g0.addColorStop(0, PAL[z].skyTop); g0.addColorStop(1, PAL[z].skyBottom); c.fillStyle = g0; c.fillRect(0, 0, VW, VH);
  const sc = Math.max(VW / 960, VH / 540); c.drawImage(sky, (VW - 960 * sc) / 2, (VH - 540 * sc) / 2, 960 * sc, 540 * sc);
  tileX(c, far, cam * 0.2, horizon + 8 * L - 360 * L, 960 * L, 360 * L, VW);
  tileX(c, near, cam * 0.5, horizon + 6 * L - 240 * L, 960 * L, 240 * L, VW);
  c.fillStyle = PAL[z].ground; c.fillRect(0, horizon + 10 * L, VW, VH);
  tileX(c, gr, cam, horizon - 10 * L, 960 * L, 120 * L, VW);
  if (!portrait) for (let y = horizon - 10 * L + 120 * L - 2; y < VH; y += 108 * L) for (let x = -(cam % (960 * L)); x < VW; x += 960 * L) c.drawImage(gr, 0, 30, 960, 90, x, y, 960 * L, 90 * L);
  // placeholder pod: dark navy back panel between the walls, lilac-silver wall pillars, base on the ground
  const top = groundPx - 11.2 * unit, wall = 0.7 * unit;
  c.fillStyle = '#232a4e'; c.fillRect(nestLeft, top, 9 * unit, 11.2 * unit);
  c.fillStyle = '#b9b2d6'; c.strokeStyle = '#6f6896'; c.lineWidth = 3;
  for (const x of [nestLeft - wall, nestLeft + 9 * unit]) { c.beginPath(); c.roundRect(x, top - 6, wall, 11.2 * unit + 20, 10); c.fill(); c.stroke(); }
  c.beginPath(); c.roundRect(nestLeft - wall, groundPx - 4, 9 * unit + 2 * wall, 1.2 * unit, 10); c.fill(); c.stroke();
  for (const e of EGGS) egg(c, nestLeft + e.x * unit, groundPx - e.y * unit, e.r * unit, KC[e.k - 1]);
  c.strokeStyle = 'rgba(200,240,255,.8)'; c.setLineDash([4, 10]); c.lineWidth = 3; c.beginPath(); c.moveTo(nestLeft, groundPx - 9.8 * unit); c.lineTo(nestLeft + 9 * unit, groundPx - 9.8 * unit); c.stroke(); c.setLineDash([]);
  // Bao placeholder (cream circle with dark ears) + held egg
  const mx = nestLeft + 5.6 * unit, my = groundPx - 12.6 * unit;
  egg(c, mx, groundPx - 11.3 * unit, 0.66 * unit, KC[1]);
  c.fillStyle = '#3b3346'; for (const s of [-1, 1]) { c.beginPath(); c.arc(mx + s * 0.6 * unit, my - 0.65 * unit, 0.3 * unit, 0, 7); c.fill(); }
  c.fillStyle = '#f6f1e8'; c.strokeStyle = '#9c93a8'; c.lineWidth = 3; c.beginPath(); c.arc(mx, my, 0.85 * unit, 0, 7); c.fill(); c.stroke();
  // HUD card sample (palette check): bar + ink + accent progress
  const bx = portrait ? VW - 170 : VW - 200, bw = portrait ? 150 : 180;
  c.fillStyle = PAL[z].bar; c.beginPath(); c.roundRect(bx, 12, bw, 54, 14); c.fill();
  c.fillStyle = PAL[z].ink; c.font = 'bold 24px sans-serif'; c.fillText('1234', bx + 16, 43);
  c.fillStyle = PAL[z].accent; c.beginPath(); c.roundRect(bx + 14, 50, (bw - 28) * 0.6, 8, 4); c.fill();
}
`;
const page = (body, script) => `<!doctype html><html><body style="margin:0;background:#2a2a33;font:12px sans-serif;color:#ddd">${body}<script>${common}\n(async()=>{${script}\nwindow.DONE=1})().catch(e=>{console.log('ERR '+e.stack);window.DONE=1});</script></body></html>`;
const CAM = { sunny: 0, meteor: 130, breeze: 300, comet: 520 };

const jobs = {
  seams: page(`<canvas id="c" width="2000" height="10"></canvas>`, `
    const c0 = document.getElementById('c'); const rows = [];
    for (const z of Z) for (const [l, h] of [['far', 360], ['near', 240], ['ground', 120]]) rows.push([z, 'levels/' + z + '/' + l + '.svg', h]);
    c0.height = rows.reduce((s, r) => s + r[2] / 2 + 14, 10); const c = c0.getContext('2d'); let y = 10;
    const tmp = document.createElement('canvas'); tmp.width = 1920; tmp.height = 360; const t = tmp.getContext('2d');
    for (const [z, f, h] of rows) {
      const im = await load(f);
      t.clearRect(0, 0, 1920, 360); t.fillStyle = PAL[z].skyBottom; t.fillRect(0, 0, 1920, h);
      // offset by half a tile: the join sits at x 960 of the strip with full tiles drawn either side
      t.drawImage(im, -480, 0); t.drawImage(im, 480, 0); t.drawImage(im, 1440, 0);
      c.drawImage(tmp, 0, 0, 1920, h, 10, y, 960, h / 2); mark(c, 250, y, 250, y + h / 2); mark(c, 730, y, 730, y + h / 2);
      c.imageSmoothingEnabled = false;
      for (let q = 0; q < 4; q++) { const X = 990 + q * 250; c.drawImage(tmp, 420, q * h / 4, 120, h / 4, X, y, 240, h / 2); mark(c, X + 120, y, X + 120, y + h / 2); }
      c.imageSmoothingEnabled = true;
      c.fillStyle = '#fff'; c.fillText(f, 14, y + 12);
      y += h / 2 + 14;
    }`),
  scenes: page(`<canvas id="c" width="1930" height="1090"></canvas>`, `
    const c = document.getElementById('c').getContext('2d'); const CAM = ${JSON.stringify(CAM)};
    for (let i = 0; i < 4; i++) { c.save(); c.translate((i % 2) * 970, Math.floor(i / 2) * 550); c.beginPath(); c.rect(0, 0, 960, 540); c.clip(); await scene(c, Z[i], 960, 540, CAM[Z[i]]); c.restore(); }`),
  parts: page(`<canvas id="c" width="1700" height="900"></canvas>`, `
    const c = document.getElementById('c').getContext('2d');
    const bgs = Z.map(z => PAL[z].skyTop).concat(['#ffffff']);
    for (let b = 0; b < 5; b++) { c.fillStyle = bgs[b]; c.fillRect(0, b * 180, 1700, 180); }
    for (let i = 0; i < PARTS.length; i++) {
      const im = await load('particles/' + PARTS[i] + '.svg');
      for (let b = 0; b < 5; b++) { const x = 10 + i * 150, y = b * 180 + 10; c.drawImage(im, x, y, 32, 32); c.drawImage(im, x, y + 40, 128, 128); if (!b) { c.fillStyle = '#fff'; c.fillText(PARTS[i], x + 40, y + 20); } }
    }`)
};
for (const z of Z) jobs['scene_' + z] = page(`<canvas id="c" width="960" height="540"></canvas>`, `
  const c = document.getElementById('c').getContext('2d'); await scene(c, '${z}', 960, 540, ${CAM[z]});`);
jobs['portrait_' + PZ] = page(`<canvas id="c" width="390" height="844"></canvas>`, `
  const c = document.getElementById('c').getContext('2d'); await scene(c, '${PZ}', 390, 844, 200, true);`);

(async () => {
  const browser = await chromium.launch();
  const pg = await browser.newPage({ viewport: { width: 2000, height: 2400 } });
  pg.on('console', m => console.log('  [page] ' + m.text()));
  for (const [name, html] of Object.entries(jobs)) {
    const f = path.join(OUT, '_' + name + '.html');
    fs.writeFileSync(f, html);
    await pg.goto('file://' + f);
    await pg.waitForFunction('window.DONE === 1');
    await pg.locator('#c').screenshot({ path: path.join(OUT, name + '.png') });
    fs.unlinkSync(f);
    console.log('wrote ' + name + '.png');
  }
  await browser.close();
})();
