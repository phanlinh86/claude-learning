/* Pim's Leaf Factory — PB.CONFIG + PB.DIFFICULTY + PB.GEOM + PB.LEVELS + PB.World (headless, deterministic)
 *
 * ============================== CONVENTIONS ==============================
 *  The world is screen-independent. It works in the PLAY BOX P (docs/DESIGN.md §2): x ∈ [0,1] left→right,
 *  y ∈ [0,1] top→bottom (y DOWN). The renderer maps P affinely onto a screen rectangle.
 *  Bolt puffs every leaf out of his chute at GEOM.launch; it flutters down (air drag + a beat-locked pendulum
 *  sway) and lands on GEOM.pads[lane] exactly at note.time.  docs/MECHANICS.md has the equations.
 *
 *  update(dt) accepts any dt and runs fixed sub-steps of cfg.step (1/120 s) with an accumulator
 *  (w._acc = leftover time, 0..step). Same seed + same inputs at the same sub-step → same result.
 *  The CHART of level i depends only on (seed, i, difficulty config), never on how you played.
 *
 *  Tap timing: tap(lane, offset) judges at  t = songTime + _acc + offset, i.e. the real time of
 *  the call between two sub-steps (no 8 ms quantisation) plus the timing-offset setting.
 *
 *  Render: leaves need no interpolation — call w.notePos(note, w.songTime + w._acc) every frame (pure, closed form).
 *  Pim: at the start of each sub-step pim._ppos / pim._pscale are saved:
 *       pos = _ppos + (pos − _ppos) · (w._acc / w.cfg.step),  same for scale.
 *
 *  Song structure: songTime runs from −readyBeats·beatLen (count-in, state 'ready') to songLen.
 *  Notes (landings) sit on the beat / half-beat grid: note.beat ∈ ½ℤ, note.time = note.beat · beatLen.
 *  Every leaf falls exactly flightBeats beats, so its puff (tLaunch) is on the same grid.
 *  w.readyBeats = max(cfg.readyBeats, flightBeats + 1): the first leaf is always puffed during the count-in.
 * ========================================================================
 */
(function (PB) {
  'use strict';

  /* All tunables. Override per world with new PB.World({ config: {...} }) (e.g. PB.DIFFICULTY.easy). */
  var CONFIG = {
    name: 'normal',

    // --- timing
    step: 1 / 120,                 // s, fixed simulation sub-step (judging uses the exact call time anyway)
    maxDt: 0.5,                    // s, update() clamps dt (a hidden tab must not run a whole song in one frame)
    readyBeats: 4,                 // beats of count-in at least (3, 2, 1 … Go! on beat 0); raised to flightBeats+1
    clearedTime: 2.6,              // s in 'cleared' before the world starts the next level by itself
    lapBpm: 8,                     // BPM added per lap (after the Night Shift a new day starts a bit faster)
    lapBpmMax: 24,                 // BPM: the lap speed-up stops after 3 laps (endless play stays kid-playable)

    // --- leaf fall (docs/MECHANICS.md §2). Units: P (play box) and s.
    minFlight: 0.9,                // s: a leaf is never in the air for less. flightBeats grows on fast laps if needed
    popUp: 0.28,                   // P/s: the small upward puff out of the chute (v0 = −popUp)
    swayEnd: 0.8,                  // fraction of the flight after which the sway is 0 (the last 20 % falls straight;
                                   //  at 2/3 of the flight the sway is already ≤ 25 % of A: the final third is calm)
    tiltK: 2.2,                    // rad per (P/s) of sway velocity: the pendulum tilt…
    tiltMax: 0.7,                  // …bounded smoothly by ±tiltMax rad (tanh)
    flutter: 0.12,                 // rad: small extra flutter wobble on top of the tilt (fades to 30 % by landing)
    flutterHz: 2.2,                // Hz of that wobble (per-leaf seeded phase)

    // --- missed leaf: skid off the rim → flutter down to the floor → settle flat → fade
    missKick: [0.45, 0.6],         // P/s sideways skid speed off the pad (seeded per leaf, direction seeded, kept in the box)
    missDragX: 3.5,                // 1/s: the skid slows exponentially (total slide = kick / missDragX ≈ 0.13–0.17 P)
    missHop: 0.025,                // P: little hop along the pad top before it slips over the rim
    missSway: 0.02,                // P: damped sway amplitude while it flutters down to the floor
    missSwayHz: 2.4,               // Hz of that sway
    missSwayDecay: 0.35,           // s: e-folding time of the sway
    missTip: 0.6,                  // rad: it tips over the rim towards the skid direction
    missFade: [0.95, 1.3],         // s after landing: alpha 1 → 0 over this interval, then invisible

    // --- chart (docs/MECHANICS.md §3)
    songSec: 60,                   // s target song length on lap 0 (bars = round(songSec / barLen))
    lapBars: 4,                    // extra bars per lap…
    songMaxSec: 75,                // …but never longer than this
    minGap: 0.24,                  // s, no two landings (any pads) closer than this, except the two leaves of a chord
    eighthsFrom: 1,                // level index from which eighth-note pairs may appear (Normal: shift 2)
    crossEighths: false,           // eighth pairs that jump pads (hard only: too fast for small hands)
    wideFrom: 1,                   // level index from which a bar's two pads may be left + right (shift 1: neighbours only)
    maxDensity: 6,                 // notes per bar cap
    densStart: [1.5, 2.1, 2.5, 2.9], // avg notes / bar at the start of each shift (lap 0)
    densRamp: 1.2,                 // + this much by the end of the song
    densLap: 0.4,                  // + per lap
    repeatChance: 0.35,            // call-and-response: a bar repeats the previous rhythm with pads swapped
    laneKeep: 0.55,                // chance a bar keeps the previous bar's main pad (runs feel calmer)
    goldChance: 0.05,              // per leaf (never in the first 2 bars or the ta-da bar)
    chordsFrom: 2,                 // level index from which chords may appear
    chordChance: 0.12,             // per eligible quarter-note landing (≥ 1 beat of space on both sides)

    // --- judging windows (s, |tap − note.time|)
    perfectWin: 0.075,
    goodWin: 0.17,                 // at size 1; + sizeWin per size above 1 (Pim's belly)
    sizeWin: 0.008,                // s added to goodWin per size above 1 (perfectWin unchanged)
    earlyWin: 0.34,                // tap earlier than goodWin but within this → the leaf is missed early (anti-spam)
    oneButton: false,              // every tap is lane −1 ("any")
    wrongLaneMiss: true,           // a pad tap that hits nothing while ANOTHER pad has a leaf inside goodWin misses that leaf

    // --- spark meter (groove 0..1)
    grooveStart: 0.6,
    perfectGain: 0.035,
    goodGain: 0.02,
    missCost: 0.08,                // also for early misses
    firstLevelCostMul: 0.5,        // × miss cost on level index 0: very winnable for a 6-year-old
    emptyCost: 0,                  // groove cost (× firstLevelCostMul) of a tap that catches nothing, on level 0 only
    grooveFloor: 0,                // groove can't drop below this…
    grooveFloorLevels: 0,          // …on level indices < this (Easy: 1 → shift 1 can't be lost)
    grooveLow: 0.25,               // 'groovelow' when crossing below

    // --- combo / size (the twist) / score
    comboStep: 10,                 // catches in a row per size step
    shrinkAfter: 1,                // misses in a row that shrink Pim one size
    multMax: 4,                    // = max size
    comboBreakMin: 5,              // 'combobreak' only for combos worth mentioning
    perfectPts: 100, goodPts: 50, goldMul: 3,
    clearBonus: 1000,              // × groove × (1 + lap)

    // --- Pim (spring between pads; scale spring) and Bolt
    pimOmega: 44,                  // rad/s natural frequency of Pim's lane spring at size 1 (÷ scale when bigger) …
    pimZeta: 0.68,                 // … damping ratio < 1 → ≈ 5 % overshoot, settles (±2 %) in ≈ 0.13 s at size 1
    growScale: 0.15,               // scale = 1 + growScale·(size − 1) → 1.00 / 1.15 / 1.30 / 1.45
    growOmega: 19,                 // rad/s scale spring …
    growZeta: 0.6,                 // … ≈ 9 % overshoot of the step, settles (±2 %) in ≈ 0.35 s
    tapTime: 0.18,                 // s of 'tap' frame after a tap
    tapFirst: 0.08,                // s: 'tap' always shows first, even on a perfect (then 'happy')
    happyStreak: 3,                // perfects in a row that make Pim happy
    happyTime: 0.5,                // s of 'happy' after such a perfect
    oopsTime: 0.45,                // s of pim.oops after a miss (renderer wobble; no extra frame)
    puffTime: 0.25                 // s of Bolt's 'puff' frame after a puff
  };

  /* Per-difficulty overrides of CONFIG keys. */
  var DIFFICULTY = {
    easy: {
      name: 'easy', oneButton: true,
      perfectWin: 0.10, goodWin: 0.22, earlyWin: 0.34, wrongLaneMiss: false,
      missCost: 0.035, firstLevelCostMul: 1,
      grooveFloor: 0.05, grooveFloorLevels: 1,
      minGap: 0.5, eighthsFrom: 99, chordsFrom: 99, maxDensity: 4,
      densStart: [1.2, 1.4, 1.8, 2.2], densRamp: 0.8, densLap: 0.3,
      comboStep: 4,                                 // playtest: toddler 3–4 grows 2.6× per shift (first grow at ~24 s) vs 0.9× at 6
      shrinkAfter: 2                                // playtest: Easy shrinks Pim only on the 2nd miss in a row (time big 14 → 34 %)
    },
    normal: {
      name: 'normal',
      densStart: [1.5, 1.8, 2.1, 2.4],
      chordsFrom: 4,                                // chords only on the second day
      missCost: 0.07, firstLevelCostMul: 0.57,      // shift-1 miss cost 0.04
      emptyCost: 0.02,                              // an empty tap on shift 1 costs a little (anti-metronome)
      comboStep: 8                                  // lead: Pim grows every 8 in a row (10 on Hard)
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
    launch: { x: 0.50, y: 0.12 },
    pads: [{ x: 0.22, y: 0.84 }, { x: 0.50, y: 0.84 }, { x: 0.78, y: 0.84 }],
    padHalfW: 0.08,
    deckY: 0.97,
    top: 0.02,
    pimDx: 0.095
  };

  /* Shifts (times of day). drag k (1/s) and sway amplitude A (P) per shift; flight / vt / g below are the lap-0
   * values (filled in at load by physics()). */
  var LEVELS = [
    { key: 'dawn', name: 'Dawn Shift', shift: 1, bpm: 84, flightBeats: 3, drag: 3.2, sway: 0.07 },
    { key: 'noon', name: 'Noon Shift', shift: 2, bpm: 92, flightBeats: 3, drag: 3.6, sway: 0.075 },
    { key: 'sunset', name: 'Sunset Shift', shift: 3, bpm: 100, flightBeats: 4, drag: 2.6, sway: 0.09 },
    { key: 'night', name: 'Night Shift', shift: 4, bpm: 104, flightBeats: 4, drag: 3.0, sway: 0.07 }
  ];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function mixSeed(seed, i) {
    var h = (PB.RNG ? new PB.RNG(seed).seed : (seed >>> 0)) ^ Math.imul((i + 1) | 0, 0x9e3779b1);
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h ^= h >>> 13;
    return (h >>> 0) || 1;
  }
  function hash01(a, b) {                              // deterministic 0..1 from two integers
    var h = Math.imul((a | 0) ^ 0x27d4eb2d, 0x165667b1) ^ Math.imul((b | 0) + 0x3c6ef372, 0x9e3779b1);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  /* ------------------------------ physics of a shift ------------------------------
   * Vertical: gravity with linear air drag  y'' = g − k·y',  y(0) = y0 = launch.y,  y'(0) = v0 = −popUp.
   *   y(τ) = y0 + vt·τ + (v0 − vt)·(1 − e^{−kτ})/k,   y'(τ) = vt + (v0 − vt)·e^{−kτ},   vt = g/k (terminal speed)
   * Solve vt so that y(T) = pad.y (all pads share y):  vt = (Δy − v0·E) / (T − E),  E = (1 − e^{−kT})/k.
   * Laps: bpm += lapBpm·lap (≤ lapBpmMax); flightBeats grows until T ≥ minFlight; k and A stay, vt / g re-solved. */
  function physics(tod, lap, cfg) {
    cfg = cfg || CONFIG;
    var L = LEVELS[((tod | 0) % 4 + 4) % 4];
    var bpm = L.bpm + Math.min(cfg.lapBpm * (lap || 0), cfg.lapBpmMax);
    var beatLen = 60 / bpm, fb = L.flightBeats;
    while (fb * beatLen < cfg.minFlight - 1e-9) fb++;
    var T = fb * beatLen, k = L.drag, v0 = -cfg.popUp, dy = GEOM.pads[0].y - GEOM.launch.y;
    var E = (1 - Math.exp(-k * T)) / k, vt = (dy - v0 * E) / (T - E);
    return { bpm: bpm, beatLen: beatLen, flightBeats: fb, flight: T, drag: k, sway: L.sway, popUp: cfg.popUp, g: k * vt, vt: vt };
  }
  LEVELS.forEach(function (L, i) { var p = physics(i, 0); L.flight = +p.flight.toFixed(4); L.vt = +p.vt.toFixed(4); L.g = +p.g.toFixed(4); });

  /* Exact solution of an under-damped spring d'' = −ω²d − 2ζωd' over h (frame-rate independent). → [d, v] */
  function springStep(d0, v0, om, ze, h) {
    var wd = om * Math.sqrt(1 - ze * ze), ex = Math.exp(-ze * om * h), co = Math.cos(wd * h), si = Math.sin(wd * h);
    var B = (v0 + ze * om * d0) / wd;
    return [ex * (d0 * co + B * si), ex * ((B * wd - ze * om * d0) * co - (d0 * wd + ze * om * B) * si)];
  }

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
  World.physics = physics;
  World.springStep = springStep;

  World.prototype._emit = function (e) { this._events.push(e); };
  World.prototype.drainEvents = function () { var e = this._events; this._events = []; return e; };

  World.prototype.reset = function () {
    var c = this.cfg;
    this.time = 0;
    this._acc = 0;
    this.deadT = -1;                 // s since the spark meter ran out (−1 = awake)
    this.score = 0;
    this.groove = c.grooveStart;
    this.combo = 0; this.maxCombo = 0; this.mult = 1;
    this._perfRun = 0;
    this.levelsCleared = 0;
    this.stats = { perfect: 0, good: 0, miss: 0, early: 0, gold: 0, chords: 0, taps: 0, grows: 0, shrinks: 0, maxSize: 1 };
    this.pim = { lane: 1, pos: 1, _ppos: 1, vel: 0, frame: 'idle', tapT: 99, happy: 0, sleepy: 0, oops: 0,
      size: 1, scale: 1, _pscale: 1, svel: 0 };
    this.kit = this.pim;            // alias kept for the fork's main.js (w.kit.lane)
    this.bolt = { frame: 'idle', puffT: 99 };
    this._events = [];
    this._emit({ type: 'start' });
    this.startLevel(0);
  };

  /* Start level i (tod = i % 4 = shift index, lap = i / 4). Keeps score / groove / combo / Pim's size. */
  World.prototype.startLevel = function (i) {
    var c = this.cfg;
    i = Math.max(0, i | 0);
    this.level = i;
    this.tod = i % 4;
    this.todKey = LEVELS[this.tod].key;
    this.lap = Math.floor(i / 4);
    var ph = physics(this.tod, this.lap, c);
    this.bpm = ph.bpm;
    this.beatLen = ph.beatLen;
    this.flightBeats = ph.flightBeats;
    this.flight = ph.flight;
    this.drag = ph.drag;
    this.sway = ph.sway;
    this.popUp = ph.popUp;
    this.vt = ph.vt;
    this.g = ph.g;
    this.approach = this.flight;     // fork name: how long a leaf is visible before it lands
    this.readyBeats = Math.max(c.readyBeats, this.flightBeats + 1);
    this.songTime = -this.readyBeats * this.beatLen;
    this.beat = this.songTime / this.beatLen;
    this._nextBeat = -this.readyBeats;
    this.state = 'ready';
    this._clearT = 0;
    this._first = 0;                 // index of the first note that may still be live
    this._nextPuff = 0;              // index of the next leaf to puff
    this._done = false;
    this._missPath = {};
    this._genChart();
    var z = this.pim;
    z.happy = 0; z.oops = 0; z.sleepy = 0;
    this.progress = 0;
    this._emit({ type: 'level', level: i, tod: this.tod, todKey: this.todKey, name: LEVELS[this.tod].name, shift: LEVELS[this.tod].shift,
      bpm: this.bpm, lap: this.lap, flightBeats: this.flightBeats, flight: this.flight, sway: this.sway, drag: this.drag });
  };

  /* Current judging windows (goodWin widens with Pim's size). */
  World.prototype.goodWinNow = function () { return this.cfg.goodWin + this.cfg.sizeWin * (this.pim.size - 1); };

  /* 1-bar rhythm patterns. [beatOffset, 'A'|'B'] — A = this bar's main pad, B = its partner pad.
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

  /* ------------------------------ chart ------------------------------ */
  function neighbour(rng, a) { return a === 1 ? (rng.chance(0.5) ? 0 : 2) : 1; }
  function otherLane(rng, a, wide) {
    if (!wide) return neighbour(rng, a);
    var o = [0, 1, 2].filter(function (l) { return l !== a; });
    return rng.pick(o);
  }

  World.prototype._genChart = function () {
    var c = this.cfg, rng = new PB.RNG(mixSeed(this.seed, this.level)), self = this;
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
          else if (!wide) {                                 // shift 1: only to a pad next to the last leaf's pad
            var cand = [0, 1, 2].filter(function (l) { return l !== prevA && Math.abs(l - lastLane) <= 1; });
            A = cand.length ? rng.pick(cand) : prevA;
          } else A = otherLane(rng, prevA, true);
          B = otherLane(rng, A, wide);
        }
        if (!wide && Math.abs(A - lastLane) > 1) { A = 1; B = otherLane(rng, A, false); }   // safety (swap case)
      }
      // no 0.25 s cross-drum jump: if the previous bar ended on beat 3.5 and this bar starts on its downbeat,
      // the first leaf stays on that drum (unless fast cross-drum eighths are allowed, i.e. Hard)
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
      r.kind = (r.bar >= 2 && r.bar < lastBar && rng.chance(c.goldChance)) ? 'gold' : 'leaf';
    }
    // min-gap filter (any drums): keep the earlier note
    var list = [], lastT = -1e9;
    for (q = 0; q < raw.length; q++) {
      var t = raw[q].beat * bl;
      if (t - lastT < c.minGap - 1e-9) continue;
      raw[q].chord = false;
      list.push(raw[q]); lastT = t;
    }
    // chords: a second leaf on another drum at the same landing, only with ≥ 1 beat of air on both sides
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
        out.push({ beat: a.beat, lane: pl, bar: a.bar, pitch: Math.min(7, a.pitch + 2), kind: 'leaf', chord: true });
      }
      list = out;
      list.sort(function (x, y) { return x.beat - y.beat || x.lane - y.lane; });
    }
    var songLen = lastBar * 4 * bl + bl;               // ends one beat after the ta-da leaf
    this.notes = list.map(function (r) {
      var nt = { id: self._nextId++, lane: r.lane, time: r.beat * bl, beat: r.beat, kind: r.kind, pitch: r.pitch, chord: !!r.chord,
        state: 'live', judge: null, err: 0, tDone: 0 };
      self._launch(nt);
      return nt;
    });
    this.songLen = songLen;
    this.bars = bars;
    this._songEnd = list.length ? list[list.length - 1].beat * bl + c.goodWin + c.sizeWin * (c.multMax - 1) + bl : songLen;
  };

  /* Fill a note's fall from the current shift physics (all closed-form constants; notePos only reads them). */
  World.prototype._launch = function (n) {
    var c = this.cfg, T = this.flight, k = this.drag, vt = this.vt, v0 = -this.popUp;
    var pad = GEOM.pads[n.lane] || GEOM.pads[0], L0 = GEOM.launch;
    n.tLaunch = n.time - T;
    n.T = T; n.bl = this.beatLen;
    n.x0 = L0.x; n.y0 = L0.y;
    n.dx = pad.x - L0.x; n.dy = pad.y - L0.y;
    n.k = k; n.vt = vt; n.v0 = v0; n.g = k * vt; n.A = this.sway;
    n.fph = hash01(this.seed, n.id * 7 + 5) * 2 * Math.PI;      // flutter phase
    var vyL = vt + (v0 - vt) * Math.exp(-k * T);                 // landing velocity (sway is 0 there, env' = 0)
    n.vy = vyL; n.vx = n.dx / n.dy * vyL;
    return n;
  };

  /* Sway envelope env(u) = sin²(π·u/swayEnd) for u < swayEnd, else 0 (0 with zero slope at both ends). → [env, d env/du] */
  function envOf(u, ue) {
    if (u <= 0 || u >= ue) return [0, 0];
    var a = Math.PI / ue, s = Math.sin(a * u);
    return [s * s, a * Math.sin(2 * a * u)];
  }
  function tilt(c, vs) { return c.tiltMax * Math.tanh(c.tiltK * vs / c.tiltMax); }

  /* In-flight state at song time t (tau = t − tLaunch clamped to [0, T]). → {x, y, rot, swing, vy} */
  World.prototype._fall = function (n, t) {
    var c = this.cfg, T = n.T, tau = clamp(t - n.tLaunch, 0, T);
    t = n.tLaunch + tau;
    var e = Math.exp(-n.k * tau);
    var y = n.y0 + n.vt * tau + (n.v0 - n.vt) * (1 - e) / n.k;
    var u = tau / T, ev = envOf(u, c.swayEnd);
    var ph = Math.PI * t / n.bl, sp = Math.sin(ph);                  // zero on every beat of the song
    var sw = n.A * sp * ev[0];
    var vs = n.A * (Math.PI / n.bl) * Math.cos(ph) * ev[0] + n.A * sp * ev[1] / T;
    var x = n.x0 + n.dx * (y - n.y0) / n.dy + sw;
    var rot = tilt(c, vs) + c.flutter * (1 - 0.7 * u) * Math.sin(2 * Math.PI * c.flutterHz * tau + n.fph);
    return { x: x, y: y, rot: rot, swing: sp * ev[0], vy: n.vt + (n.v0 - n.vt) * e };
  };

  /* ------------------------------ leaf positions ------------------------------ */
  /* notePos(note, t) → { x, y, rot, alpha, vis, swing } in P.  t = render song time (songTime + _acc). Pure.
   *  - before the puff: vis false (at the launch point);
   *  - in flight (tLaunch ≤ t ≤ time): the fall, whatever the state ('live' or an early 'miss');
   *  - after landing, not caught: skid off the rim → flutter down to deckY → settle flat, fading out by missFade[1]
   *    (starts at landing even while still 'live' inside the late good window, so the skid is on the beat);
   *  - 'hit': vis false (the renderer draws its own fly-to-the-meter fx from the hit event). */
  World.prototype.notePos = function (n, t) {
    var c = this.cfg;
    if (n.T === undefined) this._launch(n);
    if (t < n.tLaunch) return { x: n.x0, y: n.y0, rot: 0, alpha: 0, vis: false, swing: 0 };
    var f;
    if (t <= n.time || n.state === 'hit') {
      f = this._fall(n, t);
      var hit = n.state === 'hit';
      return { x: f.x, y: f.y, rot: f.rot, alpha: hit ? 0 : 1, vis: !hit, swing: f.swing };
    }
    var s = t - n.time, m = this._missOf(n);
    if (s >= c.missFade[1]) return { x: m.xEnd, y: GEOM.deckY, rot: 0, alpha: 0, vis: false, swing: 0 };
    var p = evalMiss(m, s, c);
    var alpha = s <= c.missFade[0] ? 1 : clamp((c.missFade[1] - s) / (c.missFade[1] - c.missFade[0]), 0, 1);
    return { x: p.x, y: p.y, rot: p.rot, alpha: alpha, vis: true, swing: p.swing };
  };

  /* The miss path of a leaf (cached per note+lane). s = time since landing.
   *  x(s) = pad.x + sgn·kick·(1 − e^{−kx·s})/kx  (+ damped sway after the rim), frozen with a short slide on the floor.
   *  Phase 1 (0..s1): skid along the pad top with a little hop; s1 = the time the skid reaches the rim.
   *  Phase 2 (s1..s1+sd): the same drag fall as in flight (terminal vt) from pad.y to deckY.
   *  Phase 3: on the floor, rot settles to 0 (flat), x slides out its last bit. */
  World.prototype._missOf = function (n) {
    var key = n.id + ':' + n.lane;
    if (this._missPath[key]) return this._missPath[key];
    var c = this.cfg, pad = GEOM.pads[n.lane] || GEOM.pads[0];
    if (n.T === undefined) this._launch(n);
    var r1 = hash01(this.seed, n.id * 7 + 1), r2 = hash01(this.seed, n.id * 7 + 2), r3 = hash01(this.seed, n.id * 7 + 3);
    var kick = c.missKick[0] + (c.missKick[1] - c.missKick[0]) * r2, kx = c.missDragX;
    var reach = kick / kx + c.missSway;
    var sgn = r1 < 0.8 ? -1 : 1;                                                     // visual QA P2-7: mostly away from Pim (he stands right of the pad)
    if (pad.x + sgn * reach > 0.95 || pad.x + sgn * reach < 0.05) sgn = -sgn;        // never out of the box
    var q = 1 - GEOM.padHalfW * kx / kick;                                           // kick > padHalfW·kx (config)
    var s1 = q > 0.02 ? -Math.log(q) / kx : 0.3;
    var vy1 = 4 * c.missHop / s1;                                                    // continuous with the hop
    var k = n.k, vt = n.vt, drop = GEOM.deckY - pad.y;
    function fy(sp) { return vt * sp + (vy1 - vt) * (1 - Math.exp(-k * sp)) / k; }
    var sd = drop / Math.max(vt, vy1);
    for (var it = 0; it < 30; it++) {                                                // Newton (monotone, convex enough)
      var v = vt + (vy1 - vt) * Math.exp(-k * sd), f = fy(sd) - drop;
      sd = Math.max(1e-4, sd - f / v);
      if (Math.abs(f) < 1e-12) break;
    }
    var m = { pad: pad, sgn: sgn, kick: kick, kx: kx, s1: s1, vy1: vy1, sd: sd, k: k, vt: vt,
      om: 2 * Math.PI * c.missSwayHz * (0.85 + 0.3 * r3), rotLand: this._fall(n, n.time).rot };
    // state at touchdown (for the floor slide + rot settle)
    var sD = s1 + sd, a = evalMiss(m, sD - 1e-9, c, true);
    m.xD = a.x; m.vxD = a.vx; m.rotD = a.rot;
    m.xEnd = m.xD + m.vxD / 10;
    this._missPath[key] = m;
    return m;
  };
  World.prototype._bounceOf = World.prototype._missOf;       // fork name

  function evalMiss(m, s, c, raw) {
    var ex = Math.exp(-m.kx * s);
    var xs = m.pad.x + m.sgn * m.kick * (1 - ex) / m.kx, vxs = m.sgn * m.kick * ex;
    if (s < m.s1) {
      var q = s / m.s1;
      return { x: xs, y: m.pad.y - 4 * c.missHop * q * (1 - q), rot: m.rotLand + (m.sgn * c.missTip - m.rotLand) * q, swing: 0, vx: vxs };
    }
    var sp = s - m.s1;
    if (raw || sp < m.sd) {
      var dmp = Math.exp(-sp / c.missSwayDecay), sn = Math.sin(m.om * sp);
      var sw = c.missSway * sn * dmp;
      var vsw = c.missSway * dmp * (m.om * Math.cos(m.om * sp) - sn / c.missSwayDecay);
      var y = m.pad.y + m.vt * sp + (m.vy1 - m.vt) * (1 - Math.exp(-m.k * sp)) / m.k;
      var rot = m.sgn * c.missTip * Math.exp(-3 * sp) + tilt(c, vsw) * (1 - Math.exp(-8 * sp));
      return { x: xs + sw, y: Math.min(GEOM.deckY, y), rot: rot, swing: sn * dmp, vx: vxs + vsw };
    }
    var s3 = sp - m.sd, e3 = Math.exp(-10 * s3);
    return { x: m.xD + m.vxD * (1 - e3) / 10, y: GEOM.deckY, rot: m.rotD * Math.exp(-8 * s3), swing: 0, vx: m.vxD * e3 };
  }

  /* ------------------------------ input ------------------------------ */
  /* tap(lane [, offset]): lane 0 | 1 | 2 | −1 (any). offset (s) is added to the tap time (timing-offset setting).
   * Returns the resulting event ({type:'hit'|'miss'|'empty'}) or null if ignored. */
  World.prototype.tap = function (lane, offset) {
    var c = this.cfg;
    if (this.state !== 'playing' && this.state !== 'ready') return null;
    lane = (c.oneButton || lane === undefined || lane === null || lane < 0) ? -1 : clamp(lane | 0, 0, 2);
    var t = this.songTime + this._acc + (+offset || 0);
    var z = this.pim, notes = this.notes, i, n, best = null, gw = this.goodWinNow();
    this.stats.taps++;
    z.tapT = 0;
    if (lane >= 0) z.lane = lane;
    this._emit({ type: 'tap', lane: lane });
    for (i = this._first; i < notes.length; i++) {
      n = notes[i];
      if (n.time - t > c.earlyWin) break;
      if (n.state !== 'live' || (lane >= 0 && n.lane !== lane)) continue;
      if (Math.abs(t - n.time) <= gw + 1e-9) { best = n; break; }
    }
    if (best) return this._hit(best, t - best.time);
    // too early? (anti-spam): the earliest live leaf (on the pad) that is earlyWin-near → missed early
    for (i = this._first; i < notes.length; i++) {
      n = notes[i];
      if (n.time - t > c.earlyWin + 1e-9) break;
      if (n.state !== 'live' || (lane >= 0 && n.lane !== lane)) continue;
      if (n.time - t > gw) {
        if (lane < 0) z.lane = n.lane;
        return this._miss(n, true, t);
      }
    }
    // wrong pad: another pad has a leaf inside the good window → that leaf is missed now
    if (c.wrongLaneMiss && lane >= 0) {
      for (i = this._first; i < notes.length; i++) {
        n = notes[i];
        if (n.time - t > gw + 1e-9) break;
        if (n.state === 'live' && n.lane !== lane && Math.abs(t - n.time) <= gw + 1e-9) return this._miss(n, false, t);
      }
    }
    var e = { type: 'empty', lane: lane };
    this._emit(e);
    if (c.emptyCost > 0 && this.level === 0 && this.state === 'playing') this._addGroove(-c.emptyCost * c.firstLevelCostMul);
    return e;
  };

  World.prototype._hit = function (n, err) {
    var c = this.cfg, z = this.pim, s = this.stats;
    var judge = Math.abs(err) <= c.perfectWin + 1e-9 ? 'perfect' : 'good';
    n.state = 'hit';
    n.judge = judge; n.err = err; n.tDone = this.songTime;
    z.lane = n.lane;
    this.combo++;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    var points = (judge === 'perfect' ? c.perfectPts : c.goodPts) * this.mult * (n.kind === 'gold' ? c.goldMul : 1);
    s[judge]++;
    if (n.kind === 'gold') s.gold++;
    if (n.chord) {
      var partner = this._chordPartner(n);
      if (partner && partner.state === 'hit') s.chords++;
    }
    if (judge === 'perfect') { this._perfRun++; if (this._perfRun >= c.happyStreak) z.happy = c.happyTime; }
    else this._perfRun = 0;
    this._missRun = 0;
    var e = { type: 'hit', id: n.id, lane: n.lane, judge: judge, err: err, points: points, kind: n.kind, pitch: n.pitch,
      combo: this.combo, mult: this.mult, size: z.size, chord: !!n.chord, vx: n.vx, vy: n.vy };
    this.score += points;
    this._addGroove(judge === 'perfect' ? c.perfectGain : c.goodGain);
    this._emit(e);
    if (this.combo % c.comboStep === 0 && z.size < c.multMax) this._setSize(z.size + 1);
    return e;
  };

  /* Pim's size (= the score multiplier). Emits 'grow' / 'shrink'. */
  World.prototype._setSize = function (sz) {
    var z = this.pim, s = this.stats;
    sz = clamp(sz | 0, 1, this.cfg.multMax);
    if (sz === z.size) return;
    var up = sz > z.size;
    z.size = sz; this.mult = sz;
    if (up) { s.grows++; if (sz > s.maxSize) s.maxSize = sz; this._emit({ type: 'grow', size: sz }); }
    else { s.shrinks++; this._emit({ type: 'shrink', size: sz }); }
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
    n.judge = null; n.err = t !== undefined ? t - n.time : this.goodWinNow(); n.tDone = this.songTime;
    if (this.combo >= c.comboBreakMin) this._emit({ type: 'combobreak', combo: this.combo });
    this.combo = 0; this._perfRun = 0;
    var mul = (this.level === 0) ? c.firstLevelCostMul : 1;
    this.stats.miss++;
    if (early) this.stats.early++;
    this.pim.oops = c.oopsTime;
    e = { type: 'miss', id: n.id, lane: n.lane, kind: n.kind, early: !!early };
    this._emit(e);
    this._missRun = (this._missRun || 0) + 1;
    if (this._missRun >= (c.shrinkAfter || 1)) this._setSize(this.pim.size - 1);   // Easy: only the 2nd miss in a row shrinks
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
    this.pim.sleepy = 1;
    this._emit({ type: 'dead', score: this.score });
  };
  /* Test helper: empty the spark meter → 'dead' (emits 'dead' once). */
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
    var c = this.cfg, z = this.pim, b = this.bolt;
    z._ppos = z.pos; z._pscale = z.scale;
    this.time += h;
    if (this.deadT >= 0) this.deadT += h;
    z.tapT += h; b.puffT += h;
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
      this._puffs();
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
    b.frame = b.puffT < c.puffTime ? 'puff' : 'idle';
    this._updatePim(h);
  };

  World.prototype._puffs = function () {
    var notes = this.notes;
    while (this._nextPuff < notes.length && notes[this._nextPuff].tLaunch <= this.songTime + 1e-9) {
      var n = notes[this._nextPuff++];
      this.bolt.puffT = 0;
      this._emit({ type: 'puff', id: n.id, lane: n.lane, kind: n.kind });
    }
  };

  World.prototype._resolveMisses = function () {
    var notes = this.notes, t = this.songTime;
    while (this._first < notes.length && notes[this._first].state !== 'live') this._first++;
    for (var i = this._first; i < notes.length; i++) {
      var n = notes[i];
      if (n.time + this.goodWinNow() >= t) break;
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

  /* Pim: under-damped lane spring toward the target pad, ω = pimOmega / scale (a bigger Pim is heavier: with a
   * spring of fixed stiffness ω ∝ 1/√m, and m ∝ scale² here (a 2-D body) → ω ∝ 1/scale), plus the scale spring
   * toward 1 + growScale·(size − 1). Both integrated exactly per sub-step → frame-rate independent. */
  World.prototype._updatePim = function (h) {
    var c = this.cfg, z = this.pim;
    var r = springStep(z.pos - z.lane, z.vel, c.pimOmega / Math.max(0.5, z.scale), c.pimZeta, h);
    z.pos = clamp(z.lane + r[0], -0.25, 2.25); z.vel = r[1];
    if (Math.abs(r[0]) < 1e-5 && Math.abs(r[1]) < 1e-4) { z.pos = z.lane; z.vel = 0; }
    var target = 1 + c.growScale * (z.size - 1);
    var q = springStep(z.scale - target, z.svel, c.growOmega, c.growZeta, h);
    z.scale = target + q[0]; z.svel = q[1];
    if (Math.abs(q[0]) < 1e-6 && Math.abs(q[1]) < 1e-5) { z.scale = target; z.svel = 0; }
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
      state: this.state, level: this.level, tod: this.tod, todKey: this.todKey, lap: this.lap, bpm: this.bpm,
      flight: +this.flight.toFixed(4), flightBeats: this.flightBeats, sway: this.sway, drag: this.drag,
      songTime: this.songTime, songLen: this.songLen, progress: this.progress,
      score: this.score, groove: this.groove, combo: this.combo, maxCombo: this.maxCombo, mult: this.mult,
      notes: this.notes.length, live: live, inAir: air, levelsCleared: this.levelsCleared,
      pim: { lane: this.pim.lane, pos: this.pim.pos, frame: this.pim.frame, size: this.pim.size, scale: +this.pim.scale.toFixed(4) },
      bolt: this.bolt.frame,
      stats: JSON.parse(JSON.stringify(this.stats))
    };
  };

  World.PATTERNS = PATTERNS;
  PB.CONFIG = CONFIG;
  PB.DIFFICULTY = DIFFICULTY;
  PB.GEOM = GEOM;
  PB.LEVELS = LEVELS;
  PB.World = World;
})(window.PB = window.PB || {});
