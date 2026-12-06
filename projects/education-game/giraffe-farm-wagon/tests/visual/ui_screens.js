// Visual QA of the DOM screens: title (EN + VI), parent settings and Talk time (VI, mic button shown) on iPhone landscape /
// portrait and iPad landscape.   node tests/visual/ui_screens.js  -> tests/out/visual/ui/*.png
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs'); const serve = require('../e2e/serve');
const OUT = path.join(__dirname, '..', 'out', 'visual', 'ui'); fs.mkdirSync(OUT, { recursive: true });
const DEVS = { 'ip-l': [852, 393, 0, 47, 21, 47], 'ip-p': [393, 852, 47, 0, 34, 0], 'pad-l': [1180, 820, 24, 0, 20, 0] };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const srv = await serve(), b = await chromium.launch(); let bad = 0;
  for (const [dev, d] of Object.entries(DEVS)) for (const lang of ['en', 'vi']) {
    const ctx = await b.newContext({ viewport: { width: d[0], height: d[1] }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(String(e)));
    await page.goto(srv.url + `?mute=1&novoice=1&seed=7&age=4&lang=${lang}`);
    await page.waitForFunction(() => window.FW && FW.debug && FW.debug.mode === 'title');
    await page.addStyleTag({ content: `:root{--sa-t:${d[2]}px!important;--sa-r:${d[3]}px!important;--sa-b:${d[4]}px!important;--sa-l:${d[5]}px!important}` });
    await page.evaluate(() => dispatchEvent(new Event('resize'))); await sleep(700);
    await page.screenshot({ path: path.join(OUT, `${dev}-${lang}-title.png`) });
    await page.evaluate(() => { FW.UI.refreshSettings && FW.UI.refreshSettings(); FW.UI.only('scrSettings'); }); await sleep(450);
    await page.screenshot({ path: path.join(OUT, `${dev}-${lang}-settings.png`) });
    await page.evaluate(() => { FW.UI.only('scrTitle'); FW.debug.startGame(); FW.debug.world._startTalk(); }); await sleep(400);
    await page.evaluate(() => document.getElementById('btnMic').classList.remove('hidden')); await sleep(700);
    await page.screenshot({ path: path.join(OUT, `${dev}-${lang}-talk.png`) });
    if (errs.length) { bad++; console.log(dev, lang, errs.join(' | ')); }
    await ctx.close();
  }
  console.log(bad ? 'errors' : 'ok, 0 page errors');
  await b.close(); srv.close(); process.exit(bad ? 1 : 0);
})();
