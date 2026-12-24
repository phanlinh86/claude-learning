/* EAH.Audio — every sound is synthesized with WebAudio (no audio files, nothing to license).
 * SFX: a springy "bwip" per hop, a wing-flap whoosh for the double hop, a crunchy snow "tup" / icy "tink" on landings,
 * a seal-belly "boing", an icy sploosh; dusk / night / dawn chimes. Each caught note rings the next step of the planet's
 * tune (MELODY) on soft ice-chime bells (glowing night notes ring brighter, an octave up sparkle).
 * Music: a soft, slow snowy lullaby per planet (warm pad, music-box bells, a sleigh-bell shimmer, no drums).
 * Unlocks on the first gesture (iOS). */
(function (EAH) {
  'use strict';
  const NOTE = n => 440 * Math.pow(2, (n - 69) / 12);
  // per weather level: root (MIDI), bar chords (semitones), tempo (beats/min), beats per bar, lead wave, extras
  const ZONE_MUSIC = [
    { root: 67, prog: [[0, 4, 7], [5, 9, 12], [-3, 0, 4], [7, 11, 14]], bpm: 88, beats: 4, lead: 'sine', sleigh: true },                    // Snowball Moon: sunny, G
    { root: 65, prog: [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]], bpm: 84, beats: 4, lead: 'triangle', sleigh: true, whistle: true }, // Glacier Planet: wide, F
    { root: 69, prog: [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -1, 2]], bpm: 92, beats: 4, lead: 'sine', bounce: true, whistle: true },        // Aurora Planet: shimmery, A minor
    { root: 62, prog: [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]], bpm: 76, beats: 6, lead: 'sine', bell: true }                          // Starlight Planet: 6/8 lullaby, D
  ];
  // The planet tunes: each note Ember catches rings the next step (semitones above root + 12). Original tunes, 16 steps (= CONFIG.melodyLen).
  const MELODY = [
    [0, 2, 4, 7, 4, 2, 0, 7, 9, 7, 4, 2, 4, 0, 2, 0],
    [4, 7, 12, 11, 7, 4, 5, 9, 7, 4, 2, 4, 7, 9, 7, 12],
    [0, 3, 7, 10, 7, 3, 5, 8, 7, 3, 0, 3, 5, 3, -2, 0],
    [7, 4, 0, 4, 7, 12, 11, 9, 7, 9, 4, 5, 4, 2, 0, -5]
  ];
  const PENTA = [0, 2, 4, 7, 9, 12, 14, 16];

  const A = {
    ctx: null, master: null, sfx: null, music: null, noiseBuf: null,
    sfxOn: true, musicOn: true, muted: false, zone: 0, loop: 0, _musicPlaying: false,

    ensure() {
      if (this.ctx) return true;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try { this.ctx = new AC(); } catch (e) { return false; }
      const c = this.ctx;
      this.master = c.createGain(); this.master.gain.value = 1;
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
      // phones are quiet: compressor (−18 dB, knee 12, 4:1) then a make-up gain = the player's volume × 1.7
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
    suspend() { this._hidden = true; if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); },
    resume() { this._hidden = false; if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); },
    applyMute() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.master.gain.setTargetAtTime(this.muted ? 0 : 1, t, 0.03);
      this.sfx.gain.setTargetAtTime(this.sfxOn ? 0.8 : 0, t, 0.03);
      this.music.gain.setTargetAtTime(this.musicOn && this._musicPlaying ? 0.3 : 0, t, 0.2);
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
    noise(dur, { vol = 0.2, at = 0, freq = 1200, q = 1, type = 'bandpass', slideTo = null, dest = null } = {}) {
      const c = this.ctx; if (!c) return;
      const t = c.currentTime + at;
      const s = c.createBufferSource(); s.buffer = this.noiseBuf;
      const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
      if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(dest || this.sfx);
      s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
    },

    /* An ice-chime bell: a sine fundamental plus two inharmonic partials with a fast, glassy decay. */
    bell(freq, dur, { vol = 0.15, at = 0, when = null, dest = null } = {}) {
      const c = this.ctx; if (!c) return;
      const t = when != null ? when : c.currentTime + at, o = { dest, when: t };
      this.tone(freq, dur, Object.assign({ type: 'sine', vol, attack: 0.003 }, o));
      this.tone(freq * 2.76, dur * 0.45, Object.assign({ type: 'sine', vol: vol * 0.28, attack: 0.002 }, o));
      this.tone(freq * 5.4, dur * 0.2, Object.assign({ type: 'sine', vol: vol * 0.12, attack: 0.002 }, o));
    },

    play(name, o = {}) {
      if (!this.ctx || this.muted || !this.sfxOn || !this.running()) return;
      const T = (f, d, p) => this.tone(f, d, p);
      switch (name) {
        case 'click': T(880, 0.06, { type: 'triangle', vol: 0.18 }); break;
        case 'start': [0, 4, 7, 12].forEach((s, i) => T(NOTE(72 + s), 0.18, { type: 'triangle', vol: 0.2, at: i * 0.07 })); break;
        case 'hop': T(260, 0.12, { type: 'sine', vol: 0.14, slideTo: 620 }); T(NOTE(84), 0.04, { type: 'triangle', vol: 0.03, at: 0.02 }); break;   // springy "bwip"
        case 'hop2': case 'flap':   // wing flap: two soft whooshes + a little rising "bwee"
          this.noise(0.14, { vol: 0.07, freq: 900, slideTo: 2200, q: 0.8 }); this.noise(0.12, { vol: 0.05, freq: 1000, slideTo: 2400, q: 0.8, at: 0.1 });
          T(420, 0.1, { type: 'sine', vol: 0.1, slideTo: 900 }); break;
        case 'land': if (o.kind === 'pad' || o.kind === 'bed') { this.noise(0.1, { vol: 0.06, freq: 2400, q: 0.9 }); T(170, 0.08, { type: 'sine', vol: 0.07, slideTo: 110 }); }   // crunchy snow "tup"
          else { this.noise(0.05, { vol: 0.04, freq: 3000, q: 2 }); T(150, 0.07, { type: 'sine', vol: 0.07, slideTo: 100 }); this.bell(NOTE(96), 0.12, { vol: 0.025 }); } break;   // icy "tink"
        case 'bounce': T(170, 0.38, { type: 'sine', vol: 0.16, slideTo: 620 }); T(NOTE(72), 0.18, { type: 'triangle', vol: 0.05, at: 0.12 }); break;   // seal-belly "boing"
        case 'note': {   // the next note of the planet's tune on an ice-chime bell (night glow notes: brighter + sparkle)
          const z = ((o.zone || 0) % 4 + 4) % 4, mel = MELODY[z], m = ZONE_MUSIC[z];
          const n = m.root + 12 + mel[((o.pitch || 0) % mel.length + mel.length) % mel.length];
          this.bell(NOTE(n), 0.7, { vol: 0.17 });
          T(NOTE(n + 12), 0.25, { type: 'triangle', vol: 0.04, at: 0.01 });
          if (o.glow) { this.bell(NOTE(n + 24), 0.4, { vol: 0.06, at: 0.05 }); this.bell(NOTE(n + 19), 0.3, { vol: 0.04, at: 0.11 }); }
          break; }
        case 'splash': this.noise(0.45, { vol: 0.16, freq: 1400, q: 0.7, slideTo: 500 }); T(500, 0.18, { type: 'sine', vol: 0.08, slideTo: 200 });
          T(200, 0.35, { type: 'sine', vol: 0.12, at: 0.18, slideTo: 640 }); [0, 1].forEach(i => T(NOTE(76 - i * 2), 0.07, { type: 'triangle', vol: 0.04, at: 0.5 + i * 0.08 })); break;   // "sploosh" + rescue boing + a shiver "brr"
        case 'splosh': this.noise(0.3, { vol: 0.08, freq: 1200, q: 0.8, slideTo: 600 }); T(220, 0.3, { type: 'sine', vol: 0.08, at: 0.12, slideTo: 600 }); break;
        case 'dusk': [12, 7, 4].forEach((s2, i) => this.bell(NOTE(76 + s2), 0.8, { vol: 0.06, at: i * 0.22 })); break;   // the sun goes down
        case 'night': [0, 7, 12, 19].forEach((s2, i) => this.bell(NOTE(79 + s2), 0.9, { vol: 0.06, at: i * 0.16 })); break;   // stars come out
        case 'dawn': case 'day': [0, 4, 7, 12].forEach((s2, i) => this.bell(NOTE(74 + s2), 0.6, { vol: 0.06, at: i * 0.12 })); T(NOTE(86), 0.5, { type: 'triangle', vol: 0.03, at: 0.5 }); break;   // sunrise
        case 'heart': [0, 4, 7, 12, 16].forEach((s, i) => T(NOTE(72 + s), 0.16, { type: 'triangle', vol: 0.08, at: i * 0.06 })); break;
        case 'low': [0, 1].forEach(i => T(NOTE(81), 0.08, { type: 'sine', vol: 0.07, at: i * 0.18 })); break;
        case 'level': T(300, 0.8, { type: 'sine', vol: 0.07, slideTo: 1400 }); this.noise(0.7, { vol: 0.04, freq: 800, slideTo: 3500, q: 0.6 }); [0, 7, 12].forEach((s, i) => this.bell(NOTE(79 + s), 0.6, { vol: 0.09, at: 0.45 + i * 0.12 })); break;   // rocket-sled warp whoosh + chime
        case 'down': T(NOTE(72), 0.9, { type: 'sine', vol: 0.12, slideTo: NOTE(55), attack: 0.02 }); T(NOTE(64), 0.6, { type: 'triangle', vol: 0.05, at: 0.2, slideTo: NOTE(48) }); break;   // sleepy yawn
        case 'over': [12, 7, 4, 0].forEach((s, i) => T(NOTE(67 + s), 0.4, { type: 'sine', vol: 0.16, at: i * 0.2 })); break;
        case 'best': [0, 4, 7, 12, 16].forEach((s, i) => T(NOTE(84 + s), 0.3, { type: 'triangle', vol: 0.16, at: 0.6 + i * 0.08 })); break;
      }
    },

    // ---------- music ----------
    setLevel(zone, loop) { this.zone = ((zone || 0) % 4 + 4) % 4; this.loop = loop || 0; },
    _waveBed() {   // polar wind outside: soft low noise that swells and ebbs (music bus)
      const c = this.ctx; if (!c || this._waves) return;
      const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380; f.Q.value = 0.4;
      const g = c.createGain(); g.gain.value = 0.03;
      const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.13; lg.gain.value = 0.025;
      lfo.connect(lg); lg.connect(g.gain); lfo.start();
      s.connect(f); f.connect(g); g.connect(this.music); s.start();
      this._waves = s;
    },
    startMusic() {
      if (!this.ensure()) return;
      this._waveBed();
      this._musicPlaying = true; this.applyMute();
      if (this._timer) return;
      this._next = null; this._beat = 0;
      this._timer = setInterval(() => this._schedule(), 90);
    },
    stopMusic() {
      this._musicPlaying = false; this.applyMute();
      if (this._timer) { clearInterval(this._timer); this._timer = null; }
    },
    _tek(t, vol) {
      const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noiseBuf;
      const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 3200;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
      s.connect(f); f.connect(g); g.connect(this.music); s.start(t, Math.random() * 0.5); s.stop(t + 0.1);
    },
    _schedule() {
      const c = this.ctx; if (!c || !this._musicPlaying || c.state !== 'running') { this._next = null; return; }
      const m = ZONE_MUSIC[this.zone], spb = 60 / (m.bpm * (1 + Math.min(0.2, this.loop * 0.05)));
      if (this._next == null || this._next < c.currentTime) this._next = c.currentTime + 0.08;
      while (this._next < c.currentTime + 0.4) {
        const t = this._next, b = this._beat, bar = Math.floor(b / m.beats), inBar = b % m.beats;
        const chord = m.prog[bar % m.prog.length];
        if (inBar === 0) {   // soft pad: chord tones
          chord.forEach(s => this.tone(NOTE(m.root - 12 + s), spb * m.beats * 0.95, { type: 'sine', vol: 0.05, attack: 0.25, dest: this.music, when: t }));
          this.tone(NOTE(m.root - 24 + chord[0]), spb * 2, { type: 'triangle', vol: 0.09, attack: 0.02, dest: this.music, when: t });
        }
        // soft heartbeat on 1 and a sleigh-bell shimmer on the off-beats (no drums: it is a snowy lullaby)
        if (inBar === 0) { this.tone(90, 0.25, { type: 'sine', vol: 0.07, slideTo: 60, dest: this.music, when: t }); }
        if (m.sleigh || inBar % 2 === 1) this._tek(t + spb / 2, inBar === m.beats - 1 ? 0.035 : 0.018);
                if (m.bounce) { this.tone(NOTE(m.root - 12 + chord[inBar % 3]), spb * 0.35, { type: 'triangle', vol: 0.04, dest: this.music, when: t + spb / 2 }); }
        if (m.beats === 6 && inBar === 3) this.tone(NOTE(m.root - 24 + chord[0]), spb * 2, { type: 'triangle', vol: 0.07, dest: this.music, when: t });
        // music-box melody: a deterministic but varied walk on the pentatonic scale
        const h = Math.sin(b * 12.9898 + this.zone * 78.233) * 43758.5453, r = h - Math.floor(h);
        if (r < 0.32 || inBar === 0) {   // sparse, an octave below the planet tune so the caught notes stand out
          const s = PENTA[Math.floor(r * 997) % PENTA.length];
          this.bell(NOTE(m.root + s), spb * 1.8, { vol: 0.05, dest: this.music, when: t });
        }
        if (m.whistle && inBar === 1 && bar % 2 === 1) this.tone(NOTE(m.root + 19 + chord[2]), spb * 0.9, { type: 'sine', vol: 0.03, attack: 0.06, slideTo: NOTE(m.root + 24 + chord[2]), dest: this.music, when: t });
        if (m.bell && r > 0.8) this.bell(NOTE(m.root + 31), spb * 2, { vol: 0.03, dest: this.music, when: t + spb / 2 });
        this._next += spb; this._beat++;
      }
    }
  };
  EAH.Audio = A;
})(window.EAH = window.EAH || {});
