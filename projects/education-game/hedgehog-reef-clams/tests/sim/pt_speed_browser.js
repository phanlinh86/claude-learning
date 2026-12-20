#!/usr/bin/env node
// Real-browser high-speed check (report-only): ?bot=1&autostart=1&speed=S&mute=1&age=A&lang=L on iPhone + iPad contexts;
// waits for the 'done' screen, records game time, console errors, page errors, and every round phase's longest stay
// (a phase held > 30 game-s outside 'play'/'resolve' = stuck).
//   node tests/sim/pt_speed_browser.js [--speed 8] [--ages 3,4,5,6,7]
'use strict';
const { chromium } = require('playwright');
const serve = require('../e2e/serve');
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const speed = +get('speed', 8), ages = get('ages', '3,4,5,6,7').split(',').map(Number);
const DEVS = [{ n: 'iphoneL', v: { width: 852, height: 393 }, d: 3 }, { n: 'ipadP', v: { width: 820, height: 1180 }, d: 2 }];
const CASES = ages.map((age, i) => ({ age, lang: i % 2 ? 'vi' : 'en', dev: DEVS[i % 2] }));
(async () => {
  const srv = await serve(), browser = await chromium.launch();
  let bad = 0;
  for (const c of CASES) {
    const ctx = await browser.newContext({ viewport: c.dev.v, deviceScaleFactor: c.dev.d, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(), errors = [];
    page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
    page.on('pageerror', e => errors.push('pageerror: ' + e));
    const t0 = Date.now();
    await page.goto(srv.url + `?bot=1&autostart=1&speed=${speed}&mute=1&age=${c.age}&lang=${c.lang}&seed=${11 + c.age}`);
    const ph = {}; let last = null, since = 0, ok = false, rounds = new Set();
    while (Date.now() - t0 < 300000) {
      const s = await page.evaluate(() => { const w = window.SC && SC.debug && SC.debug.world; return { mode: SC.debug && SC.debug.mode, t: w ? w.time : 0, st: w && w.state, p: w && w.phase, l: w && w.level, r: w && w.round }; }).catch(() => null);
      if (s) {
        const key = s.st === 'round' ? 'round:' + s.p : s.st; if (s.st === 'round') rounds.add(s.l + ':' + s.r);
        if (key !== last) { last = key; since = s.t; }
        ph[key] = Math.max(ph[key] || 0, s.t - since);
        if (s.mode === 'done') { ok = true; break; }
      }
      await page.waitForTimeout(150);
    }
    const st = await page.evaluate(() => { const w = SC.debug.world; return { mode: SC.debug.mode, time: w && +w.time.toFixed(1) }; });
    const stuck = Object.keys(ph).filter(k => !/play|resolve|talk/.test(k) && ph[k] > 30);
    if (!ok || errors.length || stuck.length) bad++;
    console.log(`${ok ? 'DONE' : 'NOT DONE'} age${c.age} ${c.lang} ${c.dev.n} ×${speed}: game ${st.time} s, wall ${((Date.now() - t0) / 1000).toFixed(0)} s, rounds ${rounds.size}, ` +
      `longest stay ${Object.keys(ph).map(k => k + ' ' + ph[k].toFixed(1)).join(', ')}, stuck ${stuck.length ? stuck.join(',') : 'none'}, ` +
      `console errors/warnings ${errors.length}${errors.length ? ' ' + errors.slice(0, 4).join(' | ') : ''}`);
    await ctx.close();
  }
  await browser.close(); srv.close();
  process.exit(bad ? 1 : 0);
})();
