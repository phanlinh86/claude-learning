// Smoke test (Tobi's Chalk Dots): boot on iPhone landscape / portrait + iPad, then
//   1. ONE full round connected by REAL touch taps (page.touchscreen.tap at TC.debug.answer() — CSS px),
//   2. ONE round connected by REAL touch DRAGS (CDP touchStart on the pen dot → touchMove samples → touchEnd on the answer),
//   3. bot sessions per age at ?speed=8 until the session-done screen,
// failing on any console / page error or HTTP ≥ 400.
//   node tests/e2e/smoke.js        (ONLY=iphone-portrait to run one device)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('./serve');
const OUT = path.join(__dirname, '..', 'out', 'smoke'); fs.mkdirSync(OUT, { recursive: true });
const DEVICES = [
  { name: 'iphone-landscape', viewport: { width: 852, height: 393 }, dpr: 3, ages: [4, 7] },
  { name: 'iphone-portrait', viewport: { width: 393, height: 852 }, dpr: 3, ages: [3, 6] },
  { name: 'ipad-landscape', viewport: { width: 1180, height: 820 }, dpr: 2, ages: [5] }
];
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function tap(cdp, page, p, hold = 70) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y, id: 1 }] });
  await page.waitForTimeout(hold);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
/** a real finger stroke from a to b: touchStart, `steps` touchMove samples ≈ 16 ms apart, touchEnd */
async function drag(cdp, a, b, steps = 14, endHold = 40) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.x, y: a.y, id: 1 }] });
  await sleep(40);
  for (let i = 1; i <= steps; i++) {
    const u = i / steps;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, id: 1 }] });
    await sleep(16);
  }
  await sleep(endHold);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
module.exports = { tap, drag };

async function startTopic(page, topic) {
  await page.evaluate(t => { TC.debug.startGame(); const w = TC.debug.world; w.cfg.surpriseTypes = []; w.levels[0] = t; w.startLevel(0); TC.debug.setSpeed(4); }, topic);
  await page.waitForFunction(() => TC.debug.world.interactive && TC.debug.answer(), null, { timeout: 20000 });
  await page.evaluate(() => TC.debug.setSpeed(1));
}
/** connect every dot of the current round with `act(answer)`; returns the phase reached */
async function playRound(page, act, max = 30) {
  for (let i = 0; i < max; i++) {
    const ph = await page.evaluate(() => TC.debug.world.phase);
    if (ph !== 'draw' && ph !== 'enter') return ph;
    const a = await page.evaluate(() => TC.debug.answer());
    if (a) { await act(a); await sleep(120); } else await sleep(120);
  }
  return page.evaluate(() => TC.debug.world.phase);
}

if (require.main === module) (async () => {
  const srv = await serve();
  const browser = await chromium.launch();
  let fails = 0;
  for (const d of DEVICES) { if (process.env.ONLY && d.name !== process.env.ONLY) continue;
    const ctx = await browser.newContext({ viewport: d.viewport, deviceScaleFactor: d.dpr, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', e => errors.push(String(e)));
    page.on('response', r => { if (r.status() >= 400) errors.push('HTTP ' + r.status() + ' ' + r.url()); });
    page.on('crash', () => errors.push('PAGE CRASH'));
    await page.goto(srv.url + '?mute=1&seed=3&age=4');
    await page.waitForFunction(() => window.TC && TC.debug && TC.debug.mode === 'title', null, { timeout: 15000 });
    await page.waitForTimeout(500);
    const missing = await page.evaluate(() => TC.Assets.missing);
    if (missing.length) errors.push('missing assets: ' + missing.join(', '));
    await page.screenshot({ path: path.join(OUT, d.name + '-0-title.png') });
    const cdp = await ctx.newCDPSession(page);

    // 1. a colour round connected by real touch taps (Playwright's touchscreen.tap at the answer's CSS px)
    await startTopic(page, 'colors');
    let n0 = await page.evaluate(() => TC.debug.stats.correct);
    let ph = await playRound(page, async a => { await page.touchscreen.tap(a.x, a.y); });
    await page.screenshot({ path: path.join(OUT, d.name + '-1-tapped.png') });
    let n1 = await page.evaluate(() => TC.debug.stats.correct);
    if (!(ph === 'close' || ph === 'reveal' || ph === 'alive') || n1 - n0 < 2) errors.push(`tap round did not close: phase ${ph}, connects ${n1 - n0}`);
    await page.waitForFunction(() => TC.debug.world.phase === 'alive', null, { timeout: 8000 }).catch(() => errors.push('tap round: no alive phase'));

    // 2. a counting round connected by real finger drawings from the pen dot to the answer
    await startTopic(page, 'count');
    n0 = await page.evaluate(() => ({ c: TC.debug.stats.correct, d: TC.debug.stats.drags }));
    ph = await playRound(page, async a => {
      const pen = await page.evaluate(() => TC.debug.penScreen());
      if (pen) await drag(cdp, pen, a); else await page.touchscreen.tap(a.x, a.y);
      await sleep(200);
    });
    await page.screenshot({ path: path.join(OUT, d.name + '-2-drawn.png') });
    n1 = await page.evaluate(() => ({ c: TC.debug.stats.correct, d: TC.debug.stats.drags }));
    if (!(ph === 'close' || ph === 'reveal' || ph === 'alive') || n1.c - n0.c < 2 || n1.d - n0.d < 2) errors.push(`drag round did not close by drawing: phase ${ph}, ${JSON.stringify({ n0, n1 })}`);

    // 3. bot sessions per age at speed 8
    for (const age of d.ages) {
      await page.goto(srv.url + `?mute=1&seed=${10 + age}&age=${age}&speed=8&bot=1&autostart=1`);
      try {
        await page.waitForFunction(() => window.TC && TC.debug && TC.debug.mode === 'done', null, { timeout: 240000, polling: 250 });
        await page.waitForTimeout(600);
        await page.screenshot({ path: path.join(OUT, `${d.name}-9-done-age${age}.png`) });
        const res = await page.evaluate(() => TC.debug.stats);
        console.log(`  ${d.name} age ${age}: rounds ${res.rounds}, pictures ${res.pictures}, right ${res.correct}, wrong ${res.wrong}, talks ${res.talks}`);
      } catch (e) { errors.push(`age ${age} session did not finish: ` + JSON.stringify(await page.evaluate(() => TC.debug.getState()))); }
    }
    const ok = errors.length === 0;
    if (!ok) fails++;
    console.log((ok ? 'PASS ' : 'FAIL ') + d.name, ok ? '' : errors.slice(0, 5).join(' | '));
    await ctx.close();
  }
  await browser.close(); srv.close();
  process.exit(fails ? 1 : 0);
})();
