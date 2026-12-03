// QA: after a rotation mid-swing, does Bao sit on her (still sliding) log? Compares bao.dx with the new log's dx.
const { chromium } = require('playwright'); const serve = require('../e2e/serve');
(async () => { const srv = await serve(), b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }); const page = await ctx.newPage();
  await page.goto(srv.url + '?mute=1&seed=3&age=4'); await page.waitForFunction(() => window.BS && BS.debug && BS.debug.mode === 'title');
  await page.evaluate(() => { window.__rot = 0; const w = BS.debug.world, o = w._emit; w._emit = function (e) { if (e.type === 'swing' && e.phase === 'grab' && this.round === 1 && !window.__rot) { window.__rot = 1; BS.debug.setSpeed(0.2); } return o.call(this, e); }; BS.debug.setBot(true, 1); BS.debug.setSpeed(6); BS.debug.startGame(); });
  await page.waitForFunction(() => window.__rot === 1, null, { timeout: 60000 });
  await page.setViewportSize({ width: 393, height: 852 });
  await page.waitForTimeout(300); await page.screenshot({ path: __dirname + '/../out/qa/rotate_midswing.png' });
  for (let i = 0; i < 1; i++) { await page.waitForTimeout(250); console.log(JSON.stringify(await page.evaluate(() => { const w = BS.debug.world; return { ph: w.phase, sT: +w.scrollT.toFixed(2), baoDx: Math.round(w.bao.dx), logDx: Math.round(w.buildingDx || 0), hang: w.bao.hang, W: w.layout.W }; }))); }
  await b.close(); srv.close(); })();
