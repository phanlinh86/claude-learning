// Visual QA (report-only): extreme pull angles — rocket / Coco / band alignment and the rocket kept on screen; plus a tap-path aim
// and a plop.   DEV=ip,il,ap,al,se,wd node tests/visual/qa_angles.js  → docs/reports/visual/<dev>-pull-<angle>.png, angles-<dev>.json
const Q = require('./qa_common');
const { path, fs, OUT, DEVICES, open, until, freeze, speed, slingInfo, audit } = Q;
const DEVS = (process.env.DEV || 'ip,il,ap,al,se,wd').split(',');
const ANGS = [['down', 90], ['downL', 135], ['downR', 45], ['left', 180], ['right', 0], ['upL', 220], ['upR', -40], ['farDown', 90, 4]];

(async () => {
  const srv = await Q.serve();
  const browser = await Q.chromium.launch();
  for (const dn of DEVS) {
    const dev = DEVICES[dn], rep = { dev: dn, angles: {}, fails: [] };
    const { ctx, page } = await open(browser, dev);
    try {
      await page.goto(`${srv.url}?mute=1&seed=9&age=4&lang=en&novoice=1`);
      await until(page, () => window.CR && CR.debug && CR.debug.mode === 'title');
      await page.evaluate(() => { CR.debug.startGame(); CR.debug.setSpeed(4); });
      await until(page, () => { const w = CR.debug.world; return w.state === 'round' && w.phase === 'play' && w.phaseTime > 0.6 && w.isles.filter(x => x.flight === w.flight).every(x => x.state === 'rest'); });
      await speed(page, 1);
      for (const [nm, deg, k] of ANGS) {
        await page.evaluate(([d, k]) => { const w = CR.debug.world, h = w.rocketHit(), L = w.layout, a = d * Math.PI / 180, R = L.maxPull * (k || 1.6); w.pointerDown(h.x, h.y); for (let i = 1; i <= 10; i++) w.pointerMove(h.x + Math.cos(a) * R * i / 10, h.y + Math.sin(a) * R * i / 10); }, [deg, k]);
        await page.waitForTimeout(450); await freeze(page);
        await page.screenshot({ path: path.join(OUT, `${dn}-pull-${nm}.png`) });
        rep.angles[nm] = await slingInfo(page);
        await page.evaluate(() => { CR.debug.setSpeed(1); CR.debug.world.pointerCancel(); });
        await page.waitForTimeout(900);
      }
      // the tap path (band pulls itself back), mid-aim
      await page.evaluate(() => { const w = CR.debug.world, h = w.isleHit(w.answer().id); w.pointerDown(h.x, h.y); w.pointerUp(h.x, h.y); });
      await until(page, () => CR.debug.world.phase === 'aim' && CR.debug.world.phaseTime > 0.6);
      await freeze(page); await page.screenshot({ path: path.join(OUT, `${dn}-tapaim.png`) }); rep.tapaim = await slingInfo(page);
      await speed(page, 1);
      // a plop: release aimed at nothing (straight right)
      await until(page, () => { const w = CR.debug.world; return w.phase === 'play' && w.rocket.state !== 'fly' && w.phaseTime > 0.5; }, null, 30000);
      await page.evaluate(() => { const w = CR.debug.world, h = w.rocketHit(), L = w.layout; w.pointerDown(h.x, h.y); for (let i = 1; i <= 8; i++) w.pointerMove(h.x + L.maxPull * i / 8, h.y); w.pointerUp(h.x + L.maxPull, h.y); });
      await page.waitForTimeout(700); await freeze(page); await page.screenshot({ path: path.join(OUT, `${dn}-plop.png`) });
      rep.plop = await audit(page);
    } catch (e) { rep.fails.push(e.message.split('\n')[0]); }
    fs.writeFileSync(path.join(OUT, `angles-${dn}.json`), JSON.stringify(rep, null, 1));
    console.log(dn, 'fails', rep.fails.join(' | '));
    await ctx.close();
  }
  await browser.close(); srv.close();
})();
