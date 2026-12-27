/* Drizzle's Deep Orchard — DDO.World: the "plant three together" orchard board (DESIGN §4.2). Headless, no pixels.
 *
 *   var w = new DDO.World({ seed: 1, difficulty: 'easy'|'normal'|'hard', level: 0 });
 *   w.update(dt);            // fixed 1/120 s sub-steps; alpha = interpolation of the last step (use px/py)
 *   w.place(c, r);           // plant the current piece at cell (c, r) (only in phase 'aim' on an empty cell)
 *   w.drainEvents();         // [{type, ...}] since the last call
 *
 * Units: u (one cell), seconds. x right 0…6, y UP 0…5, cell (c, r) centre (c+0.5, r+0.5), r 0 = bottom row, grid[r][c].
 * Drizzle floats at y DRIZZLE_Y; a drop leaves her belly at DROP_Y0, falls with gravity to the cell centre, bounces once.
 *
 * Timeline of one planting:
 *   aim ──place()──▶ drop (drop.held: the drip hangs under Drizzle while she glides; ≤ GLIDE_MAX s)
 *       ──release──▶ drop (falls: `dropStart`) ──1st impact──▶ `land` (small bounce) ──2nd impact──▶ resolve
 *   resolve: [rainbow → `rainbow`] → group ≥ 3? → `hop`×n (HOP arcs) → `merge` (+`combo`, maybe `multUp`+`gift`)
 *            → tree: shake HARVEST_T → `harvest` (square empties) | crystal: CRYSTAL_T → `crystal` | else GROW_T → again
 *            → no merge this drop: `dry` (3rd → `wilt`) → goal? `levelClear` → clear (CLEAR_T) → `levelUp`
 *            → maybe a stray pebble (`stray`) → board full? Mo: `rescue` (MOLE_T) | `gameOver` → else aim (`nearFull` when ≤ NEAR_FULL empty)
 *
 * Timing notes for the renderer: `merge` fires when the hops LAND (the new piece is born then); a new tree / crystal
 * carries `leaving` while it shakes / sparkles; `harvest` / `crystal` fire when the square empties (apples fly then).
 * `stray` {c, r} (an addition to the contract): a pebble tumbled onto (c, r) — it pops in like any new piece (`born`).
 *
 * Internal piece codes (also used by the bot's fast simulation): 0…3 plant tiers, 5 pebble, 6 crystal, 7 rainbow, -1 empty.
 */
(function (DDO) {
  'use strict';
  var M = Math;
  var COLS = 6, ROWS = 5, N = COLS * ROWS;
  var EMPTY = -1, TREE = 3, PEBBLE = 5, CRYSTAL = 6, RAINBOW = 7;

  var CONFIG = {
    // --- time ---
    STEP: 1 / 120,          // s     fixed sub-step: stable spring and gravity, identical on every device
    MAX_FRAME: 1.0,         // s     longest dt one update() accepts (speed 16 at 60 fps = 0.27 s; a stalled tab can't explode)
    // --- Drizzle ---
    DRIZZLE_Y: 6.15,        // u     her body centre, above the 5-row board
    DROP_Y0: 5.75,          // u     where a drop leaves her belly
    GLIDE_W: 16,            // rad/s spring natural frequency: crosses the whole board in ≈ 0.4 s, quick but readable
    GLIDE_Z: 1.05,          // –     damping ratio just over critical: no overshoot (a cloud doesn't wobble past)
    GLIDE_NEAR: 0.1,        // u     "over the column": the drip lets go once she is this close
    GLIDE_MAX: 0.6,         // s     … or at the latest this long after place(): a tap never feels ignored
    DROP_HOLD: 0.08,        // s     shortest squeeze before the drip lets go, so the 'drop' face always shows
    // --- the raindrop ---
    DROP_G: 32,             // u/s²  gravity on the drop: the top row is reached in 0.25 s, the bottom in 0.55 s — snappy, still a visible fall
    DROP_V0: 1.0,           // u/s   downward speed as it detaches (a drip doesn't start from a dead stop)
    DROP_REST: 0.22,        // –     restitution of the one bounce on the soft soil
    DROP_BOUNCE_MAX: 2.4,   // u/s   cap on the bounce speed → at most a 0.09 u hop: a small "plip", never a ping-pong ball
    // --- merging motion ---
    HOP_T: 0.26,            // s     hop time for a neighbour one cell away (a happy skip)
    HOP_T_PER_U: 0.05,      // s/u   farther pieces of an L/long group take a bit longer (same flight speed feel)
    HOP_H: 0.5,             // u     apex of the hop above the straight line (half a cell: clearly a jump)
    GROW_T: 0.18,           // s     pause after a new piece pops in before the next cascade check (the pop spring reads)
    HARVEST_T: 1.1,         // s     the new apple tree swells and shakes, then the apples fly and the square empties
    CRYSTAL_T: 0.7,         // s     the crystal sparkles, then pops
    CLEAR_T: 2.6,           // s     basket full celebration before digging down
    MOLE_T: 1.4,            // s     Mo pops up, digs, and the rescued squares empty at the end
    FACE_T: 1.0,            // s     how long a 'happy' / 'oops' face lasts
    // --- rules ---
    MERGE_MIN: 3,           // –     three of the same make the next one
    COMBO_PER_FLOWER: 3,    // leaves one flower (×1 more) per 3 merges
    COMBO_MAX: 12,          // leaves the vine has 12 leaf slots; mult tops out at ×5 there
    MULT_MAX: 5,            // –     ×5 at most
    DRY_LIMIT: 3,           // drops this many plantings in a row without a merge wilt one flower
    WILT: 3,                // leaves one flower's worth
    BASE: [0, 10, 30, 80],  // pts   per piece in a merge that makes tier 1 / 2 / 3 (× size × mult)
    BASE_CRYSTAL: 15,       // pts   per pebble in a pebble → crystal merge (× size × mult)
    CRYSTAL_POP: 150,       // pts   × mult when the crystal pops
    APPLES_BASE: 5,         // apples from a tree made of 3 saplings
    APPLES_EXTRA: 2,        // apples for every extra sapling in the group (4 → 7, 5 → 9)
    APPLE_POINTS: 20,       // pts   per apple × mult
    RESCUE_MAX: 5,          // cells Mo digs up at most (pebbles and seeds first)
    NEAR_FULL: 4,           // cells `nearFull` fires when this few (or fewer) squares are left
    RESCUES: { easy: 1, normal: 1, hard: 0 },              // Mo: Easy once per zone, Normal once per game, Hard never
    RESCUE_PER_ZONE: { easy: true, normal: false, hard: false },
    // Spawn weights [seed, sprout, sapling, pebble] per difficulty × zone. Pebbles only from zone 2 (index 1).
    // Easy: rich in sprouts/saplings so a 5-year-old's random-ish taps still grow trees; Hard: the most pebbles.
    SPAWN: {
      easy:   [[46, 36, 18, 0], [48, 34, 14, 4], [48, 32, 14, 6], [46, 32, 14, 8]],
      normal: [[50, 32, 18, 0], [50, 30, 13, 7], [49, 29, 12, 10], [48, 28, 12, 12]],
      hard:   [[54, 30, 16, 0], [51, 28, 11, 10], [50, 26, 10, 14], [48, 26, 10, 16]]
    },
    // Chance that a spawn is "helpful": a kind that can merge somewhere right now (Easy keeps a 5-year-old winning).
    SMART: { easy: 0.5, normal: 0.12, hard: 0 },
    // Apples to fill the basket per zone (+ GOAL_LOOP per lap of the 4 zones). Deeper zones bring pebbles and strays,
    // so the goals stay flat and each zone still takes ≈ 25–40 plantings (≈ 60–100 s at a child's 2.5 s per tap).
    GOAL: { easy: [5, 10, 10, 10], normal: [5, 10, 10, 10], hard: [10, 10, 10, 10] },   // playtest: zone 1 = one tree (≈ 45 s)
    GOAL_LOOP: { easy: 2, normal: 2, hard: 2 },
    // Starter pieces on a fresh board: pairs (codes) that never touch each other, so the first merge is one tap away.
    STARTER: { easy: [0, 0, 1], normal: [0, 1], hard: [0] },
    STARTER_PEBBLES: { easy: 0, normal: 2, hard: 2 },     // single pebbles from zone 2 on
    // Stray pebbles: chance per planting that a pebble tumbles out of the soil onto a random free square (event `stray`).
    // The only board pressure a careful player can't plan away; per zone, + STRAY_LOOP per lap. Easy: never.
    STRAY: { easy: [0, 0, 0, 0], normal: [0, 0.75, 1, 1], hard: [0, 0.7, 0.9, 1] },
    STRAY_LOOP: { easy: 0, normal: 0.15, hard: 0.15 },
    STRAY_MIN_EMPTY: 3,     // cells  a stray only falls when at least this many squares are free (never steals the last ones)
    FIRST: [0, 0]           // codes of current/next at the start of a game: seeds, to fit the starter pairs
  };

  // ---------- pure helpers on flat code arrays (index = r*COLS + c) ----------
  var visit = new Uint8Array(N), stack = new Int8Array(N + 4), vmark = 1;
  function nextMark() { vmark++; if (vmark > 250) { visit.fill(0); vmark = 1; } return vmark; }

  /** indices of the orthogonal group of `code` containing (c, r), treating (c, r) itself as `code` */
  function groupAt(codes, c, r, code) {
    var out = [], mk = nextMark(), sp = 0, start = r * COLS + c;
    if (code < 0 || code === RAINBOW || code === CRYSTAL || code === TREE) return [start];
    visit[start] = mk; stack[sp++] = start;
    while (sp > 0) {
      var i = stack[--sp]; out.push(i);
      var ic = i % COLS;
      if (ic > 0) push(i - 1);
      if (ic < COLS - 1) push(i + 1);
      if (i >= COLS) push(i - COLS);
      if (i < N - COLS) push(i + COLS);
    }
    return out;
    function push(j) { if (visit[j] !== mk && codes[j] === code) { visit[j] = mk; stack[sp++] = j; } }
  }
  /** what a rainbow planted at (c, r) becomes: the highest plant tier that merges there, a pebble group last, else a seed */
  function rainbowAs(codes, c, r) {
    var order = [2, 1, 0, PEBBLE];
    for (var k = 0; k < order.length; k++) if (groupAt(codes, c, r, order[k]).length >= CONFIG.MERGE_MIN) return order[k];
    return 0;
  }
  function multFor(combo) { return M.min(CONFIG.MULT_MAX, 1 + M.floor(combo / CONFIG.COMBO_PER_FLOWER)); }
  function applesFor(size) { return CONFIG.APPLES_BASE + CONFIG.APPLES_EXTRA * (size - CONFIG.MERGE_MIN); }
  /**
   * The whole resolve of planting `code` at (c, r), instantly, on a COPY of `codes` (used by the bot and previews).
   * Applies the same rules as the world (rainbow choice, cascades, harvest/pop empty the square, combo → mult).
   * Returns { codes, merges, chain, apples, crystals, points, as, sizes:[…] }.
   */
  function simulate(codes, c, r, code, combo) {
    var g = codes.slice ? codes.slice() : Array.prototype.slice.call(codes), i = r * COLS + c;
    combo = combo || 0;
    var res = { codes: g, merges: 0, chain: 0, apples: 0, crystals: 0, points: 0, as: code, sizes: [] };
    if (code === RAINBOW) code = res.as = rainbowAs(g, c, r);
    g[i] = code;
    for (;;) {
      var grp = groupAt(g, c, r, code);
      if (grp.length < CONFIG.MERGE_MIN) break;
      var mult = multFor(combo);
      for (var k = 0; k < grp.length; k++) g[grp[k]] = EMPTY;
      var nc = code === PEBBLE ? CRYSTAL : code + 1;
      res.merges++; res.chain++; res.sizes.push(grp.length); combo = M.min(CONFIG.COMBO_MAX, combo + 1);
      res.points += (nc === CRYSTAL ? CONFIG.BASE_CRYSTAL : CONFIG.BASE[nc]) * grp.length * mult;
      mult = multFor(combo);
      if (nc === TREE) { var a = applesFor(grp.length); res.apples += a; res.points += a * CONFIG.APPLE_POINTS * mult; break; }
      if (nc === CRYSTAL) { res.crystals++; res.points += CONFIG.CRYSTAL_POP * mult; break; }
      g[i] = nc; code = nc;
    }
    return res;
  }
  function codeOf(p) {
    if (!p) return EMPTY;
    return p.kind === 'plant' ? p.tier : p.kind === 'pebble' ? PEBBLE : p.kind === 'crystal' ? CRYSTAL : RAINBOW;
  }
  function kindTier(code) {
    if (code >= 0 && code <= TREE) return { kind: 'plant', tier: code };
    if (code === PEBBLE) return { kind: 'pebble', tier: 0 };
    if (code === CRYSTAL) return { kind: 'crystal', tier: 0 };
    return { kind: 'rainbow', tier: 0 };
  }
  function codeFrom(kind, tier) {
    if (kind === 'plant') return M.max(0, M.min(TREE, tier | 0));
    return kind === 'pebble' ? PEBBLE : kind === 'crystal' ? CRYSTAL : kind === 'rainbow' ? RAINBOW : EMPTY;
  }
  function diffKey(d) { return d === 'easy' || d === 'hard' ? d : 'normal'; }

  // ---------- World ----------
  function World(opts) {
    opts = opts || {};
    this.seed = opts.seed === undefined ? 1 : opts.seed;
    this.difficulty = diffKey(opts.difficulty);
    this.startLevel = M.max(0, (opts.level | 0));
    this.reset();
  }
  World.CONFIG = CONFIG;
  World.COLS = COLS;
  World.ROWS = ROWS;
  World.CODES = { EMPTY: EMPTY, TREE: TREE, PEBBLE: PEBBLE, CRYSTAL: CRYSTAL, RAINBOW: RAINBOW };
  World.groupAt = groupAt;
  World.rainbowAs = rainbowAs;
  World.simulate = simulate;
  World.multFor = multFor;
  World.applesFor = applesFor;
  World.codeOf = codeOf;
  World.kindTier = kindTier;
  /** position of a hopping piece (u): constant horizontal speed + parabola with apex HOP_H → a true ballistic arc */
  World.hopPos = function (h, t) {
    var s = M.max(0, M.min(1, (t === undefined ? h.t : t) / h.dur));
    return { x: h.fc + 0.5 + (h.tc - h.fc) * s, y: h.fr + 0.5 + (h.tr - h.fr) * s + 4 * CONFIG.HOP_H * s * (1 - s), s: s };
  };
  World.goalFor = function (difficulty, level) {
    var d = diffKey(difficulty);
    return CONFIG.GOAL[d][level % 4] + CONFIG.GOAL_LOOP[d] * M.floor(level / 4);
  };

  var P = World.prototype;

  P.reset = function () {
    this.rng = new DDO.RNG(this.seed);
    this._id = 0;
    this.events = [];
    this.time = 0; this.alpha = 0; this._acc = 0;
    this.phase = 'aim';
    this.level = this.startLevel; this.zone = this.level % 4; this.loop = M.floor(this.level / 4);
    this.score = 0; this.apples = 0; this.totalApples = 0; this.goal = World.goalFor(this.difficulty, this.level);
    this.combo = 0; this.mult = 1; this.dry = 0; this._giftMult = 1;
    this.rescues = CONFIG.RESCUES[this.difficulty];
    this.drizzle = { x: 3, px: 3, vx: 0, target: 3, face: 'idle', faceT: 0 };
    this.cursor = null; this._hoverC = null;
    this.drop = null; this.hops = []; this.mole = null; this.clearT = 0;
    this._rs = null;
    this.stats = { drops: 0, merges: 0, harvests: 0, apples: 0, crystals: 0, rainbows: 0, rescues: 0, strays: 0, maxCombo: 0, maxMult: 1, maxChain: 0 };
    this.grid = [];
    for (var r = 0; r < ROWS; r++) { this.grid.push([]); for (var c = 0; c < COLS; c++) this.grid[r].push(null); }
    this._freshBoard();
    if (this.level === this.startLevel && this.startLevel === 0) {
      this.current = this._piece(CONFIG.FIRST[0]); this.next = this._piece(CONFIG.FIRST[1]);
    } else { this.current = this._spawn(); this.next = this._spawn(); }
  };

  P._piece = function (code) {
    var kt = kindTier(code);
    return { id: ++this._id, kind: kt.kind, tier: kt.tier, born: this.time };
  };
  P._emit = function (type, data) {
    var e = { type: type };
    if (data) for (var k in data) e[k] = data[k];
    this.events.push(e);
    return e;
  };
  P.drainEvents = function () { var e = this.events; this.events = []; return e; };
  P._face = function (f, t) { this.drizzle.face = f; this.drizzle.faceT = t === undefined ? CONFIG.FACE_T : t; };

  // ---------- board queries ----------
  P.codes = function () {
    var out = new Array(N);
    for (var r = 0; r < ROWS; r++) for (var c = 0; c < COLS; c++) out[r * COLS + c] = codeOf(this.grid[r][c]);
    return out;
  };
  P.inBounds = function (c, r) { return c >= 0 && c < COLS && r >= 0 && r < ROWS && c === (c | 0) && r === (r | 0); };
  P.isEmpty = function (c, r) { return this.inBounds(c, r) && !this.grid[r][c]; };
  P.canPlace = function (c, r) { return this.phase === 'aim' && !!this.current && this.isEmpty(c, r); };
  P.emptyCount = function () {
    var n = 0;
    for (var r = 0; r < ROWS; r++) for (var c = 0; c < COLS; c++) if (!this.grid[r][c]) n++;
    return n;
  };
  /** what would merge if the current piece were planted at (c, r): { cells:[[c,r]…], kind, tier, result:{kind,tier}, chain } */
  P.previewMerge = function (c, r) {
    if (!this.current || !this.isEmpty(c, r)) return null;
    var codes = this.codes(), code = codeOf(this.current);
    if (code === RAINBOW) code = rainbowAs(codes, c, r);
    var grp = groupAt(codes, c, r, code);
    if (grp.length < CONFIG.MERGE_MIN) return null;
    var cells = grp.map(function (i) { return [i % COLS, (i / COLS) | 0]; });
    var kt = kindTier(code), sim = simulate(codes, c, r, code, this.combo);
    return { cells: cells, kind: kt.kind, tier: kt.tier, result: kindTier(code === PEBBLE ? CRYSTAL : code + 1), chain: sim.chain };
  };

  // ---------- input ----------
  P.setHover = function (c) {
    if (c === null || c === undefined || !isFinite(c)) { this._hoverC = null; return; }
    c = M.max(0, M.min(COLS - 1, M.floor(c)));
    var changed = c !== this._hoverC;
    this._hoverC = c;
    if (this.phase === 'aim') this.drizzle.target = c + 0.5;
    if (changed && this.phase !== 'over') this._emit('aim', { c: c });
  };
  P.setCursor = function (c, r) {
    if (c === null || c === undefined) { this.cursor = null; return; }
    c = M.max(0, M.min(COLS - 1, c | 0)); r = M.max(0, M.min(ROWS - 1, r | 0));
    this.cursor = { c: c, r: r };
    this.setHover(c);
  };
  P.place = function (c, r) {
    if (!this.canPlace(c, r)) return false;
    var d = this.drizzle;
    d.target = c + 0.5;
    this.drop = { piece: this.current, c: c, r: r, x: d.x, px: d.x, y: CONFIG.DROP_Y0, py: CONFIG.DROP_Y0, vy: 0, bounces: 0, held: true, t: 0 };
    this.current = null;
    this.phase = 'drop';
    this.stats.drops++;
    this._face('drop', 10);
    this._emit('place', { c: c, r: r });
    return true;
  };

  // ---------- simulation ----------
  P.update = function (dt) {
    dt = +dt || 0;
    if (dt <= 0) return;
    this._acc += M.min(dt, CONFIG.MAX_FRAME);
    var h = CONFIG.STEP;
    while (this._acc >= h - 1e-9) { this._acc -= h; this._step(h); }   // ε: n × STEP in float still makes n steps
    this.alpha = M.max(0, M.min(0.999999, this._acc / h));
  };

  P._step = function (h) {
    this.time += h;
    var d = this.drizzle;
    d.px = d.x;
    // Drizzle: damped spring toward her target (semi-implicit Euler, stable at this step)
    var w = CONFIG.GLIDE_W, a = w * w * (d.target - d.x) - 2 * CONFIG.GLIDE_Z * w * d.vx;
    d.vx += a * h; d.x += d.vx * h;
    if (d.faceT > 0) { d.faceT -= h; if (d.faceT <= 0) { d.faceT = 0; d.face = this.phase === 'over' ? 'oops' : 'idle'; } }

    if (this.phase === 'drop') this._stepDrop(h);
    else if (this.phase === 'resolve') this._stepResolve(h);
    else if (this.phase === 'clear') {
      this.clearT += h;
      if (this.clearT >= CONFIG.CLEAR_T) this._levelUp();
    }
  };

  P._stepDrop = function (h) {
    var p = this.drop, d = this.drizzle, cx = p.c + 0.5, yc = p.r + 0.5;
    p.px = p.x; p.py = p.y; p.t += h;
    if (p.held) {
      p.x = d.x;
      if ((p.t >= CONFIG.DROP_HOLD && M.abs(d.x - cx) < CONFIG.GLIDE_NEAR) || p.t >= CONFIG.GLIDE_MAX) {
        p.held = false; p.vy = -CONFIG.DROP_V0; p.t = 0;
        this._face('drop', 0.35);
        this._emit('dropStart', { c: p.c, r: p.r, piece: p.piece });
      }
      return;
    }
    // falling: exact constant-acceleration step; x eases onto the column centre (only matters after a GLIDE_MAX release)
    var g = CONFIG.DROP_G;
    p.y += p.vy * h - 0.5 * g * h * h; p.vy -= g * h;
    p.x += (cx - p.x) * M.min(1, h * 18);
    if (p.y <= yc && p.vy < 0) {
      if (p.bounces === 0) {
        var impact = -p.vy;
        p.y = yc; p.vy = M.min(impact * CONFIG.DROP_REST, CONFIG.DROP_BOUNCE_MAX); p.bounces = 1; p.x = cx;
        this._emit('land', { c: p.c, r: p.r, piece: p.piece, bounce: p.vy, impact: impact });
      } else {
        p.y = yc; p.x = cx; p.vy = 0;
        this._settle();
      }
    }
  };

  P._settle = function () {
    var p = this.drop;
    p.piece.born = this.time;
    this.grid[p.r][p.c] = p.piece;
    this.drop = null;
    this.phase = 'resolve';
    this._rs = { c: p.c, r: p.r, chain: 0, merged: false, wait: 0, act: 'check', code: 0, size: 0 };
  };

  P._stepResolve = function (h) {
    for (var i = this.hops.length - 1; i >= 0; i--) {
      var hp = this.hops[i]; hp.t += h;
      if (hp.t >= hp.dur) this.hops.splice(i, 1);
    }
    if (this.mole) this.mole.t += h;
    var rs = this._rs;
    if (!rs) return;
    rs.wait -= h;
    var guard = 0;
    while (rs.wait <= 0 && this._rs === rs && guard++ < 8) this._act(rs);
  };

  P._act = function (rs) {
    var C = CONFIG, c = rs.c, r = rs.r, here = this.grid[r][c], codes, code, grp, k;
    switch (rs.act) {
      case 'check':
        code = codeOf(here);
        codes = this.codes();
        if (code === RAINBOW) {
          code = rainbowAs(codes, c, r);
          var np = this._piece(code); np.born = here.born;
          this.grid[r][c] = np; here = np;
          this.stats.rainbows++;
          this._emit('rainbow', { c: c, r: r, as: kindTier(code) });
        }
        grp = groupAt(codes, c, r, code);
        if (grp.length < C.MERGE_MIN) { rs.act = 'finish'; rs.wait = 0; return; }
        var maxDur = 0;
        for (k = 0; k < grp.length; k++) {
          var gi = grp[k], fc = gi % COLS, fr = (gi / COLS) | 0;
          if (fc === c && fr === r) continue;
          var dist = M.abs(fc - c) + M.abs(fr - r);
          var dur = C.HOP_T + C.HOP_T_PER_U * (dist - 1);
          this.hops.push({ piece: this.grid[fr][fc], fc: fc, fr: fr, tc: c, tr: r, t: 0, dur: dur });
          this.grid[fr][fc] = null;
          maxDur = M.max(maxDur, dur);
          this._emit('hop', { fc: fc, fr: fr, tc: c, tr: r });
        }
        rs.code = code; rs.size = grp.length; rs.act = 'grow'; rs.wait = maxDur;
        return;
      case 'grow':
        var nc = rs.code === PEBBLE ? CRYSTAL : rs.code + 1, mult = this.mult;
        var piece = this._piece(nc);
        this.grid[r][c] = piece;
        for (k = this.hops.length - 1; k >= 0; k--) if (this.hops[k].tc === c && this.hops[k].tr === r) this.hops.splice(k, 1);
        rs.chain++; rs.merged = true; this.dry = 0;
        var points = (nc === CRYSTAL ? C.BASE_CRYSTAL : C.BASE[nc]) * rs.size * mult;
        this.score += points;
        this.combo = M.min(C.COMBO_MAX, this.combo + 1);
        var st = this.stats;
        st.merges++; st.maxCombo = M.max(st.maxCombo, this.combo); st.maxChain = M.max(st.maxChain, rs.chain);
        var kt = kindTier(rs.code);
        this._emit('merge', { c: c, r: r, kind: kt.kind, tier: kt.tier, count: rs.size, mult: mult, points: points, chain: rs.chain,
          result: kindTier(nc) });
        this._setMult(true);
        this._emit('combo', { combo: this.combo, mult: this.mult });
        this._face('happy');
        if (nc === TREE) { piece.leaving = this.time; rs.apples = applesFor(rs.size); rs.act = 'harvest'; rs.wait += C.HARVEST_T; }
        else if (nc === CRYSTAL) { piece.leaving = this.time; rs.act = 'pop'; rs.wait += C.CRYSTAL_T; }
        else { rs.act = 'check'; rs.wait += C.GROW_T; }
        return;
      case 'harvest':
        var ap = rs.apples, hpts = ap * C.APPLE_POINTS * this.mult;
        this.grid[r][c] = null;
        this.apples += ap; this.totalApples += ap; this.score += hpts;
        this.stats.harvests++; this.stats.apples += ap;
        this._emit('harvest', { c: c, r: r, apples: ap, points: hpts });
        rs.act = 'finish'; rs.wait = M.max(rs.wait, 0);
        return;
      case 'pop':
        var cp = C.CRYSTAL_POP * this.mult;
        this.grid[r][c] = null; this.score += cp; this.stats.crystals++;
        this._emit('crystal', { c: c, r: r, points: cp });
        rs.act = 'finish'; rs.wait = M.max(rs.wait, 0);
        return;
      case 'finish':
        if (!rs.merged) {
          this.dry++;
          this._emit('dry', { dry: this.dry });
          if (this.dry >= C.DRY_LIMIT) {
            this.dry = 0;
            if (this.combo > 0) {
              this.combo = M.max(0, this.combo - C.WILT);
              this._setMult(false);
              this._emit('wilt', { mult: this.mult, combo: this.combo });
              this._face('oops');
            }
          }
        }
        this._afterResolve();
        return;
      case 'rescued':
        for (k = 0; k < rs.cells.length; k++) this.grid[rs.cells[k][1]][rs.cells[k][0]] = null;
        this.mole = null;
        this._toAim();
        return;
    }
  };

  P._setMult = function (allowGift) {
    var m = multFor(this.combo);
    if (m > this.mult && allowGift) {
      this.mult = m;
      this.stats.maxMult = M.max(this.stats.maxMult, m);
      this._emit('multUp', { mult: m });
      // the rainbow gift comes with each NEW flower of this zone (re-opening a wilted one doesn't farm rainbows)
      if (m > this._giftMult) {
        this._giftMult = m;
        this.next = this._piece(RAINBOW);
        this._emit('gift');
      }
    } else this.mult = m;
  };

  /** after a resolve (or a debug fill): goal → clear, full → rescue / over, else aim */
  P._afterResolve = function () {
    if (this.apples >= this.goal) {
      this._rs = null; this.phase = 'clear'; this.clearT = 0;
      this._face('happy', CONFIG.CLEAR_T);
      this._emit('levelClear', { zone: this.zone });
      return;
    }
    if (this.emptyCount() === 0) {
      if (this.rescues > 0) { this._rescue(); return; }
      this._rs = null; this.phase = 'over';
      this._face('oops', 1e9);
      this._emit('gameOver', { score: this.score });
      return;
    }
    this._stray();
    if (this.emptyCount() === 0) { this._afterResolve(); return; }
    this._toAim();
  };

  /** maybe a stray pebble tumbles onto a free square that does not complete a pebble group */
  P._stray = function () {
    var C = CONFIG, p = C.STRAY[this.difficulty][this.zone] + C.STRAY_LOOP[this.difficulty] * this.loop;
    if (p <= 0 || this.emptyCount() < C.STRAY_MIN_EMPTY || this.rng.next() >= p) return;
    // prefer squares touching no pebble (a lone stray needs two more to clear); never complete a pebble group
    var codes = this.codes(), free = [], lone = [];
    for (var i = 0; i < N; i++) {
      if (codes[i] !== EMPTY) continue;
      var n = groupAt(codes, i % COLS, (i / COLS) | 0, PEBBLE).length;
      if (n === 1) lone.push(i);
      if (n < C.MERGE_MIN) free.push(i);
    }
    if (lone.length) free = lone;
    if (!free.length) return;
    var j = free[M.floor(this.rng.next() * free.length)], c = j % COLS, r = (j / COLS) | 0;
    this.grid[r][c] = this._piece(PEBBLE);
    this.stats.strays++;
    this._emit('stray', { c: c, r: r });
  };

  P._rescue = function () {
    var cand = [], rank = { 5: 0, 0: 1, 1: 2, 2: 3 };
    for (var r = 0; r < ROWS; r++) for (var c = 0; c < COLS; c++) {
      var p = this.grid[r][c], code = codeOf(p);
      if (p && !p.leaving && rank[code] !== undefined) cand.push({ c: c, r: r, k: rank[code] });
    }
    cand.sort(function (a, b) { return a.k - b.k || a.r - b.r || a.c - b.c; });
    var cells = cand.slice(0, CONFIG.RESCUE_MAX).map(function (o) { return [o.c, o.r]; });
    for (var i = 0; i < cells.length; i++) this.grid[cells[i][1]][cells[i][0]].leaving = this.time;
    this.rescues--; this.stats.rescues++;
    this.phase = 'resolve';
    this.mole = { c: cells.length ? cells[0][0] : 2, r: cells.length ? cells[0][1] : 0, t: 0, dur: CONFIG.MOLE_T };
    this._rs = { c: 0, r: 0, act: 'rescued', wait: CONFIG.MOLE_T, cells: cells, chain: 0, merged: true };
    this._face('oops');
    this._emit('rescue', { cells: cells });
  };

  P._toAim = function () {
    this._rs = null;
    this.phase = 'aim';
    this.current = this.next || this._spawn();
    this.next = this._spawn();
    if (this._hoverC !== null) this.drizzle.target = this._hoverC + 0.5;
    var e = this.emptyCount();
    if (e <= CONFIG.NEAR_FULL) { this._emit('nearFull', { empty: e }); if (this.drizzle.face === 'idle') this._face('oops', 0.8); }
  };

  P._levelUp = function () {
    this.level++;
    this._enterLevel();
    this.current = this.next || this._spawn();
    this.next = this._spawn();
  };
  P._enterLevel = function () {
    this.zone = this.level % 4; this.loop = M.floor(this.level / 4);
    this.apples = 0; this.goal = World.goalFor(this.difficulty, this.level);
    this.dry = 0; this.clearT = 0; this._giftMult = this.mult;
    if (CONFIG.RESCUE_PER_ZONE[this.difficulty]) this.rescues = CONFIG.RESCUES[this.difficulty];
    this.drop = null; this.hops = []; this.mole = null; this._rs = null;
    this._freshBoard();
    this.phase = 'aim';
    this._emit('levelUp', { zone: this.zone, level: this.level });
  };

  /** empty the board and plant the starter pairs (never touching another piece of the same kind) */
  P._freshBoard = function () {
    for (var r = 0; r < ROWS; r++) for (var c = 0; c < COLS; c++) this.grid[r][c] = null;
    var rng = this.rng, pairs = CONFIG.STARTER[this.difficulty], self = this;
    function ok(c, r, code) {
      if (!self.isEmpty(c, r)) return false;
      var nb = [[c - 1, r], [c + 1, r], [c, r - 1], [c, r + 1]];
      for (var i = 0; i < 4; i++) {
        var n = nb[i];
        if (self.inBounds(n[0], n[1]) && codeOf(self.grid[n[1]][n[0]]) === code) return false;
      }
      return true;
    }
    for (var k = 0; k < pairs.length; k++) {
      for (var tries = 0; tries < 60; tries++) {
        var c0 = rng.int(0, COLS - 1), r0 = rng.int(0, 2), horiz = rng.next() < 0.6;
        var c1 = horiz ? c0 + 1 : c0, r1 = horiz ? r0 : r0 + 1;
        if (!this.inBounds(c1, r1) || !ok(c0, r0, pairs[k]) || !ok(c1, r1, pairs[k])) continue;
        this.grid[r0][c0] = this._piece(pairs[k]); this.grid[r1][c1] = this._piece(pairs[k]);
        break;
      }
    }
    var peb = this.zone >= 1 ? CONFIG.STARTER_PEBBLES[this.difficulty] : 0;
    for (var p = 0; p < peb; p++) {
      for (var t2 = 0; t2 < 60; t2++) {
        var pc = rng.int(0, COLS - 1), pr = rng.int(0, ROWS - 1);
        if (ok(pc, pr, PEBBLE)) { this.grid[pr][pc] = this._piece(PEBBLE); break; }
      }
    }
  };

  /** the next piece: weighted by zone × difficulty; on Easy often a kind that can merge somewhere right now */
  P._spawn = function () {
    var C = CONFIG, rng = this.rng, wts = C.SPAWN[this.difficulty][this.zone].slice(), codesOrder = [0, 1, 2, PEBBLE];
    if (rng.next() < C.SMART[this.difficulty] && this.grid) {
      var codes = this.codes(), good = [0, 0, 0, 0], any = false;
      for (var k = 0; k < 3; k++) {
        for (var i = 0; i < N && !good[k]; i++) {
          if (codes[i] !== EMPTY) continue;
          if (groupAt(codes, i % COLS, (i / COLS) | 0, k).length >= C.MERGE_MIN) { good[k] = wts[k]; any = true; }
        }
      }
      if (any) wts = good;
    }
    var sum = 0, j;
    for (j = 0; j < 4; j++) sum += wts[j];
    var x = rng.next() * sum;
    for (j = 0; j < 4; j++) { x -= wts[j]; if (x < 0) break; }
    return this._piece(codesOrder[M.min(j, 3)]);
  };

  // ---------- levels and debug ----------
  P.gotoLevel = function (i) {
    this.level = M.max(0, i | 0);
    this._enterLevel();
    if (!this.current) this.current = this._spawn();
    if (!this.next) this.next = this._spawn();
  };
  P.debugSet = function (c, r, kind, tier) {
    if (!this.inBounds(c, r)) return;
    var code = kind ? codeFrom(kind, tier) : EMPTY;
    this.grid[r][c] = code === EMPTY ? null : this._piece(code);
  };
  P.debugClear = function () {
    for (var r = 0; r < ROWS; r++) for (var c = 0; c < COLS; c++) this.grid[r][c] = null;
  };
  /** fill the board without making any group of 3; leave `leave` squares empty (0 → full: rescue or game over now) */
  P.debugFill = function (leave) {
    leave = M.max(0, leave | 0);
    var left = this.emptyCount() - leave, pal = [0, 1, 2, PEBBLE];
    for (var r = 0; r < ROWS && left > 0; r++) for (var c = 0; c < COLS && left > 0; c++) {
      if (this.grid[r][c]) continue;
      var codes = this.codes();
      for (var k = 0; k < 4; k++) {
        var code = pal[(c + 2 * r + k) % 4];
        if (groupAt(codes, c, r, code).length < CONFIG.MERGE_MIN) { this.grid[r][c] = this._piece(code); break; }
      }
      if (!this.grid[r][c]) this.grid[r][c] = this._piece(pal[(c + r) % 4]);
      left--;
    }
    if (this.emptyCount() === 0 && this.phase === 'aim') this._afterResolve();
  };
  P.debugGift = function () { this.next = this._piece(RAINBOW); this._emit('gift'); };

  // ---------- snapshot ----------
  function cp(p) {
    if (!p) return null;
    var o = { id: p.id, kind: p.kind, tier: p.tier, born: p.born };
    if (p.leaving !== undefined) o.leaving = p.leaving;
    return o;
  }
  P.getState = function () {
    var g = [], r, c;
    for (r = 0; r < ROWS; r++) { var row = []; for (c = 0; c < COLS; c++) row.push(cp(this.grid[r][c])); g.push(row); }
    var d = this.drizzle, dr = this.drop;
    return {
      phase: this.phase, time: this.time, alpha: this.alpha, difficulty: this.difficulty, seed: this.seed,
      grid: g, current: cp(this.current), next: cp(this.next),
      score: this.score, level: this.level, zone: this.zone, loop: this.loop, startLevel: this.startLevel,
      apples: this.apples, goal: this.goal, totalApples: this.totalApples,
      combo: this.combo, mult: this.mult, dry: this.dry, rescues: this.rescues,
      drizzle: { x: d.x, px: d.px, vx: d.vx, target: d.target, face: d.face, faceT: d.faceT },
      cursor: this.cursor ? { c: this.cursor.c, r: this.cursor.r } : null,
      drop: dr ? { piece: cp(dr.piece), c: dr.c, r: dr.r, x: dr.x, px: dr.px, y: dr.y, py: dr.py, vy: dr.vy, bounces: dr.bounces, held: dr.held } : null,
      hops: this.hops.map(function (h) { return { piece: cp(h.piece), fc: h.fc, fr: h.fr, tc: h.tc, tr: h.tr, t: h.t, dur: h.dur }; }),
      mole: this.mole ? { c: this.mole.c, r: this.mole.r, t: this.mole.t, dur: this.mole.dur } : null,
      clearT: this.clearT, empty: this.emptyCount(),
      stats: JSON.parse(JSON.stringify(this.stats))
    };
  };

  DDO.World = World;
})(window.DDO = window.DDO || {});
