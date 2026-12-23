// Extra visual QA shots (candy village): hint glow, mid-peek, wrong pop per time of day; iPhone L/P VI with notch.
//   node tests/visual/kh_extra.js  → tests/out/visual/extra/*.png
const path = require('path'); const V = require('./kh_lib');
(async () => {
  await V.start(); const dir = V.mk(path.join(V.OUT, 'extra'));
  try {
    for (const dev of ['iphoneP', 'iphoneL', 'ipadP', 'ipadL']) for (const lv of [0, 1, 2, 3]) {
      const lang = lv % 2 ? 'vi' : 'en';
      const { ctx, page } = await V.open(dev, `age=4&lang=${lang}`, { seed: 21 });
      await page.evaluate(lv => KH.debug.toAsk(lv, 'colors', 3, 0), lv);
      const cl = async () => { await V.sleep(150); await page.evaluate(() => { KH.debug.render().fx = []; }); await V.sleep(200); };
      await page.evaluate(() => { const D = KH.debug, w = D.world; w.hint(); D.adv(0.8); });
      await cl(); await V.shot(page, path.join(dir, `${dev}-L${lv}-${lang}-hint.png`));
      await page.evaluate(() => { const D = KH.debug, w = D.world; D.adv(4.5); D.tap(D.wrongId()); D.adv(0.3); });
      await cl(); await V.shot(page, path.join(dir, `${dev}-L${lv}-${lang}-wrongpop.png`));
      await page.evaluate(() => { const D = KH.debug, w = D.world; D.until(() => w.phase === 'ask' && w.places.every(p => p.open < 0.05) && !w._locked(), 5); D.adv(0.1); D.tapAnswer(); D.adv(0.12); });
      await cl(); await V.shot(page, path.join(dir, `${dev}-L${lv}-${lang}-midpeek.png`));
      await ctx.close(); console.log(dev, lv);
    }
  } finally { await V.stop(); }
})();
