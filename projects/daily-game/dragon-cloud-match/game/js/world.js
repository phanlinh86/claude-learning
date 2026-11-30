/* Sora's Sky Nest — SSN.CONFIG, SSN.DIFFICULTY, SSN.EGGS, SSN.LEVELS, SSN.World
 * Headless, deterministic simulation (no DOM). Contract: docs/DESIGN.md §5. Motion: docs/MECHANICS.md.
 *
 * ============================== CONVENTIONS ==============================
 *  Units: logical px on the 960×540 stage, seconds, radians. y grows DOWN.
 *  update(dt) accepts any dt and runs fixed sub-steps of CONFIG.step (1/120 s) with an accumulator.
 *  After update, w.alpha = leftover/step in [0,1): draw  prev + (cur − prev) · alpha  for sora and
 *  flyers (prevX/prevY/prevRot are saved at the START of every sub-step).
 *  The result depends only on the seed and on the sub-step at which taps arrive.
 *
 *  Cards: x, y = TOP-LEFT of the card rect in its final place, w × h its size (like BOARD).
 *    (added) cx, cy = centre.  Draw at x + dealX + wiggleX, y − lift.
 *    flip 0 = back … 1 = face (already eased); squash = |cos(π·flip)|; back when flip < 0.5.
 *    (added) lift  px, 0 … CONFIG.flipLift, peaks mid-flip.
 *    (added) wiggleX px (damped sine, ±CONFIG.wiggleAmp), wiggleRot rad (small tilt).
 *    (added) pop 0..1 = popT / popTime (for the matched glow → pop-away animation).
 *  Sora: body centre (x, y), rotate(rot), sprite by state. In 'fly': dragon_0 when sin(wingPh) > 0 else
 *    dragon_1, body offset y − cos(wingPh)·CONFIG.wingBob (a downstroke lifts the body). flap 0..1 = effort.
 *  Shield bubble (around Sora): draw when shieldScale > 0, size 104·shieldScale px, rim wobble shieldWob px
 *    (e.g. scaleX 1 + wob/52, scaleY 1 − wob/52). shieldT = s since it appeared / popped.
 *  Puffle: squash (−0.12…0.12): scaleX 1 + squash, scaleY 1 − squash about the bottom-centre.
 * ========================================================================
 */
(function (SSN) {
  'use strict';

  var CONFIG = {
    // ---- stage / timing
    width: 960, height: 540,          // px, logical stage (DESIGN §2)
    step: 1 / 120,                    // s, fixed sub-step: stable springs, frame-rate independent
    maxSteps: 240,                    // sub-steps per update() call at most (2 s): a long tab-out never freezes the page

    // ---- geometry (DESIGN §2)
    FLOOR_Y: 478,
    BOARD: { x: 180, y: 76, w: 720, h: 392 },
    PUFFLE: { x: 92, y: 478 },
    NEST: { x: 92, y: 322 },
    HOME: { x: 120, y: 200 },
    cardGap: 12,                      // px between cards
    cardMaxH: 124,                    // px, so the 4×3 board does not look bloated
    cardAspect: 0.86,                 // w/h for big cards (DESIGN allows 0.8…1.0): a slightly tall tile, like a real card
    cardAspectSmall: 1.0,             // w/h when cards are shorter than cardSmallH: square = the biggest finger target
    cardSmallH: 100,                  // px
    cardAspectMin: 0.8, cardAspectMax: 1.0,
    tapPad: 6,                        // px, hit-test grows each card by this (half the gap): forgiving for small fingers

    // ---- deal (cards slide in from the right along the conveyor)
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
    pointsPerMatch: 10,
    braveBonus: 5,                    // points, extra per match while the shield bubble is up
    shieldEvery: 10,                  // eggs (= 5 pairs) per shield bubble
    shieldSpare: 3,                   // s added (capped at timeLimit) when a bubble is earned while one is already up
    clearPerSecond: 5,               // points per whole second left on clear
    perfectBonus: 50,
    clearTime: 2.4,                   // s, celebration before the next season
    hurryAt: 10,                      // s left → 'hurry' (once per level)
    tickFrom: 5,                      // s left → 'tick' every whole second
    loopMul: 0.88, loopMin: 0.6,      // timeLimit × max(loopMin, loopMul^loop)

    // ---- shield bubble animation
    shieldK: 170,                     // 1/s², scale spring → ω ≈ 13 rad/s (≈ 2.1 Hz): pops into place in ≈ 0.4 s
    shieldZeta: 0.5,                  // damping ratio → one overshoot to ≈ 1.16, then settles at 1
    shieldPopTime: 0.12,              // s, scale 1 → 0 when the bubble bursts (linear: a burst is abrupt)
    shieldWobK: 220,                  // 1/s², rim wobble spring → ω ≈ 14.8 rad/s (≈ 2.4 Hz), jelly-like
    shieldWobZeta: 0.16,              // lightly damped: ≈ 4 visible wobbles after a kick
    shieldWobGain: 0.006,             // px per (px/s²) of Sora's acceleration change (high-passed)
    shieldWobHP: 6,                   // 1/s, high-pass: a steady push does not deform the bubble, a change does
    shieldWobKick: 140,               // px/s, rim velocity kick on shieldBlock (and on shieldUp ×0.5)
    shieldWobMax: 8,                  // px, |shieldWob| clamp

    // ---- Sora (damped spring steering; a fluttering baby dragon)
    soraK: 34,                       // 1/s², spring stiffness → ω ≈ 5.8 rad/s (≈ 0.93 Hz): snappy but soft
    soraZeta: 0.78,                  // damping ratio: one tiny overshoot, then settles; no ringing
    soraAccelMax: 2400,              // px/s², wing-power limit: far trips accelerate, they don't teleport
    soraMaxSpeed: 680,               // px/s: crosses the board in ≈ 1.3 s
    soraHoverDY: -6,                 // px, hover target: at the card's top corner, in the gutter
    soraMinY: 96, soraMaxY: 446,    // px, keep the dragon on the stage (below the HUD)
    soraMinX: 40, soraMaxX: 920,
    soraIdle: 2.0,                   // s without a tap → back HOME
    soraBobAmp: 4,                   // px, gentle hover bob (target moves, the spring follows: smooth)
    soraBobFreq: 0.8,                // Hz
    soraRotMax: 0.35,                // rad, banking limit
    soraRotGain: 0.55,               // rad of bank at max speed (before the clamp)
    soraRotResp: 8,                  // 1/s, banking smoothing
    soraFlapResp: 6,                 // 1/s, flap (effort) smoothing: wingbeat speeds up / calms over ≈ 0.2 s
    soraFlapIdle: 0.15,              // flap while hovering in place
    soraFlapAccel: 0.6,              // + this × |a|/soraAccelMax (accelerating / braking = hard work)
    soraFlapSpeed: 0.35,             // + this × speed/soraMaxSpeed (cruising needs beats too)
    wingHzIdle: 3,                   // Hz, wingbeat when hovering (flap 0)
    wingHzBoost: 4,                  // Hz added at flap 1 → 7 Hz on a long trip
    wingBob: 3,                      // px, renderer body bob −cos(wingPh)·wingBob (downstroke lifts)
    soraHappyTime: 0.9,              // s, one happy loop
    soraLoopR: 20,                   // px, loop radius
    soraHappyStiff: 5,               // × spring stiffness during the loop (so it really traces it)
    soraOopsTime: 0.8,               // s
    soraOopsKick: { vx: 0, vy: -220 },  // px/s, little startled hop
    soraSleep: { x: 196, y: 440 },   // px, naps on the floor next to Puffle

    // ---- flyers (matched eggs → Puffle's nest)
    flyApexMinY: 96,                  // px, the arc never rises into the HUD band
    flyApexRise: 70,                  // px, apex this far above the higher of start / nest
    flyG: 1100,                       // px/s², soft "floaty" gravity → flights of ≈ 0.8–1.0 s
    flyStagger: 0.12,                 // s, the twin egg leaves a moment later
    flyWobAmp: [0.2, 0.3],            // rad, wobble amplitude (random sign); envelope keeps |rot| ≤ 0.35
    flyWobHz: [2.2, 3.0],             // Hz, wobble frequency
    flyWobDecay: 0.45,                // fraction of the amplitude lost by landing (linear in t/T)

    // ---- Puffle
    puffleEatTime: 0.45,              // s, chomp after an egg lands
    puffleSquashK: 260,               // 1/s², cloud jiggle spring → ω ≈ 16 rad/s (≈ 2.6 Hz)
    puffleSquashZeta: 0.22,           // lightly damped: a soft jelly cloud (≈ 3 visible jiggles)
    puffleSquashKick: 1.2,            // 1/s, squash velocity per landing egg → peak ≈ 0.07
    puffleSquashMax: 0.12             // |squash| clamp
  };

  /* Difficulty presets. time[] per season (spring, summer, autumn, winter), seconds.
   * Rationale (docs/MECHANICS.md §6): a 4-year-old ≈ 2.5 s per tap and ≈ 2.2 attempts per pair. */
  var DIFFICULTY = {
    // Tuned with tests/sim/run.js (results in docs/MECHANICS.md §6).
    // missTime (s) = sun-clock cost of a costly miss without a shield; missLock (s) = a wrong pair can't be
    // skipped by mashing a 3rd card for this long; loopMul/loopMin = next-year squeeze.
    easy:   { time: [145, 220, 295, 370], matchBonus: 6,   missDelay: 1.0, missTime: 1.5, peek: 2.5, peekPerPair: 0.25, missLock: 1.0,  loopMul: 0.9,  loopMin: 0.75 },
    normal: { time: [70, 95, 120, 145],   matchBonus: 1.5, missDelay: 0.8, missTime: 2, peek: 1.8, peekPerPair: 0.15, missLock: 0.6,  loopMul: 0.75, loopMin: 0.6 },
    hard:   { time: [22, 28, 35, 42],     matchBonus: 1,   missDelay: 0.6, missTime: 3, peek: 1.2, peekPerPair: 0.10, missLock: 0.45, loopMul: 0.85, loopMin: 0.6 }
  };

  var EGGS = ['heart', 'drop', 'square', 'star', 'diamond', 'hexagon', 'round', 'triangle', 'moon', 'clover', 'octagon', 'bolt'];
  var LEVELS = [{ cols: 4, rows: 3 }, { cols: 4, rows: 4 }, { cols: 5, rows: 4 }, { cols: 6, rows: 4 }];

  /* ---------- helpers ---------- */
  var TAU = Math.PI * 2;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function easeInOut(p) { return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; }   // cubic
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

  /* ================================ World ================================ */
  function World(opts) {
    opts = opts || {};
    this.cfg = merge(CONFIG, opts.config);
    this.difficulty = DIFFICULTY[opts.difficulty] ? opts.difficulty : 'easy';
    this.diff = merge(DIFFICULTY[this.difficulty], opts.diffConfig);       // (added) per-world overrides
    this.seed = opts.seed !== undefined ? opts.seed : 1;
    this.startLevel = Math.max(0, (opts.level | 0));
    this.customEgg = !!opts.customEgg;
    this.reset();
  }

  /** reset([seed]) — new game from the start level, score 0. */
  World.prototype.reset = function (seed) {
    var c = this.cfg;
    if (seed !== undefined) this.seed = seed;
    this.rng = SSN.RNG(this.seed);
    this.fx = this.rng.fork('fx');             // spin etc.: never shifts the decks
    this.t = 0;
    this._acc = 0;
    this.alpha = 0;
    this._events = [];
    this.score = 0;
    this.streak = 0;
    this.eggs = 0;
    this.shield = false;
    this.shield01 = 0;
    this.shieldT = 0;
    this.shieldScale = 0;
    this.shieldWob = 0;
    this._shieldV = 0;                         // shieldScale spring velocity (1/s)
    this._wobV = 0;                            // shieldWob velocity (px/s)
    this._amSlow = 0;                          // low-passed |Sora accel| (for the high-passed wobble drive)
    this.cursor = 0;
    this.cursorOn = false;
    this.stats = { flips: 0, matches: 0, misses: 0, brokenMisses: 0, shields: 0, blocks: 0, levelsCleared: 0, perfectLevels: 0,
      bestStreak: 0, timeBonus: 0, timeLost: 0 };
    this.sora = { x: c.HOME.x, y: c.HOME.y, prevX: c.HOME.x, prevY: c.HOME.y, vx: 0, vy: 0, rot: 0, prevRot: 0,
      flap: c.soraFlapIdle, wingPh: 0, state: 'fly', stateT: 0,
      tx: c.HOME.x, ty: c.HOME.y, am: 0 };    // (added) current target, |accel| px/s² of the last step
    this.puffle = { state: 'idle', stateT: 0, eaten: 0, squash: 0, squashV: 0 };
    this._puffleBase = 'idle';
    this.flyers = [];
    this._pendingFly = [];
    this._flyerId = 1;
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
    this._broken = false;          // a costly (unshielded) miss this level? → not perfect
    this._levelFlips = 0;          // flips this level (tidy bonus)
    this._hurry = false;
    this._lastTapT = -1e9;
    this._lastCard = -1; this._lastSide = 0;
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
        lift: 0, wiggleX: 0, wiggleRot: 0, pop: 0,
        _fl: 0, _ft: 0, _wasSeen: false
      });
    }
    this._dealTotal = maxDeal;
    this.sora.state = 'fly'; this.sora.stateT = 0;
    this._puffleBase = 'idle'; this.puffle.state = 'idle'; this.puffle.stateT = 0;
    this._emit({ type: 'deal', level: level, season: this.season });
  };

  /** gotoLevel(i) — jump to a level (debug / level select). Score and stats are kept. */
  World.prototype.gotoLevel = function (i) { this._loadLevel(Math.max(0, i | 0)); };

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
    this.stats.flips++; this._levelFlips = (this._levelFlips || 0) + 1;
    this._lastTapT = this.t; this._lastCard = i; this._lastSide = this.sora.x < this.cards[i].cx ? -1 : 1;
    this._emit({ type: 'flip', id: k.id, x: k.cx, y: k.cy });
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

  World.prototype._shieldOn = function (on) {
    var c = this.cfg;
    this.shield = on; this.shieldT = 0;
    if (on) { this._shieldV = 0; this._wobV += 0.5 * c.shieldWobKick; }
    else this._wobV += c.shieldWobKick;
  };

  World.prototype._judge = function () {
    var c = this.cfg, d = this.diff, a = this.cards[this._open[0]], b = this.cards[this._open[1]], m = this.sora;
    this._open = [];
    var ids = [a.id, b.id];
    if (a.kind === b.kind) {
      a.state = b.state = 'matched'; a.popT = b.popT = 0;
      this.stats.matches++;
      this._setStreak(this.streak + 1);
      var brave = this.shield;
      var pts = c.pointsPerMatch + (brave ? c.braveBonus : 0);
      this.score += pts;
      this.pairsLeft--;
      var eggs0 = this.eggs;
      this.eggs += 2;
      this.shield01 = (this.eggs % c.shieldEvery) / c.shieldEvery;
      this._emit({ type: 'match', ids: ids, kind: a.kind, x: (a.cx + b.cx) / 2, y: (a.cy + b.cy) / 2, score: pts,
        eggs: this.eggs, brave: brave, total: this.score });
      var t0 = this.timeLeft;
      this.timeLeft = Math.min(this.timeLimit, this.timeLeft + d.matchBonus);
      var bonus = this.timeLeft - t0;              // only the seconds really gained (the clock is capped)
      this.stats.timeBonus += bonus;
      if (bonus > 0.05) this._emit({ type: 'timeBonus', s: bonus });
      if (Math.floor(this.eggs / c.shieldEvery) > Math.floor(eggs0 / c.shieldEvery)) {
        if (!this.shield) {
          this._shieldOn(true);
          this.stats.shields++;
          this._emit({ type: 'shieldUp', x: m.x, y: m.y });
        } else {
          var s0 = this.timeLeft;
          this.timeLeft = Math.min(this.timeLimit, this.timeLeft + c.shieldSpare);
          this.stats.timeBonus += this.timeLeft - s0;
          this._emit({ type: 'shieldSpare', s: this.timeLeft - s0 });
        }
      }
      this._launch(a, 0); this._launch(b, c.flyStagger);
      this._soraState('happy');
      if (this.pairsLeft <= 0) this._clear();
    } else {
      var costly = a._wasSeen || b._wasSeen;      // one of them had been turned up before: "you could have known"
      this.stats.misses++;
      this._setStreak(0);
      a.wiggleT = b.wiggleT = c.wiggleTime;
      this._wrong = { ids: ids, t: Math.max(d.missDelay, c.wiggleTime) };
      this._wrongT0 = this._wrong.t;
      if (costly && this.shield) {
        // the bubble takes the hit: nothing lost, still perfect
        this._shieldOn(false);
        this.stats.blocks++;
        this._emit({ type: 'miss', ids: ids, broke: false, lost: 0, blocked: true });
        this._emit({ type: 'shieldBlock', x: m.x, y: m.y });
      } else if (costly) {
        var before = this.timeLeft;
        if (before > 0.5) this.timeLeft = Math.max(0.5, before - (d.missTime || 0));   // a miss alone never ends the game
        var lost = before - this.timeLeft;
        this.stats.brokenMisses++;
        this.stats.timeLost += lost;
        this._broken = true;
        this._emit({ type: 'miss', ids: ids, broke: true, lost: lost });
        this._soraState('oops');
      } else {
        this._emit({ type: 'miss', ids: ids, broke: false, lost: 0 });
      }
    }
  };

  World.prototype._clear = function () {
    var c = this.cfg;
    var perfect = !this._broken;
    // tidy bonus: the time bonus is scaled by accuracy (pairs / pair-attempts), so a random sweep can't out-score memory
    var acc = Math.min(1, this.pairs / Math.max(1, (this._levelFlips || 0) / 2));
    var tb = Math.round(c.clearPerSecond * Math.ceil(Math.max(0, this.timeLeft)) * acc);
    var bonus = tb + (perfect ? c.perfectBonus : 0);
    this.score += bonus;
    this.stats.levelsCleared++;
    if (perfect) this.stats.perfectLevels++;
    this.phase = 'clear'; this.phaseT = 0;
    this._puffleBase = 'happy';
    if (this.puffle.state !== 'eat') { this.puffle.state = 'happy'; this.puffle.stateT = 0; }
    this._emit({ type: 'levelClear', level: this.level, bonus: bonus, perfect: perfect, timeBonus: tb, perfectBonus: perfect ? c.perfectBonus : 0 });
  };

  World.prototype._over = function () {
    this.timeLeft = 0;
    this.phase = 'over'; this.phaseT = 0;
    this._puffleBase = 'sleep'; this.puffle.state = 'sleep'; this.puffle.stateT = 0;
    this._soraState('sleep');
    this._emit({ type: 'gameOver', score: this.score });
  };

  /* ------------------------------ flyers ------------------------------ */
  World.prototype._launch = function (card, delay) {
    this._pendingFly.push({ kind: card.kind, x: card.cx, y: card.cy, size: Math.min(card.w, card.h) * 0.74, delay: delay });
  };

  World.prototype._spawnFlyer = function (p) {
    var c = this.cfg, H = c.NEST;
    var dx = H.x - p.x, dy = H.y - p.y, dist = Math.sqrt(dx * dx + dy * dy);
    // pick the apex first (never up into the HUD band: apex ≥ flyApexMinY), then derive the throw
    var g = c.flyG;
    var apexY = Math.max(c.flyApexMinY, Math.min(p.y, H.y) - c.flyApexRise);
    if (apexY > p.y - 12) apexY = p.y - 12;                     // always rise a little first
    var vy = -Math.sqrt(2 * g * (p.y - apexY));
    var T = (-vy + Math.sqrt(vy * vy + 2 * g * dy)) / g;
    var vx = dx / T;
    var wobA = this.fx.range(c.flyWobAmp[0], c.flyWobAmp[1]) * this.fx.sign();
    var wobW = TAU * this.fx.range(c.flyWobHz[0], c.flyWobHz[1]);
    this.flyers.push({ id: this._flyerId++, kind: p.kind, x: p.x, y: p.y, prevX: p.x, prevY: p.y, vx: vx, vy: vy,
      rot: 0, prevRot: 0, t: 0, T: T, size: p.size || 56,
      x0: p.x, y0: p.y, vx0: vx, vy0: vy, g: g, wobA: wobA, wobW: wobW });   // (added) launch data
  };

  /* Flyer wobble: rot(t) = A·(1 − decay·t/T)·sin(ωt). Starts at 0 (matches the upright card), |rot| ≤ |A| ≤ 0.3. */
  function flyerRot(f, decay) { return f.wobA * (1 - decay * Math.min(1, f.t / f.T)) * Math.sin(f.wobW * f.t); }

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
        f.t = f.T; f.x = c.NEST.x; f.y = c.NEST.y;
        f.vy = f.vy0 + f.g * f.T;
        f.rot = flyerRot(f, c.flyWobDecay);
        this.flyers.splice(i, 1);
        this.puffle.eaten++;
        this.puffle.squashV += c.puffleSquashKick;          // the cloud jiggles under the egg
        if (this._puffleBase !== 'sleep') { this.puffle.state = 'eat'; this.puffle.stateT = 0; }
        this._emit({ type: 'eggLand', kind: f.kind });
        continue;
      }
      // exact ballistic solution (no integration drift)
      f.x = f.x0 + f.vx0 * f.t;
      f.y = f.y0 + f.vy0 * f.t + 0.5 * f.g * f.t * f.t;
      f.vy = f.vy0 + f.g * f.t;
      f.rot = flyerRot(f, c.flyWobDecay);
    }
  };

  /* ------------------------------ Puffle ------------------------------ */
  World.prototype._stepPuffle = function (dt) {
    var c = this.cfg, gz = this.puffle;
    gz.prevSquash = gz.squash;                     // renderer interpolates with w.alpha
    gz.stateT += dt;
    if (gz.state === 'eat' && gz.stateT >= c.puffleEatTime) { gz.state = this._puffleBase; gz.stateT = 0; }
    // squash: damped spring s'' = −k·s − 2ζ√k·s'  (semi-implicit Euler, stable at 1/120 s)
    var k = c.puffleSquashK, cd = 2 * c.puffleSquashZeta * Math.sqrt(k);
    gz.squashV += (-k * gz.squash - cd * gz.squashV) * dt;
    gz.squash += gz.squashV * dt;
    var M = c.puffleSquashMax;
    if (gz.squash > M) { gz.squash = M; if (gz.squashV > 0) gz.squashV = 0; }
    else if (gz.squash < -M) { gz.squash = -M; if (gz.squashV < 0) gz.squashV = 0; }
  };

  /* ------------------------------ shield bubble ------------------------------ */
  World.prototype._stepShield = function (dt) {
    var c = this.cfg, m = this.sora;
    this.prevShieldScale = this.shieldScale; this.prevShieldWob = this.shieldWob;   // renderer interpolates with w.alpha
    this.shieldT += dt;
    if (this.shield) {
      // scale spring toward 1 (starts at 0 → overshoots to ≈ 1.16 → settles)
      var k = c.shieldK, cd = 2 * c.shieldZeta * Math.sqrt(k);
      this._shieldV += (-k * (this.shieldScale - 1) - cd * this._shieldV) * dt;
      this.shieldScale = clamp(this.shieldScale + this._shieldV * dt, 0, 1.2);
    } else {
      this._shieldV = 0;
      this.shieldScale = Math.max(0, this.shieldScale - dt / c.shieldPopTime);
    }
    // rim wobble: driven by the high-passed change of Sora's acceleration (turns, starts, stops)
    var hp = 1 - Math.exp(-c.shieldWobHP * dt);
    var drive = m.am - this._amSlow;
    this._amSlow += drive * hp;
    var kw = c.shieldWobK, cw = 2 * c.shieldWobZeta * Math.sqrt(kw);
    this._wobV += (-kw * this.shieldWob - cw * this._wobV + kw * c.shieldWobGain * drive) * dt;
    this.shieldWob += this._wobV * dt;
    if (this.shieldWob > c.shieldWobMax) { this.shieldWob = c.shieldWobMax; if (this._wobV > 0) this._wobV = 0; }
    else if (this.shieldWob < -c.shieldWobMax) { this.shieldWob = -c.shieldWobMax; if (this._wobV < 0) this._wobV = 0; }
    if (this.shieldScale <= 0 && !this.shield) { this.shieldWob = 0; this._wobV = 0; }
  };

  /* ------------------------------ Sora ------------------------------ */
  World.prototype._soraState = function (s) {
    var m = this.sora;
    if (m.state === 'sleep' && s !== 'sleep') return;
    m.state = s; m.stateT = 0;
    if (s === 'oops') { m.vx += this.cfg.soraOopsKick.vx; m.vy += this.cfg.soraOopsKick.vy; }
  };

  World.prototype._stepSora = function (dt) {
    var c = this.cfg, m = this.sora;
    m.prevX = m.x; m.prevY = m.y; m.prevRot = m.rot;
    m.stateT += dt;
    if (m.state === 'happy' && m.stateT >= c.soraHappyTime && this.phase !== 'clear') { m.state = 'fly'; m.stateT = 0; }
    if (m.state === 'oops' && m.stateT >= c.soraOopsTime) { m.state = 'fly'; m.stateT = 0; }

    // ---- target
    var tx, ty, k = c.soraK, amax = c.soraAccelMax;
    if (m.state === 'sleep') { tx = c.soraSleep.x; ty = c.soraSleep.y; }
    else {
      var card = this._lastCard >= 0 ? this.cards[this._lastCard] : null;
      if (this.phase === 'playing' && card && this.t - this._lastTapT < c.soraIdle) {
        // hover at the gutter corner beside the card, never over a gem
        // on the side she came from, so she never flies across the egg the child just turned over
        tx = (this._lastSide || (card.cx < 540 ? 1 : -1)) < 0 ? card.x - 6 : card.x + card.w + 6; ty = card.cy - card.h * 0.18;
      } else { tx = c.HOME.x; ty = c.HOME.y; }
      tx = clamp(tx, c.soraMinX, c.soraMaxX); ty = clamp(ty, c.soraMinY, c.soraMaxY);
      ty += Math.sin(this.t * TAU * c.soraBobFreq) * c.soraBobAmp;     // hover bob
      if (m.state === 'happy') {                                       // loop-the-loop offset
        var th = TAU * ((m.stateT % c.soraHappyTime) / c.soraHappyTime);
        var up = ty - 2 * c.soraLoopR >= c.soraMinY - c.soraBobAmp ? -1 : 1;   // no room above → loop downwards
        tx += c.soraLoopR * Math.sin(th);
        ty += up * c.soraLoopR * (1 - Math.cos(th));
        k *= c.soraHappyStiff; amax *= 2;
      }
    }
    m.tx = tx; m.ty = ty;

    // ---- damped spring:  a = k·(target − x) − 2ζ√k·v, thrust-limited
    var cd = 2 * c.soraZeta * Math.sqrt(k);
    var ax = k * (tx - m.x) - cd * m.vx, ay = k * (ty - m.y) - cd * m.vy;
    var am = Math.sqrt(ax * ax + ay * ay);
    if (am > amax) { ax *= amax / am; ay *= amax / am; am = amax; }
    m.vx += ax * dt; m.vy += ay * dt;
    var sp = Math.sqrt(m.vx * m.vx + m.vy * m.vy);
    if (sp > c.soraMaxSpeed) { m.vx *= c.soraMaxSpeed / sp; m.vy *= c.soraMaxSpeed / sp; }
    m.x += m.vx * dt; m.y += m.vy * dt;
    if (m.x < c.soraMinX - 20) { m.x = c.soraMinX - 20; m.vx = 0; }
    if (m.x > c.soraMaxX + 20) { m.x = c.soraMaxX + 20; m.vx = 0; }
    if (m.y < c.soraMinY - 20) { m.y = c.soraMinY - 20; m.vy = 0; }
    if (m.y > c.soraMaxY + 20) { m.y = c.soraMaxY + 20; m.vy = 0; }

    m.am = am;

    // ---- banking + wing effort (exponential smoothing; frame-rate independent)
    var rt = clamp(m.vx / c.soraMaxSpeed * c.soraRotGain, -c.soraRotMax, c.soraRotMax);
    m.rot += (rt - m.rot) * (1 - Math.exp(-c.soraRotResp * dt));
    m.rot = clamp(m.rot, -c.soraRotMax, c.soraRotMax);
    sp = Math.sqrt(m.vx * m.vx + m.vy * m.vy);
    var ft = m.state === 'sleep' ? 0
      : clamp(c.soraFlapIdle + c.soraFlapAccel * Math.min(1, am / c.soraAccelMax) + c.soraFlapSpeed * sp / c.soraMaxSpeed, 0, 1);
    m.flap += (ft - m.flap) * (1 - Math.exp(-c.soraFlapResp * dt));
    // wingbeat phase: 3 Hz hovering … 7 Hz on a long trip. Asleep (landed, wings folded) the beat stops.
    var hz = c.wingHzIdle + c.wingHzBoost * m.flap;
    if (m.state === 'sleep') hz *= Math.max(0, 1 - m.stateT / 1.2);
    m.wingPh = (m.wingPh + TAU * hz * dt) % (TAU * 1000);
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
      // judge the open pair once both flips are done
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

    this._stepFlyers(dt);
    this._stepSora(dt);
    this._stepShield(dt);
    this._stepPuffle(dt);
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

  /** Snapshot of scalars + live references to cards / sora / puffle / flyers / stats (read-only!). */
  World.prototype.getState = function () {
    return {
      t: this.t, phase: this.phase, phaseT: this.phaseT, peekT: this.peekT,
      level: this.level, season: this.season, loop: this.loop,
      timeLeft: this.timeLeft, timeLimit: this.timeLimit,
      score: this.score, streak: this.streak,
      eggs: this.eggs, shield: this.shield, shield01: this.shield01, shieldT: this.shieldT,
      shieldScale: this.shieldScale, shieldWob: this.shieldWob,
      pairs: this.pairs, pairsLeft: this.pairsLeft, cols: this.cols, rows: this.rows,
      cursor: this.cursor, cursorOn: this.cursorOn, difficulty: this.difficulty, alpha: this.alpha,
      cards: this.cards, sora: this.sora, puffle: this.puffle, flyers: this.flyers, stats: this.stats,
      layout: this.layout
    };
  };

  SSN.CONFIG = CONFIG;
  SSN.DIFFICULTY = DIFFICULTY;
  SSN.EGGS = EGGS;
  SSN.LEVELS = LEVELS;
  SSN.World = World;
  SSN._dealOffset = dealOffset;     // exposed for tests / docs
})(window.SSN = window.SSN || {});
