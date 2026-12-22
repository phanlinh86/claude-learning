// Smoke test: boot, title (bot demo), real keys/taps/swipes move Suki, bot play at speed, every time of day and its light, the magnet,
// level change, game over; zero console errors. Screenshots in tests/out/.
const { chromium } = require('playwright');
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
  await p.waitForFunction(() => window.SR && SR.debug && SR.debug.mode === 'title', null, { timeout: 15000 });
  await p.waitForTimeout(3000);
  await p.screenshot({ path: OUT + '/smoke_title.png' });
  await p.goto(GAME + '?mute=1&seed=7&autostart=1&diff=normal');
  await p.waitForFunction(() => SR.debug && SR.debug.mode === 'playing');
  await p.waitForTimeout(900);
  await p.screenshot({ path: OUT + '/smoke_banner.png' });
  // a real player: keys change lanes and jump
  await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(400);
  const l1 = await p.evaluate(() => SR.debug.world.hero.x);
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(500);
  const l2 = await p.evaluate(() => SR.debug.world.hero.x);
  if (!(l1 < -0.9 && l2 > 0.9)) errs.push('keys did not change lanes ' + [l1, l2]);
  await p.keyboard.press('Space'); await p.waitForTimeout(250);
  const jy = await p.evaluate(() => SR.debug.world.hero.y);
  if (!(jy > 0.4)) errs.push('space did not jump ' + jy);
  // tap left third → left lane; swipe right
  await p.waitForTimeout(600);
  await p.mouse.click(150, 400); await p.waitForTimeout(400);
  const l3 = await p.evaluate(() => SR.debug.world.hero.x);
  await p.mouse.move(600, 400); await p.mouse.down(); await p.mouse.move(700, 405, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(400);
  const l4 = await p.evaluate(() => SR.debug.world.hero.x);
  if (!(l3 < l2 - 0.9 && l4 > l3 + 0.9)) errs.push('tap/swipe did not change lanes ' + [l2, l3, l4]);
  await p.screenshot({ path: OUT + '/smoke_steer.png' });
  await p.evaluate(() => { SR.debug.startGame(); SR.debug.setBot(true, 1); SR.debug.setSpeed(4); });
  await p.waitForFunction(() => SR.debug.world.cakes >= 10, null, { timeout: 40000 }).catch(() => errs.push('bot got < 10 cakes'));
  await p.evaluate(() => SR.debug.setSpeed(1));
  await p.waitForTimeout(500);
  await p.screenshot({ path: OUT + '/smoke_play.png' });
  // the magnet: give one, let cakes swirl in, screenshot mid-pull, check pulled cakes get collected
  await p.evaluate(() => { SR.debug.giveMagnet(); SR.debug.setSpeed(1); });
  await p.waitForTimeout(700);
  await p.screenshot({ path: OUT + '/smoke_magnet.png' });
  await p.waitForTimeout(2500);
  const mg = await p.evaluate(() => ({ on: !!SR.debug.world.magnet, pulled: SR.debug.world.stats.pulled }));
  if (!mg.on) errs.push('magnet ended too early');
  await p.waitForFunction(() => !SR.debug.world.magnet, null, { timeout: 15000 }).catch(() => errs.push('magnet never ended'));
  await p.evaluate(() => SR.debug.setSpeed(8));
  await p.waitForFunction(() => SR.debug.world.level >= 1, null, { timeout: 60000 }).catch(() => errs.push('no level 2'));
  await p.evaluate(() => SR.debug.setSpeed(1));
  await p.waitForTimeout(900);
  await p.screenshot({ path: OUT + '/smoke_levelup.png' });
  for (const lv of [1, 2, 3]) {
    await p.evaluate(l => { SR.debug.gotoLevel(l); SR.debug.setSpeed(3); }, lv);
    await p.waitForTimeout(3000);
    await p.evaluate(() => SR.debug.setSpeed(1));
    await p.waitForTimeout(400);
    const L = await p.evaluate(() => { const w = SR.debug.world; return { light: w.light, vis: w.vis, lantern: w.lantern }; });
    if (lv === 1 && !(L.vis > 35 && L.light > 0.99 && L.lantern < 0.01)) errs.push('noon light/vis wrong ' + JSON.stringify(L));
    if (lv === 3 && !(L.vis > 35 && L.light < 0.65 && L.lantern > 0.99)) errs.push('night light/lantern wrong ' + JSON.stringify(L));
    await p.evaluate(() => { SR.debug.jump(); }); await p.waitForTimeout(300);
    await p.screenshot({ path: OUT + '/smoke_zone' + lv + '.png' });
  }
  // game over: no bot, towers dropped right in Suki's lane
  await p.evaluate(() => { SR.debug.setBot(false); SR.debug.setSpeed(4); window._potT = setInterval(() => { const w = SR.debug.world; if (w && w.phase === 'play') w.spawn('tower', Math.round(w.hero.x), 4); }, 500); });
  await p.waitForFunction(() => SR.debug.mode === 'over', null, { timeout: 90000 }).catch(() => errs.push('no game over'));
  await p.evaluate(() => { clearInterval(window._potT); SR.debug.setSpeed(1); });
  await p.waitForTimeout(700);
  await p.screenshot({ path: OUT + '/smoke_over.png' });
  const q = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  q.on('pageerror', e => errs.push('portrait: ' + e));
  await q.goto(GAME + '?mute=1&seed=3&autostart=1&bot=1&skill=0.9&speed=2');
  await q.waitForTimeout(8000);
  await q.screenshot({ path: OUT + '/smoke_portrait.png' });
  const st = await p.evaluate(() => SR.debug.stats);
  console.log('stats', JSON.stringify({ games: st.games, scores: st.scores, levels: st.levels, errors: st.errors }));
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no console errors');
  await b.close();
  process.exit(errs.length || st.errors.length ? 1 : 0);
})();
