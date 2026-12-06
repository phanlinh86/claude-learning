// Visual QA extras (report-only): rain mood (Nana's leaf umbrella crop), breezy windmill wheel (2 frames + crop + angle),
// train drive-in / drive-off frame sequence, per device with notch insets.   node tests/visual/qa_extra.js -> tests/out/visual/extra/
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs'); const serve = require('../e2e/serve');
const OUT = path.join(__dirname, '..', 'out', 'visual', 'extra'); fs.mkdirSync(OUT, { recursive: true });
const DEVS = { 'ip-p': [393, 852, 47, 0, 34, 0], 'ip-l': [852, 393, 0, 47, 21, 47], 'pad-p': [820, 1180, 24, 0, 20, 0], 'pad-l': [1180, 820, 24, 0, 20, 0] };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const srv = await serve(), b = await chromium.launch(); const info = {};
  for (const [dev, d] of Object.entries(DEVS)) {
    const ctx = await b.newContext({ viewport: { width: d[0], height: d[1] }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(String(e)));
    await page.goto(srv.url + `?mute=1&novoice=1&seed=11&age=4&lang=${process.env.LANG_ || 'en'}`);
    await page.waitForFunction(() => window.FW && FW.debug && FW.debug.mode === 'title');
    await page.addStyleTag({ content: `:root{--sa-t:${d[2]}px!important;--sa-r:${d[3]}px!important;--sa-b:${d[4]}px!important;--sa-l:${d[5]}px!important}` });
    await page.evaluate(() => dispatchEvent(new Event('resize'))); await sleep(500);
    await page.evaluate(() => FW.debug.startGame());
    const shot = (n, clip) => page.screenshot({ path: path.join(OUT, `${dev}-${n}.png`), clip });
    const css = (x, y) => page.evaluate(([x, y]) => FW.debug.toScreen(x, y), [x, y]);
    for (const lv of [1, 2]) {
      await page.evaluate(lv => { const w = FW.debug.world; w.levels[lv] = 'colors'; w.startLevel(lv); FW.debug.setSpeed(1); w.chick = null; w._chickNext = -1; w.bubbles = []; w._bubbleNext = -1; }, lv);
      // drive-in sequence
      for (const [i, t] of [0.35, 0.6, 0.85, 1.15, 1.6].entries()) {
        await page.waitForFunction(t => { const w = FW.debug.world; return w.state === 'round' && w.stateTime >= t || w.interactive; }, t, { timeout: 15000 }).catch(() => {});
        if (lv === 1) await shot(`in${i}`);
      }
      await page.waitForFunction(() => FW.debug.world.interactive && FW.debug.answer(), null, { timeout: 30000 });
      await sleep(3000);
      const m = await page.evaluate(() => { const R = FW.debug.render(), E = R._env, L = FW.debug.world.layout; return { mills: FW.Renderer.windmills(E, R.W), a: R._millA, nana: L.nana, amb: FW.debug.weather.ambient }; });
      await shot(lv === 1 ? 'breezy' : 'rain');
      if (lv === 1 && m.mills.length) {
        const wm = m.mills[0], p0 = await css(wm.x - wm.size, wm.y - wm.size), p1 = await css(wm.x + wm.size, wm.y + wm.size * 2.2);
        const clip = { x: Math.max(0, p0.x), y: Math.max(0, p0.y), width: p1.x - Math.max(0, p0.x), height: p1.y - Math.max(0, p0.y) };
        await shot('mill-a', clip); await sleep(250); await shot('mill-b', clip);
        const a2 = await page.evaluate(() => FW.debug.render()._millA);
        info[dev + '-mill'] = { mills: m.mills.map(o => ({ x: Math.round(o.x), y: Math.round(o.y), s: Math.round(o.size) })), a0: m.a, a2, wind: m.amb.wind };
      }
      if (lv === 2) {
        const n = m.nana, p0 = await css(n.x - n.h * 0.7, n.y - n.h * 1.35), p1 = await css(n.x + n.h * 0.8, n.y + 6);
        await shot('umbrella', { x: Math.max(0, p0.x), y: Math.max(0, p0.y), width: p1.x - Math.max(0, p0.x), height: p1.y - Math.max(0, p0.y) });
        info[dev + '-rain'] = { rain: m.amb.rain, nana: m.nana };
      }
    }
    // drive-off: finish the round with the bot, shoot the turn phase
    await page.evaluate(() => { FW.debug.setBot(true, 1); FW.debug.setSpeed(2); });
    await page.waitForFunction(() => FW.debug.world.phase === 'turn', null, { timeout: 60000 });
    await page.evaluate(() => { FW.debug.setBot(false); FW.debug.setSpeed(1); });
    for (const [i, t] of [0.7, 1.0, 1.3].entries()) {
      await page.waitForFunction(t => { const w = FW.debug.world; return w.phase !== 'turn' || w.phaseTime >= t; }, t, { timeout: 10000 }).catch(() => {});
      await shot(`out${i}`);
    }
    info[dev + '-errors'] = errs;
    console.log(dev, errs.length ? errs.slice(0, 3).join(' | ') : 'ok');
    await ctx.close();
  }
  fs.writeFileSync(path.join(OUT, 'info.json'), JSON.stringify(info, null, 1));
  await b.close(); srv.close();
})();
