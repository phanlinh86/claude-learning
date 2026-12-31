// Visual QA probe: CSS sizes of the tap targets and text on every device (title, HUD, bubble, Talk time, done).
//   node tests/visual/lotus_sizes.js -> tests/out/visual/lotus/sizes.json
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs'); const serve = require('../e2e/serve');
const OUT = path.join(__dirname, '..', 'out', 'visual', 'lotus'); fs.mkdirSync(OUT, { recursive: true });
const ALL = { 'ip-p': [393, 852, 59, 0, 34, 0], 'ip-l': [852, 393, 0, 59, 21, 59], 'pad-p': [820, 1180, 24, 0, 20, 0], 'pad-l': [1180, 820, 24, 0, 20, 0] };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const srv = await serve(), res = {};
  for (const [dev, d] of Object.entries(ALL)) for (const lang of ['en', 'vi']) {
    const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: d[0], height: d[1] }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }), page = await ctx.newPage();
    await page.goto(srv.url + `?mute=1&novoice=1&seed=7&age=4&lang=${lang}`);
    await page.waitForFunction(() => window.LP && LP.debug && LP.debug.mode === 'title');
    await page.addStyleTag({ content: `:root{--sa-t:${d[2]}px!important;--sa-r:${d[3]}px!important;--sa-b:${d[4]}px!important;--sa-l:${d[5]}px!important}` });
    await page.evaluate(() => dispatchEvent(new Event('resize'))); await sleep(400);
    const m = sels => page.evaluate(sels => Object.fromEntries(sels.map(s => { const e = document.querySelector(s); if (!e) return [s, null]; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return [s, { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), font: cs.fontSize }]; })), sels);
    const R = res[dev + '-' + lang] = {};
    R.title = await m(['#btnParents', '#btnPlay', '#scrTitle .chip, #scrTitle button[data-lang]', '#tagline', '#titleAge']);
    await page.evaluate(() => { LP.debug.startGame(); LP.debug.setSpeed(4); });
    await page.waitForFunction(() => LP.debug.world.interactive, null, { timeout: 30000 });
    R.play = await m(['#btnPause', '#hudStars', '#hudDots', '#bubble', '#bubbleText']);
    await page.evaluate(() => { LP.debug.world._startTalk(); }); await sleep(400);
    R.talk = await m(['#talkTitle', '#talkQ', '#talkChoices > *', '#btnMic', '#micLabel']);
    await ctx.close(); await b.close();
  }
  fs.writeFileSync(path.join(OUT, 'sizes.json'), JSON.stringify(res, null, 1));
  for (const [k, v] of Object.entries(res)) console.log(k, JSON.stringify(v));
  srv.close();
})();
