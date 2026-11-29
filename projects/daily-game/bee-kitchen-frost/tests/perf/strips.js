// Can a full-screen ground SVG be rasterized in pieces? Time one whole draw against N horizontal strips
// (each strip: clip to a band, draw the whole SVG, force with a 1-px readback). Fresh canvas every run.
// Usage: node tests/perf/strips.js [--root game/] [--throttle 4] [--px 2]
const { chromium } = require('playwright');
const path = require('path');
const { serve } = require('./lib');
const args = process.argv.slice(2), arg = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const ROOT = path.resolve(arg('root', path.join(__dirname, '..', '..', 'game')));
const THR = +arg('throttle', 4), PX = +arg('px', 2);
(async () => {
  const { server, base } = await serve(ROOT);
  const b = await chromium.launch(); const p = await b.newPage(); const cdp = await p.context().newCDPSession(p);
  await p.goto(base + 'index.html?mute=1');
  await p.waitForFunction(() => window.BKF && BKF.Assets && BKF.Assets.restDone, null, { timeout: 30000 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: THR });
  for (const z of ['counter', 'fridge', 'freezer', 'icebox']) {
    const r = await p.evaluate(([z, px]) => {
      const src = BKF.Assets.img['ground_' + z], W = Math.round(960 * px), H = Math.round(540 * px), med = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
      const whole = [], strip = { 2: [], 4: [] };
      for (let rep = 0; rep < 5; rep++) {
        let c = document.createElement('canvas'); c.width = W; c.height = H;
        let t = performance.now(); let g = c.getContext('2d'); g.drawImage(src, 0, 0, W, H); g.getImageData(0, 0, 1, 1); whole.push(performance.now() - t);
        for (const n of [2, 4]) {
          c = document.createElement('canvas'); c.width = W; c.height = H; g = c.getContext('2d'); const parts = [];
          for (let i = 0; i < n; i++) { const y0 = Math.floor(H * i / n), y1 = Math.floor(H * (i + 1) / n);
            t = performance.now(); g.save(); g.beginPath(); g.rect(0, y0, W, y1 - y0); g.clip(); g.drawImage(src, 0, 0, W, H); g.restore(); g.getImageData(0, y0, 1, 1); parts.push(performance.now() - t); }
          strip[n].push(parts);
        }
      }
      const r1 = x => +x.toFixed(1);
      return { whole: r1(med(whole)), s2max: r1(med(strip[2].map(a => Math.max(...a)))), s2sum: r1(med(strip[2].map(a => a.reduce((x, y) => x + y)))),
        s4max: r1(med(strip[4].map(a => Math.max(...a)))), s4sum: r1(med(strip[4].map(a => a.reduce((x, y) => x + y)))) };
    }, [z, PX]);
    console.log(z.padEnd(8), 'cpu' + THR + 'x px' + PX, 'whole', r.whole, 'ms | 2 strips: longest', r.s2max, 'sum', r.s2sum, '| 4 strips: longest', r.s4max, 'sum', r.s4sum);
  }
  await b.close(); server.close();
})();
