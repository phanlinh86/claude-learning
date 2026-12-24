/* Ember's Aurora Hop — EAH.CONFIG, EAH.DIFFICULTY, EAH.PLATS, EAH.World
 * Headless, deterministic simulation (no DOM). Contract: docs/DESIGN.md §5. Numbers: docs/MECHANICS.md.
 *
 * Conventions
 *  - Logical stage 960×540 px, y DOWN, px / seconds / radians.
 *  - Every entity x is SCREEN x inside the 960 frame. The land scrolls LEFT at w.scrollSpeed px/s
 *    (w.scroll = total distance). Ember's home is FROG_X = 280; frog.x moves only during the aimed seal
 *    bounce / rescue boing and walks back to FROG_X while standing: always use frog.x / prevX.
 *  - frog.y is the FEET line. The body (hit circle r frogR) is centred bodyY px above the feet.
 *  - Rotations: positive = clockwise on screen = Ember's nose DOWN (she faces right).
 *  - update(dt) runs fixed sub-steps of CONFIG.step (1/120 s) with an accumulator, so a run only
 *    depends on seed + difficulty + the step index at which hop() is called.
 *    w.alpha = leftover/step in [0,1) for render interpolation (lerp prev* → current).
 *  - The twist: every planet turns at its own speed, so day → dusk → night → dawn while you play.
 *    w.day = { light, phase, cyc, sunX, sunY, moonX, moonY, vis, dark } is updated every step.
 *
 *   const w = new EAH.World({ seed, difficulty: 'easy'|'normal'|'hard', level: 0, config: {} });
 *   w.reset(); w.hop() → bool; w.update(dt); w.drainEvents(); w.getState(); w.gotoLevel(i);
 *   w.hitShapes() → [{kind:'circle'|'rect', …, tag}]
 *   w.dayAt(levelT, zone) → { light, phase, cyc } (the planet's raw curve); w.simulate(state, opts) → flight prediction
 */
(function (EAH) {
  'use strict';

  var TAU = Math.PI * 2;

  /* ------------------------------------------------------------------ CONFIG
   * Base values = NORMAL. EAH.DIFFICULTY.easy/hard override some keys. */
  var CONFIG = {
    // --- stage / timing
    width: 960, height: 540,        // px, logical stage
    step: 1 / 120,                  // s, fixed sub-step: crisp input timing, springs stable, ≤ 9 px fall per step
    maxFrame: 0.25,                 // s, longest dt one update() will simulate (tab-switch guard)
    waterY: 488,                    // px, icy water surface (WATER_Y): feet reaching it = splash
    frogX: 280,                     // px, Ember's home screen x (FROG_X)
    spawnX: 1300,                   // px, platforms are generated until the last right edge passes this (SPAWN_X)
    despawnX: -300,                 // px, things whose right edge is left of this are removed

    // --- Ember's body (dragon_*.svg 120×120: feet line y 112, body centre (60,72) → 40 px above the feet)
    frogR: 30,                      // px, body hit circle (notes only: platforms use the feet)
    bodyY: 40,                      // px, body centre above the feet
    noteR: 22,                      // px, note hit circle (drawn 44×44)
    noteForgive: 6,                 // px, added to the pickup distance (kid-friendly grabs)
    footSlack: 8,                   // px, feet may be this far past a platform's walkable halfW and still land/stand

    // --- hop (single hop: rise = hopV²/2g = 160 px, apex 0.40 s, same-level airtime 0.80 s)
    gravity: 2000,                  // px/s², snappy cartoon hop
    hopV: 800,                      // px/s, vy is SET to −hopV on a hop → every tap feels identical
    hopV2: 620,                     // px/s, double hop = wing flap (rise 96 px): a smaller "oops" save
    flapTime: 0.3,                  // s, the 'flap' pose after a double hop (frog.flapT counts up from 0)
    maxFall: 1100,                  // px/s, terminal fall (≈ the speed after falling 300 px)
    coyote: 0.1,                    // s, a hop still counts as a ground hop this long after walking off an edge
    buffer: 0.12,                   // s, a tap this long before landing hops on landing
    hopCooldown: 0.05,              // s, swallow double events (touch + click) from one tap

    // --- the seal and the rescue boing are AIMED (see _aim): small vx so they land on a platform
    mushV: 1000,                    // px/s, auto bounce from a sleepy seal (rise 250 px)
    rescueV: 1050,                  // px/s, boing out of the water (rise 276 px, ≈1.05 s up and back to a floe)
    aimVxMax: 220,                  // px/s, largest sideways correction an aimed bounce may use
    aimMargin: 22,                  // px, aimed landings stay this far inside the walkable top
    aimRoom: 240,                   // px, during an aimed flight frog.x may go FROG_X ± this (on screen 40…520)
    aimSkip: 70,                    // px/s of correction a farther platform must save before the aim skips a nearer one
    aimFront: 0.25,                 // aimed landings go no further than this × walkable half-width BEFORE the centre

    // --- airborne room and walking home
    airRoom: 60,                    // px, outside an aimed flight frog.x stays within FROG_X ± this in the air
    groundReturn: 1.5,              // 1/s, standing: frog.x eases back to FROG_X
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
    padKick: 0.012,                 // px/s → px/s: landing impact into the floe's sink spring (≈ 9 px dip)
    padHz: 2.2,                     // Hz, floe bob spring
    padDamp: 0.28,                  // damping ratio: a few visible bobs
    padRest: 3,                     // px, steady dip while Ember sits on it
    padSinkMax: 9,                  // px, clamp (stays above the water line minus the feet)
    padIdleAmp: 1.5,                // px, idle bob on the ripples
    padIdleHz: 0.45,                // Hz
    mushKick: 10,                   // 1/s, seal belly squash spring kick on a bounce (peaks ≈0.8)
    mushHz: 4.5,                    // Hz
    mushDamp: 0.3,                  // damping ratio (jelly wobble)

    // --- hearts / hurt
    hearts: 3, maxHearts: 3,
    notesPerHeart: 60,              // one heart back every N notes (if not full)
    hurtTime: 2.0,                  // s, safe blink after a splash (covers the rescue boing + landing)

    // --- down / over
    downRest: 1.0,                  // s asleep on the nap floe before 'over'
    downMax: 4,                     // s, safety: 'over' at the latest this long after 'down'
    downScrollDecel: 3,             // 1/s, the land slows to a stop

    // --- scroll and planets
    scrollSpeed: 235,               // px/s, base speed
    zoneSpeedStep: 0.05,            // +5 % per planet
    loopSpeedStep: 0.08,            // +8 % per round of the four planets
    loopSpeedMaxLoops: 4,           // cap the round bonus (+32 %)
    scrollEase: 1.2,                // 1/s, speed changes between planets ease in
    levelLen: 60,                   // s per planet
    easyStart: 3,                   // s of the run: low and wide platforms with a big tap window
    melodyLen: 16,                  // notes in a planet tune (note.pitch wraps)

    // --- generation (docs/MECHANICS.md §3)
    landMargin: 10,                 // px, a generated landing keeps the feet this far inside the walkable top
    riseMargin: 28,                 // px, a rising step stays this far below the apex of a single hop
    winCalm: 0.28,                  // s, the hop moments that land on the next platform form a window ≥ this
    winZoneStep: 0.06,              // the window shrinks by this fraction per planet (planet 4: −18 %)
    winEasy: 0.45,                  // s, window in the first seconds and for the first gap of every planet
    edgeSafe: 0,                    // s: if > 0, a hop this long AFTER walking off the edge (coyote) still lands (Easy: late tappers)
    gapMin: 40,                     // px, minimum water between walkable edges (sprites overhang ≈15 px)
    gapMax: 180,                    // px, cap (keeps the land busy)
    aimUse: 0.7,                    // fraction of aimVxMax the generator may count on after a seal
    kinds: [                        // kind weights per zone (moon, glacier, aurora, star)
      { bed: 3, stone: 3, pad: 1.5, bucket: 1 },
      { pad: 4, stone: 2, bed: 1.5, bucket: 0.6 },   // playtest: fewer floes (hardest planet)
      { pot: 3, mush: 2, potTall: 1.5, bucket: 1.5, bed: 1, stone: 1 },
      { pad: 2, stone: 2, bed: 1.5, bucket: 1.5, pot: 1.5, mush: 1.5, potTall: 1 }
    ],
    easyKinds: { bed: 2, stone: 1 },
    noteArcChance: 0.6,             // chance a gap carries notes along its hop arc
    noteArcMax: 3,                  // notes per arc (1…this)
    noteAboveChance: 0.25,          // chance of a walk-through note above a bed / bucket / pot
    noteBounce: 2,                  // notes high on a seal bounce
    noteBobAmp: 4,                  // px
    noteBobHz: 0.6,                 // Hz
    noteSway: 0.18,                 // rad, gentle swing

    // --- day and night (the twist, DESIGN §5, MECHANICS §5)
    // Per zone: len = s for one full day+night turn, start = cyc at levelT 0 (0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight).
    dayZone: [
      { len: 146, start: 0.08 },    // Snowball Moon: one long day that ends at dusk (light ≥ 0.58)
      { len: 60, start: 0.49 },     // Glacier: one full turn (dusk → night → dawn → day → dusk)
      { len: 40, start: 0.49 },     // Aurora: fast, 1.5 turns (two nights)
      { len: 109, start: 0.47 }     // Starlight: dusk, a long night, dawn at the end
    ],
    dayShape: 1.8,                  // light = smooth(clamp(dayShape·sin(2π·cyc))): bigger = longer flat day / night
    dayBlend: 4,                    // s, after a planet change the old sky blends into the new one
    dayLight: 0.8,                  // phase 'day' at light ≥ this
    nightGlow: 0.35,                // phase 'night' (and glowing notes) at light < this
    phaseHyst: 0.03,                // light hysteresis on the phase thresholds (no flicker)
    darkMax: 0.72,                  // day.dark = darkMax·(1 − light): overlay strength at deepest night
    visDay: 2000,                   // px, day.vis at full light (everything)
    visNight: 430,                  // px, day.vis at deepest night (Ember's warm glow)
    minReveal: 1.0,                 // s, the next platform is lit at least this long before the last tap that still reaches it
    revealPad: 10,                  // px, generator safety margin on that rule
    skyLeft: 60, skyRight: 900,     // px, sun/moon rise at the left, set at the right
    skyTop: 60, skyHorizon: 330,    // px, disc centre y at the top of the arc / on the horizon
    skySink: 1800,                  // px per unit of negative altitude: below the horizon the discs drop off-screen fast

    // --- scoring
    notePoints: 1, glowPoints: 2, landPoints: 1, cleanBonus: 5
  };

  var DIFFICULTY = {
    easy: {   // floaty and slow: a 4–6-year-old who taps late/early (rise 175 px, airtime 1.0 s)
      scrollSpeed: 135, gravity: 1400, hopV: 700, hopV2: 540, maxFall: 900, mushV: 860, rescueV: 900,
      zoneSpeedStep: 0.03, coyote: 0.15, buffer: 0.18, footSlack: 14, hearts: 5, maxHearts: 5, notesPerHeart: 10, hurtTime: 3.5,
      edgeSafe: 0.05, winCalm: 0.36, winZoneStep: 0.04, winEasy: 0.6, gapMin: 34, gapMax: 130,
      visNight: 480, tiltVyFull: 700, noteForgive: 10,
      kinds: [   // playtest 2026-12-24: more snowbanks, fewer floes for little kids (floes splash in 0.09 s when walked off)
        { bed: 5, stone: 3, pad: 1, bucket: 1 },
        { pad: 3, stone: 2, bed: 2, bucket: 0.6 },
        { pot: 3, mush: 2, potTall: 1.5, bucket: 1.5, bed: 1, stone: 1 },
        { pad: 2, stone: 2, bed: 1.5, bucket: 1.5, pot: 1.5, mush: 1.5, potTall: 1 }
      ]
    },
    normal: {},
    hard: {   // rise 168 px, airtime 0.78 s
      scrollSpeed: 260, gravity: 2200, hopV: 860, hopV2: 660, maxFall: 1200, mushV: 1080, rescueV: 1120,
      coyote: 0.08, buffer: 0.1, notesPerHeart: 80, hurtTime: 1.6, loopSpeedMaxLoops: 3,   // (+24 %: keeps the night fair, see MECHANICS §5)
      winCalm: 0.22, winEasy: 0.35, gapMin: 46, gapMax: 210, visNight: 400, noteForgive: 3,
      dayZone: [{ len: 140, start: 0.08 }, { len: 60, start: 0.49 }, { len: 40, start: 0.49 }, { len: 109, start: 0.47 }]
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
  var ZONES = ['moon', 'glacier', 'aurora', 'star'];
  var NOTE_SPRITES = ['eighth', 'beamed', 'quarter'];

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
  function pickWeighted(rng, table) {
    var tot = 0, k;
    for (k in table) tot += table[k];
    var r = rng.next() * tot;
    for (k in table) { r -= table[k]; if (r < 0) return k; }
    for (k in table) return k;
  }
  /** Light (0 night … 1 day) at a position cyc of a planet's day. C¹-smooth: flat day, flat night, soft dusk/dawn. */
  function lightOfCyc(c, shape) {
    var u = clamp(shape * Math.sin(TAU * c), -1, 1);
    return 0.5 + 0.25 * u * (3 - u * u);
  }
  /** Screen position of a sky disc whose own day position is cyc (sun: cyc, moon: cyc + 0.5). */
  function discAt(c, cyc, out, kx, ky) {
    var a = Math.sin(TAU * cyc);
    out[kx] = (c.skyLeft + c.skyRight) / 2 - (c.skyRight - c.skyLeft) / 2 * Math.cos(TAU * cyc);
    out[ky] = a >= 0 ? c.skyHorizon - (c.skyHorizon - c.skyTop) * a : Math.min(c.height + 160, c.skyHorizon - c.skySink * a);
    return out;
  }

  /* ------------------------------------------------------------------ World */
  function World(opts) {
    opts = opts || {};
    this.opts = opts;
    this.difficulty = DIFFICULTY[opts.difficulty] ? opts.difficulty : 'normal';
    this.cfg = merge(merge(CONFIG, DIFFICULTY[this.difficulty]), opts.config);
    this.seed = opts.seed === undefined ? 1 : opts.seed;
    this._reachCache = {};
    this._dtmp = {}; this._dold = {};
    this.reset();
  }

  World.prototype.reset = function () {
    var c = this.cfg;
    this.rng = new EAH.RNG(this.seed);
    this.genRng = this.rng.fork('garden');        // platforms + notes
    this.events = [];
    this.acc = 0; this.alpha = 0;
    this.phase = 'ready';
    this.t = 0;
    this.scroll = 0;
    this.scrollSpeed = 0;
    this.level = Math.max(0, (this.opts.level | 0));
    this.dayBase = this.level;                    // no sky blend into the first planet of the run
    this.levelT = 0;
    this.levelLen = c.levelLen;
    this.baseSpeed = this._targetSpeed();
    this.hearts = c.hearts; this.maxHearts = c.maxHearts;
    this.score = 0; this.noteCount = 0; this.landed = 0; this.levelSplashes = 0; this.run = 0; this.melodyIdx = 0;
    this.plats = []; this.notes = [];
    this.nextId = 1;
    this.sinceHop = 1e9; this.coyoteT = 0; this.bufferT = 0; this.downT = 0; this.restT = 0;
    this.revealMiss = 0; this.genFallbacks = 0;
    this.noSpawn = !!this.opts.noSpawn;   // test hook: only the start bed
    this.frog = {
      x: c.frogX, y: 0, vx: 0, vy: 0, prevX: c.frogX, prevY: 0, rot: 0, prevRot: 0, squash: 1, squashV: 0,
      onGround: true, plat: -1, airHops: 0, hurtT: 0, flapT: 9, state: 'sit', landT: 1, aimed: false, rescue: false
    };
    this.stats = { hops: 0, doubleHops: 0, notes: 0, nightNotes: 0, splashes: 0, landings: 0, mushBounces: 0, cleanLevels: 0, bestRun: 0, nights: 0 };
    this.day = { light: 1, phase: 'day', cyc: 0, sunX: 0, sunY: 0, moonX: 0, moonY: 0, vis: c.visDay, dark: 0 };
    this._dayDesc = true;
    this._updateDay(true);
    // the start snowbank: Ember sits 14 px from its left edge, so the first hop (any time) lands on it again
    var bed = this._addPlat('bed', c.frogX + PLATS.bed.halfW - 14);
    bed.visited = true; bed.start = true; bed.lvl = this.level;
    this.frog.y = this.frog.prevY = bed.top; this.frog.plat = bed.id;
    if (!this.noSpawn) this._generate();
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
  /** Fastest scroll this difficulty ever reaches (last planet at the loop cap). */
  World.prototype.maxScrollSpeed = function () { return this._speedFor(3 + 4 * this.cfg.loopSpeedMaxLoops); };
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
      if (P && P.kind === 'pad') P.sinkV += c.hopV * c.padKick * 0.5;   // pushing off dips the floe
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
    if (n === 2) p.flapT = 0;
    this.coyoteT = 0; this.bufferT = 0; this.sinceHop = 0;
    p.squashV += c.squashHop;
    this.stats.hops++; if (n === 2) this.stats.doubleHops++;
    this._emit('hop', { x: p.x, y: p.y, n: n });
  };

  /** Falling and a platform top is under the feet within `buffer` s: a tap now is a buffered hop, not a double hop. */
  World.prototype._landingSoon = function () {
    var c = this.cfg, p = this.frog;
    if (p.vy <= 0) return false;
    var reach = p.vy * c.buffer + 0.5 * c.gravity * c.buffer * c.buffer;
    for (var i = 0; i < this.plats.length; i++) {
      var P = this.plats[i], dy = P.top - p.y;
      if (dy >= 0 && dy <= reach && Math.abs(p.x - P.x) <= P.halfW + c.footSlack) return true;
    }
    return false;
  };

  /** Debug / URL ?level=N: jump to a planet (keeps the run; the sky snaps to the new planet). */
  World.prototype.gotoLevel = function (i) {
    this.level = Math.max(0, i | 0);
    this.dayBase = this.level;
    this.levelT = 0; this.levelSplashes = 0; this.melodyIdx = 0;
    this._emit('levelUp', { level: this.level, zone: this.zone, clean: false, skip: true });
    this._updateDay(true);
    this._derive();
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
    this._updateDay(false);

    this.baseSpeed = approach(this.baseSpeed, this._targetSpeed(), c.scrollEase, h);
    this.scrollSpeed = this.baseSpeed;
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
    this._movePlats(h, ds);
    this._moveNotes(h, ds);
    if (p.hurtT > 0) p.hurtT = Math.max(0, p.hurtT - h);
    var nap = this.platById(this.napId);
    if (p.onGround) {
      this._frogGround(h, true);
      this.restT += h;
    } else {
      if (nap) p.x = approach(p.x, nap.x, 4, h);   // she paddles over to the nap floe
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

  /* ------------------------------------------------------------ hero motion */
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
    var c = this.cfg, p = this.frog;
    p.flapT += h;
    p.vy = Math.min(p.vy + c.gravity * h, c.maxFall);
    p.y += p.vy * h;
    p.x += p.vx * h;
    this._clampX(p);
    // one-way landing: the feet cross a top while falling (works at any fall speed: no tunnelling)
    if (p.vy >= 0) {
      for (var i = 0; i < this.plats.length; i++) {
        var P = this.plats[i];
        if (this.phase === 'down' && P.id !== this.napId) continue;   // the nap flight only ends on the nap floe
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
    var c = this.cfg, room = p.aimed ? c.aimRoom : c.airRoom, hi = c.frogX + room, lo = c.frogX - room;
    // never snaps: outside the band it only stops moving further out
    if (p.x > hi && p.x > p.prevX) { p.x = Math.max(hi, p.prevX); if (p.vx > 0) p.vx = 0; }
    else if (p.x < lo && p.x < p.prevX) { p.x = Math.min(lo, p.prevX); if (p.vx < 0) p.vx = 0; }
  };

  World.prototype._land = function (P) {
    var c = this.cfg, p = this.frog;
    var impact = p.vy;
    p.y = P.top; p.vy = 0; p.vx = 0;
    p.onGround = true; p.plat = P.id; p.airHops = 0; p.landT = 0; p.aimed = false; p.rescue = false; p.flapT = 9;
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
    p.vy = -c.rescueV; p.vx = 0; p.airHops = 2; p.rescue = true; p.onGround = false; p.plat = -1; p.flapT = 9;
    this.bufferT = 0;
    p.squashV += c.squashHop;
    if (this.phase === 'playing') this._aim(-1);
  };

  World.prototype._goDown = function () {
    var c = this.cfg, p = this.frog;
    this.phase = 'down';
    this.downT = 0; this.restT = 0;
    p.vy = -c.rescueV * 0.75; p.vx = 0; p.rescue = true; p.aimed = true; p.airHops = 2; p.flapT = 9;
    // an ice floe drifts in on free water next to her (never inside a snowbank or a pillar): she boings onto it and naps
    var nx = p.x, bestCost = 1e9;
    for (var dx = 0; dx <= 160; dx += 10) {
      for (var sg = 1; sg >= -1; sg -= 2) {
        if (sg > 0 && dx > 80) continue;   // stay ≤ 80 px ahead so the game-over card never covers the nap (visual QA P2-3)
        var x = p.x + dx * sg, cost = dx * 0.01 + (sg < 0 ? dx * 0.2 : 0);   // prefer near and ahead, strongly prefer free water
        for (var i = 0; i < this.plats.length; i++) { var o = this.plats[i].halfW + 72 - Math.abs(this.plats[i].x - x); if (o > 0) cost += o; }
        if (cost < bestCost) { bestCost = cost; nx = x; }
      }
    }
    var nap;
    if (bestCost < 20) { nap = this._addPlat('pad', nx); nap.nap = true; }
    else {   // no free water nearby: she naps on the nearest platform instead
      nap = null;
      var dist = function (q) { var d = q.x - p.x; return d < 0 ? -3 * d : d; };   // behind her counts triple: it drifts away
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
      if (P.x + P.halfW - c.aimMargin < p.x - 40) continue;   // already behind her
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
        // aim for the FRONT half: landing early leaves the most time for the next hop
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
    else if (p.airHops === 2 && p.flapT < c.flapTime) p.state = 'flap';
    else p.state = p.vy < 0 ? 'jump' : 'fall';
  };

  /* ---------------------------------------------------------------- day / night
   * A planet's raw curve: cyc = start + levelT / len; light = lightOfCyc(cyc). After a planet change the
   * previous planet's curve (continued past its end) blends into the new one over dayBlend s, so the
   * light never jumps. Discs that would slide across the sky during a blend dip below the horizon instead. */
  World.prototype._dayRow = function (zone) { var d = this.cfg.dayZone; return d[((zone % d.length) + d.length) % d.length]; };

  /** The planet's raw day curve (no blend): { light, phase, cyc }. phase is the plain threshold phase. */
  World.prototype.dayAt = function (levelT, zone, out) {
    var c = this.cfg, row = this._dayRow(zone === undefined ? this.zone : zone);
    out = out || {};
    var cyc = row.start + levelT / row.len;
    var l = lightOfCyc(cyc, c.dayShape), l2 = lightOfCyc(cyc + 0.002, c.dayShape);
    out.cyc = cyc - Math.floor(cyc);
    out.light = l;
    out.phase = l >= c.dayLight ? 'day' : l < c.nightGlow ? 'night' : l2 < l || (l2 === l && Math.cos(TAU * cyc) < 0) ? 'dusk' : 'dawn';
    return out;
  };

  /** Full sky state at planet `level`, planet time lt (with the blend). Fills out {light, cyc, sunX…, vis, dark}. */
  World.prototype._skyAt = function (level, lt, out) {
    var c = this.cfg;
    out = out || {};
    if (lt < 0 && level > this.dayBase) { level--; lt += this.levelLen; }
    lt = Math.max(0, lt);
    var row = this._dayRow(level % 4), cyc = row.start + lt / row.len;
    var light = lightOfCyc(cyc, c.dayShape);
    discAt(c, cyc, out, 'sunX', 'sunY');
    discAt(c, cyc + 0.5, out, 'moonX', 'moonY');
    var cycOut = cyc - Math.floor(cyc);
    if (lt < c.dayBlend && level > this.dayBase) {
      var o = this._dold, orow = this._dayRow((level - 1) % 4), ocyc = orow.start + (lt + this.levelLen) / orow.len;
      var ol = lightOfCyc(ocyc, c.dayShape), k = smooth01(lt / c.dayBlend);
      discAt(c, ocyc, o, 'sunX', 'sunY');
      discAt(c, ocyc + 0.5, o, 'moonX', 'moonY');
      light = ol + (light - ol) * k;
      var dip = Math.sin(Math.PI * k);
      var bs = ['sun', 'moon'];
      for (var i = 0; i < 2; i++) {
        var kx = bs[i] + 'X', ky = bs[i] + 'Y', far = Math.abs(out[kx] - o[kx]) > 40;
        out[kx] = o[kx] + (out[kx] - o[kx]) * k;
        out[ky] = o[ky] + (out[ky] - o[ky]) * k + (far ? dip * (c.height + 160 - c.skyHorizon) : 0);
        if (out[ky] > c.height + 160) out[ky] = c.height + 160;
      }
      var oc = ocyc - Math.floor(ocyc), d = cycOut - oc;
      d -= Math.round(d);                                   // shortest way round the day dial
      cycOut = oc + d * k; cycOut -= Math.floor(cycOut);
    }
    out.light = light;
    out.cyc = cycOut;
    out.vis = c.visNight + (c.visDay - c.visNight) * light;
    out.dark = c.darkMax * (1 - light);
    return out;
  };

  /** Recompute w.day for now; phase changes emit dusk/night/dawn/day (unless silent). */
  World.prototype._updateDay = function (silent) {
    var c = this.cfg, d = this.day, ahead = this._dtmp;
    this._skyAt(this.level, this.levelT, d);
    var l2 = this._skyAt(this.level, this.levelT + 0.25, ahead).light;
    if (l2 < d.light - 1e-5) this._dayDesc = true;
    else if (l2 > d.light + 1e-5) this._dayDesc = false;
    var L = d.light, hy = c.phaseHyst, cur = d.phase, next = cur;
    if (silent) next = L >= c.dayLight ? 'day' : L < c.nightGlow ? 'night' : this._dayDesc ? 'dusk' : 'dawn';
    else if (cur === 'day') { if (L < c.dayLight - hy) next = L < c.nightGlow ? 'night' : this._dayDesc ? 'dusk' : 'dawn'; }
    else if (cur === 'night') { if (L > c.nightGlow + hy) next = L >= c.dayLight ? 'day' : this._dayDesc ? 'dusk' : 'dawn'; }
    else {   // dusk / dawn
      if (L >= c.dayLight) next = 'day';
      else if (L < c.nightGlow) next = 'night';
      else if (cur === 'dusk' && !this._dayDesc && L > c.nightGlow + hy) next = 'dawn';
      else if (cur === 'dawn' && this._dayDesc && L < c.dayLight - hy) next = 'dusk';
    }
    d.phase = next;
    if (next !== cur && !silent) {
      if (next === 'night') this.stats.nights++;
      this._emit(next, { phase: next, zone: this.zone });
    }
  };

  /** Flight prediction with the world's own integrator. state {x, y, vx, vy, aimed}.
   * opts: { maxT, stopTop: y (stop when the feet cross it falling) + track: platform (→ rel = feet x − its x),
   *         plats: true (land on the current platforms, excluding opts.exclude), visX: only platforms whose left edge
   *         is ≤ this screen x NOW (what the player can see), notes: true (count notes touched),
   *         speed: base scroll (default this.baseSpeed), onStep: fn(x, y, dist, tau) called every step (tests) }
   * returns { t, x, y, dist, cross, rel, plat, relPlat, splash, notes } or null when maxT elapsed. */
  World.prototype.simulate = function (s, opts) {
    var c = this.cfg, h = c.step, maxT = opts.maxT || 2, i, P;
    var x = s.x, y = s.y, vx = s.vx, vy = s.vy, aimed = !!s.aimed, px, py;
    var base = opts.speed !== undefined ? opts.speed : this.baseSpeed, target = opts.speed !== undefined ? opts.speed : this._targetSpeed();
    var dist = 0, tau = 0, room = aimed ? c.aimRoom : c.airRoom;
    var nNotes = 0, seen = opts.notes ? {} : null, visX = opts.visX;
    var R = c.frogR + c.noteR + c.noteForgive;
    var hi = c.frogX + room, lo = c.frogX - room;
    while (tau < maxT) {
      tau += h;
      base = approach(base, target, c.scrollEase, h);
      dist += base * h;
      px = x; py = y;
      vy = Math.min(vy + c.gravity * h, c.maxFall);
      y += vy * h;
      x += vx * h;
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
            if (visX !== undefined && P.x - P.halfW > visX) continue;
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
    var c = this.cfg;
    for (var i = 0; i < this.notes.length; i++) {
      var n = this.notes[i];
      n.x -= ds;
      n.ph += TAU * c.noteBobHz * h;
      n.y = n.baseY + Math.sin(n.ph) * c.noteBobAmp;
      n.rot = Math.sin(n.ph * 0.8 + 1) * c.noteSway;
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
      if (n.glow) this.stats.nightNotes++;
      var pts = n.glow ? c.glowPoints : c.notePoints;
      this.score += pts;
      this.run++; if (this.run > this.stats.bestRun) this.stats.bestRun = this.run;
      var pitch = this.melodyIdx;
      this.melodyIdx = (this.melodyIdx + 1) % c.melodyLen;
      this._emit('note', { x: n.x, y: n.y, sprite: n.sprite, score: pts, total: this.score, pitch: pitch, glow: !!n.glow });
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
    this.levelT = Math.max(0, this.levelT - this.levelLen);   // keep the exact planet cadence
    this.levelSplashes = 0;
    this.melodyIdx = 0;
    this._emit('levelUp', { level: this.level, zone: this.zone, clean: clean, bonus: bonus, score: this.score });
  };

  /* ----------------------------------------------------------- derived */
  World.prototype._derive = function () { /* w.day is kept current by _updateDay (every playing step) */ };

  /* --------------------------------------------------------- generation
   * Each new platform B follows the last one A. For every scroll speed the hop can meet (A's and B's planet)
   * the single-hop relative reach D from A.top to B.top is computed with the world's own integrator (_reach,
   * calm air). Hopping from a point p on A lands at p + D, so the hop moments that land on B form an interval
   *   [max(A_L, B_L + m − D), min(A_R, B_R − m − D)]   whose length must be ≥ win · speed.
   * That gives a linear range for the water G = B_L − A_R:
   *   D + m + win − 2hA − 2hB ≤ G ≤ D − m − win
   * Fair reveal (night): Ember's LAST chance to tap for B, p_last = min(A_R + footSlack + coyote·speed, B_R − m − D), must
   * come ≥ minReveal s after B's left edge enters her light (vis ahead of her):
   *   B_L − p_last = max(G − footSlack − coyote·speed, D + m − 2hB) ≤ vis − minReveal · speed − revealPad.
   * After a seal the bounce is aimed (±aimVxMax·aimUse·t of correction) from any landing point on it. */
  World.prototype._reach = function (v, g, dy) {
    // single hop from top y0 to a top dy higher (dy > 0 = up): airtime t; null if not reachable
    var key = v + '|' + g + '|' + dy, hit = this._reachCache[key];
    if (hit !== undefined) return hit;
    var c = this.cfg, h = c.step, y = 0, vy = -v, t = 0, py, res = null;
    if (v * v / (2 * g) < dy + c.riseMargin) { this._reachCache[key] = null; return null; }
    while (t < 4) {
      t += h; py = y;
      vy = Math.min(vy + g * h, c.maxFall); y += vy * h;
      if (vy >= 0 && py <= -dy && y >= -dy) { res = { t: t, drift: 0 }; break; }
    }
    this._reachCache[key] = res;
    return res;
  };

  /** Estimated planet (level index) when screen x reaches FROG_X, from now. */
  World.prototype._levelAt = function (x) {
    var sp = Math.max(1, this.phase === 'ready' ? this._targetSpeed() : this.baseSpeed);
    var tau = (x - this.cfg.frogX) / sp, lv = this.level, lt = this.levelT + tau;
    while (lt >= this.levelLen) { lt -= this.levelLen; lv++; }
    return { level: lv, lt: lt, runT: this.t + tau };
  };

  /** Least light-radius between (time Ember is at screen x now) − minReveal − 0.5 s and that time. */
  World.prototype._visMinAt = function (x) {
    var at = this._levelAt(x), c = this.cfg, s = this._dtmp, v = 1e9;
    var offs = [0, -c.minReveal * 0.5, -c.minReveal, -c.minReveal - 0.5];
    for (var i = 0; i < offs.length; i++) v = Math.min(v, this._skyAt(at.level, at.lt + offs[i], s).vis);
    return v;
  };

  /** Scroll speeds a hop from A to B can meet: [{speed, win}]. */
  World.prototype._scenarios = function (la, lb, win) {
    var out = [{ speed: this._speedFor(la.level), win: win }];
    if (lb.level !== la.level) out.push({ speed: this._speedFor(lb.level), win: win });
    return out;
  };

  /** Water range [lo, hi] for B after A over all scenarios (null if impossible). reveal = light radius px (fair-reveal
   * rule, skipped when undefined); relax = drop the Easy edge-safe and the chain rule (rare fallback only). */
  World.prototype._gapRange = function (A, kindB, scen, bounce, reveal, relax) {
    var c = this.cfg, gB = PLATS[kindB], dy = A.baseTop - gB.top, lo = -1e9, hi = 1e9, eMax = -1e9, dMax = -1e9;
    var v = bounce ? c.mushV : c.hopV, m = bounce ? c.aimMargin : c.landMargin;
    // chain: the earliest landing on A (offset from A's right edge) must still leave a window to B
    var eA = A.early === undefined ? -2 * A.halfW + c.landMargin : A.early;
    for (var i = 0; i < scen.length; i++) {
      var s = scen[i], r = this._reach(v, c.gravity, dy);
      if (!r) return null;
      var sp = s.speed, D = sp * r.t;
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
        if (c.edgeSafe > 0 && !relax) lo = Math.max(lo, D + m + c.edgeSafe * sp - 2 * gB.halfW);
        // B's right edge − m − D ≥ (earliest landing on A) + win, with A's right edge = 0, B's = G + 2hB
        if (!relax) lo = Math.max(lo, eA + win + m + D - 2 * gB.halfW);
        // fair reveal: B is in the light ≥ minReveal s before the latest good hop
        if (reveal !== undefined) {
          var bud = reveal - c.minReveal * sp - c.revealPad;
          if (D + m - 2 * gB.halfW > bud) return null;                 // B side: B_R − m − D (inside B)
          hi = Math.min(hi, bud + c.footSlack + c.coyote * sp);           // A side: the last tap = walk-off edge + coyote
        }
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
    if (A.lvl !== undefined) la = { level: A.lvl, runT: la.runT };   // the planet A was made for
    if (est.level < la.level) est = { level: la.level, runT: est.runT };
    var easy = est.runT < c.easyStart;
    var first = est.level > la.level;                 // first platform of a new planet (arrives after the banner)
    var zoneB = est.level % 4;
    var bounce = A.kind === 'mush';
    var calm = easy || first;
    var win = calm ? c.winEasy : c.winCalm * (1 - c.winZoneStep * zoneB);
    var scen = this._scenarios(la, est, win);
    var reveal = bounce ? undefined : this._visMinAt(A.x + A.halfW);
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
      range = this._gapRange(A, tries[i], scen, bounce, reveal);
      if (range) { kind = tries[i]; break; }
    }
    var G;
    if (!range) {   // rare (a slow rising step into a faster planet): keep the window and the reveal, drop edge-safe / chain
      this.genFallbacks++;
      var fb = ['bed', 'stone', 'pad', 'bucket'];
      for (i = 0; i < fb.length && !range; i++) { range = this._gapRange(A, fb[i], scen, bounce, reveal, true); kind = fb[i]; }
      if (!range) {   // never seen in tests: the widest, closest choice
        range = this._gapRange(A, 'bed', scen, bounce, undefined, true);
        kind = 'bed';
        if (reveal !== undefined) this.revealMiss++;
      }
      G = range ? range.lo : c.gapMin;
    } else G = r.range(range.lo, range.hi);
    var g = PLATS[kind];
    var B = this._addPlat(kind, A.x + A.halfW + G + g.halfW);
    B.lvl = est.level; B.first = first; B.gap = G; B.calm = calm; B.from = A.id; B.win = win;
    B.early = range ? this._earliest(range.e, G, g.halfW) : undefined;
    this._genNotes(A, B, scen[0], bounce);
  };

  /** Notes along the single-hop arc from the middle of the landing window (or high on a seal bounce). */
  World.prototype._genNotes = function (A, B, calm, bounce) {
    var c = this.cfg, r = this.genRng, i;
    var sp = calm.speed, gB = B.halfW;
    if (bounce) {
      var rb = this._reach(c.mushV, c.gravity, A.baseTop - B.baseTop);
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
      var rh = this._reach(c.hopV, c.gravity, A.baseTop - B.baseTop);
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
      sprite: NOTE_SPRITES[this.genRng.int(0, 2)], src: src, glow: this.day.light < this.cfg.nightGlow };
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
      day: this.day, frog: this.frog, hearts: this.hearts, maxHearts: this.maxHearts,
      score: this.score, noteCount: this.noteCount, landed: this.landed, levelSplashes: this.levelSplashes, run: this.run,
      melodyIdx: this.melodyIdx, plats: this.plats, notes: this.notes, stats: this.stats
    }));
  };

  World.CONFIG = CONFIG;
  World.DIFFICULTY = DIFFICULTY;
  World.PLATS = PLATS;
  World.ZONES = ZONES;
  World.KINDS = KIND_ORDER;
  World.lightOfCyc = lightOfCyc;
  EAH.CONFIG = CONFIG;
  EAH.DIFFICULTY = DIFFICULTY;
  EAH.PLATS = PLATS;
  EAH.World = World;
})(window.EAH = window.EAH || {});
