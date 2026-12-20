/* Mochi's Snowy Kitchen — MK.World (headless, deterministic) + MK.World.CONFIG
 *
 * Contract: docs/DESIGN.md §2 and §5.1. Motion model, generator, fairness, visibility and tuning: docs/MECHANICS.md.
 * Units: px (logical, y DOWN) and seconds. Lengths in CONFIG are in "unit" multiples (layout.unit = 100 at
 * 960×540) and accelerations/speeds are given for unit = 100 and multiplied by u = unit/100 at use, so the
 * game plays the same on any screen. Everything runs in fixed sub-steps of CONFIG.step: same seed + same
 * flip() calls at the same simulated times → the same game at any frame rate.
 *
 *   var w = new MK.World({ seed: 7, difficulty: 'easy', width: 960, height: 540, level: 0 });
 *   w.flip(); w.update(1/60);
 *   var ev = w.drainEvents();          // [{type:'flip', grav}, {type:'land', side, speed}, ...]
 *   // render: screenX = lerp(x.prevX, x, w.alpha) − lerp(cam.prevX, cam.x, w.alpha);
 *   //         hero y / flipT / lamp, snowflakes (leaves[]: x, y, rot) and the drone lerp prev* the same way.
 *
 * The track is made of solid spans (roofs[] = floor, rails[] = ceiling beam; names kept from Rooftop Flip); a gap
 * (open hatch) is the space between two spans of one surface. hazards[] {kind, side, x0, x1, ob} is the
 * generator's own list of gaps + obstacles (sorted by x0); it is what hazardAhead() and the fairness tests read.
 * Mood darkness: world.light (0.45..1) follows the level's lightFrom → lightTo by progress; lampsOn = light < 0.85;
 * lamps[] are under-shelf lights placed with the track; obstacles carry .beacon; seeAheadUnits()/beamUnits() give the
 * headlamp reach the renderer must keep lit (DESIGN §5.1.2, MECHANICS §6).
 * The twist — the snow jar (DESIGN §5.1.1, MECHANICS §7): combo / mult (×1..×6, +1 per 4 snowflakes) / meter
 * (0..1 toward the next tier) / comboT (s left on the melt timer) / comboWindow / comboPaused. The timer steps the
 * multiplier down ONE tier when it runs out ('comboDrop'); it is frozen during a rescue, the safe start and the
 * level-door breather (calm[]). Snowflakes (leaves[]) swirl lazily: a fluttering sway, a slow sink-and-lift, a slow spin.
 * Extras beyond DESIGN §5.1 (MECHANICS §9): hero.prevX/knock/coyote/buffer, hero.lamp.prevX/prevY,
 * leaf.omega/ax/ay/wx/wy/dw1/dw2/dph1/dph2/bw/bph/spinW/rot0/still, world.lightView, world.calm[], drone.flipY/side, plans[],
 * and the pure helpers standY(side), clearRange(side,a,b), safeAt(side,x), speedTarget(x), levelBase(l),
 * levelUnits(l), lightAt(level, progress), screenReachUnits(), beamUnits(), calmAt(x), hoverBox().
 */
(function (MK) {
  'use strict';
  var M = Math;

  var CONFIG = {
    step: 1 / 120,          // s      fixed sub-step: at 4.3 u/s Mochi moves 3.6 px per step, a flip's 2 u are ~45 steps
    maxFrame: 0.25,         // s      longest frame simulated (a hidden tab does not fast-forward minutes)

    // ---- Mochi's body (DESIGN §4.1 / §5.1) ----
    standOff: 0.42,         // unit   hit centre ↔ the surface she stands on (feet line of the 0.95 u sprite)
    heroBox: 0.50,          // unit   hit box w = h around the hit centre
    foot: 0.18,             // unit   half footprint: supported while either foot is over a solid span
    stepUp: 0.12,           // unit   a sag of up to this below the surface still "catches" on the far edge of a
                            //        narrow crack (feels like a stumble, not a fall); deeper = inside the floor → falls
    // headlamp point in the 128×128 sprite drawn 0.95 u, feet line y 120 on the surface (render.js anchors the
    // sprite by its feet, so hero.y sits standOff above the feet): point (100, 50) → offset from hero (x, y):
    lampDx: (100 - 64) / 128 * 0.95,                 // unit  +0.267 (ahead of the hit centre)
    lampDy: 0.42 - (120 - 50) / 128 * 0.95,          // unit  −0.100 (above it when upright; mirrored by the turn-over)

    // ---- gravity flip (the "swoosh") ----
    g: 2200,                // px/s²  (×u) pull toward the current surface. With kick 140 a flip crosses the 2.06 u
                            //        between the two standing lines in 0.374 s: snappy, yet you can see the arc
    kick: 140,              // px/s   (×u) push toward the new surface at the flip: Mochi springs off, no dead float
    maxVy: 1500,            // px/s   (×u) terminal speed (a flip lands at ≈960; only hatch falls reach it)
    turnK: 0.95,            // ×      the turn-over (flipT) takes 95 % of the flight: she is upside-down just before the plap
    coyote: 0.12,           // s      flip still allowed this long after running off an edge (DESIGN)
    buffer: 0.18,           // s      a press in the air is kept this long and fires on landing (one press only)
    fallOut: 1.3,           // unit   past floorY + 1.3 u / above ceilY − 1.3 u Mochi has left the kitchen band → fall

    // ---- feel ----
    squashRef: 1000,        // px/s   (×u) landing speed that gives squash 1 × squashMax…
    squashMin: 0.2,         // —      …a stumble still squashes a little
    squashMax: 0.7,         // —      …a full flip lands at ≈0.67: a clear cartoon "plap"
    squashDecay: 8,         // 1/s    fades to < 10 % in 0.29 s
    knockDecay: 5,          // 1/s    hero.knock (bump recoil 0..1, for the renderer's wobble) fades in ≈0.5 s
    stride: 1.1,            // unit   one 4-frame run cycle per 1.1 u: ≈3 bounds/s at Normal noon

    // ---- scroll speed ----
    speedRamp: 0.10,        // ×      the scroll eases up 10 % from a floor's start to its pantry door…
    speedEase: 0.6,         // 1/s    …and follows its target with this rate (a floor change blends over ≈3 s)
    loopSpeed: 0.08,        // ×/loop each new day after the night level is 8 % faster (DESIGN)…
    loopSpeedCap: 1.4,      // ×      …up to 40 % (loop 5+)
    overStop: 0.6,          // s      game over: the scroll eases to a stop

    // ---- hearts / safety ----
    invuln: 1.5,            // s      blink of safety after a bump or a rescue (DESIGN)

    // ---- rescue (Puffy the steam cloud; the object keeps the name `drone`) ----
    droneIn: 0.45,          // s      Puffy swoops in from the upper left and grabs Mochi…
    carry: 0.9,             // s      …carries her (≥ 0.9 s, longer if the next safe spot is further)…
    droneOut: 0.6,          // s      …drops her and flies off ahead
    hang: 0.72,             // unit   Puffy's body centre ↔ Mochi's hit centre while carried (rope + ring hook)
    catchDamp: 18,          // 1/s    Mochi's fall speed is damped out while Puffy reaches her (she dangles, no snap)
    rescueAhead: 1.6,       // unit   the drop spot needs this much clear surface ahead (+ half a reaction)

    // ---- scoring ----
    leafPoints: 10,         // pts    × mult per snowflake
    finishBonus: 500,       // pts    × (zone + 1) × (loop + 1)
    heartReward: 1,         // —      hearts back at every pantry door (up to max)

    // ---- the snow jar (the twist, DESIGN §5.1.1) ----
    combo: {
      every: 4,             // snowflakes per jar tier: mult = 1 + ⌊combo / 4⌋ (meter = (combo % 4) / 4)…
      max: 6,               // ×      …up to ×6 (20 snowflakes in a streak)
      window: { easy: 8, normal: 5, hard: 4.5 }   // s  melt timer, refilled by every catch; at 0 the multiplier
                            //        steps down ONE tier (never a cliff). Easy 8 s: a 4–6-year-old can miss a whole
                            //        pattern and still keep the jar; Normal 5 / Hard 4.5 s: the supply rule
                            //        (gen.supply) brings a pattern every ≤ ½ window, so keeping ×6 = catching them
    },

    // ---- snowflakes (leaves[]): a lazy swirl in the warm kitchen air (DESIGN §5.1.3) ----
    //   a = ω·t + phase
    //   x = baseX + ax·sin(a) + flutter·ax·sin(flutterK·a)                 + wx·sin(dw1·t + dph1)
    //   y = baseY + ay·sin(sinkK·ω·t + ph2) + dip·ay·cos(2a)               + wy·sin(dw2·t + dph2)
    //   (a sideways pendulum sway with a quick flutter on top; it dips at mid-swing and lifts at the swing ends like a
    //    falling leaf, while the slow sinkK term sinks and lifts the whole loop — a flake that drifts but never lands)
    //   rot = rot0 + dir·w·(t + spinGain·∫cos²(a)dt)   (continuous, unwrapped: a slow spin that speeds up a
    //   little while the flake slides sideways fastest; ∫cos²(a)dt = t/2 + sin(2a)/(4ω), so it is a pure function of t)
    leaf: {
      r: 0.22,              // unit   catch circle radius (×difficulty.catchK); the sprite is drawn 0.42 u
      ax: [0.10, 0.13],     // unit   half-width of the sway per flake (≈ 0.12 u, DESIGN)
      ay: [0.085, 0.105],   // unit   half-height of the slow sink-and-lift (≈ 0.10 u, DESIGN)
      omega: [1.1, 1.7],    // rad/s  sway speed per flake: one sway every 3.7–5.7 s; peak speed ≈ 0.35 u/s — calm,
                            //        easy to read and catch for a small child
      flutter: 0.25,        // × ax   the quick flutter sway on top of the sway…
      flutterK: 3.1,        // × ω    …at 3.1× the sway rate (not an integer: the flutter never repeats in lock-step)
      dip: 0.2,             // × ay   pendulum dip: lowest at mid-swing, lifted at the swing ends (falling-leaf feel)
      sinkK: 0.5,           // × ω    the slow sink-and-lift of the whole loop (half the sway rate)
      wx: 0.015,            // unit   slow drift wobble on top (two incommensurate slow sines), so no two flakes are
      wy: 0.015,            // unit   identical and a group never moves in lock-step
      driftW: [0.45, 0.8],  // rad/s  drift angular speeds (8–14 s periods)
      spinW: [0.5, 1.2],    // rad/s  slow continuous spin per flake, direction random per flake (rot is unwrapped)…
      spinGain: 0.6,        // ×      …up to +60 % while it slides sideways fastest (mid-swing)
      blink: [1.4, 2.2],    // s      twinkle period per flake…
      blinkMin: 0.45,       // —      …blink = 0.45 + 0.55·s², s = ½ + ½·sin(2πt/period + bph): never dark
      caughtT: 0.35,        // s      caught: spirals into Mochi this long, then gone
      turns: 1.0,           // turns  the spiral's sweep around her; radius and angle share one smoothstep, so it
                            //        starts gently, whirls fastest half-way in and settles into her chest
      spin: 14,             // rad/s  how fast a caught snowflake whirls on itself
      spacing: 0.58,        // unit   between snowflakes of a line
      minGap: 0.45,         // unit   no two snowflakes (bases) closer than this
      obClear: 0.15         // unit   the whole hover box (+ r) stays this far from any obstacle
    },

    // ---- visibility (the twist: dawn → night, DESIGN §5.1) ----
    light: {
      min: 0.45,            // —      mood darkness never goes below 45 % light (DESIGN §5.1.2: cosy, not scary)
      lampsBelow: 0.85,     // —      lampsOn = light < 0.85 → under-shelf lights, beacons. DESIGN says 0.75, but the
                            //        kitchen's sunset starts at 0.80: 0.85 keeps "off all dawn/noon (≥ 0.96), on from
                            //        the first step of every sunset/night level" (one lampsOn event per sunset level)
      viewEase: 1.2,        // 1/s    world.lightView eases toward light (≈2.5 s to settle after a floor change)
      seeExtra: 0.8,        // unit   seeAhead = (reaction·S + flightDist)/unit + 0.8
      beamMin: 3.2,         // unit   the headlamp beam is never shorter than this
      lampEvery: [3.5, 5.0],// unit   shelf lights along the kitchen band, alternating high (ceil) / low (floor)
      lampDoorClear: 1.0    // unit   no shelf light right at a pantry door (the door has its own glow)
    },

    // ---- track generator (DESIGN §5.1 fairness) ----
    gen: {
      ahead: 2.5,           // screens generated ahead of the camera (≥ 2)
      behind: 1.0,          // screens kept behind (then culled)
      margin: 0.8,          // unit   m: the safe surface must be clear from x0 − (flightDist + m) to x1 + m
      sameGap: 1.2,         // unit   min solid run between two hazards on the same surface
      finishClear: 2.5,     // unit   both surfaces safe this far before and after a pantry door
      breather: 1.2,        // s      plus this much calm after a door (the scene crossfades)
      arcLead: 0.45,        // unit   a snowflake arc starts this far before the latest flip point (where a good player flips)
      patternEvery: 7,      // unit   one line/cluster chance (zone.line × difficulty.leafK) per this much calm track
      supply: 0.5,          // × comboWindow  SUPPLY RULE: a snowflake pattern (3 in a line, else 1) passes Mochi at
                            //        least every supply × comboWindow s of travel (surface: difficulty.away) — so the
                            //        jar never dies from an empty track, only from snowflakes left behind
      supplyFrom: 0.6,      // × that gap  a forced pattern lands in the last 40 % of the gap (natural spacing)
      maxGapUnit: 2.2       // unit   widest hatch anywhere
    },

    // ---- per difficulty (Easy is tuned for a 4–6-year-old: Rooftop Flip's playtest, re-checked by tests/sim) ----
    difficulty: {
      easy:   { speed: 0.78, hearts: 5, reaction: 1.8,  gapMin: 0.8, gapMax: 1.4, gapShare: 0.30, extra: [0.8, 2.0], catchK: 1.35, hitK: 0.6,  comboKeep: 0.5, safeStart: 3.0, leafK: 0.3, away: 0.8 },   // playtest 2026-12-20: Easy jar must matter (careless ×5.29 → ×4.32; 6-year-old Ch1 99.0 %)
      normal: { speed: 1.0,  hearts: 3, reaction: 0.95, gapMin: 0.8, gapMax: 1.9, gapShare: 0.45, extra: [0.2, 1.1], catchK: 1.0,  hitK: 1.0,  comboKeep: 0,   safeStart: 2.0, leafK: 0.3, away: 0.8 },
      hard:   { speed: 1.15, hearts: 3, reaction: 0.7,  gapMin: 1.0, gapMax: 2.2, gapShare: 0.5,  extra: [0.05, 0.8], catchK: 1.0, hitK: 1.05, comboKeep: 0,   safeStart: 2.0, leafK: 0.3, away: 0.8 }
    },
    //  speed = × floor speed · reaction = s the player gets between two forced flips (on top of the flight) ·
    //  gapMin/Max = hatch width (unit) · gapShare = share of hazards that are hatches (the rest are props: easier to
    //  see coming) · extra = s of random calm added after each hazard · catchK = × catch radius ·
    //  hitK = × obstacle hit box (Easy 0.6: a flip that grazes a corner, or a tap a bit late, is forgiven) ·
    //  comboKeep = share of the combo kept after a bump/fall (Easy halves it, Normal/Hard reset it) ·
    //  safeStart = s of an empty track at the start of a run / after gotoLevel ·
    //  leafK = × the background snowflake chances (zone.arc / zone.line); the supply rule tops it up ·
    //  away = share of supply patterns put on the surface Mochi just dodged a hazard on (costs a flip to catch)

    // ---- levels (zone = level % 4; keys kept from the scaffold) ----
    zones: [
      { key: 'dawn',   speed: 3.0, seconds: 62, alt: 0.55, gapK: 1.0,  extraK: 1.5,  arc: 0.45, line: 0.8,  lightFrom: 1.00, lightTo: 0.96 },  // L1 breakfast: slow, calm, pink morning light
      { key: 'noon',   speed: 3.3, seconds: 68, alt: 0.6,  gapK: 1.0,  extraK: 1.1,  arc: 0.5,  line: 0.8,  lightFrom: 1.00, lightTo: 1.00 },  // L2 baking time: bright noon, fully lit
      { key: 'sunset', speed: 3.6, seconds: 72, alt: 0.65, gapK: 1.1,  extraK: 1.0,  arc: 0.55, line: 0.75, lightFrom: 0.80, lightTo: 0.70 },  // L3 teatime: orange sunset, shelf lights on
      { key: 'night',  speed: 3.9, seconds: 76, alt: 0.65, gapK: 1.15, extraK: 0.95, arc: 0.6,  line: 0.75, lightFrom: 0.62, lightTo: 0.52 }   // L4 midnight snack: headlamp + shelf lights
    ],
    //  speed = unit/s at difficulty 1, loop 0 (×1.1 by the door) · seconds = intended floor duration
    //  (levelLen = seconds × the floor's mean speed) · alt = chance the next hazard is on the other surface
    //  (forces a flip) · gapK = × gapShare · extraK = × difficulty.extra · arc = chance of snowflakes along a
    //  flip path · line = chance of a snowflake line / cluster per stretch · lightFrom → lightTo = world.light by progress

    // ---- obstacle sizes (DESIGN §4.1 drawn sizes) and the softer hit box ----
    obstacles: {
      vent: [{ w: 0.80, h: 0.62 }, { w: 0.50, h: 0.78 }],   // mixing bowls, sleepy teapot (stand on the floor)
      sign: [{ w: 0.80, h: 0.66 }, { w: 0.55, h: 0.70 }]    // pot rack, teacup mouse (hang from the ceiling)
    },
    obHitW: 0.8,            // ×      hit box = 80 % of the drawn width (rounded art: corners never "hit")…
    obHitH: 0.88            // ×      …and 88 % of the height (cords / a twig do not count)
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function smoother(t) { t = clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); }
  function opp(side) { return side === 'floor' ? 'ceil' : 'floor'; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  /** DESIGN §2 */
  function computeLayout(w, h) {
    w = +w || 960; h = +h || 540;
    var portrait = h > w;
    var unit = portrait ? M.min(w / 7, h / 8) :   // portrait: a wider view so hazards show in time (QA)
                M.min(w / 9.6, h / 5.4);
    var midY = portrait ? 0.47 * h : 0.53 * h;   // portrait: a little higher, less empty wall above the ceiling
    var ceilY = midY - 1.45 * unit, floorY = midY + 1.45 * unit;
    return { width: w, height: h, portrait: portrait, unit: unit, midY: midY, ceilY: ceilY, floorY: floorY,
      corridorH: floorY - ceilY, heroX: portrait ? 0.16 * w : 0.26 * w };
  }

  function World(opts) { this.reset(opts); }
  World.CONFIG = CONFIG;
  World.computeLayout = computeLayout;

  // ------------------------------------------------------------------ setup
  World.prototype.reset = function (opts) {
    opts = opts || {};
    this.seed = opts.seed === undefined ? 1 : opts.seed;
    this.difficulty = CONFIG.difficulty[opts.difficulty] ? opts.difficulty : 'normal';
    this.D = CONFIG.difficulty[this.difficulty];
    this.rng = new MK.RNG(this.seed);
    this.genRng = this.rng.fork('track');
    this.lampRng = this.rng.fork('lamps');           // own stream: lamps never change the track
    this.leafRng = this.rng.fork('leaves');          // own stream: snowflake patterns never change the track either
    this.layout = computeLayout(opts.width || 960, opts.height || 540);
    var L = this.layout;
    this.time = 0; this.phase = 'run'; this.overT = 0; this._overV = 0;
    this.level = M.max(0, opts.level | 0); this.zone = this.level % 4; this.loop = M.floor(this.level / 4);
    this.score = 0; this.combo = 0; this.mult = 1; this.maxCombo = 0;
    this.meter = 0; this.comboT = 0; this.comboPaused = true;
    this.comboWindow = CONFIG.combo.window[this.difficulty];
    this.calm = [];                                  // [{x0, x1}] world-x stretches where the melt timer is frozen
    this.hearts = this.maxHearts = this.D.hearts;
    this.distance = 0; this.progress = 0; this.levelLen = 0;
    this.acc = 0; this.alpha = 0; this.events = [];
    this._id = 1; this._cullN = 0;
    this.cam = { x: 0, prevX: 0 };
    var hx = L.heroX;
    this.hero = { x: hx, prevX: hx, y: this.standY('floor'), prevY: this.standY('floor'), vy: 0, grav: 1,
      grounded: true, side: 'floor', flipT: 0, prevFlipT: 0, state: 'run', invuln: 0,
      runPhase: 0, squash: 0, bumpT: 99, happyT: 99, knock: 0, coyote: 0, buffer: 0, turn: null,
      lamp: { x: 0, y: 0, prevX: 0, prevY: 0 } };
    this.roofs = []; this.rails = []; this.obstacles = []; this.leaves = []; this.hazards = []; this.lamps = [];
    this.finish = null; this.drone = null; this.rescue = null;
    this.light = 1; this.lightView = 1; this.lampsOn = false; this._lampsLevel = -1;
    this.stats = { flips: 0, caught: 0, bumps: 0, falls: 0, levels: 0, distance: 0, maxMult: 1, drops: 0 };
    this._lampX = hx - L.width;                      // shelf lights from one screen behind Mochi
    this._lampSide = 'ceil';
    this._startTrack(hx, this.level);
    this.speed = this.speedTarget(hx);
    this._welcome();
    this._generate();
    this._syncLevel(true);
    this.lightView = this.light;
    this._lampPos(); this.hero.lamp.prevX = this.hero.lamp.x; this.hero.lamp.prevY = this.hero.lamp.y;
  };

  /** Fresh generator + both surfaces solid from one screen behind x (used by reset and gotoLevel). */
  World.prototype._startTrack = function (x, level, r0, c0) {
    var L = this.layout, u = L.unit, D = this.D;
    this.plans = [{ level: level, startX: x, finishX: x + this.levelUnits(level) * u }];
    this.planIdx = 0;
    if (!r0) { r0 = { x0: x - L.width - u, x1: x }; this.roofs.push(r0); }
    if (!c0) { c0 = { x0: x - L.width - u, x1: x }; this.rails.push(c0); }
    var S = this._capFor(this.plans[0]), safeEnd = x + D.safeStart * S + S * this.flightTime();
    this.calm.push({ x0: x - u, x1: safeEnd, why: 'start' });   // the melt timer waits until the first hazard
    this.gen = {
      off: false, planIdx: 0,
      open: { floor: r0, ceil: c0 },
      cursor: safeEnd,
      lastStart: { floor: -1e9, ceil: -1e9 }, lastEnd: { floor: -1e9, ceil: -1e9 }, lastSide: null,
      frontier: x, decoX: x + 1.5 * u, kind: 0
    };
  };

  /** A short line of snowflakes on the floor right after the start: the first thing a child sees (and catches). */
  World.prototype._welcome = function () {
    var u = this.layout.unit, x = this.hero.x + 2.6 * u, k = this._nextKind();
    for (var i = 0; i < 3; i++) this._addLeaf(x + i * CONFIG.leaf.spacing * u, this.standY('floor'), k);
    this.gen.decoX = x + 3 * u;
  };

  // ------------------------------------------------------------------ geometry helpers
  World.prototype.standY = function (side) {
    var L = this.layout;
    return side === 'ceil' ? L.ceilY + CONFIG.standOff * L.unit : L.floorY - CONFIG.standOff * L.unit;
  };
  World.prototype._spans = function (side) { return side === 'ceil' ? this.rails : this.roofs; };
  World.prototype._span = function (side, x) {
    var a = this._spans(side), lo = 0, hi = a.length - 1;
    while (lo <= hi) {                    // binary search: last span with x0 ≤ x
      var mid = (lo + hi) >> 1;
      if (a[mid].x0 <= x) lo = mid + 1; else hi = mid - 1;
    }
    var s = a[hi];
    return s && x <= s.x1 ? s : null;
  };
  /** Is there a solid span of this surface under world x? (pure) */
  World.prototype.solidAt = function (side, x) { return !!this._span(side, x); };
  /** Is [a, b] of this surface solid AND free of obstacles (drawn extent)? (pure) */
  World.prototype.clearRange = function (side, a, b) {
    var s = this._span(side, a);
    if (!s || s.x1 < b) return false;
    for (var i = 0; i < this.obstacles.length; i++) {
      var ob = this.obstacles[i];
      if (ob.side === side && ob.x + ob.w / 2 >= a && ob.x - ob.w / 2 <= b) return false;
    }
    return true;
  };
  World.prototype.safeAt = function (side, x) { return this.clearRange(side, x, x); };
  /** Nearest hatch/obstacle on `side` overlapping [fromX, fromX + dist] → {kind, x0, x1, ob} | null (pure). */
  World.prototype.hazardAhead = function (side, fromX, dist) {
    var hz = this.hazards, end = fromX + (dist === undefined ? 1e9 : dist);
    for (var i = 0; i < hz.length; i++) {
      var h = hz[i];
      if (h.x0 > end) break;
      if (h.side === side && h.x1 >= fromX) return h;
    }
    return null;
  };
  /** Seconds from one standing line to the other (kick + constant pull), independent of the scroll. */
  World.prototype.flightTime = function () {
    var u = this.layout.unit / 100, d = this.layout.corridorH - 2 * CONFIG.standOff * this.layout.unit;
    var g = CONFIG.g * u, k = CONFIG.kick * u;
    return (-k + M.sqrt(k * k + 2 * g * d)) / g;
  };
  World.prototype.flightDist = function () { return this.speed * this.flightTime(); };
  World.prototype._supported = function (side) {
    var f = CONFIG.foot * this.layout.unit;
    return this.solidAt(side, this.hero.x - f) || this.solidAt(side, this.hero.x + f);
  };

  // ------------------------------------------------------------------ speed & levels
  World.prototype.levelBase = function (level) {   // px/s at the start of that floor
    var Z = CONFIG.zones[level % 4], loop = M.floor(level / 4);
    return Z.speed * this.D.speed * M.min(CONFIG.loopSpeedCap, 1 + CONFIG.loopSpeed * loop) * this.layout.unit;
  };
  /** Floor length in units: its intended seconds × its mean speed (so every difficulty takes ≈ the same time). */
  World.prototype.levelUnits = function (level) {
    return CONFIG.zones[level % 4].seconds * this.levelBase(level) * (1 + CONFIG.speedRamp / 2) / this.layout.unit;
  };
  World.prototype._planAt = function (x) {
    for (var i = this.plans.length - 1; i > 0; i--) if (x >= this.plans[i].startX) return this.plans[i];
    return this.plans[0];
  };
  /** Scroll speed the world eases toward at world x (rises 10 % across a floor). */
  World.prototype.speedTarget = function (x) {
    var p = this._planAt(x), len = p.finishX - p.startX;
    var f = isFinite(len) && len > 0 ? clamp((x - p.startX) / len, 0, 1) : 0;
    return this.levelBase(p.level) * (1 + CONFIG.speedRamp * f);
  };
  /** Upper bound of the real speed inside plan p (its end speed; the previous floor's end speed early on,
   *  because the eased speed may still be higher there, e.g. night → dawn of the next day). */
  World.prototype._capFor = function (p, x) {
    var S = this.levelBase(p.level) * (1 + CONFIG.speedRamp);
    if (p.level > 0 && (x === undefined || x < p.startX + 0.35 * (p.finishX - p.startX)))
      S = M.max(S, this.levelBase(p.level - 1) * (1 + CONFIG.speedRamp));
    return S;
  };

  // ------------------------------------------------------------------ visibility
  /** Daylight for a floor at progress 0..1 (pure): lerp(lightFrom, lightTo), never below CONFIG.light.min. */
  World.prototype.lightAt = function (level, progress) {
    var Z = CONFIG.zones[((level | 0) % 4 + 4) % 4];
    return clamp(lerp(Z.lightFrom, Z.lightTo, clamp(progress || 0, 0, 1)), CONFIG.light.min, 1);
  };
  /** Units ahead of Mochi that must be lit (DESIGN §5.1): (reaction·S + flightDist)/unit + 0.8, S = the floor's
   *  top speed (upper bound of the real speed there, so it holds for the whole floor). */
  World.prototype.seeAheadUnits = function (level) {
    var lv = level === undefined ? this.level : level, u = this.layout.unit;
    var p = this.plans[this.planIdx], S = p && p.level === lv ? this._capFor(p, this.hero.x) : this.levelBase(lv) * (1 + CONFIG.speedRamp);
    S = M.max(S, this.speed);
    return (this.D.reaction * S + S * this.flightTime()) / u + CONFIG.light.seeExtra;
  };
  /** Units from Mochi (heroX) to the right screen edge. */
  World.prototype.screenReachUnits = function () { return (this.layout.width - this.layout.heroX) / this.layout.unit; };
  /** Headlamp beam length in units: max(seeAhead, 3.2), clamped to the screen (beyond it nothing is drawn anyway). */
  World.prototype.beamUnits = function () {
    return M.min(M.max(this.seeAheadUnits(), CONFIG.light.beamMin), this.screenReachUnits());
  };

  World.prototype._syncLevel = function (quiet) {
    var p = this.plans[this.planIdx], u = this.layout.unit;
    this.level = p.level; this.zone = p.level % 4; this.loop = M.floor(p.level / 4);
    var len = p.finishX - p.startX;
    this.levelLen = len / u;
    this.progress = isFinite(len) && len > 0 ? clamp((this.hero.x - p.startX) / len, 0, 1) : 0;
    this.finish = isFinite(p.finishX) ? { x: p.finishX } : null;
    this.light = this.lightAt(this.level, this.progress);
    var on = this.light < CONFIG.light.lampsBelow;
    if (on && !this.lampsOn && this._lampsLevel !== this.level) {
      this._lampsLevel = this.level;
      if (!quiet) this.events.push({ type: 'lampsOn', level: this.level, zone: this.zone, light: this.light });
    }
    if (on) this._lampsLevel = this.level;
    this.lampsOn = on;
  };

  /** Headlamp lens world position: the sprite offset, mirrored vertically as the turn-over goes (cos π·flipT). */
  World.prototype._lampPos = function () {
    var h = this.hero, u = this.layout.unit;
    h.lamp.x = h.x + CONFIG.lampDx * u;
    h.lamp.y = h.y + CONFIG.lampDy * u * M.cos(M.PI * h.flipT);
  };

  // ------------------------------------------------------------------ generator
  World.prototype._generate = function () {
    var g = this.gen, limit = this.cam.x + this.layout.width * (1 + CONFIG.gen.ahead);
    this._genLamps(limit);
    if (g.off) return;
    var guard = 0;
    while (g.frontier < limit && guard++ < 200) this._placeNext();
    g.open.floor.x1 = M.max(g.open.floor.x1, g.frontier);
    g.open.ceil.x1 = M.max(g.open.ceil.x1, g.frontier);
  };

  /** Wall lamps every 3.5–5 u, alternating high/low, from their own RNG stream (deterministic, track-independent). */
  World.prototype._genLamps = function (limit) {
    var u = this.layout.unit, Lc = CONFIG.light, guard = 0;
    while (this._lampX < limit && guard++ < 100) {
      var x = this._lampX;
      if (this.plans && this._nearFinish(x, Lc.lampDoorClear * u)) x += 2 * Lc.lampDoorClear * u;
      this.lamps.push({ id: this._id++, x: x, side: this._lampSide });
      this._lampSide = opp(this._lampSide);
      this._lampX = x + this.lampRng.range(Lc.lampEvery[0], Lc.lampEvery[1]) * u;
    }
  };

  World.prototype._placeNext = function () {
    var g = this.gen, p = this.plans[g.planIdx], r = this.genRng, D = this.D, u = this.layout.unit;
    var G = CONFIG.gen, Z = CONFIG.zones[p.level % 4], loop = M.floor(p.level / 4);
    var S = this._capFor(p, g.cursor), F = S * this.flightTime(), R = D.reaction * S, m = G.margin * u;
    var side = g.lastSide === null ? (r.chance(0.5) ? 'floor' : 'ceil') : (r.chance(Z.alt) ? opp(g.lastSide) : g.lastSide);
    var other = opp(side);
    var gap = r.chance(D.gapShare * Z.gapK);
    var kind = gap ? 'gap' : (side === 'floor' ? 'vent' : 'sign');
    var variant = r.int(2), w, h = 0;
    if (gap) w = r.range(D.gapMin, M.min(G.maxGapUnit, D.gapMax + 0.1 * loop)) * u;
    else { var sz = CONFIG.obstacles[kind][variant]; w = sz.w * u; h = sz.h * u; }
    var b0 = g.cursor;
    b0 = M.max(b0, g.lastEnd[side] + G.sameGap * u);          // solid floor/beam between two hazards on one surface
    b0 = M.max(b0, g.lastEnd[other] + F + m);                 // the other surface is clear from b0 − F − m
    b0 = M.max(b0, g.lastStart[other] + F + R);               // forced flips: reaction time + a flight apart
    b0 += r.range(D.extra[0], D.extra[1]) * Z.extraK * S;
    var b1 = b0 + w;
    if (b1 + G.finishClear * u > p.finishX) { this._placeFinish(p); return; }
    var hz = { kind: kind, side: side, x0: b0, x1: b1, ob: null };
    if (gap) {
      var sp = g.open[side];
      sp.x1 = b0;
      var ns = { x0: b1, x1: b1 };
      this._spans(side).push(ns); g.open[side] = ns;
    } else {
      var ob = { id: this._id++, kind: kind, variant: variant, side: side, x: (b0 + b1) / 2, w: w, h: h, hit: false, hitT: 0, beacon: true };
      this.obstacles.push(ob); hz.ob = ob;
    }
    this.hazards.push(hz);
    g.lastStart[side] = b0; g.lastEnd[side] = b1; g.lastSide = side;
    g.cursor = b1; g.frontier = b1;
    if (g.open[other].x1 < b1) g.open[other].x1 = b1;     // both surfaces are final up to b1
    if (g.open[side].x1 < b1) g.open[side].x1 = b1;
    this._decorate(g.decoX, b1, hz, p);
    g.decoX = M.max(g.decoX, b1);
  };

  World.prototype._placeFinish = function (p) {
    var g = this.gen, u = this.layout.unit, G = CONFIG.gen;
    var np = { level: p.level + 1, startX: p.finishX, finishX: p.finishX + this.levelUnits(p.level + 1) * u };
    this.plans.push(np); g.planIdx = this.plans.length - 1;
    var end = p.finishX + G.finishClear * u;
    g.cursor = M.max(g.cursor, end + G.breather * this._capFor(np, np.startX));
    this.calm.push({ x0: p.finishX - G.finishClear * u, x1: g.cursor, why: 'door' });   // the door's breather
    g.frontier = M.max(g.frontier, end);
    if (g.open.floor.x1 < g.frontier) g.open.floor.x1 = g.frontier;
    if (g.open.ceil.x1 < g.frontier) g.open.ceil.x1 = g.frontier;
    this._decorate(g.decoX, g.frontier, null, p);
    g.decoX = M.max(g.decoX, g.frontier);
  };

  World.prototype._nearFinish = function (x, d) {
    for (var i = 0; i < this.plans.length; i++) if (M.abs(this.plans[i].finishX - x) < d) return true;
    return false;
  };
  /** One snowflake tint per pattern, cycling kind 0 → 1 → 2. */
  World.prototype._nextKind = function () { var k = this.gen.kind; this.gen.kind = (k + 1) % 3; return k; };
  World.prototype._addLeaf = function (x, y, kind) {
    var u = this.layout.unit, r = this.leafRng, LF = CONFIG.leaf;
    var f = { id: this._id++, x: x, y: y, prevX: x, prevY: y, baseX: x, baseY: y, kind: kind, r: LF.r * u,
      phase: r.range(0, 6.283), ph2: r.range(0, 6.283), omega: r.range(LF.omega[0], LF.omega[1]),
      ax: r.range(LF.ax[0], LF.ax[1]) * u, ay: r.range(LF.ay[0], LF.ay[1]) * u, wx: LF.wx * u, wy: LF.wy * u,
      dw1: r.range(LF.driftW[0], LF.driftW[1]), dw2: r.range(LF.driftW[0], LF.driftW[1]),
      dph1: r.range(0, 6.283), dph2: r.range(0, 6.283),
      bw: 2 * M.PI / r.range(LF.blink[0], LF.blink[1]), bph: r.range(0, 6.283),
      spinW: r.range(LF.spinW[0], LF.spinW[1]) * (r.chance(0.5) ? 1 : -1), rot0: r.range(0, 6.283),
      rot: 0, prevRot: 0, face: 1, blink: 1, state: 'fly', t: 0, sp: null, still: false };
    this._leafPose(f);
    f.prevX = f.x; f.prevY = f.y; f.prevRot = f.rot;
    this.leaves.push(f);
    return f;
  };
  /** Half-size of the box a snowflake's swirl can ever reach around its base (px): {hx, hy} (pure). */
  World.prototype.hoverBox = function () {
    var u = this.layout.unit, LF = CONFIG.leaf;
    return { hx: (LF.ax[1] * (1 + LF.flutter) + LF.wx) * u, hy: (LF.ay[1] * (1 + LF.dip) + LF.wy) * u };
  };
  /** Swirl pose at world time (deterministic, frame-rate independent; formulas at CONFIG.leaf): a sideways sway with a
   *  flutter, a pendulum dip and a slow sink-and-lift, plus a slow two-sine drift. rot = a slow continuous spin
   *  (unwrapped, so prevRot → rot lerps cleanly), a little faster mid-swing; face is always +1 (a flake is symmetric).
   *  blink = a soft twinkle ≥ 0.45. A `still` flake stays at its base and does not spin (exact tests). */
  World.prototype._leafPose = function (f) {
    var LF = CONFIG.leaf, T = this.time;
    var bs = 0.5 + 0.5 * M.sin(f.bw * T + f.bph);
    f.blink = LF.blinkMin + (1 - LF.blinkMin) * bs * bs;
    f.face = 1;
    if (f.still) { f.x = f.baseX; f.y = f.baseY; f.rot = 0; return; }
    var a = f.omega * T + f.phase;
    f.x = f.baseX + f.ax * (M.sin(a) + LF.flutter * M.sin(LF.flutterK * a)) + f.wx * M.sin(f.dw1 * T + f.dph1);
    f.y = f.baseY + f.ay * (M.sin(LF.sinkK * f.omega * T + f.ph2) + LF.dip * M.cos(2 * a)) + f.wy * M.sin(f.dw2 * T + f.dph2);
    // spin rate w·(1 + spinGain·cos²a): integrated in closed form, so rot is continuous and identical at any frame rate
    f.rot = f.rot0 + f.spinW * (T + LF.spinGain * (T / 2 + M.sin(2 * a) / (4 * f.omega)));
  };
  /** Can a snowflake hover around (x, y)? Its whole hover box (+ r + obClear) clear of obstacles, not on a door, not on
   *  another snowflake. */
  World.prototype._leafOk = function (x, y) {
    var u = this.layout.unit, LF = CONFIG.leaf, rr = (LF.r + LF.obClear) * u, hb = this.hoverBox(), i;
    for (i = 0; i < this.obstacles.length; i++) {
      var ob = this.obstacles[i];
      var top = ob.side === 'floor' ? this.layout.floorY - ob.h : this.layout.ceilY;
      var dx = M.max(0, M.abs(x - ob.x) - ob.w / 2 - hb.hx), dy = M.max(0, M.abs(y - (top + ob.h / 2)) - ob.h / 2 - hb.hy);
      if (dx * dx + dy * dy < rr * rr) return false;
    }
    if (this._nearFinish(x, 0.9 * u)) return false;
    var md = LF.minGap * u;
    for (i = this.leaves.length - 1; i >= 0 && i >= this.leaves.length - 24; i--) {
      var f = this.leaves[i];
      if (M.abs(f.baseX - x) < md && M.abs(f.baseY - y) < md) return false;
    }
    return true;
  };

  /** Snowflake arcs, lines and clusters in [s, e] (final track there). hz = the hazard ending at e. */
  World.prototype._decorate = function (s, e, hz, p) {
    var r = this.leafRng, u = this.layout.unit, Z = CONFIG.zones[p.level % 4];
    if (e <= s) return;
    var K = this.D.leafK === undefined ? 1 : this.D.leafK;    // background density per difficulty
    if (hz && r.chance(Z.arc * K)) this._arc(hz, s);          // snowflakes along the flip this hazard forces
    var n = 1 + M.floor((e - s) / (CONFIG.gen.patternEvery * u));
    for (var k = 0; k < n; k++) if (r.chance(Z.line * K)) { if (r.chance(0.72)) this._line(s, e); else this._cluster(s, e); }
    this._supply(s, e);
  };

  /** Supply rule (CONFIG.gen.supply, MECHANICS §7): no stretch longer than supply × comboWindow seconds of travel
   *  without a snowflake. Looks at the furthest snowflake so far and, while the next one is due inside [s, e], drops a
   *  short line of 3 (else a single snowflake) on a clear surface in the last (1 − supplyFrom) of the gap. With chance
   *  difficulty.away it goes on the surface Mochi just dodged a hazard on (catching it costs a flip), else random. */
  World.prototype._supply = function (s, e) {
    var Gs = CONFIG.gen.supply, last = -Infinity, xs = [], i, guard = 0;
    if (!Gs || e <= s) return;
    for (i = this.leaves.length - 1; i >= 0 && i >= this.leaves.length - 60; i--) {
      var bx = this.leaves[i].baseX;
      if (bx < s) last = M.max(last, bx); else xs.push(bx);   // before the stretch / placed in it just now
    }
    if (!isFinite(last)) last = s;
    xs.sort(function (p, q) { return p - q; });
    xs.push(Infinity);                                         // the stretch end: fill only what is already due
    for (i = 0; i < xs.length; i++) {
      while (guard++ < 40) {
        var G = Gs * this.comboWindow * this.speedTarget(M.max(last, s));
        if (last + G > M.min(xs[i], e)) break;                 // the next snowflake is close enough
        var a = M.max(s, last + CONFIG.gen.supplyFrom * G), b = M.min(e, M.max(a, last + G));
        var x = this._supplyAt(a, b, e);
        last = x === null ? b : x;                             // no room here (rare): try again further on
      }
      if (isFinite(xs[i])) last = M.max(last, xs[i]);
    }
  };
  /** One supply pattern starting in [a, b] (must end before e): 3 in a line, else 1; → furthest x placed | null. */
  World.prototype._supplyAt = function (a, b, e) {
    var u = this.layout.unit, r = this.leafRng, sp = CONFIG.leaf.spacing * u, pad = 0.3 * u;
    var away = this.D.away === undefined ? 0 : this.D.away;
    for (var n = 3; n >= 1; n -= 2) {
      for (var tries = 0; tries < 6; tries++) {
        var x = r.range(a, b), first = r.chance(away) ? this._awaySide(x) : (r.chance(0.5) ? 'floor' : 'ceil');
        var len = (n - 1) * sp;
        if (x + len + pad > e) continue;
        for (var t = 0; t < 2; t++) {
          var side = t ? opp(first) : first, y = this.standY(side), ok = this.clearRange(side, x - pad, x + len + pad), i;
          for (i = 0; i < n && ok; i++) ok = this._leafOk(x + i * sp, y);
          if (!ok) continue;
          var kind = this._nextKind();
          for (i = 0; i < n; i++) this._addLeaf(x + i * sp, y, kind);
          return x + len;
        }
      }
    }
    return null;
  };
  /** The surface of the last hazard that ends before x: Mochi had to dodge it, so she runs on the OTHER one —
   *  a snowflake placed here costs a flip ("in the hazard's shadow"). */
  World.prototype._awaySide = function (x) {
    for (var i = this.hazards.length - 1; i >= 0; i--) if (this.hazards[i].x1 <= x) return this.hazards[i].side;
    return 'ceil';
  };

  World.prototype._arc = function (hz, s) {
    var u = this.layout.unit, tF = this.flightTime(), S = this.speedTarget(hz.x0), F = S * tF;
    var fx = hz.x0 - F - CONFIG.gen.arcLead * u;
    if (fx < s + 0.2 * u) return;
    var side = hz.side, y0 = this.standY(side), dir = side === 'floor' ? -1 : 1;
    var g = CONFIG.g * u / 100, k = CONFIG.kick * u / 100, kind = this._nextKind();
    for (var i = 0; i < 4; i++) {
      var t = tF * (0.22 + 0.2 * i), x = fx + S * t, y = y0 + dir * (k * t + 0.5 * g * t * t);
      if (this._leafOk(x, y)) this._addLeaf(x, y, kind);
    }
  };
  World.prototype._line = function (s, e) {
    var u = this.layout.unit, r = this.leafRng, n = r.int(3, 5), len = (n - 1) * CONFIG.leaf.spacing * u;
    for (var tries = 0; tries < 4; tries++) {
      var a = s + 0.5 * u, b = e - 0.5 * u - len;
      if (b < a) return;
      var x0 = r.range(a, b), side = r.chance(0.5) ? 'floor' : 'ceil';
      if (!this.clearRange(side, x0 - 0.5 * u, x0 + len + 0.5 * u)) side = opp(side);
      if (!this.clearRange(side, x0 - 0.5 * u, x0 + len + 0.5 * u)) continue;
      var y = this.standY(side), ok = true, i;
      for (i = 0; i < n && ok; i++) ok = this._leafOk(x0 + i * CONFIG.leaf.spacing * u, y);
      if (!ok) continue;
      var kind = this._nextKind();
      for (i = 0; i < n; i++) this._addLeaf(x0 + i * CONFIG.leaf.spacing * u, y, kind);
      return;
    }
  };
  World.prototype._cluster = function (s, e) {
    var u = this.layout.unit, r = this.leafRng;
    for (var tries = 0; tries < 4; tries++) {
      var a = s + 0.8 * u, b = e - 0.8 * u;
      if (b < a) return;
      var cx = r.range(a, b), side = r.chance(0.5) ? 'floor' : 'ceil';
      if (!this.clearRange(side, cx - 0.8 * u, cx + 0.8 * u)) side = opp(side);
      if (!this.clearRange(side, cx - 0.8 * u, cx + 0.8 * u)) continue;
      var sy = this.standY(side), dir = side === 'floor' ? -1 : 1;
      var pts = [[cx - 0.32 * u, sy], [cx, sy + dir * 0.3 * u], [cx + 0.32 * u, sy]], ok = true, i;
      for (i = 0; i < 3 && ok; i++) ok = this._leafOk(pts[i][0], pts[i][1]);
      if (!ok) continue;
      var kind = this._nextKind();
      for (i = 0; i < 3; i++) this._addLeaf(pts[i][0], pts[i][1], kind);
      return;
    }
  };

  // ------------------------------------------------------------------ input
  /** Tap: flip now if standing (or within coyote time), else keep the press for CONFIG.buffer s. */
  World.prototype.flip = function () {
    var h = this.hero;
    if (this.phase !== 'run' || h.state === 'rescue') return false;
    if (h.grounded || h.coyote > 0) { this._doFlip(); return true; }
    h.buffer = CONFIG.buffer;
    return false;
  };
  World.prototype._doFlip = function () {
    var h = this.hero, u = this.layout.unit / 100;
    h.grav = -h.grav;
    h.vy = h.grav * CONFIG.kick * u;
    h.grounded = false; h.side = null; h.state = 'air'; h.coyote = 0; h.buffer = 0;
    h.turn = { from: h.flipT, to: h.grav < 0 ? 1 : 0, t: 0, dur: this.flightTime() * CONFIG.turnK };
    this.stats.flips++;
    this.events.push({ type: 'flip', grav: h.grav });
  };

  // ------------------------------------------------------------------ loop
  World.prototype.update = function (dt) {
    if (!(dt > 0)) return;
    this.acc += M.min(dt, CONFIG.maxFrame);
    var h = CONFIG.step;
    while (this.acc >= h) { this._step(h); this.acc -= h; }
    this.alpha = this.acc / h;
  };
  World.prototype.drainEvents = function () { var e = this.events; this.events = []; return e; };

  World.prototype._step = function (dt) {
    var hero = this.hero, L = this.layout, u = L.unit, i;
    // ---- prev* for the renderer's lerp
    this.cam.prevX = this.cam.x; hero.prevX = hero.x; hero.prevY = hero.y; hero.prevFlipT = hero.flipT;
    hero.lamp.prevX = hero.lamp.x; hero.lamp.prevY = hero.lamp.y;
    for (i = 0; i < this.leaves.length; i++) { var f0 = this.leaves[i]; f0.prevX = f0.x; f0.prevY = f0.y; f0.prevRot = f0.rot; }
    if (this.drone) { this.drone.prevX = this.drone.x; this.drone.prevY = this.drone.y; }
    this.time += dt;
    var run = this.phase === 'run';

    // ---- scroll
    if (run) {
      this.speed += (this.speedTarget(hero.x) - this.speed) * (1 - M.exp(-CONFIG.speedEase * dt));
    } else {
      this.overT += dt;
      var q = clamp(1 - this.overT / CONFIG.overStop, 0, 1);
      this.speed = this._overV * q * q;                      // ease-out to a stop
    }
    var dx = this.speed * dt;
    this.cam.x += dx;
    hero.x = this.cam.x + L.heroX;
    this.distance += dx / u; this.stats.distance = this.distance;
    hero.runPhase = (hero.runPhase + dx / (CONFIG.stride * u)) % 1;

    // ---- Mochi
    if (hero.state === 'rescue') this._stepRescue(dt);
    else this._stepHero(dt, run);

    // turn-over (eased, time-based so it reads the same at any speed)
    if (hero.turn) {
      hero.turn.t += dt;
      hero.flipT = lerp(hero.turn.from, hero.turn.to, smooth(hero.turn.t / hero.turn.dur));
      if (hero.turn.t >= hero.turn.dur) { hero.flipT = hero.turn.to; hero.turn = null; }
    }
    if (hero.buffer > 0) hero.buffer = M.max(0, hero.buffer - dt);
    if (hero.invuln > 0) hero.invuln = M.max(0, hero.invuln - dt);
    hero.squash *= M.exp(-CONFIG.squashDecay * dt); if (hero.squash < 1e-3) hero.squash = 0;
    hero.knock *= M.exp(-CONFIG.knockDecay * dt); if (hero.knock < 1e-3) hero.knock = 0;
    hero.bumpT += dt; hero.happyT += dt;
    this._lampPos();

    // ---- the melt timer (before bumps and catches, which refill it to the full window)
    this._stepLantern(dt, run);

    // ---- obstacles
    for (i = 0; i < this.obstacles.length; i++) { var o = this.obstacles[i]; if (o.hit) o.hitT += dt; }
    if (run && hero.state !== 'rescue' && hero.invuln <= 0) this._collide();

    // ---- snowflakes, door
    this._stepLeaves(dt, run && hero.state !== 'rescue');
    if (run) {
      var p = this.plans[this.planIdx];
      if (hero.x >= p.finishX) this._finishLevel(p);
    }
    this._syncLevel();
    this.lightView += (this.light - this.lightView) * (1 - M.exp(-CONFIG.light.viewEase * dt));

    // ---- Puffy flying out
    if (this.drone && this.drone.state === 'out') this._stepDroneOut(dt);

    // ---- track
    this._generate();
    if (++this._cullN >= 30) { this._cullN = 0; this._cull(); }
  };

  World.prototype._stepHero = function (dt, run) {
    var h = this.hero, L = this.layout, u = L.unit, uu = u / 100;
    if (h.grounded) {
      if (!this._supported(h.side)) {                        // ran off an edge: start falling, coyote time
        h.grounded = false; h.state = 'air'; h.coyote = CONFIG.coyote; h.vy = 0;
        h._from = h.side; h.side = null;
      } else {
        h.y = this.standY(h.side); h.vy = 0;
        return;
      }
    }
    // airborne: constant pull toward the current surface
    h.coyote = M.max(0, h.coyote - dt);
    var g = CONFIG.g * uu, vmax = CONFIG.maxVy * uu;
    h.vy = clamp(h.vy + h.grav * g * dt, -vmax, vmax);
    h.y += h.vy * dt;
    var side = h.grav > 0 ? 'floor' : 'ceil', sy = this.standY(side), tol = CONFIG.stepUp * u;
    var crossed = h.grav > 0 ? h.y >= sy : h.y <= sy;
    var wasAbove = h.grav > 0 ? h.prevY <= sy + tol : h.prevY >= sy - tol;
    if (crossed && wasAbove && this._supported(side)) {
      var sp = M.abs(h.vy);
      h.y = sy; h.vy = 0; h.grounded = true; h.side = side; h.state = 'run'; h.coyote = 0;
      h.flipT = side === 'ceil' ? 1 : 0; h.turn = null;
      h.squash = clamp(CONFIG.squashMax * sp / (CONFIG.squashRef * uu), CONFIG.squashMin, CONFIG.squashMax);
      this.events.push({ type: 'land', side: side, speed: sp });
      if (h.buffer > 0 && run) this._doFlip();
      return;
    }
    if (!run) {                                              // game over: let her settle, never fly off forever
      if (h.y > L.floorY + 4 * u || h.y < L.ceilY - 4 * u) h.vy = 0;
      return;
    }
    if (h.y > this._fallY('floor')) this._fall('floor');
    else if (h.y < this._fallY('ceil')) this._fall('ceil');
  };

  World.prototype._collide = function () {
    var h = this.hero, L = this.layout, u = L.unit, hb = CONFIG.heroBox * u / 2;
    for (var i = 0; i < this.obstacles.length; i++) {
      var ob = this.obstacles[i];
      if (ob.hit) continue;
      var hk = this.D.hitK, hw = ob.w * CONFIG.obHitW * hk / 2;
      if (h.x + hb < ob.x - hw || h.x - hb > ob.x + hw) continue;
      var hh = ob.h * CONFIG.obHitH * hk, top, bot;
      if (ob.side === 'floor') { bot = L.floorY; top = bot - hh; } else { top = L.ceilY; bot = top + hh; }
      if (h.y + hb < top || h.y - hb > bot) continue;
      ob.hit = true; ob.hitT = 0;
      h.invuln = CONFIG.invuln; h.bumpT = 0; h.knock = 1;
      this.stats.bumps++;
      this.events.push({ type: 'bump', ob: ob });
      this._hitCombo();
      this._loseHeart();
      return;
    }
  };

  // ------------------------------------------------------------------ the snow jar (DESIGN §5.1.1)
  /** mult and meter from combo: mult = min(max, 1 + ⌊combo/every⌋), meter = (combo % every)/every (1 at the top). */
  World.prototype._setMult = function () {
    var C = CONFIG.combo;
    this.mult = M.min(C.max, 1 + M.floor(this.combo / C.every));
    this.meter = this.mult >= C.max ? 1 : (this.combo % C.every) / C.every;
    if (this.mult > this.stats.maxMult) this.stats.maxMult = this.mult;
  };
  /** Is world x inside a calm stretch (safe start, level-door breather)? (pure) */
  World.prototype.calmAt = function (x) {
    for (var i = 0; i < this.calm.length; i++) if (x >= this.calm[i].x0 && x <= this.calm[i].x1) return true;
    return false;
  };
  /** The melt timer: runs while playing with a lit jar; frozen during a rescue and in calm stretches. When it
   *  runs out the multiplier steps down one tier (meter empty at that tier, timer refilled); at ×1 the jar goes
   *  out (combo 0). Every step down is a 'comboDrop' event. */
  World.prototype._stepLantern = function (dt, run) {
    this.comboPaused = !run || this.hero.state === 'rescue' || this.calmAt(this.hero.x);
    if (this.combo <= 0) { this.comboT = 0; return; }
    if (this.comboPaused) return;
    this.comboT -= dt;
    if (this.comboT > 0) return;
    if (this.mult > 1) {
      this.combo = (this.mult - 2) * CONFIG.combo.every;
      this._setMult();
      this.comboT = this.combo > 0 ? this.comboWindow : 0;
    } else {
      this.combo = 0; this._setMult(); this.comboT = 0;
    }
    this.stats.drops++;
    this.events.push({ type: 'comboDrop', mult: this.mult, combo: this.combo });
  };
  /** A bump or a fall: Normal/Hard reset the combo, Easy halves it (difficulty.comboKeep); the timer is refilled. */
  World.prototype._hitCombo = function () {
    var was = this.combo, now = M.floor(was * this.D.comboKeep);
    if (was >= 2) this.events.push({ type: 'comboBreak', combo: was, to: now });
    this.combo = now;
    this._setMult();
    this.comboT = now > 0 ? this.comboWindow : 0;
  };
  World.prototype._loseHeart = function () {
    this.hearts = M.max(0, this.hearts - 1);
    this.events.push({ type: 'heartLost', hearts: this.hearts });
    if (this.hearts <= 0 && this.phase === 'run') {
      this.phase = 'over'; this.overT = 0; this._overV = this.speed;
      this.events.push({ type: 'gameOver' });
    }
  };

  // ------------------------------------------------------------------ fall + Puffy's rescue
  /** y past which Mochi has left the kitchen band. Capped so the fall and the rescue stay on screen (16:9 is only
   *  540 tall: floorY + 1.3 u would be below the bottom edge) and clear of the HUD at the top. */
  World.prototype._fallY = function (side) {
    var L = this.layout, u = L.unit;
    return side === 'floor' ? M.min(L.floorY + CONFIG.fallOut * u, L.height - 0.45 * u)
                            : M.max(L.ceilY - CONFIG.fallOut * u, 0.75 * u);
  };
  World.prototype._fall = function (fromSide) {
    var h = this.hero;
    this.stats.falls++;
    this.events.push({ type: 'fall' });
    this._hitCombo();
    this._loseHeart();
    if (this.phase !== 'run') return;                        // the last heart: no rescue, game over
    var L = this.layout, u = L.unit;
    h.state = 'rescue'; h.grounded = false; h.side = null; h.coyote = 0; h.buffer = 0;
    var tg = this._rescueTarget(fromSide, h.x + this.speed * (CONFIG.droneIn + CONFIG.carry));
    var hs = tg.side === 'floor' ? -1 : 1;                    // Puffy above Mochi (floor drop) / below her (ceiling)
    var sx = L.heroX - 3 * u, sy = fromSide === 'floor' ? L.floorY - 0.6 * u : L.ceilY + 0.6 * u;
    this.drone = { x: this.cam.x + sx, y: sy, prevX: this.cam.x + sx, prevY: sy, state: 'in', t: 0, flipY: hs > 0, side: tg.side };
    this.rescue = { t: 0, sx: sx, sy: sy, hs: hs, side: tg.side, x: tg.x, catchY: h.y, dur: 0, fromT: h.flipT };
  };

  /** The first spot at/after x where a surface is safe for a drop + a short run (prefer the one she fell from). */
  World.prototype._rescueTarget = function (fromSide, x) {
    var u = this.layout.unit, ahead = CONFIG.rescueAhead * u + 0.5 * this.D.reaction * this.speed;
    var lim = x + 4 * this.layout.width, best = null;
    var sides = [fromSide, opp(fromSide)];
    for (var k = 0; k < 2; k++) {
      for (var cx = x; cx < lim; cx += 0.1 * u) {
        if (this.clearRange(sides[k], cx - 0.4 * u, cx + ahead)) {
          if (!best || cx < best.x - u) best = { side: sides[k], x: cx };
          break;
        }
      }
    }
    return best || { side: 'floor', x: x };
  };

  World.prototype._stepRescue = function (dt) {
    var h = this.hero, d = this.drone, R = this.rescue, L = this.layout, u = L.unit;
    R.t += dt; d.t += dt;
    var hang = CONFIG.hang * u;
    if (d.state === 'in') {
      h.vy *= M.exp(-CONFIG.catchDamp * dt);                 // she dangles to a stop as Puffy reaches her
      h.y += h.vy * dt;
      var lo = L.height - 0.4 * u, hi = 0.7 * u;            // …and never dangles off screen
      if (h.y > lo) { h.y = lo; h.vy = 0; } else if (h.y < hi) { h.y = hi; h.vy = 0; }
      var e = smooth(d.t / CONFIG.droneIn);
      d.x = this.cam.x + lerp(R.sx, L.heroX, e);
      d.y = lerp(R.sy, h.y + R.hs * hang, e);
      if (d.t >= CONFIG.droneIn) {
        d.state = 'carry'; d.t = 0; h.vy = 0;
        R.catchY = h.y; R.fromT = h.flipT;
        R.dur = M.max(CONFIG.carry, (R.x - h.x) / M.max(1, this.speed));
        h.turn = null;
      }
      return;
    }
    if (d.state === 'carry') {
      var k = smoother(d.t / R.dur), ty = this.standY(R.side);
      h.y = lerp(R.catchY, ty, k);
      h.flipT = lerp(R.fromT, R.side === 'ceil' ? 1 : 0, smooth(d.t / R.dur));
      d.x = this.cam.x + L.heroX;
      d.y = h.y + R.hs * hang;
      if (d.t >= R.dur) {
        if (!this.clearRange(R.side, h.x - 0.3 * u, h.x + 0.6 * u)) {   // the spot scrolled onto a hazard: hold on
          var tg = this._rescueTarget(R.side, h.x);
          R.side = tg.side; R.x = tg.x; R.catchY = h.y; R.fromT = h.flipT; d.t = 0;
          R.dur = M.max(0.3, (tg.x - h.x) / M.max(1, this.speed));
          R.hs = tg.side === 'floor' ? -1 : 1; d.flipY = R.hs > 0; d.side = tg.side;
          return;
        }
        h.y = ty; h.vy = 0; h.grounded = true; h.side = R.side; h.grav = R.side === 'floor' ? 1 : -1;
        h.flipT = R.side === 'ceil' ? 1 : 0; h.state = 'run'; h.invuln = CONFIG.invuln; h.squash = 0.45;
        d.state = 'out'; d.t = 0; R.outX = L.heroX; R.outY = d.y;
        this.events.push({ type: 'rescue' });
      }
    }
  };
  World.prototype._stepDroneOut = function (dt) {
    var d = this.drone, R = this.rescue, L = this.layout, u = L.unit;
    d.t += dt;
    var e = d.t / CONFIG.droneOut; e = e * e;               // accelerates away
    d.x = this.cam.x + R.outX + 3.2 * u * e;
    d.y = R.outY + (R.hs < 0 ? -1 : 1) * 3 * u * e;
    if (d.t >= CONFIG.droneOut) { this.drone = null; this.rescue = null; }
  };

  // ------------------------------------------------------------------ snowflakes (leaves[])
  World.prototype._stepLeaves = function (dt, canCatch) {
    var h = this.hero, u = this.layout.unit, LF = CONFIG.leaf, hb = CONFIG.heroBox * u / 2;
    var cr = LF.r * u * this.D.catchK, keep = 0, list = this.leaves;
    for (var i = 0; i < list.length; i++) {
      var f = list[i];
      f.t += dt;
      if (f.state === 'fly') {
        this._leafPose(f);
        if (canCatch && M.abs(f.x - h.x) < hb + cr + 1) {
          var cx = clamp(f.x, h.x - hb, h.x + hb), cy = clamp(f.y, h.y - hb, h.y + hb);
          if ((f.x - cx) * (f.x - cx) + (f.y - cy) * (f.y - cy) <= cr * cr) this._catch(f);
        }
      } else if (f.state === 'caught') {
        // spiral into Mochi: radius shrinks smoothly to 0 while the angle sweeps `turns` around him
        var sp = f.sp, k = clamp(f.t / LF.caughtT, 0, 1);
        var e = smooth(k), rad = sp.r0 * (1 - e), ang = sp.a0 + sp.dir * LF.turns * 2 * M.PI * e;
        f.x = h.x + rad * M.cos(ang); f.y = h.y + rad * M.sin(ang);
        f.rot += sp.dir * LF.spin * dt;
        if (f.t >= LF.caughtT) f.state = 'gone';
      }
      if (f.state !== 'gone') list[keep++] = f;
    }
    list.length = keep;
  };
  World.prototype._catch = function (f) {
    var h = this.hero, dx = f.x - h.x, dy = f.y - h.y;
    f.t = 0; f.state = 'caught';
    f.sp = { r0: M.max(1e-3, M.sqrt(dx * dx + dy * dy)), a0: M.atan2(dy, dx), dir: dy * h.grav < 0 ? 1 : -1 };
    f.blink = 1;                                           // a bright flash as it is scooped up
    this.combo++; this.maxCombo = M.max(this.maxCombo, this.combo);
    var was = this.mult;
    this._setMult();
    this.comboT = this.comboWindow;                         // every catch refills the melt timer
    var m = this.mult, pts = CONFIG.leafPoints * m;
    this.score += pts; this.stats.caught++; h.happyT = 0;
    this.events.push({ type: 'catch', leaf: f, x: f.x, y: f.y, combo: this.combo, mult: m, points: pts, meter: this.meter });
    if (m > was) this.events.push({ type: 'combo', combo: this.combo, mult: m });
  };

  // ------------------------------------------------------------------ levels
  World.prototype._finishLevel = function (p) {
    var zone = p.level % 4, loop = M.floor(p.level / 4);
    var bonus = CONFIG.finishBonus * (zone + 1) * (loop + 1);
    this.score += bonus;
    this.events.push({ type: 'finish', x: p.finishX, bonus: bonus });
    if (this.hearts < this.maxHearts) {
      this.hearts = M.min(this.maxHearts, this.hearts + CONFIG.heartReward);
      this.events.push({ type: 'heartGain', hearts: this.hearts });
    }
    if (!this.plans[this.planIdx + 1]) this.plans.push({ level: p.level + 1, startX: p.finishX, finishX: Infinity });
    this.planIdx++;
    this.stats.levels++;
    this.events.push({ type: 'levelUp', level: p.level + 1, zone: (p.level + 1) % 4, bonus: bonus });
    this._syncLevel();                                       // after levelUp: a 'lampsOn' of the new floor follows it
  };

  /** Jump to floor i: the track ahead of Mochi is rebuilt (a safe start), score and hearts are kept. */
  World.prototype.gotoLevel = function (i) {
    i = M.max(0, i | 0);
    var h = this.hero, u = this.layout.unit, x = h.x;
    if (h.state === 'rescue') {
      h.state = 'run'; h.grounded = true; h.side = 'floor'; h.grav = 1; h.y = this.standY('floor'); h.vy = 0;
      h.flipT = 0; h.turn = null; h.invuln = M.max(h.invuln, 1);
      this.drone = null; this.rescue = null;
    }
    this.obstacles = this.obstacles.filter(function (o) { return o.x + o.w / 2 < x - u; });
    this.hazards = this.hazards.filter(function (z) { return z.x1 < x - u; });
    this.leaves = this.leaves.filter(function (f) { return f.x < x - 0.5 * u; });
    this.calm = this.calm.filter(function (c) { return c.x1 < x; });
    var self = this, open = {};
    ['floor', 'ceil'].forEach(function (side) {           // cut the track ahead; solid under Mochi on both surfaces
      var a = self._spans(side);
      while (a.length && a[a.length - 1].x0 > x) a.pop();
      var last = a[a.length - 1];
      if (!last || last.x1 < x - 0.6 * u) { last = { x0: x - 0.6 * u, x1: x }; a.push(last); }
      last.x1 = x; open[side] = last;
    });
    this._startTrack(x, i, open.floor, open.ceil);
    this.speed = this.speedTarget(x);
    this.phase = 'run';
    this.events.push({ type: 'levelUp', level: i, zone: i % 4, bonus: 0 });
    this._generate();
    this._syncLevel();
  };
  // ------------------------------------------------------------------ resize / rotate
  /** New logical size: re-anchors everything (x scaled by the unit ratio; y kept relative to the kitchen band). */
  World.prototype.setLayout = function (w, h) {
    var old = this.layout, L = computeLayout(w, h);
    if (L.width === old.width && L.height === old.height) return;
    var k = L.unit / old.unit, m0 = old.midY, m1 = L.midY;
    function Y(v) { return m1 + (v - m0) * k; }
    this.layout = L;
    var i, hero = this.hero;
    hero.x *= k; hero.vy *= k;
    hero.y = hero.grounded ? this.standY(hero.side) : Y(hero.y);
    this.cam.x = hero.x - L.heroX;
    this.speed *= k; this._overV *= k;
    var sc = function (arr) { for (var j = 0; j < arr.length; j++) { arr[j].x0 *= k; arr[j].x1 *= k; } };
    sc(this.roofs); sc(this.rails); sc(this.hazards);
    for (i = 0; i < this.obstacles.length; i++) { var o = this.obstacles[i]; o.x *= k; o.w *= k; o.h *= k; }
    for (i = 0; i < this.leaves.length; i++) {
      var f = this.leaves[i];
      f.x *= k; f.baseX *= k; f.y = Y(f.y); f.baseY = Y(f.baseY); f.r *= k;
      f.ax *= k; f.ay *= k; f.wx *= k; f.wy *= k;
      if (f.sp) f.sp.r0 *= k;
    }
    for (i = 0; i < this.lamps.length; i++) this.lamps[i].x *= k;
    for (i = 0; i < this.calm.length; i++) { this.calm[i].x0 *= k; this.calm[i].x1 *= k; }
    this._lampX *= k;
    for (i = 0; i < this.plans.length; i++) { this.plans[i].startX *= k; this.plans[i].finishX *= k; }
    var g = this.gen;
    g.cursor *= k; g.frontier *= k; g.decoX *= k;
    g.lastStart.floor *= k; g.lastStart.ceil *= k; g.lastEnd.floor *= k; g.lastEnd.ceil *= k;
    if (this.drone) { this.drone.x *= k; this.drone.y = Y(this.drone.y); }
    if (this.rescue) {
      var R = this.rescue;
      R.x *= k; R.catchY = Y(R.catchY); R.sx *= k; R.sy = Y(R.sy);
      if (R.outX !== undefined) { R.outX = R.outX * k; R.outY = Y(R.outY); }
    }
    this._lampPos();
    // no lerp streak on the next frame
    this.cam.prevX = this.cam.x; hero.prevX = hero.x; hero.prevY = hero.y; hero.prevFlipT = hero.flipT;
    hero.lamp.prevX = hero.lamp.x; hero.lamp.prevY = hero.lamp.y;
    for (i = 0; i < this.leaves.length; i++) { var q = this.leaves[i]; q.prevX = q.x; q.prevY = q.y; q.prevRot = q.rot; }
    if (this.drone) { this.drone.prevX = this.drone.x; this.drone.prevY = this.drone.y; }
    this._generate();
    this._syncLevel();
  };

  World.prototype._cull = function () {
    var cut = this.cam.x - this.layout.width * CONFIG.gen.behind, u = this.layout.unit;
    var sc = function (a) { var n = 0; while (n < a.length - 1 && a[n].x1 < cut) n++; if (n) a.splice(0, n); };
    sc(this.roofs); sc(this.rails);
    var n = 0; while (n < this.hazards.length && this.hazards[n].x1 < cut) n++; if (n) this.hazards.splice(0, n);
    this.obstacles = this.obstacles.filter(function (o) { return o.x + o.w / 2 >= cut; });
    this.leaves = this.leaves.filter(function (f) { return f.x >= cut - u; });
    n = 0; while (n < this.lamps.length && this.lamps[n].x < cut - u) n++; if (n) this.lamps.splice(0, n);
    this.calm = this.calm.filter(function (c) { return c.x1 >= cut; });
    var keepFrom = 0; while (keepFrom < this.planIdx - 1) keepFrom++;
    if (keepFrom > 0) { this.plans.splice(0, keepFrom); this.planIdx -= keepFrom; this.gen.planIdx -= keepFrom; }
  };

  // ------------------------------------------------------------------ test hooks
  /** Hand-made track (tests). x values in UNITS relative to Mochi's current x; y offsets in units.
   *  spec = { roofs: [[a,b],…] (floor), rails: [[a,b],…] (ceiling) (default: solid everywhere),
   *           obstacles: [{kind:'vent'|'sign', variant, x}], leaves: [{x, side:'floor'|'ceil'|'mid', dy, kind, still}],
   *           finish: units | null, calm: [[a,b],…] (jar-timer pauses, units) }
   *  (leaf.still: a snowflake that holds still at its base, for exact tests). A finite finish also gets the door's
   *  calm stretch (finishClear before it to finishClear + breather after it), like the generator's doors. */
  World.prototype.setTrack = function (spec) {
    spec = spec || {};
    var u = this.layout.unit, X = this.hero.x, self = this;
    var mkSpans = function (list) {
      list = list || [[-50, 5000]];
      return list.map(function (s) { return { x0: X + s[0] * u, x1: X + s[1] * u }; }).sort(function (a, b) { return a.x0 - b.x0; });
    };
    this.roofs = mkSpans(spec.roofs); this.rails = mkSpans(spec.rails);
    this.obstacles = []; this.leaves = []; this.hazards = [];
    ['floor', 'ceil'].forEach(function (side) {
      var a = self._spans(side);
      for (var j = 0; j + 1 < a.length; j++) if (a[j + 1].x0 > a[j].x1) self.hazards.push({ kind: 'gap', side: side, x0: a[j].x1, x1: a[j + 1].x0, ob: null });
      if (a.length) self.hazards.push({ kind: 'gap', side: side, x0: a[a.length - 1].x1, x1: 1e12, ob: null });
    });
    (spec.obstacles || []).forEach(function (o) {
      var kind = o.kind === 'sign' ? 'sign' : 'vent', v = o.variant | 0, sz = CONFIG.obstacles[kind][v];
      var ob = { id: self._id++, kind: kind, variant: v, side: kind === 'vent' ? 'floor' : 'ceil', x: X + o.x * u, w: sz.w * u, h: sz.h * u, hit: false, hitT: 0, beacon: true };
      self.obstacles.push(ob);
      self.hazards.push({ kind: kind, side: ob.side, x0: ob.x - ob.w / 2, x1: ob.x + ob.w / 2, ob: ob });
    });
    this.hazards.sort(function (a, b) { return a.x0 - b.x0; });
    (spec.leaves || []).forEach(function (f) {
      var y = f.side === 'mid' ? self.layout.midY : self.standY(f.side || 'floor');
      var lf = self._addLeaf(X + f.x * u, y + (f.dy || 0) * u, (f.kind | 0) % 3);
      if (f.still) lf.still = true;
      self._leafPose(lf); lf.prevX = lf.x; lf.prevY = lf.y; lf.prevRot = lf.rot;
    });
    var fin = spec.finish === undefined || spec.finish === null ? Infinity : X + spec.finish * u;
    this.calm = (spec.calm || []).map(function (c) { return { x0: X + c[0] * u, x1: X + c[1] * u, why: 'test' }; });
    if (isFinite(fin)) this.calm.push({ x0: fin - CONFIG.gen.finishClear * u, x1: fin + CONFIG.gen.finishClear * u + CONFIG.gen.breather * this.speed, why: 'door' });
    this.plans = [{ level: this.level, startX: X, finishX: fin }]; this.planIdx = 0;
    this.gen.off = true; this.gen.planIdx = 0;
    this._syncLevel(true);
  };

  World.prototype.getState = function () {
    var h = this.hero, alive = 0;
    for (var i = 0; i < this.leaves.length; i++) if (this.leaves[i].state === 'fly') alive++;
    return {
      time: this.time, phase: this.phase, level: this.level, zone: this.zone, loop: this.loop,
      score: this.score, combo: this.combo, mult: this.mult, maxCombo: this.maxCombo,
      meter: this.meter, comboT: this.comboT, comboWindow: this.comboWindow, comboPaused: this.comboPaused,
      hearts: this.hearts, maxHearts: this.maxHearts, difficulty: this.difficulty,
      distance: this.distance, progress: this.progress, levelLen: this.levelLen, speed: this.speed,
      light: this.light, lampsOn: this.lampsOn, leaves: alive, seeAhead: this.seeAheadUnits(),
      cam: { x: this.cam.x },
      hero: { x: h.x, y: h.y, vy: h.vy, grav: h.grav, grounded: h.grounded, side: h.side, flipT: h.flipT,
        state: h.state, invuln: h.invuln, squash: h.squash, lamp: { x: h.lamp.x, y: h.lamp.y } },
      counts: { roofs: this.roofs.length, rails: this.rails.length, obstacles: this.obstacles.length,
        leaves: this.leaves.length, lamps: this.lamps.length, hazards: this.hazards.length, calm: this.calm.length },
      finish: this.finish ? this.finish.x : null,
      drone: this.drone ? this.drone.state : null,
      stats: JSON.parse(JSON.stringify(this.stats))
    };
  };

  MK.World = World;
})(window.MK = window.MK || {});
