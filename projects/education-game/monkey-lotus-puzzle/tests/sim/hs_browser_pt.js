#!/usr/bin/env node
// Tibu's Toy Box Puzzle — playtester's in-browser speed-mode run: the REAL page at ?speed=N&bot=1&autostart=1&mute=1&age=N&seed=N
// on iPhone / iPad viewports, played by LP.Bot to the done screen. Records console errors + warnings + page errors, the world's
// clock at sessionDone, rounds / chapters, the chest pop-out timing seen in the page (round → first ask), and frame stats.
//   NODE_PATH=$(npm root -g) node tests/sim/hs_browser_pt.js [--runs "iphone-portrait:4:6,ipad-landscape:4:8"] [--timeout 480]
//   a run = viewport:age:speed[:skill]
'use strict';
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const serve = require('../e2e/serve');
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const VP = { 'iphone-portrait': { viewport: { width: 393, height: 852 }, dpr: 3 }, 'iphone-landscape': { viewport: { width: 852, height: 393 }, dpr: 3 },
  'ipad-landscape': { viewport: { width: 1180, height: 820 }, dpr: 2 }, 'ipad-portrait': { viewport: { width: 820, height: 1180 }, dpr: 2 } };
const RUNS = get('runs', 'iphone-portrait:4:6,iphone-landscape:4:6,ipad-portrait:4:8,ipad-landscape:3:8').split(',').map(s => { const [vp, age, speed, skill] = s.split(':'); return { vp, age: +age, speed: +speed, skill }; });
const TIMEOUT = +get('timeout', 480) * 1000;

(async () => {
  const srv = await serve(), browser = await chromium.launch(), res = [];
  let k = 0;
  for (const run of RUNS) {
    const v = VP[run.vp], lang = (k++) % 2 ? 'vi' : 'en';
    const ctx = await browser.newContext({ viewport: v.viewport, deviceScaleFactor: v.dpr, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(), errors = [], warnings = [];
    page.on('pageerror', e => errors.push('pageerror: ' + String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); else if (m.type() === 'warning') warnings.push(m.text()); });
    const t0 = Date.now();
    await page.goto(`${srv.url}?speed=${run.speed}&bot=1&autostart=1&mute=1&age=${run.age}&seed=${41 + k * 13}&lang=${lang}${run.skill ? '&skill=' + run.skill : ''}`);
    await page.waitForFunction(() => window.LP && LP.debug && LP.debug.world && LP.debug.mode === 'play', null, { timeout: 30000 });
    await page.evaluate(() => {
      const w = LP.debug.world, emit = w._emit.bind(w);
      window.__ev = [];
      w._emit = e => { window.__ev.push({ type: e.type, t: w.time, first: e.first, stars: e.stars, correct: e.correct, auto: e.auto }); return emit(e); };
      window.__bad = 0;
      // per frame: any piece with a non-finite position, or (while standing) outside the screen
      const tick = () => {
        const L = w.layout;
        for (const p of w.pieces) {
          if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) window.__bad++;
          else if (p.state === 'rest' && (p.x < 0 || p.x > L.W || p.y < 0 || p.y > L.H)) window.__bad++;
        }
        if (LP.debug.mode !== 'done') requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    let ok = true;
    try { await page.waitForFunction(() => LP.debug.mode === 'done', null, { timeout: TIMEOUT, polling: 1000 }); } catch (e) { ok = false; }
    await page.waitForTimeout(500);
    const r = await page.evaluate(() => {
      const ev = window.__ev, s = LP.debug.stats, asks = [];
      let r0 = -1, c0 = 0;   // r0 −1: the session's first round may start before the hook (skip its ask) const chap = [];
      for (const e of ev) {
        if (e.type === 'round') r0 = e.t;
        if (e.type === 'ask' && e.first && r0 >= 0) asks.push(+(e.t - r0).toFixed(2));
        if (e.type === 'level') c0 = e.t;
        if (e.type === 'levelDone') chap.push(+(e.t - c0).toFixed(1));
      }
      return { mode: LP.debug.mode, session: +LP.debug.world.time.toFixed(1), rounds: ev.filter(e => e.type === 'roundDone').length, chapters: chap,
        stars: LP.debug.world.stars, wrong: ev.filter(e => e.type === 'wrong').length, hints: ev.filter(e => e.type === 'hint').length,
        talk: ev.filter(e => e.type === 'talkResult').map(e => (e.correct ? 'R' : 'W') + (e.auto ? 'a' : '')).join(''),
        pieceLand: ev.filter(e => e.type === 'pieceLand').length, parked: ev.filter(e => e.type === 'parked').length, trainOut: ev.filter(e => e.type === 'trainOut').length,
        firstAsk: { mean: +(asks.reduce((a, x) => a + x, 0) / Math.max(1, asks.length)).toFixed(2), max: Math.max(0, ...asks) },
        bad: window.__bad, frames: s.frames, slowFrames: s.slowFrames, bloom: ev.some(e => e.type === 'bloomOpen') };
    });
    Object.assign(r, run, { lang, ok, errors: errors.slice(0, 8), nErrors: errors.length, warnings: [...new Set(warnings)].slice(0, 4), wall: +((Date.now() - t0) / 1000).toFixed(0) });
    console.log(JSON.stringify(r));
    res.push(r);
    await ctx.close();
  }
  await browser.close(); srv.close();
  fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, 'out', 'hs_browser_pt.json'), JSON.stringify(res, null, 1));
  process.exit(0);
})();
