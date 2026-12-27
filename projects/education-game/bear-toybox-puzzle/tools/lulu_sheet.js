#!/usr/bin/env node
// Lulu's Toy Box Puzzle — contact sheets for character artist A's SVGs.
// Run from the game folder root:  python3 tools/art_lulu.py && node tools/lulu_sheet.js
//   → docs/art/lulu_sheet.png    (every Lulu frame at in-game size 230 px on light cream wall / wood floor / night blue)
//     docs/art/lulu_3x.png       (every Lulu frame at 3× in-game size, cream wall)
//     docs/art/lulu_nightcap.png (night mood: the nightcap placed from lulu_hand.json on every frame, + the cap alone)
//     docs/art/lulu_mouse.png    (wind-up mouse + spin frame at in-game size and 3× on the three backgrounds)
//     docs/art/lulu_icon.png     (icon at 512 / 180 / 60)
//     docs/art/lulu_bbox.json    (measured opaque bounding box of every Lulu frame, viewBox px; also merged into lulu_hand.json)
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const CH = path.join(ROOT, 'game', 'assets', 'default', 'characters');
const OUT = path.join(ROOT, 'docs', 'art');
const POSES = ['idle', 'blink', 'talk', 'happy', 'cheer', 'think', 'oops', 'wave', 'point', 'ooh', 'full_wave'];
const BG = {
  cream: 'linear-gradient(#F6EBDC,#EEDFCB)',
  wood: 'linear-gradient(#E2BE8C,#C9A070)',
  night: 'linear-gradient(#26305E,#4B4E86)',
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
  const lulu = POSES.map(p => uri(path.join(CH, `lulu_${p}.svg`)));

  // in-game: Lulu h = 230 → the 300 box is drawn at 230 px
  await shot(page, Object.values(BG).map(bg => row(bg, lulu.map(s => [s, 230, 230]), 6)).join(''), 'lulu_sheet.png');
  await shot(page, [0, 1, 2].map(r => row(BG.cream, lulu.slice(r * 4, r * 4 + 4).map(s => [s, 690, 690]))).join(''), 'lulu_3x.png');

  // night preview: nightcap placed as lulu_hand.json says (band centre (100,150) → (x,y), width w, rot deg), in front of Lulu
  const hand = JSON.parse(fs.readFileSync(path.join(OUT, 'lulu_hand.json'), 'utf8'));
  const cap = uri(path.join(CH, 'nightcap.svg'));
  const cell = (p, S) => {
    const u = hand[p].nightcap, k = S / 300, cw = u.w * k, ch = cw * 180 / 200, top = 60 * k;
    return `<div style="position:relative;width:${S}px;height:${S + top}px">` +
      `<img src="${uri(path.join(CH, `lulu_${p}.svg`))}" style="position:absolute;left:0;top:${top}px;width:${S}px;height:${S}px">` +
      `<img src="${cap}" style="position:absolute;left:${u.x * k - cw / 2}px;top:${top + u.y * k - ch * 150 / 180}px;width:${cw}px;height:${ch}px;` +
      `transform-origin:${cw / 2}px ${ch * 150 / 180}px;transform:rotate(${u.rot}deg)"></div>`;
  };
  const cells = S => POSES.map(p => cell(p, S)).join('');
  await shot(page, `<div style="display:flex;gap:6px;padding:10px;background:${BG.night}">${cells(230)}</div>` +
    `<div style="display:flex;flex-wrap:wrap;width:2200px;gap:10px;padding:10px;background:${BG.cream}">${POSES.slice(0, 6).map(p => cell(p, 360)).join('')}</div>` +
    row(BG.cream, [[cap, 400, 360], [cap, 100, 90]]), 'lulu_nightcap.png');

  const pg = ['chick', 'chick_flap'].map(n => uri(path.join(CH, n + '.svg')));
  const html = Object.values(BG).map(bg => row(bg, [...pg.map(s => [s, 90 * 160 / 140, 90]), ...pg.map(s => [s, 480, 420])])).join('');
  await shot(page, html, 'lulu_mouse.png');

  const icon = uri(path.join(ROOT, 'game', 'assets', 'default', 'icon.svg'));
  await shot(page, row('#FFFFFF', [[icon, 512, 512], [icon, 180, 180], [icon, 60, 60]]), 'lulu_icon.png');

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
  }, lulu);
  const res = {}; POSES.forEach((p, i) => { res[p] = bbox[i]; });
  fs.writeFileSync(path.join(OUT, 'lulu_bbox.json'), JSON.stringify(res, null, 1) + '\n');
  POSES.forEach(p => { if (hand[p]) hand[p].bbox = [res[p].x0, res[p].y0, res[p].x1, res[p].y1]; });
  fs.writeFileSync(path.join(OUT, 'lulu_hand.json'), JSON.stringify(hand, null, 1) + '\n');
  console.log(res);
  await b.close();
})();
