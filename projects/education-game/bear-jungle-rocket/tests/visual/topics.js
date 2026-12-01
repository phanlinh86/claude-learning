// Visual QA: every chapter topic at ages 3–7 (play moment, isles risen) + pad / thing pixel contrast for colour rounds in every mood.
//   DEV=ip,al LANGS=en,vi node tests/visual/topics.js
// Writes tests/out/visual/t-<dev>-<lang>-a<age>-<topic>.png and tests/out/visual/topics-<dev>-<lang>.json.
const C = require('./common');
const { path, fs, OUT, DEVICES, open, until, speed, audit, samplePads } = C;
const DEVS = (process.env.DEV || 'ip,al').split(',');
const LANGS = (process.env.LANGS || 'en,vi').split(',');

(async () => {
  const srv = await C.serve();
  const browser = await C.chromium.launch();
  for (const dn of DEVS) for (const lang of LANGS) {
    const dev = DEVICES[dn], rep = { dev: dn, lang, topics: {}, contrast: [], fails: [] };
    for (const age of [3, 4, 5, 6, 7]) {
      const { ctx, page, errors } = await open(browser, dev);
      try {
        await page.goto(`${srv.url}?mute=1&seed=${20 + age}&age=${age}&lang=${lang}&novoice=1`);
        await until(page, () => window.BJ && BJ.debug && BJ.debug.mode === 'title');
        await page.evaluate(() => BJ.debug.startGame());
        const topics = await page.evaluate(() => BJ.AGE_POOLS[BJ.debug.world.age].slice());
        for (let i = 0; i < topics.length; i++) {
          const t = topics[i], m = i % 4;
          await page.evaluate(([m, t]) => { const w = BJ.debug.world; BJ.debug.setBot(false); w.levels[m] = t; w.startLevel(m); BJ.debug.weather.setWeather(m, { instant: true }); BJ.debug.setSpeed(4); }, [m, t]);
          // the 2nd round (not the warm-up: k / m bigger)
          for (let r = 0; r < 2; r++) {
            await until(page, () => { const w = BJ.debug.world; return w.state === 'round' && w.phase === 'play' && w.phaseTime > 0.4; });
            if (r === 0) { await page.evaluate(() => { BJ.debug.setBot(true, 1); }); await until(page, () => BJ.debug.world.phase === 'wipe' || BJ.debug.world.state !== 'round'); await page.evaluate(() => BJ.debug.setBot(false)); }
          }
          await speed(page, 1); await page.waitForTimeout(500);
          const name = `t-${dn}-${lang}-a${age}-${t}`;
          await page.screenshot({ path: path.join(OUT, name + '.png') });
          const a = await audit(page); rep.topics[name] = { issues: a.issues, S: a.S, hitR: a.hitR, scale: a.scale, text: a.text, n: a.isles.length, things: await page.evaluate(() => BJ.debug.world.isles.filter(i => i.state === 'rest').map(i => i.thing)) };
        }
      } catch (e) { rep.fails.push(`age ${age}: ${e.message.split('\n')[0]}`); }
      if (errors.length) rep.fails.push(...errors.map(e => `age ${age} console: ${e}`));
      await ctx.close();
    }
    // contrast: colour rounds (age 6 → all 7 colours incl. pink / purple) in each mood, several rounds
    if (lang === LANGS[0]) {
      const { ctx, page } = await open(browser, dev);
      try {
        await page.goto(`${srv.url}?mute=1&seed=3&age=6&lang=${lang}&novoice=1`);
        await until(page, () => window.BJ && BJ.debug && BJ.debug.mode === 'title');
        await page.evaluate(() => BJ.debug.startGame());
        for (let m = 0; m < 4; m++) {
          await page.evaluate(m => { const w = BJ.debug.world; BJ.debug.setBot(false); w.levels[m] = 'colors'; w.startLevel(m); BJ.debug.weather.setWeather(m, { instant: true }); BJ.debug.setSpeed(6); }, m);
          for (let r = 0; r < 4; r++) {
            await until(page, () => { const w = BJ.debug.world; return w.state === 'round' && w.phase === 'play' && w.phaseTime > 0.4; }, null, 90000);
            await speed(page, 1); await page.waitForTimeout(300);
            const s = await samplePads(page); rep.contrast.push(s);
            if (r === 0) await page.screenshot({ path: path.join(OUT, `c-${dn}-m${m}-colors.png`) });
            await page.evaluate(() => { BJ.debug.setBot(true, 1); BJ.debug.setSpeed(6); });
            await until(page, () => BJ.debug.world.phase === 'wipe' || BJ.debug.world.state !== 'round', null, 90000);
            await page.evaluate(() => BJ.debug.setBot(false));
            if (await page.evaluate(() => BJ.debug.world.state !== 'round')) break;
          }
        }
      } catch (e) { rep.fails.push('contrast: ' + e.message.split('\n')[0]); }
      await ctx.close();
    }
    fs.writeFileSync(path.join(OUT, `topics-${dn}-${lang}.json`), JSON.stringify(rep, null, 1));
    console.log(dn, lang, 'fails', rep.fails.length, rep.fails.slice(0, 5).join(' | '));
  }
  await browser.close(); srv.close();
})();
