/* Mika's Garden Rocket — KG.CONFIG + KG.World + KG.WindModel (headless, deterministic sky-isle flight simulation; DESIGN §2, §5.2)
 *
 * ============================== CONVENTIONS ==============================
 *  Units: logical px (short side 720), seconds, radians, y DOWN, rot > 0 clockwise (0 = nose up). Screen space = world space.
 *  update(dt) runs fixed sub-steps of cfg.step (1/120 s). At the START of every sub-step each moving field is copied into its `_p`
 *  twin; render v = _v + (v − _v)·w.alpha.  Full API, CONFIG, events and render contract: docs/MECHANICS.md.
 *
 *  Round = k flights. Flight: sky-isles RISE out of the treetops → play (tap the ONE right isle) → aim (0.45 s: the rocket turns
 *  towards it, engine sputters) → flight (a guided powered flight along a planned curve: lift-off, banking cruise, brake + upright
 *  settle) → dock EXACTLY on the isle (the other isles sink) → collect (the thing flies into the next lantern of the garland; the
 *  isle shrinks to a stepping stone the rocket keeps sitting on) → next flight … → finale (a spark runs along the trail, lanterns
 *  counted, loop-the-loop home to the pad, snowflakes burst) → roundDone → season wipe.
 * ========================================================================
 */
(function (KG) {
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
    padXLand: 150, padUpLand: 70, padXPort: 170, padUpPort: 80, platformHalf: 90,
    canopyUpLand: 70, canopyDownPort: 30,
    vineXLand: 44, vineTopLand: 6, vineXPort: 60, vineAbovePort: 70, slotTop: 46, slotPitch: 56, lanternW: 48, lanternH: 60, slots: 4, vineKeepPad: 12,
    // phones (fix round 2, visual P2-3): bigger lanterns (64 × 80 logical ≈ 35 × 44 CSS px on an iPhone) on a 70 px pitch
    lanternWPhone: 64, lanternHPhone: 80, slotPitchPhone: 70,
    rocketH: 150, rocketHPhone: 165, mikaScale: 0.8,
    sBase: { 3: 190, 4: 190, 5: 176, 6: 160, 7: 160 }, sMin: 140, sStep: 6, phonePortSK: 1.15,
    itemK: 0.55, isleTopK: 0.34, isleUnderK: 0.45, stoneScale: 0.5, landSideK: 0.42,   // fix round 2 (visual P1): 0.28 → 0.42 — the rocket docks on the pad's rim, clear of the thing
    hitK: 0.75, sepK: 0.6, visK: 0.75, visPad: 6, hitInner: 0.85, hitPad: 14, hitPhone: 92, hitLift: 0.35,
    // isle homes: strict rules (relax level 0) and two fallbacks (only when a squeezed screen cannot hold them; MECHANICS §3)
    relax: [{ keep: 40, edge: 40, canopy: 24, vine: 40, obst: 30, gap: 20, len: true },
      { keep: 24, edge: 24, canopy: 16, vine: 24, obst: 14, gap: 10, len: false },
      { keep: 10, edge: 12, canopy: 8, vine: 10, obst: 4, gap: 0, len: false }],
    perchGap: 16, gridStep: 16, homeTries: 12, homeRetries: 4, homeBudget: 40, homeCapK: 1.0, homeJitK: 0.5, flightMinD: 200, flightMaxD: 900, flightMinHard: [150, 120, 0], fitSeeds: 6, fitTries: 6, fitBudget: 16,

    // ---- isles (DESIGN §5.2)
    riseLead: 0.35, riseEach: 0.18, riseTime: 0.55, riseBack: 1.3, riseBelow: 30, askAfterRise: 0.3, nextLead: 0.1, nextAfterRise: 0.15, riseSafety: 4,
    bobAmp: 4, stoneBobAmp: 2, bobHz: [0.35, 0.5], swayAmp: 0.03, wobRot: 0.12,
    dipOmega: 12, dipZeta: 0.3, wobOmega: 9, wobZeta: 0.25, wigOmega: 16, wigZeta: 0.22,
    wrongWob: 0.8, wrongWig: 0.3, rightDip: 3, dockDip: 9, earlyDip: 2,
    goldTime: 0.4, glideTime: 0.3, activeRate: 6, sinkTime: 0.6, sinkDrop: 180, stoneTime: 0.4, stoneFold: 0.55, stemDipZeta: 0.3, flashDecay: 2.5,

    // ---- aim + flight (a guided powered flight on a planned path; px, s)
    aimTime: 1.3, aimK: 0.25, aimMax: 0.25, aimOmega: 14, aimZeta: 0.6, aimPtsN: 16, aimFade: 0.3, aimPuffs: 5,
    liftPad: 80, liftStone: 55, arcMin: 80, arcTop: 36, canopyClear: 20, hoverBase: 40, hoverK: 0.08, hoverMin: 64, hoverMax: 100, approachK: 0.8, liftShortK: 0.25, liftMin: 30, arcShortK: 0.35, hookMin: 50, aLatMax: 4000, hopMin: 90, aimDesc: 0.5,
    flightV: 620, flightT0: 0.45, flightMin: 1.2, flightMax: 2.4, vMax: 760, easeIn: 0.3, easeOut: 0.6,
    brakeLen: 75, brakeBlend: 1.8, rotOmega: 10, rotZeta: 0.8, flightSafety: 1.0, replanMin: 0.5,
    puffEvery: 0.03, puffCap: 90, puffLife: 0.7, trailStep: 16,
    dockSq: 0.16, sqOmega: 16, sqZeta: 0.35, sxK: 0.6, parkOmega: 12, parkZeta: 0.5, dockBits: 6, pokeBounce: 10, bounceG: 1600,

    // ---- collect
    landHold: 0.15, thingHopK: 0.45, thingHopTime: 0.22, flyTime: 0.55, flyApex: 70, flyScale: 0.36, flyNext: 0.1,
    countDelay: 0.45, countStep: 0.4, countTail: 0.3, badgeHold: 1.0, badgeRate: 6, badgeK: 0.42, collectSafety: 6,
    lanternOmega: 4.2, lanternZeta: 0.12, lanternKick: 0.35, lanternWind: 0.004, lanternPopOmega: 14, lanternPopZeta: 0.35,

    // ---- finale + wipe
    finaleLead: 0.2, finaleStep: 0.32, finaleLift: 0.2, loopR: [70, 90], loopV: 760, loopT: [1.6, 2.8], liftLoop: 50,
    fireworksAfter: 0.1, roundDoneAfter: 0.45, finaleSafety: 14, fireworksN: 40,
    cheerHold: 0.4, wipeTime: 1.3, wipeSwap: 0.5, wipeRise: 0.75,

    // ---- help (as the base, incl. its fix-round values)
    hintAfterMisses: 2, hintAfterSoft: 3, assistAfter: 4, hintTime: 5, hintCooldown: 6, hintCycle: 1.6,
    idleTime: 12, idleBackoff: 1.5, idleMax: 30, idleHintFrom: 2, tapMovePx: 24, idleRestHold: 2, sameWrongWindow: 1.0, repeatNoProgress: 0.9,
    leanOmega: 10, leanZeta: 0.45, leanWrong: 0.14, leanHold: 0.6, leanAccK: 0.00012, leanAccMax: 0.12,

    // ---- surprises: one round per chapter (round 1 or 2, never the warm-up); chapters 0–2 rotate robin / possum, winter (chapter 4) = snowflakes
    surpriseNear: 70, surpriseRounds: [1], surpriseTypes: ['robin', 'possum'], nightSurprise: 'snowflakes', nightLevel: 3, surpriseAt: [2, 5],
    robinIn: 1.2, robinStay: 10, robinOut: 1.0, robinR: 50, robinH: 70, robinW: 90, robinCall: 0.8, robinHop: 0.35, robinHopH: 14,
    possumSwing: 0.5, possumArm: 70, possumStepMax: 120, possumStay: 8, possumR: 56, possumH: 110, possumW: 90, possumFlip: 0.6, possumGap: 20,
    fireflyN: [12, 16], fireflyStay: 10, fireflyR: 70, fireflySpread: 55, fireflyHeart: 1.5, fireflyIn: 1.0, fireflyOut: 1.0, fireflyGap: 40,

    // ---- wind (KG.WindModel): px/s² horizontal per season — spring a gentle breeze, summer still air, autumn breezy with a
    // few gentle gusts (gustMood 2), winter calm (the snow drifts)
    breeze: [6, 2.5, 10, 3], gustMood: 2, gustEvery: [8, 14], gustFirst: [4, 8], gustAmp: [12, 20], gustTime: 1.8,

    // ---- Mika
    moodTime: { happy: 0.9, cheer: 1.6, oops: 0.8, think: 1.4, talk: 1.0, wave: 1.4, giggle: 1.0, dance: 2.0, look: 1.0 },
    blink: [2.2, 5], blinkTime: 0.13
  };
  KG.CONFIG = CONFIG;

  var TAU = Math.PI * 2;
  var MIKA_DEFAULT = { waist: [100, 188], box: [26, 10, 178, 196], scale: 0.8, head: [106, 84] };
  var ROCKET_DEFAULT = { nozzle: [80, 276], seat: [80, 70], nose: [80, 8], com: [80, 170], w: 110, mikaScale: 0.8 };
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
  function mikaPoints() { return pts(KG.MIKA_POINTS, MIKA_DEFAULT, ['waist', 'box', 'scale', 'head']); }
  function rocketPoints() {
    var R = pts(KG.ROCKET_POINTS, ROCKET_DEFAULT, ['nozzle', 'seat', 'nose', 'com', 'w', 'mikaScale']);
    if (!(KG.ROCKET_POINTS && isFinite(KG.ROCKET_POINTS.mikaScale)) && KG.MIKA_POINTS && isFinite(KG.MIKA_POINTS.scale)) R.mikaScale = +KG.MIKA_POINTS.scale;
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

  /* ================================================================ paths (DESIGN §5.2 flight)
   * A path = samples {x, y, tx, ty (unit tangent), s (arc length)} of lines / cubic Béziers / circle arcs. pathAt(P, s) interpolates
   * position and tangent. A speed profile maps time → arc length: a smooth ease-in (ta, from v0 to vc), cruise vc, a smooth ease-out
   * (td, vc → 0): s(t) is C¹, v(t) = s'(t) is C¹ (zero acceleration at both ends). */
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
  /** A circle arc: pos = c + r·(d·sin φ, cos φ) for φ from f0 to f1 (φ = 0 is the circle's bottom; d = +1 climbs the right side first). */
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
  /** Evenly spaced (by arc length) points of a path (the aim preview). */
  /** The nose angle the rocket steers to (unwrapped near `rot`): climbing / level it banks along the path tangent; descending it
   *  keeps its tail down (the tangent mirrored about the horizontal: a straight drop is flown upright, lander style) — so the nose
   *  never points below the horizon; over the last brakeLen·brakeBlend px it is blended to upright (`up`, the isle's sway): the flare. */
  function noseAngle(tx, ty) { return Math.atan2(tx, ty > 0 ? ty : -ty); }
  function noseTarget(tx, ty, rot, up, rem, cfg) {
    var tan = noseAngle(tx, ty), tanU = rot + wrap(tan - rot), upU = rot + wrap(up - rot), bb = smooth(1 - rem / (cfg.brakeLen * cfg.brakeBlend));
    return tanU + (upU - tanU) * bb;
  }
  /** The largest curvature (1/px) of a path up to arc length sMax (tangent turn per px over ≥ 6 px steps). */
  function pathCurv(P, sMax) {
    var q = P.pts, best = 0, j = 0;
    for (var i = 0; i < q.length; i++) {
      if (q[i].s > sMax) break;
      while (j < q.length - 1 && q[j].s < q[i].s + 6) j++;
      var ds = q[j].s - q[i].s;
      if (ds < 3) continue;
      var c = q[i].tx * q[j].tx + q[i].ty * q[j].ty, sn = q[i].tx * q[j].ty - q[i].ty * q[j].tx;
      best = Math.max(best, Math.abs(Math.atan2(sn, c)) / ds);
    }
    return best;
  }
  function pathSample(P, n) { var out = []; for (var i = 0; i < n; i++) { var q = pathAt(P, P.len * i / (n - 1)); out.push({ x: q.x, y: q.y }); } return out; }

  /** The approach waypoint V of a flight: beside the landing point (on the side the rocket comes from) and hv px above it
   *  (hv = clamp(40 + 0.08·distance, 64, 100): short hops come in lower); dirX = the horizontal travel direction at V (towards the
   *  isle when the rocket starts right above / below it). */
  function approachPt(from, to, cfg) {
    var dist = hyp(to.x - from.x, to.y - from.y), side = to.side || (from.x >= to.x ? 1 : -1);
    var hv = clamp(cfg.hoverBase + cfg.hoverK * dist, cfg.hoverMin, cfg.hoverMax), Vx = to.x + side * cfg.approachK * hv, Vy = to.y - hv;
    // climbs always arrive at V flying towards the isle (V past the start → a smooth S); descending hops travel towards V
    var dx = Vx - from.x, desc = Vy > from.y - 20, dirX = desc && Math.abs(dx) > 30 ? sgn(dx) : -side;
    // a descending hop needs room to tip over sideways: V at least hopMin px from the start in the travel direction
    if (desc && dirX * (Vx - from.x) < cfg.hopMin) Vx = from.x + dirX * cfg.hopMin;
    return { x: Vx, y: Vy, hv: hv, side: side, dist: dist, dirX: dirX, desc: desc };
  }
  /** The aim heading (rad, 0 = up): a gentle lean (≤ aimMax) towards the approach waypoint (descending hops: towards dirX). */
  function flightHeading(from, to, cfg) {
    var V = approachPt(from, to, cfg);
    if (V.desc) return V.dirX * cfg.aimDesc;
    return clamp(Math.atan2(V.x - from.x, -(V.y - from.y)) * cfg.aimK, -cfg.aimMax, cfg.aimMax);
  }
  /**
   * planFlight(from, to, L, cfg, o) — the guided flight (DESIGN §5.2): from = {x, y (nozzle), rot (the nose heading)}, to = {x, y
   * (the landing point), side (the side the rocket comes from)}. o = {lift (px straight along the nose first; pad 80, stone 55 —
   * ≤ 0.25·distance on short hops, ≥ 30; a re-plan 0), v0 (initial speed, re-plans), T (forced duration, re-plans)}.
   *   1. lift: a straight line P0 → P1 along the nose (≥ 70 px from the pad);
   *   2. climb + cruise: a cubic P1 → V (the approach waypoint beside / above the landing point) with C1 = P1 + n0·a (tangent-
   *      continuous with the lift) and C2 = V − dV·b, dV = the arrival direction at V (towards the isle; horizontal when V is
   *      above P1, tilted down on descending flights); C2 never lies behind P1 (x stays monotonic: no cusp). C1 / C2 are raised
   *      until the path rises ≥ min(80, 0.35·distance) above the chord, never above play.y0 + 30 (the bubble band: the control
   *      points stay below it, so the curve does) nor below canopyY − 20;
   *   3. flare: a cubic V → landing point that turns from dV into a vertical settle (C4 straight above the landing point).
   *   The nose banks along the tangent and turns upright over the last brakeLen·brakeBlend px (the brake). Duration T =
   *   clamp(len / 620 + 0.45, 1.2, 2.4) (cruise ≤ 760 px/s), ease-in 0.3 s, ease-out 0.6 s.
   * → {path, len, T, prof, aim (16 points), P0, P1, C1, C2, V, C3, C4, P3, side, bulge, top, heading}
   */
  function planFlight(from, to, L, cfg, o) {
    o = o || {};
    var rot0 = isFinite(from.rot) ? from.rot : 0, nx = Math.sin(rot0), ny = -Math.cos(rot0);
    var yLow = L.canopyY - cfg.canopyClear;
    var P0 = { x: from.x, y: from.y }, P3 = { x: to.x, y: to.y }, A = approachPt(P0, to, cfg), side = A.side, dist = A.dist;
    // the ceiling: play.y0 + 36 (under the bubble band; the isles' tops are ≥ play.y0 + itemH, so both ends lie below it); only a
    // re-plan from a point above it may start higher
    var yTop = Math.max(L.ins.top + 10, Math.min(L.play.y0 + cfg.arcTop, Math.min(P0.y, P3.y) - 20));
    var lift = o.lift !== undefined ? o.lift : cfg.liftPad;
    if (lift > 0 && lift < cfg.liftPad) lift = clamp(cfg.liftShortK * dist, cfg.liftMin, lift);   // a stone: shorter lift on short hops
    if (lift > 0 && ny < -0.2) lift = Math.min(lift, Math.max(10, (P0.y - yTop) / -ny));          // a stone right under the ceiling
    var P1 = { x: P0.x + nx * lift, y: P0.y + ny * lift };
    var V = { x: clamp(A.x, L.ins.left + 30, L.W - L.ins.right - 30), y: Math.max(A.y, yTop) };
    var dx = V.x - P1.x, dirX = A.dirX, adx = Math.abs(dx);
    var d1 = hyp(V.x - P1.x, V.y - P1.y), k = clamp((V.y - P1.y + 20) / Math.max(60, adx), 0, 1.5);
    var dvx = dirX, dvy = k, dl = hyp(dvx, dvy); dvx /= dl; dvy /= dl;
    var a = clamp(0.4 * d1, 40, 280), b = clamp(0.4 * d1, 40, 240);
    if (o.v0) a = Math.max(a, Math.min(260, o.v0 * 0.35));
    if (ny < -0.2) a = Math.min(a, Math.max(10, (P1.y - yTop) / -ny));   // C1 stays below the bubble band (on the nose ray)
    // C2 sits behind V along the arrival direction, at least 50 px sideways (a hop right above / below the rocket becomes a smooth
    // sideways hook, never a cusp); when the rocket travels towards V it never lies behind P1
    var bx = Math.max(cfg.hookMin, dvx * dirX * b);
    if (dirX * dx > 0) bx = Math.min(bx, Math.max(cfg.hookMin, 0.6 * adx));
    var xL = L.ins.left + 20, xR = L.W - L.ins.right - 20;   // control points inside the screen: so is the curve (convex hull)
    var C1 = { x: P1.x + nx * a, y: P1.y + ny * a }, C2 = { x: clamp(V.x - dirX * bx, xL, xR), y: V.y - dvy * b };
    var cdx = P3.x - P1.x, arcMin = Math.min(cfg.arcMin, cfg.arcShortK * dist) * clamp(2 * Math.abs(cdx) / Math.max(1, dist), 0, 1), top = 0, bulge = 0;
    function chordY(x) { if (Math.abs(cdx) < 1) return Math.min(P1.y, P3.y); var u = clamp((x - P1.x) / cdx, 0, 1); return P1.y + (P3.y - P1.y) * u; }
    for (var it = 0; it < 24; it++) {
      C2.y = clamp(C2.y, yTop, yLow);
      top = 1e9; bulge = -1e9;
      for (var i = 1; i < 24; i++) { var q = cubicAt(P1, C1, C2, V, i / 24); top = Math.min(top, q.y); bulge = Math.max(bulge, chordY(q.x) - q.y); }
      bulge = Math.max(bulge, chordY(V.x) - V.y);
      if (bulge >= arcMin - 0.5 || it === 23) break;
      var up = (arcMin - bulge) / 0.75 + 2, room = C2.y - yTop, aMax = ny < -0.2 ? Math.max(10, (P1.y - yTop) / -ny) : a;
      if (room <= 0.5 && a >= aMax - 0.5) break;   // both control points at the ceiling: the bubble band wins
      C2.y -= Math.min(up, Math.max(0, room));
      a = Math.min(a + up, aMax); C1 = { x: P1.x + nx * a, y: P1.y + ny * a };
    }
    // the arrival direction at V follows C2 (it may have been raised): the flare starts tangent-continuous
    var tvx = V.x - C2.x, tvy = V.y - C2.y, tl = hyp(tvx, tvy) || 1; tvx /= tl; tvy /= tl;
    var c4 = Math.max(20, 0.55 * (P3.y - V.y)), b3 = clamp(0.45 * hyp(P3.x - V.x, P3.y - V.y), 20, 90);
    var C3 = { x: clamp(V.x + tvx * b3, xL, xR), y: V.y + tvy * b3 }, C4 = { x: P3.x, y: P3.y - c4 };
    var P = pathNew();
    if (lift > 0.5) addLine(P, P0, P1, 6);
    addCubic(P, P1, C1, C2, V, 64);
    addCubic(P, V, C3, C4, P3, 24);
    // cruise speed: ≤ 760 px/s and ≤ √(aLat / κ) of the sharpest bend before the brake (tight hooks fly slower)
    var kap = pathCurv(P, P.len - cfg.brakeLen * cfg.brakeBlend), vcap = Math.min(cfg.vMax, kap > 1e-6 ? Math.sqrt(cfg.aLatMax / kap) : cfg.vMax);
    var T = o.T, ta = cfg.easeIn, td = cfg.easeOut, v0 = o.v0 || 0;
    if (!(T > 0)) {
      T = clamp(P.len / cfg.flightV + cfg.flightT0, cfg.flightMin, cfg.flightMax);
      if ((P.len - v0 * ta / 2) / (T - ta / 2 - td / 2) > vcap) T = Math.min(cfg.flightMax, (P.len - v0 * ta / 2) / vcap + ta / 2 + td / 2);
      if ((P.len - v0 * ta / 2) / (T - ta / 2 - td / 2) > cfg.vMax) T = (P.len - v0 * ta / 2) / cfg.vMax + ta / 2 + td / 2;
    }
    var prof = makeProfile(P.len, T, v0, ta, td);
    return { path: P, len: P.len, T: prof.T, prof: prof, aim: pathSample(P, cfg.aimPtsN), P0: P0, P1: P1, C1: C1, C2: C2, V: V, C3: C3, C4: C4, P3: P3, side: side, kappa: kap, yTop: yTop,
      bulge: bulge, arcMin: arcMin, top: top, heading: rot0, lift: lift, kind: 'flight' };
  }
  /**
   * planLoop(from, L, cfg) — the finale (DESIGN §5.2): lift off the last stone (50 px up), a cubic to the bottom E of a circle of
   * radius r (70–90) in the open sky, a FULL circle (a true loop-the-loop, constant speed), then a cubic onto the pad (arriving from
   * above). The loop runs between the stone and the pad, ≥ 40 px under the bubble band and above the canopy.
   */
  function planLoop(from, L, cfg) {
    var pad = L.pad, sky = L.sky, r = clamp(Math.round(0.11 * Math.min(sky.x1 - sky.x0, sky.y1 - sky.y0)), cfg.loopR[0], cfg.loopR[1]);
    // fix round 2 (visual P3-6): the rocket's body reaches ≈ 0.6·rocketH beyond the circle — keep all of it on screen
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
    if (ny < -0.2) a = Math.min(a, Math.max(10, (P1.y - yTop) / -ny));   // the control points stay below the bubble band: so does the curve
    addCubic(P, P1, { x: P1.x + nx * a, y: P1.y + ny * a }, { x: E.x - d * b, y: E.y }, E, 48);
    var s0 = P.len;
    addArc(P, C, r, d, 0, TAU, 96);
    var s1 = P.len, side = E.x >= pad.x ? 1 : -1, d2 = hyp(pad.x - E.x, pad.y - E.y), hv = clamp(0.32 * d2, 110, 230), b2 = clamp(0.35 * d2, 60, 220);
    addCubic(P, E, { x: E.x + d * b2, y: E.y }, { x: pad.x + side * 0.3 * hv, y: clamp(Math.min(pad.y - hv, L.canopyY - cfg.canopyClear), yTop, 1e9) }, { x: pad.x, y: pad.y }, 60);
    var T = clamp(P.len / cfg.loopV + (cfg.easeIn + cfg.easeOut) / 2, cfg.loopT[0], cfg.loopT[1]);
    var prof = makeProfile(P.len, T, 0, cfg.easeIn, cfg.easeOut);
    return { path: P, len: P.len, T: prof.T, prof: prof, loopS0: s0, loopS1: s1, centre: C, r: r, d: d, side: side, kind: 'loop', P0: P0 };
  }

  /* ================================================================ wind (gentle breeze; DESIGN §5.3) */
  function WindModel(seed, cfg) {
    this.cfg = cfg || CONFIG; this.rng = new KG.RNG(seed === undefined ? 5 : seed);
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
        this._gT = 0; this.gustDir = this.rng.sign(); this._gA = this.rng.float(c.gustAmp[0], c.gustAmp[1]);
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
    if (hb && bubble.x + bubble.w > hb.x - 10 && bubble.y < hb.y + hb.h) {   // the measured HUD: narrower beside it, else below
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
  /** Rocket + Mika art metrics (layout fields rocketS, mikaS, …; the local box of rocket + Mika, nozzle = (0, 0), nose up). */
  function rocketMetrics(L, cfg) {
    var R = rocketPoints(), B = mikaPoints(), bk = R.mikaScale > 0 ? R.mikaScale : cfg.mikaScale;
    var rH = L.phone ? cfg.rocketHPhone : cfg.rocketH;
    var up = Math.max(R.nozzle[1] - R.nose[1], (R.nozzle[1] - R.seat[1]) + bk * (B.waist[1] - B.box[1]));
    var rs = rH / Math.max(1, up), bs = bk * rs;
    L.rocketH = rH; L.rocketS = rs; L.mikaS = bs; L.mikaScale = bk; L.mikaH = 200 * bs;
    L.rocketL = (R.nozzle[1] - R.nose[1]) * rs; L.rocketLc = (R.nozzle[1] - R.com[1]) * rs;
    L.seatUp = (R.nozzle[1] - R.seat[1]) * rs; L.seatDx = (R.seat[0] - R.nozzle[0]) * rs;
    var bx0 = L.seatDx + (B.box[0] - B.waist[0]) * bs, bx1 = L.seatDx + (B.box[2] - B.waist[0]) * bs;
    L.rocketBoxLocal = { x0: Math.min(-0.5 * R.w * rs, bx0), x1: Math.max(0.5 * R.w * rs, bx1), y0: -rH, y1: 4 };
    L.rocketW = L.rocketBoxLocal.x1 - L.rocketBoxLocal.x0;
    L.headUp = L.seatUp + (B.waist[1] - B.head[1]) * bs;   // Mika's head centre above the nozzle (speech events)
  }
  /** The axis-aligned box around the rocket + Mika standing with its nozzle at (x, y), rotated by rot (+ pad px). */
  function rocketBoxAt(L, x, y, rot, pad) {
    var b = L.rocketBoxLocal, c = Math.cos(rot || 0), s = Math.sin(rot || 0), x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    [[b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1]].forEach(function (p) {
      var X = x + p[0] * c - p[1] * s, Y = y + p[0] * s + p[1] * c;
      x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y);
    });
    pad = pad || 0;
    return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad };
  }
  /** Home (treehouse), sky, canopy line, pad, platform, garland vine + slots for a home width (landscape) and isle width S. */
  function homeGeometry(L, cfg, S, homeW) {
    var W = L.W, H = L.H, ins = L.ins, P = L.play, yb = H - ins.bottom, j;
    var lw = L.phone ? cfg.lanternWPhone : cfg.lanternW, lh = L.phone ? cfg.lanternHPhone : cfg.lanternH, pitch = L.phone ? cfg.slotPitchPhone : cfg.slotPitch;
    L.S = S; L.itemH = cfg.itemK * S;
    L.hitR = hitRAt(L, cfg); L.hitLift = cfg.hitLift; L.badgeR = cfg.badgeK * L.itemH;
    if (!L.portrait) {
      var k = homeW / cfg.homeW;
      L.homeW = homeW;
      L.home = { x0: 0, x1: ins.left + homeW, y0: P.y0, y1: H };
      L.canopyY = yb - cfg.canopyUpLand;
      L.pad = { x: ins.left + cfg.padXLand * k, y: yb - cfg.padUpLand };
      L.sky = { x0: L.home.x1, x1: W - ins.right, y0: P.y0, y1: L.canopyY };
      L.vine = { x: ins.left + cfg.vineXLand * k, y0: P.y0 + cfg.vineTopLand, y1: 0 };
    } else {
      var hh = Math.round(cfg.homeH * (L.tall ? cfg.homeTallK : 1));
      L.homeH = hh;
      L.home = { x0: 0, x1: W, y0: yb - hh, y1: H };
      L.canopyY = L.home.y0 + cfg.canopyDownPort;
      L.pad = { x: ins.left + cfg.padXPort, y: yb - cfg.padUpPort };
      L.sky = { x0: ins.left, x1: W - ins.right, y0: P.y0, y1: L.canopyY };
      L.vine = { x: W - ins.right - cfg.vineXPort, y0: L.home.y0 - cfg.slots * pitch - cfg.vineAbovePort, y1: 0 };
    }
    L.platform = { x0: L.pad.x - cfg.platformHalf, x1: L.pad.x + cfg.platformHalf, y: L.pad.y };
    L.lanternW = lw; L.lanternH = lh; L.slotPitch = pitch;
    L.slots = [];
    for (j = 0; j < cfg.slots; j++) L.slots.push({ x: L.vine.x, y: L.vine.y0 + cfg.slotTop + j * pitch });
    L.vine.y1 = L.slots[cfg.slots - 1].y + 4;
    var vp = cfg.vineKeepPad, vb = L.slots[cfg.slots - 1].y + lh;
    L.vineBox = { x: L.vine.x - lw / 2 - vp, y: L.vine.y0 - vp, w: lw + 2 * vp, h: vb - L.vine.y0 + 2 * vp };
    rocketMetrics(L, cfg);
    L.padBox = rocketBoxAt(L, L.pad.x, L.pad.y, 0, 0);
    L.platformBox = { x: L.platform.x0, y: L.platform.y - 8, w: L.platform.x1 - L.platform.x0, h: 24 };
    // surprise anchors: from KG.GardenArt when loaded (the environment artist's art), else fallbacks clear of the pad and the vine
    var perch = null, liana = null;
    try { if (KG.GardenArt && typeof KG.GardenArt.robinPerch === 'function') perch = KG.GardenArt.robinPerch(L); } catch (e) { perch = null; }
    try { if (KG.GardenArt && typeof KG.GardenArt.possumLiana === 'function') liana = KG.GardenArt.possumLiana(L); } catch (e2) { liana = null; }
    if (!perch || !isFinite(perch.x) || !isFinite(perch.y)) perch = L.portrait ? { x: ins.left + 70, y: L.home.y0 + 40 } : { x: ins.left + 190 * (homeW / cfg.homeW), y: P.y0 + 90 };
    if (!liana || !isFinite(liana.y)) liana = { x0: L.sky.x0, x1: L.sky.x1, y: P.y0 + 60 };
    L.perch = { x: perch.x, y: perch.y };
    L.perchBox = { x: perch.x - cfg.robinW / 2, y: perch.y - cfg.robinH - 6, w: cfg.robinW, h: cfg.robinH + 10 };
    L.liana = { x0: liana.x0, x1: liana.x1, y: liana.y };
    if (isFinite(liana.y0) && isFinite(liana.y1)) { L.liana.y0 = liana.y0; L.liana.y1 = liana.y1; L.liana.sag = +liana.sag || 0; }
    return L;
  }
  /** The liana's height at x (GardenArt's sagging curve y0 → y1 with a quadratic sag, or a straight line at y). */
  function lianaY(L, x) {
    var l = L.liana;
    if (!isFinite(l.y0)) return l.y;
    var u = clamp((x - l.x0) / Math.max(1, l.x1 - l.x0), 0, 1);
    return l.y0 + (l.y1 - l.y0) * u + 4 * (l.sag || 0) * u * (1 - u);
  }
  /** the spacing circle between isles stays the city game's (sepK 0.6): the wider garden hit circle (hitK 0.75) must not squeeze placement; the petals are kept apart by visK */
  function sepR(L, cfg) { var r = (cfg.sepK || 0.6) * (L.S * cfg.hitInner) + cfg.hitPad; return L.phone ? Math.max(r, cfg.hitPhone) : r; }
  function hitRAt(L, cfg) { var r = cfg.hitK * (L.S * cfg.hitInner) + cfg.hitPad; return L.phone ? Math.max(r, cfg.hitPhone) : r; }
  /** An isle's footprint box at top centre (x, y): S wide, from the top of its thing to the bottom of the roots (0.45·S below). */
  function isleFoot(L, x, y) { return { x: x - 0.5 * L.S, y: y - L.itemH, w: L.S, h: L.itemH + CONFIG.isleUnderK * L.S }; }
  /** A stepping stone's footprint (the isle at scale 0.5, no thing; + its glow). */
  function stoneFoot(L, x, y) { var s = CONFIG.stoneScale * L.S; return { x: x - 0.5 * s - 4, y: y - 0.25 * s - 6, w: s + 8, h: (0.25 + CONFIG.isleUnderK) * s + 10 }; }
  function hitPt(L, x, y) { return { x: x, y: y - CONFIG.hitLift * L.itemH }; }
  function landAt(L, x, y, side, scale, rot) { var d = side * CONFIG.landSideK * L.S * (scale || 1), c = Math.cos(rot || 0), s = Math.sin(rot || 0); return { x: x + d * c, y: y + d * s }; }
  /** Grid points an isle top centre may use under a relax level (DESIGN §2 rules) → [{x, y, hx, hy, r, b}]. */
  function isleCandidates(L, cfg, lv) {
    var R = cfg.relax[lv], out = [], st = cfg.gridStep, ins = L.ins, sky = L.sky;
    var xl = L.portrait ? ins.left + R.edge : Math.max(ins.left + R.edge, L.home.x1 + R.edge), xr = L.W - ins.right - R.edge;
    for (var y = sky.y0; y <= sky.y1; y += st) {
      for (var x = sky.x0; x <= sky.x1; x += st) {
        var b = isleFoot(L, x, y);
        if (b.x < xl || b.x + b.w > xr || b.y < Math.max(ins.top + R.edge, sky.y0) || b.y + b.h > L.canopyY - R.canopy) continue;   // inside the sky rect
        var ok = true;
        for (var k = 0; k < L.keep.length && ok; k++) if (boxGap(b, L.keep[k]) < R.keep) ok = false;
        if (!ok || boxGap(b, L.vineBox) < R.vine || boxGap(b, L.perchBox) < Math.min(R.vine, cfg.perchGap) || boxGap(b, L.platformBox) < R.obst) continue;
        var vk = cfg.visK || 0.5, vp = cfg.visPad || 0, bv = { x: x - vk * L.S, y: b.y, w: 2 * vk * L.S, h: b.h };
        if (lv < cfg.relax.length - 1 && (bv.x < (L.portrait ? ins.left : L.home.x1) + vp || bv.x + bv.w > L.W - ins.right - vp)) continue;
        if (lv < cfg.relax.length - 1) for (k = 0; k < L.keep.length && ok; k++) if (boxGap(bv, L.keep[k]) < vp) ok = false;
        if (!ok || (lv < cfg.relax.length - 1 && (boxGap(bv, L.vineBox) < vp || boxGap(bv, L.platformBox) < vp))) continue;
        var hp = hitPt(L, x, y);
        out.push({ x: x, y: y, hx: hp.x, hy: hp.y, r: lv < cfg.relax.length - 1 ? L.hitR : sepR(L, cfg), b: b, v: bv });
      }
    }
    return out;
  }
  /** Clearance between two isle candidates: hit circles apart, and footprints never overlap. */
  function sep(a, b, pet) { var d = hyp(a.hx - b.hx, a.hy - b.hy) - a.r - b.r; return (boxGap(a.b, b.b) < 4 || (pet && a.v && b.v && boxGap(a.v, b.v) < (CONFIG.visPad || 0))) ? Math.min(d, -1) : d; }   // garden: the petals (visK) never overlap either
  /**
   * isleHomes(L, m, seed, cfg, o) — m isle homes by seeded farthest-point sampling (with jitter) over the candidates, under the
   * strictest relax level that works. o = {obstacles: [boxes] (stones, the rocket where it sits, …), start {x, y} (where the rocket
   * is: the flight-length rule 200–900 px at level 0), cache {}}. → [{x, y}] with .ok (level 0), .relax (0..2, 3 = forced).
   */
  function isleHomes(L, m, seed, cfg, o) {
    o = o || {};
    var cache = o.cache || {}, obs = o.obstacles || [], st = o.start, i, j, c;
    var best = null, bestMin = -1e9, bestLv = 3, bestLen = false;
    // passes: the strict level with the flight-length preference (200–900 px from the rocket), the strict level without it, then
    // the relax levels (squeezed screens only)
    var passes = [];
    for (var q0 = 0; q0 < cfg.relax.length; q0++) { if (cfg.relax[q0].len && st) passes.push({ lv: q0, len: true }); passes.push({ lv: q0, len: false, min: st ? cfg.flightMinHard[q0] || 0 : 0 }); }
    for (var pi = 0; pi < passes.length; pi++) {
      var lv = passes[pi].lv, pet = lv < cfg.relax.length - 1, R = cfg.relax[lv], all = cache[lv] || (cache[lv] = isleCandidates(L, cfg, lv)), cand = [];
      for (i = 0; i < all.length; i++) {
        c = all[i];
        var ok = true;
        for (j = 0; j < obs.length && ok; j++) if (boxGap(c.b, obs[j]) < R.obst || (pet && c.v && boxGap(c.v, obs[j]) < (cfg.visPad || 0))) ok = false;
        if (ok && passes[pi].len) { var d = hyp(c.x - st.x, c.y - st.y); if (d < cfg.flightMinD || d > cfg.flightMaxD) ok = false; }
        else if (ok && passes[pi].min > 0 && hyp(c.x - st.x, c.y - st.y) < passes[pi].min) ok = false;
        if (ok) cand.push(c);
      }
      if (cand.length < m) continue;
      var rng = new KG.RNG(((seed >>> 0) ^ (lv * 0x9e37)) >>> 0 || 1), cap = cfg.homeCapK * L.hitR, jit = cfg.homeJitK * L.hitR, lb = null, lm = -1e9;
      for (var t = 0; t < cfg.homeTries; t++) {
        var chosen = [rng.pick(cand)], pure = t >= cfg.homeTries - 3;
        while (chosen.length < m) {
          var bc = null, bs = -1e9;
          for (i = 0; i < cand.length; i++) {
            c = cand[i];
            var md = 1e9;
            for (j = 0; j < chosen.length; j++) md = Math.min(md, sep(c, chosen[j], pet));
            if (!pure && md < R.gap) continue;
            var sc = pure ? md : Math.min(md, cap) + rng.next() * jit;
            if (sc > bs) { bs = sc; bc = c; }
          }
          if (!bc) break;
          chosen.push(bc);
        }
        if (chosen.length < m) continue;
        var mn = 1e9;
        for (i = 0; i < m; i++) for (j = i + 1; j < m; j++) mn = Math.min(mn, sep(chosen[i], chosen[j], pet));
        if (mn > lm) { lm = mn; lb = chosen; }
        if (mn >= R.gap - 1e-9) break;
      }
      if (lb && lm > bestMin) { bestMin = lm; best = lb; bestLv = lv; bestLen = passes[pi].len; }
      if (lb && lm >= R.gap - 1e-9) { best = lb; bestLv = lv; bestMin = lm; bestLen = passes[pi].len; break; }
    }
    var out;
    if (!best) {
      out = [];
      for (i = 0; i < m; i++) out.push({ x: (L.sky.x0 + L.sky.x1) / 2 + (i - (m - 1) / 2) * L.S, y: (L.sky.y0 + L.sky.y1) / 2 });
      out.ok = false; out.relax = 3; return out;
    }
    out = best.map(function (q) { return { x: q.x, y: q.y }; });
    out.relax = bestMin >= cfg.relax[bestLv].gap - 1e-9 ? bestLv : 3;
    out.ok = out.relax === 0; out.len = bestLen;
    return out;
  }
  /** The side of the target the rocket lands on: the side it comes from — unless the approach there would hit the screen edge
   *  (or the start is right above / below the isle) and the other side has more room. */
  function landSide(L, cfg, start, T) {
    var s = start.x >= T.x ? 1 : -1, need = cfg.landSideK * L.S + cfg.approachK * cfg.hoverMax + 60;
    function room(sd) { return sd > 0 ? (L.W - L.ins.right) - (T.x + need) : (T.x - need) - L.ins.left; }
    if ((room(s) < 0 || Math.abs(start.x - T.x) < 0.3 * L.S) && room(-s) > room(s)) s = -s;
    return s;
  }
  /**
   * roundHomes(L, {k, m, seed, targets: [target index per flight]}, cfg, cache) — the homes of EVERY flight of a round, chained: flight
   * j's isles avoid the stones of flights < j and the rocket where it will sit (on the pad for j = 0, else on stone j − 1).
   * → [{homes: [{x, y}], ti, side, start {x, y}, land {x, y} (the rocket on the stone after this flight), relax}]
   */
  function roundHomes(L, R, cfg, cache) {
    cache = cache || {};
    var budget = { n: cfg.homeBudget }, k = R.k;
    // depth-first over the flights: a flight whose homes leave no strict room for the later ones is retried with another seed
    // (≤ homeRetries per flight, ≤ homeBudget isleHomes calls per round); the chain with the fewest relaxed flights wins
    function dfs(j, obst, start) {
      if (j >= k) return { list: [], cost: 0 };
      var best = null, tries = j === k - 1 ? 1 : cfg.homeRetries;
      for (var a = 0; a < tries; a++) {
        if (a > 0 && budget.n <= 0) break;
        budget.n--;
        var seed = ((R.seed >>> 0) + j * 7919 + a * 104729) >>> 0;
        var hm = isleHomes(L, R.m, seed, cfg, { obstacles: obst, start: start, cache: cache });
        var ti = clamp(R.targets[j] | 0, 0, R.m - 1), T = hm[ti], side = landSide(L, cfg, start, T);
        var land = landAt(L, T.x, T.y, side, cfg.stoneScale, 0);
        var ob2 = obst.filter(function (q) { return q.kind === 'stone'; });
        var sf = stoneFoot(L, T.x, T.y); sf.kind = 'stone'; ob2.push(sf);
        var rb = rocketBoxAt(L, land.x, land.y, 0, 0); rb.kind = 'rocket'; ob2.push(rb);
        var rest = dfs(j + 1, ob2, land), cost = (hm.relax ? 1 + hm.relax : 0) * 10 + rest.cost;
        if (!best || cost < best.cost) best = { list: [{ homes: hm, ti: ti, side: side, start: start, land: land, relax: hm.relax }].concat(rest.list), cost: cost };
        if (best.cost === 0) break;
      }
      return best;
    }
    return dfs(0, [L.padBox], { x: L.pad.x, y: L.pad.y }).list;
  }
  var _cache = {}, _cacheN = 0, _cfgId = 0;
  function cfgKey(cfg) { if (!cfg.__id) Object.defineProperty(cfg, '__id', { value: ++_cfgId, enumerable: false }); return cfg.__id; }
  var FIT_KM = { 3: [3, 2], 4: [3, 3], 5: [4, 3], 6: [4, 3], 7: [4, 3] };   // the biggest round of each age (content tables)
  /** computeLayout(W, H, ins, cfg, age, hudKeep) — S is the age base, −6 px steps down to sMin (140), then (landscape) the home column
   *  narrows (272 → 230), until the age's biggest round (k × m, stones accumulating) fits under the strict rules for 3 test seeds;
   *  else `fits = false` with the smallest values (the homes then use the relax levels). */
  function computeLayout(W, H, ins, cfg, age, hudKeep) {
    var a = ageKey(age);
    var key = cfgKey(cfg) + '|' + W + 'x' + H + '|' + JSON.stringify(insOf(ins)) + '|' + a + '|' + JSON.stringify(keepBoxes(hudKeep)) + '|' + (KG.GardenArt ? 1 : 0);
    if (_cache[key]) return JSON.parse(_cache[key]);
    var base = cfg.sBase[a], L = null, fits = false, km = FIT_KM[a], i;
    var bl0 = baseLayout(W, H, ins, cfg, hudKeep);
    if (bl0.phone && bl0.portrait) base = Math.round(base * cfg.phonePortSK);
    var hws = [], hw, Ss = [];
    for (hw = cfg.homeW; hw >= cfg.homeWMin - 1e-9; hw -= cfg.homeWStep) hws.push(hw);
    if (hws[hws.length - 1] > cfg.homeWMin) hws.push(cfg.homeWMin);
    for (var S0 = base; S0 >= cfg.sMin - 1e-9; S0 -= cfg.sStep) Ss.push(S0);
    // the fit check uses a lighter search (fewer FPS tries, a smaller retry budget) than a real round: a layout that passes it
    // passes the real one even more easily
    var fcfg = merge(cfg, { homeTries: cfg.fitTries, homeBudget: cfg.fitBudget });
    function fitsAt(Sv, hwv) {
      var Lx = homeGeometry(baseLayout(W, H, ins, cfg, hudKeep), cfg, Sv, hwv), cache = {};
      for (var sd = 1; sd <= cfg.fitSeeds; sd++) {
        var rr = new KG.RNG(sd * 104729), tg = [];
        for (var j = 0; j < km[0]; j++) tg.push(rr.int(0, km[1] - 1));
        var rh = roundHomes(Lx, { k: km[0], m: km[1], seed: sd * 7919, targets: tg }, fcfg, cache);
        for (j = 0; j < rh.length; j++) if (rh[j].relax !== 0) return null;
      }
      return Lx;
    }
    for (var ci = 0; ci < hws.length && !fits; ci++) {
      // coarse to fine: every 3rd size first, then the sizes just above the first one that fits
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
    this.rng = new KG.RNG(this.seed);
    this._crng = new KG.RNG((KG.RNG.hash(this.seed) ^ 0x51ed27) >>> 0);   // cosmetic randomness (phases, puffs, blinks, surprise spots)
    this.windModel = new WindModel((KG.RNG.hash(this.seed) ^ 0x2a7e11) >>> 0, this.cfg);
    this.age = KG.Content.ageOf(opts.age !== undefined ? opts.age : 4);
    this.lang = opts.lang === 'vi' ? 'vi' : 'en';
    this._pendingAge = this.age; this._pendingLang = this.lang;
    this.state = 'menu'; this.phase = null;
    this.level = 0; this.levels = []; this.topic = null; this.weather = 0;
    this.round = 0; this.roundsPerLevel = this.cfg.roundsPerLevel;
    this.stars = 0; this.levelStars = 0; this.roundStars = 0; this.misses = 0; this.streak = 0;
    this.time = 0; this.stateTime = 0; this.phaseTime = 0; this.alpha = 0; this._acc = 0;
    this.cur = null; this.talk = null; this.talkAnswered = null;
    this.isles = []; this.flight = 0; this.puffs = []; this.garland = []; this.trail = []; this.flyer = null; this.finale = null;
    this.aimPts = null; this.aimAlpha = 0; this.robin = null; this.possum = null; this.snowflakes = null;
    this.hintHand = null; this.assistId = null; this.wipe = null; this.chosen = null;
    this.mika = { x: 0, y: 0, _px: 0, _py: 0, rot: 0, _prot: 0, mood: 'idle', moodT: 0, frame: 'idle', blink: false, blinkT: 3, lean: 0, leanV: 0, _plean: 0,
      _leanT: 0, _leanTo: 0, s: 0.35, scarf: 0, _pscarf: 0 };
    this.rocket = { x: 0, y: 0, _px: 0, _py: 0, rot: 0, _prot: 0, rotV: 0, state: 'parked', on: null, vx: 0, vy: 0, speed: 0, ax: 0, ay: 0,
      thrust: 0, _pthrust: 0, sq: 0, sqV: 0, sx: 1, sy: 1, _psx: 1, _psy: 1, hop: 0, hopV: 0, _phop: 0, scarf: 0, _pscarf: 0, t: 0,
      noseX: 0, noseY: 0, _pnoseX: 0, _pnoseY: 0, top: 0, s: 0.43, h: 150 };
    this.finger = { x: 0, y: 0, down: false };
    this.wind = 0; this.gust = 0; this._breezeExt = 0;
    this.hudKeep = opts.hudKeep || null; this.lastTopics = null; this.surprise = null; this._surpriseOff = 0; this._surpriseRound = 1;
    this.events = []; this.sessions = 0;
    this._idleN = 0; this._idleT = 0; this._idleGap = this.cfg.idleTime; this._lastHintT = -1e9; this.levelStartTime = 0;
    this._talkAskT = 0; this._talkAsks = 0; this._g = null; this._noProg = 0;
    this._usedKeys = []; this._prevRule = null; this._view = null; this._vp = null; this._homes = [];
    this._surpriseAt = -1; this._roundAssisted = false; this._riseDone = -1; this._modesSeen = {};
    this._fl = null; this._col = null; this._aimRot = 0; this._aimPlan = null; this._puffT = 0;
    this.setViewport(opts.width || 1280, opts.height || 720, opts.ins || null);
  }
  World.logicalSize = logicalSize;
  World.computeLayout = function (W, H, ins, cfg, age, hudKeep) { return computeLayout(W, H, ins, merge(CONFIG, cfg), age === undefined ? 4 : age, hudKeep); };
  World.isleHomes = function (L, m, seed, cfg, o) { return isleHomes(L, m, seed, merge(CONFIG, cfg), o); };
  World.roundHomes = function (L, R, cfg) { return roundHomes(L, R, merge(CONFIG, cfg)); };
  World.isleCandidates = function (L, cfg, lv) { return isleCandidates(L, merge(CONFIG, cfg), lv || 0); };
  World.isleFoot = isleFoot;
  World.stoneFoot = stoneFoot;
  World.hitPt = hitPt; World.sepR = sepR;
  World.landAt = landAt;
  World.rocketBoxAt = rocketBoxAt;
  World.lianaY = lianaY;
  World.planFlight = function (from, to, L, cfg, o) { return planFlight(from, to, L, merge(CONFIG, cfg), o); };
  World.flightHeading = function (from, to, cfg) { return flightHeading(from, to, merge(CONFIG, cfg)); };
  World.planLoop = function (from, L, cfg) { return planLoop(from, L, merge(CONFIG, cfg)); };
  World.pathAt = pathAt;
  World.noseAngle = noseAngle;
  World.noseTarget = function (tx, ty, rot, up, rem, cfg) { return noseTarget(tx, ty, rot, up, rem, merge(CONFIG, cfg)); };
  World.profS = profS;
  World.profV = profV;
  World.kickFor = kickFor;
  World.boxGap = boxGap;
  World.mikaPoints = mikaPoints;
  World.rocketPoints = rocketPoints;

  var P = World.prototype;
  Object.defineProperty(P, 'interactive', { get: function () { return this.state === 'round' && !!this.cur && this.flight < this.cur.k && this.phase === 'play'; } });
  Object.defineProperty(P, 'launch', { get: function () { return this.flight; } });   // the base's name
  P._emit = function (e) {
    var L = this.layout;
    if (e.x !== undefined) { e.x = clamp(+e.x || 0, 0, L.W); e.y = clamp(+e.y || 0, 0, L.H); }
    this.events.push(e);
  };
  P.drainEvents = function () { var e = this.events; this.events = []; return e; };
  P.setAge = function (a) { this._pendingAge = KG.Content.ageOf(a); };
  P.setLang = function (l) { this._pendingLang = l === 'vi' ? 'vi' : 'en'; };
  /** An extra constant horizontal wind (px/s²) added to the world's own breeze (tests); null / 0 = none. */
  P.setBreeze = function (w) { this._breezeExt = isFinite(+w) ? +w : 0; };
  P._setState = function (s) { this.state = s; this.stateTime = 0; };
  P._setPhase = function (p) { this.phase = p; this.phaseTime = 0; };
  P._mood = function (m, t) { this.mika.mood = m; this.mika.moodT = t || this.cfg.moodTime[m] || 1; };
  P.skipTalk = function () { if (this.state === 'talk') this._levelDone(); };
  P.isleById = function (id) { for (var i = 0; i < this.isles.length; i++) if (this.isles[i].id === id) return this.isles[i]; return null; };
  P._skyCentre = function () { var s = this.layout.sky; return { x: (s.x0 + s.x1) / 2, y: (s.y0 + s.y1) / 2 }; };
  P._target = function () {
    if (!this.cur || this.flight >= this.cur.k) return null;
    for (var i = 0; i < this.isles.length; i++) { var m = this.isles[i]; if (m.flight === this.flight && m.target && !m.visited) return m; }
    return null;
  };
  /** Mika's face point (speech events). */
  P._head = function () { var r = this.rocket, L = this.layout, u = L.headUp * r.sy; return { x: r.x + u * Math.sin(r.rot), y: r.y - r.hop - u * Math.cos(r.rot) }; };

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
  /** The isle's hit circle {x, y, r, own (its body radius 0.5·S)} where it is now; null when it is not tappable. */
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
  /** The rocket + Mika box where it is now {x, y, w, h (axis-aligned, + 8 px), cx, cy}. */
  P.rocketBox = function () { var r = this.rocket, b = rocketBoxAt(this.layout, r.x, r.y - r.hop, r.rot, 8); b.cx = b.x + b.w / 2; b.cy = b.y + b.h / 2; return b; };
  P.mikaHit = P.rocketBox;
  P._clearOfKeep = function (x, y) { var K = this.layout.keep; for (var k = 0; k < K.length; k++) if (inBox(K[k], x, y)) return false; return true; };
  P._onScreen = function (x, y, m) { var L = this.layout; m = m || 0; return x >= L.ins.left + m && x <= L.W - L.ins.right - m && y >= L.ins.top + m && y <= L.H - L.ins.bottom - m; };
  P._onIsleBody = function (x, y) { var L = this.layout; for (var i = 0; i < this.isles.length; i++) { var m = this.isles[i]; if (this._tappable(m)) { var p = this._hitPt(m); if (hyp(x - p.x, y - p.y) <= 0.5 * L.S) return true; } } return false; };
  /** A tappable point of a surprise: off every isle body, the speech bubble / HUD and the rocket, on the safe screen. */
  P._freeHit = function (x, y, r) {
    var ps = [[0, 0], [0, -0.5], [0.5, 0], [-0.5, 0], [0, 0.5], [0.4, -0.4], [-0.4, -0.4], [0.4, 0.4], [-0.4, 0.4]], nb = this.rocketBox();
    for (var i = 0; i < ps.length; i++) {
      var px = x + ps[i][0] * r, py = y + ps[i][1] * r;
      if (!this._onIsleBody(px, py) && this._clearOfKeep(px, py) && this._onScreen(px, py, 6) && !inBox(nb, px, py)) return { x: px, y: py, r: r, cx: x, cy: y };
    }
    return null;
  };
  P._robinPt = function () { var q = this.robin; return q ? { x: q.x, y: q.y - q.hop - 0.5 * this.cfg.robinH } : null; };
  P._possumPt = function () { var q = this.possum; return q ? { x: q.bx, y: q.by } : null; };
  P.robinHit = function () { var q = this.robin; if (!q || q.state !== 'perch' || q.a < 0.6) return null; var p = this._robinPt(); return this._freeHit(p.x, p.y, this.cfg.robinR); };
  P.possumHit = function () { var q = this.possum; if (!q || q.state !== 'hang' || q.a < 0.6) return null; var p = this._possumPt(); return this._freeHit(p.x, p.y, this.cfg.possumR); };
  P.snowflakesHit = function () { var q = this.snowflakes; if (!q || q.state !== 'swarm' || q.a < 0.6) return null; return this._freeHit(q.x, q.y, this.cfg.fireflyR); };
  P._robinAt = function (x, y) { var q = this.robin; if (!q || q.state === 'out' || q.a < 0.3) return false; var p = this._robinPt(); return hyp(x - p.x, y - p.y) <= this.cfg.robinR; };
  P._possumAt = function (x, y) { var q = this.possum; if (!q || q.state === 'out' || q.a < 0.3) return false; var p = this._possumPt(); return hyp(x - p.x, y - p.y) <= this.cfg.possumR; };
  P._snowflakesAt = function (x, y) { var q = this.snowflakes; if (!q || q.state === 'out' || q.a < 0.3) return false; return hyp(x - q.x, y - q.y) <= this.cfg.fireflyR; };
  /** The current flight's target id (as a list) while an isle can be picked, [] otherwise. */
  P.targets = function () { var t = this.interactive ? this._target() : null; return t ? [t.id] : []; };
  /** What to touch next: {isle: id, id} in play · null. */
  P.answer = function () { if (!this.interactive) return null; var t = this._target(); return t ? { isle: t.id, id: t.id } : null; };
  P._inSky = function (x, y) { var L = this.layout, s = L.sky; return x >= s.x0 && x <= s.x1 && y >= L.play.y0 && y <= L.canopyY + 40; };
  /** The touchdown point on an isle: beside its thing (on the side the rocket comes from), on its top, following scale + sway. */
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
    r.s = L.rocketS; r.h = L.rocketH; this.mika.s = L.mikaS;
    if (this.cur) this._applyHomes();
    if (had) this._snapAll(prev);
    else { r.x = r._px = L.pad.x; r.y = r._py = L.pad.y; }
    this._stepRocket(0); this._twinsRocket();
    return true;
  };
  P._applyHomes = function () {
    var self = this, L = this.layout, cur = this.cur, tg = [];
    (cur.launches || cur.rows).forEach(function (row) { var ti = 0; row.forEach(function (q) { if (q.target) ti = q.i; }); tg.push(ti); });
    this._homes = roundHomes(L, { k: cur.k, m: cur.m, seed: cur.seed, targets: tg }, this.cfg);
    this.isles.forEach(function (m) {
      var H = self._homes[m.flight], hm = H && H.homes[m.i];
      if (hm) { m.hx = hm.x; m.hy = hm.y; m.side = m.target ? H.side : (H.start.x >= hm.x ? 1 : -1); }
    });
  };
  /** Rotation / resize mid-round (DESIGN §5.2): every flight's homes are recomputed for the new screen (same seeds); isles and stones
   *  glide there in 0.3 s (from clamped on-screen points); trails are re-mapped (scaled, then their ends moved onto the new stops);
   *  the rocket follows its isle / the pad; a flight in progress re-plans from where it is (scaled into the new screen) to the moved
   *  target with its remaining time and current speed. */
  P._snapAll = function (prev) {
    var L = this.layout, self = this, sx = prev && prev.W ? L.W / prev.W : 1, sy = prev && prev.H ? L.H / prev.H : 1;
    this.cancelDrag();
    this.isles.forEach(function (m) {
      var ox = clamp(m.x, 0, L.W), oy = clamp(m.y, 0, L.H);
      m.gx = 0; m.gy = 0; m.gt = 1; self._placeIsle(m, 0);
      m.gx = ox - m.x; m.gy = oy - m.y; m.gt = 0;
      self._placeIsle(m, 0); self._twinIsle(m);
    });
    // trails: scale, then pin the ends on the new stops (from = the previous stop / pad, to = this flight's stop)
    for (var j = 0; j < this.trail.length; j++) {
      var tr = this.trail[j], pp = tr.pts, n = pp.length;
      pp.forEach(function (q) { q.x *= sx; q.y *= sy; });
      if (!n) continue;
      var live = this._fl && this._fl.trail === tr, f = this._stopPt(j - 1), t = live ? null : this._stopPt(j);
      var dfx = f ? f.x - pp[0].x : 0, dfy = f ? f.y - pp[0].y : 0, dtx = t ? t.x - pp[n - 1].x : 0, dty = t ? t.y - pp[n - 1].y : 0;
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
    if (this.flyer) { var fl = this.flyer; fl.x0 = clamp(fl.x0 * sx, 0, L.W); fl.y0 = clamp(fl.y0 * sy, 0, L.H); }
    this.garland.forEach(function (q) { self._placeLantern(q); });
    this.puffs.forEach(function (d) { d.x = clamp(d.x * sx, 0, L.W); d.y = clamp(d.y * sy, 0, L.H); d._px = d.x; d._py = d.y; });
    if (this.finale) this._finaleLen();
    if (this.phase === 'aim' && this.chosen) this._makeAim();
    if (this.robin) { var tq = this.robin; if (tq.state === 'perch' || tq.state === 'in') { tq.state = 'perch'; tq.t = Math.max(0, tq.t); tq.a = 1; } tq.x = tq._px = L.perch.x; tq.y = tq._py = L.perch.y; }
    if (this.possum) { var gs = this._possumSpot(); if (gs && this.possum.state !== 'out') { var gq = this.possum; gq.hx = gq.spot = gs; gq.x = gs; gq.y = lianaY(L, gs); gq.state = 'hang'; gq.t = Math.max(0, gq.t); gq.ang = 0; gq.angV = 0; gq.a = 1; this._posePossum(); } else this.possum = null; }
    if (this.snowflakes) { var fs = this._snowflakesSpot(); if (fs) { this.snowflakes.x = fs.x; this.snowflakes.y = fs.y; } else this.snowflakes = null; }
    if (this.hintHand) this._stepHint(0);
  };
  /** The rocket's resting point after flight j (on stone j), the pad for j < 0. */
  P._stopPt = function (j) {
    if (j < 0) return { x: this.layout.pad.x, y: this.layout.pad.y };
    var H = this._homes[j], m = null;
    for (var i = 0; i < this.isles.length; i++) if (this.isles[i].flight === j && this.isles[i].target) m = this.isles[i];
    if (!H || !m) return null;
    return landAt(this.layout, m.hx, m.hy, m.side, m.state === 'stone' ? this.cfg.stoneScale : m.scale, 0);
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
    this.levels = KG.Content.topicsFor(this.age, this.rng, last);
    this._surpriseOff = this.rng.int(0, Math.max(0, this.cfg.surpriseTypes.length - 1));
    this.stars = 0; this._prevRule = null;
    this.weather = 0;
    this._emit({ type: 'session', levels: this.levels.slice() });
    this.startLevel(0);
  };
  P._clearRound = function () {
    this.isles = []; this._homes = []; this._g = null; this.finger.down = false; this.flight = 0;
    this.robin = null; this.possum = null; this.snowflakes = null; this.flyer = null; this.finale = null; this.aimPts = null; this.aimAlpha = 0;
    this.garland = []; this.trail = []; this.chosen = null; this.puffs = [];
    this.hintHand = null; this.assistId = null; this._surpriseAt = -1; this._riseDone = -1;
    this._fl = null; this._col = null; this._aimPlan = null;
    var b = this.mika; b.lean = b.leanV = 0; b._leanT = 0; b._leanTo = 0;
    this._parkRocket(true);
  };
  /** The rocket parked on the pad; `hard` also resets its springs. */
  P._parkRocket = function (hard) {
    var r = this.rocket, L = this.layout;
    r.state = 'parked'; r.on = null; r.x = r._px = L.pad.x; r.y = r._py = L.pad.y;
    if (hard) { r.rot = r._prot = 0; r.rotV = 0; r.vx = r.vy = r.speed = 0; r.ax = r.ay = 0; r.sq = r.sqV = 0; r.thrust = r._pthrust = 0; r.hop = r.hopV = r._phop = 0; r.t = 0; }
    this._poseRocket();
  };
  P.startLevel = function (i) {
    if (!this.levels.length) this.levels = KG.Content.topicsFor(this.age);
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
    this._emit({ type: 'level', level: this.level, topic: this.topic, weather: this.weather, x: c.x, y: c.y });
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
      side: 1, seed: r.int(1, 1e6), state: 'hidden', rise: 0, _prise: 0, riseT: 0, _riseAt: 0, riseY: 0, yOff: 0,
      dip: 0, _pdip: 0, dipV: 0, wob: 0, _pwob: 0, wobV: 0, wig: 0, _pwig: 0, wigV: 0, rot: 0, _prot: 0,
      gold: 0, _pgold: 0, glow: 0, active: 0, _pactive: 0, alpha: 0, _palpha: 0, scale: 1, _pscale: 1, stone: 0, _pstone: 0, stoneT: -1, fold: 1, _pfold: 1,
      thingHop: 0, _pthingHop: 0, thingA: 0, _pthingA: 0, thingS: 1, _pthingS: 1, flash: 0, sinkT: 0, sway: 0,
      bobPh: r.float(0, TAU), bobHz: r.float(c.bobHz[0], c.bobHz[1]), swayPh: r.float(0, TAU), gx: 0, gy: 0, gt: 1, visited: false, count: -1, badge: null,
      _glowT: 0, _lastWrongT: -1e9, _sqNP: -1e9, _tExtra: 0 };
  };
  /** Prepare the next round (flight 0's isles hidden, rocket on the pad); `rise` starts when the wipe (if any) is over. */
  P._prepareRound = function () {
    var cfg = this.cfg;
    var rr = new KG.RNG((this.rng.next() * 4294967296) >>> 0);
    var sp = this.round === this._surpriseRound && this.round > 0 ? this._surpriseType() : null;
    var el = this.time - this.levelStartTime, sb = cfg.shortBudget, short = !!(sb && this.round > 0 && el > sb[Math.min(this.round, sb.length - 1)]);
    var cur = KG.Content.makeRound(this.topic, { age: this.age, lang: this.lang, rng: rr, roundIndex: this.round, surprise: sp, short: short, level: this.level,
      usedKeys: this._usedKeys, prevRule: this._prevRule, maxK: cfg.slots, maxDots: this.layout && this.layout.phone ? 8 : 0 });   // fix round 2 (visual P2-4): phones ≤ 8 strawberries
    this._usedKeys.push(cur.key);
    this._clearRound();
    this.cur = cur; this.surprise = cur.surprise;
    this.misses = 0; this.streak = 0; this._noProg = 0; this._roundAssisted = false; this.flight = 0;
    this._applyHomes();
    this._buildFlight(0);
    this._setState('round'); this._setPhase('wipe');
  };
  P._buildFlight = function (j) {
    var self = this, row = (this.cur.launches || this.cur.rows)[j], H = this._homes[j];
    this.isles = this.isles.filter(function (m) { return m.state !== 'gone' && m.state !== 'hidden'; });
    row.forEach(function (q) {
      var m = self._newIsle(q), hm = H.homes[q.i];
      m.hx = hm.x; m.hy = hm.y; m.side = m.target ? H.side : (H.start.x >= hm.x ? 1 : -1);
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
    var rr = new KG.RNG((this.rng.next() * 4294967296) >>> 0);
    this.talk = KG.Content.makeTalk(this.topic, { age: this.age, lang: this.lang, rng: rr, level: this.level });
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
   * pointerDown(x, y) → 'isle' (judged right / wrong) | 'squish' (an isle outside play, or the same wrong isle again < 1 s) |
   * 'robin' | 'possum' | 'snowflakes' | 'mika' (the poke fires on release) | 'soft' (sky / canopy / stones / nothing) | null.
   */
  P.pointerDown = function (x, y) {
    if (this._g || (this.state !== 'round' && this.state !== 'roundDone')) return null;
    this.finger.x = x; this.finger.y = y; this.finger.down = true;
    var g = this._g = { x0: x, y0: y, x: x, y: y, t: this.time, kind: 'tap', maxD: 0, result: null };
    this._touch();
    return (g.result = this._press(x, y, g));
  };
  P._press = function (x, y, g) {
    var mt = this._isleAt(x, y), onBody = mt && mt.d <= mt.own, play = this.interactive;
    if (!onBody) {
      if (this._robinAt(x, y)) { this._tapRobin(); g.kind = 'surprise'; return 'robin'; }
      if (this._possumAt(x, y)) { this._tapPossum(); g.kind = 'surprise'; return 'possum'; }
      if (this._snowflakesAt(x, y)) { this._tapSnowflakes(); g.kind = 'surprise'; return 'snowflakes'; }
    }
    if (play && this.assistId && this._inSky(x, y) && !inBox(this.rocketBox(), x, y)) {   // assist: the next press in the sky picks the glowing target
      var a = this.isleById(this.assistId);
      if (a && a.state === 'rest') { this._roundAssisted = true; this._emit({ type: 'assist', id: a.id, from: mt ? mt.m.id : null, x: a.x, y: a.y }); this._right(a); return 'isle'; }
    }
    if (mt && !mt.m.visited) {
      if (play && mt.m.flight === this.flight && mt.m.state === 'rest') {
        if (mt.m.target) { this._right(mt.m); return 'isle'; }
        return this._wrong(mt.m) ? 'isle' : 'squish';
      }
      if (!play) { this._squish(mt.m, { early: true }); return 'squish'; }
    }
    if (inBox(this.rocketBox(), x, y)) { g.kind = 'mika'; return 'mika'; }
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
    // fix round 2 (QA P3-4): a press that just missed a swinging possum / the robin / the snowflakes is a surprise tap, never
    // "no progress" (it must not add up toward the auto-hint / assist)
    if (play && !near) this._noProgress(false);
    return 'soft';
  };
  /** the surprise within surpriseNear (70) px of its hit circle at (x, y), else null */
  P._nearSurprise = function (x, y) {
    var c = this.cfg, d = c.surpriseNear, p;
    if (this.possum && this.possum.state !== 'out') { p = this._possumPt(); if (hyp(x - p.x, y - p.y) <= c.possumR + d) return 'possum'; }
    if (this.robin && this.robin.state !== 'out') { p = this._robinPt(); if (hyp(x - p.x, y - p.y) <= c.robinR + d) return 'robin'; }
    if (this.snowflakes && this.snowflakes.state !== 'out' && hyp(x - this.snowflakes.x, y - this.snowflakes.y) <= c.fireflyR + d) return 'snowflakes';
    return null;
  };
  P.pointerMove = function (x, y) {
    var g = this._g;
    if (!g) return;
    g.maxD = Math.max(g.maxD, hyp(x - g.x0, y - g.y0));
    this.finger.x = x; this.finger.y = y; g.x = x; g.y = y;
  };
  /** → 'pokeMika' | 'up' | null */
  P.pointerUp = function (x, y) {
    var g = this._g;
    this._g = null; this.finger.down = false;
    if (!g) return null;
    if (x === undefined) { x = g.x; y = g.y; }
    var mv = Math.max(g.maxD, hyp(x - g.x0, y - g.y0));
    if (g.kind === 'mika' && mv < this.cfg.tapMovePx && (this.state === 'round' || this.state === 'roundDone')) return this._pokeMika() || 'up';
    return 'up';
  };
  /** The finger left (touchcancel / pause / rotation): the gesture ends without a judgement. */
  P.cancelDrag = function () { this._g = null; this.finger.down = false; };

  P._right = function (m) {
    var cfg = this.cfg, cur = this.cur, t = m.thing, j = this.flight;
    this.streak = 0; this._noProg = 0; this._touch();
    m._glowT = 0; this.assistId = null; this.hintHand = null;
    var ev = { type: 'right', id: m.id, thing: t, rule: cur.rule, mode: cur.mode, flight: j, launch: j, row: j, k: cur.k, left: cur.k - j - 1, misses: this.misses, x: m.x, y: m.y };
    if (cur.mode === 'countSeq') ev.count = j + 1;
    if (cur.mode === 'countSel') ev.n = t.n;
    if (t.kind === 'animal') ev.home = t.home;
    this._emit(ev);
    this.chosen = m.id;
    m.dipV += kickFor(cfg.rightDip, cfg.dipOmega, cfg.dipZeta);
    // aim: the rocket turns towards the flight's initial heading (spring), sputters; the dashed curve previews the flight
    this._makeAim();
    this.rocket.state = 'aim'; this._aimPuffN = 0;
    this._setPhase('aim');
    this._mood('look', cfg.aimTime + 3);
    this._emit({ type: 'aim', id: m.id, angle: this._aimRot, x: this.rocket.x, y: this.rocket.y });
  };
  P._makeAim = function () {
    var m = this.isleById(this.chosen), r = this.rocket, L = this.layout, cfg = this.cfg;
    if (!m) { this.aimPts = null; return; }
    var lp = this.landPt(m);
    this._aimRot = flightHeading({ x: r.x, y: r.y }, { x: lp.x, y: lp.y, side: m.side }, cfg);
    this._aimPlan = planFlight({ x: r.x, y: r.y, rot: this._aimRot }, { x: lp.x, y: lp.y, side: m.side }, L, cfg, { lift: r.on ? cfg.liftStone : cfg.liftPad });
    this.aimPts = this._aimPlan.aim;
  };
  P._wrong = function (m) {
    var cfg = this.cfg, cur = this.cur, t = m.thing, b = this.mika, sg = m.x >= this.rocket.x ? 1 : -1;
    m.wobV += kickFor(cfg.wrongWob, cfg.wobOmega, cfg.wobZeta) * (this._crng.chance(0.5) ? 1 : -1);
    m.wigV += kickFor(cfg.wrongWig, cfg.wigOmega, cfg.wigZeta) * (this._crng.chance(0.5) ? 1 : -1);
    b._leanTo = sg * cfg.leanWrong; b._leanT = cfg.leanHold;
    if (this.time - m._lastWrongT < cfg.sameWrongWindow) {   // the same isle again within 1 s: only a squish
      m._lastWrongT = this.time;
      this._squish(m, { repeat: true });
      if (this.time - m._sqNP > cfg.repeatNoProgress) { m._sqNP = this.time; this._noProgress(false); }
      return false;
    }
    m._lastWrongT = this.time;
    this.misses++; this.streak++;
    this._mood('oops');
    var want = { kind: cur.rule.kind, value: cur.rule.value, nameKind: cur.rule.nameKind, promptKey: cur.promptKey, params: cur.params, left: cur.k - this.flight };
    if (cur.mode === 'countSeq') want.count = this.flight + 1;
    var ev = { type: 'wrong', id: m.id, thing: t, got: { nameKind: t.nameKind, nameValue: t.nameValue }, want: want, rule: cur.rule, mode: cur.mode, flight: this.flight,
      launch: this.flight, row: this.flight, streak: this.streak, misses: this.misses, x: m.x, y: m.y };
    this._emit(ev);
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
  P._pokeMika = function () {
    var a = this.prompt(), M = this._head(), r = this.rocket;
    this._touch();
    this._mood('giggle');
    var ev = { type: 'pokeMika', x: M.x, y: M.y };
    if (a) { ev.promptKey = a.promptKey; ev.params = a.params; ev.rule = a.rule; ev.left = a.left; ev.mode = a.mode; } else ev.busy = true;
    this._emit(ev);
    if (!this._fl && r.hop <= 0.01 && r.hopV === 0) r.hopV = Math.sqrt(2 * this.cfg.bounceG * this.cfg.pokeBounce);
    return 'pokeMika';
  };

  // ---------------------------------------------------------------- the flight
  P._launch = function () {
    var cfg = this.cfg, L = this.layout, r = this.rocket, m = this.isleById(this.chosen);
    if (!m) { this._setPhase('play'); r.state = 'parked'; return; }
    var lp = this.landPt(m), from = this._fromPt();
    var F = planFlight({ x: from.x, y: from.y, rot: this._aimRot }, { x: lp.x, y: lp.y, side: m.side }, L, cfg, { lift: r.on ? cfg.liftStone : cfg.liftPad });
    var tr = { pts: [{ x: from.x, y: from.y }], from: this.flight === 0 ? 'pad' : 'stone', to: m.id, flight: this.flight, len: 0, lit: 0, _plit: 0 };
    this.trail.push(tr);
    this._fl = { kind: 'flight', id: m.id, plan: F, t: 0, E0: { x: lp.x, y: lp.y }, S0: { x: from.x, y: from.y }, prevTgt: r.rot, trail: tr, lastX: from.x, lastY: from.y, started: this.time };
    r.state = 'fly'; r.on = null; r.t = 0; r.hop = r.hopV = 0;
    this._puffT = 0;
    this._setPhase('flight');
    this._emit({ type: 'launch', id: m.id, flight: this.flight, x: from.x, y: from.y });
  };
  /** Where the rocket's nozzle is now (riding its isle / the pad). */
  P._fromPt = function () { var r = this.rocket; return { x: r.x, y: r.y }; };
  /** The point the current flight must end on (it moves with the isle's bob / sway / dip / glide). */
  P._flightEnd = function (F) {
    if (F.kind === 'loop' || F.kind === 'home') return { x: this.layout.pad.x, y: this.layout.pad.y };
    var m = this.isleById(F.id);
    return m ? this.landPt(m) : { x: F.E0.x, y: F.E0.y };
  };
  /** Re-plan the flight in progress from where the rocket is (rotation / resize): same target, the remaining time, current speed. */
  P._replan = function () {
    var F = this._fl, r = this.rocket, cfg = this.cfg, L = this.layout;
    if (!F) return;
    var plan = F.plan, rem = Math.max(cfg.replanMin, plan.T - F.t), v0 = profV(plan.prof, F.t), heading = hyp(r.vx, r.vy) > 20 ? Math.atan2(r.vx, -r.vy) : r.rot;
    var E = this._flightEnd(F.kind === 'loop' ? { kind: 'home' } : F), side = F.kind === 'flight' ? (this.isleById(F.id) || {}).side || plan.side : (r.x >= E.x ? 1 : -1);
    var np = planFlight({ x: r.x, y: r.y, rot: heading }, { x: E.x, y: E.y, side: side }, L, cfg, { lift: 0, v0: v0, T: rem });
    if (F.kind === 'loop') { F.kind = 'home'; np.kind = 'home'; }
    F.plan = np; F.t = 0; F.E0 = { x: E.x, y: E.y }; F.prevTgt = r.rot; F.lastX = r.x; F.lastY = r.y;
  };
  P._stepFlight = function (h) {
    var F = this._fl, cfg = this.cfg, r = this.rocket;
    if (!F) return;
    var plan = F.plan, T = plan.T;
    F.t = Math.min(F.t + h, T); r.t += h;
    var s = profS(plan.prof, F.t), v = profV(plan.prof, F.t), q = pathAt(plan.path, s), E = this._flightEnd(F);
    var w = smooth(s / Math.max(1, plan.len)), x = q.x + (E.x - F.E0.x) * w, y = q.y + (E.y - F.E0.y) * w;
    var vx = (x - r.x) / h, vy = (y - r.y) / h;
    if (!(isFinite(x) && isFinite(y))) { this._abortFlight(); return; }
    r.ax += ((vx - r.vx) / h - r.ax) * Math.min(1, h * 12); r.ay += ((vy - r.vy) / h - r.ay) * Math.min(1, h * 12);
    r.x = x; r.y = y; r.vx = vx; r.vy = vy; r.speed = v;
    // the nose follows the path tangent through a spring (with the tangent's turn rate fed forward: it banks smoothly, no lag in the
    // loop); over the last brakeLen·brakeBlend px it turns upright (onto the isle's sway)
    var rem = plan.len - s, up = 0;
    if (F.kind === 'flight') { var mI = this.isleById(F.id); up = mI ? mI.rot : 0; }
    var inLoop = F.kind === 'loop' && s >= plan.loopS0 && s <= plan.loopS1;
    // in the loop-the-loop the nose follows the raw tangent (a full 360° turn; it equals the nose law at the circle's bottom)
    var tgt = inLoop ? r.rot + wrap(Math.atan2(q.tx, -q.ty) - r.rot) : noseTarget(q.tx, q.ty, r.rot, up, rem, cfg);
    var rate = wrap(tgt - F.prevTgt) / h; F.prevTgt = tgt;
    if (F.t <= h + 1e-9) rate = 0;
    r.rotV += (cfg.rotOmega * cfg.rotOmega * wrap(tgt - r.rot) + 2 * cfg.rotZeta * cfg.rotOmega * (rate - r.rotV)) * h; r.rot += r.rotV * h;
    // state, thrust (flame): full on the ease-in, ≈ 0.6 cruising, a flare in the brake, soft at touchdown
    r.state = F.kind === 'loop' ? 'loop' : rem < cfg.brakeLen ? 'brake' : 'fly';
    var th = F.t < cfg.easeIn ? lerp(1, 0.65, F.t / cfg.easeIn) : 0.6 + 0.08 * Math.sin(this.time * 31);
    if (rem < cfg.brakeLen * cfg.brakeBlend) th = Math.max(th, lerp(0.35, 1, clamp(rem / 30, 0, 1)) * (rem < cfg.brakeLen * 1.2 ? 1 : 0.8));
    r.thrust = clamp(th, 0, 1);
    if (F.kind === 'loop' && !F.loopEv && s >= plan.loopS0) { F.loopEv = true; this._emit({ type: 'loop', x: plan.centre.x, y: plan.centre.y, r: plan.r }); }
    if (inLoop) this.mika._loop = true;
    // exhaust puffs behind the nozzle; sparks fanning out in the brake
    this._puffT += h;
    while (this._puffT >= cfg.puffEvery) { this._puffT -= cfg.puffEvery; this._exhaust(rem < cfg.brakeLen * 1.2); }
    // the trail: a point every 16 px
    if (F.trail) { var lp = F.trail.pts[F.trail.pts.length - 1]; if (hyp(x - lp.x, y - lp.y) >= cfg.trailStep) F.trail.pts.push({ x: x, y: y }); }
    if (F.t >= T - 1e-9) {
      var err = hyp(x - E.x, y - E.y);
      if (F.kind === 'flight') this._dock(err); else this._homeLand(err);
    }
  };
  P._abortFlight = function () {
    var F = this._fl;
    if (!F) return;
    var E = this._flightEnd(F); this.rocket.x = E.x; this.rocket.y = E.y; this.rocket.rotV = 0;
    if (F.kind === 'flight') this._dock(0); else this._homeLand(0);
  };
  /** One exhaust puff (or a brake spark) behind the nozzle, against the nose direction. */
  P._exhaust = function (brake) {
    var r = this.rocket, c = this._crng, nx = Math.sin(r.rot), ny = -Math.cos(r.rot);
    var sp = brake ? c.float(110, 190) : c.float(60, 120), a = c.float(brake ? -0.9 : -0.35, brake ? 0.9 : 0.35), ca = Math.cos(a), sa = Math.sin(a);
    var dx = -(nx * ca - ny * sa), dy = -(nx * sa + ny * ca);
    this._puff(r.x - nx * 4, r.y - ny * 4, r.vx * 0.1 + dx * sp, r.vy * 0.1 + dy * sp, c.float(5, 9), brake && c.chance(0.35) ? 'spark' : 'puff', 0);
  };
  P._puff = function (x, y, vx, vy, rad, kind, g, life) {
    var cfg = this.cfg;
    if (this.puffs.length >= cfg.puffCap) this.puffs.shift();
    this.puffs.push({ x: x, y: y, _px: x, _py: y, vx: vx, vy: vy, r: rad, r0: rad, a: 0.85, life: life || cfg.puffLife, t: 0, kind: kind || 'puff', g: g || 0,
      rot: this._crng.float(0, TAU), spin: this._crng.float(-3, 3) });
  };
  P._dock = function (err) {
    var cfg = this.cfg, F = this._fl, r = this.rocket, L = this.layout, m = this.isleById(F ? F.id : this.chosen), self = this, c = this._crng;
    if (!m) { this._fl = null; this._parkRocket(true); this._afterCollect(); return; }
    var lp = this.landPt(m);
    r.x = lp.x; r.y = lp.y; r.vx = r.vy = r.speed = 0; r.thrust = 0.3;
    r.state = 'docked'; r.on = m.id; r._dockT = 0;
    r.sqV -= kickFor(cfg.dockSq, cfg.sqOmega, cfg.sqZeta);
    if (F && F.trail) { F.trail.pts.push({ x: lp.x, y: lp.y }); this._trailLen(F.trail); }
    m.dipV += kickFor(cfg.dockDip, cfg.dipOmega, cfg.stemDipZeta);   // the stem's bouncier spring (docked)
    m.state = 'docked'; m.visited = true;
    for (var q = 0; q < cfg.dockBits; q++) {
      var ang = -Math.PI * (0.15 + 0.7 * q / Math.max(1, cfg.dockBits - 1)), sp = c.float(90, 170);
      this._puff(lp.x, lp.y - 4, Math.cos(ang) * sp, Math.sin(ang) * sp * 0.8, c.float(4, 7), q % 2 ? 'leaf' : 'spark', 420, 0.6);
    }
    var fl = F ? F.plan.T : 0;
    this._emit({ type: 'dock', id: m.id, flight: m.flight, launch: m.flight, k: this.cur.k, err: err, time: r.t, dur: fl, x: lp.x, y: lp.y, tx: lp.x, ty: lp.y });
    this.isles.forEach(function (o) { if (o.flight === m.flight && o.id !== m.id && o.state !== 'gone' && o.state !== 'sink' && o.state !== 'hidden') self._sink(o); });
    this._fl = null;
    this._mood('cheer', 1.2);
    this._setPhase('collect');
    this._col = { t: 0, id: m.id, step: 'hold', tT: 0, next: false };
    void L;
  };
  P._sink = function (m) {
    m.state = 'sink'; m.sinkT = 0; m._sinkY = m.yOff;
    this._emit({ type: 'sink', id: m.id, x: m.x, y: m.y });
  };
  P._homeLand = function (err) {
    var cfg = this.cfg, r = this.rocket, L = this.layout, c = this._crng;
    r.x = L.pad.x; r.y = L.pad.y; r.vx = r.vy = r.speed = 0; r.thrust = 0.3; r.state = 'home'; r.on = null; r._dockT = 0;
    r.sqV -= kickFor(cfg.dockSq, cfg.sqOmega, cfg.sqZeta);
    for (var q = 0; q < cfg.dockBits; q++) { var ang = -Math.PI * (0.15 + 0.7 * q / Math.max(1, cfg.dockBits - 1)), sp = c.float(90, 170); this._puff(L.pad.x, L.pad.y - 4, Math.cos(ang) * sp, Math.sin(ang) * sp * 0.8, c.float(4, 7), q % 2 ? 'leaf' : 'spark', 420, 0.6); }
    this._fl = null; this.mika._loop = false;
    this._mood('cheer', 2.0);
    if (this.finale) { this.finale.phase = 'burst'; this.finale.bT = 0; }
    this._emit({ type: 'homeLand', err: err, x: L.pad.x, y: L.pad.y });
  };
  /** Rocket pose fields for render (nose point, drawn top, squash). */
  P._poseRocket = function () {
    var r = this.rocket, L = this.layout;
    r.sy = 1 + (r.sq || 0); r.sx = 1 - this.cfg.sxK * (r.sq || 0);
    var Ls = L.rocketL * r.sy, y = r.y - r.hop;
    r.noseX = r.x + Ls * Math.sin(r.rot); r.noseY = y - Ls * Math.cos(r.rot);
    var b = rocketBoxAt(L, r.x, y, r.rot, 0);
    r.top = b.y;
  };
  P._stepRocket = function (h) {
    var r = this.rocket, cfg = this.cfg, L = this.layout;
    if (this._fl) { if (h > 0) this._stepFlight(h); }
    else {
      var isle = r.on ? this.isleById(r.on) : null, base = 0;
      if (r.on && (!isle || isle.state === 'gone' || isle.state === 'hidden')) { r.on = null; isle = null; }
      if (isle) { var lp = this.landPt(isle); r.x = lp.x; r.y = lp.y; base = isle.rot; } else { r.x = L.pad.x; r.y = L.pad.y; }
      var tgt = r.state === 'aim' ? this._aimRot : base;
      if (h > 0) {
        var wA = r.state === 'aim' ? cfg.aimOmega : cfg.parkOmega, zA = r.state === 'aim' ? cfg.aimZeta : cfg.parkZeta;
        r.rotV += (wA * wA * wrap(tgt - r.rot) - 2 * zA * wA * r.rotV) * h; r.rot += r.rotV * h;
        if (r.state === 'aim') r.thrust = 0.2 + 0.12 * Math.sin(this.time * 47) * Math.sin(this.time * 13);
        else r.thrust = Math.max(0, r.thrust - h * 1.4);
        if (r.state === 'docked' || r.state === 'home') { r._dockT += h; if (r._dockT > 0.4) r.state = 'parked'; }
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
  P._twinsRocket = function () { var r = this.rocket; r._px = r.x; r._py = r.y; r._prot = r.rot; r._psx = r.sx; r._psy = r.sy; r._pthrust = r.thrust; r._phop = r.hop; r._pscarf = r.scarf; r._pnoseX = r.noseX; r._pnoseY = r.noseY; };

  // ---------------------------------------------------------------- collect: the thing flies into a lantern; the isle becomes a stone
  P._stepCollect = function (h) {
    var C = this._col, cfg = this.cfg, L = this.layout;
    if (!C) return;
    C.t += h; C.tT += h;
    var m = this.isleById(C.id), mode = this.cur.mode;
    if (m) switch (C.step) {
      case 'hold': if (C.tT >= cfg.landHold) { C.step = 'hop'; C.tT = 0; } break;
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
    var more = this.cur && this.flight + 1 < this.cur.k && !(this.flight + 1 >= cfg.roundLongMin && this.time - (this._roundT0 || 0) > cfg.roundLongCut);
    // the next flight's isles rise while the thing flies to its lantern; after the last flight the finale waits for the lantern
    // and the stone
    if (C.step === 'fly' && C.tT >= cfg.flyNext && more) this._afterCollect();
    else if (C.step === 'done' && (!m || m.stoneT < 0 || m.stoneT >= cfg.stoneTime)) this._afterCollect();
    else if (C.t > cfg.collectSafety) { if (this.flyer) this._lanternArrive(this.flyer); this._afterCollect(); }
  };
  /** The flying thing: a quadratic Bézier from the isle up to its lantern (control point above the higher end), shrinking to the
   *  lantern's icon; on arrival it becomes w.garland[slot] (`garland` event, the lantern swings). */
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
    var cfg = this.cfg, dir = sgn(f.x - f.x0);
    var q = { thing: f.thing, id: f.id, slot: f.slot, x: 0, y: 0, swing: 0, _pswing: 0, swingV: dir * kickFor(cfg.lanternKick, cfg.lanternOmega, cfg.lanternZeta),
      glow: 0.6, _pglow: 0.6, pop: 0, _ppop: 0, popV: kickFor(1.12, cfg.lanternPopOmega, cfg.lanternPopZeta), t: this._crng.float(0, 3) };
    this._placeLantern(q);
    this.garland.push(q); this.flyer = null;
    this._emit({ type: 'garland', id: f.id, slot: f.slot, thing: f.thing, x: q.x, y: q.y + 0.5 * this.layout.lanternH });
    if (this._col && this._col.id === f.id) { this._col.step = 'done'; this._col.tT = 0; }
  };
  /** A lantern's centre (the flyer's goal) for slot j. */
  P._lanternPt = function (j) { var L = this.layout, s = L.slots[Math.min(j, L.slots.length - 1)]; return { x: s.x, y: s.y + 0.5 * L.lanternH }; };
  P._placeLantern = function (q) { var s = this.layout.slots[Math.min(q.slot, this.layout.slots.length - 1)]; q.x = s.x; q.y = s.y; };
  P._flyThing = function (m) {
    var L = this.layout;
    this._col.step = 'fly'; this._col.tT = 0;
    if (m.badge) m.badge.a = 0;
    var x0 = m.x, y0 = m.y - m.thingHop - 0.5 * L.itemH;
    this.flyer = { id: m.id, thing: m.thing, slot: this.garland.length, x: x0, y: y0, _px: x0, _py: y0, x0: x0, y0: y0, s: m.thingS, s0: m.thingS, _ps: m.thingS, rot: 0, _prot: 0, t: 0, size: L.itemH };
    m.thingA = 0; m.count = -1; m._tExtra = 0;
    // the isle shrinks to a stepping stone (the rocket keeps sitting on it)
    m.state = 'stone'; m.stoneT = 0;
    this._emit({ type: 'stone', id: m.id, x: m.x, y: m.y });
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
    var cfg = this.cfg, wind = this.wind;
    for (var i = 0; i < this.garland.length; i++) {
      var q = this.garland[i], w = cfg.lanternOmega, z = cfg.lanternZeta;
      q.t += h;
      // a pendulum hanging from the vine (sin θ restoring force), nudged by the breeze
      q.swingV += (-w * w * Math.sin(q.swing) - 2 * z * w * q.swingV + cfg.lanternWind * wind * w * w) * h; q.swing += q.swingV * h;
      q.swing = clamp(q.swing, -1.2, 1.2);
      spring(q, 'pop', 'popV', 1, cfg.lanternPopOmega, cfg.lanternPopZeta, h);
      q.glow = Math.max(0, q.glow - h * 1.2);
      this._placeLantern(q);
    }
  };

  // ---------------------------------------------------------------- finale, round end, wipe
  P._beginFinale = function () {
    var L = this.layout;
    this._setPhase('finale');
    this.chosen = null; this.aimPts = null;
    this.finale = { t: 0, lit: 0, _plit: 0, stop: 0, phase: 'spark', st: -this.cfg.finaleLead, n: this.trail.length, total: 0, cum: [], sparkX: L.pad.x, sparkY: L.pad.y,
      _psparkX: L.pad.x, _psparkY: L.pad.y, liftT: 0, bT: 0 };
    this._finaleLen();
    this._mood('happy', 1.5);
    var s0 = this.garland[0] ? this._lanternPt(0) : { x: L.vine.x, y: L.vine.y0 };
    this._emit({ type: 'finale', n: this.finale.n, lanterns: this.garland.length, x: s0.x, y: s0.y });
  };
  P._finaleLen = function () {
    var Fn = this.finale, self = this;
    if (!Fn) return;
    Fn.cum = []; Fn.total = 0;
    this.trail.forEach(function (tr) { Fn.cum.push(Fn.total); Fn.total += self._trailLen(tr); });
  };
  /** The point at arc length d along the whole trail (from home). */
  P._trailPt = function (d) {
    var Fn = this.finale;
    for (var j = 0; j < this.trail.length; j++) {
      var tr = this.trail[j], c0 = Fn.cum[j];
      if (d <= c0 + tr.len || j === this.trail.length - 1) {
        var r = d - c0, p = tr.pts;
        for (var i = 1; i < p.length; i++) { var sl = hyp(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y); if (r <= sl || i === p.length - 1) { var u = sl > 0 ? clamp(r / sl, 0, 1) : 1; return { x: lerp(p[i - 1].x, p[i].x, u), y: lerp(p[i - 1].y, p[i].y, u) }; } r -= sl; }
        return p.length ? { x: p[p.length - 1].x, y: p[p.length - 1].y } : { x: this.layout.pad.x, y: this.layout.pad.y };
      }
    }
    return { x: this.layout.pad.x, y: this.layout.pad.y };
  };
  P._stepFinale = function (h) {
    var Fn = this.finale, cfg = this.cfg, L = this.layout, r = this.rocket;
    if (!Fn) return;
    Fn.t += h;
    if (Fn.phase === 'spark') {
      Fn.st += h;
      var n = this.trail.length, j = Fn.stop;
      if (j < n) {
        var u = clamp(Fn.st / cfg.finaleStep, 0, 1), tr = this.trail[j], d = Fn.cum[j] + tr.len * u;
        Fn.lit = Fn.total > 0 ? d / Fn.total : 1;
        var sp = this._trailPt(d); Fn.sparkX = sp.x; Fn.sparkY = sp.y;
        if (Fn.st >= cfg.finaleStep) {
          Fn.stop++; Fn.st = 0;
          var m = null, k;
          for (k = 0; k < this.isles.length; k++) if (this.isles[k].flight === j && this.isles[k].target) m = this.isles[k];
          if (m) m.flash = 1;
          var q = this.garland[j], lp = q ? this._lanternPt(j) : sp;
          if (q) { q.glow = 1; q.swingV += (j % 2 ? 1 : -1) * kickFor(0.25, cfg.lanternOmega, cfg.lanternZeta); }
          this._emit({ type: 'count', i: j + 1, n: n, camp: true, finale: true, stop: j, id: m ? m.id : null, x: lp.x, y: lp.y, sx: sp.x, sy: sp.y });
        }
      } else {
        Fn.lit = 1; Fn.liftT += h;
        if (Fn.liftT >= cfg.finaleLift) {
          Fn.phase = 'loop';
          var plan = planLoop({ x: r.x, y: r.y, rot: r.rot }, L, cfg);
          this._fl = { kind: 'loop', id: null, plan: plan, t: 0, E0: { x: L.pad.x, y: L.pad.y }, prevTgt: r.rot, trail: null };
          r.state = 'loop'; r.on = null; r.t = 0; r.hop = r.hopV = 0; this._puffT = 0;
          this._mood('dance', plan.T + 0.5);
          this._emit({ type: 'finaleLift', x: r.x, y: r.y, cx: plan.centre.x, cy: plan.centre.y, r: plan.r });
        }
      }
    } else if (Fn.phase === 'burst') {
      var was = Fn.bT; Fn.bT += h;
      if (was < cfg.fireworksAfter && Fn.bT >= cfg.fireworksAfter) this._emit({ type: 'fireworks', n: cfg.fireworksN, x: L.pad.x, y: L.pad.y - L.rocketH - 20 });
      if (Fn.bT >= cfg.fireworksAfter + cfg.roundDoneAfter && this.state === 'round') this._roundDone();
    }
    for (var i = 0; i < this.trail.length; i++) { var t2 = this.trail[i]; t2.lit = Fn.total > 0 ? clamp((Fn.lit * Fn.total - Fn.cum[i]) / Math.max(1e-6, t2.len), 0, 1) : 1; }
    if (Fn.t > cfg.finaleSafety && this.state === 'round') { this._fl = null; this._parkRocket(false); this._roundDone(); }
  };
  P._starsFor = function (m) { return m <= 0 ? 3 : m === 1 ? 2 : 1; };
  P._roundDone = function () {
    var st = this._starsFor(this.misses), cur = this.cur, h = this._head();
    if (this._roundAssisted) st = Math.min(st, 2);   // an assisted round ≤ 2★
    this.roundStars = st; this.stars += st; this.levelStars += st;
    this._prevRule = { kind: cur.rule.kind, value: cur.rule.value };
    this.cancelDrag(); this.hintHand = null; this.assistId = null;
    this._setState('roundDone'); this.phaseTime = 0;
    this._emit({ type: 'roundDone', round: this.round, stars: st, misses: this.misses, assisted: !!this._roundAssisted, lanterns: this.garland.length, x: h.x, y: Math.min(h.y, this.rocket.top) - 30 });
  };
  P._startWipe = function () {
    var L = this.layout;
    this._setPhase('wipe');
    var dir = L.portrait ? { x: 0, y: -1 } : { x: 1, y: 0 };
    var mood = KG.Weather && KG.Weather.NAMES ? KG.Weather.NAMES[this.weather] : ['spring', 'summer', 'autumn', 'winter'][this.weather];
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
  /** The screen is covered: the next round (isles hidden, trail / stones / garland cleared, rocket parked), or Talk time. */
  P._swap = function () {
    var cfg = this.cfg;
    this.cur = null; this.finale = null;
    this.round++;
    // Talk time after round 4, once the chapter passed 75 s with ≥ 3 rounds, or (a slow / struggling child) 72 s with ≥ 2 rounds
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
    // a miss-triggered hint (force) ignores the cooldown, so "2 misses → glow" is never skipped
    if (this._glowing() || this.hintHand || (!force && this.time - this._lastHintT < this.cfg.hintCooldown)) return null;
    return this._doHint(fromIdle);
  };
  P._doHint = function (fromIdle) {
    var cfg = this.cfg, cur = this.cur;
    if (!this.interactive) return null;
    var m = this._target();
    if (!m) return null;
    m._glowT = cfg.hintTime;
    var p = this._hitPt(m);
    this.hintHand = { id: m.id, x: p.x, y: p.y, _px: p.x, _py: p.y, t: 0, press: 0, alpha: 0, time: 0, T: cfg.hintTime };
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
  /** Manual hint (a tap on the speech bubble): the target isle glows + the ghost hand taps it. */
  P.hint = function () {
    if (!this.interactive) return null;
    if (this.hintHand) return { isle: this.hintHand.id, id: this.hintHand.id };
    return this._doHint(false);
  };
  /** Ghost hand (1.6 s cycle): glides in from below-right, taps the isle twice, drifts back fading. Fingertip = (x, y). */
  P._stepHint = function (h) {
    var H = this.hintHand, cfg = this.cfg;
    if (!H) return;
    H.time += h;
    var m = this.isleById(H.id);
    if (!m || m.state !== 'rest' || m.visited || H.time >= H.T || !this.interactive) { this.hintHand = null; return; }
    var p = this._hitPt(m), tx = p.x + 6, ty = p.y + 10;
    var u = (H.time % cfg.hintCycle) / cfg.hintCycle, ox = tx + 64, oy = ty + 104, x, y, press = 0, fade = 1;
    if (oy > this.layout.H - this.layout.ins.bottom - 10) oy = ty - 90;
    if (u < 0.25) { var v = smooth(u / 0.25); x = lerp(ox, tx, v); y = lerp(oy, ty, v); }
    else if (u < 0.65) { var k = (u - 0.25) / 0.2, tap = Math.sin(Math.PI * (k % 1)); press = tap; x = tx; y = ty + 8 * (1 - tap); }
    else { var w2 = smooth((u - 0.65) / 0.35); x = lerp(tx, ox, w2); y = lerp(ty, oy, w2); fade = 1 - 0.9 * w2; }
    H.alpha = clamp(H.time / 0.25, 0, 1) * clamp((H.T - H.time) / 0.35, 0, 1) * fade;
    H.x = x; H.y = y; H.t = u; H.press = press;
  };

  // ---------------------------------------------------------------- Mika (always in the cockpit during a round)
  P._stepMika = function (h) {
    var b = this.mika, cfg = this.cfg, r = this.rocket, L = this.layout;
    b.s = L.mikaS;
    if (b._leanT > 0) b._leanT -= h;
    else if (this._fl) {   // inertia: his body leans against the rocket's sideways acceleration
      var ar = r.ax * Math.cos(r.rot) + r.ay * Math.sin(r.rot);
      b._leanTo = clamp(-cfg.leanAccK * ar, -cfg.leanAccMax, cfg.leanAccMax);
    } else b._leanTo = 0;
    spring(b, 'lean', 'leanV', b._leanTo, cfg.leanOmega, cfg.leanZeta, h);
    b.lean = this._fl && b._leanT <= 0 ? clamp(b.lean, -cfg.leanAccMax, cfg.leanAccMax) : clamp(b.lean, -0.4, 0.4);   // in flight the spring overshoot never passes the inertial max
    if (b.moodT > 0) { b.moodT -= h; if (b.moodT <= 0) { b.moodT = 0; b.mood = this.state === 'sessionDone' ? 'dance' : 'idle'; } }
    b.blinkT -= h;
    if (b.blink && b.blinkT <= 0) { b.blink = false; b.blinkT = this._crng.float(cfg.blink[0], cfg.blink[1]); }
    else if (!b.blink && b.blinkT <= 0) { b.blink = true; b.blinkT = cfg.blinkTime; }
    b.scarf = r.scarf;
    this._poseMika();
  };
  /** frame = the svg frame (mika_ride_<frame>.svg): look in flight, cheer for dance, mood / blink otherwise. Seat point (x, y). */
  P._poseMika = function () {
    var b = this.mika, r = this.rocket, L = this.layout;
    var fly = r.state === 'fly' || r.state === 'brake' || r.state === 'loop' || r.state === 'aim';
    if (b.mood === 'dance') b.frame = 'cheer';
    else if (fly && (b.mood === 'look' || b.mood === 'idle')) b.frame = 'look';
    else b.frame = b.mood === 'idle' ? (b.blink ? 'blink' : 'idle') : b.mood;
    var c = Math.cos(r.rot), s = Math.sin(r.rot), lx = L.seatDx * r.sx, ly = -L.seatUp * r.sy;
    b.x = r.x + lx * c - ly * s; b.y = r.y - r.hop + lx * s + ly * c; b.rot = r.rot + b.lean;
  };

  // ---------------------------------------------------------------- isles
  P._placeIsle = function (m, h) {
    var cfg = this.cfg;
    if (m.gt < 1) m.gt = Math.min(1, m.gt + h / cfg.glideTime);
    var gk = 1 - smooth(m.gt), t = this.time;
    var hover = m.state === 'rest' || m.state === 'docked' || m.state === 'stone' || m.state === 'rise' || m.state === 'sink';
    var amp = m.state === 'stone' ? lerp(cfg.bobAmp, cfg.stoneBobAmp, smooth(m.stoneT / cfg.stoneTime)) : cfg.bobAmp;
    var bob = hover ? amp * Math.sin(TAU * m.bobHz * t + m.bobPh) : 0;
    m.x = m.hx + m.gx * gk; m.y = m.hy + m.gy * gk + m.yOff + bob + m.dip;
    m.rot = (hover ? cfg.swayAmp * Math.sin(TAU * m.bobHz * 0.7 * t + m.swayPh) : 0) + cfg.wobRot * m.wob;
  };
  P._twinIsle = function (m) {
    m._px = m.x; m._py = m.y; m._prise = m.rise; m._pdip = m.dip; m._pwob = m.wob; m._pgold = m.gold; m._palpha = m.alpha; m._prot = m.rot; m._pscale = m.scale; m._pstone = m.stone; m._pfold = m.fold;
    m._pthingHop = m.thingHop; m._pthingS = m.thingS; m._pthingA = m.thingA; m._pwig = m.wig; m._pactive = m.active;
  };
  P._stepIsles = function (h) {
    var cfg = this.cfg, L = this.layout, t = this.time, self = this, i;
    for (i = 0; i < this.isles.length; i++) {
      var m = this.isles[i];
      if (m.state === 'gone') continue;
      if (m.state === 'hidden') {
        m.alpha = 0; m.rise = 0; m.thingA = 0;
        m.riseY = Math.max(0, L.canopyY + L.itemH + cfg.riseBelow - m.hy); m.yOff = m.riseY;
        if (this.phase === 'rise' && this.state === 'round' && m.flight === this.flight && this.phaseTime >= m._riseAt - 1e-9) {
          m.state = 'rise'; m.riseT = 0;
          this._emit({ type: 'rise', id: m.id, flight: m.flight, i: m.i, x: m.hx, y: m.hy, cx: m.hx, cy: L.canopyY });
        } else { this._placeIsle(m, h); continue; }
      }
      if (m.state === 'rise') {
        m.riseT += h;
        var u = m.riseT / cfg.riseTime;
        m.riseY = Math.max(0, L.canopyY + L.itemH + cfg.riseBelow - m.hy);
        m.rise = clamp(u, 0, 1); m.yOff = m.riseY * (1 - backOut(u, cfg.riseBack)); m.alpha = Math.min(1, u * 5); m.thingA = m.alpha;
        if (u >= 1) { m.state = 'rest'; m.rise = 1; m.yOff = 0; }
      } else if (m.state === 'sink') {
        m.sinkT = Math.min(cfg.sinkTime, m.sinkT + h);
        var su = m.sinkT / cfg.sinkTime;
        m.yOff = (m._sinkY || 0) + cfg.sinkDrop * su * su; m.alpha = 1 - smooth(su); m.thingA = m.alpha; m.glow = 0; m.active = 0;
        if (su >= 1) { m.state = 'gone'; m.alpha = 0; m.thingA = 0; }
      } else if (m.state === 'stone') {
        if (m.stoneT < cfg.stoneTime) m.stoneT = Math.min(cfg.stoneTime, m.stoneT + h);
        m.stone = smooth(m.stoneT / cfg.stoneTime); m.scale = lerp(1, cfg.stoneScale, m.stone);
      }
      if (m.state === 'rest' || m.state === 'docked') m.thingA = Math.min(1, m.thingA + h * 6);
      m.thingHop = m._tExtra || 0;
      // the flower's petals (garden §00): a bud (1) while hidden, opening as it grows up, open (0) at rest / docked, folding up as it
      // ducks back (sink), half-closed (stoneFold 0.55) as it shrinks to a stepping stone
      m.fold = m.state === 'hidden' || m.state === 'gone' ? 1 : m.state === 'rise' ? 1 - smooth(m.rise) : m.state === 'sink' ? smooth(m.sinkT / cfg.sinkTime)
        : m.state === 'stone' ? cfg.stoneFold * m.stone : 0;
      // a flower on a stem: the dip springs a little bouncier while the rocket sits on it (docked / its stone)
      spring(m, 'dip', 'dipV', 0, cfg.dipOmega, m.state === 'docked' || m.state === 'stone' ? cfg.stemDipZeta : cfg.dipZeta, h);
      spring(m, 'wob', 'wobV', 0, cfg.wobOmega, cfg.wobZeta, h);
      spring(m, 'wig', 'wigV', 0, cfg.wigOmega, cfg.wigZeta, h);
      m.dip = clamp(m.dip, -30, 30); m.wob = clamp(m.wob, -1, 1); m.wig = clamp(m.wig, -0.6, 0.6);
      if (m.visited) m.gold = Math.min(1, m.gold + h / cfg.goldTime);
      if (m.flash > 0) m.flash = Math.max(0, m.flash - h * cfg.flashDecay);
      if (m._glowT > 0) m._glowT = Math.max(0, m._glowT - h);
      var gT = this.assistId === m.id ? 1 : m._glowT > 0 ? 0.55 + 0.45 * Math.sin(TAU * 1.6 * t) : 0;
      m.glow += (gT - m.glow) * Math.min(1, h * (gT > m.glow ? 10 : 4));
      var aT = this.chosen === m.id && (this.phase === 'aim' || this.phase === 'flight') ? 1 : 0;
      m.active += (aT - m.active) * Math.min(1, h * cfg.activeRate);
      m.sway = TAU * m.bobHz * 1.3 * t + m.swayPh;
      if (m.badge && (!this._col || this._col.id !== m.id || this._col.step !== 'badge')) m.badge.a = Math.max(0, m.badge.a - h * 4);
      this._placeIsle(m, h);
      if (!(isFinite(m.x) && isFinite(m.y))) { m.dip = m.dipV = m.wob = m.wobV = 0; m.gx = m.gy = 0; m.yOff = 0; this._placeIsle(m, 0); }
    }
    // the rise phase ends when every isle of this flight rests (+ a short pause) → the question (first flight) or `next`
    if (this.state === 'round' && this.phase === 'rise') {
      var all = true;
      this.isles.forEach(function (q) { if (q.flight === self.flight && q.state !== 'rest' && q.state !== 'gone') all = false; });
      if (!all && this.phaseTime > cfg.riseSafety) {   // safety: never stuck rising
        this.isles.forEach(function (q) { if (q.flight === self.flight && (q.state === 'hidden' || q.state === 'rise')) { q.state = 'rest'; q.rise = 1; q.yOff = 0; q.alpha = 1; q.thingA = 1; } });
        all = true;
      }
      if (all) {
        if (this._riseDone < 0) this._riseDone = this.time;
        if (this.time - this._riseDone >= (this._riseFirst ? cfg.askAfterRise : cfg.nextAfterRise) - 1e-9) { this._setPhase('play'); if (this._riseFirst) this._ask(); else this._next(); }
      }
    }
  };

  // ---------------------------------------------------------------- puffs (exhaust, leaves, sparks)
  P._stepPuffs = function (h) {
    for (var i = this.puffs.length - 1; i >= 0; i--) {
      var d = this.puffs[i]; d.t += h;
      var dr = Math.pow(0.12, h);
      d.vx *= dr; d.vy = d.vy * dr + d.g * h; d.x += d.vx * h; d.y += d.vy * h; d.rot += d.spin * h;
      var u = d.t / d.life;
      d.r = d.r0 * (d.kind === 'puff' ? 1 + 1.2 * u : d.kind === 'spark' ? 1 - 0.5 * u : 1);
      d.a = 0.85 * (1 - u) * Math.min(1, u * 12 + 0.3);
      if (u >= 1) this.puffs.splice(i, 1);
    }
  };

  // ---------------------------------------------------------------- surprises (DESIGN §5.2)
  /** Every isle footprint of this round (all flights' homes, stones, the isles where they are now) + the rocket — surprises keep clear. */
  P._allFeet = function () {
    var L = this.layout, out = [];
    this._homes.forEach(function (H) { H.homes.forEach(function (p) { var hp = hitPt(L, p.x, p.y); out.push({ x: hp.x, y: hp.y, r: L.hitR, foot: isleFoot(L, p.x, p.y) }); }); });
    this.isles.forEach(function (m) { if (m.state !== 'gone' && m.state !== 'hidden') { var hp = hitPt(L, m.x, m.y); out.push({ x: hp.x, y: hp.y, r: L.hitR, foot: m.state === 'stone' ? stoneFoot(L, m.x, m.y) : isleFoot(L, m.x, m.y) }); } });
    return out;
  };
  P._possumSpot = function () {
    var L = this.layout, cfg = this.cfg, A = this._allFeet(), li = L.liana, best = null, bs = -1e9, c = this._crng, rb = this.rocketBox();
    for (var x = Math.max(li.x0, L.ins.left) + 60; x <= Math.min(li.x1, L.W - L.ins.right) - 60; x += 16) {
      var ly = lianaY(L, x), box = { x: x - cfg.possumW / 2, y: ly - 6, w: cfg.possumW, h: cfg.possumArm + cfg.possumH * 0.6 }, ok = this._onScreen(x, ly + 20, 20), md = 1e9;
      for (var k = 0; k < L.keep.length && ok; k++) if (boxGap(box, L.keep[k]) < 6) ok = false;
      if (!ok || boxGap(box, L.vineBox) < 10 || boxGap(box, rb) < 10) continue;
      for (var i = 0; i < A.length && ok; i++) { var gp = boxGap(box, A[i].foot); if (gp < cfg.possumGap) ok = false; md = Math.min(md, gp); }
      if (!ok) continue;
      // fix round 2 (visual P3-7): in landscape prefer the sky half of the liana — over the treehouse crown the possum reads as tree
      var sc = Math.min(md, 240) + c.float(0, 40) + (!L.portrait && L.home && box.x >= L.home.x1 + 10 ? 160 : 0);
      if (sc > bs) { bs = sc; best = x; }
    }
    return best;
  };
  P._snowflakesSpot = function () {
    var L = this.layout, cfg = this.cfg, A = this._allFeet(), sky = L.sky, best = null, bs = -1e9, c = this._crng, rb = this.rocketBox(), R = cfg.fireflySpread;
    for (var y = sky.y0 + R + 30; y <= sky.y1 - R - 60; y += 16) for (var x = sky.x0 + R + 60; x <= sky.x1 - R - 60; x += 16) {   // ≥ 60 px from the sky edges and the shop roofline (visual QA P2-7)
      var box = { x: x - R, y: y - R, w: 2 * R, h: 2 * R }, ok = this._onScreen(x, y, R), md = 1e9;
      for (var k = 0; k < L.keep.length && ok; k++) if (boxGap(box, L.keep[k]) < 10) ok = false;
      if (!ok || boxGap(box, L.vineBox) < 10 || boxGap(box, rb) < 20 || boxGap(box, L.perchBox) < 10) continue;
      for (var i = 0; i < A.length && ok; i++) { var d = hyp(x - A[i].x, y - A[i].y); if (d < A[i].r + cfg.fireflyGap + 0.5 * R || boxGap(box, A[i].foot) < 10) ok = false; md = Math.min(md, d - A[i].r); }
      if (!ok) continue;
      var sc = Math.min(md, 300) + c.float(0, 40);
      if (sc > bs) { bs = sc; best = { x: x, y: y }; }
    }
    return best;
  };
  P._spawnSurprise = function () {
    var cfg = this.cfg, L = this.layout, type = this.surprise, c = this._crng;
    if (type === 'possum' && !this.possum) {
      var gx = this._possumSpot();
      if (gx === null) type = 'robin';
      else {
        var dirIn = gx < L.W / 2 ? 1 : -1, x0 = dirIn > 0 ? -60 : L.W + 60;
        var gy = lianaY(L, gx);
        this.possum = { x: x0, y: lianaY(L, x0), hx: x0, spot: gx, dir: dirIn, state: 'in', t: 0, n: 0, a: 0, ang: -dirIn * 0.6, angV: 0, rot: 0, _prot: 0, flip: 0, _pflip: 0, flipT: -1,
          bx: x0, by: gy + cfg.possumArm, _px: x0, _py: gy, _pbx: x0, _pby: gy + cfg.possumArm, face: dirIn, frame: 'possum_swing' };
        this._possumPlanSwings(gx);
        this._posePossum();
        this._emit({ type: 'possum', x: gx, y: gy + cfg.possumArm });
      }
    }
    if (type === 'snowflakes' && !this.snowflakes) {
      var fs = this._snowflakesSpot();
      if (!fs) type = 'robin';
      else {
        var n = c.int(cfg.fireflyN[0], cfg.fireflyN[1]), flies = [];
        for (var i = 0; i < n; i++) {
          var a0 = c.float(0, TAU), rr = c.float(0.3, 1) * cfg.fireflySpread, sx = fs.x + Math.cos(a0) * rr * 1.6, sy = fs.y + 140 + Math.sin(a0) * rr;
          flies.push({ x: sx, y: sy, _px: sx, _py: sy, vx: 0, vy: 0, r: c.float(5, 8), a: 0, ph: c.float(0, TAU), wx: c.float(0.25, 0.55), wy: c.float(0.3, 0.6),
            ax: c.float(0.35, 1) * cfg.fireflySpread, ay: c.float(0.3, 0.8) * cfg.fireflySpread, blinkW: c.float(1.5, 3), heart: i / n,
            rot: c.float(0, TAU), spin: c.float(0.4, 1.1) * (c.chance(0.5) ? 1 : -1) });
        }
        this.snowflakes = { x: fs.x, y: fs.y, state: 'in', t: 0, a: 0, flies: flies, heartT: -1, swirl: 0 };
        this._emit({ type: 'snowflakes', n: n, x: fs.x, y: fs.y });
      }
    }
    if (type === 'robin' && !this.robin) {
      var tx = L.perch.x, ty = L.perch.y, fx = L.W + 60, fy = L.play.y0 - 40;
      this.robin = { x: fx, y: fy, _px: fx, _py: fy, x0: fx, y0: fy, state: 'in', t: 0, a: 0, face: -1, flap: 0, call: 0, hop: 0, _phop: 0, hopT: -1, frame: 'robin' };
      this._emit({ type: 'robin', x: tx, y: ty });
    }
    this.surprise = type;
  };
  /** Hand-over-hand: N swings of equal step (= 2·arm·sin θ0) from the edge to the spot; the body is a pendulum under the hand. */
  P._possumPlanSwings = function (to) {
    var g = this.possum, cfg = this.cfg, d = Math.abs(to - g.hx), N = Math.max(1, Math.ceil(d / cfg.possumStepMax));
    g.N = N; g.step = d / N; g.th0 = Math.asin(clamp(g.step / (2 * cfg.possumArm), 0.05, 0.95)); g.n = 0; g.t = 0; g.target = to;
  };
  P._posePossum = function () {
    var g = this.possum, arm = this.cfg.possumArm;
    g.y = lianaY(this.layout, g.x);
    g.bx = g.x + arm * Math.sin(g.ang); g.by = g.y + arm * Math.cos(g.ang); g.rot = -g.ang;
  };
  P._tapRobin = function () { var q = this.robin; q.hopT = 0; q.call = 0.001; this._emit({ type: 'robinTap', x: q.x, y: q.y - 0.5 * this.cfg.robinH }); };
  P._tapPossum = function () { var q = this.possum; if (q.flipT < 0) q.flipT = 0; this._emit({ type: 'possumTap', x: q.bx, y: q.by }); };
  P._tapSnowflakes = function () { var q = this.snowflakes; if (q.state === 'swarm') { q.state = 'heart'; q.heartT = 0; } this._emit({ type: 'snowflakesTap', x: q.x, y: q.y }); };
  P._stepSurprises = function (h) {
    var cfg = this.cfg, L = this.layout;
    if (this._surpriseAt >= 0 && this.time >= this._surpriseAt && this.state === 'round' && this.phase !== 'wipe' && this.phase !== 'rise') { this._surpriseAt = -1; this._spawnSurprise(); }
    var b = this.robin;
    if (b) {
      b.t += h;
      var tx = L.perch.x, ty = L.perch.y;
      if (b.state === 'in') {
        var ub = smooth(b.t / cfg.robinIn);
        b.x = lerp(b.x0, tx, ub); b.y = lerp(b.y0, ty, ub) - 90 * Math.sin(Math.PI * ub); b.a = Math.min(1, b.t * 3); b.flap = 0.5 + 0.5 * Math.sin(b.t * 30); b.face = tx >= b.x0 ? 1 : -1;
        if (b.t >= cfg.robinIn) { b.state = 'perch'; b.t = 0; b.x = tx; b.y = ty; b.flap = 0; b.face = -1; }
      } else if (b.state === 'perch') {
        b.x = tx; b.y = ty; b.flap = 0; b.a = 1;
        if (b.hopT >= 0) { b.hopT += h; var uh = clamp(b.hopT / cfg.robinHop, 0, 1); b.hop = cfg.robinHopH * 4 * uh * (1 - uh); if (uh >= 1) { b.hopT = -1; b.hop = 0; } }
        if (b.call > 0) { b.call = Math.min(1, b.call + h / cfg.robinCall); if (b.call >= 1) b.call = 0; }
        if (b.t >= cfg.robinStay) { b.state = 'out'; b.t = 0; b.x0 = tx; b.y0 = ty; b.hop = 0; }
      } else {
        var uo = smooth(b.t / cfg.robinOut), ex = L.ins.left - 60;
        b.x = lerp(b.x0, ex, uo); b.y = lerp(b.y0, L.play.y0 - 60, uo) - 60 * Math.sin(Math.PI * uo); b.a = 1 - uo; b.flap = 0.5 + 0.5 * Math.sin(b.t * 30); b.face = -1;
        if (b.t >= cfg.robinOut) this.robin = null;
      }
      if (this.robin) b.frame = b.call > 0 ? 'robin_call' : 'robin';
    }
    var g = this.possum;
    if (g) {
      g.t += h;
      if (g.state === 'in' || g.state === 'out') {
        var dir = g.state === 'in' ? g.dir : -g.dir;
        if (g.windT !== undefined && g.windT >= 0) {   // out: first wind up to the swing's start angle (a half pump)
          g.windT += h; var uw = smooth(g.windT / 0.4); g.ang = lerp(g.ang0, -dir * g.th0, uw);
          if (g.windT >= 0.4) { g.windT = -1; g.t = 0; }
        } else {
          var us = clamp(g.t / cfg.possumSwing, 0, 1);
          g.ang = -dir * g.th0 * Math.cos(Math.PI * us);   // a pendulum swing under the holding hand: −θ0 → +θ0
          if (us >= 1) {
            g.n++; g.t = 0; g.hx += dir * g.step; g.x = g.hx;
            if (g.n >= g.N) {
              if (g.state === 'in') { g.state = 'hang'; g.angV = 0; g.x = g.hx = g.spot; }
              else { this.possum = null; }
            }
          }
        }
        if (this.possum) {
          g.a = g.state === 'in' ? Math.min(1, g.a + h * 2.5) : g.state === 'out' ? clamp(1 - (g.n + clamp(g.t / cfg.possumSwing, 0, 1)) / Math.max(1, g.N) * 1.2 + 0.2, 0, 1) : g.a;
          g.face = dir; g.frame = 'possum_swing';
        }
      } else if (g.state === 'hang') {
        var wg = Math.PI / cfg.possumSwing;
        g.angV += (-wg * wg * Math.sin(g.ang) - 2 * 0.15 * wg * g.angV) * h; g.ang += g.angV * h;
        g.a = 1; g.frame = g.flipT >= 0 ? 'possum_swing' : 'possum';
        if (g.t >= cfg.possumStay && g.flipT < 0) {
          g.state = 'out'; var ex2 = g.dir > 0 ? -60 : L.W + 60;
          this._possumPlanSwings(ex2); g.windT = 0; g.ang0 = g.ang;
        }
      }
      if (this.possum) {
        if (g.flipT >= 0) { g.flipT += h; var uf = clamp(g.flipT / cfg.possumFlip, 0, 1); g.flip = TAU * smooth(uf); if (uf >= 1) { g.flipT = -1; g.flip = 0; g._pflip = 0; } }
        this._posePossum();
      }
    }
    var F = this.snowflakes;
    if (F) {
      F.t += h;
      if (F.state === 'in') { F.a = Math.min(1, F.t / cfg.fireflyIn); if (F.t >= cfg.fireflyIn) F.state = 'swarm'; }
      else if (F.state === 'heart') { F.heartT += h; if (F.heartT >= cfg.fireflyHeart) { F.state = 'swarm'; F.heartT = -1; } }
      else if (F.state === 'out') { F.a = Math.max(0, 1 - F.t / cfg.fireflyOut); }
      if (F.state !== 'out' && F.state !== 'heart' && F.t >= cfg.fireflyStay) { F.state = 'out'; F.t = 0; }
      // winter snowflake swirl: a slow, swirling drift (the whole swarm turns ≈ 0.3 rad/s; each flake drifts on a slower Lissajous
      // loop (0.7 × the old firefly speed) and spins); the rotation is scaled so the swarm never reaches further out than before
      var tt = this.time, hk = 2.9;
      if (F.state !== 'heart') F.swirl += 0.3 * h;
      var cw = Math.cos(F.swirl), sw = Math.sin(F.swirl);
      for (var i = 0; i < F.flies.length; i++) {
        var q = F.flies[i], tgx, tgy;
        q.rot = (q.rot || 0) + (q.spin || 0) * (F.state === 'heart' ? 0.3 : 1) * h;
        if (F.state === 'heart') { var th = TAU * q.heart, sn = Math.sin(th); tgx = F.x + hk * 16 * sn * sn * sn; tgy = F.y - hk * (13 * Math.cos(th) - 5 * Math.cos(2 * th) - 2 * Math.cos(3 * th) - Math.cos(4 * th)) - 10; }
        else {
          var ox = q.ax * Math.sin(TAU * 0.7 * q.wx * tt + q.ph), oy = q.ay * Math.sin(TAU * 0.7 * q.wy * tt + 1.7 * q.ph), hy = Math.hypot(q.ax, q.ay);
          var rx = (ox * cw - oy * sw) * Math.max(q.ax, q.ay) / hy, ry = (ox * sw + oy * cw) * q.ay / hy;   // reach ≤ ax across, ≤ ay up / down (as before)
          tgx = F.x + rx; tgy = F.y + ry - (F.state === 'out' ? 160 * (F.t / cfg.fireflyOut) : 0);
        }
        var wf = F.state === 'heart' ? 8 : 3.2;
        q.vx += (wf * wf * (tgx - q.x) - 2 * 0.8 * wf * q.vx) * h; q.vy += (wf * wf * (tgy - q.y) - 2 * 0.8 * wf * q.vy) * h;
        q.x += q.vx * h; q.y += q.vy * h;
        var bl = 0.5 + 0.5 * Math.sin(q.blinkW * tt + q.ph);
        q.a = F.a * (F.state === 'heart' ? 1 : 0.6 + 0.4 * bl * bl);   // snowflakes shimmer softly (no firefly blink-out)
      }
      if (F.state === 'out' && F.t >= cfg.fireflyOut) this.snowflakes = null;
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
    for (i = 0; i < this.garland.length; i++) { o = this.garland[i]; o._pswing = o.swing; o._ppop = o.pop; o._pglow = o.glow; }
    for (i = 0; i < this.trail.length; i++) this.trail[i]._plit = this.trail[i].lit;
    this._twinsRocket();
    var b = this.mika;
    b._px = b.x; b._py = b.y; b._prot = b.rot; b._plean = b.lean; b._pscarf = b.scarf;
    if (this.flyer) { o = this.flyer; o._px = o.x; o._py = o.y; o._ps = o.s; o._prot = o.rot; }
    if (this.robin) { o = this.robin; o._px = o.x; o._py = o.y; o._phop = o.hop; }
    if (this.possum) { o = this.possum; o._px = o.x; o._py = o.y; o._pbx = o.bx; o._pby = o.by; o._prot = o.rot; o._pflip = o.flip; }
    if (this.snowflakes) for (i = 0; i < this.snowflakes.flies.length; i++) { o = this.snowflakes.flies[i]; o._px = o.x; o._py = o.y; }
    if (this.hintHand) { this.hintHand._px = this.hintHand.x; this.hintHand._py = this.hintHand.y; }
    if (this.wipe) this.wipe._pt = this.wipe.t;
    if (this.finale) { this.finale._plit = this.finale.lit; this.finale._psparkX = this.finale.sparkX; this.finale._psparkY = this.finale.sparkY; }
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
        } else if (this._talkAsks >= cfg.talkMaxAsks && this._talkAskT >= cfg.talkGiveUp - 1e-9) this.talkAnswer(this.talk.answer, true);   // Mika answers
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
    this._stepRocket(h);
    this._stepFlyer(h);
    this._stepGarland(h);
    this._stepSurprises(h);
    this._stepHint(h);
    this._stepPuffs(h);
    this._stepMika(h);
    if (this.aimPts) {
      var on = this.phase === 'aim';
      this.aimAlpha = clamp(this.aimAlpha + (on ? h : -h) / cfg.aimFade, 0, 1);
      if (!on && this.aimAlpha <= 0) { this.aimPts = null; }
    }
  };
  P._stepRound = function (h) {
    var cfg = this.cfg;
    switch (this.phase) {
      case 'play':
        // a finger resting still (> 2 s, no slide) is not a child at play: the idle nudges still come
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
        // the engine sputters: 2–3 tiny puffs during the aim
        var n = Math.floor(this.phaseTime / cfg.aimTime * (cfg.aimPuffs + 0.5));
        while ((this._aimPuffN || 0) < Math.min(n, cfg.aimPuffs)) { this._aimPuffN = (this._aimPuffN || 0) + 1; var r = this.rocket, c = this._crng; this._puff(r.x, r.y - 2, c.float(-40, 40), c.float(20, 50), c.float(3, 5), 'puff', 0, 0.5); }
        if (this.phaseTime >= cfg.aimTime - 1e-9) this._launch();
        break;
      }
      case 'flight': if (this._fl && this.rocket.t > cfg.flightMax + cfg.loopT[1] + cfg.flightSafety) this._abortFlight(); break;   // safety: never stuck flying
      case 'collect': this._stepCollect(h); break;
      case 'finale': this._stepFinale(h); break;
    }
  };

  KG.World = World;
  KG.WindModel = WindModel;
})(window.KG = window.KG || {});
