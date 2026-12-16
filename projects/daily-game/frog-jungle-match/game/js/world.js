/* Mango's Firefly Match — MFM.CONFIG, MFM.DIFFICULTY, MFM.EGGS, MFM.LEVELS, MFM.World
 * Headless, deterministic simulation (no DOM). Contract: docs/DESIGN.md §5. Motion: docs/MECHANICS.md.
 *
 * ============================== CONVENTIONS ==============================
 *  Units: logical px on the 960×540 stage, seconds, radians. y grows DOWN.
 *  update(dt) accepts any dt and runs fixed sub-steps of CONFIG.step (1/120 s) with an accumulator.
 *  After update, w.alpha = leftover/step in [0,1): draw  prev + (cur − prev) · alpha  for mango, flyers and
 *  fireflies (prevX/prevY/prevRot/prevSquash are saved at the START of every sub-step).
 *  The result depends only on the seed and on the sub-step at which taps arrive.
 *
 *  Cards: x, y = TOP-LEFT of the card rect in its final place, w × h its size (like BOARD).
 *    cx, cy = centre.  Draw at x + dealX + wiggleX, y − lift.
 *    flip 0 = back … 1 = face (already eased); squash = |cos(π·flip)|; back when flip < 0.5.
 *    lift px, 0 … CONFIG.flipLift, peaks mid-flip.  wiggleX px / wiggleRot rad (wrong-pair shake).
 *    pop 0..1 = popT / popTime (matched glow → pop-away).  glimpse 0..1 = a firefly's glow showing the
 *    apple through the back (draw the apple at alpha ≈ 0.55·glimpse over the back + glow #fff1a0).
 *  Mango: body centre (x, y). Renderer: translate(x, y) → scale(dir, 1) → rotate(rot) →
 *    scale(1 + squash, 1 − squash) about the feet. rot is in Mango's own facing frame (negative = nose up).
 *    Sprite: state 'hop' → frog_hop, 'sit' → frog_sit, 'happy'/'oops'/'sleep' → the matching sprite.
 *    m.hop !== null means airborne (use frog_hop for 'hop'; happy/oops hops keep their face).
 *  Lulu: squash (−0.12…0.12): scaleX 1 + squash, scaleY 1 − squash about the bottom-centre.
 *  Fireflies: (x, y) = the glowing tail; state 'rest' sits on card top-centre. Blink = renderer's choice.
 *  Sky: sun01 0 = morning … 1 = deep night; dark 0..nightMax = how dark the night layer is.
 * ========================================================================
 */
(function (MFM) {
  'use strict';

  var CONFIG = {
    // ---- stage / timing
    width: 960, height: 540,          // px, logical stage (DESIGN §2)
    step: 1 / 120,                    // s, fixed sub-step: stable springs, frame-rate independent
    maxSteps: 240,                    // sub-steps per update() call at most (2 s): a long tab-out never freezes the page

    // ---- geometry (DESIGN §2)
    FLOOR_Y: 478,                     // px, top of the stream bank
    BOARD: { x: 180, y: 76, w: 720, h: 392 },   // px, card area
    LULU: { x: 92, y: 478 },          // px, Lulu's bottom-centre (sits on the bank)
    BASKET: { x: 92, y: 322 },        // px, basket bowl centre on Lulu's head: where apples land
    HOME: { x: 120, y: 222 },         // px, Mango's body centre on the mossy stump left of the board
    cardGap: 12,                      // px between cards
    cardMaxH: 124,                    // px, so the 4×3 board does not look bloated
    cardAspect: 0.86,                 // w/h for big cards: a slightly tall tile, like a real card
    cardAspectSmall: 1.0,             // w/h when cards are shorter than cardSmallH: square = the biggest finger target
    cardSmallH: 100,                  // px
    cardAspectMin: 0.8, cardAspectMax: 1.0,   // w/h bounds (DESIGN)
    tapPad: 6,                        // px, hit-test grows each card by this (half the gap): forgiving for small fingers

    // ---- deal (cards float in from the right along the stream)
    dealSlide: 0.55,                  // s, one card's slide (ease-out + small overshoot and settle)
    dealColStagger: 0.07,             // s between columns (left column first: it has the longest way)
    dealRowStagger: 0.03,             // s between rows inside a column
    dealFromX: 1000,                  // px, card's left edge starts here (just off the right edge)
    dealOvershoot: 9,                 // px past the slot before settling back
    dealSettle: 0.25,                 // fraction of dealSlide used to settle back from the overshoot

    // ---- cards
    flipTime: 0.22,                   // s, one flip (ease-in-out); the pair is judged when it ends
    flipLift: 6,                      // px, card lifts at mid-flip
    wiggleTime: 0.45,                 // s, wrong-pair shake
    wiggleAmp: 10,                    // px, peak shake amplitude
    wiggleFreq: 7,                    // Hz, ≈ 3 visible shakes
    wiggleDecay: 0.2,                 // s, exponential decay constant of the shake
    wiggleRot: 0.09,                  // rad, tilt that accompanies the shake
    popTime: 0.5,                     // s, matched card glows, then pops away → 'gone'

    // ---- rules
    pointsPerMatch: 10,               // points per pair
    moonBonus: 5,                     // points, extra per match made while dark ≥ moonDark ("moonlight bonus")
    clearPerSecond: 5,                // points per whole second left on clear (× accuracy, the tidy bonus)
    perfectBonus: 50,                 // points, a season without a costly miss
    clearTime: 2.4,                   // s, celebration before the next season
    hurryAt: 10,                      // s left → 'hurry' (once per level)
    tickFrom: 5,                      // s left → 'tick' every whole second
    loopMul: 0.88, loopMin: 0.6,      // timeLimit × max(loopMin, loopMul^loop) (DIFFICULTY may override)

    // ---- Mango (tree frog): true ballistic hops
    hopG: 3000,                       // px/s², cartoon gravity: 0.3–0.6 s hops 35–110 px high, readable for kids
                                      //   (a real 5 cm frog at this scale would be ≈ 16000: too fast to follow)
    hopBase: 0.26,                    // s, hop time before the distance term
    hopPerPx: 1500,                   // px/s, T grows by dist/hopPerPx → 100 px ≈ 0.33 s, 500 px ≈ 0.59 s
    hopMin: 0.3, hopMax: 0.6,         // s, clamp of the distance-based hop time
    hopRiseMin: 18,                   // px, apex at least this far above the HIGHER end: always a real arc, never a drop
    hopApexMinY: 96,                  // px, apex never rises into the HUD band (the hop gets lower and shorter instead)
    hopTilt: 0.6,                     // rad of body tilt per rad of flight-path angle
    hopTiltSoft: 220,                 // px/s added to |vx| in the flight-path angle: a hop straight up barely tilts
    hopRotMax: 0.5,                   // rad, |rot| clamp
    hopRotAir: 14,                    // 1/s, tilt follows the flight path (smoothed: no snap at take-off)
    hopRotResp: 10,                   // 1/s, tilt eases back to 0 once on the ground
    hopSideFrac: 0.30,                // × card width: sits beside the apple centre, on the side he came from
    hopSitDY: -10,                    // px from the card's bottom edge: sits on the bottom edge
    squashK: 320,                     // 1/s², body squash spring → ω ≈ 17.9 rad/s (≈ 2.8 Hz): a rubbery frog
    squashZeta: 0.3,                  // lightly damped: ≈ 2 visible bounces after landing
    takeoffKick: 2.4,                 // 1/s, squash velocity at take-off (negative = stretch) → peak ≈ −0.1
    landGain: 0.0045,                 // (1/s) per (px/s) of landing speed → 700 px/s landing ≈ 0.13 squash
    squashMax: 0.25,                  // |squash| clamp
    homeIdle: 3.0,                    // s without a tap → hop back HOME
    happyH: 30,                       // px, height of the joy hop in place (match)
    happyTime: 0.9,                   // s, happy face
    oopsH: 16,                        // px, height of the startled hop (costly miss)
    oopsTime: 0.8,                    // s, oops face
    clearHopEvery: 0.8,               // s, joy hops in a row during the level-clear celebration
    moodQueue: 0.8,                   // s, a happy/oops that arrives mid-hop waits for the landing this long at most

    // ---- flyers (matched apples → Lulu's basket)
    flyApexMinY: 96,                  // px, the arc never rises into the HUD band
    flyApexRise: 70,                  // px, apex this far above the higher of start / basket
    flyG: 1100,                       // px/s², soft "floaty" gravity → flights of ≈ 0.7–0.95 s
    flyStagger: 0.12,                 // s, the twin apple leaves a moment later
    flySpin: [1.6, 3.0],              // rad/s, real spin (random sign) → ≈ ¼–½ turn per flight, like a tossed apple
    flyWobAmp: [0.08, 0.15],          // rad, wobble on top of the spin (the stem makes it uneven)
    flyWobHz: [2.2, 3.0],             // Hz, wobble frequency
    flyWobDecay: 0.45,                // fraction of the wobble lost by landing (linear in t/T)

    // ---- Lulu (baby elephant with the basket)
    luluEatTime: 0.45,                // s, munch after an apple lands
    luluSquashK: 260,                 // 1/s², body jiggle spring → ω ≈ 16 rad/s (≈ 2.6 Hz)
    luluSquashZeta: 0.22,             // lightly damped: a soft wobble (≈ 3 visible jiggles)
    luluSquashKick: 1.2,              // 1/s, squash velocity per landing apple → peak ≈ 0.07
    luluSquashMax: 0.12,              // |squash| clamp

    // ---- day / night (the twist)
    sunResp: 1.5,                     // 1/s, sun01 follows its target first-order: a time bonus visibly lifts the sun over ≈ 1 s
    nightMax: 0.62,                   // max darkness of the night layer: cards always stay readable
    duskStart: 0.45, nightFull: 0.85, // sun01 band where dark ramps 0 → nightMax (smoothstep)
    todAfternoon: 0.3,                // sun01 ≥ this → 'afternoon'
    todSunset: 0.55,                  // sun01 ≥ this → 'sunset' (+ event 'sunset', once per level)
    todNight: 0.8,                    // sun01 ≥ this → 'night'
    nightAt: 0.3,                     // dark ≥ this → event 'night' ("Fireflies are out!"), once per level
    moonDark: 0.3,                    // dark ≥ this at a match → moonlight bonus
    sunriseMin: 0.01,                 // Δtarget (fraction of the clock) a bonus must give for a 'sunrise' event
    sunriseFrom: 0.3,                 // … and only when sun01 ≥ this (in the morning a rise is invisible)

    // ---- fireflies (land on face-down cards and give a glimpse)
    fireflyDark: 0.22,                // dark ≥ this (in 'playing') → fireflies come
    fireflyHyst: 0.05,                // they leave only when dark < fireflyDark − this (no flicker at the threshold)
    fireflyMax: 3,                    // at most this many coming/resting at once
    fireflyJitter: 0.25,              // ± fraction of DIFFICULTY.fireflyEvery between arrivals
    fireflyHelpful: 0.6,              // probability to pick an unseen card whose twin is already seen
    fireflySpeed: 160,                // px/s, cruise speed
    fireflyBrake: 260,                // px/s², braking profile v = √(2·a·dist): a soft, finite-time landing
    fireflySteer: 6,                  // 1/s, velocity follows the desired velocity (first-order): curvy, no snaps
    fireflyWander: 45,                // px/s, sideways sine wander (fades out within 60 px of the target)
    fireflyWanderHz: 0.6,             // Hz
    fireflyLandR: 3,                  // px, closer than this = landed
    fireflyLandDY: 0.2,               // × card h below the top edge: rests on the top-centre, not over the apple
    fireflyMaxFlight: 8,              // s, safety: a firefly that somehow cannot land just lands
    fireflyBob: 1.5,                  // px, gentle breathing bob while resting
    fireflyLeaveSpeed: 190,           // px/s, flying off
    glimpseIn: 0.25,                  // s, glimpse 0 → 1
    glimpseOut: 0.35                  // s, glimpse 1 → 0 (also the fade after the firefly leaves early)
  };

  /* Difficulty presets. time[] per season (spring, summer, autumn, winter), seconds.
   * Rationale (docs/MECHANICS.md §7): a 4-year-old ≈ 2.5 s per tap and ≈ 2.2 attempts per pair.
   * matchBonus s added per match; missTime s lost on a costly miss; missDelay s a wrong pair stays up;
   * missLock s a wrong pair can't be skipped by mashing; peek s (+ per pair over 6);
   * fireflyEvery s between firefly arrivals at night (generous on Easy: night should feel helpful);
   * glimpseHold s a firefly's glimpse stays full. */
  var DIFFICULTY = {
    easy:   { time: [145, 220, 295, 370], matchBonus: 6,   missDelay: 1.0, missTime: 1.5, peek: 2.5, peekPerPair: 0.25, missLock: 1.0,  loopMul: 0.9,  loopMin: 0.75, fireflyEvery: 2.5, glimpseHold: 1.8 },
    normal: { time: [70, 95, 120, 145],   matchBonus: 1.5, missDelay: 0.8, missTime: 2,   peek: 1.8, peekPerPair: 0.15, missLock: 0.6,  loopMul: 0.75, loopMin: 0.6,  fireflyEvery: 4,   glimpseHold: 1.4 },
    hard:   { time: [22, 28, 35, 42],     matchBonus: 1,   missDelay: 0.6, missTime: 3,   peek: 1.2, peekPerPair: 0.10, missLock: 0.45, loopMul: 0.85, loopMin: 0.6,  fireflyEvery: 6,   glimpseHold: 1.0 }
  };

  // apple kinds (internal names kept from the fork; DESIGN §4)
  var EGGS = ['heart', 'drop', 'square', 'star', 'diamond', 'hexagon', 'round', 'triangle', 'moon', 'clover', 'octagon', 'bolt'];
  var LEVELS = [{ cols: 4, rows: 3 }, { cols: 4, rows: 4 }, { cols: 5, rows: 4 }, { cols: 6, rows: 4 }];

  /* ---------- helpers ---------- */
  var TAU = Math.PI * 2;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function easeInOut(p) { return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; }   // cubic
  function smoothstep(a, b, x) { var u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); }
  function merge(base, over) {
    var o = {}, k;
    for (k in base) o[k] = base[k];
    if (over) for (k in over) if (over[k] !== undefined) o[k] = over[k];
    return o;
  }

  /* Deal slide offset for progress p ∈ [0,1] (px to the right of the slot).
   * 0 … 1−s : ease-out cubic from D to −O (arrives at the overshoot with zero speed)
   * 1−s … 1 : half-cosine from −O back to 0 (zero speed at both ends) → C¹-continuous. */
  function dealOffset(p, D, O, s) {
    if (p <= 0) return D;
    if (p >= 1) return 0;
    var a = 1 - s;
    if (p < a) { var u = 1 - p / a; return -O + (D + O) * u * u * u; }
    var q = (p - a) / s;
    return -O * (0.5 + 0.5 * Math.cos(Math.PI * q));
  }

  /* Ballistic hop from (fx,fy) to (tx,ty) under gravity g. Returns { T, vx, vy0, apexY }.
   * T from distance (clamped), then the apex is checked: it must be ≥ riseMin above the higher end and
   * not above apexMinY (HUD). If not, the apex is fixed and T derived from it:
   *   T = (√(2g·(fy − Ya)) + √(2g·(ty − Ya))) / g.  Always vx = dx/T, vy0 = dy/T − ½gT (lands exactly at T).
   * rise (optional) forces the apex at min(fy,ty) − rise (hops in place). */
  function hopArc(c, fx, fy, tx, ty, rise) {
    var g = c.hopG, dx = tx - fx, dy = ty - fy, dist = Math.sqrt(dx * dx + dy * dy);
    var hi = Math.min(fy, ty), T, Ya;
    if (rise) Ya = hi - rise;
    else {
      var T0 = clamp(c.hopBase + dist / c.hopPerPx, c.hopMin, c.hopMax);
      var v0 = dy / T0 - 0.5 * g * T0, ta = -v0 / g;
      var Ya0 = (ta > 0 && ta < T0) ? fy - v0 * v0 / (2 * g) : Infinity;   // Infinity: no apex inside the hop
      Ya = Math.max(Ya0, c.hopApexMinY);
      Ya = Math.min(Ya, hi - c.hopRiseMin);
      if (Ya === Ya0) T = T0;
    }
    if (T === undefined) T = (Math.sqrt(2 * g * (fy - Ya)) + Math.sqrt(2 * g * (ty - Ya))) / g;
    var vy0 = dy / T - 0.5 * g * T;
    return { T: T, vx: dx / T, vy0: vy0, apexY: vy0 < 0 ? fy - vy0 * vy0 / (2 * g) : fy };
  }

  /* ================================ World ================================ */
  function World(opts) {
    opts = opts || {};
    this.cfg = merge(CONFIG, opts.config);
    this.difficulty = DIFFICULTY[opts.difficulty] ? opts.difficulty : 'easy';
    this.diff = merge(DIFFICULTY[this.difficulty], opts.diffConfig);       // per-world overrides
    this.seed = opts.seed !== undefined ? opts.seed : 1;
    this.startLevel = Math.max(0, (opts.level | 0));
    this.customEgg = !!opts.customEgg;
    this.reset();
  }

  /** reset([seed]) — new game from the start level, score 0. */
  World.prototype.reset = function (seed) {
    var c = this.cfg;
    if (seed !== undefined) this.seed = seed;
    this.rng = MFM.RNG(this.seed);
    this.fx = this.rng.fork('fx');             // spin etc.: never shifts the decks
    this.ffr = this.rng.fork('ff');            // fireflies: never shift the decks either
    this.t = 0;
    this._acc = 0;
    this.alpha = 0;
    this._events = [];
    this.score = 0;
    this.streak = 0;
    this.apples = 0;                           // apples in the basket this game (2 per match)
    this.cursor = 0;
    this.cursorOn = false;
    this.stats = { flips: 0, matches: 0, misses: 0, brokenMisses: 0, glimpses: 0, nightMatches: 0, hops: 0,
      levelsCleared: 0, perfectLevels: 0, bestStreak: 0, timeBonus: 0, timeLost: 0 };
    this.mango = { x: c.HOME.x, y: c.HOME.y, prevX: c.HOME.x, prevY: c.HOME.y, vx: 0, vy: 0, rot: 0, prevRot: 0,
      squash: 0, prevSquash: 0, squashV: 0, dir: 1, state: 'sit', stateT: 0, hop: null,
      _queue: null, _queueT: 0, _sleep: false };
    this.lulu = { state: 'idle', stateT: 0, eaten: 0, squash: 0, prevSquash: 0, squashV: 0 };
    this._luluBase = 'idle';
    this.flyers = [];
    this._pendingFly = [];
    this._flyerId = 1;
    this.fireflies = [];
    this._ffId = 1;
    this.sun01 = 0; this.sunTarget = 0; this.dark = 0; this.tod = 'morning';
    this._loadLevel(this.startLevel);
    return this;
  };

  World.prototype._emit = function (e) { this._events.push(e); };
  World.prototype.drainEvents = function () { var e = this._events; this._events = []; return e; };

  /* ------------------------------ level setup ------------------------------ */
  World.prototype.loopFactor = function (level) {
    var c = this.cfg, d = this.diff || {};
    var mul = d.loopMul != null ? d.loopMul : c.loopMul, min = d.loopMin != null ? d.loopMin : c.loopMin;
    return Math.max(min, Math.pow(mul, Math.floor(level / 4)));
  };
  World.prototype.timeLimitFor = function (level) { return this.diff.time[level % 4] * this.loopFactor(level); };

  /* Card size for a cols×rows grid inside BOARD (gap, aspect 0.8…1.0, max h). */
  World.prototype.layoutFor = function (cols, rows) {
    var c = this.cfg, B = c.BOARD, g = c.cardGap;
    var availW = (B.w - g * (cols - 1)) / cols, availH = (B.h - g * (rows - 1)) / rows;
    var h = Math.min(c.cardMaxH, availH);
    var w = Math.min(availW, h * (h < c.cardSmallH ? c.cardAspectSmall : c.cardAspect));
    if (w / h < c.cardAspectMin) h = w / c.cardAspectMin;
    w = Math.floor(w); h = Math.floor(h);
    if (w / h > c.cardAspectMax) w = h;
    var gw = cols * w + (cols - 1) * g, gh = rows * h + (rows - 1) * g;
    return { cardW: w, cardH: h, gap: g, x0: Math.round(B.x + (B.w - gw) / 2), y0: Math.round(B.y + (B.h - gh) / 2), gridW: gw, gridH: gh };
  };

  World.prototype._loadLevel = function (level) {
    var c = this.cfg, d = this.diff;
    this.level = level;
    this.season = level % 4;
    this.loop = Math.floor(level / 4);
    var L = LEVELS[this.season];
    this.cols = L.cols; this.rows = L.rows;
    this.pairs = (L.cols * L.rows) / 2;
    this.pairsLeft = this.pairs;
    this.timeLimit = this.timeLimitFor(level);
    this.timeLeft = this.timeLimit;
    this.peekT = d.peek + d.peekPerPair * (this.pairs - 6);
    this.phase = 'deal';
    this.phaseT = 0;
    this._open = [];
    this._wrong = null;
    this._broken = false;          // a costly miss this level? → not perfect
    this._levelFlips = 0;          // flips this level (tidy bonus)
    this._hurry = false;
    this._sunsetDone = false;      // 'sunset' / 'night' fire once per level
    this._nightDone = false;
    this._ffT = d.fireflyEvery;    // s until the next firefly (counts only while it is dark enough)
    this._lastTapT = -1e9;
    this.cursor = Math.min(this.cursor, L.cols * L.rows - 1);
    if (this.cursor < 0) this.cursor = 0;

    // deck: `pairs` distinct kinds, two of each, shuffled
    var kinds = this.rng.shuffle(EGGS.slice()).slice(0, this.pairs);
    if (this.customEgg) kinds[kinds.length - 1] = 'custom';
    var deck = this.rng.shuffle(kinds.concat(kinds));

    var lay = this.layout = this.layoutFor(L.cols, L.rows);
    this.cards = [];
    var maxDeal = 0;
    for (var i = 0; i < deck.length; i++) {
      var col = i % L.cols, row = Math.floor(i / L.cols);
      var x = lay.x0 + col * (lay.cardW + lay.gap), y = lay.y0 + row * (lay.cardH + lay.gap);
      var dealT = col * c.dealColStagger + row * c.dealRowStagger + c.dealSlide;
      if (dealT > maxDeal) maxDeal = dealT;
      this.cards.push({
        id: i, kind: deck[i], col: col, row: row, x: x, y: y, w: lay.cardW, h: lay.cardH,
        cx: x + lay.cardW / 2, cy: y + lay.cardH / 2,
        state: 'down', flip: 0, seen: false, wiggleT: 0, popT: 0,
        dealT: dealT, dealX: c.dealFromX - x,
        lift: 0, wiggleX: 0, wiggleRot: 0, pop: 0, glimpse: 0,
        _fl: 0, _ft: 0, _wasSeen: false, _ffG: -1
      });
    }
    this._dealTotal = maxDeal;
    // old fireflies belong to the old board: they fly away
    for (i = 0; i < this.fireflies.length; i++) if (this.fireflies[i].state !== 'leave') this._ffLeave(this.fireflies[i]);
    var m = this.mango;
    m._sleep = false; m._queue = null;
    if (m.state === 'sleep') { m.state = 'sit'; m.stateT = 0; }
    this._luluBase = 'idle'; this.lulu.state = 'idle'; this.lulu.stateT = 0;
    this._emit({ type: 'deal', level: level, season: this.season });
  };

  /** gotoLevel(i) — jump to a level (debug / level select). Score and stats are kept. */
  World.prototype.gotoLevel = function (i) { this._loadLevel(Math.max(0, i | 0)); };

  /** setTimeLeft(s[, instant]) — testing helper: set the clock (clamped 0..timeLimit). instant → the sky jumps too. */
  World.prototype.setTimeLeft = function (s, instant) {
    this.timeLeft = clamp(+s || 0, 0, this.timeLimit);
    this._hurry = this.timeLeft <= this.cfg.hurryAt;
    if (instant) { this.sun01 = this._sunTargetNow(); this._updateDark(); }
  };

  /* ------------------------------ input ------------------------------ */
  World.prototype.cardAt = function (x, y) {
    var p = this.cfg.tapPad;
    for (var i = 0; i < this.cards.length; i++) {
      var k = this.cards[i];
      if (k.state === 'gone') continue;
      if (x >= k.x - p && x < k.x + k.w + p && y >= k.y - p && y < k.y + k.h + p) return i;
    }
    return -1;
  };

  World.prototype.tapAt = function (x, y) {
    this.cursorOn = false;
    var i = this.cardAt(x, y);
    return i >= 0 ? this.tap(i) : false;
  };

  World.prototype.moveCursor = function (dx, dy) {
    if (!this.cursorOn) { this.cursorOn = true; return; }     // first key press only shows the highlight
    var col = this.cursor % this.cols, row = Math.floor(this.cursor / this.cols);
    col = clamp(col + (dx | 0), 0, this.cols - 1);
    row = clamp(row + (dy | 0), 0, this.rows - 1);
    this.cursor = row * this.cols + col;
  };

  World.prototype.tapCursor = function () { this.cursorOn = true; return this.tap(this.cursor); };

  World.prototype.tap = function (i) {
    if (this.phase !== 'playing') return false;
    var k = this.cards[i];
    // a card still closing (e.g. right after "Go!") may be tapped: it simply turns back up
    if (!k || k.state !== 'down' || (k.flip >= 0.05 && k._ft !== 0) || k.wiggleT > 0) return false;
    if (this._open.length >= 2) return false;               // pair still flipping / being judged (≤ 0.22 s)
    // a 3rd tap closes a wrong pair at once, but only after missLock s, so mashing can't skip misses for free
    if (this._wrong && this._wrongT0 - this._wrong.t < (this.diff.missLock || 0)) return false;
    if (this._wrong) this._closeWrong();
    k.state = 'up'; k._ft = 1;
    k._wasSeen = k.seen; k.seen = true;
    this._open.push(i);
    this.stats.flips++; this._levelFlips++;
    this._lastTapT = this.t;
    // a firefly resting on / flying to this card leaves at once
    for (var j = 0; j < this.fireflies.length; j++) if (this.fireflies[j].card === i) this._ffLeave(this.fireflies[j]);
    this._emit({ type: 'flip', id: k.id, x: k.cx, y: k.cy });
    // Mango hops onto the card's bottom edge, on the side he comes from (never over the apple centre)
    var m = this.mango, c = this.cfg, side = m.x < k.cx ? -1 : 1;
    this._hopTo(k.cx + k.w * c.hopSideFrac * side, k.y + k.h + c.hopSitDY, 'hop');
    return true;
  };

  World.prototype._closeWrong = function () {
    var ids = this._wrong.ids;
    for (var j = 0; j < ids.length; j++) {
      var k = this.cards[ids[j]];
      k.state = 'down'; k._ft = 0; k.wiggleT = 0; k.wiggleX = 0; k.wiggleRot = 0;
    }
    this._wrong = null;
    this._emit({ type: 'flipBack', ids: ids.slice() });
  };

  /* ------------------------------ rules ------------------------------ */
  /* streak = consecutive matches (stats / display only: it changes no score). */
  World.prototype._setStreak = function (s) {
    this.streak = Math.max(0, s);
    if (this.streak > this.stats.bestStreak) this.stats.bestStreak = this.streak;
  };

  World.prototype._judge = function () {
    var c = this.cfg, d = this.diff, a = this.cards[this._open[0]], b = this.cards[this._open[1]];
    this._open = [];
    var ids = [a.id, b.id];
    if (a.kind === b.kind) {
      a.state = b.state = 'matched'; a.popT = b.popT = 0;
      this.stats.matches++;
      this._setStreak(this.streak + 1);
      var night = this.dark >= c.moonDark;
      if (night) this.stats.nightMatches++;
      var pts = c.pointsPerMatch + (night ? c.moonBonus : 0);
      this.score += pts;
      this.pairsLeft--;
      this.apples += 2;
      this._emit({ type: 'match', ids: ids, kind: a.kind, x: (a.cx + b.cx) / 2, y: (a.cy + b.cy) / 2, score: pts,
        apples: this.apples, night: night, total: this.score });
      var t0 = this.timeLeft;
      this.timeLeft = Math.min(this.timeLimit, this.timeLeft + d.matchBonus);
      var bonus = this.timeLeft - t0;              // only the seconds really gained (the clock is capped)
      this.stats.timeBonus += bonus;
      if (bonus > 0.05) {
        this._emit({ type: 'timeBonus', s: bonus });
        var d01 = bonus / this.timeLimit;          // how far the sun-target moves back up
        if (d01 >= c.sunriseMin && this.sun01 >= c.sunriseFrom) this._emit({ type: 'sunrise', s: bonus, d01: d01 });
      }
      this._launch(a, 0); this._launch(b, c.flyStagger);
      this._mood('happy');
      if (this.pairsLeft <= 0) this._clear();
    } else {
      var costly = a._wasSeen || b._wasSeen;      // one of them had been seen before (flip or glimpse)
      this.stats.misses++;
      this._setStreak(0);
      a.wiggleT = b.wiggleT = c.wiggleTime;
      this._wrong = { ids: ids, t: Math.max(d.missDelay, c.wiggleTime) };
      this._wrongT0 = this._wrong.t;
      if (costly) {
        var before = this.timeLeft;
        if (before > 0.5) this.timeLeft = Math.max(0.5, before - (d.missTime || 0));   // a miss alone never ends the game
        var lost = before - this.timeLeft;
        this.stats.brokenMisses++;
        this.stats.timeLost += lost;
        this._broken = true;
        this._emit({ type: 'miss', ids: ids, broke: true, lost: lost });
        this._mood('oops');
      } else {
        this._emit({ type: 'miss', ids: ids, broke: false, lost: 0 });
      }
    }
  };

  World.prototype._clear = function () {
    var c = this.cfg;
    var perfect = !this._broken;
    // tidy bonus: the time bonus is scaled by accuracy (pairs / pair-attempts), so a random sweep can't out-score memory
    var acc = Math.min(1, this.pairs / Math.max(1, this._levelFlips / 2));
    var tb = Math.round(c.clearPerSecond * Math.ceil(Math.max(0, this.timeLeft)) * acc);
    var bonus = tb + (perfect ? c.perfectBonus : 0);
    this.score += bonus;
    this.stats.levelsCleared++;
    if (perfect) this.stats.perfectLevels++;
    this.phase = 'clear'; this.phaseT = 0;
    this._luluBase = 'happy';
    if (this.lulu.state !== 'eat') { this.lulu.state = 'happy'; this.lulu.stateT = 0; }
    this._emit({ type: 'levelClear', level: this.level, bonus: bonus, perfect: perfect, timeBonus: tb, perfectBonus: perfect ? c.perfectBonus : 0 });
  };

  World.prototype._over = function () {
    this.timeLeft = 0;
    this.phase = 'over'; this.phaseT = 0;
    this._luluBase = 'sleep'; this.lulu.state = 'sleep'; this.lulu.stateT = 0;
    this.mango._sleep = true; this.mango._queue = null;
    this._emit({ type: 'gameOver', score: this.score });
  };

  /* ------------------------------ sky (day → night) ------------------------------ */
  World.prototype._sunTargetNow = function () {
    if (this.phase === 'playing' || this.phase === 'clear') return clamp(1 - this.timeLeft / this.timeLimit, 0, 1);
    if (this.phase === 'over') return 1;
    return 0;                                      // deal / peek: a fresh morning
  };

  World.prototype._updateDark = function () {
    var c = this.cfg, s = this.sun01;
    this.dark = c.nightMax * smoothstep(c.duskStart, c.nightFull, s);
    this.tod = s >= c.todNight ? 'night' : s >= c.todSunset ? 'sunset' : s >= c.todAfternoon ? 'afternoon' : 'morning';
  };

  World.prototype._stepSky = function (dt) {
    var c = this.cfg, s0 = this.sun01, d0 = this.dark;
    this.sunTarget = this._sunTargetNow();
    this.sun01 += (this.sunTarget - this.sun01) * (1 - Math.exp(-c.sunResp * dt));
    this._updateDark();
    if (this.phase === 'playing') {
      if (!this._sunsetDone && s0 < c.todSunset && this.sun01 >= c.todSunset) { this._sunsetDone = true; this._emit({ type: 'sunset' }); }
      if (!this._nightDone && d0 < c.nightAt && this.dark >= c.nightAt) { this._nightDone = true; this._emit({ type: 'night' }); }
    }
  };

  /* ------------------------------ fireflies ------------------------------ */
  World.prototype._ffLeave = function (f) {
    f.state = 'leave'; f.card = -1; f.t = 0;
    // exit through the nearest side edge, rising a little (or the top if that is nearer)
    var c = this.cfg, toL = f.x, toR = c.width - f.x, toT = f.y;
    if (toT < Math.min(toL, toR)) { f.ex = f.x + (f.x < c.width / 2 ? -80 : 80); f.ey = -60; }
    else { f.ex = toL < toR ? -60 : c.width + 60; f.ey = f.y - 120; }
  };

  World.prototype._ffCandidates = function () {
    var cards = this.cards, taken = {}, i, out = [], helpful = [];
    for (i = 0; i < this.fireflies.length; i++) if (this.fireflies[i].card >= 0) taken[this.fireflies[i].card] = true;
    var seenKind = {};
    for (i = 0; i < cards.length; i++) if (cards[i].state === 'down' && cards[i].seen) seenKind[cards[i].kind] = (seenKind[cards[i].kind] || 0) + 1;
    for (i = 0; i < cards.length; i++) {
      var k = cards[i];
      if (k.state !== 'down' || k._ft !== 0 || k._fl > 0 || k.wiggleT > 0 || taken[i]) continue;
      out.push(i);
      if (!k.seen && seenKind[k.kind]) helpful.push(i);        // its twin is known: this glimpse completes a pair
    }
    return { all: out, helpful: helpful };
  };

  World.prototype._spawnFirefly = function () {
    var c = this.cfg, r = this.ffr, cand = this._ffCandidates();
    if (!cand.all.length) return null;
    var i = cand.helpful.length && r.chance(c.fireflyHelpful) ? r.pick(cand.helpful) : r.pick(cand.all);
    var k = this.cards[i], e = r.int(0, 2), x, y;
    if (e === 0) { x = -16; y = r.range(90, 420); }           // left edge (beside Lulu, outside the board)
    else if (e === 1) { x = c.width + 16; y = r.range(90, 420); }
    else { x = r.range(c.BOARD.x + 20, c.width - 40); y = -16; }
    var lx = k.cx, ly = k.y + k.h * c.fireflyLandDY;
    var dx = lx - x, dy = ly - y, dd = Math.sqrt(dx * dx + dy * dy) || 1;
    var f = { id: this._ffId++, x: x, y: y, prevX: x, prevY: y, vx: dx / dd * c.fireflySpeed * 0.5, vy: dy / dd * c.fireflySpeed * 0.5,
      card: i, state: 'come', t: 0, ph: r.range(0, TAU), lx: lx, ly: ly, ex: 0, ey: 0, _gl: false };
    this.fireflies.push(f);
    return f;
  };

  /* steer velocity toward (tx,ty): desired speed min(vmax, √(2·brake·dist)) + a sideways sine wander. */
  function ffSteer(f, tx, ty, vmax, brake, c, dt) {
    var dx = tx - f.x, dy = ty - f.y, dist = Math.sqrt(dx * dx + dy * dy) || 1e-6;
    var ux = dx / dist, uy = dy / dist;
    var s = Math.min(vmax, Math.sqrt(2 * brake * dist));
    var wv = c.fireflyWander * Math.sin(f.ph + TAU * c.fireflyWanderHz * f.t) * Math.min(1, dist / 60);
    var dvx = ux * s - uy * wv, dvy = uy * s + ux * wv, q = 1 - Math.exp(-c.fireflySteer * dt);
    f.vx += (dvx - f.vx) * q; f.vy += (dvy - f.vy) * q;
    f.x += f.vx * dt; f.y += f.vy * dt;
    return dist;
  }

  World.prototype._stepFireflies = function (dt) {
    var c = this.cfg, d = this.diff, cards = this.cards, i, f, k;
    for (i = 0; i < cards.length; i++) cards[i]._ffG = -1;
    var active = this.phase === 'playing' && this.dark >= c.fireflyDark;
    var gone = this.phase !== 'playing' || this.dark < c.fireflyDark - c.fireflyHyst;
    if (active) {
      this._ffT -= dt;
      if (this._ffT <= 0) {
        var out = 0;
        for (i = 0; i < this.fireflies.length; i++) if (this.fireflies[i].state !== 'leave') out++;
        if (out < c.fireflyMax) this._spawnFirefly();
        this._ffT = d.fireflyEvery * this.ffr.range(1 - c.fireflyJitter, 1 + c.fireflyJitter);
      }
    } else this._ffT = d.fireflyEvery;
    var hold = d.glimpseHold, tIn = c.glimpseIn, tOut = c.glimpseOut;
    for (i = this.fireflies.length - 1; i >= 0; i--) {
      f = this.fireflies[i];
      f.prevX = f.x; f.prevY = f.y;
      f.t += dt;
      k = f.card >= 0 ? cards[f.card] : null;
      if (f.state !== 'leave' && (gone || !k || k.state !== 'down' || k._ft !== 0)) { this._ffLeave(f); k = null; }
      if (f.state === 'come') {
        var dist = ffSteer(f, f.lx, f.ly, c.fireflySpeed, c.fireflyBrake, c, dt);
        if (dist < c.fireflyLandR || f.t > c.fireflyMaxFlight) {
          f.x = f.lx; f.y = f.ly; f.vx = 0; f.vy = 0; f.state = 'rest'; f.t = 0;
        }
      } else if (f.state === 'rest') {
        var g = f.t < tIn ? f.t / tIn : f.t < tIn + hold ? 1 : Math.max(0, 1 - (f.t - tIn - hold) / tOut);
        k._ffG = Math.max(k._ffG, g);
        f.y = f.ly + c.fireflyBob * Math.sin(TAU * 0.8 * f.t);      // breathing bob (exact sine: smooth)
        if (!f._gl && g >= 0.5) {
          f._gl = true; k.seen = true; this.stats.glimpses++;
          this._emit({ type: 'glimpse', id: k.id, x: k.cx, y: k.cy });
        }
        if (f.t >= tIn + hold + tOut) this._ffLeave(f);
      } else {
        ffSteer(f, f.ex, f.ey, c.fireflyLeaveSpeed, 1e9, c, dt);
        if (f.x < -40 || f.x > c.width + 40 || f.y < -40 || f.y > c.height + 40) this.fireflies.splice(i, 1);
      }
    }
    for (i = 0; i < cards.length; i++) {
      k = cards[i];
      var fade = Math.max(0, k.glimpse - dt / tOut);
      // a resting firefly drives it; otherwise it fades at 1/glimpseOut per s (also right after an early leave)
      k.glimpse = k._ffG >= 0 && k.state === 'down' ? Math.max(k._ffG, fade) : fade;
    }
  };

  /* ------------------------------ flyers ------------------------------ */
  World.prototype._launch = function (card, delay) {
    this._pendingFly.push({ kind: card.kind, x: card.cx, y: card.cy, size: Math.min(card.w, card.h) * 0.74, delay: delay });
  };

  World.prototype._spawnFlyer = function (p) {
    var c = this.cfg, H = c.BASKET;
    var dx = H.x - p.x, dy = H.y - p.y;
    // pick the apex first (never up into the HUD band: apex ≥ flyApexMinY), then derive the throw
    var g = c.flyG;
    var apexY = Math.max(c.flyApexMinY, Math.min(p.y, H.y) - c.flyApexRise);
    if (apexY > p.y - 12) apexY = p.y - 12;                     // always rise a little first
    var vy = -Math.sqrt(2 * g * (p.y - apexY));
    var T = (-vy + Math.sqrt(vy * vy + 2 * g * dy)) / g;
    var vx = dx / T;
    var spin = this.fx.range(c.flySpin[0], c.flySpin[1]) * (dx < 0 ? -1 : 1);   // tumbles the way it travels
    var wobA = this.fx.range(c.flyWobAmp[0], c.flyWobAmp[1]) * this.fx.sign();
    var wobW = TAU * this.fx.range(c.flyWobHz[0], c.flyWobHz[1]);
    this.flyers.push({ id: this._flyerId++, kind: p.kind, x: p.x, y: p.y, prevX: p.x, prevY: p.y, vx: vx, vy: vy,
      rot: 0, prevRot: 0, t: 0, T: T, size: p.size || 56, spin: spin,
      x0: p.x, y0: p.y, vx0: vx, vy0: vy, g: g, wobA: wobA, wobW: wobW });
  };

  /* Flyer rotation: a steady spin plus a decaying wobble. rot(t) = spin·t + A·(1 − decay·t/T)·sin(ωt). Starts at 0. */
  function flyerRot(f, decay) { return f.spin * f.t + f.wobA * (1 - decay * Math.min(1, f.t / f.T)) * Math.sin(f.wobW * f.t); }

  World.prototype._stepFlyers = function (dt) {
    var i, c = this.cfg;
    for (i = this._pendingFly.length - 1; i >= 0; i--) {
      var p = this._pendingFly[i];
      p.delay -= dt;
      if (p.delay <= 0) { this._pendingFly.splice(i, 1); this._spawnFlyer(p); }
    }
    for (i = this.flyers.length - 1; i >= 0; i--) {
      var f = this.flyers[i];
      f.prevX = f.x; f.prevY = f.y; f.prevRot = f.rot;
      f.t += dt;
      if (f.t >= f.T) {
        f.t = f.T; f.x = c.BASKET.x; f.y = c.BASKET.y;
        f.vy = f.vy0 + f.g * f.T;
        f.rot = flyerRot(f, c.flyWobDecay);
        this.flyers.splice(i, 1);
        this.lulu.eaten++;
        this.lulu.squashV += c.luluSquashKick;              // Lulu bobs under the apple
        if (this._luluBase !== 'sleep') { this.lulu.state = 'eat'; this.lulu.stateT = 0; }
        this._emit({ type: 'appleLand', kind: f.kind, x: c.BASKET.x, y: c.BASKET.y });
        continue;
      }
      // exact ballistic solution (no integration drift)
      f.x = f.x0 + f.vx0 * f.t;
      f.y = f.y0 + f.vy0 * f.t + 0.5 * f.g * f.t * f.t;
      f.vy = f.vy0 + f.g * f.t;
      f.rot = flyerRot(f, c.flyWobDecay);
    }
  };

  /* ------------------------------ Lulu ------------------------------ */
  World.prototype._stepLulu = function (dt) {
    var c = this.cfg, L = this.lulu;
    L.prevSquash = L.squash;                       // renderer interpolates with w.alpha
    L.stateT += dt;
    if (L.state === 'eat' && L.stateT >= c.luluEatTime) { L.state = this._luluBase; L.stateT = 0; }
    // squash: damped spring s'' = −k·s − 2ζ√k·s'  (semi-implicit Euler, stable at 1/120 s)
    var k = c.luluSquashK, cd = 2 * c.luluSquashZeta * Math.sqrt(k);
    L.squashV += (-k * L.squash - cd * L.squashV) * dt;
    L.squash += L.squashV * dt;
    var M = c.luluSquashMax;
    if (L.squash > M) { L.squash = M; if (L.squashV > 0) L.squashV = 0; }
    else if (L.squash < -M) { L.squash = -M; if (L.squashV < 0) L.squashV = 0; }
  };

  /* ------------------------------ Mango ------------------------------ */
  /* Start a ballistic hop from where Mango is now (also mid-air: a new arc from the current point).
   * kind: 'hop' (travel; state 'hop'), 'happy' / 'oops' (in place; that state). rise forces the apex height. */
  World.prototype._hopTo = function (tx, ty, kind, rise) {
    var c = this.cfg, m = this.mango;
    var arc = hopArc(c, m.x, m.y, tx, ty, rise);
    var dx = tx - m.x;
    if (Math.abs(dx) > 4) m.dir = dx < 0 ? -1 : 1;
    m.vx = arc.vx; m.vy = arc.vy0;
    m.hop = { fx: m.x, fy: m.y, tx: tx, ty: ty, T: arc.T, t: 0, vy0: arc.vy0, apexY: arc.apexY, kind: kind };
    if (kind === 'hop') { m.state = 'hop'; m.stateT = 0; }
    else { m.state = kind; m.stateT = 0; }
    m.squashV -= c.takeoffKick;                    // stretch on take-off
    this.stats.hops++;
    this._emit({ type: 'hop', x: m.x, y: m.y, tx: tx, ty: ty });
  };

  /* happy / oops: right now if Mango is sitting, else when he lands (if within moodQueue s). */
  World.prototype._mood = function (s) {
    var m = this.mango;
    if (m._sleep) return;
    if (m.hop) { m._queue = s; m._queueT = this.t; return; }
    this._doMood(s);
  };
  World.prototype._doMood = function (s) {
    var c = this.cfg, m = this.mango;
    this._hopTo(m.x, m.y, s, s === 'happy' ? c.happyH : c.oopsH);
  };

  World.prototype._stepMango = function (dt) {
    var c = this.cfg, m = this.mango, g = c.hopG;
    m.prevX = m.x; m.prevY = m.y; m.prevRot = m.rot; m.prevSquash = m.squash;
    m.stateT += dt;
    var h = m.hop;
    if (h) {
      h.t += dt;
      if (h.t >= h.T) {                            // snap the last (partial) sub-step: lands exactly on target
        var vLand = h.vy0 + g * h.T;
        m.x = h.tx; m.y = h.ty; m.vx = 0; m.vy = 0; m.hop = null;
        m.squashV += c.landGain * Math.abs(vLand);
        this._emit({ type: 'land', x: m.x, y: m.y, v: Math.abs(vLand) });
        if (h.kind === 'hop') { m.state = 'sit'; m.stateT = 0; }
        if (m._queue && this.t - m._queueT <= c.moodQueue && !m._sleep) { var q = m._queue; m._queue = null; this._doMood(q); }
        m._queue = null;
      } else {
        // constant gravity, velocity-Verlet: exact for a parabola (no drift), still a real integration
        m.x += m.vx * dt;
        m.y += m.vy * dt + 0.5 * g * dt * dt;
        m.vy += g * dt;
      }
    }
    // tilt: follows the flight path in the air, eases back to level on the ground
    if (m.hop) {
      var rt = clamp(Math.atan2(m.vy, Math.abs(m.vx) + c.hopTiltSoft) * c.hopTilt, -c.hopRotMax, c.hopRotMax);
      m.rot += (rt - m.rot) * (1 - Math.exp(-c.hopRotAir * dt));
    } else m.rot += (0 - m.rot) * (1 - Math.exp(-c.hopRotResp * dt));
    m.rot = clamp(m.rot, -c.hopRotMax, c.hopRotMax);
    // squash: damped spring (semi-implicit Euler), clamped
    var k = c.squashK, cd = 2 * c.squashZeta * Math.sqrt(k);
    m.squashV += (-k * m.squash - cd * m.squashV) * dt;
    m.squash += m.squashV * dt;
    if (m.squash > c.squashMax) { m.squash = c.squashMax; if (m.squashV > 0) m.squashV = 0; }
    else if (m.squash < -c.squashMax) { m.squash = -c.squashMax; if (m.squashV < 0) m.squashV = 0; }
    if (m.hop) return;

    // ---- on the ground: decide what to do next
    if (m.state === 'happy' && m.stateT >= c.happyTime && this.phase !== 'clear') { m.state = 'sit'; m.stateT = 0; }
    if (m.state === 'oops' && m.stateT >= c.oopsTime) { m.state = 'sit'; m.stateT = 0; }
    var H = c.HOME, away = Math.abs(m.x - H.x) > 1 || Math.abs(m.y - H.y) > 1;
    if (m._sleep) {
      if (away) this._hopTo(H.x, H.y, 'hop');
      else if (m.state !== 'sleep') { m.state = 'sleep'; m.stateT = 0; }
      return;
    }
    if (this.phase === 'clear') {
      if (m.state !== 'happy' || m.stateT >= c.clearHopEvery) this._doMood('happy');
      return;
    }
    var busy = this.phase === 'playing' && this.t - this._lastTapT < c.homeIdle;
    if (!busy && away && m.state === 'sit') this._hopTo(H.x, H.y, 'hop');
  };

  /* ------------------------------ step ------------------------------ */
  World.prototype._stepCards = function (dt) {
    var c = this.cfg, rate = dt / c.flipTime;
    for (var i = 0; i < this.cards.length; i++) {
      var k = this.cards[i];
      k.prevDealX = k.dealX;                          // renderer interpolates the slide with w.alpha
      k.prevFlip = k.flip; k.prevLift = k.lift;      // … and the flip
      if (k.dealT > 0) {
        k.dealT -= dt;
        var p = 1 - Math.max(0, k.dealT) / c.dealSlide;
        k.dealX = dealOffset(p, c.dealFromX - k.x, c.dealOvershoot, c.dealSettle);
        if (k.dealT <= 0) { k.dealT = 0; k.dealX = 0; }
      }
      if (k._fl < k._ft) k._fl = Math.min(k._ft, k._fl + rate);
      else if (k._fl > k._ft) k._fl = Math.max(k._ft, k._fl - rate);
      k.flip = easeInOut(k._fl);
      k.lift = c.flipLift * Math.sin(Math.PI * k._fl);
      if (k.wiggleT > 0) {
        k.wiggleT = Math.max(0, k.wiggleT - dt);
        var tau = c.wiggleTime - k.wiggleT, env = Math.exp(-tau / c.wiggleDecay) * (k.wiggleT / c.wiggleTime);
        var s = Math.sin(TAU * c.wiggleFreq * tau);
        k.wiggleX = c.wiggleAmp * env * s;          // |wiggleX| ≤ wiggleAmp
        k.wiggleRot = c.wiggleRot * env * s;
      } else { k.wiggleX = 0; k.wiggleRot = 0; }
      if (k.state === 'matched') {
        k.popT += dt;
        k.pop = Math.min(1, k.popT / c.popTime);
        if (k.popT >= c.popTime) k.state = 'gone';
      }
    }
  };

  World.prototype._step = function (dt) {
    var c = this.cfg, i;
    this.t += dt;
    this.phaseT += dt;
    this._stepCards(dt);

    if (this.phase === 'deal') {
      if (this.phaseT >= this._dealTotal) {
        this.phase = 'peek'; this.phaseT = 0;
        for (i = 0; i < this.cards.length; i++) this.cards[i]._ft = 1;
        this._emit({ type: 'peekStart' });
      }
    } else if (this.phase === 'peek') {
      if (this.phaseT >= c.flipTime + this.peekT) {
        for (i = 0; i < this.cards.length; i++) this.cards[i]._ft = 0;
        this.phase = 'playing'; this.phaseT = 0;
        this._emit({ type: 'peekEnd' });
      }
    } else if (this.phase === 'playing') {
      var prev = this.timeLeft;            // read before judging: a costly miss can jump the clock down
      if (this._open.length === 2 && this.cards[this._open[0]]._fl >= 1 && this.cards[this._open[1]]._fl >= 1) this._judge();
      if (this._wrong) { this._wrong.t -= dt; if (this._wrong.t <= 0) this._closeWrong(); }
      if (this.phase === 'playing') {
        this.timeLeft -= dt;
        if (!this._hurry && prev > c.hurryAt && this.timeLeft <= c.hurryAt) { this._hurry = true; this._emit({ type: 'hurry' }); }
        // one tick per step at most (the lowest second crossed), so a −2 s miss never double-ticks
        var tick = 0;
        for (var s = c.tickFrom; s >= 1; s--) if (prev > s && this.timeLeft <= s) tick = s;
        if (tick) this._emit({ type: 'tick', s: tick });
        if (this.timeLeft <= 0) this._over();
      }
    } else if (this.phase === 'clear') {
      if (this.phaseT >= c.clearTime) {
        this._loadLevel(this.level + 1);
        this._emit({ type: 'levelUp', level: this.level, season: this.season });
      }
    }

    this._stepSky(dt);
    this._stepFireflies(dt);
    this._stepFlyers(dt);
    this._stepMango(dt);
    this._stepLulu(dt);
  };

  World.prototype.update = function (dt) {
    var step = this.cfg.step;
    if (!(dt > 0)) { this.alpha = this._acc / step; return; }
    this._acc += dt;
    var n = 0;
    while (this._acc >= step && n < this.cfg.maxSteps) { this._step(step); this._acc -= step; n++; }
    if (n >= this.cfg.maxSteps) this._acc = Math.min(this._acc, step * 0.999);
    this.alpha = this._acc / step;
  };

  /** Snapshot of scalars + live references to cards / mango / lulu / flyers / stats (read-only!).
   *  fireflies = how many are out (the list itself is w.fireflies). */
  World.prototype.getState = function () {
    return {
      t: this.t, phase: this.phase, phaseT: this.phaseT, peekT: this.peekT,
      level: this.level, season: this.season, loop: this.loop,
      timeLeft: this.timeLeft, timeLimit: this.timeLimit,
      score: this.score, streak: this.streak, apples: this.apples,
      sun01: this.sun01, sunTarget: this.sunTarget, dark: this.dark, tod: this.tod,
      fireflies: this.fireflies.length,
      pairs: this.pairs, pairsLeft: this.pairsLeft, cols: this.cols, rows: this.rows,
      cursor: this.cursor, cursorOn: this.cursorOn, difficulty: this.difficulty, alpha: this.alpha,
      cards: this.cards, mango: this.mango, lulu: this.lulu, flyers: this.flyers, stats: this.stats,
      layout: this.layout
    };
  };

  MFM.CONFIG = CONFIG;
  MFM.DIFFICULTY = DIFFICULTY;
  MFM.EGGS = EGGS;
  MFM.LEVELS = LEVELS;
  MFM.World = World;
  MFM._dealOffset = dealOffset;     // exposed for tests / docs
  MFM._hopArc = hopArc;             // exposed for tests / docs
})(window.MFM = window.MFM || {});
