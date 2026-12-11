// Visual QA extras: full-res trot frames (seam check), serve with the aim arc per biome (before auto-serve),
// hay-net beads vs ball close-up, the gravity gauge crops at 3x, portrait banner.
// Run: node tests/visual/extra.js → tests/out/visual/x_*.png
'use strict';
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('../e2e/serve');
const OUT = path.resolve(__dirname, '../out/visual'); fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const srv = await serve(), b = await chromium.launch();
  const open = async (vp, q, extra) => {
    const ctx = await b.newContext(Object.assign({ viewport: vp, deviceScaleFactor: 1 }, extra || {}));
    const p = await ctx.newPage();
    await p.goto(srv.url + '?mute=1&adaptive=0&' + q);
    await p.waitForFunction(() => window.CFF && CFF.debug && CFF.debug.mode && CFF.debug.mode !== 'boot');
    return p;
  };
  // trot: freeze at t ≈ 0.3 / 0.5 / 0.7
  let p = await open({ width: 1280, height: 720 }, 'seed=5&autostart=1&diff=easy');
  await p.waitForTimeout(3000);
  await p.evaluate(() => { CFF.debug.clearBricks(1); CFF.debug.serve(); CFF.debug.setBot(true, 1); CFF.debug.setSpeed(3); });
  await p.waitForFunction(() => CFF.debug.world.phase === 'clear', null, { timeout: 60000 });
  for (const tt of [0.3, 0.5, 0.7]) {
    await p.evaluate(() => CFF.debug.setSpeed(0.3));
    await p.waitForFunction(t => CFF.Game.renderer.vis.t >= t, tt);
    await p.evaluate(() => CFF.debug.setSpeed(0.0001)); await p.waitForTimeout(150);
    await p.screenshot({ path: OUT + '/x_trot_' + tt + '.png' });
  }
  await p.evaluate(() => CFF.debug.setSpeed(1)); await p.context().close();

  // serve with aim arc per biome (aim arc shows from banner t 1.2 until the 3 s auto-serve)
  for (const [nm, vp, ex] of [['desk', { width: 1280, height: 720 }, {}], ['phone', { width: 844, height: 390 }, { hasTouch: true, isMobile: true, deviceScaleFactor: 3 }]]) {
    p = await open(vp, 'seed=5&autostart=1&diff=easy', ex);
    for (const lv of [0, 1, 2, 3]) {
      await p.evaluate(l => { CFF.debug.gotoLevel(l); CFF.debug.setPaddle(5); }, lv);
      await p.waitForTimeout(1800);
      await p.evaluate(() => CFF.debug.setSpeed(0.0001)); await p.waitForTimeout(100);
      await p.screenshot({ path: OUT + '/x_' + nm + '_aim' + lv + '.png' });
      await p.evaluate(() => CFF.debug.setSpeed(1));
    }
    await p.context().close();
  }
  // close-up: ball resting above the hay-net beads (desk 2x)
  p = await open({ width: 1280, height: 720 }, 'seed=5&autostart=1&diff=easy', { deviceScaleFactor: 2 });
  await p.waitForTimeout(3000); await p.evaluate(() => CFF.debug.serve());
  await p.evaluate(() => { const w = CFF.debug.world; w.paddle.target = 13; w.paddle.x = w.paddle.px = 13; const b = w.ball; b.x = b.px = 5; b.y = b.py = 0.9; b.vx = 0; b.vy = -1; CFF.debug.setSpeed(0.0001); });
  await p.waitForTimeout(200);
  const clip = await p.evaluate(() => { const R = CFF.Game.renderer, r = R.canvas.getBoundingClientRect(), k = r.width / R.VW; return { x: r.left + R.sx(2) * k, y: r.top + R.sy(2.2) * k, width: 6 * R.unit * k, height: 2.8 * R.unit * k }; });
  await p.screenshot({ path: OUT + '/x_ball_vs_net.png', clip });
  await p.context().close();
  // portrait upright: biome banner in meadow
  p = await open({ width: 390, height: 844 }, 'seed=5&autostart=1&diff=easy', { hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
  await p.evaluate(() => { CFF.Game._rotOk = true; CFF.Game.syncRotate(); CFF.debug.gotoLevel(1); }); await p.waitForTimeout(700);
  await p.screenshot({ path: OUT + '/x_port_banner.png' });
  await p.waitForTimeout(1200); await p.screenshot({ path: OUT + '/x_port_aim.png' });
  await p.context().close();
  await b.close(); srv.close(); console.log('done');
})();
