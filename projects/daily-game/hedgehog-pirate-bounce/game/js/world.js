/* Pip's Windy Treasure — PWT.World: the headless, deterministic windy brick-breaker simulation (DESIGN §5)
 *
 *   var w = new PWT.World({ seed: 1, difficulty: 'easy', level: 0 });
 *   w.setPaddleTarget(x);   // pointer: absolute target x (u); Pip eases to it (critically damped)
 *   w.movePaddle(dir);      // keys: -1 / 0 / +1 held; ±1 clears the pointer target (0 only releases the keys)
 *   w.serve();              // launch the beach ball while phase === 'serve', or let go of a compass-held ball
 *   w.update(dt);           // fixed 1/120 s sub-steps inside; w.alpha = leftover fraction for render lerp
 *   w.drainEvents();        // [{type:'brick', ...}, ...]
 *   w.previewArc(off, maxT) // dotted-arc guide: [{x,y}] every 0.05 s of the launch at offset `off`, bent by the current wind (pure)
 *   w.debugWind(ax);        // test hook: the wind is ax right now (no ease), next change a full interval away
 *
 * Units: u and seconds; x grows right, y grows UP; the ground line is y = 0, field x 0…16, ceiling y 8.6,
 * Pip's bounce line (the top of the sail) y 1.35. No pixels in here. Rotations are radians (world convention,
 * counter-clockwise positive): draw with ctx.rotate(-rot) on a y-down canvas.
 * Everything that moves keeps p* values (saved at the start of each sub-step) so the renderer can lerp with alpha.
 *
 * Gravity: one per difficulty (no per-biome gravity any more): ay = −g, g = gBase(difficulty) · tempo².
 * Every launch (sail bounce, serve, compass release, rope-net) sets vy = sqrt(2·g·(APEX_Y − y0)), so every arc peaks
 * at the same height APEX_Y; vx = offN · tan(MAX_ANGLE) · vy (offN = hit offset −1…1 + a small moving-sail nudge).
 * Tempo s scales the launch speed ×s and g ×s² (same apex, flight time ÷s). Walls, ceiling and blocks are elastic.
 *
 * THE TWIST — wind gusts that change direction. A sideways acceleration wind.ax (u/s², + = to the right) acts on
 * the ball in flight, so the arc is still an exact parabola, only leaning downwind: x(t) = x0 + vx·t + ax·t²/2.
 * ax = WIND fraction (−1…1) · ZONE_WIND[biome].max · DIFF.windK · tempo² — scaled with tempo² like gravity, so the
 * SHAPE of an arc (sideways drift / height) is tempo-independent. Every `every` seconds a new wind is due:
 * WIND_WARN (1.5 s) before, it is rolled into wind.pending and a `windWarn` event fires (flag, Gusty, whoosh);
 * at 0 it becomes the target (`wind` event) and ax eases to it with a smoothstep over WIND_EASE (1 s) — never a jump.
 * Pattern: mostly alternating sides, sometimes calm (never two calms in a row), strength 0.5…1 × max. The very
 * first island of a game (level 0) starts calm for its first interval. The wind clock runs in 'serve' and 'play'
 * and pauses in 'clear' and 'over'. Sideways drift over a full flight (sail → apex → sail, T = 2·sqrt(2H/g)):
 * Δx = ax·T²/2 = 4·H·ax/g — see docs/MECHANICS.md for the table per difficulty × biome.
 *
 * Integration: inside every 1/120 s sub-step the ball moves in n = ceil(|v|·h / 0.1 u) micro-steps, each one EXACT
 * for constant acceleration (x += vx·t + ax·t²/2, vx += ax·t, y += vy·t − g·t²/2, vy −= g·t; ax is the eased wind of
 * that sub-step), so a flight in a steady wind is the true parabola and previewArc() samples it analytically.
 * Collision per micro-step: walls/ceiling mirror; ball (r 0.22) vs. block (1.4 × 0.5) is circle vs. box; reflect on
 * the axis of least penetration the ball moves into, push out; every overlapping block it moves into is hit (a corner
 * can break two), one reflection per micro-step. Thinnest thing to cross is 2·(0.25 + 0.22) = 0.94 u ≫ 0.1 u: no
 * tunnelling at any speed (the micro-step count grows with |v|; V_MAX caps |v| anyway).
 *
 * Items: coins (internally "gems") and the compass bubble (internally the "magnet" power-up) fall with their OWN
 * flutter physics, not the ball's gravity: gravity + linear air drag to a terminal speed + a sideways sway, PLUS the
 * wind: sideways acceleration ITEM_WIND_K · wind.ax against the same drag → they drift ≈ 0.5–1 u/s in a strong wind.
 * Coins carry a `flap` flip phase (render: sin(flap) > 0 → face frame, else edge frame) and a small `rot` wobble.
 * While the compass is on, each item within MAGNET_RANGE gets a constant-magnitude acceleration toward Pip
 * (+ a little drag so it homes in instead of orbiting): a smooth curve, never a teleport.
 *
 * CONFIG (units → why) is listed next to each key below; DIFF holds the per-difficulty overrides.
 */
(function (PWT) {
  'use strict';
  var M = Math, DEG = M.PI / 180;

  var CONFIG = {
    STEP: 1 / 120,          // s — fixed sub-step
    MICRO: 0.1,             // u — max ball travel per micro-step (≪ 0.94 u, the thinnest block + ball): no tunnelling
    FIELD_W: 16,            // u — walls at x = 0 and x = 16 (DESIGN §2)
    CEIL: 8.6,              // u — ceiling: 0.6 u above the top block edge
    PADDLE_Y: 1.35,         // u — Pip's bounce line (top of the sail)
    LOST_Y: -0.3,           // u — ball centre below this = lost
    NET_Y: 0.3,             // u — the rope-net catches the ball centre here (well below Pip: it reads as a rescue)
    BALL_R: 0.22,           // u — beach-ball hit radius (art 0.6 u incl. halo)
    // ---- gravity arcs ----
    APEX_H: 6.3,            // u — every launch peaks this far above the launch line (ball centre 1.57 → apex 7.87:
                            //     the ball's top just reaches the top row's top edge 8.0, still 0.5 u under the ceiling)
    MAX_ANGLE: 40,          // ° — the sail's edge launches at 40° from vertical: vx = tan 40°·vy = 0.84·vy
    NUDGE_K: 0.02,          // offN per u/s — a moving Pip adds a little sideways (20 u/s → +0.4, clamped below)
    NUDGE_MAX: 0.2,         // offN — max nudge, so a swipe helps but never overrides the hit point
    SERVE_OFF: [0.15, 0.4], // × reach — the serve's offset (random side), pre-rolled when the serve starts (ball.stuckOff)
    MIN_TOP_VY: 1.5,        // u/s — after bouncing off a block's TOP the ball leaves at least this fast upward
    V_MAX: 26,              // u/s — safety cap on |v| (max real ≈ 23 u/s: Hard, round 4, full rally ramp, edge + wind)
    AUTO_SERVE: 3,          // s — serve by itself so a waiting child is never stuck
    PADDLE_SPEED: 20,       // u/s — Pip's max speed: crosses the field in < 1 s, still readable
    PADDLE_OMEGA: 18,       // 1/s — critically damped spring to the pointer: ≈ 0.25 s to settle, no overshoot
    KEY_RESP: 22,           // 1/s — keys: velocity reaches the held speed in ≈ 0.1 s (and stops as quickly)
    SQUASH_RATE: 9,         // 1/s — paddle.squash jumps to 1 on a hit and decays as e^(−9t): a soft boing
    // ---- the wind ----
    WIND_WARN: 1.5,         // s — a change is announced this long before it starts (pending + windWarn)
    WIND_EASE: 1.0,         // s — ax eases (smoothstep) from the old wind to the new one over this: never a jerk
    WIND_MIN: 0.7,          // × max — weakest non-calm wind (anything weaker would not read on the flag; playtest 0.5 → 0.7: the wind must be felt)
    WIND_GUST: 0.85,        // × max — label 'gust' from here up, 'breeze' below
    WIND_SAME: 0.2,         // chance a new wind blows the same way as the last one (otherwise it swaps sides)
    ITEM_WIND_K: 4.5,       // × wind.ax — sideways acceleration on coins/bubbles (vs. their drag k ≈ 2.7–3.3 /s →
                            //     terminal drift 4.5·ax/k ≈ 1.8 u/s in the windiest Normal gust, ≈ 0.9 u/s on Easy; playtest 3 → 4.5)
    // ---- tempo s (launch speed ×s, gravity and wind ×s²) ----
    SPEED_ZONE: 0.04,       // × — +4 % tempo per biome
    SPEED_ROUND: 0.06,      // × — +6 % per round (4 biomes) …
    LOOP_CAP: 3,            //      … up to round 4, then it stays (always playable)
    SPEED_HITS: 8,          // sail hits — +1 % every 8 hits …
    SPEED_HIT_STEP: 0.01,   // × — … the step …
    SPEED_HIT_CAP: 0.15,    // × — … capped at +15 % per life (losing the ball resets the ramp). Max tempo 1.30·1.15 = 1.495
    COLS: 10, BRICK_W: 1.4, BRICK_H: 0.5, GAP_X: 0.08, // u — 10 × 1.4 u blocks centred on x = 8 (edges 0.64…15.36)
    BOTTOM_Y: 4.33,         // u — every layout's bottom row centre (bottom edge 4.08) …
    ROW_PITCH: 0.57,        // u — … rows 0.57 apart going up: a 7-row layout's top row centre is 7.75 (top edge 8.0)
    TOP_Y: 7.75,            // u — … = the highest a row can be. Band of centres 4.33…7.75 (DESIGN: y 4.3…8.0)
    HIT_COOLDOWN: 0.05,     // s — a block can't be damaged twice by one contact
    GEM_P: { block: 0.25, tough: 0.5, gem: 1, magnet: 0 },  // coin drop chance on break (chest always, compass block never)
    GEM_POP: 1.5,           // u/s — a coin pops up out of its block first (a visible little hop, ≈ 0.2 u)
    GEM_G: 6,               // u/s² — item gravity (their own, not the ball's) …
    GEM_FALL: 2.2,          // u/s — … with linear drag k = G/FALL = 2.7 /s → terminal 2.2 u/s (≈ 1.4 s from the lowest row)
    GEM_SWAY: [0.3, 0.6],   // u/s amplitude — gentle side-to-side flutter …
    GEM_SWAY_W: [1.8, 2.8], // rad/s — … with a ≈ 2.2–3.5 s period
    GEM_FLAP: [9, 11],      // rad/s — coin flip phase speed (≈ 1.6 flips/s; render: sin(flap) > 0 → face, else edge)
    GEM_WOB: 0.25,          // rad — coin rot wobble amplitude …
    GEM_WOB_W: [2.5, 4],    // rad/s — … and its speed (a tossed coin rocks a little as it tumbles)
    BUBBLE_FALL: 1.8,       // u/s — compass bubble terminal (k = G/1.8 = 3.3 /s): floatier than a coin
    BUBBLE_POP: 1.2,        // u/s — the bubble pops up a little too
    BUBBLE_SWAY: 0.5,       // u/s — wobble sway amplitude …
    BUBBLE_SWAY_W: 2.2,     // rad/s — … (wob = the phase, render squashes the bubble with it)
    CATCH_PAD: 0.25,        // u — items are caught in the box x ±(w/2 + 0.25), y CATCH_BOT … CATCH_TOP
    CATCH_BOT: 0.2,         // u
    CATCH_TOP: 1.8,         // u — top of Pip's sail + a little grace
    ITEM_LOST_Y: -0.3,      // u — an item below this is missed
    MAGNET_RANGE: 6,        // u — compass: items closer than this to Pip are pulled (≈ the lower half of the field)
    MAGNET_ACC: 14,         // u/s² — pull acceleration (≈ 6× item gravity, ≫ the item wind: wins clearly) …
    MAGNET_VMAX: 7,         // u/s — … speed cap while pulled (from 6 u away ≈ 1.1 s: you see it fly in)
    MAGNET_DRAG: 1.5,       // 1/s — drag while pulled: items home in instead of orbiting
    MAGNET_CY: 0.9,         // u — the pull aims at Pip's face (inside the catch box)
    MAGNET_WARN: 2,         // s — magnetWarn when this much is left (render blinks the glow)
    STICK_T: 1.5,           // s — a held ball lets go by itself after this
    STICK_MIN_T: 0.3,       // s — no holding during the compass's last 0.3 s (it would drop straight away)
    GEMS_PER_HEART: 10,     // coins — +1 heart every 10 caught
    HEARTS: 3, MAX_HEARTS: 5,
    ANTI_STALL: 3,          // s — no block hit for 3 s → launches solve their arc (wind included) toward the nearest block
    CLEAR_T: 2.5,           // s — the 'clear' phase = the sail transition
    OOPS_T: 1.0, CHEER_T: 0.8, CLEAR_CHEER_T: 2.5, // s — Pip face timers
    FACE_MOVE_V: 1.5,       // u/s — faster than this shows the left/right frame
    PTS: { brick: 10, combo: 5, gem: 25, clear: 100, clearHeart: 20 },
    COMBO_FROM: 3,          // the 3rd block before the ball comes back to Pip starts the +5 bonus
    // gBase (u/s², tempo 1): sail→apex time t = sqrt(2·H/g), launch vy = sqrt(2·g·H)
    //   easy 4.6 → 1.65 s, vy 7.6 u/s · normal 6.9 → 1.35 s, vy 9.3 u/s · hard 8.6 → 1.21 s, vy 10.4 u/s
    // windK: × ZONE_WIND.max. Drift over a full flight is 4·H·ax/g, so what a player feels is windK·max/gBase:
    //   easy 0.5/4.6 = 0.109·max, normal 1/6.9 = 0.145·max, hard 1.25/8.6 = 0.145·max (Easy ≈ 25 % gentler)
    DIFF: {
      easy:   { gBase: 4.6, paddleW: 4.2, netSaves: 16, magnetT: 12, windK: 0.55 },  // a 4–6-year-old: wide sail, slow arcs, a forgiving net
      normal: { gBase: 6.9, paddleW: 2.5, netSaves: 1, magnetT: 10, windK: 1 },
      hard:   { gBase: 8.6, paddleW: 2.1, netSaves: 0, magnetT: 8, windK: 1.25 }
    },
    TOUGH_LOOP: 0.15        // chance per round (max 0.45) that a 'b' block becomes tough on round ≥ 2
  };
  CONFIG.APEX_Y = CONFIG.PADDLE_Y + CONFIG.BALL_R + CONFIG.APEX_H;   // u — 7.87: the apex height of every launch

  var ZONES = ['beach', 'jungle', 'cliffs', 'frost'];
  /* per biome: max = strongest wind on Normal at tempo 1 (u/s², before DIFF.windK), every = [min, max] s between
   * changes (> WIND_WARN), calm = chance a change is a calm spell (never twice in a row). Tuned with tests/sim/hispeed.js
   * (docs/MECHANICS.md §1): Palm Beach gentle and slow-changing, Windy Cliffs the windiest and quickest to turn. */
  var ZONE_WIND = [
    { max: 0.45, every: [7, 10], calm: 0.3 },    // Palm Beach — gentle breezes (a full-flight drift ≤ 1.6 u on Normal)
    { max: 0.7,  every: [6, 9], calm: 0.25 },    // Jungle Cove — breezier
    { max: 0.93, every: [5, 8], calm: 0.15 },     // Windy Cliffs — the windiest island (≤ 3.4 u on Normal)
    { max: 0.85, every: [5, 7], calm: 0.2 }      // Frosty Isle — steady cold gusts, changing often
  ];

  // 'b' block (1 hit), 't' tough (2 hits), 'g' treasure chest (1 hit, always a coin), 'm' compass block (drops the compass)
  var LAYOUTS = [
    [ // Palm Beach — a palm tree: drooping fronds with coconuts, a curved trunk on a sand mound (34 blocks, no tough ones: for a 6-year-old on Easy)
      '.bbb..bbb.',
      'bbgbbbbmbb',
      'b..bbbb..b',
      '...gbbm...',
      '....bb....',
      '.....bb...',
      '...bbbbb..'
    ],
    [ // Jungle Cove — a treasure chest: domed lid, coins peeking, an iron band with the lock, the box on little feet (38 blocks)
      '..bbbbbb..',
      '.bbgbbgbb.',
      '.tbbmmbbt.',
      '.bbbbbbbb.',
      '.bb.bb.bb.',
      '.t......t.'
    ],
    [ // Windy Cliffs — a lighthouse: cap, lamp room with light beams, gallery, tower, the cliff it stands on (34 blocks)
      '....tt....',
      'bb.bgbb.bb',
      '...bbbb...',
      '....bb....',
      '...bmbb...',
      '...bbbb...',
      'bbbbgbmbbb'
    ],
    [ // Frosty Isle — a pirate ship: pennant, a big sail on the mast, the deck with portholes, the hull (35 blocks)
      '.....b....',
      '....bbb...',
      '...bbgbb..',
      '..bbbbbbb.',
      '.....b....',
      'bbbmbbbmbb',
      '.tbbgbbbt.'
    ]
  ];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function sgn(v) { return v < 0 ? -1 : 1; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }

  function World(opts) {
    opts = opts || {};
    this.seed = opts.seed === undefined ? 1 : opts.seed;
    this.difficulty = CONFIG.DIFF[opts.difficulty] ? opts.difficulty : 'easy';
    this.startLevel = M.max(0, opts.level | 0);
    this.reset();
  }
  World.CONFIG = CONFIG;
  World.LAYOUTS = LAYOUTS;
  World.ZONES = ZONES;
  World.ZONE_WIND = ZONE_WIND;
  World.smooth = smooth;

  World.prototype.reset = function () {
    var D = CONFIG.DIFF[this.difficulty];
    this.D = D;
    this.rng = new PWT.RNG(this.seed);
    this.time = 0; this.alpha = 0; this.acc = 0;
    this.events = [];
    this.score = 0; this.hearts = CONFIG.HEARTS; this.maxHearts = CONFIG.MAX_HEARTS;
    this.gemCount = 0; this.combo = 0;
    this.stats = { bricks: 0, gems: 0, gemsMissed: 0, magnets: 0, magnetsMissed: 0, catches: 0, lost: 0, serves: 0,
      paddleHits: 0, netSaves: 0, maxCombo: 0, zoneTimes: [], windChanges: 0 };
    this.paddle = { x: 8, px: 8, y: CONFIG.PADDLE_Y, w: D.paddleW, vx: 0, target: null, cheer: 0, oops: 0, squash: 0,
      face: 'idle' };
    this.magnet = { t: 0, max: D.magnetT };
    this.keyDir = 0;
    this._id = 1;
    this.level = this.startLevel;
    this.wind = null;               // the first biome starts at its first wind (nothing to ease from)
    this._wLastDir = 0; this._wu = 0; this._wuFrom = 0; this._wuPending = null;
    this._startZone();
    this._emitWindStart();
  };

  // ---------------- tempo + gravity ----------------
  World.prototype._loopK = function () { return M.min(this.loop, CONFIG.LOOP_CAP); };
  /** tempo s: biome/round ramp × rally ramp (per life) */
  World.prototype._tempo = function () {
    var C = CONFIG, ramp = M.min(C.SPEED_HIT_CAP, C.SPEED_HIT_STEP * M.floor(this.lifeHits / C.SPEED_HITS));
    return (1 + C.SPEED_ZONE * this.zone + C.SPEED_ROUND * this._loopK()) * (1 + ramp);
  };
  /** refresh g (and the wind's scale) from the tempo: after a rally-ramp step or a lost ball */
  World.prototype._updateGravity = function () {
    var s = this._tempo();
    this.gravity.g = this.D.gBase * s * s;
    if (this.wind) this._windRefresh();
  };
  World.prototype._levelUp = function () {
    this._emit({ type: 'levelUp', level: this.level, zone: this.zone, loop: this.loop });
    this._emitWindStart();
  };

  // ---------------- the wind ----------------
  /** u/s² for a wind fraction of 1 right now: biome max · difficulty factor · tempo² */
  World.prototype._windScale = function () {
    var s = this._tempo(); return ZONE_WIND[this.zone].max * this.D.windK * s * s;
  };
  World.prototype._windLabel = function (u) {
    var a = M.abs(u); return a < 1e-9 ? 'calm' : a >= CONFIG.WIND_GUST - 1e-9 ? 'gust' : 'breeze';
  };
  World.prototype._windInterval = function () {
    var e = ZONE_WIND[this.zone].every; return this.rng.range(e[0], e[1]);
  };
  /** roll the next wind fraction (−1…1; 0 = calm) after `last` (and the last side that blew, lastDir) */
  World.prototype._rollWind = function () {
    var C = CONFIG, Z = ZONE_WIND[this.zone], r = this.rng, last = this._wu;
    if (last !== 0 && r.chance(Z.calm)) return 0;               // a calm spell — never two in a row
    var dir = this._wLastDir ? (r.chance(C.WIND_SAME) ? this._wLastDir : -this._wLastDir) : r.sign();
    return dir * r.range(C.WIND_MIN, 1);
  };
  /** recompute the absolute wind fields from the fractions (the scale follows the tempo) */
  World.prototype._windRefresh = function () {
    var w = this.wind, k = this._windScale();
    w.target = this._wu * k; w.from = this._wuFrom * k;
    w.ax = w.from + (w.target - w.from) * smooth(w.easeT / CONFIG.WIND_EASE);
    w.dir = M.abs(this._wu) < 1e-9 ? 0 : sgn(this._wu);
    w.label = this._windLabel(this._wu);
    if (this._wuPending !== null) w.pending = { ax: this._wuPending * k, dir: M.abs(this._wuPending) < 1e-9 ? 0 : sgn(this._wuPending),
      label: this._windLabel(this._wuPending) };
    else w.pending = null;
  };
  /** the biome's first wind: level 0 starts calm; any other biome rolls a fresh (never calm) wind. After a biome
   *  change ax eases from what was blowing before (prevAx) to it; a fresh game starts at it (nothing to ease from). */
  World.prototype._startWind = function (prevAx) {
    var k = this._windScale();
    this._wuPending = null;
    this._wu = 0;                                   // so the roll below is never a calm spell
    if (this.level !== 0) this._wu = this._rollWind();
    if (this._wu !== 0) this._wLastDir = sgn(this._wu);
    this.wind = { ax: 0, target: 0, from: 0, easeT: CONFIG.WIND_EASE, dir: 0, label: 'calm', next: this._windInterval(), pending: null };
    if (prevAx !== null && prevAx !== undefined) { this._wuFrom = k > 0 ? prevAx / k : 0; this.wind.easeT = 0; }
    else this._wuFrom = this._wu;
    this._windRefresh();
  };
  World.prototype._emitWindStart = function () {
    var w = this.wind;
    this._emit({ type: 'wind', ax: w.target, dir: w.dir, label: w.label, zone: this.zone, start: true });
  };
  /** advance the wind clock and the ease by h seconds (only in 'serve' and 'play') */
  World.prototype._stepWind = function (h) {
    var C = CONFIG, w = this.wind;
    if (w.easeT < C.WIND_EASE) w.easeT = M.min(C.WIND_EASE, w.easeT + h);
    var before = w.next;
    w.next -= h;
    if (before > C.WIND_WARN && w.next <= C.WIND_WARN && this._wuPending === null) {
      this._wuPending = this._rollWind();
      this._windRefresh();
      var p = w.pending;
      this._emit({ type: 'windWarn', ax: p.ax, dir: p.dir, label: p.label, in: C.WIND_WARN, zone: this.zone });
    }
    if (w.next <= 0) {
      if (this._wuPending === null) this._wuPending = this._rollWind();
      var k = this._windScale();
      this._wuFrom = k > 0 ? w.ax / k : 0;                     // ease from wherever ax is now (even mid-ease)
      this._wu = this._wuPending; this._wuPending = null;
      if (this._wu !== 0) this._wLastDir = sgn(this._wu);
      w.easeT = 0;
      w.next += this._windInterval();
      this.stats.windChanges++;
      this._windRefresh();
      this._emit({ type: 'wind', ax: w.target, dir: w.dir, label: w.label, zone: this.zone, start: false });
      return;
    }
    this._windRefresh();
  };
  /** test hook: the wind is ax (u/s²) at once — from = target = ax, the ease done, the next change a full interval away */
  World.prototype.debugWind = function (ax) {
    var k = this._windScale(), w = this.wind;
    this._wu = k > 0 ? (+ax || 0) / k : 0; this._wuFrom = this._wu; this._wuPending = null;
    if (this._wu !== 0) this._wLastDir = sgn(this._wu);
    w.easeT = CONFIG.WIND_EASE; w.next = ZONE_WIND[this.zone].every[1];
    this._windRefresh();
    w.ax = w.target = w.from = +ax || 0;   // exact, no round-off through the fraction
  };

  World.prototype._buildBricks = function () {
    var L = LAYOUTS[this.zone], C = CONFIG, list = [];
    var toughP = this.loop >= 1 ? M.min(0.45, C.TOUGH_LOOP * this._loopK()) : 0;
    var pitchX = C.BRICK_W + C.GAP_X;
    for (var r = 0; r < L.length; r++) {
      for (var c = 0; c < C.COLS; c++) {
        var ch = L[r].charAt(c);
        if (ch === '.' || !ch) continue;
        var kind = ch === 't' ? 'tough' : ch === 'g' ? 'gem' : ch === 'm' ? 'magnet' : 'block';
        if (kind === 'block' && toughP > 0 && this.rng.chance(toughP)) kind = 'tough';
        var hp = kind === 'tough' ? 2 : 1;
        list.push({ id: this._id++, x: C.FIELD_W / 2 + (c - (C.COLS - 1) / 2) * pitchX, y: C.BOTTOM_Y + (L.length - 1 - r) * C.ROW_PITCH,
          w: C.BRICK_W, h: C.BRICK_H, hp: hp, maxHp: hp, kind: kind, alive: true, hitT: 99, row: r, col: c });
      }
    }
    this.bricks = list;
  };

  World.prototype._startZone = function () {
    this.zone = this.level % 4; this.loop = M.floor(this.level / 4);
    this._buildBricks();
    this.gems = []; this.powerups = [];
    this.net = { saves: this.D.netSaves };
    this.zoneT = 0; this.noBrickT = 0; this.lifeHits = 0; this.combo = 0;
    var prevAx = this.wind ? this.wind.ax : null;
    this.wind = null;
    this.gravity = { g: 0 };
    this._updateGravity();
    this._startWind(prevAx);
    this._toServe();
  };

  World.prototype._reach = function () { return this.paddle.w / 2 + CONFIG.BALL_R; };
  World.prototype._serveX = function (off) {
    var r = CONFIG.BALL_R; return clamp(this.paddle.x + off, r, CONFIG.FIELD_W - r);
  };

  World.prototype._toServe = function () {
    this.phase = 'serve'; this.serveT = 0; this.combo = 0;
    var r = CONFIG.BALL_R, y = CONFIG.PADDLE_Y + r;
    // pre-roll the serve offset now, so previewArc() shows exactly the arc serve() will fly
    var off = this.rng.sign() * this.rng.range(CONFIG.SERVE_OFF[0], CONFIG.SERVE_OFF[1]) * this._reach();
    var x = this._serveX(off);
    this.ball = { x: x, y: y, px: x, py: y, vx: 0, vy: 0, r: r, speed: 0, onPaddle: true, stuck: false, stuckT: 0,
      stuckOff: off, spin: 0 };
    var v = this._launch(x, y, off / this._reach(), 0, false);
    this.ball.speed = M.sqrt(v.vx * v.vx + v.vy * v.vy);
  };

  World.prototype._emit = function (e) { this.events.push(e); };
  World.prototype.drainEvents = function () { var e = this.events; this.events = []; return e; };
  World.prototype.bricksLeft = function () {
    var n = 0; for (var i = 0; i < this.bricks.length; i++) if (this.bricks[i].alive) n++; return n;
  };

  // ---------------- launching ----------------
  /* The one launch rule (sail bounce, serve, release, net): from (x0, y0) with hit offset offN (−1…1) and the sail's
   * velocity pvx. vy reaches APEX_Y exactly; vx = (offN + nudge)·tan(MAX_ANGLE)·vy. With `steer` and a stall going on
   * (no block hit for ANTI_STALL s), vx is blended toward the ballistic solution (wind included) that hits the nearest block. */
  World.prototype._launch = function (x0, y0, offN, pvx, steer) {
    var C = CONFIG, g = this.gravity.g;
    var vy = M.sqrt(2 * g * M.max(0.5, C.APEX_Y - y0));
    var o = clamp(offN + clamp(pvx * C.NUDGE_K, -C.NUDGE_MAX, C.NUDGE_MAX), -1, 1);
    var vxMax = M.tan(C.MAX_ANGLE * DEG) * vy, vx = o * vxMax;
    if (steer && this.noBrickT > C.ANTI_STALL) {   // 50 % at ANTI_STALL, growing to 100 % at 2×
      var t = this._stallVx(x0, y0, vy, vxMax);
      var kk = M.min(1, 0.5 + 0.5 * (this.noBrickT - C.ANTI_STALL) / C.ANTI_STALL);
      if (t !== null) vx = (1 - kk) * vx + kk * t;
    }
    return { vx: vx, vy: vy };
  };

  /* Anti-stall: the vx (|vx| ≤ vxMax) whose arc from (x0, y0) with launch vy meets the nearest block, in the current
   * wind: x(t) = x0 + vx·t + ax·t²/2 → vx = (X − x0 − ax·t²/2)/t. First choice: its underside on the way UP
   * (y = bottom edge): t = (vy − sqrt(vy² − 2g·dy))/g. Second: its top on the way DOWN (y = top edge + r):
   * t = (vy + sqrt(…))/g — a much longer reach. Each is tried directly and banked off either wall (mirror image; with
   * wind the mirror is approximate — the blend and the next try absorb it), smallest |vx| wins. Nearest = smallest
   * |dx| + 0.3·dy among blocks that have a solution. None at all: a deterministic 30–90 % of vxMax toward the
   * nearest block (varies per hit, no orbit lock). */
  World.prototype._stallVx = function (x0, y0, vy, vxMax) {
    var C = CONFIG, g = this.gravity.g, ax = this.wind.ax, r = C.BALL_R, best = null, bd = 1e9, near = null, nd = 1e9;
    var solve = function (k, ty, up) {
      var dy = ty - y0, disc = vy * vy - 2 * g * dy;
      if (disc < 0 || (up && dy <= 0)) return null;
      var t = (vy + (up ? -1 : 1) * M.sqrt(disc)) / g;
      if (t <= 1e-3) return null;
      var cands = [k.x, 2 * (C.FIELD_W - r) - k.x, 2 * r - k.x], vb = null;
      for (var j = 0; j < 3; j++) {
        var vx = (cands[j] - x0 - 0.5 * ax * t * t) / t;
        if (M.abs(vx) <= vxMax && (vb === null || M.abs(vx) < M.abs(vb))) vb = vx;
      }
      return vb;
    };
    for (var i = 0; i < this.bricks.length; i++) {
      var k = this.bricks[i];
      if (!k.alive) continue;
      var d = M.abs(k.x - x0) + 0.3 * (k.y - y0);
      if (d < nd) { nd = d; near = k; }
      if (d >= bd) continue;
      var v = solve(k, k.y - k.h / 2, true);
      if (v === null) v = solve(k, k.y + k.h / 2 + r, false);
      if (v !== null) { bd = d; best = v; }
    }
    if (best !== null) return best;
    if (!near) return null;
    var hsh = M.sin((this.stats.paddleHits + 1) * 12.9898 + this.stats.serves * 78.233) * 43758.5453;
    return sgn(near.x - x0) * (0.3 + 0.6 * (hsh - M.floor(hsh))) * vxMax;
  };

  /** the dotted-arc guide: points every 0.05 s of the launch at offset `off` (u from the paddle centre; default
   *  ball.stuckOff = the pending serve / held release) from paddle x `px` (default the paddle's x), bent by the
   *  CURRENT wind.ax, until the first wall/ceiling/brick contact (that contact point is the last point) or maxT
   *  (default 1.6 s). Pure. */
  World.prototype.previewArc = function (off, maxT, px) {
    var C = CONFIG, p = this.paddle, b = this.ball, r = C.BALL_R;
    if (off === undefined || off === null) off = b ? b.stuckOff : 0;
    maxT = maxT === undefined || maxT === null ? 1.6 : maxT;
    var x0 = clamp((px === undefined || px === null ? p.x : px) + off, r, C.FIELD_W - r), y0 = C.PADDLE_Y + r;
    var steer = this.phase !== 'serve';             // serve() never steers; sail bounces and releases do
    var v = this._launch(x0, y0, clamp(off / this._reach(), -1, 1), p.vx, steer);
    var g = this.gravity.g, ax = this.wind.ax, pts = [{ x: x0, y: y0 }], DT = 1 / 240, self = this;
    var at = function (t) { return { x: x0 + v.vx * t + 0.5 * ax * t * t, y: y0 + v.vy * t - 0.5 * g * t * t }; };
    var alive = [];
    for (var i = 0; i < this.bricks.length; i++) if (this.bricks[i].alive) alive.push(this.bricks[i]);
    var hit = function (q) {
      if (q.x < r || q.x > C.FIELD_W - r || q.y > C.CEIL - r) return true;
      return self._overlapAny(q.x, q.y, alive);
    };
    var nextS = 0.05, t0 = 0;
    for (var t = DT; t <= maxT + 1e-9; t += DT) {
      var q = at(t);
      if (hit(q)) {                                 // bisect for the contact time
        var lo = t0, hi = t;
        for (var it = 0; it < 14; it++) { var mid = (lo + hi) / 2; if (hit(at(mid))) hi = mid; else lo = mid; }
        while (nextS < lo - 1e-9) { pts.push(at(nextS)); nextS += 0.05; }
        pts.push(at(lo));
        return pts;
      }
      while (nextS <= t + 1e-9) { pts.push(at(nextS)); nextS += 0.05; }
      t0 = t;
    }
    return pts;
  };
  World.prototype._overlapAny = function (x, y, list) {
    var r = CONFIG.BALL_R;
    for (var i = 0; i < list.length; i++) {
      var k = list[i], hw = k.w / 2, hh = k.h / 2;
      if (M.abs(x - k.x) > hw + r || M.abs(y - k.y) > hh + r) continue;
      var dx = x - clamp(x, k.x - hw, k.x + hw), dy = y - clamp(y, k.y - hh, k.y + hh);
      if (dx * dx + dy * dy < r * r) return true;
    }
    return false;
  };

  // ---------------- input ----------------
  World.prototype.setPaddleTarget = function (x) {
    var hw = this.paddle.w / 2;
    this.paddle.target = clamp(+x, hw, CONFIG.FIELD_W - hw);
    this.keyDir = 0;
  };
  World.prototype.movePaddle = function (dir) {
    dir = dir > 0 ? 1 : dir < 0 ? -1 : 0;
    if (dir !== 0) this.paddle.target = null;   // keys take over from the pointer
    this.keyDir = dir;
  };
  /** serve during 'serve', or let go of a held ball during 'play'; true if the ball launched */
  World.prototype.serve = function () {
    if (this.phase === 'play' && this.ball && this.ball.stuck) { this._release(false); return true; }
    if (this.phase !== 'serve') return false;
    var b = this.ball, p = this.paddle;
    b.x = this._serveX(b.stuckOff); b.y = CONFIG.PADDLE_Y + b.r;
    var v = this._launch(b.x, b.y, clamp(b.stuckOff / this._reach(), -1, 1), p.vx, false);
    b.vx = v.vx; b.vy = v.vy; b.speed = M.sqrt(v.vx * v.vx + v.vy * v.vy);
    b.onPaddle = false;
    this.phase = 'play';
    this.stats.serves++;
    this._emit({ type: 'serve', x: b.x });
    return true;
  };

  /** launch a held ball from where it sits, with the arc for its offset (+ the sail's nudge, + anti-stall steering) */
  World.prototype._release = function (auto) {
    var b = this.ball, p = this.paddle;
    if (!b || !b.stuck) return;
    b.x = this._serveX(b.stuckOff); b.y = CONFIG.PADDLE_Y + b.r;
    // the stall clock keeps running through a hold, and a release during a stall is steered
    var v = this._launch(b.x, b.y, clamp(b.stuckOff / this._reach(), -1, 1), p.vx, true);
    b.vx = v.vx; b.vy = v.vy; b.speed = M.sqrt(v.vx * v.vx + v.vy * v.vy);
    b.stuck = false; b.onPaddle = false; b.stuckT = 0;
    this._emit({ type: 'release', x: b.x, y: b.y, auto: !!auto });
  };

  // ---------------- test hooks ----------------
  World.prototype.gotoLevel = function (i) {
    this.level = M.max(0, i | 0);
    this._startZone();
    this._levelUp();
  };
  World.prototype.debugClear = function (leave) {
    leave = leave === undefined ? 1 : leave;
    var alive = this.bricks.filter(function (b) { return b.alive; });
    for (var i = 0; i < alive.length - leave; i++) alive[i].alive = false;
    if (this.bricksLeft() === 0 && this.phase === 'play') this._zoneClear();   // clearBricks(0) must not soft-lock the biome
  };
  World.prototype.debugMagnet = function () { this._magnetOn(this.paddle.x, CONFIG.PADDLE_Y); };
  World.prototype.debugDrop = function (kind) {
    var x = this.paddle.x, y = 4.5;
    if (kind === 'magnet') this._spawnBubble(x, y); else this._spawnGem(x, y);
  };

  // ---------------- simulation ----------------
  World.prototype.update = function (dt) {
    dt = clamp(+dt || 0, 0, 0.25);
    var H = CONFIG.STEP;
    this.acc += dt;
    while (this.acc >= H - 1e-9) { this._step(H); this.acc -= H; }
    if (this.acc < 0) this.acc = 0;
    this.alpha = clamp(this.acc / H, 0, 1);
  };

  World.prototype._step = function (h) {
    this.time += h;
    var p = this.paddle, b = this.ball, i;
    p.px = p.x;
    if (b) { b.px = b.x; b.py = b.y; }
    for (i = 0; i < this.gems.length; i++) { this.gems[i].px = this.gems[i].x; this.gems[i].py = this.gems[i].y; }
    for (i = 0; i < this.powerups.length; i++) { this.powerups[i].px = this.powerups[i].x; this.powerups[i].py = this.powerups[i].y; }
    for (i = 0; i < this.bricks.length; i++) this.bricks[i].hitT += h;

    if (this.phase === 'serve' || this.phase === 'play') this._stepWind(h);   // the wind clock pauses in clear / over
    this._stepPaddle(h);
    this._stepMagnet(h);
    this._stepItems(h);

    if (this.phase === 'serve') {
      b = this.ball;
      b.x = this._serveX(b.stuckOff); b.y = CONFIG.PADDLE_Y + b.r; b.px = M.max(b.r, M.min(CONFIG.FIELD_W - b.r, p.px + b.stuckOff)); b.py = b.y;
      this.serveT += h; this.zoneT += h;
      if (this.serveT >= CONFIG.AUTO_SERVE) this.serve();
    } else if (this.phase === 'play') {
      this.zoneT += h;
      b = this.ball;
      if (b.stuck) {
        b.x = this._serveX(b.stuckOff); b.y = CONFIG.PADDLE_Y + b.r;
        b.stuckT -= h;
        if (b.stuckT <= 0) this._release(true);
      } else {
        this.noBrickT += h;
        this._stepBall(h);
      }
    } else if (this.phase === 'clear') {
      this.clearT -= h;
      if (this.clearT <= 0) {
        this.level++;
        this._startZone();
        this._levelUp();
      }
    }
    this._updateFace();
  };

  World.prototype._stepPaddle = function (h) {
    var C = CONFIG, p = this.paddle, vmax = C.PADDLE_SPEED;
    if (p.target !== null && p.target !== undefined) {
      var w = C.PADDLE_OMEGA;
      p.vx += (w * w * (p.target - p.x) - 2 * w * p.vx) * h;   // critically damped spring (semi-implicit Euler)
    } else {
      p.vx += (this.keyDir * vmax - p.vx) * M.min(1, C.KEY_RESP * h);
    }
    p.vx = clamp(p.vx, -vmax, vmax);
    p.x += p.vx * h;
    var hw = p.w / 2;
    if (p.x < hw) { p.x = hw; if (p.vx < 0) p.vx = 0; }
    if (p.x > C.FIELD_W - hw) { p.x = C.FIELD_W - hw; if (p.vx > 0) p.vx = 0; }
    if (p.cheer > 0) p.cheer = M.max(0, p.cheer - h);
    if (p.oops > 0) p.oops = M.max(0, p.oops - h);
    if (p.squash > 0) { p.squash *= M.exp(-C.SQUASH_RATE * h); if (p.squash < 0.005) p.squash = 0; }
  };

  World.prototype._updateFace = function () {
    var p = this.paddle;
    p.face = p.oops > 0 ? 'oops' : p.cheer > 0 ? 'cheer' : this.magnet.t > 0 ? 'magnet'
      : p.vx < -CONFIG.FACE_MOVE_V ? 'left' : p.vx > CONFIG.FACE_MOVE_V ? 'right' : 'idle';
  };

  // ---------------- compass (internally: magnet) ----------------
  World.prototype._magnetOn = function (x, y) {
    var m = this.magnet;
    m.max = this.D.magnetT; m.t = m.max; m.warned = false;
    this._emit({ type: 'magnetGet', x: x, y: y, t: m.t });
  };
  World.prototype._stepMagnet = function (h) {
    var m = this.magnet, C = CONFIG;
    if (m.t <= 0) return;
    if (this.phase === 'over') { m.t = 0; return; }
    var before = m.t;
    m.t = M.max(0, m.t - h);
    if (before > C.MAGNET_WARN && m.t <= C.MAGNET_WARN) this._emit({ type: 'magnetWarn' });
    if (m.t <= 0) {
      this._emit({ type: 'magnetEnd' });
      if (this.ball && this.ball.stuck) this._release(true);   // never leave the ball held
    }
  };

  // ---------------- coins (gems) + compass bubbles ----------------
  World.prototype._spawnGem = function (x, y) {
    var C = CONFIG, r = this.rng;
    var g = { id: this._id++, x: x, y: y, px: x, py: y, vx: 0, vy: C.GEM_POP, rot: 0,
      color: r.int(0, 2), pulled: false, age: 0,
      swayA: r.range(C.GEM_SWAY[0], C.GEM_SWAY[1]), swayW: r.range(C.GEM_SWAY_W[0], C.GEM_SWAY_W[1]),
      ph: r.range(0, 6.283), swayK: 1, fall: C.GEM_FALL,
      flap: r.range(0, 6.283), flapW: r.range(C.GEM_FLAP[0], C.GEM_FLAP[1]),
      wobW: r.range(C.GEM_WOB_W[0], C.GEM_WOB_W[1]), wobPh: r.range(0, 6.283) };
    g.rot = C.GEM_WOB * M.sin(g.wobPh);
    this.gems.push(g);
    this._emit({ type: 'gemSpawn', id: g.id, x: x, y: y, color: g.color });
  };
  World.prototype._spawnBubble = function (x, y) {
    var C = CONFIG, r = this.rng;
    var u = { id: this._id++, x: x, y: y, px: x, py: y, vx: 0, vy: C.BUBBLE_POP, wob: r.range(0, 6.283), age: 0,
      swayA: C.BUBBLE_SWAY, swayW: C.BUBBLE_SWAY_W, ph: r.range(0, 6.283), swayK: 1, fall: C.BUBBLE_FALL, pulled: false };
    this.powerups.push(u);
    this._emit({ type: 'magnetSpawn', id: u.id, x: x, y: y });
  };

  /** one item step: own gravity + linear drag to its terminal speed + the wind's push + a sway; or the compass's pull */
  World.prototype._moveItem = function (it, h) {
    var C = CONFIG, p = this.paddle, k = C.GEM_G / it.fall, wa = C.ITEM_WIND_K * this.wind.ax;
    it.age += h;
    var pulled = false;
    if (this.magnet.t > 0 && this.phase !== 'over') {
      var dx = p.x - it.x, dy = C.MAGNET_CY - it.y, d = M.sqrt(dx * dx + dy * dy);
      if (d < C.MAGNET_RANGE && d > 1e-6) {
        pulled = true;
        it.vx += (C.MAGNET_ACC * dx / d + wa - C.MAGNET_DRAG * it.vx) * h;
        it.vy += (C.MAGNET_ACC * dy / d - C.MAGNET_DRAG * it.vy) * h;
        var s = M.sqrt(it.vx * it.vx + it.vy * it.vy);
        if (s > C.MAGNET_VMAX) { it.vx *= C.MAGNET_VMAX / s; it.vy *= C.MAGNET_VMAX / s; }
      }
    }
    if (!pulled) {
      it.vy += (-C.GEM_G - k * it.vy) * h;     // gravity + drag → terminal −fall
      it.vx += (wa - k * it.vx) * h;           // the wind pushes, drag holds it to a drift of wa/k
    }
    it.pulled = pulled;
    it.swayK = clamp(it.swayK + (pulled ? -4 : 2) * h, 0, 1);   // the sway fades out while pulled and back in after
    var sway = it.swayK * it.swayA * M.sin(it.swayW * it.age + it.ph);
    it.x = clamp(it.x + (it.vx + sway) * h, 0.3, C.FIELD_W - 0.3);
    if ((it.x <= 0.3 && it.vx < 0) || (it.x >= C.FIELD_W - 0.3 && it.vx > 0)) it.vx = 0;   // resting against a wall
    it.y += it.vy * h;
  };

  World.prototype._inCatch = function (it) {
    var C = CONFIG, p = this.paddle;
    return M.abs(it.x - p.x) <= p.w / 2 + C.CATCH_PAD && it.y >= C.CATCH_BOT && it.y <= C.CATCH_TOP && this.phase !== 'over';
  };

  World.prototype._stepItems = function (h) {
    var C = CONFIG, p = this.paddle, i;
    for (i = this.gems.length - 1; i >= 0; i--) {
      var g = this.gems[i];
      this._moveItem(g, h);
      g.rot = C.GEM_WOB * M.sin(g.wobW * g.age + g.wobPh) + 0.15 * clamp(g.vx, -1, 1);   // rocks, leans with its drift
      g.flap = (g.flap + g.flapW * h * (g.pulled ? 1.4 : 1)) % (2 * M.PI);
      if (this._inCatch(g)) {
        this.gems.splice(i, 1);
        this.gemCount++; this.stats.gems++;
        this._addScore(C.PTS.gem);
        p.cheer = M.max(p.cheer, C.CHEER_T);
        this._emit({ type: 'gemCatch', x: g.x, y: g.y, pts: C.PTS.gem, count: this.gemCount, color: g.color });
        if (this.gemCount % C.GEMS_PER_HEART === 0) this._gainHeart('gems');
        continue;
      }
      if (g.y < C.ITEM_LOST_Y) {
        this.gems.splice(i, 1);
        this.stats.gemsMissed++;
        this._emit({ type: 'gemMiss', x: g.x });
      }
    }
    for (i = this.powerups.length - 1; i >= 0; i--) {
      var u = this.powerups[i];
      this._moveItem(u, h);
      u.wob += h * 5;
      if (this._inCatch(u)) {
        this.powerups.splice(i, 1);
        this.stats.magnets++;
        this._magnetOn(u.x, u.y);
        continue;
      }
      if (u.y < C.ITEM_LOST_Y) {
        this.powerups.splice(i, 1);
        this.stats.magnetsMissed++;
        this._emit({ type: 'magnetMiss', x: u.x });
      }
    }
  };

  World.prototype._gainHeart = function (why) {
    if (this.hearts >= this.maxHearts) return;
    this.hearts++;
    this._emit({ type: 'heartGain', hearts: this.hearts, why: why });
  };
  World.prototype._addScore = function (n) { this.score += n; };

  // ---------------- the beach ball ----------------
  World.prototype._capSpeed = function (b) {
    var s = M.sqrt(b.vx * b.vx + b.vy * b.vy);
    if (s > CONFIG.V_MAX) { b.vx *= CONFIG.V_MAX / s; b.vy *= CONFIG.V_MAX / s; }
  };

  World.prototype._stepBall = function (h) {
    var C = CONFIG, b = this.ball, g = this.gravity.g, ax = this.wind.ax;
    var sp = M.sqrt(b.vx * b.vx + b.vy * b.vy) + (g + M.abs(ax)) * h;
    var n = M.max(1, M.ceil(sp * h / C.MICRO)), hh = h / n;
    for (var k = 0; k < n && this.phase === 'play' && !b.stuck; k++) {
      var ox = b.x, oy = b.y;
      b.x += b.vx * hh + 0.5 * ax * hh * hh;    // exact constant-acceleration step (wind sideways, gravity down)
      b.vx += ax * hh;
      b.y += b.vy * hh - 0.5 * g * hh * hh;
      b.vy -= g * hh;
      b.spin += b.vx * hh * 2.5;
      this._collideWalls(b);
      this._collideBricks(b);
      if (this.phase !== 'play') return;
      this._collidePaddle(b, ox, oy);
      if (b.stuck) return;
      this._checkLost(b);
      if (this.phase !== 'play' || !this.ball || this.ball.onPaddle) return;
    }
    this._capSpeed(b);
    b.speed = M.sqrt(b.vx * b.vx + b.vy * b.vy);
  };

  World.prototype._collideWalls = function (b) {
    var C = CONFIG, r = b.r;
    if (b.x < r && b.vx < 0) { b.x = 2 * r - b.x; b.vx = -b.vx; this._emit({ type: 'wall', x: 0, y: b.y, side: 'left' }); }
    if (b.x > C.FIELD_W - r && b.vx > 0) { b.x = 2 * (C.FIELD_W - r) - b.x; b.vx = -b.vx; this._emit({ type: 'wall', x: C.FIELD_W, y: b.y, side: 'right' }); }
    b.x = clamp(b.x, r, C.FIELD_W - r);         // a ball pinned to a wall by the wind stays in the field
    if (b.y > C.CEIL - r && b.vy > 0) { b.y = 2 * (C.CEIL - r) - b.y; b.vy = -b.vy; this._emit({ type: 'wall', x: b.x, y: C.CEIL, side: 'top' }); }
  };

  World.prototype._collideBricks = function (b) {
    var r = b.r, best = null, bestAxis = 0, bestPen = 0, bestD = 1e9, hits = [];
    for (var i = 0; i < this.bricks.length; i++) {
      var k = this.bricks[i];
      if (!k.alive) continue;
      var hw = k.w / 2, hh = k.h / 2;
      var dxc = b.x - k.x, dyc = b.y - k.y;
      if (M.abs(dxc) > hw + r || M.abs(dyc) > hh + r) continue;
      var qx = clamp(b.x, k.x - hw, k.x + hw), qy = clamp(b.y, k.y - hh, k.y + hh);
      var dx = b.x - qx, dy = b.y - qy, d2 = dx * dx + dy * dy;
      if (d2 >= r * r) continue;
      var penX = hw + r - M.abs(dxc), penY = hh + r - M.abs(dyc);
      var intoX = b.vx * dxc < 0, intoY = b.vy * dyc < 0;
      if (!intoX && !intoY) continue;           // already leaving this one
      var axis;                                  // 0 = x, 1 = y: least penetration, among the axes we move into
      if (intoX && intoY) axis = penX < penY ? 0 : 1;
      else axis = intoX ? 0 : 1;
      hits.push(k);
      if (d2 < bestD) { bestD = d2; best = k; bestAxis = axis; bestPen = axis === 0 ? penX : penY; }
    }
    if (!best) return;
    if (bestAxis === 0) { var sx = sgn(b.x - best.x); b.vx = sx * M.abs(b.vx); b.x += sx * bestPen; }
    else {
      var sy = sgn(b.y - best.y); b.vy = sy * M.abs(b.vy); b.y += sy * bestPen;
      if (sy > 0 && b.vy < CONFIG.MIN_TOP_VY) b.vy = CONFIG.MIN_TOP_VY;   // never rest on a block top
    }
    this._capSpeed(b);
    for (var j = 0; j < hits.length; j++) this._hitBrick(hits[j]);
  };

  World.prototype._hitBrick = function (k) {
    var C = CONFIG;
    if (k.hitT < C.HIT_COOLDOWN || !k.alive) return;
    k.hitT = 0; k.hp--;
    this.noBrickT = 0;
    this.combo++;
    if (this.combo > this.stats.maxCombo) this.stats.maxCombo = this.combo;
    var pts = C.PTS.brick + (this.combo >= C.COMBO_FROM ? C.PTS.combo : 0);
    this._addScore(pts);
    var broken = k.hp <= 0;
    if (broken) { k.alive = false; this.stats.bricks++; }
    this._emit({ type: 'brick', id: k.id, x: k.x, y: k.y, kind: k.kind, broken: broken, hp: M.max(0, k.hp), pts: pts,
      combo: this.combo, zone: this.zone });
    var c = this.combo;
    if (c === 3 || c === 5 || (c >= 8 && c % 4 === 0)) this._emit({ type: 'combo', n: c });
    if (broken) {
      if (k.kind === 'magnet') this._spawnBubble(k.x, k.y);
      else if (this.rng.chance(C.GEM_P[k.kind])) this._spawnGem(k.x, k.y);
      if (this.bricksLeft() === 0) this._zoneClear();
    }
  };

  World.prototype._zoneClear = function () {
    var C = CONFIG;
    var pts = C.PTS.clear + C.PTS.clearHeart * this.hearts;
    this._addScore(pts);
    this.stats.zoneTimes.push(+this.zoneT.toFixed(3));
    this._emit({ type: 'levelClear', zone: this.zone, pts: pts, time: this.zoneT });
    this._gainHeart('zone');
    this.phase = 'clear'; this.clearT = C.CLEAR_T; this.ball = null; this.combo = 0;
    this.paddle.cheer = C.CLEAR_CHEER_T;
    // falling coins and bubbles stay catchable during the sail transition; whatever is left goes with the old biome
  };

  World.prototype._collidePaddle = function (b, ox, oy) {
    var C = CONFIG, p = this.paddle, line = C.PADDLE_Y + b.r;
    if (b.vy >= 0 || oy < line || b.y >= line) return;
    var t = (oy - line) / (oy - b.y), xc = ox + (b.x - ox) * t;   // where the ball's bottom crossed the bounce line
    var reach = this._reach();
    if (M.abs(xc - p.x) > reach) return;
    var off = clamp((xc - p.x) / reach, -1, 1);
    this.lifeHits++; this.stats.paddleHits++;
    this._updateGravity();                        // the rally ramp may have stepped: launch with the new g
    this.combo = 0;
    p.squash = 1;
    if (this.magnet.t > C.STICK_MIN_T) {          // the compass: the ball is held where it landed
      b.stuck = true; b.onPaddle = true; b.stuckT = C.STICK_T;
      b.stuckOff = clamp(xc - p.x, -p.w / 2, p.w / 2);
      b.x = this._serveX(b.stuckOff); b.y = line; b.vx = 0; b.vy = 0;
      this.stats.catches++;
      this._emit({ type: 'stick', x: b.x, y: C.PADDLE_Y });
      return;
    }
    b.x = clamp(xc, b.r, C.FIELD_W - b.r); b.y = line;
    var v = this._launch(b.x, line, off, p.vx, true);
    b.vx = v.vx; b.vy = v.vy;
    this._emit({ type: 'paddle', x: xc, y: C.PADDLE_Y, off: off });
  };

  World.prototype._checkLost = function (b) {
    var C = CONFIG;
    if (b.vy < 0 && b.y < C.NET_Y && this.net.saves > 0) {
      this.net.saves--; this.stats.netSaves++;
      // the rope-net springs it back up with a normal launch (same apex), a little toward the middle
      var offN = this.rng.range(0.1, 0.4) * (b.x < C.FIELD_W / 2 ? 1 : -1);
      b.y = C.NET_Y;
      var v = this._launch(b.x, C.NET_Y, offN, 0, true);
      b.vx = v.vx; b.vy = v.vy;
      this._emit({ type: 'net', x: b.x, savesLeft: this.net.saves });
      return;
    }
    if (b.y >= C.LOST_Y) return;
    this.stats.lost++;
    this._emit({ type: 'ballLost', x: b.x });
    this.hearts--; this.lifeHits = 0;
    this._emit({ type: 'heartLost', hearts: this.hearts });
    this.paddle.oops = C.OOPS_T;
    if (this.hearts <= 0) {
      this.hearts = 0; this.phase = 'over'; this.ball = null;
      if (this.magnet.t > 0) { this.magnet.t = 0; this._emit({ type: 'magnetEnd' }); }
      this._emit({ type: 'gameOver', score: this.score });
    } else {
      this._updateGravity();
      this._toServe();
    }
  };

  World.prototype.getState = function () {
    var b = this.ball, wd = this.wind;
    return {
      phase: this.phase, level: this.level, zone: this.zone, loop: this.loop, score: this.score, hearts: this.hearts,
      gemCount: this.gemCount, bricksLeft: this.bricksLeft(),
      ball: b ? { x: +b.x.toFixed(4), y: +b.y.toFixed(4), vx: +b.vx.toFixed(4), vy: +b.vy.toFixed(4), speed: +b.speed.toFixed(4),
        stuck: !!b.stuck } : null,
      paddle: { x: +this.paddle.x.toFixed(4), w: this.paddle.w },
      magnet: +this.magnet.t.toFixed(3), gems: this.gems.length, powerups: this.powerups.length, time: +this.time.toFixed(4),
      g: +this.gravity.g.toFixed(4),
      windAx: +wd.ax.toFixed(4), windDir: wd.dir, windLabel: wd.label, windNext: +wd.next.toFixed(3)
    };
  };

  PWT.World = World;
})(window.PWT = window.PWT || {});
