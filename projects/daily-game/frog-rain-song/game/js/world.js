/* Plink's Rain Song — PRS.CONFIG, PRS.DIFFICULTY, PRS.PLATS, PRS.World
 * Headless, deterministic simulation (no DOM). Contract: docs/DESIGN.md §5. Numbers: docs/MECHANICS.md.
 *
 * Conventions
 *  - Logical stage 960×540 px, y DOWN, px / seconds / radians.
 *  - Every entity x is SCREEN x inside the 960 frame. The garden scrolls LEFT at w.scrollSpeed px/s
 *    (w.scroll = total distance). Plink's home is FROG_X = 280; frog.x moves (wind drift while airborne,
 *    the aimed mushroom / rescue boing) and walks back to FROG_X while standing: always use frog.x / prevX.
 *  - frog.y is the FEET line. The body (hit circle r frogR) is centred bodyY px above the feet.
 *  - Rotations: positive = clockwise on screen = Plink's nose DOWN (he faces right).
 *  - update(dt) runs fixed sub-steps of CONFIG.step (1/120 s) with an accumulator, so a run only
 *    depends on seed + difficulty + the step index at which hop() is called.
 *    w.alpha = leftover/step in [0,1) for render interpolation (lerp prev* → current).
 *
 *   const w = new PRS.World({ seed, difficulty: 'easy'|'normal'|'hard', level: 0, config: {} });
 *   w.reset(); w.hop() → bool; w.update(dt); w.drainEvents(); w.getState(); w.gotoLevel(i);
 *   w.hitShapes() → [{kind:'circle'|'rect', …, tag}]
 *   w.windAt(tau) → forecast of the current warning/gust; w.simulate(state, opts) → flight prediction (bot, tests)
 */
(function (PRS) {
  'use strict';

  var TAU = Math.PI * 2;

  /* ------------------------------------------------------------------ CONFIG
   * Base values = NORMAL. PRS.DIFFICULTY.easy/hard override some keys. */
  var CONFIG = {
    // --- stage / timing
    width: 960, height: 540,        // px, logical stage
    step: 1 / 120,                  // s, fixed sub-step: crisp input timing, springs stable, ≤ 9 px fall per step
    maxFrame: 0.25,                 // s, longest dt one update() will simulate (tab-switch guard)
    waterY: 488,                    // px, puddle surface (WATER_Y): feet reaching it = splash
    frogX: 280,                     // px, Plink's home screen x (FROG_X)
    spawnX: 1300,                   // px, platforms are generated until the last right edge passes this (SPAWN_X)
    despawnX: -300,                 // px, things whose right edge is left of this are removed

    // --- Plink's body (frog_*.svg 120×120: feet line y 112, body centre (60,72) → 40 px above the feet)
    frogR: 30,                      // px, body hit circle (notes only: platforms use the feet)
    bodyY: 40,                      // px, body centre above the feet
    noteR: 22,                      // px, note hit circle (drawn 44×44)
    noteForgive: 6,                 // px, added to the pickup distance (kid-friendly grabs)
    footSlack: 8,                   // px, feet may be this far past a platform's walkable halfW and still land/stand

    // --- hop (single hop: rise = hopV²/2g = 160 px, apex 0.40 s, same-level airtime 0.80 s)
    gravity: 2000,                  // px/s², snappy cartoon hop (≈ 2× a floaty flyer)
    hopV: 800,                      // px/s, vy is SET to −hopV on a hop → every tap feels identical
    hopV2: 620,                     // px/s, double hop (rise 96 px): a smaller "oops" save, not a second full hop
    maxFall: 1100,                  // px/s, terminal fall (≈ the speed after falling 300 px)
    coyote: 0.1,                    // s, a hop still counts as a ground hop this long after walking off an edge
    buffer: 0.12,                   // s, a tap this long before landing hops on landing
    hopCooldown: 0.05,              // s, swallow double events (touch + click) from one tap

    // --- the mushroom and the rescue boing are AIMED (see _aim): small vx so they land on a platform
    mushV: 1000,                    // px/s, auto bounce from a mushroom cap (rise 250 px)
    rescueV: 1050,                  // px/s, boing out of a puddle (rise 276 px, ≈1.05 s up and back to a pad)
    aimVxMax: 220,                  // px/s, largest sideways correction an aimed bounce may use
    aimMargin: 22,                  // px, aimed landings stay this far inside the walkable top
    aimRoom: 240,                   // px, during an aimed flight frog.x may go FROG_X ± this (on screen 40…520)
    aimSkip: 70,                    // px/s of correction a farther platform must save before the aim skips a nearer one
    aimFront: 0.25,                 // aimed landings go no further than this × walkable half-width BEFORE the centre

    // --- wind drift and walking home
    windDriftMax: 60,               // px, airborne side drift around FROG_X (DESIGN §2)
    groundReturn: 1.5,              // 1/s, standing: frog.x eases back to FROG_X (he walks a little faster than the garden)
    groundReturnMax: 50,            // px/s, cap on that walk-back (≤ 23 % of the scroll: hop windows stay honest)

    // --- squash / tilt (frog.squash: 1 normal, <1 squashed, >1 stretched; scaleX ≈ 2 − squash)
    squashHz: 4,                    // Hz, spring natural frequency
    squashDamp: 0.4,                // damping ratio (a little wobble)
    squashLand: 7,                  // 1/s velocity kick down on landing (× impact 0.3…1) → ≈0.8 at hard landings
    squashHop: 4,                   // 1/s velocity kick up on a hop → stretch ≈1.1
    crouchTime: 0.12,               // s, 'crouch' pose right after landing
    tiltMax: 0.32,                  // rad, ±18°: nose up rising, nose down falling
    tiltVyFull: 900,                // px/s, |vy| that maps to full tilt
    tiltRate: 10,                   // 1/s, exponential approach of rot

    // --- platforms
    padKick: 0.012,                 // px/s → px/s: landing impact into the pad's sink spring (≈ 9 px dip)
    padHz: 2.2,                     // Hz, pad bob spring
    padDamp: 0.28,                  // damping ratio: a few visible bobs
    padRest: 3,                     // px, steady dip while Plink sits on it
    padSinkMax: 9,                  // px, clamp (stays above the water line minus the feet)
    padIdleAmp: 1.5,                // px, idle bob on the ripples
    padIdleHz: 0.45,                // Hz
    mushKick: 10,                   // 1/s, cap squash spring kick on a bounce (peaks ≈0.8)
    mushHz: 4.5,                    // Hz
    mushDamp: 0.3,                  // damping ratio (jelly wobble)

    // --- hearts / hurt
    hearts: 3, maxHearts: 3,
    notesPerHeart: 60,              // one heart back every N notes (if not full)
    hurtTime: 2.0,                  // s, safe blink after a splash (covers the rescue boing + landing)

    // --- down / over
    downRest: 1.0,                  // s asleep on the nap pad before 'over'
    downMax: 4,                     // s, safety: 'over' at the latest this long after 'down'
    downScrollDecel: 3,             // 1/s, the garden slows to a stop

    // --- scroll and chapters
    scrollSpeed: 235,               // px/s, base garden speed
    zoneSpeedStep: 0.05,            // +5 % per chapter
    loopSpeedStep: 0.08,            // +8 % per round of the book
    loopSpeedMaxLoops: 4,           // cap the round bonus (+32 %)
    scrollEase: 1.2,                // 1/s, speed changes between chapters ease in
    levelLen: 60,                   // s per chapter
    easyStart: 3,                   // s of the run: calm, low and wide platforms with a big tap window
    melodyLen: 16,                  // notes in a chapter tune (note.pitch wraps)

    // --- generation (docs/MECHANICS.md §3)
    landMargin: 10,                 // px, a generated landing keeps the feet this far inside the walkable top
    riseMargin: 28,                 // px, a rising step stays this far below the apex of a single hop
    winCalm: 0.25,                  // s, calm wind: the hop moment that lands on the next platform is a window ≥ this
    winGust: 0.12,                  // s, the same window in the worst gust that can blow (still a single hop)
    winEasy: 0.45,                  // s, window in the first seconds and for the first gap of every chapter
    edgeSafe: 0,                    // s: if > 0, a hop this long AFTER walking off the edge (coyote) still lands (Easy: late tappers)
    gapMin: 40,                     // px, minimum puddle between walkable edges (sprites overhang ≈15 px)
    gapMax: 170,                    // px, cap (keeps the garden busy)
    aimUse: 0.7,                    // fraction of aimVxMax the generator may count on after a mushroom
    kinds: [                        // kind weights per zone (gate, pond, patch, night)
      { bed: 3, stone: 3, pad: 1.5, bucket: 1 },
      { pad: 5, stone: 2, bed: 1, bucket: 0.6 },
      { pot: 3, mush: 2, potTall: 1.5, bucket: 1.5, bed: 1, stone: 1 },
      { pad: 2, stone: 2, bed: 1.5, bucket: 1.5, pot: 1.5, mush: 1.5, potTall: 1 }
    ],
    easyKinds: { bed: 2, stone: 1 },
    noteArcChance: 0.6,             // chance a gap carries notes along its hop arc
    noteArcMax: 3,                  // notes per arc (1…this)
    noteAboveChance: 0.25,          // chance of a walk-through note above a bed / bucket / pot
    noteBounce: 2,                  // notes high on a mushroom bounce
    noteBobAmp: 4,                  // px
    noteBobHz: 0.6,                 // Hz
    noteSway: 0.18,                 // rad, gentle swing; + lean × noteLean in the wind
    noteLean: 0.35,                 // rad at full wind lean

    // --- wind gusts (DESIGN §5, MECHANICS §5). Per zone: every = s from one gust START to the next
    // (× gustRate); len = s of push; str = strength factor (× gustStrength); dirs = allowed directions.
    gustZone: [
      { every: [11, 15], len: 2.4, str: 0.8, dirs: ['fwd', 'back'] },
      { every: [9, 12.5], len: 2.6, str: 0.9, dirs: ['fwd', 'back', 'up'] },
      { every: [8, 11], len: 2.8, str: 1.0, dirs: ['fwd', 'back', 'up', 'down'] },
      { every: [7.5, 10.5], len: 3.0, str: 1.05, dirs: ['fwd', 'back', 'up', 'down'] }
    ],
    firstGust: 6,                   // s, no push in the first 6 s of a chapter
    firstGustJitter: 3,             // s, + U(0, this)
    gustEndPad: 1,                  // s, a gust ends at least this long before the chapter ends
    gustWarn: 1.5,                  // s of warning (gustWarn event, windsock turns) before the push
    gustEase: 0.5,                  // s, smoothstep ease in / out of k
    gustAccel: 70,                  // px/s², fwd/back sideways push on Plink in the air (drift ≈ 22 px per hop)
    gustScroll: 0.1,                // fraction: tailwind scroll ×(1+0.1k), headwind ×(1−0.1k) (stronger = mostly beds, see MECHANICS §5)
    gustLift: 0.15,                 // fraction: up gust gravity ×(1−0.15k) (floaty: hops ≈ 9 % longer, 18 % higher)
    gustPush: 0.22,                 // fraction: down gust gravity ×(1+0.22k) (hops ≈ 10 % shorter and lower)
    gustStrength: 1,                // × every strength (Easy gentler)
    gustRate: 1,                    // × gustZone.every (Easy rarer)
    sockIdle: 0.18,                 // windsock heading when calm (a lazy breeze, ±)
    sockRate: 2.5,                  // 1/s, windsock / lean easing

    // --- night lantern (zone 3)
    lampRadius: 190,                // px
    lampDX: 14, lampDY: 100,        // px, lantern on the hood: offset from the feet (rotates with Plink)

    // --- scoring
    notePoints: 1, landPoints: 1, cleanBonus: 5
  };

  var DIFFICULTY = {
    easy: {   // floaty and slow: a 4–6-year-old who taps late/early (rise 175 px, airtime 1.0 s)
      scrollSpeed: 150, gravity: 1400, hopV: 700, hopV2: 540, maxFall: 900, mushV: 860, rescueV: 900,
      zoneSpeedStep: 0.03, coyote: 0.15, buffer: 0.18, footSlack: 14, hearts: 5, maxHearts: 5, notesPerHeart: 12, hurtTime: 2.6,
      gustStrength: 0.6, gustRate: 1.3, gustAccel: 35, edgeSafe: 0.05, winCalm: 0.36, winGust: 0.2, winEasy: 0.6, gapMin: 34, gapMax: 130,
      lampRadius: 220, tiltVyFull: 700, noteForgive: 10
    },
    normal: {},
    hard: {   // rise 168 px, airtime 0.78 s
      scrollSpeed: 260, gravity: 2200, hopV: 860, hopV2: 660, maxFall: 1200, mushV: 1080, rescueV: 1120,
      coyote: 0.08, buffer: 0.1, notesPerHeart: 80, hurtTime: 1.6, gustLift: 0.2, gustStrength: 1.15, gustRate: 0.85,
      winCalm: 0.2, winGust: 0.1, winEasy: 0.35, gapMin: 46, gapMax: 200, lampRadius: 165, noteForgive: 3
    }
  };

  /* Platform table = DESIGN.md §4 (renderer draws sprite at (x − w/2, top − topY)). */
  var PLATS = {
    pad: { w: 150, h: 40, topY: 12, halfW: 60, top: 482 },
    stone: { w: 130, h: 80, topY: 14, halfW: 52, top: 452 },
    bed: { w: 320, h: 120, topY: 22, halfW: 148, top: 418 },
    bucket: { w: 110, h: 120, topY: 10, halfW: 44, top: 404 },
    mush: { w: 130, h: 150, topY: 22, halfW: 56, top: 388 },
    pot: { w: 120, h: 156, topY: 12, halfW: 48, top: 372 },
    potTall: { w: 120, h: 210, topY: 12, halfW: 48, top: 320 }
  };
  var KIND_ORDER = ['pad', 'stone', 'bed', 'bucket', 'mush', 'pot', 'potTall'];
  var ZONES = ['gate', 'pond', 'patch', 'night'];
  var NOTE_SPRITES = ['eighth', 'beamed', 'quarter'];
  // darkness keys (dayT, darkness): gate/pond daylight, patch sunset, night ≈ 0.45
  var DARK = [[0, 0], [0.5, 0], [0.6, 0.05], [0.7, 0.16], [0.75, 0.42], [0.8, 0.45], [1, 0.45]];
  var DIR = { up: [0, -1], down: [0, 1], back: [-1, 0], fwd: [1, 0] };

  /* ------------------------------------------------------------------ helpers */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function approach(cur, target, rate, h) { return cur + (target - cur) * (1 - Math.exp(-rate * h)); }
  function smooth01(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function merge(base, over) {
    var o = {}, k;
    for (k in base) o[k] = base[k];
    if (over) for (k in over) o[k] = over[k];
    return o;
  }
  function darknessAt(dayT) {
    dayT = dayT - Math.floor(dayT);
    for (var i = 1; i < DARK.length; i++) {
      if (dayT <= DARK[i][0]) {
        var a = DARK[i - 1], b = DARK[i];
        return a[1] + (b[1] - a[1]) * smooth01((dayT - a[0]) / (b[0] - a[0]));
      }
    }
    return DARK[DARK.length - 1][1];
  }
  /** Wind effect of a direction at eased strength k × strength s: {gx, gmul, smul}. Shared by world, sims and generator. */
  function windFx(c, dir, k, s, out) {
    out = out || {};
    var d = DIR[dir], a = k * s;
    out.gx = d ? d[0] * c.gustAccel * a : 0;
    out.smul = d ? 1 + d[0] * c.gustScroll * a : 1;
    out.gmul = !d ? 1 : d[1] < 0 ? 1 - c.gustLift * a : d[1] > 0 ? 1 + c.gustPush * a : 1;
    return out;
  }
  function pickWeighted(rng, table) {
    var tot = 0, k;
    for (k in table) tot += table[k];
    var r = rng.next() * tot;
    for (k in table) { r -= table[k]; if (r < 0) return k; }
    for (k in table) return k;
  }

  /* ------------------------------------------------------------------ World */
  function World(opts) {
    opts = opts || {};
    this.opts = opts;
    this.difficulty = DIFFICULTY[opts.difficulty] ? opts.difficulty : 'normal';
    this.cfg = merge(merge(CONFIG, DIFFICULTY[this.difficulty]), opts.config);
    this.seed = opts.seed === undefined ? 1 : opts.seed;
    this._fx = {}; this._fc = {};
    this._reachCache = {};
    this.reset();
  }

  World.prototype.reset = function () {
    var c = this.cfg;
    this.rng = new PRS.RNG(this.seed);            // wind schedule
    this.genRng = this.rng.fork('garden');        // platforms + notes (independent of the wind draws)
    this.events = [];
    this.acc = 0; this.alpha = 0;
    this.phase = 'ready';
    this.t = 0;
    this.scroll = 0;
    this.scrollSpeed = 0;
    this.level = Math.max(0, (this.opts.level | 0));
    this.levelT = 0;
    this.levelLen = c.levelLen;
    this.baseSpeed = this._targetSpeed();
    this.hearts = c.hearts; this.maxHearts = c.maxHearts;
    this.score = 0; this.noteCount = 0; this.landed = 0; this.levelSplashes = 0; this.run = 0; this.melodyIdx = 0;
    this.plats = []; this.notes = [];
    this.nextId = 1;
    this.sinceHop = 1e9; this.coyoteT = 0; this.bufferT = 0; this.downT = 0; this.restT = 0;
    this.noSpawn = !!this.opts.noSpawn;   // test hook: only the start bed
    this.frog = {
      x: c.frogX, y: 0, vx: 0, vy: 0, prevX: c.frogX, prevY: 0, rot: 0, prevRot: 0, squash: 1, squashV: 0,
      onGround: true, plat: -1, airHops: 0, hurtT: 0, state: 'sit', landT: 1, aimed: false, rescue: false
    };
    this.wind = { phase: 'calm', dir: '', k: 0, gx: 0, gy: 0, warnT: 0, gustT: 0, nextT: 1e9, sock: 0, lean: 0,
      last: '', len: 0, str: 0, sx: 0, sy: 0, mul: 1, gmul: 1 };
    this.stats = { hops: 0, doubleHops: 0, notes: 0, splashes: 0, landings: 0, mushBounces: 0, cleanLevels: 0, bestRun: 0, gusts: 0 };
    // the start bed: Plink sits 14 px from its left edge, so the first hop (any time) lands on it again
    var bed = this._addPlat('bed', c.frogX + PLATS.bed.halfW - 14);
    bed.visited = true; bed.start = true; bed.lvl = this.level;
    this.frog.y = this.frog.prevY = bed.top; this.frog.plat = bed.id;
    this.runStartGen = true;
    if (!this.noSpawn) this._generate();
    this._levelChanged();
    this._derive();
  };

  Object.defineProperty(World.prototype, 'zone', { get: function () { return this.level % 4; } });
  Object.defineProperty(World.prototype, 'loop', { get: function () { return Math.floor(this.level / 4); } });
  Object.defineProperty(World.prototype, 'zoneName', { get: function () { return ZONES[this.level % 4]; } });

  World.prototype._emit = function (type, data) { var e = data || {}; e.type = type; this.events.push(e); return e; };
  World.prototype.drainEvents = function () { var e = this.events; this.events = []; return e; };

  World.prototype._speedFor = function (level) {
    var c = this.cfg;
    return c.scrollSpeed * (1 + c.zoneSpeedStep * (level % 4)) * (1 + c.loopSpeedStep * Math.min(Math.floor(level / 4), c.loopSpeedMaxLoops));
  };
  World.prototype._targetSpeed = function () { return this._speedFor(this.level); };
  World.prototype.platById = function (id) {
    for (var i = 0; i < this.plats.length; i++) if (this.plats[i].id === id) return this.plats[i];
    return null;
  };

  /* ----------------------------------------------------------------- input */
  /** Tap. Returns true when it did something (a hop, a double hop or a buffered hop). */
  World.prototype.hop = function () {
    var c = this.cfg, p = this.frog;
    if (this.phase === 'ready') {
      this.phase = 'playing';
      this.baseSpeed = this._targetSpeed();
      this._emit('start', {});
    }
    if (this.phase !== 'playing') return false;
    if (this.sinceHop < c.hopCooldown) return false;
    if (p.rescue) { this.bufferT = c.buffer; return false; }   // the rescue boing is automatic
    if (p.onGround || (this.coyoteT > 0 && p.airHops === 0)) {
      var P = p.onGround ? this.platById(p.plat) : null;
      if (P && P.kind === 'pad') P.sinkV += c.hopV * c.padKick * 0.5;   // pushing off dips the pad
      this._doHop(c.hopV, 1);
      return true;
    }
    if (this._landingSoon()) { this.bufferT = c.buffer; this.sinceHop = 0; return true; }
    if (p.airHops < 2) { this._doHop(c.hopV2, 2); return true; }
    this.bufferT = c.buffer;
    return true;
  };

  World.prototype._doHop = function (v, n) {
    var c = this.cfg, p = this.frog;
    p.vy = -v; p.onGround = false; p.plat = -1; p.airHops = n; p.aimed = false;
    this.coyoteT = 0; this.bufferT = 0; this.sinceHop = 0;
    p.squashV += c.squashHop;
    this.stats.hops++; if (n === 2) this.stats.doubleHops++;
    this._emit('hop', { x: p.x, y: p.y, n: n });
  };

  /** Falling and a platform top is under the feet within `buffer` s: a tap now is a buffered hop, not a double hop. */
  World.prototype._landingSoon = function () {
    var c = this.cfg, p = this.frog;
    if (p.vy <= 0) return false;
    var g = c.gravity * this.wind.gmul, reach = p.vy * c.buffer + 0.5 * g * c.buffer * c.buffer;
    for (var i = 0; i < this.plats.length; i++) {
      var P = this.plats[i], dy = P.top - p.y;
      if (dy >= 0 && dy <= reach && Math.abs(p.x - P.x) <= P.halfW + c.footSlack) return true;
    }
    return false;
  };

  /** Debug / URL ?level=N: jump to a chapter (keeps the run; ends a blowing gust). */
  World.prototype.gotoLevel = function (i) {
    this.level = Math.max(0, i | 0);
    this.levelT = 0; this.levelSplashes = 0; this.melodyIdx = 0;
    this._levelChanged();
    this._emit('levelUp', { level: this.level, zone: this.zone, clean: false, skip: true });
    this._derive();
  };

  World.prototype._levelChanged = function () {
    var c = this.cfg;
    this._clearWind();
    this.wind.nextT = c.firstGust + this.rng.range(0, c.firstGustJitter);
  };

  World.prototype._clearWind = function () {
    var wd = this.wind, was = wd.phase !== 'calm';
    wd.phase = 'calm'; wd.dir = ''; wd.k = 0; wd.gx = 0; wd.gy = 0; wd.warnT = 0; wd.gustT = 0;
    wd.sx = 0; wd.sy = 0; wd.mul = 1; wd.gmul = 1; wd.nextT = 1e9;
    if (was) this._emit('gustEnd', {});
  };

  /* --------------------------------------------------------------- update */
  World.prototype.update = function (dt) {
    var c = this.cfg;
    dt = clamp(+dt || 0, 0, c.maxFrame);
    this.acc += dt;
    var n = 0;
    while (this.acc >= c.step - 1e-9 && n < 64) { this._step(c.step); this.acc -= c.step; n++; }
    if (this.acc < 0) this.acc = 0;
    this.alpha = clamp(this.acc / c.step, 0, 0.999999);
  };

  World.prototype._step = function (h) {
    var p = this.frog, i, o;
    p.prevX = p.x; p.prevY = p.y; p.prevRot = p.rot;
    for (i = 0; i < this.plats.length; i++) { o = this.plats[i]; o.prevX = o.x; o.prevTop = o.top; }
    for (i = 0; i < this.notes.length; i++) { o = this.notes[i]; o.prevX = o.x; o.prevY = o.y; o.prevRot = o.rot; }

    if (this.phase === 'ready') this._stepReady(h);
    else if (this.phase === 'playing') this._stepPlaying(h);
    else if (this.phase === 'down') this._stepDown(h);
    else this._stepOver(h);
    this._derive();
  };

  World.prototype._stepReady = function (h) {
    this.scrollSpeed = 0;
    this._wind(h, true);
    this._movePlats(h, 0);
    this._moveNotes(h, 0);
    this._frogGround(h);
    this._springs(h);
    this.frog.state = this.frog.landT < this.cfg.crouchTime ? 'crouch' : 'sit';
  };

  World.prototype._stepPlaying = function (h) {
    var c = this.cfg, p = this.frog;
    this.t += h;
    this.sinceHop += h;
    this.levelT += h;
    if (this.levelT >= this.levelLen) this._levelUp();

    this._wind(h);
    this.baseSpeed = approach(this.baseSpeed, this._targetSpeed(), c.scrollEase, h);
    this.scrollSpeed = this.baseSpeed * this.wind.mul;
    var ds = this.scrollSpeed * h;
    this.scroll += ds;
    this._movePlats(h, ds);
    this._moveNotes(h, ds);
    if (!this.noSpawn) this._generate();

    if (p.hurtT > 0) p.hurtT = Math.max(0, p.hurtT - h);
    if (this.coyoteT > 0) this.coyoteT -= h;
    if (this.bufferT > 0) this.bufferT -= h;

    if (p.onGround) this._frogGround(h);
    else this._frogAir(h);

    this._springs(h);
    this._tilt(h);
    if (this.phase === 'playing') this._pickNotes();
    this._state();
    this._despawn();
  };

  World.prototype._stepDown = function (h) {
    var c = this.cfg, p = this.frog;
    this.t += h; this.downT += h;
    this.scrollSpeed = approach(this.scrollSpeed, 0, c.downScrollDecel, h);
    if (this.scrollSpeed < 0.5) this.scrollSpeed = 0;
    this.baseSpeed = this.scrollSpeed;
    var ds = this.scrollSpeed * h;
    this.scroll += ds;
    this._wind(h);
    this._movePlats(h, ds);
    this._moveNotes(h, ds);
    if (p.hurtT > 0) p.hurtT = Math.max(0, p.hurtT - h);
    var nap = this.platById(this.napId);
    if (p.onGround) {
      this._frogGround(h, true);
      this.restT += h;
    } else {
      if (nap) p.x = approach(p.x, nap.x, 4, h);   // he paddles over to the nap pad
      this._frogAir(h);
    }
    if (this.restT >= c.downRest || this.downT >= c.downMax) {
      this.phase = 'over';
      this._emit('gameOver', { score: this.score });
    }
    this._springs(h);
    this._tilt(h);
    p.state = p.onGround || this.phase === 'over' ? 'sleep' : 'splash';
    this._despawn();
  };

  World.prototype._stepOver = function (h) {
    this.scrollSpeed = this.baseSpeed = 0;
    this._movePlats(h, 0);
    this._moveNotes(h, 0);
    if (this.frog.onGround) this._frogGround(h, true);
    this._springs(h);
    this._tilt(h);
    this.frog.state = 'sleep';
  };

  /* ------------------------------------------------------------ frog motion */
  World.prototype._frogGround = function (h, stay) {
    var c = this.cfg, p = this.frog, P = this.platById(p.plat);
    if (!P) { this._walkOff(); return; }
    p.vx = 0; p.vy = 0;
    p.landT += h;
    if (!stay) p.x += clamp((c.frogX - p.x) * c.groundReturn, -c.groundReturnMax, c.groundReturnMax) * h;
    else p.x = approach(p.x, P.x, 3, h);
    p.y = P.top;
    if (Math.abs(p.x - P.x) > P.halfW + c.footSlack) this._walkOff();
  };

  World.prototype._walkOff = function () {
    var p = this.frog;
    p.onGround = false; p.plat = -1; p.airHops = 0; p.vy = 0; p.vx = 0;
    this.coyoteT = this.cfg.coyote;
  };

  World.prototype._frogAir = function (h) {
    var c = this.cfg, p = this.frog, wd = this.wind;
    p.vy = Math.min(p.vy + c.gravity * wd.gmul * h, c.maxFall);
    p.y += p.vy * h;
    if (!p.rescue || this.phase === 'playing') p.vx += wd.gx * h;
    p.x += p.vx * h;
    this._clampX(p);
    // one-way landing: the feet cross a top while falling (works at any fall speed: no tunnelling)
    if (p.vy >= 0) {
      for (var i = 0; i < this.plats.length; i++) {
        var P = this.plats[i];
        if (this.phase === 'down' && P.id !== this.napId) continue;   // the nap flight only ends on the nap pad
        if (p.prevY <= P.prevTop + 0.5 && p.y >= P.top &&
            (Math.abs(p.x - P.x) <= P.halfW + c.footSlack || Math.abs(p.prevX - P.prevX) <= P.halfW + c.footSlack)) {
          this._land(P);
          return;
        }
      }
    }
    if (p.y >= c.waterY) this._splash();
  };

  World.prototype._clampX = function (p) {
    var c = this.cfg, room = p.aimed ? c.aimRoom : c.windDriftMax, hi = c.frogX + room, lo = c.frogX - room;
    // never snaps: outside the band it only stops moving further out
    if (p.x > hi && p.x > p.prevX) { p.x = Math.max(hi, p.prevX); if (p.vx > 0) p.vx = 0; }
    else if (p.x < lo && p.x < p.prevX) { p.x = Math.min(lo, p.prevX); if (p.vx < 0) p.vx = 0; }
  };

  World.prototype._land = function (P) {
    var c = this.cfg, p = this.frog;
    var impact = p.vy;
    p.y = P.top; p.vy = 0; p.vx = 0;
    p.onGround = true; p.plat = P.id; p.airHops = 0; p.landT = 0; p.aimed = false; p.rescue = false;
    p.squashV -= c.squashLand * clamp(impact / c.maxFall, 0.3, 1);
    if (P.kind === 'pad') P.sinkV += impact * c.padKick;
    var pts = 0;
    if (!P.visited) { P.visited = true; pts = c.landPoints; this.score += pts; this.landed++; }
    this.stats.landings++;
    this._emit('land', { x: p.x, y: P.top, kind: P.kind, score: pts, id: P.id });
    if (this.phase !== 'playing') return;
    if (P.kind === 'mush') {
      P.sqV += c.mushKick;
      p.vy = -c.mushV; p.onGround = false; p.plat = -1; p.airHops = 1; this.bufferT = 0;
      p.squashV += c.squashHop * 1.5;
      this.stats.mushBounces++;
      this._emit('bounce', { x: p.x, y: P.top, id: P.id });
      this._aim(P.id);
    } else if (this.bufferT > 0) {
      this._doHop(c.hopV, 1);
    }
  };

  World.prototype._splash = function () {
    var c = this.cfg, p = this.frog;
    var cost = p.hurtT <= 0 && this.phase === 'playing';
    p.y = c.waterY;
    this.stats.splashes++;
    this._emit('splash', { x: p.x, y: c.waterY, cost: cost });
    if (cost) {
      this.hearts = Math.max(0, this.hearts - 1);
      this.levelSplashes++;
      this.run = 0;
      p.hurtT = c.hurtTime;
      if (this.hearts === 1 && this.maxHearts > 1) this._emit('lowHeart', {});
      if (this.hearts === 0) { this._goDown(); return; }
    }
    p.vy = -c.rescueV; p.vx = 0; p.airHops = 2; p.rescue = true; p.onGround = false; p.plat = -1;
    this.bufferT = 0;
    p.squashV += c.squashHop;
    if (this.phase === 'playing') this._aim(-1);
  };

  World.prototype._goDown = function () {
    var c = this.cfg, p = this.frog;
    this.phase = 'down';
    this.downT = 0; this.restT = 0;
    this._clearWind();
    p.vy = -c.rescueV * 0.75; p.vx = 0; p.rescue = true; p.aimed = true; p.airHops = 2;
    // a lily pad drifts in on free water next to him (never inside a bed or a pot): he boings onto it and naps
    var nx = p.x, bestCost = 1e9;
    for (var dx = 0; dx <= 160; dx += 10) {
      for (var sg = 1; sg >= -1; sg -= 2) {
        var x = p.x + dx * sg, cost = dx * 0.01 + (sg < 0 ? dx * 0.2 : 0);   // prefer near and ahead (the garden still drifts left), strongly prefer free water
        for (var i = 0; i < this.plats.length; i++) { var o = this.plats[i].halfW + 72 - Math.abs(this.plats[i].x - x); if (o > 0) cost += o; }
        if (cost < bestCost) { bestCost = cost; nx = x; }
      }
    }
    var nap;
    if (bestCost < 20) { nap = this._addPlat('pad', nx); nap.nap = true; }
    else {   // no free water nearby: he naps on the nearest platform instead (never a pad inside a bed)
      nap = null;
      var dist = function (q) { var d = q.x - p.x; return d < 0 ? -3 * d : d; };   // behind him counts triple: it drifts away
      for (var k = 0; k < this.plats.length; k++) { var q = this.plats[k]; if (!nap || dist(q) < dist(nap)) nap = q; }
    }
    nap.visited = true;
    this.napId = nap.id;
    this._emit('down', {});
  };

  /** Aim the current (bounce / rescue) flight at the nearest platform ahead it can reach, with a small vx. */
  World.prototype._aim = function (excludeId) {
    var c = this.cfg, p = this.frog, i, P;
    var cands = [];
    for (i = 0; i < this.plats.length; i++) {
      P = this.plats[i];
      if (P.id === excludeId || P.nap) continue;
      if (P.x + P.halfW - c.aimMargin < p.x - 40) continue;   // already behind him
      cands.push(P);
    }
    cands.sort(function (a, b) { return a.x - b.x; });
    var best = null, bestCost = 1e9, s = this._simState || (this._simState = {});
    for (i = 0; i < cands.length && i < 5; i++) {
      P = cands[i];
      var vx = 0, ok = false, r = null;
      for (var it = 0; it < 3; it++) {
        s.x = p.x; s.y = p.y; s.vx = vx; s.vy = p.vy; s.aimed = true;
        r = this.simulate(s, { stopTop: P.top, maxT: 3, track: P });
        if (!r || !r.cross) break;
        // aim for the FRONT half: landing early leaves the most time for the next hop (and a tailwind)
        var lim = P.halfW - c.aimMargin, want = clamp(r.rel, -lim, -lim * c.aimFront);
        if (Math.abs(r.rel - want) < 1.5) { ok = true; break; }
        vx += (want - r.rel) / Math.max(0.2, r.t);
      }
      if (!r || !r.cross) continue;
      // cheapest correction wins; skipping a nearer platform costs a little; a miss costs a lot
      var cost = Math.abs(vx) + (ok && Math.abs(vx) <= c.aimVxMax ? 0 : 1000) + i * c.aimSkip;
      if (cost < bestCost) { bestCost = cost; best = { vx: clamp(vx, -c.aimVxMax, c.aimVxMax) }; }
    }
    p.aimed = true;
    p.vx = best ? clamp(best.vx, -c.aimVxMax, c.aimVxMax) : 0;
  };

  World.prototype._springs = function (h) {
    var c = this.cfg, p = this.frog;
    var w = TAU * c.squashHz;
    p.squashV += (-w * w * (p.squash - 1) - 2 * c.squashDamp * w * p.squashV) * h;
    p.squash = clamp(p.squash + p.squashV * h, 0.6, 1.3);
  };

  World.prototype._tilt = function (h) {
    var c = this.cfg, p = this.frog;
    var target = p.onGround ? 0 : clamp(p.vy / c.tiltVyFull, -1, 1) * c.tiltMax;
    if (p.rescue && !p.onGround) target += Math.sin(this.t * 14) * 0.15;   // dizzy wobble in the boing
    p.rot = clamp(approach(p.rot, target, c.tiltRate, h), -c.tiltMax - 0.2, c.tiltMax + 0.2);
  };

  World.prototype._state = function () {
    var c = this.cfg, p = this.frog;
    if (p.onGround) p.state = p.landT < c.crouchTime ? 'crouch' : 'sit';
    else if (p.rescue) p.state = 'splash';
    else p.state = p.vy < 0 ? 'jump' : 'fall';
  };

  /* ---------------------------------------------------------------- wind
   * calm → warn (gustWarn s) → gust (len s, k eased in/out) → calm. wind.nextT = s until the next PUSH.
   * gx > 0 pushes Plink RIGHT (tailwind 'fwd'); gy = px/s² added to gravity (negative = lift, 'up'). */
  World.DIR = DIR;
  World.prototype._gustRow = function () { var g = this.cfg.gustZone; return g[this.zone % g.length]; };
  World.prototype._gustK = function (g, len) {
    var e = this.cfg.gustEase;
    return g <= 0 || g >= len ? 0 : Math.min(smooth01(g / e), smooth01((len - g) / e));
  };

  World.prototype._wind = function (h, idle) {
    var c = this.cfg, wd = this.wind, row = this._gustRow();
    if (!idle) {
      if (wd.phase === 'calm') {
        wd.nextT -= h;
        if (wd.nextT <= c.gustWarn) {
          if (this.phase === 'playing' && this.levelT + Math.max(0, wd.nextT) + row.len + c.gustEndPad < this.levelLen) {
            var dirs = [], i;
            for (i = 0; i < row.dirs.length; i++) if (row.dirs[i] !== wd.last) dirs.push(row.dirs[i]);
            wd.phase = 'warn';
            wd.dir = wd.last = this.rng.pick(dirs.length ? dirs : row.dirs);
            wd.warnT = Math.max(0, wd.nextT);
            wd.len = row.len;
            wd.str = row.str * c.gustStrength;
            this._emit('gustWarn', { dir: wd.dir, in: wd.warnT, len: wd.len });
          } else wd.nextT = 1e9;   // would blow past the chapter end: none until the next chapter
        }
      } else if (wd.phase === 'warn') {
        wd.warnT -= h;
        if (wd.warnT <= 1e-9) {
          wd.warnT = 0; wd.phase = 'gust'; wd.gustT = 0;
          wd.sx = DIR[wd.dir][0]; wd.sy = DIR[wd.dir][1];
          this.stats.gusts++;
          this._emit('gust', { dir: wd.dir, len: wd.len });
        }
      } else {
        wd.gustT += h;
        if (wd.gustT >= wd.len) {
          wd.phase = 'calm'; wd.dir = ''; wd.k = 0; wd.sx = 0; wd.sy = 0;
          wd.nextT = this.rng.range(row.every[0], row.every[1]) * c.gustRate - wd.len;
          this._emit('gustEnd', {});
        }
      }
    }
    wd.k = wd.phase === 'gust' ? this._gustK(wd.gustT, wd.len) : 0;
    var fx = windFx(c, wd.phase === 'gust' ? wd.dir : '', wd.k, wd.str, this._fx);
    wd.gx = fx.gx; wd.mul = fx.smul; wd.gmul = fx.gmul;
    wd.gy = c.gravity * (fx.gmul - 1);
    // windsock + lean: turn toward the coming gust during the warning, fill out with k
    var st = 0;
    if (wd.phase === 'calm') st = c.sockIdle * Math.sin(this.t * 0.7 + 0.4) + c.sockIdle * 0.5;
    else {
      var d = DIR[wd.dir], fill = wd.phase === 'warn' ? 0.45 : Math.max(0.45, wd.k);
      st = d[0] !== 0 ? d[0] * fill : (d[1] < 0 ? 0.25 : -0.25) * fill;
    }
    wd.sock = clamp(approach(wd.sock, st, c.sockRate, h), -1, 1);
    var lt = wd.phase === 'gust' ? wd.sx * wd.k : 0;
    wd.lean = clamp(approach(wd.lean, lt, c.sockRate * 1.5, h), -1, 1);
  };

  /** Forecast of the CURRENT warning/gust τ s from now: { k, dir, gx, gmul, smul } (a new gust always
   * comes with ≥ gustWarn s of warning, so within a shorter horizon this is exact). */
  World.prototype.windAt = function (tau, out) {
    var wd = this.wind, k = 0;
    out = out || {};
    if (wd.phase !== 'calm') {
      var g = wd.phase === 'gust' ? wd.gustT + tau : tau - wd.warnT;
      k = this._gustK(g, wd.len);
    }
    windFx(this.cfg, k > 0 ? wd.dir : '', k, wd.str, out);
    out.k = k; out.dir = k > 0 ? wd.dir : '';
    return out;
  };

  /** Flight prediction with the world's own integrator. state {x, y, vx, vy, aimed}.
   * opts: { maxT, stopTop: y (stop when the feet cross it falling) + track: platform (→ rel = feet x − its x),
   *         plats: true (land on the current platforms, excluding opts.exclude), notes: true (count notes touched),
   *         wind: undefined = forecast | '' calm | {dir, k, str} constant, speed: base scroll (default this.baseSpeed),
   *         onStep: fn(x, y, dist, tau) called every step (tests) }
   * returns { t, x, y, dist, cross, rel, plat, relPlat, splash, notes } or null when maxT elapsed. */
  World.prototype.simulate = function (s, opts) {
    var c = this.cfg, h = c.step, maxT = opts.maxT || 2, i, P;
    var x = s.x, y = s.y, vx = s.vx, vy = s.vy, aimed = !!s.aimed, px, py;
    var base = opts.speed !== undefined ? opts.speed : this.baseSpeed, target = opts.speed !== undefined ? opts.speed : this._targetSpeed();
    var dist = 0, tau = 0, fx = this._fc, room = aimed ? c.aimRoom : c.windDriftMax;
    var wConst = opts.wind !== undefined ? (typeof opts.wind === 'string' ? windFx(c, opts.wind, opts.wind ? 1 : 0, this.wind.str || 1, {}) : windFx(c, opts.wind.dir, opts.wind.k === undefined ? 1 : opts.wind.k, opts.wind.str, {})) : null;
    var nNotes = 0, seen = opts.notes ? {} : null;
    var R = c.frogR + c.noteR + c.noteForgive;
    while (tau < maxT) {
      tau += h;
      var f = wConst || this.windAt(tau, fx);
      base = approach(base, target, c.scrollEase, h);
      dist += base * f.smul * h;
      px = x; py = y;
      vy = Math.min(vy + c.gravity * f.gmul * h, c.maxFall);
      y += vy * h;
      vx += f.gx * h;
      x += vx * h;
      var hi = c.frogX + room, lo = c.frogX - room;
      if (x > hi && x > px) { x = Math.max(hi, px); if (vx > 0) vx = 0; }
      else if (x < lo && x < px) { x = Math.min(lo, px); if (vx < 0) vx = 0; }
      if (opts.onStep) opts.onStep(x, y, dist, tau);
      if (seen) {
        for (i = 0; i < this.notes.length; i++) {
          var nt = this.notes[i];
          if (seen[nt.id]) continue;
          var dx = nt.x - dist - x, dy = nt.y - (y - c.bodyY);
          if (dx * dx + dy * dy <= R * R) { seen[nt.id] = 1; nNotes++; }
        }
      }
      if (vy >= 0) {
        if (opts.stopTop !== undefined && py <= opts.stopTop && y >= opts.stopTop) {
          return { t: tau, x: x, y: y, dist: dist, cross: true, rel: opts.track ? x - (opts.track.x - dist) : 0, notes: nNotes };
        }
        if (opts.plats) {
          for (i = 0; i < this.plats.length; i++) {
            P = this.plats[i];
            if (P.id === opts.exclude) continue;
            if (py <= P.top + 0.5 && y >= P.top && Math.abs(x - (P.x - dist)) <= P.halfW + c.footSlack) {
              return { t: tau, x: x, y: y, dist: dist, plat: P, relPlat: x - (P.x - dist), notes: nNotes };
            }
          }
        }
        if (y >= c.waterY) return { t: tau, x: x, y: y, dist: dist, splash: true, notes: nNotes };
      }
    }
    return null;
  };

  /* ------------------------------------------------------------ platforms / notes */
  World.prototype._addPlat = function (kind, x) {
    var g = PLATS[kind];
    var P = { id: this.nextId++, kind: kind, x: x, top: g.top, baseTop: g.top, halfW: g.halfW, prevX: x, prevTop: g.top,
      sink: 0, sinkV: 0, squash: 0, sq: 0, sqV: 0, visited: false, ph: this.genRng ? this.genRng.range(0, TAU) : 0 };
    this.plats.push(P);
    return P;
  };

  World.prototype._movePlats = function (h, ds) {
    var c = this.cfg, p = this.frog, i, P;
    for (i = 0; i < this.plats.length; i++) {
      P = this.plats[i];
      P.x -= ds;
      if (P.kind === 'pad') {
        var w = TAU * c.padHz, rest = p.onGround && p.plat === P.id ? c.padRest : 0;
        P.sinkV += (-w * w * (P.sink - rest) - 2 * c.padDamp * w * P.sinkV) * h;
        P.sink += P.sinkV * h;
        if (P.sink > c.padSinkMax) { P.sink = c.padSinkMax; if (P.sinkV > 0) P.sinkV = 0; }
        if (P.sink < -c.padSinkMax) { P.sink = -c.padSinkMax; if (P.sinkV < 0) P.sinkV = 0; }
        P.ph += TAU * c.padIdleHz * h;
        P.top = P.baseTop + P.sink + Math.sin(P.ph) * c.padIdleAmp;
      } else if (P.kind === 'mush') {
        var m = TAU * c.mushHz;
        P.sqV += (-m * m * P.sq - 2 * c.mushDamp * m * P.sqV) * h;
        P.sq += P.sqV * h;
        P.squash = clamp(P.sq, 0, 1);
      }
    }
  };

  World.prototype._moveNotes = function (h, ds) {
    var c = this.cfg, wd = this.wind;
    for (var i = 0; i < this.notes.length; i++) {
      var n = this.notes[i];
      n.x -= ds;
      n.ph += TAU * c.noteBobHz * h;
      n.y = n.baseY + Math.sin(n.ph) * c.noteBobAmp;
      n.rot = Math.sin(n.ph * 0.8 + 1) * c.noteSway + wd.lean * c.noteLean;
    }
  };

  World.prototype._despawn = function () {
    var c = this.cfg, i, P;
    for (i = this.plats.length - 1; i >= 0; i--) {
      P = this.plats[i];
      if (P.x + P.halfW + 40 < c.despawnX && !(this.frog.onGround && this.frog.plat === P.id)) this.plats.splice(i, 1);
    }
    for (i = this.notes.length - 1; i >= 0; i--) if (this.notes[i].x + 30 < c.despawnX) this.notes.splice(i, 1);
  };

  World.prototype._pickNotes = function () {
    var c = this.cfg, p = this.frog, R = c.frogR + c.noteR + c.noteForgive, by = p.y - c.bodyY;
    for (var i = this.notes.length - 1; i >= 0; i--) {
      var n = this.notes[i], dx = n.x - p.x, dy = n.y - by;
      if (dx * dx + dy * dy > R * R) continue;
      this.notes.splice(i, 1);
      this.noteCount++; this.stats.notes++;
      this.score += c.notePoints;
      this.run++; if (this.run > this.stats.bestRun) this.stats.bestRun = this.run;
      var pitch = this.melodyIdx;
      this.melodyIdx = (this.melodyIdx + 1) % c.melodyLen;
      this._emit('note', { x: n.x, y: n.y, sprite: n.sprite, score: c.notePoints, total: this.score, pitch: pitch });
      if (this.noteCount % c.notesPerHeart === 0 && this.hearts < this.maxHearts) {
        this.hearts++;
        this._emit('heart', { n: this.hearts });
      }
    }
  };

  World.prototype._levelUp = function () {
    var c = this.cfg;
    var clean = this.levelSplashes === 0;
    var bonus = clean ? c.cleanBonus : 0;
    if (clean) { this.score += bonus; this.stats.cleanLevels++; }
    this.level++;
    this.levelT = Math.max(0, this.levelT - this.levelLen);   // keep the exact chapter cadence
    this.levelSplashes = 0;
    this.melodyIdx = 0;
    this._levelChanged();
    this._emit('levelUp', { level: this.level, zone: this.zone, clean: clean, bonus: bonus, score: this.score });
  };

  /* ----------------------------------------------------------- derived */
  World.prototype._derive = function () {
    var c = this.cfg, p = this.frog;
    this.dayT = (this.zone + clamp(this.levelT / this.levelLen, 0, 0.999999)) / 4;
    this.darkness = darknessAt(this.dayT);
    var L = this.lamp || (this.lamp = { x: 0, y: 0, r: 0 });
    var co = Math.cos(p.rot), si = Math.sin(p.rot);
    L.x = p.x + c.lampDX * co + c.lampDY * si;
    L.y = p.y + c.lampDX * si - c.lampDY * co;
    L.r = c.lampRadius;
  };

  /* --------------------------------------------------------- generation
   * Each new platform B follows the last one A. For every scenario s (scroll speed × wind that can blow:
   * calm and each of the chapter's directions at full strength) the single-hop relative reach D_s from
   * A.top to B.top is computed with the world's own integrator (_reach). Hopping from a point p on A lands
   * at p + D_s, so the hop moments that land on B form an interval of hop points
   *   [max(A_L, B_L + m − D_s), min(A_R, B_R − m − D_s)]   whose length must be ≥ win_s · speed_s.
   * That gives, per scenario, a linear range for the puddle G = B_L − A_R:
   *   D_s + m + win − 2hA − 2hB ≤ G ≤ D_s − m − win
   * The generator intersects them over all scenarios and draws G inside; if empty it tries another kind.
   * After a mushroom the bounce is aimed (±aimVxMax·aimUse·t of correction) from any landing point on the cap. */
  World.prototype._reach = function (v, g, dy, gx) {
    // single hop from top y0 to a top dy higher (dy > 0 = up): airtime t, sideways drift; null if not reachable
    var key = v + '|' + g + '|' + dy + '|' + gx, hit = this._reachCache[key];
    if (hit !== undefined) return hit;
    var c = this.cfg, h = c.step, y = 0, vy = -v, t = 0, x = 0, vx = 0, py, res = null;
    if (v * v / (2 * g) < dy + c.riseMargin) { this._reachCache[key] = null; return null; }
    while (t < 4) {
      t += h; py = y;
      vy = Math.min(vy + g * h, c.maxFall); y += vy * h;
      vx += gx * h; x += vx * h;
      if (vy >= 0 && py <= -dy && y >= -dy) { res = { t: t, drift: x }; break; }
    }
    this._reachCache[key] = res;
    return res;
  };

  /** Estimated chapter (level index) when screen x reaches FROG_X, from now. */
  World.prototype._levelAt = function (x) {
    var sp = Math.max(1, this.phase === 'ready' ? this._targetSpeed() : this.baseSpeed);
    var tau = (x - this.cfg.frogX) / sp, lv = this.level, lt = this.levelT + tau;
    while (lt >= this.levelLen) { lt -= this.levelLen; lv++; }
    return { level: lv, lt: lt, runT: this.t + tau };
  };

  /** Scenarios a hop from A to B can meet: [{speed, gx, gmul, smul, win}]. */
  World.prototype._scenarios = function (la, lb, calmOnly, win) {
    var c = this.cfg, out = [], speeds = [this._speedFor(la.level)], dirs = {}, i, k, d;
    if (lb.level !== la.level) speeds.push(this._speedFor(lb.level));
    if (!calmOnly) {
      var rows = [la.level, lb.level], str = 0;
      for (i = 0; i < rows.length; i++) {
        var row = c.gustZone[rows[i] % 4];
        for (k = 0; k < row.dirs.length; k++) dirs[row.dirs[k]] = 1;
        str = Math.max(str, row.str * c.gustStrength);
      }
    }
    for (i = 0; i < speeds.length; i++) {
      out.push({ speed: speeds[i], dir: '', fx: windFx(c, '', 0, 0, {}), win: win.calm });
      for (d in dirs) out.push({ speed: speeds[i], dir: d, fx: windFx(c, d, 1, str, {}), win: win.gust });
    }
    return out;
  };

  /** Puddle range [lo, hi] for B after A over all scenarios (null if impossible). */
  World.prototype._gapRange = function (A, kindB, scen, bounce) {
    var c = this.cfg, gB = PLATS[kindB], dy = A.baseTop - gB.top, lo = -1e9, hi = 1e9, eMax = -1e9, dMax = -1e9;
    var v = bounce ? c.mushV : c.hopV, m = bounce ? c.aimMargin : c.landMargin;
    // chain: the earliest landing on A (offset from A's right edge) must still leave a window to B
    var eA = A.early === undefined ? -2 * A.halfW + c.landMargin : A.early;
    for (var i = 0; i < scen.length; i++) {
      var s = scen[i], r = this._reach(v, c.gravity * s.fx.gmul, dy, s.fx.gx);
      if (!r) return null;
      var sp = s.speed * s.fx.smul, D = sp * r.t + r.drift;
      if (bounce) {
        var cc = c.aimVxMax * c.aimUse * r.t;
        hi = Math.min(hi, D + cc - 2 * A.halfW - m);
        lo = Math.max(lo, D - cc - 2 * gB.halfW + m);
        // earliest landing (from B's right edge, as a function of G): the aim pulls it to the front half
        eMax = Math.max(eMax, -2 * gB.halfW + m + (gB.halfW - m) * (1 - c.aimFront));
      } else {
        var win = Math.min(s.win * sp, 2 * A.halfW * 0.9);   // on a small platform the window is (most of) the platform
        if (2 * gB.halfW - 2 * m < win) return null;
        hi = Math.min(hi, D - m - win);
        lo = Math.max(lo, D + m + win - 2 * A.halfW - 2 * gB.halfW);
        // Easy: the latest hop (at the edge + edgeSafe s of coyote) must not overshoot B
        if (c.edgeSafe > 0) lo = Math.max(lo, D + m + c.edgeSafe * sp - 2 * gB.halfW);
        // B's right edge − m − D ≥ (earliest landing on A) + win, with A's right edge = 0, B's = G + 2hB
        lo = Math.max(lo, eA + win + m + D - 2 * gB.halfW);
        dMax = Math.max(dMax, D);
      }
    }
    lo = Math.max(lo, c.gapMin); hi = Math.min(hi, c.gapMax);
    // earliest landing on B relative to its right edge: max(B_L + m, A_L + D) − B_R (largest D = worst)
    if (!bounce) eMax = { g: dMax + eA, m: -2 * gB.halfW + m };
    return lo <= hi ? { lo: lo, hi: hi, e: eMax } : null;
  };

  /** Earliest landing on B relative to its right edge, once G is known. */
  World.prototype._earliest = function (e, G, hB) {
    if (typeof e === 'number') return e;
    return Math.max(e.m, e.g - G - 2 * hB);
  };

  World.prototype._generate = function () {
    var c = this.cfg, guard = 0;
    while (guard++ < 20) {
      var A = this.plats[this.plats.length - 1];
      for (var i = 0; i < this.plats.length; i++) if (!this.plats[i].nap && this.plats[i].x > A.x) A = this.plats[i];
      if (A.x + A.halfW > c.spawnX) return;
      this._genNext(A);
    }
  };

  World.prototype._genNext = function (A) {
    var c = this.cfg, r = this.genRng;
    var la = this._levelAt(A.x + A.halfW), est = this._levelAt(A.x + A.halfW + 120);
    if (A.lvl !== undefined) la = { level: A.lvl, runT: la.runT };   // the chapter A was made for
    if (est.level < la.level) est = { level: la.level, runT: est.runT };
    var easy = est.runT < c.easyStart;
    var first = est.level > la.level;                 // first platform of a new chapter (arrives after the banner)
    var zoneB = est.level % 4;
    var bounce = A.kind === 'mush';
    var calm = easy || first;
    var win = calm ? { calm: c.winEasy, gust: c.winEasy } : { calm: c.winCalm, gust: c.winGust };
    var scen = this._scenarios(la, est, calm, win);
    var table = easy ? c.easyKinds : c.kinds[zoneB], kind, range = null, tries = [];
    if (first) tries.push('bed');
    else {
      kind = pickWeighted(r, table);
      if (bounce && kind === 'mush') kind = pickWeighted(r, table);
      tries.push(kind, pickWeighted(r, table), pickWeighted(r, table));
      for (var k in table) tries.push(k);
    }
    tries.push('bed', 'stone', 'pad', 'bucket');
    for (var i = 0; i < tries.length; i++) {
      if (bounce && tries[i] === 'mush') continue;
      range = this._gapRange(A, tries[i], scen, bounce);
      if (range) { kind = tries[i]; break; }
    }
    var G;
    if (!range) { kind = 'bed'; G = c.gapMin; this.genFallbacks = (this.genFallbacks || 0) + 1; }
    else G = r.range(range.lo, range.hi);
    var g = PLATS[kind];
    var B = this._addPlat(kind, A.x + A.halfW + G + g.halfW);
    B.lvl = est.level; B.first = first; B.gap = G; B.calm = calm; B.from = A.id;
    B.early = range ? this._earliest(range.e, G, g.halfW) : undefined;
    this._genNotes(A, B, scen[0], bounce);
  };

  /** Notes along the calm single-hop arc from the middle of the landing window (or high on a mushroom bounce). */
  World.prototype._genNotes = function (A, B, calm, bounce) {
    var c = this.cfg, r = this.genRng, i;
    var sp = calm.speed, gB = B.halfW;
    if (bounce) {
      var rb = this._reach(c.mushV, c.gravity, A.baseTop - B.baseTop, 0);
      if (!rb) return;
      var ta = c.mushV / c.gravity, apex = c.mushV * c.mushV / (2 * c.gravity);
      for (i = 0; i < c.noteBounce; i++) {
        var tt = ta + (i - (c.noteBounce - 1) / 2) * 0.16;
        var yy = A.baseTop - (c.mushV * tt - 0.5 * c.gravity * tt * tt) - c.bodyY;
        this._addNote(A.x + sp * tt, yy, { kind: 'bounce', from: A.id, apex: apex });
      }
      return;
    }
    if (r.next() < c.noteArcChance) {
      var rh = this._reach(c.hopV, c.gravity, A.baseTop - B.baseTop, 0);
      if (rh) {
        var D = sp * rh.t;
        var pLo = Math.max(A.x - A.halfW, B.x - gB + c.landMargin - D), pHi = Math.min(A.x + A.halfW, B.x + gB - c.landMargin - D);
        if (pHi > pLo) {
          var p0 = (pLo + pHi) / 2, n = r.int(1, c.noteArcMax), t0 = c.hopV / c.gravity;
          for (i = 0; i < n; i++) {
            var t = clamp(t0 + (i - (n - 1) / 2) * 0.14, 0.12, rh.t - 0.05);
            var y = A.baseTop - (c.hopV * t - 0.5 * c.gravity * t * t) - c.bodyY;
            this._addNote(p0 + sp * t, y, { kind: 'arc', from: A.id, off: p0 - A.x, t: t });
          }
        }
      }
    }
    if ((B.kind === 'bed' || B.kind === 'bucket' || B.kind === 'pot') && r.next() < c.noteAboveChance) {
      this._addNote(B.x + r.range(-0.3, 0.3) * B.halfW, B.baseTop - c.bodyY - 8, { kind: 'above', on: B.id });
    }
  };

  World.prototype._addNote = function (x, y, src) {
    var ph = this.genRng.range(0, TAU);
    var n = { id: this.nextId++, x: x, y: y, baseY: y, prevX: x, prevY: y, rot: 0, prevRot: 0, ph: ph,
      sprite: NOTE_SPRITES[this.genRng.int(0, 2)], src: src };
    this.notes.push(n);
    return n;
  };

  /** Test/debug hook: add a platform of `kind` at screen x. */
  World.prototype.spawn = function (kind, x) { return this._addPlat(kind, x); };
  World.prototype.addNote = function (x, y) { return this._addNote(x, y, { kind: 'debug' }); };

  /* ------------------------------------------------------------- debug */
  World.prototype.hitShapes = function () {
    var c = this.cfg, out = [], i, p = this.frog;
    out.push({ kind: 'circle', x: p.x, y: p.y - c.bodyY, r: c.frogR, tag: 'frog' });
    out.push({ kind: 'rect', x: p.x - 2, y: p.y - 2, w: 4, h: 4, tag: 'feet' });
    for (i = 0; i < this.plats.length; i++) {
      var P = this.plats[i];
      out.push({ kind: 'rect', x: P.x - P.halfW, y: P.top, w: P.halfW * 2, h: 4, tag: 'plat', id: P.id, plat: P.kind });
    }
    for (i = 0; i < this.notes.length; i++) out.push({ kind: 'circle', x: this.notes[i].x, y: this.notes[i].y, r: c.noteR, tag: 'note', id: this.notes[i].id });
    out.push({ kind: 'rect', x: -200, y: c.waterY, w: 1360, h: 2, tag: 'water' });
    return out;
  };

  World.prototype.getState = function () {
    return JSON.parse(JSON.stringify({
      phase: this.phase, difficulty: this.difficulty, seed: this.seed, alpha: this.alpha,
      t: this.t, scroll: this.scroll, scrollSpeed: this.scrollSpeed, baseSpeed: this.baseSpeed,
      level: this.level, zone: this.zone, loop: this.loop, zoneName: this.zoneName, levelT: this.levelT, levelLen: this.levelLen,
      dayT: this.dayT, darkness: this.darkness, lamp: this.lamp,
      frog: this.frog, hearts: this.hearts, maxHearts: this.maxHearts,
      score: this.score, noteCount: this.noteCount, landed: this.landed, levelSplashes: this.levelSplashes, run: this.run,
      melodyIdx: this.melodyIdx, wind: this.wind, plats: this.plats, notes: this.notes, stats: this.stats
    }));
  };

  World.CONFIG = CONFIG;
  World.DIFFICULTY = DIFFICULTY;
  World.PLATS = PLATS;
  World.ZONES = ZONES;
  World.KINDS = KIND_ORDER;
  World.windFx = windFx;
  World.darknessAt = darknessAt;
  PRS.CONFIG = CONFIG;
  PRS.DIFFICULTY = DIFFICULTY;
  PRS.PLATS = PLATS;
  PRS.World = World;
})(window.PRS = window.PRS || {});
