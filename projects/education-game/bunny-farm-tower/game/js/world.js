/* Momo's Farm Tower — BT.CONFIG + BT.World (headless, deterministic wooden-crate stacking on a farm; DESIGN §2, §5.2)
 *
 * ============================== CONVENTIONS ==============================
 *  Units: logical px (short side 720), seconds, radians, y DOWN, rot > 0 clockwise. Screen space = world space (no camera).
 *  update(dt) runs fixed sub-steps of cfg.step (1/120 s); at the START of every sub-step pieces / flying tower blocks / the
 *  bird / the hoist / Momo's hop store their _p* values, the tower stores _ptheta, the goal _pcarrotX/Y/_pcloudY.
 *  Render v = _v + (v − _v)·alpha (use the pose helpers: they interpolate).
 *
 *  BLOCK SIZE: layout.LW × layout.LH (= round(1.12·S) × round(0.80·S)); a small crate is 0.72× both (piece.bw × piece.bh).
 *    BT.BlockArt.drawBlock(ctx, block, LW·scale, LH·scale, opt) is called with the FULL size — BlockArt shrinks 'small' itself.
 *  PIECE (a choice crate): (x, y) = CENTRE; draw translate(x, y) · rotate(rot) · scale(sx, sy) · drawBlock(...) with
 *    globalAlpha = alpha. y already includes the bottom-anchored squash offset. glow 0..1 = hint halo.
 *    Draw order: w.drawOrder() (resting 2nd row → 1st row → hopping → the active piece on top, above the tower).
 *  TOWER: w.blockPose(i, alpha) → { x, y (centre), rot, sx, sy, alpha } of tower.blocks[i] (i = 0 bottom); draw like a
 *    piece. The stand (hay bale) top centre is (tower.x, tower.baseTop). Block i is rotated θ·(i+1)/n (the tower bends).
 *  BARN HOIST: layout.beam = {y (beam centre line), x0, x1}; w.hoistPose(alpha) → {x (trolley = rope top), y (rope top),
 *    hx, hy (rope end = top of the hook), rot (rope angle, same sign as piece.rot), ropeLen, open 0..1, phase, pieceId}.
 *    Draw: beam → trolley (rope leaves it at (x, y)) → rope line (x, y)–(hx, hy) → BlockArt.drawHook(ctx, LH/99, open) at
 *    (hx, hy) rotated rot → the hooked crate (it is a normal piece, state 'lift', z 4).
 *  GOAL: w.cloudPose(alpha) → {x, y (= the ride-cloud top, anchor (100, 30) of env/cloud_ride.svg), s, alpha, pulse} | null;
 *    w.carrotPose(alpha) → {x, y (= carrot bottom anchor (40, 86)), rot, sx, sy, alpha} | null (null once eaten: after 'munch').
 *  FLOWERS: w.flowerPose(j, alpha) → {x, y (flower BASE = anchor (24, 46) of flower.svg), rot, s (pop scale, overshoots), h, lit, out
 *    (turns into a butterfly and lifts off), alpha} for w.flowers[j]. Flower i hangs on block i's LEFT side.
 *  MOMO: (x, y) = FEET, height layout.momo.h (art 300×400, feet (150, 392)); w.momoJump(alpha) → {dx, dy, rot, sx, sy, state}
 *    = the SUPER HOP offsets (draw Momo at feet + (dx, dy), rotated rot about the feet, scaled sx/sy about the feet;
 *    state 'air' → momo_jump.svg).
 *  BIRD (robin): (bird.x, bird.y) = centre of bird.svg (≈ 96×80); flip = facing (+1 right, −1 left; the art faces LEFT, so
 *    mirror it when flip > 0); flap 0..1 → draw bird_up.svg when flap ≥ 0.5; rot = loop / lean with the sway; peck 0..1
 *    (render dips the bird forward by ≈ 0.35·peck rad; not included in rot).
 * ========================================================================
 */
(function (BT) {
  'use strict';

  var CONFIG = {
    // ---- timing / state machine (s)
    step: 1 / 120,             // fixed simulation sub-step (≤ 1/120 per DESIGN)
    maxFrame: 1.0,             // largest dt accepted per update() (speed mode passes big dt)
    roundsPerLevel: 4,         // towers per chapter
    chapterTimeLimit: 80,      // s since the chapter began: after ≥ chapterMinRounds towers go to Talk time once exceeded
    chapterMinRounds: 2,
    chapterBudget: 100,        // … and also when this chapter's pace (s per stacked block) says the next tower would end past 100 s
    introTime: 2.5,            // chapter banner + weather line (the 2.5 s weather crossfade)
    talkAfterAnswer: 1.6,
    talkRetryWait: 1.6, talkRetryAfter: 1.4,   // a wrong Talk answer: +1.6 s to tap the glowing right one; after that tap 1.4 s to the next chapter
    levelDoneTime: 1.8,
    talkAskTime: 12,           // s without an answer → talkAsk (re-ask), repeating
    talkGlowAfterAsks: 2,

    // ---- layout (DESIGN §2; px)
    shortSide: 720, minLong: 960, maxLong: 1600, tallRatio: 1.6,
    groundLand: 28, groundPort: 40,
    blockS: { 3: 124, 4: 124, 5: 110, 6: 110, 7: 110 }, blockMin: 92,   // item scale S
    layerW: 1.12, layerH: 0.80,               // shell blocks: LW = round(1.12·S), LH = round(0.80·S) (age 4: 139 × 99)
    topRoomLand: 150, topRoomPort: 364,       // the tallest tower top stays this far below ins.top (tall portrait: bubble bottom 234 + 12 + goalH 110 + 8)
    wideRatio: 1.9, topRoomWide: 116,         // phone landscape (W/H > 1.9): less sky → S 110 at ages 5–7
    baseDyPortShort: 90, topRoomPortShort: 272, momoDyPortShort: 40,   // QA P3-9: iPad portrait feet 11 px over the tray → 41 px clearance   // short portraits (iPad): bubble on the HUD row; sky = bubble bottom 142 + 12 + 110 + 8
    towerFracLand: 0.40, towerMinLand: 400, towerFracPort: 0.58,   // 0.40 / 400: room for 2–3 wide blocks right of the drop zone (iPad 4:3)
    baseDyLand: 96, baseDyPort: 150, baseExtra: 60,   // the stand is ≈ 98 px tall at baseW 221 → it stands on the ground in landscape
    dropPad: 60, dropBelow: 10, dropCatch: 40,   // dropCatch: the RELEASE test reaches 40 px further to each side (QA P2-3: 78–88 % of side misses were within 40 px); the layout keeps dropPad
    goalGap: 8, goalH: 110, cloudLift: 18,    // carrot bottom = goalY; the jellyfish bell top 18 px above it; carrot + bell ≈ 110 px
    momoXLand: 120, momoHLand: 330, momoHSmall: 300, momoSmallW: 1100, momoXPort: 110, momoDyPort: 70, momoHPort: 300,
    momoHalfW: 0.38, momoPad: 20,             // Momo's hit box: feet x ± 0.38·h, h tall (+ 20 px)
    slotGap: 34, slotEdge: 20,   // slotGap ≥ 2·hitPadX + 2: neighbouring hit boxes never overlap (narrow shell blocks)
    slotDropGap: 44, slotLift: 6, slotLiftPort: 8, row2Gap: 40, slotMaxGap: 70,
    bubbleX: 24, bubbleYLand: 18, bubbleMaxW: 560, bubbleHLand: 122, bubbleYPort: 110, bubbleHPort: 124,
    hudW: 160, hudH: 96,
    hitPadX: 16, hitFrac: 0.6, hitPad: 14,    // piece hit box: |dx| ≤ LW/2 + 16, |dy| ≤ 0.6·S + 14; the nearest centre wins

    // ---- motion (physics) — real gravity, wooden crates (Koko's numbers unless named)
    g: 2600,                   // px/s² gravity (falls, hops, bounces, deal, clear, Momo's super hop)
    gHome: 2600,               // ballistic arcs home (wrong bonk, missed drag)
    // BARN HOIST (DESIGN §5.2): trolley on the beam, hook on a rope; the hooked crate is a damped pendulum of length L
    //   φ'' = −(g/L)·sin φ + hoistCouple·(a/max(L, hoistLref))·cos φ − hoistDamp·φ',  a = hoistPushMax·tanh(a_trolley/hoistPushMax)
    //   (φ = piece.rot; φ > 0 → the crate swings LEFT, behind a trolley rolling right). The rope + hook have give: the crate
    // feels only part of the trolley's push, softly capped (a full-strength pendulum swings ≈ 1 rad on a 0.5 s run — far
    // too wild for a toddler's eye). Tuned: landscape peaks 0.15–0.25 rad (max 0.28), portrait runs are short → a gentle sway.
    beamPad: 40, beamGap: 6, beamGapBubble: 36, beamTopMin: 10, hoistAnchorDy: 34,   // rope top = beam.y + 34 (trolley art 80×60, rope leaves at (40, 52))
    hoistHook: 0.30, ropeRest: 26, ropeMin: 24, hoistClear: 30,   // hook length × LH (rope end → crate top); empty rope; shortest rope; crate bottom ≥ 30 px over the top
    hoistReach: [0.24, 0.42], hoistReachV: 4500,   // 'reach': trolley to the crate + hook down, T = clamp(min + max(|dx|, |dy|)/v)
    hoistReel: [0.30, 0.62], hoistReelV: 2600,     // 'reel': the rope shortens (ease-out) until the crate hangs at the drop height
    hoistTravel: [0.40, 0.80], hoistTravelV: 1700, hoistTrolleyA: 6000, hoistTravelDelay: 0.06,   // the trolley rolls (min-jerk) to dropPoint().x, starting just after lift-off
    hoistCouple: 0.75, hoistPushMax: 2500, hoistLref: 280, hoistDamp: 4.6, hoistMaxRot: 0.35, hookCouple: 0.2,
    hoistLetX: 4, hoistLetTh: 0.08, hoistMax: 1.6, hoistBack: 0.3, hookClose: 0.08, hookOpenTime: 0.12,
    trackOmega: 14, parkTime: 0.8,                 // trolley follows the live drop x (sway) after its run; parks over the tray between asks
    parkGoalHalfW: 80, parkClear: 50,              // … ≥ max(LW/2, 80) + 50 px off the tower axis: the trolley (±40) never hides the carrot + cloud (±75)
    dragOmega: 30, dragZeta: 0.8, dragLift: 1.08, liftOmega: 18, liftZeta: 0.6, grabClamp: 0.35,
    tiltK: 0.0007, tiltMax: 0.35, tiltOmega: 14, tiltZeta: 0.45,   // pendulum tilt while dragged (rad per px/s)
    tapMovePx: 24, tapTime: 0.35,   // a still press (< tapMovePx) is ALWAYS tap-to-send on a crate; tapTime only splits grab vs tap while held
    liftSend: 0.6,             // a drag let go ≥ 0.6·LH above its home slot (and above the ground) beside the tower → the hoist sends it
    stillMove: 10, stillTime: 6,
    fallKeepVx: 0.4, fallSteer: 14, landWithin: 0.18, fallRotRate: 8, fallLift: 30,   // landWithin × LW
    landSquash: 0.10, squashOmega: 22, squashZeta: 0.45, belowSquash: 0.04,   // wooden clonk: sy 0.90 → tiny overshoot → settled ≈ 0.3 s
    swayK: 26, swayC: 3.2, swayMax: 0.12,                    // Koko's tower: θ'' = −k·θ − c·ω + torque (0.81 Hz, ζ 0.31)
    swayBase: 0.02, swayOffset: 0.03, swayImpact: 0.03, swayPeakMax: 0.07, centreRate: 0.6,   // centreRate × LW per s
    swayRoom: 0.1,             // landing / bounce / carrot kicks never push the rocking amplitude past 0.1 rad (a landing right after the gust)
    breezeTorque: 0.33, breezeHz: [0.3, 0.19], breezeMix: [0.75, 0.25], breezeTau: 1.2,   // setBreeze (farm breeze): |θ| from it ≤ ≈ 0.015 rad
    restitution: 0.45, bounceKick: 260, bounceSpin: 7, bounceSway: 0.025, bounceApex: 6,
    homeApex: 50, tapApex: 22, homeBy: 2.4,
    dealStagger: 0.08, dealFallTime: 0.45, dealBounce: 0.28, dealDelay: 0.35, dealSettle: 0.08, nextDealDelay: 0.15,   // crates drop in from above, one little bounce
    // playtest P1-1 ask gate (ages ≤ askGateAges): the ask (question + tappable blocks) opens only once Momo is quiet
    // (world.speechBusy(), set by main), waiting at most askGateMax s; without the hook (headless, speed mode) no wait
    askGateMax: 2.5, askGateAges: 5,
    outTime: 0.35, outVx: [180, 320], outVy: -360,   // out: the unchosen crates hop away and fade
    dropAbove: 1.5,            // dropPoint = 1.5·LH above the tower top
    bobAmp: 2, bobHz: 0.7, wiggleAmp: 0.07, wiggleHz: 2.2,
    // goal: the golden carrot riding a little smiling cloud
    goalOmega: 7, goalZeta: 0.7, goalBob: 4, goalBobHz: 1.1, goalNear: 1.5, goalBump: 60, pulseHz: 0.9,   // float-in spring (≈ 4 % overshoot), bob ± 4 px

    // ---- tower done → clear
    carrotAt: 0.15, carrotHop: 320, carrotG: 2600, carrotSquash: 0.3, carrotOmega: 22, carrotZeta: 0.3, carrotKick: 0.012,
    cloudAway: 1.0, cloudUp: 340,   // the ride-cloud drifts up 340 px and fades in 1 s after the carrot hops off
    countAt: 0.65, countStep: 0.45,  // count i at countAt + (i − 1)·countStep (room for a spoken number)
    // the carrot sits at +min(0.28·LW, LW/2 − 32) on the top block (its 64 px stay on the top). Visual P2-1: flower i (art drawn
    // flowerH·LH = 79 px at age 4, ball 0.38·h ≈ 30 px ≈ 16 CSS px on iPhone portrait) hangs on block i's LEFT side, outside
    // the face (it never covers numerals / dots / pictures; the carrot and the count numerals are on the right): the ball centre
    // flowerOut·ball-radius outside the left edge, at the block's mid-height (flowerBallY = the art's ball centre above its base, × h)
    carrotOff: 0.28, carrotHalfW: 32, flowerH: 0.80, flowerOut: 0.55, flowerBallY: 0.29, flowerBallR: 0.19, flowerMaxBh: 1.0, popOmega: 18, popZeta: 0.4, litDelay: 0.1, litTime: 0.2,
    // SUPER HOP (after the last count + hopAfter): crouch → ballistic leap (g) to the apex beside the tower top, where Momo's
    // paws (art (230, 40) of momo_jump.svg = feet + (0.2·h, −0.88·h)) meet the carrot (it pops off the top to meet them:
    // 'toss', arriving exactly at the apex) → 'grabCarrot' → fall back to the feet anchor (vx reversed: a kick off the tower
    // side) → land squash → 'munch' → flowersOut → sprinkles → roundDone
    hopAfter: 0.3, hopCrouch: 0.25, hopCrouchSy: 0.85, hopSide: 60, hopAbove: 36, hopMin: 70, hopPawX: 0.2, hopPawY: 0.88,
    hopLean: 0.12, hopLandSy: 0.80, hopOmega: 16, hopZeta: 0.4, hopSettle: 0.45, carrotHeldDy: 30, munchAfter: 0.1,
    outAfter: 0.35, outTimeC: 1.2, sprinklesAfter: 0.3, roundDoneAfter: 0.4, doneMax: 9,
    // clear: crates hop off to the right top first on small ballistic arcs, land on the ground and slide out of view
    clearStagger: 0.1, clearTime: 0.95, clearVy: -520, clearSpin: [2, 4], clearSlide: 0.35, clearFade: 0.25, clearAfter: 0.1,

    // ---- help
    hintAfterMisses: 2, hintCooldown: 6, wrongLock: 1.3, hintTime: 4, hintStroke: 0.9, hintBob: 28,   // the ghost hand TAPS the piece (0.9 s per tap)
    idleTime: 12, idleBackoff: 1.5, idleMax: 30, idleHintFrom: 1,   // QA P3-3: gaps 12, 18, 27, 30, 30 (skill rule: back-off to 30 s)
    graceAssist: true, freeSlipFrom: 3, softTapHint: 3, tapAssist: true,   // freeSlipFrom 3 (QA P3-1): towers of ≥ 3 blocks forgive one slip
    fadeWrongAfter: 3,         // QA P1-1: from the 3rd wrong drop on one ask the wrong blocks puff away (_out) — only the right one is left

    // ---- surprise round: one per chapter, the type rotates per chapter from a random start per session
    surpriseRound: 1,
    surpriseTypes: ['breeze', 'bird'],
    gustAfter: 1.1, gustPeak: 0.1, gustDir: -1, holdDelay: 0.3, holdTime: 1.5, holdDamp: 3, holdStiff: 1.5, windDecay: 1.2,
    // the robin: flies in from the right, lands ON the top crate (feet on its top surface, left part), bobs and pecks; it
    // flutters aside while a crate is hoisted over / dropped onto the tower; leaves after birdStay or when tapped (loop)
    birdDelay: [0.3, 0.8], birdIn: 1.2, birdStay: 4, birdOut: 1.2, birdLoop: 1.4, birdLoopR: 46, birdR: 64,
    birdSpin: [0.3, 1.05], birdSitDx: -0.15, birdFeetDy: 34, birdPeck: [1.0, 2.2], birdAsideDx: 0.5, birdAsidePx: 56, birdAsideDy: 40,
    birdHoverDx: 0.5, birdHoverPx: 44,   // (layout: the landscape bubble stops short of the bird's aside spot)

    // ---- Momo
    moodTime: { happy: 0.9, cheer: 1.6, oops: 0.8, think: 1.4, talk: 1.0, hold: 1.5, blow: 1.2, jump: 1.0 }, lookRate: 6, blink: [2.2, 5], blinkTime: 0.13
  };
  BT.CONFIG = CONFIG;

  var TAU = Math.PI * 2;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hyp(x, y) { return Math.sqrt(x * x + y * y); }
  function smooth(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }
  function lerp(a, b, u) { return a + (b - a) * u; }
  function merge(a, b) { var o = {}, k; for (k in a) o[k] = a[k]; if (b) for (k in b) o[k] = b[k]; return o; }
  function sgn(v) { return v < 0 ? -1 : 1; }
  /** Initial velocity that makes a damped spring (from rest at 0) peak at `peak`. */
  function kickFor(peak, w, z) { var s = Math.sqrt(1 - z * z); return peak * w * Math.exp(z / s * Math.atan2(s, z)); }
  function keepBoxes(hk) {
    var a = Array.isArray(hk) ? hk : hk ? [hk] : [], out = [];
    for (var i = 0; i < a.length; i++) { var b = a[i]; if (b && b.w > 0 && b.h > 0) out.push({ x: +b.x, y: +b.y, w: +b.w, h: +b.h }); }
    return out;
  }
  /** Minimum-jerk position 0..1 (zero speed AND acceleration at both ends: smooth for the pendulum). */
  function mjerk(u) { u = clamp(u, 0, 1); return u * u * u * (10 - 15 * u + 6 * u * u); }
  function easeOut(u) { u = clamp(u, 0, 1); return 1 - (1 - u) * (1 - u) * (1 - u); }
  function insOf(ins) {
    return { top: +(ins && ins.top) || 0, right: +(ins && ins.right) || 0, bottom: +(ins && ins.bottom) || 0, left: +(ins && ins.left) || 0 };
  }

  /** DESIGN §2 short-side rule: CSS viewport → logical W×H. */
  function logicalSize(cssW, cssH, cfg) {
    cfg = cfg || CONFIG;
    var S = cfg.shortSide, aspect = cssW / Math.max(1, cssH);
    if (cssW >= cssH) return { W: clamp(Math.round(S * aspect), cfg.minLong, cfg.maxLong), H: S };
    return { W: S, H: clamp(Math.round(S / aspect), cfg.minLong, cfg.maxLong) };
  }

  /** The largest S ≤ S0 (≥ blockMin) with rows·round(layerH·S) ≤ budget. */
  function fitS(S0, budget, rows, cfg) {
    var S = Math.max(cfg.blockMin, Math.floor(Math.min(S0, budget / (rows * cfg.layerH))));
    while (S > cfg.blockMin && rows * Math.round(cfg.layerH * S) > budget) S--;
    return S;
  }

  /** DESIGN §2 layout. maxN = the most blocks a tower of this age has (S is fixed for the session). */
  function computeLayout(W, H, ins, cfg, age, maxN) {
    ins = insOf(ins);
    var portrait = H > W, tall = H / W > cfg.tallRatio;
    var groundY = H - ins.bottom - (portrait ? cfg.groundPort : cfg.groundLand);
    var S0 = cfg.blockS[age] || cfg.blockS[5], S, baseTop, tx, LH;
    if (portrait) {
      tx = cfg.towerFracPort * W;
      var bdy = tall ? cfg.baseDyPort : cfg.baseDyPortShort, room = tall ? cfg.topRoomPort : cfg.topRoomPortShort;
      // the tray row (LH) below the stand + maxN blocks on it fit under the top room
      S = fitS(S0, groundY - bdy - ins.top - room, maxN + 1, cfg);
      LH = Math.round(cfg.layerH * S);
      baseTop = groundY - LH - bdy;
    } else {
      tx = Math.max(ins.left + cfg.towerFracLand * (W - ins.left - ins.right), ins.left + cfg.towerMinLand);
      var wide = W / H > cfg.wideRatio;
      baseTop = groundY - cfg.baseDyLand;
      S = fitS(S0, baseTop - ins.top - (wide ? cfg.topRoomWide : cfg.topRoomLand), maxN, cfg);
      LH = Math.round(cfg.layerH * S);
    }
    var LW = Math.round(cfg.layerW * S);
    var tower = { x: tx, baseTop: baseTop, baseW: LW + cfg.baseExtra };
    var drop = { x0: tx - (LW / 2 + cfg.dropPad), x1: tx + LW / 2 + cfg.dropPad, y1: baseTop + cfg.dropBelow };
    var momo = portrait
      ? { x: ins.left + cfg.momoXPort, y: baseTop + (tall ? cfg.momoDyPort : cfg.momoDyPortShort), h: cfg.momoHPort }
      : { x: ins.left + cfg.momoXLand, y: groundY - 4, h: W < cfg.momoSmallW ? cfg.momoHSmall : cfg.momoHLand };
    var bx = ins.left + cfg.bubbleX;
    var bubble = portrait
      ? (tall ? { x: bx, y: ins.top + cfg.bubbleYPort, w: W - bx - ins.right - cfg.bubbleX, h: cfg.bubbleHPort }
              : { x: bx, y: ins.top + cfg.bubbleYLand, w: W - ins.right - cfg.hudW - 14 - bx, h: cfg.bubbleHPort })
      : { x: bx, y: ins.top + cfg.bubbleYLand, w: landBubbleW(), h: cfg.bubbleHLand };
    bubble.w = Math.max(0, bubble.w);
    // landscape (visual QA P2-4): the bubble runs up to the goal box's left edge (starfish + jellyfish, ±90 px, as in the
    // layout test) instead of the drop zone's; when even the tallest tower's goal box (goalH) stays below the bubble band
    // it runs on over the tower, stopping short of the bird's hover spot (right of the top) and of the HUD
    function landBubbleW() {
      var left = tx - 90 - 14 - bx;
      var goalTop = baseTop - maxN * Math.round(cfg.layerH * S) - cfg.goalGap - cfg.goalH;
      if (goalTop > ins.top + cfg.bubbleYLand + cfg.bubbleHLand + 16) {
        var right = Math.min(W - ins.right - cfg.hudW - 14, tx + cfg.birdHoverDx * LW + cfg.birdHoverPx - 84);
        return Math.min(Math.round(cfg.bubbleMaxW * 1.3), Math.max(left, right - bx));
      }
      return Math.min(cfg.bubbleMaxW, left);
    }
    var hud = { x: W - ins.right - cfg.hudW, y: 0, w: cfg.hudW + ins.right, h: ins.top + cfg.hudH };
    var L = {
      W: W, H: H, ins: ins, portrait: portrait, tall: tall, groundY: groundY, S: S, LW: LW, LH: LH, maxN: maxN, tower: tower, drop: drop,
      flowerH: Math.round(cfg.flowerH * LH), carrotOff: Math.round(Math.min(cfg.carrotOff * LW, LW / 2 - cfg.carrotHalfW)),
      momo: momo, bubble: bubble, hud: hud, goalH: cfg.goalH,
      safe: { x: ins.left, y: ins.top, w: W - ins.left - ins.right, h: H - ins.top - ins.bottom }
    };
    L.lulu = momo;   // deprecated alias (Lulu's name)
    setGoalY(L, cfg, maxN);
    L.slots = slotsFor(L, cfg, 3);
    L.beam = beamFor(L, cfg);
    return L;
  }
  /** DESIGN §2 hoist beam: just under the HUD (and under the speech bubble when the bubble spans the trolley's run), but
   *  high enough that a crate hanging on the shortest rope clears the tallest-but-one tower by hoistClear; never above
   *  ins.top + beamTopMin. x0 … x1 = the safe width minus beamPad. */
  function beamFor(L, cfg) {
    var ins = L.ins, B = L.bubble, LW = L.LW, LH = L.LH, lo = L.tower.x - LW / 2, hi = L.tower.x + LW / 2, i;
    for (i = 0; i < L.slots.length; i++) { lo = Math.min(lo, L.slots[i].x - LW / 2); hi = Math.max(hi, L.slots[i].x + LW / 2); }
    var over = B.w > 0 && B.x < hi && B.x + B.w > lo;
    // visual QA P2-1: in portrait the whole beam + trolley (≈ ±19 px) shows below a 2-line bubble (+16 px), never behind it
    var want = Math.max(L.hud.y + L.hud.h + cfg.beamGap, over ? B.y + B.h + (L.portrait ? cfg.beamGapBubble : cfg.beamGap) : 0);
    var maxY = L.tower.baseTop - (L.maxN - 1) * LH - cfg.hoistClear - LH - cfg.hoistHook * LH - cfg.ropeMin - cfg.hoistAnchorDy;
    var y = Math.max(Math.round(ins.top + cfg.beamTopMin), Math.floor(Math.min(want, maxY)));
    return { y: y, x0: ins.left + cfg.beamPad, x1: L.W - ins.right - cfg.beamPad, anchorY: y + cfg.hoistAnchorDy };
  }
  function goalYFor(L, cfg, n) { return L.tower.baseTop - n * L.LH - cfg.goalGap; }
  function setGoalY(L, cfg, n) { L.goalY = goalYFor(L, cfg, n); L.goal = { x: L.tower.x, y: L.goalY, cloudY: L.goalY - cfg.cloudLift }; }

  /** Flower offsets for a tower of n full blocks → [x…] (offset from each block's centre) with .h (drawn flower height), .y
   *  (the base offset below the block centre) and .r (the ball radius). Flower j hangs on block j's LEFT side (visual P2-1):
   *  ball centre x = −bw/2 − flowerOut·r (just outside the face, so it never covers the block's numeral / dots / picture; the
   *  carrot and the count numerals are on the right), ball centre y = the block's centre. */
  function flowerOffsets(n, LW, LH, cfg, bw, bh) {
    bw = bw || LW; bh = bh || LH;
    var h = Math.min(Math.round(cfg.flowerH * LH), Math.round(cfg.flowerMaxBh * bh)), r = cfg.flowerBallR * h, out = [];
    for (var j = 0; j < n; j++) out.push(-bw / 2 - cfg.flowerOut * r);
    out.h = h; out.y = cfg.flowerBallY * h; out.r = r;
    return out;
  }

  /** Resting centres of k choice blocks (full-size centres; a small block sits lower, bottom-aligned). */
  function slotsFor(L, cfg, k) {
    var LW = L.LW, LH = L.LH, ins = L.ins, out = [], a, b, yr;
    function row(m, y, r) {
      var gap = m > 1 ? Math.min(LW + cfg.slotMaxGap, (b - a) / (m - 1)) : 0, w = gap * (m - 1), c = (a + b) / 2;
      for (var j = 0; j < m; j++) out.push({ x: c - w / 2 + j * gap, y: y, row: r });
    }
    if (L.portrait) {   // one row across the width under the stand
      a = ins.left + LW / 2 + cfg.slotEdge; b = L.W - ins.right - LW / 2 - cfg.slotEdge;
      row(k, L.groundY - LH / 2 - cfg.slotLiftPort, 0);
      return out;
    }
    yr = L.groundY - LH / 2 - cfg.slotLift; a = L.drop.x1 + cfg.slotDropGap + LW / 2; b = L.W - ins.right - LW / 2 - cfg.slotEdge;
    var sp = LW + cfg.slotGap, fit = Math.max(1, Math.floor((b - a) / sp + 1e-9) + 1);
    if (k <= fit) row(k, yr, 0);
    else { row(fit, yr, 0); row(Math.min(fit, k - fit), yr - LH - cfg.row2Gap, 1); }
    return out;
  }

  // ------------------------------------------------------------------ World
  function World(opts) {
    opts = opts || {};
    this.cfg = merge(CONFIG, opts.config);
    this.seed = opts.seed !== undefined ? opts.seed : 1;
    this.rng = new BT.RNG(this.seed);
    this._crng = new BT.RNG((BT.RNG.hash(this.seed) ^ 0x51ed27) >>> 0);   // cosmetic randomness (spins, blinks, kicks)
    this.age = BT.Content.ageOf(opts.age !== undefined ? opts.age : 4);
    this.lang = opts.lang === 'vi' ? 'vi' : 'en';
    this._pendingAge = this.age; this._pendingLang = this.lang;
    this.state = 'menu'; this.phase = null;
    this.level = 0; this.levels = []; this.topic = null; this.weather = 0;
    this.round = 0; this.roundsPerLevel = this.cfg.roundsPerLevel;
    this.stars = 0; this.levelStars = 0; this.roundStars = 0; this.towers = 0;
    this.ask = 0; this.asks = 0; this.misses = 0; this.assists = 0; this.askMisses = 0; this.streak = 0;
    this.time = 0; this.stateTime = 0; this.phaseTime = 0; this.alpha = 0; this._acc = 0;
    this.cur = null; this.pieces = []; this.talk = null; this.talkAnswered = null; this.wind = 0;
    this.breeze = 0; this._breezeIn = 0; this.blowT = 0;
    this.hudKeep = opts.hudKeep || null; this.lastTopics = null; this.surprise = null; this._surpriseOff = 0;
    this.tower = { x: 0, baseTop: 0, blocks: [], theta: 0, _ptheta: 0, omega: 0, n: 0 };
    this.goal = null; this.flowers = []; this.bird = null; this.hintHand = null;
    this.momo = { x: 0, y: 0, mood: 'idle', moodT: 0, blinkT: 3, blink: false, look: 0, lookX: 0, lookY: 0 };
    this.momoHop = null;   // the SUPER HOP: { t, state 'crouch' | 'air' | 'land', dx, dy, rot, sx, sy, … } | null
    this.hoist = null;     // the barn hoist (created by setViewport)
    this.events = []; this.sessions = 0; this._idN = 0;
    this._idleN = 0; this._idleT = 0; this._idleGap = this.cfg.idleTime; this._lastHintT = -1e9; this.levelStartTime = 0;
    this._talkAskT = 0; this._talkAsks = 0; this._lockUntil = -1; this._press = null; this._softN = 0;
    this._vp = null; this.tapMoveMin = 0;
    this.setViewport(opts.width || 1280, opts.height || 720, opts.ins || null);
  }
  World.logicalSize = logicalSize;
  World.computeLayout = function (W, H, ins, cfg, age) {
    var c = merge(CONFIG, cfg), a = BT.Content.ageOf(age || 4);
    return computeLayout(W, H, ins, c, a, BT.Content.maxBlocks(a));
  };
  World.slotsFor = slotsFor;
  World.flowerOffsets = function (n, L, cfg) { return flowerOffsets(n, L.LW, L.LH, merge(CONFIG, cfg)); };   // → [x…] with .h (flower height px), .y, .r
  World.kickFor = kickFor;

  var P = World.prototype;
  Object.defineProperty(P, 'interactive', { get: function () { return this.state === 'round' && this.phase === 'ask'; } });
  Object.defineProperty(P, 'lulu', { get: function () { return this.momo; } });   // deprecated alias for older code
  P._emit = function (e) { this.events.push(e); };
  P.drainEvents = function () { var e = this.events; this.events = []; return e; };
  P.setAge = function (a) { this._pendingAge = BT.Content.ageOf(a); };
  P.setLang = function (l) { this._pendingLang = l === 'vi' ? 'vi' : 'en'; };
  /** Weather wind 0..1 (main passes weather.ambient.wind every frame): a gentle sinusoidal rocking of the tower (|θ| ≤ 0.02). */
  P.setBreeze = function (v) { this._breezeIn = clamp(+v || 0, 0, 1); };
  P.pieceById = function (id) { for (var i = 0; i < this.pieces.length; i++) if (this.pieces[i].id === id) return this.pieces[i]; return null; };
  P._setState = function (s) { this.state = s; this.stateTime = 0; };
  P._setPhase = function (p) { this.phase = p; this.phaseTime = 0; };
  P._mood = function (m, t) { this.momo.mood = m; this.momo.moodT = t || this.cfg.moodTime[m] || 1; };
  P.skipTalk = function () { if (this.state === 'talk') this._levelDone(); };
  P._askObj = function () { return this.cur && this.ask < this.cur.asks.length ? this.cur.asks[this.ask] : null; };
  P._rightPiece = function () {
    for (var i = 0; i < this.pieces.length; i++) { var p = this.pieces[i]; if (p.right && p.askIdx === this.ask && p.state !== 'out' && p.state !== 'gone') return p; }
    return null;
  };
  /** The current question {promptKey, params} (null before the first ask / outside a round). */
  P.prompt = function () {
    if (this.state !== 'round' || !this.cur || !this._asked || this.phase === 'done' || this._openAsk !== this.ask) return null;
    var a = this._askObj();
    return a ? { promptKey: a.promptKey, params: a.params } : null;
  };
  /** Id of the right piece of the current ask (null when no ask is open). */
  P.answerId = function () {
    if (this.state !== 'round' || !this._asked || (this.phase !== 'ask' && this.phase !== 'bounce' && this.phase !== 'drop')) return null;
    var p = this._rightPiece();
    return p ? p.id : null;
  };

  // ---------------------------------------------------------------- geometry
  P._hitHalf = function () { var L = this.layout, c = this.cfg; return { x: L.LW / 2 + c.hitPadX, y: c.hitFrac * L.S + c.hitPad }; };
  /** Hit box of a piece: {x, y (centre), w, h} logical px. */
  P.pieceHit = function (id) {
    var p = typeof id === 'object' ? id : this.pieceById(id);
    if (!p) return null;
    var h = this._hitHalf();
    return { x: p.x, y: p.y, w: 2 * h.x, h: 2 * h.y };
  };
  P._momoBox = function () { var Q = this.layout.momo, hw = this.cfg.momoHalfW * Q.h; return { l: Q.x - hw, t: Q.y - Q.h, r: Q.x + hw, b: Q.y }; };
  P.momoHit = function () { var b = this._momoBox(); return { x: (b.l + b.r) / 2, y: (b.t + b.b) / 2, w: b.r - b.l, h: b.b - b.t }; };
  P.luluHit = P.momoHit;   // deprecated alias
  /** Momo's lips in the blow frame (art (270, 140) of 300×400, feet (150, 392)). */
  P.momoMouth = function () { var Q = this.layout.momo, k = Q.h / 400; return { x: Q.x + 120 * k, y: Q.y - 252 * k }; };
  /** Top surface centre of the tower (stand top when empty) → {x, y, rot}. */
  P.towerTop = function (alpha) {
    var T = this.tower, live = this._liveCount();
    if (!live) return { x: T.x, y: T.baseTop, rot: 0 };
    var c = this._chain(alpha === undefined ? 1 : alpha), q = c[live - 1];
    return { x: q.tx, y: q.ty, rot: q.rot };
  };
  /** Logical point dropAbove·LH above the tower top (where a finger lets go of a block). */
  P.dropPoint = function () { var t = this.towerTop(); return { x: t.x, y: t.y - this.cfg.dropAbove * this.layout.LH }; };
  P._liveCount = function () { var b = this.tower.blocks, n = 0; while (n < b.length && !b[n].fly) n++; return n; };
  /** The bending chain of the stacked blocks: centre, rotation, top point of every non-flying block. */
  P._chain = function (alpha) {
    var T = this.tower, n = this._liveCount(), th = lerp(T._ptheta, T.theta, alpha), out = [];
    var ax = T.x, ay = T.baseTop;
    for (var i = 0; i < n; i++) {
      var b = T.blocks[i], r = th * (i + 1) / n, h = b.bh * b.sy, s = Math.sin(r), c = Math.cos(r);
      // centre = axis point + R(r)·(dx, −h/2); next axis point = axis + R(r)·(0, −h)
      var cx = ax + c * b.dx + s * h / 2, cy = ay + s * b.dx - c * h / 2;
      var nx = ax + s * h, ny = ay - c * h;
      out.push({ x: cx, y: cy, rot: r, tx: cx + s * h / 2, ty: cy - c * h / 2, h: h });
      ax = nx; ay = ny;
    }
    return out;
  };
  /** Pose of tower block i for render: {x, y (centre), rot, sx, sy, alpha}. */
  P.blockPose = function (i, alpha) {
    var b = this.tower.blocks[i];
    if (!b) return null;
    alpha = alpha === undefined ? this.alpha : alpha;
    if (b.fly) {
      var F = b.fly;
      return { x: lerp(F._px, F.x, alpha), y: lerp(F._py, F.y, alpha), rot: lerp(F._prot, F.rot, alpha), sx: 1, sy: 1, alpha: F.alpha };
    }
    var c = this._chain(alpha)[i];
    return { x: c.x, y: c.y, rot: c.rot, sx: b.sx, sy: b.sy, alpha: 1 };
  };
  /** A point (ox along the block, on its top surface − up) of the block that carries the carrot → {x, y, rot, alpha}. */
  P._onTop = function (ox, up, alpha) {
    var G = this.goal, T = this.tower, i = -1, k;
    for (k = 0; k < T.blocks.length; k++) if (G && T.blocks[k].id === G.onId) i = k;
    if (i < 0) return null;
    var b = T.blocks[i], p = this.blockPose(i, alpha), h = b.fly ? b.bh : b.bh * b.sy, s = Math.sin(p.rot), c = Math.cos(p.rot);
    var dy = -(h / 2 + up);
    return { x: p.x + c * ox - s * dy, y: p.y + s * ox + c * dy, rot: p.rot, alpha: p.alpha };
  };
  /** A point (ox, oy) in the frame of the tower block with this id (origin = its centre, y down) → {x, y, rot, alpha} | null. */
  P._onBlock = function (id, ox, oy, alpha) {
    var T = this.tower, i;
    for (i = 0; i < T.blocks.length; i++) if (T.blocks[i].id === id) break;
    if (i >= T.blocks.length) return null;
    var b = T.blocks[i], p = this.blockPose(i, alpha), k = b.fly ? 1 : b.sy, s = Math.sin(p.rot), c = Math.cos(p.rot);
    return { x: p.x + c * ox - s * oy * k, y: p.y + s * ox + c * oy * k, rot: p.rot, alpha: p.alpha };
  };
  /** The ride-cloud: {x, y (top anchor (100, 30) of env/cloud_ride.svg), s (scale), alpha, pulse 0..1} | null (gone once it drifted away). */
  P.cloudPose = function (alpha) {
    var G = this.goal;
    if (!G || G.cloudA <= 0) return null;
    alpha = alpha === undefined ? this.alpha : alpha;
    return { x: G.x, y: lerp(G._pcloudY, G.cloudY, alpha), s: G.cloudS, alpha: G.cloudA, pulse: G.pulse };
  };
  P.jellyPose = P.cloudPose;
  /** The carrot: {x, y (bottom anchor), rot, sx, sy, alpha} | null (null once eaten — after 'munch'). States: float (on the
   *  cloud) → drop → on (on the top crate) → toss (pops into Momo's paws) → held (in her paws, follows momoPaw()). */
  P.carrotPose = function (alpha) {
    var G = this.goal;
    if (!G) return null;
    alpha = alpha === undefined ? this.alpha : alpha;
    if (G.state === 'on') {
      var q = this._onTop(this.layout.carrotOff, 0, alpha);
      if (!q) return null;
      return { x: q.x, y: q.y, rot: q.rot, sx: G.csx, sy: G.csy, alpha: q.alpha };
    }
    return { x: lerp(G._pcarrotX, G.carrotX, alpha), y: lerp(G._pcarrotY, G.carrotY, alpha), rot: lerp(G._pcrot || 0, G.crot || 0, alpha), sx: G.csx, sy: G.csy, alpha: 1 };
  };
  /** The barn hoist for render: {x, y (rope top at the trolley), hx, hy (rope end = hook top), rot, ropeLen, open 0..1, phase, pieceId}. */
  P.hoistPose = function (alpha) {
    var Hs = this.hoist;
    if (!Hs) return null;
    alpha = alpha === undefined ? this.alpha : alpha;
    var x = lerp(Hs._px, Hs.x, alpha), r = lerp(Hs._prot, Hs.rot, alpha), L = lerp(Hs._prope, Hs.ropeLen, alpha);
    return { x: x, y: Hs.y, hx: x - L * Math.sin(r), hy: Hs.y + L * Math.cos(r), rot: r, ropeLen: L, open: Hs.hookOpen, phase: Hs.phase, pieceId: Hs.pieceId,
      beam: this.layout.beam };
  };
  /** Flower j: {x, y (base), rot, s (pop scale), lit, out, alpha} | null. */
  P.flowerPose = function (j, alpha) {
    var C = this.flowers[j];
    if (!C || C.pop <= 0.001) return null;
    if (C.free) return { x: C.free.x, y: C.free.y, rot: 0, s: C.pop, h: C.h, lit: C.lit, out: C.out, alpha: 1 };   // a butterfly: off its crate
    var q = this._onBlock(C.blockId, C.x, C.y, alpha === undefined ? this.alpha : alpha);
    if (!q) return null;
    return { x: q.x, y: q.y, rot: q.rot, s: C.pop, h: C.h, lit: C.lit, out: C.out, alpha: q.alpha };
  };
  /** Render order of the pieces: resting 2nd row, resting 1st row, moving, then the active (dragged / falling) one. */
  P.drawOrder = function () {
    return this.pieces.filter(function (p) { return p.state !== 'gone'; }).sort(function (a, b) { return a.z - b.z || a.slot - b.slot; });
  };
  /** Test hooks: the bird's tap circle {x, y, r} / position {x, y}, or null. */
  P.birdHit = function () { var B = this.bird; return B && (B.state === 'in' || B.state === 'sit') ? { x: B.x, y: B.y, r: this.cfg.birdR } : null; };
  P.birdPos = function () { return this.bird ? { x: this.bird.x, y: this.bird.y } : null; };

  /** What is under (x, y)? the bird, the nearest resting piece, Momo (+ 20 px). */
  P._hit = function (x, y) {
    var Be = this.bird, i;
    if (Be && (Be.state === 'in' || Be.state === 'sit') && hyp(x - Be.x, y - Be.y) <= this.cfg.birdR) return 'bird';
    var hh = this._hitHalf(), best = null, bd = 1e9;
    for (i = 0; i < this.pieces.length; i++) {
      var p = this.pieces[i];
      if (p.state !== 'rest' && p.state !== 'home' && p.state !== 'bounce' && p.state !== 'in') continue;
      if (Math.abs(x - p.x) > hh.x || Math.abs(y - p.y) > hh.y) continue;
      var d = hyp(x - p.x, y - p.y);
      if (d < bd) { bd = d; best = p; }
    }
    if (best) return best;
    var b = this._momoBox(), pad = this.cfg.momoPad;
    if (x >= b.l - pad && x <= b.r + pad && y >= b.t - pad && y <= b.b + pad) return 'momo';
    return null;
  };

  // ---------------------------------------------------------------- viewport
  P.setViewport = function (W, H, ins) {
    var key = W + 'x' + H + ':' + JSON.stringify(insOf(ins)) + ':' + this.age + ':' + JSON.stringify(this.hudKeep || null);
    if (key === this._vp) return;
    this._vp = key;
    var old = this.layout ? { LW: this.layout.LW } : null;
    this.layout = computeLayout(W, H, ins, this.cfg, this.age, BT.Content.maxBlocks(this.age));
    this.layout.hudKeep = keepBoxes(this.hudKeep);
    if (this.cur) setGoalY(this.layout, this.cfg, this.cur.n);
    this.momo.x = this.layout.momo.x; this.momo.y = this.layout.momo.y;
    this.tower.x = this.layout.tower.x; this.tower.baseTop = this.layout.tower.baseTop;
    if (old) this._snapAll(old.LW);
    this._resetHoist(this.hoist ? this.hoist.x : this.layout.tower.x);
    this._parkHoist();
  };
  P._slots = function (k) { return slotsFor(this.layout, this.cfg, k); };
  P._sizeOf = function (o, block) {
    var L = this.layout, k = block.size === 'small' ? BT.Content.SMALL_SCALE : 1;
    o.bw = L.LW * k; o.bh = L.LH * k; o.side = o.bh;   // side: deprecated (= bh)
  };
  P._home = function (p) {
    var L = this.layout, s = this._slots(p.k)[p.slot] || { x: L.W / 2, y: L.groundY - L.LH / 2, row: 0 };
    this._sizeOf(p, p.block);
    p.homeX = s.x; p.homeY = s.y + (L.LH - p.bh) / 2; p.row = s.row;
  };
  /** Rotation / resize mid-round: cancel the drag, re-layout, finish running motions, snap everything. */
  P._snapAll = function (oldLW) {
    var self = this, L = this.layout, k = L.LW / (oldLW || L.LW);
    this._press = null;
    this.tower.blocks.forEach(function (b) { b.dx *= k; self._sizeOf(b, b.block); });
    var ps = this.pieces.slice();
    ps.forEach(function (p) {
      self._home(p);
      // a hoisted crate lets go at once (the hoist resets in setViewport): right → it is on the tower, wrong → bonk, home
      if (p.state === 'lift') { p.hoist = null; self._emit({ type: 'hookOpen', pieceId: p.id, x: p.x, y: p.y }); p.state = 'fall'; }
      if (p.state === 'fall') {
        if (p.right) { self._land(p, 0.3); return; }
        self._bounce(p, 0.3);
      }
      if (p.state === 'out') p.state = 'gone';
      if (p.state !== 'gone') self._rest(p, true);
      if (p.state === 'rest' && p._fadeOut) { p._fadeOut = false; p.state = 'gone'; }   // a fading wrong block just vanishes on a re-layout
    });
    this.pieces = this.pieces.filter(function (p) { return p.state !== 'gone'; });
    if (this.tower.blocks.some(function (b) { return b.fly; })) {
      this.tower.blocks = this.tower.blocks.filter(function (b) { return !b.fly; });
      if (this.goal && this.goal.state === 'on' && !this.tower.blocks.some(function (b) { return b.id === self.goal.onId; })) { this.goal = null; this.flowers = []; }
    }
    if (this.momoHop) this._finishHop();
    if (this.goal) this._placeGoal(true);
    this.bird = null;
    if (this.hintHand) this._hintGeo();
    if (this.phase === 'bounce') this._setPhase('ask');
  };

  // ---------------------------------------------------------------- session flow
  P._newId = function (p) { return p + (this._idN++); };

  P.newSession = function (opts) {
    this.age = this._pendingAge; this.lang = this._pendingLang;
    this.sessions++;
    var L = this.layout;
    this._clearRound(); this.cur = null; this.state = 'menu';
    this._vp = null; this.layout = null;
    this.setViewport(L.W, L.H, L.ins);
    var last = (opts && opts.lastTopics) || this.lastTopics || null;
    this.levels = BT.Content.topicsFor(this.age, this.rng, last);
    this._surpriseOff = this.rng.int(0, Math.max(0, this.cfg.surpriseTypes.length - 1));
    this.stars = 0; this.towers = 0; this.cur = null;
    this.weather = 0;
    this._emit({ type: 'session', levels: this.levels.slice() });
    this.startLevel(0);
  };

  P._clearRound = function () {
    this.pieces = []; this.tower.blocks = []; this.tower.theta = this.tower._ptheta = this.tower.omega = 0;
    this.goal = null; this.flowers = []; this.bird = null; this.hintHand = null; this._press = null; this.wind = 0; this.blowT = 0;
    this.momoHop = null;
    var Hs = this.hoist;
    if (Hs && Hs.pieceId) { Hs.pieceId = null; Hs.phase = 'back'; Hs.t = 0; Hs._rope0 = Hs.ropeLen; Hs.open = 1; }
  };

  P.startLevel = function (i) {
    if (!this.levels.length) this.levels = BT.Content.topicsFor(this.age);
    this.level = clamp(i | 0, 0, this.levels.length - 1);
    this.topic = this.levels[this.level];
    this.weather = this.level % 4;   // 0 sunny, 1 breezy, 2 rain, 3 rainbow
    this.round = 0; this.levelStars = 0; this.levelStartTime = this.time; this._chapBlocks = 0;
    this.roundsPerLevel = this.cfg.roundsPerLevel;
    this.cur = null; this.talk = null; this.talkAnswered = null; this.surprise = null; this._lastAskOf = null; this._asked = false; this._chapSigs = [];
    this._clearRound();
    this._setState('intro'); this.phase = null;
    this._mood('idle', 0.01);
    this._emit({ type: 'level', level: this.level, topic: this.topic, weather: this.weather });
  };

  P._beginRound = function () {
    var cfg = this.cfg;
    var rr = new BT.RNG((this.rng.next() * 4294967296) >>> 0);
    // the chapter's surprise: the bird at tower surpriseRound; the breeze at the first tower from there with ≥ 3 blocks (it needs a 3rd
    // block after the gust — age 4's tower 2 has 2 blocks since QA P2-4)
    var ST = cfg.surpriseTypes, type = ST && ST.length ? ST[(this.level + this._surpriseOff) % ST.length] : null, at = cfg.surpriseRound;
    if (type === 'breeze' && !cfg.blocksByRound) while (at < 3 && BT.Content.blocksFor(this.topic, this.age, at) < 3) at++;
    var sp = type && this.round === at ? type : null;
    this.cur = BT.Content.makeRound(this.topic, { age: this.age, lang: this.lang, rng: rr, roundIndex: this.round, surprise: sp,
      avoid: this._lastAskOf || null, avoidRounds: this._chapSigs || [], blocks: cfg.blocksByRound ? cfg.blocksByRound[this.round] : undefined });
    (this._chapSigs = this._chapSigs || []).push(BT.Content.roundSig(this.cur));   // playtest P3-5: no identical tower twice in a chapter
    if (sp === 'breeze' && this.cur.n < 3) sp = 'bird';   // the breeze needs a 3rd block after the gust
    if (sp === 'bird' && this.cur.n < 2) sp = null;
    this.cur.surprise = sp;
    this._lastAskOf = this.cur.asks[this.cur.asks.length - 1];
    this.surprise = sp;
    this.ask = 0; this.asks = this.cur.n; this.misses = 0; this.assists = 0; this.askMisses = 0; this.streak = 0; this._asked = false; this._openAsk = -1;
    this._gustAt = -1; this._gustDone = false; this._holdAt = -1; this._beeAt = -1; this._beeDone = false; this._done = null; this._clearT = 0;
    this._clearRound();
    this.tower.n = this.cur.n;
    setGoalY(this.layout, cfg, this.cur.n);
    this.goal = { x: 0, y: 0, cloudY: 0, _pcloudY: 0, state: 'float', bob: 0, pulse: 0, dy: 0, vy: 0, carrotX: 0, _pcarrotX: 0, carrotY: 0, _pcarrotY: 0,
      cvx: 0, cvy: 0, csx: 1, csy: 1, _cq: 0, _cqv: 0, cloudA: 1, cloudS: 1, driftY: 0, swimY: 0, onId: null, _puffT: -1, crot: 0 };
    this._placeGoal(false);
    this._setState('round'); this._setPhase('deal');
    this._dealAt = this.time + cfg.dealDelay;
    this._mood('happy', 1.0);
    this._emit({ type: 'round', round: this.round, topic: this.topic, n: this.cur.n, asks: this.asks, surprise: sp });
  };

  /** Goal position for the current layout (snap: no float-in; a dropping carrot lands at once). */
  P._placeGoal = function (snap) {
    var G = this.goal, L = this.layout, cfg = this.cfg;
    setGoalY(L, cfg, this.cur ? this.cur.n : L.maxN);
    G.x = L.tower.x; G.y = L.goalY;
    if (snap) {
      G.dy = 0; G.vy = 0;
      if (G.state === 'drop') this._carrotOn(false);
      if (G._puffT >= 0) G.cloudA = 0;
    } else { G.dy = -(L.goalY + 140); G.vy = 0; }
    this._goalPose();
    G._pcloudY = G.cloudY; G._pcarrotY = G.carrotY; G._pcarrotX = G.carrotX;
  };
  P._goalPose = function () {
    var G = this.goal, cfg = this.cfg;
    G.bob = cfg.goalBob * Math.sin(TAU * cfg.goalBobHz * this.time);
    G.pulse = 0.5 - 0.5 * Math.cos(TAU * cfg.pulseHz * (G._puffT >= 0 ? 2 : 1) * this.time);   // the bell pulses faster while it swims away
    G.cloudY = G.y - cfg.cloudLift + G.dy + G.bob + (G.swimY || 0);
    if (G.state === 'float') { G.carrotX = G.x; G.carrotY = G.y + G.dy + G.bob; }
    else if (G.state === 'on') { var q = this._onTop(this.layout.carrotOff, 0, 1); if (q) { G.carrotX = q.x; G.carrotY = q.y; } }
  };

  P._deal = function () {
    var cfg = this.cfg, self = this, a = this._askObj(), k = a.choices.length, ids = [];
    a.choices.forEach(function (b, i) {
      var p = { id: self._newId('b'), block: b, askIdx: self.ask, choice: i, right: i === a.answer, slot: i, k: k,
        homeX: 0, homeY: 0, row: 0, bw: 0, bh: 0, side: 0, x: 0, y: 0, _px: 0, _py: 0, vx: 0, vy: 0, rot: 0, _prot: 0, rv: 0,
        sx: 1, sy: 1, _q: 0, _qv: 0, scale: 1, _sv: 0, alpha: 1, state: 'in', glow: 0, _glowT: 0, t: 0, z: 2,
        delay: i * cfg.dealStagger, bounces: 0, arc: null, bubble: 0, hoist: null };
      self._home(p);
      // drops in from above the screen into its slot (gravity, reaching it in ≈ dealFallTime), one little bounce
      p.x = p._px = p.homeX; p.y = p._py = p._fy = -p.bh;
      p.rot = p._prot = self._crng.float(-0.2, 0.2);
      var dist = p.homeY - p.y;
      p.gIn = Math.max(cfg.g, 2 * dist / (cfg.dealFallTime * cfg.dealFallTime));
      self.pieces.push(p); ids.push(p.id);
    });
    this._parkHoist();
    this._gateT = 0;
    this._emit({ type: 'deal', ask: this.ask, n: k, pieces: ids });
  };
  /** Playtest P1-1 ask gate: true while the dealt ask should keep waiting for Momo to finish speaking (ages ≤ askGateAges,
   *  at most askGateMax s). `world.speechBusy` is an optional hook main sets (() => the voice is speaking or has a line queued);
   *  without it (headless tests, sims, speed mode) the gate never waits, so the world stays deterministic. */
  P._askGated = function () {
    var cfg = this.cfg, f = this.speechBusy;
    if (typeof f !== 'function' || !(cfg.askGateMax > 0) || this.age > cfg.askGateAges || this._gateT >= cfg.askGateMax) return false;
    try { return !!f(); } catch (e) { return false; }
  };

  P._startAsk = function () {
    var a = this._askObj(), r = this._rightPiece();
    this._setPhase('ask');
    this._asked = true; this._openAsk = this.ask;
    this.askMisses = 0; this._lockUntil = -1; this._softN = 0;
    this._idleT = 0; this._idleGap = this.cfg.idleTime; this._idleN = 0;
    this._emit({ type: 'ask', ask: this.ask, asks: this.asks, promptKey: a.promptKey, params: a.params, answerId: r ? r.id : null,
      nameKind: a.nameKind, nameValue: a.nameValue, first: this.ask === 0, waited: this._gateT || 0 });
    if (this.surprise === 'bird' && !this._beeDone && this._beeAt < 0 && this.ask >= 1) {
      this._beeAt = this.time + this.rng.float(this.cfg.birdDelay[0], this.cfg.birdDelay[1]);
    }
  };

  P._startTalk = function () {
    var rr = new BT.RNG((this.rng.next() * 4294967296) >>> 0);
    this.talk = BT.Content.makeTalk(this.topic, { age: this.age, lang: this.lang, rng: rr });
    this.talk.glowAnswer = false;
    this.talkAnswered = null; this._talkAskT = 0; this._talkAsks = 0;
    this.cur = null; this.phase = null;
    this._clearRound();
    this._setState('talk');
    this._mood('talk', 1.2);
    this._emit({ type: 'talk', talk: this.talk });
  };

  P.talkAnswer = function (choiceId) {
    if (this.state !== 'talk' || this.talkAnswered || !this.talk) return false;
    var ok = choiceId === this.talk.answerId;
    this.talkAnswered = { choiceId: choiceId, correct: ok };
    if (ok) { this.stars += 1; this.levelStars += 1; this._mood('cheer'); } else this._mood('think');
    this.stateTime = 0;
    this._emit({ type: 'talkResult', correct: ok, choiceId: choiceId, answerId: this.talk.answerId });
    return ok;
  };

  /** Functional QA P3-3: after a WRONG Talk-time answer the right choice glows; a tap on it ends the turn on a success
   *  ("Yes!", no star). Once per Talk; → true when taken. */
  P.talkRetry = function (choiceId) {
    var A = this.talkAnswered;
    if (this.state !== 'talk' || !A || A.correct || A.retried || !this.talk || choiceId !== this.talk.answerId) return false;
    A.retried = true;
    this.stateTime = Math.min(this.stateTime, Math.max(0, this.cfg.talkAfterAnswer - this.cfg.talkRetryAfter));
    this._mood('cheer');
    this._emit({ type: 'talkRetry', choiceId: choiceId });
    return true;
  };

  P._levelDone = function () {
    this._setState('levelDone');
    this._emit({ type: 'levelDone', level: this.level, stars: this.levelStars });
  };

  // ---------------------------------------------------------------- input (SCREEN logical px; ONE active pointer)
  P._tapMove = function () { return Math.max(this.cfg.tapMovePx, +this.tapMoveMin || 0); };
  P._locked = function () { return this.time < this._lockUntil; };
  P._touch = function () { this._idleT = 0; this._idleGap = this.cfg.idleTime; };
  /** → piece id | 'locked' | 'momo' | 'bird' | null */
  P.pointerDown = function (x, y) {
    if (this._press && this._press.kind === 'piece') this.cancelDrag();
    this._press = null;
    if (this.state !== 'round') return null;
    var hit = this._hit(x, y);
    if (hit === 'bird') {
      var Be = this.bird;
      Be.state = 'loop'; Be.t = 0; Be.tapped = true; Be.lx = Be.x; Be.ly = Be.y; Be.flip = Be.flip || -1;
      this._emit({ type: 'birdTap', x: Be.x, y: Be.y });
      return 'bird';
    }
    if (hit === 'momo') {
      if (!this.prompt()) return null;
      this._press = { kind: 'momo', x0: x, y0: y, t0: this.time, moved: false, maxD: 0, fx: x, fy: y };
      return 'momo';
    }
    if (!hit) {   // plaza / sky / the tower: a soft tap (and, once the block was hinted, a tap on the tower stacks it)
      if (this.phase === 'ask' && this._openAsk === this.ask) this._press = { kind: 'grass', x0: x, y0: y, t0: this.time, moved: false, maxD: 0, fx: x, fy: y };
      return null;
    }
    var p = hit;
    var free = p.state === 'rest' || (p.state === 'home' && !p._wrong);
    if (this.phase !== 'ask' || !free || this._locked()) {
      if (p.askIdx === this.ask && (this.phase === 'ask' || this.phase === 'bounce')) { this._emit({ type: 'locked', pieceId: p.id }); return 'locked'; }
      return null;
    }
    var L = this.layout, cx = this.cfg.grabClamp * L.LW, cy = this.cfg.grabClamp * L.LH;
    p.state = 'drag'; p.z = 4; p.vx = 0; p.vy = 0; p.arc = null;
    this._press = { kind: 'piece', id: p.id, x0: x, y0: y, t0: this.time, moved: false, maxD: 0,
      ox: clamp(x - p.x, -cx, cx), oy: clamp(y - p.y, -cy, cy), fx: x, fy: y, grabbed: false, sx: x, sy: y, st: this.time };
    this.momo.lookX = p.x;
    return p.id;
  };
  P.pointerMove = function (x, y) {
    var d = this._press;
    if (!d) return;
    d.fx = x; d.fy = y;
    var m = hyp(x - d.x0, y - d.y0);
    if (m > d.maxD) d.maxD = m;
    if (m >= this._tapMove()) d.moved = true;
    if (d.kind === 'piece' && hyp(x - d.sx, y - d.sy) >= this.cfg.stillMove) { d.sx = x; d.sy = y; d.st = this.time; }
    if (d.kind === 'piece') this._confirmGrab(d);
  };
  /** A press on a piece becomes a real grab once it moved ≥ 24 px or lasted ≥ 0.35 s → event 'grab' (resets the idle help). */
  P._confirmGrab = function (d) {
    if (d.grabbed || !(d.moved || this.time - d.t0 >= this.cfg.tapTime)) return;
    var p = this.pieceById(d.id);
    if (!p) return;
    d.grabbed = true;
    this._touch();
    if (p.right && this.hintHand) this.hintHand = null;
    this._emit({ type: 'grab', pieceId: p.id, nameKind: p.block.nameKind, nameValue: p.block.nameValue, block: p.block, right: p.right, x: p.x, y: p.y });
  };
  /** → 'tap' | 'drop' | 'miss' | 'pokeMomo' | null */
  P.pointerUp = function (x, y) {
    var d = this._press;
    this._press = null;
    if (!d) return null;
    if (x === undefined) { x = d.fx; y = d.fy; }
    // functional QA P1-1: a press that never moved past the tap distance is a TAP on a crate however long it lasted (up to the
    // stillTime limit, where 'stillDrag' cancels it) — toddlers press-and-hold. The quick-tap time only still decides grab vs
    // tap while the finger is down (the name is spoken), and what counts as a tap on the grass / on Momo.
    var m = Math.max(d.maxD, hyp(x - d.x0, y - d.y0)), still = !d.moved && m < this._tapMove(), tap = still && this.time - d.t0 < this.cfg.tapTime;
    if (d.kind === 'grass') {
      if (!tap || this.phase !== 'ask') return null;
      var R = this._rightPiece(), D0 = this.layout.drop;
      if (this.cfg.tapAssist && R && R._hinted && R.state === 'rest' && x >= D0.x0 && x <= D0.x1 && y < this.layout.groundY) {
        this._touch();
        this._send(R, true);
        this._emit({ type: 'drop', pieceId: R.id, x: R.x, y: R.y, right: true, assisted: true, via: 'tower' });
        return 'drop';
      }
      this._softTap();
      return null;
    }
    if (d.kind === 'momo') {
      if (!tap || this.state !== 'round') return null;
      var a = this.prompt();
      if (!a) return null;
      this._mood('talk', 1.0);
      this._emit({ type: 'pokeMomo', promptKey: a.promptKey, params: a.params });
      this._softTap();
      return 'pokeMomo';
    }
    var p = this.pieceById(d.id);
    if (!p || p.state !== 'drag') return null;
    if (still) {
      // TAP TO SEND (DESIGN §5.2): a tap on a block is an ANSWER — the block rides a bubble up over the tower and sinks onto it
      // (a wrong one bonks off and drifts home: a miss for the hint logic, gentle feedback). Not an assist.
      if (this.phase !== 'ask' || this._openAsk !== this.ask) { this._arcHome(p, this.cfg.tapApex); return 'tap'; }
      this._touch();
      if (p.right && this.hintHand) this.hintHand = null;
      this._emit({ type: 'tapPiece', pieceId: p.id, nameKind: p.block.nameKind, nameValue: p.block.nameValue, block: p.block, x: p.x, y: p.y,
        right: p.right, assist: false, send: true, slow: !tap });
      var sx = p.x, sy = p.y;
      this._send(p, false);
      this._emit({ type: 'drop', pieceId: p.id, x: sx, y: sy, right: p.right, via: 'tap' });
      return 'drop';
    }
    this._confirmGrab(d);
    var D = this.layout.drop, hx = d.fx - d.ox, hy = d.fy - d.oy, c = this.cfg.dropCatch || 0, X0 = D.x0 - c, X1 = D.x1 + c;
    if ((p.x >= X0 && p.x <= X1 && p.y < D.y1) || (hx >= X0 && hx <= X1 && hy < D.y1)) {
      this._startFall(p);
      this._emit({ type: 'drop', pieceId: p.id, x: p.x, y: p.y, right: p.right });
      return 'drop';
    }
    // functional QA P2-1 (DESIGN §1 "the hoist takes it from there"): a crate clearly LIFTED off the tray (≥ liftSend·LH above its
    // home) and let go above the ground — beside the tower, too far to fall onto it — is sent with the hoist (a wrong one is
    // then a normal wrong answer). A drop back down onto the grass band stays a quiet hop home.
    if (p.homeY - p.y >= this.cfg.liftSend * this.layout.LH && p.y + p.bh / 2 < this.layout.groundY) {
      this._touch();
      var bx = p.x, by = p.y;
      this._send(p, false);
      this._emit({ type: 'drop', pieceId: p.id, x: bx, y: by, right: p.right, via: 'beside' });
      return 'drop';
    }
    if (this.cfg.graceAssist && p.right && p._hinted) {
      this._touch();
      this._send(p, true);
      this._emit({ type: 'drop', pieceId: p.id, x: p.x, y: p.y, right: true, assisted: true, via: 'grace' });
      return 'drop';
    }
    this._arcHome(p, this.cfg.homeApex);
    this._emit({ type: 'miss', pieceId: p.id, x: p.x, y: p.y });
    this._softTap();
    return 'miss';
  };
  /** The finger left (touchcancel / pause): the dragged piece flies home, no event. */
  P.cancelDrag = function () {
    var d = this._press;
    this._press = null;
    if (d && d.kind === 'piece') { var p = this.pieceById(d.id); if (p && p.state === 'drag') this._arcHome(p, this.cfg.homeApex); }
  };

  // ---------------------------------------------------------------- piece motion
  P._arcHome = function (p, apexAbove) {   // a ballistic hop home (Koko): missed drag, cancelled drag, after a wrong bonk
    var g = this.cfg.gHome, apexY = Math.min(p.y, p.homeY) - apexAbove;
    var t1 = Math.sqrt(2 * Math.max(0, p.y - apexY) / g), t2 = Math.sqrt(2 * Math.max(0, p.homeY - apexY) / g);
    p.arc = { x0: p.x, y0: p.y, x1: p.homeX, y1: p.homeY, t1: t1, T: Math.max(0.05, t1 + t2), t: 0, rot0: p.rot };
    p.state = 'home'; p.z = 3;
  };
  P._rest = function (p, snap) {
    p.state = 'rest'; p.arc = null; p.vx = p.vy = 0; p.z = p.row ? 0 : 1; p.hoist = null;
    if (snap) { p.x = p._px = p.homeX; p.y = p._py = p.homeY; p.rot = p._prot = 0; p.rv = 0; p.scale = 1; p._sv = 0; p._q = p._qv = 0; p.sx = p.sy = 1; p.alpha = 1; }
  };
  P._softTap = function () {
    if (this.phase !== 'ask') return;
    var n = ++this._softN, k = this.cfg.softTapHint;
    if (n === k) this._doHint(false); else if (n > k && n % k === 0) this._autoHint(false);
  };
  P._beeAway = function () { var B = this.bird; if (B && (B.state === 'in' || B.state === 'sit')) { B.state = 'away'; B.t = 0; this._beeAwayGeo(B); } };
  /** Legacy name (assisted stack): now the barn hoist. */
  P._toss = function (p) { this._send(p, true); };

  // ---------------------------------------------------------------- the barn hoist (DESIGN §5.2)
  /** Parks the empty hoist (rope reeled in) at x on the beam: after a re-layout, at the start. */
  P._resetHoist = function (x) {
    var Bm = this.layout.beam, c = this.cfg;
    x = clamp(+x || this.layout.tower.x, Bm.x0, Bm.x1);
    this.hoist = { x: x, _px: x, vx: 0, ax: 0, y: Bm.anchorY, ropeLen: c.ropeRest, _prope: c.ropeRest, hookOpen: 1, pieceId: null, phase: null,
      th: 0, om: 0, rot: 0, _prot: 0, t: 0, T: 0, mv: null, _track: false, _rope0: c.ropeRest, _ropeTo: c.ropeRest, reel: null };
  };
  /** Between asks (and as soon as the empty hook is reeled back up) the trolley rolls over the middle of the tray (shorter
   *  reach for the next tap) — but never over the goal box (visual QA P1-1: the parked hook hid the golden carrot): its x
   *  keeps ≥ parkClear of the tower axis, on the tray's side when there is room, else on the other side. */
  P._parkHoist = function () {
    var Hs = this.hoist, L = this.layout;
    if (!Hs || Hs.pieceId || (Hs.phase && Hs.phase !== 'back')) return;   // (the empty hook may roll off while it reels up)
    var xs = this.pieces.filter(function (p) { return p.state === 'in' || p.state === 'rest' || p.state === 'home'; }).map(function (p) { return p.homeX; });
    var x = xs.length ? (Math.min.apply(null, xs) + Math.max.apply(null, xs)) / 2 : Hs.x;
    var tx = L.tower.x, k = Math.max(L.LW / 2, this.cfg.parkGoalHalfW) + this.cfg.parkClear;
    if (Math.abs(x - tx) < k) {
      var side = xs.length ? (x >= tx ? 1 : -1) : (L.portrait ? -1 : 1), xa = tx + side * k;
      if (xa < L.beam.x0 || xa > L.beam.x1) xa = tx - side * k;
      x = xa;
    }
    x = clamp(x, L.beam.x0, L.beam.x1);
    if (Math.abs(x - Hs.x) < 2) return;
    Hs.mv = { x0: Hs.x, x1: x, t: 0, T: this.cfg.parkTime, delay: 0 }; Hs._track = false;
  };
  /** Where the trolley rolls to: above the tower top's resting x (the sway is left to the fall steering, so the trolley
   *  does not wiggle after a swaying tall tower) → {x, y (= dropPoint().y)}. */
  P._hoistDrop = function () {
    var T = this.tower, live = this._liveCount(), dp = this.dropPoint();
    return { x: T.x + (live ? T.blocks[live - 1].dx : 0), y: dp.y };
  };
  /** The height the hooked crate's centre is reeled up to: the drop point, unless the rope would get shorter than ropeMin. */
  P._hangY = function (p) {
    var c = this.cfg, Hs = this.hoist;
    return Math.max(this.dropPoint().y, Hs.y + c.ropeMin + c.hoistHook * this.layout.LH + p.bh / 2);
  };
  /** Trolley motion this step: a min-jerk run (x1 === null: towards the live drop x), then (while _track) a critically
   *  damped follow of the live drop x (the tower sways). Sets Hs.ax (the push the pendulum feels). */
  P._trolleyStep = function (Hs, h, live) {
    var c = this.cfg, Bm = this.layout.beam, mv = Hs.mv;
    if (mv) {
      mv.t += h;
      var u = (mv.t - mv.delay) / mv.T, x1 = mv.x1 === null ? (live === null ? Hs.x : live) : mv.x1;
      var x = clamp(mv.x0 + (x1 - mv.x0) * mjerk(u), Bm.x0, Bm.x1), v = (x - Hs.x) / h;
      Hs.ax = (v - Hs.vx) / h; Hs.vx = v; Hs.x = x;
      if (u >= 1) { Hs.mv = null; Hs._track = mv.x1 === null && live !== null; }
    } else if (Hs._track && live !== null) {
      var w = c.trackOmega, a = w * w * (live - Hs.x) - 2 * w * Hs.vx;
      Hs.ax = a; Hs.vx += a * h; Hs.x = clamp(Hs.x + Hs.vx * h, Bm.x0, Bm.x1);
    } else { Hs.ax = -Hs.vx / h; Hs.vx = 0; }
    Hs.ax = clamp(Hs.ax, -30000, 30000);
  };
  /** One step of the damped pendulum (length L): φ'' = −(g/L)·sin φ + couple·(a/L)·cos φ − damp·φ' (semi-implicit Euler). */
  P._swingStep = function (Hs, h, L, couple) {
    var c = this.cfg;
    L = Math.max(20, L);
    var aL = c.hoistPushMax, a = aL > 0 ? aL * Math.tanh(Hs.ax / aL) : Hs.ax;   // the rope's give: a soft cap on the push the crate feels
    Hs.om += (-(c.g / L) * Math.sin(Hs.th) + couple * (a / Math.max(L, c.hoistLref)) * Math.cos(Hs.th) - c.hoistDamp * Hs.om) * h;
    Hs.th += Hs.om * h;
    if (Math.abs(Hs.th) > c.hoistMaxRot) { Hs.th = sgn(Hs.th) * c.hoistMaxRot; if (Hs.om * Hs.th > 0) Hs.om = 0; }
  };
  P._stepHoist = function (h) {
    var Hs = this.hoist, c = this.cfg;
    if (!Hs) return;
    Hs.t += h;
    var p = Hs.pieceId ? this.pieceById(Hs.pieceId) : null, hookL = c.hoistHook * this.layout.LH;
    if (Hs.pieceId && (!p || p.state !== 'lift')) {   // the crate left the hook some other way (round cleared …): reel up
      p = null; Hs.pieceId = null;
      if (Hs.phase === 'reach' || Hs.phase === 'reel') { Hs.phase = 'back'; Hs.t = 0; Hs._rope0 = Hs.ropeLen; if (Hs.mv && Hs.mv.x1 === null) Hs.mv.x1 = Hs.x; Hs._track = false; }
    }
    var dp = (Hs.phase === 'reel' && p) || Hs._track ? this._hoistDrop() : null;
    this._trolleyStep(Hs, h, dp ? dp.x : null);
    switch (Hs.phase) {
      case 'reach': {   // the trolley rolls over the crate while the hook drops on its rope to the crate's top
        var u = Hs.t / Hs.T, q = p.hoist;
        Hs.ropeLen = Hs._rope0 + (Hs._ropeTo - Hs._rope0) * mjerk(u);
        this._swingStep(Hs, h, Hs.ropeLen + hookL / 2, c.hookCouple);
        Hs.rot = Hs.th * (1 - smooth(u));   // the empty hook's little swing dies out as it reaches the crate
        // the crate waits (in its slot / where it was let go); a flick's drag tilt settles in the first half of the reach, so
        // the hook always takes an upright crate (playtest P3-6: the drag tilt used to ride along up to the 0.35 cap)
        p.x = q.x0; p.y = q.y0; p.rot = q.rot0 * (1 - smooth(Math.min(1, 2 * u))); p.rv = 0; p.vx = p.vy = 0;
        q.t = Hs.t;
        if (u >= 1) this._hoistHook(p);
        break;
      }
      case 'reel': {    // the rope shortens; the trolley rolls to the drop x; the crate swings as a damped pendulum under it
        var R = Hs.reel, ur = Hs.t / R.T, LcT = this._hangY(p) - Hs.y;
        var Lc = R.L0 + (LcT - R.L0) * easeOut(ur);
        this._swingStep(Hs, h, Lc, c.hoistCouple);
        Hs.rot = Hs.th; Hs.ropeLen = Math.max(c.ropeMin * 0.5, Lc - hookL - p.bh / 2);
        var nx = Hs.x - Lc * Math.sin(Hs.th), ny = Hs.y + Lc * Math.cos(Hs.th);
        p.vx = (nx - p.x) / h; p.vy = (ny - p.y) / h; p.x = nx; p.y = ny; p.rot = Hs.th;
        var ph = p.hoist; ph.phase = 'reel'; ph.t = Hs.t; ph.L = Lc; ph.th = Hs.th; ph.om = Hs.om; ph.tx = dp.x; ph.ty = Hs.y + LcT;
        Hs.hookOpen = Math.max(0, Hs.hookOpen - h / c.hookClose);
        var ready = ur >= 1 && Math.abs(Hs.x - dp.x) <= c.hoistLetX && Math.abs(Hs.th) < c.hoistLetTh;
        if (ready || this.time - p._sentAt >= c.hoistMax - 1e-9) this._hoistLet(p);
        break;
      }
      case 'let':       // the hook opens (the crate is already falling)
        this._swingStep(Hs, h, Hs.ropeLen + hookL / 2, c.hookCouple); Hs.rot = Hs.th;
        if (Hs.t >= c.hookOpenTime) { Hs.phase = 'back'; Hs.t = 0; Hs._rope0 = Hs.ropeLen; this._parkHoist(); }   // visual QA P1-1: roll off the goal at once
        break;
      case 'back': {    // the empty hook reels up to the beam
        var ub = Hs.t / c.hoistBack;
        Hs.ropeLen = Hs._rope0 + (c.ropeRest - Hs._rope0) * mjerk(ub);
        this._swingStep(Hs, h, Hs.ropeLen + hookL / 2, c.hookCouple); Hs.rot = Hs.th;
        if (ub >= 1) { Hs.phase = null; Hs.t = 0; Hs.ropeLen = c.ropeRest; this._parkHoist(); }   // visual QA P1-1: roll off the goal box
        break;
      }
      default:          // parked: the little hook dangles (it swings a bit when the trolley rolls)
        this._swingStep(Hs, h, Hs.ropeLen + hookL / 2, c.hookCouple); Hs.rot = Hs.th;
    }
    if (Hs.phase !== 'reel') Hs.hookOpen = Math.min(1, Hs.hookOpen + h / c.hookOpenTime);
  };
  /** Tap to send (also every assisted stack and a drag let go beside / below the top): the BARN HOIST picks the crate up —
   *  'reach' (trolley over the crate + hook down, T = clamp(hoistReach[0] + max(|dx|, |dy|)/hoistReachV)) → 'hook' →
   *  'reel' (pendulum) → 'hookOpen' → gravity fall onto the tower. Every other piece is locked meanwhile (phase 'drop'). */
  P._send = function (p, assisted) {
    var c = this.cfg, Hs = this.hoist;
    if (assisted) this.assists++;
    if (this._press && this._press.id === p.id) this._press = null;
    if (Hs.pieceId && Hs.pieceId !== p.id) { var o = this.pieceById(Hs.pieceId); if (o && o.state === 'lift') this._hoistLet(o); }
    p.state = 'lift'; p.z = 4; p.arc = null; p.vx = p.vy = 0; p.rv = 0; p.t = 0; p.bubble = 0; p._fadeOut = p._fadeOut || false;
    p._sentAt = this.time;
    var ropeTo = Math.max(c.ropeMin, p.y - p.bh / 2 - Hs.y - c.hoistHook * this.layout.LH);
    var T = clamp(c.hoistReach[0] + Math.max(Math.abs(p.x - Hs.x), Math.abs(ropeTo - Hs.ropeLen)) / c.hoistReachV, c.hoistReach[0], c.hoistReach[1]);
    Hs.pieceId = p.id; Hs.phase = 'reach'; Hs.t = 0; Hs.T = T; Hs._rope0 = Hs.ropeLen; Hs._ropeTo = ropeTo; Hs._track = false;
    Hs.mv = { x0: Hs.x, x1: p.x, t: 0, T: T, delay: 0 };
    p.hoist = { phase: 'reach', t: 0, tx: p.x, ty: p.y, L: 0, th: 0, om: 0, x0: p.x, y0: p.y, rot0: p.rot };
    this._setPhase('drop');   // (the robin stays: it flutters aside while the crate comes down)
  };
  /** The hook reaches the crate top and clicks on: 'hook' + 'creak'; the reel + the trolley run start. */
  P._hoistHook = function (p) {
    var c = this.cfg, Hs = this.hoist, dp = this._hoistDrop();
    Hs.phase = 'reel'; Hs.t = 0; Hs.th = 0; Hs.om = 0; Hs.rot = 0; Hs.x = p.x; Hs.vx = 0; Hs.ax = 0;
    p.rot = p._prot = 0; p.rv = 0;   // (drag tilt reset: the pendulum starts from rest)
    var L0 = p.y - Hs.y, LT = this._hangY(p) - Hs.y;
    Hs.reel = { L0: L0, T: clamp(c.hoistReel[0] + Math.abs(L0 - LT) / c.hoistReelV, c.hoistReel[0], c.hoistReel[1]) };
    var D = Math.abs(dp.x - Hs.x);   // run time: distance-scaled, and long enough that the peak push stays ≤ hoistTrolleyA (min-jerk peak a = 5.77·D/T²)
    Hs.mv = { x0: Hs.x, x1: null, t: 0, T: clamp(Math.max(c.hoistTravel[0] + D / c.hoistTravelV, Math.sqrt(5.77 * D / c.hoistTrolleyA)), c.hoistTravel[0], c.hoistTravel[1]), delay: c.hoistTravelDelay };
    p.hoist.phase = 'reel'; p.hoist.L = L0;
    this._emit({ type: 'hook', pieceId: p.id, x: Hs.x, y: p.y - p.bh / 2 });
    this._emit({ type: 'creak', pieceId: p.id, x: Hs.x });
  };
  /** The hook opens: the crate keeps its velocity and falls with gravity (steered onto the top). */
  P._hoistLet = function (p) {
    var Hs = this.hoist, top = this.towerTop();
    if (Hs.mv && Hs.mv.x1 === null) Hs.mv.x1 = clamp(this._hoistDrop().x, this.layout.beam.x0, this.layout.beam.x1);
    Hs._track = false; Hs.phase = 'let'; Hs.t = 0; Hs.pieceId = null;
    if (p.y + p.bh / 2 > top.y - 4) p.y = top.y - 4 - p.bh / 2;   // (safety: the layout keeps the hanging crate ≥ hoistClear over the top)
    this._emit({ type: 'hookOpen', pieceId: p.id, x: Hs.x, y: p.y - p.bh / 2 });
    this._fall(p, true);
  };
  /** A drag let go over the drop zone: it falls (gravity). Let go beside / below the top: the hoist takes it from there. */
  P._startFall = function (p) {
    var top = this.towerTop();
    if (p.y + p.bh / 2 > top.y - 4) { this._send(p, false); return; }
    p._sentAt = this.time;   // (homeBy counts from here)
    this._fall(p, false);
  };
  P._fall = function (p, fromHoist) {
    var c = this.cfg, top = this.towerTop(), LW = this.layout.LW;
    p.state = 'fall'; p.z = 4; p.ft = 0; p.hoist = null; p.arc = null;
    if (!fromHoist) p.vx *= c.fallKeepVx;
    p.vy = Math.min(p.vy, 0) * 0.3;
    p.fallOff = clamp(p.x - top.x, -c.landWithin * LW, c.landWithin * LW);
    p.rv = 0;
    this._setPhase('drop');
  };

  P._stepPiece = function (p, h) {
    var cfg = this.cfg, g = cfg.g, w, z, ax;
    p.t += h;
    var liftT = 1;
    switch (p.state) {
      case 'in': {   // drops in from above the screen (gravity gIn), one little bounce, a wooden clonk squash
        if (p.t < p.delay) { p.alpha = 0; break; }
        p.alpha = 1;
        p.vy += p.gIn * h; p._fy += p.vy * h; p.y = p._fy;
        p.rot *= Math.exp(-4 * h);
        if (p._fy >= p.homeY) {
          p.y = p._fy = p.homeY;
          var vImp = p.vy;
          p._q = cfg.landSquash * clamp(vImp / 1800, 0.3, 1.4); p._qv = 0;
          if (p.bounces < 1 && vImp > 300) {
            p.vy = -vImp * cfg.dealBounce * Math.sqrt(g / p.gIn); p.gIn = g; p.bounces++;
            this._emit({ type: 'dealLand', pieceId: p.id, x: p.x, y: p.y + p.bh / 2, impact: clamp(vImp / 3000, 0, 1) });
          } else { p.rot = 0; this._rest(p, false); }
        }
        break;
      }
      case 'rest': {
        var bob = cfg.bobAmp * Math.sin(TAU * cfg.bobHz * (this.time + p.slot * 0.37));
        p.x = p.homeX; p.y = p.homeY - Math.max(0, bob) - p.glow * 6 * (0.5 + 0.5 * Math.sin(TAU * 1.6 * this.time));
        var wig = p.glow * cfg.wiggleAmp * Math.sin(TAU * cfg.wiggleHz * this.time);
        p.rv += (cfg.tiltOmega * cfg.tiltOmega * (wig - p.rot) - 2 * 0.7 * cfg.tiltOmega * p.rv) * h; p.rot += p.rv * h;
        break;
      }
      case 'drag': {
        var d = this._press;
        if (d && d.id === p.id) {
          var tx = d.fx - d.ox, ty = d.fy - d.oy;
          w = cfg.dragOmega; z = cfg.dragZeta;
          p.vx += (w * w * (tx - p.x) - 2 * z * w * p.vx) * h; p.vy += (w * w * (ty - p.y) - 2 * z * w * p.vy) * h;
          p.x += p.vx * h; p.y += p.vy * h;
          if (!d.grabbed) this._confirmGrab(d);
        }
        var tr = clamp(p.vx * cfg.tiltK, -cfg.tiltMax, cfg.tiltMax);
        p.rv += (cfg.tiltOmega * cfg.tiltOmega * (tr - p.rot) - 2 * cfg.tiltZeta * cfg.tiltOmega * p.rv) * h; p.rot += p.rv * h;
        p.rot = clamp(p.rot, -cfg.tiltMax, cfg.tiltMax);
        liftT = cfg.dragLift;
        break;
      }
      case 'lift':   // on the hoist: _stepHoist moves it (x, y, rot = the rope angle); it looks picked up
        liftT = p.hoist && p.hoist.phase === 'reach' ? 1 : cfg.dragLift;
        break;
      case 'fall': {   // gravity; x is guided so it arrives over top.x + fallOff just as it reaches the top; rotation damped out
        var top = this.towerTop(), txf = top.x + p.fallOff, gapF = top.y - (p.y + p.bh / 2);
        p.ft += h;
        p.vy += g * h;
        var tc = gapF > 0 ? (-p.vy + Math.sqrt(p.vy * p.vy + 2 * g * gapF)) / g : 0;   // time left until contact
        p.vx += ((txf - p.x) / Math.max(tc, 0.04) - p.vx) * Math.min(1, cfg.fallSteer * h);
        p.x += p.vx * h; p.y += p.vy * h;
        p.rot *= Math.exp(-cfg.fallRotRate * h); p.rv = 0;
        liftT = cfg.dragLift;
        if (p.vy > 0 && p.y + p.bh / 2 >= top.y) {
          p.y = top.y - p.bh / 2;
          var imp = clamp(p.vy / 1600, 0, 1);
          if (p.right) this._land(p, imp);
          else this._bounce(p, imp);
        }
        break;
      }
      case 'bounce': {
        p.vy += g * h; p.x += p.vx * h; p.y += p.vy * h; p.rot += p.rv * h;
        if (p.vy >= 0) this._arcHome(p, cfg.bounceApex);
        break;
      }
      case 'home': {
        var A = p.arc, gh = cfg.gHome;
        A.t += h;
        var tt = Math.min(A.t, A.T);
        p.x = A.x0 + (A.x1 - A.x0) * tt / A.T;
        p.y = A.y0 - gh * A.t1 * tt + 0.5 * gh * tt * tt;
        p.vy = -gh * A.t1 + gh * tt; p.vx = (A.x1 - A.x0) / A.T;
        p.rot = A.rot0 * (1 - smooth(tt / A.T)); p.rv = 0;
        if (A.t >= A.T) {
          p.x = A.x1; p.y = A.y1;
          p._q = cfg.landSquash * clamp(p.vy / 1400, 0.25, 1.4); p._qv = 0;
          this._rest(p, false); p.rot = 0;
          p._wrong = false;
          if (p._fadeOut && this.state === 'round') { p._fadeOut = false; this._out(p); }
          if (this.phase === 'bounce' && !this.pieces.some(function (q) { return q.state === 'bounce' || (q.state === 'home' && q._wrong); })) this._setPhase('ask');
        }
        break;
      }
      case 'out': {   // the unchosen crates hop away and fade
        p.vy += g * h; p.x += p.vx * h; p.y += p.vy * h; p.rot += p.rv * h;
        p.alpha = clamp(1 - p.t / cfg.outTime, 0, 1);
        liftT = 0.8;
        if (p.t >= cfg.outTime) p.state = 'gone';
        break;
      }
    }
    // squash & stretch (wooden clonk 1 − q → small overshoot → 1) and the lift scale
    p._qv += (-cfg.squashOmega * cfg.squashOmega * p._q - 2 * cfg.squashZeta * cfg.squashOmega * p._qv) * h; p._q += p._qv * h;
    p.sy = 1 - p._q; p.sx = 1 + 0.5 * p._q;
    if (p.state === 'rest' || p.state === 'in' || p.state === 'home') p.y += p.bh * p._q / 2;   // squash about the bottom
    p._sv += (cfg.liftOmega * cfg.liftOmega * (liftT - p.scale) - 2 * cfg.liftZeta * cfg.liftOmega * p._sv) * h; p.scale += p._sv * h;
    if (p._glowT > 0) p._glowT = Math.max(0, p._glowT - h);
    var gT = p._glowT > 0 ? 1 : 0;
    p.glow += (gT - p.glow) * Math.min(1, h * (gT ? 6 : 3));
  };

  /** The right block lands on the tower top: joins the stack, jelly squash, the tower sways. */
  P._land = function (p, impact) {
    var cfg = this.cfg, T = this.tower, L = this.layout, LW = L.LW, live = this._liveCount();
    var top = this.towerTop(), a = this._askObj();
    var off = clamp(p.x - top.x, -cfg.landWithin * LW, cfg.landWithin * LW);
    var dx0 = live ? T.blocks[live - 1].dx : 0;
    var nb = { id: p.id, block: p.block, dx: dx0 + off, bw: p.bw, bh: p.bh, side: p.bh, sy: 1 - cfg.landSquash, sx: 1 + 0.5 * cfg.landSquash,
      _q: cfg.landSquash, _qv: 0, glow: 0, _glowT: 0, counted: false, fly: null };
    // the crates below give a little (falloff with depth)
    for (var i = live - 1, dep = 0; i >= 0 && dep < 4; i--, dep++) T.blocks[i]._q += cfg.belowSquash * (1 - 0.25 * dep) * (0.5 + 0.5 * impact);
    T.blocks.splice(live, 0, nb);
    var n = live + 1;
    var dir = Math.abs(off) > 0.02 * LW ? sgn(off) : (this._crng.chance(0.5) ? 1 : -1);
    var peak = Math.min(cfg.swayPeakMax, (cfg.swayBase + cfg.swayOffset * Math.abs(off) / (cfg.landWithin * LW) + cfg.swayImpact * impact) * (0.8 + 0.1 * n));
    this._swayKick(dir * peak, true);
    // the ride-cloud bumps up a little when the tower gets close
    var G = this.goal;
    if (G && G.state === 'float') {
      var gap = (top.y - p.bh) - G.y;
      if (gap < cfg.goalNear * L.LH) G.vy -= cfg.goalBump * (1 - Math.max(0, gap) / (cfg.goalNear * L.LH)) + 10;
    }
    p.state = 'gone';
    this._chapBlocks++;
    var pose = this.blockPose(n - 1, 1);
    this.streak = 0;
    this._mood('happy');
    this.hintHand = null;
    this._emit({ type: 'land', pieceId: p.id, n: n, impact: impact, x: pose.x, y: pose.y + p.bh / 2, right: true, hay: true });
    this._emit({ type: 'stack', n: n, nameKind: p.block.nameKind, nameValue: p.block.nameValue, block: p.block, ask: this.ask, asks: this.asks,
      promptKey: a.promptKey, params: a.params, topic: this.topic, x: pose.x, y: pose.y });
    var self = this;
    this.pieces.forEach(function (q) { if (q !== p && q.state !== 'gone' && q.state !== 'out') self._out(q); });
    if (this.surprise === 'breeze' && n === 2 && !this._gustDone) this._gustAt = this.time + cfg.gustAfter;
    if (n >= this.cur.n) { this.ask++; this._startDone(); return; }
    this.ask++;
    this._setPhase('deal');
    this._dealAt = this.time + cfg.nextDealDelay;
  };
  P._out = function (q) {
    var cfg = this.cfg, L = this.layout, dir = q.homeX >= L.tower.x ? 1 : -1;
    if (q === this.pieceById(this._press && this._press.id)) this._press = null;
    q.state = 'out'; q.t = 0; q.z = 2; q.arc = null; q.hoist = null;
    q.vx = dir * this._crng.float(cfg.outVx[0], cfg.outVx[1]); q.vy = cfg.outVy; q.rv = dir * this._crng.float(2, 5);
  };
  /** A wrong block bounces off the top (restitution, sideways kick towards its home side, spin) and flies home. */
  P._bounce = function (p, impact) {
    var cfg = this.cfg, a = this._askObj(), top = this.towerTop(), R = this._rightPiece();
    var dir = p.homeX >= top.x ? 1 : -1;
    p.state = 'bounce'; p.z = 4; p._wrong = true;
    p.vy = -Math.abs(p.vy) * cfg.restitution;
    p.vx = dir * cfg.bounceKick; p.rv = dir * cfg.bounceSpin;
    p._q = cfg.landSquash * 0.7; p._qv = 0;
    this._swayKick(-dir * cfg.bounceSway * (0.5 + impact), true);
    var T = this.tower, live = this._liveCount();
    if (live) T.blocks[live - 1]._q += cfg.belowSquash * 0.6;
    this.misses++; this.askMisses++; this.streak++;
    this._lockUntil = this.time + cfg.wrongLock;
    this._mood('oops');
    var want = { kind: a.nameKind, value: a.nameValue };
    if (R) { want.block = R.block; ['color', 'shape', 'animal', 'size', 'n', 'text'].forEach(function (k) { if (R.block[k] !== undefined) want[k] = R.block[k]; }); }
    this._setPhase('bounce');
    this._emit({ type: 'wrong', pieceId: p.id, nameKind: p.block.nameKind, nameValue: p.block.nameValue, block: p.block, want: want,
      streak: this.streak, misses: this.askMisses, x: p.x, y: p.y + p.bh / 2, promptKey: a.promptKey, params: a.params });
    if (this.askMisses === cfg.hintAfterMisses) this._doHint(false);
    else if (this.askMisses > cfg.hintAfterMisses) this._autoHint();
    if (cfg.fadeWrongAfter && this.askMisses >= cfg.fadeWrongAfter) this._fadeWrong(p);
  };
  /** Errorless fade: the wrong blocks of this ask puff away (the bouncing one when it is home) — only the right one stays. */
  P._fadeWrong = function (bouncing) {
    var self = this, ids = [];
    this.pieces.forEach(function (q) {
      if (q.right || q.askIdx !== self.ask || q.state === 'out' || q.state === 'gone') return;
      if (q === bouncing || q.state !== 'rest') q._fadeOut = true; else self._out(q);
      ids.push(q.id);
    });
    if (!this._fadedAsk || this._fadedAsk !== this.ask + ':' + this.round) {
      this._fadedAsk = this.ask + ':' + this.round;
      this._emit({ type: 'fadeWrong', ask: this.ask, pieces: ids });
    }
  };
  /** limit: shrink the kick so the rocking amplitude (θ, ω/ω₀) + peak stays ≤ swayRoom (the gust itself is not limited). */
  P._swayKick = function (peak, limit) {
    var cfg = this.cfg, T = this.tower, w = Math.sqrt(cfg.swayK), z = cfg.swayC / (2 * w);
    if (limit) { var A = hyp(T.theta, T.omega / w); peak = sgn(peak) * Math.min(Math.abs(peak), Math.max(0.004, cfg.swayRoom - A)); }
    T.omega += kickFor(peak, w, z);
  };

  // ---------------------------------------------------------------- help
  P.resetNudges = function () {
    this._idleT = 0; this._idleGap = this.cfg.idleTime; this._idleN = 0;
    this._talkAskT = 0; this._talkAsks = 0;
    if (this.talk) this.talk.glowAnswer = false;
  };
  P._autoHint = function (fromIdle) {
    if (this.time - this._lastHintT < this.cfg.hintCooldown) return null;
    return this._doHint(!!fromIdle);
  };
  P._hintGeo = function () {
    var H = this.hintHand, p = this.pieceById(H.pieceId);
    if (!p) { this.hintHand = null; return; }
    var dp = this.dropPoint();
    H.fromX = p.homeX; H.fromY = p.homeY; H.toX = dp.x; H.toY = dp.y;
  };
  P._doHint = function (fromIdle) {
    var p = this._rightPiece();
    if (!p) return null;
    p._glowT = this.cfg.hintTime; p._hinted = true;
    this._lastHintT = this.time;
    this._mood('think');
    this.hintHand = { pieceId: p.id, fromX: 0, fromY: 0, toX: 0, toY: 0, t: 0, x: p.homeX, y: p.homeY, alpha: 0, T: this.cfg.hintTime, time: 0,
      tap: true, lift: 1, press: false };
    this._hintGeo();
    var ev = { type: 'hint', pieceId: p.id, x: p.homeX, y: p.homeY };
    if (fromIdle) ev.idle = true;
    this._emit(ev);
    return p.id;
  };
  /** Manual hint (tap on the bubble): the right piece glows + the ghost hand (no event while it already glows). */
  P.hint = function () {
    if (this.state !== 'round' || this.phase !== 'ask') return null;
    var p = this._rightPiece();
    if (!p) return null;
    if (p._glowT > 0) return p.id;
    return this._doHint(false);
  };
  P._stepHint = function (h) {
    var H = this.hintHand;
    if (!H) return;
    H.time += h;
    if (H.time >= H.T || this.phase === 'done') { this.hintHand = null; return; }
    this._hintGeo();
    if (!this.hintHand) return;
    // TAP hint: the hand bobs on the right piece — down (0–0.3), presses (0.3–0.5), lifts (0.5–1) every hintStroke s.
    // fromX/fromY (the slot) and toX/toY (the drop point) are kept as data (where the tap sends it).
    var cfg = this.cfg, p = this.pieceById(H.pieceId), st = cfg.hintStroke, u = (H.time % st) / st;
    var lift = u < 0.3 ? 1 - smooth(u / 0.3) : u < 0.5 ? 0 : smooth((u - 0.5) / 0.5);
    H.t = u; H.tap = true; H.lift = lift; H.press = u >= 0.3 && u < 0.5;
    H.x = p.x + 0.12 * this.layout.LW; H.y = p.y + 0.08 * this.layout.LH - lift * cfg.hintBob;
    H.alpha = Math.min(1, H.time / 0.2, Math.max(0, (H.T - H.time) / 0.3));
  };

  // ---------------------------------------------------------------- tower done: carrot → count + flowers → blow → sprinkles → clear
  P._starsFor = function (m) {
    var free = this.cur && this.cur.n >= this.cfg.freeSlipFrom ? 1 : 0;
    return m <= free ? 3 : m <= free + 1 ? 2 : 1;
  };
  P._startDone = function () {
    var cfg = this.cfg, n = this._liveCount(), L = this.layout, T = this.tower;
    this._setPhase('done');
    this.hintHand = null;
    this._done = { carrot: false, counted: 0, hopAt: -1, munchAt: -1, outAt: -1, sprAt: -1, rdAt: -1, hop: false, grab: false, munch: false, out: false, spr: false, roundDone: false };
    this.flowers = [];
    for (var j = 0; j < n; j++) {
      var bj = T.blocks[j], xs = flowerOffsets(1, L.LW, L.LH, cfg, bj.bw, bj.bh);
      this.flowers.push({ i: j + 1, blockId: bj.id, x: xs[0], y: xs.y, h: xs.h, pop: 0, _pv: 0, _popAt: -1, lit: 0, out: 0 });
    }
    this.flowerH = this.flowers.length ? this.flowers[0].h : L.flowerH;
    if (this.goal) this.goal.onId = this.tower.blocks[n - 1].id;
    this._mood('cheer', 3);
    this.towers++;
    this._emit({ type: 'towerDone', n: n });
  };
  P._stepDone = function (h) {
    var cfg = this.cfg, D = this._done, T = this.tower, n = this._liveCount(), t = this.phaseTime, G = this.goal, i;
    if (!D.carrot && t >= cfg.carrotAt) {
      D.carrot = true;
      if (G && G.state === 'float') {   // the golden carrot hops off the cloud onto the top; the cloud drifts up and away
        G.state = 'drop'; G._puffT = 0; G.cvy = -cfg.carrotHop; G.dy = 0; G.vy = 0;
        this._emit({ type: 'carrot', x: G.carrotX, y: G.carrotY });
      }
    }
    while (D.counted < n && t >= cfg.countAt + cfg.countStep * D.counted) {
      i = D.counted++;
      var b = T.blocks[i], pose = this.blockPose(i, 1), C = this.flowers[i];
      b._glowT = 0.6; b.counted = true;
      if (C) { C._popAt = this.time; C._pv = 0; }
      var cp = C ? this._onBlock(C.blockId, C.x, C.y, 1) : null;
      this._emit({ type: 'count', i: i + 1, n: n, x: pose.x, y: pose.y, cx: cp ? cp.x : pose.x, cy: cp ? cp.y : pose.y });
      if (D.counted >= n) D.hopAt = t + cfg.hopAfter;
    }
    if (!D.hop && D.hopAt >= 0 && t >= D.hopAt) { D.hop = true; if (G && G.state === 'drop') this._carrotOn(false); this._startHop(); }
    if (!D.munch && D.munchAt >= 0 && t >= D.munchAt) { D.munch = true; D.outAt = t + cfg.outAfter; this._munch(); }
    if (!D.out && D.outAt >= 0 && t >= D.outAt) {
      D.out = true; D.sprAt = t + cfg.sprinklesAfter;
      var self = this;   // visual QA P2-4: the butterflies fly free of the crates (they stay visible while the crates clear)
      this.flowers.forEach(function (c) { c._outOn = true; var q = self._onBlock(c.blockId, c.x, c.y, 1); if (q) c.free = { x: q.x, y: q.y }; });
      var tp = this.towerTop();
      this._emit({ type: 'flowersOut', n: this.flowers.length, x: tp.x, y: tp.y });
    }
    if (!D.spr && D.sprAt >= 0 && t >= D.sprAt) {
      D.spr = true; D.rdAt = t + cfg.roundDoneAfter;
      if (!this.momoHop) this._mood('cheer', 1.6);
      var ts = this.towerTop();
      this._emit({ type: 'sprinkles', x: ts.x, y: ts.y });
    }
    if ((!D.roundDone && D.rdAt >= 0 && t >= D.rdAt) || t >= cfg.doneMax) {
      if (!D.roundDone) {
        D.roundDone = true;
        if (!D.munch) { D.munch = true; this._finishHop(); }   // (doneMax safety)
        var m = this.misses + this.assists, st = this._starsFor(m);   // an assisted stack counts like a miss
        this.roundStars = st; this.stars += st; this.levelStars += st;
        this._emit({ type: 'roundDone', round: this.round, stars: st, misses: this.misses, assists: this.assists });
      }
      this._startClear();
    }
  };
  P._carrotOn = function (kick) {
    var G = this.goal, cfg = this.cfg, live = this._liveCount();
    if (!G) return;
    G.state = 'on'; G.cvy = 0;
    if (!G.onId && live) G.onId = this.tower.blocks[live - 1].id;
    G._cq = cfg.carrotSquash; G._cqv = 0;
    this._goalPose();
    if (kick) {
      this._swayKick((this._crng.chance(0.5) ? 1 : -1) * cfg.carrotKick, true);
      if (live) this.tower.blocks[live - 1]._q += 0.06;
    }
    this._emit({ type: 'carrotOn', x: G.carrotX, y: G.carrotY });
  };

  // ---------------------------------------------------------------- the SUPER HOP (DESIGN §5.2)
  /** Momo's paw point (art (230, 40) of momo_jump.svg) for the current hop pose → {x, y}. */
  P.momoPaw = function (alpha) {
    var c = this.cfg, Q = this.layout.momo, J = this.momoJump(alpha), k = Q.h;
    var px = c.hopPawX * k * J.sx, py = -c.hopPawY * k * J.sy, s = Math.sin(J.rot), co = Math.cos(J.rot);
    return { x: Q.x + J.dx + co * px - s * py, y: Q.y + J.dy + s * px + co * py };
  };
  /** Render offsets of the super hop: {dx, dy (px from layout.momo feet), rot (about the feet), sx, sy (about the feet), state}. */
  P.momoJump = function (alpha) {
    var J = this.momoHop;
    if (!J) return { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1, state: null };
    alpha = alpha === undefined ? this.alpha : alpha;
    return { dx: lerp(J._pdx, J.dx, alpha), dy: lerp(J._pdy, J.dy, alpha), rot: lerp(J._prot, J.rot, alpha), sx: lerp(J._psx, J.sx, alpha),
      sy: lerp(J._psy, J.sy, alpha), state: J.state };
  };
  /** Crouch → leap (g) to the apex beside the tower top, where the paws meet the carrot; the carrot pops off the top on a
   *  ballistic arc timed to arrive in the paws exactly at the apex. */
  P._startHop = function () {
    var c = this.cfg, L = this.layout, Q = L.momo, k = Q.h, top = this.towerTop(), g = c.g;
    var fx = top.x - L.LW / 2 - c.hopSide, fy = top.y - c.hopAbove + c.hopPawY * k;   // apex feet: beside the top, paws hopAbove over it
    fx = Math.max(fx, Q.x);
    var H = Math.max(c.hopMin, Q.y - fy), tUp = Math.sqrt(2 * H / g);
    this.momoHop = { state: 'crouch', t: 0, dx: 0, dy: 0, rot: 0, sx: 1, sy: 1, _pdx: 0, _pdy: 0, _prot: 0, _psx: 1, _psy: 1,
      q: 0, qv: 0, ax: fx - Q.x, H: H, tUp: tUp, grabbed: false };
    this._mood('happy', 3);
    var paw = { x: Q.x + (fx - Q.x) + c.hopPawX * k, y: Q.y - H - c.hopPawY * k };
    this._emit({ type: 'superHop', x: Q.x, y: Q.y, tx: paw.x, ty: paw.y, H: H, tUp: tUp });
  };
  P._stepHop = function (h) {
    var J = this.momoHop, c = this.cfg, g = c.g, G = this.goal;
    if (!J) return;
    J._pdx = J.dx; J._pdy = J.dy; J._prot = J.rot; J._psx = J.sx; J._psy = J.sy;
    J.t += h;
    var qT = 0;
    switch (J.state) {
      case 'crouch':
        qT = 1 - c.hopCrouchSy;
        if (J.t >= c.hopCrouch) {   // launch: the carrot pops off the top to meet the paws at the apex
          J.state = 'air'; J.t = 0; J.qv -= 6;   // the legs push: the squash springs through into a stretch
          this.momo.mood = 'jump'; this.momo.moodT = 9;
          if (G && (G.state === 'on' || G.state === 'drop')) {
            var Q = this.layout.momo, k = Q.h, tx = Q.x + J.ax + c.hopPawX * k, ty = Q.y - J.H - c.hopPawY * k + c.carrotHeldDy;
            var T = J.tUp, x0 = G.carrotX, y0 = G.carrotY;
            G.state = 'toss'; G.toss = { x0: x0, y0: y0, vx: (tx - x0) / T, vy: (ty - y0 - 0.5 * c.carrotG * T * T) / T, t: 0, T: T };
            this._swayKick((this._crng.chance(0.5) ? 1 : -1) * c.carrotKick, true);
          }
        }
        break;
      case 'air': {
        var t = J.t, up = J.tUp;
        if (t <= up) {
          J.dx = J.ax * t / up; J.dy = -g * up * t + 0.5 * g * t * t;
          J.rot = c.hopLean * Math.sin(Math.PI * t / up);
        } else {
          var s = Math.min(t - up, up);
          J.dx = J.ax * (1 - s / up); J.dy = -J.H + 0.5 * g * s * s;
          J.rot = -0.6 * c.hopLean * Math.sin(Math.PI * s / up);
        }
        if (!J.grabbed && t >= up) {   // the apex: grab the carrot
          J.grabbed = true;
          if (this._done) this._done.grab = true;
          if (G) { G.state = 'held'; G.toss = null; }
          var pw = this.momoPaw(1);
          this._emit({ type: 'grabCarrot', x: pw.x, y: pw.y });
        }
        if (t >= 2 * up) {   // back on the feet anchor: land squash
          J.dx = 0; J.dy = 0; J.rot = 0; J.state = 'land'; J.t = 0; J.q = 1 - c.hopLandSy; J.qv = 0;
          var Ql = this.layout.momo;
          this._emit({ type: 'hopLand', x: Ql.x, y: Ql.y });
          if (this._done && this._done.munchAt < 0) this._done.munchAt = this.phaseTime + c.munchAfter;
        }
        break;
      }
      case 'land':
        if (J.t >= c.hopSettle) { this.momoHop = null; return; }
        break;
    }
    var w = c.hopOmega, z = c.hopZeta;
    J.qv += (w * w * (qT - J.q) - 2 * z * w * J.qv) * h; J.q += J.qv * h;
    J.sy = 1 - J.q; J.sx = 1 + 0.5 * J.q;
  };
  /** Munch! The carrot is eaten (goal = null), Momo's munching pose (mood 'blow'). */
  P._munch = function () {
    var mo = this.momoMouth();
    if (this.goal && this._done && !this._done.grab) this._emit({ type: 'grabCarrot', x: mo.x, y: mo.y });   // (re-layout skipped the apex)
    if (this._done) this._done.grab = true;
    this.goal = null;
    this._mood('blow', this.cfg.moodTime.blow);
    this.blowT = 1;
    this._emit({ type: 'munch', x: mo.x, y: mo.y });
  };
  /** Rotation / resize / safety mid-hop: Momo is back on her feet at once; the munch follows next step. */
  P._finishHop = function () {
    this.momoHop = null;
    var D = this._done, G = this.goal;
    if (D && this.phase === 'done' && D.hop && !D.munch && D.munchAt < 0) D.munchAt = this.phaseTime;   // the munch follows next step
    if (G && (G.state === 'toss' || G.state === 'held') && (!D || this.phase !== 'done' || D.munch)) this.goal = null;
    if (this.momo.mood === 'jump') this._mood('happy', 0.5);
  };

  P._stepFlowers = function (h) {
    var cfg = this.cfg, w = cfg.popOmega, z = cfg.popZeta, now = this.time;
    for (var j = 0; j < this.flowers.length; j++) {
      var C = this.flowers[j];
      if (C._popAt < 0) continue;
      // pop: a spring from 0 to 1 with an overshoot (≈ 1.25) — the sunflower pops up beside its crate
      C._pv += (w * w * (1 - C.pop) - 2 * z * w * C._pv) * h; C.pop = Math.max(0, C.pop + C._pv * h);
      var lt = now - C._popAt - cfg.litDelay;
      C.lit = clamp(lt / cfg.litTime, 0, 1) * (1 - C.out);
      if (C._outOn) C.out = Math.min(1, C.out + h / cfg.outTimeC);
    }
    if (this.blowT > 0) this.blowT = Math.max(0, this.blowT - h / 1.2);
  };
  P._startClear = function () {
    this._setState('roundDone'); this.phase = 'clear'; this.phaseTime = 0;
    var cfg = this.cfg, T = this.tower, n = this._liveCount();
    T.blocks.forEach(function (b, i) { b._clearAt = (n - 1 - i) * cfg.clearStagger; });
    this.pieces.forEach(function (p) { if (p.state !== 'gone') p.state = 'gone'; });
    if (this.goal && this.goal.state === 'drop') this._carrotOn(false);   // (doneMax safety)
    this.flowers.forEach(function (c) { if (c._popAt < 0) { c._popAt = 0; c.pop = 1; } c._outOn = true; });
    if (!this.momoHop) this._mood('happy', 1.0);
  };
  /** Clear: top first, the crates hop off to the right on small ballistic arcs (tipping forward a little), land on the
   *  ground, settle flat on a face and slide out of view. */
  P._stepClear = function (h) {
    var cfg = this.cfg, T = this.tower, L = this.layout, g = cfg.g, self = this, live = this._liveCount();
    for (var i = live - 1; i >= 0; i--) {
      var b = T.blocks[i];
      if (i !== live - 1 || this.phaseTime < b._clearAt) break;
      var pose = this.blockPose(i, 1);
      b.fly = { x: pose.x, y: pose.y, _px: pose.x, _py: pose.y, rot: pose.rot, _prot: pose.rot,
        vx: 1.2 * (L.W + L.LW - pose.x) / cfg.clearTime, vy: cfg.clearVy, rv: this._crng.float(cfg.clearSpin[0], cfg.clearSpin[1]),
        alpha: 1, t: 0, floor: L.groundY - b.bh / 2, ground: false };
      this._emit({ type: 'clearBlock', i: i + 1, x: pose.x, y: pose.y });
      live--;
    }
    T.blocks.forEach(function (b) {
      var F = b.fly; if (!F) return;
      F.t += h;
      if (!F.ground) {
        F.vy += g * h; F.x += F.vx * h; F.y += F.vy * h; F.rot += F.rv * h;
        if (F.vy > 0 && F.y >= F.floor) { F.y = F.floor; F.ground = true; F.vy = 0; F.rest = Math.round(F.rot / (Math.PI / 2)) * Math.PI / 2; }
      } else {   // sliding on the grass, settling onto a face
        F.vx *= Math.pow(cfg.clearSlide, h); F.x += F.vx * h;
        F.rot += (F.rest - F.rot) * Math.min(1, 14 * h);
      }
      F.alpha = clamp(1 - (F.t - (cfg.clearTime - cfg.clearFade)) / cfg.clearFade, 0, 1);
    });
    T.blocks = T.blocks.filter(function (b) { return !b.fly || (b.fly.t < cfg.clearTime && b.fly.x - b.bw / 2 < L.W + 10); });
    var G = this.goal;
    if (G && G.onId && G.state === 'on' && !T.blocks.some(function (b) { return b.id === G.onId; })) this.goal = null;   // (eaten anyway)
    if (this.flowers.length) this.flowers = this.flowers.filter(function (c) { return T.blocks.some(function (b) { return b.id === c.blockId; }); });
    if (!T.blocks.length) { this._clearT += h; if (this._clearT >= cfg.clearAfter) self._nextRound(); }
  };
  P._nextRound = function () {
    var cfg = this.cfg;
    this._clearRound();
    this.round++;
    var el = this.time - this.levelStartTime, nNext = this.round < this.roundsPerLevel ? BT.Content.blocksFor(this.topic, this.age, this.round) : 0;
    var pace = this._chapBlocks ? (el - cfg.introTime) / this._chapBlocks : 0;
    var long = this.round >= cfg.chapterMinRounds && (el > cfg.chapterTimeLimit || el + pace * nNext > cfg.chapterBudget);
    if (this.round < this.roundsPerLevel && !long) this._beginRound();
    else { if (this.round < this.roundsPerLevel) this.roundsPerLevel = this.round; this._startTalk(); }
  };

  // ---------------------------------------------------------------- tower / goal / surprises
  P._stepTower = function (h) {
    var cfg = this.cfg, T = this.tower, LW = this.layout.LW, hold = this.momo.mood === 'hold';
    var k = cfg.swayK * (hold ? cfg.holdStiff : 1), c = cfg.swayC * (hold ? cfg.holdDamp : 1);
    // weather breeze: smoothed input, a gentle sinusoidal torque (two slow tones, far below the 0.81 Hz sway resonance)
    this.breeze += (this._breezeIn - this.breeze) * Math.min(1, h / cfg.breezeTau);
    var tq = 0;
    if (this.breeze > 1e-4) {
      var Hz = cfg.breezeHz, Mx = cfg.breezeMix;
      tq = cfg.breezeTorque * this.breeze * (Mx[0] * Math.sin(TAU * Hz[0] * this.time) + Mx[1] * Math.sin(TAU * Hz[1] * this.time + 1));
    }
    T.omega += (-k * T.theta - c * T.omega + tq) * h; T.theta += T.omega * h;
    if (Math.abs(T.theta) > cfg.swayMax) { T.theta = sgn(T.theta) * cfg.swayMax; if (T.omega * T.theta > 0) T.omega *= -0.3; }
    var rate = cfg.centreRate * LW * h;
    for (var i = 0; i < T.blocks.length; i++) {
      var b = T.blocks[i];
      if (b.fly) continue;
      var stp = Math.min(rate, Math.max(rate * 0.25, Math.abs(b.dx) * 4 * h));
      b.dx -= sgn(b.dx) * Math.min(Math.abs(b.dx), stp);
      b._qv += (-cfg.squashOmega * cfg.squashOmega * b._q - 2 * cfg.squashZeta * cfg.squashOmega * b._qv) * h; b._q += b._qv * h;
      b.sy = 1 - b._q; b.sx = 1 + 0.5 * b._q;
      if (b._glowT > 0) { b._glowT = Math.max(0, b._glowT - h); b.glow = Math.min(1, b.glow + h * 10); }
      else b.glow = Math.max(b.counted ? 0.3 : 0, b.glow - h * 2.5);
    }
  };
  P._stepGoal = function (h) {
    var G = this.goal, cfg = this.cfg;
    if (!G) return;
    // float-in / bump spring of the ride-cloud (+ carrot while it sits on it)
    var w = cfg.goalOmega, z = cfg.goalZeta;
    G.vy += (-w * w * G.dy - 2 * z * w * G.vy) * h; G.dy += G.vy * h;
    if (G._puffT >= 0) {   // the cloud drifts up (accelerating) and fades
      G._puffT += h; var u = clamp(G._puffT / cfg.cloudAway, 0, 1);
      G.driftY = G.swimY = -cfg.cloudUp * (0.25 * u + 0.75 * u * u); G.cloudA = 1 - smooth(clamp((u - 0.3) / 0.7, 0, 1)); G.cloudS = 1;
    }
    if (G.state === 'drop') {   // the carrot: a hop, gravity, a magnet in x onto its place on the top
      var top = this._onTop(this.layout.carrotOff, 0, 1) || this.towerTop();
      G.cvy += cfg.carrotG * h; G.carrotY += G.cvy * h;
      G.carrotX += (top.x - G.carrotX) * Math.min(1, 12 * h);
      if (G.cvy > 0 && G.carrotY >= top.y) { G.carrotY = top.y; this._carrotOn(true); }
    } else if (G.state === 'toss' && G.toss) {   // popping off the top into Momo's paws (analytic ballistic arc), a little spin
      var A = G.toss; A.t = Math.min(A.t + h, A.T);
      G.carrotX = A.x0 + A.vx * A.t; G.carrotY = A.y0 + A.vy * A.t + 0.5 * cfg.carrotG * A.t * A.t;
      G.crot = -0.5 * Math.sin(Math.PI * A.t / A.T);
    } else if (G.state === 'held') {   // in Momo's paws
      var pw = this.momoPaw(1), J = this.momoJump(1);
      G.carrotX = pw.x; G.carrotY = pw.y + cfg.carrotHeldDy; G.crot = J.rot;
    }
    G._cqv += (-cfg.carrotOmega * cfg.carrotOmega * G._cq - 2 * cfg.carrotZeta * cfg.carrotOmega * G._cqv) * h; G._cq += G._cqv * h;
    G.csy = 1 - G._cq; G.csx = 1 + 0.5 * G._cq;
    this._goalPose();
  };
  /** The robin's centre when it sits on the top crate (feet on its top surface, left part; follows the sway) → {x, y, rot}. */
  P._birdSit = function () {
    var c = this.cfg, L = this.layout, top = this.towerTop(), ox = c.birdSitDx * L.LW, s = Math.sin(top.rot), co = Math.cos(top.rot);
    return { x: top.x + co * ox + s * c.birdFeetDy, y: top.y + s * ox - co * c.birdFeetDy, rot: top.rot };
  };
  /** Where it flutters while a crate comes down onto the tower: right of the top, a little higher (kept on screen). */
  P._birdAside = function () {
    var c = this.cfg, L = this.layout, top = this.towerTop();
    var x = top.x + c.birdAsideDx * L.LW + c.birdAsidePx, y = top.y - c.birdFeetDy - c.birdAsideDy;
    return { x: Math.min(x, L.W - L.ins.right - 50), y: Math.max(y, L.ins.top + 50) };
  };
  P._birdHover = P._birdSit;   // (old name)
  /** Is a crate on its way onto the tower (the robin makes room)? */
  P._towerBusy = function () {
    var top = this.towerTop(), LW = this.layout.LW;
    for (var i = 0; i < this.pieces.length; i++) {
      var p = this.pieces[i];
      if (p.state === 'fall' || p.state === 'bounce' || (p.state === 'lift' && p.hoist && p.hoist.phase === 'reel')) return true;
      if (p.state === 'drag' && p.y < top.y && Math.abs(p.x - top.x) < LW) return true;
    }
    return false;
  };
  /** The robin surprise: flies in from the right on a wavy flapping path and lands ON the top crate; sits (bobbing, pecking
   *  now and then; flutters aside while a crate comes down, then hops onto the new top); flies off right after birdStay.
   *  Tap (in / sit) → 'loop': wings beating (flap), one loop of birdLoopR px, then off to the right ('away'). */
  P._stepBird = function (h) {
    var cfg = this.cfg, L = this.layout;
    if (this._beeAt > 0 && this.time >= this._beeAt && !this.bird && !this._beeDone) {
      this._beeAt = -1;
      if (this.phase === 'ask' && this._liveCount() > 0) {
        this._beeDone = true;
        var st = this._birdSit(), sx = L.W + 70, sy = Math.max(L.ins.top + 60, st.y - 100 - this._crng.float(0, 60));
        this.bird = { x: sx, y: sy, _px: sx, _py: sy, sx: sx, sy: sy, t: 0, state: 'in', flip: -1, flap: 0, rot: 0, puff: 0, peck: 0,
          aside: 0, _av: 0, _peckT: this._crng.float(cfg.birdPeck[0], cfg.birdPeck[1]), _peckU: -1 };
        this._emit({ type: 'bird', x: sx, y: sy });
      } else this._beeAt = this.time + 0.5;   // wait for a calm moment (an ask with a crate on the tower)
    }
    var B = this.bird;
    if (!B) return;
    B._px = B.x; B._py = B.y;
    B.t += h;
    var sit = this._birdSit(), wing = function (hz) { return (B.t * hz) % 1; };
    // make room for a crate coming down (spring 0 ↔ 1, ≈ 0.35 s)
    var want = B.state === 'sit' && this._towerBusy() ? 1 : 0, w = 10;
    B._av += (w * w * (want - B.aside) - 2 * 0.85 * w * B._av) * h; B.aside = clamp(B.aside + B._av * h, 0, 1);
    switch (B.state) {
      case 'in': {   // a wavy flapping flight from the right edge down onto the top crate
        var u = smooth(B.t / cfg.birdIn);
        B.x = lerp(B.sx, sit.x, u);
        B.y = lerp(B.sy, sit.y, u) + Math.sin(B.t * 5.2) * 16 * (1 - u);
        B.flip = -1; B.flap = u < 0.9 ? wing(7) : 0; B.rot = 0.1 * Math.sin(B.t * 5.2) * (1 - u); B.puff = 0;
        if (B.t >= cfg.birdIn) { B.state = 'sit'; B.t = 0; }
        break;
      }
      case 'sit': {   // on the top crate: a little bob, a peck now and then; aside while a crate comes down
        var as = this._birdAside(), a = B.aside;
        B._peckT -= h;
        if (B._peckU < 0 && B._peckT <= 0 && a < 0.05) { B._peckU = 0; B._peckT = this._crng.float(cfg.birdPeck[0], cfg.birdPeck[1]); }
        if (B._peckU >= 0) { B._peckU += h / 0.35; if (B._peckU >= 1) B._peckU = -1; }
        B.peck = B._peckU >= 0 ? Math.sin(Math.PI * B._peckU) : 0;
        B.x = lerp(sit.x, as.x, a);
        B.y = lerp(sit.y, as.y, a) - 28 * Math.sin(Math.PI * a) - Math.abs(Math.sin(B.t * 3.1)) * 2 * (1 - a);
        B.rot = sit.rot * (1 - a); B.flap = a > 0.04 && a < 0.96 || Math.abs(B._av) > 0.4 ? wing(8) : 0; B.flip = -1;
        if (B.t >= cfg.birdStay) { B.state = 'away'; B.t = 0; this._beeAwayGeo(B); }
        break;
      }
      case 'loop': {   // tapped: wings beating, one loop above its spot, then off
        var S0 = cfg.birdSpin[0], S1 = cfg.birdSpin[1], R = cfg.birdLoopR, T = cfg.birdLoop;
        var al = TAU * smooth(clamp((B.t - S0) / (S1 - S0), 0, 1));
        B.x = B.lx + Math.sin(al) * R * B.flip; B.y = B.ly - R + Math.cos(al) * R;
        B.rot = -al * B.flip; B.flap = wing(10); B.peck = 0; B.puff = 0;
        if (B.t >= T) { B.x = B.lx; B.y = B.ly; B.rot = 0; B.state = 'away'; B.t = 0; this._beeAwayGeo(B); }
        break;
      }
      case 'away': {   // flies off to the right, rising
        var v = B.t / cfg.birdOut;
        B.x = B.ax + B.dir * (L.W * 0.9) * v * v + Math.sin(B.t * 7) * 6;
        B.y = B.ay - 120 * v + Math.sin(B.t * 9) * 5;
        B.flip = B.dir; B.flap = wing(9); B.rot = -0.15 * B.dir; B.puff = 0; B.peck = 0;
        if (B.t >= cfg.birdOut) this.bird = null;
        break;
      }
    }
  };
  P._beeAwayGeo = function (B) { B.ax = B.x; B.ay = B.y; B.t = 0; B.dir = 1; };   // always out to the right
  P._stepGust = function (h) {
    var cfg = this.cfg;
    if (this._gustAt > 0 && this.time >= this._gustAt && !this._gustDone) {
      this._gustAt = -1; this._gustDone = true;
      this.wind = cfg.gustDir;
      var T = this.tower;
      T.omega = 0;
      this._swayKick(cfg.gustDir * cfg.gustPeak - T.theta * 0.5);
      this._holdAt = this.time + cfg.holdDelay;   // the tower tips first, then Momo steadies it with both paws
      this._emit({ type: 'gust', dir: cfg.gustDir, strength: 1 });
    }
    if (this._holdAt > 0 && this.time >= this._holdAt) { this._holdAt = -1; this._mood('hold', cfg.holdTime); }
    if (this.wind) { var d = h / cfg.windDecay; this.wind = Math.abs(this.wind) <= d ? 0 : this.wind - sgn(this.wind) * d; }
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

  P._step = function (h) {
    var cfg = this.cfg, i, T = this.tower;
    for (i = 0; i < this.pieces.length; i++) { var p = this.pieces[i]; p._px = p.x; p._py = p.y; p._prot = p.rot; }
    for (i = 0; i < T.blocks.length; i++) { var F = T.blocks[i].fly; if (F) { F._px = F.x; F._py = F.y; F._prot = F.rot; } }
    T._ptheta = T.theta;
    if (this.goal) { var G = this.goal; G._pcloudY = G.cloudY; G._pcarrotY = G.carrotY; G._pcarrotX = G.carrotX; G._pcrot = G.crot; }
    var Hs = this.hoist; if (Hs) { Hs._px = Hs.x; Hs._prope = Hs.ropeLen; Hs._prot = Hs.rot; }
    this.time += h; this.stateTime += h; this.phaseTime += h;

    switch (this.state) {
      case 'intro': if (this.stateTime >= cfg.introTime) this._beginRound(); break;
      case 'round': this._stepRound(h); break;
      case 'roundDone': this._stepClear(h); break;
      case 'talk':
        if (this.talkAnswered) {   // a wrong answer waits talkRetryWait longer: room to tap the glowing right one (talkRetry)
          var wait = cfg.talkAfterAnswer + (this.talkAnswered.correct || this.talkAnswered.retried ? 0 : cfg.talkRetryWait);
          if (this.stateTime >= wait) this._levelDone();
          break;
        }
        this._talkAskT += h;
        if (this._talkAskT >= cfg.talkAskTime - 1e-9) {
          this._talkAskT = 0; this._talkAsks++;
          if (this._talkAsks >= cfg.talkGlowAfterAsks) this.talk.glowAnswer = true;
          this._emit({ type: 'talkAsk', talk: this.talk, n: this._talkAsks, glowAnswer: this.talk.glowAnswer });
        }
        break;
      case 'levelDone':
        if (this.stateTime >= cfg.levelDoneTime) {
          if (this.level < this.levels.length - 1) this.startLevel(this.level + 1);
          else {
            this._setState('sessionDone'); this.phase = null;
            this.lastTopics = this.levels.slice();
            this._emit({ type: 'sessionDone', stars: this.stars, towers: this.towers });
          }
        }
        break;
    }
    this._stepHoist(h);
    for (i = 0; i < this.pieces.length; i++) this._stepPiece(this.pieces[i], h);
    this.pieces = this.pieces.filter(function (q) { return q.state !== 'gone'; });
    this._stepHop(h);
    if (this.state === 'round' || this.state === 'roundDone') {
      this._stepTower(h); this._stepGoal(h); this._stepFlowers(h); this._stepBird(h); this._stepGust(h); this._stepHint(h);
    } else this.breeze += (this._breezeIn - this.breeze) * Math.min(1, h / cfg.breezeTau);
    this._stepMomo(h);
  };

  P._stepRound = function (h) {
    var cfg = this.cfg;
    switch (this.phase) {
      case 'deal': {
        if (this._dealAt > 0 && this.time >= this._dealAt) { this._dealAt = -1; this._deal(); this._settleT = 0; }
        if (this._dealAt < 0) {
          var a = this.ask, all = this.pieces.some(function (p) { return p.askIdx === a; }) &&
            this.pieces.every(function (p) { return p.askIdx !== a || p.state === 'rest'; });
          if (all) {
            this._settleT += h;
            if (this._settleT >= cfg.dealSettle) { if (this._askGated()) this._gateT += h; else this._startAsk(); }   // P1-1: wait for Momo to be quiet
          }
        }
        break;
      }
      case 'ask': {
        var d = this._press, dragging = d && d.kind === 'piece', still = dragging && this.time - d.st >= 1;
        if (!dragging || still) this._idleT += h;
        if (dragging && this.time - d.st >= cfg.stillTime) {
          var sp0 = d.id;
          this.cancelDrag();
          this._emit({ type: 'stillDrag', pieceId: sp0 });
          break;
        }
        if (this._idleT >= this._idleGap - 1e-9) {
          this._idleT = 0;
          this._idleGap = Math.min(cfg.idleMax, this._idleGap * cfg.idleBackoff);
          this._idleN++;
          this._mood('think');
          var q = this._askObj();
          this._emit({ type: 'idle', n: this._idleN, promptKey: q.promptKey, params: q.params });
          if (this._idleN >= cfg.idleHintFrom) this._autoHint(true);
        }
        break;
      }
      case 'drop': case 'bounce': break;
      case 'done': this._stepDone(h); break;
    }
  };

  P._stepMomo = function (h) {
    var b = this.momo, cfg = this.cfg, L = this.layout;
    b.x = L.momo.x; b.y = L.momo.y;
    if (b.moodT > 0) { b.moodT -= h; if (b.moodT <= 0) { b.moodT = 0; b.mood = 'idle'; } }
    b.blinkT -= h;
    if (b.blink && b.blinkT <= 0) { b.blink = false; b.blinkT = this._crng.float(cfg.blink[0], cfg.blink[1]); }
    else if (!b.blink && b.blinkT <= 0) { b.blink = true; b.blinkT = cfg.blinkTime; }
    // look: the dragged / flying piece, the bird, the falling carrot, else the tower top
    var tx = L.tower.x, ty = this.towerTop().y, act = null;
    for (var i = 0; i < this.pieces.length; i++) if (this.pieces[i].z >= 3) act = this.pieces[i];
    if (act) { tx = act.x; ty = act.y; } else if (this.bird) { tx = this.bird.x; ty = this.bird.y; }
    else if (this.goal && this.goal.state === 'drop') { tx = this.goal.carrotX; ty = this.goal.carrotY; }
    b.lookX += (tx - b.lookX) * Math.min(1, h * cfg.lookRate);
    b.lookY += (ty - b.lookY) * Math.min(1, h * cfg.lookRate);
    b.look = clamp((b.lookX - b.x) / 500, -1, 1);
  };

  BT.World = World;
})(window.BT = window.BT || {});
