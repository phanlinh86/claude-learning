// Visual QA close-ups for Bubu's Teacup Boat (report-only): the boat in motion (wake / bob / flag) in each chapter, a
// delivery and a wrong house, clipped around the boat at DPR 2; plus the rainbow-chapter milk bubbles full frame.
//   node tests/visual/closeups.js [device]     out: tests/out/visual/close-<device>-*.png
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('../e2e/serve');
const OUT = path.join(__dirname, '..', 'out', 'visual'); fs.mkdirSync(OUT, { recursive: true });
const DEV = { 'iphone-portrait': { width: 393, height: 852 }, 'ipad-landscape': { width: 1180, height: 820 },
  'iphone-landscape': { width: 852, height: 393 }, 'ipad-portrait': { width: 820, height: 1180 } };
const dname = process.argv[2] || 'ipad-landscape';
const MOOD = ['sunny', 'breezy', 'rain', 'rainbow'];
const waitFor = (page, fn, arg, timeout = 30000) => page.waitForFunction(fn, arg, { timeout, polling: 50 });

(async () => {
  const srv = await serve(), browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: DEV[dname], deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  const clipCart = async (name, r = 150) => {
    const c = await page.evaluate(() => KB.debug.cartScreen());
    const vw = DEV[dname].width, vh = DEV[dname].height;
    const x = Math.max(0, Math.min(vw - 2 * r, c.x - r)), y = Math.max(0, Math.min(vh - 2 * r, c.y - r));
    await page.screenshot({ path: path.join(OUT, `close-${dname}-${name}.png`), clip: { x, y, width: 2 * r, height: 2 * r } });
  };
  const fresh = async (lv, topic, seed) => {
    await page.goto(`${srv.url}?mute=1&novoice=1&seed=${seed}&age=4&lang=en`);
    await waitFor(page, () => window.KB && KB.debug && KB.debug.mode === 'title', null, 20000);
    await page.evaluate(([t, lv]) => { KB.debug.startGame(); const w = KB.debug.world; w.levels[lv] = t; w.startLevel(lv); KB.debug.setSpeed(6); }, [topic, lv]);
    await waitFor(page, () => KB.debug.world.interactive && KB.debug.world.phaseTime > 0.8);
    await page.evaluate(() => KB.debug.setSpeed(1)); await page.waitForTimeout(lv === 0 ? 300 : 2700);
  };
  const tapHouse = right => page.evaluate(r => {
    const w = KB.debug.world, a = w.answer(), h = w.houses.find(x => r ? x.id === a.houseId : x.id !== a.houseId);
    const b = w.houseHit(h.id); w.pointerDown(b.cx, b.cy); w.pointerUp(b.cx, b.cy);
  }, right);
  for (let lv = 0; lv < 4; lv++) {
    try {
      await fresh(lv, 'colors', 30 + lv);
      await clipCart(`${lv}-${MOOD[lv]}-idle`);
      await tapHouse(true);
      await waitFor(page, () => { const c = KB.debug.world.cart; return c.edge !== 'trunk' && Math.abs(c.vel || 0) > 150; }, null, 15000).catch(() => {});
      await page.waitForTimeout(250);
      await page.evaluate(() => KB.debug.setSpeed(0.1)); await page.waitForTimeout(80);
      await clipCart(`${lv}-${MOOD[lv]}-moving`, 190);
      await page.screenshot({ path: path.join(OUT, `close-${dname}-${lv}-${MOOD[lv]}-full.png`) });
      await page.evaluate(() => KB.debug.setSpeed(1));
      await waitFor(page, () => KB.debug.events.some(e => e.type === 'hearts'), null, 20000).catch(() => {});
      await page.waitForTimeout(250);
      await clipCart(`${lv}-${MOOD[lv]}-deliver`, 190);
    } catch (e) { errs.push(lv + ': ' + e.message.split('\n')[0]); }
  }
  try {
    await fresh(0, 'colors', 6);
    await tapHouse(false);
    await waitFor(page, () => KB.debug.events.some(e => e.type === 'wrong'), null, 20000);
    await page.waitForTimeout(300); await page.evaluate(() => KB.debug.setSpeed(0.1));
    await clipCart('wrong', 190);
    await page.evaluate(() => KB.debug.setSpeed(1));
    await fresh(3, 'animals', 73);
    await page.evaluate(() => { const w = KB.debug.world; w.surprise = 'snow'; w._spawnSurprise(); });
    await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(OUT, `close-${dname}-bubbles.png`) });
  } catch (e) { errs.push('wrong/bubbles: ' + e.message.split('\n')[0]); }
  console.log(dname, errs.length ? errs.join(' | ') : 'ok');
  await browser.close(); srv.close();
})();
