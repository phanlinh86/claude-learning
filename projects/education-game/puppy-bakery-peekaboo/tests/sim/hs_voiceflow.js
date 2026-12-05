#!/usr/bin/env node
// Pudi's Peekaboo Bakery — VOICE FLOW at real speed (?speed=1&bot=1&autostart=1): the real page in Playwright with a FAKE
// speechSynthesis (installed before the page scripts) that "speaks" each utterance for a realistic time
// (300 ms + 75 ms × chars / rate ≈ iOS Samantha / Linh at rate 0.9) and honours cancel() like Safari (onerror 'interrupted').
// Every say request is tagged with the world event that caused it. Report: lines cut (by kind), lines dropped / stale, count runs
// heard in full, prompts heard in full before the child's first touch, % of play time Pudi is talking, silences > 8 s in a
// round, the same line twice within 10 s.  node tests/sim/hs_voiceflow.js [--ages 4] [--langs en,vi] [--minutes 4] [--skill 0.8]
// Writes tests/sim/out/voiceflow.json (git-ignored).
'use strict';
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const serve = require('../e2e/serve');
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const AGES = get('ages', '4').split(',').map(Number), LANGS = get('langs', 'en,vi').split(','), MIN = +get('minutes', 4), SKILL = get('skill', '0.8');
const IOS = get('ios', '0') === '1', LEVEL = get('level', ''), CFG = JSON.parse(get('config', '{}')), VP = { width: 1180, height: 820 }, CHILD = get('child', '1') === '1', VARIANT = get('variant', ''), TAG = get('tag', '');

/** In-page 4-year-old (replaces ?bot=1 with --child 1): listens until Pudi stops talking (eager: p 0.25 decides 0.6–1.6 s
 *  after the prompt STARTED), thinks 1.3–2.6 s, decides on the asked friend with p 0.82 (else another friend that is up), the
 *  finger lands 0.3–0.65 s later (it may have ducked: then the touch is a knock). The asked friend hidden: knocks on its pot
 *  with p 0.3 per look, else looks again 0.3–0.8 s later; p 0.2 per decision it knocks on any hidden pot first (curious). Party: taps a pot 0.8–3 s after the party ask (p 0.8) or waits for
 *  the auto wave; Talk: answers 3–6 s after the question ends (p 0.87 right). */
function child() {
  const w = PB.debug.world, R = Math.random, U = (a, b) => a + (b - a) * R();
  let key = '', at = 0, listenFrom = 0, eager = false, songKey = '', songAt = 0, talkKey = '', talkAt = 0, up = 0, land = null;
  const talking = () => PB.Voice.isSpeaking && PB.Voice.isSpeaking();
  const press = (id, k) => { const h = w.drumHit(id); w.pointerDown(h.x + U(-k, k) * h.r, h.y + U(-k, k) * h.r); up = performance.now() + U(60, 250); };
  setInterval(() => {
    const now = performance.now();
    if (up && now > up) { w.pointerUp(); up = 0; }
    if (w.state === 'talk' && w.talk && !w.talkAnswered) {
      const k = w.level + ':talk';
      if (k !== talkKey) { talkKey = k; talkAt = 0; }
      if (!talkAt && !talking()) talkAt = now + U(3000, 6000);
      if (talkAt && now > talkAt) { const t = w.talk, wr = t.choices.filter(c => c.id !== t.answer); w.talkAnswer(R() < 0.87 || !wr.length ? t.answer : wr[0].id); talkAt = 1e15; }
      return;
    }
    if (land) { if (now >= land.at && !w._g && !up) { if (w.interactive) press(land.id, 0.4); land = null; } return; }
    const a = w.answer && w.answer();
    if (!a || w._g || up) return;
    if (a.song) {
      const k = w.level + ':' + w.round;
      if (k !== songKey) { songKey = k; songAt = R() < 0.8 ? now + U(800, 3000) : 1e15; }
      if (now > songAt) { const c = w.drums.find(q => q.state === 'stand'); if (c) press(c.id, 0.3); songAt = 1e15; }
      return;
    }
    if (!w.interactive || !a.drum) { key = ''; return; }
    const k = w.level + ':' + w.round + ':' + w.step + ':' + w.stepMisses;
    if (k !== key) { key = k; at = 0; listenFrom = now; eager = R() < 0.25; }
    if (!at) { if (eager) at = listenFrom + U(600, 1600); else if (!talking() && now - listenFrom > 300) at = now + U(1300, 2600); }
    if (at && now > at) {
      if (a.wait) { if (R() < 0.3) press(a.drum, 0.4); else at = now + U(300, 800); return; }
      const hp = w.drums.filter(q => q.state === 'stand' && !q.done && q.up < 0.4);
      if (hp.length && R() < 0.2) { press(hp[Math.floor(R() * hp.length)].id, 0.3); at = now + U(500, 1200); return; }   // knocks on a hidden pot (curious)
      let c = w.drumById(a.drum);
      if (R() > 0.82 && !w.hintHand && !w.assistId) { const o = w.drums.filter(q => q.state === 'stand' && !q.done && q.id !== c.id && q.up >= 0.6); if (o.length) c = o[Math.floor(R() * o.length)]; }
      land = { id: c.id, at: now + U(300, 650) }; at = 1e15;
    }
  }, 33);
}

function fakeTTS() {
  const log = window.__tts = [];
  let cur = null, timer = null;
  class U { constructor(t) { this.text = t; this.rate = 1; this.lang = ''; } }
  const finish = (how) => {
    const c = cur; if (!c) return; cur = null; clearTimeout(timer);
    c.rec.end = performance.now(); c.rec.how = how;
    if (how === 'end') { if (c.u.onend) c.u.onend({}); } else if (c.u.onerror) c.u.onerror({ error: 'interrupted' });
    next();
  };
  const queue = [];
  const next = () => {
    if (cur || !queue.length) return;
    const u = queue.shift(), ms = 300 + 75 * u.text.length / Math.max(0.3, u.rate || 1);
    const rec = { text: u.text, start: performance.now(), end: 0, how: '', ms };
    log.push(rec); cur = { u, rec };
    setTimeout(() => { if (cur && cur.u === u && u.onstart) u.onstart({}); }, 30);
    timer = setTimeout(() => finish('end'), ms);
  };
  window.SpeechSynthesisUtterance = U;
  const synth = {
    get speaking() { return !!cur; }, get pending() { return queue.length > 0; }, paused: false,
    speak(u) { queue.push(u); setTimeout(next, 0); },
    cancel() { while (queue.length) { const u = queue.shift(); if (u.onerror) u.onerror({ error: 'canceled' }); } finish('cut'); },
    pause() {}, resume() {}, getVoices() { return [{ name: 'Samantha', lang: 'en-US', localService: true }, { name: 'Linh', lang: 'vi-VN', localService: true }]; },
    addEventListener() {}, removeEventListener() {}, onvoiceschanged: null
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
}

(async () => {
  const srv = await serve(), browser = await chromium.launch(), out = [];
  for (const age of AGES) for (const lang of LANGS) {
    // --ios 1: an iPhone user agent → voice.js takes its iOS paths (e.g. the 90 ms kick after cancel())
    const ctx = await browser.newContext(Object.assign({ viewport: IOS ? { width: 852, height: 393 } : VP, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
      IOS ? { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' } : {}));
    await ctx.addInitScript(fakeTTS);
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(`${srv.url}?speed=1&${CHILD ? '' : 'bot=1&skill=' + SKILL + '&'}age=${age}&lang=${lang}&seed=${77 + age}${LEVEL ? '&level=' + LEVEL : ''}`);   // --level 2: seed 81 (age 4) → chapter 3 = count (beat mode)
    await page.waitForFunction(() => window.PB && PB.debug && PB.debug.mode === 'title', null, { timeout: 20000 });
    await page.keyboard.press('Shift');   // a user gesture: unlocks audio + voice (keydown listener)
    await page.evaluate((VARIANT) => {
      const w = PB.debug.world, say0 = PB.Voice.say.bind(PB.Voice);
      window.__say = []; window.__ev = []; let last = '', lastRightAt = -1e9;
      // PROPOSAL leapfix (sim only, emulates a main.js change): the leap line is said only when Pudi is idle — nothing
      // speaking, nothing queued, and no right line requested in the last 2.5 s (else the right line + "Whee!" queue up)
      const say = (text, o) => {
        if (last === 'right') lastRightAt = performance.now();
        if (/leapfix/.test(VARIANT) && last === 'leap' && (performance.now() - lastRightAt < 2500 || (window.speechSynthesis && window.speechSynthesis.pending))) return Promise.resolve({ reason: 'skipped' });
        return say0(text, o);
      };
      const drain = w.drainEvents.bind(w);   // the event main.js is handling now (main drains a batch per frame)
      w.drainEvents = () => { const a = drain(); return new Proxy(a, { get(o, k) { const v = o[k]; if (typeof k === 'string' && /^\d+$/.test(k) && v) last = v.type; return v; } }); };
      const emit = w._emit.bind(w);
      w._emit = e => { window.__ev.push({ type: e.type, t: performance.now(), wt: w.time, count: e.count ? e.count.n : 0, first: e.first, judged: e.judged, auto: e.auto }); return emit(e); };
      PB.Voice.say = (text, o) => {
        const r = { t: performance.now(), text: String(text), cause: last, interrupt: !!(o && o.interrupt), priority: !!(o && o.priority), res: '' };
        window.__say.push(r);
        const p = say(text, o); if (p && p.then) p.then(x => { r.res = x && x.reason; }); return p;
      };
      PB.debug.startGame();
    }, VARIANT);
    if (Object.keys(CFG).length) await page.evaluate(c => Object.assign(PB.debug.world.cfg, c), CFG);   // --config '{"beatListen":1.3}' (sim only)
    if (get('protectNumber', '') === '1') await page.evaluate(() => {
      // PROPOSAL (sim only, through the voice layer): a beat COUNT word ("One!") never cuts the beat prompt before its number
      // phrase ("Three times!") has been spoken — it is skipped instead (the card still lights the dot).
      const say = PB.Voice.say, BEAT = /(beat the big drum|gõ trống to)/i;
      window.__skippedCounts = 0;
      PB.Voice.say = (text, o) => {
        const cur = window.__tts.filter(x => !x.end).pop();
        if (o && o.interrupt && /^[^ ,]+!$/.test(String(text).trim()) && cur && BEAT.test(cur.text)) {
          const first = cur.text.split('!')[0] + '!', need = 300 + 75 * first.length / 0.9;
          if (performance.now() - cur.start < need) { window.__skippedCounts++; return Promise.resolve({ reason: 'skipped' }); }
        }
        return say(text, o);
      };
    });
    if (VARIANT === 'quiet') await page.evaluate(() => {
      // PROPOSAL P1-2 simulated through the i18n layer: no songDone line (the cascade + Pudi's dance say it), the song ask
      // short after its first time in a session, the step prefix "Next one!" dropped from VI/EN long next-prompts.
      const t = PB.I18N.t.bind(PB.I18N); let songs = 0;
      PB.I18N.t = (lang, key, p, r) => {
        if (key === 'songDone') return '';
        if (key === 'song' && songs++ > 0) return lang === 'vi' ? 'Bé gõ các trống nào!' : 'Tap the drums!';
        return t(lang, key, p, r);
      };
    });
    if (CHILD) await page.evaluate(child);
    await page.waitForTimeout(MIN * 60000);
    const r = await page.evaluate((lang) => {
      // classify each requested line by the i18n key whose template matches it (longest literal wins)
      const I = PB.I18N, esc = x => x.replace(/[.*+?^$()|[\]\\]/g, '\\$&'), pats = [];
      for (const k of I.keys(lang)) { const v = I.raw(lang, k); for (const t of (Array.isArray(v) ? v : typeof v === 'string' ? [v] : [])) {
        const lit = t.replace(/\{[^}]+\}/g, '').length; if (lit < 4) continue;
        try { pats.push({ k, lit, re: new RegExp(esc(t).replace(/\\\{[^}]+\\\}|\{[^}]+\}/g, '.{0,40}?').replace(/\s+/g, '\\s*')) }); } catch (e) {} } }
      const kindOf = text => { if (/(One, two|Một, hai)|^(One dot|Một chấm)!/.test(text)) return 'countRun';
        const m = pats.filter(p => p.re.test(text)), has = f => m.find(p => f(p.k));
        const pick = has(k => k === 'idle') || has(k => k === 'hint') || has(k => /^p\./.test(k));
        if (pick) return pick.k;
        let best = null; for (const p of m) if (!best || p.lit > best.lit) best = p; return best ? best.k : '?'; };
      for (const q of window.__say) q.kind = kindOf(q.text);
      const words = {}; for (let i = 1; i <= 20; i++) words[String(I.t(lang, 'count.' + i)).replace(/[!.]/g, '').trim().toLowerCase()] = i;
      return { words, say: window.__say, tts: window.__tts, ev: window.__ev, mode: PB.debug.mode, wtime: PB.debug.world.time, level: PB.debug.world.level };
    }, lang);
    const fam0 = k => /^p\./.test(k) ? 'prompt' : k === 'countRun' ? 'countRun' : /^w\.|wrong/.test(k) ? 'wrong' : /^(right|name\.say)/.test(k) ? 'right' : k.split('.')[0];
    const fam = k => (k === 'countRun' ? 'countRun' : fam0(k));
    const kinds = {};
    // a cut utterance: the say request that cut it (the first interrupting request at its end)
    for (const u of r.tts) if (u.how === 'cut') { const q = r.say.find(z => z.interrupt && z.t >= u.end - 120 && z.t <= u.end + 30); u.cutBy = q ? q.cause + '/' + fam(q.kind) : '?'; }
    for (const s of r.say) {
      const k = fam(s.kind), o = kinds[k] = kinds[k] || { n: 0, full: 0, cut: 0, notSaid: 0, how: {}, ex: [] };
      o.n++; o.how[s.res] = (o.how[s.res] || 0) + 1;
      if (s.res === 'end') o.full++; else if (s.res === 'interrupted') o.cut++; else o.notSaid++;
      if (s.res !== 'end' && o.ex.length < 4) { const u = r.tts.find(x => x.text === s.text && x.start >= s.t - 5); o.ex.push(s.res + (u && u.cutBy ? ' by ' + u.cutBy : '') + ': ' + s.text); }
      if (s.res === 'interrupted') { const u = r.tts.find(x => x.text === s.text && x.start >= s.t - 5 && x.how === 'cut'); if (u) { o.cutBy = o.cutBy || {}; o.cutBy[u.cutBy] = (o.cutBy[u.cutBy] || 0) + 1; } }
      o.causes = o.causes || {}; o.causes[s.cause] = (o.causes[s.cause] || 0) + 1;
    }
    // a prompt (ask) heard in full before the child's first judged touch of that step
    let asks = 0, heardBefore = 0;
    for (let i = 0; i < r.ev.length; i++) {
      const e = r.ev[i]; if (e.type !== 'ask') continue;
      const s = r.say.find(q => fam(q.kind) === 'prompt' && q.t >= e.t - 5 && q.t - e.t < 100);
      const touch = r.ev.slice(i + 1).find(q => q.type === 'ring' && q.judged);
      if (!s || !touch) continue;
      const u = r.tts.find(x => x.start >= s.t - 5 && x.how);
      asks++; if (s.res === 'end' && u && u.end <= touch.t + 1) heardBefore++;
    }
    const lat = [];
    for (const e of r.ev) if (e.type === 'ask') {
      const s = r.say.find(q => fam(q.kind) === 'prompt' && q.t >= e.t - 5 && q.t - e.t < 100); if (!s) continue;
      const u = r.tts.find(x => x.start >= s.t - 5); if (u) lat.push((u.start - e.t) / 1000);
    }
    const lat2 = lat.slice().sort((a, b) => a - b), q = p => lat2.length ? +lat2[Math.min(lat2.length - 1, Math.floor(p * lat2.length))].toFixed(2) : 0;
    const t0 = r.ev.length ? r.ev[0].t : 0, t1 = r.ev.length ? r.ev[r.ev.length - 1].t : 1;
    const talkMs = r.tts.reduce((a, u) => a + ((u.end || t1) - u.start), 0);
    const sil = []; const sorted = r.tts.slice().sort((a, b) => a.start - b.start);
    for (let i = 1; i < sorted.length; i++) { const g = sorted[i].start - (sorted[i - 1].end || sorted[i - 1].start); if (g > 8000) sil.push({ gap: Math.round(g / 100) / 10, after: sorted[i - 1].text, next: sorted[i].text }); }
    const reps = []; for (let i = 1; i < sorted.length; i++) for (let k = i - 1; k >= 0 && sorted[i].start - sorted[k].start < 10000; k--) if (sorted[k].text === sorted[i].text) reps.push(sorted[i].text);
    // ---- flow checks: count words in order (never a late "Two!" after "Three!"), one praise per round, nothing after the cymbal
    const numOf = text => { const m = String(text).toLowerCase().match(/^([^!,.]+)!/); return m && r.words[m[1].trim()] ? r.words[m[1].trim()] : 0; };
    const evAt = r.ev.map(e => e.t), bounds = r.ev.filter(e => e.type === 'ask' || e.type === 'songAsk');
    const flow = { beatSteps: 0, countWords: 0, countCut: 0, outOfOrder: [], lateCount: [], praise: { rounds: 0, zero: 0, two: 0 }, afterCymbal: [], songDoneLines: 0, songDoneNotLast: 0 };
    for (let i = 0; i < r.ev.length; i++) {
      const e = r.ev[i];
      if (e.type === 'ask') {
        const end = (r.ev.slice(i + 1).find(q => q.type === 'ask' || q.type === 'songAsk' || q.type === 'levelDone') || { t: 1e15 }).t;
        const isBeat = r.ev.slice(i + 1).some(q => q.t < end && q.type === 'count');
        if (!isBeat) continue;
        flow.beatSteps++;
        const us = sorted.filter(u => u.start >= e.t - 5 && u.start < end + 1500 && numOf(u.text));
        let hi = 0;
        for (const u of us) { const n = numOf(u.text); flow.countWords++; if (u.how === 'cut') flow.countCut++; if (n <= hi && flow.outOfOrder.length < 8) flow.outOfOrder.push(us.map(x => x.text).join(' | ')); hi = Math.max(hi, n); }
        const reqs = r.say.filter(q => q.cause === 'count' && q.t >= e.t && q.t < end);
        for (const q of reqs) { const u = sorted.find(x => x.start >= q.t - 5 && x.text === q.text); if (u && u.start - q.t > 700 && flow.lateCount.length < 8) flow.lateCount.push(q.text + ' +' + Math.round(u.start - q.t) + 'ms'); }
      }
      if (e.type === 'roundDone') {
        const end = (r.ev.slice(i + 1).find(q => q.type === 'songAsk') || { t: 1e15 }).t;
        const n = r.say.filter(q => (q.kind === 'great' || q.kind === 'praise') && q.t >= e.t - 5 && q.t <= end + 5).length;
        flow.praise.rounds++; if (n === 0) flow.praise.zero++; if (n > 1) flow.praise.two++;
      }
      if (e.type === 'cymbal') {
        const nx = r.ev.slice(i + 1).find(q => ['round', 'talk', 'levelDone', 'sessionDone'].includes(q.type)) || { t: 1e15, type: 'end' };
        const last = nx.type !== 'round';
        for (const u of sorted.filter(x => x.start > e.t + 5 && x.start < nx.t)) {
          const q = r.say.find(z => Math.abs(z.t - u.start) < 1500 && z.text === u.text), k = q ? q.kind : '?';
          if (k === 'songDone') { flow.songDoneLines++; if (!last) flow.songDoneNotLast++; continue; }
          if (flow.afterCymbal.length < 8) flow.afterCymbal.push((q ? q.cause + '/' + k : '?') + ': ' + u.text);
        }
      }
    }
    const rec = { age, lang, ios: IOS, flow, errors: errors.slice(0, 4), wallMin: MIN, gameS: Math.round(r.wtime), level: r.level, mode: r.mode, requests: r.say.length, utterances: r.tts.length,
      promptDelay: { mean: +(lat.reduce((a, b) => a + b, 0) / Math.max(1, lat.length)).toFixed(2), p50: q(0.5), p90: q(0.9), over2s: lat.filter(x => x > 2).length, n: lat.length },
      rounds: r.ev.filter(e => e.type === 'roundDone').length, peekTapEv: r.ev.filter(e => e.type === 'peekTap').length, leapEv: r.ev.filter(e => e.type === 'leap').length, rightEv: r.ev.filter(e => e.type === 'right').length, perMin: +(r.tts.length / ((t1 - t0) / 60000)).toFixed(1), talkPct: +(talkMs / (t1 - t0) * 100).toFixed(1), asks, askHeardBeforeTouch: heardBefore,
      kinds,
      silences: sil, repeats10s: [...new Set(reps)], lines: sorted.map(u => ({ t: Math.round((u.start - t0) / 100) / 10, d: Math.round(((u.end || u.start) - u.start) / 100) / 10, how: u.how, text: u.text })) };
    out.push(rec);
    const brief = Object.assign({}, rec); delete brief.lines;
    console.log(JSON.stringify(brief));
    await ctx.close();
  }
  await browser.close(); srv.close();
  fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, 'out', 'voiceflow' + (TAG ? '_' + TAG : '') + '.json'), JSON.stringify(out, null, 1));
  process.exit(0);
})();
