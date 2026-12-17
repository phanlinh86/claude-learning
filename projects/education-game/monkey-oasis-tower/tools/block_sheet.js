// Renders tools/block_sheet.html (OT.BlockArt sandstone blocks) → docs/art/blocks_sheet_<sand|night>.png, and the oasis-animal
// sticker sheet (tools/art_animals_sheet.js) → docs/art/animals_sheet.png.
// Blocks at age-4 size (LW 139 × LH 99) and 3x on the rug colour and starry night: every kind, all colours, shapes,
// dates 1–10, numbers, animals, letters, text, parity, big/small, size samples LH 70–110, a stacked tower on the stone slab
// with cactus flowers, flower lit/out (butterfly) states (1x + 3x), the palm seesaw at rot −0.18 / 0 / +0.18 with a block
// on the pad and a coconut on the hit end (red dots = seesawPoint pad / hit), coconuts, glow/lift, petal confetti, ghost paw. PNGs are palette-quantized by tools/png_small.py (≤ 400 KB each).
// Usage: node tools/block_sheet.js
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'docs/art');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1800, height: 1000 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const shoot = async (q, file) => {
    await p.goto('file://' + path.join(ROOT, 'tools/block_sheet.html') + q);
    await p.waitForFunction(() => document.title === 'done', null, { timeout: 15000 });
    const h = await p.evaluate(() => window.SHEET_H);
    await p.setViewportSize({ width: 1800, height: Math.ceil(h) });
    await p.screenshot({ path: path.join(OUT, file), clip: { x: 0, y: 0, width: 1800, height: h } });
    require('child_process').execFileSync('python3', [path.join(__dirname, 'png_small.py'), path.join(OUT, file)], { stdio: 'inherit' });
  };
  for (const n of ['sand', 'night']) await shoot('?panel=' + n, 'blocks_sheet_' + n + '.png');
  await b.close();
  // the missing 'zebra' sticker is deliberate (placeholder test) → ignore its 404
  const real = errs.filter(e => !/animal_zebra|ERR_FILE_NOT_FOUND/.test(e));
  if (real.length) { console.error(real.join('\n')); process.exit(1); }
  require('child_process').execFileSync('node', [path.join(__dirname, 'art_animals_sheet.js')], { stdio: 'inherit' });
})();
