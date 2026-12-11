/* Cogsy's Firefly Farm — CFF.World: the headless, deterministic gravity brick-breaker simulation (DESIGN §5)
 *
 *   var w = new CFF.World({ seed: 1, difficulty: 'easy', level: 0 });
 *   w.setPaddleTarget(x);   // pointer: absolute target x (u); Cogsy eases to it (critically damped)
 *   w.movePaddle(dir);      // keys: -1 / 0 / +1 held; ±1 clears the pointer target (0 only releases the keys)
 *   w.serve();              // launch the glow-ball while phase === 'serve', or let go of a lantern-held ball
 *   w.update(dt);           // fixed 1/120 s sub-steps inside; w.alpha = leftover fraction for render lerp
 *   w.drainEvents();        // [{type:'brick', ...}, ...]
 *   w.previewArc(off, maxT) // dotted-arc guide: [{x,y}] every 0.05 s of the launch at offset `off` (pure)
 *
 * Units: u and seconds; x grows right, y grows UP; the ground line is y = 0, field x 0…16, ceiling y 8.6,
 * Cogsy's bounce line (the top of the mat) y 1.35. No pixels in here. Rotations are radians (world convention,
 * counter-clockwise positive): draw with ctx.rotate(-rot) on a y-down canvas.
 * Everything that moves keeps p* values (saved at the start of each sub-step) so the renderer can lerp with alpha.
 *
 * THE TWIST — gravity. The ball flies real ballistic arcs: ay = −g, g = gBase(difficulty) · ZONE_G[biome] · tempo².
 * Every launch (mat bounce, serve, lantern release, hay-net) sets vy = sqrt(2·g·(APEX_Y − y0)), so every arc peaks
 * at the same height APEX_Y whatever the gravity; vx = offN · tan(MAX_ANGLE) · vy (offN = hit offset −1…1 + a small
 * moving-mat nudge). Light gravity = slow floaty arcs, heavy = quick punchy ones. Tempo s scales the launch speed ×s
 * and g ×s² (same apex, flight time ÷s). Walls, ceiling and blocks are elastic.
 * At each biome start gravity.g eases (smoothstep, GRAV_EASE s) from the previous biome's g to the new target; the
 * very first biome (reset) starts AT its target (nothing to ease from).
 *
 * Integration: inside every 1/120 s sub-step the ball moves in n = ceil(|v|·h / 0.1 u) micro-steps, each one EXACT
 * for constant gravity (x += vx·t, y += vy·t − g·t²/2, vy −= g·t), so the flight is the true parabola and
 * previewArc() can sample it analytically. Collision per micro-step: walls/ceiling mirror; ball (r 0.22) vs. block
 * (1.4 × 0.5) is circle vs. box (closest point = the Minkowski rounded box); reflect on the axis of least penetration
 * the ball moves into, push out; every overlapping block it moves into is hit (a corner can break two), one
 * reflection per micro-step. Thinnest thing to cross is 2·(0.25 + 0.22) = 0.94 u ≫ 0.1 u: no tunnelling at any speed
 * (the micro-step count grows with |v|; V_MAX caps |v| anyway).
 *
 * Items: fireflies (internally "gems") and the lantern bubble (internally the "magnet" power-up) fall with their OWN
 * flutter physics, not the biome gravity: gravity + linear air drag to a terminal speed + a sideways sway; fireflies
 * also carry a `flap` wing phase. While the lantern is on, each item within MAGNET_RANGE gets a constant-magnitude
 * acceleration toward Cogsy (+ a little drag so it homes in instead of orbiting): a smooth curve, never a teleport.
 *
 * CONFIG (units → why) is listed next to each key below; DIFF holds the per-difficulty overrides.
 */
(function (CFF) {
  'use strict';
  var M = Math, DEG = M.PI / 180;

  var CONFIG = {
    STEP: 1 / 120,          // s — fixed sub-step
    MICRO: 0.1,             // u — max ball travel per micro-step (≪ 0.94 u, the thinnest block + ball): no tunnelling
    FIELD_W: 16,            // u — walls at x = 0 and x = 16 (DESIGN §2)
    CEIL: 8.6,              // u — ceiling: 0.6 u above the top block edge
    PADDLE_Y: 1.35,         // u — Cogsy's bounce line (top of the mat)
    LOST_Y: -0.3,           // u — ball centre below this = lost
    NET_Y: 0.3,             // u — the hay-net catches the ball centre here (well below Cogsy: it reads as a rescue)
    BALL_R: 0.22,           // u — glow-ball hit radius (art 0.6 u incl. halo)
    // ---- gravity arcs ----
    APEX_H: 6.3,            // u — every launch peaks this far above the launch line (ball centre 1.57 → apex 7.87:
                            //     the ball's top just reaches the top row's top edge 8.0, still 0.5 u under the ceiling)
    MAX_ANGLE: 40,          // ° — the mat's edge launches at 40° from vertical: vx = tan 40°·vy = 0.84·vy. An arc goes
                            //     2·tan(a)·H sideways by its apex (10.6 u at the edge) ≈ what a straight 60° line did in the fork
    NUDGE_K: 0.02,          // offN per u/s — a moving Cogsy adds a little sideways (20 u/s → +0.4, clamped below)
    NUDGE_MAX: 0.2,         // offN — max nudge, so a swipe helps but never overrides the hit point
    SERVE_OFF: [0.15, 0.4], // × reach — the serve's offset (random side), pre-rolled when the serve starts (ball.stuckOff)
    MIN_TOP_VY: 1.5,        // u/s — after bouncing off a block's TOP the ball leaves at least this fast upward
    GRAV_EASE: 1.0,         // s — gravity eases to the new biome's value over this (smoothstep), felt gently
    V_MAX: 26,              // u/s — safety cap on |v| (max real ≈ 23 u/s: Hard, Patch, round 4, full rally ramp)
    AUTO_SERVE: 3,          // s — serve by itself so a waiting child is never stuck
    PADDLE_SPEED: 20,       // u/s — Cogsy's max speed: crosses the field in < 1 s, still readable
    PADDLE_OMEGA: 18,       // 1/s — critically damped spring to the pointer: ≈ 0.25 s to settle, no overshoot
    KEY_RESP: 22,           // 1/s — keys: velocity reaches the held speed in ≈ 0.1 s (and stops as quickly)
    SQUASH_RATE: 9,         // 1/s — paddle.squash jumps to 1 on a hit and decays as e^(−9t): a soft boing
    // ---- tempo s (launch speed ×s, gravity ×s²) ----
    SPEED_ZONE: 0.04,       // × — +4 % tempo per biome
    SPEED_ROUND: 0.06,      // × — +6 % per round (4 biomes) …
    LOOP_CAP: 3,            //      … up to round 4, then it stays (always playable)
    SPEED_HITS: 8,          // mat hits — +1 % every 8 hits …
    SPEED_HIT_STEP: 0.01,   // × — … the step …
    SPEED_HIT_CAP: 0.15,    // × — … capped at +15 % per life (losing the ball resets the ramp). Max tempo 1.30·1.15 = 1.495
    COLS: 10, BRICK_W: 1.4, BRICK_H: 0.5, GAP_X: 0.08, // u — 10 × 1.4 u blocks centred on x = 8 (edges 0.64…15.36)
    BOTTOM_Y: 4.33,         // u — every layout's bottom row centre (bottom edge 4.08) …
    ROW_PITCH: 0.57,        // u — … rows 0.57 apart going up: a 7-row layout's top row centre is 7.75 (top edge 8.0)
    TOP_Y: 7.75,            // u — … = the highest a row can be. Band of centres 4.33…7.75 (DESIGN: y 4.3…8.0)
    HIT_COOLDOWN: 0.05,     // s — a block can't be damaged twice by one contact
    GEM_P: { block: 0.25, tough: 0.5, gem: 1, magnet: 0 },  // firefly drop chance on break (jar always, lantern block never)
    GEM_POP: 1.5,           // u/s — a firefly pops up out of its block first (a visible little hop, ≈ 0.2 u)
    GEM_G: 6,               // u/s² — item gravity (their own, not the biome's) …
    GEM_FALL: 2.2,          // u/s — … with linear drag k = G/FALL = 2.7 /s → terminal 2.2 u/s (≈ 1.4 s from the lowest row)
    GEM_SWAY: [0.3, 0.6],   // u/s amplitude — gentle side-to-side flutter …
    GEM_SWAY_W: [1.8, 2.8], // rad/s — … with a ≈ 2.2–3.5 s period
    GEM_SPIN: [1.2, 2.6],   // rad/s — fireflies tilt slowly as they fall
    GEM_FLAP: [12.5, 15.5], // rad/s — wing-flap phase speed (≈ 2.2 flaps/s; render: sin(flap) > 0 → wings up)
    BUBBLE_FALL: 1.8,       // u/s — lantern bubble terminal (k = G/1.8 = 3.3 /s): floatier than a firefly
    BUBBLE_POP: 1.2,        // u/s — the bubble pops up a little too
    BUBBLE_SWAY: 0.5,       // u/s — wobble sway amplitude …
    BUBBLE_SWAY_W: 2.2,     // rad/s — … (wob = the phase, render squashes the bubble with it)
    CATCH_PAD: 0.25,        // u — items are caught in the box x ±(w/2 + 0.25), y CATCH_BOT … CATCH_TOP
    CATCH_BOT: 0.2,         // u
    CATCH_TOP: 1.8,         // u — top of Cogsy's mat + a little grace
    ITEM_LOST_Y: -0.3,      // u — an item below this is missed
    MAGNET_RANGE: 6,        // u — lantern: items closer than this to Cogsy are pulled (≈ the lower half of the field)
    MAGNET_ACC: 14,         // u/s² — pull acceleration (≈ 6× item gravity: wins clearly, the curve is still visible) …
    MAGNET_VMAX: 7,         // u/s — … speed cap while pulled (from 6 u away ≈ 1.1 s: you see it fly in)
    MAGNET_DRAG: 1.5,       // 1/s — drag while pulled: items home in instead of orbiting
    MAGNET_CY: 0.9,         // u — the pull aims at Cogsy's face (inside the catch box)
    MAGNET_WARN: 2,         // s — magnetWarn when this much is left (render blinks the glow)
    STICK_T: 1.5,           // s — a held ball lets go by itself after this
    STICK_MIN_T: 0.3,       // s — no holding during the lantern's last 0.3 s (it would drop straight away)
    GEMS_PER_HEART: 10,     // fireflies — +1 heart every 10 caught
    HEARTS: 3, MAX_HEARTS: 5,
    ANTI_STALL: 3,          // s — no block hit for 3 s → launches solve their arc toward the nearest block
    CLEAR_T: 2.5,           // s — the 'clear' phase = the trot transition
    OOPS_T: 1.0, CHEER_T: 0.8, CLEAR_CHEER_T: 2.5, // s — Cogsy face timers
    FACE_MOVE_V: 1.5,       // u/s — faster than this shows the left/right frame
    PTS: { brick: 10, combo: 5, gem: 25, clear: 100, clearHeart: 20 },
    COMBO_FROM: 3,          // the 3rd block before the ball comes back to Cogsy starts the +5 bonus
    // gBase (u/s², at 1 g, tempo 1): mat→apex time t = sqrt(2·H/g), launch vy = sqrt(2·g·H)
    //   easy 4.6 → 1.65 s, vy 7.6 u/s · normal 6.9 → 1.35 s, vy 9.3 u/s · hard 8.6 → 1.21 s, vy 10.4 u/s
    DIFF: {
      easy:   { gBase: 4.6, paddleW: 4.2, netSaves: 16, magnetT: 12 },  // a 4–6-year-old: wide mat, slow arcs, a forgiving net (playtest: 12 saves ran out in the Pumpkin Patch, kid4 game over 20 % → 0 % with 16)
      normal: { gBase: 6.9, paddleW: 2.5, netSaves: 1, magnetT: 10 },
      hard:   { gBase: 8.6, paddleW: 2.1, netSaves: 0, magnetT: 8 }
    },
    TOUGH_LOOP: 0.15        // chance per round (max 0.45) that a 'b' block becomes tough on round ≥ 2
  };
  CONFIG.APEX_Y = CONFIG.PADDLE_Y + CONFIG.BALL_R + CONFIG.APEX_H;   // u — 7.87: the apex height of every launch

  var ZONES = ['orchard', 'meadow', 'patch', 'pond'];
  var ZONE_G = [1, 0.75, 1.15, 0.45];                     // gravity multiplier per biome (playtest: meadow 0.6 felt like the pond once tempo is in; patch 1.3 was a heart-loss spike)
  var G_LABELS = ['normal', 'floaty', 'heavy', 'moon'];   // gravity.label per biome

  // 'b' block (1 hit), 't' tough (2 hits), 'g' firefly jar (1 hit, always a firefly), 'm' lantern block (drops the lantern)
  var LAYOUTS = [
    [ // Apple Orchard — an apple tree: round crown on a trunk (36 blocks, no tough ones: for a 6-year-old on Easy)
      '..bbbbbb..',
      '.bbgbbbbb.',
      'bbmbbbbgbb',
      '.bbbbbbmb.',
      '....bb....',
      '....bb....'
    ],
    [ // Dandelion Meadow — a windmill: X-shaped sails on a tower (36 blocks)
      'bb......bb',
      '.bb....bb.',
      '..bgbbgb..',
      '..bbmbbb..',
      '.bb.bb.bb.',
      'bm..bb..bb',
      '...tbbt...'
    ],
    [ // Pumpkin Patch — two big pumpkins with stems and a little one between them (42 blocks)
      '..b....b..',
      '.bbb..bbb.',
      'bbgb..bgbb',
      'tbbm..mbbt',
      'bbbb..bbbb',
      '.bb.bb.bb.',
      '...tbbt...'
    ],
    [ // Moonlit Duck Pond — a duck (head, beak, neck, body, tail) floating on lily pads (35 blocks)
      '......bb..',
      '.....bgbb.',
      '......bb..',
      'b....bbb..',
      'bbbbbbbbb.',
      '.bbmbbgbb.',
      'tb..mb..bt'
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
  World.ZONE_G = ZONE_G;
  World.G_LABELS = G_LABELS;

  World.prototype.reset = function () {
    var D = CONFIG.DIFF[this.difficulty];
    this.D = D;
    this.rng = new CFF.RNG(this.seed);
    this.time = 0; this.alpha = 0; this.acc = 0;
    this.events = [];
    this.score = 0; this.hearts = CONFIG.HEARTS; this.maxHearts = CONFIG.MAX_HEARTS;
    this.gemCount = 0; this.combo = 0;
    this.stats = { bricks: 0, gems: 0, gemsMissed: 0, magnets: 0, magnetsMissed: 0, catches: 0, lost: 0, serves: 0,
      paddleHits: 0, netSaves: 0, maxCombo: 0, zoneTimes: [] };
    this.paddle = { x: 8, px: 8, y: CONFIG.PADDLE_Y, w: D.paddleW, vx: 0, target: null, cheer: 0, oops: 0, squash: 0,
      face: 'idle' };
    this.magnet = { t: 0, max: D.magnetT };
    this.keyDir = 0;
    this._id = 1;
    this.level = this.startLevel;
    this.gravity = null;            // the first biome starts at its target (no ease)
    this._startZone();
    this._emitGravity();
  };

  // ---------------- tempo + gravity ----------------
  World.prototype._loopK = function () { return M.min(this.loop, CONFIG.LOOP_CAP); };
  /** tempo s: biome/round ramp × rally ramp (per life) */
  World.prototype._tempo = function () {
    var C = CONFIG, ramp = M.min(C.SPEED_HIT_CAP, C.SPEED_HIT_STEP * M.floor(this.lifeHits / C.SPEED_HITS));
    return (1 + C.SPEED_ZONE * this.zone + C.SPEED_ROUND * this._loopK()) * (1 + ramp);
  };
  World.prototype._gTarget = function () { var s = this._tempo(); return this.D.gBase * ZONE_G[this.zone] * s * s; };
  /** advance the gravity ease by h seconds (h = 0: just refresh the target, e.g. after a rally-ramp step) */
  /** jump the gravity ease to its end (before any launch, so the arc matches previewArc and reaches the apex) */
  World.prototype._finishEase = function () {
    if (this.gEaseT < CONFIG.GRAV_EASE) { this.gEaseT = CONFIG.GRAV_EASE; this._updateGravity(0); }
  };
  World.prototype._updateGravity = function (h) {
    var gr = this.gravity;
    gr.target = this._gTarget();
    if (this.gEaseT < CONFIG.GRAV_EASE) {
      this.gEaseT = M.min(CONFIG.GRAV_EASE, this.gEaseT + h);
      gr.g = this.gFrom + (gr.target - this.gFrom) * smooth(this.gEaseT / CONFIG.GRAV_EASE);
    } else gr.g = gr.target;
  };
  World.prototype._emitGravity = function () {
    var gr = this.gravity;
    this._emit({ type: 'gravity', g: gr.target, mult: gr.mult, label: gr.label, zone: this.zone });
  };
  World.prototype._levelUp = function () {
    this._emit({ type: 'levelUp', level: this.level, zone: this.zone, loop: this.loop });
    this._emitGravity();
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
    var prev = this.gravity;
    this.gravity = { g: 0, target: 0, mult: ZONE_G[this.zone], label: G_LABELS[this.zone] };
    if (prev) { this.gFrom = prev.g; this.gEaseT = 0; } else { this.gFrom = 0; this.gEaseT = CONFIG.GRAV_EASE; }
    this._updateGravity(0);
    this._toServe();
  };

  World.prototype._reach = function () { return this.paddle.w / 2 + CONFIG.BALL_R; };
  World.prototype._serveX = function (off) {
    var r = CONFIG.BALL_R; return clamp(this.paddle.x + off, r, CONFIG.FIELD_W - r);
  };

  World.prototype._toServe = function () {
    this.phase = 'serve'; this.serveT = 0; this.combo = 0;
    var r = CONFIG.BALL_R, p = this.paddle, y = CONFIG.PADDLE_Y + r;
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
  /* The one launch rule (mat bounce, serve, release, net): from (x0, y0) with hit offset offN (−1…1) and the mat's
   * velocity pvx. vy reaches APEX_Y exactly; vx = (offN + nudge)·tan(MAX_ANGLE)·vy. With `steer` and a stall going on
   * (no block hit for ANTI_STALL s), vx is blended toward the ballistic solution that hits the nearest block. */
  World.prototype._launch = function (x0, y0, offN, pvx, steer) {
    var C = CONFIG, g = this.gravity.target;   // launches aim for the biome's apex (the ease is finished first on serve/release)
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

  /* Anti-stall: the vx (|vx| ≤ vxMax) whose arc from (x0, y0) with launch vy meets the nearest block. First choice:
   * its underside on the way UP (x = block centre at y = bottom edge): t = (vy − sqrt(vy² − 2g·dy))/g, vx = dx/t.
   * Second: its top on the way DOWN (x = centre at y = top edge + r): t = (vy + sqrt(vy² − 2g·dy))/g — a much longer
   * reach (the whole arc), so a last block in a far corner is still found. Each is tried directly and banked off
   * either wall (mirror image), smallest |vx| wins. Nearest = smallest |dx| + 0.3·dy among blocks that have a
   * solution. None at all: a deterministic 30–90 % of vxMax toward the nearest block (varies per hit, no orbit lock). */
  World.prototype._stallVx = function (x0, y0, vy, vxMax) {
    var C = CONFIG, g = this.gravity.g, r = C.BALL_R, best = null, bd = 1e9, near = null, nd = 1e9;
    var solve = function (k, ty, up) {
      var dy = ty - y0, disc = vy * vy - 2 * g * dy;
      if (disc < 0 || (up && dy <= 0)) return null;
      var t = (vy + (up ? -1 : 1) * M.sqrt(disc)) / g;
      if (t <= 1e-3) return null;
      var cands = [k.x, 2 * (C.FIELD_W - r) - k.x, 2 * r - k.x], vb = null;
      for (var j = 0; j < 3; j++) {
        var vx = (cands[j] - x0) / t;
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
    var h = M.sin((this.stats.paddleHits + 1) * 12.9898 + this.stats.serves * 78.233) * 43758.5453;
    return sgn(near.x - x0) * (0.3 + 0.6 * (h - M.floor(h))) * vxMax;
  };

  /** the dotted-arc guide: points every 0.05 s of the launch at offset `off` (u from the paddle centre; default
   *  ball.stuckOff = the pending serve / held release) from paddle x `px` (default the paddle's x), until the first
   *  wall/ceiling/brick contact (that contact point is the last point) or maxT (default 1.6 s). Pure. */
  World.prototype.previewArc = function (off, maxT, px) {
    var C = CONFIG, p = this.paddle, b = this.ball, r = C.BALL_R;
    if (off === undefined || off === null) off = b ? b.stuckOff : 0;
    maxT = maxT === undefined || maxT === null ? 1.6 : maxT;
    var x0 = clamp((px === undefined || px === null ? p.x : px) + off, r, C.FIELD_W - r), y0 = C.PADDLE_Y + r;
    var steer = this.phase !== 'serve';             // serve() never steers; mat bounces and releases do
    var v = this._launch(x0, y0, clamp(off / this._reach(), -1, 1), p.vx, steer);
    var g = this.gravity.target, pts = [{ x: x0, y: y0 }], DT = 1 / 240, self = this;   // a launch always finishes the ease first
    var at = function (t) { return { x: x0 + v.vx * t, y: y0 + v.vy * t - 0.5 * g * t * t }; };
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
    this._finishEase();   // QA: a tap during the 1 s gravity ease launched with half-changed g (missed apex + preview)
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

  /** launch a held ball from where it sits, with the arc for its offset (+ the mat's nudge, + anti-stall steering) */
  World.prototype._release = function (auto) {
    var b = this.ball, p = this.paddle;
    if (!b || !b.stuck) return;
    this._finishEase();
    b.x = this._serveX(b.stuckOff); b.y = CONFIG.PADDLE_Y + b.r;
    // the stall clock keeps running through a hold (fork playtest), and a release during a stall is steered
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

    this._updateGravity(h);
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

  // ---------------- lantern (internally: magnet) ----------------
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

  // ---------------- fireflies (gems) + lantern bubbles ----------------
  World.prototype._spawnGem = function (x, y) {
    var C = CONFIG, r = this.rng;
    var g = { id: this._id++, x: x, y: y, px: x, py: y, vx: 0, vy: C.GEM_POP, rot: 0,
      spin: r.sign() * r.range(C.GEM_SPIN[0], C.GEM_SPIN[1]), color: r.int(0, 2), pulled: false, age: 0,
      swayA: r.range(C.GEM_SWAY[0], C.GEM_SWAY[1]), swayW: r.range(C.GEM_SWAY_W[0], C.GEM_SWAY_W[1]),
      ph: r.range(0, 6.283), swayK: 1, fall: C.GEM_FALL,
      flap: r.range(0, 6.283), flapW: r.range(C.GEM_FLAP[0], C.GEM_FLAP[1]) };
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

  /** one item step: own gravity + linear drag to its terminal speed and a sway; or the lantern's pull */
  World.prototype._moveItem = function (it, h) {
    var C = CONFIG, p = this.paddle, k = C.GEM_G / it.fall;
    it.age += h;
    var pulled = false;
    if (this.magnet.t > 0 && this.phase !== 'over') {
      var dx = p.x - it.x, dy = C.MAGNET_CY - it.y, d = M.sqrt(dx * dx + dy * dy);
      if (d < C.MAGNET_RANGE && d > 1e-6) {
        pulled = true;
        it.vx += (C.MAGNET_ACC * dx / d - C.MAGNET_DRAG * it.vx) * h;
        it.vy += (C.MAGNET_ACC * dy / d - C.MAGNET_DRAG * it.vy) * h;
        var s = M.sqrt(it.vx * it.vx + it.vy * it.vy);
        if (s > C.MAGNET_VMAX) { it.vx *= C.MAGNET_VMAX / s; it.vy *= C.MAGNET_VMAX / s; }
      }
    }
    if (!pulled) {
      it.vy += (-C.GEM_G - k * it.vy) * h;     // gravity + drag → terminal −fall
      it.vx += (-k * it.vx) * h;               // left-over sideways speed (after a pull) dies away
    }
    it.pulled = pulled;
    it.swayK = clamp(it.swayK + (pulled ? -4 : 2) * h, 0, 1);   // the sway fades out while pulled and back in after
    var sway = it.swayK * it.swayA * M.sin(it.swayW * it.age + it.ph);
    it.x = clamp(it.x + (it.vx + sway) * h, 0.3, C.FIELD_W - 0.3);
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
      g.rot += g.spin * h * (g.pulled ? 2.5 : 1);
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

  // ---------------- the glow-ball ----------------
  World.prototype._capSpeed = function (b) {
    var s = M.sqrt(b.vx * b.vx + b.vy * b.vy);
    if (s > CONFIG.V_MAX) { b.vx *= CONFIG.V_MAX / s; b.vy *= CONFIG.V_MAX / s; }
  };

  World.prototype._stepBall = function (h) {
    var C = CONFIG, b = this.ball, g = this.gravity.g;
    var sp = M.sqrt(b.vx * b.vx + b.vy * b.vy) + g * h;
    var n = M.max(1, M.ceil(sp * h / C.MICRO)), hh = h / n;
    for (var k = 0; k < n && this.phase === 'play' && !b.stuck; k++) {
      var ox = b.x, oy = b.y;
      b.x += b.vx * hh;                         // exact ballistic step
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
    b.speed = M.sqrt(b.vx * b.vx + b.vy * b.vy);
  };

  World.prototype._collideWalls = function (b) {
    var C = CONFIG, r = b.r;
    if (b.x < r && b.vx < 0) { b.x = 2 * r - b.x; b.vx = -b.vx; this._emit({ type: 'wall', x: 0, y: b.y, side: 'left' }); }
    if (b.x > C.FIELD_W - r && b.vx > 0) { b.x = 2 * (C.FIELD_W - r) - b.x; b.vx = -b.vx; this._emit({ type: 'wall', x: C.FIELD_W, y: b.y, side: 'right' }); }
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
    // falling fireflies and bubbles stay catchable during the trot; whatever is left goes with the old biome
  };

  World.prototype._collidePaddle = function (b, ox, oy) {
    var C = CONFIG, p = this.paddle, line = C.PADDLE_Y + b.r;
    if (b.vy >= 0 || oy < line || b.y >= line) return;
    var t = (oy - line) / (oy - b.y), xc = ox + (b.x - ox) * t;   // where the ball's bottom crossed the bounce line
    var reach = this._reach();
    if (M.abs(xc - p.x) > reach) return;
    var off = clamp((xc - p.x) / reach, -1, 1);
    this.lifeHits++; this.stats.paddleHits++;
    this._updateGravity(0);                       // the rally ramp may have stepped: launch with the new g
    this.combo = 0;
    p.squash = 1;
    if (this.magnet.t > C.STICK_MIN_T) {          // the lantern: the ball is held where it landed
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
      // the hay-net springs it back up with a normal launch (same apex), a little toward the middle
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
      this._updateGravity(0);
      this._toServe();
    }
  };

  World.prototype.getState = function () {
    var b = this.ball;
    return {
      phase: this.phase, level: this.level, zone: this.zone, loop: this.loop, score: this.score, hearts: this.hearts,
      gemCount: this.gemCount, bricksLeft: this.bricksLeft(),
      ball: b ? { x: +b.x.toFixed(4), y: +b.y.toFixed(4), vx: +b.vx.toFixed(4), vy: +b.vy.toFixed(4), speed: +b.speed.toFixed(4),
        stuck: !!b.stuck } : null,
      paddle: { x: +this.paddle.x.toFixed(4), w: this.paddle.w },
      magnet: +this.magnet.t.toFixed(3), gems: this.gems.length, powerups: this.powerups.length, time: +this.time.toFixed(4),
      g: +this.gravity.g.toFixed(4), gLabel: this.gravity.label
    };
  };

  CFF.World = World;
})(window.CFF = window.CFF || {});
