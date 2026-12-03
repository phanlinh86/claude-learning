#!/usr/bin/env node
// Real-browser high-speed check (report-only): ?bot=1&autostart=1&speed=S&mute=1&age=4&lang=L on iPhone + iPad contexts;
// waits for the 'done' screen, records game time, console errors, page errors.
//   node tests/sim/pt_speed_browser.js [--speed 8]
'use strict';
const { chromium } = require('playwright');
const serve = require('../e2e/serve');
const args = process.argv.slice(2), speed = +(args.includes('--speed') ? args[args.indexOf('--speed') + 1] : 8);
const CASES = [];
for (const lang of ['en', 'vi']) for (const dev of [{ n: 'iphoneL', v: { width: 852, height: 393 }, d: 3 }, { n: 'ipadP', v: { width: 820, height: 1180 }, d: 2 }])
  CASES.push({ lang, dev });
(async () => {
  const srv = await serve(), browser = await chromium.launch();
  for (const c of CASES) {
    const ctx = await browser.newContext({ viewport: c.dev.v, deviceScaleFactor: c.dev.d, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(), errors = [];
    page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
    page.on('pageerror', e => errors.push('pageerror: ' + e));
    const t0 = Date.now();
    await page.goto(srv.url + `?bot=1&autostart=1&speed=${speed}&mute=1&age=4&lang=${c.lang}&seed=11`);
    let ok = true;
    try { await page.waitForFunction(() => window.BS && BS.debug && BS.debug.mode === 'done', null, { timeout: 240000, polling: 500 }); }
    catch (e) { ok = false; }
    const st = await page.evaluate(() => { const w = BS.debug.world; return { mode: BS.debug.mode, time: w && +w.time.toFixed(1), state: w && w.state, level: w && w.level, round: w && w.round }; });
    console.log(`${ok ? 'DONE' : 'NOT DONE'} age4 ${c.lang} ${c.dev.n} speed ${speed}: game ${st.time} s, wall ${((Date.now() - t0) / 1000).toFixed(0)} s, ${JSON.stringify(st)}, console errors/warnings ${errors.length}${errors.length ? ' ' + errors.slice(0, 4).join(' | ') : ''}`);
    await ctx.close();
  }
  await browser.close(); srv.close();
})();
