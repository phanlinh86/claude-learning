// Score Card capture (Tuck's Egg Parade) at 960x540, iPad and iPhone. Output: tests/out/visual/scorecard_*.png
const { chromium } = require('playwright'); const path = require('path');
const GAME = process.env.GAME_URL || ('file://' + path.resolve(__dirname, '../../game/index.html'));
const OUT = path.resolve(__dirname, '../out/visual');
(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  for (const [n, o] of Object.entries({ '960': { viewport: { width: 960, height: 540 } }, ipad: { viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, iphoneP: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, iphoneL: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } })) {
    const c = await b.newContext(o); const p = await c.newPage();
    await p.goto(GAME + '?mute=1&seed=7&autostart=1&bot=1&speed=3');
    await p.waitForFunction(() => window.TE && TE.debug && TE.debug.mode !== 'boot');
    await p.waitForTimeout(5000);
    await p.evaluate(() => { const w = TE.debug.world; w.score = 1234; TE.Game.run.notes = 31; TE.Game.run.golds = 2; TE.Game.run.longest = 14; w._die(); });
    await p.waitForTimeout(2500);
    const btn = await p.$('text=Score Card'); if (btn) { await btn.click(); await p.waitForTimeout(1500); }
    await p.screenshot({ path: path.join(OUT, 'scorecard_' + n + '.png') }); console.log('scorecard_' + n, !!btn);
    await c.close();
  }
  await b.close();
})();
