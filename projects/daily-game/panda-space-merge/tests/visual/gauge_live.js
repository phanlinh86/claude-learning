// Gauge needle at real frame rate (the main capture freezes the sim, and the needle spring only integrates per drawn frame).
// Run: node tests/visual/gauge_live.js   → tests/out/visual/gauge_live_<zone>.png + needle angles
const { chromium } = require('playwright');
const http = require('http'), path = require('path'), fs = require('fs');
const ROOT = path.resolve(__dirname, '../../game'), OUT = path.resolve(__dirname, '../out/visual'); fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
(async () => {
  const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch(), out = {};
  for (const [view, vp] of [['desk', { width: 960, height: 540 }], ['phoneP', { width: 390, height: 844 }]]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: view === 'desk' ? 2 : 3, hasTouch: view !== 'desk', isMobile: view !== 'desk' }); const p = await ctx.newPage();
    await p.goto(`http://127.0.0.1:${srv.address().port}/index.html?mute=1&seed=7&autostart=1&diff=normal`);
    await p.waitForFunction(() => window.PSM && PSM.debug && PSM.debug.mode === 'playing', null, { timeout: 20000 });
    for (const lv of [0, 1, 2, 3]) {
      await p.evaluate(lv => { PSM.debug.gotoLevel(lv); }, lv);
      const tr = [];
      for (let i = 0; i < 12; i++) { await p.waitForTimeout(250); tr.push(+(await p.evaluate(() => PSM.Game.renderer._needle * 180 / Math.PI)).toFixed(0)); }
      const P = await p.evaluate(() => { const R = PSM.Game.renderer, P = R.panelGeom().sock, W = 1.7 * R.unit * P[2] * (R.portrait ? 0.75 : 1), c = R.canvas.getBoundingClientRect(), s = c.width / R.VW; return { x: c.left + (P[0] - W * 0.8) * s, y: c.top + (P[1] - W * 0.8) * s, width: W * 1.6 * s, height: W * 1.7 * s }; });
      await p.screenshot({ path: path.join(OUT, `gauge_live_${view}_${lv}.png`), clip: P });
      out[view + '_' + lv] = { g: await p.evaluate(() => PSM.Game.world.grav.target), needleDegTrace: tr };
    }
    await ctx.close();
  }
  console.log(JSON.stringify(out)); fs.writeFileSync(path.join(OUT, 'gauge_live.json'), JSON.stringify(out, null, 1));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
