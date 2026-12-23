/* Pebble's Dino Catch — PD.CONFIG + PD.DIFFICULTY + PD.ZONES + PD.World (headless, deterministic simulation)
 *
 * ============================== CONVENTIONS ==============================
 *  Units: logical px (960×540 scene), seconds, radians. y grows DOWN.
 *  update(dt) accepts any dt and runs fixed sub-steps of cfg.step (1/120 s) with an
 *  accumulator (w._acc = leftover time, 0..step). Results depend only on the seed and on
 *  the sub-step index at which setMove / setTarget / action / setPlayRange are called.
 *
 *  Render interpolation: at the START of every sub-step the previous position is saved as
 *  `_px,_py` on snail, on every item and `_px` on the ship.  drawX = _px + (x − _px) · (w._acc / w.cfg.step).
 *
 *  Internal ids (DESIGN table): snail = Pebble the little frog, star = egg (color 0 blue / 1 coral / 2 mint),
 *  gold = golden egg (worth 5), puff = pinecone, jet = Frog Hop, jar = the new nest (HUD meter),
 *  ship = Mama Hadro (the duck-billed dinosaur walking on the far bank), peek = Mama's crouch telegraph
 *  (dino footprint on the grass), helper = Sprout, Mama's baby long-neck (the twist, §5.1).
 *
 *  Drawing (DESIGN §2 / §4.1):
 *   - Pebble: body centre (snail.x, snail.y); y = 430 − hop (bob is render-only).
 *            face 1 = sprite as drawn (facing right), −1 = mirrored. tilt: POSITIVE = clockwise =
 *            leaning right. squash 0..1. flame 0..1 = Frog Hop push strength (legs stretched).
 *   - Basket: rim centre (rimX, rimY) = (x + sway, y − 39); sway = damped spring offset in px.
 *   - Mama:  feet centre (ship.x, ship.y = 318); dir ±1 = facing / walking (sprite faces right, mirrored
 *            for −1); turn = smooth −1..1 facing (optional squash-turn). Gait: stride 0..1 (one stride =
 *            70 px walked; frame = stride < 0.5 ? mama : mama_step), bob ≤ 0 px ADDED to y (negative = body
 *            up, 2.5 px twice per stride, scaled by walking speed), roll ±0.02 rad sway. crouch 0..1 eases up
 *            during the telegraph (body down crouch·6 px; mama_hup when crouch > 0.5) and releases at the
 *            launch; recoil 0..1 = the little *hup* hop (1 at launch, parabolic fall to 0 in hopTime; lift
 *            the body by recoil·8·(1 − crouch) px). bodyDY = bob + 6·crouch − 8·recoil·(1 − crouch) is the
 *            whole body offset (px, + = down): draw the body at y + bodyDY — continuous, no snap at the launch.
 *            aim 0..1 = the telegraph progress. Nest launch point (muzzleX, muzzleY) = (x − 12·dir, y − 112).
 *   - Items: centre (x, y), radius r, rotate(rot) — eggs TUMBLE (rotation only, never flip). 'peek' items
 *            wait invisibly in the nest; the footprint is drawn at (mark, 478) with alpha markA (fades in
 *            during peek, out after catch / landing). 'fall' = in the air (rising = vy < 0). 'caught' items
 *            sink into the catcher's basket: claim === 'helper' → Sprout's leaf basket, else Pebble's (draw
 *            before basket_front). 'ground': eggs bounce softly, roll a little, settle on their side and
 *            fade (never crack); pinecones bounce, roll, stop, fade. 'pop' = pinecone bouncing off harmlessly.
 *   - Sprout (helper): body centre (helper.x, helper.y = 428), face ±1 (sprite faces right), frame
 *            'idle'|'walk'|'catch', stride 0..1 (walk frame alternation, one stride = 40 px), leaf basket rim
 *            (rimX, rimY) = (x + 46·face, 376). on = false → not drawn.
 *
 *  Flight model (docs/MECHANICS.md §3): per item, both ways (up and down)
 *      vy += (g − k·vy)·h          (rising decelerates fast, falling approaches vT = g/k)
 *      vx += (wind.x·windK − kx·vx)·h
 *  Launch: vy0 is solved (bisection on the SAME discrete integrator) so the apex is at apexY; the time T
 *  to the rest rim height (391) and the unit sideways travel D follow, so vx0 = (target − muzzleX)/D lands
 *  exactly on the target without wind. Everything is cached per kind per level (vertical motion does not
 *  depend on x). In flight, `mark` is re-predicted every 0.1 s by forward integration with the current
 *  wind; the predicted path is cached (it._path) and drives predict() / itemAt() for the bot cheaply.
 * ========================================================================
 */
(function (PD) {
  'use strict';

  var ZONES = ['sunny', 'rain', 'wind', 'snow'];

  /* All tunables. Override per world with new PD.World({ config: {...} }). Arrays are per zone
   * [sunny, rain, wind, snow]. */
  var CONFIG = {
    // --- screen / timing
    width: 960, height: 540,
    step: 1 / 120,                 // s, fixed simulation sub-step (render interpolates)
    introDelay: 1.4,               // s, 'ready' banner, no eggs (Pebble can already move and hop)
    clearTime: 2.2,                // s, 'cleared' celebration before the next season
    jarGrace: 1.0,                 // s after the nest is full: eggs still flying can be caught, then 'cleared'
    firstDropDelay: 0.4,           // s after 'go' before the first crouch telegraph

    // --- scene geometry (DESIGN §2)
    groundY: 492,                  // px, the meadow floor (items land)
    hoverY: 430,                   // px, Pebble body centre at rest
    rimOff: 39,                    // px, rimY = snail.y − rimOff (391 at rest: the basket on Pebble's back)
    xMin: 70, xMax: 890,           // px, Pebble x clamp (setPlayRange changes it)
    dropMin: 80, dropMax: 880,     // px, target x range (∩ play range ± dropInset)
    dropInset: 10,                 // px, targets stay this far inside the play range
    catchHalfW: 36,                // px, catch half-width (+ item r × catchRFrac): a wide, forgiving basket
    catchRFrac: 0.5,

    // --- Mama Hadro walking on the far bank (internal id: ship; DESIGN §2 / §5.1)
    shipY: 318,                    // px, her feet line (world ship.y)
    shipMin: 180, shipMax: 780,    // px, Mama x range (∩ play range ∓ shipInset)
    shipInset: 110,                // px, she stays this far inside the play range (her tail + head are ~90 px each side)
    shipSpeed: [24, 26, 28, 22],   // px/s walking pace per season: a slow, readable stroll (DESIGN 22–30)
    shipAccel: 12,                 // px/s², ease in/out: v²/2a ≈ 28 px of slowing down before each turn, ~2 s to pace
    muzzleDX: -12, muzzleDY: 112,  // px, nest launch point = (x − 12·dir, y − 112): the nest on her back (sprite (104, 23) × 0.75)
    strideLen: 28,                 // px walked per full stride (two footfalls): frame = stride < 0.5 ? mama : mama_step
    shipBob: 1.8,                  // px, body rises 2.5 px twice per stride (|sin|, between footfalls), × walking speed
    shipRoll: 0.02,                // rad, side-to-side sway, once per stride (weight shifts from leg to leg)
    zoneSwell: [1, 1, 1, 1],       // × bob / roll per season (no sea swell on land: kept = 1 for the API)
    shipTurnRate: 3,               // 1/s, `turn` eases toward dir (render can squash-turn the sprite)
    crouchRate: 9,                 // 1/s, after the launch the crouch releases with τ ≈ 0.11 s (the push-off, ≤ 130 px/s)
    crouchDepth: 6,                // px, body + nest lowered at crouch = 1 (render; mama_hup frame)
    hopTime: 0.34,                 // s, the *hup* hop: recoil = 1 − (t / hopTime)² (gravity-like fall back to the feet)
    hopHeight: 8,                  // px, body lift = 8·recoil·(1 − crouch) (rises as the legs push off): ≈ 3 px peak hop
    recoilTime: 0.13,              // (kept for the API) s, unused by the hop model
    recoilPush: 0,                 // no momentum kick on land (she plants her feet)
    recoilDamp: 4,                 // 1/s (kept for the API)

    // --- Pebble movement
    maxSpeed: 380,                 // px/s: crosses the 820 px meadow in ~2.2 s, quicker than any flight
    accel: 2400,                   // px/s² toward the key speed (0 → max in 0.16 s: responsive but soft)
    brake: 3000,                   // px/s² when keys are released (stops in 0.13 s / ≈ 24 px drift)
    followOmega: 13,               // 1/s, pointer-follow: v_des = ω·dx near the target (exponential, no overshoot)
    followAccel: 4200,             // px/s², pointer-follow acceleration cap
    followBrake: 0.5,              // fraction of followAccel used for the √(2·a·dx) braking profile
    snowGrip: 0.35,                // winter: accel / brake / followAccel × 0.35 → frosty grass, he slides (≈ 70 px)
    jetAirSpeed: 1.35,             // max sideways speed × while in a Frog Hop
    windPushK: 0.45,               // Pebble drift velocity = wind.x × k (px/s per px/s²)…
    windPushMax: 0.15,             // …capped at 15 % of maxSpeed (a nudge, never a shove)
    windPushRate: 2,               // 1/s, the drift eases in (he has mass)
    tiltK: 0.22 / 380,             // rad per px/s: tilt target = vx·k (lean into motion)
    tiltMax: 0.22,                 // rad
    tiltRate: 8,                   // 1/s, exponential easing of the tilt
    faceDead: 30,                  // px/s, |vx| below this keeps the current facing (no flicker)
    // basket sway = damped spring driven by Pebble's acceleration: s'' = −ω²·s − 2ζω·s' − drive·ax
    swayFreq: 1.6,                 // Hz
    swayZeta: 0.22,                // 2–3 visible wobbles, settles in ~1 s
    swayDrive: 0.3,                // static lag ≈ 7 px on a hard start
    swayMax: 10,                   // px
    squashCatch: 0.6, squashZap: 1, squashLand: 0.75, squashDecay: 8,
    happyTime: 0.45, zapTime: 0.8, // s, face frames (zap = dizzy)

    // --- Frog Hop: impulse + constant gravity. apex H = v²/2g, air time T = 2v/g → v = 4H/T, g = 8H/T²
    jetImpulse: 570,               // px/s upward (H = 100 px, T = 0.7 s with jetG)
    jetG: 1630,                    // px/s²
    jetRecharge: 2.5,              // s from landing to a full charge
    jetFlameTime: 0.22,            // s, leg push decay after take-off

    // --- hearts
    heartsMax: 3,
    invulnTime: 1.2,               // s after a bonk: pinecones caught now bounce off harmlessly
    healOnClear: 1,
    healLaps: 2,
    clearBonusPerHeart: 100,

    // --- items: radius, gravity g (px/s²) and drag k (1/s), both ways
    starR: 15, goldR: 20, puffR: 19,          // px (drawn 32 / 44 / 46)
    starG: 250, starDrag: 0.4,     // egg: ≈ 2.5 s nest → rim on Spring Normal (DESIGN 2.3–2.8), lands ≈ 300 px/s
    goldG: 300, goldDrag: 0.25,    // golden egg: heavier, less drag → a faster, flatter fall
    puffG: 210, puffDrag: 0.55,    // pinecone: floaty lob so it is easy to read and dodge
    dragX: 0.25,                   // 1/s, sideways air drag: the launch vx survives (×0.52 by landing), solver includes it
    apexY: [105, 105, 110, 115],   // px, arc apex per season (DESIGN 95–150): the nest is 50 px higher than a cannon,
                                   // so a higher apex keeps the egg's flight ≈ 2.5 s (kid-tested pace); autumn/winter loft a bit more
    zoneFall: [1, 1.15, 1, 0.85],  // time-speed factor: summer = wet eggs ×1.15, winter = cold slow air ×0.85
    fallMul: 1,                    // difficulty factor. A factor f scales g by f² and drags by f: the SAME arc, f× faster
    lapFall: 0.12, fallCap: 1.7,   // +12 % per loop, capped
    windK: { star: 0.35, gold: 0.2, puff: 0.45 },   // px/s² per wind px/s²: a 110 gust shifts an egg ≈ 100 px
    swayRate: { star: 2.6, gold: 3.4, puff: 1.4 },  // rad/s, render-only shimmer phase (it.sway), no x flutter
    zoneSway: [1, 0.9, 1.2, 1.8],  // × shimmer rate per season
    starSpin: [2, 4], goldSpin: [4, 6], puffSpin: [1.5, 2.5],   // rad/s (random sign): eggs tumble end over end, gold faster
    peekTime: 0.6,                 // s, Mama's crouch telegraph (footprint on the grass) before the *hup*
    markEvery: 0.1,                // s, in-flight re-prediction of the footprint (wind-aware)
    markRate: 10,                  // 1/s, the footprint glides toward each new prediction (never jumps; ≈ 0.1 s lag)
    markFade: 0.25,                // s, footprint fade in (peek) / out (after catch or landing)
    groundBounce: 0.35,            // egg restitution on the soft grass → a ≈ 6 px bounce (a second tiny one)
    groundG: 900,                  // px/s², gravity for the hops on the ground (snappy, the grass is close)
    eggRollKeep: 0.45,             // fraction of the egg's vx kept on the first touch (grass grabs it)
    eggRollFriction: 220,          // px/s² egg rolling friction (an egg is not round: it stops sooner, ≈ 25 px)
    eggSettleRate: 8,              // 1/s, a resting egg eases onto its side (rot → nearest ±π/2)
    sinkSpeed: 0,                  // px/s (kept for the API: eggs no longer sink, they lie on the grass)
    fadeTime: 0.7,                 // s, a resting egg fades (Mama will fetch it: it never cracks)
    puffBounce: 0.45,              // pinecone restitution: one or two little bounces (≈ 10 px)…
    rollFriction: 160,             // px/s² …then it rolls to a stop (≈ 0.6 s from 100 px/s)
    rollKeep: 0.6,                 // fraction of vx kept on the first impact
    puffFade: 0.8,                 // s, resting pinecone fades
    popTime: 0.35,                 // s, harmless pinecone bounce-off fade
    caughtTime: 0.25, caughtDrop: 12,

    // --- eggs (index = season)
    dropGap: [2.2, 1.95, 1.85, 1.9],   // s between eggs (lap 0); ±dropJitter
    dropJitter: 0.15,
    lapGap: 0.08, gapMin: 0.8,     // −8 % per loop
    goldChance: 0.08,              // ≈ 1 in 12 eggs (+ one guaranteed by mid-nest)
    puffChance: [0.08, 0.16, 0.14, 0.18],
    lapPuff: 0.12, puffCap: 0.48,
    puffDelay: 20,                 // s, no pinecones on spring lap 0 before this
    maxPuffRun: 2,
    puffAim: 0.4,                  // chance a pinecone aims near Pebble (±150 px): a threat to read, never a trap
    // fairness
    fairSpeed: 230,                // px/s a casual player sustains (60 % of maxSpeed)
    fairSlack: 36,                 // px ≈ catch half-width
    puffKeepDt: 0.7, puffKeepDx: 110,
    puffKeepLap: 35,
    fairTries: 40,

    // --- wind (only seasons with windMax > 0)
    windMax: [0, 0, 110, 0],       // px/s² gust strength upper bound
    windMinFrac: 0.45,
    windCalm: 0.2,
    windFirst: 4,
    gustEvery: [5, 8],
    gustWarn: 1.2,
    gustEase: 0.6,
    windTurb: 0.08,
    windSame: 0.3,
    lapWind: 0.1,

    // --- Sprout the helper (the twist, DESIGN §5.1)
    helperCombo: 5,                // streak that calls her in (and every multiple of 5 after a cooldown): an early reward
    helperTime: 14,                // s she helps at most (≈ 6 eggs: long enough to matter, short enough to stay special)
    helperSpeed: 230,              // px/s top walking speed: a casual player's pace (= fairSpeed), slower than Pebble
    helperAccel: 900,              // px/s²: 0 → 230 in 0.26 s (≈ 30 px): a small creature, eased starts and stops
    helperLeaveSpeed: 300,         // px/s trotting off the nearer side (a happy exit, ≈ 1–2 s)
    helperCooldown: 12,            // s after she leaves before she may return (she stays a treat, not a fixture)
    helperFar: 230,                // px, she only claims eggs whose footprint is farther than this from Pebble
    helperMinGap: 140,             // px, idle spot at least this far from Pebble (they never crowd each other)
    helperHalfW: 30,               // px, leaf basket catch half-width (+ item r × catchRFrac): smaller than Pebble's 36
    helperRimDX: 46,               // px, leaf basket rim = body x + 46·face (sprite rim (118, 10) × 0.8 from body (60, 75))
    helperRimDY: 52,               // px, rim height = helperY − 52 = 376 (a little above Pebble's 391)
    helperY: 428,                  // px, body centre on the meadow
    helperEdge: 80,                // px, she enters / leaves this far outside the play range (off-screen)
    helperEnterTime: 1.0,          // s, 'enter' lasts until she is 60 px inside the range or this long
    helperStride: 40,              // px per stride (walk frame alternation)
    helperCatchTime: 0.45,         // s, 'catch' frame after a catch
    helperBackSpeed: 80,           // px/s, top speed of a small backward shuffle (she turns round for anything longer)
    helperSideDwell: 2,            // s, she crosses to the other side of the meadow at most once per 2 s

    // --- scoring / nest
    jarTargets: [18, 22, 26, 30],  // REQUIREMENT: 18 / 22 / 26 / 30 on Normal
    starPoints: 10,
    starValue: 1, goldValue: 5,
    multThresholds: [0, 8, 20]
  };

  /* Difficulty presets: overrides merged over CONFIG. Normal = CONFIG. */
  var DIFFICULTY = {
    easy: {
      heartsMax: 5, invulnTime: 1.6, jetRecharge: 2.0, healLaps: 2,
      jarTargets: [14, 17, 20, 23],
      peekTime: 0.8,
      fallMul: 0.82,               // the same arcs, ≈ 3 s flights for 3–5 year olds
      catchHalfW: 44,
      puffChance: [0.05, 0.1, 0.09, 0.12], puffCap: 0.30,
      lapPuff: 0.06,
      dropGap: [2.8, 2.5, 2.35, 2.5],
      windMax: [0, 0, 75, 0],
      multThresholds: [0, 5, 12],
      fairSpeed: 150,
      helperTime: 16               // Sprout stays a little longer for little ones
    },
    normal: {},
    hard: {
      invulnTime: 1.0, healOnClear: 0, jetRecharge: 3.0,
      jarTargets: [22, 26, 30, 34],
      fallMul: 1.12,
      puffChance: [0.12, 0.2, 0.18, 0.22], puffDelay: 8,
      puffAim: 0.6, puffCap: 0.52,
      dropGap: [1.7, 1.55, 1.45, 1.35],
      windMax: [0, 0, 140, 0],
      fairSpeed: 280,
      helperTime: 12
    }
  };

  /* ---------- helpers ---------- */
  var TAU = Math.PI * 2;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function merge(base, over) {
    var o = {}, k;
    for (k in base) o[k] = base[k];
    if (over) for (k in over) if (over[k] !== undefined) o[k] = over[k];
    return o;
  }
  function smooth(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }

  /* ================================ World ================================ */
  function World(opts) {
    opts = opts || {};
    this.cfg = merge(CONFIG, opts.config);
    this.seed = opts.seed !== undefined ? opts.seed : 1;
    this.width = this.cfg.width;
    this.height = this.cfg.height;
    this.reset();
  }
  World.CONFIG = CONFIG;
  World.ZONES = ZONES;

  /** reset([seed]) — new game: level 0 (sunny), score 0, full hearts, state 'ready'. */
  World.prototype.reset = function (seed) {
    var c = this.cfg;
    if (seed !== undefined) this.seed = seed;
    this.rng = new PD.RNG(this.seed);
    this.time = 0; this.steps = 0;
    this.score = 0;
    this.heartsMax = c.heartsMax; this.hearts = c.heartsMax;
    this.combo = 0; this.mult = 1; this.bestCombo = 0;
    this.starsTotal = 0; this.goldTotal = 0; this.zaps = 0; this.missed = 0; this.puffsPopped = 0;
    this.jets = 0; this.levelsCleared = 0; this.starsDropped = 0; this.puffsDropped = 0;
    this._acc = 0; this._events = []; this._nextId = 1;
    this._mx = 0; this._target = null;
    var x = (c.xMin + c.xMax) / 2;
    this.snail = {
      x: x, y: c.hoverY, vx: 0, vy: 0, hop: 0, tilt: 0, face: 1, frame: 'idle',
      invuln: 0, squash: 0, sway: 0, rimX: x, rimY: c.hoverY - c.rimOff, flame: 0,
      ax: 0, swayV: 0, vc: 0, vw: 0, happy: 0, zap: 0,
      _px: x, _py: c.hoverY, _prx: x, _pry: c.hoverY - c.rimOff
    };
    var sx = 400, dir = 1;
    this.ship = {
      x: sx, y: c.shipY, dir: dir, vx: 0, bob: 0, roll: 0, recoil: 0, aim: 0, turn: dir,
      muzzleX: sx + c.muzzleDX * dir, muzzleY: c.shipY - c.muzzleDY, _px: sx, _kv: 0, _ph: 0,
      stride: 0, crouch: 0, gait: 0, bodyDY: 0, _hopT: -1
    };
    this.helper = {
      on: false, state: 'off', x: c.xMax + c.helperEdge, y: c.helperY, vx: 0, face: -1, frame: 'idle',
      t: 0, timeLeft: 0, cooldown: 0, rimX: c.xMax + c.helperEdge - c.helperRimDX, rimY: c.helperY - c.helperRimDY,
      catches: 0, stride: 0, target: null, side: 1, _px: c.xMax + c.helperEdge, _prx: 0, _catchT: 0, _sideT: -1e9
    };
    this.helperCatches = 0; this.helperVisits = 0;
    this.jet = { charge: 1, air: false, cooldown: 0 };
    this.wind = { x: 0, target: 0, warn: 0, nextDir: 1, t: 0, level: 0 };
    this._emit({ type: 'start' });
    this.startLevel(0);
    return this;
  };

  World.prototype._emit = function (e) { this._events.push(e); };
  World.prototype.drainEvents = function () { var e = this._events; this._events = []; return e; };

  /* ------------------------------ level setup ------------------------------ */
  /** Numbers for level i (UI / tests / sim). */
  World.prototype.levelInfo = function (i) {
    var c = this.cfg, z = i % 4, lap = Math.floor(i / 4);
    return {
      zone: z, zoneName: ZONES[z], lap: lap,
      jarTarget: c.jarTargets[z],
      dropGap: Math.max(c.gapMin, c.dropGap[z] * (1 - c.lapGap * lap)),
      fall: Math.min(c.fallCap, c.fallMul * c.zoneFall[z] * (1 + c.lapFall * lap)),
      sway: c.zoneSway[z],
      apexY: c.apexY[z],
      puffChance: Math.min(c.puffCap, c.puffChance[z] + c.lapPuff * lap),
      puffDelay: (z === 0 && lap === 0) ? c.puffDelay : 0,
      goldChance: c.goldChance,
      peekTime: c.peekTime,
      windMax: c.windMax[z] * (1 + c.lapWind * lap),
      grip: z === 3 ? c.snowGrip : 1,
      shipSpeed: c.shipSpeed[z],
      swell: c.zoneSwell[z],
      puffKeepDx: Math.max(40, c.puffKeepDx - c.puffKeepLap * Math.max(0, lap - 1))
    };
  };

  /** startLevel(i): zone = i % 4, lap = floor(i / 4); clears items, keeps score/hearts/streak/ship. */
  World.prototype.startLevel = function (i) {
    i = Math.max(0, i | 0);
    var info = this.levelInfo(i);
    this.level = i; this.zone = info.zone; this.lap = info.lap;
    this.levelTime = 0;
    this.jar = 0; this.jarTarget = info.jarTarget;
    this._info = info;
    this._bal = {};                     // launch solutions per kind (depend on the level's fall factor)
    this.items = [];
    this._jarFull = false; this._graceT = 0;
    this._nextDrop = 1e9;               // armed on 'go'
    this._goldLevel = 0; this._puffRun = 0; this._lastKinds = [];
    var W = this.wind;
    W.x = 0; W.target = 0; W.warn = 0; W.t = 0; W.level = 0; W.nextDir = this.rng.sign();
    this._windFrom = 0; this._windEase = 1; this._windNext = 1e9; this._warning = false;
    this.jet.charge = 1; this.jet.cooldown = 0;
    this._helperOff();                  // Sprout is sent off silently (a new season starts clean)
    this.helper.cooldown = 0;
    this.state = 'ready'; this._stateT = 0;
    this._emit({ type: 'zone', zone: this.zone, level: i, lap: this.lap });
    return this;
  };

  /* ------------------------------ input ------------------------------ */
  World.prototype.setMove = function (mx) { mx = +mx || 0; this._mx = clamp(mx, -1, 1); };
  World.prototype.setTarget = function (x) {
    if (x === null || x === undefined || typeof x !== 'number' || !isFinite(x)) { this._target = null; return; }
    this._target = +x;
  };

  /** setPlayRange(xMin, xMax): the part of the meadow Pebble can reach on this screen (mobile).
   *  Targets stay inside (play range ∓ dropInset, ∩ 80..880); Mama walks inside (∓ shipInset);
   *  aiming items are re-aimed into the new range, flying ones are moved in. */
  World.prototype.setPlayRange = function (xMin, xMax) {
    var c = this.cfg, cx = 480;
    xMin = Math.max(20, Math.min(cx - 120, +xMin || 70));
    xMax = Math.min(940, Math.max(cx + 120, +xMax || 890));
    c.xMin = xMin; c.xMax = xMax;
    var s = this.snail;
    if (s) {
      if (s.x < xMin) { s.x = xMin; s.vc = 0; s.vx = s.vw; } else if (s.x > xMax) { s.x = xMax; s.vc = 0; s.vx = s.vw; }
      s._px = s.x; s.rimX = s.x + s.sway; s._prx = s.rimX;
    }
    var sh = this.ship;
    if (sh) {
      var r = this._shipRange();
      if (sh.x < r[0] || sh.x > r[1]) { sh.x = sh._px = clamp(sh.x, r[0], r[1]); sh.vx = 0; sh._kv = 0; this._shipMuzzle(); }
    }
    var H = this.helper;
    if (H && !H.on) { H.x = H._px = xMax + c.helperEdge; H.rimX = H._prx = H.x + c.helperRimDX * H.face; }
    var lo = this._dropLo(), hi = this._dropHi(), items = this.items || [];
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.state === 'peek') {
        var m = clamp(it.tx, lo, hi);
        if (m !== it.tx) { it.tx = it.mark = m; this._planPeek(it); }
      } else if (it.state === 'fall') {
        var nx = clamp(it.x, xMin, xMax);
        if (nx !== it.x) { it.x = it._bx = it._px = nx; it.vx = 0; it._predT = 0; }
      }
    }
    return this;
  };
  World.prototype._dropLo = function () { var c = this.cfg; return Math.max(c.dropMin, c.xMin + c.dropInset); };
  World.prototype._dropHi = function () { var c = this.cfg; return Math.min(c.dropMax, c.xMax - c.dropInset); };
  World.prototype._shipRange = function () {
    var c = this.cfg, lo = Math.max(c.shipMin, c.xMin + c.shipInset), hi = Math.min(c.shipMax, c.xMax - c.shipInset);
    if (hi - lo < 60) { var m = (lo + hi) / 2; lo = m - 30; hi = m + 30; }
    return [lo, hi];
  };

  /** Frog Hop if charged and on the ground. Returns true when Pebble takes off. */
  World.prototype.action = function () {
    if (this.state === 'dead' || this.jet.air || this.jet.charge < 1) return false;
    var c = this.cfg, s = this.snail;
    this.jet.air = true; this.jet.charge = 0; this.jet.cooldown = c.jetRecharge;
    s.vy = -c.jetImpulse; s.flame = 1;
    this.jets++;
    this._emit({ type: 'jet', x: s.x });
    return true;
  };

  /* ------------------------------ simulation ------------------------------ */
  World.prototype.update = function (dt) {
    if (!(dt > 0)) return;
    var h = this.cfg.step;
    this._acc += dt;                 // no clamp: main.js clamps tab-switch gaps BEFORE × speed
    while (this._acc >= h - 1e-12) { this._acc -= h; this._step(h); }
    if (this._acc < 0) this._acc = 0;
  };

  World.prototype._step = function (h) {
    var c = this.cfg, s = this.snail, i, it;
    s._px = s.x; s._py = s.y; s._prx = s.rimX; s._pry = s.rimY;
    this.ship._px = this.ship.x;
    this.helper._px = this.helper.x; this.helper._prx = this.helper.rimX;
    for (i = 0; i < this.items.length; i++) { it = this.items[i]; it._px = it.x; it._py = it.y; }
    this.time += h; this.levelTime += h; this._stateT += h; this.steps++;

    var st = this.state;
    this._stepWind(h, st === 'playing' && !this._jarFull);
    this._stepShip(h);
    this._stepSnail(h, st !== 'dead');
    this._stepJet(h);
    this._stepHelper(h);
    if (st === 'ready') {
      if (this._stateT >= c.introDelay) {
        this.state = 'playing'; this._stateT = 0;
        this._nextDrop = c.firstDropDelay;
        this._windNext = this._info.windMax > 0 ? c.windFirst + c.gustWarn : 1e9;
        this._emit({ type: 'go', level: this.level });
      }
    } else if (st === 'playing') {
      if (!this._jarFull) this._stepDrops(h);
      else {
        this._graceT -= h;
        if (this._graceT <= 0) this._clear();
      }
    }
    this._stepItems(h);
    this._stepVisual(h);
    if (this.state === 'cleared' && this._stateT >= c.clearTime) this.startLevel(this.level + 1);
  };

  /* ---- wind: telegraph (gustwarn) → gust (eased) ---- */
  World.prototype._stepWind = function (h, active) {
    var c = this.cfg, W = this.wind, r = this.rng, info = this._info;
    W.t += h;
    if (active && info.windMax > 0) {
      this._windNext -= h;
      if (!this._warning && this._windNext <= c.gustWarn && this._windNext > 0) {
        var cur = W.target !== 0 ? (W.target > 0 ? 1 : -1) : r.sign();
        W.nextDir = W.target === 0 ? cur : (r.chance(c.windSame) ? cur : -cur);
        this._warning = true;
        this._emit({ type: 'gustwarn', dir: W.nextDir });
      }
      if (this._warning) W.warn = Math.max(1e-3, this._windNext);
      if (this._windNext <= 0) {
        var str = r.range(c.windMinFrac, 1) * info.windMax;
        if (r.chance(c.windCalm)) str *= 0.2;
        this._windFrom = W.x; W.target = W.nextDir * str; this._windEase = 0; W.t = 0; W.warn = 0;
        this._windNext = r.range(c.gustEvery[0], c.gustEvery[1]); this._warning = false;
        this._emit({ type: 'gust', dir: W.nextDir, strength: Math.round(str) });
      }
    } else if (!active) {
      W.warn = 0; this._warning = false;
      if (this.state !== 'playing' && W.target !== 0) { this._windFrom = W.x; W.target = 0; this._windEase = 0; }
    }
    if (this._windEase < 1) this._windEase = Math.min(1, this._windEase + h / c.gustEase);
    var base = this._windFrom + (W.target - this._windFrom) * smooth(this._windEase);
    W.x = base * (1 + c.windTurb * Math.sin(1.9 * this.time) * Math.sin(0.73 * this.time + 1));
    W.level = info.windMax > 0 ? clamp(Math.abs(W.x) / info.windMax, 0, 1) : 0;
  };

  /* ---- Mama Hadro: eased back-and-forth walk, gait (stride / bob / roll), crouch telegraph, *hup* hop ---- */
  World.prototype._stepShip = function (h) {
    var c = this.cfg, sh = this.ship, info = this._info, r = this._shipRange();
    var vmax = info.shipSpeed, a = c.shipAccel, dir = sh.dir, i, it;
    var dist = dir > 0 ? r[1] - sh.x : sh.x - r[0];
    // desired speed: walking pace, a braking parabola into the end of the range (she slows down, never snaps)
    var want = dir * Math.min(vmax, Math.sqrt(2 * a * Math.max(0, dist)));
    var dv = clamp(want - sh.vx, -a * h, a * h);
    sh.vx += dv;
    var peek = 0, aiming = false;
    for (i = 0; i < this.items.length; i++) {
      it = this.items[i];
      if (it.state === 'peek') { aiming = true; peek = Math.max(peek, smooth(it.t / it._peek)); }
    }
    // turn around once stopped at the end — but never in the middle of a crouch telegraph (the nest would jump)
    if (dist <= 0.5 && Math.abs(sh.vx) < 1 && !aiming) sh.dir = -dir;
    sh._kv *= Math.exp(-c.recoilDamp * h);
    var dx = (sh.vx + sh._kv) * h;
    sh.x += dx;
    if (sh.x < r[0] - 8) { sh.x = r[0] - 8; if (sh._kv < 0) sh._kv = 0; }
    else if (sh.x > r[1] + 8) { sh.x = r[1] + 8; if (sh._kv > 0) sh._kv = 0; }
    sh.turn += (sh.dir - sh.turn) * (1 - Math.exp(-c.shipTurnRate * h));
    // gait: the stride phase advances with the distance walked (feet never skate); the bob and sway scale with
    // her speed, so they fade out smoothly as she slows into a turn and come back as she sets off
    sh.stride += Math.abs(dx) / c.strideLen;
    if (sh.stride >= 1) sh.stride -= Math.floor(sh.stride);
    sh.gait = clamp(Math.abs(sh.vx) / Math.max(1, vmax), 0, 1);
    var sw = info.swell, ph = TAU * sh.stride;
    sh._ph = ph;
    sh.bob = -c.shipBob * sw * sh.gait * Math.abs(Math.sin(ph));       // body highest between footfalls
    // crouch: eases 0 → 1 over the telegraph (smoothstep, so it starts and ends gently), releases fast after
    if (peek > sh.crouch) sh.crouch = peek;
    else sh.crouch *= Math.exp(-c.crouchRate * h);
    if (sh.crouch < 1e-3) sh.crouch = 0;
    // *hup*: recoil = 1 at the launch, then a gravity-like parabola back to 0. The hop only lifts her as the crouch
    // releases (legs push off): bodyDY = bob + 6·crouch − 8·recoil·(1 − crouch) is continuous at the launch
    // (+6 px crouched → rises ≈ 3 px above standing after ≈ 0.2 s → lands at hopTime).
    if (sh._hopT >= 0) {
      sh._hopT += h;
      var u = sh._hopT / c.hopTime;
      sh.recoil = u >= 1 ? 0 : 1 - u * u;
      if (u >= 1) sh._hopT = -1;
    } else sh.recoil = 0;
    // weight shifts from leg to leg (once per stride), plus a tiny nod forward while crouched
    sh.roll = c.shipRoll * sw * sh.gait * Math.sin(ph) + 0.03 * sh.crouch * sh.dir;
    sh.bodyDY = sh.bob + c.crouchDepth * sh.crouch - c.hopHeight * sh.recoil * (1 - sh.crouch);
    sh.aim = peek > sh.aim ? peek : sh.aim * Math.exp(-h / 0.12);
    if (sh.aim < 1e-3) sh.aim = 0;
    this._shipMuzzle();
  };
  World.prototype._shipMuzzle = function () {
    var c = this.cfg, sh = this.ship;
    sh.muzzleX = sh.x + c.muzzleDX * sh.dir; sh.muzzleY = sh.y - c.muzzleDY;
  };

  /* ---- Pebble: horizontal control + wind drift + basket sway ---- */
  World.prototype._stepSnail = function (h, control) {
    var c = this.cfg, s = this.snail, info = this._info, grip = info.grip, a = 0;
    if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - h);
    if (s.happy > 0) s.happy = Math.max(0, s.happy - h);
    if (s.zap > 0) s.zap = Math.max(0, s.zap - h);
    var vmax = c.maxSpeed * (this.jet.air ? c.jetAirSpeed : 1);
    var A = c.accel * grip, B = c.brake * grip, F = c.followAccel * grip, vx0 = s.vx;
    var wt = clamp(this.wind.x * c.windPushK, -c.windPushMax * c.maxSpeed, c.windPushMax * c.maxSpeed);
    s.vw += (wt - s.vw) * (1 - Math.exp(-c.windPushRate * h));
    if (control && Math.abs(this._mx) > 0.05) {
      var want = this._mx * vmax, d = want - s.vc;
      var rate = (want * s.vc < 0 || Math.abs(want) < Math.abs(s.vc)) ? Math.max(A, B) : A;
      a = clamp(d / h, -rate, rate);
    } else if (control && this._target !== null) {
      var dx = clamp(this._target, c.xMin, c.xMax) - s.x, adx = Math.abs(dx);
      var vdes = (dx < 0 ? -1 : 1) * Math.min(vmax, c.followOmega * adx, Math.sqrt(2 * c.followBrake * F * adx));
      a = clamp((vdes - s.vw - s.vc) / h, -F, F);
    } else {
      a = clamp(-s.vc / h, -B, B);
    }
    s.vc += a * h;
    if (s.vc > vmax) s.vc = Math.max(vmax, s.vc - B * h); else if (s.vc < -vmax) s.vc = Math.min(-vmax, s.vc + B * h);
    s.vx = s.vc + s.vw;
    s.x += s.vx * h;
    if (s.x < c.xMin) { s.x = c.xMin; if (s.vx < 0) { s.vc = -s.vw; s.vx = 0; } }
    else if (s.x > c.xMax) { s.x = c.xMax; if (s.vx > 0) { s.vc = -s.vw; s.vx = 0; } }
    s.ax = (s.vx - vx0) / h;
    var om = TAU * c.swayFreq, drive = clamp(s.ax, -3 * c.accel, 3 * c.accel);
    s.swayV += (-om * om * s.sway - 2 * c.swayZeta * om * s.swayV - c.swayDrive * drive) * h;
    s.sway += s.swayV * h;
    if (s.sway > c.swayMax) { s.sway = c.swayMax; if (s.swayV > 0) s.swayV *= -0.3; }
    else if (s.sway < -c.swayMax) { s.sway = -c.swayMax; if (s.swayV < 0) s.swayV *= -0.3; }
  };

  /* ---- Frog Hop: vertical ballistic arc, landing, recharge ---- */
  World.prototype._stepJet = function (h) {
    var c = this.cfg, s = this.snail, J = this.jet;
    if (J.air) {
      s.vy += c.jetG * h;
      s.y += s.vy * h;
      if (s.y >= c.hoverY) {
        s.y = c.hoverY; s.vy = 0; J.air = false;
        s.squash = Math.max(s.squash, c.squashLand);
        this._emit({ type: 'jetland', x: s.x });
      }
    } else {
      s.y = c.hoverY; s.vy = 0;
      if (J.charge < 1) {
        J.charge = Math.min(1, J.charge + h / c.jetRecharge);
        if (J.charge >= 1) this._emit({ type: 'jetcharged' });
      }
    }
    J.cooldown = J.charge >= 1 ? 0 : (1 - J.charge) * c.jetRecharge + (J.air ? Math.max(0, (c.hoverY - s.y) / 400) : 0);
    s.hop = Math.max(0, c.hoverY - s.y);
    s.flame = J.air && s.vy < 0 ? Math.max(s.flame * Math.exp(-h / c.jetFlameTime), 0.35 * (-s.vy / c.jetImpulse)) : s.flame * Math.exp(-h / (c.jetFlameTime * 0.5));
    if (s.flame < 1e-3) s.flame = 0;
    s.rimX = s.x + s.sway;
    s.rimY = s.y - c.rimOff;
  };

  World.prototype._stepVisual = function (h) {
    var c = this.cfg, s = this.snail;
    var tt = clamp(s.vx * c.tiltK, -c.tiltMax, c.tiltMax);
    s.tilt += (tt - s.tilt) * (1 - Math.exp(-c.tiltRate * h));
    if (s.vx > c.faceDead) s.face = 1; else if (s.vx < -c.faceDead) s.face = -1;
    s.squash *= Math.exp(-c.squashDecay * h);
    if (s.squash < 1e-3) s.squash = 0;
    if (this.state === 'dead' || s.zap > 0) s.frame = 'zap';
    else if (this.jet.air) s.frame = 'jet';
    else if (s.happy > 0 || this.state === 'cleared') s.frame = 'happy';
    else s.frame = 'idle';
  };

  /* ---- shots: scheduler + fair aiming ---- */
  World.prototype._stepDrops = function (h) {
    this._nextDrop -= h;
    if (this._nextDrop > 0) return;
    this._spawnDrop();
    var g = this._info.dropGap, j = this.cfg.dropJitter;
    this._nextDrop += g * this.rng.range(1 - j, 1 + j);
  };

  World.prototype._pickKind = function () {
    var c = this.cfg, r = this.rng, info = this._info;
    var pc = this.levelTime >= info.puffDelay ? info.puffChance : 0;
    if (this._puffRun < c.maxPuffRun && r.chance(pc)) return 'puff';
    var u = r.next();
    if (this._goldLevel === 0 && this.jar >= Math.floor(this.jarTarget / 2)) return 'gold';
    return u < info.goldChance ? 'gold' : 'star';
  };

  /** Physical parameters of a kind in the current level: g, k (vertical drag), kx (sideways), wk (wind). */
  World.prototype._phys = function (kind) {
    var c = this.cfg, f = this._info.fall, g = c.starG, k = c.starDrag;
    if (kind === 'gold') { g = c.goldG; k = c.goldDrag; }
    else if (kind === 'puff') { g = c.puffG; k = c.puffDrag; }
    // a time-speed factor f: every velocity ×f, every duration ÷f → accelerations ×f², rates ×f (same arc)
    return { g: g * f * f, k: k * f, vT: g * f / k, kx: c.dragX * f, wk: c.windK[kind] * f * f, om: c.swayRate[kind] * this._info.sway };
  };

  /** One integrator sub-step of an item in flight (shared by the world and the predictor: identical math). */
  function integ(p, g, k, kx, ax, h, lo, hi) {
    p.vy += (g - k * p.vy) * h;
    p.vx += (ax - kx * p.vx) * h;
    p.x += p.vx * h;
    p.y += p.vy * h;
    if (p.x < lo) { p.x = lo; if (p.vx < 0) p.vx = -p.vx * 0.35; }       // soft bounce off the play-range sides
    else if (p.x > hi) { p.x = hi; if (p.vx > 0) p.vx = -p.vx * 0.35; }
  }

  /** Launch solution for a kind in this level (cached): vy0 (apex at apexY), T (s, launch → rest rim height,
   *  descending) and D (sideways px per 1 px/s of launch vx at that moment, with sideways drag, no wind).
   *  Solved on the same discrete integrator the world runs → exact up to the crossing interpolation. */
  World.prototype._ballistic = function (kind) {
    var b = this._bal[kind];
    if (b) return b;
    var c = this.cfg, P = this._phys(kind), h = c.step, y0 = c.shipY - c.muzzleDY, Y = c.hoverY - c.rimOff;
    var apexY = this._info.apexY, g = P.g, k = P.k, kx = P.kx, n, y, vy;
    function apexOf(v) { y = y0; vy = v; for (n = 0; n < 4000 && vy < 0; n++) { vy += (g - k * vy) * h; y += vy * h; } return y; }
    var lo = -4000, hi = 0;
    for (var it = 0; it < 50; it++) { var m = (lo + hi) / 2; if (apexOf(m) < apexY) lo = m; else hi = m; }
    var vy0 = (lo + hi) / 2, X = 0, ux = 1, T = 0, D = 0;
    y = y0; vy = vy0;
    for (n = 0; n < 8000; n++) {
      var yp = y, Xp = X;
      vy += (g - k * vy) * h; ux += (-kx * ux) * h; X += ux * h; y += vy * h;
      if (vy > 0 && yp < Y && y >= Y) { var f = (Y - yp) / (y - yp); T = (n + f) * h; D = Xp + f * (X - Xp); break; }
    }
    b = this._bal[kind] = { vy0: vy0, T: T, D: D, g: g, k: k, kx: kx, wk: P.wk };
    return b;
  };

  World.prototype._newItem = function (kind, x) {
    var c = this.cfg, r = this.rng, P = this._phys(kind), sh = this.ship;
    var spinR = kind === 'gold' ? c.goldSpin : kind === 'puff' ? c.puffSpin : c.starSpin;
    var mx = sh.muzzleX, my = sh.muzzleY;
    var it = {
      id: this._nextId++, kind: kind, color: kind === 'star' ? r.int(0, 2) : 0,
      value: kind === 'gold' ? c.goldValue : kind === 'puff' ? 0 : c.starValue,
      x: mx, y: my, vx: 0, vy: 0, rot: 0, spin: r.range(spinR[0], spinR[1]) * r.sign(),
      sway: r.range(0, TAU), r: kind === 'gold' ? c.goldR : kind === 'puff' ? c.puffR : c.starR,
      state: 'peek', t: 0, alpha: 0, mark: x, markA: 0, rising: true, _px: mx, _py: my,
      _bx: mx, _A: 0, _g: P.g, _k: P.k, _kx: P.kx, _wk: P.wk, _om: P.om, _rot0: r.range(-0.3, 0.3), _spinA: 0,
      _peek: this._info.peekTime, _off: 0, tx: x, tCross: 0,
      _path: null, _pathT: 0, _pathW: 0, _predT: 0, _markT: x, _rest: false, _bounces: 0,
      claim: null, _byHelper: false
    };
    it.rot = it._rot0;
    return it;
  };

  /** Forward-trace an item from state (x, y, vx, vy) at world time t0 under constant wind W.
   *  Stores the path (every sub-step, until it reaches the grass) and returns the descending crossing of rest
   *  rim height { x, t (absolute) } or null. */
  World.prototype._trace = function (it, x, y, vx, vy, t0, W) {
    var c = this.cfg, h = c.step, Y = c.hoverY - c.rimOff, gy = c.groundY - it.r * 0.6, ax = W * it._wk;
    var N = 1200, path = it._path && it._path.length === 2 * N ? it._path : new Float64Array(2 * N);
    var p = { x: x, y: y, vx: vx, vy: vy }, n = 0, cross = null;
    path[0] = x; path[1] = y;
    for (n = 1; n < N; n++) {
      var yp = p.y, xp = p.x;
      integ(p, it._g, it._k, it._kx, ax, h, c.xMin, c.xMax);
      path[2 * n] = p.x; path[2 * n + 1] = p.y;
      if (!cross && p.vy > 0 && yp < Y && p.y >= Y) { var f = (Y - yp) / (p.y - yp); cross = { x: xp + f * (p.x - xp), t: t0 + (n - 1 + f) * h }; }
      if (p.y >= gy) { n++; break; }
    }
    it._path = path; it._pathN = Math.min(n, N); it._pathT = t0; it._pathW = W;
    return cross;
  };

  /** Plan for an aiming item: estimated muzzle at launch, launch velocity, no-wind path → mark/tCross. */
  World.prototype._planPeek = function (it) {
    var c = this.cfg, sh = this.ship, B = this._ballistic(it.kind), rem = Math.max(0, it._peek - it.t);
    var r = this._shipRange(), mx = clamp(sh.x + sh.vx * rem, r[0] - 8, r[1] + 8) + c.muzzleDX * sh.dir;
    var vx0 = (it.tx - mx) / B.D;
    var cr = this._trace(it, mx, sh.muzzleY, vx0, B.vy0, this.time + rem, 0);
    it.mark = it._markT = it.tx;
    it.tCross = cr ? cr.t : this.time + rem + B.T;
  };

  /** Launch from the muzzle: solve vx0 for the target (no wind), emit fire + drop. */
  World.prototype._launch = function (it) {
    var c = this.cfg, sh = this.ship, B = this._ballistic(it.kind);
    it.state = 'fall'; it.t = 0; it.alpha = 1; it.rising = true;
    it.x = it._px = it._bx = sh.muzzleX; it.y = it._py = sh.muzzleY;
    it.vy = B.vy0; it.vx = (it.tx - it.x) / B.D;
    sh.recoil = 1; sh._hopT = 0; sh._kv -= c.recoilPush * it.vx;
    this._predict(it);
    this._emit({ type: 'fire', id: it.id, kind: it.kind, x: it.x, y: it.y });
    this._emit({ type: 'drop', id: it.id, kind: it.kind, x: it.x });
  };

  /** Re-predict the footprint (wind-aware) from the item's current state. */
  World.prototype._predict = function (it) {
    var W = this._windAhead(), cr = this._trace(it, it.x, it.y, it.vx, it.vy, this.time, W);
    if (cr) { it._markT = cr.x; it.tCross = cr.t; }
    it._predT = this.cfg.markEvery;
  };

  // sample the cached path at absolute time T: { x, y } (null before the path starts)
  World.prototype._pathAt = function (it, T) {
    var u = (T - it._pathT) / this.cfg.step, P = it._path, N = it._pathN;
    if (!P || u < 0) return null;
    var i = Math.floor(u);
    if (i >= N - 1) return { x: P[2 * (N - 1)], y: P[2 * (N - 1) + 1] };
    var f = u - i;
    return { x: P[2 * i] + f * (P[2 * i + 2] - P[2 * i]), y: P[2 * i + 1] + f * (P[2 * i + 3] - P[2 * i + 1]) };
  };

  /** Crossing of y = Y (moving DOWN) for an aiming or flying item: { t (s from now), x, bx } or null.
   *  Uses the cached predicted path (current wind, refreshed every 0.1 s; the no-wind plan while aiming).
   *  Pass windX to trace afresh with that wind instead. */
  World.prototype.predict = function (it, Y, windX) {
    if (it.state !== 'peek' && it.state !== 'fall') return null;
    if (it.state === 'fall' && it.vy > 0 && it.y >= Y) return null;
    var src = it;
    if (windX !== undefined && it.state === 'fall') {
      // a one-off trace with that wind into a scratch copy (the cached path stays untouched)
      src = { r: it.r, _g: it._g, _k: it._k, _kx: it._kx, _wk: it._wk, _path: null };
      this._trace(src, it.x, it.y, it.vx, it.vy, this.time, windX);
    } else if (!it._path) {
      if (it.state === 'peek') this._planPeek(it); else this._predict(it);
    }
    var P = src._path, N = src._pathN, h = this.cfg.step;
    var i0 = Math.max(0, Math.floor((this.time - src._pathT) / h));
    for (var i = i0 + 1; i < N; i++) {
      var y0 = P[2 * i - 1], y1 = P[2 * i + 1];
      if (y0 < Y && y1 >= Y && y1 > y0) {
        var f = (Y - y0) / (y1 - y0), T = src._pathT + (i - 1 + f) * h;
        var x = P[2 * i - 2] + f * (P[2 * i] - P[2 * i - 2]);
        return { t: Math.max(0, T - this.time), x: x, bx: x };
      }
    }
    return null;
  };

  /** Public: item position `tau` s from now (bot hop planning). Aiming items wait at the muzzle. */
  World.prototype.itemAt = function (it, tau) {
    if (!it._path) this.predict(it, this.cfg.hoverY - this.cfg.rimOff);
    var p = this._pathAt(it, this.time + tau);
    if (!p) return { x: it.x, y: it.y, t: tau };
    return { x: p.x, y: p.y, t: tau };
  };
  // wind the item will mostly feel: the eased target if a gust is easing in, else the current wind
  World.prototype._windAhead = function () {
    return this._windEase < 1 ? this.wind.x + (this.wind.target - this.wind.x) * 0.7 : this.wind.x;
  };

  // pick a fair target x for one item. The crossing time of a new shot does not depend on x
  // (vertical motion is independent), so each candidate costs O(1).
  World.prototype._aim = function (kind, info) {
    var c = this.cfg, r = this.rng, s = this.snail, lo = this._dropLo(), hi = this._dropHi();
    var now = this.time, rimRest = c.hoverY - c.rimOff, stars = [], puffs = [], i, it, pr;
    for (i = 0; i < this.items.length; i++) {
      it = this.items[i];
      if (it.state !== 'peek' && it.state !== 'fall') continue;
      pr = this.predict(it, rimRest);
      if (!pr) continue;
      (it.kind === 'puff' ? puffs : stars).push({ x: pr.x, t: now + pr.t });
    }
    stars.sort(function (a, b) { return a.t - b.t; });
    var last = stars.length ? stars[stars.length - 1] : null;
    var tNew = info.peekTime + this._ballistic(kind).T, t = now + tNew;
    var best = null, bestV = 1e9;
    for (var k = 0; k < c.fairTries; k++) {
      var x = kind === 'puff' && r.chance(c.puffAim) ? clamp(s.x + r.range(-150, 150), lo, hi) : r.range(lo, hi);
      var viol = 0, j, d;
      if (kind !== 'puff') {
        if (last) viol += Math.max(0, Math.abs(x - last.x) - c.fairSlack - c.fairSpeed * Math.abs(t - last.t));
        else viol += Math.max(0, Math.abs(x - s.rimX) - c.fairSlack - c.fairSpeed * tNew);
        for (j = 0; j < puffs.length; j++) {
          d = Math.abs(x - puffs[j].x);
          if (Math.abs(t - puffs[j].t) < c.puffKeepDt && d < info.puffKeepDx) viol += 3 * (info.puffKeepDx - d);
        }
      } else {
        for (j = 0; j < stars.length; j++) {
          d = Math.abs(x - stars[j].x);
          if (Math.abs(t - stars[j].t) < c.puffKeepDt && d < info.puffKeepDx) viol += info.puffKeepDx - d;
        }
      }
      if (viol < bestV) { bestV = viol; best = { x: x, cx: x, t: t }; if (viol <= 0) break; }
    }
    best.viol = bestV;
    return best;
  };

  World.prototype._spawnDrop = function () {
    var kind = this._pickKind(), info = this._info, aim = this._aim(kind, info), it = this._newItem(kind, aim.x);
    it.fair = aim.viol <= 0;
    this._planPeek(it);
    this.items.push(it);
    if (kind === 'puff') { this._puffRun++; this.puffsDropped++; }
    else { this._puffRun = 0; this.starsDropped++; if (kind === 'gold') this._goldLevel++; }
    this._emit({ type: 'aim', id: it.id, kind: kind, mark: it.mark });
    this._emit({ type: 'peek', id: it.id, kind: kind, x: it.mark });
  };

  /* ---- items ---- */
  World.prototype._stepItems = function (h) {
    var c = this.cfg, s = this.snail, sh = this.ship, W = this.wind.x, i, it;
    var canCatch = this.state === 'playing', Hp = this.helper, Hy = Hp.rimY;
    var canHelp = canCatch && Hp.on && (Hp.state === 'enter' || Hp.state === 'help');
    for (i = this.items.length - 1; i >= 0; i--) {
      it = this.items[i];
      it.t += h;
      if (it.state === 'peek') {
        it.x = it._px = it._bx = sh.muzzleX; it.y = it._py = sh.muzzleY;    // waits in the nest on Mama's back
        it.markA = it.alpha = clamp(it.t / c.markFade, 0, 1);
        if (it.t >= it._peek) this._launch(it);
      } else if (it.state === 'fall') {
        var x0 = it.x, y0 = it.y;
        integ(it, it._g, it._k, it._kx, W * it._wk, h, c.xMin, c.xMax);
        it._bx = it.x;
        it.rising = it.vy < 0;
        it.sway += it._om * h;
        it._spinA += it.spin * h;
        it.rot = it._rot0 + it._spinA;
        it.markA = 1;
        it._predT -= h;
        if (it._predT <= 0) this._predict(it);
        it.mark += (it._markT - it.mark) * (1 - Math.exp(-c.markRate * h));   // the footprint glides to the new spot
        // catch: a FALLING item enters the basket opening from above this sub-step (rim may move: Frog Hop)
        if (canCatch && it.vy > 0) {
          var d0 = y0 - s._pry, d1 = it.y - s.rimY;
          if (d0 < 0 && d1 >= 0) {
            var f = -d0 / (d1 - d0), cx = x0 + (it.x - x0) * f, rx = s._prx + (s.rimX - s._prx) * f;
            if (Math.abs(cx - rx) <= c.catchHalfW + it.r * c.catchRFrac) { this._caught(it, cx); continue; }
          }
          // Sprout's leaf basket (tested AFTER Pebble: he always gets an item both could catch)
          if (canHelp) {
            var e0 = y0 - Hy, e1 = it.y - Hy;
            if (e0 < 0 && e1 >= 0) {
              var g = -e0 / (e1 - e0), hx = x0 + (it.x - x0) * g, hr = Hp._prx + (Hp.rimX - Hp._prx) * g;
              if (Math.abs(hx - hr) <= c.helperHalfW + it.r * c.catchRFrac) {
                if (it.kind === 'puff') { this._helperBounce(it, hx); continue; }
                // Pebble's basket is right under it (15 px lower): leave it for him
                if (Math.abs(hx - s.rimX) > c.catchHalfW + it.r * c.catchRFrac) { this._helperCaught(it, hx); continue; }
              }
            }
          }
        }
        var gy = c.groundY - it.r * 0.6;
        if (it.y >= gy) this._hitGround(it, gy);
      } else if (it.state === 'ground') {
        it.markA = Math.max(0, it.markA - h / c.markFade);
        if (this._stepGround(it, h)) { this.items.splice(i, 1); continue; }
      } else if (it.state === 'caught') {
        it.markA = Math.max(0, it.markA - h / c.markFade);
        var u = clamp(it.t / c.caughtTime, 0, 1), by = it._byHelper ? Hp : s;
        it.x = by.rimX + it._off; it.y = by.rimY + c.caughtDrop * u * u;
        it.rot *= Math.exp(-10 * h);
        it.alpha = 1;
        if (it.t >= c.caughtTime) { this.items.splice(i, 1); continue; }
      } else if (it.state === 'pop') {
        it.markA = Math.max(0, it.markA - h / c.markFade);
        it.vy += (it._popG || 0) * h;
        it.vy *= Math.exp(-(it._popG ? 1.5 : 5) * h); it.vx *= Math.exp(-(it._popG ? 1.5 : 5) * h);
        it.x += it.vx * h; it.y += it.vy * h;
        if (it._popG) it.rot += it.spin * h;
        it.alpha = clamp(1 - it.t / (it._popLife || c.popTime), 0, 1);
        if (it.alpha <= 0) { this.items.splice(i, 1); continue; }
      }
    }
  };

  // on the grass: eggs bounce softly, roll a little, settle and fade; pinecones bounce, roll to a stop, fade.
  // Returns true when gone.
  World.prototype._stepGround = function (it, h) {
    var c = this.cfg, gy = c.groundY - it.r * 0.6;
    if (it.kind === 'puff') {
      if (!it._rest) {
        it.vy += c.groundG * h; it.y += it.vy * h;
        if (it.y >= gy && it.vy > 0) {
          it.y = gy;
          if (it.vy > 60 && it._bounces < 3) { it.vy = -it.vy * c.puffBounce; it._bounces++; }
          else { it.vy = 0; it._rest = true; }
        }
      }
      // rolling (also while hopping): friction decelerates, rotation follows the roll (no slip)
      var sp = Math.abs(it.vx), dec = (it._rest ? c.rollFriction : c.rollFriction * 0.3) * h;
      it.vx = sp <= dec ? 0 : it.vx - (it.vx > 0 ? dec : -dec);
      it.x += it.vx * h;
      if (it.x < c.xMin - 20) { it.x = c.xMin - 20; it.vx = Math.abs(it.vx) * 0.3; }
      else if (it.x > c.xMax + 20) { it.x = c.xMax + 20; it.vx = -Math.abs(it.vx) * 0.3; }
      it.rot += it.vx / it.r * h;
      if (it._rest && it.vx === 0) {
        if (it._stopT === undefined) it._stopT = it.t;
        it.alpha = clamp(1 - (it.t - it._stopT) / c.puffFade, 0, 1);
        if (it.alpha <= 0) return true;
      }
      return false;
    }
    // egg: soft bounces on the grass (restitution 0.35, the tumble slows), a little roll, then it settles on its
    // side and fades. It never cracks.
    if (!it._rest) {
      it.vy += c.groundG * h; it.y += it.vy * h;
      if (it.y >= gy && it.vy > 0) {
        it.y = gy;
        if (it.vy > 60 && it._bounces < 3) { it.vy = -it.vy * c.groundBounce; it.vx *= 0.7; it.spin *= 0.5; it._bounces++; }
        else { it.vy = 0; it._rest = true; it._restT = it.t; }
      }
      it.spin *= Math.exp(-3 * h);
      it.rot += it.spin * h;
    }
    var ev = Math.abs(it.vx), edec = (it._rest ? c.eggRollFriction : c.eggRollFriction * 0.3) * h;
    it.vx = ev <= edec ? 0 : it.vx - (it.vx > 0 ? edec : -edec);
    it.x += it.vx * h;
    if (it.x < c.xMin - 20) { it.x = c.xMin - 20; it.vx = Math.abs(it.vx) * 0.3; }
    else if (it.x > c.xMax + 20) { it.x = c.xMax + 20; it.vx = -Math.abs(it.vx) * 0.3; }
    it.y += c.sinkSpeed * h;
    if (it._rest) {
      it.rot += it.vx / it.r * h;                                    // rolls without slipping…
      var side = Math.round((it.rot - Math.PI / 2) / Math.PI) * Math.PI + Math.PI / 2;
      it.rot += (side - it.rot) * (1 - Math.exp(-c.eggSettleRate * h));   // …and settles on its long side
      it.alpha = clamp(1 - (it.t - it._restT) / c.fadeTime, 0, 1);
      if (it.alpha <= 0) return true;
    }
    return false;
  };

  World.prototype._pop = function (it, harmless) {
    it.state = 'pop'; it.t = 0; it.vx *= 0.3; it.vy = harmless ? -20 : 0; it.alpha = 1;
    if (harmless) { this.puffsPopped++; this._emit({ type: 'pop', x: it.x, y: it.y, kind: it.kind }); }
  };

  World.prototype._caught = function (it, cx) {
    var c = this.cfg, s = this.snail;
    if (it.kind === 'puff') {
      if (s.invuln > 0) { this._pop(it, true); return; }      // bounces off harmlessly in the blink window
      this._pop(it, false);
      this.zaps++;
      this.hearts = Math.max(0, this.hearts - 1);
      var had = this.combo;
      this.combo = 0; this.mult = 1;
      s.invuln = c.invulnTime; s.zap = c.zapTime; s.happy = 0; s.squash = c.squashZap;
      this._emit({ type: 'zap', x: cx, y: s.rimY, hearts: this.hearts, combo: had });
      this._helperLeave('streak');
      if (this.hearts <= 0 && this.state !== 'dead') {
        this.state = 'dead'; this._stateT = 0;
        this._emit({ type: 'dead', score: this.score, level: this.level });
      }
      return;
    }
    it.state = 'caught'; it.t = 0; it._off = clamp(cx - s.rimX, -16, 16); it.vx = 0; it.vy = 0; it.rising = false;
    if (it.claim === 'helper') { it.claim = null; if (this.helper.target === it.id) this.helper.target = null; }
    it._byHelper = false;
    var pts = this._score(it);
    s.happy = c.happyTime; s.squash = Math.max(s.squash, c.squashCatch);
    this._emit({ type: 'catch', x: cx, y: s.rimY, kind: it.kind, value: it.value, points: pts, combo: this.combo, mult: this.mult, id: it.id });
    this._afterScore();
  };

  // streak + multiplier + points + totals for one caught egg (Pebble or Sprout). Returns the points.
  World.prototype._score = function (it) {
    var c = this.cfg;
    this.combo++;
    if (this.combo > this.bestCombo) this.bestCombo = this.combo;
    var m = 1, th = c.multThresholds;
    for (var k = th.length - 1; k >= 0; k--) if (this.combo >= th[k]) { m = k + 1; break; }
    this._multUp = m > this.mult;
    this.mult = m;
    var pts = it.value * c.starPoints * this.mult;
    this.score += pts;
    this.starsTotal++;
    if (it.kind === 'gold') this.goldTotal++;
    return pts;
  };
  // after the catch event: multup, the nest, and Sprout's call at every multiple of helperCombo
  World.prototype._afterScore = function () {
    if (this._multUp) this._emit({ type: 'multup', mult: this.mult });
    this._multUp = false;
    if (!this._jarFull) {
      this.jar = Math.min(this.jarTarget, this.jar + 1);
      if (this.jar >= this.jarTarget) this._fillJar();
    }
    var c = this.cfg, H = this.helper;
    if (!H.on && H.cooldown <= 0 && this.state === 'playing' && !this._jarFull &&
        this.combo >= c.helperCombo && this.combo % c.helperCombo === 0) this._helperEnter();
  };

  World.prototype._hitGround = function (it, gy) {
    var c = this.cfg;
    it.y = gy; it.t = 0; it.state = 'ground'; it._rest = false; it.rising = false;
    if (it.kind === 'puff') {
      it.vy = -Math.abs(it.vy) * c.puffBounce; it.vx *= c.rollKeep; it._bounces = 1;
      this.puffsPopped++;
      this._emit({ type: 'puffland', x: it.x, y: c.groundY });
      return;
    }
    it.vy = -Math.abs(it.vy) * c.groundBounce; it.vx *= c.eggRollKeep; it._bounces = 1; it.spin *= 0.5;
    if (it.claim === 'helper') { it.claim = null; if (this.helper.target === it.id) this.helper.target = null; }
    if (this.state === 'playing' && !this._jarFull) {
      this.missed++;
      var had = this.combo;
      this.combo = 0; this.mult = 1;
      this._emit({ type: 'miss', x: it.x, y: c.groundY, combo: had, kind: it.kind });
      this._helperLeave('streak');
    }
  };

  /* ================= Sprout the helper (the twist, DESIGN §5.1) =================
   * off → enter (walks in from the screen side farther from Pebble, ≤ 1 s) → help (claims far eggs, walks her
   * leaf basket under them) → leave (streak broken / time up: trots off the nearer side) → off (+ cooldown).
   * No RNG is used, so she never changes the egg sequence. */
  World.prototype._helperRim = function () {
    var c = this.cfg, H = this.helper;
    H.rimX = H.x + c.helperRimDX * H.face; H.rimY = c.helperY - c.helperRimDY;
  };
  World.prototype._clearClaims = function () {
    for (var i = 0; i < this.items.length; i++) {
      var it = this.items[i];
      if (it.claim === 'helper' && (it.state === 'peek' || it.state === 'fall')) it.claim = null;
    }
    this.helper.target = null;
  };
  /** Silently remove her (reset / startLevel). */
  World.prototype._helperOff = function () {
    var c = this.cfg, H = this.helper;
    if (!H) return;
    if (this.items) this._clearClaims();
    H.on = false; H.state = 'off'; H.vx = 0; H.t = 0; H.timeLeft = 0; H.frame = 'idle'; H._catchT = 0; H.target = null;
    H.face = -1; H.x = H._px = c.xMax + c.helperEdge; H.y = c.helperY;
    this._helperRim(); H._prx = H.rimX;
  };
  World.prototype._helperEnter = function () {
    var c = this.cfg, H = this.helper, s = this.snail, mid = (c.xMin + c.xMax) / 2;
    var side = s.x < mid ? 1 : -1;                           // +1 = from the right edge, −1 = from the left
    H.on = true; H.state = 'enter'; H.t = 0; H.timeLeft = c.helperTime; H.catches = 0; H.target = null; H._catchT = 0;
    H.side = side; H.face = -side; H.y = c.helperY; H._sideT = this.time;
    H.x = H._px = side > 0 ? c.xMax + c.helperEdge : c.xMin - c.helperEdge;
    H.vx = -side * c.helperSpeed * 0.5;                      // already walking as she comes on screen
    this._helperRim(); H._prx = H.rimX;
    this.helperVisits++;
    this._emit({ type: 'helper', x: H.x, side: side });
  };
  /** reason 'streak' | 'time' (event), or null = silent (level clear). */
  World.prototype._helperLeave = function (reason) {
    var c = this.cfg, H = this.helper;
    if (!H.on || H.state === 'leave') return;
    this._clearClaims();
    H.state = 'leave'; H.t = 0; H.cooldown = c.helperCooldown;
    H.side = H.x < (c.xMin + c.xMax) / 2 ? -1 : 1;           // exit through the nearer side
    if (reason) this._emit({ type: 'helperleave', reason: reason, x: H.x });
  };
  // minimum time for her to walk |d| px from rest to rest (accel a, top speed v)
  function travelTime(d, v, a) {
    d = Math.abs(d);
    return d <= v * v / a ? 2 * Math.sqrt(d / a) : d / v + v / a;
  }
  // where should her body go (x) and which way should she face, to put her rim at rx: of the two poses (keep
  // facing / turn round) take the one that needs the least walking BACKWARD (≤ ≈ 46 px, a small shuffle);
  // keep the current facing unless turning saves 15 px of shuffling (no flicker)
  World.prototype._helperGoal = function (rx) {
    var c = this.cfg, H = this.helper, f = H.face, D = c.helperRimDX;
    var xa = rx - D * f, xb = rx + D * f;
    var backA = Math.max(0, -(xa - H.x) * f), backB = Math.max(0, (xb - H.x) * f);
    return backB + 15 < backA ? { x: xb, face: -f } : { x: xa, face: f };
  };
  // walking time to a goal: forward at helperSpeed, a backward shuffle at helperBackSpeed
  World.prototype._helperTime = function (g) {
    var c = this.cfg, H = this.helper, d = g.x - H.x, back = d * g.face < 0;
    return travelTime(d, back ? c.helperBackSpeed : c.helperSpeed, c.helperAccel) + Math.abs(H.vx) / c.helperAccel * 0.5;
  };
  World.prototype._helperPlan = function () {
    var c = this.cfg, H = this.helper, s = this.snail, Y = c.helperY - c.helperRimDY, i, it, pr, g;
    var lo = c.xMin, hi = c.xMax;
    // keep the current claim while it is still coming down
    if (H.target !== null) {
      it = null;
      for (i = 0; i < this.items.length; i++) if (this.items[i].id === H.target) { it = this.items[i]; break; }
      pr = it && (it.state === 'peek' || it.state === 'fall') && it.claim === 'helper' ? this.predict(it, Y) : null;
      if (!pr) { if (it && it.claim === 'helper' && it.state !== 'caught') it.claim = null; H.target = null; }
      else return this._helperGoal(pr.x);
    }
    // claim the soonest far egg she can reach in time (never pinecones)
    var best = null, bestT = 1e9;
    for (i = 0; i < this.items.length; i++) {
      it = this.items[i];
      if (it.kind === 'puff' || it.claim || (it.state !== 'peek' && it.state !== 'fall')) continue;
      if (Math.abs(it.mark - s.x) <= c.helperFar) continue;
      pr = this.predict(it, Y);
      if (!pr || pr.t >= bestT) continue;
      g = this._helperGoal(pr.x);
      if (this._helperTime(g) > pr.t - 0.05) continue;
      best = it; bestT = pr.t;
    }
    if (best) {
      best.claim = 'helper'; H.target = best.id;
      return this._helperGoal(this.predict(best, Y).x);
    }
    // idle on her side of the meadow, facing the middle, at least helperMinGap from Pebble: first shuffle outward
    // (up to the edge of the meadow), cross to the other side only if he really crowds her, and not twice in 2 s
    var sd = H.side, base = sd > 0 ? hi - 60 : lo + 60, edge = sd > 0 ? hi + 30 : lo - 30;
    var idle = base;
    if ((s.x - base) * sd > -c.helperMinGap) {
      idle = s.x + sd * c.helperMinGap;                      // just outside Pebble, on her side
      if ((idle - edge) * sd > 0) {
        if (this.time - H._sideT >= c.helperSideDwell) {
          H.side = sd = -sd; H._sideT = this.time;
          idle = sd > 0 ? hi - 60 : lo + 60;
        } else idle = edge;
      }
    }
    return { x: idle, face: -sd };
  };
  World.prototype._stepHelper = function (h) {
    var c = this.cfg, H = this.helper;
    if (H.state !== 'enter' && H.state !== 'help' && H.cooldown > 0) H.cooldown = Math.max(0, H.cooldown - h);
    if (!H.on) return;
    H.t += h;
    if (H._catchT > 0) H._catchT = Math.max(0, H._catchT - h);
    var goal, vmax = c.helperSpeed, a = c.helperAccel;
    if (H.state === 'enter' || H.state === 'help') {
      H.timeLeft = Math.max(0, H.timeLeft - h);
      if (H.state === 'enter' && (H.t >= c.helperEnterTime || (H.x > c.xMin + 60 && H.x < c.xMax - 60))) H.state = 'help';
      if (H.timeLeft <= 0) this._helperLeave('time');
    }
    if (H.state === 'leave') {
      vmax = c.helperLeaveSpeed;
      goal = { x: H.side > 0 ? c.xMax + c.helperEdge + 10 : c.xMin - c.helperEdge - 10, face: H.side };
    } else {
      goal = this._helperPlan();
      goal.x = clamp(goal.x, c.xMin - 50, c.xMax + 50);
    }
    // she turns round only once nearly stopped or already moving the new way (never flips mid-stride)
    if (goal.face !== H.face && (Math.abs(H.vx) < 60 || (H.vx > 0) === (goal.face > 0))) H.face = goal.face;
    // eased follow: v_des = min(vmax, ω·d, √(2·0.8·a·d)) toward the goal (no overshoot), acceleration capped
    var dx = goal.x - H.x, ad = Math.abs(dx);
    if (dx * H.face < 0) vmax = Math.min(vmax, c.helperBackSpeed);   // a backward shuffle is slow
    var vdes = (dx < 0 ? -1 : 1) * Math.min(vmax, 8 * ad, Math.sqrt(2 * 0.8 * a * ad));
    H.vx += clamp(vdes - H.vx, -a * h, a * h);
    var mv = H.vx * h;
    H.x += mv;
    H.stride += Math.abs(mv) / c.helperStride;
    if (H.stride >= 1) H.stride -= Math.floor(H.stride);
    this._helperRim();
    H.frame = H._catchT > 0 ? 'catch' : Math.abs(H.vx) > 25 ? 'walk' : 'idle';
    if (H.state === 'leave' && (H.x <= c.xMin - c.helperEdge || H.x >= c.xMax + c.helperEdge)) {
      var cd = H.cooldown;
      this._helperOff();
      H.cooldown = cd;
    }
  };
  World.prototype._helperCaught = function (it, cx) {
    var c = this.cfg, H = this.helper;
    it.state = 'caught'; it.t = 0; it._off = clamp(cx - H.rimX, -12, 12); it.vx = 0; it.vy = 0; it.rising = false;
    it.claim = 'helper'; it._byHelper = true;
    if (H.target === it.id) H.target = null;
    var pts = this._score(it);
    H.catches++; this.helperCatches++; H._catchT = c.helperCatchTime;
    this._emit({ type: 'helpercatch', id: it.id, kind: it.kind, x: cx, y: H.rimY, value: it.value, points: pts, combo: this.combo, mult: this.mult });
    this._afterScore();
  };
  // a pinecone dropping into her leaf basket bounces off harmlessly (a little arc away from her, fading)
  World.prototype._helperBounce = function (it, cx) {
    var H = this.helper, out = cx >= H.x ? 1 : -1;
    it.state = 'pop'; it.t = 0; it.alpha = 1; it.vy = -150; it.vx = out * 80; it._popG = 700; it._popLife = 0.6;
    it.spin = out * 5;
    this.puffsPopped++;
    this._emit({ type: 'helperbounce', id: it.id, kind: it.kind, x: cx, y: H.rimY });
  };

  World.prototype._fillJar = function () {
    this._jarFull = true; this._graceT = this.cfg.jarGrace;
    this._emit({ type: 'jarfull', level: this.level });
    for (var i = this.items.length - 1; i >= 0; i--) {
      var it = this.items[i];
      if (it.state === 'peek') this.items.splice(i, 1);                    // Mama stops bouncing eggs
      else if (it.kind === 'puff' && it.state === 'fall') this._pop(it, true);
    }
  };

  World.prototype._clear = function () {
    var c = this.cfg;
    var bonus = this.hearts * c.clearBonusPerHeart;
    this.score += bonus;
    this.levelsCleared++;
    this.state = 'cleared'; this._stateT = 0;
    this._helperLeave(null);            // she trots off during the celebration (no event); no cooldown carried over
    this.helper.cooldown = 0;
    this._emit({ type: 'cleared', bonus: bonus, level: this.level });
    if (c.healOnClear > 0 && this.lap < c.healLaps && this.hearts < this.heartsMax) {
      this.hearts = Math.min(this.heartsMax, this.hearts + c.healOnClear);
      this._emit({ type: 'heal', hearts: this.hearts });
    }
  };

  /** Compact snapshot for debug / tests. */
  World.prototype.snapshot = function () {
    var s = this.snail, sh = this.ship;
    return {
      state: this.state, level: this.level, zone: this.zone, zoneName: ZONES[this.zone], lap: this.lap,
      score: this.score, hearts: this.hearts, combo: this.combo, mult: this.mult,
      jar: this.jar, jarTarget: this.jarTarget, items: this.items.length,
      snail: { x: +s.x.toFixed(2), y: +s.y.toFixed(2), rimX: +s.rimX.toFixed(2), rimY: +s.rimY.toFixed(2), frame: s.frame },
      ship: { x: +sh.x.toFixed(2), dir: sh.dir, aim: +sh.aim.toFixed(3), recoil: +sh.recoil.toFixed(3) },
      jet: { charge: +this.jet.charge.toFixed(3), air: this.jet.air },
      helper: { state: this.helper.state, x: +this.helper.x.toFixed(2), timeLeft: +this.helper.timeLeft.toFixed(2), catches: this.helper.catches },
      wind: { x: +this.wind.x.toFixed(2), warn: +this.wind.warn.toFixed(2) },
      time: +this.time.toFixed(3)
    };
  };

  PD.CONFIG = CONFIG;
  PD.DIFFICULTY = DIFFICULTY;
  PD.ZONES = ZONES;
  PD.World = World;
})(window.PD = window.PD || {});
