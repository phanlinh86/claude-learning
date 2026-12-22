// Bibo's City Rocket — headless SPEECH model for the playtest sims (report-only; never edits game code).
//   const VS = require('./voice_sim'); const vs = VS.create(world, { lang, latency, perChar, liftoffStaleMs });
//   each frame: … w.update(dt); for (const e of w.drainEvents()) vs.onEvent(e); await vs.advance(w.time);
// Loads the REAL game/js/i18n.js + game/js/voice.js into a fresh vm context per session with a FAKE clock (setTimeout / Date /
// performance on the world's clock) and a FAKE speechSynthesis whose utterances last len(text) × perChar × (0.9 / rate) s after
// an onstart latency (iOS: 100–300 ms). main.js's speech policy (speakPrompt / speakGuarded / speakRight / the event → line table,
// VOICE §3) is PORTED below line by line (main.js needs the DOM); keep it in step with game/js/main.js.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const JS = path.join(__dirname, '..', '..', 'game', 'js');
const SRC = {};
function src(f) { return SRC[f] || (SRC[f] = new vm.Script(fs.readFileSync(path.join(JS, f), 'utf8'), { filename: f })); }
// VOICE_PATCH=<file.json> {"voice.js": [["old", "new"]], "main": {...}}: an in-memory experiment on voice.js only
function patchedVoice() {
  const pf = process.env.VOICE_PATCH;
  if (!pf) return src('voice.js');
  if (SRC._pv) return SRC._pv;
  let s = fs.readFileSync(path.join(JS, 'voice.js'), 'utf8');
  for (const [a, b] of (JSON.parse(fs.readFileSync(pf, 'utf8'))['voice.js'] || [])) {
    if (s.split(a).length !== 2) throw new Error('VOICE_PATCH: not found once: ' + a.slice(0, 60));
    s = s.replace(a, () => b);
  }
  return (SRC._pv = new vm.Script(s, { filename: 'voice.js' }));
}

class Clock {
  constructor() { this.ms = 0; this.q = []; this.id = 1; }
  setTimeout(fn, ms) { const id = this.id++; this.q.push({ id, at: this.ms + Math.max(0, +ms || 0), fn }); return id; }
  setInterval(fn, ms) { const id = this.id++; this.q.push({ id, at: this.ms + Math.max(1, +ms || 1), fn, every: Math.max(1, +ms || 1) }); return id; }
  clear(id) { const i = this.q.findIndex(t => t.id === id); if (i >= 0) this.q.splice(i, 1); }
  next(to) { let b = null; for (const t of this.q) if (t.at <= to && (!b || t.at < b.at || (t.at === b.at && t.id < b.id))) b = t; return b; }
}
const tick = () => new Promise(r => setImmediate(r));   // drains every microtask (promise chains of voice.js / the main port)

const VOICES = [{ name: 'Samantha', lang: 'en-US', localService: true }, { name: 'Linh', lang: 'vi-VN', localService: true }];

function create(world, o) {
  o = Object.assign({ lang: 'en', latency: 0.15, perChar: { en: 0.07, vi: 0.08 }, name: '', ios: true }, o || {});
  const clock = new Clock();
  const lines = [];   // every line the port asked for: {tag, text, t0, start, end, reason, kind}
  // ---- fake speechSynthesis
  const synth = { speaking: false, paused: false, pending: false, cur: null, waiting: [],
    getVoices: () => VOICES, addEventListener() {}, pause() {}, resume() {},
    speak(u) { if (synth.cur) { synth.waiting.push(u); return; } start(u); },
    cancel() {
      const c = synth.cur; synth.cur = null; synth.speaking = false;
      const w = synth.waiting; synth.waiting = [];
      for (const u of [c].concat(w)) if (u) { if (u._t1) clock.clear(u._t1); if (u._t2) clock.clear(u._t2); clock.setTimeout(() => u.onerror && u.onerror({ error: 'interrupted' }), 0); }
    } };
  const dur = u => String(u.text || '').trim().length * (o.perChar[/^vi/.test(u.lang) ? 'vi' : 'en']) * (0.9 / (u.rate || 0.9));
  function start(u) {
    synth.cur = u; synth.speaking = true;
    const blank = !String(u.text || '').trim();
    u._t1 = clock.setTimeout(() => {
      if (synth.cur !== u) return;
      if (u.onstart) u.onstart();
      u._t2 = clock.setTimeout(() => {
        if (synth.cur !== u) return;
        synth.cur = null; synth.speaking = false;
        if (u.onend) u.onend();
        if (synth.waiting.length) start(synth.waiting.shift());
      }, dur(u) * 1000);
    }, blank ? 0 : o.latency * 1000);
  }
  class Utt { constructor(t) { this.text = t; this.lang = 'en-US'; this.rate = 1; this.pitch = 1; this.volume = 1; } }
  const ctx = { console, Math, JSON, Promise, String, Array, Object, Number, RegExp, Error, isFinite, parseFloat,
    setTimeout: (f, ms) => clock.setTimeout(f, ms), clearTimeout: id => clock.clear(id),
    setInterval: (f, ms) => clock.setInterval(f, ms), clearInterval: id => clock.clear(id),
    Date: { now: () => clock.ms }, performance: { now: () => clock.ms },
    speechSynthesis: synth, SpeechSynthesisUtterance: Utt,
    navigator: { userAgent: o.ios ? 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1' : 'node', platform: o.ios ? 'iPad' : 'node', maxTouchPoints: 5 },
    location: { search: '' } };
  ctx.window = ctx;
  vm.createContext(ctx);
  src('i18n.js').runInContext(ctx);
  patchedVoice().runInContext(ctx);
  const V = ctx.BC.Voice, I18N = ctx.BC.I18N;
  V.init({ lang: o.lang, enabled: true, speed: 1 });
  V.unlock();
  const lang = o.lang, now = () => clock.ms, exp = o.exp || {};

  // ---- tracking
  function track(tag, text, p, kind) {
    const L = { tag: tag || null, text, t0: now(), start: -1, end: -1, reason: '', kind: kind || '', qlen: V.queuedTags().length + (V.isSpeaking() ? 1 : 0) - 1, flight: world.flight, lvl: world.level, rnd: world.round };
    lines.push(L);
    if (p && p.then) p.then(r => { L.end = now(); L.reason = r.reason; });
    return L;
  }
  V.onStart = d => {
    for (const L of lines) if (L.start < 0 && !L.reason && L.text === d) { L.start = now(); break; }
    onVoiceStart(d);
  };

  // ======================== PORT of game/js/main.js (voice part) ========================
  let lastSpoken = '';
  const T1 = (key, p) => I18N.t(lang, key, Object.assign({ child: o.name || '' }, p || {}));
  const T = (key, p) => { let r = T1(key, p); for (let k = 0; k < 3 && r && r === lastSpoken; k++) r = T1(key, p); return r; };
  function speak(text, opt) {
    if (!text) return null;
    lastSpoken = text;
    const p = V.say(text, opt || {});
    track((opt || {}).tag || null, text, p, 'say');
    return p;
  }
  const speaking = () => V.isSpeaking();
  let promptUntil = 0, lastWrongSay = -1e9, idleSaid = 0, lastPraise = -1e9, lastTapSay = -1e9;
  let riseSaid = -1, wipeN = 0, dockSaidRound = -1, finaleSaid = -1, hintBySay = false;
  let pendingPrompt = null, promptStart = 0, promptSpeaking = null, lineUntil = 0, rightStartAt = -1e9, lastRightTxt = '';
  const guarded = [];
  const lineMs = txt => 600 + 95 * (txt || '').length;
  let countUntil = 0, promptQueued = false;
  function speakPrompt(txt, opt) {
    pendingPrompt = txt || null; promptStart = now(); promptSpeaking = null;
    promptUntil = now() + 6000 + lineMs(txt);
    const p = speak(txt, Object.assign({ priority: true, prompt: true, tag: 'prompt' }, opt || {}));
    if (p && p.then) p.then(() => {
      promptQueued = false;
      if (pendingPrompt === txt || promptSpeaking === txt) { pendingPrompt = null; promptSpeaking = null; promptUntil = Math.min(promptUntil, now() + 150); }
    }, () => { promptQueued = false; });
  }
  function onVoiceStart(display) {
    const n = now();
    if (pendingPrompt && display === pendingPrompt) { promptStart = n; promptSpeaking = display; promptUntil = n + 30000; pendingPrompt = null; promptQueued = false; }
    for (let i = 0; i < guarded.length; i++) {
      const g = guarded[i];
      if (g.display !== display) continue;
      guarded.splice(i, 1);
      if (g.kind === 'count') countUntil = Math.max(countUntil, n + lineMs(display) + g.extra);
      else lineUntil = Math.max(lineUntil, n + lineMs(display) + g.extra);
      break;
    }
    if (display === lastRightTxt) rightStartAt = n;
  }
  const canInterrupt = () => { const n = now(); return n > promptUntil && n > countUntil && n > lineUntil && guarded.length === 0; };
  function speakGuarded(txt, kind, extra, opt) {
    if (!txt) return;
    const g = { display: txt, kind, extra: extra || 0 };
    guarded.push(g);
    const p = speak(txt, opt);
    const drop = () => { const i = guarded.indexOf(g); if (i >= 0) guarded.splice(i, 1); };
    if (p && p.then) p.then(drop, drop); else drop();
  }
  const speakCount = (txt, extraMs) => speakGuarded(txt, 'count', extraMs, { priority: true, tag: 'count' });
  const speakWrong = txt => speakGuarded(txt, 'line', 0, { priority: true, tag: 'wrong', interrupt: canInterrupt() });
  function speakRight(txt) {
    if (!txt) return;
    lastRightTxt = txt;
    const cutOk = canInterrupt() && now() - rightStartAt > 1500;
    if (!cutOk) V.dropTagged('right');
    speak(txt, { interrupt: cutOk, tag: 'right' });
  }
  let lastPromptText = '', lastAsk = null, lastPromptPlain = '', lastRight = null;
  function currentPrompt() { if (lastPromptText) return lastPromptText; const p = world.prompt ? world.prompt() : null; return p ? askText(p) : ''; }
  const isleOf = id => world.isleById(id);
  function ev2(e) {
    const c = world.cur, m = isleOf(e.id), A = lastAsk || {};
    const ob = Object.assign({ topic: world.topic, promptKey: c ? c.promptKey : A.promptKey, params: c ? c.params : A.params,
      rule: c ? c.rule : A.rule, mode: c ? c.mode : A.mode, flight: world.flight, launch: world.flight, row: world.flight }, e, { thing: e.thing || (m && m.thing) || undefined });
    if (ob.mode === 'countSeq' && ob.need == null && e.type === 'wrong') ob.need = (e.want && e.want.count) || (ob.flight != null ? ob.flight + 1 : undefined);
    return ob;
  }
  function line(fn, e, fallbackKey) { try { const t = I18N[fn](lang, e); if (t) return t; } catch (err) { /* fall back */ } return fallbackKey ? T(fallbackKey) : ''; }
  function askText(e) { try { return I18N.ask(lang, e.promptKey, Object.assign({ child: o.name || '' }, e.params || {}), { first: !!e.first }); } catch (err) { return T(e.promptKey, e.params || {}); } }
  const quiet = () => !speaking() && canInterrupt();
  const isCountSel = () => !!(world.cur && world.cur.mode === 'countSel');
  function repeatPrompt(force) {
    if ((!world.interactive && !force) || !lastAsk || world.phase !== 'play') return;
    const cp = currentPrompt(); promptUntil = 0; speakPrompt(cp, { interrupt: true });
  }
  function askAgain(force) {
    if ((!world.interactive && !force) || !lastAsk || world.phase !== 'play') return;
    if (speaking() && lastSpoken === lastPromptText) return;
    if (guarded.some(g => g.kind === 'count')) return;
    if (V.currentTag() === 'liftoff') return;
    if (!canInterrupt()) {
      if (pendingPrompt || promptQueued) return;
      if (now() - promptStart < 3000) return;
      promptQueued = true;
      speakPrompt(currentPrompt(), { priority: true });
      return;
    }
    const since = now() - promptStart;
    const stuck = pendingPrompt && since > 6000;
    if (since > 3000 && (!pendingPrompt || stuck)) repeatPrompt(force);
  }
  const rnd = Math.random;
  function onEvent(e) {
    const dropTagged = tags => V.dropTagged(tags);
    switch (e.type) {
      case 'level': {
        const wi = (e.weather != null ? e.weather : e.level) % 4;
        speak(T('ui.chapter', { n: e.level + 1 }) + '. ' + T('topic.' + e.topic), { interrupt: true, tag: 'flavour' });
        speak(T('weather.' + wi), { tag: 'flavour' });
        break;
      }
      case 'round': idleSaid = 0; lastAsk = null; lastPromptText = ''; lastPromptPlain = ''; lastRight = null; break;
      case 'rise':
        if (e.flight === 0 && e.i === 0 && world.round === 0 && riseSaid !== world.level && quiet() && rnd() < 0.4) { riseSaid = world.level; speak(T('rise'), { tag: 'flavour' }); }
        break;
      case 'ask': {
        lastAsk = e; idleSaid = 0; hintBySay = false; promptQueued = false;
        dropTagged(['flavour', 'right', 'lantern']);
        const txt = askText(Object.assign({}, e, { first: !!e.first }));
        lastPromptText = txt;
        lastPromptPlain = e.first ? '' : txt;
        const flav = V.currentTag() === 'flavour';
        speakPrompt(txt, { priority: true, interrupt: !!flav });
        break;
      }
      case 'next': {
        idleSaid = 0; hintBySay = false;
        dropTagged(['lantern', 'flavour']);
        const txt = line('sayNext', ev2(e), 'next.any');
        lastPromptText = txt; lastPromptPlain = txt; if (!lastAsk) lastAsk = e;
        speakPrompt(txt, { priority: true });
        break;
      }
      case 'right': {   // fix round 2: only bookkeeping — the countdown at `aim`, the name line at `dock`
        const txt = line('sayRight', ev2(e), 'praise');
        lastRight = { text: txt, said: false };
        const curTag = V.currentTag();
        if (curTag === 'wrong' || curTag === 'hint') { lineUntil = 0; guarded.length = 0; }
        if (pendingPrompt || curTag === 'prompt') { dropTagged('prompt'); pendingPrompt = null; promptSpeaking = null; promptQueued = false; promptUntil = 0; }
        dropTagged(['right', 'idle', 'flavour', 'poke', 'tap', 'surprise']);
        void exp;
        break;
      }
      case 'aim': {
        const txt = I18N.sayLiftoff(lang);
        lastSpoken = txt;
        const p = V.sayLiftoff({ lang, text: txt, cut: ['prompt', 'wrong', 'hint'] });
        track('liftoff', txt, p, 'liftoff');
        break;
      }
      case 'dock':
        if (lastRight && !lastRight.said && !isCountSel()) { lastRight.said = true; speakRight(lastRight.text); }
        else if (!lastRight && dockSaidRound !== world.round + world.level * 10 && !isCountSel() && quiet() && rnd() < 0.3) { dockSaidRound = world.round + world.level * 10; speak(T('dock'), { tag: 'dock' }); }
        break;
      case 'count': {
        if (e.camp || e.finale) break;
        if (e.i === 1) {
          const n = e.n || ((isleOf(e.id) || {}).thing || {}).n || 1;
          const t = I18N.sayCountUp(lang, n, 'carrots');
          dropTagged(['right']); speakCount(t, 400);
        }
        break;
      }
      case 'garland': {
        const follows = world.phase === 'rise' || world.phase === 'play' || (world.cur && world.flight < world.cur.k && world.phase !== 'finale' && world.phase !== 'collect');
        const finaleNext = world.phase === 'collect' || world.phase === 'finale';
        if (!isCountSel() && !pendingPrompt && !follows && !finaleNext && now() - lastPraise > 1200) {
          lastPraise = now();
          const t = line('sayLantern', ev2(e), 'lantern.any');
          dropTagged('right');
          speak(t, { tag: 'lantern' });
        }
        break;
      }
      case 'finale': {
        const n = e.n || e.lanterns || (world.garland || []).length;
        const first = finaleSaid !== world.level;
        finaleSaid = world.level;
        const t = first ? I18N.sayFinale(lang, n) : I18N.sayCountUp(lang, n, 'lanterns');
        dropTagged(['lantern', 'dock', 'flavour']);
        speakCount(t, 200);
        break;
      }
      case 'loop':
        if (world.round === 0 && quiet() && rnd() < 0.6) speak(T('loop'), { tag: 'flavour' });
        break;
      case 'wipe': {
        wipeN++;
        const first = world.level === 0 && wipeN === 1;
        if ((first || rnd() < 0.25) && quiet()) speak(T('wipe'), { tag: 'wipe' });
        break;
      }
      case 'wrong': {
        const n = now();
        if (n - lastWrongSay > 1500) {
          lastWrongSay = n;
          const ee = ev2(e);
          const wt = e.hint ? line('sayWrongHint', ee, 'hint') : line('sayWrong', ee, 'hint');
          if (e.hint) hintBySay = true;
          dropTagged(['wrong', 'right']);
          speakWrong(wt);
        }
        break;
      }
      case 'hint':
        if (!e.idle && !hintBySay) speak(T('hint'), { priority: true, tag: 'hint' });
        hintBySay = false;
        break;
      case 'idle':
        if (++idleSaid <= 4) {
          if (!lastPromptPlain && lastAsk && lastAsk.type === 'ask' && lastAsk.first && lastPromptText) lastPromptPlain = askText(Object.assign({}, lastAsk, { first: false }));
          speak(T('idle') + ' ' + (lastPromptPlain || currentPrompt()), { tag: 'idle' });
        }
        break;
      case 'pokeBibo': {
        const open = !e.busy && !!e.promptKey && world.state === 'round' && world.phase === 'play' && world.flight < (world.cur ? world.cur.k : 0);
        if (!open || !lastAsk) { if (quiet() && now() - lastTapSay > 2000) { lastTapSay = now(); speak(T('poke'), { tag: 'poke' }); } break; }
        askAgain(true);
        break;
      }
      case 'pigeon': case 'squirrel': case 'snowflakes':
        if (canInterrupt() && !speaking()) speak(T('surprise.' + e.type), { tag: 'surprise' });
        break;
      case 'pigeonTap': case 'squirrelTap': case 'snowflakesTap': {
        const k = e.type.replace('Tap', ''), n = now();
        if (n - lastTapSay > 2000 && quiet()) { lastTapSay = n; speak(T(k + '.tap'), { tag: 'tap' }); }
        break;
      }
      case 'talk': { const tk = e.talk || world.talk; if (tk) speakPrompt(T('talk.intro') + ' ' + T(tk.promptKey, tk.params || {}), { priority: true }); break; }
      case 'talkAsk': { const tk = e.talk || world.talk; if (tk && e.n <= 3) speak(T(tk.promptKey, tk.params || {}), { priority: true, interrupt: true }); break; }
      case 'talkResult': speak(e.correct ? T('talk.right') : T('talk.right'), { interrupt: true }); break;
      case 'levelDone': speak(T('great')); break;
      case 'sessionDone': speak(T('party'), { interrupt: true }); speak(T('session.done', { stars: e.stars || 0 })); break;
    }
  }
  // ======================== end of the port ========================

  async function advance(tSec) {
    const to = tSec * 1000;
    for (;;) {
      const b = clock.next(to);
      if (!b) break;
      clock.ms = b.at;
      if (b.every) b.at += b.every; else clock.q.splice(clock.q.indexOf(b), 1);
      try { b.fn(); } catch (err) { /* like a browser: a throwing timer never stops the clock */ }
      await tick();
    }
    clock.ms = Math.max(clock.ms, to);
    await tick();
  }
  return { V, I18N, clock, lines, onEvent, advance, synth, busy: () => V.isSpeaking(), queueLen: () => V.queuedTags().length };
}

module.exports = { create };
