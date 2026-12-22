// Visual QA: chapter banner (intro) + season wipe for each season, ip + al → docs/reports/visual/w-<dev>-m<m>-{banner,wipe}.png
const C = require('./common'); const { path, OUT, DEVICES, open, until } = C;
(async () => {
  const srv = await C.serve(); const browser = await C.chromium.launch();
  for (const dn of (process.env.DEV || 'ip,al').split(',')) {
    const { ctx, page, errors } = await open(browser, DEVICES[dn]);
    await page.goto(`${srv.url}?mute=1&seed=5&age=4&lang=${process.env.L || 'vi'}&novoice=1`);
    await until(page, () => window.BC && BC.debug && BC.debug.mode === 'title');
    await page.evaluate(() => { BC.debug.startGame(); BC.debug.setBot(false); });
    for (let m = 0; m < 4; m++) {
      await page.evaluate(m => { const w = BC.debug.world; w.startLevel(m); BC.debug.weather.setWeather(m, { instant: true }); BC.debug.setSpeed(1); }, m);
      await page.waitForTimeout(900); await page.evaluate(() => BC.debug.setSpeed(0.02));
      await page.screenshot({ path: path.join(OUT, `w-${dn}-m${m}-banner.png`) });
      const info = await page.evaluate(() => { const w = BC.debug.world; BC.debug.setSpeed(1); return { names: BC.Weather && BC.Weather.NAMES, mood: BC.debug.weather.ambient.mood }; });
      await until(page, () => { const w = BC.debug.world; return w.state === 'round' && w.phase === 'play'; });
      await page.evaluate(() => { BC.debug.world._startWipe(); });
      await until(page, () => { const wp = BC.debug.world.wipe; return wp && wp.t > 0.35; });
      await page.evaluate(() => BC.debug.setSpeed(0.02));
      const wm = await page.evaluate(() => BC.debug.world.wipe && BC.debug.world.wipe.mood);
      await page.screenshot({ path: path.join(OUT, `w-${dn}-m${m}-wipe.png`) });
      console.log(dn, m, JSON.stringify(info), 'wipe mood', wm);
      await page.evaluate(() => BC.debug.setSpeed(3)); await page.waitForTimeout(1500);
    }
    console.log(errors.slice(0, 3)); await ctx.close();
  }
  await browser.close(); srv.close();
})();
