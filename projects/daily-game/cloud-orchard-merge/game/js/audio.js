/* DDO.Audio — every sound is synthesized with WebAudio (no audio files, nothing to license).
 * SFX: a watery plink as Drizzle lets go, a soft soil thud on landing, a rising merge chime that climbs with the chain
 * and the vine multiplier, a leafy rustle + apple bonks into the basket for a harvest, a crystal sparkle, a vine
 * "pop" and a flower bloom, a wilting slide, Mo's digging scritch, a fanfare and a digging rumble between zones.
 * Music: a gentle generative tune per depth zone over a soft breeze/cave bed, scheduled with a lookahead timer.
 * Unlocks on the first gesture (iOS). */
(function (DDO) {
  'use strict';
  const NOTE = n => 440 * Math.pow(2, (n - 69) / 12);
  // per zone: root (MIDI), bar chords (semitones), tempo, beats per bar, lead wave, extras
  const ZONE_MUSIC = [
    { root: 67, prog: [[0, 4, 7], [5, 9, 12], [2, 5, 9], [7, 11, 14]], bpm: 96, beats: 4, lead: 'triangle', bounce: true, plink: true },     // Sunny Orchard: a bouncy country stroll
    { root: 65, prog: [[0, 4, 7, 11], [-3, 0, 4, 7], [2, 5, 9, 12], [7, 11, 14, 17]], bpm: 88, beats: 4, lead: 'sine', arp: true, plink: true }, // Rabbit Burrows: a cosy marimba bounce
    { root: 62, prog: [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]], bpm: 84, beats: 6, lead: 'triangle', lantern: true },                // Root Cellar: a warm lantern waltz
    { root: 63, prog: [[0, 4, 7], [-4, 0, 3], [-2, 2, 5], [-5, -1, 2]], bpm: 66, beats: 6, lead: 'sine', bell: true, airy: true }             // Glow-worm Grotto: a starry music box
  ];
  const TINK = null;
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
    noise(dur, { vol = 0.2, at = 0, freq = 1200, q = 1, type = 'bandpass', slideTo = null, dest = null, pan = 0, attack = 0.01 } = {}) {
      const c = this.ctx; if (!c) return;
      const t = c.currentTime + at;
      const s = c.createBufferSource(); s.buffer = this.noiseBuf;
      const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
      if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      let out = g;
      if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.setValueAtTime(-pan, t); p.pan.linearRampToValueAtTime(pan, t + dur); g.connect(p); out = p; }
      s.connect(f); f.connect(g); out.connect(dest || this.sfx);
      s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
    },

    play(name, o = {}) {
      if (!this.ctx || this.muted || !this.sfxOn || !this.running()) return;
      const T = (f, d, p) => this.tone(f, d, p);
      switch (name) {
        case 'click': T(880, 0.06, { type: 'triangle', vol: 0.18 }); break;
        case 'start': [0, 4, 7, 12].forEach((s, i) => T(NOTE(72 + s), 0.18, { type: 'triangle', vol: 0.2, at: i * 0.07 })); break;
        case 'aim': T(NOTE(88), 0.04, { type: 'sine', vol: 0.03 }); break;
        case 'place': T(NOTE(76), 0.08, { type: 'sine', vol: 0.06, slideTo: NOTE(81) }); break;
        case 'dropStart': T(1200, 0.12, { type: 'sine', vol: 0.14, slideTo: 2400 }); T(NOTE(88), 0.08, { type: 'sine', vol: 0.06, at: 0.05 }); break;   // the drip lets go: plink
        case 'land': T(160, 0.14, { type: 'sine', vol: 0.22, slideTo: 90 }); this.noise(0.12, { vol: 0.06, freq: 600, q: 0.8 }); T(NOTE(91), 0.06, { type: 'sine', vol: 0.04, at: 0.02 }); break;   // soft soil thud + splash
        case 'hop': T(NOTE(79 + Math.floor(Math.random() * 3) * 2), 0.07, { type: 'triangle', vol: 0.05, slideTo: NOTE(86) }); break;
        case 'merge': {   // the chime climbs with the chain; the vine multiplier adds sparkle on top
          const ch = Math.min(5, (o.chain || 1) - 1), base = 72 + [0, 4, 7, 12, 16, 19][ch];
          [0, 4, 7].forEach((s, i) => T(NOTE(base + s), 0.22, { type: 'triangle', vol: 0.12, at: i * 0.05 }));
          if ((o.mult || 1) > 1) for (let i = 0; i < Math.min(4, o.mult - 1); i++) T(NOTE(base + 19 + i * 2), 0.1, { type: 'sine', vol: 0.04, at: 0.16 + i * 0.04 });
          break; }
        case 'harvest': this.noise(0.5, { vol: 0.08, freq: 2400, q: 0.6, slideTo: 900 }); [0, 4, 7, 12, 16].forEach((s, i) => T(NOTE(76 + s), 0.2, { type: 'triangle', vol: 0.09, at: 0.05 + i * 0.06 })); break;   // leafy rustle + run
        case 'appleIn': T(NOTE(64 + Math.floor(Math.random() * 3) * 2), 0.09, { type: 'sine', vol: 0.12, slideTo: NOTE(55) }); this.noise(0.05, { vol: 0.04, freq: 900, q: 1.2 }); break;   // bonk into the basket
        case 'crystal': [0, 7, 12, 19, 24].forEach((s, i) => T(NOTE(86 + s), 0.25, { type: 'sine', vol: 0.06, at: i * 0.045 })); break;
        case 'rainbow': [0, 2, 4, 7, 9, 12].forEach((s, i) => T(NOTE(79 + s), 0.16, { type: 'sine', vol: 0.06, at: i * 0.035 })); break;
        case 'combo': T(NOTE(84), 0.06, { type: 'triangle', vol: 0.05 }); break;   // a leaf pops out on the vine
        case 'multUp': [0, 4, 7, 12, 16].forEach((s, i) => T(NOTE(79 + s + Math.min(6, (o.mult || 2) - 2) * 2), 0.2, { type: 'triangle', vol: 0.1, at: i * 0.06 })); break;   // a flower blooms
        case 'gift': [0, 4, 7, 11, 14].forEach((s, i) => T(NOTE(84 + s), 0.18, { type: 'sine', vol: 0.06, at: 0.3 + i * 0.05 })); break;
        case 'dry': T(NOTE(74), 0.06, { type: 'sine', vol: 0.025 }); break;
        case 'wilt': T(NOTE(72), 0.45, { type: 'triangle', vol: 0.08, slideTo: NOTE(60) }); break;
        case 'stray': T(220, 0.1, { type: 'triangle', vol: 0.08, slideTo: 140 }); this.noise(0.1, { vol: 0.05, freq: 500 }); break;   // a pebble tumbles out
        case 'nearFull': T(NOTE(76), 0.1, { type: 'triangle', vol: 0.06 }); T(NOTE(74), 0.14, { type: 'triangle', vol: 0.06, at: 0.12 }); break;
        case 'rescue': for (let i = 0; i < 6; i++) this.noise(0.08, { vol: 0.07, freq: 700 + i * 60, q: 1, at: 0.25 + i * 0.12 }); [0, 4, 7, 12].forEach((s, i) => T(NOTE(72 + s), 0.15, { type: 'triangle', vol: 0.08, at: 1.0 + i * 0.06 })); break;   // Mo digs
        case 'clear': [0, 4, 7, 12, 7, 12, 16, 19].forEach((s, i) => T(NOTE(72 + s), 0.26, { type: 'triangle', vol: 0.16, at: i * 0.1 })); this.noise(0.6, { vol: 0.05, freq: 6000, q: 0.5, at: 0.7 }); break;   // fanfare
        case 'dig': this.noise(1.2, { vol: 0.08, freq: 220, slideTo: 90, q: 0.6, attack: 0.2 }); T(110, 0.9, { type: 'sine', vol: 0.08, slideTo: 60, attack: 0.1 }); break;   // a soft digging rumble
        case 'level': [0, 4, 7, 4, 0, 4, 7, 12].forEach((s, i) => T(NOTE(72 + s), 0.1, { type: 'triangle', vol: 0.08, at: i * 0.11 })); break;
        case 'over': [12, 7, 4, 0].forEach((s, i) => T(NOTE(67 + s), 0.4, { type: 'sine', vol: 0.18, at: i * 0.2 })); break;
        case 'best': [0, 4, 7, 12, 16].forEach((s, i) => T(NOTE(84 + s), 0.3, { type: 'triangle', vol: 0.16, at: 0.6 + i * 0.08 })); break;
      }
    },

    // ---------- music ----------
    setLevel(zone, loop) { this.zone = ((zone || 0) % 4 + 4) % 4; this.loop = loop || 0; },
    _waveBed() {   // a soft breeze over the fields (a cave hush underground): soft low noise that swells and ebbs (music bus)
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
        // hand drum: "dum" on 1, "tek" on the off-beats
        if (inBar === 0) { this.tone(95, 0.22, { type: 'sine', vol: 0.12, slideTo: 60, dest: this.music, when: t }); }
        else if (m.beats === 4 && inBar === 2) this.tone(110, 0.16, { type: 'sine', vol: 0.07, slideTo: 70, dest: this.music, when: t });
        this._tek(t + spb / 2, inBar === m.beats - 1 ? 0.05 : 0.03);
        if (m.bazaar && inBar === 3) this._tek(t + spb * 0.75, 0.025);
        if (m.arp) { for (let q = 0; q < 2; q++) this.tone(NOTE(m.root + 12 + chord[(inBar * 2 + q) % chord.length]), spb * 0.4, { type: 'sine', vol: 0.028, dest: this.music, when: t + q * spb / 2 }); }
        if (m.airy && inBar === 2) this.tone(NOTE(m.root + 24 + chord[chord.length - 1]), spb * 2.5, { type: 'sine', vol: 0.022, attack: 0.3, dest: this.music, when: t });
        if (m.lantern && (inBar === 1 || inBar === 2)) this.tone(NOTE(m.root + chord[inBar]), spb * 0.5, { type: 'triangle', vol: 0.04, dest: this.music, when: t });
        if (m.bounce) { this.tone(NOTE(m.root - 12 + chord[inBar % 3]), spb * 0.35, { type: 'triangle', vol: 0.04, dest: this.music, when: t + spb / 2 }); }
        if (m.plink && inBar === 2) this.tone(NOTE(m.root + 24 + chord[1]), 0.12, { type: 'sine', vol: 0.03, dest: this.music, when: t + spb / 2 });
        if (m.beats === 6 && inBar === 3) this.tone(NOTE(m.root - 24 + chord[0]), spb * 2, { type: 'triangle', vol: 0.07, dest: this.music, when: t });
        // music-box melody: a deterministic but varied walk on the pentatonic scale
        const h = Math.sin(b * 12.9898 + this.zone * 78.233) * 43758.5453, r = h - Math.floor(h);
        if (r < 0.62 || inBar === 0) {
          const s = PENTA[Math.floor(r * 997) % PENTA.length];
          this.tone(NOTE(m.root + 12 + s), spb * 1.4, { type: m.lead, vol: 0.07, dest: this.music, when: t });
        }
        if (m.whistle && inBar === 1 && bar % 2 === 1) this.tone(NOTE(m.root + 19 + chord[2]), spb * 0.9, { type: 'sine', vol: 0.03, attack: 0.06, slideTo: NOTE(m.root + 24 + chord[2]), dest: this.music, when: t });
        if (m.bell && r > 0.8) this.tone(NOTE(m.root + 31), spb * 2, { type: 'sine', vol: 0.03, dest: this.music, when: t + spb / 2 });
        this._next += spb; this._beat++;
      }
    }
  };
  DDO.Audio = A;
})(window.DDO = window.DDO || {});
