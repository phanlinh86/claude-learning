// Title-scene frames over a few seconds (does every mini-tree flower show its picture when open?)
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs'); const serve = require('../e2e/serve');
const OUT = path.join(__dirname, '..', 'out', 'visual', 'title'); fs.mkdirSync(OUT, { recursive: true });
(async () => { const srv = await serve(), b = await chromium.launch();
  for (const [n, vp] of [['iphoneP', [393, 852]], ['ipadP', [820, 1180]]]) {
    const ctx = await b.newContext({ viewport: { width: vp[0], height: vp[1] }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); const p = await ctx.newPage();
    await p.goto(srv.url + '?mute=1&novoice=1&lang=en'); await p.waitForFunction(() => window.JB && JB.debug && JB.debug.mode === 'title');
    for (let i = 0; i < 6; i++) { await p.waitForTimeout(550); await p.screenshot({ path: path.join(OUT, `${n}-f${i}.png`), clip: { x: vp[0] * 0.3, y: vp[1] * 0.7, width: vp[0] * 0.7, height: vp[1] * 0.3 } }); }
    await ctx.close(); }
  await b.close(); srv.close(); })();
