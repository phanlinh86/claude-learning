// Visual QA (Lulu's Toy Box Puzzle): Lulu in every frame at night (nightcap fit), zoom crops at DPR 2, + day/night mood rows
//   node tests/visual/qa_nightcap.js -> tests/out/visual/toybox/cap/*.png
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs'); const serve = require('../e2e/serve');
const OUT = path.join(__dirname, '..', 'out', 'visual', 'toybox', 'cap'); fs.mkdirSync(OUT, { recursive: true });
const DEVS = { 'ip-p': [393, 852, 47, 0, 34, 0], 'ip-l': [852, 393, 0, 47, 21, 47], 'pad-p': [820, 1180, 24, 0, 20, 0], 'pad-l': [1180, 820, 24, 0, 20, 0] };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const MOODS = ['idle', 'talk', 'happy', 'cheer', 'think', 'oops', 'wave', 'point', 'ooh'];
(async () => {
  const srv = await serve(), b = await chromium.launch();
  for (const [dev, d] of Object.entries(DEVS)) {
    if (process.env.DEV && !process.env.DEV.split(',').includes(dev)) continue;
    const ctx = await b.newContext({ viewport: { width: d[0], height: d[1] }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(String(e)));
    await page.goto(srv.url + `?mute=1&novoice=1&seed=3&age=4&lang=en&level=3`);
    await page.waitForFunction(() => window.TB && TB.debug && TB.debug.mode === 'title');
    await page.addStyleTag({ content: `:root{--sa-t:${d[2]}px!important;--sa-r:${d[3]}px!important;--sa-b:${d[4]}px!important;--sa-l:${d[5]}px!important}` });
    await page.evaluate(() => dispatchEvent(new Event('resize'))); await sleep(500);
    await page.evaluate(() => { TB.debug.startGame(); const w = TB.debug.world; w.levels[3] = 'colors'; w.startLevel(3); TB.debug.setSpeed(8); });
    await page.waitForFunction(() => TB.debug.world.interactive && TB.debug.answer(), null, { timeout: 40000 });
    await page.evaluate(() => TB.debug.setSpeed(1)); await sleep(3000);
    await page.screenshot({ path: path.join(OUT, `${dev}-night-full.png`) });
    for (const m of MOODS) {
      await page.evaluate(m => { const w = TB.debug.world; w.chick = null; w.bubbles = []; w.lulu.mood = m; w.lulu.moodT = 60; w.lulu.blink = false; w.lulu.blinkT = 60; }, m);
      await sleep(250);
      const r = await page.evaluate(() => TB.debug.luluScreen());
      const pad = 0.9 * Math.max(r.w, r.h);
      const clip = { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad * 1.1), width: 2 * pad, height: 2 * pad };
      clip.width = Math.min(clip.width, d[0] - clip.x); clip.height = Math.min(clip.height, d[1] - clip.y);
      await page.screenshot({ path: path.join(OUT, `${dev}-cap-${m}.png`), clip });
    }
    // hop (ooh) mid-air
    await page.evaluate(() => { const w = TB.debug.world; w.lulu.mood = 'ooh'; w.lulu.moodT = 60; w.lulu.hop = 1; w.lulu._phop = 1; });
    await sleep(40);
    console.log(dev, errs.length ? errs.slice(0, 3) : 'ok');
    await ctx.close();
  }
  await b.close(); srv.close();
})();
