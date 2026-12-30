// Pirate-island visual QA close-ups at device DPR: clues per topic/age, every weather, hint glow, crab, SE landscape.
//   DPR=3 node tests/visual/pk_pirate_qa.js     → tests/visual/out/qa/*.png + qa.jsonl
const path = require('path'), fs = require('fs');
const V = require('./pk_lib');
const { OUT, mk, sleep, jl, open, shot, geom } = V;
const dir = mk(path.join(OUT, 'qa')), J = path.join(dir, 'qa.jsonl'); try { fs.unlinkSync(J); } catch (e) {}
const clearFx = async page => { await sleep(150); await page.evaluate(() => { const D = PK.debug; D.render().fx = []; if (D.world.fire) D.world.fire.power = 0; }); };
(async () => {
  await V.start();
  try {
    const jobs = [['iphoneP', 4, 'en', [[0, 'colors'], [1, 'shapes'], [2, 'count'], [3, 'animals']]],
      ['iphoneP', 3, 'vi', [[0, 'colors'], [1, 'shapes'], [2, 'size'], [3, 'animals']]],
      ['iphoneP', 5, 'en', [[0, 'shapes'], [1, 'count'], [2, 'letters'], [3, 'animals']]],
      ['iphoneP', 7, 'vi', [[0, 'initial'], [1, 'add'], [2, 'sub'], [3, 'oddeven']]],
      ['seL', 4, 'vi', [[0, 'colors'], [2, 'count']]],
      ['iphoneL', 5, 'en', [[1, 'count'], [2, 'colors']]]];
    for (const [dev, age, lang, list] of jobs) {
      const { ctx, page } = await open(dev, `age=${age}&lang=${lang}`, { seed: 21 + age });
      for (const [lv, topic] of list) {
        const ok = await page.evaluate(([lv, topic]) => PK.debug.toAsk(lv, topic, 3, 0), [lv, topic]);
        await clearFx(page); await sleep(300);
        const tag = `${dev}-a${age}-${lang}-L${lv}-${topic}`;
        await shot(page, path.join(dir, tag + '.png'));
        jl(J, { tag, ok, g: await geom(page) });
      }
      if (dev === 'iphoneP' && age === 4) {
        // hint glow after two misses, then a wrong peek boo, Talk
        await page.evaluate(() => { const D = PK.debug, w = D.world; D.toAsk(0, 'colors', 2, 0); D.tap(D.wrongId()); D.until(() => w.phase === 'ask' && !w._locked(), 5); D.tap(D.wrongId()); D.until(() => w.phase === 'ask' && !w._locked(), 5); D.adv(0.4); });
        await clearFx(page); await sleep(250); await shot(page, path.join(dir, `${dev}-hint.png`));
        await page.evaluate(() => { const D = PK.debug, w = D.world; w._startTalk(); });
        await sleep(900); await shot(page, path.join(dir, `${dev}-talk.png`));
      }
      await ctx.close(); console.log('qa', dev, age, lang);
    }
  } finally { await V.stop(); }
})();
