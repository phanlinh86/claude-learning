/* OD main (Coco's Chalk Dots) — boots the game, sizes the canvas for any phone/tablet shape, runs the loop and turns
 * world events (a dot pops in, a chalk line zips to the right dot, the shape closes, the picture blooms and comes alive)
 * into voice, sound, chalk dust and UI (docs/VOICE.md §1.2: feedback interrupts, praise / hints queue, prompts are
 * protected). Touches reach the world only through OD.Input (HUD / menus never reach the canvas). */
(function (OD) {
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
  const T1 = (key, p) => (OD.I18N ? OD.I18N.t(curLang(), key, Object.assign({ child: S.name || '' }, p || {})) : key);
  // never the same wording twice in a row: re-roll a variant that repeats the line just spoken
  const T = (key, p) => { let r = T1(key, p); for (let k = 0; k < 3 && r && r === lastSpoken; k++) r = T1(key, p); return r; };

  /* ---------- settings (URL flags never saved) ---------- */
  const DEF = { age: 4, lang: (navigator.language || 'en').toLowerCase().startsWith('vi') ? 'vi' : 'en', name: '', sfx: true, music: true, voice: true, mic: true, volume: 1 };
  let S = Object.assign({}, DEF);
  let langOverride = FLAGS.lang === 'vi' || FLAGS.lang === 'en' ? FLAGS.lang : null;   // URL ?lang= is session-only
  const curLang = () => langOverride || S.lang;
  let ageOverride = FLAGS.age || null;           // URL ?age= is session-only; a parent's pick wins
  const curAge = () => ageOverride || S.age;
  const saveSettings = () => OD.Storage.setJSON('settings', S);
  const progress = { totalStars: 0, sessions: 0 };

  let world, weather, render, bot = null, inputCancel = null;
  const TITLE_MOOD = 2;              // the title shows the café street at sunset
  let mode = 'loading';            // loading | title | play | paused | talk | done
  let speed = FLAGS.speed, autoRestart = FLAGS.autorestart;
  let view = { W: 960, H: 720, s: 1, left: 0, top: 0, ins: { top: 0, right: 0, bottom: 0, left: 0 } };
  const stats = { sessions: 0, rounds: 0, correct: 0, wrong: 0, notYet: 0, drags: 0, dragCancels: 0, pictures: 0, talks: 0, talkRight: 0, hints: 0, bugTaps: 0, pigeonTaps: 0, frames: 0, slowFrames: 0 };
  let promptUntil = 0, lastWrongSay = -1e9, idleSaid = 0, shownStars = 0, lastRoundEvt = null, lastPraise = -1e9, lastSoftSay = -1e9, lastNotYetSay = -1e9, dragCancelSaid = false, startAtPenSaid = false, seqCount = '';   // -1e9: a line in the first 2.5 s after page load is not rate-limited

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
    // rotation mid-tap: the finger's old logical point is meaningless now
    if (world && (prev.W !== view.W || prev.H !== view.H)) { if (inputCancel && inputCancel.cancel) inputCancel.cancel(); if (world.cancelDrag) world.cancelDrag(); }
    const rs = renderScale();
    const c = $('game');
    c.style.width = view.cssW + 'px'; c.style.height = view.cssH + 'px';
    c.style.left = view.left + 'px'; c.style.top = view.top + 'px';
    render.resize(view.W, view.H, rs);
    world.tapMoveMin = Math.max(24, 18 / view.s);   // ≈ 18 pt of finger wobble is still a tap on small phones
    world.cssScale = view.s;                        // CSS px per logical px (the ladybug keeps a minimum on-screen size)
    world.setViewport(view.W, view.H, view.ins);    // picture, shells and brush snap to the new layout; fills keep progress
    placeBubble();
    world.hudKeep = measureHud();                   // the real HUD (CSS px) may reach lower than the logical keep-out
    world.setViewport(view.W, view.H, view.ins);
    weather.resize(view.W, view.H, world.layout && world.layout.groundY);
    try {   // sunset / night embers rise from the campfire painted in the mid layer (render's env layout, logical px)
      const E = render && world.layout && render._envFor(world.layout), f = E && E.campfire && E.campfire(view.W);
      weather.setCampfire(f ? f.x : null, f ? f.y - 10 : null);
    } catch (e) { /* default spot */ }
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
    OD.UI.placeBubble(r);
    // the bubble's tail points down at Coco's head (clamped to the bubble's bottom edge)
    const N = world.layout.coco, hx = view.left + N.x * view.s;
    $('bubble').style.setProperty('--tail-x', Math.round(Math.max(26, Math.min(r.w - 52, hx - r.x - 11))) + 'px');
  }
  function updateHudStarTarget() {
    const p = OD.UI.hudStarPoint();
    if (p.x || p.y) render.hudStar = { x: (p.x - view.left) / view.s, y: (p.y - view.top) / view.s };
  }
  let resizeT = 0;
  function onResize() { clearTimeout(resizeT); resizeT = setTimeout(applySize, 120); }

  /* ---------- voice ---------- */
  const voiceOn = () => S.voice && !FLAGS.novoice && speed <= 1.01 && !FLAGS.mute;
  function speak(text, opt) {
    if (!text) return null;
    lastSpoken = text;
    return OD.Voice ? OD.Voice.say(text, opt || {}) : null;
  }
  function applyAudio() {
    OD.Audio.setOptions({ sfx: S.sfx, music: S.music, muted: FLAGS.mute, volume: S.volume == null ? 1 : S.volume });
    if (OD.Voice) { OD.Voice.setLang(curLang()); OD.Voice.setEnabled(voiceOn()); if (OD.Voice.setVolume) OD.Voice.setVolume(S.volume == null ? 1 : S.volume); }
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
    // the line ended (or was dropped / failed / interrupted) without ever starting: lift the guard so a Coco tap repeats it
    if (p && p.then) p.then(() => { if (pendingPrompt === txt) { pendingPrompt = null; promptUntil = Math.min(promptUntil, performance.now() + 300); } }, () => {});
    if (!voiceOn()) { pendingPrompt = null; promptUntil = performance.now() + 300 + 72 * (txt || '').length; }
  }
  function onVoiceStart(display) {
    if (pendingPrompt && display === pendingPrompt) { promptStart = performance.now(); promptUntil = promptStart + 300 + 72 * display.length; pendingPrompt = null; }
  }
  const canInterrupt = () => performance.now() > promptUntil;
  /** feedback lines (connect / wrong / notYet / dragCancel / reveal) may interrupt — but never the prompt while it is protected */
  const feedback = (txt) => speak(txt, { interrupt: canInterrupt() });

  /* ---------- game flow ---------- */
  function startGame() {
    OD.Audio.unlock();
    world.setAge(curAge()); world.setLang(curLang());
    world.lastTopics = OD.Storage.getJSON('lastTopics', null);   // chapters rotate between sessions
    world.newSession({ lastTopics: world.lastTopics });
    if (world.levels) OD.Storage.setJSON('lastTopics', world.levels);
    if (FLAGS.level != null) world.startLevel(Math.max(0, Math.min(3, FLAGS.level | 0)));
    shownStars = 0; OD.UI.setStars(0); lastAsk = null; lastPromptText = ''; dragCancelSaid = false; startAtPenSaid = false; seqCount = '';
    render.clearGallery();
    if (weather.setParty) weather.setParty(false);
    mode = 'play';
    $('stage').classList.remove('talking');
    OD.UI.only(); OD.UI.show('hud'); OD.UI.say('');
    OD.Audio.setMood(world.level || 0); OD.Audio.startMusic();
    applyAudio();
    stats.sessions++;
    requestAnimationFrame(() => { updateHudStarTarget(); applySize(); });
  }
  function goTitle() {
    mode = 'title';
    $('stage').classList.remove('talking');
    if (OD.Voice) OD.Voice.stop();
    OD.Audio.stopMusic();
    OD.UI.only('scrTitle'); OD.UI.show('hud', false); OD.UI.say('');
    OD.UI.setTitleInfo(progress.totalStars, curAge(), curLang());
    weather.setWeather(TITLE_MOOD, {}); if (weather.setParty) weather.setParty(false);
  }
  function pause() {
    if (mode !== 'play' && mode !== 'talk') return;
    mode = 'paused';
    if (inputCancel && inputCancel.cancel) inputCancel.cancel();
    if (world.cancelDrag) world.cancelDrag();
    if (OD.Voice) { OD.Voice.stop(); if (OD.Voice.stopListening) OD.Voice.stopListening(); }
    OD.Audio.stopMusic();
    OD.UI.only('scrPause');
  }
  function resume() {
    if (mode !== 'paused') return;
    mode = world.state === 'talk' ? 'talk' : 'play';
    idleSaid = 0;   // a returning child gets the nudges again before the next auto-pause
    if (world.resetNudges) world.resetNudges();
    OD.UI.only(mode === 'talk' ? 'scrTalk' : undefined);
    OD.Audio.startMusic();
    // say the question again so a returning child knows what to do
    if (mode === 'talk' && world.talk) speak(T(world.talk.promptKey, world.talk.params || {}), { priority: true });
    else if (world.state === 'round' && world.phase === 'draw') setTimeout(repeatPrompt, 300);
  }

  let lastPromptText = '';
  function currentPrompt() {   // prompts have several wordings: repeat the one Coco said, word for word
    if (lastPromptText) return lastPromptText;
    const p = world.prompt ? world.prompt() : null;
    return p ? T(p.promptKey, p.params || {}) : '';
  }
  function handleEvents() {
    const evs = world.drainEvents();
    for (const e of evs) onEvent(e);
  }
  let lastAsk = null;
  const step = () => world.stepInfo || (world.cur && world.cur.steps && world.cur.steps[Math.max(0, world.step)]) || null;
  const dotLabel = id => (id != null && world.dots && world.dots[id] ? world.dots[id].label : null);
  // the event + what main knows: the chapter topic, the step's params (for "2 + 3 is five!") and the round mode
  function ev2(e) {
    const s = step();
    return Object.assign({ topic: world.topic, mode: world.cur && world.cur.mode, params: s ? s.params : (lastAsk && lastAsk.params) }, e);
  }
  function line(fn, e, fallbackKey) {
    const I = OD.I18N;
    if (I && typeof I[fn] === 'function') { try { const t = I[fn](curLang(), e); if (t) return t; } catch (err) { /* fall back */ } }
    return fallbackKey ? T(fallbackKey) : '';
  }
  // the alive line names the finished picture ("Bye-bye, bus!") — the name key comes from the round
  const aliveArg = e => ({ kind: e.kind, name: e.name || (world.cur && world.cur.name) || (lastRoundEvt && lastRoundEvt.name), templateId: e.templateId || (world.cur && world.cur.templateId) || (lastRoundEvt && lastRoundEvt.templateId) });
  function cocoMood(m, t) { if (world.coco) { world.coco.mood = m; world.coco.moodT = t; } }
  const cfgv = (k, d) => (OD.CONFIG && OD.CONFIG[k] != null ? OD.CONFIG[k] : d);

  function onEvent(e) {
    switch (e.type) {
      case 'level':
        weather.setWeather(e.weather != null ? e.weather : e.level % 4, {});
        OD.Audio.setMood(e.weather != null ? e.weather : e.level); OD.Audio.play('chapter');
        OD.UI.setDots(world.roundsPerLevel || 4, 0);
        speak(T('ui.chapter', { n: e.level + 1 }) + '. ' + T('topic.' + e.topic), { interrupt: true });
        speak(T('weather.' + ((e.weather != null ? e.weather : e.level) % 4)));   // "Good morning, mountains!" — queued after the chapter name
        OD.UI.say(T('topic.' + e.topic));
        render.prewarm(world.layout, e.weather != null ? e.weather : e.level);
        break;
      case 'round': {
        OD.UI.fadeBubble(false);
        lastRoundEvt = e; stats.rounds++; idleSaid = 0; lastAsk = null; lastPromptText = ''; dragCancelSaid = false; startAtPenSaid = false; seqCount = '';
        OD.UI.setDots(world.roundsPerLevel || 4, e.round % (world.roundsPerLevel || 4));
        OD.UI.say(T('enter'));   // "A new star map! Let's draw!" — shown, not spoken: the prompt follows in a second
        break;
      }
      case 'wipe': OD.Audio.play('wipe', { T: e.T }); if (weather.addDust) weather.addDust(e.x, e.y, 3); break;
      case 'dotPop': OD.Audio.play('tik', { decoy: e.role === 'decoy' }); break;
      case 'ask': {
        lastAsk = e; idleSaid = 0;
        const txt = T(e.promptKey, Object.assign({ first: e.first }, e.params || {}));
        lastPromptText = txt;   // a Coco tap repeats the prompt alone
        const cw = e.follow && seqCount ? seqCount : ''; seqCount = '';
        const say = cw && OD.I18N && OD.I18N.joinLines ? OD.I18N.joinLines(curLang(), cw, txt) : cw ? cw + ' … ' + txt : txt;
        OD.UI.say(say);
        speakPrompt(say, { priority: true, interrupt: !!(e.follow && e.mode === 'seq') });   // counting: the newest number replaces a stale line
        break;
      }
      case 'dragStart': stats.drags++; break;
      case 'connect': {
        stats.correct++;
        OD.Audio.play('scratch', { T: cfgv('lineTime', 0.28) * (e.byDrag ? 0.4 : 1), drag: e.byDrag });
        OD.Audio.play('connect', { n: e.n });
        const lb = e.label || {};
        if (lb.kind === 'number') render.burst('count', e.x, e.y - 56, { n: lb.value });
        else if (lb.kind === 'letter') render.burst('count', e.x, e.y - 56, { n: lb.value });
        render.burst('ring', e.x, e.y, { size: 80, life: 0.35 });
        const txt = line('sayConnect', ev2(e));
        if (txt) {
          // counting: the count word rides with the next prompt as ONE line ("Three! … Now four!", the 'ask' below), so the
          // 2-line voice queue never drops a count word; the last one is said alone
          if (e.mode === 'seq' && !e.last) { seqCount = txt; OD.UI.say(txt); }
          else if (e.mode === 'seq') { pendingPrompt = null; speak(txt, { interrupt: true }); promptUntil = performance.now() + 900; }   // the final count is the proud moment: say it now
          else { promptUntil = 0; pendingPrompt = null; speak(txt, { interrupt: true }); }
        }
        break;
      }
      case 'lineDone': break;   // the chalk dust comes with its own 'dust' event
      case 'dust': {
        if (!weather.addDust) break;
        if (e.kind === 'reveal' && e.w) {   // a puff of chalk dust all over the board as the picture blooms
          for (let i = 0; i < 6; i++) weather.addDust(e.x + (Math.random() - 0.5) * e.w * 0.8, e.y + (Math.random() - 0.5) * e.h * 0.7, Math.max(1, Math.round((e.n || 12) / 6)));
        } else weather.addDust(e.x, e.y, e.n || 4);
        if (e.kind === 'decoy' || e.kind === 'close') OD.Audio.play('dust');
        break;
      }
      case 'puff': render.burst('puffs', e.x, e.y, { n: e.n || 2 }); if (weather.addPuffs) weather.addPuffs(e.x, e.y, 1); break;
      case 'sparkles': render.burst('sparkles', e.x + (e.w || 0) / 2, e.y + (e.h || 0) / 2, { n: e.n || 16 }); break;
      case 'wrong': {
        stats.wrong++;
        OD.Audio.play('boing');
        render.burst('ring', e.x, e.y, { size: 110 });
        const now = performance.now();
        if (now - lastWrongSay > 1500) {
          lastWrongSay = now;
          // the tapped dot's label and the target dot's label: size and colour come along ("That's the small star…")
          const got = dotLabel(e.dot) || e.label || e.got, want = dotLabel(e.want && e.want.dot) || e.want;
          feedback(line('sayWrong', ev2(Object.assign({}, e, { got, want })), 'hint'));
        }
        break;
      }
      case 'notYet': {   // a faint future speck: not a mistake
        stats.notYet++;
        OD.Audio.play('notYet');
        const now = performance.now();
        if (now - lastNotYetSay > 2500) {
          lastNotYetSay = now;
          const s = step(), want = dotLabel(e.want && e.want.dot) || e.want || (s ? { nameKind: s.nameKind, nameValue: s.nameValue } : null);
          feedback(line('sayNotYet', ev2({ want }), 'hint'));
        }
        break;
      }
      case 'already': {
        OD.Audio.play('soft');
        const now = performance.now();
        if (now - lastSoftSay > 2500 && canInterrupt()) { lastSoftSay = now; speak(T('already')); }
        break;
      }
      case 'dragCancel':   // a drawing that ended off the dots: not a mistake; said once per round
        stats.dragCancels++;
        OD.Audio.play('soft');
        if (!dragCancelSaid) { dragCancelSaid = true; feedback(T('dragCancel')); }
        break;
      case 'stepDone': break;   // the connect chime + line already say it
      case 'close':
        OD.Audio.play('close', { T: e.T });
        OD.UI.say(T('close'));   // shown, not spoken: the last count word finishes, then the reveal line names the picture
        break;
      case 'reveal': {
        OD.Audio.play('reveal');
        render.burst('sparkles', e.x, e.y, { n: 22 });
        const txt = line('sayReveal', e, 'praise');
        OD.UI.say(txt);
        promptUntil = 0; pendingPrompt = null;
        speak(txt, { interrupt: true });   // the closing moment
        break;
      }
      case 'alive': {
        stats.pictures++;
        OD.Audio.play('alive', { kind: e.kind });
        render.keepPicture(world.picture, world.st, e.kind);
        const al = line('sayAlive', aliveArg(e)) || T('praise');
        OD.UI.say(al); speak(al);
        OD.UI.fadeBubble(true);   // the picture rises / drives through the bubble's corner: let it show
        break;
      }
      case 'hop': OD.Audio.play('hop'); break;
      case 'roundDone': {
        const n = e.stars || 1, fx = view.W / 2, fy = view.H * 0.45;
        for (let i = 0; i < n; i++) {
          render.burst('star', fx + (i - (n - 1) / 2) * 60, fy, { delay: 0.1 + i * 0.22, onDone: () => { shownStars++; OD.UI.setStars(shownStars, true); OD.Audio.play('star', { i }); } });
        }
        OD.UI.setDots(world.roundsPerLevel || 4, ((e.round != null ? e.round : world.round) % (world.roundsPerLevel || 4)) + 1);
        const now = performance.now();
        const rpl = world.roundsPerLevel || 4, lastPic = ((e.round != null ? e.round : world.round) % rpl) === rpl - 1;
        // the reveal + alive lines already celebrate; the extra praise only on the chapter's last 3★ picture
        if (lastPic && e.stars >= 3 && now - lastPraise > 1200) { lastPraise = now; speak(T('great')); }   // queued
        break;
      }
      case 'hint': {
        stats.hints++;
        OD.Audio.play('hint');
        cocoMood('point', 1.6);
        if (!e.idle) speak(T('hint'));   // queued: the feedback line goes first
        break;
      }
      case 'assist': OD.Audio.play('hint'); break;
      case 'idle':
        if (++idleSaid <= 4) speak(T('idle') + ' ' + currentPrompt());   // then stay quiet: maybe nobody is there
        else if (idleSaid >= 5 && !bot) pause();   // ≈ 2 min without a touch: nobody is playing — pause
        break;
      case 'pokeCoco': {
        const since = performance.now() - promptStart;
        const stuck = pendingPrompt && since > 6000;   // the prompt never started (no voice / dropped): don't wait forever
        if (since > 3000 && (!pendingPrompt || stuck)) repeatPrompt();
        else if (world.coco && world.coco.mood === 'talk') cocoMood('idle', 0);   // no line follows: no silent mouth flaps
        break;
      }
      case 'soft':   // a long press: a gentle pat, no words; a stroke that did not start on the pen: "Start at the glowing dot!"
        OD.Audio.play('pat');
        if (e.offPen && !startAtPenSaid) { startAtPenSaid = true; feedback(T('startAtPen')); }
        break;
      case 'pigeon':
        OD.Audio.play('pigeon');
        if (canInterrupt()) speak(T('surprise.pigeon'));
        break;
      case 'pigeonTap':
        stats.pigeonTaps++;
        OD.Audio.play('coo');
        if (weather.addFeather) weather.addFeather(e.x, e.y); else render.burst('feather', e.x, e.y);
        render.burst('sparkles', e.x, e.y, { n: 8 });
        speak(T('pigeon.tap'), { interrupt: canInterrupt() });
        break;
      case 'ladybug':
        OD.Audio.play('buzz', { T: 0.35 });
        speak(T('surprise.ladybug'));   // queued after the prompt
        break;
      case 'bugTap':
        stats.bugTaps++;
        OD.Audio.play('buzz', { T: 0.9 }); OD.Audio.play('wheee');
        render.burst('sparkles', e.x, e.y, { n: 10, color: '#FFF4C8' });
        if ((e.taps || 1) <= 2) speak(T('bug.tap'), { interrupt: canInterrupt() });
        break;
      case 'bugTurn': break;
      case 'talk': OD.UI.fadeBubble(false); OD.UI.say(''); OD.UI.setDots(world.roundsPerLevel || 4, world.roundsPerLevel || 4); openTalk(e.talk || world.talk); break;
      case 'talkAsk': {   // no answer yet: ask again, and from the 2nd re-ask glow the right answer
        const tk = e.talk || world.talk;
        if (tk && e.n <= 3) speak(T(tk.promptKey, tk.params || {}), { priority: true });
        if (tk && (e.n >= 2 || e.glowAnswer)) OD.UI.glowTalk(tk.answerId || tk.answer);
        break;
      }
      case 'talkResult': {
        stats.talks++; if (e.correct) stats.talkRight++;
        OD.UI.markTalk(e.choiceId, e.answerId);
        const ans = (world.talk && world.talk.choices.find(c => c.id === e.answerId)) || {};
        if (e.correct) {
          OD.Audio.play('talkRight');
          render.burst('star', view.W / 2, view.H / 2, { onDone: () => { shownStars++; OD.UI.setStars(shownStars, true); OD.Audio.play('star'); } });
          speak(T('talk.right'), { interrupt: true });
        } else {
          OD.Audio.play('soft');
          speak(OD.I18N.talkWrong ? OD.I18N.talkWrong(curLang(), ans.thing || ans) : T('talk.wrong.any'), { interrupt: true });
        }
        break;
      }
      case 'levelDone':
        OD.Audio.play('level'); OD.UI.say('');
        if (mode === 'talk') { mode = 'play'; OD.UI.only(); }
        $('stage').classList.remove('talking');
        break;
      case 'sessionDone': {
        OD.Audio.play('fanfare');
        if (weather.setParty) weather.setParty(true);
        render.burst('confetti', 0, 0);
        progress.totalStars += e.stars || 0; progress.sessions++;
        OD.Storage.setJSON('progress', progress);
        shownStars = e.stars || shownStars; OD.UI.setStars(shownStars);
        $('doneStars').textContent = e.stars || 0;
        var doneLine = T('session.done', { stars: e.stars || 0 }).replace(/\b1 stars\b/g, '1 star');   // EN singular
        $('doneTitle').textContent = doneLine;
        speak(T('party'), { interrupt: true });
        speak(doneLine);
        mode = 'done';
        OD.UI.only('scrDone'); OD.UI.show('hud', false); OD.UI.say('');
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
    if (world.cancelDrag) world.cancelDrag();
    const canMic = S.mic && OD.Voice && OD.Voice.canListen && OD.Voice.canListen() && !FLAGS.bot;
    OD.UI.openTalk(talk, curLang(), id => { OD.Audio.play('click'); world.talkAnswer(id); }, canMic, curAge());
    const q = T(talk.promptKey, talk.params || {});
    speakPrompt(T('talk.intro') + ' ' + q, { priority: true });   // queued after the round's praise, not cutting it off
  }
  function listen() {
    const talk = world.talk;
    if (!talk || world.state !== 'talk' || !OD.Voice || !OD.Voice.canListen()) return;
    if (OD.Voice.stop) OD.Voice.stop();
    OD.Audio.play('listen');
    OD.UI.setListening(true, T('ui.listening'));
    const choices = talk.choices.map(c => ({ id: c.id, words: OD.I18N.choiceWords ? OD.I18N.choiceWords(curLang(), c) : [] }));
    OD.Voice.listen({ lang: curLang(), choices, timeoutMs: 6000 }).then(res => {
      OD.UI.setListening(false, T('ui.tapOrSay'));
      if (world.state !== 'talk') return;
      if (res && res.id != null) world.talkAnswer(res.id);
      else if (res && res.reason === 'not-allowed') { $('btnMic').classList.add('hidden'); speak(T('ui.micDenied')); }
      else speak(T('ui.tapOrSay'));
    }).catch(() => OD.UI.setListening(false, T('ui.tapOrSay')));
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
    weather.update(dt * Math.min(speed, 4), {});
    const speaking = OD.Voice && OD.Voice.isSpeaking ? OD.Voice.isSpeaking() : false;
    OD.Audio.duck(speaking);
    if (OD.Audio.tick) OD.Audio.tick(dt);
    render.draw(world, weather, { boxes: domBoxes(), dt: dt * Math.min(speed, 4), lang: curLang(), title: mode === 'title' || mode === 'loading', speaking, done: mode === 'done', debug: FLAGS.debug });
    adapt(raw);
  }
  function adapt(raw) {  // adaptive quality: step the render scale down when frames stay slow
    if (raw > 0.5) return;
    if (raw > 0.022) { slowAcc += raw; stats.slowFrames++; } else slowAcc = Math.max(0, slowAcc - raw * 0.5);
    // only the backing store shrinks: World.setViewport would cancel the child's tap
    if (slowAcc > 1.5 && quality > 0.6) { quality *= 0.85; render.quality = Math.max(0.5, quality); slowAcc = 0; pendingResize = true; }
  }

  /* ---------- input ---------- */
  // phones: children tap a little ABOVE the dot they look at (their finger hides it) — shift canvas touches down by
  // CONFIG.touchBiasY CSS px (coarse pointer, short side < touchBiasMaxShort; HUD / menus are DOM and never come here)
  const COARSE = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const touchBias = () => (COARSE && Math.min(window.innerWidth, window.innerHeight) < cfgv('touchBiasMaxShort', 500) ? cfgv('touchBiasY', 16) : 0);
  function toLogical(cx, cy) { return { x: (cx - view.left) / view.s, y: (cy + touchBias() - view.top) / view.s }; }
  function repeatPrompt() {
    if (world.state !== 'round') return;
    OD.Audio.play('click');
    cocoMood('talk', 1.0);
    if (!lastAsk && !(world.prompt && world.prompt())) return;
    const cp = currentPrompt(); promptUntil = 0; speakPrompt(cp, { interrupt: true });
  }

  function bindUI() {
    OD.Input.kidProof();
    inputCancel = OD.Input.attach($('game'), {
      toLogical,
      down: (x, y) => { if (mode === 'play' && !bot) world.pointerDown(x, y); },   // the pigeon and the ladybug react on the press
      move: (x, y) => { if (mode === 'play' && !bot) world.pointerMove(x, y); },
      up: (x, y) => { if (mode === 'play' && !bot) world.pointerUp(x, y); },      // a tap / the end of a drawing: dot, Coco (repeat)
      cancel: () => { if (world.cancelDrag) world.cancelDrag(); }
    });
    const unlock = () => { OD.Audio.unlock(); if (OD.Voice) OD.Voice.unlock(); };
    ['touchend', 'click', 'keydown'].forEach(ev => document.addEventListener(ev, unlock, { capture: true, passive: true }));

    $('btnPlay').addEventListener('click', () => { OD.Audio.play('click'); startGame(); });
    $('bubble').addEventListener('click', repeatPrompt);
    $('btnPause').addEventListener('click', () => { OD.Audio.play('click'); pause(); });
    $('btnResume').addEventListener('click', () => { OD.Audio.play('click'); resume(); });
    $('btnHome').addEventListener('click', () => { OD.Audio.play('click'); goTitle(); });
    $('btnAgain').addEventListener('click', () => { OD.Audio.play('click'); startGame(); });
    $('btnDoneHome').addEventListener('click', () => { OD.Audio.play('click'); goTitle(); });
    $('btnMic').addEventListener('click', listen);
    // volume: settings slider + big − / + in the pause menu
    $('optVolume').addEventListener('input', () => { S.volume = +$('optVolume').value / 100; saveSettings(); applyAudio(); });
    $('optVolume').addEventListener('change', () => OD.Audio.play('pop'));
    const vstep = d => { S.volume = Math.max(0, Math.min(1, Math.round(((S.volume == null ? 1 : S.volume) + d) * 20) / 20)); saveSettings(); applyAudio(); OD.Audio.play('pop'); };
    $('btnVolDown').addEventListener('click', () => vstep(-0.1));
    $('btnVolUp').addEventListener('click', () => vstep(0.1));
    document.querySelectorAll('[data-lang]').forEach(b => b.addEventListener('click', () => {
      S.lang = b.dataset.lang; langOverride = null; saveSettings(); OD.UI.applyLang(curLang()); applyAudio(); OD.UI.setTitleInfo(progress.totalStars, curAge(), curLang());
      updateVoiceInfo();
      OD.Audio.play('click');
      if (mode === 'title') speak(T('ui.welcome'), { interrupt: true });
    }));
    // parent gate: hold the gear for 2 s
    const gear = $('btnParents');
    OD.Input.holdButton(gear, 2000, () => { gear.style.setProperty('--p', 0); openSettings(); },
      p => { gear.style.setProperty('--p', p); gear.classList.toggle('holding', p > 0); });
    gear.addEventListener('click', () => { gear.classList.add('tip'); setTimeout(() => gear.classList.remove('tip'), 1600); });
    OD.UI.bindSettings(S, k => {
      saveSettings();
      if (k === 'sfx' || k === 'music' || k === 'voice') applyAudio();
      if (k === 'age') { ageOverride = null; OD.UI.setTitleInfo(progress.totalStars, curAge(), curLang()); }
      if (k === 'name' && OD.I18N.setChild) OD.I18N.setChild(S.name);
    }, curAge);
    $('btnSettingsDone').addEventListener('click', () => { OD.Audio.play('click'); OD.UI.only('scrTitle'); OD.UI.setTitleInfo(progress.totalStars, curAge(), curLang()); });

    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', () => setTimeout(applySize, 250));
    if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { pause(); OD.Audio.suspend(); if (OD.Voice) OD.Voice.stop(); }
      else OD.Audio.resume();
    });
    window.addEventListener('blur', () => { if (world && world.cancelDrag) world.cancelDrag(); });
  }
  function openSettings() {
    OD.Audio.play('click');
    OD.UI.refreshSettings();
    updateVoiceInfo();
    OD.UI.only('scrSettings');
  }
  function updateVoiceInfo() {
    if (!OD.Voice) return;
    const has = OD.Voice.hasVoice ? OD.Voice.hasVoice(curLang()) : false;
    const nm = OD.Voice.voiceName ? OD.Voice.voiceName() : '';
    const mic = OD.Voice.canListen && OD.Voice.canListen();
    const v = has ? (curLang() === 'vi' ? 'Giọng đọc: ' : 'Voice: ') + (nm || '✓') : T('ui.voiceMissing');
    const m = mic ? '' : ' · ' + T('ui.micUnsupported');
    OD.UI.setVoiceInfo(v + m);
  }

  /* ---------- test hooks (DESIGN §5.4) — every point is in CSS px of the page (ready for a real touch) ---------- */
  function hooks() {
    const pt = p => (p ? { x: view.left + p.x * view.s, y: view.top + p.y * view.s } : null);
    const circ = c => (c ? { x: view.left + c.x * view.s, y: view.top + c.y * view.s, r: (c.r || 0) * view.s } : null);
    const box = b => (b ? { x: view.left + b.x * view.s, y: view.top + b.y * view.s, w: (b.w || 0) * view.s, h: (b.h || 0) * view.s } : null);
    const prev = OD.debug || {};
    OD.debug = prev;
    Object.defineProperties(prev, Object.getOwnPropertyDescriptors({
      get world() { return world; }, get weather() { return weather; }, get mode() { return mode; }, stats,
      get state() { return world && world.state; }, get phase() { return world && world.phase; },
      get roundMode() { return world && world.cur ? world.cur.mode : null; },
      get bot() { return bot; },
      get voiceLog() { return (OD.Voice && OD.Voice.log) || []; },
      get touchBias() { return touchBias(); },   // CSS px a canvas touch is shifted down on phones (answer() points are dot centres)
      get gains() { const A = OD.Audio; return A && A.ctx ? { user: A.user.gain.value, master: A.master.gain.value, sfx: A.sfx.gain.value, music: A.music.gain.value, amb: A.amb.gain.value, volume: A.volume } : null; },
      getState() {
        const s = world.stepInfo;
        return { mode, state: world.state, phase: world.phase, level: world.level, topic: world.topic, round: world.round, step: world.step,
          roundMode: world.cur ? world.cur.mode : null, target: s ? s.target : null, pen: world.pen, lines: world.lines.length,
          dots: world.dots.filter(d => d.state !== 'gone').length, stars: world.stars, misses: world.misses,
          chalk: world.chalk ? world.chalk.state : null, drag: !!world.drag, surprise: world.surprise, weather: weather.ambient && weather.ambient.mood,
          W: view.W, H: view.H, ins: view.ins, settings: Object.assign({}, S), speed };
      },
      setSpeed(n) { speed = Math.max(0.1, +n || 1); applyAudio(); },
      startGame, goTitle,
      setBot(on, skill) { bot = on ? new OD.Bot(world, { skill: skill == null ? FLAGS.botSkill : skill, seed: 7 }) : null; },
      setAutoRestart(on) { autoRestart = !!on; },
      gotoLevel(i) { world.startLevel(i); },
      view: () => view, render: () => render,
      /** the right dot for the current step: {dot, x, y} in CSS px, or null when nothing can be tapped now */
      answer() { const a = world.answer ? world.answer() : null; if (!a) return null; const p = pt(a); return { dot: a.dot, x: p.x, y: p.y }; },
      dotScreen(id) { return circ(world.dotScreen ? world.dotScreen(id) : null); },
      penScreen() { return circ(world.penScreen ? world.penScreen() : null); },
      bugScreen() { return circ(world.bugHit ? world.bugHit() : null); },
      pigeonScreen() { return circ(world.pigeonHit ? world.pigeonHit() : null); },
      cocoScreen() { return box(world.cocoHit ? world.cocoHit() : null); },
      toScreen(x, y) { return pt({ x, y }); },
      audio: () => OD.Audio
    }));
  }

  /* ---------- boot ---------- */
  async function boot() {
    await OD.Storage.init();
    S = Object.assign({}, DEF, OD.Storage.getJSON('settings', {}));
    Object.assign(progress, OD.Storage.getJSON('progress', {}));
    OD.UI.applyLang(curLang());
    if (OD.I18N && OD.I18N.setChild) OD.I18N.setChild(S.name);
    if (OD.Voice) { OD.Voice.init({ lang: curLang(), enabled: voiceOn() }); const prevStart = OD.Voice.onStart; OD.Voice.onStart = d => { onVoiceStart(d); if (prevStart) prevStart(d); }; }
    render = new OD.Renderer($('game')); OD.render = render;
    world = new OD.World({ seed: FLAGS.seed != null ? FLAGS.seed : (Date.now() & 0x7fffffff), age: FLAGS.age || S.age, lang: curLang() });
    weather = new OD.Weather({ width: 960, height: 720, seed: 11 });
    hooks();
    bindUI();
    applySize();
    weather.setWeather(TITLE_MOOD, { instant: true });
    await OD.Assets.load();
    render.prewarm(world.layout, TITLE_MOOD);
    applyAudio();
    if (FLAGS.bot) bot = new OD.Bot(world, { skill: FLAGS.botSkill, seed: 7 });
    OD.UI.only('scrTitle');
    OD.UI.setTitleInfo(progress.totalStars, curAge(), curLang());
    mode = 'title';
    requestAnimationFrame(frame);
    if (FLAGS.autostart) startGame();
    if (OD.Voice && OD.Voice.onVoicesChanged) OD.Voice.onVoicesChanged(updateVoiceInfo);
  }
  window.addEventListener('DOMContentLoaded', () => boot().catch(e => { console.error(e); }));
})(window.OD = window.OD || {});
