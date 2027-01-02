/* Tuck's Egg Parade — TE.CONFIG + TE.DIFFICULTY + TE.BIOMES + TE.World (headless, deterministic)
 *
 * ============================== CONVENTIONS ==============================
 *  Units: logical px (world coords = logical canvas coords), seconds, radians. y grows DOWN,
 *  so a POSITIVE heading change turns Tuck CLOCKWISE on screen (to her right).
 *  update(dt) accepts any dt (e.g. 0.1 × 64 at high game speed) and runs fixed sub-steps of
 *  cfg.step (1/120 s) with an accumulator: w._acc = leftover time (0..step). The result depends
 *  only on the seed and on the sub-step index at which setDir/setTarget/action are called.
 *
 *  Render interpolation: at the START of each sub-step `_px,_py` are saved on the hero, every
 *  trail item and every note (incl. the golden egg). drawX = _px + (x - _px) · (w._acc / w.cfg.step).
 *
 *  Internal names (DESIGN §1): w.hero = Tuck, w.notes = eggs in the moss, w.trail = the egg parade,
 *  biome = chapter, flip / action() = HOP (z > 0 = up high: drawn bigger, shadow shrinks).
 *
 *  Drawing hints (docs/MECHANICS.md):
 *   - hero:  centre (x, y); z = hop height; `heading`, `lean` −1..1, `facing` 1/−1, `frame`,
 *            `waddle` = step phase (rad, π per step): sway ±6° · sin(waddle), bob 2 px · |sin(waddle)|.
 *   - trail: egg at (x, y − z), rotated by `rock` (rad, + = clockwise) about its bottom. `pop` 1 → 0 just after
 *            joining (scale it up a bit). `kind` 0..3 = colour/pattern, `gold` = the golden egg.
 *   - notes: (x, y − z), rotated by `rot`. 'spawn' pops in over t / spawnTime (gold: t / goldSpawnTime);
 *            'loose' blinks when life < cfg.looseBlink; the golden egg ('flee') blinks when life < cfg.goldBlink and
 *            twinkles away during 'hide' (t / goldHideTime).
 *   - w.goldWarn = { x, y, t } during the goldLead s before a golden egg appears there (Lumi flies to it).
 * ========================================================================
 */
(function (TE) {
  'use strict';

  /* All tunables. Override per world with new TE.World({ config: {...} }) (e.g. TE.DIFFICULTY.easy). */
  var CONFIG = {
    // --- timing
    step: 1 / 120,                 // s, fixed simulation sub-step (render interpolates)
    readyTime: 1.2,                // s, 'ready' banner: Tuck waddles slowly, no pickups
    clearTime: 2.4,                // s, 'cleared' (hatch finale + page turn) before the next chapter

    // --- arena (DESIGN §2: default for 960×540; renderer overrides with setArena)
    arena: [28, 76, 932, 516],     // x0, y0, x1, y1 px (inner side of the bushes)

    // --- Tuck
    heroR: 14,                     // px, body radius (sprite is 64 px)
    speed0: 150,                   // px/s in chapter 1, lap 0 (≈ 6 s to cross the 904 px arena)
    speedPerBiome: 6,              // px/s added per chapter (0..3)
    speedLapMul: 1.08,             // × per lap (endless loops get faster)
    speedPerNote: 0.6,             // px/s per parade egg (a long parade has momentum)
    speedMax: 230,                 // px/s cap (min turning radius stays ≤ 55 px)
    readySpeed: 0.4,               // × speed while 'ready' / 'cleared' (gentle waddle)
    speedAccel: 160,               // px/s² toward the target speed (recovers a bounce dip in ≈ 0.2 s)
    turnRate: 4.2,                 // rad/s max → min radius = 150 / 4.2 ≈ 36 px
    turnGain: 9,                   // 1/s, desired turn rate = heading error × gain (then clamped)
    turnEase: 12,                  // 1/s, angular velocity eases to the desired rate (63 % in 0.08 s: no snap)
    wallSlide: 36,                 // px: within this of a bush, the part of the wish pointing into it is dropped
    targetDead: 48,                // px, pointer within this → keep heading (no orbit jitter around the finger)
    bounceGrace: 0.8,              // s, no self-bonk right after a bush bounce (the fold-back is not the kid's fault)
    leanRate: 8,                   // 1/s, lean easing
    waddleStep: 22,                // px walked per step (waddle += π per step): ≈ 6.8 steps/s at 150 px/s
    // soft bushes
    bounceDip: 0.78,               // × speed on a bounce (the soft bush absorbs a bit)
    bounceLock: 0.15,              // s, no steering after a bounce (so she doesn't turn straight back in)
    bounceGap: 0.08,               // s, min time between two `bounce` events (corner = one event)
    bounceSep: 1.05,               // rad (60°), min angle between the new heading and "straight back"
    bounceMinIn: 0.26,             // rad (15°), min angle into the arena after a bounce (no skimming the bush)

    // --- egg parade (trail)
    pathStep: 3,                   // px between recorded path points (ring buffer)
    pathCap: 2048,                 // points (≥ 6000 px of history; parade ≤ 41 × 26 px)
    trailSpacing: 24,              // px of path between consecutive eggs (egg sprite 30 × 34)
    joinTime: 0.25,                // s, a caught egg hops to the end of the parade
    bounceAmp: 3,                  // px, |sin| hop of the parade eggs (a wave runs down the line)
    bounceHz: 2.4,                 // hops per second at speed0 (scales with speed)
    bouncePhase: 0.7,              // rad per index
    safeNeck: 4,                   // parade eggs 0..safeNeck−1 never bonk (they hug the turn)
    bonkR: 17,                     // px, Tuck-centre ↔ egg-centre distance for a bonk
    airZ: 6,                       // px, above this hop height Tuck passes over her parade
    edgeSafe: 36,                  // px from the bushes (Tuck-centre bounds): no bonks in this soft strip
    // egg rocking (DESIGN §5.1): a damped spring per parade egg, rock'' = −ω²(rock − target) − 2ζω·rock'
    rockOmega: 9,                  // rad/s natural frequency (≈ 1.4 Hz: a heavy-bottomed egg)
    rockZeta: 0.35,                // damping ratio (2–3 visible swings after a turn, then rest)
    rockLean: 0.22,                // rad lean-out at full turn rate × speed0 (centripetal: leans OUT of the turn)
    rockWaddle: 0.3,               // rad waddle drive (spring filters it to ≈ ±4° at 150 px/s, more when slow)
    rockLag: 0.55,                 // rad phase lag of the waddle drive per egg down the parade
    rockMax: 0.35,                 // rad, |rock| cap (≈ 20°)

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
    jumpHeight: 28,                // px apex of z = 4·H·u(1−u) (constant gravity g = 8H/T² ≈ 530 px/s²)
    flipRecharge: 3,               // s from take-off until charged again

    // --- eggs in the moss
    kinds: 4,                      // egg kinds 0..3 (pink dots, blue zigzag, lilac stars, coral stripes): looks only
    notesOnField: 4,               // sleeping eggs in the moss (the golden egg does not count)
    noteR: 15,                     // px (sprite 30 × 34)
    pickPad: 16,                   // pick radius = heroR + pickPad
    spawnTime: 0.3,                // s pop-in
    spawnMinDist: 160,             // px from Tuck
    spawnEdge: 40,                 // px inside the arena
    spawnTrailClear: 30,           // px from any parade egg
    spawnNoteClear: 70,            // px from other eggs
    idleRock: 0.07,                // rad, sleepy rocking of an egg in the moss (rot = idleRock · sin(1.7 t + id))
    songTargets: [10, 12, 14, 16], // lullaby length (sum of worth) per chapter
    songPerLap: 2,
    songMax: 40,
    notePoints: 10, notePerTrail: 2,  // egg = 10 + 2 × parade length before the pickup
    regrabPoints: 5,
    // loose (cut-off) eggs: a little hop, then a lopsided roll
    looseLife: 4,                  // s re-collectable, then poof
    looseBlink: 1.2,               // s of blinking before vanishing (renderer)
    looseMinAge: 0.35,             // s before a loose egg can be re-grabbed (they tumble away first)
    looseSpeed: [70, 140],         // px/s outward
    looseVz: [150, 230],           // px/s up
    looseG: 700,                   // px/s² (apex 16–38 px)
    looseBounce: 0.35,             // restitution of the little bounce on the moss
    looseLand: 0.8,                // × horizontal speed kept on each touch-down
    rollR: 11,                     // px, rolling radius: rot += v / rollR
    rollDecel: 70,                 // px/s², rolling friction (constant part; with rollDrag 100 px/s stops in ≈ 1.0 s, ≈ 50 px)
    rollDrag: 0.6,                 // 1/s extra viscous drag (eases the last bit of the stop)
    rollCurve: 0.12,               // rad of heading drift per rad rolled × (lop + sin(rot)): the path curves
    rollPulse: 0.15,               // ± speed pulse with each half turn (cos 2·rot)
    bushBounce: 0.5,               // restitution against a bush (eggs and the golden egg)

    // --- golden egg (the twist, DESIGN §5.1; ported from puffin-reef-parade's golden sea star)
    goldFirst: 10,                 // s of 'playing' per chapter before the first one
    goldEvery: 18,                 // s after the previous one was caught or hid
    goldLead: 1.2,                 // s warning: w.goldWarn + `goldwarn` (Lumi flies to the spot)
    goldLife: 9,                   // s out ('spawn' + 'flee'), then it hides
    goldBlink: 2,                  // s of blinking before hiding (renderer)
    goldSpawnTime: 0.4,            // s wobbling in place (does not move yet)
    goldHideTime: 0.5,             // s Lumi twinkles it back (cannot be caught)
    goldMinDist: 160,              // px from Tuck at the warning
    goldEdge: 60,                  // px inside the arena at the warning
    goldR: 18,                     // px (sprite 36 × 40): wall margin
    goldPickPad: 20,               // pick radius = heroR + goldPickPad (a bit kinder than a normal egg)
    goldSpeed: 0.42,               // × Tuck's level speed when scared (normal: 63 px/s vs her 150)
    goldCalm: 0.45,                // × goldSpeed while Tuck is outside goldFear (a gentle wander)
    goldFear: 170,                 // px: within this it rolls away from Tuck (stronger when closer)
    goldAccel: 120,                // px/s² speed easing (no instant starts)
    goldTurn: 2.6,                 // rad/s max turn rate
    goldTurnGain: 4,               // 1/s heading error → turn rate
    goldTurnEase: 5,               // 1/s turn rate easing (63 % in 0.2 s: a soft curve, never a snap)
    goldWobble: 0.4,               // rad, heading wobble: 0.6·sin(rot) (the lopsided roll) + 0.4·sin(2.3 t)
    goldRollR: 13,                 // px, rolling radius of the (bigger) golden egg
    goldPulse: 0.2,                // ± speed pulse with each half turn
    goldWall: 80,                  // px: wall awareness band (inward push + slide along)
    goldDart: 1.3,                 // × speed while darting sideways out of a corner
    goldDartTime: 0.8,             // s a corner dart lasts (side is latched, no dithering)
    goldWorth: 5,                  // song += 5 (the golden egg counts as 5)
    goldMul: 5                     // points × 5
  };

  /* Difficulty presets: overrides merged over CONFIG. */
  var DIFFICULTY = {
    // ages 3–5: slow Tuck, 5 hearts, short lullabies, a forgiving parade, a long hop, a slow and long-lived golden egg
    easy: {
      speed0: 105, speedPerBiome: 4, heartsMax: 5,
      songTargets: [8, 9, 10, 11], songPerLap: 1, trailSpacing: 20, spawnMinDist: 110, pickPad: 28,
      jumpTime: 0.8, flipRecharge: 2.4,
      safeNeck: 8, bonkR: 12, edgeSafe: 40,
      looseLife: 5, invulnTime: 1.8,
      notesOnField: 3,
      goldLife: 13, goldSpeed: 0.28, goldFear: 140, goldPickPad: 24
    },
    // REQUIREMENT lullabies 10 / 12 / 14 / 16; trailSpacing 20 + safeNeck 8 keep a 6-year-old's bonks low
    // playtest 2027-01-02: a shorter warning + a farther spot so the golden egg never appears under Tuck
    normal: { safeNeck: 8, bonkR: 14, trailSpacing: 20, spawnMinDist: 160, targetDead: 56, notesOnField: 4, goldLead: 0.9, goldMinDist: 240, goldLife: 10 },
    // faster laps, wider turns, a longer and more spaced parade, no soft edge strip, no heal, a quicker golden egg
    hard: {
      speed0: 185, speedPerBiome: 7, speedMax: 330, speedLapMul: 1.15, turnRate: 3.6,
      songTargets: [16, 20, 24, 28], songPerLap: 3, spawnMinDist: 180, targetDead: 56,
      notesOnField: 4,
      safeNeck: 3, bonkR: 18, edgeSafe: 0, trailSpacing: 26,
      invulnTime: 1.2, looseLife: 3.5, healOnClear: 0, bounceGrace: 0.8,
      goldLife: 7, goldSpeed: 0.5, goldFear: 200, goldPickPad: 16, goldLead: 0.8, goldMinDist: 240
    }
  };

  var BIOMES = ['The Mushroom Ring', 'The Bluebell Brook', 'The Honey Hollow', 'The Moonlit Glade'];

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
    this._pathX = new Float64Array(n); this._pathY = new Float64Array(n); this._pathW = new Float64Array(n);
    this.reset();
  }
  World.CONFIG = CONFIG;

  /** reset([seed]) — level 0, score 0, full hearts, state 'ready'; Tuck at the centre heading right. */
  World.prototype.reset = function (seed) {
    var c = this.cfg;
    if (seed !== undefined) this.seed = seed;
    this.rng = new TE.RNG(this.seed);
    this.time = 0; this.steps = 0;
    this.score = 0;
    this.heartsMax = c.heartsMax; this.hearts = c.heartsMax;
    this.notesTotal = 0; this.bonks = 0; this.flips = 0; this.golds = 0; this.goldMissed = 0;
    this.regrabs = 0; this.levelsCleared = 0;
    this.goldWarn = null;
    this._acc = 0;
    this._events = [];
    this._nextId = 1;
    this._dir = null; this._target = null;
    this.hero = {
      x: 0, y: 0, heading: 0, speed: 0, turn: 0, lean: 0, jump: 0, z: 0, flip: 1, dizzy: 0, invuln: 0,
      frame: 'idle', facing: 1, waddle: 0, happy: 0, lock: 0, _px: 0, _py: 0
    };
    this._emit({ type: 'start' });
    this.startLevel(0);
    return this;
  };

  World.prototype._emit = function (e) { this._events.push(e); };
  World.prototype.drainEvents = function () { var e = this._events; this._events = []; return e; };

  /** Numbers for level i (UI / tests / sim). */
  World.prototype.levelInfo = function (i) {
    var c = this.cfg, b = i % 4, lap = Math.floor(i / 4);
    return {
      biome: b, lap: lap, name: BIOMES[b],
      songTarget: Math.min(c.songMax, c.songTargets[b] + c.songPerLap * lap),
      speed: (c.speed0 + c.speedPerBiome * b) * Math.pow(c.speedLapMul, lap)
    };
  };

  /** startLevel(i): chapter = i % 4, lap = floor(i / 4); clears parade/eggs, keeps score/hearts. */
  World.prototype.startLevel = function (i) {
    i = Math.max(0, i | 0);
    var info = this.levelInfo(i), c = this.cfg, A = this.arena, s = this.hero;
    this.level = i; this.biome = info.biome; this.lap = info.lap;
    this.songTarget = info.songTarget; this._baseSpeed = info.speed;
    this.song = 0; this._songRaw = 0;
    this.levelTime = 0;
    this.state = 'ready'; this._stateT = 0;
    this.trail = []; this.notes = [];
    this.goldWarn = null; this._goldNext = c.goldFirst;
    s.x = (A.x0 + A.x1) / 2; s.y = (A.y0 + A.y1) / 2; s.heading = 0; s.turn = 0; s.lean = 0;
    s.speed = info.speed * c.readySpeed; s.jump = 0; s.z = 0; s.flip = 1; s.dizzy = 0; s.invuln = 0;
    s.happy = 0; s.lock = 0; s.facing = 1; s.frame = 'idle'; s._px = s.x; s._py = s.y;
    this._bounceT = 0; this._graceT = 0; this._hop = 0;
    // seed the path history with a straight line behind Tuck (clamped inside the arena)
    this._pathHead = -1; this._pathLen = 0;
    for (var k = 40; k >= 0; k--) this._pushPath(Math.max(A.x0 + c.heroR, s.x - k * c.pathStep), s.y, 0);
    this._pushPath(s.x, s.y, 0);
    this._fillNotes();
    this._emit({ type: 'biome', biome: this.biome, level: i, lap: this.lap, name: BIOMES[this.biome] });
    return this;
  };

  /* ------------------------------ arena ------------------------------ */
  /** setArena(x0, y0, x1, y1, avoid): the playable rectangle (may change any time, e.g. rotation).
   *  Everything is mapped proportionally from the old arena into the new one (Tuck, path, parade, eggs, the golden
   *  egg warning spot), then clamped inside its margin; idle eggs that end up in an `avoid` circle are re-placed. */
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
        var n = this.notes[i], m = n._g ? c.goldR : c.noteR;
        n.x = clamp(mx(n.x), x0 + m, x1 - m); n.y = clamp(my(n.y), y0 + m, y1 - m); n._px = n.x; n._py = n.y;
      }
      if (this.goldWarn) {
        var e = Math.min(c.goldEdge, 0.45 * Math.min(x1 - x0, y1 - y0));
        this.goldWarn.x = clamp(mx(this.goldWarn.x), x0 + e, x1 - e); this.goldWarn.y = clamp(my(this.goldWarn.y), y0 + e, y1 - e);
      }
    }
    this.arena = { x0: x0, y0: y0, x1: x1, y1: y1 };
    this._layoutTrail(0);
    for (i = 0; i < this.trail.length; i++) { this.trail[i]._px = this.trail[i].x; this.trail[i]._py = this.trail[i].y; }
    // idle eggs under the avoid circles (or too close to the edge) → re-place; the golden egg rolls out by itself
    for (i = this.notes.length - 1; i >= 0; i--) {
      var q = this.notes[i];
      if (q._g) { if (this.avoid.length) this._outOfAvoid(q, c.goldR); q._px = q.x; q._py = q.y; continue; }
      if (q.state !== 'loose' && !this._spotOk(q.x, q.y, c.spawnEdge * 0.5, 0, q)) {
        var spot = this._findSpot();
        q.x = q._px = spot.x; q.y = q._py = spot.y;
      }
    }
    if (this.goldWarn && this.avoid.length) this._outOfAvoid(this.goldWarn, c.goldR);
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
  /** Hop if charged and not already up. Returns true when Tuck hops. */
  World.prototype.action = function () {
    var s = this.hero;
    if ((this.state !== 'playing' && this.state !== 'ready') || s.flip < 1 || s.jump > 0) return false;
    s.flip = 0; s.jump = 1e-9; this.flips++;
    this._emit({ type: 'flip', x: s.x, y: s.y });
    return true;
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
    if (st === 'playing') { this.levelTime += h; this._goldTimer(h); }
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

  /* ---- Tuck ---- */
  World.prototype._stepHero = function (h) {
    var c = this.cfg, s = this.hero, A = this.arena, st = this.state;
    // timers
    if (s.dizzy > 0) s.dizzy = Math.max(0, s.dizzy - h);
    if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - h);
    if (s.happy > 0) s.happy = Math.max(0, s.happy - h);
    if (s.lock > 0) s.lock = Math.max(0, s.lock - h);
    if (this._bounceT > 0) this._bounceT -= h;
    if (this._graceT > 0) this._graceT -= h;
    // hop: z = 4·H·u(1−u) is a ballistic arc under constant gravity 8H/T²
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
          // a finger inside her turning circle (on its side) can't be reached by turning: walk straight until she
          // can turn onto it, instead of circling it forever (same rule as TE.Bot)
          var R = Math.max(1, s.speed) / c.turnRate, hx = Math.cos(s.heading), hy = Math.sin(s.heading);
          var side = hx * dy - hy * dx >= 0 ? 1 : -1, ex = dx + hy * R * side, ey = dy - hx * R * side;
          desired = (ex * ex + ey * ey < R * R) ? s.heading : Math.atan2(dy, dx);
        }
      }
    }
    // wall slide: a wish pointing into the bush she is next to becomes "along the bush"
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
    // waddle: the step phase advances with distance walked on the moss (π per step), paused in the air
    if (s.z <= 0) { s.waddle += Math.PI * s.speed * h / c.waddleStep; if (s.waddle > TAU * 1000) s.waddle -= TAU * 1000; }
    // bushes: mirror the position back inside, deflect the heading (bounceHeading), dip the speed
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
    // facing with hysteresis
    var hc = Math.cos(s.heading);
    if (hc > 0.15) s.facing = 1; else if (hc < -0.15) s.facing = -1;
    s.frame = s.jump > 0 ? 'jump' : s.dizzy > 0 ? 'ouch' : (s.happy > 0 || st === 'cleared') ? 'happy' : 'idle';
    // path history (with the turn rate at that point: it drives the egg rocking)
    var hx2 = this._pathX[this._pathHead], hy2 = this._pathY[this._pathHead];
    var ddx = s.x - hx2, ddy = s.y - hy2;
    if (ddx * ddx + ddy * ddy >= c.pathStep * c.pathStep) this._pushPath(s.x, s.y, s.turn);
    // parade hop phase advances with distance
    this._hop += TAU * c.bounceHz * (s.speed / c.speed0) * h;
    if (this._hop > 1e4) this._hop -= TAU * 1000;
  };

  /** Bush deflection. h0 = heading into the bush; wx/wy = −1 (left/top), +1 (right/bottom), 0.
   *  1. mirror the outward component(s);
   *  2. never send Tuck straight back along her own parade: the new heading is kept ≥ bounceSep away from the reversed
   *     incoming heading (a head-on hit glances off to the side of `pref`: the player's wish, else the current turn).
   *     If (x, y) is given and another bush is within wallSlide (a corner), glance away from that one;
   *  3. never skim the bush: inward component ≥ sin(bounceMinIn) for every bush that was hit. */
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

  World.prototype._pushPath = function (x, y, turn) {
    var cap = this.cfg.pathCap;
    this._pathHead = (this._pathHead + 1) % cap;
    this._pathX[this._pathHead] = x; this._pathY[this._pathHead] = y; this._pathW[this._pathHead] = turn || 0;
    if (this._pathLen < cap) this._pathLen++;
  };

  /** Point at arc length `d` behind Tuck along the path → writes into out {x, y}. */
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

  /* Parade egg i at arc length (i+1)·spacing behind Tuck: one pass along the ring buffer. The turn rate Tuck had at
   * that point of the path (interpolated) is the egg's own turn rate now: it drives the rocking spring. */
  World.prototype._layoutTrail = function (h) {
    var c = this.cfg, s = this.hero, T = this.trail, n = T.length;
    if (!n) return;
    var cap = c.pathCap, px = s.x, py = s.y, pw = s.turn, acc = 0, k = 0, j = 0, d = c.trailSpacing;
    var qx, qy, qw, sl = 0, have = false, moving = clamp(s.speed / c.speed0, 0, 1.4);
    while (j < n) {
      if (!have) {
        if (k >= this._pathLen) break;
        var idx = (this._pathHead - k + cap) % cap;
        qx = this._pathX[idx]; qy = this._pathY[idx]; qw = this._pathW[idx];
        sl = Math.sqrt((qx - px) * (qx - px) + (qy - py) * (qy - py));
        have = true;
      }
      if (acc + sl >= d) {
        var f = sl > 0 ? (d - acc) / sl : 0;
        this._place(T[j], j, px + (qx - px) * f, py + (qy - py) * f, pw + (qw - pw) * f, h, moving);
        j++; d += c.trailSpacing;
      } else { acc += sl; px = qx; py = qy; pw = qw; have = false; k++; }
    }
    for (; j < n; j++) this._place(T[j], j, px, py, 0, h, moving);   // ran out of history: stack at the oldest point
  };

  World.prototype._place = function (t, j, x, y, turn, h, moving) {
    var c = this.cfg, s = this.hero;
    t.phase = j * c.bouncePhase;
    t.z = c.bounceAmp * moving * Math.abs(Math.sin(this._hop - t.phase));
    if (t.join < 1) {
      t.join = Math.min(1, t.join + h / c.joinTime);
      var e = 1 - (1 - t.join) * (1 - t.join);           // ease-out hop to the slot
      t.x = t._jx + (x - t._jx) * e; t.y = t._jy + (y - t._jy) * e;
      t.z += 18 * Math.sin(Math.PI * t.join);            // a little ballistic-looking hop onto the parade
    } else { t.x = x; t.y = y; t._jx = x; t._jy = y; }
    if (t.pop > 0) t.pop = Math.max(0, t.pop - h / (c.joinTime * 1.6));
    if (h > 0) {
      // rocking spring: lean OUT of the turn (centripetal accel ω·v, normalised by turnRate·speed0) + a waddle nudge
      // that lags a little more for each egg down the parade. Semi-implicit Euler (ω·h ≈ 0.075: stable).
      var lat = clamp(turn * s.speed / (c.turnRate * c.speed0), -1.5, 1.5);
      var tgt = -c.rockLean * lat + c.rockWaddle * Math.min(1, moving) * Math.sin(s.waddle - (j + 1) * c.rockLag);
      var w0 = c.rockOmega;
      t._rv += (-w0 * w0 * (t.rock - tgt) - 2 * c.rockZeta * w0 * t._rv) * h;
      t.rock += t._rv * h;
      if (t.rock > c.rockMax) { t.rock = c.rockMax; if (t._rv > 0) t._rv = 0; }
      else if (t.rock < -c.rockMax) { t.rock = -c.rockMax; if (t._rv < 0) t._rv = 0; }
    }
  };

  /* ---- eggs in the moss ---- */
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
      if (this.goldWarn) { var gw = this.goldWarn; if ((x - gw.x) * (x - gw.x) + (y - gw.y) * (y - gw.y) < nc * nc) return false; }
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

  World.prototype._newNote = function (x, y, kind, state) {
    return { id: this._nextId++, x: x, y: y, kind: kind, gold: false, worth: 1, t: 0, state: state, life: 0,
      vx: 0, vy: 0, z: 0, vz: 0, heading: 0, rot: 0, _px: x, _py: y };
  };

  /** Keep notesOnField eggs in the moss (loose eggs and the golden egg don't count); each a random kind. */
  World.prototype._fillNotes = function () {
    var c = this.cfg, n = 0, i;
    for (i = 0; i < this.notes.length; i++) if (this.notes[i].state !== 'loose' && !this.notes[i]._g) n++;
    while (n < c.notesOnField) {
      var spot = this._findSpot(), kind = this.rng.int(0, c.kinds - 1);
      this.notes.push(this._newNote(spot.x, spot.y, kind, 'spawn'));
      n++;
    }
  };

  World.prototype._stepNotes = function (h) {
    var c = this.cfg, i;
    for (i = this.notes.length - 1; i >= 0; i--) {
      var n = this.notes[i];
      n.t += h;
      if (n._g) { if (this._stepGold(n, h)) this.notes.splice(i, 1); continue; }
      if (n.state === 'spawn' || n.state === 'idle') {
        if (n.state === 'spawn' && n.t >= c.spawnTime) n.state = 'idle';
        n.rot = c.idleRock * Math.sin(1.7 * this.time + n.id);      // sleepy rocking in the moss
        continue;
      }
      if (n.state !== 'loose') continue;
      n.life -= h;
      if (n.life <= 0) { this.notes.splice(i, 1); this._emit({ type: 'loosegone', x: n.x, y: n.y }); continue; }
      this._rollLoose(n, h);
    }
  };

  /* A loose egg: ballistic hop (gravity looseG) with soft bounces on the moss, then a lopsided roll.
   *   rolling: v −= (rollDecel + rollDrag·v)·h (rolling friction: stops in finite time),
   *            rot += v / rollR · h (it really rolls), heading += rollCurve·(lop + sin rot)·(v / rollR)·h
   *            (an egg is lopsided: its path curves toward its narrow end and wobbles with each turn),
   *            displacement × (1 + rollPulse·cos 2·rot) (speeds up / slows with each half turn).
   *   bushes: reflect the velocity component into the bush × bushBounce. */
  World.prototype._rollLoose = function (n, h) {
    var c = this.cfg, A = this.arena, m = c.noteR;
    var v = Math.sqrt(n.vx * n.vx + n.vy * n.vy);
    if (n.z > 0 || n.vz > 0) {
      n.vz -= c.looseG * h; n.z += n.vz * h;
      if (n.z <= 0) {
        n.z = 0;
        if (n.vz < -60) { n.vz = -n.vz * c.looseBounce; n.vx *= c.looseLand; n.vy *= c.looseLand; } else n.vz = 0;
      }
      n.rot += v / c.rollR * h * (n._spin || 1);                  // tumbling in the air
      n.x += n.vx * h; n.y += n.vy * h;
    } else if (v > 0) {
      var v2 = Math.max(0, v - (c.rollDecel + c.rollDrag * v) * h);
      var hd = Math.atan2(n.vy, n.vx);
      var dr = v2 / c.rollR * h;
      n.rot += dr * (n._spin || 1);
      hd += c.rollCurve * ((n._lop || 0) + Math.sin(n.rot)) * dr;
      n.vx = Math.cos(hd) * v2; n.vy = Math.sin(hd) * v2; n.heading = hd;
      var k = 1 + c.rollPulse * Math.cos(2 * n.rot);
      n.x += n.vx * k * h; n.y += n.vy * k * h;
      if (v2 <= 0) { n.vx = 0; n.vy = 0; }
    }
    var b = c.bushBounce;
    if (n.x < A.x0 + m) { n.x = A.x0 + m; n.vx = Math.abs(n.vx) * b; } else if (n.x > A.x1 - m) { n.x = A.x1 - m; n.vx = -Math.abs(n.vx) * b; }
    if (n.y < A.y0 + m) { n.y = A.y0 + m; n.vy = Math.abs(n.vy) * b; } else if (n.y > A.y1 - m) { n.y = A.y1 - m; n.vy = -Math.abs(n.vy) * b; }
    if (this.avoid.length) this._outOfAvoid(n, m);
  };

  /* Push a point out of the `avoid` circles (the touch hop button, the nest), then back inside the arena. */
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
      if (p.vx !== undefined && !p._g) { p.vx *= 0.3; p.vy *= 0.3; }
    }
  };

  /* ---- golden egg (DESIGN §5.1) ---- */
  /** The live golden egg (state 'spawn' | 'flee' | 'hide'), or null. A cut-off golden parade egg is 'loose', not this. */
  World.prototype.goldNow = function () {
    for (var i = 0; i < this.notes.length; i++) if (this.notes[i]._g) return this.notes[i];
    return null;
  };

  /* The gold clock runs only while 'playing' and only while no golden egg is out. goldLead s before 0 the spot is
   * chosen and announced (w.goldWarn, `goldwarn`); at 0 the egg appears there (`goldspawn`). */
  World.prototype._goldTimer = function (h) {
    if (this.goldNow()) return;
    var c = this.cfg;
    this._goldNext -= h;
    if (!this.goldWarn && this._goldNext <= c.goldLead) this._warnGold();
    if (this.goldWarn) this.goldWarn.t = Math.max(0, this._goldNext);
    if (this._goldNext <= 0) this._spawnGold();
  };

  World.prototype._warnGold = function () {
    var c = this.cfg, spot = this._findSpot(c.goldMinDist, c.goldEdge);
    this.goldWarn = { x: spot.x, y: spot.y, t: Math.max(0, this._goldNext) };
    this._emit({ type: 'goldwarn', x: spot.x, y: spot.y, lead: this.goldWarn.t });
    return this.goldWarn;
  };

  /** Test / debug hook. spawnGold(): start the warning now (Lumi flies, the egg appears goldLead s later), returns
   *  w.goldWarn. spawnGold(true): the egg appears right now (no warning), returns it. No-op (returns the live egg /
   *  warning) if one is already out / announced. */
  World.prototype.spawnGold = function (instant) {
    var g = this.goldNow();
    if (g) return g;
    if (instant) { if (!this.goldWarn) this._warnGold(); return this._spawnGold(); }
    if (this.goldWarn) return this.goldWarn;
    this._goldNext = this.cfg.goldLead;
    return this._warnGold();
  };

  World.prototype._spawnGold = function () {
    var c = this.cfg, r = this.rng, s = this.hero, W = this.goldWarn, A = this.arena, m = c.goldR;
    var x = clamp(W.x, A.x0 + m, A.x1 - m), y = clamp(W.y, A.y0 + m, A.y1 - m);
    this.goldWarn = null;
    // away from Tuck at first, with a random swerve
    var h0 = Math.atan2(y - s.y, x - s.x) + r.range(-1.2, 1.2);
    var g = this._newNote(x, y, r.int(0, c.kinds - 1), 'spawn');
    g.gold = true; g.worth = c.goldWorth; g.life = c.goldLife; g.heading = h0;
    g.speed = 0; g.turn = 0; g._g = true; g._wander = h0;
    g._ph1 = r.range(0, TAU); g._ph2 = r.range(0, TAU); g._ph3 = r.range(0, TAU);
    g._dartT = 0; g._dartX = 0; g._dartY = 0;
    this.notes.push(g);
    this._goldNext = c.goldEvery;
    this._emit({ type: 'goldspawn', x: g.x, y: g.y, id: g.id });
    return g;
  };

  /* Steering model (all eased, so it reads as a rolling egg with a mind of its own, not a cursor):
   *   desired direction D = wander (slowly drifting heading)
   *                       + flee: away from Tuck × 3·(1 − d/goldFear)   (only within goldFear)
   *                       + walls: inward push ∝ (1 − dw/goldWall)² for each wall in the band
   *                       + avoid circles: pushed out the same way
   *   slide: the into-wall part of D is faded out near a wall, so it rolls along instead of pressing in;
   *   corner escape: when scared and the walls cancel the flee (|D| small or ≥ 2 walls near), it darts
   *     sideways — perpendicular to Tuck's approach, the side with more room / against her motion —
   *     for goldDartTime at goldDart × speed (side latched).
   *   heading turns toward atan2(D) + wobble (0.6·sin(rot): the lopsided roll, + 0.4·sin(2.3 t)) with an eased,
   *   capped turn rate; speed eases to goldSpeed × level speed × (goldCalm … 1 by fear) (× goldDart while darting).
   *   The egg roll: rot += speed / goldRollR · h; the displacement pulses × (1 + goldPulse·cos 2·rot).
   *   A hard clamp keeps it inside the arena.
   * Returns true when it should be removed (finished hiding). */
  World.prototype._stepGold = function (g, h) {
    var c = this.cfg, A = this.arena, s = this.hero, m = c.goldR;
    if (g.state === 'spawn') {
      g.life -= h;
      // wobbles in place as Lumi's magic settles: a decaying rock (~3 Hz)
      g.rot = 0.35 * Math.sin(TAU * 3 * g.t) * (1 - 0.7 * g.t / c.goldSpawnTime);
      if (g.t >= c.goldSpawnTime) { g.state = 'flee'; g.t = 0; }
      return false;
    }
    if (g.state === 'hide') {
      g.speed = Math.max(0, g.speed - 4 * c.goldAccel * h);
      g.x += Math.cos(g.heading) * g.speed * h; g.y += Math.sin(g.heading) * g.speed * h;
      g.rot += g.speed / c.goldRollR * h;
      g.x = clamp(g.x, A.x0 + m, A.x1 - m); g.y = clamp(g.y, A.y0 + m, A.y1 - m);
      g.vx = Math.cos(g.heading) * g.speed; g.vy = Math.sin(g.heading) * g.speed;
      if (g.t >= c.goldHideTime) { this._goldNext = c.goldEvery; return true; }
      return false;
    }
    // --- flee
    if (this.state === 'playing') g.life -= h;
    if (g.life <= 0 && this.state === 'playing') {
      g.state = 'hide'; g.t = 0; this.goldMissed++;
      this._emit({ type: 'goldhide', x: g.x, y: g.y, id: g.id });
      return false;
    }
    var T = this.time;
    g._wander = wrap(g._wander + (0.8 * Math.sin(T * 0.53 + g._ph1) + 0.5 * Math.sin(T * 1.27 + g._ph2)) * h);
    var Dx = Math.cos(g._wander), Dy = Math.sin(g._wander);
    var ax = g.x - s.x, ay = g.y - s.y, d = Math.sqrt(ax * ax + ay * ay) || 1;
    ax /= d; ay /= d;
    var fear = this.state === 'playing' ? clamp(1 - d / c.goldFear, 0, 1) : 0;
    if (fear > 0) { Dx += ax * 3 * fear; Dy += ay * 3 * fear; }
    // walls: distances from the egg centre to each wall (its own margin included)
    var W = c.goldWall, dl = g.x - (A.x0 + m), dr = (A.x1 - m) - g.x, dt = g.y - (A.y0 + m), db = (A.y1 - m) - g.y;
    var near = 0, k;
    if (dl < W) { k = 1 - dl / W; Dx += 2.2 * k * k; near++; }
    if (dr < W) { k = 1 - dr / W; Dx -= 2.2 * k * k; near++; }
    if (dt < W) { k = 1 - dt / W; Dy += 2.2 * k * k; near++; }
    if (db < W) { k = 1 - db / W; Dy -= 2.2 * k * k; near++; }
    for (var i = 0; i < this.avoid.length; i++) {
      var av = this.avoid[i], ox = g.x - av.x, oy = g.y - av.y, od = Math.sqrt(ox * ox + oy * oy) || 1;
      if (od < av.r + m + 50) { k = clamp(1 - (od - av.r - m) / 50, 0, 1.5); Dx += 2.2 * k * ox / od; Dy += 2.2 * k * oy / od; }
    }
    // slide: fade out the component pressing into a close wall
    var S = W * 0.5;
    if (Dx < 0 && dl < S) Dx *= dl / S; else if (Dx > 0 && dr < S) Dx *= dr / S;
    if (Dy < 0 && dt < S) Dy *= dt / S; else if (Dy > 0 && db < S) Dy *= db / S;
    // corner escape: dart sideways across Tuck's approach (side latched for goldDartTime)
    var L = Math.sqrt(Dx * Dx + Dy * Dy);
    if (g._dartT > 0) g._dartT -= h;
    else if (fear > 0.25 && (near >= 2 || L < 0.7)) {
      var px = -ay, py = ax, cxm = (A.x0 + A.x1) / 2 - g.x, cym = (A.y0 + A.y1) / 2 - g.y, cl = Math.sqrt(cxm * cxm + cym * cym) || 1;
      var hvx = Math.cos(s.heading), hvy = Math.sin(s.heading);
      var score = (px * cxm + py * cym) / cl - 0.8 * (px * hvx + py * hvy);
      if (score < 0) { px = -px; py = -py; }
      g._dartX = px; g._dartY = py; g._dartT = c.goldDartTime;
    }
    var dart = g._dartT > 0;
    if (dart) {
      Dx += g._dartX * 2.5; Dy += g._dartY * 2.5;
      if (Dx < 0 && dl < S) Dx *= dl / S; else if (Dx > 0 && dr < S) Dx *= dr / S;
      if (Dy < 0 && dt < S) Dy *= dt / S; else if (Dy > 0 && db < S) Dy *= db / S;
    }
    var want = (Dx * Dx + Dy * Dy > 1e-8 ? Math.atan2(Dy, Dx) : g.heading) +
      c.goldWobble * (0.6 * Math.sin(g.rot) + 0.4 * Math.sin(T * 2.3 + g._ph3));
    var cmd = clamp(wrap(want - g.heading) * c.goldTurnGain, -c.goldTurn, c.goldTurn) * (dart ? 1.4 : 1);
    g.turn += (cmd - g.turn) * (1 - Math.exp(-c.goldTurnEase * h));
    g.heading = wrap(g.heading + g.turn * h);
    var vt = this._baseSpeed * c.goldSpeed * (c.goldCalm + (1 - c.goldCalm) * fear) * (dart ? c.goldDart : 1);
    if (this.state !== 'playing') vt *= 0.5;
    var dv = c.goldAccel * h;
    g.speed = g.speed < vt ? Math.min(vt, g.speed + dv) : Math.max(vt, g.speed - dv);
    // the egg roll
    g.rot += g.speed / c.goldRollR * h;
    if (g.rot > TAU * 1000) g.rot -= TAU * 1000;
    var pulse = 1 + c.goldPulse * Math.cos(2 * g.rot), step = g.speed * pulse * h;
    g.x += Math.cos(g.heading) * step; g.y += Math.sin(g.heading) * step;
    // hard bounds: clamp the position (it rolls along the bush); the heading is never snapped — the slide and
    // inward push above already turn the wish along / away from the wall, so it curves off smoothly
    var x0 = g.x, y0 = g.y;
    g.x = clamp(g.x, A.x0 + m, A.x1 - m); g.y = clamp(g.y, A.y0 + m, A.y1 - m);
    if (this.avoid.length) this._outOfAvoid(g, m);
    // velocity = actual mean motion this step (what the renderer and the bot see; the pulse is left out)
    var mvx = Math.cos(g.heading) * g.speed, mvy = Math.sin(g.heading) * g.speed;
    if (g.x !== x0) mvx = 0;
    if (g.y !== y0) mvy = 0;
    g.vx = mvx; g.vy = mvy;
    return false;
  };

  /* Turn parade items [from, to) loose: scatter outward from (ox, oy) in little hops, then they roll. */
  World.prototype._loosen = function (from, to, ox, oy) {
    var c = this.cfg, r = this.rng, out = this.trail.splice(from, to - from), A = this.arena, m = c.noteR;
    for (var i = 0; i < out.length; i++) {
      var t = out[i], dx = t.x - ox, dy = t.y - oy, d = Math.sqrt(dx * dx + dy * dy);
      var ang = d > 1 ? Math.atan2(dy, dx) : r.range(0, TAU);
      ang += r.range(-0.6, 0.6);
      var sp = r.range(c.looseSpeed[0], c.looseSpeed[1]);
      var x = clamp(t.x, A.x0 + m, A.x1 - m), y = clamp(t.y, A.y0 + m, A.y1 - m);
      var n = this._newNote(x, y, t.kind, 'loose');
      n.gold = !!t.gold; n.worth = t.worth; n.life = c.looseLife;
      n.vx = Math.cos(ang) * sp; n.vy = Math.sin(ang) * sp; n.heading = ang;
      n.z = Math.max(0, t.z); n.vz = r.range(c.looseVz[0], c.looseVz[1]);
      n.rot = t.rock || 0; n._spin = r.sign(); n._lop = r.sign() * r.range(0.3, 0.7);
      this.notes.push(n);
    }
    this._songSum();
    return out.length;
  };

  /** w.song = sum of worth over the parade (capped at songTarget). */
  World.prototype._songSum = function () {
    var s = 0;
    for (var i = 0; i < this.trail.length; i++) s += this.trail[i].worth;
    this._songRaw = s;
    this.song = Math.min(this.songTarget, s);
    return s;
  };

  /* ---- collisions: pickups, self-bonk (path positions x, y) ---- */
  World.prototype._collide = function () {
    var c = this.cfg, s = this.hero, i, pr = c.heroR + c.pickPad, gr = c.heroR + c.goldPickPad;
    for (i = 0; i < this.notes.length; i++) {
      var n = this.notes[i];
      if (n.state === 'loose' && (n.t < c.looseMinAge || n.z > 20)) continue;
      if (n.state === 'hide') continue;
      var dx = n.x - s.x, dy = n.y - s.y, R = n._g ? gr : pr;
      if (dx * dx + dy * dy > R * R) continue;
      this.notes.splice(i, 1); i--;
      this._pick(n);
      if (this.state !== 'playing') return;
    }
    if (s.z > c.airZ || s.invuln > 0 || this._graceT > 0 || this.inEdgeZone(s.x, s.y)) return;
    var T = this.trail, br2 = c.bonkR * c.bonkR;
    for (i = c.safeNeck; i < T.length; i++) {
      var t = T[i];
      if (t.join < 1) continue;                // still hopping onto the parade
      var ex = t.x - s.x, ey = t.y - s.y;
      if (ex * ex + ey * ey < br2) { this._bonk(i); return; }
    }
  };

  /** True when (x, y) is within cfg.edgeSafe of the arena bounds (Tuck-centre bounds): no bonks there. */
  World.prototype.inEdgeZone = function (x, y) {
    var c = this.cfg, A = this.arena, r = c.heroR, e = c.edgeSafe;
    return x - (A.x0 + r) < e || (A.x1 - r) - x < e || y - (A.y0 + r) < e || (A.y1 - r) - y < e;
  };

  World.prototype._pick = function (n) {
    var c = this.cfg, s = this.hero, regrab = n.state === 'loose', golden = !!n._g;
    var len = this.trail.length, worth = n.worth || 1;
    var pts = regrab ? c.regrabPoints : (c.notePoints + c.notePerTrail * len) * (n.gold ? c.goldMul : 1);
    this.trail.push({ x: n.x, y: n.y, kind: n.kind, gold: !!n.gold, worth: worth, z: 0, phase: len * c.bouncePhase, pop: 1,
      rock: 0, join: 0, _rv: 0, _jx: n.x, _jy: n.y, _px: n.x, _py: n.y });
    this._songSum();
    this.score += pts; this.notesTotal++;
    s.happy = c.happyTime;
    if (regrab) { this.regrabs++; this._emit({ type: 'regrab', x: n.x, y: n.y, gold: !!n.gold, worth: worth }); }
    this._emit({ type: 'note', x: n.x, y: n.y, kind: n.kind, gold: !!n.gold, worth: worth, points: pts, song: this.song,
      index: this.trail.length - 1, regrab: regrab });
    if (golden) {
      this.golds++; this._goldNext = c.goldEvery;
      this._emit({ type: 'gold', x: n.x, y: n.y, points: pts, worth: worth, id: n.id });
    }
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

  /* Lullaby done: songdone → hatch {eggs} (the parade right now, then it is cleared: the chicks take over) → cleared. */
  World.prototype._clear = function () {
    var c = this.cfg;
    var bonus = this.hearts * c.clearBonusPerHeart;
    this.score += bonus;
    this.hearts = Math.min(this.heartsMax, this.hearts + c.healOnClear);
    this.levelsCleared++;
    this.state = 'cleared'; this._stateT = 0;
    this.goldWarn = null;                                 // a pending golden egg is cancelled
    var eggs = [];
    for (var i = 0; i < this.trail.length; i++) { var t = this.trail[i]; eggs.push({ x: t.x, y: t.y, kind: t.kind, gold: !!t.gold }); }
    this._emit({ type: 'songdone', level: this.level });
    this._emit({ type: 'hatch', eggs: eggs, level: this.level });
    this._emit({ type: 'cleared', bonus: bonus, level: this.level });
    this.trail = [];
    this.notes.length = 0;
  };

  World.prototype._die = function () {
    this.state = 'dead'; this._stateT = 0;
    this.goldWarn = null;
    this._emit({ type: 'dead', score: this.score });
  };

  /** Snapshot for debug / tests. */
  World.prototype.getState = function () {
    var s = this.hero, g = this.goldNow(), W = this.goldWarn;
    return {
      state: this.state, level: this.level, biome: this.biome, biomeName: BIOMES[this.biome], lap: this.lap,
      time: this.time, levelTime: this.levelTime,
      score: this.score, hearts: this.hearts, heartsMax: this.heartsMax, song: this.song, songTarget: this.songTarget,
      trail: this.trail.length, notes: this.notes.length, notesTotal: this.notesTotal, bonks: this.bonks, flips: this.flips,
      regrabs: this.regrabs, levelsCleared: this.levelsCleared, golds: this.golds, goldMissed: this.goldMissed,
      gold: g ? { x: g.x, y: g.y, state: g.state, life: g.life } : null,
      goldWarn: W ? { x: W.x, y: W.y, t: W.t } : null,
      goldIn: this.state === 'playing' && !g ? Math.max(0, this._goldNext) : null,
      hero: { x: s.x, y: s.y, heading: s.heading, speed: s.speed, z: s.z, flip: s.flip, dizzy: s.dizzy, invuln: s.invuln, frame: s.frame, waddle: s.waddle }
    };
  };

  TE.CONFIG = CONFIG;
  TE.DIFFICULTY = DIFFICULTY;
  TE.BIOMES = BIOMES;
  TE.World = World;
})(window.TE = window.TE || {});
