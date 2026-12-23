// Contact sheets for the visual QA shots: node tests/visual/kh_sheet.js <dir> <regex> <out.png> [cols] [thumbW]
// Renders a labelled grid of PNGs (file:// images in an HTML page) with Playwright and screenshots it.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const [dir, re, out, cols = 4, tw = 300] = process.argv.slice(2);
  const R = new RegExp(re);
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.png') && R.test(f)).sort();
  const cells = files.map(f => {
    const b64 = fs.readFileSync(path.join(dir, f)).toString('base64');
    return `<figure><img src="data:image/png;base64,${b64}"><figcaption>${f}</figcaption></figure>`;
  }).join('');
  const html = `<html><body style="margin:0;background:#333;font:11px sans-serif;color:#fff">
    <div style="display:grid;grid-template-columns:repeat(${cols},${tw}px);gap:6px;padding:6px">${cells}</div>
    <style>figure{margin:0}img{width:${tw}px;display:block}figcaption{padding:2px}</style></body></html>`;
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: cols * (+tw + 6) + 6, height: 400 } });
  await p.setContent(html); await p.waitForTimeout(300);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await p.screenshot({ path: out, fullPage: true }); await b.close();
  console.log(out, files.length);
})();
