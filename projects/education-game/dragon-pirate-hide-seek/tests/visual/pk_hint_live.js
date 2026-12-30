// Hint glow state + live (unfrozen) play frames to check coin bursts settle.  node tests/visual/pk_hint_live.js
const path = require('path'); const V = require('./pk_lib'); const { OUT, mk, sleep, open, shot } = V;
const dir = mk(path.join(OUT, 'qa'));
(async () => { await V.start(); try {
  const { ctx, page } = await open('iphoneP', 'age=4&lang=en');
  const r = await page.evaluate(() => { const D = PK.debug, w = D.world; D.toAsk(0, 'colors', 2, 0); const log = [];
    const a = w.answerId(); const wr = w.places.find(p => p.id !== a && !p.found).id;
    const ok = () => w.phase === 'ask' && !w._locked() && w.places.every(p => (p.open||0) < 0.05); D.tap(wr); D.adv(0.3); D.until(ok, 6); D.adv(0.2); log.push(D.tap(wr), w.phase); D.adv(0.3); D.until(ok, 6); D.adv(0.6);
    return { a, wr, glow: w.places.map(p => [p.id, p.kind, +(p.glow || 0).toFixed(2)]), misses: w.misses, log }; });
  console.log(JSON.stringify(r));
  await sleep(300); await page.evaluate(() => { PK.debug.render().fx = []; });
  await shot(page, path.join(dir, 'iphoneP-hint2.png'));
  await page.evaluate(() => { const D = PK.debug; D.thaw(); D.weather.particles = []; D.render().fx = []; });
  await page.evaluate(() => PK.debug.tapAnswer()); await sleep(700); await shot(page, path.join(dir, 'live-found-0.7s.png'));
  await sleep(3000); await shot(page, path.join(dir, 'live-found-3.7s.png'));
  console.log(await page.evaluate(() => ({ wp: PK.debug.weather.particles.length, kinds: [...new Set(PK.debug.weather.particles.map(p => p.sprite || p.kind))], fx: PK.debug.render().fx.length })));
  await ctx.close(); } finally { await V.stop(); } })();
