/* NTT.Audio — every sound is synthesized with WebAudio (no audio files, nothing to license).
 * SFX: a soft card flip, a wooden "tok" when a falling card lands (throttled), a music-box "ding" on every match that plays the
 * NEXT note of the zone's song (Tinka plays the tune as you go), a cloud "poof-boing" for Nimbi's hops whose pitch and length
 * follow the zone's gravity (floaty = lower and longer, heavy = short and quick), a rising chord arpeggio for a Chord bonus,
 * a gentle "bwomp" for a miss, a wind-up key ratchet for the last seconds, a fanfare per zone and a wound-down yawn.
 * Music: a music-box lullaby per zone (music-box lead over a soft pad, a wooden tick-tock). */
(function (NTT) {
  'use strict';
  const NOTE = n => 440 * Math.pow(2, (n - 69) / 12);
  const ZONE_MUSIC = [
    { root: 72, prog: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]], bpm: 100, beats: 4, lead: 'triangle' },       // Top Shelf: sunny, C
    { root: 67, prog: [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]], bpm: 92, beats: 4, lead: 'sine', floaty: true }, // Block Bin: floaty, G
    { root: 70, prog: [[0, 4, 7], [5, 9, 12], [-3, 0, 4], [7, 11, 14]], bpm: 108, beats: 4, lead: 'triangle', bounce: true }, // Plushie Pile: bouncy, Bb
    { root: 69, prog: [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -1, 2]], bpm: 84, beats: 6, lead: 'sine', bell: true }   // Treasure Bottom: starry 6/8, A minor
  ];
  const PENTA = [0, 2, 4, 7, 9, 12, 14, 16];
  /* The four zone songs (original little tunes, semitones from the zone root). Each match plays the next note. */
  const SONGS = [
    [0, 0, 7, 7, 9, 9, 7, 5, 5, 4, 4, 2, 2, 0],            // Top Shelf: a stepwise "twinkly" climb and fall
    [0, 4, 7, 12, 11, 7, 9, 5, 4, 2, 4, 0],                // Block Bin: stacking up, tumbling down
    [7, 5, 4, 5, 7, 7, 7, 5, 5, 5, 7, 12, 12],              // Plushie Pile: a bouncy hum
    [0, 3, 7, 10, 12, 10, 7, 3, 5, 8, 7, 3, 2, 0]           // Treasure Bottom: a starry minor lullaby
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

    /* Music-box tone: a bright sine with a soft metal overtone and a long, gentle decay. */
    mbox(freq, dur, vol, at) {
      this.tone(freq, dur, { type: 'sine', vol, at, attack: 0.003 });
      this.tone(freq * 2.0, dur * 0.5, { type: 'sine', vol: vol * 0.35, at, attack: 0.002 });
      this.tone(freq * 3.01, dur * 0.25, { type: 'sine', vol: vol * 0.12, at, attack: 0.002 });
    },
    songNote(step) { const z = this.zone, s = SONGS[z]; return NOTE(ZONE_MUSIC[z].root + 12 + s[((step % s.length) + s.length) % s.length]); },
    play(name, o = {}) {
      if (!this.ctx || this.muted || !this.sfxOn || !this.running()) return;
      const T = (f, d, p) => this.tone(f, d, p), c = this.ctx, g = Math.max(0.3, Math.min(2, o.g || this.grav || 1));
      switch (name) {
        case 'click': T(880, 0.06, { type: 'triangle', vol: 0.18 }); break;
        case 'start': [0, 4, 7, 12].forEach((s, i) => this.mbox(NOTE(72 + s), 0.3, 0.16, i * 0.08)); break;
        case 'deal': this.noise(0.25, { vol: 0.04, freq: 900, slideTo: 300, q: 0.8 }); break;   // a soft whoosh as the cards start to fall
        case 'cardLand': {   // wooden "tok" (throttled: a dozen cards land within a second)
          if (this._tokAt && c.currentTime - this._tokAt < 0.07) break;
          this._tokAt = c.currentTime;
          const v = Math.min(1, (o.v || 400) / 900);
          this.noise(0.035, { vol: 0.05 + 0.05 * v, freq: 1400 + Math.random() * 500, q: 4 });
          T(NOTE(76 + Math.floor(Math.random() * 5)), 0.05, { type: 'triangle', vol: 0.05 * v + 0.02 }); break;
        }
        case 'flip': this.noise(0.07, { vol: 0.07, freq: 1800, slideTo: 3800, q: 1.2 }); T(NOTE(84), 0.05, { type: 'sine', vol: 0.06, at: 0.05 }); break;
        case 'match': {   // Tinka plays the next note of the zone's song (the second note an octave-up sparkle)
          const f = this.songNote(this.songStep || 0); this.songStep = (this.songStep || 0) + 1;
          this.mbox(f, 0.9, 0.16, 0); this.mbox(f * 2, 0.4, 0.05, 0.09); break;
        }
        case 'chord': { const f = this.songNote((this.songStep || 1) - 1);   // a rising arpeggio on top of the song note
          [1, 1.26, 1.5, 2].forEach((k, i) => this.mbox(f * k, 0.5, 0.08, 0.12 + i * 0.07)); break; }
        case 'miss': T(330, 0.22, { type: 'sine', vol: 0.12, slideTo: 210 }); T(250, 0.25, { type: 'triangle', vol: 0.05, at: 0.12, slideTo: 180 }); break;   // gentle "bwomp"
        case 'appleLand': this.noise(0.05, { vol: 0.06, freq: 900, q: 2.5 }); this.mbox(NOTE(96), 0.2, 0.035, 0.02); break;   // a note drops into the music box: tiny clink
        case 'hop': {   // cloud "poof-boing": floaty gravity = lower and longer, heavy = quick and higher
          const d = 0.16 / Math.sqrt(g), f0 = NOTE(66) * Math.sqrt(g);
          this.noise(0.09 / Math.sqrt(g), { vol: 0.035, freq: 700, slideTo: 1600, q: 0.7 });
          T(f0, d, { type: 'sine', vol: 0.06, slideTo: f0 * 1.6 }); break;
        }
        case 'land': this.noise(0.06, { vol: Math.min(0.06, 0.018 + (o.v || 0) / 18000), freq: 420, q: 0.8 }); break;   // soft cloud "fluff"
        case 'gravity': {   // the gravity sign swings in: a slide up for floaty, down for heavy
          const up = g < 0.95, dn = g > 1.05;
          T(NOTE(72), 0.5, { type: 'sine', vol: 0.06, slideTo: up ? NOTE(84) : dn ? NOTE(60) : NOTE(74), attack: 0.03 });
          T(NOTE(79), 0.5, { type: 'triangle', vol: 0.025, at: 0.08, slideTo: up ? NOTE(91) : dn ? NOTE(67) : NOTE(81), attack: 0.03 }); break;
        }
        case 'timeBonus': T(NOTE(88), 0.08, { type: 'sine', vol: 0.05, at: 0.1 }); break;
        case 'tick': [0, 0.05].forEach(d => this.noise(0.025, { vol: 0.06, freq: o.s <= 2 ? 3400 : 2800, q: 6, at: d })); break;   // wind-up key ratchet
        case 'hurry': for (let i = 0; i < 6; i++) this.noise(0.025, { vol: 0.05, freq: 2600 + i * 80, q: 6, at: i * 0.06 }); break;
        case 'level': [0, 4, 7, 12, 16, 19].forEach((s, i) => this.mbox(NOTE(72 + s), 0.5, 0.12, i * 0.09));
          [0, 4, 7].forEach(s => T(NOTE(84 + s), 0.7, { type: 'sine', vol: 0.05, at: 0.6 })); break;
        case 'over': [12, 7, 4, 0].forEach((s, i) => this.mbox(NOTE(67 + s) * (1 - i * 0.015), 0.7, 0.13, i * 0.3)); T(NOTE(55), 1.0, { type: 'sine', vol: 0.05, at: 1.1, slideTo: NOTE(48) }); break;   // a music box winding down
        case 'best': [0, 4, 7, 12, 16].forEach((s, i) => this.mbox(NOTE(84 + s), 0.4, 0.13, 0.6 + i * 0.08)); break;
      }
    },

    // ---------- music ----------
    setGravity(g) { this.grav = g || 1; },
    setLevel(zone, loop) { const z = ((zone || 0) % 4 + 4) % 4; if (z !== this.zone) this.songStep = 0; this.zone = z; this.loop = loop || 0; },
    resetSong() { this.songStep = 0; },
    _waveBed() {   // the quiet hum of a cozy room: soft low noise that swells and ebbs (music bus)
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
        // wooden tick-tock (a wind-up toy) on the beats
        this._tek(t, inBar === 0 ? 0.04 : 0.022);
        if (m.beats === 4 && inBar === 2) this.tone(NOTE(m.root - 24 + chord[0]), spb * 1.5, { type: 'triangle', vol: 0.05, dest: this.music, when: t });
        if (m.bounce) this.tone(NOTE(m.root - 12 + chord[inBar % 3]), spb * 0.35, { type: 'triangle', vol: 0.035, dest: this.music, when: t + spb / 2 });
        if (m.beats === 6 && inBar === 3) this.tone(NOTE(m.root - 24 + chord[0]), spb * 2, { type: 'triangle', vol: 0.06, dest: this.music, when: t });
        // music-box melody: a deterministic but varied walk on the pentatonic scale
        const h = Math.sin(b * 12.9898 + this.zone * 78.233) * 43758.5453, r = h - Math.floor(h);
        if (r < 0.58 || inBar === 0) {
          const s = PENTA[Math.floor(r * 997) % PENTA.length], f = NOTE(m.root + s);
          this.tone(f, spb * (m.floaty ? 2.2 : 1.4), { type: m.lead, vol: 0.06, dest: this.music, when: t });
          this.tone(f * 2, spb * 0.5, { type: 'sine', vol: 0.018, dest: this.music, when: t });
        }
        if (m.bell && r > 0.8) this.tone(NOTE(m.root + 24), spb * 2, { type: 'sine', vol: 0.03, dest: this.music, when: t + spb / 2 });
        this._next += spb; this._beat++;
      }
    }
  };
  NTT.Audio = A;
})(window.NTT = window.NTT || {});
