/* PB.Audio — every sound is synthesized with WebAudio (no audio files, nothing to license).
 * A factory-band backing track is scheduled from the WORLD's beat grid (syncTo), so the music, the leaves and the judging
 * share one clock. When the context runs, main.js uses A.clock() (the audio clock) as the master clock.
 * Every catch plays its leaf's pitch on a marimba voice over a springy pad "boing" (deeper as Pim grows), so the
 * player "plays" the melody. */
(function (PB) {
  'use strict';
  const NOTE = n => 440 * Math.pow(2, (n - 69) / 12); // MIDI → Hz

  // per time of day: key root (MIDI), 1-bar chord progression (semitones), a pentatonic melody scale, instrument colours
  const LEVEL_MUSIC = [
    // Dawn Shift: sleepy F major, music-box bells + a soft clank tick
    { root: 65, prog: [[0, 4, 7], [5, 9, 12], [-3, 0, 4], [7, 11, 14]], lead: 'sine', pad: 'sine', drums: 'soft', hat: 0.02, bell: true, clank: true },
    // Noon Shift: bouncy D major, full kit + marimba chord stabs + tick-tock woodblock
    { root: 62, prog: [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]], lead: 'triangle', pad: 'triangle', drums: 'full', hat: 0.03, bell: false, clank: true },
    // Sunset Shift: warm G major, brushed drums + mellow chords and a shaker
    { root: 67, prog: [[0, 4, 7], [-5, -1, 2], [-3, 0, 4], [5, 9, 12]], lead: 'sine', pad: 'triangle', drums: 'brush', hat: 0.02, bell: false },
    // Night Shift: soft E-flat shuffle, night bells over a low machine hum
    { root: 63, prog: [[0, 4, 7], [-2, 2, 5], [5, 9, 12], [0, 4, 7]], lead: 'triangle', pad: 'sine', drums: 'shuffle', hat: 0.024, bell: true, hum: true }
  ];
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];   // leaf pitch 0..7 → major pentatonic over ~1.5 octaves (always sounds nice)

  const A = {
    ctx: null, master: null, sfx: null, music: null, noiseBuf: null,
    sfxOn: true, musicOn: true, muted: false,
    tod: 0, lap: 0, _musicPlaying: false, _next: null, _lastSong: 0,

    ensure() {
      if (this.ctx) return true;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try {
        this.ctx = new AC();
      } catch (e) { return false; }
      const c = this.ctx;
      this.master = c.createGain(); this.master.gain.value = 1;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 4;
      // phones are quiet: compressor (−18 dB, knee 12, 4:1) then a make-up gain = the player's volume × 1.7
      comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.18;
      this.user = c.createGain(); this.user.gain.value = (this.volume == null ? 1 : this.volume) * 1.7;
      this.master.connect(comp); comp.connect(this.user); this.user.connect(c.destination);
      this.sfx = c.createGain(); this.sfx.gain.value = 0.8; this.sfx.connect(this.master);
      this.music = c.createGain(); this.music.gain.value = 0.0; this.music.connect(this.master);
      // white noise buffer for whooshes / munches
      const len = c.sampleRate;
      this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.applyMute();
      return true;
    },
    /* Call inside a user gesture. iOS Safari only starts audio from a gesture: resume the context AND start one
     * silent sample in the same touchend/click (also wakes it after an interruption, e.g. a phone call). */
    /* the player's volume 0..1 (Settings slider), applied after the compressor */
    setVolume(v) {
      this.volume = Math.max(0, Math.min(1, +v || 0));
      if (this.user && this.ctx) this.user.gain.setTargetAtTime(this.volume * 1.7, this.ctx.currentTime, 0.03);
    },
    /* iOS Safari: Web Audio defaults to the quiet 'ambient' channel that the side switch silences; ask for 'playback'
     * (Safari 16.4+) and play a silent buffer inside the gesture so the output really wakes up. */
    _iosKick() {
      try { if (navigator.audioSession && navigator.audioSession.type !== 'playback' && navigator.audioSession.type !== 'play-and-record') navigator.audioSession.type = 'playback'; } catch (e) { /* older Safari */ }
      if (!this.ensure()) return;
      if (this.ctx.state !== 'running' && !this._hidden) this.ctx.resume().catch(() => {});
      if (!this._kicked) { try { const b = this.ctx.createBuffer(1, 1, 22050), s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.ctx.destination); s.start(0); this._kicked = true; } catch (e) { /* ignore */ } }
    },
    unlock() {
      this._iosKick();
      if (!this.ensure()) return;
      const c = this.ctx;
      if (c.state !== 'running' && !this._hidden) c.resume().catch(() => {});
      if (!this._silentDone || c.state !== 'running') {
        try { const b = c.createBuffer(1, 1, 22050), s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(0); this._silentDone = true; } catch (e) {}
      }
    },
    /* Page hidden (home button, app switch, lock): stop the audio clock so nothing plays in the background. */
    suspend() { this._hidden = true; if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); },
    resume() { this._hidden = false; if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); },
    applyMute() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.master.gain.setTargetAtTime(this.muted ? 0 : 1, t, 0.03);
      this.sfx.gain.setTargetAtTime(this.sfxOn ? 0.8 : 0, t, 0.03);
      this.music.gain.setTargetAtTime(this.musicOn && this._musicPlaying ? 0.34 : 0, t, 0.15);
    },
    setOptions({ sfx, music, muted }) {
      if (sfx !== undefined) this.sfxOn = sfx;
      if (music !== undefined) this.musicOn = music;
      if (muted !== undefined) this.muted = muted;
      this.applyMute();
    },

    // ---------- primitives ----------
    tone(freq, dur, { type = 'sine', vol = 0.3, at = 0, slideTo = null, attack = 0.005, dest = null, detune = 0 } = {}) {
      const c = this.ctx; if (!c) return;
      const t = c.currentTime + at;
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t); o.detune.value = detune;
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(dest || this.sfx);
      o.start(t); o.stop(t + dur + 0.05);
    },
    noise(dur, { vol = 0.2, at = 0, type = 'bandpass', f0 = 1200, f1 = null, q = 1.2 } = {}) {
      const c = this.ctx; if (!c) return;
      const t = c.currentTime + at;
      const s = c.createBufferSource(); s.buffer = this.noiseBuf;
      const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
      f.frequency.setValueAtTime(f0, t);
      if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(this.sfx);
      s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
    },

    // ---------- sound effects ----------
    play(name, opt = {}) {
      if (!this.ctx || this.muted || !this.sfxOn) return;
      const r = 1 + (Math.random() - 0.5) * 0.06;
      const m = LEVEL_MUSIC[this.tod];
      switch (name) {
        case 'hit': {            // the leaf's melody note on a marimba (sine + 4th-partial knock), over the pad's springy "boing"
          const n = m.root + 12 + SCALE[(opt.pitch || 0) % SCALE.length];
          this.tone(NOTE(n), 0.26, { type: 'sine', vol: opt.judge === 'perfect' ? 0.22 : 0.17 });
          this.tone(NOTE(n) * 3.99, 0.05, { type: 'sine', vol: opt.judge === 'perfect' ? 0.05 : 0.03, at: 0.002 });
          { // "boing": a quick upward bend then a sag; left pad highest; bigger Pim = deeper (one size ≈ 3 semitones)
            const f0 = [250, 210, 175][opt.lane || 0] * r * Math.pow(2, -((opt.size || 1) - 1) * 0.25);
            this.tone(f0, 0.07, { type: 'sine', vol: 0.16, slideTo: f0 * 1.5 });
            this.tone(f0 * 1.5, 0.16, { type: 'sine', vol: 0.12, slideTo: f0 * 0.7, at: 0.06 });
          }
          this.noise(0.025, { vol: 0.03, f0: 2200, q: 1.2 });                                                         // flipper slap
          if (opt.gold) [4, 7, 12].forEach((d, i) => this.tone(NOTE(n + d), 0.24, { type: 'sine', vol: 0.07, at: 0.06 + i * 0.045 }));
          break;
        }
        case 'miss':             // soft muted "bonk", never harsh
          this.tone(220 * r, 0.16, { type: 'sine', vol: 0.12, slideTo: 150 });
          this.noise(0.06, { vol: 0.03, type: 'lowpass', f0: 500, q: 0.6 });
          break;
        case 'empty': this.tone(700 * r, 0.04, { type: 'sine', vol: 0.025 }); break;
        case 'puff':             // Bolt's press puffs a leaf out: a soft airy "pff" (quiet; the beat is in the band already)
          this.noise(0.09, { vol: 0.03, type: 'lowpass', f0: 1400, f1: 500, q: 0.7 });
          this.tone(520 * r, 0.05, { type: 'sine', vol: 0.02, slideTo: 400 * r });
          break;
        case 'grow':             // Pim grows: a rising "bloop-bloop", one step higher per size
          [0, 4, 7, 12].forEach((d, i) => this.tone(NOTE(m.root + 7 + d + 2 * (opt.size || 2)), 0.12, { type: 'sine', vol: 0.09, at: i * 0.06, slideTo: NOTE(m.root + 9 + d + 2 * (opt.size || 2)) }));
          break;
        case 'shrink': this.tone(NOTE(m.root + 12), 0.2, { type: 'sine', vol: 0.07, slideTo: NOTE(m.root + 5) }); break;
        case 'combobreak': this.tone(NOTE(m.root + 7), 0.22, { type: 'triangle', vol: 0.06, slideTo: NOTE(m.root) }); break;
        case 'groovelow': [0, 1].forEach(i => this.tone(NOTE(81), 0.08, { type: 'sine', vol: 0.05, at: i * 0.14 })); break;
        case 'songdone': [0, 4, 7, 12, 16, 19, 24].forEach((d, i) => this.tone(NOTE(m.root + d), 0.3, { type: 'triangle', vol: 0.12, at: i * 0.06 })); break;
        case 'cleared': [0, 4, 7, 12].forEach((n, i) => this.tone(NOTE(m.root + 12 + n), 0.6, { type: 'sine', vol: 0.09, at: 0.5 + i * 0.1 })); break;
        case 'level': [0, 7, 12].forEach((n, i) => this.tone(NOTE(m.root + 12 + n), 0.7, { type: 'sine', vol: 0.06, at: i * 0.12 })); break;
        case 'dead':             // the factory winds down for a nap: a gentle descending yawn
          this.tone(440, 0.6, { type: 'triangle', vol: 0.15, slideTo: 130 });
          [67, 64, 60].forEach((n, i) => this.tone(NOTE(n), 0.3, { type: 'triangle', vol: 0.1, at: 0.65 + i * 0.18 }));
          break;
        case 'start': this.tone(NOTE(72), 0.12, { type: 'triangle', vol: 0.12 }); this.tone(NOTE(79), 0.2, { type: 'triangle', vol: 0.12, at: 0.08 }); break;
        case 'best': [0, 4, 7, 12].forEach((n, i) => this.tone(NOTE(76 + n), 0.35, { type: 'square', vol: 0.05, at: 0.6 + i * 0.1 })); break;
        case 'click': this.tone(900, 0.05, { type: 'sine', vol: 0.08, slideTo: 1300 }); break;
      }
    },

    // ---------- clock ----------
    /* Audio clock in seconds while the context is running (the master clock for main.js), else null. */
    clock() { const c = this.ctx; return c && c.state === 'running' && !this._hidden ? c.currentTime : null; },

    // ---------- music: a little factory band locked to the world's beat grid ----------
    setLevel(tod, lap) { this.tod = ((tod % 4) + 4) % 4; this.lap = lap || 0; },
    setSeason(i) { this.setLevel(i, this.lap); },   // alias
    startMusic() { if (!this.ensure()) return; this._musicPlaying = true; this._next = null; this.applyMute(); },
    stopMusic() { this._musicPlaying = false; this._next = null; this.applyMute(); },
    /* Called every frame with the world. Schedules every eighth-note step whose song time falls within the next 0.15 s.
     * The count-in clicks are scheduled even when music is off (they are part of the gameplay), the band only with music on.
     * rate = game speed (music only plays at 1×). */
    syncTo(w, rate) {
      const c = this.ctx; if (!c || c.state !== 'running' || this.muted || !w || !w.beatLen) { this._next = null; return; }
      if (rate !== 1 || (w.state !== 'ready' && w.state !== 'playing')) { this._next = null; return; }
      const half = w.beatLen / 2, now = w.songTime;
      if (this._lastSong != null && now < this._lastSong - 0.5) this._next = null;   // new level / restart: song time jumped back
      this._lastSong = now;
      if (this._next == null) this._next = Math.ceil((now + 0.02) / half);       // first step strictly in the future
      const horizon = now + 0.15;
      let guard = 0;
      while (this._next * half <= horizon && guard++ < 16) {
        const st = this._next, t = st * half, at = Math.max(0, t - now);
        if (t < (w.songLen || 1e9) + w.beatLen * 0.5) this._step(st, at, w);
        this._next++;
      }
    },
    _step(st, at, w) {
      const m = LEVEL_MUSIC[this.tod], half = w.beatLen / 2;
      if (st < 0) {                // count-in: a clank click on each beat (higher on the first)
        if (st % 2 === 0 && this.sfxOn) { const hi = st === -8; this.tone(hi ? 1500 : 1100, 0.05, { type: 'sine', vol: 0.12, at }); this.noise(0.03, { vol: 0.05, f0: hi ? 3000 : 2400, q: 3, at }); }
        return;
      }
      if (st === 0 && this.sfxOn) [0, 7, 12].forEach((d, i) => this.tone(NOTE(m.root + 12 + d), 0.4, { type: 'sine', vol: 0.06, at: at + i * 0.03 }));   // "go" chime
      if (!this.musicOn || !this._musicPlaying) return;
      const step = ((st % 8) + 8) % 8, bar = Math.floor(st / 8), chord = m.prog[((bar % 4) + 4) % 4];
      const D = this.music, o = (type, vol, extra) => Object.assign({ type, vol, at, dest: D, attack: 0.008 }, extra || {});
      const shuffleAt = m.drums === 'shuffle' && step % 2 === 1 ? half * 0.16 : 0;
      // drums
      const kick = () => { this.tone(120, 0.18, o('sine', 0.55, { slideTo: 45 })); };
      const snare = v => this._noiseTo(0.12, { vol: v, f0: 1800, q: 0.7, at });
      const hat = v => this._noiseTo(0.035, { vol: v, type: 'highpass', f0: 6500, q: 0.7, at: at + shuffleAt });
      if (m.drums === 'full') { if (step === 0 || step === 4 || step === 5) kick(); if (step === 2 || step === 6) snare(0.18); hat(m.hat * (step % 2 ? 0.7 : 1)); }
      else if (m.drums === 'shuffle') { if (step === 0 || step === 4) kick(); if (step === 2 || step === 6) snare(0.14); hat(m.hat); }
      else if (m.drums === 'soft') { if (step === 0) kick(); if (step === 4) this.tone(900, 0.04, o('sine', 0.05)); if (step % 2 === 0) hat(m.hat); }
      else { if (step === 0) kick(); if (step === 4) this._noiseTo(0.2, { vol: 0.05, f0: 2500, q: 0.4, at }); if (step % 2 === 1) hat(m.hat); }
      // bass: root on 1, fifth on 3, a pickup on the last eighth
      if (step === 0) this.tone(NOTE(m.root - 24 + chord[0]), half * 3, o('triangle', 0.3));
      if (step === 4) this.tone(NOTE(m.root - 24 + chord[0] + 7), half * 2.5, o('triangle', 0.24));
      if (step === 7 && m.drums !== 'brush') this.tone(NOTE(m.root - 24 + chord[0] + 5), half * 0.9, o('triangle', 0.18));
      // chord pad: bar start, held for the bar
      if (step === 0) chord.forEach(n => this.tone(NOTE(m.root + n), half * 7.5, o(m.pad, 0.045, { attack: 0.12 })));
      // factory "clank" tick-tock on beat 2-and / 4 (a metallic ping: two inharmonic sines)
      if (m.clank && (step === 3 || step === 6)) { const f = step === 3 ? 1320 : 990; this.tone(f, 0.06, o('sine', 0.05)); this.tone(f * 2.76, 0.04, o('sine', 0.02)); }
      // night: a low soft machine hum on each bar
      if (m.hum && step === 0) this.tone(NOTE(m.root - 36), half * 7.8, o('sine', 0.08, { attack: 0.3 }));
      // off-beat marimba chord stabs or a music-box bell arpeggio
      if (!m.bell && (step === 3 || step === 7)) chord.forEach(n => this.tone(NOTE(m.root + 12 + n), half * 0.5, o('triangle', 0.02)));
      if (m.bell && step % 2 === 1) this.tone(NOTE(m.root + 24 + chord[(step >> 1) % 3]), half * 1.6, o('sine', 0.025));
    },
    _noiseTo(dur, opt) { const sfx = this.sfx; this.sfx = this.music; this.noise(dur, opt); this.sfx = sfx; }
  };
  PB.Audio = A;
})(window.PB = window.PB || {});
