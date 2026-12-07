/* TC.Audio (Tobi's Chalk Dots) — every sound is synthesized with WebAudio (no files to license or download).
 * Chalk scratch (band-passed noise with a gritty amplitude flutter, as long as the line grows), a dry dot "tik", a connect
 * chime that climbs with every line, a friendly boing, a soft "hm" for not-yet, the closing whoosh, the reveal shimmer
 * glissando, the sponge swish, alive sounds per kind (beep-beep, hop boings, flutter, float whoosh, glow chime), pigeon coo,
 * ladybug buzz + "wheee" whistle, a soft distant city hum (birds in the morning, crickets at night), and a marimba /
 * music-box loop per time of day (ducked while Tobi speaks).
 * Chain: sfx / music / amb → master (mute) → compressor → user volume × 1.6 makeup → speakers (phones are quiet).
 * iOS: call unlock() inside the first touchend/click (it also switches the audio session to 'playback'). */
(function (TC) {
  'use strict';
  const NOTE = n => 440 * Math.pow(2, (n - 69) / 12);
  const MUSIC = [
    { root: 62, tempo: 96, prog: [[0, 4, 7], [5, 9, 12], [-3, 0, 4], [7, 11, 14]], lead: 'marimba' },   // morning: D, light marimba
    { root: 65, tempo: 108, prog: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]], lead: 'marimba' },  // noon: F, bright
    { root: 60, tempo: 88, prog: [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]], lead: 'box' },        // sunset: C, warm music box
    { root: 67, tempo: 76, prog: [[0, 4, 7], [-5, -1, 2], [-3, 0, 4], [-7, -3, 0]], lead: 'box' }        // night: G, slow lullaby music box
  ];
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  const SCALE_C = [0, 0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19];

  const A = {
    ctx: null, master: null, user: null, sfx: null, music: null, amb: null, noiseBuf: null,
    sfxOn: true, musicOn: true, muted: false, ducked: false, volume: 1,
    mood: 0, _timer: null, _next: 0, _step: 0, _phrase: null, _playing: false, _hum: null, _lastPlay: {}, _bubT: 0,

    ensure() {
      if (this.ctx) return true;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try { this.ctx = new AC(); } catch (e) { return false; }
      const c = this.ctx;
      this.master = c.createGain(); this.master.gain.value = 1;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.18;
      this.user = c.createGain(); this.user.gain.value = this.volume * 1.6;
      this.master.connect(comp); comp.connect(this.user); this.user.connect(c.destination);
      this.sfx = c.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.master);
      this.music = c.createGain(); this.music.gain.value = 0; this.music.connect(this.master);
      this.amb = c.createGain(); this.amb.gain.value = 0; this.amb.connect(this.master);
      const len = c.sampleRate * 2;
      this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.apply();
      return true;
    },
    unlock() {
      // iOS: use the media channel (media volume, plays with the side switch on) instead of the quiet ambient one
      try { if (navigator.audioSession && navigator.audioSession.type !== 'playback' && navigator.audioSession.type !== 'play-and-record') navigator.audioSession.type = 'playback'; } catch (e) {}
      if (!this.ensure()) return;
      const c = this.ctx;
      if (c.state !== 'running') c.resume().catch(() => {});
      // iOS needs a sound started inside the gesture: play one silent sample
      try { const b = c.createBuffer(1, 1, 22050), s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(0); } catch (e) {}
    },
    suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); },
    resume() { if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); },
    apply() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.master.gain.setTargetAtTime(this.muted ? 0 : 1, t, 0.03);
      this.user.gain.setTargetAtTime(Math.max(0, Math.min(1, this.volume)) * 1.6, t, 0.03);
      this.sfx.gain.setTargetAtTime(this.sfxOn ? 0.9 : 0, t, 0.03);
      const mv = this.musicOn && this._playing ? (this.ducked ? 0.07 : 0.2) : 0;
      this.music.gain.setTargetAtTime(mv, t, this.ducked ? 0.08 : 0.5);
      // the amb bus: the street hum + far birds / crickets, a little lower under speech
      this.amb.gain.setTargetAtTime(this.sfxOn && this._playing ? (this.ducked ? 0.5 : 1) : 0, t, 0.3);
    },
    setVolume(v) { this.setOptions({ volume: v }); },
    setOptions({ sfx, music, muted, volume }) {
      if (volume !== undefined) this.volume = Math.max(0, Math.min(1, +volume || 0));
      if (sfx !== undefined) this.sfxOn = sfx;
      if (music !== undefined) this.musicOn = music;
      if (muted !== undefined) this.muted = muted;
      this.apply();
    },
    duck(on) { if (this.ducked !== !!on) { this.ducked = !!on; this.apply(); } },

    /* ---------- street ambience: a slow low city hum (filtered noise, breathing) ---------- */
    _startHum() {
      if (!this.ctx || this._hum) return;
      const c = this.ctx;
      const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260; f.Q.value = 0.6;
      const g = c.createGain(); g.gain.value = 0.05;
      const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.11; lg.gain.value = 0.025;
      lfo.connect(lg); lg.connect(g.gain);
      const lfo2 = c.createOscillator(), lg2 = c.createGain(); lfo2.frequency.value = 0.07; lg2.gain.value = 80;
      lfo2.connect(lg2); lg2.connect(f.frequency);
      s.connect(f); f.connect(g); g.connect(this.amb);
      s.start(); lfo.start(); lfo2.start();
      this._hum = { s, lfo, lfo2 };
    },
    _stopHum() {
      const h = this._hum; if (!h) return;
      try { h.s.stop(); h.lfo.stop(); h.lfo2.stop(); } catch (e) {}
      this._hum = null;
    },
    /* call every frame (real seconds): far-away birds (morning / noon), a bike bell, crickets at night */
    tick(dt) {
      if (!this.ctx || !this._playing || this.muted || !this.sfxOn) return;
      this._bubT -= dt || 0;
      if (this._bubT > 0) return;
      this._bubT = 3 + Math.random() * 5;
      if (this.mood === 3) {   // night: a few soft crickets
        for (let i = 0; i < 3; i++) this.tone(4200 + Math.random() * 300, 0.05, { type: 'sine', vol: 0.025, at: i * 0.09, dest: this.amb });
      } else if (this.mood === 0 || Math.random() < 0.4) {   // a little bird far away
        const f = 2400 + Math.random() * 900;
        for (let i = 0; i < 2 + (Math.random() * 2 | 0); i++) this.tone(f, 0.07, { type: 'sine', vol: 0.03, at: i * 0.13, slideTo: f * 1.3, dest: this.amb });
      } else this.tone(520, 0.12, { type: 'triangle', vol: 0.012, at: 0, dest: this.amb }), this.tone(415, 0.16, { type: 'triangle', vol: 0.012, at: 0.14, dest: this.amb });   // a far-away bike bell / horn
    },
    tone(freq, dur, { type = 'sine', vol = 0.3, at = 0, slideTo = null, attack = 0.006, dest = null } = {}) {
      const c = this.ctx; if (!c) return;
      const t = c.currentTime + at;
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(dest || this.sfx);
      o.start(t); o.stop(t + dur + 0.05);
    },
    noise(dur, { vol = 0.2, at = 0, type = 'bandpass', f0 = 1200, f1 = null, q = 1.2, dest = null, attack = 0.012 } = {}) {
      const c = this.ctx; if (!c) return;
      const t = c.currentTime + at;
      const s = c.createBufferSource(); s.buffer = this.noiseBuf;
      const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
      f.frequency.setValueAtTime(f0, t);
      if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(dest || this.sfx);
      s.start(t, Math.random()); s.stop(t + dur + 0.05);
    },
    /* a marimba-ish mallet note: sine fundamental + a quick 4th harmonic "tok" */
    mallet(f, dur, { vol = 0.2, at = 0, dest = null } = {}) {
      this.tone(f, dur, { type: 'sine', vol, at, attack: 0.003, dest });
      this.tone(f * 4, Math.min(0.08, dur * 0.3), { type: 'sine', vol: vol * 0.22, at, attack: 0.002, dest });
      this.tone(f * 2, dur * 0.5, { type: 'triangle', vol: vol * 0.12, at, attack: 0.003, dest });
    },

    /* chalk on slate: band-passed noise whose loudness flutters (gritty AM) for T seconds, with a squeaky top */
    scratch(T, { vol = 0.16, at = 0, f0 = 2600 } = {}) {
      const c = this.ctx; if (!c) return;
      const t = c.currentTime + at, dur = Math.max(0.08, T);
      const s = c.createBufferSource(); s.buffer = this.noiseBuf;
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.4;
      bp.frequency.setValueAtTime(f0 * (0.9 + Math.random() * 0.2), t); bp.frequency.linearRampToValueAtTime(f0 * 1.25, t + dur);
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
      const env = c.createGain(); env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(vol, t + 0.015); env.gain.setValueAtTime(vol, t + dur * 0.8);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.04);
      const am = c.createGain(); am.gain.value = 0.55;                           // the grit: 30–55 Hz flutter
      const lfo = c.createOscillator(), lg = c.createGain(); lfo.type = 'square'; lfo.frequency.value = 30 + Math.random() * 25; lg.gain.value = 0.45;
      lfo.connect(lg); lg.connect(am.gain);
      s.connect(bp); bp.connect(hp); hp.connect(am); am.connect(env); env.connect(this.sfx);
      s.start(t, Math.random()); s.stop(t + dur + 0.08); lfo.start(t); lfo.stop(t + dur + 0.08);
      this.tone(3400 + Math.random() * 600, Math.min(0.06, dur * 0.4), { type: 'sine', vol: vol * 0.12, at: at + 0.01 });   // a tiny squeak
    },
    play(name, opt = {}) {
      if (!this.ctx || this.muted || !this.sfxOn) return;
      const now = this.ctx.currentTime;
      const gap = { pop: 0.05, tik: 0.035, hop: 0.06, pat: 0.25, scratch: 0.03, dust: 0.08, buzz: 0.3 }[name];
      if (gap && now - (this._lastPlay[name] || 0) < gap) return;   // staggered, never a buzz
      this._lastPlay[name] = now;
      const r = 1 + (Math.random() - 0.5) * 0.08;
      switch (name) {
        case 'pop': this.tone(520 * r, 0.09, { vol: 0.14, slideTo: 880 * r }); break;
        case 'tik':   // a dot pops onto the board: a dry chalky tick + a tiny pitched "tok"
          this.noise(0.03, { vol: 0.12, type: 'highpass', f0: 3000, q: 0.7, attack: 0.002 });
          this.tone((opt.decoy ? 980 : 1240) * r, 0.05, { type: 'triangle', vol: 0.08, attack: 0.002, slideTo: (opt.decoy ? 760 : 1500) * r }); break;
        case 'scratch': this.scratch(opt.T || 0.28, { vol: opt.drag ? 0.12 : 0.16 }); break;
        case 'connect': {   // the line reached the dot: a bright mallet chime that climbs with every line of the shape
          const k = Math.max(0, Math.min((opt.n || 1) - 1, SCALE_C.length - 1)), f = NOTE(72 + SCALE_C[k]);
          this.mallet(f, 0.4, { vol: 0.22 }); this.tone(f * 2, 0.25, { vol: 0.07, at: 0.03 }); break;
        }
        case 'count': { const k = Math.min(opt.i || 1, 12); const f = NOTE(SCALE_C[k] + 72); this.mallet(f, 0.4, { vol: 0.26 }); this.tone(f * 2, 0.25, { vol: 0.08, at: 0.03 }); break; }
        case 'boing': this.tone(180 * r, 0.42, { type: 'triangle', vol: 0.24, slideTo: 520 * r }); this.tone(360 * r, 0.3, { type: 'sine', vol: 0.08, at: 0.05, slideTo: 260 * r }); break;
        case 'notYet':   // a soft, curious "hm?" — two gentle hummed notes, the second a little higher
          this.tone(330 * r, 0.16, { type: 'sine', vol: 0.12, attack: 0.03 }); this.tone(392 * r, 0.2, { type: 'sine', vol: 0.1, at: 0.15, attack: 0.03 }); break;
        case 'soft': this.tone(500 * r, 0.16, { vol: 0.1, slideTo: 380 * r }); break;                 // already / drag cancelled
        case 'pat':   // a long press (world 'soft' event): a gentle muffled pat, no words
          this.tone(210 * r, 0.12, { type: 'sine', vol: 0.14, slideTo: 150 * r, attack: 0.004 });
          this.noise(0.06, { vol: 0.05, type: 'lowpass', f0: 700, q: 0.7 }); break;
        case 'hint': [0, 4, 7, 12].forEach((n, i) => this.tone(NOTE(88 + n), 0.2, { vol: 0.1, at: i * 0.07 })); break;
        case 'close':   // the closing line: an airy whoosh rising, then a little "ding" when the shape is whole
          this.noise(Math.max(0.3, opt.T || 0.45), { vol: 0.1, type: 'bandpass', f0: 500, f1: 2600, q: 0.9, attack: 0.05 });
          this.scratch(opt.T || 0.45, { vol: 0.1, at: 0.02 });
          this.mallet(NOTE(84), 0.5, { vol: 0.16, at: (opt.T || 0.45) + 0.02 }); break;
        case 'reveal':   // the picture blooms: a shimmering glissando up a pentatonic scale + a sparkle wash
          [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24].forEach((n, i) => this.tone(NOTE(72 + n), 0.35, { type: 'sine', vol: 0.085, at: i * 0.055, attack: 0.01 }));
          this.noise(0.9, { vol: 0.04, type: 'highpass', f0: 5000, q: 0.5, attack: 0.25 });
          this.tone(NOTE(96), 0.8, { type: 'triangle', vol: 0.04, at: 0.5, slideTo: NOTE(103) }); break;
        case 'wipe':   // the damp sponge: a soft swish sweeping across
          this.noise(Math.max(0.3, opt.T || 0.6), { vol: 0.11, type: 'bandpass', f0: 380, f1: 1100, q: 0.8, attack: 0.08 });
          this.noise(Math.max(0.3, opt.T || 0.6) * 0.8, { vol: 0.04, type: 'lowpass', f0: 500, q: 0.6, at: 0.1 }); break;
        case 'dust': this.noise(0.12, { vol: 0.05, type: 'highpass', f0: 4200, q: 0.6, attack: 0.005 }); break;   // a puff of chalk dust
        case 'alive': {   // the picture comes alive — a sound per kind, then a happy arpeggio
          const k = opt.kind;
          if (k === 'drive') {   // beep-beep + a little engine purr
            [0, 0.22].forEach(at => { this.tone(523, 0.14, { type: 'square', vol: 0.07, at }); this.tone(659, 0.14, { type: 'square', vol: 0.05, at }); });
            this.tone(70, 1.1, { type: 'sawtooth', vol: 0.05, at: 0.4, slideTo: 140 });
          } else if (k === 'hop') { for (let i = 0; i < 3; i++) this.tone(300, 0.14, { type: 'triangle', vol: 0.16, at: 0.1 + i * 0.32, slideTo: 640 }); }
          else if (k === 'fly') { for (let i = 0; i < 8; i++) this.noise(0.05, { vol: 0.07, type: 'bandpass', f0: 900, q: 1, at: i * 0.09 }); this.tone(2600, 0.08, { vol: 0.05, at: 0.5, slideTo: 3200 }); }
          else if (k === 'float') this.noise(0.9, { vol: 0.1, type: 'bandpass', f0: 300, f1: 1400, q: 0.7, attack: 0.2 });
          else [0, 4, 7, 11, 14, 19].forEach((n, i) => this.tone(NOTE(84 + n), 0.5, { type: 'sine', vol: 0.1, at: i * 0.06 }));   // glow
          [0, 4, 7, 12].forEach((n, i) => this.mallet(NOTE(76 + n), 0.3, { vol: 0.14, at: 0.3 + i * 0.08 }));
          break;
        }
        case 'hop': this.tone(330 * r, 0.12, { vol: 0.12, slideTo: 620 * r, type: 'triangle' }); break;   // a hop
        case 'pigeon': this.noise(0.25, { vol: 0.05, type: 'lowpass', f0: 600, q: 0.6 }); this.tone(320, 0.2, { type: 'sine', vol: 0.1, at: 0.1, slideTo: 280, attack: 0.03 }); break;   // flutter + a coo
        case 'coo':   // a pigeon: two soft low "coo-oo"s
          [0, 0.34].forEach(at => { this.tone(330, 0.26, { type: 'sine', vol: 0.2, at, slideTo: 280, attack: 0.03 }); this.tone(660, 0.2, { type: 'sine', vol: 0.04, at, slideTo: 560 }); });
          this.noise(0.2, { vol: 0.04, type: 'lowpass', f0: 600, q: 0.6, at: 0.7 }); break;   // + a wing flutter
        case 'buzz': {   // ladybug wings: a short buzzing hum (a sawtooth wobbling around 150 Hz through a band-pass)
          const c = this.ctx, t = c.currentTime, d = opt.T || 0.5;
          const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain();
          o.type = 'sawtooth'; o.frequency.value = 150; l.frequency.value = 18; lg.gain.value = 18; l.connect(lg); lg.connect(o.frequency);
          f.type = 'bandpass'; f.frequency.value = 600; f.Q.value = 1.2;
          g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.07, t + 0.04); g.gain.setValueAtTime(0.07, t + d * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
          o.connect(f); f.connect(g); g.connect(this.sfx); o.start(t); l.start(t); o.stop(t + d + 0.05); l.stop(t + d + 0.05);
          break;
        }
        case 'wheee':   // a slide-whistle "wheee!": a sine sliding up and gently back
          this.tone(700, 0.45, { type: 'sine', vol: 0.12, slideTo: 1900, attack: 0.03 });
          this.tone(1900, 0.3, { type: 'sine', vol: 0.08, at: 0.42, slideTo: 1300 }); break;
        case 'chime': [0, 4, 7, 11, 14, 19].forEach((n, i) => this.tone(NOTE(84 + n), 0.4, { type: 'sine', vol: 0.11, at: 0.25 + i * 0.05 })); break;
        case 'star': this.tone(NOTE(84 + (opt.i || 0) * 4), 0.35, { type: 'triangle', vol: 0.22 }); this.tone(NOTE(96 + (opt.i || 0) * 4), 0.3, { vol: 0.09, at: 0.03 }); break;
        case 'level': [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => this.mallet(NOTE(67 + n), 0.45, { vol: 0.2, at: i * 0.08 })); break;
        case 'fanfare':
          [[0, 0], [4, .14], [7, .28], [12, .42], [7, .62], [12, .76], [16, .9]].forEach(([n, t]) => {
            this.mallet(NOTE(72 + n), 0.5, { vol: 0.2, at: t }); this.tone(NOTE(60 + n), 0.4, { type: 'triangle', vol: 0.14, at: t });
          });
          [0, 2, 4, 7, 9, 12].forEach((n, i) => this.tone(NOTE(84 + n), 0.3, { type: 'sine', vol: 0.06, at: 1.2 + i * 0.07 }));
          break;
        case 'chapter': [0, 7, 12].forEach((n, i) => this.mallet(NOTE(79 + n), 0.8, { vol: 0.14, at: i * 0.12 })); break;
        case 'click': this.tone(900, 0.05, { vol: 0.14, slideTo: 1300 }); break;
        case 'talkRight': [0, 4, 7, 12].forEach((n, i) => this.mallet(NOTE(76 + n), 0.3, { vol: 0.22, at: i * 0.08 })); break;
        case 'listen': this.tone(NOTE(81), 0.12, { vol: 0.18 }); this.tone(NOTE(88), 0.12, { vol: 0.18, at: 0.1 }); break;
      }
    },

    setMood(i) {
      i = ((i % 4) + 4) % 4;
      if (i === this.mood && this._phrase) return;
      this.mood = i;
      this._phrase = this._makePhrase(i);
      this.apply();
    },
    _makePhrase(i) {
      let seed = 5151 + i * 733;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const notes = []; let deg = 4;
      for (let bar = 0; bar < 4; bar++) for (let s = 0; s < 8; s++) {
        const rest = (s % 2 === 1 && rnd() < 0.55) || (bar === 3 && s >= 5);
        deg = Math.max(1, Math.min(8, deg + Math.round((rnd() - 0.5) * 3)));
        notes.push(rest ? null : deg);
      }
      return notes;
    },
    startMusic() {
      if (!this.ensure()) return;
      if (!this._phrase) this._phrase = this._makePhrase(this.mood);
      this._playing = true;
      this._startHum();
      if (!this._timer) { this._next = this.ctx.currentTime + 0.15; this._step = 0; this._timer = setInterval(() => this._schedule(), 40); }
      this.apply();
    },
    stopMusic() {
      this._playing = false;
      if (this._timer) { clearInterval(this._timer); this._timer = null; }
      this.apply();
      setTimeout(() => { if (!this._playing) this._stopHum(); }, 900);
    },
    _schedule() {
      const c = this.ctx; if (!c) return;
      if (c.state !== 'running') { this._next = c.currentTime + 0.1; return; }
      const m = MUSIC[this.mood];
      const eighth = 60 / m.tempo / 2;
      while (this._next < c.currentTime + 0.2) {
        this._playStep(this._step, this._next, m, eighth);
        this._next += eighth;
        this._step = (this._step + 1) % 32;
      }
    },
    _playStep(step, t, m, eighth) {
      if (!this.musicOn) return;
      const bar = Math.floor(step / 8), s = step % 8, chord = m.prog[bar];
      const at = Math.max(0, t - this.ctx.currentTime), D = this.music;
      if (s === 0 || s === 4) this.tone(NOTE(m.root - 12 + chord[0]), eighth * 3, { vol: 0.26, at, dest: D, attack: 0.01 });   // soft bass
      if (s === 2 || s === 6) chord.forEach(n => this.tone(NOTE(m.root + n), eighth * 1.4, { vol: 0.05, at, dest: D, attack: 0.008 }));
      const deg = this._phrase[step];
      if (deg != null) {
        const f = NOTE(m.root + 12 + SCALE[deg]);
        if (m.lead === 'box') { this.tone(f * 2, eighth * 2.4, { type: 'sine', vol: 0.08, at, dest: D, attack: 0.003 }); this.tone(f * 4.02, eighth, { type: 'sine', vol: 0.018, at, dest: D, attack: 0.003 }); }
        else this.mallet(f, eighth * 1.8, { vol: 0.12, at, dest: D });
      }
    }
  };
  TC.Audio = A;
})(window.TC = window.TC || {});
