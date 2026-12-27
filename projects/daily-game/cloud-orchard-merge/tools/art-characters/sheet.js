#!/usr/bin/env node
// Contact sheets for the character / piece art of Drizzle's Deep Orchard (art QA).
// - chars_ingame.png: every asset at in-game size (cell ≈ 68 px) on light, soil (#4a3428) and cave (#1c2440)
// - chars_4x.png:     the same at 4x on light and cave
// - chars_board.png:  a mock 6×5 board of pieces (68 px cells) on soil + cave checkerboards, Drizzle above,
//                     plus the raindrop drawn over a falling sprout and the four Drizzle frames overlaid
// - chars_grey.png:   the tier pieces in greyscale at 40 px (tier readability)
// Usage: node tools/art-characters/sheet.js  → tests/out/art/chars_*.png
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');
const A = path.join(ROOT, 'game/assets/default');
const OUT = path.join(ROOT, 'tests/out/art');
const uri = (n) => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, n)).toString('base64');
const C = 68; // cell px
const PIECES = ['seed', 'sprout', 'sapling', 'tree', 'pebble', 'crystal', 'rainbow'].map((p) => `piece_${p}.svg`);
const ITEMS = () => [
  ...['idle', 'happy', 'drop', 'oops'].map((f) => [`drizzle_${f}.svg`, 1.6 * C * 200 / 200 * 1.0, 1.6 * C * 140 / 200]),
  ['mo_up.svg', 1.3 * C, 1.3 * C], ['mo_cheer.svg', 1.3 * C, 1.3 * C],
  ...PIECES.map((p) => [p, 0.9 * C, 0.9 * C]),
  ['raindrop.svg', 0.95 * C, 0.95 * C * 140 / 120], ['apple.svg', 0.45 * C, 0.45 * C],
  ['basket.svg', 1.4 * C, 1.4 * C * 110 / 140], ['basket_full.svg', 1.4 * C, 1.4 * C * 110 / 140],
  ['vine_leaf.svg', 0.4 * C, 0.4 * C], ['vine_bud.svg', 0.55 * C, 0.55 * C], ['vine_flower.svg', 0.55 * C, 0.55 * C],
  ['icon.svg', 32, 32], ['icon.svg', 64, 64],
];
const BG = { light: '#eef3f7', soil: '#4a3428', cave: '#1c2440' };
const txt = (bg) => (bg === 'light' ? '#223' : '#dde');
const H = (s, c) => `<div style="font:bold 14px sans-serif;margin:10px 0 6px;color:${c}">${s}</div>`;
const tile = (n, w, h, c) => `<div style="text-align:center;font:10px sans-serif;color:${c}"><img src="${uri(n)}" width="${w}" height="${h}" style="display:block;margin:auto"><span>${n.replace('.svg', '')}</span></div>`;

function grid(bg, k) {
  const c = txt(bg);
  let h = `<div style="background:${BG[bg]};padding:8px 14px">` + H(`${bg} — ${k === 1 ? 'in-game size' : k + 'x'}`, c);
  h += `<div style="display:flex;flex-wrap:wrap;align-items:flex-end;gap:${12 * k}px">`;
  for (const [n, w, hh] of ITEMS()) h += tile(n, w * k, hh * k, c);
  return h + `</div></div>`;
}
function board(a, b, label) {
  const cols = 6, rows = 5, W = cols * C, Ht = rows * C;
  const layout = [
    ['seed', 'seed', 'sprout', null, 'pebble', 'crystal'],
    ['sprout', 'sapling', 'sapling', 'tree', null, 'pebble'],
    ['seed', 'rainbow', 'sprout', 'seed', 'tree', null],
    [null, 'sapling', 'seed', 'sprout', 'sapling', 'seed'],
    ['tree', 'sprout', null, 'pebble', 'seed', 'sprout'],
  ];
  let h = `<div style="display:inline-block;margin:8px;vertical-align:top"><div style="font:bold 13px sans-serif;color:#dde">${label}</div>`;
  h += `<div style="position:relative;width:${W + 120}px;height:${Ht + 120}px;background:${a}">`;
  h += `<img src="${uri('drizzle_idle.svg')}" style="position:absolute;left:${2.5 * C - 0.8 * C}px;top:4px;width:${1.6 * C}px">`;
  h += `<img src="${uri('mo_up.svg')}" style="position:absolute;left:${W + 14}px;top:${Ht + 120 - 1.3 * C - 10}px;width:${1.3 * C}px">`;
  h += `<img src="${uri('basket_full.svg')}" style="position:absolute;left:${W + 14}px;top:130px;width:${1.4 * C * 0.9}px">`;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = c * C, y = 110 + r * C;
    h += `<div style="position:absolute;left:${x}px;top:${y}px;width:${C}px;height:${C}px;background:${(r + c) % 2 ? b : a};filter:brightness(1.18)"></div>`;
    const p = layout[r][c];
    if (p) h += `<img src="${uri('piece_' + p + '.svg')}" style="position:absolute;left:${x + 0.05 * C}px;top:${y + 0.05 * C}px;width:${0.9 * C}px;filter:drop-shadow(0 3px 2px rgba(0,0,0,.35))">`;
  }
  // a falling sprout inside a raindrop in the empty cell (col 3, row 0)
  const fx = 3 * C + C / 2, fy = 110 - 0.3 * C, dw = 0.95 * C, k = dw / 120;
  h += `<img src="${uri('piece_sprout.svg')}" style="position:absolute;left:${fx - 0.45 * C}px;top:${fy - 0.45 * C}px;width:${0.9 * C}px">`;
  h += `<img src="${uri('raindrop.svg')}" style="position:absolute;left:${fx - 60 * k}px;top:${fy - 82 * k}px;width:${dw}px">`;
  return h + `</div></div>`;
}
function overlay() {
  let h = `<div style="display:inline-block;position:relative;width:600px;height:420px;background:#5b6a86;margin:8px">`;
  for (const f of ['idle', 'happy', 'drop', 'oops']) h += `<img src="${uri('drizzle_' + f + '.svg')}" style="position:absolute;left:0;top:0;width:600px;opacity:.3">`;
  h += `<div style="position:absolute;left:300px;top:0;width:1px;height:100%;background:#f0f"></div><div style="position:absolute;left:0;top:210px;width:100%;height:1px;background:#f0f"></div>`;
  h += `<div style="position:absolute;left:0;top:${128 * 3}px;width:100%;height:1px;background:#0f0"></div>`;
  return h + `</div>`;
}

async function shot(page, html, width, file) {
  await page.setViewportSize({ width, height: 600 });
  await page.setContent(`<!doctype html><html><body style="margin:0;width:${width}px;background:#000">${html}</body></html>`);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, file), fullPage: true });
  console.log('wrote', path.relative(ROOT, path.join(OUT, file)));
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await shot(page, Object.keys(BG).map((b) => grid(b, 1)).join(''), 1500, 'chars_ingame.png');
  await shot(page, grid('light', 4) + grid('cave', 4), 2400, 'chars_4x.png');
  await shot(page, board('#4a3428', '#563d2f', 'soil board') + board('#1c2440', '#243052', 'cave board') + overlay(), 1700, 'chars_board.png');
  let gr = `<div style="background:#eef3f7;padding:10px;filter:grayscale(1)">`;
  for (const p of PIECES) gr += `<img src="${uri(p)}" width="40" style="margin:6px">`;
  gr += `<br>`;
  for (const p of PIECES) gr += `<img src="${uri(p)}" width="60" style="margin:6px">`;
  await shot(page, gr + `</div>`, 700, 'chars_grey.png');
  await browser.close();
})();
