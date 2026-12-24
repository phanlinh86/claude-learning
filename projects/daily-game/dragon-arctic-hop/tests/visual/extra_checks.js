// Extra visual checks: ultra-wide letterbox by day/night, natural warp into Starlight Planet (starts at dusk),
// portrait letterbox at night. node tests/visual/extra_checks.js -> tests/out/visual/x_*.png
const { chromium } = require('playwright'); const path = require('path');
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const OUT = path.resolve(__dirname, '../out/visual');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  for (const [nm, vp] of [['wide', { width: 2000, height: 800 }], ['tall', { width: 390, height: 844 }]]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 1 }); const p = await ctx.newPage();
    await p.goto(GAME + '?mute=1&seed=7&autostart=1');
    await p.waitForFunction(() => window.EAH && EAH.debug && EAH.debug.world && EAH.debug.mode === 'ready');
    await p.evaluate(() => { EAH.debug.setBot(true, 1); EAH.debug.hop(); });
    await sleep(1500); await p.screenshot({ path: `${OUT}/x_${nm}_day.png` });
    await p.evaluate(() => { EAH.debug.gotoLevel(3); });
    for (const t of [400, 1200, 2200]) { await sleep(t === 400 ? 400 : t === 1200 ? 800 : 1000); await p.screenshot({ path: `${OUT}/x_${nm}_warp3_${t}.png` }); }
    await p.evaluate(() => { const w = EAH.debug.world; w.levelT = 30; w.hearts = w.maxHearts; });
    await sleep(2500); await p.screenshot({ path: `${OUT}/x_${nm}_night.png` });
    await ctx.close();
  }
  await b.close();
})();
