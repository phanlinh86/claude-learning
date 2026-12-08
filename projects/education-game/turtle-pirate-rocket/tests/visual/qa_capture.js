// Visual QA (report-only): every screen × device × language for Coco's Coconut Rocket.
//   DEV=ip,il,ap,al,se,wd LANGS=en,vi node tests/visual/qa_capture.js
// Screens → docs/reports/visual/<dev>-<lang>-<name>.png, geometry audit → docs/reports/visual/qa-<dev>-<lang>.json
const Q = require('./qa_common');
const { path, fs, OUT, DEVICES, open, until, freeze, speed, audit } = Q;
const DEVS = (process.env.DEV || 'ip,il,ap,al,se,wd').split(',');
const LANGS = (process.env.LANGS || 'en,vi').split(',');
const TOPIC = ['colors', 'shapes', 'count', 'animals'];
const FULL = (process.env.FULL || '0,3').split(',').map(Number);   // moods with finale / loop / wipe

(async () => {
  const srv = await Q.serve();
  const browser = await Q.chromium.launch();
  await Promise.all(DEVS.map(async dn => { for (const lang of LANGS) {
    const dev = DEVICES[dn], rep = { dev: dn, lang, shots: {}, fails: [] };
    const { ctx, page, errors } = await open(browser, dev);
    const shot = async (name, aud = true) => {
      await page.screenshot({ path: path.join(OUT, `${dn}-${lang}-${name}.png`) });
      rep.shots[name] = aud ? await audit(page) : {};
    };
    const step = async (label, fn) => { try { await fn(); } catch (e) { rep.fails.push(`${label}: ${e.message.split('\n')[0]}`); try { await page.screenshot({ path: path.join(OUT, `${dn}-${lang}-${label}-FAIL.png`) }); } catch (_) {} await speed(page, 1).catch(() => {}); } };
    try {
      await page.goto(`${srv.url}?mute=1&seed=5&age=4&lang=${lang}&novoice=1`);
      await until(page, () => window.CR && CR.debug && CR.debug.mode === 'title');
      await page.waitForTimeout(1400);
      await step('title', async () => { await shot('title', false); rep.title = await Q.domAudit(page, 'scrTitle'); });
      await step('settings', async () => { await page.evaluate(() => CR.UI.only('scrSettings')); await page.waitForTimeout(500); await shot('settings', false); rep.settings = await Q.domAudit(page, 'scrSettings'); await page.evaluate(() => CR.UI.only('scrTitle')); });
      // chapter banner (intro)
      await step('banner', async () => {
        await page.evaluate(() => CR.debug.startGame());
        await until(page, () => CR.debug.world.state === 'intro' && CR.debug.world.stateTime > 0.9);
        await freeze(page); await shot('banner');
        await speed(page, 1);
      });
      for (let mood = 0; mood < 4; mood++) {
        const tg = `m${mood}`;
        await step(`${tg}-play`, async () => {
          await page.evaluate(([m, t]) => { CR.debug.setBot(false); const w = CR.debug.world; w.levels[m] = t; w.startLevel(m); CR.debug.weather.setWeather(m, { instant: true }); CR.debug.setSpeed(4); }, [mood, TOPIC[mood]]);
          await until(page, () => { const w = CR.debug.world; return w.state === 'round' && w.phase === 'play' && w.phaseTime > 0.6 && w.isles.filter(m => m.flight === w.flight).every(m => m.state === 'rest'); });
          await speed(page, 1); await page.waitForTimeout(900);
          await shot(`${tg}-play`);
          rep.shots[`${tg}-play`].pads = await Q.samplePads(page);
        });
        if (mood === 0) await step('pause', async () => {
          await page.locator('#btnPause').tap(); await page.waitForTimeout(500);
          await shot('pause', false); rep.pause = await Q.domAudit(page, 'scrPause');
          await page.locator('#btnResume').tap(); await page.waitForTimeout(600);
        });
        // surprise visit (parrot / dolphin / fish)
        if (mood !== 2) await step(`${tg}-surprise`, async () => {
          const type = ['toucan', 'gibbon', null, 'fireflies'][mood];
          await page.evaluate(t => { const w = CR.debug.world; w.toucan = null; w.gibbon = null; w.fireflies = null; w.surprise = t; w._spawnSurprise(); }, type);
          await page.waitForTimeout(mood === 1 ? 1400 : 2200); await freeze(page);
          await shot(`${tg}-surprise`);
          rep.shots[`${tg}-surprise`].sur = await page.evaluate(() => { const w = CR.debug.world; const p = o => o && { x: Math.round(o.x), y: Math.round(o.y), state: o.state }; return { type: w.surprise, toucan: p(w.toucan), gibbon: p(w.gibbon), fireflies: p(w.fireflies) }; });
          await speed(page, 1);
        });
        // a pull towards the right island (the arc snaps gold) → flight → landing → stamp
        await step(`${tg}-pull`, async () => {
          await until(page, () => { const w = CR.debug.world; return w.phase === 'play' && w.isles.some(m => m.state === 'rest'); });
          await page.evaluate(() => { const w = CR.debug.world, id = w.answer().id, h = w.rocketHit(), f = w.pullFor(id); w.pointerDown(h.x, h.y); for (let i = 1; i <= 8; i++) w.pointerMove(h.x + (f.x - h.x) * i / 8, h.y + (f.y - h.y) * i / 8); });
          await page.waitForTimeout(600); await freeze(page);
          await shot(`${tg}-pull`);
          rep.shots[`${tg}-pull`].sling = await Q.slingInfo(page);
          await page.evaluate(() => { CR.debug.setSpeed(1); const w = CR.debug.world, f = w.pullFor(w.sling.aimId || w.answer().id); w.pointerUp(f.x, f.y); });
          await until(page, () => CR.debug.world.phase === 'flight' && CR.debug.world.phaseTime > 0.45);
          await freeze(page); await shot(`${tg}-flight`);
          await speed(page, 1);
          await until(page, () => CR.debug.events.slice(-6).some(e => e.type === 'dock'));
          await page.waitForTimeout(250); await freeze(page); await shot(`${tg}-landing`);
          await speed(page, 1);
          await until(page, () => CR.debug.events.slice(-8).some(e => e.type === 'garland'));
          await page.waitForTimeout(450); await freeze(page); await shot(`${tg}-stamp`);
          await speed(page, 1);
        });
        if (mood === 0) await step('wrong', async () => {   // a wrong release: lands, wobbles
          await until(page, () => { const w = CR.debug.world; return w.phase === 'play' && w.isles.filter(m => m.state === 'rest').length >= 2 && w.phaseTime > 0.3; }, null, 30000);
          await page.evaluate(() => { const w = CR.debug.world, a = w.answer().id, other = w.isles.find(m => m.state === 'rest' && m.id !== a); const h = w.rocketHit(), f = w.pullFor(other.id); w.pointerDown(h.x, h.y); for (let i = 1; i <= 8; i++) w.pointerMove(h.x + (f.x - h.x) * i / 8, h.y + (f.y - h.y) * i / 8); w.pointerUp(f.x, f.y); });
          await until(page, () => CR.debug.events.slice(-6).some(e => e.type === 'wrong'), null, 20000);
          await page.waitForTimeout(200); await freeze(page); await shot('m0-wrong'); await speed(page, 1);
        });
        if (FULL.includes(mood)) await step(`${tg}-finale`, async () => {
          await page.evaluate(() => { CR.debug.setBot(true, 1); CR.debug.setSpeed(1.5); });
          await until(page, () => { const w = CR.debug.world; return w.flight >= 2 && w.phase === 'play' && w.phaseTime > 0.4; }, null, 40000).catch(() => {});
          if (await page.evaluate(() => CR.debug.world.phase === 'play')) { await freeze(page); await shot(`${tg}-sandbars`); await speed(page, 2); }
          await until(page, () => { const F = CR.debug.world.finale; return F && ((F.phase === 'route' && F.x > 0.5) || F.phase === 'loop' || F.phase === 'burst'); }, null, 60000);
          await freeze(page); await shot(`${tg}-finale`); await speed(page, 1);
          await until(page, () => CR.debug.world.rocket.state === 'loop' || (CR.debug.world.finale && CR.debug.world.finale.phase === 'loop'));
          await page.waitForTimeout(700); await freeze(page); await shot(`${tg}-loop`); rep.shots[`${tg}-loop`].sling = await Q.slingInfo(page); await speed(page, 2);
          await until(page, () => { const w = CR.debug.world; return w.wipe && w.wipe.t > 0.3 && w.wipe.t < 0.6; });
          await freeze(page); await shot(`${tg}-wipe`, false); await speed(page, 1);
          await page.evaluate(() => CR.debug.setBot(false));
        });
      }
      // extreme pull angles (sunny): rocket / Coco / band alignment, rocket on screen
      await step('angles', async () => {
        await page.evaluate(() => { CR.debug.setBot(false); const w = CR.debug.world; w.levels[0] = 'colors'; w.startLevel(0); CR.debug.weather.setWeather(0, { instant: true }); CR.debug.setSpeed(4); });
        await until(page, () => { const w = CR.debug.world; return w.state === 'round' && w.phase === 'play' && w.phaseTime > 0.6; });
        await speed(page, 1);
        const angs = [['down', 90], ['downL', 135], ['downR', 45], ['left', 180], ['right', 0], ['upL', 220], ['upR', -40]];
        rep.angles = {};
        for (const [nm, deg] of angs) {
          await page.evaluate(d => { const w = CR.debug.world, h = w.rocketHit(), L = w.layout, a = d * Math.PI / 180, R = L.maxPull * 1.6; w.pointerDown(h.x, h.y); for (let i = 1; i <= 10; i++) w.pointerMove(h.x + Math.cos(a) * R * i / 10, h.y + Math.sin(a) * R * i / 10); }, deg);
          await page.waitForTimeout(450); await freeze(page);
          await shot(`pull-${nm}`); rep.angles[nm] = await Q.slingInfo(page);
          await page.evaluate(() => { CR.debug.setSpeed(1); CR.debug.world.pointerCancel(); });
          await page.waitForTimeout(900);
        }
      });
      if (!process.env.SKIP_END) await step('talk', async () => {
        await page.evaluate(() => { CR.debug.setBot(false); const w = CR.debug.world; w.startLevel(1); CR.debug.weather.setWeather(1, { instant: true }); w._startTalk(); CR.debug.setSpeed(1); });
        await until(page, () => CR.debug.mode === 'talk');
        await page.waitForTimeout(1300); await shot('talk', false); rep.talk = await Q.domAudit(page, 'scrTalk');
      });
      if (!process.env.SKIP_END) await step('done', async () => {
        await page.evaluate(() => { CR.UI.only(null); CR.debug.startGame(); const w = CR.debug.world; w.startLevel(3); CR.debug.weather.setWeather(3, { instant: true }); CR.debug.setBot(true, 1); CR.debug.setSpeed(10); });
        await until(page, () => CR.debug.mode === 'done', null, 300000);
        await speed(page, 1); await page.waitForTimeout(2600); await shot('done', false); rep.done = await Q.domAudit(page, 'scrDone');
      });
    } catch (e) { rep.fails.push('fatal: ' + e.message.split('\n')[0]); }
    rep.errors = errors.slice(0, 20);
    fs.writeFileSync(path.join(OUT, `qa-${dn}-${lang}.json`), JSON.stringify(rep, null, 1));
    console.log(dn, lang, 'fails', rep.fails.length, rep.fails.join(' | '), 'errors', errors.length);
    await ctx.close();
  } }));
  await browser.close(); srv.close();
})();
