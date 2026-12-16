// Contact sheet for Mango's Firefly Match characters / apples / emblem / icon.
// Usage: node tools/art-characters/sheet.js [outPng]
// Validates every SVG (XML parse + forbidden elements) and renders: in-game size and 4x on light (#fff7e6)
// and night (#1b2440) backgrounds, a strip of the 5 frog poses with the body-centre (60,62) crosshair,
// Lulu with her anchors, apples on the card face, a greyscale apple row, the emblem on the card back, the icon.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const DIR = path.join(__dirname, '../../game/assets/default');
const OUTPNG = process.argv[2] || path.join(__dirname, 'out/sheet.png');
const FR = ['frog_sit', 'frog_hop', 'frog_happy', 'frog_oops', 'frog_sleep'];
const LU = ['lulu_idle', 'lulu_eat', 'lulu_happy', 'lulu_sleep'];
const AP = ['heart', 'drop', 'square', 'star', 'diamond', 'hexagon', 'round', 'triangle', 'moon', 'clover', 'octagon', 'bolt'].map(k => 'apple_' + k);
const ALL = [...FR, ...LU, ...AP, 'card_emblem', 'icon'];
const LIGHT = '#fff7e6', DARK = '#1b2440';
const src = n => fs.readFileSync(`${DIR}/${n}.svg`, 'utf8');
const uri = n => 'data:image/svg+xml;base64,' + Buffer.from(src(n)).toString('base64');
const img = (n, w, h, st = '') => `<img src="${uri(n)}" width="${w}" height="${h || w}" style="${st}">`;
const row = (bg, html, label = '') => `<div class="p" style="background:${bg}"><span class="lab" style="color:${bg === DARK ? '#fff8' : '#0008'}">${label}</span>${html}</div>`;
const card = (inner, bg, w = 80, h = 96, ol = '#b98a55') =>
  `<span style="display:inline-flex;align-items:center;justify-content:center;width:${w}px;height:${h}px;background:${bg};border:3px solid ${ol};border-radius:12px;box-sizing:border-box">${inner}</span>`;
// a sprite with anchor crosshairs (anchors in viewBox units, scale k px/unit)
function anchored(n, vw, vh, k, anchors, st = '') {
  const marks = anchors.map(([x, y, c]) =>
    `<span style="position:absolute;left:${x * k - 8}px;top:${y * k}px;width:16px;height:1px;background:${c}"></span>` +
    `<span style="position:absolute;left:${x * k}px;top:${y * k - 8}px;width:1px;height:16px;background:${c}"></span>`).join('');
  return `<span style="position:relative;display:inline-block;width:${vw * k}px;height:${vh * k}px;outline:1px dashed #0003">${img(n, vw * k, vh * k, st)}${marks}</span>`;
}
const FS = [84, 77], LS = [128, 176];
function sheet() {
  let h = '';
  for (const bg of [LIGHT, DARK]) {
    h += row(bg, FR.map(n => img(n, ...FS)).join('') + LU.map(n => img(n, ...LS)).join('') +
      img('icon', 64) + img('icon', 128), 'in-game');
  }
  h += row(LIGHT, FR.map(n => anchored(n, 120, 110, 2, [[60, 62, '#f00'], [0, 100, '#00f'], [60, 100, '#00f']])).join(''), 'frog strip 2x');
  h += row(LIGHT, FR.map(n => img(n, 480, 440, 'outline:1px dashed #0003')).slice(0, 3).join(''), '4x');
  h += row(DARK, FR.map(n => img(n, 480, 440, 'outline:1px dashed #fff3')).slice(3).join(''), '4x dark');
  h += row(LIGHT, LU.map(n => anchored(n, 160, 220, 2, [[80, 25, '#f00'], [80, 220, '#00f']])).join(''), 'lulu 2x');
  h += row(DARK, LU.map(n => img(n, 320, 440)).join(''), 'lulu 2x dark');
  h += row('#e8d8c0', AP.map(n => card(img(n, 50), '#fffaf0', 62, 74)).join(''), 'apples 50px');
  h += row('#e8d8c0', `<div style="filter:grayscale(1);display:flex;gap:14px">${AP.map(n => card(img(n, 50), '#fffaf0', 62, 74)).join('')}</div>`, 'grey');
  h += row(DARK, AP.map(n => img(n, 64)).join(''), 'apples dark');
  h += row(LIGHT, AP.slice(0, 6).map(n => img(n, 220)).join(''), '4x apples');
  h += row(LIGHT, AP.slice(6).map(n => img(n, 220)).join(''), '');
  h += row('#e8d8c0', [card(img('card_emblem', 46), '#7a4fb5', 80, 96, '#3a2063'), card(img('card_emblem', 70), '#7a4fb5', 120, 140, '#3a2063'),
    img('card_emblem', 256, 256, 'background:#7a4fb5'), img('icon', 256)].join(''), 'emblem / icon');
  return h;
}
(async () => {
  fs.mkdirSync(path.dirname(OUTPNG), { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1600, height: 400 } });
  const bad = [];
  for (const n of ALL) {
    const s = src(n);
    if (/<(text|script|image|foreignObject|style|filter)\b|font|href=|https?:\/\/(?!www\.w3\.org\/2000\/svg)/i.test(s)) bad.push(n + ': forbidden');
    const err = await p.evaluate(t => { const d = new DOMParser().parseFromString(t, 'image/svg+xml'); const e = d.querySelector('parsererror'); return e ? e.textContent.slice(0, 200) : null; }, s);
    if (err) bad.push(n + ': ' + err);
  }
  console.log(bad.length ? bad.join('\n') : `all ${ALL.length} SVGs valid`);
  await p.setContent(`<html><body style="margin:0;background:#777"><style>.p{display:flex;flex-wrap:wrap;gap:14px;padding:10px;align-items:center}.lab{font:12px sans-serif;width:60px}</style>${sheet()}</body></html>`);
  await p.waitForTimeout(500);
  await p.screenshot({ path: OUTPNG, fullPage: true });
  // focused crops for review
  const crop = async (name, html, w, hgt) => {
    await p.setViewportSize({ width: w, height: hgt });
    await p.setContent(`<html><body style="margin:0;background:#777"><style>.p{display:flex;flex-wrap:wrap;gap:14px;padding:10px;align-items:center}.lab{font:12px sans-serif;width:60px}</style>${html}</body></html>`);
    await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(path.dirname(OUTPNG), name), fullPage: true });
  };
  await crop('frogs.png', row(LIGHT, FR.map(n => anchored(n, 120, 110, 2.6, [[60, 62, '#f00'], [60, 100, '#00f']])).join(''), 'frog') +
    row(DARK, FR.map(n => img(n, ...FS)).join('') + FR.map(n => img(n, ...FS)).join(''), 'dark'), 1700, 300);
  await crop('lulu.png', row(LIGHT, LU.map(n => anchored(n, 160, 220, 1.8, [[80, 25, '#f00'], [80, 220, '#00f']])).join(''), 'lulu') +
    row(DARK, LU.map(n => img(n, ...LS)).join(''), 'dark'), 1400, 400);
  await crop('apples.png', row('#e8d8c0', AP.map(n => card(img(n, 50), '#fffaf0', 62, 74)).join(''), 'card') +
    row('#e8d8c0', `<div style="filter:grayscale(1);display:flex;gap:14px">${AP.map(n => card(img(n, 50), '#fffaf0', 62, 74)).join('')}</div>`, 'grey') +
    row(LIGHT, AP.map(n => img(n, 120)).join(''), '') +
    row('#e8d8c0', [card(img('card_emblem', 46), '#7a4fb5', 80, 96, '#3a2063'), img('card_emblem', 192, 192, 'background:#7a4fb5'), img('icon', 64), img('icon', 192)].join(''), 'emblem'), 1100, 400);
  console.log(OUTPNG);
  await b.close();
})();
