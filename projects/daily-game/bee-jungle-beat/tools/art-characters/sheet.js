#!/usr/bin/env node
// Contact sheet for the character art (DESIGN §4.1): every asset at in-game size and 4x,
// on light and dark backgrounds; the 4 Zuzu frames with both wings composed at the hinge
// (66,40) and anchor markers; the 2 Bongo frames side by side (seat line y150, toss hand 132,30);
// a readability row of coin + Zuzu on the four floor walls and on the drum.
// Output: docs/art/characters_sheet.png and docs/art/characters_zoom.png
// Usage: node tools/art-characters/sheet.js
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');
const A = path.join(ROOT, 'game/assets/default');
const OUT = path.join(ROOT, 'docs/art/characters_sheet.png');
const ZOOM = path.join(ROOT, 'docs/art/characters_zoom.png');
const uri = (n) => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n)).toString('base64');

const ITEMS = [ // name, drawn w, drawn h (DESIGN §4.1)
  ['zuzu_idle.svg', 84, 84], ['zuzu_tap.svg', 84, 84], ['zuzu_happy.svg', 84, 84], ['zuzu_sleepy.svg', 84, 84], ['zuzu_wing.svg', 45, 34],
  ['bongo_idle.svg', 128, 128], ['bongo_toss.svg', 128, 128],
  ['coin.svg', 34, 34], ['coin_sun.svg', 40, 40], ['pad.svg', 120, 72], ['pad_glow.svg', 120, 72],
  ['jar.svg', 40, 40], ['grav_floaty.svg', 30, 30], ['grav_normal.svg', 30, 30], ['grav_heavy.svg', 30, 30],
  ['tap_chip.svg', 52, 52], ['icon.svg', 32, 32],
];
const BG = { light: '#f3e6cf', dark: '#262a55' };
const WALLS = { roots: '#8a5a3a', vines: '#b9b48a', rain: '#56677a', moon: '#2c2e5e' };
const dot = (x, y, c) => `<div style="position:absolute;left:${x - 3.5}px;top:${y - 3.5}px;width:7px;height:7px;background:${c};border-radius:50%;outline:1px solid #000"></div>`;
const hline = (y, w, c) => `<div style="position:absolute;left:0;top:${y}px;width:${w}px;height:1px;background:${c}"></div>`;
const img = (n, x, y, w, h, extra = '') => `<img src="${uri(n)}" style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;${extra}">`;

// Zuzu (viewBox 120 -> s px) with back wing (darker, rotated) behind and front wing over the body, hinged at (66,40)
function zuzu(frame, s, marks, flap = 0) {
  const k = s / 120, wW = 64 * k, wH = 48 * k;
  const hx = 66 * k, hy = 40 * k;
  const wing = (deg, dark) => img('zuzu_wing.svg', hx - 8 * k, hy - 40 * k, wW, wH,
    `transform-origin:${8 * k}px ${40 * k}px;transform:rotate(${deg}deg);${dark ? 'filter:brightness(0.75)' : ''}`);
  let h = `<div style="position:relative;display:inline-block;margin:4px;width:${s}px;height:${s}px">`;
  h += wing(-18 + flap, true) + img('zuzu_' + frame + '.svg', 0, 0, s, s) + wing(8 + flap, false);
  if (marks) {
    h += dot(60 * k, 64 * k, '#0f0') + dot(hx, hy, '#f0f');
    const tips = { idle: [14, 70], tap: [18, 98], happy: [14, 44], sleepy: [26, 113] };
    h += dot(tips[frame][0] * k, tips[frame][1] * k, '#0ff');
  }
  return h + `</div>`;
}
function bongo(frame, s, marks) {
  const k = s / 160;
  let h = `<div style="position:relative;display:inline-block;margin:4px;width:${s}px;height:${s}px">`;
  h += `<div style="position:absolute;left:0;top:${150 * k}px;width:${200 * k}px;height:${10 * k}px;background:#7a4f2c;border-radius:4px"></div>`;
  h += img('bongo_' + frame + '.svg', 0, 0, s, s);
  if (marks) {
    h += hline(150 * k, s, '#e0f') + dot(78 * k, 92 * k, '#0f0');
    if (frame === 'toss') h += dot(132 * k, 30 * k, '#0ff');
  }
  return h + `</div>`;
}
const title = (t) => `<div style="font:bold 14px sans-serif;margin:10px 0 4px">${t}</div>`;

function panel(bg) {
  let h = `<div style="background:${BG[bg]};padding:10px;color:${bg === 'dark' ? '#fff' : '#333'}">`;
  h += title(`${bg} - in-game size`) + `<div style="display:flex;flex-wrap:wrap;align-items:flex-end;gap:14px">`;
  for (const [n, w, hh] of ITEMS) h += `<div style="text-align:center;font:10px sans-serif"><img src="${uri(n)}" width="${w}" height="${hh}"><br>${n.replace('.svg', '')}</div>`;
  h += `</div>`;
  h += title('Zuzu + wings 1x and 2.5x (green = body centre 60,64, magenta = wing hinge 66,40, cyan = stick tip) | Bongo 1x and 1.6x (magenta = seat line y150, cyan = toss hand 132,30)');
  h += `<div style="display:flex;align-items:flex-end;flex-wrap:wrap">`;
  for (const fr of ['idle', 'tap', 'happy', 'sleepy']) h += zuzu(fr, 84, false);
  for (const fr of ['idle', 'toss']) h += bongo(fr, 128, false);
  h += `</div><div style="display:flex;align-items:flex-end;flex-wrap:wrap">`;
  for (const fr of ['idle', 'tap', 'happy', 'sleepy']) h += zuzu(fr, 210, true);
  for (const fr of ['idle', 'toss']) h += bongo(fr, 205, true);
  h += `</div>` + title('4x (icon at 1x 256)') + `<div style="display:flex;flex-wrap:wrap;align-items:flex-end;gap:10px">`;
  for (const [n, w, hh] of ITEMS) {
    if (/^(zuzu_(idle|tap|happy|sleepy)|bongo)/.test(n)) continue;
    const s = n === 'icon.svg' ? 8 : (w > 100 ? 2.5 : 4);
    h += `<img src="${uri(n)}" width="${w * s}" height="${hh * s}">`;
  }
  return h + `</div></div>`;
}
function readRow() {
  let h = `<div style="padding:10px;background:#fff">` + title('readability: Zuzu + coin + sun coin on the 4 floor walls, and a coin landing on the drum') + `<div style="display:flex">`;
  for (const [k, b] of Object.entries(WALLS)) {
    h += `<div style="background:${b};padding:8px;display:flex;gap:6px;align-items:center">${zuzu('idle', 84, false)}<img src="${uri('coin.svg')}" width="34"><img src="${uri('coin_sun.svg')}" width="40"></div>`;
  }
  h += `<div style="background:${WALLS.roots};position:relative;width:150px;height:110px">` +
    img('pad_glow.svg', 15, 30, 120, 72) + img('pad.svg', 15, 30, 120, 72) + img('coin.svg', 58, 34, 34, 34) + `</div>`;
  return h + `</div></div>`;
}

(async () => {
  const html = `<!doctype html><html><body style="margin:0;width:1500px">${panel('light')}${readRow()}${panel('dark')}</body></html>`;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1500, height: 800 } });
  await page.setContent(html);
  await page.waitForTimeout(300);
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  await page.screenshot({ path: OUT, fullPage: true });
  const z = `<!doctype html><body style="margin:0;background:${BG.light};width:1500px">` +
    ['idle', 'tap', 'happy', 'sleepy'].map((n) => zuzu(n, 360, false)).join('') + `<br>` +
    ['idle', 'toss'].map((n) => bongo(n, 400, false)).join('') +
    `<img src="${uri('pad.svg')}" width="400" height="240"><br><img src="${uri('icon.svg')}" width="256" height="256"><img src="${uri('icon.svg')}" width="32" height="32"> ` +
    `<img src="${uri('coin.svg')}" width="200"><img src="${uri('coin_sun.svg')}" width="200"><img src="${uri('jar.svg')}" width="160"><img src="${uri('tap_chip.svg')}" width="160">` +
    ['floaty', 'normal', 'heavy'].map((n) => `<img src="${uri('grav_' + n + '.svg')}" width="120">`).join('') + `</body>`;
  await page.setContent(z);
  await page.waitForTimeout(200);
  await page.screenshot({ path: ZOOM, fullPage: true });
  await browser.close();
  console.log('wrote', OUT, 'and', ZOOM);
})();
