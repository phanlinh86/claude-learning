// Visual QA close-ups (DPR 2): the rover + Bubu + antenna + cargo in every facing (right, left on the way back, up / down in
// portrait), on every planet, + Bubu next to an orange dome, + the surprises. Out: tests/out/visual/detail-*.png
//   node tests/visual/rover_detail.js
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('../e2e/serve');
const OUT = path.join(__dirname, '..', 'out', 'visual'); fs.mkdirSync(OUT, { recursive: true });
const waitFor = (page, fn, arg, timeout = 30000) => page.waitForFunction(fn, arg, { timeout, polling: 50 });
const PLANET = ['blossom', 'sunny', 'leafy', 'snowy'];
(async () => {
  const srv = await serve(), browser = await chromium.launch();
  const info = {};
  for (const dev of [{ name: 'land', vp: { width: 1180, height: 820 } }, { name: 'port', vp: { width: 393, height: 852 } }]) {
    const ctx = await browser.newContext({ viewport: dev.vp, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    for (let lv = 0; lv < 4; lv++) {
      await page.goto(`${srv.url}?mute=1&novoice=1&seed=${50 + lv}&age=4&lang=en`);
      await waitFor(page, () => window.KB && KB.debug && KB.debug.mode === 'title');
      await page.evaluate(lv => { KB.debug.startGame(); const w = KB.debug.world; w.levels[lv] = 'colors'; w.startLevel(lv); KB.debug.setSpeed(6); }, lv);
      await waitFor(page, () => KB.debug.world.interactive && KB.debug.world.phaseTime > 0.5);
      await page.evaluate(() => KB.debug.setSpeed(1)); await page.waitForTimeout(lv ? 2700 : 300);
      const crop = async name => {
        const c = await page.evaluate(() => { const c = KB.debug.cartScreen(); const v = KB.debug.view(); return { ...c, k: KB.debug.world.cart.k, s: v.s, face: KB.debug.world.cart.faceS, dir: KB.debug.world.cart.dir, state: KB.debug.world.cart.state }; });
        info[`${dev.name}-${name}`] = c;
        const r = Math.max(130, c.r * 1.9);
        const clip = { x: Math.max(0, c.x - r), y: Math.max(0, c.y - r * 1.2), width: Math.min(r * 2, dev.vp.width - Math.max(0, c.x - r)), height: Math.min(r * 2.2, dev.vp.height - Math.max(0, c.y - r * 1.2)) };
        await page.screenshot({ path: path.join(OUT, `detail-${dev.name}-${name}.png`), clip });
      };
      await crop(`${PLANET[lv]}-wait`);
      // drive to the right house, freeze mid-way
      await page.evaluate(() => { const w = KB.debug.world, a = w.answer(), b = w.houseHit(a.houseId); w.pointerDown(b.cx, b.cy); w.pointerUp(b.cx, b.cy); KB.debug.setSpeed(0.7); });
      await waitFor(page, () => { const c = KB.debug.world.cart; return c.edge !== 'trunk' && Math.abs(c.vel) > 200; }).catch(() => {});
      await page.evaluate(() => KB.debug.setSpeed(0.1)); await page.waitForTimeout(100); await crop(`${PLANET[lv]}-drive`);
      await page.evaluate(() => KB.debug.setSpeed(1));
      await waitFor(page, () => KB.debug.world.phase === 'arrive' && KB.debug.world.phaseTime > 0.5).catch(() => {});
      await page.evaluate(() => KB.debug.setSpeed(0.1)); await page.waitForTimeout(100); await crop(`${PLANET[lv]}-arrive`);
      await page.screenshot({ path: path.join(OUT, `detail-${dev.name}-${PLANET[lv]}-arrive-full.png`) });
      await page.evaluate(() => KB.debug.setSpeed(1));
      await waitFor(page, () => KB.debug.world.phase === 'return' && Math.abs(KB.debug.world.cart.vel) > 150).catch(() => {});
      await page.evaluate(() => KB.debug.setSpeed(0.1)); await page.waitForTimeout(100); await crop(`${PLANET[lv]}-return`);
      await page.screenshot({ path: path.join(OUT, `detail-${dev.name}-${PLANET[lv]}-return-full.png`) });
    }
    await ctx.close();
  }
  fs.writeFileSync(path.join(OUT, 'detail-info.json'), JSON.stringify(info, null, 1));
  await browser.close(); srv.close();
})();
