// Visual QA capture: every screen / moment × device × language, with notch insets, at deviceScaleFactor 1.
//   DEV=ip,il,ap,al LANGS=en,vi node tests/visual/capture.js
// Writes tests/out/visual/<dev>-<lang>-<shot>.png and tests/out/visual/audit-<dev>-<lang>.json (geometry, overlaps, pad pixels).
const C = require('./common');
const { path, fs, OUT, DEVICES, open, until, freeze, speed, audit, samplePads } = C;
const DEVS = (process.env.DEV || 'ip,il,ap,al').split(',');
const LANGS = (process.env.LANGS || 'en,vi').split(',');
const TOPIC = ['colors', 'shapes', 'count', 'animals'];
const SURP = ['toucan', 'gibbon', 'gibbon', 'fireflies'];

(async () => {
  const srv = await C.serve();
  const browser = await C.chromium.launch();
  for (const dn of DEVS) for (const lang of LANGS) {
    const dev = DEVICES[dn], { ctx, page, errors } = await open(browser, dev);
    const rep = { dev: dn, lang, shots: {}, errors, fails: [] };
    const shot = async (name, withAudit = true) => {
      await page.screenshot({ path: path.join(OUT, `${process.env.PREFIX || ''}${dn}-${lang}-${name}.png`) });
      if (withAudit) rep.shots[name] = await audit(page).catch(e => ({ err: String(e) }));
    };
    try {
      await page.goto(`${srv.url}?mute=1&seed=7&age=4&lang=${lang}&novoice=1`);
      await until(page, () => window.CR && CR.debug && CR.debug.mode === 'title');
      await page.waitForTimeout(1200); await shot('title', false);
      rep.title = await page.evaluate(() => { const o = {}; for (const id of ['logo1', 'logo2', 'tagline', 'btnPlay', 'btnParents']) { const e = document.getElementById(id); if (!e) continue; const r = e.getBoundingClientRect(); o[id] = { l: r.left, t: r.top, r: r.right, b: r.bottom, sw: e.scrollWidth, cw: e.clientWidth, text: e.textContent.trim().slice(0, 40) }; } return o; });
      await page.evaluate(() => { CR.UI.refreshSettings(); CR.UI.only('scrSettings'); });
      await page.waitForTimeout(400); await shot('settings', false);
      rep.settings = await page.evaluate(() => { const p = document.querySelector('.settings-panel'); const r = p.getBoundingClientRect(); const over = []; p.querySelectorAll('label, .chip, button, span').forEach(e => { if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0) over.push(e.textContent.trim().slice(0, 30) + ` ${e.scrollWidth}>${e.clientWidth}`); }); return { panel: { l: r.left, t: r.top, r: r.right, b: r.bottom }, sh: p.scrollHeight, ch: p.clientHeight, over }; });
      await page.evaluate(() => CR.UI.only('scrTitle'));
      for (const m of (process.env.MOODS || '0,1,2,3').split(',').map(Number)) {
        const tg = `m${m}`;
        try {
          await page.evaluate(([m, t]) => {
            if (CR.debug.mode !== 'play') CR.debug.startGame();
            CR.debug.setBot(false); const w = CR.debug.world; w.levels[m] = t; w.startLevel(m);
            CR.debug.weather.setWeather(m, { instant: true }); CR.debug.setSpeed(3); CR.debug.events.length = 0;
          }, [m, TOPIC[m]]);
          // isles rising
          await until(page, () => { const w = CR.debug.world; return w.phase === 'rise' && (w.isles || []).some(i => i.state === 'rise' && i.rise > 0.35 && i.rise < 0.8); });
          await freeze(page); await shot(`${tg}-rise`);
          await speed(page, 3);
          await until(page, () => { const w = CR.debug.world; return w.state === 'round' && w.phase === 'play' && w.phaseTime > 0.5; });
          await speed(page, 1); await page.waitForTimeout(500);
          await shot(`${tg}-play`); rep.shots[`${tg}-play`].pads = await samplePads(page);
          // surprise
          await page.evaluate(t => { const w = CR.debug.world; w.surprise = t; w._surpriseAt = -1; w._spawnSurprise(); }, SURP[m]);
          await page.waitForTimeout(m === 1 || m === 2 ? 3500 : 1800);
          await shot(`${tg}-surprise`);
          rep.shots[`${tg}-surprise`].who = await page.evaluate(() => { const w = CR.debug.world; return { toucan: w.toucan && { x: w.toucan.x, y: w.toucan.y, state: w.toucan.state }, gibbon: w.gibbon && { x: w.gibbon.x, y: w.gibbon.y, bx: w.gibbon.bx, by: w.gibbon.by, state: w.gibbon.state }, fireflies: w.fireflies && { x: w.fireflies.x, y: w.fireflies.y, state: w.fireflies.state } }; });
          // right tap → aim
          await page.evaluate(() => { const w = CR.debug.world, h = w.isleHit(w.answer().id); w.pointerDown(h.x, h.y); w.pointerUp(h.x, h.y); });
          await until(page, () => CR.debug.world.phase === 'aim' && CR.debug.world.phaseTime > 0.3);
          await freeze(page); await shot(`${tg}-aim`);
          await speed(page, 1);
          await until(page, () => { const r = CR.debug.world.rocket; return CR.debug.world.phase === 'flight' && r.state === 'fly' && (Math.abs(r.rot) > 0.35 || CR.debug.world.phaseTime > 0.9); });
          await freeze(page); await shot(`${tg}-flight`);
          await speed(page, 1);
          await until(page, () => CR.debug.world.rocket.state === 'brake' || CR.debug.events.some(e => e.type === 'dock'));
          await freeze(page); await shot(`${tg}-brake`);
          await speed(page, 1);
          await until(page, () => (CR.debug.world.isles || []).some(i => i.state === 'sink' && i.alpha < 0.75));
          await freeze(page); await shot(`${tg}-dock-sink`);
          await speed(page, 1);
          // bot finishes: sandbars + trail + map stamps
          await page.evaluate(() => { CR.debug.setBot(true, 1); CR.debug.setSpeed(2); });
          await until(page, () => { const w = CR.debug.world; return w.flight >= 2 && w.phase === 'play' && w.phaseTime > 0.3; }, null, 60000).catch(() => {});
          await freeze(page); await shot(`${tg}-stones`);
          await speed(page, 2);
          await until(page, () => { const f = CR.debug.world.finale; return f && f.phase === 'spark' && f.lit > 0.7; });
          await freeze(page); await shot(`${tg}-finale`);
          rep.shots[`${tg}-finale`].lanterns = await page.evaluate(() => (CR.debug.world.garland || []).map(q => ({ x: q.x, y: q.y, slot: q.slot })));
          await speed(page, 1);
          await until(page, () => CR.debug.world.rocket.state === 'loop');
          await page.waitForTimeout(500); await freeze(page); await shot(`${tg}-loop`);
          await speed(page, 2);
          await until(page, () => { const w = CR.debug.world; return w.wipe && w.wipe.t > 0.3 && w.wipe.t < 0.55; });
          await freeze(page); await shot(`${tg}-wipe`, false);
          await speed(page, 2);
        } catch (e) { rep.fails.push(`${tg}: ${e.message.split('\n')[0]}`); await shot(`${tg}-fail`, false); }
      }
      if (!process.env.SKIP_END) try {  // Talk time
        await page.evaluate(() => { CR.debug.setBot(false); const w = CR.debug.world; w.startLevel(1); CR.debug.weather.setWeather(1, { instant: true }); w._startTalk(); CR.debug.setSpeed(1); });
        await until(page, () => CR.debug.mode === 'talk');
        await page.waitForTimeout(1200); await shot('talk', false);
        rep.talk = await page.evaluate(() => { const s = document.getElementById('scrTalk'); const over = []; s.querySelectorAll('*').forEach(e => { if (e.clientWidth > 0 && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2) && getComputedStyle(e).overflow !== 'visible') over.push(e.className + ':' + e.textContent.trim().slice(0, 30)); }); const bs = [...s.querySelectorAll('button')].map(b => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), Math.round(r.left), Math.round(r.top)]; }); return { over, bs }; });
      } catch (e) { rep.fails.push('talk: ' + e.message.split('\n')[0]); await shot('talk-fail', false); }
      if (!process.env.SKIP_END) try {  // session done (night chapter, bot fast)
        await page.evaluate(() => { CR.UI.only(null); const w = CR.debug.world; CR.debug.startGame(); w.startLevel(3); CR.debug.weather.setWeather(3, { instant: true }); CR.debug.setBot(true, 1); CR.debug.setSpeed(10); });
        await until(page, () => CR.debug.mode === 'done', null, 300000);
        await speed(page, 1); await page.waitForTimeout(2600); await shot('done', false);
        rep.done = await page.evaluate(() => { const s = document.getElementById('scrDone'); const p = s.querySelector('.panel') || s; const r = p.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, text: p.textContent.replace(/\s+/g, ' ').trim().slice(0, 80) }; });
      } catch (e) { rep.fails.push('done: ' + e.message.split('\n')[0]); await shot('done-fail', false); }
    } catch (e) { rep.fails.push('fatal: ' + e.message.split('\n')[0]); }
    fs.writeFileSync(path.join(OUT, `${process.env.PREFIX || ''}audit-${dn}-${lang}.json`), JSON.stringify(rep, null, 1));
    console.log(dn, lang, 'fails', rep.fails.length, rep.fails.join(' | '), 'errors', errors.length);
    await ctx.close();
  }
  await browser.close(); srv.close();
})();
