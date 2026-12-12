#!/usr/bin/env node
// Contact sheets for the character art of Tofu's Cupcake Skyline (Playwright + Chromium).
// - characters_sheet_light.png / _dark.png: every asset at in-game size (unit = 100) and at 4x,
//   on a light background and on the night blue (#1f2a5c); anchor crosshairs on the in-game row
//   (green = Tofu body centre 80,78 / Zib centre 48,80; magenta = hook 80,140 / flag base 12,124 / lantern hook)
// - characters_frames.png: the 4 Tofu frames side by side + all 4 overlaid at 50 % (geometry check)
// - characters_scene.png: base + 3 boxes (one with a bulb), Tofu above holding a box with the magnet beam,
//   cupcakes + magnet floating, Zib beside, flag, HUD hearts + cake (light and night)
// Usage: node tools/art-characters/sheet.js
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');
const A = path.join(ROOT, 'game/assets/default');
const OUTD = path.join(ROOT, 'docs/art');
const uri = (n) => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n)).toString('base64');

const U = 100;
const TOFU = 1.55 * U, CW = 120, CH = 80, CUP = 0.42 * U, MAG = 0.5 * U;
const NIGHT = '#1f2a5c', LIGHT = '#eeeaf8';
const ITEMS = [
  ...['idle', 'drop', 'happy', 'oops'].map((k) => [`tofu_${k}.svg`, TOFU, TOFU]),
  ['beam.svg', CW * 0.8, 120],
  ...[0, 1, 2, 3].map((i) => [`box_${i}.svg`, CW, CH]),
  ['lantern.svg', 34, 45],
  ['cupcake_0.svg', CUP, CUP], ['cupcake_1.svg', CUP, CUP], ['cupcake_glow.svg', 90, 90], ['magnet.svg', MAG, MAG],
  ['base.svg', 240, 64], ['flag.svg', 60, 120], ['zib.svg', 90, 150], ['zib_wave.svg', 90, 150],
  ['heart.svg', 28, 28], ['heart_empty.svg', 28, 28], ['cake.svg', 37, 28], ['icon.svg', 32, 32],
];
const T = (t, c) => `<div style="font:bold 14px sans-serif;color:${c};margin:12px 0 6px">${t}</div>`;
const cross = (x, y, c) =>
  `<div style="position:absolute;left:${x - 7}px;top:${y - 0.5}px;width:14px;height:1px;background:${c}"></div>` +
  `<div style="position:absolute;left:${x - 0.5}px;top:${y - 7}px;width:1px;height:14px;background:${c}"></div>`;
const img = (n, x, y, w, h, extra = '') => `<img src="${uri(n)}" style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;${extra}">`;

function cell(n, w, h, fg, k = 1, marks = false) {
  w *= k; h *= k;
  let s = `<div style="text-align:center;font:10px sans-serif;color:${fg}"><div style="position:relative;width:${w}px;height:${h}px;outline:1px dashed rgba(128,128,160,.35)">`;
  s += img(n, 0, 0, w, h);
  if (marks && n.startsWith('tofu')) s += cross((80 * w) / 160, (78 * h) / 160, '#0c0') + cross((80 * w) / 160, (140 * h) / 160, '#f0f');
  if (marks && n.startsWith('zib')) s += cross((48 * w) / 96, (80 * h) / 160, '#0c0') + cross((48 * w) / 96, (152 * h) / 160, '#f0f');
  if (marks && n === 'flag.svg') s += cross((12 * w) / 64, (124 * h) / 128, '#f0f');
  if (marks && n === 'lantern.svg') s += cross((24 * w) / 48, 0, '#f0f');
  return s + `</div>${k === 1 ? n.replace('.svg', '') : ''}</div>`;
}
function panel(bg) {
  const fg = bg === NIGHT ? '#ddd' : '#222';
  let h = `<div style="background:${bg};padding:14px;width:2560px">` + T('in-game size (unit = 100)', fg);
  h += `<div style="display:flex;flex-wrap:wrap;align-items:flex-end;gap:14px">`;
  for (const [n, w, hh] of ITEMS) h += cell(n, w, hh, fg, 1, true);
  h += `</div>` + T('4x', fg) + `<div style="display:flex;flex-wrap:wrap;align-items:flex-end;gap:10px">`;
  for (const [n, w, hh] of ITEMS) h += cell(n, w, hh, fg, n === 'icon.svg' ? 8 : 4, false);
  return h + `</div></div>`;
}
function frames() {
  const fr = ['idle', 'drop', 'happy', 'oops'];
  let h = `<div style="display:flex;gap:0;background:${LIGHT}">`;
  for (const bg of [LIGHT, NIGHT]) for (const k of fr) {
    h += `<div style="position:relative;width:320px;height:320px;background:${bg}">${img(`tofu_${k}.svg`, 0, 0, 320, 320)}` +
      `<div style="position:absolute;left:0;top:${78 * 2}px;width:320px;height:1px;background:rgba(0,200,0,.35)"></div></div>`;
  }
  h += `<div style="position:relative;width:320px;height:320px;background:#fff">`;
  for (const k of fr) h += img(`tofu_${k}.svg`, 0, 0, 320, 320, 'opacity:.25');
  return h + `</div></div>`;
}
function scene(night) {
  const W = 620, H = 900, cx = W / 2, groundY = H - 90;
  const sky = night ? `linear-gradient(#1c2350,${NIGHT} 55%,#3b4a8a)` : 'linear-gradient(#cfe4ff,#f2f6ff)';
  let h = `<div style="position:relative;width:${W}px;height:${H}px;background:${sky};overflow:hidden">`;
  if (night) for (let i = 0; i < 40; i++) {
    const x = (i * 137.5) % W, y = (i * 91.3) % (groundY - 40);
    if (Math.abs(x - cx) < 150) continue;
    h += `<div style="position:absolute;left:${x}px;top:${y}px;width:2px;height:2px;border-radius:1px;background:#cfd4ff;opacity:.6"></div>`;
  }
  h += `<div style="position:absolute;left:0;top:${groundY}px;width:${W}px;height:${H - groundY}px;background:${night ? '#2b3360' : '#9aa0c0'};border-top:3px solid ${night ? '#4a5590' : '#b8bcd8'}"></div>`;
  h += img('base.svg', cx - 120, groundY - 60, 240, 64);
  let top = groundY - 60 + 4;
  const offs = [0, 8, -6];
  [0, 1, 2].forEach((s, i) => {
    top -= CH;
    h += img(`box_${s}.svg`, cx - CW / 2 + offs[i], top, CW, CH);
    if (i === 1) h += img('lantern.svg', cx + offs[i] + CW / 2 - 30, top + CH - 6, 34, 45, night ? 'mix-blend-mode:screen' : '');
  });
  h += img('flag.svg', cx - 230 - 12 * 60 / 64, groundY - 124 * 120 / 128, 60, 120);
  h += img('zib_wave.svg', cx + 120, top - 170, 90, 150);
  // Tofu + beam + held box
  const jx = cx - 30, jy = 150, k = TOFU / 160;
  const ex = jx, ey = jy - 78 * k + 140 * k;
  const heldTop = ey + 2;
  h += img('beam.svg', ex - CW * 0.4, ey, CW * 0.8, 100, night ? 'mix-blend-mode:screen' : '');
  h += img('tofu_drop.svg', jx - 80 * k, jy - 78 * k, TOFU, TOFU);
  h += img('box_3.svg', ex - CW / 2, heldTop, CW, CH);
  [[cx - 170, 400, 0], [cx + 70, 430, 1], [cx - 60, 470, 0]].forEach(([x, y, i]) => {
    h += img('cupcake_glow.svg', x - 45, y - 45, 90, 90, night ? 'mix-blend-mode:screen' : '');
    h += img(`cupcake_${i}.svg`, x - CUP / 2, y - CUP * 34 / 64, CUP, CUP);
  });
  h += img('magnet.svg', cx + 150 - MAG / 2, 360 - MAG / 2, MAG, MAG);
  [0, 1, 2].forEach((i) => { h += img(i < 2 ? 'heart.svg' : 'heart_empty.svg', 14 + i * 32, 14, 28, 28); });
  h += img('cake.svg', 120, 14, 37, 28);
  h += img('icon.svg', W - 74, 10, 60, 60);
  return h + `</div>`;
}

(async () => {
  fs.mkdirSync(OUTD, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 2600, height: 800 } });
  const shot = async (html, name) => {
    await page.setContent(`<!doctype html><html><body style="margin:0;display:inline-block">${html}</body></html>`);
    await page.waitForTimeout(250);
    await (await page.$('body > div')).screenshot({ path: path.join(OUTD, name) });
    console.log('wrote docs/art/' + name);
  };
  await shot(panel(LIGHT), 'characters_sheet_light.png');
  await shot(panel(NIGHT), 'characters_sheet_dark.png');
  await shot(frames(), 'characters_frames.png');
  await shot(`<div style="display:flex">${scene(false)}${scene(true)}</div>`, 'characters_scene.png');
  await browser.close();
})();
