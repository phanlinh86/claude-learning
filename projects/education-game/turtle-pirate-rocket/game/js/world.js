/* Coco's Coconut Rocket — CR.CONFIG + CR.World + CR.WindModel (headless, deterministic lagoon slingshot simulation; DESIGN §2, §5.2)
 *
 * ============================== CONVENTIONS ==============================
 *  Units: logical px (short side 720), seconds, radians, y DOWN, rot > 0 clockwise (0 = nose up). Screen space = world space.
 *  update(dt) runs fixed sub-steps of cfg.step (1/120 s). At the START of every sub-step each moving field is copied into its `_p`
 *  twin; render v = _v + (v − _v)·w.alpha.  Full API, CONFIG, events and render contract: docs/MECHANICS.md.
 *
 *  Round = k flights. Flight: sandy islands RISE out of the lagoon → play: the child PULLS the coconut rocket back in the slingshot
 *  and lets go (aim help snaps the dotted arc to an island), or TAPS an island (the band pulls itself back: phase aim) → a ballistic
 *  flight (parabola, a playful spin on long flights, puff-brake) → dock EXACTLY on the island (dip, splash, ripples; the others sink)
 *  → collect (Coco's flag grows, the thing flies onto the treasure map as a stamp, the island becomes a flagged sandbar, the rocket
 *  flies home into the pouch; the next islands rise meanwhile) → … → finale (the trail arcs light up flight by flight, stamps
 *  counted, the route draws on to the X, loop-the-loop from the pouch and back, bubble burst) → roundDone → wave wipe.
 *  A release aimed at a WRONG island: it flies, lands, the island wobbles (`wrong`), the rocket bounces home (phase bounce).
 * ========================================================================
 */
(function (CR) {
  'use strict';

  var CONFIG = {
    // ---- timing / state machine (s) — as the base
    step: 1 / 120, maxFrame: 1.0,
    roundsPerLevel: 4, chapterTimeLimit: 75, chapterMinRounds: 3, chapterHardLimit: 72, chapterHardMin: 2, roundLongCut: 70, roundLongMin: 2,
    shortBudget: [1e9, 22, 40, 56],   // s into the chapter: a round starting later than this is short (2 flights × the age's isles)
    introTime: 2.5, levelDoneTime: 3.6,
    talkAfterAnswer: 1.6, talkAskTime: 12, talkGlowAfterAsks: 2, talkMaxAsks: 3, talkGiveUp: 2,

    // ---- layout (DESIGN §2; px)
    shortSide: 720, minLong: 960, maxLong: 1600, tallRatio: 1.6, phoneRatio: 1.9,
    bottomLand: 14, bottomPort: 26, bandGap: 10,
    bubbleX: 24, bubbleYLand: 18, bubbleMaxW: 700, bubbleRight: 200, bubbleHLand: 134, bubbleYPort: 110, bubbleHPort: 124,
    bubbleHPortPhone: 150, bubbleMaxWPhone: 960, hudW: 160, hudH: 96, bubbleMinW: 220,
    homeW: 272, homeWMin: 230, homeWStep: 14, homeH: 280, homeTallK: 1.15,
    padXLand: 150, padUpLand: 70, padXPort: 170, padUpPort: 80,
    canopyUpLand: 70, canopyDownPort: 30, horizonK: 0.26,
    // the slingshot (DESIGN §2): post tips (pad.x ± 70, pad.y − 120), posts into the sand to pad.y + 30; keep box = posts + rocket + 40
    slingHalf: 70, slingUp: 120, slingDown: 30, slingKeep: 40, maxPull: 150, pullEdge: 10,
    // the treasure map: landscape top of the home column, portrait on the beach right of the slingshot (MECHANICS §0)
    mapW: 220, mapH: 150, mapWPhone: 250, mapHPhone: 170, mapMargin: 14, mapTop: 6, mapBeachGap: 18, mapKeepPad: 12, slots: 4,
    stampD: 44, stampDPhone: 52,
    rocketH: 150, rocketHPhone: 165, boboScale: 0.8,
    sBase: { 3: 190, 4: 190, 5: 176, 6: 160, 7: 160 }, sMin: 140, sStep: 6, phonePortSK: 1.15,
    itemK: 0.55, itemMin: 100, itemMinPhonePort: 110, isleUnderK: 0.30, stoneScale: 0.6, landSideK: 0.42, waterK: 0.10,
    hitK: 0.6, hitInner: 0.85, hitPad: 14, hitPhone: 92, hitLift: 0.35,
    // isle homes: strict rules (relax level 0) and two fallbacks (only when a squeezed screen cannot hold them; MECHANICS §3).
    // seaTop = island top centre ≥ horizonY + seaTop; canopy = footprint bottom ≥ this far above the shoreline; bear = the bearing (from
    // the slingshot) of two islands of one flight differs ≥ this many degrees (the aim help can tell them apart)
    relax: [{ keep: 40, edge: 40, canopy: 6, seaTop: 50, vine: 40, obst: 30, gap: 20, bear: 12, len: true },
      { keep: 24, edge: 24, canopy: 2, seaTop: 36, vine: 24, obst: 14, gap: 10, bear: 7, len: false },
      { keep: 10, edge: 12, canopy: 0, seaTop: 20, vine: 10, obst: 4, gap: 0, bear: 0, len: false }],
    perchGap: 16, gridStep: 16, homeTries: 12, homeRetries: 4, homeBudget: 40, homeCapK: 1.0, homeJitK: 0.5, flightMinD: 200, flightMaxD: 1000, flightMinHard: [150, 120, 0], fitSeeds: 6, fitTries: 6, fitBudget: 16,

    // ---- isles (DESIGN §1, §5.2): they rise out of the water and bob on the waves
    riseLead: 0.35, riseEach: 0.18, riseTime: 0.7, riseBack: 1.3, riseDeepK: 0.3, askAfterRise: 0.3, nextLead: 0.1, nextAfterRise: 0.15, riseSafety: 4,
    bobAmp: 3, stoneBobAmp: 2, bobHz: [0.36, 0.44], swayAmp: 0.025, wobRot: 0.12,
    dipOmega: 12, dipZeta: 0.3, wobOmega: 9, wobZeta: 0.25, wigOmega: 16, wigZeta: 0.22,
    wrongWob: 0.8, wrongWig: 0.3, rightDip: 3, dockDip: 9, earlyDip: 2,
    goldTime: 0.4, glideTime: 0.3, activeRate: 6, sinkTime: 0.6, stoneTime: 0.4, flashDecay: 2.5,
    flagOmega: 11, flagZeta: 0.4,

    // ---- slingshot (DESIGN §5.2)
    grabR: 120, grabCore: 70, pullMin: 36, tapTime: 0.35,
    // playtest R1: a visible aim magnet towards the target (°, by age), snap hysteresis (°), a star-only mercy for an ambiguous wrong release (°)
    aimFavor: { 3: 8, 4: 8, 5: 6, 6: 5, 7: 5 }, aimHold: 4, mercyDeg: 8, pullOmega: 26, pullZeta: 0.7, aimCone: { 3: 70, 4: 40, 5: 32, 6: 32, 7: 32 }, aimKeep: 5,
    pullLean: 0.8, pullLeanMax: 1.1, parkOmega: 12, parkZeta: 0.5, bandOmega: 30, bandZeta: 0.14, bandMax: 70, wobOmegaB: 18, wobZetaB: 0.18,
    twangWob: 1, landWob: 0.6, pullForK: 0.7, plopReach: [140, 2.2],
    // the tap path: the band pulls itself back (aimPull) and holds until aimTime, then launch (the "three, two, one, go" voice)
    aimTime: 1.0, aimPull: 0.5, aimPtsN: 18, aimFade: 0.3,

    // ---- ballistic flight (px, s)
    apexHigh: 110, apexChord: 50, arcTop: 30, flightT0: 0.75, flightTK: 900, flightMin: 0.9, flightMax: 1.7,
    brakeTime: 0.15, brakeK: 0.2, uprightTime: 0.45, spinMinL: 500, spinTime: 0.55, rotOmega: 16, rotZeta: 0.75, noseMax: 1.3,
    homeT: [0.8, 1.2], homeTK: 1500, homeApex: 70, homeChord: 30, homeRiseAt: 0.2, bounceHold: 0.4, bounceT: 0.9, bounceApex: 90, bounceSafety: 4,
    flightSafety: 1.0, replanMin: 0.5,
    puffEvery: 0.04, puffCap: 90, puffLife: 0.7, trailStep: 16,
    dockSq: 0.16, sqOmega: 16, sqZeta: 0.35, sxK: 0.6, dockBits: 6, pokeBounce: 10, bounceG: 1600,
    rippleCap: 24, splashCap: 6, rippleLife: 1.1, splashLife: 0.5,

    // ---- collect
    landHold: 0.15, thingHopK: 0.45, thingHopTime: 0.22, flyTime: 0.55, flyApex: 70, flyScale: 0.36,
    countDelay: 0.45, countStep: 0.4, countTail: 0.3, badgeHold: 1.0, badgeRate: 6, badgeK: 0.42, collectSafety: 7,
    stampPopOmega: 14, stampPopZeta: 0.35,

    // ---- finale + wipe
    finaleLead: 0.2, finaleStep: 0.4, routeTime: 0.7, routeHold: 0.2, loopR: [70, 90], loopV: 760, loopT: [1.6, 2.8], liftLoop: 50,
    easeIn: 0.3, easeOut: 0.6,
    fireworksAfter: 0.1, roundDoneAfter: 0.45, finaleSafety: 16, fireworksN: 40,
    cheerHold: 0.4, wipeTime: 1.3, wipeSwap: 0.5, wipeRise: 0.75,

    // ---- help (as the base, incl. its fix-round values)
    hintAfterMisses: 2, hintAfterSoft: 3, assistAfter: 4, hintTime: 5, hintCooldown: 5, hintCycle: 1.6, slingHintCycle: 2.0, slingHintTime: 4.0,
    idleTime: 12, idleBackoff: 1.5, idleMax: 30, idleHintFrom: 2, tapMovePx: 24, idleRestHold: 2, sameWrongWindow: 1.0, repeatNoProgress: 0.9,
    leanOmega: 10, leanZeta: 0.45, leanWrong: 0.14, leanHold: 0.6, leanAccK: 0.00012, leanAccMax: 0.12,

    // ---- surprises: one round per chapter (round 1 or 2, never the warm-up); chapters 0–2 rotate parrot (toucan) / dolphin
    // (gibbon), the rainbow chapter = the fish school (fireflies). Internal ids kept (DESIGN §5.1).
    surpriseNear: 70, surpriseRounds: [1, 2], surpriseTypes: ['toucan', 'gibbon'], nightSurprise: 'fireflies', nightLevel: 3, surpriseAt: [2, 5],
    toucanIn: 1.2, toucanStay: 10, toucanOut: 1.0, toucanR: 50, toucanH: 70, toucanW: 90, toucanCall: 0.8, toucanHop: 0.35, toucanHopH: 14,
    gibbonHop: 0.7, gibbonHopH: 80, gibbonStepMax: 280, gibbonStay: 8, gibbonR: 60, gibbonH: 90, gibbonW: 130, gibbonFlip: 0.8, gibbonFlipH: 70, gibbonGap: 20,
    fireflyN: [10, 14], fireflyStay: 10, fireflyR: 70, fireflySpread: 55, fireflyHeart: 1.5, fireflyIn: 1.0, fireflyOut: 1.0, fireflyGap: 40, fishJump: [1.2, 3.5],

    // ---- wind (CR.WindModel): px/s² horizontal; a gentle breeze, gusts in the breezy chapter (never changes a flight)
    breeze: [4, 10, 7, 3], gustMood: 1, gustEvery: [5, 8], gustFirst: [2, 4], gustAmp: [40, 60], gustTime: 1.5,

    // ---- Coco
    moodTime: { happy: 0.9, cheer: 1.6, oops: 0.8, think: 1.4, talk: 1.0, wave: 1.4, giggle: 1.0, dance: 2.0, look: 1.0 },
    blink: [2.2, 5], blinkTime: 0.13
  };
  CR.CONFIG = CONFIG;

  var TAU = Math.PI * 2;
  var MOODS = ['sunny', 'breezy', 'rain', 'rainbow'];
  var BOBO_DEFAULT = { waist: [100, 188], box: [26, 10, 178, 196], scale: 0.8, head: [106, 84] };
  var ROCKET_DEFAULT = { nozzle: [80, 276], seat: [80, 70], nose: [80, 8], com: [80, 170], w: 110, boboScale: 0.8 };
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hyp(x, y) { return Math.sqrt(x * x + y * y); }
  function lerp(a, b, u) { return a + (b - a) * u; }
  function smooth(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }
  function easeOut(u) { u = clamp(u, 0, 1); return 1 - (1 - u) * (1 - u); }
  function backOut(u, c1) { u = clamp(u, 0, 1); var c3 = c1 + 1, v = u - 1; return 1 + c3 * v * v * v + c1 * v * v; }
  function wrap(a) { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; }
  function sgn(v) { return v < 0 ? -1 : 1; }
  function merge(a, b) { var o = {}, k; for (k in a) o[k] = a[k]; if (b) for (k in b) o[k] = b[k]; return o; }
  function insOf(ins) { return { top: +(ins && ins.top) || 0, right: +(ins && ins.right) || 0, bottom: +(ins && ins.bottom) || 0, left: +(ins && ins.left) || 0 }; }
  function keepBoxes(hk) {
    var a = Array.isArray(hk) ? hk : hk ? [hk] : [], out = [];
    for (var i = 0; i < a.length; i++) { var b = a[i]; if (b && b.w > 0 && b.h > 0) out.push({ x: +b.x, y: +b.y, w: +b.w, h: +b.h }); }
    return out;
  }
  function inBox(b, x, y, pad) { pad = pad || 0; return !!b && x >= b.x - pad && x <= b.x + b.w + pad && y >= b.y - pad && y <= b.y + b.h + pad; }
  function unionBox(a, b) { var x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y); return { x: x0, y: y0, w: Math.max(a.x + a.w, b.x + b.w) - x0, h: Math.max(a.y + a.h, b.y + b.h) - y0 }; }
  /** Gap between two boxes (> 0 apart, < 0 = overlap depth). */
  function boxGap(a, b) { var dx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w), 0), dy = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h), 0); return Math.max(dx, dy) > 0 ? hyp(dx, dy) : -Math.min(a.x + a.w - b.x, b.x + b.w - a.x, a.y + a.h - b.y, b.y + b.h - a.y); }
  /** Initial velocity that gives a damped spring (ω, ζ) released from 0 a first peak of `peak`. */
  function kickFor(peak, w, z) { var s = Math.sqrt(1 - z * z); return peak * w * Math.exp(z / s * Math.atan2(s, z)); }
  /** One semi-implicit Euler step of a damped spring o[k] → target (velocity o[kv]). */
  function spring(o, k, kv, target, w, z, h) { o[kv] += (w * w * (target - o[k]) - 2 * z * w * o[kv]) * h; o[k] += o[kv] * h; }
  function pts(p, d, keys) {
    var o = {}, k;
    for (k in d) o[k] = d[k];
    if (p) keys.forEach(function (key) {
      var v = p[key], dv = d[key];
      if (Array.isArray(dv)) { if (Array.isArray(v) && v.length >= dv.length && v.every(isFinite)) o[key] = v.slice(); }
      else if (isFinite(v) && v !== null) o[key] = +v;
    });
    return o;
  }
  function cocoPts() { return CR.COCO_POINTS || CR.BOBO_POINTS; }
  function boboPoints() { return pts(cocoPts(), BOBO_DEFAULT, ['waist', 'box', 'scale', 'head']); }
  function rocketPoints() {
    var R = pts(CR.ROCKET_POINTS, ROCKET_DEFAULT, ['nozzle', 'seat', 'nose', 'com', 'w', 'boboScale']), B = cocoPts();
    if (!(CR.ROCKET_POINTS && isFinite(CR.ROCKET_POINTS.boboScale)) && B && isFinite(B.scale)) R.boboScale = +B.scale;
    return R;
  }

  /** DESIGN §2 short-side rule: CSS viewport → logical W×H. */
  function logicalSize(cssW, cssH, cfg) {
    cfg = cfg || CONFIG;
    var S = cfg.shortSide, aspect = cssW / Math.max(1, cssH);
    if (cssW >= cssH) return { W: clamp(Math.round(S * aspect), cfg.minLong, cfg.maxLong), H: S };
    return { W: S, H: clamp(Math.round(S / aspect), cfg.minLong, cfg.maxLong) };
  }
  function ageKey(age) { return clamp(Math.round(+age || 4), 3, 7); }

  /* ================================================================ the ballistic flight (DESIGN §1, §5.2)
   * planBallistic(S, E, L, cfg, o) — a parabola from S (the rocket's nozzle where it is released) to E (the landing point):
   *   x(τ) = S.x + vx·τ, y(τ) = S.y + vy0·τ + ½·g·τ²  (constant g per flight — real projectile motion).
   * Apex: ≥ apexHigh (110) px above the HIGHER end and ≥ apexChord (50) px above the middle of the chord, never above the ceiling
   * play.y0 + 30 (the ceiling wins; the apex then stays ≥ 4 px above both ends). Wall time T = clamp(0.75 + L/900, 0.9, 1.7) s; the last
   * brakeTime (0.15 s) is a puff-brake: parabola time runs slower (dτ/dt 1 → brakeK 0.2), so the parabola itself lasts
   * Tp = T − brakeTime·(1 − brakeK)/2. o = {T (forced), apex, chord, ceil}. → {S, E, T, Tp, vx, vy0, g, ta (apex time), apexY, L,
   * aim [18 points], spin (±1 or 0: a playful 360° at the apex on flights > 500 px), kind 'ballistic'} */
  function planBallistic(S, E, L, cfg, o) {
    o = o || {};
    var dx = E.x - S.x, Ld = hyp(dx, E.y - S.y);
    var T = o.T > 0 ? o.T : clamp(cfg.flightT0 + Ld / cfg.flightTK, cfg.flightMin, cfg.flightMax);
    var high = Math.min(S.y, E.y), up = o.apex !== undefined ? o.apex : cfg.apexHigh, ch = o.chord !== undefined ? o.chord : cfg.apexChord;
    var ya = Math.min(high - up, (S.y + E.y) / 2 - ch), ceil = o.ceil !== undefined ? o.ceil : L.play.y0 + cfg.arcTop;
    if (ya < ceil) ya = Math.min(ceil, high - 4);
    var h1 = Math.max(1, S.y - ya), h2 = Math.max(1, E.y - ya);
    var Tp = T - cfg.brakeTime * (1 - cfg.brakeK) / 2, r1 = Math.sqrt(h1), r2 = Math.sqrt(h2), ta = Tp * r1 / (r1 + r2);
    var g = 2 * h1 / (ta * ta), vy0 = -g * ta, vx = dx / Tp;
    var P = { S: { x: S.x, y: S.y }, E: { x: E.x, y: E.y }, T: T, Tp: Tp, vx: vx, vy0: vy0, g: g, ta: ta, apexY: ya, L: Ld, kind: 'ballistic',
      spin: o.spin === false || Ld <= cfg.spinMinL ? 0 : sgn(dx) };
    P.aim = [];
    for (var i = 0; i < cfg.aimPtsN; i++) { var q = balAt(P, Tp * i / (cfg.aimPtsN - 1)); P.aim.push({ x: q.x, y: q.y }); }
    return P;
  }
  /** Position + velocity on the parabola at parabola time τ. */
  function balAt(P, tau) { return { x: P.S.x + P.vx * tau, y: P.S.y + P.vy0 * tau + 0.5 * P.g * tau * tau, vx: P.vx, vy: P.vy0 + P.g * tau }; }
  /** Wall time t (0..T) → parabola time τ (0..Tp): τ = t, then the brake (dτ/dt falls linearly from 1 to brakeK). */
  function balTau(P, t, cfg) {
    var tb = cfg.brakeTime, t0 = P.T - tb;
    if (t <= t0) return Math.max(0, t);
    var u = clamp((t - t0) / tb, 0, 1);
    return t0 + tb * (u - (1 - cfg.brakeK) * u * u / 2);
  }

  /* ================================================================ paths (the finale's loop-the-loop: a powered path)
   * A path = samples {x, y, tx, ty (unit tangent), s (arc length)} of lines / cubic Béziers / circle arcs. A speed profile maps time
   * → arc length (smooth ease-in, cruise, smooth ease-out). */
  function pathNew() { return { pts: [], len: 0 }; }
  function pathPush(P, x, y, tx, ty) {
    var q = P.pts, n = q.length, tl = hyp(tx, ty);
    if (n) {
      var a = q[n - 1], d = hyp(x - a.x, y - a.y);
      if (d < 1e-7) { if (tl > 1e-9) { a.tx = tx / tl; a.ty = ty / tl; } return; }
      P.len += d;
      if (tl < 1e-9) { tx = x - a.x; ty = y - a.y; tl = d; }
    } else if (tl < 1e-9) { tx = 0; ty = -1; tl = 1; }
    q.push({ x: x, y: y, tx: tx / tl, ty: ty / tl, s: P.len });
  }
  function addLine(P, a, b, n) { for (var i = 0; i <= n; i++) { var u = i / n; pathPush(P, lerp(a.x, b.x, u), lerp(a.y, b.y, u), b.x - a.x, b.y - a.y); } }
  function cubicAt(p0, c1, c2, p3, u) {
    var v = 1 - u, b0 = v * v * v, b1 = 3 * v * v * u, b2 = 3 * v * u * u, b3 = u * u * u;
    var d0 = 3 * v * v, d1 = 6 * v * u, d2 = 3 * u * u;
    return { x: b0 * p0.x + b1 * c1.x + b2 * c2.x + b3 * p3.x, y: b0 * p0.y + b1 * c1.y + b2 * c2.y + b3 * p3.y,
      tx: d0 * (c1.x - p0.x) + d1 * (c2.x - c1.x) + d2 * (p3.x - c2.x), ty: d0 * (c1.y - p0.y) + d1 * (c2.y - c1.y) + d2 * (p3.y - c2.y) };
  }
  function addCubic(P, p0, c1, c2, p3, n) { for (var i = 0; i <= n; i++) { var q = cubicAt(p0, c1, c2, p3, i / n); pathPush(P, q.x, q.y, q.tx, q.ty); } }
  function addArc(P, c, r, d, f0, f1, n) {
    var sg = f1 >= f0 ? 1 : -1;
    for (var i = 0; i <= n; i++) { var f = lerp(f0, f1, i / n); pathPush(P, c.x + r * d * Math.sin(f), c.y + r * Math.cos(f), sg * d * Math.cos(f), -sg * Math.sin(f)); }
  }
  function pathAt(P, s) {
    var q = P.pts, n = q.length;
    if (!n) return { x: 0, y: 0, tx: 0, ty: -1 };
    if (s <= 0) return { x: q[0].x, y: q[0].y, tx: q[0].tx, ty: q[0].ty };
    if (s >= P.len) { var e = q[n - 1]; return { x: e.x, y: e.y, tx: e.tx, ty: e.ty }; }
    var lo = 0, hi = n - 1;
    while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (q[mid].s <= s) lo = mid; else hi = mid; }
    var a = q[lo], b = q[hi], u = (s - a.s) / Math.max(1e-9, b.s - a.s), tx = lerp(a.tx, b.tx, u), ty = lerp(a.ty, b.ty, u), tl = hyp(tx, ty) || 1;
    return { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), tx: tx / tl, ty: ty / tl };
  }
  function S1(u) { return u * u * u - 0.5 * u * u * u * u; }   // ∫₀ᵘ smoothstep
  function makeProfile(len, T, v0, ta, td) {
    v0 = Math.max(0, v0 || 0);
    if (T < ta + td) { var k = T / (ta + td); ta *= k; td *= k; }
    var vc = Math.max(1, (len - v0 * ta / 2) / Math.max(1e-6, T - ta / 2 - td / 2));
    return { len: len, T: T, v0: v0, ta: ta, td: td, vc: vc, sA: ta * (v0 + vc) / 2, sC: ta * (v0 + vc) / 2 + vc * (T - td - ta) };
  }
  function profS(F, t) {
    t = clamp(t, 0, F.T);
    if (t <= F.ta) return F.v0 * t + (F.vc - F.v0) * F.ta * S1(t / Math.max(1e-9, F.ta));
    if (t <= F.T - F.td) return F.sA + F.vc * (t - F.ta);
    var tau = t - (F.T - F.td);
    return Math.min(F.len, F.sC + F.vc * tau - F.vc * F.td * S1(tau / Math.max(1e-9, F.td)));
  }
  function profV(F, t) {
    t = clamp(t, 0, F.T);
    if (t <= F.ta) return F.v0 + (F.vc - F.v0) * smooth(t / Math.max(1e-9, F.ta));
    if (t <= F.T - F.td) return F.vc;
    return F.vc * (1 - smooth((t - (F.T - F.td)) / Math.max(1e-9, F.td)));
  }
  /**
   * planLoop(from, L, cfg) — the finale: lift out of the pouch (50 px up), a cubic to the bottom E of a circle of radius r (70–90) over
   * the lagoon, a FULL circle (a true loop-the-loop, constant speed), then a cubic back down into the pouch (arriving from above).
   */
  function planLoop(from, L, cfg) {
    var pad = L.pad, sky = L.sky, r = clamp(Math.round(0.11 * Math.min(sky.x1 - sky.x0, sky.y1 - sky.y0)), cfg.loopR[0], cfg.loopR[1]);
    var mx = r + Math.max(30, 0.6 * (L.rocketH || 150)), lo = Math.max(sky.x0, L.ins.left) + mx, hi = Math.min(sky.x1, L.W - L.ins.right) - mx;
    var cx = lo <= hi ? clamp(lerp(from.x, pad.x, 0.5), lo, hi) : (sky.x0 + sky.x1) / 2;
    var cy = clamp(Math.min(from.y, pad.y) - 130 - r, L.play.y0 + cfg.arcTop + 10 + r, L.canopyY - 60 - r);
    var C = { x: cx, y: cy }, d = pad.x >= cx ? 1 : -1, E = { x: cx, y: cy + r };
    var rot0 = isFinite(from.rot) ? from.rot : 0, nx = Math.sin(rot0), ny = -Math.cos(rot0);
    var P0 = { x: from.x, y: from.y }, P1 = { x: P0.x + nx * cfg.liftLoop, y: P0.y + ny * cfg.liftLoop };
    var d1 = hyp(E.x - P1.x, E.y - P1.y), a = clamp(0.4 * d1, 60, 220), b = clamp(0.4 * d1, 60, 200);
    var P = pathNew();
    addLine(P, P0, P1, 5);
    var yTop = L.play.y0 + cfg.arcTop;
    if (ny < -0.2) a = Math.min(a, Math.max(10, (P1.y - yTop) / -ny));
    addCubic(P, P1, { x: P1.x + nx * a, y: P1.y + ny * a }, { x: E.x - d * b, y: E.y }, E, 48);
    var s0 = P.len;
    addArc(P, C, r, d, 0, TAU, 96);
    var s1 = P.len, side = E.x >= pad.x ? 1 : -1, d2 = hyp(pad.x - E.x, pad.y - E.y), hv = clamp(0.32 * d2, 110, 230), b2 = clamp(0.35 * d2, 60, 220);
    addCubic(P, E, { x: E.x + d * b2, y: E.y }, { x: pad.x + side * 0.3 * hv, y: clamp(Math.min(pad.y - hv, L.canopyY - 20), yTop, 1e9) }, { x: pad.x, y: pad.y }, 60);
    var T = clamp(P.len / cfg.loopV + (cfg.easeIn + cfg.easeOut) / 2, cfg.loopT[0], cfg.loopT[1]);
    var prof = makeProfile(P.len, T, 0, cfg.easeIn, cfg.easeOut);
    return { path: P, len: P.len, T: prof.T, prof: prof, loopS0: s0, loopS1: s1, centre: C, r: r, d: d, side: side, kind: 'loop', P0: P0 };
  }

  /* ================================================================ wind (breeze + gusts in the breezy chapter; DESIGN §5.3) */
  function WindModel(seed, cfg) {
    this.cfg = cfg || CONFIG; this.rng = new CR.RNG(seed === undefined ? 5 : seed);
    this.t = 0; this.wind = 0; this.gust = 0; this.gustDir = 0; this.mood = -1;
    this._next = 1e9; this._gT = -1; this._gA = 0; this.ph = this.rng.float(0, TAU); this.events = [];
  }
  WindModel.prototype.step = function (h, mood) {
    var c = this.cfg, s = ((mood | 0) % 4 + 4) % 4;
    if (s !== this.mood) { this.mood = s; this._gT = -1; this.gust = 0; this._next = s === c.gustMood ? this.rng.float(c.gustFirst[0], c.gustFirst[1]) : 1e9; }
    this.t += h;
    var amp = c.breeze[s], t = this.t;
    var base = amp * Math.sin(TAU * t / 11 + this.ph) * (0.65 + 0.35 * Math.sin(TAU * t / 4.3 + 2 * this.ph));
    if (s === c.gustMood) {
      this._next -= h;
      if (this._gT < 0 && this._next <= 0) {
        this._gT = 0; this.gustDir = this.rng.chance(0.8) ? 1 : -1; this._gA = this.rng.float(c.gustAmp[0], c.gustAmp[1]);
        this._next = this.rng.float(c.gustEvery[0], c.gustEvery[1]);
        this.events.push({ type: 'gust', dir: this.gustDir });
      }
      if (this._gT >= 0) {
        this._gT += h;
        var u = this._gT / c.gustTime, e = Math.sin(Math.PI * clamp(u, 0, 1));
        this.gust = e * e;
        if (u >= 1) { this._gT = -1; this.gust = 0; }
      }
    }
    this.wind = base + this.gustDir * this._gA * this.gust;
    return this.wind;
  };
  WindModel.prototype.drain = function () { var e = this.events; this.events = []; return e; };

  /* ================================================================ layout (DESIGN §2) */
  function hudBox(hk, W) { var best = null; for (var i = 0; i < hk.length; i++) { var b = hk[i]; if (b.x + b.w / 2 > W / 2 && b.y < 2 && (!best || b.y + b.h > best.y + best.h)) best = b; } return best; }
  function baseLayout(W, H, ins, cfg, hudKeep) {
    ins = insOf(ins);
    var portrait = H > W, tall = H / W > cfg.tallRatio, phone = (portrait ? H / W : W / H) > cfg.phoneRatio;
    var hk = keepBoxes(hudKeep), hb = hudBox(hk, W);
    var bx = ins.left + cfg.bubbleX, bubble;
    if (portrait) bubble = { x: bx, y: ins.top + cfg.bubbleYPort, w: W - bx - ins.right - cfg.bubbleX, h: phone ? cfg.bubbleHPortPhone : cfg.bubbleHPort };
    else bubble = { x: bx, y: ins.top + cfg.bubbleYLand, w: Math.min(phone ? cfg.bubbleMaxWPhone : cfg.bubbleMaxW, W - ins.right - cfg.bubbleRight - bx), h: cfg.bubbleHLand };
    if (hb && bubble.x + bubble.w > hb.x - 10 && bubble.y < hb.y + hb.h) {
      var room = hb.x - 12 - bubble.x;
      if (!portrait && room >= cfg.bubbleMinW) bubble.w = room;
      else bubble.y = Math.max(bubble.y, hb.y + hb.h + 8);
    }
    bubble.w = Math.max(0, bubble.w);
    var hud = { x: W - ins.right - cfg.hudW, y: 0, w: cfg.hudW + ins.right, h: ins.top + cfg.hudH };
    var band = bubble.y + bubble.h;
    if (portrait) band = Math.max(band, hud.y + hud.h);
    var play = { x0: ins.left, y0: band + cfg.bandGap, x1: W - ins.right, y1: H - ins.bottom - (portrait ? cfg.bottomPort : cfg.bottomLand) };
    var L = { W: W, H: H, ins: ins, portrait: portrait, tall: tall, phone: phone, bubble: bubble, hud: hud, play: play,
      safe: { x: ins.left, y: ins.top, w: W - ins.left - ins.right, h: H - ins.bottom - ins.top } };
    L.keep = [{ x: bubble.x, y: bubble.y, w: bubble.w, h: bubble.h, kind: 'bubble' }, { x: hud.x, y: hud.y, w: hud.w, h: hud.h, kind: 'hud' }];
    hk.forEach(function (b) { b.kind = 'hudKeep'; L.keep.push(b); });
    return L;
  }
  /** Rocket + Coco art metrics (layout fields rocketS, boboS, …; the local box of rocket + Coco, nozzle = (0, 0), nose up). */
  function rocketMetrics(L, cfg) {
    var R = rocketPoints(), B = boboPoints(), bk = R.boboScale > 0 ? R.boboScale : cfg.boboScale;
    var rH = L.phone ? cfg.rocketHPhone : cfg.rocketH;
    var up = Math.max(R.nozzle[1] - R.nose[1], (R.nozzle[1] - R.seat[1]) + bk * (B.waist[1] - B.box[1]));
    var rs = rH / Math.max(1, up), bs = bk * rs;
    L.rocketH = rH; L.rocketS = rs; L.boboS = bs; L.boboScale = bk; L.boboH = 200 * bs;
    L.rocketL = (R.nozzle[1] - R.nose[1]) * rs; L.rocketLc = (R.nozzle[1] - R.com[1]) * rs;
    L.seatUp = (R.nozzle[1] - R.seat[1]) * rs; L.seatDx = (R.seat[0] - R.nozzle[0]) * rs;
    var bx0 = L.seatDx + (B.box[0] - B.waist[0]) * bs, bx1 = L.seatDx + (B.box[2] - B.waist[0]) * bs;
    L.rocketBoxLocal = { x0: Math.min(-0.5 * R.w * rs, bx0), x1: Math.max(0.5 * R.w * rs, bx1), y0: -rH, y1: 4 };
    L.rocketW = L.rocketBoxLocal.x1 - L.rocketBoxLocal.x0;
    L.headUp = L.seatUp + (B.waist[1] - B.head[1]) * bs;
  }
  /** The axis-aligned box around the rocket + Coco standing with its nozzle at (x, y), rotated by rot (+ pad px). */
  function rocketBoxAt(L, x, y, rot, pad) {
    var b = L.rocketBoxLocal, c = Math.cos(rot || 0), s = Math.sin(rot || 0), x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    [[b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1]].forEach(function (p) {
      var X = x + p[0] * c - p[1] * s, Y = y + p[0] * s + p[1] * c;
      x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y);
    });
    pad = pad || 0;
    return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad };
  }
  /** Beach (home), sky, horizon, sea, shoreline, pad, slingshot, treasure map + stamp slots for a home width (landscape) and S. */
  function homeGeometry(L, cfg, S, homeW) {
    var W = L.W, H = L.H, ins = L.ins, P = L.play, yb = H - ins.bottom, j;
    var mw = L.phone ? cfg.mapWPhone : cfg.mapW, mh = L.phone ? cfg.mapHPhone : cfg.mapH, sd = L.phone ? cfg.stampDPhone : cfg.stampD;
    L.S = S; L.itemH = Math.max(cfg.itemK * S, L.phone && L.portrait ? cfg.itemMinPhonePort : cfg.itemMin);   // QA visual P2-4: things ≥ 100 px
    L.hitR = hitRAt(L, cfg); L.hitLift = cfg.hitLift; L.badgeR = cfg.badgeK * L.itemH;
    var map;
    if (!L.portrait) {
      var k = homeW / cfg.homeW;
      L.homeW = homeW;
      L.home = { x0: 0, x1: ins.left + homeW, y0: P.y0, y1: H };
      L.canopyY = yb - cfg.canopyUpLand;
      L.pad = { x: ins.left + cfg.padXLand * k, y: yb - cfg.padUpLand };
      L.sky = { x0: L.home.x1, x1: W - ins.right, y0: P.y0, y1: L.canopyY };
      mw = Math.min(mw, homeW - 2 * cfg.mapMargin + 10);
      map = { x0: ins.left + cfg.mapMargin, y0: P.y0 + cfg.mapTop };
    } else {
      var hh = Math.round(cfg.homeH * (L.tall ? cfg.homeTallK : 1));
      L.homeH = hh;
      L.home = { x0: 0, x1: W, y0: yb - hh, y1: H };
      L.canopyY = L.home.y0 + cfg.canopyDownPort;
      L.pad = { x: ins.left + cfg.padXPort, y: yb - cfg.padUpPort };
      L.sky = { x0: ins.left, x1: W - ins.right, y0: P.y0, y1: L.canopyY };
      mh = Math.min(mh, yb - L.canopyY - cfg.mapBeachGap - 40);
      map = { x0: W - ins.right - cfg.mapMargin - mw, y0: L.canopyY + cfg.mapBeachGap };
    }
    map.x1 = map.x0 + mw; map.y1 = map.y0 + mh;
    L.map = map;
    L.horizonY = Math.round(L.sky.y0 + cfg.horizonK * (L.canopyY - L.sky.y0));
    L.sea = { x0: 0, y0: L.horizonY, x1: W, y1: L.canopyY };
    // the treasure map's stamp stops: a gentle zig-zag across the map, then the X
    L.slots = [];
    var mx0 = map.x0 + 0.5 * sd + 6, mx1 = map.x1 - 0.5 * sd - 6, yLo = map.y0 + 0.66 * mh, yHi = map.y0 + 0.36 * mh, n = cfg.slots;
    for (j = 0; j < n; j++) L.slots.push({ x: Math.round(lerp(mx0, mx1, j / n)), y: Math.round(j % 2 ? yHi : yLo) });
    L.mapX = { x: Math.round(mx1), y: Math.round(n % 2 ? yHi : yLo) };
    L.lanternW = sd; L.lanternH = sd; L.stampD = sd; L.slotPitch = (mx1 - mx0) / n;
    var mp = cfg.mapKeepPad;
    L.mapBox = { x: map.x0 - mp, y: map.y0 - mp, w: mw + 2 * mp, h: mh + 2 * mp };
    L.vineBox = L.mapBox;   // the base's name (the keep box isles avoid)
    L.vine = { x: (map.x0 + map.x1) / 2, y0: map.y0, y1: map.y1 };
    rocketMetrics(L, cfg);
    var pad = L.pad;
    L.sling = { lx: pad.x - cfg.slingHalf, ly: pad.y - cfg.slingUp, rx: pad.x + cfg.slingHalf, ry: pad.y - cfg.slingUp, postY: pad.y + cfg.slingDown };
    L.pouch = { x: pad.x, y: pad.y - L.rocketLc };   // the rocket's centre of mass at rest = the pouch at rest
    L.maxPull = cfg.maxPull;
    L.platform = { x0: L.sling.lx, x1: L.sling.rx, y: pad.y };
    L.padBox = rocketBoxAt(L, pad.x, pad.y, 0, 0);
    var posts = { x: L.sling.lx - 14, y: L.sling.ly - 14, w: L.sling.rx - L.sling.lx + 28, h: L.sling.postY - L.sling.ly + 14 }, sb = unionBox(posts, L.padBox), sk = cfg.slingKeep;
    L.slingBox = { x: sb.x - sk, y: sb.y - sk, w: sb.w + 2 * sk, h: sb.h + 2 * sk };
    L.platformBox = L.slingBox;
    // surprise anchors: from CR.CanopyArt when loaded (the environment artist's art), else fallbacks
    var perch = null, lane = null;
    try { if (CR.CanopyArt && typeof CR.CanopyArt.toucanPerch === 'function') perch = CR.CanopyArt.toucanPerch(L); } catch (e) { perch = null; }
    try { if (CR.CanopyArt && typeof CR.CanopyArt.gibbonLiana === 'function') lane = CR.CanopyArt.gibbonLiana(L); } catch (e2) { lane = null; }
    if (!perch || !isFinite(perch.x) || !isFinite(perch.y)) perch = { x: L.sling.lx, y: L.sling.ly - 6 };   // the top of the left post
    if (!lane || !isFinite(lane.y)) lane = { x0: L.sky.x0, x1: L.sky.x1, y: Math.round(L.horizonY + 0.45 * (L.canopyY - L.horizonY)) };
    L.perch = { x: perch.x, y: perch.y };
    L.perchBox = { x: perch.x - cfg.toucanW / 2, y: perch.y - cfg.toucanH - 6, w: cfg.toucanW, h: cfg.toucanH + 10 };
    L.lane = L.liana = { x0: isFinite(lane.x0) ? lane.x0 : L.sky.x0, x1: isFinite(lane.x1) ? lane.x1 : L.sky.x1, y: lane.y };
    return L;
  }
  function hitRAt(L, cfg) { var r = cfg.hitK * (L.S * cfg.hitInner) + cfg.hitPad; return L.phone ? Math.max(r, cfg.hitPhone) : r; }
  /** An island's footprint box at top centre (x, y): S wide, from the top of its thing to the bottom of its foam ring (0.30·S below). */
  function isleFoot(L, x, y) { return { x: x - 0.5 * L.S, y: y - L.itemH, w: L.S, h: L.itemH + CONFIG.isleUnderK * L.S }; }
  /** A sandbar's footprint (the island at scale 0.6, no thing, + Coco's flag sticking up). */
  function stoneFoot(L, x, y) { var s = CONFIG.stoneScale * L.S; return { x: x - 0.5 * s - 4, y: y - 0.55 * s - 6, w: s + 8, h: (0.55 + CONFIG.isleUnderK) * s + 12 }; }
  function hitPt(L, x, y) { return { x: x, y: y - CONFIG.hitLift * L.itemH }; }
  function landAt(L, x, y, side, scale, rot) { var d = side * CONFIG.landSideK * L.S * (scale || 1), c = Math.cos(rot || 0), s = Math.sin(rot || 0); return { x: x + d * c, y: y + d * s }; }
  /** Grid points an island top centre may use under a relax level (DESIGN §2 rules) → [{x, y, hx, hy, r, b}]. */
  function isleCandidates(L, cfg, lv) {
    var R = cfg.relax[lv], out = [], st = cfg.gridStep, ins = L.ins, sky = L.sky;
    var xl = L.portrait ? ins.left + R.edge : Math.max(ins.left + R.edge, L.home.x1 + R.edge), xr = L.W - ins.right - R.edge;
    for (var y = L.horizonY + R.seaTop; y <= L.canopyY; y += st) {
      for (var x = sky.x0; x <= sky.x1; x += st) {
        var b = isleFoot(L, x, y);
        if (b.x < xl || b.x + b.w > xr || b.y < Math.max(ins.top + R.edge, sky.y0) || b.y + b.h > L.canopyY - R.canopy) continue;
        var ok = true;
        for (var k = 0; k < L.keep.length && ok; k++) if (boxGap(b, L.keep[k]) < R.keep) ok = false;
        if (!ok || boxGap(b, L.mapBox) < R.vine || boxGap(b, L.perchBox) < Math.min(R.vine, cfg.perchGap) || boxGap(b, L.slingBox) < R.obst) continue;
        var hp = hitPt(L, x, y);
        out.push({ x: x, y: y, hx: hp.x, hy: hp.y, r: L.hitR, b: b, bear: Math.atan2(y - L.pad.y, x - L.pad.x) });
      }
    }
    return out;
  }
  /** Clearance between two isle candidates: hit circles apart, footprints never overlap, bearings from the slingshot apart. */
  function sep(a, b, R) {
    var d = hyp(a.hx - b.hx, a.hy - b.hy) - a.r - b.r;
    if (boxGap(a.b, b.b) < 4) return Math.min(d, -1);
    if (R && R.bear > 0 && Math.abs(wrap(a.bear - b.bear)) < R.bear * Math.PI / 180) return Math.min(d, -0.5);
    return d;
  }
  /**
   * isleHomes(L, m, seed, cfg, o) — m island homes by seeded farthest-point sampling (with jitter) over the candidates, under the
   * strictest relax level that works. o = {obstacles: [boxes] (sandbars, …), start {x, y} (the slingshot pad: the flight-length rule
   * 200–1000 px at level 0), cache {}}. → [{x, y}] with .ok (level 0), .relax (0..2, 3 = forced).
   */
  function isleHomes(L, m, seed, cfg, o) {
    o = o || {};
    var cache = o.cache || {}, obs = o.obstacles || [], st = o.start, i, j, c;
    var best = null, bestMin = -1e9, bestLv = 3, bestLen = false;
    var passes = [];
    for (var q0 = 0; q0 < cfg.relax.length; q0++) { if (cfg.relax[q0].len && st) passes.push({ lv: q0, len: true }); passes.push({ lv: q0, len: false, min: st ? cfg.flightMinHard[q0] || 0 : 0 }); }
    for (var pi = 0; pi < passes.length; pi++) {
      var lv = passes[pi].lv, R = cfg.relax[lv], all = cache[lv] || (cache[lv] = isleCandidates(L, cfg, lv)), cand = [];
      for (i = 0; i < all.length; i++) {
        c = all[i];
        var ok = true;
        for (j = 0; j < obs.length && ok; j++) if (boxGap(c.b, obs[j]) < R.obst) ok = false;
        if (ok && passes[pi].len) { var d = hyp(c.x - st.x, c.y - st.y); if (d < cfg.flightMinD || d > cfg.flightMaxD) ok = false; }
        else if (ok && passes[pi].min > 0 && hyp(c.x - st.x, c.y - st.y) < passes[pi].min) ok = false;
        if (ok) cand.push(c);
      }
      if (cand.length < m) continue;
      var rng = new CR.RNG(((seed >>> 0) ^ (lv * 0x9e37)) >>> 0 || 1), cap = cfg.homeCapK * L.hitR, jit = cfg.homeJitK * L.hitR, lb = null, lm = -1e9;
      for (var t = 0; t < cfg.homeTries; t++) {
        var chosen = [rng.pick(cand)], pure = t >= cfg.homeTries - 3;
        while (chosen.length < m) {
          var bc = null, bs = -1e9;
          for (i = 0; i < cand.length; i++) {
            c = cand[i];
            var md = 1e9;
            for (j = 0; j < chosen.length; j++) md = Math.min(md, sep(c, chosen[j], R));
            if (!pure && md < R.gap) continue;
            var sc = pure ? md : Math.min(md, cap) + rng.next() * jit;
            if (sc > bs) { bs = sc; bc = c; }
          }
          if (!bc) break;
          chosen.push(bc);
        }
        if (chosen.length < m) continue;
        var mn = 1e9;
        for (i = 0; i < m; i++) for (j = i + 1; j < m; j++) mn = Math.min(mn, sep(chosen[i], chosen[j], R));
        if (mn > lm) { lm = mn; lb = chosen; }
        if (mn >= R.gap - 1e-9) break;
      }
      if (lb && lm > bestMin) { bestMin = lm; best = lb; bestLv = lv; bestLen = passes[pi].len; }
      if (lb && lm >= R.gap - 1e-9) { best = lb; bestLv = lv; bestMin = lm; bestLen = passes[pi].len; break; }
    }
    var out;
    if (!best) {
      out = [];
      for (i = 0; i < m; i++) out.push({ x: (L.sky.x0 + L.sky.x1) / 2 + (i - (m - 1) / 2) * L.S, y: (L.horizonY + L.canopyY) / 2 });
      out.ok = false; out.relax = 3; return out;
    }
    out = best.map(function (q) { return { x: q.x, y: q.y }; });
    out.relax = bestMin >= cfg.relax[bestLv].gap - 1e-9 ? bestLv : 3;
    out.ok = out.relax === 0; out.len = bestLen;
    return out;
  }
  /** The side of the island the rocket lands on: the side it comes from (the near side) — unless it would hang over the screen edge
   *  (or the island is right above the slingshot) and the other side has more room. */
  function landSide(L, cfg, start, T) {
    var s = start.x >= T.x ? 1 : -1, need = cfg.landSideK * L.S + 0.5 * (L.rocketW || 80) + 12;
    function room(sd) { return sd > 0 ? (L.W - L.ins.right) - (T.x + need) : (T.x - need) - L.ins.left; }
    if ((room(s) < 0 || Math.abs(start.x - T.x) < 0.3 * L.S) && room(-s) > room(s)) s = -s;
    return s;
  }
  /**
   * roundHomes(L, {k, m, seed, targets: [target index per flight]}, cfg, cache) — the homes of EVERY flight of a round, chained: flight
   * j's islands avoid the sandbars of flights < j (every flight starts from the slingshot).
   * → [{homes: [{x, y}], ti, side, start {x, y}, land {x, y} (the touchdown on the target), relax}]
   */
  function roundHomes(L, R, cfg, cache) {
    cache = cache || {};
    var budget = { n: cfg.homeBudget }, k = R.k, start = { x: L.pad.x, y: L.pad.y };
    function dfs(j, obst) {
      if (j >= k) return { list: [], cost: 0 };
      var best = null, tries = j === k - 1 ? 1 : cfg.homeRetries;
      for (var a = 0; a < tries; a++) {
        if (a > 0 && budget.n <= 0) break;
        budget.n--;
        var seed = ((R.seed >>> 0) + j * 7919 + a * 104729) >>> 0;
        var hm = isleHomes(L, R.m, seed, cfg, { obstacles: obst, start: start, cache: cache });
        var ti = clamp(R.targets[j] | 0, 0, R.m - 1), T = hm[ti], side = landSide(L, cfg, start, T);
        var land = landAt(L, T.x, T.y, side, 1, 0);
        var sf = stoneFoot(L, T.x, T.y); sf.kind = 'stone';
        var rest = dfs(j + 1, obst.concat([sf])), cost = (hm.relax ? 1 + hm.relax : 0) * 10 + rest.cost;
        if (!best || cost < best.cost) best = { list: [{ homes: hm, ti: ti, side: side, start: start, land: land, relax: hm.relax }].concat(rest.list), cost: cost };
        if (best.cost === 0) break;
      }
      return best;
    }
    return dfs(0, []).list;
  }
  var _cache = {}, _cacheN = 0, _cfgId = 0;
  function cfgKey(cfg) { if (!cfg.__id) Object.defineProperty(cfg, '__id', { value: ++_cfgId, enumerable: false }); return cfg.__id; }
  var FIT_KM = { 3: [3, 2], 4: [3, 3], 5: [4, 3], 6: [4, 3], 7: [4, 3] };   // the biggest round of each age (content tables)
  /** computeLayout(W, H, ins, cfg, age, hudKeep) — S is the age base, −6 px steps down to sMin (140), then (landscape) the home column
   *  narrows (272 → 230), until the age's biggest round (k × m, sandbars accumulating) fits under the strict rules for 6 test seeds;
   *  else `fits = false` with the smallest values (the homes then use the relax levels). */
  function computeLayout(W, H, ins, cfg, age, hudKeep) {
    var a = ageKey(age);
    var key = cfgKey(cfg) + '|' + W + 'x' + H + '|' + JSON.stringify(insOf(ins)) + '|' + a + '|' + JSON.stringify(keepBoxes(hudKeep)) + '|' + (CR.CanopyArt ? 1 : 0);
    if (_cache[key]) return JSON.parse(_cache[key]);
    var base = cfg.sBase[a], L = null, fits = false, km = FIT_KM[a], i;
    var bl0 = baseLayout(W, H, ins, cfg, hudKeep);
    if (bl0.phone && bl0.portrait) base = Math.round(base * cfg.phonePortSK);
    var hws = [], hw, Ss = [];
    for (hw = cfg.homeW; hw >= cfg.homeWMin - 1e-9; hw -= cfg.homeWStep) hws.push(hw);
    if (hws[hws.length - 1] > cfg.homeWMin) hws.push(cfg.homeWMin);
    for (var S0 = base; S0 >= cfg.sMin - 1e-9; S0 -= cfg.sStep) Ss.push(S0);
    var fcfg = merge(cfg, { homeTries: cfg.fitTries, homeBudget: cfg.fitBudget });
    function fitsAt(Sv, hwv) {
      var Lx = homeGeometry(baseLayout(W, H, ins, cfg, hudKeep), cfg, Sv, hwv), cache = {};
      for (var sd = 1; sd <= cfg.fitSeeds; sd++) {
        var rr = new CR.RNG(sd * 104729), tg = [];
        for (var j = 0; j < km[0]; j++) tg.push(rr.int(0, km[1] - 1));
        var rh = roundHomes(Lx, { k: km[0], m: km[1], seed: sd * 7919, targets: tg }, fcfg, cache);
        for (j = 0; j < rh.length; j++) if (rh[j].relax !== 0) return null;
      }
      return Lx;
    }
    for (var ci = 0; ci < hws.length && !fits; ci++) {
      var hit = -1;
      for (i = 0; i < Ss.length; i += 3) { var Lc = fitsAt(Ss[i], hws[ci]); if (Lc) { hit = i; L = Lc; break; } }
      if (hit < 0 && (Ss.length - 1) % 3 !== 0) { var Ll = fitsAt(Ss[Ss.length - 1], hws[ci]); if (Ll) { hit = Ss.length - 1; L = Ll; } }
      if (hit >= 0) {
        fits = true;
        for (i = Math.max(0, hit - 2); i < hit; i++) { var Lf = fitsAt(Ss[i], hws[ci]); if (Lf) { L = Lf; break; } }
      }
      if (bl0.portrait) break;
    }
    if (!fits) L = homeGeometry(baseLayout(W, H, ins, cfg, hudKeep), cfg, cfg.sMin, bl0.portrait ? 0 : cfg.homeWMin);
    L.fits = fits; L.age = a;
    if (++_cacheN > 300) { _cache = {}; _cacheN = 0; }
    _cache[key] = JSON.stringify(L);
    return L;
  }

  // ================================================================== World
  function World(opts) {
    opts = opts || {};
    this.cfg = merge(CONFIG, opts.config);
    this.seed = opts.seed !== undefined ? opts.seed : 1;
    this.rng = new CR.RNG(this.seed);
    this._crng = new CR.RNG((CR.RNG.hash(this.seed) ^ 0x51ed27) >>> 0);   // cosmetic randomness (phases, puffs, blinks, surprise spots)
    this.windModel = new WindModel((CR.RNG.hash(this.seed) ^ 0x2a7e11) >>> 0, this.cfg);
    this.age = CR.Content.ageOf(opts.age !== undefined ? opts.age : 4);
    this.lang = opts.lang === 'vi' ? 'vi' : 'en';
    this._pendingAge = this.age; this._pendingLang = this.lang;
    this.state = 'menu'; this.phase = null;
    this.level = 0; this.levels = []; this.topic = null; this.weather = 0;
    this.round = 0; this.roundsPerLevel = this.cfg.roundsPerLevel;
    this.stars = 0; this.levelStars = 0; this.roundStars = 0; this.misses = 0; this.streak = 0;
    this.time = 0; this.stateTime = 0; this.phaseTime = 0; this.alpha = 0; this._acc = 0;
    this.cur = null; this.talk = null; this.talkAnswered = null;
    this.isles = []; this.flight = 0; this.puffs = []; this.garland = []; this.trail = []; this.flyer = null; this.finale = null;
    this.ripples = []; this.splashes = [];
    this.aimPts = null; this.aimAlpha = 0; this.aimSnap = 0; this.toucan = null; this.gibbon = null; this.fireflies = null;
    this.hintHand = null; this.assistId = null; this.wipe = null; this.chosen = null;
    this.bobo = this.coco = { x: 0, y: 0, _px: 0, _py: 0, rot: 0, _prot: 0, mood: 'idle', moodT: 0, frame: 'idle', blink: false, blinkT: 3, lean: 0, leanV: 0, _plean: 0,
      _leanT: 0, _leanTo: 0, s: 0.35, scarf: 0, _pscarf: 0 };
    this.rocket = { x: 0, y: 0, _px: 0, _py: 0, rot: 0, _prot: 0, rotV: 0, state: 'parked', on: null, vx: 0, vy: 0, speed: 0, ax: 0, ay: 0,
      thrust: 0, _pthrust: 0, sq: 0, sqV: 0, sx: 1, sy: 1, _psx: 1, _psy: 1, hop: 0, hopV: 0, _phop: 0, scarf: 0, _pscarf: 0, t: 0,
      noseX: 0, noseY: 0, _pnoseX: 0, _pnoseY: 0, cx: 0, cy: 0, _pcx: 0, _pcy: 0, top: 0, s: 0.43, h: 150, kind: null };
    this.sling = { grab: false, px: 0, py: 0, vx: 0, vy: 0, _ppx: 0, _ppy: 0, tx: 0, ty: 0, aimId: null, snapped: 0, _psnapped: 0, t: 0, stretch: 0, _pstretch: 0,
      pouch: { x: 0, y: 0 }, _ppouchX: 0, _ppouchY: 0, qvx: 0, qvy: 0, attached: true, wob: 0, wobV: 0, _pwob: 0, power: 0, gx: 0, gy: 0, auto: null };
    this.finger = { x: 0, y: 0, down: false };
    this.wind = 0; this.gust = 0; this._breezeExt = 0;
    this.hudKeep = opts.hudKeep || null; this.lastTopics = null; this.surprise = null; this._surpriseOff = 0; this._surpriseRound = 1;
    this.events = []; this.sessions = 0;
    this._idleN = 0; this._idleT = 0; this._idleGap = this.cfg.idleTime; this._lastHintT = -1e9; this.levelStartTime = 0;
    this._talkAskT = 0; this._talkAsks = 0; this._g = null; this._noProg = 0; this._pendNP = false;
    this._usedKeys = []; this._prevRule = null; this._view = null; this._vp = null; this._homes = [];
    this._surpriseAt = -1; this._roundAssisted = false; this._riseDone = -1; this._modesSeen = {};
    this._fl = null; this._col = null; this._aimRot = 0; this._puffT = 0; this._bounce = null;
    this.setViewport(opts.width || 1280, opts.height || 720, opts.ins || null);
  }
  World.logicalSize = logicalSize;
  World.computeLayout = function (W, H, ins, cfg, age, hudKeep) { return computeLayout(W, H, ins, merge(CONFIG, cfg), age === undefined ? 4 : age, hudKeep); };
  World.isleHomes = function (L, m, seed, cfg, o) { return isleHomes(L, m, seed, merge(CONFIG, cfg), o); };
  World.roundHomes = function (L, R, cfg) { return roundHomes(L, R, merge(CONFIG, cfg)); };
  World.isleCandidates = function (L, cfg, lv) { return isleCandidates(L, merge(CONFIG, cfg), lv || 0); };
  World.isleFoot = isleFoot;
  World.stoneFoot = stoneFoot;
  World.hitPt = hitPt;
  World.landAt = landAt;
  World.rocketBoxAt = rocketBoxAt;
  World.planBallistic = function (S, E, L, cfg, o) { return planBallistic(S, E, L, merge(CONFIG, cfg), o); };
  World.balAt = balAt;
  World.balTau = function (P, t, cfg) { return balTau(P, t, merge(CONFIG, cfg)); };
  World.planLoop = function (from, L, cfg) { return planLoop(from, L, merge(CONFIG, cfg)); };
  World.pathAt = pathAt;
  World.profS = profS;
  World.profV = profV;
  World.kickFor = kickFor;
  World.boxGap = boxGap;
  World.boboPoints = World.cocoPoints = boboPoints;
  World.rocketPoints = rocketPoints;
  World.MOODS = MOODS;

  var P = World.prototype;
  Object.defineProperty(P, 'interactive', { get: function () { return this.state === 'round' && !!this.cur && this.flight < this.cur.k && this.phase === 'play'; } });
  Object.defineProperty(P, 'launch', { get: function () { return this.flight; } });   // the base's name
  P._emit = function (e) {
    var L = this.layout;
    if (e.x !== undefined) { e.x = clamp(+e.x || 0, 0, L.W); e.y = clamp(+e.y || 0, 0, L.H); }
    this.events.push(e);
  };
  P.drainEvents = function () { var e = this.events; this.events = []; return e; };
  P.setAge = function (a) { this._pendingAge = CR.Content.ageOf(a); };
  P.setLang = function (l) { this._pendingLang = l === 'vi' ? 'vi' : 'en'; };
  P.setBreeze = function (w) { this._breezeExt = isFinite(+w) ? +w : 0; };
  P._setState = function (s) { this.state = s; this.stateTime = 0; };
  P._setPhase = function (p) { this.phase = p; this.phaseTime = 0; };
  P._mood = function (m, t) { this.bobo.mood = m; this.bobo.moodT = t || this.cfg.moodTime[m] || 1; };
  P.skipTalk = function () { if (this.state === 'talk') this._levelDone(); };
  P.isleById = function (id) { for (var i = 0; i < this.isles.length; i++) if (this.isles[i].id === id) return this.isles[i]; return null; };
  P._skyCentre = function () { var L = this.layout, s = L.sky; return { x: (s.x0 + s.x1) / 2, y: (L.horizonY + L.canopyY) / 2 }; };
  P._target = function () {
    if (!this.cur || this.flight >= this.cur.k) return null;
    for (var i = 0; i < this.isles.length; i++) { var m = this.isles[i]; if (m.flight === this.flight && m.target && !m.visited) return m; }
    return null;
  };
  /** Coco's face point (speech events). */
  P._head = function () { var r = this.rocket, L = this.layout, u = L.headUp * r.sy; return { x: r.x + u * Math.sin(r.rot), y: r.y - r.hop - u * Math.cos(r.rot) }; };
  /** The rocket's centre of mass (the pouch point while it rests / is pulled). */
  P._com = function () { var r = this.rocket, Lc = this.layout.rocketLc * (r.sy || 1); return { x: r.x + Lc * Math.sin(r.rot), y: r.y - r.hop - Lc * Math.cos(r.rot) }; };

  /** The current question while it can be answered (phase play), else null. */
  P.prompt = function () {
    if (!this.interactive) return null;
    var c = this.cur, o = { promptKey: c.promptKey, params: c.params, rule: c.rule, nameKind: c.rule.nameKind, nameValue: c.rule.value, k: c.k, left: c.k - this.flight,
      mode: c.mode, flight: this.flight, launch: this.flight, row: this.flight };
    if (c.mode === 'countSeq') o.count = this.flight + 1;
    return o;
  };

  // ---------------------------------------------------------------- geometry + test hooks (logical px)
  P._hitPt = function (m) { return { x: m.x, y: m.y - this.cfg.hitLift * this.layout.itemH * m.scale }; };
  P._tappable = function (m) { return m.state === 'rest' || (m.state === 'rise' && m.rise > 0.6); };
  P.isleHit = function (id) { var m = this.isleById(id); if (!m || !this._tappable(m)) return null; var p = this._hitPt(m); return { x: p.x, y: p.y, r: this.layout.hitR, own: 0.5 * this.layout.S }; };
  P._isleAt = function (x, y) {
    var best = null, bd = 1e9, L = this.layout;
    for (var i = 0; i < this.isles.length; i++) {
      var m = this.isles[i];
      if (!this._tappable(m)) continue;
      var p = this._hitPt(m), d = hyp(x - p.x, y - p.y);
      if (d > L.hitR || d >= bd) continue;
      bd = d; best = { m: m, d: d, own: 0.5 * L.S };
    }
    return best;
  };
  /** The rocket + Coco box where it is now {x, y, w, h (axis-aligned, + 8 px), cx, cy}. */
  P.rocketBox = function () { var r = this.rocket, b = rocketBoxAt(this.layout, r.x, r.y - r.hop, r.rot, 8); b.cx = b.x + b.w / 2; b.cy = b.y + b.h / 2; return b; };
  P.boboHit = P.rocketBox;
  /** The rocket's centre (the grab point) {x, y, r (grab radius)}. */
  P.rocketHit = function () { var c = this._com(); return { x: c.x, y: c.y, r: this.cfg.grabR }; };
  P._clearOfKeep = function (x, y) { var K = this.layout.keep; for (var k = 0; k < K.length; k++) if (inBox(K[k], x, y)) return false; return true; };
  P._onScreen = function (x, y, m) { var L = this.layout; m = m || 0; return x >= L.ins.left + m && x <= L.W - L.ins.right - m && y >= L.ins.top + m && y <= L.H - L.ins.bottom - m; };
  P._onIsleBody = function (x, y) { var L = this.layout; for (var i = 0; i < this.isles.length; i++) { var m = this.isles[i]; if (this._tappable(m)) { var p = this._hitPt(m); if (hyp(x - p.x, y - p.y) <= 0.5 * L.S) return true; } } return false; };
  P._freeHit = function (x, y, r) {
    var ps = [[0, 0], [0, -0.5], [0.5, 0], [-0.5, 0], [0, 0.5], [0.4, -0.4], [-0.4, -0.4], [0.4, 0.4], [-0.4, 0.4]], nb = this.rocketBox(), c = this._com();
    for (var i = 0; i < ps.length; i++) {
      var px = x + ps[i][0] * r, py = y + ps[i][1] * r;
      if (!this._onIsleBody(px, py) && this._clearOfKeep(px, py) && this._onScreen(px, py, 6) && !inBox(nb, px, py) && hyp(px - c.x, py - c.y) > this.cfg.grabCore) return { x: px, y: py, r: r, cx: x, cy: y };
    }
    return null;
  };
  P._toucanPt = function () { var q = this.toucan; return q ? { x: q.x, y: q.y - q.hop - 0.5 * this.cfg.toucanH } : null; };
  P._gibbonPt = function () { var q = this.gibbon; return q ? { x: q.x, y: q.y } : null; };
  P.toucanHit = function () { var q = this.toucan; if (!q || q.state !== 'perch' || q.a < 0.6) return null; var p = this._toucanPt(); return this._freeHit(p.x, p.y, this.cfg.toucanR); };
  P.gibbonHit = function () { var q = this.gibbon; if (!q || q.state !== 'peek' || q.a < 0.6) return null; var p = this._gibbonPt(); return this._freeHit(p.x, p.y, this.cfg.gibbonR); };
  P.firefliesHit = function () { var q = this.fireflies; if (!q || q.state !== 'swarm' || q.a < 0.6) return null; return this._freeHit(q.x, q.y, this.cfg.fireflyR); };
  P.parrotHit = P.toucanHit; P.dolphinHit = P.gibbonHit; P.fishHit = P.firefliesHit;
  P._toucanAt = function (x, y) { var q = this.toucan; if (!q || q.state === 'out' || q.a < 0.3) return false; var p = this._toucanPt(); return hyp(x - p.x, y - p.y) <= this.cfg.toucanR; };
  P._gibbonAt = function (x, y) { var q = this.gibbon; if (!q || q.state === 'out' || q.a < 0.3) return false; var p = this._gibbonPt(); return hyp(x - p.x, y - p.y) <= this.cfg.gibbonR; };
  P._firefliesAt = function (x, y) { var q = this.fireflies; if (!q || q.state === 'out' || q.a < 0.3) return false; return hyp(x - q.x, y - q.y) <= this.cfg.fireflyR; };
  P.targets = function () { var t = this.interactive ? this._target() : null; return t ? [t.id] : []; };
  P.answer = function () { if (!this.interactive) return null; var t = this._target(); return t ? { isle: t.id, id: t.id } : null; };
  P._inSea = function (x, y) { var L = this.layout, s = L.sky; return x >= s.x0 && x <= s.x1 && y >= L.play.y0 && y <= L.canopyY + 40; };
  P._inSky = P._inSea;
  /** The touchdown point on an island: beside its thing (on the side the rocket comes from), on its top, following scale + roll. */
  P.landPt = function (m) { var p = landAt(this.layout, m.x, m.y, m.side || 1, m.scale, m.rot); p.side = m.side || 1; return p; };

  // ---------------------------------------------------------------- viewport
  P.setViewport = function (W, H, ins) { this._view = { W: W, H: H, ins: insOf(ins) }; this._relayout(false); };
  P._relayout = function (force) {
    var v = this._view;
    var key = v.W + 'x' + v.H + ':' + JSON.stringify(v.ins) + ':' + this.age + ':' + JSON.stringify(this.hudKeep || null);
    if (key === this._vp && !force) return false;
    var had = !!this.layout, prev = this.layout;
    this._vp = key;
    this.layout = computeLayout(v.W, v.H, v.ins, this.cfg, this.age, this.hudKeep);
    this.layout.hudKeep = keepBoxes(this.hudKeep);
    var L = this.layout, r = this.rocket;
    r.s = L.rocketS; r.h = L.rocketH; this.bobo.s = L.boboS;
    if (this.cur) this._applyHomes();
    if (had) this._snapAll(prev);
    else { r.x = r._px = L.pad.x; r.y = r._py = L.pad.y; }
    this._stepRocket(0); this._twinsRocket();
    var c = this._com(), s = this.sling; if (s.attached || !had) { s.pouch.x = s._ppouchX = c.x; s.pouch.y = s._ppouchY = c.y; s.qvx = s.qvy = 0; }
    return true;
  };
  P._applyHomes = function () {
    var self = this, L = this.layout, cur = this.cur, tg = [];
    (cur.launches || cur.rows).forEach(function (row) { var ti = 0; row.forEach(function (q) { if (q.target) ti = q.i; }); tg.push(ti); });
    this._homes = roundHomes(L, { k: cur.k, m: cur.m, seed: cur.seed, targets: tg }, this.cfg);
    this.isles.forEach(function (m) {
      var H = self._homes[m.flight], hm = H && H.homes[m.i];
      if (hm) { m.hx = hm.x; m.hy = hm.y; m.side = m.target ? H.side : landSide(L, self.cfg, H.start, hm); }
    });
  };
  /** Rotation / resize mid-round (DESIGN §5.2): every flight's homes are recomputed for the new screen (same seeds); islands and
   *  sandbars glide there in 0.3 s; trails are re-mapped (scaled, ends pinned onto the pad and the new stops); a pull is cancelled
   *  (the rocket springs back); a flight in progress re-plans from where it is (scaled into the new screen) with its remaining time. */
  P._snapAll = function (prev) {
    var L = this.layout, self = this, sx = prev && prev.W ? L.W / prev.W : 1, sy = prev && prev.H ? L.H / prev.H : 1;
    this.cancelDrag();
    var s = this.sling; s.px *= sx; s.py *= sy; s.vx = s.vy = 0;
    this.isles.forEach(function (m) {
      var ox = clamp(m.x, 0, L.W), oy = clamp(m.y, 0, L.H);
      m.gx = 0; m.gy = 0; m.gt = 1; self._placeIsle(m, 0);
      m.gx = ox - m.x; m.gy = oy - m.y; m.gt = 0;
      self._placeIsle(m, 0); self._twinIsle(m);
    });
    for (var j = 0; j < this.trail.length; j++) {
      var tr = this.trail[j], pp = tr.pts, n = pp.length;
      pp.forEach(function (q) { q.x *= sx; q.y *= sy; });
      if (!n) continue;
      var live = this._fl && this._fl.trail === tr, f = { x: L.pad.x, y: L.pad.y }, t = live ? null : this._stopPt(tr.to);
      var dfx = f.x - pp[0].x, dfy = f.y - pp[0].y, dtx = t ? t.x - pp[n - 1].x : 0, dty = t ? t.y - pp[n - 1].y : 0;
      for (var i = 0; i < n; i++) {
        var u = n > 1 ? i / (n - 1) : 1, q = pp[i];
        q.x = clamp(q.x + dfx * (1 - u) + dtx * u, L.ins.left + 4, L.W - L.ins.right - 4);
        q.y = clamp(q.y + dfy * (1 - u) + dty * u, L.play.y0 + 6, L.H - L.ins.bottom - 4);
      }
      this._trailLen(tr);
    }
    var r = this.rocket, F = this._fl;
    if (F) {
      r.x = clamp(r.x * sx, L.ins.left + 10, L.W - L.ins.right - 10); r.y = clamp(r.y * sy, L.play.y0 + 10, L.H - L.ins.bottom - 10);
      this._replan();
    }
    s.pouch.x = clamp(s.pouch.x * sx, 0, L.W); s.pouch.y = clamp(s.pouch.y * sy, 0, L.H);
    if (this.flyer) { var fl = this.flyer; fl.x0 = clamp(fl.x0 * sx, 0, L.W); fl.y0 = clamp(fl.y0 * sy, 0, L.H); }
    this.garland.forEach(function (q) { self._placeLantern(q); });
    this.puffs.forEach(function (d) { d.x = clamp(d.x * sx, 0, L.W); d.y = clamp(d.y * sy, 0, L.H); d._px = d.x; d._py = d.y; });
    this.ripples.forEach(function (d) { d.x *= sx; d.y *= sy; });
    this.splashes.forEach(function (d) { d.x *= sx; d.y *= sy; });
    if (this.phase === 'aim' && this.chosen) this._autoPullTarget();
    if (this.toucan) { var tq = this.toucan; if (tq.state === 'perch' || tq.state === 'in') { tq.state = 'perch'; tq.t = Math.max(0, tq.t); tq.a = 1; } tq.x = tq._px = L.perch.x; tq.y = tq._py = L.perch.y; }
    if (this.gibbon) { var gs = this._gibbonSpot(); if (gs && this.gibbon.state !== 'out') { var gq = this.gibbon; gq.spot = gs; gq.state = 'peek'; gq.t = Math.max(0, gq.t); gq.a = 1; gq.hx = gs.x; gq.wl = gs.y; this._poseGibbon(0); } else this.gibbon = null; }
    if (this.fireflies) { var fs = this._firefliesSpot(); if (fs) { this.fireflies.x = fs.x; this.fireflies.y = fs.y; } else this.fireflies = null; }
    if (this.hintHand) this._stepHint(0);
  };
  /** Where trail `id` ends: the touchdown on that island (sandbar scale), or null. */
  P._stopPt = function (id) {
    var m = this.isleById(id);
    if (!m) return null;
    return landAt(this.layout, m.hx, m.hy, m.side, m.scale, 0);
  };
  P._trailLen = function (tr) { var L = 0; for (var i = 1; i < tr.pts.length; i++) L += hyp(tr.pts[i].x - tr.pts[i - 1].x, tr.pts[i].y - tr.pts[i - 1].y); tr.len = L; return L; };

  // ---------------------------------------------------------------- session flow
  P.newSession = function (opts) {
    this.age = this._pendingAge; this.lang = this._pendingLang;
    this.cur = null;
    this._relayout(false);
    this.sessions++;
    this._clearRound(); this.state = 'menu';
    var last = (opts && opts.lastTopics) || this.lastTopics || null;
    this.levels = CR.Content.topicsFor(this.age, this.rng, last);
    this._surpriseOff = this.rng.int(0, Math.max(0, this.cfg.surpriseTypes.length - 1));
    this.stars = 0; this._prevRule = null;
    this.weather = 0;
    this._emit({ type: 'session', levels: this.levels.slice() });
    this.startLevel(0);
  };
  P._clearRound = function () {
    this.isles = []; this._homes = []; this._g = null; this.finger.down = false; this.flight = 0;
    this.toucan = null; this.gibbon = null; this.fireflies = null; this.flyer = null; this.finale = null; this.aimPts = null; this.aimAlpha = 0; this.aimSnap = 0;
    this.garland = []; this.trail = []; this.chosen = null; this.puffs = [];
    this.hintHand = null; this.assistId = null; this._surpriseAt = -1; this._riseDone = -1;
    this._fl = null; this._col = null; this._bounce = null; this._pendNP = false;
    var b = this.bobo; b.lean = b.leanV = 0; b._leanT = 0; b._leanTo = 0;
    var s = this.sling; s.grab = false; s.px = s.py = s.vx = s.vy = s.tx = s.ty = 0; s.aimId = null; s.snapped = 0; s.stretch = 0; s.auto = null;
    this._parkRocket(true);
  };
  /** The rocket parked in the pouch; `hard` also resets its springs. */
  P._parkRocket = function (hard) {
    var r = this.rocket, L = this.layout;
    r.state = 'parked'; r.on = null; r.kind = null; r.x = r._px = L.pad.x; r.y = r._py = L.pad.y;
    if (hard) { r.rot = r._prot = 0; r.rotV = 0; r.vx = r.vy = r.speed = 0; r.ax = r.ay = 0; r.sq = r.sqV = 0; r.thrust = r._pthrust = 0; r.hop = r.hopV = r._phop = 0; r.t = 0; }
    this._poseRocket();
  };
  P.startLevel = function (i) {
    if (!this.levels.length) this.levels = CR.Content.topicsFor(this.age);
    this.level = clamp(i | 0, 0, this.levels.length - 1);
    this.topic = this.levels[this.level];
    this.weather = this.level % 4;
    this.round = 0; this.levelStars = 0; this.levelStartTime = this.time;
    this.roundsPerLevel = this.cfg.roundsPerLevel;
    this.cur = null; this.talk = null; this.talkAnswered = null; this.surprise = null; this._usedKeys = []; this._prevRule = null; this._modesSeen = {};
    var SR = this.cfg.surpriseRounds || [2];
    this._surpriseRound = SR[this.rng.int(0, SR.length - 1)];
    this._clearRound(); this.wipe = null;
    this._relayout(false);
    this._setState('intro'); this.phase = null;
    this._mood('wave', 1.6);
    var c = this._skyCentre();
    this._emit({ type: 'level', level: this.level, topic: this.topic, weather: this.weather, mood: MOODS[this.weather], x: c.x, y: c.y });
  };
  P._surpriseType = function () {
    var ST = this.cfg.surpriseTypes;
    if (this.level === this.cfg.nightLevel && this.cfg.nightSurprise) return this.cfg.nightSurprise;
    if (!ST || !ST.length) return null;
    return ST[(this.level + this._surpriseOff) % ST.length];
  };
  P._newIsle = function (q) {
    var r = this._crng, c = this.cfg;
    return { id: q.id, flight: q.launch, launch: q.launch, row: q.launch, i: q.i, thing: q.thing, target: !!q.target, x: 0, y: 0, _px: 0, _py: 0, hx: 0, hy: 0,
      side: 1, seed: r.int(1, 1e6), state: 'hidden', rise: 0, _prise: 0, riseT: 0, _riseAt: 0, riseY: 0, yOff: 0, sub: 0, _psub: 0, _broke: false,
      dip: 0, _pdip: 0, dipV: 0, wob: 0, _pwob: 0, wobV: 0, wig: 0, _pwig: 0, wigV: 0, rot: 0, _prot: 0,
      gold: 0, _pgold: 0, glow: 0, active: 0, _pactive: 0, alpha: 0, _palpha: 0, scale: 1, _pscale: 1, stone: 0, _pstone: 0, stoneT: -1,
      flag: 0, _pflag: 0, flagV: 0, flagOn: false, aim: 0, _paim: 0,
      thingHop: 0, _pthingHop: 0, thingA: 0, _pthingA: 0, thingS: 1, _pthingS: 1, flash: 0, sinkT: 0, sway: 0,
      bobPh: r.float(0, TAU), bobHz: r.float(c.bobHz[0], c.bobHz[1]), swayPh: r.float(0, TAU), gx: 0, gy: 0, gt: 1, visited: false, count: -1, badge: null,
      _glowT: 0, _lastWrongT: -1e9, _sqNP: -1e9, _tExtra: 0 };
  };
  P._prepareRound = function () {
    var cfg = this.cfg;
    var rr = new CR.RNG((this.rng.next() * 4294967296) >>> 0);
    var sp = this.round === this._surpriseRound && this.round > 0 ? this._surpriseType() : null;
    var el = this.time - this.levelStartTime, sb = cfg.shortBudget, short = !!(sb && this.round > 0 && el > sb[Math.min(this.round, sb.length - 1)]);
    var cur = CR.Content.makeRound(this.topic, { age: this.age, lang: this.lang, rng: rr, roundIndex: this.round, surprise: sp, short: short, level: this.level,
      usedKeys: this._usedKeys, prevRule: this._prevRule, maxK: cfg.slots, maxDots: this.layout && this.layout.phone ? 8 : 0 });
    this._usedKeys.push(cur.key);
    this._clearRound();
    this.cur = cur; this.surprise = cur.surprise;
    this.misses = 0; this.streak = 0; this._mercy = 0; this._noProg = 0; this._roundAssisted = false; this.flight = 0;
    this._applyHomes();
    this._buildFlight(0);
    this._setState('round'); this._setPhase('wipe');
  };
  P._buildFlight = function (j) {
    var self = this, row = (this.cur.launches || this.cur.rows)[j], H = this._homes[j], L = this.layout;
    this.isles = this.isles.filter(function (m) { return m.state !== 'gone' && m.state !== 'hidden'; });
    row.forEach(function (q) {
      var m = self._newIsle(q), hm = H.homes[q.i];
      m.hx = hm.x; m.hy = hm.y; m.side = m.target ? H.side : landSide(L, self.cfg, H.start, hm);
      self._placeIsle(m, 0); self._twinIsle(m); self.isles.push(m);
    });
  };
  P._beginRise = function (first) {
    var cfg = this.cfg, cur = this.cur, self = this, i = 0;
    this._setState('round'); this._setPhase('rise');
    this._riseFirst = !!first; this._riseDone = -1;
    var lead = first ? cfg.riseLead : cfg.nextLead;
    this.isles.forEach(function (m) { if (m.flight === self.flight && m.state === 'hidden') m._riseAt = lead + (i++) * cfg.riseEach; });
    if (first) {
      this._roundT0 = this.time;
      this._idleT = 0; this._idleGap = cfg.idleTime; this._idleN = 0;
      this._mood('happy', 1.0);
      var c = this._skyCentre();
      this._emit({ type: 'round', round: this.round, topic: this.topic, surprise: cur.surprise, k: cur.k, m: cur.m, n: cur.n, mode: cur.mode, short: cur.short, key: cur.key, x: c.x, y: c.y });
    }
  };
  P._ask = function () {
    var cfg = this.cfg, cur = this.cur, M = this._head();
    this._idleT = 0; this._idleGap = cfg.idleTime; this._idleN = 0;
    this._mood('talk', 1.0);
    var modeFirst = !this._modesSeen[cur.mode]; this._modesSeen[cur.mode] = true;
    this._emit({ type: 'ask', promptKey: cur.promptKey, params: cur.params, rule: cur.rule, first: this.round === 0, modeFirst: modeFirst,
      round: this.round, k: cur.k, m: cur.m, mode: cur.mode, x: M.x, y: M.y });
    if (this.surprise) this._surpriseAt = this.time + this._crng.float(cfg.surpriseAt[0], cfg.surpriseAt[1]);
  };
  P._next = function () {
    var cur = this.cur, M = this._head();
    this._idleT = 0; this._idleGap = this.cfg.idleTime; this._idleN = 0;
    var e = { type: 'next', flight: this.flight, launch: this.flight, left: cur.k - this.flight, k: cur.k, mode: cur.mode, promptKey: cur.promptKey, params: cur.params, rule: cur.rule, x: M.x, y: M.y };
    if (cur.mode === 'countSeq') e.count = this.flight + 1;
    this._emit(e);
  };
  P._startTalk = function () {
    var rr = new CR.RNG((this.rng.next() * 4294967296) >>> 0);
    this.talk = CR.Content.makeTalk(this.topic, { age: this.age, lang: this.lang, rng: rr, level: this.level });
    this.talk.glowAnswer = false;
    this.talkAnswered = null; this._talkAskT = 0; this._talkAsks = 0;
    this.cur = null; this.phase = null;
    this._clearRound();
    this._setState('talk');
    this._mood('talk', 1.2);
    var c = this._skyCentre();
    this._emit({ type: 'talk', talk: this.talk, x: c.x, y: c.y });
  };
  P.talkAnswer = function (choiceId, auto) {
    if (this.state !== 'talk' || this.talkAnswered || !this.talk) return false;
    var ok = choiceId === this.talk.answer && !auto;
    this.talkAnswered = { choiceId: choiceId, correct: ok, auto: !!auto };
    if (ok) { this.stars += 1; this.levelStars += 1; this._mood('cheer'); } else this._mood(auto ? 'happy' : 'think');
    this.stateTime = 0;
    this._emit({ type: 'talkResult', correct: ok, choiceId: choiceId, answerId: this.talk.answer, auto: !!auto });
    return ok;
  };
  P._levelDone = function () { this._setState('levelDone'); this.phase = null; this._emit({ type: 'levelDone', level: this.level, stars: this.levelStars }); };

  // ---------------------------------------------------------------- input (logical px; ONE active pointer; a gesture = down … up)
  P._touch = function () { this._idleT = 0; this._idleGap = this.cfg.idleTime; };
  /**
   * pointerDown(x, y) → 'grab' (the slingshot, in play) | 'isle' (judged right / wrong) | 'squish' (an island outside play, or the same
   * wrong island again < 1 s) | 'toucan' | 'gibbon' | 'fireflies' | 'bobo' (outside play: the poke fires on release) | 'soft' | null.
   */
  P.pointerDown = function (x, y) {
    if (this._g || (this.state !== 'round' && this.state !== 'roundDone')) return null;
    this.finger.x = x; this.finger.y = y; this.finger.down = true;
    var g = this._g = { x0: x, y0: y, x: x, y: y, t: this.time, kind: 'tap', maxD: 0, result: null };
    this._touch();
    return (g.result = this._press(x, y, g));
  };
  P._press = function (x, y, g) {
    var mt = this._isleAt(x, y), onBody = mt && mt.d <= mt.own, play = this.interactive, c = this._com(), dR = hyp(x - c.x, y - c.y), cfg = this.cfg;
    var onRocket = inBox(this.rocketBox(), x, y) || dR <= cfg.grabCore;
    if (!onBody && !onRocket) {
      if (this._toucanAt(x, y)) { this._tapToucan(); g.kind = 'surprise'; return 'toucan'; }
      if (this._gibbonAt(x, y)) { this._tapGibbon(); g.kind = 'surprise'; return 'gibbon'; }
      if (this._firefliesAt(x, y)) { this._tapFireflies(); g.kind = 'surprise'; return 'fireflies'; }
    }
    if (play && (onRocket || (!onBody && dR <= cfg.grabR))) return this._grab(x, y, g);
    if (play && this.assistId && this._inSea(x, y) && !(mt && mt.m.id === this.assistId)) {   // assist: the next press in the lagoon picks the glowing target (a press ON it is the child's own answer)
      var a = this.isleById(this.assistId);
      if (a && a.state === 'rest') { this._roundAssisted = true; this._emit({ type: 'assist', id: a.id, from: mt ? mt.m.id : null, x: a.x, y: a.y }); this._right(a, { tap: true }); return 'isle'; }
    }
    if (mt && !mt.m.visited) {
      if (play && mt.m.flight === this.flight && mt.m.state === 'rest') {
        if (mt.m.target) { this._right(mt.m, { tap: true }); return 'isle'; }
        return this._wrong(mt.m) ? 'isle' : 'squish';
      }
      if (!play) { this._squish(mt.m, { early: true }); return 'squish'; }
    }
    if (onRocket) { g.kind = 'bobo'; return 'bobo'; }
    return this._soft(x, y, play);
  };
  P._squish = function (m, o) {
    m.dipV += kickFor(this.cfg.earlyDip, this.cfg.dipOmega, this.cfg.dipZeta);
    var e = { type: 'squish', id: m.id, x: m.x, y: m.y }; for (var k in o) e[k] = o[k];
    this._emit(e);
  };
  P._soft = function (x, y, play) {
    var near = this._nearSurprise(x, y);
    this._emit(near ? { type: 'soft', x: x, y: y, near: near } : { type: 'soft', x: x, y: y });
    if (play && !near) this._noProgress(false);
    return 'soft';
  };
  P._nearSurprise = function (x, y) {
    var c = this.cfg, d = c.surpriseNear, p;
    if (this.gibbon && this.gibbon.state !== 'out') { p = this._gibbonPt(); if (hyp(x - p.x, y - p.y) <= c.gibbonR + d) return 'gibbon'; }
    if (this.toucan && this.toucan.state !== 'out') { p = this._toucanPt(); if (hyp(x - p.x, y - p.y) <= c.toucanR + d) return 'toucan'; }
    if (this.fireflies && this.fireflies.state !== 'out' && hyp(x - this.fireflies.x, y - this.fireflies.y) <= c.fireflyR + d) return 'fireflies';
    return null;
  };

  // ---------------------------------------------------------------- the slingshot (DESIGN §5.2)
  P._grab = function (x, y, g) {
    var s = this.sling, c = this._com();
    g.kind = 'sling';
    s.grab = true; s.t = 0; s.auto = null;
    s.gx = x - s.px; s.gy = y - s.py;   // the grab point (the finger minus the rocket's current offset: no jump)
    s.tx = s.px; s.ty = s.py;
    this.rocket.state = 'pull';
    this._emit({ type: 'grab', x: c.x, y: c.y });
    this._pullTo(x, y);
    return 'grab';
  };
  /** The pull vector limits: |p| ≤ maxPull and the pulled rocket stays on screen (minus insets). */
  /** The pull limits: |p| ≤ maxPull and the pulled rocket stays on screen (minus insets). A finger beyond them shortens the pull ALONG
   *  its own direction (the aim never bends at a screen edge). */
  /** The lean the pulled rocket takes for a pull p (as _stepRocket: opposite the pull, × 0.8, ≤ 1.1 rad, growing over the first 60 px). */
  P._pullLean = function (px, py) { var c = this.cfg, n = hyp(px, py); return n > 4 ? clamp(Math.atan2(-px, py) * c.pullLean * clamp(n / 60, 0, 1), -c.pullLeanMax, c.pullLeanMax) : 0; };
  /** Does the whole rocket (tilted as pulled) stay inside the safe screen minus pullEdge? */
  P._pullFits = function (px, py, rot) {
    var L = this.layout, e = 4, b = rocketBoxAt(L, L.pad.x + px, L.pad.y + py, rot === undefined ? this._pullLean(px, py) : rot, 0);
    return b.x >= L.ins.left + e && b.x + b.w <= L.W - L.ins.right - e && b.y >= L.ins.top + e && b.y + b.h <= L.H - L.ins.bottom - e;
  };
  P._clampAlong = function (px, py) {
    if (this._pullFits(px, py)) return 1;
    var lo = 0, hi = 1;
    for (var i = 0; i < 18; i++) { var mid = (lo + hi) / 2; if (this._pullFits(px * mid, py * mid)) lo = mid; else hi = mid; }
    return lo;
  };
  /** The pull limits: |p| ≤ maxPull and the WHOLE pulled (tilted) rocket stays on screen (QA P3-1). A finger beyond them shortens the
   *  pull ALONG its own direction — the aim never bends (a sideways bend gained ≤ 4 % length and could flip the aim to a neighbour). */
  P._clampPull = function (px, py) {
    var L = this.layout, n = hyp(px, py);
    if (n > L.maxPull) { px *= L.maxPull / n; py *= L.maxPull / n; }
    var k = this._clampAlong(px, py);
    return { x: px * k, y: py * k };
  };
  /** The longest pull (≤ len) along the unit direction (ux, uy) inside the limits. */
  P._pullAlong = function (ux, uy, len) { len = Math.min(len, this.layout.maxPull); var k = this._clampAlong(ux * len, uy * len) * 0.995; return { x: ux * len * k, y: uy * len * k, len: len * k }; };
  P._pullTo = function (x, y) {
    var s = this.sling, q = this._clampPull(x - s.gx, y - s.gy);
    s.tx = q.x; s.ty = q.y;
    this._updateAim(true);
  };
  /** The bearing (unit vector) from the slingshot to an island. */
  P._bearing = function (m) { var L = this.layout, dx = m.x - L.pad.x, dy = m.y - L.pad.y, d = hyp(dx, dy) || 1; return { x: dx / d, y: dy / d }; };
  /** Aim help: the island the pull (tx, ty) points at (d = −pull within ±cone of its bearing, nearest angle wins; else the pull itself —
   *  a forwards drag — within the same cone); with the assist armed: the target. → isle | null */
  P._aimFor = function (px, py, noAssist) {
    var cfg = this.cfg, n = hyp(px, py), s = this.sling;
    if (n < 8) return null;
    if (this.assistId && !noAssist) { var a = this.isleById(this.assistId); if (a && this._tappable(a)) return a; }
    var cone = (cfg.aimCone[this.age] || 40) * Math.PI / 180, keep = cfg.aimKeep * Math.PI / 180, self = this, D = Math.PI / 180;
    var fav = (typeof cfg.aimFavor === 'object' && cfg.aimFavor ? cfg.aimFavor[this.age] : cfg.aimFavor) || 0, hold = cfg.aimHold || 0;
    // nearest angle wins, the target's angle counting aimFavor° smaller (a small magnet) and the snapped one's aimHold° (hysteresis)
    function pick(dx, dy, single) {
      var best = null, ba = 1e9, nIn = 0;
      for (var i = 0; i < self.isles.length; i++) {
        var m = self.isles[i];
        if (m.flight !== self.flight || m.visited || !self._tappable(m)) continue;
        var b = self._bearing(m), ang = Math.acos(clamp(b.x * dx + b.y * dy, -1, 1)), lim = cone + (m.id === s.aimId ? keep : 0);
        if (ang > lim) continue;
        nIn++;
        var eff = ang - (m.target ? fav : 0) * D - (m.id === s.aimId ? hold : 0) * D;
        if (eff < ba) { ba = eff; best = m; }
      }
      return single && nIn !== 1 ? null : best;
    }
    // a forwards drag (towards an island) aims only when exactly one island lies in that cone (QA P3-2: no accidental far island)
    return pick(-px / n, -py / n, false) || pick(px / n, py / n, true);
  };
  P._updateAim = function (emit) {
    var s = this.sling, m = this._aimFor(s.tx, s.ty), id = m ? m.id : null;
    if (id !== s.aimId) {
      s.aimId = id; s.aimT = this.time;
      if (emit) this._emit(m ? { type: 'aimChange', id: id, x: m.x, y: m.y } : { type: 'aimChange', id: null, x: this.layout.pad.x, y: this.layout.pad.y });
    }
    this._makeAimPts();
  };
  /** The dotted arc from where the rocket is now: to the aimed island's landing point, or a short arc into the water near the
   *  slingshot when nothing is aimed (none for a tiny pull). */
  P._makeAimPts = function () {
    var s = this.sling, r = this.rocket, L = this.layout, cfg = this.cfg, m = s.aimId ? this.isleById(s.aimId) : null, n = hyp(s.tx, s.ty);
    if (!m && n < 12) { this.aimPts = null; this._aimPlan = null; return; }
    var S = { x: r.x, y: r.y }, E;
    if (m) E = this.landPt(m);
    else {
      var reach = cfg.plopReach[0] + cfg.plopReach[1] * n, dx = -s.tx / n, dy = -s.ty / n;
      E = { x: clamp(L.pad.x + dx * reach, L.ins.left + 30, L.W - L.ins.right - 30), y: clamp(L.pad.y + dy * reach, L.horizonY + 20, L.canopyY - 10) };
      if (E.y > L.canopyY - 12) E.y = L.canopyY - 12;
    }
    var plan = planBallistic(S, E, L, cfg, m ? {} : { apex: 60, chord: 20, spin: false });
    this._aimPlan = plan; this.aimPts = plan.aim; this._aimEnd = E;
  };
  P.pointerMove = function (x, y) {
    var g = this._g;
    if (!g) return;
    g.maxD = Math.max(g.maxD, hyp(x - g.x0, y - g.y0));
    this.finger.x = x; this.finger.y = y; g.x = x; g.y = y;
    if (g.kind === 'sling' && this.sling.grab) {
      if (!this.interactive) { this._dropPull(); g.kind = 'tap'; return; }
      this._pullTo(x, y);
    }
  };
  /** → 'launch' | 'plop' | 'pokeBobo' | 'up' | null */
  P.pointerUp = function (x, y) {
    var g = this._g;
    this._g = null; this.finger.down = false;
    if (!g) return null;
    if (x === undefined) { x = g.x; y = g.y; }
    var mv = Math.max(g.maxD, hyp(x - g.x0, y - g.y0)), cfg = this.cfg;
    if (g.kind === 'sling') {
      var s = this.sling;
      if (!s.grab) return 'up';
      if (!this.interactive) { this._dropPull(); return 'up'; }
      this._pullTo(x, y);
      var pl = hyp(s.tx, s.ty), m = s.aimId ? this.isleById(s.aimId) : null;
      s.grab = false;
      if (pl >= cfg.pullMin && m) {
        s.power = clamp(pl / this.layout.maxPull, 0, 1);
        if (m.target || this.assistId === m.id) {
          if (this.assistId === m.id && !m.target) m = this._target();
          var own = this.assistId ? this._aimFor(s.tx, s.ty, true) : m;
          // the round is "assisted" only when the assist changed the outcome (QA P2-1): the child's own correct aim stays theirs
          if (this.assistId && !(own && own.target)) { this._roundAssisted = true; this._emit({ type: 'assist', id: m.id, from: own ? own.id : null, x: m.x, y: m.y }); }
          this._right(m, { sling: true });
        } else {
          // mercy (playtest R1): an ambiguous wrong release (the target lay < mercyDeg° further off the pull than the aimed island) is a
          // slip — it still flies, lands, bounces and counts for every hint rule; only the star is forgiven
          var tg = this._target(), nn = hyp(s.tx, s.ty) || 1, dx = -s.tx / nn, dy = -s.ty / nn, bm = this._bearing(m);
          if (bm.x * dx + bm.y * dy < 0) { dx = -dx; dy = -dy; }   // a forwards drag aims with +p
          var am = Math.acos(clamp(bm.x * dx + bm.y * dy, -1, 1)), at = 9;
          if (tg) { var bt = this._bearing(tg); at = Math.acos(clamp(bt.x * dx + bt.y * dy, -1, 1)); }
          m._slip = (at - am) * 180 / Math.PI < (cfg.mercyDeg || 0);
          this._release(m, true);
        }
        return 'launch';
      }
      if (pl >= cfg.pullMin) { this._plop(); return 'plop'; }
      this._dropPull();
      var quick = this.time - g.t < cfg.tapTime && mv < cfg.tapMovePx;
      var res = quick ? this._pokeBobo() : 'up';
      this._slingHint();
      return res;
    }
    if (g.kind === 'bobo' && mv < cfg.tapMovePx && (this.state === 'round' || this.state === 'roundDone')) return this._pokeBobo() || 'up';
    return 'up';
  };
  /** The finger left (touchcancel / pause / rotation): the gesture ends without a judgement; a pull springs back. */
  P.cancelDrag = function () { if (this._g && this._g.kind === 'sling') this._dropPull(); this._g = null; this.finger.down = false; };
  P.pointerCancel = P.cancelDrag;
  P._dropPull = function () {
    var s = this.sling;
    s.grab = false; s.tx = 0; s.ty = 0; s.aimId = null; s.auto = null;
    if (this.rocket.state === 'pull') this.rocket.state = 'parked';
  };
  /** A release with no island aimed: not a mistake — the rocket springs back (it overshoots and wobbles), a drip plops into the water
   *  where the arc pointed; counts as a soft press. */
  P._plop = function () {
    var E = this._aimEnd || { x: this.layout.pad.x, y: this.layout.canopyY - 20 };
    this._dropPull();
    this.sling.wobV += kickFor(0.5 * this.cfg.twangWob, this.cfg.wobOmegaB, this.cfg.wobZetaB);
    this._ripple(E.x, E.y, 8, 40, 0.7); this._splash(E.x, E.y, 0.5);
    this._emit({ type: 'plop', x: E.x, y: E.y });
    if (this.interactive) this._noProgress(false);
  };
  /** The demo hand pulls the rocket back for the target (a short tap / a too-short pull on the rocket). */
  P._slingHint = function () {
    var m = this._target(), c = this.layout.pouch, cfg = this.cfg;
    if (!m || !this.interactive) return;
    var f = this.pullFor(m.id);
    this.hintHand = { drag: true, id: m.id, from: { x: c.x, y: c.y }, to: { x: f.x, y: f.y }, x: c.x, y: c.y, _px: c.x, _py: c.y, t: 0, press: 0, alpha: 0, time: 0, T: cfg.slingHintTime };
    this._stepHint(0);
    this._emit({ type: 'slingHint', id: m.id, from: { x: c.x, y: c.y }, to: { x: f.x, y: f.y }, x: c.x, y: c.y });
  };
  /** A finger point (logical px) that aims at island `id` when the rocket is grabbed at its centre and pulled there (tests, the bot,
   *  the demo hand): the pull points away from the island's bearing, 0.7·maxPull long (shorter where the screen edge limits it).
   *  → {x, y, px, py} | null */
  P.pullFor = function (id, k) {
    var m = this.isleById(id), L = this.layout;
    if (!m) return null;
    var b = this._bearing(m), p = this._pullAlong(-b.x, -b.y, (k || this.cfg.pullForK) * L.maxPull), c = L.pouch;
    return { x: c.x + p.x, y: c.y + p.y, px: p.x, py: p.y };
  };
  /** The tap path: the target pull the band pulls itself back to (phase aim). */
  P._autoPullTarget = function () {
    var m = this.isleById(this.chosen);
    if (!m) return;
    var f = this.pullFor(m.id), s = this.sling;
    s.auto = { x: f.px, y: f.py };
  };
  /** The slingshot each step: the rocket offset springs to the finger target (ω 26, ζ 0.7; the tap path: towards the auto-pull,
   *  smoothstep over aimPull); the pouch follows the rocket's centre while attached, else it is a free damped spring point (the band
   *  twangs after a release); wob = the band's wobble spring (kicked on release / landing / plop). */
  P._stepSling = function (h) {
    var s = this.sling, cfg = this.cfg, r = this.rocket, L = this.layout;
    var tx = s.tx, ty = s.ty;
    if (r.state === 'aim' && s.auto) { var u = smooth(this.phaseTime / cfg.aimPull); tx = s.auto.x * u; ty = s.auto.y * u; s.tx = tx; s.ty = ty; }
    else if (!s.grab) { tx = 0; ty = 0; s.tx = 0; s.ty = 0; }
    var inPouch = !this._fl && (r.state === 'parked' || r.state === 'pull' || r.state === 'aim' || r.state === 'home');
    if (inPouch) {
      s.vx += (cfg.pullOmega * cfg.pullOmega * (tx - s.px) - 2 * cfg.pullZeta * cfg.pullOmega * s.vx) * h; s.px += s.vx * h;
      s.vy += (cfg.pullOmega * cfg.pullOmega * (ty - s.py) - 2 * cfg.pullZeta * cfg.pullOmega * s.vy) * h; s.py += s.vy * h;
    } else { s.px = s.py = s.vx = s.vy = 0; }
    s.stretch = clamp(hyp(s.px, s.py) / L.maxPull, 0, 1);
    spring(s, 'wob', 'wobV', 0, cfg.wobOmegaB, cfg.wobZetaB, h);
    s.wob = clamp(s.wob, -1.5, 1.5);
    var c = this._com(), rest = L.pouch;
    s.attached = inPouch;
    if (inPouch) { s.pouch.x = c.x; s.pouch.y = c.y; s.qvx = 0; s.qvy = 0; }
    else {
      var w = cfg.bandOmega, z = cfg.bandZeta;
      s.qvx += (w * w * (rest.x - s.pouch.x) - 2 * z * w * s.qvx) * h; s.pouch.x += s.qvx * h;
      s.qvy += (w * w * (rest.y - s.pouch.y) - 2 * z * w * s.qvy) * h; s.pouch.y += s.qvy * h;
      var ox = s.pouch.x - rest.x, oy = s.pouch.y - rest.y, on = hyp(ox, oy);
      if (on > cfg.bandMax) { s.pouch.x = rest.x + ox * cfg.bandMax / on; s.pouch.y = rest.y + oy * cfg.bandMax / on; }
    }
    if (s.grab) s.t += h;
    if (s.grab || (r.state === 'aim' && s.auto)) this._makeAimPts();
    s.snapped += ((s.aimId && (s.grab || r.state === 'aim') ? 1 : 0) - s.snapped) * Math.min(1, h * 12);
    this.aimSnap = s.snapped;
  };

  P._right = function (m, o) {
    var cfg = this.cfg, cur = this.cur, t = m.thing, j = this.flight;
    o = o || {};
    this.streak = 0; this._noProg = 0; this._touch();
    m._glowT = 0; this.assistId = null; this.hintHand = null;
    var ev = { type: 'right', id: m.id, thing: t, rule: cur.rule, mode: cur.mode, flight: j, launch: j, row: j, k: cur.k, left: cur.k - j - 1, misses: this.misses, sling: !!o.sling, x: m.x, y: m.y };
    if (cur.mode === 'countSeq') ev.count = j + 1;
    if (cur.mode === 'countSel') ev.n = t.n;
    if (t.kind === 'animal') ev.home = t.home;
    this._emit(ev);
    this.chosen = m.id;
    m.dipV += kickFor(cfg.rightDip, cfg.dipOmega, cfg.dipZeta);
    if (o.sling) { this._release(m, false); return; }
    // the tap path: the band pulls itself back towards the island (0.5 s), holds (the countdown), then launch
    var s = this.sling;
    s.grab = false; s.aimId = m.id;
    this._autoPullTarget();
    this.rocket.state = 'aim';
    this._setPhase('aim');
    this._mood('look', cfg.aimTime + 3);
    var f = s.auto ? hyp(s.auto.x, s.auto.y) : 0;
    this._aimRot = clamp(Math.atan2(-s.auto.x, s.auto.y) * cfg.pullLean, -cfg.pullLeanMax, cfg.pullLeanMax);
    this._emit({ type: 'aim', id: m.id, angle: this._aimRot, pull: f, x: this.rocket.x, y: this.rocket.y });
  };
  /** Let go: the rocket flies from where it is now (right or wrong island). */
  P._release = function (m, wrong) {
    this.chosen = m.id;
    this._launch(m, { wrong: wrong });
  };
  P._wrong = function (m, o) {
    var cfg = this.cfg, cur = this.cur, t = m.thing, b = this.bobo, sg = m.x >= this.rocket.x ? 1 : -1;
    o = o || {};
    m.wobV += kickFor(cfg.wrongWob, cfg.wobOmega, cfg.wobZeta) * (this._crng.chance(0.5) ? 1 : -1);
    m.wigV += kickFor(cfg.wrongWig, cfg.wigOmega, cfg.wigZeta) * (this._crng.chance(0.5) ? 1 : -1);
    b._leanTo = sg * cfg.leanWrong; b._leanT = cfg.leanHold;
    if (!o.landed && this.time - m._lastWrongT < cfg.sameWrongWindow) {   // the same island again within 1 s: only a squish
      m._lastWrongT = this.time;
      this._squish(m, { repeat: true });
      if (this.time - m._sqNP > cfg.repeatNoProgress) { m._sqNP = this.time; this._noProgress(false); }
      return false;
    }
    m._lastWrongT = this.time;
    var slip = !!(o.landed && m._slip); m._slip = false;
    this.misses++; this.streak++; if (slip) this._mercy = (this._mercy || 0) + 1;
    this._mood('oops');
    var want = { kind: cur.rule.kind, value: cur.rule.value, nameKind: cur.rule.nameKind, promptKey: cur.promptKey, params: cur.params, left: cur.k - this.flight };
    if (cur.mode === 'countSeq') want.count = this.flight + 1;
    var ev = { type: 'wrong', id: m.id, thing: t, got: { nameKind: t.nameKind, nameValue: t.nameValue }, want: want, rule: cur.rule, mode: cur.mode, flight: this.flight,
      launch: this.flight, row: this.flight, streak: this.streak, misses: this.misses, landed: !!o.landed, slip: slip, x: m.x, y: m.y };
    this._emit(ev);
    if (o.landed) { this._pendNP = true; return true; }   // the hint (2 misses) comes when the rocket is home again (phase play)
    var h0 = this._lastHintT;
    this._noProgress(true);
    if (this._lastHintT !== h0) ev.hint = true;
    return true;
  };
  P._noProgress = function (miss) {
    var cfg = this.cfg;
    this._noProg++;
    var missHint = miss && this.misses >= cfg.hintAfterMisses;
    if (missHint || this._noProg >= cfg.hintAfterSoft) this._autoHint(false, missHint);
    if (this._noProg >= cfg.assistAfter && !this.assistId) {
      var a = this._target();
      if (a) { this.assistId = a.id; this._emit({ type: 'assistArmed', id: a.id, x: a.x, y: a.y }); }
    }
  };
  P._pokeBobo = function () {
    var a = this.prompt(), M = this._head(), r = this.rocket;
    this._touch();
    this._mood('giggle');
    var ev = { type: 'pokeBobo', x: M.x, y: M.y };
    if (a) { ev.promptKey = a.promptKey; ev.params = a.params; ev.rule = a.rule; ev.left = a.left; ev.mode = a.mode; } else ev.busy = true;
    this._emit(ev);
    if (!this._fl && r.hop <= 0.01 && r.hopV === 0) r.hopV = Math.sqrt(2 * this.cfg.bounceG * this.cfg.pokeBounce);
    return 'pokeBobo';
  };

  // ---------------------------------------------------------------- the flight
  P._launch = function (m, o) {
    var cfg = this.cfg, L = this.layout, r = this.rocket, s = this.sling;
    o = o || {};
    if (!m) { this._setPhase('play'); r.state = 'parked'; return; }
    var lp = this.landPt(m), from = { x: r.x, y: r.y - r.hop };
    var F = planBallistic(from, lp, L, cfg);
    var tr = o.wrong ? null : { pts: [{ x: from.x, y: from.y }], from: 'pad', to: m.id, flight: this.flight, len: 0, lit: 0, _plit: 0 };
    if (tr) this.trail.push(tr);
    this._fl = { kind: 'flight', id: m.id, plan: F, t: 0, E0: { x: lp.x, y: lp.y }, trail: tr, wrong: !!o.wrong, base: r.rot, baseV: r.rotV, started: this.time };
    r.state = 'fly'; r.kind = 'flight'; r.on = null; r.t = 0; r.hop = r.hopV = 0; r.thrust = 0.8;
    var v0 = balAt(F, 0);
    s.qvx = v0.vx * 0.6; s.qvy = v0.vy * 0.6; s.grab = false; s.tx = s.ty = 0; s.auto = null; s.aimId = null;
    s.wobV += kickFor(cfg.twangWob, cfg.wobOmegaB, cfg.wobZetaB);
    this._puffT = 0;
    this._mood('look', F.T + 0.5);
    this._setPhase('flight');
    this._emit({ type: 'launch', id: m.id, flight: this.flight, power: s.power || 0, tap: !!o.tap, wrong: !!o.wrong, dur: F.T, x: from.x, y: from.y });
    s.power = 0;
  };
  /** The rocket goes home into the pouch on a ballistic arc ('home' after a collect, 'bounce' after a wrong landing). */
  P._goHome = function (kind) {
    var cfg = this.cfg, L = this.layout, r = this.rocket, from = { x: r.x, y: r.y }, E = { x: L.pad.x, y: L.pad.y }, d = hyp(E.x - from.x, E.y - from.y);
    var T = kind === 'bounce' ? cfg.bounceT : clamp(cfg.homeT[0] + d / cfg.homeTK, cfg.homeT[0], cfg.homeT[1]);
    var F = planBallistic(from, E, L, cfg, { T: T, apex: kind === 'bounce' ? cfg.bounceApex : cfg.homeApex, chord: cfg.homeChord, spin: false });
    this._fl = { kind: kind, id: null, plan: F, t: 0, E0: { x: E.x, y: E.y }, trail: null, base: r.rot, baseV: r.rotV, started: this.time };
    r.state = 'fly'; r.kind = kind; r.on = null; r.t = 0; r.hop = r.hopV = 0; r.thrust = 0.6;
    this._puffT = 0;
    this._emit({ type: kind === 'bounce' ? 'bounce' : 'home', dur: T, x: from.x, y: from.y });
  };
  /** The point the current flight must end on (it moves with the island's bob / roll / dip / glide). */
  P._flightEnd = function (F) {
    if (F.kind !== 'flight') return { x: this.layout.pad.x, y: this.layout.pad.y };
    var m = this.isleById(F.id);
    return m ? this.landPt(m) : { x: F.E0.x, y: F.E0.y };
  };
  /** Re-plan the flight in progress from where the rocket is (rotation / resize): same target, the remaining time (≥ 0.5 s). */
  P._replan = function () {
    var F = this._fl, r = this.rocket, cfg = this.cfg, L = this.layout;
    if (!F) return;
    if (F.kind === 'loop') { F.kind = 'home'; r.kind = 'home'; }
    var T = F.plan.T, rem = Math.max(cfg.replanMin, T - F.t), E = this._flightEnd(F), m = F.kind === 'flight' ? this.isleById(F.id) : null;
    // aim at the island's NEW home (it glides there in 0.3 s); the end correction then only follows its bob
    var E0 = m ? landAt(L, m.hx, m.hy + m.yOff, m.side || 1, m.scale, 0) : E;
    F.plan = planBallistic({ x: r.x, y: r.y }, E0, L, cfg, { T: rem, apex: 40, chord: 20, spin: false });
    F.t = 0; F.E0 = { x: E0.x, y: E0.y };
  };
  P._stepFlight = function (h) {
    var F = this._fl, cfg = this.cfg, r = this.rocket;
    if (!F) return;
    if (F.kind === 'loop') return this._stepLoop(h);
    var plan = F.plan, T = plan.T;
    F.t = Math.min(F.t + h, T); r.t += h;
    var tau = balTau(plan, F.t, cfg), q = balAt(plan, tau), E = this._flightEnd(F);
    var w = smooth(tau / Math.max(1e-6, plan.Tp)), x = q.x + (E.x - F.E0.x) * w, y = q.y + (E.y - F.E0.y) * w;
    if (!(isFinite(x) && isFinite(y))) { this._abortFlight(); return; }
    var vx = (x - r.x) / h, vy = (y - r.y) / h;
    r.ax += ((vx - r.vx) / h - r.ax) * Math.min(1, h * 12); r.ay += ((vy - r.vy) / h - r.ay) * Math.min(1, h * 12);
    r.x = x; r.y = y; r.vx = vx; r.vy = vy; r.speed = hyp(vx, vy);
    // the nose follows the velocity (never past noseMax from upright), turning upright over the last 0.45 s (the landing); one playful
    // 360° spin around the apex of long flights (on top of the spring)
    var up = 0;
    if (F.kind === 'flight') { var mI = this.isleById(F.id); up = mI ? mI.rot : 0; }
    // steep flights tilt less (× how horizontal the flight is); past the apex the nose already starts turning upright (a lander),
    // and over the last max(0.45 s, 0.35·T) it is upright
    var hk = clamp(2 * Math.abs(plan.E.x - plan.S.x) / Math.max(1, plan.L), 0.35, 1);
    var va = clamp(Math.atan2(q.vx, -q.vy) * hk, -cfg.noseMax, cfg.noseMax), vU = F.base + wrap(va - F.base), upU = F.base + wrap(up - F.base);
    var uT = Math.max(cfg.uprightTime, 0.35 * T), desc = tau > plan.ta ? smooth((tau - plan.ta) / Math.max(1e-3, plan.Tp - plan.ta)) : 0;
    var ub = Math.max(desc, smooth((F.t - (T - uT)) / uT)), tgt = vU + (upU - vU) * ub;
    F.baseV += (cfg.rotOmega * cfg.rotOmega * (tgt - F.base) - 2 * cfg.rotZeta * cfg.rotOmega * F.baseV) * h; F.base += F.baseV * h;
    var spin = plan.spin ? plan.spin * TAU * smooth((tau - (plan.ta - cfg.spinTime / 2)) / cfg.spinTime) : 0;
    r.rot = F.base + spin; r.rotV = F.baseV;
    var brake = F.t > T - cfg.brakeTime;
    r.state = brake ? 'brake' : 'fly';
    r.thrust = brake ? 0.9 : Math.max(0.18, 0.8 - F.t * 2.4) + 0.04 * Math.sin(this.time * 31);
    this._puffT += h;
    while (this._puffT >= cfg.puffEvery) { this._puffT -= cfg.puffEvery; this._exhaust(brake); }
    if (F.trail) { var lp = F.trail.pts[F.trail.pts.length - 1]; if (hyp(x - lp.x, y - lp.y) >= cfg.trailStep) F.trail.pts.push({ x: x, y: y }); }
    if (F.t >= T - 1e-9) {
      var err = hyp(x - E.x, y - E.y);
      if (F.kind === 'flight') this._dock(err); else this._pouchLand(err);
    }
  };
  /** The finale's loop-the-loop: a powered path (Bobo's), nose along the tangent, a full 360° in the circle. */
  P._stepLoop = function (h) {
    var F = this._fl, cfg = this.cfg, r = this.rocket, plan = F.plan, T = plan.T;
    F.t = Math.min(F.t + h, T); r.t += h;
    var s = profS(plan.prof, F.t), q = pathAt(plan.path, s), x = q.x, y = q.y;
    var vx = (x - r.x) / h, vy = (y - r.y) / h;
    r.ax += ((vx - r.vx) / h - r.ax) * Math.min(1, h * 12); r.ay += ((vy - r.vy) / h - r.ay) * Math.min(1, h * 12);
    r.x = x; r.y = y; r.vx = vx; r.vy = vy; r.speed = profV(plan.prof, F.t);
    var rem = plan.len - s, inLoop = s >= plan.loopS0 && s <= plan.loopS1;
    var tan = Math.atan2(q.tx, inLoop ? -q.ty : (q.ty > 0 ? q.ty : -q.ty)), bb = inLoop ? 0 : smooth(1 - rem / 135);
    var tgt = r.rot + wrap(tan - r.rot), upU = r.rot + wrap(0 - r.rot); tgt = tgt + (upU - tgt) * bb;
    r.rotV += (100 * wrap(tgt - r.rot) - 16 * r.rotV) * h; r.rot += r.rotV * h;
    r.state = 'loop'; r.thrust = rem < 60 ? 0.9 : 0.6 + 0.08 * Math.sin(this.time * 31);
    if (!F.loopEv && s >= plan.loopS0) { F.loopEv = true; this._emit({ type: 'loop', x: plan.centre.x, y: plan.centre.y, r: plan.r }); }
    if (inLoop) this.bobo._loop = true;
    this._puffT += h;
    while (this._puffT >= cfg.puffEvery) { this._puffT -= cfg.puffEvery; this._exhaust(rem < 60); }
    if (F.t >= T - 1e-9) this._homeLand(hyp(x - this.layout.pad.x, y - this.layout.pad.y));
  };
  P._abortFlight = function () {
    var F = this._fl;
    if (!F) return;
    var E = this._flightEnd(F); this.rocket.x = E.x; this.rocket.y = E.y; this.rocket.rotV = 0;
    if (F.kind === 'flight') this._dock(0); else if (F.kind === 'loop') this._homeLand(0); else this._pouchLand(0);
  };
  /** One exhaust puff / bubble (or a fanned brake puff) behind the nozzle, against the nose direction. */
  P._exhaust = function (brake) {
    var r = this.rocket, c = this._crng, nx = Math.sin(r.rot), ny = -Math.cos(r.rot);
    var sp = brake ? c.float(110, 190) : c.float(40, 90), a = c.float(brake ? -0.9 : -0.35, brake ? 0.9 : 0.35), ca = Math.cos(a), sa = Math.sin(a);
    var dx = -(nx * ca - ny * sa), dy = -(nx * sa + ny * ca);
    this._puff(r.x - nx * 4, r.y - ny * 4, r.vx * 0.1 + dx * sp, r.vy * 0.1 + dy * sp, c.float(brake ? 5 : 4, brake ? 9 : 7), !brake && c.chance(0.3) ? 'bubble' : 'puff', brake ? 0 : -30);
  };
  P._puff = function (x, y, vx, vy, rad, kind, g, life) {
    var cfg = this.cfg;
    if (this.puffs.length >= cfg.puffCap) this.puffs.shift();
    this.puffs.push({ x: x, y: y, _px: x, _py: y, vx: vx, vy: vy, r: rad, r0: rad, a: 0.85, life: life || cfg.puffLife, t: 0, kind: kind || 'puff', g: g || 0,
      rot: this._crng.float(0, TAU), spin: this._crng.float(-3, 3) });
  };
  /** A water ripple ring (flattened by render): r0 → r1 px over `life` s. */
  P._ripple = function (x, y, r0, r1, life, a) {
    var cfg = this.cfg;
    if (this.ripples.length >= cfg.rippleCap) this.ripples.shift();
    this.ripples.push({ x: x, y: y, r: r0, _pr: r0, r0: r0, r1: r1, a: a || 0.8, _pa: a || 0.8, a0: a || 0.8, t: 0, life: life || cfg.rippleLife });
  };
  /** A cartoon splash crown (s = scale, k 0..1 life). */
  P._splash = function (x, y, s) {
    var cfg = this.cfg;
    if (this.splashes.length >= cfg.splashCap) this.splashes.shift();
    this.splashes.push({ x: x, y: y, s: s || 1, k: 0, _pk: 0, t: 0, life: cfg.splashLife });
  };
  /** Water droplets thrown up (puffs kind 'drop', gravity). */
  P._drops = function (x, y, n, sp) {
    var c = this._crng;
    for (var i = 0; i < n; i++) { var a = -Math.PI * c.float(0.15, 0.85), v = c.float(0.6, 1) * (sp || 220); this._puff(x + c.float(-8, 8), y, Math.cos(a) * v, Math.sin(a) * v, c.float(3, 5), 'drop', 900, 0.55); }
  };
  P._waterline = function (m) { return m.y + this.cfg.waterK * this.layout.S * m.scale; };
  P._dock = function (err) {
    var cfg = this.cfg, F = this._fl, r = this.rocket, L = this.layout, m = this.isleById(F ? F.id : this.chosen), self = this;
    if (!m) { this._fl = null; this._parkRocket(true); this._afterCollect(); return; }
    var lp = this.landPt(m), wl = this._waterline(m);
    r.x = lp.x; r.y = lp.y; r.vx = r.vy = r.speed = 0; r.thrust = 0.3; r.rot = F ? F.base : r.rot; r.rotV = 0;
    r.state = 'docked'; r.on = m.id; r._dockT = 0;
    r.sqV -= kickFor(cfg.dockSq, cfg.sqOmega, cfg.sqZeta);
    if (F && F.trail) { F.trail.pts.push({ x: lp.x, y: lp.y }); this._trailLen(F.trail); }
    m.dipV += kickFor(cfg.dockDip, cfg.dipOmega, cfg.dipZeta);
    // the island dips: a splash at its waterline on the landing side + 2 ripple rings
    this._splash(m.x + (m.side || 1) * 0.35 * L.S, wl, 0.9);
    this._ripple(m.x, wl, 0.45 * L.S, 0.8 * L.S, 1.0, 0.8); this._ripple(m.x, wl, 0.3 * L.S, 0.95 * L.S, 1.3, 0.55);
    this._drops(m.x + (m.side || 1) * 0.4 * L.S, wl, 5, 200);
    var wrong = F && F.wrong;
    this._fl = null;
    if (wrong) {   // a release aimed at a WRONG island: it wobbles, the thing shakes "no-no", then the rocket bounces home
      this._wrong(m, { landed: true });
      this._setPhase('bounce');
      this._bounce = { t: 0, id: m.id, hopped: false };
      return;
    }
    m.state = 'docked'; m.visited = true;
    this._emit({ type: 'dock', id: m.id, flight: m.flight, launch: m.flight, k: this.cur.k, err: err, time: r.t, dur: F ? F.plan.T : 0, x: lp.x, y: lp.y, tx: lp.x, ty: lp.y, wx: m.x, wy: wl });
    this.isles.forEach(function (o) { if (o.flight === m.flight && o.id !== m.id && o.state !== 'gone' && o.state !== 'sink' && o.state !== 'hidden') self._sink(o); });
    this._mood('cheer', 1.2);
    this._setPhase('collect');
    this._col = { t: 0, id: m.id, step: 'hold', tT: 0, home: false, homeT: 0 };
  };
  P._sink = function (m) {
    m.state = 'sink'; m.sinkT = 0; m._sinkY = m.yOff;
    var wl = this._waterline(m);
    this._ripple(m.x, wl, 0.4 * this.layout.S, 0.85 * this.layout.S, 1.0, 0.7);
    this._emit({ type: 'sink', id: m.id, x: m.x, y: m.y });
  };
  /** The rocket lands back in the slingshot's pouch (a home / bounce flight): squash, the band wobbles. */
  P._pouchLand = function (err) {
    var cfg = this.cfg, r = this.rocket, L = this.layout, F = this._fl, kind = F ? F.kind : 'home';
    r.x = L.pad.x; r.y = L.pad.y; r.vx = r.vy = r.speed = 0; r.thrust = 0.2; r.state = 'home'; r.kind = null; r.on = null; r._dockT = 0;
    if (F) r.rot = F.base; r.rotV = F ? F.baseV : 0;
    r.sqV -= kickFor(0.6 * cfg.dockSq, cfg.sqOmega, cfg.sqZeta);
    this.sling.wobV += kickFor(cfg.landWob, cfg.wobOmegaB, cfg.wobZetaB);
    this._fl = null;
    this._emit({ type: 'pouch', kind: kind, err: err, x: L.pad.x, y: L.pad.y });
    if (kind === 'bounce' && this.phase === 'bounce') this._backToPlay();
  };
  P._backToPlay = function () {
    this._bounce = null; this.chosen = null;
    this._setPhase('play'); this._touch();
    if (this._pendNP) { this._pendNP = false; this._noProgress(true); }
  };
  P._homeLand = function (err) {
    var cfg = this.cfg, r = this.rocket, L = this.layout;
    r.x = L.pad.x; r.y = L.pad.y; r.vx = r.vy = r.speed = 0; r.thrust = 0.3; r.state = 'home'; r.kind = null; r.on = null; r._dockT = 0;
    r.sqV -= kickFor(cfg.dockSq, cfg.sqOmega, cfg.sqZeta);
    this.sling.wobV += kickFor(cfg.landWob, cfg.wobOmegaB, cfg.wobZetaB);
    this._fl = null; this.bobo._loop = false;
    this._mood('cheer', 2.0);
    if (this.finale) { this.finale.phase = 'burst'; this.finale.bT = 0; }
    this._emit({ type: 'homeLand', err: err, x: L.pad.x, y: L.pad.y });
    this._emit({ type: 'pouch', kind: 'loop', err: err, x: L.pad.x, y: L.pad.y });
  };
  /** Rocket pose fields for render (nose point, centre, drawn top, squash). */
  P._poseRocket = function () {
    var r = this.rocket, L = this.layout;
    r.sy = 1 + (r.sq || 0); r.sx = 1 - this.cfg.sxK * (r.sq || 0);
    var Ls = L.rocketL * r.sy, y = r.y - r.hop;
    r.noseX = r.x + Ls * Math.sin(r.rot); r.noseY = y - Ls * Math.cos(r.rot);
    var c = this._com(); r.cx = c.x; r.cy = c.y;
    var b = rocketBoxAt(L, r.x, y, r.rot, 0);
    r.top = b.y;
  };
  P._stepRocket = function (h) {
    var r = this.rocket, cfg = this.cfg, L = this.layout, s = this.sling;
    if (this._fl) { if (h > 0) this._stepFlight(h); }
    else {
      var isle = r.on ? this.isleById(r.on) : null, base = 0;
      if (r.on && (!isle || isle.state === 'gone' || isle.state === 'hidden')) { r.on = null; isle = null; }
      if (isle) { var lp = this.landPt(isle); r.x = lp.x; r.y = lp.y; base = isle.rot; }
      else { r.x = L.pad.x + s.px; r.y = L.pad.y + s.py; }
      // in the pouch the nose leans towards the launch direction while pulled (opposite to the pull)
      var tgt = base;
      if (!isle && (r.state === 'pull' || r.state === 'aim')) {
        var pl = hyp(s.px, s.py);
        if (pl > 4) tgt = clamp(Math.atan2(-s.px, s.py) * cfg.pullLean * clamp(pl / 60, 0, 1), -cfg.pullLeanMax, cfg.pullLeanMax);
        if (this._aimPlan && s.aimId) {   // aimed: lean along the arc's start — unless that would tilt the body off screen (QA P3-1)
          var v0 = balAt(this._aimPlan, 0), t2 = clamp(Math.atan2(v0.vx, -v0.vy) * cfg.pullLean * clamp(pl / 60, 0, 1), -cfg.pullLeanMax, cfg.pullLeanMax);
          if (this._pullFits(s.px, s.py, t2)) tgt = t2;
        }
      }
      if (h > 0) {
        r.rotV += (cfg.parkOmega * cfg.parkOmega * wrap(tgt - r.rot) - 2 * cfg.parkZeta * cfg.parkOmega * r.rotV) * h; r.rot += r.rotV * h;
        if (r.state === 'aim') r.thrust = 0.1 + 0.08 * Math.sin(this.time * 47) * Math.sin(this.time * 13);
        else r.thrust = Math.max(0, r.thrust - h * 1.4);
        if (r.state === 'docked' || r.state === 'home') { r._dockT += h; if (r.state === 'home' && r._dockT > 0.4) r.state = 'parked'; }
        if (r.hopV !== 0 || r.hop > 0) { r.hopV -= cfg.bounceG * h; r.hop += r.hopV * h; if (r.hop <= 0) { r.hop = 0; if (r.hopV < 0) { r.sqV -= kickFor(0.08, cfg.sqOmega, cfg.sqZeta); } r.hopV = 0; } }
        r.speed = 0; r.vx = r.vy = 0; r.ax *= 0.9; r.ay *= 0.9;
      }
    }
    if (h > 0) {
      spring(r, 'sq', 'sqV', 0, cfg.sqOmega, cfg.sqZeta, h);
      r.sq = clamp(r.sq, -0.3, 0.2);
      r.scarf += h * (2.2 + r.speed / 90);
    }
    if (!(isFinite(r.x) && isFinite(r.y) && isFinite(r.rot))) { this._fl = null; this._parkRocket(true); }
    this._poseRocket();
  };
  P._twinsRocket = function () { var r = this.rocket; r._px = r.x; r._py = r.y; r._prot = r.rot; r._psx = r.sx; r._psy = r.sy; r._pthrust = r.thrust; r._phop = r.hop; r._pscarf = r.scarf; r._pnoseX = r.noseX; r._pnoseY = r.noseY; r._pcx = r.cx; r._pcy = r.cy; };
  P._rocketHome = function () { var r = this.rocket; return !this._fl && (r.state === 'parked' || r.state === 'home'); };

  // ---------------------------------------------------------------- collect: flag, the thing flies onto the map, sandbar, rocket home
  P._stepCollect = function (h) {
    var C = this._col, cfg = this.cfg, L = this.layout;
    if (!C) return;
    C.t += h; C.tT += h;
    var m = this.isleById(C.id), mode = this.cur.mode;
    if (m) switch (C.step) {
      case 'hold': if (C.tT >= cfg.landHold) { C.step = 'hop'; C.tT = 0; this._plantFlag(m); } break;
      case 'hop':
        m._tExtra = cfg.thingHopK * L.itemH * easeOut(C.tT / cfg.thingHopTime); m.thingS = 1 + 0.12 * easeOut(C.tT / cfg.thingHopTime);
        if (C.tT >= cfg.thingHopTime) {
          C.tT = 0;
          if (mode === 'countSel' && m.thing.kind === 'dots') { C.step = 'count'; m.count = 0; }
          else if (m.thing.kind === 'animal') { C.step = 'badge'; m.badge = { home: m.thing.home, x: m.x, y: m.y, r: L.badgeR, a: 0 }; }
          else this._flyThing(m);
        }
        break;
      case 'count': {
        var n = m.thing.n, kk = Math.min(n, Math.floor((C.tT - cfg.countDelay) / cfg.countStep + 1e-9) + 1);
        if (C.tT >= cfg.countDelay && kk > m.count) { m.count = kk; this._emit({ type: 'count', id: m.id, i: kk, n: n, x: m.x, y: m.y - m.thingHop - 0.5 * L.itemH }); }
        if (m.count >= n && C.tT >= cfg.countDelay + (n - 1) * cfg.countStep + cfg.countTail) this._flyThing(m);
        break;
      }
      case 'badge': {
        var b = m.badge, ih = L.itemH * m.thingS, side = m.x + 0.5 * ih + 2 * b.r + 8 > L.W - L.ins.right ? -1 : 1;
        b.x = m.x + side * (0.5 * ih + b.r + 6); b.y = m.y - m.thingHop - 0.55 * ih; b.r = L.badgeR;
        var was = b.a; b.a = Math.min(1, b.a + h * cfg.badgeRate);
        if (was === 0) this._emit({ type: 'homeBadge', id: m.id, home: b.home, x: b.x, y: b.y });
        if (C.tT >= cfg.badgeHold) this._flyThing(m);
        break;
      }
    }
    if (C.home) C.homeT += h;
    var more = this.cur && this.flight + 1 < this.cur.k && !(this.flight + 1 >= cfg.roundLongMin && this.time - (this._roundT0 || 0) > cfg.roundLongCut);
    // the next flight's islands rise while the rocket flies home (from homeRiseAt); after the last flight the finale waits for the
    // stamp, the sandbar and the rocket in the pouch
    if (C.home && more && C.homeT >= cfg.homeRiseAt) this._afterCollect();
    else if (!more && (C.step === 'done' || !m) && (!m || m.stoneT < 0 || m.stoneT >= cfg.stoneTime) && this._rocketHome()) this._afterCollect();
    else if (C.t > cfg.collectSafety) {
      if (this.flyer) this._lanternArrive(this.flyer);
      if (this._fl) this._abortFlight();
      this._afterCollect();
    }
  };
  P._plantFlag = function (m) {
    m.flagOn = true; m.flag = 0; m.flagV = 0;   // the flag springs up from the sand (a small overshoot)
    this._emit({ type: 'flag', id: m.id, x: m.x - (m.side || 1) * 0.25 * this.layout.S, y: m.y });
  };
  /** The flying thing: a quadratic Bézier from the island up to its stamp on the map (control point above the higher end), shrinking to
   *  the stamp's icon; on arrival it becomes w.garland[slot] (`garland` event, the stamp pops in). */
  P._stepFlyer = function (h) {
    var f = this.flyer, cfg = this.cfg;
    if (!f) return;
    f.t += h;
    var u = clamp(f.t / cfg.flyTime, 0, 1), sl = this._lanternPt(f.slot), e2 = smooth(u);
    var x0 = f.x0, y0 = f.y0, x1 = sl.x, y1 = sl.y, top = Math.min(y0, y1) - cfg.flyApex;
    var cxp = (x0 + x1) / 2, cyp = 2 * top - (y0 + y1) / 2;
    f.x = (1 - e2) * (1 - e2) * x0 + 2 * (1 - e2) * e2 * cxp + e2 * e2 * x1;
    f.y = (1 - e2) * (1 - e2) * y0 + 2 * (1 - e2) * e2 * cyp + e2 * e2 * y1;
    f.s = lerp(f.s0, cfg.flyScale, e2); f.rot = -0.5 * Math.sin(Math.PI * u) * sgn(x1 - x0);
    if (u >= 1) this._lanternArrive(f);
  };
  P._lanternArrive = function (f) {
    var cfg = this.cfg;
    var q = { thing: f.thing, id: f.id, slot: f.slot, x: 0, y: 0, swing: 0, _pswing: 0, swingV: 0,
      glow: 0.6, _pglow: 0.6, pop: 0, _ppop: 0, popV: kickFor(1.12, cfg.stampPopOmega, cfg.stampPopZeta), t: this._crng.float(0, 3) };
    this._placeLantern(q);
    this.garland.push(q); this.flyer = null;
    this._emit({ type: 'garland', id: f.id, slot: f.slot, thing: f.thing, stamp: true, x: q.x, y: q.y });
    if (this._col && this._col.id === f.id) { this._col.step = 'done'; this._col.tT = 0; }
  };
  /** A stamp's centre on the map (the flyer's goal) for slot j. */
  P._lanternPt = function (j) { var L = this.layout, s = L.slots[Math.min(j, L.slots.length - 1)]; return { x: s.x, y: s.y }; };
  P._placeLantern = function (q) { var s = this._lanternPt(q.slot); q.x = s.x; q.y = s.y; };
  P._flyThing = function (m) {
    var L = this.layout;
    this._col.step = 'fly'; this._col.tT = 0;
    if (m.badge) m.badge.a = 0;
    var x0 = m.x, y0 = m.y - m.thingHop - 0.5 * L.itemH;
    this.flyer = { id: m.id, thing: m.thing, slot: this.garland.length, x: x0, y: y0, _px: x0, _py: y0, x0: x0, y0: y0, s: m.thingS, s0: m.thingS, _ps: m.thingS, rot: 0, _prot: 0, t: 0, size: L.itemH };
    m.thingA = 0; m.count = -1; m._tExtra = 0;
    m.state = 'stone'; m.stoneT = 0;   // the island shrinks to a flagged sandbar
    this._emit({ type: 'stone', id: m.id, sandbar: true, x: m.x, y: m.y });
    // the rocket hops off and flies home into the slingshot
    this._col.home = true; this._col.homeT = 0;
    this._mood('happy', 1.4);
    this._goHome('home');
  };
  P._afterCollect = function () {
    this._col = null; this.chosen = null;
    this.flight++;
    var longRound = this.flight >= this.cfg.roundLongMin && this.time - (this._roundT0 || 0) > this.cfg.roundLongCut;
    if (this.cur && this.flight < this.cur.k && !longRound) {
      this._buildFlight(this.flight);
      this._beginRise(false);
    } else this._beginFinale();
  };
  P._stepGarland = function (h) {
    var cfg = this.cfg;
    for (var i = 0; i < this.garland.length; i++) {
      var q = this.garland[i];
      q.t += h;
      spring(q, 'pop', 'popV', 1, cfg.stampPopOmega, cfg.stampPopZeta, h);
      q.glow = Math.max(0, q.glow - h * 1.2);
      this._placeLantern(q);
    }
  };

  // ---------------------------------------------------------------- finale, round end, wipe
  P._beginFinale = function () {
    var L = this.layout;
    if (this._fl && this._fl.kind !== 'loop') this._abortFlight();
    this._setPhase('finale');
    this.chosen = null; this.aimPts = null;
    this.finale = { t: 0, lit: 0, _plit: 0, stop: 0, phase: 'spark', st: -this.cfg.finaleLead, n: this.trail.length, x: 0, _px: 0, sparkX: L.pad.x, sparkY: L.pad.y,
      _psparkX: L.pad.x, _psparkY: L.pad.y, rT: 0, bT: 0, treasure: false };
    this._mood('happy', 1.5);
    var s0 = this.garland[0] ? this._lanternPt(0) : { x: L.map.x0, y: L.map.y0 };
    this._emit({ type: 'finale', n: this.finale.n, lanterns: this.garland.length, stamps: this.garland.length, x: s0.x, y: s0.y });
  };
  P._finaleLen = function () {};
  /** The point at fraction u (by arc length) along trail j. */
  P._trailAt = function (j, u) {
    var tr = this.trail[j], p = tr.pts, d = tr.len * clamp(u, 0, 1);
    for (var i = 1; i < p.length; i++) { var sl = hyp(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y); if (d <= sl || i === p.length - 1) { var v = sl > 0 ? clamp(d / sl, 0, 1) : 1; return { x: lerp(p[i - 1].x, p[i].x, v), y: lerp(p[i - 1].y, p[i].y, v) }; } d -= sl; }
    return p.length ? { x: p[p.length - 1].x, y: p[p.length - 1].y } : { x: this.layout.pad.x, y: this.layout.pad.y };
  };
  P._stepFinale = function (h) {
    var Fn = this.finale, cfg = this.cfg, L = this.layout, r = this.rocket;
    if (!Fn) return;
    Fn.t += h;
    var n = this.trail.length, j, u = 0;
    if (Fn.phase === 'spark') {
      Fn.st += h;
      j = Fn.stop;
      if (j < n) {
        u = clamp(Fn.st / cfg.finaleStep, 0, 1);
        if (!this.trail[j].len) this._trailLen(this.trail[j]);
        var sp = this._trailAt(j, u); Fn.sparkX = sp.x; Fn.sparkY = sp.y;
        Fn.lit = n > 0 ? (j + u) / n : 1;
        if (Fn.st >= cfg.finaleStep) {
          Fn.stop++; Fn.st = 0;
          var m = this.isleById(this.trail[j].to);
          if (m) m.flash = 1;
          var q = this.garland[j], lp = q ? this._lanternPt(j) : sp;
          if (q) { q.glow = 1; q.popV += kickFor(0.25, cfg.stampPopOmega, cfg.stampPopZeta); }
          this._emit({ type: 'count', i: j + 1, n: n, camp: true, finale: true, stop: j, id: m ? m.id : null, x: lp.x, y: lp.y, sx: sp.x, sy: sp.y });
        }
      } else { Fn.lit = 1; Fn.phase = 'route'; Fn.rT = 0; }
    } else if (Fn.phase === 'route') {
      Fn.rT += h;
      Fn.x = smooth(Fn.rT / cfg.routeTime);
      if (!Fn.treasure && Fn.rT >= cfg.routeTime) { Fn.treasure = true; this._emit({ type: 'treasure', x: L.mapX.x, y: L.mapX.y }); }
      if (Fn.rT >= cfg.routeTime + cfg.routeHold) {
        Fn.phase = 'loop';
        var plan = planLoop({ x: r.x, y: r.y, rot: r.rot }, L, cfg);
        this._fl = { kind: 'loop', id: null, plan: plan, t: 0, E0: { x: L.pad.x, y: L.pad.y }, trail: null, base: r.rot, baseV: 0 };
        r.state = 'loop'; r.kind = 'loop'; r.on = null; r.t = 0; r.hop = r.hopV = 0; this._puffT = 0;
        this.sling.wobV += kickFor(this.cfg.twangWob, cfg.wobOmegaB, cfg.wobZetaB);
        this._mood('dance', plan.T + 0.5);
        this._emit({ type: 'finaleLift', x: r.x, y: r.y, cx: plan.centre.x, cy: plan.centre.y, r: plan.r });
      }
    } else if (Fn.phase === 'burst') {
      var was = Fn.bT; Fn.bT += h;
      var sea = this._skyCentre();
      if (was < cfg.fireworksAfter && Fn.bT >= cfg.fireworksAfter) this._emit({ type: 'fireworks', n: cfg.fireworksN, x: L.mapX.x, y: L.mapX.y, lx: sea.x, ly: sea.y });
      if (Fn.bT >= cfg.fireworksAfter + cfg.roundDoneAfter && this.state === 'round') this._roundDone();
    }
    for (var i = 0; i < n; i++) this.trail[i].lit = i < Fn.stop || Fn.phase !== 'spark' ? 1 : i === Fn.stop ? clamp(Fn.st / cfg.finaleStep, 0, 1) : 0;
    if (Fn.t > cfg.finaleSafety && this.state === 'round') { this._fl = null; this._parkRocket(false); this._roundDone(); }
  };
  P._starsFor = function (m) { return m <= 0 ? 3 : m === 1 ? 2 : 1; };
  P._roundDone = function () {
    var st = this._starsFor(this.misses - (this._mercy || 0)), cur = this.cur, h = this._head();
    if (this._roundAssisted) st = Math.min(st, 2);
    this.roundStars = st; this.stars += st; this.levelStars += st;
    this._prevRule = { kind: cur.rule.kind, value: cur.rule.value };
    this.cancelDrag(); this.hintHand = null; this.assistId = null;
    this._setState('roundDone'); this.phaseTime = 0;
    this._emit({ type: 'roundDone', round: this.round, stars: st, misses: this.misses, mercy: this._mercy || 0, assisted: !!this._roundAssisted, lanterns: this.garland.length, stamps: this.garland.length, x: h.x, y: Math.min(h.y, this.rocket.top) - 30 });
  };
  P._startWipe = function () {
    var L = this.layout;
    this._setPhase('wipe');
    // the big friendly wave comes from the open sea towards the beach
    var dir = L.portrait ? { x: 0, y: 1 } : { x: -1, y: 0 };
    var mood = MOODS[this.weather];
    this.wipe = { t: 0, _pt: 0, dir: dir, mood: mood, weather: this.weather, swapped: false };
    var c = this._skyCentre();
    this._emit({ type: 'wipe', mood: mood, weather: this.weather, dir: dir, x: c.x, y: c.y });
  };
  P._stepWipe = function (h) {
    var wp = this.wipe, cfg = this.cfg;
    if (!wp) return;
    wp.t = Math.min(1, wp.t + h / cfg.wipeTime);
    if (!wp.swapped && wp.t >= cfg.wipeSwap) { wp.swapped = true; this._swap(); }
    if (wp.swapped && wp.t >= cfg.wipeRise && this.state === 'round' && this.phase === 'wipe') this._beginRise(true);
    if (wp.t >= 1) this.wipe = null;
  };
  P._swap = function () {
    var cfg = this.cfg;
    this.cur = null; this.finale = null; this.ripples = []; this.splashes = [];
    this.round++;
    var el = this.time - this.levelStartTime, long = (this.round >= cfg.chapterMinRounds && el > cfg.chapterTimeLimit) || (this.round >= cfg.chapterHardMin && el > cfg.chapterHardLimit);
    if (this.round < this.roundsPerLevel && !long) { this._prepareRound(); this._setPhase('wipe'); }
    else { if (this.round < this.roundsPerLevel) this.roundsPerLevel = this.round; this._startTalk(); }
  };

  // ---------------------------------------------------------------- help
  P.resetNudges = function () {
    this._idleT = 0; this._idleGap = this.cfg.idleTime; this._idleN = 0;
    this._talkAskT = 0; this._talkAsks = 0;
    if (this.talk) this.talk.glowAnswer = false;
  };
  P._glowing = function () { for (var i = 0; i < this.isles.length; i++) if (this.isles[i]._glowT > 0) return true; return false; };
  P._autoHint = function (fromIdle, force) {
    if (this._glowing() || (this.hintHand && !this.hintHand.drag) || (!force && this.time - this._lastHintT < this.cfg.hintCooldown)) return null;
    return this._doHint(fromIdle);
  };
  P._doHint = function (fromIdle) {
    var cfg = this.cfg, cur = this.cur;
    if (!this.interactive) return null;
    var m = this._target();
    if (!m) return null;
    m._glowT = cfg.hintTime;
    var p = this._hitPt(m);
    this.hintHand = { id: m.id, drag: false, x: p.x, y: p.y, _px: p.x, _py: p.y, t: 0, press: 0, alpha: 0, time: 0, T: cfg.hintTime };
    this._stepHint(0);
    this._lastHintT = this.time;
    this._mood('talk', 1.2);
    var want = { kind: cur.rule.kind, value: cur.rule.value, nameKind: cur.rule.nameKind, promptKey: cur.promptKey, params: cur.params, left: cur.k - this.flight };
    if (cur.mode === 'countSeq') want.count = this.flight + 1;
    var ev = { type: 'hint', id: m.id, x: m.x, y: m.y, want: want };
    if (fromIdle) ev.idle = true;
    this._emit(ev);
    return { isle: m.id, id: m.id };
  };
  P.hint = function () {
    if (!this.interactive) return null;
    if (this.hintHand && !this.hintHand.drag) return { isle: this.hintHand.id, id: this.hintHand.id };
    return this._doHint(false);
  };
  /** Ghost hand. Tap hint (1.6 s cycle): glides in, taps the island twice, drifts back. Drag hint (2.0 s cycle): onto the rocket,
   *  press, pull back along the pull for the target, let go, fade. Fingertip = (x, y). */
  P._stepHint = function (h) {
    var H = this.hintHand, cfg = this.cfg;
    if (!H) return;
    H.time += h;
    var m = this.isleById(H.id);
    if (!m || m.state !== 'rest' || m.visited || H.time >= H.T || !this.interactive || (H.drag && this.sling.grab)) { this.hintHand = null; return; }
    var x, y, press = 0, fade = 1, u;
    if (H.drag) {
      u = (H.time % cfg.slingHintCycle) / cfg.slingHintCycle;
      var f = H.from, t = H.to, ox = f.x + 70, oy = f.y + 60;
      if (u < 0.15) { var a0 = smooth(u / 0.15); x = lerp(ox, f.x, a0); y = lerp(oy, f.y, a0); }
      else if (u < 0.22) { x = f.x; y = f.y; press = smooth((u - 0.15) / 0.07); }
      else if (u < 0.62) { var a1 = smooth((u - 0.22) / 0.4); x = lerp(f.x, t.x, a1); y = lerp(f.y, t.y, a1); press = 1; }
      else if (u < 0.7) { x = t.x; y = t.y; press = 1 - smooth((u - 0.62) / 0.08); }
      else { x = t.x; y = t.y; fade = 1 - smooth((u - 0.7) / 0.3); }
    } else {
      var p = this._hitPt(m), tx = p.x + 6, ty = p.y + 10;
      u = (H.time % cfg.hintCycle) / cfg.hintCycle;
      var hx = tx + 64, hy = ty + 104;
      if (hy > this.layout.H - this.layout.ins.bottom - 10) hy = ty - 90;
      if (u < 0.25) { var v = smooth(u / 0.25); x = lerp(hx, tx, v); y = lerp(hy, ty, v); }
      else if (u < 0.65) { var k = (u - 0.25) / 0.2, tap = Math.sin(Math.PI * (k % 1)); press = tap; x = tx; y = ty + 8 * (1 - tap); }
      else { var w2 = smooth((u - 0.65) / 0.35); x = lerp(tx, hx, w2); y = lerp(ty, hy, w2); fade = 1 - 0.9 * w2; }
    }
    H.alpha = clamp(H.time / 0.25, 0, 1) * clamp((H.T - H.time) / 0.35, 0, 1) * fade;
    H.x = x; H.y = y; H.t = u; H.press = press;
  };

  // ---------------------------------------------------------------- Coco (always in the cockpit during a round)
  P._stepBobo = function (h) {
    var b = this.bobo, cfg = this.cfg, r = this.rocket, L = this.layout;
    b.s = L.boboS;
    if (b._leanT > 0) b._leanT -= h;
    else if (this._fl) {
      var ar = r.ax * Math.cos(r.rot) + r.ay * Math.sin(r.rot);
      b._leanTo = clamp(-cfg.leanAccK * ar, -cfg.leanAccMax, cfg.leanAccMax);
    } else if (r.state === 'pull' || r.state === 'aim') b._leanTo = clamp(0.002 * this.sling.px, -0.15, 0.15);
    else b._leanTo = 0;
    spring(b, 'lean', 'leanV', b._leanTo, cfg.leanOmega, cfg.leanZeta, h);
    b.lean = clamp(b.lean, -0.4, 0.4);
    if (b.moodT > 0) { b.moodT -= h; if (b.moodT <= 0) { b.moodT = 0; b.mood = this.state === 'sessionDone' ? 'dance' : 'idle'; } }
    b.blinkT -= h;
    if (b.blink && b.blinkT <= 0) { b.blink = false; b.blinkT = this._crng.float(cfg.blink[0], cfg.blink[1]); }
    else if (!b.blink && b.blinkT <= 0) { b.blink = true; b.blinkT = cfg.blinkTime; }
    b.scarf = r.scarf;
    this._poseBobo();
  };
  P._poseBobo = function () {
    var b = this.bobo, r = this.rocket, L = this.layout;
    var fly = r.state === 'fly' || r.state === 'brake' || r.state === 'loop' || r.state === 'aim' || r.state === 'pull';
    if (b.mood === 'dance') b.frame = 'cheer';
    else if (fly && (b.mood === 'look' || b.mood === 'idle')) b.frame = 'look';
    else b.frame = b.mood === 'idle' ? (b.blink ? 'blink' : 'idle') : b.mood;
    var c = Math.cos(r.rot), s = Math.sin(r.rot), lx = L.seatDx * r.sx, ly = -L.seatUp * r.sy;
    b.x = r.x + lx * c - ly * s; b.y = r.y - r.hop + lx * s + ly * c; b.rot = r.rot + b.lean;
  };

  // ---------------------------------------------------------------- islands
  /** How deep a hidden island sits under its rest height (the island + its thing fully below the waterline). */
  P._riseDepth = function () { var L = this.layout; return L.itemH + this.cfg.riseDeepK * L.S + 10; };
  P._placeIsle = function (m, h) {
    var cfg = this.cfg;
    if (m.gt < 1) m.gt = Math.min(1, m.gt + h / cfg.glideTime);
    var gk = 1 - smooth(m.gt), t = this.time;
    var float = m.state !== 'hidden' && m.state !== 'gone';
    var amp = m.state === 'stone' ? lerp(cfg.bobAmp, cfg.stoneBobAmp, smooth(m.stoneT / cfg.stoneTime)) : cfg.bobAmp;
    var bob = float ? amp * Math.sin(TAU * m.bobHz * t + m.bobPh) : 0;
    m.x = m.hx + m.gx * gk; m.y = m.hy + m.gy * gk + m.yOff + bob + m.dip;
    // a tiny roll on the waves (a quarter period behind the bob) + the wrong-landing tilt
    m.rot = (float ? cfg.swayAmp * Math.sin(TAU * m.bobHz * t + m.bobPh - 0.5 * Math.PI) : 0) + cfg.wobRot * m.wob;
    m.sub = Math.max(0, m.yOff);
  };
  P._twinIsle = function (m) {
    m._px = m.x; m._py = m.y; m._prise = m.rise; m._pdip = m.dip; m._pwob = m.wob; m._pgold = m.gold; m._palpha = m.alpha; m._prot = m.rot; m._pscale = m.scale; m._pstone = m.stone;
    m._pthingHop = m.thingHop; m._pthingS = m.thingS; m._pthingA = m.thingA; m._pwig = m.wig; m._pactive = m.active; m._psub = m.sub; m._pflag = m.flag; m._paim = m.aim;
  };
  P._stepIsles = function (h) {
    var cfg = this.cfg, L = this.layout, t = this.time, self = this, i, deep = this._riseDepth(), c = this._crng;
    for (i = 0; i < this.isles.length; i++) {
      var m = this.isles[i];
      if (m.state === 'gone') continue;
      if (m.state === 'hidden') {
        m.alpha = 0; m.rise = 0; m.thingA = 0;
        m.riseY = deep; m.yOff = deep;
        if (this.phase === 'rise' && this.state === 'round' && m.flight === this.flight && this.phaseTime >= m._riseAt - 1e-9) {
          m.state = 'rise'; m.riseT = 0; m._broke = false;
          var wl0 = m.hy + cfg.waterK * L.S;
          this._ripple(m.hx, wl0, 0.2 * L.S, 0.7 * L.S, 0.9, 0.6);
          this._emit({ type: 'rise', id: m.id, flight: m.flight, i: m.i, x: m.hx, y: m.hy, cx: m.hx, cy: wl0 });
        } else { this._placeIsle(m, h); continue; }
      }
      if (m.state === 'rise') {
        m.riseT += h;
        var u = m.riseT / cfg.riseTime;
        m.riseY = deep;
        m.rise = clamp(u, 0, 1); m.yOff = deep * (1 - backOut(u, cfg.riseBack)); m.alpha = Math.min(1, u * 5); m.thingA = m.alpha;
        // breaking through the surface: a ring + water pouring off the sides
        if (!m._broke && m.yOff < cfg.waterK * L.S + 4) { m._broke = true; this._ripple(m.x, m.hy + cfg.waterK * L.S, 0.45 * L.S, 0.9 * L.S, 1.0, 0.7); }
        if (m._broke && u < 1 && c.chance(h * 30)) { var sd = c.sign(); this._puff(m.x + sd * c.float(0.3, 0.48) * L.S, m.y + c.float(-0.02, 0.06) * L.S, sd * c.float(10, 40), c.float(-20, 30), c.float(3, 5), 'drop', 700, 0.45); }
        if (u >= 1) { m.state = 'rest'; m.rise = 1; m.yOff = 0; }
      } else if (m.state === 'sink') {
        m.sinkT = Math.min(cfg.sinkTime, m.sinkT + h);
        var su = m.sinkT / cfg.sinkTime;
        m.yOff = (m._sinkY || 0) + (deep - (m._sinkY || 0)) * su * su; m.alpha = 1 - smooth((su - 0.6) / 0.4); m.thingA = m.alpha; m.glow = 0; m.active = 0;
        if (c.chance(h * 14)) this._puff(m.x + c.float(-0.4, 0.4) * L.S, m.hy + cfg.waterK * L.S, c.float(-10, 10), -c.float(20, 50), c.float(3, 5), 'bubble', -40, 0.6);
        if (su >= 1) { m.state = 'gone'; m.alpha = 0; m.thingA = 0; }
      } else if (m.state === 'stone') {
        if (m.stoneT < cfg.stoneTime) m.stoneT = Math.min(cfg.stoneTime, m.stoneT + h);
        m.stone = smooth(m.stoneT / cfg.stoneTime); m.scale = lerp(1, cfg.stoneScale, m.stone);
      }
      if (m.state === 'rest' || m.state === 'docked') m.thingA = Math.min(1, m.thingA + h * 6);
      m.thingHop = m._tExtra || 0;
      spring(m, 'dip', 'dipV', 0, cfg.dipOmega, cfg.dipZeta, h);
      spring(m, 'wob', 'wobV', 0, cfg.wobOmega, cfg.wobZeta, h);
      spring(m, 'wig', 'wigV', 0, cfg.wigOmega, cfg.wigZeta, h);
      if (m.flagOn) spring(m, 'flag', 'flagV', 1, cfg.flagOmega, cfg.flagZeta, h);
      m.dip = clamp(m.dip, -30, 30); m.wob = clamp(m.wob, -1, 1); m.wig = clamp(m.wig, -0.6, 0.6); m.flag = clamp(m.flag, 0, 1.3);
      if (m.visited) m.gold = Math.min(1, m.gold + h / cfg.goldTime);
      if (m.flash > 0) m.flash = Math.max(0, m.flash - h * cfg.flashDecay);
      if (m._glowT > 0) m._glowT = Math.max(0, m._glowT - h);
      var gT = this.assistId === m.id ? 1 : m._glowT > 0 ? 0.55 + 0.45 * Math.sin(TAU * 1.6 * t) : 0;
      m.glow += (gT - m.glow) * Math.min(1, h * (gT > m.glow ? 10 : 4));
      var aT = this.chosen === m.id && (this.phase === 'aim' || this.phase === 'flight') ? 1 : 0;
      m.active += (aT - m.active) * Math.min(1, h * cfg.activeRate);
      var amT = this.sling.aimId === m.id && (this.sling.grab || this.phase === 'aim') ? 1 : 0;
      m.aim += (amT - m.aim) * Math.min(1, h * 10);
      m.sway = TAU * m.bobHz * 1.3 * t + m.swayPh;
      if (m.badge && (!this._col || this._col.id !== m.id || this._col.step !== 'badge')) m.badge.a = Math.max(0, m.badge.a - h * 4);
      this._placeIsle(m, h);
      if (!(isFinite(m.x) && isFinite(m.y))) { m.dip = m.dipV = m.wob = m.wobV = 0; m.gx = m.gy = 0; m.yOff = 0; this._placeIsle(m, 0); }
    }
    // the rise phase ends when every island of this flight rests and the rocket is back in the pouch (+ a short pause)
    if (this.state === 'round' && this.phase === 'rise') {
      var all = true;
      this.isles.forEach(function (q) { if (q.flight === self.flight && q.state !== 'rest' && q.state !== 'gone') all = false; });
      if (!all && this.phaseTime > cfg.riseSafety) {
        this.isles.forEach(function (q) { if (q.flight === self.flight && (q.state === 'hidden' || q.state === 'rise')) { q.state = 'rest'; q.rise = 1; q.yOff = 0; q.alpha = 1; q.thingA = 1; } });
        all = true;
      }
      if (all && !this._rocketHome()) { all = false; if (this.phaseTime > cfg.riseSafety + 2 && this._fl) this._abortFlight(); }
      if (all) {
        if (this._riseDone < 0) this._riseDone = this.time;
        if (this.time - this._riseDone >= (this._riseFirst ? cfg.askAfterRise : cfg.nextAfterRise) - 1e-9) { this._setPhase('play'); if (this._riseFirst) this._ask(); else this._next(); }
      }
    }
  };

  // ---------------------------------------------------------------- puffs, ripples, splashes
  P._stepPuffs = function (h) {
    for (var i = this.puffs.length - 1; i >= 0; i--) {
      var d = this.puffs[i]; d.t += h;
      var dr = d.kind === 'drop' ? Math.pow(0.6, h) : Math.pow(0.12, h);
      d.vx *= dr; d.vy = d.vy * dr + d.g * h; d.x += d.vx * h; d.y += d.vy * h; d.rot += d.spin * h;
      var u = d.t / d.life;
      d.r = d.r0 * (d.kind === 'puff' ? 1 + 1.2 * u : d.kind === 'spark' ? 1 - 0.5 * u : d.kind === 'bubble' ? 1 + 0.3 * u : 1);
      d.a = 0.85 * (1 - u) * Math.min(1, u * 12 + 0.3);
      if (u >= 1) this.puffs.splice(i, 1);
    }
    for (i = this.ripples.length - 1; i >= 0; i--) {
      var q = this.ripples[i]; q.t += h;
      var v = q.t / q.life;
      q.r = lerp(q.r0, q.r1, easeOut(v)); q.a = q.a0 * (1 - v);
      if (v >= 1) this.ripples.splice(i, 1);
    }
    for (i = this.splashes.length - 1; i >= 0; i--) {
      var s = this.splashes[i]; s.t += h; s.k = clamp(s.t / s.life, 0, 1);
      if (s.k >= 1) this.splashes.splice(i, 1);
    }
  };

  // ---------------------------------------------------------------- surprises (DESIGN §5.2): parrot, dolphin, fish school
  P._allFeet = function () {
    var L = this.layout, out = [];
    this._homes.forEach(function (H) { H.homes.forEach(function (p) { var hp = hitPt(L, p.x, p.y); out.push({ x: hp.x, y: hp.y, r: L.hitR, foot: isleFoot(L, p.x, p.y) }); }); });
    this.isles.forEach(function (m) { if (m.state !== 'gone' && m.state !== 'hidden') { var hp = hitPt(L, m.x, m.y); out.push({ x: hp.x, y: hp.y, r: L.hitR, foot: m.state === 'stone' ? stoneFoot(L, m.x, m.y) : isleFoot(L, m.x, m.y) }); } });
    return out;
  };
  /** The dolphin's peek spot {x, y (waterline)}: on the lane (or another sea line) where its box keeps ≥ 20 px from every island of the
   *  round, the map, the slingshot, the bubble / HUD. */
  P._gibbonSpot = function () {
    var L = this.layout, cfg = this.cfg, A = this._allFeet(), ln = L.lane, best = null, bs = -1e9, c = this._crng;
    var ys = [ln.y];
    for (var yy = L.horizonY + 40; yy <= L.canopyY - 24; yy += 24) if (Math.abs(yy - ln.y) > 12) ys.push(yy);
    ys.sort(function (a, b) { return Math.abs(a - ln.y) - Math.abs(b - ln.y); });
    for (var yi = 0; yi < ys.length && best === null; yi++) {
      var y = ys[yi];
      for (var x = Math.max(ln.x0, L.ins.left) + 70; x <= Math.min(ln.x1, L.W - L.ins.right) - 70; x += 16) {
        var box = { x: x - cfg.gibbonW / 2, y: y - cfg.gibbonH, w: cfg.gibbonW, h: cfg.gibbonH + 16 }, ok = this._onScreen(x, y - 40, 20), md = 1e9;
        for (var k = 0; k < L.keep.length && ok; k++) if (boxGap(box, L.keep[k]) < 6) ok = false;
        if (!ok || boxGap(box, L.mapBox) < 10 || boxGap(box, L.slingBox) < 0) continue;
        for (var i = 0; i < A.length && ok; i++) { var gp = boxGap(box, A[i].foot); if (gp < cfg.gibbonGap) ok = false; md = Math.min(md, gp); }
        if (!ok) continue;
        var sc = Math.min(md, 240) + c.float(0, 40);
        if (sc > bs) { bs = sc; best = { x: x, y: y }; }
      }
    }
    return best;
  };
  /** The fish school's spot: a free sea spot ≥ hitR + 40 + 27 px from every island hit centre, clear of the rocket, map, perch, bubble. */
  P._firefliesSpot = function () {
    var L = this.layout, cfg = this.cfg, A = this._allFeet(), best = null, bs = -1e9, c = this._crng, rb = this.rocketBox(), R = cfg.fireflySpread;
    for (var y = L.horizonY + R + 10; y <= L.canopyY - R * 0.6; y += 16) for (var x = L.sky.x0 + R + 10; x <= L.sky.x1 - R - 10; x += 16) {
      var box = { x: x - R, y: y - R, w: 2 * R, h: 2 * R }, ok = this._onScreen(x, y, R * 0.6), md = 1e9;
      for (var k = 0; k < L.keep.length && ok; k++) if (boxGap(box, L.keep[k]) < 10) ok = false;
      if (!ok || boxGap(box, L.mapBox) < 10 || boxGap(box, rb) < 20 || boxGap(box, L.perchBox) < 10 || boxGap(box, L.slingBox) < 0) continue;
      for (var i = 0; i < A.length && ok; i++) { var d = hyp(x - A[i].x, y - A[i].y); if (d < A[i].r + cfg.fireflyGap + 0.5 * R || boxGap(box, A[i].foot) < 10) ok = false; md = Math.min(md, d - A[i].r); }
      if (!ok) continue;
      var sc = Math.min(md, 300) + c.float(0, 40);
      if (sc > bs) { bs = sc; best = { x: x, y: y }; }
    }
    return best;
  };
  P._spawnSurprise = function () {
    var cfg = this.cfg, L = this.layout, type = this.surprise, c = this._crng;
    if (type === 'gibbon' && !this.gibbon) {
      var gs = this._gibbonSpot();
      if (!gs) type = 'toucan';
      else {
        var dirIn = gs.x < L.W / 2 ? 1 : -1, x0 = dirIn > 0 ? L.ins.left - 60 : L.W - L.ins.right + 60;
        this.gibbon = { x: x0, y: gs.y, hx: x0, wl: gs.y, spot: gs, dir: dirIn, state: 'in', t: 0, a: 0, rot: 0, _prot: 0, flip: 0, _pflip: 0, flipT: -1,
          bx: x0, by: gs.y, _px: x0, _py: gs.y, _pbx: x0, _pby: gs.y, face: dirIn, frame: 'dolphin', sub: 1, _psub: 1, n: 0, N: 1, hop0: x0, hop1: x0 };
        this._gibbonPlanHops(gs.x);
        this._emit({ type: 'gibbon', dolphin: true, x: gs.x, y: gs.y });
      }
    }
    if (type === 'fireflies' && !this.fireflies) {
      var fs = this._firefliesSpot();
      if (!fs) type = 'toucan';
      else {
        var n = c.int(cfg.fireflyN[0], cfg.fireflyN[1]), flies = [];
        for (var i = 0; i < n; i++) {
          var a0 = c.float(0, TAU), rr = c.float(0.3, 1) * cfg.fireflySpread, sx = fs.x + Math.cos(a0) * rr * 1.6 + (c.chance(0.5) ? 1 : -1) * 160, sy = fs.y + Math.sin(a0) * rr * 0.5;
          flies.push({ x: sx, y: sy, _px: sx, _py: sy, vx: 0, vy: 0, r: c.float(10, 14), a: 0, ph: c.float(0, TAU), wx: c.float(0.25, 0.55), wy: c.float(0.3, 0.6),
            ax: c.float(0.35, 1) * cfg.fireflySpread, ay: c.float(0.2, 0.45) * cfg.fireflySpread, heart: i / n, rot: 0, face: 1, air: 0, jT: -1, jNext: c.float(cfg.fishJump[0], cfg.fishJump[1]), jy: 0 });
        }
        this.fireflies = { x: fs.x, y: fs.y, wl: fs.y - 0.3 * cfg.fireflySpread, state: 'in', t: 0, a: 0, flies: flies, heartT: -1, fish: true };
        this._emit({ type: 'fireflies', fish: true, n: n, x: fs.x, y: fs.y });
      }
    }
    if (type === 'toucan' && !this.toucan) {
      var tx = L.perch.x, ty = L.perch.y, fx = L.portrait ? L.W + 60 : L.ins.left - 60, fy = L.play.y0 - 40;
      this.toucan = { x: fx, y: fy, _px: fx, _py: fy, x0: fx, y0: fy, state: 'in', t: 0, a: 0, face: -1, flap: 0, call: 0, hop: 0, _phop: 0, hopT: -1, frame: 'parrot' };
      this._emit({ type: 'toucan', parrot: true, x: tx, y: ty });
    }
    this.surprise = type;
  };
  /** The dolphin's leaps: N (2–3) equal ballistic hops from where it is to `to` along its waterline. */
  P._gibbonPlanHops = function (to) {
    var g = this.gibbon, cfg = this.cfg, d = Math.abs(to - g.x);
    g.N = clamp(Math.ceil(d / cfg.gibbonStepMax), 2, 3); g.step = d / g.N; g.n = 0; g.t = 0; g.target = to; g.hop0 = g.x; g.hop1 = g.x + sgn(to - g.x) * g.step;
  };
  /** Pose: in / out = ballistic hops (sub 0 in the air, 1 under water between hops), peek = head up, bobbing; a tap = a flip hop. */
  P._poseGibbon = function (h) {
    var g = this.gibbon, cfg = this.cfg, L = this.layout;
    if (g.state === 'in' || g.state === 'out') {
      var u = clamp(g.t / cfg.gibbonHop, 0, 1), dir = sgn(g.hop1 - g.hop0);
      g.x = lerp(g.hop0, g.hop1, u); g.y = g.wl - cfg.gibbonHopH * 4 * u * (1 - u);
      var vx = (g.hop1 - g.hop0) / cfg.gibbonHop, vy = -cfg.gibbonHopH * 4 * (1 - 2 * u) / cfg.gibbonHop;
      g.rot = Math.atan2(vy, Math.abs(vx)) * dir; g.face = dir; g.sub = u < 0.12 ? 1 - u / 0.12 : u > 0.88 ? (u - 0.88) / 0.12 : 0; g.frame = 'dolphin';
    } else if (g.state === 'peek') {
      g.x = g.spot.x; g.rot = -0.25 * g.face;
      var fy = 0;
      if (g.flipT >= 0) { var uf = clamp(g.flipT / cfg.gibbonFlip, 0, 1); fy = cfg.gibbonFlipH * 4 * uf * (1 - uf); g.flip = TAU * smooth(uf) * g.face; g.frame = 'dolphin_flip'; }
      else { g.flip = 0; g.frame = 'dolphin'; }
      g.y = g.wl - 26 + 4 * Math.sin(this.time * 2.4) - fy; g.sub = fy > 30 ? 0 : 0.45;
    }
    g.bx = g.x; g.by = g.y;
    void h; void L;
  };
  P._tapToucan = function () { var q = this.toucan; q.hopT = 0; q.call = 0.001; this._emit({ type: 'toucanTap', x: q.x, y: q.y - 0.5 * this.cfg.toucanH }); };
  P._tapGibbon = function () { var q = this.gibbon; if (q.state === 'peek' && q.flipT < 0) q.flipT = 0; this._emit({ type: 'gibbonTap', x: q.x, y: q.y }); };
  P._tapFireflies = function () {
    var q = this.fireflies;
    if (q.state === 'swarm') { q.state = 'heart'; q.heartT = 0; q.flies.forEach(function (f) { f.hx0 = f.x; f.hy0 = f.y; }); }
    this._ripple(q.x, q.wl, 20, 90, 1.0, 0.6);
    this._emit({ type: 'firefliesTap', x: q.x, y: q.y });
  };
  P._stepSurprises = function (h) {
    var cfg = this.cfg, L = this.layout, c = this._crng;
    if (this._surpriseAt >= 0 && this.time >= this._surpriseAt && this.state === 'round' && this.phase !== 'wipe' && this.phase !== 'rise') { this._surpriseAt = -1; this._spawnSurprise(); }
    var b = this.toucan;
    if (b) {
      b.t += h;
      var tx = L.perch.x, ty = L.perch.y;
      if (b.state === 'in') {
        var ub = smooth(b.t / cfg.toucanIn);
        b.x = lerp(b.x0, tx, ub); b.y = lerp(b.y0, ty, ub) - 90 * Math.sin(Math.PI * ub); b.a = Math.min(1, b.t * 3); b.flap = 0.5 + 0.5 * Math.sin(b.t * 30); b.face = tx >= b.x0 ? 1 : -1;
        if (b.t >= cfg.toucanIn) { b.state = 'perch'; b.t = 0; b.x = tx; b.y = ty; b.flap = 0; b.face = -1; }
      } else if (b.state === 'perch') {
        b.x = tx; b.y = ty; b.flap = 0; b.a = 1;
        if (b.hopT >= 0) { b.hopT += h; var uh = clamp(b.hopT / cfg.toucanHop, 0, 1); b.hop = cfg.toucanHopH * 4 * uh * (1 - uh); if (uh >= 1) { b.hopT = -1; b.hop = 0; } }
        if (b.call > 0) { b.call = Math.min(1, b.call + h / cfg.toucanCall); if (b.call >= 1) b.call = 0; }
        if (b.t >= cfg.toucanStay) { b.state = 'out'; b.t = 0; b.x0 = tx; b.y0 = ty; b.hop = 0; }
      } else {
        var uo = smooth(b.t / cfg.toucanOut), ex = L.portrait ? L.ins.left - 60 : L.W + 60;
        b.x = lerp(b.x0, ex, uo); b.y = lerp(b.y0, L.play.y0 - 60, uo) - 60 * Math.sin(Math.PI * uo); b.a = 1 - uo; b.flap = 0.5 + 0.5 * Math.sin(b.t * 30); b.face = ex > b.x0 ? 1 : -1;
        if (b.t >= cfg.toucanOut) this.toucan = null;
      }
      if (this.toucan) b.frame = b.call > 0 ? 'parrot_call' : 'parrot';
    }
    var g = this.gibbon;
    if (g) {
      g.t += h;
      if (g.state === 'in' || g.state === 'out') {
        if (g.t >= cfg.gibbonHop) {   // splash into the water at the end of each hop
          this._splash(g.hop1, g.wl, 0.7); this._ripple(g.hop1, g.wl, 14, 70, 0.9, 0.7);
          g.n++; g.t = 0; g.x = g.hop0 = g.hop1;
          if (g.n >= g.N) {
            if (g.state === 'in') { g.state = 'peek'; g.t = 0; g.x = g.spot.x; }
            else { this.gibbon = null; }
          } else g.hop1 = g.hop0 + sgn(g.target - g.hop0) * g.step;
        }
        if (this.gibbon) g.a = g.state === 'in' ? Math.min(1, g.a + h * 3) : clamp(1 - (g.n + g.t / cfg.gibbonHop) / g.N * 1.1 + 0.15, 0, 1);
      } else if (g.state === 'peek') {
        g.a = 1;
        if (g.flipT >= 0) {
          var was = g.flipT; g.flipT += h;
          if (was < cfg.gibbonFlip && g.flipT >= cfg.gibbonFlip) { this._splash(g.x, g.wl, 0.8); this._ripple(g.x, g.wl, 14, 80, 1.0, 0.7); g.flipT = -1; }
        }
        if (g.t >= cfg.gibbonStay && g.flipT < 0) {
          g.state = 'out'; var ex2 = g.dir > 0 ? L.W - L.ins.right + 80 : L.ins.left - 80;
          g.x = g.spot.x; this._gibbonPlanHops(ex2); g.face = sgn(ex2 - g.x);
        }
      }
      if (this.gibbon) this._poseGibbon(h);
    }
    var F = this.fireflies;
    if (F) {
      F.t += h;
      if (F.state === 'in') { F.a = Math.min(1, F.t / cfg.fireflyIn); if (F.t >= cfg.fireflyIn) F.state = 'swarm'; }
      else if (F.state === 'heart') { F.heartT += h; if (F.heartT >= cfg.fireflyHeart) { F.state = 'swarm'; F.heartT = -1; this._splash(F.x, F.wl, 0.9); this._ripple(F.x, F.wl, 20, 110, 1.1, 0.7); } }
      else if (F.state === 'out') { F.a = Math.max(0, 1 - F.t / cfg.fireflyOut); }
      if (F.state !== 'out' && F.state !== 'heart' && F.t >= cfg.fireflyStay) { F.state = 'out'; F.t = 0; }
      var tt = this.time, hk = 2.9;
      for (var i = 0; i < F.flies.length; i++) {
        var q = F.flies[i], tgx, tgy, px = q.x;
        if (F.state === 'heart') {   // they leap together: an arc out of the water to their place in a heart above the spot, then back
          var hu = clamp(F.heartT / cfg.fireflyHeart, 0, 1), th = TAU * q.heart, sn = Math.sin(th);
          var hx = F.x + hk * 16 * sn * sn * sn, hy = F.y - 95 - hk * (13 * Math.cos(th) - 5 * Math.cos(2 * th) - 2 * Math.cos(3 * th) - Math.cos(4 * th));
          var e = hu < 0.3 ? smooth(hu / 0.3) : hu < 0.7 ? 1 : 1 - smooth((hu - 0.7) / 0.3);
          q.x = lerp(q.hx0, hx, e); q.y = lerp(q.hy0, hy, e); q.vx = q.vy = 0; q.air = q.y < F.wl ? 1 : 0;
          q.rot = hu < 0.5 ? -0.6 * q.face : 0.6 * q.face;
        } else {
          tgx = F.x + q.ax * Math.sin(TAU * q.wx * tt + q.ph); tgy = F.y + q.ay * Math.sin(TAU * q.wy * tt + 1.7 * q.ph) + (F.state === 'out' ? 60 * (F.t / cfg.fireflyOut) : 0);
          q.vx += (3.2 * 3.2 * (tgx - q.x) - 2 * 0.8 * 3.2 * q.vx) * h; q.vy += (3.2 * 3.2 * (tgy - q.y) - 2 * 0.8 * 3.2 * q.vy) * h;
          q.x += q.vx * h; q.y += q.vy * h;
          // a little jump now and then (a small ballistic hop out of the water + a plink ring)
          q.jNext -= h;
          if (q.jT < 0 && q.jNext <= 0 && F.state === 'swarm') { q.jT = 0; q.jNext = c.float(cfg.fishJump[0], cfg.fishJump[1]); }
          if (q.jT >= 0) { q.jT += h; var ju = clamp(q.jT / 0.5, 0, 1); q.jy = 34 * 4 * ju * (1 - ju); if (ju >= 1) { q.jT = -1; q.jy = 0; this._ripple(q.x, F.wl, 4, 22, 0.6, 0.5); } } else q.jy = 0;
          q.air = q.jy > 8 ? 1 : 0;
          q.rot = q.jT >= 0 ? (q.jT < 0.25 ? -0.5 : 0.5) * q.face : 0.15 * Math.sin(tt * 6 + q.ph);
        }
        if (Math.abs(q.x - px) > 0.05) q.face = q.x > px ? 1 : -1;
        q.dy = -(q.jy || 0);
        q.a = F.a * (q.air ? 1 : 0.7);
      }
      if (F.state === 'out' && F.t >= cfg.fireflyOut) this.fireflies = null;
    }
  };

  // ---------------------------------------------------------------- simulation
  P.update = function (dt) {
    if (!(dt > 0)) return;
    var h = this.cfg.step;
    this._acc += Math.min(dt, this.cfg.maxFrame);
    while (this._acc >= h - 1e-12) { this._acc -= h; this._step(h); }
    if (this._acc < 0) this._acc = 0;
    this.alpha = this._acc / h;
  };
  P._twins = function () {
    var i, o;
    for (i = 0; i < this.isles.length; i++) this._twinIsle(this.isles[i]);
    for (i = 0; i < this.puffs.length; i++) { o = this.puffs[i]; o._px = o.x; o._py = o.y; }
    for (i = 0; i < this.ripples.length; i++) { o = this.ripples[i]; o._pr = o.r; o._pa = o.a; }
    for (i = 0; i < this.splashes.length; i++) { o = this.splashes[i]; o._pk = o.k; }
    for (i = 0; i < this.garland.length; i++) { o = this.garland[i]; o._pswing = o.swing; o._ppop = o.pop; o._pglow = o.glow; }
    for (i = 0; i < this.trail.length; i++) this.trail[i]._plit = this.trail[i].lit;
    this._twinsRocket();
    var b = this.bobo, s = this.sling;
    b._px = b.x; b._py = b.y; b._prot = b.rot; b._plean = b.lean; b._pscarf = b.scarf;
    s._ppx = s.px; s._ppy = s.py; s._ppouchX = s.pouch.x; s._ppouchY = s.pouch.y; s._pwob = s.wob; s._pstretch = s.stretch; s._psnapped = s.snapped;
    if (this.flyer) { o = this.flyer; o._px = o.x; o._py = o.y; o._ps = o.s; o._prot = o.rot; }
    if (this.toucan) { o = this.toucan; o._px = o.x; o._py = o.y; o._phop = o.hop; }
    if (this.gibbon) { o = this.gibbon; o._px = o.x; o._py = o.y; o._pbx = o.bx; o._pby = o.by; o._prot = o.rot; o._pflip = o.flip; o._psub = o.sub; }
    if (this.fireflies) for (i = 0; i < this.fireflies.flies.length; i++) { o = this.fireflies.flies[i]; o._px = o.x; o._py = o.y; o._pdy = o.dy || 0; }
    if (this.hintHand) { this.hintHand._px = this.hintHand.x; this.hintHand._py = this.hintHand.y; }
    if (this.wipe) this.wipe._pt = this.wipe.t;
    if (this.finale) { this.finale._plit = this.finale.lit; this.finale._px = this.finale.x; this.finale._psparkX = this.finale.sparkX; this.finale._psparkY = this.finale.sparkY; }
  };
  P._step = function (h) {
    var cfg = this.cfg;
    this._twins();
    this.time += h; this.stateTime += h; this.phaseTime += h;
    this.wind = this.windModel.step(h, this.weather) + this._breezeExt;
    this.gust = this.windModel.gust;
    this.windModel.drain();
    switch (this.state) {
      case 'intro': if (this.stateTime >= cfg.introTime) { this._prepareRound(); this._beginRise(true); } break;
      case 'round': this._stepRound(h); break;
      case 'roundDone': if (this.phase === 'finale' && this.stateTime >= cfg.cheerHold) this._startWipe(); break;
      case 'talk':
        if (this.talkAnswered) { if (this.stateTime >= cfg.talkAfterAnswer) this._levelDone(); break; }
        this._talkAskT += h;
        if (this._talkAsks < cfg.talkMaxAsks && this._talkAskT >= cfg.talkAskTime - 1e-9) {
          this._talkAskT = 0; this._talkAsks++;
          if (this._talkAsks >= cfg.talkGlowAfterAsks) this.talk.glowAnswer = true;
          this._emit({ type: 'talkAsk', talk: this.talk, n: this._talkAsks, glowAnswer: this.talk.glowAnswer });
        } else if (this._talkAsks >= cfg.talkMaxAsks && this._talkAskT >= cfg.talkGiveUp - 1e-9) this.talkAnswer(this.talk.answer, true);
        break;
      case 'levelDone':
        if (this.stateTime >= cfg.levelDoneTime) {
          if (this.level < this.levels.length - 1) this.startLevel(this.level + 1);
          else {
            this._setState('sessionDone'); this.phase = null;
            this.lastTopics = this.levels.slice();
            this._mood('dance', 1e9);
            this._emit({ type: 'sessionDone', stars: this.stars });
          }
        }
        break;
    }
    this._stepWipe(h);
    this._stepIsles(h);
    this._stepSling(h);
    this._stepRocket(h);
    if (this.sling.attached) { var cc = this._com(); this.sling.pouch.x = cc.x; this.sling.pouch.y = cc.y; }   // the pouch holds the rocket's centre
    this._stepFlyer(h);
    this._stepGarland(h);
    this._stepSurprises(h);
    this._stepHint(h);
    this._stepPuffs(h);
    this._stepBobo(h);
    // the aim arc: shown while pulled with something to show / in the tap path's aim, fades 0.3 s after
    var on = (this.sling.grab && !!this.aimPts) || this.phase === 'aim';
    if (this.aimPts || on) {
      this.aimAlpha = clamp(this.aimAlpha + (on ? h : -h) / cfg.aimFade, 0, 1);
      if (!on && this.aimAlpha <= 0) { this.aimPts = null; this._aimPlan = null; }
    }
  };
  P._stepRound = function (h) {
    var cfg = this.cfg;
    switch (this.phase) {
      case 'play':
        if (this.interactive && (!this._g || (this.time - this._g.t > cfg.idleRestHold && this._g.maxD < cfg.tapMovePx))) {
          this._idleT += h;
          if (this._idleT >= this._idleGap - 1e-9) {
            this._idleT = 0; this._idleGap = Math.min(cfg.idleMax, this._idleGap * cfg.idleBackoff); this._idleN++;
            this._mood('think');
            var M = this._head();
            this._emit({ type: 'idle', n: this._idleN, promptKey: this.cur.promptKey, params: this.cur.params, rule: this.cur.rule, left: this.cur.k - this.flight, mode: this.cur.mode, x: M.x, y: M.y });
            if (this._idleN >= cfg.idleHintFrom) this._autoHint(true);
          }
        }
        break;
      case 'aim': {
        var r = this.rocket, c = this._crng;
        if (this.phaseTime > cfg.aimPull && c.chance(h * 8)) this._puff(r.x + c.float(-10, 10), r.y - 2, c.float(-30, 30), c.float(10, 30), c.float(3, 5), 'puff', 0, 0.5);
        if (this.phaseTime >= cfg.aimTime - 1e-9) { var m = this.isleById(this.chosen); this.sling.power = this.sling.auto ? hyp(this.sling.auto.x, this.sling.auto.y) / this.layout.maxPull : 0; this._launch(m, { tap: true }); }
        break;
      }
      case 'flight': if (this._fl && this.rocket.t > cfg.flightMax + cfg.flightSafety) this._abortFlight(); break;
      case 'bounce': {
        var B = this._bounce;
        if (B) {
          B.t += h;
          if (!B.hopped && B.t >= cfg.bounceHold) { B.hopped = true; this._goHome('bounce'); }
        }
        if (this.phaseTime > cfg.bounceSafety) { if (this._fl) this._abortFlight(); if (this.phase === 'bounce') { this._parkRocket(false); this._backToPlay(); } }
        break;
      }
      case 'collect': this._stepCollect(h); break;
      case 'finale': this._stepFinale(h); break;
    }
    if (this.phase !== 'flight' && this.phase !== 'finale' && this._fl && this.rocket.t > cfg.flightMax + 2) this._abortFlight();
  };

  CR.World = World;
  CR.WindModel = WindModel;
})(window.CR = window.CR || {});
