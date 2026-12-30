// Contact sheet for artist-B animal-friend stickers (Kai's Pirate Island Hide & Seek).
//   docs/art/animals_sheet.png : row 1-2  the 16 stickers (plain + _wave) at 100 px on sunny sand #F6E3B4 and the rain-darkened
//                                          backdrop #7E8A97;
//                                row 3-4  the "ears" clue test: each plain sticker cropped to its TOP 40 % (box y 0..51)
//                                          at 2x (256 px wide) — all that peeks out of a hiding place — on sand and
//                                          rain; every animal must read as itself from ears + eyes alone.
// Usage: node tools/art_animals_sheet.js
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'game/assets/default/items');
const OUT = path.join(ROOT, 'docs/art');
const BASE = ['cat', 'dog', 'pig', 'mouse', 'frog', 'monkey', 'parrot', 'goat'];
const ALL = BASE.flatMap(n => ['animal_' + n, 'animal_' + n + '_wave']);
const BGS = ['#F6E3B4', '#7E8A97'];
const uri = n => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(DIR, n + '.svg')).toString('base64');

const full = bg => `<div style="background:${bg};display:flex;flex-wrap:wrap;gap:6px;padding:8px;width:1740px">` +
  ALL.map(n => `<img src="${uri(n)}" width="100" height="100">`).join('') + '</div>';
const S = 2, CROP = 0.4;
const crops = bg => `<div style="background:${bg};display:flex;gap:10px;padding:10px">` + BASE.map(n =>
  `<div style="width:${128 * S}px;height:${Math.round(128 * S * CROP)}px;overflow:hidden;position:relative;` +
  `border-bottom:3px solid rgba(200,60,60,.6)"><img src="${uri('animal_' + n)}" width="${128 * S}" height="${128 * S}" ` +
  `style="position:absolute;left:0;top:0"></div>`).join('') + '</div>';

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 2200, height: 400 } });
  await p.setContent(`<html><body style="margin:0;background:#fff;display:inline-block">${BGS.map(full).join('')}${BGS.map(crops).join('')}</body></html>`);
  await p.waitForTimeout(250);
  const box = await p.evaluate(() => { const r = document.body.getBoundingClientRect(); return { w: r.width, h: r.height }; });
  await p.setViewportSize({ width: Math.ceil(box.w), height: Math.ceil(box.h) });
  await p.screenshot({ path: path.join(OUT, 'animals_sheet.png'), fullPage: true });
  console.log('wrote', path.join(OUT, 'animals_sheet.png'));
  await b.close();
})();
