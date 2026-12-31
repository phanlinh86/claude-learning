#!/usr/bin/env node
// Tibu's Lotus Pond Puzzle — the REAL page with the VOICE ON, at high speed through a TIME WARP (report-only).
// ?speed=N makes speech log-only, so it cannot show cuts. Here the page runs at speed 1 (voice on, main.js guards active) while an
// init script warps every clock by K (performance.now, Date.now, rAF timestamps, setTimeout / setInterval delays) and replaces
// speechSynthesis with a fake whose utterances last voice.js's own estimate (600 + 85 ms × chars / rate) of warped time; cancel()
// interrupts the current one. K ≤ 5 keeps the frame dt under main.js's 0.1 s clamp, so world time == warped clock.
//   NODE_PATH=$(npm root -g) node tests/sim/hs_browser_warp.js [--ages 3,4,5,6,7] [--warp 5] [--vp ipad-landscape|iphone-portrait]
// Per session (one per age, EN / VI alternating): every utterance (start, end, how it ended, what cut it, the world events that
// caused it), prompts cut by something other than the child's own fit (placed / talk answer), count runs cut, the same line twice
// within 10 s, lines per minute, Tibu talking % of the session, toy-room / old-theme words, broken text, page errors.
'use strict';
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const serve = require('../e2e/serve');
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const AGES = get('ages', '3,4,5,6,7').split(',').map(Number), K = +get('warp', 5), MULT = +get('mult', 3);
const VPS = { 'ipad-landscape': { viewport: { width: 1180, height: 820 }, dpr: 2 }, 'iphone-portrait': { viewport: { width: 393, height: 852 }, dpr: 3 },
  'iphone-landscape': { viewport: { width: 852, height: 393 }, dpr: 3 }, 'ipad-portrait': { viewport: { width: 820, height: 1180 }, dpr: 2 } };
const VPL = get('vp', 'ipad-landscape,iphone-portrait').split(',');
const BAN = /\btoys?\b|toy box|toy room|chest|teddy|nightcap|wind-up|hippo|music box|button|\brugs?\b|parade|panda|cloud|balloon|bamboo|whale|\blamb\b|đồ chơi|rương|gấu|mũ ngủ|hà mã|hộp nhạc|cúc áo|thảm|bóng bay|mầm/i;

const WARP = k => `(() => {
  const K = ${k};
  const pn = performance.now.bind(performance), t0p = pn(), dn = Date.now, t0d = dn();
  // the game's clocks follow the WORLD clock once the world exists (so main.js's guards and voice.js's stale checks run in
  // world seconds even when headless frames are slow and main.js clamps dt), else the warped wall clock
  const wall = () => t0p + (pn() - t0p) * K;
  const clock = () => { const w = window.LP && LP.debug && LP.debug.world; return w && w.time > 0 ? 1e7 + w.time * 1000 : wall(); };
  performance.now = clock;
  Date.now = () => t0d + clock();
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = cb => raf(ts => cb(t0p + (ts - t0p) * K));
  window.__clock = clock;
  const st = window.setTimeout.bind(window), si = window.setInterval.bind(window);
  // page timers run on the same clock (a 2 ms real poll): voice.js's watchdog / kick timers and main.js's timeouts stay in step
  const T = new Map(); let tid = 1e6;
  si(() => { const c = clock(); for (const [id, t] of [...T]) if (c >= t.due) { if (t.every) t.due = c + t.every; else T.delete(id); try { t.f(...t.a); } catch (e) { setTimeout(() => { throw e; }); } } }, 2);
  const ct = window.clearTimeout.bind(window), ci0 = window.clearInterval.bind(window);
  window.setTimeout = (f, ms, ...a) => { if (typeof f !== 'function') return st(f, ms); const id = ++tid; T.set(id, { f, a, due: clock() + (+ms || 0) }); return id; };
  window.setInterval = (f, ms, ...a) => { const id = ++tid; T.set(id, { f, a, due: clock() + Math.max(4, +ms || 0), every: Math.max(4, +ms || 0) }); return id; };
  window.clearTimeout = id => { if (T.has(id)) T.delete(id); else ct(id); };
  window.clearInterval = id => { if (T.has(id)) T.delete(id); else ci0(id); };
  // fake TTS
  window.__utt = [];
  class U { constructor(text) { this.text = String(text); this.rate = 1; this.pitch = 1; this.volume = 1; this.lang = ''; this.voice = null; } }
  const synth = { speaking: false, paused: false, pending: false, _cur: null, onvoiceschanged: null,
    getVoices() { return [{ name: 'Samantha', lang: 'en-US', default: true, localService: true }, { name: 'Linh', lang: 'vi-VN', localService: true }]; },
    addEventListener() {}, removeEventListener() {},
    speak(u) {
      if (!u.text.trim()) return;
      if (this._cur) { this._q = (this._q || []); this._q.push(u); return; }
      this._start(u);
    },
    _start(u) {
      const rec = { text: u.text, start: performance.now(), dur: 600 + u.text.length * 85 / Math.max(0.3, u.rate || 1), how: null };
      window.__utt.push(rec); this._cur = { u, rec }; this.speaking = true;
      st(() => { if (u.onstart) u.onstart({}); }, 5);
      const ci = ci0;
      rec.timer = si(() => { if (!this._cur || this._cur.u !== u) { ci(rec.timer); return; } if (performance.now() < rec.start + rec.dur) return; ci(rec.timer); rec.how = 'end'; rec.end = performance.now(); this._cur = null; this.speaking = false; if (u.onend) u.onend({}); this._next(); }, 8);
    },
    _next() { const q = this._q || []; if (q.length) this._start(q.shift()); },
    cancel() {
      this._q = [];
      const c = this._cur; if (!c) return;
      ci0(c.rec.timer); c.rec.how = 'cut'; c.rec.end = performance.now(); this._cur = null; this.speaking = false;
      if (c.u.onerror) c.u.onerror({ error: 'interrupted' });
    },
    pause() {}, resume() {}
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = U;
})();`;

(async () => {
  const srv = await serve(), browser = await chromium.launch(), out = [];
  let k = 0;
  for (const age of AGES) {
    const lang = k % 2 ? 'vi' : 'en', vpn = VPL[k % VPL.length], vp = VPS[vpn]; k++;
    const ctx = await browser.newContext({ viewport: vp.viewport, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await ctx.addInitScript(WARP(K));
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    const t0 = Date.now();
    await page.goto(`${srv.url}?bot=1&age=${age}&lang=${lang}&seed=${60 + age * 3}`);
    await page.waitForFunction(() => window.LP && LP.debug && LP.debug.mode === 'title', null, { timeout: 30000 });
    await page.evaluate(m => {
      const w = LP.debug.world, upd = w.update.bind(w);
      // headless frames are slow and main.js clamps dt at 0.1 s: run m world updates per frame (the bot's own timers then run
      // m× slower in world time = a slower child); every clock of the page follows the world clock, so voice timing stays exact
      w.update = dt => { for (let i = 0; i < m; i++) upd(dt); };
      const say = LP.Voice.say.bind(LP.Voice);
      window.__lines = []; window.__ev = [];
      const emit = w._emit.bind(w);
      w._emit = e => { window.__ev.push({ type: e.type, t: w.time, count: !!e.count, first: e.first }); return emit(e); };
      LP.Voice.say = (text, o) => {
        const recent = []; for (let i = window.__ev.length - 1; i >= 0 && recent.length < 3; i--) { if (window.__ev[i].t < w.time - 0.05) break; recent.push(window.__ev[i].type + (window.__ev[i].count ? '+count' : '')); }
        window.__lines.push({ t: performance.now(), wt: w.time, text: String(text), interrupt: !!(o && o.interrupt), priority: !!(o && o.priority), ev: recent });
        return say(text, o);
      };
      LP.Voice.unlock();
      LP.debug.startGame();
    }, MULT);
    let ok = true;
    { const tEnd = Date.now() + 900000; let lastLog = 0;
      for (;;) {
        const st = await page.evaluate(() => ({ mode: LP.debug.mode, wt: LP.debug.world.time, state: LP.debug.world.state }));
        if (st.mode === 'done') break;
        if (Date.now() > tEnd) { ok = false; break; }
        if (Date.now() - lastLog > 30000) { lastLog = Date.now(); console.error('  age ' + age + ' ' + JSON.stringify(st) + ' wall ' + ((Date.now() - t0) / 1000).toFixed(0)); }
        await new Promise(r => setTimeout(r, 1000));
      }
      const w0 = await page.evaluate(() => LP.debug.world.time); for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 500)); if (await page.evaluate(w => LP.debug.world.time > w + 6, w0)) break; } }
    const r = await page.evaluate(() => ({ lines: window.__lines, utt: window.__utt.map(u => ({ text: u.text, start: u.start, end: u.end, dur: u.dur, how: u.how })), time: LP.debug.world.time, levels: LP.debug.world.levels, voiceLog: (LP.debug.voiceLog || []).length }));
    // join utterances with the say() call that queued them (text match, the latest say before the start)
    const lines = r.lines;
    const kindOf = l => l.priority && l.ev.includes('ask') ? 'prompt' : l.priority && l.ev.some(e => /talk/.test(e)) ? 'talk' : l.ev.includes('placed+count') ? 'countRun' : l.ev.includes('placed') ? 'placed'
      : l.ev.includes('wrong') ? 'wrong' : l.ev.includes('nearMiss') ? 'nearMiss' : l.ev.includes('hint') || l.ev.includes('assist') ? 'hint' : l.ev.includes('level') ? 'chapter' : (l.ev[0] || '?');
    const U = r.utt.map(u => { let best = null; for (const l of lines) if (l.text === u.text && l.t <= u.start + 1) best = l; return Object.assign({}, u, { kind: best ? kindOf(best) : '?', ev: best ? best.ev : [] }); });
    for (let i = 0; i < U.length; i++) if (U[i].how === 'cut') { const n = lines.find(l => l.t >= U[i].end - 1 && l.interrupt); U[i].by = n ? kindOf(n) : '?'; U[i].byText = n ? n.text : ''; }
    const prompts = U.filter(u => u.kind === 'prompt'), counts = U.filter(u => u.kind === 'countRun');
    const badPromptCut = prompts.filter(u => u.how === 'cut' && (u.end - u.start) < 0.9 * u.dur && !['placed', 'countRun', 'talk'].includes(u.by));
    const promptCutByFit = prompts.filter(u => u.how === 'cut' && (u.end - u.start) < 0.9 * u.dur && ['placed', 'countRun'].includes(u.by));
    const countCut = counts.filter(u => u.how === 'cut' && (u.end - u.start) < 0.95 * u.dur);
    let rep10 = 0; const repEx = [];
    for (let i = 1; i < U.length; i++) for (let j = i - 1; j >= 0 && U[i].start - U[j].start < 10000; j--) if (U[j].text === U[i].text) { rep10++; repEx.push(U[i].kind + ': ' + U[i].text); break; }
    const talkMs = U.reduce((a, u) => a + ((u.end || u.start + u.dur) - u.start), 0), sessMs = r.time * 1000;
    const notSpoken = lines.length - U.length;
    const ban = [...new Set(lines.filter(l => BAN.test(l.text)).map(l => l.text))];
    const broken = [...new Set(lines.filter(l => /undefined|null|NaN|\{|\}|\[object/.test(l.text)).map(l => l.text))];
    const allCuts = {}; U.filter(u => u.how === 'cut').forEach(u => { const kk = u.kind + '←' + u.by; allCuts[kk] = (allCuts[kk] || 0) + 1; });
    const rec = { age, lang, vp: vpn, ok, errors: errors.slice(0, 4), levels: r.levels, gameMin: +(r.time / 60).toFixed(2), wall: (Date.now() - t0) / 1000,
      sayCalls: lines.length, spoken: U.length, neverSpoken: notSpoken, perMin: +(U.length / (r.time / 60)).toFixed(1), talkPct: +(talkMs / sessMs * 100).toFixed(0),
      prompts: prompts.length, promptBadCut: badPromptCut.length, promptCutByFit: promptCutByFit.length, countRuns: counts.length, countCut: countCut.length, rep10, cuts: allCuts,
      ban, broken, badEx: badPromptCut.slice(0, 4).map(u => u.text + ' ← ' + u.by + ': ' + u.byText), repEx: repEx.slice(0, 4), countEx: countCut.slice(0, 3).map(u => u.text + ' ← ' + u.by) };
    out.push(Object.assign({}, rec, { utt: U }));
    console.log(JSON.stringify(rec));
    await ctx.close();
  }
  await browser.close(); srv.close();
  fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, 'out', 'hs_browser_warp.json'), JSON.stringify(out, null, 1));
  process.exit(0);
})();
