/* OT.Audio (Mimo's Oasis Tower) — every sound is synthesized with WebAudio (no files to license or download).
 * Toddler-friendly farm SFX: a wooden CLONK when a crate lands (low knock + short click, pitch climbs with the tower),
 * the barn hoist (trolley roll, rope creak, hook click), a soft boing for a wrong crate, a rising "boing-whee" super hop,
 * a crunchy munch, robin tweets, hen clucks, tiny soft farm-animal calls (moo, oink, baa, quack, cluck, neigh, meh, meow),
 * count chimes, sunflower ding, star dings, fanfare; a gentle generative music bed per time of day (morning plucks, bouncy
 * noon, warm sunset, night lullaby) over a soft breeze bed with birds by day and crickets at night — all ducked while
 * Mimo speaks. Loud chain for phones: compressor −18 dB → user volume × 1.6 makeup. iOS: unlock() inside the first gesture. */
(function (OT) {
  'use strict';
  const NOTE = n => 440 * Math.pow(2, (n - 69) / 12);
  // style: 'pluck' short light notes · 'bounce' staccato bass on every beat · 'warm' long soft notes · 'lullaby' slow arpeggio
  const MUSIC = [
    { root: 62, tempo: 100, prog: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]], lead: 'triangle', style: 'pluck' },   // morning: D major, light plucks
    { root: 60, tempo: 118, prog: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]], lead: 'square', style: 'bounce' },      // noon: C major, bouncy
    { root: 65, tempo: 84, prog: [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]], lead: 'sine', style: 'warm' },          // sunset: F major, warm
    { root: 67, tempo: 64, prog: [[0, 4, 7], [-5, -1, 2], [-3, 0, 4], [2, 5, 9]], lead: 'sine', style: 'lullaby' }         // night: G lullaby
  ];
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  const SCALE_C = [0, 0, 2, 4, 5, 7, 9, 11, 12, 14, 16];
  // tiny farm-animal calls: soft and short (≤ 0.7 s), filtered so nothing is harsh
  const ANIMAL = {
    moo: { type: 'sawtooth', f: [150, 128, 112], dur: 0.7, vol: 0.16, lp: 650, vib: 0 },
    oink: { type: 'sawtooth', f: [240, 190], dur: 0.12, vol: 0.14, lp: 1100, bp: 900, rep: 2, gap: 0.16 },
    baa: { type: 'sawtooth', f: [340, 330, 300], dur: 0.55, vol: 0.12, lp: 1600, vib: 7.5, depth: 18 },
    quack: { type: 'square', f: [520, 400], dur: 0.12, vol: 0.09, lp: 1800, bp: 1300, rep: 2, gap: 0.17 },
    cluck: { type: 'triangle', f: [760, 520], dur: 0.06, vol: 0.16, lp: 2400, rep: 3, gap: 0.1 },
    neigh: { type: 'sawtooth', f: [560, 860, 720, 480], dur: 0.65, vol: 0.09, lp: 1700, vib: 11, depth: 30 },
    meh: { type: 'sawtooth', f: [400, 380], dur: 0.42, vol: 0.1, lp: 1500, vib: 13, depth: 22 },
    meow: { type: 'triangle', f: [480, 760, 430], dur: 0.45, vol: 0.16, lp: 2200 },
    heehaw: { type: 'sawtooth', f: [620, 300], dur: 0.32, vol: 0.12, lp: 1500, rep: 2, gap: 0.36 },
    hoot: { type: 'sine', f: [420, 380], dur: 0.32, vol: 0.2, lp: 1200, rep: 2, gap: 0.42 },
    ribbit: { type: 'square', f: [210, 260, 190], dur: 0.1, vol: 0.09, lp: 900, bp: 500, rep: 2, gap: 0.13 },
    grumble: { type: 'sawtooth', f: [120, 150, 110], dur: 0.5, vol: 0.12, lp: 500, vib: 5, depth: 10 },
    plod: { type: 'triangle', f: [170, 120], dur: 0.12, vol: 0.2, lp: 600, rep: 2, gap: 0.22 },
    yip: { type: 'triangle', f: [900, 1300, 1000], dur: 0.1, vol: 0.12, lp: 2600, rep: 2, gap: 0.14 }
  };
  const ANIMAL_OF = { camel: 'grumble', donkey: 'heehaw', owl: 'hoot', goat: 'meh', frog: 'ribbit', duck: 'quack', fox: 'yip', tortoise: 'plod', maa: 'meh' };

  const A = {
    ctx: null, master: null, user: null, sfx: null, music: null, amb: null, noiseBuf: null,
    sfxOn: true, musicOn: true, muted: false, ducked: false, volume: 1,
    mood: 0, _timer: null, _next: 0, _step: 0, _phrase: null, _playing: false, _bed: null, _bedF: null, _lastPlay: {}, wind: 0,
    ANIMAL_OF,

    ensure() {
      if (this.ctx) return true;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try { this.ctx = new AC(); } catch (e) { return false; }
      const c = this.ctx;
      // chain: sfx/music/amb → master (mute) → compressor → user volume × 1.6 makeup → speakers (phones are quiet)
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
      try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (e) { /* older Safari */ }
      if (!this.ensure()) return;
      const c = this.ctx;
      if (c.state !== 'running') c.resume().catch(() => {});
      // iOS needs a sound started inside the gesture: play one silent sample
      try { const b = c.createBuffer(1, 1, 22050), s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(0); } catch (e) { /* ignore */ }
    },
    suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); },
    resume() { if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); },
    apply() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.master.gain.setTargetAtTime(this.muted ? 0 : 1, t, 0.03);
      this.user.gain.setTargetAtTime(Math.max(0, Math.min(1, this.volume)) * 1.6, t, 0.03);
      this.sfx.gain.setTargetAtTime(this.sfxOn ? 0.9 : 0, t, 0.03);
      const mv = this.musicOn && this._playing ? (this.ducked ? 0.07 : (this.mood === 3 ? 0.18 : 0.22)) : 0;
      this.music.gain.setTargetAtTime(mv, t, this.ducked ? 0.08 : 0.5);
      // the soft breeze bed: a little louder in the breeze surprise, quietest at night
      const base = this.mood === 3 ? 0.012 : 0.02, av = this.sfxOn && this._playing ? (this.ducked ? 0.006 : base + Math.min(1, this.wind) * 0.05) : 0;
      if (this._bedF) this._bedF.frequency.setTargetAtTime(380 + Math.min(1, this.wind) * 500, t, 0.8);
      this.amb.gain.setTargetAtTime(av, t, 0.8);
    },
    setVolume(v) { this.setOptions({ volume: v }); },
    setOptions({ sfx, music, muted, volume }) {
      if (volume !== undefined) this.volume = Math.max(0, Math.min(1, +volume || 0));
      if (sfx !== undefined) this.sfxOn = sfx;
      if (music !== undefined) this.musicOn = music;
      if (muted !== undefined) this.muted = muted;
      this.apply();
    },
    setWind(v) { v = Math.max(0, Math.min(1, Math.abs(+v || 0))); if (Math.abs(v - this.wind) > 0.05) { this.wind = v; this.apply(); } },
    duck(on) { if (this.ducked !== !!on) { this.ducked = !!on; this.apply(); } },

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
    noise(dur, { vol = 0.2, at = 0, type = 'bandpass', f0 = 1200, f1 = null, q = 1.2, dest = null } = {}) {
      const c = this.ctx; if (!c) return;
      const t = c.currentTime + at;
      const s = c.createBufferSource(); s.buffer = this.noiseBuf;
      const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
      f.frequency.setValueAtTime(f0, t);
      if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(dest || this.sfx);
      s.start(t, Math.random()); s.stop(t + dur + 0.05);
    },
    /* a filtered voice with a pitch contour (f = list of frequencies over dur) and optional vibrato: the animal calls */
    voiceTone(spec, at, r) {
      const c = this.ctx; if (!c) return;
      const t = c.currentTime + (at || 0), dur = spec.dur;
      const o = c.createOscillator(); o.type = spec.type || 'sawtooth';
      const f = spec.f.map(v => v * (r || 1));
      o.frequency.setValueAtTime(f[0], t);
      for (let i = 1; i < f.length; i++) o.frequency.linearRampToValueAtTime(f[i], t + dur * i / (f.length - 1));
      let lfo = null;
      if (spec.vib) {
        lfo = c.createOscillator(); lfo.frequency.value = spec.vib;
        const lg = c.createGain(); lg.gain.value = spec.depth || 12; lfo.connect(lg); lg.connect(o.frequency);
        lfo.start(t); lfo.stop(t + dur + 0.05);
      }
      let node = o;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = spec.lp || 1500; lp.Q.value = 0.8; node.connect(lp); node = lp;
      if (spec.bp) { const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = spec.bp; bp.Q.value = 1.4; node.connect(bp); node = bp; }
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(spec.vol, t + Math.min(0.04, dur * 0.25));
      g.gain.setValueAtTime(spec.vol, t + dur * 0.7);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      node.connect(g); g.connect(this.sfx);
      o.start(t); o.stop(t + dur + 0.05);
    },
    animal(name, at) {
      const key = ANIMAL[name] ? name : ANIMAL_OF[name];
      const spec = key && ANIMAL[key]; if (!spec) return;
      const r = 1 + (Math.random() - 0.5) * 0.06;
      for (let i = 0; i < (spec.rep || 1); i++) this.voiceTone(spec, (at || 0) + i * (spec.gap || 0), r * (i ? 0.97 : 1));
    },
    tweet(at, k) {   // a little robin / songbird: two or three quick rising-falling whistles
      const r = 1 + (Math.random() - 0.5) * 0.1, n = k || 3, v = 0.07;
      for (let i = 0; i < n; i++) {
        const f = (2600 + Math.random() * 600) * r;
        this.tone(f, 0.07, { type: 'sine', vol: v, at: (at || 0) + i * 0.11, slideTo: f * 1.35 });
        this.tone(f * 1.3, 0.05, { type: 'sine', vol: v * 0.6, at: (at || 0) + i * 0.11 + 0.06, slideTo: f * 0.9 });
      }
    },

    play(name, opt = {}) {
      if (!this.ctx || this.muted || !this.sfxOn) return;
      const now = this.ctx.currentTime;
      if (name === 'appear' && now - (this._lastPlay.appear || 0) < 0.06) return; // stagger pops, not a buzz
      this._lastPlay[name] = now;
      const r = 1 + (Math.random() - 0.5) * 0.08;
      switch (name) {
        case 'appear': this.tone(520 * r, 0.09, { vol: 0.13, slideTo: 880 * r }); break;
        case 'deal':     // a crate drops into its slot on the grass: a small soft wooden tok
          if (now - (this._lastPlay.dealQ || 0) < 0.06) return; this._lastPlay.dealQ = now;
          this.tone(260 * r, 0.08, { type: 'triangle', vol: 0.16, slideTo: 200 * r }); this.noise(0.03, { vol: 0.06, f0: 1800, q: 2 }); break;
        case 'grab': case 'pick': this.tone(NOTE(79) * r, 0.08, { type: 'triangle', vol: 0.18, slideTo: NOTE(86) * r }); break;
        case 'boop': this.tone(300 * r, 0.12, { type: 'sine', vol: 0.12, slideTo: 240 * r }); break;
        case 'collect': { const k = Math.min(opt.i || 0, 6) * 2; this.tone(NOTE(84 + k) * r, 0.2, { type: 'triangle', vol: 0.26 }); this.tone(NOTE(91 + k) * r, 0.28, { vol: 0.12, at: 0.07 }); break; }
        case 'sparkle': [0, 4, 7, 11, 14, 19].forEach((n, i) => this.tone(NOTE(84 + n), 0.22, { type: 'triangle', vol: 0.14, at: i * 0.05 })); break;
        case 'miss': this.tone(500 * r, 0.25, { vol: 0.11, slideTo: 300 * r }); break;
        case 'hint': [0, 4, 7, 12].forEach((n, i) => this.tone(NOTE(88 + n), 0.2, { vol: 0.09, at: i * 0.07 })); break;
        case 'star': this.tone(NOTE(84 + (opt.i || 0) * 4), 0.35, { type: 'triangle', vol: 0.23 }); this.tone(NOTE(96 + (opt.i || 0) * 4), 0.3, { vol: 0.09, at: 0.03 }); break;
        case 'round': [0, 4, 7, 12].forEach((n, i) => this.tone(NOTE(72 + n), 0.3, { type: 'triangle', vol: 0.22, at: i * 0.09 })); break;
        case 'level': [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => this.tone(NOTE(67 + n), 0.45, { type: 'triangle', vol: 0.22, at: i * 0.08 })); break;
        case 'fanfare':
          [[0, 0], [4, .14], [7, .28], [12, .42], [7, .62], [12, .76], [16, .9]].forEach(([n, t]) => {
            this.tone(NOTE(72 + n), 0.4, { type: 'square', vol: 0.09, at: t }); this.tone(NOTE(60 + n), 0.4, { type: 'triangle', vol: 0.18, at: t });
          });
          this.animal('hoot', 1.3); this.tweet(1.5, 2);
          break;
        case 'chapter': [0, 7, 12].forEach((n, i) => this.tone(NOTE(79 + n), 0.8, { vol: 0.14, at: i * 0.12 })); break;
        case 'wrong':    // Talk time: a soft "boing-hmm", never a buzzer
          this.tone(392, 0.12, { vol: 0.18 }); this.tone(330, 0.18, { vol: 0.18, at: 0.13 }); break;
        case 'pop': this.tone(420 * r, 0.09, { type: 'sine', vol: 0.3, slideTo: 980 * r }); this.noise(0.06, { vol: 0.1, type: 'highpass', f0: 3000 }); break;
        case 'hop': this.tone(330 * r, 0.16, { vol: 0.13, slideTo: 620 * r, type: 'sine' }); this.tone(660 * r, 0.06, { vol: 0.06, at: 0.1, slideTo: 1100 * r }); break;
        case 'wobble': [0, 1, 2].forEach(i => this.tone((200 + i * 14) * r, 0.12, { type: 'sine', vol: 0.09, at: i * 0.09, slideTo: (240 - i * 10) * r })); break;
        case 'count': { const k = Math.min(opt.i || 1, 10); this.tone(NOTE(SCALE_C[k % SCALE_C.length] + 72), 0.3, { type: 'triangle', vol: 0.24 }); this.tone(NOTE(SCALE_C[k % SCALE_C.length] + 84), 0.22, { vol: 0.08, at: 0.03 }); break; }
        case 'flower': this.tone(NOTE(96) * r, 0.5, { type: 'sine', vol: 0.14 }); this.tone(NOTE(103) * r, 0.35, { type: 'sine', vol: 0.06, at: 0.03 }); break;   // a sunflower pops open: glassy ding
        case 'plop': this.tone(520 * r, 0.12, { type: 'sine', vol: 0.26, slideTo: 260 * r }); this.tone(NOTE(88), 0.18, { type: 'triangle', vol: 0.1, at: 0.06 }); break;
        case 'gust': this.noise(1.4, { vol: 0.15, type: 'lowpass', f0: 300, f1: 900, q: 0.5 }); this.noise(1.0, { vol: 0.05, type: 'bandpass', f0: 600, f1: 1100, q: 0.7, at: 0.2 }); break;
        case 'click': this.tone(900, 0.05, { vol: 0.14, slideTo: 1300 }); break;
        case 'talkRight': [0, 4, 7, 12].forEach((n, i) => this.tone(NOTE(76 + n), 0.3, { type: 'triangle', vol: 0.23, at: i * 0.08 })); break;
        case 'listen': this.tone(NOTE(81), 0.12, { vol: 0.18 }); this.tone(NOTE(88), 0.12, { vol: 0.18, at: 0.1 }); break;

        /* ---- oasis & seesaw ---- */
        case 'plonk': case 'clonk': case 'land': {   // sandstone block lands: a low hollow knock + a short woody click; pitch climbs with the tower
          const k = Math.min(opt.i || 1, 8), f = NOTE(48 + k * 2) * r;
          this.tone(f, 0.2, { type: 'triangle', vol: 0.36, slideTo: f * 0.72 });
          this.tone(f * 2.02, 0.09, { type: 'sine', vol: 0.12, slideTo: f * 1.7 });
          this.noise(0.035, { vol: 0.2, type: 'bandpass', f0: 2400, q: 3 });                    // the click
          this.noise(0.12, { vol: 0.08, type: 'lowpass', f0: 500, f1: 180, q: 0.7, at: 0.01 });  // a puff of sand
          break;
        }
        case 'pad':       // the block hops onto the woven pad of the seesaw: a soft leafy thump
          this.tone(200 * r, 0.1, { type: 'triangle', vol: 0.2, slideTo: 150 * r }); this.noise(0.08, { vol: 0.08, type: 'bandpass', f0: 1400, q: 1.2 }); break;
        case 'cocoFall':  // the coconut lets go of the palm: a little falling whistle
          this.tone(1300 * r, 0.32, { type: 'sine', vol: 0.08, slideTo: 600 * r }); break;
        case 'thunk':     // the coconut hits the plank: a hollow coconut "thonk"
          this.tone(330 * r, 0.16, { type: 'triangle', vol: 0.34, slideTo: 250 * r });
          this.tone(660 * r, 0.06, { type: 'sine', vol: 0.12 });
          this.noise(0.04, { vol: 0.18, type: 'bandpass', f0: 1100, q: 2.5 }); break;
        case 'launch':    // the seesaw flings the block up: a springy "boing-whee"
          this.tone(180 * r, 0.14, { type: 'triangle', vol: 0.22, slideTo: 340 * r });
          this.tone(420 * r, 0.42, { type: 'sine', vol: 0.15, at: 0.08, slideTo: 1100 * r });
          this.noise(0.25, { vol: 0.05, type: 'bandpass', f0: 600, f1: 1500, q: 0.8, at: 0.05 }); break;
        case 'cocoGrow':  // a new coconut pops out in the palm
          this.tone(NOTE(91) * r, 0.08, { type: 'sine', vol: 0.08, slideTo: NOTE(96) * r }); break;
        case 'roll':      // the coconut rolls away on the sand
          this.noise(0.45, { vol: 0.05, type: 'lowpass', f0: 500, f1: 200, q: 0.7 }); break;
        case 'trolley':   // (legacy) a soft wheely rumble
          this.noise(0.42, { vol: 0.07, type: 'bandpass', f0: 380, f1: 620, q: 2.2 });
          for (let i = 0; i < 4; i++) this.tone(170 * r, 0.03, { type: 'triangle', vol: 0.05, at: i * 0.09 });
          break;
        case 'creak': {   // the rope creaks as it reels in: a few short frictiony chirps
          if (now - (this._lastPlay.creakQ || 0) < 0.25) return; this._lastPlay.creakQ = now;
          for (let i = 0; i < 3; i++) { const f = (230 + i * 35 + Math.random() * 30) * r; this.tone(f, 0.09, { type: 'sawtooth', vol: 0.032, at: i * 0.1, slideTo: f * 1.25 }); }
          this.noise(0.3, { vol: 0.035, type: 'bandpass', f0: 900, f1: 1300, q: 4 });
          break;
        }
        case 'hook':      // the hook clicks onto the crate: a little metal tick-tock
          this.tone(2100 * r, 0.04, { type: 'square', vol: 0.06 }); this.tone(1400 * r, 0.06, { type: 'triangle', vol: 0.12, at: 0.04 });
          this.noise(0.03, { vol: 0.08, type: 'highpass', f0: 4000 }); break;
        case 'hookOpen':  // the hook lets go: a lighter click + a tiny swish
          this.tone(1700 * r, 0.04, { type: 'triangle', vol: 0.1 }); this.noise(0.18, { vol: 0.05, type: 'bandpass', f0: 1200, f1: 600, q: 0.8, at: 0.03 }); break;
        case 'swing': this.noise(0.3, { vol: 0.05, type: 'bandpass', f0: 500, f1: 900, q: 0.8 }); break;
        case 'bonk': case 'boing':   // wrong crate bonks off the tower top: a friendly boing, never a buzzer
          this.tone(170 * r, 0.42, { type: 'triangle', vol: 0.24, slideTo: 470 * r });
          this.tone(340 * r, 0.3, { type: 'sine', vol: 0.08, at: 0.05, slideTo: 240 * r });
          this.noise(0.03, { vol: 0.1, type: 'bandpass', f0: 1800, q: 2.5 }); break;
        case 'whee': case 'superHop': {   // the super hop: a springy boing into a cheerful rising slide
          this.tone(150 * r, 0.18, { type: 'triangle', vol: 0.22, slideTo: 260 * r });
          this.tone(300 * r, 0.55, { type: 'sine', vol: 0.2, at: 0.12, slideTo: 1250 * r });
          this.tone(600 * r, 0.45, { type: 'triangle', vol: 0.07, at: 0.18, slideTo: 1900 * r });
          [0, 4, 7, 12].forEach((n, i) => this.tone(NOTE(84 + n), 0.14, { type: 'sine', vol: 0.06, at: 0.4 + i * 0.05 }));
          break;
        }
        case 'grabMango': [0, 7, 12, 19].forEach((n, i) => this.tone(NOTE(86 + n), 0.18, { type: 'triangle', vol: 0.13, at: i * 0.045 })); break;
        case 'munch': {   // crunchy mango munching: three bites of bright noise bursts + soft chews
          for (let b = 0; b < 3; b++) {
            const at = b * 0.26;
            for (let i = 0; i < 3; i++) this.noise(0.035, { vol: 0.16, type: 'bandpass', f0: 2600 + Math.random() * 1600, q: 1.6, at: at + i * 0.025 });
            this.noise(0.12, { vol: 0.07, type: 'lowpass', f0: 900, f1: 300, q: 0.8, at: at + 0.08 });
            this.tone(180 * r, 0.06, { type: 'sine', vol: 0.08, at: at + 0.1 });
          }
          this.tone(NOTE(84) * r, 0.18, { type: 'sine', vol: 0.08, at: 0.85, slideTo: NOTE(91) * r });   // "mmm!"
          break;
        }
        case 'tweet': case 'bird': this.tweet(0, opt.n || 3); break;
        case 'birdTap': case 'flap':   // the robin flaps off: flutter + a happy trill
          for (let i = 0; i < 5; i++) this.noise(0.04, { vol: 0.07, type: 'bandpass', f0: 1200, q: 1.2, at: i * 0.05 });
          this.tweet(0.15, 4); break;
        case 'cluck': this.animal('cluck'); break;
        case 'hens': case 'camel': this.animal('grumble'); this.tone(NOTE(84) * r, 0.2, { type: 'triangle', vol: 0.06, at: 0.6 }); break;   // the baby camel's soft grumble
        case 'animal': this.animal(opt.animal || opt.sound); break;
        case 'butterfly': case 'flowersOut': [0, 4, 7, 12, 16].forEach((n, i) => this.tone(NOTE(86 + n), 0.12, { type: 'sine', vol: 0.1, at: i * 0.05 })); break;
        case 'petals': [0, 7, 12, 16, 19].forEach((n, i) => this.tone(NOTE(84 + n), 0.16, { type: 'triangle', vol: 0.08, at: i * 0.06 })); break;
        case 'mango': this.tone(400 * r, 0.14, { type: 'sine', vol: 0.14, slideTo: 760 * r }); this.tone(NOTE(91), 0.2, { type: 'triangle', vol: 0.08, at: 0.1 }); break;
        case 'cloudAway': this.noise(0.5, { vol: 0.05, type: 'bandpass', f0: 500, f1: 1400, q: 0.7 }); this.tone(500 * r, 0.4, { type: 'sine', vol: 0.06, slideTo: 900 * r }); break;
        case 'puffOut': this.noise(0.25, { vol: 0.08, type: 'lowpass', f0: 800, f1: 300, q: 0.7 }); break;
        case 'slide':     // a crate hops off to clear the tower
          this.tone(300 * r, 0.12, { type: 'sine', vol: 0.12, slideTo: 520 * r }); this.noise(0.18, { vol: 0.05, type: 'lowpass', f0: 700, f1: 250, q: 0.7, at: 0.1 }); break;
        // (old reef names some code may still use: map to farm sounds)
        case 'bloop': this.play('pick'); break;
        case 'swim': case 'drop': this.play('trolley'); break;
        case 'buzz': this.tweet(0, 2); break;
        case 'puff': this.play('birdTap'); break;
        case 'blow': case 'bubbles': this.play('munch'); break;
        case 'fish': this.play('petals'); break;
      }
    },

    setMood(i) {
      i = ((i % 4) + 4) % 4;
      if (i === this.mood && this._phrase) return;
      this.mood = i;
      this._phrase = this._makePhrase(i);
      this._ensureBed();
      this.apply();
    },
    _makePhrase(i) {
      let seed = 4242 + i * 811;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const notes = []; let deg = 4;
      const restP = i === 3 ? 0.7 : i === 2 ? 0.55 : 0.45;
      for (let bar = 0; bar < 4; bar++) for (let s = 0; s < 8; s++) {
        const rest = (s % 2 === 1 && rnd() < restP) || (bar === 3 && s >= 5);
        deg = Math.max(1, Math.min(i === 3 ? 6 : 8, deg + Math.round((rnd() - 0.5) * 3)));
        notes.push(rest ? null : deg);
      }
      return notes;
    },
    _ensureBed() {   // a very soft breeze (filtered noise) under everything
      if (!this.ctx || this._bed) return;
      const c = this.ctx;
      const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; this._bedF = f;
      const f2 = c.createBiquadFilter(); f2.type = 'highpass'; f2.frequency.value = 90;
      s.connect(f); f.connect(f2); f2.connect(this.amb); s.start();
      this._bed = s;
    },
    startMusic() {
      if (!this.ensure()) return;
      if (!this._phrase) this._phrase = this._makePhrase(this.mood);
      this._ensureBed();
      this._playing = true;
      if (!this._timer) { this._next = this.ctx.currentTime + 0.15; this._step = 0; this._timer = setInterval(() => this._schedule(), 40); }
      this.apply();
    },
    stopMusic() {
      this._playing = false;
      if (this._timer) { clearInterval(this._timer); this._timer = null; }
      this.apply();
    },
    _schedule() {
      const c = this.ctx; if (!c) return;
      if (c.state !== 'running') { this._next = c.currentTime + 0.1; return; }
      const m = MUSIC[this.mood];
      const eighth = 60 / m.tempo / 2;
      // farm ambience (quiet, never while Mimo speaks): birds by day, crickets at night
      if (this.sfxOn && !this.ducked) {
        const amb = this.amb;
        if (this.mood === 3) {
          if (Math.random() < 0.06) {   // a cricket: a burst of 3–4 short high pulses
            const f = 4200 + Math.random() * 500, n = 3 + (Math.random() < 0.5 ? 1 : 0);
            for (let i = 0; i < n; i++) this.tone(f, 0.025, { type: 'sine', vol: 1.6, at: i * 0.045, dest: amb });
          }
        } else if (Math.random() < (this.mood === 0 ? 0.012 : this.mood === 1 ? 0.007 : 0.004)) {
          const f = (2300 + Math.random() * 900);
          for (let i = 0; i < 2; i++) this.tone(f * (1 + i * 0.12), 0.07, { type: 'sine', vol: 1.8, at: i * 0.12, slideTo: f * 1.3, dest: amb });
        }
      }
      while (this._next < c.currentTime + 0.2) {
        this._playStep(this._step, this._next, m, eighth);
        this._next += eighth;
        this._step = (this._step + 1) % 32;
      }
    },
    _playStep(step, t, m, eighth) {
      if (!this.musicOn) return;
      const bar = Math.floor(step / 8), s = step % 8, chord = m.prog[bar];
      const at = Math.max(0, t - this.ctx.currentTime), dest = this.music;
      const deg = this._phrase[step];
      switch (m.style) {
        case 'bounce':   // noon: oom-pah bass on every beat, offbeat chord stabs, short square lead
          if (s % 2 === 0) this.tone(NOTE(m.root - 12 + (s % 4 === 0 ? chord[0] : chord[2] - 12)), eighth * 0.9, { type: 'triangle', vol: 0.28, at, dest, attack: 0.005 });
          else chord.forEach(n => this.tone(NOTE(m.root + n), eighth * 0.5, { vol: 0.045, at, dest, attack: 0.005 }));
          if (deg != null) this.tone(NOTE(m.root + 12 + SCALE[deg]), eighth * 0.9, { type: m.lead, vol: 0.035, at, dest, attack: 0.005 });
          break;
        case 'warm':     // sunset: long bass, soft sustained chord, slow sine lead
          if (s === 0) this.tone(NOTE(m.root - 12 + chord[0]), eighth * 7, { vol: 0.26, at, dest, attack: 0.05 });
          if (s === 0 || s === 4) chord.forEach(n => this.tone(NOTE(m.root + n), eighth * 3.6, { vol: 0.045, at, dest, attack: 0.08 }));
          if (deg != null) this.tone(NOTE(m.root + 12 + SCALE[deg]), eighth * 2.4, { type: m.lead, vol: 0.1, at, dest, attack: 0.03 });
          break;
        case 'lullaby':  // night: a slow music-box arpeggio + a soft low drone
          if (s === 0) this.tone(NOTE(m.root - 12 + chord[0]), eighth * 8, { vol: 0.18, at, dest, attack: 0.1 });
          if (s % 2 === 0) this.tone(NOTE(m.root + 12 + chord[(s / 2) % 3]), eighth * 2.2, { type: 'sine', vol: 0.07, at, dest, attack: 0.008 });
          if (deg != null && s % 2 === 1) this.tone(NOTE(m.root + 24 + SCALE[deg]), eighth * 1.6, { type: 'sine', vol: 0.035, at, dest, attack: 0.008 });
          break;
        default:         // morning: light plucks
          if (s === 0 || s === 4) this.tone(NOTE(m.root - 12 + chord[0]), eighth * 2.5, { vol: 0.26, at, dest, attack: 0.01 });
          if (s === 2 || s === 6) chord.forEach(n => this.tone(NOTE(m.root + n), eighth * 1.2, { vol: 0.05, at, dest, attack: 0.005 }));
          if (deg != null) this.tone(NOTE(m.root + 12 + SCALE[deg]), eighth * 1.1, { type: m.lead, vol: 0.1, at, dest, attack: 0.004 });
      }
    }
  };
  OT.Audio = A;
})(window.OT = window.OT || {});
