// Contact sheet of QA screenshots: node tests/visual/montage.js <out.png> <width-per-image> <cols> <png...>
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const [out, w, cols, ...files] = process.argv.slice(2);
  const imgs = files.map(f => `<figure><img src="data:image/png;base64,${fs.readFileSync(f).toString('base64')}"><figcaption>${path.basename(f, '.png')}</figcaption></figure>`).join('');
  const html = `<html><body style="margin:0;background:#222;color:#fff;font:12px sans-serif;display:grid;grid-template-columns:repeat(${cols},${w}px);gap:6px;padding:6px">
    <style>figure{margin:0}img{width:${w}px;display:block}</style>${imgs}</body></html>`;
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: cols * (+w + 6) + 6, height: 100 } });
  await p.setContent(html); await p.waitForTimeout(200);
  await p.screenshot({ path: out, fullPage: true }); await b.close();
})();
