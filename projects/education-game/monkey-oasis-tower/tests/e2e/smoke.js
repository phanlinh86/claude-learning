// Smoke test (Mimo's Farm Tower): boot on phone + tablet viewports (portrait + landscape), play a full session with the bot at high speed,
// screenshot along the way, fail on any console error.   node tests/e2e/smoke.js
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('./serve');
const OUT = path.join(__dirname, '..', 'out', 'smoke'); fs.mkdirSync(OUT, { recursive: true });
const DEVICES = [
  { name: 'iphone-landscape', skip: !!process.env.ONLY, viewport: { width: 852, height: 393 }, dpr: 3 },
  { name: 'iphone-portrait', viewport: { width: 393, height: 852 }, dpr: 3 },
  { name: 'ipad-portrait', viewport: { width: 820, height: 1180 }, dpr: 2 },
  { name: 'ipad-landscape', viewport: { width: 1180, height: 820 }, dpr: 2 }
];
(async () => {
  const srv = await serve();
  const browser = await chromium.launch();
  let fails = 0;
  for (const d of DEVICES) { if (process.env.ONLY && d.name !== process.env.ONLY) continue;
    const ctx = await browser.newContext({ viewport: d.viewport, deviceScaleFactor: d.dpr, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', e => errors.push(String(e)));
    page.on('crash', () => console.log('PAGE CRASH', d.name));
    await page.goto(srv.url + '?mute=1&seed=3&age=4');
    await page.waitForFunction(() => window.OT && OT.debug && OT.debug.mode === 'title', null, { timeout: 15000 });
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(OUT, d.name + '-0-title.png') });
    // REAL touch input first (the bot bypasses the input layer — sister-game lesson): a tap (barn hoist) and a drag
    await page.evaluate(() => { OT.debug.setSpeed(3); OT.debug.startGame(); });
    await page.waitForFunction(() => OT.debug.world.state === 'round' && OT.debug.world.phase === 'ask', null, { timeout: 20000 });
    await page.evaluate(() => OT.debug.setSpeed(1));
    await page.evaluate(() => { window.__smokeStacks = 0; const w = OT.debug.world, o = w._emit; w._emit = function (e) { if (e && e.type === 'stack') window.__smokeStacks++; return o.apply(this, arguments); }; });
    const cdp = await ctx.newCDPSession(page);
    const pt = (x, y) => [{ x, y, id: 1 }];
    const waitAsk = () => page.waitForFunction(() => OT.debug.world.state === 'round' && OT.debug.world.phase === 'ask' && OT.debug.answerId() != null, null, { timeout: 20000 }).catch(() => {});
    // 1) one REAL touch TAP on the right crate: tap to send — the barn hoist swings it onto the tower
    let tgt = await page.evaluate(() => { const id = OT.debug.answerId(); return id != null ? { id, from: OT.debug.pieceScreen(id) } : null; });
    let before = await page.evaluate(() => OT.debug.world.tower.blocks.length);
    if (tgt) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(tgt.from.x, tgt.from.y) });
      await page.waitForTimeout(70);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT, d.name + '-0a-hoist.png') });
    await page.waitForTimeout(2600);
    let after = await page.evaluate(() => OT.debug.world.tower.blocks.length);
    if (!tgt || after !== before + 1) errors.push('real touch TAP did not hoist + stack the crate ' + JSON.stringify({ tgt, before, after }));
    // 2) one REAL touch DRAG of the next right crate (drag + release still works)
    await waitAsk();
    tgt = await page.evaluate(() => { const id = OT.debug.answerId(); return id != null ? { id, from: OT.debug.pieceScreen(id), to: OT.debug.dropScreen() } : null; });
    before = await page.evaluate(() => OT.debug.world.tower.blocks.length);
    const done0 = await page.evaluate(() => OT.debug.world.state);
    if (tgt && done0 === 'round') {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(tgt.from.x, tgt.from.y) });
      for (let k = 1; k <= 12; k++) {
        const u = k / 12;
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(tgt.from.x + (tgt.to.x - tgt.from.x) * u, tgt.from.y + (tgt.to.y - tgt.from.y) * u) });
        await page.waitForTimeout(16);
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(2600);
      after = await page.evaluate(() => OT.debug.world.tower.blocks.length);
      // the 2nd block may complete the warm-up tower (then the tower is cleared): count 'stack' events instead
      const st = await page.evaluate(() => (window.__smokeStacks || 0));
      if (!(after === before + 1 || st >= 2)) errors.push('real touch drag did not stack the crate ' + JSON.stringify({ tgt, before, after }));
    }
    await page.screenshot({ path: path.join(OUT, d.name + '-0b-tap.png') });
    await page.evaluate(() => { OT.debug.setBot(true, 0.7); OT.debug.setSpeed(6); });
    const shots = [1500, 4000, 9000];
    let t0 = Date.now(), i = 1;
    for (const at of shots) { await page.waitForTimeout(at - (Date.now() - t0) > 0 ? at - (Date.now() - t0) : 0); await page.screenshot({ path: path.join(OUT, `${d.name}-${i++}-play.png`) }); }
    try {
      await page.waitForFunction(() => OT.debug.mode === 'done', null, { timeout: 120000 });
      await page.waitForTimeout(800);
      await page.screenshot({ path: path.join(OUT, d.name + '-9-done.png') });
    } catch (e) { errors.push('session did not finish: ' + JSON.stringify(await page.evaluate(() => OT.debug.getState()))); }
    const st = await page.evaluate(() => ({ s: OT.debug.getState(), stats: OT.debug.stats }));
    const ok = errors.length === 0;
    if (!ok) fails++;
    console.log((ok ? 'PASS ' : 'FAIL ') + d.name, JSON.stringify(st.stats), ok ? '' : errors.slice(0, 5).join(' | '));
    await ctx.close();
  }
  await browser.close(); srv.close();
  process.exit(fails ? 1 : 0);
})();
