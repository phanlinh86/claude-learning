// Visual QA: frame sequence of the page turn + the seed flying into the flower bed + the flower growing (slow motion) per
// device.  node tests/visual/pageturn_seq.js   -> tests/out/visual/seq/<dev>-turn<i>.png
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs'); const serve = require('../e2e/serve');
const OUT = path.join(__dirname, '..', 'out', 'visual', 'seq'); fs.mkdirSync(OUT, { recursive: true });
const DEVS = { 'ip-p': [393, 852, 47, 0, 34, 0], 'ip-l': [852, 393, 0, 47, 21, 47], 'pad-p': [820, 1180, 24, 0, 20, 0], 'pad-l': [1180, 820, 24, 0, 20, 0] };
(async () => {
  const srv = await serve(), b = await chromium.launch();
  for (const [dev, d] of Object.entries(DEVS)) {
    if (process.env.DEV && !process.env.DEV.split(',').includes(dev)) continue;
    const ctx = await b.newContext({ viewport: { width: d[0], height: d[1] }, isMobile: true, hasTouch: true }); const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(String(e)));
    await page.goto(srv.url + '?mute=1&novoice=1&seed=5&age=4&lang=en');
    await page.waitForFunction(() => window.FW && FW.debug && FW.debug.mode === 'title');
    await page.addStyleTag({ content: `:root{--sa-t:${d[2]}px!important;--sa-r:${d[3]}px!important;--sa-b:${d[4]}px!important;--sa-l:${d[5]}px!important}` });
    await page.evaluate(() => { dispatchEvent(new Event('resize')); FW.debug.startGame(); FW.debug.setSpeed(3); FW.debug.setBot(true, 1); });
    for (let k = 0; k < 3000 && !(await page.evaluate(() => FW.debug.world.phase === 'alive')); k++) await new Promise(r => setTimeout(r, 20));
    await page.evaluate(() => { FW.debug.setBot(false); FW.debug.setSpeed(0.15); const w = FW.debug.world; w.chick = null; w.bubbles = []; });
    const cfg = await page.evaluate(() => FW.debug.world.cfg); const T = cfg.turnTime, F = cfg.seedTime;
    const times = [0.2, 0.45, 0.7, 0.9].map(f => f * T).concat([0.25, 0.55, 0.85].map(f => T + f * F), [T + F + 0.2, T + F + 0.5]);
    for (const [i, t] of times.entries()) {
      for (let k = 0; k < 3000 && !(await page.evaluate(t => { const w = FW.debug.world; return (w.phase === 'turn' && w.phaseTime >= t) || w.state !== 'roundDone'; }, t)); k++) await new Promise(r => setTimeout(r, 5));
      await page.screenshot({ path: path.join(OUT, `${dev}-turn${i}.png`) });
    }
    console.log(dev, errs.length ? 'ERRORS ' + errs.join(' | ') : 'ok');
    await ctx.close();
  }
  await b.close(); srv.close();
})();
