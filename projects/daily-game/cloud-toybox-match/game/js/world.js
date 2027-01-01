/* Nimbi's Toybox Tunes — NTT.CONFIG, NTT.DIFFICULTY, NTT.EGGS, NTT.LEVELS, NTT.ZONES, NTT.World
 * Headless, deterministic simulation (no DOM). Contract: docs/DESIGN.md §5. Motion: docs/MECHANICS.md.
 *
 * ============================== CONVENTIONS ==============================
 *  Units: logical px on the 960×540 stage, seconds, radians. y grows DOWN.
 *  update(dt) accepts any dt and runs fixed sub-steps of CONFIG.step (1/120 s) with an accumulator.
 *  After update, w.alpha = leftover/step in [0,1): draw  prev + (cur − prev) · alpha  for mango, flyers and
 *  the falling cards (prevX/prevY/prevRot/prevSquash, card prevDealY/prevDealRot are saved at the START of
 *  every sub-step). The result depends only on the seed and on the sub-step at which taps arrive.
 *
 *  Internal names are kept from the fork (DESIGN §0): mango = Nimbi the cloud, lulu = Tinka the music box,
 *  apples / flyers = notes, season = zone index, EGGS = note kinds.
 *
 *  Zones + gravity (the twist): w.grav = NTT.ZONES[season].grav multiplies every gravity that matters:
 *    Nimbi's hops (hopG·grav), the flying notes (flyG·grav) and the falling deal (dealG·grav).
 *
 *  Cards: x, y = TOP-LEFT of the card rect in its final place, w × h its size (like BOARD).
 *    cx, cy = centre.  Draw at (x + dealX + wiggleX, y + dealY − lift), rotated by dealRot + wiggleRot
 *    about the centre. dealX is always 0 (kept for compatibility); dealY ≤ 0 is the falling offset
 *    (−dealDrop … 0, above the slot), dealRot the small tilt while falling (settles to exactly 0).
 *    flip 0 = back … 1 = face (already eased); squash = |cos(π·flip)|; back when flip < 0.5.
 *    lift px, 0 … CONFIG.flipLift, peaks mid-flip.  wiggleX px / wiggleRot rad (wrong-pair shake).
 *    pop 0..1 = popT / popTime (matched glow → pop-away).  glimpse = 0 always (the fork's firefly glimpse
 *    is gone; the field stays so an old renderer path never reads undefined).
 *  Nimbi: body centre (x, y). Renderer: translate(x, y) → scale(dir, 1) → rotate(rot) →
 *    scale(1 + squash, 1 − squash) about the bottom. rot is in Nimbi's own facing frame (negative = nose up).
 *    Sprite: state 'hop' → nimbi_hop, 'sit' → nimbi_sit, 'happy'/'oops'/'sleep' → the matching sprite.
 *    m.hop !== null means airborne.
 *  Tinka: squash (−0.12…0.12): scaleX 1 + squash, scaleY 1 − squash about the bottom-centre.
 * ========================================================================
 */
(function (NTT) {
  'use strict';

  var CONFIG = {
    // ---- stage / timing
    width: 960, height: 540,          // px, logical stage (DESIGN §2)
    step: 1 / 120,                    // s, fixed sub-step: stable springs, frame-rate independent
    maxSteps: 240,                    // sub-steps per update() call at most (2 s): a long tab-out never freezes the page

    // ---- geometry (DESIGN §2)
    FLOOR_Y: 478,                     // px, top of the floor strip (toy train track)
    BOARD: { x: 180, y: 76, w: 720, h: 392 },   // px, card area
    LULU: { x: 92, y: 478 },          // px, Tinka's bottom-centre (stands on the floor)
    BASKET: { x: 92, y: 372 },        // px, Tinka's open lid mouth: where the notes land
    HOME: { x: 120, y: 222 },         // px, Nimbi's body centre on the toy drum left of the board
    cardGap: 12,                      // px between cards
    cardMaxH: 124,                    // px, so the 4×3 board does not look bloated
    cardAspect: 0.86,                 // w/h for big cards: a slightly tall tile, like a real card
    cardAspectSmall: 1.0,             // w/h when cards are shorter than cardSmallH: square = the biggest finger target
    cardSmallH: 100,                  // px
    cardAspectMin: 0.8, cardAspectMax: 1.0,   // w/h bounds (DESIGN)
    tapPad: 6,                        // px, hit-test grows each card by this (half the gap): forgiving for small fingers

    // ---- deal: the cards FALL onto the board under the zone's gravity and bounce to rest
    dealG: 3000,                      // px/s², × grav. Same cartoon gravity as Nimbi: a ~490 px drop takes 0.49 s (1×) … 0.66 s (moon)
    dealV0: 250,                      // px/s, initial downward speed (dropped, not placed): keeps the moon deal ≤ 1.5 s
    dealAbove: 24,                    // px, a card's bottom edge starts this far above the top of the screen
    dealRest: 0.28,                   // restitution: bounce 1 ≈ 40 px high, bounce 2 ≈ 3 px, then it rests
    dealBounces: 2,                   // visible bounces at most; the next impact settles the card (finite settle)
    dealColStagger: 0.04,             // s between columns (left column first)
    dealRowStagger: 0.04,             // s between rows (BOTTOM row first: the pile builds up, no card falls onto a resting one)
    dealTilt: [0.04, 0.1],            // rad, |tilt| while falling (random sign)
    dealRotK: 500,                    // 1/s², tilt spring after the first impact → ω ≈ 22 rad/s
    dealRotZeta: 0.55,                // well damped: one small rock, then still
    dealRotEps: 0.002,                // rad, tilt below this (and y at rest) = settled → snaps to exactly 0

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
    chordBonus: 5,                    // points, extra for a match made while an earlier match's note is still flying
    chordTime: 0.5,                   // s, extra clock for a chord (on top of matchBonus)
    clearPerSecond: 5,                // points per whole second left on clear (× accuracy, the tidy bonus)
    perfectBonus: 50,                 // points, a zone without a costly miss
    clearTime: 2.4,                   // s, celebration before the next zone
    hurryAt: 10,                      // s left → 'hurry' (once per level)
    tickFrom: 5,                      // s left → 'tick' every whole second
    loopMul: 0.88, loopMin: 0.6,      // timeLimit × max(loopMin, loopMul^loop) (DIFFICULTY may override)

    // ---- Nimbi (cloud sprite): true ballistic bounces, gravity hopG·grav
    hopG: 3000,                       // px/s² at grav 1: 0.3–0.6 s hops 35–110 px high, readable for kids
    hopBase: 0.26,                    // s, hop time before the distance term (at grav 1)
    hopPerPx: 1500,                   // px/s, T grows by dist/hopPerPx → 100 px ≈ 0.33 s, 500 px ≈ 0.59 s
    hopMin: 0.3, hopMax: 0.6,         // s, clamp of the distance-based hop time (at grav 1)
    hopTimeExp: 0.6,                  // T × grav^−0.6: apex height ∝ g·T² ∝ grav^−0.2 → floaty = slower AND a bit higher,
                                      //   heavy = quicker AND lower (0.5 would keep the height; > 0.5 makes it visible)
    hopTMax: 0.85,                    // s, absolute cap of the distance-based hop time in any gravity (moon hops stay snappy)
    hopRiseMin: 18,                   // px, apex at least this far above the HIGHER end: always a real arc, never a drop
    hopApexMinY: 96,                  // px, apex never rises into the HUD band (the hop gets lower and shorter instead)
    hopTilt: 0.6,                     // rad of body tilt per rad of flight-path angle
    hopTiltSoft: 220,                 // px/s added to |vx| in the flight-path angle: a hop straight up barely tilts
    hopRotMax: 0.5,                   // rad, |rot| clamp
    hopRotAir: 14,                    // 1/s, tilt follows the flight path (smoothed: no snap at take-off)
    hopRotResp: 10,                   // 1/s, tilt eases back to 0 once on the ground
    hopSideFrac: 0.30,                // × card width: sits beside the note centre, on the side he came from
    hopSitDY: -10,                    // px from the card's bottom edge: sits on the bottom edge
    squashK: 200,                     // 1/s², body squash spring → ω ≈ 14.1 rad/s (≈ 2.3 Hz): softer and slower than the frog (320)
    squashZeta: 0.38,                 // a bit more damped than the frog (0.3): a pillowy ≈ 1½ wobbles
    takeoffKick: 2.6,                 // 1/s, squash velocity at take-off (negative = stretch) → peak ≈ −0.13
    landGain: 0.0055,                 // (1/s) per (px/s) of landing speed → 700 px/s landing ≈ 0.19 squash (frog: 0.13)
    squashMax: 0.32,                  // |squash| clamp (frog 0.25): a cloud squishes more
    homeIdle: 3.0,                    // s without a tap → hop back HOME
    happyH: 30,                       // px, height of the joy hop in place (match) at grav 1 (× grav^−0.2)
    happyTime: 0.9,                   // s, happy face
    oopsH: 16,                        // px, height of the startled hop (costly miss) at grav 1 (× grav^−0.2)
    oopsTime: 0.8,                    // s, oops face
    clearHopEvery: 0.8,               // s, joy hops in a row during the level-clear celebration
    moodQueue: 0.8,                   // s, a happy/oops that arrives mid-hop waits for the landing this long at most

    // ---- flyers (matched notes → Tinka), gravity flyG·grav
    flyApexMinY: 96,                  // px, the arc never rises into the HUD band
    flyApexRise: 70,                  // px at grav 1, apex this far above the higher of start / basket (× grav^−0.5: higher when floaty)
    flyG: 1100,                       // px/s², soft "floaty" gravity at grav 1 → flights of ≈ 0.6–0.9 s
    flyStagger: 0.12,                 // s, the twin note leaves a moment later
    flySpin: [1.6, 3.0],              // rad/s, real spin (sign = direction of travel) → ≈ ¼–½ turn per flight
    flyWobAmp: [0.08, 0.15],          // rad, wobble on top of the spin
    flyWobHz: [2.2, 3.0],             // Hz, wobble frequency
    flyWobDecay: 0.45,                // fraction of the wobble lost by landing (linear in t/T)

    // ---- Tinka (music box)
    luluEatTime: 0.45,                // s, lid wide open after a note lands
    luluSquashK: 260,                 // 1/s², body jiggle spring → ω ≈ 16 rad/s (≈ 2.6 Hz)
    luluSquashZeta: 0.22,             // lightly damped: a soft wobble (≈ 3 visible jiggles)
    luluSquashKick: 1.2,              // 1/s, squash velocity per landing note → peak ≈ 0.07
    luluSquashMax: 0.12               // |squash| clamp
  };

  /* Difficulty presets. time[] per zone (shelf, blocks, plush, treasure), seconds.
   * Rationale and sim results: docs/MECHANICS.md §7 (a 4-year-old ≈ 2–2.5 s per tap, ≈ 2.2 attempts per pair).
   * matchBonus s added per match; missTime s lost on a costly miss; missDelay s a wrong pair stays up;
   * missLock s a wrong pair can't be skipped by mashing; peek s (+ per pair over 6).
   * Easy clocks are longer than the fork's (145/220/295/370, +6 s): the fork's night fireflies gave a struggling child
   * free glimpses; without them that child cleared the first zone only 40 % of the time (sim), now ≈ 82 %.
   * The deal (falling cards) does not run the clock; chords need ≈ 0.6 s per tap, so they don't change kids' balance. */
  var DIFFICULTY = {
    easy:   { time: [240, 320, 400, 480], matchBonus: 8,   missDelay: 1.0, missTime: 0.5, peek: 2.5, peekPerPair: 0.25, missLock: 1.0,  loopMul: 0.9,  loopMin: 0.75, clearPerSecond: 1 },
    normal: { time: [65, 90, 125, 155],   matchBonus: 1.5, missDelay: 0.8, missTime: 2,   peek: 1.8, peekPerPair: 0.15, missLock: 0.6,  loopMul: 0.85, loopMin: 0.7,  clearPerSecond: 3 },
    hard:   { time: [26, 34, 44, 54],     matchBonus: 1,   missDelay: 0.6, missTime: 3,   peek: 1.2, peekPerPair: 0.10, missLock: 0.45, loopMul: 0.85, loopMin: 0.6,  clearPerSecond: 5 }
  };

  // note kinds (internal name EGGS kept from the fork; DESIGN §4)
  var EGGS = ['heart', 'drop', 'square', 'star', 'diamond', 'hexagon', 'round', 'triangle', 'moon', 'clover', 'octagon', 'bolt'];
  var LEVELS = [{ cols: 4, rows: 3 }, { cols: 4, rows: 4 }, { cols: 5, rows: 4 }, { cols: 6, rows: 4 }];
  var ZONES = [
    { key: 'shelf', name: 'Top Shelf', grav: 1.0, label: 'normal' },
    { key: 'blocks', name: 'Block Bin', grav: 0.7, label: 'floaty' },
    { key: 'plush', name: 'Plushie Pile', grav: 1.3, label: 'heavy' },
    { key: 'treasure', name: 'Treasure Bottom', grav: 0.5, label: 'moon' }
  ];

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

  /* Ballistic hop from (fx,fy) to (tx,ty) under gravity hopG·grav. Returns { T, vx, vy0, apexY, g }.
   * T from distance: clamp(hopBase + dist/hopPerPx, hopMin, hopMax) × grav^−hopTimeExp, capped at hopTMax.
   * Then the apex is checked: it must be ≥ riseMin above the higher end and not above apexMinY (HUD). If not,
   * the apex is fixed and T derived from it:  T = (√(2g·(fy − Ya)) + √(2g·(ty − Ya))) / g.
   * Always vx = dx/T, vy0 = dy/T − ½gT (lands exactly at T).
   * If the start is already above hopApexMinY + riseMin (a mid-air retarget), the apex is the start itself.
 * rise (optional) forces the apex at min(fy,ty) − rise (hops in place). */
  function hopArc(c, fx, fy, tx, ty, rise, grav) {
    grav = grav > 0 ? grav : 1;
    var g = c.hopG * grav, dx = tx - fx, dy = ty - fy, dist = Math.sqrt(dx * dx + dy * dy);
    var hi = Math.min(fy, ty), T, Ya;
    if (rise) Ya = hi - rise;
    else {
      var f = Math.pow(grav, -c.hopTimeExp);
      var T0 = Math.min(c.hopTMax, clamp(c.hopBase + dist / c.hopPerPx, c.hopMin, c.hopMax) * f);
      var v0 = dy / T0 - 0.5 * g * T0, ta = -v0 / g;
      var Ya0 = (ta > 0 && ta < T0) ? fy - v0 * v0 / (2 * g) : Infinity;   // Infinity: no apex inside the hop
      Ya = Math.max(Ya0, c.hopApexMinY);
      Ya = Math.min(Ya, hi - c.hopRiseMin / Math.sqrt(grav));   // min rise ∝ 1/√grav: floaty hops visibly higher (QA)
      // a retarget from high up in the air (above hopApexMinY + riseMin): the min rise would lift the apex into the
      // HUD (and chained fast taps would climb further) → no extra rise, he floats on from where he is (apex = start)
      Ya = Math.max(Ya, Math.min(c.hopApexMinY, hi));
      if (Ya === Ya0) T = T0;
    }
    if (T === undefined) T = (Math.sqrt(2 * g * (fy - Ya)) + Math.sqrt(2 * g * (ty - Ya))) / g;
    var vy0 = dy / T - 0.5 * g * T;
    return { T: T, vx: dx / T, vy0: vy0, apexY: vy0 < 0 ? fy - vy0 * vy0 / (2 * g) : fy, g: g };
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
    this.rng = NTT.RNG(this.seed);
    this.fx = this.rng.fork('fx');             // spin, deal tilt etc.: never shifts the decks
    this.t = 0;
    this._acc = 0;
    this.alpha = 0;
    this._events = [];
    this.score = 0;
    this.streak = 0;
    this.chordStreak = 0;
    this.apples = 0;                           // notes in Tinka this game (2 per match)
    this.cursor = 0;
    this.cursorOn = false;
    this.stats = { flips: 0, matches: 0, misses: 0, brokenMisses: 0, chords: 0, hops: 0,
      levelsCleared: 0, perfectLevels: 0, bestStreak: 0, timeBonus: 0, timeLost: 0 };
    this.mango = { x: c.HOME.x, y: c.HOME.y, prevX: c.HOME.x, prevY: c.HOME.y, vx: 0, vy: 0, rot: 0, prevRot: 0,
      squash: 0, prevSquash: 0, squashV: 0, dir: 1, state: 'sit', stateT: 0, hop: null,
      _queue: null, _queueT: 0, _sleep: false };
    this.lulu = { state: 'idle', stateT: 0, eaten: 0, squash: 0, prevSquash: 0, squashV: 0 };
    this._luluBase = 'idle';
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
    var Z = ZONES[this.season];
    this.zone = Z.key;
    this.grav = Z.grav;
    this.gravLabel = Z.label;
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
    this.chordStreak = 0;
    this._lastTapT = -1e9;
    this.cursor = Math.min(this.cursor, L.cols * L.rows - 1);
    if (this.cursor < 0) this.cursor = 0;

    // deck: `pairs` distinct kinds, two of each, shuffled
    var kinds = this.rng.shuffle(EGGS.slice()).slice(0, this.pairs);
    if (this.customEgg) kinds[kinds.length - 1] = 'custom';
    var deck = this.rng.shuffle(kinds.concat(kinds));

    var lay = this.layout = this.layoutFor(L.cols, L.rows);
    this.cards = [];
    for (var i = 0; i < deck.length; i++) {
      var col = i % L.cols, row = Math.floor(i / L.cols);
      var x = lay.x0 + col * (lay.cardW + lay.gap), y = lay.y0 + row * (lay.cardH + lay.gap);
      var drop = y + lay.cardH + c.dealAbove;                                   // bottom edge starts above the screen
      var tilt = this.fx.range(c.dealTilt[0], c.dealTilt[1]) * this.fx.sign();
      this.cards.push({
        id: i, kind: deck[i], col: col, row: row, x: x, y: y, w: lay.cardW, h: lay.cardH,
        cx: x + lay.cardW / 2, cy: y + lay.cardH / 2,
        state: 'down', flip: 0, seen: false, wiggleT: 0, popT: 0,
        // deal (falling): dealT = s until it is dropped; dealY px offset (≤ 0); dealRot rad
        dealT: col * c.dealColStagger + (L.rows - 1 - row) * c.dealRowStagger,
        dealX: 0, prevDealX: 0, dealY: -drop, prevDealY: -drop, dealRot: tilt, prevDealRot: tilt,
        dealV: 0, dealDrop: drop, dealHits: 0, dealState: 'wait', _rotV: 0,
        lift: 0, wiggleX: 0, wiggleRot: 0, pop: 0, glimpse: 0,
        _fl: 0, _ft: 0, _wasSeen: false
      });
    }
    var m = this.mango;
    m._sleep = false; m._queue = null;
    if (m.state === 'sleep') { m.state = 'sit'; m.stateT = 0; }
    this._luluBase = 'idle'; this.lulu.state = 'idle'; this.lulu.stateT = 0;
    this._emit({ type: 'deal', level: level, season: this.season });
    this._emit({ type: 'gravity', g: this.grav, label: this.gravLabel, zone: this.zone, season: this.season });
  };

  /** gotoLevel(i) — jump to a level (debug / level select). Score and stats are kept. */
  World.prototype.gotoLevel = function (i) { this._loadLevel(Math.max(0, i | 0)); };

  /** setTimeLeft(s) — testing helper: set the clock (clamped 0..timeLimit). A 2nd argument is ignored (was the sky). */
  World.prototype.setTimeLeft = function (s) {
    this.timeLeft = clamp(+s || 0, 0, this.timeLimit);
    this._hurry = this.timeLeft <= this.cfg.hurryAt;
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
    this._emit({ type: 'flip', id: k.id, x: k.cx, y: k.cy });
    // Nimbi bounces onto the card's bottom edge, on the side he comes from (never over the note centre)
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

  /** notesInAir() — notes of earlier matches still flying (or about to leave the card). */
  World.prototype.notesInAir = function () { return this.flyers.length + this._pendingFly.length; };

  World.prototype._judge = function () {
    var c = this.cfg, d = this.diff, a = this.cards[this._open[0]], b = this.cards[this._open[1]];
    this._open = [];
    var ids = [a.id, b.id];
    if (a.kind === b.kind) {
      a.state = b.state = 'matched'; a.popT = b.popT = 0;
      this.stats.matches++;
      this._setStreak(this.streak + 1);
      // chord: an earlier match's note is still in the air (this match's notes are not launched yet)
      var chord = this.notesInAir() > 0;
      if (chord) { this.chordStreak++; this.stats.chords++; } else this.chordStreak = 0;
      var pts = c.pointsPerMatch + (chord ? c.chordBonus : 0);
      this.score += pts;
      this.pairsLeft--;
      this.apples += 2;
      var mx = (a.cx + b.cx) / 2, my = (a.cy + b.cy) / 2;
      this._emit({ type: 'match', ids: ids, kind: a.kind, x: mx, y: my, score: pts,
        apples: this.apples, chord: chord, total: this.score });
      if (chord) this._emit({ type: 'chord', x: mx, y: my, n: this.chordStreak });
      var t0 = this.timeLeft;
      this.timeLeft = Math.min(this.timeLimit, this.timeLeft + d.matchBonus + (chord ? c.chordTime : 0));
      var bonus = this.timeLeft - t0;              // only the seconds really gained (the clock is capped)
      this.stats.timeBonus += bonus;
      if (bonus > 0.05) this._emit({ type: 'timeBonus', s: bonus });
      this._launch(a, 0); this._launch(b, c.flyStagger);
      this._mood('happy');
      if (this.pairsLeft <= 0) this._clear();
    } else {
      var costly = a._wasSeen || b._wasSeen;      // one of them had been seen before (by a flip; the peek does not count)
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
    var cps = this.diff.clearPerSecond != null ? this.diff.clearPerSecond : c.clearPerSecond;   // per difficulty (playtest)
    var tb = Math.round(cps * Math.ceil(Math.max(0, this.timeLeft)) * acc);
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

  /* ------------------------------ flyers ------------------------------ */
  World.prototype._launch = function (card, delay) {
    this._pendingFly.push({ kind: card.kind, x: card.cx, y: card.cy, size: Math.min(card.w, card.h) * 0.74, delay: delay });
  };

  World.prototype._spawnFlyer = function (p) {
    var c = this.cfg, H = c.BASKET, grav = this.grav;
    var dx = H.x - p.x, dy = H.y - p.y;
    // pick the apex first (never up into the HUD band: apex ≥ flyApexMinY), then derive the throw
    var g = c.flyG * grav;
    var apexY = Math.max(c.flyApexMinY, Math.min(p.y, H.y) - c.flyApexRise / Math.sqrt(grav));
    if (apexY > p.y - 12) apexY = p.y - 12;                     // always rise a little first
    var vy = -Math.sqrt(2 * g * (p.y - apexY));
    var T = (-vy + Math.sqrt(vy * vy + 2 * g * dy)) / g;
    var vx = dx / T;
    var spin = this.fx.range(c.flySpin[0], c.flySpin[1]) * (dx < 0 ? -1 : 1);   // tumbles the way it travels
    var wobA = this.fx.range(c.flyWobAmp[0], c.flyWobAmp[1]) * this.fx.sign();
    var wobW = TAU * this.fx.range(c.flyWobHz[0], c.flyWobHz[1]);
    this.flyers.push({ id: this._flyerId++, kind: p.kind, x: p.x, y: p.y, prevX: p.x, prevY: p.y, vx: vx, vy: vy,
      rot: 0, prevRot: 0, t: 0, T: T, size: p.size || 56, spin: spin,
      x0: p.x, y0: p.y, vx0: vx, vy0: vy, g: g, apexY: apexY, wobA: wobA, wobW: wobW });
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
        this.lulu.squashV += c.luluSquashKick;              // Tinka bobs under the note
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

  /* ------------------------------ Tinka ------------------------------ */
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

  /* ------------------------------ Nimbi ------------------------------ */
  /* Start a ballistic hop from where Nimbi is now (also mid-air: a new arc from the current point).
   * kind: 'hop' (travel; state 'hop'), 'happy' / 'oops' (in place; that state). rise forces the apex height.
   * The hop keeps the gravity it started with (m.hop.g), so a zone change mid-air can't bend the arc. */
  World.prototype._hopTo = function (tx, ty, kind, rise) {
    var c = this.cfg, m = this.mango;
    var arc = hopArc(c, m.x, m.y, tx, ty, rise, this.grav);
    var dx = tx - m.x;
    if (Math.abs(dx) > 4) m.dir = dx < 0 ? -1 : 1;
    m.vx = arc.vx; m.vy = arc.vy0;
    m.hop = { fx: m.x, fy: m.y, tx: tx, ty: ty, T: arc.T, t: 0, vy0: arc.vy0, apexY: arc.apexY, g: arc.g, kind: kind };
    m.state = kind; m.stateT = 0;
    m.squashV -= c.takeoffKick;                    // stretch on take-off
    this.stats.hops++;
    this._emit({ type: 'hop', x: m.x, y: m.y, tx: tx, ty: ty });
  };

  /* happy / oops: right now if Nimbi is sitting, else when he lands (if within moodQueue s). */
  World.prototype._mood = function (s) {
    var m = this.mango;
    if (m._sleep) return;
    if (m.hop) { m._queue = s; m._queueT = this.t; return; }
    this._doMood(s);
  };
  World.prototype._doMood = function (s) {
    var c = this.cfg, m = this.mango;
    var h = (s === 'happy' ? c.happyH : c.oopsH) * Math.pow(this.grav, 1 - 2 * c.hopTimeExp);   // floaty → a bit higher
    this._hopTo(m.x, m.y, s, h);
  };

  World.prototype._stepMango = function (dt) {
    var c = this.cfg, m = this.mango;
    m.prevX = m.x; m.prevY = m.y; m.prevRot = m.rot; m.prevSquash = m.squash;
    m.stateT += dt;
    var h = m.hop;
    if (h) {
      var g = h.g;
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

  /* ------------------------------ cards ------------------------------ */
  /* Falling deal of one card (one sub-step). Free fall under g = dealG·grav (velocity Verlet: exact parabola).
   * Impact when dealY reaches 0: the speed at the moment of contact is v = √(v_prev² + 2g·(0 − y_prev)) (exact,
   * independent of the step), the card is put on the slot and bounces back at dealRest·v. Impact 1 → event
   * cardLand, the tilt spring starts; after dealBounces bounces the next impact settles it (y = 0, v = 0). */
  World.prototype._stepDeal = function (k, dt) {
    var c = this.cfg;
    if (k.dealState === 'done') return;
    if (k.dealState === 'wait') {
      k.dealT -= dt;
      if (k.dealT > 0) return;
      k.dealT = 0; k.dealState = 'fall'; k.dealV = c.dealV0;
    }
    var g = c.dealG * this.grav;
    if (k.dealState === 'fall') {
      var y0 = k.dealY, v0 = k.dealV;
      k.dealY = y0 + v0 * dt + 0.5 * g * dt * dt;
      k.dealV = v0 + g * dt;
      if (k.dealY >= 0) {
        var vImp = Math.sqrt(Math.max(0, v0 * v0 + 2 * g * (0 - y0)));   // speed at contact (exact)
        k.dealY = 0;
        k.dealHits++;
        if (k.dealHits === 1) this._emit({ type: 'cardLand', id: k.id, x: k.cx, y: k.y + k.h, v: vImp });
        if (k.dealHits > c.dealBounces) { k.dealV = 0; k.dealState = 'rest'; }
        else k.dealV = -c.dealRest * vImp;
      }
    }
    // tilt: held while falling, a damped spring to 0 from the first impact on
    if (k.dealHits > 0) {
      var K = c.dealRotK, cd = 2 * c.dealRotZeta * Math.sqrt(K);
      k._rotV += (-K * k.dealRot - cd * k._rotV) * dt;
      k.dealRot += k._rotV * dt;
    }
    if (k.dealState === 'rest' && Math.abs(k.dealRot) < c.dealRotEps) {
      k.dealRot = 0; k._rotV = 0; k.dealState = 'done';
    }
  };

  World.prototype._stepCards = function (dt) {
    var c = this.cfg, rate = dt / c.flipTime;
    for (var i = 0; i < this.cards.length; i++) {
      var k = this.cards[i];
      k.prevDealY = k.dealY; k.prevDealRot = k.dealRot;   // renderer interpolates the fall with w.alpha
      k.prevFlip = k.flip; k.prevLift = k.lift;          // … and the flip
      this._stepDeal(k, dt);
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

  World.prototype._dealDone = function () {
    for (var i = 0; i < this.cards.length; i++) if (this.cards[i].dealState !== 'done') return false;
    return true;
  };

  /* ------------------------------ step ------------------------------ */
  World.prototype._step = function (dt) {
    var c = this.cfg, i;
    this.t += dt;
    this.phaseT += dt;
    this._stepCards(dt);

    if (this.phase === 'deal') {
      if (this._dealDone()) {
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

  /** Snapshot of scalars + live references to cards / mango / lulu / stats (read-only!).
   *  flyers = how many notes are flying (the list itself is w.flyers). */
  World.prototype.getState = function () {
    return {
      t: this.t, phase: this.phase, phaseT: this.phaseT, peekT: this.peekT,
      level: this.level, season: this.season, loop: this.loop,
      zone: this.zone, grav: this.grav, gravLabel: this.gravLabel,
      timeLeft: this.timeLeft, timeLimit: this.timeLimit,
      score: this.score, streak: this.streak, chordStreak: this.chordStreak, apples: this.apples,
      flyers: this.flyers.length,
      pairs: this.pairs, pairsLeft: this.pairsLeft, cols: this.cols, rows: this.rows,
      cursor: this.cursor, cursorOn: this.cursorOn, difficulty: this.difficulty, alpha: this.alpha,
      cards: this.cards, mango: this.mango, lulu: this.lulu, stats: this.stats,
      layout: this.layout
    };
  };

  NTT.CONFIG = CONFIG;
  NTT.DIFFICULTY = DIFFICULTY;
  NTT.EGGS = EGGS;
  NTT.LEVELS = LEVELS;
  NTT.ZONES = ZONES;
  NTT.World = World;
  NTT._hopArc = hopArc;             // exposed for tests / docs
})(window.NTT = window.NTT || {});
