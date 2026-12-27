/* main.js — game controller: boot, loop, input (tap / click a soil square to plant; moving the mouse or sliding a finger
 * glides Drizzle over that column and lights up the group that would join; keyboard arrows move a cursor, Space / Enter
 * plant), modes, settings, test hooks (DESIGN §6).
 * Modes: 'title' (bot demo) → 'playing' ⇄ 'paused' → 'over'. The run lives in DDO.World. */
(function (DDO) {
  'use strict';
  const params = new URLSearchParams(location.search);
  const num = (k, d) => { const v = parseFloat(params.get(k)); return isFinite(v) ? v : d; };
  const DIFFS = ['easy', 'normal', 'hard'];
  const isTouch = window.matchMedia ? window.matchMedia('(pointer:coarse)').matches : (('ontouchstart' in window) || navigator.maxTouchPoints > 0);
  const CUR_KEYS = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1] };

  const Game = {
    mode: 'boot', isTouch,
    isApp: params.get('app') === '1' || typeof window.ddStoreSet === 'function',
    speed: Math.max(0.1, Math.min(64, num('speed', 1))),
    botMode: params.get('bot') === '1',
    autoRestart: params.get('autorestart') === '1',
    seed: params.has('seed') ? num('seed', 1) : null,
    urlDiff: DIFFS.includes(params.get('diff')) ? params.get('diff') : null,   // test flag, never saved
    world: null, weather: null, bot: null, renderer: null,
    settings: { sfx: true, music: true, muted: false, difficulty: 'easy' },   // a family game: first run on Easy
    fullscreen: false, overAt: 0, deadT: -1,
    stats: { games: 0, scores: [], times: [], levels: [], apples: 0, merges: 0, harvests: 0, drops: 0, rescues: 0, errors: [] },
    keys: {}, drag: null,

    async boot() {
      await DDO.Storage.init();
      Object.assign(this.settings, DDO.Storage.getJSON('settings', {}));
      if (!DIFFS.includes(this.settings.difficulty)) this.settings.difficulty = 'easy';
      this.urlMute = params.get('mute') === '1';
      DDO.Audio.setOptions({ sfx: this.settings.sfx, music: this.settings.music, muted: this.settings.muted || this.urlMute });
      this.renderer = new DDO.Renderer(document.getElementById('game'));
      await DDO.Assets.loadAll();
      DDO.UI.init(this);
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
      return new DDO.World({ seed: s, difficulty: forTitle ? 'normal' : this.difficulty(), level: level || 0 });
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
      const on = false;   // the board plays well upright (portrait layout), so never ask to rotate
      this._rotOn = on; el.classList.toggle('hidden', !on);
    },
    /* phone-sized screen? (portrait iPads play letterboxed, DESIGN §2); the viewport is a fallback when screen is unknown */
    isPhone() {
      const sw = window.screen && screen.width, sh = window.screen && screen.height;
      if (sw > 0 && sh > 0) return Math.min(sw, sh) < 600;
      return Math.min(window.innerWidth, window.innerHeight) < 600;
    },
    makeWeather() { return new DDO.Weather({ width: this.renderer.VW, height: this.renderer.VH, seed: 5 }); },
    _setLevelVisuals(zone, instant) {
      this.weather.setLevel(zone % 4, { instant });
      this.renderer.setLevel(zone % 4, instant);
      DDO.Audio.setLevel(zone % 4, this.world && this.world.loop);
    },

    toTitle() {
      DDO.Audio.stopMusic();
      this.mode = 'title';
      this.world = this.makeWorld(this.seed != null ? this.seed + 99 : null, true);
      this.bot = new DDO.Bot(this.world, { skill: 0.85, seed: 3 });
      this.weather = this.weather || this.makeWeather();
      this.renderer.attach(this.world, this.weather);
      this._setLevelVisuals(0, true);
      this.deadT = -1;
      DDO.UI.setHud(false);
      DDO.UI.show('scrTitle');
    },

    startGame() {
      DDO.Audio.unlock();
      { const t = document.getElementById('toast'); if (t) t.classList.add('hidden'); }
      this.runDifficulty = this.difficulty();
      const lv = params.has('level') ? Math.max(0, num('level', 0) | 0) : 0;
      this.world = this.makeWorld(null, false, lv);
      this.bot = this.botMode ? new DDO.Bot(this.world, { skill: num('skill', 1), seed: 11 }) : null;
      if (!this.weather) this.weather = this.makeWeather();
      const z = this.world.zone || 0;
      this.renderer.attach(this.world, this.weather);
      this._setLevelVisuals(z, this.renderer.vis.cur === z % 4);
      this.renderer.showBanner(z);
      DDO.Audio.play('start');
      DDO.Audio.startMusic();
      this.mode = 'playing';
      this.deadT = -1; this.runT = 0; this.clearInput();
      DDO.UI.hideAll(); DDO.UI.setHud(true);
      this.syncRotate();
      this.canvasFocus();
    },

    pause() {
      if (this.mode !== 'playing') return;
      if (this.world && (this.world.phase === 'over' || this.deadT >= 0)) return;
      this.clearInput();
      this.mode = 'paused';
      DDO.UI.setHud(false);
      DDO.UI.show('scrPause');
    },
    resume() {
      if (this.mode !== 'paused') return;
      this.mode = 'playing';
      DDO.UI.hideAll(); DDO.UI.setHud(true);
      this.last = performance.now();
      this.canvasFocus();
    },
    canvasFocus() { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); },
    canRestart() { return performance.now() - this.overAt > 700; },

    gameOver() {
      const w = this.world, key = 'best_' + (this.runDifficulty || this.difficulty());
      const prev = parseInt(DDO.Storage.get(key, '0'), 10) || 0, newBest = w.score > prev && !this.botMode;
      if (newBest && !this.botMode) DDO.Storage.set(key, String(w.score));   // bot / test runs never overwrite a child's best
      this.mode = 'over'; this.overAt = performance.now();
      this.clearInput();
      DDO.Audio.stopMusic();
      DDO.UI.setHud(false);
      const s = w.stats || {}, names = DDO.Renderer.ZONE_INFO.map(z => z.name);
      DDO.UI.showGameOver({
        score: w.score, best: this.botMode ? prev : Math.max(prev, w.score), newBest: newBest && w.score > 0, cleared: w.level - (w.startLevel || 0),
        apples: w.totalApples || s.apples || 0, harvests: s.harvests || 0, merges: s.merges || 0, maxMult: s.maxMult || 1, chain: s.maxChain || 0,
        reached: names[(w.zone || 0) % 4] + ((w.loop || 0) > 0 ? ' (round ' + (w.loop + 1) + ')' : '')
      });
      if (newBest && w.score > 0) DDO.Audio.play('best');
      const st = this.stats;
      st.games++; st.scores.push(w.score); st.times.push(+(this.runT || 0).toFixed(2)); st.levels.push(w.level || 0);
      st.apples += w.totalApples || 0; st.merges += s.merges || 0; st.harvests += s.harvests || 0; st.drops += s.drops || 0; st.rescues += s.rescues || 0;
      if (this.autoRestart) setTimeout(() => this.startGame(), 50);
    },

    best(d) { return parseInt(DDO.Storage.get('best_' + (d || this.difficulty()), '0'), 10) || 0; },
    resetBest() { DIFFS.forEach(d => DDO.Storage.del('best_' + d)); },
    setSetting(k, v) {
      this.settings[k] = v;
      DDO.Storage.setJSON('settings', this.settings);
      DDO.Audio.setOptions({ sfx: this.settings.sfx, music: this.settings.music, muted: this.settings.muted || this.urlMute });
      if (k === 'music' && v && (this.mode === 'playing' || this.mode === 'paused')) DDO.Audio.startMusic();
    },
    toggleMute() {
      if (this.urlMute && !this.settings.muted) {
        this.urlMute = false;
        DDO.Audio.setOptions({ sfx: this.settings.sfx, music: this.settings.music, muted: false });
      } else {
        const on = !this.settings.muted;
        if (!on) this.urlMute = false;
        this.setSetting('muted', on);
      }
      DDO.UI.syncMute(); DDO.UI.toast(this.settings.muted || this.urlMute ? 'Sound off' : 'Sound on', 900);
    },
    setFullscreen(on) {
      this.fullscreen = on;
      if (typeof window.ddFullscreen === 'function') window.ddFullscreen(on);
      else if (on && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
      else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
      setTimeout(() => this.renderer.resize(), 150);
    },
    picturesChanged() { DDO.Assets._ver = (DDO.Assets._ver || 0) + 1; if (this.renderer) this.renderer._spr.clear(); },
    quit() { if (typeof window.ddQuit === 'function') window.ddQuit(); else window.close(); },

    // ---------------- input: tap a square → plant; hover / slide → Drizzle glides there; arrows + Space ----------------
    playerCanAct() { return this.mode === 'playing' && this.world && this.world.phase !== 'over' && this.deadT < 0 && !this.bot; },
    clearInput() { this.keys = {}; this.drag = null; if (this.renderer) this.renderer.hover = null; },
    plant(c, r) {
      if (!this.playerCanAct()) return false;
      const w = this.world;
      if (w.canPlace(c, r)) { w.setCursor(c, r); return w.place(c, r); }
      if (w.phase === 'aim' && w.inBounds(c, r) && !w.isEmpty(c, r)) { DDO.Audio.play('dry'); this.renderer.rings.push({ x: this.renderer.sx(c + 0.5), y: this.renderer.sy(r + 0.5), r0: 4, r1: 0.45 * this.renderer.C, t: 0, life: 0.25, col: '#ffd0d8' }); }
      return false;
    },
    moveCursor(dc, dr) {
      const w = this.world, cur = w.cursor || { c: Math.floor(w.drizzle.target != null ? w.drizzle.target : 3), r: 2 };
      w.setCursor(Math.max(0, Math.min(5, cur.c + dc)), Math.max(0, Math.min(4, cur.r + dr)));
      this.renderer.hover = null;
    },
    bindInput() {
      window.addEventListener('keydown', e => {
        if (e.code === 'F11') { e.preventDefault(); this.setFullscreen(!this.fullscreen); DDO.UI.syncSettings(); return; }
        if (e.code === 'KeyM' && !e.repeat) { this.toggleMute(); return; }
        const ui = DDO.UI.current;
        if (e.code === 'Escape' || e.code === 'KeyP') {
          if (this.mode === 'playing') { this.pause(); e.preventDefault(); return; }
          if (this.mode === 'paused' && ui === 'scrPause') { this.resume(); e.preventDefault(); return; }
          if (ui === 'scrHow' || ui === 'scrSettings' || ui === 'scrCustom') { DDO.UI.back(); e.preventDefault(); return; }
          return;
        }
        if (this.mode === 'playing' && CUR_KEYS[e.code]) { e.preventDefault(); if (this.playerCanAct()) this.moveCursor(CUR_KEYS[e.code][0], CUR_KEYS[e.code][1]); return; }
        if (this.mode === 'playing' && (e.code === 'Space' || e.code === 'Enter')) {
          e.preventDefault();
          if (!e.repeat && this.playerCanAct()) { const w = this.world, cur = w.cursor; if (cur) this.plant(cur.c, cur.r); else this.moveCursor(0, 0); }
          return;
        }
        if (this.mode === 'over' && (e.code === 'Enter' || e.code === 'Space')) { const f = document.activeElement, card = document.getElementById('scScreen'); if ((card && !card.classList.contains('hidden')) || (f && f !== document.body && f.id !== 'btnAgain')) return; e.preventDefault(); if (!e.repeat && this.canRestart()) this.startGame(); return; }
        if (this.mode === 'title' && ui === 'scrTitle' && (e.code === 'Space' || e.code === 'Enter')) {
          const f = document.activeElement;
          if (f && f !== document.body && f.id !== 'btnPlay') return;
          e.preventDefault(); this.startGame();
        }
      });
      window.addEventListener('keyup', e => { delete this.keys[e.code]; });
      const stage = document.getElementById('stage');
      const onUi = e => e.target.closest && e.target.closest('button, .screen, #hud, #rotate, input, label');
      const cellOf = e => { const [lx, ly] = this.renderer.toLogical(e.clientX, e.clientY); return this.renderer.toCell(lx, ly); };
      const hover = e => {
        const cl = cellOf(e), w = this.world;
        this.renderer.hover = cl && cl.r != null ? cl : null;
        if (cl) { w.setHover(cl.c); if (cl.r != null) w.cursor = { c: cl.c, r: cl.r }; }
      };
      stage.addEventListener('pointerdown', e => {
        DDO.Audio.unlock();
        if (onUi(e)) { this._uiDownAt = performance.now(); return; }
        // the 2nd half of a double click / tap on Play (or Resume) lands on the board: never plant a stray piece
        if (!this.playerCanAct() || e.button === 2 || performance.now() - (this._uiDownAt || -1e9) < 450) return;
        e.preventDefault();
        try { stage.setPointerCapture(e.pointerId); } catch (_) {}
        const cl = cellOf(e);
        this.drag = { id: e.pointerId, cell: cl, type: e.pointerType, t0: performance.now() };
        if (e.pointerType === 'mouse') { if (cl && cl.r != null) this.plant(cl.c, cl.r); this.drag = null; return; }   // a click plants straight away
        hover(e);   // a finger: glide Drizzle there and show what would join; planting happens on lift
      });
      stage.addEventListener('pointermove', e => {
        if (!this.playerCanAct()) return;
        const d = this.drag;
        if (d && d.id === e.pointerId) { hover(e); return; }
        if (e.pointerType === 'mouse' && !onUi(e)) hover(e);
      });
      const up = e => {
        const d = this.drag; if (!d || d.id !== e.pointerId) return;
        this.drag = null;
        if (!this.playerCanAct() || e.type !== 'pointerup') { this.renderer.hover = null; return; }
        const cl = cellOf(e);   // a touch plants where the finger is lifted (slide to choose, lift to plant)
        if (cl && cl.r != null) this.plant(cl.c, cl.r);
        this.renderer.hover = null;
      };
      stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
      window.addEventListener('blur', () => { this.clearInput(); if (this.mode === 'playing') this.pause(); });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) { this.clearInput(); if (this.mode === 'playing') this.pause(); DDO.Audio.suspend(); }
        else DDO.Audio.resume();
      });
      const unlock = () => DDO.Audio.unlock();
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
      document.addEventListener('fullscreenchange', () => { this.fullscreen = !!document.fullscreenElement || (this.fullscreen && typeof window.ddFullscreen === 'function'); this.renderer.resize(); DDO.UI.syncSettings(); });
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
      const sound = this.mode !== 'title', A = DDO.Audio;
      for (const e of evts) {
        switch (e.type) {
          case 'place': case 'dropStart': case 'land': case 'hop': case 'crystal': case 'rainbow': case 'gift': case 'wilt': case 'stray': case 'nearFull':
            if (sound) A.play(e.type, e); break;
          case 'aim': if (sound && this.mode === 'playing' && !this.bot && this.world.phase === 'aim') A.play('aim'); break;
          case 'merge': if (sound) A.play('merge', { chain: e.chain, mult: e.mult }); break;
          case 'harvest': if (sound) A.play('harvest'); break;
          case 'combo': if (sound) A.play('combo', e); break;
          case 'multUp': if (sound) A.play('multUp', e); break;
          case 'dry': if (sound) A.play('dry'); break;
          case 'rescue': if (sound) A.play('rescue'); break;
          case 'levelClear': if (sound) { A.play('clear'); setTimeout(() => A.play('dig'), 1000); } break;
          case 'levelUp': this._setLevelVisuals(e.zone, true); if (sound) A.play('level'); break;   // the dig already brought the new scene in
          case 'gameOver': if (sound) A.play('over'); A.stopMusic(); this.deadT = 0; this.clearInput(); break;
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
      this.weather.update(h);
      if (this.mode === 'playing') this.runT += h;
      if (this.deadT >= 0) this.deadT += h;
      if (this.mode === 'playing' && this.deadT > 1.8) this.gameOver();
      if (this.mode === 'title' && (w.phase === 'over' || (w.level || 0) >= 1 || w.time > 90) && (this.deadT < 0 || this.deadT > 1.5)) {
        this.world = this.makeWorld(null, true);
        this.bot = new DDO.Bot(this.world, { skill: 0.85, seed: (Math.random() * 1e6) | 0 });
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

  DDO.Game = Game;
  DDO.debug = {
    get world() { return Game.world; },
    get weather() { return Game.weather; },
    get mode() { return Game.mode; },
    get stats() { return Game.stats; },
    getState() {
      const w = Game.world; if (!w) return null;
      const st = w.getState();
      st.mode = Game.mode; st.descend = Game.renderer.vis.t < 1; st.scene = Game.renderer.vis.cur; st.particles = Game.weather ? Game.weather.particles.length : 0; st.fx = Game.renderer.texts.length + Game.renderer.rings.length + Game.renderer.flyers.length + Game.renderer.apples.length;
      return st;
    },
    setSpeed(n) { Game.speed = n; },
    startGame() { Game.startGame(); },
    place(c, r) { return Game.plant(c, r); },
    setBot(on, skill) { Game.botMode = on; Game.bot = on ? new DDO.Bot(Game.world, { skill: skill == null ? 1 : skill, seed: 11 }) : null; },
    setAutoRestart(on) { Game.autoRestart = on; },
    gotoLevel(i) { Game.world.gotoLevel(i); },
    gift() { if (Game.world) Game.world.debugGift(); },
    fill(leave) { if (Game.world) Game.world.debugFill(leave); },
    set(c, r, kind, tier) { if (Game.world) Game.world.debugSet(c, r, kind, tier); },
    clear() { if (Game.world) Game.world.debugClear(); },
    cellToClient(c, r) { return Game.renderer.cellToClient(c, r); }
  };

  window.addEventListener('DOMContentLoaded', () => Game.boot().catch(e => {
    console.error(e);
    document.body.insertAdjacentHTML('beforeend', '<pre style="color:#fff;padding:20px">Could not start the game: ' + (e && e.message) + '</pre>');
  }));
})(window.DDO = window.DDO || {});
