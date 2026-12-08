// Integration screenshots for docs/reports/screens/ (deviceScaleFactor 1, notch insets): title, each mood mid-round, a pull with
// the aim arc, a landing, the finale, Talk time and the session-done screen — on iPhone portrait and iPad landscape.
//   node tests/visual/report_shots.js          (ONLY=ip|al, MOODS=0,1,2,3)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('../e2e/serve');
const OUT = path.join(__dirname, '..', '..', 'docs', 'reports', 'screens'); fs.mkdirSync(OUT, { recursive: true });
const DEVICES = [
  { name: 'iphone-portrait', short: 'ip', viewport: { width: 393, height: 852 }, notch: { t: 59, r: 0, b: 34, l: 0 } },
  { name: 'ipad-landscape', short: 'al', viewport: { width: 1180, height: 820 }, notch: { t: 24, r: 0, b: 20, l: 0 } }
];
const MOODS = (process.env.MOODS || '0,1,2,3').split(',').map(Number);
const TOPIC = ['colors', 'shapes', 'count', 'animals'];
(async () => {
  const srv = await serve();
  const browser = await chromium.launch();
  const errors = [];
  for (const d of DEVICES) {
    if (process.env.ONLY && !process.env.ONLY.split(',').includes(d.short)) continue;
    const ctx = await browser.newContext({ viewport: d.viewport, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await ctx.addInitScript(n => {
      document.addEventListener('DOMContentLoaded', () => {
        const st = document.createElement('style');
        st.textContent = `:root { --sa-t: ${n.t}px !important; --sa-r: ${n.r}px !important; --sa-b: ${n.b}px !important; --sa-l: ${n.l}px !important; }`;
        document.head.appendChild(st);
      });
    }, d.notch);
    const page = await ctx.newPage();
    page.on('console', m => { if (m.type() === 'error') errors.push(d.short + ' console: ' + m.text()); });
    page.on('pageerror', e => errors.push(d.short + ' pageerror: ' + String(e)));
    const shot = name => page.screenshot({ path: path.join(OUT, `${d.short}-${name}.png`) });
    const until = (fn, arg, t = 90000) => page.waitForFunction(fn, arg, { timeout: t, polling: 'raf' });
    const freeze = async () => { await page.evaluate(() => CR.debug.setSpeed(0.0001)); await page.waitForTimeout(200); };
    for (const mood of MOODS) {
      await page.goto(`${srv.url}?mute=1&seed=${5 + mood}&age=4&lang=en`);
      await until(() => window.CR && CR.debug && CR.debug.mode === 'title');
      if (mood === 0) { await page.waitForTimeout(1200); await shot('title'); }
      await page.evaluate(([m, t]) => {
        CR.debug.startGame(); const w = CR.debug.world; w.levels[m] = t; w.startLevel(m);
        CR.debug.weather.setWeather(m, { instant: true }); CR.debug.setSpeed(4);
      }, [mood, TOPIC[mood]]);
      try {
        await until(() => { const w = CR.debug.world; return w.state === 'round' && w.phase === 'play' && w.phaseTime > 0.8 && w.isles.filter(m => m.flight === w.flight).every(m => m.state === 'rest'); });
        await page.evaluate(() => CR.debug.setSpeed(1)); await page.waitForTimeout(1500);
        await shot(`m${mood}-play`);
        if (mood === 0 || mood === 2) {
          // a pull in progress: the finger on the rocket, dragged back opposite the right island (the arc snaps gold)
          await page.evaluate(() => { const w = CR.debug.world, id = w.answer().id, h = w.rocketHit(), f = w.pullFor(id); w.pointerDown(h.x, h.y); for (let i = 1; i <= 6; i++) w.pointerMove(h.x + (f.x - h.x) * i / 6, h.y + (f.y - h.y) * i / 6); });
          await page.waitForTimeout(500); await freeze();
          await shot(`m${mood}-pull`);
          await page.evaluate(() => { CR.debug.setSpeed(1); const w = CR.debug.world, f = w.pullFor(w.sling.aimId || w.answer().id); w.pointerUp(f.x, f.y); });
          await until(() => CR.debug.world.phase === 'flight' && CR.debug.world.phaseTime > 0.5);
          await freeze(); await shot(`m${mood}-flight`);
          await page.evaluate(() => CR.debug.setSpeed(1));
          await until(() => CR.debug.events.some(e => e.type === 'dock'));
          await page.waitForTimeout(300); await freeze();
          await shot(`m${mood}-landing`);
          await page.evaluate(() => CR.debug.setSpeed(1));
          await until(() => CR.debug.events.some(e => e.type === 'garland'));
          await page.waitForTimeout(500); await shot(`m${mood}-stamp`);
          // the bot finishes the round: the finale (lit trail, counted stamps, the route to the X)
          await page.evaluate(() => { CR.debug.setBot(true, 1); CR.debug.setSpeed(2); });
          await until(() => { const F = CR.debug.world.finale; return F && (F.phase === 'route' || F.phase === 'loop') && F.x > 0.7; });
          await freeze(); await shot(`m${mood}-finale`);
          await page.evaluate(() => CR.debug.setSpeed(1));
          await until(() => CR.debug.world.finale && CR.debug.world.finale.phase === 'loop' && CR.debug.world.phaseTime > 0);
          await page.waitForTimeout(800); await freeze(); await shot(`m${mood}-loop`);
          await page.evaluate(() => { CR.debug.setBot(false); CR.debug.setSpeed(1); });
        }
        if (mood === 1) {   // Talk time
          await page.evaluate(() => { CR.debug.setBot(true, 1); CR.debug.setSpeed(8); });
          await until(() => CR.debug.world.state === 'talk' && !CR.debug.world.talkAnswered, null, 200000);
          await page.evaluate(() => { CR.debug.setBot(false); CR.debug.setSpeed(1); }); await page.waitForTimeout(1200);
          await shot('talk');
        }
        if (mood === 3) {   // the celebration
          await page.evaluate(() => { CR.debug.setBot(true, 1); CR.debug.setSpeed(10); });
          await until(() => CR.debug.mode === 'done', null, 300000);
          await page.evaluate(() => CR.debug.setSpeed(1)); await page.waitForTimeout(2600);
          await shot('done');
        }
      } catch (e) { errors.push(`${d.short} mood ${mood}: ${e.message.split('\n')[0]}`); await shot(`m${mood}-fail`); }
    }
    await ctx.close();
  }
  await browser.close(); srv.close();
  console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'screens ok → ' + OUT);
  process.exit(errors.length ? 1 : 0);
})();
