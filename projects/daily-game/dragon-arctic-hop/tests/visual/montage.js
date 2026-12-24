// node tests/visual/montage.js out.png cols cellW img1 img2 ... -> labelled grid (for reviewing many captures at once)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
(async () => {
  const [out, cols, cw, ...imgs] = process.argv.slice(2);
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: cols * (+cw + 4) + 8, height: 400 } });
  const html = `<body style="margin:0;background:#222;color:#fff;font:11px sans-serif"><div style="display:grid;grid-template-columns:repeat(${cols},${cw}px);gap:4px;padding:4px">` +
    imgs.map(f => `<div><img style="width:${cw}px;display:block" src="data:image/png;base64,${fs.readFileSync(f).toString('base64')}"><div>${path.basename(f)}</div></div>`).join('') + '</div></body>';
  await p.setContent(html); await p.waitForTimeout(300); await p.screenshot({ path: out, fullPage: true }); await b.close();
})();
