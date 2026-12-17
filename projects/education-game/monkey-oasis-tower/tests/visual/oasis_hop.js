// Visual QA: the super hop (Mimo at the apex grabbing the golden mango) + the finale baby camel, per device.
//   VQA_OUT=/scratch node tests/visual/oasis_hop.js
const path = require('path');
const V = require('./ot_lib');
const OUT = V.mk(path.join(process.env.VQA_OUT || path.join(__dirname, 'out'), 'hop'));
(async () => {
  await V.start();
  try {
    for (const dev of ['iphoneP', 'iphoneL', 'ipadP', 'ipadL']) for (const lang of ['en', 'vi']) {
      const { ctx, page } = await V.open(dev, `age=4&lang=${lang}`, { dpr: 1 });
      await page.evaluate(() => OT.debug.toAsk(0, 'colors', 2, 1));
      const info = await page.evaluate(() => { const D = OT.debug, w = D.world; D.finishTower();
        D.until(() => w.mimoHop && w.mimoHop.state === 'air', 6);
        let best = 1e9; for (let i = 0; i < 60; i++) { const dy = w.mimoHop ? w.mimoHop.dy : 0; if (dy > best + 0.5) break; best = Math.min(best, dy); D.adv(1 / 60); }
        return { dy: best, mango: w.mangoPose(1), hop: w.mimoHop && w.mimoHop.state }; });
      await V.settle(page, true); await V.shot(page, path.join(OUT, `${dev}-${lang}-hop-apex.png`));
      await page.evaluate(() => { const D = OT.debug, w = D.world; D.until(() => w._done && w._done.munch, 4); D.adv(0.25); });
      await V.settle(page, true); await V.shot(page, path.join(OUT, `${dev}-${lang}-munch.png`));
      const cam = [];
      for (const dt of [0.5, 0.6, 0.6]) {
        await page.evaluate(dt => OT.debug.adv(dt), dt); await V.sleep(dt * 1000);
        await V.shot(page, path.join(OUT, `${dev}-${lang}-camel-${cam.length}.png`)); cam.push(dt);
      }
      console.log(dev, lang, JSON.stringify(info));
      await ctx.close();
    }
  } catch (e) { console.error(e); process.exitCode = 1; } finally { await V.stop(); }
})();
