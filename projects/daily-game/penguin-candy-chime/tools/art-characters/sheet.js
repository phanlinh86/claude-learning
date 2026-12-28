#!/usr/bin/env node
// Contact sheets for the character art of Bonbon's Candy Chime Tower (Playwright + Chromium).
// - characters_sheet_light.png / _dark.png: every asset at in-game size (unit = 100) and at 4x,
//   on the spring pastel (#ffe0ef) and on the winter dusk (#5a5f9e); anchor crosshairs on the in-game row
//   (green = Bonbon body centre 80,78 / Trill centre 48,80; magenta = hook 80,140 / flag base 12,124 / bell hook 24,0)
// - characters_frames.png: the 4 Bonbon frames side by side (light + dusk) + all 4 overlaid at 25 % (geometry check)
// - characters_scene.png: rail + Bonbon holding a block above a tower on the cake base, notes, golden note, Trill, flag, HUD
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
const BB = 1.55 * U, CW = 120, CH = 80, NOTE = 0.42 * U, GOLD = 0.55 * U;
const DUSK = '#5a5f9e', LIGHT = '#ffe0ef';
const PARTS = ['star', 'sparkle', 'puff', 'heart', 'spark', 'crumb', 'petal', 'bubble', 'leaf', 'snow', 'goldspark', 'notep'];
const ITEMS = [
  ...['idle', 'drop', 'happy', 'oops'].map((k) => [`bonbon_${k}.svg`, BB, BB]),
  ['rail.svg', 120, 16],
  ...[0, 1, 2, 3].map((i) => [`block_${i}.svg`, CW, CH]),
  ['bell.svg', 34, 45],
  ['note_0.svg', NOTE, NOTE], ['note_1.svg', NOTE, NOTE], ['note_glow.svg', 90, 90], ['gold_note.svg', GOLD, GOLD],
  ['base.svg', 240, 64], ['flag.svg', 60, 120], ['trill.svg', 90, 150], ['trill_wave.svg', 90, 150],
  ['heart.svg', 28, 28], ['heart_empty.svg', 28, 28], ['encore.svg', 37, 28], ['icon.svg', 32, 32],
  ...PARTS.map((p) => [`particles/${p}.svg`, 24, 24]),
];
const T = (t, c) => `<div style="font:bold 14px sans-serif;color:${c};margin:12px 0 6px">${t}</div>`;
const cross = (x, y, c) =>
  `<div style="position:absolute;left:${x - 7}px;top:${y - 0.5}px;width:14px;height:1px;background:${c}"></div>` +
  `<div style="position:absolute;left:${x - 0.5}px;top:${y - 7}px;width:1px;height:14px;background:${c}"></div>`;
const img = (n, x, y, w, h, extra = '') => `<img src="${uri(n)}" style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;${extra}">`;

function cell(n, w, h, fg, k = 1, marks = false) {
  w *= k; h *= k;
  let s = `<div style="text-align:center;font:10px sans-serif;color:${fg}"><div style="position:relative;width:${w}px;height:${h}px;outline:1px dashed rgba(128,128,160,.35)">`;
  if (n === 'rail.svg') s += img(n, 0, 0, w, h) + img(n, w, 0, w, h); // tiled twice to check the seam
  else s += img(n, 0, 0, w, h);
  if (marks && n.startsWith('bonbon')) s += cross((80 * w) / 160, (78 * h) / 160, '#0c0') + cross((80 * w) / 160, (140 * h) / 160, '#f0f');
  if (marks && n.startsWith('trill')) s += cross((48 * w) / 96, (80 * h) / 160, '#0c0') + cross((48 * w) / 96, (152 * h) / 160, '#f0f');
  if (marks && n === 'flag.svg') s += cross((12 * w) / 64, (124 * h) / 128, '#f0f');
  if (marks && n === 'bell.svg') s += cross((24 * w) / 48, 0, '#f0f');
  if (marks && n.startsWith('note_') && n !== 'note_glow.svg') s += cross((28 * w) / 64, (44 * h) / 64, '#0c0');
  return s + `</div>${k === 1 ? n.replace('.svg', '').replace('particles/', 'p/') : ''}</div>`;
}
function panel(bg) {
  const fg = bg === DUSK ? '#eee' : '#222';
  let h = `<div style="background:${bg};padding:14px;width:2560px">` + T('in-game size (unit = 100)', fg);
  h += `<div style="display:flex;flex-wrap:wrap;align-items:flex-end;gap:14px">`;
  for (const [n, w, hh] of ITEMS) h += cell(n, w, hh, fg, 1, true);
  h += `</div>` + T('4x', fg) + `<div style="display:flex;flex-wrap:wrap;align-items:flex-end;gap:10px">`;
  for (const [n, w, hh] of ITEMS) h += cell(n, w, hh, fg, n === 'icon.svg' ? 8 : n === 'base.svg' || n === 'rail.svg' ? 2 : 4, false);
  return h + `</div></div>`;
}
function frames() {
  const fr = ['idle', 'drop', 'happy', 'oops'];
  let h = `<div style="display:flex;gap:0;background:${LIGHT}">`;
  for (const bg of [LIGHT, DUSK]) for (const k of fr) {
    h += `<div style="position:relative;width:320px;height:320px;background:${bg}">` +
      `<div style="position:absolute;left:0;top:0;width:320px;height:10px;background:url(${uri('rail.svg')}) 0 0/120px 10px repeat-x"></div>` +
      `${img(`bonbon_${k}.svg`, 0, 0, 320, 320)}` +
      `<div style="position:absolute;left:0;top:${78 * 2}px;width:320px;height:1px;background:rgba(0,200,0,.35)"></div></div>`;
  }
  h += `<div style="position:relative;width:320px;height:320px;background:#fff">`;
  for (const k of fr) h += img(`bonbon_${k}.svg`, 0, 0, 320, 320, 'opacity:.25');
  return h + `</div></div>`;
}
function scene(dusk) {
  const W = 620, H = 900, cx = W / 2, groundY = H - 90;
  const sky = dusk ? `linear-gradient(${DUSK},#c7b8f0)` : 'linear-gradient(#bfe6ff,#ffe0ef)';
  let h = `<div style="position:relative;width:${W}px;height:${H}px;background:${sky};overflow:hidden">`;
  h += `<div style="position:absolute;left:0;top:${groundY}px;width:${W}px;height:${H - groundY}px;background:${dusk ? '#e8ecff' : '#a8e6a0'};border-top:3px solid ${dusk ? '#fff' : '#7fcf7a'}"></div>`;
  h += img('base.svg', cx - 120, groundY - 60, 240, 64);
  let top = groundY - 60 + 4;
  const offs = [0, 8, -6, 4];
  [0, 1, 2, 3].forEach((s, i) => {
    top -= CH;
    h += img(`block_${s}.svg`, cx - CW / 2 + offs[i], top, CW, CH);
    if (i === 1) h += img('bell.svg', cx + offs[i] + CW / 2 - 30, top + CH - 6, 34, 45);
  });
  h += img('flag.svg', cx - 230 - 12 * 60 / 64, groundY - 124 * 120 / 128, 60, 120);
  h += img('trill_wave.svg', cx + 150, top - 170, 90, 150);
  const k = BB / 160, jx = cx - 30, jy = 150;
  const railY = jy - 78 * k + 2 * k;
  h += `<div style="position:absolute;left:0;top:${railY - 2}px;width:${W}px;height:16px;background:url(${uri('rail.svg')}) 0 0/120px 16px repeat-x"></div>`;
  h += img('bonbon_drop.svg', jx - 80 * k, jy - 78 * k, BB, BB);
  const ey = jy - 78 * k + 140 * k;
  h += img('block_3.svg', jx - CW / 2, ey + 2, CW, CH);
  [[cx - 170, 400, 0], [cx + 70, 430, 1], [cx - 60, 470, 0]].forEach(([x, y, i]) => {
    h += img('note_glow.svg', x - 45, y - 45, 90, 90);
    h += img(`note_${i}.svg`, x - NOTE / 2, y - NOTE / 2, NOTE, NOTE);
  });
  h += img('gold_note.svg', cx + 160 - GOLD / 2, 360 - GOLD / 2, GOLD, GOLD);
  [0, 1, 2].forEach((i) => { h += img(i < 2 ? 'heart.svg' : 'heart_empty.svg', 14 + i * 32, 14, 28, 28); });
  h += img('encore.svg', 120, 14, 37, 28);
  h += img('icon.svg', W - 74, 10, 60, 60);
  PARTS.forEach((p, i) => { h += img(`particles/${p}.svg`, 20 + i * 30, 60, 22, 22); });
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
  await shot(panel(DUSK), 'characters_sheet_dark.png');
  await shot(frames(), 'characters_frames.png');
  await shot(`<div style="display:flex">${scene(false)}${scene(true)}</div>`, 'characters_scene.png');
  await browser.close();
})();
