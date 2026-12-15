#!/usr/bin/env node
// Rasterise Bon's flying frames (bon_fly.svg / bon_fly2.svg) into 100×100 alpha masks (viewBox 300, centre anchor 150,150) so the
// headless flight sim (flight_cover.js) can test whether the drawn dragon covers the route ahead / the fingertip.
//   NODE_PATH=$(npm root -g) node tests/sim/flight_mask.js   → tests/sim/out/bon_fly_mask.json (git-ignored)
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage(), out = {};
  for (const nm of ['bon_fly', 'bon_fly2']) {
    const svg = fs.readFileSync(path.join(__dirname, '../../game/assets/default/characters', nm + '.svg'), 'utf8');
    out[nm] = await p.evaluate(async s => {
      const img = new Image(); img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(s)));
      await img.decode();
      const c = document.createElement('canvas'); c.width = c.height = 100; const g = c.getContext('2d');
      g.drawImage(img, 0, 0, 100, 100);
      const d = g.getImageData(0, 0, 100, 100).data, m = [];
      for (let y = 0; y < 100; y++) { let row = ''; for (let x = 0; x < 100; x++) row += d[(y * 100 + x) * 4 + 3] > 96 ? '1' : '0'; m.push(row); }
      return m;
    }, svg);
  }
  await b.close();
  fs.writeFileSync(path.join(__dirname, 'out', 'bon_fly_mask.json'), JSON.stringify(out));
  for (const k in out) { let n = 0, x0 = 99, x1 = 0, y0 = 99, y1 = 0; out[k].forEach((r, y) => [...r].forEach((c, x) => { if (c === '1') { n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } })); console.log(k, 'filled', n + '%', 'bbox x', x0, x1, 'y', y0, y1); }
})();
