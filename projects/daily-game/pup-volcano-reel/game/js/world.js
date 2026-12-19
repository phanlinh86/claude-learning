/* Gizmo's Apple Splash — PR.World (headless, deterministic) + PR.CONFIG
 *
 * Contract: docs/DESIGN.md §5.1. Motion model and tuning notes: docs/MECHANICS.md.
 * Units: px (logical, y down) and seconds. Everything is driven by fixed sub-steps of
 * CONFIG.step so the same seed + the same press/release calls give the same game.
 * Internal ids kept from the scaffold: flake = apple, gummy = Snippy crab, taffy = Gizmo, fish = decoration.
 *
 *   var w = new PR.World();
 *   w.reset({ seed: 7, difficulty: 'normal', width: 960, height: 540, level: 0 });
 *   w.press(); w.update(1/60); w.release(); ...
 *   var ev = w.drainEvents();   // [{type:'hook', item}, {type:'catch', ...}, {type:'tossLand', ...}, {type:'gravityShift', from, to}, ...]
 *   // render: lerp prevX/prevY -> x/y with w.alpha (hook, items, tosses) and taffy.prevHop -> taffy.hop
 *
 * The gentle current: world.current.value (−1..1, + = flowing right) is a smooth, deterministic
 * sway per floor: dir · (0.35 + 0.25·sin(2π t / period)). It bends the line (hook.sway, a damped
 * spring, more the deeper the claw is) and nudges the swimmers along. world.wind is the same object.
 *
 * The twist: gravity per floor. world.gravity.value (×, 1 = normal) is CONFIG.gravityZone[zone]; on a
 * floor change it eases (smoothstep, CONFIG.gravityBlend s) to the new value. It scales the claw's
 * weight and buoyancy (terminal speeds ∝ g^k with a constant quadratic drag → k = ½), the bob of every
 * floater (period ∝ 1/√g, amplitude ∝ 1/g), escaping apples (rise ∝ g), snipped crabs (sink ∝ √g),
 * Gizmo's happy hop and the ballistic apple toss into the basket (world.tosses).
 */
(function (PR) {
  'use strict';
  var M = Math;   // cached: one global lookup instead of one per call (matters in node vm tests)

  var CONFIG = {
    step: 1 / 120,          // s     fixed sub-step; small enough that a 300 px/s hook moves 2.5 px per step (no tunnelling)
    maxFrame: 0.25,         // s     longest frame we simulate (tab was hidden → don't fast-forward minutes)

    // ---- layout (DESIGN §2) ----
    surfaceY: 150,          // px    top of the balcony (Gizmo's rest line)
    waterTop: 190,          // px    edge of the apple pool just under the balcony
    floorPad: 34,           // px    FLOOR_Y = H - floorPad (pool-bed line)
    hookTopPad: 14,         // px    minHookY = waterTop + 14: the claw rests just under the hatch
    hookBottomPad: 22,      // px    maxHookY = floorY - 22: the claw never touches the pool bed
    bandSplits: [0.36, 0.68], // frac of minHookY..maxHookY: shallow | middle | deep
    screenPad: 60,          // px    the swayed hook always stays inside [60, W − 60]
    portraitItems: 1.15,    // ×     portrait (tall phone): apples and crabs are drawn and hit 15% bigger

    // ---- hook motion ----
    hookR: 11,              // px    hit radius of the claw (around its hit centre = hook.x, hook.y)
    airGravity: 980,        // px/s² (× g) free fall when the claw dangles in the hatch (after a catch / new line)
    sinkAccel: 900,         // px/s² weight − buoyancy while held, at g = 1 (× g): reaches terminal speed in ≈0.35 s
    riseAccel: 520,         // px/s² buoyancy while released, at g = 1 (× g): weaker than the weight, so floating up is calmer
    // terminal speeds live in CONFIG.difficulty (sinkTerm / riseTerm); quadratic drag k = accel / vTerm²
    limitBounce: 0.25,      // —     restitution at the top/bottom limit: a small "thunk" instead of a hard stop
    limitRest: 18,          // px/s  below this the bounce is killed (no endless micro-jitter)
    tiltMax: 0.42,          // rad   claw leans this much at terminal speed (swings like it has inertia)
    tiltRate: 7,            // 1/s   exponential easing rate of tilt toward its target
    swayTilt: 0.004,        // rad per px/s  the claw also leans with its sideways speed (line dragged through water)
    hangTime: 0.35,         // s     after a catch the empty claw hangs in the hatch before dropping back in
    hangAbove: 22,          // px    the claw hangs this far above waterTop (just inside the hatch)
    dropSafe: 0.35,         // s     crabs can't snap the claw while it falls back in (no control) and this long after
    newLineAbove: 30,       // px    a fresh line after a snap starts this far above waterTop and drops in

    // ---- gentle current (DESIGN §5.1) ----
    currentBase: 0.35,      // —     |value| around which the current sways (never zero: the line always leans a bit)
    currentAmp: 0.25,       // —     ± sway of |value| → |value| in 0.10..0.60
    currentPeriod: [12, 10, 13, 9],   // s  per floor: cellar slow, lobby, library slowest-ish, rooftop quickest
    currentDir: [1, -1, 1, -1],       // —  flow direction alternates per floor (+ = to the right)
    currentZoneMul: [1.0, 1.0, 0.85, 1.3], // × drift & push per floor: quiet library, a livelier current on the rooftop
    currentBlend: 4.0,      // s     on a new floor the old current blends into the new one (smoothstep): never jumps
    swayOmega: 3.2,         // rad/s natural frequency of the line's sideways spring (≈ 2 s period: heavy, watery)
    swayZeta: 0.72,         // —     damping ratio: lags and overshoots ≈ 4% (a real line in a current), no ringing
    reelSway: 0.5,          // ×     sway target while reeling (the line is taut)

    // ---- gravity per floor (the twist, DESIGN §5.1) ----
    gravityZone: [1.0, 0.7, 1.3, 0.5], // ×  Lagoon Dock normal, Banana Loft floaty, Hot-Spring Terrace heavy, Starry Lookout moon-floaty
    gravityBlend: 2.5,      // s     on a new floor gravity eases (smoothstep) from the old value: the gauge needle swings, nothing jumps
    clawGravityK: 0.5,      // —     claw terminal speeds ∝ g^k. Quadratic drag with a constant coefficient gives v_t = √(m·g/c) → k = ½ (real physics);
                            //       the sims show ½ keeps every floor in 45–90 s (see MECHANICS.md)
    bounceMin: 0.15,        // —     limit restitution = limitBounce / √g, clamped: floaty floors bounce a little softer-longer…
    bounceMax: 0.36,        // —     …the heavy floor lands with a short "thunk"
    bobAmpMax: 2.2,         // ×     floater bob amplitude ∝ 1/g, capped (0.5× → 2×; never more than 2.2× the base)
    bobAmpMin: 0.6,         // ×     …and never less than 0.6× (a very heavy floor still shows a bob)
    escapeRise: 90,         // px/s² buoyancy of an escaping apple at g = 1 (× g); with linear drag 0.5/s → rises ≈ 180·g px/s
    snipSink: 260,          // px/s² a popped crab is heavier than water: sinks with 260·g px/s² …
    snipTerm: 120,          // px/s  …against quadratic drag: terminal speed 120·√g (same physics as the claw)
    snipSpin: [2.5, 4.5],   // rad/s tumble spin (random sign), slowed by drag
    snipSpinDrag: 0.6,      // 1/s
    snipWalk: 130,          // px/s  after landing on the pool bed it scuttles off sideways (and leaves the screen)
    snipBounce: 0.3,        // —     little bounce when it lands on the pool bed

    // ---- apple toss into the basket + Gizmo's happy hop ----
    basketDX: -150,         // px    basket bottom centre relative to holeX (the renderer draws the basket here)
    basketRimUp: 26,        // px    basket opening (rim) is this far above surfaceY: the toss lands here
    tossG: 900,             // px/s² toss gravity at g = 1 (× g)
    tossT: 1.0,             // s     flight time at g = 1; T = clamp(tossT·g^−0.75, tossTMin, tossTMax). G·T² ∝ g^−0.5, so the lob is
    tossTMin: 0.8,          // s     higher and slower when floaty and flatter and quicker when heavy (visual QA: the old
    tossTMax: 1.6,          // s     same-shape arc went through Gizmo's face); the apex always clears his head
    tossSpin: [5, 8],       // rad/s apple spin in flight (random sign)
    maxTosses: 4,           // —     tosses in the air at once (bounded; catches are ≥ 1 s apart anyway)
    hopV0: 240,             // px/s  Gizmo's happy hop launch speed…
    hopG: 1400,             // px/s² …against 1400·g: 21 px high at 1×, 41 px at 0.5× (a moon hop), 16 px at 1.3×
    squashDecay: 9,         // 1/s   landing squash (taffy.squash 1 → 0) fades with exp(−9 t)

    // ---- reeling ----
    flakeHang: 18,          // px    a grabbed apple's centre hangs this far below the claw's hit centre
    attachTime: 0.15,       // s     a grabbed apple slides onto the claw instead of snapping to it
    tugTime: 0.22,          // s     duration of the ease-out tug per good tap (fast but visible, not a teleport)
    slipTime: 0.38,         // s     duration of a slip (apple sinks back half a step)
    wobbleDecay: 3.2,       // 1/s   slip wobble fades with exp(-3.2 t)
    tugDecay: 4.5,          // 1/s   reel.tug (0..1 winch anim value) fades with exp(-4.5 t)
    stepMinPx: 26,          // px    smallest reel step (keeps catches short in shallow water)
    zoneJumpMin: 0.22,      // frac  after each tap the green zone moves at least this far (no memorising)
    zoneEdge: 0.04,         // frac  zone never touches the meter ends
    zoneStartMin: 0.35,     // frac  first zone centre ≥ this, so the needle (starting at 0) gives time to aim

    // ---- lines / snaps ----
    maxLines: 3,            // —     spools; a crab bump snaps one
    snapReset: 1.0,         // s     after a snap the claw is gone this long, then a new line drops in
    invuln: 1.5,            // s     after the new line arrives, crabs can't snap it (no double-snap)
    puffTime: 0.28,         // s     crab puffs up over this time (item.puff 0..1)
    puffDrift: 42,          // px/s  puffed crab drifts away from the claw this fast…
    puffRise: 16,           // px/s  …and floats up gently
    leaveSpeed: 150,        // px/s  on floor clear, crabs turn and swim off at this speed (harmless)

    // ---- scoring ----
    points: { berry: 10, lime: 20, grape: 30, gold: 50 }, // REQUIREMENT: gold = 5 × pink
    perfectBonus: 5,        // pts   per Perfect reel tap

    // ---- apples / swimmers ----
    flakeR: 26,             // px    default apple hit radius (bubble drawn 62 px → 31 px; difficulty overrides)
    flakeBobAmp: 5,         // px    apples in bubbles bob gently…
    flakeBobRate: 1.9,      // rad/s …at ~3.3 s per bob
    goldChance: 1 / 12,     // —     per apple spawn; never twice in a row
    goldSpeed: 1.35,        // ×     golden apples drift faster (harder to get, worth more)
    goldNeedle: 1.15,       // ×     needle 15% faster while reeling a golden apple
    depthSpeed: 0.35,       // ×     swimmers 35% faster at the deepest point than at the top
    zoneSpeed: 0.1,         // ×     +10% swim speed per floor within a loop
    loopSpeedUp: 0.08,      // ×     endless: +8% speeds per completed loop of 4 floors…
    loopSpeedCap: 1.4,      // ×     …capped at +40%
    minOwnSpeed: 0.4,       // ×     the current never pushes a swimmer below 40% of its own speed (never stalls/reverses)
    spawnMargin: 46,        // px    swimmers spawn this far outside the screen edge
    exitMargin: 90,         // px    and are removed this far outside
    maxFlakes: 4,           // —     drifting apples at once (more is visual noise for small kids)
    // apple band weights per floor (shallow, middle, deep): later floors put more value deeper. The Starry Lookout
    // (0.5×: the slowest claw) was [0.24, 0.36, 0.40]; sims showed its floor ~10 s too long on portrait → fewer deep apples
    bandWeights: [[0.62, 0.28, 0.10], [0.42, 0.38, 0.20], [0.34, 0.40, 0.26], [0.32, 0.38, 0.30]],
    bandTypes: ['berry', 'lime', 'grape'],
    gummyR: 19,             // px    default crab hit radius (drawn 64×53; forgiving)
    gummyBobAmp: 10,        // px    crabs bob more than apples (they "swim")
    gummyBobRate: 2.4,      // rad/s
    gummySpeed: [28, 46],   // px/s  slow, readable
    fishEvery: [2.5, 5.5],  // s     decorative fish
    fishSpeed: [55, 95],    // px/s
    fishSchool: [[1, 2], [1, 3], [2, 4], [2, 5]], // fish per spawn by floor (rooftop: little schools)
    maxFish: 8,
    firstZoneGrace: 10,     // s     no crabs in the first 10 s of level 0 (it teaches itself)
    zoneGrace: 4,           // s     every later floor also starts with a short crab-free breather

    difficulty: {
      easy: {
        flakesNeeded: 8,               // Easy floors last ≈ 50 s
        sinkTerm: 190, riseTerm: 125,  // px/s  slow claw = easy to stop on a apple
        flakeR: 30, gummyR: 16,        // px    big apples, small crabs
        flakeEvery: [3.0, 4.4],        // s     apple spawn interval
        flakeSpeed: [30, 44],          // px/s  slow drift
        reelWidth: 0.44, reelWidthZone: 0.01, reelWidthMin: 0.38, // frac of meter
        perfect: 0.11,                 // frac  gold centre width
        needle: 0.42, needleZone: 0.02, // sweeps/s (one sweep = 0→1)
        stepsFull: 4,                  // good taps to land a apple from the deepest point
        maxSlips: 3,
        gummyEvery: 24, gummyMin: 10, gummyMax: 1, gummyMaxCap: 1, // s, s, alive, alive cap (one crab at a time on Easy)
        gummyGrow: 0.85,               // × spawn interval per level (more crabs on later floors)
        driftMax: 18,                  // px    line sway at the bottom at |current| = 1 (|current| ≤ 0.6 → ≤ 11 px)
        currentPush: 5                 // px/s  swimmer push at |current| = 1 (at the surface; half at the bottom)
      },
      normal: {
        flakesNeeded: 8,
        sinkTerm: 230, riseTerm: 150,
        flakeR: 27, gummyR: 19,
        flakeEvery: [3.0, 4.4],
        flakeSpeed: [38, 56],
        reelWidth: 0.30, reelWidthZone: 0.02, reelWidthMin: 0.20,
        perfect: 0.08,
        needle: 0.65, needleZone: 0.05,
        stepsFull: 5,
        maxSlips: 3,
        gummyEvery: 13, gummyMin: 5, gummyMax: 2, gummyMaxCap: 4,
        gummyGrow: 0.82,
        driftMax: 26,
        currentPush: 8
      },
      hard: {
        flakesNeeded: 10,
        sinkTerm: 265, riseTerm: 170,
        flakeR: 24, gummyR: 21,
        flakeEvery: [2.8, 4.2],
        flakeSpeed: [46, 68],
        reelWidth: 0.24, reelWidthZone: 0.02, reelWidthMin: 0.17,
        perfect: 0.06,
        needle: 0.85, needleZone: 0.06,
        stepsFull: 6,
        maxSlips: 3,
        gummyEvery: 8, gummyMin: 3.2, gummyMax: 3, gummyMaxCap: 5,
        gummyGrow: 0.8,
        driftMax: 34,
        currentPush: 11
      }
    }
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function easeOutCubic(t) { var u = 1 - t; return 1 - u * u * u; }
  function easeInOutSine(t) { return 0.5 - 0.5 * M.cos(M.PI * t); }
  function smoothstep(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }

  function World(opts) {
    this.events = [];
    if (opts) this.reset(opts);
  }

  World.prototype.reset = function (opts) {
    opts = opts || {};
    this.seed = opts.seed === undefined ? 1 : opts.seed;
    this.rng = new PR.RNG(this.seed);
    this.difficulty = CONFIG.difficulty[opts.difficulty] ? opts.difficulty : 'normal';
    this.diff = CONFIG.difficulty[this.difficulty];
    this.time = 0;
    this._acc = 0;
    this.alpha = 0;
    this.phase = 'roam';
    this.score = 0;
    this.maxLines = CONFIG.maxLines;
    this.lines = CONFIG.maxLines;
    this.flakesInZone = 0;
    this.flakesNeeded = this.diff.flakesNeeded;
    this.totalFlakes = 0;
    this.perfects = 0;
    this.invuln = 0;
    this.items = [];
    this._id = 1;
    this.events = [];
    this.combo = 0;
    this.stats = { casts: 0, hooks: 0, catches: 0, escapes: 0, snaps: 0, perfect: 0, good: 0, slip: 0,
      maxCombo: 0, tosses: 0,
      byType: { berry: 0, lime: 0, grape: 0, gold: 0 }, zoneTimes: [] };
    this.taffy = { anim: 'idle', t: 0, hop: 0, prevHop: 0, hopV: 0, squash: 0 };
    this.tosses = [];
    this.reel = { active: false, itemId: 0, needle: 0, dir: 1, speed: 0, zone: 0.5, width: 0.3, perfect: 0.08,
      stepPx: 40, slips: 0, maxSlips: this.diff.maxSlips, tug: 0, steps: 0, targetY: 0, u: 0, taps: 0 };
    // the current (world.wind is an alias of the same object; warn/warnDir/strength kept so old code is harmless)
    this.current = { value: 0, target: 0, dir: 1, period: 10, mul: 1, from: 0, blend: 1, warn: 0, warnDir: 1, strength: 1 };
    this.wind = this.current;
    this.gravity = { value: 1, target: 1, from: 1, blend: 1 };
    this._tw = null;            // active hook tween while reeling
    this._lastGold = false;
    this._snapT = 0;
    this._hangT = 0;
    this._safeT = 0;
    this.layout = null;
    this.setLayout(opts.width || 960, opts.height || 540, opts.top || 0);
    var L = this.layout;
    this.hook = { x: L.holeX, y: L.waterTop - CONFIG.newLineAbove, prevX: L.holeX, prevY: L.waterTop - CONFIG.newLineAbove,
      vx: 0, vy: 0, sway: 0, swayV: 0, holding: false, tilt: 0, drop: true, lost: false, wob: 0, r: CONFIG.hookR };
    var g0 = CONFIG.gravityZone[(opts.level | 0) % 4];
    this.gravity.value = this.gravity.target = this.gravity.from = g0;   // instant at the start
    this._startLevel(opts.level | 0, true);
    return this;
  };

  // ------------------------------------------------------------------ layout
  /* top: the safe-area inset (logical px) the whole scene moves down by in portrait, so the HUD under a notch never
   * covers the basket, the combo bubbles or the balcony. 0 in landscape / without a notch. */
  World.prototype._calcLayout = function (w, h, top) {
    top = M.max(0, M.round(top || 0));
    var surfaceY = CONFIG.surfaceY + top, waterTop = CONFIG.waterTop + top, floorY = h - CONFIG.floorPad;
    var minHookY = waterTop + CONFIG.hookTopPad, maxHookY = floorY - CONFIG.hookBottomPad;
    if (maxHookY < minHookY + 120) maxHookY = minHookY + 120; // tiny windows: still playable
    var span = maxHookY - minHookY;
    return {
      width: w, height: h, top: top, itemK: h > w ? CONFIG.portraitItems : 1, surfaceY: surfaceY, waterTop: waterTop, floorY: floorY,
      holeX: M.round(w / 2), minHookY: minHookY, maxHookY: maxHookY,
      basketX: M.round(w / 2) + CONFIG.basketDX, basketY: surfaceY - CONFIG.basketRimUp,   // basket bottom centre x / rim y (toss target)
      bands: [minHookY, minHookY + span * CONFIG.bandSplits[0], minHookY + span * CONFIG.bandSplits[1], maxHookY]
    };
  };

  World.prototype.setLayout = function (w, h, top) {
    var old = this.layout, L = this._calcLayout(w, h, top);
    this.layout = L;
    if (!old) return;
    var oSpan = old.maxHookY - old.minHookY, nSpan = L.maxHookY - L.minHookY, ik = L.itemK / (old.itemK || 1);
    function mapY(y) {
      if (y < old.minHookY) return y + L.surfaceY - old.surfaceY;   // above the water: moves with the balcony
      return L.minHookY + (y - old.minHookY) / oSpan * nSpan;
    }
    function mapX(x) { return x - old.holeX + L.holeX; }
    var hk = this.hook;
    if (hk) {
      var room = this._swayRoom();
      hk.sway = clamp(hk.sway, -room, room);
      hk.x = hk.prevX = L.holeX + hk.sway;
      hk.y = hk.prevY = mapY(hk.y);
      if (!hk.drop && !hk.lost) hk.y = hk.prevY = clamp(hk.y, L.minHookY, L.maxHookY);
    }
    for (var i = 0; i < this.items.length; i++) {
      var it = this.items[i];
      it.x = it.prevX = mapX(it.x);
      if (ik !== 1 && it.kind !== 'fish') { it.r *= ik; if (it.r0) it.r0 *= ik; }
      it.y = it.prevY = mapY(it.y);
      if (it.by !== undefined) it.by = mapY(it.by);
    }
    // tosses in flight: re-aim at the moved basket from where they are now (keeps the remaining time)
    for (var j = 0; j < this.tosses.length; j++) {
      var ts = this.tosses[j];
      ts.x = ts.prevX = mapX(ts.x); ts.y = ts.prevY = mapY(ts.y);
      this._aimToss(ts, ts.x, ts.y, ts.T - ts.t);
    }
    if (this._tw) { this._tw.from = mapY(this._tw.from); this._tw.to = mapY(this._tw.to); }
    if (this.reel.active) {
      this.reel.targetY = mapY(this.reel.targetY);
      this.reel.stepPx = this._stepPx();
      this.reel.steps = this._stepsLeft(this.reel.targetY);
    }
  };

  World.prototype._swayRoom = function () { return M.max(0, this.layout.holeX - CONFIG.screenPad); };

  // ------------------------------------------------------------------ levels
  World.prototype._mult = function () { return M.min(1 + this.loop * CONFIG.loopSpeedUp, CONFIG.loopSpeedCap); };

  World.prototype._startLevel = function (level, first) {
    this.level = level;
    this.zone = level % 4;
    this.loop = M.floor(level / 4);
    this.zoneTime = 0;
    this.flakesInZone = 0;
    this.flakesNeeded = this.diff.flakesNeeded;
    var d = this.diff;
    this._flakeT = first ? 0.6 : 1.2;
    this._fishT = 0.8;
    this._gumT = this._gummyInterval() * (first ? 0.6 : 0.5);
    this._grace = level === 0 ? CONFIG.firstZoneGrace : CONFIG.zoneGrace;
    this._reelWidth = M.max(d.reelWidthMin, d.reelWidth - d.reelWidthZone * this.zone - 0.02 * this.loop);
    this._needle = (d.needle + d.needleZone * this.zone) * this._mult();
    this._startCurrent(first);
    if (!first) this._startGravity();
    if (first) {
      // a calm first view: one apple already drifting in, one fish
      this._spawnFlake(true);
      this._spawnFish(true);
    }
  };

  // ------------------------------------------------------------------ gravity per floor (the twist)
  /** A new floor: ease from the current value (even mid-blend) to this zone's gravity. */
  World.prototype._startGravity = function () {
    var gr = this.gravity;
    gr.from = gr.value;
    gr.target = CONFIG.gravityZone[this.zone];
    gr.blend = 0;
  };
  World.prototype._gravityFormula = function (blend) {
    var gr = this.gravity;
    return blend >= 1 ? gr.target : gr.from + (gr.target - gr.from) * smoothstep(blend);
  };
  /** Gravity (×) `dt` s from now (pure; the bot predicts with it). */
  World.prototype.gravityAt = function (dt) {
    return this._gravityFormula(this.gravity.blend + (dt || 0) / CONFIG.gravityBlend);
  };
  World.prototype._stepGravity = function (h) {
    var gr = this.gravity;
    if (gr.blend >= 1) { gr.value = gr.target; return; }
    gr.blend = M.min(1, gr.blend + h / CONFIG.gravityBlend);
    gr.value = this._gravityFormula(gr.blend);
  };
  /** Claw terminal speeds (px/s) at gravity g (default: now). Constant quadratic drag → v_t ∝ g^k, k = ½. */
  World.prototype.clawTerms = function (g) {
    if (g === undefined) g = this.gravity.value;
    var f = M.pow(g, CONFIG.clawGravityK);
    return { sink: this.diff.sinkTerm * f, rise: this.diff.riseTerm * f };
  };
  /** Bob factors at gravity g: a buoyant floater oscillates with ω ∝ √g; its amplitude ∝ 1/g (clamped). */
  World.prototype.bobAmpK = function (g) {
    if (g === undefined) g = this.gravity.value;
    return clamp(1 / g, CONFIG.bobAmpMin, CONFIG.bobAmpMax);
  };
  World.prototype.bobRateK = function (g) { return M.sqrt(g === undefined ? this.gravity.value : g); };

  // ------------------------------------------------------------------ the gentle current
  World.prototype.driftMax = function () { return this.diff.driftMax * this.current.mul; };
  /** Swimmer push (px/s) at |current| = 1 on this floor. */
  World.prototype.currentPush = function () { return this.diff.currentPush * this.current.mul; };

  World.prototype._startCurrent = function (first) {
    var c = this.current, z = this.zone;
    c.from = first ? 0 : c.value;              // the old floor's current blends into the new one
    c.blend = first ? 1 : 0;
    c.dir = CONFIG.currentDir[z];
    c.period = CONFIG.currentPeriod[z];
    c.mul = CONFIG.currentZoneMul[z];
    c.strength = c.mul;
    c.warnDir = c.dir;
    c.warn = 0;
    this._stepCurrent(0);
  };

  /** The floor's current formula at zone time t (no blend). */
  World.prototype._currentFormula = function (t) {
    var c = this.current;
    return c.dir * (CONFIG.currentBase + CONFIG.currentAmp * M.sin(2 * M.PI * t / c.period));
  };
  /** Current value `dt` s from now (pure; the bot predicts with it). */
  World.prototype.currentAt = function (dt) {
    var c = this.current, t = this.zoneTime + (dt || 0), f = this._currentFormula(t);
    if (c.blend >= 1) return f;
    var k = smoothstep(t / CONFIG.currentBlend);
    return c.from + (f - c.from) * k;
  };

  World.prototype._stepCurrent = function () {
    var c = this.current;
    c.target = this._currentFormula(this.zoneTime);
    if (c.blend < 1) c.blend = M.min(1, this.zoneTime / CONFIG.currentBlend);
    c.value = clamp(this.currentAt(0), -1, 1);
  };

  /** 0 at the surface → 1 at maxHookY (DESIGN §5.1). */
  World.prototype.depthFrac = function (y) {
    var L = this.layout;
    return clamp((y - L.waterTop) / (L.maxHookY - L.waterTop), 0, 1);
  };

  /** Swimmer x speed with the current; never below minOwnSpeed of its own speed, same sign. */
  World.prototype.effVx = function (it) {
    var own = it.vx;
    var v = own + this.current.value * this.currentPush() * (1 - 0.5 * this.depthFrac(it.y));
    var lo = M.abs(own) * CONFIG.minOwnSpeed;
    return own >= 0 ? M.max(v, lo) : M.min(v, -lo);
  };

  /** Sideways spring of the line: sway → current·driftMax·depthFrac (×0.5 while reeling). */
  World.prototype._stepSway = function (h) {
    var hk = this.hook, L = this.layout;
    var tgt = this.current.value * this.driftMax() * this.depthFrac(hk.y) * (this.phase === 'reel' ? CONFIG.reelSway : 1);
    var w0 = CONFIG.swayOmega;
    hk.swayV += (w0 * w0 * (tgt - hk.sway) - 2 * CONFIG.swayZeta * w0 * hk.swayV) * h;
    hk.sway += hk.swayV * h;
    var room = this._swayRoom();
    if (hk.sway > room) { hk.sway = room; if (hk.swayV > 0) hk.swayV = 0; }
    else if (hk.sway < -room) { hk.sway = -room; if (hk.swayV < 0) hk.swayV = 0; }
    var nx = L.holeX + hk.sway;
    hk.vx = (nx - hk.x) / h;
    hk.x = nx;
  };

  // ------------------------------------------------------------------ crabs
  World.prototype._gummyInterval = function () {
    var d = this.diff;
    return M.max(d.gummyMin, d.gummyEvery * M.pow(d.gummyGrow, this.level)) / this._mult();
  };
  World.prototype._gummyMax = function () {
    var d = this.diff;
    return M.min(d.gummyMaxCap, d.gummyMax + M.floor(this.level / 2));
  };

  // ------------------------------------------------------------------ input
  World.prototype.press = function () {
    if (this.phase === 'roam') {
      if (!this.hook.holding) {
        this.hook.holding = true;
        this.stats.casts++;
        this._emit({ type: 'sinkStart' });
      }
    } else if (this.phase === 'reel') {
      this._reelTap();
    }
  };
  World.prototype.release = function () { this.hook.holding = false; };

  World.prototype.drainEvents = function () { var e = this.events; this.events = []; return e; };
  World.prototype._emit = function (e) { this.events.push(e); };

  // ------------------------------------------------------------------ main loop
  World.prototype.update = function (dt) {
    if (!(dt > 0)) return;
    if (dt > CONFIG.maxFrame) dt = CONFIG.maxFrame;
    this._acc += dt;
    var h = CONFIG.step;
    while (this._acc >= h - 1e-12) {
      this._step(h);
      this._acc -= h;
    }
    if (this._acc < 0) this._acc = 0;
    this.alpha = this._acc / h;
  };

  World.prototype._step = function (h) {
    this.time += h;
    this.zoneTime += h;
    var hk = this.hook, i, it;
    hk.prevX = hk.x; hk.prevY = hk.y;
    for (i = 0; i < this.items.length; i++) { it = this.items[i]; it.prevX = it.x; it.prevY = it.y; }
    for (i = 0; i < this.tosses.length; i++) { it = this.tosses[i]; it.prevX = it.x; it.prevY = it.y; }
    this.taffy.prevHop = this.taffy.hop;
    if (this.invuln > 0) this.invuln = M.max(0, this.invuln - h);
    this.taffy.t += h;
    if ((this.taffy.anim === 'happy' || this.taffy.anim === 'oops') && this.taffy.t > 1.2) this._setTaffy(this.phase === 'reel' ? 'reel' : 'idle');

    this._stepCurrent(h);
    this._stepGravity(h);
    this._stepHop(h);
    if (this.phase === 'roam') this._stepHookRoam(h);
    else if (this.phase === 'reel') this._stepReel(h);
    else if (this.phase === 'snap') this._stepSnap(h);
    // 'over': the garden keeps living, the claw stays gone
    if (this.phase !== 'reel') this._stepSway(h);   // (reel steps sway itself before the apple follows)

    this._stepItems(h);
    this._stepTosses(h);
    if (this.phase !== 'over') this._spawn(h);
    if (this.phase === 'roam') this._collide();
  };

  World.prototype._setTaffy = function (a) { this.taffy.anim = a; this.taffy.t = 0; };

  World.prototype._easeTilt = function (target, rate, h) {
    var hk = this.hook;
    target += clamp(hk.swayV * CONFIG.swayTilt, -0.25, 0.25);
    hk.tilt += (target - hk.tilt) * (1 - M.exp(-rate * h));
  };

  // ---- claw physics while roaming: weight + buoyancy + quadratic drag
  World.prototype._stepHookRoam = function (h) {
    var hk = this.hook, L = this.layout;
    if (this._hangT > 0) {               // empty claw hangs in the hatch after a catch
      this._hangT -= h;
      hk.vy = 0;
      this._easeTilt(0, CONFIG.tiltRate, h);
      return;
    }
    // weight and buoyancy both scale with g; the drag coefficient (water) does not → v_t = √(accel·g / c) ∝ g^k
    var g = this.gravity.value, T = this.clawTerms(g);
    var a, wasAbove = hk.y < L.waterTop;
    if (hk.y < L.waterTop) {
      a = CONFIG.airGravity * g;         // dangling in the hatch: free fall
    } else if (hk.holding) {
      var sa = CONFIG.sinkAccel * g;
      a = sa - sa / (T.sink * T.sink) * hk.vy * M.abs(hk.vy);
    } else {
      var ra = CONFIG.riseAccel * g;
      a = -ra - ra / (T.rise * T.rise) * hk.vy * M.abs(hk.vy);
    }
    hk.vy += a * h;                      // semi-implicit Euler
    hk.y += hk.vy * h;
    if (wasAbove && hk.y >= L.waterTop) this._emit({ type: 'splash', x: hk.x, y: L.waterTop });
    if (hk.drop && (hk.y >= L.minHookY || (hk.y >= L.waterTop && hk.vy <= 0))) { hk.drop = false; this._safeT = CONFIG.dropSafe; }
    if (this._safeT > 0) this._safeT -= h;
    if (!hk.drop) {
      var e = clamp(CONFIG.limitBounce / M.sqrt(g), CONFIG.bounceMin, CONFIG.bounceMax), rest = CONFIG.limitRest * M.sqrt(g);
      if (hk.y > L.maxHookY) {
        hk.y = L.maxHookY;
        hk.vy = hk.vy > rest ? -hk.vy * e : 0;
      } else if (hk.y < L.minHookY) {
        hk.y = L.minHookY;
        hk.vy = hk.vy < -rest ? -hk.vy * e : 0;
      }
    }
    var term = hk.vy >= 0 ? T.sink : T.rise;
    this._easeTilt(clamp(hk.vy / term, -1.2, 1.2) * CONFIG.tiltMax, CONFIG.tiltRate, h);
  };

  // ---- reel phase
  World.prototype._stepPx = function () {
    var L = this.layout;
    return M.max(CONFIG.stepMinPx, (L.maxHookY - L.waterTop) / this.diff.stepsFull);
  };
  World.prototype._stepsLeft = function (y) {
    return M.max(0, M.ceil((y - this.layout.waterTop) / this.reel.stepPx - 1e-9));
  };
  World.prototype._needleAt = function (u) { return 0.5 - 0.5 * M.cos(M.PI * u); };
  /** Needle position `t` seconds from now (for the bot; pure). */
  World.prototype.needleAfter = function (t) {
    var u = (this.reel.u + this.reel.speed * t) % 2;
    return this._needleAt(u);
  };

  World.prototype._newZone = function (first) {
    var r = this.reel, half = r.width / 2;
    var lo = half + CONFIG.zoneEdge, hi = 1 - half - CONFIG.zoneEdge;
    if (first) { r.zone = this.rng.range(M.max(lo, CONFIG.zoneStartMin), hi); return; }
    var c, tries = 0;
    do { c = this.rng.range(lo, hi); } while (M.abs(c - r.zone) < CONFIG.zoneJumpMin && ++tries < 12);
    r.zone = c;
  };

  World.prototype._startReel = function (it) {
    var r = this.reel, hk = this.hook;
    it.state = 'hooked';
    it.t = 0;
    it.ax0 = it.x; it.ay0 = it.y;
    hk.holding = false;
    hk.vy = 0;
    hk.drop = false;
    this.phase = 'reel';
    r.active = true;
    r.itemId = it.id;
    r.u = 0; r.needle = 0; r.dir = 1;
    r.width = this._zoneWidth();
    r.perfect = M.min(this.diff.perfect, r.width * 0.5);
    r.speed = this._needle * (it.type === 'gold' ? CONFIG.goldNeedle : 1);
    r.stepPx = this._stepPx();
    r.slips = 0;
    r.maxSlips = this.diff.maxSlips;
    r.tug = 0;
    r.taps = 0;
    r.targetY = hk.y;
    r.steps = this._stepsLeft(hk.y);
    this._newZone(true);
    this._tw = null;
    this.stats.hooks++;
    this._setTaffy('reel');
    this._emit({ type: 'hook', item: it });
  };

  World.prototype._reelItem = function () {
    for (var i = 0; i < this.items.length; i++) if (this.items[i].id === this.reel.itemId) return this.items[i];
    return null;
  };

  World.prototype._reelTap = function () {
    var r = this.reel, hk = this.hook, L = this.layout;
    if (!r.active || this._catching) return;
    r.taps++;
    var d = M.abs(r.needle - r.zone);
    if (d <= r.width / 2) {
      var perfect = d <= r.perfect / 2;
      var n = perfect ? 2 : 1;
      r.targetY = r.targetY - n * r.stepPx;
      if (r.targetY - L.waterTop < 0.5) r.targetY = L.waterTop - CONFIG.hangAbove;   // out of the water: landed
      r.tug = 1;
      this._tw = { from: hk.y, to: r.targetY, t: 0, dur: CONFIG.tugTime, kind: 'tug' };
      if (perfect) { this.perfects++; this.stats.perfect++; this.score += CONFIG.perfectBonus; }
      else this.stats.good++;
      r.steps = this._stepsLeft(r.targetY);
      this._emit({ type: 'reelGood', perfect: perfect, y: r.targetY });
      this._comboUp();
      if (r.targetY <= L.waterTop) this._catching = true;
    } else {
      r.slips++;
      this.stats.slip++;
      r.targetY = M.min(L.maxHookY, r.targetY + r.stepPx / 2);
      this._tw = { from: hk.y, to: r.targetY, t: 0, dur: CONFIG.slipTime, kind: 'slip' };
      hk.wob = 1;
      r.steps = this._stepsLeft(r.targetY);
      this._emit({ type: 'reelSlip', slips: r.slips });
      this._comboBreak();
      if (r.slips >= r.maxSlips) { this._escape(); return; }
    }
    this._newZone(false);
  };

  World.prototype._stepReel = function (h) {
    var r = this.reel, hk = this.hook, it = this._reelItem();
    r.u = (r.u + r.speed * h) % 2;
    r.needle = this._needleAt(r.u);
    r.dir = r.u < 1 ? 1 : -1;
    r.tug *= M.exp(-CONFIG.tugDecay * h);
    hk.wob *= M.exp(-CONFIG.wobbleDecay * h);
    hk.vy = 0;
    if (this._tw) {
      var tw = this._tw;
      tw.t += h;
      var k = clamp(tw.t / tw.dur, 0, 1);
      var e = tw.kind === 'tug' ? easeOutCubic(k) : easeInOutSine(k);
      var ny = tw.from + (tw.to - tw.from) * e;
      hk.vy = (ny - hk.y) / h;
      hk.y = ny;
      if (k >= 1) this._tw = null;
    }
    this._stepSway(h);
    // tilt: tugs lean the hook up toward the rod, slips swing it
    this._easeTilt(clamp(hk.vy / 600, -1, 1) * CONFIG.tiltMax + M.sin(this.time * 18) * 0.35 * hk.wob, CONFIG.tiltRate * 2, h);
    if (it) {
      // the flake eases onto the hook over attachTime, then rides it (wobbling after a slip)
      var tx = hk.x + M.sin(this.time * 20) * 7 * hk.wob, ty = hk.y + CONFIG.flakeHang;
      var ka = easeOutCubic(clamp(it.t / CONFIG.attachTime, 0, 1));
      it.x = it.ax0 + (tx - it.ax0) * ka;
      it.y = it.ay0 + (ty - it.ay0) * ka;
    }
    if (this._catching && !this._tw) this._catch(it);
  };

  World.prototype._endReel = function () {
    this.reel.active = false;
    this.reel.itemId = 0;
    this._tw = null;
    this._catching = false;
    this.hook.holding = false;
    this.hook.wob = 0;
    this.phase = 'roam';
  };

  World.prototype._catch = function (it) {
    var L = this.layout, hk = this.hook;
    var pts = it ? CONFIG.points[it.type] || 0 : 0, bonus = 0;
    this._endReel();
    this.score += pts;
    this.totalFlakes++;
    this.flakesInZone++;
    this.stats.catches++;
    if (it) {
      this.stats.byType[it.type] = (this.stats.byType[it.type] || 0) + 1;
      it.state = 'caught';
      it.t = 0;
      var ix = this.items.indexOf(it);
      if (ix >= 0) this.items.splice(ix, 1);   // the apple now lives in world.tosses until it lands
      this._toss(it, it.x, L.waterTop - 4);
    }
    hk.y = L.waterTop - CONFIG.hangAbove;
    hk.vy = 0;
    hk.drop = true;
    this._hangT = CONFIG.hangTime;
    this._setTaffy('happy');
    this._hop();
    this._emit({ type: 'splash', x: hk.x, y: L.waterTop });
    this._emit({ type: 'catch', item: it, points: pts, bonus: bonus, x: hk.x, y: L.waterTop });
    if (this.flakesInZone >= this.flakesNeeded) this._levelUp();
  };

  World.prototype._escape = function () {
    var it = this._reelItem();
    this._endReel();
    this.stats.escapes++;
    this._comboBreak();
    if (it) {
      it.state = 'escape';
      it.t = 0;
      it.vx = this.rng.sign() * this.rng.range(35, 55);   // wriggles free sideways a little…
      it.vy = -this.rng.range(80, 100) * this.gravity.value;   // …and floats up with buoyancy ∝ g
    }
    this._setTaffy('oops');
    this._emit({ type: 'escape', item: it });
  };

  World.prototype._levelUp = function () {
    this.stats.zoneTimes.push(M.round(this.zoneTime * 10) / 10);
    if (this.lines < this.maxLines) { this.lines++; this._emit({ type: 'lineBack' }); }
    // gummies swim off gently and become harmless
    for (var i = 0; i < this.items.length; i++) {
      var it = this.items[i];
      if (it.kind === 'gummy' && it.state === 'swim') {
        it.leaving = true;
        it.vx = (it.x < this.layout.holeX ? -1 : 1) * M.max(M.abs(it.vx), 40);
      }
    }
    this._startLevel(this.level + 1, false);
    this._emit({ type: 'levelUp', level: this.level, zone: this.zone });
    this._emit({ type: 'gravityShift', from: this.gravity.from, to: this.gravity.target });
  };

  /** Jump to a level (debug / tests). Keeps score and lines. */
  World.prototype.gotoLevel = function (level) {
    if (this.phase === 'reel') this._endReel();
    for (var i = this.items.length - 1; i >= 0; i--) if (this.items[i].kind === 'gummy') this.items.splice(i, 1);
    this._startLevel(M.max(0, level | 0), false);
    this._emit({ type: 'levelUp', level: this.level, zone: this.zone });
    this._emit({ type: 'gravityShift', from: this.gravity.from, to: this.gravity.target });
  };

  // ---- snap
  World.prototype._snap = function (gm) {
    var hk = this.hook;
    this.lines--;
    this.stats.snaps++;
    this._comboBreak();
    gm.state = 'puffed';
    gm.t = 0;
    gm.puff = 0;
    gm.vx = (gm.x < hk.x ? -1 : 1) * CONFIG.puffDrift;
    gm.vy = -CONFIG.puffRise;               // the pop gives a tiny upward kick, then it tumbles down
    gm.rot = 0;
    gm.vr = (gm.vx > 0 ? 1 : -1) * this.rng.range(CONFIG.snipSpin[0], CONFIG.snipSpin[1]);
    gm.landed = false;
    hk.holding = false;
    hk.lost = true;
    hk.vy = 30 * M.sqrt(this.gravity.value);   // the cut claw sinks slowly while it fades
    this._setTaffy('oops');
    this._emit({ type: 'snap', x: hk.x, y: hk.y });
    this._emit({ type: 'puff', item: gm });
    if (this.lines <= 0) {
      this.lines = 0;
      this.phase = 'over';
      this._emit({ type: 'gameOver' });
    } else {
      this.phase = 'snap';
      this._snapT = CONFIG.snapReset;
      this.invuln = CONFIG.snapReset + CONFIG.invuln;
    }
  };

  World.prototype._stepSnap = function (h) {
    var hk = this.hook, L = this.layout;
    hk.y = M.min(L.maxHookY, hk.y + hk.vy * h);
    hk.tilt += (0.6 - hk.tilt) * (1 - M.exp(-3 * h));
    this._snapT -= h;
    if (this._snapT <= 0) {
      hk.lost = false;
      hk.y = hk.prevY = L.waterTop - CONFIG.newLineAbove;
      hk.sway = hk.swayV = 0;              // the new line hangs straight from the rod tip
      hk.x = hk.prevX = L.holeX;
      hk.vy = 0; hk.tilt = 0; hk.drop = true; hk.holding = false;
      this.phase = 'roam';
      this._setTaffy('idle');
    }
  };

  // ------------------------------------------------------------------ items
  World.prototype._stepItems = function (h) {
    var L = this.layout, W = L.width, items = this.items, i, it;
    var push = this.current.value * this.currentPush();
    var g = this.gravity.value, sg = M.sqrt(g), ampK = this.bobAmpK(g);
    for (i = items.length - 1; i >= 0; i--) {
      it = items[i];
      it.t += h;
      var remove = false;
      if (it.state === 'swim') {
        if (it.leaving) it.vx = clamp(it.vx + (it.vx > 0 ? 1 : -1) * 220 * h, -CONFIG.leaveSpeed, CONFIG.leaveSpeed);
        it.vxEff = this.effVx(it);
        it.x += it.vxEff * h;
        // buoyant bob: ω ∝ √g (phase integrated, so a gravity change never makes it jump), amplitude ∝ 1/g
        it.phase += it.bobRate * sg * h;
        it.y = it.by + M.sin(it.phase) * it.bobAmp * ampK;
        if ((it.vx > 0 && it.x > W + CONFIG.exitMargin) || (it.vx < 0 && it.x < -CONFIG.exitMargin)) remove = true;
      } else if (it.state === 'escape') {
        // bubble wriggles free: rises with buoyancy, drifts sideways (and with the current), slows in the water
        it.vy += -CONFIG.escapeRise * g * h;     // buoyancy ∝ g against linear drag → rise ≈ 180·g px/s
        it.vy *= M.exp(-0.5 * h);
        it.vx *= M.exp(-0.3 * h);
        it.x += (it.vx + push) * h + M.sin(it.t * 9) * 0.6;
        it.y += it.vy * h;
        if (it.y < L.waterTop + 8) { it.y = L.waterTop + 8; it.vy = 0; it.vx += (it.vx >= 0 ? 1 : -1) * 40 * h; }
        if (it.t > 3 || it.x < -CONFIG.exitMargin || it.x > W + CONFIG.exitMargin) remove = true;
      } else if (it.state === 'puffed') {
        // snip! the bubble pops (puff 0→1), then the crab — heavier than water — tumbles down with g, spinning,
        // against quadratic drag (terminal 120·√g), lands on the pool bed with a little bounce and scuttles off
        it.puff = clamp(it.t / CONFIG.puffTime, 0, 1);
        it.r = it.r0 * (1 + 0.5 * it.puff);
        var go = it.t > CONFIG.puffTime ? 1 : 0.2;
        var bedY = L.floorY - it.r0 * 0.7;
        if (!it.landed) {
          var sa = CONFIG.snipSink * g, vt = CONFIG.snipTerm * sg;
          it.vy += (sa - sa / (vt * vt) * it.vy * M.abs(it.vy)) * go * h;
          it.vx *= M.exp(-0.8 * h);
          it.x += (it.vx + push * 0.6) * go * h;
          it.y += it.vy * go * h;
          it.vr *= M.exp(-CONFIG.snipSpinDrag * h);
          if (it.y >= bedY) {
            it.y = bedY;
            if (it.vy > 40 * sg) it.vy = -it.vy * CONFIG.snipBounce;
            else { it.vy = 0; it.landed = true; it.vx = (it.vx >= 0 ? 1 : -1) * 20; }
          }
        } else {
          // scuttle sideways off the screen; the spin settles back upright
          it.vx += ((it.vx >= 0 ? 1 : -1) * CONFIG.snipWalk - it.vx) * (1 - M.exp(-2 * h));
          it.x += it.vx * h;
          it.vr = -it.rot * 6;
        }
        it.rot += it.vr * h;
        if (it.t > 16 || it.x < -CONFIG.exitMargin || it.x > W + CONFIG.exitMargin) remove = true;
      }
      if (remove) items.splice(i, 1);
    }
  };

  World.prototype._count = function (kind) {
    var n = 0;
    for (var i = 0; i < this.items.length; i++) {
      var it = this.items[i];
      if (it.kind === kind && it.state === 'swim' && !it.leaving) n++;
    }
    return n;
  };

  World.prototype._swimSpeed = function (base, depthFrac) {
    return base * (1 + CONFIG.depthSpeed * depthFrac) * (1 + CONFIG.zoneSpeed * this.zone) * this._mult();
  };

  World.prototype._newItem = function (kind, type, y, speed, side, r, bobAmp, bobRate, inside) {
    var L = this.layout;
    var dir = side < 0 ? 1 : -1;  // from the left edge → swim right
    var x = side < 0 ? -CONFIG.spawnMargin : L.width + CONFIG.spawnMargin;
    if (inside) x = side < 0 ? L.holeX - 260 : L.holeX + 260;
    var it = { id: this._id++, kind: kind, type: type, x: x, y: y, prevX: x, prevY: y, by: y,
      vx: dir * speed, vxEff: dir * speed, vy: 0, r: r, r0: r, phase: this.rng.range(0, M.PI * 2), bobAmp: bobAmp, bobRate: bobRate,
      state: 'swim', t: 0, puff: 0, leaving: false, rot: 0, vr: 0, landed: false };
    this.items.push(it);
    return it;
  };

  World.prototype._spawnFlake = function (inside, forceGold) {
    var L = this.layout, rng = this.rng, d = this.diff;
    var gold = forceGold || (!this._lastGold && rng.chance(CONFIG.goldChance));
    this._lastGold = !!gold;
    var w = CONFIG.bandWeights[this.zone], roll = rng.next(), band = roll < w[0] ? 0 : roll < w[0] + w[1] ? 1 : 2;
    if (gold) band = rng.int(0, 2);
    var pad = CONFIG.flakeBobAmp + 4;
    var y0 = L.bands[band] + pad, y1 = L.bands[band + 1] - pad;
    if (band === 0) y0 = L.minHookY + 2;     // shallow flakes may sit right under the surface
    var y = rng.range(y0, M.max(y0 + 1, y1));
    var depth = (y - L.minHookY) / (L.maxHookY - L.minHookY);
    var speed = this._swimSpeed(rng.range(d.flakeSpeed[0], d.flakeSpeed[1]), depth) * (gold ? CONFIG.goldSpeed : 1);
    var type = gold ? 'gold' : CONFIG.bandTypes[band];
    var it = this._newItem('flake', type, y, speed, rng.sign(), d.flakeR * (gold ? 1.05 : 1) * L.itemK, CONFIG.flakeBobAmp, CONFIG.flakeBobRate, inside);
    if (gold) this._emit({ type: 'golden', item: it });
    return it;
  };

  World.prototype._spawnFish = function (inside) {
    var L = this.layout, rng = this.rng;
    var sch = CONFIG.fishSchool[this.zone], n = rng.int(sch[0], sch[1]);
    var side = rng.sign(), type = rng.chance(0.5) ? 'a' : 'b';
    var y = rng.range(L.minHookY + 20, L.maxHookY - 10);
    var depth = (y - L.minHookY) / (L.maxHookY - L.minHookY);
    var speed = this._swimSpeed(rng.range(CONFIG.fishSpeed[0], CONFIG.fishSpeed[1]), depth);
    for (var k = 0; k < n && this._count('fish') < CONFIG.maxFish; k++) {
      var it = this._newItem('fish', type, clamp(y + rng.range(-24, 24), L.minHookY, L.maxHookY), speed * rng.range(0.95, 1.05), side, 14, 4, rng.range(2.5, 3.5), inside);
      it.x -= (side < 0 ? 1 : -1) * k * rng.range(26, 40);   // trail behind the leader
      it.prevX = it.x;
    }
  };

  World.prototype._spawnGummy = function () {
    var L = this.layout, rng = this.rng, d = this.diff;
    var y = rng.range(L.minHookY + 16, L.maxHookY - 14);   // room for a doubled bob on floaty floors
    var depth = (y - L.minHookY) / (L.maxHookY - L.minHookY);
    var speed = this._swimSpeed(rng.range(CONFIG.gummySpeed[0], CONFIG.gummySpeed[1]), depth * 0.5);
    return this._newItem('gummy', 'gummy', y, speed, rng.sign(), d.gummyR * L.itemK, CONFIG.gummyBobAmp, CONFIG.gummyBobRate);
  };

  World.prototype._spawn = function (h) {
    var rng = this.rng, d = this.diff;
    this._flakeT -= h;
    if (this._flakeT <= 0) {
      if (this._count('flake') < CONFIG.maxFlakes) this._spawnFlake(false);
      this._flakeT = rng.range(d.flakeEvery[0], d.flakeEvery[1]) / this._mult();
    }
    this._fishT -= h;
    if (this._fishT <= 0) {
      if (this._count('fish') < CONFIG.maxFish) this._spawnFish(false);
      this._fishT = rng.range(CONFIG.fishEvery[0], CONFIG.fishEvery[1]);
    }
    if (this.zoneTime >= this._grace) {
      this._gumT -= h;
      if (this._gumT <= 0) {
        if (this._count('gummy') < this._gummyMax()) this._spawnGummy();
        this._gumT = this._gummyInterval() * rng.range(0.75, 1.25);
      }
    }
  };

  /** Test/debug hook: a golden flake drifting toward the gap from the left, in the middle band. */
  World.prototype.spawnGold = function () {
    var it = this._spawnFlake(false, true), L = this.layout;
    it.x = it.prevX = L.holeX - 220;
    it.vx = M.abs(it.vx);
    it.by = it.y = it.prevY = (L.bands[1] + L.bands[2]) / 2;
    return it;
  };

  // ------------------------------------------------------------------ collisions
  World.prototype._collide = function () {
    var hk = this.hook;
    if (hk.lost || hk.y < this.layout.waterTop) return;
    var best = null, bestD = 1e9;
    for (var i = 0; i < this.items.length; i++) {
      var it = this.items[i];
      if (it.state !== 'swim' || it.kind === 'fish') continue;
      var dx = it.x - hk.x, dy = it.y - hk.y, rr = it.r + hk.r;
      var d2 = dx * dx + dy * dy;
      if (d2 > rr * rr) continue;
      if (it.kind === 'gummy') {
        if (this.invuln > 0 || it.leaving || hk.drop || this._safeT > 0) continue;   // falling in uncontrolled: fair
        this._snap(it);
        return;
      }
      if (d2 < bestD) { bestD = d2; best = it; }
    }
    if (best) this._startReel(best);
  };

  // ------------------------------------------------------------------ combo (a streak stat; drives the click pitch)
  World.prototype._comboUp = function () {
    this.combo++;
    if (this.combo > this.stats.maxCombo) this.stats.maxCombo = this.combo;
    this._emit({ type: 'combo', combo: this.combo });
  };
  /** slip / escape / snap: the streak breaks. */
  World.prototype._comboBreak = function () {
    var c = this.combo;
    this.combo = 0;
    if (c >= 2) this._emit({ type: 'comboBreak', combo: c });
  };
  World.prototype._zoneWidth = function () { return this._reelWidth; };

  // ------------------------------------------------------------------ the toss + Gizmo's hop
  /** Toss flight time at gravity g: T = clamp(tossT·g^−0.75, tossTMin, tossTMax). */
  World.prototype.tossTime = function (g) {
    return clamp(CONFIG.tossT * M.pow(g === undefined ? this.gravity.value : g, -0.75), CONFIG.tossTMin, CONFIG.tossTMax);
  };
  /** Solve the launch so the ballistic arc (gravity ts.G) from (x0, y0) hits the basket rim in `left` s. */
  World.prototype._aimToss = function (ts, x0, y0, left) {
    var L = this.layout;
    left = M.max(1e-3, left);
    ts.x0 = x0; ts.y0 = y0; ts.t0 = ts.t; ts.tx = L.basketX; ts.ty = L.basketY;
    ts.vx = (L.basketX - x0) / left;
    ts.vy = (L.basketY - y0 - 0.5 * ts.G * left * left) / left;
    ts.vx0 = ts.vx; ts.vy0 = ts.vy;
  };
  World.prototype._toss = function (it, x, y) {
    if (this.tosses.length >= CONFIG.maxTosses) {   // bounded: the oldest lands at once
      var old = this.tosses.shift();
      this._emit({ type: 'tossLand', item: old.item, x: old.tx, y: old.ty, appleType: old.type });
    }
    var g = this.gravity.value, T = this.tossTime(g);
    var ts = { type: it.type, item: it, x: x, y: y, prevX: x, prevY: y, vx: 0, vy: 0, rot: 0,
      vr: this.rng.sign() * this.rng.range(CONFIG.tossSpin[0], CONFIG.tossSpin[1]), t: 0, T: T, G: CONFIG.tossG * g,
      x0: x, y0: y, t0: 0, vx0: 0, vy0: 0, tx: 0, ty: 0 };
    this._aimToss(ts, x, y, T);
    this.tosses.push(ts);
    this.stats.tosses++;
    this._emit({ type: 'toss', item: it, x: x, y: y, T: T });
  };
  /** Closed-form ballistic position (exact at every step, so the apple lands exactly in the rim at t = T). */
  World.prototype._stepTosses = function (h) {
    for (var i = this.tosses.length - 1; i >= 0; i--) {
      var ts = this.tosses[i];
      ts.t = M.min(ts.T, ts.t + h);
      var u = ts.t - ts.t0;
      ts.x = ts.x0 + ts.vx0 * u;
      ts.y = ts.y0 + ts.vy0 * u + 0.5 * ts.G * u * u;
      ts.vx = ts.vx0; ts.vy = ts.vy0 + ts.G * u;
      ts.rot += ts.vr * h;
      if (ts.t >= ts.T - 1e-9) {
        ts.x = ts.tx; ts.y = ts.ty;
        this.tosses.splice(i, 1);
        this._emit({ type: 'tossLand', item: ts.item, x: ts.tx, y: ts.ty, appleType: ts.type });
      }
    }
  };
  World.prototype._hop = function () {
    var tf = this.taffy;
    if (tf.hop <= 0 && tf.hopV <= 0) tf.hopV = CONFIG.hopV0;   // only from the ground
  };
  World.prototype._stepHop = function (h) {
    var tf = this.taffy;
    if (tf.squash > 0) { tf.squash *= M.exp(-CONFIG.squashDecay * h); if (tf.squash < 0.01) tf.squash = 0; }
    if (tf.hop <= 0 && tf.hopV <= 0) return;
    tf.hopV -= CONFIG.hopG * this.gravity.value * h;
    tf.hop += tf.hopV * h;
    if (tf.hop <= 0) {
      tf.squash = clamp(-tf.hopV / CONFIG.hopV0, 0, 1);   // landing squash ∝ impact speed (= 1 for a full hop)
      tf.hop = 0; tf.hopV = 0;
    }
  };

  // ------------------------------------------------------------------ helpers for main / tests
  World.prototype.getState = function () {
    return {
      time: this.time, phase: this.phase, level: this.level, zone: this.zone, loop: this.loop,
      score: this.score, lines: this.lines, flakesInZone: this.flakesInZone, flakesNeeded: this.flakesNeeded,
      totalFlakes: this.totalFlakes, perfects: this.perfects, difficulty: this.difficulty,
      hookX: this.hook.x, hookY: this.hook.y, items: this.items.length, tosses: this.tosses.length,
      current: this.current.value, gravity: this.gravity.value, gravityTarget: this.gravity.target,
      combo: this.combo, maxCombo: this.stats.maxCombo
    };
  };

  PR.CONFIG = CONFIG;
  PR.World = World;
})(window.PR = window.PR || {});
