// Visual QA (report-only): every topic of every age pool (3–7) at its 2nd round, + answer-colour contrast on the landing circle
// in all 4 moods (age 5 = all 7 colours incl. pink).   DEV=ip,al LANGS=en,vi node tests/visual/qa_topics.js
const Q = require('./qa_common');
const { path, fs, OUT, DEVICES, open, until, speed, audit, samplePads } = Q;
const DEVS = (process.env.DEV || 'ip,al').split(',');
const LANGS = (process.env.LANGS || 'en,vi').split(',');

(async () => {
  const srv = await Q.serve();
  const browser = await Q.chromium.launch();
  await Promise.all(DEVS.map(async dn => { for (const lang of LANGS) {
    const dev = DEVICES[dn], rep = { dev: dn, lang, topics: {}, contrast: [], fails: [] };
    if (!process.env.NO_TOPICS) for (const age of [3, 4, 5, 6, 7]) {
      const { ctx, page, errors } = await open(browser, dev);
      try {
        await page.goto(`${srv.url}?mute=1&seed=${20 + age}&age=${age}&lang=${lang}&novoice=1`);
        await until(page, () => window.CR && CR.debug && CR.debug.mode === 'title');
        await page.evaluate(() => CR.debug.startGame());
        const topics = await page.evaluate(() => CR.AGE_POOLS[CR.debug.world.age].slice());
        for (let i = 0; i < topics.length; i++) {
          const t = topics[i], m = i % 4;
          try {
            await page.evaluate(([m, t]) => { const w = CR.debug.world; CR.debug.setBot(false); w.levels[m] = t; w.startLevel(m); CR.debug.weather.setWeather(m, { instant: true }); CR.debug.setSpeed(4); }, [m, t]);
            await until(page, () => { const w = CR.debug.world; return w.state === 'round' && w.phase === 'play' && w.phaseTime > 0.4; });
            await page.evaluate(() => CR.debug.setBot(true, 1));
            await until(page, () => CR.debug.world.phase === 'wipe' || CR.debug.world.state !== 'round');
            await page.evaluate(() => CR.debug.setBot(false));
            await until(page, () => { const w = CR.debug.world; return w.state === 'round' && w.phase === 'play' && w.phaseTime > 0.5 && w.isles.filter(x => x.flight === w.flight).every(x => x.state === 'rest'); });
            await speed(page, 1); await page.waitForTimeout(700);
            const name = `t-${dn}-${lang}-a${age}-${t}`;
            await page.screenshot({ path: path.join(OUT, name + '.png') });
            const a = await audit(page);
            rep.topics[name] = { issues: a.issues, itemCss: a.itemCss, hitRcss: a.hitRcss, text: a.text, bubbleFont: a.bubbleFont, n: a.isles.length,
              things: await page.evaluate(() => CR.debug.world.isles.filter(i => i.state === 'rest').map(i => JSON.stringify(i.thing))) };
            // animals: let the bot land once to show a home badge
            if (t === 'animals') {
              await page.evaluate(() => { CR.debug.setBot(true, 1); CR.debug.setSpeed(1.5); });
              await until(page, () => CR.debug.world.isles.some(i => i.badge), null, 30000).catch(() => {});
              await page.waitForTimeout(600); await page.evaluate(() => CR.debug.setSpeed(0.1));
              await page.screenshot({ path: path.join(OUT, name + '-badge.png') });
              await page.evaluate(() => { CR.debug.setBot(false); CR.debug.setSpeed(1); });
            }
          } catch (e) { rep.fails.push(`age ${age} ${t}: ${e.message.split('\n')[0]}`); }
        }
      } catch (e) { rep.fails.push(`age ${age}: ${e.message.split('\n')[0]}`); }
      if (errors.length) rep.fails.push(...errors.slice(0, 5).map(e => `age ${age} console: ${e}`));
      await ctx.close();
    }
    if (lang === LANGS[0] && !process.env.NO_CONTRAST) {
      const { ctx, page } = await open(browser, dev);
      try {
        await page.goto(`${srv.url}?mute=1&seed=3&age=5&lang=${lang}&novoice=1`);
        await until(page, () => window.CR && CR.debug && CR.debug.mode === 'title');
        await page.evaluate(() => CR.debug.startGame());
        for (let m = 0; m < 4; m++) {
          await page.evaluate(m => { const w = CR.debug.world; CR.debug.setBot(false); w.levels[m] = 'colors'; w.startLevel(m); CR.debug.weather.setWeather(m, { instant: true }); CR.debug.setSpeed(6); }, m);
          for (let r = 0; r < 5; r++) {
            await until(page, () => { const w = CR.debug.world; return w.state === 'round' && w.phase === 'play' && w.phaseTime > 0.5 && w.isles.filter(x => x.flight === w.flight).every(x => x.state === 'rest'); }, null, 90000);
            await speed(page, 1); await page.waitForTimeout(600);
            rep.contrast.push(await samplePads(page));
            await page.screenshot({ path: path.join(OUT, `c-${dn}-m${m}-r${r}.png`) });
            await page.evaluate(() => { CR.debug.setBot(true, 1); CR.debug.setSpeed(6); });
            await until(page, () => CR.debug.world.phase === 'wipe' || CR.debug.world.state !== 'round', null, 90000);
            await page.evaluate(() => CR.debug.setBot(false));
            if (await page.evaluate(() => CR.debug.world.state !== 'round')) break;
          }
        }
      } catch (e) { rep.fails.push('contrast: ' + e.message.split('\n')[0]); }
      await ctx.close();
    }
    fs.writeFileSync(path.join(OUT, `topics-${dn}-${lang}.json`), JSON.stringify(rep, null, 1));
    console.log(dn, lang, 'fails', rep.fails.length, rep.fails.slice(0, 6).join(' | '));
  } }));
  await browser.close(); srv.close();
})();
