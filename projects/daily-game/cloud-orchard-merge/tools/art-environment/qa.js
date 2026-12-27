#!/usr/bin/env node
// Environment art QA: renders seam tests (each far/near layer tiled 3x, joins marked), a composed 960x540 scene per
// zone (sky + far + near + 6x5 checkerboard of board tiles + placeholder piece circles) and a 560x1000 portrait crop,
// plus a particle sheet. Output: tests/out/art/ (gitignored). Usage: node tools/art-environment/qa.js
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '../..');
const A = path.join(ROOT, 'game/assets/default');
const OUT = path.join(ROOT, 'tests/out/art');
const ZONES = ['orchard', 'burrow', 'cellar', 'grotto'];
const PAL = JSON.parse(fs.readFileSync(path.join(A, 'levels/palette.json'), 'utf8'));
const u = rel => 'file://' + path.join(A, rel);
const img = (rel, x, y, w, h, extra = '') => `<img src="${u(rel)}" style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;${extra}">`;
const PIECES = [[0, 0, '#6cc04a'], [1, 0, '#e23a30'], [2, 0, '#8a5a2e'], [4, 0, '#9aa4b0'], [5, 0, '#c8b4ec'], [2, 3, '#6cc04a'], [2, 2, '#8a5a2e']];

function board(z, x0, y0, C) {
  const p = PAL[z];
  let s = `<div style="position:absolute;left:${x0 - 10}px;top:${y0 - 10}px;width:${6 * C + 20}px;height:${5 * C + 20}px;background:${p.frame};border:3px solid ${p.frameDark};box-sizing:border-box;border-radius:10px;box-shadow:inset 0 3px 0 ${p.frameLight}"></div>`;
  for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) s += img(`board/${z}_${(r + c) % 2 ? 'b' : 'a'}.svg`, x0 + c * C, y0 + r * C, C, C);
  s += `<div style="position:absolute;left:${x0 + 4 * C}px;top:${y0 + 2 * C}px;width:${C}px;height:${C}px;background:${p.hover};opacity:.35;box-shadow:inset 0 0 0 3px ${p.hover}"></div>`;
  for (const [c, r, col] of PIECES) s += `<div style="position:absolute;left:${x0 + c * C + C * 0.17}px;top:${y0 + (4 - r) * C + C * 0.17}px;width:${C * 0.66}px;height:${C * 0.66}px;border-radius:50%;background:${col};border:3px solid rgba(60,30,20,.75);box-sizing:border-box;box-shadow:0 4px 3px rgba(0,0,0,.3)"></div>`;
  // the real piece art, when the character artist has written it (drawn at 0.9 C, like the renderer)
  const REAL = [[1, 1, 'seed'], [2, 1, 'sprout'], [1, 2, 'sapling'], [0, 3, 'tree'], [4, 4, 'pebble'], [3, 4, 'seed'], [4, 1, 'sprout'], [0, 1, 'crystal'], [1, 3, 'pebble'], [5, 2, 'tree'], [3, 0, 'rainbow'], [5, 3, 'seed']];
  for (const [c, r, k] of REAL) if (fs.existsSync(path.join(A, `piece_${k}.svg`))) s += img(`piece_${k}.svg`, x0 + c * C + C * 0.05, y0 + (4 - r) * C + C * 0.05, C * 0.9, C * 0.9, 'filter:drop-shadow(0 3px 2px rgba(0,0,0,.35))');
  return s;
}
function hud(z, W) {
  const p = PAL[z];
  return `<div style="position:absolute;left:16px;top:10px;padding:6px 16px;border-radius:20px;background:${p.bar};color:${p.ink};font:bold 20px sans-serif">12,340</div>` +
    `<div style="position:absolute;left:${W / 2 - 80}px;top:10px;padding:6px 16px;border-radius:20px;background:${p.bar};color:${p.ink};font:bold 20px sans-serif">${z} 7 / 10</div>` +
    `<div style="position:absolute;left:${W / 2 - 50}px;top:78px;width:100px;height:60px;border-radius:30px;background:#f4f2ff;border:3px solid #8f86c8"></div>`;
}
function tiled(rel, w, h, y, W, offset) {   // tile 1:1 with one tile centred
  let s = '';
  const x0 = (W - w) / 2 + (offset || 0);
  for (let k = -2; k <= 2; k++) s += img(rel, x0 + k * w, y, w, h);
  return s;
}
const page = (W, H, body) => `<!doctype html><html><body style="margin:0;width:${W}px;height:${H}px;position:relative;overflow:hidden;background:#000">${body}</body></html>`;

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const pg = await browser.newPage();
  const shot = async (name, W, H, body) => {
    const f = path.join(OUT, name + '.html');
    fs.writeFileSync(f, page(W, H, body));
    await pg.setViewportSize({ width: W, height: H });
    await pg.goto('file://' + f);
    await pg.waitForTimeout(150);
    await pg.screenshot({ path: path.join(OUT, name + '.png') });
  };
  for (const z of ZONES) {
    const p = PAL[z];
    // seams: far and near tiled 3x on a mid-grey/sky backdrop, joins marked at the top with small red ticks
    let s = `<div style="position:absolute;inset:0;background:linear-gradient(${p.skyTop},${p.skyBottom})"></div>`;
    for (let k = 0; k < 3; k++) s += img(`levels/${z}/far.svg`, k * 960, 0, 960, 300) + img(`levels/${z}/near.svg`, k * 960, 320, 960, 200);
    for (const x of [960, 1920]) s += `<div style="position:absolute;left:${x - 1}px;top:0;width:2px;height:10px;background:red"></div><div style="position:absolute;left:${x - 1}px;top:310px;width:2px;height:10px;background:red"></div>`;
    await shot(`seam_${z}`, 2880, 520, s);
    // zoomed seam crops (2x around the join)
    let zc = `<div style="position:absolute;inset:0;background:linear-gradient(${p.skyTop},${p.skyBottom})"></div><div style="position:absolute;left:0;top:0;transform:scale(2);transform-origin:0 0">`;
    for (let k = 0; k < 2; k++) zc += img(`levels/${z}/far.svg`, -760 + k * 960, 0, 960, 300) + img(`levels/${z}/near.svg`, -760 + k * 960, 320, 960, 200);
    zc += '</div>';
    await shot(`seamzoom_${z}`, 800, 1040, zc);
    // landscape scene
    let L = img(`levels/${z}/sky.svg`, 0, 0, 960, 540) + img(`levels/${z}/far.svg`, 0, 184, 960, 300) + img(`levels/${z}/near.svg`, 0, 340, 960, 200);
    L += board(z, 252, 148, 76) + hud(z, 960);
    await shot(`scene_${z}`, 960, 540, L);
    // wide 1280 scene (tiles centred)
    let Wd = img(`levels/${z}/sky.svg`, 0, -90, 1280, 720) + tiled(`levels/${z}/far.svg`, 960, 300, 184, 1280) + tiled(`levels/${z}/near.svg`, 960, 200, 340, 1280);
    Wd += board(z, 412, 148, 76) + hud(z, 1280);
    await shot(`wide_${z}`, 1280, 540, Wd);
    // portrait 560x1000: sky fit to height (cover), layers 1:1 at the bottom, board 86 px cells near the bottom
    const sc = 1000 / 540, sw = 960 * sc;
    let P = `<div style="position:absolute;inset:0;background:${p.skyTop}"></div>` + img(`levels/${z}/sky.svg`, (560 - sw) / 2, 0, sw, 1000) +
      tiled(`levels/${z}/far.svg`, 960, 300, 1000 - 56 - 300, 560) + tiled(`levels/${z}/near.svg`, 960, 200, 800, 560);
    P += board(z, 22, 1000 - 12 - 430, 86) + hud(z, 560);
    await shot(`portrait_${z}`, 560, 1000, P);
    // portrait variant 2: sky fit to width, skyTop above
    const s2 = 560 / 960;
    let P2 = `<div style="position:absolute;inset:0;background:linear-gradient(${p.skyTop},${p.skyTop} 50%,${p.skyBottom})"></div>` + img(`levels/${z}/sky.svg`, 0, 1000 - 200 - 540 * s2 * 0.7, 560, 540 * s2) +
      tiled(`levels/${z}/far.svg`, 960, 300, 1000 - 56 - 300, 560) + tiled(`levels/${z}/near.svg`, 960, 200, 800, 560);
    P2 += board(z, 22, 1000 - 12 - 430, 86) + hud(z, 560);
    await shot(`portraitfit_${z}`, 560, 1000, P2);
    // tiles close-up with pieces
    let T = `<div style="position:absolute;inset:0;background:#888"></div>` + board(z, 20, 20, 100);
    await shot(`tiles_${z}`, 640, 540, T);
  }
  // particle sheet on light and dark backgrounds, at 32 and 96 px
  const parts = fs.readdirSync(path.join(A, 'particles')).filter(n => n.endsWith('.svg'));
  let ps = '<div style="position:absolute;left:0;top:0;width:100%;height:50%;background:#9fcbe6"></div><div style="position:absolute;left:0;top:50%;width:100%;height:50%;background:#2a2452"></div>';
  parts.forEach((n, i) => { ps += img('particles/' + n, 10 + i * 100, 10, 96, 96) + img('particles/' + n, 40 + i * 100, 120, 32, 32) + img('particles/' + n, 10 + i * 100, 170, 96, 96) + img('particles/' + n, 40 + i * 100, 280, 32, 32); });
  await shot('particles', 100 * parts.length + 20, 330, ps);
  await browser.close();
  console.log('wrote', OUT);
})();
