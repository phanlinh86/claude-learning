/* KG main (Mika's Garden Rocket) — boots the game, sizes the canvas for any phone / tablet shape, runs the loop and turns world
 * events (little rooftop isles rise up behind the shops of a busy city street, the child taps the isle Mika asks for, the tin rocket aims —
 * "Three, two, one, go!" — lifts off, banks along a smooth curve and settles onto the isle, the other isles sink, the thing
 * flies into a leaf lantern on the treehouse vine and the isle shrinks to a glowing stepping stone; after the last flight the
 * trail lights up stop by stop while the lanterns are counted, Mika loops-the-loop home and the snowflakes burst; stars fly to
 * the HUD, big leaves wipe the round; a robin / possum / snowflakes drop by) into voice, sound, effects and UI, following the
 * event → line table in docs/VOICE.md §3 and the event list in docs/MECHANICS.md §6 (prompts protected, count lines never
 * cut, the countdown through Voice.sayLiftoff at `aim` and the name line at `dock`, the bubble showing the line really spoken,
 * praise rate-limited, decorative lines rare and droppable). Touches reach the
 * world only through KG.Input (two numbers in logical px; HUD / speech bubble / menus never reach the canvas). */
(function (KG) {
  'use strict';
  const $ = id => document.getElementById(id);
  const Q = new URLSearchParams(location.search);
  const qn = (k, d) => (Q.has(k) && !isNaN(+Q.get(k)) ? +Q.get(k) : d);
  const FLAGS = {
    speed: Math.max(0.1, qn('speed', 1)), bot: Q.get('bot') === '1', autostart: Q.get('autostart') === '1',
    autorestart: Q.get('autorestart') === '1', seed: Q.has('seed') ? qn('seed', 1) : null, mute: Q.get('mute') === '1',
    debug: Q.get('debug') === '1', age: Q.has('age') ? qn('age', 4) : null, lang: Q.get('lang'), level: Q.has('level') ? qn('level', 0) : null,
    novoice: Q.get('novoice') === '1', botSkill: qn('skill', 0.8)
  };
  let lastSpoken = '';
  const T1 = (key, p) => (KG.I18N ? KG.I18N.t(curLang(), key, Object.assign({ child: S.name || '' }, p || {})) : key);
  // never the same wording twice in a row: re-roll a variant that repeats the line just spoken
  const T = (key, p) => { let r = T1(key, p); for (let k = 0; k < 3 && r && r === lastSpoken; k++) r = T1(key, p); return r; };

  /* ---------- settings (URL flags never saved: they live in session-only overrides) ---------- */
  const DEF = { age: 4, lang: (navigator.language || 'en').toLowerCase().startsWith('vi') ? 'vi' : 'en', name: '', sfx: true, music: true, voice: true, mic: true, volume: 1 };
  let S = Object.assign({}, DEF);
  let langOverride = FLAGS.lang === 'vi' || FLAGS.lang === 'en' ? FLAGS.lang : null;
  const curLang = () => langOverride || S.lang;
  // ?age= is session-only and normalised like the world (round, clamp 3–7) so the title shows the age really played
  let ageOverride = FLAGS.age ? Math.max(3, Math.min(7, Math.round(FLAGS.age))) : null;
  const curAge = () => ageOverride || S.age;
  const saveSettings = () => KG.Storage.setJSON('settings', S);
  const progress = { totalStars: 0, sessions: 0 };

  let world, weather, render, bot = null, inputCancel = null;
  let mode = 'loading';            // loading | title | play | paused | talk | done
  let speed = FLAGS.speed, autoRestart = FLAGS.autorestart;
  let view = { W: 960, H: 720, s: 1, left: 0, top: 0, ins: { top: 0, right: 0, bottom: 0, left: 0 } };
  const stats = { sessions: 0, rounds: 0, correct: 0, wrong: 0, squish: 0, soft: 0, hints: 0, assists: 0, counts: 0, rises: 0,
    aims: 0, launches: 0, docks: 0, sinks: 0, stones: 0, lanterns: 0, finales: 0, loops: 0, homeLands: 0, fireworks: 0, wipes: 0,
    talks: 0, talkRight: 0, surprises: 0, robinTaps: 0, possumTaps: 0, snowflakesTaps: 0, pokes: 0, frames: 0, slowFrames: 0 };
  const eventLog = [];             // the last 300 world events (type + id), for the e2e tests
  let promptUntil = 0, lastWrongSay = -1e9, idleSaid = 0, shownStars = 0, lastPraise = -1e9, lastTapSay = -1e9;
  let sessionLanterns = [], riseSaid = -1, wipeN = 0, dockSaidRound = -1, finaleSaid = -1;
  let inputBlockUntil = 0;         // canvas presses right after Resume / Play / Play again are ignored (a double tap falls through)
  let lastRight = null;            // the right answer's name line {text, said}: said at `dock` (re-said when a pause cut it)
  let lastPromptPlain = '';        // the current question without the chapter's first-ask opener (idle nudges)
  const bubbleOnStart = [];        // lines whose text the bubble shows only when they really START (the countdown, the name line)
  let roundMissed = false, hintBySay = false;
  const blockInput = () => { inputBlockUntil = performance.now() + 250; };

  /* ---------- sizing ---------- */
  function readInsets() {
    const cs = getComputedStyle($('safeProbe'));
    return { top: parseFloat(cs.paddingTop) || 0, right: parseFloat(cs.paddingRight) || 0, bottom: parseFloat(cs.paddingBottom) || 0, left: parseFloat(cs.paddingLeft) || 0 };
  }
  function computeView() {
    const vw = window.innerWidth, vh = window.innerHeight, ar = vw / vh;
    let W, H;
    if (ar >= 1) { H = 720; W = Math.max(960, Math.min(1600, Math.round(720 * ar))); }
    else { W = 720; H = Math.max(960, Math.min(1600, Math.round(720 / ar))); }
    const s = Math.min(vw / W, vh / H);
    const cssW = W * s, cssH = H * s, left = (vw - cssW) / 2, top = (vh - cssH) / 2;
    const sa = readInsets();
    const ins = {
      top: Math.max(0, sa.top - top) / s, bottom: Math.max(0, sa.bottom - top) / s,
      left: Math.max(0, sa.left - left) / s, right: Math.max(0, sa.right - left) / s
    };
    return { W, H, s, left, top, cssW, cssH, ins };
  }
  let quality = 1;
  function maxPixels() { return (('ontouchstart' in window) || navigator.maxTouchPoints > 0) ? 3.2e6 : 2.2e6; }
  function renderScale() {
    const dpr = window.devicePixelRatio || 1;
    let rs = view.s * dpr * quality;
    const px = view.W * rs * view.H * rs, cap = maxPixels();
    if (px > cap) rs *= Math.sqrt(cap / px);
    return Math.max(0.5, rs);
  }
  function measureHud() {   // the real DOM HUD in logical px (the speech bubble is placed BY the world, so it is not a keep-out here)
    const box = (r, pad) => ({ x: (r.left - view.left) / view.s - pad, y: 0, w: r.width / view.s + 2 * pad, h: (r.bottom - view.top) / view.s + pad });
    const h = $('hud').getBoundingClientRect();
    return [h.width > 0 ? box(h, 8) : { x: view.W - view.ins.right - 330, y: 0, w: 330, h: view.ins.top + 100 }];
  }
  function applySize() {
    const prev = view;
    view = computeView();
    // rotation mid-gesture: the finger's old logical point is meaningless now → the gesture ends (skill pitfall)
    if (world && (prev.W !== view.W || prev.H !== view.H)) { if (inputCancel && inputCancel.cancel) inputCancel.cancel(); if (world.cancelDrag) world.cancelDrag(); }
    const rs = renderScale();
    const c = $('game');
    c.style.width = view.cssW + 'px'; c.style.height = view.cssH + 'px';
    c.style.left = view.left + 'px'; c.style.top = view.top + 'px';
    render.resize(view.W, view.H, rs);
    world.hudKeep = measureHud();                   // the real HUD (CSS px) may reach lower than the logical keep-out
    world.setViewport(view.W, view.H, view.ins);    // treehouse + sky re-laid; isles / stones glide to their new homes, the rocket follows
    weather.resize(view.W, view.H, world.layout);
    placeBubble();
    updateHudStarTarget();
    if (mode === 'done') requestAnimationFrame(measureDonePanel);
    requestAnimationFrame(measureTitle);
  }
  /** the DOM title (logo, tagline, ▶, star line, language / gear row) in logical px: the title's isles keep clear of it */
  function measureTitle() {
    const out = [];
    for (const sel of ['.logo', '#tagline', '#btnPlay', '.title-info', '.title-top .lang-switch', '#btnParents']) {
      const el = document.querySelector(sel), r = el && el.getBoundingClientRect();
      if (r && r.width > 0) out.push({ x: (r.left - view.left) / view.s - 12, y: (r.top - view.top) / view.s - 12, w: r.width / view.s + 24, h: r.height / view.s + 24 });
    }
    render.titleKeep = out.map(k => ({ x: Math.round(k.x), y: Math.round(k.y), w: Math.round(k.w), h: Math.round(k.h) }));
  }
  /** the celebration panel in logical px (render keeps the golden stones and the lantern garland clear of it) */
  function measureDonePanel() {
    const p = document.querySelector('#scrDone .done-panel');
    const r = p && mode === 'done' ? p.getBoundingClientRect() : null;
    const R = v => Math.round(v);   // whole px: a re-measure with the same box keeps the scene (render keys on it)
    render.donePanel = r && r.height ? { x: R((r.left - view.left) / view.s), y: R((r.top - view.top) / view.s), w: R(r.width / view.s), h: R(r.height / view.s) } : null;
  }
  function placeBubble() {
    const B = world.layout && world.layout.bubble;
    if (!B) return;
    const r = { x: view.left + B.x * view.s, y: view.top + B.y * view.s, w: B.w * view.s, h: B.h * view.s };
    KG.UI.placeBubble(r);
  }
  function updateHudStarTarget() {
    const p = KG.UI.hudStarPoint();
    if (p.x || p.y) render.hudStar = { x: (p.x - view.left) / view.s, y: (p.y - view.top) / view.s };
  }
  let resizeT = 0;
  function onResize() { clearTimeout(resizeT); resizeT = setTimeout(applySize, 120); }

  /* ---------- voice ---------- */
  const voiceOn = () => S.voice && !FLAGS.novoice && speed <= 1.01 && !FLAGS.mute;
  function speak(text, opt) {
    if (!text) return null;
    lastSpoken = text;
    return KG.Voice ? KG.Voice.say(text, opt || {}) : null;
  }
  const speaking = () => !!(KG.Voice && KG.Voice.isSpeaking && KG.Voice.isSpeaking());
  function applyAudio() {
    const vol = S.volume == null ? 1 : S.volume;
    KG.Audio.setOptions({ sfx: S.sfx, music: S.music, muted: FLAGS.mute, volume: vol });
    if (KG.Voice) { KG.Voice.setLang(curLang()); KG.Voice.setEnabled(voiceOn()); if (KG.Voice.setVolume) KG.Voice.setVolume(vol); if (KG.Voice.setSpeed) KG.Voice.setSpeed(speed); }
    const vl = $('volLevel'); if (vl) vl.textContent = Math.round(vol * 100) + '%';
    const vs = $('optVolume'); if (vs && document.activeElement !== vs) vs.value = Math.round(vol * 100);
  }
  // the question is the most important line: praise / hint lines must not cut it off.
  // Fix round 1 (QA P2-1/2/3, playtest P1): every guard starts when its line really STARTS (Voice.onStart), the prompt's guard
  // holds until the prompt really ENDS (its promise), and a guarded line still waiting in the queue blocks interrupts too.
  let pendingPrompt = null, promptStart = 0, promptSpeaking = null, lineUntil = 0, rightStartAt = -1e9, lastRightTxt = '';
  const guarded = [];   // queued lines whose guard starts with them: {display, kind 'count'|'line', extra}
  const lineMs = txt => 600 + 95 * (txt || '').length;   // voice.js's estimate at rate 0.9 (only a fallback now)
  function speakPrompt(txt, opt) {
    pendingPrompt = txt || null; promptStart = performance.now(); promptSpeaking = null;
    promptUntil = performance.now() + 6000 + lineMs(txt);   // until it starts (if it never does, 6 s + its length)
    const p = speak(txt, Object.assign({ priority: true, prompt: true, tag: 'prompt' }, opt || {}));
    // the prompt ended (spoken, cut or dropped): lift its guard right away — a Mika tap may repeat it now
    if (p && p.then) p.then(() => {
      promptQueued = false;
      if (pendingPrompt === txt || promptSpeaking === txt) { pendingPrompt = null; promptSpeaking = null; promptUntil = Math.min(promptUntil, performance.now() + 150); }
    }, () => { promptQueued = false; });
    if (!voiceOn()) { pendingPrompt = null; promptQueued = false; promptUntil = performance.now() + lineMs(txt); }
  }
  function onVoiceStart(display) {
    const now = performance.now();
    if (pendingPrompt && display === pendingPrompt) { promptStart = now; promptSpeaking = display; promptUntil = now + 30000; pendingPrompt = null; promptQueued = false; }
    for (let i = 0; i < guarded.length; i++) {
      const g = guarded[i];
      if (g.display !== display) continue;
      guarded.splice(i, 1);
      if (g.kind === 'count') countUntil = Math.max(countUntil, now + lineMs(display) + g.extra);
      else lineUntil = Math.max(lineUntil, now + lineMs(display) + g.extra);
      break;
    }
    if (display === lastRightTxt) rightStartAt = now;
    // fix round 2 (QA P3-1, playtest R4): the bubble shows the line Mika is really saying — never a line still waiting or dropped
    const bi = bubbleOnStart.indexOf(display);
    if (bi >= 0) { bubbleOnStart.splice(0, bi + 1); if (mode === 'play' || mode === 'talk') KG.UI.say(display); }
  }
  /** show `txt` in the bubble when its speech starts (at once when the voice is off) */
  function sayInBubbleOnStart(txt) {
    if (!txt) return;
    if (!voiceOn()) { KG.UI.say(txt); return; }
    bubbleOnStart.push(txt); if (bubbleOnStart.length > 4) bubbleOnStart.shift();
  }
  // count lines (the countSel run, the finale count) have their own guard: a repeated question never lowers it (VOICE §1.1 rule 2)
  let countUntil = 0, promptQueued = false;
  const canInterrupt = () => { const n = performance.now(); return n > promptUntil && n > countUntil && n > lineUntil && guarded.length === 0; };
  /** a line whose guard starts when it starts (count numbers, the wrong / teaching line) */
  function speakGuarded(txt, kind, extra, opt) {
    if (!txt) return;
    const g = { display: txt, kind, extra: extra || 0 };
    if (!voiceOn()) {   // log only: the estimate from now
      const until = performance.now() + lineMs(txt) + g.extra;
      if (kind === 'count') countUntil = Math.max(countUntil, until); else lineUntil = Math.max(lineUntil, until);
      speak(txt, opt);
      return;
    }
    guarded.push(g);
    const p = speak(txt, opt);
    const drop = () => { const i = guarded.indexOf(g); if (i >= 0) guarded.splice(i, 1); };
    if (p && p.then) p.then(drop, drop); else drop();
  }
  /** a count line: priority, never interrupting, never interrupted */
  const speakCount = (txt, extraMs) => speakGuarded(txt, 'count', extraMs, { priority: true, tag: 'count' });
  /** the wrong line carries the goal ("… find a red one!"): priority, protected from its start; it cuts only an unprotected line */
  const speakWrong = txt => speakGuarded(txt, 'line', 0, { priority: true, tag: 'wrong', interrupt: canInterrupt() });
  /** a right line: never cuts a protected line, nor a right line that started < 1.5 s ago (it waits; only the newest waits) */
  function speakRight(txt) {
    if (!txt) return;
    lastRightTxt = txt;
    const cutOk = canInterrupt() && performance.now() - rightStartAt > 1500;
    if (!cutOk && KG.Voice && KG.Voice.dropTagged) KG.Voice.dropTagged('right');
    speak(txt, { interrupt: cutOk, tag: 'right' });
  }

  /* ---------- game flow ---------- */
  function startGame() {
    KG.Audio.unlock();
    world.setAge(curAge()); world.setLang(curLang());
    world.lastTopics = KG.Storage.getJSON('lastTopics', null);   // chapters rotate between sessions
    world.newSession({ lastTopics: world.lastTopics });
    if (world.levels) KG.Storage.setJSON('lastTopics', world.levels);
    if (FLAGS.level != null) world.startLevel(Math.max(0, Math.min(3, FLAGS.level | 0)));
    countUntil = 0; promptUntil = 0; promptQueued = false; lineUntil = 0; guarded.length = 0; pendingPrompt = null; promptSpeaking = null;
    shownStars = 0; KG.UI.setStars(0); lastAsk = null; lastPromptText = ''; lastPromptPlain = ''; bubbleOnStart.length = 0; sessionLanterns = []; lastRight = null; riseSaid = -1; wipeN = 0; finaleSaid = -1;
    blockInput();
    render.clearGallery();
    if (weather.setParty) weather.setParty(false);
    mode = 'play';
    $('stage').classList.remove('talking');
    KG.UI.only(); KG.UI.show('hud'); KG.UI.say('');
    KG.Audio.setMood(world.weather || 0); KG.Audio.startMusic(); KG.Audio.setFanfare(false);
    applyAudio();
    stats.sessions++;
    requestAnimationFrame(() => { updateHudStarTarget(); applySize(); });
  }
  function goTitle() {
    mode = 'title';
    $('stage').classList.remove('talking');
    if (KG.Voice) KG.Voice.stop();
    if (inputCancel && inputCancel.cancel) inputCancel.cancel();
    if (world.cancelDrag) world.cancelDrag();
    KG.Audio.stopMusic(); KG.Audio.setFanfare(false);
    KG.UI.only('scrTitle'); KG.UI.show('hud', false); KG.UI.say('');
    KG.UI.setTitleInfo(progress.totalStars, curAge(), curLang());
    weather.setWeather(0, {}); if (weather.setParty) weather.setParty(false);
    requestAnimationFrame(measureTitle);
  }
  function pause() {
    if (mode !== 'play' && mode !== 'talk') return;
    mode = 'paused';
    countUntil = 0; promptQueued = false; lineUntil = 0; guarded.length = 0; bubbleOnStart.length = 0;   // Voice.stop below ends every line
    if (inputCancel && inputCancel.cancel) inputCancel.cancel();
    if (world.cancelDrag) world.cancelDrag();
    if (KG.Voice) { KG.Voice.stop(); if (KG.Voice.stopListening) KG.Voice.stopListening(); }
    KG.Audio.stopMusic();
    KG.UI.only('scrPause');
  }
  function resume() {
    if (mode !== 'paused') return;
    mode = world.state === 'talk' ? 'talk' : 'play';
    blockInput();
    idleSaid = 0;   // a returning child gets the nudges again before the next auto-pause
    if (world.resetNudges) world.resetNudges();
    KG.UI.only(mode === 'talk' ? 'scrTalk' : undefined);
    KG.Audio.startMusic();
    // say the question again so a returning child knows what to do (VOICE §3: pause → resume)
    if (mode === 'talk' && world.talk && !world.talkAnswered) speak(T(world.talk.promptKey, world.talk.params || {}), { priority: true });
    else if (world.state === 'intro') speak(T('ui.chapter', { n: world.level + 1 }) + '. ' + T('topic.' + world.topic), { priority: true });
    else if (world.interactive) setTimeout(repeatPrompt, 300);
    // the name line belongs to the docked thing: a pause during the collect cut it → say it again
    else if (world.state === 'round' && lastRight && lastRight.said && world.phase === 'collect' && !isCountSel()) { KG.UI.say(lastRight.text); speak(lastRight.text, { priority: true, tag: 'right' }); }
  }

  let lastPromptText = '', lastAsk = null;
  function currentPrompt() {   // prompts have several wordings: repeat the one Mika said, word for word
    if (lastPromptText) return lastPromptText;
    const p = world.prompt ? world.prompt() : null;
    return p ? askText(p) : '';
  }
  function handleEvents() {
    const evs = world.drainEvents();
    for (const e of evs) {
      eventLog.push({ type: e.type, id: e.id, t: world.time });
      if (eventLog.length > 300) eventLog.shift();
      if (bot && bot.onEvent) bot.onEvent(e);
      onEvent(e);
    }
  }
  const isleOf = id => (world.isleById ? world.isleById(id) : null);
  /** the event + what main knows (VOICE §1): the chapter topic, the round's prompt key / params / rule / mode, the isle's thing,
   *  the flight (countSeq: the needed number is flight + 1 — the world's rule.value is k) */
  function ev2(e) {
    const c = world.cur, m = isleOf(e.id), A = lastAsk || {};
    const o = Object.assign({ topic: world.topic, promptKey: c ? c.promptKey : A.promptKey, params: c ? c.params : A.params,
      rule: c ? c.rule : A.rule, mode: c ? c.mode : A.mode, flight: world.flight, launch: world.flight, row: world.flight }, e, { thing: e.thing || (m && m.thing) || undefined });
    if (o.mode === 'countSeq' && o.need == null && e.type === 'wrong') o.need = (e.want && e.want.count) || (o.flight != null ? o.flight + 1 : undefined);
    return o;
  }
  function line(fn, e, fallbackKey) {
    const I = KG.I18N;
    if (I && typeof I[fn] === 'function') { try { const t = I[fn](curLang(), e); if (t) return t; } catch (err) { /* fall back */ } }
    return fallbackKey ? T(fallbackKey) : '';
  }
  function mikaMood(m, t) { if (world.mika && world.interactive) { world.mika.mood = m; world.mika.moodT = t; } }
  function askText(e) {
    const I = KG.I18N;
    if (I && I.ask) { try { return I.ask(curLang(), e.promptKey, Object.assign({ child: S.name || '' }, e.params || {}), { first: !!e.first }); } catch (err) { /* fall back */ } }
    return T(e.promptKey, e.params || {});
  }
  function flyStars(n, x, y) {
    for (let i = 0; i < n; i++) {
      render.burst('star', x + (i - (n - 1) / 2) * 60, y, { delay: 0.1 + i * 0.2, onDone: () => { shownStars++; KG.UI.setStars(shownStars, true); KG.Audio.play('star', { i }); } });
    }
  }
  const quiet = () => !speaking() && canInterrupt();
  const isCountSel = () => !!(world.cur && world.cur.mode === 'countSel');

  function onEvent(e) {
    const dropTagged = tags => { if (KG.Voice && KG.Voice.dropTagged) KG.Voice.dropTagged(tags); };
    switch (e.type) {
      case 'level': {
        const wi = (e.weather != null ? e.weather : e.level) % 4;
        weather.setWeather(wi, {});
        KG.Audio.setMood(wi); KG.Audio.play('chapter');
        KG.UI.setDots(world.roundsPerLevel || 4, 0);
        speak(T('ui.chapter', { n: e.level + 1 }) + '. ' + T('topic.' + e.topic), { interrupt: true, tag: 'flavour' });
        speak(T('weather.' + wi), { tag: 'flavour' });   // queued after the chapter name ("Hello spring in the city!"); dropped by the ask
        KG.UI.say('');   // the chapter banner shows the topic
        render.prewarm(world.layout, wi);
        break;
      }
      case 'round': {
        KG.UI.fadeBubble(false); KG.Audio.setFanfare(false);
        stats.rounds++; idleSaid = 0; lastAsk = null; lastPromptText = ''; lastPromptPlain = ''; lastRight = null; roundMissed = false;
        KG.UI.setDots(world.roundsPerLevel || 4, e.round % (world.roundsPerLevel || 4));
        KG.UI.say(T('rise'));   // shown, not spoken: the question follows in a moment
        weather.resize(view.W, view.H, world.layout);
        render.prewarmRound(world);
        break;
      }
      case 'rise':
        stats.rises++; KG.Audio.play('rise', { i: e.i || 0 });
        if (weather.burst && e.cx != null) weather.burst(e.cx, e.cy, { kind: 'leaves', n: 6 });
        // rarely: "Look, floating islands!" — once per chapter, on the first isle of round 0, only when nothing speaks
        if (e.flight === 0 && e.i === 0 && world.round === 0 && riseSaid !== world.level && quiet() && Math.random() < 0.4) { riseSaid = world.level; speak(T('rise'), { tag: 'flavour' }); }
        break;
      case 'ask': {
        lastAsk = e; idleSaid = 0; KG.UI.fadeBubble(false); hintBySay = false; promptQueued = false;
        dropTagged(['flavour', 'right', 'lantern']);   // the question goes first
        const txt = askText(Object.assign({}, e, { first: !!e.first }));
        lastPromptText = txt;
        lastPromptPlain = e.first ? '' : txt;   // a first ask: the idle nudge builds the plain wording when it is needed (no opener)
        // the chapter / weather line may still be talking: the question cuts it — never a right / wrong / count line
        const flav = KG.Voice && KG.Voice.currentTag && KG.Voice.currentTag() === 'flavour';
        KG.UI.say(txt); speakPrompt(txt, { priority: true, interrupt: !!flav });
        break;
      }
      case 'next': {   // the reminder before flight j ≥ 1: it is the question for that flight (protected like a prompt)
        idleSaid = 0; KG.UI.fadeBubble(false); hintBySay = false;
        dropTagged(['lantern', 'flavour']);
        const txt = line('sayNext', ev2(e), 'next.any');
        lastPromptText = txt; lastPromptPlain = txt; if (!lastAsk) lastAsk = e;
        KG.UI.say(txt); speakPrompt(txt, { priority: true });
        break;
      }
      case 'right': {
        stats.correct++;
        const th = e.thing || {};
        KG.Audio.play('right');
        render.burst('sparkles', e.x, e.y - (world.layout ? world.layout.itemH * 0.5 : 40), { n: 12, color: th.color });
        if (e.mode === 'countSeq' || (world.cur && world.cur.mode === 'countSeq')) render.burst('count', e.x, e.y - (world.layout ? world.layout.itemH * 1.25 : 110), { n: e.count || (e.flight + 1) });
        // fix round 2 (QA P2-1/P2-2, playtest R1–R5): Mika says ONLY the countdown at `aim` (same frame); the name line
        // ("A red kite!") waits for the `dock`, when the thing is right there beside the rocket (VOICE §2.1)
        const txt = line('sayRight', ev2(e), 'praise');
        lastRight = { text: txt, said: false };
        // a wrong / hint line still speaking is moot now
        const curTag = KG.Voice && KG.Voice.currentTag ? KG.Voice.currentTag() : null;
        if (curTag === 'wrong' || curTag === 'hint') { lineUntil = 0; guarded.length = 0; }
        // R2: the child answered the question — one still waiting is dropped, one still being spoken loses its guard (the countdown
        // may cut it at `aim`)
        if (pendingPrompt || curTag === 'prompt') { dropTagged('prompt'); pendingPrompt = null; promptSpeaking = null; promptQueued = false; promptUntil = 0; }
        dropTagged(['right', 'idle', 'flavour', 'poke', 'tap', 'surprise']);
        break;
      }
      case 'aim': {   // the engine sputters; ONE countdown line through Voice.sayLiftoff (VOICE §2.1)
        stats.aims++;
        KG.Audio.play('aim');
        const txt = KG.I18N && KG.I18N.sayLiftoff ? KG.I18N.sayLiftoff(curLang()) : 'Three, two, one, go!';
        // the question was just answered: the countdown may cut it (and a moot wrong / hint line) — never a count line
        if (KG.Voice && KG.Voice.sayLiftoff) { lastSpoken = txt; KG.Voice.sayLiftoff({ lang: curLang(), text: txt, cut: ['prompt', 'wrong', 'hint'] }); }
        else speak(txt, { priority: true, tag: 'liftoff' });
        sayInBubbleOnStart(txt);
        break;
      }
      case 'launch':
        stats.launches++;
        KG.Audio.play('launch');
        break;
      case 'dock':
        stats.docks++; KG.Audio.play('dock');
        if (world.layout) render.burst('ring', e.x, e.y, { size: 70, rgb: '255,246,214' });
        // the name line, now that the thing is right there (in countSel the count line names it: "… Six strawberries!")
        if (lastRight && !lastRight.said && !isCountSel()) { lastRight.said = true; speakRight(lastRight.text); sayInBubbleOnStart(lastRight.text); }
        else if (!lastRight && dockSaidRound !== world.round + world.level * 10 && !isCountSel() && quiet() && Math.random() < 0.3) { dockSaidRound = world.round + world.level * 10; speak(T('dock'), { tag: 'dock' }); }
        break;
      case 'sink': stats.sinks++; KG.Audio.play('sink'); break;
      case 'stone': stats.stones++; KG.Audio.play('stone'); break;
      case 'count': {
        stats.counts++;
        KG.Audio.play('pip', { i: e.i });
        // the numeral disc (r 0.63·52) beside its lantern, on the inner side — never covering it (visual P2-3)
        if (e.camp || e.finale) { const lw = (world.layout && world.layout.lanternW) || 48, sd = (e.x > view.W / 2 ? -1 : 1) * (0.5 * lw + 0.63 * 52 + 12); render.burst('count', e.x + sd, e.y, { n: e.i, size: 52, disc: true }); break; }
        // the collect count of a countSel sign: ONE count line ("One, two, three, four! Four strawberries!") on the first pip
        render.burst('count', e.x, e.y - (world.layout ? world.layout.itemH * 1.15 : 100), { n: e.i });
        if (e.i === 1) {
          const n = e.n || ((isleOf(e.id) || {}).thing || {}).n || 1;
          const t = KG.I18N.sayCountUp ? KG.I18N.sayCountUp(curLang(), n, 'strawberries') : T('praise');
          dropTagged(['right']); speakCount(t, 400); KG.UI.say(t);
        }
        break;
      }
      case 'homeBadge': KG.Audio.play('badge'); break;
      case 'garland': {
        stats.lanterns++;
        if (e.thing) sessionLanterns.push(e.thing);
        KG.Audio.play('lantern', { i: e.slot || 0 });
        render.burst('sparkles', e.x, e.y, { n: 8, color: e.thing && e.thing.color });
        // the flight's praise — skipped in countSel (the count run was the praise), when a question is already waiting, while
        // another flight of the round follows (its isles rise, its `next` reminder is due) and when the finale follows (the last
        // flight's lantern arrives in `collect`: the finale count says it — QA P3-3)
        const follows = world.phase === 'rise' || world.phase === 'play' || (world.cur && world.flight < world.cur.k && world.phase !== 'finale' && world.phase !== 'collect');
        const finaleNext = world.phase === 'collect' || world.phase === 'finale';
        if (!isCountSel() && !pendingPrompt && !follows && !finaleNext && performance.now() - lastPraise > 1200) {
          lastPraise = performance.now();
          const t = line('sayLantern', ev2(e), 'lantern.any');
          dropTagged('right');
          speak(t, { tag: 'lantern' }); KG.UI.say(t);
        }
        break;
      }
      case 'finale': {
        stats.finales++;
        KG.Audio.setFanfare(true); setTimeout(() => KG.Audio.setFanfare(false), 2600 / Math.max(1, speed));
        const n = e.n || e.lanterns || (world.garland || []).length;
        // ONE count line for the whole finale; a chapter's first finale opens with "Look at our path!"
        const first = finaleSaid !== world.level;
        finaleSaid = world.level;
        const t = first && KG.I18N.sayFinale ? KG.I18N.sayFinale(curLang(), n) : (KG.I18N.sayCountUp ? KG.I18N.sayCountUp(curLang(), n, 'lanterns') : T('finale'));
        dropTagged(['lantern', 'dock', 'flavour']);
        speakCount(t, 200); KG.UI.say(t);
        break;
      }
      case 'finaleLift': KG.Audio.play('lift'); break;
      case 'loop':
        stats.loops++; KG.Audio.play('loop');
        if (world.round === 0 && quiet() && Math.random() < 0.6) speak(T('loop'), { tag: 'flavour' });
        break;
      case 'homeLand': stats.homeLands++; KG.Audio.play('homeLand'); break;
      case 'fireworks':
        stats.fireworks++; KG.Audio.play('fireworks');
        if (weather.burst) weather.burst(e.x, e.y, { kind: 'snowflakes', n: e.n || 40 });
        break;
      case 'roundDone': {
        KG.UI.setDots(world.roundsPerLevel || 4, ((e.round != null ? e.round : world.round) % (world.roundsPerLevel || 4)) + 1);
        flyStars(e.stars || 1, e.x, e.y);   // the round's stars fly from above Mika's head to the HUD
        break;   // no line: the finale count was the praise
      }
      case 'wipe': {
        stats.wipes++; wipeN++;
        KG.Audio.play('wipe');
        if (weather.wipeParticles) weather.wipeParticles(e.dir || { x: 1, y: 0 });
        KG.UI.fadeBubble(true);
        // rarely: chapter 1 round 0 names the sweep; later ≤ 1 in 4 rounds; only when nothing speaks
        const first = world.level === 0 && wipeN === 1;
        if ((first || Math.random() < 0.25) && quiet()) speak(T('wipe'), { tag: 'wipe' });
        break;
      }
      case 'wrong': {
        stats.wrong++;
        KG.Audio.play('wrong');
        roundMissed = true;
        const now = performance.now();
        if (now - lastWrongSay > 1500) {
          lastWrongSay = now;
          const ee = ev2(e);
          // the miss that brings the hint: ONE short line that also points at the shiny isle
          const wt = e.hint ? line('sayWrongHint', ee, 'hint') : line('sayWrong', ee, 'hint');
          if (e.hint) hintBySay = true;
          dropTagged(['wrong', 'right']);
          speakWrong(wt); KG.UI.say(wt);
        }
        break;
      }
      case 'squish': stats.squish++; KG.Audio.play('squish'); break;
      case 'soft': stats.soft++; KG.Audio.play('soft'); break;
      case 'hint': {
        stats.hints++;
        KG.Audio.play('hint');
        // the pointer line was already said with the miss; else (no-progress presses) a priority line
        if (!e.idle && !hintBySay) speak(T('hint'), { priority: true, tag: 'hint' });
        hintBySay = false;
        break;
      }
      case 'assistArmed': KG.Audio.play('hint'); break;
      case 'assist': stats.assists++; break;
      case 'idle':
        if (++idleSaid <= 4) {   // no first-ask opener ("Let's fly!") again (QA P3-5)
          if (!lastPromptPlain && lastAsk && lastAsk.type === 'ask' && lastAsk.first && lastPromptText) lastPromptPlain = askText(Object.assign({}, lastAsk, { first: false }));
          speak(T('idle') + ' ' + (lastPromptPlain || currentPrompt()), { tag: 'idle' });
        }
        else if (idleSaid >= 5 && !bot) pause();   // ≈ 2 min without a touch: nobody is playing — pause
        break;
      case 'pokeMika': {
        stats.pokes++;
        KG.Audio.play('giggle');
        // only a question that can still be answered is repeated; otherwise Mika just giggles — never over another line
        const open = !e.busy && !!e.promptKey && world.state === 'round' && world.phase === 'play' && world.flight < (world.cur ? world.cur.k : 0);
        if (!open || !lastAsk) { if (quiet() && performance.now() - lastTapSay > 2000) { lastTapSay = performance.now(); speak(T('poke'), { tag: 'poke' }); } break; }
        askAgain(true);
        break;
      }
      case 'robin': case 'possum': case 'snowflakes': {
        stats.surprises++;
        KG.Audio.play(e.type === 'robin' ? 'robin' : e.type === 'possum' ? 'whoop' : 'twinkle');
        if (canInterrupt() && !speaking()) speak(T('surprise.' + e.type), { tag: 'surprise' });   // never over a protected prompt
        break;
      }
      case 'robinTap': case 'possumTap': case 'snowflakesTap': {
        const k = e.type.replace('Tap', '');
        stats[k + 'Taps']++;
        KG.Audio.play(k === 'robin' ? 'robin' : k === 'possum' ? 'whoop' : 'twinkle');
        render.burst('sparkles', e.x, e.y, { n: 8 });
        const now = performance.now();
        if (now - lastTapSay > 2000 && quiet()) { lastTapSay = now; speak(T(k + '.tap'), { tag: 'tap' }); }
        break;
      }
      case 'talk': KG.UI.fadeBubble(false); KG.UI.say(''); KG.Audio.setFanfare(false); KG.UI.setDots(world.roundsPerLevel || 4, world.roundsPerLevel || 4); openTalk(e.talk || world.talk); break;
      case 'talkAsk': {   // no answer yet: ask again, and from the 2nd re-ask glow the right answer
        const tk = e.talk || world.talk;
        if (tk && e.n <= 3) speak(T(tk.promptKey, tk.params || {}), { priority: true, interrupt: true });
        if (tk && (e.n >= 2 || e.glowAnswer)) KG.UI.glowTalk(tk.answerId || tk.answer);
        break;
      }
      case 'talkResult': {
        stats.talks++; if (e.correct) stats.talkRight++;
        KG.UI.markTalk(e.choiceId, e.answerId);
        const tk = world.talk, ans = (tk && tk.choices.find(c => c.id === e.answerId)) || {};
        const kind = () => (KG.I18N.talkWrong ? KG.I18N.talkWrong(curLang(), ans.thing || ans, tk) : T('talk.wrong.any'));
        if (e.auto) { speak(kind(), { interrupt: true }); break; }
        if (e.correct) {
          KG.Audio.play('talkRight');
          render.burst('star', view.W / 2, view.H / 2, { onDone: () => { shownStars++; KG.UI.setStars(shownStars, true); KG.Audio.play('star'); } });
          speak(T('talk.right'), { interrupt: true });
        } else {
          KG.Audio.play('gentle');
          speak(kind(), { interrupt: true });
        }
        break;
      }
      case 'levelDone':
        KG.Audio.play('level'); KG.UI.say('');
        if (mode === 'talk') { mode = 'play'; KG.UI.only(); }
        $('stage').classList.remove('talking');
        speak(T('great'));
        break;
      case 'sessionDone': {
        KG.Audio.play('party'); KG.Audio.setFanfare(false);
        if (weather.setParty) weather.setParty(true);
        render.setGallery(sessionLanterns.slice());
        render.burst('confetti', 0, 0);
        progress.totalStars += e.stars || 0; progress.sessions++;
        KG.Storage.setJSON('progress', progress);
        shownStars = e.stars || shownStars; KG.UI.setStars(shownStars);
        $('doneStars').textContent = e.stars || 0;
        $('doneTitle').textContent = T('session.done', { stars: e.stars || 0 });
        speak(T('party'), { interrupt: true });
        speak(T('session.done', { stars: e.stars || 0 }));
        mode = 'done';
        KG.UI.only('scrDone'); KG.UI.show('hud', false); KG.UI.say('');
        requestAnimationFrame(measureDonePanel);
        // the panel pops in (CSS animation, the fonts settle): measure again once it stands still, so the golden stones and the
        // garland keep clear of its real box
        [350, 900].forEach(ms => setTimeout(() => { if (mode === 'done') measureDonePanel(); }, ms));
        if (autoRestart) setTimeout(() => { if (mode === 'done') startGame(); }, 1500 / speed);
        break;
      }
    }
  }

  /* ---------- Talk time ---------- */
  function openTalk(talk) {
    if (!talk) return;
    $('stage').classList.add('talking');
    mode = 'talk';
    if (inputCancel && inputCancel.cancel) inputCancel.cancel();
    if (world.cancelDrag) world.cancelDrag();
    const canMic = S.mic && KG.Voice && KG.Voice.canListen && KG.Voice.canListen() && !FLAGS.bot;
    KG.UI.openTalk(talk, curLang(), id => { KG.Audio.play('click'); world.talkAnswer(id); }, canMic, curAge());
    const q = T(talk.promptKey, talk.params || {});
    speakPrompt(T('talk.intro') + ' ' + q, { priority: true });   // queued after the round's praise, not cutting it off
  }
  function listen() {
    const talk = world.talk;
    if (!talk || world.state !== 'talk' || !KG.Voice || !KG.Voice.canListen()) return;
    if (KG.Voice.stop) KG.Voice.stop();
    KG.Audio.play('listen');
    KG.UI.setListening(true, T('ui.listening'));
    const choices = talk.choices.map(c => ({ id: c.id, words: KG.I18N.choiceWords ? KG.I18N.choiceWords(curLang(), c.thing || c) : [] }));
    KG.Voice.listen({ lang: curLang(), choices, timeoutMs: 6000 }).then(res => {
      KG.UI.setListening(false, T('ui.tapOrSay'));
      if (world.state !== 'talk') return;
      if (res && res.id != null) world.talkAnswer(res.id);
      else if (res && res.reason === 'not-allowed') { $('btnMic').classList.add('hidden'); speak(T('ui.micDenied')); }
      else speak(T('ui.tapOrSay'));
    }).catch(() => KG.UI.setListening(false, T('ui.tapOrSay')));
  }

  /* ---------- loop ---------- */
  let last = 0, slowAcc = 0, pendingResize = false;
  function frame(ts) {
    requestAnimationFrame(frame);
    if (document.hidden) { last = ts; return; }
    let dt = last ? (ts - last) / 1000 : 0.016;
    last = ts;
    const raw = dt;
    // a backing-store resize clears the canvas: do it before drawing, never between draw and present
    if (pendingResize) { pendingResize = false; render.resize(view.W, view.H, renderScale()); }
    dt = Math.min(dt, 0.1);
    stats.frames++;
    if (mode === 'play' || mode === 'talk' || mode === 'done') {
      let left = dt * speed;
      while (left > 1e-6) {
        const st = Math.min(left, 1 / 30);
        if (bot && (mode === 'play' || mode === 'talk')) bot.step(st);
        world.update(st);
        handleEvents();
        left -= st;
      }
    }
    bubbleOverArt();
    weather.update(dt * Math.min(speed, 4), {});
    const sp = speaking();
    KG.Audio.duck(sp);
    if (weather && weather.ambient) KG.Audio.rain = weather.ambient.rain || 0;   // garden showers → soft rain patter (DESIGN §00)
    if (KG.Audio.tick) KG.Audio.tick(dt);
    render.draw(world, weather, { dt: dt * Math.min(speed, 4), lang: curLang(), title: mode === 'title' || mode === 'loading', speaking: sp, done: mode === 'done', debug: FLAGS.debug });
    adapt(raw);
  }
  /** safety net: the DOM speech bubble (and the HUD pills) step back whenever the rocket is under them — flying, and also docked
   *  on a high isle or parked through the finale (fix round 2, visual P2-2) */
  let bubbleUnder = false, bubbleSoft = false;
  const FLYING = { aim: 1, fly: 1, brake: 1, loop: 1, home: 1 };
  function bubbleOverArt() {
    let on = false, hu = false, soft = false;
    const r = world.rocket, L = world.layout;
    if (mode === 'play' && L && (world.state === 'round' || world.state === 'roundDone') && r && world.rocketBox) {
      const b = world.rocketBox();
      const B = L.bubble;
      if (B) {
        const bb = $('bubble').offsetHeight ? Math.min(B.h, $('bubble').offsetHeight / view.s) : B.h;   // the bubble's real (shrunk) height
        const ov = b.y < B.y + bb && b.x + b.w + 10 > B.x && b.x - 10 < B.x + B.w;
        // flying under it: the bubble steps far back; parked / docked under it (a high stone, the finale): only a little — the
        // question on it stays readable while Mika's cap shows through
        on = ov && !!FLYING[r.state]; soft = ov && !on;
      }
      const Hd = (world.hudKeep && world.hudKeep[0]) || L.hud;
      if (Hd) hu = b.y < Hd.y + Hd.h + 10 && b.x + b.w + 10 > Hd.x && b.x - 10 < Hd.x + Hd.w;
    }
    if (on !== bubbleUnder) { bubbleUnder = on; KG.UI.bubbleUnder(on); }
    if (soft !== bubbleSoft) { bubbleSoft = soft; $('bubble').classList.toggle('under-soft', soft); }
    if (hu !== hudUnder) { hudUnder = hu; $('hud').classList.toggle('under', hu); }
  }
  let hudUnder = false;
  let fastAcc = 0;
  function adapt(raw) {  // adaptive quality: step the render scale down when frames stay slow, back up after 10 s of fast ones
    if (raw > 0.5) return;
    if (raw > 0.022) { slowAcc += raw; stats.slowFrames++; fastAcc = 0; } else { slowAcc = Math.max(0, slowAcc - raw * 0.5); fastAcc += raw; }
    // only the backing store changes: World.setViewport would cancel the child's gesture
    if (slowAcc > 1.5 && quality > 0.6) { quality *= 0.85; render.quality = Math.max(0.5, quality); slowAcc = 0; fastAcc = 0; pendingResize = true; }
    else if (fastAcc > 10 && quality < 1) { quality = Math.min(1, quality / 0.85); render.quality = quality; fastAcc = 0; pendingResize = true; }
  }

  /* ---------- input ---------- */
  function toLogical(cx, cy) { return { x: (cx - view.left) / view.s, y: (cy - view.top) / view.s }; }
  function repeatPrompt(force) {
    // only while the question can still be answered (never during the flight / the finale: that would cut a count)
    if ((!world.interactive && !force) || !lastAsk || world.phase !== 'play') return;
    KG.Audio.play('click');
    mikaMood('talk', 1.0);
    const cp = currentPrompt(); promptUntil = 0; KG.UI.say(cp); speakPrompt(cp, { interrupt: true });
  }
  /** a Mika / speech-bubble tap while the question can be answered (VOICE §3 rule 4): never cut a protected prompt, wrong,
   *  count or lift-off line — queue the question ONCE to follow it; never restart the question while Mika is still saying it */
  function askAgain(force) {
    if ((!world.interactive && !force) || !lastAsk || world.phase !== 'play') return;
    if (speaking() && lastSpoken === lastPromptText) return;
    if (guarded.some(g => g.kind === 'count')) return;   // count numbers still to come: never queue the question behind them
    if (KG.Voice && KG.Voice.currentTag && KG.Voice.currentTag() === 'liftoff') return;
    if (!canInterrupt()) {
      if (pendingPrompt || promptQueued) return;   // the question is still to come
      const now = performance.now();
      if (now - promptStart < 3000) return;
      promptQueued = true; mikaMood('talk', 1.0);
      const cp = currentPrompt(); KG.UI.say(cp); speakPrompt(cp, { priority: true });
      return;
    }
    const since = performance.now() - promptStart;
    const stuck = pendingPrompt && since > 6000;   // the prompt never started (no voice / dropped): don't wait forever
    if (since > 3000 && (!pendingPrompt || stuck)) repeatPrompt(force);
  }
  function bubbleTap() { askAgain(); }

  function bindUI() {
    KG.Input.kidProof();
    KG.UI.guardScreenClicks();   // a finger held on the canvas never clicks a screen that opens under it
    // Input passes two NUMBERS in logical px (never a point object) — VOICE §5; one active finger (no rapidTaps in this game)
    inputCancel = KG.Input.attach($('game'), {
      toLogical,
      down: (x, y) => { if (mode === 'play' && !bot && performance.now() >= inputBlockUntil) world.pointerDown(x, y); },   // judged at once
      move: (x, y) => { if (mode === 'play' && !bot) world.pointerMove(x, y); },
      up: (x, y) => { if (mode === 'play' && !bot) world.pointerUp(x, y); },
      cancel: () => { if (world.cancelDrag) world.cancelDrag(); }
    });
    const unlock = () => { KG.Audio.unlock(); if (KG.Voice) KG.Voice.unlock(); };
    ['touchend', 'click', 'keydown'].forEach(ev => document.addEventListener(ev, unlock, { capture: true, passive: true }));

    $('btnPlay').addEventListener('click', () => { KG.Audio.play('click'); startGame(); });
    $('bubble').addEventListener('click', bubbleTap);
    $('btnPause').addEventListener('click', () => { KG.Audio.play('click'); pause(); });
    $('btnResume').addEventListener('click', () => { KG.Audio.play('click'); resume(); });
    $('btnHome').addEventListener('click', () => { KG.Audio.play('click'); goTitle(); });
    $('btnAgain').addEventListener('click', () => { KG.Audio.play('click'); startGame(); });
    $('btnDoneHome').addEventListener('click', () => { KG.Audio.play('click'); goTitle(); });
    $('btnMic').addEventListener('click', listen);
    // volume: settings slider + big − / + in the pause menu
    $('optVolume').addEventListener('input', () => { S.volume = +$('optVolume').value / 100; saveSettings(); applyAudio(); });
    $('optVolume').addEventListener('change', () => KG.Audio.play('dock'));
    const vstep = d => { S.volume = Math.max(0, Math.min(1, Math.round(((S.volume == null ? 1 : S.volume) + d) * 20) / 20)); saveSettings(); applyAudio(); KG.Audio.play('dock'); };
    $('btnVolDown').addEventListener('click', () => vstep(-0.1));
    $('btnVolUp').addEventListener('click', () => vstep(0.1));
    document.querySelectorAll('[data-lang]').forEach(b => b.addEventListener('click', () => {
      S.lang = b.dataset.lang; langOverride = null; saveSettings(); KG.UI.applyLang(curLang()); applyAudio(); KG.UI.setTitleInfo(progress.totalStars, curAge(), curLang());
      updateVoiceInfo();
      KG.Audio.play('click');
      if (mode === 'title') speak(T('ui.welcome'), { interrupt: true });
      requestAnimationFrame(measureTitle);
    }));
    // parent gate: hold the gear for 2 s
    const gear = $('btnParents');
    KG.Input.holdButton(gear, 2000, () => { gear.style.setProperty('--p', 0); openSettings(); },
      p => { gear.style.setProperty('--p', p); gear.classList.toggle('holding', p > 0); });
    gear.addEventListener('click', () => { gear.classList.add('tip'); setTimeout(() => gear.classList.remove('tip'), 1600); });
    KG.UI.bindSettings(S, k => {
      saveSettings();
      if (k === 'sfx' || k === 'music' || k === 'voice') applyAudio();
      if (k === 'age') { ageOverride = null; KG.UI.setTitleInfo(progress.totalStars, curAge(), curLang()); }
      if (k === 'name' && KG.I18N.setChild) KG.I18N.setChild(S.name);
    }, curAge);
    $('btnSettingsDone').addEventListener('click', () => { KG.Audio.play('click'); KG.UI.only('scrTitle'); KG.UI.setTitleInfo(progress.totalStars, curAge(), curLang()); });

    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', () => setTimeout(applySize, 250));
    if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { if (inputCancel && inputCancel.cancel) inputCancel.cancel(); if (world.cancelDrag) world.cancelDrag(); pause(); KG.Audio.suspend(); if (KG.Voice) KG.Voice.stop(); }
      else KG.Audio.resume();
    });
    window.addEventListener('blur', () => { if (world && world.cancelDrag) world.cancelDrag(); });
  }
  function openSettings() {
    KG.Audio.play('click');
    KG.UI.refreshSettings();
    updateVoiceInfo();
    KG.UI.only('scrSettings');
  }
  function updateVoiceInfo() {
    if (!KG.Voice) return;
    const has = KG.Voice.hasVoice ? KG.Voice.hasVoice(curLang()) : false;
    const nm = KG.Voice.voiceName ? KG.Voice.voiceName(curLang()) : '';
    const mic = KG.Voice.canListen && KG.Voice.canListen();
    const v = has ? (curLang() === 'vi' ? 'Giọng đọc: ' : 'Voice: ') + (nm || '✓') : T('ui.voiceMissing');
    const m = mic ? '' : ' · ' + T('ui.micUnsupported');
    KG.UI.setVoiceInfo(v + m);
  }

  /* ---------- test hooks (DESIGN §5.5) — live getters via defineProperties (never Object.assign) ---------- */
  function hooks() {
    const circ = c => (c ? { x: view.left + c.x * view.s, y: view.top + c.y * view.s, r: (c.r || 0) * view.s, own: (c.own || c.r || 0) * view.s } : null);
    const box = b => (b ? { x: view.left + b.x * view.s, y: view.top + b.y * view.s, w: (b.w || 0) * view.s, h: (b.h || 0) * view.s,
      cx: view.left + (b.cx != null ? b.cx : b.x + b.w / 2) * view.s, cy: view.top + (b.cy != null ? b.cy : b.y + b.h / 2) * view.s } : null);
    const prev = KG.debug || {};
    KG.debug = prev;
    Object.defineProperties(prev, Object.getOwnPropertyDescriptors({
      get world() { return world; }, get weather() { return weather; }, get mode() { return mode; }, stats, events: eventLog,
      get bot() { return bot; },
      get voiceLog() { return (KG.Voice && KG.Voice.log) || []; },
      getState() {
        return { mode, state: world.state, phase: world.phase, level: world.level, topic: world.topic, round: world.round,
          stars: world.stars, misses: world.misses, interactive: world.interactive, flight: world.flight, k: world.cur ? world.cur.k : 0,
          mika: world.mika ? { mood: world.mika.mood, frame: world.mika.frame } : null,
          rocket: world.rocket ? { state: world.rocket.state, x: world.rocket.x, y: world.rocket.y, rot: world.rocket.rot, on: world.rocket.on } : null,
          isles: (world.isles || []).map(m => ({ id: m.id, flight: m.flight, state: m.state, target: m.target, visited: !!m.visited, kind: m.thing && m.thing.kind })),
          lanterns: (world.garland || []).length, trail: (world.trail || []).length, surprise: world.surprise, weather: weather.ambient && weather.ambient.mood,
          W: view.W, H: view.H, ins: view.ins, settings: Object.assign({}, S), speed };
      },
      setSpeed(n) { speed = Math.max(0.1, +n || 1); applyAudio(); },
      startGame, goTitle,
      setBot(on, skill) { bot = on ? new KG.Bot(world, { skill: skill == null ? FLAGS.botSkill : skill, seed: 7 }) : null; },
      setAutoRestart(on) { autoRestart = !!on; },
      gotoLevel(i) { world.startLevel(i); },
      view: () => view, render: () => render,
      isleScreen(id) { return circ(world.isleHit ? world.isleHit(id) : null); },
      mikaScreen() { return box(world.mikaHit ? world.mikaHit() : null); },
      robinScreen() { return circ(world.robinHit ? world.robinHit() : null); },
      possumScreen() { return circ(world.possumHit ? world.possumHit() : null); },
      snowflakesScreen() { return circ(world.snowflakesHit ? world.snowflakesHit() : null); },
      answer() { return world.answer ? world.answer() : null; },
      targets() { return world.targets ? world.targets() : []; },
      toScreen(x, y) { return { x: view.left + x * view.s, y: view.top + y * view.s }; },
      audio: () => KG.Audio
    }));
  }

  /* ---------- boot ---------- */
  async function boot() {
    await KG.Storage.init();
    S = Object.assign({}, DEF, KG.Storage.getJSON('settings', {}));
    Object.assign(progress, KG.Storage.getJSON('progress', {}));
    KG.UI.applyLang(curLang());
    if (KG.I18N && KG.I18N.setChild) KG.I18N.setChild(S.name);
    if (KG.Voice) { KG.Voice.init({ lang: curLang(), enabled: voiceOn(), speed }); const prevStart = KG.Voice.onStart; KG.Voice.onStart = d => { onVoiceStart(d); if (prevStart) prevStart(d); }; }
    render = new KG.Renderer($('game')); KG.render = render;
    world = new KG.World({ seed: FLAGS.seed != null ? FLAGS.seed : (Date.now() & 0x7fffffff), age: curAge(), lang: curLang() });
    weather = new KG.Weather({ width: 960, height: 720, seed: 11 });
    weather.windSource = world;   // leaves / petals drift with the world's gentle breeze (the lanterns swing in the same wind)
    hooks();
    bindUI();
    applySize();
    weather.setWeather(0, { instant: true });
    await KG.Assets.load();
    render.prewarm(world.layout, 0);
    applyAudio();
    if (FLAGS.bot) bot = new KG.Bot(world, { skill: FLAGS.botSkill, seed: 7 });
    KG.UI.only('scrTitle');
    KG.UI.setTitleInfo(progress.totalStars, curAge(), curLang());
    mode = 'title';
    requestAnimationFrame(measureTitle);
    requestAnimationFrame(frame);
    if (FLAGS.autostart) startGame();
    if (KG.Voice && KG.Voice.onVoicesChanged) KG.Voice.onVoicesChanged(updateVoiceInfo);
  }
  window.addEventListener('DOMContentLoaded', () => boot().catch(e => { console.error(e); }));
})(window.KG = window.KG || {});
