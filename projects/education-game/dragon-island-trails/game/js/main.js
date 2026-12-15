/* DT main (Bon's Treasure Trails) — boots the game, sizes the canvas for any phone/tablet shape, runs the loop and turns
 * world events (trace a dashed route on the treasure map — the trace IS the choice — Bon flies above the finger breathing
 * a sparkle trail, a flag pops up / a shape island fills / gold coins count up / an island animal jumps, a sparkle comet
 * lights a lantern on the pier rope, Bon's loop-the-loop firework) into voice, sound, effects
 * and UI (docs/VOICE.md §1). Touches reach the world only through DT.Input (HUD / menus never reach the canvas); a trace
 * is fed as continuous moves (world.pointerDown / Move / Up). */
(function (DT) {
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
  // content gives a trace prompt `what` as a name kind ('stroke' | 'shape' | 'number' | 'letter') + `value`; i18n phrases an
  // object {nameKind, nameValue} ("Let's pipe the star!") but would print a bare string as is ("pipe shape")
  const promptParams = (key, p) => (p && /^p\./.test(key) && typeof p.what === 'string' && p.value != null ? Object.assign({}, p, { what: { nameKind: p.what, nameValue: p.value } }) : p);
  const T1 = (key, p) => (DT.I18N ? DT.I18N.t(curLang(), key, Object.assign({ child: S.name || '' }, promptParams(key, p) || {})) : key);
  // never the same wording twice in a row: re-roll a variant that repeats the line just spoken
  const T = (key, p) => { let r = T1(key, p); for (let k = 0; k < 3 && r && r === lastSpoken; k++) r = T1(key, p); return r; };

  /* ---------- settings (URL flags never saved) ---------- */
  const DEF = { age: 4, lang: (navigator.language || 'en').toLowerCase().startsWith('vi') ? 'vi' : 'en', name: '', sfx: true, music: true, voice: true, mic: true, volume: 1 };
  let S = Object.assign({}, DEF);
  let langOverride = FLAGS.lang === 'vi' || FLAGS.lang === 'en' ? FLAGS.lang : null;   // URL ?lang= is session-only
  const curLang = () => langOverride || S.lang;
  let ageOverride = FLAGS.age || null;           // URL ?age= is session-only; a parent's pick wins
  const curAge = () => ageOverride || S.age;
  const saveSettings = () => DT.Storage.setJSON('settings', S);
  const progress = { totalStars: 0, sessions: 0 };

  let world, weather, render, bot = null, inputCancel = null;
  let mode = 'loading';            // loading | title | play | paused | talk | done
  let speed = FLAGS.speed, autoRestart = FLAGS.autorestart;
  let view = { W: 960, H: 720, s: 1, left: 0, top: 0, ins: { top: 0, right: 0, bottom: 0, left: 0 } };
  const stats = { sessions: 0, rounds: 0, correct: 0, wrong: 0, nameTaps: 0, traces: 0, strokes: 0, counts: 0, flowers: 0, splashes: 0, talks: 0, talkRight: 0, hints: 0, assists: 0, offPath: 0, frames: 0, slowFrames: 0 };
  // -1e9: a line in the first seconds after page load is not rate-limited
  let promptUntil = 0, lastWrongSay = -1e9, lastSoftSay = -1e9, lastOffSay = -1e9, lastPauseSay = -1e9, idleSaid = 0, shownStars = 0, lastPraise = -1e9;
  let progressSaid = false, assistSaid = false, splashSaid = false, traceStartSaid = false, moleSaid = false, butterflySaid = false, strokeSaid = false;
  let pauseAt = 0;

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
    // rotation mid-trace: the finger's old logical point is meaningless now (the trace keeps its progress)
    if (world && (prev.W !== view.W || prev.H !== view.H)) { if (inputCancel && inputCancel.cancel) inputCancel.cancel(); if (world.cancelDrag) world.cancelDrag(); }
    const rs = renderScale();
    const c = $('game');
    c.style.width = view.cssW + 'px'; c.style.height = view.cssH + 'px';
    c.style.left = view.left + 'px'; c.style.top = view.top + 'px';
    render.resize(view.W, view.H, rs);
    world.cfg.cssPx = 1 / view.s;   // the lantern rope's clearance under the bubble in real CSS px
    world.setViewport(view.W, view.H, view.ins);
    placeBubble();
    world.hudKeep = measureHud();                   // the real HUD (CSS px) may reach lower than the logical keep-out
    world.setViewport(view.W, view.H, view.ins);
    // playtest P1: a tap / a wrong slide in real millimetres, not logical px (a phone's logical px are tiny)
    world.cfg.nameTapMove = Math.max(24, 26 / view.s); world.cfg.wrongSlide = Math.max(36, 34 / view.s);
    weather.resize(view.W, view.H, world.layout && world.layout.groundY, world.layout && world.layout.keep);
    render.syncWeather(weather, world.layout);
    placeBubble();
    updateHudStarTarget();
  }
  function placeBubble() {
    const B = world.layout && world.layout.bubble;
    if (!B) return;
    const r = { x: view.left + B.x * view.s, y: view.top + B.y * view.s, w: B.w * view.s, h: B.h * view.s };
    // the HUD is sized in CSS px, the bubble in logical px: keep them apart on narrow screens
    const hud = $('hud').getBoundingClientRect();
    if (hud.width > 0 && r.x + r.w > hud.left - 10 && r.y < hud.bottom) {
      const roomRight = hud.left - 12 - r.x;
      if (roomRight >= 220) r.w = roomRight;
      else { r.y = hud.bottom + 8; r.w = Math.min(window.innerWidth - r.x - 12 - view.ins.right * view.s, 560); }
    }
    DT.UI.placeBubble(r);
  }
  function updateHudStarTarget() {
    const p = DT.UI.hudStarPoint();
    if (p.x || p.y) render.hudStar = { x: (p.x - view.left) / view.s, y: (p.y - view.top) / view.s };
  }
  let resizeT = 0;
  function onResize() { clearTimeout(resizeT); resizeT = setTimeout(applySize, 120); }

  /* ---------- voice ---------- */
  const voiceOn = () => S.voice && !FLAGS.novoice && speed <= 1.01 && !FLAGS.mute;
  function speak(text, opt) {
    if (!text) return null;
    lastSpoken = text;
    return DT.Voice ? DT.Voice.say(text, opt || {}) : null;
  }
  function applyAudio() {
    DT.Audio.setOptions({ sfx: S.sfx, music: S.music, muted: FLAGS.mute, volume: S.volume == null ? 1 : S.volume });
    if (DT.Voice) { DT.Voice.setLang(curLang()); DT.Voice.setEnabled(voiceOn()); if (DT.Voice.setVolume) DT.Voice.setVolume(S.volume == null ? 1 : S.volume); }
    const vl = $('volLevel'); if (vl) vl.textContent = Math.round((S.volume == null ? 1 : S.volume) * 100) + '%';
    const vs = $('optVolume'); if (vs && document.activeElement !== vs) vs.value = Math.round((S.volume == null ? 1 : S.volume) * 100);
  }
  // the instruction is the most important line: praise / hint lines must not cut it off
  let pendingPrompt = null, promptStart = 0;
  function speakPrompt(txt, opt) {
    // guard until the prompt has started AND finished: queued praise must not cut it off
    pendingPrompt = txt || null; promptStart = performance.now();
    promptUntil = performance.now() + 6000 + 72 * (txt || '').length;
    const p = speak(txt, opt);
    // the line ended (or was dropped / failed / interrupted) without ever starting: lift the guard so a Bon tap repeats it
    if (p && p.then) p.then(() => { if (pendingPrompt === txt) { pendingPrompt = null; promptUntil = Math.min(promptUntil, performance.now() + 300); } }, () => {});
    if (!voiceOn()) { pendingPrompt = null; promptUntil = performance.now() + 300 + 72 * (txt || '').length; }
  }
  function onVoiceStart(display) {
    if (pendingPrompt && display === pendingPrompt) { promptStart = performance.now(); promptUntil = promptStart + 300 + 72 * display.length; pendingPrompt = null; }
  }
  const canInterrupt = () => performance.now() > promptUntil;
  /** feedback lines (pick / wrong / needPick / offPath …) may interrupt — but never the prompt while it is protected */
  const feedback = (txt) => speak(txt, { interrupt: canInterrupt() });

  /* ---------- game flow ---------- */
  function resetRoundVoice() { progressSaid = false; assistSaid = false; splashSaid = false; moleSaid = false; butterflySaid = false; }
  function startGame() {
    DT.Audio.unlock();
    world.setAge(curAge()); world.setLang(curLang());
    world.lastTopics = DT.Storage.getJSON('lastTopics', null);   // chapters rotate between sessions
    world.newSession({ lastTopics: world.lastTopics });
    if (world.levels) DT.Storage.setJSON('lastTopics', world.levels);
    if (FLAGS.level != null) world.startLevel(Math.max(0, Math.min(3, FLAGS.level | 0)));
    shownStars = 0; DT.UI.setStars(0); lastAsk = null; lastPromptText = ''; traceStartSaid = false; resetRoundVoice();
    if (weather.setParty) weather.setParty(false);
    mode = 'play';
    $('stage').classList.remove('talking');
    DT.UI.only(); DT.UI.show('hud'); DT.UI.say('');
    DT.Audio.setMood(world.level || 0); DT.Audio.startMusic();
    applyAudio();
    stats.sessions++;
    requestAnimationFrame(() => { updateHudStarTarget(); applySize(); });
  }
  function goTitle() {
    mode = 'title';
    $('stage').classList.remove('talking');
    if (DT.Voice) DT.Voice.stop();
    DT.Audio.stopMusic();
    DT.UI.only('scrTitle'); DT.UI.show('hud', false); DT.UI.say('');
    DT.UI.setTitleInfo(progress.totalStars, curAge(), curLang());
    weather.setWeather(0, {}); if (weather.setParty) weather.setParty(false);
  }
  function pause() {
    if (mode !== 'play' && mode !== 'talk') return;
    mode = 'paused';
    if (inputCancel && inputCancel.cancel) inputCancel.cancel();
    if (world.cancelDrag) world.cancelDrag();
    if (DT.Voice) { DT.Voice.stop(); if (DT.Voice.stopListening) DT.Voice.stopListening(); }
    DT.Audio.setFlow(false);
    DT.Audio.stopMusic();
    DT.UI.only('scrPause');
  }
  function resume() {
    if (mode !== 'paused') return;
    mode = world.state === 'talk' ? 'talk' : 'play';
    idleSaid = 0;   // a returning child gets the nudges again before the next auto-pause
    if (world.resetNudges) world.resetNudges();
    DT.UI.only(mode === 'talk' ? 'scrTalk' : undefined);
    DT.Audio.startMusic();
    // say the question again so a returning child knows what to do
    if (mode === 'talk' && world.talk) speak(T(world.talk.promptKey, world.talk.params || {}), { priority: true });
    else if (world.state === 'round' && world.phase === 'trace') setTimeout(repeatPrompt, 300);
  }

  let lastPromptText = '';
  function currentPrompt() {   // prompts have several wordings: repeat the one Bon said, word for word
    if (lastPromptText) return lastPromptText;
    const p = world.prompt ? world.prompt() : null;
    return p ? T(p.promptKey, p.params || {}) : '';
  }
  function handleEvents() {
    const evs = world.drainEvents();
    for (const e of evs) onEvent(e);
  }
  let lastAsk = null;
  const step = () => world.stepInfo || null;
  // the event + what main knows: the chapter topic and the step's params (for "2 + 3 is five!")
  function ev2(e) {
    const s = step();
    return Object.assign({ topic: world.topic, params: s ? s.params : (lastAsk && lastAsk.params) }, e);
  }
  function line(fn, e, fallbackKey) {
    const I = DT.I18N;
    if (I && typeof I[fn] === 'function') { try { const t = I[fn](curLang(), e); if (t) return t; } catch (err) { /* fall back */ } }
    return fallbackKey ? T(fallbackKey) : '';
  }
  const pathOf = id => (world.paths || []).find(p => p.id === id) || {};
  const colHex = c => (DT.PALETTE && DT.PALETTE[c] ? DT.PALETTE[c].base : c);
  function bonMood(m, t) { if (world.bon) { world.bon.mood = m; world.bon.moodT = t; } }

  function onEvent(e) {
    const now = performance.now();
    switch (e.type) {
      case 'level': {
        const wi = e.weather != null ? e.weather : e.level % 4;
        weather.setWeather(wi, {});
        DT.Audio.setMood(wi); DT.Audio.play('chapter');
        DT.UI.setDots(world.roundsPerLevel || 4, 0);
        speak(T('ui.chapter', { n: e.level + 1 }) + '. ' + T('topic.' + e.topic), { interrupt: true });
        speak(T('weather.' + (wi % 4)));   // "Sunny day on Dragon Rock!" — queued after the chapter name
        DT.UI.say(T('topic.' + e.topic));
        render.prewarm(world.layout, wi);
        traceStartSaid = false;
        break;
      }
      case 'round': {
        DT.UI.fadeBubble(false);
        stats.rounds++; idleSaid = 0; lastAsk = null; lastPromptText = ''; resetRoundVoice();
        DT.UI.setDots(world.roundsPerLevel || 4, e.round % (world.roundsPerLevel || 4));
        DT.UI.say(T('enter'));   // shown, not spoken: the prompt follows in a second
        break;
      }
      case 'pathPop': DT.Audio.play('plip', { f: 1100 + Math.random() * 500, vol: 0.07 }); break;
      case 'ask': {
        lastAsk = e; idleSaid = 0; assistSaid = false; progressSaid = false; strokeSaid = false;
        const txt = T(e.promptKey, e.params || {});
        lastPromptText = txt;
        DT.UI.say(txt); speakPrompt(txt, { priority: true });
        if (!traceStartSaid && curAge() <= 4 && !/dashes|gold star|các vạch|ngôi sao vàng/i.test(txt)) { traceStartSaid = true; speak(T('trace.start')); }   // queued after the prompt
        break;
      }
      case 'nameTap': {
        stats.nameTaps++;
        DT.Audio.play('plip', { f: e.right ? 1500 : 1000 });
        if (now - lastWrongSay > 1500) { lastWrongSay = now; feedback(line('sayNameTap', Object.assign(ev2(e), pathOf(e.id), { right: e.right }), 'trace.go')); }
        if (e.right) promptUntil = 0;
        break;
      }
      case 'wrong': {
        stats.wrong++;
        DT.Audio.play('boing');
        render.burst('ring', e.x, e.y, { size: 110 });
        bonMood('oops', 1.0);
        if (now - lastWrongSay > 1500) { lastWrongSay = now; feedback(line('sayWrong', ev2(e), 'hint')); }
        break;
      }
      case 'offTap':
      case 'offPath':
        stats.offPath++;
        DT.Audio.play('soft');
        if (now - lastOffSay > 4000) { lastOffSay = now; feedback(T(e.type)); }
        break;
      case 'traceStart': stats.strokes++; pauseAt = 0; DT.Audio.play('plip', { f: 1760 }); break;
      case 'bonFly': DT.Audio.play('whoosh', { state: e.state }); break;
      case 'sprout': DT.Audio.play('pip', { i: (stats.sprouts = (stats.sprouts || 0) + 1) }); break;
      case 'traceProgress': {
        DT.Audio.play('progress', { i: Math.round((e.total || 0) * 4) });
        const rp = world.rightPath;
        if (!progressSaid && Math.abs((e.total || 0) - 0.5) < 0.01 && curAge() <= 4 && rp && rp.path && rp.path.len >= 450) { progressSaid = true; if (canInterrupt()) speak(T('trace.progress')); }
        break;
      }
      case 'strokeDone': DT.Audio.play('stroke'); if ((e.i | 0) === 0 && (e.n | 0) > 1 && !strokeSaid) { strokeSaid = true; feedback(T('trace.stroke')); } break;
      case 'tracePause': pauseAt = now; break;
      case 'traceDone': {
        stats.traces++; stats.correct++; pauseAt = 0;
        DT.Audio.setFlow(false);
        DT.Audio.play('traceDone');
        render.burst('sparkles', e.x, e.y, { n: 14, color: e.color || '#F7B733' });
        bonMood('happy', 1.4);
        promptUntil = 0; pendingPrompt = null;   // lift the guard: the praise interrupts
        // playtest P1: in the count chapter the counting follows at once — no praise line that would push "One!" out of the queue
        if (world.topic === 'count' && world.stepInfo && world.stepInfo.count > 0) { if (DT.Voice && DT.Voice.stop) DT.Voice.stop(); DT.UI.say(line('sayTraceDone', Object.assign(ev2(e), pathOf(e.id)), 'trace.done.any')); }
        else speak(line('sayTraceDone', Object.assign(ev2(e), pathOf(e.id)), 'trace.done.any'), { interrupt: true });
        break;
      }
      case 'bloom':
        DT.Audio.play('bloom');
        if (weather.addPetals) weather.addPetals(e.x, e.y, 10, e.color ? colHex(e.color) : null);
        DT.UI.say(T('bloom'));
        break;
      case 'pond':
        DT.Audio.play('bloop');
        if (weather.addSplash) weather.addSplash(e.x, e.y, 8);
        if (weather.addSparkles) weather.addSparkles(e.x, e.y, 8, '#8FE0D8');
        DT.UI.say(T('pond', { shape: e.shape }));
        break;
      case 'count': {
        stats.counts++;
        DT.Audio.play('count', { i: e.i });
        if (weather.addCoins) weather.addCoins(e.x, e.y, 3);
        { const B = world.layout && world.layout.bed; render.burst('count', e.x, Math.max(B ? B.y + 44 : 0, e.y - 40), { n: e.i }); }   // visual QA P2-2: never on the rim
        speak(line('sayCount', e.i) || String(e.i) + '!');   // queued, never interrupting: a fast pop still ends on the newest numbers
        promptUntil = now + 700;
        break;
      }
      case 'countDone': DT.Audio.play('chipsDone'); speak(line('sayCountDone', { n: e.n })); break;
      case 'critter':
        DT.Audio.play('critter', { animal: e.animal });
        render.burst('sparkles', e.x, e.y, { n: 10, color: '#FFE7A8' });
        break;
      case 'fly': DT.Audio.play('fly'); DT.UI.fadeBubble(true); break;
      case 'plant':
        stats.flowers++;
        DT.Audio.play('plant');
        DT.UI.setFlowers && DT.UI.setFlowers(e.n || 0);
        DT.UI.say(T('plant'));
        break;
      case 'stepDone': DT.UI.fadeBubble(false); break;
      case 'splash':
        stats.splashes++;
        DT.Audio.play('splash');
        if (weather.addFirework) weather.addFirework(e.x, e.y, (world.planted || []).slice(-4).map(p => p.hex).concat(['#F7B733', '#FFE59A', '#FFFFFF']));
        render.burst('sparkles', e.x, e.y, { n: 18, color: '#F7B733' });
        if (!splashSaid) { splashSaid = true; lastPraise = now; speak(T('splash')); }
        break;
      case 'hint': {
        stats.hints++;
        DT.Audio.play('hint');
        bonMood('point', 1.6);
        if (!e.idle) speak(T('hint.path'));   // queued: the feedback line goes first
        break;
      }
      case 'assist':
        stats.assists++;
        DT.Audio.play('magic');
        if (!assistSaid) { assistSaid = true; feedback(T('assist')); }
        break;
      case 'idle':
        if (++idleSaid <= 4) speak(T('idle') + ' ' + currentPrompt());   // then stay quiet: maybe nobody is there
        else if (idleSaid >= 5 && !bot) pause();   // ≈ 2 min without a touch: nobody is playing — pause
        break;
      case 'pokeBon': {
        const since = now - promptStart;
        const stuck = pendingPrompt && since > 6000;   // the prompt never started (no voice / dropped): don't wait forever
        if (since > 3000 && (!pendingPrompt || stuck)) repeatPrompt();
        else if (world.bon && world.bon.mood === 'talk') bonMood('idle', 0);   // no line follows: no silent mouth flaps
        break;
      }
      case 'soft': DT.Audio.play('pat'); break;   // a long press / drag: a gentle pat, no words
      case 'roundDone': {
        DT.Audio.setFlow(false);
        const n = e.stars || 1, fx = view.W / 2, fy = view.H * 0.45;
        for (let i = 0; i < n; i++) {
          render.burst('star', fx + (i - (n - 1) / 2) * 60, fy, { delay: 0.1 + i * 0.22, onDone: () => { shownStars++; DT.UI.setStars(shownStars, true); DT.Audio.play('star', { i }); } });
        }
        DT.UI.setDots(world.roundsPerLevel || 4, ((e.round != null ? e.round : world.round) % (world.roundsPerLevel || 4)) + 1);
        if (now - lastPraise > 1200) { lastPraise = now; speak(T(e.stars >= 3 ? 'great' : 'praise')); }   // queued
        break;
      }
      case 'butterfly':
        DT.Audio.play('flutter');
        if (!butterflySaid && world.interactive && canInterrupt()) { butterflySaid = true; speak(T('surprise.butterfly')); }
        break;
      case 'butterflyTap':
        DT.Audio.play('flutter'); DT.Audio.play('chirp');
        if (weather.addFeathers) weather.addFeathers(e.x, e.y, 5);
        render.burst('sparkles', e.x, e.y, { n: 10 });
        if ((e.taps || 1) <= 2) feedback(T('butterfly.tap'));
        break;
      case 'molehill': break;
      case 'mole': DT.Audio.play('moleUp'); if (!moleSaid && world.interactive && canInterrupt()) { moleSaid = true; speak(T('surprise.mole')); } break;
      case 'moleTap':
        DT.Audio.play('squeak');
        if (weather.addSoil) weather.addSoil(e.x, e.y, 10);
        if ((e.taps || 1) <= 2) feedback(T('mole.tap'));
        break;
      case 'talk': DT.UI.fadeBubble(false); DT.UI.say(''); DT.UI.setDots(world.roundsPerLevel || 4, world.roundsPerLevel || 4); openTalk(e.talk || world.talk); break;
      case 'talkAsk': {   // no answer yet: ask again, and from the 2nd re-ask glow the right answer
        const tk = e.talk || world.talk;
        if (tk && e.n <= 3) speak(T(tk.promptKey, tk.params || {}), { priority: true });
        if (tk && (e.n >= 2 || e.glowAnswer)) DT.UI.glowTalk(tk.answerId || tk.answer);
        break;
      }
      case 'talkResult': {
        stats.talks++; if (e.correct) stats.talkRight++;
        DT.UI.markTalk(e.choiceId, e.answerId);
        const ans = (world.talk && world.talk.choices.find(c => c.id === e.answerId)) || {};
        if (e.correct) {
          DT.Audio.play('talkRight');
          render.burst('star', view.W / 2, view.H / 2, { onDone: () => { shownStars++; DT.UI.setStars(shownStars, true); DT.Audio.play('star'); } });
          speak(T('talk.right'), { interrupt: true });
        } else {
          DT.Audio.play('soft');
          speak(DT.I18N.talkWrong ? DT.I18N.talkWrong(curLang(), ans.thing || ans) : T('talk.wrong.any'), { interrupt: true });
        }
        break;
      }
      case 'levelDone':
        DT.Audio.play('ding'); DT.UI.say('');   // a little bell: this chapter's cove is done
        if (mode === 'talk') { mode = 'play'; DT.UI.only(); }
        $('stage').classList.remove('talking');
        break;
      case 'sessionDone': {
        DT.Audio.setFlow(false);
        DT.Audio.play('fanfare');
        if (weather.setParty) weather.setParty(true);
        render.burst('confetti', 0, 0);
        progress.totalStars += e.stars || 0; progress.sessions++;
        DT.Storage.setJSON('progress', progress);
        shownStars = e.stars || shownStars; DT.UI.setStars(shownStars);
        $('doneStars').textContent = e.stars || 0;
        $('doneTitle').textContent = T('session.done', { stars: e.stars || 0 });
        speak(T('party'), { interrupt: true });
        speak(T('session.done', { stars: e.stars || 0 }));
        mode = 'done';
        DT.UI.only('scrDone'); DT.UI.show('hud', false); DT.UI.say('');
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
    DT.Audio.setFlow(false);
    const canMic = S.mic && DT.Voice && DT.Voice.canListen && DT.Voice.canListen() && !FLAGS.bot;
    DT.UI.openTalk(talk, curLang(), id => { DT.Audio.play('click'); world.talkAnswer(id); }, canMic, curAge());
    const q = T(talk.promptKey, talk.params || {});
    speakPrompt(T('talk.intro') + ' ' + q, { priority: true });   // queued after the round's praise, not cutting it off
  }
  function listen() {
    const talk = world.talk;
    if (!talk || world.state !== 'talk' || !DT.Voice || !DT.Voice.canListen()) return;
    if (DT.Voice.stop) DT.Voice.stop();
    DT.Audio.play('listen');
    DT.UI.setListening(true, T('ui.listening'));
    const choices = talk.choices.map(c => ({ id: c.id, words: DT.I18N.choiceWords ? DT.I18N.choiceWords(curLang(), c) : [] }));
    DT.Voice.listen({ lang: curLang(), choices, timeoutMs: 6000 }).then(res => {
      DT.UI.setListening(false, T('ui.tapOrSay'));
      if (world.state !== 'talk') return;
      if (res && res.id != null) world.talkAnswer(res.id);
      else if (res && res.reason === 'not-allowed') { $('btnMic').classList.add('hidden'); speak(T('ui.micDenied')); }
      else speak(T('ui.tapOrSay'));
    }).catch(() => DT.UI.setListening(false, T('ui.tapOrSay')));
  }

  let boxCache = null, boxT = 0;
  function domBoxes() {   // logo and done-panel rects in logical px (the title art and the gallery avoid them)
    const now = performance.now();
    if (boxCache && now - boxT < 500 && boxCache.mode === mode) return boxCache;
    boxT = now;
    const conv = el => { if (!el) return null; const r = el.getBoundingClientRect(); if (!r.width) return null; return { x: (r.left - view.left) / view.s, y: (r.top - view.top) / view.s, w: r.width / view.s, h: r.height / view.s }; };
    boxCache = { mode, logo: mode === 'title' ? conv(document.querySelector('.title-wrap')) : null, info: mode === 'title' ? conv(document.querySelector('.title-info')) : null,
      done: mode === 'done' ? conv(document.querySelector('.done-panel')) : null };
    return boxCache;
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
    // the icing squeeze follows the flow; a lift that is not followed by a new press gets a gentle "go on" (≤ 1 per 6 s)
    DT.Audio.setFlow(mode === 'play' && !!world.flowing, world.rightPath && world.rightPath.st ? world.rightPath.st.total : 0);
    if (DT.Audio.setRain) DT.Audio.setRain(mode === 'title' || mode === 'loading' ? 0 : ((weather.ambient && weather.ambient.rain) || 0));
    if (pauseAt && performance.now() - pauseAt > 3000) {
      pauseAt = 0;
      const nowp = performance.now();
      if (mode === 'play' && world.interactive && nowp - lastPauseSay > 6000 && canInterrupt()) { lastPauseSay = nowp; speak(T('trace.pause')); }
    }
    weather.update(dt * Math.min(speed, 4), {});
    const speaking = DT.Voice && DT.Voice.isSpeaking ? DT.Voice.isSpeaking() : false;
    DT.Audio.duck(speaking);
    if (DT.Audio.tick) DT.Audio.tick(dt);
    render.draw(world, weather, { boxes: domBoxes(), dt: dt * Math.min(speed, 4), lang: curLang(), title: mode === 'title' || mode === 'loading', speaking, done: mode === 'done', debug: FLAGS.debug });
    adapt(raw);
  }
  function adapt(raw) {  // adaptive quality: step the render scale down when frames stay slow
    if (raw > 0.5) return;
    if (raw > 0.022) { slowAcc += raw; stats.slowFrames++; } else slowAcc = Math.max(0, slowAcc - raw * 0.5);
    // only the backing store shrinks: World.setViewport would cancel the child's trace
    if (slowAcc > 1.5 && quality > 0.6) { quality *= 0.85; render.quality = Math.max(0.5, quality); slowAcc = 0; pendingResize = true; }
  }

  /* ---------- input ---------- */
  function toLogical(cx, cy) { return { x: (cx - view.left) / view.s, y: (cy - view.top) / view.s }; }
  function repeatPrompt() {
    if (world.state !== 'round') return;
    DT.Audio.play('click');
    bonMood('talk', 1.0);
    if (!lastAsk && !(world.prompt && world.prompt())) return;
    const cp = currentPrompt(); promptUntil = 0; speakPrompt(cp, { interrupt: true });
  }

  function bindUI() {
    DT.Input.kidProof();
    const live = () => mode === 'play' && !bot;
    inputCancel = DT.Input.attach($('game'), {
      toLogical,
      down: (x, y) => { if (live()) world.pointerDown(x, y); },   // the butterfly and the mole react on the press
      move: (x, y) => { if (live()) world.pointerMove(x, y); },   // every (coalesced) sample: the water follows the finger
      up: (x, y) => { if (live()) world.pointerUp(x, y); },
      cancel: () => { if (world.cancelDrag) world.cancelDrag(); }
    });
    const unlock = () => { DT.Audio.unlock(); if (DT.Voice) DT.Voice.unlock(); };
    ['touchend', 'click', 'keydown'].forEach(ev => document.addEventListener(ev, unlock, { capture: true, passive: true }));

    $('btnPlay').addEventListener('click', () => { DT.Audio.play('click'); startGame(); });
    $('bubble').addEventListener('click', repeatPrompt);
    $('btnPause').addEventListener('click', () => { DT.Audio.play('click'); pause(); });
    // functional QA P3: a 2nd finger gets no click while another finger traces — pause on the touch's pointerdown too (pause() ignores the repeat)
    $('btnPause').addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && (mode === 'play' || mode === 'talk')) { DT.Audio.play('click'); pause(); } });
    $('btnResume').addEventListener('click', () => { DT.Audio.play('click'); resume(); });
    $('btnHome').addEventListener('click', () => { DT.Audio.play('click'); goTitle(); });
    $('btnAgain').addEventListener('click', () => { DT.Audio.play('click'); startGame(); });
    $('btnDoneHome').addEventListener('click', () => { DT.Audio.play('click'); goTitle(); });
    $('btnMic').addEventListener('click', listen);
    // volume: settings slider + big − / + in the pause menu
    $('optVolume').addEventListener('input', () => { S.volume = +$('optVolume').value / 100; saveSettings(); applyAudio(); });
    $('optVolume').addEventListener('change', () => DT.Audio.play('pop'));
    const vstep = d => { S.volume = Math.max(0, Math.min(1, Math.round(((S.volume == null ? 1 : S.volume) + d) * 20) / 20)); saveSettings(); applyAudio(); DT.Audio.play('pop'); };
    $('btnVolDown').addEventListener('click', () => vstep(-0.1));
    $('btnVolUp').addEventListener('click', () => vstep(0.1));
    document.querySelectorAll('[data-lang]').forEach(b => b.addEventListener('click', () => {
      S.lang = b.dataset.lang; langOverride = null; saveSettings(); DT.UI.applyLang(curLang()); applyAudio(); DT.UI.setTitleInfo(progress.totalStars, curAge(), curLang());
      updateVoiceInfo();
      DT.Audio.play('click');
      if (mode === 'title') speak(T('ui.welcome'), { interrupt: true });
    }));
    // parent gate: hold the gear for 2 s
    const gear = $('btnParents');
    DT.Input.holdButton(gear, 2000, () => { gear.style.setProperty('--p', 0); openSettings(); },
      p => { gear.style.setProperty('--p', p); gear.classList.toggle('holding', p > 0); });
    gear.addEventListener('click', () => { gear.classList.add('tip'); setTimeout(() => gear.classList.remove('tip'), 1600); });
    DT.UI.bindSettings(S, k => {
      saveSettings();
      if (k === 'sfx' || k === 'music' || k === 'voice') applyAudio();
      if (k === 'age') { ageOverride = null; DT.UI.setTitleInfo(progress.totalStars, curAge(), curLang()); }
      if (k === 'name' && DT.I18N.setChild) DT.I18N.setChild(S.name);
    }, curAge);
    $('btnSettingsDone').addEventListener('click', () => { DT.Audio.play('click'); DT.UI.only('scrTitle'); DT.UI.setTitleInfo(progress.totalStars, curAge(), curLang()); });

    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', () => setTimeout(applySize, 250));
    if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { pause(); DT.Audio.suspend(); if (DT.Voice) DT.Voice.stop(); }
      else DT.Audio.resume();
    });
    window.addEventListener('blur', () => { if (world && world.cancelDrag) world.cancelDrag(); });
  }
  function openSettings() {
    DT.Audio.play('click');
    DT.UI.refreshSettings();
    updateVoiceInfo();
    DT.UI.only('scrSettings');
  }
  function updateVoiceInfo() {
    if (!DT.Voice) return;
    const has = DT.Voice.hasVoice ? DT.Voice.hasVoice(curLang()) : false;
    const nm = DT.Voice.voiceName ? DT.Voice.voiceName(curLang()) : '';
    const mic = DT.Voice.canListen && DT.Voice.canListen();
    const v = has ? (curLang() === 'vi' ? 'Giọng đọc: ' : 'Voice: ') + (nm || '✓') : T('ui.voiceMissing');
    const m = mic ? '' : ' · ' + T('ui.micUnsupported');
    DT.UI.setVoiceInfo(v + m);
  }

  /* ---------- test hooks (DESIGN §5.6) ---------- */
  function hooks() {
    const pt = p => (p ? { x: view.left + p.x * view.s, y: view.top + p.y * view.s } : null);
    const circ = c => (c ? { x: view.left + c.x * view.s, y: view.top + c.y * view.s, r: (c.r || 0) * view.s } : null);
    const prev = DT.debug || {};
    DT.debug = prev;
    Object.defineProperties(prev, Object.getOwnPropertyDescriptors({
      get world() { return world; }, get weather() { return weather; }, get mode() { return mode; }, stats,
      get bot() { return bot; },
      voiceLog: (DT.Voice && DT.Voice.log) || prev.voiceLog || [],
      getState() {
        const s = world.stepInfo;
        return { mode, state: world.state, phase: world.phase, level: world.level, topic: world.topic, round: world.round, step: world.step,
          interactive: world.interactive, stars: world.stars, misses: world.misses, flowers: world.flowers,
          paths: (world.paths || []).map(p => ({ id: p.id, right: p.right, state: p.state, total: p.st ? p.st.total : 0 })),
          trace: world.rightPath && world.rightPath.st ? { stroke: world.rightPath.st.stroke, total: world.rightPath.st.total, complete: world.rightPath.st.complete } : null,
          planted: (world.planted || []).length, magic: !!world.magic, surprise: world.surprise, weather: weather.ambient && weather.ambient.mood,
          W: view.W, H: view.H, ins: view.ins, settings: Object.assign({}, S), speed };
      },
      setSpeed(n) { speed = Math.max(0.1, +n || 1); applyAudio(); },
      startGame, goTitle,
      setBot(on, skill) { bot = on ? new DT.Bot(world, { skill: skill == null ? FLAGS.botSkill : skill, seed: 7 }) : null; },
      setAutoRestart(on) { autoRestart = !!on; },
      gotoLevel(i) { world.startLevel(i); },
      view: () => view, render: () => render,
      /** remaining points of the current stroke of the right path (or path id), CSS px */
      tracePoints(id) { return (world.pathScreen ? world.pathScreen(id) : []).map(p => { const q = pt({ x: p[0] != null ? p[0] : p.x, y: p[1] != null ? p[1] : p.y }); return [q.x, q.y]; }); },
      headScreen(id) { const h = world.headScreen ? world.headScreen(id) : null; return h ? pt(h) : null; },
      bonScreen() { const m = world.bonHit ? world.bonHit() : null; return m ? Object.assign(pt(m), { r: (m.r || Math.min(m.w || 0, m.h || 0) / 2) * view.s, w: (m.w || 0) * view.s, h: (m.h || 0) * view.s }) : null; },
      butterflyScreen() { return circ(world.butterflyHit ? world.butterflyHit() : null); },
      moleScreen() { return circ(world.moleHit ? world.moleHit() : null); },
      answer() { return world.answer ? world.answer() : null; },
      toScreen(x, y) { return { x: view.left + x * view.s, y: view.top + y * view.s }; },
      audio: () => DT.Audio
    }));
  }

  /* ---------- boot ---------- */
  async function boot() {
    await DT.Storage.init();
    S = Object.assign({}, DEF, DT.Storage.getJSON('settings', {}));
    Object.assign(progress, DT.Storage.getJSON('progress', {}));
    DT.UI.applyLang(curLang());
    if (DT.I18N && DT.I18N.setChild) DT.I18N.setChild(S.name);
    if (DT.Voice) { DT.Voice.init({ lang: curLang(), enabled: voiceOn() }); const prevStart = DT.Voice.onStart; DT.Voice.onStart = d => { onVoiceStart(d); if (prevStart) prevStart(d); }; }
    render = new DT.Renderer($('game')); DT.render = render;
    world = new DT.World({ seed: FLAGS.seed != null ? FLAGS.seed : (Date.now() & 0x7fffffff), age: FLAGS.age || S.age, lang: curLang() });
    weather = new DT.Weather({ width: 960, height: 720, seed: 11 });
    hooks();
    bindUI();
    applySize();
    weather.setWeather(0, { instant: true });
    await DT.Assets.load();
    render.prewarm(world.layout, 0);
    applyAudio();
    if (FLAGS.bot) bot = new DT.Bot(world, { skill: FLAGS.botSkill, seed: 7 });
    DT.UI.only('scrTitle');
    DT.UI.setTitleInfo(progress.totalStars, curAge(), curLang());
    mode = 'title';
    requestAnimationFrame(frame);
    if (FLAGS.autostart) startGame();
    if (DT.Voice && DT.Voice.onVoicesChanged) DT.Voice.onVoicesChanged(updateVoiceInfo);
  }
  window.addEventListener('DOMContentLoaded', () => boot().catch(e => { console.error(e); }));
})(window.DT = window.DT || {});
