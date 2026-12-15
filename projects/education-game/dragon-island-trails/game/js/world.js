/* Bon's Treasure Trails — DT.CONFIG + DT.World (headless, deterministic choose-by-tracing simulation; DESIGN §2, §5.3)
 *
 * ============================== CONVENTIONS ==============================
 *  Units: logical px (short side 720), seconds, radians, y DOWN, rot > 0 clockwise. Screen space = world space (no camera).
 *  update(dt) runs fixed sub-steps of cfg.step (1/120 s). At the START of every sub-step every moving field is copied into
 *  its `_p` twin; render v = _v + (v − _v)·w.alpha.
 *  BED PICTURE px: the 600 × 400 authoring box of layout.bed {x, y, w = 600 s, h = 400 s, s}:
 *    X = bed.x + px·s, Y = bed.y + py·s   (w.paths, w.water, w.sprouts, w.goals, w.ponds, w.counts, w.drop are picture px;
 *    w.flyer, w.planted, w.bon (+ w.bon.fly, w.bon.breath), w.butterfly, w.mole, w.hintHand are screen px).
 *  Bon rides the finger (DESIGN §0.2): w.bon.fly state 'perch'|'takeoff'|'ride'|'hover'|'home'|'loop' — see _stepFly.
 *  Docs: docs/MECHANICS.md (events table, render contract, CONFIG, layout, motion).
 * ========================================================================
 */
(function (DT) {
  'use strict';

  var CONFIG = {
    // ---- timing / state machine (s)
    step: 1 / 120, maxFrame: 1.0,
    roundsPerLevel: 4, chapterTimeLimit: 75, chapterMinRounds: 3,
    chapterHardLimit: 80,      // playtest R4: a chapter also ends after round 2 once it is this long (s)
    introTime: 2.5, roundClearTime: 0.4, levelDoneTime: 1.8,
    talkAfterAnswer: 1.6, talkAskTime: 12, talkGlowAfterAsks: 2, talkMaxAsks: 3, talkGiveUp: 12,

    // ---- layout (DESIGN §2; logical px)
    shortSide: 720, minLong: 960, maxLong: 1600, tallRatio: 1.6,
    groundLand: 18, groundPort: 30,
    bubbleX: 24, bubbleYLand: 18, bubbleMaxW: 560, bubbleRight: 200, bubbleHLand: 122, bubbleYPort: 110, bubbleHPort: 124,
    hudW: 160, hudH: 96,
    frame: 18,                 // the bed's wooden edging is drawn ≤ frame px OUTSIDE the inner bed box
    bedGapTop: 16, bedGround: 20, sideM: 24, sideMPort: 24, sMax: 1.6,
    bonHLand: 250, bonHPort: 210, bonHPortMin: 170, bonHPortTall: 240, bonWFrac: 0.72, bonXLand: 130, bonGap: 8, bonFeet: 6,
    bonBedGap: 10, bonArtTop: 0.97, sideMBon: 14,
    moleW: 120, moleH: 70, moleGap: 14, moleR: 70, moleMaxLoss: 0.2,
    flyBandLand: 120, flyBandPort: 150,
    borderFlower: 64, borderFlowerMin: 46, borderPad: 6, borderGap: 6, borderSlots: 8,
    bubbleTail: 14, bubbleClear: 16,   // visual P2-6: the lantern rope stays ≥ (tail + clear) CSS px below the bubble (landscape)
    cssPx: 1,                          // logical px per CSS px (main.js may set 1 / view.s BEFORE setViewport; 1 = safe default)

    // ---- touch (screen px / s)
    tapTime: 1.0, bonPad: 10, bedPad: 30,
    nameTapMove: 24, nameTapTime: 0.45,    // a press shorter / smaller than this is a TAP (nameTap on a start, offTap elsewhere)

    // ---- trace (picture px unless noted)
    tol: { 3: 46, 4: 42, 5: 38, 6: 34, 7: 34 }, tolMinScreen: 34, look: 90,
    startTolK: 1.3, startRMin: 60,         // a press within max(tol·1.3, 60 screen px) of a path's head picks that path
    wrongSlide: 36,                        // screen px slid along a WRONG path (staying within tol) → wrong
    offPathTime: 0.6, offPathGap: 3,
    magicGain: 1.25, magicDollop: 100, magicDollopFrac: 0.25,   // magic rain: finger movement × gain anywhere; a tap = a dollop
    progressMarks: [0.25, 0.5, 0.75], flowHold: 0.12,
    sproutEvery: 70, sproutFirst: 40, sproutOff: 18, sproutMax: 60, sproutOmega: 16, sproutZeta: 0.45,
    wetDecay: 2.0, wetRest: 0.35,

    // ---- help
    hintAfterMisses: 2, hintAfterNoProg: 2,
    assistAfterMisses: 3, assistAfterNoProg: 4, assistAfterNoProgOld: 6, assistMaxAge: 4,
    traceHintIdle: 8, traceHintFirst: 10, assistIdleHints: 2, assistIdle: 20,
    assistStepTime: 30,                    // s after the ask (once the child has touched the bed): magic rain, whatever happened
    pathHintTime: 3.6, pathHintCycle: 1.8, pathHintFrac: 0.3, hintCooldown: 6,
    idleTime: 12, idleBackoff: 1.5, idleMax: 30, idleHintFrom: 2,

    // ---- paths pop in / wrong wiggle
    popDelay: 0.2, popStagger: 0.12, popTime: 0.4, goalPopDelay: 0.1,
    wobOmega: 26, wobZeta: 0.18, wobPeak: 9, flashTime: 0.6, outTime: 0.4, glowRate: 6,

    // ---- the raindrop head (picture px)
    dropOmega: 30, dropZeta: 0.75, dropPopOmega: 18, dropPopZeta: 0.45, dropKick: 0.3, dropSquashPerV: 0.0003, dropSquashMax: 0.35,

    // ---- rewards
    budTime: 1.4, budOmega: 10, budZeta: 0.45,
    pondTime: 1.6, pondOmega: 6, pondZeta: 0.8,
    critterTime: 1.7, hopAt: 0.12, hopTime: 0.42, hopH: 40, hops: 2, hopGap: 0.12,
    countDelay: 0.35, countGap: 0.65, countTail: 0.55, countOmega: 18, countZeta: 0.5,
    blossomTime: 1.3, blossomStagger: 0.05,
    squashOmega: 20, squashZeta: 0.32, landSquash: 0.22,

    // ---- plant: a flower flies into the flower box
    plantFlyMin: 0.6, plantFlyMax: 0.95, plantFlyPerPx: 1 / 2500, plantArc: 70, plantArcPerPx: 0.08, plantSpin: 0.5, plantHold: 0.3, plantStart: 56,
    stepClearTime: 0.4,

    // ---- the round-end loop-the-loop (replaces the puddle splash; `splash` fires at the TOP of the loop) + the lantern wave
    loopWait: 1.0,             // s to wait for Bon to land on his rock before the loop starts (then he is snapped home)
    loopCrouch: 0.1, loopClimb: 0.25, bonLoopTime: 0.9, loopDescend: 0.28, loopTail: 0.1,   // playtest R5: 1.63 s (the puddle splash was 1.51 s)
    bonLoopR: 70, bonLoopHK: 0.9, bonLoopUp: 160, bonLoopUpHK: 1.2,   // r = max(70, 0.9·fly.h); centre ≥ max(160, r + 1.2·fly.h) above the perch
    loopEase: 0.35, loopClimbV: 300, loopLandV: 120, loopFireUp: 0.8, fireMargin: 24, fireGap: 30,   // the firework stays off the map
    waveDelay: 0.07, waveTime: 0.3, waveH: 12,

    // ---- Bon's flight (DESIGN §0.2; screen px, s)
    flyHK: 0.55, flyHMin: 96, flyHMax: 150, flyBedK: 0.2, perchK: 0.5,   // fly.h = min(clamp(0.55·bon.h, 96, 150), 0.2·bed.w) (visual P1-2); perch = body centre on the rock
    flyK: 160, flyZeta: 0.8,                                 // the ride / hover spring (ω = √k ≈ 12.6 rad/s)
    flyUp: 0.9, flyBehind: 0.3, flySide: 0.5, flyDirRate: 6,              // offset above the trail end (× fly.h) and behind the travel direction
    flyTiltV: 900, flyTiltMax: 0.45, flyTiltRate: 10, flyFaceV: 60,
    flapBase: 7, flapPerV: 1 / 120, flapMax: 14, flapHover: 6,   // wing beats per second
    takeoffTime: 0.25, takeoffVx: 260, takeoffVy: 480, takeoffG: 1400, takeoffOnSlide: true,   // R3: a tap on a star never launches him
    flyVMax: 1000,             // R2: speed cap of the ride / hover / takeoff body (px/s)
    flyBoxPush: 25,            // visual P2-3: rate (1/s) at which a body under the DOM bubble / HUD is eased out below it
    flyBesideK: 0.9,           // …and a ride target pushed down by a box slides 0.9·h behind the spark instead
    hoverBob: 6, hoverBobHz: 0.9, hoverNoProg: 1.0, hoverMax: 6,   // hovering over an untraced start / a lifted route → home after this
    homeDelay: 0.5, homeTime: 0.55, homeV: 700, homeTimeMax: 1.1, homeArc: 60,   // R2: trip T = clamp(dist / homeV, homeTime, homeTimeMax)
    flyLandSquash: 0.16, breathRate: 8,
    flyEdge: 0.5, flyFloor: 0.3,                             // the body centre stays ≥ 0.5·fly.h inside the safe sides / top, 0.3·fly.h above the ground

    // ---- surprises: one round per chapter (round 1 or 2, never the warm-up); the type rotates per chapter
    surpriseRounds: [1, 2], surpriseTypes: ['butterfly', 'mole'],
    butterflyAt: 2.5, butterflySpeed: 150, butterflyHappySpeed: 380, butterflyPasses: 2, butterflyGap: 5, butterflySize: 90, butterflyR: 64,
    butterflyBob: 14, butterflyFlapHz: 8, loopTime: 1.0, loopR: 46,
    molePeek: [3.5, 6], molePeekTime: 2.2, moleOmega: 10, moleZeta: 0.4, moleHappyTime: 1.6,

    // ---- Bon
    moodTime: { happy: 0.9, cheer: 1.6, oops: 0.8, think: 1.4, talk: 1.0, wave: 1.4, point: 1.2, splash: 1.6 },
    lookRate: 6, blink: [2.2, 5], blinkTime: 0.13
  };
  DT.CONFIG = CONFIG;

  var TAU = Math.PI * 2;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hyp(x, y) { return Math.sqrt(x * x + y * y); }
  function lerp(a, b, u) { return a + (b - a) * u; }
  function smooth(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }
  function easeOutBack(u) { var c1 = 1.70158, c3 = c1 + 1, v = u - 1; return 1 + c3 * v * v * v + c1 * v * v; }
  function merge(a, b) { var o = {}, k; for (k in a) o[k] = a[k]; if (b) for (k in b) o[k] = b[k]; return o; }
  function insOf(ins) { return { top: +(ins && ins.top) || 0, right: +(ins && ins.right) || 0, bottom: +(ins && ins.bottom) || 0, left: +(ins && ins.left) || 0 }; }
  function keepBoxes(hk) {
    var a = Array.isArray(hk) ? hk : hk ? [hk] : [], out = [];
    for (var i = 0; i < a.length; i++) { var b = a[i]; if (b && b.w > 0 && b.h > 0) out.push({ x: +b.x, y: +b.y, w: +b.w, h: +b.h }); }
    return out;
  }
  function hexOf(c) { return c && DT.PALETTE && DT.PALETTE[c] ? DT.PALETTE[c].base : null; }
  /** Initial velocity that gives a damped spring (ω, ζ) released from 0 a first peak of `peak`. */
  function kickFor(peak, w, z) { var s = Math.sqrt(1 - z * z); return peak * w * Math.exp(z / s * Math.atan2(s, z)); }
  function spring(o, k, kv, target, w, z, h) { o[kv] = (o[kv] || 0) + (w * w * (target - o[k]) - 2 * z * w * (o[kv] || 0)) * h; o[k] += o[kv] * h; }
  /** A ballistic arc in normalised time u ∈ [0, 1] from y0 to y1 whose apex is A px above the HIGHER end (constant gravity):
   *  y(u) = y0 + v·u + ½·g·u². → {v, g, at} (at = u of the apex). */
  function ballistic(y0, y1, A) {
    var a = y0 - Math.min(y0, y1) + Math.max(1, A), D = y1 - y0, q = Math.sqrt(2 * a) + Math.sqrt(Math.max(0, 2 * a + 2 * D)), g = q * q, v = -Math.sqrt(2 * g * a);
    return { v: v, g: g, at: -v / g };
  }
  function arcY(B, y0, u) { return y0 + B.v * u + 0.5 * B.g * u * u; }
  /** A symmetric hop (constant gravity): height above the ground at u ∈ [0, 1] for apex H. */
  function hopY(H, u) { u = clamp(u, 0, 1); return 4 * H * u * (1 - u); }
  function tolOf(cfg, age) { var t = cfg.tol; return typeof t === 'number' ? t : t[age] || t[4] || 42; }

  /** DESIGN §2 short-side rule: CSS viewport → logical W×H. */
  function logicalSize(cssW, cssH, cfg) {
    cfg = cfg || CONFIG;
    var S = cfg.shortSide, aspect = cssW / Math.max(1, cssH);
    if (cssW >= cssH) return { W: clamp(Math.round(S * aspect), cfg.minLong, cfg.maxLong), H: S };
    return { W: S, H: clamp(Math.round(S / aspect), cfg.minLong, cfg.maxLong) };
  }

  // ================================================================== layout
  /** The window flower box: 8 flower slots in a region (best of 8×1, 4×2, 2×4, 1×8 by flower size). align 'center'|'bottom'. */
  function borderIn(x0, y0, x1, y1, cfg, align, preferRope) {
    var best = null, pad = cfg.borderPad, g = cfg.borderGap, n = cfg.borderSlots;
    [[8, 1], [4, 2], [2, 4], [1, 8]].forEach(function (cr) {
      var cols = cr[0], rows = cr[1];
      var size = Math.min(cfg.borderFlower, (x1 - x0 - 2 * pad) / cols - g, (y1 - y0 - 2 * pad) / rows - g);
      if (!best || size > best.size + 0.5) best = { cols: cols, rows: rows, size: size };
    });
    if (preferRope && best.rows > 2) {   // visual P2-6: a 4×2 rope (as in portrait) rather than a tall 2×4 rack when its lanterns are big enough
      var s42 = Math.min(cfg.borderFlower, (x1 - x0 - 2 * pad) / 4 - g, (y1 - y0 - 2 * pad) / 2 - g);
      if (s42 >= cfg.borderFlowerMin) best = { cols: 4, rows: 2, size: s42 };
    }
    var size = Math.floor(best.size), cell = size + g, w = best.cols * cell + 2 * pad, h = best.rows * cell + 2 * pad;
    var x = (x0 + x1) / 2 - w / 2, y = align === 'bottom' ? y1 - h : (y0 + y1) / 2 - h / 2, slots = [];
    for (var j = 0; j < best.rows; j++) for (var i = 0; i < best.cols; i++) if (slots.length < n) slots.push({ x: x + pad + cell * (i + 0.5), y: y + pad + cell * (j + 0.5) });
    return { x: x, y: y, w: w, h: h, size: size, cols: best.cols, rows: best.rows, slots: slots };
  }
  function boxOf(b) { return b.w !== undefined && b.y !== undefined ? b : null; }
  function hitsAny(b, list, pad) {
    pad = pad || 0;
    for (var i = 0; i < list.length; i++) { var o = list[i]; if (b.x < o.x + o.w + pad && o.x < b.x + b.w + pad && b.y < o.y + o.h + pad && o.y < b.y + b.h + pad) return true; }
    return false;
  }
  function common(W, H, ins, cfg) {
    var portrait = H > W, bx = ins.left + cfg.bubbleX, bubble;
    var groundY = H - ins.bottom - (portrait ? cfg.groundPort : cfg.groundLand);
    if (portrait) bubble = { x: bx, y: ins.top + cfg.bubbleYPort, w: W - bx - ins.right - cfg.bubbleX, h: cfg.bubbleHPort };
    else bubble = { x: bx, y: ins.top + cfg.bubbleYLand, w: Math.min(cfg.bubbleMaxW, W - ins.right - cfg.bubbleRight - bx), h: cfg.bubbleHLand };
    bubble.w = Math.max(0, bubble.w);
    var hud = { x: W - ins.right - cfg.hudW, y: 0, w: cfg.hudW + ins.right, h: ins.top + cfg.hudH };
    return { portrait: portrait, tall: H / W > cfg.tallRatio, groundY: groundY, bubble: bubble, hud: hud };
  }
  function landLayout(W, H, ins, cfg, hk, withMole) {
    var c = common(W, H, ins, cfg), F = cfg.frame, i, bubble = c.bubble, hud = c.hud, groundY = c.groundY;
    var top = Math.max(bubble.y + bubble.h + cfg.bedGapTop + F, hud.y + hud.h + 8 + F);
    for (i = 0; i < hk.length; i++) if (hk[i].y + hk[i].h < H / 2) top = Math.max(top, hk[i].y + hk[i].h + 8 + F);
    var bottom = groundY - cfg.bedGround - F;
    var mH = cfg.bonHLand, mW = cfg.bonWFrac * mH, xL = ins.left + cfg.sideM, xR = W - ins.right - cfg.sideM;
    var reserve = withMole ? cfg.moleW + cfg.moleGap : 0;
    var s = Math.min((bottom - top) / 400, (xR - xL - mW - cfg.bonGap - 2 * F - reserve) / 600, cfg.sMax);
    var cw = 600 * s, ch = 400 * s, groupW = mW + cfg.bonGap + 2 * F + cw + reserve, gx = xL + Math.max(0, (xR - xL - groupW) / 2);
    var bed = { x: gx + mW + cfg.bonGap + F, y: bottom - ch, w: cw, h: ch, s: s };
    var bon = { x: Math.max(ins.left + cfg.bonXLand, gx + mW / 2), y: groundY - cfg.bonFeet, h: mH, w: mW };
    bon.x = Math.min(bon.x, bed.x - F - cfg.bonGap - mW / 2);
    var mole = withMole ? { x: bed.x + cw + F + cfg.moleGap + cfg.moleW / 2, y: groundY - 2, w: cfg.moleW, h: cfg.moleH } : null;
    // the flower box: the left column above Bon's head, under the bubble (and any keep box there)
    var gapB = Math.max(10, (cfg.bubbleTail + cfg.bubbleClear) * cfg.cssPx);
    var x0 = ins.left + 12, x1 = bed.x - F - 10, y0 = bubble.y + bubble.h + gapB, y1 = bon.y - cfg.bonArtTop * bon.h - 8;
    for (i = 0; i < hk.length; i++) if (hk[i].x < x1 && hk[i].y + hk[i].h < H / 2) y0 = Math.max(y0, hk[i].y + hk[i].h + 8);
    var border = borderIn(x0, y0, x1, y1, cfg, 'center', true);
    while (border.size < cfg.borderFlowerMin && gapB > 10) {   // a short column: give back clearance before the lanterns get too small
      gapB = Math.max(10, gapB - 2); y0 = bubble.y + bubble.h + gapB;
      for (i = 0; i < hk.length; i++) if (hk[i].x < x1 && hk[i].y + hk[i].h < H / 2) y0 = Math.max(y0, hk[i].y + hk[i].h + 8);
      border = borderIn(x0, y0, x1, y1, cfg, 'center', true);
    }
    var fb = Math.max(bubble.y + bubble.h, hud.y + hud.h), band = bed.y - F - fb;
    var flyY = band >= cfg.flyBandLand ? fb + band / 2 : bed.y + 0.12 * bed.h;
    return { c: c, bed: bed, bon: bon, molehill: mole, border: border, flyY: flyY };
  }
  function portLayout(W, H, ins, cfg, hk, withMole) {
    var c = common(W, H, ins, cfg), F = cfg.frame, i, groundY = c.groundY, bubble = c.bubble;
    var top = bubble.y + bubble.h + cfg.bedGapTop + F;
    for (i = 0; i < hk.length; i++) if (hk[i].y + hk[i].h < H / 2) top = Math.max(top, hk[i].y + hk[i].h + 8 + F);
    var wMax = W - ins.left - ins.right - 2 * cfg.sideMPort - 2 * F, sW = Math.min(wMax / 600, cfg.sMax);
    var art = cfg.bonArtTop, base = groundY - cfg.bonFeet - cfg.bonBedGap - F;   // bed bottom = base − art·mH
    var need = function (s) { return (base - top - 400 * s) / art; };               // Bon height that leaves room for scale s
    var mH = clamp(need(sW), cfg.bonHPortMin, cfg.bonHPort);
    if (need(sW) > cfg.bonHPort + 60) mH = Math.min(cfg.bonHPortTall, need(sW) - 60);   // tall phones: a bigger Bon
    var bedBottom = base - art * mH, s = Math.min(sW, (bedBottom - top) / 400);
    var cw = 600 * s, ch = 400 * s, mW = cfg.bonWFrac * mH;
    var slack = bedBottom - top - ch;
    var bed = { x: ins.left + (W - ins.left - ins.right - cw) / 2, y: top + slack * 0.5, w: cw, h: ch, s: s };
    var bon = { x: ins.left + cfg.sideMBon + mW / 2, y: groundY - cfg.bonFeet, h: mH, w: mW };
    var mole = withMole ? { x: W - ins.right - cfg.sideMBon - cfg.moleW / 2, y: groundY - 2, w: cfg.moleW, h: cfg.moleH } : null;
    var x0 = bon.x + mW / 2 + 12, x1 = mole ? mole.x - cfg.moleW / 2 - 10 : W - ins.right - 14, y0 = bed.y + ch + F + 8, y1 = groundY - 4;
    var border = borderIn(x0, y0, x1, y1, cfg, 'bottom');
    var fb = bubble.y + bubble.h, band = bed.y - F - fb;
    var flyY = band >= cfg.flyBandPort ? fb + band / 2 : bed.y + 0.13 * bed.h;
    return { c: c, bed: bed, bon: bon, molehill: mole, border: border, flyY: flyY };
  }
  /**
   * DESIGN §2 layout. plan = { mole: bool (a mole round) }.
   *   bed {x, y, w, h, s} = INNER box (edging `frame` px drawn outside), bon {x, y (feet), h, w}, border {x, y, w, h, size,
   *   cols, rows, slots[8]}, molehill null | {x, y (bottom), w, h}, flyY, bubble, hud, groundY, keep[], safe, moleFit.
   * A mole round gets a molehill beside the bed when the bed loses ≤ moleMaxLoss of its scale for it and the flower box keeps
   * flowers ≥ borderFlowerMin; else molehill = null (the world turns the surprise into the butterfly).
   */
  function computeLayout(W, H, ins, cfg, plan, hudKeep) {
    ins = insOf(ins); plan = plan || {};
    var hk = keepBoxes(hudKeep), portrait = H > W, mk = portrait ? portLayout : landLayout;
    var L = mk(W, H, ins, cfg, hk, false), moleFit = false;
    if (plan.mole) {
      var M = mk(W, H, ins, cfg, hk, true);
      var ok = M.bed.s >= L.bed.s * (1 - cfg.moleMaxLoss) - 1e-9 && M.border.size >= cfg.borderFlowerMin &&
        M.molehill.x + M.molehill.w / 2 <= W - ins.right - 4 && !hitsAny({ x: M.molehill.x - M.molehill.w / 2, y: M.molehill.y - M.molehill.h, w: M.molehill.w, h: M.molehill.h },
          [{ x: M.border.x, y: M.border.y, w: M.border.w, h: M.border.h }, { x: M.bed.x - cfg.frame, y: M.bed.y - cfg.frame, w: M.bed.w + 2 * cfg.frame, h: M.bed.h + 2 * cfg.frame }], 2);
      if (ok) { L = M; moleFit = true; }
    }
    var c = L.c, keep = [{ x: c.bubble.x, y: c.bubble.y, w: c.bubble.w, h: c.bubble.h, kind: 'bubble' }, { x: c.hud.x, y: c.hud.y, w: c.hud.w, h: c.hud.h, kind: 'hud' }];
    hk.forEach(function (b) { b.kind = 'hudKeep'; keep.push(b); });
    return {
      W: W, H: H, ins: ins, portrait: c.portrait, tall: c.tall, groundY: c.groundY, frame: cfg.frame, bubble: c.bubble, hud: c.hud, keep: keep,
      safe: { x: ins.left, y: ins.top, w: W - ins.right - ins.left, h: H - ins.top - ins.bottom },
      bed: L.bed, bon: L.bon, border: L.border, molehill: L.molehill, flyY: L.flyY, moleFit: moleFit
    };
  }

  // ================================================================== World
  function World(opts) {
    opts = opts || {};
    this.cfg = merge(CONFIG, opts.config);
    this.seed = opts.seed !== undefined ? opts.seed : 1;
    this.rng = new DT.RNG(this.seed);
    this._crng = new DT.RNG((DT.RNG.hash(this.seed) ^ 0x51ed27) >>> 0);   // cosmetic randomness (blinks, wobble signs, sprouts)
    this.age = DT.Content.ageOf(opts.age !== undefined ? opts.age : 4);
    this.lang = opts.lang === 'vi' ? 'vi' : 'en';
    this._pendingAge = this.age; this._pendingLang = this.lang;
    this.state = 'menu'; this.phase = null;
    this.level = 0; this.levels = []; this.topic = null; this.weather = 0;
    this.round = 0; this.roundsPerLevel = this.cfg.roundsPerLevel;
    this.stars = 0; this.levelStars = 0; this.roundStars = 0; this.misses = 0; this.stepMisses = 0; this.streak = 0; this.flowers = 0;
    this.time = 0; this.stateTime = 0; this.phaseTime = 0; this.alpha = 0; this._acc = 0;
    this.cur = null; this.step = -1; this.talk = null; this.talkAnswered = null;
    this.paths = []; this.water = []; this.sprouts = []; this.goals = []; this.ponds = []; this.counts = []; this.flyer = null; this.planted = []; this.gallery = [];
    this.drop = { x: 300, y: 200, _px: 300, _py: 200, vx: 0, vy: 0, state: 'hidden', s: 0, sv: 0, squash: 0, ang: 0 };
    this.bon = { x: 0, y: 0, h: 200, w: 144, mood: 'idle', moodT: 0, blinkT: 3, blink: false, look: 0, lookX: 0, jump: 0, _pjump: 0, squash: 0,
      fly: { state: 'perch', x: 0, y: 0, vx: 0, vy: 0, tilt: 0, flap: 0, h: 120, s: 0, sv: 0, dir: 1, t: 0, _px: 0, _py: 0, _ptilt: 0,
        _dx: 1, _dy: 0, _tx: 0, _ty: 0, _homeAt: -1, _home: null, _perch: null },
      breath: { x0: 0, y0: 0, x1: 0, y1: 0, on: 0 } };
    this.hudKeep = opts.hudKeep || null; this.lastTopics = null; this.surprise = null; this._surpriseOff = 0; this._surpriseRound = 1;
    this.butterfly = null; this.mole = null; this.hintHand = null; this.bedGlow = 0; this.flowing = false; this._magic = false;
    this.events = []; this.sessions = 0;
    this._idleN = 0; this._idleT = 0; this._idleGap = this.cfg.idleTime; this._lastHintT = -1e9; this.levelStartTime = 0;
    this._talkAskT = 0; this._talkAsks = 0; this._press = null; this._prevAnswers = null; this._stepDone = false;
    this._view = null; this._vp = null;
    this.setViewport(opts.width || 1280, opts.height || 720, opts.ins || null);
  }
  World.logicalSize = logicalSize;
  World.computeLayout = function (W, H, ins, cfg, plan, hudKeep) { return computeLayout(W, H, ins, merge(CONFIG, cfg), plan, hudKeep); };
  World.kickFor = kickFor;
  World.ballistic = ballistic;
  World.tolOf = tolOf;

  var P = World.prototype;
  Object.defineProperty(P, 'interactive', { get: function () { return this.state === 'round' && this.phase === 'trace' && !this._stepDone && this.step >= 0; } });
  Object.defineProperty(P, 'stepInfo', { get: function () { return this.cur && this.step >= 0 ? this.cur.steps[this.step] || null : null; } });
  Object.defineProperty(P, 'magic', { get: function () { return !!this._magic; } });
  /** Trace tolerance in PICTURE px: by age, but never under tolMinScreen screen px. */
  Object.defineProperty(P, 'tol', { get: function () { return Math.max(tolOf(this.cfg, this.age), this.cfg.tolMinScreen / this.layout.bed.s); } });
  /** Start radius (picture px): a press this close to a path's head picks that path. */
  Object.defineProperty(P, 'startR', { get: function () { return Math.max(this.tol * this.cfg.startTolK, this.cfg.startRMin / this.layout.bed.s); } });
  Object.defineProperty(P, 'rightPath', { get: function () { for (var i = 0; i < this.paths.length; i++) if (this.paths[i].right) return this.paths[i]; return null; } });
  P._emit = function (e) { this.events.push(e); };
  P.drainEvents = function () { var e = this.events; this.events = []; return e; };
  P.setAge = function (a) { this._pendingAge = DT.Content.ageOf(a); };
  P.setLang = function (l) { this._pendingLang = l === 'vi' ? 'vi' : 'en'; };
  P._setState = function (s) { this.state = s; this.stateTime = 0; };
  P._setPhase = function (p) { this.phase = p; this.phaseTime = 0; };
  P._mood = function (m, t) { this.bon.mood = m; this.bon.moodT = t || this.cfg.moodTime[m] || 1; };
  P.skipTalk = function () { if (this.state === 'talk') this._levelDone(); };
  P.pathById = function (id) { for (var i = 0; i < this.paths.length; i++) if (this.paths[i].id === id) return this.paths[i]; return null; };

  /** The current question {promptKey, params, step, steps, n} while a round is on, else null. */
  P.prompt = function () {
    if (this.state !== 'round' || !this.cur) return null;
    var i = Math.max(0, this.step), s = this.cur.steps[i];
    if (!s) return null;
    return { promptKey: s.promptKey, params: s.params, step: i, steps: this.cur.steps.length, n: s.paths.length };
  };

  // ---------------------------------------------------------------- coordinates + test hooks (logical px)
  P.picToScreen = function (x, y) { var T = this.layout.bed; return { x: T.x + x * T.s, y: T.y + y * T.s }; };
  P.screenToPic = function (X, Y) { var T = this.layout.bed; return { x: (X - T.x) / T.s, y: (Y - T.y) / T.s }; };
  /** On the bed (inner box + edging + bedPad), Bon's own box excluded. */
  P._onBed = function (x, y, pad) {
    var T = this.layout.bed, F = this.layout.frame + (pad === undefined ? this.cfg.bedPad : pad);
    if (!(x >= T.x - F && x <= T.x + T.w + F && y >= T.y - F && y <= T.y + T.h + F)) return false;
    return !this._onBon(x, y) || (x >= T.x && x <= T.x + T.w && y >= T.y && y <= T.y + T.h);
  };
  P._bonBox = function () {
    var N = this.layout.bon, p = this.cfg.bonPad;
    return { x: N.x - N.w / 2 - p, y: N.y - N.h - p, w: N.w + 2 * p, h: N.h + 2 * p };
  };
  /** On the PERCHED Bon (a flying Bon is never hit: presses go to the map as if he were not there). */
  P._onBon = function (x, y) {
    if (this.bon.fly.state !== 'perch') return false;
    var b = this._bonBox(); return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  };
  P.bonHit = P.bonScreen = function () { var b = this._bonBox(); return { x: b.x + b.w / 2, y: b.y + b.h / 2, w: b.w, h: b.h }; };
  /** The butterfly's tap point when it can be tapped now (on screen, not under the HUD / bubble), else null. */
  P.butterflyHit = P.butterflyScreen = function () {
    var f = this.butterfly, L = this.layout;
    if (!f || f.state !== 'fly' || f.happy) return null;
    if (f.x < L.ins.left + 30 || f.x > L.W - L.ins.right - 30) return null;
    for (var i = 0; i < L.keep.length; i++) { var K = L.keep[i]; if (f.x > K.x - 20 && f.x < K.x + K.w + 20 && f.y > K.y - 20 && f.y < K.y + K.h + 20) return null; }
    return { x: f.x, y: f.y, r: this.cfg.butterflyR };
  };
  P.moleHit = P.moleScreen = function () { var c = this.mole; return c ? { x: c.x, y: c.y - 0.5 * c.h, r: this.cfg.moleR } : null; };
  /** Screen points of the part of path `id` still to trace (default: the right path) — the current stroke only. */
  P.pathScreen = function (id) {
    var p = id ? this.pathById(id) : this.rightPath;
    if (!p || p.st.complete) return [];
    var self = this, rem = DT.Trace.remaining(p.path, p.st)[p.st.stroke] || [];
    return rem.map(function (q) { var s = self.picToScreen(q[0], q[1]); return [s.x, s.y]; });
  };
  /** Remaining points of every stroke of path `id` still to trace (logical px). */
  P.pathScreenAll = function (id) {
    var p = id ? this.pathById(id) : this.rightPath;
    if (!p) return [];
    var self = this;
    return DT.Trace.remaining(p.path, p.st).filter(function (s) { return s.length; })
      .map(function (s) { return s.map(function (q) { var t = self.picToScreen(q[0], q[1]); return [t.x, t.y]; }); });
  };
  /** The head of path `id` (its start, or the end of the water after a lift) in screen px. */
  P.headScreen = function (id) {
    var p = id ? this.pathById(id) : this.rightPath;
    if (!p) return null;
    var hd = DT.Trace.head(p.path, p.st);
    return this.picToScreen(hd.x, hd.y);
  };
  /** What to do next: {id, pts (screen, current stroke of the right path), strokes, x, y (its head)} | null. */
  P.answer = function () {
    if (!this.interactive) return null;
    var p = this.rightPath, h = this.headScreen(p.id);
    return { id: p.id, pts: this.pathScreen(p.id), strokes: this.pathScreenAll(p.id), x: h.x, y: h.y, trace: true };
  };
  /** The path whose head is nearest to the screen point (within startR), or null. */
  P._headAt = function (x, y) {
    var best = null, bd = 1e9, R = this.startR * this.layout.bed.s;
    for (var i = 0; i < this.paths.length; i++) {
      var p = this.paths[i];
      if (p.state !== 'idle' && p.state !== 'tracing') continue;
      var h = this.headScreen(p.id), d = hyp(x - h.x, y - h.y);
      if (d <= R && d < bd) { bd = d; best = p; }
    }
    return best;
  };

  // ---------------------------------------------------------------- viewport
  P.setViewport = function (W, H, ins) {
    this._view = { W: W, H: H, ins: insOf(ins) };
    if (this._relayout(false) && this.layout && this.bon.fly.state !== 'perch' && this.bon.fly.state !== 'loop') this.bonHome(false);
  };
  P._plan = function () { return { mole: this.surprise === 'mole' }; };
  P._relayout = function (force) {
    var v = this._view, pl = this._plan();
    var key = v.W + 'x' + v.H + ':' + JSON.stringify(v.ins) + ':' + JSON.stringify(pl) + ':' + JSON.stringify(this.hudKeep || null);
    if (key === this._vp && !force) return false;
    var had = !!this.layout;
    this._vp = key;
    this.layout = computeLayout(v.W, v.H, v.ins, this.cfg, pl, this.hudKeep);
    this.layout.hudKeep = keepBoxes(this.hudKeep);
    var N = this.layout.bon;
    this.bon.x = N.x; this.bon.y = N.y; this.bon.h = N.h; this.bon.w = N.w;
    var F = this.bon.fly, Pp = this._perch(), moved = !F._perch || hyp(Pp.x - F._perch.x, Pp.y - F._perch.y) > 0.5;
    F.h = this._flyH(); F._perch = Pp;
    if (!had || (moved && F.state !== 'perch')) this._flySnap();   // rotation / resize: the rock moved → Bon is home at once
    else if (F.state === 'perch') { F.x = F._px = Pp.x; F.y = F._py = Pp.y; }
    if (had) this._snapAll();
    return true;
  };
  /** Rotation / resize: picture-px things keep their place on the bed; the flying flower lands at once; a press is cancelled
   *  (the trace keeps its progress). */
  P._snapAll = function () {
    var L = this.layout;
    if (this._press) this._endPress(true);
    if (this.flyer) this._landFlyer();
    if (this.mole) {
      if (L.molehill) { this.mole.x = L.molehill.x; this.mole.y = L.molehill.y; this.mole.w = L.molehill.w; this.mole.h = L.molehill.h; } else this.mole = null;
    }
    if (this.butterfly) { var b = this.butterfly; b.y0 = L.flyY; b.x = clamp(b.x, -200, L.W + 200); b._px = b.x; b.y = b._py = L.flyY; }
    if (this.hintHand) this._hintGeo();
  };

  // ---------------------------------------------------------------- session flow
  P.newSession = function (opts) {
    this.age = this._pendingAge; this.lang = this._pendingLang;
    this.sessions++;
    this._clearRound(); this.cur = null; this.state = 'menu';
    var last = (opts && opts.lastTopics) || this.lastTopics || null;
    this.levels = DT.Content.topicsFor(this.age, this.rng, last);
    this._surpriseOff = this.rng.int(0, Math.max(0, this.cfg.surpriseTypes.length - 1));
    this.stars = 0; this.flowers = 0; this.gallery = []; this._prevAnswers = null; this.planted = [];
    this.weather = 0;
    this._emit({ type: 'session', levels: this.levels.slice() });
    this.startLevel(0);
  };
  P._clearBed = function () {
    this.paths = []; this.water = []; this.sprouts = []; this.goals = []; this.ponds = []; this.counts = [];
    this._rw = null; this.hintHand = null; this._magic = false; this.flowing = false; this._stepDone = false;
    var D = this.drop; D.state = 'hidden'; D.s = 0; D.sv = 0; D.squash = 0;
  };
  P._clearRound = function () {
    this._clearBed();
    this.flyer = null; this.step = -1; this._press = null; this.butterfly = null; this.mole = null; this._splash = null; this.picture = null;
    this.bon.jump = 0; this.bon._pjump = 0; this.bon.squash = 0;
    if (this.bon.fly.state !== 'perch' && this.bon.fly.state !== 'home') this.bonHome(false);
    this.bon.breath.on = 0;
  };
  P.startLevel = function (i) {
    if (!this.levels.length) this.levels = DT.Content.topicsFor(this.age);
    this.level = clamp(i | 0, 0, this.levels.length - 1);
    this.topic = this.levels[this.level];
    this.weather = this.level % 4;
    this.round = 0; this.levelStars = 0; this.levelStartTime = this.time;
    this.roundsPerLevel = this.cfg.roundsPerLevel;
    this.cur = null; this.talk = null; this.talkAnswered = null; this.surprise = null;
    var SR = this.cfg.surpriseRounds || [2];
    this._surpriseRound = SR[this.rng.int(0, SR.length - 1)];
    this._clearRound();
    this.planted = [];   // a fresh flower box every chapter (the session's flowers stay in w.gallery)
    this._relayout(false);
    this._setState('intro'); this.phase = null;
    this._mood('wave', 1.6);
    this._emit({ type: 'level', level: this.level, topic: this.topic, weather: this.weather });
  };

  P._beginRound = function () {
    var cfg = this.cfg;
    var rr = new DT.RNG((this.rng.next() * 4294967296) >>> 0);
    var ST = cfg.surpriseTypes, sp = ST && ST.length && this.round === this._surpriseRound && this.round > 0 ? ST[(this.level + this._surpriseOff) % ST.length] : null;
    var cur = DT.Content.makeRound(this.topic, { age: this.age, lang: this.lang, rng: rr, roundIndex: this.round, surprise: sp, prev: this._prevAnswers, level: this.level });
    this._prevAnswers = cur.answers.slice();
    this._clearRound();
    this.cur = cur; this.surprise = sp;
    this.misses = 0; this.streak = 0;
    this._relayout(true);
    if (sp === 'mole' && !this.layout.molehill) { this.surprise = sp = cur.surprise = 'butterfly'; this._relayout(true); }   // no room: the butterfly comes
    var L = this.layout;
    if (sp === 'mole') this.mole = { x: L.molehill.x, y: L.molehill.y, w: L.molehill.w, h: L.molehill.h, peek: 0, _ppeek: 0, pv: 0, peekT: 0, nextPeek: 1.2, happy: false, happyT: 0, taps: 0, glow: 0 };
    this._flyNext = sp === 'butterfly' ? cfg.butterflyAt : -1; this._flyPasses = 0;
    this._idleT = 0; this._idleGap = cfg.idleTime; this._idleN = 0;
    this._setState('round');
    this._mood('happy', 1.2);
    this._emit({ type: 'round', round: this.round, topic: this.topic, surprise: sp, steps: cur.steps.length, n: cur.steps.map(function (s) { return s.paths.length; }) });
    if (this.mole) this._emit({ type: 'molehill', x: this.mole.x, y: this.mole.y - this.mole.h / 2 });
    this.step = 0;
    this._enterStep();
  };

  /** A step's paths pop onto the bed (phase 'in'), staggered; goals pop a little later. */
  P._enterStep = function () {
    var cfg = this.cfg, s = this.stepInfo, self = this, tolPic = this.tol;
    this._clearBed();
    this._setPhase('in');
    this.stepMisses = 0;
    this.picture = s.picture ? { kind: s.picture.kind, animal: s.picture.animal, x: s.picture.x, y: s.picture.y, size: s.picture.size, pop: 0, _ppop: 0 } : null;
    this.paths = s.paths.map(function (q, i) {
      var path = DT.Trace.path(q.spec), st = DT.Trace.start(path);
      st.anchorK = self.startR / tolPic;
      return { id: q.id, spec: q.spec, path: path, what: q.what, color: q.color, hex: hexOf(q.color) || null, label: q.label, goal: q.goal, right: !!q.right,
        nameKind: q.nameKind, nameValue: q.nameValue, state: 'in', st: st, pop: 0, _ppop: 0, popAt: cfg.popDelay + i * cfg.popStagger, popped: false,
        wob: 0, _pwob: 0, wv: 0, flash: 0, glow: 0, dim: 0, alpha: 1, _sproutNext: cfg.sproutFirst };
    });
    this.goals = [];
    this.paths.forEach(function (p) {
      var g = p.goal;
      if (!g) return;
      self.goals.push({ pathId: p.id, kind: g.kind, color: g.color || null, hex: hexOf(g.color), animal: g.animal || null, x: g.x, y: g.y, size: g.size,
        open: 0, _popen: 0, ov: 0, hop: 0, _phop: 0, happy: false, pop: 0, _ppop: 0, popAt: p.popAt + cfg.goalPopDelay, alpha: 1, sq: 0, sqv: 0, sx: 1, sy: 1 });
    });
    this._inT = 0; this._inEnd = cfg.popDelay + (this.paths.length - 1) * cfg.popStagger + cfg.goalPopDelay + cfg.popTime;
  };
  P._stepIn = function (h) {
    var cfg = this.cfg, i;
    this._inT += h;
    for (i = 0; i < this.paths.length; i++) {
      var p = this.paths[i], tt = this._inT - p.popAt;
      if (tt >= 0 && !p.popped) {
        p.popped = true;
        var hd = this.headScreen(p.id);
        this._emit({ type: 'pathPop', id: p.id, x: hd.x, y: hd.y });
      }
      p.pop = tt <= 0 ? 0 : tt >= cfg.popTime ? 1 : easeOutBack(tt / cfg.popTime);
    }
    for (i = 0; i < this.goals.length; i++) { var g = this.goals[i], tg = this._inT - g.popAt; g.pop = tg <= 0 ? 0 : tg >= cfg.popTime ? 1 : easeOutBack(tg / cfg.popTime); }
    if (this.picture) this.picture.pop = clamp(this._inT / cfg.popTime, 0, 1) >= 1 ? 1 : easeOutBack(clamp(this._inT / cfg.popTime, 0, 1));
    if (this._inT >= this._inEnd - 1e-9) this._ask(this.step === 0);
  };
  P._ask = function (first) {
    var cfg = this.cfg, s = this.stepInfo, i;
    for (i = 0; i < this.paths.length; i++) { this.paths[i].state = 'idle'; this.paths[i].pop = 1; }
    for (i = 0; i < this.goals.length; i++) this.goals[i].pop = 1;
    this._setPhase('trace');
    this._stepDone = false; this._noProg = 0; this._noProgT = 0; this._magic = false; this._stepT = 0; this._marks = 0;
    this._offT = 0; this._offN = 0; this._lastOffT = -1e9; this._lastProgT = -1e9; this._hintsStep = 0; this._sinceHints = 0; this._touched = false;
    this._idleT = 0; this._idleGap = cfg.idleTime; this._idleN = 0;
    var rp = this.rightPath, hd = this.headScreen(rp.id);
    this._mood('talk', 1.0);
    this._emit({ type: 'ask', promptKey: s.promptKey, params: s.params, step: this.step, steps: this.cur.steps.length, first: !!first, round: this.round,
      n: this.paths.length, what: s.what, nameKind: s.nameKind, nameValue: s.nameValue, x: hd.x, y: hd.y });
  };

  P._startTalk = function () {
    var rr = new DT.RNG((this.rng.next() * 4294967296) >>> 0);
    this.talk = DT.Content.makeTalk(this.topic, { age: this.age, lang: this.lang, rng: rr });
    this.talk.glowAnswer = false;
    this.talkAnswered = null; this._talkAskT = 0; this._talkAsks = 0;
    this.cur = null; this.phase = null;
    this._clearRound();
    this._setState('talk');
    this.bonHome(false);
    this._mood('talk', 1.2);
    this._emit({ type: 'talk', talk: this.talk });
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

  // ---------------------------------------------------------------- input (logical px; ONE active pointer)
  P._touch = function () { this._idleT = 0; this._idleGap = this.cfg.idleTime; };
  /** → 'butterfly' | 'mole' | 'trace' | 'wrongPath' | 'press' | null. A press near a path's head wins over the butterfly. */
  P.pointerDown = function (x, y) {
    if (this.state !== 'round' || this._press) return null;
    var it = this.interactive, cand = it ? this._headAt(x, y) : null;
    var bh = this.butterflyHit();
    if (bh && !cand && hyp(x - bh.x, y - bh.y) <= bh.r) { this._tapButterfly(); return 'butterfly'; }
    var mh = this.moleHit();
    if (mh && !cand && hyp(x - mh.x, y - mh.y) <= mh.r) { this._tapMole(); return 'mole'; }
    var p = this._press = { x: x, y: y, lx: x, ly: y, t: this.time, maxD: 0, moved: 0, kind: 'idle', cand: cand ? cand.id : null, prog: false, started: false,
      near: false, offPathed: false, scratch: [] };
    if (!it || (this._onBon(x, y) && !cand)) { if (this._onBon(x, y)) p.kind = 'bon'; return 'press'; }
    this._touch(); this._touched = true;
    var rp = this.rightPath, st = rp.st;
    p.total0 = st.total; p.done0 = st.stroke * 1e6 + st.done; p.st0 = { stroke: st.stroke, done: st.done, complete: st.complete, total: st.total };
    DT.Trace.lift(st);
    st.anchorK = this.startR / this.tol;
    if (this._magic) {
      p.kind = 'magic'; p.started = true;
      this._emit({ type: 'traceStart', id: rp.id, resume: st.done > 0 || st.stroke > 0, magic: true, x: x, y: y });
      this._dropShow();
      this._flyStart();
      return 'trace';
    }
    p.kind = 'bed';
    // every WRONG path gets a scratch tracker for this press (a slide along it of ≥ wrongSlide = a wrong choice)
    for (var i = 0; i < this.paths.length; i++) {
      var q = this.paths[i];
      if (q.right || q.state !== 'idle') continue;
      if (!q._scratchPath) q._scratchPath = DT.Trace.path(q.spec);   // its own copy: closed outlines may be reversed while tracking
      var sst = DT.Trace.start(q._scratchPath); sst.anchorK = st.anchorK;
      p.scratch.push({ id: q.id, path: q._scratchPath, st: sst });
    }
    this._trackPress(x, y);
    return cand ? (cand.right ? 'trace' : 'wrongPath') : 'press';
  };
  P.pointerMove = function (x, y) {
    var p = this._press;
    if (!p) return;
    p.maxD = Math.max(p.maxD, hyp(x - p.x, y - p.y));
    var d = hyp(x - p.lx, y - p.ly);
    p.moved += d; p.lx = x; p.ly = y;
    if (!this.interactive) return;
    if (p.kind === 'bed') this._trackPress(x, y);
    else if (p.kind === 'magic' && d > 0) this._advance(d / this.layout.bed.s * this.cfg.magicGain);
  };
  /** → 'nameTap' | 'wrong' | 'offTap' | 'offPath' | 'tracePause' | 'traceDone' | 'pokeBon' | 'soft' | null. */
  P.pointerUp = function (x, y) {
    var p = this._press;
    if (!p || this.state !== 'round') { this._press = null; return null; }
    if (x !== undefined) this.pointerMove(x, y);
    var cfg = this.cfg, dur = this.time - p.t, isTap = p.maxD < cfg.nameTapMove && dur < cfg.nameTapTime;
    var rp = this.rightPath, st = rp ? rp.st : null;
    this._endPress(false);
    if (p.kind === 'bon' || p.kind === 'idle') {
      if (p.maxD < cfg.nameTapMove * 2 && dur <= cfg.tapTime && this._onBon(p.x, p.y)) return this._pokeBon();
      if (p.kind === 'bon' || this._onBed(p.x, p.y)) { this._emit({ type: 'soft', kind: isTap ? 'tap' : 'drag', x: p.x, y: p.y }); return 'soft'; }
      return null;
    }
    if (p.kind === 'consumed') return 'wrong';
    if (!this.interactive) return st && st.complete ? 'traceDone' : null;
    var cand = p.cand ? this.pathById(p.cand) : null;
    if (p.kind === 'magic') {
      if (isTap && cand && !cand.right) return this._nameTap(cand);
      if (isTap) return this._dollop();
      if (p.prog) this._emit({ type: 'tracePause', total: st.total });
      return st.complete ? 'traceDone' : 'tracePause';
    }
    // kind 'bed'
    if (isTap) {
      if (p.prog) this._rollback(p.st0);   // a tap is never water
      if (cand) return this._nameTap(cand);
      if (this._onBed(p.x, p.y)) return this._offTap(p.x, p.y);
      this._emit({ type: 'soft', kind: 'tap', x: p.x, y: p.y });
      return 'soft';
    }
    if (p.prog) { this._emit({ type: 'tracePause', total: st.total }); return 'tracePause'; }
    if (cand && p.moved < cfg.nameTapMove) return this._nameTap(cand);   // held still on a start: name it
    if (p.moved >= cfg.nameTapMove && (this._onBed(p.x, p.y) || this._onBed(p.lx, p.ly))) {
      if (p.offPathed) return 'offPath';
      this._offN++; this._lastOffT = this.time;
      var hd = this.headScreen(rp.id);
      this._emit({ type: 'offPath', n: this._offN, slide: true, x: p.lx, y: p.ly, hx: hd.x, hy: hd.y });
      this._noProgress();
      return 'offPath';
    }
    if (this._onBed(p.x, p.y)) return this._offTap(p.x, p.y);
    this._emit({ type: 'soft', kind: 'drag', x: p.x, y: p.y });
    return 'soft';
  };
  /** Pause / blur / resize: the press is cancelled (the trace keeps its progress) and Bon flies home. */
  P.cancelDrag = function () { if (this._press) this._endPress(true); if (this.bon.fly.state !== 'loop') this.bonHome(false); };
  P._endPress = function () {
    this._press = null;
    var rp = this.rightPath;
    if (rp) DT.Trace.lift(rp.st);
    this._offT = 0;
    this._dropRest();
  };
  /** One already-classified tap at (x, y) (tests / keyboard). */
  P.tap = function (x, y) { if (this.pointerDown(x, y) === null) return null; return this.pointerUp(x, y); };

  /** A 'bed' press: the right path tracks the finger (anchored at its head); every wrong path's scratch tracker too. */
  P._trackPress = function (x, y) {
    var p = this._press, rp = this.rightPath, st = rp.st, q = this.screenToPic(x, y), cfg = this.cfg, tol = this.tol, s = this.layout.bed.s;
    var before = { stroke: st.stroke, done: st.done, total: st.total };
    DT.Trace.track(rp.path, st, q.x, q.y, tol, cfg.look);
    if (st.anchor && !st.off) p.near = true;
    if (st.anchor && !p.started) {
      p.started = true;
      this._emit({ type: 'traceStart', id: rp.id, resume: before.done > 0 || before.stroke > 0, magic: false, x: x, y: y });
      this._dropShow(q.x, q.y);
      if (cfg.takeoffOnSlide && this.bon.fly.state === 'perch') p.flyWait = true; else this._flyStart();
    }
    if (p.flyWait && p.moved >= cfg.nameTapMove) { p.flyWait = false; this._flyStart(); }
    this._afterProgress(before);
    if (this._press !== p || p.kind !== 'bed') return;
    // wrong-path detection: slid ≥ wrongSlide along a wrong path while the right path made < half of that this press
    var rightGain = (DT.Trace.totalOf(rp.path, st) - p.total0) * rp.path.len;
    for (var i = 0; i < p.scratch.length; i++) {
      var sc = p.scratch[i], ss = sc.st;
      DT.Trace.track(sc.path, ss, q.x, q.y, tol, cfg.look);
      var gone = ss.stroke > 0 || ss.complete ? 1e9 : Math.max(ss.done, ss.sF || 0, ss.sR || 0);
      if (sc.g0 == null && ss.anchor) sc.g0 = gone < 1e9 ? gone : 0;   // QA: measure the slide from where THIS finger landed
      if ((gone - (sc.g0 || 0)) * s >= cfg.wrongSlide && p.moved >= cfg.wrongSlide && rightGain * s < cfg.wrongSlide / 2) { this._wrong(this.pathById(sc.id), p); return; }
    }
  };
  P._nameTap = function (c) {
    var right = !!c.right, hd = this.headScreen(c.id);
    this._mood(right ? 'happy' : 'talk', 0.8);
    this._emit({ type: 'nameTap', id: c.id, right: right, nameKind: c.nameKind, nameValue: c.nameValue, what: c.what, color: c.color, x: hd.x, y: hd.y });
    if (right) this._noProgress();   // tapping the right start again and again without sliding: help comes
    return 'nameTap';
  };
  P._offTap = function (x, y) {
    var hd = this.headScreen(this.rightPath.id);
    this._emit({ type: 'offTap', x: x, y: y, hx: hd.x, hy: hd.y });
    this._noProgress();
    return 'offTap';
  };
  /** A wrong path was traced a little: a mistake. The path wiggles (damped spring), its dots flash; the press is consumed. */
  P._wrong = function (q, p) {
    var cfg = this.cfg, s = this.stepInfo, rp = this.rightPath;
    this.misses++; this.stepMisses++; this.streak++; this._touch();
    this._noProgT = 0;   // playtest P2: a wrong try restarts the hint timer (the 2-miss rule gives the hint)
    q.wv += kickFor(cfg.wobPeak, cfg.wobOmega, cfg.wobZeta) * (this._crng.chance(0.5) ? 1 : -1);
    q.flash = 1;
    if (p) { p.kind = 'consumed'; DT.Trace.lift(rp.st); if (p.prog) { this._rollback(p.st0); p.prog = false; } }
    this._dropRest();
    this._mood('oops');
    var hd = this.headScreen(q.id);
    this._emit({ type: 'wrong', id: q.id, got: { nameKind: q.nameKind, nameValue: q.nameValue }, want: { nameKind: s.nameKind, nameValue: s.nameValue },
      what: q.what, color: q.color, streak: this.streak, misses: this.misses, x: hd.x, y: hd.y });
    if (this.stepMisses >= cfg.assistAfterMisses) this._magicOn();
    else if (this.stepMisses >= cfg.hintAfterMisses) this._autoHint(false);
  };
  P._assistAfterNoProg = function () { return this.age <= this.cfg.assistMaxAge ? this.cfg.assistAfterNoProg : this.cfg.assistAfterNoProgOld; };
  /** offTap / offPath / a tap on the right start: the 2nd shows the path hint, the 4th (ages ≤ 4) / 6th turns on magic rain. */
  P._noProgress = function () {
    this._noProg++;
    if (!this._magic && this._noProg >= this._assistAfterNoProg()) this._magicOn();
    else if (this._noProg >= this.cfg.hintAfterNoProg) this._autoHint(false);
  };
  P._magicOn = function () {
    if (this._magic || !this.interactive) return;
    this._magic = true;
    var hd = this.headScreen(this.rightPath.id);
    this._emit({ type: 'assist', magic: true, x: hd.x, y: hd.y });
    this._mood('point', 1.2);
  };
  P._pokeBon = function () {
    var a = this.prompt(), N = this.layout.bon;
    if (!a) return null;
    this._touch();
    this._mood('talk', 1.0);
    this._emit({ type: 'pokeBon', promptKey: a.promptKey, params: a.params, step: a.step, x: N.x, y: N.y - 0.7 * N.h });
    return 'pokeBon';
  };
  P._rollback = function (s0) {
    var rp = this.rightPath, st = rp.st;
    st.stroke = s0.stroke; st.done = s0.done; st.complete = s0.complete; st.total = s0.total; st.anchor = false;
    while (this._marks > 0 && st.total < this.cfg.progressMarks[this._marks - 1]) this._marks--;
    if (st.total <= 0) rp.state = 'idle';
    this._syncWater();
  };
  P._dollop = function () {
    var cfg = this.cfg, rp = this.rightPath;
    this._advance(Math.max(cfg.magicDollop, cfg.magicDollopFrac * rp.path.len));
    return rp.st.complete ? 'traceDone' : 'tracePause';
  };
  P._advance = function (d) {
    var rp = this.rightPath, st = rp.st, before = { stroke: st.stroke, done: st.done, total: st.total };
    DT.Trace.advance(rp.path, st, d, this.tol);
    this._afterProgress(before);
  };
  P._afterProgress = function (b) {
    var rp = this.rightPath, st = rp.st, cfg = this.cfg, n = rp.path.strokes.length, i;
    if (st.total <= b.total + 1e-9) return;
    this._lastProgT = this.time; this._noProgT = 0; this._sinceHints = 0; this._touch();
    if (this._press) this._press.prog = true;
    this.hintHand = null;
    rp.state = 'tracing';
    this._syncWater();
    this._growSprouts();
    var hp = this.headScreen(rp.id);
    for (i = b.stroke; i < Math.min(st.complete ? n - 1 : st.stroke, n - 1); i++) {
      var e = rp.path.strokes[i].pts[rp.path.strokes[i].pts.length - 1], ep = this.picToScreen(e[0], e[1]);
      this._emit({ type: 'strokeDone', i: i, n: n, x: ep.x, y: ep.y });
      this._mood('happy', 0.6);
    }
    while (this._marks < cfg.progressMarks.length && st.total >= cfg.progressMarks[this._marks] && !st.complete) {
      this._emit({ type: 'traceProgress', total: cfg.progressMarks[this._marks], x: hp.x, y: hp.y });
      this._marks++;
    }
    if (st.complete) this._traceDone();
  };
  /** Rebuild the water polylines of the right path from the tracker (finished strokes whole, the current one up to `done`). */
  P._syncWater = function () {
    var rp = this.rightPath, d = DT.Trace.drawn(rp.path, rp.st), hex = hexOf(rp.color);
    for (var k = 0; k < d.length; k++) {
      var wt = this.water[k];
      if (!wt) wt = this.water[k] = { id: rp.id, stroke: k, pts: [], hex: hex, wet: 1, alpha: 1 };
      wt.pts = d[k];
      if (d[k].length) wt.wet = 1;
    }
  };
  /** Sprouts pop beside the water every ≈ sproutEvery px (alternating sides). */
  P._growSprouts = function () {
    var cfg = this.cfg, rp = this.rightPath, L = rp.st.total * rp.path.len;
    while (L >= rp._sproutNext && this.sprouts.length < cfg.sproutMax) {
      var q = DT.Trace.along(rp.path, rp._sproutNext), side = this.sprouts.length % 2 ? -1 : 1, off = cfg.sproutOff * side;
      var sx = q.x - Math.sin(q.ang) * off, sy = q.y + Math.cos(q.ang) * off;
      sx = clamp(sx, 8, 592); sy = clamp(sy, 8, 392);
      this.sprouts.push({ x: sx, y: sy, rot: this._crng.float(-0.3, 0.3), grow: 0, _pgrow: 0, gv: 0, hex: null, bloomAt: -1, alpha: 1 });
      var sp = this.picToScreen(sx, sy);
      this._emit({ type: 'sprout', x: sp.x, y: sp.y });
      rp._sproutNext += cfg.sproutEvery;
    }
    if (this.sprouts.length >= cfg.sproutMax) rp._sproutNext = 1e9;
  };
  P._traceDone = function () {
    var s = this.stepInfo, rp = this.rightPath, hp = this.headScreen(rp.id);
    this._stepDone = true; this.hintHand = null; this.flowing = false;
    rp.state = 'done';
    if (this._press) this._press.kind = 'done';
    this._dropRest();
    this._mood('cheer', 1.2);
    this._emit({ type: 'traceDone', id: rp.id, what: s.what, value: s.nameValue, color: rp.color, magic: !!this._magic, x: hp.x, y: hp.y });
    this._startReward();
  };

  // ---------------------------------------------------------------- the raindrop head
  P._dropShow = function (x, y) {
    var D = this.drop, rp = this.rightPath;
    if (D.state === 'hidden') {
      var hd = DT.Trace.head(rp.path, rp.st);
      D.x = D._px = x !== undefined ? x : hd.x; D.y = D._py = y !== undefined ? y : hd.y; D.vx = D.vy = 0; D.s = Math.max(D.s, 0.2);
    }
    D.sv += kickFor(this.cfg.dropKick, this.cfg.dropPopOmega, this.cfg.dropPopZeta);
    D.state = 'trace';
  };
  P._dropRest = function () {
    var rp = this.rightPath, D = this.drop;
    D.state = rp && rp.st.total > 0 && !rp.st.complete && this.interactive ? 'head' : 'hidden';
  };
  P._stepDrop = function (h) {
    var D = this.drop, cfg = this.cfg, p = this._press, rp = this.rightPath, tx = D.x, ty = D.y;
    if (D.state === 'trace' && p && rp) {
      if (p.kind === 'magic') { var hd = DT.Trace.head(rp.path, rp.st); tx = hd.x; ty = hd.y; }
      else { var q = this.screenToPic(p.lx, p.ly); tx = clamp(q.x, -20, 620); ty = clamp(q.y, -20, 420); }
    } else if (D.state === 'head' && rp) { var hh = DT.Trace.head(rp.path, rp.st); tx = hh.x; ty = hh.y; }
    else if (D.state === 'trace' && !p) D.state = 'hidden';
    var ox = D.x, oy = D.y;
    D.vx += (cfg.dropOmega * cfg.dropOmega * (tx - D.x) - 2 * cfg.dropZeta * cfg.dropOmega * D.vx) * h;
    D.vy += (cfg.dropOmega * cfg.dropOmega * (ty - D.y) - 2 * cfg.dropZeta * cfg.dropOmega * D.vy) * h;
    D.x += D.vx * h; D.y += D.vy * h;
    var v = hyp(D.x - ox, D.y - oy) / h;
    if (v > 20) D.ang = Math.atan2(D.y - oy, D.x - ox);
    D.squash += (clamp(v * cfg.dropSquashPerV, 0, cfg.dropSquashMax) - D.squash) * Math.min(1, h * 14);
    spring(D, 's', 'sv', D.state === 'hidden' ? 0 : 1, cfg.dropPopOmega, cfg.dropPopZeta, h);
    if (D.state === 'hidden' && D.s < 0.02 && D.sv <= 0) { D.s = 0; D.sv = 0; }
    D.s = clamp(D.s, 0, 1.4);
  };

  // ---------------------------------------------------------------- rewards
  P._startReward = function () {
    var cfg = this.cfg, s = this.stepInfo, rp = this.rightPath, i, g = null, R = { kind: 'blossom', t: 0, T: cfg.blossomTime };
    this._setPhase('reward');
    for (i = 0; i < this.paths.length; i++) if (!this.paths[i].right) this.paths[i].state = 'out';
    for (i = 0; i < this.goals.length; i++) if (this.goals[i].pathId === rp.id) g = this.goals[i];
    // visual QA P2: count flowers never green (they would vanish among the green sprouts)
    var flowerHex = hexOf(rp.what === 'number' && s.count > 0 && s.flower === 'green' ? 'yellow' : s.flower), box = rp.path.box, cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2, c;
    for (i = 0; i < this.water.length; i++) this.water[i].wet = 1;
    if (g && g.kind === 'bud') {
      R = { kind: 'bud', t: 0, T: cfg.budTime, goal: g, at: { x: g.x, y: g.y - 0.75 * g.size } };
      c = this.picToScreen(g.x, g.y - 0.6 * g.size);
      this._emit({ type: 'bloom', what: 'bud', color: rp.color, x: c.x, y: c.y });
    } else if (g && g.kind === 'animal') {
      R = { kind: 'hop', t: 0, T: cfg.critterTime, goal: g, at: { x: g.x, y: g.y - 0.55 * g.size }, hopN: 0 };
      g.happy = true;
      c = this.picToScreen(g.x, g.y - 0.5 * g.size);
      this._emit({ type: 'critter', animal: g.animal, x: c.x, y: c.y });
    } else if (rp.what === 'shape') {
      var pd = { pathId: rp.id, shape: rp.spec.shape, pts: rp.path.strokes[0].pts, fill: 0, _pfill: 0, fv: 0, alpha: 1 };
      this.ponds.push(pd);
      R = { kind: 'pond', t: 0, T: cfg.pondTime, pond: pd, at: { x: rp.spec.cx, y: rp.spec.cy } };
      c = this.picToScreen(rp.spec.cx, rp.spec.cy);
      this._emit({ type: 'pond', shape: rp.spec.shape, x: c.x, y: c.y });
    } else if (s.count > 0) {
      var spots = DT.Content.countSpots(rp.spec, s.count);
      this.counts = spots.map(function (q, k) { return { i: q.i, x: q.x, y: q.y, size: q.size, hex: flowerHex, s: 0, _ps: 0, sv: 0, at: cfg.countDelay + k * cfg.countGap, popped: false, alpha: 1 }; });
      var last = spots[spots.length - 1];
      R = { kind: 'count', t: 0, T: cfg.countDelay + s.count * cfg.countGap + cfg.countTail, n: s.count, at: { x: last.x, y: last.y }, doneAt: cfg.countDelay + (s.count - 1) * cfg.countGap + 0.3, doneSent: false };
    } else {
      this.sprouts.forEach(function (sp, k) { sp.bloomAt = k * cfg.blossomStagger; });
      R = { kind: 'blossom', t: 0, T: Math.max(cfg.blossomTime, this.sprouts.length * cfg.blossomStagger + 0.5), at: { x: cx, y: cy } };
      c = this.picToScreen(cx, cy);
      this._emit({ type: 'bloom', what: 'sprouts', color: s.flower, x: c.x, y: c.y });
    }
    R.hex = flowerHex;
    this._rw = R;
  };
  P._stepReward = function (h) {
    var cfg = this.cfg, R = this._rw, i;
    if (!R) return;
    R.t += h;
    if (R.kind === 'count') {
      for (i = 0; i < this.counts.length; i++) {
        var c = this.counts[i];
        if (!c.popped && R.t >= c.at) {
          c.popped = true;
          var sp = this.picToScreen(c.x, c.y);
          this._emit({ type: 'count', i: c.i, n: R.n, x: sp.x, y: sp.y });
          this._mood('happy', 0.5);
        }
      }
      if (!R.doneSent && R.t >= R.doneAt) { R.doneSent = true; this._emit({ type: 'countDone', n: R.n }); this._mood('cheer', 1.0); }
    } else if (R.kind === 'hop') {
      var g = R.goal, H = cfg.hopTime + cfg.hopGap, k = Math.floor((R.t - cfg.hopAt) / H), u = (R.t - cfg.hopAt - k * H) / cfg.hopTime;
      if (R.t >= cfg.hopAt && k < cfg.hops && u <= 1) g.hop = hopY(cfg.hopH, u);
      else g.hop = 0;
      if (R.t >= cfg.hopAt && k > R.hopN - 1 && k <= cfg.hops) {   // a landing (each hop's end) → squash
        if (R.hopN > 0) g.sqv += kickFor(cfg.landSquash, cfg.squashOmega, cfg.squashZeta);
        R.hopN = k + 1;
      }
    } else if (R.kind === 'blossom') {
      for (i = 0; i < this.sprouts.length; i++) { var s = this.sprouts[i]; if (s.bloomAt >= 0 && R.t >= s.bloomAt && !s.hex) { s.hex = R.hex; s.gv += kickFor(0.25, cfg.sproutOmega, cfg.sproutZeta); } }
    }
    if (R.t >= R.T) this._startPlant();
  };

  // ---------------------------------------------------------------- plant: a flower flies to the flower box
  P._startPlant = function () {
    var cfg = this.cfg, R = this._rw, B = this.layout.border, slot = Math.min(this.planted.length, B.slots.length - 1), sl = B.slots[slot];
    var from = this.picToScreen(R.at.x, R.at.y), d = hyp(sl.x - from.x, sl.y - from.y);
    var T = clamp(cfg.plantFlyMin + d * cfg.plantFlyPerPx, cfg.plantFlyMin, cfg.plantFlyMax);
    this._setPhase('plant');
    this.flyer = { x: from.x, y: from.y, _px: from.x, _py: from.y, x0: from.x, y0: from.y, slot: slot, hex: R.hex, size0: cfg.plantStart * this.layout.bed.s, size: cfg.plantStart * this.layout.bed.s,
      rot: 0, t: 0, T: T, A: cfg.plantArc + cfg.plantArcPerPx * d, spin: (sl.x >= from.x ? 1 : -1) * cfg.plantSpin };
    this._plantHold = -1;
    this._emit({ type: 'fly', hex: R.hex, slot: slot, x: from.x, y: from.y, tx: sl.x, ty: sl.y });
  };
  P._stepFlyer = function (h) {
    var f = this.flyer;
    if (!f) return;
    var B = this.layout.border, sl = B.slots[f.slot] || B.slots[0];
    f.t += h;
    var u = clamp(f.t / f.T, 0, 1);
    f.x = lerp(f.x0, sl.x, u);
    f.y = arcY(ballistic(f.y0, sl.y, f.A), f.y0, u);   // the target is re-read every step (rotation-safe)
    f.size = lerp(f.size0, B.size, smooth(u));
    f.rot = f.spin * Math.sin(Math.PI * u);
    if (u >= 1) this._landFlyer();
  };
  P._landFlyer = function () {
    var f = this.flyer, cfg = this.cfg, B = this.layout.border;
    if (!f) return;
    var sl = B.slots[f.slot] || B.slots[0];
    this.flyer = null;
    this.planted.push({ slot: f.slot, hex: f.hex, s: 0.75, _ps: 0.75, sv: kickFor(0.35, 14, 0.4), sq: 0, sqv: kickFor(cfg.landSquash, cfg.squashOmega, cfg.squashZeta), sx: 1, sy: 1,
      sway: 0, bounce: 0, _pbounce: 0, wave: false, waveAt: 0 });
    this.flowers++;
    this.gallery.push(f.hex);
    this._emit({ type: 'plant', slot: f.slot, n: this.planted.length, hex: f.hex, x: sl.x, y: sl.y });
    this._plantHold = cfg.plantHold;
  };
  P._stepPlanted = function (h) {
    var cfg = this.cfg;
    for (var i = 0; i < this.planted.length; i++) {
      var q = this.planted[i];
      spring(q, 's', 'sv', 1, 14, 0.4, h);
      spring(q, 'sq', 'sqv', 0, cfg.squashOmega, cfg.squashZeta, h);
      q.sx = 1 + 0.6 * q.sq; q.sy = 1 - q.sq;
      q.sway = 0.06 * Math.sin(1.3 * this.time + 1.7 * q.slot);
      if (q.wave) {   // the splash wave: each flower hops after its delay (a little constant-gravity hop)
        q.waveAt += h;
        var u = q.waveAt / cfg.waveTime;
        q.bounce = u > 0 ? hopY(cfg.waveH, u) : 0;
        if (u >= 1) { q.wave = false; q.bounce = 0; q.sqv += kickFor(0.12, cfg.squashOmega, cfg.squashZeta); }
      }
    }
  };

  // ---------------------------------------------------------------- clear / splash / round end
  P._afterPlant = function () {
    var last = this.step >= this.cur.steps.length - 1;
    this._emit({ type: 'stepDone', step: this.step, steps: this.cur.steps.length, last: last });
    if (last) this._startSplash();
    else { this._setPhase('clear'); }
  };
  P._stepClear = function (h, T) {
    var k = Math.max(0, 1 - this.phaseTime / T), i;
    for (i = 0; i < this.water.length; i++) this.water[i].alpha = Math.min(this.water[i].alpha, k);
    for (i = 0; i < this.sprouts.length; i++) this.sprouts[i].alpha = Math.min(this.sprouts[i].alpha, k);
    for (i = 0; i < this.goals.length; i++) this.goals[i].alpha = Math.min(this.goals[i].alpha, k);
    for (i = 0; i < this.ponds.length; i++) this.ponds[i].alpha = Math.min(this.ponds[i].alpha, k);
    for (i = 0; i < this.counts.length; i++) this.counts[i].alpha = Math.min(this.counts[i].alpha, k);
    for (i = 0; i < this.paths.length; i++) { this.paths[i].alpha = Math.min(this.paths[i].alpha, k); if (this.paths[i].right) this.paths[i].state = 'out'; }
    if (this.picture) this.picture.pop = Math.min(this.picture.pop, k);
  };
  /** The round-end loop-the-loop (DESIGN §0.2 'loop'): wait until Bon sits on his rock (≤ loopWait s, then snap), crouch,
   *  climb (Hermite) to the bottom of a vertical circle (r bonLoopR, centred ≈ bonLoopUp above the perch), one loop in
   *  bonLoopTime (slower over the top: θ = 2πu + loopEase·sin 2πu), `splash` at the TOP (x, y = the firework point above
   *  the loop) + the lantern wave, descend (Hermite) and land with a squash; the round ends loopTail s later. */
  P._startSplash = function () {
    this._setPhase('splash');
    this._splash = { t: 0, wait: 0, started: false, flew: false, top: false, landed: false };
  };
  P._loopTimes = function () {
    var c = this.cfg, t1 = c.loopCrouch, t2 = t1 + c.loopClimb, t3 = t2 + c.bonLoopTime, t4 = t3 + c.loopDescend;
    return { t1: t1, t2: t2, t3: t3, t4: t4, t5: t4 + c.loopTail, top: t2 + 0.5 * c.bonLoopTime };
  };
  /** Loop geometry from the current layout: centre (cx, cy), radius r, the firework point (fx, fy), the perch P. */
  P._loopGeo = function () {
    var cfg = this.cfg, L = this.layout, F = this.bon.fly, Pp = this._perch(), H = F.h, ins = L.ins;
    var r = Math.max(cfg.bonLoopR, cfg.bonLoopHK * H);   // visual P2-2: a loop bigger than Bon himself
    var cx = clamp(Pp.x + 0.3 * r, ins.left + r + 0.6 * H, L.W - ins.right - r - 0.6 * H);
    var top = this._boxTop(cx - r - 0.6 * H, cx + r + 0.6 * H);   // never under the DOM bubble / HUD (P2-3)
    var cy = Math.max(Pp.y - Math.max(cfg.bonLoopUp, r + cfg.bonLoopUpHK * H), top + r + 0.6 * H);
    var fp = this._firePoint(cx, cy - r - cfg.loopFireUp * H);
    return { P: Pp, cx: cx, cy: cy, r: r, fx: fp.x, fy: fp.y };
  };
  /** The loop's firework point: (x, y) unless that is on the map (+ its frame + fireMargin) — then the nearest free spot above the
   *  map (the band between the DOM boxes and the map's top) or beside it; always inside the safe area (visual P2-2). */
  P._firePoint = function (x, y) {
    var cfg = this.cfg, L = this.layout, ins = L.ins, T = L.bed, m = L.frame + cfg.fireMargin, g = cfg.fireGap;
    var X0 = ins.left + g, X1 = L.W - ins.right - g, Y1 = L.groundY - g;
    var bx0 = T.x - m, by0 = T.y - m, bx1 = T.x + T.w + m, by1 = T.y + T.h + m;
    function safe(p) { return { x: clamp(p.x, X0, X1), y: clamp(p.y, ins.top + g, Y1) }; }
    x = clamp(x, X0, X1); y = Math.max(y, this._boxTop(x - g, x + g) + g);   // never under the DOM bubble / HUD
    if (!(x > bx0 && x < bx1 && y > by0 && y < by1)) return safe({ x: x, y: y });
    var c = [], ax = clamp(x, X0, X1), top = this._boxTop(ax - g, ax + g);
    if (by0 - top >= 2 * g) c.push({ x: ax, y: Math.max(top + g, (top + by0) / 2) });   // the free sky above the map
    if (bx0 - X0 >= g) c.push({ x: (X0 + bx0) / 2, y: y });   // left of the map
    if (X1 - bx1 >= g) c.push({ x: (bx1 + X1) / 2, y: y });   // right of the map
    var best = null, bd = 1e18;
    for (var i = 0; i < c.length; i++) { var d = hyp(c[i].x - x, c[i].y - y); if (d < bd) { bd = d; best = c[i]; } }
    // no free band (iPad portrait: the bubble sits just above the map): on the map's top edge, never under the bubble
    return safe(best || { x: ax, y: Math.max(top + g, by0 - g) });
  };
  function hermite(p0, v0, p1, v1, T, u) {
    var u2 = u * u, u3 = u2 * u, a = 2 * u3 - 3 * u2 + 1, b = u3 - 2 * u2 + u, c = -2 * u3 + 3 * u2, d = u3 - u2;
    return { x: a * p0.x + b * T * v0.x + c * p1.x + d * T * v1.x, y: a * p0.y + b * T * v0.y + c * p1.y + d * T * v1.y };
  }
  P._loopPos = function (S, h) {
    var cfg = this.cfg, F = this.bon.fly, G = this._loopGeo(), K = this._loopTimes(), tau = S.t - K.t1, k = cfg.loopEase;
    var B = { x: G.cx, y: G.cy + G.r }, vL = G.r * TAU * (1 + k) / cfg.bonLoopTime, pos, tilt, ox = F.x, oy = F.y;
    if (tau < cfg.loopClimb) {
      pos = hermite(G.P, { x: 0, y: -cfg.loopClimbV }, B, { x: vL, y: 0 }, cfg.loopClimb, clamp(tau / cfg.loopClimb, 0, 1));
      tilt = null;
    } else if (tau < cfg.loopClimb + cfg.bonLoopTime) {
      var u = (tau - cfg.loopClimb) / cfg.bonLoopTime, th = TAU * u + k * Math.sin(TAU * u);
      pos = { x: G.cx + G.r * Math.sin(th), y: G.cy + G.r * Math.cos(th) };
      tilt = -th;   // heading: 0 (right) → −π (upside down at the top) → −2π
    } else {
      if (!S.wrapped) { S.wrapped = true; F.tilt += TAU; F._ptilt += TAU; }   // −2π ≡ 0: no visible jump
      pos = hermite(B, { x: vL, y: 0 }, G.P, { x: 0, y: cfg.loopLandV }, cfg.loopDescend, clamp((tau - cfg.loopClimb - cfg.bonLoopTime) / cfg.loopDescend, 0, 1));
      tilt = null;
    }
    var bd = this._flyBounds();
    F.x = clamp(pos.x, bd.x0, bd.x1); F.y = clamp(pos.y, bd.y0, bd.y1);
    F.vx = (F.x - ox) / h; F.vy = (F.y - oy) / h; F.dir = 1;
    if (tilt === null) tilt = 0.5 * Math.atan2(F.vy, Math.max(1e-6, Math.abs(F.vx)));   // half the pitch of the climb / dive
    F.tilt = tilt;
    F.flap = (F.flap + h * cfg.flapMax) % 1;
  };
  P._stepSplash = function (h) {
    var cfg = this.cfg, S = this._splash, m = this.bon, F = m.fly, i;
    if (!S.started) {
      if (F.state !== 'perch') { S.wait += h; if (S.wait < cfg.loopWait) return; this._flySnap(); }
      S.started = true;
      this._mood('splash', this._loopTimes().t4);
    }
    S.t += h;
    var K = this._loopTimes(), t = S.t;
    if (t < K.t1) { F.s = 0.12 * smooth(t / K.t1); F.sv = 0; }
    else if (!S.flew) { S.flew = true; F.s = 0; F.sv = 0; if (F.state === 'perch') this._flySet('loop'); }
    if (F.state === 'loop') this._loopPos(S, h);
    if (!S.top && t >= K.top) {
      S.top = true;
      var G = this._loopGeo();
      this._emit({ type: 'splash', x: G.fx, y: G.fy });
      for (i = 0; i < this.planted.length; i++) { this.planted[i].wave = true; this.planted[i].waveAt = -i * cfg.waveDelay; }
    }
    if (!S.landed && t >= K.t4) {
      S.landed = true;
      if (F.state === 'loop') { this._flyLand(); this._mood('cheer', 1.0); }
    }
    if (t >= K.t5) this._finishRound();
  };
  P._finishRound = function () {
    if (this.state !== 'round') return;
    var st = this._starsFor(this.misses);
    this.roundStars = st; this.stars += st; this.levelStars += st;
    this._emit({ type: 'roundDone', round: this.round, stars: st, misses: this.misses });
    this._setState('roundDone'); this.phase = 'clear'; this.phaseTime = 0;
    if (this._press) this._endPress(true);
    this.hintHand = null;
  };
  P._starsFor = function (m) { return m <= 0 ? 3 : m === 1 ? 2 : 1; };
  P._nextRound = function () {
    var cfg = this.cfg;
    this._clearRound(); this.cur = null;
    this.round++;
    var el = this.time - this.levelStartTime, long = (this.round >= cfg.chapterMinRounds && el > cfg.chapterTimeLimit) || (cfg.chapterHardLimit > 0 && this.round >= 2 && el > cfg.chapterHardLimit);
    if (this.round < this.roundsPerLevel && !long) this._beginRound();
    else { if (this.round < this.roundsPerLevel) this.roundsPerLevel = this.round; this._startTalk(); }
  };

  // ---------------------------------------------------------------- surprises
  P._tapButterfly = function () {
    var f = this.butterfly;
    this._touch();
    f.state = 'loop'; f.t = 0; f.lx = f.x; f.ly = f.y;
    this._emit({ type: 'butterflyTap', x: f.x, y: f.y });
  };
  P._tapMole = function () {
    var c = this.mole, cfg = this.cfg;
    this._touch();
    c.taps++; c.happy = true; c.happyT = cfg.moleHappyTime; c.peekT = cfg.moleHappyTime; c.nextPeek = this._crng.float(cfg.molePeek[0], cfg.molePeek[1]);
    c.pv += kickFor(0.25, cfg.moleOmega, cfg.moleZeta);
    this._emit({ type: 'moleTap', x: c.x, y: c.y - 0.6 * c.h, taps: c.taps });
  };
  P._stepSurprises = function (h) {
    var cfg = this.cfg, L = this.layout, f = this.butterfly, c = this.mole;
    if (this._flyNext >= 0 && this.phase !== 'in') {
      this._flyNext -= h;
      if (this._flyNext < 0 && !f) {
        var dir = this._crng.chance(0.5) ? 1 : -1, W2 = cfg.butterflySize;
        f = this.butterfly = { x: dir > 0 ? -W2 : L.W + W2, y: L.flyY, y0: L.flyY, _px: 0, _py: 0, dir: dir, state: 'fly', happy: false, t: 0, flap: 0, size: W2 };
        f._px = f.x; f._py = f.y;
        this._flyPasses++;
        this._emit({ type: 'butterfly', x: dir > 0 ? 0 : L.W, y: f.y, dir: dir });
      }
    }
    if (f) {
      f.t += h;
      if (f.state === 'loop') {
        var u = clamp(f.t / cfg.loopTime, 0, 1), th = TAU * smooth(u);
        f.x = f.lx + f.dir * cfg.loopR * Math.sin(th);
        f.y = f.ly - cfg.loopR * (1 - Math.cos(th));
        f.flap = 0.5 + 0.5 * Math.sin(TAU * cfg.butterflyFlapHz * 1.5 * f.t);
        if (u >= 1) { f.state = 'fly'; f.happy = true; f.t = 0; f.y0 = f.ly; }
      } else {
        var sp = f.happy ? cfg.butterflyHappySpeed : cfg.butterflySpeed;
        f.x += f.dir * sp * h;
        var beat = TAU * cfg.butterflyFlapHz * f.t;
        f.flap = 0.5 + 0.5 * Math.sin(beat);
        f.y = f.y0 + cfg.butterflyBob * Math.sin(TAU * 0.7 * f.t) - 3 * Math.sin(beat) - (f.happy ? 140 * Math.min(1, f.t) * Math.min(1, f.t) : 0);
        if ((f.dir > 0 && f.x > L.W + f.size) || (f.dir < 0 && f.x < -f.size)) {
          var again = !f.happy && this._flyPasses < cfg.butterflyPasses;
          this.butterfly = null;
          this._flyNext = again ? cfg.butterflyGap : -1;
        }
      }
    }
    if (c) {
      if (c.peekT > 0) c.peekT = Math.max(0, c.peekT - h);
      else {
        c.nextPeek -= h;
        if (c.nextPeek <= 0 && (this.phase === 'trace' || this.phase === 'reward')) {
          c.peekT = cfg.molePeekTime; c.nextPeek = this._crng.float(cfg.molePeek[0], cfg.molePeek[1]);
          this._emit({ type: 'mole', x: c.x, y: c.y - c.h });
        }
      }
      if (c.happyT > 0) { c.happyT = Math.max(0, c.happyT - h); if (!c.happyT) c.happy = false; }
      spring(c, 'peek', 'pv', c.peekT > 0 ? 1 : 0, cfg.moleOmega, cfg.moleZeta, h);
      c.peek = clamp(c.peek, -0.05, 1.25);
      c.glow = c.peekT > 0 ? 0 : 0.3 + 0.2 * Math.sin(TAU * 0.6 * this.time);
    }
  };

  // ---------------------------------------------------------------- help
  P.resetNudges = function () {
    this._idleT = 0; this._idleGap = this.cfg.idleTime; this._idleN = 0;
    this._talkAskT = 0; this._talkAsks = 0; this._noProgT = 0;
    if (this.talk) this.talk.glowAnswer = false;
  };
  P._autoHint = function (fromIdle) {
    if (this.hintHand || this.time - this._lastHintT < this.cfg.hintCooldown) return null;
    return this._doHint(fromIdle);
  };
  P._doHint = function (fromIdle) {
    if (!this.interactive) return null;
    var cfg = this.cfg, rp = this.rightPath;
    var H = { id: rp.id, x: 0, y: 0, x0: 0, y0: 0, t: 0, press: 0, alpha: 0, time: 0, T: cfg.pathHintTime, pts: null };
    this.hintHand = H; this._hintGeo();
    this._lastHintT = this.time; this._hintsStep++;
    this._mood('point', H.T);
    var ev = { type: 'hint', id: rp.id, x: H.x0, y: H.y0 };
    if (fromIdle) ev.idle = true;
    this._emit(ev);
    return { id: rp.id };
  };
  /** Manual hint (e.g. a tap on the bubble): the ghost hand slides along the right path. → {id} | null */
  P.hint = function () {
    if (!this.interactive) return null;
    if (this.hintHand) return { id: this.hintHand.id };
    return this._doHint(false);
  };
  P._hintGeo = function () {
    var H = this.hintHand, rp = this.rightPath;
    if (!H || !rp) { this.hintHand = null; return; }
    // the next 30 % of the current stroke (≥ 120 px) from the water head, screen px
    var st = rp.st, p = rp.path, si = Math.min(st.stroke, p.strokes.length - 1), len = p.strokes[si].len, a = st.done, b = Math.min(len, a + Math.max(120, this.cfg.pathHintFrac * len)), pts = [];
    for (var k = 0; k <= 16; k++) { var q = DT.Trace.pointAt(p, si, lerp(a, b, k / 16)), sp = this.picToScreen(q.x, q.y); pts.push([sp.x, sp.y]); }
    H.pts = pts; H.x0 = pts[0][0]; H.y0 = pts[0][1];
  };
  P._stepHint = function (h) {
    var H = this.hintHand, cfg = this.cfg;
    if (!H) return;
    H.time += h;
    if (H.time >= H.T || !this.interactive) { this.hintHand = null; return; }
    if (!H.pts || (this.time * 120 | 0) % 12 === 0) this._hintGeo();
    if (!this.hintHand) return;
    // press at the head (0.25 s), slide along the next part (1.2 s), lift (0.35 s)
    var cyc = cfg.pathHintCycle, u = (H.time % cyc) / cyc;
    var t1 = 0.14, t2 = 0.8, v = clamp((u - t1) / (t2 - t1), 0, 1), idx = smooth(v) * (H.pts.length - 1), i0 = Math.floor(idx), f = idx - i0, i1 = Math.min(H.pts.length - 1, i0 + 1);
    H.x = lerp(H.pts[i0][0], H.pts[i1][0], f); H.y = lerp(H.pts[i0][1], H.pts[i1][1], f);
    var press = u < t1 ? smooth(u / t1) : u < t2 ? 1 : 1 - smooth((u - t2) / (1 - t2));
    if (u >= t2) H.y -= 14 * smooth((u - t2) / (1 - t2));
    H.press = press; H.t = u;
    H.alpha = clamp(H.time / 0.25, 0, 1) * clamp((H.T - H.time) / 0.35, 0, 1);
  };
  /** Trace help: off the path > 0.6 s while pressing (after being on it) → offPath (≥ 3 s apart); 8 s without progress →
   *  the path hint; 20 s without progress after 2 hints → magic rain. */
  P._stepTraceHelp = function (h) {
    var cfg = this.cfg, p = this._press, rp = this.rightPath, st = rp.st;
    this._noProgT += h;
    if (this._touched && this._stepT >= cfg.assistStepTime && !this._magic) this._magicOn();
    if (this._hintsStep >= cfg.assistIdleHints && this._touched) {
      this._sinceHints += h;
      if (this._sinceHints >= cfg.assistIdle && !this._magic) this._magicOn();
    }
    if (p && p.kind === 'bed' && st.anchor && st.off && p.near && !this._magic) {
      this._offT += h;
      if (this._offT >= cfg.offPathTime && this.time - this._lastOffT >= cfg.offPathGap) {
        this._offT = 0; this._lastOffT = this.time; this._offN++; p.offPathed = true;
        var hd = this.headScreen(rp.id);
        this._emit({ type: 'offPath', n: this._offN, x: p.lx, y: p.ly, hx: hd.x, hy: hd.y });
        this._noProgress();
      }
    } else this._offT = 0;
    // playtest P2: before the first touch of a step wait longer (the prompt is still being spoken)
    if (this._noProgT >= (this._touched ? cfg.traceHintIdle : cfg.traceHintFirst)) { this._noProgT = 0; this._autoHint(!p); }
    this.flowing = !!(this.time - this._lastProgT < cfg.flowHold && !st.complete);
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
    var i, D = this.drop;
    D._px = D.x; D._py = D.y;
    for (i = 0; i < this.paths.length; i++) { var p = this.paths[i]; p._ppop = p.pop; p._pwob = p.wob; }
    for (i = 0; i < this.sprouts.length; i++) this.sprouts[i]._pgrow = this.sprouts[i].grow;
    for (i = 0; i < this.goals.length; i++) { var g = this.goals[i]; g._popen = g.open; g._phop = g.hop; g._ppop = g.pop; }
    for (i = 0; i < this.ponds.length; i++) this.ponds[i]._pfill = this.ponds[i].fill;
    for (i = 0; i < this.counts.length; i++) this.counts[i]._ps = this.counts[i].s;
    for (i = 0; i < this.planted.length; i++) { this.planted[i]._ps = this.planted[i].s; this.planted[i]._pbounce = this.planted[i].bounce; }
    if (this.flyer) { this.flyer._px = this.flyer.x; this.flyer._py = this.flyer.y; }
    if (this.butterfly) { this.butterfly._px = this.butterfly.x; this.butterfly._py = this.butterfly.y; }
    if (this.mole) this.mole._ppeek = this.mole.peek;
    if (this.picture) this.picture._ppop = this.picture.pop;
    this.bon._pjump = this.bon.jump;
    var F = this.bon.fly; F._px = F.x; F._py = F.y; F._ptilt = F.tilt;
  };
  P._step = function (h) {
    var cfg = this.cfg;
    this._twins();
    this.time += h; this.stateTime += h; this.phaseTime += h;
    switch (this.state) {
      case 'intro': if (this.stateTime >= cfg.introTime) this._beginRound(); break;
      case 'round': this._stepRound(h); break;
      case 'roundDone':
        this._stepClear(h, cfg.roundClearTime);
        if (this.butterfly) this.butterfly = null;
        if (this.stateTime >= cfg.roundClearTime) this._nextRound();
        break;
      case 'talk':
        if (this.talkAnswered) { if (this.stateTime >= cfg.talkAfterAnswer) this._levelDone(); break; }
        this._talkAskT += h;
        if (this._talkAsks < cfg.talkMaxAsks && this._talkAskT >= cfg.talkAskTime - 1e-9) {
          this._talkAskT = 0; this._talkAsks++;
          if (this._talkAsks >= cfg.talkGlowAfterAsks) this.talk.glowAnswer = true;
          this._emit({ type: 'talkAsk', talk: this.talk, n: this._talkAsks, glowAnswer: this.talk.glowAnswer });
        } else if (this._talkAsks >= cfg.talkMaxAsks && this._talkAskT >= cfg.talkGiveUp - 1e-9) this.talkAnswer(this.talk.answer, true);   // Bon answers herself
        break;
      case 'levelDone':
        if (this.stateTime >= cfg.levelDoneTime) {
          if (this.level < this.levels.length - 1) this.startLevel(this.level + 1);
          else {
            this._setState('sessionDone'); this.phase = null;
            this.lastTopics = this.levels.slice();
            this._emit({ type: 'sessionDone', stars: this.stars, flowers: this.flowers, gallery: this.gallery.slice() });
          }
        }
        break;
    }
    if (this.state === 'round' || this.state === 'roundDone') {
      this._stepPaths(h); this._stepDrop(h); this._stepBedThings(h); this._stepFlyer(h); this._stepSurprises(h); this._stepHint(h);
      for (var i = 0; i < this.water.length; i++) if (!this.flowing && this.phase === 'trace') this.water[i].wet = Math.max(cfg.wetRest, this.water[i].wet - h / cfg.wetDecay);
    }
    this._stepPlanted(h);
    var gT = this.state === 'round' && (this.phase === 'reward' || this.phase === 'splash') ? 1 : 0;
    this.bedGlow += (gT - this.bedGlow) * Math.min(1, h * 5);
    this._stepBon(h);
  };
  P._stepRound = function (h) {
    var cfg = this.cfg;
    switch (this.phase) {
      case 'in': this._stepIn(h); break;
      case 'trace': {
        this._stepT += h;
        if (this._stepDone) break;
        this._stepTraceHelp(h);
        if (!this._press) {
          this._idleT += h;
          if (this._idleT >= this._idleGap - 1e-9) {
            this._idleT = 0; this._idleGap = Math.min(cfg.idleMax, this._idleGap * cfg.idleBackoff); this._idleN++;
            this._mood('think');
            var a = this.prompt();
            this._emit({ type: 'idle', n: this._idleN, promptKey: a.promptKey, params: a.params, step: a.step });
            if (this._idleN >= cfg.idleHintFrom) this._autoHint(true);
          }
        }
        break;
      }
      case 'reward': this._stepReward(h); break;
      case 'plant':
        if (!this.flyer && this._plantHold >= 0) { this._plantHold -= h; if (this._plantHold <= 0) { this._plantHold = -1; this._afterPlant(); } }
        break;
      case 'clear':
        this._stepClear(h, cfg.stepClearTime);
        if (this.phaseTime >= cfg.stepClearTime) { this.step++; this._enterStep(); }
        break;
      case 'splash': this._stepSplash(h); break;
    }
  };
  P._stepPaths = function (h) {
    var cfg = this.cfg, H = this.hintHand;
    for (var i = 0; i < this.paths.length; i++) {
      var p = this.paths[i];
      spring(p, 'wob', 'wv', 0, cfg.wobOmega, cfg.wobZeta, h);
      if (p.flash > 0) p.flash = Math.max(0, p.flash - h / cfg.flashTime);
      var gT = H && H.id === p.id ? 1 : 0;
      p.glow += (gT - p.glow) * Math.min(1, h * (gT ? cfg.glowRate : cfg.glowRate / 2));
      if (p.state === 'out' && !p.right) { p.dim = Math.min(1, p.dim + h / (cfg.outTime * 0.5)); p.alpha = Math.min(p.alpha, Math.max(0, 1 - Math.max(0, this.phaseTime - cfg.outTime * 0.25) / cfg.outTime)); }
    }
  };
  P._stepBedThings = function (h) {
    var cfg = this.cfg, i, R = this._rw;
    for (i = 0; i < this.sprouts.length; i++) { var s = this.sprouts[i]; spring(s, 'grow', 'gv', 1, cfg.sproutOmega, cfg.sproutZeta, h); }
    for (i = 0; i < this.goals.length; i++) {
      var g = this.goals[i];
      if (g.kind === 'bud' && R && R.goal === g) spring(g, 'open', 'ov', 1, cfg.budOmega, cfg.budZeta, h);
      spring(g, 'sq', 'sqv', 0, cfg.squashOmega, cfg.squashZeta, h);
      g.sx = 1 + 0.6 * g.sq; g.sy = 1 - g.sq;
      if (!(R && R.goal === g && R.kind === 'hop' && this.phase === 'reward')) g.hop = 0;
    }
    for (i = 0; i < this.ponds.length; i++) { var pd = this.ponds[i]; spring(pd, 'fill', 'fv', 1, cfg.pondOmega, cfg.pondZeta, h); pd.fill = clamp(pd.fill, 0, 1); }
    for (i = 0; i < this.counts.length; i++) { var c = this.counts[i]; if (c.popped) spring(c, 's', 'sv', 1, cfg.countOmega, cfg.countZeta, h); }
  };

  P._stepBon = function (h) {
    var m = this.bon, cfg = this.cfg, L = this.layout;
    m.x = L.bon.x; m.y = L.bon.y; m.h = L.bon.h; m.w = L.bon.w;
    m.jump = 0;   // the puddle jump is gone: the loop-the-loop is a flight (w.bon.fly)
    this._stepFly(h);
    m.squash = m.fly.state === 'perch' ? m.fly.s : 0;
    if (m.moodT > 0) { m.moodT -= h; if (m.moodT <= 0) { m.moodT = 0; m.mood = 'idle'; } }
    m.blinkT -= h;
    if (m.blink && m.blinkT <= 0) { m.blink = false; m.blinkT = this._crng.float(cfg.blink[0], cfg.blink[1]); }
    else if (!m.blink && m.blinkT <= 0) { m.blink = true; m.blinkT = cfg.blinkTime; }
    var tx = L.bed.x + L.bed.w / 2, D = this.drop;
    if (this.hintHand) tx = this.hintHand.x;
    else if (this.butterfly) tx = this.butterfly.x;
    else if (D.state !== 'hidden') tx = this.picToScreen(D.x, D.y).x;
    else if (this.flyer) tx = this.flyer.x;
    m.lookX += (tx - m.lookX) * Math.min(1, h * cfg.lookRate);
    m.look = clamp((m.lookX - m.x) / 500, -1, 1);
  };

  // ---------------------------------------------------------------- Bon's flight (DESIGN §0.2; screen px)
  /** Flying sprite height (screen px). */
  P._flyH = function () {
    var c = this.cfg; return Math.min(clamp(c.flyHK * this.layout.bon.h, c.flyHMin, c.flyHMax), c.flyBedK > 0 ? c.flyBedK * this.layout.bed.w : 1e9);
  };
  /** The perch: Bon's body centre when he sits on his rock. */
  P._perch = function () { var N = this.layout.bon; return { x: N.x, y: N.y - this.cfg.perchK * N.h }; };
  /** Where the flying body centre may be (inside the safe area, above the ground). */
  /** Where the flying body centre may be (inside the safe area, above the ground). With x given, y0 also stays below the DOM
   *  bubble / HUD / keep boxes whose x range overlaps the body at x (visual P2-3); ySafe = the safe-area top only. */
  P._flyBounds = function (x, x1) {
    var L = this.layout, ins = L.ins, H = this.bon.fly.h, e = this.cfg.flyEdge * H, y1 = L.groundY - this.cfg.flyFloor * H, ys = ins.top + e;
    var b = { x0: ins.left + e, x1: L.W - ins.right - e, y0: ys, ySafe: ys, y1: y1 };
    if (x !== undefined) b.y0 = Math.min(y1, this._boxTop(x - e, (x1 !== undefined ? x1 : x) + e) + e);
    return b;
  };
  /** The lowest bottom of the DOM boxes (bubble, HUD, keep boxes) over the screen x range [a, b], or the safe top. */
  P._boxTop = function (a, b) {
    var L = this.layout, y = L.ins.top;
    for (var i = 0; i < L.keep.length; i++) { var K = L.keep[i]; if (b > K.x && a < K.x + K.w) y = Math.max(y, K.y + K.h); }
    return y;
  };
  /** Bon's mouth (screen px) for the sparkle breath: (0.30·h forward, 0.12·h down) from the body centre, rotated by tilt,
   *  mirrored by dir. The renderer may use the sprite's own mouth point instead. */
  P.bonMouth = function () {
    var F = this.bon.fly, c = Math.cos(F.tilt), s = Math.sin(F.tilt), lx = F.dir * 0.30 * F.h, ly = 0.12 * F.h;
    return { x: F.x + c * lx - s * ly, y: F.y + s * lx + c * ly };
  };
  P._flySet = function (st) {
    var F = this.bon.fly;
    if (F.state === st) return;
    F.state = st; F.t = 0;
    this._emit({ type: 'bonFly', state: st, x: F.x, y: F.y });
  };
  /** Bon is on his rock at once (rotation moved the rock, a long wait before the loop). */
  P._flySnap = function () {
    var F = this.bon.fly, Pp = this._perch();
    F.x = F._px = Pp.x; F.y = F._py = Pp.y; F.vx = F.vy = 0; F.tilt = F._ptilt = 0; F.dir = 1; F._homeAt = -1; F._home = null;
    this._flySet('perch');
  };
  P._flyLand = function () {
    var F = this.bon.fly, Pp = this._perch(), cfg = this.cfg;
    F.x = Pp.x; F.y = Pp.y; F.vx = F.vy = 0; F.dir = 1; F._homeAt = -1; F._home = null;
    F.sv += kickFor(cfg.flyLandSquash, cfg.squashOmega, cfg.squashZeta);
    this._flySet('perch');
  };
  /** Fly back to the rock now (snap = teleport). Pause / Talk / a new round / resize call this. */
  P.bonHome = function (snap) {
    var F = this.bon.fly;
    if (F.state === 'perch') return;
    if (snap) { this._flySnap(); return; }
    if (F.state === 'home') return;
    var Pp = this._perch(), c9 = this.cfg, dH = hyp(Pp.x - F.x, Pp.y - F.y);
    F._home = { x0: F.x, y0: F.y, B: ballistic(F.y, Pp.y, c9.homeArc), T: c9.homeV > 0 ? clamp(dH / c9.homeV, c9.homeTime, c9.homeTimeMax || c9.homeTime) : c9.homeTime };
    F._homeAt = -1;
    if (Math.abs(Pp.x - F.x) > 10) F.dir = Pp.x > F.x ? 1 : -1;
    this._flySet('home');
  };
  /** traceStart: take off from the rock (or, already airborne, ride at once). Never blocks input. */
  P._flyStart = function () {
    var F = this.bon.fly, cfg = this.cfg;
    F._homeAt = -1;
    if (F.state === 'perch') {
      var hd = this.drop, tg = this.picToScreen(hd.x, hd.y), sx = tg.x >= F.x ? 1 : -1;
      F.vx = sx * cfg.takeoffVx; F.vy = -cfg.takeoffVy; F.dir = sx;
      this._flySet('takeoff');
    } else if (F.state === 'home' || F.state === 'hover') { F._home = null; this._flySet('ride'); }
  };
  P._flyTracing = function () {
    var p = this._press;
    return !!(this.interactive && p && p.started && (p.kind === 'bed' || p.kind === 'magic') && this.drop.state === 'trace');
  };
  /** The spring target while riding / hovering (screen px, clamped to the flight bounds). */
  P._flyTarget = function (ride, h) {
    var F = this.bon.fly, cfg = this.cfg, H = F.h, D = this.drop, tx, ty;
    if (ride) {
      var dp = this.picToScreen(D.x, D.y), sp = hyp(D.vx, D.vy);
      if (sp > 30) { var k = 1 - Math.exp(-cfg.flyDirRate * h); F._dx += (D.vx / sp - F._dx) * k; F._dy += (D.vy / sp - F._dy) * k; }
      var n = hyp(F._dx, F._dy) || 1, dx = F._dx / n, dy = F._dy / n;
      var up = Math.max(0, -dy);   // R1 climbing: never sit ON the route above the spark — slide back-and-aside instead of down
      tx = dp.x - cfg.flyBehind * H * dx - (cfg.flySide || 0) * H * up * F.dir;
      ty = dp.y - cfg.flyUp * H - 0.5 * cfg.flyBehind * H * Math.max(0, dy);
      F._tx = dp.x; F._ty = dp.y;
    } else {
      var rp = this.rightPath;
      if (rp && this.paths.length && rp.state !== 'out') { var hs = this.headScreen(rp.id); F._tx = hs.x; F._ty = hs.y; }
      else if (!F._tx && !F._ty) { F._tx = F.x; F._ty = F.y + cfg.flyUp * H; }
      tx = F._tx; ty = F._ty - cfg.flyUp * H + cfg.hoverBob * Math.sin(TAU * cfg.hoverBobHz * F.t);
    }
    var bx = this._flyBounds(), cx = clamp(tx, bx.x0, bx.x1), bd = this._flyBounds(cx);
    if (ride && ty < bd.y0 && bd.y0 > bd.ySafe) {   // no room above under the DOM bubble / HUD: fly beside the spark, behind it (P2-3)
      var dd = Math.min(1, (bd.y0 - ty) / (cfg.flyUp * H));
      cx = clamp(tx - F.dir * dd * cfg.flyBesideK * H, bx.x0, bx.x1); bd = this._flyBounds(cx);
    }
    return { x: cx, y: clamp(ty, bd.y0, bd.y1) };
  };
  P._flySpring = function (tg, h, gain) {
    var F = this.bon.fly, cfg = this.cfg, k = cfg.flyK * gain, c = 2 * cfg.flyZeta * Math.sqrt(cfg.flyK);
    F.vx += (k * (tg.x - F.x) - c * F.vx) * h;
    F.vy += (k * (tg.y - F.y) - c * F.vy) * h;
  };
  P._stepFly = function (h) {
    var F = this.bon.fly, cfg = this.cfg, B = this.bon.breath, st = F.state, tracing = this._flyTracing(), it = this.interactive, i;
    F.t += h;
    spring(F, 's', 'sv', 0, cfg.squashOmega, cfg.squashZeta, h);
    if (st === 'perch') {
      var Pp = this._perch();
      F.x = Pp.x; F.y = Pp.y; F.vx = F.vy = 0; F.dir = 1; F.flap = 0;
      F.tilt += (0 - F.tilt) * (1 - Math.exp(-cfg.flyTiltRate * h));
    } else if (st === 'loop') {
      // driven by _stepSplash
    } else {
      if (st === 'takeoff') {
        var u = clamp(F.t / cfg.takeoffTime, 0, 1);
        this._flySpring(this._flyTarget(true, h), h, u * u);
        F.vy += cfg.takeoffG * (1 - u) * h;
        if (F.t >= cfg.takeoffTime) this._flySet(tracing ? 'ride' : 'hover');
      } else if (st === 'ride' || st === 'hover') {
        if (st === 'ride' && !tracing) this._flySet('hover');
        else if (st === 'hover' && tracing) { F._homeAt = -1; this._flySet('ride'); }
        if (!it && F._homeAt < 0) F._homeAt = this.time + cfg.homeDelay;
        if (it && F.state === 'hover' && F._homeAt < 0) { var rq = this.rightPath; if (F.t >= (rq && rq.st.total > 0 ? cfg.hoverMax : cfg.hoverNoProg)) F._homeAt = this.time; }
        if (F._homeAt >= 0 && this.time >= F._homeAt - 1e-9) this.bonHome(false);
        else this._flySpring(this._flyTarget(F.state === 'ride', h), h, 1);
      }
      if (F.state === 'home' && F._home) {
        var Hm = F._home, P2 = this._perch(), uh = clamp(F.t / (Hm.T || cfg.homeTime), 0, 1), ox = F.x, oy = F.y;
        F.x = lerp(Hm.x0, P2.x, uh); F.y = arcY(Hm.B, Hm.y0, uh);
        F.vx = (F.x - ox) / h; F.vy = (F.y - oy) / h;
        if (uh >= 1) this._flyLand();
      } else if (F.state !== 'perch') {
        if (cfg.flyVMax > 0) { var vv = hyp(F.vx, F.vy); if (vv > cfg.flyVMax) { F.vx *= cfg.flyVMax / vv; F.vy *= cfg.flyVMax / vv; } }
        F.x += F.vx * h; F.y += F.vy * h;
      }
      if (F.state !== 'perch') {
        var bd = this._flyBounds();
        if (F.x < bd.x0) { F.x = bd.x0; F.vx = Math.max(0, F.vx); } else if (F.x > bd.x1) { F.x = bd.x1; F.vx = Math.min(0, F.vx); }
        bd = this._flyBounds(F.x);
        if (F.y < bd.ySafe) { F.y = bd.ySafe; F.vy = Math.max(0, F.vy); }
        if (F.y < bd.y0) {   // under the DOM bubble / HUD: home arcs are clamped, a riding body is eased out (no jump when he slides in sideways)
          if (F.state === 'home') F.y = bd.y0; else { F.y += (bd.y0 - F.y) * (1 - Math.exp(-cfg.flyBoxPush * h)); F.vy = Math.max(0, F.vy); }
        } else if (F.y > bd.y1 && F.state !== 'home') { F.y = bd.y1; F.vy = Math.min(0, F.vy); }
        var tT = clamp(F.vx / cfg.flyTiltV, -cfg.flyTiltMax, cfg.flyTiltMax);
        F.tilt += (tT - F.tilt) * (1 - Math.exp(-cfg.flyTiltRate * h));
        if (F.vx > cfg.flyFaceV) F.dir = 1; else if (F.vx < -cfg.flyFaceV) F.dir = -1;
        var hz = F.state === 'hover' ? cfg.flapHover : Math.min(cfg.flapMax, cfg.flapBase + hyp(F.vx, F.vy) * cfg.flapPerV);
        F.flap = (F.flap + h * hz) % 1;
      }
    }
    // the sparkle breath: on while riding; mouth → the spark at the trail end
    var on = F.state === 'ride' && this.drop.state === 'trace' ? 1 : 0;
    B.on += (on - B.on) * (1 - Math.exp(-cfg.breathRate * h));
    if (B.on < 1e-3 && !on) B.on = 0;
    var mo = this.bonMouth(); B.x0 = mo.x; B.y0 = mo.y;
    if (this.drop.state !== 'hidden') { var sp2 = this.picToScreen(this.drop.x, this.drop.y); B.x1 = sp2.x; B.y1 = sp2.y; }
    else if (!B.x1 && !B.y1) { B.x1 = mo.x; B.y1 = mo.y; }
    void i;
  };

  DT.World = World;
})(window.DT = window.DT || {});
