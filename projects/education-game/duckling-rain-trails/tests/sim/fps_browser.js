#!/usr/bin/env node
// Bibi's Rain Trails — frame-time probe (report-only): the real page at ?speed=1&bot=1&mute=1 for --secs seconds of play per
// viewport × devicePixelRatio, with every rAF interval recorded in the page. Reports mean / p50 / p95 / p99 frame ms, frames
// > 22 ms (RT.debug.stats.slowFrames counts the same thing), > 50 ms hitches, and the share of frames by world phase.
// Headless Chromium renders the canvas in SOFTWARE, so absolute numbers are pessimistic vs an iPhone / iPad GPU; compare
// viewports / dpr / phases with each other.
//   node tests/sim/fps_browser.js [--secs 25] [--ages 4] [--dprs 1,2,3]
'use strict';
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const serve = require('../e2e/serve');
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const SECS = +get('secs', 25), AGES = get('ages', '4').split(',').map(Number);
const VPS = [{ name: 'iphone-portrait', viewport: { width: 393, height: 852 }, dpr: 3 }, { name: 'iphone-landscape', viewport: { width: 852, height: 393 }, dpr: 3 },
  { name: 'ipad-landscape', viewport: { width: 1180, height: 820 }, dpr: 2 }, { name: 'ipad-landscape@1x', viewport: { width: 1180, height: 820 }, dpr: 1 },
  { name: 'iphone-portrait@1x', viewport: { width: 393, height: 852 }, dpr: 1 }];
const pc = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0; };

(async () => {
  const srv = await serve(), browser = await chromium.launch(), out = [];
  for (const age of AGES) for (const vp of VPS) {
    const ctx = await browser.newContext({ viewport: vp.viewport, deviceScaleFactor: vp.dpr, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(`${srv.url}?speed=1&bot=1&autostart=1&mute=1&novoice=1&age=${age}&seed=5`);
    await page.waitForFunction(() => window.RT && RT.debug && RT.debug.mode === 'play', null, { timeout: 30000 });
    await page.evaluate(() => {
      window.__ft = []; let last = performance.now();
      const loop = t => { const w = RT.debug.world; window.__ft.push([t - last, w.state + (w.phase ? ':' + w.phase : '')]); last = t; requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    });
    await page.waitForTimeout(SECS * 1000);
    const r = await page.evaluate(() => ({ ft: window.__ft.slice(5), stats: RT.debug.stats }));
    const ms = r.ft.map(x => x[0]), byPh = {};
    for (const [d, ph] of r.ft) { const k = ph.replace(/:.*/, '') === 'round' ? ph : ph.replace(/:.*/, ''); (byPh[k] = byPh[k] || []).push(d); }
    const row = { age, vp: vp.name, dpr: vp.dpr, frames: ms.length, mean: ms.reduce((a, b) => a + b, 0) / Math.max(1, ms.length), p50: pc(ms, 0.5), p95: pc(ms, 0.95), p99: pc(ms, 0.99),
      over22: ms.filter(x => x > 22).length / Math.max(1, ms.length) * 100, over50: ms.filter(x => x > 50).length, errors,
      phases: Object.fromEntries(Object.entries(byPh).map(([k, a]) => [k, { n: a.length, p95: +pc(a, 0.95).toFixed(1), over22: +(a.filter(x => x > 22).length / a.length * 100).toFixed(0) }])) };
    out.push(row);
    console.log(`${vp.name} dpr ${vp.dpr} age ${age}: ${row.frames} frames, mean ${row.mean.toFixed(1)} ms, p50 ${row.p50.toFixed(1)}, p95 ${row.p95.toFixed(1)}, p99 ${row.p99.toFixed(1)}, >22 ms ${row.over22.toFixed(0)} %, >50 ms ${row.over50}, errors ${errors.length} · ${JSON.stringify(row.phases)}`);
    await ctx.close();
  }
  await browser.close(); srv.close();
  fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, 'out', 'fps_browser.json'), JSON.stringify(out, null, 1));
  process.exit(0);
})();
