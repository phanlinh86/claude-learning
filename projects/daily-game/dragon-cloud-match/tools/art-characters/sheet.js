// Contact sheet for Sora's Sky Nest characters / eggs / emblem / shield / icon.
// Usage: node tools/art-characters/sheet.js [outPng]
// Validates every SVG (XML parse + forbidden elements) and renders in-game size, 4x, light/dark,
// the wing-flap strip, eggs on the card face, emblem on the card back, and a greyscale egg row.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const DIR = path.join(__dirname, '../../game/assets/default');
const OUTPNG = process.argv[2] || path.join(__dirname, 'out/sheet.png');
const DR = ['dragon_0', 'dragon_1', 'dragon_happy', 'dragon_oops', 'dragon_sleep'];
const PU = ['puffle_idle', 'puffle_eat', 'puffle_happy', 'puffle_sleep'];
const EG = ['heart', 'drop', 'square', 'star', 'diamond', 'hexagon', 'round', 'triangle', 'moon', 'clover', 'octagon', 'bolt'].map(k => 'egg_' + k);
const ALL = [...DR, ...PU, ...EG, 'card_emblem', 'shield', 'icon'];
const src = n => fs.readFileSync(`${DIR}/${n}.svg`, 'utf8');
const uri = n => 'data:image/svg+xml;base64,' + Buffer.from(src(n)).toString('base64');
const img = (n, w, h, st = '') => `<img src="${uri(n)}" width="${w}" height="${h || w}" style="${st}">`;
const row = (bg, html, label = '') => `<div class="p" style="background:${bg}"><span class="lab" style="color:${bg < '#8' ? '#fff8' : '#0008'}">${label}</span>${html}</div>`;
const card = (inner, bg, w = 80, h = 96, ol = '#b98a55') =>
  `<span style="display:inline-flex;align-items:center;justify-content:center;width:${w}px;height:${h}px;background:${bg};border:3px solid ${ol};border-radius:12px">${inner}</span>`;
const DS = [84, 77], PS = [128, 176];
function sheet() {
  let h = '';
  for (const [bg, lab] of [['#cfe6ff', 'sky'], ['#2b2f55', 'dark']]) {
    h += row(bg, DR.map(n => img(n, ...DS)).join('') + PU.map(n => img(n, ...PS)).join('') +
      img('shield', 104) + `<span style="position:relative;display:inline-block;width:104px;height:104px">` +
      img('dragon_0', ...DS, 'position:absolute;left:10px;top:12px') + img('shield', 104, 104, 'position:absolute;left:0;top:0') + '</span>' +
      img('icon', 64) + img('icon', 128), 'in-game ' + lab);
  }
  h += row('#cfe6ff', [0, 1, 0, 1, 0, 1, 0, 1].map(i => img('dragon_' + i, ...DS)).join(''), 'flap');
  h += row('#cfe6ff', DR.map(n => img(n, 336, 308, 'outline:1px dashed #0003')).join(''), '4x');
  h += row('#2b2f55', DR.slice(0, 3).map(n => img(n, 336, 308, 'outline:1px dashed #fff3')).join(''), '4x dark');
  h += row('#cfe6ff', PU.map(n => img(n, 256, 352, 'outline:1px dashed #0003')).join('') + img('shield', 300), '2x');
  h += row('#e8d8c0', EG.map(n => card(img(n, 64), '#fffaf0')).join(''), 'eggs on card');
  h += row('#e8d8c0', `<div style="filter:grayscale(1);display:flex;gap:14px">${EG.map(n => card(img(n, 64), '#fffaf0')).join('')}</div>`, 'grey');
  h += row('#2b2f55', EG.map(n => img(n, 64)).join(''), 'eggs dark');
  h += row('#cfe6ff', EG.slice(0, 6).map(n => img(n, 220)).join(''), '4x eggs');
  h += row('#cfe6ff', EG.slice(6).map(n => img(n, 220)).join(''), '');
  h += row('#e8d8c0', [card(img('card_emblem', 44), '#5a63c8', 80, 96, '#2e3478'), card(img('card_emblem', 66), '#5a63c8', 120, 140, '#2e3478'),
    img('card_emblem', 256, 256, 'background:#5a63c8'), img('icon', 256)].join(''), 'emblem / icon');
  return h;
}
(async () => {
  fs.mkdirSync(path.dirname(OUTPNG), { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1500, height: 400 } });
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
  console.log(OUTPNG);
  await b.close();
})();
