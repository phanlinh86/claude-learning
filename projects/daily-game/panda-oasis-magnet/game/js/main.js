/* main.js — game controller: boot, loop, input (hold a finger / the mouse → Dango's carpet flies there; arrows/WASD),
 * modes, settings, test hooks. Modes: 'title' (bot demo) → 'playing' ⇄ 'paused' → 'over'.
 * The run lives in POM.World (phases intro → playing → clear/over). */
(function (POM) {
  'use strict';
  const params = new URLSearchParams(location.search);
  const num = (k, d) => { const v = parseFloat(params.get(k)); return isFinite(v) ? v : d; };
  const DIFFS = ['easy', 'normal', 'hard'];
  const isTouch = window.matchMedia ? window.matchMedia('(pointer:coarse)').matches : (('ontouchstart' in window) || navigator.maxTouchPoints > 0);
  const SEASON_NAMES = ['The Palm Spring', 'The Rug Bazaar', 'The Windy Dunes', 'The Starlit Well'];

  const Game = {
    mode: 'boot', isTouch,
    isApp: params.get('app') === '1' || typeof window.pomStoreSet === 'function',
    speed: Math.max(0.1, Math.min(64, num('speed', 1))),
    botMode: params.get('bot') === '1',
    autoRestart: params.get('autorestart') === '1',
    seed: params.has('seed') ? num('seed', 1) : null,
    urlDiff: DIFFS.includes(params.get('diff')) ? params.get('diff') : null,   // test flag, never saved
    world: null, weather: null, bot: null, renderer: null,
    settings: { sfx: true, music: true, muted: false, difficulty: 'easy' },   // a family game: first run on Easy
    fullscreen: false, overAt: 0, deadT: -1,
    stats: { games: 0, scores: [], times: [], levels: [], coins: 0, pinches: 0, errors: [] },

    async boot() {
      await POM.Storage.init();
      // copy only known keys with the right type (a corrupted or hand-edited value must never break the game)
      const saved = POM.Storage.getJSON('settings', {}) || {};
      ['sfx', 'music', 'muted'].forEach(k => { if (typeof saved[k] === 'boolean') this.settings[k] = saved[k]; });
      if (typeof saved.difficulty === 'string') this.settings.difficulty = saved.difficulty;
      if (!DIFFS.includes(this.settings.difficulty)) this.settings.difficulty = 'easy';
      this.urlMute = params.get('mute') === '1';
      POM.Audio.setOptions({ sfx: this.settings.sfx, music: this.settings.music, muted: this.settings.muted || this.urlMute });
      this.debugView = params.get('debug') === '1';
      this.renderer = new POM.Renderer(document.getElementById('game'));
      this.renderer.debugView = this.debugView;
      await POM.Assets.loadAll();
      POM.UI.init(this);
      this.bindInput();
      this.relayout();
      const onResize = () => { clearTimeout(this._rsz); this._rsz = setTimeout(() => this.relayout(), 120); };
      window.addEventListener('resize', onResize);
      window.addEventListener('orientationchange', onResize);
      if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);
      if (params.get('autostart') === '1' || this.botMode) this.startGame(); else this.toTitle();   // ?bot=1 always plays a real game
      this.last = performance.now();
      requestAnimationFrame(t => this.frame(t));
    },

    difficulty() { return this.urlDiff || this.settings.difficulty; },
    makeWorld(seed, forTitle, level) {
      const s = seed != null ? seed : (this.seed != null ? this.seed + this.stats.games : (Math.random() * 1e9) | 0);
      return new POM.World({ seed: s, difficulty: forTitle ? 'normal' : this.difficulty(), level: level || 0 });
    },
    readInsets() {
      const el = document.getElementById('safeProbe'); if (!el) return null;
      const cs = getComputedStyle(el);
      return { top: parseFloat(cs.paddingTop) || 0, right: parseFloat(cs.paddingRight) || 0, bottom: parseFloat(cs.paddingBottom) || 0, left: parseFloat(cs.paddingLeft) || 0 };
    },
    relayout() { this.renderer.resize(this.readInsets()); this.syncRotate(); },
    /* phones held upright: the cards get tiny, so ask to turn sideways (once dismissed, never again this session) */
    syncRotate() {
      const el = document.getElementById('rotate'); if (!el) return;
      const on = this.isTouch && this.renderer.portrait && Math.min(window.innerWidth, window.innerHeight) < 600 && this.mode === 'playing' && !this._rotOk && !this.botMode;
      this._rotOn = on; el.classList.toggle('hidden', !on);
    },
    makeWeather() { return new POM.Weather({ width: 960, height: 540, seed: 5 }); },
    _setLevelVisuals(zone, instant) {
      zone = ((zone % 4) + 4) % 4;
      this.weather.setLevel(zone, { instant });
      this.renderer.setLevel(zone, instant);
      POM.Audio.setLevel(zone, this.world && this.world.loop);
    },

    toTitle() {
      POM.Audio.stopMusic(); POM.Audio.magnetHum(false);
      this.mode = 'title';
      this.world = this.makeWorld(this.seed != null ? this.seed + 99 : null, true);
      this.bot = new POM.Bot(this.world, { skill: 0.8, seed: 3 });
      this.weather = this.weather || this.makeWeather();
      this.renderer.attach(this.world, this.weather);
      this._setLevelVisuals(0, true);
      this.deadT = -1;
      POM.UI.setHud(false);
      POM.UI.show('scrTitle');
    },

    startGame() {
      POM.Audio.unlock();
      { const t = document.getElementById('toast'); if (t) t.classList.add('hidden'); }
      { const sc = document.getElementById('scScreen'); if (sc) sc.classList.add('hidden'); }   // never leave the Score Card over a run
      this.runDifficulty = this.difficulty();
      const lv = params.has('level') ? Math.max(0, num('level', 0) | 0) : 0;
      this.world = this.makeWorld(null, false, lv);
      this.bot = this.botMode ? new POM.Bot(this.world, { skill: num('skill', 1), seed: 11 }) : null;
      // a run touched by the bot or by test flags never saves a best score
      this.runTainted = this.botMode || params.has('speed') || params.has('level') || !!this.urlDiff;
      if (!this.weather) this.weather = this.makeWeather();
      const z = this.world.zone || 0;
      this.renderer.attach(this.world, this.weather);
      this._setLevelVisuals(z, this.renderer.vis.cur === z % 4);
      POM.Audio.magnetHum(false);
      POM.Audio.startMusic();
      POM.Audio.play('start');
      this.mode = 'playing';
      this.deadT = -1; this.runT = 0;
      POM.UI.hideAll(); POM.UI.setHud(true);
      this._keys = {}; this._ptr = null;
      this.syncRotate();
      this.canvasFocus();
    },

    pause() {
      if (this.mode !== 'playing') return;
      if (this.world && (this.world.phase === 'over' || this.deadT >= 0)) return;
      this.mode = 'paused';
      this._ptr = null; this._keys = {}; if (this.world) { this.world.clearTarget(); this.world.setAxis(0, 0); }
      POM.UI.setHud(false);
      POM.UI.show('scrPause');
      POM.Audio.stopMusic(); POM.Audio.magnetHum(false);
    },
    resume() {
      if (this.mode !== 'paused') return;
      this.mode = 'playing';
      POM.UI.hideAll(); POM.UI.setHud(true);
      POM.Audio.startMusic();
      if (this.world && this.world.magnet && this.world.magnet.on) POM.Audio.magnetHum(true);
      this.last = performance.now();
      this.canvasFocus();
    },
    canvasFocus() { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); },
    canRestart() { return performance.now() - this.overAt > 700; },

    gameOver() {
      const w = this.world, key = 'best_' + (this.runDifficulty || this.difficulty());
      const prev = parseInt(POM.Storage.get(key, '0'), 10) || 0, newBest = w.score > prev && !this.botMode && !this.runTainted;
      if (newBest) POM.Storage.set(key, String(w.score));   // bot / test runs never overwrite a child's best
      this.mode = 'over'; this.overAt = performance.now();
      POM.Audio.stopMusic(); POM.Audio.magnetHum(false);
      POM.UI.setHud(false);
      const s = w.stats || {};
      POM.UI.showGameOver({
        score: w.score, best: (this.botMode || this.runTainted) ? prev : Math.max(prev, w.score), newBest: newBest && w.score > 0,
        coins: s.coins || 0, air: s.airCatches || 0, magnets: s.magnets || 0, magnetCoins: s.magnetCoins || 0,
        bestCombo: s.bestCombo || 0, cleared: s.levelsCleared || 0, perfect: s.perfectLevels || 0, time: this.runT || 0,
        reached: SEASON_NAMES[(w.zone || 0) % 4] + ((w.loop || 0) > 0 ? ' (story ' + (w.loop + 1) + ')' : '')
      });
      if (newBest && w.score > 0) POM.Audio.play('best');
      const st = this.stats;
      st.games++; st.scores.push(w.score); st.times.push(+(this.runT || 0).toFixed(2)); st.levels.push(w.level || 0);
      st.coins += s.coins || 0; st.pinches += s.pinches || 0;
      if (this.autoRestart) setTimeout(() => this.startGame(), 50);
    },

    best(d) { return parseInt(POM.Storage.get('best_' + (d || this.difficulty()), '0'), 10) || 0; },
    resetBest() { DIFFS.forEach(d => POM.Storage.del('best_' + d)); },
    setSetting(k, v) {
      this.settings[k] = v;
      POM.Storage.setJSON('settings', this.settings);
      POM.Audio.setOptions({ sfx: this.settings.sfx, music: this.settings.music, muted: this.settings.muted || this.urlMute });
      if (k === 'music' && v && this.mode === 'playing') POM.Audio.startMusic();
    },
    toggleMute() {
      if (this.urlMute && !this.settings.muted) {
        this.urlMute = false;
        POM.Audio.setOptions({ sfx: this.settings.sfx, music: this.settings.music, muted: false });
      } else {
        const on = !this.settings.muted;
        if (!on) this.urlMute = false;
        this.setSetting('muted', on);
      }
      POM.UI.syncMute(); POM.UI.toast(this.settings.muted || this.urlMute ? 'Sound off' : 'Sound on', 900);
    },
    setFullscreen(on) {
      this.fullscreen = on;
      if (typeof window.pomFullscreen === 'function') window.pomFullscreen(on);
      else if (on && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
      else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
      setTimeout(() => this.renderer.resize(), 150);
    },
    picturesChanged() { POM.Assets._ver = (POM.Assets._ver || 0) + 1; if (this.renderer) this.renderer._spr.clear(); },
    quit() { if (typeof window.pomQuit === 'function') window.pomQuit(); else window.close(); },

    // ---------------- input ----------------
    playerCanAct() { return this.mode === 'playing' && this.world && (this.world.phase === 'playing' || this.world.phase === 'intro') && !this.bot; },
    _syncAxis() {
      const k = this._keys || {}, w = this.world; if (!w || this.bot) return;
      const ax = (k.r ? 1 : 0) - (k.l ? 1 : 0), ay = (k.d ? 1 : 0) - (k.u ? 1 : 0);
      w.setAxis(ax, ay);
    },
    bindInput() {
      const DIRS = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd' };
      this._keys = {};
      window.addEventListener('keydown', e => {
        if (e.code === 'F11') { e.preventDefault(); this.setFullscreen(!this.fullscreen); POM.UI.syncSettings(); return; }
        if (e.code === 'KeyM' && !e.repeat) { this.toggleMute(); return; }
        const ui = POM.UI.current;
        if (e.code === 'Escape' || e.code === 'KeyP') {
          if (this.mode === 'playing') { this.pause(); e.preventDefault(); return; }
          if (this.mode === 'paused' && ui === 'scrPause') { this.resume(); e.preventDefault(); return; }
          if (ui === 'scrHow' || ui === 'scrSettings' || ui === 'scrCustom') { POM.UI.back(); e.preventDefault(); return; }
          return;
        }
        if (this.mode === 'playing') {
          if (DIRS[e.code]) { e.preventDefault(); POM.Audio.unlock(); this._keys[DIRS[e.code]] = true; this._syncAxis(); return; }
          if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); return; }
        }
        if (this.mode === 'over' && (e.code === 'Enter' || e.code === 'Space')) {
          // a focused control other than Play Again (e.g. the Score Card's "Save picture" link) keeps its key,
          // and nothing restarts the game while the Score Card is open over the game-over screen
          const f = document.activeElement, sc = document.getElementById('scScreen');
          if (sc && !sc.classList.contains('hidden')) return;
          if (f && f !== document.body && f.id !== 'btnAgain' && f.closest && (f.closest('button, a, [role=button], input, select, label') || f.closest('#scScreen'))) return;
          e.preventDefault(); if (!e.repeat && this.canRestart()) this.startGame(); return;
        }
        if (this.mode === 'title' && ui === 'scrTitle' && (e.code === 'Space' || e.code === 'Enter')) {
          const f = document.activeElement;
          if (f && f.tagName === 'BUTTON' && f.id !== 'btnPlay') return;
          e.preventDefault(); this.startGame();
        }
      });
      window.addEventListener('keyup', e => { if (DIRS[e.code]) { this._keys[DIRS[e.code]] = false; this._syncAxis(); } });
      const stage = document.getElementById('stage'), canvas = document.getElementById('game');
      const onUi = e => e.target.closest && e.target.closest('button, .screen, #hud, #rotate, input, label');
      const aim = e => {
        const r = canvas.getBoundingClientRect();
        const [lx, ly] = this.renderer.toLogical(e.clientX - r.left, e.clientY - r.top);
        // aim at the finger, a little above it on touch so the finger never hides Dango
        // (the target is the carpet's ground point: a mouse points at the panda, a finger parks him just above it)
        const dy = e.pointerType === 'touch' ? -10 : 20;
        if (this.world && !this.bot) this.world.setTarget(lx, ly + dy);
      };
      stage.addEventListener('pointerdown', e => {
        POM.Audio.unlock();
        if (onUi(e)) return;
        if (e.button === 2 || !this.playerCanAct()) return;
        e.preventDefault();
        this._ptr = e.pointerId;
        try { stage.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        aim(e);
      });
      stage.addEventListener('pointermove', e => { if (this._ptr === e.pointerId && this.playerCanAct()) aim(e); });
      const up = e => { if (this._ptr === e.pointerId) { this._ptr = null; if (this.world && !this.bot) this.world.clearTarget(); } };
      stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up); stage.addEventListener('lostpointercapture', up);
      window.addEventListener('blur', () => { this._keys = {}; this._syncAxis(); if (this.mode === 'playing') this.pause(); });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) { if (this.mode === 'playing') this.pause(); POM.Audio.suspend(); }
        else POM.Audio.resume();
      });
      const unlock = () => POM.Audio.unlock();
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
      document.addEventListener('fullscreenchange', () => { this.fullscreen = !!document.fullscreenElement || (this.fullscreen && typeof window.pomFullscreen === 'function'); this.renderer.resize(); POM.UI.syncSettings(); });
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
      const sound = this.mode !== 'title', A = POM.Audio;
      for (const e of evts) {
        switch (e.type) {
          case 'intro': if (e.level != null && this.mode !== 'title') { const s = e.zone != null ? e.zone : e.level % 4; if (s !== this.renderer.vis.cur) this._setLevelVisuals(s, false); } break;
          case 'go': if (sound) A.play('start'); break;
          case 'step': if (sound) A.play('step'); break;
          case 'pop': if (sound) A.play('pop'); break;
          case 'rumble': if (sound) A.play('rumble'); break;
          case 'blow': if (sound) A.play('blow'); break;
          case 'land': if (sound) A.play('land'); break;
          case 'coin': if (sound) A.songNote(e.idx, e.combo, e.air); break;
          case 'comboEnd': if (sound) A.play('comboEnd', { n: e.n }); break;
          case 'bounce': if (sound) A.play('bounce'); break;
          case 'magnetSpawn': if (sound) A.play('magnetSpawn'); break;
          case 'magnetOn': if (sound) { A.play('magnetOn'); A.magnetHum(true); } if (navigator.vibrate && this.mode === 'playing') { try { navigator.vibrate(20); } catch (err) { /* ignore */ } } break;
          case 'magnetOff': A.magnetHum(false); if (sound) A.play('magnetOff'); break;
          case 'magnetGone': if (sound) A.play('magnetGone'); break;
          case 'tumbleIn': if (sound) A.play('tumbleIn'); break;
          case 'tumbleHop': if (sound) A.play('tumbleHop'); break;
          case 'pinch': if (sound) A.play('pinch'); if (navigator.vibrate && this.mode === 'playing') { try { navigator.vibrate(40); } catch (err) { /* ignore */ } } break;
          case 'melonPop': if (sound) A.play('melonPop'); break;
          case 'melon': if (sound) A.play('melon'); break;
          case 'fade': if (sound) A.play('fade'); break;
          case 'levelClear': if (sound) A.play('level'); break;
          case 'levelUp': this._setLevelVisuals(e.zone != null ? e.zone : e.level % 4, false); break;
          case 'gameOver': if (sound) A.play('over'); A.stopMusic(); A.magnetHum(false); this.deadT = 0; if (this.mode !== 'title') POM.UI.setHud(false); break;
        }
      }
      this.renderer.onEvents(evts);
    },

    step(h) {
      const w = this.world;
      if (this.bot && (this.mode === 'playing' || this.mode === 'title')) this.bot.step(h);
      w.update(h);
      const ev = w.drainEvents();
      if (ev.length) this.handleEvents(ev);
      if (this.mode === 'playing') this.runT += h;
      if (w.phase === 'over' && this.deadT < 0) this.deadT = 0;
      if (this.deadT >= 0) this.deadT += h;
      if (this.mode === 'playing' && this.deadT > 1.8) this.gameOver();   // let the nap be seen first
      if (this.mode === 'title' && (w.phase === 'over' || (w.level || 0) >= 1 || w.t > 70) && (this.deadT < 0 || this.deadT > 1)) {
        this.world = this.makeWorld(null, true);
        this.bot = new POM.Bot(this.world, { skill: 0.8, seed: (Math.random() * 1e6) | 0 });
        this.renderer.attach(this.world, this.weather); this.deadT = -1;
        this._setLevelVisuals(0, false);
      }
    },

    /* Adaptive quality: judge the time spent on OUR work (simulate + draw) AND the real frame interval.
     * Canvas 2D records our draw calls and rasterizes them after the script returns, so JS time alone stays
     * at ~1–5 ms while the frame really takes 30–100 ms on a slow device. The interval is compared with the
     * fastest interval seen, so a 30 Hz Low Power Mode cap or a 120 Hz screen never counts as "slow". */
    adapt(work, iv) {
      if (params.get('adaptive') === '0' || this.mode === 'paused' || this.mode === 'boot' || this.speed !== 1 || document.hidden) return;
      if (this._adaptHold > 0) { this._adaptHold -= Math.min(iv, 0.1); return; }   // counters are in seconds, not frames:
      const fdt = Math.min(Math.max(iv, 0), 0.1);                                    // at 10 fps 90 frames was 9 s per step
      this._wt = this._wt == null ? work : this._wt + (work - this._wt) * 0.05;
      if (iv > 0.004 && iv < 0.25) {
        this._ivMin = Math.min(iv, this._ivMin == null ? iv : this._ivMin + 0.00002);   // relaxes ~1 ms/s
        this._iv = this._iv == null ? iv : this._iv + (iv - this._iv) * 0.05;
      }
      const ivSlow = this._iv != null && this._iv > Math.max(1.5 * this._ivMin, 0.025);
      const ivFast = this._iv == null || this._iv < 1.2 * this._ivMin + 0.002;
      const R = this.renderer, natural = R.cssScale * (window.devicePixelRatio || 1);
      const floor = Math.max(1, this.isTouch ? natural * 0.67 : 1);
      if (this._wt > 0.014 || ivSlow) { this._slowN = (this._slowN || 0) + fdt; this._fastN = 0; }
      else if (this._wt < 0.006 && ivFast) { this._fastN = (this._fastN || 0) + fdt; this._slowN = 0; }
      else { this._slowN = 0; this._fastN = 0; }
      if (this._slowN > 1.5 && R.px > floor + 0.01) { R.maxPx = Math.max(floor, R.px * 0.8); R.resize(); this._slowN = 0; this._wt = null; this._iv = null; this._adaptHold = 1; }
      else if (this._fastN > 5 && R.maxPx && R.px < natural - 0.01) { R.maxPx = Math.min(natural, R.px * 1.2); if (R.maxPx >= natural) R.maxPx = 0; R.resize(); this._fastN = 0; this._wt = null; this._iv = null; this._adaptHold = 1; }
    },

    frame(ts) {
      const t0 = performance.now();
      if (this.isTouch) this.syncRotate();
      let iv = 0;
      try {
        iv = Math.max(0, (ts - this.last) / 1000);
        const real = Math.min(0.1, iv);
        this.last = ts;
        const dt = real * this.speed;
        if (this.mode !== 'paused' && this.world && !this._rotOn) {
          const n = Math.max(1, Math.ceil(dt / (1 / 60))), h = dt / n;
          for (let i = 0; i < n; i++) this.step(h);
          this.renderer.update(dt);
        }
        this.renderer.draw(this.mode);
        this.adapt((performance.now() - t0) / 1000, iv);
      } catch (err) {
        console.error(err);
        if (this.stats.errors.length < 20) this.stats.errors.push(String(err && err.stack || err));
      }
      requestAnimationFrame(t => this.frame(t));
    }
  };

  POM.Game = Game;
  POM.debug = {
    get world() { return Game.world; },
    get weather() { return Game.weather; },
    get mode() { return Game.mode; },
    get stats() { return Game.stats; },
    getState() {
      const w = Game.world; if (!w) return null;
      const st = w.getState();
      st.mode = Game.mode; st.particles = Game.weather ? Game.weather.particles.length : 0; st.fx = Game.renderer.texts.length + Game.renderer.rings.length;
      st.zone = w.zone;
      return st;
    },
    setSpeed(n) { Game.speed = n; if (n !== 1) Game.runTainted = true; },
    startGame() { Game.startGame(); },
    setTarget(x, y) { if (Game.world) Game.world.setTarget(x, y); },
    clearTarget() { if (Game.world) Game.world.clearTarget(); },
    setAxis(ax, ay) { if (Game.world) Game.world.setAxis(ax, ay); },
    setBot(on, skill) { Game.botMode = on; if (on) Game.runTainted = true; Game.bot = on ? new POM.Bot(Game.world, { skill: skill == null ? 1 : skill, seed: 11 }) : null; },
    setAutoRestart(on) { Game.autoRestart = on; },
    gotoLevel(i) { Game.world.gotoLevel(i); }
  };

  window.addEventListener('DOMContentLoaded', () => Game.boot().catch(e => {
    console.error(e);
    document.body.insertAdjacentHTML('beforeend', '<pre style="color:#fff;padding:20px">Could not start the game: ' + (e && e.message) + '</pre>');
  }));
})(window.POM = window.POM || {});
