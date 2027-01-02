/* KG.Audio (Mika's Garden Rocket) — every sound is synthesized with WebAudio (no files to license or download), DESIGN §7.
 * Rooftop isles rise up behind the shops (a leafy "fwoosh" + a rising chime), a right tap (a bright bloop), the rocket aims (an engine
 * sputter "pff-pff"), launch (a whoosh + a soft rumble rising), dock (a soft "pomf" + a wood knock), the other isles sink (a low
 * falling whoosh), wrong (a soft low "blub-wobble", never a buzzer), soft (a leaf tick), a thing pops into its lantern (pop +
 * ding), count pips rising, the loop-the-loop ("whee" gliding up and down), the firefly burst (a sparkly crackle + chimes), the
 * robin's call, the possum's whoop, the snowflakes' twinkle, the leaf wipe, Mika's giggle-growl.
 * Ambience per season: spring = birdsong, summer = bees + birds, autumn = a
 * leafy breeze + a far wind chime, winter = a quiet hush + a robin's trill; rain patter whenever it showers (KG.Audio.rain); a music bed per season of marimba (spring, summer) /
 * kalimba (autumn, winter), ducked under speech and under
 * the celebration (setFanfare).
 * Chain (skill rule — phones are quiet): sfx / music / amb → master (mute) → compressor (−18 dB, knee 12, 4:1, 4 ms,
 * 180 ms) → user volume × 1.6 makeup → speakers. iOS: unlock() inside the first touchend/click also switches the audio
 * session to 'playback' (media volume, plays with the side switch on). */
(function (KG) {
  'use strict';
  const NOTE = n => 440 * Math.pow(2, (n - 69) / 12);
  // gentle garden beds, all in C major so every reward chime fits: spring + summer marimba, autumn + winter kalimba
  const MUSIC = [
    { root: 60, tempo: 100, prog: [[0, 4, 7], [5, 9, 12], [-3, 0, 4], [7, 11, 14]], lead: 'marimba', swing: 0.08 },   // morning
    { root: 60, tempo: 108, prog: [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]], lead: 'marimba', swing: 0.06 },  // noon
    { root: 60, tempo: 90, prog: [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]], lead: 'kalimba', swing: 0.05 },    // sunset
    { root: 60, tempo: 80, prog: [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]], lead: 'kalimba', swing: 0 }       // night
  ];
  // the air under everything: [noise lowpass Hz, gain, LFO depth] — morning air, noon warm air, sunset breeze, still night
  const AMB = [[600, 0.012, 0.006], [700, 0.012, 0.005], [480, 0.016, 0.01], [420, 0.01, 0.005]];
  // a second bed: [band-pass Hz, gain] — noon has the soft cicada hum (a high band that wanders quickly), night a faint hiss
  const BED = [[2600, 0.0], [380, 0.01], [2600, 0.0], [3800, 0.0]];
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28];

  const A = {
    ctx: null, master: null, comp: null, user: null, sfx: null, music: null, amb: null, noiseBuf: null,
    sfxOn: true, musicOn: true, muted: false, ducked: false, volume: 1,
    mood: 0, _timer: null, _next: 0, _step: 0, _phrase: null, _playing: false, _hum: null, _lastPlay: {}, _bubT: 0, _fan: false,

    ensure() {
      if (this.ctx) return true;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try { this.ctx = new AC(); } catch (e) { return false; }
      const c = this.ctx;
      this.master = c.createGain(); this.master.gain.value = 1;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.18;
      this.comp = comp;   // exposed for QA (KG.debug.audio().comp)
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
      try { if (navigator.audioSession && navigator.audioSession.type !== 'playback' && navigator.audioSession.type !== 'play-and-record') navigator.audioSession.type = 'playback'; } catch (e) {}
      if (!this.ensure()) return;
      const c = this.ctx;
      if (c.state !== 'running') c.resume().catch(() => {});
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
      // music bed 0.22, ducked 0.07 under speech, 0.04 under the celebration (skill rule)
      const mv = this.musicOn && this._playing ? (this._fan ? 0.04 : this.ducked ? 0.07 : 0.22) : 0;
      this.music.gain.setTargetAtTime(mv, t, this.ducked || this._fan ? 0.08 : 0.5);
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
    /** the fruit sticks / the celebration: the bed steps back so the reward rings out */
    setFanfare(on) { if (this._fan !== !!on) { this._fan = !!on; this.apply(); } },

    /* ---------- ambience: a breathing bed of filtered noise + birds / bees / chimes now and then ---------- */
    _startHum() {
      if (!this.ctx || this._hum) return;
      const c = this.ctx;
      const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
      const am = AMB[this.mood] || AMB[0];
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = am[0]; f.Q.value = 0.5;
      const g = c.createGain(); g.gain.value = am[1];
      const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.11; lg.gain.value = am[2];
      lfo.connect(lg); lg.connect(g.gain);
      const lfo2 = c.createOscillator(), lg2 = c.createGain(); lfo2.frequency.value = 0.07; lg2.gain.value = 80;
      lfo2.connect(lg2); lg2.connect(f.frequency);
      s.connect(f); f.connect(g); g.connect(this.amb);
      // the second bed (noon cicadas): band-passed noise whose centre wanders quickly and whose level breathes slowly
      const bk = BED[this.mood] || BED[0];
      const bs = c.createBufferSource(); bs.buffer = this.noiseBuf; bs.loop = true; bs.playbackRate.value = 0.93;
      const bf = c.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = bk[0]; bf.Q.value = 0.9;
      const bf2 = c.createBiquadFilter(); bf2.type = 'highshelf'; bf2.frequency.value = 3000; bf2.gain.value = -10;
      const bg = c.createGain(); bg.gain.value = Math.max(0.0001, bk[1]);
      const blf = c.createOscillator(), blg = c.createGain(); blf.type = 'triangle'; blf.frequency.value = 7.3; blg.gain.value = 700;
      blf.connect(blg); blg.connect(bf.frequency);
      const blf2 = c.createOscillator(), blg2 = c.createGain(); blf2.frequency.value = 0.19; blg2.gain.value = bk[1] * 0.35;
      blf2.connect(blg2); blg2.connect(bg.gain);
      bs.connect(bf); bf.connect(bf2); bf2.connect(bg); bg.connect(this.amb);
      bs.start(); blf.start(); blf2.start();
      s.start(); lfo.start(); lfo2.start();
      this._hum = { s, lfo, lfo2, f, g, lg, bs, blf, blf2, bf, bg };
    },
    _stopHum() {
      const h = this._hum; if (!h) return;
      try { h.s.stop(); h.lfo.stop(); h.lfo2.stop(); h.bs.stop(); h.blf.stop(); h.blf2.stop(); } catch (e) {}
      this._hum = null;
    },
    /* call every frame (real seconds) */
    tick(dt) {
      if (!this.ctx || !this._playing || this.muted || !this.sfxOn) return;
      this._bubT -= dt || 0;
      if (this._bubT > 0) return;
      const rain = this.rain || 0;
      if (rain > 0.05 && Math.random() < 0.75) {   // a shower: soft pitter-patter on leaves and the shed roof
        this._bubT = 0.5 + Math.random() * 0.6;
        this.patter(0.02 + 0.03 * Math.min(1, rain));
        return;
      }
      if (this.mood === 0) {            // spring: birdsong in the garden trees
        this._bubT = 2.4 + Math.random() * 3.5;
        this.chirp(2400 + Math.random() * 1200, 2 + (Math.random() * 2 | 0), 0.035);
      } else if (this.mood === 1) {     // summer: a bee hums by, birds
        this._bubT = 4 + Math.random() * 4;
        if (Math.random() < 0.55) this.chirp(2800 + Math.random() * 800, 2, 0.02);
        else this.buzz(1.4, { vol: 0.018, dest: this.amb });
      } else if (this.mood === 2) {     // autumn: a breeze with leaves rustling, a far wind chime
        this._bubT = 3 + Math.random() * 3.5;
        if (Math.random() < 0.6) this.noise(2.0, { vol: 0.03, type: 'bandpass', f0: 900, f1: 2600, q: 0.7, attack: 0.7, dest: this.amb });
        else this.windChime(0.022);
      } else {                          // winter: a quiet snow hush, a robin's trill now and then
        this._bubT = 3 + Math.random() * 4;
        if (Math.random() < 0.5) this.trill(0.018);
        else this.jingle(0.012);
      }
    },
    patter(vol) { for (let i = 0; i < 6; i++) this.noise(0.04, { vol: vol * (0.5 + Math.random() * 0.5), type: 'bandpass', f0: 2500 + Math.random() * 3000, q: 2.5, attack: 0.002, at: Math.random() * 0.5, dest: this.amb }); },
    windChime(vol) { [84, 88, 91, 86].forEach((n, i) => this.tone(NOTE(n), 0.9, { type: 'sine', vol: vol * (0.6 + Math.random() * 0.4), at: i * 0.22 + Math.random() * 0.08, attack: 0.003, dest: this.amb })); },
    trill(vol) { for (let i = 0; i < 7; i++) this.tone(3200 + (i % 2) * 500, 0.05, { type: 'sine', vol, at: i * 0.06, slideTo: 3600, attack: 0.003, dest: this.amb }); },
    bikeBell(vol) { for (let i = 0; i < 2; i++) { this.tone(2350, 0.25, { type: 'sine', vol, at: i * 0.16, attack: 0.003, dest: this.amb }); this.tone(3520, 0.18, { type: 'sine', vol: vol * 0.4, at: i * 0.16, attack: 0.003, dest: this.amb }); } },
    chimeTune(vol) { [72, 76, 79, 76, 77, 74].forEach((n, i) => this.tone(NOTE(n + 12), 0.18, { type: 'triangle', vol, at: i * 0.2, attack: 0.005, dest: this.amb })); },
    tram(vol) { for (let i = 0; i < 2; i++) { this.tone(1046, 0.4, { type: 'sine', vol, at: i * 0.3, attack: 0.003, dest: this.amb }); this.tone(1568, 0.3, { type: 'sine', vol: vol * 0.5, at: i * 0.3, attack: 0.003, dest: this.amb }); } },
    jingle(vol) { for (let i = 0; i < 5; i++) this.tone(3000 + Math.random() * 900, 0.12, { type: 'sine', vol, at: i * 0.09 + Math.random() * 0.03, attack: 0.002, dest: this.amb }); },
    coo(vol) {
      const f = 380 + Math.random() * 60;
      this.tone(f, 0.32, { type: 'sine', vol, slideTo: f * 0.82, attack: 0.06, dest: this.amb });
      this.tone(f * 0.95, 0.42, { type: 'sine', vol: vol * 0.9, slideTo: f * 0.78, attack: 0.08, at: 0.42, dest: this.amb });
    },
    frog(vol) { for (let i = 0; i < 2; i++) this.tone(220 + Math.random() * 30, 0.09, { type: 'triangle', vol, slideTo: 160, attack: 0.01, at: i * 0.16, vib: 30, vibHz: 40, dest: this.amb }); },
    cricket(vol) { for (let i = 0; i < 6; i++) this.tone(4300 + (i % 2) * 120, 0.03, { type: 'sine', vol, at: i * 0.055, attack: 0.003, dest: this.amb }); },
    chirp(f, n, vol) { for (let i = 0; i < n; i++) this.tone(f * (1 + i * 0.06), 0.07, { type: 'sine', vol, at: i * 0.11, slideTo: f * 1.35, attack: 0.004, dest: this.amb }); },
    buzz(dur, { vol = 0.05, at = 0, dest = null } = {}) {
      const c = this.ctx; if (!c) return;
      const t = c.currentTime + at, o = c.createOscillator(), bp = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
      o.type = 'sawtooth'; o.frequency.value = 210; lfo.frequency.value = 9; lg.gain.value = 18; lfo.connect(lg); lg.connect(o.frequency);
      bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 2;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(bp); bp.connect(g); g.connect(dest || this.sfx);
      o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
    },

    /* ---------- building blocks ---------- */
    tone(freq, dur, { type = 'sine', vol = 0.3, at = 0, slideTo = null, attack = 0.006, dest = null, vib = 0, vibHz = 0 } = {}) {
      const c = this.ctx; if (!c) return;
      // partials above 0.45 × sampleRate are inaudible and out of the oscillator's nominal range (QA-F P3-2): skip / clamp
      const fmax = 0.45 * c.sampleRate;
      if (!(freq > 0) || freq >= fmax) return;
      if (slideTo) slideTo = Math.min(slideTo, fmax);
      const t = c.currentTime + at;
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      let l = null;
      if (vib) { l = c.createOscillator(); const lg = c.createGain(); l.frequency.value = vibHz || 12; lg.gain.value = vib; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + 0.05); }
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
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(attack, dur * 0.9));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(dest || this.sfx);
      s.start(t, Math.random()); s.stop(t + dur + 0.05);
    },
    bell(f, dur, { vol = 0.1, at = 0, dest = null } = {}) {
      this.tone(f, dur, { type: 'sine', vol, at, attack: 0.004, dest });
      this.tone(f * 2.76, dur * 0.5, { type: 'sine', vol: vol * 0.3, at, attack: 0.003, dest });
      this.tone(f * 5.4, dur * 0.2, { type: 'sine', vol: vol * 0.1, at, attack: 0.002, dest });
    },
    /* a glassy chime: a pure sine + an inharmonic shimmer partial, long soft tail */
    glass(f, dur, { vol = 0.14, at = 0, dest = null } = {}) {
      this.tone(f, dur, { type: 'sine', vol, at, attack: 0.003, dest });
      this.tone(f * 3.01, dur * 0.45, { type: 'sine', vol: vol * 0.22, at, attack: 0.002, dest });
      this.tone(f * 4.2, dur * 0.25, { type: 'sine', vol: vol * 0.08, at: at + 0.01, attack: 0.002, dest });
    },
    /* a marimba-ish mallet note: sine fundamental + a quick 4th harmonic "tok" */
    mallet(f, dur, { vol = 0.2, at = 0, dest = null } = {}) {
      this.tone(f, dur, { type: 'sine', vol, at, attack: 0.003, dest });
      this.tone(f * 4, Math.min(0.08, dur * 0.3), { type: 'sine', vol: vol * 0.22, at, attack: 0.002, dest });
      this.tone(f * 2, dur * 0.5, { type: 'triangle', vol: vol * 0.12, at, attack: 0.003, dest });
    },
    /* a kalimba pluck: a sine with a short metallic 5.9× tine partial and a fast decay */
    kalimba(f, dur, { vol = 0.14, at = 0, dest = null } = {}) {
      this.tone(f, dur, { type: 'sine', vol, at, attack: 0.002, dest });
      this.tone(f * 5.93, Math.min(0.06, dur * 0.2), { type: 'sine', vol: vol * 0.3, at, attack: 0.001, dest });
      this.tone(f * 2.01, dur * 0.35, { type: 'sine', vol: vol * 0.14, at, attack: 0.002, dest });
    },

    /* a ukulele-ish pluck: a triangle with a fast-decaying bright partial and a soft body */
    uke(f, dur, { vol = 0.12, at = 0, dest = null } = {}) {
      this.tone(f, dur, { type: 'triangle', vol, at, attack: 0.002, dest });
      this.tone(f * 2, dur * 0.4, { type: 'sine', vol: vol * 0.35, at, attack: 0.002, dest });
      this.tone(f * 3, Math.min(0.08, dur * 0.25), { type: 'sine', vol: vol * 0.15, at, attack: 0.001, dest });
    },
    play(name, opt = {}) {
      if (!this.ctx || this.muted || !this.sfxOn) return;
      const now = this.ctx.currentTime;
      const gap = { rise: 0.09, aim: 0.3, launch: 0.4, dock: 0.15, homeLand: 0.15, sink: 0.25, stone: 0.2, pip: 0.08, wrong: 0.18,
        squish: 0.15, soft: 0.08, lantern: 0.2, fireworks: 0.6, loop: 0.6, lift: 0.4, wipe: 0.5, giggle: 0.3, badge: 0.1,
        robin: 0.4, whoop: 0.4, twinkle: 0.3, sparkle: 0.08, puff: 0.06 }[name];
      if (gap && now - (this._lastPlay[name] || 0) < gap) return;   // staggered, never a buzz
      this._lastPlay[name] = now;
      const r = 1 + (Math.random() - 0.5) * 0.08;
      switch (name) {
        case 'rise': {   // an isle rises out of the treetops: a leafy "fwoosh" + a rising chime
          const k = 1 + 0.12 * (opt.i || 0);
          this.noise(0.32, { vol: 0.1, type: 'bandpass', f0: 600, f1: 1800, q: 0.9, attack: 0.05 });
          this.noise(0.18, { vol: 0.05, type: 'highpass', f0: 3200, q: 0.6, attack: 0.02, at: 0.04 });
          this.glass(NOTE(76) * k, 0.4, { vol: 0.08, at: 0.16 }); this.glass(NOTE(83) * k, 0.35, { vol: 0.06, at: 0.26 }); break; }
        case 'right':    // a right isle: a bright two-note bloop
          this.tone(520 * r, 0.12, { type: 'sine', vol: 0.24, slideTo: 880 * r, attack: 0.004 });
          this.bell(NOTE(84), 0.4, { vol: 0.12, at: 0.08 }); this.bell(NOTE(91), 0.45, { vol: 0.1, at: 0.16 }); break;
        case 'aim':      // the engine sputters: "pff-pff-pff"
          for (let i = 0; i < 3; i++) {
            this.noise(0.08, { vol: 0.1, type: 'bandpass', f0: 700 + i * 120, f1: 420, q: 1.2, attack: 0.006, at: i * 0.12 });
            this.tone(110 * r, 0.06, { type: 'triangle', vol: 0.08, slideTo: 80 * r, attack: 0.004, at: i * 0.12 });
          }
          break;
        case 'launch':   // lift-off: a whoosh + a soft rumble rising
          this.noise(0.9, { vol: 0.2, type: 'bandpass', f0: 380, f1: 2600, q: 0.8, attack: 0.05 });
          this.noise(1.1, { vol: 0.12, type: 'lowpass', f0: 140, f1: 420, q: 0.7, attack: 0.08 });
          this.tone(70 * r, 1.0, { type: 'triangle', vol: 0.16, slideTo: 150 * r, attack: 0.05, vib: 6, vibHz: 18 });
          this.tone(220 * r, 0.6, { type: 'sine', vol: 0.1, slideTo: 660 * r, attack: 0.02, at: 0.05 }); break;
        case 'lift':     // the finale lift-off from the stone: a lighter whoosh
          this.noise(0.6, { vol: 0.14, type: 'bandpass', f0: 420, f1: 2200, q: 0.8, attack: 0.04 });
          this.tone(90 * r, 0.6, { type: 'triangle', vol: 0.1, slideTo: 170 * r, attack: 0.04 }); break;
        case 'puff':     // a gentle exhaust puff (rare)
          this.noise(0.1, { vol: 0.04, type: 'lowpass', f0: 900, f1: 400, q: 0.7, attack: 0.01 }); break;
        case 'dock': case 'homeLand':   // touchdown: a soft "pomf" + a wood knock
          this.tone(150 * r, 0.18, { type: 'sine', vol: 0.3, slideTo: 85 * r, attack: 0.004 });
          this.noise(0.12, { vol: 0.08, type: 'lowpass', f0: 700, f1: 250, q: 0.7, attack: 0.003 });
          this.tone(620 * r, 0.06, { type: 'triangle', vol: 0.12, slideTo: 540 * r, attack: 0.002, at: 0.05 });
          this.tone(930 * r, 0.04, { type: 'sine', vol: 0.06, attack: 0.002, at: 0.05 }); break;
        case 'sink':     // the other isles sink back into the canopy: a low falling whoosh
          this.noise(0.6, { vol: 0.09, type: 'bandpass', f0: 1400, f1: 300, q: 0.8, attack: 0.04 });
          this.tone(300 * r, 0.5, { type: 'sine', vol: 0.06, slideTo: 140 * r, attack: 0.03 }); break;
        case 'stone':    // the visited isle shrinks to a glowing stepping stone: a soft chime
          this.glass(NOTE(91), 0.5, { vol: 0.06 }); break;
        case 'wrong':    // a soft low "blub-wobble" (the isle wobbles), never a buzzer
          this.tone(200 * r, 0.34, { type: 'sine', vol: 0.24, slideTo: 140 * r, attack: 0.01, vib: 20, vibHz: 9 });
          this.tone(320 * r, 0.1, { type: 'sine', vol: 0.08, slideTo: 520 * r, attack: 0.004, at: 0.06 }); break;
        case 'squish':   // the same isle again: only a small wobble
          this.tone(240 * r, 0.18, { type: 'sine', vol: 0.12, slideTo: 180 * r, attack: 0.008, vib: 16, vibHz: 10 }); break;
        case 'soft':     // a press on the sky / leaves: a little leaf tick
          this.noise(0.04, { vol: 0.08, type: 'bandpass', f0: 2600, q: 2, attack: 0.002 });
          this.tone(1500 * r, 0.05, { type: 'sine', vol: 0.06, slideTo: 2100 * r, attack: 0.002 }); break;
        case 'lantern':  // the thing pops into its lantern: pop + ding
          this.tone(300 * r, 0.07, { type: 'sine', vol: 0.2, slideTo: 720 * r, attack: 0.002 });
          this.noise(0.05, { vol: 0.06, type: 'bandpass', f0: 1800, q: 1.5, attack: 0.002 });
          this.bell(NOTE(88 + (opt.i || 0) * 2), 0.6, { vol: 0.13, at: 0.08 }); this.bell(NOTE(95 + (opt.i || 0) * 2), 0.45, { vol: 0.06, at: 0.12 }); break;
        case 'pip': {    // a strawberry / a lantern counted: pips rising up the scale
          const k = Math.min(opt.i || 1, 12), f = NOTE(72 + SCALE[Math.min(k - 1, SCALE.length - 1)]);
          this.tone(f, 0.16, { type: 'triangle', vol: 0.22, attack: 0.003 }); this.tone(f * 2, 0.08, { type: 'sine', vol: 0.07, attack: 0.002 }); break; }
        case 'loop':     // the loop-the-loop: "whee" gliding up and down
          this.tone(420 * r, 0.7, { type: 'sine', vol: 0.12, slideTo: 1100 * r, attack: 0.03, vib: 10, vibHz: 7 });
          this.tone(1100 * r, 0.7, { type: 'sine', vol: 0.1, slideTo: 480 * r, attack: 0.03, at: 0.7, vib: 10, vibHz: 7 });
          this.noise(1.3, { vol: 0.05, type: 'bandpass', f0: 600, f1: 1600, q: 0.8, attack: 0.3 }); break;
        case 'fireworks':// the firefly burst: a sparkly crackle + chimes
          for (let i = 0; i < 9; i++) this.noise(0.03, { vol: 0.07, type: 'highpass', f0: 3000 + Math.random() * 2500, q: 0.7, attack: 0.002, at: 0.05 + Math.random() * 0.6 });
          [0, 4, 7, 12, 16].forEach((n, i) => this.glass(NOTE(84 + n), 0.6, { vol: 0.07, at: 0.15 + i * 0.09 })); break;
        case 'sparkle':
          [0, 4, 7].forEach((n, i) => this.glass(NOTE(88 + n), 0.3, { vol: 0.05, at: i * 0.05 })); break;
        case 'wipe':     // the leaf wipe: a leafy airy whoosh
          this.noise(0.95, { vol: 0.12, type: 'bandpass', f0: 420, f1: 2400, q: 0.8, attack: 0.25 });
          this.noise(0.8, { vol: 0.06, type: 'bandpass', f0: 2600, f1: 1400, q: 1.2, attack: 0.3, at: 0.05 }); break;
        case 'robin':   // the robin's song: a bright little trill, then two sweet falling notes
          for (let i = 0; i < 6; i++) this.tone((2600 + (i % 2) * 420) * r, 0.055, { type: 'sine', vol: 0.16, slideTo: 3000 * r, attack: 0.004, at: i * 0.065 });
          this.tone(2300 * r, 0.22, { type: 'sine', vol: 0.18, slideTo: 1800 * r, attack: 0.01, at: 0.45, vib: 20, vibHz: 12 });
          this.tone(2100 * r, 0.26, { type: 'sine', vol: 0.16, slideTo: 1600 * r, attack: 0.01, at: 0.72, vib: 20, vibHz: 12 });
          break;
        case 'whoop':    // the possum's happy chatter: quick little squeaks "chit-chit-chit"
          for (let i = 0; i < 6; i++) this.tone((1500 + (i % 2) * 260) * r, 0.05, { type: 'triangle', vol: 0.12, slideTo: (1900 + (i % 2) * 200) * r, attack: 0.004, at: i * 0.075 });
          this.tone(900 * r, 0.22, { type: 'sine', vol: 0.08, slideTo: 1500 * r, attack: 0.02, at: 0.5 });
          break;
        case 'twinkle':  // the snowflakes: a soft high twinkle run
          [0, 7, 4, 12, 9].forEach((n, i) => this.glass(NOTE(91 + n), 0.35, { vol: 0.05, at: i * 0.07 })); break;
        case 'giggle':   // Mika giggles: a little "hee-hee" + two bouncy bunny hops ("boing, boing")
          for (let i = 0; i < 2; i++) this.tone(700 * r, 0.08, { type: 'triangle', vol: 0.08, slideTo: 600 * r, attack: 0.006, at: i * 0.12 });
          for (let i = 0; i < 2; i++) this.tone(320 * r, 0.14, { type: 'sine', vol: 0.1, slideTo: 640 * r, attack: 0.01, at: 0.3 + i * 0.18 }); break;
        case 'badge': this.tone(880 * r, 0.08, { vol: 0.1, slideTo: 1320 * r, attack: 0.002 }); this.tone(1320 * r, 0.1, { vol: 0.06, at: 0.07, attack: 0.002 }); break;
        case 'hint': [0, 4, 7, 12].forEach((n, i) => this.tone(NOTE(88 + n), 0.2, { vol: 0.09, at: i * 0.07 })); break;
        case 'star': this.tone(NOTE(84 + (opt.i || 0) * 4), 0.35, { type: 'triangle', vol: 0.2 }); this.tone(NOTE(96 + (opt.i || 0) * 4), 0.3, { vol: 0.08, at: 0.03 }); break;
        case 'level': [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => this.mallet(NOTE(67 + n), 0.45, { vol: 0.18, at: i * 0.08 })); break;
        case 'party':    // the session celebration: whooshes up, a marimba run, then bells
          for (let i = 0; i < 5; i++) this.tone((300 + i * 90) * r, 0.1, { type: 'sine', vol: 0.1, slideTo: (700 + i * 120) * r, attack: 0.003, at: i * 0.07 });
          [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => this.mallet(NOTE(72 + n), 0.5, { vol: 0.16, at: 0.1 + i * 0.09 }));
          [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => this.bell(NOTE(84 + n), 0.7, { vol: 0.09, at: 0.9 + i * 0.1 })); break;
        case 'chapter': [0, 7, 12].forEach((n, i) => this.bell(NOTE(79 + n), 0.9, { vol: 0.11, at: i * 0.12 })); break;
        case 'click': this.tone(900, 0.05, { vol: 0.12, slideTo: 1300 }); break;
        case 'gentle': this.tone(520 * r, 0.16, { vol: 0.1, slideTo: 400 * r }); break;   // a Talk answer that is not it
        case 'talkRight': [0, 4, 7, 12].forEach((n, i) => this.kalimba(NOTE(76 + n), 0.35, { vol: 0.2, at: i * 0.08 })); break;
        case 'listen': this.tone(NOTE(81), 0.12, { vol: 0.16 }); this.tone(NOTE(88), 0.12, { vol: 0.16, at: 0.1 }); break;
      }
    },

    setMood(i) {
      i = ((i % 4) + 4) % 4;
      if (i === this.mood && this._phrase) return;
      this.mood = i;
      this._phrase = this._makePhrase(i);
      const h = this._hum, am = AMB[i];
      if (h && this.ctx) {
        const t = this.ctx.currentTime, bk = BED[i];
        h.f.frequency.setTargetAtTime(am[0], t, 1); h.g.gain.setTargetAtTime(am[1], t, 1); h.lg.gain.setTargetAtTime(am[2], t, 1);
        h.bf.frequency.setTargetAtTime(bk[0], t, 1); h.bg.gain.setTargetAtTime(Math.max(0.0001, bk[1]), t, 1);
      }
      this.apply();
    },
    _makePhrase(i) {
      let seed = 5150 + i * 733;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const notes = []; let deg = 4;
      for (let bar = 0; bar < 4; bar++) for (let s = 0; s < 8; s++) {
        // gentle: notes mostly on the beats, small steps, a held note at the end of the phrase
        const rest = (s % 2 === 1 && rnd() < 0.65) || (bar === 3 && s >= 5);
        deg = Math.max(1, Math.min(8, deg + (rnd() < 0.5 ? -1 : 1) * (rnd() < 0.2 ? 2 : 1)));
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
        const sw = this._step % 2 === 1 ? eighth * m.swing : 0;
        this._playStep(this._step, this._next + sw, m, eighth);
        this._next += eighth;
        this._step = (this._step + 1) % 32;
      }
    },
    _playStep(step, t, m, eighth) {
      if (!this.musicOn) return;
      const bar = Math.floor(step / 8), s = step % 8, chord = m.prog[bar % m.prog.length];
      const at = Math.max(0, t - this.ctx.currentTime), D = this.music;
      // a soft bass on 1 and 5, a rolled chord on 3 and 7 (no drums: a calm, floaty bed)
      if (s === 0 || s === 4) this.tone(NOTE(m.root - 12 + chord[s === 0 ? 0 : 2] - (s === 4 ? 12 : 0)), eighth * 2.2, { type: 'sine', vol: 0.2, at, dest: D, attack: 0.01 });
      if (s === 2 || s === 6) chord.forEach((n, j) => this.tone(NOTE(m.root + n), eighth * 1.4, { type: 'triangle', vol: 0.035, at: at + j * 0.03, dest: D, attack: 0.006 }));
      const deg = this._phrase[step];
      if (deg != null) {
        const f = NOTE(m.root + 12 + SCALE[deg]);
        if (m.lead === 'uke') this.uke(f, eighth * 2, { vol: 0.12, at, dest: D });
        else if (m.lead === 'kalimba') this.kalimba(f, eighth * 2, { vol: 0.12, at, dest: D });
        else if (m.lead === 'bell') this.bell(f * 2, eighth * 3, { vol: 0.045, at, dest: D });
        else this.mallet(f, eighth * 1.8, { vol: 0.11, at, dest: D });
      }
    }
  };
  A.SOUNDS = ['rise', 'right', 'aim', 'launch', 'lift', 'puff', 'dock', 'homeLand', 'sink', 'stone', 'wrong', 'squish', 'soft', 'lantern',
    'pip', 'loop', 'fireworks', 'sparkle', 'wipe', 'robin', 'whoop', 'twinkle', 'giggle', 'badge', 'hint', 'star', 'level', 'party',
    'chapter', 'click', 'gentle', 'talkRight', 'listen'];
  KG.Audio = A;
})(window.KG = window.KG || {});
