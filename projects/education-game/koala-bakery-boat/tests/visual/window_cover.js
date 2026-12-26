// Visual QA: how much of the bakery window's glass (the weather view) is hidden by the speech bubble / HUD, per viewport.
//   node tests/visual/window_cover.js
const { chromium } = require('playwright');
const serve = require('../e2e/serve');
const VP = [[393, 852], [852, 393], [820, 1180], [1180, 820], [1366, 1024], [1024, 1366]];
(async () => {
  const srv = await serve(), b = await chromium.launch();
  for (const [w, h] of VP) for (const lang of ['en', 'vi']) {
    const p = await (await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true })).newPage();
    await p.goto(`${srv.url}?mute=1&novoice=1&seed=3&age=4&lang=${lang}`);
    await p.waitForFunction(() => window.KB && KB.debug && KB.debug.mode === 'title', null, { timeout: 20000 });
    await p.evaluate(() => { KB.debug.startGame(); const w = KB.debug.world; w.levels[0] = 'colors'; w.startLevel(0); KB.debug.setSpeed(6); });
    await p.waitForFunction(() => KB.debug.world.interactive, null, { timeout: 30000 });
    const r = await p.evaluate(() => {
      const v = KB.debug.view(), L = KB.debug.world.layout, g = KB.TableArt.wallLayout(L).glass;
      const s = b => ({ x0: v.left + b.x * v.s, y0: v.top + b.y * v.s, x1: v.left + (b.x + b.w) * v.s, y1: v.top + (b.y + b.h) * v.s });
      const G = s(g), area = (G.x1 - G.x0) * (G.y1 - G.y0);
      const cov = id => { const e = document.getElementById(id).getBoundingClientRect();
        return Math.max(0, Math.min(G.x1, e.right) - Math.max(G.x0, e.left)) * Math.max(0, Math.min(G.y1, e.bottom) - Math.max(G.y0, e.top)); };
      const bb = document.getElementById('bubble').getBoundingClientRect();
      return { W: L.W, H: L.H, glass: Object.fromEntries(Object.entries(G).map(([k, x]) => [k, Math.round(x)])),
        bubble: [bb.left, bb.top, bb.right, bb.bottom].map(Math.round), bubbleCov: +(cov('bubble') / area).toFixed(2), hudCov: +(cov('hud') / area).toFixed(2),
        visibleBelowBubble: Math.round(Math.max(0, G.y1 - Math.max(G.y0, bb.bottom))) };
    });
    console.log(w + 'x' + h, lang, JSON.stringify(r));
    await p.context().close();
  }
  await b.close(); srv.close();
})();
