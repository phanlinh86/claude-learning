// Focused motion bursts (zoomed): the last part of a drop + landing pop, a hop merge, a harvest shake + apple launch.
// Frames are taken only once the interesting moment starts. Output: tests/visual/out/sheet2_*.png
'use strict';
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('../e2e/serve');
const OUT = path.resolve(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const srv = await serve(), b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await p.goto(srv.url + '?mute=1&seed=11&autostart=1&diff=easy');
  await p.waitForFunction(() => window.DDO && DDO.debug && DDO.debug.mode === 'playing');
  await sleep(2800);
  const aim = () => p.waitForFunction(() => DDO.debug.world.phase === 'aim', null, { timeout: 15000 });
  const sheets = {};
  const burst = async (name, setup, waitFn, n, speed, cells) => {
    await aim();
    await p.evaluate(() => DDO.debug.setSpeed(1));
    await p.evaluate(setup);
    await p.waitForFunction(waitFn, null, { timeout: 15000, polling: 'raf' });
    await p.evaluate(s => DDO.debug.setSpeed(s), speed);
    const clip = await p.evaluate(c => { const R = DDO.Game.renderer, cv = R.canvas.getBoundingClientRect(), k = cv.width / R.VW; return { x: cv.left + (R.bx + c[0] * R.C) * k, y: cv.top + (R.by + (5 - c[3]) * R.C) * k, width: (c[2] - c[0]) * R.C * k, height: (c[3] - c[1]) * R.C * k }; }, cells);
    const fr = [], t0 = Date.now();
    for (let i = 0; i < n; i++) {
      const buf = await p.screenshot({ clip, type: 'jpeg', quality: 85 });
      fr.push({ d: buf.toString('base64'), ph: await p.evaluate(() => DDO.debug.world.phase + ' t' + DDO.debug.world.time.toFixed(2)), t: Date.now() - t0 });
    }
    await p.evaluate(() => DDO.debug.setSpeed(1));
    sheets[name] = fr;
  };
  // drop landing on (2,1): from when the drop is 1.2 u above the cell
  await burst('land', () => { DDO.debug.clear(); DDO.debug.set(0, 1, 'plant', 1); DDO.debug.world.current = { id: 701, kind: 'plant', tier: 1, born: 0 }; DDO.debug.place(2, 1); },
    () => { const d = DDO.debug.world.drop; return d && !d.held && d.y < 2.9; }, 24, 0.12, [0, 0, 4, 4]);
  await burst('hop', () => { DDO.debug.clear(); DDO.debug.set(1, 1, 'plant', 0); DDO.debug.set(2, 2, 'plant', 0); DDO.debug.world.current = { id: 702, kind: 'plant', tier: 0, born: 0 }; DDO.debug.place(2, 1); },
    () => { const d = DDO.debug.world.drop; return (d && !d.held && d.y < 2.2) || DDO.debug.world.hops.length > 0; }, 30, 0.12, [0, 0, 4, 4]);
  await burst('harvest', () => { DDO.debug.clear(); DDO.debug.set(1, 1, 'plant', 2); DDO.debug.set(3, 1, 'plant', 2); DDO.debug.world.current = { id: 703, kind: 'plant', tier: 2, born: 0 }; DDO.debug.place(2, 1); },
    () => DDO.debug.world.hops.length > 0, 36, 0.25, [0, 0, 6, 5]);
  const sp = await b.newPage({ viewport: { width: 1800, height: 1200 } });
  for (const [name, fr] of Object.entries(sheets)) {
    const html = '<body style="margin:0;background:#222;font:13px monospace;color:#fff"><div style="display:grid;grid-template-columns:repeat(6,1fr);gap:2px">' +
      fr.map((f, i) => '<div style="position:relative"><img style="width:100%;display:block" src="data:image/jpeg;base64,' + f.d + '"><span style="position:absolute;left:3px;top:2px;background:#000a">#' + i + ' ' + f.ph + '</span></div>').join('') + '</div></body>';
    await sp.setContent(html); await sleep(300);
    await sp.screenshot({ path: path.join(OUT, 'sheet2_' + name + '.png'), fullPage: true });
  }
  await b.close(); srv.close(); console.log('ok');
})();
