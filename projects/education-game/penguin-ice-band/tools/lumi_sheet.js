#!/usr/bin/env node
// Lumi's Ice Band — contact sheets for character artist A's SVGs.
// Run from the game folder root:  python3 tools/art_lumi.py && node tools/lumi_sheet.js
//   → docs/art/lumi_sheet.png     (every Lumi frame at in-game size (300 box at 230 px ≈ 195 px tall penguin) on light snow / sea blue / grey rain)
//     docs/art/lumi_3x.png        (every Lumi frame at 3× in-game size on snow, sea and rain)
//     docs/art/lumi_surprise.png  (seal, seal_clap, puffin, puffin_sing at in-game size and 3× on the 3 backgrounds)
//     docs/art/lumi_icon.png      (icon at 512 / 180 / 60)
//     docs/art/lumi_bbox.json     (measured opaque bounding box of every file, viewBox px; Lumi boxes merged into lumi_hand.json)
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const CH = path.join(ROOT, 'game', 'assets', 'default', 'characters');
const OUT = path.join(ROOT, 'docs', 'art');
const POSES = ['idle', 'blink', 'talk', 'happy', 'cheer', 'think', 'oops', 'wave', 'point', 'dance', 'beat', 'full_wave'];
const OTHERS = [['seal', 160, 120], ['seal_clap', 160, 120], ['puffin', 120, 100], ['puffin_sing', 120, 100]];
const BG = {
  snow: 'linear-gradient(#E6F7FF,#F4FAFF 60%,#DCE9F4)',
  sea: 'linear-gradient(#7CC0E4,#4E97C8)',
  rain: 'linear-gradient(#8C9DB4,#C9D4E2)',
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
  const lumi = POSES.map(p => uri(path.join(CH, `lumi_${p}.svg`)));

  // in-game: Lumi h = 230 → the 300 box is drawn at 230 px
  await shot(page, Object.values(BG).map(bg => row(bg, lumi.map(s => [s, 230, 230]), 6)).join(''), 'lumi_sheet.png');
  const bgs = Object.values(BG);
  await shot(page, [0, 1, 2].map(r => row(bgs[r], lumi.slice(r * 4, r * 4 + 4).map(s => [s, 690, 690]))).join(''), 'lumi_3x.png');

  const oth = OTHERS.map(([n, w, h]) => [uri(path.join(CH, n + '.svg')), w, h]);
  // in-game: seal ≈ 136 px wide box, puffin ≈ 90 px wide box
  const small = oth.map(([s, w, h]) => [s, w * (h === 120 ? 0.8 : 0.7), h * (h === 120 ? 0.8 : 0.7)]);
  const big = oth.map(([s, w, h]) => [s, w * 3, h * 3]);
  await shot(page, Object.values(BG).map(bg => row(bg, [...small, ...big])).join(''), 'lumi_surprise.png');

  const icon = uri(path.join(ROOT, 'game', 'assets', 'default', 'icon.svg'));
  await shot(page, row('#FFFFFF', [[icon, 512, 512], [icon, 180, 180], [icon, 60, 60]]) + row('#1C2338', [[icon, 180, 180], [icon, 60, 60]]), 'lumi_icon.png');

  // measured opaque bounding boxes (alpha > 8) in viewBox px
  const files = [...POSES.map(p => ['lumi_' + p, 300, 300]), ...OTHERS];
  const bbox = await page.evaluate(async (list) => {
    const out = [];
    for (const [src, W, H] of list) {
      const img = new Image(); img.src = src; await img.decode();
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0, W, H);
      const d = x.getImageData(0, 0, W, H).data;
      let x0 = W, y0 = H, x1 = -1, y1 = -1;
      for (let y = 0; y < H; y++) for (let i = 0; i < W; i++) if (d[(y * W + i) * 4 + 3] > 8) {
        if (i < x0) x0 = i; if (i > x1) x1 = i; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      out.push({ x0, y0, x1: x1 + 1, y1: y1 + 1 });
    }
    return out;
  }, files.map(([n, w, h]) => [uri(path.join(CH, n + '.svg')), w, h]));
  const res = {}; files.forEach(([n], i) => { res[n] = bbox[i]; });
  fs.writeFileSync(path.join(OUT, 'lumi_bbox.json'), JSON.stringify(res, null, 1) + '\n');
  const hf = path.join(OUT, 'lumi_hand.json');
  if (fs.existsSync(hf)) {   // merge the measured boxes into the hand table
    const h = JSON.parse(fs.readFileSync(hf, 'utf8'));
    POSES.forEach(p => { const r = res['lumi_' + p]; if (h[p]) h[p].bbox = [r.x0, r.y0, r.x1, r.y1]; });
    fs.writeFileSync(hf, JSON.stringify(h, null, 1) + '\n');
  }
  console.log(JSON.stringify(res));
  await b.close();
})();
