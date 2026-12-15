#!/usr/bin/env node
// Bon's Treasure Trails — the REAL page at ?speed=8&bot=1&autostart=1&mute=1&age=N (report-only): Bon's flight + the round-end
// loop timing in the real game loop (main.js frame stepping, render, weather). Hooks world._emit (world clock) and samples
// w.bon.fly once per rendered frame. Per session: loop phase s (splash phase start → roundDone), splash at s into it, takeoffs /
// rides / hovers / homes, loopWait snaps, Bon airborne at an ask, max frame-to-frame jump of Bon's body (px, logical) outside
// rotation (px per world s), Bon off screen, presses while airborne (bot) and what they returned, errors.
//   NODE_PATH=$(npm root -g) node tests/sim/hs_browser_flight.js [--ages 3,4,5,6,7] [--sessions 1] [--speed 8] [--patch file.json]
// Output: tests/sim/out/hs_browser_flight.json + one JSON line per session.
'use strict';
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const serve = require('../e2e/serve');
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const AGES = get('ages', '3,4,5,6,7').split(',').map(Number), SESS = +get('sessions', 1), SPEED = +get('speed', 8), TAG = get('tag', 'base');
const PATCHES = get('patch', '') ? JSON.parse(fs.readFileSync(get('patch'), 'utf8')) : [], CONFIG = get('config', '');
const VPS = [{ name: 'iphone-landscape', viewport: { width: 852, height: 393 }, dpr: 3 }, { name: 'ipad-landscape', viewport: { width: 1180, height: 820 }, dpr: 2 },
  { name: 'iphone-portrait', viewport: { width: 393, height: 852 }, dpr: 3 }];

(async () => {
  const srv = await serve(), browser = await chromium.launch(), res = [];
  for (const age of AGES) for (let s = 0; s < SESS; s++) {
    const vp = VPS[(age + s) % VPS.length];
    const ctx = await browser.newContext({ viewport: vp.viewport, deviceScaleFactor: vp.dpr, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(), errors = [];
    if (PATCHES.length) await page.route(/\/js\/[a-z0-9_]+\.js$/, async route => {
      const f = route.request().url().split('?')[0].split('/').pop(), mine = PATCHES.filter(p => p.file === f);
      if (!mine.length) return route.continue();
      let body = fs.readFileSync(path.join(__dirname, '..', '..', 'game', 'js', f), 'utf8');
      for (const p of mine) { if (!body.includes(p.old)) { console.error('PATCH MISS', f); process.exit(2); } body = body.split(p.old).join(p.new); }
      route.fulfill({ status: 200, contentType: 'text/javascript', body });
    });
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    const t0 = Date.now();
    await page.goto(`${srv.url}?speed=${SPEED}&bot=1&autostart=1&mute=1&age=${age}&seed=${23 + s * 11 + age}&lang=${s % 2 ? 'vi' : 'en'}`);
    await page.waitForFunction(() => window.DT && DT.debug && DT.debug.world, null, { timeout: 20000, polling: 20 });
    await page.evaluate(cfg => {
      const w = DT.debug.world, emit = w._emit.bind(w), F = w.bon.fly;
      if (cfg) Object.assign(w.cfg, JSON.parse(cfg));
      const R = window.__fl = { ev: [], loops: [], jumps: 0, maxJump: 0, off: 0, frames: 0, airAsk: 0, airDown: {}, snaps: 0 };
      let last = null, ph = null, phT = 0;
      w._emit = e => {
        R.ev.push({ type: e.type, t: w.time, state: e.state });
        if (e.type === 'ask' && F.state !== 'perch') R.airAsk++;
        if (e.type === 'roundDone' && ph != null) { R.loops.push({ phase: w.time - ph, top: R._top != null ? R._top - ph : null, wait: w._splash ? w._splash.wait : 0 }); ph = null; R._top = null; }
        if (e.type === 'splash') R._top = w.time;
        return emit(e);
      };
      const pd = w.pointerDown.bind(w);
      w.pointerDown = (x, y) => { const r = pd(x, y); if (F.state !== 'perch') R.airDown[r] = (R.airDown[r] || 0) + 1; return r; };
      const up = w.update.bind(w);
      w.update = dt => {
        const r = up(dt);
        if (w.state === 'round' && w.phase === 'splash' && ph == null) ph = w.time - (w.phaseTime || 0);
        R.frames++;
        const L = w.layout;
        if (F.state !== 'perch') {
          if (F.x < L.ins.left || F.x > L.W - L.ins.right || F.y < L.ins.top || F.y > L.H - L.ins.bottom) R.off++;
          if (last && w.time - last.t > 1e-4) { const d = Math.hypot(F.x - last.x, F.y - last.y) / (w.time - last.t); if (d > R.maxJump) R.maxJump = d; }
        }
        if (!last || w.time - last.t > 1e-4) last = { x: F.x, y: F.y, t: w.time };
        return r;
      };
      if (DT.debug.mode === 'title') DT.debug.startGame();
    }, CONFIG);
    let ok = true;
    try { await page.waitForFunction(() => DT.debug.mode === 'done', null, { timeout: 300000, polling: 500 }); } catch (e) { ok = false; }
    const r = await page.evaluate(() => {
      const R = window.__fl, ev = R.ev, n = t => ev.filter(e => e.type === 'bonFly' && e.state === t).length, w = DT.debug.world;
      const ch = []; let c0 = 0; for (const e of ev) { if (e.type === 'level') c0 = e.t; if (e.type === 'levelDone') ch.push(+(e.t - c0).toFixed(1)); }
      const lp = R.loops, m = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
      return { session: +(w.time / 60).toFixed(2), chapters: ch, rounds: ev.filter(e => e.type === 'roundDone').length, steps: ev.filter(e => e.type === 'traceDone').length,
        takeoff: n('takeoff'), ride: n('ride'), hover: n('hover'), home: n('home'), loop: n('loop'), perch: n('perch'),
        loopPhase: +m(lp.map(x => x.phase)).toFixed(3), loopTop: +m(lp.filter(x => x.top != null).map(x => x.top)).toFixed(3), loopWaitMax: Math.max(0, ...lp.map(x => x.wait)),
        airAsk: R.airAsk, airDown: R.airDown, off: R.off, maxSpeed: Math.round(R.maxJump), frames: R.frames, slowFrames: DT.debug.stats.slowFrames };
    });
    r.age = age; r.vp = vp.name; r.ok = ok; r.errors = errors.slice(0, 3); r.wall = (Date.now() - t0) / 1000;
    res.push(r); console.log(JSON.stringify(r));
    await ctx.close();
  }
  await browser.close(); srv.close();
  fs.writeFileSync(path.join(__dirname, 'out', 'hs_browser_flight_' + TAG + '.json'), JSON.stringify(res, null, 1));
  process.exit(0);
})();
