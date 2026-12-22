/* Suki's Cupcake Reef — SR.World: the headless, deterministic game simulation (DESIGN §5.1)
 *
 *   var w = new SR.World({ seed: 1, difficulty: 'normal', level: 0 });
 *   w.move(-1); w.jump();                 // input
 *   w.update(dt);                         // fixed 1/120 s sub-steps inside; w.alpha = leftover fraction
 *   w.drainEvents();                      // [{type:'cake', …}, {type:'magnet', on:true, dur:7}, …]
 *   w.giveMagnet();                       // debug: start a magnet as if one was picked up (SR.debug.giveMagnet)
 *
 * World units ("u"): 1 u = one lane width, seconds, y grows UP from the sandy path. Lanes x = −1, 0, +1.
 * s = distance along the path, dist = how far Suki has swum, z = s − dist (Suki at z = 0).
 * No pixels in here: the renderer projects (x, y, z). Every moving thing keeps prev* values (saved at the
 * start of each sub-step) so the renderer can lerp with `alpha`: hero prevX/prevY/prevRun, objects
 * prevX/prevY/prevZ/prevS/prevRot.
 *
 * A DAY ON THE REEF. Each level is a time of day (zone 0 Rosy Dawn, 1 Sunny Noon, 2 Golden Sunset, 3 Glowing Night;
 * a new loop = the next day, dawning a bit faster). The light is AMBIENCE only now (the fork's visibility twist is gone):
 *   world.light   0..1   ambient brightness (renderer: darkness overlay alpha = 1 − light): dawn 0.85 → 1, noon 1,
 *                        sunset 0.95 → 0.72, night 0.6 (cosy, never scary)
 *   world.vis     u      constant 36 in every zone (= the renderer's draw distance; kept so renderer/bot/sims work)
 *   world.lantern 0..1   Suki's pearl head-lamp (0 by day, lit in the sunset at `lanternAt`, 1 at night)
 *   world.tod     0..4   continuous time of day = zone + progress (wraps to 0 at a new day)
 * CONFIG.zones[z].light / vis / lantern are [start, end] pairs interpolated by level progress with smoothstep
 * (the lantern over `lanternRamp` of the sunset only); for the first `lightBlend` s of a level they ease from the
 * previous level's end values. Events `lantern {on}` as in the fork.
 *
 * THE TWIST — the MAGNET power-up (kind 'magnet'). One reaches Suki every `magnetEvery` [18, 25] s of play (the first
 * one `magnetFirst` [8, 12] s into the run), spawned ≈ 30 u ahead in a lane free of obstacles for ±3 u, never in a
 * log / pufferfish row, never while a magnet would still be active when it arrives. Pickup → world.magnet =
 * {t (s left), dur, warn (t ≤ magnetWarn)}, events `magnetGet {o, x, y, z}` + `magnet {on:true, dur}` (a second
 * pickup refreshes t and emits `magnet {on:true, dur, refresh:true}`), `magnet {on:false}` when t runs out.
 * While active every live cake with −0.5 < z < magnetReach in ANY lane becomes `pulled` and is steered (velocity
 * steering in the world frame, see _pullCake) toward Suki's centre (hero.x, hero.y + cakeY, z = 0); once pulled it
 * stays pulled, ignores the "missed" rule and is caught within `magnetCatch` (event `cake {…, pulled:true}`).
 *
 * CONFIG (units → why):
 *   step 1/120 s ............ fixed sub-step: the lane spring (ω·dt = 0.22), the hop and the magnet steering are exact & stable
 *   stride 1.1 u ............ one full 4-frame flipper-kick cycle (hero.run += speed·dt/stride) — flippers don't skate
 *   laneOmega 26 rad/s, laneZeta 0.85 … spring toward the target lane: 1 lane in ≈ 0.15 s, overshoot < 0.001 u
 *   queueAt 0.35 u .......... a move while |x − lane| > this is queued (one slot) → quick double swipes work
 *   tiltMax 0.3 rad, tiltRate 18 /s … lean = clamp(vx/8, −1, 1)·0.3, eased so it never snaps
 *   jumpV 5.25 u/s, g 13.125 u/s² … the floaty SWIM-HOP (water: lower "gravity"): apex v²/2g = 1.05 u (clears a log
 *                             0.42 u by 0.6), airtime 2v/g = 0.80 s (fork: 0.65 s). g is also the pufferfish / knocked-
 *                             object gravity, so everything in the water is equally floaty
 *   jumpVexp 0.35, hang 0.2, hangV 1 u/s … only matter if a zone ever gets gk ≠ 1 (kept from the fork)
 *   jumpBuffer 0.15 s ....... a hop pressed just before landing still fires (kids press early)
 *   squashDecay 7 /s, stretchDecay 8 /s … renderer squash/stretch envelopes (0..1)
 *   accel 2.6 /s ............ speed eases toward its target (stumble slow-down reads in ≈ 0.3 s)
 *   chapterRamp 0.08 ........ +8 % speed by the end of a level; zoneSpeedK 0.06 per zone, loopSpeedK 0.1 per loop,
 *                             × zones[z].speedK (1, 1, 1, 0.95: the fork's darkness slow-downs are gone; night keeps a
 *                             5 % breather because it has the densest pattern mix)
 *   stumbleSlow 0.55 ........ speed factor while stumbling (stumble 0.6 s after a bump)
 *   invuln 1.6 s ............ blink time after a bump (long enough to get past the row you hit)
 *   spawnAhead 34 u ......... rows are generated this far ahead (the renderer shows z ≤ 36)
 *   removeBehind −3 u ....... objects behind this are dropped (arrays stay ≈ 20–40 long)
 *   maxSpeed 13 u/s ......... cap for late loops
 *   visReact 0.45 s, visPad 2 u … the fork's sight-fairness cap (vis ≥ speed·(react + visReact) + visPad); with vis 36
 *                             it is ≥ 18.9 u/s, i.e. never binding — kept harmlessly so a darker zone could return
 *   lightBlend 3 s .......... light/vis/lantern ease from the previous level's end values
 *   lanternAt 0.5, lanternRamp [0.5, 0.68] … sunset progress where the head-lamp is lit and eases to full
 *   heroHalfW 0.28 u, heroH 0.7 u, hitZPad 0.15 u (playtest 2026-12-22; log top 0.36 u) … collision box (a high pufferfish can pass over Suki)
 *   ballSpeed 1.2–1.8 u/s ... pufferfish sideways drift (+10 % per zone after 2); ballWake 1.5–3 s (wakes when z < speed·wake)
 *   ballV 2.35 u/s, ballKick 1.2, ballRest 0.6 … bounce under the water g: wakes with a hop (1.2·ballV = 0.30 u),
 *                             restitution 0.6, never below ballV → steady hop 0.21 u (same heights as the fork, slower
 *                             0.36 s rhythm): jumpable in every phase, never passable underneath
 *   goal {easy 410, normal 530, hard 640} u … ≈ 65–78 s per level (×1.1 per loop)
 *   difficulty.*: hearts, speed (u/s), react (s: row gap ≥ speed·(react + 0.5·airtime) + 2.5 u), magnetDur (s)
 *   zones[z]: gk (1), speedK, light/vis/lantern [start, end], patterns {name: weight}, gapK (multiplies the row gap)
 *   magnetEvery [18, 25] s, magnetFirst [8, 12] s … play time between magnets reaching Suki (> the longest magnetDur 9 s,
 *                             so one never arrives while another is active)
 *   magnetSpawnZ 30 u ....... spawned this far ahead (≈ 4–5 s of warning, inside the generated track so lane checks are exact)
 *   magnetSafe 3 u .......... no tower/log in the magnet's lane within ±3 u, no log in any lane within ±1.5 u, no
 *                             pufferfish row within ±4 u, no cake in that lane within ±1.2 u
 *   magnetAfter 1.2 s ....... …and no tower/log in that lane for speed·1.2 s AFTER it either: grabbing the magnet never
 *                             means an instant dodge (a 6-year-old swipes in ≈ 0.7–1 s)
 *   magnetWarn 1.5 s ........ world.magnet.warn in the last 1.5 s (HUD ring blinks, 3 ticks)
 *   magnetReach 9 u ......... pull range ahead (≈ 1.3 s of path at Normal; the whole visible cake row "comes alive")
 *   magnetCatch 0.35 u ...... 3D catch radius around Suki's centre
 *   magnetClose [6, 18] u/s, magnetCloseK 3 /s … desired closing speed = min(18, 6 + 3·d): fast from far, slowing near
 *                             Suki so the last bit can still turn (turn radius v²/a ≈ 0.8 u at 7 u/s) → arrives ≤ 0.8 s
 *   magnetAccel 60 u/s², magnetSpeedAdd 10 u/s … steering acceleration cap and world-frame speed cap (speed + 10):
 *                             a believable "tug", no teleport (≤ 0.2 u per sub-step)
 *   magnetGain 12 /s ........ how quickly the velocity turns toward the desired one (under the accel cap)
 *   magnetSwirl 1.5 u/s, magnetLift 2.2 u/s (playtest 2026-12-22: fewer cakes pulled through towers) … sideways swirl (outward first, fading inside 3 u) and a small upward arc
 *                             (fading inside 1–5 u) so the paths curve in like a whirlpool, not straight lines
 */
(function (SR) {
  'use strict';
  var M = Math;

  var CONFIG = {
    step: 1 / 120,
    stride: 1.1,
    laneOmega: 26, laneZeta: 0.85, queueAt: 0.35,
    tiltMax: 0.3, tiltRate: 18,
    jumpV: 5.25, g: 13.125, jumpVexp: 0.35, hang: 0.2, hangV: 1.0, jumpBuffer: 0.15,
    squashDecay: 7, stretchDecay: 8,
    accel: 2.6, chapterRamp: 0.08, zoneSpeedK: 0.06, loopSpeedK: 0.1, stumbleSlow: 0.55,
    stumble: 0.6, invuln: 1.6, ouchT: 0.8, happyT: 1.2,
    spawnAhead: 34, removeBehind: -3, firstRow: 16,
    maxSpeed: 13,
    visReact: 0.45, visPad: 2,
    lightBlend: 3, lanternAt: 0.5, lanternRamp: [0.5, 0.68],
    heroHalfW: 0.28, heroH: 0.7, hitZPad: 0.15,
    cakePoints: 10, comboEvery: 10, levelBonus: 100,
    ballSpeed: [1.2, 1.8], ballWake: [1.5, 3.0], ballV: 2.35, ballKick: 1.2, ballRest: 0.6,
    goal: { easy: 410, normal: 530, hard: 640 },
    magnetEvery: [18, 25], magnetFirst: [8, 12], magnetSpawnZ: 30, magnetSafe: 3, magnetAfter: 1.2, magnetWarn: 1.5,
    magnetReach: 9, magnetCatch: 0.35, magnetClose: [6, 18], magnetCloseK: 3,
    magnetAccel: 60, magnetSpeedAdd: 10, magnetGain: 12, magnetSwirl: 1.5, magnetLift: 2.2,
    difficulty: {
      easy:   { hearts: 6, speed: 5.5, react: 1.35, magnetDur: 9 },
      normal: { hearts: 3, speed: 7.0, react: 0.8,  magnetDur: 7 },
      hard:   { hearts: 3, speed: 8.4, react: 0.62, magnetDur: 6 }
    },
    zones: [
      // 0 Rosy Dawn: towers + cakes (+ the magnet) only (no tower2: two-tower rows were most of kids' first-level hits)
      { gk: 1, speedK: 1.0,  light: [0.85, 1.0], vis: [36, 36], lantern: [0, 0],
        patterns: { tower1: 5, tower2: 0, cakeLine: 3, cakeZig: 2 }, gapK: 1.35 },
      // 1 Sunny Noon: barnacle logs to swim-hop
      { gk: 1, speedK: 1.0,  light: [1.0, 1.0],  vis: [36, 36], lantern: [0, 0],
        patterns: { tower1: 3, tower2: 2, blocks1: 3, blocks3: 1, cakeLine: 2, cakeArc: 2, cakeZig: 1 }, gapK: 1.15 },
      // 2 Golden Sunset: warmer and dimmer, the head-lamp is lit at progress 0.5; pufferfish arrive
      { gk: 1, speedK: 1.0,  light: [0.95, 0.72], vis: [36, 36], lantern: [0, 1],
        patterns: { tower1: 3, tower2: 2, blocks1: 2, blocks3: 1, ball: 2, cakeLine: 2, cakeArc: 2, cakeZig: 1 }, gapK: 1.2 },
      // 3 Glowing Night: cosy glow, everything mixed, a little roomier and 5 % slower
      { gk: 1, speedK: 0.95, light: [0.6, 0.6],  vis: [36, 36], lantern: [1, 1],
        patterns: { tower1: 3, tower2: 3, blocks1: 2, blocks3: 2, ball: 2, cakeLine: 2, cakeArc: 2, cakeZig: 2 }, gapK: 1.25 }
    ],
    // collision sizes: h = top height (ball: 2r, measured from ball.y), w = half-width, d = half-depth (u)
    // kinds: tower = coral tower / sponge stack, blocks = barnacle log, ball = pufferfish, cake, magnet (box like a cake)
    kinds: {
      tower:  { h: 1.6,  w: 0.34, d: 0.3 },
      blocks: { h: 0.36, w: 0.44, d: 0.18 },   // collision top a little under the art (0.42): kinder log jumps (playtest 2026-12-22)
      ball:   { h: 0.62, w: 0.28, d: 0.28, r: 0.31 },
      cake:   { h: 0.3,  w: 0.22, d: 0.2 },
      magnet: { h: 0.3,  w: 0.22, d: 0.2 }
    },
    cakeY: 0.35            // a resting cake (and the magnet) floats at Suki's middle height
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function sgn(v) { return v > 0 ? 1 : v < 0 ? -1 : 0; }
  function smooth(p) { p = clamp(p, 0, 1); return p * p * (3 - 2 * p); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  // ------------------------------------------------------------------ jump physics (shared by hero, arcs, tests)
  function jumpVFor(gk) { return CONFIG.jumpV * M.pow(gk, CONFIG.jumpVexp); }
  function hangFor(gk) { return CONFIG.hang * clamp((1 - gk) / 0.3, 0, 1); }
  /** one exact-ish sub-step of a jump: st {y, vy}, g (u/s²), hk (hang 0..hang) */
  function airStep(st, g, hk, dt) {
    var ge = g;
    if (hk > 0 && M.abs(st.vy) < CONFIG.hangV) { var u = st.vy / CONFIG.hangV; ge = g * (1 - hk * (1 - u * u)); }
    st.y += st.vy * dt - 0.5 * ge * dt * dt;
    st.vy -= ge * dt;
  }
  var profiles = {};
  /** the jump path at gravity multiplier gk: {gk, jumpV, g, apex (u), air (s), ys[] per step, step} */
  function jumpProfile(gk) {
    var key = gk.toFixed(4) + '|' + CONFIG.jumpV + '|' + CONFIG.g + '|' + CONFIG.jumpVexp + '|' + CONFIG.hang;
    if (profiles[key]) return profiles[key];
    var dt = CONFIG.step, v = jumpVFor(gk), g = CONFIG.g * gk, hk = hangFor(gk);
    var st = { y: 0, vy: v }, ys = [0], apex = 0, n = 0;
    while (n < 2000) {
      airStep(st, g, hk, dt); n++;
      if (st.y <= 0) { ys.push(0); break; }
      ys.push(st.y); if (st.y > apex) apex = st.y;
    }
    return (profiles[key] = { gk: gk, jumpV: v, g: g, apex: apex, air: n * dt, ys: ys, step: dt });
  }
  /** height of the jump path t s after take-off (linear between sub-steps) */
  function pathY(p, t) {
    var f = t / p.step, i = M.floor(f);
    if (i < 0 || i >= p.ys.length - 1) return 0;
    return p.ys[i] + (p.ys[i + 1] - p.ys[i]) * (f - i);
  }

  /** light/vis/lantern of zone z at level progress p (no blend): {light, vis, lantern} */
  function lightCurve(z, p) {
    var Z = CONFIG.zones[z], s = smooth(p), R = CONFIG.lanternRamp;
    return {
      light: lerp(Z.light[0], Z.light[1], s),
      vis: lerp(Z.vis[0], Z.vis[1], s),
      lantern: lerp(Z.lantern[0], Z.lantern[1], Z.lantern[0] === Z.lantern[1] ? 0 : smooth((p - R[0]) / (R[1] - R[0])))
    };
  }
  /** the smallest vis anywhere in the day (36 now) */
  function minVis() {
    var v = 1e9;
    for (var i = 0; i < CONFIG.zones.length; i++) v = M.min(v, CONFIG.zones[i].vis[0], CONFIG.zones[i].vis[1]);
    return v;
  }

  function World(opts) { this.reset(opts); }
  World.CONFIG = CONFIG;
  World.jumpProfile = jumpProfile;
  World.pathY = pathY;
  World.lightCurve = lightCurve;

  World.prototype.reset = function (opts) {
    opts = opts || {};
    var C = CONFIG;
    this.opts = opts;
    this.seed = opts.seed === undefined || opts.seed === null ? 1 : opts.seed;
    this.difficulty = C.difficulty[opts.difficulty] ? opts.difficulty : 'normal';
    this.D = C.difficulty[this.difficulty];
    this.rng = new SR.RNG(this.seed);
    this.trackRng = this.rng.fork('track');
    this.fxRng = this.rng.fork('fx');
    this.magRng = this.rng.fork('magnet');      // own stream: magnets never change the generated rows
    this.time = 0; this.phase = 'play'; this.acc = 0; this.alpha = 0;
    this.level = 0; this.zone = 0; this.loop = 0;
    this.dist = 0; this.levelDist = 0; this.levelT = 0;
    this.goal = this._goalFor(0); this.progress = 0; this.endS = this.goal; this.startS = 0;
    this.speed = this.D.speed * 0.45; this.overV = 0;
    this.score = 0; this.cakes = 0;
    this.maxHearts = this.D.hearts; this.hearts = this.maxHearts;
    this.combo = 0; this.maxCombo = 0;
    this.gk = C.zones[0].gk;
    this._applyGravity();
    this.hero = { lane: 0, x: 0, prevX: 0, vx: 0, y: 0, prevY: 0, vy: 0, onGround: true,
      tilt: 0, squash: 0, stretch: 0, mood: 'run', moodT: 0, invuln: 0, stumbleT: 0, run: 0, prevRun: 0,
      queued: 0, buffer: 0, airT: 0, apexY: 0, jg: this.g, jv: this.jumpV, jk: 0 };
    this.objects = [];
    this.events = [];
    this.stats = { cakes: 0, jumps: 0, lanes: 0, bumps: 0, levels: 0, dist: 0, time: 0, maxAir: 0, maxApex: 0, magnets: 0, pulled: 0 };
    this.magnet = null;                          // null or {t (s left), dur, warn}
    this.playT = 0;                              // seconds of play (phase 'play'), drives the magnet cadence
    this._magNext = this.magRng.range(C.magnetFirst[0], C.magnetFirst[1]);
    this._id = 0;
    this.rowLog = opts.recordRows ? [] : null;
    this.magLog = opts.recordRows ? [] : null;
    this._gen = { nextS: C.firstRow, lastObstS: -1e9, lastLowS: -1e9, lastLowAll: false, lastCakeEnd: -1e9, lastFree: null, variant: 0, lastAir: 0 };
    if (opts.level) this._setLevel(opts.level | 0, false);
    this._snapLight(); this._lanternOn = this._lanternShould();
    this._fill();
  };

  World.prototype._goalFor = function (level) {
    return CONFIG.goal[this.difficulty] * (1 + 0.1 * M.floor(level / 4));
  };
  World.prototype.setLayout = function () { /* no pixels in the world (shared main.js calls this) */ };

  // ------------------------------------------------------------------ gravity (gk = 1 everywhere; kept for the jump code)
  World.prototype._applyGravity = function () {
    this.g = CONFIG.g * this.gk;
    this.jumpV = jumpVFor(this.gk);
  };

  // ------------------------------------------------------------------ the light of the day (ambience)
  World.prototype._snapLight = function () {
    var c = lightCurve(this.zone, this.progress);
    this.light = c.light; this.vis = c.vis; this.lantern = c.lantern;
    this._from = { light: c.light, vis: c.vis, lantern: c.lantern };
    this.levelT = CONFIG.lightBlend;
    this.tod = this.zone + this.progress;
  };
  World.prototype._updateLight = function () {
    var c = lightCurve(this.zone, this.progress), f = this._from;
    var k = this.levelT >= CONFIG.lightBlend ? 1 : smooth(this.levelT / CONFIG.lightBlend);
    this.light = lerp(f.light, c.light, k); this.vis = lerp(f.vis, c.vis, k); this.lantern = lerp(f.lantern, c.lantern, k);
    this.tod = this.zone + this.progress;
    var on = this._lanternShould();
    if (on !== this._lanternOn) { this._lanternOn = on; this.events.push({ type: 'lantern', on: on }); }
  };
  World.prototype._lanternShould = function () {
    return this.zone === 3 || (this.zone === 2 && this.progress >= CONFIG.lanternAt);
  };
  /** the fork's sight-fairness speed cap; with vis = 36 it is ≥ 18.9 u/s (never binding, kept harmlessly) */
  World.prototype._visCap = function () {
    var C = CONFIG;
    return (minVis() - C.visPad) / (this.D.react + C.visReact);
  };

  // ------------------------------------------------------------------ input
  World.prototype._applyMove = function (dir) {
    var h = this.hero, to = clamp(h.lane + dir, -1, 1);
    if (to === h.lane) return false;
    var from = h.lane;
    h.lane = to; this.stats.lanes++;
    this.events.push({ type: 'lane', from: from, to: to });
    return true;
  };
  /** dir −1 (left) / +1 (right). Queued (one slot) while a lane change is still in progress. */
  World.prototype.move = function (dir) {
    if (this.phase !== 'play') return false;
    dir = sgn(dir); if (!dir) return false;
    var h = this.hero, off = h.lane - h.x;
    if (M.abs(off) > CONFIG.queueAt) {
      if (sgn(off) === -dir) { h.queued = 0; return this._applyMove(dir); }   // a swipe back reverses at once
      h.queued = dir; return true;
    }
    return this._applyMove(dir);
  };
  World.prototype.jump = function () {
    if (this.phase !== 'play') return false;
    var h = this.hero;
    if (h.onGround) { this._doJump(); return true; }
    h.buffer = CONFIG.jumpBuffer; return false;
  };
  World.prototype._doJump = function () {
    var h = this.hero;
    h.jg = this.g; h.jv = this.jumpV; h.jk = hangFor(this.gk);       // the hop keeps its take-off gravity
    h.vy = h.jv; h.onGround = false; h.stretch = 1; h.buffer = 0; h.airT = 0; h.apexY = 0;
    this.stats.jumps++;
    this.events.push({ type: 'jump', gk: this.gk });
  };
  /** test hook: instant lane */
  World.prototype.setLane = function (i) {
    var h = this.hero; i = clamp(M.round(i), -1, 1);
    h.lane = i; h.x = h.prevX = i; h.vx = 0; h.queued = 0;
  };

  World.prototype.drainEvents = function () { var e = this.events; this.events = []; return e; };

  // ------------------------------------------------------------------ main loop
  World.prototype.update = function (dt) {
    var C = CONFIG;
    this.acc += M.min(M.max(dt || 0, 0), 0.25);
    while (this.acc >= C.step) { this.acc -= C.step; this._step(C.step); }
    this.alpha = this.acc / C.step;
  };

  World.prototype._speedFor = function (zone, loop, progress) {
    var C = CONFIG;
    var v = this.D.speed * (1 + C.zoneSpeedK * zone + C.loopSpeedK * loop) * (1 + C.chapterRamp * progress) * (C.zones[zone].speedK || 1);
    return M.min(C.maxSpeed, this._visCap(), v);
  };
  World.prototype._targetSpeed = function () {
    var v = this._speedFor(this.zone, this.loop, this.progress);
    if (this.hero.stumbleT > 0) v *= CONFIG.stumbleSlow;
    return v;
  };

  World.prototype._step = function (dt) {
    var C = CONFIG, h = this.hero;
    this.time += dt; this.stats.time = this.time; this.levelT += dt;
    if (this.phase === 'play') this.playT += dt;
    h.prevX = h.x; h.prevY = h.y; h.prevRun = h.run;

    // speed & distance
    if (this.phase === 'play') {
      var tv = this._targetSpeed();
      this.speed += (tv - this.speed) * (1 - M.exp(-C.accel * dt));
    } else {
      this.speed = M.max(0, this.speed - this.overV * dt);
    }
    var ds = this.speed * dt;
    this.dist += ds; this.levelDist += ds; this.stats.dist = this.dist;
    h.run += ds / C.stride;

    // lane spring (semi-implicit Euler, critically-damped-ish)
    var w0 = C.laneOmega, ax = w0 * w0 * (h.lane - h.x) - 2 * C.laneZeta * w0 * h.vx;
    h.vx += ax * dt; h.x += h.vx * dt;
    if (h.queued && M.abs(h.x - h.lane) <= C.queueAt) { var q = h.queued; h.queued = 0; this._applyMove(q); }
    var tt = clamp(h.vx / 8, -1, 1) * C.tiltMax;
    h.tilt += (tt - h.tilt) * (1 - M.exp(-C.tiltRate * dt));

    // swim-hop (per-step parabola with the take-off gravity; lands exactly on y = 0)
    if (h.buffer > 0) h.buffer = M.max(0, h.buffer - dt);
    if (!h.onGround) {
      h.airT += dt;
      airStep(h, h.jg, h.jk, dt);
      if (h.y <= 0) {
        var vLand = h.vy;
        h.y = 0; h.vy = 0; h.onGround = true;
        h.squash = clamp(-vLand / h.jv, 0.3, 1);
        if (h.airT > this.stats.maxAir) this.stats.maxAir = h.airT;
        if (h.apexY > this.stats.maxApex) this.stats.maxApex = h.apexY;
        this.events.push({ type: 'land', hard: -vLand > 0.8 * h.jv });
        if (h.buffer > 0 && this.phase === 'play') this._doJump();
      } else if (h.y > h.apexY) h.apexY = h.y;
    }
    h.squash *= M.exp(-C.squashDecay * dt); if (h.squash < 1e-3) h.squash = 0;
    h.stretch *= M.exp(-C.stretchDecay * dt); if (h.stretch < 1e-3) h.stretch = 0;
    if (h.invuln > 0) h.invuln = M.max(0, h.invuln - dt);
    if (h.stumbleT > 0) h.stumbleT = M.max(0, h.stumbleT - dt);
    if (h.moodT > 0) h.moodT = M.max(0, h.moodT - dt);
    if (h.moodT <= 0 && this.phase === 'play') h.mood = h.onGround ? 'run' : 'jump';

    this._updateMagnet(dt);
    this._updateObjects(dt);
    if (this.phase === 'play') this._collide();
    this._fill();
    this._magnetSpawn();

    // times of day
    if (this.phase === 'play' && this.levelDist >= this.goal) this._levelUp();
    this.progress = clamp(this.levelDist / this.goal, 0, 1);
    this._updateLight();
  };

  // ------------------------------------------------------------------ levels (times of day)
  World.prototype._setLevel = function (lv, keepObjects) {
    this.level = M.max(0, lv); this.zone = this.level % 4; this.loop = M.floor(this.level / 4);
    this.levelDist = 0; this.goal = this._goalFor(this.level); this.progress = 0;
    this.startS = this.dist; this.endS = this.dist + this.goal;
    this.gk = CONFIG.zones[this.zone].gk; this._applyGravity();
    if (!keepObjects) {
      // regenerate the path for the new level (keep what is right in front of Suki, and every pulled cake)
      var keep = [];
      for (var i = 0; i < this.objects.length; i++) if (this.objects[i].z < 10 || this.objects[i].pulled) keep.push(this.objects[i]);
      this.objects = keep;
      var g = this._gen;
      g.nextS = this.dist + 14; g.lastObstS = M.min(g.lastObstS, this.dist + 10); g.lastFree = null;
      g.lastLowS = M.min(g.lastLowS, this.dist + 10);
      g.lastCakeEnd = M.min(g.lastCakeEnd, this.dist + 10);
    }
  };
  World.prototype._levelUp = function () {
    var C = CONFIG, h = this.hero;
    var bonus = C.levelBonus * (this.zone + 1) * (this.loop + 1);
    this.score += bonus; this.stats.levels++;
    // the light eases from exactly where it is now
    this._from = { light: this.light, vis: this.vis, lantern: this.lantern };
    this.levelT = 0;
    this._setLevel(this.level + 1, true);
    if (this.hearts < this.maxHearts) { this.hearts++; this.events.push({ type: 'heartGain', hearts: this.hearts }); }
    h.mood = 'happy'; h.moodT = C.happyT;
    this.events.push({ type: 'levelUp', level: this.level, zone: this.zone, bonus: bonus, gk: this.gk });
  };
  /** jump to level i (debug / ?level=N). Emits levelUp (bonus 0); light/vis/lantern snap (a `lantern` event if it changed). */
  World.prototype.gotoLevel = function (i) {
    this._setLevel(i | 0, false);
    this._snapLight();
    this.speed = M.max(this.speed, this._targetSpeed() * 0.8);
    this._fill();
    if (!this._magnetObj() && !this.magnet) this._magNext = this.playT + this.magRng.range(CONFIG.magnetFirst[0], CONFIG.magnetFirst[1]);
    this.events.push({ type: 'levelUp', level: this.level, zone: this.zone, bonus: 0, gk: this.gk });
    var on = this._lanternShould();
    if (on !== this._lanternOn) { this._lanternOn = on; this.events.push({ type: 'lantern', on: on }); }
  };

  // ------------------------------------------------------------------ objects
  World.prototype._obj = function (kind, x, s, o) {
    var K = CONFIG.kinds[kind];
    var ob = { id: ++this._id, kind: kind, s: s, prevS: s, z: s - this.dist, prevZ: s - this.dist, x: x, prevX: x, y: 0, prevY: 0,
      vx: 0, vy: 0, vs: 0, vz: 0, rot: 0, prevRot: 0, spin: 0, h: K.h, w: K.w, d: K.d, variant: 0, state: 'live', t: 0, squash: 0 };
    if (o) for (var k in o) ob[k] = o[k];
    ob.prevX = ob.x; ob.prevY = ob.y; ob.prevS = ob.s; ob.prevZ = ob.z = ob.s - this.dist;
    if (kind === 'cake') { ob.pulled = false; ob.pullT = 0; }
    this.objects.push(ob);
    return ob;
  };

  /** test hook: add an object `zAhead` u in front of Suki. ball opts: {vx (awake, rolling), y, vy, wake} */
  World.prototype.spawn = function (kind, lane, zAhead, opts) {
    if (!CONFIG.kinds[kind]) throw new Error('unknown kind ' + kind);
    opts = opts || {};
    var o = {}; for (var k in opts) o[k] = opts[k];
    if ((kind === 'cake' || kind === 'magnet') && o.y === undefined) o.y = CONFIG.cakeY;
    if (kind === 'ball') {
      o.awake = o.vx !== undefined; o.bounces = o.bounces || 0; o.vx = o.vx || 0;
      if (o.wake === undefined) o.wake = 2;
      if (o.awake && o.vy === undefined && !o.y) o.vy = CONFIG.ballV;
    }
    if (kind === 'cake') o.grp = o.grp || { n: 1, taken: 0 };
    return this._obj(kind, lane === undefined ? 0 : lane, this.dist + (zAhead === undefined ? 10 : zAhead), o);
  };

  World.prototype._knock = function (o) {
    var r = this.fxRng, side = o.x > this.hero.x + 0.02 ? 1 : o.x < this.hero.x - 0.02 ? -1 : r.sign();
    o.vx = side * r.range(2.2, 3.2); o.vy = r.range(1.8, 2.5); o.vs = r.range(1.0, 1.8);
    o.spin = side * r.range(4, 7); o.airborne = true;
  };

  World.prototype._updateObjects = function (dt) {
    var C = CONFIG, g = this.g, objs = this.objects, keep = 0;
    for (var i = 0; i < objs.length; i++) {
      var o = objs[i];
      o.prevX = o.x; o.prevY = o.y; o.prevS = o.s; o.prevZ = o.z; o.prevRot = o.rot;
      o.t += dt;
      if (o.squash > 0) { o.squash *= M.exp(-6 * dt); if (o.squash < 1e-3) o.squash = 0; }
      switch (o.kind) {
        case 'cake':
          if (o.state === 'taken') {
            o.y += 2.2 * dt;
            if (o.pulled) o.s += this.speed * dt;            // a magnet catch pops right on Suki
            if (o.t > 0.35) o.state = 'gone';
          } else if (o.pulled) this._pullCake(o, dt);
          else o.rot = 0.18 * M.sin(this.time * 2.4 + o.id);
          break;
        case 'magnet':
          if (o.state === 'taken') { o.y += 2.2 * dt; o.s += this.speed * dt; if (o.t > 0.35) o.state = 'gone'; }
          else { o.rot = 0.35 + 0.12 * M.sin(this.time * 3.1 + o.id); o.y = C.cakeY + 0.06 * M.sin(this.time * 2.2 + o.id); }
          break;
        case 'ball':
          if (o.state === 'live') this._rollBall(o, dt);
          break;
        case 'tower':
          if (o.state === 'hit') o.rot = 0.3 * M.exp(-4 * o.t) * M.sin(16 * o.t);   // wobble, passed through
          break;
      }
      if (o.airborne) {                    // knocked aside: a small floaty ballistic hop with bounces and drag
        o.x += o.vx * dt; o.s += o.vs * dt; o.rot += o.spin * dt;
        o.y += o.vy * dt - 0.5 * g * dt * dt; o.vy -= g * dt;
        o.vs *= M.exp(-1.5 * dt);
        if (o.y <= 0) {
          o.y = 0;
          if (o.vy < -1.2) { o.vy = -o.vy * (o.kind === 'ball' ? 0.6 : 0.35); o.vx *= 0.6; o.spin *= 0.5; }
          else { o.vy = 0; o.vx *= M.exp(-6 * dt); o.spin *= M.exp(-6 * dt); }
        }
      }
      o.z = o.s - this.dist;
      o.vz = o.vs - this.speed;
      if (o.kind === 'cake' && o.state === 'live' && !o.pulled && o.z < -0.6) {
        o.state = 'gone';
        if (o.grp && o.grp.taken > 0 && this.phase === 'play') this.combo = 0;
      }
      if (o.state === 'gone' || (o.z < C.removeBehind && !(o.pulled && o.state === 'live'))) continue;
      objs[keep++] = o;
    }
    objs.length = keep;
  };

  /** a pufferfish: waits at the pathside, then drifts across (rot = distance / r) and bounces */
  World.prototype._rollBall = function (o, dt) {
    var C = CONFIG, K = C.kinds.ball, g = this.g;
    if (!o.awake) {
      if (o.z < this.speed * o.wake) { o.awake = true; o.vy = C.ballV * C.ballKick; o.squash = 0.6; }
      else { o.rot = 0.06 * M.sin(this.time * 3 + o.id); return; }    // bobbing at the pathside, waiting
    }
    var x0 = o.x;
    o.x += o.vx * dt;
    o.rot += (o.x - x0) / K.r;            // rolling without slipping: angle = distance / radius
    o.y += o.vy * dt - 0.5 * g * dt * dt; o.vy -= g * dt;
    if (o.y <= 0) {
      var vIn = -o.vy;
      o.y = 0; o.vy = M.max(C.ballRest * vIn, C.ballV);
      o.squash = clamp(vIn / (C.ballV * C.ballKick), 0.3, 1);
      if (o.z < 24) this.events.push({ type: 'ballBounce', o: o, wall: false, z: o.z });
    }
    if (o.bounces < 1 && M.abs(o.x) > 1.45 && sgn(o.x) === sgn(o.vx)) {
      o.vx = -o.vx * 0.9; o.bounces++; o.squash = 1;
      this.events.push({ type: 'ballBounce', o: o, wall: true, z: o.z });
    }
  };

  // ------------------------------------------------------------------ the magnet
  /** start (or refresh) a magnet; o = the picked-up magnet object (null from giveMagnet) */
  World.prototype._startMagnet = function (refreshEv) {
    var dur = this.D.magnetDur, refresh = !!this.magnet;
    this.magnet = { t: dur, dur: dur, warn: false };
    var ev = { type: 'magnet', on: true, dur: dur };
    if (refresh) ev.refresh = true;
    if (refreshEv) for (var k in refreshEv) ev[k] = refreshEv[k];
    this.events.push(ev);
  };
  /** debug / SR.debug.giveMagnet: a magnet as if one was just picked up (emits `magnet {on:true, dur, debug:true}` only) */
  World.prototype.giveMagnet = function () {
    if (this.phase !== 'play') return false;
    this._startMagnet({ debug: true });
    return true;
  };
  World.prototype._takeMagnet = function (o) {
    o.state = 'taken'; o.t = 0;
    this.stats.magnets++;
    this.events.push({ type: 'magnetGet', o: o, x: o.x, y: o.y, z: o.z });
    this._startMagnet(null);
  };
  World.prototype._updateMagnet = function (dt) {
    var m = this.magnet, C = CONFIG;
    if (!m) return;
    m.t -= dt;
    m.warn = m.t <= C.magnetWarn;
    if (m.t <= 0 || this.phase !== 'play') { this.magnet = null; this.events.push({ type: 'magnet', on: false }); return; }
    // grab every live cake in reach, in any lane
    for (var i = 0; i < this.objects.length; i++) {
      var o = this.objects[i];
      if (o.kind === 'cake' && o.state === 'live' && !o.pulled && o.z > -0.5 && o.z < C.magnetReach) {
        o.pulled = true; o.pullT = 0;
        o.swirl = M.abs(o.x - this.hero.x) > 0.3 ? sgn(o.x - this.hero.x) : (o.id % 2 ? 1 : -1);   // swirl outward first
      }
    }
  };
  /**
   * Velocity steering of a pulled cake in the world frame (x, y, s), toward Suki's centre T = (hero.x, hero.y + cakeY, dist)
   * which moves with V_T = (hero.vx, hero.vy, speed):
   *   d = |T − P|, n = (T − P)/d, close = min(close1, close0 + closeK·d)
   *   desired velocity = V_T + n·close + swirl·perp·min(1, d/3) + lift·ŷ·clamp((d − 1)/4, 0, 1),  |desired| ≤ speed + speedAdd
   *   a = gain·(desired − V), |a| ≤ magnetAccel;  V += a·dt;  P += V·dt
   * perp = n turned 90° in the x–s plane (sideways on screen), signed so the cake first swings outward. Caught (scored, if
   * playing) when d ≤ magnetCatch. A 2 s fail-safe collects it in case the steering ever stalls (never hit in tests).
   */
  World.prototype._pullCake = function (o, dt) {
    var C = CONFIG, h = this.hero;
    o.pullT += dt;
    var tx = h.x, ty = h.y + C.cakeY, ts = this.dist;
    var rx = tx - o.x, ry = ty - o.y, rs = ts - o.s, d = M.sqrt(rx * rx + ry * ry + rs * rs);
    if (d <= C.magnetCatch || o.pullT > 2) { this._catchPulled(o); return; }
    var nx = rx / d, ny = ry / d, ns = rs / d;
    var close = M.min(C.magnetClose[1], C.magnetClose[0] + C.magnetCloseK * d);
    var ph = M.sqrt(nx * nx + ns * ns) || 1, px = -ns / ph, ps = nx / ph;      // n turned 90° in the x–s plane
    var side = M.abs(o.x - tx) > 0.05 ? sgn(o.x - tx) : (o.swirl || 1);       // the "outward" side of this cake
    if (sgn(px) !== side) { px = -px; ps = -ps; }
    var sw = C.magnetSwirl * M.min(1, d / 3);
    var lift = C.magnetLift * clamp((d - 1) / 4, 0, 1);
    var dx = h.vx + nx * close + px * sw, dy = (h.onGround ? 0 : h.vy) + ny * close + lift, dS = this.speed + ns * close + ps * sw;
    var dm = M.sqrt(dx * dx + dy * dy + dS * dS), cap = this.speed + C.magnetSpeedAdd;
    if (dm > cap) { dx *= cap / dm; dy *= cap / dm; dS *= cap / dm; }
    var ax = C.magnetGain * (dx - o.vx), ay = C.magnetGain * (dy - o.vy), as = C.magnetGain * (dS - o.vs);
    var am = M.sqrt(ax * ax + ay * ay + as * as);
    if (am > C.magnetAccel) { var k = C.magnetAccel / am; ax *= k; ay *= k; as *= k; }
    o.vx += ax * dt; o.vy += ay * dt; o.vs += as * dt;
    o.x += o.vx * dt; o.y += o.vy * dt; o.s += o.vs * dt;
    if (o.y < 0.05) { o.y = 0.05; if (o.vy < 0) o.vy = 0; }
    o.rot += (2.5 + 0.4 * M.sqrt(o.vx * o.vx + o.vs * o.vs)) * dt * (o.swirl || 1);   // spins as it swirls in
    // caught after the move?
    rx = tx - o.x; ry = ty - o.y; rs = ts - o.s;
    if (rx * rx + ry * ry + rs * rs <= C.magnetCatch * C.magnetCatch) this._catchPulled(o);
  };
  World.prototype._catchPulled = function (o) {
    if (this.phase === 'play') this._takeCake(o);
    else o.state = 'gone';
  };
  World.prototype._magnetObj = function () {
    for (var i = 0; i < this.objects.length; i++) if (this.objects[i].kind === 'magnet' && this.objects[i].state === 'live') return this.objects[i];
    return null;
  };
  /** is lane L at path position s a safe, clean spot for a magnet? */
  World.prototype._magnetSafe = function (L, s, after) {
    var C = CONFIG, objs = this.objects;
    for (var i = 0; i < objs.length; i++) {
      var o = objs[i], ds = M.abs(o.s - s), inLane = M.abs(o.x - L) < 0.5;
      var near = inLane && (ds < C.magnetSafe || (o.s > s && o.s - s < after));
      switch (o.kind) {
        case 'tower': if (near) return false; break;
        case 'blocks': if (near || ds < 1.5) return false; break;
        case 'ball': if (ds < 4) return false; break;
        case 'cake': if (inLane && ds < 1.2) return false; break;
        case 'magnet': return false;
      }
    }
    return true;
  };
  /** schedule: a magnet should REACH Suki at play time _magNext; spawn it once that spot is ≤ magnetSpawnZ ahead */
  World.prototype._magnetSpawn = function () {
    var C = CONFIG;
    if (this.phase !== 'play') return;
    var v = M.max(this.speed, this._targetSpeed(), 1), rem = this._magNext - this.playT;   // plan with the target speed: at the start speed is still ramping (playtest 2026-12-22)
    if (v * rem > C.magnetSpawnZ) return;
    if (this._magnetObj()) return;
    if (this.magnet && this.magnet.t > rem - 0.5) { this._magNext += 1; return; }   // would arrive while one is active
    var after = M.max(C.magnetSafe, this._targetSpeed() * C.magnetAfter);
    var z0 = M.max(14, M.min(C.magnetSpawnZ, v * rem)), zMax = this._gen.nextS - this.dist - after - 0.5;
    var r = this.magRng, lanes = [-1, 0, 1], offs = [0, 1.5, -1.5, 3, -3, 4.5, -4.5];
    for (var i = 2; i > 0; i--) { var j = r.int(0, i), tmp = lanes[i]; lanes[i] = lanes[j]; lanes[j] = tmp; }
    for (var a = 0; a < offs.length; a++) {
      var z = z0 + offs[a];
      if (z < 12 || z > zMax) continue;
      for (var b = 0; b < 3; b++) {
        if (!this._magnetSafe(lanes[b], this.dist + z, after)) continue;
        this._obj('magnet', lanes[b], this.dist + z, { y: C.cakeY, variant: 0 });
        var arrive = this.playT + z / v;
        this._magNext = arrive + r.range(C.magnetEvery[0], C.magnetEvery[1]);
        if (this.magLog) this.magLog.push({ t: this.playT, arrive: arrive, s: this.dist + z, lane: lanes[b], zone: this.zone });
        return;
      }
    }
    this._magNext += 0.5;                                  // no clean spot right now: look again a little later
  };

  // ------------------------------------------------------------------ collisions
  World.prototype._collide = function () {
    var C = CONFIG, h = this.hero, objs = this.objects;
    for (var i = 0; i < objs.length; i++) {
      var o = objs[i];
      if (o.state !== 'live') continue;
      if (M.abs(o.z) >= o.d + C.hitZPad || M.abs(o.x - h.x) >= o.w + C.heroHalfW) continue;
      if (o.kind === 'cake' || o.kind === 'magnet') {
        if (M.abs(o.y - h.y - C.cakeY) < 0.6) { if (o.kind === 'cake') this._takeCake(o); else this._takeMagnet(o); }
        continue;
      }
      if (h.invuln > 0) continue;
      if (h.y < o.y + o.h - 0.05 && (o.kind !== 'ball' || h.y + C.heroH > o.y + 0.05)) this._bump(o);
      if (this.phase !== 'play') return;
    }
  };

  World.prototype._takeCake = function (o) {
    var C = CONFIG;
    o.state = 'taken'; o.t = 0;
    if (o.grp) o.grp.taken++;
    this.cakes++; this.stats.cakes++;
    if (o.pulled) this.stats.pulled++;
    this.score += C.cakePoints;
    this.combo++; if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    this.events.push({ type: 'cake', o: o, x: o.x, y: o.y, z: o.z, variant: o.variant, points: C.cakePoints, combo: this.combo, pulled: !!o.pulled });
    if (this.combo % C.comboEvery === 0) this.events.push({ type: 'combo', combo: this.combo });
  };

  World.prototype._bump = function (o) {
    var C = CONFIG, h = this.hero;
    o.state = 'hit'; o.t = 0;
    if (o.kind !== 'tower') this._knock(o);
    this.stats.bumps++;
    h.invuln = C.invuln; h.stumbleT = C.stumble; h.mood = 'ouch'; h.moodT = C.ouchT; h.squash = M.max(h.squash, 0.7);
    this.combo = 0;
    this.hearts = M.max(0, this.hearts - 1);
    this.events.push({ type: 'bump', o: o, kind: o.kind });
    this.events.push({ type: 'heartLost', hearts: this.hearts });
    if (this.hearts <= 0) this._gameOver();
  };

  World.prototype._gameOver = function () {
    this.phase = 'over';
    this.overV = this.speed / 1.0;              // ease to a stop over ~1 s
    this.hero.queued = 0; this.hero.buffer = 0;
    this.hero.mood = 'ouch'; this.hero.moodT = 1e9;
    this.events.push({ type: 'gameOver' });
  };

  // ------------------------------------------------------------------ track generation
  /** which level will Suki be in when she reaches s? {lv, zone, loop, start (s where that level starts), goal} */
  World.prototype._rowInfo = function (s) {
    var lv = this.level, start = this.startS, end = this.endS;
    while (s >= end) { lv++; start = end; end += this._goalFor(lv); }
    return { lv: lv, zone: lv % 4, loop: M.floor(lv / 4), start: start, goal: end - start };
  };

  World.prototype._fill = function () {
    var lim = this.dist + CONFIG.spawnAhead, n = 0;
    while (this._gen.nextS < lim && n++ < 50) this._genRow();
  };

  World.prototype._pickPattern = function (zone) {
    var r = this.trackRng, P = CONFIG.zones[zone].patterns, names = [], ws = [], tot = 0;
    for (var k in P) {
      var w = P[k];
      if (this.difficulty === 'easy') {
        if (k === 'blocks3' && zone < 2) continue;
        if (k === 'tower2') w *= 0.5;
      }
      if (!w) continue;
      names.push(k); ws.push(w); tot += w;
    }
    var x = r.next() * tot;
    for (var i = 0; i < names.length; i++) { x -= ws[i]; if (x < 0) return names[i]; }
    return names[names.length - 1];
  };

  World.prototype._genRow = function () {
    var C = CONFIG, r = this.trackRng, g = this._gen, D = this.D;
    var S = g.nextS, info = this._rowInfo(S), lv = info.lv, zone = info.zone, loop = info.loop;
    var gk = C.zones[zone].gk;
    var vEst = this._speedFor(zone, loop, 1);                                     // worst case: end of the level
    if (S < info.start + 4 * vEst && lv > 0) vEst = M.max(vEst, this._speedFor((lv + 3) % 4, M.floor((lv - 1) / 4), 1));   // speed still easing down from the last level
    var prof = jumpProfile(gk), air = prof.air;
    var airGap = M.max(air, g.lastAir);
    var minGap = vEst * (D.react + 0.5 * airGap) + 2.5;
    var gap = minGap * C.zones[zone].gapK * r.range(1, 1.3);
    var lowGap = vEst * airGap + 2.0;             // two all-lane low rows: land, then take off again
    var vArc = this._speedFor(zone, loop, clamp((S - info.start) / info.goal, 0, 1));
    var pat = this._pickPattern(zone);
    var variant = g.variant = (g.variant + 1 + r.int(0, 1)) % 3;
    var self = this, items = [], obstS = null, end = S, tall = [], low = [], lowAll = false;
    function cake(x, s, y) { items.push(['cake', x, s, { y: y === undefined ? C.cakeY : y, variant: variant }]); }
    function lanesExcept(a) { var o = []; for (var l = -1; l <= 1; l++) if (a.indexOf(l) < 0) o.push(l); return o; }

    switch (pat) {
      case 'tower1': case 'tower2': {
        var free;
        if (pat === 'tower1') {
          var L = r.int(-1, 1); tall = [L];
        } else {
          var cands = [-1, 0, 1];
          if (g.lastFree && this.difficulty !== 'hard') {        // keep the free lane within one step of the last one
            cands = cands.filter(function (f) { return g.lastFree.some(function (q) { return M.abs(q - f) <= 1; }); });
          }
          var F = r.pick(cands); tall = lanesExcept([F]);
        }
        free = lanesExcept(tall);
        for (var i = 0; i < tall.length; i++) items.push(['tower', tall[i], S, { variant: r.int(0, 1) }]);
        if (r.chance(pat === 'tower2' ? 0.6 : 0.4)) {           // a little cupcake "this way!" lure in a free lane
          var fl = r.pick(free);
          for (var j = -1; j <= 1; j++) cake(fl, S + j * 1.2);
          end = S + 1.2;
        }
        obstS = S; g.lastFree = free;
        break;
      }
      case 'blocks1': {
        var L1 = r.int(-1, 1); low = [L1];
        items.push(['blocks', L1, S, {}]); obstS = S;
        break;
      }
      case 'blocks3': {
        low = [-1, 0, 1]; lowAll = true;
        for (var l3 = -1; l3 <= 1; l3++) items.push(['blocks', l3, S, {}]);
        if (r.chance(0.5)) end = this._arc(items, r.int(-1, 1), S, vArc, prof, variant, 4);
        obstS = S;
        break;
      }
      case 'ball': {
        var side = r.sign();
        items.push(['ball', side * 1.9, S, { awake: false, vx: -side * r.range(C.ballSpeed[0], C.ballSpeed[1]) * (1 + 0.1 * M.max(0, zone - 2)),
          bounces: 0, wake: r.range(C.ballWake[0], C.ballWake[1]), variant: 0 }]);
        low = [-1, 0, 1]; obstS = S;
        break;
      }
      case 'cakeArc': {
        var La = r.int(-1, 1); low = [La];
        items.push(['blocks', La, S, {}]);
        end = this._arc(items, La, S, vArc, prof, variant, 6);
        obstS = S;
        break;
      }
      case 'cakeLine': {
        var n = r.int(5, 8), Ll = r.int(-1, 1);
        for (var a = 0; a < n; a++) cake(Ll, S + a * 1.2);
        end = S + (n - 1) * 1.2;
        break;
      }
      case 'cakeZig': {
        var nz = r.int(6, 8), lane = r.int(-1, 1), dir = lane === 0 ? r.sign() : -lane;
        for (var z = 0; z < nz; z++) {
          cake(lane, S + z * 1.5);
          if (z % 2 === 1) { if (M.abs(lane + dir) > 1) dir = -dir; lane += dir; }
        }
        end = S + (nz - 1) * 1.5;
        break;
      }
    }

    // spacing rules: obstacle rows ≥ gap apart, two all-lane low rows a full hop apart,
    // an arc's take-off point not inside the previous row, and not right behind a cake run
    var shift = 0;
    if (obstS !== null) {
      var need = M.max(g.lastObstS + gap, g.lastCakeEnd + 0.6 * minGap);
      if (low.length && g.lastLowAll) need = M.max(need, g.lastLowS + lowGap);
      if (lowAll && low.length) need = M.max(need, g.lastLowS + lowGap);
      for (var it0 = 0; it0 < items.length; it0++) {
        var e0 = items[it0];
        if (e0[3].arcS !== undefined) need = M.max(need, g.lastObstS + 1.5 + (S - e0[3].arcS), g.lastCakeEnd + 1.5 + (S - e0[2]));
      }
      if (obstS < need) shift = need - obstS;
    }
    var grp = { n: 0, taken: 0 };
    for (var it = 0; it < items.length; it++) {
      var e = items[it];
      if (e[0] === 'cake') { grp.n++; e[3].grp = grp; if (e[3].arcS !== undefined) e[3].arcS += shift; }
      self._obj(e[0], e[1], e[2] + shift, e[3]);
    }
    end += shift;
    if (obstS !== null) {
      g.lastObstS = obstS + shift; g.lastAir = air;
      if (low.length) { g.lastLowS = obstS + shift; g.lastLowAll = lowAll; }
      else g.lastLowAll = false;
    }
    if (grp.n > 0) g.lastCakeEnd = M.max(g.lastCakeEnd, end);
    g.nextS = (obstS !== null ? M.max(end, obstS + shift) : end) + r.range(2.5, 4.5);
    if (this.rowLog) this.rowLog.push({ s: S + shift, obstS: obstS === null ? null : obstS + shift, pattern: pat, zone: zone,
      level: lv, gk: gk, air: air, airGap: airGap, tall: tall.slice(), low: low.slice(), lowAll: lowAll,
      minGap: minGap, lowGap: lowGap, vEst: vEst, end: end, diff: this.difficulty });
  };

  /** n cakes along Suki's hop path (gravity prof.gk) with the apex over s = S (one hop grabs them all).
   *  Each arc cake carries arcS = the take-off point. Returns the s of the last cake. */
  World.prototype._arc = function (items, lane, S, v, prof, variant, n) {
    var C = CONFIG, T = prof.air, s0 = S - v * T / 2, last = S;
    for (var i = 0; i < n; i++) {
      var t = T * (i + 0.5) / n, y = pathY(prof, t);
      last = s0 + v * t;
      items.push(['cake', lane, last, { y: y + C.cakeY, variant: variant, arc: true, arcS: s0 }]);
    }
    return last;
  };

  // ------------------------------------------------------------------ summary for tests / debug
  World.prototype.getState = function () {
    var h = this.hero, counts = {};
    for (var i = 0; i < this.objects.length; i++) { var k = this.objects[i].kind; counts[k] = (counts[k] || 0) + 1; }
    var st = {}; for (var s in this.stats) st[s] = this.stats[s];
    var m = this.magnet;
    return {
      time: this.time, phase: this.phase, level: this.level, zone: this.zone, loop: this.loop, dist: this.dist,
      levelDist: this.levelDist, goal: this.goal, progress: this.progress, endS: this.endS, speed: this.speed, score: this.score,
      cakes: this.cakes, hearts: this.hearts, maxHearts: this.maxHearts, difficulty: this.difficulty,
      combo: this.combo, maxCombo: this.maxCombo, gk: this.gk, g: this.g, jumpV: this.jumpV,
      light: this.light, vis: this.vis, lantern: this.lantern, tod: this.tod,
      magnet: m ? { t: m.t, dur: m.dur, warn: m.warn } : null,
      hero: { lane: h.lane, x: h.x, y: h.y, vx: h.vx, vy: h.vy, onGround: h.onGround, tilt: h.tilt, squash: h.squash,
        stretch: h.stretch, mood: h.mood, invuln: h.invuln, stumbleT: h.stumbleT, run: h.run, airT: h.airT },
      objects: this.objects.length, counts: counts, stats: st
    };
  };

  SR.World = World;
})(window.SR = window.SR || {});
