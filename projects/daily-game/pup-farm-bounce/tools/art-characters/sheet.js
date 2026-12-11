#!/usr/bin/env node
// Contact sheet for the character art of Cogsy's Firefly Farm (art QA).
// - chars_ingame.png: every asset at in-game size (60 px per u; Cogsy at 4.2 u = 252 px and 2.1 u = 126 px,
//   ball 36 px, firefly 42 px, lantern 48 px) on the 4 biome skies, plus an in-world mock-up
// - chars_4x.png:     the same assets at 4x, on golden and night
// - chars_pup.png:    the 6 Cogsy frames (2x) with the bounce line (art y = 14, x 6…234), face centre
//   (120,60) and bottom y 96 marked, then all frames overlaid at 30 % to prove nothing jumps
// Usage: node tools/art-characters/sheet.js  → tests/out/art/chars_{ingame,4x,pup}.png
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');
const A = path.join(ROOT, 'game/assets/default');
const OUT = path.join(ROOT, 'tests/out/art');
const uri = (n) => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n)).toString('base64');
const U = 60; // px per world unit
const pupW = (w) => w * U * 240 / 228; // viewBox width when the 228-px mat = w u
const FRAMES = ['idle', 'left', 'right', 'cheer', 'oops', 'lantern'];
const ITEMS = (big) => [ // file, drawn w, drawn h (px at 60 px/u)
  ...FRAMES.map((f) => [`pup_${f}.svg`, pupW(big ? 4.2 : 2.1), pupW(big ? 4.2 : 2.1) * 100 / 240]),
  ['ball.svg', 0.6 * U, 0.6 * U],
  ...[0, 1, 2].flatMap((i) => [[`firefly_${i}.svg`, 0.7 * U, 0.7 * U], [`firefly_${i}b.svg`, 0.7 * U, 0.7 * U]]),
  ['lantern.svg', 0.8 * U, 0.8 * U], ['heart.svg', 30, 30], ['heart_empty.svg', 30, 30], ['firefly_hud.svg', 30, 30],
  ['gravity_hud.svg', 30, 30], ['particles/sparkle.svg', 20, 20], ['particles/puff.svg', 27, 27], ['icon.svg', 32, 32], ['icon.svg', 64, 64],
];
const BG = { golden: '#f6d58e', sunset: '#f2a8a0', dusk: '#5b4a86', night: '#1c2550' };
const txt = (bg) => (bg === 'golden' || bg === 'sunset' ? '#223' : '#dde');
const H = (s, c) => `<div style="font:bold 14px sans-serif;margin:12px 0 6px;color:${c}">${s}</div>`;
const tile = (n, w, h, c) => `<div style="text-align:center;font:10px sans-serif;color:${c}"><img src="${uri(n)}" width="${w}" height="${h}" style="display:block;margin:auto"><span>${n.replace('.svg', '').replace('particles/', '')}</span></div>`;

function grid(bg, k, big) {
  const c = txt(bg);
  let h = `<div style="background:${BG[bg]};padding:8px 14px">` + H(`${bg} — ${k === 1 ? 'in-game size' : k + 'x'}${k === 1 ? (big ? ' (Cogsy 4.2 u)' : ' (Cogsy 2.1 u)') : ''}`, c);
  h += `<div style="display:flex;flex-wrap:wrap;align-items:flex-end;gap:${12 * k}px">`;
  for (const [n, w, hh] of ITEMS(big)) h += tile(n, w * k, hh * k, c);
  return h + `</div></div>`;
}
// world y = 0 at the ground; bounce line at y = 1.35 u; Cogsy w = 4.2 u
function scene(bg) {
  const W = 960, Hh = 260, ground = 230, PW = pupW(4.2), PH = PW * 100 / 240, k = PW / 240;
  let h = `<div style="position:relative;width:${W}px;height:${Hh}px;overflow:hidden;background:${BG[bg]}">`;
  h += `<div style="position:absolute;left:0;top:${ground}px;width:100%;height:${Hh - ground}px;background:rgba(40,60,30,.55)"></div>`;
  const bounce = ground - 1.35 * U;
  const put = (x, fr) => `<img src="${uri('pup_' + fr + '.svg')}" style="position:absolute;left:${x - 120 * k}px;top:${bounce - 14 * k}px;width:${PW}px;height:${PH}px">`;
  h += put(170, 'idle') + put(480, 'lantern') + put(800, 'cheer');
  h += `<img src="${uri('ball.svg')}" style="position:absolute;left:${170 + 30 - 18}px;top:${bounce - 0.22 * U - 18}px;width:36px">`;
  h += `<img src="${uri('ball.svg')}" style="position:absolute;left:${480 - 40 - 18}px;top:${bounce - 0.22 * U - 18}px;width:36px">`;
  for (const [i, x, y] of [[0, 300, 30], [1, 620, 60], [2, 700, 10]]) h += `<img src="${uri('firefly_' + i + (x > 600 ? 'b' : '') + '.svg')}" style="position:absolute;left:${x}px;top:${y}px;width:42px">`;
  h += `<img src="${uri('lantern.svg')}" style="position:absolute;left:380px;top:20px;width:48px">`;
  return h + `</div>`;
}
function pupBox(fr, w, bg, overlayAll = false) {
  const k = w / 240, hh = 100 * k;
  let h = `<div style="position:relative;display:inline-block;width:${w}px;height:${hh}px;margin:6px;background:${bg};outline:1px dashed rgba(128,128,128,.5)">`;
  const list = overlayAll ? FRAMES : [fr];
  for (const f of list) h += `<img src="${uri('pup_' + f + '.svg')}" style="position:absolute;left:0;top:0;width:${w}px;height:${hh}px;${overlayAll ? 'opacity:.3' : ''}">`;
  h += `<div style="position:absolute;left:${6 * k}px;top:${14 * k - 0.5}px;width:${228 * k}px;height:1px;background:#f0f"></div>`;
  h += `<div style="position:absolute;left:${6 * k - 0.5}px;top:0;width:1px;height:100%;background:#f0f;opacity:.6"></div>`;
  h += `<div style="position:absolute;left:${234 * k - 0.5}px;top:0;width:1px;height:100%;background:#f0f;opacity:.6"></div>`;
  h += `<div style="position:absolute;left:0;top:${96 * k - 0.5}px;width:100%;height:1px;background:#0c0;opacity:.7"></div>`;
  h += `<div style="position:absolute;left:${120 * k - 6}px;top:${60 * k - 0.5}px;width:12px;height:1px;background:#0c0"></div>`;
  h += `<div style="position:absolute;left:${120 * k - 0.5}px;top:${60 * k - 6}px;width:1px;height:12px;background:#0c0"></div>`;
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
  for (const bg of Object.keys(BG)) g += grid(bg, 1, true) + grid(bg, 1, false);
  await shot(page, g, 1400, 'chars_ingame.png');
  let m = '';
  for (const bg of Object.keys(BG)) m += `<div style="background:#000;padding:4px">${scene(bg)}</div>`;
  await shot(page, m, 970, 'chars_scene.png');
  await shot(page, grid('golden', 4, false) + grid('night', 4, false), 1800, 'chars_4x.png');
  let w = `<div style="background:#5b4a86;padding:10px 14px">` + H('Cogsy frames at 2x — magenta: bounce line y=14, x 6…234; green: bottom y=96 + face centre (120,60)', '#dde');
  w += `<div>` + FRAMES.map((f, i) => pupBox(f, 480, i % 2 ? BG.golden : BG.night)).join('') + `</div>`;
  w += H('all 6 frames overlaid at 30 % (4x), on night and on golden', '#dde');
  w += `<div>` + pupBox(null, 960, BG.night, true) + pupBox(null, 960, BG.golden, true) + `</div></div>`;
  await shot(page, w, 1520, 'chars_pup.png');
  await browser.close();
})();
