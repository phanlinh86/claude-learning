// QA probe: compare the world's logical bubble rect / hop ceiling with the DOM bubble on a viewport.
const { chromium } = require('playwright');
const serve = require('../e2e/serve');
(async () => {
  const srv = await serve(); const b = await chromium.launch();
  for (const [W, H] of [[393, 852], [852, 393], [820, 1180], [1180, 820]]) {
    const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto(srv.url + '?mute=1&seed=204&age=5&level=1');
    await page.waitForFunction(() => window.BS && BS.debug && BS.debug.mode === 'title');
    await page.evaluate(() => { BS.debug.setSpeed(4); BS.debug.startGame(); });
    await page.waitForFunction(() => BS.debug.world.phase === 'play', null, { timeout: 20000 });
    await page.waitForTimeout(1500);
    const r = await page.evaluate(() => {
      const w = BS.debug.world, L = w.layout, v = BS.debug.view(), q = document.getElementById('bubble').getBoundingClientRect();
      const lb = L.bubble; const minTop = Math.min(...w.cards.map(c => c.y - c.h / 2 - (c.hopMax || 0)));
      return { logicalBubbleBottomCss: lb && +(v.top + (lb.y + lb.h) * v.s).toFixed(1), domBubbleBottom: +q.bottom.toFixed(1), domBubble: [q.left, q.top, q.width, q.height].map(x => +x.toFixed(1)),
        logicalBubbleCss: lb && [v.left + lb.x * v.s, v.top + lb.y * v.s, lb.w * v.s, lb.h * v.s].map(x => +x.toFixed(1)), highestApexCss: +(v.top + minTop * v.s).toFixed(1), transform: getComputedStyle(document.getElementById('bubble')).transform };
    });
    console.log(W + 'x' + H, JSON.stringify(r));
    await ctx.close();
  }
  await b.close(); srv.close();
})();
