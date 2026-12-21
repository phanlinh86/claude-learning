/* PC main (Mumu's Cloud Puzzle) — boots the game, sizes the canvas for any phone/tablet shape, runs the loop (feeds
 * the weather's wind to the world every frame) and turns world events (a piece is pulled out of its cloud puff, it clicks
 * into its shadow, the raindrops are counted, the picture comes alive, the page turns, a seed grows bamboo, Mumu wheees) into
 * voice, sound, effects and UI, following the event → line table in docs/VOICE.md §1.1.
 * Touches reach the world only through PC.Input (HUD / bubble / menus never reach the canvas). */
(function (PC) {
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
  const T1 = (key, p) => (PC.I18N ? PC.I18N.t(curLang(), key, Object.assign({ child: S.name || '' }, p || {})) : key);
  // never the same wording twice in a row: re-roll a variant that repeats the line just spoken
  const T = (key, p) => { let r = T1(key, p); for (let k = 0; k < 3 && r && r === lastSpoken; k++) r = T1(key, p); return r; };

  /* ---------- settings (URL flags never saved) ---------- */
  const DEF = { age: 4, lang: (navigator.language || 'en').toLowerCase().startsWith('vi') ? 'vi' : 'en', name: '', sfx: true, music: true, voice: true, mic: true, volume: 1 };
  let S = Object.assign({}, DEF);
  let langOverride = FLAGS.lang === 'vi' || FLAGS.lang === 'en' ? FLAGS.lang : null;   // URL ?lang= is session-only
  const curLang = () => langOverride || S.lang;
  // URL ?age= is session-only; a parent's pick wins. Normalised like the world (PC.Content.ageOf: round, clamp 3–7) so the
  // title shows the age that is really played (functional B1)
  let ageOverride = FLAGS.age ? Math.max(3, Math.min(7, Math.round(FLAGS.age))) : null;
  const curAge = () => ageOverride || S.age;
  const saveSettings = () => PC.Storage.setJSON('settings', S);
  const progress = { totalStars: 0, sessions: 0 };

  let world, weather, render, bot = null, inputCancel = null;
  let mode = 'loading';            // loading | title | play | paused | talk | done
  let speed = FLAGS.speed, autoRestart = FLAGS.autorestart;
  let view = { W: 960, H: 720, s: 1, left: 0, top: 0, ins: { top: 0, right: 0, bottom: 0, left: 0 } };
  const stats = { sessions: 0, rounds: 0, pickups: 0, correct: 0, wrong: 0, nearMiss: 0, home: 0, taps: 0, hints: 0, assists: 0,
    counts: 0, oohs: 0, talks: 0, talkRight: 0, chickTaps: 0, bubblePops: 0, frames: 0, slowFrames: 0 };
  const eventLog = [];             // the last 300 world events (type + id), for the e2e tests
  let promptUntil = 0, lastWrongSay = -1e9, idleSaid = 0, shownStars = 0, lastPraise = -1e9, lastPopSay = -1e9, lastChickSay = -1e9;   // -1e9: never rate-limited at load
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
    PC.UI.placeBubble(r);
  }
  function updateHudStarTarget() {
    const p = PC.UI.hudStarPoint();
    if (p.x || p.y) render.hudStar = { x: (p.x - view.left) / view.s, y: (p.y - view.top) / view.s };
  }
  let resizeT = 0;
  function onResize() { clearTimeout(resizeT); resizeT = setTimeout(applySize, 120); }

  /* ---------- voice ---------- */
  const voiceOn = () => S.voice && !FLAGS.novoice && speed <= 1.01 && !FLAGS.mute;
  function speak(text, opt) {
    if (!text) return null;
    lastSpoken = text;
    return PC.Voice ? PC.Voice.say(text, opt || {}) : null;
  }
  const speaking = () => !!(PC.Voice && PC.Voice.isSpeaking && PC.Voice.isSpeaking());
  function applyAudio() {
    PC.Audio.setOptions({ sfx: S.sfx, music: S.music, muted: FLAGS.mute, volume: S.volume == null ? 1 : S.volume });
    if (PC.Voice) { PC.Voice.setLang(curLang()); PC.Voice.setEnabled(voiceOn()); if (PC.Voice.setVolume) PC.Voice.setVolume(S.volume == null ? 1 : S.volume); if (PC.Voice.setSpeed) PC.Voice.setSpeed(speed); }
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
    // the line ended (or was dropped / failed / interrupted) without ever starting: lift the guard so a Mumu tap repeats it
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
    PC.Audio.unlock();
    world.setAge(curAge()); world.setLang(curLang());
    world.lastTopics = PC.Storage.getJSON('lastTopics', null);   // chapters rotate between sessions
    world.newSession({ lastTopics: world.lastTopics });
    if (world.levels) PC.Storage.setJSON('lastTopics', world.levels);
    if (FLAGS.level != null) world.startLevel(Math.max(0, Math.min(3, FLAGS.level | 0)));
    shownStars = 0; PC.UI.setStars(0); lastAsk = null; lastPromptText = '';
    render.clearGallery();
    if (weather.setParty) weather.setParty(false);
    mode = 'play';
    $('stage').classList.remove('talking');
    PC.UI.only(); PC.UI.show('hud'); PC.UI.say('');
    PC.Audio.setMood(world.level || 0); PC.Audio.startMusic();
    applyAudio();
    stats.sessions++;
    requestAnimationFrame(() => { updateHudStarTarget(); applySize(); });
  }
  function goTitle() {
    mode = 'title';
    $('stage').classList.remove('talking');
    if (PC.Voice) PC.Voice.stop();
    if (inputCancel && inputCancel.cancel) inputCancel.cancel();
    if (world.cancelDrag) world.cancelDrag();
    PC.Audio.stopMusic();
    PC.UI.only('scrTitle'); PC.UI.show('hud', false); PC.UI.say('');
    PC.UI.setTitleInfo(progress.totalStars, curAge(), curLang());
    weather.setWeather(0, {}); if (weather.setParty) weather.setParty(false);
  }
  function pause() {
    if (mode !== 'play' && mode !== 'talk') return;
    mode = 'paused';
    if (inputCancel && inputCancel.cancel) inputCancel.cancel();
    if (world.cancelDrag) world.cancelDrag();
    if (PC.Voice) { PC.Voice.stop(); if (PC.Voice.stopListening) PC.Voice.stopListening(); }
    PC.Audio.stopMusic();
    PC.UI.only('scrPause');
  }
  function resume() {
    if (mode !== 'paused') return;
    mode = world.state === 'talk' ? 'talk' : 'play';
    idleSaid = 0;   // a returning child gets the nudges again before the next auto-pause
    if (world.resetNudges) world.resetNudges();
    PC.UI.only(mode === 'talk' ? 'scrTalk' : undefined);
    PC.Audio.startMusic();
    // say the question again so a returning child knows what to do
    if (mode === 'talk' && world.talk) speak(T(world.talk.promptKey, world.talk.params || {}), { priority: true });
    else if (world.state === 'round' && world.phase === 'play') setTimeout(repeatPrompt, 300);
  }

  let lastPromptText = '', lastAsk = null;
  function currentPrompt() {   // prompts have several wordings: repeat the one Mumu said, word for word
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
    const I = PC.I18N;
    if (I && typeof I[fn] === 'function') { try { const t = I[fn](curLang(), e); if (t) return t; } catch (err) { /* fall back */ } }
    return fallbackKey ? T(fallbackKey) : '';
  }
  function mumuMood(m, t) { if (world.mumu) { world.mumu.mood = m; world.mumu.moodT = t; } }
  function askText(e) {
    const I = PC.I18N;
    if (I && I.ask) { try { return I.ask(curLang(), e.promptKey, Object.assign({ child: S.name || '' }, e.params || {}), { next: !e.first && e.step > 0 }); } catch (err) { /* fall back */ } }
    return T(e.promptKey, e.params || {});
  }
  const colorOf = th => (th && th.color) || (th && (th.kind === 'bunch' || th.kind === 'eggs') ? 'blue' : th && th.kind === 'animal' ? 'green' : 'orange');

  function onEvent(e) {
    switch (e.type) {
      case 'level': {
        const wi = (e.weather != null ? e.weather : e.level) % 4;
        weather.setWeather(wi, {});
        PC.Audio.setMood(wi); PC.Audio.play('chapter');
        PC.UI.setDots(world.roundsPerLevel || 4, 0);
        speak(T('ui.chapter', { n: e.level + 1 }) + '. ' + T('topic.' + e.topic), { interrupt: e.level === 0 });   // queued after the chapter's praise
        speak(T('weather.' + wi));   // queued after the chapter name
        PC.UI.say(T('topic.' + e.topic));
        render.prewarm(world.layout, wi);
        break;
      }
      case 'round': {
        PC.UI.fadeBubble(false);
        stats.rounds++; idleSaid = 0; lastAsk = null; lastPromptText = '';
        PC.UI.setDots(world.roundsPerLevel || 4, e.round % (world.roundsPerLevel || 4));
        PC.UI.say(T('enter'));   // shown, not spoken: the prompt follows in a second
        break;
      }
      case 'boardIn': PC.Audio.play('paper'); break;               // the picture is set in its cloud frame
      case 'wave': PC.Audio.play('balloon'); break;                 // the balloon tug floats in: burner fwoosh + ding-ding
      case 'parked': PC.Audio.play('clunk'); break;                 // the train stops
      case 'pieceLand': break;                                      // (the clunk covers every piece settling in the cloud)
      case 'hayPuff': if (weather.burst) weather.burst(e.x, e.y, { kind: 'hay', n: e.kind === 'pickup' ? 7 : 5 }); break;
      case 'peg': PC.Audio.play('fluff', { soft: e.kind === 'tap' }); break;   // back in the cloud (never a mistake)
      case 'trainOut': {                                            // the balloon dings and floats away
        PC.Audio.play('ding');
        if (!speaking()) { const to = T('train.out'); PC.UI.say(to); speak(to); }
        break;
      }
      case 'ask': {
        lastAsk = e; idleSaid = 0; PC.UI.fadeBubble(false);
        const txt = askText(e);
        lastPromptText = txt;
        PC.UI.say(txt); speakPrompt(txt, { priority: true });
        break;
      }
      case 'pickup': {
        stats.pickups++;
        PC.Audio.play('pickup', { color: colorOf(e.thing) });   // cloud poof + pop + rope creak
        const now = performance.now();
        // the piece's name — not for the ASKED piece (the placed line names it a moment later; playtest P2-2), never over a protected prompt, not twice within 2 s
        const oneEgg = e.thing && (e.thing.kind === 'eggs' || e.thing.kind === 'bunch') && e.thing.n === 1;   // 'One raindrop!' is said when it fits
        if (!oneEgg && !e.asked && canInterrupt() && !correcting() && !(lastNamed.id === e.id && now - lastNamed.t < 2000)) {
          lastNamed = { id: e.id, t: now };
          speak(line('sayPickup', ev2(e)), { interrupt: true });
        }
        break;
      }
      case 'tapPiece': {
        stats.taps++;
        PC.Audio.play('hop');
        const now = performance.now();
        if (canInterrupt() && !correcting() && !(lastNamed.id === e.id && now - lastNamed.t < 1200)) { lastNamed = { id: e.id, t: now }; speak(line('sayTap', ev2(e)), { interrupt: true }); }
        break;
      }
      case 'placed': {
        stats.correct++;
        promptUntil = 0; pendingPrompt = null; correction = null; correctionUntil = 0;   // the fit answers the correction
        PC.Audio.play('snap', { color: colorOf(e.thing) });
        render.burst('sparkles', e.x, e.y, { n: 14, color: e.thing && e.thing.color });
        render.burst('ring', e.x, e.y, { size: 150, rgb: '255,236,170' });
        if (weather.burst) weather.burst(e.x, e.y, { kind: 'sparkle', n: 6 });
        // Mumu named this piece at pickup a moment ago: a short "Click! It fits!" (colours / shapes / size / animals; counting,
        // letters and maths keep their long lines) — playtest P3-1
        const named = lastNamed.id === e.id && performance.now() - lastNamed.t < 8000;
        const txt = line('sayPlaced', Object.assign(ev2(e), { named }), 'praise');
        speak(txt, { interrupt: true });
        // a count run ("One, two, three raindrops!") is the most important line of the round: nothing may cut it
        if (e.count) promptUntil = performance.now() + Math.max(900 + 600 * (e.count.n || 1), lineMs(txt) + 600);   // VI lines run longer (playtest P2-1)
        break;
      }
      case 'count': {   // the world lights raindrop / dot i: a rising chime + the numeral (the words are the placed line's run)
        stats.counts++;
        PC.Audio.play('count', { i: e.i });
        const p = pieceOf(e.id);
        render.burst('count', e.x, e.y - ((p && p.size) || 110) * 0.72, { n: e.i });
        break;
      }
      case 'stepDone': if (!e.last) PC.Audio.play('stepDone'); break;
      case 'nearMiss': {
        stats.nearMiss++;
        PC.Audio.play('hm'); PC.Audio.play('whoosh');
        const nt = T('nearMiss');
        correct(nt, { interrupt: canInterrupt() }); protect(nt);
        break;
      }
      case 'wrong': {
        stats.wrong++;
        PC.Audio.play('boing');
        render.burst('ring', e.x, e.y, { size: 120 });
        if (world.mumu && world.mumu.mood !== 'oops') mumuMood('oops', 1.2);
        const now = performance.now();
        if (now - lastWrongSay > 1500) { lastWrongSay = now; const wt = line('sayWrong', ev2(e), 'hint'); correct(wt, { interrupt: canInterrupt() }); protect(wt); }
        break;
      }
      case 'home': stats.home++; PC.Audio.play('whoosh'); break;
      case 'soft': PC.Audio.play('pat'); break;
      case 'hint': {
        stats.hints++;
        PC.Audio.play('hint');
        if (!e.idle) correct(T('hint'));   // queued: the feedback line goes first; protected from the next pickup name
        break;
      }
      case 'assist': stats.assists++; PC.Audio.play('hint'); correct(T('hint')); break;
      case 'idle':
        if (++idleSaid <= 4) speak(T('idle') + ' ' + currentPrompt());   // then stay quiet: maybe nobody is there
        else if (idleSaid >= 5 && !bot) pause();   // ≈ 2 min without a touch: nobody is playing — pause
        break;
      case 'pokeMumu': {
        // never restart the prompt while Mumu is still saying it
        if (speaking() && lastSpoken === lastPromptText) { mumuMood('idle', 0); break; }
        const since = performance.now() - promptStart;
        const stuck = pendingPrompt && since > 6000;   // the prompt never started (no voice / dropped): don't wait forever
        if (since > 3000 && (!pendingPrompt || stuck)) repeatPrompt();
        else if (world.mumu && world.mumu.mood === 'talk') mumuMood('idle', 0);   // no line follows: no silent mouth flaps
        break;
      }
      case 'roundDone': {
        const n = e.stars || 1, B = world.layout && world.layout.board;
        const fx = B ? B.x + B.w / 2 : view.W / 2, fy = B ? B.y + B.h * 0.4 : view.H * 0.45;
        PC.Audio.play('complete');
        for (let i = 0; i < n; i++) {
          render.burst('star', fx + (i - (n - 1) / 2) * 70, fy, { delay: 0.15 + i * 0.22, onDone: () => { shownStars++; PC.UI.setStars(shownStars, true); PC.Audio.play('star', { i }); } });
        }
        PC.UI.setDots(world.roundsPerLevel || 4, ((e.round != null ? e.round : world.round) % (world.roundsPerLevel || 4)) + 1);
        // ONE spoken line (queued, never cutting the last count run): the praise. "The picture is done — look, it moves!" is
        // only shown in the bubble (playtest P2-3 C: two lines made the praise go stale and get dropped)
        PC.UI.say(T('alive'));
        const now = performance.now();
        if (now - lastPraise > 1200) { lastPraise = now; speak(T(e.stars >= 3 ? 'great' : 'praise')); }
        break;
      }
      case 'alive': {
        PC.Audio.play('alive');
        const B = world.layout && world.layout.board;
        if (B) for (let i = 0; i < 3; i++) render.burst('sparkles', B.x + B.w * (0.2 + 0.3 * i), B.y + B.h * 0.3, { n: 6 });
        break;
      }
      case 'ooh': {
        stats.oohs++;
        PC.Audio.play('ooh');
        render.burst('puff', e.x + 20, e.y, { n: 6, vx: 80 });
        if (!speaking()) speak(T('ooh'));   // the bark carries it; only when nothing else is being said
        break;
      }
      case 'poof': PC.Audio.play('poof'); render.burst('puff', e.x, e.y, { n: 8 }); render.burst('sparkles', e.x, e.y, { n: 6 }); break;
      case 'boardOut': PC.Audio.play('fwip'); if (!speaking()) { const rt = T('rollup'); PC.UI.say(rt); speak(rt); } break;
      case 'plant': {   // the bamboo seed lands on the cloud meadow: pop + a growing chime, a few petals; the line never cuts the next prompt
        PC.Audio.play('plant');
        if (weather.burst) weather.burst(e.x, e.y - 20, { kind: 'petals', n: 6 });
        render.burst('sparkles', e.x, e.y - 30, { n: 6 });
        const pt = T('plant'); PC.UI.say(pt);
        if (!speaking()) speak(pt);
        break;
      }
      case 'bloomWave': {   // the finale: each bamboo sways with a chime, left → right (no words)
        PC.Audio.play('chime', { i: e.k || 0 });
        render.burst('sparkles', e.x, e.y - 50, { n: 4 });
        break;
      }
      case 'bloom': PC.Audio.play('grow'); break;                   // the giant bamboo shoot starts rising
      case 'bloomOpen': {
        PC.Audio.play('bloom');
        const cp = render._bloomPos || { x: e.x, y: e.y };
        if (weather.burst) weather.burst(cp.x, cp.y, { kind: 'petals', n: 18 });
        render.burst('sparkles', cp.x, cp.y, { n: 24, color: '#F2C14E' });
        speak(T('bloom'), { interrupt: true });
        speak(T('session.done', { stars: world.stars || 0 }));
        break;
      }
      case 'chick':
        PC.Audio.play('baa');
        if (canInterrupt()) speak(T('surprise.chick'));
        break;
      case 'chickTap':
        stats.chickTaps++;
        PC.Audio.play('baa', { flap: true });
        if (weather.burst) weather.burst(e.x, e.y - 40, { kind: 'sparkle', n: 8 });
        { const now = performance.now(); if (now - lastChickSay > 2000 && canInterrupt()) { lastChickSay = now; speak(T('chick.tap'), { interrupt: true }); } }
        break;
      case 'bubbles':
        PC.Audio.play('spout'); PC.Audio.play('bubbles', { n: 3 });
        if (canInterrupt()) speak(T('surprise.bubbles'));
        break;
      case 'bubblePop': {
        stats.bubblePops++;
        PC.Audio.play('pop');
        render.burst('sparkles', e.x, e.y, { n: 8 });
        const now = performance.now();
        if (now - lastPopSay > 2000 && canInterrupt()) { lastPopSay = now; speak(T('bubble.pop'), { interrupt: true }); }
        break;
      }
      case 'talk': PC.UI.fadeBubble(false); PC.UI.say(''); PC.UI.setDots(world.roundsPerLevel || 4, world.roundsPerLevel || 4); openTalk(e.talk || world.talk); break;
      case 'talkAsk': {   // no answer yet: ask again, and from the 2nd re-ask glow the right answer
        const tk = e.talk || world.talk;
        if (tk && e.n <= 3) speak(T(tk.promptKey, tk.params || {}), { priority: true, interrupt: true });
        if (tk && (e.n >= 2 || e.glowAnswer)) PC.UI.glowTalk(tk.answerId || tk.answer);
        break;
      }
      case 'talkResult': {
        stats.talks++; if (e.correct) stats.talkRight++;
        PC.UI.markTalk(e.choiceId, e.answerId);
        const ans = (world.talk && world.talk.choices.find(c => c.id === e.answerId)) || {};
        if (e.auto) { speak(PC.I18N.talkWrong ? PC.I18N.talkWrong(curLang(), ans) : T('talk.wrong.any'), { interrupt: true }); break; }
        if (e.correct) {
          PC.Audio.play('talkRight');
          render.burst('star', view.W / 2, view.H / 2, { onDone: () => { shownStars++; PC.UI.setStars(shownStars, true); PC.Audio.play('star'); } });
          speak(T('talk.right'), { interrupt: true });
        } else {
          PC.Audio.play('soft');
          speak(PC.I18N.talkWrong ? PC.I18N.talkWrong(curLang(), ans) : T('talk.wrong.any'), { interrupt: true });
        }
        break;
      }
      case 'levelDone':
        PC.Audio.play('level'); PC.UI.say('');
        if (mode === 'talk') { mode = 'play'; PC.UI.only(); }
        $('stage').classList.remove('talking');
        speak(T('great'));
        break;
      case 'sessionDone': {
        PC.Audio.play('fanfare');
        if (weather.setParty) weather.setParty(true);
        render.setGallery(e.pictures || world.pictures);
        render.burst('confetti', 0, 0);
        progress.totalStars += e.stars || 0; progress.sessions++;
        PC.Storage.setJSON('progress', progress);
        shownStars = e.stars || shownStars; PC.UI.setStars(shownStars);
        $('doneStars').textContent = e.stars || 0;
        $('doneTitle').textContent = T('session.done', { stars: e.stars || 0 }).replace(/(\d+) (\S+)/, '$1\u00a0$2');   // keep "39 stars" together
        PC.UI.say(T('party'));   // shown only: 'bloom' + 'session.done' are spoken when the bloom opens (playtest P2-1)
        mode = 'done';
        PC.UI.only('scrDone'); PC.UI.show('hud', false); PC.UI.say('');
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
    const canMic = S.mic && PC.Voice && PC.Voice.canListen && PC.Voice.canListen() && !FLAGS.bot;
    PC.UI.openTalk(talk, curLang(), id => { PC.Audio.play('click'); world.talkAnswer(id); }, canMic, curAge());
    const q = T(talk.promptKey, talk.params || {});
    speakPrompt(T('talk.intro') + ' ' + q, { priority: true });   // queued after the round's praise, not cutting it off
  }
  function listen() {
    const talk = world.talk;
    if (!talk || world.state !== 'talk' || !PC.Voice || !PC.Voice.canListen()) return;
    if (PC.Voice.stop) PC.Voice.stop();
    PC.Audio.play('listen');
    PC.UI.setListening(true, T('ui.listening'));
    const choices = talk.choices.map(c => ({ id: c.id, words: PC.I18N.choiceWords ? PC.I18N.choiceWords(curLang(), c) : [] }));
    PC.Voice.listen({ lang: curLang(), choices, timeoutMs: 6000 }).then(res => {
      PC.UI.setListening(false, T('ui.tapOrSay'));
      if (world.state !== 'talk') return;
      if (res && res.id != null) world.talkAnswer(res.id);
      else if (res && res.reason === 'not-allowed') { $('btnMic').classList.add('hidden'); speak(T('ui.micDenied')); }
      else speak(T('ui.tapOrSay'));
    }).catch(() => PC.UI.setListening(false, T('ui.tapOrSay')));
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
    if (near !== bubbleFaded) { bubbleFaded = near; PC.UI.fadeBubble(near); }
    if (!p || p.state !== 'held' || !(dt > 0)) { swishPrev = null; return; }
    if (swishPrev && swishPrev.id === p.id) {
      const v = Math.hypot(p.x - swishPrev.x, p.y - swishPrev.y) / dt;
      if (v > 900) PC.Audio.play('swish');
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
      if (world.seed && !seedSeen) PC.Audio.play('whee');           // the seed flies off the turned page
      seedSeen = !!world.seed;
    }
    weather.update(dt * Math.min(speed, 4), {});
    const sp = speaking();
    PC.Audio.duck(sp);
    if (PC.Audio.tick) PC.Audio.tick(dt);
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
    PC.Audio.play('click');
    mumuMood('talk', 1.0);
    if (!lastAsk && !(world.prompt && world.prompt())) return;
    const cp = currentPrompt(); promptUntil = 0; speakPrompt(cp, { interrupt: true });
  }

  function bindUI() {
    PC.Input.kidProof();
    // Input passes two NUMBERS in logical px (never a point object) — VOICE §4
    inputCancel = PC.Input.attach($('game'), {
      toLogical,
      down: (x, y) => { if (mode === 'play' && !bot) world.pointerDown(x, y); },   // a tray piece lifts at once; chick / bubbles react on the press
      move: (x, y) => { if (mode === 'play' && !bot) world.pointerMove(x, y); },   // every move: the piece follows on its spring
      up: (x, y) => { if (mode === 'play' && !bot) world.pointerUp(x, y); },       // release: snap / near miss / wrong / home; a quick tap names it
      cancel: () => { if (world.cancelDrag) world.cancelDrag(); }
    });
    const unlock = () => { PC.Audio.unlock(); if (PC.Voice) PC.Voice.unlock(); };
    ['touchend', 'click', 'keydown'].forEach(ev => document.addEventListener(ev, unlock, { capture: true, passive: true }));

    // iOS: the voice and audio must be unlocked synchronously inside the Play tap (VOICE §3)
    $('btnPlay').addEventListener('click', () => { unlock(); PC.Audio.play('click'); startGame(); });
    $('bubble').addEventListener('click', repeatPrompt);
    $('btnPause').addEventListener('click', () => { PC.Audio.play('click'); pause(); });
    $('btnResume').addEventListener('click', () => { PC.Audio.play('click'); resume(); });
    $('btnHome').addEventListener('click', () => { PC.Audio.play('click'); goTitle(); });
    $('btnAgain').addEventListener('click', () => { unlock(); PC.Audio.play('click'); startGame(); });
    $('btnDoneHome').addEventListener('click', () => { PC.Audio.play('click'); goTitle(); });
    $('btnMic').addEventListener('click', listen);
    // volume: settings slider + big − / + in the pause menu
    $('optVolume').addEventListener('input', () => { S.volume = +$('optVolume').value / 100; saveSettings(); applyAudio(); });
    $('optVolume').addEventListener('change', () => PC.Audio.play('pop'));
    const vstep = d => { S.volume = Math.max(0, Math.min(1, Math.round(((S.volume == null ? 1 : S.volume) + d) * 20) / 20)); saveSettings(); applyAudio(); PC.Audio.play('pop'); };
    $('btnVolDown').addEventListener('click', () => vstep(-0.1));
    $('btnVolUp').addEventListener('click', () => vstep(0.1));
    document.querySelectorAll('[data-lang]').forEach(b => b.addEventListener('click', () => {
      S.lang = b.dataset.lang; langOverride = null; saveSettings(); PC.UI.applyLang(curLang()); applyAudio(); PC.UI.setTitleInfo(progress.totalStars, curAge(), curLang());
      updateVoiceInfo();
      PC.Audio.play('click');
      if (mode === 'title') speak(T('ui.welcome'), { interrupt: true });
    }));
    // parent gate: hold the gear for 2 s
    const gear = $('btnParents');
    PC.Input.holdButton(gear, 2000, () => { gear.style.setProperty('--p', 0); openSettings(); },
      p => { gear.style.setProperty('--p', p); gear.classList.toggle('holding', p > 0); });
    gear.addEventListener('click', () => { gear.classList.add('tip'); setTimeout(() => gear.classList.remove('tip'), 1600); });
    PC.UI.bindSettings(S, k => {
      saveSettings();
      if (k === 'sfx' || k === 'music' || k === 'voice') applyAudio();
      if (k === 'age') { ageOverride = null; PC.UI.setTitleInfo(progress.totalStars, curAge(), curLang()); }
      if (k === 'name' && PC.I18N.setChild) PC.I18N.setChild(S.name);
    }, curAge);
    $('btnSettingsDone').addEventListener('click', () => { PC.Audio.play('click'); PC.UI.only('scrTitle'); PC.UI.setTitleInfo(progress.totalStars, curAge(), curLang()); });

    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', () => setTimeout(applySize, 250));
    if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { pause(); PC.Audio.suspend(); if (PC.Voice) PC.Voice.stop(); }
      else PC.Audio.resume();
    });
    window.addEventListener('blur', () => { if (world && world.cancelDrag) world.cancelDrag(); });
  }
  function openSettings() {
    PC.Audio.play('click');
    PC.UI.refreshSettings();
    updateVoiceInfo();
    PC.UI.only('scrSettings');
  }
  function updateVoiceInfo() {
    if (!PC.Voice) return;
    const has = PC.Voice.hasVoice ? PC.Voice.hasVoice(curLang()) : false;
    const nm = PC.Voice.voiceName ? PC.Voice.voiceName(curLang()) : '';
    const mic = PC.Voice.canListen && PC.Voice.canListen();
    const v = has ? (curLang() === 'vi' ? 'Giọng đọc: ' : 'Voice: ') + (nm || '✓') : T('ui.voiceMissing');
    const m = mic ? '' : ' · ' + T('ui.micUnsupported');
    PC.UI.setVoiceInfo(v + m);
  }

  /* ---------- test hooks (DESIGN §5.5) — live getters via defineProperties (never Object.assign) ---------- */
  function hooks() {
    const pt = p => (p ? { x: view.left + p.x * view.s, y: view.top + p.y * view.s } : null);
    const circ = c => (c ? { x: view.left + c.x * view.s, y: view.top + c.y * view.s, r: (c.r || 0) * view.s } : null);
    const box = b => (b ? { x: view.left + b.x * view.s, y: view.top + b.y * view.s, w: (b.w || 0) * view.s, h: (b.h || 0) * view.s } : null);
    const prev = PC.debug || {};
    PC.debug = prev;
    Object.defineProperties(prev, Object.getOwnPropertyDescriptors({
      get world() { return world; }, get weather() { return weather; }, get mode() { return mode; }, stats, events: eventLog,
      get bot() { return bot; },
      voiceLog: (PC.Voice && PC.Voice.log) || prev.voiceLog || [],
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
      setBot(on, skill) { bot = on ? new PC.Bot(world, { skill: skill == null ? FLAGS.botSkill : skill, seed: 7 }) : null; },
      setAutoRestart(on) { autoRestart = !!on; },
      gotoLevel(i) { world.startLevel(i); },
      view: () => view, render: () => render,
      pieceScreen(id) { return circ(world.pieceHit ? world.pieceHit(id) : null); },
      slotScreen(id) { return pt(world.slotDrop ? world.slotDrop(id) : null); },
      slotZoneScreen(id) { return box(world.slotZone ? world.slotZone(id) : null); },
      boardScreen() { return box(world.boardZone ? world.boardZone() : null); },
      mumuScreen() { return box(world.mumuHit ? world.mumuHit() : null); },   // centre x, y + w, h
      chickScreen() { return circ(world.chickHit ? world.chickHit() : null); },
      bubbleScreen() { return circ(world.bubbleHit ? world.bubbleHit() : null); },
      answer() { return world.answer ? world.answer() : null; },
      toScreen(x, y) { return { x: view.left + x * view.s, y: view.top + y * view.s }; },
      audio: () => PC.Audio
    }));
  }

  /* ---------- boot ---------- */
  async function boot() {
    await PC.Storage.init();
    S = Object.assign({}, DEF, PC.Storage.getJSON('settings', {}));
    Object.assign(progress, PC.Storage.getJSON('progress', {}));
    PC.UI.applyLang(curLang());
    if (PC.I18N && PC.I18N.setChild) PC.I18N.setChild(S.name);
    if (PC.Voice) { PC.Voice.init({ lang: curLang(), enabled: voiceOn(), speed }); const prevStart = PC.Voice.onStart; PC.Voice.onStart = d => { onVoiceStart(d); if (prevStart) prevStart(d); }; }
    render = new PC.Renderer($('game')); PC.render = render;
    world = new PC.World({ seed: FLAGS.seed != null ? FLAGS.seed : (Date.now() & 0x7fffffff), age: curAge(), lang: curLang() });
    weather = new PC.Weather({ width: 960, height: 720, seed: 11 });
    hooks();
    bindUI();
    applySize();
    weather.setWeather(0, { instant: true });
    await PC.Assets.load();
    render.prewarm(world.layout, 0);
    applyAudio();
    if (FLAGS.bot) bot = new PC.Bot(world, { skill: FLAGS.botSkill, seed: 7 });
    PC.UI.only('scrTitle');
    PC.UI.setTitleInfo(progress.totalStars, curAge(), curLang());
    mode = 'title';
    requestAnimationFrame(frame);
    if (FLAGS.autostart) startGame();
    if (PC.Voice && PC.Voice.onVoicesChanged) PC.Voice.onVoicesChanged(updateVoiceInfo);
  }
  window.addEventListener('DOMContentLoaded', () => boot().catch(e => { console.error(e); }));
})(window.PC = window.PC || {});
