// Simulated iPhone safe areas (notch / Dynamic Island + home bar): overrides #safeProbe padding, relayouts, screenshots.
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const serve = require('../e2e/serve');
const OUT = path.resolve(__dirname, 'out');
(async () => {
  const srv = await serve(), b = await chromium.launch();
  for (const [name, vp, pad] of [['L', { width: 844, height: 390 }, '0px 47px 21px 47px'], ['P', { width: 390, height: 844 }, '47px 0px 34px 0px']]) {
    const p = await b.newPage({ viewport: vp, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    await p.goto(srv.url + '?mute=1&seed=5&autostart=1&diff=easy');
    await p.waitForFunction(() => window.DDO && DDO.debug && DDO.debug.mode === 'playing');
    await p.addStyleTag({ content: '#safeProbe{padding:' + pad + ' !important}' });
    await p.evaluate(() => DDO.Game.relayout());
    await new Promise(r => setTimeout(r, 2800));
    await p.evaluate(() => { const w = DDO.debug.world; w.combo = 7; w.mult = 3; });
    await new Promise(r => setTimeout(r, 1200));
    await p.screenshot({ path: path.join(OUT, 'notch_' + name + '.png') });
    // draw the unsafe zones on top for judging
    await p.evaluate(pad => { const [t, r, bt, l] = pad.split(' ').map(parseFloat); const mk = (s) => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;z-index:99;background:rgba(255,0,0,.35);pointer-events:none;' + s; document.body.appendChild(d); };
      if (t) mk('left:0;right:0;top:0;height:' + t + 'px'); if (bt) mk('left:0;right:0;bottom:0;height:' + bt + 'px'); if (l) mk('left:0;top:0;bottom:0;width:' + l + 'px'); if (r) mk('right:0;top:0;bottom:0;width:' + r + 'px'); }, pad);
    await p.screenshot({ path: path.join(OUT, 'notch_' + name + '_zones.png') });
    await p.evaluate(() => DDO.Game.pause()); await new Promise(r => setTimeout(r, 400));
    await p.screenshot({ path: path.join(OUT, 'notch_' + name + '_pause.png') });
    await p.close();
  }
  await b.close(); srv.close(); console.log('ok');
})();
