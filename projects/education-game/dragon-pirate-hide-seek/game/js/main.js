/* PK main (Kai's Pirate Island Hide & Seek) — boots the game, sizes the canvas for any phone/tablet shape, runs the loop and turns
 * world events into voice, sound, effects and UI. */
(function (PK) {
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
  const T = (key, p) => (PK.I18N ? PK.I18N.t(curLang(), key, Object.assign({ child: S.name || '' }, p || {})) : key);
  const NAME = (kind, v) => (PK.I18N ? PK.I18N.name(curLang(), kind, v) : String(v));

  /* ---------- settings (URL flags never saved) ---------- */
  const DEF = { age: 4, lang: (navigator.language || 'en').toLowerCase().startsWith('vi') ? 'vi' : 'en', name: '', sfx: true, music: true, voice: true, mic: true, volume: 1 };
  let S = Object.assign({}, DEF);
  let langOverride = FLAGS.lang === 'vi' || FLAGS.lang === 'en' ? FLAGS.lang : null;   // URL ?lang= is session-only
  const curLang = () => langOverride || S.lang;
  let ageOverride = FLAGS.age || null;           // URL ?age= is session-only; a parent's pick wins
  const curAge = () => ageOverride || S.age;
  const saveSettings = () => PK.Storage.setJSON('settings', S);
  const progress = { totalStars: 0, sessions: 0 };

  let world, weather, render, bot = null;
  let mode = 'loading';            // loading | title | play | paused | talk | done
  let speed = FLAGS.speed, autoRestart = FLAGS.autorestart;
  let view = { W: 960, H: 720, s: 1, left: 0, top: 0, ins: { top: 0, right: 0, bottom: 0, left: 0 } };
  const stats = { sessions: 0, rounds: 0, correct: 0, wrong: 0, misses: 0, talks: 0, talkRight: 0, frames: 0, slowFrames: 0 };
  let lastBoop = 0, surpriseLine = '', promptUntil = 0, lastWrongSay = 0, idleSaid = 0, lastName = '', shownStars = 0, lastRoundEvt = null, lastGrabSay = 0, lastPraise = 0;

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
    const out = [h.width > 0 ? box(h, 8) : { x: view.W - view.ins.right - 430, y: 0, w: 430, h: view.ins.top + 115 }];
    if (b.width > 0) out.push(box(b, 10));
    return out;
  }
  function applySize() {
    const prev = view;
    view = computeView();
    if (world) world.hudKeep = measureHud();
    // rotation mid-tap: the finger's old logical point is meaningless now
    if (world && world.cancelDrag && (prev.W !== view.W || prev.H !== view.H)) world.cancelDrag();
    const rs = renderScale();
    const c = $('game');
    c.style.width = view.cssW + 'px'; c.style.height = view.cssH + 'px';
    c.style.left = view.left + 'px'; c.style.top = view.top + 'px';
    render.resize(view.W, view.H, rs);
    world.setViewport(view.W, view.H, view.ins);
    // the world re-lays out places, friends and seats itself in setViewport (rotation mid-hop is safe)
    weather.resize(view.W, view.H);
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
      if (roomRight >= 260) r.w = roomRight;
      else { r.y = hud.bottom + 8; r.w = Math.min(window.innerWidth - r.x - 12 - view.ins.right * view.s, 560); }
    }
    PK.UI.placeBubble(r);
  }
  function updateHudStarTarget() {
    const p = PK.UI.hudStarPoint();
    if (p.x || p.y) render.hudStar = { x: (p.x - view.left) / view.s, y: (p.y - view.top) / view.s };
  }
  let resizeT = 0;
  function onResize() { clearTimeout(resizeT); resizeT = setTimeout(applySize, 120); }

  /* ---------- voice ---------- */
  const voiceOn = () => S.voice && !FLAGS.novoice && speed <= 1.01 && !FLAGS.mute;
  function speak(text, opt) {
    if (!text) return;
    if (PK.Voice) PK.Voice.say(text, opt || {});
  }
  function applyAudio() {
    PK.Audio.setOptions({ sfx: S.sfx, music: S.music, muted: FLAGS.mute, volume: S.volume == null ? 1 : S.volume });
    if (PK.Voice) { PK.Voice.setLang(curLang()); PK.Voice.setEnabled(voiceOn()); if (PK.Voice.setVolume) PK.Voice.setVolume(S.volume == null ? 1 : S.volume); }
    const vl = $('volLevel'); if (vl) vl.textContent = Math.round((S.volume == null ? 1 : S.volume) * 100) + '%';
    const vs = $('optVolume'); if (vs && document.activeElement !== vs) vs.value = Math.round((S.volume == null ? 1 : S.volume) * 100);
  }
  // the instruction is the most important line: praise / wrong lines must not cut it off (playtest P1-2)
  function speakPrompt(txt, opt) { promptUntil = performance.now() + 300 + 72 * (txt || '').length; speak(txt, opt); }
  const canInterrupt = () => performance.now() > promptUntil;
  function promptText(e) {
    return T(e.promptKey, e.params || {});
  }

  /* ---------- game flow ---------- */
  function startGame() {
    PK.Audio.unlock();
    world.setAge(curAge()); world.setLang(curLang());
    world.lastTopics = PK.Storage.getJSON('lastTopics', null);   // chapters rotate between sessions
    world.newSession({ lastTopics: world.lastTopics });
    if (world.levels) PK.Storage.setJSON('lastTopics', world.levels);
    if (FLAGS.level != null) world.startLevel(Math.max(0, Math.min(3, FLAGS.level | 0)));
    shownStars = 0; PK.UI.setStars(0); lastAsk = null; lastPromptText = ''; surpriseLine = '';
    mode = 'play';
    PK.UI.only(); PK.UI.show('hud'); PK.UI.say('');
    PK.Audio.setMood(world.level || 0); PK.Audio.startMusic();
    applyAudio();
    stats.sessions++;
    requestAnimationFrame(() => { updateHudStarTarget(); placeBubble(); applySize(); });
  }
  function goTitle() {
    mode = 'title';
    if (PK.Voice) PK.Voice.stop();
    PK.Audio.stopMusic();
    PK.UI.only('scrTitle'); PK.UI.show('hud', false); PK.UI.say('');
    PK.UI.setTitleInfo(progress.totalStars, curAge(), curLang());
    if (weather.setNight) weather.setNight(false, { instant: true });
    weather.setWeather(0, {});
  }
  function pause() {
    if (mode !== 'play' && mode !== 'talk') return;
    mode = 'paused';
    if (world.cancelDrag) world.cancelDrag();
    if (PK.Voice) { PK.Voice.stop(); if (PK.Voice.stopListening) PK.Voice.stopListening(); }
    PK.Audio.stopMusic();
    PK.UI.only('scrPause');
  }
  function resume() {
    if (mode !== 'paused') return;
    mode = world.state === 'talk' ? 'talk' : 'play';
    idleSaid = 0;   // a returning child gets the nudges again before the next auto-pause
    if (world.resetNudges) world.resetNudges();
    PK.UI.only(mode === 'talk' ? 'scrTalk' : undefined);
    PK.Audio.startMusic();
    // say the question again so a returning child knows what to do
    if (mode === 'talk' && world.talk) speak(T(world.talk.promptKey, world.talk.params || {}), { priority: true });
    else if (world.state === 'round' && world.phase === 'ask') setTimeout(repeatPrompt, 300);
  }

  let lastPromptText = '';
  function currentPrompt() {   // prompts have several wordings: repeat the one Kai said, word for word
    if (lastPromptText) return lastPromptText;
    const p = world.prompt ? world.prompt() : null;
    return p ? promptText(p) : (lastRoundEvt ? promptText(lastRoundEvt) : '');
  }
  // names: only when Kai is quiet, and not the same name again within 3 s (playtest M2)
  function sayName(txt, now) {
    if (!txt || (PK.Voice && PK.Voice.isSpeaking())) return;
    if (now - lastGrabSay < 700 || (txt === lastName && now - lastGrabSay < 3000)) return;
    lastGrabSay = now; lastName = txt;
    speak(txt);
  }
  function handleEvents() {
    const evs = world.drainEvents();
    for (const e of evs) onEvent(e);
  }
  let lastAsk = null;
  function placeById(id) { return (world.places || []).find(p => p.id === id); }
  function friendById(id) { return (world.friends || []).find(f => f.id === id); }
  function placeTop(p) { const b = world.placeHit ? world.placeHit(p.id) : null; return b ? { x: b.x, y: b.y - b.h / 2 + 30 } : { x: p.x, y: p.y - p.w * 0.6 }; }
  function ev2(e) { return Object.assign({ topic: world.topic }, lastAsk ? { promptKey: lastAsk.promptKey, params: lastAsk.params } : {}, e); }
  // a voice helper the voice engineer provides, or a gentle fallback line
  function line(fn, e, fallbackKey) {
    const I = PK.I18N;
    if (I && typeof I[fn] === 'function') { try { const t = I[fn](curLang(), ev2(e)); if (t) return t; } catch (err) { /* fall back */ } }
    return T(fallbackKey || 'praise');
  }
  const hasKey = k => PK.I18N && (PK.I18N.has ? PK.I18N.has(curLang(), k) : T(k) !== k);

  function fountainBurst(color) {   // gold coins and gems leap out of the treasure chest (DESIGN §0.4)
    const C = world.layout && world.layout.camp; if (!C || !weather.burst) return;
    const k = (C.w || 150) / 200;
    try { weather.burst(C.x, C.y - 70 * k, { kind: 'treasure', color: color && PK.PALETTE && PK.PALETTE[color] ? PK.PALETTE[color].base : color || undefined }); } catch (e) { /* ok */ }
  }
  function onEvent(e) {
    switch (e.type) {
      case 'level':
        weather.setWeather(e.level, {});
        PK.Audio.setMood(e.level); PK.Audio.play('chapter');
        PK.UI.setDots(world.roundsPerLevel || 4, 0);
        speak(T('ui.chapter', { n: e.level + 1 }) + '. ' + T('topic.' + e.topic), { interrupt: true });
        speak(T('weather.' + e.level));   // "Hello, spring!" — queued after the chapter name
        PK.UI.say(T('topic.' + e.topic));
        render.prewarm(world.layout, e.level);
        break;
      case 'round': {
        lastRoundEvt = e; stats.rounds++; idleSaid = 0;
        PK.UI.setDots(world.roundsPerLevel || 4, e.round % (world.roundsPerLevel || 4));
        if (e.surprise) surpriseLine = T('surprise.' + e.surprise);
        break;
      }
      case 'gather': {
        PK.Audio.play('hop');
        const g = T('gather'); if (g && g !== 'gather') { PK.UI.say(g); speak(g, { interrupt: canInterrupt() }); }
        break;
      }
      case 'countNum': {
        PK.Audio.play('tick', { i: e.n || 0 });
        const k = 'countNum.' + e.n, txt = T(k);
        if (txt && txt !== k) { PK.UI.say(txt); speak(txt, { interrupt: true }); }
        const P = world.layout && world.layout.pip;
        if (P) render.burst('count', P.x + 70, P.y - P.h - 30, { n: e.n });
        break;
      }
      case 'hideIn': {
        PK.Audio.play('rustle');
        const p = placeById(e.placeId); if (p) { const t = placeTop(p); render.burst('rustle', p.x, t.y + 30, { size: p.w, n: 6 }); }
        break;
      }
      case 'ready': PK.Audio.play('hop'); break;
      case 'ask': {
        lastAsk = e; idleSaid = 0;
        const txt = T(e.promptKey, e.params || {});
        lastPromptText = txt;
        PK.UI.say(txt); speakPrompt(txt, { priority: true });
        if (surpriseLine && lastRoundEvt && lastRoundEvt.surprise === 'critter') { speak(surpriseLine); surpriseLine = ''; }
        break;
      }
      case 'peek': {
        PK.Audio.play('rustle'); PK.Audio.play('pop');
        const p = placeById(e.placeId); if (p) { const t = placeTop(p); render.burst('rustle', p.x, t.y + 20, { size: p.w, n: 10 }); render.burst('pop', p.x, t.y, { size: p.w * 0.6 }); }
        break;
      }
      case 'found': {
        stats.correct++;
        PK.Audio.play('found', { i: e.n || 1 }); PK.Audio.play('fire');
        promptUntil = 0;
        const p = placeById(e.placeId), f = friendById(e.friendId);
        const fcol = f && f.clue && (f.clue.kind === 'hat' || f.clue.kind === 'flag') ? f.clue.color || f.clue.value : null;
        if (p) { const t = placeTop(p); render.burst('found', p.x, t.y, { size: p.w, color: f && f.clue && f.clue.kind === 'hat' ? fcol : null }); }
        fountainBurst(fcol);
        if (world.pip) { world.pip.mood = 'happy'; world.pip.moodT = 1.2; }
        speak(line('sayFound', e, 'praise'), { interrupt: true });
        break;
      }
      case 'seat': PK.Audio.play('seat'); break;
      case 'reveal': {   // the last friend nobody asked for pops out at the party and joins the fire
        PK.Audio.play('rustle'); PK.Audio.play('pop'); PK.Audio.play('giggle');
        const p = placeById(e.placeId); if (p) { const t = placeTop(p); render.burst('rustle', p.x, t.y + 20, { size: p.w, n: 10 }); render.burst('found', p.x, t.y, { size: p.w * 0.8 }); }
        break;
      }
      case 'wrong': {
        stats.wrong++;
        PK.Audio.play('boo'); PK.Audio.play('giggle');
        const p = placeById(e.placeId); if (p) { const t = placeTop(p); render.burst('wrong', p.x, t.y, { size: p.w * 0.8 }); }
        const nowW = performance.now();
        if (nowW - lastWrongSay > 1500) {
          lastWrongSay = nowW;
          speak(line('sayWrong', e, 'hint'), { interrupt: canInterrupt() });
        }
        break;
      }
      case 'locked': { const nl = performance.now(); if (nl - lastBoop > 400) { lastBoop = nl; PK.Audio.play('boop'); } break; }   // tap lock after a wrong peek: no reward for spamming
      case 'hint': {
        PK.Audio.play('hint');
        const p = placeById(e.placeId); if (p) { const t = placeTop(p); render.burst('hint', p.x, t.y + 40, { size: p.w }); }
        if (!e.idle) speak(T('hint'));
        break;
      }
      case 'idle':
        if (++idleSaid <= 4) speak(T('idle') + ' ' + currentPrompt());   // then stay quiet: maybe nobody is there
        else if (idleSaid >= 5 && !bot) pause();   // ≈ 2 min without a tap: nobody is playing — pause
        break;
      case 'empty': {
        PK.Audio.play('butterfly');
        const p = placeById(e.placeId); if (p) { const t = placeTop(p); render.burst('butterfly', p.x, t.y + 30, { n: 2 }); }
        const nowE = performance.now();
        if (nowE - lastGrabSay > 1500) { lastGrabSay = nowE; speak(line('sayEmpty', e, 'idle'), { interrupt: canInterrupt() }); }
        break;
      }
      case 'pokePip': repeatPrompt(); break;   // world event name kept from the fork (tap on Kai)
      case 'swap': {
        PK.Audio.play('swap'); PK.Audio.play('giggle');
        if (surpriseLine) { PK.UI.say(surpriseLine); speak(surpriseLine, { interrupt: true }); surpriseLine = ''; }
        break;
      }
      case 'critter': PK.Audio.play('critter'); if (surpriseLine) { speak(surpriseLine); surpriseLine = ''; } break;
      case 'critterTap': {
        PK.Audio.play('sparkle'); PK.Audio.play('critter');
        render.burst('sparkles', e.x, e.y);
        speak(T('critter.tap'), { interrupt: canInterrupt() });
        break;
      }
      case 'roundDone': {
        PK.Audio.play('round'); PK.Audio.play('fire');
        const n = e.stars || 1, C = world.layout && world.layout.camp;
        const fx = C ? C.x : view.W / 2, fy = C ? C.y - 90 : view.H / 2;
        render.burst('sparkles', fx, fy); fountainBurst(null);
        for (let i = 0; i < n; i++) {
          render.burst('star', fx, fy, { delay: 0.15 + i * 0.22, onDone: () => { shownStars++; PK.UI.setStars(shownStars, true); PK.Audio.play('star', { i }); } });
        }
        const pl = hasKey('party') ? T('party') : T('great');
        PK.UI.say(pl);
        speak(pl);   // queued after the found line
        PK.UI.setDots(world.roundsPerLevel || 4, ((e.round != null ? e.round : world.round) % (world.roundsPerLevel || 4)) + 1);
        break;
      }
      case 'talk': PK.UI.say(''); PK.UI.setDots(world.roundsPerLevel || 4, world.roundsPerLevel || 4); openTalk(e.talk || world.talk); break;
      case 'talkAsk': {   // no answer yet: ask again, and after the 2nd re-ask glow the right answer
        const tk = e.talk || world.talk;
        if (tk && e.n <= 3) speak(T(tk.promptKey, tk.params || {}), { priority: true });   // stop talking to an empty room
        if (e.n >= 4 && !bot) { pause(); break; }
        if (tk && (e.n >= 2 || tk.glowAnswer || e.glowAnswer)) PK.UI.glowTalk(tk.answerId);
        break;
      }
      case 'talkResult': {
        stats.talks++; if (e.correct) stats.talkRight++;
        PK.UI.markTalk(e.choiceId, e.answerId);
        const ans = (world.talk && world.talk.choices.find(c => c.id === e.answerId)) || {};
        if (e.correct) {
          PK.Audio.play('talkRight');
          render.burst('star', view.W / 2, view.H / 2, { onDone: () => { shownStars++; PK.UI.setStars(shownStars, true); PK.Audio.play('star'); } });
          speak(T('talk.right'), { interrupt: true });
        } else {
          PK.Audio.play('wrong');
          speak(PK.I18N.talkWrong ? PK.I18N.talkWrong(curLang(), ans.kind, ans.value) : T('talk.wrong', { answer: NAME(ans.kind, ans.value) }), { interrupt: true });
        }
        break;
      }
      case 'levelDone':
        PK.Audio.play('level'); PK.UI.say('');
        if (mode === 'talk') { mode = 'play'; PK.UI.only(); }
        break;
      case 'sessionDone': {
        PK.Audio.play('fanfare');
        weather.setWeather(3, {}); if (weather.setNight) weather.setNight(true);   // the rainbow beach party
        render.burst('confetti', 0, 0);
        progress.totalStars += e.stars || 0; progress.sessions++;
        PK.Storage.setJSON('progress', progress);
        shownStars = e.stars || shownStars; PK.UI.setStars(shownStars);
        $('doneStars').textContent = e.stars || 0;
        $('doneTitle').textContent = T('session.done', { stars: e.stars || 0 });
        speak(T('session.done', { stars: e.stars || 0 }), { interrupt: true });
        mode = 'done';
        PK.UI.only('scrDone'); PK.UI.show('hud', false); PK.UI.say('');
        if (autoRestart) setTimeout(() => { if (mode === 'done') startGame(); }, 1500 / speed);
        break;
      }
    }
  }

  /* ---------- Talk time ---------- */
  function openTalk(talk) {
    if (!talk) return;
    mode = 'talk';
    if (world.cancelDrag) world.cancelDrag();
    const canMic = S.mic && PK.Voice && PK.Voice.canListen && PK.Voice.canListen() && !FLAGS.bot;
    PK.UI.openTalk(talk, curLang(), id => { PK.Audio.play('click'); world.talkAnswer(id); }, canMic, curAge());
    const q = T(talk.promptKey, talk.params || {});
    speakPrompt(T('talk.intro') + ' ' + q, { priority: true });   // queued after the round's praise, not cutting it off
  }
  function listen() {
    const talk = world.talk;
    if (!talk || world.state !== 'talk' || !PK.Voice || !PK.Voice.canListen()) return;
    if (PK.Voice.stop) PK.Voice.stop();
    PK.Audio.play('listen');
    PK.UI.setListening(true, T('ui.listening'));
    const choices = talk.choices.map(c => ({ id: c.id, words: PK.I18N.words(curLang(), c.kind, c.value) }));
    PK.Voice.listen({ lang: curLang(), choices, timeoutMs: 6000 }).then(res => {
      PK.UI.setListening(false, T('ui.tapOrSay'));
      if (world.state !== 'talk') return;
      if (res && res.id != null) world.talkAnswer(res.id);
      else if (res && res.reason === 'not-allowed') { $('btnMic').classList.add('hidden'); speak(T('ui.micDenied')); }
      else speak(T('ui.tapOrSay'));
    }).catch(() => PK.UI.setListening(false, T('ui.tapOrSay')));
  }

  /* ---------- loop ---------- */
  let last = 0, slowAcc = 0, fastAcc = 0, pendingResize = false;
  function frame(ts) {
    requestAnimationFrame(frame);
    if (document.hidden) { last = ts; return; }
    let dt = last ? (ts - last) / 1000 : 0.016;
    last = ts;
    const raw = dt;
    // a backing-store resize clears the canvas: do it before drawing, never between draw and present (pink flash)
    if (pendingResize) { pendingResize = false; render.resize(view.W, view.H, renderScale()); }
    dt = Math.min(dt, 0.1);
    stats.frames++;
    if (mode === 'play' || mode === 'talk' || mode === 'done') {
      let left = dt * speed;
      world.wind = (weather.ambient && weather.ambient.wind) || 0;
      while (left > 1e-6) {
        const step = Math.min(left, 1 / 30);
        if (bot && (mode === 'play' || mode === 'talk')) bot.step(step);
        world.update(step);
        handleEvents();
        left -= step;
      }
    }
    weather.update(dt * Math.min(speed, 4), {});
    const speaking = PK.Voice && PK.Voice.isSpeaking ? PK.Voice.isSpeaking() : false;
    PK.Audio.duck(speaking);
    render.draw(world, weather, { dt: dt * Math.min(speed, 4), lang: curLang(), title: mode === 'title' || mode === 'loading', speaking, done: mode === 'done', compact: window.innerWidth > window.innerHeight, debug: FLAGS.debug });
    adapt(raw);
  }
  function adapt(raw) {  // adaptive quality: step the render scale down when frames stay slow
    if (raw > 0.5) return;
    if (raw > 0.022) { slowAcc += raw; fastAcc = 0; stats.slowFrames++; } else { slowAcc = Math.max(0, slowAcc - raw * 0.5); fastAcc += raw; }
    // only the backing store shrinks: World.setViewport would cancel the child's drag (sister-game lesson)
    if (slowAcc > 1.5 && quality > 0.6) { quality *= 0.85; render.quality = Math.max(0.5, quality); slowAcc = 0; pendingResize = true; }
  }

  /* ---------- input ---------- */
  function toLogical(cx, cy) { return { x: (cx - view.left) / view.s, y: (cy - view.top) / view.s }; }
  function onDown(p) {
    if (mode !== 'play' || bot) return;
    world.pointerDown(p.x, p.y);   // hiding places, Kai (repeat), the crab
  }
  function repeatPrompt() {
    if (!lastAsk || world.state !== 'round') return;
    PK.Audio.play('click');
    if (world.pip) { world.pip.mood = 'think'; world.pip.moodT = 1.2; }
    const cp = currentPrompt(); promptUntil = 0; speakPrompt(cp, { interrupt: true });
  }

  function bindUI() {
    PK.Input.kidProof();
    PK.Input.attach($('game'), {
      toLogical,
      down: (x, y) => onDown({ x, y }),       // PK.Input calls handlers with (x, y, ev) in logical px
      move: (x, y) => { if (mode === 'play' && !bot) world.pointerMove(x, y); },
      up: (x, y) => { if (mode === 'play' && !bot) world.pointerUp(x, y); },
      cancel: () => { if (world.cancelDrag) world.cancelDrag(); }
    });
    const unlock = () => { PK.Audio.unlock(); if (PK.Voice) PK.Voice.unlock(); };
    ['touchend', 'click', 'keydown'].forEach(ev => document.addEventListener(ev, unlock, { capture: true, passive: true }));

    $('btnPlay').addEventListener('click', () => { PK.Audio.play('click'); startGame(); });
    $('bubble').addEventListener('click', repeatPrompt);
    $('btnPause').addEventListener('click', () => { PK.Audio.play('click'); pause(); });
    $('btnResume').addEventListener('click', () => { PK.Audio.play('click'); resume(); });
    $('btnHome').addEventListener('click', () => { PK.Audio.play('click'); goTitle(); });
    $('btnAgain').addEventListener('click', () => { PK.Audio.play('click'); startGame(); });
    $('btnDoneHome').addEventListener('click', () => { PK.Audio.play('click'); goTitle(); });
    $('btnMic').addEventListener('click', listen);
    // volume: settings slider + big − / + in the pause menu
    $('optVolume').addEventListener('input', () => { S.volume = +$('optVolume').value / 100; saveSettings(); applyAudio(); });
    $('optVolume').addEventListener('change', () => PK.Audio.play('pop'));
    const step = d => { S.volume = Math.max(0, Math.min(1, Math.round(((S.volume == null ? 1 : S.volume) + d) * 10) / 10)); saveSettings(); applyAudio(); PK.Audio.play('pop'); };
    $('btnVolDown').addEventListener('click', () => step(-0.1));
    $('btnVolUp').addEventListener('click', () => step(0.1));
    document.querySelectorAll('[data-lang]').forEach(b => b.addEventListener('click', () => {
      S.lang = b.dataset.lang; langOverride = null; saveSettings(); PK.UI.applyLang(curLang()); applyAudio(); PK.UI.setTitleInfo(progress.totalStars, curAge(), curLang());
      updateVoiceInfo();
      PK.Audio.play('click');
      if (mode === 'title') speak(T('ui.welcome'), { interrupt: true });
    }));
    // parent gate: hold the gear for 2 s
    const gear = $('btnParents');
    PK.Input.holdButton(gear, 2000, () => { gear.style.setProperty('--p', 0); openSettings(); },
      p => { gear.style.setProperty('--p', p); gear.classList.toggle('holding', p > 0); });
    gear.addEventListener('click', () => { gear.classList.add('tip'); setTimeout(() => gear.classList.remove('tip'), 1600); });
    PK.UI.bindSettings(S, k => {
      saveSettings();
      if (k === 'sfx' || k === 'music' || k === 'voice') applyAudio();
      if (k === 'age') { ageOverride = null; PK.UI.setTitleInfo(progress.totalStars, curAge(), curLang()); }
      if (k === 'name' && PK.I18N.setChild) PK.I18N.setChild(S.name);
    }, curAge);
    $('btnSettingsDone').addEventListener('click', () => { PK.Audio.play('click'); PK.UI.only('scrTitle'); PK.UI.setTitleInfo(progress.totalStars, curAge(), curLang()); });

    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', () => setTimeout(applySize, 250));
    if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { pause(); PK.Audio.suspend(); if (PK.Voice) PK.Voice.stop(); }
      else PK.Audio.resume();
    });
    window.addEventListener('blur', () => { if (world && world.cancelDrag) world.cancelDrag(); });
  }
  function openSettings() {
    PK.Audio.play('click');
    PK.UI.refreshSettings();
    updateVoiceInfo();
    PK.UI.only('scrSettings');
  }
  function updateVoiceInfo() {
    if (!PK.Voice) return;
    const has = PK.Voice.hasVoice ? PK.Voice.hasVoice(curLang()) : false;
    const nm = PK.Voice.voiceName ? PK.Voice.voiceName() : '';
    const mic = PK.Voice.canListen && PK.Voice.canListen();
    const v = has ? (curLang() === 'vi' ? 'Giọng đọc: ' : 'Voice: ') + (nm || '✓') : (curLang() === 'vi' ? 'Máy chưa có giọng tiếng Việt — vào Cài đặt › Trợ năng › Nội dung được đọc để tải giọng.' : 'No voice for this language on this device yet.');
    const m = mic ? '' : ' · ' + T('ui.micUnsupported');
    PK.UI.setVoiceInfo(v + m);
  }

  /* ---------- test hooks ---------- */
  function hooks() {
    const prev = PK.debug || {};
    PK.debug = prev;
    Object.defineProperties(prev, Object.getOwnPropertyDescriptors({
      get world() { return world; }, get weather() { return weather; }, get mode() { return mode; }, stats,
      voiceLog: (PK.Voice && PK.Voice.log) || prev.voiceLog || [],
      getState() {
        return { mode, state: world.state, level: world.level, topic: world.topic, round: world.round, stars: world.stars,
          phase: world.phase, ask: world.ask, places: (world.places || []).length, friends: (world.friends || []).length, W: view.W, H: view.H, ins: view.ins, settings: Object.assign({}, S), speed };
      },
      setSpeed(n) { speed = Math.max(0.1, +n || 1); applyAudio(); },
      startGame, goTitle,
      setBot(on, skill) { bot = on ? new PK.Bot(world, { skill: skill == null ? FLAGS.botSkill : skill, seed: 7 }) : null; },
      setAutoRestart(on) { autoRestart = !!on; },
      gotoLevel(i) { world.startLevel(i); },
      get bot() { return bot; }, view: () => view, render: () => render,
      placeScreen(id) {
        const b = world.placeHit ? world.placeHit(id) : null; if (!b) return null;
        return { x: view.left + b.x * view.s, y: view.top + b.y * view.s, w: b.w * view.s, h: b.h * view.s };
      },
      pipScreen() {
        const b = world.pipHit ? world.pipHit() : null; if (!b) return null;
        return { x: view.left + b.x * view.s, y: view.top + b.y * view.s, w: b.w * view.s, h: b.h * view.s };
      },
      answerId() { return world.answerId ? world.answerId() : null; },
      toScreen(x, y) { return { x: view.left + x * view.s, y: view.top + y * view.s }; },
      audio: () => PK.Audio
    }));
  }

  /* ---------- boot ---------- */
  async function boot() {
    await PK.Storage.init();
    S = Object.assign({}, DEF, PK.Storage.getJSON('settings', {}));
    Object.assign(progress, PK.Storage.getJSON('progress', {}));
    PK.UI.applyLang(curLang());
    if (PK.I18N && PK.I18N.setChild) PK.I18N.setChild(S.name);
    if (PK.Voice) PK.Voice.init({ lang: curLang(), enabled: voiceOn() });
    render = new PK.Renderer($('game')); PK.render = render;
    world = new PK.World({ seed: FLAGS.seed != null ? FLAGS.seed : (Date.now() & 0x7fffffff), age: FLAGS.age || S.age, lang: curLang() });
    weather = new PK.Weather({ width: 960, height: 720, seed: 11 });
    hooks();
    bindUI();
    applySize();
    if (weather.setNight) weather.setNight(false, { instant: true });
    weather.setWeather(0, { instant: true });
    await PK.Assets.load();
    if (PK.Assets.spots && PK.World.applySpots) { PK.World.applySpots(PK.Assets.spots); world.setViewport(view.W, view.H, view.ins); }
    render.prewarm(world.layout, 0);
    applyAudio();
    if (FLAGS.bot) bot = new PK.Bot(world, { skill: FLAGS.botSkill, seed: 7 });
    PK.UI.only('scrTitle');
    PK.UI.setTitleInfo(progress.totalStars, curAge(), curLang());
    mode = 'title';
    requestAnimationFrame(frame);
    if (FLAGS.autostart) startGame();
    if (PK.Voice && PK.Voice.onVoicesChanged) PK.Voice.onVoicesChanged(updateVoiceInfo);
  }
  window.addEventListener('DOMContentLoaded', () => boot().catch(e => { console.error(e); }));
})(window.PK = window.PK || {});
