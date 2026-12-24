// Prototype of the proposed P1 night fix (darken far+mid by the planet's night colour) injected at runtime — game/ untouched.
// node tests/visual/proto_night.js -> tests/out/visual/proto_night_{before,after}_z{1,3}.png
const { chromium } = require('playwright'); const path = require('path');
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const OUT = path.resolve(__dirname, '../out/visual'); const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  await p.goto(GAME + '?mute=1&seed=7&autostart=1');
  await p.waitForFunction(() => window.EAH && EAH.debug && EAH.debug.mode === 'ready');
  await p.evaluate(() => { EAH.debug.setBot(true, 1); EAH.debug.hop(); });
  for (const z of [1, 3]) {
    await p.evaluate(z => { EAH.debug.gotoLevel(z); }, z); await sleep(2600);
    await p.evaluate(() => { const w = EAH.debug.world; w.levelT = 25; w.hearts = w.maxHearts; EAH.Game.speed = 0.0001; window.__fix = false; });
    await sleep(400); await p.screenshot({ path: `${OUT}/proto_night_before_z${z}.png` });
    await p.evaluate(() => {
      const R = EAH.Game.renderer;
      if (!R.__orig) { R.__orig = R._posts; R._posts = function (s) {
        if (window.__fix) { const g = this.g, d = this.world.day, n = Math.max(0, Math.min(1, 1 - d.light));
          const NIGHT = ['#1a2552', '#0f2a4e', '#22194c', '#191c52'][this.vis.cur];
          const gr = g.createLinearGradient(0, 220, 0, 330); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,1)');
          g.save(); g.globalAlpha = 0.5 * n; g.fillStyle = NIGHT; g.fillRect(-this.ox - 2, 330, this.VW + 4, 488 - 330);
          g.fillStyle = gr; g.globalCompositeOperation = 'source-atop'; g.restore();
          g.save(); g.globalAlpha = 0.5 * n; const g2 = g.createLinearGradient(0, 220, 0, 330); g2.addColorStop(0, NIGHT + '00'); g2.addColorStop(1, NIGHT);
          g.fillStyle = g2; g.fillRect(-this.ox - 2, 220, this.VW + 4, 110); g.restore(); }
        return R.__orig.call(this, s); }; }
      window.__fix = true;
    });
    await sleep(400); await p.screenshot({ path: `${OUT}/proto_night_after_z${z}.png` });
    await p.evaluate(() => { EAH.Game.speed = 1; window.__fix = false; });
  }
  await b.close();
})();
