#!/usr/bin/env node
// Lala's Little Digger — contact sheets for character artist A's SVGs.
// Run from the game folder root:  python3 tools/art_lala.py && node tools/lala_sheet.js
//   → docs/art/lala_sheet.png   (every Lala frame at in-game size ~170 px tall on light / lakeshore sand / night)
//     docs/art/lala_3x.png      (every Lala frame at 3x in-game size on the three backgrounds)
//     docs/art/lala_extras.png  (chipmunk, robin at in-game size and 3x on the three backgrounds)
//     docs/art/lala_icon.png    (icon at 512 / 180 / 60)
// Prints the measured opaque bounding box of every Lala frame (viewBox px).
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const CH = path.join(ROOT, 'game', 'assets', 'default', 'characters');
const OUT = path.join(ROOT, 'docs', 'art');
const POSES = ['idle', 'blink', 'talk', 'happy', 'cheer', 'think', 'oops', 'wave', 'point', 'dig', 'full_wave', 'jump', 'dive'];
const BG = {
  light: 'linear-gradient(#CFE3F0,#F6E9DA)',
  sand: '#E9D8B4',
  night: 'linear-gradient(#17204A,#33447A)',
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
  const page = await b.newPage({ viewport: { width: 3400, height: 1200 } });
  const fr = POSES.map(p => uri(path.join(CH, `lala_${p}.svg`)));

  // in-game: Lala ≈ 170 px tall → the 300 box drawn at 200 px (she fills ~85 % of it)
  await shot(page, Object.values(BG).map(bg => row(bg, fr.map(s => [s, 200, 200]), 6)).join(''), 'lala_sheet.png');
  const bgs = Object.values(BG);
  // 3x: 13 frames over the three backgrounds (5 / 4 / 4), 600 px each
  const split = [[0, 5], [5, 9], [9, 13]];
  await shot(page, split.map(([a, z], r) => row(bgs[r], fr.slice(a, z).map(s => [s, 600, 600]))).join(''), 'lala_3x.png');

  const ex = [['chipmunk', 160, 140], ['chipmunk_happy', 160, 140], ['robin', 200, 140], ['robin_flap', 200, 140]]
    .map(([n, w, h]) => [uri(path.join(CH, n + '.svg')), w, h]);
  const k1 = 110 / 140, k3 = 3 * 110 / 140;
  let html = bgs.map(bg => row(bg, ex.map(([s, w, h]) => [s, w * k1, h * k1]))).join('');
  html += bgs.map(bg => row(bg, ex.map(([s, w, h]) => [s, w * k3, h * k3]))).join('');
  await shot(page, html, 'lala_extras.png');

  const icon = uri(path.join(ROOT, 'game', 'assets', 'default', 'icon.svg'));
  await shot(page, row('#FFFFFF', [[icon, 512, 512], [icon, 180, 180], [icon, 60, 60]]), 'lala_icon.png');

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
      out.push([x0, y0, x1 + 1, y1 + 1]);
    }
    return out;
  }, fr);
  POSES.forEach((p, i) => console.log(p.padEnd(10), JSON.stringify(bbox[i])));
  await b.close();
})();
