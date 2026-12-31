/* LP main (Tibu's Lotus Pond Puzzle) — boots the game, sizes the canvas for any phone/tablet shape, runs the loop (feeds
 * the weather's wind to the world every frame) and turns world events (young lotus leaves rise and the pieces jump out of the
 * pond onto them, a piece is lifted off its leaf, it clacks into its hole, the mangoes are counted, the picture comes alive,
 * the page turns, a firefly lights a new lotus on the bank, Tibu cheers "ooh-ooh-aah") into
 * voice, sound, effects and UI, following the event → line table in docs/VOICE.md §1.1.
 * Touches reach the world only through LP.Input (HUD / bubble / menus never reach the canvas). */
(function (LP) {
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
  const T1 = (key, p) => (LP.I18N ? LP.I18N.t(curLang(), key, Object.assign({ child: S.name || '' }, p || {})) : key);
  // never the same wording twice in a row: re-roll a variant that repeats the line just spoken
  const T = (key, p) => { let r = T1(key, p); for (let k = 0; k < 3 && r && r === lastSpoken; k++) r = T1(key, p); return r; };

  /* ---------- settings (URL flags never saved) ---------- */
  const DEF = { age: 4, lang: (navigator.language || 'en').toLowerCase().startsWith('vi') ? 'vi' : 'en', name: '', sfx: true, music: true, voice: true, mic: true, volume: 1 };
  let S = Object.assign({}, DEF);
  let langOverride = FLAGS.lang === 'vi' || FLAGS.lang === 'en' ? FLAGS.lang : null;   // URL ?lang= is session-only
  const curLang = () => langOverride || S.lang;
  // URL ?age= is session-only; a parent's pick wins. Normalised like the world (LP.Content.ageOf: round, clamp 3–7) so the
  // title shows the age that is really played (functional B1)
  let ageOverride = FLAGS.age ? Math.max(3, Math.min(7, Math.round(FLAGS.age))) : null;
  const curAge = () => ageOverride || S.age;
  const saveSettings = () => LP.Storage.setJSON('settings', S);
  const progress = { totalStars: 0, sessions: 0 };

  let world, weather, render, bot = null, inputCancel = null;
  let mode = 'loading';            // loading | title | play | paused | talk | done
  let speed = FLAGS.speed, autoRestart = FLAGS.autorestart;
  let view = { W: 960, H: 720, s: 1, left: 0, top: 0, ins: { top: 0, right: 0, bottom: 0, left: 0 } };
  const stats = { sessions: 0, rounds: 0, pickups: 0, correct: 0, wrong: 0, nearMiss: 0, home: 0, taps: 0, hints: 0, assists: 0,
    counts: 0, oohs: 0, talks: 0, talkRight: 0, chickTaps: 0, bubblePops: 0, frames: 0, slowFrames: 0 };
  const eventLog = [];             // the last 300 world events (type + id), for the e2e tests
  let promptUntil = 0, lastWrongSay = -1e9, idleSaid = 0, shownStars = 0, lastPraise = -1e9, lastPopSay = -1e9, lastChickSay = -1e9, chestSaid = false;   // -1e9: never rate-limited at load
  let lastNamed = { id: null, t: -1e9 };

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
  function measureHud() {   // the real DOM HUD and speech bubble in logical px, as TWO boxes (never one merged box)
    const box = (r, pad) => ({ x: (r.left - view.left) / view.s - pad, y: 0, w: r.width / view.s + 2 * pad, h: (r.bottom - view.top) / view.s + pad });
    const h = $('hud').getBoundingClientRect(), b = $('bubble').getBoundingClientRect();
    const out = [h.width > 0 ? box(h, 8) : { x: view.W - view.ins.right - 330, y: 0, w: 330, h: view.ins.top + 100 }];
    if (b.width > 0) out.push(box(b, 6));
    return out;
  }
  function applySize() {
    const prev = view;
    view = computeView();
    // rotation mid-drag: the finger's old logical point is meaningless now → the piece glides home
    if (world && (prev.W !== view.W || prev.H !== view.H)) { if (inputCancel && inputCancel.cancel) inputCancel.cancel(); if (world.cancelDrag) world.cancelDrag(); }
    const rs = renderScale();
    const c = $('game');
    c.style.width = view.cssW + 'px'; c.style.height = view.cssH + 'px';
    c.style.left = view.left + 'px'; c.style.top = view.top + 'px';
    render.resize(view.W, view.H, rs);
    world.tapMoveMin = Math.max(24, 18 / view.s);   // ≈ 18 pt of finger wobble is still a tap on small phones
    world.setViewport(view.W, view.H, view.ins);    // board, slots (u, v) and tray spots re-laid
    placeBubble();
    world.hudKeep = measureHud();                   // the real HUD (CSS px) may reach lower than the logical keep-out
    world.setViewport(view.W, view.H, view.ins);
    weather.resize(view.W, view.H, world.layout && world.layout.groundY);
    placeBubble();
    updateHudStarTarget();
  }
  function placeBubble() {
    const B = world.layout && world.layout.bubble;
    if (!B) return;
    // the world already moved / narrowed the bubble beside or below the measured HUD (computeLayout + hudKeep)
    const r = { x: view.left + B.x * view.s, y: view.top + B.y * view.s, w: B.w * view.s, h: B.h * view.s, col: !!B.col };
    LP.UI.placeBubble(r);
  }
  function updateHudStarTarget() {
    const p = LP.UI.hudStarPoint();
    if (p.x || p.y) render.hudStar = { x: (p.x - view.left) / view.s, y: (p.y - view.top) / view.s };
  }
  let resizeT = 0;
  function onResize() { clearTimeout(resizeT); resizeT = setTimeout(applySize, 120); }

  /* ---------- voice ---------- */
  const voiceOn = () => S.voice && !FLAGS.novoice && speed <= 1.01 && !FLAGS.mute;
  function speak(text, opt) {
    if (!text) return null;
    lastSpoken = text;
    return LP.Voice ? LP.Voice.say(text, opt || {}) : null;
  }
  const speaking = () => !!(LP.Voice && LP.Voice.isSpeaking && LP.Voice.isSpeaking());
  function applyAudio() {
    LP.Audio.setOptions({ sfx: S.sfx, music: S.music, muted: FLAGS.mute, volume: S.volume == null ? 1 : S.volume });
    if (LP.Voice) { LP.Voice.setLang(curLang()); LP.Voice.setEnabled(voiceOn()); if (LP.Voice.setVolume) LP.Voice.setVolume(S.volume == null ? 1 : S.volume); if (LP.Voice.setSpeed) LP.Voice.setSpeed(speed); }
    const vl = $('volLevel'); if (vl) vl.textContent = Math.round((S.volume == null ? 1 : S.volume) * 100) + '%';
    const vs = $('optVolume'); if (vs && document.activeElement !== vs) vs.value = Math.round((S.volume == null ? 1 : S.volume) * 100);
  }
  // the instruction is the most important line: praise / hint lines must not cut it off
  let pendingPrompt = null, promptStart = 0;
  // how long a line takes to say: voice.js's own estimate at rate 0.9 (600 ms + 85 ms × chars / 0.9 ≈ 95 ms × chars)
  const lineMs = txt => 600 + 95 * (txt || '').length;
  function speakPrompt(txt, opt) {
    // guard until the prompt has started AND finished: queued praise must not cut it off
    pendingPrompt = txt || null; promptStart = performance.now();
    promptUntil = performance.now() + 6000 + lineMs(txt);
    const p = speak(txt, opt);
    // the line ended (or was dropped / failed / interrupted) without ever starting: lift the guard so a Tibu tap repeats it
    if (p && p.then) p.then(() => { if (pendingPrompt === txt) { pendingPrompt = null; promptUntil = Math.min(promptUntil, performance.now() + 300); } }, () => {});
    if (!voiceOn()) { pendingPrompt = null; promptUntil = performance.now() + lineMs(txt); }
  }
  function onVoiceStart(display) {
    if (correction && display === correction) { correctionUntil = performance.now() + Math.max(2500, lineMs(display)); correction = null; }
    if (pendingPrompt && display === pendingPrompt) { promptStart = performance.now(); promptUntil = promptStart + lineMs(display); pendingPrompt = null; }
  }
  const canInterrupt = () => performance.now() > promptUntil;
  /** feedback lines (placed / wrong / near miss) interrupt — but never the prompt while it is protected (then they queue) */
  const feedback = (txt) => speak(txt, { interrupt: canInterrupt() });
  /** wrong / near-miss lines carry the correction ("… let's find the red one!"): protect them like the count run, so the
   *  next pickup only plips instead of cutting them (playtest P2-3 E) */
  const protect = (txt) => { if (txt) promptUntil = Math.max(promptUntil, performance.now() + lineMs(txt)); };
  /** correction lines (wrong / near miss / hint / assist): the next pickup or tap NAME must not cut them (playtest: the line
   *  after a wrong drop was heard in full only 22–38 %, the 2-miss hint ≈ 0 %). The guard runs from when the line really
   *  STARTS (onVoiceStart) for max(2.5 s, its length); a placed line may still interrupt. */
  let correction = null, correctionUntil = 0;
  function correct(txt, opt) {
    if (!txt) return null;
    correction = txt; correctionUntil = Math.max(correctionUntil, performance.now() + 2500 + lineMs(txt));
    return speak(txt, opt);
  }
  const correcting = () => performance.now() < correctionUntil;

  /* ---------- game flow ---------- */
  function startGame() {
    LP.Audio.unlock();
    world.setAge(curAge()); world.setLang(curLang());
    world.lastTopics = LP.Storage.getJSON('lastTopics', null);   // chapters rotate between sessions
    world.newSession({ lastTopics: world.lastTopics });
    if (world.levels) LP.Storage.setJSON('lastTopics', world.levels);
    if (FLAGS.level != null) world.startLevel(Math.max(0, Math.min(3, FLAGS.level | 0)));
    shownStars = 0; LP.UI.setStars(0); lastAsk = null; lastPromptText = '';
    render.clearGallery();
    if (weather.setParty) weather.setParty(false);
    mode = 'play';
    $('stage').classList.remove('talking');
    LP.UI.only(); LP.UI.show('hud'); LP.UI.say('');
    LP.Audio.setMood(world.level || 0); LP.Audio.startMusic();
    applyAudio();
    stats.sessions++;
    requestAnimationFrame(() => { updateHudStarTarget(); applySize(); });
  }
  function goTitle() {
    mode = 'title';
    $('stage').classList.remove('talking');
    if (LP.Voice) LP.Voice.stop();
    if (inputCancel && inputCancel.cancel) inputCancel.cancel();
    if (world.cancelDrag) world.cancelDrag();
    LP.Audio.stopMusic();
    LP.UI.only('scrTitle'); LP.UI.show('hud', false); LP.UI.say('');
    LP.UI.setTitleInfo(progress.totalStars, curAge(), curLang());
    weather.setWeather(0, {}); if (weather.setParty) weather.setParty(false);
  }
  function pause() {
    if (mode !== 'play' && mode !== 'talk') return;
    mode = 'paused';
    if (inputCancel && inputCancel.cancel) inputCancel.cancel();
    if (world.cancelDrag) world.cancelDrag();
    if (LP.Voice) { LP.Voice.stop(); if (LP.Voice.stopListening) LP.Voice.stopListening(); }
    LP.Audio.stopMusic();
    LP.UI.only('scrPause');
  }
  function resume() {
    if (mode !== 'paused') return;
    mode = world.state === 'talk' ? 'talk' : 'play';
    idleSaid = 0;   // a returning child gets the nudges again before the next auto-pause
    if (world.resetNudges) world.resetNudges();
    LP.UI.only(mode === 'talk' ? 'scrTalk' : undefined);
    LP.Audio.startMusic();
    // say the question again so a returning child knows what to do
    if (mode === 'talk' && world.talk) speak(T(world.talk.promptKey, world.talk.params || {}), { priority: true });
    else if (world.state === 'round' && world.phase === 'play') setTimeout(repeatPrompt, 300);
  }

  let lastPromptText = '', lastAsk = null;
  function currentPrompt() {   // prompts have several wordings: repeat the one Tibu said, word for word
    if (lastPromptText) return lastPromptText;
    const p = world.prompt ? world.prompt() : null;
    return p ? askText(Object.assign({ first: true, step: 0 }, p)) : '';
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
  const step = () => world.stepInfo || null;
  const pieceOf = id => (world.pieceById ? world.pieceById(id) : (world.pieces || []).find(p => p.id === id)) || null;
  // the event + what main knows (VOICE §1): the chapter topic, the current step's params / key and the piece's thing
  function ev2(e) {
    const s = step(), p = pieceOf(e.id);
    return Object.assign({ topic: world.topic, params: s ? s.params : (lastAsk && lastAsk.params), promptKey: s ? s.promptKey : (lastAsk && lastAsk.promptKey) },
      e, { thing: e.thing || (p && p.thing) || undefined });
  }
  function line(fn, e, fallbackKey) {
    const I = LP.I18N;
    if (I && typeof I[fn] === 'function') { try { const t = I[fn](curLang(), e); if (t) return t; } catch (err) { /* fall back */ } }
    return fallbackKey ? T(fallbackKey) : '';
  }
  function tibuMood(m, t) { if (world.tibu) { world.tibu.mood = m; world.tibu.moodT = t; } }
  function askText(e) {
    const I = LP.I18N;
    if (I && I.ask) { try { return I.ask(curLang(), e.promptKey, Object.assign({ child: S.name || '' }, e.params || {}), { next: !e.first && e.step > 0 }); } catch (err) { /* fall back */ } }
    return T(e.promptKey, e.params || {});
  }
  const colorOf = th => (th && th.color) || (th && (th.kind === 'bunch' || th.kind === 'eggs') ? 'blue' : th && th.kind === 'animal' ? 'green' : 'orange');

  function onEvent(e) {
    switch (e.type) {
      case 'level': {
        const wi = (e.weather != null ? e.weather : e.level) % 4;
        weather.setWeather(wi, {});
        LP.Audio.setMood(wi); LP.Audio.play('chapter');
        LP.UI.setDots(world.roundsPerLevel || 4, 0);
        speak(T('ui.chapter', { n: e.level + 1 }) + '. ' + T('topic.' + e.topic), { interrupt: e.level === 0 });   // queued after the chapter's praise
        speak(T('weather.' + wi));   // queued after the chapter name
        LP.UI.say(T('topic.' + e.topic)); LP.UI.fadeBubble(true);   // the chapter banner shows the topic: no duplicate bubble (QA P3-3)
        render.prewarm(world.layout, wi);
        break;
      }
      case 'round': {
        LP.UI.fadeBubble(false);
        stats.rounds++; idleSaid = 0; lastAsk = null; lastPromptText = '';
        LP.UI.setDots(world.roundsPerLevel || 4, e.round % (world.roundsPerLevel || 4));
        chestSaid = false;
        LP.UI.say(T('enter'));   // shown, not spoken: the prompt follows in a second
        break;
      }
      case 'boardIn': LP.Audio.play('paper'); break;               // the picture is set in the wooden tray
      case 'wave': if (!chestSaid) { chestSaid = true; LP.Audio.play('chest'); } break;   // young lotus leaves rise out of the pond (one sound per round)
      case 'leafRise': LP.Audio.play('leafRise'); break;
      case 'leafSink': LP.Audio.play('sink'); break;
      case 'piecePop': LP.Audio.play('piecePop'); break;            // a piece jumps out of the water
      case 'pieceLand':                                             // a piece lands on its lotus leaf: plap + droplets
        LP.Audio.play('tok');
        if (weather.burst) weather.burst(e.x, e.y, { kind: 'hay', n: 5 });
        break;
      case 'hayPuff': if (weather.burst) weather.burst(e.x, e.y, { kind: 'hay', n: e.kind === 'pickup' ? 7 : 5 }); break;
      case 'peg': LP.Audio.play('fluff', { soft: e.kind === 'tap' }); break;   // back on its leaf, standing (never a mistake)
      case 'trainOut': {                                            // the leftover leaves furled up and sank: blub-blub
        LP.Audio.play('thunk');
        if (!speaking()) { const to = T('train.out'); LP.UI.say(to); speak(to); }
        break;
      }
      case 'ask': {
        lastAsk = e; idleSaid = 0; LP.UI.fadeBubble(false);
        const txt = askText(e);
        lastPromptText = txt;
        LP.UI.say(txt); speakPrompt(txt, { priority: true });
        break;
      }
      case 'pickup': {
        stats.pickups++;
        LP.Audio.play('pickup', { color: colorOf(e.thing) });   // wooden tok + a pop in its own note
        const now = performance.now();
        // the piece's name — not for the ASKED piece (the placed line names it a moment later; playtest P2-2), never over a protected prompt, not twice within 2 s
        const oneEgg = e.thing && (e.thing.kind === 'eggs' || e.thing.kind === 'bunch') && e.thing.n === 1;   // 'One button!' is said when it fits
        if (!oneEgg && !e.asked && canInterrupt() && !correcting() && !(lastNamed.id === e.id && now - lastNamed.t < 2000)) {
          lastNamed = { id: e.id, t: now };
          speak(line('sayPickup', ev2(e)), { interrupt: true });
        }
        break;
      }
      case 'tapPiece': {
        stats.taps++;
        LP.Audio.play('hop');
        const now = performance.now();
        if (canInterrupt() && !correcting() && !(lastNamed.id === e.id && now - lastNamed.t < 1200)) { lastNamed = { id: e.id, t: now }; speak(line('sayTap', ev2(e)), { interrupt: true }); }
        break;
      }
      case 'placed': {
        stats.correct++;
        promptUntil = 0; pendingPrompt = null; correction = null; correctionUntil = 0;   // the fit answers the correction
        LP.Audio.play('snap', { color: colorOf(e.thing) });
        render.burst('sparkles', e.x, e.y, { n: 14, color: e.thing && e.thing.color });
        render.burst('ring', e.x, e.y, { size: 150, rgb: '255,236,170' });
        if (weather.burst) weather.burst(e.x, e.y, { kind: 'sparkle', n: 6 });
        // Tibu named this piece at pickup a moment ago: a short "Click! It fits!" (colours / shapes / size / animals; counting,
        // letters and maths keep their long lines) — playtest P3-1
        const named = lastNamed.id === e.id && performance.now() - lastNamed.t < 8000;
        const txt = line('sayPlaced', Object.assign(ev2(e), { named }), 'praise');
        speak(txt, { interrupt: true });
        // a count run ("One, two, three buttons!") is the most important line of the round: nothing may cut it
        if (e.count) promptUntil = performance.now() + Math.max(900 + 600 * (e.count.n || 1), lineMs(txt) + 600);   // VI lines run longer (playtest P2-1)
        break;
      }
      case 'count': {   // the world lights button / dot i: a rising chime + the numeral (the words are the placed line's run)
        stats.counts++;
        LP.Audio.play('count', { i: e.i });
        const p = pieceOf(e.id);
        render.burst('count', e.x, e.y - ((p && p.size) || 110) * 0.72, { n: e.i });
        break;
      }
      case 'stepDone': if (!e.last) LP.Audio.play('stepDone'); break;
      case 'nearMiss': {
        stats.nearMiss++;
        LP.Audio.play('hm'); LP.Audio.play('whoosh');
        const nt = T('nearMiss');
        correct(nt, { interrupt: canInterrupt() }); protect(nt);
        break;
      }
      case 'wrong': {
        stats.wrong++;
        LP.Audio.play('boing');
        render.burst('ring', e.x, e.y, { size: 120 });
        if (world.tibu && world.tibu.mood !== 'oops') tibuMood('oops', 1.2);
        const now = performance.now();
        if (now - lastWrongSay > 1500) { lastWrongSay = now; const wt = line('sayWrong', ev2(e), 'hint'); correct(wt, { interrupt: canInterrupt() }); protect(wt); }
        break;
      }
      case 'home': stats.home++; LP.Audio.play('whoosh'); break;
      case 'soft': LP.Audio.play('pat'); break;
      case 'hint': {
        stats.hints++;
        LP.Audio.play('hint');
        if (!e.idle) correct(T('hint'));   // queued: the feedback line goes first; protected from the next pickup name
        break;
      }
      case 'assist': stats.assists++; LP.Audio.play('hint'); correct(T('hint')); break;
      case 'idle':
        if (++idleSaid <= 4) speak(T('idle') + ' ' + currentPrompt());   // then stay quiet: maybe nobody is there
        else if (idleSaid >= 5 && !bot) pause();   // ≈ 2 min without a touch: nobody is playing — pause
        break;
      case 'pokeTibu': {
        // never restart the prompt while Tibu is still saying it
        if (speaking() && lastSpoken === lastPromptText) { tibuMood('idle', 0); break; }
        const since = performance.now() - promptStart;
        const stuck = pendingPrompt && since > 6000;   // the prompt never started (no voice / dropped): don't wait forever
        if (since > 3000 && (!pendingPrompt || stuck)) repeatPrompt();
        else if (world.tibu && world.tibu.mood === 'talk') tibuMood('idle', 0);   // no line follows: no silent mouth flaps
        break;
      }
      case 'roundDone': {
        const n = e.stars || 1, B = world.layout && world.layout.board;
        const fx = B ? B.x + B.w / 2 : view.W / 2, fy = B ? B.y + B.h * 0.4 : view.H * 0.45;
        LP.Audio.play('complete');
        for (let i = 0; i < n; i++) {
          render.burst('star', fx + (i - (n - 1) / 2) * 70, fy, { delay: 0.15 + i * 0.22, onDone: () => { shownStars++; LP.UI.setStars(shownStars, true); LP.Audio.play('star', { i }); } });
        }
        LP.UI.setDots(world.roundsPerLevel || 4, ((e.round != null ? e.round : world.round) % (world.roundsPerLevel || 4)) + 1);
        // ONE spoken line (queued, never cutting the last count run): the praise. "The picture is done — look, it moves!" is
        // only shown in the bubble (playtest P2-3 C: two lines made the praise go stale and get dropped)
        LP.UI.say(T('alive'));
        const now = performance.now();
        if (now - lastPraise > 1200) { lastPraise = now; speak(T(e.stars >= 3 ? 'great' : 'praise')); }
        break;
      }
      case 'alive': {
        LP.Audio.play('alive');
        const B = world.layout && world.layout.board;
        if (B) for (let i = 0; i < 3; i++) render.burst('sparkles', B.x + B.w * (0.2 + 0.3 * i), B.y + B.h * 0.3, { n: 6 });
        break;
      }
      case 'ooh': {
        stats.oohs++;
        LP.Audio.play('ooh');
        render.burst('puff', e.x + 20, e.y, { n: 6, vx: 80 });
        if (!speaking()) speak(T('ooh'));   // the bark carries it; only when nothing else is being said
        break;
      }
      case 'poof': LP.Audio.play('poof'); render.burst('puff', e.x, e.y, { n: 8 }); render.burst('sparkles', e.x, e.y, { n: 6 }); break;
      case 'boardOut': LP.Audio.play('fwip'); if (!speaking()) { const rt = T('rollup'); LP.UI.say(rt); speak(rt); } break;
      case 'plant': {   // the firefly lands: a new lotus flower pops up on the bank (pop + jingle, confetti stars); the line never cuts the next prompt
        LP.Audio.play('plant');
        if (weather.burst) weather.burst(e.x, e.y - 20, { kind: 'petals', n: 6 });
        render.burst('sparkles', e.x, e.y - 30, { n: 6 });
        const pt = T('plant'); LP.UI.say(pt);
        if (!speaking()) speak(pt);
        break;
      }
      case 'bloomWave': {   // the finale: each bank flower sways with a chime, left → right (no words)
        LP.Audio.play('chime', { i: e.k || 0 });
        render.burst('sparkles', e.x, e.y - 50, { n: 4 });
        break;
      }
      case 'bloom': LP.Audio.play('grow'); break;                   // the giant lotus starts rising
      case 'bloomOpen': {
        LP.Audio.play('bloom');
        const cp = render._bloomPos || { x: e.x, y: e.y };
        if (weather.burst) weather.burst(cp.x, cp.y, { kind: 'petals', n: 18 });
        render.burst('sparkles', cp.x, cp.y, { n: 24, color: '#F2C14E' });
        speak(T('bloom'), { interrupt: true });
        speak(T('session.done', { stars: world.stars || 0 }));
        break;
      }
      case 'chick':
        LP.Audio.play('mouse');
        if (canInterrupt()) speak(T('surprise.chick'));
        break;
      case 'chickTap':
        stats.chickTaps++;
        LP.Audio.play('mouse', { flap: true });
        if (weather.burst) weather.burst(e.x, e.y - 40, { kind: 'sparkle', n: 8 });
        { const now = performance.now(); if (now - lastChickSay > 2000 && canInterrupt() && !correcting()) { lastChickSay = now; speak(T('chick.tap'), { interrupt: true }); } }
        break;
      case 'bubbles':
        LP.Audio.play('spout'); LP.Audio.play('bubbles', { n: 3 });
        if (canInterrupt()) speak(T('surprise.bubbles'));
        break;
      case 'bubblePop': {
        stats.bubblePops++;
        LP.Audio.play('pop');
        render.burst('sparkles', e.x, e.y, { n: 8 });
        const now = performance.now();
        if (now - lastPopSay > 2000 && canInterrupt() && !correcting()) { lastPopSay = now; speak(T('bubble.pop'), { interrupt: true }); }
        break;
      }
      case 'talk': LP.UI.fadeBubble(false); LP.UI.say(''); LP.UI.setDots(world.roundsPerLevel || 4, world.roundsPerLevel || 4); openTalk(e.talk || world.talk); break;
      case 'talkAsk': {   // no answer yet: ask again, and from the 2nd re-ask glow the right answer
        const tk = e.talk || world.talk;
        if (tk && e.n <= 3) speak(T(tk.promptKey, tk.params || {}), { priority: true, interrupt: true });
        if (tk && (e.n >= 2 || e.glowAnswer)) LP.UI.glowTalk(tk.answerId || tk.answer);
        break;
      }
      case 'talkResult': {
        stats.talks++; if (e.correct) stats.talkRight++;
        LP.UI.markTalk(e.choiceId, e.answerId);
        const ans = (world.talk && world.talk.choices.find(c => c.id === e.answerId)) || {};
        if (e.auto) { speak(LP.I18N.talkWrong ? LP.I18N.talkWrong(curLang(), ans) : T('talk.wrong.any'), { interrupt: true }); break; }
        if (e.correct) {
          LP.Audio.play('talkRight');
          render.burst('star', view.W / 2, view.H / 2, { onDone: () => { shownStars++; LP.UI.setStars(shownStars, true); LP.Audio.play('star'); } });
          speak(T('talk.right'), { interrupt: true });
        } else {
          LP.Audio.play('soft');
          speak(LP.I18N.talkWrong ? LP.I18N.talkWrong(curLang(), ans) : T('talk.wrong.any'), { interrupt: true });
        }
        break;
      }
      case 'levelDone':
        LP.Audio.play('level'); LP.UI.say('');
        if (mode === 'talk') { mode = 'play'; LP.UI.only(); }
        $('stage').classList.remove('talking');
        speak(T('great'));
        break;
      case 'sessionDone': {
        LP.Audio.play('fanfare');
        if (weather.setParty) weather.setParty(true);
        render.setGallery(e.pictures || world.pictures);
        render.burst('confetti', 0, 0);
        progress.totalStars += e.stars || 0; progress.sessions++;
        LP.Storage.setJSON('progress', progress);
        shownStars = e.stars || shownStars; LP.UI.setStars(shownStars);
        $('doneStars').textContent = e.stars || 0;
        $('doneTitle').textContent = T('session.done', { stars: e.stars || 0 }).replace(/(\d+) (\S+)/, '$1\u00a0$2');   // keep "39 stars" together
        LP.UI.say(T('party'));   // shown only: 'bloom' + 'session.done' are spoken when the bloom opens (playtest P2-1)
        mode = 'done';
        LP.UI.only('scrDone'); LP.UI.show('hud', false); LP.UI.say('');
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
    const canMic = S.mic && LP.Voice && LP.Voice.canListen && LP.Voice.canListen() && !FLAGS.bot;
    LP.UI.openTalk(talk, curLang(), id => { LP.Audio.play('click'); world.talkAnswer(id); }, canMic, curAge());
    const q = T(talk.promptKey, talk.params || {});
    speakPrompt(T('talk.intro') + ' ' + q, { priority: true });   // queued after the round's praise, not cutting it off
  }
  function listen() {
    const talk = world.talk;
    if (!talk || world.state !== 'talk' || !LP.Voice || !LP.Voice.canListen()) return;
    if (LP.Voice.stop) LP.Voice.stop();
    LP.Audio.play('listen');
    LP.UI.setListening(true, T('ui.listening'));
    const choices = talk.choices.map(c => ({ id: c.id, words: LP.I18N.choiceWords ? LP.I18N.choiceWords(curLang(), c) : [] }));
    LP.Voice.listen({ lang: curLang(), choices, timeoutMs: 6000 }).then(res => {
      LP.UI.setListening(false, T('ui.tapOrSay'));
      if (world.state !== 'talk') return;
      if (res && res.id != null) world.talkAnswer(res.id);
      else if (res && res.reason === 'not-allowed') { $('btnMic').classList.add('hidden'); speak(T('ui.micDenied')); }
      else speak(T('ui.tapOrSay'));
    }).catch(() => LP.UI.setListening(false, T('ui.tapOrSay')));
  }

  let boxCache = null, boxT = 0;
  function domBoxes() {   // logo and done-panel rects in logical px (the title art and the gallery avoid them)
    const now = performance.now();
    if (boxCache && now - boxT < 500 && boxCache.mode === mode) return boxCache;
    boxT = now;
    const conv = el => { if (!el) return null; const r = el.getBoundingClientRect(); if (!r.width) return null; return { x: (r.left - view.left) / view.s, y: (r.top - view.top) / view.s, w: r.width / view.s, h: r.height / view.s }; };
    boxCache = { mode, logo: mode === 'title' ? conv(document.querySelector('.title-wrap')) : null, done: mode === 'done' ? conv(document.querySelector('.done-panel')) : null };
    return boxCache;
  }
  /* ---------- loop ---------- */
  let last = 0, slowAcc = 0, pendingResize = false, swishPrev = null, bubbleFaded = false, seedSeen = false;
  function dragSwish(dt) {   // a soft swish while a held piece moves fast (Audio rate-limits it)
    const p = world.held && pieceOf(world.held);
    // a piece carried up under the (DOM) speech bubble: the bubble steps back so the piece stays visible
    const Bb = world.layout && world.layout.bubble, near = !!(p && Bb && p.y - p.size * 0.6 < Bb.y + Bb.h && p.x + p.size * 0.6 > Bb.x && p.x - p.size * 0.6 < Bb.x + Bb.w);
    if (near !== bubbleFaded) { bubbleFaded = near; LP.UI.fadeBubble(near); }
    if (!p || p.state !== 'held' || !(dt > 0)) { swishPrev = null; return; }
    if (swishPrev && swishPrev.id === p.id) {
      const v = Math.hypot(p.x - swishPrev.x, p.y - swishPrev.y) / dt;
      if (v > 900) LP.Audio.play('swish');
    }
    swishPrev = { id: p.id, x: p.x, y: p.y };
  }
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
      if (world.setWind && weather.ambient) world.setWind(weather.ambient.wind || 0);   // the pieces swing in the same gusts the trees bend in
      while (left > 1e-6) {
        const st = Math.min(left, 1 / 30);
        if (bot && (mode === 'play' || mode === 'talk')) bot.step(st);
        world.update(st);
        handleEvents();
        left -= st;
      }
      if (mode === 'play') dragSwish(dt);
      if (world.seed && !seedSeen) LP.Audio.play('whee');           // the seed flies off the turned page
      seedSeen = !!world.seed;
    }
    weather.update(dt * Math.min(speed, 4), {});
    const sp = speaking();
    LP.Audio.duck(sp);
    if (LP.Audio.tick) LP.Audio.tick(dt);
    render.draw(world, weather, { boxes: domBoxes(), dt: dt * Math.min(speed, 4), lang: curLang(), title: mode === 'title' || mode === 'loading', speaking: sp, done: mode === 'done', debug: FLAGS.debug });
    adapt(raw);
  }
  function adapt(raw) {  // adaptive quality: step the render scale down when frames stay slow
    if (raw > 0.5) return;
    if (raw > 0.022) { slowAcc += raw; stats.slowFrames++; } else slowAcc = Math.max(0, slowAcc - raw * 0.5);
    // only the backing store shrinks: World.setViewport would cancel the child's drag
    if (slowAcc > 1.5 && quality > 0.6) { quality *= 0.85; render.quality = Math.max(0.5, quality); slowAcc = 0; pendingResize = true; }
  }

  /* ---------- input ---------- */
  function toLogical(cx, cy) { return { x: (cx - view.left) / view.s, y: (cy - view.top) / view.s }; }
  function repeatPrompt() {
    if (world.state !== 'round') return;
    LP.Audio.play('click');
    tibuMood('talk', 1.0);
    if (!lastAsk && !(world.prompt && world.prompt())) return;
    const cp = currentPrompt(); promptUntil = 0; speakPrompt(cp, { interrupt: true });
  }

  function bindUI() {
    LP.Input.kidProof();
    // Input passes two NUMBERS in logical px (never a point object) — VOICE §4
    inputCancel = LP.Input.attach($('game'), {
      toLogical,
      down: (x, y) => { if (mode === 'play' && !bot) world.pointerDown(x, y); },   // a tray piece lifts at once; chick / bubbles react on the press
      move: (x, y) => { if (mode === 'play' && !bot) world.pointerMove(x, y); },   // every move: the piece follows on its spring
      up: (x, y) => { if (mode === 'play' && !bot) world.pointerUp(x, y); },       // release: snap / near miss / wrong / home; a quick tap names it
      cancel: () => { if (world.cancelDrag) world.cancelDrag(); }
    });
    const unlock = () => { LP.Audio.unlock(); if (LP.Voice) LP.Voice.unlock(); };
    ['touchend', 'click', 'keydown'].forEach(ev => document.addEventListener(ev, unlock, { capture: true, passive: true }));

    // iOS: the voice and audio must be unlocked synchronously inside the Play tap (VOICE §3)
    $('btnPlay').addEventListener('click', () => { unlock(); LP.Audio.play('click'); startGame(); });
    $('bubble').addEventListener('click', repeatPrompt);
    $('btnPause').addEventListener('click', () => { LP.Audio.play('click'); pause(); });
    $('btnResume').addEventListener('click', () => { LP.Audio.play('click'); resume(); });
    $('btnHome').addEventListener('click', () => { LP.Audio.play('click'); goTitle(); });
    $('btnAgain').addEventListener('click', () => { unlock(); LP.Audio.play('click'); startGame(); });
    $('btnDoneHome').addEventListener('click', () => { LP.Audio.play('click'); goTitle(); });
    $('btnMic').addEventListener('click', listen);
    // volume: settings slider + big − / + in the pause menu
    $('optVolume').addEventListener('input', () => { S.volume = +$('optVolume').value / 100; saveSettings(); applyAudio(); });
    $('optVolume').addEventListener('change', () => LP.Audio.play('pop'));
    const vstep = d => { S.volume = Math.max(0, Math.min(1, Math.round(((S.volume == null ? 1 : S.volume) + d) * 20) / 20)); saveSettings(); applyAudio(); LP.Audio.play('pop'); };
    $('btnVolDown').addEventListener('click', () => vstep(-0.1));
    $('btnVolUp').addEventListener('click', () => vstep(0.1));
    document.querySelectorAll('[data-lang]').forEach(b => b.addEventListener('click', () => {
      S.lang = b.dataset.lang; langOverride = null; saveSettings(); LP.UI.applyLang(curLang()); applyAudio(); LP.UI.setTitleInfo(progress.totalStars, curAge(), curLang());
      updateVoiceInfo();
      LP.Audio.play('click');
      if (mode === 'title') speak(T('ui.welcome'), { interrupt: true });
    }));
    // parent gate: hold the gear for 2 s
    const gear = $('btnParents');
    LP.Input.holdButton(gear, 2000, () => { gear.style.setProperty('--p', 0); openSettings(); },
      p => { gear.style.setProperty('--p', p); gear.classList.toggle('holding', p > 0); });
    gear.addEventListener('click', () => { gear.classList.add('tip'); setTimeout(() => gear.classList.remove('tip'), 1600); });
    LP.UI.bindSettings(S, k => {
      saveSettings();
      if (k === 'sfx' || k === 'music' || k === 'voice') applyAudio();
      if (k === 'age') { ageOverride = null; LP.UI.setTitleInfo(progress.totalStars, curAge(), curLang()); }
      if (k === 'name' && LP.I18N.setChild) LP.I18N.setChild(S.name);
    }, curAge);
    $('btnSettingsDone').addEventListener('click', () => { LP.Audio.play('click'); LP.UI.only('scrTitle'); LP.UI.setTitleInfo(progress.totalStars, curAge(), curLang()); });

    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', () => setTimeout(applySize, 250));
    if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { pause(); LP.Audio.suspend(); if (LP.Voice) LP.Voice.stop(); }
      else LP.Audio.resume();
    });
    window.addEventListener('blur', () => { if (world && world.cancelDrag) world.cancelDrag(); });
  }
  function openSettings() {
    LP.Audio.play('click');
    LP.UI.refreshSettings();
    updateVoiceInfo();
    LP.UI.only('scrSettings');
  }
  function updateVoiceInfo() {
    if (!LP.Voice) return;
    const has = LP.Voice.hasVoice ? LP.Voice.hasVoice(curLang()) : false;
    const nm = LP.Voice.voiceName ? LP.Voice.voiceName(curLang()) : '';
    const mic = LP.Voice.canListen && LP.Voice.canListen();
    const v = has ? (curLang() === 'vi' ? 'Giọng đọc: ' : 'Voice: ') + (nm || '✓') : T('ui.voiceMissing');
    const m = mic ? '' : ' · ' + T('ui.micUnsupported');
    LP.UI.setVoiceInfo(v + m);
  }

  /* ---------- test hooks (DESIGN §5.5) — live getters via defineProperties (never Object.assign) ---------- */
  function hooks() {
    const pt = p => (p ? { x: view.left + p.x * view.s, y: view.top + p.y * view.s } : null);
    const circ = c => (c ? { x: view.left + c.x * view.s, y: view.top + c.y * view.s, r: (c.r || 0) * view.s } : null);
    const box = b => (b ? { x: view.left + b.x * view.s, y: view.top + b.y * view.s, w: (b.w || 0) * view.s, h: (b.h || 0) * view.s } : null);
    const prev = LP.debug || {};
    LP.debug = prev;
    Object.defineProperties(prev, Object.getOwnPropertyDescriptors({
      get world() { return world; }, get weather() { return weather; }, get mode() { return mode; }, stats, events: eventLog,
      get bot() { return bot; },
      voiceLog: (LP.Voice && LP.Voice.log) || prev.voiceLog || [],
      getState() {
        const s = world.stepInfo;
        return { mode, state: world.state, phase: world.phase, level: world.level, topic: world.topic, round: world.round, step: world.step,
          stepMode: s ? s.mode : null, stars: world.stars, misses: world.misses, held: world.held || null, magnet: !!world.magnet,
          pieces: (world.pieces || []).map(p => ({ id: p.id, state: p.state, slot: p.slot })), slots: (world.slots || []).map(q => ({ id: q.id, filled: q.filled })),
          surprise: world.cur && world.cur.surprise, pictures: (world.pictures || []).length,
          weather: weather.ambient && weather.ambient.mood, W: view.W, H: view.H, ins: view.ins, settings: Object.assign({}, S), speed };
      },
      setSpeed(n) { speed = Math.max(0.1, +n || 1); applyAudio(); },
      startGame, goTitle,
      setBot(on, skill) { bot = on ? new LP.Bot(world, { skill: skill == null ? FLAGS.botSkill : skill, seed: 7 }) : null; },
      setAutoRestart(on) { autoRestart = !!on; },
      gotoLevel(i) { world.startLevel(i); },
      view: () => view, render: () => render,
      pieceScreen(id) { return circ(world.pieceHit ? world.pieceHit(id) : null); },
      slotScreen(id) { return pt(world.slotDrop ? world.slotDrop(id) : null); },
      slotZoneScreen(id) { return box(world.slotZone ? world.slotZone(id) : null); },
      boardScreen() { return box(world.boardZone ? world.boardZone() : null); },
      tibuScreen() { return box(world.tibuHit ? world.tibuHit() : null); },   // centre x, y + w, h
      chickScreen() { return circ(world.chickHit ? world.chickHit() : null); },
      bubbleScreen() { return circ(world.bubbleHit ? world.bubbleHit() : null); },
      answer() { return world.answer ? world.answer() : null; },
      toScreen(x, y) { return { x: view.left + x * view.s, y: view.top + y * view.s }; },
      audio: () => LP.Audio
    }));
  }

  /* ---------- boot ---------- */
  async function boot() {
    await LP.Storage.init();
    S = Object.assign({}, DEF, LP.Storage.getJSON('settings', {}));
    Object.assign(progress, LP.Storage.getJSON('progress', {}));
    LP.UI.applyLang(curLang());
    if (LP.I18N && LP.I18N.setChild) LP.I18N.setChild(S.name);
    if (LP.Voice) { LP.Voice.init({ lang: curLang(), enabled: voiceOn(), speed }); const prevStart = LP.Voice.onStart; LP.Voice.onStart = d => { onVoiceStart(d); if (prevStart) prevStart(d); }; }
    render = new LP.Renderer($('game')); LP.render = render;
    world = new LP.World({ seed: FLAGS.seed != null ? FLAGS.seed : (Date.now() & 0x7fffffff), age: curAge(), lang: curLang() });
    weather = new LP.Weather({ width: 960, height: 720, seed: 11 });
    hooks();
    bindUI();
    applySize();
    weather.setWeather(0, { instant: true });
    await LP.Assets.load();
    render.prewarm(world.layout, 0);
    applyAudio();
    if (FLAGS.bot) bot = new LP.Bot(world, { skill: FLAGS.botSkill, seed: 7 });
    LP.UI.only('scrTitle');
    LP.UI.setTitleInfo(progress.totalStars, curAge(), curLang());
    mode = 'title';
    requestAnimationFrame(frame);
    if (FLAGS.autostart) startGame();
    if (LP.Voice && LP.Voice.onVoicesChanged) LP.Voice.onVoicesChanged(updateVoiceInfo);
  }
  window.addEventListener('DOMContentLoaded', () => boot().catch(e => { console.error(e); }));
})(window.LP = window.LP || {});
