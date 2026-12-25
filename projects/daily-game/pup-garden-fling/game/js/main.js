/* main.js — game controller: boot, loop, input (drag back anywhere and let go to fling Tinker; tap in the air to
 * puff; keyboard ← → power, ↑ ↓ angle, Space fire / flutter), modes, settings, test hooks.
 * Modes: 'title' (bot demo) → 'playing' ⇄ 'paused' → 'over'. The run lives in PGF.World. */
(function (PGF) {
  'use strict';
  const params = new URLSearchParams(location.search);
  const num = (k, d) => { const v = parseFloat(params.get(k)); return isFinite(v) ? v : d; };
  const DIFFS = ['easy', 'normal', 'hard'];
  const isTouch = window.matchMedia ? window.matchMedia('(pointer:coarse)').matches : (('ontouchstart' in window) || navigator.maxTouchPoints > 0);
  const AIM_KEYS = { ArrowLeft: 'p-', KeyA: 'p-', ArrowRight: 'p+', KeyD: 'p+', ArrowUp: 'a+', KeyW: 'a+', ArrowDown: 'a-', KeyS: 'a-' };

  const Game = {
    mode: 'boot', isTouch,
    isApp: params.get('app') === '1' || typeof window.ffStoreSet === 'function',
    speed: Math.max(0.1, Math.min(64, num('speed', 1))),
    botMode: params.get('bot') === '1',
    autoRestart: params.get('autorestart') === '1',
    seed: params.has('seed') ? num('seed', 1) : null,
    urlDiff: DIFFS.includes(params.get('diff')) ? params.get('diff') : null,   // test flag, never saved
    world: null, weather: null, bot: null, renderer: null,
    settings: { sfx: true, music: true, muted: false, difficulty: 'easy' },   // a family game: first run on Easy
    fullscreen: false, overAt: 0, deadT: -1,
    stats: { games: 0, scores: [], times: [], levels: [], shells: 0, plops: 0, landings: 0, shots: 0, errors: [] },
    keys: {}, drag: null, kb: { ang: 45, pow: 0.62 },

    async boot() {
      await PGF.Storage.init();
      Object.assign(this.settings, PGF.Storage.getJSON('settings', {}));
      if (!DIFFS.includes(this.settings.difficulty)) this.settings.difficulty = 'easy';
      this.urlMute = params.get('mute') === '1';
      PGF.Audio.setOptions({ sfx: this.settings.sfx, music: this.settings.music, muted: this.settings.muted || this.urlMute });
      this.renderer = new PGF.Renderer(document.getElementById('game'));
      await PGF.Assets.loadAll();
      PGF.UI.init(this);
      this.bindInput();
      this.relayout();
      const onResize = () => { clearTimeout(this._rsz); this._rsz = setTimeout(() => this.relayout(), 120); };
      window.addEventListener('resize', onResize);
      window.addEventListener('orientationchange', onResize);
      if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);
      if (params.get('autostart') === '1') this.startGame(); else this.toTitle();
      this.last = performance.now();
      requestAnimationFrame(t => this.frame(t));
    },

    difficulty() { return this.urlDiff || this.settings.difficulty; },
    makeWorld(seed, forTitle, level) {
      const s = seed != null ? seed : (this.seed != null ? this.seed + this.stats.games : (Math.random() * 1e9) | 0);   // seeded soak runs still vary game to game
      return new PGF.World({ seed: s, difficulty: forTitle ? 'normal' : this.difficulty(), level: level || 0 });
    },
    readInsets() {
      const el = document.getElementById('safeProbe'); if (!el) return null;
      const cs = getComputedStyle(el);
      return { top: parseFloat(cs.paddingTop) || 0, right: parseFloat(cs.paddingRight) || 0, bottom: parseFloat(cs.paddingBottom) || 0, left: parseFloat(cs.paddingLeft) || 0 };
    },
    relayout() { this.renderer.resize(this.readInsets()); this.syncRotate(); },
    /* phones held upright: the 16-unit field is tiny, so ask to turn sideways (once dismissed, never again this session) */
    syncRotate() {
      const el = document.getElementById('rotate'); if (!el) return;
      const on = this.isTouch && this.renderer.portrait && this.mode === 'playing' && !this._rotOk && !this.botMode;
      this._rotOn = on; el.classList.toggle('hidden', !on);
    },
    makeWeather() { return new PGF.Weather({ width: this.renderer.VW, height: this.renderer.VH, seed: 5 }); },
    _setLevelVisuals(zone, instant) {
      this.weather.setLevel(zone, { instant });
      this.renderer.setLevel(zone, instant);
      PGF.Audio.setLevel(zone, this.world && this.world.loop);
    },

    toTitle() {
      PGF.Audio.stopMusic();
      this.mode = 'title';
      this.world = this.makeWorld(this.seed != null ? this.seed + 99 : null, true);
      this.bot = new PGF.Bot(this.world, { skill: 0.85, seed: 3 });
      this.weather = this.weather || this.makeWeather();
      this.renderer.attach(this.world, this.weather);
      this._setLevelVisuals(0, true);
      this.deadT = -1;
      PGF.UI.setHud(false);
      PGF.UI.show('scrTitle');
    },

    startGame() {
      PGF.Audio.unlock();
      { const t = document.getElementById('toast'); if (t) t.classList.add('hidden'); }
      this.runDifficulty = this.difficulty();
      const lv = params.has('level') ? Math.max(0, num('level', 0) | 0) : 0;
      this.world = this.makeWorld(null, false, lv);
      this.bot = this.botMode ? new PGF.Bot(this.world, { skill: num('skill', 1), seed: 11 }) : null;
      if (!this.weather) this.weather = this.makeWeather();
      const z = this.world.zone || 0;
      this.renderer.attach(this.world, this.weather);
      this._setLevelVisuals(z, this.renderer.vis.cur === z);
      this.renderer.showBanner(z);
      PGF.Audio.play('start');
      PGF.Audio.startMusic();
      this.mode = 'playing';
      this.deadT = -1; this.runT = 0; this.clearInput();
      PGF.UI.hideAll(); PGF.UI.setHud(true);
      this.syncRotate();
      this.canvasFocus();
    },

    pause() {
      if (this.mode !== 'playing') return;
      if (this.world && (this.world.phase === 'over' || this.deadT >= 0)) return;
      this.clearInput();
      this.mode = 'paused';
      PGF.UI.setHud(false);
      PGF.UI.show('scrPause');
    },
    resume() {
      if (this.mode !== 'paused') return;
      this.mode = 'playing';
      PGF.UI.hideAll(); PGF.UI.setHud(true);
      this.last = performance.now();
      this.canvasFocus();
    },
    canvasFocus() { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); },
    canRestart() { return performance.now() - this.overAt > 700; },

    gameOver() {
      const w = this.world, key = 'best_' + (this.runDifficulty || this.difficulty());
      const prev = parseInt(PGF.Storage.get(key, '0'), 10) || 0, newBest = w.score > prev && !this.botMode;
      if (newBest && !this.botMode) PGF.Storage.set(key, String(w.score));   // bot / test runs never overwrite a child's best
      this.mode = 'over'; this.overAt = performance.now();
      this.clearInput();
      PGF.Audio.stopMusic();
      PGF.UI.setHud(false);
      const s = w.stats || {}, names = PGF.Renderer.ZONE_INFO.map(z => z.name);
      PGF.UI.showGameOver({
        score: w.score, best: this.botMode ? prev : Math.max(prev, w.score), newBest: newBest && w.score > 0, cleared: w.level || 0,
        shells: w.shellCount || 0, gold: s.goldShells || 0, landings: s.landings || 0, bulls: s.bulls || 0, shots: s.shots || 0,
        streak: s.maxStreak || w.bestStreak || 0, bumps: s.bumps || 0, puffs: s.puffs || 0, magnets: s.magnets || 0,
        reached: names[(w.zone || 0) % 4] + ((w.loop || 0) > 0 ? ' (round ' + (w.loop + 1) + ')' : '')
      });
      if (newBest && w.score > 0) PGF.Audio.play('best');
      const st = this.stats;
      st.games++; st.scores.push(w.score); st.times.push(+(this.runT || 0).toFixed(2)); st.levels.push(w.level || 0);
      st.shells += w.shellCount || 0; st.plops += s.plops || 0; st.landings += s.landings || 0; st.shots += s.shots || 0;
      if (this.autoRestart) setTimeout(() => this.startGame(), 50);
    },

    best(d) { return parseInt(PGF.Storage.get('best_' + (d || this.difficulty()), '0'), 10) || 0; },
    resetBest() { DIFFS.forEach(d => PGF.Storage.del('best_' + d)); },
    setSetting(k, v) {
      this.settings[k] = v;
      PGF.Storage.setJSON('settings', this.settings);
      PGF.Audio.setOptions({ sfx: this.settings.sfx, music: this.settings.music, muted: this.settings.muted || this.urlMute });
      if (k === 'music' && v && (this.mode === 'playing' || this.mode === 'paused')) PGF.Audio.startMusic();
    },
    toggleMute() {
      if (this.urlMute && !this.settings.muted) {
        this.urlMute = false;
        PGF.Audio.setOptions({ sfx: this.settings.sfx, music: this.settings.music, muted: false });
      } else {
        const on = !this.settings.muted;
        if (!on) this.urlMute = false;
        this.setSetting('muted', on);
      }
      PGF.UI.syncMute(); PGF.UI.toast(this.settings.muted || this.urlMute ? 'Sound off' : 'Sound on', 900);
    },
    setFullscreen(on) {
      this.fullscreen = on;
      if (typeof window.ffFullscreen === 'function') window.ffFullscreen(on);
      else if (on && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
      else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
      setTimeout(() => this.renderer.resize(), 150);
    },
    picturesChanged() { PGF.Assets._ver = (PGF.Assets._ver || 0) + 1; if (this.renderer) this.renderer._spr.clear(); },
    quit() { if (typeof window.ffQuit === 'function') window.ffQuit(); else window.close(); },

    // ---------------- input: drag back anywhere + release; tap in flight = puff; keys aim ----------------
    playerCanAct() { return this.mode === 'playing' && this.world && this.world.phase !== 'over' && this.deadT < 0 && !this.bot; },
    clearInput() {
      this.keys = {};
      if (this.drag && this.world && !this.bot && this.world.phase === 'aim') this.world.cancelAim();
      this.drag = null;
    },
    /* keyboard aim: angle 15–80°, power 0.2–1 → a pull opposite the launch direction */
    kbAim() {
      const w = this.world, C = PGF.World.CONFIG, a = this.kb.ang * Math.PI / 180, L = this.kb.pow * C.PULL_MAX;
      w.aim(-Math.cos(a) * L, -Math.sin(a) * L);
    },
    fire() {
      const w = this.world; if (!this.playerCanAct()) return;
      if (w.phase === 'aim') { if (!w.pull) this.kbAim(); w.release(); }
      else if (w.phase === 'fly') w.puff();
    },
    bindInput() {
      window.addEventListener('keydown', e => {
        if (e.code === 'F11') { e.preventDefault(); this.setFullscreen(!this.fullscreen); PGF.UI.syncSettings(); return; }
        if (e.code === 'KeyM' && !e.repeat) { this.toggleMute(); return; }
        const ui = PGF.UI.current;
        if (e.code === 'Escape' || e.code === 'KeyP') {
          if (this.mode === 'playing') { this.pause(); e.preventDefault(); return; }
          if (this.mode === 'paused' && ui === 'scrPause') { this.resume(); e.preventDefault(); return; }
          if (ui === 'scrHow' || ui === 'scrSettings' || ui === 'scrCustom') { PGF.UI.back(); e.preventDefault(); return; }
          return;
        }
        if (this.mode === 'playing' && AIM_KEYS[e.code]) {
          e.preventDefault(); this.keys[e.code] = true;
          if (this.playerCanAct() && this.world.phase === 'aim' && !this.drag) this.kbAim();
          return;
        }
        if (this.mode === 'playing' && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); if (!e.repeat) this.fire(); return; }
        if (this.mode === 'over' && (e.code === 'Enter' || e.code === 'Space')) { const f = document.activeElement; if (f && f.tagName === 'BUTTON' && f.id !== 'btnAgain') return; e.preventDefault(); if (!e.repeat && this.canRestart()) this.startGame(); return; }
        if (this.mode === 'title' && ui === 'scrTitle' && (e.code === 'Space' || e.code === 'Enter')) {
          const f = document.activeElement;
          if (f && f.tagName === 'BUTTON' && f.id !== 'btnPlay') return;
          e.preventDefault(); this.startGame();
        }
      });
      window.addEventListener('keyup', e => { delete this.keys[e.code]; });
      const stage = document.getElementById('stage');
      const onUi = e => e.target.closest && e.target.closest('button, .screen, #hud, #rotate, input, label');
      const logical = e => this.renderer.toLogical(e.clientX, e.clientY);
      stage.addEventListener('pointerdown', e => {
        PGF.Audio.unlock();
        if (onUi(e)) return;
        if (!this.playerCanAct() || e.button === 2) return;
        e.preventDefault();
        const w = this.world;
        if (w.phase === 'fly') { w.puff(); return; }
        if (w.phase !== 'aim' || this.drag) return;
        try { stage.setPointerCapture(e.pointerId); } catch (_) {}
        const [x, y] = logical(e);
        if (w.pull) w.cancelAim();   // a keyboard aim must not turn a plain tap into a fling
        this.drag = { id: e.pointerId, x0: x, y0: y, moved: false };
      });
      stage.addEventListener('pointermove', e => {
        const d = this.drag; if (!d || d.id !== e.pointerId || !this.playerCanAct() || this.world.phase !== 'aim') return;
        const [x, y] = logical(e), u = this.renderer.unit;
        // finger movement maps 1:1.15 to the pull (in world units, y up); a short drag is enough on a phone
        const k = 1.15 / u, dx = (x - d.x0) * k, dy = -(y - d.y0) * k;
        if (d.moved || Math.hypot(dx, dy) > 0.06) { d.moved = true; this.world.aim(dx, dy); }
      });
      const up = e => {
        const d = this.drag; if (!d || d.id !== e.pointerId) return;
        this.drag = null;
        if (!this.playerCanAct() || this.world.phase !== 'aim') return;
        if (e.type === 'pointerup') this.world.release(); else this.world.cancelAim();
      };
      stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
      window.addEventListener('blur', () => { this.clearInput(); if (this.mode === 'playing') this.pause(); });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) { this.clearInput(); if (this.mode === 'playing') this.pause(); PGF.Audio.suspend(); }
        else PGF.Audio.resume();
      });
      const unlock = () => PGF.Audio.unlock();
      ['touchend', 'click', 'keydown'].forEach(ev => document.addEventListener(ev, unlock, { capture: true, passive: true }));
      this.kidProof();
      window.addEventListener('dragover', e => e.preventDefault());
      window.addEventListener('drop', e => e.preventDefault());
      window.addEventListener('contextmenu', e => e.preventDefault());
      window.addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
      window.addEventListener('keydown', e => {
        const k = e.key;
        if (k === 'F5' || ((e.ctrlKey || e.metaKey) && ['r', 'R', '+', '=', '-', '_', '0', 'p', 'P', 'f', 'F', 'g', 'G', 'u', 'U'].includes(k))) e.preventDefault();
      }, true);
      document.addEventListener('fullscreenchange', () => { this.fullscreen = !!document.fullscreenElement || (this.fullscreen && typeof window.ffFullscreen === 'function'); this.renderer.resize(); PGF.UI.syncSettings(); });
    },
    kidProof() {
      const NP = { passive: false }, prevent = e => { if (e.cancelable) e.preventDefault(); };
      const formy = t => t && t.closest && t.closest('input, textarea, select, .scroll, .panel');
      ['gesturestart', 'gesturechange', 'gestureend'].forEach(t => document.addEventListener(t, prevent, NP));
      document.addEventListener('touchmove', e => { if (!formy(e.target)) prevent(e); }, NP);
      let lastEnd = 0;
      document.addEventListener('touchend', e => {
        const t = Date.now();
        if (t - lastEnd < 320 && !(e.target.closest && e.target.closest('button, a, input, label, select, .scroll, .prev, .slot'))) prevent(e);
        lastEnd = t;
      }, NP);
      document.addEventListener('dblclick', e => { if (!formy(e.target)) prevent(e); }, NP);
    },

    handleEvents(evts) {
      const sound = this.mode !== 'title', A = PGF.Audio;
      for (const e of evts) {
        switch (e.type) {
          case 'pull': if (sound) A.play('pull'); break;
          case 'launch': if (sound) A.play('launch', { power: e.power }); break;
          case 'fly': if (sound) A.play('fly', { count: e.count, kind: e.kind }); break;
          case 'puff': if (sound) A.play('puff'); break;
          case 'magnet': if (sound) A.play('magnet'); break;
          case 'magnetPull': if (sound) A.play('magnetPull'); break;
          case 'magnetEnd': if (sound) A.play('magnetEnd'); break;
          case 'bump': if (sound) A.play('bump'); break;
          case 'land': if (sound) { A.play('land', {}); if (e.bull) A.play('bull'); } break;
          case 'plop': if (sound) A.play('plop'); break;
          case 'flop': if (sound) A.play('flop'); break;
          case 'heartLost': if (sound) A.play('heartLost'); break;
          case 'heartGain': if (sound) A.play('heartGain'); break;
          case 'newShot': this.drag = null; break;
          case 'levelUp': this._setLevelVisuals(e.zone, false); if (sound) setTimeout(() => A.play('level'), 200); break;
          case 'gameOver': if (sound) A.play('over'); A.stopMusic(); this.deadT = 0; this.clearInput(); break;
        }
      }
      this.renderer.onEvents(evts);
    },

    step(h) {
      const w = this.world;
      if (this.bot && (this.mode === 'playing' || this.mode === 'title')) this.bot.step(h);
      // held arrow keys adjust the keyboard aim (only while no finger / mouse is dragging)
      if (this.playerCanAct() && w.phase === 'aim' && !this.drag) {
        const K = this.keys; let ch = false;
        const any = c => AIM_KEYS[c] && K[c];
        for (const c in K) {
          if (!any(c)) continue;
          const m = AIM_KEYS[c];
          if (m === 'p+') this.kb.pow = Math.min(1, this.kb.pow + h * 0.6);
          if (m === 'p-') this.kb.pow = Math.max(0.2, this.kb.pow - h * 0.6);
          if (m === 'a+') this.kb.ang = Math.min(80, this.kb.ang + h * 40);
          if (m === 'a-') this.kb.ang = Math.max(15, this.kb.ang - h * 40);
          ch = true;
        }
        if (ch) this.kbAim();
      }
      w.update(h);
      const ev = w.drainEvents();
      if (ev.length) this.handleEvents(ev);
      this.weather.update(h);
      if (this.mode === 'playing') this.runT += h;
      if (this.deadT >= 0) this.deadT += h;
      if (this.mode === 'playing' && this.deadT > 1.6) this.gameOver();
      if (this.mode === 'title' && (w.phase === 'over' || (w.level || 0) >= 1 || w.time > 70) && (this.deadT < 0 || this.deadT > 1.5)) {
        this.world = this.makeWorld(null, true);
        this.bot = new PGF.Bot(this.world, { skill: 0.85, seed: (Math.random() * 1e6) | 0 });
        this.renderer.attach(this.world, this.weather); this.deadT = -1;
        this._setLevelVisuals(0, false);
      }
    },

    /* Adaptive quality: judge the time spent on OUR work (simulate + draw), not the time between frames. */
    adapt(work) {
      if (params.get('adaptive') === '0' || this.mode === 'paused' || this.mode === 'boot' || this.speed !== 1) return;
      if (this._adaptHold > 0) { this._adaptHold--; return; }
      this._wt = this._wt == null ? work : this._wt + (work - this._wt) * 0.05;
      const R = this.renderer, natural = R.cssScale * (window.devicePixelRatio || 1);
      const floor = Math.max(1, this.isTouch ? natural * 0.67 : 1);
      if (this._wt > 0.014) { this._slowN = (this._slowN || 0) + 1; this._fastN = 0; }
      else if (this._wt < 0.006) { this._fastN = (this._fastN || 0) + 1; this._slowN = 0; }
      else { this._slowN = 0; this._fastN = 0; }
      if (this._slowN > 90 && R.px > floor + 0.01) { R.maxPx = Math.max(floor, R.px * 0.8); R.resize(); this._slowN = 0; this._wt = null; this._adaptHold = 60; }
      else if (this._fastN > 300 && R.maxPx && R.px < natural - 0.01) { R.maxPx = Math.min(natural, R.px * 1.2); if (R.maxPx >= natural) R.maxPx = 0; R.resize(); this._fastN = 0; this._wt = null; this._adaptHold = 60; }
    },

    frame(ts) {
      const t0 = performance.now();
      if (this.isTouch) this.syncRotate();
      try {
        const real = Math.min(0.1, Math.max(0, (ts - this.last) / 1000));
        this.last = ts;
        const dt = real * this.speed;
        if (this.mode !== 'paused' && this.world && !this._rotOn) {
          const n = Math.max(1, Math.ceil(dt / (1 / 60))), h = dt / n;
          for (let i = 0; i < n; i++) this.step(h);
          this.renderer.update(dt);
        }
        this.renderer.draw(this.mode);
        this.adapt((performance.now() - t0) / 1000);
      } catch (err) {
        console.error(err);
        if (this.stats.errors.length < 20) this.stats.errors.push(String(err && err.stack || err));
      }
      requestAnimationFrame(t => this.frame(t));
    }
  };

  PGF.Game = Game;
  PGF.debug = {
    get world() { return Game.world; },
    get weather() { return Game.weather; },
    get mode() { return Game.mode; },
    get stats() { return Game.stats; },
    getState() {
      const w = Game.world; if (!w) return null;
      const st = w.getState();
      st.mode = Game.mode; st.particles = Game.weather ? Game.weather.particles.length : 0; st.fx = Game.renderer.texts.length + Game.renderer.rings.length + Game.renderer.flyers.length;
      return st;
    },
    setSpeed(n) { Game.speed = n; },
    startGame() { Game.startGame(); },
    aim(dx, dy) { if (Game.playerCanAct()) Game.world.aim(dx, dy); },
    release() { if (Game.playerCanAct()) return Game.world.release(); },
    puff() { if (Game.playerCanAct()) return Game.world.puff(); },
    flutter() { return this.puff(); },
    setSize(s) { if (Game.world) Game.world.setSize(s); },
    setBot(on, skill) { Game.botMode = on; Game.bot = on ? new PGF.Bot(Game.world, { skill: skill == null ? 1 : skill, seed: 11 }) : null; },
    setAutoRestart(on) { Game.autoRestart = on; },
    gotoLevel(i) { Game.world.gotoLevel(i); },   // emits levelUp → visuals, music, banner
    giveMagnet() { if (Game.world && Game.world.giveMagnet) Game.world.giveMagnet(); }
  };

  window.addEventListener('DOMContentLoaded', () => Game.boot().catch(e => {
    console.error(e);
    document.body.insertAdjacentHTML('beforeend', '<pre style="color:#fff;padding:20px">Could not start the game: ' + (e && e.message) + '</pre>');
  }));
})(window.PGF = window.PGF || {});
