// Pim's Leaf Factory — player models for the high-speed playtest (tests/sim/run.js).
//
// Every model plays only through the public input API  w.tap(lane, offset)  and reads the screen state
// (w.notes, w.songTime + w._acc) exactly like PB.Bot does: a tap planned for song time T is fired in the
// frame that contains T with offset = T − now, so results do not depend on the frame rate.
//
//   const p = makePlayer(PB, world, 'kid', seed);   // or 'casual', 'spamBoth', 'bot:0.6', …
//   p.step(dt); world.update(dt);                   // same order as PB.Bot
//   p.desc                                          // the sampled parameters of this run's player
'use strict';

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

/* ------------------------------------------------------------------------------------------------
 * Human-like model (reaction based, not anticipation based).
 *  - Each leaf is noticed once it is `notice` s from landing (kids watch it flutter down; never before the puff).
 *  - Tap time = note.time + bias + N(0, σ)  (σ grows a little with tempo: reaction play can't lock to the beat).
 *  - wrongLane: taps a neighbouring pad (never in one-button Easy).
 *  - skip: just doesn't tap that note.
 *  - lapses: Poisson attention gaps (rate per second of play, duration range): no taps at all.
 *  - refractory: a tap planned within `refr` s of the previous planned tap is dropped with p = refrSkip
 *    (small hands can't re-trigger fast).
 *  - doubleTap: excited extra tap 0.10–0.20 s after a tap (can early-miss the next gem).
 *  - onlyLane: exploit switch (camps on one pad).
 * ------------------------------------------------------------------------------------------------ */
const PRESETS = {
  kid(r) {
    return {
      name: 'kid 4–6', sigma: r.range(0.09, 0.14), bias: r.range(0.03, 0.08), wrongLane: r.range(0.15, 0.25),
      skip: 0.05, lapseRate: 1 / 30, lapseDur: [2, 5], refr: 0.30, refrSkip: 0.4, doubleTap: 0.08,
      tempoSigma: 0.5, notice: 0.7
    };
  },
  casual(r) {
    return {
      name: 'casual adult', sigma: r.range(0.04, 0.06), bias: r.range(0.0, 0.02), wrongLane: 0.05,
      skip: 0.02, lapseRate: 1 / 150, lapseDur: [1, 2], refr: 0.15, refrSkip: 0.2, doubleTap: 0.01,
      tempoSigma: 0.25, notice: 1.0
    };
  },
  camper(r) { const p = PRESETS.casual(r); p.name = 'one-pad camper (middle pad only)'; p.onlyLane = 1; return p; },
  // a 6-year-old: steadier than the 4–6 average, still reaction-late and sometimes on the wrong pad
  kid6(r) {
    return {
      name: 'kid 6', sigma: r.range(0.07, 0.10), bias: r.range(0.02, 0.06), wrongLane: r.range(0.08, 0.14),
      skip: 0.03, lapseRate: 1 / 45, lapseDur: [2, 4], refr: 0.25, refrSkip: 0.3, doubleTap: 0.05,
      tempoSigma: 0.4, notice: 0.8
    };
  },
  // a just-3-year-old: very late, very spread, wanders off a lot
  toddler3(r) {
    return {
      name: 'toddler 3', sigma: r.range(0.16, 0.22), bias: r.range(0.08, 0.15), wrongLane: 0.35,
      skip: 0.2, lapseRate: 1 / 15, lapseDur: [4, 10], refr: 0.5, refrSkip: 0.6, doubleTap: 0.15,
      tempoSigma: 0.7, notice: 0.5
    };
  },
  // rhythm-game veteran: anticipates the beat, tight and unbiased
  veteran(r) {
    return {
      name: 'rhythm veteran', sigma: r.range(0.018, 0.03), bias: r.range(-0.005, 0.01), wrongLane: 0.01,
      skip: 0.005, lapseRate: 1 / 400, lapseDur: [0.5, 1], refr: 0.1, refrSkip: 0.05, doubleTap: 0,
      tempoSigma: 0.1, notice: 1.2
    };
  },
  /* ---- fall-aware knobs (all optional, used by Human.step per note; T = that leaf's fall time in s,
   *      A = the shift's sway amplitude in P) ----
   *   weber      σ_t = hypot(σ, weber·T): timing error grows with the time the leaf is in the air (reading a long fall)
   *   shortR/shortK  σ += shortK·max(0, shortR − T): error grows when the fall is shorter than the reading time
   *   shortWrong wrong pad += shortWrong·max(0, shortR − T)/shortR (no time to see where a quick leaf goes)
   *   wrongFlight wrong pad ×(1 + wrongFlight·max(0, T − 2.0)) (long falls: harder to keep track of which pad)
   *   swayWrong  wrong pad ×(1 + swayWrong·A/0.1) (a wide sway makes the target pad harder to read)
   *   swaySigma  σ += swaySigma·A/0.1 (a wide sway distracts from the landing beat)
   *   chordOne   on a chord: taps only one of the two leaves with this p (the other is missed late)
   *   chordWrong on a chord: the second thumb goes to the wrong (third) pad with this p
   *   beatWeber  σ_t = hypot(σ, beatWeber·beatLen): a "beat reader" (error ∝ beat interval, fall-blind) */
  // a 4-year-old on Easy: one button, wide noise, sometimes no tap, sometimes double taps
  kid4(r) {
    return {
      name: 'kid 4 (Easy)', sigma: r.range(0.11, 0.16), bias: r.range(0.04, 0.10), wrongLane: 0.25,
      skip: 0.10, lapseRate: 1 / 25, lapseDur: [2, 6], refr: 0.40, refrSkip: 0.45, doubleTap: 0.12,
      tempoSigma: 0.5, notice: 0.7
    };
  },
  // a 6-year-old on Normal: timing noise, wrong pad more often on long falls, wide sways and on chords
  kid6n(r) {
    return {
      name: 'kid 6 (sway + chords)', sigma: r.range(0.07, 0.10), bias: r.range(0.02, 0.06), wrongLane: r.range(0.07, 0.11),
      skip: 0.03, lapseRate: 1 / 45, lapseDur: [2, 4], refr: 0.25, refrSkip: 0.3, doubleTap: 0.05,
      tempoSigma: 0.4, notice: 0.9, wrongFlight: 0.5, swayWrong: 0.4, swaySigma: 0.01, chordOne: 0.35, chordWrong: 0.15
    };
  },
  // fall reader A: watches the whole fall; error grows with fall length (Sunset / Night are the hard ones)
  floatyReader(r) {
    return {
      name: 'fall reader: long falls hard', sigma: 0.06, bias: r.range(0.02, 0.05), wrongLane: 0.06,
      skip: 0.03, lapseRate: 1 / 60, lapseDur: [2, 4], refr: 0.25, refrSkip: 0.3, doubleTap: 0.04,
      tempoSigma: 0, notice: 5, chordOne: 0.15, weber: 0.035, wrongFlight: 0.5, swayWrong: 0.5
    };
  },
  // fall reader B: needs ~2 s to read a fall; the quicker falls of later laps are the hard ones
  heavyReader(r) {
    return {
      name: 'fall reader: short falls hard', sigma: 0.085, bias: r.range(0.02, 0.05), wrongLane: 0.05,
      skip: 0.03, lapseRate: 1 / 60, lapseDur: [2, 4], refr: 0.25, refrSkip: 0.3, doubleTap: 0.04,
      tempoSigma: 0, notice: 5, chordOne: 0.15, shortR: 2.0, shortK: 0.15, shortWrong: 0.15
    };
  },
  // control: a pure beat reader (error ∝ beat length, ignores the arcs) with the same floor-1 σ ≈ 0.09
  beatReader(r) {
    return {
      name: 'beat reader (fall-blind)', sigma: 0.05, bias: r.range(0.02, 0.05), wrongLane: 0.07,
      skip: 0.03, lapseRate: 1 / 60, lapseDur: [2, 4], refr: 0.25, refrSkip: 0.3, doubleTap: 0.04,
      tempoSigma: 0, notice: 5, chordOne: 0.15, beatWeber: 0.105
    };
  },
  // a 3-year-old on Easy: slow, late, often distracted
  toddler(r) {
    return {
      name: 'toddler 3–4', sigma: r.range(0.13, 0.18), bias: r.range(0.06, 0.12), wrongLane: 0.3,
      skip: 0.12, lapseRate: 1 / 20, lapseDur: [3, 7], refr: 0.45, refrSkip: 0.5, doubleTap: 0.12,
      tempoSigma: 0.6, notice: 0.6
    };
  }
};

function Human(PB, world, params, seed) {
  this.w = world; this.p = params; this.r = new PB.RNG(seed);
  this.desc = params;
  this._plans = []; this._seen = {}; this._level = -1; this._lastPlan = -1e9;
  this._lapseUntil = -1; this._nextLapse = params.lapseRate > 0 ? this._exp(1 / params.lapseRate) : 1e12;
}
Human.prototype._exp = function (mean) { return -Math.log(1 - this.r.next()) * mean; };
Human.prototype.step = function (dt) {
  const w = this.w, p = this.p, r = this.r;
  if (w.level !== this._level) { this._level = w.level; this._plans = []; this._seen = {}; this._lastPlan = -1e9; }
  if (w.state !== 'ready' && w.state !== 'playing') return;
  // attention lapses run on absolute play time (w.time)
  if (w.time >= this._nextLapse) {
    this._lapseUntil = w.time + r.range(p.lapseDur[0], p.lapseDur[1]);
    this._nextLapse = this._lapseUntil + this._exp(1 / p.lapseRate);
  }
  const now = w.songTime + (w._acc || 0), oneB = !!w.cfg.oneButton;
  const tempoK = 1 + (p.tempoSigma || 0) * Math.max(0, (w.bpm - 84) / 84);
  const notes = w.notes;
  for (let i = w._first || 0; i < notes.length; i++) {
    const n = notes[i];
    if (n.time > now + dt + p.notice) break;
    if (n.tLaunch !== undefined && n.tLaunch > now + dt) continue;      // not puffed yet: nothing to see
    if (n.state !== 'live' || this._seen[n.id]) continue;
    this._seen[n.id] = true;
    const absT = w.time + (n.time - now);
    if (absT < this._lapseUntil) continue;                               // looking away
    if (p.onlyLane !== undefined && n.lane !== p.onlyLane) continue;
    if (r.chance(p.skip)) continue;
    const T = n.time - (n.tLaunch !== undefined ? n.tLaunch : n.time - w.flight);
    const A = w.sway || 0;
    let sig = p.sigma * tempoK + (p.swaySigma || 0) * A / 0.1;
    if (p.weber) sig = Math.hypot(sig, p.weber * T);
    if (p.beatWeber) sig = Math.hypot(sig, p.beatWeber * w.beatLen);
    if (p.shortR) sig += (p.shortK || 0) * Math.max(0, p.shortR - T);
    let wl = p.wrongLane * (1 + (p.wrongFlight || 0) * Math.max(0, T - 2.0)) * (1 + (p.swayWrong || 0) * A / 0.1);
    if (p.shortR && p.shortWrong) wl += p.shortWrong * Math.max(0, p.shortR - T) / p.shortR;
    // chords: the partner leaf (same landing time, other drum)
    let chordWrong = false;
    if (n.chord) {
      const partner = notes.find(m => m !== n && m.chord && Math.abs(m.time - n.time) < 1e-9);
      if (partner && !this._seen[partner.id]) {           // first leaf of the chord we look at
        if (p.chordOne && r.chance(p.chordOne)) this._seen[partner.id] = true;   // only one thumb
      } else if (partner && p.chordWrong && r.chance(p.chordWrong)) chordWrong = true;
    }
    let t = n.time + p.bias + r.gauss() * sig;
    if (!(n.chord && p.chordOne !== undefined) && t - this._lastPlan < p.refr && r.chance(p.refrSkip)) continue;
    let lane = oneB ? -1 : n.lane;
    if (!oneB && chordWrong) lane = [0, 1, 2].find(l => l !== n.lane && !notes.some(m => m.chord && m.lane === l && Math.abs(m.time - n.time) < 1e-9));
    else if (!oneB && r.chance(Math.min(0.9, wl))) lane = n.lane === 1 ? (r.chance(0.5) ? 0 : 2) : 1;
    this._plans.push({ t, lane }); this._lastPlan = t;
    if (r.chance(p.doubleTap)) this._plans.push({ t: t + r.range(0.10, 0.20), lane });
  }
  this._plans.sort((a, b) => a.t - b.t);
  while (this._plans.length && this._plans[0].t < now + dt) {
    const q = this._plans.shift();
    if (w.state !== 'ready' && w.state !== 'playing') break;
    w.tap(q.lane, q.t - now);
  }
};

/* ------------------------------------------------------------------------------------------------
 * Spam exploit: a tap every U(60,120) ms with no regard to the leaves.
 *  mode 'both' = all three pads at once each tick, 'alt' = cycling pads 0→1→2, 'one' = always pad 0.
 * ------------------------------------------------------------------------------------------------ */
function Spam(PB, world, mode, seed, period) {
  this.w = world; this.mode = mode; this.r = new PB.RNG(seed); this.period = period || [0.06, 0.12];
  this.desc = { name: 'spam ' + mode, period: this.period };
  this._next = null; this._level = -1; this._k = 0;
}
Spam.prototype.step = function (dt) {
  const w = this.w;
  if (w.level !== this._level) { this._level = w.level; this._next = null; }
  if (w.state !== 'ready' && w.state !== 'playing') return;
  const now = w.songTime + (w._acc || 0);
  if (this._next === null) this._next = now;
  while (this._next < now + dt) {
    const off = this._next - now;
    if (this.mode === 'both') { w.tap(0, off); w.tap(1, off); w.tap(2, off); }
    else if (this.mode === 'alt') w.tap((this._k++) % 3, off);
    else w.tap(0, off);
    this._next += this.r.range(this.period[0], this.period[1]);
    if (w.state !== 'ready' && w.state !== 'playing') return;
  }
};

/* ------------------------------------------------------------------------------------------------
 * Metronome exploit: ignore the leaves, tap on every beat (σ = 30 ms). 'both' = all three pads each beat,
 * 'one' = pad 0 only. Landings all sit on the beat grid, so this needs no reading.
 * ------------------------------------------------------------------------------------------------ */
function Metronome(PB, world, mode, seed) {
  this.w = world; this.mode = mode; this.r = new PB.RNG(seed); this.desc = { name: 'metronome ' + mode };
  this._nb = null; this._level = -1;
}
Metronome.prototype.step = function (dt) {
  const w = this.w;
  if (w.level !== this._level) { this._level = w.level; this._nb = null; }
  if (w.state !== 'ready' && w.state !== 'playing') return;
  const now = w.songTime + (w._acc || 0), bl = w.beatLen;
  if (this._nb === null) this._nb = Math.ceil(now / bl);
  while (true) {
    const t = this._nb * bl + this.r.gauss() * 0.03;
    if (t >= now + dt) break;
    this._nb++;
    if (this.mode === 'both') { w.tap(0, t - now); w.tap(1, t - now); w.tap(2, t - now); } else w.tap(0, t - now);
    if (w.state !== 'ready' && w.state !== 'playing') return;
  }
};

/* Puff-beat exploit: ignore landings, tap at the moment Bolt puffs a leaf (the visible cue; puffs sit on the
 * beat grid, so they often coincide with an earlier leaf's landing). 'all' = all three pads, 'lane' = the pad
 * the puffed leaf is heading to, 'one' = the one-button / single tap. σ = 30 ms. */
function PuffTapper(PB, world, mode, seed) {
  this.w = world; this.mode = mode; this.r = new PB.RNG(seed); this.desc = { name: 'puff-beat tapper ' + mode };
  this._next = 0; this._level = -1;
}
PuffTapper.prototype.step = function (dt) {
  const w = this.w;
  if (w.level !== this._level) { this._level = w.level; this._next = 0; }
  if (w.state !== 'ready' && w.state !== 'playing') return;
  const now = w.songTime + (w._acc || 0), notes = w.notes;
  let lastT = -1e9;
  while (this._next < notes.length && notes[this._next].tLaunch < now + dt) {
    const n = notes[this._next++];
    if (Math.abs(n.tLaunch - lastT) < 1e-6 && this.mode !== 'lane') continue;   // chord: one puff moment
    lastT = n.tLaunch;
    const off = n.tLaunch + this.r.gauss() * 0.03 - now;
    if (this.mode === 'all') { w.tap(0, off); w.tap(1, off); w.tap(2, off); }
    else if (this.mode === 'lane') w.tap(n.lane, off);
    else w.tap(-1, off);
    if (w.state !== 'ready' && w.state !== 'playing') return;
  }
};

/* PB.Bot wrapper so all players look the same to run.js. */
function BotP(PB, world, skill, seed) {
  this.b = new PB.Bot(world, { skill, seed }); this.desc = { name: 'bot ' + skill, skill };
}
BotP.prototype.step = function (dt) { this.b.step(dt); };

/* Idle: never taps (sanity: Easy L1 can't be lost; Normal no-tap death time). */
function Idle() { this.desc = { name: 'idle (no taps)' }; }
Idle.prototype.step = function () {};

function makePlayer(PB, world, kind, seed) {
  if (kind.startsWith('bot:')) return new BotP(PB, world, +kind.slice(4), seed);
  if (kind === 'spamBoth') return new Spam(PB, world, 'both', seed);
  if (kind === 'spamAlt') return new Spam(PB, world, 'alt', seed);
  if (kind === 'spamOne') return new Spam(PB, world, 'one', seed);
  if (kind === 'spamFast') return new Spam(PB, world, 'both', seed, [0.04, 0.06]);
  if (kind === 'mashSlow') return new Spam(PB, world, 'one', seed, [0.20, 0.33]);
  if (kind === 'mashSlowBoth') return new Spam(PB, world, 'both', seed, [0.20, 0.33]);
  if (kind === 'beatBoth') return new Metronome(PB, world, 'both', seed);
  if (kind === 'beatOne') return new Metronome(PB, world, 'one', seed);
  if (kind === 'idle') return new Idle();
  if (kind === 'puffAll' || kind === 'tossAll') return new PuffTapper(PB, world, 'all', seed);
  if (kind === 'puffLane' || kind === 'tossLane') return new PuffTapper(PB, world, 'lane', seed);
  if (kind === 'puffOne' || kind === 'tossOne') return new PuffTapper(PB, world, 'one', seed);
  const pre = PRESETS[kind];
  if (!pre) throw new Error('unknown player ' + kind);
  const r0 = new PB.RNG(seed * 7919 + 13);
  return new Human(PB, world, pre(r0), seed * 31 + 7);
}

module.exports = { makePlayer, PRESETS, clamp };
