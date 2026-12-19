/* PR.Audio — every sound is synthesized with WebAudio (no audio files, nothing to license).
 * SFX for sinking, bubbles, reel clicks, catches, tosses, crab snips and the gravity shift; plus a soft generative
 * music-box + pad loop per floor of the Ember Lighthouse (DESIGN §7), scheduled a little ahead with a lookahead timer.
 * Unlocks on the first user gesture (iOS). */
(function (PR) {
  'use strict';
  const NOTE = n => 440 * Math.pow(2, (n - 69) / 12);
  // per level: root (MIDI), bar chords (semitones), tempo (beats/min), beats per bar, lead voice, extras
  const ZONE_MUSIC = [   // tempo follows the floor's gravity a little: floaty floors are slower and dreamier
    { root: 67, prog: [[0, 4, 7], [5, 9, 12], [-3, 0, 4], [7, 11, 14]], bpm: 100, beats: 4, lead: 'triangle', pizz: true },   // Lagoon Dock (1×): sunny G major, ukulele-ish plucks
    { root: 62, prog: [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]], bpm: 84, beats: 6, lead: 'sine', airy: true },         // Banana Loft (0.7×): breezy, slow swaying D, leaf swell
    { root: 69, prog: [[0, 4, 7], [-5, -1, 2], [5, 9, 12], [7, 11, 14]], bpm: 116, beats: 4, lead: 'triangle', pizz: true, bell: true },   // Hot-Spring Terrace (1.3×): warm, bouncy A, steel-drum bells
    { root: 65, prog: [[0, 4, 7], [-3, 0, 4], [-2, 2, 5], [5, 9, 12]], bpm: 70, beats: 4, lead: 'celesta', bell: true }      // Starry Lookout (0.5×): dreamy F celesta under the stars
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

    play(name, o = {}) {
      if (!this.ctx || this.muted || !this.sfxOn || !this.running()) return;
      const T = (f, d, p) => this.tone(f, d, p);
      switch (name) {
        case 'click': T(880, 0.06, { type: 'triangle', vol: 0.18 }); break;
        case 'start': [0, 4, 7, 12].forEach((s, i) => T(NOTE(72 + s), 0.18, { type: 'triangle', vol: 0.2, at: i * 0.07 })); break;
        case 'sink': T(520, 0.22, { type: 'sine', vol: 0.09, slideTo: 300 }); break;
        case 'splash': this.noise(0.35, { vol: 0.28, freq: 1800, slideTo: 500, q: 0.8 }); T(300, 0.12, { vol: 0.08, slideTo: 700 }); break;
        case 'hook': T(1320, 0.08, { type: 'triangle', vol: 0.22 }); T(1760, 0.14, { type: 'sine', vol: 0.16, at: 0.05 }); this.noise(0.08, { vol: 0.1, freq: 3000 }); break;
        case 'reel': {   // ratchet clicks + rising note
          const p = o.perfect;
          for (let i = 0; i < (p ? 5 : 3); i++) this.noise(0.03, { vol: 0.16, freq: 2600 + i * 200, q: 4, at: i * 0.035 });
          T(NOTE(76 + (o.step || 0) % 8 * 2), 0.16, { type: 'triangle', vol: 0.16 });
          if (p) T(NOTE(88), 0.3, { type: 'sine', vol: 0.14, at: 0.06 });
          break;
        }
        case 'slip': T(330, 0.25, { type: 'sine', vol: 0.18, slideTo: 210 }); T(250, 0.2, { type: 'triangle', vol: 0.06, at: 0.08, slideTo: 180 }); break;
        case 'escape': [0, 1, 2].forEach(i => T(600 + i * 220, 0.12, { vol: 0.12, at: i * 0.09, slideTo: 900 + i * 220 })); break;
        case 'catch': {
          const gold = o.gold, notes = gold ? [0, 4, 7, 12, 16, 19, 24] : [0, 4, 7, 12];
          notes.forEach((s, i) => T(NOTE(79 + s), 0.22, { type: i % 2 ? 'sine' : 'triangle', vol: 0.17, at: i * (gold ? 0.06 : 0.07) }));
          this.noise(0.25, { vol: 0.08, freq: 6000, at: 0.05, q: 0.5 });
          break;
        }
        case 'snap': this.noise(0.06, { vol: 0.16, freq: 4200, q: 2 }); this.noise(0.06, { vol: 0.14, freq: 4800, q: 2, at: 0.08 }); T(180, 0.5, { type: 'triangle', vol: 0.26, slideTo: 520 }); T(520, 0.35, { type: 'sine', vol: 0.12, at: 0.12, slideTo: 140 }); break;
        case 'puff': this.noise(0.3, { vol: 0.22, freq: 900, slideTo: 300, q: 0.7 }); T(140, 0.25, { vol: 0.12, slideTo: 90 }); break;
        case 'lineBack': T(NOTE(84), 0.15, { type: 'triangle', vol: 0.15 }); T(NOTE(91), 0.25, { type: 'triangle', vol: 0.15, at: 0.1 }); break;
        case 'golden': [0, 7, 12, 19].forEach((s, i) => T(NOTE(91 + s), 0.25, { type: 'sine', vol: 0.09, at: i * 0.05 })); break;
        case 'level': T(NOTE(84), 0.5, { type: 'sine', vol: 0.12 }); T(NOTE(91), 0.6, { type: 'sine', vol: 0.12, at: 0.18 });   // the tower lift: ding-ding, next floor!
          [0, 4, 7, 12, 7, 12, 16].forEach((s, i) => T(NOTE(72 + s), 0.24, { type: 'triangle', vol: 0.18, at: 0.45 + i * 0.1 })); break;
        case 'over': [12, 7, 4, 0].forEach((s, i) => T(NOTE(67 + s), 0.4, { type: 'sine', vol: 0.18, at: i * 0.2 })); break;
        case 'combo': T(NOTE(79 + Math.min(5, o.combo || 1) * 2), 0.1, { type: 'sine', vol: 0.1, slideTo: NOTE(84 + Math.min(5, o.combo || 1) * 2) }); break;   // a rising bubble "blip"
        case 'comboBreak': T(520, 0.18, { type: 'sine', vol: 0.08, slideTo: 300 }); break;
        case 'toss': this.noise(0.22, { vol: 0.09, freq: 1200, slideTo: 2600, q: 0.8 }); break;   // a soft whoosh over Gizmo's shoulder
        case 'thunk': T(150, 0.12, { type: 'triangle', vol: 0.22, slideTo: 90 }); this.noise(0.08, { vol: 0.1, freq: 500, q: 0.7 });   // apple lands in the basket
          if (o.gold) [0, 7, 12].forEach((s, i) => T(NOTE(88 + s), 0.18, { type: 'sine', vol: 0.08, at: 0.05 + i * 0.05 })); break;
        case 'gravity': {   // "wooo-wobble": slides up when it gets floaty, down when it gets heavy
          const up = (o.to || 1) < (o.from || 1), a = up ? 300 : 700, b = up ? 760 : 260;
          T(a, 0.7, { type: 'sine', vol: 0.12, at: 0.9, slideTo: b });
          for (let i = 0; i < 5; i++) T(b * (1 + 0.04 * Math.sin(i * 2)), 0.08, { type: 'triangle', vol: 0.05, at: 1.6 + i * 0.07 });
          break;
        }
        case 'best': [0, 4, 7, 12, 16].forEach((s, i) => T(NOTE(84 + s), 0.3, { type: 'triangle', vol: 0.16, at: 0.6 + i * 0.08 })); break;
      }
    },

    // ---------- music ----------
    setLevel(zone, loop) { this.zone = ((zone || 0) % 4 + 4) % 4; this.loop = loop || 0; },
    startMusic() {
      if (!this.ensure()) return;
      this._musicPlaying = true; this.applyMute();
      if (this._timer) return;
      this._next = null; this._beat = 0;
      this._timer = setInterval(() => this._schedule(), 90);
    },
    stopMusic() {
      this._musicPlaying = false; this.applyMute();
      if (this._timer) { clearInterval(this._timer); this._timer = null; }
    },
    _air(when, dur) {
      const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.6; f.frequency.setValueAtTime(700, when); f.frequency.linearRampToValueAtTime(1100, when + dur * 0.5); f.frequency.linearRampToValueAtTime(650, when + dur);
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, when); g.gain.exponentialRampToValueAtTime(0.03, when + dur * 0.45); g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      s.connect(f); f.connect(g); g.connect(this.music); s.start(when, Math.random() * 0.5); s.stop(when + dur + 0.05);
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
        if (m.beats === 6 && inBar === 3) this.tone(NOTE(m.root - 24 + chord[0]), spb * 2, { type: 'triangle', vol: 0.07, dest: this.music, when: t });
        // music-box melody: a deterministic but varied walk on the pentatonic scale
        const h = Math.sin(b * 12.9898 + this.zone * 78.233) * 43758.5453, r = h - Math.floor(h);
        if (r < 0.62 || inBar === 0) {
          const s = PENTA[Math.floor(r * 997) % PENTA.length];
          if (m.lead === 'celesta') {   // celesta: a sine with a bright, fast-fading 4th partial
            this.tone(NOTE(m.root + 12 + s), spb * 1.6, { type: 'sine', vol: 0.06, attack: 0.003, dest: this.music, when: t });
            this.tone(NOTE(m.root + 12 + s) * 4, spb * 0.35, { type: 'sine', vol: 0.018, attack: 0.002, dest: this.music, when: t });
          } else this.tone(NOTE(m.root + 12 + s), spb * 1.4, { type: m.lead, vol: 0.07, dest: this.music, when: t });
        }
        if (m.bell && r > 0.8) this.tone(NOTE(m.root + 31), spb * 2, { type: 'sine', vol: 0.03, dest: this.music, when: t + spb / 2 });
        // plucky off-beats (dock, terrace) on the off-beats
        if (m.pizz && (r * 7) % 1 < 0.45) this.tone(NOTE(m.root + 24 + PENTA[Math.floor(r * 131) % 5]), 0.12, { type: 'triangle', vol: 0.045, attack: 0.003, dest: this.music, when: t + spb / 2 });
        // loft: a soft breeze swell once per bar
        if (m.airy && inBar === 0) this._air(t, spb * m.beats);
        // sparse bubble blips rising past (a sound effect, so it follows the SFX switch)
        if (((r * 13) % 1) < 0.12) this.tone(500 + ((r * 977) % 1) * 500, 0.08, { type: 'sine', vol: 0.035, attack: 0.002, slideTo: 1400, when: t + spb * ((r * 31) % 1) });
        this._next += spb; this._beat++;
      }
    }
  };
  PR.Audio = A;
})(window.PR = window.PR || {});
