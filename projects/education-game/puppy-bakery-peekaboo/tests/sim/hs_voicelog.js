#!/usr/bin/env node
// Pudi's Peekaboo Bakery — the REAL page in Playwright at high speed (?speed=N&bot=1&mute=1&skill=S): one full session per
// age × language × viewport (iPhone portrait 393×852 @3, iPad landscape 1180×820 @2). Records every line main.js hands to
// PB.Voice.say (world clock, options, the world event that caused it) and every world event, then checks:
//   - zero console / page errors; every round that started got roundDone + drumsOut; the session ended;
//   - text sanity (no undefined / null / NaN / {param} / [object]; no English in VI lines; VI lines carry diacritics);
//   - policy: no line caused by peekTap / leap / peekUp / peekDown / land / a surprise APPEARING is said with interrupt
//     (it would cut the asked prompt); no peekUp / peekDown / land line at all;
//   - praise (great / praise) never < 1.2 s of game time after the previous praise at speed 1 (here: wall-scaled);
//   - every right on a chip cookie with n ≥ 2 is followed by the count run ("One, two, three …" / "Một, hai, ba …");
//   - no wording repeats one of the last 3 wordings of the same key (keys with ≥ 4 wordings), by template matching;
//   - the peekTap line at most ≈ 1 in 4 peekTaps.
// NOTE: at speed > 1 Voice is log-only, so speaking() is always false: "only when Pudi is free" lines (leap) are logged
// more often than a real device would say them; real cuts are measured by hs_voiceflow.js (speed 1, fake TTS).
//   node tests/sim/hs_voicelog.js [--ages 3,4,5,6,7] [--langs en,vi] [--vp iphone-portrait,ipad-landscape] [--speed 4] [--skill 0.6]
// Writes tests/sim/out/voicelog.json (git-ignored).
'use strict';
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const serve = require('../e2e/serve');
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const VARIANT = get('variant', '');   // norepeat: PROPOSAL (sim only) — I18N.t never picks one of a key's last min(3, n − 1) wordings
const AGES = get('ages', '3,4,5,6,7').split(',').map(Number), LANGS = get('langs', 'en,vi').split(','), SPEED = +get('speed', 4), SKILL = get('skill', '0.6');
const ALLVP = [{ name: 'iphone-portrait', viewport: { width: 393, height: 852 }, dpr: 3 }, { name: 'ipad-landscape', viewport: { width: 1180, height: 820 }, dpr: 2 }];
const VPS = ALLVP.filter(v => get('vp', 'iphone-portrait,ipad-landscape').split(',').includes(v.name));
const EN_WORDS = /\b(the|find|where|cookie|cookies|tap|look|hello|great|knock|who|one|two|three|chips?|peekaboo|yes|super)\b/i;
const VI_MARKS = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;
const NO_INTERRUPT = ['peekTap', 'leap', 'peekUp', 'peekDown', 'land', 'lamb', 'bird', 'fireflies', 'drumIn', 'lantern', 'songNote'];
const NO_LINE = ['peekUp', 'peekDown', 'land', 'drumIn', 'songNote', 'ring', 'lantern'];

(async () => {
  const srv = await serve(), browser = await chromium.launch(), out = [];
  let k = 0;
  for (const age of AGES) for (const lang of LANGS) for (const vp of VPS) {
    k++;
    const ctx = await browser.newContext({ viewport: vp.viewport, deviceScaleFactor: vp.dpr, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    const t0 = Date.now();
    await page.goto(`${srv.url}?speed=${SPEED}&bot=1&skill=${SKILL}&mute=1&age=${age}&lang=${lang}&seed=${40 + age * 3 + k}`);
    await page.waitForFunction(() => window.PB && PB.debug && PB.debug.mode === 'title', null, { timeout: 20000 });
    if (VARIANT === 'norepeat') await page.evaluate(() => {
      const I = PB.I18N, t0 = I.t, H = {}, esc = x => x.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
      const idx = (lang, key, text) => { const v = I.raw(lang, key); if (!Array.isArray(v)) return -1; for (let j = 0; j < v.length; j++) if (new RegExp('^' + esc(v[j]).replace(/\{[^}]+\}/g, '.{0,60}?') + '$').test(text)) return j; return -1; };
      I.t = function (lang, key, params, rng) {
        const v = I.raw(lang, key), hk = lang + ':' + key, h = H[hk] = H[hk] || [];
        let r = t0.apply(I, arguments);
        if (!Array.isArray(v) || v.length < 2) return r;
        const look = Math.min(3, v.length - 1);
        for (let k = 0; k < 30 && h.slice(-look).includes(idx(lang, key, r)); k++) r = t0.apply(I, arguments);
        h.push(idx(lang, key, r)); if (h.length > 3) h.shift();
        return r;
      };
    });
    await page.evaluate(() => {
      const w = PB.debug.world, say = PB.Voice.say.bind(PB.Voice), I = PB.I18N, t1 = I.t;
      window.__lines = []; window.__ev = []; let cur = null, tcalls = [];
      // the event main.js is handling now: drainEvents hands main a proxy that marks each event as main reads it
      const drain = w.drainEvents.bind(w);
      w.drainEvents = () => { const a = drain(); return new Proxy(a, { get(o, k) { const v = o[k]; if (typeof k === 'string' && /^\d+$/.test(k) && v) cur = v; return v; } }); };
      const emit = w._emit.bind(w);
      w._emit = e => { e.__t = w.time; window.__ev.push({ type: e.type, t: +w.time.toFixed(2), id: e.id, n: e.count ? e.count.n : null, stars: e.stars, round: e.round, level: e.level }); return emit(e); };
      I.t = function (lang, key, params, rng) { const r = t1.apply(I, arguments); tcalls.push({ key: String(key), text: String(r) }); return r; };
      PB.Voice.say = (text, o) => {
        const tx = String(text), keys = {};
        for (const c of tcalls) if (c.text && tx.indexOf(c.text) >= 0) keys[c.key] = c.text;   // the last wording per key that made it into the line
        tcalls = [];
        window.__lines.push({ t: +w.time.toFixed(2), text: tx, interrupt: !!(o && o.interrupt), priority: !!(o && o.priority), cause: cur ? cur.type : '', causeDt: cur ? +(w.time - cur.__t).toFixed(2) : 0, keys });
        return say(text, o);
      };
      PB.debug.startGame();
    });
    let ok = true;
    try { await page.waitForFunction(() => PB.debug.mode === 'done', null, { timeout: 600000 / Math.min(SPEED, 8) * 4, polling: 500 }); } catch (e) { ok = false; }
    await page.waitForTimeout(300);
    const r = await page.evaluate(lang => {
      const I = PB.I18N, esc = x => x.replace(/[.*+?^$()|[\]\\]/g, '\\$&'), pats = [];
      for (const key of I.keys(lang)) { const v = I.raw(lang, key); if (!Array.isArray(v) || v.length < 2) continue;
        v.forEach((tpl, j) => { const lit = tpl.replace(/\{[^}]+\}/g, '').length; if (lit < 3) return;
          try { pats.push({ key, j, n: v.length, lit, re: new RegExp('^' + esc(tpl).replace(/\\\{[^}]+\\\}|\{[^}]+\}/g, '.{0,60}?') + '$') }); } catch (e) {} }); }
      return { lines: window.__lines, ev: window.__ev, time: PB.debug.world.time, mode: PB.debug.mode, pats: pats.map(p => ({ key: p.key, j: p.j, n: p.n, lit: p.lit, src: p.re.source })),
        countWords: [1, 2, 3].map(i => String(I.t(lang, 'count.' + i)).replace(/[!.]/g, '').trim()) };
    }, lang);
    const pats = r.pats.map(p => Object.assign(p, { re: new RegExp(p.src) }));
    const wordingOf = (key, text) => { const m = pats.filter(p => p.key === key && p.re.test(text)).sort((a, b) => b.lit - a.lit)[0]; return m ? m : null; };
    const bad = [], pol = [];
    // text sanity
    for (const l of r.lines) {
      if (/undefined|null|NaN|\{|\}|\[object|^\s*$/.test(l.text)) bad.push('broken: ' + l.text);
      if (lang === 'vi' && EN_WORDS.test(l.text.replace(/\bPudi\b/g, ''))) bad.push('EN in VI: ' + l.text);
      if (lang === 'vi' && !VI_MARKS.test(l.text) && !/^[\d\s+−=!.?,-]+$/.test(l.text) && !/^(Hai|Ba|Tám|Mười)!$/.test(l.text.trim())) bad.push('VI without diacritics: ' + l.text);
      if (lang === 'en' && VI_MARKS.test(l.text)) bad.push('VI in EN: ' + l.text);
      if (NO_INTERRUPT.includes(l.cause) && l.interrupt) pol.push('interrupt by ' + l.cause + ': ' + l.text);
      if (NO_LINE.includes(l.cause) && !Object.keys(l.keys || {}).some(kk => /^surprise\./.test(kk))) pol.push('line on ' + l.cause + ': ' + l.text);   // a deferred surprise line (sayWhenFree) may flush on any event
    }
    // rounds complete
    const n = t => r.ev.filter(e => e.type === t).length;
    const rounds = { round: n('round'), roundDone: n('roundDone'), drumsOut: n('drumsOut'), levelDone: n('levelDone'), sessionDone: n('sessionDone') };
    // praise spacing (game time; the 1.2 s guard is wall time = SPEED × 1.2 s of game time here)
    const pr = r.lines.filter(l => l.cause === 'roundDone' && (l.keys.great || l.keys.praise));
    let minPraiseGap = 1e9; for (let i = 1; i < pr.length; i++) minPraiseGap = Math.min(minPraiseGap, pr[i].t - pr[i - 1].t);
    // count runs for chip cookies
    const cw = r.countWords.map(x => x.toLowerCase());
    let chipRights = 0, chipRuns = 0; const chipMiss = [];
    for (const e of r.ev) if (e.type === 'right' && e.n >= 2) {
      chipRights++;
      const l = r.lines.find(q => q.t >= e.t - 0.01 && q.t <= e.t + 0.2 && q.cause === 'right');
      const want = cw.slice(0, Math.min(3, e.n)).join(', ');
      if (l && l.text.toLowerCase().startsWith(want)) chipRuns++; else if (chipMiss.length < 4) chipMiss.push((l ? l.text : '(no line)') + ' — want ' + want);
    }
    // wording repeats (same i18n key, one of its last min(3, n − 1) wordings) — keys recorded through I18N.t
    const hist = {}, reps = {}; let classified = 0;
    for (const l of r.lines) for (const key of Object.keys(l.keys || {})) {
      const wd = wordingOf(key, l.keys[key]); if (!wd) continue; classified++;
      const h = hist[key] = hist[key] || [], look = Math.min(3, wd.n - 1), o = reps[key] = reps[key] || { n: 0, of: 0, ex: [] };
      o.of++; if (look > 0 && h.slice(-look).includes(wd.j)) { o.n++; if (o.ex.length < 2) o.ex.push(l.keys[key]); }
      h.push(wd.j);
    }
    const repSummary = Object.fromEntries(Object.entries(reps).filter(([, o]) => o.n).map(([kk, o]) => [kk, `${o.n}/${o.of} e.g. ${o.ex.join(' | ')}`]));
    const peekTaps = n('peekTap'), peekLines = r.lines.filter(l => l.cause === 'peekTap').length, leaps = n('leap'), leapLines = r.lines.filter(l => l.cause === 'leap').length;
    const rec = { age, lang, vp: vp.name, variant: VARIANT, ok, wall: Math.round((Date.now() - t0) / 1000), gameMin: +(r.time / 60).toFixed(2), errors: errors.slice(0, 4), rounds,
      roundsOk: rounds.round === rounds.roundDone && rounds.roundDone === rounds.drumsOut && rounds.sessionDone === 1,
      lines: r.lines.length, perMin: +(r.lines.length / (r.time / 60)).toFixed(1), classified, bad: [...new Set(bad)].slice(0, 6), policy: [...new Set(pol)].slice(0, 6),
      praise: pr.length, minPraiseGap: +minPraiseGap.toFixed(2), chip: `${chipRuns}/${chipRights}`, chipMiss,
      peekTap: `${peekLines}/${peekTaps}`, leap: `${leapLines}/${leaps}`, repeats: repSummary, all: r.lines };
    out.push(rec);
    const brief = Object.assign({}, rec); delete brief.all;
    console.log(JSON.stringify(brief));
    await ctx.close();
  }
  await browser.close(); srv.close();
  fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, 'out', 'voicelog' + (VARIANT ? '_' + VARIANT : '') + '.json'), JSON.stringify(out, null, 1));
  const fails = out.filter(o => !o.ok || o.errors.length || !o.roundsOk || o.bad.length || o.policy.length);
  console.log(`\n${out.length} runs, ${fails.length} with a problem` + (fails.length ? ': ' + fails.map(o => `${o.age}/${o.lang}/${o.vp}`).join(', ') : ''));
  process.exit(fails.length ? 1 : 0);
})();
