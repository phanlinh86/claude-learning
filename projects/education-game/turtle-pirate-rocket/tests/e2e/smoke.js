// Smoke test (Coco's Coconut Rocket): boot on iPhone portrait + landscape with no console errors, start a colour round, ONE REAL
// slingshot pull (CDP Input.dispatchTouchEvent: touchStart on CR.debug.rocketScreen(), 8 touchMoves to CR.debug.pullFor(answer),
// touchEnd) → 'grab', 'aimChange' on the answer, 'right', 'launch', 'dock' on THAT island within 2 px, then the rocket flies home
// ('home', 'pouch'); then ONE real tap on the next flight's right island (the tap path: 'right', 'aim', 'launch'); then a fast
// bot session (?speed=8&bot=1&autostart=1&mute=1) until the session-done screen. The bot bypasses the input layer, so the drag and
// the tap are the proof that fingers work.
//   node tests/e2e/smoke.js        (ONLY=iphone-portrait to run one device)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('./serve');
const OUT = path.join(__dirname, '..', 'out', 'smoke'); fs.mkdirSync(OUT, { recursive: true });
const DEVICES = [
  { name: 'iphone-portrait', viewport: { width: 393, height: 852 }, dpr: 3, ages: [4] },
  { name: 'iphone-landscape', viewport: { width: 852, height: 393 }, dpr: 3, ages: [3] }
];
const tp = (x, y) => [{ x: Math.round(x), y: Math.round(y), id: 1, radiusX: 8, radiusY: 8, force: 1 }];
const READY = () => { const w = CR.debug.world, a = CR.debug.answer(); return w.interactive && w.phase === 'play' && a && a.id != null && CR.debug.isleScreen(a.id) && w.phaseTime > 0.8 && w.isles.filter(m => m.flight === w.flight).every(m => m.state === 'rest'); };
(async () => {
  const srv = await serve();
  const browser = await chromium.launch();
  let fails = 0;
  for (const d of DEVICES) {
    if (process.env.ONLY && d.name !== process.env.ONLY) continue;
    const ctx = await browser.newContext({ viewport: d.viewport, deviceScaleFactor: d.dpr, isMobile: true, hasTouch: true });
    await ctx.addInitScript(() => { window.__ev = []; });
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    const errors = [];
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', e => errors.push(String(e)));
    page.on('response', r => { if (r.status() >= 400) errors.push('HTTP ' + r.status() + ' ' + r.url()); });
    page.on('crash', () => errors.push('PAGE CRASH'));
    try {
      await page.goto(srv.url + '?mute=1&seed=3&age=4');
      await page.waitForFunction(() => window.CR && CR.debug && CR.debug.mode === 'title', null, { timeout: 15000 });
      await page.waitForTimeout(600);
      await page.screenshot({ path: path.join(OUT, d.name + '-0-title.png') });
      const missing = await page.evaluate(() => CR.Assets.missing.slice());
      if (missing.length) errors.push('assets missing: ' + missing.join(', '));
      await page.evaluate(() => {
        CR.debug.startGame(); const w = CR.debug.world; w.levels[0] = 'colors'; w.startLevel(0); CR.debug.setSpeed(4);
        const o = w._emit; w._emit = function (e) { window.__ev.push(Object.assign({}, e)); return o.call(this, e); };
      });
      await page.waitForFunction(READY, null, { timeout: 30000 });
      await page.evaluate(() => CR.debug.setSpeed(1));
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(OUT, d.name + '-1-play.png') });
      // 1) a REAL slingshot pull: finger on the rocket, drag back opposite the right island, let go
      const a1 = await page.evaluate(() => { const id = CR.debug.answer().id; return { id, r: CR.debug.rocketScreen(), f: CR.debug.pullFor(id) }; });
      if (!a1.r || !a1.f) errors.push('no rocketScreen / pullFor: ' + JSON.stringify(a1));
      else {
        const n0 = await page.evaluate(() => window.__ev.length);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: tp(a1.r.x, a1.r.y) });
        for (let i = 1; i <= 8; i++) { const u = i / 8; await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: tp(a1.r.x + (a1.f.x - a1.r.x) * u, a1.r.y + (a1.f.y - a1.r.y) * u) }); await page.waitForTimeout(25); }
        await page.waitForTimeout(250);
        const pull = await page.evaluate(() => { const s = CR.debug.world.sling; return { grab: s.grab, aimId: s.aimId, stretch: s.stretch, pts: (CR.debug.world.aimPts || []).length }; });
        await page.screenshot({ path: path.join(OUT, d.name + '-2-pull.png') });
        if (!pull.grab || pull.aimId !== a1.id || !(pull.pts >= 10)) errors.push('the pull did not aim at the right island: ' + JSON.stringify({ pull, want: a1.id }));
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        try { await page.waitForFunction(n => window.__ev.slice(n).some(e => e.type === 'pouch'), n0, { timeout: 12000, polling: 50 }); } catch (e) { errors.push('the rocket never came home to the pouch'); }
        await page.screenshot({ path: path.join(OUT, d.name + '-3-home.png') });
        const seq = await page.evaluate(n => window.__ev.slice(n).map(e => ({ type: e.type, id: e.id, err: e.err, tap: e.tap })), n0);
        const order = seq.filter(e => ['grab', 'right', 'launch', 'dock', 'home', 'pouch'].includes(e.type)).map(e => e.type).join(',');
        if (order.indexOf('grab,right,launch,dock,home,pouch') < 0) errors.push('pull event order: ' + order);
        if (!seq.some(e => e.type === 'aimChange' && e.id === a1.id)) errors.push('no aimChange on the answer');
        const docked = seq.find(e => e.type === 'dock');
        if (!docked || docked.id !== a1.id || !(docked.err <= 2)) errors.push('docked on ' + JSON.stringify(docked) + ', not the aimed island ' + a1.id);
        if (seq.some(e => e.type === 'wrong' || e.type === 'plop')) errors.push('a wrong / plop on a right pull: ' + order);
      }
      // 2) a REAL tap on the next flight's right island (the tap path: the band pulls itself back)
      await page.evaluate(() => CR.debug.setSpeed(3));
      await page.waitForFunction(READY, null, { timeout: 30000 });
      await page.evaluate(() => CR.debug.setSpeed(1));
      const a2 = await page.evaluate(() => { const a = CR.debug.answer(); return { id: a.id, at: CR.debug.isleScreen(a.id), n: window.__ev.length }; });
      await page.touchscreen.tap(Math.round(a2.at.x), Math.round(a2.at.y));
      try { await page.waitForFunction(n => window.__ev.slice(n).some(e => e.type === 'dock'), a2.n, { timeout: 10000, polling: 50 }); } catch (e) { errors.push('the tapped flight never docked'); }
      const seq2 = await page.evaluate(n => window.__ev.slice(n).map(e => ({ type: e.type, id: e.id, err: e.err })), a2.n);
      const o2 = seq2.filter(e => ['right', 'aim', 'launch', 'dock'].includes(e.type)).map(e => e.type).join(',');
      if (o2.indexOf('right,aim,launch,dock') < 0) errors.push('tap event order: ' + o2);
      const dk2 = seq2.find(e => e.type === 'dock');
      if (!dk2 || dk2.id !== a2.id || !(dk2.err <= 2)) errors.push('tap: docked on ' + JSON.stringify(dk2) + ', not ' + a2.id);
      await page.waitForTimeout(150);
      await page.screenshot({ path: path.join(OUT, d.name + '-4-dock.png') });
      // fast bot sessions
      for (const age of d.ages) {
        await page.goto(srv.url + `?mute=1&seed=${10 + age}&age=${age}&speed=8&bot=1&autostart=1`);
        try {
          await page.waitForFunction(() => window.CR && CR.debug && CR.debug.mode === 'done', null, { timeout: 300000, polling: 250 });
          await page.waitForTimeout(1500);
          await page.screenshot({ path: path.join(OUT, `${d.name}-9-done-age${age}.png`) });
          const res = await page.evaluate(() => CR.debug.stats);
          console.log(`  ${d.name} age ${age}: rounds ${res.rounds}, right ${res.correct}, wrong ${res.wrong}, launches ${res.launches} (pull ${res.pullLaunches} / tap ${res.tapLaunches}), docks ${res.docks}, stamps ${res.stamps}, finales ${res.finales}, treasures ${res.treasures}, loops ${res.loops}, wipes ${res.wipes}, hints ${res.hints}, talks ${res.talks}, surprises ${res.surprises}`);
          if (!(res.rounds >= 12 && res.correct >= 24 && res.launches >= 24 && res.docks >= 24 && res.stamps >= 24 && res.finales >= 12 && res.talks >= 4 && res.pullLaunches > 0 && res.tapLaunches > 0)) errors.push('bot session too short: ' + JSON.stringify(res));
        } catch (e) { errors.push(`age ${age} session did not finish: ` + JSON.stringify(await page.evaluate(() => CR.debug.getState()))); }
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
