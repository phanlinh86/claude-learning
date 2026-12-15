// Extra visual checks for Ziggy's Windy Wood (complements capture.js):
//  - Score Card modal at 3 sizes, How-to panel overflow, simulated iPhone notch insets (HUD inside safe areas),
//  - night lamp close-up, overlay-vs-Ziggy overlap measurements.
// Output: tests/out/visual/x_*.png.  Run: NODE_PATH=/opt/npm-tools/node_modules node tests/visual/extra.js
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const OUT = path.resolve(__dirname, '../out/visual'); fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SIZES = {
  desk: { viewport: { width: 1280, height: 720 } },
  phone: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  ipadP: { viewport: { width: 1024, height: 1366 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }
};
const errs = [];
async function open(b, size, q) {
  const ctx = await b.newContext(SIZES[size]); const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(size + ': ' + e));
  await p.goto(GAME + '?mute=1&adaptive=0&seed=7' + (q || ''));
  await p.waitForFunction(() => window.ZWW && ZWW.debug && ZWW.debug.mode !== 'boot' && ZWW.debug.world, null, { timeout: 20000 });
  await sleep(700); p._ctx = ctx; return p;
}
(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const report = {};
  for (const size of Object.keys(SIZES)) {
    // How-to overflow
    let p = await open(b, size);
    await p.evaluate(() => ZWW.UI.open('scrHow', 'scrTitle')); await sleep(500);
    report[size + '_how'] = await p.evaluate(() => { const pn = document.querySelector('#scrHow .panel'); return { sh: pn.scrollHeight, ch: pn.clientHeight, overflow: pn.scrollHeight > pn.clientHeight + 1 }; });
    await p._ctx.close();
    // game over with a real score, then Score Card
    p = await open(b, size, '&autostart=1&diff=easy');
    await p.evaluate(() => ZWW.debug.world.flap()); await p.evaluate(() => ZWW.debug.setBot(true, 1)); await sleep(6000);
    await p.evaluate(() => { ZWW.debug.setBot(false); const w = ZWW.debug.world; w.batteries = 1; w.pup.hurtT = 0; w.pup.y = 455; w.pup.vy = 400; });
    await p.waitForFunction(() => ZWW.debug.mode === 'over', null, { timeout: 15000 }).catch(() => errs.push(size + ' no over'));
    await sleep(1200); await p.screenshot({ path: OUT + `/x_${size}_over_scored.png` });
    report[size + '_overlap_over'] = await p.evaluate(() => {
      const R = ZWW.Game.renderer, f = ZWW.debug.world.pup, s = R.cssScale;
      const px = (f.x + R.ox) * s, py = (f.y + R.oy) * s, r = document.querySelector('#scrOver .panel').getBoundingClientRect();
      return { pup: [Math.round(px), Math.round(py)], panel: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], covered: px > r.left - 50 && px < r.right + 50 && py > r.top && py < r.bottom };
    });
    const btn = await p.$('#btnScoreCard');
    if (btn) { await btn.click(); await sleep(1500); await p.screenshot({ path: OUT + `/x_${size}_scorecard.png` });
      const img = await p.$('#scImg'); if (img) await img.screenshot({ path: OUT + `/x_${size}_scorecard_img.png` }); }
    else errs.push(size + ' no score card button');
    await p._ctx.close();
  }
  // simulated iPhone notch insets (Playwright has no env(safe-area-inset-*)): left/right 47 px, bottom 21 px
  {
    const p = await open(b, 'phone', '&autostart=1&diff=easy');
    await p.evaluate(() => ZWW.debug.world.flap()); await p.evaluate(() => ZWW.debug.setBot(true, 1)); await sleep(2500);
    await p.addStyleTag({ content: '#hud{right:53px!important}' });
    await p.evaluate(() => { ZWW.Game.renderer.resize({ top: 0, left: 47, right: 47, bottom: 21 }); });
    await sleep(600);
    await p.evaluate(() => { const c = document.createElement('div'); c.style.cssText = 'position:fixed;left:0;top:0;bottom:0;width:47px;background:rgba(255,0,0,.35);z-index:99;pointer-events:none'; document.body.appendChild(c);
      const d = c.cloneNode(); d.style.left = 'auto'; d.style.right = '0'; document.body.appendChild(d); });
    await p.screenshot({ path: OUT + '/x_phone_notch_play.png' });
    await p._ctx.close();
  }
  // night lamp close-up + gust in the dark with lamps on
  {
    const p = await open(b, 'desk', '&autostart=1&diff=easy');
    await p.evaluate(() => ZWW.debug.world.flap()); await p.evaluate(() => ZWW.debug.setBot(true, 1)); await sleep(2000);
    await p.evaluate(() => { ZWW.debug.gotoLevel(3); ZWW.debug.world.levelT = 35; }); await sleep(3500);
    await p.screenshot({ path: OUT + '/x_desk_night_lamp.png' });
    report.night = await p.evaluate(() => ({ dark: ZWW.debug.world.darkness, lamp: ZWW.debug.world.lamp }));
    await p._ctx.close();
  }
  await b.close();
  console.log(JSON.stringify(report, null, 1));
  console.log(errs.length ? 'ERRORS\n' + errs.join('\n') : 'no page errors');
})().catch(e => { console.error(e); process.exit(1); });
