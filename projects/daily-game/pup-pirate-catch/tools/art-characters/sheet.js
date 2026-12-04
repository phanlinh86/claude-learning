// Contact sheets for Rivet's Treasure Catch characters/items (DESIGN §4.1).
// Usage: node sheet.js [assetDir] [outDir]
// Writes docs/art/characters_sheet.png (in-game size + composed Rivet/basket + anchors)
// and docs/art/characters_sheet_big.png (4x), on light sand, turquoise sea and dark violet.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const DIR = process.argv[2] || path.join(__dirname, '../../game/assets/default');
const OUTD = process.argv[3] || path.join(__dirname, '../../docs/art');
const uri = n => 'data:image/svg+xml;base64,' + fs.readFileSync(`${DIR}/${n}.svg`).toString('base64');
const FRAMES = ['idle', 'happy', 'dizzy', 'hop'].map(n => 'rivet_' + n);
const COINS = ['coin_silver', 'coin_copper', 'coin_green', 'coin_gold'];
const ITEMS = [...COINS, 'coconut', 'coconut_2', 'heart_full', 'heart_empty', 'chest', 'spring', 'pennant', 'xmark'];
// in-game drawn sizes
const SIZE = { rivet: [96, 80], basket: [64, 48], basket_front: [64, 48], coin_silver: [32, 32], coin_copper: [32, 32], coin_green: [32, 32],
  coin_gold: [44, 44], coconut: [46, 40], coconut_2: [46, 40], heart_full: [28, 28], heart_empty: [28, 28], chest: [46, 52], spring: [28, 28],
  pennant: [46, 34], xmark: [52, 26], ship: [180, 150], ship_fire: [180, 150], icon: [64, 64] };
const sz = n => SIZE[n] || SIZE[n.split('_')[0]];
const img = (n, s = 1, st = '') => { const [w, h] = sz(n); return `<img src="${uri(n)}" width="${w * s}" height="${h * s}" style="${st}">`; };
const BGS = [['sand', '#f3e2bd'], ['sea', '#3fc2c4'], ['violet', '#3b2a5e']];

// Rivet + basket composed like the game: body centre (x,y); body 96x80 with (60,58)*0.8 at (x,y);
// basket 64x48 with its rim (40,14)*0.8 at (x - 5, y - 46) (5 px toward the tail). item = optional item in the basket.
function combo(s = 1, frame = 'rivet_idle', item = 'coin_silver', hop = 0, marks = false) {
  const W = 130, H = 140, x = 68, y = 100 - hop;
  const sx = x - 48, sy = y - 46.4, rx = x - 5, ry = y - 46, bx = rx - 32, by = ry - 11.2;
  const im = (n, X, Y, w, h) => `<image href="${uri(n)}" x="${X}" y="${Y}" width="${w}" height="${h}"/>`;
  const [iw, ih] = item ? sz(item) : [0, 0];
  const m = marks ? `<circle cx="${x}" cy="${y}" r="2" fill="red"/><circle cx="${x}" cy="${y + 28.8 + hop * 0}" r="2" fill="orange"/><circle cx="${rx}" cy="${ry}" r="2" fill="blue"/>` : '';
  return `<svg width="${W * s}" height="${H * s}" viewBox="0 0 ${W} ${H}">
<ellipse cx="${x}" cy="${100 + 30}" rx="30" ry="4" fill="#0002"/>
${im(frame, sx, sy, 96, 80)}
${im('basket', bx, by, 64, 48)}
${item ? im(item, rx - iw / 2, ry - ih * 0.55, iw, ih) : ''}
${im('basket_front', bx, by, 64, 48)}${m}
</svg>`;
}
const row = (bg, html, extra = '') => `<div class="p" style="background:${bg};${extra}">${html}</div>`;
const small = ([, bg]) => row(bg, FRAMES.map(n => img(n)).join('') + img('basket') + img('basket_front') + ITEMS.map(n => img(n)).join('')
  + img('ship') + img('ship_fire')
  + `<img src="${uri('icon')}" width="32" height="32"><img src="${uri('icon')}" width="64" height="64">`);
const composedRow = ([, bg], s = 1) => row(bg, combo(s, 'rivet_idle', 'coin_silver') + combo(s, 'rivet_happy', 'coin_gold') + combo(s, 'rivet_dizzy', 'coconut') + combo(s, 'rivet_hop', 'coin_green', 18));
const dot = (x, y, c) => `<div style="position:absolute;left:${x - 4}px;top:${y - 4}px;width:8px;height:8px;border-radius:50%;background:${c};outline:1px solid #fff"></div>`;
// anchors at 3x: Rivet body centre (60,58) red, feet (60,94) orange, basket bottom (54,43) blue; ship waterline (120,160) red, muzzle (181,77) orange
const anchors = row('#f3e2bd', FRAMES.map(n => `<div style="position:relative"><img src="${uri(n)}" width="360" height="300" style="outline:1px dashed #0004">${dot(180, 174, 'red')}${dot(180, 282, 'orange')}${dot(162, 129, 'blue')}<div style="position:absolute;left:0;top:129px;width:360px;height:1px;background:#00fa"></div></div>`).join(''))
  + row('#3fc2c4', `<div style="position:relative"><img src="${uri('ship')}" width="480" height="400" style="outline:1px dashed #0004">${dot(240, 320, 'red')}${dot(362, 154, 'orange')}<div style="position:absolute;left:0;top:320px;width:480px;height:1px;background:#f00a"></div></div>`
    + `<div style="position:relative"><img src="${uri('ship_fire')}" width="480" height="400" style="outline:1px dashed #0004">${dot(362, 154, 'orange')}</div>`
    + `<div style="position:relative"><img src="${uri('basket')}" width="320" height="240" style="outline:1px dashed #0004">${dot(160, 56, 'blue')}<div style="position:absolute;left:0;top:224px;width:320px;height:1px;background:#00fa"></div></div>`);
const gray = row('#f3e2bd', [...COINS, 'coconut'].map(n => img(n, 2)).join('') + combo(1.5, 'rivet_idle', 'coin_copper'), 'filter:grayscale(1)');
const big = ([, bg]) => row(bg, FRAMES.map(n => img(n, 4)).join('')) + row(bg, img('basket', 4) + img('basket_front', 4) + COINS.map(n => img(n, 4)).join(''))
  + row(bg, ['coconut', 'coconut_2', 'heart_full', 'heart_empty', 'chest', 'spring', 'pennant', 'xmark'].map(n => img(n, 4)).join(''))
  + row(bg, img('ship', 2) + img('ship_fire', 2) + `<img src="${uri('icon')}" width="256" height="256">`);
const css = `<style>body{margin:0;background:#777}.p{display:flex;flex-wrap:wrap;gap:14px;padding:12px;align-items:center}</style>`;

async function shot(b, name, body, width = 1500) {
  const p = await b.newPage({ viewport: { width, height: 400 } });
  await p.setContent(`<html><body>${css}${body}</body></html>`);
  await p.waitForTimeout(400);
  const out = path.join(OUTD, name);
  await p.screenshot({ path: out, fullPage: true });
  await p.close();
  console.log(out);
}
(async () => {
  fs.mkdirSync(OUTD, { recursive: true });
  const b = await chromium.launch();
  await shot(b, 'characters_sheet.png', BGS.map(small).join('') + BGS.map(bg => composedRow(bg)).join('') + composedRow(BGS[1], 3) + anchors + gray);
  await shot(b, 'characters_sheet_big.png', BGS.map(big).join(''), 1700);
  await b.close();
})();
