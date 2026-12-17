#!/usr/bin/env node
// Contact sheet for the character art of Pim's Leaf Factory (DESIGN §4.1):
// every sprite at in-game size and at 4x on light and dark backgrounds; Pim at the growth scales
// 1.0 / 1.15 / 1.3 / 1.45 with the flipper composited at the shoulder (hinge (8,10) of pim_flipper
// on (44,58) of pim) in rest / raised (-80deg) / bonk (+20deg), drawn as-is and mirrored about the
// hinge; a leaf rotation strip; a readability row (leaf on the pad and on the cool-grey walls).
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
  ['pim_idle.svg', 84, 84], ['pim_tap.svg', 84, 84], ['pim_happy.svg', 84, 84], ['pim_sleepy.svg', 84, 84], ['pim_flipper.svg', 45, 34],
  ['bolt_idle.svg', 150, 120], ['bolt_puff.svg', 150, 120],
  ['leaf.svg', 36, 36], ['leaf_gold.svg', 42, 42], ['pad.svg', 120, 72], ['pad_glow.svg', 120, 72],
  ['battery.svg', 30, 30], ['tod_dawn.svg', 30, 30], ['tod_noon.svg', 30, 30], ['tod_sunset.svg', 30, 30], ['tod_night.svg', 30, 30],
  ['size_badge.svg', 30, 30], ['tap_chip.svg', 52, 52], ['icon.svg', 32, 32],
];
const BG = { light: '#dfe6ee', dark: '#1d2540' };
const WALLS = { dawn: '#c9c2d6', noon: '#c3cfdc', sunset: '#d8c6bd', night: '#2a2f55' };
const dot = (x, y, c) => `<div style="position:absolute;left:${x - 3}px;top:${y - 3}px;width:6px;height:6px;background:${c};border-radius:50%;outline:1px solid #000"></div>`;
const img = (n, x, y, w, h, extra = '') => `<img src="${uri(n)}" style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;${extra}">`;
const title = (t) => `<div style="font:bold 14px sans-serif;margin:10px 0 4px">${t}</div>`;

// Pim at drawn size s (84 * scale), flipper rotation deg, mirror = flip the flipper about its hinge
function pim(frame, s, deg = 0, mirror = false, marks = false) {
  const k = s / 120; // px per Pim unit; the flipper uses the same unit scale (45/64 ≈ 84/120)
  const fw = 64 * k, fh = 48 * k, hx = 44 * k, hy = 58 * k;
  const sx = mirror ? -1 : 1;
  const flip = (d, back) => img('pim_flipper.svg', hx - 8 * k, hy - 10 * k, fw, fh,
    `transform-origin:${8 * k}px ${10 * k}px;transform:scaleX(${sx}) rotate(${d}deg);${back ? 'filter:brightness(0.7)' : ''}`);
  let h = `<div style="position:relative;display:inline-block;margin:2px;width:${s}px;height:${s}px">`;
  h += `<div style="position:absolute;left:${hx + (mirror ? -6 : 10) * k}px;top:0">${''}</div>`;
  h += `<div style="position:absolute;left:${(mirror ? -4 : 14) * k}px;top:${-2 * k}px;width:${s}px;height:${s}px">` + flip(deg * 0.6 - 10, true) + `</div>`;
  h += img('pim_' + frame + '.svg', 0, 0, s, s) + flip(deg, false);
  if (marks) h += dot(60 * k, 66 * k, '#0f0') + dot(hx, hy, '#f0f') + `<div style="position:absolute;left:0;top:${114 * k}px;width:${s}px;height:1px;background:#e0f"></div>`;
  return h + `</div>`;
}
function bolt(frame, w, marks) {
  const k = w / 200;
  let h = `<div style="position:relative;display:inline-block;margin:4px;width:${w}px;height:${160 * k}px">` + img('bolt_' + frame + '.svg', 0, 0, w, 160 * k);
  if (marks) h += dot(100 * k, 152 * k, '#0ff') + `<div style="position:absolute;left:0;top:${14 * k}px;width:${w}px;height:1px;background:#e0f"></div>`;
  return h + `</div>`;
}
function padMarks(w) {
  const k = w / 160;
  return `<div style="position:relative;display:inline-block;margin:4px;width:${w}px;height:${96 * k}px">` + img('pad.svg', 0, 0, w, 96 * k) +
    `<div style="position:absolute;left:${14 * k}px;top:${10 * k}px;width:${132 * k}px;height:${36 * k}px;border:1px dashed #f0f;border-radius:50%;box-sizing:border-box"></div>` +
    dot(80 * k, 28 * k, '#f0f') + `</div>`;
}

function panel(bg) {
  let h = `<div style="background:${BG[bg]};padding:10px;color:${bg === 'dark' ? '#fff' : '#333'}">`;
  h += title(`${bg} - in-game size`) + `<div style="display:flex;flex-wrap:wrap;align-items:flex-end;gap:14px">`;
  for (const [n, w, hh] of ITEMS) h += `<div style="text-align:center;font:10px sans-serif"><img src="${uri(n)}" width="${w}" height="${hh}"><br>${n.replace('.svg', '')}</div>`;
  h += `</div>`;
  h += title('Pim at scale 1.0 / 1.15 / 1.3 / 1.45 (feet aligned) with flipper rest 0 / raised -80 / bonk +20 - top: as drawn, bottom: mirrored about hinge');
  for (const mirror of [false, true]) {
    h += `<div style="display:flex;align-items:flex-end;flex-wrap:wrap;gap:6px;border-bottom:2px solid #8898aa">`;
    for (const [sc, deg, fr] of [[1, 0, 'idle'], [1, -80, 'tap'], [1, 20, 'happy'], [1.15, 0, 'idle'], [1.15, 20, 'tap'], [1.3, -80, 'idle'], [1.3, 0, 'happy'], [1.45, 20, 'tap'], [1.45, 0, 'sleepy']]) {
      h += pim(fr, Math.round(84 * sc), deg, mirror);
    }
    h += `</div>`;
  }
  h += title('anchors 2.5x: green = body centre (60,66), magenta = shoulder (44,58) + feet line y114 | Bolt: cyan = chute mouth (100,152), line = mount y14 | pad top ellipse');
  h += `<div style="display:flex;align-items:flex-end;flex-wrap:wrap">`;
  for (const fr of ['idle', 'tap', 'happy', 'sleepy']) h += pim(fr, 210, 0, false, true);
  for (const fr of ['idle', 'puff']) h += bolt(fr, 300, true);
  h += padMarks(300) + `</div>`;
  h += title('leaf rotation strip (36 px and 72 px), gold leaf') + `<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">`;
  for (let a = -90; a <= 90; a += 30) h += `<img src="${uri('leaf.svg')}" width="36" style="transform:rotate(${a}deg)">`;
  for (let a = -90; a <= 90; a += 45) h += `<img src="${uri('leaf.svg')}" width="72" style="transform:rotate(${a}deg)">`;
  for (let a = -40; a <= 40; a += 40) h += `<img src="${uri('leaf_gold.svg')}" width="42" style="transform:rotate(${a}deg)">`;
  h += `</div>` + title('4x') + `<div style="display:flex;flex-wrap:wrap;align-items:flex-end;gap:10px">`;
  for (const [n, w, hh] of ITEMS) {
    if (/^(pim_(idle|tap|happy|sleepy)|bolt|icon)/.test(n)) continue;
    const s = w > 100 ? 2.5 : 4;
    h += `<img src="${uri(n)}" width="${w * s}" height="${hh * s}">`;
  }
  return h + `</div></div>`;
}
function readRow() {
  let h = `<div style="padding:10px;background:#fff">` + title('readability: Pim + leaves on the 4 shift walls; leaf landing on the pad (with glow)') + `<div style="display:flex">`;
  for (const [k, b] of Object.entries(WALLS)) {
    h += `<div style="background:${b};padding:8px;display:flex;gap:6px;align-items:flex-end">${pim('idle', 84, 0, true)}<img src="${uri('leaf.svg')}" width="36"><img src="${uri('leaf_gold.svg')}" width="42" style="transform:rotate(20deg)"></div>`;
  }
  for (const glow of [false, true]) {
    h += `<div style="background:${WALLS.noon};position:relative;width:150px;height:110px">` +
      (glow ? img('pad_glow.svg', 15, 30, 120, 72) : '') + img('pad.svg', 15, 30, 120, 72) + img('leaf.svg', 57, 30, 36, 36, 'transform:rotate(25deg)') + `</div>`;
  }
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
    ['idle', 'tap', 'happy', 'sleepy'].map((n) => pim(n, 340, 0, true)).join('') + `<br>` +
    ['idle', 'puff'].map((n) => bolt(n, 460, false)).join('') +
    `<img src="${uri('pad.svg')}" width="400" height="240"><br><img src="${uri('icon.svg')}" width="256" height="256"><img src="${uri('icon.svg')}" width="32" height="32"> ` +
    `<img src="${uri('leaf.svg')}" width="200"><img src="${uri('leaf_gold.svg')}" width="200"><img src="${uri('pim_flipper.svg')}" width="256"><img src="${uri('battery.svg')}" width="160"><img src="${uri('tap_chip.svg')}" width="160">` +
    ['tod_dawn', 'tod_noon', 'tod_sunset', 'tod_night', 'size_badge'].map((n) => `<img src="${uri(n + '.svg')}" width="120">`).join('') + `</body>`;
  await page.setContent(z);
  await page.waitForTimeout(200);
  await page.screenshot({ path: ZOOM, fullPage: true });
  await browser.close();
  console.log('wrote', OUT, 'and', ZOOM);
})();
