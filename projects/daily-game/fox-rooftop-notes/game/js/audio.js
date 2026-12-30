/* FRN.Audio — every sound is synthesized with WebAudio (no audio files, nothing to license).
 * The heart of the game: every caught note plays the NEXT note of the season's song (an original little tune
 * per season, on a music-box / celesta voice), so a child "plays" the melody by running about. When Hoot the owl
 * catches one, the same song note rings an octave higher. SFX: soft paw pats, Grammo's record crackle and his
 * horn "toot" + puff, notes popping up, a soft "hoo-hoo" when Hoot flies in, a "poof-boing" for a soot-puff bump,
 * a cocoa sip, a twinkle when a note fades, a season fanfare and a sleepy yawn. Music: a cosy night-time
 * rooftop groove per season (walking bass, soft pad, brushes, celesta sprinkles) that leaves room for the song.
 * Unlocks on the first gesture (iOS). */
(function (FRN) {
  'use strict';
  const NOTE = n => 440 * Math.pow(2, (n - 69) / 12);
  // scales (semitones): major pentatonic, dorian, major
  const MAJP = [0, 2, 4, 7, 9, 12, 14, 16], DOR = [0, 2, 3, 5, 7, 9, 10, 12], MAJ = [0, 2, 4, 5, 7, 9, 11, 12];
  const ZONE_MUSIC = [
    { root: 65, scale: MAJP, prog: [[0, 4, 7, 11], [2, 5, 9, 12], [4, 7, 11, 14], [5, 9, 12, 16]], bpm: 92, beats: 4, twinkle: true },          // Spring: F, gentle swing
    { root: 60, scale: MAJ, prog: [[0, 4, 7, 9], [-3, 0, 4, 7], [2, 5, 9, 12], [-5, -1, 2, 5]], bpm: 102, beats: 4, brush: true, lights: true },  // Summer: C, warm and bouncy
    { root: 62, scale: DOR, prog: [[0, 3, 7, 10], [5, 9, 12, 15], [0, 3, 7, 10], [-2, 2, 5, 9]], bpm: 88, beats: 4, brush: true, wind: true },      // Autumn: D dorian, breezy
    { root: 58, scale: MAJP, prog: [[0, 4, 7, 11], [-3, 0, 4, 7], [5, 9, 12, 16], [7, 11, 14, 17]], bpm: 76, beats: 6, bell: true }              // Winter: B♭, a 6/8 lullaby
  ];
  // the four season songs (original, semitones above the season root); a caught note plays the next note
  const SONGS = [
    [0, 4, 7, 9, 7, 4, 2, 4, 0, 2, 4, 7, 12, 9, 7, 4, 2, 0, 2, 0],          // Spring: a skipping blossom tune
    [7, 9, 7, 4, 0, 2, 4, 5, 7, 12, 11, 9, 7, 5, 4, 2, 4, 7, 2, 0],         // Summer: a swinging lantern tune
    [0, 3, 5, 7, 10, 7, 5, 3, 5, 7, 3, 0, -2, 0, 3, 5, 3, 0, -2, 0],        // Autumn: a leaf-tumbling tune
    [12, 9, 7, 4, 7, 9, 12, 14, 12, 9, 7, 4, 2, 4, 7, 4, 0, 2, 4, 0]        // Winter: a snowy lullaby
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

    /* a plucked string (oud / harp): a short filtered noise "pick", a bright triangle that decays fast with a
     * tiny pitch drop as the string settles, and a warm sine body that rings on */
    pluck(f, { vol = 0.18, at = 0, when = null, dest = null, ring = 0.9, bright = 1 } = {}) {
      const c = this.ctx; if (!c) return;
      const t = when != null ? when : c.currentTime + at, out = dest || this.sfx;
      // pick: 25 ms of band-passed noise at ~3× the note
      const s = c.createBufferSource(); s.buffer = this.noiseBuf;
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = Math.min(8000, f * 3); bp.Q.value = 1.2;
      const ng = c.createGain(); ng.gain.setValueAtTime(0.0001, t); ng.gain.exponentialRampToValueAtTime(vol * 0.5 * bright, t + 0.002); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
      s.connect(bp); bp.connect(ng); ng.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + 0.06);
      // string: triangle + sine, starting a touch sharp and dropping to pitch in 60 ms
      const o1 = c.createOscillator(), o2 = c.createOscillator(), g1 = c.createGain(), g2 = c.createGain();
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.7;
      lp.frequency.setValueAtTime(Math.min(12000, f * 8 * bright), t); lp.frequency.exponentialRampToValueAtTime(Math.max(200, f * 1.5), t + 0.35);
      o1.type = 'triangle'; o2.type = 'sine';
      [o1, o2].forEach(o => { o.frequency.setValueAtTime(f * 1.012, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.06); });
      g1.gain.setValueAtTime(0.0001, t); g1.gain.exponentialRampToValueAtTime(vol * 0.8, t + 0.003); g1.gain.exponentialRampToValueAtTime(0.0001, t + ring * 0.45);
      g2.gain.setValueAtTime(0.0001, t); g2.gain.exponentialRampToValueAtTime(vol * 0.7, t + 0.004); g2.gain.exponentialRampToValueAtTime(0.0001, t + ring);
      o1.connect(lp); lp.connect(g1); g1.connect(out); o2.connect(g2); g2.connect(out);
      o1.start(t); o2.start(t); o1.stop(t + ring + 0.05); o2.stop(t + ring + 0.05);
    },

    /* a music box / celesta: a pure sine with a bright inharmonic tine on top that dies fast, a soft
     * "tink" of noise at the strike and a long gentle ring */
    celesta(f, { vol = 0.18, at = 0, when = null, dest = null, ring = 1.1 } = {}) {
      const c = this.ctx; if (!c) return;
      const t = when != null ? when : c.currentTime + at, out = dest || this.sfx;
      const parts = [[1, 1, ring], [2.0, 0.28, ring * 0.5], [3.01, 0.22, ring * 0.22], [5.4, 0.08, 0.08]];
      for (const [m, v, d] of parts) {
        const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f * m, t);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * v, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.05);
      }
      const s = c.createBufferSource(); s.buffer = this.noiseBuf;
      const hp = c.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = Math.min(9000, f * 6); hp.Q.value = 2;
      const ng = c.createGain(); ng.gain.setValueAtTime(0.0001, t); ng.gain.exponentialRampToValueAtTime(vol * 0.25, t + 0.002); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);
      s.connect(hp); hp.connect(ng); ng.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + 0.05);
    },
    /* the season's song: note idx of the melody (looping), brighter on a long combo; Hoot's catches ring an octave up */
    songNote(idx, combo, air, helper) {
      if (!this.ctx || this.muted || !this.sfxOn || !this.running()) return;
      const m = ZONE_MUSIC[this.zone], song = SONGS[this.zone], n = m.root + 12 + song[((idx || 0) % song.length + song.length) % song.length] + (helper ? 12 : 0);
      const f = NOTE(n), v = helper ? 0.15 : 0.2;
      this.celesta(f, { vol: v, ring: 1.2 });
      this.pluck(f / 2, { vol: v * 0.25, ring: 0.5, bright: 0.5 });                         // a soft body under the bell
      if ((combo || 0) >= 5) this.celesta(f * 1.5, { vol: 0.05, at: 0.07, ring: 0.5 });      // a sparkly fifth on a long chain
      if (air) this.celesta(f * 2, { vol: 0.04, at: 0.05, ring: 0.3 });                      // caught in the air: a grace note
    },
    /* Hoot's soft "hoo-hoo": two breathy sine notes that sag a little in pitch */
    hoo(at, f0) {
      const c = this.ctx; if (!c) return;
      [[0, f0, 0.32], [0.38, f0 * 0.89, 0.46]].forEach(([dt, f, d]) => {
        const t = c.currentTime + at + dt, o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter();
        o.type = 'triangle'; lp.type = 'lowpass'; lp.frequency.value = f * 2.2;
        o.frequency.setValueAtTime(f * 0.94, t); o.frequency.linearRampToValueAtTime(f, t + 0.06); o.frequency.exponentialRampToValueAtTime(f * 0.9, t + d);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.11, t + 0.07); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(lp); lp.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + d + 0.05);
        this.noise(d * 0.8, { vol: 0.012, freq: f * 3, q: 1, at: at + dt });
      });
    },
    play(name, o = {}) {
      if (!this.ctx || this.muted || !this.sfxOn || !this.running()) return;
      const T = (f, d, p) => this.tone(f, d, p);
      switch (name) {
        case 'click': T(880, 0.06, { type: 'triangle', vol: 0.18 }); break;
        case 'start': [0, 4, 7, 12].forEach((sm, i) => this.celesta(NOTE(72 + sm), { vol: 0.16, at: i * 0.08, ring: 0.6 })); break;
        case 'step': this.noise(0.05, { vol: 0.012, freq: 420, q: 1.5, type: 'lowpass' }); break;   // a soft paw pat
        case 'pop': T(NOTE(84), 0.07, { type: 'sine', vol: 0.06, slideTo: NOTE(91) }); this.noise(0.04, { vol: 0.015, freq: 2400, q: 1 }); break;   // a note pops up
        case 'rumble': {   // Grammo's record crackles and the box creaks as he winds up
          for (let i = 0; i < 14; i++) this.noise(0.012, { vol: 0.03 + Math.random() * 0.03, freq: 2000 + Math.random() * 3000, q: 2, at: Math.random() * 0.8 });
          this.noise(0.8, { vol: 0.02, freq: 900, q: 0.6 });
          T(110, 0.5, { type: 'triangle', vol: 0.04, slideTo: 150, at: 0.2 });
          break;
        }
        case 'blow': {   // toot! a soft brass horn note + a puff of air
          const c = this.ctx, t = c.currentTime, o = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain();
          o.type = 'sawtooth'; o.frequency.setValueAtTime(NOTE(55), t); o.frequency.linearRampToValueAtTime(NOTE(57), t + 0.08);
          lp.type = 'lowpass'; lp.frequency.setValueAtTime(400, t); lp.frequency.exponentialRampToValueAtTime(1600, t + 0.1); lp.frequency.exponentialRampToValueAtTime(500, t + 0.4);
          g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
          o.connect(lp); lp.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + 0.5);
          this.noise(0.35, { vol: 0.06, freq: 1200, slideTo: 500, q: 0.5, at: 0.05 });
          [0, 1, 2].forEach(i => this.celesta(NOTE(84 + [0, 4, 7][i]), { vol: 0.04, at: 0.2 + i * 0.07, ring: 0.3 }));
          break;
        }
        case 'land': T(NOTE(93), 0.05, { type: 'sine', vol: 0.035 }); break;   // a soft "tink" on the roof
        case 'bounce': { const n = this.ctx.currentTime; if (n - (this._bT || 0) < 0.06) break; this._bT = n; T(NOTE(96), 0.04, { type: 'sine', vol: 0.02 }); break; }
        case 'hootIn': this.hoo(0, NOTE(64)); this.noise(0.4, { vol: 0.03, freq: 700, slideTo: 1500, q: 0.7 }); break;   // wing whoosh + hoo-hoo
        case 'hootOut': this.hoo(0, NOTE(67)); break;
        case 'comboEnd': if ((o.n || 0) >= 3) T(NOTE(76), 0.16, { type: 'triangle', vol: 0.05, slideTo: NOTE(71) }); break;
        case 'sootIn': this.noise(0.25, { vol: 0.04, freq: 500, slideTo: 200, q: 0.6 }); break;   // a soft chimney "pff"
        case 'sootHop': { const n = this.ctx.currentTime; if (n - (this._hT || 0) < 0.25) break; this._hT = n; T(300, 0.12, { type: 'sine', vol: 0.04, slideTo: 420 }); break; }   // a tiny "bwip"
        case 'pinch': this.noise(0.18, { vol: 0.1, freq: 800, slideTo: 250, q: 0.6 }); T(520, 0.22, { type: 'triangle', vol: 0.13, slideTo: 240, at: 0.05 }); T(300, 0.3, { type: 'sine', vol: 0.08, at: 0.12, slideTo: 420 }); break;   // "poof-boing"
        case 'cocoaPop': T(NOTE(79), 0.1, { type: 'triangle', vol: 0.08 }); T(NOTE(86), 0.12, { type: 'triangle', vol: 0.07, at: 0.08 }); break;
        case 'cocoa': this.noise(0.25, { vol: 0.04, freq: 600, slideTo: 1200, q: 1.2 }); [0, 4, 7].forEach((sm, i) => T(NOTE(79 + sm), 0.14, { type: 'sine', vol: 0.09, at: 0.25 + i * 0.06 })); break;   // slurp + yum
        case 'fade': [0, 1, 2].forEach(i => this.celesta(NOTE(96 - i * 3), { vol: 0.02, at: i * 0.05, ring: 0.2 })); break;   // the note twinkles away
        case 'level': [0, 4, 7, 12, 16, 19].forEach((sm, i) => this.celesta(NOTE(72 + sm), { vol: 0.13, at: i * 0.09, ring: 0.6 }));
          [0, 4, 7].forEach(sm => T(NOTE(84 + sm), 0.7, { type: 'sine', vol: 0.06, at: 0.6 })); break;
        case 'over': [12, 7, 4, 0].forEach((sm, i) => T(NOTE(67 + sm), 0.45, { type: 'sine', vol: 0.15, at: i * 0.22 })); T(NOTE(55), 1.0, { type: 'sine', vol: 0.06, at: 0.9, slideTo: NOTE(50) }); break;   // sleepy yawn
        case 'best': [0, 4, 7, 12, 16].forEach((sm, i) => T(NOTE(84 + sm), 0.3, { type: 'triangle', vol: 0.16, at: 0.6 + i * 0.08 })); break;
      }
    },

    // ---------- music ----------
    setLevel(zone, loop) { this.zone = ((zone || 0) % 4 + 4) % 4; this.loop = loop || 0; },
    _waveBed() {   // night air over the city: a very soft low hush that swells and ebbs (music bus)
      const c = this.ctx; if (!c || this._waves) return;
      const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260; f.Q.value = 0.4;
      const g = c.createGain(); g.gain.value = 0.016;
      const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.09; lg.gain.value = 0.014;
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
    _brush(t, vol, len) {   // a soft brush on a snare: band-passed noise swish
      const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noiseBuf;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 4200; f.Q.value = 0.7;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + (len || 0.09));
      s.connect(f); f.connect(g); g.connect(this.music); s.start(t, Math.random() * 0.5); s.stop(t + (len || 0.09) + 0.05);
    },
    _schedule() {
      const c = this.ctx; if (!c || !this._musicPlaying || c.state !== 'running') { this._next = null; return; }
      const m = ZONE_MUSIC[this.zone], spb = 60 / (m.bpm * (1 + Math.min(0.2, this.loop * 0.05)));
      if (this._next == null || this._next < c.currentTime) this._next = c.currentTime + 0.08;
      while (this._next < c.currentTime + 0.4) {
        const t = this._next, b = this._beat, bar = Math.floor(b / m.beats), inBar = b % m.beats;
        const chord = m.prog[bar % m.prog.length], sw = spb * 0.62;   // swung off-beat
        if (inBar === 0) {   // soft pad: the chord's upper tones
          chord.slice(1).forEach(sm => this.tone(NOTE(m.root - 12 + sm), spb * m.beats * 0.95, { type: 'sine', vol: 0.04, attack: 0.3, dest: this.music, when: t }));
        }
        // walking bass (pizzicato-ish): root, third, fifth, a passing tone; in 6/8 on beats 1 and 4
        if (m.beats === 4 || inBar % 3 === 0) {
          const walk = [chord[0], chord[1], chord[2], chord[2] + (bar % 2 ? 2 : -1)], bi = m.beats === 4 ? inBar : inBar / 3 * 2;
          this.pluck(NOTE(m.root - 24 + walk[bi % 4]), { vol: 0.11, dest: this.music, when: t, ring: spb * 1.1, bright: 0.35 });
        }
        if (m.brush) { if (inBar % 2 === 1) this._brush(t, 0.03, 0.14); this._brush(t + sw, 0.014); }
        else if (m.beats === 6) { if (inBar === 0 || inBar === 3) this._brush(t, 0.012, 0.2); }
        else if (inBar % 2 === 1) this._brush(t, 0.018, 0.12);
        // celesta sprinkles: a deterministic but varied walk on the season's scale
        const h = Math.sin(b * 12.9898 + this.zone * 78.233) * 43758.5453, r = h - Math.floor(h);
        if (r < 0.22) {
          const sc = m.scale, sm = sc[Math.floor(r * 997) % sc.length];
          this.celesta(NOTE(m.root + 12 + sm), { vol: 0.03, dest: this.music, when: t + (r < 0.1 ? sw : 0), ring: spb * 1.5 });
        }
        if (m.twinkle && inBar === 3 && bar % 2 === 1) this.celesta(NOTE(m.root + 24 + chord[2]), { vol: 0.02, dest: this.music, when: t + sw, ring: 0.5 });
        if (m.lights && inBar === 2) this.celesta(NOTE(m.root + 24 + chord[1]), { vol: 0.018, dest: this.music, when: t + sw, ring: 0.35 });
        if (m.wind && inBar === 0 && bar % 4 === 2) this.noise(spb * 3, { vol: 0.016, freq: 500, slideTo: 1400, q: 3, dest: this.music, at: Math.max(0, t - c.currentTime) });   // an autumn gust
        if (m.bell && r > 0.82) this.celesta(NOTE(m.root + 31), { vol: 0.022, dest: this.music, when: t + spb / 2, ring: spb * 2 });
        this._next += spb; this._beat++;
      }
    }
  };
  FRN.Audio = A;
})(window.FRN = window.FRN || {});
