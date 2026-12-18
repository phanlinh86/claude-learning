#!/usr/bin/env node
// Tutu's Mushroom Band — the REAL page at ?speed=8&bot=1&autostart=1&autorestart=1 in iPhone portrait / landscape and iPad
// landscape / portrait, per age; plays until N sessions finished (autorestart). Checks console / page errors, the voice log
// (TB.debug.voiceLog: "{" / undefined, English words in VI mode, back-to-back repeats), chapter rotation between sessions,
// frame stats.   NODE_PATH=$(npm root -g) node tests/sim/hs_browser_vp.js [--ages 3,4,5,6,7] [--sessions 2] [--vp a,b]
'use strict';
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const serve = require('../e2e/serve');
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const AGES = get('ages', '3,4,5,6,7').split(',').map(Number), SESS = +get('sessions', 2), SPEED = +get('speed', 8), SKILL = get('skill', '');
const ALL = [{ name: 'iphone-portrait', viewport: { width: 393, height: 852 }, dpr: 3 }, { name: 'iphone-landscape', viewport: { width: 852, height: 393 }, dpr: 3 },
  { name: 'ipad-landscape', viewport: { width: 1180, height: 820 }, dpr: 2 }, { name: 'ipad-portrait', viewport: { width: 820, height: 1180 }, dpr: 2 }];
const VPS = get('vp', '') ? ALL.filter(v => get('vp').split(',').includes(v.name)) : ALL;
const EN = /\b(the|ring|bell|bells|drum|drums|pot|pots|kitchen|song|swipe|tap|yes|great|monkey|good|look|bye|try|find|each|shape|colou?r|count|well|done|lamb|bird|fireflies)\b/i;

(async () => {
  const srv = await serve(), browser = await chromium.launch(), res = [];
  let k = 0;
  for (const age of AGES) for (const vp of VPS) {
    const lang = (k++) % 2 ? 'vi' : 'en';
    const ctx = await browser.newContext({ viewport: vp.viewport, deviceScaleFactor: vp.dpr, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
    const t0 = Date.now();
    await page.goto(`${srv.url}?speed=${SPEED}&bot=1&autostart=1&autorestart=1&age=${age}&seed=${31 + k * 7}&lang=${lang}${SKILL ? '&skill=' + SKILL : ''}`);
    await page.waitForFunction(() => window.TB && TB.debug && TB.debug.world && TB.debug.mode === 'play', null, { timeout: 30000 });
    await page.evaluate(() => {
      const w = TB.debug.world, emit = w._emit.bind(w);
      window.__ev = []; window.__sess = [];
      w._emit = e => {
        window.__ev.push({ type: e.type, t: w.time, stars: e.stars, auto: e.auto });
        if (e.type === 'level') window.__wxNow = (e.weather != null ? e.weather : e.level) % 4;
        if (e.type === 'session') window.__sess.push(e.levels.slice());
        return emit(e);
      };
      // the session already started before the hook: record its topics too
      window.__sess.push(w.levels.slice());
      // playtest 2026-12-12: weather particles per mood (rain = `pane` drops + beads clipped to the window panes), sampled every 250 ms
      window.__wx = [0, 1, 2, 3].map(() => ({ n: 0, sum: 0, max: 0, pane: 0, paneMax: 0, nonPaneDrop: 0, bad: 0 })); window.__wxNow = w.level % 4;
      setInterval(() => { const P = (TB.debug.weather && TB.debug.weather.particles) || [], M = window.__wx[window.__wxNow || 0]; M.n++; M.sum += P.length; M.max = Math.max(M.max, P.length);
        const pn = P.filter(p => p.pane).length; M.pane += pn; M.paneMax = Math.max(M.paneMax, pn); M.nonPaneDrop += P.filter(p => (p.kind === 'drop' || p.kind === 'drip') && !p.pane && p.sprite !== 'splash').length;
        if (!P.every(p => Number.isFinite(p.x) && Number.isFinite(p.y))) M.bad++; }, 250);
    });
    let ok = true;
    try { await page.waitForFunction(n => (window.__ev.filter(e => e.type === 'sessionDone').length >= n), SESS, { timeout: 120000 * SESS, polling: 500 }); } catch (e) { ok = false; }
    const r = await page.evaluate(() => {
      const ev = window.__ev, log = (TB.debug.voiceLog || []).map(x => x.text), s = TB.debug.stats;
      let rep = 0; const reps = [];
      for (let i = 1; i < log.length; i++) if (log[i] === log[i - 1]) { rep++; reps.push(log[i]); }
      const g = TB.debug.getState();
      return { sessions: window.__sess, done: ev.filter(e => e.type === 'sessionDone').length, rounds: ev.filter(e => e.type === 'roundDone').length,
        placed: ev.filter(e => e.type === 'placed').length, hints: ev.filter(e => e.type === 'hint').length, wrong: ev.filter(e => e.type === 'wrong').length,
        sessT: (() => { const o = [], st = ev.filter(e => e.type === 'session' || e.type === 'sessionDone'); let t0 = 0; for (const e of ev) { if (e.type === 'sessionDone') { o.push(+((e.t - t0) / 60).toFixed(2)); t0 = e.t; } } return o; })(),
        chapT: (() => { const o = []; let t0 = null; for (const e of ev) { if (e.type === 'level') t0 = e.t; if (e.type === 'levelDone' && t0 != null) { o.push(+(e.t - t0).toFixed(1)); t0 = null; } } return o; })(),
        wx: window.__wx.map(m => ({ mean: +(m.sum / Math.max(1, m.n)).toFixed(1), max: m.max, paneMean: +(m.pane / Math.max(1, m.n)).toFixed(1), paneMax: m.paneMax, nonPaneDrop: m.nonPaneDrop, bad: m.bad })),
        lines: log.length, braces: log.filter(l => /[{}]|undefined|NaN|null/.test(l)), rep, reps: reps.slice(0, 6), log, frames: s.frames, slowFrames: s.slowFrames, W: g.W, H: g.H, ins: g.ins };
    });
    r.enInVi = lang === 'vi' ? r.log.filter(l => EN.test(l.replace(/Tutu|OK/g, ''))) : [];
    r.age = age; r.vp = vp.name; r.lang = lang; r.ok = ok; r.errors = errors.slice(0, 8); r.wall = (Date.now() - t0) / 1000;
    const brief = Object.assign({}, r); delete brief.log;
    console.log(JSON.stringify(brief));
    res.push(r);
    await ctx.close();
  }
  await browser.close(); srv.close();
  fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, 'out', 'hs_browser_vp.json'), JSON.stringify(res, null, 1));
  process.exit(0);
})();
