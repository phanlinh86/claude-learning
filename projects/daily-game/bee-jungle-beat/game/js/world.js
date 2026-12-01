/* Zuzu's Treehouse Beat — JB.CONFIG + JB.DIFFICULTY + JB.GEOM + JB.LEVELS + JB.World (headless, deterministic)
 *
 * ============================== CONVENTIONS ==============================
 *  The world is screen-independent. It works in the PLAY BOX P (docs/DESIGN.md §2): x ∈ [0,1] left→right,
 *  y ∈ [0,1] top→bottom (y DOWN). The renderer maps P affinely onto a screen rectangle, so parabolas stay
 *  parabolas. Bongo tosses every coin from GEOM.launch; it lands on GEOM.pads[lane] exactly at note.time.
 *
 *  update(dt) accepts any dt and runs fixed sub-steps of cfg.step (1/120 s) with an accumulator
 *  (w._acc = leftover time, 0..step). Same seed + same inputs at the same sub-step → same result.
 *  The CHART of level i depends only on (seed, i, difficulty config), never on how you played.
 *
 *  Tap timing: tap(lane, offset) judges at  t = songTime + _acc + offset, i.e. the real time of
 *  the call between two sub-steps (no 8 ms quantisation) plus the timing-offset setting.
 *
 *  Render: coins need no interpolation — call w.notePos(note, w.songTime + w._acc) every frame.
 *  Zuzu: at the start of each sub-step zuzu._ppos is saved:  pos = _ppos + (pos − _ppos) · (w._acc / w.cfg.step).
 *
 *  Song structure: songTime runs from −readyBeats·beatLen (count-in, state 'ready') to songLen.
 *  Notes (landings) sit on the beat / half-beat grid: note.beat ∈ ½ℤ, note.time = note.beat · beatLen.
 *  Every coin flies exactly flightBeats beats, so its toss (tLaunch) is on the same grid.
 *  w.readyBeats = max(cfg.readyBeats, flightBeats + 1): the first coin is always tossed during the count-in.
 * ========================================================================
 */
(function (JB) {
  'use strict';

  /* All tunables. Override per world with new JB.World({ config: {...} }) (e.g. JB.DIFFICULTY.easy). */
  var CONFIG = {
    name: 'normal',

    // --- timing
    step: 1 / 120,                 // s, fixed simulation sub-step (judging uses the exact call time anyway)
    maxDt: 0.5,                    // s, update() clamps dt (a hidden tab must not run a whole song in one frame)
    readyBeats: 4,                 // beats of count-in at least (3, 2, 1 … Go! on beat 0); raised to flightBeats+1
    clearedTime: 2.6,              // s in 'cleared' before the world starts the next level by itself
    lapBpm: 8,                     // BPM added per lap (after the Moon Lookout the day starts again a bit faster)
    lapBpmMax: 24,                 // BPM: the lap speed-up stops after 3 laps (endless play stays kid-playable)

    // --- toss physics (the twist; docs/MECHANICS.md §3). Units: P (play box) and s.
    minFlight: 0.75,               // s: a coin is never in the air for less (time to read the arc). flightBeats grows if needed
    spinK: 9,                      // rad per P of horizontal travel: rot = spinK·(x − launch.x) → spin rate ∝ vx
    rimRest: 0.22,                 // restitution of the rim "bonk" (vertical velocity reflected). Brief said ~0.45; 0.22 lets the
                                   //  coin reach the deck and bounce inside the 1.2 s life even on the floaty Moon floor
    missKick: [0.12, 0.22],        // P/s sideways speed after the bonk (seeded per coin, 65 % bounces back toward Bongo)
    deckRest: 0.45,                // restitution of each bounce on the deck (GEOM.deckY)
    deckBounces: 2,                // max bounces on the deck before the coin rolls
    deckFric: 0.8,                 // × horizontal speed at each deck impact
    rollDrag: 3,                   // 1/s exponential slow-down while rolling
    missFade: [0.75, 1.2],         // s after landing: fade from 1 → 0 over this interval, then invisible

    // --- chart (docs/MECHANICS.md §2)
    songSec: 60,                   // s target song length on lap 0 (bars = round(songSec / barLen))
    lapBars: 4,                    // extra bars per lap…
    songMaxSec: 75,                // …but never longer than this
    minGap: 0.24,                  // s, no two landings (any drums) closer than this, except the two coins of a chord
    eighthsFrom: 1,                // level index from which eighth-note pairs may appear (Normal: floor 2)
    crossEighths: false,           // eighth pairs that jump drums (hard only: too fast for small hands)
    wideFrom: 1,                   // level index from which a bar's two drums may be left + right (floor 1: neighbours only)
    maxDensity: 6,                 // notes per bar cap
    densStart: [1.5, 2.1, 2.5, 2.9], // avg notes / bar at the start of each floor (lap 0)
    densRamp: 1.2,                 // + this much by the end of the song
    densLap: 0.4,                  // + per lap
    repeatChance: 0.35,            // call-and-response: a bar repeats the previous rhythm with drums swapped
    laneKeep: 0.55,                // chance a bar keeps the previous bar's main drum (runs feel calmer)
    sunChance: 0.05,               // per coin (never in the first 2 bars or the ta-da bar)
    chordsFrom: 2,                 // level index from which chords may appear (Normal: floor 3; Hard 1; Easy never)
    chordChance: 0.12,             // per eligible quarter-note landing (≥ 1 beat of space on both sides)

    // --- judging windows (s, |tap − note.time|)
    perfectWin: 0.075,
    goodWin: 0.17,                 // playtest (fork): reaction-late kids still catch
    earlyWin: 0.34,                // tap earlier than goodWin but within this → the coin is missed early (anti-spam)
    oneButton: false,              // every tap is lane −1 ("any")
    wrongLaneMiss: true,           // a drum tap that hits nothing while ANOTHER drum has a coin inside goodWin misses that coin

    // --- buzz meter (groove 0..1)
    grooveStart: 0.6,
    perfectGain: 0.035,
    goodGain: 0.02,
    missCost: 0.08,                // also for early misses
    firstLevelCostMul: 0.5,        // × miss cost on level index 0: very winnable for a 6-year-old
    emptyCost: 0,                  // groove cost (× firstLevelCostMul) of a tap that catches nothing, on level 0 only
    grooveFloor: 0,                // groove can't drop below this…
    grooveFloorLevels: 0,          // …on level indices < this (Easy: 1 → floor 1 can't be lost)
    grooveLow: 0.25,               // 'groovelow' when crossing below

    // --- combo / score
    comboStep: 10,                 // catches per multiplier step
    multMax: 4,
    comboBreakMin: 5,              // 'combobreak' only for combos worth mentioning
    perfectPts: 100, goodPts: 50, sunMul: 3,
    clearBonus: 1000,              // × groove × (1 + lap)

    // --- Zuzu (spring between drums) and Bongo
    zuzuOmega: 44,                 // rad/s natural frequency of Zuzu's spring …
    zuzuZeta: 0.68,                // … damping ratio < 1 → ≈ 5 % overshoot, settles (±2 %) in ≈ 0.13 s
    tapTime: 0.18,                 // s of 'tap' frame after a tap
    tapFirst: 0.08,                // s: 'tap' always shows first, even on a perfect (then 'happy')
    happyStreak: 3,                // perfects in a row that make Zuzu happy
    happyTime: 0.5,                // s of 'happy' after such a perfect
    oopsTime: 0.45,                // s of zuzu.oops after a miss (renderer wobble; no extra frame)
    tossTime: 0.25                 // s of Bongo's 'toss' frame after a toss
  };

  /* Per-difficulty overrides of CONFIG keys. */
  var DIFFICULTY = {
    easy: {
      name: 'easy', oneButton: true,
      perfectWin: 0.10, goodWin: 0.22, earlyWin: 0.34, wrongLaneMiss: false,
      missCost: 0.035, firstLevelCostMul: 1,            // playtest: softer floor 1 → 2 step for 3–4-year-olds
      grooveFloor: 0.05, grooveFloorLevels: 1,
      minGap: 0.5, eighthsFrom: 99, chordsFrom: 99, maxDensity: 4,
      densStart: [1.2, 1.4, 1.8, 2.2], densRamp: 0.8, densLap: 0.3
    },
    normal: {
      name: 'normal',
      densStart: [1.5, 1.8, 2.1, 2.4],              // playtest: no density jump onto the long Moon arcs
      chordsFrom: 4,                                // playtest: chords only on the second climb (Rain/Moon were spikes)
      missCost: 0.07, firstLevelCostMul: 0.57,      // playtest: break-even ~70 %; floor-1 cost stays 0.04
      emptyCost: 0.02                               // fork playtest: an empty tap on floor 1 costs a little (anti-metronome)
    },
    hard: {
      name: 'hard',
      perfectWin: 0.055, goodWin: 0.09, earlyWin: 0.28,
      missCost: 0.13, firstLevelCostMul: 1,
      minGap: 0.18, eighthsFrom: 0, crossEighths: true, wideFrom: 0, chordsFrom: 1, chordChance: 0.16,
      densStart: [2.2, 2.8, 3.2, 3.6], densRamp: 1.4, densLap: 0.4
    }
  };

  /* Play box geometry (DESIGN §2). Read by everybody. */
  var GEOM = {
    launch: { x: 0.13, y: 0.40 },
    pads: [{ x: 0.42, y: 0.84 }, { x: 0.63, y: 0.84 }, { x: 0.84, y: 0.84 }],
    padHalfW: 0.075,
    deckY: 0.97,
    top: 0.02,
    zuzuY: 0.62
  };

  /* Floors. apexY = the arc's highest point in P (same for every drum and every lap); grav is solved from it
   * (see physics()). grav / flight below are the lap-0 values (filled in at load). */
  var LEVELS = [
    { key: 'roots', name: 'Root Hollow', floor: 1, bpm: 84, gravKind: 'normal', apexY: 0.22, flightBeats: 2 },
    { key: 'vines', name: 'Vine Lounge', floor: 2, bpm: 92, gravKind: 'floaty', apexY: 0.08, flightBeats: 3 },
    { key: 'rain', name: 'Rain Deck', floor: 3, bpm: 100, gravKind: 'heavy', apexY: 0.29, flightBeats: 2 },
    { key: 'moon', name: 'Moon Lookout', floor: 4, bpm: 104, gravKind: 'floaty', apexY: 0.06, flightBeats: 4 }
  ];

  /* 1-bar rhythm patterns. [beatOffset, 'A'|'B'] — A = this bar's main drum, B = its partner drum.
   * e = has eighths, x = has an eighth that jumps drums (hard only). Every pattern starts on 'A'. */
  var PATTERNS = [
    { e: 0, p: [[0, 'A']] },
    { e: 0, p: [[0, 'A'], [2, 'A']] },
    { e: 0, p: [[0, 'A'], [2, 'B']] },
    { e: 0, p: [[0, 'A'], [3, 'A']] },
    { e: 0, p: [[1, 'A'], [3, 'A']] },
    { e: 0, p: [[0, 'A'], [1, 'A'], [2, 'A']] },
    { e: 0, p: [[0, 'A'], [2, 'A'], [3, 'B']] },
    { e: 0, p: [[0, 'A'], [1, 'B'], [2, 'A']] },
    { e: 0, p: [[0, 'A'], [2, 'B'], [3, 'B']] },
    { e: 0, p: [[0, 'A'], [1, 'A'], [3, 'B']] },
    { e: 0, p: [[0, 'A'], [1, 'A'], [2, 'A'], [3, 'A']] },
    { e: 0, p: [[0, 'A'], [1, 'B'], [2, 'A'], [3, 'B']] },
    { e: 0, p: [[0, 'A'], [1, 'A'], [2, 'B'], [3, 'B']] },
    { e: 0, p: [[0, 'A'], [1, 'A'], [2, 'A'], [3, 'B']] },
    { e: 0, p: [[0, 'A'], [1, 'B'], [2, 'B'], [3, 'A']] },
    { e: 1, p: [[0, 'A'], [1, 'A'], [1.5, 'A'], [2, 'A']] },
    { e: 1, p: [[0, 'A'], [2, 'B'], [2.5, 'B'], [3, 'B']] },
    { e: 1, p: [[0, 'A'], [0.5, 'A'], [2, 'B'], [3, 'B']] },
    { e: 1, p: [[0, 'A'], [1, 'A'], [2, 'B'], [2.5, 'B'], [3, 'B']] },
    { e: 1, p: [[0, 'A'], [0.5, 'A'], [1, 'A'], [2, 'B'], [3, 'B']] },
    { e: 1, p: [[0, 'A'], [1, 'B'], [1.5, 'B'], [3, 'A'], [3.5, 'A']] },
    { e: 1, p: [[0, 'A'], [0.5, 'A'], [1, 'A'], [2, 'B'], [2.5, 'B'], [3, 'B']] },
    { e: 1, p: [[0, 'A'], [1, 'A'], [1.5, 'A'], [2, 'B'], [3, 'B'], [3.5, 'B']] },
    { e: 1, x: 1, p: [[0, 'A'], [0.5, 'B'], [2, 'A'], [2.5, 'B']] },
    { e: 1, x: 1, p: [[0, 'A'], [1, 'A'], [1.5, 'B'], [2, 'B'], [3, 'A'], [3.5, 'B']] }
  ];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function mixSeed(seed, i) {
    var h = (JB.RNG ? new JB.RNG(seed).seed : (seed >>> 0)) ^ Math.imul((i + 1) | 0, 0x9e3779b1);
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h ^= h >>> 13;
    return (h >>> 0) || 1;
  }
  function hash01(a, b) {                              // deterministic 0..1 from two integers
    var h = Math.imul((a | 0) ^ 0x27d4eb2d, 0x165667b1) ^ Math.imul((b | 0) + 0x3c6ef372, 0x9e3779b1);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  /* ------------------------------ physics of a floor ------------------------------
   * Flight from L = GEOM.launch to a pad, time T, gravity g (P/s², y down):
   *   x(τ) = x0 + vx·τ,   y(τ) = y0 + vy·τ + ½·g·τ²,   vx = Δx/T,   vy = (Δy − ½gT²)/T     (Δy = pad.y − y0 > 0)
   * Rise above the launch:  h = vy²/(2g) = (k − Δy)² / (4k)   with  k = ½·g·T²   — independent of T and of the drum!
   * So a floor is defined by its apex (h = launch.y − apexY): solve k = Δy + 2h + 2·√(h·(Δy + h)), then g = 2k/T².
   * Laps: bpm += lapBpm·lap (≤ lapBpmMax); flightBeats grows until T ≥ minFlight; the apex stays, g is re-solved. */
  function solveK(h) { var dy = GEOM.pads[0].y - GEOM.launch.y; return dy + 2 * h + 2 * Math.sqrt(h * (dy + h)); }
  function physics(tod, lap, cfg) {
    cfg = cfg || CONFIG;
    var L = LEVELS[((tod | 0) % 4 + 4) % 4];
    var bpm = L.bpm + Math.min(cfg.lapBpm * (lap || 0), cfg.lapBpmMax);
    var beatLen = 60 / bpm, fb = L.flightBeats;
    while (fb * beatLen < cfg.minFlight - 1e-9) fb++;
    var apexY = clamp(L.apexY, GEOM.top, 0.30);
    var h = GEOM.launch.y - apexY, k = solveK(h), T = fb * beatLen;
    return { bpm: bpm, beatLen: beatLen, flightBeats: fb, flight: T, grav: 2 * k / (T * T), apexY: apexY, gravKind: L.gravKind };
  }
  LEVELS.forEach(function (L, i) { var p = physics(i, 0); L.grav = +p.grav.toFixed(4); L.flight = +p.flight.toFixed(4); });

  /* ======================================================================= */
  function World(opts) {
    opts = opts || {};
    var cfg = {}, k;
    for (k in CONFIG) cfg[k] = CONFIG[k];
    if (opts.config) for (k in opts.config) cfg[k] = opts.config[k];
    this.cfg = cfg;
    this.seed = opts.seed !== undefined ? opts.seed : 1;
    this._events = [];
    this._nextId = 1;
    this.reset();
  }
  World.CONFIG = CONFIG;
  World.PATTERNS = PATTERNS;
  World.physics = physics;
  World.solveK = solveK;

  World.prototype._emit = function (e) { this._events.push(e); };
  World.prototype.drainEvents = function () { var e = this._events; this._events = []; return e; };

  World.prototype.reset = function () {
    var c = this.cfg;
    this.time = 0;
    this._acc = 0;
    this.deadT = -1;                 // s since the buzz meter ran out (−1 = awake)
    this.score = 0;
    this.groove = c.grooveStart;
    this.combo = 0; this.maxCombo = 0; this.mult = 1;
    this._perfRun = 0;
    this.levelsCleared = 0;
    this.stats = { perfect: 0, good: 0, miss: 0, early: 0, sun: 0, chords: 0, taps: 0 };
    this.zuzu = { lane: 1, pos: 1, _ppos: 1, vel: 0, frame: 'idle', tapT: 99, happy: 0, sleepy: 0, oops: 0 };
    this.kit = this.zuzu;            // alias kept for the fork's main.js (w.kit.lane)
    this.bongo = { frame: 'idle', tossT: 99 };
    this._events = [];
    this._emit({ type: 'start' });
    this.startLevel(0);
  };

  /* Start level i (tod = i % 4 = floor index, lap = i / 4). Keeps score / groove / combo. */
  World.prototype.startLevel = function (i) {
    var c = this.cfg;
    i = Math.max(0, i | 0);
    this.level = i;
    this.tod = i % 4;
    this.lap = Math.floor(i / 4);
    var ph = physics(this.tod, this.lap, c);
    this.bpm = ph.bpm;
    this.beatLen = ph.beatLen;
    this.flightBeats = ph.flightBeats;
    this.flight = ph.flight;
    this.grav = ph.grav;
    this.gravKind = ph.gravKind;
    this.apexY = ph.apexY;
    this.approach = this.flight;     // fork name: how long a coin is visible before it lands
    this.readyBeats = Math.max(c.readyBeats, this.flightBeats + 1);
    this.songTime = -this.readyBeats * this.beatLen;
    this.beat = this.songTime / this.beatLen;
    this._nextBeat = -this.readyBeats;
    this.state = 'ready';
    this._clearT = 0;
    this._first = 0;                 // index of the first note that may still be live
    this._nextToss = 0;              // index of the next coin to toss
    this._done = false;
    this._bounce = {};
    this._genChart();
    var z = this.zuzu;
    z.happy = 0; z.oops = 0; z.sleepy = 0;
    this.progress = 0;
    this._emit({ type: 'level', level: i, tod: this.tod, name: LEVELS[this.tod].name, bpm: this.bpm, lap: this.lap,
      gravKind: this.gravKind, grav: this.grav, flightBeats: this.flightBeats });
  };

  /* ------------------------------ chart ------------------------------ */
  function neighbour(rng, a) { return a === 1 ? (rng.chance(0.5) ? 0 : 2) : 1; }
  function otherLane(rng, a, wide) {
    if (!wide) return neighbour(rng, a);
    var o = [0, 1, 2].filter(function (l) { return l !== a; });
    return rng.pick(o);
  }

  World.prototype._genChart = function () {
    var c = this.cfg, rng = new JB.RNG(mixSeed(this.seed, this.level)), self = this;
    var bl = this.beatLen, barLen = 4 * bl, lap = this.lap, tod = this.tod, L = this.level;
    var bars = Math.round(c.songSec / barLen) + c.lapBars * lap;
    bars = clamp(bars, 6, Math.floor(c.songMaxSec / barLen));
    var lastBar = bars - 1;
    var allowE = L >= c.eighthsFrom, allowX = allowE && c.crossEighths, wide = L >= c.wideFrom;
    var d0 = c.densStart[Math.min(tod, 3)] + c.densLap * lap, d1 = d0 + c.densRamp;
    var pool = {};                                       // count → patterns allowed
    PATTERNS.forEach(function (p) {
      if (p.e && !allowE) return;
      if (p.x && !allowX) return;
      var n = p.p.length; if (n > c.maxDensity) return;
      (pool[n] = pool[n] || []).push(p);
    });
    function pickN(n) { while (n > 1 && !pool[n]) n--; return rng.pick(pool[n]); }
    function laneOf(pat, j, A, B) { return pat.p[j][1] === 'A' ? A : B; }

    var raw = [], prevPat = null, prevA = rng.int(3), prevB = otherLane(rng, prevA, wide), lastLane = prevA;
    for (var bar = 0; bar < bars; bar++) {
      var pat, A, B, n;
      if (bar === 0) { pat = PATTERNS[0]; A = prevA; B = prevB; }
      else if (bar === lastBar) {
        pat = PATTERNS[0];
        A = wide ? rng.int(3) : clamp(lastLane + rng.int(3) - 1, 0, 2); B = otherLane(rng, A, wide);
      } else if (bar === 1 && L === 0) { pat = PATTERNS[rng.chance(0.5) ? 1 : 2]; A = prevA; B = prevB; }
      else {
        var u = bar / lastBar, target = d0 + (d1 - d0) * u;
        var phs = bar % 8;
        if (phs === 6 || phs === 7) target += 0.5;          // build-up at the end of an 8-bar phrase
        else if (phs === 0) target -= 0.5;                  // breather at the start of the next
        n = clamp(Math.round(target + rng.range(-0.5, 0.5)), 1, c.maxDensity);
        if (bar === 1) n = Math.min(n, 3);
        if (prevPat && rng.chance(c.repeatChance) && Math.abs(prevPat.p.length - n) <= 1 && bar > 1) {
          pat = prevPat; A = prevB; B = prevA;              // call-and-response: same rhythm, drums swapped
        } else {
          pat = pickN(n);
          if (rng.chance(c.laneKeep)) A = prevA;
          else if (!wide) {                                 // floor 1: only to a drum next to the last coin's drum
            var cand = [0, 1, 2].filter(function (l) { return l !== prevA && Math.abs(l - lastLane) <= 1; });
            A = cand.length ? rng.pick(cand) : prevA;
          } else A = otherLane(rng, prevA, true);
          B = otherLane(rng, A, wide);
        }
        if (!wide && Math.abs(A - lastLane) > 1) { A = 1; B = otherLane(rng, A, false); }   // safety (swap case)
      }
      // no 0.25 s cross-drum jump: if the previous bar ended on beat 3.5 and this bar starts on its downbeat,
      // the first coin stays on that drum (unless fast cross-drum eighths are allowed, i.e. Hard)
      if (!allowX && prevPat && bar > 0 && prevPat.p[prevPat.p.length - 1][0] === 3.5 && pat.p[0][0] === 0 && A !== lastLane) {
        A = lastLane; if (B === A) B = otherLane(rng, A, wide);
      }
      prevPat = pat; prevA = A; prevB = B;
      for (var j = 0; j < pat.p.length; j++) raw.push({ beat: bar * 4 + pat.p[j][0], lane: laneOf(pat, j, A, B), bar: bar });
      lastLane = laneOf(pat, pat.p.length - 1, A, B);
    }
    raw.sort(function (a, b) { return a.beat - b.beat || a.lane - b.lane; });
    // pitch: a gentle random walk on the scale (0..7); the right drum leans up; downbeats snap to chord tones
    var pitch = 0, CHORD = [0, 2, 4, 7];
    for (var q = 0; q < raw.length; q++) {
      var r = raw[q];
      if (q > 0) {
        var st = rng.pick([-2, -1, -1, 0, 1, 1, 2]) + (r.lane - 1) * 0.4;
        pitch = clamp(Math.round(pitch + st), 0, 7);
        if (r.beat % 4 === 0) {
          var best = 0; for (var cc = 0; cc < 4; cc++) if (Math.abs(CHORD[cc] - pitch) < Math.abs(best - pitch)) best = CHORD[cc];
          pitch = best;
        }
      }
      r.pitch = r.bar === lastBar ? 7 : pitch;
      r.kind = (r.bar >= 2 && r.bar < lastBar && rng.chance(c.sunChance)) ? 'sun' : 'coin';
    }
    // min-gap filter (any drums): keep the earlier note
    var list = [], lastT = -1e9;
    for (q = 0; q < raw.length; q++) {
      var t = raw[q].beat * bl;
      if (t - lastT < c.minGap - 1e-9) continue;
      raw[q].chord = false;
      list.push(raw[q]); lastT = t;
    }
    // chords: a second coin on another drum at the same landing, only with ≥ 1 beat of air on both sides
    if (L >= c.chordsFrom) {
      var out = [];
      for (q = 0; q < list.length; q++) {
        var a = list[q];
        out.push(a);
        if (a.bar < 2 || a.bar >= lastBar || a.beat % 1 !== 0 || q === 0 || q === list.length - 1) continue;
        if (a.beat - list[q - 1].beat < 1 - 1e-9 || list[q + 1].beat - a.beat < 1 - 1e-9) continue;
        if (out.length >= 2 && out[out.length - 2].chord) continue;
        if (!rng.chance(c.chordChance)) continue;
        var pl = otherLane(rng, a.lane, c.crossEighths);
        a.chord = true;
        out.push({ beat: a.beat, lane: pl, bar: a.bar, pitch: Math.min(7, a.pitch + 2), kind: 'coin', chord: true });
      }
      list = out;
      list.sort(function (x, y) { return x.beat - y.beat || x.lane - y.lane; });
    }
    var songLen = lastBar * 4 * bl + bl;               // ends one beat after the ta-da coin
    this.notes = list.map(function (r) {
      var nt = { id: self._nextId++, lane: r.lane, time: r.beat * bl, beat: r.beat, kind: r.kind, pitch: r.pitch, chord: !!r.chord,
        state: 'live', judge: null, err: 0, tDone: 0 };
      self._launch(nt);
      return nt;
    });
    this.songLen = songLen;
    this.bars = bars;
    this._songEnd = list.length ? list[list.length - 1].beat * bl + c.goodWin + bl : songLen;
  };

  /* Fill a note's flight: tLaunch, x0, y0, vx, vy (P/s) and g, from the current floor physics. */
  World.prototype._launch = function (n) {
    var T = this.flight, g = this.grav, pad = GEOM.pads[n.lane] || GEOM.pads[0], L0 = GEOM.launch;
    n.tLaunch = n.time - T;
    n.x0 = L0.x; n.y0 = L0.y;
    n.vx = (pad.x - L0.x) / T;
    n.vy = (pad.y - L0.y - 0.5 * g * T * T) / T;
    n.g = g;
    return n;
  };

  /* ------------------------------ coin positions ------------------------------ */
  /* notePos(note, t) → { x, y, rot, alpha, vis } in P.  t = render song time (songTime + _acc).
   *  - before the toss: vis false (at the launch point);
   *  - in flight (tLaunch ≤ t ≤ time): the parabola, whatever the state ('live' or an early 'miss');
   *  - after landing, not caught: the rim bonk → deck bounces → roll, fading out by missFade[1] s after landing
   *    (starts at landing even while still 'live' inside the late good window, so the bonk is on the beat);
   *  - 'hit': vis false (the renderer draws its own fly-to-the-jar fx from the hit event). */
  World.prototype.notePos = function (n, t) {
    var c = this.cfg, L0 = GEOM.launch;
    if (n.vx === undefined) this._launch(n);
    var g = n.g, tau = t - n.tLaunch, x, y;
    if (tau < 0) return { x: n.x0, y: n.y0, rot: 0, alpha: 0, vis: false };
    if (t <= n.time || n.state === 'hit') {
      var tt = Math.min(tau, n.time - n.tLaunch);
      x = n.x0 + n.vx * tt; y = n.y0 + n.vy * tt + 0.5 * g * tt * tt;
      return { x: x, y: y, rot: c.spinK * (x - L0.x), alpha: n.state === 'hit' ? 0 : 1, vis: n.state !== 'hit' };
    }
    var s = t - n.time, b = this._bounceOf(n);
    if (s >= c.missFade[1]) return { x: b.end.x, y: b.end.y, rot: c.spinK * (b.end.x - L0.x), alpha: 0, vis: false };
    var p = evalBounce(b, s, g, c.rollDrag);
    var alpha = s <= c.missFade[0] ? 1 : clamp((c.missFade[1] - s) / (c.missFade[1] - c.missFade[0]), 0, 1);
    return { x: p.x, y: p.y, rot: c.spinK * (p.x - L0.x), alpha: alpha, vis: true };
  };

  /* Bounce segments of a missed coin (cached per note). Segment k: ballistic from (x, y) with (vx, vy) at time t0
   * after landing until it reaches deckY; the last one is the roll (y = deckY, x eases with rollDrag). */
  World.prototype._bounceOf = function (n) {
    var key = n.id + ':' + n.lane;
    if (this._bounce[key]) return this._bounce[key];
    var c = this.cfg, g = n.g, T = n.time - n.tLaunch, pad = GEOM.pads[n.lane] || GEOM.pads[0], deck = GEOM.deckY;
    var vyL = n.vy + g * T;                                         // landing speed (down, > 0)
    var r1 = hash01(this.seed, n.id * 7 + 1), r2 = hash01(this.seed, n.id * 7 + 2);
    var sign = r1 < 0.65 ? -1 : 1;                                  // 65 % back toward Bongo
    var mag = c.missKick[0] + (c.missKick[1] - c.missKick[0]) * r2;
    if (pad.x + sign * mag * 1.2 > 0.98) sign = -1;                 // the right drum never kicks out of the box
    var segs = [], x = pad.x, y = pad.y, vx = sign * mag, vy = -c.rimRest * vyL, t0 = 0, impacts = [];
    for (var k = 0; k <= c.deckBounces; k++) {
      var d = deck - y, dt = (-vy + Math.sqrt(Math.max(0, vy * vy + 2 * g * d))) / g;   // y + vy·τ + ½gτ² = deck
      segs.push({ t0: t0, x: x, y: y, vx: vx, vy: vy, dur: dt });
      t0 += dt; x += vx * dt; y = deck;
      var vi = vy + g * dt;
      impacts.push(t0);
      vy = -c.deckRest * vi; vx *= c.deckFric;
      if (-vy < 0.04) break;
    }
    var roll = { t0: t0, x: x, vx: vx };
    var tEnd = Math.max(0, c.missFade[1] - t0), k2 = c.rollDrag;
    var end = { x: x + vx * (1 - Math.exp(-k2 * tEnd)) / k2, y: deck };
    var b = { segs: segs, roll: roll, end: end, impacts: impacts, vx0: sign * mag, vy0: -c.rimRest * vyL };
    this._bounce[key] = b;
    return b;
  };

  function evalBounce(b, s, g, drag) {
    for (var i = 0; i < b.segs.length; i++) {
      var sg = b.segs[i];
      if (s < sg.t0 + sg.dur) {
        var u = s - sg.t0;
        return { x: sg.x + sg.vx * u, y: Math.min(GEOM.deckY, sg.y + sg.vy * u + 0.5 * g * u * u) };
      }
    }
    var r = b.roll, w = s - r.t0;
    return { x: r.x + r.vx * (1 - Math.exp(-drag * w)) / drag, y: GEOM.deckY };
  }

  /* ------------------------------ input ------------------------------ */
  /* tap(lane [, offset]): lane 0 | 1 | 2 | −1 (any). offset (s) is added to the tap time (timing-offset setting).
   * Returns the resulting event ({type:'hit'|'miss'|'empty'}) or null if ignored. */
  World.prototype.tap = function (lane, offset) {
    var c = this.cfg;
    if (this.state !== 'playing' && this.state !== 'ready') return null;
    lane = (c.oneButton || lane === undefined || lane === null || lane < 0) ? -1 : clamp(lane | 0, 0, 2);
    var t = this.songTime + this._acc + (+offset || 0);
    var z = this.zuzu, notes = this.notes, i, n, best = null;
    this.stats.taps++;
    z.tapT = 0;
    if (lane >= 0) z.lane = lane;
    this._emit({ type: 'tap', lane: lane });
    for (i = this._first; i < notes.length; i++) {
      n = notes[i];
      if (n.time - t > c.earlyWin) break;
      if (n.state !== 'live' || (lane >= 0 && n.lane !== lane)) continue;
      if (Math.abs(t - n.time) <= c.goodWin + 1e-9) { best = n; break; }
    }
    if (best) return this._hit(best, t - best.time);
    // too early? (anti-spam): the earliest live coin (on the drum) that is earlyWin-near → missed early
    for (i = this._first; i < notes.length; i++) {
      n = notes[i];
      if (n.time - t > c.earlyWin + 1e-9) break;
      if (n.state !== 'live' || (lane >= 0 && n.lane !== lane)) continue;
      if (n.time - t > c.goodWin) {
        if (lane < 0) z.lane = n.lane;
        return this._miss(n, true, t);
      }
    }
    // wrong drum: another drum has a coin inside the good window → that coin is missed now
    if (c.wrongLaneMiss && lane >= 0) {
      for (i = this._first; i < notes.length; i++) {
        n = notes[i];
        if (n.time - t > c.goodWin + 1e-9) break;
        if (n.state === 'live' && n.lane !== lane && Math.abs(t - n.time) <= c.goodWin + 1e-9) return this._miss(n, false, t);
      }
    }
    var e = { type: 'empty', lane: lane };
    this._emit(e);
    if (c.emptyCost > 0 && this.level === 0 && this.state === 'playing') this._addGroove(-c.emptyCost * c.firstLevelCostMul);
    return e;
  };

  World.prototype._hit = function (n, err) {
    var c = this.cfg, z = this.zuzu, s = this.stats;
    var judge = Math.abs(err) <= c.perfectWin + 1e-9 ? 'perfect' : 'good';
    n.state = 'hit';
    n.judge = judge; n.err = err; n.tDone = this.songTime;
    z.lane = n.lane;
    this.combo++;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    var points = (judge === 'perfect' ? c.perfectPts : c.goodPts) * this.mult * (n.kind === 'sun' ? c.sunMul : 1);
    s[judge]++;
    if (n.kind === 'sun') s.sun++;
    if (n.chord) {
      var partner = this._chordPartner(n);
      if (partner && partner.state === 'hit') s.chords++;
    }
    if (judge === 'perfect') { this._perfRun++; if (this._perfRun >= c.happyStreak) z.happy = c.happyTime; }
    else this._perfRun = 0;
    var e = { type: 'hit', id: n.id, lane: n.lane, judge: judge, err: err, points: points, kind: n.kind, pitch: n.pitch,
      combo: this.combo, mult: this.mult, chord: !!n.chord, vx: n.vx, vy: n.vy + n.g * (n.time - n.tLaunch) };
    this.score += points;
    this._addGroove(judge === 'perfect' ? c.perfectGain : c.goodGain);
    this._emit(e);
    if (this.combo % c.comboStep === 0 && this.mult < c.multMax) {
      this.mult++;
      this._emit({ type: 'multup', mult: this.mult });
    }
    return e;
  };

  World.prototype._chordPartner = function (n) {
    for (var i = Math.max(0, this._first - 2); i < this.notes.length; i++) {
      var m = this.notes[i];
      if (m.time > n.time + 1e-9) break;
      if (m !== n && m.chord && Math.abs(m.time - n.time) < 1e-9) return m;
    }
    return null;
  };

  World.prototype._miss = function (n, early, t) {
    var c = this.cfg, e;
    n.state = 'miss';
    n.judge = null; n.err = t !== undefined ? t - n.time : c.goodWin; n.tDone = this.songTime;
    if (this.combo >= c.comboBreakMin) this._emit({ type: 'combobreak', combo: this.combo });
    this.combo = 0; this.mult = 1; this._perfRun = 0;
    var mul = (this.level === 0) ? c.firstLevelCostMul : 1;
    this.stats.miss++;
    if (early) this.stats.early++;
    this.zuzu.oops = c.oopsTime;
    e = { type: 'miss', id: n.id, lane: n.lane, kind: n.kind, early: !!early };
    this._emit(e);
    this._addGroove(-c.missCost * mul);
    return e;
  };

  World.prototype._addGroove = function (d) {
    var c = this.cfg, g0 = this.groove;
    var floor = this.level < c.grooveFloorLevels ? c.grooveFloor : 0;
    var g = clamp(g0 + d, 0, 1);
    if (d < 0 && g < floor) g = Math.min(g0, floor);
    this.groove = g;
    if (g0 >= c.grooveLow && g < c.grooveLow) this._emit({ type: 'groovelow' });
    if (g <= 0 && this.state !== 'dead') this._setDead();
  };

  World.prototype._setDead = function () {
    this.groove = 0;
    this.state = 'dead';
    this.deadT = 0;
    this.zuzu.sleepy = 1;
    this._emit({ type: 'dead', score: this.score });
  };
  /* Test helper: empty the buzz meter → 'dead' (emits 'dead' once). */
  World.prototype._die = function () { if (this.state !== 'dead') { this.groove = 0; this._setDead(); } };

  /* ------------------------------ simulation ------------------------------ */
  World.prototype.update = function (dt) {
    var h = this.cfg.step;
    dt = clamp(+dt || 0, 0, this.cfg.maxDt);
    this._acc += dt;
    while (this._acc >= h - 1e-9) { this._acc -= h; this._step(h); }
    if (this._acc < 0) this._acc = 0;
  };

  World.prototype._step = function (h) {
    var c = this.cfg, z = this.zuzu, b = this.bongo;
    z._ppos = z.pos;
    this.time += h;
    if (this.deadT >= 0) this.deadT += h;
    z.tapT += h; b.tossT += h;
    if (z.oops > 0) z.oops = Math.max(0, z.oops - h);
    if (z.happy > 0) z.happy = Math.max(0, z.happy - h);

    if (this.state === 'ready' || this.state === 'playing') {
      this.songTime += h;
      this.beat = this.songTime / this.beatLen;
      while (this._nextBeat * this.beatLen <= this.songTime + 1e-9) {
        var nb = this._nextBeat++;
        if (nb >= -3 && nb <= 0) this._emit({ type: 'count', n: nb === 0 ? 0 : -nb });
        if (nb >= 0 && this.state === 'ready') this.state = 'playing';
        this._emit({ type: 'beat', beat: nb, bar: Math.floor(nb / 4), down: ((nb % 4) + 4) % 4 === 0 });
      }
      if (this.state === 'ready' && this.songTime >= 0) this.state = 'playing';
      this._tosses();
      this._resolveMisses();
      this.progress = clamp(this.songTime / this.songLen, 0, 1);
      if (this.state === 'playing' && !this._done && this.songTime >= this._songEnd) this._finishSong();
    } else if (this.state === 'cleared') {
      this.songTime += h;
      this.beat = this.songTime / this.beatLen;
      this._clearT += h;
      if (this._clearT >= c.clearedTime) this.startLevel(this.level + 1);
    } else if (this.state === 'dead') {
      this.beat += h / this.beatLen;   // song clock frozen; keep a beat phase for idle bobbing
    }
    b.frame = b.tossT < c.tossTime ? 'toss' : 'idle';
    this._updateZuzu(h);
  };

  World.prototype._tosses = function () {
    var notes = this.notes;
    while (this._nextToss < notes.length && notes[this._nextToss].tLaunch <= this.songTime + 1e-9) {
      var n = notes[this._nextToss++];
      this.bongo.tossT = 0;
      this._emit({ type: 'toss', id: n.id, lane: n.lane, kind: n.kind });
    }
  };

  World.prototype._resolveMisses = function () {
    var c = this.cfg, notes = this.notes, t = this.songTime;
    while (this._first < notes.length && notes[this._first].state !== 'live') this._first++;
    for (var i = this._first; i < notes.length; i++) {
      var n = notes[i];
      if (n.time + c.goodWin >= t) break;
      if (n.state === 'live') { this._miss(n, false); if (this.state === 'dead') return; }
    }
  };

  World.prototype._finishSong = function () {
    this._done = true;
    var bonus = Math.round(this.groove * this.cfg.clearBonus) * (1 + this.lap);
    this.score += bonus;
    this.state = 'cleared';
    this._clearT = 0;
    this.levelsCleared++;
    this._emit({ type: 'songdone' });
    this._emit({ type: 'cleared', bonus: bonus, level: this.level });
  };

  /* Zuzu: under-damped spring toward the target drum (exact solution per sub-step → frame-rate independent).
   *   d'' = −ω²d − 2ζωd',  d = pos − lane.  ζ 0.68 → overshoot e^(−πζ/√(1−ζ²)) ≈ 5 %, settles (±2 %) in ≈ 0.13 s. */
  World.prototype._updateZuzu = function (h) {
    var c = this.cfg, z = this.zuzu;
    var om = c.zuzuOmega, ze = c.zuzuZeta, wd = om * Math.sqrt(1 - ze * ze);
    var d0 = z.pos - z.lane, v0 = z.vel, ex = Math.exp(-ze * om * h), co = Math.cos(wd * h), si = Math.sin(wd * h);
    var B = (v0 + ze * om * d0) / wd;
    var d = ex * (d0 * co + B * si);
    var v = ex * ((B * wd - ze * om * d0) * co - (d0 * wd + ze * om * B) * si);
    z.pos = clamp(z.lane + d, -0.25, 2.25); z.vel = v;
    if (Math.abs(d) < 1e-5 && Math.abs(v) < 1e-4) { z.pos = z.lane; z.vel = 0; }
    var happy = z.happy > 0 || this.state === 'cleared';
    z.frame = this.state === 'dead' ? 'sleepy' : z.tapT < c.tapFirst ? 'tap' : happy ? 'happy' : z.tapT < c.tapTime ? 'tap' : 'idle';
  };

  World.prototype._noteById = function (id) {
    for (var i = 0; i < this.notes.length; i++) if (this.notes[i].id === id) return this.notes[i];
    return null;
  };

  World.prototype.getState = function () {
    var live = 0, air = 0, t = this.songTime + this._acc;
    for (var i = 0; i < this.notes.length; i++) {
      var n = this.notes[i];
      if (n.state === 'live') { live++; if (n.tLaunch <= t) air++; }
    }
    return {
      state: this.state, level: this.level, tod: this.tod, lap: this.lap, bpm: this.bpm,
      gravKind: this.gravKind, grav: +this.grav.toFixed(4), flight: +this.flight.toFixed(4), flightBeats: this.flightBeats,
      songTime: this.songTime, songLen: this.songLen, progress: this.progress,
      score: this.score, groove: this.groove, combo: this.combo, maxCombo: this.maxCombo, mult: this.mult,
      notes: this.notes.length, live: live, inAir: air, levelsCleared: this.levelsCleared,
      zuzu: { lane: this.zuzu.lane, pos: this.zuzu.pos, frame: this.zuzu.frame }, bongo: this.bongo.frame,
      stats: JSON.parse(JSON.stringify(this.stats))
    };
  };

  JB.CONFIG = CONFIG;
  JB.DIFFICULTY = DIFFICULTY;
  JB.GEOM = GEOM;
  JB.LEVELS = LEVELS;
  JB.World = World;
})(window.JB = window.JB || {});
