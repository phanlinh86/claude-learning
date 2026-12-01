// Smoke test (Bobo's Jungle Rocket): boot on iPhone portrait + landscape with no console errors, start a colour round, ONE REAL
// touch tap (page.touchscreen.tap) on the right isle at BJ.debug.isleScreen(answer) → 'right', 'aim', 'launch', 'dock' on THAT
// isle (the bot bypasses the input layer, so this is the proof that fingers work), then a fast bot session
// (?speed=8&bot=1&autostart=1&mute=1) until the session-done screen.
//   node tests/e2e/smoke.js        (ONLY=iphone-portrait to run one device)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('./serve');
const OUT = path.join(__dirname, '..', 'out', 'smoke'); fs.mkdirSync(OUT, { recursive: true });
const DEVICES = [
  { name: 'iphone-portrait', viewport: { width: 393, height: 852 }, dpr: 3, ages: [4] },
  { name: 'iphone-landscape', viewport: { width: 852, height: 393 }, dpr: 3, ages: [3] }
];
const evCount = (page, type) => page.evaluate(t => BJ.debug.events.filter(e => e.type === t).length, type);
(async () => {
  const srv = await serve();
  const browser = await chromium.launch();
  let fails = 0;
  for (const d of DEVICES) {
    if (process.env.ONLY && d.name !== process.env.ONLY) continue;
    const ctx = await browser.newContext({ viewport: d.viewport, deviceScaleFactor: d.dpr, isMobile: true, hasTouch: true });
    await ctx.addInitScript(() => { window.__ev = []; });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', e => errors.push(String(e)));
    page.on('response', r => { if (r.status() >= 400) errors.push('HTTP ' + r.status() + ' ' + r.url()); });
    page.on('crash', () => errors.push('PAGE CRASH'));
    try {
      await page.goto(srv.url + '?mute=1&seed=3&age=4');
      await page.waitForFunction(() => window.BJ && BJ.debug && BJ.debug.mode === 'title', null, { timeout: 15000 });
      await page.waitForTimeout(600);
      await page.screenshot({ path: path.join(OUT, d.name + '-0-title.png') });
      const missing = await page.evaluate(() => BJ.Assets.missing.slice());
      if (missing.length) errors.push('assets missing: ' + missing.join(', '));
      await page.evaluate(() => {
        BJ.debug.startGame(); const w = BJ.debug.world; w.levels[0] = 'colors'; w.startLevel(0); BJ.debug.setSpeed(4);
        const o = w._emit; w._emit = function (e) { window.__ev.push(Object.assign({}, e)); return o.call(this, e); };
      });
      await page.waitForFunction(() => { const w = BJ.debug.world, a = BJ.debug.answer(); return w.interactive && w.phase === 'play' && a && a.id != null && BJ.debug.isleScreen(a.id) && w.phaseTime > 0.8; }, null, { timeout: 20000 });
      await page.evaluate(() => BJ.debug.setSpeed(1));
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(OUT, d.name + '-1-play.png') });
      // a real touch tap on the right isle (where its hit circle is right now: the isles hover)
      const a1 = await page.evaluate(() => { const a = BJ.debug.answer(); return { id: a.id, at: BJ.debug.isleScreen(a.id) }; });
      const right0 = await evCount(page, 'right'), dock0 = await evCount(page, 'dock');
      await page.touchscreen.tap(Math.round(a1.at.x), Math.round(a1.at.y));
      await page.waitForTimeout(200);
      if (await evCount(page, 'right') <= right0) errors.push('real tap on the right isle gave no right event: ' + JSON.stringify(a1));
      try { await page.waitForFunction(() => BJ.debug.world.phase === 'flight' && BJ.debug.world.phaseTime > 0.6, null, { timeout: 8000, polling: 50 }); await page.screenshot({ path: path.join(OUT, d.name + '-2-flight.png') }); }
      catch (e) { errors.push('the flight never started: ' + JSON.stringify(await page.evaluate(() => BJ.debug.getState().phase))); }
      try { await page.waitForFunction(n => BJ.debug.events.filter(e => e.type === 'dock').length > n, dock0, { timeout: 10000 }); }
      catch (e) { errors.push('the rocket never docked'); }
      await page.waitForTimeout(150);
      await page.screenshot({ path: path.join(OUT, d.name + '-3-dock.png') });
      const seq = await page.evaluate(() => window.__ev.map(e => ({ type: e.type, id: e.id, err: e.err })));
      const order = seq.filter(e => ['right', 'aim', 'launch', 'dock'].includes(e.type)).map(e => e.type).join(',');
      if (order.indexOf('right,aim,launch,dock') < 0) errors.push('event order: ' + order);
      const docked = seq.find(e => e.type === 'dock');
      if (!docked || docked.id !== a1.id || !(docked.err <= 2)) errors.push('docked on ' + JSON.stringify(docked) + ', not the tapped isle ' + a1.id);
      // fast bot sessions
      for (const age of d.ages) {
        await page.goto(srv.url + `?mute=1&seed=${10 + age}&age=${age}&speed=8&bot=1&autostart=1`);
        try {
          await page.waitForFunction(() => window.BJ && BJ.debug && BJ.debug.mode === 'done', null, { timeout: 300000, polling: 250 });
          await page.waitForTimeout(1500);
          await page.screenshot({ path: path.join(OUT, `${d.name}-9-done-age${age}.png`) });
          const res = await page.evaluate(() => BJ.debug.stats);
          console.log(`  ${d.name} age ${age}: rounds ${res.rounds}, right ${res.correct}, wrong ${res.wrong}, launches ${res.launches}, docks ${res.docks}, lanterns ${res.lanterns}, finales ${res.finales}, loops ${res.loops}, wipes ${res.wipes}, hints ${res.hints}, talks ${res.talks}, surprises ${res.surprises}`);
          if (!(res.rounds >= 12 && res.correct >= 24 && res.launches >= 24 && res.docks >= 24 && res.lanterns >= 24 && res.finales >= 12 && res.talks >= 4)) errors.push('bot session too short: ' + JSON.stringify(res));
        } catch (e) { errors.push(`age ${age} session did not finish: ` + JSON.stringify(await page.evaluate(() => BJ.debug.getState()))); }
      }
    } catch (e) { errors.push('exception: ' + (e && e.message)); }
    const ok = errors.length === 0;
    if (!ok) fails++;
    console.log((ok ? 'PASS ' : 'FAIL ') + d.name, ok ? '' : errors.slice(0, 5).join(' | '));
    await ctx.close();
  }
  await browser.close(); srv.close();
  process.exit(fails ? 1 : 0);
})();
