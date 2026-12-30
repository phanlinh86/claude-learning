/* Juni's Rooftop Serenade — FRN.CONFIG, FRN.DIFFICULTY, FRN.LEVELS, FRN.ARENA/MAKER/SPOUT/SPAWN, FRN.World
 * Headless, deterministic simulation (no DOM). Contract: docs/DESIGN.md §5. Tuning notes: docs/MECHANICS.md.
 *
 *   const w = new FRN.World({ seed, difficulty: 'easy'|'normal'|'hard', level: 0, config: {} });
 *   w.setTarget(x, y) / w.clearTarget() / w.setAxis(ax, ay)
 *   w.update(dt); w.drainEvents(); w.getState(); w.gotoLevel(i); w.alpha
 *
 * ============================== CONVENTIONS ==============================
 *  Units: logical px on the 960×540 stage, seconds, radians. y grows DOWN.
 *  Every entity's (x, y) is its GROUND point (shadow centre). Airborne things have z (px above the ground,
 *  up = +z); the renderer draws them at y − z with a shadow at y. Juni trots on the roof (z = a 0–3 px trot
 *  bounce, a ≈ 6 px hop on a catch); notes float down and hover-bob 6 ± 3 px; Hoot the owl flies at z ≈ 70.
 *  update(dt) runs fixed sub-steps of CONFIG.step (1/120 s) with an accumulator; `alpha` = leftover / step
 *  for render interpolation: drawX = prevX + (x − prevX) · alpha (same for y, z, rot, roll).
 *  All collisions are circles on the ground plane. Results depend only on the seed and on the sub-step at
 *  which input arrives, so the same seed + the same input stream = the same game.
 * ========================================================================
 */
(function (FRN) {
  'use strict';

  var TAU = Math.PI * 2;

  /* ---------------- stage geometry (DESIGN §2) ---------------- */
  var ARENA = { x: 40, y: 92, w: 880, h: 420 };          // where ground points may be
  var MAKER = { x: 480, y: 330 };                        // Grammo's base centre (sprite anchor)
  var MAKER_COLLIDER = { x: 480, y: 305, r: 78 };        // solid circle
  var SPOUT = { x: 480, y: 196 };                        // screen point of the horn's mouth
  var SPAWN = { x: 480, y: 470 };                        // Juni's start, below Grammo

  /* Prop colliders relative to the prop's ground point. */
  var PROP_COLLIDERS = {
    jar: { dy: -8, r: 18 },
    cube: { dy: -16, r: 28 },
    bun: { dy: -18, r: 28 }
  };

  var ZONES = ['spring', 'summer', 'autumn', 'winter'];

  /* ---------------- tunables ---------------- */
  var CONFIG = {
    // --- timing
    step: 1 / 120,          // s; fixed simulation sub-step (smooth, deterministic, cheap)
    maxDt: 0.25,            // s; largest dt accepted per update() (tab-out guard; speed ×8 at 30 fps still fits)
    introTime: 1.2,         // s; season banner. Juni may trot, nothing else moves or spawns (Hoot keeps flying)
    clearTime: 2.6,         // s; celebration: leftover notes float to Juni, soots doze, then the calendar flips

    // --- Juni (a little fox trotting on the roof)
    juniR: 18,              // px; collider radius of her ground point (≈ half the 36 px body at 72 px drawn)
    accel: 2600,            // px/s²; towards the wanted velocity: 0 → 230 px/s in ≈ 0.09 s (paws grip)
    brake: 2200,            // px/s²; with no input: 230 → 0 in ≈ 0.1 s, ≈ 12 px of slide (a fox stops quickly)
    arriveR: 6,             // px; pointer-follow stops inside this
    arriveSafety: 0.85,     // ×; fraction of the braking distance used by the arrive profile (no overshoot)
    faceDeadZone: 25,       // px/s; |vx| needed to turn around (no flicker when trotting straight up/down)
    walkMin: 20,            // px/s; below this Juni is 'idle'
    trotHz: [1.8, 2.6],     // stride cycles/s from a slow walk to full speed (`walk` += this; 2 footfalls/cycle)
    trotBob: 3,             // px; trot bounce z = trotBob·amp·|sin(2π·walk)| (peaks mid-stride, 0 at each footfall)
    trotEase: 10,           // 1/s; the bounce amplitude follows the speed with this rate (fades out when stopping)
    trotFull: 0.6,          // × max speed at which the bounce reaches full height
    hopZ: 6,                // px; the little hop on a catch …
    hopG: 1500,             // px/s²; … under this gravity (take-off 134 px/s, 0.18 s in the air)
    bankAcc: 2600,          // px/s²; horizontal acceleration that gives a full lean (bank = ±1)
    bankEase: 10,           // 1/s; bank follows its target with this rate (no twitching)
    happyTime: 0.45,        // s; happy face after catching a note
    hurtTime: 0.8,          // s; dizzy after a bump (input ignored while the knock-back slides out)
    knockBack: 260,         // px/s; push away from the soot puff on a bump
    hurtBrake: 800,         // px/s²; friction during the knock-back → ≈ 42 px slide
    invulnTime: 2.5,        // s; safe blink after a bump
    hitForgive: 16,         // px; soot and Juni must overlap this much before a bump (fluffy edges)
    steerPad: 4,            // px; extra clearance when Juni auto-steers around an obstacle towards the finger

    // --- notes: light ballistic arcs, pendulum sway, one soft bounce, hover-bob (docs/MECHANICS.md §4)
    pickR: 40,              // px; Juni's ground point within this of a note's ground point = caught (generous)
    catchZ: 60,             // px; a note is catchable below this height
    airZ: 24,               // px; a catch at z ≥ this is an "air catch" (`note.air`)
    noteG: 380,             // px/s²; soft gravity (a light paper note, not a coin)
    noteDrag: 0.6,          // 1/s; linear air drag on vz while falling only → it floats down (terminal 633 px/s)
    noteHDrag: 0.35,        // 1/s; horizontal air drag (the arc leans back a little as it slows)
    noteBounce: 0.25,       // restitution on the roof (vertical speed kept) → one soft ≈ 6–10 px bounce
    noteSlide: 0.15,        // horizontal speed kept by the bounce (the roof grabs it) → ≤ 10 px of slide
    bounceMinV: 30,         // px/s; a slower rebound is swallowed → it just rests
    maxBounces: 1,          // one soft bounce
    swayAmp: [0.32, 0.45],  // rad; pendulum sway amplitude at launch (maker notes)
    popSway: [0.2, 0.32],   // rad; … pop notes (a smaller hop, a smaller swing)
    swayMax: 0.45,          // rad; |rot| never exceeds this (energy capped)
    swayHz: 1.3,            // Hz; pendulum frequency in the air …
    swayDamp: 0.05,         // … damping ratio (keeps swinging through the ≈ 1.5 s flight)
    swayDrift: 4,           // px; sideways drift x = −swayDrift·rot/swayMax (a pendulum bob moves with its swing)
    settleHz: 1.6,          // Hz; after landing the wobble is a bit quicker …
    settleDamp: 0.25,       // … and strongly damped (settled in ≈ 1 s)
    landKick: 1.0,          // rad/s; touchdowns kick the wobble a little (energy still capped at swayMax)
    hoverZ: 6,              // px; resting notes hover-bob at z = hoverZ + hoverBob·sin(2π·hoverHz·age) …
    hoverBob: 3,            // px
    hoverHz: 0.8,           // Hz
    hoverRise: 0.45,        // s; … eased in (smoothstep) from the roof after the bounce: no jump
    spoutZ: 134,            // px; horn mouth height above MAKER's ground point (330 − 196)
    blowVz: [150, 220],     // px/s; upward puff out of the horn → apex 30–64 px above the spout, flight 1.4–1.7 s
    landMin: 120,           // px; resting spot distance from MAKER, min
    landMax: 300,           // px; … max (always inside ARENA, off obstacles)
    popH: [44, 56],         // px; pop notes rise this high out of the roof and float back (≈ 1.1 s up and down)
    popDelay: 3.6,          // s; between two pop-ups (the field refills gently)
    noteSpacing: 56,        // px; min distance between two notes
    noteEdge: 26,           // px; notes rest this far inside ARENA
    noteTop: 116,           // px; min ground y of a note (keeps it well clear of the HUD band, y < 92)
    noteFromJuni: 150,      // px; pop-ups appear at least this far from Juni (she has to trot for them)
    noteFromSoot: 60,       // px; … and from soots
    noteFromObstacle: 60,   // px; … and from obstacle collider edges (pop-ups); maker notes use noteObsPad
    noteObsPad: 26,         // px; maker-note touchdown and rest clearance from collider edges (reachable)
    extraNotes: 4,          // never more notes on the field than the season still needs + this
    blinkTime: 2,           // s; renderer fades a resting note's alpha in its last 2 s (reads life − age)
    clearFly: 520,          // px/s; leftover notes float to Juni during 'clear'
    g: 900,                 // px/s²; gravity for the cocoa's little hop

    // --- Hoot the owl (the twist, DESIGN §5)
    hootCombo: 5,           // she comes when the combo reaches this (and later at every multiple of it)
    hootTime: 12,           // s; helping time (Easy: DIFFICULTY.easy.hootTime = 15)
    hootCooldown: 10,       // s; rest after she has left before she can come again
    hootFar: 200,           // px; she only takes notes at least this far from Juni (ground distance)
    hootJuniNear: 110,      // px; if Juni comes this close to her note she lets Juni have it (claim dropped)
    hootAccel: 700,         // px/s²; max steering acceleration (ground plane): turn radius at full speed ≈ 97 px
    hootSpeed: 260,         // px/s; max flying speed while helping
    hootGlide: 120,         // px/s; lazy circling speed above Grammo when there is nothing to fetch
    hootLeaveSpeed: 320,    // px/s; flying off
    hootArrive: 0.7,        // × braking distance used by the arrive profile (she slows into the swoop)
    hootEnterZ: 90,         // px; height she enters at
    hootCruiseZ: 70,        // px; cruise height
    hootSwoopZ: 18,         // px; height at the bottom of a swoop …
    hootSwoopR: 140,        // px; … reached over the last 140 px of ground distance (smoothstep: no kink, no jitter)
    hootLeaveZ: 110,        // px; she climbs to this while leaving
    hootZW: 12,             // rad/s; height follows its target with a critically damped spring
    hootClimbMax: 140,      // px/s; |vz| cap
    hootCatchR: 24,         // px; ground distance to catch her target …
    hootCatchZ: 60,         // px; … while the note is below this height …
    hootCatchDZ: 26,        // px; … and she is at most this far above it (a visible swoop, QA 2026-12-30)
    hootCatchTime: 0.35,    // s; 'catch' frame after a catch
    hootFlapHz: [3, 6],     // Hz; wing beats gliding / climbing or turning hard
    hootFlapEase: 5,        // 1/s; wing-beat rate eases between them
    hootFaceEase: 7,        // 1/s; `face` eases towards ±1 (a smooth turn, ≈ 0.3 s)
    hootBankEase: 6,        // 1/s; bank follows the lateral acceleration
    hootGiveUp: 4,          // s; chasing one note longer than this → give up and pick another (never orbits)
    hootPickEvery: 0.25,    // s; how often she looks for a new note while she has none
    hootEnterMax: 1.4,      // s; 'enter' becomes 'help' after this at the latest
    hootCircleR: [170, 105],// px; lazy ellipse around Grammo (x, y radii, ground plane)
    hootOff: 70,            // px; she is off-screen once her drawn point (y − z) is this far above the top

    // --- maker (Grammo the gramophone)
    rumbleTime: 0.9,        // s; warning crackle/wobble before a puff
    blowCount: [2, 4],      // notes per puff (inclusive)
    blowJitter: 0.2,        // ±20 % on the puff interval
    firstBlow: 0.55,        // × interval; the first puff of a season comes a bit sooner
    puffTime: 0.6,          // s; `maker.puffT` after a puff (renderer: squash + glow)

    // --- soot puffs
    sootR: 22,            // px; collider AND rolling radius (≈ the 56 px ball's 24 px drawn radius)
    sootAccel: 700,       // px/s²; quick little starts/stops
    sootCapFrac: 0.5,     // soots never exceed 0.5 × Juni's speed (always escapable)
    sootSepDist: 56,      // px; soots push apart inside this
    sootEnterTime: 0.9,   // s; rolling in from the rim (harmless), ends with a little hop into the field
    sootFirstDelay: 0.6,  // s; after 'go' the first soot enters
    sootGap: 2.5,         // s; between soot entries
    sootSpawnMin: 300,    // px; entry point at least this far from Juni (when possible)
    sootG: 1100,          // px/s²; gravity on hops (a light puffball, but a quick snappy hop)
    sootHopV: [130, 170], // px/s; hop take-off speed → 8–13 px high, 0.24–0.31 s in the air
    sootHopCool: 0.4,     // s; min time between two hops
    sootBumpHop: 1.22,    // × hop take-off speed after a bump (prop / soot / Juni) → ≈ 1.5× higher
    sootBumpV: 22,        // px/s; normal speed into a prop / another soot that makes it bounce + hop
    sootBounce: 0.45,     // restitution of that bounce (off props and each other)
    turnHop: 1.2,           // rad; a heading change faster than the smoothed heading can follow → hop
    turnEase: 6,            // 1/s; smoothed heading follow rate (a steady weave never triggers a hop)
    turnMinFrac: 0.5,       // × sootSpeed; turns only count above this speed
    chaseTime: [3, 6],      // s; a chase spell
    wanderTime: [2, 4],     // s; a wander spell
    wanderMul: 0.7,         // × speed while wandering
    wobble: 0.2,            // sideways weave amplitude (fraction of the forward direction)
    wobbleHz: 1.2,          // Hz; sideways weave frequency
    squashHz: 2.4,          // Hz; natural frequency of the squash spring
    squashDamp: 0.3,        // damping ratio (< 1: it jiggles a few times after a kick)
    squashGain: 0.5,        // spring rest offset per unit of (speed change / sootAccel): speeding up stretches
    squashLand: 7,          // 1/s; squash velocity kick on a hop landing (scaled by impact / mean hop speed)
    squashRoll: 2.5,        // 1/s; small kick every half turn (a lumpy puffball)
    squashBump: 9,          // 1/s; kick when it is knocked back (a big slump)
    dizzyTime: 1.5,         // s; a soot stops after a bump
    afterPinchAway: 300,    // px; then it wanders off to a spot at least this far from Juni (no bump chains)
    sootKnock: 140,       // px/s; the soot is pushed back after a bump
    sootFriction: 5,      // 1/s; exponential velocity decay while dizzy
    steerPadSoot: 6,      // px; obstacle clearance when soots steer around props

    // --- score / bonuses
    noteBase: 10,           // points per note
    noteStep: 2,            // + per combo step
    noteMaxCombo: 10,       // combo bonus caps at +20
    clearBonus: 50,         // season finished
    perfectBonus: 50,       // … without losing a heart
    cocoaLife: 14           // s; a mug of cocoa waits this long
  };

  /* Difficulty presets (season index 0 spring … 3 winter). docs/MECHANICS.md §2. */
  var DIFFICULTY = {
    easy: {
      hearts: 5,
      speed: 230,                       // px/s Juni max speed
      sootSpeed: [30, 34, 38, 42],      // px/s (≈ 1/7 – 1/5 of Juni)
      soots: [1, 1, 1, 1],              // playtest 2026-12-30: a 2nd Winter soot doubled bumps for slow 4-year-olds
      goal: [22, 24, 26, 28],           // notes in the song (≈ 55–70 s a season for a 4-year-old, Hoot helping)
      blow: [8, 8, 7, 7],               // s between puffs (bunches of 2–4: easy chains for Hoot)
      notesOnField: 3,                  // pop-up notes kept on the roof
      noteLife: 26,                     // s a resting note waits before it fades
      comboWindow: 7,                   // s to keep a chain going (small kids trot slowly) → Hoot in season 1
      chaseFrac: 0.12,                  // probability a soot's next spell is a chase (else wander)
      cocoaEvery: [8, 12],              // s between cocoa chances (only while a heart is missing)
      wanderPinch: false,               // a wandering soot only bumps Juni aside; only a chasing one hurts
      loopSoots: 0,                     // extra soots per loop (none on Easy)
      hootTime: 15                      // s Hoot helps (longer for small kids)
    },
    normal: {
      hearts: 3, speed: 230,
      sootSpeed: [46, 52, 58, 64], soots: [1, 1, 1, 2], goal: [26, 28, 30, 32], blow: [9, 8, 8, 8],
      notesOnField: 2, noteLife: 11, comboWindow: 2.8, chaseFrac: 0.35, cocoaEvery: [14, 20], wanderPinch: true, loopSoots: 1,
      hootTime: 12
    },
    hard: {
      hearts: 3, speed: 235,
      sootSpeed: [62, 68, 74, 80], soots: [2, 2, 2, 3], goal: [28, 30, 32, 34], blow: [7, 7, 6, 6],
      notesOnField: 2, noteLife: 9, comboWindow: 2.4, chaseFrac: 0.5, cocoaEvery: [18, 26], wanderPinch: true, loopSoots: 1,
      hootTime: 12
    }
  };

  /* Prop layouts per season. Rules (checked by tests/unit/run.js): inside ARENA with ≥ 44 px between a
   * collider and the ARENA edge (Juni is 36 px wide), ground points ≥ 110 px apart, collider ≥ 110 px from
   * the maker circle's edge, ≥ 110 px from SPAWN, jars at y ≥ 190 (their tops stay under the HUD). */
  var LEVELS = [
    { zone: 'spring', props: [
      { kind: 'jar', x: 170, y: 200 }, { kind: 'cube', x: 790, y: 190 }, { kind: 'bun', x: 230, y: 440 }
    ] },
    { zone: 'summer', props: [
      { kind: 'jar', x: 150, y: 190 }, { kind: 'cube', x: 760, y: 196 }, { kind: 'jar', x: 820, y: 410 },
      { kind: 'bun', x: 250, y: 430 }
    ] },
    { zone: 'autumn', props: [
      { kind: 'jar', x: 130, y: 300 }, { kind: 'cube', x: 300, y: 190 }, { kind: 'cube', x: 820, y: 250 },
      { kind: 'bun', x: 700, y: 440 }, { kind: 'bun', x: 260, y: 450 }
    ] },
    { zone: 'winter', props: [
      { kind: 'cube', x: 180, y: 210 }, { kind: 'jar', x: 770, y: 200 }, { kind: 'bun', x: 150, y: 420 },
      { kind: 'jar', x: 320, y: 440 }, { kind: 'cube', x: 800, y: 420 }
    ] }
  ];

  /* ---------------- small helpers ---------------- */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hyp(x, y) { return Math.sqrt(x * x + y * y); }
  function wrapAngle(a) { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; }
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

  /* Push a circle (e, radius r) out of every obstacle; remove the inward part of its velocity (slide).
   * With `rest` > 0, an impact faster than `minV` bounces back with that restitution instead.
   * Returns the largest inward normal speed met (px/s, ≥ 0). */
  function collide(e, r, obstacles, rest, minV) {
    var hit = 0;
    for (var pass = 0; pass < 2; pass++) {
      for (var i = 0; i < obstacles.length; i++) {
        var o = obstacles[i], dx = e.x - o.cx, dy = e.y - o.cy, d = hyp(dx, dy), min = o.r + r;
        if (d >= min) continue;
        var nx, ny;
        if (d < 1e-6) { nx = 0; ny = 1; } else { nx = dx / d; ny = dy / d; }
        e.x = o.cx + nx * min; e.y = o.cy + ny * min;
        var vn = e.vx * nx + e.vy * ny;
        if (vn < 0) {
          var k = rest && -vn > minV ? 1 + rest : 1;
          e.vx -= k * vn * nx; e.vy -= k * vn * ny;
          if (-vn > hit) hit = -vn;
        }
      }
    }
    return hit;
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

  /* ---------------- light ballistic flight (closed form, so landing spots are exact) ----------------
   * Rising: plain gravity (no drag: a puffed note shoots up crisply). Falling: gravity g and linear drag k on vz,
   * V = g/k is the terminal speed (633 px/s), so a note floats down instead of dropping:
   *   up (t ≤ ta = vz0/g):  z = z0 + vz0·t − g·t²/2
   *   down (τ = t − ta):    vz = −V + (v0 + V)·e^(−kτ);  z = h − V·τ + (v0 + V)(1 − e^(−kτ))/k   (h = apex, v0 = 0)
   * Horizontal: linear drag kh on both axes, p(t) = p0 + v0·(1 − e^(−kh·t))/kh.                                  */
  function fallZ(z0, vz0, g, k, t) {
    var ta = vz0 > 0 ? vz0 / g : 0;
    if (t <= ta) return z0 + vz0 * t - 0.5 * g * t * t;
    var h = z0 + (vz0 > 0 ? vz0 * vz0 / (2 * g) : 0), v0 = vz0 > 0 ? 0 : vz0, tau = t - ta;
    if (k < 1e-6) return h + v0 * tau - 0.5 * g * tau * tau;
    var V = g / k;
    return h - V * tau + (v0 + V) * (1 - Math.exp(-k * tau)) / k;
  }
  function fallVz(vz0, g, k, t) {
    var ta = vz0 > 0 ? vz0 / g : 0;
    if (t <= ta) return vz0 - g * t;
    var v0 = vz0 > 0 ? 0 : vz0, tau = t - ta;
    if (k < 1e-6) return v0 - g * tau;
    var V = g / k;
    return -V + (v0 + V) * Math.exp(-k * tau);
  }
  function fallTime(z0, vz0, g, k) {
    if (z0 <= 0 && vz0 <= 0) return 0;
    var lo = vz0 > 0 ? vz0 / g : 0, hi = lo + 0.05;
    while (fallZ(z0, vz0, g, k, hi) > 0) hi = lo + (hi - lo) * 2;
    for (var i = 0; i < 60; i++) { var m = (lo + hi) / 2; if (fallZ(z0, vz0, g, k, m) > 0) lo = m; else hi = m; }
    return hi;
  }
  function riseH(vz0, g) { return vz0 > 0 ? vz0 * vz0 / (2 * g) : 0; }
  function vzFor(h, g) { return Math.sqrt(2 * g * Math.max(0, h)); }
  function smooth(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }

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

  function newHoot() {
    return { state: 'off', x: 480, y: -120, z: CONFIG.hootEnterZ, prevX: 480, prevY: -120, prevZ: CONFIG.hootEnterZ,
      vx: 0, vy: 0, vz: 0, face: 1, bank: 0, flap: 0, frame: 'fly1', frameT: 0, left: 0, dur: 0, target: null,
      cooldown: 0, catches: 0, _hz: 3, _st: 0, _tT: 0, _pickT: 0, _cdir: 1, _ex: 0, _ey: 0 };
  }

  World.prototype.reset = function () {
    var root = FRN.RNG(this.seed), c = this.cfg;
    this.rng = root.fork('world');          // spawns, landing spots, kinds, sway
    this.crng = root.fork('soots');         // soot moods and hops (separate stream: soot AI never shifts notes)
    this.hrng = root.fork('hoot');          // Hoot's entry spot (never shifts notes either)
    this._acc = 0;
    this.alpha = 0;
    this._events = [];
    this._nid = 0; this._cid = 0;
    this.t = 0;
    this.score = 0;
    this.maxHearts = this.diff.hearts;
    this.hearts = this.maxHearts;
    this.comboWindow = this.diff.comboWindow;
    this.stats = { notes: 0, makerNotes: 0, airCatches: 0, pinches: 0, cocoas: 0, levelsCleared: 0, perfectLevels: 0,
      bestCombo: 0, distance: 0, hoots: 0, hootNotes: 0 };
    this.hoot = newHoot();
    this._hootPending = false;
    this._skip = {};
    this.target = null;
    this.axis = { x: 0, y: 0 };
    this.juni = { x: SPAWN.x, y: SPAWN.y, z: 0, prevX: SPAWN.x, prevY: SPAWN.y, prevZ: 0, vx: 0, vy: 0,
      face: 1, bank: 0, state: 'idle', stateT: 0, walk: 0, r: c.juniR, _amp: 0, _hz: 0, _hv: 0 };
    this._lastKind = -1;
    this._setupLevel(this.startLevel);
  };

  World.prototype._emit = function (type, data) {
    var e = { type: type };
    if (data) for (var k in data) e[k] = data[k];
    this._events.push(e);
  };

  World.prototype.drainEvents = function () { var e = this._events; this._events = []; return e; };

  World.prototype._hootTime = function () { return this.diff.hootTime != null ? this.diff.hootTime : this.cfg.hootTime; };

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
    this.notes = []; this.soots = []; this.cocoa = null;
    if (this.hoot) { this.hoot.target = null; this.hoot._tT = 0; }      // her note went with the old season
    this.obstacles = buildObstacles(level);
    this.sootSpeed = Math.min(d.sootSpeed[this.zone] * Math.min(1.35, Math.pow(1.1, this.loop)), c.sootCapFrac * d.speed);
    this._sootsLeft = d.soots[this.zone] + Math.min(2, (d.loopSoots || 0) * Math.max(0, this.loop - 1));   // loops 3+: one more soot per loop (max +2)
    this._sootTimer = c.sootFirstDelay;
    this._popTimer = 0.2;
    this._cocoaT = this.rng.range(d.cocoaEvery[0], d.cocoaEvery[1]);
    this._lostHeart = false;
    this._blowN = 0;
    var iv = d.blow[this.zone];
    this.maker = { rumbleT: 0, next: iv * c.firstBlow, puffT: 0 };
    var T = this.juni;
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
    var T = this.juni, i, e;
    T.prevX = T.x; T.prevY = T.y; T.prevZ = T.z;
    for (i = 0; i < this.soots.length; i++) { e = this.soots[i]; e.prevX = e.x; e.prevY = e.y; e.prevZ = e.z; e.prevRoll = e.roll; }
    for (i = 0; i < this.notes.length; i++) { e = this.notes[i]; e.prevX = e.x; e.prevY = e.y; e.prevZ = e.z; e.prevRot = e.rot; }
    if (this.cocoa) { e = this.cocoa; e.prevX = e.x; e.prevY = e.y; e.prevZ = e.z; }
    e = this.hoot; e.prevX = e.x; e.prevY = e.y; e.prevZ = e.z;
  };

  World.prototype._step = function (dt) {
    var c = this.cfg;
    this._savePrev();
    this.t += dt;
    this.phaseT += dt;
    if (this.maker.puffT > 0) this.maker.puffT = Math.max(0, this.maker.puffT - dt);

    if (this.phase === 'intro') {
      this._moveJuni(dt, true);
      this._updateHoot(dt);
      if (this.phaseT >= c.introTime) {
        this.phase = 'playing'; this.phaseT = 0; this._emit('go');
        if (this._hootPending) {                         // earned on the last note of the season before
          this._hootPending = false;
          if (this.hoot.state === 'off' && this.hoot.cooldown <= 0) this._hootEnter();
        }
      }
      return;
    }
    if (this.phase === 'playing') {
      if (this.invulnT > 0) this.invulnT = Math.max(0, this.invulnT - dt);
      if (this.comboT > 0) {
        this.comboT -= dt;
        if (this.comboT <= 0) this._endCombo();
      }
      this._moveJuni(dt, true);
      this._spawnSoots(dt);
      this._updateSoots(dt);
      this._updateNotes(dt);
      this._updateCocoa(dt);
      this._pickups();                                   // Juni first …
      this._updateHoot(dt);                              // … then Hoot (she may catch her note this step)
      if (this.phase !== 'playing') return;              // the song just finished
      this._pinches();
      if (this.phase !== 'playing') return;              // last heart lost
      this._updateMaker(dt);
      this._spawnPops(dt);
      return;
    }
    if (this.phase === 'clear') {
      this._moveJuni(dt, false);
      this._updateSoots(dt);
      this._clearNotesFly(dt);
      this._updateHoot(dt);
      if (this.phaseT >= c.clearTime) {
        var next = this.level + 1;
        this._emit('levelUp', { level: next, zone: next % 4 });
        this._setupLevel(next);
      }
      return;
    }
    // 'over': Juni naps, the world rests (Hoot finishes flying away)
    this._moveJuni(dt, false);
    this._updateHoot(dt);
  };

  /* ---------------- Juni: a trotting fox ---------------- */
  World.prototype._moveJuni = function (dt, canInput) {
    var T = this.juni, c = this.cfg, sp = this.diff.speed, wx = 0, wy = 0, acc = c.brake;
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
          // arrive: never faster than what the brake can stop before the target → no overshoot
          var vmax = Math.min(sp, Math.sqrt(2 * c.brake * c.arriveSafety * (d - c.arriveR)));
          wx = dir.x * vmax; wy = dir.y * vmax; acc = c.accel;
        }
      }
    }
    var vx0 = T.vx;
    approach(T, wx, wy, acc, dt);
    // bank: eased lean from the horizontal (screen-lateral) acceleration; braking leans back
    var bankT = clamp((T.vx - vx0) / dt / c.bankAcc, -1, 1);
    if (T.state === 'sleep') bankT = 0;
    T.bank += (bankT - T.bank) * Math.min(1, c.bankEase * dt);
    var ox = T.x, oy = T.y;
    T.x += T.vx * dt; T.y += T.vy * dt;
    collide(T, T.r, this.obstacles);
    clampArena(T, T.r);
    var moved = hyp(T.x - ox, T.y - oy), speed = hyp(T.vx, T.vy);
    this.stats.distance += moved;
    // trot: `walk` = stride phase (cycles). Two footfalls per stride (walk1 / walk2 frames), the body bounces
    // |sin(2π·walk)| between them. When she stops, the stride finishes to the next footfall (z ends at 0).
    var sleeping = T.state === 'sleep', trotting = !sleeping && T.state !== 'hurt' && speed > c.walkMin;
    var ampT = trotting ? Math.min(1, speed / (c.trotFull * sp)) : 0;
    T._amp += (ampT - T._amp) * Math.min(1, c.trotEase * dt);
    if (!trotting && T._amp < 1e-3) T._amp = 0;
    var hz = c.trotHz[0] + (c.trotHz[1] - c.trotHz[0]) * Math.min(1, speed / sp);
    if (trotting) {
      var h0 = Math.floor(T.walk * 2);
      T.walk += dt * hz;
      if (Math.floor(T.walk * 2) !== h0) this._emit('step', { x: T.x, y: T.y });   // a footfall
    } else if (!sleeping) {
      var stop = Math.ceil(T.walk * 2 - 1e-9) / 2;          // finish the stride to the next footfall
      T.walk = Math.min(stop, T.walk + dt * c.trotHz[0]);
    }
    var planted = !trotting && Math.abs(T.walk * 2 - Math.round(T.walk * 2)) < 1e-9;   // all four paws down
    var trotZ = planted ? 0 : c.trotBob * T._amp * Math.abs(Math.sin(TAU * T.walk));
    // catch hop: a small ballistic hop
    if (T._hz > 0 || T._hv > 0) {
      T._hz += T._hv * dt - 0.5 * c.hopG * dt * dt; T._hv -= c.hopG * dt;   // exact constant-gravity step
      if (T._hz <= 0) { T._hz = 0; T._hv = 0; }
    }
    T.z = Math.max(trotZ, T._hz);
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

  World.prototype._setJuniState = function (s) { this.juni.state = s; this.juni.stateT = 0; };

  /* ---------------- spot finding ---------------- */
  World.prototype._inPlayRect = function (x, y, edge) {
    return x >= ARENA.x + edge && x <= ARENA.x + ARENA.w - edge && y >= Math.max(ARENA.y + edge, this.cfg.noteTop) && y <= ARENA.y + ARENA.h - edge;
  };

  World.prototype._clearOfObstacles = function (x, y, pad) {
    for (var i = 0; i < this.obstacles.length; i++) {
      var o = this.obstacles[i];
      if (hyp(x - o.cx, y - o.cy) < o.r + pad) return false;
    }
    return true;
  };

  World.prototype._farFromNotes = function (x, y, minD) {
    for (var i = 0; i < this.notes.length; i++) {
      var n = this.notes[i];
      if (hyp(x - n.landX, y - n.landY) < minD) return false;
    }
    if (this.cocoa && hyp(x - this.cocoa.x, y - this.cocoa.y) < minD) return false;
    return true;
  };

  /* A random reachable ground spot for a pop-up (note or cocoa). Constraints relax after 30 tries. */
  World.prototype._findSpot = function () {
    var c = this.cfg, r = this.rng, T = this.juni;
    for (var tries = 0; tries < 60; tries++) {
      var k = tries < 30 ? 1 : 0.6;
      var x = r.range(ARENA.x + c.noteEdge, ARENA.x + ARENA.w - c.noteEdge);
      var y = r.range(c.noteTop, ARENA.y + ARENA.h - c.noteEdge);
      if (hyp(x - T.x, y - T.y) < c.noteFromJuni * k) continue;
      if (!this._clearOfObstacles(x, y, Math.max(c.noteObsPad, c.noteFromObstacle * k))) continue;
      if (!this._farFromNotes(x, y, c.noteSpacing * k)) continue;
      var bad = false;
      for (var i = 0; i < this.soots.length; i++) if (hyp(x - this.soots[i].x, y - this.soots[i].y) < c.noteFromSoot * k) { bad = true; break; }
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

  World.prototype._room = function () { return this.goal - this.got + this.cfg.extraNotes - this.notes.length; };

  /* ---------------- notes: flight planning ----------------
   * The vertical motion (first arc + the soft bounce) does not depend on the horizontal one, so it is planned
   * first: segment i starts at height z0_i with upward speed vz0_i and lasts T_i; at the touchdown the roof keeps
   * noteBounce of the vertical speed and noteSlide of the horizontal one. The horizontal travel of the whole
   * flight is v_h0 · F with F = Σ a_i (1 − e^(−kh T_i)) / kh (a_i = speed factor at segment i's start), so the
   * launch speed that makes the note COME TO REST exactly on (landX, landY) is D / F. */
  World.prototype._vertPlan = function (z0, vz0) {
    var c = this.cfg, g = c.noteG, k = c.noteDrag, kh = Math.max(1e-4, c.noteHDrag), segs = [], t = 0, z = z0, vz = vz0, a = 1, F = 0;
    for (var b = 0; ; b++) {
      var T = fallTime(z, vz, g, k), ek = Math.exp(-kh * T);
      segs.push({ t0: t, T: T, z0: z, vz0: vz, a: a, f0: F });
      F += a * (1 - ek) / kh;
      t += T;
      var nv = c.noteBounce * -fallVz(vz, g, k, T);
      if (b >= c.maxBounces || nv < c.bounceMinV) break;
      a *= ek * c.noteSlide; z = 0; vz = nv;
    }
    return { segs: segs, F: F, T: t };
  };

  /* (Re)launch note n from its current base point so that it comes to rest on (tx, ty). */
  World.prototype._launch = function (n, z0, vz0, tx, ty) {
    var c = this.cfg, P = this._vertPlan(z0, vz0), x0 = n._bx, y0 = n._by;
    n.landX = tx; n.landY = ty;
    if (P.T <= 1e-6) {                                                     // already on the roof: just rest
      n._bx = tx; n._by = ty; n.z = n.vx = n.vy = n.vz = 0;
      n.state = 'ground'; n._gt = 0; n.life = n.age + this.diff.noteLife;
      return;
    }
    var vx = (tx - x0) / P.F, vy = (ty - y0) / P.F;
    for (var i = 0; i < P.segs.length; i++) {
      var s = P.segs[i];
      s.x0 = x0 + vx * s.f0; s.y0 = y0 + vy * s.f0; s.vx0 = vx * s.a; s.vy0 = vy * s.a;
    }
    n._segs = P.segs; n._seg = 0; n._fa = n.age; n._Tair = P.T;
    n.state = 'fly';
    n.life = n.age + P.T + this.diff.noteLife;                             // the fade clock starts at rest
    this._evalFlight(n, 0);
  };

  World.prototype._evalFlight = function (n, t) {
    var c = this.cfg, s = n._segs[n._seg], tau = t - s.t0, kh = Math.max(1e-4, c.noteHDrag), e = Math.exp(-kh * tau);
    n._bx = s.x0 + s.vx0 * (1 - e) / kh; n._by = s.y0 + s.vy0 * (1 - e) / kh;
    n.vx = s.vx0 * e; n.vy = s.vy0 * e;
    n.z = Math.max(0, fallZ(s.z0, s.vz0, c.noteG, c.noteDrag, tau)); n.vz = fallVz(s.vz0, c.noteG, c.noteDrag, tau);
  };

  /* Pendulum sway: rot'' = −ω²·rot − 2ζω·rot' (semi-implicit Euler). In the air a light, slow swing; on the roof
   * a quicker, strongly damped settle wobble. Energy capped so |rot| ≤ swayMax even after touchdown kicks. */
  World.prototype._sway = function (n, dt) {
    var c = this.cfg, gnd = n.state === 'ground', w = TAU * (gnd ? c.settleHz : c.swayHz), zeta = gnd ? c.settleDamp : c.swayDamp;
    n.rotV += (-w * w * n.rot - 2 * zeta * w * n.rotV) * dt;
    n.rot += n.rotV * dt;
    if (Math.abs(n.rot) > c.swayMax) { n.rot = n.rot < 0 ? -c.swayMax : c.swayMax; if (n.rot * n.rotV > 0) n.rotV = 0; }
  };
  World.prototype._kickSway = function (n) {
    var c = this.cfg, w = TAU * c.settleHz, M = c.swayMax;
    n.rotV += c.landKick * (n.rotV >= 0 ? 1 : -1);
    var room = M * M - n.rot * n.rot;                                       // energy cap: rot² + (rotV/ω)² ≤ M²
    if (room <= 0) n.rotV = 0;
    else if (n.rot * n.rot + (n.rotV / w) * (n.rotV / w) > M * M) n.rotV = (n.rotV < 0 ? -1 : 1) * w * Math.sqrt(room);
  };
  /* Ground point = flight base + a little sideways drift that follows the swing (a pendulum bob). */
  World.prototype._place = function (n) {
    n.x = n._bx - this.cfg.swayDrift * n.rot / this.cfg.swayMax;
    n.y = n._by;
  };

  /* Make a note at ground point (x0, y0), height z0, upward speed vz0, that comes to rest on (lx, ly). */
  World.prototype._newNote = function (src, x0, y0, z0, vz0, lx, ly) {
    var c = this.cfg, r = this.rng, kind = this._pickKind();
    var amp = src === 'maker' ? r.range(c.swayAmp[0], c.swayAmp[1]) : r.range(c.popSway[0], c.popSway[1]);
    var ph = r.range(0, TAU), w = TAU * c.swayHz;
    var n = {
      id: ++this._nid, kind: kind, x: x0, y: y0, z: z0, vx: 0, vy: 0, vz: vz0,
      prevX: x0, prevY: y0, prevZ: z0, state: 'fly', age: 0, life: 0, src: src,
      rot: amp * Math.sin(ph), prevRot: 0, rotV: amp * w * Math.cos(ph), bounces: 0, landX: lx, landY: ly, claim: null,
      _bx: x0, _by: y0, _gt: 0
    };
    this._launch(n, z0, vz0, lx, ly);
    this._place(n);
    n.prevRot = n.rot; n.prevX = n.x; n.prevY = n.y; n.prevZ = n.z;
    return n;
  };

  World.prototype._spawnPops = function (dt) {
    this._popTimer -= dt;
    if (this._popTimer > 0) return;
    this._popTimer = this.cfg.popDelay;
    var pops = 0;
    for (var i = 0; i < this.notes.length; i++) if (this.notes[i].src === 'pop') pops++;
    if (pops >= this.diff.notesOnField || this._room() <= 0) return;
    var s = this._findSpot();
    if (!s) return;
    var c = this.cfg, h = this.rng.range(c.popH[0], c.popH[1]);
    var n = this._newNote('pop', s.x, s.y, 0, vzFor(h, c.noteG), s.x, s.y);
    this.notes.push(n);
    this._emit('pop', { id: n.id, kind: n.kind, x: n.landX, y: n.landY });
  };

  /* Plan a maker note: resting spot 120–300 px from MAKER, inside ARENA, off obstacles, away from notes;
   * the first touchdown (a little short of it, the bounce slides the rest) must be off obstacles too. */
  World.prototype._planMakerNote = function () {
    var c = this.cfg, r = this.rng;
    for (var tries = 0; tries < 40; tries++) {
      var ang = r.range(0, TAU), dist = r.range(c.landMin, c.landMax), vz = r.range(c.blowVz[0], c.blowVz[1]);
      var lx = MAKER.x + Math.cos(ang) * dist, ly = MAKER.y + Math.sin(ang) * dist;
      if (!this._inPlayRect(lx, ly, c.noteEdge)) continue;
      if (!this._clearOfObstacles(lx, ly, c.noteObsPad)) continue;
      if (!this._farFromNotes(lx, ly, c.noteSpacing * 0.8)) continue;
      var P = this._vertPlan(c.spoutZ, vz), f1 = P.segs.length > 1 ? P.segs[1].f0 / P.F : 1;
      var fx = MAKER.x + (lx - MAKER.x) * f1, fy = MAKER.y + (ly - MAKER.y) * f1;
      if (!this._clearOfObstacles(fx, fy, c.noteObsPad * 0.5)) continue;
      return { x: lx, y: ly, vz: vz };
    }
    return null;
  };

  World.prototype._blow = function () {
    var c = this.cfg, n = Math.min(this._blowN, this._room()), made = 0;
    for (var i = 0; i < n; i++) {
      var p = this._planMakerNote();
      if (!p) continue;
      this.notes.push(this._newNote('maker', MAKER.x, MAKER.y, c.spoutZ, p.vz, p.x, p.y));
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

  World.prototype._updateNotes = function (dt) {
    var c = this.cfg;
    for (var i = this.notes.length - 1; i >= 0; i--) {
      var n = this.notes[i], landed = false;
      n.age += dt;
      this._sway(n, dt);
      if (n.state === 'fly') {
        var t = n.age - n._fa;
        // touchdowns crossed this step: the first is `land`, the soft bounce's touchdown is `bounce`
        while (n.state === 'fly' && t >= n._segs[n._seg].t0 + n._segs[n._seg].T) {
          var j = n._seg, s = n._segs[j];
          this._evalFlight(n, s.t0 + s.T);
          if (j + 1 < n._segs.length) { n._seg++; n.bounces = n._seg; }
          else { n.state = 'ground'; n._bx = n.landX; n._by = n.landY; n.z = 0; n.vx = n.vy = n.vz = 0; n._gt = t - n._Tair; landed = true; }
          this._kickSway(n);
          this._place(n);
          this._emit(j === 0 ? 'land' : 'bounce', { id: n.id, x: n.x, y: n.y });
        }
        if (n.state === 'fly') this._evalFlight(n, t);
      }
      if (n.state === 'ground') {
        if (!landed) n._gt += dt;
        // hover-bob just above the roof, eased in from the touchdown (no jump)
        n.z = (c.hoverZ + c.hoverBob * Math.sin(TAU * c.hoverHz * n.age)) * smooth(n._gt / c.hoverRise);
        n.vz = 0;
      }
      this._place(n);
      if (n.state === 'ground' && n.age >= n.life) {
        this.notes.splice(i, 1);
        if (this.hoot.target === n.id) this.hoot.target = null;
        this._emit('fade', { id: n.id, x: n.x, y: n.y });
      }
    }
  };

  /* During 'clear' the leftover notes float to Juni (a little flourish, no points). They are state 'fly' and
   * landX/landY track them. */
  World.prototype._clearNotesFly = function (dt) {
    var T = this.juni, c = this.cfg;
    for (var i = this.notes.length - 1; i >= 0; i--) {
      var n = this.notes[i], dx = T.x - n._bx, dy = T.y - n._by, d = hyp(dx, dy);
      n.state = 'fly'; n.claim = null; n.bounces = 1; n.age += dt;
      this._sway(n, dt);
      var s = Math.min(d, c.clearFly * Math.min(1, 0.3 + this.phaseT * 1.5) * dt);
      if (d > 1e-6) { n._bx += dx / d * s; n._by += dy / d * s; n.vx = dx / d * c.clearFly; n.vy = dy / d * c.clearFly; }
      n.z += (T.z + 16 - n.z) * Math.min(1, 8 * dt); n.vz = 0;
      this._place(n);
      n.landX = n.x; n.landY = n.y;
      if (d < 12) this.notes.splice(i, 1);
    }
    this.hoot.target = null;
    if (this.cocoa) this.cocoa = null;
  };

  /* A note is caught, by Juni (helper = false) or by Hoot (helper = true): both score the same. */
  World.prototype._catch = function (idx, helper) {
    var n = this.notes[idx], c = this.cfg, T = this.juni, H = this.hoot;
    this.notes.splice(idx, 1);
    this.combo = this.comboT > 0 ? this.combo + 1 : 1;
    this.comboT = this.comboWindow;
    var value = c.noteBase + c.noteStep * Math.min(c.noteMaxCombo, this.combo);
    var air = n.z >= c.airZ;
    this.score += value;
    this.got++;
    this.stats.notes++;
    if (n.src === 'maker') this.stats.makerNotes++;
    if (air) this.stats.airCatches++;
    if (this.combo > this.stats.bestCombo) this.stats.bestCombo = this.combo;
    if (helper) {
      this.stats.hootNotes++; H.catches++;
      H.frame = 'catch'; H.frameT = 0; H.target = null; H._tT = 0; H._pickT = 0.3;   // climbs a moment first
    } else {
      if (H.target === n.id) { H.target = null; H._tT = 0; }                       // Juni was quicker
      if (T.state !== 'hurt') this._setJuniState('happy');
      if (T._hz < 1) T._hv = Math.sqrt(2 * c.hopG * c.hopZ);                       // a happy little hop
    }
    this._emit('note', { id: n.id, kind: n.kind, x: n.x, y: n.y, score: value, total: this.score, combo: this.combo,
      idx: this.got - 1, air: air, helper: !!helper });
    var cleared = this.got >= this.goal;
    if (this.combo >= c.hootCombo && this.combo % c.hootCombo === 0) this._hootCall(cleared);
    if (cleared) this._clearLevel();
  };

  World.prototype._endCombo = function () {
    if (this.combo > 0) this._emit('comboEnd', { n: this.combo });
    this.combo = 0; this.comboT = 0;
  };

  World.prototype._pickups = function () {
    var T = this.juni, c = this.cfg, i;
    for (i = this.notes.length - 1; i >= 0 && this.phase === 'playing'; i--) {
      var n = this.notes[i];
      if (n.z < c.catchZ && hyp(n.x - T.x, n.y - T.y) < c.pickR) this._catch(i, false);
    }
    var m = this.cocoa;
    if (m && this.phase === 'playing' && m.z < c.catchZ && hyp(m.x - T.x, m.y - T.y) < c.pickR) {
      this.cocoa = null;
      this.hearts = Math.min(this.maxHearts, this.hearts + 1);
      this.stats.cocoas++;
      this._emit('cocoa', { x: m.x, y: m.y, hearts: this.hearts });
    }
  };

  World.prototype._clearLevel = function () {
    var c = this.cfg, perfect = !this._lostHeart, bonus = c.clearBonus + (perfect ? c.perfectBonus : 0);
    this.score += bonus;
    this.stats.levelsCleared++;
    if (perfect) this.stats.perfectLevels++;
    this.phase = 'clear'; this.phaseT = 0;
    this.comboT = 0;
    this._setJuniState('happy');
    this.maker.rumbleT = 0;
    for (var i = 0; i < this.soots.length; i++) { var k = this.soots[i]; k.state = 'dizzy'; k.stateT = -99; }   // doze
    this._emit('levelClear', { level: this.level, bonus: bonus, perfect: perfect });
  };

  /* ---------------- Hoot the owl (the twist) ----------------
   * off → enter (flies in from the top) → help (fetches far notes, `left` counts down) → leave → off (+cooldown).
   * Motion: velocity steering on the ground plane (desired velocity towards the goal, at most hootAccel of change
   * per second, speed ≤ hootSpeed, an arrive profile so she slows into a swoop and cannot orbit), height is a
   * critically damped spring towards a target height that dips smoothly near her note. */
  World.prototype._hootCall = function (deferred) {
    var H = this.hoot;
    if (H.state !== 'off' || H.cooldown > 0) return;
    if (deferred) this._hootPending = true; else this._hootEnter();
  };

  World.prototype._hootEnter = function () {
    var H = this.hoot, c = this.cfg, r = this.hrng, T = this.juni;
    var side = T.x < MAKER.x ? 1 : -1;                                   // come in on the side away from Juni
    var x = side > 0 ? r.range(560, 900) : r.range(60, 400), z = c.hootEnterZ, y = z - c.hootOff;
    H.state = 'enter'; H.x = H.prevX = x; H.y = H.prevY = y; H.z = H.prevZ = z; H.vz = 0;
    var tx = MAKER.x + side * r.range(60, 160), ty = MAKER_COLLIDER.y - 40, d = hyp(tx - x, ty - y) || 1;
    H.vx = (tx - x) / d * 200; H.vy = (ty - y) / d * 200;
    H.face = H.vx >= 0 ? 1 : -1; H.bank = 0;
    H.left = H.dur = this._hootTime();
    H.target = null; H._tT = 0; H._pickT = 0; H._st = 0; H.catches = 0;
    H._cdir = side > 0 ? -1 : 1;
    H.frame = 'fly1'; H.frameT = 0; H._hz = c.hootFlapHz[1];
    this.stats.hoots++;
    this._emit('hootIn', { x: x, y: y, dur: H.dur });
  };

  World.prototype._hootRelease = function (skipFor) {
    var H = this.hoot;
    if (H.target === null) return;
    var n = this._noteById(H.target);
    if (n) { n.claim = null; if (skipFor) this._skip[n.id] = this.t + skipFor; }
    H.target = null; H._tT = 0;
  };

  World.prototype._hootLeave = function (reason) {
    var H = this.hoot;
    this._hootRelease(0);
    H.state = 'leave';
    var dir = H.vx > 20 ? 1 : H.vx < -20 ? -1 : (H.x < MAKER.x ? -1 : 1);
    H._ex = clamp(H.x + dir * 180, -200, 1160); H._ey = -300;           // up and off the top edge
    this._emit('hootOut', { reason: reason });
  };

  World.prototype._noteById = function (id) {
    for (var i = 0; i < this.notes.length; i++) if (this.notes[i].id === id) return this.notes[i];
    return null;
  };

  World.prototype._notePoint = function (n) {
    return n.state === 'fly' ? { x: n.landX, y: n.landY } : { x: n.x, y: n.y };
  };

  /* Pick the note to fetch: farther than hootFar from Juni, reachable before it fades; prefer close to Hoot,
   * resting (not still flying) and soon to fade. */
  World.prototype._hootPick = function () {
    var H = this.hoot, c = this.cfg, T = this.juni, best = null, bc = Infinity;
    for (var i = 0; i < this.notes.length; i++) {
      var n = this.notes[i];
      if (n.claim && n.id !== H.target) continue;
      if (this._skip[n.id] && this._skip[n.id] > this.t) continue;
      var p = this._notePoint(n);
      if (hyp(p.x - T.x, p.y - T.y) < c.hootFar) continue;
      var dh = hyp(p.x - H.x, p.y - H.y), left = n.life - n.age;
      if (left < dh / c.hootSpeed + 0.5) continue;                       // it would fade before she gets there
      var cost = dh + (n.state === 'fly' ? 60 : 0) - Math.max(0, 8 - left) * 30;
      if (cost < bc) { bc = cost; best = n; }
    }
    if (best) { best.claim = 'hoot'; H.target = best.id; H._tT = 0; }
  };

  World.prototype._updateHoot = function (dt) {
    var H = this.hoot, c = this.cfg, T = this.juni;
    if (H.state === 'off') { if (H.cooldown > 0) H.cooldown = Math.max(0, H.cooldown - dt); return; }
    H.frameT += dt;
    if (H.state === 'enter') {
      H._st += dt;
      if (H._st >= c.hootEnterMax || (H._st > 0.5 && H.y - H.z > ARENA.y)) H.state = 'help';
    }
    if (H.state === 'help' && this.phase !== 'over') {
      H.left -= dt;
      if (H.left <= 0) { H.left = 0; this._hootLeave('time'); }
    }
    // ---- where to go
    var tx, ty, vmax, arrive = false, zT = c.hootCruiseZ, n = null;
    if (H.state === 'leave') { tx = H._ex; ty = H._ey; vmax = c.hootLeaveSpeed; zT = c.hootLeaveZ; }
    else {
      if (H.state === 'help' && this.phase === 'playing') {
        if (H.target !== null) {
          n = this._noteById(H.target);
          if (!n) { H.target = null; H._tT = 0; }
          else {
            H._tT += dt;
            var q = this._notePoint(n);
            if (hyp(q.x - T.x, q.y - T.y) < c.hootJuniNear) { this._hootRelease(1.5); n = null; }   // Juni's now
            else if (H._tT > c.hootGiveUp) { this._hootRelease(3); n = null; }                     // never orbit
          }
        }
        if (H.target === null) {
          H._pickT -= dt;
          if (H._pickT <= 0) { H._pickT = c.hootPickEvery; this._hootPick(); n = H.target !== null ? this._noteById(H.target) : null; }
        }
      }
      if (n) {
        var p = this._notePoint(n);
        tx = p.x; ty = p.y; vmax = c.hootSpeed; arrive = true;
        var dn = hyp(tx - H.x, ty - H.y);
        zT = c.hootCruiseZ - (c.hootCruiseZ - c.hootSwoopZ) * smooth(1 - dn / c.hootSwoopR);   // the swoop
        zT = Math.min(zT, Math.max(c.hootSwoopZ, H.y - 130));       // QA: stay low near the top so she is drawn below the HUD
        if (H._zsId !== n.id) { H._zsId = n.id; H._zs = c.hootCruiseZ; }                          // a swoop only goes down:
        zT = H._zs = Math.min(H._zs, zT);                                                          // no bobbing if she overshoots a little
      } else {
        // nothing to fetch: lazy circles above Grammo (aim a little ahead on the ellipse)
        var cx = MAKER.x, cy = MAKER_COLLIDER.y - 10, Rx = c.hootCircleR[0], Ry = c.hootCircleR[1];
        var a = Math.atan2((H.y - cy) / Ry, (H.x - cx) / Rx) + H._cdir * 0.6;
        tx = cx + Math.cos(a) * Rx; ty = cy + Math.sin(a) * Ry; vmax = H.state === 'enter' ? c.hootSpeed : c.hootGlide;   // QA: enter fast, don't loiter under the HUD
        zT = Math.min(zT, Math.max(c.hootSwoopZ, H.y - 130));
      }
    }
    // ---- steer: capped acceleration towards the desired velocity
    var dx = tx - H.x, dy = ty - H.y, d = hyp(dx, dy), vx0 = H.vx, vy0 = H.vy;
    var spd = vmax;
    if (arrive) spd = Math.min(vmax, Math.sqrt(2 * c.hootAccel * c.hootArrive * d));
    var wx = d > 1e-6 ? dx / d * spd : 0, wy = d > 1e-6 ? dy / d * spd : 0;
    approach(H, wx, wy, c.hootAccel, dt);
    var ax = (H.vx - vx0) / dt, ay = (H.vy - vy0) / dt;
    H.x += H.vx * dt; H.y += H.vy * dt;
    // ---- height: critically damped spring (no overshoot, no jitter at the swoop bottom)
    var w = c.hootZW;
    H.vz += (w * w * (zT - H.z) - 2 * w * H.vz) * dt;
    H.vz = clamp(H.vz, -c.hootClimbMax, c.hootClimbMax);
    H.z += H.vz * dt;
    if (H.z < 8) { H.z = 8; if (H.vz < 0) H.vz = 0; }
    // ---- facing, banking, wing beats
    var ft = H.vx > 30 ? 1 : H.vx < -30 ? -1 : (H.face < 0 ? -1 : 1);
    H.face = clamp(H.face + (ft - H.face) * Math.min(1, c.hootFaceEase * dt), -1, 1);
    var v = hyp(H.vx, H.vy), lat = v > 1 ? (H.vx * ay - H.vy * ax) / v : 0;
    H.bank += (clamp(lat / c.hootAccel, -1, 1) - H.bank) * Math.min(1, c.hootBankEase * dt);
    var hard = H.vz > 15 || hyp(ax, ay) > 0.45 * c.hootAccel || H.state === 'enter' || H.state === 'leave';
    H._hz += ((hard ? c.hootFlapHz[1] : c.hootFlapHz[0]) - H._hz) * Math.min(1, c.hootFlapEase * dt);
    H.flap += H._hz * dt;
    if (H.frame === 'catch') { if (H.frameT >= c.hootCatchTime) { H.frame = (H.flap % 1) < 0.5 ? 'fly1' : 'fly2'; H.frameT = 0; } }
    else { var nf = (H.flap % 1) < 0.5 ? 'fly1' : 'fly2'; if (nf !== H.frame) { H.frame = nf; H.frameT = 0; } }
    // ---- gone?
    if (H.state === 'leave' && (H.y - H.z < -c.hootOff || H.x < -100 || H.x > 1060)) {
      H.state = 'off'; H.cooldown = c.hootCooldown; H.vx = H.vy = H.vz = 0; H.target = null;
      return;
    }
    // ---- catch her note
    if (n && H.state === 'help' && this.phase === 'playing' && n.z < c.hootCatchZ && H.z - n.z < c.hootCatchDZ && hyp(n.x - H.x, n.y - H.y) < c.hootCatchR) {
      this._catch(this.notes.indexOf(n), true);
    }
  };

  /* ---------------- cocoa ---------------- */
  World.prototype._updateCocoa = function (dt) {
    var c = this.cfg, m = this.cocoa;
    if (m) {
      m.age += dt;
      if (m.vz !== 0 || m.z > 0) {
        m.z += m.vz * dt - 0.5 * c.g * dt * dt; m.vz -= c.g * dt;
        if (m.z <= 0) { m.z = 0; m.vz = 0; }
      }
      if (m.age >= m.life) this.cocoa = null;
      return;
    }
    this._cocoaT -= dt;
    if (this._cocoaT > 0) return;
    this._cocoaT = this.rng.range(this.diff.cocoaEvery[0], this.diff.cocoaEvery[1]);
    if (this.hearts >= this.maxHearts) return;
    var s = this._findSpot();
    if (!s) return;
    this.cocoa = { x: s.x, y: s.y, z: 0, vz: 200, prevX: s.x, prevY: s.y, prevZ: 0, age: 0, life: c.cocoaLife };
    this._emit('cocoaPop', { x: s.x, y: s.y });
  };

  /* ---------------- soot puffs ---------------- */
  World.prototype._spawnSoots = function (dt) {
    if (this._sootsLeft <= 0) return;
    this._sootTimer -= dt;
    if (this._sootTimer > 0) return;
    this._sootTimer = this.cfg.sootGap;
    this._spawnSoot();
  };

  /* Enter from an ARENA edge, far from Juni. Returns the soot (tests use it). */
  World.prototype._spawnSoot = function () {
    var c = this.cfg, r = this.crng, T = this.juni, best = null, bestD = -1, R = c.sootR;
    for (var i = 0; i < 12; i++) {
      var edge = r.int(0, 3), x, y, nx = 0, ny = 0;
      if (edge === 0) { x = ARENA.x + R; y = r.range(ARENA.y + 60, ARENA.y + ARENA.h - 40); nx = 1; }
      else if (edge === 1) { x = ARENA.x + ARENA.w - R; y = r.range(ARENA.y + 60, ARENA.y + ARENA.h - 40); nx = -1; }
      else if (edge === 2) { y = ARENA.y + R; x = r.range(ARENA.x + 60, ARENA.x + ARENA.w - 60); ny = 1; }
      else { y = ARENA.y + ARENA.h - R; x = r.range(ARENA.x + 60, ARENA.x + ARENA.w - 60); ny = -1; }
      if (!this._clearOfObstacles(x + nx * 60, y + ny * 60, R + 10) || !this._clearOfObstacles(x, y, R + 10)) continue;
      var d = hyp(x - T.x, y - T.y);
      if (d > bestD) { bestD = d; best = { x: x, y: y, nx: nx, ny: ny }; }
      if (d >= c.sootSpawnMin && i >= 3) break;
    }
    if (!best) best = { x: ARENA.x + R, y: ARENA.y + 100, nx: 1, ny: 0 };
    var k = {
      id: ++this._cid, x: best.x, y: best.y, z: 0, prevX: best.x, prevY: best.y, prevZ: 0, vx: 0, vy: 0, vz: 0,
      state: 'enter', stateT: 0, walk: 0, squash: 0, r: R, roll: 0, prevRoll: 0,
      _nx: best.nx, _ny: best.ny, _ph: r.range(0, TAU), _modeT: 0, _wx: 0, _wy: 0, _side: 0, _sv: 0, _spd: 0,
      _rdir: best.nx < 0 ? -1 : 1, _hd: null, _hopCool: 0, _half: 0
    };
    this.soots.push(k);
    this._sootsLeft--;
    this._emit('sootIn', { id: k.id });
    return k;
  };

  World.prototype._newMode = function (k) {
    var c = this.cfg, r = this.crng;
    if (r.chance(this.diff.chaseFrac)) { k.state = 'chase'; k._modeT = r.range(c.chaseTime[0], c.chaseTime[1]); }
    else { k.state = 'wander'; k._modeT = r.range(c.wanderTime[0], c.wanderTime[1]); this._wanderTarget(k); }
    k.stateT = 0;
  };

  /* Pick a wander destination off obstacles; `away` (px) = keep it at least that far from Juni. */
  World.prototype._wanderTarget = function (k, away) {
    var r = this.crng, T = this.juni;
    for (var i = 0; i < 30; i++) {
      var x = r.range(ARENA.x + 40, ARENA.x + ARENA.w - 40), y = r.range(ARENA.y + 40, ARENA.y + ARENA.h - 30);
      if (away && i < 24 && hyp(x - T.x, y - T.y) < away) continue;
      if (this._clearOfObstacles(x, y, k.r + 12)) { k._wx = x; k._wy = y; return; }
    }
    k._wx = this.juni.x; k._wy = this.juni.y;
  };

  /* A little hop (only from the ground, with a cooldown unless forced). */
  World.prototype._sootHop = function (k, force, mult) {
    var c = this.cfg;
    if (k.z > 0 || k.vz > 0 || (!force && k._hopCool > 0)) return false;
    k.vz = this.crng.range(c.sootHopV[0], c.sootHopV[1]) * (mult || 1);
    k._hopCool = c.sootHopCool;
    this._emit('sootHop', { id: k.id, x: k.x, y: k.y });
    return true;
  };

  /* Squash & stretch: a damped spring s'' = ω²(s_rest − s) − 2ζω s', with s_rest from the speed change
   * (speeding up stretches tall, braking squashes wide) and kicks from landings / every half turn. */
  World.prototype._squash = function (k, dt, kick) {
    var c = this.cfg, w = TAU * c.squashHz;
    var spd = hyp(k.vx, k.vy), dv = (spd - k._spd) / dt;
    k._spd = spd;
    var rest = clamp(dv / c.sootAccel, -1, 1) * c.squashGain;
    k._sv -= kick;
    k._sv += (w * w * (rest - k.squash) - 2 * c.squashDamp * w * k._sv) * dt;   // semi-implicit Euler
    k.squash += k._sv * dt;
    if (k.squash > 1) { k.squash = 1; if (k._sv > 0) k._sv = 0; }
    if (k.squash < -1) { k.squash = -1; if (k._sv < 0) k._sv = 0; }
  };

  World.prototype._updateSoots = function (dt) {
    var c = this.cfg, T = this.juni, sp = this.sootSpeed, i, j;
    for (i = 0; i < this.soots.length; i++) {
      var k = this.soots[i], wx = 0, wy = 0, acc = c.sootAccel, dir, kick = 0;
      k.stateT += dt;
      if (k._hopCool > 0) k._hopCool -= dt;
      switch (k.state) {
        case 'enter':
          wx = k._nx * sp; wy = k._ny * sp;
          if (k.stateT >= c.sootEnterTime) {
            k.state = 'wander'; k._modeT = this.crng.range(1, 2); k.stateT = 0; this._wanderTarget(k);
            this._sootHop(k, true);                          // plops into the field
          }
          break;
        case 'dizzy':
          k.vx *= Math.exp(-c.sootFriction * dt); k.vy *= Math.exp(-c.sootFriction * dt);
          acc = 0;
          if (this.phase === 'playing' && k.stateT >= c.dizzyTime) {
            // a satisfied grumpy soot: always one wander spell after a bump before it may chase again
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
          dir = steerAround(k, tx, ty, k.r, c.steerPadSoot, this.obstacles);
          // a little sideways weave perpendicular to the heading
          var wob = c.wobble * Math.sin(TAU * c.wobbleHz * k.stateT + k._ph);
          var px = -dir.y, py = dir.x, ex = dir.x + px * wob, ey = dir.y + py * wob, el = hyp(ex, ey) || 1;
          wx = ex / el * s; wy = ey / el * s;
          break;
      }
      // separation from the other soots (soft, in the wanted velocity)
      if (k.state !== 'dizzy') {
        for (j = 0; j < this.soots.length; j++) {
          if (j === i) continue;
          var o = this.soots[j], dx = k.x - o.x, dy = k.y - o.y, d = hyp(dx, dy);
          if (d < c.sootSepDist && d > 1e-6) { var f = (1 - d / c.sootSepDist) * sp * 1.2; wx += dx / d * f; wy += dy / d * f; }
        }
      }
      if (acc > 0 && k.z <= 0) approach(k, wx, wy, acc, dt);   // no grip in the air
      this._capSoot(k);
      // sharp turn → hop (the smoothed heading cannot follow)
      var vm = hyp(k.vx, k.vy);
      if (k.state !== 'dizzy' && vm > c.turnMinFrac * sp) {
        var hd = Math.atan2(k.vy, k.vx);
        if (k._hd === null) k._hd = hd;
        var dh = wrapAngle(hd - k._hd);
        if (Math.abs(dh) > c.turnHop) { this._sootHop(k); k._hd = hd; }
        else k._hd += dh * Math.min(1, c.turnEase * dt);
      }
      var ox = k.x, oy = k.y;
      k.x += k.vx * dt; k.y += k.vy * dt;
      if (collide(k, k.r, this.obstacles, c.sootBounce, c.sootBumpV) > c.sootBumpV) this._sootHop(k, false, c.sootBumpHop);
      clampArena(k, k.r);
      // vertical: a gravity hop; landing kicks the squash spring
      if (k.z > 0 || k.vz > 0) {
        k.vz -= c.sootG * dt; k.z += k.vz * dt;
        if (k.z <= 0) {
          kick += c.squashLand * Math.min(1.5, -k.vz / ((c.sootHopV[0] + c.sootHopV[1]) / 2));
          k.z = 0; k.vz = 0;
        }
      }
      // rolling: rotation = signed ground distance / radius (+ = rolling right; mostly-vertical moves keep the last sign)
      var mx = k.x - ox, my = k.y - oy, dist = hyp(mx, my);
      if (Math.abs(mx) > 0.2 * dist && dist > 1e-9) k._rdir = mx > 0 ? 1 : -1;
      k.roll += k._rdir * dist / k.r;
      k.walk += dist / (Math.PI * k.r);
      k._half += dist;
      if (k._half >= Math.PI * k.r) { k._half -= Math.PI * k.r; if (k.state !== 'dizzy') kick += c.squashRoll; }
      this._squash(k, dt, kick);
    }
    this._separateSoots(2, true);
  };

  /* Hard separation (no overlapping soots): a few relaxation passes, each re-collided with the props.
   * With `bump`, two soots running into each other bounce apart (restitution) and hop. */
  World.prototype._separateSoots = function (passes, bump) {
    var c = this.cfg;
    for (var pass = 0; pass < passes; pass++) {
      for (var i = 0; i < this.soots.length; i++) for (var j = i + 1; j < this.soots.length; j++) {
        var a = this.soots[i], b = this.soots[j], ddx = b.x - a.x, ddy = b.y - a.y, dd = hyp(ddx, ddy), mn = a.r + b.r;
        if (dd < mn) {
          var ux = dd > 1e-6 ? ddx / dd : 1, uy = dd > 1e-6 ? ddy / dd : 0, push = (mn - dd) / 2;
          a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push;
          var rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;          // < 0: closing
          if (rel < 0) {
            var e = bump && -rel > c.sootBumpV ? c.sootBounce : 0, imp = -(1 + e) * rel / 2;
            a.vx -= imp * ux; a.vy -= imp * uy; b.vx += imp * ux; b.vy += imp * uy;
            this._capSoot(a); this._capSoot(b);
            if (e > 0) { this._sootHop(a, false, c.sootBumpHop); this._sootHop(b, false, c.sootBumpHop); }
          }
          collide(a, a.r, this.obstacles); collide(b, b.r, this.obstacles); clampArena(a, a.r); clampArena(b, b.r);
        }
      }
    }
  };

  World.prototype._capSoot = function (k) {
    var cap = k.state === 'dizzy' ? this.cfg.sootKnock : this.sootSpeed, v = hyp(k.vx, k.vy);
    if (v > cap) { k.vx *= cap / v; k.vy *= cap / v; }
  };

  World.prototype._pinches = function () {
    var c = this.cfg, T = this.juni, nudged = false;
    for (var i = 0; i < this.soots.length; i++) {
      var k = this.soots[i], dx = T.x - k.x, dy = T.y - k.y, d = hyp(dx, dy), touch = T.r + k.r;
      var hitAt = touch - c.hitForgive;
      if (d >= touch) continue;
      var harmful = k.state === 'chase' || (k.state === 'wander' && this.diff.wanderPinch !== false);
      if (harmful && this.invulnT <= 0 && d < hitAt) {
        var ux = d > 1e-6 ? dx / d : 0, uy = d > 1e-6 ? dy / d : 1;
        var mx = (T.x + k.x) / 2, my = (T.y + k.y) / 2;
        k.state = 'dizzy'; k.stateT = 0;
        k._sv -= c.squashBump;
        this.hearts--;
        this._lostHeart = true;
        this.stats.pinches++;
        this.invulnT = c.invulnTime;
        this._setJuniState('hurt');
        T.vx = ux * c.knockBack; T.vy = uy * c.knockBack;
        k.vx = -ux * c.sootKnock; k.vy = -uy * c.sootKnock;
        this._sootHop(k, true, c.sootBumpHop);             // boing: it bounces off Juni
        this._endCombo();
        this._emit('pinch', { x: mx, y: my, hearts: this.hearts });
        if (this.hearts <= 0) { this._gameOver(); return; }
      } else if (d > 1e-6 && (!harmful || this.invulnT > 0)) {
        // no bump possible (safe blink / dizzy / entering / harmless wander): nudge the soot out, no overlap
        var p = touch - d;
        k.x -= dx / d * p; k.y -= dy / d * p;
        collide(k, k.r, this.obstacles); clampArena(k, k.r);
        nudged = true;
      }
    }
    if (nudged) this._separateSoots(1);                    // a nudge must not push one soot into another
  };

  World.prototype._gameOver = function () {
    this.phase = 'over'; this.phaseT = 0;
    this.hearts = 0;
    this.comboT = 0;
    this.target = null;
    this._setJuniState('sleep');
    // Hoot says goodbye: she flies off (no pop-out); after reset() she is 'off'
    this._hootPending = false;
    if (this.hoot.state === 'enter' || this.hoot.state === 'help') this._hootLeave('over');
    // the soots doze off too, a little away from the napping fox (never on top of her)
    for (var i = 0; i < this.soots.length; i++) {
      var k = this.soots[i], dx = k.x - this.juni.x, dy = k.y - this.juni.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
      if (d < 80) { var nx = this.juni.x + dx / d * 80, ny = this.juni.y + dy / d * 80; k.x = nx; k.y = Math.max(ARENA.y, Math.min(ARENA.y + ARENA.h, ny)); }
      k.vx = 0; k.vy = 0; k.z = 0; k.vz = 0; k.state = 'dizzy'; k.stateT = 0;
    }
    this._separateSoots(4);
    for (var m = 0; m < this.soots.length; m++) { var q = this.soots[m]; q.prevX = q.x; q.prevY = q.y; q.prevZ = q.z; }
    this._emit('gameOver', { score: this.score });
  };

  /* ---------------- state snapshot ---------------- */
  World.prototype.getState = function () {
    var self = this;
    var s = {
      t: self.t, level: self.level, zone: self.zone, loop: self.loop, phase: self.phase, phaseT: self.phaseT,
      score: self.score, hearts: self.hearts, maxHearts: self.maxHearts, got: self.got, goal: self.goal,
      combo: self.combo, comboT: self.comboT, comboWindow: self.comboWindow, invulnT: self.invulnT,
      difficulty: self.difficulty, sootSpeed: self.sootSpeed,
      juni: self.juni, soots: self.soots, notes: self.notes, cocoa: self.cocoa, hoot: self.hoot, hootCombo: self.cfg.hootCombo,
      maker: self.maker, stats: self.stats, obstacles: self.obstacles, target: self.target, axis: self.axis
    };
    return JSON.parse(JSON.stringify(s, function (k, v) { return k.charAt(0) === '_' ? undefined : v; }));
  };

  /* ---------------- exports ---------------- */
  FRN.CONFIG = CONFIG;
  FRN.DIFFICULTY = DIFFICULTY;
  FRN.LEVELS = LEVELS;
  FRN.ARENA = ARENA;
  FRN.MAKER = MAKER;
  FRN.MAKER_COLLIDER = MAKER_COLLIDER;
  FRN.SPOUT = SPOUT;
  FRN.SPAWN = SPAWN;
  FRN.PROP_COLLIDERS = PROP_COLLIDERS;
  FRN.ZONES = ZONES;
  FRN.SEASONS = ZONES;                    // old name kept for code that still reads it
  FRN.buildObstacles = buildObstacles;
  FRN.steerAround = steerAround;
  FRN.ballistic = { z: fallZ, vz: fallVz, time: fallTime, rise: riseH, vzFor: vzFor };
  FRN.World = World;
})(window.FRN = window.FRN || {});
