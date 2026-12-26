#!/usr/bin/env node
// Contact sheet for the character art of Pip's Windy Treasure (art QA).
// - chars_ingame.png: every asset at in-game size (60 px per u: Pip ≈ 250×104, coins 42, ball 36,
//   compass 48, flag 96×64, Gusty 96×72, HUD 30) on sand, sky blue, sunset and night-blue
// - chars_scene.png:  an in-world mock-up (Pip on the boardwalk line, ball, coins, flag, Gusty) per background
// - chars_4x.png:     the same assets at 4x on sand and night-blue
// - chars_pip.png:    the 6 Pip frames (2x) with the bounce line (y 14, x 6…234), face centre (120,57)
//   and wheels bottom (y 98) marked, then all frames overlaid at 30 %, plus the coin flip strip
// Usage: node tools/art-characters/sheet.js  → tests/out/art-characters/chars_*.png
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');
const A = path.join(ROOT, 'game/assets/default');
const OUT = path.join(ROOT, 'tests/out/art-characters');
const uri = (n) => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n)).toString('base64');
const U = 60; // px per world unit
const pipW = (w) => w * U * 240 / 228; // viewBox width when the 228-px sail = w u
const FRAMES = ['idle', 'left', 'right', 'cheer', 'oops', 'compass'];
const FACE = [120, 57];
const ITEMS = () => [ // file, drawn w, drawn h (px at 60 px/u)
  ...FRAMES.map((f) => [`pip_${f}.svg`, pipW(3.95), pipW(3.95) * 100 / 240]),
  ['ball.svg', 0.6 * U, 0.6 * U],
  ...[0, 1, 2].flatMap((i) => [[`coin_${i}.svg`, 0.7 * U, 0.7 * U], [`coin_${i}b.svg`, 0.7 * U, 0.7 * U]]),
  ['compass.svg', 0.8 * U, 0.8 * U], ['flag_0.svg', 96, 64], ['flag_1.svg', 96, 64], ['flag_calm.svg', 96, 64],
  ['gusty_idle.svg', 96, 72], ['gusty_puff.svg', 96, 72],
  ['heart.svg', 30, 30], ['heart_empty.svg', 30, 30], ['coin_hud.svg', 30, 30], ['wind_hud.svg', 30, 30],
  ['particles/sparkle.svg', 20, 20], ['particles/puff.svg', 27, 27], ['icon.svg', 32, 32], ['icon.svg', 64, 64],
];
const BG = { sand: '#f3dca8', sky: '#8fd3f4', sunset: '#f2a88a', night: '#1b2a55' };
const txt = (bg) => (bg === 'night' ? '#dde' : '#223');
const H = (s, c) => `<div style="font:bold 14px sans-serif;margin:12px 0 6px;color:${c}">${s}</div>`;
const tile = (n, w, h, c) => `<div style="text-align:center;font:10px sans-serif;color:${c}"><img src="${uri(n)}" width="${w}" height="${h}" style="display:block;margin:auto"><span>${n.replace('.svg', '').replace('particles/', '')}</span></div>`;

function grid(bg, k) {
  const c = txt(bg);
  let h = `<div style="background:${BG[bg]};padding:8px 14px">` + H(`${bg} — ${k === 1 ? 'in-game size' : k + 'x'}`, c);
  h += `<div style="display:flex;flex-wrap:wrap;align-items:flex-end;gap:${12 * k}px">`;
  for (const [n, w, hh] of ITEMS()) h += tile(n, w * k, hh * k, c);
  return h + `</div></div>`;
}
// world y = 0 at the ground; bounce line at y = 1.35 u; Pip w = 3.95 u
function scene(bg) {
  const W = 960, Hh = 300, ground = 260, PW = pipW(3.95), PH = PW * 100 / 240, k = PW / 240;
  let h = `<div style="position:relative;width:${W}px;height:${Hh}px;overflow:hidden;background:${BG[bg]}">`;
  h += `<div style="position:absolute;left:0;top:${ground}px;width:100%;height:${Hh - ground}px;background:#a8754a"></div>`;
  const bounce = ground - 1.35 * U;
  const put = (x, fr) => `<img src="${uri('pip_' + fr + '.svg')}" style="position:absolute;left:${x - 120 * k}px;top:${bounce - 14 * k}px;width:${PW}px;height:${PH}px">`;
  h += put(170, 'idle') + put(480, 'compass') + put(800, 'cheer');
  h += `<img src="${uri('ball.svg')}" style="position:absolute;left:${170 + 30 - 18}px;top:${bounce - 0.22 * U - 18}px;width:36px">`;
  h += `<img src="${uri('ball.svg')}" style="position:absolute;left:${640}px;top:${60}px;width:36px">`;
  for (const [n, x, y] of [['coin_0', 300, 40], ['coin_1b', 360, 90], ['coin_2', 700, 30], ['coin_0b', 560, 110]]) h += `<img src="${uri(n + '.svg')}" style="position:absolute;left:${x}px;top:${y}px;width:42px">`;
  h += `<img src="${uri('compass.svg')}" style="position:absolute;left:420px;top:20px;width:48px">`;
  h += `<div style="position:absolute;left:14px;top:20px;width:5px;height:140px;background:#6b4229"></div>`;
  h += `<img src="${uri('flag_0.svg')}" style="position:absolute;left:${16.5 - 4}px;top:${30 - 8}px;width:96px">`;
  h += `<img src="${uri('gusty_puff.svg')}" style="position:absolute;left:150px;top:30px;width:96px">`;
  return h + `</div>`;
}
function pipBox(fr, w, bg, overlayAll = false) {
  const k = w / 240, hh = 100 * k;
  let h = `<div style="position:relative;display:inline-block;width:${w}px;height:${hh}px;margin:6px;background:${bg};outline:1px dashed rgba(128,128,128,.5)">`;
  const list = overlayAll ? FRAMES : [fr];
  for (const f of list) h += `<img src="${uri('pip_' + f + '.svg')}" style="position:absolute;left:0;top:0;width:${w}px;height:${hh}px;${overlayAll ? 'opacity:.3' : ''}">`;
  h += `<div style="position:absolute;left:${6 * k}px;top:${14 * k - 0.5}px;width:${228 * k}px;height:1px;background:#f0f"></div>`;
  h += `<div style="position:absolute;left:${6 * k - 0.5}px;top:0;width:1px;height:100%;background:#f0f;opacity:.6"></div>`;
  h += `<div style="position:absolute;left:${234 * k - 0.5}px;top:0;width:1px;height:100%;background:#f0f;opacity:.6"></div>`;
  h += `<div style="position:absolute;left:${70 * k - 0.5}px;top:0;width:1px;height:100%;background:#0cf;opacity:.5"></div>`;
  h += `<div style="position:absolute;left:${170 * k - 0.5}px;top:0;width:1px;height:100%;background:#0cf;opacity:.5"></div>`;
  h += `<div style="position:absolute;left:0;top:${98 * k - 0.5}px;width:100%;height:1px;background:#0c0;opacity:.7"></div>`;
  h += `<div style="position:absolute;left:${FACE[0] * k - 6}px;top:${FACE[1] * k - 0.5}px;width:12px;height:1px;background:#0c0"></div>`;
  h += `<div style="position:absolute;left:${FACE[0] * k - 0.5}px;top:${FACE[1] * k - 6}px;width:1px;height:12px;background:#0c0"></div>`;
  return h + `</div>`;
}
function flipStrip(bg) {
  let h = `<div style="background:${BG[bg]};padding:8px 14px;display:flex;gap:10px;align-items:center">`;
  for (const i of [0, 1, 2]) for (const s of ['', 'b', '', 'b']) h += `<img src="${uri(`coin_${i}${s}.svg`)}" width="64" height="64">`;
  h += `<span style="width:20px"></span>`;
  for (const n of ['flag_0', 'flag_1', 'flag_calm', 'gusty_idle', 'gusty_puff']) h += `<img src="${uri(n + '.svg')}" width="144">`;
  return h + `</div>`;
}

async function shot(page, html, width, file) {
  await page.setViewportSize({ width, height: 600 });
  await page.setContent(`<!doctype html><html><body style="margin:0;width:${width}px;background:#000">${html}</body></html>`);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, file), fullPage: true });
  console.log('wrote', path.relative(ROOT, path.join(OUT, file)));
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  let g = '';
  for (const bg of Object.keys(BG)) g += grid(bg, 1);
  await shot(page, g, 1400, 'chars_ingame.png');
  let m = '';
  for (const bg of Object.keys(BG)) m += `<div style="background:#000;padding:4px">${scene(bg)}</div>`;
  await shot(page, m, 970, 'chars_scene.png');
  await shot(page, grid('sand', 4) + grid('night', 4), 1800, 'chars_4x.png');
  let w = `<div style="background:#5b6a86;padding:10px 14px">` + H('Pip frames at 2x — magenta: bounce line y=14, x 6…234; cyan: x 70 / 170 (air outside); green: wheels bottom y=98 + face centre (120,57)', '#eef');
  w += `<div>` + FRAMES.map((f, i) => pipBox(f, 480, i % 2 ? BG.sand : BG.night)).join('') + `</div>`;
  w += H('all 6 frames overlaid at 30 % (4x), on night and on sand', '#eef');
  w += `<div>` + pipBox(null, 960, BG.night, true) + pipBox(null, 960, BG.sand, true) + `</div>`;
  w += H('coin flip strip (face/edge) + flag frames + Gusty', '#eef') + flipStrip('sky') + flipStrip('night') + `</div>`;
  await shot(page, w, 2000, 'chars_pip.png');
  await browser.close();
})();
