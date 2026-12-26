/* KB.Audio (Bubu's Bakery Delivery) — every sound is synthesized with WebAudio (no files to license or download), DESIGN §7.
 * Moon-rover sounds: road lamps light up (chimes), dome pop, roll-out whirr, hatch pssh + ting, electric hum while the rover drives
 * (setDrive), sugar-bump bonk, fork ting, brake squeak, door creak-ding, deliver ta-da, heart bloops, soft boing-boing for a
 * wrong house, reverse beep-beep, rover beeps + Bubu's fox yip (honk), sparkle fizz, robot beep-boop, shooting-star song.
 * Ambience: a warm oven hum (the old "brook" node, low-passed) + a soft kitchen clock tick + the season outside.
 * (Older notes from the river game below describe the shared building blocks.)
 * Stones rise out of the brook (a soft "plop" + bubbles), Nim hops (a springy "boing", pitch up) and lands (a wooden-stone
 * "tok" + a water "plip"), splash, wrong (a soft low "blub-wobble", never a buzzer), ahead (a tiny bloop), a soft tap on the
 * water (plink), count pips rising, curl ("whirr"), the fruit sticks on his spines (a soft "pomf" + crunch), uncurl ("ta-da"
 * sparkle), the wipe (an airy whoosh), autumn gusts, the fish splash, the frog croak, snow twinkles, Nim's giggle.
 * Ambience = a gentle brook (band-passed babbling noise) + per season: spring birds, summer insects, autumn wind, winter soft
 * chimes; a music bed per season of kalimba / marimba plucks, ducked under speech and under the celebration (setFanfare).
 * Chain (skill rule — phones are quiet): sfx / music / amb → master (mute) → compressor (−18 dB, knee 12, 4:1, 4 ms,
 * 180 ms) → user volume × 1.6 makeup → speakers. iOS: unlock() inside the first touchend/click also switches the audio
 * session to 'playback' (media volume, plays with the side switch on). */
(function (KB) {
  'use strict';
  const NOTE = n => 440 * Math.pow(2, (n - 69) / 12);
  // gentle beds, all in C major pentatonic-ish so every reward chime fits
  const MUSIC = [
    { root: 60, tempo: 100, prog: [[0, 4, 7], [5, 9, 12], [-3, 0, 4], [7, 11, 14]], lead: 'kalimba', swing: 0.08 },  // sunny morning: kalimba
    { root: 60, tempo: 108, prog: [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]], lead: 'marimba', swing: 0.1 },   // breezy day: bouncy marimba
    { root: 60, tempo: 84, prog: [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]], lead: 'marimba', swing: 0.05 },    // rainy afternoon: cosy, slower
    { root: 60, tempo: 80, prog: [[0, 4, 7], [5, 9, 12], [-3, 0, 4], [-5, -1, 2]], lead: 'bell', swing: 0 }           // rainbow evening: music-box bells
  ];
  // season air under the brook: [noise lowpass Hz, gain, LFO depth] — spring air, a summer breeze, autumn wind, still winter
  const AMB = [[600, 0.012, 0.006], [700, 0.028, 0.022], [2400, 0.03, 0.006], [420, 0.01, 0.005]];   // sunny air · breezy wind · rain hiss (window) · still evening
  // the brook itself: [band-pass Hz, gain] per season (winter: quieter, under the ice rims)
  const BROOK = [[260, 0.022], [240, 0.02], [250, 0.022], [230, 0.026]];   // the oven hum (band-passed noise, low)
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
      this.comp = comp;   // exposed for QA (KB.debug.audio().comp)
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
      // the brook: band-passed noise whose centre wanders quickly (babbling water) and whose level breathes slowly
      const bk = BROOK[this.mood] || BROOK[0];
      const bs = c.createBufferSource(); bs.buffer = this.noiseBuf; bs.loop = true; bs.playbackRate.value = 0.93;
      const bf = c.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = bk[0]; bf.Q.value = 0.9;
      const bf2 = c.createBiquadFilter(); bf2.type = 'highshelf'; bf2.frequency.value = 3000; bf2.gain.value = -10;
      const bg = c.createGain(); bg.gain.value = bk[1];
      const blf = c.createOscillator(), blg = c.createGain(); blf.type = 'triangle'; blf.frequency.value = 0.6; blg.gain.value = 40;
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
      this._tickT = (this._tickT || 0) - (dt || 0);
      if (this._tickT <= 0) { this._tickT = 1; this.tone(2200, 0.018, { type: 'triangle', vol: 0.012, attack: 0.001, dest: this.amb }); }
      if (this._drive) this._driveTick(dt || 0);
      this._bubT -= dt || 0;
      if (this._bubT > 0) return;
      if (this.mood === 0) {            // sunny: far birds through the window
        this._bubT = 2.2 + Math.random() * 3.5;
        this.chirp(2400 + Math.random() * 1200, 2 + (Math.random() * 2 | 0), 0.035);
      } else if (this.mood === 1) {     // breezy: wind swells and a curtain flap
        this._bubT = 3 + Math.random() * 3.5;
        this.noise(2.0, { vol: 0.035, type: 'lowpass', f0: 300, f1: 700, q: 0.6, attack: 0.8, dest: this.amb });
        if (Math.random() < 0.4) this.noise(0.12, { vol: 0.025, type: 'bandpass', f0: 900, f1: 600, q: 1, attack: 0.01, at: 1.0, dest: this.amb });
      } else if (this.mood === 2) {     // rain: patter on the window glass
        this._bubT = 0.25 + Math.random() * 0.6;
        this.tone(2600 + Math.random() * 1800, 0.02, { type: 'sine', vol: 0.012, attack: 0.001, dest: this.amb });
      } else {                          // rainbow evening: a soft high chime, rarely
        this._bubT = 5 + Math.random() * 5;
        const n = [84, 86, 88, 91, 93][(Math.random() * 5) | 0];
        this.bell(NOTE(n), 1.2, { vol: 0.022, dest: this.amb });
      }
    },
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

    play(name, opt = {}) {
      if (!this.ctx || this.muted || !this.sfxOn) return;
      const now = this.ctx.currentTime;
      const gap = { rise: 0.07, hop: 0.1, land: 0.1, splash: 0.12, pip: 0.08, twinkle: 0.12, wrong: 0.18, squish: 0.15, soft: 0.08,
        ahead: 0.15, gust: 1.0, wipe: 0.5, giggle: 0.3, badge: 0.1, croak: 0.25, sparkle: 0.08, curl: 0.3, stick: 0.2, uncurl: 0.3, bump: 0.09, fork: 0.3, plop: 0.06, grab: 0.15, honk: 0.5, boing: 0.4, hearts: 0.4, squeak: 0.3, song: 0.6, reverse: 0.5, brake: 0.3, door: 0.3 }[name];
      if (gap && now - (this._lastPlay[name] || 0) < gap) return;   // staggered, never a buzz
      this._lastPlay[name] = now;
      const r = 1 + (Math.random() - 0.5) * 0.08;
      switch (name) {
        case 'pour':     // milk pours from the jug and fills the canal: milky "glug-glug" + soft rising chimes
          for (let i = 0; i < 5; i++) this.tone((150 + i * 18) * r, 0.11, { type: 'sine', vol: 0.12, slideTo: (260 + i * 22) * r, attack: 0.006, at: i * 0.17 });
          [0, 2, 4, 7, 9, 12].forEach((n, i) => this.glass(NOTE(79 + n), 0.3, { vol: 0.04, at: 0.2 + i * 0.14 })); break;
        case 'plop':     // a dome pops up: a round "bloop"
          this.tone(260 * r * (opt.pitch || 1), 0.16, { type: 'sine', vol: 0.2, slideTo: 700 * r * (opt.pitch || 1), attack: 0.003 }); break;
        case 'bell':     // the teacup boat plops into the milk + two paddle splashes
          this.tone(320 * r, 0.14, { type: 'sine', vol: 0.22, slideTo: 120 * r, attack: 0.003 });
          this.noise(0.16, { vol: 0.08, type: 'bandpass', f0: 2200, f1: 900, q: 0.8, attack: 0.004, at: 0.05 });
          this.tone(NOTE(88), 0.08, { type: 'sine', vol: 0.1, at: 0.4, attack: 0.003 }); break;
        case 'ding':     // the treat hops onto the saucer: a porcelain "ting" + a soft plop
          this.bell(NOTE(91), 0.7, { vol: 0.14 });
          this.tone(160 * r, 0.16, { type: 'sine', vol: 0.18, slideTo: 110 * r, attack: 0.006, at: 0.5 }); break;
        case 'grab': this.tone(620 * r, 0.06, { type: 'triangle', vol: 0.1, slideTo: 880 * r, attack: 0.002 }); break;
        case 'bump':     // a wave crest: a milky "bloop" + a little splash
          this.tone(220 * r, 0.14, { type: 'sine', vol: 0.16, slideTo: 520 * r, attack: 0.004 });
          this.noise(0.14, { vol: 0.06, type: 'bandpass', f0: 2600, f1: 1200, q: 0.8, attack: 0.003, at: 0.05 }); break;
        case 'swish':    // the cup spins round: a soft water swirl
          this.noise(0.4, { vol: 0.06, type: 'bandpass', f0: 700, f1: 1800, q: 1.2, attack: 0.08 }); break;
        case 'plink':    // a raindrop drips from the window ledge into a little cup
          this.tone(1900 * r, 0.12, { type: 'sine', vol: 0.09, slideTo: 2600 * r, attack: 0.002 }); break;
        case 'pop':      // a milk bubble pops: a bright "pop" + sparkle
          this.tone(900 * r, 0.05, { type: 'sine', vol: 0.2, slideTo: 1900 * r, attack: 0.001 });
          this.glass(NOTE(96), 0.25, { vol: 0.05, at: 0.05 }); break;
        case 'fork': this.glass(NOTE(88), 0.25, { vol: 0.07 }); break;
        case 'brake':    // the boat glides to a stop: a gentle "swish"
          this.noise(0.3, { vol: 0.05, type: 'bandpass', f0: 1400, f1: 600, q: 0.9, attack: 0.02 }); break;
        case 'door':     // knock-knock + a ding as the cupcake door opens
          this.tone(300 * r, 0.06, { type: 'triangle', vol: 0.2, slideTo: 220 * r, attack: 0.002 });
          this.tone(300 * r, 0.06, { type: 'triangle', vol: 0.2, slideTo: 220 * r, attack: 0.002, at: 0.16 });
          this.bell(NOTE(86), 0.5, { vol: 0.1, at: 0.34 }); break;
        case 'deliver':  // ta-da! the treat reaches the friend
          this.kalimba(NOTE(76), 0.35, { vol: 0.16 }); this.kalimba(NOTE(83), 0.4, { vol: 0.15, at: 0.1 });
          [0, 4, 7, 12].forEach((n, i) => this.glass(NOTE(91 + n), 0.5, { vol: 0.05, at: 0.18 + i * 0.05 })); break;
        case 'hearts': for (let i = 0; i < 3; i++) this.tone((500 + i * 120) * r, 0.09, { type: 'sine', vol: 0.08, slideTo: (800 + i * 160) * r, attack: 0.003, at: i * 0.18 }); break;
        case 'boing':    // the wrong house: a soft low "boing-boing", never a buzzer
          this.tone(200 * r, 0.3, { type: 'sine', vol: 0.22, slideTo: 140 * r, attack: 0.01, vib: 20, vibHz: 9 });
          this.tone(260 * r, 0.22, { type: 'sine', vol: 0.12, slideTo: 180 * r, attack: 0.01, vib: 18, vibHz: 9, at: 0.24 }); break;
        case 'reverse': for (let i = 0; i < 2; i++) this.tone(330, 0.14, { type: 'triangle', vol: 0.08, attack: 0.01, at: i * 0.24 }); break;   // toot-toot low
        case 'honk': {   // the little boat horn: "toot toot!" (two soft brassy toots)
          const p = (opt.pitch || 1) * r;
          for (let i = 0; i < 2; i++) {
            this.tone(440 * p, 0.2, { type: 'square', vol: 0.035, attack: 0.02, at: i * 0.28 });
            this.tone(440 * p, 0.2, { type: 'triangle', vol: 0.14, attack: 0.02, at: i * 0.28 });
            this.tone(660 * p, 0.2, { type: 'sine', vol: 0.05, attack: 0.02, at: i * 0.28 });
          }
          break; }
        case 'spray':    // the sprinkle shaker "chk-chk" + fizzy sparkle
          this.noise(0.08, { vol: 0.08, type: 'highpass', f0: 3000, q: 0.6, attack: 0.002 });
          this.noise(0.08, { vol: 0.08, type: 'highpass', f0: 3000, q: 0.6, attack: 0.002, at: 0.14 });
          this.noise(1.2, { vol: 0.06, type: 'highpass', f0: 3500, f1: 6000, q: 0.6, attack: 0.1 });
          [0, 4, 7, 12, 16].forEach((n, i) => this.glass(NOTE(86 + n), 0.4, { vol: 0.05, at: 0.1 + i * 0.12 })); break;
        case 'squeak':   // the hamster: "squeak-squeak"
          for (let i = 0; i < 2; i++) this.tone(2600 * r, 0.07, { type: 'sine', vol: 0.09, slideTo: 3300 * r, attack: 0.003, vib: 40, vibHz: 30, at: i * 0.13 }); break;
        case 'song':     // the sparrow: "tweet tweet" chirps
          for (let i = 0; i < 4; i++) this.tone((3000 + (i % 2) * 400) * r, 0.07, { type: 'sine', vol: 0.08, slideTo: (3900 + (i % 2) * 300) * r, attack: 0.003, at: i * 0.12 }); break;
        case 'rise':     // a stone rises out of the brook: a soft low "plop" + a few little bubbles
          this.tone(180 * r, 0.14, { type: 'sine', vol: 0.22, slideTo: 420 * r, attack: 0.004 });
          this.noise(0.12, { vol: 0.05, type: 'lowpass', f0: 900, f1: 400, q: 0.7, attack: 0.004 });
          for (let i = 0; i < 3; i++) this.tone((520 + i * 160) * r, 0.05, { type: 'sine', vol: 0.06, slideTo: (900 + i * 220) * r, attack: 0.002, at: 0.08 + i * 0.06 });
          break;
        case 'hop': {    // Nim takes off: a springy "boing" sliding up (opt.pitch: higher for later rows)
          const p = (opt.pitch || 1) * r;
          this.tone(260 * p, 0.26, { type: 'sine', vol: 0.24, slideTo: 620 * p, attack: 0.006, vib: 16, vibHz: 18 });
          this.tone(520 * p, 0.12, { type: 'triangle', vol: 0.05, slideTo: 1100 * p, attack: 0.004 }); break; }
        case 'land':     // a wooden-stone "tok" + a little water "plip" (opt.bank: a soft grass thump instead of the plip)
          this.tone(820 * r, 0.05, { type: 'triangle', vol: 0.26, slideTo: 560 * r, attack: 0.001 });
          this.tone(310 * r, 0.07, { type: 'sine', vol: 0.2, slideTo: 220 * r, attack: 0.001 });
          if (opt.bank) this.noise(0.1, { vol: 0.08, type: 'lowpass', f0: 500, f1: 200, q: 0.6, attack: 0.003 });
          else this.tone(1100 * r, 0.07, { type: 'sine', vol: 0.1, slideTo: 2000 * r, attack: 0.002, at: 0.05 });
          break;
        case 'splash': { // water splash (the fish leaps: a bit bigger)
          const k = opt.big ? 1.4 : 1;
          this.noise(0.28 * k, { vol: 0.12 * k, type: 'bandpass', f0: 2400, f1: 900, q: 0.8, attack: 0.004 });
          this.noise(0.18, { vol: 0.06, type: 'highpass', f0: 4200, q: 0.5, attack: 0.002, at: 0.02 });
          this.tone(700 * r, 0.06, { type: 'sine', vol: 0.08, slideTo: 1400 * r, attack: 0.002, at: 0.04 }); break; }
        case 'wrong':    // a soft low "blub-wobble" (the stone wobbles in the water), never a buzzer
          this.tone(200 * r, 0.34, { type: 'sine', vol: 0.24, slideTo: 140 * r, attack: 0.01, vib: 20, vibHz: 9 });
          this.tone(320 * r, 0.1, { type: 'sine', vol: 0.08, slideTo: 520 * r, attack: 0.004, at: 0.06 });
          this.tone(300 * r, 0.1, { type: 'sine', vol: 0.06, slideTo: 480 * r, attack: 0.004, at: 0.16 }); break;
        case 'squish':   // the same stone again / a stone poked mid-hop: only a small wobble
          this.tone(240 * r, 0.18, { type: 'sine', vol: 0.12, slideTo: 180 * r, attack: 0.008, vib: 16, vibHz: 10 }); break;
        case 'ahead':    // a stone further on: a tiny bloop
          this.tone(420 * r, 0.09, { type: 'sine', vol: 0.14, slideTo: 640 * r, attack: 0.003 }); break;
        case 'soft':     // a press on the water / the bank: a little "plink"
          this.tone(1500 * r, 0.07, { type: 'sine', vol: 0.09, slideTo: 2300 * r, attack: 0.002 });
          this.tone(900 * r, 0.05, { type: 'sine', vol: 0.04, slideTo: 1300 * r, attack: 0.002, at: 0.03 }); break;
        case 'pip': {    // a dot / stone counted: pips rising up the scale
          const k = Math.min(opt.i || 1, 12), f = NOTE(72 + SCALE[Math.min(k - 1, SCALE.length - 1)]);
          this.tone(f, 0.16, { type: 'triangle', vol: 0.22, attack: 0.003 }); this.tone(f * 2, 0.08, { type: 'sine', vol: 0.07, attack: 0.002 }); break; }
        case 'sparkle':  // the thing on the stone twinkles away
          [0, 4, 7].forEach((n, i) => this.glass(NOTE(88 + n), 0.3, { vol: 0.05, at: i * 0.05 })); break;
        case 'curl':     // Nim curls into a ball: a quick rising "whirr"
          for (let i = 0; i < 6; i++) this.tone((300 + i * 70) * r, 0.05, { type: 'triangle', vol: 0.07, slideTo: (380 + i * 80) * r, attack: 0.003, at: i * 0.035 });
          this.noise(0.3, { vol: 0.05, type: 'bandpass', f0: 600, f1: 1800, q: 1.4, attack: 0.08 }); break;
        case 'stick':    // the fruit sticks on his spines: a soft "pomf" + a tiny crunch
          this.tone(150 * r, 0.16, { type: 'sine', vol: 0.3, slideTo: 90 * r, attack: 0.004 });
          this.noise(0.1, { vol: 0.06, type: 'lowpass', f0: 700, q: 0.7, attack: 0.003 });
          for (let i = 0; i < 3; i++) this.noise(0.025, { vol: 0.05, type: 'bandpass', f0: 2600 + i * 500, q: 3, attack: 0.002, at: 0.05 + i * 0.03 });
          break;
        case 'uncurl':   // ta-da! a bright little sparkle chord
          this.kalimba(NOTE(76), 0.35, { vol: 0.16 }); this.kalimba(NOTE(83), 0.4, { vol: 0.15, at: 0.1 });
          [0, 4, 7, 12].forEach((n, i) => this.glass(NOTE(91 + n), 0.5, { vol: 0.05, at: 0.18 + i * 0.05 })); break;
        case 'wipe':     // the seasonal swirl sweeps across: an airy whoosh
          this.noise(0.95, { vol: 0.12, type: 'bandpass', f0: 420, f1: 2400, q: 0.8, attack: 0.25 });
          this.noise(0.8, { vol: 0.05, type: 'highpass', f0: 3000, f1: 5000, q: 0.5, attack: 0.3, at: 0.05 }); break;
        case 'gust':     // an autumn gust: a low wind swell
          this.noise(1.6, { vol: 0.08, type: 'lowpass', f0: 260, f1: 720, q: 0.7, attack: 0.6 }); break;
        case 'croak':    // the frog: "ribbit" — two throaty pulses
          for (let i = 0; i < 2; i++) {
            this.tone(180 * r, 0.11, { type: 'sawtooth', vol: 0.06, slideTo: 140 * r, attack: 0.01, at: i * 0.15, vib: 30, vibHz: 34 });
            this.tone(360 * r, 0.09, { type: 'sine', vol: 0.06, slideTo: 260 * r, attack: 0.01, at: i * 0.15 });
          }
          break;
        case 'twinkle':  // a snowflake: a tiny high sparkle
          [0, 7, 12, 19].forEach((n, i) => this.tone(NOTE(96 + n), 0.18, { vol: 0.06, at: i * 0.05, attack: 0.002 })); break;
        case 'giggle':   // Nim giggles (poke): "hee-hee" — two little vibrato sweeps
          this.tone(760 * r, 0.12, { type: 'triangle', vol: 0.1, slideTo: 980 * r, attack: 0.01, vib: 30, vibHz: 14 });
          this.tone(820 * r, 0.14, { type: 'triangle', vol: 0.09, slideTo: 1060 * r, attack: 0.01, vib: 30, vibHz: 14, at: 0.16 }); break;
        case 'badge': this.tone(880 * r, 0.08, { vol: 0.1, slideTo: 1320 * r, attack: 0.002 }); this.tone(1320 * r, 0.1, { vol: 0.06, at: 0.07, attack: 0.002 }); break;
        case 'right':    // a right stone: a happy two-note ding (the hop / land sounds follow)
          this.bell(NOTE(84), 0.45, { vol: 0.12, at: 0.02 }); this.bell(NOTE(91), 0.5, { vol: 0.1, at: 0.11 }); break;
        case 'hint': [0, 4, 7, 12].forEach((n, i) => this.tone(NOTE(88 + n), 0.2, { vol: 0.09, at: i * 0.07 })); break;
        case 'star': this.tone(NOTE(84 + (opt.i || 0) * 4), 0.35, { type: 'triangle', vol: 0.2 }); this.tone(NOTE(96 + (opt.i || 0) * 4), 0.3, { vol: 0.08, at: 0.03 }); break;
        case 'level': [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => this.mallet(NOTE(67 + n), 0.45, { vol: 0.18, at: i * 0.08 })); break;
        case 'party':    // the session celebration: plops, a rising kalimba run, then bells
          for (let i = 0; i < 5; i++) this.tone((300 + i * 90) * r, 0.1, { type: 'sine', vol: 0.1, slideTo: (700 + i * 120) * r, attack: 0.003, at: i * 0.07 });
          [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => this.kalimba(NOTE(72 + n), 0.5, { vol: 0.14, at: 0.1 + i * 0.09 }));
          [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => this.bell(NOTE(84 + n), 0.7, { vol: 0.09, at: 0.9 + i * 0.1 })); break;
        case 'chapter': [0, 7, 12].forEach((n, i) => this.bell(NOTE(79 + n), 0.9, { vol: 0.11, at: i * 0.12 })); break;
        case 'click': this.tone(900, 0.05, { vol: 0.12, slideTo: 1300 }); break;
        case 'gentle': this.tone(520 * r, 0.16, { vol: 0.09, slideTo: 400 * r }); break;   // a Talk answer that is not it
        case 'talkRight': [0, 4, 7, 12].forEach((n, i) => this.kalimba(NOTE(76 + n), 0.35, { vol: 0.2, at: i * 0.08 })); break;
        case 'listen': this.tone(NOTE(81), 0.12, { vol: 0.16 }); this.tone(NOTE(88), 0.12, { vol: 0.16, at: 0.1 }); break;
      }
    },

    /** the cart's pedal clicks while it moves: on/off + speed (px/s) — a soft click whose rate follows the speed */
    setDrive(on, speed) { this._drive = !!on; this._driveV = speed || this._driveV || 300; },
    _driveTick(dt) {
      this._dT = (this._dT || 0) - dt;
      if (this._dT > 0) return;
      const v = Math.max(80, Math.min(900, this._driveV || 300));
      this._dT = 40 / v;   // ≈ one paddle splash per 40 px
      this._dI = ((this._dI || 0) + 1) % 2;
      // the biscuit paddle wheels: soft alternating paddle splashes whose rate follows the speed
      this.noise(0.06, { vol: 0.035, type: 'bandpass', f0: this._dI ? 1500 : 1200, f1: 700, q: 1, attack: 0.004 });
    },
    setMood(i) {
      i = ((i % 4) + 4) % 4;
      if (i === this.mood && this._phrase) return;
      this.mood = i;
      this._phrase = this._makePhrase(i);
      const h = this._hum, am = AMB[i];
      if (h && this.ctx) {
        const t = this.ctx.currentTime, bk = BROOK[i];
        h.f.frequency.setTargetAtTime(am[0], t, 1); h.g.gain.setTargetAtTime(am[1], t, 1); h.lg.gain.setTargetAtTime(am[2], t, 1);
        h.bf.frequency.setTargetAtTime(bk[0], t, 1); h.bg.gain.setTargetAtTime(bk[1], t, 1);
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
        if (m.lead === 'kalimba') this.kalimba(f, eighth * 2, { vol: 0.12, at, dest: D });
        else if (m.lead === 'bell') this.bell(f * 2, eighth * 3, { vol: 0.045, at, dest: D });
        else this.mallet(f, eighth * 1.8, { vol: 0.11, at, dest: D });
      }
    }
  };
  A.SOUNDS = ['rise', 'hop', 'land', 'splash', 'wrong', 'squish', 'ahead', 'soft', 'pip', 'sparkle', 'curl', 'stick', 'uncurl', 'wipe',
    'gust', 'croak', 'twinkle', 'giggle', 'badge', 'right', 'hint', 'star', 'level', 'party', 'chapter', 'click', 'gentle', 'talkRight', 'listen'];
  KB.Audio = A;
})(window.KB = window.KB || {});
