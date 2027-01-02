// Garden re-theme probe (report-only): flower `fold` 1→0 on rise / 0.55 on stone (KG.debug.world), rain per season,
// old city/bunny words in DOM + voice log, zero console/page errors.   node tests/qa/probe_garden.js
const Q = require('./lib');
const out = [];
const log = (name, ok, detail) => { out.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${ok ? '' : JSON.stringify(detail)}`); };
const OLD_EN = /\bbunn(y|ies)\b|\bcity\b|\bstreets?\b|\brooftops?\b|\blanterns?\b|\bcarrots?\b|\bkites?\b|\bdrums?\b|pigeon|squirrel/i;
const OLD_VI = /(^|[^\p{L}])(thỏ|thành phố|mái nhà|đèn lồng|cà rốt|diều|trống)(?![\p{L}])/iu;

(async () => {
  const srv = await Q.serve(), browser = await Q.launch();
  try {
    // 1) fold sampling over a bot session (age 4, EN)
    {
      const { page, ctx, errors } = await Q.open(browser, 'iphone-portrait');
      await Q.boot(page, `${srv.url}?mute=1&seed=9&age=4&lang=en&novoice=1`);
      await page.evaluate(() => {
        window.__fold = {};
        const tick = () => { const w = KG.debug.world; (w.isles || []).forEach(m => { const k = (m.flight) + ':' + (m.id); const a = window.__fold[k] = window.__fold[k] || []; const last = a[a.length - 1]; if (!last || last.s !== m.state || Math.abs(last.f - m.fold) > 0.02) a.push({ s: m.state, f: +(+m.fold).toFixed(3), r: +(+m.rise || 0).toFixed(3), st: +(+m.stone || 0).toFixed(3) }); }); requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
        KG.debug.startGame(); KG.debug.setBot(true, 0.9); KG.debug.setSpeed(2);
      });
      await page.waitForFunction(() => KG.debug.stats && KG.debug.stats.finales >= 2, null, { timeout: 180000, polling: 500 });
      const F = await page.evaluate(() => window.__fold);
      const seqs = Object.values(F);
      // ids repeat across rounds: check every rise sample against fold = 1 − smoothstep(rise), and that rise starts as a bud
      const sm = r => r * r * (3 - 2 * r);
      const riseS = seqs.flatMap(a => a.filter(x => x.s === 'rise'));
      const badR = riseS.filter(x => Math.abs(x.f - (1 - sm(x.r))) > 0.01);
      const hid = seqs.flatMap(a => a.filter(x => x.s === 'hidden'));
      log('fold 1→0 on rise (= 1 − smooth(rise); hidden = 1)', riseS.length > 5 && badR.length === 0 && hid.every(x => x.f === 1) && riseS.some(x => x.f > 0.9) && riseS.some(x => x.f < 0.3), { n: riseS.length, bad: badR.slice(0, 3), hiddenNot1: hid.filter(x => x.f !== 1).length, min: Math.min(...riseS.map(x => x.f)), max: Math.max(...riseS.map(x => x.f)) });
      const rest = seqs.flatMap(a => a.filter(x => x.s === 'rest' || x.s === 'docked'));
      log('fold 0 at rest/docked', rest.length > 0 && rest.every(x => x.f < 0.02), rest.filter(x => x.f >= 0.02).slice(0, 3));
      const stones = seqs.flatMap(a => a.filter(x => x.s === 'stone' && x.st >= 0.99));
      log('stone fold ≈ 0.55', stones.length > 0 && stones.every(x => Math.abs(x.f - 0.55) < 0.02), { n: stones.length, bad: stones.filter(x => Math.abs(x.f - 0.55) >= 0.02).slice(0, 3), any: seqs.flatMap(a => a.filter(x => x.s === 'stone')).slice(-2) });
      const sinks = seqs.map(a => a.filter(x => x.s === 'sink')).filter(a => a.length > 1);
      log('fold rises to bud on sink', sinks.length > 0 && sinks.every(a => a[a.length - 1].f >= a[0].f), { n: sinks.length, s: sinks[0] && [sinks[0][0], sinks[0][sinks[0].length - 1]] });
      log('fold probe: no console/page errors', errors.length === 0, errors.slice(0, 4));
      await ctx.close();
    }
    // 2) rain per season (weather 0..3, 45 s of game time each at speed 4)
    for (const dev of ['iphone-portrait', 'ipad-landscape']) {
      const { page, ctx, errors } = await Q.open(browser, dev);
      await Q.boot(page, `${srv.url}?mute=1&seed=3&age=4&lang=en&novoice=1`);
      await page.evaluate(() => KG.debug.startGame());
      const res = {};
      for (const [i, name] of [[0, 'spring'], [1, 'summer'], [2, 'autumn'], [3, 'winter']]) {
        res[name] = await page.evaluate(async i => {
          const W = KG.debug.weather; W.setWeather(i, { instant: true }); KG.debug.setSpeed(4);
          let maxRain = 0, maxN = 0, maxFront = 0, maxA = 0, over = 0, maxTotal = 0, splashAbove = 0;
          const cy = KG.debug.world.layout.canopyY;
          const t0 = performance.now();
          while (performance.now() - t0 < 11000) {
            await new Promise(r => setTimeout(r, 100));
            const P = W.particles || [], rn = P.filter(p => p.kind === 'rain' || p.type === 'rain');
            maxRain = Math.max(maxRain, W.ambient.rain || 0); maxN = Math.max(maxN, rn.length); maxTotal = Math.max(maxTotal, P.length);
            maxFront = Math.max(maxFront, rn.filter(p => p.layer === 'front').length / Math.max(1, rn.length));
            rn.forEach(p => { maxA = Math.max(maxA, p.alpha); if (p.alpha > 0.351) over++; });
            splashAbove += P.filter(p => (p.kind === 'splash' || p.type === 'splash') && p.y < cy).length;
          }
          KG.debug.setSpeed(1);
          return { maxRain: +maxRain.toFixed(2), maxStreaks: maxN, maxFrontShare: +maxFront.toFixed(2), maxAlpha: +maxA.toFixed(2), alphaOver: over, maxParticles: maxTotal, splashAbove };
        }, i);
      }
      const r = res;
      log(`${dev} rain spring present`, r.spring.maxRain > 0.2 && r.spring.maxStreaks > 0, r.spring);
      log(`${dev} rain autumn present`, r.autumn.maxRain > 0.35 && r.autumn.maxStreaks > 0, r.autumn);
      log(`${dev} rain winter none`, r.winter.maxStreaks === 0, r.winter);
      log(`${dev} rain rules (≤60 streaks, alpha ≤ .35, cap, splash below canopy)`, Object.values(r).every(x => x.maxStreaks <= 60 && x.alphaOver === 0 && x.maxParticles <= 180 && x.splashAbove === 0), r);
      console.log('      ' + JSON.stringify(r));
      log(`${dev} rain: no console/page errors`, errors.length === 0, errors.slice(0, 4));
      await ctx.close();
    }
    // 3) bot session per language at speed: old-theme words in DOM (every 2 s) + voice log; errors
    for (const lang of ['en', 'vi']) {
      const { page, ctx, errors } = await Q.open(browser, lang === 'en' ? 'ipad-portrait' : 'iphone-landscape');
      await page.goto(`${srv.url}?bot=1&speed=8&autostart=1&mute=1&age=${lang === 'en' ? 5 : 3}&lang=${lang}&seed=41`);
      await page.waitForFunction(() => window.KG && KG.debug && KG.debug.world, null, { timeout: 20000 });
      const dom = new Set();
      for (let i = 0; i < 400; i++) {
        const r = await page.evaluate(() => { const o = []; document.querySelectorAll('body *').forEach(el => { if (el.offsetParent === null && getComputedStyle(el).position !== 'fixed') return; for (const n of el.childNodes) if (n.nodeType === 3 && n.textContent.trim()) o.push(n.textContent.trim()); ['aria-label', 'title', 'alt'].forEach(a => { const v = el.getAttribute(a); if (v) o.push(v); }); }); o.push(document.title); return { o, mode: KG.debug.mode }; });
        r.o.forEach(t => dom.add(t));
        if (r.mode === 'done') break;
        await page.waitForTimeout(1500);
      }
      const v = await page.evaluate(() => ({ log: (KG.debug.voiceLog || []).map(x => x.text), mode: KG.debug.mode, s: KG.debug.stats }));
      const all = [...dom].concat(v.log);
      const bad = [...new Set(all.filter(t => OLD_EN.test(t) || OLD_VI.test(t)))];
      log(`old-theme words ${lang} (DOM ${dom.size} strings, voice ${v.log.length} lines, ended ${v.mode})`, bad.length === 0 && v.mode === 'done', bad.slice(0, 8));
      const E = errors.filter(e => !/^warning: The AudioContext was not allowed to start/.test(e));   // autostart has no user gesture: Chrome's autoplay warning is expected
      log(`bot ${lang}: no console/page errors`, E.length === 0, E.slice(0, 4));
      await ctx.close();
    }
  } finally { await browser.close(); srv.close(); }
  const f = out.filter(r => !r.ok).length;
  console.log(`\n${out.length - f}/${out.length} passed`);
  process.exit(f ? 1 : 0);
})();
