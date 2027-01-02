// Visual QA: how much rain is on screen per season (count, alpha) + a sky crop to eyeball it. Report-only.
const { chromium, path, serve, OUT, DEVICES, open } = require('./common');
(async () => {
  const srv = await serve(); const browser = await chromium.launch();
  const { ctx, page } = await open(browser, DEVICES.ap);
  for (const m of [0, 1, 2]) {
    await page.goto(`${srv.url}?mute=1&novoice=1&seed=3&age=4`);
    await page.waitForFunction(() => window.KG && KG.debug && KG.debug.mode === 'title');
    await page.evaluate(m => { KG.debug.startGame(); const w = KG.debug.world; w.startLevel(m); KG.debug.weather.setWeather(m, { instant: true }); }, m);
    const rows = [];
    for (let i = 0; i < 12; i++) { await page.waitForTimeout(1000); rows.push(await page.evaluate(() => { const W = KG.debug.weather, r = W.particles.filter(p => p.type === 'rain'); return [+W.rain.toFixed(2), r.length, r.length ? +(r.reduce((a, p) => a + p.alpha, 0) / r.length).toFixed(2) : 0]; })); }
    const best = rows.reduce((a, b) => b[1] > a[1] ? b : a);
    console.log('mood', m, 'samples [rain, n, meanAlpha]', JSON.stringify(rows));
    await page.screenshot({ path: path.join(OUT, `rain-ap-m${m}.png`) });
  }
  await ctx.close(); await browser.close(); srv.close && srv.close();
})();
