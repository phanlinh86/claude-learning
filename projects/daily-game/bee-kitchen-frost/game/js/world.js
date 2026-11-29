/* Bizzy's Frosty Kitchen — BKF.CONFIG, BKF.DIFFICULTY, BKF.LEVELS, BKF.ARENA/MAKER/SPOUT/SPAWN, BKF.World
 * Headless, deterministic simulation (no DOM). Contract: docs/DESIGN.md §5. Tuning notes: docs/MECHANICS.md.
 *
 *   const w = new BKF.World({ seed, difficulty: 'easy'|'normal'|'hard', level: 0, config: {} });
 *   w.setTarget(x, y) / w.clearTarget() / w.setAxis(ax, ay)
 *   w.update(dt); w.drainEvents(); w.getState(); w.gotoLevel(i); w.alpha
 *
 * ============================== CONVENTIONS ==============================
 *  Units: logical px on the 960×540 stage, seconds, radians. y grows DOWN.
 *  Every entity's (x, y) is its GROUND point (shadow centre). Airborne things have z (px above the ground,
 *  up = +z); the renderer draws them at y − z with a shadow at y. Bizzy always flies (z ≈ hoverZ).
 *  update(dt) runs fixed sub-steps of CONFIG.step (1/120 s) with an accumulator; `alpha` = leftover / step
 *  for render interpolation: drawX = prevX + (x − prevX) · alpha (same for y and z).
 *  All collisions are circles on the ground plane. Results depend only on the seed and on the sub-step at
 *  which input arrives, so the same seed + the same input stream = the same game.
 * ========================================================================
 */
(function (BKF) {
  'use strict';

  var TAU = Math.PI * 2;

  /* ---------------- stage geometry (DESIGN §2) ---------------- */
  var ARENA = { x: 40, y: 92, w: 880, h: 420 };          // where ground points may be
  var MAKER = { x: 480, y: 330 };                        // Frostie's base centre (sprite anchor)
  var MAKER_COLLIDER = { x: 480, y: 305, r: 78 };        // solid circle
  var SPOUT = { x: 480, y: 196 };                        // screen point where flakes / frosty puffs leave
  var SPAWN = { x: 480, y: 470 };                        // Bizzy's start, below the maker

  /* Prop colliders relative to the prop's ground point. */
  var PROP_COLLIDERS = {
    jar: { dy: -8, r: 18 },
    cube: { dy: -16, r: 28 },
    bun: { dy: -18, r: 28 }
  };

  var ZONES = ['counter', 'fridge', 'freezer', 'icebox'];

  /* ---------------- tunables ---------------- */
  var CONFIG = {
    // --- timing
    step: 1 / 120,          // s; fixed simulation sub-step (smooth, deterministic, cheap)
    maxDt: 0.25,            // s; largest dt accepted per update() (tab-out guard; speed ×8 at 30 fps still fits)
    introTime: 1.2,         // s; zone banner. Bizzy may fly, nothing else moves or spawns
    clearTime: 2.6,         // s; celebration: leftover flakes fly to Bizzy, jellies doze, then next zone

    // --- Bizzy (the bee): flight
    bizzyR: 18,             // px; collider radius of her ground point (≈ half her 36 px body at 72 px drawn)
    accel: 1800,            // px/s²; towards the wanted velocity: 0 → 230 px/s in ≈ 0.13 s
    brake: 1100,            // px/s²; with no input: 230 → 0 in ≈ 0.21 s, ≈ 24 px of glide (panda: 1900, 14 px)
    arriveR: 6,             // px; pointer-follow stops inside this
    arriveSafety: 0.85,     // ×; fraction of the braking distance used by the arrive profile (no overshoot)
    faceDeadZone: 25,       // px/s; |vx| needed to turn around (no flicker when flying straight up/down)
    walkMin: 20,            // px/s; below this Bizzy is 'idle' (hovering on the spot)
    hoverZ: 26,             // px; flight height of her body above the shadow
    hoverBob: 4,            // px; bob amplitude
    hoverHz: 1.6,           // Hz; bob frequency (a slow breathing hover, not a jitter)
    hoverEase: 9,           // 1/s; base height follows its target with this rate (dips, take-off after a nap)
    sleepEase: 2.2,         // 1/s; …and when she settles down for a nap (≈ 1 s to the ground)
    catchDip: 7,            // px; she dips this much when she grabs a flake …
    dipRate: 6,             // 1/s; … and the dip decays exponentially (back up in ≈ 0.5 s)
    flapHz: 5,              // wing-beat cycles/s while hovering (`walk` grows by this per second) …
    flapHzMove: 4,          // … plus this at full speed (9 cycles/s flying flat out)
    beatTick: 0.25,         // s; a `step` event (wing-beat tick) this often while moving
    bankAcc: 2200,          // px/s²; horizontal acceleration that gives a full lean (bank = ±1)
    bankEase: 10,           // 1/s; bank follows its target with this rate (no twitching)
    happyTime: 0.45,        // s; arms-up after catching a flake
    hurtTime: 0.8,          // s; dizzy after a pinch (input ignored while the knock-back slides out)
    knockBack: 260,         // px/s; push away from the jelly on a pinch
    hurtBrake: 800,         // px/s²; friction during the knock-back → ≈ 42 px slide
    invulnTime: 2.5,        // s; safe blink after a pinch
    hitForgive: 10,         // px; jelly and Bizzy must overlap this much before a pinch (kind hitbox for kids)
    steerPad: 4,            // px; extra clearance when Bizzy auto-steers around an obstacle towards the finger

    // --- shield bubble (the twist)
    shieldEvery: 10,        // caught flakes per shield (counted across the whole run)
    shieldBonus: 25,        // pts for a 10th flake while a shield is already up
    shieldReach: 14,        // px; with the bubble on, a jelly pops it this far outside Bizzy's collider
    shieldInvuln: 1.0,      // s; safe time after the bubble pops (enough to fly clear of the jelly)
    shieldKnock: 150,       // px/s; Bizzy's little push on a block (no hurt state, she keeps control)
    shieldJellyKnock: 320,  // px/s; the jelly is bounced back hard (≈ 64 px slide with jellyFriction 5)

    // --- flakes (flutter model, docs/MECHANICS.md §4)
    pickR: 40,              // px; (playtest: was 34 — small kids stopped just beside flakes) Bizzy's ground point within this of a flake's ground point = caught (generous)
    catchZ: 70,             // px; a flake is catchable below this height (Bizzy flies at ≈ 26)
    airZ: 8,                // px; a catch at z ≥ this is an "air catch" (`flake.air`)
    fallV: 62,              // px/s; terminal fall speed of a snowflake (linear drag: vz → −fallV)
    dragZ: 3.0,             // 1/s; vertical drag rate (reaches 95 % of terminal speed in 1 s)
    dragXY: 0.9,            // 1/s; horizontal drag rate (the outward puff slows down, flakes drift in)
    swayAmp: [12, 20],      // px; pendulum sway amplitude (screen x)
    swayHz: [0.7, 0.9],     // Hz; sway frequency
    swayRise: 0.6,          // s; time constant for the sway to build up (it starts once drag wins)
    spinRate: [-0.9, 0.9],  // rad/s; slow rotation while falling
    spinTilt: 0.35,         // rad; extra tilt that follows the swing (tilts most mid-swing, like a leaf)
    g: 900,                 // px/s²; gravity for the honey pot's hop (it is heavy, no drag)
    spoutZ: 134,            // px; spout height above MAKER's ground point (330 − 196)
    blowVz: [110, 170],     // px/s; upward puff out of the spout → rises ≈ 15–35 px before it slows and falls
    landMin: 120,           // px; landing distance from MAKER, min
    landMax: 300,           // px; … max (always inside ARENA, off obstacles)
    popZ: 70,               // px; pop-up flakes appear this high and flutter straight down (≈ 1.5 s)
    popDelay: 3.6,          // s; between two pop-ups (the field refills gently)
    flakeSpacing: 56,       // px; min distance between two flakes
    flakeEdge: 26,          // px; flakes land this far inside ARENA (> swayAmp: the sway never leaves ARENA)
    flakeTop: 116,          // px; min ground y of a flake (keeps it well clear of the HUD band, y < 92)
    flakeFromBizzy: 150,    // px; pop-ups appear at least this far from Bizzy (she has to fly for them)
    flakeFromJelly: 60,     // px; … and from jellies
    flakeFromObstacle: 60,  // px; … and from obstacle collider edges (pop-ups); maker flakes use flakeObsPad
    flakeObsPad: 26,        // px; maker-flake landing spot clearance from collider edges (reachable)
    extraFlakes: 4,         // never more flakes on the field than the level still needs + this
    blinkTime: 2,           // s; renderer shrinks a ground flake in its last 2 s (reads life − age)
    clearFly: 520,          // px/s; leftover flakes fly to Bizzy during 'clear'

    // --- maker (Frostie)
    rumbleTime: 0.9,        // s; warning hum/wobble before a blow
    blowCount: [2, 4],      // flakes per blow (inclusive)
    blowJitter: 0.2,        // ±20 % on the blow interval
    firstBlow: 0.55,        // × interval; the first blow of a zone comes a bit sooner
    puffTime: 0.6,          // s; `maker.puffT` after a blow (renderer: squash + glow)

    // --- jellies
    jellyR: 16,             // px; collider radius (56×45 sprite)
    jellyAccel: 700,        // px/s²; quick little starts/stops
    jellyCapFrac: 0.5,      // jellies never exceed 0.5 × Bizzy's speed (always escapable)
    jellySepDist: 46,       // px; jellies push apart inside this
    jellyEnterTime: 0.9,    // s; wobbling in from the rim (harmless)
    jellyFirstDelay: 0.6,   // s; after 'go' the first jelly enters
    jellyGap: 2.5,          // s; between jelly entries
    jellySpawnMin: 300,     // px; entry point at least this far from Bizzy (when possible)
    jellyStride: 40,        // px per hop (each hop kicks the squash spring)
    chaseTime: [3, 6],      // s; a chase spell
    wanderTime: [2, 4],     // s; a wander spell
    wanderMul: 0.7,         // × speed while wandering
    wobble: 0.2,            // sideways weave amplitude (fraction of the forward direction)
    wobbleHz: 1.2,          // Hz; sideways weave frequency
    squashHz: 2.4,          // Hz; natural frequency of the jelly's squash spring
    squashDamp: 0.3,        // damping ratio (< 1: it jiggles a few times after a kick)
    squashGain: 0.5,        // spring rest offset per unit of (speed change / jellyAccel): speeding up stretches
    squashHop: 6,           // 1/s; squash velocity kick at every hop (−: lands squashed, rebounds tall)
    squashBump: 9,          // 1/s; kick when it is knocked back (a big slump)
    dizzyTime: 1.5,         // s; a jelly stops after a pinch / shield bounce
    afterPinchAway: 300,    // px; then it wanders off to a spot at least this far from Bizzy (no pinch chains)
    jellyKnock: 140,        // px/s; the jelly is pushed back after a pinch
    jellyFriction: 5,       // 1/s; exponential velocity decay while dizzy
    steerPadJelly: 6,       // px; obstacle clearance when jellies steer around props

    // --- score / bonuses
    flakeBase: 10,          // points per flake
    flakeStep: 2,           // + per combo step
    flakeMaxCombo: 10,      // combo bonus caps at +20
    clearBonus: 50,         // zone finished
    perfectBonus: 50,       // … without losing a heart
    honeyLife: 14           // s; a honey pot waits this long
  };

  /* Difficulty presets (zone index 0 counter … 3 icebox). Retuned for flight + shield (docs/MECHANICS.md §2). */
  var DIFFICULTY = {
    easy: {
      hearts: 5,
      speed: 230,                       // px/s Bizzy max speed
      jellySpeed: [34, 38, 42, 46],     // px/s (≈ 1/6 – 1/5 of Bizzy)
      jellies: [1, 1, 1, 2],
      goal: [12, 14, 16, 18],           // flakes in the song
      blow: [9, 8, 8, 7],               // s between blows
      flakesOnField: 3,                 // pop-up flakes kept on the floor
      flakeLife: 20,                    // s a resting flake waits before it melts (playtest: was 14)
      comboWindow: 6,                   // s to keep a chain going (small kids fly slowly)
      chaseFrac: 0.2,                   // probability a jelly's next spell is a chase (else wander)
      honeyEvery: [8, 12],              // s between honey chances (only while a heart is missing)
      wanderPinch: false,               // a wandering jelly only bumps Bizzy aside; only a chasing one pinches
      loopJellies: 0                    // extra jellies per loop (none on Easy)
    },
    normal: {
      hearts: 3, speed: 230,
      jellySpeed: [50, 58, 66, 74], jellies: [1, 1, 2, 3], goal: [24, 26, 28, 30], blow: [9, 8, 8, 7],
      flakesOnField: 2, flakeLife: 11, comboWindow: 2.6, chaseFrac: 0.5, honeyEvery: [18, 26], wanderPinch: true, loopJellies: 1
    },
    hard: {
      hearts: 3, speed: 235,
      jellySpeed: [70, 80, 90, 100], jellies: [2, 2, 3, 4], goal: [24, 26, 28, 30], blow: [8, 7, 7, 6],
      flakesOnField: 2, flakeLife: 9, comboWindow: 2.2, chaseFrac: 0.6, honeyEvery: [22, 32], wanderPinch: true, loopJellies: 1
    }
  };

  /* Prop layouts per zone. Rules (checked by tests/unit/run.js): inside ARENA with ≥ 44 px between a
   * collider and the ARENA edge (Bizzy is 36 px wide), ground points ≥ 110 px apart, collider ≥ 110 px from
   * the maker circle's edge, ≥ 110 px from SPAWN, jars at y ≥ 190 (their tops stay under the HUD). */
  var LEVELS = [
    { zone: 'counter', props: [
      { kind: 'jar', x: 170, y: 200 }, { kind: 'cube', x: 790, y: 190 }, { kind: 'bun', x: 230, y: 440 }
    ] },
    { zone: 'fridge', props: [
      { kind: 'jar', x: 150, y: 190 }, { kind: 'cube', x: 760, y: 196 }, { kind: 'jar', x: 820, y: 410 },
      { kind: 'bun', x: 250, y: 430 }
    ] },
    { zone: 'freezer', props: [
      { kind: 'jar', x: 130, y: 300 }, { kind: 'cube', x: 300, y: 190 }, { kind: 'cube', x: 820, y: 250 },
      { kind: 'bun', x: 700, y: 440 }, { kind: 'bun', x: 260, y: 450 }
    ] },
    { zone: 'icebox', props: [
      { kind: 'cube', x: 180, y: 210 }, { kind: 'jar', x: 770, y: 200 }, { kind: 'bun', x: 150, y: 420 },
      { kind: 'jar', x: 320, y: 440 }, { kind: 'cube', x: 800, y: 420 }
    ] }
  ];

  /* ---------------- small helpers ---------------- */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hyp(x, y) { return Math.sqrt(x * x + y * y); }
  function merge(dst) {
    for (var i = 1; i < arguments.length; i++) {
      var s = arguments[i];
      if (s) for (var k in s) if (Object.prototype.hasOwnProperty.call(s, k)) dst[k] = s[k];
    }
    return dst;
  }

  /* Obstacle list for a level: props + the maker, as { kind, x, y, cx, cy, r }. */
  function buildObstacles(levelIndex) {
    var L = LEVELS[((levelIndex % 4) + 4) % 4], out = [];
    out.push({ kind: 'maker', x: MAKER.x, y: MAKER.y, cx: MAKER_COLLIDER.x, cy: MAKER_COLLIDER.y, r: MAKER_COLLIDER.r });
    for (var i = 0; i < L.props.length; i++) {
      var p = L.props[i], c = PROP_COLLIDERS[p.kind];
      out.push({ kind: p.kind, x: p.x, y: p.y, cx: p.x, cy: p.y + c.dy, r: c.r });
    }
    return out;
  }

  /* Steering around circles: unit direction from `e` towards (tx, ty) that bends around the first
   * obstacle blocking the straight line (aims at the tangent point of the circle grown by rad + pad).
   * The chosen side is remembered on e._side so it does not flip-flop when the target is right behind. */
  function steerAround(e, tx, ty, rad, pad, obstacles) {
    var dx = tx - e.x, dy = ty - e.y, dist = hyp(dx, dy);
    if (dist < 1e-6) return { x: 0, y: 0 };
    var ux = dx / dist, uy = dy / dist, best = null, bestT = Infinity, bestCross = 0, i;
    for (i = 0; i < obstacles.length; i++) {
      var o = obstacles[i], R = o.r + rad + pad;
      if (hyp(tx - o.cx, ty - o.cy) < R) continue;         // target sits on/in it: just go up to it
      var cx = o.cx - e.x, cy = o.cy - e.y, t = cx * ux + cy * uy;
      if (t <= -R * 0.2 || t - R > dist) continue;           // behind us or beyond the target
      var cross = cx * uy - cy * ux;                         // signed distance of the centre from the line
      if (Math.abs(cross) >= R) continue;                    // the line misses it
      if (t < bestT) { bestT = t; best = o; bestCross = cross; }
    }
    if (!best) { e._side = 0; return { x: ux, y: uy }; }
    var bx = best.cx - e.x, by = best.cy - e.y, D = hyp(bx, by), RR = best.r + rad + pad;
    var side = bestCross >= 0 ? 1 : -1;
    if (e._side && Math.abs(bestCross) < RR * 0.35) side = e._side;      // keep the side we already chose
    e._side = side;
    var a = Math.atan2(by, bx);
    var off = D > RR ? Math.asin(RR / D) : Math.PI / 2 + Math.min(0.5, (RR - D) / RR);
    return { x: Math.cos(a + side * off), y: Math.sin(a + side * off) };
  }

  /* Push a circle (e, radius r) out of every obstacle; remove the inward part of its velocity (slide). */
  function collide(e, r, obstacles) {
    for (var pass = 0; pass < 2; pass++) {
      for (var i = 0; i < obstacles.length; i++) {
        var o = obstacles[i], dx = e.x - o.cx, dy = e.y - o.cy, d = hyp(dx, dy), min = o.r + r;
        if (d >= min) continue;
        var nx, ny;
        if (d < 1e-6) { nx = 0; ny = 1; } else { nx = dx / d; ny = dy / d; }
        e.x = o.cx + nx * min; e.y = o.cy + ny * min;
        var vn = e.vx * nx + e.vy * ny;
        if (vn < 0) { e.vx -= vn * nx; e.vy -= vn * ny; }
      }
    }
  }

  /* Keep a circle's ground point inside ARENA inset by r; walls slide (normal velocity removed). */
  function clampArena(e, r) {
    var x0 = ARENA.x + r, x1 = ARENA.x + ARENA.w - r, y0 = ARENA.y + r, y1 = ARENA.y + ARENA.h - r;
    if (e.x < x0) { e.x = x0; if (e.vx < 0) e.vx = 0; }
    if (e.x > x1) { e.x = x1; if (e.vx > 0) e.vx = 0; }
    if (e.y < y0) { e.y = y0; if (e.vy < 0) e.vy = 0; }
    if (e.y > y1) { e.y = y1; if (e.vy > 0) e.vy = 0; }
  }

  /* Move velocity (vx, vy) towards (wx, wy) by at most a·dt (constant-acceleration approach). */
  function approach(e, wx, wy, a, dt) {
    var dvx = wx - e.vx, dvy = wy - e.vy, dv = hyp(dvx, dvy), m = a * dt;
    if (dv > m) { dvx *= m / dv; dvy *= m / dv; }
    e.vx += dvx; e.vy += dvy;
  }

  /* ---------------- flutter model (closed form, so landing spots are exact) ----------------
   * Vertical: dvz/dt = −k·(vz + V)  (gravity balanced by linear drag at terminal speed V)
   *   vz(t) = −V + (vz0 + V)·e^(−kt);   z(t) = z0 − V·t + (vz0 + V)·(1 − e^(−kt)) / k
   * Horizontal (drag kh): displacement(t) = D · (1 − e^(−kh·t)) / (1 − e^(−kh·T))  → exactly D at t = T.
   * Sway: s(t) = A · sin(ω(t − T)) · (1 − e^(−t/τ))  → 0 at t = 0 and at touchdown t = T. */
  function fallZ(z0, vz0, V, k, t) { return z0 - V * t + (vz0 + V) * (1 - Math.exp(-k * t)) / k; }
  function fallVz(vz0, V, k, t) { return -V + (vz0 + V) * Math.exp(-k * t); }
  function fallTime(z0, vz0, V, k) {
    var lo = vz0 > 0 ? Math.log(1 + vz0 / V) / k : 0;        // apex time (z is decreasing after it)
    var hi = (z0 + Math.max(0, vz0 + V) / k) / V + 0.01;       // z(hi) < 0 for sure
    for (var i = 0; i < 60; i++) { var m = (lo + hi) / 2; if (fallZ(z0, vz0, V, k, m) > 0) lo = m; else hi = m; }
    return hi;
  }

  /* ================================ World ================================ */
  function World(opts) {
    opts = opts || {};
    this.opts = opts;
    this.difficulty = DIFFICULTY[opts.difficulty] ? opts.difficulty : 'normal';
    this.cfg = merge({}, CONFIG, opts.config);
    this.diff = merge({}, DIFFICULTY[this.difficulty], opts.diff);
    this.seed = opts.seed !== undefined && opts.seed !== null ? opts.seed : 1;
    this.startLevel = opts.level | 0;
    this.alpha = 0;
    this.reset();
  }

  World.CONFIG = CONFIG;

  World.prototype.reset = function () {
    var root = BKF.RNG(this.seed), c = this.cfg;
    this.rng = root.fork('world');          // spawns, landing spots, kinds, flutter
    this.crng = root.fork('jellies');       // jelly moods (separate stream: jelly AI never shifts flake spawns)
    this._acc = 0;
    this.alpha = 0;
    this._events = [];
    this._nid = 0; this._cid = 0;
    this.t = 0;
    this.score = 0;
    this.maxHearts = this.diff.hearts;
    this.hearts = this.maxHearts;
    this.comboWindow = this.diff.comboWindow;
    this.stats = { flakes: 0, makerFlakes: 0, airCatches: 0, pinches: 0, honeys: 0, levelsCleared: 0, perfectLevels: 0,
      bestCombo: 0, distance: 0, shields: 0, blocks: 0, shieldBonus: 0 };
    this.bubble = { on: false, t: 0, popT: 99 };
    this.toShield = 0;
    this.target = null;
    this.axis = { x: 0, y: 0 };
    this.bizzy = { x: SPAWN.x, y: SPAWN.y, z: c.hoverZ, prevX: SPAWN.x, prevY: SPAWN.y, prevZ: c.hoverZ, vx: 0, vy: 0,
      face: 1, bank: 0, state: 'idle', stateT: 0, walk: 0, r: c.bizzyR, _zb: c.hoverZ, _dip: 0, _beat: 0 };
    this._lastKind = -1;
    this._setupLevel(this.startLevel);
  };

  World.prototype._emit = function (type, data) {
    var e = { type: type };
    if (data) for (var k in data) e[k] = data[k];
    this._events.push(e);
  };

  World.prototype.drainEvents = function () { var e = this._events; this._events = []; return e; };

  World.prototype._setupLevel = function (level) {
    var c = this.cfg, d = this.diff;
    this.level = level;
    this.zone = level % 4;
    this.loop = Math.floor(level / 4);
    this.goal = d.goal[this.zone] + 2 * this.loop;
    this.got = 0;
    this.combo = 0; this.comboT = 0;
    this.invulnT = 0;
    this.phase = 'intro'; this.phaseT = 0;
    this.flakes = []; this.jellies = []; this.honey = null;
    this.obstacles = buildObstacles(level);
    this.jellySpeed = Math.min(d.jellySpeed[this.zone] * Math.min(1.35, Math.pow(1.1, this.loop)), c.jellyCapFrac * d.speed);
    this._jelliesLeft = d.jellies[this.zone] + Math.min(2, (d.loopJellies || 0) * Math.max(0, this.loop - 1));   // loops 3+: one more jelly per loop (max +2)
    this._jellyTimer = c.jellyFirstDelay;
    this._popTimer = 0.2;
    this._honeyT = this.rng.range(d.honeyEvery[0], d.honeyEvery[1]);
    this._lostHeart = false;
    this._blowN = 0;
    var iv = d.blow[this.zone];
    this.maker = { rumbleT: 0, next: iv * c.firstBlow, puffT: 0 };
    var T = this.bizzy;
    T.x = T.prevX = SPAWN.x; T.y = T.prevY = SPAWN.y; T.vx = T.vy = 0; T.bank = 0; T.state = 'idle'; T.stateT = 0;
    this.target = null;
    this._emit('intro', { level: level, zone: this.zone });
  };

  World.prototype.gotoLevel = function (i) {
    i = Math.max(0, i | 0);
    this._acc = 0;
    this._setupLevel(i);
  };

  /* ---------------- input ---------------- */
  World.prototype.setTarget = function (x, y) { this.target = { x: +x, y: +y }; };
  World.prototype.clearTarget = function () { this.target = null; };
  World.prototype.setAxis = function (ax, ay) {
    ax = clamp(+ax || 0, -1, 1); ay = clamp(+ay || 0, -1, 1);
    var m = hyp(ax, ay);
    if (m > 1) { ax /= m; ay /= m; }                    // diagonals are not faster
    this.axis = { x: ax, y: ay };
  };

  /* ---------------- main loop ---------------- */
  World.prototype.update = function (dt) {
    if (!(dt > 0)) return;
    var step = this.cfg.step;
    this._acc += Math.min(dt, this.cfg.maxDt);
    while (this._acc >= step) { this._acc -= step; this._step(step); }
    this.alpha = this._acc / step;
  };

  World.prototype._savePrev = function () {
    var T = this.bizzy, i, e;
    T.prevX = T.x; T.prevY = T.y; T.prevZ = T.z;
    for (i = 0; i < this.jellies.length; i++) { e = this.jellies[i]; e.prevX = e.x; e.prevY = e.y; }
    for (i = 0; i < this.flakes.length; i++) { e = this.flakes[i]; e.prevX = e.x; e.prevY = e.y; e.prevZ = e.z; }
    if (this.honey) { e = this.honey; e.prevX = e.x; e.prevY = e.y; e.prevZ = e.z; }
  };

  World.prototype._step = function (dt) {
    var c = this.cfg;
    this._savePrev();
    this.t += dt;
    this.phaseT += dt;
    if (this.maker.puffT > 0) this.maker.puffT = Math.max(0, this.maker.puffT - dt);
    this.bubble.popT += dt;
    if (this.bubble.on) this.bubble.t += dt;

    if (this.phase === 'intro') {
      this._moveBizzy(dt, true);
      if (this.phaseT >= c.introTime) { this.phase = 'playing'; this.phaseT = 0; this._emit('go'); }
      return;
    }
    if (this.phase === 'playing') {
      if (this.invulnT > 0) this.invulnT = Math.max(0, this.invulnT - dt);
      if (this.comboT > 0) {
        this.comboT -= dt;
        if (this.comboT <= 0) this._endCombo();
      }
      this._moveBizzy(dt, true);
      this._spawnJellies(dt);
      this._updateJellies(dt);
      this._updateFlakes(dt);
      this._updateHoney(dt);
      this._pickups();
      if (this.phase !== 'playing') return;              // the song just finished
      this._pinches();
      if (this.phase !== 'playing') return;              // last heart lost
      this._updateMaker(dt);
      this._spawnPops(dt);
      return;
    }
    if (this.phase === 'clear') {
      this._moveBizzy(dt, false);
      this._updateJellies(dt);
      this._clearFlakesFly(dt);
      if (this.phaseT >= c.clearTime) {
        var next = this.level + 1;
        this._emit('levelUp', { level: next, zone: next % 4 });
        this._setupLevel(next);
      }
      return;
    }
    // 'over': Bizzy naps, the world rests
    this._moveBizzy(dt, false);
  };

  /* ---------------- Bizzy ---------------- */
  World.prototype._moveBizzy = function (dt, canInput) {
    var T = this.bizzy, c = this.cfg, sp = this.diff.speed, wx = 0, wy = 0, acc = c.brake;
    T.stateT += dt;
    if (T.state === 'hurt') {
      acc = c.hurtBrake;                                   // knock-back slides out with friction
    } else if (canInput && T.state !== 'sleep') {
      var ax = this.axis.x, ay = this.axis.y;
      if (ax !== 0 || ay !== 0) {
        wx = ax * sp; wy = ay * sp; acc = c.accel;          // keyboard wins while held
      } else if (this.target) {
        var dx = this.target.x - T.x, dy = this.target.y - T.y, d = hyp(dx, dy);
        if (d > c.arriveR) {
          var dir = steerAround(T, this.target.x, this.target.y, T.r, c.steerPad, this.obstacles);
          // arrive: never faster than what the (soft) brake can stop before the target → no overshoot
          var vmax = Math.min(sp, Math.sqrt(2 * c.brake * c.arriveSafety * (d - c.arriveR)));
          wx = dir.x * vmax; wy = dir.y * vmax; acc = c.accel;
        }
      }
    }
    var vx0 = T.vx;
    approach(T, wx, wy, acc, dt);
    // bank: eased lean from the horizontal (screen-lateral) acceleration; braking flares back
    var bankT = clamp((T.vx - vx0) / dt / c.bankAcc, -1, 1);
    if (T.state === 'sleep') bankT = 0;
    T.bank += (bankT - T.bank) * Math.min(1, c.bankEase * dt);
    var ox = T.x, oy = T.y;
    T.x += T.vx * dt; T.y += T.vy * dt;
    collide(T, T.r, this.obstacles);
    clampArena(T, T.r);
    var moved = hyp(T.x - ox, T.y - oy), speed = hyp(T.vx, T.vy);
    this.stats.distance += moved;
    // hover height: base eases to hoverZ (or 0 asleep), minus the catch dip; the bob fades with the base
    T._dip *= Math.exp(-c.dipRate * dt);
    var sleeping = T.state === 'sleep';
    var zt = sleeping ? 0 : c.hoverZ - T._dip;
    T._zb += (zt - T._zb) * Math.min(1, (sleeping ? c.sleepEase : c.hoverEase) * dt);
    T.z = Math.max(0, T._zb + c.hoverBob * Math.sin(TAU * c.hoverHz * this.t) * clamp(T._zb / c.hoverZ, 0, 1));
    // wings: flap phase always runs while awake, faster when moving; wing-beat ticks while moving
    if (!sleeping) {
      T.walk += dt * (c.flapHz + c.flapHzMove * Math.min(1, speed / sp));
      if (speed > c.walkMin && T.state !== 'hurt') {
        T._beat += dt;
        if (T._beat >= c.beatTick) { T._beat -= c.beatTick; this._emit('step', { x: T.x, y: T.y }); }
      } else T._beat = 0;
    }
    if (T.vx > c.faceDeadZone) T.face = 1; else if (T.vx < -c.faceDeadZone) T.face = -1;
    // animation state
    var s = T.state;
    if (s === 'sleep') return;
    if (s === 'hurt' && T.stateT < c.hurtTime) return;
    if (s === 'happy' && T.stateT < c.happyTime) return;
    var ns = speed > c.walkMin ? 'walk' : 'idle';
    if (this.phase === 'clear') ns = 'happy';
    if (ns !== s) { T.state = ns; T.stateT = 0; }
  };

  World.prototype._setBizzyState = function (s) { this.bizzy.state = s; this.bizzy.stateT = 0; };

  /* ---------------- spot finding ---------------- */
  World.prototype._inPlayRect = function (x, y, edge) {
    return x >= ARENA.x + edge && x <= ARENA.x + ARENA.w - edge && y >= Math.max(ARENA.y + edge, this.cfg.flakeTop) && y <= ARENA.y + ARENA.h - edge;
  };

  World.prototype._clearOfObstacles = function (x, y, pad) {
    for (var i = 0; i < this.obstacles.length; i++) {
      var o = this.obstacles[i];
      if (hyp(x - o.cx, y - o.cy) < o.r + pad) return false;
    }
    return true;
  };

  World.prototype._farFromFlakes = function (x, y, minD) {
    for (var i = 0; i < this.flakes.length; i++) {
      var n = this.flakes[i];
      if (hyp(x - n.landX, y - n.landY) < minD) return false;
    }
    if (this.honey && hyp(x - this.honey.x, y - this.honey.y) < minD) return false;
    return true;
  };

  /* A random reachable ground spot for a pop-up (flake or honey). Constraints relax after 30 tries. */
  World.prototype._findSpot = function () {
    var c = this.cfg, r = this.rng, T = this.bizzy;
    for (var tries = 0; tries < 60; tries++) {
      var k = tries < 30 ? 1 : 0.6;
      var x = r.range(ARENA.x + c.flakeEdge, ARENA.x + ARENA.w - c.flakeEdge);
      var y = r.range(c.flakeTop, ARENA.y + ARENA.h - c.flakeEdge);
      if (hyp(x - T.x, y - T.y) < c.flakeFromBizzy * k) continue;
      if (!this._clearOfObstacles(x, y, Math.max(c.flakeObsPad, c.flakeFromObstacle * k))) continue;
      if (!this._farFromFlakes(x, y, c.flakeSpacing * k)) continue;
      var bad = false;
      for (var i = 0; i < this.jellies.length; i++) if (hyp(x - this.jellies[i].x, y - this.jellies[i].y) < c.flakeFromJelly * k) { bad = true; break; }
      if (bad) continue;
      return { x: x, y: y };
    }
    return null;
  };

  World.prototype._pickKind = function () {
    var k = this.rng.int(0, 3);
    if (k === this._lastKind) k = (k + 1 + this.rng.int(0, 2)) % 4;
    this._lastKind = k;
    return k;
  };

  World.prototype._room = function () { return this.goal - this.got + this.cfg.extraFlakes - this.flakes.length; };

  /* ---------------- flakes ---------------- */
  /* Make a flake that flutters from ground point (x0, y0) at height z0 (upward speed vz0) to (lx, ly). */
  World.prototype._newFlake = function (src, x0, y0, z0, vz0, lx, ly) {
    var c = this.cfg, r = this.rng;
    var T = fallTime(z0, vz0, c.fallV, c.dragZ);
    var n = {
      id: ++this._nid, kind: this._pickKind(), x: x0, y: y0, z: z0, vx: 0, vy: 0, vz: vz0,
      prevX: x0, prevY: y0, prevZ: z0, sway: 0, state: 'fly', age: 0, life: this.diff.flakeLife + T, src: src,
      spin: r.range(-Math.PI, Math.PI), landX: lx, landY: ly,
      _x0: x0, _y0: y0, _z0: z0, _vz0: vz0, _T: T, _A: r.range(c.swayAmp[0], c.swayAmp[1]) * r.sign(),
      _w: TAU * r.range(c.swayHz[0], c.swayHz[1]), _sr: r.range(c.spinRate[0], c.spinRate[1])
    };
    n._spin0 = n.spin;
    this._flutter(n, 0);
    return n;
  };

  World.prototype._spawnPops = function (dt) {
    this._popTimer -= dt;
    if (this._popTimer > 0) return;
    this._popTimer = this.cfg.popDelay;
    var pops = 0;
    for (var i = 0; i < this.flakes.length; i++) if (this.flakes[i].src === 'pop') pops++;
    if (pops >= this.diff.flakesOnField || this._room() <= 0) return;
    var s = this._findSpot();
    if (!s) return;
    var n = this._newFlake('pop', s.x, s.y, this.cfg.popZ, 0, s.x, s.y);
    this.flakes.push(n);
    this._emit('pop', { id: n.id, kind: n.kind, x: n.x, y: n.y });
  };

  /* Plan a maker flake's landing spot: 120–300 px from MAKER, inside ARENA, off obstacles, away from flakes. */
  World.prototype._planMakerFlake = function () {
    var c = this.cfg, r = this.rng;
    for (var tries = 0; tries < 40; tries++) {
      var ang = r.range(0, TAU), dist = r.range(c.landMin, c.landMax);
      var lx = MAKER.x + Math.cos(ang) * dist, ly = MAKER.y + Math.sin(ang) * dist;
      if (!this._inPlayRect(lx, ly, c.flakeEdge)) continue;
      if (!this._clearOfObstacles(lx, ly, c.flakeObsPad)) continue;
      if (!this._farFromFlakes(lx, ly, c.flakeSpacing * 0.8)) continue;
      return { x: lx, y: ly, vz: r.range(c.blowVz[0], c.blowVz[1]) };
    }
    return null;
  };

  World.prototype._blow = function () {
    var c = this.cfg, n = Math.min(this._blowN, this._room()), made = 0;
    for (var i = 0; i < n; i++) {
      var p = this._planMakerFlake();
      if (!p) continue;
      this.flakes.push(this._newFlake('maker', MAKER.x, MAKER.y, c.spoutZ, p.vz, p.x, p.y));
      made++;
    }
    this.maker.puffT = c.puffTime;
    this._emit('blow', { n: made });
  };

  World.prototype._updateMaker = function (dt) {
    var v = this.maker, c = this.cfg;
    if (v.rumbleT > 0) {
      v.rumbleT -= dt;
      if (v.rumbleT <= 0) { v.rumbleT = 0; this._blow(); }
      return;
    }
    v.next -= dt;
    if (v.next > 0) return;
    var n = Math.min(this.rng.int(c.blowCount[0], c.blowCount[1]), this._room());
    if (n < 1) { v.next = 1; return; }                       // field already full: try again soon
    this._blowN = n;
    v.rumbleT = c.rumbleTime;
    v.next = this.diff.blow[this.zone] * this.rng.range(1 - c.blowJitter, 1 + c.blowJitter);
    this._emit('rumble');
  };

  /* Evaluate the closed-form flutter at age t (position, velocity, sway phase, spin). */
  World.prototype._flutter = function (n, t) {
    var c = this.cfg, T = n._T, kh = c.dragXY, V = c.fallV, k = c.dragZ;
    var den = 1 - Math.exp(-kh * T), ek = Math.exp(-kh * t);
    var f = (1 - ek) / den, fd = kh * ek / den;
    var ph = n._w * (t - T), er = Math.exp(-t / c.swayRise), env = 1 - er;
    var s = n._A * Math.sin(ph) * env;
    var sd = n._A * (n._w * Math.cos(ph) * env + Math.sin(ph) * er / c.swayRise);
    var Dx = n.landX - n._x0, Dy = n.landY - n._y0;
    n.x = n._x0 + Dx * f + s; n.y = n._y0 + Dy * f;
    n.vx = Dx * fd + sd; n.vy = Dy * fd;
    n.z = Math.max(0, fallZ(n._z0, n._vz0, V, k, t)); n.vz = fallVz(n._vz0, V, k, t);
    n.sway = ph;
    n.spin = n._spin0 + n._sr * t + c.spinTilt * Math.cos(ph) * env;
  };

  World.prototype._updateFlakes = function (dt) {
    for (var i = this.flakes.length - 1; i >= 0; i--) {
      var n = this.flakes[i];
      n.age += dt;
      if (n.state === 'fly') {
        if (n.age >= n._T) {                                   // soft touchdown on the planned spot, no bounce
          this._flutter(n, n._T);
          n.x = n.landX; n.y = n.landY; n.z = 0; n.vx = n.vy = n.vz = 0; n.state = 'ground';
          this._emit('land', { id: n.id, x: n.x, y: n.y });
        } else this._flutter(n, n.age);
      }
      if (n.age >= n.life) { this.flakes.splice(i, 1); this._emit('fade', { id: n.id, x: n.x, y: n.y }); }
    }
  };

  /* During 'clear' the leftover flakes are drawn to Bizzy (a little magnet flourish, no points). */
  World.prototype._clearFlakesFly = function (dt) {
    var T = this.bizzy, c = this.cfg;
    for (var i = this.flakes.length - 1; i >= 0; i--) {
      var n = this.flakes[i], dx = T.x - n.x, dy = T.y - n.y, d = hyp(dx, dy);
      n.state = 'fly';
      var s = Math.min(d, c.clearFly * Math.min(1, 0.3 + this.phaseT * 1.5) * dt);
      if (d > 1e-6) { n.x += dx / d * s; n.y += dy / d * s; n.vx = dx / d * c.clearFly; n.vy = dy / d * c.clearFly; }
      n.landX = n.x; n.landY = n.y;
      n.z += (T.z + 10 - n.z) * Math.min(1, 8 * dt); n.vz = 0;
      n.spin += 6 * dt;
      if (d < 12) this.flakes.splice(i, 1);
    }
    if (this.honey) this.honey = null;
  };

  World.prototype._catch = function (idx) {
    var n = this.flakes[idx], c = this.cfg, T = this.bizzy;
    this.flakes.splice(idx, 1);
    this.combo = this.comboT > 0 ? this.combo + 1 : 1;
    this.comboT = this.comboWindow;
    var value = c.flakeBase + c.flakeStep * Math.min(c.flakeMaxCombo, this.combo);
    var air = n.z >= c.airZ;
    this.score += value;
    this.got++;
    this.stats.flakes++;
    if (n.src === 'maker') this.stats.makerFlakes++;
    if (air) this.stats.airCatches++;
    if (this.combo > this.stats.bestCombo) this.stats.bestCombo = this.combo;
    this._emit('flake', { id: n.id, kind: n.kind, x: n.x, y: n.y, score: value, total: this.score, combo: this.combo, idx: this.got - 1, air: air });
    if (T.state !== 'hurt') this._setBizzyState('happy');
    T._dip = c.catchDip;
    // the twist: every shieldEvery-th flake blows a bubble (or pays a bonus if one is already up)
    this.toShield++;
    if (this.toShield >= c.shieldEvery) {
      this.toShield = 0;
      if (!this.bubble.on) {
        this.bubble.on = true; this.bubble.t = 0;
        this.stats.shields++;
        this._emit('shieldUp', { x: T.x, y: T.y });
      } else {
        this.score += c.shieldBonus;
        this.stats.shieldBonus++;
        this._emit('shieldBonus', { x: T.x, y: T.y, score: c.shieldBonus });
      }
    }
    if (this.got >= this.goal) this._clearLevel();
  };

  World.prototype._endCombo = function () {
    if (this.combo > 0) this._emit('comboEnd', { n: this.combo });
    this.combo = 0; this.comboT = 0;
  };

  World.prototype._pickups = function () {
    var T = this.bizzy, c = this.cfg, i;
    for (i = this.flakes.length - 1; i >= 0 && this.phase === 'playing'; i--) {
      var n = this.flakes[i];
      if (n.z < c.catchZ && hyp(n.x - T.x, n.y - T.y) < c.pickR) this._catch(i);
    }
    var m = this.honey;
    if (m && this.phase === 'playing' && m.z < c.catchZ && hyp(m.x - T.x, m.y - T.y) < c.pickR) {
      this.honey = null;
      this.hearts = Math.min(this.maxHearts, this.hearts + 1);
      this.stats.honeys++;
      this._emit('honey', { x: m.x, y: m.y, hearts: this.hearts });
    }
  };

  World.prototype._clearLevel = function () {
    var c = this.cfg, perfect = !this._lostHeart, bonus = c.clearBonus + (perfect ? c.perfectBonus : 0);
    this.score += bonus;
    this.stats.levelsCleared++;
    if (perfect) this.stats.perfectLevels++;
    this.phase = 'clear'; this.phaseT = 0;
    this.comboT = 0;
    this._setBizzyState('happy');
    this.maker.rumbleT = 0;
    for (var i = 0; i < this.jellies.length; i++) { var k = this.jellies[i]; k.state = 'dizzy'; k.stateT = -99; }   // doze
    this._emit('levelClear', { level: this.level, bonus: bonus, perfect: perfect });
  };

  /* ---------------- honey ---------------- */
  World.prototype._updateHoney = function (dt) {
    var c = this.cfg, m = this.honey;
    if (m) {
      m.age += dt;
      if (m.vz !== 0 || m.z > 0) {
        m.z += m.vz * dt - 0.5 * c.g * dt * dt; m.vz -= c.g * dt;
        if (m.z <= 0) { m.z = 0; m.vz = 0; }
      }
      if (m.age >= m.life) this.honey = null;
      return;
    }
    this._honeyT -= dt;
    if (this._honeyT > 0) return;
    this._honeyT = this.rng.range(this.diff.honeyEvery[0], this.diff.honeyEvery[1]);
    if (this.hearts >= this.maxHearts) return;
    var s = this._findSpot();
    if (!s) return;
    this.honey = { x: s.x, y: s.y, z: 0, vz: 200, prevX: s.x, prevY: s.y, prevZ: 0, age: 0, life: c.honeyLife };
    this._emit('honeyPop', { x: s.x, y: s.y });
  };

  /* ---------------- jellies ---------------- */
  World.prototype._spawnJellies = function (dt) {
    if (this._jelliesLeft <= 0) return;
    this._jellyTimer -= dt;
    if (this._jellyTimer > 0) return;
    this._jellyTimer = this.cfg.jellyGap;
    this._spawnJelly();
  };

  /* Enter from an ARENA edge, far from Bizzy. Returns the jelly (tests use it). */
  World.prototype._spawnJelly = function () {
    var c = this.cfg, r = this.crng, T = this.bizzy, best = null, bestD = -1, R = c.jellyR;
    for (var i = 0; i < 12; i++) {
      var edge = r.int(0, 3), x, y, nx = 0, ny = 0;
      if (edge === 0) { x = ARENA.x + R; y = r.range(ARENA.y + 60, ARENA.y + ARENA.h - 40); nx = 1; }
      else if (edge === 1) { x = ARENA.x + ARENA.w - R; y = r.range(ARENA.y + 60, ARENA.y + ARENA.h - 40); nx = -1; }
      else if (edge === 2) { y = ARENA.y + R; x = r.range(ARENA.x + 60, ARENA.x + ARENA.w - 60); ny = 1; }
      else { y = ARENA.y + ARENA.h - R; x = r.range(ARENA.x + 60, ARENA.x + ARENA.w - 60); ny = -1; }
      if (!this._clearOfObstacles(x + nx * 60, y + ny * 60, R + 10) || !this._clearOfObstacles(x, y, R + 10)) continue;
      var d = hyp(x - T.x, y - T.y);
      if (d > bestD) { bestD = d; best = { x: x, y: y, nx: nx, ny: ny }; }
      if (d >= c.jellySpawnMin && i >= 3) break;
    }
    if (!best) best = { x: ARENA.x + R, y: ARENA.y + 100, nx: 1, ny: 0 };
    var k = {
      id: ++this._cid, x: best.x, y: best.y, prevX: best.x, prevY: best.y, vx: 0, vy: 0,
      state: 'enter', stateT: 0, walk: 0, squash: 0, r: R,
      _nx: best.nx, _ny: best.ny, _ph: r.range(0, TAU), _modeT: 0, _wx: 0, _wy: 0, _side: 0, _sv: 0, _spd: 0
    };
    this.jellies.push(k);
    this._jelliesLeft--;
    this._emit('jellyIn', { id: k.id });
    return k;
  };

  World.prototype._newMode = function (k) {
    var c = this.cfg, r = this.crng;
    if (r.chance(this.diff.chaseFrac)) { k.state = 'chase'; k._modeT = r.range(c.chaseTime[0], c.chaseTime[1]); }
    else { k.state = 'wander'; k._modeT = r.range(c.wanderTime[0], c.wanderTime[1]); this._wanderTarget(k); }
    k.stateT = 0;
  };

  /* Pick a wander destination off obstacles; `away` (px) = keep it at least that far from Bizzy. */
  World.prototype._wanderTarget = function (k, away) {
    var r = this.crng, T = this.bizzy;
    for (var i = 0; i < 30; i++) {
      var x = r.range(ARENA.x + 40, ARENA.x + ARENA.w - 40), y = r.range(ARENA.y + 40, ARENA.y + ARENA.h - 30);
      if (away && i < 24 && hyp(x - T.x, y - T.y) < away) continue;
      if (this._clearOfObstacles(x, y, k.r + 12)) { k._wx = x; k._wy = y; return; }
    }
    k._wx = this.bizzy.x; k._wy = this.bizzy.y;
  };

  /* Squash & stretch: a damped spring s'' = ω²(s_rest − s) − 2ζω s', with s_rest from the speed change
   * (speeding up stretches tall, braking squashes wide) and a downward kick at every hop. */
  World.prototype._squash = function (k, dt, hops) {
    var c = this.cfg, w = TAU * c.squashHz;
    var spd = hyp(k.vx, k.vy), dv = (spd - k._spd) / dt;
    k._spd = spd;
    var rest = clamp(dv / c.jellyAccel, -1, 1) * c.squashGain;
    if (hops > 0 && k.state !== 'dizzy') k._sv -= c.squashHop * hops;
    k._sv += (w * w * (rest - k.squash) - 2 * c.squashDamp * w * k._sv) * dt;   // semi-implicit Euler
    k.squash += k._sv * dt;
    if (k.squash > 1) { k.squash = 1; if (k._sv > 0) k._sv = 0; }
    if (k.squash < -1) { k.squash = -1; if (k._sv < 0) k._sv = 0; }
  };

  World.prototype._updateJellies = function (dt) {
    var c = this.cfg, T = this.bizzy, sp = this.jellySpeed, i, j;
    for (i = 0; i < this.jellies.length; i++) {
      var k = this.jellies[i], wx = 0, wy = 0, acc = c.jellyAccel, dir;
      k.stateT += dt;
      switch (k.state) {
        case 'enter':
          wx = k._nx * sp; wy = k._ny * sp;
          if (k.stateT >= c.jellyEnterTime) { k.state = 'wander'; k._modeT = this.crng.range(1, 2); k.stateT = 0; this._wanderTarget(k); }
          break;
        case 'dizzy':
          k.vx *= Math.exp(-c.jellyFriction * dt); k.vy *= Math.exp(-c.jellyFriction * dt);
          acc = 0;
          if (this.phase === 'playing' && k.stateT >= c.dizzyTime) {
            // a satisfied grumpy jelly: always one wander spell after a bump before it may chase again
            k.state = 'wander'; k.stateT = 0; k._modeT = this.crng.range(c.wanderTime[0], c.wanderTime[1]); this._wanderTarget(k, c.afterPinchAway);
          }
          break;
        case 'chase':
        case 'wander':
          k._modeT -= dt;
          if (k._modeT <= 0) { this._newMode(k); }
          var tx, ty, s;
          if (k.state === 'chase') { tx = T.x; ty = T.y; s = sp; }
          else {
            if (hyp(k._wx - k.x, k._wy - k.y) < 20) this._wanderTarget(k);
            tx = k._wx; ty = k._wy; s = sp * c.wanderMul;
          }
          dir = steerAround(k, tx, ty, k.r, c.steerPadJelly, this.obstacles);
          // a little sideways weave perpendicular to the heading
          var wob = c.wobble * Math.sin(TAU * c.wobbleHz * k.stateT + k._ph);
          var px = -dir.y, py = dir.x, ex = dir.x + px * wob, ey = dir.y + py * wob, el = hyp(ex, ey) || 1;
          wx = ex / el * s; wy = ey / el * s;
          break;
      }
      // separation from the other jellies (soft, in the wanted velocity)
      if (k.state !== 'dizzy') {
        for (j = 0; j < this.jellies.length; j++) {
          if (j === i) continue;
          var o = this.jellies[j], dx = k.x - o.x, dy = k.y - o.y, d = hyp(dx, dy);
          if (d < c.jellySepDist && d > 1e-6) { var f = (1 - d / c.jellySepDist) * sp * 1.2; wx += dx / d * f; wy += dy / d * f; }
        }
      }
      if (acc > 0) approach(k, wx, wy, acc, dt);
      var vm = hyp(k.vx, k.vy), cap = k.state === 'dizzy' ? Math.max(c.jellyKnock, c.shieldJellyKnock) : sp;
      if (vm > cap) { k.vx *= cap / vm; k.vy *= cap / vm; }
      var ox = k.x, oy = k.y;
      k.x += k.vx * dt; k.y += k.vy * dt;
      collide(k, k.r, this.obstacles);
      clampArena(k, k.r);
      var w0 = Math.floor(k.walk);
      k.walk += hyp(k.x - ox, k.y - oy) / c.jellyStride;
      this._squash(k, dt, Math.floor(k.walk) - w0);
    }
    this._separateJellies(2);
  };

  /* Hard separation (no overlapping jellies): a few relaxation passes, each re-collided with the props. */
  World.prototype._separateJellies = function (passes) {
    for (var pass = 0; pass < passes; pass++) {
      for (var i = 0; i < this.jellies.length; i++) for (var j = i + 1; j < this.jellies.length; j++) {
        var a = this.jellies[i], b = this.jellies[j], ddx = b.x - a.x, ddy = b.y - a.y, dd = hyp(ddx, ddy), mn = a.r + b.r;
        if (dd < mn) {
          var ux = dd > 1e-6 ? ddx / dd : 1, uy = dd > 1e-6 ? ddy / dd : 0, push = (mn - dd) / 2;
          a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push;
          collide(a, a.r, this.obstacles); collide(b, b.r, this.obstacles); clampArena(a, a.r); clampArena(b, b.r);
        }
      }
    }
  };

  World.prototype._pinches = function () {
    var c = this.cfg, T = this.bizzy, nudged = false;
    for (var i = 0; i < this.jellies.length; i++) {
      var k = this.jellies[i], dx = T.x - k.x, dy = T.y - k.y, d = hyp(dx, dy), touch = T.r + k.r;
      // the 92 px bubble is bigger than Bizzy: it pops on first contact with its rim (visual QA)
      var hitAt = this.bubble.on ? touch + c.shieldReach : touch - c.hitForgive;
      if (d >= Math.max(touch, hitAt)) continue;
      var harmful = k.state === 'chase' || (k.state === 'wander' && this.diff.wanderPinch !== false);
      if (harmful && this.invulnT <= 0 && d < hitAt) {
        var ux = d > 1e-6 ? dx / d : 0, uy = d > 1e-6 ? dy / d : 1;
        var mx = (T.x + k.x) / 2, my = (T.y + k.y) / 2;
        k.state = 'dizzy'; k.stateT = 0;
        k._sv -= c.squashBump;
        if (this.bubble.on) {
          // the bubble takes the bump: it pops, the jelly bounces off, no heart lost, the combo is kept
          this.bubble.on = false; this.bubble.t = 0; this.bubble.popT = 0;
          this.stats.blocks++;
          this.invulnT = c.shieldInvuln;
          T.vx = ux * c.shieldKnock; T.vy = uy * c.shieldKnock;
          k.vx = -ux * c.shieldJellyKnock; k.vy = -uy * c.shieldJellyKnock;
          this._emit('shieldPop', { x: mx, y: my });
          continue;
        }
        this.hearts--;
        this._lostHeart = true;
        this.stats.pinches++;
        this.invulnT = c.invulnTime;
        this._setBizzyState('hurt');
        T.vx = ux * c.knockBack; T.vy = uy * c.knockBack;
        k.vx = -ux * c.jellyKnock; k.vy = -uy * c.jellyKnock;
        this._endCombo();
        this._emit('pinch', { x: mx, y: my, hearts: this.hearts });
        if (this.hearts <= 0) { this._gameOver(); return; }
      } else if (d > 1e-6 && d < touch && (!harmful || this.invulnT > 0)) {
        // no pinch possible (safe blink / dizzy / entering / harmless wander): nudge the jelly out, no overlap
        var p = touch - d;
        k.x -= dx / d * p; k.y -= dy / d * p;
        collide(k, k.r, this.obstacles); clampArena(k, k.r);
        nudged = true;
      }
    }
    if (nudged) this._separateJellies(1);                    // a nudge must not push one jelly into another
  };

  World.prototype._gameOver = function () {
    this.phase = 'over'; this.phaseT = 0;
    this.hearts = 0;
    this.comboT = 0;
    this.target = null;
    this._setBizzyState('sleep');
    // the jellies doze off too, a little away from the napping bee (never on top of her)
    for (var i = 0; i < this.jellies.length; i++) {
      var k = this.jellies[i], dx = k.x - this.bizzy.x, dy = k.y - this.bizzy.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
      if (d < 80) { var nx = this.bizzy.x + dx / d * 80, ny = this.bizzy.y + dy / d * 80; k.x = nx; k.y = Math.max(ARENA.y, Math.min(ARENA.y + ARENA.h, ny)); k.prevX = k.x; k.prevY = k.y; }
      k.vx = 0; k.vy = 0; k.state = 'dizzy'; k.stateT = 0;
    }
    this._separateJellies(4);
    for (var m = 0; m < this.jellies.length; m++) { this.jellies[m].prevX = this.jellies[m].x; this.jellies[m].prevY = this.jellies[m].y; }
    this._emit('gameOver', { score: this.score });
  };

  /* ---------------- state snapshot ---------------- */
  World.prototype.getState = function () {
    var self = this;
    var s = {
      t: self.t, level: self.level, zone: self.zone, loop: self.loop, phase: self.phase, phaseT: self.phaseT,
      score: self.score, hearts: self.hearts, maxHearts: self.maxHearts, got: self.got, goal: self.goal,
      combo: self.combo, comboT: self.comboT, comboWindow: self.comboWindow, invulnT: self.invulnT,
      difficulty: self.difficulty, jellySpeed: self.jellySpeed,
      bizzy: self.bizzy, jellies: self.jellies, flakes: self.flakes, honey: self.honey,
      bubble: self.bubble, toShield: self.toShield, shieldEvery: self.cfg.shieldEvery,
      maker: self.maker, stats: self.stats, obstacles: self.obstacles, target: self.target, axis: self.axis
    };
    return JSON.parse(JSON.stringify(s, function (k, v) { return k.charAt(0) === '_' ? undefined : v; }));
  };

  /* ---------------- exports ---------------- */
  BKF.CONFIG = CONFIG;
  BKF.DIFFICULTY = DIFFICULTY;
  BKF.LEVELS = LEVELS;
  BKF.ARENA = ARENA;
  BKF.MAKER = MAKER;
  BKF.MAKER_COLLIDER = MAKER_COLLIDER;
  BKF.SPOUT = SPOUT;
  BKF.SPAWN = SPAWN;
  BKF.PROP_COLLIDERS = PROP_COLLIDERS;
  BKF.ZONES = ZONES;
  BKF.SEASONS = ZONES;                    // old name kept for code that still reads it
  BKF.buildObstacles = buildObstacles;
  BKF.steerAround = steerAround;
  BKF.flutter = { fallZ: fallZ, fallVz: fallVz, fallTime: fallTime };
  BKF.World = World;
})(window.BKF = window.BKF || {});
