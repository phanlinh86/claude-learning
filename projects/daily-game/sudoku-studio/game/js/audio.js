/* SDK.Audio — every sound is synthesized with WebAudio (no files, nothing to license). DESIGN §7.
 * SFX: a soft wooden "tok" when a digit is placed (pitch by digit), pencil "scritch" for notes, eraser "fff", undo "whp",
 * a gentle "bonk" for a mistake, a 3-note chime when a row / column / box is complete, hint "ding", win arpeggio + bells.
 * Music: a very quiet generative piano + pad per theme (paper warm, sea airy, forest woody, night celesta), scheduled a
 * little ahead and crossfaded on theme change. Unlocks on the first gesture (iOS: 'playback' audio session). */
(function (SDK) {
  'use strict';
  const NOTE = n => 440 * Math.pow(2, (n - 69) / 12);
  const MAJ = [0, 2, 4, 7, 9, 12, 14, 16];
  const THEME_MUSIC = {
    paper:  { root: 60, prog: [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]], bpm: 66, lead: 'triangle' },
    sea:    { root: 62, prog: [[0, 4, 7], [5, 9, 12], [-3, 0, 4], [7, 11, 14]], bpm: 60, lead: 'sine', shimmer: true },
    forest: { root: 57, prog: [[0, 4, 7], [-5, -1, 2], [-3, 0, 4], [5, 9, 12]], bpm: 70, lead: 'triangle', wood: true },
    night:  { root: 64, prog: [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]], bpm: 56, lead: 'sine', bell: true }
  };

  const A = {
    ctx: null, master: null, sfx: null, music: null, noiseBuf: null,
    sfxOn: true, musicOn: true, muted: false, theme: 'paper', _musicPlaying: false,

    ensure() {
      if (this.ctx) return true;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try { this.ctx = new AC(); } catch (e) { return false; }
      const c = this.ctx;
      this.master = c.createGain(); this.master.gain.value = 1;
      // phones are quiet: compressor (−18 dB, knee 12, 4:1) then a make-up gain = the player's volume × 1.7
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.18;
      this.user = c.createGain(); this.user.gain.value = (this.volume == null ? 1 : this.volume) * 1.7;
      this.master.connect(comp); comp.connect(this.user); this.user.connect(c.destination);
      this.sfx = c.createGain(); this.sfx.gain.value = 0.8; this.sfx.connect(this.master);
      this.music = c.createGain(); this.music.gain.value = 0; this.music.connect(this.master);
      const len = c.sampleRate;
      this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.applyMute();
      return true;
    },
    /* the player's volume 0..1 (Settings slider), applied after the compressor */
    setVolume(v) {
      this.volume = Math.max(0, Math.min(1, +v || 0));
      if (this.user && this.ctx) this.user.gain.setTargetAtTime(this.volume * 1.7, this.ctx.currentTime, 0.03);
    },
    /* iOS Safari: ask for the 'playback' session (plays with the side switch on silent) and wake the output in a gesture */
    _iosKick() {
      try { if (navigator.audioSession && navigator.audioSession.type !== 'playback' && navigator.audioSession.type !== 'play-and-record') navigator.audioSession.type = 'playback'; } catch (e) { /* older Safari */ }
      if (!this.ensure()) return;
      if (this.ctx.state !== 'running' && !this._hidden) this.ctx.resume().catch(() => {});
      if (!this._kicked) { try { const b = this.ctx.createBuffer(1, 1, 22050), s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.ctx.destination); s.start(0); this._kicked = true; } catch (e) { /* ignore */ } }
    },
    unlock() {
      this._iosKick();
      if (!this.ensure()) return;
      if (this.ctx.state !== 'running' && !this._hidden) this.ctx.resume().catch(() => {});
    },
    suspend() { this._hidden = true; if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); },
    resume() { this._hidden = false; if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); },
    applyMute() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.master.gain.setTargetAtTime(this.muted ? 0 : 1, t, 0.03);
      this.sfx.gain.setTargetAtTime(this.sfxOn ? 0.8 : 0, t, 0.03);
      this.music.gain.setTargetAtTime(this.musicOn && this._musicPlaying ? 0.22 : 0, t, 0.3);
    },
    setOptions({ sfx, music, muted }) {
      if (sfx !== undefined) this.sfxOn = sfx;
      if (music !== undefined) this.musicOn = music;
      if (muted !== undefined) this.muted = muted;
      this.applyMute();
    },
    running() { return this.ctx && this.ctx.state === 'running'; },

    // ---------- primitives ----------
    tone(freq, dur, { type = 'sine', vol = 0.3, at = 0, slideTo = null, attack = 0.005, dest = null, when = null } = {}) {
      const c = this.ctx; if (!c) return;
      const t = when != null ? when : c.currentTime + at;
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(dest || this.sfx);
      o.start(t); o.stop(t + dur + 0.05);
    },
    noise(dur, { vol = 0.2, at = 0, freq = 1200, q = 1, type = 'bandpass', slideTo = null, dest = null, when = null } = {}) {
      const c = this.ctx; if (!c) return;
      const t = when != null ? when : c.currentTime + at;
      const s = c.createBufferSource(); s.buffer = this.noiseBuf;
      const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
      if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(dest || this.sfx);
      s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
    },
    /* a wooden block "tok": a short pitched body + a click */
    tok(n, vol = 1, at = 0) {
      const f = NOTE(n);
      this.tone(f, 0.16, { type: 'sine', vol: 0.16 * vol, at, attack: 0.002 });
      this.tone(f * 2.95, 0.05, { type: 'sine', vol: 0.04 * vol, at, attack: 0.001 });
      this.noise(0.025, { vol: 0.05 * vol, freq: 2400, q: 1.5, at });
    },

    play(name, o = {}) {
      if (!this.ctx || this.muted || !this.sfxOn || !this.running()) return;
      const T = (f, d, p) => this.tone(f, d, p);
      const m = THEME_MUSIC[this.theme] || THEME_MUSIC.paper;
      switch (name) {
        case 'click': T(880, 0.05, { type: 'triangle', vol: 0.1 }); break;
        case 'select': this.noise(0.02, { vol: 0.025, freq: 3200, q: 2 }); break;
        case 'place': { const n = o.n || 9, d = o.digit || 1; this.tok(m.root + 12 + MAJ[(d - 1) % 8] + 12 * Math.floor((d - 1) / 8) - (n > 9 ? 5 : 0)); break; }
        case 'note': this.noise(0.07, { vol: 0.05, freq: 5200, q: 3, slideTo: 3800 }); this.noise(0.05, { vol: 0.035, freq: 4400, q: 3, at: 0.05 }); break;
        case 'erase': this.noise(0.16, { vol: 0.06, freq: 1400, q: 0.7, slideTo: 700 }); break;
        case 'undo': T(520, 0.09, { type: 'sine', vol: 0.07, slideTo: 330 }); break;
        case 'redo': T(330, 0.09, { type: 'sine', vol: 0.07, slideTo: 520 }); break;
        case 'mistake': T(196, 0.18, { type: 'triangle', vol: 0.12, slideTo: 150 }); T(147, 0.22, { type: 'sine', vol: 0.08, at: 0.06 }); break;
        case 'unit': [0, 4, 7].forEach((s, i) => T(NOTE(m.root + 24 + s + (o.k || 0)), 0.45, { type: 'sine', vol: 0.07, at: i * 0.07 })); break;
        case 'hint': T(NOTE(m.root + 31), 0.5, { type: 'sine', vol: 0.09 }); T(NOTE(m.root + 36), 0.6, { type: 'sine', vol: 0.05, at: 0.08 }); break;
        case 'start': [0, 4, 7, 12].forEach((s, i) => this.tok(m.root + 12 + s, 0.8, i * 0.06)); break;
        case 'win': {
          [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => T(NOTE(m.root + 12 + s), 0.5, { type: 'triangle', vol: 0.1, at: i * 0.08 }));
          [24, 28, 31, 36].forEach((s, i) => T(NOTE(m.root + 12 + s), 1.2, { type: 'sine', vol: 0.05, at: 0.65 + i * 0.12 }));
          break;
        }
        case 'best': [0, 4, 7, 12, 16].forEach((s, i) => T(NOTE(m.root + 24 + s), 0.3, { type: 'triangle', vol: 0.08, at: 1.3 + i * 0.07 })); break;
        case 'fail': [7, 4, 0, -5].forEach((s, i) => T(NOTE(m.root + 12 + s), 0.35, { type: 'sine', vol: 0.1, at: i * 0.16 })); break;
      }
    },

    // ---------- music ----------
    setTheme(key) {
      if (!THEME_MUSIC[key] || key === this.theme) { this.theme = THEME_MUSIC[key] ? key : this.theme; return; }
      if (this.ctx && this._musicPlaying && this.musicOn) {   // crossfade: dip, switch, swell back
        const t = this.ctx.currentTime, gn = this.music.gain;
        gn.cancelScheduledValues(t); gn.setValueAtTime(gn.value, t); gn.linearRampToValueAtTime(0.01, t + 0.5); gn.linearRampToValueAtTime(0.22, t + 2);
      }
      this.theme = key;
    },
    startMusic() {
      if (!this.ensure()) return;
      this._musicPlaying = true; this.applyMute();
      if (this._timer) return;
      this._next = null; this._beat = 0;
      this._timer = setInterval(() => this._schedule(), 120);
    },
    stopMusic() {
      this._musicPlaying = false; this.applyMute();
      if (this._timer) { clearInterval(this._timer); this._timer = null; }
    },
    _schedule() {
      const c = this.ctx; if (!c || !this._musicPlaying || c.state !== 'running') { this._next = null; return; }
      const m = THEME_MUSIC[this.theme] || THEME_MUSIC.paper, spb = 60 / m.bpm;
      if (this._next == null || this._next < c.currentTime) this._next = c.currentTime + 0.1;
      while (this._next < c.currentTime + 0.6) {
        const t = this._next, b = this._beat, bar = Math.floor(b / 4), inBar = b % 4, chord = m.prog[bar % m.prog.length];
        if (inBar === 0) {
          chord.forEach(s => this.tone(NOTE(m.root - 12 + s), spb * 4.2, { type: 'sine', vol: 0.035, attack: 0.6, dest: this.music, when: t }));
          this.tone(NOTE(m.root - 24 + chord[0]), spb * 3, { type: 'sine', vol: 0.06, attack: 0.05, dest: this.music, when: t });
        }
        // sparse piano: a deterministic walk on the scale, about one note every other beat
        const h = Math.sin(b * 12.9898 + m.root * 78.233) * 43758.5453, r = h - Math.floor(h);
        if (r < 0.5 || inBar === 0) {
          const s = MAJ[Math.floor(r * 997) % MAJ.length];
          this.tone(NOTE(m.root + 12 + s), spb * 2.2, { type: m.lead, vol: 0.045, attack: 0.01, dest: this.music, when: t + (r < 0.2 ? spb / 2 : 0) });
        }
        if (m.bell && r > 0.86) this.tone(NOTE(m.root + 31), spb * 3, { type: 'sine', vol: 0.02, dest: this.music, when: t + spb / 2 });
        if (m.shimmer && b % 8 === 6) for (let i = 0; i < 3; i++) this.tone(NOTE(m.root + 36 + MAJ[i * 2]), 0.6, { type: 'sine', vol: 0.008, dest: this.music, when: t + i * 0.09 });
        if (m.wood && inBar === 2 && r > 0.4) this.noise(0.03, { vol: 0.012, freq: 1800, q: 4, dest: this.music, when: t });
        this._next += spb; this._beat++;
      }
    }
  };
  SDK.Audio = A;
})(window.SDK = window.SDK || {});
