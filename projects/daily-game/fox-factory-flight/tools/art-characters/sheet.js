// Contact sheet + fox frame diff for the character art.
// Usage: node tools/art-characters/sheet.js   -> tools/art-characters/out/*.png
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ASSETS = path.resolve(__dirname, '../../game/assets/default');
const OUT = path.resolve(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });

const SPRITES = [
  ['fox_0', 120, 110], ['fox_1', 120, 110], ['fox_2', 120, 110], ['fox_hurt', 120, 110], ['fox_sleep', 120, 110],
  ['acorn_round', 44, 44], ['acorn_long', 44, 44], ['acorn_twin', 44, 44],
  ['hang_claw', 120, 200], ['hang_magnet', 120, 200], ['hang_bucket', 120, 200],
  ['stack_crate', 150, 90], ['stack_gear', 110, 90], ['stack_can', 100, 120], ['stack_box', 150, 70],
  ['vent', 140, 120], ['battery_full', 48, 30], ['battery_empty', 48, 30], ['robot_0', 90, 110], ['robot_1', 90, 110],
  ['icon', 128, 128],
];
const uri = (n) => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(ASSETS, n + '.svg')).toString('base64');

function sheetHtml(bg, scale) {
  const cells = SPRITES.map(([n, w, h]) =>
    `<div class="c"><img src="${uri(n)}" style="width:${w * scale}px;height:${h * scale}px"><span>${n}</span></div>`).join('');
  return `<html><body style="margin:0;background:${bg};font:12px sans-serif;color:${bg === '#1d2240' ? '#ccd' : '#553'}">
  <style>.c{display:inline-flex;flex-direction:column;align-items:center;margin:8px;vertical-align:bottom;outline:1px dashed rgba(128,128,128,.35)}
  img{display:block}</style><div style="padding:8px;width:${scale === 1 ? 1100 : 2200}px">${cells}</div></body></html>`;
}

function stripHtml() {
  const row = (bg, s) => `<div style="background:${bg};padding:10px;display:flex;gap:16px;align-items:center">` +
    ['fox_0', 'fox_1', 'fox_2', 'fox_hurt', 'fox_sleep'].map(n =>
      `<img src="${uri(n)}" style="width:${120 * s}px;height:${110 * s}px">`).join('') +
    ['fox_0', 'acorn_round', 'acorn_long', 'acorn_twin'].map(n =>
      `<img src="${uri(n)}" style="width:${n.startsWith('fox') ? 60 : 44}px">`).join('') + '</div>';
  return `<html><body style="margin:0">${row('#f6ead2', 3)}${row('#1d2240', 3)}</body></html>`;
}

function robotHtml() {
  // robots and machines together, at 1x and 3x, on the mid-teal factory tone and on night navy
  const names = ['robot_0', 'robot_1', 'vent', 'hang_claw', 'hang_magnet', 'hang_bucket', 'fox_0'];
  const row = (bg, s) => `<div style="background:${bg};padding:10px;display:flex;gap:14px;align-items:flex-end">` +
    names.map(n => { const sp = SPRITES.find(x => x[0] === n); return `<img src="${uri(n)}" style="width:${sp[1] * s}px;height:${sp[2] * s}px">`; }).join('') + '</div>';
  return `<html><body style="margin:0">${row('#d8efe6', 1)}${row('#d8efe6', 2)}${row('#1d2240', 2)}</body></html>`;
}

// Anchor overlay: hit shapes from DESIGN.md drawn over the art at 3x.
function anchorHtml() {
  const S = 3;
  const cell = (n, w, h, shapes) => `<div style="position:relative;display:inline-block;margin:6px;background:#f6ead2">
    <img src="${uri(n)}" style="width:${w * S}px;height:${h * S}px;display:block">
    <svg viewBox="0 0 ${w} ${h}" style="position:absolute;left:0;top:0;width:${w * S}px;height:${h * S}px">${shapes}</svg></div>`;
  const c = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#f0f" stroke-width="0.6"/><circle cx="${x}" cy="${y}" r="1" fill="#f0f"/>`;
  const r = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#f0f" stroke-width="0.6"/>`;
  return `<html><body style="margin:0">` +
    cell('fox_0', 120, 110, c(60, 64, 28) + c(60, 14, 1.5)) + cell('fox_sleep', 120, 110, c(60, 64, 28)) +
    cell('hang_claw', 120, 200, c(60, 150, 42) + c(60, 6, 1.5) + r(52, 6, 16, 144)) +
    cell('hang_magnet', 120, 200, c(60, 150, 42) + c(60, 6, 1.5)) + cell('hang_bucket', 120, 200, c(60, 150, 42) + c(60, 6, 1.5)) +
    cell('stack_crate', 150, 90, r(8, 6, 134, 84)) + cell('stack_gear', 110, 90, r(8, 6, 94, 84)) +
    cell('stack_can', 100, 120, r(8, 6, 84, 114)) + cell('stack_box', 150, 70, r(8, 6, 134, 64)) +
    cell('vent', 140, 120, r(12, 12, 116, 108)) +
    cell('acorn_round', 64, 64, c(32, 32, 22)) + cell('acorn_long', 64, 64, c(32, 32, 22)) + cell('acorn_twin', 64, 64, c(32, 32, 22)) +
    `</body></html>`;
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  const shots = [['sheet_cream_1x', '#f6ead2', 1], ['sheet_navy_1x', '#1d2240', 1], ['sheet_cream_4x', '#f6ead2', 4], ['sheet_navy_4x', '#1d2240', 4]];
  for (const [name, bg, s] of shots) {
    await page.setContent(sheetHtml(bg, s));
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true });
  }
  await page.setContent(stripHtml());
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(OUT, 'fox_strip.png'), fullPage: true });
  for (const [name, fn] of [['robot_strip', robotHtml], ['anchors', anchorHtml]]) {
    await page.setContent(fn());
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true });
  }

  // Pixel diff of the three fox frames outside the propeller band (y < 26).
  await page.setContent('<html><body></body></html>');
  const res = await page.evaluate(async (srcs) => {
    const S = 4, W = 120 * S, H = 110 * S;
    const load = (src) => new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('svg failed to load')); i.src = src; });
    const data = [];
    for (const s of srcs) {
      const img = await load(s);
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0, W, H);
      data.push(x.getImageData(0, 0, W, H).data);
    }
    const out = [];
    for (let k = 1; k < data.length; k++) {
      let diff = 0, minY = H;
      for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) {
        const i = (y * W + xx) * 4;
        let d = 0; for (let c = 0; c < 4; c++) d = Math.max(d, Math.abs(data[0][i + c] - data[k][i + c]));
        if (d > 0) { if (y >= 26 * S) diff++; minY = Math.min(minY, y); }
      }
      out.push({ frame: k, diffPixelsBelowY26: diff, maxDiffY: null, firstDiffRow: minY / S });
    }
    return out;
  }, ['fox_0', 'fox_1', 'fox_2'].map(uri));
  console.log(JSON.stringify(res));
  await browser.close();
})();
