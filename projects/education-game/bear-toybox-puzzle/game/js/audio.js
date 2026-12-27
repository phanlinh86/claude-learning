/* TB.Audio (Lulu's Toy Box Puzzle) — every sound is synthesized with WebAudio (no files to license or download).
 * Toy room: the toy chest's lid creaks open with a jack-in-the-box "boing" + a music-box "ting", the pieces pop out "pop-pop"
 * and land on the rug with a wooden "tok"; a piece lifted off the rug = a wooden tok + a little note in its own colour, back on
 * the rug = a soft tok; the lid "thunk" at the round end; a soft drag swish (rate-limited), the snap wooden "clack" + sparkle
 * chime, a button "pop" per counted button, the wrong "boing", the page turn "fwip", the star token "whee" + a toy pop + jingle,
 * Lulu's happy "hooray" (formant synth), the wind-up mouse's "tick-tick" + "squeak", the toy hippo's "pfoo" + bubble pops and the
 * music-box finale; ambience: birds outside in the morning, a soft breeze + far birds at noon, first crickets at sunset,
 * crickets + a soft clock tick at night; a music-box / celesta tune per mood (night = a slow lullaby), ducked under speech. */
(function (TB) {
  'use strict';
  const NOTE = n => 440 * Math.pow(2, (n - 69) / 12);
  // one pentatonic "home" note per answer colour, so each piece has its own voice on pickup / snap
  const COLOR_NOTE = { red: 72, orange: 74, yellow: 76, green: 79, blue: 81, purple: 84, pink: 86 };
  const MUSIC = [
    { root: 65, tempo: 104, prog: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]], lead: 'box' },       // morning: F, a bright music box
    { root: 67, tempo: 112, prog: [[0, 4, 7], [5, 9, 12], [-3, 0, 4], [7, 11, 14]], lead: 'marimba' },  // noon: G, a skipping toy marimba
    { root: 62, tempo: 92, prog: [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]], lead: 'bell' },      // sunset: D, warm celesta bells
    { root: 60, tempo: 72, prog: [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]], lead: 'box' }       // night: C, a slow lullaby music box
  ];
  // ambience per mood: [noise lowpass Hz, bed gain, LFO depth] — a faint room air (the birds / crickets carry it), a soft breeze at noon
  // a breathing wind when breezy, a soft steady rain hiss in the rain
  const AMB = [[600, 0.008, 0.003], [760, 0.022, 0.018], [600, 0.008, 0.003], [500, 0.006, 0.002]];   // a quiet room: a faint air bed, a soft breeze at noon
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  const SCALE_C = [0, 0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19];

  const A = {
    ctx: null, master: null, comp: null, user: null, sfx: null, music: null, amb: null, noiseBuf: null,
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
      this.comp = comp;   // exposed for QA (TB.debug.audio().comp)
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
      // the amb bus: the season bed + birds / bells, a little lower under speech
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

    /* ---------- street ambience: a breathing bed of filtered noise (louder wind in autumn) + birds / bells now and then ---------- */
    _startHum() {
      if (!this.ctx || this._hum) return;
      const c = this.ctx;
      const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
      const am = AMB[this.mood] || AMB[0];
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = am[0]; f.Q.value = 0.5;
      const g = c.createGain(); g.gain.value = am[1];
      const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.13; lg.gain.value = am[2];
      lfo.connect(lg); lg.connect(g.gain);
      const lfo2 = c.createOscillator(), lg2 = c.createGain(); lfo2.frequency.value = 0.07; lg2.gain.value = 80;
      lfo2.connect(lg2); lg2.connect(f.frequency);
      s.connect(f); f.connect(g); g.connect(this.amb);
      s.start(); lfo.start(); lfo2.start();
      this._hum = { s, lfo, lfo2, f, g, lg };
    },
    _stopHum() {
      const h = this._hum; if (!h) return;
      try { h.s.stop(); h.lfo.stop(); h.lfo2.stop(); } catch (e) {}
      this._hum = null;
    },
    /* call every frame (real seconds): birds (morning / noon), a breeze (noon), crickets (sunset / night) + a clock tick (night) */
    tick(dt) {
      if (!this.ctx || !this._playing || this.muted || !this.sfxOn) return;
      this._bubT -= dt || 0;
      if (this._bubT > 0) return;
      if (this.mood === 3 || this.mood === 2) {   // sunset / night: a cricket outside the window (night: + a soft clock tick)
        this._bubT = (this.mood === 3 ? 1.6 : 3.2) + Math.random() * 2.5;
        const f = 4200 + Math.random() * 500, n = 3 + (Math.random() * 3 | 0);
        for (let i = 0; i < n; i++) this.tone(f, 0.035, { type: 'sine', vol: 0.014, at: i * 0.07, attack: 0.004, dest: this.amb });
        if (this.mood === 3 && Math.random() < 0.6) for (let i = 0; i < 2; i++) this.tone(2400, 0.012, { type: 'triangle', vol: 0.012, at: 0.6 + i * 0.5, attack: 0.001, dest: this.amb });
      } else if (this.mood === 1 && Math.random() < 0.35) {   // noon: a soft breeze through the open window
        this._bubT = 5 + Math.random() * 4;
        this.noise(1.6, { vol: 0.03, type: 'bandpass', f0: 380, f1: 1000, q: 0.6, attack: 0.6, dest: this.amb });
      } else {                        // a bird outside: a little "tsee-tsee" trill or a two-note "too-wee" whistle
        this._bubT = 3.5 + Math.random() * 5;
        const f = 2600 + Math.random() * 900;
        if (Math.random() < 0.55) {
          const n = 3 + (Math.random() * 4 | 0);
          for (let i = 0; i < n; i++) this.tone(f * (1 + 0.04 * (i % 2)), 0.06, { type: 'sine', vol: 0.018, at: i * 0.085, slideTo: f * 1.25, attack: 0.008, dest: this.amb });
        } else {
          this.tone(f * 0.62, 0.16, { type: 'sine', vol: 0.02, slideTo: f * 0.7, attack: 0.02, dest: this.amb });
          this.tone(f * 0.8, 0.22, { type: 'sine', vol: 0.02, at: 0.2, slideTo: f * 1.05, attack: 0.02, dest: this.amb });
        }
      }
    },
    /* a buzzy voiced hum: a buzzy voice (saw + square) through two vowel formants, pitch gliding up — "ooh" (formants ≈ 380 /
     * 900 Hz) or "aah" (≈ 850 / 1300 Hz) */
    voiced(at = 0, f0 = 420, f1 = 640, dur = 0.22, vowel = 'oo', vol = 0.24) {
      const c = this.ctx; if (!c) return;
      const t = c.currentTime + at, F = vowel === 'aa' ? [850, 1300] : vowel === 'ee' ? [320, 2300] : [380, 900];
      const o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), mix = c.createGain();
      o.type = 'sawtooth'; o2.type = 'triangle';
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.6); o.frequency.exponentialRampToValueAtTime(f1 * 0.92, t + dur);
      o2.frequency.setValueAtTime(f0, t); o2.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.6); o2.frequency.exponentialRampToValueAtTime(f1 * 0.92, t + dur);
      const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 7; vg.gain.value = f0 * 0.02; vib.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency);
      mix.gain.value = 1; o.connect(mix); const g2 = c.createGain(); g2.gain.value = 0.8; o2.connect(g2); g2.connect(mix);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.03);
      g.gain.setValueAtTime(vol, t + dur * 0.65); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      F.forEach((fr, i) => { const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fr; bp.Q.value = 5; mix.connect(bp); const bg = c.createGain(); bg.gain.value = i ? 0.6 : 1.4; bp.connect(bg); bg.connect(g); });
      g.connect(this.sfx);
      o.start(t); o2.start(t); vib.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05); vib.stop(t + dur + 0.05);
    },
    /* a low plucked rope "twang" (a damped string with a little pitch sag) */
    /* a hollow wooden "tok" (block on a rug): a short pitched knock + a click of noise */
    tok(at = 0, vol = 0.15, r = 1) {
      this.tone(520 * r, 0.06, { type: 'triangle', vol, slideTo: 380 * r, at, attack: 0.001 });
      this.tone(1040 * r, 0.03, { type: 'sine', vol: vol * 0.35, at, attack: 0.001 });
      this.noise(0.03, { vol: vol * 0.35, type: 'bandpass', f0: 1800, q: 1.5, at, attack: 0.001 });
    },
    twang(f = 130, vol = 0.16, at = 0) {
      this.tone(f, 0.38, { type: 'triangle', vol, at, slideTo: f * 0.9, attack: 0.003 });
      this.tone(f * 2.01, 0.22, { type: 'sine', vol: vol * 0.35, at, slideTo: f * 1.8, attack: 0.003 });
      this.noise(0.03, { vol: vol * 0.25, type: 'lowpass', f0: 900, q: 0.7, at, attack: 0.002 });
    },
    /* a wooden clothes peg snapping shut: two dry woody clicks */
    clip(vol = 0.2, at = 0) {
      this.noise(0.025, { vol, type: 'bandpass', f0: 2300, q: 5, at, attack: 0.001 });
      this.noise(0.03, { vol: vol * 0.8, type: 'bandpass', f0: 1500, q: 5, at: at + 0.045, attack: 0.001 });
      this.tone(520, 0.05, { type: 'sine', vol: vol * 0.4, at: at + 0.045, slideTo: 380, attack: 0.001 });
    },
    /* the balloon tug's little bell: a friendly "ding-ding" */
    horn(at = 0) {
      this.bell(NOTE(84), 0.6, { vol: 0.12, at }); this.bell(NOTE(81), 0.8, { vol: 0.12, at: at + 0.2 });
    },
    /* the balloon burner: a soft breathy "fwoosh" */
    burner(at = 0, dur = 0.55) {
      this.noise(dur, { vol: 0.11, type: 'bandpass', f0: 500, f1: 900, q: 0.8, at, attack: 0.08 });
      this.noise(dur * 0.8, { vol: 0.05, type: 'lowpass', f0: 300, q: 0.7, at, attack: 0.05 });
    },
    /* one bubble "bloop": a sine whose pitch rises fast (the classic bubble resonance) */
    bubble(at = 0, vol = 0.12, dest = null) {
      const f = 380 + Math.random() * 520;
      this.tone(f, 0.07 + Math.random() * 0.05, { type: 'sine', vol, at, slideTo: f * (1.8 + Math.random() * 0.8), attack: 0.004, dest });
    },
    /* a soft bell: sine + an inharmonic partial, long decay */
    bell(f, dur, { vol = 0.1, at = 0, dest = null } = {}) {
      this.tone(f, dur, { type: 'sine', vol, at, attack: 0.004, dest });
      this.tone(f * 2.76, dur * 0.5, { type: 'sine', vol: vol * 0.3, at, attack: 0.003, dest });
      this.tone(f * 5.4, dur * 0.2, { type: 'sine', vol: vol * 0.1, at, attack: 0.002, dest });
    },
    /* Lulu's trumpet: a sawtooth through a lowpass whose cutoff opens with the note (brassy "blat"), a little vibrato */
    brass(f, dur, { vol = 0.2, at = 0, dest = null } = {}) {
      const c = this.ctx; if (!c) return;
      const t = c.currentTime + at;
      const o = c.createOscillator(), o2 = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain();
      const vib = c.createOscillator(), vg = c.createGain();
      o.type = 'sawtooth'; o2.type = 'square'; o.frequency.setValueAtTime(f * 0.94, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
      o2.frequency.setValueAtTime(f * 0.5, t);
      vib.frequency.value = 5.5; vg.gain.value = f * 0.012; vib.connect(vg); vg.connect(o.frequency);
      lp.type = 'lowpass'; lp.Q.value = 2; lp.frequency.setValueAtTime(400, t); lp.frequency.exponentialRampToValueAtTime(2600, t + 0.06);
      lp.frequency.exponentialRampToValueAtTime(900, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.03);
      g.gain.setValueAtTime(vol, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      const g2 = c.createGain(); g2.gain.value = 0.35;
      o.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(dest || this.sfx);
      o.start(t); o2.start(t); vib.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05); vib.stop(t + dur + 0.05);
    },
    /* a ukulele-ish pluck: a triangle + a quick bright saw transient, fast decay */
    pluck(f, dur, { vol = 0.12, at = 0, dest = null } = {}) {
      this.tone(f, dur, { type: 'triangle', vol, at, attack: 0.002, dest });
      this.tone(f * 2, Math.min(0.12, dur * 0.4), { type: 'sawtooth', vol: vol * 0.12, at, attack: 0.001, dest });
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

    play(name, opt = {}) {
      if (!this.ctx || this.muted || !this.sfxOn) return;
      const now = this.ctx.currentTime;
      const gap = { clip: 0.05, plink: 0.15, pop: 0.05, whoosh: 0.08, swish: 0.28, bubbles: 0.12, pat: 0.25, poof: 0.06, flutter: 0.15, count: 0.08, hop: 0.06, chime: 0.05, whee: 0.5, shloop: 0.2, fluff: 0.06, clunk: 0.2, peep: 0.2, oink: 0.3, tractor: 1, toot: 0.6 }[name];
      if (gap && now - (this._lastPlay[name] || 0) < gap) return;   // staggered, never a buzz
      this._lastPlay[name] = now;
      const r = 1 + (Math.random() - 0.5) * 0.08;
      const cn = NOTE(COLOR_NOTE[opt.color] || 76);
      switch (name) {
        case 'pickup':   // lifted off the rug: a wooden "tok" + a little pop in the piece's own note + a soft rug swish
          this.tok(0, 0.14, 1.1 * r);
          this.noise(0.12, { vol: 0.04, type: 'lowpass', f0: 1600, f1: 600, q: 0.6, attack: 0.01 });
          this.tone(cn * 0.5 * r, 0.1, { type: 'sine', vol: 0.22, slideTo: cn * 1.2 * r, attack: 0.003, at: 0.03 });
          this.tone(cn * r, 0.16, { type: 'triangle', vol: 0.09, at: 0.09 }); break;
        case 'fluff':    // back on the rug, standing: a soft wooden tok + a little fuzz
          this.tok(0, opt.soft ? 0.09 : 0.15, 0.9 * r);
          this.noise(0.1, { vol: opt.soft ? 0.03 : 0.05, type: 'lowpass', f0: 1200, f1: 500, q: 0.6, attack: 0.006 }); break;
        case 'chest':    // the toy chest: a lid creak, a jack-in-the-box "boing" and a music-box "ting-ting"
          this.tone(220, 0.22, { type: 'sawtooth', vol: 0.03, slideTo: 300, attack: 0.03 });
          this.noise(0.2, { vol: 0.03, type: 'bandpass', f0: 900, f1: 1500, q: 3, attack: 0.03 });
          this.tone(190, 0.38, { type: 'triangle', vol: 0.2, slideTo: 560, at: 0.12 }); this.tone(380, 0.28, { vol: 0.06, at: 0.16, slideTo: 260 });
          this.bell(NOTE(88), 0.6, { vol: 0.1, at: 0.4 }); this.bell(NOTE(93), 0.7, { vol: 0.09, at: 0.55 }); break;
        case 'piecePop': this.tone((480 + Math.random() * 120) * r, 0.07, { vol: 0.12, slideTo: 980 * r, attack: 0.002 }); this.noise(0.04, { vol: 0.04, type: 'highpass', f0: 2500, q: 0.7 }); break;   // a piece pops out of the chest
        case 'tok': this.tok(0, opt.vol || 0.15, r * (0.9 + Math.random() * 0.2)); break;   // a wooden piece lands on the rug
        case 'thunk':    // the lid closes: a low wooden thunk + a tiny latch click, then a happy hop
          this.tone(110, 0.16, { type: 'sine', vol: 0.22, slideTo: 70, attack: 0.002 }); this.noise(0.08, { vol: 0.06, type: 'lowpass', f0: 900, q: 0.8 });
          this.clip(0.12, 0.08); this.tone(330, 0.12, { vol: 0.08, slideTo: 620, type: 'triangle', at: 0.25 }); break;
        case 'lidSoft': this.tone(150, 0.1, { type: 'sine', vol: 0.1, slideTo: 100, attack: 0.002 }); break;   // the lid closes softly after the pieces are out
        case 'mouse':    // the wind-up mouse: tick-tick-tick of its key, then a squeak (two when it spins)
          for (let i = 0; i < 6; i++) this.tone(3000, 0.012, { type: 'square', vol: 0.03, at: i * 0.07, attack: 0.001 });
          for (let i = 0; i < (opt.flap ? 2 : 1); i++) this.tone(1800 * r, 0.12, { type: 'sine', vol: 0.12, slideTo: 2600 * r, at: 0.45 + i * 0.22, attack: 0.005 });
          break;
        case 'spout':    // the toy hippo bubble machine: a soft "pfooo" spout + a happy low "mm"
          this.noise(0.5, { vol: 0.1, type: 'bandpass', f0: 900, f1: 2400, q: 0.8, attack: 0.02 });
          this.tone(170 * r, 0.35, { type: 'sine', vol: 0.12, slideTo: 230 * r, attack: 0.04, at: 0.1 }); break;
        case 'clip': this.clip(opt.soft ? 0.12 : 0.2); break;   // (kept) a woody click
        case 'zip':      // the pieces slide in along the washing line: a rope "zzzip" with little clicks
          this.noise(0.75, { vol: 0.09, type: 'bandpass', f0: 700, f1: 2600, q: 1.4, attack: 0.08 });
          for (let i = 0; i < 9; i++) this.noise(0.02, { vol: 0.04, type: 'bandpass', f0: 1800 + i * 120, q: 3, at: 0.05 + i * 0.07 * (1 - i * 0.04), attack: 0.002 });
          this.twang(NOTE(45), 0.08, 0.7); break;
        case 'plink':    // a rain drop falls off a hanging piece
          this.tone((1500 + Math.random() * 500) * r, 0.09, { type: 'sine', vol: 0.07, slideTo: 2300 * r, attack: 0.002, at: 0.18 });
          this.tone(900 * r, 0.05, { type: 'sine', vol: 0.03, at: 0.2, attack: 0.002 }); break;
        case 'swish': this.noise(0.18, { vol: 0.05, type: 'bandpass', f0: 700, f1: 1900, q: 0.9, attack: 0.04 }); break;   // drag swish
        case 'snap':     // the wooden clack into the tray: two woody clicks + a low thunk, then a sparkle chime in the piece's note
          this.noise(0.03, { vol: 0.26, type: 'bandpass', f0: 2600, q: 4, attack: 0.001 });
          this.noise(0.035, { vol: 0.22, type: 'bandpass', f0: 1700, q: 4, at: 0.07, attack: 0.001 });
          this.tone(200 * r, 0.1, { type: 'sine', vol: 0.26, at: 0.07, slideTo: 120, attack: 0.002 });
          [0, 4, 7, 12].forEach((n, i) => this.tone(cn * Math.pow(2, n / 12), 0.32, { type: 'sine', vol: 0.1, at: 0.14 + i * 0.06, attack: 0.004 }));
          this.tone(cn * 4, 0.3, { type: 'sine', vol: 0.03, at: 0.36 }); break;
        case 'count': { const k = Math.min(opt.i || 1, 12); const f = NOTE(SCALE_C[k] + 72); this.mallet(f, 0.4, { vol: 0.26 }); this.tone(f * 2, 0.25, { vol: 0.08, at: 0.03 }); this.tone(f * 3.01, 0.18, { type: 'triangle', vol: 0.05, at: 0.01 }); break; }   // a button 'pop'
        case 'hm':       // the near miss: a curious rising two-note "hm?"
          this.tone(NOTE(67), 0.16, { type: 'triangle', vol: 0.16, attack: 0.02 });
          this.tone(NOTE(72), 0.22, { type: 'triangle', vol: 0.16, at: 0.16, slideTo: NOTE(74), attack: 0.02 }); break;
        case 'boing': this.tone(180 * r, 0.42, { type: 'triangle', vol: 0.24, slideTo: 520 * r }); this.tone(360 * r, 0.3, { type: 'sine', vol: 0.08, at: 0.05, slideTo: 260 * r }); break;
        case 'whoosh': this.noise(0.3, { vol: 0.09, type: 'bandpass', f0: 1800, f1: 500, q: 0.9, attack: 0.03 }); break;   // the piece glides home
        case 'swoosh':   // (kept) a soft slide
          this.noise(0.55, { vol: 0.12, type: 'bandpass', f0: 300, f1: 1400, q: 0.7, attack: 0.12 }); break;
        case 'paper':    // the painting is set on the easel: a soft papery swish + a little rising note
          this.noise(0.5, { vol: 0.09, type: 'bandpass', f0: 1600, f1: 3600, q: 0.9, attack: 0.06 });
          this.tone(NOTE(67), 0.3, { type: 'sine', vol: 0.05, at: 0.35, slideTo: NOTE(74) }); break;
        case 'fwip':     // the page turns
          this.noise(0.45, { vol: 0.12, type: 'bandpass', f0: 3400, f1: 1400, q: 0.8, attack: 0.03 });
          this.noise(0.08, { vol: 0.05, type: 'highpass', f0: 2600, q: 0.7, at: 0.38, attack: 0.004 }); break;
        case 'whee':     // the star token flies: a slide whistle up and a little down
          this.tone(520 * r, 0.42, { type: 'sine', vol: 0.12, slideTo: 1400 * r, attack: 0.03 });
          this.tone(1400 * r, 0.2, { type: 'sine', vol: 0.06, at: 0.4, slideTo: 1100 * r, attack: 0.01 }); break;
        case 'plant':    // the star token lands and a new toy pops up in the parade: a pop, "tok-tok-tok" + a jingle
          this.tone(260 * r, 0.09, { type: 'sine', vol: 0.2, slideTo: 520 * r, attack: 0.003 });
          for (let i = 0; i < 3; i++) { this.tone((600 + i * 90) * r, 0.05, { type: 'triangle', vol: 0.12, at: 0.12 + i * 0.1, attack: 0.001 });
            this.noise(0.025, { vol: 0.06, type: 'bandpass', f0: 1800, q: 4, at: 0.12 + i * 0.1, attack: 0.001 }); }
          [0, 4, 7, 12, 16].forEach((n, i) => this.bell(NOTE(76 + n), 0.5, { vol: 0.06, at: 0.18 + i * 0.09 })); break;
        case 'chime': { const k = (opt.i || 0) % SCALE.length; this.bell(NOTE(76 + SCALE[k]), 0.7, { vol: 0.09 }); break; }   // finale: one parade toy hops and chimes
        case 'grow':     // the giant music box rises from behind the shelf: a warm swell
          this.noise(0.9, { vol: 0.07, type: 'bandpass', f0: 300, f1: 1400, q: 0.7, attack: 0.3 });
          this.tone(NOTE(55), 0.9, { type: 'triangle', vol: 0.08, slideTo: NOTE(67), attack: 0.2 }); break;
        case 'bloom':    // the music box opens and the gold star rosette springs out: a boing, a music-box run, a bright fanfare
          this.tone(200, 0.3, { type: 'triangle', vol: 0.14, slideTo: 600 });
          [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => this.mallet(NOTE(72 + n), 0.45, { vol: 0.17, at: i * 0.07 }));
          [0, 7, 12].forEach((n, i) => this.bell(NOTE(84 + n), 0.9, { vol: 0.07, at: 0.5 + i * 0.12 }));
          this.brass(NOTE(72), 0.16, { vol: 0.12, at: 0.55 }); this.brass(NOTE(79), 0.45, { vol: 0.14, at: 0.72 }); break;
        case 'hop': this.tone(330 * r, 0.12, { vol: 0.12, slideTo: 620 * r, type: 'triangle' }); break;
        case 'ooh':      // Lulu's happy "hoo-ray!": a voiced "hoo" then a rising "ray", then a giggle
          this.voiced(0, 420 * r, 520 * r, 0.2, 'oo'); this.voiced(0.24, 600 * r, 900 * r, 0.34, 'ee', 0.2);
          this.voiced(0.66, 640 * r, 700 * r, 0.08, 'ee', 0.12); this.voiced(0.78, 640 * r, 700 * r, 0.08, 'ee', 0.12); break;
        case 'shloop':   // the chick: a wet "shloop" (tucking into its shell: shorter, then a tiny pop)
          this.noise(opt.tuck ? 0.22 : 0.4, { vol: 0.08, type: 'lowpass', f0: 1400, f1: 300, q: 2.5, attack: 0.02 });
          this.tone(620 * r, opt.tuck ? 0.18 : 0.32, { type: 'sine', vol: 0.09, slideTo: 230 * r, attack: 0.01 });
          if (opt.tuck) this.tone(700 * r, 0.06, { type: 'sine', vol: 0.09, at: 0.2, slideTo: 1100 * r, attack: 0.002 }); break;
        case 'flutter': for (let i = 0; i < 6; i++) this.noise(0.05, { vol: 0.07, type: 'bandpass', f0: 1100, q: 1, at: i * 0.07, attack: 0.01 }); break;
        case 'pop': this.tone(520 * r, 0.08, { vol: 0.16, slideTo: 1100 * r, attack: 0.002 }); this.noise(0.03, { vol: 0.06, type: 'highpass', f0: 3000, q: 0.7 }); break;   // a bubble pops
        case 'bubbles': for (let i = 0; i < (opt.n || 3); i++) this.bubble(i * 0.08, 0.1); break;
        case 'poof': this.noise(0.2, { vol: 0.1, type: 'lowpass', f0: 1400, f1: 400, q: 0.7, attack: 0.01 }); this.tone(700 * r, 0.1, { vol: 0.06, slideTo: 1200 * r }); break;
        case 'complete': [0, 4, 7, 12, 16].forEach((n, i) => this.mallet(NOTE(72 + n), 0.35, { vol: 0.18, at: i * 0.07 })); break;   // the picture is done
        case 'alive':    // the picture comes alive: a shimmering swish + a rising arpeggio
          this.noise(0.5, { vol: 0.1, type: 'bandpass', f0: 600, f1: 3200, q: 0.7, attack: 0.08 });
          [0, 4, 7, 11, 14].forEach((n, i) => this.bell(NOTE(79 + n), 0.5, { vol: 0.07, at: 0.08 + i * 0.07 })); break;
        case 'stepDone': [0, 4, 7].forEach((n, i) => this.mallet(NOTE(79 + n), 0.3, { vol: 0.15, at: i * 0.07 })); break;
        case 'soft': this.tone(500 * r, 0.16, { vol: 0.1, slideTo: 380 * r }); break;
        case 'pat':   // a press on empty space / the board: a gentle muffled pat, no words
          this.tone(210 * r, 0.12, { type: 'sine', vol: 0.14, slideTo: 150 * r, attack: 0.004 });
          this.noise(0.06, { vol: 0.05, type: 'lowpass', f0: 700, q: 0.7 }); break;
        case 'hint': [0, 4, 7, 12].forEach((n, i) => this.tone(NOTE(88 + n), 0.2, { vol: 0.1, at: i * 0.07 })); break;
        case 'star': this.tone(NOTE(84 + (opt.i || 0) * 4), 0.35, { type: 'triangle', vol: 0.22 }); this.tone(NOTE(96 + (opt.i || 0) * 4), 0.3, { vol: 0.09, at: 0.03 }); break;
        case 'level': [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => this.mallet(NOTE(67 + n), 0.45, { vol: 0.2, at: i * 0.08 })); break;
        case 'fanfare':
          [[0, 0], [4, .14], [7, .28], [12, .42], [7, .62], [12, .76], [16, .9]].forEach(([n, t]) => {
            this.mallet(NOTE(72 + n), 0.5, { vol: 0.2, at: t }); this.tone(NOTE(60 + n), 0.4, { type: 'triangle', vol: 0.14, at: t });
          });
          this.brass(NOTE(72), 0.18, { vol: 0.14, at: 1.15 }); this.brass(NOTE(79), 0.5, { vol: 0.16, at: 1.35 });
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
      const h = this._hum, am = AMB[i];
      if (h && this.ctx) { const t = this.ctx.currentTime; h.f.frequency.setTargetAtTime(am[0], t, 1); h.g.gain.setTargetAtTime(am[1], t, 1); h.lg.gain.setTargetAtTime(am[2], t, 1); }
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
        if (m.lead === 'uke') this.pluck(f, eighth * 1.6, { vol: 0.12, at, dest: D });
        else if (m.lead === 'bell') this.bell(f * 2, eighth * 3, { vol: 0.06, at, dest: D });
        else if (m.lead === 'box') { this.tone(f * 2, eighth * 2.4, { type: 'sine', vol: 0.08, at, dest: D, attack: 0.003 }); this.tone(f * 4.02, eighth, { type: 'sine', vol: 0.018, at, dest: D, attack: 0.003 }); }
        else this.mallet(f, eighth * 1.8, { vol: 0.12, at, dest: D });
      }
    }
  };
  TB.Audio = A;
})(window.TB = window.TB || {});
