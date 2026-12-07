#!/usr/bin/env node
// Tobi's Chalk Dots — the REAL game in Playwright at high speed (report-only). Per iPhone viewport (landscape 852×393, portrait
// 393×852, dpr 3, touch): 3 consecutive sessions driven either by TC.Bot (?bot=1) or by REAL CDP touch events
// (Input.dispatchTouchEvent: taps and finger drags from the pen dot, Talk-time choices tapped on the DOM buttons).
// Records console / page errors, wall frame times (rAF deltas), adaptive render quality, JS heap + DOM nodes + listeners
// after each session (after a forced GC), world events.
//   node tests/sim/playtest/browser.js [--driver bot|touch|both] [--speed 6] [--sessions 3] [--age 4]
'use strict';
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const serve = require('../../e2e/serve');
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const DRIVERS = get('driver', 'both') === 'both' ? ['bot', 'touch'] : [get('driver')];
const SPEED = +get('speed', 6), SESS = +get('sessions', 3), AGE = +get('age', 4);
const VPS = [{ name: 'iphone-landscape', viewport: { width: 852, height: 393 } }, { name: 'iphone-portrait', viewport: { width: 393, height: 852 } }];
const sleep = ms => new Promise(r => setTimeout(r, ms));

function init() {
  window.__ft = [];
  let last = 0;
  const raf = window.requestAnimationFrame.bind(window);
  (function loop(t) { if (last) window.__ft.push(t - last); last = t; raf(loop); })(0);
}

async function touch(cdp, type, pts) { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x: p.x, y: p.y, radiusX: 8, radiusY: 8, force: 1, id: 1 })) }); }
async function tapAt(cdp, p) { await touch(cdp, 'touchStart', [p]); await sleep(40); await touch(cdp, 'touchEnd', []); }
async function dragPath(cdp, a, b, n) {
  await touch(cdp, 'touchStart', [a]);
  for (let i = 1; i <= n; i++) { const u = i / n; await touch(cdp, 'touchMove', [{ x: a.x + (b.x - a.x) * u + Math.sin(u * 6) * 4, y: a.y + (b.y - a.y) * u }]); await sleep(16); }
  await touch(cdp, 'touchEnd', []);
}

async function runViewport(browser, url, vp, driver) {
  const ctx = await browser.newContext({ viewport: vp.viewport, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await ctx.addInitScript(init);
  const page = await ctx.newPage(), errors = [], cdp = await ctx.newCDPSession(page);
  await cdp.send('Performance.enable');
  page.on('pageerror', e => errors.push('pageerror ' + String(e)));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ' ' + m.text()); });
  const q = `?speed=${SPEED}&mute=1&age=${AGE}&seed=${driver === 'bot' ? 31 : 57}&lang=${vp.name.endsWith('portrait') ? 'vi' : 'en'}` + (driver === 'bot' ? '&bot=1&autorestart=1' : '');
  await page.goto(url + q);
  await page.waitForFunction(() => window.TC && TC.debug && TC.debug.mode === 'title', null, { timeout: 30000 });
  await page.evaluate(() => {
    const w = TC.debug.world, emit = w._emit.bind(w);
    window.__ev = [];
    window.__done = 0;
    w._emit = e => { if (e.type === 'sessionDone') window.__done++; window.__ev.push({ type: e.type, t: w.time, stars: e.stars, byDrag: e.byDrag, name: e.name, auto: e.auto, correct: e.correct }); return emit(e); };
    TC.debug.startGame();
  });
  const sessions = [];
  const rng = (() => { let s = 12345; return () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff); })();
  for (let si = 0; si < SESS; si++) {
    const t0 = Date.now();
    await page.evaluate(() => { window.__ft.length = 0; });
    let taps = 0, drags = 0, talkTaps = 0, stale = 0, lastSig = '';
    if (driver === 'bot') {
      await page.waitForFunction(n => window.__done > n, si, { timeout: 400000, polling: 500 });
    } else {
      for (;;) {
        const st = await page.evaluate(() => {
          const w = TC.debug.world, d = TC.debug;
          const talkBtns = [...document.querySelectorAll('#talkChoices button')].map(b => { const r = b.getBoundingClientRect(); return { id: b.dataset.id, x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
          return { mode: d.mode, state: w.state, ans: d.answer(), pen: d.penScreen(), talk: w.state === 'talk' && !w.talkAnswered && w.talk ? String(w.talk.answer) : null, talkBtns,
            decoys: w.dots.filter(x => (x.state === 'decoy' || x.state === 'active') && w.stepInfo && x.id !== w.stepInfo.target).map(x => d.dotScreen(x.id)),
            done: window.__done, sig: w.state + w.level + w.round + w.step };
        });
        if (st.done > si) break;
        if (st.sig === lastSig) stale++; else { stale = 0; lastSig = st.sig; }
        if (stale > 4000) { errors.push('touch driver: no progress'); break; }
        if (st.talk && st.talkBtns.length) {
          await sleep(300);
          const right = st.talkBtns.find(b => b.id === st.talk), wrong = st.talkBtns.filter(b => b.id !== st.talk);
          const b = rng() < 0.8 || !wrong.length ? right : wrong[Math.floor(rng() * wrong.length)];
          if (b) { await tapAt(cdp, b); talkTaps++; }
          await sleep(300);
          continue;
        }
        if (st.ans) {
          await sleep(120 + rng() * 200);
          if (st.decoys.length && rng() < 0.12) { await tapAt(cdp, st.decoys[0]); taps++; await sleep(150); continue; }
          if (st.pen && rng() < 0.35) { await dragPath(cdp, st.pen, st.ans, 8); drags++; }
          else { await tapAt(cdp, { x: st.ans.x + (rng() - 0.5) * 10, y: st.ans.y + (rng() - 0.5) * 10 }); taps++; }
        } else await sleep(60);
      }
      // the next session (no autorestart in touch mode): tap the done screen's play-again button if there is one, else startGame
      if (si < SESS - 1) {
        await sleep(800);
        await page.evaluate(() => TC.debug.startGame());
      }
    }
    // memory after a forced GC
    await cdp.send('HeapProfiler.collectGarbage').catch(() => {});
    const m = await cdp.send('Performance.getMetrics');
    const mm = Object.fromEntries(m.metrics.map(x => [x.name, x.value]));
    const fr = await page.evaluate(() => {
      const a = window.__ft.slice().sort((x, y) => x - y), n = a.length, p = q => a[Math.min(n - 1, Math.floor(q * n))] || 0;
      const ev = window.__ev;
      return { frames: n, p50: p(0.5), p95: p(0.95), p99: p(0.99), over50: a.filter(x => x > 50).length, quality: TC.render && TC.render.quality, slowFrames: TC.debug.stats.slowFrames,
        connects: ev.filter(e => e.type === 'connect').length, drawn: ev.filter(e => e.type === 'connect' && e.byDrag).length, wrong: ev.filter(e => e.type === 'wrong').length,
        rounds: ev.filter(e => e.type === 'roundDone').length, reveals: [...new Set(ev.filter(e => e.type === 'reveal').map(e => e.name))].length, dragCancel: ev.filter(e => e.type === 'dragCancel').length, hints: ev.filter(e => e.type === 'hint').length, assists: ev.filter(e => e.type === 'assist').length, events: ev.length };
    });
    await page.evaluate(() => { window.__ev = []; });
    await cdp.send('HeapProfiler.collectGarbage').catch(() => {});
    const m2 = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value]));
    mm.JSHeapUsedSize = m2.JSHeapUsedSize; mm.Nodes = m2.Nodes; mm.JSEventListeners = m2.JSEventListeners;
    sessions.push(Object.assign({ wall: (Date.now() - t0) / 1000, heapMB: +(mm.JSHeapUsedSize / 1048576).toFixed(2), nodes: mm.Nodes, listeners: mm.JSEventListeners, taps, drags, talkTaps }, fr));
    console.log(driver, vp.name, 'session', si + 1, JSON.stringify(sessions[sessions.length - 1]));
  }
  await ctx.close();
  return { driver, vp: vp.name, sessions, errors: [...new Set(errors)].slice(0, 20), nErrors: errors.length };
}

(async () => {
  const srv = await serve(), browser = await chromium.launch(), res = [];
  for (const driver of DRIVERS) for (const vp of VPS) res.push(await runViewport(browser, srv.url, vp, driver));
  await browser.close(); srv.close();
  fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, 'out', 'browser.json'), JSON.stringify(res, null, 1));
  for (const r of res) console.log(r.driver, r.vp, 'errors', r.nErrors, JSON.stringify(r.errors));
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
