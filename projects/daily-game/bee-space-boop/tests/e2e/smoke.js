// Smoke test (Hum's Cupcake Moons): boot, title (bot demo), a real click on a cupcake holder, a click on a napper, keys 1–9,
// size 1 vs 5 and a Big Buzz, a touch tap on a phone, bot play at speed through a chapter change, every chapter, game over; zero console errors.
// Screenshots in tests/out/.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const OUT = path.resolve(__dirname, '../out'); fs.mkdirSync(OUT, { recursive: true });
// screen position of hole i's hit-zone centre
const holeXY = (pg, i) => pg.evaluate(i => {
  const R = HCM.Game.renderer, h = HCM.debug.world.holes[i], r = R.canvas.getBoundingClientRect();
  const k = R.k / (R.canvas.width / r.width);
  return [r.left + R.ox / (R.canvas.width / r.width) + h.x * k, r.top + R.oy / (R.canvas.height / r.height) + (h.y - 45 * h.s) * k];
}, i);
(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  p.on('pageerror', e => errs.push(String(e)));
  await p.goto(GAME + '?mute=1&seed=7');
  await p.waitForFunction(() => window.HCM && HCM.debug && HCM.debug.mode === 'title', null, { timeout: 15000 });
  await p.waitForTimeout(3500);
  await p.screenshot({ path: OUT + '/smoke_title.png' });
  await p.goto(GAME + '?mute=1&seed=7&autostart=1&diff=easy');
  await p.waitForFunction(() => HCM.debug && HCM.debug.mode === 'playing');
  await p.waitForTimeout(900);
  await p.screenshot({ path: OUT + '/smoke_banner.png' });
  // a real click on a matching friend
  await p.evaluate(() => { const w = HCM.debug.world; w.holes.forEach((h, i) => { h.critter = null; }); HCM.debug.spawn(1, 'firefly'); });
  await p.waitForTimeout(400);
  let [x, y] = await holeXY(p, 1);
  const s0 = await p.evaluate(() => HCM.debug.world.score);
  await p.mouse.click(x, y);
  await p.waitForTimeout(120);
  await p.screenshot({ path: OUT + '/smoke_boop.png' });
  const s1 = await p.evaluate(() => HCM.debug.world.score);
  if (!(s1 > s0)) errs.push('click on a firefly holder did not score: ' + s0 + ' → ' + s1);
  await p.waitForTimeout(600);
  // a napper
  await p.evaluate(() => { HCM.debug.spawn(4, 'sleepy'); });
  await p.waitForTimeout(400);
  [x, y] = await holeXY(p, 4);
  const l0 = await p.evaluate(() => HCM.debug.world.leaves);
  await p.mouse.click(x, y);
  await p.waitForTimeout(150);
  await p.screenshot({ path: OUT + '/smoke_wrong.png' });
  const l1 = await p.evaluate(() => HCM.debug.world.leaves);
  if (!(l1 === l0 - 1)) errs.push('waking a napper did not cost a heart: ' + l0 + ' → ' + l1);
  await p.waitForTimeout(700);
  // keyboard 1–9
  await p.evaluate(() => { HCM.debug.spawn(0, 'gold'); });
  await p.waitForTimeout(400);
  const b0 = await p.evaluate(() => HCM.debug.world.boops);
  await p.keyboard.press('Digit1');
  const b1 = await p.evaluate(() => HCM.debug.world.boops);
  if (!(b1 === b0 + 1)) errs.push('key 1 did not boop: ' + b0 + ' → ' + b1);
  // the twist: size 1 vs size 5, and a Big Buzz catching the neighbours
  await p.waitForTimeout(900);
  await p.screenshot({ path: OUT + '/smoke_size1.png' });
  await p.evaluate(() => { const w = HCM.debug.world; w._spawn = () => -1; w.holes.forEach(h => { h.critter = null; }); HCM.debug.setSize(5); [0, 1, 2, 3, 4, 5].forEach(i => HCM.debug.spawn(i, 'firefly')); });
  await p.waitForTimeout(700);
  await p.screenshot({ path: OUT + '/smoke_size5.png' });
  const bz0 = await p.evaluate(() => HCM.debug.world.boops);
  [x, y] = await holeXY(p, 4);
  await p.mouse.click(x, y);
  await p.waitForTimeout(330);
  await p.screenshot({ path: OUT + '/smoke_bigbuzz.png' });
  await p.waitForTimeout(250);
  await p.screenshot({ path: OUT + '/smoke_bigbuzz2.png' });
  const bz1 = await p.evaluate(() => HCM.debug.world.boops);
  if (!(bz1 >= bz0 + 2)) errs.push('Big Buzz at size 5 did not catch a neighbour: ' + bz0 + ' → ' + bz1);
  const sz = await p.evaluate(() => HCM.debug.getState().size);
  if (sz !== 5) errs.push('setSize(5) / getState().size: ' + sz);
  // bot play through a biome change
  await p.evaluate(() => { HCM.debug.startGame(); HCM.debug.setBot(true, 1); HCM.debug.setSpeed(8); });
  await p.waitForTimeout(1500);
  await p.evaluate(() => HCM.debug.setSpeed(1));
  await p.waitForTimeout(400);
  await p.screenshot({ path: OUT + '/smoke_play.png' });
  await p.evaluate(() => HCM.debug.setSpeed(8));
  await p.waitForFunction(() => HCM.debug.world.level >= 1, null, { timeout: 60000 }).catch(() => errs.push('no level 2'));
  await p.evaluate(() => HCM.debug.setSpeed(1));
  await p.waitForTimeout(700);
  await p.screenshot({ path: OUT + '/smoke_levelup.png' });
  for (const lv of [1, 2, 3]) {
    await p.evaluate(l => { HCM.debug.gotoLevel(l); HCM.debug.setSpeed(2); }, lv);
    await p.waitForTimeout(4000);
    await p.evaluate(() => HCM.debug.setSpeed(1));
    await p.waitForTimeout(300);
    await p.screenshot({ path: OUT + '/smoke_zone' + lv + '.png' });
  }
  // game over: tap only nappers
  await p.evaluate(() => {
    HCM.debug.setBot(false); HCM.debug.setSpeed(4);
    window._t = setInterval(() => { const w = HCM.debug.world; w.holes.forEach((h, i) => { if (h.critter && h.critter.type === 'sleepy') HCM.debug.tap(i); }); }, 50);
  });
  await p.waitForFunction(() => HCM.debug.mode === 'over', null, { timeout: 120000 }).catch(() => errs.push('no game over'));
  await p.evaluate(() => { clearInterval(window._t); HCM.debug.setSpeed(1); });
  await p.waitForTimeout(800);
  await p.screenshot({ path: OUT + '/smoke_over.png' });
  // touch phone in landscape: a tap on a firefly holder boops
  const m = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  m.on('pageerror', e => errs.push('mobile: ' + e));
  await m.goto(GAME + '?mute=1&seed=3&autostart=1');
  await m.waitForFunction(() => window.HCM && HCM.debug && HCM.debug.mode === 'playing');
  await m.evaluate(() => { HCM.debug.spawn(3, 'firefly'); });
  await m.waitForTimeout(400);
  [x, y] = await holeXY(m, 3);
  await m.touchscreen.tap(x, y);
  await m.waitForTimeout(150);
  if ((await m.evaluate(() => HCM.debug.world.boops)) !== 1) errs.push('touch tap did not boop');
  await m.screenshot({ path: OUT + '/smoke_phone.png' });
  const pp = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  await pp.goto(GAME + '?mute=1&seed=3&autostart=1');
  await pp.waitForTimeout(1500);
  await pp.screenshot({ path: OUT + '/smoke_portrait.png' });
  const ip = await b.newPage({ viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  await ip.goto(GAME + '?mute=1&seed=3&autostart=1&bot=1&speed=2');
  await ip.waitForTimeout(3500);
  await ip.screenshot({ path: OUT + '/smoke_ipad.png' });
  const st = await p.evaluate(() => HCM.debug.stats);
  if (st.errors.length) errs.push(...st.errors);
  await b.close();
  if (errs.length) { console.log('FAIL\n' + errs.join('\n')); process.exit(1); }
  console.log('PASS smoke');
})();
