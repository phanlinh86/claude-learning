/* Dango's Lucky Oasis — POM.CONFIG, POM.DIFFICULTY, POM.LEVELS, POM.ARENA/MAKER/SPOUT/SPAWN, POM.World
 * Headless, deterministic simulation (no DOM). Contract: docs/DESIGN.md §5. Tuning notes: docs/MECHANICS.md.
 *
 *   const w = new POM.World({ seed, difficulty: 'easy'|'normal'|'hard', level: 0, config: {} });
 *   w.setTarget(x, y) / w.clearTarget() / w.setAxis(ax, ay)
 *   w.update(dt); w.drainEvents(); w.getState(); w.gotoLevel(i); w.alpha
 *
 * ============================== CONVENTIONS ==============================
 *  Units: logical px on the 960×540 stage, seconds, radians. y grows DOWN.
 *  Every entity's (x, y) is its GROUND point (shadow centre). Airborne things have z (px above the ground,
 *  up = +z); the renderer draws them at y − z with a shadow at y. Dango always flies (z ≈ hoverZ).
 *  update(dt) runs fixed sub-steps of CONFIG.step (1/120 s) with an accumulator; `alpha` = leftover / step
 *  for render interpolation: drawX = prevX + (x − prevX) · alpha (same for y, z, spin, roll).
 *  All collisions are circles on the ground plane. Results depend only on the seed and on the sub-step at
 *  which input arrives, so the same seed + the same input stream = the same game.
 * ========================================================================
 */
(function (POM) {
  'use strict';

  var TAU = Math.PI * 2;

  /* ---------------- stage geometry (DESIGN §2) ---------------- */
  var ARENA = { x: 40, y: 92, w: 880, h: 420 };          // where ground points may be
  var MAKER = { x: 480, y: 330 };                        // Burble's base centre (sprite anchor)
  var MAKER_COLLIDER = { x: 480, y: 305, r: 78 };        // solid circle
  var SPOUT = { x: 480, y: 196 };                        // screen point at the top of the water jet
  var SPAWN = { x: 480, y: 470 };                        // Dango's start, below the fountain

  /* Prop colliders relative to the prop's ground point. */
  var PROP_COLLIDERS = {
    jar: { dy: -8, r: 18 },
    cube: { dy: -16, r: 28 },
    bun: { dy: -18, r: 28 }
  };

  var ZONES = ['palms', 'bazaar', 'dunes', 'stars'];

  /* ---------------- tunables ---------------- */
  var CONFIG = {
    // --- timing
    step: 1 / 120,          // s; fixed simulation sub-step (smooth, deterministic, cheap)
    maxDt: 0.25,            // s; largest dt accepted per update() (tab-out guard; speed ×8 at 30 fps still fits)
    introTime: 1.2,         // s; chapter banner. Dango may fly, nothing else moves or spawns
    clearTime: 2.6,         // s; celebration: leftover coins fly to Dango, tumbles doze, then the page turns

    // --- Dango (the panda on a flying carpet): flight
    dangoR: 18,             // px; collider radius of her ground point (≈ half the 36 px body at 72 px drawn)
    accel: 1800,            // px/s²; towards the wanted velocity: 0 → 230 px/s in ≈ 0.13 s
    brake: 1100,            // px/s²; with no input: 230 → 0 in ≈ 0.21 s, ≈ 24 px of glide (a carpet glides)
    arriveR: 6,             // px; pointer-follow stops inside this
    arriveSafety: 0.85,     // ×; fraction of the braking distance used by the arrive profile (no overshoot)
    faceDeadZone: 25,       // px/s; |vx| needed to turn around (no flicker when flying straight up/down)
    walkMin: 20,            // px/s; below this Dango is 'idle' (hovering on the spot)
    hoverZ: 26,             // px; flight height of the carpet above the shadow
    hoverBob: 4,            // px; bob amplitude
    hoverHz: 1.6,           // Hz; bob frequency (a slow breathing hover, not a jitter)
    hoverEase: 9,           // 1/s; base height follows its target with this rate (dips, take-off after a nap)
    sleepEase: 2.2,         // 1/s; …and when the carpet settles down for a nap (≈ 1 s to the ground)
    catchDip: 7,            // px; the carpet dips this much on a catch …
    dipRate: 6,             // 1/s; … and the dip decays exponentially (back up in ≈ 0.5 s)
    flapHz: 5,              // carpet ripple cycles/s while hovering (`walk` grows by this per second) …
    flapHzMove: 4,          // … plus this at full speed (9 cycles/s flying flat out)
    beatTick: 0.25,         // s; a `step` event (ripple tick) this often while moving
    bankAcc: 2200,          // px/s²; horizontal acceleration that gives a full lean (bank = ±1)
    bankEase: 10,           // 1/s; bank follows its target with this rate (no twitching)
    happyTime: 0.45,        // s; paws-up after catching a coin
    hurtTime: 0.8,          // s; dizzy after a bump (input ignored while the knock-back slides out)
    knockBack: 260,         // px/s; push away from the tumbleweed on a bump
    hurtBrake: 800,         // px/s²; friction during the knock-back → ≈ 42 px slide
    invulnTime: 2.5,        // s; safe blink after a bump
    hitForgive: 16,         // px; tumble and Dango must overlap this much before a bump (see-through brambles)
    steerPad: 4,            // px; extra clearance when Dango auto-steers around an obstacle towards the finger

    // --- coins: heavy ballistic arcs with a flip, 1–2 bounces, a settle wobble (docs/MECHANICS.md §4)
    pickR: 40,              // px; Dango's ground point within this of a coin's ground point = caught (generous)
    catchZ: 70,             // px; a coin is catchable below this height (the carpet flies at ≈ 26)
    airZ: 8,                // px; a catch at z ≥ this is an "air catch" (`coin.air`)
    coinG: 700,             // px/s²; gravity on coins (and the magnet item). Stage-scaled: a ≈ 1 s arc reads well
    coinDrag: 0.15,         // 1/s; tiny linear air drag (heavy coin: ≈ 15 % speed loss over a 1 s flight)
    coinBounce: 0.35,       // restitution on the sand (vertical speed kept per bounce)
    coinSlide: 0.25,        // horizontal speed kept per bounce (sand grabs the coin)
    bounceMinV: 45,         // px/s; a rebound slower than this is swallowed by the sand → it rests
    maxBounces: 2,          // at most 2 hops after the first touchdown (maker coins 2, pop coins 1)
    spinV: [10, 14],        // rad/s; flip rate in the air (≈ 1.6–2.2 turns/s), fitted so it lands face up
    spinBounce: 0.55,       // × flip rate kept per bounce
    settleTime: 0.6,        // s; `wob` 1 → 0 after it comes to rest (the settle wobble)
    spoutZ: 134,            // px; spout height above MAKER's ground point (330 − 196)
    blowVz: [220, 300],     // px/s; upward splash out of the jet → apex 35–64 px above the spout, flight ≈ 1.1 s
    landMin: 120,           // px; resting spot distance from MAKER, min
    landMax: 300,           // px; … max (always inside ARENA, off obstacles)
    popH: [50, 60],         // px; pop coins jump this high out of the sand and fall back (≈ 0.8 s up and down)
    popDelay: 3.6,          // s; between two pop-ups (the field refills gently)
    coinSpacing: 56,        // px; min distance between two coins
    coinEdge: 26,           // px; coins rest this far inside ARENA
    coinTop: 116,           // px; min ground y of a coin (keeps it well clear of the HUD band, y < 92)
    coinFromDango: 150,     // px; pop-ups appear at least this far from Dango (she has to fly for them)
    coinFromTumble: 60,     // px; … and from tumbles
    coinFromObstacle: 60,   // px; … and from obstacle collider edges (pop-ups); maker coins use coinObsPad
    coinObsPad: 26,         // px; maker-coin touchdown and rest clearance from collider edges (reachable)
    extraCoins: 4,          // never more coins on the field than the chapter still needs + this
    blinkTime: 2,           // s; renderer shrinks a sinking coin in its last 2 s (reads life − age)
    clearFly: 520,          // px/s; leftover coins fly to Dango during 'clear'
    g: 900,                 // px/s²; gravity for the melon's little hop

    // --- magnet power-up (the twist, DESIGN §5)
    magnetEvery: 12,        // caught coins per magnet item (counted across the whole run)
    magnetTime: 8,          // s; magnet on after a grab (Easy: DIFFICULTY.easy.magnetTime)
    magnetMaxFrac: 1.5,     // × magnetTime; cap when a second magnet extends the first
    magnetItemLife: 10,     // s; the item waits this long (Easy: DIFFICULTY.easy.magnetItemLife)
    magnetSpawnMin: 160,    // px; item spawns this far from Dango …
    magnetSpawnMax: 320,    // px; … at most this far
    magnetEdge: 40,         // px; item stays this far inside ARENA
    magnetObsPad: 34,       // px; item clearance from collider edges
    magnetDropZ: 120,       // px; it drops in from this height …
    magnetBounce: 0.35,     // … with one little bounce …
    magnetHover: 8,         // px; … then hovers at this height …
    magnetBob: 4,           // px; … bobbing this much …
    magnetBobHz: 0.9,       // Hz; … this fast
    magnetGrab: 6,          // px; grabbed within pickR + this
    magnetR: 220,           // px; coins within this ground distance of Dango are pulled
    magnetPull: 1200,       // px/s²; pull = magnetPull × (0.35 + 0.65 × (1 − d/magnetR))
    magnetMaxV: 560,        // px/s; pulled coin speed cap
    magnetSideDamp: 5,      // 1/s; sideways (tangential) velocity decay: it curves in, never orbits
    magnetHop: 120,         // px/s; a resting coin hops up when the magnet grabs it
    pullZ: 20,              // px; pulled coins glide at about this height …
    pullZW: 9,              // rad/s; … height spring natural frequency
    pullZDamp: 0.8,         // … damping ratio (a small overshoot after the hop, then steady)
    pullSpinV: 8,           // rad/s; pulled coins keep flipping a bit slower

    // --- maker (Burble the fountain)
    rumbleTime: 0.9,        // s; warning gurgle/wobble before a splash
    blowCount: [2, 4],      // coins per splash (inclusive)
    blowJitter: 0.2,        // ±20 % on the splash interval
    firstBlow: 0.55,        // × interval; the first splash of a chapter comes a bit sooner
    puffTime: 0.6,          // s; `maker.puffT` after a splash (renderer: squash + glow)

    // --- tumbleweeds
    tumbleR: 22,            // px; collider AND rolling radius (≈ the 56 px ball's 24 px drawn radius)
    tumbleAccel: 700,       // px/s²; quick little starts/stops
    tumbleCapFrac: 0.5,     // tumbles never exceed 0.5 × Dango's speed (always escapable)
    tumbleSepDist: 56,      // px; tumbles push apart inside this
    tumbleEnterTime: 0.9,   // s; rolling in from the rim (harmless), ends with a little hop into the field
    tumbleFirstDelay: 0.6,  // s; after 'go' the first tumble enters
    tumbleGap: 2.5,         // s; between tumble entries
    tumbleSpawnMin: 300,    // px; entry point at least this far from Dango (when possible)
    tumbleG: 1100,          // px/s²; gravity on hops (a light bramble ball, but a quick snappy hop)
    tumbleHopV: [130, 170], // px/s; hop take-off speed → 8–13 px high, 0.24–0.31 s in the air
    tumbleHopCool: 0.4,     // s; min time between two hops
    tumbleBumpHop: 1.22,    // × hop take-off speed after a bump (prop / tumble / Dango) → ≈ 1.5× higher
    tumbleBumpV: 22,        // px/s; normal speed into a prop / another tumble that makes it bounce + hop
    tumbleBounce: 0.45,     // restitution of that bounce (off props and each other)
    turnHop: 1.2,           // rad; a heading change faster than the smoothed heading can follow → hop
    turnEase: 6,            // 1/s; smoothed heading follow rate (a steady weave never triggers a hop)
    turnMinFrac: 0.5,       // × tumbleSpeed; turns only count above this speed
    chaseTime: [3, 6],      // s; a chase spell
    wanderTime: [2, 4],     // s; a wander spell
    wanderMul: 0.7,         // × speed while wandering
    wobble: 0.2,            // sideways weave amplitude (fraction of the forward direction)
    wobbleHz: 1.2,          // Hz; sideways weave frequency
    squashHz: 2.4,          // Hz; natural frequency of the squash spring
    squashDamp: 0.3,        // damping ratio (< 1: it jiggles a few times after a kick)
    squashGain: 0.5,        // spring rest offset per unit of (speed change / tumbleAccel): speeding up stretches
    squashLand: 7,          // 1/s; squash velocity kick on a hop landing (scaled by impact / mean hop speed)
    squashRoll: 2.5,        // 1/s; small kick every half turn (a lumpy bramble ball)
    squashBump: 9,          // 1/s; kick when it is knocked back (a big slump)
    dizzyTime: 1.5,         // s; a tumble stops after a bump
    afterPinchAway: 300,    // px; then it wanders off to a spot at least this far from Dango (no bump chains)
    tumbleKnock: 140,       // px/s; the tumble is pushed back after a bump
    tumbleFriction: 5,      // 1/s; exponential velocity decay while dizzy
    steerPadTumble: 6,      // px; obstacle clearance when tumbles steer around props

    // --- score / bonuses
    coinBase: 10,           // points per coin
    coinStep: 2,            // + per combo step
    coinMaxCombo: 10,       // combo bonus caps at +20
    clearBonus: 50,         // chapter finished
    perfectBonus: 50,       // … without losing a heart
    melonLife: 14           // s; a melon slice waits this long
  };

  /* Difficulty presets (chapter index 0 palms … 3 stars). docs/MECHANICS.md §2. */
  var DIFFICULTY = {
    easy: {
      hearts: 5,
      speed: 230,                       // px/s Dango max speed
      tumbleSpeed: [32, 36, 40, 44],    // px/s (≈ 1/7 – 1/5 of Dango)
      tumbles: [1, 1, 1, 2],
      goal: [16, 18, 20, 22],           // coins in the tune (palms 16: the first magnet arrives in chapter 1)
      blow: [10, 9, 9, 8],              // s between splashes
      coinsOnField: 3,                  // pop-up coins kept on the sand
      coinLife: 26,                     // s a resting coin waits before it sinks
      comboWindow: 6,                   // s to keep a chain going (small kids fly slowly)
      chaseFrac: 0.12,                  // probability a tumble's next spell is a chase (else wander)
      melonEvery: [8, 12],              // s between melon chances (only while a heart is missing)
      wanderPinch: false,               // a wandering tumble only bumps Dango aside; only a chasing one hurts
      loopTumbles: 0,                   // extra tumbles per loop (none on Easy)
      magnetTime: 10,                   // s of magnet (longer for small kids)
      magnetItemLife: 20                // s the magnet item waits
    },
    normal: {
      hearts: 3, speed: 230,
      tumbleSpeed: [46, 52, 58, 64], tumbles: [1, 1, 1, 2], goal: [26, 28, 30, 32], blow: [9, 8, 8, 8],
      coinsOnField: 2, coinLife: 11, comboWindow: 2.6, chaseFrac: 0.35, melonEvery: [14, 20], wanderPinch: true, loopTumbles: 1
    },
    hard: {
      hearts: 3, speed: 235,
      tumbleSpeed: [62, 68, 74, 80], tumbles: [2, 2, 2, 3], goal: [28, 30, 32, 34], blow: [7, 7, 6, 6],
      coinsOnField: 2, coinLife: 9, comboWindow: 2.2, chaseFrac: 0.5, melonEvery: [18, 26], wanderPinch: true, loopTumbles: 1
    }
  };

  /* Prop layouts per chapter. Rules (checked by tests/unit/run.js): inside ARENA with ≥ 44 px between a
   * collider and the ARENA edge (Dango is 36 px wide), ground points ≥ 110 px apart, collider ≥ 110 px from
   * the maker circle's edge, ≥ 110 px from SPAWN, jars at y ≥ 190 (their tops stay under the HUD). */
  var LEVELS = [
    { zone: 'palms', props: [
      { kind: 'jar', x: 170, y: 200 }, { kind: 'cube', x: 790, y: 190 }, { kind: 'bun', x: 230, y: 440 }
    ] },
    { zone: 'bazaar', props: [
      { kind: 'jar', x: 150, y: 190 }, { kind: 'cube', x: 760, y: 196 }, { kind: 'jar', x: 820, y: 410 },
      { kind: 'bun', x: 250, y: 430 }
    ] },
    { zone: 'dunes', props: [
      { kind: 'jar', x: 130, y: 300 }, { kind: 'cube', x: 300, y: 190 }, { kind: 'cube', x: 820, y: 250 },
      { kind: 'bun', x: 700, y: 440 }, { kind: 'bun', x: 260, y: 450 }
    ] },
    { zone: 'stars', props: [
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

  /* ---------------- ballistic flight with linear drag (closed form, so landing spots are exact) ----------------
   * Gravity g down, drag k·v on every axis (V = g/k is the terminal speed, far above anything a coin reaches):
   *   vz(t) = −V + (vz0 + V)·e^(−kt);   z(t) = z0 − V·t + (vz0 + V)·(1 − e^(−kt)) / k
   *   v_h(t) = v_h0·e^(−kt);            p(t) = p0 + v_h0·(1 − e^(−kt)) / k                                         */
  function ballZ(z0, vz0, g, k, t) { var V = g / k; return z0 - V * t + (vz0 + V) * (1 - Math.exp(-k * t)) / k; }
  function ballVz(vz0, g, k, t) { var V = g / k; return -V + (vz0 + V) * Math.exp(-k * t); }
  function ballTime(z0, vz0, g, k) {
    if (z0 <= 0 && vz0 <= 0) return 0;
    var V = g / k;
    var lo = vz0 > 0 ? Math.log(1 + vz0 / V) / k : 0;        // apex time (z decreases after it)
    var hi = lo + 0.05;
    while (ballZ(z0, vz0, g, k, hi) > 0) hi = lo + (hi - lo) * 2;
    for (var i = 0; i < 60; i++) { var m = (lo + hi) / 2; if (ballZ(z0, vz0, g, k, m) > 0) lo = m; else hi = m; }
    return hi;
  }
  /* Apex height gained from launch speed vz0, and its inverse (bisection). */
  function ballRise(vz0, g, k) { var V = g / k, ta = Math.log(1 + vz0 / V) / k; return ballZ(0, vz0, g, k, ta); }
  function ballVzFor(h, g, k) {
    var lo = 0, hi = Math.sqrt(2 * g * h) * 1.5 + 1;
    for (var i = 0; i < 50; i++) { var m = (lo + hi) / 2; if (ballRise(m, g, k) < h) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }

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

  World.prototype.reset = function () {
    var root = POM.RNG(this.seed), c = this.cfg;
    this.rng = root.fork('world');          // spawns, landing spots, kinds, flips, magnet spots
    this.crng = root.fork('tumbles');       // tumble moods and hops (separate stream: tumble AI never shifts coins)
    this._acc = 0;
    this.alpha = 0;
    this._events = [];
    this._nid = 0; this._cid = 0;
    this.t = 0;
    this.score = 0;
    this.maxHearts = this.diff.hearts;
    this.hearts = this.maxHearts;
    this.comboWindow = this.diff.comboWindow;
    this.stats = { coins: 0, makerCoins: 0, airCatches: 0, pinches: 0, melons: 0, levelsCleared: 0, perfectLevels: 0,
      bestCombo: 0, distance: 0, magnets: 0, magnetCoins: 0, magnetsMissed: 0 };
    this.toMagnet = 0;
    this.magnet = { on: false, left: 0, dur: 0, t: 0 };
    this.magnetItem = null;
    this._magnetPending = false;
    this.target = null;
    this.axis = { x: 0, y: 0 };
    this.dango = { x: SPAWN.x, y: SPAWN.y, z: c.hoverZ, prevX: SPAWN.x, prevY: SPAWN.y, prevZ: c.hoverZ, vx: 0, vy: 0,
      face: 1, bank: 0, state: 'idle', stateT: 0, walk: 0, r: c.dangoR, _zb: c.hoverZ, _dip: 0, _beat: 0 };
    this._lastKind = -1;
    this._setupLevel(this.startLevel);
  };

  World.prototype._emit = function (type, data) {
    var e = { type: type };
    if (data) for (var k in data) e[k] = data[k];
    this._events.push(e);
  };

  World.prototype.drainEvents = function () { var e = this._events; this._events = []; return e; };

  World.prototype._magnetTime = function () { return this.diff.magnetTime != null ? this.diff.magnetTime : this.cfg.magnetTime; };
  World.prototype._magnetItemLife = function () { return this.diff.magnetItemLife != null ? this.diff.magnetItemLife : this.cfg.magnetItemLife; };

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
    this.coins = []; this.tumbles = []; this.melon = null;
    if (this.magnetItem) { this.magnetItem = null; this._magnetPending = true; }   // re-placed in the new layout at 'go'
    this.obstacles = buildObstacles(level);
    this.tumbleSpeed = Math.min(d.tumbleSpeed[this.zone] * Math.min(1.35, Math.pow(1.1, this.loop)), c.tumbleCapFrac * d.speed);
    this._tumblesLeft = d.tumbles[this.zone] + Math.min(2, (d.loopTumbles || 0) * Math.max(0, this.loop - 1));   // loops 3+: one more tumble per loop (max +2)
    this._tumbleTimer = c.tumbleFirstDelay;
    this._popTimer = 0.2;
    this._melonT = this.rng.range(d.melonEvery[0], d.melonEvery[1]);
    this._lostHeart = false;
    this._blowN = 0;
    var iv = d.blow[this.zone];
    this.maker = { rumbleT: 0, next: iv * c.firstBlow, puffT: 0 };
    var T = this.dango;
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
    var T = this.dango, i, e;
    T.prevX = T.x; T.prevY = T.y; T.prevZ = T.z;
    for (i = 0; i < this.tumbles.length; i++) { e = this.tumbles[i]; e.prevX = e.x; e.prevY = e.y; e.prevZ = e.z; e.prevRoll = e.roll; }
    for (i = 0; i < this.coins.length; i++) { e = this.coins[i]; e.prevX = e.x; e.prevY = e.y; e.prevZ = e.z; e.prevSpin = e.spin; }
    if (this.melon) { e = this.melon; e.prevX = e.x; e.prevY = e.y; e.prevZ = e.z; }
    if (this.magnetItem) { e = this.magnetItem; e.prevX = e.x; e.prevY = e.y; e.prevZ = e.z; }
  };

  World.prototype._step = function (dt) {
    var c = this.cfg;
    this._savePrev();
    this.t += dt;
    this.phaseT += dt;
    if (this.maker.puffT > 0) this.maker.puffT = Math.max(0, this.maker.puffT - dt);

    if (this.phase === 'intro') {
      this._moveDango(dt, true);
      if (this.phaseT >= c.introTime) {
        this.phase = 'playing'; this.phaseT = 0; this._emit('go');
        if (this._magnetPending) { this._magnetPending = false; this._spawnMagnetItem(); }
      }
      return;
    }
    if (this.phase === 'playing') {
      if (this.invulnT > 0) this.invulnT = Math.max(0, this.invulnT - dt);
      if (this.comboT > 0) {
        this.comboT -= dt;
        if (this.comboT <= 0) this._endCombo();
      }
      this._moveDango(dt, true);
      this._spawnTumbles(dt);
      this._updateTumbles(dt);
      this._updateMagnet(dt);
      this._updateCoins(dt);
      this._updateMelon(dt);
      this._pickups();
      if (this.phase !== 'playing') return;              // the tune just finished
      this._pinches();
      if (this.phase !== 'playing') return;              // last heart lost
      this._updateMaker(dt);
      this._spawnPops(dt);
      return;
    }
    if (this.phase === 'clear') {
      this._moveDango(dt, false);
      this._updateTumbles(dt);
      this._clearCoinsFly(dt);
      if (this.phaseT >= c.clearTime) {
        var next = this.level + 1;
        this._emit('levelUp', { level: next, zone: next % 4 });
        this._setupLevel(next);
      }
      return;
    }
    // 'over': Dango naps, the world rests
    this._moveDango(dt, false);
  };

  /* ---------------- Dango ---------------- */
  World.prototype._moveDango = function (dt, canInput) {
    var T = this.dango, c = this.cfg, sp = this.diff.speed, wx = 0, wy = 0, acc = c.brake;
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
          // arrive: never faster than what the (soft) brake can stop before the target → no overshoot
          var vmax = Math.min(sp, Math.sqrt(2 * c.brake * c.arriveSafety * (d - c.arriveR)));
          wx = dir.x * vmax; wy = dir.y * vmax; acc = c.accel;
        }
      }
    }
    var vx0 = T.vx;
    approach(T, wx, wy, acc, dt);
    // bank: eased lean from the horizontal (screen-lateral) acceleration; braking flares back
    var bankT = clamp((T.vx - vx0) / dt / c.bankAcc, -1, 1);
    if (T.state === 'sleep') bankT = 0;
    T.bank += (bankT - T.bank) * Math.min(1, c.bankEase * dt);
    var ox = T.x, oy = T.y;
    T.x += T.vx * dt; T.y += T.vy * dt;
    collide(T, T.r, this.obstacles);
    clampArena(T, T.r);
    var moved = hyp(T.x - ox, T.y - oy), speed = hyp(T.vx, T.vy);
    this.stats.distance += moved;
    // hover height: base eases to hoverZ (or 0 asleep), minus the catch dip; the bob fades with the base
    T._dip *= Math.exp(-c.dipRate * dt);
    var sleeping = T.state === 'sleep';
    var zt = sleeping ? 0 : c.hoverZ - T._dip;
    T._zb += (zt - T._zb) * Math.min(1, (sleeping ? c.sleepEase : c.hoverEase) * dt);
    T.z = Math.max(0, T._zb + c.hoverBob * Math.sin(TAU * c.hoverHz * this.t) * clamp(T._zb / c.hoverZ, 0, 1));
    // carpet ripple: phase always runs while awake, faster when moving; ripple ticks while moving
    if (!sleeping) {
      T.walk += dt * (c.flapHz + c.flapHzMove * Math.min(1, speed / sp));
      if (speed > c.walkMin && T.state !== 'hurt') {
        T._beat += dt;
        if (T._beat >= c.beatTick) { T._beat -= c.beatTick; this._emit('step', { x: T.x, y: T.y }); }
      } else T._beat = 0;
    }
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

  World.prototype._setDangoState = function (s) { this.dango.state = s; this.dango.stateT = 0; };

  /* ---------------- spot finding ---------------- */
  World.prototype._inPlayRect = function (x, y, edge) {
    return x >= ARENA.x + edge && x <= ARENA.x + ARENA.w - edge && y >= Math.max(ARENA.y + edge, this.cfg.coinTop) && y <= ARENA.y + ARENA.h - edge;
  };

  World.prototype._clearOfObstacles = function (x, y, pad) {
    for (var i = 0; i < this.obstacles.length; i++) {
      var o = this.obstacles[i];
      if (hyp(x - o.cx, y - o.cy) < o.r + pad) return false;
    }
    return true;
  };

  World.prototype._farFromCoins = function (x, y, minD) {
    for (var i = 0; i < this.coins.length; i++) {
      var n = this.coins[i];
      if (hyp(x - n.landX, y - n.landY) < minD) return false;
    }
    if (this.melon && hyp(x - this.melon.x, y - this.melon.y) < minD) return false;
    if (this.magnetItem && hyp(x - this.magnetItem.x, y - this.magnetItem.y) < minD) return false;
    return true;
  };

  /* Nearest valid resting spot for (x, y): clamped into the play rect, pushed out of colliders (+ pad). */
  World.prototype._safeSpot = function (x, y, pad) {
    var c = this.cfg, p = { x: x, y: y };
    for (var it = 0; it < 4; it++) {
      p.x = clamp(p.x, ARENA.x + c.coinEdge, ARENA.x + ARENA.w - c.coinEdge);
      p.y = clamp(p.y, c.coinTop, ARENA.y + ARENA.h - c.coinEdge);
      var moved = false;
      for (var i = 0; i < this.obstacles.length; i++) {
        var o = this.obstacles[i], dx = p.x - o.cx, dy = p.y - o.cy, d = hyp(dx, dy), m = o.r + pad;
        if (d >= m) continue;
        if (d < 1e-6) { dx = 0; dy = 1; d = 1; }
        p.x = o.cx + dx / d * (m + 0.5); p.y = o.cy + dy / d * (m + 0.5); moved = true;
      }
      if (!moved) break;
    }
    return p;
  };

  /* A random reachable ground spot for a pop-up (coin or melon). Constraints relax after 30 tries. */
  World.prototype._findSpot = function () {
    var c = this.cfg, r = this.rng, T = this.dango;
    for (var tries = 0; tries < 60; tries++) {
      var k = tries < 30 ? 1 : 0.6;
      var x = r.range(ARENA.x + c.coinEdge, ARENA.x + ARENA.w - c.coinEdge);
      var y = r.range(c.coinTop, ARENA.y + ARENA.h - c.coinEdge);
      if (hyp(x - T.x, y - T.y) < c.coinFromDango * k) continue;
      if (!this._clearOfObstacles(x, y, Math.max(c.coinObsPad, c.coinFromObstacle * k))) continue;
      if (!this._farFromCoins(x, y, c.coinSpacing * k)) continue;
      var bad = false;
      for (var i = 0; i < this.tumbles.length; i++) if (hyp(x - this.tumbles[i].x, y - this.tumbles[i].y) < c.coinFromTumble * k) { bad = true; break; }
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

  World.prototype._room = function () { return this.goal - this.got + this.cfg.extraCoins - this.coins.length; };

  /* ---------------- coins: flight planning ----------------
   * The vertical motion (first arc + bounces) does not depend on the horizontal one, so it is planned first:
   * segment i starts at height z0_i with upward speed vz0_i and lasts T_i; after it the sand keeps
   * coinBounce of the vertical speed and coinSlide of the horizontal one. The horizontal travel of the whole
   * flight is then v_h0 · F with F = Σ a_i (1 − e^(−k T_i)) / k (a_i = speed factor at segment i's start),
   * so the launch speed that makes the coin COME TO REST exactly on (landX, landY) is D / F. */
  World.prototype._vertPlan = function (z0, vz0) {
    var c = this.cfg, g = c.coinG, k = Math.max(1e-4, c.coinDrag), segs = [], t = 0, z = z0, vz = vz0, a = 1, F = 0;
    for (var b = 0; ; b++) {
      var T = ballTime(z, vz, g, k), ek = Math.exp(-k * T);
      var s = { t0: t, T: T, z0: z, vz0: vz, a: a, f0: F };
      segs.push(s);
      F += a * (1 - ek) / k;
      t += T;
      var nv = c.coinBounce * -ballVz(vz, g, k, T);
      if (b >= c.maxBounces || nv < c.bounceMinV) break;
      a *= ek * c.coinSlide; z = 0; vz = nv;
    }
    return { segs: segs, F: F, T: t };
  };

  /* (Re)launch coin n from its current state. Either aim at a resting spot (tx, ty) or keep (vx0, vy0)
   * (then the resting spot is made safe: inside the play rect, off colliders, and the speed re-solved). */
  World.prototype._launch = function (n, z0, vz0, vx0, vy0, tx, ty) {
    var c = this.cfg, r = this.rng, k = Math.max(1e-4, c.coinDrag), P = this._vertPlan(z0, vz0), x0 = n.x, y0 = n.y;
    if (tx === undefined || tx === null) {
      var s = this._safeSpot(x0 + vx0 * P.F, y0 + vy0 * P.F, c.coinObsPad * 0.5);
      tx = s.x; ty = s.y;
    }
    if (P.T <= 1e-6) {                                                     // already on the sand: just rest
      var q = this._safeSpot(x0, y0, c.coinObsPad * 0.5);
      n.x = n.landX = q.x; n.y = n.landY = q.y; n.z = n.vx = n.vy = n.vz = 0;
      n.state = 'ground'; n.wob = 1; n._gt = 0; n.life = n.age + this.diff.coinLife;
      return;
    }
    var vx = (tx - x0) / P.F, vy = (ty - y0) / P.F;
    // flip: nominal rate, then fitted so the last touchdown is face up (spin ≡ 0 mod π)
    var w0 = n._sv ? Math.abs(n._sv) : r.range(c.spinV[0], c.spinV[1]), sg = n._sv ? (n._sv < 0 ? -1 : 1) : r.sign(), W = 0, i;
    for (i = 0; i < P.segs.length; i++) W += P.segs[i].T * Math.pow(c.spinBounce, i);
    var turns = Math.max(1, Math.round((n.spin + sg * w0 * W) / Math.PI * sg));
    var wfit = W > 1e-6 ? (sg * turns * Math.PI - n.spin) / W : 0;
    if (Math.abs(wfit) < w0 * 0.5) wfit = sg * w0;                         // degenerate tiny hop: just keep spinning
    var sp = n.spin;
    for (i = 0; i < P.segs.length; i++) {
      var sg2 = P.segs[i];
      sg2.x0 = x0 + vx * sg2.f0; sg2.y0 = y0 + vy * sg2.f0; sg2.vx0 = vx * sg2.a; sg2.vy0 = vy * sg2.a;
      sg2.w = wfit * Math.pow(c.spinBounce, i); sg2.s0 = sp; sp += sg2.w * sg2.T;
    }
    n._segs = P.segs; n._seg = 0; n._fa = n.age; n._Tair = P.T; n._sv = wfit; n._k = k;
    n.landX = tx; n.landY = ty;
    n.state = 'fly'; n.wob = 0;
    n.life = n.age + P.T + this.diff.coinLife;                             // the sink clock starts at rest
    this._evalFlight(n, 0);
  };

  World.prototype._evalFlight = function (n, t) {
    var c = this.cfg, s = n._segs[n._seg], tau = t - s.t0, k = n._k, e = Math.exp(-k * tau);
    n.x = s.x0 + s.vx0 * (1 - e) / k; n.y = s.y0 + s.vy0 * (1 - e) / k;
    n.vx = s.vx0 * e; n.vy = s.vy0 * e;
    n.z = Math.max(0, ballZ(s.z0, s.vz0, c.coinG, k, tau)); n.vz = ballVz(s.vz0, c.coinG, k, tau);
    n.spin = s.s0 + s.w * tau;
  };

  /* Make a coin at ground point (x0, y0), height z0, upward speed vz0, that comes to rest on (lx, ly). */
  World.prototype._newCoin = function (src, x0, y0, z0, vz0, lx, ly) {
    var r = this.rng;
    var n = {
      id: ++this._nid, kind: this._pickKind(), x: x0, y: y0, z: z0, vx: 0, vy: 0, vz: vz0,
      prevX: x0, prevY: y0, prevZ: z0, state: 'fly', age: 0, life: 0, src: src,
      spin: r.range(-Math.PI, Math.PI), prevSpin: 0, wob: 0, bounces: 0, landX: lx, landY: ly, _sv: 0, _gt: 0
    };
    this._launch(n, z0, vz0, 0, 0, lx, ly);
    n.prevSpin = n.spin; n.prevX = n.x; n.prevY = n.y; n.prevZ = n.z;
    return n;
  };

  World.prototype._spawnPops = function (dt) {
    this._popTimer -= dt;
    if (this._popTimer > 0) return;
    this._popTimer = this.cfg.popDelay;
    var pops = 0;
    for (var i = 0; i < this.coins.length; i++) if (this.coins[i].src === 'pop') pops++;
    if (pops >= this.diff.coinsOnField || this._room() <= 0) return;
    var s = this._findSpot();
    if (!s) return;
    var c = this.cfg, h = this.rng.range(c.popH[0], c.popH[1]);
    var n = this._newCoin('pop', s.x, s.y, 0, ballVzFor(h, c.coinG, Math.max(1e-4, c.coinDrag)), s.x, s.y);
    this.coins.push(n);
    this._emit('pop', { id: n.id, kind: n.kind, x: n.x, y: n.y });
  };

  /* Plan a maker coin: resting spot 120–300 px from MAKER, inside ARENA, off obstacles, away from coins;
   * the first touchdown (a little short of it, the bounces slide the rest) must be off obstacles too. */
  World.prototype._planMakerCoin = function () {
    var c = this.cfg, r = this.rng;
    for (var tries = 0; tries < 40; tries++) {
      var ang = r.range(0, TAU), dist = r.range(c.landMin, c.landMax), vz = r.range(c.blowVz[0], c.blowVz[1]);
      var lx = MAKER.x + Math.cos(ang) * dist, ly = MAKER.y + Math.sin(ang) * dist;
      if (!this._inPlayRect(lx, ly, c.coinEdge)) continue;
      if (!this._clearOfObstacles(lx, ly, c.coinObsPad)) continue;
      if (!this._farFromCoins(lx, ly, c.coinSpacing * 0.8)) continue;
      var P = this._vertPlan(c.spoutZ, vz), f1 = P.segs.length > 1 ? P.segs[1].f0 / P.F : 1;
      var fx = MAKER.x + (lx - MAKER.x) * f1, fy = MAKER.y + (ly - MAKER.y) * f1;
      if (!this._clearOfObstacles(fx, fy, c.coinObsPad * 0.5)) continue;
      return { x: lx, y: ly, vz: vz };
    }
    return null;
  };

  World.prototype._blow = function () {
    var c = this.cfg, n = Math.min(this._blowN, this._room()), made = 0;
    for (var i = 0; i < n; i++) {
      var p = this._planMakerCoin();
      if (!p) continue;
      this.coins.push(this._newCoin('maker', MAKER.x, MAKER.y, c.spoutZ, p.vz, p.x, p.y));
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

  /* Magnet pull: acceleration towards Dango's ground point, sideways velocity damped (it curves in and
   * cannot orbit: its angular momentum decays), speed capped; height springs towards pullZ. */
  World.prototype._pullCoin = function (n, dt) {
    var c = this.cfg, T = this.dango, dx = T.x - n.x, dy = T.y - n.y, d = hyp(dx, dy);
    if (d > 1e-6) {
      var ux = dx / d, uy = dy / d, a = c.magnetPull * (0.35 + 0.65 * Math.max(0, 1 - d / c.magnetR));
      var vr = n.vx * ux + n.vy * uy, tx = n.vx - vr * ux, ty = n.vy - vr * uy, damp = Math.exp(-c.magnetSideDamp * dt);
      vr += a * dt; tx *= damp; ty *= damp;
      n.vx = vr * ux + tx; n.vy = vr * uy + ty;
      var v = hyp(n.vx, n.vy);
      if (v > c.magnetMaxV) { n.vx *= c.magnetMaxV / v; n.vy *= c.magnetMaxV / v; }
    }
    n.x += n.vx * dt; n.y += n.vy * dt;
    n.x = clamp(n.x, ARENA.x, ARENA.x + ARENA.w); n.y = clamp(n.y, ARENA.y, ARENA.y + ARENA.h);
    var w = c.pullZW;
    n.vz += (w * w * (c.pullZ - n.z) - 2 * c.pullZDamp * w * n.vz) * dt;
    n.z += n.vz * dt;
    if (n.z < 0) { n.z = 0; if (n.vz < 0) n.vz = 0; }
    n.spin += n._sv * dt;
    n.landX = n.x; n.landY = n.y;
  };

  World.prototype._startPull = function (n) {
    var c = this.cfg;
    if (n.state === 'ground') { n.vz = c.magnetHop; n.vx = n.vy = 0; }
    n.state = 'pull'; n.wob = 0;
    n._sv = (n._sv < 0 ? -1 : 1) * c.pullSpinV;
  };

  World.prototype._updateCoins = function (dt) {
    var c = this.cfg, M = this.magnet, T = this.dango;
    for (var i = this.coins.length - 1; i >= 0; i--) {
      var n = this.coins[i];
      n.age += dt;
      if (M.on && n.state !== 'pull' && hyp(n.x - T.x, n.y - T.y) < c.magnetR) this._startPull(n);
      if (n.state === 'pull') { this._pullCoin(n, dt); continue; }
      if (n.state === 'ground') n._gt += dt;
      else if (n.state === 'fly') {
        var t = n.age - n._fa;
        // touchdowns crossed this step: the first is `land`, later ones `bounce`
        while (n.state === 'fly' && t >= n._segs[n._seg].t0 + n._segs[n._seg].T) {
          var j = n._seg, s = n._segs[j];
          this._evalFlight(n, s.t0 + s.T);
          if (j + 1 < n._segs.length) { n._seg++; n.bounces = n._seg; }
          else { n.state = 'ground'; n.x = n.landX; n.y = n.landY; n.z = 0; n.vx = n.vy = n.vz = 0; n.wob = 1; n._gt = 0; }
          this._emit(j === 0 ? 'land' : 'bounce', { id: n.id, x: n.x, y: n.y });
        }
        if (n.state === 'fly') this._evalFlight(n, t);
        else n._gt = t - n._Tair;
      }
      if (n.state === 'ground') {
        var u = clamp(n._gt / c.settleTime, 0, 1);
        n.wob = (1 - u) * (1 - u);                               // settle wobble: 1 → 0, easing out
        if (n.age >= n.life) { this.coins.splice(i, 1); this._emit('fade', { id: n.id, x: n.x, y: n.y }); }
      }
    }
  };

  /* During 'clear' the leftover coins are drawn to Dango (a little magnet flourish, no points). */
  World.prototype._clearCoinsFly = function (dt) {
    var T = this.dango, c = this.cfg;
    for (var i = this.coins.length - 1; i >= 0; i--) {
      var n = this.coins[i], dx = T.x - n.x, dy = T.y - n.y, d = hyp(dx, dy);
      n.state = 'pull'; n.wob = 0;
      var s = Math.min(d, c.clearFly * Math.min(1, 0.3 + this.phaseT * 1.5) * dt);
      if (d > 1e-6) { n.x += dx / d * s; n.y += dy / d * s; n.vx = dx / d * c.clearFly; n.vy = dy / d * c.clearFly; }
      n.landX = n.x; n.landY = n.y;
      n.z += (T.z + 10 - n.z) * Math.min(1, 8 * dt); n.vz = 0;
      n.spin += c.pullSpinV * dt;
      if (d < 12) this.coins.splice(i, 1);
    }
    if (this.melon) this.melon = null;
  };

  World.prototype._catch = function (idx) {
    var n = this.coins[idx], c = this.cfg, T = this.dango;
    this.coins.splice(idx, 1);
    this.combo = this.comboT > 0 ? this.combo + 1 : 1;
    this.comboT = this.comboWindow;
    var value = c.coinBase + c.coinStep * Math.min(c.coinMaxCombo, this.combo);
    var air = n.z >= c.airZ, mag = n.state === 'pull';
    this.score += value;
    this.got++;
    this.stats.coins++;
    if (n.src === 'maker') this.stats.makerCoins++;
    if (air) this.stats.airCatches++;
    if (mag) this.stats.magnetCoins++;
    if (this.combo > this.stats.bestCombo) this.stats.bestCombo = this.combo;
    this._emit('coin', { id: n.id, kind: n.kind, x: n.x, y: n.y, score: value, total: this.score, combo: this.combo, idx: this.got - 1, air: air, magnet: mag });
    if (T.state !== 'hurt') this._setDangoState('happy');
    T._dip = c.catchDip;
    // the twist: every magnetEvery-th coin a magnet item appears (one at a time, never stacked)
    this.toMagnet++;
    if (this.toMagnet >= c.magnetEvery) {
      this.toMagnet = 0;
      if (this.got >= this.goal) { if (!this.magnetItem) this._magnetPending = true; }   // it appears next chapter
      else this._spawnMagnetItem();
    }
    if (this.got >= this.goal) this._clearLevel();
  };

  World.prototype._endCombo = function () {
    if (this.combo > 0) this._emit('comboEnd', { n: this.combo });
    this.combo = 0; this.comboT = 0;
  };

  World.prototype._pickups = function () {
    var T = this.dango, c = this.cfg, i;
    for (i = this.coins.length - 1; i >= 0 && this.phase === 'playing'; i--) {
      var n = this.coins[i];
      if (n.z < c.catchZ && hyp(n.x - T.x, n.y - T.y) < c.pickR) this._catch(i);
    }
    var m = this.melon;
    if (m && this.phase === 'playing' && m.z < c.catchZ && hyp(m.x - T.x, m.y - T.y) < c.pickR) {
      this.melon = null;
      this.hearts = Math.min(this.maxHearts, this.hearts + 1);
      this.stats.melons++;
      this._emit('melon', { x: m.x, y: m.y, hearts: this.hearts });
    }
    var it = this.magnetItem;
    if (it && this.phase === 'playing' && it.z < c.catchZ && hyp(it.x - T.x, it.y - T.y) < c.pickR + c.magnetGrab) this._grabMagnet();
  };

  World.prototype._clearLevel = function () {
    var c = this.cfg, perfect = !this._lostHeart, bonus = c.clearBonus + (perfect ? c.perfectBonus : 0);
    this.score += bonus;
    this.stats.levelsCleared++;
    if (perfect) this.stats.perfectLevels++;
    this.phase = 'clear'; this.phaseT = 0;
    this.comboT = 0;
    this._setDangoState('happy');
    this.maker.rumbleT = 0;
    for (var i = 0; i < this.tumbles.length; i++) { var k = this.tumbles[i]; k.state = 'dizzy'; k.stateT = -99; }   // doze
    this._emit('levelClear', { level: this.level, bonus: bonus, perfect: perfect });
  };

  /* ---------------- magnet (the twist) ---------------- */
  World.prototype._spawnMagnetItem = function () {
    if (this.magnetItem) return null;                          // one at a time: no stacking
    var c = this.cfg, r = this.rng, T = this.dango, spot = null;
    for (var tries = 0; tries < 60 && !spot; tries++) {
      var relax = tries >= 30, ang = r.range(0, TAU);
      var dist = relax ? r.range(c.magnetSpawnMin * 0.75, c.magnetSpawnMax * 1.25) : r.range(c.magnetSpawnMin, c.magnetSpawnMax);
      var x = T.x + Math.cos(ang) * dist, y = T.y + Math.sin(ang) * dist;
      if (!this._inPlayRect(x, y, c.magnetEdge)) continue;
      if (!this._clearOfObstacles(x, y, c.magnetObsPad)) continue;
      if (!relax) {
        var bad = false;
        for (var i = 0; i < this.tumbles.length; i++) if (hyp(x - this.tumbles[i].x, y - this.tumbles[i].y) < 80) { bad = true; break; }
        if (bad || !this._farFromCoins(x, y, 30)) continue;
      }
      spot = { x: x, y: y };
    }
    if (!spot) spot = this._safeSpot(SPAWN.x + (T.x < SPAWN.x ? 200 : -200), SPAWN.y - 20, c.magnetObsPad);
    var z = c.magnetDropZ;
    this.magnetItem = { x: spot.x, y: spot.y, z: z, prevX: spot.x, prevY: spot.y, prevZ: z, vz: 0, age: 0,
      life: this._magnetItemLife(), state: 'drop', _b: 0, _gt: 0 };
    this._emit('magnetSpawn', { x: spot.x, y: spot.y });
    return this.magnetItem;
  };

  World.prototype._grabMagnet = function () {
    var it = this.magnetItem, M = this.magnet, mt = this._magnetTime(), c = this.cfg;
    this.magnetItem = null;
    if (M.on) M.left = Math.min(M.left + mt, c.magnetMaxFrac * mt);
    else { M.on = true; M.left = mt; M.t = 0; }
    M.dur = M.left;                                            // the HUD bar drains from full again
    this.stats.magnets++;
    this._emit('magnetOn', { x: it.x, y: it.y, dur: M.left });
  };

  World.prototype._magnetOff = function () {
    var M = this.magnet;
    M.on = false; M.left = 0;
    // pulled coins are let go: they fall on a ballistic arc to a safe resting spot
    for (var i = 0; i < this.coins.length; i++) {
      var n = this.coins[i];
      if (n.state === 'pull') this._launch(n, n.z, n.vz, n.vx, n.vy);
    }
    this._emit('magnetOff');
  };

  World.prototype._updateMagnet = function (dt) {
    var c = this.cfg, it = this.magnetItem, M = this.magnet;
    if (it) {
      it.age += dt;
      if (it.state === 'drop') {
        it.vz -= c.coinG * dt; it.z += it.vz * dt;
        if (it.z <= 0) {
          var nv = -it.vz * c.magnetBounce;
          it.z = 0;
          if (it._b < 1 && nv > c.bounceMinV) { it._b++; it.vz = nv; }
          else { it.vz = 0; it.state = 'ground'; it._gt = 0; }
        }
      } else {
        it._gt += dt;
        it.z = (c.magnetHover + c.magnetBob * Math.sin(TAU * c.magnetBobHz * it._gt)) * (1 - Math.exp(-it._gt / 0.3));
      }
      if (it.age >= it.life) {
        this.magnetItem = null;
        this.stats.magnetsMissed++;
        this._emit('magnetGone', { x: it.x, y: it.y });
      }
    }
    if (M.on) {
      M.t += dt; M.left -= dt;
      if (M.left <= 0) this._magnetOff();
    }
  };

  /* ---------------- melon ---------------- */
  World.prototype._updateMelon = function (dt) {
    var c = this.cfg, m = this.melon;
    if (m) {
      m.age += dt;
      if (m.vz !== 0 || m.z > 0) {
        m.z += m.vz * dt - 0.5 * c.g * dt * dt; m.vz -= c.g * dt;
        if (m.z <= 0) { m.z = 0; m.vz = 0; }
      }
      if (m.age >= m.life) this.melon = null;
      return;
    }
    this._melonT -= dt;
    if (this._melonT > 0) return;
    this._melonT = this.rng.range(this.diff.melonEvery[0], this.diff.melonEvery[1]);
    if (this.hearts >= this.maxHearts) return;
    var s = this._findSpot();
    if (!s) return;
    this.melon = { x: s.x, y: s.y, z: 0, vz: 200, prevX: s.x, prevY: s.y, prevZ: 0, age: 0, life: c.melonLife };
    this._emit('melonPop', { x: s.x, y: s.y });
  };

  /* ---------------- tumbleweeds ---------------- */
  World.prototype._spawnTumbles = function (dt) {
    if (this._tumblesLeft <= 0) return;
    this._tumbleTimer -= dt;
    if (this._tumbleTimer > 0) return;
    this._tumbleTimer = this.cfg.tumbleGap;
    this._spawnTumble();
  };

  /* Enter from an ARENA edge, far from Dango. Returns the tumble (tests use it). */
  World.prototype._spawnTumble = function () {
    var c = this.cfg, r = this.crng, T = this.dango, best = null, bestD = -1, R = c.tumbleR;
    for (var i = 0; i < 12; i++) {
      var edge = r.int(0, 3), x, y, nx = 0, ny = 0;
      if (edge === 0) { x = ARENA.x + R; y = r.range(ARENA.y + 60, ARENA.y + ARENA.h - 40); nx = 1; }
      else if (edge === 1) { x = ARENA.x + ARENA.w - R; y = r.range(ARENA.y + 60, ARENA.y + ARENA.h - 40); nx = -1; }
      else if (edge === 2) { y = ARENA.y + R; x = r.range(ARENA.x + 60, ARENA.x + ARENA.w - 60); ny = 1; }
      else { y = ARENA.y + ARENA.h - R; x = r.range(ARENA.x + 60, ARENA.x + ARENA.w - 60); ny = -1; }
      if (!this._clearOfObstacles(x + nx * 60, y + ny * 60, R + 10) || !this._clearOfObstacles(x, y, R + 10)) continue;
      var d = hyp(x - T.x, y - T.y);
      if (d > bestD) { bestD = d; best = { x: x, y: y, nx: nx, ny: ny }; }
      if (d >= c.tumbleSpawnMin && i >= 3) break;
    }
    if (!best) best = { x: ARENA.x + R, y: ARENA.y + 100, nx: 1, ny: 0 };
    var k = {
      id: ++this._cid, x: best.x, y: best.y, z: 0, prevX: best.x, prevY: best.y, prevZ: 0, vx: 0, vy: 0, vz: 0,
      state: 'enter', stateT: 0, walk: 0, squash: 0, r: R, roll: 0, prevRoll: 0,
      _nx: best.nx, _ny: best.ny, _ph: r.range(0, TAU), _modeT: 0, _wx: 0, _wy: 0, _side: 0, _sv: 0, _spd: 0,
      _rdir: best.nx < 0 ? -1 : 1, _hd: null, _hopCool: 0, _half: 0
    };
    this.tumbles.push(k);
    this._tumblesLeft--;
    this._emit('tumbleIn', { id: k.id });
    return k;
  };

  World.prototype._newMode = function (k) {
    var c = this.cfg, r = this.crng;
    if (r.chance(this.diff.chaseFrac)) { k.state = 'chase'; k._modeT = r.range(c.chaseTime[0], c.chaseTime[1]); }
    else { k.state = 'wander'; k._modeT = r.range(c.wanderTime[0], c.wanderTime[1]); this._wanderTarget(k); }
    k.stateT = 0;
  };

  /* Pick a wander destination off obstacles; `away` (px) = keep it at least that far from Dango. */
  World.prototype._wanderTarget = function (k, away) {
    var r = this.crng, T = this.dango;
    for (var i = 0; i < 30; i++) {
      var x = r.range(ARENA.x + 40, ARENA.x + ARENA.w - 40), y = r.range(ARENA.y + 40, ARENA.y + ARENA.h - 30);
      if (away && i < 24 && hyp(x - T.x, y - T.y) < away) continue;
      if (this._clearOfObstacles(x, y, k.r + 12)) { k._wx = x; k._wy = y; return; }
    }
    k._wx = this.dango.x; k._wy = this.dango.y;
  };

  /* A little hop (only from the ground, with a cooldown unless forced). */
  World.prototype._tumbleHop = function (k, force, mult) {
    var c = this.cfg;
    if (k.z > 0 || k.vz > 0 || (!force && k._hopCool > 0)) return false;
    k.vz = this.crng.range(c.tumbleHopV[0], c.tumbleHopV[1]) * (mult || 1);
    k._hopCool = c.tumbleHopCool;
    this._emit('tumbleHop', { id: k.id, x: k.x, y: k.y });
    return true;
  };

  /* Squash & stretch: a damped spring s'' = ω²(s_rest − s) − 2ζω s', with s_rest from the speed change
   * (speeding up stretches tall, braking squashes wide) and kicks from landings / every half turn. */
  World.prototype._squash = function (k, dt, kick) {
    var c = this.cfg, w = TAU * c.squashHz;
    var spd = hyp(k.vx, k.vy), dv = (spd - k._spd) / dt;
    k._spd = spd;
    var rest = clamp(dv / c.tumbleAccel, -1, 1) * c.squashGain;
    k._sv -= kick;
    k._sv += (w * w * (rest - k.squash) - 2 * c.squashDamp * w * k._sv) * dt;   // semi-implicit Euler
    k.squash += k._sv * dt;
    if (k.squash > 1) { k.squash = 1; if (k._sv > 0) k._sv = 0; }
    if (k.squash < -1) { k.squash = -1; if (k._sv < 0) k._sv = 0; }
  };

  World.prototype._updateTumbles = function (dt) {
    var c = this.cfg, T = this.dango, sp = this.tumbleSpeed, i, j;
    for (i = 0; i < this.tumbles.length; i++) {
      var k = this.tumbles[i], wx = 0, wy = 0, acc = c.tumbleAccel, dir, kick = 0;
      k.stateT += dt;
      if (k._hopCool > 0) k._hopCool -= dt;
      switch (k.state) {
        case 'enter':
          wx = k._nx * sp; wy = k._ny * sp;
          if (k.stateT >= c.tumbleEnterTime) {
            k.state = 'wander'; k._modeT = this.crng.range(1, 2); k.stateT = 0; this._wanderTarget(k);
            this._tumbleHop(k, true);                          // plops into the field
          }
          break;
        case 'dizzy':
          k.vx *= Math.exp(-c.tumbleFriction * dt); k.vy *= Math.exp(-c.tumbleFriction * dt);
          acc = 0;
          if (this.phase === 'playing' && k.stateT >= c.dizzyTime) {
            // a satisfied grumpy tumble: always one wander spell after a bump before it may chase again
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
          dir = steerAround(k, tx, ty, k.r, c.steerPadTumble, this.obstacles);
          // a little sideways weave perpendicular to the heading
          var wob = c.wobble * Math.sin(TAU * c.wobbleHz * k.stateT + k._ph);
          var px = -dir.y, py = dir.x, ex = dir.x + px * wob, ey = dir.y + py * wob, el = hyp(ex, ey) || 1;
          wx = ex / el * s; wy = ey / el * s;
          break;
      }
      // separation from the other tumbles (soft, in the wanted velocity)
      if (k.state !== 'dizzy') {
        for (j = 0; j < this.tumbles.length; j++) {
          if (j === i) continue;
          var o = this.tumbles[j], dx = k.x - o.x, dy = k.y - o.y, d = hyp(dx, dy);
          if (d < c.tumbleSepDist && d > 1e-6) { var f = (1 - d / c.tumbleSepDist) * sp * 1.2; wx += dx / d * f; wy += dy / d * f; }
        }
      }
      if (acc > 0 && k.z <= 0) approach(k, wx, wy, acc, dt);   // no grip in the air
      this._capTumble(k);
      // sharp turn → hop (the smoothed heading cannot follow)
      var vm = hyp(k.vx, k.vy);
      if (k.state !== 'dizzy' && vm > c.turnMinFrac * sp) {
        var hd = Math.atan2(k.vy, k.vx);
        if (k._hd === null) k._hd = hd;
        var dh = wrapAngle(hd - k._hd);
        if (Math.abs(dh) > c.turnHop) { this._tumbleHop(k); k._hd = hd; }
        else k._hd += dh * Math.min(1, c.turnEase * dt);
      }
      var ox = k.x, oy = k.y;
      k.x += k.vx * dt; k.y += k.vy * dt;
      if (collide(k, k.r, this.obstacles, c.tumbleBounce, c.tumbleBumpV) > c.tumbleBumpV) this._tumbleHop(k, false, c.tumbleBumpHop);
      clampArena(k, k.r);
      // vertical: a gravity hop; landing kicks the squash spring
      if (k.z > 0 || k.vz > 0) {
        k.vz -= c.tumbleG * dt; k.z += k.vz * dt;
        if (k.z <= 0) {
          kick += c.squashLand * Math.min(1.5, -k.vz / ((c.tumbleHopV[0] + c.tumbleHopV[1]) / 2));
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
    this._separateTumbles(2, true);
  };

  /* Hard separation (no overlapping tumbles): a few relaxation passes, each re-collided with the props.
   * With `bump`, two tumbles running into each other bounce apart (restitution) and hop. */
  World.prototype._separateTumbles = function (passes, bump) {
    var c = this.cfg;
    for (var pass = 0; pass < passes; pass++) {
      for (var i = 0; i < this.tumbles.length; i++) for (var j = i + 1; j < this.tumbles.length; j++) {
        var a = this.tumbles[i], b = this.tumbles[j], ddx = b.x - a.x, ddy = b.y - a.y, dd = hyp(ddx, ddy), mn = a.r + b.r;
        if (dd < mn) {
          var ux = dd > 1e-6 ? ddx / dd : 1, uy = dd > 1e-6 ? ddy / dd : 0, push = (mn - dd) / 2;
          a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push;
          var rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;          // < 0: closing
          if (rel < 0) {
            var e = bump && -rel > c.tumbleBumpV ? c.tumbleBounce : 0, imp = -(1 + e) * rel / 2;
            a.vx -= imp * ux; a.vy -= imp * uy; b.vx += imp * ux; b.vy += imp * uy;
            this._capTumble(a); this._capTumble(b);
            if (e > 0) { this._tumbleHop(a, false, c.tumbleBumpHop); this._tumbleHop(b, false, c.tumbleBumpHop); }
          }
          collide(a, a.r, this.obstacles); collide(b, b.r, this.obstacles); clampArena(a, a.r); clampArena(b, b.r);
        }
      }
    }
  };

  World.prototype._capTumble = function (k) {
    var cap = k.state === 'dizzy' ? this.cfg.tumbleKnock : this.tumbleSpeed, v = hyp(k.vx, k.vy);
    if (v > cap) { k.vx *= cap / v; k.vy *= cap / v; }
  };

  World.prototype._pinches = function () {
    var c = this.cfg, T = this.dango, nudged = false;
    for (var i = 0; i < this.tumbles.length; i++) {
      var k = this.tumbles[i], dx = T.x - k.x, dy = T.y - k.y, d = hyp(dx, dy), touch = T.r + k.r;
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
        this._setDangoState('hurt');
        T.vx = ux * c.knockBack; T.vy = uy * c.knockBack;
        k.vx = -ux * c.tumbleKnock; k.vy = -uy * c.tumbleKnock;
        this._tumbleHop(k, true, c.tumbleBumpHop);             // boing: it bounces off the carpet
        this._endCombo();
        this._emit('pinch', { x: mx, y: my, hearts: this.hearts });
        if (this.hearts <= 0) { this._gameOver(); return; }
      } else if (d > 1e-6 && (!harmful || this.invulnT > 0)) {
        // no bump possible (safe blink / dizzy / entering / harmless wander): nudge the tumble out, no overlap
        var p = touch - d;
        k.x -= dx / d * p; k.y -= dy / d * p;
        collide(k, k.r, this.obstacles); clampArena(k, k.r);
        nudged = true;
      }
    }
    if (nudged) this._separateTumbles(1);                    // a nudge must not push one tumble into another
  };

  World.prototype._gameOver = function () {
    this.phase = 'over'; this.phaseT = 0;
    this.hearts = 0;
    this.comboT = 0;
    this.target = null;
    this._setDangoState('sleep');
    // the tumbles doze off too, a little away from the napping panda (never on top of him)
    for (var i = 0; i < this.tumbles.length; i++) {
      var k = this.tumbles[i], dx = k.x - this.dango.x, dy = k.y - this.dango.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
      if (d < 80) { var nx = this.dango.x + dx / d * 80, ny = this.dango.y + dy / d * 80; k.x = nx; k.y = Math.max(ARENA.y, Math.min(ARENA.y + ARENA.h, ny)); }
      k.vx = 0; k.vy = 0; k.z = 0; k.vz = 0; k.state = 'dizzy'; k.stateT = 0;
    }
    this._separateTumbles(4);
    for (var m = 0; m < this.tumbles.length; m++) { var q = this.tumbles[m]; q.prevX = q.x; q.prevY = q.y; q.prevZ = q.z; }
    this._emit('gameOver', { score: this.score });
  };

  /* ---------------- state snapshot ---------------- */
  World.prototype.getState = function () {
    var self = this;
    var s = {
      t: self.t, level: self.level, zone: self.zone, loop: self.loop, phase: self.phase, phaseT: self.phaseT,
      score: self.score, hearts: self.hearts, maxHearts: self.maxHearts, got: self.got, goal: self.goal,
      combo: self.combo, comboT: self.comboT, comboWindow: self.comboWindow, invulnT: self.invulnT,
      difficulty: self.difficulty, tumbleSpeed: self.tumbleSpeed,
      dango: self.dango, tumbles: self.tumbles, coins: self.coins, melon: self.melon,
      toMagnet: self.toMagnet, magnetEvery: self.cfg.magnetEvery, magnet: self.magnet, magnetItem: self.magnetItem,
      maker: self.maker, stats: self.stats, obstacles: self.obstacles, target: self.target, axis: self.axis
    };
    return JSON.parse(JSON.stringify(s, function (k, v) { return k.charAt(0) === '_' ? undefined : v; }));
  };

  /* ---------------- exports ---------------- */
  POM.CONFIG = CONFIG;
  POM.DIFFICULTY = DIFFICULTY;
  POM.LEVELS = LEVELS;
  POM.ARENA = ARENA;
  POM.MAKER = MAKER;
  POM.MAKER_COLLIDER = MAKER_COLLIDER;
  POM.SPOUT = SPOUT;
  POM.SPAWN = SPAWN;
  POM.PROP_COLLIDERS = PROP_COLLIDERS;
  POM.ZONES = ZONES;
  POM.SEASONS = ZONES;                    // old name kept for code that still reads it
  POM.buildObstacles = buildObstacles;
  POM.steerAround = steerAround;
  POM.ballistic = { z: ballZ, vz: ballVz, time: ballTime, rise: ballRise, vzFor: ballVzFor };
  POM.World = World;
})(window.POM = window.POM || {});
