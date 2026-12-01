// Visual QA: the countSel collect (coconuts counted aloud on the docked isle) — is the sign visible while it is counted?
//   node tests/visual/countsel.js → tests/out/visual/cs-<dev>-<n>.png
const C = require('./common');
const { path, OUT, DEVICES, open, until } = C;
(async () => {
  const srv = await C.serve(); const browser = await C.chromium.launch();
  for (const dn of ['ip', 'il', 'al']) {
    const { ctx, page } = await open(browser, DEVICES[dn]);
    await page.goto(`${srv.url}?mute=1&seed=9&age=5&lang=en&novoice=1`);
    await until(page, () => window.BJ && BJ.debug && BJ.debug.mode === 'title');
    await page.evaluate(() => { BJ.debug.startGame(); const w = BJ.debug.world; w.levels[1] = 'count'; w.startLevel(1); BJ.debug.setSpeed(4); BJ.debug.setBot(true, 1); });
    let shots = 0;
    for (let i = 0; i < 40 && shots < 2; i++) {
      try {
        await until(page, () => { const w = BJ.debug.world; return w.cur && w.cur.mode === 'countSel' && w.phase === 'collect' && (w.isles || []).some(m => m.count >= 1); }, null, 15000);
        await page.evaluate(() => BJ.debug.setSpeed(0.1)); await page.waitForTimeout(150);
        await page.screenshot({ path: path.join(OUT, `cs-${dn}-${shots}.png`) }); shots++;
        await page.evaluate(() => BJ.debug.setSpeed(4));
        await until(page, () => BJ.debug.world.phase !== 'collect', null, 15000);
      } catch (e) { await page.evaluate(() => { const w = BJ.debug.world; w.startLevel(1); }); }
    }
    console.log(dn, 'shots', shots);
    await ctx.close();
  }
  await browser.close(); srv.close();
})();
