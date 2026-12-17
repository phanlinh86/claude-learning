// Contact sheet for artist-B oasis-animal stickers (Mimo's Oasis Tower).
//   docs/art/animals_sheet.png : the 8 stickers at 60 px and 128 px on the sand rug, noon sky, sunset peach and starry night,
//                                60 px stickers printed on a sandstone-block cream panel swatch (as on a block), a grey-scale row
//                                (silhouette / colour-blind check) and a 2x (256 px) row. The PNG is palette-quantized (tools/png_small.py) to stay ≤ 400 KB.
// Usage: node tools/art_animals_sheet.js
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'game/assets/default/items');
const OUT = path.join(ROOT, 'docs/art');
const NAMES = ['camel', 'donkey', 'owl', 'goat', 'frog', 'duck', 'fox', 'tortoise'].map(n => 'animal_' + n);
const BGS = { sand: '#E8C9B0', sky: '#8CCBF0', sunset: '#FCE0A8', night: '#1E2A52' };

const uri = n => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(DIR, n + '.svg')).toString('base64');

function row(bg, size, names, cols, style) {
  return `<div style="background:${bg};display:grid;grid-template-columns:repeat(${cols},${size + 10}px);gap:6px;padding:10px">` +
    names.map(n => `<img src="${uri(n)}" width="${size}" height="${size}" style="${style || ''}">`).join('') + '</div>';
}
function blockRow(names) {
  return `<div style="background:#E8C9B0;display:flex;gap:10px;padding:10px">` + names.map(n =>
    `<div style="width:131px;height:84px;background:#EFD7A8;border:4px solid #A87A44;border-radius:16px;display:flex;align-items:center;justify-content:center"><div style="width:96px;height:66px;background:#FFF7E6;border-radius:12px;display:flex;align-items:center;justify-content:center">` +
    `<img src="${uri(n)}" width="60" height="60"></div></div>`).join('') + '</div>';
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1180, height: 400 } });
  let body = '';
  for (const c of Object.values(BGS)) body += row(c, 60, NAMES, 8) + row(c, 128, NAMES, 8);
  body += blockRow(NAMES);
  body += row('#FFFFFF', 60, NAMES, 8, 'filter:grayscale(1)');
  body += row(BGS.sand, 256, NAMES.slice(0, 4), 4) + row(BGS.night, 256, NAMES.slice(4), 4);
  await p.setContent(`<html><body style="margin:0;background:#fff">${body}</body></html>`);
  await p.waitForTimeout(300);
  await p.screenshot({ path: path.join(OUT, 'animals_sheet.png'), fullPage: true });
  require('child_process').execFileSync('python3', [path.join(__dirname, 'png_small.py'), path.join(OUT, 'animals_sheet.png')], { stdio: 'inherit' });
  console.log('wrote', path.join(OUT, 'animals_sheet.png'));
  await b.close();
})();
