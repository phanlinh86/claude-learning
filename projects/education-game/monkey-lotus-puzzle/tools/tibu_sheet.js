#!/usr/bin/env node
// Tibu's Lotus Pond Puzzle — contact sheets for character artist A's SVGs.
// Run from the game folder root:  python3 tools/art_tibu.py && node tools/tibu_sheet.js
//   → docs/art/tibu_sheet.png    (every Tibu frame at in-game size 230 px on light cream / jungle green / dark night)
//     docs/art/tibu_3x.png       (every Tibu frame at 3× in-game size, light cream)
//     docs/art/tibu_scarf.png    (winter: the scarf placed from tibu_hand.json on every frame, + the scarf alone)
//     docs/art/tibu_frog.png     (tree frog + hop frame at in-game size and 3× on the three backgrounds)
//     docs/art/tibu_icon.png     (icon at 512 / 180 / 60)
//     docs/art/tibu_bbox.json    (measured opaque bounding box of every Tibu frame, viewBox px; also merged into tibu_hand.json)
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const CH = path.join(ROOT, 'game', 'assets', 'default', 'characters');
const OUT = path.join(ROOT, 'docs', 'art');
const POSES = ['idle', 'blink', 'talk', 'happy', 'cheer', 'think', 'oops', 'wave', 'point', 'ooh', 'full_wave'];
const BG = {
  light: 'linear-gradient(#F6F1E2,#E9E3CF)',
  jungle: 'linear-gradient(#8FBF95,#5F8F6A)',
  dark: 'linear-gradient(#22343A,#3C5450)',
};
const uri = f => 'data:image/svg+xml;base64,' + fs.readFileSync(f).toString('base64');

function row(bg, items, pad = 14) {
  return `<div style="display:flex;align-items:flex-end;gap:${pad}px;padding:${pad}px;background:${bg}">` +
    items.map(([src, w, h]) => `<img src="${src}" style="width:${w}px;height:${h}px;display:block;outline:1px dashed rgba(0,0,0,.12)">`).join('') +
    '</div>';
}

async function shot(page, html, file) {
  await page.setContent(`<html><body style="margin:0;display:inline-block">${html}</body></html>`);
  await page.waitForTimeout(150);
  const el = await page.$('body');
  await el.screenshot({ path: path.join(OUT, file) });
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 3000, height: 1200 } });
  const tibu = POSES.map(p => uri(path.join(CH, `tibu_${p}.svg`)));

  // in-game: Tibu h ≈ 230 → the 300 box is drawn at 230 px
  await shot(page, Object.values(BG).map(bg => row(bg, tibu.map(s => [s, 230, 230]), 6)).join(''), 'tibu_sheet.png');
  await shot(page, [0, 1, 2].map(r => row(r === 1 ? BG.jungle : BG.light, tibu.slice(r * 4, r * 4 + 4).map(s => [s, 690, 690]))).join(''), 'tibu_3x.png');

  // winter preview: scarf placed as tibu_hand.json says (anchor (100,50) → (x,y), width w, rot deg), in front of Tibu
  const hand = JSON.parse(fs.readFileSync(path.join(OUT, 'tibu_hand.json'), 'utf8'));
  const sc = uri(path.join(CH, 'scarf.svg'));
  const cell = (p, S) => {
    const u = hand[p].scarf, k = S / 300, cw = u.w * k, ch = cw * 120 / 200;
    return `<div style="position:relative;width:${S}px;height:${S}px">` +
      `<img src="${uri(path.join(CH, `tibu_${p}.svg`))}" style="position:absolute;left:0;top:0;width:${S}px;height:${S}px">` +
      `<img src="${sc}" style="position:absolute;left:${u.x * k - cw / 2}px;top:${u.y * k - ch * 50 / 120}px;width:${cw}px;height:${ch}px;` +
      `transform-origin:${cw / 2}px ${ch * 50 / 120}px;transform:rotate(${u.rot}deg)"></div>`;
  };
  const cells = S => POSES.map(p => cell(p, S)).join('');
  await shot(page, `<div style="display:flex;gap:6px;padding:10px;background:linear-gradient(#DDE6E6,#B9C9C6)">${cells(230)}</div>` +
    `<div style="display:flex;flex-wrap:wrap;width:2200px;gap:10px;padding:10px;background:${BG.light}">${POSES.slice(0, 6).map(p => cell(p, 360)).join('')}</div>` +
    row(BG.light, [[sc, 400, 240], [sc, 112, 67]]), 'tibu_scarf.png');

  const pg = ['chick', 'chick_flap'].map(n => uri(path.join(CH, n + '.svg')));
  const html = Object.values(BG).map(bg => row(bg, [...pg.map(s => [s, 96, 96 * 140 / 160]), ...pg.map(s => [s, 480, 420])])).join('');
  await shot(page, html, 'tibu_frog.png');

  const icon = uri(path.join(ROOT, 'game', 'assets', 'default', 'icon.svg'));
  await shot(page, row('#FFFFFF', [[icon, 512, 512], [icon, 180, 180], [icon, 60, 60]]), 'tibu_icon.png');

  // measured opaque bounding boxes (alpha > 8) in viewBox px
  const bbox = await page.evaluate(async (srcs) => {
    const out = [];
    for (const src of srcs) {
      const img = new Image(); img.src = src; await img.decode();
      const c = document.createElement('canvas'); c.width = 300; c.height = 300;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0, 300, 300);
      const d = x.getImageData(0, 0, 300, 300).data;
      let x0 = 300, y0 = 300, x1 = -1, y1 = -1;
      for (let y = 0; y < 300; y++) for (let i = 0; i < 300; i++) if (d[(y * 300 + i) * 4 + 3] > 8) {
        if (i < x0) x0 = i; if (i > x1) x1 = i; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      out.push({ x0, y0, x1: x1 + 1, y1: y1 + 1 });
    }
    return out;
  }, tibu);
  const res = {}; POSES.forEach((p, i) => { res[p] = bbox[i]; });
  fs.writeFileSync(path.join(OUT, 'tibu_bbox.json'), JSON.stringify(res, null, 1) + '\n');
  POSES.forEach(p => { if (hand[p]) hand[p].bbox = [res[p].x0, res[p].y0, res[p].x1, res[p].y1]; });
  fs.writeFileSync(path.join(OUT, 'tibu_hand.json'), JSON.stringify(hand, null, 1) + '\n');
  console.log(res);
  await b.close();
})();
