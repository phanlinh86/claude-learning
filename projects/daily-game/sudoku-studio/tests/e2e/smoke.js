// Smoke test: boot → title → New Game screen → generate 9×9 → play by hand (tap cells + pad) → notes, undo, hint →
// bot solves at speed → win panel; a 16×16 and a 6×6 game; portrait phone; zero console errors. Shots in tests/out/.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const OUT = path.resolve(__dirname, '../out'); fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const errs = [];
  const page = async (vp, extra) => {
    const p = await b.newPage(Object.assign({ viewport: vp }, extra || {}));
    p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    p.on('pageerror', e => errs.push(String(e)));
    return p;
  };
  const p = await page({ width: 1280, height: 720 });
  await p.goto(GAME + '?mute=1&seed=7');
  await p.waitForFunction(() => window.SDK && SDK.debug && SDK.debug.mode === 'title', null, { timeout: 15000 });
  await p.waitForTimeout(800);
  await p.screenshot({ path: OUT + '/smoke_title.png' });
  await p.click('#btnPlay'); await p.waitForTimeout(400);
  await p.screenshot({ path: OUT + '/smoke_new.png' });
  await p.click('#btnStart');
  await p.waitForFunction(() => SDK.debug.mode === 'playing', null, { timeout: 15000 });
  await p.waitForTimeout(700);
  // hand play: tap an empty cell, then the right digit on the pad
  const st = await p.evaluate(() => SDK.debug.getState());
  const i = st.grid.findIndex(v => !v), d = st.solution[i];
  await p.click(`.cell[data-i="${i}"]`); await p.click(`.pad-btn[data-d="${d}"]`);
  let s2 = await p.evaluate(() => SDK.debug.getState());
  if (s2.grid[i] !== d) errs.push('tap-place failed');
  await p.keyboard.press('n'); const j = s2.grid.findIndex(v => !v);
  await p.click(`.cell[data-i="${j}"]`); await p.keyboard.press('1'); await p.keyboard.press('2');
  s2 = await p.evaluate(() => SDK.debug.getState());
  if (s2.notes[j] !== 3) errs.push('notes failed ' + s2.notes[j]);
  await p.keyboard.press('n'); await p.keyboard.press('z'); await p.keyboard.press('z');
  s2 = await p.evaluate(() => SDK.debug.getState());
  if (s2.notes[j] !== 0) errs.push('undo failed');
  await p.click('#btnHint'); await p.waitForTimeout(300);
  s2 = await p.evaluate(() => SDK.debug.getState());
  if (s2.hints !== 1) errs.push('hint failed');
  await p.screenshot({ path: OUT + '/smoke_play.png' });
  await p.evaluate(() => { SDK.debug.setBot(true, 0.9); SDK.debug.setSpeed(60); });
  await p.waitForFunction(() => SDK.debug.mode === 'over', null, { timeout: 60000 }).catch(() => errs.push('bot did not finish 9x9'));
  await p.waitForTimeout(1600);
  await p.screenshot({ path: OUT + '/smoke_win.png' });
  await p.evaluate(() => SDK.debug.setBot(false));
  // 16×16 hard
  await p.evaluate(() => SDK.debug.newGame({ bw: 4, bh: 4, diff: 'hard', seed: 3 }));
  await p.waitForFunction(() => SDK.debug.mode === 'playing', null, { timeout: 20000 });
  await p.evaluate(() => SDK.debug.solveAll(20)); await p.waitForTimeout(500);
  await p.screenshot({ path: OUT + '/smoke_16.png' });
  // 6×6 expert, night theme
  await p.evaluate(() => SDK.debug.newGame({ bw: 3, bh: 2, diff: 'expert', seed: 4 }));
  await p.waitForFunction(() => SDK.debug.mode === 'playing', null, { timeout: 20000 });
  await p.waitForTimeout(900);
  await p.screenshot({ path: OUT + '/smoke_6.png' });
  // portrait phone, 9×9 medium
  const q = await page({ width: 390, height: 844 }, { deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  await q.goto(GAME + '?mute=1&seed=5&autostart=1&bw=3&bh=3&diff=medium');
  await q.waitForFunction(() => SDK.debug.mode === 'playing', null, { timeout: 15000 });
  await q.waitForTimeout(800);
  await q.screenshot({ path: OUT + '/smoke_portrait.png' });
  await q.evaluate(() => SDK.debug.newGame({ bw: 4, bh: 4, diff: 'easy', seed: 9 }));
  await q.waitForFunction(() => SDK.debug.mode === 'playing', null, { timeout: 20000 }); await q.waitForTimeout(600);
  await q.screenshot({ path: OUT + '/smoke_portrait16.png' });
  const lq = await page({ width: 844, height: 390 }, { deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  await lq.goto(GAME + '?mute=1&seed=5&autostart=1&bw=4&bh=3&diff=easy');
  await lq.waitForFunction(() => SDK.debug.mode === 'playing', null, { timeout: 15000 }); await lq.waitForTimeout(800);
  await lq.screenshot({ path: OUT + '/smoke_landscape_phone.png' });
  const st2 = await p.evaluate(() => SDK.debug.stats);
  console.log('stats', JSON.stringify({ games: st2.games, wins: st2.wins, errors: st2.errors }));
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no console errors');
  await b.close();
  process.exit(errs.length || st2.errors.length ? 1 : 0);
})();
