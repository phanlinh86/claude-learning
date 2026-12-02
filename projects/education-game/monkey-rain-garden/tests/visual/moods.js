// Visual QA: the four moods mid-round (sunny / breezy / rain with Toto's leaf umbrella / rainbow) on an iPhone landscape
// (852 × 393 CSS = 1561 × 720 logical; ip-lw = the same shape at 1556 × 720 CSS; DPR=2 for crisper phone shots) and an iPad portrait, the title, a drip in the rain, the snail and frog surprises, and the session-done
// flower bed + sunflower. deviceScaleFactor 1.   node tests/visual/moods.js  -> tests/out/visual/moods/*.png (+ errors)
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs'); const serve = require('../e2e/serve');
const OUT = path.join(__dirname, '..', 'out', 'visual', 'moods'); fs.mkdirSync(OUT, { recursive: true });
const DEVS = { 'ip-l': [852, 393, 0, 47, 21, 47], 'ip-lw': [1556, 720, 0, 86, 38, 86], 'pad-p': [820, 1180, 24, 0, 20, 0], 'ip-p': [393, 852, 47, 0, 34, 0], 'pad-l': [1180, 820, 24, 0, 20, 0] };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const MOODS = ['sunny', 'breezy', 'rain', 'rainbow'], TOPIC = ['colors', 'animals', 'count', 'shapes'];
(async () => {
  const srv = await serve(), b = await chromium.launch(); let bad = 0;
  for (const [dev, d] of Object.entries(DEVS)) {
    if (process.env.DEV && !process.env.DEV.split(',').includes(dev)) continue;
    const ctx = await b.newContext({ viewport: { width: d[0], height: d[1] }, deviceScaleFactor: +(process.env.DPR || 1), isMobile: true, hasTouch: true }); const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    const shot = n => page.screenshot({ path: path.join(OUT, `${dev}-${n}.png`) });
    await page.goto(srv.url + `?mute=1&novoice=1&seed=7&age=4&lang=${process.env.LANG_ || 'en'}`);
    await page.waitForFunction(() => window.RG && RG.debug && RG.debug.mode === 'title');
    await page.addStyleTag({ content: `:root{--sa-t:${d[2]}px!important;--sa-r:${d[3]}px!important;--sa-b:${d[4]}px!important;--sa-l:${d[5]}px!important}` });
    await page.evaluate(() => dispatchEvent(new Event('resize'))); await sleep(800);
    await shot('0-title');
    await page.evaluate(() => RG.debug.startGame());
    for (let lv = 0; lv < 4; lv++) {
      await page.evaluate(([lv, t]) => { const w = RG.debug.world; w.levels[lv] = t; w.startLevel(lv); RG.debug.setSpeed(6); }, [lv, TOPIC[lv]]);
      await page.waitForFunction(() => RG.debug.world.interactive && RG.debug.answer(), null, { timeout: 40000 });
      // place one piece so a placed piece + an empty peg show, then wait for the next ask
      await page.evaluate(() => RG.debug.setBot(true, 1));
      await page.waitForFunction(() => RG.debug.world.slots.some(s => s.filled), null, { timeout: 40000 });
      await page.evaluate(() => RG.debug.setBot(false));
      await page.waitForFunction(() => RG.debug.world.interactive && RG.debug.answer() || RG.debug.world.state !== 'round', null, { timeout: 40000 });
      await page.evaluate(() => { RG.debug.setSpeed(1); const w = RG.debug.world; w.snail = null; w._snailNext = -1; w.bubbles = []; w._bubbleNext = -1; w.hintHand = null; });
      await sleep(2800);   // the weather crossfade
      await shot(`${lv + 1}-${MOODS[lv]}`);
      if (lv === 2) {   // a drip falling off a hanging piece
        await page.waitForFunction(() => RG.debug.events.slice(-6).some(e => e.type === 'drip'), null, { timeout: 8000 }).catch(() => {});
        await sleep(120); await shot('3b-rain-drip');
      }
      if (lv === 1) {   // a held piece swinging under the finger (wind)
        await page.evaluate(() => { const w = RG.debug.world, a = RG.debug.answer(); if (!a) return; const c = w.pieceHit(a.piece); w.pointerDown(c.x, c.y); for (let k = 1; k <= 6; k++) w.pointerMove(c.x + 30 * k, c.y - 30 * k); });
        await sleep(300); await shot('2b-held'); await page.evaluate(() => RG.debug.world.cancelDrag()); await sleep(900);
      }
    }
    // surprises in the rainbow round
    await page.evaluate(() => { const w = RG.debug.world; w.surprise = 'snail'; w._snailTimes = 0; w._snailNext = 0.02; });
    await page.waitForFunction(() => { const g = RG.debug.world.snail; return g && g.state === 'walk'; }, null, { timeout: 15000 }).catch(() => {});
    await sleep(1500); await shot('5-snail');
    await page.evaluate(() => { const w = RG.debug.world; w.snail = null; w.surprise = 'bubbles'; w._bubbleWaves = 0; w._bubbleNext = 0.02; });
    await sleep(2200); await shot('6-frog-bubbles');
    // the session done: flowers re-bloom, the sunflower rises and opens
    await page.evaluate(() => { const w = RG.debug.world; w.bubbles = []; w.fish = null; RG.debug.setBot(true, 1); RG.debug.setSpeed(8); });
    await page.waitForFunction(() => RG.debug.mode === 'done', null, { timeout: 200000 });
    await page.evaluate(() => RG.debug.setSpeed(1));
    await page.waitForFunction(() => RG.debug.world.bloom, null, { timeout: 20000 }).catch(() => {});
    await sleep(500); await shot('7a-bloom-rise');
    await sleep(1600); await shot('7b-bloom-open');
    await sleep(3500); await shot('7c-done');
    console.log(dev, errs.length ? 'ERRORS ' + errs.slice(0, 5).join(' | ') : 'ok, 0 console errors');
    if (errs.length) bad++;
    await ctx.close();
  }
  await b.close(); srv.close(); process.exit(bad ? 1 : 0);
})();
