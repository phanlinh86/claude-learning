/* Sudoku Studio — SDK.Game: screens, game state, moves (undo/redo), hints, timer, save/resume, settings, pictures,
 * input, layout and the test hooks (DESIGN §5, §6, §8, §9). The puzzle logic lives in sudoku.js, the board DOM in
 * board.js, the background in ambient.js. */
(function (SDK) {
  'use strict';
  const $ = id => document.getElementById(id);
  const S = () => SDK.Storage;
  const SU = () => SDK.Sudoku;
  const LEVELS = ['easy', 'medium', 'hard', 'expert'];
  const LEVEL_NAME = { easy: 'Easy', medium: 'Medium', hard: 'Hard', expert: 'Expert' };
  const LEVEL_THEME = { easy: 'paper', medium: 'sea', hard: 'forest', expert: 'night' };
  const THEME_NAME = { paper: 'Morning Paper', sea: 'Seaside', forest: 'Forest', night: 'Night Studio' };
  const DIFF_MULT = { easy: 1, medium: 1.6, hard: 2.8, expert: 4 };          // playtest: each level pays more per minute
  const SEC_PER_CELL = { easy: 6, medium: 9, hard: 16, expert: 22 };      // "par" pace, seconds per empty cell
  const DEFAULTS = { sfx: true, music: true, mistakes: 'off', autoNotes: true, same: true, timer: true, digits: 'numbers', theme: 'auto', bw: 3, bh: 3, diff: 'easy' };
  const PRESETS = [[2, 2], [3, 2], [4, 2], [3, 3], [4, 3], [5, 3], [4, 4]];
  const fmtTime = s => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
  const bestKey = (bw, bh, d) => `best_${bw}x${bh}_${d}`;

  const params = new URLSearchParams(location.search);
  const num = (k, d) => { const v = parseFloat(params.get(k)); return isFinite(v) ? v : d; };

  const Game = {
    mode: 'boot', g: null, settings: Object.assign({}, DEFAULTS), speed: 1, botOn: false, bot: null, botWait: 0,
    autoRestart: false, notesMode: false, sel: -1, zoom: false, overlayFrom: null, stats: { games: 0, wins: 0, times: [], errors: [] },

    async init() {
      document.body.classList.toggle('touch', matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);
      SDK.fillIcons(document);
      await S().init();
      this.loadSettings();
      this.flags = { mute: params.get('mute') === '1', seed: params.has('seed') ? num('seed', 1) | 0 : null };
      this.speed = Math.max(0.1, num('speed', 1));
      this.autoRestart = params.get('autorestart') === '1';
      if (params.get('bot') === '1') this.setBot(true, num('skill', 0.8));
      // background
      this.canvas = $('game');
      this.amb = new SDK.Ambient(this.canvas, { base: 'assets/default/', seed: (this.flags.seed || 7) });
      this.fx = new SDK.Ambient($('fx'), { base: 'assets/default/', seed: 3, fxOnly: true });   // confetti above the board
      this.loadCustomPictures();
      this.applyTheme(true);
      // board
      this.board = new SDK.Board($('board'), $('pad'), { onCell: (i, o) => this.select(i, o), onDigit: (d, o) => this.digit(d, o) });
      this.bindUI(); this.bindKeys(); this.bindPlatform();
      this.audioApply();
      this.resize();
      this.loop = this.loop.bind(this); this._lt = performance.now(); requestAnimationFrame(this.loop);
      setInterval(() => this.tick(), 250);
      this.mode = 'title'; this.refreshTitle();
      if (params.get('autostart') === '1') {
        const bw = num('bw', this.settings.bw) | 0, bh = num('bh', this.settings.bh) | 0, diff = LEVELS.includes(params.get('diff')) ? params.get('diff') : this.settings.diff;
        await this.newGame({ bw, bh, diff, seed: this.flags.seed != null ? this.flags.seed : undefined, fromUrl: true });
      }
    },

    // ---------------- settings ----------------
    loadSettings() {
      const s = S().getJSON ? S().getJSON('settings', null) : (() => { try { return JSON.parse(S().get('settings') || 'null'); } catch (e) { return null; } })();
      if (s && typeof s === 'object') for (const k of Object.keys(DEFAULTS)) if (s[k] !== undefined && typeof s[k] === typeof DEFAULTS[k]) this.settings[k] = s[k];
      if (!SU().isAllowed(this.settings.bw, this.settings.bh)) { this.settings.bw = 3; this.settings.bh = 3; }
    },
    saveSettings() { S().set('settings', JSON.stringify(this.settings)); },
    audioApply() {
      SDK.Audio.setOptions({ sfx: this.settings.sfx, music: this.settings.music, muted: this.flags.mute || !!this.muted });
      const b = $('btnSound'); if (b) { b.innerHTML = SDK.icon(this.muted || this.flags.mute ? 'mute' : 'sound'); b.setAttribute('aria-pressed', String(!(this.muted || this.flags.mute))); }
    },
    themeKey() { return this.settings.theme !== 'auto' ? this.settings.theme : LEVEL_THEME[(this.g && this.g.diff) || this.settings.diff] || 'paper'; },
    applyTheme(instant) {
      const k = this.themeKey();
      document.body.dataset.theme = k;
      const tc = document.querySelector('meta[name="theme-color"]'); if (tc) tc.content = getComputedStyle(document.body).getPropertyValue('--page').trim() || '#F3EBDD';
      if (this.amb) this.amb.setTheme(k, { instant: !!instant });
      SDK.Audio.setTheme(k);
    },

    // ---------------- screens ----------------
    show(id) {
      for (const s of document.querySelectorAll('.screen')) s.classList.add('hidden');
      if (id) $(id).classList.remove('hidden');
      const focus = id && $(id).querySelector('.btn-big, .btn-green, .btn');
      if (focus && !document.body.classList.contains('touch')) setTimeout(() => focus.focus({ preventScroll: true }), 30);
    },
    goTitle() {
      this.saveNow();
      this.mode = 'title'; this.setBotIdle(); this.applyTheme(false);
      $('play').classList.add('hidden'); this.show('scrTitle'); this.refreshTitle();
      SDK.Audio.stopMusic();
    },
    refreshTitle() {
      const cur = this.savedGame();
      $('btnContinue').classList.toggle('hidden', !cur);
      if (cur) $('lblContinue').textContent = `${cur.n}×${cur.n} · ${LEVEL_NAME[cur.diff]} · ${fmtTime(cur.time)}`;
      const st = this.allStats();
      $('bestTitle').textContent = st.wins ? `Puzzles solved: ${st.wins}` + (st.fav ? ` · Best ${st.fav}` : '') : '';
    },
    allStats() {
      let wins = 0, fav = '';
      try { const s = JSON.parse(S().get('stats') || '{}'); wins = s.wins || 0; } catch (e) { /* none */ }
      const b = this.best(3, 3, 'easy'); if (b) fav = '9×9 Easy ' + fmtTime(b.time);
      return { wins, fav };
    },
    best(bw, bh, d) { try { return JSON.parse(S().get(bestKey(bw, bh, d)) || 'null'); } catch (e) { return null; } },
    openOverlay(id) {
      this.overlayFrom = this.overlayFrom || this.mode;
      if (this.mode === 'playing') this.pause(true);
      this.show(id);
      if (id === 'scrSettings') this.syncSettingsUI();
      if (id === 'scrCustom') this.buildSlots();
    },
    closeOverlay() {
      const from = this.overlayFrom; this.overlayFrom = null;
      if (from === 'paused' || from === 'playing') { this.show('scrPause'); this.mode = 'paused'; }
      else if (from === 'new') this.openNew();
      else if (from === 'over') this.show('scrOver');
      else this.goTitle();
    },

    // ---------------- new game screen ----------------
    openNew() {
      this.mode = 'new';
      this.nw = { bw: this.settings.bw, bh: this.settings.bh, diff: this.settings.diff };
      const pr = $('presets');
      if (!pr.firstChild) for (const [w, h] of PRESETS) {
        const b = document.createElement('button'); b.type = 'button'; b.dataset.w = w; b.dataset.h = h;
        b.textContent = `${w * h}×${w * h}`; b.title = `boxes ${w} wide × ${h} high`;
        b.addEventListener('click', () => { this.nw.bw = w; this.nw.bh = h; this.syncNew(); SDK.Audio.play('click'); });
        pr.appendChild(b);
      }
      this.show('scrNew'); this.syncNew();
    },
    syncNew() {
      const { bw, bh, diff } = this.nw, n = bw * bh, Sx = SU();
      $('valW').textContent = bw; $('valH').textContent = bh;
      const ok = (w, h) => w >= 2 && h >= 2 && w <= 5 && h <= 5 && Sx.isAllowed(w, h);
      for (const [id, dw, dh] of [['stepW', 1, 0], ['stepH', 0, 1]]) {
        const [minus, plus] = $(id).querySelectorAll('.st-btn');
        minus.disabled = !ok(bw - dw, bh - dh); plus.disabled = !ok(bw + dw, bh + dh);
        plus.title = plus.disabled && (bw + dw) * (bh + dh) > 16 ? 'Grids go up to 16×16' : '';
      }
      $('sizeLine').textContent = `${n}×${n} grid · digits 1–${this.settings.digits === 'letters' && n > 9 ? '9, A–' + Sx.digitLabel(n, 'letters') : n}`;
      for (const b of $('presets').children) b.classList.toggle('on', +b.dataset.w === bw && +b.dataset.h === bh);
      for (const b of $('segDiff').children) { b.classList.toggle('on', b.dataset.v === diff); b.setAttribute('aria-checked', String(b.dataset.v === diff)); b.setAttribute('role', 'radio'); }
      const best = this.best(bw, bh, diff);
      $('bestNew').textContent = best ? `Best: ${fmtTime(best.time)} · ${best.score} pts` : 'No best time yet';
      // preview: n×n mini cells, boxes outlined, a "given" pattern
      const pv = $('preview'); pv.style.gridTemplateColumns = `repeat(${n}, 1fr)`;
      let h = ''; const rng = SDK.RNG(n * 31 + bw);
      for (let i = 0; i < n * n; i++) {
        const r = (i / n) | 0, c = i % n;
        h += '<i class="' + ((c + 1) % bw === 0 && c < n - 1 ? 'bR ' : '') + ((r + 1) % bh === 0 && r < n - 1 ? 'bB ' : '') + (c === n - 1 ? 'lastC ' : '') + (r === n - 1 ? 'lastR ' : '') + (rng.next() < 0.35 ? 'f' : '') + '"></i>';
      }
      pv.innerHTML = h;
      const k = this.settings.theme === 'auto' ? LEVEL_THEME[diff] : this.settings.theme;
      if (document.body.dataset.theme !== k) { document.body.dataset.theme = k; this.amb.setTheme(k, {}); SDK.Audio.setTheme(k); }
    },

    // ---------------- game lifecycle ----------------
    async newGame(o) {
      const bw = o.bw, bh = o.bh, diff = o.diff;
      if (!SU().isAllowed(bw, bh)) { this.toast('That box shape is not allowed'); return; }
      if (!o.fromUrl) { this.settings.bw = bw; this.settings.bh = bh; this.settings.diff = diff; this.saveSettings(); }
      const seed = o.seed != null ? o.seed : (Math.random() * 2147483647) | 0;
      this.mode = 'loading';
      let shown = false; const t = setTimeout(() => { shown = true; $('loading').classList.remove('hidden'); }, 120);
      this.show(null);
      let P;
      try { P = await SU().generate({ bw, bh, difficulty: diff, seed }); }
      catch (e) { console.error(e); this.stats.errors.push(String(e)); clearTimeout(t); $('loading').classList.add('hidden'); this.toast('Could not make a puzzle'); this.goTitle(); return; }
      clearTimeout(t); if (shown) $('loading').classList.add('hidden');
      const n = bw * bh;
      this.g = { bw, bh, n, diff, seed, puzzle: P.puzzle.slice(), solution: P.solution.slice(), grid: P.puzzle.slice(),
        notes: new Array(n * n).fill(0), given: P.puzzle.map(v => v > 0), time: 0, hints: 0, mistakes: 0, notesUsed: 0,
        undo: [], redo: [], wrong: [], done: false, grade: P.grade, unitsDone: [] };
      this.stats.games++;
      try { const s = JSON.parse(S().get('stats') || '{}'); s.started = (s.started || 0) + 1; S().set('stats', JSON.stringify(s)); } catch (e) { /* ignore */ }
      this.startPlaying(true);
    },
    resumeSaved() {
      const s = this.savedGame(); if (!s) return;
      const n = s.n;
      this.g = Object.assign({ undo: [], redo: [], wrong: [], unitsDone: [] }, s, { notes: s.notes || new Array(n * n).fill(0), given: s.puzzle.map(v => v > 0) });
      this.startPlaying(false);
    },
    savedGame() {
      try {
        const s = JSON.parse(S().get('current') || 'null');
        if (!s || !s.puzzle || s.done || !SU().isAllowed(s.bw, s.bh) || s.puzzle.length !== s.n * s.n) return null;
        return s;
      } catch (e) { return null; }
    },
    startPlaying(fresh) {
      const g = this.g;
      this.board.build(g.bw, g.bh);
      this.notesMode = false; this.zoom = false; $('boardWrap').classList.remove('zoomed');
      this.sel = g.given.indexOf(false); if (this.sel < 0) this.sel = 0;
      $('lblSize').textContent = `${g.n}×${g.n} · ${LEVEL_NAME[g.diff]}`;
      this.applyTheme(false);
      $('play').classList.remove('hidden'); this.show(null);
      this.mode = 'playing'; this.botWait = 0.6; $('hintBar').classList.add('hidden');
      this.resize(); this.render(); this.updateTools();
      if (this.board.cells[this.sel]) this.board.flash(g.grid.map((v, i) => i), 'ripple', 0.025, this.sel);
      SDK.Audio.unlock(); SDK.Audio.play('start'); SDK.Audio.startMusic();
      if (fresh) this.saveNow(); else this.toast('Welcome back!');
    },
    pause(silent) {
      if (this.mode !== 'playing') return;
      this.mode = 'paused'; this.saveNow();
      if (!silent) { const g = this.g; $('pauseInfo').textContent = `${g.n}×${g.n} · ${LEVEL_NAME[g.diff]} · ${fmtTime(g.time)}`; this.show('scrPause'); }
    },
    resume() { if (this.mode !== 'paused') return; this.mode = 'playing'; this.show(null); },
    restartPuzzle() {
      const g = this.g; if (!g) return;
      g.grid = g.puzzle.slice(); g.notes.fill(0); g.time = 0; g.hints = 0; g.mistakes = 0; g.undo = []; g.redo = []; g.wrong = []; g.done = false; g.unitsDone = []; g.notesUsed = 0;
      this.startPlaying(true);
    },

    // ---------------- moves ----------------
    canEdit(i) { const g = this.g; return g && !g.done && this.mode === 'playing' && i >= 0 && !g.given[i]; },
    select(i, o) {
      if (this.mode !== 'playing' || !this.g) return;
      if (i === this.sel) return;
      this.sel = i; if (!(o && o.drag)) SDK.Audio.play('select');
      this.render();
      if (this.zoom) this.scrollToSel();
    },
    digit(d, o) {
      if (this.mode !== 'playing' || !this.g) return;
      const note = this.notesMode !== !!(o && o.longPress);   // long-press flips the current mode for one entry
      if (note) this.toggleNote(this.sel, d); else this.place(this.sel, d);
    },
    _rec(i, peerNotes) {
      const g = this.g;
      return { i, v: g.grid[i], notes: g.notes[i], peers: peerNotes || [], wrong: g.wrong.slice() };
    },
    place(i, d, how) {
      const g = this.g;
      if (!this.canEdit(i)) { if (g && i >= 0 && g.given[i] && !how) this.toast('That digit is part of the puzzle'); return false; }
      if (d < 1 || d > g.n) return false;
      if (g.grid[i] === d && !how) return this.erase(i);           // tap the same number again = clear
      const rec = this._rec(i);
      g.grid[i] = d; g.notes[i] = 0;
      if (this.settings.autoNotes) {
        const bit = 1 << (d - 1);
        for (const p of SU().geom(g.bw, g.bh).peers[i]) if (g.notes[p] & bit) { rec.peers.push([p, g.notes[p]]); g.notes[p] &= ~bit; }
      }
      const right = g.solution[i] === d;
      g.wrong = g.wrong.filter(x => x !== i);
      if (!right) {
        g.wrong.push(i);
        if (this.settings.mistakes !== 'off') { g.mistakes++; rec.mistake = true; SDK.Audio.play('mistake'); }
      }
      g.undo.push(rec); if (g.undo.length > 400) g.undo.shift(); g.redo = [];
      if (how === 'hint') rec.hint = true;
      if (right || this.settings.mistakes === 'off') SDK.Audio.play('place', { digit: d, n: g.n });
      this.board.flash([i], 'pop');
      this.afterMove(i);
      if (!right && this.settings.mistakes === 'strikes' && g.mistakes >= 3) { this.fail(); return true; }
      return true;
    },
    erase(i) {
      const g = this.g; if (!this.canEdit(i)) return false;
      if (!g.grid[i] && !g.notes[i]) return false;
      const rec = this._rec(i); g.grid[i] = 0; g.notes[i] = 0; g.wrong = g.wrong.filter(x => x !== i);
      g.undo.push(rec); g.redo = [];
      SDK.Audio.play('erase'); this.afterMove(i); return true;
    },
    toggleNote(i, d) {
      const g = this.g; if (!this.canEdit(i) || g.grid[i]) { if (g && g.grid[i] && !g.given[i]) this.toast('Erase the digit first to write notes'); return false; }
      const rec = this._rec(i); g.notes[i] ^= (1 << (d - 1)); g.notesUsed++;
      g.undo.push(rec); g.redo = [];
      SDK.Audio.play('note'); this.afterMove(i, true); return true;
    },
    undo() {
      const g = this.g; if (!g || this.mode !== 'playing' || !g.undo.length) return;
      const r = g.undo.pop();
      g.redo.push({ i: r.i, v: g.grid[r.i], notes: g.notes[r.i], peers: r.peers.map(([p]) => [p, g.notes[p]]), wrong: g.wrong.slice(), hint: r.hint, mistake: r.mistake });
      g.grid[r.i] = r.v; g.notes[r.i] = r.notes; for (const [p, m] of r.peers) g.notes[p] = m; g.wrong = r.wrong;
      this.sel = r.i; SDK.Audio.play('undo'); this.afterMove(r.i, true);
    },
    redo() {
      const g = this.g; if (!g || this.mode !== 'playing' || !g.redo.length) return;
      const r = g.redo.pop();
      g.undo.push({ i: r.i, v: g.grid[r.i], notes: g.notes[r.i], peers: r.peers.map(([p]) => [p, g.notes[p]]), wrong: g.wrong.slice(), hint: r.hint, mistake: r.mistake });
      g.grid[r.i] = r.v; g.notes[r.i] = r.notes; for (const [p, m] of r.peers) g.notes[p] = m; g.wrong = r.wrong;
      this.sel = r.i; SDK.Audio.play('redo'); this.afterMove(r.i, true);
    },
    hint() {
      const g = this.g; if (!g || this.mode !== 'playing' || g.done) return;
      const st = SU().nextStep(g.grid, g.bw, g.bh, g.solution, this.settings.digits);
      if (!st) return;
      g.hints++;
      this.sel = st.idx;
      this.place(st.idx, st.digit, 'hint');
      this.board.flash([st.idx], 'hinted');
      if (st.unit) this.board.flash(this.unitCells(st.unit), 'unitDone', 0.015);
      SDK.Audio.play('hint');
      this.showHint(st.text || 'Here is the next step.');
    },
    unitCells(u) {
      const G = SU().geom(this.g.bw, this.g.bh), n = this.g.n;
      const k = u.kind === 'row' ? 0 : u.kind === 'col' ? 1 : 2;
      return G.units[k * n + u.index] || [];
    },
    showHint(text) {
      const h = $('hintBar'); h.textContent = text; h.classList.remove('hidden');
      clearTimeout(this._hintT); this._hintT = setTimeout(() => h.classList.add('hidden'), 4200);
    },
    afterMove(i, quiet) {
      const g = this.g;
      // completed units (row/col/box full and correct) shimmer once
      if (!quiet && g.grid[i]) {
        const G = SU().geom(g.bw, g.bh), n = g.n;
        const us = [G.rowOf[i], n + G.colOf[i], 2 * n + G.boxOf[i]];
        let k = 0;
        for (const u of us) {
          if (g.unitsDone.includes(u)) continue;
          const cells = G.units[u];
          if (cells.every(c => g.grid[c] && g.grid[c] === g.solution[c])) {
            g.unitsDone.push(u); this.board.flash(cells, 'unitDone', 0.035); SDK.Audio.play('unit', { k: k++ * 2 });
            const r = this.board.cells[i].getBoundingClientRect(); this.fx.burst('sparkle', r.left + r.width / 2, r.top + r.height / 2);
          }
        }
      }
      this.render(); this.updateTools(); this.saveSoon();
      if (g.grid.every((v, j) => v === g.solution[j])) this.win();
      else if (g.grid.every(v => v) && !quiet) this.toast(this.settings.mistakes === 'off' ? 'Almost! Something is not right yet — look for the red cells.' : 'Almost! Check the red digits.');
    },
    conflicts() { const g = this.g; return new Set(SU().conflicts(g.grid, g.bw, g.bh)); },
    render() {
      const g = this.g; if (!g) return;
      const counts = new Array(g.n + 1).fill(0);
      for (const v of g.grid) if (v) counts[v]++;
      // wrong digits are only shown when mistake checking is on; rule clashes (same digit twice) are always shown
      const wrong = this.settings.mistakes === 'off' ? new Set() : new Set(g.wrong);
      // "Almost" state: a full grid that is wrong shows its wrong cells even with checking off
      const full = g.grid.every(v => v);
      const wr = full && !g.done ? new Set(g.wrong) : wrong;
      this.board.render({ grid: g.grid, given: g.given, notes: g.notes, sel: this.sel, sameOn: this.settings.same, wrong: wr,
        conflicts: this.conflicts(), labels: this.settings.digits, notesMode: this.notesMode, counts });
      const lm = $('lblMistakes');
      lm.classList.toggle('hidden', this.settings.mistakes === 'off');
      lm.textContent = '✕ ' + (this.settings.mistakes === 'strikes' ? `${g.mistakes}/3` : g.mistakes); lm.setAttribute('aria-label', 'Mistakes: ' + lm.textContent.slice(2));
    },
    updateTools() {
      const g = this.g; if (!g) return;
      $('btnUndo').disabled = !g.undo.length; $('btnRedo').disabled = !g.redo.length;
      const nb = $('btnNotes'); nb.setAttribute('aria-pressed', String(this.notesMode)); nb.querySelector('.tool-flag').textContent = this.notesMode ? 'ON' : 'OFF';
      document.body.classList.toggle('notes-on', this.notesMode);
      $('timer').classList.toggle('hidden', !this.settings.timer);
    },
    setNotes(on) { this.notesMode = on == null ? !this.notesMode : !!on; SDK.Audio.play('click'); this.updateTools(); this.render(); },
    moveSel(dr, dc) {
      const g = this.g; if (!g || this.mode !== 'playing') return;
      const n = g.n; let r = this.sel < 0 ? 0 : (this.sel / n) | 0, c = this.sel < 0 ? 0 : this.sel % n;
      r = (r + dr + n) % n; c = (c + dc + n) % n; this.select(r * n + c);
    },

    // ---------------- win / fail ----------------
    score() {
      const g = this.g, empty = g.puzzle.filter(v => !v).length;
      const base = empty * 10 * DIFF_MULT[g.diff], par = empty * SEC_PER_CELL[g.diff] * Math.pow(g.n / 9, 0.8);   // time per cell grows ~n^0.8
      const tf = Math.max(0.5, Math.min(1.5, 1.5 - 0.5 * g.time / par));
      // the floor only counts cells solved without a hint, so hint-spamming never pays (playtest)
      return { score: Math.max(Math.round(base * 0.1 * Math.max(0, empty - g.hints) / empty), Math.round(base * tf - base * 0.08 * g.hints - base * 0.06 * g.mistakes)), par };
    },
    win() {
      const g = this.g; if (g.done) return;
      g.done = true; this.mode = 'over'; this.stats.wins++; this.stats.times.push(Math.floor(g.time));
      const { score, par } = this.score();
      const medal = g.hints === 0 && g.mistakes === 0 && g.time <= par ? 'platinum' : g.hints === 0 && g.mistakes <= 3 && g.time <= par * 1.5 ? 'gold' : g.hints <= 2 && g.mistakes <= 10 ? 'silver' : 'bronze';
      const prev = this.best(g.bw, g.bh, g.diff);
      const newBest = !prev || score > prev.score;
      const best = { time: prev ? Math.min(prev.time, Math.floor(g.time)) : Math.floor(g.time), score: prev ? Math.max(prev.score, score) : score };
      S().set(bestKey(g.bw, g.bh, g.diff), JSON.stringify(best));
      try { const s = JSON.parse(S().get('stats') || '{}'); s.wins = (s.wins || 0) + 1; S().set('stats', JSON.stringify(s)); } catch (e) { /* ignore */ }
      S().del ? S().del('current') : S().set('current', '');
      // celebration: ripple from the last cell + confetti, then the panel
      this.board.flash(g.grid.map((v, i) => i), 'ripple', 0.035, this.sel);
      const r = $('board').getBoundingClientRect();
      this.fx.burst('win', r.left + r.width / 2, r.top + r.height * 0.35);
      SDK.Audio.play('win'); if (newBest && prev) SDK.Audio.play('best');
      $('overTitle').textContent = ['Solved!', 'Beautiful!', 'Well done!', 'Brilliant!'][g.seed & 3];
      $('overTime').textContent = fmtTime(g.time);
      $('overScore').textContent = score; $('overBest').textContent = best.score;
      $('newBest').classList.toggle('hidden', !(newBest && prev));
      $('medal').className = 'medal ' + medal;
      $('medalName').textContent = medal[0].toUpperCase() + medal.slice(1) + ' medal';
      $('overStats').innerHTML = `${g.n}×${g.n} (boxes ${g.bw}×${g.bh}) · ${LEVEL_NAME[g.diff]}<br>Hints: <b>${g.hints}</b> · Mistakes: <b>${g.mistakes}</b> · Notes: <b>${g.notesUsed}</b><br>Best time: <b>${fmtTime(best.time)}</b>`;
      this.overAt = performance.now();
      clearTimeout(this._overT);
      this._overT = setTimeout(() => { if (this.mode === 'over') this.show('scrOver'); }, this.speed > 4 ? 100 : 1600);
      if (this.autoRestart) setTimeout(() => { if (this.mode === 'over') this.again(); }, this.speed > 4 ? 750 : 3000);
    },
    fail() {
      this.mode = 'fail'; S().del('current'); SDK.Audio.play('fail');
      setTimeout(() => { if (this.mode === 'fail') this.show('scrFail'); }, 500);
    },
    again() {
      if (this.overAt && performance.now() - this.overAt < 700) return;   // restart lock
      const g = this.g; this.newGame({ bw: g.bw, bh: g.bh, diff: g.diff, seed: this.flags.seed != null ? g.seed + 1 : undefined });
    },

    // ---------------- save ----------------
    saveSoon() { clearTimeout(this._sv); this._sv = setTimeout(() => this.saveNow(), 300); },
    saveNow() {
      const g = this.g; if (!g || g.done) return;
      const s = { bw: g.bw, bh: g.bh, n: g.n, diff: g.diff, seed: g.seed, puzzle: g.puzzle, solution: g.solution, grid: g.grid, notes: g.notes,
        time: Math.round(g.time * 10) / 10, hints: g.hints, mistakes: g.mistakes, notesUsed: g.notesUsed, wrong: g.wrong, unitsDone: g.unitsDone,
        undo: g.undo.slice(-200), redo: g.redo.slice(-50) };
      S().set('current', JSON.stringify(s));
    },

    // ---------------- time, bot, frame ----------------
    tick() {
      const g = this.g;
      if (g && this.mode === 'playing' && !document.hidden) {
        $('lblTime').textContent = fmtTime(g.time);
      }
    },
    loop(t) {
      const dt = Math.min(0.1, (t - this._lt) / 1000); this._lt = t;
      const g = this.g;
      if (g && this.mode === 'playing' && !document.hidden) {
        g.time += dt * this.speed;
        if (this.botOn) this.botStep(dt * this.speed);
        if (Math.floor(g.time) !== this._shownT) { this._shownT = Math.floor(g.time); $('lblTime').textContent = fmtTime(g.time); }
      }
      this.amb.setCalm(this.mode === 'playing' && performance.now() - (this._lastInput || 0) < 2500);
      this.amb.update(dt); this.amb.draw(); this.fx.update(dt); this.fx.draw();
      requestAnimationFrame(this.loop);
    },
    setBot(on, skill) { this.botOn = !!on; this.bot = on ? new SDK.Bot({ skill: skill == null ? 0.8 : skill, seed: 11 }) : null; this.botWait = 0.5; },
    setBotIdle() { this.botWait = 0.5; },
    botStep(dt) {
      const g = this.g; this.botWait -= dt; if (this.botWait > 0 || g.done) return;
      const m = this.bot.next({ bw: g.bw, bh: g.bh, grid: g.grid, notes: g.notes, solution: g.solution });
      if (!m) { this.botWait = 1; return; }
      this.sel = m.idx;
      if (m.action === 'place') { if (g.grid[m.idx] === m.digit) this.render(); else this.place(m.idx, m.digit); }
      else if (m.action === 'note') this.toggleNote(m.idx, m.digit);
      else if (m.action === 'erase') this.erase(m.idx);
      this.botWait = Math.max(0.02, m.delay || 0.5);
    },

    // ---------------- layout ----------------
    resize() {
      const vw = window.innerWidth, vh = (window.visualViewport ? window.visualViewport.height : window.innerHeight);
      const land = vw > vh * 1.05;
      document.body.classList.toggle('land', land); document.body.classList.toggle('port', !land);
      this.amb.resize(vw, vh, Math.min(2, window.devicePixelRatio || 1)); if (this.fx) this.fx.resize(vw, vh, Math.min(2, window.devicePixelRatio || 1));
      if (!this.g || !this.board.n) return;
      const pr = $('safeProbe'), cs = getComputedStyle(pr);
      const ins = { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
      const top = (vh < 431 ? 40 : 48) + 10 + ins.t + 8, padX = ins.l + ins.r + 20, padY = top + ins.b + 8;
      const toolsH = vh < 431 ? 48 : 56;
      const n = this.g.n;
      if (land) {
        const sideW = Math.min(360, Math.max(220, vw * 0.3));
        const gap = Math.max(14, Math.min(40, vw * 0.025));   // matches the CSS column-gap (3 gaps in the 4-column grid)
        const side = this.board.layout(vw - padX - sideW - 3 * gap, vh - padY, this.zoom);
        this.board.layoutPad(true, sideW, vh - padY - toolsH * (sideW < 300 ? 2 : 1) - 24);
        $('side').style.width = sideW + 'px';
        $('tools').style.maxWidth = sideW + 'px';
        this._boardSide = side;
      } else {
        $('side').style.width = '';
        const padRows = n <= 9 ? 1 : 2, padH = Math.min(64, Math.max(44, vh * 0.07)) * padRows + 6 * (padRows - 1);
        const side = this.board.layout(vw - padX, vh - padY - toolsH - padH - 24, this.zoom);
        this.board.layoutPad(false, Math.min(vw - padX, 640), padH);
        $('tools').style.maxWidth = Math.min(vw - padX, 640) + 'px';
        this._boardSide = side;
      }
      $('btnZoom').classList.toggle('hidden', !(this.board.cellPx < 26 || this.zoom));
      if (this.zoom) this.scrollToSel();
    },
    toggleZoom() {
      this.zoom = !this.zoom; $('boardWrap').classList.toggle('zoomed', this.zoom);
      $('btnZoom').setAttribute('aria-pressed', String(this.zoom)); this.resize();
    },
    scrollToSel() { const c = this.board.cells[this.sel]; if (c && c.scrollIntoView) c.scrollIntoView({ block: 'center', inline: 'center' }); },

    // ---------------- UI wiring ----------------
    tap(el, fn) {
      if (!el) return;
      // act on click (keyboard and mouse) and on touch pointerup, never twice
      let last = -Infinity;
      el.addEventListener('pointerup', e => { if (e.pointerType === 'mouse') return; last = performance.now(); e.preventDefault(); SDK.Audio.unlock(); fn(e); });
      el.addEventListener('click', e => { if (performance.now() - last < 700) return; SDK.Audio.unlock(); fn(e); });
    },
    bindUI() {
      const T = (id, fn) => this.tap($(id), () => { this._lastInput = performance.now(); fn(); });
      T('btnPlay', () => { SDK.Audio.play('click'); this.openNew(); });
      T('btnContinue', () => this.resumeSaved());
      T('btnHow', () => this.openOverlay('scrHow'));
      T('btnSettings', () => this.openOverlay('scrSettings'));
      T('btnCustomize', () => this.openOverlay('scrCustom'));
      T('btnStart', () => { SDK.Audio.unlock(); this.newGame({ bw: this.nw.bw, bh: this.nw.bh, diff: this.nw.diff }); });
      for (const id of ['stepW', 'stepH']) for (const b of $(id).querySelectorAll('.st-btn')) this.tap(b, () => {
        if (b.disabled) return; const d = +b.dataset.d;
        if (id === 'stepW') this.nw.bw += d; else this.nw.bh += d;
        if (!SU().isAllowed(this.nw.bw, this.nw.bh)) { if (id === 'stepW') this.nw.bw -= d; else this.nw.bh -= d; }
        SDK.Audio.play('click'); this.syncNew();
      });
      for (const b of $('segDiff').children) this.tap(b, () => { this.nw.diff = b.dataset.v; SDK.Audio.play('click'); this.syncNew(); });
      for (const b of document.querySelectorAll('.btn-back')) this.tap(b, () => {
        SDK.Audio.play('click');
        if (b.closest('#scrNew')) { this.goTitle(); return; }
        this.closeOverlay();
      });
      T('btnMenu', () => this.pause());
      T('btnSound', () => { this.muted = !this.muted; this.audioApply(); });
      T('btnResume', () => this.resume());
      T('btnRestart', () => this.restartPuzzle());
      T('btnPauseNew', () => { this.saveNow(); this.openNew(); });
      T('btnPauseSettings', () => this.openOverlay('scrSettings'));
      T('btnPauseMenu', () => this.goTitle());
      T('btnAgain', () => this.again());
      T('btnOverMenu', () => this.goTitle());
      T('btnRetry', () => this.restartPuzzle());
      T('btnFailNew', () => { const g = this.g; this.newGame({ bw: g.bw, bh: g.bh, diff: g.diff }); });
      T('btnFailMenu', () => { this.g = null; S().del('current'); this.goTitle(); });
      T('btnQuit', () => { if (window.ffQuit) window.ffQuit(); });
      // tools
      T('btnUndo', () => this.undo()); T('btnRedo', () => this.redo());
      T('btnErase', () => this.erase(this.sel)); T('btnNotes', () => this.setNotes());
      T('btnHint', () => this.hint()); T('btnZoom', () => this.toggleZoom());
      // settings
      const chk = (id, key, after) => $(id).addEventListener('change', e => { this.settings[key] = e.target.checked; this.saveSettings(); if (after) after(); });
      chk('setSfx', 'sfx', () => this.audioApply());
      chk('setMusic', 'music', () => this.audioApply());
      chk('setAutoNotes', 'autoNotes');
      chk('setSame', 'same', () => this.render());
      chk('setTimer', 'timer', () => this.updateTools());
      $('setFull').addEventListener('change', e => this.fullscreen(e.target.checked));
      const seg = (id, key, after) => { for (const b of $(id).children) this.tap(b, () => { this.settings[key] = b.dataset.v; this.saveSettings(); this.syncSettingsUI(); SDK.Audio.play('click'); if (after) after(); }); };
      seg('setMistakes', 'mistakes', () => this.render());
      seg('setDigits', 'digits', () => this.render());
      seg('setTheme', 'theme', () => this.applyTheme(false));
      T('btnResetBest', () => {
        for (const k of Object.keys(S().cache || {})) if (k.startsWith('best_')) S().del ? S().del(k) : S().set(k, '');
        S().set('stats', '{}'); this.toast('Best times reset'); this.refreshTitle();
      });
      // pictures
      T('btnResetAll', () => { for (const k of ['paper', 'sea', 'forest', 'night']) this.setPicture(k, null); this.buildSlots(); });
      $('filePick').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f && this._pickFor) this.readPicture(this._pickFor, f); });
      // stop ghost clicks / double-tap zoom on the play area
      $('play').addEventListener('dblclick', e => e.preventDefault());
      document.addEventListener('pointerdown', () => { this._lastInput = performance.now(); SDK.Audio.unlock(); }, { passive: true });
    },
    syncSettingsUI() {
      const s = this.settings;
      $('setSfx').checked = s.sfx; $('setMusic').checked = s.music; $('setAutoNotes').checked = s.autoNotes;
      $('setSame').checked = s.same; $('setTimer').checked = s.timer;
      $('setFull').checked = !!(document.fullscreenElement || this._nativeFull);
      for (const [id, key] of [['setMistakes', 'mistakes'], ['setDigits', 'digits'], ['setTheme', 'theme']])
        for (const b of $(id).children) b.classList.toggle('on', b.dataset.v === s[key]);
      $('rowFull').classList.toggle('hidden', !(document.fullscreenEnabled || window.ffFullscreen));
    },
    fullscreen(on) {
      if (window.ffFullscreen) { window.ffFullscreen(on); this._nativeFull = on; return; }
      try { if (on && !document.fullscreenElement) document.documentElement.requestFullscreen(); else if (!on && document.fullscreenElement) document.exitFullscreen(); } catch (e) { /* not allowed */ }
    },
    bindKeys() {
      window.addEventListener('keydown', e => {
        const k = e.key, ctrl = e.ctrlKey || e.metaKey;
        this._lastInput = performance.now();
        if (ctrl && ['+', '-', '=', '0', 'r', 'R'].includes(k)) { e.preventDefault(); return; }
        if (k === 'F5') { e.preventDefault(); return; }
        if (k === 'F11') { e.preventDefault(); this.fullscreen(!(document.fullscreenElement || this._nativeFull)); return; }
        if ((k === 'm' || k === 'M') && !ctrl) { this.muted = !this.muted; this.audioApply(); return; }
        if (this.mode === 'over' && (k === 'Enter' || k === ' ')) { e.preventDefault(); this.again(); return; }
        if (this.mode === 'paused' && (k === 'Escape' || k === 'p' || k === 'P')) { e.preventDefault(); this.resume(); return; }
        if (this.mode !== 'playing') { if (k === 'Escape' && this.overlayFrom != null) this.closeOverlay(); return; }
        const g = this.g;
        if (k === 'Escape' || k === 'p' || k === 'P') { e.preventDefault(); this.pause(); return; }
        const mv = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], w: [-1, 0], s: [1, 0], a: [0, -1], d: [0, 1] }[k];
        if (mv) {
          // in grids above 9, letters A/D are digits 10/13: WASD only moves when letters are not digits there
          if (!(g.n > 9 && (k === 'a' || k === 'd'))) { e.preventDefault(); this.moveSel(mv[0], mv[1]); return; }
        }
        if (ctrl && (k === 'z' || k === 'Z')) { e.preventDefault(); if (e.shiftKey) this.redo(); else this.undo(); return; }
        if (ctrl && (k === 'y' || k === 'Y')) { e.preventDefault(); this.redo(); return; }
        if (k === 'Backspace' || k === 'Delete' || k === '0') { e.preventDefault(); this.erase(this.sel); return; }
        let d = 0;
        const code = /^(Digit|Numpad)([1-9])$/.exec(e.code || '');
        if (/^[1-9]$/.test(k)) d = +k; else if (code && !ctrl) d = +code[2];   // Shift+5 gives key '%': read the key code
        else if (/^[a-gA-G]$/.test(k) && g.n > 9) d = 10 + k.toUpperCase().charCodeAt(0) - 65;
        if (d && d <= g.n) { e.preventDefault(); this.digit(d, { longPress: e.shiftKey }); return; }
        if (k === 'n' || k === 'N') { this.setNotes(); return; }
        if (k === 'z' || k === 'Z') { this.undo(); return; }
        if (k === 'y' || k === 'Y') { this.redo(); return; }
        if (k === 'h' || k === 'H') { this.hint(); return; }
      });
    },
    bindPlatform() {
      let rt; const re = () => { clearTimeout(rt); rt = setTimeout(() => this.resize(), 80); };
      window.addEventListener('resize', re); window.addEventListener('orientationchange', re);
      if (window.visualViewport) window.visualViewport.addEventListener('resize', re);
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) { this.pause(true); this.saveNow(); SDK.Audio.suspend(); }
        else { SDK.Audio.resume(); if (this.mode === 'paused' && $('scrPause').classList.contains('hidden') && this.overlayFrom == null) { const g = this.g; $('pauseInfo').textContent = `${g.n}×${g.n} · ${LEVEL_NAME[g.diff]} · ${fmtTime(g.time)}`; this.show('scrPause'); } }
      });
      window.addEventListener('blur', () => { if (this.mode === 'playing' && !this.botOn) this.pause(); });
      window.addEventListener('pagehide', () => this.saveNow());
      // kid-proofing / iOS: no pinch zoom, no double-tap zoom, no rubber-band scroll outside panels
      document.addEventListener('gesturestart', e => e.preventDefault());
      document.addEventListener('touchmove', e => { if (!e.target.closest('.panel, #boardWrap.zoomed, .screen')) e.preventDefault(); }, { passive: false });
      document.addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
      $('btnQuit').classList.toggle('hidden', !window.ffQuit);
    },

    // ---------------- pictures ----------------
    loadCustomPictures() {
      for (const k of ['paper', 'sea', 'forest', 'night']) {
        const d = S().get('img_' + k);
        if (d) { const im = new Image(); im.onload = () => this.amb.setCustom(k, im); im.src = d; }
      }
    },
    buildSlots() {
      const grid = $('slotGrid'); grid.innerHTML = '';
      for (const k of ['paper', 'sea', 'forest', 'night']) {
        const custom = S().get('img_' + k);
        const el = document.createElement('div'); el.className = 'slot';
        el.innerHTML = `<h3>${THEME_NAME[k]}</h3><div class="prev" role="button" tabindex="0" aria-label="Choose a picture for ${THEME_NAME[k]}"></div>` +
          `<div class="tag ${custom ? 'custom' : ''}">${custom ? 'Your picture' : 'Default'}</div>` +
          `<div class="acts"><button class="btn btn-plain btn-tiny pick" type="button">Choose…</button>${custom ? '<button class="btn btn-plain btn-tiny reset" type="button">Reset</button>' : ''}</div>`;
        el.querySelector('.prev').style.backgroundImage = `url("${custom || 'assets/default/themes/' + k + '.svg'}")`;
        const pick = () => { this._pickFor = k; $('filePick').click(); };
        el.querySelector('.pick').addEventListener('click', pick);
        el.querySelector('.prev').addEventListener('click', pick);
        const rs = el.querySelector('.reset'); if (rs) rs.addEventListener('click', () => { this.setPicture(k, null); this.buildSlots(); });
        el.addEventListener('dragover', e => { e.preventDefault(); el.classList.add('drag'); });
        el.addEventListener('dragleave', () => el.classList.remove('drag'));
        el.addEventListener('drop', e => { e.preventDefault(); el.classList.remove('drag'); const f = e.dataTransfer.files && e.dataTransfer.files[0]; if (f) this.readPicture(k, f); });
        grid.appendChild(el);
      }
    },
    readPicture(k, file) {
      if (!/^image\//.test(file.type || '')) { this.toast('That file is not a picture'); return; }
      const url = URL.createObjectURL(file), im = new Image();
      im.onload = () => {
        URL.revokeObjectURL(url);
        const sc = Math.min(1, 1600 / im.naturalWidth, 1000 / im.naturalHeight);
        const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.naturalWidth * sc)); c.height = Math.max(1, Math.round(im.naturalHeight * sc));
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        const data = c.toDataURL('image/jpeg', 0.85);
        this.setPicture(k, data).then(ok => { if (!ok) this.toast('Could not save the picture (storage full?)'); this.buildSlots(); });
      };
      im.onerror = () => { URL.revokeObjectURL(url); this.toast('Could not read that picture'); };
      im.src = url;
    },
    async setPicture(k, data) {
      if (!data) { await (S().del ? S().del('img_' + k) : S().set('img_' + k, '')); this.amb.setCustom(k, null); return true; }
      const ok = await S().set('img_' + k, data);
      if (ok === false) return false;
      const im = new Image(); im.onload = () => this.amb.setCustom(k, im); im.src = data;
      return true;
    },

    /* shared daily-game hooks (shared/daily-mobile/test_extras.js): start a game, and finish it (solved) */
    startGame() { return this.newGame({ bw: this.settings.bw, bh: this.settings.bh, diff: this.settings.diff, seed: this.flags.seed != null ? this.flags.seed : undefined, fromUrl: true }); },
    async gameOver() {
      if (!this.g || this.g.done || this.mode !== 'playing') await this.startGame();
      SDK.debug.solveAll();
    },

    toast(msg) {
      const t = $('toast'); t.textContent = msg; t.classList.remove('hidden');
      clearTimeout(this._toastT); this._toastT = setTimeout(() => t.classList.add('hidden'), 2400);
    }
  };
  SDK.Game = Game;
  SDK.UI = { toast: m => Game.toast(m) };

  // ---------------- test hooks (DESIGN §9) ----------------
  SDK.debug = {
    get game() { return Game.g; }, get mode() { return Game.mode; }, get stats() { return Game.stats; },
    getState() {
      const g = Game.g; if (!g) return { mode: Game.mode };
      return { mode: Game.mode, bw: g.bw, bh: g.bh, n: g.n, diff: g.diff, seed: g.seed, grid: g.grid.slice(), solution: g.solution.slice(), puzzle: g.puzzle.slice(),
        notes: g.notes.slice(), sel: Game.sel, time: g.time, hints: g.hints, mistakes: g.mistakes, done: g.done, undo: g.undo.length, redo: g.redo.length,
        empty: g.grid.filter(v => !v).length, notesMode: Game.notesMode, theme: document.body.dataset.theme, grade: g.grade };
    },
    newGame(o) { o = o || {}; return Game.newGame({ bw: o.bw || 3, bh: o.bh || 3, diff: o.diff || 'easy', seed: o.seed }); },
    place(i, d) { Game.sel = i; return Game.place(i, d); },
    solveOne() { const g = Game.g; if (!g) return false; const i = g.grid.findIndex((v, j) => v !== g.solution[j]); if (i < 0) return false; Game.sel = i; if (g.grid[i]) g.grid[i] = 0; return Game.place(i, g.solution[i]); },
    solveAll(leave) { const g = Game.g; if (!g) return; const todo = g.grid.map((v, j) => j).filter(j => g.grid[j] !== g.solution[j]); for (const j of todo.slice(0, Math.max(0, todo.length - (leave || 0)))) { g.grid[j] = g.solution[j]; g.notes[j] = 0; } g.wrong = []; if (leave) Game.render(); else Game.afterMove(todo[todo.length - 1] || 0); },
    setBot(on, skill) { Game.setBot(on, skill); }, setSpeed(n) { Game.speed = Math.max(0.1, +n || 1); }, setAutoRestart(on) { Game.autoRestart = !!on; }
  };

  window.addEventListener('DOMContentLoaded', () => { Game.init().catch(e => { console.error(e); Game.stats.errors.push(String(e && e.stack || e)); }); });
})(window.SDK = window.SDK || {});
