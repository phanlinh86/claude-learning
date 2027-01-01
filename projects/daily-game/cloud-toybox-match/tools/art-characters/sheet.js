// Contact sheet for Nimbi's Toybox Tunes characters / notes / emblem / icon.
// Usage: node tools/art-characters/sheet.js [outPng]
// Validates every SVG (XML parse + forbidden elements) and renders: in-game size and 4x on light cream (#fff0dc)
// and sky-blue (#4f8fe0) backgrounds, a strip of the 5 Nimbi poses with the body-centre (60,62) crosshair,
// Tinka with her anchors (lid mouth (80,47), bottom-centre (80,180)), notes on the card face, a greyscale
// note row, the emblem on the card back, the icon. Focused crops: nimbi.png, tinka.png, notes.png.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const DIR = path.join(__dirname, '../../game/assets/default');
const OUTPNG = process.argv[2] || path.join(__dirname, 'out/sheet.png');
const NB = ['nimbi_sit', 'nimbi_hop', 'nimbi_happy', 'nimbi_oops', 'nimbi_sleep'];
const TK = ['tinka_idle', 'tinka_eat', 'tinka_happy', 'tinka_sleep'];
const NT = ['heart', 'drop', 'square', 'star', 'diamond', 'hexagon', 'round', 'triangle', 'moon', 'clover', 'octagon', 'bolt'].map(k => 'note_' + k);
const ALL = [...NB, ...TK, ...NT, 'card_emblem', 'icon'];
const LIGHT = '#fff0dc', SKY = '#4f8fe0';
const src = n => fs.readFileSync(`${DIR}/${n}.svg`, 'utf8');
const uri = n => 'data:image/svg+xml;base64,' + Buffer.from(src(n)).toString('base64');
const img = (n, w, h, st = '') => `<img src="${uri(n)}" width="${w}" height="${h || w}" style="${st}">`;
const row = (bg, html, label = '') => `<div class="p" style="background:${bg}"><span class="lab" style="color:${bg === SKY ? '#fffc' : '#0008'}">${label}</span>${html}</div>`;
// card face (fill #fffaf0, inner #fff0dc, outline #b98a55) and back (#4f8fe0 / bevel #3c74c4 / outline #1f4488)
const face = (inner, w = 80, h = 96) =>
  `<span style="display:inline-flex;align-items:center;justify-content:center;width:${w}px;height:${h}px;background:#fffaf0;border:3px solid #b98a55;border-radius:12px;box-sizing:border-box;box-shadow:inset 0 0 0 5px #fff0dc">${inner}</span>`;
const back = (inner, w = 80, h = 96) =>
  `<span style="display:inline-flex;align-items:center;justify-content:center;width:${w}px;height:${h}px;background:#4f8fe0;border:3px solid #1f4488;border-radius:12px;box-sizing:border-box;box-shadow:inset 0 -6px 0 #3c74c4">${inner}</span>`;
function anchored(n, vw, vh, k, anchors, st = '') {
  const marks = anchors.map(([x, y, c]) =>
    `<span style="position:absolute;left:${x * k - 8}px;top:${y * k}px;width:16px;height:1px;background:${c}"></span>` +
    `<span style="position:absolute;left:${x * k}px;top:${y * k - 8}px;width:1px;height:16px;background:${c}"></span>`).join('');
  return `<span style="position:relative;display:inline-block;width:${vw * k}px;height:${vh * k}px;outline:1px dashed #0003">${img(n, vw * k, vh * k, st)}${marks}</span>`;
}
const NS = [84, 77], TS = [128, 144];
const grey = html => `<div style="filter:grayscale(1);display:flex;gap:14px">${html}</div>`;
function sheet() {
  let h = '';
  for (const bg of [LIGHT, SKY]) {
    h += row(bg, NB.map(n => img(n, ...NS)).join('') + TK.map(n => img(n, ...TS)).join('') +
      img('icon', 64) + img('icon', 128), 'in-game');
  }
  h += row(LIGHT, NB.map(n => anchored(n, 120, 110, 2, [[60, 62, '#f00'], [60, 100, '#00f']])).join(''), 'nimbi 2x');
  h += row(LIGHT, NB.slice(0, 3).map(n => img(n, 480, 440, 'outline:1px dashed #0003')).join(''), 'nimbi 4x');
  h += row(SKY, NB.slice(3).map(n => img(n, 480, 440, 'outline:1px dashed #fff3')).join(''), '4x sky');
  h += row(LIGHT, TK.map(n => anchored(n, 160, 180, 2, [[80, 47, '#f00'], [80, 180, '#00f']])).join(''), 'tinka 2x');
  h += row(SKY, TK.map(n => img(n, 320, 360)).join(''), 'tinka sky');
  h += row(LIGHT, TK.map(n => img(n, 640, 720)).slice(0, 2).join(''), 'tinka 4x');
  h += row('#e8d8c0', NT.map(n => face(img(n, 60), 72, 86)).join(''), 'notes 60px');
  h += row('#e8d8c0', grey(NT.map(n => face(img(n, 60), 72, 86)).join('')), 'grey');
  h += row(SKY, NT.map(n => img(n, 64)).join(''), 'notes sky');
  h += row(LIGHT, NT.slice(0, 6).map(n => img(n, 288)).join(''), 'notes 4x');
  h += row(LIGHT, NT.slice(6).map(n => img(n, 288)).join(''), '');
  h += row('#e8d8c0', [back(img('card_emblem', 46)), back(img('card_emblem', 70), 120, 140),
    img('card_emblem', 256, 256, 'background:#4f8fe0'), img('icon', 256)].join(''), 'emblem / icon');
  return h;
}
const STYLE = '<style>.p{display:flex;flex-wrap:wrap;gap:14px;padding:10px;align-items:center}.lab{font:12px sans-serif;width:60px}</style>';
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
  await p.setContent(`<html><body style="margin:0;background:#777">${STYLE}${sheet()}</body></html>`);
  await p.waitForTimeout(500);
  await p.screenshot({ path: OUTPNG, fullPage: true });
  const crop = async (name, html, w, hgt) => {
    await p.setViewportSize({ width: w, height: hgt });
    await p.setContent(`<html><body style="margin:0;background:#777">${STYLE}${html}</body></html>`);
    await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(path.dirname(OUTPNG), name), fullPage: true });
  };
  await crop('nimbi.png', row(LIGHT, NB.map(n => anchored(n, 120, 110, 2.6, [[60, 62, '#f00'], [60, 100, '#00f']])).join(''), 'nimbi') +
    row(LIGHT, NB.map(n => img(n, ...NS)).join(''), 'cream') + row(SKY, NB.map(n => img(n, ...NS)).join(''), 'sky'), 1700, 300);
  await crop('tinka.png', row(LIGHT, TK.map(n => anchored(n, 160, 180, 1.8, [[80, 47, '#f00'], [80, 180, '#00f']])).join(''), 'tinka') +
    row(SKY, TK.map(n => img(n, ...TS)).join(''), 'sky'), 1300, 400);
  await crop('notes.png', row('#e8d8c0', NT.map(n => face(img(n, 60), 72, 86)).join(''), 'card') +
    row('#e8d8c0', grey(NT.map(n => face(img(n, 60), 72, 86)).join('')), 'grey') +
    row(LIGHT, NT.map(n => img(n, 120)).join(''), '') +
    row('#e8d8c0', [back(img('card_emblem', 46)), img('card_emblem', 192, 192, 'background:#4f8fe0'), img('icon', 64), img('icon', 192)].join(''), 'emblem'), 1200, 400);
  console.log(OUTPNG);
  await b.close();
})();
