/* POM.Audio — every sound is synthesized with WebAudio (no audio files, nothing to license).
 * The heart of the game: every caught coin plucks the NEXT note of the chapter's tune (an original little tune
 * per chapter, on a plucked-string oud/harp voice), so a child "plays" the melody by flying. SFX: a soft carpet
 * "fff", Burble's water gurgle + splash, coins popping out of the sand, a magnet "zwoop" with a soft hum while it
 * is on and a falling tone when it ends, a "boing" for a tumbleweed bump, a melon munch, a sand "shff" when a
 * coin sinks, a chapter fanfare and a sleepy yawn. Music: a warm desert groove per chapter (pentatonic / Hijaz,
 * drone pad, hand drum, oud plucks) that leaves room for the tune.
 * Unlocks on the first gesture (iOS). */
(function (POM) {
  'use strict';
  const COIN = n => 440 * Math.pow(2, (n - 69) / 12);
  // scales (semitones): major pentatonic, Hijaz (the warm "desert" mode), minor pentatonic
  const MAJP = [0, 2, 4, 7, 9, 12, 14, 16], HIJAZ = [0, 1, 4, 5, 7, 8, 10, 12], MINP = [0, 3, 5, 7, 10, 12, 15, 17];
  const ZONE_MUSIC = [
    { root: 67, scale: MAJP, prog: [[0, 4, 7], [5, 9, 12], [0, 4, 7], [7, 11, 14]], bpm: 100, beats: 4, plink: true },           // The Palm Spring: bright morning, G
    { root: 62, scale: HIJAZ, prog: [[0, 4, 7], [1, 5, 8], [0, 4, 7], [5, 8, 12]], bpm: 108, beats: 4, darbuka: true, oud: true },  // The Rug Bazaar: Hijaz on D
    { root: 69, scale: HIJAZ, prog: [[0, 4, 7], [-2, 1, 5], [1, 5, 8], [0, 4, 7]], bpm: 94, beats: 4, oud: true, wind: true },       // The Windy Dunes: Hijaz on A, slower
    { root: 62, scale: MINP, prog: [[0, 3, 7], [-2, 2, 5], [-4, 0, 3], [-5, -2, 2]], bpm: 84, beats: 6, bell: true }               // The Starlit Well: 6/8 night, D minor pentatonic
  ];
  // the four chapter tunes (original, semitones above the chapter root); a caught coin plucks the next note
  const SONGS = [
    [0, 2, 4, 7, 4, 2, 0, 2, 4, 7, 9, 7, 4, 2, 4, 0, -3, 0, 2, 0],          // Palm Spring: a skipping tune
    [0, 1, 4, 5, 7, 5, 4, 1, 0, 4, 5, 7, 8, 7, 5, 4, 1, 4, 1, 0],           // Rug Bazaar: a winding Hijaz tune
    [7, 5, 4, 1, 0, 1, 4, 5, 7, 8, 7, 5, 4, 5, 4, 1, 0, -2, 1, 0],          // Windy Dunes: a swaying caravan tune
    [12, 10, 7, 5, 7, 10, 12, 15, 12, 10, 7, 5, 3, 5, 7, 3, 0, 3, 5, 0]     // Starlit Well: a twinkly lullaby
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

    /* the chapter's tune: coin idx of the melody (looping), brighter on a long combo */
    songNote(idx, combo, air) {
      if (!this.ctx || this.muted || !this.sfxOn || !this.running()) return;
      const m = ZONE_MUSIC[this.zone], song = SONGS[this.zone], n = m.root + 12 + song[((idx || 0) % song.length + song.length) % song.length];
      const f = COIN(n), v = 0.2;
      this.pluck(f, { vol: v, ring: 1.0 });
      this.tone(f * 2, 0.18, { type: 'sine', vol: v * 0.16 });   // a little coin "ting" on top
      if ((combo || 0) >= 5) this.pluck(f * 1.5, { vol: 0.06, at: 0.07, ring: 0.5 });   // a sparkly fifth on a long chain
      if (air) this.pluck(f * 2, { vol: 0.05, at: 0.05, ring: 0.3 });                    // caught in the air: a grace note
    },
    /* the soft hum while the magnet is on (two slightly detuned sines with a slow wobble, on the sfx bus) */
    magnetHum(on) {
      const c = this.ctx;
      if (!on) {
        if (this._hum && c) { const h = this._hum; this._hum = null; const t = c.currentTime; h.g.gain.cancelScheduledValues(t); h.g.gain.setTargetAtTime(0.0001, t, 0.08); setTimeout(() => { try { h.o.forEach(o => o.stop()); } catch (e) { /* ignore */ } }, 600); }
        return;
      }
      if (!c || this._hum) return;
      const g = c.createGain(), t = c.currentTime; g.gain.setValueAtTime(0.0001, t); g.gain.setTargetAtTime(0.03, t, 0.2);
      const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 5.5; lg.gain.value = 0.012; lfo.connect(lg); lg.connect(g.gain);
      const o1 = c.createOscillator(), o2 = c.createOscillator(); o1.type = 'sine'; o2.type = 'triangle';
      o1.frequency.value = 196; o2.frequency.value = 196 * 1.503;
      const o2g = c.createGain(); o2g.gain.value = 0.35;
      o1.connect(g); o2.connect(o2g); o2g.connect(g); g.connect(this.sfx);
      o1.start(); o2.start(); lfo.start();
      this._hum = { g, o: [o1, o2, lfo] };
    },
    play(name, o = {}) {
      if (!this.ctx || this.muted || !this.sfxOn || !this.running()) return;
      const T = (f, d, p) => this.tone(f, d, p);
      switch (name) {
        case 'click': T(880, 0.06, { type: 'triangle', vol: 0.18 }); break;
        case 'start': [0, 4, 7, 12].forEach((s, i) => T(COIN(72 + s), 0.18, { type: 'triangle', vol: 0.2, at: i * 0.07 })); break;
        case 'step': this.noise(0.08, { vol: 0.01, freq: 300, q: 2 }); break;   // a very soft carpet "fff"
        case 'pop': T(COIN(84), 0.07, { type: 'sine', vol: 0.06, slideTo: COIN(91) }); this.noise(0.05, { vol: 0.02, freq: 900, q: 1 }); break;   // a coin pops out of the sand
        case 'rumble': {   // Burble gurgles: low water noise + a string of rising bubble blips
          this.noise(0.9, { vol: 0.05, freq: 260, q: 0.8, type: 'lowpass' });
          for (let i = 0; i < 7; i++) { const f = 180 + Math.random() * 260; T(f, 0.07, { type: 'sine', vol: 0.07, at: 0.05 + i * 0.11 + Math.random() * 0.04, slideTo: f * 1.9 }); }
          break;
        }
        case 'blow':   // splash! a wet noise burst + droplets plinking back into the basin
          this.noise(0.35, { vol: 0.13, freq: 1800, slideTo: 700, q: 0.6 }); this.noise(0.18, { vol: 0.06, freq: 5000, q: 0.8, type: 'highpass' });
          [0, 1, 2, 3].forEach(i => T(COIN(86 + ((i * 5) % 9)), 0.06, { type: 'sine', vol: 0.05, at: 0.18 + i * 0.07, slideTo: COIN(93 + i) })); break;
        case 'land': T(COIN(93), 0.05, { type: 'triangle', vol: 0.04 }); this.noise(0.05, { vol: 0.02, freq: 1200, q: 1 }); break;   // "tink" in the sand
        case 'bounce': { const n = this.ctx.currentTime; if (n - (this._bT || 0) < 0.06) break; this._bT = n; T(COIN(96), 0.04, { type: 'triangle', vol: 0.025 }); break; }
        case 'magnetSpawn': [0, 7, 12].forEach((s, i) => T(COIN(84 + s), 0.12, { type: 'sine', vol: 0.07, at: i * 0.07 })); break;
        case 'magnetOn': T(220, 0.38, { type: 'triangle', vol: 0.12, slideTo: 990 }); T(330, 0.38, { type: 'sine', vol: 0.06, slideTo: 1480, at: 0.02 });   // "zwoop!"
          [0, 4, 7, 12].forEach((s, i) => T(COIN(84 + s), 0.1, { type: 'sine', vol: 0.05, at: 0.32 + i * 0.05 })); break;
        case 'magnetOff': T(880, 0.45, { type: 'triangle', vol: 0.09, slideTo: 200 }); break;   // the pull winds down
        case 'magnetGone': T(COIN(79), 0.12, { type: 'sine', vol: 0.05 }); T(COIN(74), 0.18, { type: 'sine', vol: 0.05, at: 0.1 }); break;
        case 'comboEnd': if ((o.n || 0) >= 3) T(COIN(76), 0.16, { type: 'triangle', vol: 0.05, slideTo: COIN(71) }); break;
        case 'tumbleIn': [0, 1].forEach(i => this.noise(0.05, { vol: 0.04, freq: 2200, q: 2, at: i * 0.09 })); break;   // dry twig rustle
        case 'tumbleHop': { const n = this.ctx.currentTime; if (n - (this._hT || 0) < 0.25) break; this._hT = n; T(300, 0.12, { type: 'sine', vol: 0.04, slideTo: 420 }); break; }   // a tiny "bwip"
        case 'pinch': T(520, 0.22, { type: 'triangle', vol: 0.14, slideTo: 240 }); T(300, 0.3, { type: 'sine', vol: 0.08, at: 0.08, slideTo: 420 }); break;   // "boing"
        case 'melonPop': T(COIN(79), 0.1, { type: 'triangle', vol: 0.08 }); T(COIN(86), 0.12, { type: 'triangle', vol: 0.07, at: 0.08 }); break;
        case 'melon': [0, 1, 2].forEach(i => this.noise(0.05, { vol: 0.07, freq: 1400, q: 1.5, at: i * 0.09 })); [0, 4, 7].forEach((s, i) => T(COIN(79 + s), 0.14, { type: 'sine', vol: 0.09, at: 0.25 + i * 0.06 })); break;   // munch munch + yum
        case 'fade': this.noise(0.22, { vol: 0.03, freq: 700, slideTo: 250, q: 0.8 }); T(COIN(81), 0.12, { type: 'sine', vol: 0.02, slideTo: COIN(74) }); break;   // the coin sinks: "shff"
        case 'level': [0, 4, 7, 12, 16, 19].forEach((s, i) => this.pluck(COIN(72 + s), { vol: 0.14, at: i * 0.09, ring: 0.5 }));
          [0, 4, 7].forEach(s => T(COIN(84 + s), 0.7, { type: 'sine', vol: 0.06, at: 0.6 })); break;
        case 'over': [12, 7, 4, 0].forEach((s, i) => T(COIN(67 + s), 0.45, { type: 'sine', vol: 0.15, at: i * 0.22 })); T(COIN(55), 1.0, { type: 'sine', vol: 0.06, at: 0.9, slideTo: COIN(50) }); break;   // sleepy yawn
        case 'best': [0, 4, 7, 12, 16].forEach((s, i) => T(COIN(84 + s), 0.3, { type: 'triangle', vol: 0.16, at: 0.6 + i * 0.08 })); break;
      }
    },

    // ---------- music ----------
    setLevel(zone, loop) { this.zone = ((zone || 0) % 4 + 4) % 4; this.loop = loop || 0; },
    _waveBed() {   // desert air: a soft low breeze that swells and ebbs (music bus)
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
        if (inBar === 0) {   // warm pad: chord tones
          chord.forEach(s => this.tone(COIN(m.root - 12 + s), spb * m.beats * 0.95, { type: 'sine', vol: 0.05, attack: 0.25, dest: this.music, when: t }));
          this.tone(COIN(m.root - 24 + chord[0]), spb * 2, { type: 'triangle', vol: 0.09, attack: 0.02, dest: this.music, when: t });
        }
        // drone: the chapter root under everything (a soft "tanpura" feel), restruck every 2 bars
        if (inBar === 0 && bar % 2 === 0) this.tone(COIN(m.root - 24), spb * m.beats * 2, { type: 'sine', vol: 0.035, attack: 0.4, dest: this.music, when: t });
        // hand drum: "dum" on 1, "tek" on the off-beats; the bazaar gets a darbuka pattern (dum . tek tek)
        if (inBar === 0) this.tone(95, 0.22, { type: 'sine', vol: 0.12, slideTo: 60, dest: this.music, when: t });
        else if (m.beats === 4 && inBar === 2 && !m.darbuka) this.tone(110, 0.16, { type: 'sine', vol: 0.07, slideTo: 70, dest: this.music, when: t });
        if (m.darbuka) { if (inBar === 2) this._tek(t, 0.05); if (inBar === 3) { this._tek(t, 0.04); this._tek(t + spb / 2, 0.035); } }
        else this._tek(t + spb / 2, inBar === m.beats - 1 ? 0.05 : 0.03);
        if (m.beats === 6 && inBar === 3) this.tone(COIN(m.root - 24 + chord[0]), spb * 2, { type: 'triangle', vol: 0.07, dest: this.music, when: t });
        if (m.plink && inBar === 2) this.pluck(COIN(m.root + 24 + chord[1]), { vol: 0.025, dest: this.music, when: t + spb / 2, ring: 0.4 });
        // oud: broken-chord plucks on the off-beats
        if (m.oud && (inBar === 1 || inBar === 3)) this.pluck(COIN(m.root - 12 + chord[(bar + inBar) % 3]), { vol: 0.04, dest: this.music, when: t + spb / 2, ring: 0.5, bright: 0.7 });
        // melody: a deterministic but varied walk on the chapter's scale, plucked like a harp
        const h = Math.sin(b * 12.9898 + this.zone * 78.233) * 43758.5453, r = h - Math.floor(h);
        if (r < 0.2) {
          const sc = m.scale, s = sc[Math.floor(r * 997) % sc.length];
          this.pluck(COIN(m.root + s), { vol: 0.035, dest: this.music, when: t, ring: spb * 1.6 });
        }
        if (m.wind && inBar === 0 && bar % 4 === 2) this.noise(spb * 3, { vol: 0.02, freq: 500, slideTo: 1400, q: 3, dest: this.music, at: Math.max(0, t - c.currentTime) });   // a gust over the dunes
        if (m.bell && r > 0.8) this.tone(COIN(m.root + 31), spb * 2, { type: 'sine', vol: 0.03, dest: this.music, when: t + spb / 2 });
        this._next += spb; this._beat++;
      }
    }
  };
  POM.Audio = A;
})(window.POM = window.POM || {});
