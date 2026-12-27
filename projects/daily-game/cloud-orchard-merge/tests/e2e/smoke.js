// Smoke test: boot, title (bot demo), a real mouse click plants on a square, keyboard cursor + Space plants, a merge,
// bot play at speed 8 through a zone change (the dig), every zone, a game over, then a touch phone (landscape +
// portrait: tap a square plants) and an iPad; zero console errors. Screenshots in tests/out/.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('./serve');
const OUT = path.resolve(__dirname, '../out'); fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const srv = await serve(), GAME = srv.url;
  const b = await chromium.launch();
  const errs = [];
  const watch = (pg, tag) => {
    pg.on('console', m => { if (m.type() === 'error') errs.push(tag + ': ' + m.text()); });
    pg.on('pageerror', e => errs.push(tag + ': ' + e));
    pg.on('requestfailed', r => errs.push(tag + ': failed ' + r.url()));
    pg.on('response', r => { if (r.status() >= 400) errs.push(tag + ': HTTP ' + r.status() + ' ' + r.url()); });
  };
  const cell = (pg, c, r) => pg.evaluate(([c, r]) => DDO.debug.cellToClient(c, r), [c, r]);
  const settle = pg => pg.waitForFunction(() => DDO.debug.world.phase === 'aim', null, { timeout: 8000 });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  watch(p, 'desktop');
  await p.goto(GAME + '?mute=1&seed=7');
  await p.waitForFunction(() => window.DDO && DDO.debug && DDO.debug.mode === 'title', null, { timeout: 15000 });
  await p.waitForTimeout(3000);
  await p.screenshot({ path: OUT + '/smoke_title.png' });
  await p.goto(GAME + '?mute=1&seed=7&autostart=1&diff=easy');
  await p.waitForFunction(() => DDO.debug && DDO.debug.mode === 'playing');
  await p.waitForTimeout(900);
  await p.screenshot({ path: OUT + '/smoke_banner.png' });
  // mouse: hover glides Drizzle, a click plants
  await p.evaluate(() => DDO.debug.clear());
  let [x, y] = await cell(p, 0, 0);
  await p.mouse.move(x, y); await p.waitForTimeout(500);
  const dx = await p.evaluate(() => DDO.debug.world.drizzle.x);
  if (!(dx < 1.2)) errs.push('hover did not glide Drizzle to column 0: ' + dx);
  await p.mouse.click(x, y);
  await settle(p);
  if (!(await p.evaluate(() => !!DDO.debug.world.grid[0][0]))) errs.push('click did not plant at (0,0)');
  // a merge: two seeds next to (2,0), plant a seed there
  await p.evaluate(() => { const w = DDO.debug.world; DDO.debug.set(1, 0, 'plant', 0); DDO.debug.set(3, 0, 'plant', 0); w.current = { id: 999, kind: 'plant', tier: 0, born: 0 }; });
  [x, y] = await cell(p, 2, 0);
  await p.mouse.move(x, y); await p.waitForTimeout(300);
  await p.screenshot({ path: OUT + '/smoke_hover.png' });
  await p.mouse.click(x, y);
  await p.waitForTimeout(250);
  await p.screenshot({ path: OUT + '/smoke_merge.png' });
  await settle(p);
  const g2 = await p.evaluate(() => { const q = DDO.debug.world.grid[0][2]; return q && q.kind + q.tier; });
  if (g2 !== 'plant1') errs.push('3 seeds did not merge into a sprout at (2,0): ' + g2);
  // keyboard: arrows + Space
  const before = await p.evaluate(() => DDO.debug.world.stats.drops);
  await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowUp'); await p.keyboard.press('Space');
  await settle(p);
  const after = await p.evaluate(() => DDO.debug.world.stats.drops);
  if (after !== before + 1) errs.push('keyboard did not plant: ' + before + ' → ' + after);
  // bot play through a zone change (the dig transition)
  await p.evaluate(() => { DDO.debug.startGame(); DDO.debug.setBot(true, 1); DDO.debug.setSpeed(8); });
  await p.waitForFunction(() => DDO.debug.world.phase === 'clear', null, { timeout: 120000 }).catch(() => errs.push('no zone clear'));
  await p.evaluate(() => DDO.debug.setSpeed(1));
  await p.waitForTimeout(600);
  await p.screenshot({ path: OUT + '/smoke_clear.png' });
  await p.waitForTimeout(800);
  await p.screenshot({ path: OUT + '/smoke_dig.png' });
  await p.waitForFunction(() => DDO.debug.world.level >= 1, null, { timeout: 30000 }).catch(() => errs.push('no level 2'));
  await p.waitForTimeout(700);
  await p.screenshot({ path: OUT + '/smoke_levelup.png' });
  for (const lv of [0, 1, 2, 3]) {
    await p.evaluate(l => { DDO.debug.setBot(false); DDO.debug.gotoLevel(l); DDO.debug.setSpeed(4); }, lv);
    await p.waitForTimeout(3000);
    await p.evaluate(() => DDO.debug.setSpeed(1));
    await p.waitForTimeout(300);
    await p.screenshot({ path: OUT + '/smoke_zone' + lv + '.png' });
    const sc = await p.evaluate(() => DDO.debug.getState());
    if (sc.zone !== lv || sc.scene !== lv) errs.push('zone ' + lv + ': world zone ' + sc.zone + ', scene ' + sc.scene);
  }
  // game over: fill the board on Hard (no Mo)
  await p.goto(GAME + '?mute=1&seed=7&autostart=1&diff=hard');
  await p.waitForFunction(() => DDO.debug && DDO.debug.mode === 'playing');
  await p.evaluate(() => DDO.debug.fill(1));
  await p.waitForTimeout(300);
  const free = await p.evaluate(() => { const w = DDO.debug.world; for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) if (!w.grid[r][c]) return [c, r]; return null; });
  if (free) {
    await p.evaluate(() => { DDO.debug.world.current = { id: 998, kind: 'pebble', tier: 0, born: 0 }; });
    [x, y] = await cell(p, free[0], free[1]); await p.mouse.click(x, y);
  }
  await p.waitForFunction(() => DDO.debug.mode === 'over', null, { timeout: 20000 }).catch(() => errs.push('no game over'));
  await p.waitForTimeout(800);
  await p.screenshot({ path: OUT + '/smoke_over.png' });
  const st = await p.evaluate(() => DDO.debug.stats);
  if (st.errors.length) errs.push(...st.errors);
  // touch phone in landscape: a tap plants
  const m = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  watch(m, 'phone');
  await m.goto(GAME + '?mute=1&seed=3&autostart=1');
  await m.waitForFunction(() => window.DDO && DDO.debug && DDO.debug.mode === 'playing');
  await m.evaluate(() => DDO.debug.clear());
  await m.waitForTimeout(400);
  [x, y] = await cell(m, 4, 1);
  await m.touchscreen.tap(x, y);
  await settle(m).catch(() => {});
  if (!(await m.evaluate(() => !!DDO.debug.world.grid[1][4]))) errs.push('phone: tap did not plant at (4,1)');
  await m.screenshot({ path: OUT + '/smoke_phone.png' });
  const pp = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  watch(pp, 'portrait');
  await pp.goto(GAME + '?mute=1&seed=3&autostart=1');
  await pp.waitForFunction(() => window.DDO && DDO.debug && DDO.debug.mode === 'playing');
  await pp.evaluate(() => DDO.debug.clear());
  [x, y] = await cell(pp, 5, 4);
  await pp.touchscreen.tap(x, y);
  await settle(pp).catch(() => {});
  if (!(await pp.evaluate(() => !!DDO.debug.world.grid[4][5]))) errs.push('portrait: tap did not plant at (5,4)');
  await pp.evaluate(() => { DDO.debug.setBot(true, 1); DDO.debug.setSpeed(3); });
  await pp.waitForTimeout(2500);
  await pp.evaluate(() => DDO.debug.setSpeed(1));
  await pp.screenshot({ path: OUT + '/smoke_portrait.png' });
  const ip = await b.newPage({ viewport: { width: 768, height: 1024 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  watch(ip, 'ipad');
  await ip.goto(GAME + '?mute=1&seed=3&autostart=1&bot=1&speed=2');
  await ip.waitForTimeout(3000);
  await ip.screenshot({ path: OUT + '/smoke_ipad_portrait.png' });
  const il = await b.newPage({ viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  watch(il, 'ipad-l');
  await il.goto(GAME + '?mute=1&seed=3&autostart=1&bot=1&speed=2');
  await il.waitForTimeout(3000);
  await il.screenshot({ path: OUT + '/smoke_ipad_landscape.png' });
  await b.close(); srv.close();
  if (errs.length) { console.log('FAIL\n' + errs.join('\n')); process.exit(1); }
  console.log('PASS smoke');
})();
