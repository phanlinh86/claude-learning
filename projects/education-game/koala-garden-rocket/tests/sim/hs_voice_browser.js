#!/usr/bin/env node
// Mika's City Rocket — the REAL page (real main.js + voice.js) at speed 1 under Playwright's FAKE clock, with a fake
// speechSynthesis (EN 0.07 s / char, VI 0.08 s / char at rate 0.9, × 0.9 / rate; onstart latency 0.15 s) and an iPad UA, driven by
// ?bot=1 (KG.Bot quick pace). Measures the same speech numbers as hs_pacing.js (countdown start / drop, name line order) to check
// that the headless port in voice_sim.js matches main.js.   node tests/sim/hs_voice_browser.js [--sessions 2] [--ages 4] [--minutes 3]
'use strict';
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const serve = require('../e2e/serve');
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const SESS = +get('sessions', 2), AGES = get('ages', '4').split(',').map(Number), MIN = +get('minutes', 3), LAT = +get('latency', 0.15);
const IPAD = 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

const FAKE = `(() => {
  const LAT = ${LAT * 1000};
  const log = window.__speech = [];
  const S = { speaking: false, paused: false, pending: false, cur: null, waiting: [], onvoiceschanged: null,
    getVoices: () => [{ name: 'Samantha', lang: 'en-US', localService: true }, { name: 'Linh', lang: 'vi-VN', localService: true }],
    addEventListener() {}, pause() {}, resume() {},
    speak(u) { if (S.cur) { S.waiting.push(u); return; } start(u); },
    cancel() { const c = S.cur; S.cur = null; S.speaking = false; const w = S.waiting; S.waiting = [];
      for (const u of [c].concat(w)) if (u) { clearTimeout(u._t1); clearTimeout(u._t2); if (u._rec) { u._rec.cut = performance.now(); u._rec.by = String(new Error().stack).split(String.fromCharCode(10)).slice(2, 7).map(l => l.trim().split('/js/').pop()).join(' < '); } setTimeout(() => u.onerror && u.onerror({ error: 'interrupted' }), 0); } } };
  function start(u) {
    S.cur = u; S.speaking = true;
    const txt = String(u.text || ''), blank = !txt.trim();
    const rec = u._rec = { text: txt, rate: u.rate, speak: performance.now(), start: -1, end: -1, cut: -1 };
    if (!blank) log.push(rec);
    const d = txt.trim().length * (/^vi/.test(u.lang) ? 0.08 : 0.07) * (0.9 / (u.rate || 0.9)) * 1000;
    u._t1 = setTimeout(() => { if (S.cur !== u) return; rec.start = performance.now(); u.onstart && u.onstart();
      u._t2 = setTimeout(() => { if (S.cur !== u) return; S.cur = null; S.speaking = false; rec.end = performance.now(); u.onend && u.onend(); if (S.waiting.length) start(S.waiting.shift()); }, d); }, blank ? 0 : LAT);
  }
  function Utt(t) { this.text = t; this.lang = 'en-US'; this.rate = 1; this.pitch = 1; this.volume = 1; }
  Object.defineProperty(window, 'speechSynthesis', { value: S, configurable: true });
  window.SpeechSynthesisUtterance = Utt;
})();`;

(async () => {
  const srv = await serve(), browser = await chromium.launch(), res = [];
  for (const age of AGES) for (let s = 0; s < SESS; s++) {
    const lang = s % 2 ? 'vi' : 'en';
    const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: IPAD });
    await ctx.addInitScript(FAKE);
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    // no drawing (speech + game logic only; ≈ 50× faster under the fake clock): render.js's draw / prewarms become no-ops
    await page.route('**/js/render.js', async route => {
      const r = await route.fetch(), body = await r.text();
      route.fulfill({ response: r, body: body + '\n;KG.Renderer.prototype.draw = function () {}; KG.Renderer.prototype.prewarm = function () {}; KG.Renderer.prototype.prewarmRound = function () {};\n' });
    });
    // playtest 2026-12-22: audio.js has TWO `bell` methods in one object literal; the later bell(f, dur, opts) wins, so the spring
    // ambience's bell(0.03) gets dur undefined → exponentialRampToValueAtTime(NaN) throws inside frame() (the fake clock surfaces it).
    // Until the game is fixed, the sim swaps that one call for the intended call so the session can run (game files untouched).
    await page.route('**/js/audio.js', async route => {
      const r = await route.fetch(), body = await r.text();
      route.fulfill({ response: r, body: body.replace('else this.bell(0.03);', 'else this.bell(2350, 0.25, { vol: 0.03 });') });
    });
    await page.clock.install({ time: new Date('2026-12-01T10:00:00Z') });
    await page.goto(`${srv.url}?bot=1&age=${age}&seed=${21 + s * 7 + age}&lang=${lang}`);
    for (let i = 0; i < 60; i++) {
      await page.clock.runFor(500);
      if (await page.evaluate(() => !!(window.KG && KG.debug && KG.debug.mode === 'title'))) break;
    }
    await page.evaluate(() => {
      const w = KG.debug.world, emit = w._emit.bind(w);
      window.__ev = [];
      w._emit = e => { window.__ev.push({ type: e.type, t: performance.now(), wt: w.time, left: e.left, n: e.n || e.lanterns, i: e.i }); return emit(e); };
      KG.Voice.unlock();
      KG.debug.startGame();
    });
    const wall0 = Date.now();
    for (let i = 0; i < MIN * 60; i++) {
      await page.clock.runFor(1000);
      if (await page.evaluate(() => KG.debug.mode === 'done')) break;
    }
    const r = await page.evaluate(() => {
      const ev = window.__ev, sp = window.__speech, lift = KG.I18N.sayLiftoff(KG.Voice.getLang());
      const out = { aims: 0, liftSpoken: 0, liftStart: [], nameFirst: 0, nameAfter: 0, nameLate: [], goVsLaunch: [], lines: sp.length };
      for (let i = 0; i < ev.length; i++) {
        if (ev[i].type !== 'aim') continue;
        out.aims++;
        const ta = ev[i].t, launch = ev.slice(i).find(e => e.type === 'launch'), next = ev.slice(i + 1).find(e => e.type === 'aim');
        const tEnd = next ? next.t : 1e15;
        const L = sp.find(x => x.text.replace(/[^\p{L}]/gu, '') === lift.replace(/[^\p{L}]/gu, '') && x.speak >= ta - 1 && x.speak < tEnd && x.start >= 0);
        if (L) { out.liftSpoken++; out.liftStart.push((L.start - ta) / 1000); if (launch && L.end > 0) out.goVsLaunch.push((L.end - launch.t) / 1000); }
        // the name line: the first other line spoken after the right tap (= aim time) and before the next aim
        const N = sp.find(x => x !== L && x.speak >= ta - 1 && x.speak < tEnd && x.start >= 0);
        if (L && N) { if (N.start < L.start) out.nameFirst++; else { out.nameAfter++; out.nameLate.push((N.start - ta) / 1000); } }
      }
      // count lines: every finale must have ONE fully spoken "… N lanterns!" line; every countSel collect (pip i 1 outside camp/finale) a "… N strawberries!"
      const fin = ev.filter(e => e.type === 'finale').length, lanRe = /lanterns!|đèn lồng!/, carRe = /strawberries!|cà rốt!/;
      out.finales = fin; out.lanternHeard = sp.filter(x => lanRe.test(x.text) && x.start >= 0 && x.cut < 0 && x.end > 0).length;
      out.lanternCut = sp.filter(x => lanRe.test(x.text) && (x.cut >= 0 || x.start < 0)).length;
      out.strawberryHeard = sp.filter(x => carRe.test(x.text) && x.start >= 0 && x.cut < 0 && x.end > 0).length;
      out.strawberryCut = sp.filter(x => carRe.test(x.text) && (x.cut >= 0 || x.start < 0)).length;
      out.liftCut = sp.filter(x => x.text === lift && x.cut >= 0 && x.end < 0).length;
      out.countCutDetail = sp.filter(x => (lanRe.test(x.text) || carRe.test(x.text)) && (x.cut >= 0 || x.start < 0)).map(x => {
        const nx = sp.filter(y => y.speak >= x.speak && y !== x).slice(0, 3).map(y => [y.text.slice(0, 40), Math.round(y.speak - x.speak)]);
        const evs = ev.filter(e => e.t >= x.speak - 500 && e.t <= (x.cut >= 0 ? x.cut : x.speak) + 50).map(e => e.type + '@' + Math.round(e.t - x.speak));
        return { text: x.text.slice(0, 50), started: x.start >= 0, playedMs: x.start >= 0 ? Math.round(x.cut - x.start) : 0, by: x.by, next: nx, events: evs.slice(-12) };
      });
      out.cutLines = sp.filter(x => x.cut >= 0 && x.end < 0).map(x => x.text.slice(0, 40));
      out.dump = []; const a = ev.filter(e => e.type === 'aim').slice(0, 4); for (const e of a) out.dump.push({ aim: e.t, lines: sp.filter(x => x.speak > e.t - 3000 && x.speak < e.t + 4000).map(x => [x.text.slice(0, 30), x.speak - e.t, x.start - e.t, x.end - e.t, x.cut]) });
      return out;
    });
    if (process.env.DUMP) console.log(JSON.stringify(r.dump, null, 0));
    const med = a => { const s = a.slice().sort((x, y) => x - y); return s.length ? +s[Math.floor(s.length / 2)].toFixed(2) : null; };
    const row = { age, lang, aims: r.aims, liftDropPct: r.aims ? +((1 - r.liftSpoken / r.aims) * 100).toFixed(1) : 0, liftStartP50: med(r.liftStart),
      goVsLaunchP50: med(r.goVsLaunch), nameBeforeCountdown: r.nameFirst, nameAfterCountdown: r.nameAfter, nameStartP50: med(r.nameLate), lines: r.lines,
      finales: r.finales, lanternLinesHeard: r.lanternHeard, lanternLinesCut: r.lanternCut, strawberryLinesHeard: r.strawberryHeard, strawberryLinesCut: r.strawberryCut, liftCut: r.liftCut,
      countCutDetail: r.countCutDetail,
      cut: Object.entries(r.cutLines.reduce((a, t) => (a[t] = (a[t] || 0) + 1, a), {})).sort((a, b) => b[1] - a[1]).slice(0, 8),
      errors: errors.slice(0, 3), wall: (Date.now() - wall0) / 1000 };
    res.push(row); console.log(JSON.stringify(row));
    await ctx.close();
  }
  await browser.close(); srv.close();
  fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, 'out', 'hs_voice_browser.json'), JSON.stringify(res, null, 1));
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
