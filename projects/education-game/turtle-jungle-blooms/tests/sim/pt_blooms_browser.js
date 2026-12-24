#!/usr/bin/env node
// Real-browser high-speed sessions (report-only): ?speed=S&bot=1&autostart=1&mute=1 on iPhone / iPad contexts, network off
// (every request that is not the local server is aborted and counted). Records: done, game time, console errors / warnings,
// page errors, real frames (rAF count + canvas pixel hash changes), longest stay per phase (stuck > 30 game-s outside play).
//   node tests/sim/pt_blooms_browser.js [--speed 8] [--cases 4:en:iphoneL,4:vi:ipadP,3:en:iphoneP,7:vi:ipadL]
'use strict';
const { chromium } = require('playwright');
const serve = require('../e2e/serve');
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const speed = +get('speed', 8);
const DEVS = { iphoneL: { v: { width: 852, height: 393 }, d: 3 }, iphoneP: { v: { width: 393, height: 852 }, d: 3 }, ipadP: { v: { width: 820, height: 1180 }, d: 2 }, ipadL: { v: { width: 1180, height: 820 }, d: 2 } };
const CASES = get('cases', '4:en:iphoneL,4:vi:ipadP,3:en:iphoneP,7:vi:ipadL').split(',').map(s => { const [a, l, d] = s.split(':'); return { age: +a, lang: l, dev: d }; });
(async () => {
  const srv = await serve(), browser = await chromium.launch();
  let bad = 0;
  for (const c of CASES) {
    const D = DEVS[c.dev];
    const ctx = await browser.newContext({ viewport: D.v, deviceScaleFactor: D.d, isMobile: true, hasTouch: true, offline: false });
    let external = 0;
    await ctx.route('**/*', (r) => { const u = r.request().url(); if (u.startsWith(srv.url) || u.startsWith('data:') || u.startsWith('blob:')) r.continue(); else { external++; r.abort(); } });
    const page = await ctx.newPage(), errors = [];
    page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
    page.on('pageerror', e => errors.push('pageerror: ' + e));
    await page.addInitScript(() => { window.__raf = 0; const o = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => o((t) => { window.__raf++; f(t); }); });
    const t0 = Date.now();
    await page.goto(srv.url + `?bot=1&autostart=1&speed=${speed}&mute=1&age=${c.age}&lang=${c.lang}&seed=${31 + c.age}`);
    const ph = {}; let last = null, since = 0, ok = false; const rounds = new Set(), hashes = new Set(); let samples = 0, sameRun = 0, maxSame = 0, prevH = null;
    while (Date.now() - t0 < 360000) {
      const s = await page.evaluate(() => {
        const w = window.JB && JB.debug && JB.debug.world, cv = document.querySelector('canvas');
        let h = 0;
        try { const g = document.createElement('canvas'); g.width = 48; g.height = 32; const x = g.getContext('2d'); x.drawImage(cv, 0, 0, 48, 32); const d = x.getImageData(0, 0, 48, 32).data; for (let i = 0; i < d.length; i += 4) h = (h * 31 + d[i] + 7 * d[i + 1] + 13 * d[i + 2]) | 0; } catch (e) { h = -1; }
        return { mode: JB.debug && JB.debug.mode, t: w ? w.time : 0, st: w && w.state, p: w && w.phase, l: w && w.level, r: w && w.round, raf: window.__raf, h };
      }).catch(() => null);
      if (s) {
        samples++; hashes.add(s.h); if (s.h === prevH) { sameRun++; maxSame = Math.max(maxSame, sameRun); } else sameRun = 0; prevH = s.h;
        const key = s.st === 'round' ? 'round:' + s.p : s.st; if (s.st === 'round') rounds.add(s.l + ':' + s.r);
        if (key !== last) { last = key; since = s.t; }
        ph[key] = Math.max(ph[key] || 0, s.t - since);
        if (s.mode === 'done') { ok = true; break; }
      }
      await page.waitForTimeout(200);
    }
    const st = await page.evaluate(() => ({ time: JB.debug.world && +JB.debug.world.time.toFixed(1), raf: window.__raf, mode: JB.debug.mode }));
    const wall = (Date.now() - t0) / 1000;
    const stuck = Object.keys(ph).filter(k => !/play|resolve|talk/.test(k) && ph[k] > 30);
    if (!ok || errors.length || stuck.length || external) bad++;
    console.log(`${ok ? 'DONE' : 'NOT DONE'} age ${c.age} ${c.lang} ${c.dev} ×${speed}: game ${st.time} s in ${wall.toFixed(0)} s wall (×${(st.time / wall).toFixed(1)}), rounds ${rounds.size}, ` +
      `rAF ${st.raf} (${(st.raf / wall).toFixed(0)}/s), canvas hashes ${hashes.size}/${samples} samples (longest identical run ${maxSame}), external requests ${external}, ` +
      `longest stay ${Object.keys(ph).map(k => k + ' ' + ph[k].toFixed(1)).join(', ')}, stuck ${stuck.length ? stuck.join(',') : 'none'}, ` +
      `console errors/warnings ${errors.length}${errors.length ? ' ' + errors.slice(0, 4).join(' | ') : ''}`);
    await ctx.close();
  }
  await browser.close(); srv.close();
  process.exit(bad ? 1 : 0);
})();
