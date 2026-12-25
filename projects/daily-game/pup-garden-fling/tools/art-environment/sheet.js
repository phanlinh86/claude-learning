#!/usr/bin/env node
// Visual QA for Tinker's Puddle Fling environment art (Playwright + Chromium, preinstalled).
// Renders into docs/art/:
//   seams.png          far/near/ground (per zone) tiled twice side by side; the join (x 960) cropped at 4x, marked magenta
//   scene_<zone>.png   960x540 composed scene with parallax offsets (far 0.3, near 0.6, ground 1)
//   scenes.png         all four scenes in a 2x2 grid (zone distinctness check)
//   parts.png          particles at 1x and 4x on dark / sky / white / snow
// Composition (DESIGN §2 at 960x540, unit 60): surface top (world y 0) at screen y 468, sky cover-fit to y 488,
// far bottom y 392, near bottom y 462, ground tile from y 448 (its line y 20 = 468).
// Placeholders: crate hill (left), branch Y sling + green hose, terracotta moss pot, silver-white pup (r 30, orange ears,
// one with the blue magnet ring), pink-coral scallop shells, a grey-lilac cloudlet in the flight band, HUD boxes in the top corners. Thin ticks on the left edge mark the flight band (world y 1 and 7).
// Usage: node sheet.js [assetsDir] [outDir]
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const A = path.resolve(process.argv[2] || path.join(__dirname, '../../game/assets/default'));
const OUT = path.resolve(process.argv[3] || path.join(__dirname, '../../docs/art'));
fs.mkdirSync(OUT, { recursive: true });
const Z = ['shed', 'fern', 'pond', 'roof'];
const PARTS = ['drop', 'streak', 'ripple', 'splash', 'petal', 'leaf', 'mote', 'mist', 'sparkle', 'star', 'puff', 'spark', 'glow', 'shell'];
const PAL = JSON.parse(fs.readFileSync(path.join(A, 'levels/palette.json'), 'utf8'));

const common = `
const A = ${JSON.stringify('file://' + A)}, Z = ${JSON.stringify(Z)}, PARTS = ${JSON.stringify(PARTS)}, PAL = ${JSON.stringify(PAL)};
const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => { console.log('MISSING ' + s); r(null); }; i.src = A + '/' + s; });
const mark = (c, x0, y0, x1, y1) => { c.save(); c.strokeStyle = '#ff00ff'; c.lineWidth = 1; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); c.restore(); };
function tileX(c, im, off, y, w, h, VW) { let x0 = -(((off % w) + w) % w); for (let x = x0; x < VW; x += w) c.drawImage(im, x, y, w, h); }
async function scene(c, z, cam) {
  const VW = 960, VH = 540, U = 60, G = 468;
  const sky = await load('levels/' + z + '/sky.svg'), far = await load('levels/' + z + '/far.svg'), near = await load('levels/' + z + '/near.svg'), gr = await load('levels/' + z + '/ground.svg');
  c.fillStyle = PAL[z].ground; c.fillRect(0, 0, VW, VH);
  c.drawImage(sky, 0, 0, VW, G + 20);
  tileX(c, far, cam * 0.3, G - 76 - 300, 960, 300, VW);
  tileX(c, near, cam * 0.6, G - 6 - 200, 960, 200, VW);
  tileX(c, gr, cam, G - 20, 960, 240, VW);
  const sx = x => x * U, sy = y => G - y * U;
  // placeholder crate hill (left edge x 0, top at world y 1.2, right edge 4.6)
  c.fillStyle = '#c8a77c'; c.strokeStyle = '#8f6f4c'; c.lineWidth = 3; c.beginPath(); c.roundRect(-10, sy(1.2), sx(4.6) + 10, 1.2 * U + 6, 8); c.fill(); c.stroke();
  // placeholder branch sling (Y fork) at world (2.3, 2.9) + green hose band
  c.lineCap = 'round'; c.strokeStyle = '#6e4a2e'; c.lineWidth = 12;
  c.beginPath(); c.moveTo(sx(2.3), sy(1.2)); c.lineTo(sx(2.3), sy(2.3)); c.moveTo(sx(2.3), sy(2.3)); c.lineTo(sx(1.85), sy(3.0)); c.moveTo(sx(2.3), sy(2.3)); c.lineTo(sx(2.75), sy(3.0)); c.stroke();
  c.strokeStyle = '#3f9b4f'; c.lineWidth = 5; c.beginPath(); c.moveTo(sx(1.85), sy(3.0)); c.lineTo(sx(2.3), sy(2.6)); c.lineTo(sx(2.75), sy(3.0)); c.stroke();
  // placeholder moss pot (terracotta) on the floor at world x 12.9
  c.fillStyle = '#d27a4b'; c.strokeStyle = '#9c5530'; c.lineWidth = 3; c.beginPath(); c.moveTo(sx(11.6), sy(0.75)); c.lineTo(sx(14.2), sy(0.75)); c.lineTo(sx(13.9), sy(0)); c.lineTo(sx(11.9), sy(0)); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#7fb85a'; c.beginPath(); c.ellipse(sx(12.9), sy(0.78), 1.25 * U, 10, 0, 0, 7); c.fill();
  c.fillStyle = '#fff'; c.beginPath(); c.arc(sx(12.9), sy(0.86), 9, 0, 7); c.fill(); c.fillStyle = '#f2c94c'; c.beginPath(); c.arc(sx(12.9), sy(0.86), 4, 0, 7); c.fill();
  // shells: pink-coral scallops with a cyan sparkle and glow halo
  for (const [x, y] of [[5.0, 5.2], [7.8, 6.2], [9.6, 5.6], [11.4, 4.0], [13.6, 2.6], [8.8, 3.1], [3.6, 6.6]]) {
    const X = sx(x), Y = sy(y);
    c.fillStyle = 'rgba(255,230,240,.35)'; c.beginPath(); c.arc(X, Y, 22, 0, 7); c.fill();
    c.fillStyle = '#ff7a9c'; c.strokeStyle = '#b8445f'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(X, Y + 13); c.lineTo(X - 13, Y - 2); c.quadraticCurveTo(X - 12, Y - 13, X, Y - 13); c.quadraticCurveTo(X + 12, Y - 13, X + 13, Y - 2); c.closePath(); c.fill(); c.stroke();
    c.strokeStyle = '#ffe9d6'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(X, Y + 12); c.lineTo(X - 6, Y - 10); c.moveTo(X, Y + 12); c.lineTo(X, Y - 12); c.moveTo(X, Y + 12); c.lineTo(X + 6, Y - 10); c.stroke();
    c.fillStyle = '#9ff4ff'; c.fillRect(X + 8, Y - 14, 3, 3);
  }
  // Tinker: silver-white round pup r 30 with orange ears, navy face, red boots; one with the blue magnet ring
  for (const [x, y, mag] of [[6.4, 5.6, 0], [12.2, 2.7, 1], [2.3, 3.4, 0]]) {
    const X = sx(x), Y = sy(y);
    c.fillStyle = '#f08a2c'; c.beginPath(); c.ellipse(X - 20, Y - 22, 9, 14, -0.6, 0, 7); c.ellipse(X + 20, Y - 22, 9, 14, 0.6, 0, 7); c.fill();
    c.fillStyle = '#eef1f4'; c.strokeStyle = '#9aa5b0'; c.lineWidth = 3; c.beginPath(); c.arc(X, Y, 30, 0, 7); c.fill(); c.stroke();
    c.fillStyle = '#24325a'; c.beginPath(); c.roundRect(X - 14, Y - 16, 34, 20, 8); c.fill();
    c.fillStyle = '#fff'; c.fillRect(X - 6, Y - 10, 4, 4); c.fillRect(X + 9, Y - 10, 4, 4);
    c.fillStyle = '#e0453a'; c.beginPath(); c.ellipse(X - 10, Y + 28, 9, 6, 0, 0, 7); c.ellipse(X + 12, Y + 28, 9, 6, 0, 0, 7); c.fill();
    c.fillStyle = '#f08a2c'; c.beginPath(); c.arc(X + 2, Y + 12, 5, 0, 7); c.fill();
    if (mag) { c.strokeStyle = 'rgba(63,169,255,.9)'; c.lineWidth = 3; c.beginPath(); c.arc(X, Y, 40, 0, 7); c.stroke(); }
  }
  // grey-lilac cloudlet at world (9, 7.4)
  c.fillStyle = '#c9cbe0'; c.strokeStyle = '#a3a6c6'; c.lineWidth = 3; c.beginPath(); c.ellipse(sx(9), sy(7.4), 36, 22, 0, 0, 7); c.fill(); c.stroke();
  // HUD placeholders (top-left 200x80, top-right 200x80)
  c.strokeStyle = 'rgba(255,255,255,.5)'; c.setLineDash([3, 3]); c.lineWidth = 1; c.strokeRect(0, 0, 200, 80); c.strokeRect(760, 0, 200, 80); c.setLineDash([]);
  c.fillStyle = PAL[z].bar; c.beginPath(); c.roundRect(12, 12, 150, 34, 17); c.fill(); c.fillStyle = PAL[z].ink; c.font = 'bold 18px sans-serif'; c.fillText('Score 12', 26, 35);
  // flight band ticks (world y 1 and 7)
  c.fillStyle = '#ff00ff'; c.fillRect(0, sy(7), 14, 2); c.fillRect(0, sy(1), 14, 2);
}
`;
const page = (body, script) => `<!doctype html><html><body style="margin:0;background:#2a2a33;font:12px sans-serif;color:#ddd">${body}<script>${common}\n(async()=>{${script}\nwindow.DONE=1})().catch(e=>{console.log('ERR '+e);window.DONE=1});</script></body></html>`;
const CAM = { shed: 0, fern: 1500, pond: 2900, roof: 4300 };

const jobs = {
  // each row: the tile drawn twice (x 0 and x 960) on the zone sky colour at 1/2 scale; then a 240-px window around the join at 4x
  seams: page(`<canvas id="c" width="1940" height="10"></canvas>`, `
    const c = document.getElementById('c').getContext('2d');
    const rows = [];
    for (const z of Z) for (const [l, h] of [['far', 300], ['near', 200], ['ground', 240]]) rows.push([z, 'levels/' + z + '/' + l + '.svg', h]);
    const zh = h => Math.min(h * 4, 480);
    c.canvas.height = rows.reduce((s, r) => s + Math.max(r[2] / 2, zh(r[2])) + 20, 10);
    const c2 = c.canvas.getContext('2d'); let y = 10;
    const tmp = document.createElement('canvas'); tmp.width = 1920; tmp.height = 300; const t = tmp.getContext('2d');
    for (const [z, f, h] of rows) {
      const im = await load(f);
      t.clearRect(0, 0, 1920, 300); const g = t.createLinearGradient(0, 0, 0, h); g.addColorStop(0, PAL[z].skyTop); g.addColorStop(1, PAL[z].skyBottom); t.fillStyle = g; t.fillRect(0, 0, 1920, h);
      t.drawImage(im, 0, 0); t.drawImage(im, 960, 0);
      c2.drawImage(tmp, 0, 0, 1920, h, 10, y, 960, h / 2); mark(c2, 490, y, 490, y + h / 2);
      // 4x zoom of x 900..1020 (120 src px -> 480), showing the bottom part of the tile where most detail is
      const H = zh(h), sh = H / 4, sy0 = h - sh;
      c2.imageSmoothingEnabled = false; c2.drawImage(tmp, 900, sy0, 120, sh, 1000, y, 480, H); c2.imageSmoothingEnabled = true;
      mark(c2, 1240, y, 1240, y + H); c2.fillStyle = '#fff'; c2.fillText(f, 14, y + 12);
      y += Math.max(h / 2, H) + 20;
    }`),
  scenes: page(`<canvas id="c" width="1930" height="1090"></canvas>`, `
    const c = document.getElementById('c').getContext('2d');
    const CAM = ${JSON.stringify(CAM)};
    for (let i = 0; i < 4; i++) { c.save(); c.translate((i % 2) * 970, Math.floor(i / 2) * 550); c.beginPath(); c.rect(0, 0, 960, 540); c.clip(); await scene(c, Z[i], CAM[Z[i]]); c.restore(); }`),
  parts: page(`<canvas id="c" width="2120" height="720"></canvas>`, `
    const c = document.getElementById('c').getContext('2d');
    const bgs = ['#2a2a33', PAL.pond.skyTop, '#ffffff', PAL.shed.skyBottom];
    for (let b = 0; b < 4; b++) { c.fillStyle = bgs[b]; c.fillRect(0, b * 180, 2120, 180); }
    for (let i = 0; i < PARTS.length; i++) {
      const im = await load('particles/' + PARTS[i] + '.svg');
      for (let b = 0; b < 4; b++) { const x = 10 + i * 150, y = b * 180 + 10; c.drawImage(im, x, y, 32, 32); c.drawImage(im, x, y + 40, 128, 128); }
    }`)
};
for (const z of Z) jobs['scene_' + z] = page(`<canvas id="c" width="960" height="540"></canvas>`, `
  const c = document.getElementById('c').getContext('2d'); await scene(c, '${z}', ${CAM[z]});`);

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
