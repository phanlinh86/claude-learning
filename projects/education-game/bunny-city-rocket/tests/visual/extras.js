// Visual QA extras: title close-up, real 2 s gear hold → settings, wrong-tap wobble, hint glow, pause, per device × lang.
//   DEV=ip,il,ap,al LANGS=en,vi node tests/visual/extras.js   → docs/reports/visual/x-<dev>-<lang>-<shot>.png
const C = require('./common');
const { path, fs, OUT, DEVICES, open, until, freeze, speed } = C;
const DEVS = (process.env.DEV || 'ip,il,ap,al').split(',');
const LANGS = (process.env.LANGS || 'en,vi').split(',');
(async () => {
  const srv = await C.serve(); const browser = await C.chromium.launch();
  for (const dn of DEVS) for (const lang of LANGS) {
    const dev = DEVICES[dn], { ctx, page, errors } = await open(browser, dev); const fails = [];
    const shot = n => page.screenshot({ path: path.join(OUT, `x-${dn}-${lang}-${n}.png`) });
    try {
      await page.goto(`${srv.url}?mute=1&seed=11&age=4&lang=${lang}&novoice=1`);
      await until(page, () => window.BC && BC.debug && BC.debug.mode === 'title');
      await page.waitForTimeout(1500); await shot('title');
      // close-up of the parked rocket at 3× via clip on a dpr-3 context is done separately; here: real hold on the gear
      const g = await page.locator('#btnParents').boundingBox();
      await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2); await page.mouse.down();
      await page.waitForTimeout(1000); await shot('gear-hold'); await page.waitForTimeout(1300); await page.mouse.up();
      await page.waitForTimeout(400); await shot('settings-hold');
      await page.evaluate(() => BC.UI.only('scrTitle'));
      for (const m of [0, 1, 2, 3]) {
        await page.evaluate(m => { if (BC.debug.mode !== 'play') BC.debug.startGame(); BC.debug.setBot(false); const w = BC.debug.world; w.levels[m] = 'colors'; w.startLevel(m); BC.debug.weather.setWeather(m, { instant: true }); BC.debug.setSpeed(3); }, m);
        await until(page, () => { const w = BC.debug.world; return w.state === 'round' && w.phase === 'play' && w.phaseTime > 0.5; });
        await speed(page, 1);
        // wrong tap
        const wrong = await page.evaluate(() => { const w = BC.debug.world, a = w.answer().id; const o = w.isles.find(i => i.state === 'rest' && i.id !== a); if (!o) return false; const h = w.isleHit(o.id); w.pointerDown(h.x, h.y); w.pointerUp(h.x, h.y); return true; });
        if (wrong) { await page.waitForTimeout(160); await freeze(page); await shot(`m${m}-wrong`); await speed(page, 1); await page.waitForTimeout(1500); }
        // force hint: more wrong taps until hint
        for (let k = 0; k < 4; k++) {
          const h = await page.evaluate(() => { const w = BC.debug.world; if (w.phase !== 'play') return 'x'; if (BC.debug.events.some(e => e.type === 'hint')) return 'h'; const a = w.answer().id; const o = w.isles.find(i => i.state === 'rest' && i.id !== a); if (!o) return 'x'; const p = w.isleHit(o.id); w.pointerDown(p.x, p.y); w.pointerUp(p.x, p.y); return 'w'; });
          if (h !== 'w') break; await page.waitForTimeout(1300);
        }
        await page.waitForTimeout(1200); await shot(`m${m}-hint`);
        if (m === 1) { await page.evaluate(() => document.getElementById('btnPause').click()); await page.waitForTimeout(500); await shot('pause'); await page.evaluate(() => document.getElementById('btnResume').click()); await page.waitForTimeout(300); }
      }
    } catch (e) { fails.push(e.message.split('\n')[0]); await shot('fail'); }
    console.log(dn, lang, fails.join('|'), 'errors', errors.slice(0, 3).join(' | '));
    await ctx.close();
  }
  // high-dpr close-ups of the title rocket + Bibo (ip and al)
  for (const dn of ['ip', 'al']) {
    const dev = DEVICES[dn]; const ctx = await browser.newContext({ viewport: dev.viewport, deviceScaleFactor: 3, isMobile: true, hasTouch: true }); const page = await ctx.newPage();
    await page.goto(`${srv.url}?mute=1&seed=11&age=4&lang=en&novoice=1`);
    await until(page, () => window.BC && BC.debug && BC.debug.mode === 'title'); await page.waitForTimeout(1500);
    const b = await page.evaluate(() => { const w = BC.debug.world, L = w.layout, p = L.pad, a = BC.debug.toScreen(p.x - 200, p.y - 320), z = BC.debug.toScreen(p.x + 200, p.y + 40); return { x: a.x, y: a.y, w: z.x - a.x, h: z.y - a.y }; });
    const clip = { x: Math.max(0, b.x), y: Math.max(0, b.y), width: Math.min(b.w, dev.viewport.width - Math.max(0, b.x)), height: Math.min(b.h, dev.viewport.height - Math.max(0, b.y)) };
    await page.screenshot({ path: path.join(OUT, `x-${dn}-title-rocket-zoom.png`), clip });
    // flight close-up
    await page.evaluate(() => { BC.debug.startGame(); BC.debug.setBot(false); BC.debug.setSpeed(3); });
    await until(page, () => { const w = BC.debug.world; return w.state === 'round' && w.phase === 'play' && w.phaseTime > 0.5; });
    await page.evaluate(() => { const w = BC.debug.world, h = w.isleHit(w.answer().id); w.pointerDown(h.x, h.y); w.pointerUp(h.x, h.y); BC.debug.setSpeed(1); });
    await until(page, () => { const w = BC.debug.world; return w.phase === 'flight' && w.phaseTime > 0.5; });
    await page.evaluate(() => BC.debug.setSpeed(0.05));
    const r = await page.evaluate(() => { const ro = BC.debug.world.rocket, a = BC.debug.toScreen(ro.x - 160, ro.y - 160), z = BC.debug.toScreen(ro.x + 160, ro.y + 160); return { x: a.x, y: a.y, w: z.x - a.x, h: z.y - a.y, rot: ro.rot }; });
    const c2 = { x: Math.max(0, r.x), y: Math.max(0, r.y), width: Math.min(r.w, dev.viewport.width - Math.max(0, r.x)), height: Math.min(r.h, dev.viewport.height - Math.max(0, r.y)) };
    await page.screenshot({ path: path.join(OUT, `x-${dn}-flight-zoom.png`), clip: c2 }); console.log('flight rot', r.rot);
    await ctx.close();
  }
  await browser.close(); srv.close();
})();
