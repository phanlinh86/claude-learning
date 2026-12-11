#!/usr/bin/env node
// Bibi's Rain Trails — contact sheets for character artist A's SVGs.
// Run from the game folder root:  python3 tools/art_bibi.py && node tools/bibi_sheet.js
//   → docs/art/bibi_sheet.png  every Bibi frame at 210 px on light, grass-green and dark night backgrounds, then at 3×
//                              (630 px) on light with the feet anchor (red) and the wing tip from bibi_hand.json (blue)
//     docs/art/extras.png      butterfly ×2, mole in the molehill ×2 (in game sizes and 3×), icon at 180 px and 512 px
// Prints a JSON check: bbox of every frame and the body-region pixel difference vs idle (should be 0 except splash).
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const D = path.join(ROOT, 'game', 'assets', 'default');
const CH = path.join(D, 'characters');
const OUT = path.join(ROOT, 'docs', 'art');
const HAND = JSON.parse(fs.readFileSync(path.join(OUT, 'bibi_hand.json'), 'utf8'));
const FRAMES = ['idle', 'blink', 'talk', 'happy', 'cheer', 'think', 'oops', 'wave', 'point', 'splash', 'title'];
const BG = { light: 'linear-gradient(#DDEBF0,#FFF6E6)', grass: '#8DBE6A', dark: '#1F2A52' };
const uri = f => 'data:image/svg+xml;base64,' + fs.readFileSync(f).toString('base64');
const file = p => path.join(CH, p + '.svg');

function cross(x, y, k, col) {
  const s = 10;
  return `<div style="position:absolute;left:${x * k - s}px;top:${y * k - 1}px;width:${2 * s}px;height:2px;background:${col}"></div>` +
    `<div style="position:absolute;left:${x * k - 1}px;top:${y * k - s}px;width:2px;height:${2 * s}px;background:${col}"></div>`;
}
function cell(src, w, h, marks = '', inner = '') {
  return `<div style="position:relative;width:${w}px;height:${h}px;outline:1px dashed rgba(128,128,128,.25)">` +
    (inner || `<img src="${src}" style="width:${w}px;height:${h}px;display:block">`) + marks + '</div>';
}
function row(bg, cells, pad = 10) {
  return `<div style="display:flex;flex-wrap:wrap;align-items:flex-end;gap:${pad}px;padding:${pad}px;background:${bg}">${cells.join('')}</div>`;
}
async function shot(page, html, name, width) {
  await page.setContent(`<html><body style="margin:0;display:inline-block;width:${width}px">${html}</body></html>`);
  await page.waitForTimeout(300);
  await (await page.$('body')).screenshot({ path: path.join(OUT, name) });
}
// the mole peeking out of the molehill as render does: molehill (160×90, bottom (80,88)) at scale k; the mole
// (120×120, bottom (60,118)) stands in the opening and is clipped at the molehill top (y 30 in the molehill box)
function moleCell(k, happy, peek = 1) {
  const w = 160 * k, h = 150 * k, top = 60 * k;   // 60 px of room above the molehill
  const mh = uri(file('molehill')), mo = uri(file(happy ? 'mole_happy' : 'mole'));
  const moleBottom = top + 34 * k + (1 - peek) * 80 * k;
  const clipH = top + 34 * k;
  return `<div style="position:relative;width:${w}px;height:${h}px;outline:1px dashed rgba(128,128,128,.25)">` +
    `<div style="position:absolute;left:0;top:0;width:${w}px;height:${clipH}px;overflow:hidden">` +
    `<img src="${mo}" style="position:absolute;left:${20 * k}px;top:${moleBottom - 118 * k}px;width:${120 * k}px;height:${120 * k}px"></div>` +
    `<img src="${mh}" style="position:absolute;left:0;top:${top}px;width:${w}px;height:${90 * k}px"></div>`;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 2400, height: 1400 } });
  const srcs = FRAMES.map(p => uri(file('bibi_' + p)));
  const small = ['light', 'grass', 'dark'].map(k => row(BG[k], srcs.map(s => cell(s, 210, 210)), 6)).join('');
  const k3 = 2.1;
  const big = row(BG.light, FRAMES.map((p, i) => cell(srcs[i], 300 * k3, 300 * k3,
    cross(150, 292, k3, 'red') + (HAND[p] ? cross(HAND[p][0], HAND[p][1], k3, '#06c') : ''))));
  const bigDark = row(BG.dark, ['idle', 'cheer', 'splash'].map(p => cell(uri(file('bibi_' + p)), 300 * k3, 300 * k3)));
  await shot(page, small + big + bigDark, 'bibi_sheet.png', 2380);

  const res = await page.evaluate(async ({ list, idle }) => {
    const load = async (src) => { const im = new Image(); im.src = src; await im.decode(); const c = document.createElement('canvas'); c.width = c.height = 300; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 300, 300); return x.getImageData(0, 0, 300, 300).data; };
    const base = await load(idle);
    const out = {};
    for (const [name, src] of list) {
      const d = await load(src);
      let diff = 0;
      for (let y = 230; y < 292; y++) for (let x = 120; x < 190; x++) {   // tummy + boots
        const i = (y * 300 + x) * 4;
        if (Math.abs(d[i] - base[i]) + Math.abs(d[i + 1] - base[i + 1]) + Math.abs(d[i + 2] - base[i + 2]) + Math.abs(d[i + 3] - base[i + 3]) > 8) diff++;
      }
      let y1 = 0, x0 = 300, x1 = 0, y0 = 300;
      for (let y = 0; y < 300; y++) for (let x = 0; x < 300; x++) if (d[(y * 300 + x) * 4 + 3] > 8) { y1 = Math.max(y1, y); y0 = Math.min(y0, y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
      out[name] = { bodyDiffPx: diff, bbox: [x0, y0, x1 + 1, y1 + 1] };
    }
    return out;
  }, { list: FRAMES.map((p, i) => [p, srcs[i]]), idle: srcs[0] });
  console.log(JSON.stringify(res));

  const bf = [uri(file('butterfly')), uri(file('butterfly_flap'))];
  const icon = uri(path.join(D, 'icon.svg'));
  const ex = ['light', 'grass', 'dark'].map(k => row(BG[k], [
    cell(bf[0], 90, 75), cell(bf[1], 90, 75), cell(bf[0], 270, 225), cell(bf[1], 270, 225),
    moleCell(0.75, false), moleCell(0.75, true), moleCell(2.25, false), moleCell(2.25, true), moleCell(2.25, false, 0.4),
  ])).join('') + row(BG.light, [cell(icon, 512, 512), cell(icon, 180, 180), cell(icon, 60, 60)]);
  await shot(page, ex, 'extras.png', 1900);
  await b.close();
})();
