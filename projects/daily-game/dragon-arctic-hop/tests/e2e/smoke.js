// Smoke test: boot, title (bot demo), Get Ready, Space / click / touch hops, bot play at speed through a level change,
// every planet by day and by night (day/night cycle), game over; zero console errors. Screenshots in tests/out/.
const { chromium, devices } = require('playwright');
const path = require('path'), fs = require('fs');
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const OUT = path.resolve(__dirname, '../out'); fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  p.on('pageerror', e => errs.push(String(e)));
  await p.goto(GAME + '?mute=1&seed=7');
  await p.waitForFunction(() => window.EAH && EAH.debug && EAH.debug.mode === 'title', null, { timeout: 15000 });
  await p.waitForTimeout(3500);
  await p.screenshot({ path: OUT + '/smoke_title.png' });
  const demo = await p.evaluate(() => EAH.debug.world.phase);
  if (demo !== 'playing') errs.push('title demo is not hopping: ' + demo);

  await p.goto(GAME + '?mute=1&seed=7&autostart=1&diff=easy');
  await p.waitForFunction(() => EAH.debug && EAH.debug.mode === 'ready');
  await p.waitForTimeout(700);
  await p.screenshot({ path: OUT + '/smoke_ready.png' });
  await p.keyboard.press('Space');
  await p.waitForTimeout(100);
  let st = await p.evaluate(() => ({ mode: EAH.debug.mode, phase: EAH.debug.world.phase, vy: EAH.debug.world.frog.vy }));
  if (st.mode !== 'playing' || st.phase !== 'playing' || !(st.vy < 0)) errs.push('Space did not start / hop: ' + JSON.stringify(st));
  // click hops
  await p.waitForTimeout(500);
  const f0 = await p.evaluate(() => EAH.debug.world.stats.hops);
  await p.mouse.click(640, 400);
  const f1 = await p.evaluate(() => EAH.debug.world.stats.hops);
  if (f1 !== f0 + 1) errs.push('click did not hop: ' + f0 + ' → ' + f1);
  // HUD pause button must not hop
  await p.waitForTimeout(200);
  const f2 = await p.evaluate(() => EAH.debug.world.stats.hops);
  await p.click('#btnPause');
  const f3 = await p.evaluate(() => ({ flaps: EAH.debug.world.stats.hops, mode: EAH.debug.mode }));
  if (f3.flaps !== f2 || f3.mode !== 'paused') errs.push('pause button hoped or did not pause: ' + JSON.stringify(f3));
  await p.click('#btnResume');
  // bot play through a level change
  await p.evaluate(() => { EAH.debug.setBot(true, 1); EAH.debug.setSpeed(8); });
  await p.waitForTimeout(1200);
  await p.screenshot({ path: OUT + '/smoke_play.png' });
  await p.waitForFunction(() => EAH.debug.world.level >= 1, null, { timeout: 20000 }).catch(() => errs.push('no level change at speed 8'));
  await p.evaluate(() => EAH.debug.setSpeed(1));
  // every planet: once in its brightest moment and once in its darkest (found with world.dayAt)
  for (let z = 0; z < 4; z++) {
    const tt = await p.evaluate(z => {
      const w = EAH.debug.world, L = w.levelLen || 60; let lo = { t: 5, l: 2 }, hi = { t: 5, l: -1 };
      for (let t = 3; t < L - 3; t += 0.5) { const d = w.dayAt ? w.dayAt(t, z) : { light: 1 }; if (d.light < lo.l) lo = { t, l: d.light }; if (d.light > hi.l) hi = { t, l: d.light }; }
      return { day: hi, night: lo };
    }, z);
    for (const which of ['day', 'night']) {
      await p.evaluate(([z, t]) => { EAH.debug.gotoLevel(z); EAH.debug.world.levelT = t; }, [z, tt[which].t]);
      await p.waitForTimeout(1900);
      const d = await p.evaluate(() => { const d = EAH.debug.world.day; return d ? { light: d.light, phase: d.phase, vis: d.vis } : null; });
      if (!d || !(d.light >= 0 && d.light <= 1) || !(d.vis > 0)) errs.push('world.day missing or bad on planet ' + z + ': ' + JSON.stringify(d));
      await p.screenshot({ path: OUT + `/smoke_zone${z}_${which}.png` });
    }
  }
  // game over
  await p.evaluate(() => { EAH.debug.setBot(false); const w = EAH.debug.world; w.hearts = 1; w.frog.hurtT = 0; w.frog.onGround = false; w.frog.plat = -1; w.frog.y = 487; w.frog.prevY = 487; w.frog.vy = 400; });
  await p.waitForFunction(() => EAH.debug.mode === 'over', null, { timeout: 15000 }).catch(() => errs.push('no game over'));
  await p.waitForTimeout(500);
  await p.screenshot({ path: OUT + '/smoke_over.png' });

  // phone (touch) layout + touch tap
  const ctx = await b.newContext({ ...devices['iPhone 13 landscape'] });
  const ph = await ctx.newPage();
  ph.on('pageerror', e => errs.push('phone: ' + e));
  await ph.goto(GAME + '?mute=1&seed=3&autostart=1');
  await ph.waitForFunction(() => EAH.debug && EAH.debug.mode === 'ready');
  await ph.touchscreen.tap(400, 200);
  await ph.waitForTimeout(150);
  const pm = await ph.evaluate(() => EAH.debug.mode);
  if (pm !== 'playing') errs.push('touch tap did not start on phone: ' + pm);
  await ph.waitForTimeout(1500);
  await ph.screenshot({ path: OUT + '/smoke_phone.png' });
  await b.close();
  if (errs.length) { console.log('FAIL\n' + errs.join('\n')); process.exit(1); }
  console.log('PASS smoke');
})();
