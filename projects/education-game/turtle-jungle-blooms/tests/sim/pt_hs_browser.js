#!/usr/bin/env node
// Real page at high speed vs the headless sim (report-only). Loads ?bot=1&autostart=1&speed=S&mute=1&age=A&lang=L&skill=0.8 in
// an iPhone / iPad touch context, taps the world's events (drainEvents wrapped in the page), then runs the same Bot skill in
// node (tests/sim/lib.js, 40 seeds, same viewport) and prints both side by side.
//   node tests/sim/pt_hs_browser.js [--speed 8]
'use strict';
const { chromium } = require('playwright');
const serve = require('../e2e/serve');
const L = require('./lib');
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const speed = +get('speed', 8);
const CASES = [
  { age: 4, lang: 'en', n: 'iphoneP', v: { width: 393, height: 852 }, d: 3 },
  { age: 3, lang: 'vi', n: 'ipadL', v: { width: 1180, height: 820 }, d: 2 }
];
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;

(async () => {
  const srv = await serve(), browser = await chromium.launch();
  for (const c of CASES) {
    const ctx = await browser.newContext({ viewport: c.v, deviceScaleFactor: c.d, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(), errors = [];
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', e => errors.push('pageerror: ' + e));
    const t0 = Date.now();
    await page.goto(srv.url + `?bot=1&autostart=1&speed=${speed}&mute=1&age=${c.age}&lang=${c.lang}&skill=0.8&seed=${30 + c.age}`);
    await page.waitForFunction(() => window.JB && JB.debug && JB.debug.world, null, { timeout: 20000 });
    await page.evaluate(() => {
      const w = JB.debug.world, d0 = w.drainEvents.bind(w), R = window.__hs = { ev: {}, rounds: [], chapters: [], hintT: [], starsDown: 0, prev: 0, done: null };
      let rd = null, ch = null;
      w.drainEvents = function () {
        const ev = d0();
        for (const e of ev) {
          R.ev[e.type] = (R.ev[e.type] || 0) + 1;
          if (e.type === 'level') { ch = { s: w.time }; R.chapters.push(ch); }
          if (e.type === 'levelDone' && ch) ch.d = w.time - ch.s;
          if (e.type === 'round') { rd = { s: w.time }; R.rounds.push(rd); }
          if (e.type === 'roundDone' && rd) { rd.d = w.time - rd.s; rd.stars = e.stars; }
          if (e.type === 'hint') R.hintT.push(w.time);
          if (e.type === 'sessionDone') R.done = { t: w.time, stars: e.stars };
        }
        if (w.stars < R.prev) R.starsDown++; R.prev = w.stars;
        return ev;
      };
    });
    while (Date.now() - t0 < 240000) {
      const done = await page.evaluate(() => JB.debug.mode === 'done' || !!(window.__hs && window.__hs.done));
      if (done) break;
      await page.waitForTimeout(250);
    }
    const R = await page.evaluate(() => window.__hs);
    const rd = R.rounds.filter(r => r.d !== undefined).map(r => r.d), chd = R.chapters.filter(x => x.d !== undefined).map(x => x.d);
    console.log(`BROWSER age ${c.age} ${c.lang} ${c.n} ×${speed}: ${R.done ? 'done' : 'NOT DONE'} game ${R.done ? R.done.t.toFixed(0) : '–'} s, wall ${((Date.now() - t0) / 1000).toFixed(0)} s, ` +
      `stars ${R.done ? R.done.stars : '–'}, rounds ${rd.length} (mean ${mean(rd).toFixed(1)} s), chapters ${chd.map(x => x.toFixed(0)).join('/')} s, ` +
      `mismatch ${R.ev.mismatch || 0}, hints ${R.ev.hint || 0}, flips ${R.ev.flip || 0}, clacks ${R.ev.clack || 0}, sprouts ${R.ev.deal || 0}, stars down ${R.starsDown}, errors ${errors.length}${errors.length ? ' ' + errors.slice(0, 3).join(' | ') : ''}`);
    // the sim, same bot skill and viewport, 40 seeds
    const S = []; for (let s = 1; s <= 40; s++) S.push(L.runSession({ age: c.age, lang: c.lang, vp: c.n, driver: 'bot0.8', seed: 900 + s }));
    const D = S.filter(m => m.done);
    const rs = [].concat(...D.map(m => m.rounds.filter(r => r.end !== null).map(r => r.end - r.start)));
    console.log(`SIM     age ${c.age} ${c.lang} ${c.n} bot0.8 ×40: done ${D.length}/40, session mean ${mean(D.map(m => m.sessionTime)).toFixed(0)} s (min ${Math.min(...D.map(m => m.sessionTime)).toFixed(0)}, max ${Math.max(...D.map(m => m.sessionTime)).toFixed(0)}), ` +
      `stars mean ${mean(D.map(m => m.stars)).toFixed(1)}, rounds/session ${mean(D.map(m => m.rounds.length)).toFixed(1)}, round mean ${mean(rs).toFixed(1)} s, mismatch/session ${mean(D.map(m => m.wrongs)).toFixed(1)}, hints/session ${mean(D.map(m => m.hints)).toFixed(1)}`);
    await ctx.close();
  }
  await browser.close(); srv.close();
})();
