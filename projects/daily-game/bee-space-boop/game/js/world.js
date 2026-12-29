/* Hum's Cupcake Moons — HCM.World: the headless, deterministic game simulation (DESIGN §4b/§5, docs/MECHANICS.md)
 *
 *   var w = new HCM.World({ seed: 1, difficulty: 'easy', level: 0 });
 *   w.update(dt);                    // any dt; internally fixed sub-steps of CONFIG.STEP (1/120 s)
 *   w.tapAt(x, y) / w.tapHole(i)     // → 'match' | 'wrong' | 'empty' | 'busy' | 'none'
 *   w.drainEvents()                  // [{ type, ... }] since the last drain
 *   w.getState()                     // plain JSON-able snapshot
 *
 * Coordinates are logical stage px (960×540, y down), time in seconds. No DOM, no Date, no Math.random:
 * everything random comes from HCM.RNG(seed), so the same seed + the same inputs give the same game.
 *
 * Internal names are kept from the fork (DESIGN §1): pip = Hum the bee, critter = a moon critter, burrow/hole = a crater,
 * firefly = cupcake, gold = golden star cupcake, leaf = heart, lily pad = Hum's hive pod, zone/chapter = moon biome.
 *
 * The rule: critters pop out of craters holding a cupcake (type 'firefly', rarely a golden star cupcake 'gold') → boop
 * them; or napping (type 'sleepy') → leave them alone (a tap is 'wrong').
 *
 * The twist (DESIGN §4b): Hum slowly grows. pip.size 1…5 (kept across moons), every world.growEvery cupcakes (Easy 6,
 * Normal/Hard 9; a gold counts GOLD_GROW, a Big Buzz catch 1) she grows one size; size = the score multiplier; from size 3 a boop is a Big Buzz that also catches every
 * awake cupcake holder within BUZZ_R[size−1] px (rim centre to rim centre; nappers never); bigger = heavier: flights take
 * × (1 + SIZE_SLOW·(size−1)), and cupcake holders stay up × the same factor (fair). Booping a napper shrinks her one size.
 *
 * Motion (details and numbers in docs/MECHANICS.md):
 *  - pop height h: 'rise' is a damped spring toward 1 (ζ≈0.63, ωn≈34 rad/s → peak ≈1.08 at ≈0.11 s), 'up' keeps it,
 *    'sink' eases h0→0 with a cosine in 0.2 s, 'booped' stays up and bounces when Hum lands on its head, 'wow' holds 0.4 s.
 *  - Hum flies (World.flight): a cubic Hermite curve P(σ) from her current point to the target, plus an upward swoop
 *    bump −B·b(σ), b(σ) = σ²(1−σ)³ / max (zero value and slope at both ends, peak at σ = 0.4: up first, then drop in).
 *    Start tangent ∥ her current velocity, end tangent gently down/forward. Time warp σ(u), u = t/T, is the quintic with
 *    σ'(0) = a0, σ'(1) = σ''(0) = σ''(1) = 0 (a0 = 0 → smootherstep). With M0 = v0·T/a0 the start velocity is exactly v0,
 *    so a retarget mid-flight is C1 (no snap); she arrives at zero speed exactly on the head point. Velocity is the
 *    analytic derivative. Hovering (home/boop/dizzy) adds a deterministic bob + drift faded in after each landing.
 */
(function (HCM) {
  'use strict';
  var M = Math, TAU = M.PI * 2;

  var CONFIG = {
    STEP: 1 / 120,            // s, fixed simulation sub-step
    MAX_DT: 0.5,              // s, longest dt accepted by one update() (anything above is dropped, no spiral of death)
    // --- scoring / rules (DESIGN §4b/§5) ---
    POINTS: 10,               // per cupcake, × mult (mult = Hum's size)
    GOLD_X: 5,                // a golden star cupcake is worth GOLD_X × POINTS × mult
    COMBO_EVENT_EVERY: 5,     // 'combo' event at 5, 10, 15… (the streak is a cheer only; it no longer multiplies)
    CLEAR_BONUS: 50,
    LEVEL_GOAL: 15,           // cupcakes on moon 1 (a gold counts 1; Big Buzz catches count 1 each)…
    LEVEL_GOAL_STEP: 3,       // …+3 per moon after it (15, 18, 21, 24, 27, 30…): a bigger, buzzier Hum catches more per tap,
    LEVEL_GOAL_MAX: 30,       // …capped at 30 (playtest §7a: later moons were flying by in ≈ 25 s)
    START_LEAVES: 5, MAX_LEAVES: 5, LEAF_EVERY: 12,   // hearts: start, max, +1 every 12 cupcakes
    GOLD_P: 0.10,             // share of cupcake pops that are golden…
    GOLD_AFTER: 3,            // …once this many pops of the moon have happened (so never the first pop)
    GOLD_UP_K: 0.90,          // a gold stays up × this (it is worth 5, a bit of hurry)
    FAIR_T: 1.7,              // s without a visible cupcake holder → the next pop holds one…
    FAIR_HURRY: 0.35,         // …and comes within 0.35 s (may exceed max up by one)
    MAX_FIREFLY_STREAK: 2,    // after 2 cupcake pops in a row with no napper up, the next is a napper (preset maxStreak overrides)
    MASH_N: 3, MASH_WINDOW: 1.0, MASH_NAP: 1.5,   // 3 empty taps within 1 s → Hum naps 1.5 s (no heart lost)
    HIT_MIN_H: 0.25,          // a critter is tappable in 'rise'/'up' once h ≥ this
    START_DELAY: 1.5,         // s from moon start to the first pop
    CLEAR_T: 1.2,             // s of empty field between levelClear and levelUp
    VACATE_GAP: 0.22,         // s, minimum pause after a crater empties before the next pop
    // --- growth (the twist, DESIGN §4b) ---
    SIZES: [1.0, 1.1, 1.2, 1.3, 1.4],   // draw scale per size 1…5
    GROW_EVERY: 9,            // cupcakes per size step on Normal/Hard (preset growEvery overrides; Easy 6). DESIGN said 5:
                              // the sim put size 5 at moon 1.2 with 5 → 9 gives a casual adult size 3 ≈ moon 1.1, size 5 ≈
                              // moon 2.6; Easy 6 lets a 4-year-old see size 3 in ~70 % of games (MECHANICS §7)
    GOLD_GROW: 3,             // a golden cupcake counts 3 toward growing
    BUZZ_GROWS: true,         // Big Buzz catches count toward growing too (1 each)
    BUZZ_R: [0, 0, 165, 205, 245],     // px, Big Buzz radius per size (rim centre → rim centre); 0 = no buzz
    TWIN_P: [0, 0, 0.35, 0.45, 0.55],  // P(a cupcake pop brings a twin cupcake holder within BUZZ_R) per size (tuned by sim)
    SIZE_SLOW: 0.07,          // per size step: flight time and cupcake up time × (1 + 0.07·(size−1)) → ×1.28 at size 5
    SCALE_OMEGA: 15,          // rad/s, pip.scale spring (≈ 0.4 s to settle)…
    SCALE_ZETA_GROW: 0.6,     // …under-damped when growing (overshoot e^(−ζπ/√(1−ζ²)) ≈ 9.5 % of the 0.1 step ≈ +0.01)
    SCALE_ZETA_SHRINK: 1.0,   // …critically damped when shrinking (no bounce on a sad moment)
    // --- critter motion ---
    RISE_ZETA: 0.63, RISE_OMEGA: 34,   // damped spring (overshoot e^(−ζπ/√(1−ζ²)) ≈ 7.7 %)
    RISE_T: 0.22,             // s in 'rise' before 'up'
    SINK_T: 0.2,              // s
    BOOP_AFTER: 0.32,         // s a booped critter stays up after Hum lands on it
    BOOP_HOLD_MAX: 0.9,       // s a booped critter stays up if Hum never lands (she re-aimed elsewhere); at least the
    BOOP_HOLD_PAD: 0.15,      // flight time + this pad, so it never sinks under her
    BOOP_BOUNCE_T: 0.25, BOOP_BOUNCE_A: 0.07,     // happy bounce on landing: +A·sin(πu) over T s
    BUZZ_BOUNCE_DELAY: 0.08,  // s, a buzzed critter's happy bounce starts this long after the tap (the ring reaches it)
    WOW_HOLD: 0.4,            // s
    // --- Hum ---
    HOME: { x: 480, y: 146 }, // anchor (bottom of her body) hovering over the hive pod
    HEAD_DY: 112,             // head point = (bx, by − 112·s) at h = 1
    FIREFLY_DY: 31,           // cupcake point = (bx, by − 31·s) (critter-local (70, 94))
    HOP_A: 0.32, HOP_B: 0.0006, HOP_MIN: 0.32, HOP_MAX: 0.60,   // flight T = clamp(A + B·dist, MIN, MAX) × slow(size)
    RET_A: 0.48, RET_B: 0.0007, RET_MIN: 0.50, RET_MAX: 0.80,    // lazy return home: slower
    BULGE_K: 0.22, BULGE_MIN: 18, BULGE_MAX: 70,     // px, swoop height above the chord = clamp(K·dist, MIN, MAX)
    RET_BULGE_K: 0.35, RET_BULGE_MIN: 26, RET_BULGE_MAX: 90,   // the return swoops higher (lazy loop)
    END_FWD: 0.35, END_DOWN: 0.55,    // end tangent = (END_FWD·dx, END_DOWN·L): settle down-and-forward onto the head
    START_TAN_K: 1.6,         // start tangent length / chord length (rounder re-aim turns; see World.flight)
    START_A_MIN: 0.25,        // floor of a0 when she is moving at all (|M0| ≤ 4·|v0|·T: a hover bob hardly bends the path)
    START_A_HARD: 2.4,        // a0 may rise to this to brake an upward re-aim under SKY_Y (σ stays monotonic below 2.5)
    START_A_MAX: 2,           // cap of the time-warp start slope a0 (the quintic stays monotonic for a0 < 2.5)
    SKY_Y: 112,               // px, planned paths keep her anchor below this (the swoop is lowered to fit); a re-aim at
                              // full speed may carry her momentum ≤ ~10 px above it (C1 wins), see MECHANICS §3
    BOOP_T: 0.22,             // s munching on the head before flying home
    SQUASH_RATE: 9,           // 1/s, settle squash decays e^(−rate·t)
    TILT_MAX: 0.35, TILT_K: 0.00055, TILT_RATE: 9,   // rad, rad per px/s, 1/s: bank target = clamp(vx·K, ±MAX), eased
    BOB_A: 3, BOB_HZ: 1.9,    // px, Hz: hover bob (vertical)
    DRIFT_A: 2.2, DRIFT_HZ: 0.37,   // px, Hz: tiny sideways drift (plus a slower 2nd harmonic)
    HOVER_IN: 5,              // 1/s, the bob fades in after a landing (so the landing point is exact and nothing snaps)
    FLAP_HOVER: 9, FLAP_FLY: 12, FLAP_SIZE: 0.6,     // Hz wingbeat: hovering / flying, minus 0.6 Hz per size step
    DIZZY_T: 0.6, DIZZY_LOCK: 0.35, DIZZY_WOBBLE: 0.3, DIZZY_HZ: 3,
    // --- pacing ---
    LEVEL_SPEEDUP: 0.08,      // per moon within a loop: speed × (1 + 0.08·zone)
    LOOP_SPEEDUP: 0.15,       // per loop: speed × (1 + 0.15·loop), loop capped at 4
    UP_MIN: 0.8, INTERVAL_MIN: 0.4,
    DIFFICULTY: {
      //        up s  spawn s   max up per zone  misses cost  P(cupcake holder)  cupcake streak before a forced napper, cupcakes per size
      easy:   { up: 2.8, interval: 3.0, maxUp: [2, 3, 3, 3], missCosts: false, fireflyP: 0.75, maxStreak: 4, growEvery: 6, shrinkKeepsGrow: true },
      normal: { up: 1.9, interval: 1.8, maxUp: [3, 3, 4, 4], missCosts: true,  fireflyP: 0.6 },
      hard:   { up: 1.35, interval: 1.3, maxUp: [3, 4, 4, 5], missCosts: true,  fireflyP: 0.5 }
    }
  };

  function row(y, s, xs) { return xs.map(function (x) { return { x: x, y: y, s: s }; }); }
  var L23 = [].concat(row(280, 0.74, [330, 480, 630]), row(375, 0.87, [250, 480, 710]), row(480, 1.0, [190, 480, 770]));
  var LAYOUTS = [
    [].concat(row(330, 0.86, [280, 480, 680]), row(460, 1.0, [230, 480, 730])),
    [].concat(row(315, 0.84, [225, 395, 565, 735]), row(460, 1.0, [165, 375, 585, 795])),
    L23,
    L23.map(function (h) { return { x: h.x, y: h.y, s: h.s }; })
  ];
  var BIOMES = ['meadow', 'crystal', 'comet', 'jelly'];
  var BIOME_NAMES = ['Moon Meadow', 'Crystal Canyon', 'Comet Ice Fields', 'Jelly Nebula'];
  var KINDS = ['mouse', 'alien', 'chick'];
  var TYPES = ['firefly', 'gold', 'sleepy'];
  var BUMP_MAX = 0.03456;   // max of σ²(1−σ)³ (at σ = 0.4)

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function holds(c) { return c.type !== 'sleepy'; }
  function awakeHolder(c) { return c && holds(c) && (c.state === 'rise' || c.state === 'up') && c.h >= CONFIG.HIT_MIN_H; }

  function World(opts) {
    opts = opts || {};
    this.difficulty = CONFIG.DIFFICULTY[opts.difficulty] ? opts.difficulty : 'easy';
    this.startLevel = opts.level | 0;
    this.reset(opts.seed === undefined ? 1 : opts.seed);
  }
  World.CONFIG = CONFIG;
  World.LAYOUTS = LAYOUTS;
  World.BIOMES = BIOMES;
  World.BIOME_NAMES = BIOME_NAMES;
  World.KINDS = KINDS;
  World.TYPES = TYPES;

  /** flight/up-time factor of a size: 1 + SIZE_SLOW·(size − 1) */
  World.slowOf = function (size) { return 1 + CONFIG.SIZE_SLOW * (clamp(size | 0, 1, 5) - 1); };
  /** draw scale of a size */
  World.scaleOf = function (size) { return CONFIG.SIZES[clamp(size | 0, 1, 5) - 1]; };

  // ------------------------------------------------------------------ the flight curve (pure, testable)
  /** quintic time warp σ(u) with σ(0)=0, σ(1)=1, σ'(0)=a, σ'(1)=σ''(0)=σ''(1)=0; returns [σ, σ'] */
  function warp(u, a) {
    var u2 = u * u, u3 = u2 * u, u4 = u3 * u, u5 = u4 * u;
    var s = 10 * u3 - 15 * u4 + 6 * u5 + a * (u - 6 * u3 + 8 * u4 - 3 * u5);
    var w = 1 - u, ds = w * w * (30 * u2 + a * (1 + 2 * u - 15 * u2));
    return [s, ds];
  }
  World.warp = warp;

  /**
   * Build a flight from (x0,y0) with velocity (vx0,vy0) to (x1,y1) in T s.
   * opts: { bulge: px, endFwd, endDown, skyY }. Returns a plain object usable with World.flightAt.
   */
  World.flight = function (x0, y0, vx0, vy0, x1, y1, T, opts) {
    var C = CONFIG; opts = opts || {};
    var dx = x1 - x0, dy = y1 - y0, L = M.max(40, M.sqrt(dx * dx + dy * dy));
    var sp = M.sqrt(vx0 * vx0 + vy0 * vy0);
    // start: σ'(0) = a0 and tangent M0 = v0·T/a0 → start velocity M0·a0/T = v0 exactly; |M0| ≈ START_TAN_K × the chord
    // (start acceleration ≈ |P''(0)|·a0²/T² ∝ v0²/(K·L): a longer tangent = a rounder turn when she re-aims at speed)
    // (a slow start, e.g. the hover bob, gets a0 ≥ START_A_MIN so its short tangent barely bends the path)
    var a0 = sp > 1e-6 ? clamp(sp * T / (C.START_TAN_K * L), C.START_A_MIN, C.START_A_MAX) : 0;
    var m0x = a0 > 0 ? vx0 * T / a0 : 0, m0y = a0 > 0 ? vy0 * T / a0 : 0;
    var fwd = opts.endFwd === undefined ? C.END_FWD : opts.endFwd, down = opts.endDown === undefined ? C.END_DOWN : opts.endDown;
    var f = { x0: x0, y0: y0, x1: x1, y1: y1, T: T, t: 0, a0: a0, m0x: m0x, m0y: m0y, m1x: fwd * dx, m1y: down * L, B: 0 };
    // keep the whole path below skyY: first the Hermite part (soften the end dip), then the swoop height
    var sky = opts.skyY === undefined ? C.SKY_Y : opts.skyY, k, s, p;
    for (k = 0; k < 10; k++) {
      var lo = 1e9; for (s = 0; s <= 1.0001; s += 1 / 48) { p = World._herm(f, s); if (p[1] < lo) lo = p[1]; }
      if (lo >= sky - 1e-6) break;
      if (f.m1y > 8) f.m1y *= 0.5;                      // first soften the dip onto the target…
      else if (f.a0 > 0 && f.a0 < C.START_A_HARD) {     // …then brake harder: a shorter start tangent, same v0 (C1 kept)
        f.a0 = M.min(C.START_A_HARD, f.a0 * 1.4); f.m0x = vx0 * T / f.a0; f.m0y = vy0 * T / f.a0;
      } else break;
    }
    var want = M.max(0, opts.bulge || 0), cap = want;
    for (s = 1 / 48; s < 1; s += 1 / 48) {
      var b = s * s * M.pow(1 - s, 3) / BUMP_MAX;
      if (b < 0.05) continue;
      p = World._herm(f, s);
      cap = M.min(cap, M.max(0, (p[1] - sky) / b));
    }
    f.B = cap;
    return f;
  };
  /** Hermite part at σ: [x, y, dx/dσ, dy/dσ] */
  World._herm = function (f, s) {
    var s2 = s * s, s3 = s2 * s;
    var h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2, h11 = s3 - s2;
    var d00 = 6 * s2 - 6 * s, d10 = 3 * s2 - 4 * s + 1, d01 = -6 * s2 + 6 * s, d11 = 3 * s2 - 2 * s;
    return [h00 * f.x0 + h10 * f.m0x + h01 * f.x1 + h11 * f.m1x, h00 * f.y0 + h10 * f.m0y + h01 * f.y1 + h11 * f.m1y,
      d00 * f.x0 + d10 * f.m0x + d01 * f.x1 + d11 * f.m1x, d00 * f.y0 + d10 * f.m0y + d01 * f.y1 + d11 * f.m1y];
  };
  /** position and velocity at time t (clamped to [0, T]) */
  World.flightAt = function (f, t) {
    var u = clamp(t / f.T, 0, 1), w = warp(u, f.a0), s = w[0], ds = w[1] / f.T;
    var h = World._herm(f, s), q = 1 - s;
    var b = s * s * q * q * q / BUMP_MAX, db = (2 * s * q * q * q - 3 * s * s * q * q) / BUMP_MAX;
    return { x: h[0], y: h[1] - f.B * b, vx: h[2] * ds, vy: (h[3] - f.B * db) * ds };
  };

  var P = World.prototype;

  P.reset = function (seed) {
    if (seed !== undefined) this.seed = seed;
    this.rng = new HCM.RNG(this.seed);
    this.preset = CONFIG.DIFFICULTY[this.difficulty];
    this.events = [];
    this.phase = 'play';
    this.time = 0; this.acc = 0; this.alpha = 0;
    this.score = 0;
    this.leaves = CONFIG.START_LEAVES; this.maxLeaves = CONFIG.MAX_LEAVES;
    this.combo = 0; this.mult = 1; this.boops = 0; this.golds = 0; this.napT = 0; this._empties = [];
    this.levelGoal = CONFIG.LEVEL_GOAL;
    this.growEvery = this.preset.growEvery || CONFIG.GROW_EVERY;
    this.stats = { boops: 0, golds: 0, wrong: 0, missed: 0, bestCombo: 0, leavesGained: 0, buzzes: 0, maxSize: 1, levelTimes: [], sizeTimes: [0] };
    this.nextId = 1;
    var H = CONFIG.HOME;
    this.pip = { x: H.x, y: H.y, px: H.x, py: H.y, vx: 0, vy: 0, tilt: 0, face: 1, state: 'home', t: 0, target: null, squash: 0,
      size: 1, grow: 0, scale: CONFIG.SIZES[0], flap: 0 };
    this._sv = 0;             // pip.scale spring velocity
    this._bx = H.x; this._by = H.y; this._hov = 1;   // hover base point and bob envelope
    this._fl = null;          // current flight (World.flight + { kind: 'hop'|'return', hole, cid })
    this._dizzyFor = 0; this._standOn = -1;
    this._enterLevel(this.startLevel, false);
  };

  /** speed factor for the current level (bigger = faster pops) */
  P.speed = function () {
    return (1 + CONFIG.LEVEL_SPEEDUP * this.zone) * (1 + CONFIG.LOOP_SPEEDUP * M.min(this.loop, 4));
  };

  P._enterLevel = function (level, emit) {
    this.level = M.max(0, level | 0);
    this.zone = this.level % 4;
    this.loop = M.floor(this.level / 4);
    this.holes = LAYOUTS[this.zone].map(function (h) { return { x: h.x, y: h.y, s: h.s, critter: null }; });
    this.levelBoops = 0;
    this.levelGoal = M.min(CONFIG.LEVEL_GOAL_MAX, CONFIG.LEVEL_GOAL + CONFIG.LEVEL_GOAL_STEP * this.level);
    this.clearing = false; this.clearT = 0;
    this.spawnT = CONFIG.START_DELAY;
    this.noFireflyT = 0; this.fireflyStreak = 0; this.lastVacated = -1; this.levelPops = 0; this._sleeperUp = false;
    this.levelStartT = this.time;
    // Hum may be on a critter that no longer exists: fly home
    if (this.pip && this.pip.state === 'boop') this._goHome();
    if (this._fl && this._fl.kind === 'hop') { this._fl.cid = -1; this._fl.hole = -1; }
    if (emit) this._ev({ type: 'levelUp', level: this.level, zone: this.zone, loop: this.loop, name: BIOME_NAMES[this.zone] });
  };

  P._ev = function (e) { this.events.push(e); };
  P.drainEvents = function () { var e = this.events; this.events = []; return e; };

  // ------------------------------------------------------------------ update
  P.update = function (dt) {
    if (!(dt > 0)) return;
    this.acc += M.min(dt, CONFIG.MAX_DT);
    var h = CONFIG.STEP;
    while (this.acc >= h) { this._step(h); this.acc -= h; }
    this.alpha = this.acc / h;
  };

  P._step = function (dt) {
    this.time += dt;
    if (this.napT > 0) this.napT = M.max(0, this.napT - dt);
    var playing = this.phase === 'play';
    var z = this.pip; z.px = z.x; z.py = z.y;
    for (var i = 0; i < this.holes.length; i++) { var c = this.holes[i].critter; if (c) c.hPrev = c.h; }

    if (playing && !this.clearing) this._rules(dt);
    this._critters(dt, playing && !this.clearing);
    this._pip(dt);

    if (this.clearing) {
      this.clearT -= dt;
      if (this.clearT <= 0) this._enterLevel(this.level + 1, true);
    }
  };

  P._rules = function (dt) {
    // fairness clock: time since a cupcake holder was last visible (rise/up)
    var vis = false, live = 0, sleeperUp = false;
    for (var i = 0; i < this.holes.length; i++) {
      var c = this.holes[i].critter;
      if (!c) continue;
      if (c.state === 'rise' || c.state === 'up') {
        live++;
        if (holds(c)) vis = true; else sleeperUp = true;
      } else if (c.state !== 'sink') live++;
    }
    this.noFireflyT = vis ? 0 : this.noFireflyT + dt;
    this._sleeperUp = sleeperUp;
    // spawning
    this.spawnT -= dt;
    var max = this.preset.maxUp[this.zone];
    var fair = this.noFireflyT >= CONFIG.FAIR_T;
    if (fair && this.spawnT > CONFIG.FAIR_HURRY) this.spawnT = CONFIG.FAIR_HURRY;
    if (this.spawnT <= 0 && (live < max || (fair && live < max + 1))) {
      var first = this.levelPops === 0;               // the first pop of every moon holds a cupcake
      var hi = this._spawn(fair || first);
      if (hi >= 0) {
        this.levelPops++;
        if (!first) this._twin(hi, live + 1, max);
        var iv = M.max(CONFIG.INTERVAL_MIN, this.preset.interval / this.speed());
        this.spawnT = iv * this.rng.range(0.8, 1.2);
        if (fair) this.noFireflyT = 0;
      }
    }
  };

  /** pop a critter into a free crater; forceFirefly = must hold a cupcake. Returns the hole index or −1. */
  P._spawn = function (forceFirefly) {
    var free = [], i;
    for (i = 0; i < this.holes.length; i++) if (!this.holes[i].critter && i !== this.lastVacated) free.push(i);
    if (!free.length && this.lastVacated >= 0 && !this.holes[this.lastVacated].critter) free.push(this.lastVacated);
    if (!free.length) return -1;
    var hi = this.rng.pick(free);
    var fly;
    if (forceFirefly) fly = true;
    else if (this.fireflyStreak >= (this.preset.maxStreak || CONFIG.MAX_FIREFLY_STREAK) && !this._sleeperUp) fly = false;
    else fly = this.rng.chance(this.preset.fireflyP);
    var type = 'sleepy';
    if (fly) type = this.levelPops >= CONFIG.GOLD_AFTER && this.rng.chance(CONFIG.GOLD_P) ? 'gold' : 'firefly';
    this.fireflyStreak = fly ? this.fireflyStreak + 1 : 0;
    this._place(hi, type);
    return hi;
  };

  /** Big Buzz twins (size ≥ 3): a cupcake pop sometimes brings a second cupcake holder in a free crater within the
   *  buzz radius, so a bigger Hum has neighbours to catch. Never gold, never past max up + 1, never breaks the
   *  "≤ maxStreak cupcake pops in a row" rule (it counts in the streak). */
  P._twin = function (hi, live, max) {
    var z = this.pip, C = CONFIG, c = this.holes[hi].critter;
    var p = C.TWIN_P[z.size - 1], r = C.BUZZ_R[z.size - 1];
    if (!(p > 0) || !c || !holds(c) || live >= max + 1) return -1;
    if (this.fireflyStreak >= (this.preset.maxStreak || C.MAX_FIREFLY_STREAK)) return -1;
    if (!this.rng.chance(p)) return -1;
    var o = this.holes[hi], near = [];
    for (var k = 0; k < this.holes.length; k++) {
      var h = this.holes[k], dx = h.x - o.x, dy = h.y - o.y;
      if (k !== hi && k !== this.lastVacated && !h.critter && dx * dx + dy * dy <= r * r) near.push(k);
    }
    if (!near.length) return -1;
    var t = this.rng.pick(near);
    this.fireflyStreak++;
    this._place(t, 'firefly', true);
    return t;
  };

  P._place = function (hi, type, twin) {
    var up = M.max(CONFIG.UP_MIN, this.preset.up / this.speed()) * this.rng.range(0.88, 1.12);
    if (type === 'gold') up *= CONFIG.GOLD_UP_K;
    if (type !== 'sleepy') up *= World.slowOf(this.pip.size);   // a heavier Hum gets a little more time (fair)
    var c = { kind: this.rng.pick(KINDS), type: type, state: 'rise', h: 0, hPrev: 0, hs: 0, v: 0, t: 0, upFor: up,
      id: this.nextId++, bounceAt: -1, holdFor: CONFIG.BOOP_HOLD_MAX };
    this.holes[hi].critter = c;
    // NB: the event's own `type` is 'pop', so the critter's type travels as `critterType`
    this._ev({ type: 'pop', hole: hi, kind: c.kind, critterType: type, twin: !!twin });
    return c;
  };

  P._critters = function (dt, live) {
    var C = CONFIG, om = C.RISE_OMEGA;
    var k = om * om, d = 2 * C.RISE_ZETA * om;
    for (var i = 0; i < this.holes.length; i++) {
      var hole = this.holes[i], c = hole.critter;
      if (!c) continue;
      c.t += dt;
      var st = c.state;
      if (st === 'rise' || st === 'up' || st === 'booped' || st === 'wow') {
        // semi-implicit Euler on the spring h'' = k(1−h) − d·h'
        c.v += (k * (1 - c.hs) - d * c.v) * dt;
        c.hs += c.v * dt;
        c.h = c.hs;
      }
      if (st === 'rise') {
        if (c.t >= C.RISE_T) { c.state = 'up'; c.t = 0; }
      } else if (st === 'up') {
        if (!live) this._sink(c);
        else if (c.t >= c.upFor) {
          this._sink(c);
          if (holds(c)) {
            this.stats.missed++;
            this._ev({ type: 'miss', hole: i });
            if (this.preset.missCosts) { this._resetCombo(); this._loseLeaf(); }
          }
        }
      } else if (st === 'booped') {
        if (c.bounceAt >= 0) {
          var u = (c.t - c.bounceAt) / C.BOOP_BOUNCE_T;
          if (u > 0 && u < 1) c.h = c.hs + C.BOOP_BOUNCE_A * M.sin(M.PI * u) * (1 - 0.4 * u);
          if (c.t >= c.bounceAt + C.BOOP_AFTER) this._sink(c);
        } else if (c.t >= c.holdFor) this._sink(c);
      } else if (st === 'wow') {
        if (c.t >= C.WOW_HOLD) this._sink(c);
      } else if (st === 'sink') {
        var s = M.min(1, c.t / C.SINK_T);
        c.h = c.h0 * (0.5 + 0.5 * M.cos(M.PI * s));
        if (s >= 1) {
          hole.critter = null; this.lastVacated = i;
          if (this.spawnT < C.VACATE_GAP && this.noFireflyT < C.FAIR_T) this.spawnT = C.VACATE_GAP;
        }
      }
    }
  };

  P._sink = function (c) { c.state = 'sink'; c.t = 0; c.h0 = M.max(0, c.h); c.v = 0; };

  P._resetCombo = function () { this.combo = 0; };

  P._loseLeaf = function () {
    if (this.phase !== 'play') return;
    this.leaves = M.max(0, this.leaves - 1);
    this._ev({ type: 'leafLost', leaves: this.leaves });
    if (this.leaves <= 0) {
      this.phase = 'over';
      this._ev({ type: 'gameOver', score: this.score });
    }
  };

  // ------------------------------------------------------------------ growth
  /** add n growth points (a cupcake = 1, a gold = GOLD_GROW); grows one or more sizes */
  P._addGrow = function (n) {
    var z = this.pip, E = this.growEvery;
    if (z.size >= 5) { z.grow = E; return; }
    z.grow += n;
    while (z.grow >= E && z.size < 5) {
      z.grow -= E; z.size++;
      this._ev({ type: 'grow', size: z.size });
      if (z.size > this.stats.maxSize) this.stats.maxSize = z.size;
      this.stats.sizeTimes[z.size - 1] = this.stats.sizeTimes[z.size - 1] === undefined ? +this.time.toFixed(3) : this.stats.sizeTimes[z.size - 1];
    }
    if (z.size >= 5) z.grow = E;
    this.mult = z.size;
  };

  P._shrink = function () {
    var z = this.pip;
    if (!this.preset.shrinkKeepsGrow) z.grow = 0;     // Easy keeps the meter (playtest §7b): a lost size, not lost progress
    else if (z.size >= 5) z.grow = 0;   // size 5 holds the meter full: that is not real progress, so start size 4 fresh
    if (z.size > 1) { z.size--; this._ev({ type: 'shrink', size: z.size }); }
    this.mult = z.size;
  };

  /** set Hum's size directly (debug / tests): no events, the scale snaps */
  P.debugSetSize = function (n) {
    var z = this.pip;
    z.size = clamp(n | 0, 1, 5); z.grow = z.size >= 5 ? this.growEvery : 0;
    z.scale = World.scaleOf(z.size); this._sv = 0;
    this.mult = z.size;
    if (z.size > this.stats.maxSize) this.stats.maxSize = z.size;
    return z.size;
  };

  /** the holes a Big Buzz from hole i would catch right now (awake cupcake holders within BUZZ_R, never i itself) */
  P.buzzTargets = function (i, size) {
    var r = CONFIG.BUZZ_R[clamp((size === undefined ? this.pip.size : size) | 0, 1, 5) - 1], out = [];
    if (!(r > 0) || !this.holes[i]) return out;
    var o = this.holes[i];
    for (var k = 0; k < this.holes.length; k++) {
      if (k === i) continue;
      var h = this.holes[k], dx = h.x - o.x, dy = h.y - o.y;
      if (dx * dx + dy * dy <= r * r && awakeHolder(h.critter)) out.push(k);
    }
    return out;
  };

  // ------------------------------------------------------------------ Hum
  /** head point of hole i for pop height h (Hum's anchor when she sits on the critter) */
  P.headPoint = function (i, h) {
    var o = this.holes[i]; if (h === undefined) h = 1;
    return { x: o.x, y: o.y - CONFIG.HEAD_DY * o.s + (1 - h) * 140 * o.s };
  };

  /** hop flight time from (x0,y0) to (x1,y1) at a size (default 1) */
  World.hopT = function (x0, y0, x1, y1, size) {
    var C = CONFIG, d = M.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0));
    return clamp(C.HOP_A + C.HOP_B * d, C.HOP_MIN, C.HOP_MAX) * World.slowOf(size || 1);
  };
  /** lazy return flight time */
  World.returnT = function (x0, y0, x1, y1, size) {
    var C = CONFIG, d = M.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0));
    return clamp(C.RET_A + C.RET_B * d, C.RET_MIN, C.RET_MAX) * World.slowOf(size || 1);
  };

  P._takeoff = function (kind, tx, ty, hole, cid) {
    var z = this.pip, C = CONFIG, dx = tx - z.x, dy = ty - z.y, d = M.sqrt(dx * dx + dy * dy);
    var ret = kind === 'return';
    var T = ret ? World.returnT(z.x, z.y, tx, ty, z.size) : World.hopT(z.x, z.y, tx, ty, z.size);
    var bulge = ret ? clamp(C.RET_BULGE_K * d, C.RET_BULGE_MIN, C.RET_BULGE_MAX) : clamp(C.BULGE_K * d, C.BULGE_MIN, C.BULGE_MAX);
    var f = World.flight(z.x, z.y, z.vx, z.vy, tx, ty, T, { bulge: bulge });
    f.kind = kind; f.hole = hole; f.cid = cid;
    this._fl = f;
    this._hov = 0;
    if (M.abs(dx) > 1) z.face = dx > 0 ? 1 : -1;
    this._ev({ type: 'pipLaunch', x: z.x, y: z.y, tx: tx, ty: ty, kind: kind });
    return T;
  };

  /** fly to hole i's head point (from wherever Hum is now, keeping her velocity: C1) */
  P._hop = function (i, c) {
    var z = this.pip, hp = this.headPoint(i, 1);
    var T = this._takeoff('hop', hp.x, hp.y, i, c.id);
    z.state = 'hop'; z.t = 0; z.target = { x: hp.x, y: hp.y, hole: i };
    return T;
  };

  P._goHome = function () {
    var z = this.pip, H = CONFIG.HOME;
    if (!this._fl && M.abs(this._bx - H.x) < 0.5 && M.abs(this._by - H.y) < 0.5) { this._bx = H.x; this._by = H.y; return false; }
    this._takeoff('return', H.x, H.y, -1, -1);
    if (z.state !== 'dizzy') { z.state = 'return'; z.t = 0; }
    z.target = null;
    return true;
  };

  P._land = function (f) {
    var z = this.pip;
    z.x = f.x1; z.y = f.y1; z.vx = 0; z.vy = 0; z.squash = 1;
    this._bx = f.x1; this._by = f.y1; this._hov = 0;
    this._fl = null;
    if (f.kind === 'hop') {
      var c = f.hole >= 0 && this.holes[f.hole] ? this.holes[f.hole].critter : null;
      if (c && c.id === f.cid && c.state === 'booped' && c.bounceAt < 0) c.bounceAt = c.t;
      this._standOn = (c && c.id === f.cid) ? f.hole : -1;
      this._ev({ type: 'pipLand', x: z.x, y: z.y, hole: f.hole });
      if (z.state === 'hop') { z.state = 'boop'; z.t = 0; }
      else this._goHome();                       // dazed: straight back home
    } else {
      this._standOn = -1;
      this._ev({ type: 'pipHome', x: z.x, y: z.y });
      if (z.state === 'return') { z.state = 'home'; z.t = 0; z.target = null; }
    }
  };

  P._pip = function (dt) {
    var z = this.pip, C = CONFIG, f = this._fl;
    z.t += dt;
    z.squash = z.squash > 0.001 ? z.squash * M.exp(-C.SQUASH_RATE * dt) : 0;
    // size → scale spring (under-damped growing, critically damped shrinking)
    var goal = World.scaleOf(z.size), zeta = goal >= z.scale ? C.SCALE_ZETA_GROW : C.SCALE_ZETA_SHRINK, om = C.SCALE_OMEGA;
    this._sv += (om * om * (goal - z.scale) - 2 * zeta * om * this._sv) * dt;
    z.scale += this._sv * dt;
    if (M.abs(goal - z.scale) < 1e-5 && M.abs(this._sv) < 1e-4) { z.scale = goal; this._sv = 0; }
    // wings
    var flying = !!f;
    var hz = (flying ? C.FLAP_FLY : C.FLAP_HOVER) - C.FLAP_SIZE * (z.size - 1);
    z.flap = (z.flap + TAU * hz * dt) % TAU;

    var tiltTarget = 0, landed = false;
    if (f) {
      f.t += dt;
      if (f.t >= f.T) { this._land(f); landed = true; }
      else {
        var p = World.flightAt(f, f.t);
        z.x = p.x; z.y = p.y; z.vx = p.vx; z.vy = p.vy;
        tiltTarget = clamp(z.vx * C.TILT_K, -C.TILT_MAX, C.TILT_MAX);
      }
    }
    if (!this._fl) {
      if (z.state === 'boop') {
        // ride the critter's head (its happy bounce lifts Hum a little)
        var o = this._standOn, c = o >= 0 ? this.holes[o].critter : null;
        if (c && c.state === 'booped') this._by = this.headPoint(o, c.h).y;
        if (z.t >= C.BOOP_T) this._goHome();
      } else if (z.state === 'return') {
        z.state = 'home';
      }
    }
    if (!this._fl && !landed) {
      // hover: base point + a bob/drift envelope that fades in after landing (deterministic, from world time)
      this._hov += (1 - this._hov) * (1 - M.exp(-C.HOVER_IN * dt));
      var tt = this.time, e = this._hov;
      var ox = C.DRIFT_A * (M.sin(TAU * C.DRIFT_HZ * tt) + 0.35 * M.sin(TAU * C.DRIFT_HZ * 2.3 * tt + 1.1)) / 1.35;
      var oy = C.BOB_A * M.sin(TAU * C.BOB_HZ * tt);
      var nx = this._bx + e * ox, ny = this._by + e * oy;
      z.vx = (nx - z.x) / dt; z.vy = (ny - z.y) / dt;
      z.x = nx; z.y = ny;
    }
    if (z.state === 'dizzy') {
      tiltTarget += C.DIZZY_WOBBLE * M.sin(TAU * C.DIZZY_HZ * z.t) * (1 - 0.5 * M.min(1, z.t / this._dizzyFor));
      if (!this._fl && (this._bx !== C.HOME.x || this._by !== C.HOME.y)) this._goHome();
      if (z.t >= this._dizzyFor) {
        if (this._fl) { z.state = this._fl.kind === 'return' ? 'return' : 'hop'; }
        else { z.state = 'home'; z.target = null; }
        z.t = 0;
      }
    }
    tiltTarget = clamp(tiltTarget, -C.TILT_MAX, C.TILT_MAX);
    z.tilt += (tiltTarget - z.tilt) * (1 - M.exp(-C.TILT_RATE * dt));
    z.tilt = clamp(z.tilt, -C.TILT_MAX, C.TILT_MAX);
  };

  P._dizzy = function (dur) {
    var z = this.pip;
    if (z.state === 'boop') { z.state = 'dizzy'; this._goHome(); }
    z.state = 'dizzy'; z.t = 0; z.target = null; this._dizzyFor = dur;
  };

  // ------------------------------------------------------------------ input
  P.holeAt = function (x, y) {
    var best = -1, bd = Infinity;
    for (var i = 0; i < this.holes.length; i++) {
      var h = this.holes[i], dx = x - h.x, dy = y - (h.y - 45 * h.s), d = M.sqrt(dx * dx + dy * dy);
      if (d <= 88 * h.s && d < bd) { bd = d; best = i; }
    }
    return best;
  };

  P.tapAt = function (x, y) {
    var i = this.holeAt(x, y);
    return i < 0 ? 'none' : this.tapHole(i);
  };

  /** score one caught cupcake at hole i (target or buzzed); returns growth points */
  P._catch = function (i, c, buzz) {
    var C = CONFIG, hole = this.holes[i], gold = c.type === 'gold', s = this.stats;
    c.state = 'booped'; c.t = 0; c.bounceAt = buzz ? C.BUZZ_BOUNCE_DELAY : -1;
    this.combo++; this.boops++; this.levelBoops++;
    var pts = C.POINTS * this.mult * (gold ? C.GOLD_X : 1);
    this.score += pts;
    s.boops++; if (this.combo > s.bestCombo) s.bestCombo = this.combo;
    if (gold) { this.golds++; s.golds++; }
    if (buzz) s.buzzes++;
    this._ev({ type: 'boop', hole: i, gold: gold, points: pts, combo: this.combo, mult: this.mult,
      x: hole.x, y: hole.y - C.FIREFLY_DY * hole.s, buzz: !!buzz });
    if (this.combo % C.COMBO_EVENT_EVERY === 0) this._ev({ type: 'combo', n: this.combo });
    if (this.boops % C.LEAF_EVERY === 0 && this.leaves < this.maxLeaves) {
      this.leaves++; s.leavesGained++;
      this._ev({ type: 'leafGained', leaves: this.leaves });
    }
    return buzz && !C.BUZZ_GROWS ? 0 : (gold ? C.GOLD_GROW : 1);
  };

  P.tapHole = function (i) {
    if (this.phase !== 'play') return 'none';
    var hole = this.holes[i];
    if (!hole) return 'none';
    if (this.clearing) return 'busy';
    var z = this.pip, C = CONFIG;
    if (z.state === 'dizzy' && z.t < C.DIZZY_LOCK) return 'busy';
    if (this.napT > 0) return 'busy';
    var c = hole.critter;
    if (!c || !(c.state === 'rise' || c.state === 'up') || c.h < C.HIT_MIN_H) {
      this._ev({ type: 'empty', x: hole.x, y: hole.y - 45 * hole.s });
      var now = this.time, em = this._empties;
      em.push(now); while (em.length && now - em[0] > C.MASH_WINDOW) em.shift();
      if (em.length >= C.MASH_N) {   // mashing: a short nap (no heart lost)
        em.length = 0; this.napT = C.MASH_NAP; this._resetCombo();
        this._dizzy(C.MASH_NAP);
        this._ev({ type: 'nap', t: C.MASH_NAP });
      }
      return 'empty';
    }
    if (holds(c)) {
      this.mult = z.size;
      // Big Buzz targets are decided before anything changes (nappers are never caught)
      var buzz = this.buzzTargets(i, z.size);
      var g = this._catch(i, c, false);
      var T = this._hop(i, c);
      c.holdFor = M.max(C.BOOP_HOLD_MAX, T + C.BOOP_HOLD_PAD);
      if (C.BUZZ_R[z.size - 1] > 0) {
        this._ev({ type: 'buzz', hole: i, x: hole.x, y: hole.y, r: C.BUZZ_R[z.size - 1], n: buzz.length });
        for (var k = 0; k < buzz.length; k++) g += this._catch(buzz[k], this.holes[buzz[k]].critter, true);
      }
      this._addGrow(g);
      if (this.levelBoops >= this.levelGoal) this._levelClear();
      return 'match';
    }
    // a napping critter: oops
    c.state = 'wow'; c.t = 0;
    this.stats.wrong++;
    this._resetCombo();
    this._dizzy(C.DIZZY_T);
    this._ev({ type: 'wrong', hole: i, x: hole.x, y: hole.y - C.FIREFLY_DY * hole.s });
    this._shrink();
    this._loseLeaf();
    return 'wrong';
  };

  P._levelClear = function () {
    var C = CONFIG;
    this.score += C.CLEAR_BONUS;
    this.stats.levelTimes.push(+(this.time - this.levelStartT).toFixed(3));
    this._ev({ type: 'levelClear', level: this.level, bonus: C.CLEAR_BONUS });
    this.clearing = true; this.clearT = C.CLEAR_T;
    for (var i = 0; i < this.holes.length; i++) {
      var c = this.holes[i].critter;
      if (c && (c.state === 'rise' || c.state === 'up')) this._sink(c);
    }
  };

  // ------------------------------------------------------------------ debug / snapshot
  P.gotoLevel = function (i) {
    this.drainEvents();
    this.phase = this.leaves > 0 ? 'play' : this.phase;
    this._enterLevel(i, true);
  };

  /** force a critter of `type` ('firefly' default | 'gold' | 'sleepy') into crater i (replaces whatever is there). */
  P.debugSpawn = function (i, type) {
    if (!this.holes[i]) return null;
    if (TYPES.indexOf(type) < 0) type = 'firefly';
    return this._place(i, type);
  };

  P.getState = function () {
    var z = this.pip;
    return {
      phase: this.phase, time: this.time, alpha: this.alpha, difficulty: this.difficulty,
      score: this.score, leaves: this.leaves, maxLeaves: this.maxLeaves,
      level: this.level, zone: this.zone, loop: this.loop, levelBoops: this.levelBoops, levelGoal: this.levelGoal,
      combo: this.combo, mult: this.mult, boops: this.boops, golds: this.golds,
      size: z.size, grow: z.grow, growEvery: this.growEvery,
      clearing: this.clearing, napT: this.napT,
      holes: this.holes.map(function (h) {
        var c = h.critter;
        return { x: h.x, y: h.y, s: h.s, critter: c ? { kind: c.kind, type: c.type, state: c.state, h: c.h, hPrev: c.hPrev,
          t: c.t, upFor: c.upFor, id: c.id } : null };
      }),
      pip: { x: z.x, y: z.y, px: z.px, py: z.py, vx: z.vx, vy: z.vy, tilt: z.tilt, face: z.face, state: z.state, t: z.t,
        target: z.target ? { x: z.target.x, y: z.target.y, hole: z.target.hole } : null, squash: z.squash,
        size: z.size, grow: z.grow, scale: z.scale, flap: z.flap },
      stats: JSON.parse(JSON.stringify(this.stats))
    };
  };

  HCM.World = World;
})(window.HCM = window.HCM || {});
