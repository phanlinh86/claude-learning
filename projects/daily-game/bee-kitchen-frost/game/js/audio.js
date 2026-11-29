/* BKF.Audio — every sound is synthesized with WebAudio (no audio files, nothing to license).
 * The heart of the game: every caught snowflake rings the NEXT note of the zone's song (an original little tune
 * per zone, on a celesta / music-box voice), so a child "plays" the melody by flying. SFX: a soft wing hum,
 * Frostie's fridge rumble + frosty "poof", flake pops, a bubbly shield arpeggio and a "plip" when it pops,
 * a gentle "boing" bump, a honey munch, a melt drip, a zone fanfare and a sleepy yawn. Music: a cozy kitchen
 * groove (pad, soft drum, shaker, bells) that leaves room for the song.
 * Unlocks on the first gesture (iOS). */
(function (BKF) {
  'use strict';
  const FLAKE = n => 440 * Math.pow(2, (n - 69) / 12);
  const ZONE_MUSIC = [
    { root: 67, prog: [[0, 4, 7], [5, 9, 12], [-3, 0, 4], [7, 11, 14]], bpm: 104, beats: 4, lead: 'triangle', plink: true, whistle: true },  // Countertop: bright, G
    { root: 65, prog: [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]], bpm: 112, beats: 4, lead: 'triangle', bounce: true, plink: true },  // Fridge: bouncy, F
    { root: 69, prog: [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -1, 2]], bpm: 96, beats: 4, lead: 'sine', whistle: true, bell: true },      // Freezer: mellow, A minor
    { root: 62, prog: [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]], bpm: 88, beats: 6, lead: 'sine', bell: true }                        // Ice Cellar: 6/8 with bells, D
  ];
  const PENTA = [0, 2, 4, 7, 9, 12, 14, 16];
  // the four island songs (original tunes, semitones above the zone root); a caught flake plays the next one
  const SONGS = [
    [0, 4, 7, 9, 7, 4, 2, 4, 0, 2, 4, 7, 12, 9, 7, 4, 5, 4, 2, 0],          // Spring: a skipping tune
    [7, 9, 12, 9, 7, 4, 7, 2, 4, 7, 9, 7, 4, 2, 0, 2, 4, 7, 4, 0],          // Summer: a sunny sway
    [0, 3, 7, 5, 3, 0, -2, 0, 3, 5, 7, 10, 7, 5, 3, 2, 0, 3, 2, 0],        // Autumn: a mellow minor
    [12, 11, 7, 4, 7, 9, 7, 4, 2, 4, 7, 12, 14, 12, 9, 7, 4, 2, 4, 0]      // Winter: a twinkly bell tune
  ];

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

    /* the zone's song: flake idx of the melody (looping), brighter on a long combo */
    songNote(idx, combo, air) {
      if (!this.ctx || this.muted || !this.sfxOn || !this.running()) return;
      const m = ZONE_MUSIC[this.zone], song = SONGS[this.zone], n = m.root + 12 + song[((idx || 0) % song.length + song.length) % song.length];
      const f = FLAKE(n), v = 0.18;
      this.tone(f, 0.9, { type: 'sine', vol: v, attack: 0.003 });       // celesta: a ringing sine body
      this.tone(f * 3, 0.22, { type: 'sine', vol: v * 0.28 });          // + a bright, fast-decaying partial
      this.tone(f * 4.2, 0.08, { type: 'sine', vol: v * 0.18 });        // + the metallic "ting" of the bar
      this.tone(f * 2, 0.4, { type: 'triangle', vol: v * 0.18 });
      if ((combo || 0) >= 5) this.tone(f * 1.5, 0.35, { type: 'sine', vol: 0.05, at: 0.06 });   // sparkly fifth on a long chain
      if (air) { this.tone(f * 2, 0.12, { type: 'sine', vol: 0.05, at: 0.05 }); }   // caught in the air: a tiny grace note
    },
    play(name, o = {}) {
      if (!this.ctx || this.muted || !this.sfxOn || !this.running()) return;
      const T = (f, d, p) => this.tone(f, d, p);
      switch (name) {
        case 'click': T(880, 0.06, { type: 'triangle', vol: 0.18 }); break;
        case 'start': [0, 4, 7, 12].forEach((s, i) => T(FLAKE(72 + s), 0.18, { type: 'triangle', vol: 0.2, at: i * 0.07 })); break;
        case 'step': this.noise(0.08, { vol: 0.012, freq: 240, q: 2.5 }); break;   // a very soft wing "fff" (wing-beat tick)
        case 'pop': T(FLAKE(88), 0.07, { type: 'sine', vol: 0.06, slideTo: FLAKE(95) }); break;
        case 'rumble': T(60, 0.9, { type: 'square', vol: 0.03, attack: 0.15 }); T(120, 0.9, { type: 'sine', vol: 0.1, attack: 0.15 }); this.noise(0.9, { vol: 0.05, freq: 220, q: 0.7, type: 'lowpass' }); break;   // Frostie's fridge hum
        case 'blow': this.noise(0.4, { vol: 0.14, freq: 500, slideTo: 2400, q: 0.8 }); T(FLAKE(60), 0.15, { type: 'triangle', vol: 0.12, slideTo: FLAKE(72) });
          [0, 1, 2].forEach(i => T(FLAKE(84 + i * 3), 0.08, { type: 'sine', vol: 0.05, at: 0.12 + i * 0.06 })); break;   // a happy "poof!"
        case 'land': T(FLAKE(91), 0.05, { type: 'sine', vol: 0.04 }); break;
        case 'shieldUp': [0, 4, 7, 12, 16].forEach((s, i) => T(FLAKE(76 + s), 0.12, { type: 'sine', vol: 0.1, at: i * 0.05, slideTo: FLAKE(78 + s) }));   // bubbly rising arpeggio
          this.noise(0.35, { vol: 0.04, freq: 900, slideTo: 2600, q: 4, at: 0.05 }); break;
        case 'shieldPop': T(FLAKE(84), 0.06, { type: 'sine', vol: 0.16, slideTo: FLAKE(96) }); this.noise(0.05, { vol: 0.08, freq: 2400, q: 1.5 });   // "plip!"
          T(420, 0.25, { type: 'triangle', vol: 0.08, at: 0.05, slideTo: 260 }); break;
        case 'shieldBonus': [0, 7, 12].forEach((s, i) => T(FLAKE(84 + s), 0.1, { type: 'sine', vol: 0.08, at: i * 0.06 })); break;
        case 'comboEnd': if ((o.n || 0) >= 3) T(FLAKE(76), 0.16, { type: 'triangle', vol: 0.05, slideTo: FLAKE(71) }); break;
        case 'jellyIn': [0, 1].forEach(i => this.noise(0.03, { vol: 0.05, freq: 3000, q: 3, at: i * 0.08 })); break;   // click-click
        case 'pinch': T(520, 0.22, { type: 'triangle', vol: 0.14, slideTo: 240 }); T(300, 0.3, { type: 'sine', vol: 0.08, at: 0.08, slideTo: 420 }); break;   // "boing"
        case 'honeyPop': T(FLAKE(79), 0.1, { type: 'triangle', vol: 0.08 }); T(FLAKE(86), 0.12, { type: 'triangle', vol: 0.07, at: 0.08 }); break;
        case 'honey': [0, 1, 2].forEach(i => this.noise(0.05, { vol: 0.07, freq: 1400, q: 1.5, at: i * 0.09 })); [0, 4, 7].forEach((s, i) => T(FLAKE(79 + s), 0.14, { type: 'sine', vol: 0.09, at: 0.25 + i * 0.06 })); break;   // munch munch + yum
        case 'fade': T(FLAKE(86), 0.09, { type: 'sine', vol: 0.03, slideTo: FLAKE(98) }); break;   // a melt "drip"
        case 'level': [0, 4, 7, 12, 16, 19].forEach((s, i) => T(FLAKE(72 + s), 0.24, { type: 'triangle', vol: 0.14, at: i * 0.09 }));
          [0, 4, 7].forEach(s => T(FLAKE(84 + s), 0.7, { type: 'sine', vol: 0.06, at: 0.6 })); break;
        case 'over': [12, 7, 4, 0].forEach((s, i) => T(FLAKE(67 + s), 0.45, { type: 'sine', vol: 0.15, at: i * 0.22 })); T(FLAKE(55), 1.0, { type: 'sine', vol: 0.06, at: 0.9, slideTo: FLAKE(50) }); break;   // sleepy yawn
        case 'best': [0, 4, 7, 12, 16].forEach((s, i) => T(FLAKE(84 + s), 0.3, { type: 'triangle', vol: 0.16, at: 0.6 + i * 0.08 })); break;
      }
    },

    // ---------- music ----------
    setLevel(zone, loop) { this.zone = ((zone || 0) % 4 + 4) % 4; this.loop = loop || 0; },
    _waveBed() {   // cozy room tone: a soft low hum that swells and ebbs, like a warm kitchen on a snowy day (music bus)
      const c = this.ctx; if (!c || this._waves) return;
      const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300; f.Q.value = 0.4;
      const g = c.createGain(); g.gain.value = 0.022;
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
          chord.forEach(s => this.tone(FLAKE(m.root - 12 + s), spb * m.beats * 0.95, { type: 'sine', vol: 0.05, attack: 0.25, dest: this.music, when: t }));
          this.tone(FLAKE(m.root - 24 + chord[0]), spb * 2, { type: 'triangle', vol: 0.09, attack: 0.02, dest: this.music, when: t });
        }
        // hand drum: "dum" on 1, "tek" on the off-beats
        if (inBar === 0) { this.tone(95, 0.22, { type: 'sine', vol: 0.12, slideTo: 60, dest: this.music, when: t }); }
        else if (m.beats === 4 && inBar === 2) this.tone(110, 0.16, { type: 'sine', vol: 0.07, slideTo: 70, dest: this.music, when: t });
        this._tek(t + spb / 2, inBar === m.beats - 1 ? 0.05 : 0.03);
                if (m.bounce) { this.tone(FLAKE(m.root - 12 + chord[inBar % 3]), spb * 0.35, { type: 'triangle', vol: 0.04, dest: this.music, when: t + spb / 2 }); }
        if (m.plink && inBar === 2) this.tone(FLAKE(m.root + 24 + chord[1]), 0.12, { type: 'sine', vol: 0.03, dest: this.music, when: t + spb / 2 });
        if (m.beats === 6 && inBar === 3) this.tone(FLAKE(m.root - 24 + chord[0]), spb * 2, { type: 'triangle', vol: 0.07, dest: this.music, when: t });
        // music-box melody: a deterministic but varied walk on the pentatonic scale
        const h = Math.sin(b * 12.9898 + this.zone * 78.233) * 43758.5453, r = h - Math.floor(h);
        if (r < 0.18) {
          const s = PENTA[Math.floor(r * 997) % PENTA.length];
          this.tone(FLAKE(m.root + s), spb * 1.4, { type: m.lead, vol: 0.035, dest: this.music, when: t });
        }
        if (m.whistle && inBar === 1 && bar % 2 === 1) this.tone(FLAKE(m.root + 19 + chord[2]), spb * 0.9, { type: 'sine', vol: 0.03, attack: 0.06, slideTo: FLAKE(m.root + 24 + chord[2]), dest: this.music, when: t });
        if (m.bell && r > 0.8) this.tone(FLAKE(m.root + 31), spb * 2, { type: 'sine', vol: 0.03, dest: this.music, when: t + spb / 2 });
        this._next += spb; this._beat++;
      }
    }
  };
  BKF.Audio = A;
})(window.BKF = window.BKF || {});
