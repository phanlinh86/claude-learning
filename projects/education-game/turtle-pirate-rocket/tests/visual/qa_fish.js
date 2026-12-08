// Visual QA (report-only): the fish-school / dolphin / parrot surprises at full fade-in — size (CSS px) and pixel contrast vs the sea.
//   DEV=ip,al node tests/visual/qa_fish.js
const Q = require('./qa_common');
const { path, fs, OUT, DEVICES, open, until } = Q;
const DEVS = (process.env.DEV || 'ip,al').split(',');
(async () => {
  const srv = await Q.serve(); const browser = await Q.chromium.launch(); const rep = {};
  for (const dn of DEVS) for (const [type, mood] of [['fireflies', 3], ['fireflies', 2], ['gibbon', 1], ['toucan', 0]]) {
    const { ctx, page } = await open(browser, DEVICES[dn]);
    await page.goto(`${srv.url}?mute=1&seed=5&age=4&lang=en&novoice=1`);
    await until(page, () => window.CR && CR.debug && CR.debug.mode === 'title');
    await page.evaluate(m => { CR.debug.startGame(); const w = CR.debug.world; w.startLevel(m); CR.debug.weather.setWeather(m, { instant: true }); CR.debug.setSpeed(4); }, mood);
    await until(page, () => { const w = CR.debug.world; return w.state === 'round' && w.phase === 'play' && w.phaseTime > 0.5; });
    await page.evaluate(t => { CR.debug.setSpeed(1); const w = CR.debug.world; w.toucan = w.gibbon = w.fireflies = null; w.surprise = t; w._spawnSurprise(); }, type);
    const t0 = Date.now(); let best = null;
    for (let i = 0; i < 10; i++) {
      await page.waitForTimeout(500);
      const s = await page.evaluate(() => { const w = CR.debug.world, o = w.fireflies || w.gibbon || w.toucan; return o && { a: +(o.a || 0).toFixed(2), state: o.state, x: Math.round(o.x), y: Math.round(o.y), r: o.flies ? o.flies[0].r : null }; });
      if (s && (!best || s.a > best.a)) { best = s; best.t = Date.now() - t0; await page.screenshot({ path: path.join(OUT, `sur-${dn}-${type}-m${mood}.png`) }); }
    }
    best.s = await page.evaluate(() => CR.debug.view().s);
    rep[`${dn}-${type}-m${mood}`] = best; await ctx.close();
  }
  fs.writeFileSync(path.join(OUT, 'surprise-fade.json'), JSON.stringify(rep, null, 1)); console.log(JSON.stringify(rep));
  await browser.close(); srv.close();
})();
