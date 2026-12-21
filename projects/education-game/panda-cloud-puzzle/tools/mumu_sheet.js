#!/usr/bin/env node
// Mumu's Cloud Puzzle — contact sheets for character artist A's SVGs.
// Run from the game folder root:  python3 tools/art_mumu.py && node tools/mumu_sheet.js
//   → docs/art/mumu_sheet.png   (every Mumu frame at in-game size 230 px on light sky / cloud white / dark rain)
//     docs/art/mumu_3x.png      (every Mumu frame at 3× in-game size, light sky)
//     docs/art/mumu_umbrella.png (rain mood: the leaf umbrella placed from mumu_hand.json behind a few frames)
//     docs/art/mumu_chick.png   (chick + flap at in-game size and 3× on the three backgrounds)
//     docs/art/mumu_icon.png    (icon at 512 / 180 / 60)
//     docs/art/mumu_bbox.json   (measured opaque bounding box of every Mumu frame, viewBox px; also merged into mumu_hand.json)
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const CH = path.join(ROOT, 'game', 'assets', 'default', 'characters');
const OUT = path.join(ROOT, 'docs', 'art');
const POSES = ['idle', 'blink', 'talk', 'happy', 'cheer', 'think', 'oops', 'wave', 'point', 'ooh', 'full_wave'];
const BG = {
  sky: 'linear-gradient(#86CDF0,#E2F4FB)',
  cloud: 'linear-gradient(#FBF7F0,#E9E1EE)',
  dark: 'linear-gradient(#5E6B7C,#8FA3B8)',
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
  const mumu = POSES.map(p => uri(path.join(CH, `mumu_${p}.svg`)));

  // in-game: Mumu h = 230 → the 300 box is drawn at 230 px
  await shot(page, Object.values(BG).map(bg => row(bg, mumu.map(s => [s, 230, 230]), 6)).join(''), 'mumu_sheet.png');
  await shot(page, [0, 1, 2].map(r => row(BG.sky, mumu.slice(r * 4, r * 4 + 4).map(s => [s, 690, 690]))).join(''), 'mumu_3x.png');

  // rain preview: umbrella placed as mumu_hand.json says (stem bottom (120,196) → (x,y), scale, rot), behind Mumu
  const hand = JSON.parse(fs.readFileSync(path.join(OUT, 'mumu_hand.json'), 'utf8'));
  const um = uri(path.join(CH, 'leaf_umbrella.svg'));
  const K = 300 / 300 * 1.0;
  const cell = (p) => {
    const u = hand[p].umbrella, S = 300;   // cell is 300 css px tall for the 300 box, plus 120 headroom
    return `<div style="position:relative;width:${S}px;height:${S + 120}px">` +
      `<img src="${um}" style="position:absolute;left:${u.x - 120}px;top:${120 + u.y - 196}px;width:240px;height:200px;` +
      `transform-origin:120px 196px;transform:rotate(${u.rot}deg) scale(${u.scale})">` +
      `<img src="${uri(path.join(CH, `mumu_${p}.svg`))}" style="position:absolute;left:0;top:120px;width:${S}px;height:${S}px"></div>`;
  };
  const rp = ['idle', 'talk', 'happy', 'think', 'point', 'ooh'];
  await shot(page, `<div style="display:flex;gap:10px;padding:10px;background:${BG.dark}">${rp.map(cell).join('')}</div>` +
    row(BG.cloud, [[um, 240, 200], [um, 120, 100]]), 'mumu_umbrella.png');

  const pg = ['chick', 'chick_flap'].map(n => uri(path.join(CH, n + '.svg')));
  const html = Object.values(BG).map(bg => row(bg, [...pg.map(s => [s, 90 * 160 / 140, 90]), ...pg.map(s => [s, 480, 420])])).join('');
  await shot(page, html, 'mumu_chick.png');

  const icon = uri(path.join(ROOT, 'game', 'assets', 'default', 'icon.svg'));
  await shot(page, row('#FFFFFF', [[icon, 512, 512], [icon, 180, 180], [icon, 60, 60]]), 'mumu_icon.png');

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
  }, mumu);
  const res = {}; POSES.forEach((p, i) => { res[p] = bbox[i]; });
  fs.writeFileSync(path.join(OUT, 'mumu_bbox.json'), JSON.stringify(res, null, 1) + '\n');
  POSES.forEach(p => { if (hand[p]) hand[p].bbox = [res[p].x0, res[p].y0, res[p].x1, res[p].y1]; });
  fs.writeFileSync(path.join(OUT, 'mumu_hand.json'), JSON.stringify(hand, null, 1) + '\n');
  console.log(res);
  void K;
  await b.close();
})();
