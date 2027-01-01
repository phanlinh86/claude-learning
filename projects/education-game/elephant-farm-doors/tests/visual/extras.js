// Visual QA extras (report-only): mismatch droop peak, sprout mid-frame, title Toto bounds, rain/mist particle counts.
//   QA_DPR=1 node tests/visual/extras.js
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs'); const serve = require('../e2e/serve');
const OUT = path.join(__dirname, '..', 'out', 'visual', 'extras'); fs.mkdirSync(OUT, { recursive: true });
const DEV = { iphoneP: [393, 852], iphoneL: [852, 393], ipadP: [820, 1180], ipadL: [1180, 820] };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const srv = await serve(), b = await chromium.launch(); const rep = {};
  for (const [dev, vp] of Object.entries(DEV)) {
    const ctx = await b.newContext({ viewport: { width: vp[0], height: vp[1] }, deviceScaleFactor: +(process.env.QA_DPR || 1), isMobile: true, hasTouch: true });
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('pageerror', dev, String(e)));
    await p.goto(srv.url + '?mute=1&novoice=1&seed=7&age=4&lang=en'); await p.waitForFunction(() => window.FD && FD.debug && FD.debug.mode === 'title'); await sleep(600);
    // title: where is Toto's sprite bottom vs the screen bottom (logical px)?
    rep[dev] = await p.evaluate(() => { const D = FD.debug, v = D.view(), L = D.world.layout; return { W: v.W, H: v.H, s: v.s, groundY: L.groundY, ins: v.ins }; });
    // sprout mid-frame (spring) and mismatch droop peak, in real time (speed 0.25 slows things down)
    await p.evaluate(() => { const D = FD.debug; D.startGame(); D.world.startLevel(1); D.weather.setWeather(1, { instant: true }); });
    await p.waitForFunction(() => FD.debug.world.phase === 'deal', null, { timeout: 15000, polling: 16 });
    await p.evaluate(() => FD.debug.setSpeed(0.15));
    await p.waitForFunction(() => FD.debug.world.cards.some(c => (c.grow || 0) > 0.5) && FD.debug.world.cards.some(c => (c.grow || 0) < 0.2), null, { timeout: 15000, polling: 16 }).catch(() => {});
    await p.screenshot({ path: path.join(OUT, `${dev}-sprout-mid.png`) });
    rep[dev].grow = await p.evaluate(() => FD.debug.world.cards.map(c => +(c.grow || 0).toFixed(2)));
    await p.evaluate(() => FD.debug.setSpeed(4));
    await p.waitForFunction(() => FD.debug.world.phase === 'play', null, { timeout: 30000 });
    await p.evaluate(() => { const D = FD.debug, w = D.world; D.setSpeed(0.2); const a = w.cards[0], c2 = w.cards.find(c => c.key !== a.key); w.pointerDown(a.x, a.y); w.pointerUp(a.x, a.y); window._q = [a.id, c2.id]; });
    await sleep(2500);
    await p.evaluate(() => { const w = FD.debug.world, c = w.cards.find(c => c.id === window._q[1]); w.pointerDown(c.x, c.y); w.pointerUp(c.x, c.y); });
    await p.waitForFunction(() => FD.debug.world.cards.some(c => (c.droop || 0) > 0.85), null, { timeout: 15000, polling: 16 }).catch(() => {});
    await p.screenshot({ path: path.join(OUT, `${dev}-mismatch-droop.png`) });
    rep[dev].droop = await p.evaluate(() => FD.debug.world.cards.filter(c => c.droop > 0).map(c => [c.id, +c.droop.toFixed(2), +(c.wiggle || 0).toFixed(3), +(c.open || 0).toFixed(2)]));
    // rain + mist counts
    for (const m of [2, 3]) {
      await p.evaluate(m => { FD.debug.setSpeed(1); FD.debug.weather.setWeather(m, { instant: true }); }, m); await sleep(3000);
      rep[dev]['parts' + m] = await p.evaluate(() => { const ps = FD.debug.weather.particles || []; const o = {}; for (const q of ps) { const k = (q.kind || q.sprite) + ':' + (q.layer || 'back') + (q.alpha > 0.01 ? '' : ':hidden'); o[k] = (o[k] || 0) + 1; } return o; });
      await p.screenshot({ path: path.join(OUT, `${dev}-weather${m}.png`) });
    }
    await ctx.close(); console.log('extras', dev);
  }
  fs.writeFileSync(path.join(OUT, 'extras.json'), JSON.stringify(rep, null, 1)); console.log(JSON.stringify(rep));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
