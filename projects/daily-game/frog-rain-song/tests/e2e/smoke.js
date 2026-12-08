// Smoke test: boot, title (bot demo), Get Ready, Space / click / touch hops, bot play at speed through a level change,
// every zone (incl. the dark night), game over; zero console errors. Screenshots in tests/out/.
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
  await p.waitForFunction(() => window.PRS && PRS.debug && PRS.debug.mode === 'title', null, { timeout: 15000 });
  await p.waitForTimeout(3500);
  await p.screenshot({ path: OUT + '/smoke_title.png' });
  const demo = await p.evaluate(() => PRS.debug.world.phase);
  if (demo !== 'playing') errs.push('title demo is not hopping: ' + demo);

  await p.goto(GAME + '?mute=1&seed=7&autostart=1&diff=easy');
  await p.waitForFunction(() => PRS.debug && PRS.debug.mode === 'ready');
  await p.waitForTimeout(700);
  await p.screenshot({ path: OUT + '/smoke_ready.png' });
  await p.keyboard.press('Space');
  await p.waitForTimeout(100);
  let st = await p.evaluate(() => ({ mode: PRS.debug.mode, phase: PRS.debug.world.phase, vy: PRS.debug.world.frog.vy }));
  if (st.mode !== 'playing' || st.phase !== 'playing' || !(st.vy < 0)) errs.push('Space did not start / hop: ' + JSON.stringify(st));
  // click hops
  await p.waitForTimeout(500);
  const f0 = await p.evaluate(() => PRS.debug.world.stats.hops);
  await p.mouse.click(640, 400);
  const f1 = await p.evaluate(() => PRS.debug.world.stats.hops);
  if (f1 !== f0 + 1) errs.push('click did not hop: ' + f0 + ' → ' + f1);
  // HUD pause button must not hop
  await p.waitForTimeout(200);
  const f2 = await p.evaluate(() => PRS.debug.world.stats.hops);
  await p.click('#btnPause');
  const f3 = await p.evaluate(() => ({ flaps: PRS.debug.world.stats.hops, mode: PRS.debug.mode }));
  if (f3.flaps !== f2 || f3.mode !== 'paused') errs.push('pause button hoped or did not pause: ' + JSON.stringify(f3));
  await p.click('#btnResume');
  // bot play through a level change
  await p.evaluate(() => { PRS.debug.setBot(true, 1); PRS.debug.setSpeed(8); });
  await p.waitForTimeout(1200);
  await p.screenshot({ path: OUT + '/smoke_play.png' });
  await p.waitForFunction(() => PRS.debug.world.level >= 1, null, { timeout: 20000 }).catch(() => errs.push('no level change at speed 8'));
  await p.evaluate(() => PRS.debug.setSpeed(1));
  for (let z = 0; z < 4; z++) {
    await p.evaluate(z => { PRS.debug.gotoLevel(z); PRS.debug.world.levelT = z === 3 ? 30 : 10; }, z);
    await p.waitForTimeout(1900);
    await p.screenshot({ path: OUT + `/smoke_zone${z}.png` });
  }
  // game over
  await p.evaluate(() => { PRS.debug.setBot(false); const w = PRS.debug.world; w.hearts = 1; w.frog.hurtT = 0; w.frog.onGround = false; w.frog.plat = -1; w.frog.y = 487; w.frog.prevY = 487; w.frog.vy = 400; });
  await p.waitForFunction(() => PRS.debug.mode === 'over', null, { timeout: 15000 }).catch(() => errs.push('no game over'));
  await p.waitForTimeout(500);
  await p.screenshot({ path: OUT + '/smoke_over.png' });

  // phone (touch) layout + touch tap
  const ctx = await b.newContext({ ...devices['iPhone 13 landscape'] });
  const ph = await ctx.newPage();
  ph.on('pageerror', e => errs.push('phone: ' + e));
  await ph.goto(GAME + '?mute=1&seed=3&autostart=1');
  await ph.waitForFunction(() => PRS.debug && PRS.debug.mode === 'ready');
  await ph.touchscreen.tap(400, 200);
  await ph.waitForTimeout(150);
  const pm = await ph.evaluate(() => PRS.debug.mode);
  if (pm !== 'playing') errs.push('touch tap did not start on phone: ' + pm);
  await ph.waitForTimeout(1500);
  await ph.screenshot({ path: OUT + '/smoke_phone.png' });
  await b.close();
  if (errs.length) { console.log('FAIL\n' + errs.join('\n')); process.exit(1); }
  console.log('PASS smoke');
})();
