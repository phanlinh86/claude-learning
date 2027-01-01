/* FD main (Toto's Snow Globes) — boots the game, sizes the canvas for any phone/tablet shape, runs the loop and turns
 * world events into voice, sound, effects and UI. */
(function (FD) {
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
  const T = (key, p) => (FD.I18N ? FD.I18N.t(curLang(), key, Object.assign({ child: S.name || '' }, p || {})) : key);
  const NAME = (kind, v) => (FD.I18N ? FD.I18N.name(curLang(), kind, v) : String(v));

  /* ---------- settings (URL flags never saved) ---------- */
  const DEF = { age: 4, lang: (navigator.language || 'en').toLowerCase().startsWith('vi') ? 'vi' : 'en', name: '', sfx: true, music: true, voice: true, mic: true, volume: 1 };
  let S = Object.assign({}, DEF);
  let langOverride = FLAGS.lang === 'vi' || FLAGS.lang === 'en' ? FLAGS.lang : null;   // URL ?lang= is session-only
  const curLang = () => langOverride || S.lang;
  let ageOverride = FLAGS.age || null;           // URL ?age= is session-only; a parent's pick wins
  const curAge = () => ageOverride || S.age;
  const saveSettings = () => FD.Storage.setJSON('settings', S);
  const progress = { totalStars: 0, sessions: 0 };

  let world, weather, render, bot = null;
  let mode = 'loading';            // loading | title | play | paused | talk | done
  let speed = FLAGS.speed, autoRestart = FLAGS.autorestart;
  let view = { W: 960, H: 720, s: 1, left: 0, top: 0, ins: { top: 0, right: 0, bottom: 0, left: 0 } };
  const stats = { sessions: 0, rounds: 0, correct: 0, wrong: 0, misses: 0, talks: 0, talkRight: 0, frames: 0, slowFrames: 0 };
  let rewardSaid = false, lastMatchAt = 0, promptUntil = 0, lastWrongSay = 0, idleSaid = 0, lastName = '', firstAsk = true, shownStars = 0, lastRoundEvt = null, missSay = 0, lastGrabSay = 0, lastPraise = 0, lastCritterSay = 0, flipLineLevel = -1;
  const quiet = () => !(FD.Voice && FD.Voice.isSpeaking());
  // a leaf's name may cut in only when it would not cut the instruction, a match / mismatch line or a critter's arrival
  const nameMayInterrupt = now => canInterrupt() && now - lastMatchAt > 2600 && now - lastWrongSay > 2600 && now - lastCritterSay > 1500;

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
  function measureHud() {   // the real DOM HUD + speech bubble in logical px (rewards must not perch under them)
    const box = (r, pad) => ({ x: (r.left - view.left) / view.s - pad, y: 0, w: r.width / view.s + 2 * pad, h: (r.bottom - view.top) / view.s + pad });
    const h = $('hud').getBoundingClientRect(), b = $('bubble').getBoundingClientRect();
    let k = h.width > 0 ? box(h, 8) : { x: view.W - view.ins.right - 430, y: 0, w: 430, h: view.ins.top + 115 };   // hidden: estimate
    if (b.width > 0) {   // union with the bubble (on phones it sits below the HUD, lower than the world's own estimate)
      const bb = box(b, 10), x0 = Math.min(k.x, bb.x), x1 = Math.max(k.x + k.w, bb.x + bb.w);
      k = { x: x0, y: 0, w: x1 - x0, h: Math.max(k.h, bb.h) };
    }
    return k;
  }
  function applySize() {
    const prev = view;
    view = computeView();
    if (world) world.hudKeep = measureHud();
    // rotation while holding an item: the finger's old logical point is meaningless now → put it back quietly
    if (world && world.cancelDrag && (prev.W !== view.W || prev.H !== view.H)) world.cancelDrag();
    const rs = renderScale();
    const c = $('game');
    c.style.width = view.cssW + 'px'; c.style.height = view.cssH + 'px';
    c.style.left = view.left + 'px'; c.style.top = view.top + 'px';
    render.resize(view.W, view.H, rs);
    world.setViewport(view.W, view.H, view.ins);
    // anything still travelling from the old layout starts inside the new screen
    for (const it of []) {   // the card world re-lays itself out in setViewport
      const m = 50;
      const cx = v => Math.max(m, Math.min(view.W - m, v)), cy = v => Math.max(m, Math.min(view.H - m, v));
      it.x = cx(it.x); it.y = cy(it.y);
      if (it._px != null) { it._px = cx(it._px); it._py = cy(it._py); }
    }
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
    FD.UI.placeBubble(r);
  }
  function updateHudStarTarget() {
    const p = FD.UI.hudStarPoint();
    if (p.x || p.y) render.hudStar = { x: (p.x - view.left) / view.s, y: (p.y - view.top) / view.s };
  }
  let resizeT = 0;
  function onResize() { clearTimeout(resizeT); resizeT = setTimeout(applySize, 120); }

  /* ---------- voice ---------- */
  const voiceOn = () => S.voice && !FLAGS.novoice && speed <= 1.01 && !FLAGS.mute;
  function speak(text, opt) {
    if (!text) return;
    if (FD.Voice) FD.Voice.say(text, opt || {});
  }
  function applyAudio() {
    FD.Audio.setOptions({ sfx: S.sfx, music: S.music, muted: FLAGS.mute, volume: S.volume == null ? 1 : S.volume });
    if (FD.Voice) { FD.Voice.setLang(curLang()); FD.Voice.setEnabled(voiceOn()); if (FD.Voice.setVolume) FD.Voice.setVolume(S.volume == null ? 1 : S.volume); }
    const vl = $('volLevel'); if (vl) vl.textContent = Math.round((S.volume == null ? 1 : S.volume) * 100) + '%';
    const vs = $('optVolume'); if (vs && document.activeElement !== vs) vs.value = Math.round((S.volume == null ? 1 : S.volume) * 100);
  }
  // the instruction is the most important line: praise / wrong lines must not cut it off (playtest P1-2)
  // protected from the moment it is queued until it has been spoken (playtest P1-2: it often waits in the queue)
  let pendingPrompt = '';
  function speakPrompt(txt, opt) {
    if (!txt) return;
    if (!voiceOn() || !FD.Voice) { promptUntil = performance.now() + 300 + 72 * txt.length; speak(txt, opt); return; }
    pendingPrompt = txt; promptUntil = Infinity;
    const p = FD.Voice.say(txt, opt || {});
    const done = () => { if (pendingPrompt === txt && promptUntil === Infinity) promptUntil = 0; };
    if (p && p.then) p.then(done, done); else promptUntil = performance.now() + 300 + 72 * txt.length;
  }
  const canInterrupt = () => performance.now() > promptUntil;
  function promptText(e) {
    return T(e.promptKey, e.params || {});
  }

  /* ---------- game flow ---------- */
  function startGame() {
    FD.Audio.unlock();
    world.setAge(curAge()); world.setLang(curLang());
    // chapters rotate between sessions: never the last session's topic list, nor the one before it (MECHANICS D22)
    const last = FD.Storage.getJSON('lastTopics', null), last2 = FD.Storage.getJSON('lastTopics2', null);
    world.newSession({ lastTopics: last, lastTopics2: last2 });
    if (world.levels) { if (last) FD.Storage.setJSON('lastTopics2', last); FD.Storage.setJSON('lastTopics', world.levels); }
    if (FLAGS.level != null) world.startLevel(Math.max(0, Math.min(3, FLAGS.level | 0)));
    shownStars = 0; FD.UI.setStars(0);
    mode = 'play';
    FD.UI.only(); FD.UI.show('hud'); FD.UI.say('');
    FD.Audio.setMood(world.level || 0); FD.Audio.startMusic();
    applyAudio();
    stats.sessions++;
    requestAnimationFrame(() => { updateHudStarTarget(); placeBubble(); applySize(); });
  }
  function goTitle() {
    mode = 'title';
    if (FD.Voice) FD.Voice.stop();
    FD.Audio.stopMusic();
    FD.UI.only('scrTitle'); FD.UI.show('hud', false); FD.UI.say('');
    FD.UI.setTitleInfo(progress.totalStars, curAge(), curLang());
    weather.setWeather(0, {});
  }
  function pause() {
    if (mode !== 'play' && mode !== 'talk') return;
    mode = 'paused';
    if (world.cancelDrag) world.cancelDrag();
    if (FD.Voice) { FD.Voice.stop(); if (FD.Voice.stopListening) FD.Voice.stopListening(); }
    FD.Audio.stopMusic();
    FD.UI.only('scrPause');
  }
  function resume() {
    if (mode !== 'paused') return;
    mode = world.state === 'talk' ? 'talk' : 'play';
    idleSaid = 0;   // a returning child gets the nudges again before the next auto-pause
    FD.UI.only(mode === 'talk' ? 'scrTalk' : undefined);
    FD.Audio.startMusic();
  }

  let lastPromptText = '';
  function currentPrompt() {   // prompts have several wordings: repeat the one Dee said, word for word
    if (lastPromptText) return lastPromptText;
    const p = world.prompt ? world.prompt() : null;
    return p ? promptText(p) : (lastRoundEvt ? promptText(lastRoundEvt) : '');
  }
  // names: only when Dee is quiet, and not the same name again within 3 s (playtest M2)
  function sayName(txt, now) {
    if (!txt || (FD.Voice && FD.Voice.isSpeaking())) return;
    if (now - lastGrabSay < 700 || (txt === lastName && now - lastGrabSay < 3000)) return;
    lastGrabSay = now; lastName = txt;
    speak(txt);
  }
  function handleEvents() {
    const evs = world.drainEvents();
    for (const e of evs) onEvent(e);
  }
  function cardById(id) { return (world.cards || []).find(c => c.id === id); }
  const toCss = r => r && ({ x: view.left + r.x * view.s, y: view.top + r.y * view.s, w: r.w * view.s, h: r.h * view.s });

  function onEvent(e) {
    const L = world.layout;
    switch (e.type) {
      case 'level':
        weather.setWeather(e.level, {});
        FD.Audio.setMood(e.level); FD.Audio.play('chapter');
        FD.UI.setDots(world.roundsPerLevel || 5, 0);
        speak(T('ui.chapter', { n: e.level + 1 }) + '. ' + T('topic.' + e.topic), { interrupt: true });
        if (quiet()) speak(T('weather.' + e.level));   // the season line only when Toto is quiet: the prompt matters more
        FD.UI.say(T('topic.' + e.topic));
        render.prewarm(L, e.level + 1);
        if (e.level === 2) FD.Audio.play('whoosh');
        break;
      case 'round': {
        lastRoundEvt = e; stats.rounds++; idleSaid = 0;
        FD.UI.setDots(world.roundsPerLevel || 5, e.round % (world.roundsPerLevel || 5));
        const txt = promptText(e);
        lastPromptText = txt; rewardSaid = false;
        FD.UI.say(txt); speakPrompt(txt, { priority: true });
        break;
      }
      case 'scroll': FD.UI.hideBubbleUntil = performance.now() + 2400; FD.UI.say(''); break;   // the camera pans (bubble hidden so the hornbill shows); the swing events carry the sounds
      case 'swing': {           // Toto grabs the hornbill's liana, swings across and lands on the next stump
        if (e.phase === 'leap') { FD.Audio.play('hop'); if (quiet()) speak(T('swing')); }   // once per scroll, only when quiet
        else if (e.phase === 'grab') FD.Audio.play('swing'); else if (e.phase === 'land') {
          FD.Audio.play('thump'); FD.UI.flushBubble();
          const LG = world.layout.bao; if (LG) render.burst('land', LG.x, LG.y);
        }
        break;
      }
      case 'backflip':
        FD.Audio.play('boing');
        if (quiet() && (flipLineLevel !== world.level || Math.random() < 0.4)) { flipLineLevel = world.level; speak(T('backflip')); }
        break;
      case 'critter': {   // surprise friends: a tree frog, a gecko, a hummingbird — never a mistake
        const sound = { ptero_baby: 'squawk', trike: 'squeak', dragonfly: 'twinkle' }[e.critter];
        if (e.action === 'enter') {
          FD.Audio.play('surprise');
          if (FD.I18N.sayCritter) { speak(FD.I18N.sayCritter(curLang(), e.critter)); lastCritterSay = performance.now(); }
        } else if (e.action === 'land') FD.Audio.play('squawk', { soft: true });
        else if (e.action === 'stop') FD.Audio.play('squeak', { soft: true });
        else if (e.action === 'hop') FD.Audio.play('trikehop');
        else if (e.action === 'tap') {
          FD.Audio.play(sound); if (e.critter === 'ptero_baby') FD.Audio.play('flutter');
          if (e.critter === 'dragonfly' && weather.burst) weather.burst(e.x, e.y, { kind: 'sparkle' });
          render.burst('sparkle', e.x, e.y);
          if (canInterrupt() && FD.I18N.sayCritter) speak(FD.I18N.sayCritter(curLang(), e.critter, 'tap'), { interrupt: !(FD.Voice && FD.Voice.isSpeaking()) });
        }
        break;
      }
      case 'peek': FD.Audio.play('peek'); if (world.round === 0 && (!FD.Voice || !FD.Voice.isSpeaking())) speak(T('peek')); break;   // first tree of a chapter only (playtest P3-2), never a backlog
      case 'hide': if (world.round === 0 && (!FD.Voice || !FD.Voice.isSpeaking())) speak(T('hide')); break;
      case 'clack': FD.Audio.play('clack', { v: e.v }); break;
      case 'shake': FD.Audio.play('shake', { amp: e.amp }); break;   // a globe gives a shake and the snow whirls up
      case 'bubbles': {   // the petals pass half-open: a puff of golden pollen
        const c = cardById(e.id);
        render.burst('bubbles', e.x + (world.phase === 'scroll' ? (world.buildingDx || 0) : 0), e.y, { n: 6, w: c ? 0.4 * c.w : 40 });
        FD.Audio.play('bubble');
        break;
      }
      case 'dealStart': if (world.round === 0 && quiet()) speak(T('deal')); break;   // the first tree of a chapter sprouts
      case 'deal': FD.Audio.play('deal'); break;                                      // a bud sprouts on its branch
      case 'land': {   // a bud has sprouted / bloomed: a puff of leaf bits and a soft pop
        const c = cardById(e.id);
        render.burst('dust', e.x + (world.phase === 'scroll' ? (world.buildingDx || 0) : 0), e.y, { hard: !!e.hard, w: c ? c.w : 110 });
        FD.Audio.play(e.kind === 'deal' ? 'deal' : 'thud', { soft: !e.hard });   // a sprout pops; a bloom hop lands softly
        break;
      }
      case 'bloom': { FD.Audio.play('pop'); const c = cardById(e.id); const C = c && c.face && c.face.color && FD.DoorArt && FD.DoorArt.COLORS && FD.DoorArt.COLORS[c.face.color]; render.burst('bloom', e.x, e.y, { color: C ? (C.base || C.fill) : null }); break; }
      case 'cheer':
        FD.Audio.play('cheer');
        render.burst('petals', e.x, e.y, { w: (world.layout.grid && world.layout.grid.building ? world.layout.grid.building.w : 300) * 0.85 });
        if (world.round >= (world.roundsPerLevel || 4) - 1 || !(FD.Voice && FD.Voice.isSpeaking())) speak(T('cheer'));
        break;
      case 'flip': {
        FD.Audio.play('flip');
        if (e.open === 2) { lastPraise = 0; break; }   // the match / mismatch line names both windows a moment later (playtest P2-4)
        const line = FD.I18N.sayFlip ? FD.I18N.sayFlip(curLang(), Object.assign({ topic: world.topic }, e)) : '';
        speak(line, { interrupt: nameMayInterrupt(performance.now()) });   // the leaf's name is the lesson; queued behind the important lines
        break;
      }
      case 'tap': {
        const now = performance.now();
        if (now - lastGrabSay < 900) break;
        lastGrabSay = now;
        FD.Audio.play('tapcard');
        speak(FD.I18N.sayFlip ? FD.I18N.sayFlip(curLang(), Object.assign({ topic: world.topic }, e)) : '', { interrupt: nameMayInterrupt(now) });
        break;
      }
      case 'match': {
        stats.correct++;
        FD.Audio.play('match', { count: e.found || 0 });
        const ca = cardById(e.a), cb = cardById(e.b);
        for (const c of [ca, cb]) if (c) render.burst('pop', c.x, c.y, { color: (c.face && c.face.color) || null, size: c.w * 1.2 });
        lastMatchAt = performance.now();
        speak(FD.I18N.sayMatch ? FD.I18N.sayMatch(curLang(), Object.assign({ topic: world.topic }, e)) : T('praise'), { interrupt: true });
        break;
      }
      case 'mismatch': {
        stats.wrong++;
        FD.Audio.play('hmm');
        const nowW = performance.now();
        const say = nowW - lastWrongSay > 300;
        lastWrongSay = nowW;
        if (say) {
          speak(FD.I18N.sayMismatch ? FD.I18N.sayMismatch(curLang(), Object.assign({ topic: world.topic }, e)) : T('wrong'), { interrupt: canInterrupt() });
        }
        break;
      }
      case 'hint': {
        FD.Audio.play('hint');
        for (const id of [e.a, e.b]) { const c = cardById(id); if (c) render.burst('hint', c.x, c.y, { size: c.w }); }
        if (!e.idle) speak(T('hint'));
        break;
      }
      case 'idle':
        if (++idleSaid <= 4) speak(T('idle') + ' ' + currentPrompt());   // then stay quiet: maybe nobody is there
        else if (idleSaid >= 5 && !bot) pause();   // ≈ 2 min without a tap: nobody is playing — pause the music and the game
        break;
      case 'roundDone': {
        FD.Audio.play('round');
        const n = e.stars || 1;
        const hb = L.baoRect;
        const sx = hb ? hb.x + hb.w / 2 : L.bao.x, sy = hb ? hb.y : L.bao.y - L.bao.h;
        for (let i = 0; i < n; i++) {
          render.burst('star', sx, sy, {
            delay: i * 0.22, onDone: () => { shownStars++; FD.UI.setStars(shownStars, true); FD.Audio.play('star', { i }); }
          });
        }
        FD.UI.setDots(world.roundsPerLevel || 5, ((e.round != null ? e.round : world.round) % (world.roundsPerLevel || 5)) + 1);
        break;
      }
      case 'talk': openTalk(e.talk || world.talk); break;
      case 'talkAsk': {   // no answer yet: ask again, and after the 2nd re-ask glow the right answer
        const tk = e.talk || world.talk;
        if (tk && e.n <= 3) speak(T(tk.promptKey, tk.params || {}), { priority: true });   // stop talking to an empty room
        if (e.n >= 4 && !bot) { pause(); break; }
        if (e.n >= 2 || (tk && tk.glowAnswer)) FD.UI.glowTalk(tk.answerId);
        break;
      }
      case 'talkResult': {
        stats.talks++; if (e.correct) stats.talkRight++;
        FD.UI.markTalk(e.choiceId, e.answerId);
        const ans = (world.talk && world.talk.choices.find(c => c.id === e.answerId)) || {};
        if (e.correct) {
          FD.Audio.play('talkRight');
          render.burst('star', view.W / 2, view.H / 2, { onDone: () => { shownStars++; FD.UI.setStars(shownStars, true); FD.Audio.play('star'); } });
          speak(T('talk.right'), { interrupt: true });
        } else {
          FD.Audio.play('wrong');
          speak(FD.I18N.talkWrong ? FD.I18N.talkWrong(curLang(), ans.kind, ans.value) : T('talk.wrong', { answer: NAME(ans.kind, ans.value) }), { interrupt: true });
        }
        break;
      }
      case 'levelDone':
        FD.Audio.play('level');
        if (mode === 'talk') { mode = 'play'; FD.UI.only(); }
        break;
      case 'sessionDone': {
        FD.Audio.play('fanfare');
        weather.setWeather(3, {});                 // the rainbow party over the ice
        render.burst('confetti', 0, 0);
        progress.totalStars += e.stars || 0; progress.sessions++;
        FD.Storage.setJSON('progress', progress);
        shownStars = e.stars || shownStars; FD.UI.setStars(shownStars);
        $('doneStars').textContent = e.stars || 0;
        const doneTxt = T('session.done', { stars: e.stars || 0 }).replace(/\b1 stars\b/, '1 star').replace(/(\d) /g, '$1\u00A0');
        $('doneTitle').textContent = doneTxt;
        speak(doneTxt, { interrupt: true });
        mode = 'done';
        FD.UI.only('scrDone'); FD.UI.show('hud', false); FD.UI.say('');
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
    const canMic = S.mic && FD.Voice && FD.Voice.canListen && FD.Voice.canListen() && !FLAGS.bot;
    FD.UI.openTalk(talk, curLang(), id => { FD.Audio.play('click'); world.talkAnswer(id); }, canMic, curAge());
    const q = T(talk.promptKey, talk.params || {});
    speakPrompt(T('talk.intro') + ' ' + q, { priority: true });   // queued after the round's praise, not cutting it off
  }
  function listen() {
    const talk = world.talk;
    if (!talk || world.state !== 'talk' || !FD.Voice || !FD.Voice.canListen()) return;
    if (FD.Voice.stop) FD.Voice.stop();
    FD.Audio.play('listen');
    FD.UI.setListening(true, T('ui.listening'));
    const choices = talk.choices.map(c => ({ id: c.id, words: FD.I18N.words(curLang(), c.kind, c.value) }));
    FD.Voice.listen({ lang: curLang(), choices, timeoutMs: 6000 }).then(res => {
      FD.UI.setListening(false, T('ui.tapOrSay'));
      if (world.state !== 'talk') return;
      if (res && res.id != null) world.talkAnswer(res.id);
      else if (res && res.reason === 'not-allowed') { $('btnMic').classList.add('hidden'); speak(T('ui.micDenied')); }
      else speak(T('ui.tapOrSay'));
    }).catch(() => FD.UI.setListening(false, T('ui.tapOrSay')));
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
      world.wind = (weather.ambient && weather.ambient.wind) || 0;   // the breeze sways the hanging leaves
      while (left > 1e-6) {
        const step = Math.min(left, 1 / 30);
        if (bot && (mode === 'play' || mode === 'talk')) bot.step(step);
        world.update(step);
        handleEvents();
        left -= step;
      }
    }
    weather.update(dt * Math.min(speed, 4), { groundY: world.layout.groundY });
    const speaking = FD.Voice && FD.Voice.isSpeaking ? FD.Voice.isSpeaking() : false;
    FD.Audio.duck(speaking);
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
    const hit = world.pointerDown(p.x, p.y);   // a leaf, a surprise friend, or Toto
    if (hit === 'bao') repeatPrompt();         // tapping Toto (or the bubble) repeats the instruction
    else if (hit == null) busyNudge(p);        // a globe that can't open right now still answers the finger (playtest P2)
  }
  let lastBusy = 0;
  function busyNudge(p) {   // tiny squash on the globe under the finger + a soft glassy "tk", never more than ~3 per second
    const now = performance.now();
    if (now - lastBusy < 300 || !world.cards || !world.cardRect) return;
    for (const c of world.cards) {
      const r = world.cardRect(c);
      if (!r || p.x < r.x - 10 || p.x > r.x + r.w + 10 || p.y < r.y - 10 || p.y > r.y + r.h + 10) continue;
      lastBusy = now;
      if (Math.abs(c.squash || 0) < 0.03) c.squash = 0.045;   // the squash spring relaxes it back
      FD.Audio.play('tapcard');
      break;
    }
  }
  function repeatPrompt() {
    if (!lastRoundEvt || world.state !== 'round') return;
    FD.Audio.play('click');
    world.bao && (world.bao.mood = 'think', world.bao.moodT = 1.2);
    const cp = currentPrompt(); promptUntil = 0; speakPrompt(cp, { interrupt: true });
  }

  function bindUI() {
    FD.Input.kidProof();
    FD.Input.attach($('game'), {
      toLogical,
      down: (x, y) => onDown({ x, y }),       // FD.Input calls handlers with (x, y, ev) in logical px
      move: (x, y) => { if (mode === 'play' && !bot) world.pointerMove(x, y); },
      up: (x, y) => { if (mode === 'play' && !bot) world.pointerUp(x, y); },
      cancel: () => { if (world.cancelDrag) world.cancelDrag(); }
    });
    const unlock = () => { FD.Audio.unlock(); if (FD.Voice) FD.Voice.unlock(); };
    ['touchend', 'click', 'keydown'].forEach(ev => document.addEventListener(ev, unlock, { capture: true, passive: true }));

    $('btnPlay').addEventListener('click', () => { FD.Audio.play('click'); startGame(); });
    $('bubble').addEventListener('click', repeatPrompt);
    $('btnPause').addEventListener('click', () => { FD.Audio.play('click'); pause(); });
    $('btnResume').addEventListener('click', () => { FD.Audio.play('click'); resume(); });
    $('btnHome').addEventListener('click', () => { FD.Audio.play('click'); goTitle(); });
    $('btnAgain').addEventListener('click', () => { FD.Audio.play('click'); startGame(); });
    $('btnDoneHome').addEventListener('click', () => { FD.Audio.play('click'); goTitle(); });
    $('btnMic').addEventListener('click', listen);
    // volume: settings slider + big − / + in the pause menu
    $('optVolume').addEventListener('input', () => { S.volume = +$('optVolume').value / 100; saveSettings(); applyAudio(); });
    $('optVolume').addEventListener('change', () => FD.Audio.play('pop'));
    const step = d => { S.volume = Math.max(0, Math.min(1, Math.round(((S.volume == null ? 1 : S.volume) + d) * 10) / 10)); saveSettings(); applyAudio(); FD.Audio.play('pop'); };
    $('btnVolDown').addEventListener('click', () => step(-0.1));
    $('btnVolUp').addEventListener('click', () => step(0.1));
    document.querySelectorAll('[data-lang]').forEach(b => b.addEventListener('click', () => {
      S.lang = b.dataset.lang; langOverride = null; saveSettings(); FD.UI.applyLang(curLang()); applyAudio(); FD.UI.setTitleInfo(progress.totalStars, curAge(), curLang());
      updateVoiceInfo();
      FD.Audio.play('click');
      if (mode === 'title') speak(T('ui.welcome'), { interrupt: true });
    }));
    // parent gate: hold the gear for 2 s
    const gear = $('btnParents');
    FD.Input.holdButton(gear, 2000, () => { gear.style.setProperty('--p', 0); openSettings(); },
      p => { gear.style.setProperty('--p', p); gear.classList.toggle('holding', p > 0); });
    gear.addEventListener('click', () => { gear.classList.add('tip'); setTimeout(() => gear.classList.remove('tip'), 1600); });
    FD.UI.bindSettings(S, k => {
      saveSettings();
      if (k === 'sfx' || k === 'music' || k === 'voice') applyAudio();
      if (k === 'age') { ageOverride = null; FD.UI.setTitleInfo(progress.totalStars, curAge(), curLang()); }
      if (k === 'name' && FD.I18N.setChild) FD.I18N.setChild(S.name);
    }, curAge);
    $('btnSettingsDone').addEventListener('click', () => { FD.Audio.play('click'); FD.UI.only('scrTitle'); FD.UI.setTitleInfo(progress.totalStars, curAge(), curLang()); });

    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', () => setTimeout(applySize, 250));
    if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { pause(); FD.Audio.suspend(); if (FD.Voice) FD.Voice.stop(); }
      else FD.Audio.resume();
    });
    window.addEventListener('blur', () => { if (world && world.cancelDrag) world.cancelDrag(); });
  }
  function openSettings() {
    FD.Audio.play('click');
    FD.UI.refreshSettings();
    updateVoiceInfo();
    FD.UI.only('scrSettings');
  }
  function updateVoiceInfo() {
    if (!FD.Voice) return;
    const has = FD.Voice.hasVoice ? FD.Voice.hasVoice(curLang()) : false;
    const nm = FD.Voice.voiceName ? FD.Voice.voiceName() : '';
    const mic = FD.Voice.canListen && FD.Voice.canListen();
    const v = has ? (curLang() === 'vi' ? 'Giọng đọc: ' : 'Voice: ') + (nm || '✓') : (curLang() === 'vi' ? 'Máy chưa có giọng tiếng Việt — vào Cài đặt › Trợ năng › Nội dung được đọc để tải giọng.' : 'No voice for this language on this device yet.');
    const m = mic ? '' : ' · ' + T('ui.micUnsupported');
    FD.UI.setVoiceInfo(v + m);
  }

  /* ---------- test hooks ---------- */
  function hooks() {
    const prev = FD.debug || {};
    FD.debug = prev;
    Object.defineProperties(prev, Object.getOwnPropertyDescriptors({
      get world() { return world; }, get weather() { return weather; }, get mode() { return mode; }, stats,
      voiceLog: (FD.Voice && FD.Voice.log) || prev.voiceLog || [],
      getState() {
        return { mode, state: world.state, level: world.level, topic: world.topic, round: world.round, stars: world.stars,
          items: (world.items || []).length, held: world.held, W: view.W, H: view.H, ins: view.ins, settings: Object.assign({}, S), speed };
      },
      setSpeed(n) { speed = Math.max(0.1, +n || 1); applyAudio(); },
      startGame, goTitle,
      setBot(on, skill) { bot = on ? new FD.Bot(world, { skill: skill == null ? FLAGS.botSkill : skill, seed: 7 }) : null; },
      setAutoRestart(on) { autoRestart = !!on; },
      gotoLevel(i) { world.startLevel(i); },
      get bot() { return bot; }, view: () => view, render: () => render,
      cardScreen(id) {
        const c = cardById(id); if (!c) return null;
        const dx = world.phase === 'scroll' ? (world.buildingDx || 0) : 0;
        return { x: view.left + (c.x + dx) * view.s, y: view.top + c.y * view.s, w: c.w * view.s, h: c.h * view.s };
      },
      baoScreen() {
        const r = world.baoBox ? world.baoBox() : world.layout.baoRect;
        if (!r) return null;
        return Object.assign(toCss(r), { body: toCss(r), head: toCss({ x: r.x, y: r.y, w: r.w, h: r.h * 0.45 }) });
      },
      critterScreen() { return toCss(world.critterRect ? world.critterRect() : null); },
      audio: () => FD.Audio
    }));
  }

  /* ---------- boot ---------- */
  async function boot() {
    await FD.Storage.init();
    S = Object.assign({}, DEF, FD.Storage.getJSON('settings', {}));
    Object.assign(progress, FD.Storage.getJSON('progress', {}));
    FD.UI.applyLang(curLang());
    if (FD.I18N && FD.I18N.setChild) FD.I18N.setChild(S.name);
    if (FD.Voice) {
      FD.Voice.init({ lang: curLang(), enabled: voiceOn() });
      const prevStart = FD.Voice.onStart;
      FD.Voice.onStart = t => { if (t === pendingPrompt) promptUntil = performance.now() + 300 + 72 * t.length; if (prevStart) prevStart(t); };
    }
    render = new FD.Renderer($('game')); FD.render = render;
    world = new FD.World({ seed: FLAGS.seed != null ? FLAGS.seed : (Date.now() & 0x7fffffff), age: FLAGS.age || S.age, lang: curLang() });
    weather = new FD.Weather({ width: 960, height: 720, seed: 11 });
    hooks();
    bindUI();
    applySize();
    weather.setWeather(0, { instant: true });
    await FD.Assets.load();
    render.prewarm(world.layout, 0);
    applyAudio();
    if (FLAGS.bot) bot = new FD.Bot(world, { skill: FLAGS.botSkill, seed: 7 });
    FD.UI.only('scrTitle');
    FD.UI.setTitleInfo(progress.totalStars, curAge(), curLang());
    mode = 'title';
    requestAnimationFrame(frame);
    if (FLAGS.autostart) startGame();
    if (FD.Voice && FD.Voice.onVoicesChanged) FD.Voice.onVoicesChanged(updateVoiceInfo);
  }
  window.addEventListener('DOMContentLoaded', () => boot().catch(e => { console.error(e); }));
})(window.FD = window.FD || {});
