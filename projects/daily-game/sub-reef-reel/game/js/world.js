/* Bloop's Reef Reel — PR.World (headless, deterministic) + PR.CONFIG
 *
 * Contract: docs/DESIGN.md §5.1. Motion model and tuning notes: docs/MECHANICS.md.
 * Units: px (logical, y down) and seconds. Everything is driven by fixed sub-steps of
 * CONFIG.step so the same seed + the same press/release calls give the same game.
 *
 *   var w = new PR.World();
 *   w.reset({ seed: 7, difficulty: 'normal', width: 960, height: 540, level: 0 });
 *   w.press(); w.update(1/60); w.release(); ...
 *   var ev = w.drainEvents();       // [{type:'hook', item}, {type:'combo', combo}, {type:'helperArrive'}, ...]
 *   // render: lerp prevX/prevY -> x/y with w.alpha (hook, items and w.helper)
 *
 * The gentle current: world.current.value (−1..1, + = flowing right) is a smooth, deterministic
 * sway per floor: dir · (0.35 + 0.25·sin(2π t / period)). It bends the line (hook.sway, a damped
 * spring, more the deeper the claw is) and nudges the swimmers along. world.wind is the same object
 * (old render code reads wind.value / wind.warn).
 *
 * The twist: combo + Inky. Every good / Perfect reel tap adds 1 to world.combo; a slip, escape or
 * snap resets it. At combo 5 Inky the baby octopus swims in (world.helper) and helps for 20 s:
 * wider green zone, pufferfish near the line turn away (no snaps), +10 per shell.
 */
(function (PR) {
  'use strict';
  var M = Math;   // cached: one global lookup instead of one per call (matters in node vm tests)

  var CONFIG = {
    step: 1 / 120,          // s     fixed sub-step; small enough that a 300 px/s hook moves 2.5 px per step (no tunnelling)
    maxFrame: 0.25,         // s     longest frame we simulate (tab was hidden → don't fast-forward minutes)

    // ---- layout (DESIGN §2) ----
    surfaceY: 150,          // px    top of the coral balcony (Bloop's rest line)
    waterTop: 190,          // px    edge of the shell garden just under the balcony
    floorPad: 34,           // px    FLOOR_Y = H - floorPad (sea-bed line)
    hookTopPad: 14,         // px    minHookY = waterTop + 14: the claw rests just under the hatch
    hookBottomPad: 22,      // px    maxHookY = floorY - 22: the claw never touches the sand
    bandSplits: [0.36, 0.68], // frac of minHookY..maxHookY: shallow | middle | deep
    screenPad: 60,          // px    the swayed hook always stays inside [60, W − 60]
    portraitItems: 1.15,    // ×     portrait (tall phone): shells and puffers are drawn and hit 15% bigger

    // ---- hook motion ----
    hookR: 11,              // px    hit radius of the claw (around its hit centre = hook.x, hook.y)
    airGravity: 980,        // px/s² free fall when the claw dangles in the hatch (after a catch / new line)
    sinkAccel: 900,         // px/s² weight − buoyancy while held: reaches terminal speed in ≈0.35 s, feels "heavy"
    riseAccel: 520,         // px/s² buoyancy while released: weaker than the weight, so floating up is calmer than sinking
    // terminal speeds live in CONFIG.difficulty (sinkTerm / riseTerm); quadratic drag k = accel / vTerm²
    limitBounce: 0.25,      // —     restitution at the top/bottom limit: a small "thunk" instead of a hard stop
    limitRest: 18,          // px/s  below this the bounce is killed (no endless micro-jitter)
    tiltMax: 0.42,          // rad   claw leans this much at terminal speed (swings like it has inertia)
    tiltRate: 7,            // 1/s   exponential easing rate of tilt toward its target
    swayTilt: 0.004,        // rad per px/s  the claw also leans with its sideways speed (line dragged through water)
    hangTime: 0.35,         // s     after a catch the empty claw hangs in the hatch before dropping back in
    hangAbove: 22,          // px    the claw hangs this far above waterTop (just inside the hatch)
    dropSafe: 0.35,         // s     puffers can't snap the claw while it falls back in (no control) and this long after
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

    // ---- combo + Inky the helper (the twist, DESIGN §5.1) ----
    helperCombo: 5,         // taps  good/Perfect taps in a row that call Inky
    helperTime: 20,         // s     how long Inky helps (counts down in 'arrive' and 'help')
    helperZoneMul: 1.5,     // ×     green zone width while Inky helps…
    helperZoneMax: 0.6,     // frac  …clamped to 60% of the meter
    helperBonus: 10,        // pts   per shell caught while Inky helps
    helperShooR: 110,       // px    puffers closer than this to the claw are shooed away
    shooSpeed: 70,          // px/s  vertical speed a shooed puffer turns to (away from the claw)
    shooBoost: 1.5,         // ×     a shooed puffer hurries along (own speed ×1.5)
    shooRate: 3,            // 1/s   exponential easing rate of the shoo turn (a turn, not a teleport)
    shooRelax: 1.2,         // 1/s   the shoo turn fades this fast once Inky is gone / the puffer is clear
    helperArrive: 1.2,      // s     swim-in arc from the side edge to beside the claw
    helperLeave: 1.4,       // s     swim up and out with a little wave
    helperWave: 0.5,        // s     the first part of leaving is a wave (helper.wave = 1)
    helperDX: 70,           // px    Inky floats this far beside the claw (on the side away from the reel meter)
    helperDY: 30,           // px    …and this far above it (≤ 40 per DESIGN)
    helperArc: 70,          // px    the arrive / leave path bulges this much upward (a swim arc, not a straight line)
    helperEdge: 60,         // px    Inky enters / exits this far outside the screen edge
    helperBob: 6,           // px    gentle bob while helping…
    helperBobRate: 2.4,     // rad/s …≈ 2.6 s per bob
    helperOmega: 4,         // rad/s soft follow spring while helping (lags the claw ≈ 0.4 s: floaty, alive)
    helperZeta: 0.75,       // —     damping: a tiny overshoot when the claw stops, no wobble
    helperPathOmega: 10,    // rad/s stiff spring that tracks the arrive / leave path (velocity stays continuous)
    meterSpan: 220,         // px    the renderer's reel meter needs hook.x + 220 ≤ W to sit on the right

    // ---- reeling ----
    flakeHang: 18,          // px    a grabbed shell's centre hangs this far below the claw's hit centre
    attachTime: 0.15,       // s     a grabbed shell slides onto the claw instead of snapping to it
    tugTime: 0.22,          // s     duration of the ease-out tug per good tap (fast but visible, not a teleport)
    slipTime: 0.38,         // s     duration of a slip (shell sinks back half a step)
    wobbleDecay: 3.2,       // 1/s   slip wobble fades with exp(-3.2 t)
    tugDecay: 4.5,          // 1/s   reel.tug (0..1 winch anim value) fades with exp(-4.5 t)
    stepMinPx: 26,          // px    smallest reel step (keeps catches short in shallow water)
    zoneJumpMin: 0.22,      // frac  after each tap the green zone moves at least this far (no memorising)
    zoneEdge: 0.04,         // frac  zone never touches the meter ends
    zoneStartMin: 0.35,     // frac  first zone centre ≥ this, so the needle (starting at 0) gives time to aim
    catchFly: 0.75,         // s     shell flies in an arc from the hatch to the basket
    jarDX: -150,            // px    basket (shell landing point) relative to holeX
    jarDY: -20,             // px    basket landing y relative to surfaceY
    catchArc: 110,          // px    height of the flight to the basket (clears Bloop, stays in the upper band)

    // ---- lines / snaps ----
    maxLines: 3,            // —     spools; a puffer bump snaps one
    snapReset: 1.0,         // s     after a snap the claw is gone this long, then a new line drops in
    invuln: 1.5,            // s     after the new line arrives, puffers can't snap it (no double-snap)
    puffTime: 0.28,         // s     puffer puffs up over this time (item.puff 0..1)
    puffDrift: 42,          // px/s  puffed puffer drifts away from the claw this fast…
    puffRise: 16,           // px/s  …and floats up gently
    leaveSpeed: 150,        // px/s  on floor clear, puffers turn and swim off at this speed (harmless)

    // ---- scoring ----
    points: { berry: 10, lime: 20, grape: 30, gold: 50 }, // REQUIREMENT: gold = 5 × pink
    perfectBonus: 5,        // pts   per Perfect reel tap

    // ---- shells / swimmers ----
    flakeR: 26,             // px    default shell hit radius (bubble drawn 62 px → 31 px; difficulty overrides)
    flakeBobAmp: 5,         // px    shells in bubbles bob gently…
    flakeBobRate: 1.9,      // rad/s …at ~3.3 s per bob
    goldChance: 1 / 12,     // —     per shell spawn; never twice in a row
    goldSpeed: 1.35,        // ×     golden shells drift faster (harder to get, worth more)
    goldNeedle: 1.15,       // ×     needle 15% faster while reeling a golden shell
    depthSpeed: 0.35,       // ×     swimmers 35% faster at the deepest point than at the top
    zoneSpeed: 0.1,         // ×     +10% swim speed per floor within a loop
    loopSpeedUp: 0.08,      // ×     endless: +8% speeds per completed loop of 4 floors…
    loopSpeedCap: 1.4,      // ×     …capped at +40%
    minOwnSpeed: 0.4,       // ×     the current never pushes a swimmer below 40% of its own speed (never stalls/reverses)
    spawnMargin: 46,        // px    swimmers spawn this far outside the screen edge
    exitMargin: 90,         // px    and are removed this far outside
    maxFlakes: 4,           // —     drifting shells at once (more is visual noise for small kids)
    // shell band weights per floor (shallow, middle, deep): later floors put more value deeper
    bandWeights: [[0.62, 0.28, 0.10], [0.42, 0.38, 0.20], [0.34, 0.40, 0.26], [0.24, 0.36, 0.40]],
    bandTypes: ['berry', 'lime', 'grape'],
    gummyR: 19,             // px    default puffer hit radius (drawn 64×53; forgiving)
    gummyBobAmp: 10,        // px    puffers bob more than shells (they "swim")
    gummyBobRate: 2.4,      // rad/s
    gummySpeed: [28, 46],   // px/s  slow, readable
    fishEvery: [2.5, 5.5],  // s     decorative fish
    fishSpeed: [55, 95],    // px/s
    fishSchool: [[1, 2], [1, 3], [2, 4], [2, 5]], // fish per spawn by floor (rooftop: little schools)
    maxFish: 8,
    firstZoneGrace: 10,     // s     no puffers in the first 10 s of level 0 (it teaches itself)
    zoneGrace: 4,           // s     every later floor also starts with a short puffer-free breather

    difficulty: {
      easy: {
        flakesNeeded: 8,               // Easy floors last ≈ 50 s
        sinkTerm: 190, riseTerm: 125,  // px/s  slow claw = easy to stop on a shell
        flakeR: 30, gummyR: 16,        // px    big shells, small puffers
        flakeEvery: [3.0, 4.4],        // s     shell spawn interval
        flakeSpeed: [30, 44],          // px/s  slow drift
        reelWidth: 0.38, reelWidthZone: 0.02, reelWidthMin: 0.30, // frac of meter
        perfect: 0.11,                 // frac  gold centre width
        needle: 0.5, needleZone: 0.04, // sweeps/s (one sweep = 0→1)
        stepsFull: 4,                  // good taps to land a shell from the deepest point
        maxSlips: 3,
        gummyEvery: 24, gummyMin: 10, gummyMax: 1, gummyMaxCap: 1, // s, s, alive, alive cap (one puffer at a time on Easy)
        gummyGrow: 0.85,               // × spawn interval per level (more puffers on later floors)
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
      maxCombo: 0, helperVisits: 0, helperTime: 0, helperShoos: 0, helperBonus: 0,
      byType: { berry: 0, lime: 0, grape: 0, gold: 0 }, zoneTimes: [] };
    this.taffy = { anim: 'idle', t: 0 };
    this.reel = { active: false, itemId: 0, needle: 0, dir: 1, speed: 0, zone: 0.5, width: 0.3, perfect: 0.08,
      stepPx: 40, slips: 0, maxSlips: this.diff.maxSlips, tug: 0, steps: 0, targetY: 0, u: 0, taps: 0 };
    // the current (world.wind is an alias of the same object; warn/warnDir/strength kept so old code is harmless)
    this.current = { value: 0, target: 0, dir: 1, period: 10, mul: 1, from: 0, blend: 1, warn: 0, warnDir: 1, strength: 1 };
    this.wind = this.current;
    this.helper = { state: 'off', t: 0, time: 0, x: -200, y: 0, prevX: -200, prevY: 0, vx: 0, vy: 0, visits: 0,
      side: -1, face: 1, wave: 0, enter: -1, reason: '', p0x: 0, p0y: 0 };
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
    this.helper.y = this.helper.prevY = L.waterTop + 60;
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
    var hp = this.helper;
    if (hp) {
      hp.x = hp.prevX = hp.state === 'off' ? -200 : mapX(hp.x);
      hp.y = hp.prevY = mapY(hp.y);
      hp.p0x = mapX(hp.p0x); hp.p0y = mapY(hp.p0y);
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
    if (first) {
      // a calm first view: one shell already drifting in, one fish
      this._spawnFlake(true);
      this._spawnFish(true);
    }
  };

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

  /** Swimmer x speed with the current; never below minOwnSpeed of its own speed, same sign.
   *  (it.boost: a puffer shooed by Inky hurries along.) */
  World.prototype.effVx = function (it) {
    var own = it.vx * (it.boost || 1);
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

  // ------------------------------------------------------------------ puffers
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
    this.helper.prevX = this.helper.x; this.helper.prevY = this.helper.y;
    for (i = 0; i < this.items.length; i++) { it = this.items[i]; it.prevX = it.x; it.prevY = it.y; }
    if (this.invuln > 0) this.invuln = M.max(0, this.invuln - h);
    this.taffy.t += h;
    if ((this.taffy.anim === 'happy' || this.taffy.anim === 'oops') && this.taffy.t > 1.2) this._setTaffy(this.phase === 'reel' ? 'reel' : 'idle');

    this._stepCurrent(h);
    if (this.phase === 'roam') this._stepHookRoam(h);
    else if (this.phase === 'reel') this._stepReel(h);
    else if (this.phase === 'snap') this._stepSnap(h);
    // 'over': the garden keeps living, the claw stays gone
    if (this.phase !== 'reel') this._stepSway(h);   // (reel steps sway itself before the shell follows)

    this._stepHelper(h);
    this._stepItems(h);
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
    var hk = this.hook, L = this.layout, d = this.diff;
    if (this._hangT > 0) {               // empty claw hangs in the hatch after a catch
      this._hangT -= h;
      hk.vy = 0;
      this._easeTilt(0, CONFIG.tiltRate, h);
      return;
    }
    var a, wasAbove = hk.y < L.waterTop;
    if (hk.y < L.waterTop) {
      a = CONFIG.airGravity;             // dangling in the hatch: free fall
    } else if (hk.holding) {
      var ks = CONFIG.sinkAccel / (d.sinkTerm * d.sinkTerm);
      a = CONFIG.sinkAccel - ks * hk.vy * M.abs(hk.vy);
    } else {
      var kr = CONFIG.riseAccel / (d.riseTerm * d.riseTerm);
      a = -CONFIG.riseAccel - kr * hk.vy * M.abs(hk.vy);
    }
    hk.vy += a * h;                      // semi-implicit Euler
    hk.y += hk.vy * h;
    if (wasAbove && hk.y >= L.waterTop) this._emit({ type: 'splash', x: hk.x, y: L.waterTop });
    if (hk.drop && (hk.y >= L.minHookY || (hk.y >= L.waterTop && hk.vy <= 0))) { hk.drop = false; this._safeT = CONFIG.dropSafe; }
    if (this._safeT > 0) this._safeT -= h;
    if (!hk.drop) {
      if (hk.y > L.maxHookY) {
        hk.y = L.maxHookY;
        hk.vy = hk.vy > CONFIG.limitRest ? -hk.vy * CONFIG.limitBounce : 0;
      } else if (hk.y < L.minHookY) {
        hk.y = L.minHookY;
        hk.vy = hk.vy < -CONFIG.limitRest ? -hk.vy * CONFIG.limitBounce : 0;
      }
    }
    var term = hk.vy >= 0 ? d.sinkTerm : d.riseTerm;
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
      this._comboUp();                   // may call Inky: the next zone is then already the wide one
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
    var pts = it ? CONFIG.points[it.type] || 0 : 0;
    var bonus = this.helping() ? CONFIG.helperBonus : 0;   // Inky's +10
    pts += bonus;
    this.stats.helperBonus += bonus;
    this._endReel();
    this.score += pts;
    this.totalFlakes++;
    this.flakesInZone++;
    this.stats.catches++;
    if (it) {
      this.stats.byType[it.type] = (this.stats.byType[it.type] || 0) + 1;
      it.state = 'caught';
      it.t = 0;
      it.fx0 = it.x; it.fy0 = L.waterTop - 4;
      it.y = it.fy0;
    }
    hk.y = L.waterTop - CONFIG.hangAbove;
    hk.vy = 0;
    hk.drop = true;
    this._hangT = CONFIG.hangTime;
    this._setTaffy('happy');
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
      it.vy = -this.rng.range(80, 100);                   // …and visibly floats up (it "floated away")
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
  };

  /** Jump to a level (debug / tests). Keeps score and lines. */
  World.prototype.gotoLevel = function (level) {
    if (this.phase === 'reel') this._endReel();
    for (var i = this.items.length - 1; i >= 0; i--) if (this.items[i].kind === 'gummy') this.items.splice(i, 1);
    this._startLevel(M.max(0, level | 0), false);
    this._emit({ type: 'levelUp', level: this.level, zone: this.zone });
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
    gm.vy = -CONFIG.puffRise;
    hk.holding = false;
    hk.lost = true;
    hk.vy = 30;                           // the cut hook sinks slowly while it fades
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
    for (i = items.length - 1; i >= 0; i--) {
      it = items[i];
      it.t += h;
      var remove = false;
      if (it.state === 'swim') {
        if (it.kind === 'gummy') this._shoo(it, h);
        if (it.leaving) it.vx = clamp(it.vx + (it.vx > 0 ? 1 : -1) * 220 * h, -CONFIG.leaveSpeed, CONFIG.leaveSpeed);
        it.vxEff = this.effVx(it);
        it.x += it.vxEff * h;
        it.phase += it.bobRate * h;
        it.y = it.by + M.sin(it.phase) * it.bobAmp;
        if ((it.vx > 0 && it.x > W + CONFIG.exitMargin) || (it.vx < 0 && it.x < -CONFIG.exitMargin)) remove = true;
      } else if (it.state === 'escape') {
        // bubble wriggles free: rises with buoyancy, drifts sideways (and with the current), slows in the water
        it.vy += -90 * h;
        it.vy *= M.exp(-0.5 * h);
        it.vx *= M.exp(-0.3 * h);
        it.x += (it.vx + push) * h + M.sin(it.t * 9) * 0.6;
        it.y += it.vy * h;
        if (it.y < L.waterTop + 8) { it.y = L.waterTop + 8; it.vy = 0; it.vx += (it.vx >= 0 ? 1 : -1) * 40 * h; }
        if (it.t > 3 || it.x < -CONFIG.exitMargin || it.x > W + CONFIG.exitMargin) remove = true;
      } else if (it.state === 'caught') {
        var k = clamp(it.t / CONFIG.catchFly, 0, 1);
        var bx = L.holeX + CONFIG.jarDX, by = L.surfaceY + CONFIG.jarDY;
        it.x = it.fx0 + (bx - it.fx0) * k;
        it.y = it.fy0 + (by - it.fy0) * k - M.sin(M.PI * k) * CONFIG.catchArc;
        if (k >= 1) remove = true;
      } else if (it.state === 'puffed') {
        it.puff = clamp(it.t / CONFIG.puffTime, 0, 1);
        it.r = it.r0 * (1 + 0.5 * it.puff);
        var go = it.t > CONFIG.puffTime ? 1 : 0.2;   // puff up first, then drift
        it.x += (it.vx + push * 0.6) * go * h;
        it.y = M.max(L.waterTop + it.r, it.y + it.vy * go * h + M.sin(it.t * 3) * 0.3);
        if (it.t > 7 || it.x < -CONFIG.exitMargin || it.x > W + CONFIG.exitMargin) remove = true;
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
      state: 'swim', t: 0, puff: 0, leaving: false, shooed: false, boost: 1 };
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
    var y = rng.range(L.minHookY + 16, L.maxHookY - 6);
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
        if (this.helping()) continue;                                                 // Inky keeps the line safe
        this._snap(it);
        return;
      }
      if (d2 < bestD) { bestD = d2; best = it; }
    }
    if (best) this._startReel(best);
  };

  // ------------------------------------------------------------------ combo + Inky the helper
  /** true while Inky's effects apply ('arrive' and 'help'). */
  World.prototype.helping = function () { var s = this.helper.state; return s === 'arrive' || s === 'help'; };

  World.prototype._comboUp = function () {
    this.combo++;
    if (this.combo > this.stats.maxCombo) this.stats.maxCombo = this.combo;
    this._emit({ type: 'combo', combo: this.combo });
    if (this.combo >= CONFIG.helperCombo && this.helper.state === 'off') this._helperArrive();
  };

  /** slip / escape / snap: the combo breaks and Inky (if here) swims off. */
  World.prototype._comboBreak = function () {
    var c = this.combo;
    this.combo = 0;
    if (c >= 2) this._emit({ type: 'comboBreak', combo: c });
    if (this.helping()) this._helperLeave('break');
  };

  /** Green zone width now (wider while Inky helps). */
  World.prototype._zoneWidth = function () {
    var w = this._reelWidth;
    return this.helping() ? M.min(CONFIG.helperZoneMax, M.max(w, w * CONFIG.helperZoneMul)) : w;
  };
  /** Inky came or went in the middle of a reel: resize the green zone around its centre, keep it on the meter. */
  World.prototype._refitZone = function () {
    var r = this.reel;
    if (!r.active) return;
    r.width = this._zoneWidth();
    r.perfect = M.min(this.diff.perfect, r.width * 0.5);
    var half = r.width / 2;
    r.zone = clamp(r.zone, half + CONFIG.zoneEdge, 1 - half - CONFIG.zoneEdge);
  };

  /** Which side of the claw Inky floats on: away from the reel meter (the meter sits right unless it doesn't fit). */
  World.prototype._helperSide = function () {
    return this.hook.x + CONFIG.meterSpan <= this.layout.width ? -1 : 1;
  };
  World.prototype._helperAnchor = function () {
    var L = this.layout, hk = this.hook, hp = this.helper;
    var x = hk.lost ? L.holeX : hk.x, y = hk.lost || hk.y < L.waterTop ? L.minHookY : hk.y;
    var ax = clamp(x + hp.side * CONFIG.helperDX, 40, L.width - 40);
    var ay = clamp(y - CONFIG.helperDY, L.waterTop + 36, M.max(L.waterTop + 36, L.floorY - 40));
    return [ax, ay];
  };

  World.prototype._helperArrive = function () {
    var hp = this.helper, L = this.layout;
    var wasOff = hp.state === 'off';
    hp.side = this._helperSide();
    var a = this._helperAnchor();
    if (wasOff) {
      // enter from the side edge nearest to the spot beside the claw
      hp.enter = a[0] < L.width / 2 ? -1 : 1;
      hp.x = hp.prevX = hp.enter < 0 ? -CONFIG.helperEdge : L.width + CONFIG.helperEdge;
      hp.y = hp.prevY = clamp(a[1] + 40, L.waterTop + 36, L.floorY - 30);
      hp.vx = hp.vy = 0;
    }
    hp.p0x = hp.x; hp.p0y = hp.y;      // the arc starts where Inky is (also when called back while leaving)
    hp.state = 'arrive';
    hp.t = 0;
    hp.time = CONFIG.helperTime;
    hp.wave = 0;
    hp.reason = '';
    hp.visits++;
    this.stats.helperVisits++;
    this._refitZone();
    this._emit({ type: 'helperArrive' });
  };

  World.prototype._helperLeave = function (reason) {
    var hp = this.helper;
    if (!this.helping()) return;
    hp.state = 'leave';
    hp.t = 0;
    hp.reason = reason;
    hp.p0x = hp.x; hp.p0y = hp.y;
    hp.enter = hp.side;                 // swims out on its own side (away from the meter), up toward the hatch level
    this.combo = 0;                      // the next visit needs 5 more good taps
    this._refitZone();
    this._emit({ type: 'helperLeave', reason: reason });
  };

  /** Debug / tests: Inky arrives now (or refreshes the visit). */
  World.prototype.forceHelper = function () {
    if (this.helping()) { this.helper.time = CONFIG.helperTime; return this.helper; }
    this._helperArrive();
    return this.helper;
  };

  /** Quadratic Bézier with an upward bulge: P0 → (mid, top − arc) → P2. */
  function arcPt(p0x, p0y, p2x, p2y, arc, e) {
    var cx = (p0x + p2x) / 2, cy = M.min(p0y, p2y) - arc, u = 1 - e;
    return [u * u * p0x + 2 * u * e * cx + e * e * p2x, u * u * p0y + 2 * u * e * cy + e * e * p2y];
  }

  /* Inky moves as a mass on a spring toward a goal point, so position AND velocity are always continuous:
   *  arrive: the goal runs along an arc from the side edge to the spot beside the claw (eased over 1.2 s);
   *  help:   the goal is the spot beside the claw + a gentle bob; a soft spring gives a floaty lag;
   *  leave:  the goal runs along an arc up and out of the screen (1.4 s), then 'off'. */
  World.prototype._stepHelper = function (h) {
    var hp = this.helper, L = this.layout;
    if (hp.state === 'off') return;
    hp.t += h;
    if (this.phase === 'over' && this.helping()) this._helperLeave('over');
    var gx, gy, w0, z, a, p, e;
    if (hp.state === 'arrive' || hp.state === 'help') {
      hp.time = M.max(0, hp.time - h);
      this.stats.helperTime += h;
      if (hp.state === 'help') {
        var ns = this._helperSide();
        if (ns !== hp.side) hp.side = ns;   // the spring swims Inky round smoothly
      }
    }
    if (hp.state === 'arrive') {
      a = this._helperAnchor();
      e = easeInOutSine(clamp(hp.t / CONFIG.helperArrive, 0, 1));
      p = arcPt(hp.p0x, hp.p0y, a[0], a[1], CONFIG.helperArc, e);
      gx = p[0]; gy = p[1]; w0 = CONFIG.helperPathOmega; z = 1;
      if (hp.t >= CONFIG.helperArrive) { hp.state = 'help'; hp.t = 0; }
    } else if (hp.state === 'help') {
      a = this._helperAnchor();
      gx = a[0]; gy = a[1] + M.sin(this.time * CONFIG.helperBobRate) * CONFIG.helperBob;
      w0 = CONFIG.helperOmega; z = CONFIG.helperZeta;
      if (hp.time <= 0) this._helperLeave('time');
    } else {   // leave
      var ex = hp.enter < 0 ? -CONFIG.helperEdge - 60 : L.width + CONFIG.helperEdge + 60;
      e = easeInOutSine(clamp(hp.t / CONFIG.helperLeave, 0, 1));
      p = arcPt(hp.p0x, hp.p0y, ex, L.waterTop + 40, CONFIG.helperArc * 0.5, e);
      gx = p[0]; gy = p[1]; w0 = CONFIG.helperPathOmega; z = 1;
      hp.wave = hp.t < CONFIG.helperWave ? 1 : 0;
      if (hp.t >= CONFIG.helperLeave) {
        hp.state = 'off'; hp.t = 0; hp.wave = 0; hp.vx = hp.vy = 0;
        hp.x = hp.prevX = ex; hp.y = hp.prevY = L.waterTop + 40;
        if (this.combo >= CONFIG.helperCombo) this._helperArrive();
        return;
      }
    }
    // semi-implicit Euler spring (stable for ω·h ≪ 1: 10 · 1/120 ≈ 0.08)
    hp.vx += (w0 * w0 * (gx - hp.x) - 2 * z * w0 * hp.vx) * h;
    hp.vy += (w0 * w0 * (gy - hp.y) - 2 * z * w0 * hp.vy) * h;
    hp.x += hp.vx * h;
    hp.y += hp.vy * h;
    if (hp.state === 'help') hp.y = clamp(hp.y, L.waterTop + 30, L.floorY - 30);   // stays in the water
    if (M.abs(hp.vx) > 30) hp.face = hp.vx > 0 ? 1 : -1;
    else if (hp.state === 'help') hp.face = this.hook.x >= hp.x ? 1 : -1;     // resting: looks at the claw
  };

  /** Shoo puffers near the claw while Inky helps (called per puffer in _stepItems). */
  World.prototype._shoo = function (it, h) {
    var hk = this.hook, act = false;
    if (this.helping() && !it.leaving && !hk.lost) {
      var dx = it.x - hk.x, dy = it.y - hk.y;
      act = dx * dx + dy * dy < CONFIG.helperShooR * CONFIG.helperShooR;
    }
    if (act) {
      if (!it.shooed) { it.shooed = true; this.stats.helperShoos++; this._emit({ type: 'helperShoo', item: it }); }
      var away = it.by >= hk.y ? 1 : -1;
      var L = this.layout;
      if (away > 0 && it.by > L.maxHookY - 4) away = -1;          // no room below: turn up instead
      else if (away < 0 && it.by < L.minHookY + 4) away = 1;
      it.vy += (away * CONFIG.shooSpeed - it.vy) * (1 - M.exp(-CONFIG.shooRate * h));
      it.boost += (CONFIG.shooBoost - it.boost) * (1 - M.exp(-CONFIG.shooRate * h));
    } else if (it.vy !== 0) {
      it.vy *= M.exp(-CONFIG.shooRelax * h);
      if (M.abs(it.vy) < 0.05) it.vy = 0;
    }
    if (it.vy !== 0) {
      var Ly = this.layout;
      it.by = clamp(it.by + it.vy * h, Ly.minHookY, Ly.maxHookY);
    }
  };

  // ------------------------------------------------------------------ helpers for main / tests
  World.prototype.getState = function () {
    var hp = this.helper;
    return {
      time: this.time, phase: this.phase, level: this.level, zone: this.zone, loop: this.loop,
      score: this.score, lines: this.lines, flakesInZone: this.flakesInZone, flakesNeeded: this.flakesNeeded,
      totalFlakes: this.totalFlakes, perfects: this.perfects, difficulty: this.difficulty,
      hookX: this.hook.x, hookY: this.hook.y, items: this.items.length,
      current: this.current.value, combo: this.combo, maxCombo: this.stats.maxCombo,
      helper: hp.state, helperTime: hp.time, helperX: hp.x, helperY: hp.y, helperVisits: hp.visits, shoos: this.stats.helperShoos
    };
  };

  PR.CONFIG = CONFIG;
  PR.World = World;
})(window.PR = window.PR || {});
