// Contact sheet for the character sprites.  usage: node tools/art-characters/sheet.js
// Writes tools/art-characters/out/characters_sheet.png and docs/art/characters_sheet.png
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const SRC = path.join(ROOT, 'game', 'assets', 'default');
const OUT = path.join(__dirname, 'out');
const DOC = path.join(ROOT, 'docs', 'art');

// name, drawn width, drawn height
const SPRITES = [
  ['frog_sit', 120, 120], ['frog_crouch', 120, 120], ['frog_jump', 120, 120],
  ['frog_fall', 120, 120], ['frog_splash', 120, 120], ['frog_sleep', 120, 120],
  ['note_eighth', 44, 44], ['note_beamed', 44, 44], ['note_quarter', 44, 44],
  ['heart_full', 40, 35], ['heart_empty', 40, 35], ['duck_0', 90, 80], ['duck_1', 90, 80],
  ['icon', 128, 128],
];
const BGS = [['light', '#F4F1E8'], ['green', '#6E9E5A'], ['dark', '#1E2C52']];
const POSES = SPRITES.slice(0, 6).map(s => s[0]);

const uri = n => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(SRC, n + '.svg')).toString('base64');

function html() {
  let rows = '';
  for (const [bn, bg] of BGS) {
    let cells = '';
    for (const [n, w, h] of SPRITES) {
      cells += `<div class="c"><img src="${uri(n)}" width="${w}" height="${h}"><br>` +
               `<img src="${uri(n)}" width="${w * (n === 'icon' ? 2 : 4)}" height="${h * (n === 'icon' ? 2 : 4)}"><div class="l">${n}</div></div>`;
    }
    rows += `<div class="row" style="background:${bg};color:${bn === 'dark' ? '#ddd' : '#333'}">${cells}</div>`;
  }
  // pose strip with feet line y 112 and body centre (60,72), at 2x
  let strip = '';
  for (const n of POSES) {
    strip += `<div class="p"><img src="${uri(n)}" width="240" height="240">
      <div class="fl"></div><div class="vc"></div><div class="bc"></div><div class="l">${n}</div></div>`;
  }
  return `<html><head><style>
    body{margin:0;font:12px sans-serif;background:#fff;width:1500px}
    .row{display:flex;flex-wrap:wrap;align-items:flex-end;padding:10px;gap:14px}
    .c{text-align:center}.l{font-size:11px}
    .strip{display:flex;gap:6px;padding:10px;background:#BFD8E8}
    .p{position:relative;width:240px;height:256px;background:#DDEBF3;outline:1px solid #9bb}
    .fl{position:absolute;left:0;right:0;top:224px;height:0;border-top:2px solid #E0245E}
    .vc{position:absolute;top:0;height:240px;left:120px;width:0;border-left:1px dashed #E0245E}
    .bc{position:absolute;left:112px;top:136px;width:12px;height:12px;border:2px solid #2244CC;border-radius:50%;transform:translate(-0px,0)}
    .p .l{position:absolute;bottom:0;left:4px}
  </style></head><body><div class="strip">${strip}</div>${rows}</body></html>`;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  fs.mkdirSync(DOC, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.setContent(html());
  await page.waitForTimeout(200);
  const file = path.join(OUT, 'characters_sheet.png');
  await page.screenshot({ path: file, fullPage: true });
  fs.copyFileSync(file, path.join(DOC, 'characters_sheet.png'));
  // a smaller pose-only crop for quick checks
  const strip = await page.$('.strip');
  await strip.screenshot({ path: path.join(OUT, 'poses.png') });
  await browser.close();
  console.log('wrote', file);
})();
