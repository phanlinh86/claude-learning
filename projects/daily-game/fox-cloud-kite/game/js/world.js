/* Fen's Kite Kingdom — FK.CONFIG + FK.DIFFICULTY + FK.BIOMES + FK.World (headless, deterministic)
 *
 * ============================== CONVENTIONS ==============================
 *  Units: logical px (world coords = logical canvas coords), seconds, radians. y grows DOWN,
 *  so a POSITIVE heading change turns Fen CLOCKWISE on screen (to her right).
 *  update(dt) accepts any dt (e.g. 0.1 × 64 at high game speed) and runs fixed sub-steps of
 *  cfg.step (1/120 s) with an accumulator: w._acc = leftover time (0..step). The result depends
 *  only on the seed and on the sub-step index at which setDir/setTarget/action are called.
 *
 *  Render interpolation: at the START of each sub-step `_px,_py` are saved on the hero, every
 *  trail item and every note. drawX = _px + (x - _px) · (w._acc / w.cfg.step).
 *
 *  Internal names (DESIGN §1): w.hero = Fen on her cloud, w.notes = kite gems in the sky, w.trail = the kite tail,
 *  biome = planet level, flip / action() = HOP (z > 0 = up high: drawn bigger, shadow shrinks).
 *
 *  Drawing hints (docs/MECHANICS.md):
 *   - hero:  centre (x, y); z = height above her cruise height; `heading`, `lean` −1..1, `facing` 1/−1, `frame`.
 *   - trail: gem at (x + sx, y + sy − z). sx, sy = cosmetic wind flutter (≤ flutterMax px); collisions use (x, y).
 *            `pop` 1 → 0 just after joining (scale it up a bit). `kind` 0..3 = gem colour/shape.
 *   - notes: (x, y − z); 'spawn' pops in over t / spawnTime; 'loose' blinks when life < cfg.looseBlink.
 *   - wind:  w.wind {x, y, strength} px/s (every level). w.windNext + w.gustWarn (s) during the 1.5 s warning.
 *   - events: start, biome, go, note, regrab, bonk, bounce, flip, land, flipready, loosegone, songdone, cleared,
 *            dead, gustwarn {x, y, strength, lead}, gust {x, y, strength}.
 * ========================================================================
 */
(function (FK) {
  'use strict';

  var DEG = Math.PI / 180;

  /* All tunables. Override per world with new FK.World({ config: {...} }) (e.g. FK.DIFFICULTY.easy). */
  var CONFIG = {
    // --- timing
    step: 1 / 120,                 // s, fixed simulation sub-step (render interpolates)
    readyTime: 1.2,                // s, 'ready' banner: Fen glides slowly, no pickups
    clearTime: 2.4,                // s, 'cleared' celebration before the next planet

    // --- arena (DESIGN §2: default for 960×540; renderer overrides with setArena)
    arena: [28, 76, 932, 516],     // x0, y0, x1, y1 px (inner side of the cloud banks)

    // --- Fen
    heroR: 14,                     // px, body radius (sprite is 64 px)
    speed0: 150,                   // px/s on planet 1, lap 0 (≈ 6 s to cross the 904 px arena)
    speedPerBiome: 6,              // px/s added per planet (0..3)
    speedLapMul: 1.08,             // × per lap (endless loops get faster)
    speedPerNote: 0.6,             // px/s per tail gem (a long tail has momentum)
    speedMax: 230,                 // px/s cap (min turning radius stays ≤ 55 px)
    readySpeed: 0.4,               // × speed while 'ready' / 'cleared' (gentle glide)
    speedAccel: 160,               // px/s² toward the target speed (recovers a bounce dip in ≈ 0.2 s)
    turnRate: 4.2,                 // rad/s max → min radius = 150 / 4.2 ≈ 36 px
    turnGain: 9,                   // 1/s, desired turn rate = heading error × gain (then clamped)
    turnEase: 12,                  // 1/s, angular velocity eases to the desired rate (63 % in 0.08 s: no snap)
    wallSlide: 36,                 // px: within this of a cloud bank, the part of the wish pointing into it is dropped
    targetDead: 48,                // px, pointer within this → keep heading (no orbit jitter around the finger)
    bounceGrace: 0.8,              // s, no self-bonk right after a cloud-bank bounce (the fold-back is not the kid's fault)
    leanRate: 8,                   // 1/s, lean easing
    // soft cloud banks
    bounceDip: 0.78,               // × speed on a bounce (the soft cloud absorbs a bit)
    bounceLock: 0.15,              // s, no steering after a bounce (so she doesn't turn straight back in)
    bounceGap: 0.08,               // s, min time between two `bounce` events (corner = one event)
    bounceSep: 1.05,               // rad (60°), min angle between the new heading and "straight back"
    bounceMinIn: 0.26,             // rad (15°), min angle into the arena after a bounce (no skimming the bank)

    // --- kite tail (trail)
    pathStep: 3,                   // px between recorded path points (ring buffer)
    pathCap: 2048,                 // points (≥ 6000 px of history; tail ≤ 41 × 26 px)
    trailSpacing: 24,              // px of path between consecutive gems (gem sprite 34 px)
    joinTime: 0.25,                // s, a caught gem flies to the end of the tail
    bounceAmp: 5,                  // px, |sin| bob height of tail gems
    bounceHz: 2.4,                 // bobs per second at speed0 (scales with speed)
    bouncePhase: 0.7,              // rad per index: a wave runs down the tail
    safeNeck: 4,                   // tail gems 0..safeNeck−1 never bonk (they hug the turn)
    bonkR: 17,                     // px, Fen-centre ↔ gem-centre distance for a bonk
    airZ: 6,                       // px, above this hop height Fen passes over her tail
    edgeSafe: 36,                  // px from the banks (Fen-centre bounds): no bonks in this soft strip
    // cosmetic flutter (DESIGN §5.1): a damped spring per tail gem, driven by the wind
    flutterMax: 16,                // px, |(sx, sy)| cap (visual QA: 9 read as no flutter at all)
    flutterGain: 0.4,              // s: steady offset = wind × gain × (0.3 + 0.7·i/n)  (31 px/s → 7.8 px at the tip)
    flutterK: 60,                  // 1/s² spring stiffness (ω ≈ 7.7 rad/s: settles in ≈ 0.6 s)
    flutterDamp: 7,                // 1/s damping (ζ ≈ 0.45: one soft overshoot, then rest)
    flutterWave: 2.2,              // px, sideways flutter amplitude at the tip in a full wind
    flutterHz: 1.6,                // flutter waves per second (a wave runs down the tail)

    // --- hearts / bonks
    heartsMax: 3,
    invulnTime: 1.5,               // s after a bonk (blink)
    dizzyBonk: 0.6,                // s dizzy after a bonk
    dizzySteer: 0.35,              // × steering authority while dizzy
    dizzySpeed: 0.85,              // × speed while dizzy
    happyTime: 0.35,               // s 'happy' frame after a pickup
    clearBonusPerHeart: 100,
    healOnClear: 1,

    // --- hop
    jumpTime: 0.65,                // s up high
    jumpHeight: 28,                // px apex of the parabola z = 4·H·u(1−u)
    flipRecharge: 3,               // s from take-off until charged again

    // --- gems
    kinds: 4,                      // gem kinds 0..3 (ruby, topaz, amethyst, emerald): looks only, all catchable
    notesOnField: 4,               // gems floating in the sky
    noteR: 15,                     // px (sprite 34)
    pickPad: 16,                   // pick radius = heroR + pickPad
    spawnTime: 0.3,                // s pop-in
    spawnMinDist: 160,             // px from Fen
    spawnEdge: 40,                 // px inside the arena
    spawnTrailClear: 30,           // px from any tail gem
    spawnNoteClear: 70,            // px from other gems
    songTargets: [10, 12, 14, 16], // song length (gems) per planet
    songPerLap: 2,
    songMax: 40,
    notePoints: 10, notePerTrail: 2,  // gem = 10 + 2 × tail length before the pickup
    regrabPoints: 5,
    // loose gems (cut off by a bonk)
    looseLife: 4,                  // s re-collectable, then pop
    looseBlink: 1.2,               // s of blinking before vanishing (renderer)
    looseMinAge: 0.35,             // s before a loose gem can be re-grabbed (they tumble away first)
    looseSpeed: [70, 140],         // px/s outward scatter
    looseVz: [150, 230],           // px/s up
    looseG: 700,                   // px/s² (arc apex 16–38 px, ≈ 0.3 s up)
    looseBounce: 0.35,             // restitution of the little bounce on the cloud floor
    looseFric: 5,                  // 1/s air drag once down (slides to a stop in ≈ 0.4 s, then the wind carries it)

    // --- wind (the twist, every planet; DESIGN §5.1)
    windPush: 24,                  // px/s full gust strength before the planet multiplier (Fen flies 150)
    windBiomeMul: [0.6, 1, 1.15, 1.3],  // Moon gentle … Neptune strongest
    windMin: 0.6,                  // × windPush × planet: weakest gust
    windBreeze: 0.35,              // × windPush × planet: the light breeze at a level start
    windEase: 1.2,                 // 1/s first-order lag toward the gust target (never snaps)
    gustEvery: [6, 9],             // s between gusts (rng)
    gustFirst: [2, 3],             // s after 'go' before the first gust
    gustLead: 1.5,                 // s warning (Breezy turns + puffs his cheeks, w.windNext / w.gustWarn)
    gustTurnMin: 60 * DEG,         // successive gust directions differ by ≥ this (the change is visible)
    windStarMul: 0.25              // × wind for idle / spawning gems (loose gems get the full wind)
  };

  /* Difficulty presets: overrides merged over CONFIG. */
  var DIFFICULTY = {
    // ages 3–5: slow Fen, 5 hearts, short songs, a forgiving tail, a long hop, a soft wind
    easy: {
      speed0: 105, speedPerBiome: 4, heartsMax: 5,
      songTargets: [8, 9, 10, 11], songPerLap: 1, trailSpacing: 20, spawnMinDist: 110, pickPad: 28,
      jumpTime: 0.8, flipRecharge: 2.4,
      safeNeck: 8, bonkR: 12, edgeSafe: 40,
      looseLife: 5, invulnTime: 1.8,
      notesOnField: 3, windPush: 13
    },
    // REQUIREMENT songs 10 / 12 / 14 / 16; trailSpacing 20 + safeNeck 8 keep a 6-year-old's bonks low
    normal: { safeNeck: 8, bonkR: 14, trailSpacing: 20, spawnMinDist: 160, targetDead: 56, notesOnField: 4, windPush: 24 },
    // faster laps, wider turns, a longer and more spaced tail, no soft edge strip, no heal, stronger gusts
    hard: {
      speed0: 185, speedPerBiome: 7, speedMax: 330, speedLapMul: 1.15, turnRate: 3.6,
      songTargets: [16, 20, 24, 28], songPerLap: 3, spawnMinDist: 180, targetDead: 56,
      notesOnField: 4, windPush: 34,
      safeNeck: 3, bonkR: 18, edgeSafe: 0, trailSpacing: 26,
      invulnTime: 1.2, looseLife: 3.5, healOnClear: 0, bounceGrace: 0.8   // playtest 2026-12-18: 35–64 % of Hard bonks came right after a bank bounce; 0.8 s grace → 0 %
    }
  };

  var BIOMES = ['Moon Meadow', 'Mars Sunset', 'Saturn Rings', 'Neptune Night'];

  /* ---------- helpers ---------- */
  var TAU = Math.PI * 2;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function wrap(a) { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; }
  function merge(base, over) {
    var o = {}, k;
    for (k in base) o[k] = base[k];
    if (over) for (k in over) if (over[k] !== undefined) o[k] = over[k];
    return o;
  }

  /* ================================ World ================================ */
  function World(opts) {
    opts = opts || {};
    this.cfg = merge(CONFIG, opts.config);
    this.seed = opts.seed !== undefined ? opts.seed : 1;
    var a = this.cfg.arena;
    this.arena = { x0: a[0], y0: a[1], x1: a[2], y1: a[3] };
    this.avoid = [];
    var n = this.cfg.pathCap;
    this._pathX = new Float64Array(n); this._pathY = new Float64Array(n);
    this.reset();
  }
  World.CONFIG = CONFIG;

  /** reset([seed]) — level 0, score 0, full hearts, state 'ready'; Fen at the centre heading right. */
  World.prototype.reset = function (seed) {
    var c = this.cfg;
    if (seed !== undefined) this.seed = seed;
    this.rng = new FK.RNG(this.seed);
    this.time = 0; this.steps = 0;
    this.score = 0;
    this.heartsMax = c.heartsMax; this.hearts = c.heartsMax;
    this.notesTotal = 0; this.bonks = 0; this.flips = 0; this.gusts = 0;
    this.regrabs = 0; this.levelsCleared = 0;
    this.wind = { x: 0, y: 0, strength: 0 };
    this.windNext = { x: 0, y: 0, strength: 0 };
    this.gustWarn = 0;
    this._windT = { x: 0, y: 0 }; this._gustT = 0; this._warned = false; this._forceAngle = null;
    this._acc = 0;
    this._events = [];
    this._nextId = 1;
    this._dir = null; this._target = null;
    this.hero = {
      x: 0, y: 0, heading: 0, speed: 0, turn: 0, lean: 0, jump: 0, z: 0, flip: 1, dizzy: 0, invuln: 0,
      frame: 'idle', facing: 1, happy: 0, lock: 0, _px: 0, _py: 0
    };
    this._emit({ type: 'start' });
    this.startLevel(0);
    // a fresh game starts right in the breeze (no ease-in from calm)
    this.wind.x = this._windT.x; this.wind.y = this._windT.y;
    this.wind.strength = Math.sqrt(this.wind.x * this.wind.x + this.wind.y * this.wind.y);
    return this;
  };

  World.prototype._emit = function (e) { this._events.push(e); };
  World.prototype.drainEvents = function () { var e = this._events; this._events = []; return e; };

  /** Numbers for level i (UI / tests / sim). */
  World.prototype.levelInfo = function (i) {
    var c = this.cfg, b = i % 4, lap = Math.floor(i / 4);
    return {
      biome: b, lap: lap,
      songTarget: Math.min(c.songMax, c.songTargets[b] + c.songPerLap * lap),
      speed: (c.speed0 + c.speedPerBiome * b) * Math.pow(c.speedLapMul, lap),
      wind: c.windPush * c.windBiomeMul[b]
    };
  };

  /** startLevel(i): planet = i % 4, lap = floor(i / 4); clears tail/gems, keeps score/hearts. */
  World.prototype.startLevel = function (i) {
    i = Math.max(0, i | 0);
    var info = this.levelInfo(i), c = this.cfg, A = this.arena, s = this.hero, r = this.rng;
    this.level = i; this.biome = info.biome; this.lap = info.lap;
    this.songTarget = info.songTarget; this._baseSpeed = info.speed;
    this.song = 0; this._songRaw = 0;
    this.levelTime = 0;
    this.state = 'ready'; this._stateT = 0;
    this.trail = []; this.notes = [];
    s.x = (A.x0 + A.x1) / 2; s.y = (A.y0 + A.y1) / 2; s.heading = 0; s.turn = 0; s.lean = 0;
    s.speed = info.speed * c.readySpeed; s.jump = 0; s.z = 0; s.flip = 1; s.dizzy = 0; s.invuln = 0;
    s.happy = 0; s.lock = 0; s.facing = 1; s.frame = 'idle'; s._px = s.x; s._py = s.y;
    // wind: a light breeze in a random direction; w.wind eases into it (no snap across the level change)
    this._windBase = info.wind;
    var a = r.range(0, TAU), b = this._windBase * c.windBreeze;
    this._windT.x = Math.cos(a) * b; this._windT.y = Math.sin(a) * b;
    this._gustT = r.range(c.gustFirst[0], c.gustFirst[1]);   // counts down only while 'playing'
    this._warned = false; this.gustWarn = 0;
    this.windNext.x = this._windT.x; this.windNext.y = this._windT.y; this.windNext.strength = b;
    this._bounceT = 0; this._graceT = 0; this._hop = 0;
    // seed the path history with a straight line behind Fen (clamped inside the arena)
    this._pathHead = -1; this._pathLen = 0;
    for (var k = 40; k >= 0; k--) this._pushPath(Math.max(A.x0 + c.heroR, s.x - k * c.pathStep), s.y);
    this._pushPath(s.x, s.y);
    this._fillNotes();
    this._emit({ type: 'biome', biome: this.biome, level: i, lap: this.lap });
    return this;
  };

  /* ------------------------------ arena ------------------------------ */
  /** setArena(x0, y0, x1, y1, avoid): the playable rectangle (may change any time, e.g. rotation).
   *  Everything is mapped proportionally from the old arena into the new one (Fen, path, tail, gems),
   *  then clamped inside its margin; idle gems that end up in an `avoid` circle are re-placed. */
  World.prototype.setArena = function (x0, y0, x1, y1, avoid) {
    var c = this.cfg, O = this.arena, i, k;
    x0 = +x0; y0 = +y0; x1 = +x1; y1 = +y1;
    if (!(x1 - x0 > 4 * c.heroR) || !(y1 - y0 > 4 * c.heroR)) return this;
    this.avoid = [];
    if (avoid) for (i = 0; i < avoid.length; i++) this.avoid.push({ x: +avoid[i].x, y: +avoid[i].y, r: +avoid[i].r || 0 });
    var same = O.x0 === x0 && O.y0 === y0 && O.x1 === x1 && O.y1 === y1;
    if (!same) {
      var sx = (x1 - x0) / (O.x1 - O.x0), sy = (y1 - y0) / (O.y1 - O.y0);
      var mx = function (x) { return x0 + (x - O.x0) * sx; }, my = function (y) { return y0 + (y - O.y0) * sy; };
      var r = c.heroR, s = this.hero;
      s.x = clamp(mx(s.x), x0 + r, x1 - r); s.y = clamp(my(s.y), y0 + r, y1 - r); s._px = s.x; s._py = s.y;
      for (k = 0; k < this._pathLen; k++) {
        i = (this._pathHead - k + c.pathCap) % c.pathCap;
        this._pathX[i] = clamp(mx(this._pathX[i]), x0 + r, x1 - r);
        this._pathY[i] = clamp(my(this._pathY[i]), y0 + r, y1 - r);
      }
      for (i = 0; i < this.trail.length; i++) {
        var t = this.trail[i];
        t._jx = clamp(mx(t._jx), x0 + r, x1 - r); t._jy = clamp(my(t._jy), y0 + r, y1 - r);
      }
      for (i = 0; i < this.notes.length; i++) {
        var n = this.notes[i], m = c.noteR;
        n.x = clamp(mx(n.x), x0 + m, x1 - m); n.y = clamp(my(n.y), y0 + m, y1 - m); n._px = n.x; n._py = n.y;
      }
    }
    this.arena = { x0: x0, y0: y0, x1: x1, y1: y1 };
    this._layoutTrail(0);
    for (i = 0; i < this.trail.length; i++) { this.trail[i]._px = this.trail[i].x; this.trail[i]._py = this.trail[i].y; }
    // idle gems under the avoid circles (or too close to the edge) → re-place
    for (i = this.notes.length - 1; i >= 0; i--) {
      var q = this.notes[i];
      if (q.state !== 'loose' && !this._spotOk(q.x, q.y, c.spawnEdge * 0.5, 0, q)) {
        var spot = this._findSpot();
        q.x = q._px = spot.x; q.y = q._py = spot.y;
      }
    }
    return this;
  };

  /* ------------------------------ input ------------------------------ */
  World.prototype.setDir = function (dx, dy) {
    dx = +dx || 0; dy = +dy || 0;
    this._dir = (dx * dx + dy * dy > 1e-6) ? Math.atan2(dy, dx) : null;
  };
  World.prototype.setTarget = function (x, y) {
    if (x === null || x === undefined || !isFinite(x) || !isFinite(y)) { this._target = null; return; }
    if (!this._target) this._target = { x: 0, y: 0 };
    this._target.x = +x; this._target.y = +y;
  };
  /** Hop if charged and not already up. Returns true when Fen hops. */
  World.prototype.action = function () {
    var s = this.hero;
    if ((this.state !== 'playing' && this.state !== 'ready') || s.flip < 1 || s.jump > 0) return false;
    s.flip = 0; s.jump = 1e-9; this.flips++;
    this._emit({ type: 'flip', x: s.x, y: s.y });
    return true;
  };

  /** Test / debug hook (FK.debug.gustNow): start a gust warning now (gust in gustLead s), optional direction (rad). */
  World.prototype.gustNow = function (angle) {
    this._gustT = this.cfg.gustLead;
    this._warned = false;
    this._forceAngle = (angle === undefined || angle === null || !isFinite(angle)) ? null : +angle;
    if (this.state === 'playing') this._warn();
    return this;
  };

  /* ------------------------------ simulation ------------------------------ */
  World.prototype.update = function (dt) {
    if (!(dt > 0)) return;
    var h = this.cfg.step;
    this._acc += dt;
    while (this._acc >= h - 1e-12) { this._acc -= h; this._step(h); }
    if (this._acc < 0) this._acc = 0;
  };

  World.prototype._step = function (h) {
    var c = this.cfg, s = this.hero, i, o;
    s._px = s.x; s._py = s.y;
    for (i = 0; i < this.trail.length; i++) { o = this.trail[i]; o._px = o.x; o._py = o.y; }
    for (i = 0; i < this.notes.length; i++) { o = this.notes[i]; o._px = o.x; o._py = o.y; }
    this.time += h; this.steps++; this._stateT += h;

    var st = this.state;
    if (st === 'playing') this.levelTime += h;
    this._stepWind(h);
    this._stepHero(h);
    this._layoutTrail(h);
    this._stepNotes(h);
    if (st === 'playing') {
      this._collide();
      if (this.state === 'playing') this._fillNotes();
    } else if (st === 'ready') {
      if (this._stateT >= c.readyTime) { this.state = 'playing'; this._stateT = 0; this._emit({ type: 'go', level: this.level }); }
    } else if (st === 'cleared') {
      if (this._stateT >= c.clearTime) this.startLevel(this.level + 1);
    }
  };

  /* ---- wind (the twist, every planet: DESIGN §5.1) ----
   * The gust clock runs only while 'playing'. gustLead s before a gust: pick the next target (≥ gustTurnMin away from
   * the current target direction, windMin..1 × base), publish it as w.windNext, count w.gustWarn down, emit gustwarn.
   * At 0: emit gust, the target becomes windNext, w.wind eases toward it (first-order lag at windEase/s: never snaps,
   * |Δwind| per step ≤ |target − wind|·(1 − e^(−windEase·h))). */
  World.prototype._warn = function () {
    var c = this.cfg, r = this.rng, T = this._windT, a;
    var cur = (T.x || T.y) ? Math.atan2(T.y, T.x) : r.range(0, TAU);
    if (this._forceAngle !== null && this._forceAngle !== undefined) { a = this._forceAngle; this._forceAngle = null; }
    else a = wrap(cur + r.sign() * r.range(c.gustTurnMin, Math.PI));
    var str = this._windBase * r.range(c.windMin, 1), N = this.windNext;
    N.x = Math.cos(a) * str; N.y = Math.sin(a) * str; N.strength = str;
    this._warned = true;
    this.gustWarn = Math.max(0, this._gustT);
    this._emit({ type: 'gustwarn', x: N.x, y: N.y, strength: str, lead: this.gustWarn });
  };

  World.prototype._stepWind = function (h) {
    var c = this.cfg, W = this.wind, T = this._windT;
    if (this.state === 'playing') {
      this._gustT -= h;
      if (!this._warned && this._gustT <= c.gustLead) this._warn();
      if (this._warned) this.gustWarn = Math.max(0, this._gustT);
      if (this._gustT <= 0) {
        var N = this.windNext;
        T.x = N.x; T.y = N.y;
        this.gusts++;
        this._warned = false; this.gustWarn = 0;
        this._gustT = this.rng.range(c.gustEvery[0], c.gustEvery[1]);
        this._emit({ type: 'gust', x: N.x, y: N.y, strength: N.strength });
      }
    } else if (this._warned) { this._warned = false; this.gustWarn = 0; }      // a level ended mid-warning: cancel
    if (this.state === 'dead') { T.x = 0; T.y = 0; }
    var e = 1 - Math.exp(-c.windEase * h);
    W.x += (T.x - W.x) * e; W.y += (T.y - W.y) * e;
    W.strength = Math.sqrt(W.x * W.x + W.y * W.y);
  };

  /* ---- Fen ---- */
  World.prototype._stepHero = function (h) {
    var c = this.cfg, s = this.hero, A = this.arena, st = this.state;
    // timers
    if (s.dizzy > 0) s.dizzy = Math.max(0, s.dizzy - h);
    if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - h);
    if (s.happy > 0) s.happy = Math.max(0, s.happy - h);
    if (s.lock > 0) s.lock = Math.max(0, s.lock - h);
    if (this._bounceT > 0) this._bounceT -= h;
    if (this._graceT > 0) this._graceT -= h;
    // hop
    if (s.flip < 1) {
      s.flip = Math.min(1, s.flip + h / c.flipRecharge);
      if (s.flip >= 1) this._emit({ type: 'flipready' });
    }
    if (s.jump > 0) {
      s.jump += h;
      if (s.jump >= c.jumpTime) { s.jump = 0; s.z = 0; this._emit({ type: 'land', x: s.x, y: s.y }); }
      else { var u = s.jump / c.jumpTime; s.z = 4 * c.jumpHeight * u * (1 - u); }
    }
    // speed
    var vt;
    if (st === 'dead') vt = 0;
    else {
      vt = Math.min(c.speedMax, this._baseSpeed + c.speedPerNote * this.trail.length);
      if (st !== 'playing') vt *= c.readySpeed;
      if (s.dizzy > 0) vt *= c.dizzySpeed;
    }
    var dv = c.speedAccel * h;
    s.speed = s.speed < vt ? Math.min(vt, s.speed + dv) : Math.max(vt, s.speed - dv);
    // steering: desired turn rate from the heading error, eased angular velocity
    var desired = null;
    if (st !== 'dead') {
      if (this._dir !== null) desired = this._dir;
      else if (this._target) {
        var dx = this._target.x - s.x, dy = this._target.y - s.y;
        if (dx * dx + dy * dy > c.targetDead * c.targetDead) {
          // a finger inside Fen's turning circle (on its side) can't be reached by turning: fly straight until she
          // can turn onto it, instead of circling it forever (same rule as FK.Bot)
          var R = Math.max(1, s.speed) / c.turnRate, hx = Math.cos(s.heading), hy = Math.sin(s.heading);
          var side = hx * dy - hy * dx >= 0 ? 1 : -1, ex = dx + hy * R * side, ey = dy - hx * R * side;
          desired = (ex * ex + ey * ey < R * R) ? s.heading : Math.atan2(dy, dx);
        }
      }
    }
    // wall slide: a wish pointing into the cloud bank she is next to becomes "along the bank"
    if (desired !== null) {
      var dvx = Math.cos(desired), dvy = Math.sin(desired), ws = c.wallSlide, R0 = c.heroR, zx = false, zy = false;
      if ((dvx < 0 && s.x - (A.x0 + R0) < ws) || (dvx > 0 && (A.x1 - R0) - s.x < ws)) { dvx = 0; zx = true; }
      if ((dvy < 0 && s.y - (A.y0 + R0) < ws) || (dvy > 0 && (A.y1 - R0) - s.y < ws)) { dvy = 0; zy = true; }
      if (zx && zy) desired = s.heading;                                   // into a corner: the bounce handles it
      else if (zx || zy) {
        if (zx && Math.abs(dvy) < 0.1) dvy = Math.sin(s.heading) >= 0 ? 1 : -1;
        if (zy && Math.abs(dvx) < 0.1) dvx = Math.cos(s.heading) >= 0 ? 1 : -1;
        desired = Math.atan2(dvy, dvx);
      }
    }
    var wTurn = 0;
    if (desired !== null && s.lock <= 0) {
      var auth = s.dizzy > 0 ? c.dizzySteer : 1, max = c.turnRate * auth;
      wTurn = clamp(wrap(desired - s.heading) * c.turnGain, -max, max);
    }
    s.turn += (wTurn - s.turn) * (1 - Math.exp(-c.turnEase * h));
    s.heading = wrap(s.heading + s.turn * h);
    // lean into the turn (centripetal feel ∝ ω·v)
    var leanT = clamp(s.turn / c.turnRate * (s.speed / c.speed0), -1, 1);
    s.lean += (leanT - s.lean) * (1 - Math.exp(-c.leanRate * h));
    // move
    s.x += Math.cos(s.heading) * s.speed * h; s.y += Math.sin(s.heading) * s.speed * h;
    // banks: mirror the position back inside, deflect the heading (bounceHeading), dip the speed
    var r = c.heroR, bx0 = A.x0 + r, bx1 = A.x1 - r, by0 = A.y0 + r, by1 = A.y1 - r, wx = 0, wy = 0;
    if (s.x < bx0) { s.x = Math.min(bx1, 2 * bx0 - s.x); wx = -1; }
    else if (s.x > bx1) { s.x = Math.max(bx0, 2 * bx1 - s.x); wx = 1; }
    if (s.y < by0) { s.y = Math.min(by1, 2 * by0 - s.y); wy = -1; }
    else if (s.y > by1) { s.y = Math.max(by0, 2 * by1 - s.y); wy = 1; }
    if (wx || wy) {
      s.heading = this.bounceHeading(s.heading, wx, wy, desired !== null ? wrap(desired - s.heading - Math.PI) : s.turn, s.x, s.y);
      s.turn = -s.turn * 0.5;
      s.lock = c.bounceLock;
      this._graceT = c.bounceGrace;
      if (this._bounceT <= 0) {
        s.speed *= c.bounceDip;
        this._bounceT = c.bounceGap;
        this._emit({ type: 'bounce', x: s.x, y: s.y });
      }
    }
    // wind drift: added to the position only, the heading is untouched (a drift, not a steering fight). Clamped to
    // the fly bounds WITHOUT a bounce, so a gust can never pin her in a bounce loop; she always out-flies it (the
    // strongest wind, Hard Neptune 44 px/s, is < 25 % of her speed).
    if (st !== 'dead') {
      s.x = clamp(s.x + this.wind.x * h, bx0, bx1); s.y = clamp(s.y + this.wind.y * h, by0, by1);
    }
    // facing with hysteresis
    var hc = Math.cos(s.heading);
    if (hc > 0.15) s.facing = 1; else if (hc < -0.15) s.facing = -1;
    s.frame = s.jump > 0 ? 'jump' : s.dizzy > 0 ? 'ouch' : (s.happy > 0 || st === 'cleared') ? 'happy' : 'idle';
    // path history
    var hx2 = this._pathX[this._pathHead], hy2 = this._pathY[this._pathHead];
    var ddx = s.x - hx2, ddy = s.y - hy2;
    if (ddx * ddx + ddy * ddy >= c.pathStep * c.pathStep) this._pushPath(s.x, s.y);
    // tail bob phase advances with distance
    this._hop += TAU * c.bounceHz * (s.speed / c.speed0) * h;
    if (this._hop > 1e4) this._hop -= TAU * 1000;
  };

  /** Bank deflection. h0 = heading into the bank; wx/wy = −1 (left/top), +1 (right/bottom), 0.
   *  1. mirror the outward component(s);
   *  2. never send Fen straight back along her own tail: the new heading is kept ≥ bounceSep away from the reversed
   *     incoming heading (a head-on hit glances off to the side of `pref`: the player's wish, else the current turn).
   *     If (x, y) is given and another bank is within wallSlide (a corner), glance away from that one;
   *  3. never skim the bank: inward component ≥ sin(bounceMinIn) for every bank that was hit. */
  World.prototype.bounceHeading = function (h0, wx, wy, pref, x, y) {
    var c = this.cfg, cx = Math.cos(h0), sy = Math.sin(h0);
    if (wx < 0 && cx < 0) cx = -cx; else if (wx > 0 && cx > 0) cx = -cx;
    if (wy < 0 && sy < 0) sy = -sy; else if (wy > 0 && sy > 0) sy = -sy;
    var ho = Math.atan2(sy, cx), rev = wrap(h0 + Math.PI), d = wrap(ho - rev), sep = c.bounceSep;
    if (Math.abs(d) < sep) {
      var sg = Math.abs(d) > 1e-3 ? (d > 0 ? 1 : -1) : (pref > 0 ? 1 : pref < 0 ? -1 : 1);
      var a = rev + sg * sep, b = rev - sg * sep;
      var nx = 0, ny = 0;
      if (x !== undefined) {
        var A = this.arena, R0 = c.heroR, ws = c.wallSlide;
        if (!wx) nx = x - (A.x0 + R0) < ws ? -1 : (A.x1 - R0) - x < ws ? 1 : 0;
        if (!wy) ny = y - (A.y0 + R0) < ws ? -1 : (A.y1 - R0) - y < ws ? 1 : 0;
      }
      var okA = this._inwardOk(a, wx, wy), okB = this._inwardOk(b, wx, wy);
      if ((nx || ny) && okA && okB) {
        var awayA = Math.cos(a) * -nx + Math.sin(a) * -ny, awayB = Math.cos(b) * -nx + Math.sin(b) * -ny;
        ho = awayB > awayA ? b : a;
      } else ho = okA ? a : okB ? b : a;
    }
    var m = Math.sin(c.bounceMinIn);
    cx = Math.cos(ho); sy = Math.sin(ho);
    if (wx < 0 && cx < m) cx = m; else if (wx > 0 && cx > -m) cx = -m;
    if (wy < 0 && sy < m) sy = m; else if (wy > 0 && sy > -m) sy = -m;
    return Math.atan2(sy, cx);
  };
  World.prototype._inwardOk = function (h, wx, wy) {
    var m = Math.sin(this.cfg.bounceMinIn), cx = Math.cos(h), sy = Math.sin(h);
    return !((wx < 0 && cx < m) || (wx > 0 && cx > -m) || (wy < 0 && sy < m) || (wy > 0 && sy > -m));
  };

  World.prototype._pushPath = function (x, y) {
    var cap = this.cfg.pathCap;
    this._pathHead = (this._pathHead + 1) % cap;
    this._pathX[this._pathHead] = x; this._pathY[this._pathHead] = y;
    if (this._pathLen < cap) this._pathLen++;
  };

  /** Point at arc length `d` behind Fen along the path → writes into out {x, y}. */
  World.prototype.pathPoint = function (d, out) {
    out = out || {};
    var c = this.cfg, s = this.hero, cap = c.pathCap, px = s.x, py = s.y, k, i, acc = 0;
    for (k = 0; k < this._pathLen; k++) {
      i = (this._pathHead - k + cap) % cap;
      var qx = this._pathX[i], qy = this._pathY[i], sl = Math.sqrt((qx - px) * (qx - px) + (qy - py) * (qy - py));
      if (acc + sl >= d) { var f = sl > 0 ? (d - acc) / sl : 0; out.x = px + (qx - px) * f; out.y = py + (qy - py) * f; return out; }
      acc += sl; px = qx; py = qy;
    }
    out.x = px; out.y = py;
    return out;
  };

  /* Tail gem i at arc length (i+1)·spacing behind Fen: one pass along the ring buffer. */
  World.prototype._layoutTrail = function (h) {
    var c = this.cfg, s = this.hero, T = this.trail, n = T.length;
    if (!n) return;
    var cap = c.pathCap, px = s.x, py = s.y, acc = 0, k = 0, j = 0, d = c.trailSpacing;
    var qx, qy, sl = 0, have = false, moving = clamp(s.speed / c.speed0, 0, 1.4);
    while (j < n) {
      if (!have) {
        if (k >= this._pathLen) break;
        var idx = (this._pathHead - k + cap) % cap;
        qx = this._pathX[idx]; qy = this._pathY[idx];
        sl = Math.sqrt((qx - px) * (qx - px) + (qy - py) * (qy - py));
        have = true;
      }
      if (acc + sl >= d) {
        var f = sl > 0 ? (d - acc) / sl : 0;
        this._place(T[j], j, px + (qx - px) * f, py + (qy - py) * f, h, moving);
        j++; d += c.trailSpacing;
      } else { acc += sl; px = qx; py = qy; have = false; k++; }
    }
    for (; j < n; j++) this._place(T[j], j, px, py, h, moving);   // ran out of history: stack at the oldest point
    if (h > 0) this._flutter(h);
  };

  World.prototype._place = function (t, j, x, y, h, moving) {
    var c = this.cfg;
    t.phase = j * c.bouncePhase;
    t.z = c.bounceAmp * moving * Math.abs(Math.sin(this._hop - t.phase));
    if (t.join < 1) {
      t.join = Math.min(1, t.join + h / c.joinTime);
      var e = 1 - (1 - t.join) * (1 - t.join);           // ease-out flight to the slot
      t.x = t._jx + (x - t._jx) * e; t.y = t._jy + (y - t._jy) * e;
      t.z += 18 * Math.sin(Math.PI * t.join);            // little hop onto the tail
    } else { t.x = x; t.y = y; t._jx = x; t._jy = y; }
    if (t.pop > 0) t.pop = Math.max(0, t.pop - h / (c.joinTime * 1.6));
  };

  /* Cosmetic kite-tail flutter: each gem's offset (sx, sy) is a damped spring (semi-implicit Euler, stable at
   * h = 1/120: ω·h ≈ 0.06) pulled toward wind × flutterGain × (0.3 + 0.7·i/n) — the tip streams furthest
   * downwind — plus a small flutter across the wind (a sine wave running down the tail, ∝ strength). |s| ≤ flutterMax. */
  World.prototype._flutter = function (h) {
    var c = this.cfg, T = this.trail, n = T.length, W = this.wind, ws = W.strength;
    var px = ws > 1e-6 ? -W.y / ws : 0, py = ws > 1e-6 ? W.x / ws : 0;
    var amp = c.flutterWave * Math.min(1, ws / 25), ph = this.time * c.flutterHz * TAU, k = c.flutterK, d = c.flutterDamp, M = c.flutterMax;
    for (var i = 0; i < n; i++) {
      var t = T[i], f = 0.3 + 0.7 * (n > 1 ? i / (n - 1) : 1);
      var wave = amp * f * Math.sin(ph - i * 0.9);
      var tx = W.x * c.flutterGain * f + px * wave, ty = W.y * c.flutterGain * f + py * wave;
      t._vx += (k * (tx - t.sx) - d * t._vx) * h; t._vy += (k * (ty - t.sy) - d * t._vy) * h;
      t.sx += t._vx * h; t.sy += t._vy * h;
      var L = Math.sqrt(t.sx * t.sx + t.sy * t.sy);
      if (L > M) { var q = M / L; t.sx *= q; t.sy *= q; t._vx *= q; t._vy *= q; }
    }
  };

  /* ---- gems ---- */
  World.prototype._spotOk = function (x, y, edge, minHero, self) {
    var c = this.cfg, A = this.arena, s = this.hero, i;
    if (x < A.x0 + edge || x > A.x1 - edge || y < A.y0 + edge || y > A.y1 - edge) return false;
    if (minHero > 0 && (x - s.x) * (x - s.x) + (y - s.y) * (y - s.y) < minHero * minHero) return false;
    for (i = 0; i < this.avoid.length; i++) {
      var a = this.avoid[i], rr = a.r + c.noteR + 4;
      if ((x - a.x) * (x - a.x) + (y - a.y) * (y - a.y) < rr * rr) return false;
    }
    var tc = c.spawnTrailClear;
    for (i = 0; i < this.trail.length; i++) {
      var t = this.trail[i];
      if ((x - t.x) * (x - t.x) + (y - t.y) * (y - t.y) < tc * tc) return false;
    }
    if (self === undefined) {
      var nc = c.spawnNoteClear;
      for (i = 0; i < this.notes.length; i++) {
        var n = this.notes[i];
        if ((x - n.x) * (x - n.x) + (y - n.y) * (y - n.y) < nc * nc) return false;
      }
    }
    return true;
  };

  World.prototype._findSpot = function (minDist, edge) {
    var c = this.cfg, A = this.arena, r = this.rng, e = edge || c.spawnEdge, x = 0, y = 0;
    e = Math.min(e, 0.45 * Math.min(A.x1 - A.x0, A.y1 - A.y0));
    var minD = Math.min(minDist || c.spawnMinDist, 0.4 * Math.min(A.x1 - A.x0, A.y1 - A.y0) + 40);
    for (var pass = 0; pass < 3; pass++) {
      for (var k = 0; k < 30; k++) {
        x = r.range(A.x0 + e, A.x1 - e); y = r.range(A.y0 + e, A.y1 - e);
        if (this._spotOk(x, y, e, pass === 2 ? minD * 0.5 : minD, pass === 0 ? undefined : null)) return { x: x, y: y };
      }
    }
    return { x: x, y: y };      // crowded: last candidate (always inside the arena)
  };

  /** Keep notesOnField gems in the sky (loose gems don't count); each a random kind (looks only). */
  World.prototype._fillNotes = function () {
    var c = this.cfg, n = 0, i;
    for (i = 0; i < this.notes.length; i++) if (this.notes[i].state !== 'loose') n++;
    while (n < c.notesOnField) {
      var spot = this._findSpot(), kind = this.rng.int(0, c.kinds - 1);
      this.notes.push({ id: this._nextId++, x: spot.x, y: spot.y, kind: kind, worth: 1, t: 0,
        state: 'spawn', life: 0, vx: 0, vy: 0, z: 0, vz: 0, heading: 0, _px: spot.x, _py: spot.y });
      n++;
    }
  };

  World.prototype._stepNotes = function (h) {
    var c = this.cfg, A = this.arena, m = c.noteR, i, W = this.wind;
    for (i = this.notes.length - 1; i >= 0; i--) {
      var n = this.notes[i];
      n.t += h;
      if (n.state === 'spawn' || n.state === 'idle') {
        if (n.state === 'spawn' && n.t >= c.spawnTime) n.state = 'idle';
        this._driftIdle(n, h);
        continue;
      }
      if (n.state !== 'loose') continue;
      n.life -= h;
      if (n.life <= 0) { this.notes.splice(i, 1); this._emit({ type: 'loosegone', x: n.x, y: n.y }); continue; }
      // ballistic tumble with a small bounce, then air drag; the full wind carries it the whole time
      if (n.z > 0 || n.vz > 0) {
        n.vz -= c.looseG * h; n.z += n.vz * h;
        if (n.z <= 0) {
          n.z = 0;
          if (n.vz < -60) { n.vz = -n.vz * c.looseBounce; n.vx *= 0.7; n.vy *= 0.7; } else n.vz = 0;
        }
      } else { var f = Math.exp(-c.looseFric * h); n.vx *= f; n.vy *= f; }
      n.x += (n.vx + W.x) * h; n.y += (n.vy + W.y) * h;
      if (n.x < A.x0 + m) { n.x = A.x0 + m; n.vx = Math.abs(n.vx) * 0.5; } else if (n.x > A.x1 - m) { n.x = A.x1 - m; n.vx = -Math.abs(n.vx) * 0.5; }
      if (n.y < A.y0 + m) { n.y = A.y0 + m; n.vy = Math.abs(n.vy) * 0.5; } else if (n.y > A.y1 - m) { n.y = A.y1 - m; n.vy = -Math.abs(n.vy) * 0.5; }
      if (this.avoid.length) this._outOfAvoid(n, m);
    }
  };

  /* Idle / spawning gems drift with windStarMul × wind. They stay ≥ spawnEdge inside the arena (a gem already closer
   * is simply not pushed further out) and out of the avoid circles. */
  World.prototype._driftIdle = function (n, h) {
    var c = this.cfg, A = this.arena, e = c.spawnEdge, k = c.windStarMul;
    var dx = this.wind.x * k * h, dy = this.wind.y * k * h, nx = n.x + dx, ny = n.y + dy;
    if (!((dx < 0 && nx < A.x0 + e) || (dx > 0 && nx > A.x1 - e))) n.x = nx;
    if (!((dy < 0 && ny < A.y0 + e) || (dy > 0 && ny > A.y1 - e))) n.y = ny;
    if (this.avoid.length) this._outOfAvoid(n, c.noteR + 4);
  };

  /* Push a point out of the `avoid` circles (the touch hop button), then back inside the arena. */
  World.prototype._outOfAvoid = function (p, m) {
    var A = this.arena;
    for (var k = 0; k < this.avoid.length; k++) {
      var a = this.avoid[k], dx = p.x - a.x, dy = p.y - a.y, d = Math.sqrt(dx * dx + dy * dy), R = a.r + m;
      if (d >= R) continue;
      // push toward the arena centre side so it never ends up off-screen in the corner
      var ux = d > 1 ? dx / d : -1, uy = d > 1 ? dy / d : -1;
      if (ux > 0 && a.x + R > A.x1 - m) ux = -Math.abs(ux) || -1;
      if (uy > 0 && a.y + R > A.y1 - m) uy = -Math.abs(uy) || -1;
      var L = Math.sqrt(ux * ux + uy * uy); ux /= L; uy /= L;
      p.x = clamp(a.x + ux * R, A.x0 + m, A.x1 - m); p.y = clamp(a.y + uy * R, A.y0 + m, A.y1 - m);
      if (p.vx !== undefined) { p.vx *= 0.3; p.vy *= 0.3; }
    }
  };

  /* Turn tail items [from, to) loose: scatter outward from (ox, oy) in ballistic arcs. */
  World.prototype._loosen = function (from, to, ox, oy) {
    var c = this.cfg, r = this.rng, out = this.trail.splice(from, to - from);
    for (var i = 0; i < out.length; i++) {
      var t = out[i], dx = t.x - ox, dy = t.y - oy, d = Math.sqrt(dx * dx + dy * dy);
      var ang = d > 1 ? Math.atan2(dy, dx) : r.range(0, TAU);
      ang += r.range(-0.6, 0.6);
      var sp = r.range(c.looseSpeed[0], c.looseSpeed[1]);
      // it starts where it was drawn (path + flutter), clamped inside
      var A = this.arena, m = c.noteR;
      var x = clamp(t.x + t.sx, A.x0 + m, A.x1 - m), y = clamp(t.y + t.sy, A.y0 + m, A.y1 - m);
      this.notes.push({ id: this._nextId++, x: x, y: y, kind: t.kind, worth: t.worth, t: 0, state: 'loose', life: c.looseLife,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, z: Math.max(0, t.z), vz: r.range(c.looseVz[0], c.looseVz[1]), heading: 0, _px: x, _py: y });
    }
    this._songSum();
    return out.length;
  };

  /** w.song = sum of worth over the tail (capped at songTarget). */
  World.prototype._songSum = function () {
    var s = 0;
    for (var i = 0; i < this.trail.length; i++) s += this.trail[i].worth;
    this._songRaw = s;
    this.song = Math.min(this.songTarget, s);
    return s;
  };

  /* ---- collisions: pickups, self-bonk (path positions x, y — never the flutter) ---- */
  World.prototype._collide = function () {
    var c = this.cfg, s = this.hero, i, pr = c.heroR + c.pickPad;
    for (i = 0; i < this.notes.length; i++) {
      var n = this.notes[i];
      if (n.state === 'loose' && (n.t < c.looseMinAge || n.z > 20)) continue;
      var dx = n.x - s.x, dy = n.y - s.y;
      if (dx * dx + dy * dy > pr * pr) continue;
      this.notes.splice(i, 1); i--;
      this._pick(n);
      if (this.state !== 'playing') return;
    }
    if (s.z > c.airZ || s.invuln > 0 || this._graceT > 0 || this.inEdgeZone(s.x, s.y)) return;
    var T = this.trail, br2 = c.bonkR * c.bonkR;
    for (i = c.safeNeck; i < T.length; i++) {
      var t = T[i];
      if (t.join < 1) continue;                // still hopping onto the tail
      var ex = t.x - s.x, ey = t.y - s.y;
      if (ex * ex + ey * ey < br2) { this._bonk(i); return; }
    }
  };

  /** True when (x, y) is within cfg.edgeSafe of the arena bounds (Fen-centre bounds): no bonks there. */
  World.prototype.inEdgeZone = function (x, y) {
    var c = this.cfg, A = this.arena, r = c.heroR, e = c.edgeSafe;
    return x - (A.x0 + r) < e || (A.x1 - r) - x < e || y - (A.y0 + r) < e || (A.y1 - r) - y < e;
  };

  World.prototype._pick = function (n) {
    var c = this.cfg, s = this.hero, regrab = n.state === 'loose';
    var len = this.trail.length, worth = n.worth || 1;
    var pts = regrab ? c.regrabPoints : c.notePoints + c.notePerTrail * len;
    this.trail.push({ x: n.x, y: n.y, kind: n.kind, worth: worth, z: 0, phase: len * c.bouncePhase, pop: 1, join: 0,
      sx: 0, sy: 0, _vx: 0, _vy: 0, _jx: n.x, _jy: n.y, _px: n.x, _py: n.y });
    this._songSum();
    this.score += pts; this.notesTotal++;
    s.happy = c.happyTime;
    if (regrab) { this.regrabs++; this._emit({ type: 'regrab', x: n.x, y: n.y, worth: worth }); }
    this._emit({ type: 'note', x: n.x, y: n.y, kind: n.kind, worth: worth, points: pts, song: this.song,
      index: this.trail.length - 1, regrab: regrab });
    if (this._songRaw >= this.songTarget) this._clear();
  };

  World.prototype._bonk = function (i) {
    var c = this.cfg, s = this.hero;
    this.hearts--; this.bonks++;
    s.invuln = c.invulnTime; s.dizzy = c.dizzyBonk; s.frame = 'ouch';
    var hx = this.trail[i].x, hy = this.trail[i].y;
    var lost = this._loosen(i, this.trail.length, hx, hy);
    this._emit({ type: 'bonk', x: hx, y: hy, hearts: this.hearts, lost: lost });
    if (this.hearts <= 0) this._die();
  };

  World.prototype._clear = function () {
    var c = this.cfg;
    var bonus = this.hearts * c.clearBonusPerHeart;
    this.score += bonus;
    this.hearts = Math.min(this.heartsMax, this.hearts + c.healOnClear);
    this.levelsCleared++;
    this.state = 'cleared'; this._stateT = 0;
    this._warned = false; this.gustWarn = 0;            // a pending gust warning is cancelled (no gusts outside play)
    this._emit({ type: 'songdone', level: this.level });
    this._emit({ type: 'cleared', bonus: bonus, level: this.level });
    this.notes.length = 0;
  };

  World.prototype._die = function () {
    this.state = 'dead'; this._stateT = 0;
    this._warned = false; this.gustWarn = 0;
    this._emit({ type: 'dead', score: this.score });
  };

  /** Snapshot for debug / tests. */
  World.prototype.getState = function () {
    var s = this.hero, W = this.wind, N = this.windNext;
    return {
      state: this.state, level: this.level, biome: this.biome, biomeName: BIOMES[this.biome], lap: this.lap,
      time: this.time, levelTime: this.levelTime,
      score: this.score, hearts: this.hearts, heartsMax: this.heartsMax, song: this.song, songTarget: this.songTarget,
      trail: this.trail.length, notes: this.notes.length, notesTotal: this.notesTotal, bonks: this.bonks, flips: this.flips,
      regrabs: this.regrabs, levelsCleared: this.levelsCleared,
      wind: { x: W.x, y: W.y, strength: W.strength },
      windNext: { x: N.x, y: N.y, strength: N.strength },
      gustWarn: this.gustWarn, gusts: this.gusts, gustIn: this.state === 'playing' ? Math.max(0, this._gustT) : null,
      hero: { x: s.x, y: s.y, heading: s.heading, speed: s.speed, z: s.z, flip: s.flip, dizzy: s.dizzy, invuln: s.invuln, frame: s.frame }
    };
  };

  FK.CONFIG = CONFIG;
  FK.DIFFICULTY = DIFFICULTY;
  FK.BIOMES = BIOMES;
  FK.World = World;
})(window.FK = window.FK || {});
