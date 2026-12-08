// Visual QA (report-only): Talk time on every device — timed screenshots (0.6 / 1.3 / 3 s) + the panel's computed visibility.
//   DEV=ap LANGS=vi node tests/visual/qa_talk.js
const Q = require('./qa_common');
const { path, fs, OUT, DEVICES, open, until } = Q;
const DEVS = (process.env.DEV || 'ip,il,ap,al,se,wd').split(','), LANGS = (process.env.LANGS || 'en,vi').split(',');
(async () => {
  const srv = await Q.serve(); const browser = await Q.chromium.launch(); const rep = {};
  for (const dn of DEVS) for (const lang of LANGS) {
    const { ctx, page } = await open(browser, DEVICES[dn]);
    await page.goto(`${srv.url}?mute=1&seed=5&age=4&lang=${lang}&novoice=1`);
    await until(page, () => window.CR && CR.debug && CR.debug.mode === 'title');
    await page.evaluate(() => { CR.debug.startGame(); const w = CR.debug.world; w.startLevel(1); CR.debug.weather.setWeather(1, { instant: true }); });
    await until(page, () => CR.debug.world.state === 'round');
    await page.evaluate(() => CR.debug.world._startTalk());
    await until(page, () => CR.debug.mode === 'talk');
    const t0 = Date.now(); rep[`${dn}-${lang}`] = [];
    for (const ms of [600, 1300, 3000]) {
      await page.waitForTimeout(ms - (Date.now() - t0));
      await page.screenshot({ path: path.join(OUT, `talk-${dn}-${lang}-${ms}.png`) });
      rep[`${dn}-${lang}`].push(await page.evaluate(() => { const s = document.getElementById('scrTalk'), p = s.querySelector('.panel') || s.firstElementChild, cs = getComputedStyle(s), pc = getComputedStyle(p), r = p.getBoundingClientRect();
        return { cls: s.className, disp: cs.display, op: cs.opacity, vis: cs.visibility, pOp: pc.opacity, pTf: pc.transform, anim: pc.animationName + ' ' + pc.animationPlayState, r: [r.left, r.top, r.width, r.height].map(Math.round), z: cs.zIndex, mode: CR.debug.mode }; }));
    }
    await ctx.close();
  }
  fs.writeFileSync(path.join(OUT, 'talk-timing.json'), JSON.stringify(rep, null, 1)); console.log(JSON.stringify(rep));
  await browser.close(); srv.close();
})();
