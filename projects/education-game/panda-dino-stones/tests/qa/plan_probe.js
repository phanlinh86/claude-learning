const { chromium } = require('playwright'); const serve = require('../e2e/serve');
(async () => { const srv = await serve(), br = await chromium.launch();
  for (const [w, h] of [[393, 852], [852, 393], [820, 1180], [1180, 820]]) {
    const ctx = await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); const p = await ctx.newPage();
    await p.goto(srv.url + '?mute=1&novoice=1&seed=5&age=4'); await p.waitForFunction(() => window.BS && BS.debug && BS.debug.mode === 'title');
    console.log(w, h, await p.evaluate(() => { const D = BS.debug, w = D.world; D.startGame(); for (let i = 0; i < 400 && w.state !== 'round'; i++) w.update(0.02);
      const P = w._plan; return JSON.stringify({ phase: w.phase, none: P && P.none, T: P && P.T, Gx: P && P.Gx | 0, Py: P && P.Py | 0, Lv: P && P.Lv | 0, vine: !!w.bao.vine, hud: w.hudKeep && [w.hudKeep.w | 0, w.hudKeep.h | 0], W: w.layout.W, H: w.layout.H }); }));
    await ctx.close(); }
  await br.close(); srv.close(); })();
