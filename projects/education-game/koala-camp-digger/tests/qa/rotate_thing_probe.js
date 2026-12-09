// QA probe (report-only): after rotating P→L mid-dig, are mound things below the screen bottom? (functional rotate fail)
const { chromium } = require('playwright');
const serve = require('../e2e/serve');
(async () => {
  const srv = await serve(), b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(srv.url + '?mute=1&seed=11&age=5');
  await page.waitForFunction(() => window.KD && KD.debug && KD.debug.mode === 'title');
  const snap = tag => page.evaluate(tag => { const w = KD.debug.world, L = w.layout; return { tag, W: L.W, H: L.H, gY: L.groundY, ins: L.ins, rows: L.rows.map(r => r.y), ms: w.mounds.map(m => ({ id: m.id, st: m.state, row: m.row, y: +m.y.toFixed(1), h0: +m.h0.toFixed(1), ty: +m.thingY.toFixed(1), size: m.size, has: m.hasThing, peek: m.peek, dig: +m.dig.toFixed(2), kind: m.thing.kind })) }; }, tag);
  await page.evaluate(() => { KD.debug.startGame(); const w = KD.debug.world; w.cfg.surpriseTypes = []; w.round = 2; w.levels[1] = 'shapes'; w.startLevel(1); w.cfg.surpriseTypes = []; w.round = 2; KD.debug.setSpeed(5); });
  await page.waitForFunction(() => KD.debug.world.interactive); await page.evaluate(() => KD.debug.setSpeed(1));
  console.log(JSON.stringify(await snap('portrait before')));
  await page.evaluate(() => { const a = KD.debug.answer().mound; const t = KD.debug.world.moundTap(a); KD.debug.world.pointerDown(t.x, t.y); KD.debug.world.pointerUp(t.x, t.y); });
  await page.waitForTimeout(350);
  await page.setViewportSize({ width: 852, height: 393 }); await page.waitForTimeout(700);
  console.log(JSON.stringify(await snap('landscape after rotate')));
  // fresh landscape layout of the same round for comparison
  await page.evaluate(() => { const w = KD.debug.world; w.round = 2; w.startLevel(1); w.round = 2; });
  await page.waitForTimeout(300);
  await b.close(); srv.close();
})();
