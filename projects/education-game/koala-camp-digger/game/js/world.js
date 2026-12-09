/* Lala's Little Digger — KD.CONFIG + KD.World (headless, deterministic tap-to-dig simulation at the mountain-lake camp;
 * DESIGN §2, §5.2)
 *
 * ============================== CONVENTIONS ==============================
 *  Units: logical px (short side 720), seconds, radians, y DOWN, rot > 0 clockwise. Screen space = world space (no camera).
 *  update(dt) runs fixed sub-steps of cfg.step (1/120 s). At the START of every sub-step every moving field is copied into
 *  its `_p` twin; render v = _v + (v − _v)·w.alpha.
 *
 *  GESTURE: ONE TAP on a sand mound sends Lala's little WOODEN TOY DIGGER: it drives over (quintic motion profile: wheels
 *    roll, the body squats / dips with the acceleration on a damped spring, the suspension bounces), parks BESIDE the mound
 *    and its arm digs `scoops` scoops by itself (bucket into the sand → curl → lift → dump a ballistic clod behind it). More
 *    taps on the same mound, or RUBBING over it, queue extra fast scoops (`scoopFast`) — faster, never needed.
 *  MOUNDS w.mounds[] (back rows first is the RENDER's job: sort by y) = { id, x, y (bottom centre on the ground), w, h0, row,
 *    thing, size (thing height px), state 'buried'|'digging'|'open'|'found', hasThing (false once a found thing has floated
 *    away: draw the thing only while hasThing), dig 0..1, rise 0..~1.2 (spring), peek (visible fraction at dig 0),
 *    thingX (screen x of the thing's bottom centre: = x, except while the digger's bucket lifts it), thingY (screen y of the
 *    thing's bottom centre), clipY (draw the thing clipped to y < clipY), tsx, tsy (squash, 1 = none), twob (px, wiggle x),
 *    trot (rad, tilt about its bottom), glow 0..1, wob (px, mound jiggle x), pop 0..~1.1 (scale about the bottom centre),
 *    dim 0..1 (a wrong thing fades), sparkle 0..1, jet 0..1 (the LIFT progress: 0 = none), jetY (screen y of the riding
 *    find's bottom), oasis 0..1 (the GROW: moss → pine sapling → mushrooms; DigArt.drawMound opt.oasis), after
 *    ('lift'|'down'|'oasis'|'done' while found) }
 *    + _p twins: _pdig, _prise, _pthingX, _pthingY, _pclipY, _ptsx, _ptsy, _ptwob, _ptrot, _pwob, _ppop, _pjet, _pjetY, _poasis.
 *  RIGHT FIND: found → `lift` (the bucket slides under the find, `fountain` event = lift start, lifts it up, it bobs) → the
 *    find floats to the camp bunting (`hop` / `shelved`) while the arm lowers (`down`) → `oasis` (m.oasis grows over
 *    oasisTime). The mound keeps state 'found' with its sapling until the round clears.
 *  DIGGER w.digger = { x, y (ground point under the middle of the wheels = drawDigger origin), face ±1 (1 = arm reaches
 *    RIGHT), tilt (rad, body pitch, + = nose up), bounce (px, body lift above the axles), wheel (rad), reachX, reachY (the
 *    bucket-tip TARGET relative to (x, y); drawDigger clamps it to the arm's reach), curl 0..1 (0 open/digging, 1 curled
 *    carrying), load 0..1 (sand in the bucket), wheelie 0..1, honk 0..1 (pulses on each honk), size (px), state
 *    'home'|'drive'|'dig'|'lift'|'wait'|'party' } + _px, _py, _ptilt, _pbounce, _pwheel, _preachX, _preachY, _pcurl, _pload,
 *    _pwheelie. World.diggerArm(d) = the node-safe twin of DigArt.diggerArm (pivot, elbow, tip, seat relative to (x, y)).
 *  SAND w.sand[] = { x, y, vx, vy, r, rot, alpha, landed, big (the one dumped clod) } + _px, _py, _prot  (DigArt.drawSandBit;
 *    ≤ cfg.sandMax): a few bits fly off each bite, a big clod + 4–6 bits per dump.
 *  FLYING w.flying[] = { id, thing, x, y (bottom centre), rot, s (drawn size px), sx, sy, t, T, slot, trail [{x, y}] (the
 *    last ≤ 10 positions of the thing's CENTRE, oldest first: a sparkle trail) } + _px, _py, _prot, _ps — a gentle float
 *    from the bucket to the bunting slot.  BUNTING w.shelfItems[] = { thing, slot, x, y (bottom centre, bounce + settle
 *    included), s, sx, sy, bounce 0..1, leave 0..1 (0 = on the bunting, 1 = risen leaveRise px and faded out), alpha } +
 *    _px, _py.  w.aurora (name kept) = { n (finds on the bunting), glow 0..1 (flashes to 1 on each `shelved`, decays),
 *    ripple 0..1 (round-end cheer: the bunting's big swing) }.
 *  CHIPMUNK w.chipmunk null | { x, y (bottom anchor: its burrow), h (drawn height), up 0..~1.1 (spring), spin (rad, a happy
 *    twirl), sx, sy, state 'up'|'happy'|'down' } + _pup, _pspin.
 *  ROBIN w.robin null | { x, y (centre), dir ±1 (+1 = flies / faces right), flap 0..1 (< 0.5 wings up, ≥ 0.5 robin_flap),
 *    rot (rad), loop 0..1, size (px wide), state 'fly'|'loop'|'happy' } + _px, _py, _prot.
 *  LALA w.bun (the baby koala) = { x, y (feet), h, mood idle|talk|happy|cheer|think|oops|wave|point|dig|jump|dive, moodT,
 *    blink, look, hop (+ _phop), pounce 0..1 (round-end party progress), slide 0/1 (1 = away from home: hopping / riding),
 *    slideX (px offset of the feet point) + _pslideX, jumpY (px above her home ground line) + _pjumpY, slideDir ±1 (+1 hopping
 *    on, −1 hopping off) }. Mood 'dive' = the RIDE pose (sitting on the digger roof, anchor = the seat point).
 *  Also: w.hintHand (the ghost hand; `demo: true` for the once-per-session tap demo, `rub` always false), w.dig,
 *    w.treasures (the session's finds), w.shovel (a frozen stub {state: 'off'} for old callers), w.eggBits (always []).
 * ========================================================================
 */
(function (KD) {
  'use strict';

  var CONFIG = {
    // ---- timing / state machine (s)
    step: 1 / 120, maxFrame: 1.0,
    roundsPerLevel: 4, chapterTimeLimit: 75, chapterMinRounds: 3,
    shortBudget: [1e9, 30, 48, 62],   // s into the chapter: a round starting later than this is short (content: 1 step at ages ≤ 4)
    introTime: 2.5, levelDoneTime: 1.8,
    talkAfterAnswer: 1.6, talkAskTime: 12, talkGlowAfterAsks: 2, talkMaxAsks: 3, talkGiveUp: 12,

    // ---- layout (DESIGN §2; px)
    shortSide: 720, minLong: 960, maxLong: 1600, tallRatio: 1.6,
    groundLand: 14, groundPort: 26,
    bubbleX: 24, bubbleYLand: 18, bubbleMaxW: 560, bubbleRight: 200, bubbleHLand: 122, bubbleYPort: 110, bubbleHPort: 124,
    hudW: 160, hudH: 96, bubbleMinW: 220,
    shelfYLand: 160, shelfGapPort: 52, shelfGapPad: 24,   // portrait gap bubble → shelf: tail 21 + a 2-line VI prompt (h 124 → 150) + 3 (QA visual P1-1)
    shelfH: 92, shelfSide: 24, shelfSlots: 12, shelfSpacing: 76, shelfItem: 64, shelfPlank: 30,
    // phones (long / short side > phoneRatio): bigger things and finds (QA visual P2-1 / P2-2), only while ≥ minCapacity mounds fit
    phoneRatio: 1.9, phoneItemPort: 1.35, phoneItemLand: 1.2, shelfItemPhone: 84, shelfHPhone: 112, shelfSlotsPhonePort: 8, minCapacity: 8,
    bunXLand: 118, bunXPort: 104, bunHLand: 230, bunHPort: 200, bunFeet: 4, bunWFrac: 0.62, bunPad: 10,
    satchelX: 0.17, satchelY: 0.36,       // layout.satchel (unused: kept for older renderers)
    fieldX0Land: 250, fieldX0Port: 30, fieldX0Front: 220, fieldRight: 30, frontRow: 18, rowGap: 170, rowsLand: 2, rowsPort: 4, backRowGap: 40,
    item: { 3: 112, 4: 112, 5: 104, 6: 96, 7: 96 }, tallItem: 1.15,
    moundW: 1.55, moundH: 0.62, moundSpacing: 1.45, rowSpread: 2.1, rowSpreadY: 1.7, jitterX: 14, jitterY: 8, jitterYMin: 3,
    hitCY: 0.45, hitK: 0.6, hitPad: 14,                                          // hit circle (x, y − 0.45 item), r = 0.6 item + 14
    peekShape: { star: 0.58, triangle: 0.5, diamond: 0.5 },   // visual P2-6: star vs triangle points look alike at 0.42
    peek: { mug: 0.40, badge: 0.42, toy: 0.48, cone: 0.42, sign: 0.72 }, peekOld: 0.85, peekDig: 0.15,
    thingW: { mug: 0.9, badge: 1.0, toy: 0.8, cone: 0.9, sign: 0.84 },   // visible width / size (hit box; DigArt.thingBox ≈)
    sizeK: { big: 1.25, small: 0.72 },
    standY: 0.12,
    thingTopPad: 80,   // the thing's hit box reaches 80 px above its tip (children tap what they see, a bit high; clamped below the bunting)

    // ---- touch
    tapTime: 1.0, tapMovePx: 64, softWob: 3, alreadyNoProg: 3, waitTapGap: 0.35,
    // rub / circle (optional, DESIGN §5.2): a stroke per rubStroke px of path over the mound, or per x reversal after ≥ rubMinSeg
    // px → one more fast scoop queued
    rubStroke: 70, rubMinSeg: 26, rubPad: 40, rubMaxQueued: 3, rubGap: 0.06, rubSandGap: 0.25, rubJitter: 3,
    tapDemo: true, tapDemoDelay: 2.0, tapDemoTime: 3.6,   // the first ask of a session: the ghost hand taps the right mound (no glow)

    // ---- the wooden toy digger (DESIGN §5.2). Sizes are fractions of `size` (= diggerK × item). Geometry = DigArt's DIGGER
    //  (dig_art.js diggerPose, ported in World.diggerArm): body rear −0.64 … front diggerHalfL, diggerTop tall (incl. the antenna
    //  flag), axles (±axleX, −wheelR); body pitch about the rear axle; arm pivot (pivotX·face, −pivotY), boom boomK, stick stickK,
    //  bucket bucketK at angle phi0 (curl 0) … phi1 (curl 1); Lala's seat (seatX·face, −seatY); arm poses (bucket TIP, face-local,
    //  x forward, y down): rest (folded, while driving / parked), neutral (raised after a dig), dump (high over the cab front, the
    //  clod release), dumpBack (after the release)
    diggerK: 1.15, diggerHalfL: 0.64, diggerTop: 1.28, wheelR: 0.17, axleX: 0.33,
    boomK: 0.62, stickK: 0.55, bucketK: 0.26, phi0: 1.45, phi1: -0.5, boomMin: -2.75, boomMax: 0.55, cupX: 0.08, cupY: 0.12,
    pivotX: 0.12, pivotY: 0.80, seatX: -0.2, seatY: 1.0, bucketR: 0.1, wheelieMax: 0.35,
    restX: 0.6, restY: 0.5, restCurl: 0.9, neutralX: 0.6, neutralY: 1.0, dumpX: 0.5, dumpY: 1.45, dumpBackX: 0.55, dumpBackY: 1.2,
    parkDX: 1.05, parkDY: 2, crossPen: 1.5, clueW: 12, partyHopPen: 0.5, partyCoverMax: 0.08, partyTopPad: 10, diggerMinBun: 0.62, parkEps: 4, digInX: 0.15, reachK: 0.97, restRowPen: 0.1, restShelfPad: 24, digAbove: 0.3, digBite: 0.1, digDrag: 0.05, coverMax: 0.12,
    //  drive: quintic profile (zero accel at both ends, keeps the start velocity), T = clamp(driveT0 + dist / driveSpeed, driveMin, driveMax)
    driveT0: 0.18, driveSpeed: 1600, driveMin: 0.22, driveMax: 0.7, armFold: 0.25, armPose: 0.3,
    //  body springs: tilt target = clamp(tiltK · forward accel / size, ±tiltMax) (nose up when accelerating, dips braking)
    tiltK: 0.0012, tiltMax: 0.14, tiltOmega: 16, tiltZeta: 0.35, bounceOmega: 18, bounceZeta: 0.3, bounceKick: 0.025, biteTilt: 0.04,
    //  scoops: first one firstScoop (the arm unfolds), then autoScoop each by itself; queued taps → scoopFast. Key times of one
    //  scoop (fractions): start → above the mound → BITE (biteAt) → curl + drag → DUMP (dumpAt, high and back) → settle
    firstScoop: 0.45, autoScoop: 0.42, scoopFast: 0.26, maxQueued: 2, biteAt: 0.45, dumpAt: 0.85, scoopKeys: [0, 0.3, 0.45, 0.58, 0.85, 1],
    digRate: 13,                 // mound.dig eases to its target (1/s)
    moundOmega: 26, moundZeta: 0.2, scoopWob: 4,
    //  sand: biteBits small bits per bite; per dump ONE big clod (r = clodBigR·size) + dumpBits small ones thrown with clodVK ×
    //  the bucket's velocity + clodUp upward; ballistic (sandG), one small bounce, land on the digger's ground line, fade
    biteBits: 3, dumpBits: [4, 6], clodVK: 0.55, clodUp: 140, clodBack: 120, clodBigR: 0.075, clodSpread: [60, 80], sandR: [4, 8], sandG: 1400, sandMax: 80,
    sandLife: 0.7, sandBounce: 0.25, sandLandGap: 0.07, clodPad: 20,

    // ---- reveal / judge
    riseTime: 0.45, riseOmega: 16, riseZeta: 0.5, riseStretch: 0.016, riseSquashMin: -0.14, riseSquashMax: 0.18, riseSquash: 0.12,
    wrongWob: 8, wrongOmega: 18, wrongZeta: 0.12, dimAfter: 1.0, dimTo: 1.0, dimRate: 3, wrongRise: 0.55, wrongSinkAfter: 0.9,
    // the LIFT of every right find (DESIGN §5.2): the bucket slides under it, lifts it liftH px (clamped under the bunting), it
    // bobs, then floats off; the arm lowers; the sapling grows
    liftUnder: 0.25, liftUp: 0.35, liftHold: 0.35, liftDown: 0.4, liftH: 130, liftBob: 6, liftPad: 10, liftStretch: 0.06, liftBack: 0.15, liftCurl: 0.8, liftSink: 0.12, liftScale: 0.8,
    liftMinH: 0,   // > 0: the lift is at least this high even if the riding find then overlaps the bunting's bottom edge
    oasisTime: 1.2,
    hopTopPad: 10, itemOmega: 22, itemZeta: 0.35, slideRate: 10,
    floatTime: 0.8, floatSway: 18, trailN: 10, trailGap: 0.03, settleKick: 7, settleOmega: 14, settleZeta: 0.32,
    auroraDecay: 1.4, rippleIn: 0.3, rippleOut: 0.6,
    askGap: 0.6,

    // ---- round phases
    popTime: 0.35, popStagger: 0.12, popDelay: 0.1, enterMin: 1.0, enterTail: 0.2,
    cheerTime: 2.3, bounceStagger: 0.07, bounceTime: 0.42, bounceH: 22, cheerMax: 6,
    // the round-end party (s): the digger drives home (layout.digHome), Lala hops onto its roof seat, rides a wheelie + 2 honks,
    // hops back home
    partyDelay: 0.2, hopOn: 0.4, rideTime: 0.85, hopOff: 0.4, hopApex: 0.3, partyTail: 0.25,
    wheelieUp: 0.3, wheelieDown: 0.25, honkAt: [0.2, 0.55], honkTime: 0.25, pounceHalfW: 0.4, pounceTopPad: 10,
    clearTime: 0.7, sinkTime: 0.4, leaveTime: 0.8, leaveStagger: 0.06, leaveRise: 120,
    wiggleEvery: [2.2, 4.5], wiggleKick: 0.1, wiggleOmega: 20, wiggleZeta: 0.15,

    // ---- help
    hintAfterMisses: 2,        // taps without progress in a step (wrong digs / empty sand) → hint
    assistAfter: 4, assistAfterOld: 5, assistMaxAge: 4,   // … this many → the next mound tap digs the right one
    hintTime: 3, hintCooldown: 6, hintCycle: 1.2,
    idleTime: 12, idleBackoff: 1.5, idleMax: 30, idleHintFrom: 2,

    // ---- surprises: one round per chapter (round 1 or 2, never the warm-up); the type rotates per chapter
    surpriseRounds: [1, 2], surpriseTypes: ['chipmunk', 'robin'],
    chipmunkAt: [3, 8], chipmunkStay: 4, chipmunkTimes: 2, chipmunkGap: 4, chipmunkR: 62, chipmunkH: 0.9, chipmunkOmega: 14, chipmunkZeta: 0.42, chipmunkHappy: 1.0, chipmunkClear: 1.25,
    robinAt: [3, 6], robinSpeed: 170, robinHappySpeed: 380, robinPasses: 2, robinGap: 5, robinR: 70, robinW: 150, robinBob: 14, loopTime: 1.0, loopR: 70,

    // ---- Lala
    moodTime: { happy: 0.9, cheer: 1.6, oops: 0.8, think: 1.4, talk: 1.0, wave: 1.4, dig: 0.8, point: 1.2, jump: 0.45, dive: 1.0 },
    hopTime: 0.42, lookRate: 6, blink: [2.2, 5], blinkTime: 0.13
  };
  KD.CONFIG = CONFIG;

  var TAU = Math.PI * 2;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hyp(x, y) { return Math.sqrt(x * x + y * y); }
  function lerp(a, b, u) { return a + (b - a) * u; }
  function smooth(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }
  function easeOutBack(u) { var c1 = 1.70158, c3 = c1 + 1, v = u - 1; return 1 + c3 * v * v * v + c1 * v * v; }
  function easeOut2(u) { u = clamp(u, 0, 1); return 1 - (1 - u) * (1 - u); }
  function easeInOut3(u) { u = clamp(u, 0, 1); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }
  function merge(a, b) { var o = {}, k; for (k in a) o[k] = a[k]; if (b) for (k in b) o[k] = b[k]; return o; }
  function insOf(ins) { return { top: +(ins && ins.top) || 0, right: +(ins && ins.right) || 0, bottom: +(ins && ins.bottom) || 0, left: +(ins && ins.left) || 0 }; }
  function keepBoxes(hk) {
    var a = Array.isArray(hk) ? hk : hk ? [hk] : [], out = [];
    for (var i = 0; i < a.length; i++) { var b = a[i]; if (b && b.w > 0 && b.h > 0) out.push({ x: +b.x, y: +b.y, w: +b.w, h: +b.h }); }
    return out;
  }
  function inBox(b, x, y, pad) { pad = pad || 0; return x >= b.x - pad && x <= b.x + b.w + pad && y >= b.y - pad && y <= b.y + b.h + pad; }
  /** Initial velocity that gives a damped spring (ω, ζ) released from 0 a first peak of `peak`. */
  function kickFor(peak, w, z) { var s = Math.sqrt(1 - z * z); return peak * w * Math.exp(z / s * Math.atan2(s, z)); }
  function spring(o, k, kv, target, w, z, h) { o[kv] += (w * w * (target - o[k]) - 2 * z * w * o[kv]) * h; o[k] += o[kv] * h; }
  /** Ballistic hop from (x0, y0) to (x1, y1) whose apex is `apex` px above the higher end, under gravity g:
   *  y(u) = yA + c (u − u*)², x linear in u, u = t / T (constant horizontal speed, constant vertical acceleration 2c/T² = g). */
  function hopPath(x0, y0, x1, y1, apex, g, yMin) {
    var yA = Math.min(y0, y1) - apex;
    if (yMin !== undefined && yA < yMin) yA = Math.min(yMin, Math.min(y0, y1) - 12);   // never above the top edge (QA visual P2-3)
    var a = Math.sqrt(y0 - yA), b = Math.sqrt(y1 - yA), c = (a + b) * (a + b);
    return { x0: x0, y0: y0, x1: x1, y1: y1, yA: yA, c: c, us: a / (a + b), T: Math.sqrt(2 * c / g) };
  }

  /** The digger's pose (a port of DigArt's diggerPose; LOCAL face-1 frame in units of size, y down): body pitch (tilt +
   *  wheelieMax·wheelie, nose up +) about the rear axle (−axleX, −wheelR), lifted by bounce; the bucket TIP target (reachX,
   *  reachY) minus the bucket vector (bucketK at phi(curl)) = the wrist, 2-link IK (boom, stick) from the pivot, elbow on the
   *  counter-clockwise side for targets in front (blended in a ±11° cone above / below), boom angle clamped to
   *  [boomMin, boomMax]. → { P, E, W, tip, seat, cup, reach } local units. */
  function diggerPose(d, cfg) {
    var s = Math.max(1, d.size || 100), f = d.face >= 0 ? 1 : -1, pitch = (d.tilt || 0) + cfg.wheelieMax * clamp(d.wheelie || 0, 0, 1), b = (d.bounce || 0) / s;
    var Rx = -cfg.axleX, Ry = -cfg.wheelR, c = Math.cos(-pitch), sn = Math.sin(-pitch);
    function body(x, y) { var dx = x - Rx, dy = y - Ry; return [Rx + dx * c - dy * sn, Ry + dx * sn + dy * c - b]; }
    var P = body(cfg.pivotX, -cfg.pivotY), seat = body(cfg.seatX, -cfg.seatY);
    var curl = clamp(d.curl || 0, 0, 1), phi = cfg.phi0 + (cfg.phi1 - cfg.phi0) * curl, bv = [Math.cos(phi) * cfg.bucketK, Math.sin(phi) * cfg.bucketK];
    var tx = (d.reachX || 0) * f / s, ty = (d.reachY || 0) / s, wx = tx - bv[0], wy = ty - bv[1], dx = wx - P[0], dy = wy - P[1], dist = hyp(dx, dy);
    var L1 = cfg.boomK, L2 = cfg.stickK, dMin = Math.abs(L1 - L2) + 0.01, dMax = L1 + L2 - 0.005, reach = true;
    if (!(dist > 1e-6)) { dx = 1; dy = 0; dist = 1; }
    var ux = dx / dist, uy = dy / dist;
    if (dist > dMax) { dist = dMax; reach = false; } else if (dist < dMin) { dist = dMin; reach = false; }
    var a = Math.atan2(uy, ux), bb = Math.acos(clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1));
    var sg = clamp(ux / 0.2, -1, 1), th = a - bb * sg;
    if (Math.abs(sg) < 1) reach = false;
    while (th > Math.PI) th -= TAU; while (th <= -Math.PI) th += TAU;
    if (th > cfg.boomMax || th < cfg.boomMin) {
      var dHi = Math.abs(th - cfg.boomMax), dLo = Math.abs(th - cfg.boomMin);
      dHi = Math.min(dHi, TAU - dHi); dLo = Math.min(dLo, TAU - dLo);
      th = dHi < dLo ? cfg.boomMax : cfg.boomMin; reach = false;
    }
    var E = [P[0] + Math.cos(th) * L1, P[1] + Math.sin(th) * L1], Wc = [P[0] + ux * dist, P[1] + uy * dist];
    var ex = Wc[0] - E[0], ey = Wc[1] - E[1], el = hyp(ex, ey);
    if (!(el > 1e-6)) { ex = Math.cos(th); ey = Math.sin(th); el = 1; }
    var W = [E[0] + ex / el * L2, E[1] + ey / el * L2], tip = [W[0] + bv[0], W[1] + bv[1]];
    var cc = Math.cos(phi), cs = Math.sin(phi), cup = [W[0] + cfg.cupX * cc + cfg.cupY * cs, W[1] + cfg.cupX * cs - cfg.cupY * cc];
    return { P: P, E: E, W: W, tip: tip, seat: seat, cup: cup, reach: reach, phi: phi, body: body };
  }
  /** A point of the digger's BODY (face-local px: lx forward, ly down) → relative to the origin (pitch + bounce). */
  function diggerBody(d, cfg, lx, ly) {
    var s = Math.max(1, d.size || 100), q = diggerPose({ size: s, face: d.face, tilt: d.tilt, wheelie: d.wheelie, bounce: d.bounce }, cfg).body(lx / s, ly / s);
    return { x: (d.face >= 0 ? 1 : -1) * q[0] * s, y: q[1] * s };
  }
  /** The digger's arm (DESIGN §4.2; the node-safe twin of DigArt.diggerArm) → { pivot, elbow, wrist, tip, seat, cup, reach }
   *  relative to (d.x, d.y): tip = the bucket teeth (the clamped reach), cup = where a riding find sits in the bucket. */
  function diggerArm(d, cfg) {
    cfg = cfg || CONFIG;
    var q = diggerPose(d, cfg), s = Math.max(1, d.size || 100), f = d.face >= 0 ? 1 : -1;
    function o(p) { return { x: p[0] * s * f, y: p[1] * s }; }
    return { pivot: o(q.P), elbow: o(q.E), wrist: o(q.W), tip: o(q.tip), seat: o(q.seat), cup: o(q.cup), reach: q.reach };
  }
  /** The bucket-tip reach (relative, px) that puts the bucket's CUP at (cx, cy) (relative) for a given curl. */
  function tipForCup(d, cfg, cx, cy, curl) {
    var s = Math.max(1, d.size || 100), f = d.face >= 0 ? 1 : -1, phi = cfg.phi0 + (cfg.phi1 - cfg.phi0) * clamp(curl, 0, 1), c = Math.cos(phi), sn = Math.sin(phi);
    var lx = cx * f / s, ly = cy / s, wx = lx - (cfg.cupX * c + cfg.cupY * sn), wy = ly - (cfg.cupX * sn - cfg.cupY * c);
    return { x: (wx + c * cfg.bucketK) * s * f, y: (wy + sn * cfg.bucketK) * s };
  }
  /** The wrist (relative px) for a tip target and curl (the IK end point the arm must reach). */
  function wristFor(d, cfg, tx, ty, curl) {
    var s = Math.max(1, d.size || 100), f = d.face >= 0 ? 1 : -1, phi = cfg.phi0 + (cfg.phi1 - cfg.phi0) * clamp(curl, 0, 1);
    return { x: tx - f * Math.cos(phi) * cfg.bucketK * s, y: ty - Math.sin(phi) * cfg.bucketK * s };
  }
  /** Quintic move of one axis over u ∈ [0, 1]: from 0 with start slope a1 (= v0·T) to D with zero slope and zero curvature at
   *  the end (and zero curvature at the start). → [p, p', p''] (per u). */
  function quintic(D, a1, u) {
    var R = D - a1, V = -a1, a3 = 10 * R - 4 * V, a4 = -15 * R + 7 * V, a5 = 6 * R - 3 * V, u2 = u * u, u3 = u2 * u;
    return [a1 * u + a3 * u3 + a4 * u3 * u + a5 * u3 * u2, a1 + 3 * a3 * u2 + 4 * a4 * u3 + 5 * a5 * u3 * u, 6 * a3 * u + 12 * a4 * u2 + 20 * a5 * u3];
  }
  /** Piecewise cubic Hermite through points P at knot times K (0 … 1): tangents (P[j+1] − P[j−1]) / (K[j+1] − K[j−1]) inside,
   *  zero at both ends → a smooth bucket path with no stops in the middle. */
  function hermite(P, K, u) {
    var n = P.length, i = 0;
    u = clamp(u, 0, 1);
    while (i < n - 2 && u > K[i + 1]) i++;
    var dK = K[i + 1] - K[i], v = dK > 0 ? clamp((u - K[i]) / dK, 0, 1) : 1;
    function tan(j) { if (j <= 0 || j >= n - 1) return { x: 0, y: 0 }; var dt = K[j + 1] - K[j - 1]; return { x: (P[j + 1].x - P[j - 1].x) / dt, y: (P[j + 1].y - P[j - 1].y) / dt }; }
    var m1 = tan(i), m2 = tan(i + 1), v2 = v * v, v3 = v2 * v;
    var h00 = 2 * v3 - 3 * v2 + 1, h10 = v3 - 2 * v2 + v, h01 = -2 * v3 + 3 * v2, h11 = v3 - v2;
    return { x: h00 * P[i].x + h10 * dK * m1.x + h01 * P[i + 1].x + h11 * dK * m2.x, y: h00 * P[i].y + h10 * dK * m1.y + h01 * P[i + 1].y + h11 * dK * m2.y };
  }
  function boxOverlap(a, b) { var w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); return w > 0 && h > 0 ? w * h : 0; }

  /** DESIGN §2 short-side rule: CSS viewport → logical W×H. */
  function logicalSize(cssW, cssH, cfg) {
    cfg = cfg || CONFIG;
    var S = cfg.shortSide, aspect = cssW / Math.max(1, cssH);
    if (cssW >= cssH) return { W: clamp(Math.round(S * aspect), cfg.minLong, cfg.maxLong), H: S };
    return { W: S, H: clamp(Math.round(S / aspect), cfg.minLong, cfg.maxLong) };
  }

  /**
   * DESIGN §2 layout: { W, H, ins, portrait, tall, groundY, bubble, hud, shelf {x, y, w, h, slots[{x, y}], size, spacing},
   *   bun {x, y (feet), h, w}, satchel {x, y}, field {x0, x1, y0, y1}, rows [{y, x0, x1, lo, hi, cap}] (front first), item,
   *   moundW, moundH, spacing, hitR, capacity, robinY, keep [boxes the child never has to touch], safe }
   */
  /** DESIGN §2 layout with the phone tier (QA visual P2-1 / P2-2): on phones (long / short > phoneRatio) the items grow
   *  (portrait × phoneItemPort, landscape × phoneItemLand) and the shelf shows bigger finds (84 px, 8 slots in portrait) — each
   *  step falls back to the plain DESIGN sizes when the field would hold fewer than minCapacity mounds. */
  function computeLayout(W, H, ins, cfg, age, hudKeep) {
    var portrait = H > W, phone = (portrait ? H / W : W / H) > cfg.phoneRatio, tall = H / W > cfg.tallRatio;
    var base = tall ? cfg.tallItem : 1, L = null;
    var tiers = phone ? [{ k: portrait ? cfg.phoneItemPort : cfg.phoneItemLand, shelf: true }, { k: base, shelf: true }, { k: base, shelf: false }] : [{ k: base, shelf: false }];
    for (var t = 0; t < tiers.length; t++) {
      L = layoutTier(W, H, ins, cfg, age, hudKeep, tiers[t].k, tiers[t].shelf);
      L.phone = phone;
      if (L.capacity >= cfg.minCapacity) break;
    }
    return L;
  }
  /** The HUD's measured box among the hudKeep boxes (the one in the right half; main.js passes [HUD, bubble]). */
  function hudBox(hk, W) { var best = null; for (var i = 0; i < hk.length; i++) { var b = hk[i]; if (b.x + b.w / 2 > W / 2 && (!best || b.y + b.h > best.y + best.h)) best = b; } return best; }
  function layoutTier(W, H, ins, cfg, age, hudKeep, itemK, phoneShelf) {
    ins = insOf(ins);
    var portrait = H > W, tall = H / W > cfg.tallRatio, i;
    var groundY = H - ins.bottom - (portrait ? cfg.groundPort : cfg.groundLand);
    var hk = keepBoxes(hudKeep), hb = hudBox(hk, W);
    var bx = ins.left + cfg.bubbleX, bubble;
    if (portrait) bubble = { x: bx, y: ins.top + cfg.bubbleYPort, w: W - bx - ins.right - cfg.bubbleX, h: cfg.bubbleHPort };
    else bubble = { x: bx, y: ins.top + cfg.bubbleYLand, w: Math.min(cfg.bubbleMaxW, W - ins.right - cfg.bubbleRight - bx), h: cfg.bubbleHLand };
    // the real (measured) HUD: the bubble gets out of its way like main.js placeBubble does (narrower, else below it)
    if (hb && bubble.x + bubble.w > hb.x - 10 && bubble.y < hb.y + hb.h) {
      var room = hb.x - 12 - bubble.x;
      if (!portrait && room >= cfg.bubbleMinW) bubble.w = room;   // landscape: narrower, beside the HUD
      else bubble.y = Math.max(bubble.y, hb.y + hb.h + 8);        // portrait (QA visual P1-1): below the measured HUD
    }
    bubble.w = Math.max(0, bubble.w);
    var hud = { x: W - ins.right - cfg.hudW, y: 0, w: cfg.hudW + ins.right, h: ins.top + cfg.hudH };
    var sx = ins.left + cfg.shelfSide, sw = W - ins.left - ins.right - 2 * cfg.shelfSide;
    var sSize = phoneShelf ? cfg.shelfItemPhone : cfg.shelfItem, sH = phoneShelf ? cfg.shelfHPhone : cfg.shelfH;
    var nSlots = phoneShelf && portrait ? cfg.shelfSlotsPhonePort : cfg.shelfSlots;
    // portrait: under the bubble with room for its tail + a 2-line Vietnamese prompt; landscape: under the bubble too
    var gapP = tall ? cfg.shelfGapPort : cfg.shelfGapPad;
    var shelf = { x: sx, y: portrait ? bubble.y + bubble.h + gapP : Math.max(ins.top + cfg.shelfYLand, bubble.y + bubble.h + 12), w: sw, h: sH, slots: [], size: sSize };
    shelf.spacing = Math.min(Math.max(cfg.shelfSpacing, sSize + 12), (sw - sSize) / (nSlots - 1));   // the end items stay on the plank
    shelf.fromRight = !portrait;   // landscape: the first finds land at the RIGHT end, away from the bubble (QA visual P2-3)
    var plank = shelf.y + shelf.h - cfg.shelfPlank;
    for (i = 0; i < nSlots; i++) {
      var k = shelf.fromRight ? (nSlots - 1) / 2 - i : i - (nSlots - 1) / 2;
      shelf.slots.push({ x: sx + sw / 2 + k * shelf.spacing, y: plank });
    }
    var item = Math.round(cfg.item[clamp(Math.round(+age || 4), 3, 7)] * itemK), mw = cfg.moundW * item, mh = cfg.moundH * item, sp = cfg.moundSpacing * item;
    var hitR = cfg.hitK * item + cfg.hitPad, hitUp = cfg.hitCY * item + hitR;   // the hit circle reaches hitUp above the mound bottom
    var bh = portrait ? cfg.bunHPort : cfg.bunHLand;
    var bun = { x: ins.left + (portrait ? cfg.bunXPort : cfg.bunXLand), y: groundY - cfg.bunFeet, h: bh, w: cfg.bunWFrac * bh };
    // rows: the back row's bottom stays ≥ shelf bottom + item + 40, and its hit circles clear of every top keep-out box
    var limit = shelf.y + shelf.h + item + cfg.backRowGap;
    var keep = [{ x: bubble.x, y: bubble.y, w: bubble.w, h: bubble.h, kind: 'bubble' }, { x: hud.x, y: hud.y, w: hud.w, h: hud.h, kind: 'hud' },
      { x: shelf.x, y: shelf.y, w: shelf.w, h: shelf.h, kind: 'shelf' }];
    hk.forEach(function (b) { b.kind = 'hudKeep'; keep.push(b); });
    for (i = 0; i < keep.length; i++) if (keep[i].y + keep[i].h < H / 2) limit = Math.max(limit, keep[i].y + keep[i].h + hitUp + 8);
    // row gap ≥ spacing (two rows never bring centres closer than 1.45 item); the vertical jitter shrinks to what the gap allows
    var gap = Math.max(cfg.rowGap, sp + 2 * cfg.jitterYMin + 1), jy = Math.min(cfg.jitterY, (gap - sp - 1) / 2), rows = [], nRows = portrait ? cfg.rowsPort : cfg.rowsLand;
    var xR = W - ins.right - cfg.fieldRight, half = Math.max(mw / 2, hitR);
    var bb = { x: bun.x - bun.w / 2 - cfg.bunPad, y: bun.y - bh - cfg.bunPad, w: bun.w + 2 * cfg.bunPad, h: bh + 2 * cfg.bunPad };
    for (i = 0; i < nRows; i++) {
      var y = groundY - cfg.frontRow - i * gap;
      if (i > 0 && y < limit) break;
      var x0 = portrait ? ins.left + (i === 0 ? cfg.fieldX0Front : cfg.fieldX0Port) : ins.left + cfg.fieldX0Land;
      var lo = x0 + mw / 2, hi = xR - mw / 2;
      // a row whose mounds (or hit circles) reach Bun's height band starts right of Bun (portrait back rows vs his ears)
      var rTop = y - Math.max(hitUp, 1.25 * item), rBot = y - cfg.hitCY * item + hitR + jy;
      if (rBot > bb.y && rTop < bb.y + bb.h) lo = Math.max(lo, bb.x + bb.w + half + 6);
      rows.push({ y: y, x0: x0, x1: xR, lo: lo, hi: hi, cap: hi >= lo ? Math.floor((hi - lo) / sp + 1e-9) + 1 : 0 });
    }
    var cap = rows.reduce(function (s, r) { return s + r.cap; }, 0);
    var y0 = rows[rows.length - 1].y, fieldTop = y0 - hitUp, sb = shelf.y + shelf.h;
    var field = { x0: Math.min.apply(null, rows.map(function (r) { return r.x0; })), x1: xR, y0: Math.min(y0, limit), y1: rows[0].y };   // y0: spread rows may use up to the limit
    // the digger's home (DESIGN §2): just right of Lala on her ground line, clear of her tap box, inside the safe screen
    var dS = Math.max(cfg.diggerK * item, cfg.diggerMinBun * bh), dH = cfg.diggerHalfL * dS;   // QA visual P2: never tiny next to Lala
    var hx = Math.max(bun.x + 0.95 * bh, bb.x + bb.w + dH + 4);
    hx = clamp(hx, ins.left + dH + 4, W - ins.right - dH - 4);
    return {
      digHome: { x: hx, y: bun.y, face: 1 }, diggerSize: dS,
      W: W, H: H, ins: ins, portrait: portrait, tall: tall, groundY: groundY, bubble: bubble, hud: hud, shelf: shelf, bun: bun,
      satchel: { x: bun.x + cfg.satchelX * bh, y: bun.y - cfg.satchelY * bh }, field: field, rows: rows, item: item, moundW: mw,
      moundH: mh, spacing: sp, rowGap: gap, jitterY: jy, hitR: hitR, capacity: cap, limit: limit, robinY: Math.max(sb + 56, (sb + fieldTop) / 2), keep: keep,
      safe: { x: ins.left, y: ins.top, w: W - ins.left - ins.right, h: H - ins.top - ins.bottom }
    };
  }

  /** Mound bottom centres for n mounds (slot order: front row left → right, then the rows behind), deterministic per seed.
   *  Fewest rows that hold n; shares in proportion to row capacity; spread evenly (gap ≤ rowSpread × spacing, centred) with a
   *  small jitter that never brings two centres closer than `spacing`. Over capacity (never with the shipped tables): the
   *  spacing shrinks so everything still fits. */
  function placeMounds(L, n, cfg, seed) {
    var rng = new KD.RNG((KD.RNG.hash(seed || 1) ^ 0x2c1b3c6d) >>> 0), rows = L.rows, sp = L.spacing, out = [], i, k;
    var caps = rows.map(function (r) { return r.cap; }), tot = caps.reduce(function (a, b) { return a + b; }, 0);
    function capsAt(s) { return rows.map(function (r) { return r.hi >= r.lo ? Math.floor((r.hi - r.lo) / s + 1e-9) + 1 : 1; }); }
    while (tot < n && sp > 0.6 * L.item) {   // emergency (an odd viewport): squeeze the spacing
      sp = Math.max(0.6 * L.item, sp * 0.92); caps = capsAt(sp); tot = caps.reduce(function (a, b) { return a + b; }, 0);
    }
    if (tot < n) caps = rows.map(function () { return n; });
    var used = 0, sum = 0;
    for (k = 0; k < rows.length; k++) { sum += caps[k]; used = k + 1; if (sum >= n) break; }
    var share = [], left = n;
    for (k = 0; k < used; k++) share[k] = Math.max(1, Math.min(caps[k], Math.floor(n * caps[k] / sum)));
    left = n - share.reduce(function (a, b) { return a + b; }, 0);
    for (k = 0; left > 0 && k < used * 4; k++) { var j = k % used; if (share[j] < caps[j]) { share[j]++; left--; } }
    for (k = used - 1; left < 0 && k >= 0; k--) while (left < 0 && share[k] > 1) { share[k]--; left++; }
    // the used rows spread over the free height between the back-row limit and the front row (QA visual P2-1): the front row
    // stays on the ground, the gap grows up to rowSpreadY × the row gap; rows only move UP (further from Bun, still ≥ limit)
    var gU = used > 1 ? clamp((rows[0].y - L.limit) / used, L.rowGap, cfg.rowSpreadY * L.rowGap) : L.rowGap;
    for (k = 0; k < used; k++) {
      var r = rows[k], c = share[k], ry = rows[0].y - k * gU, span = Math.max(0, r.hi - r.lo), g = c > 1 ? Math.min(span / (c - 1), cfg.rowSpread * sp) : 0;
      var x0 = (r.lo + r.hi) / 2 - g * (c - 1) / 2;
      if (k % 2 === 1 && c > 1) x0 = clamp(x0 + g * 0.25 * (rng.chance(0.5) ? 1 : -1), r.lo, r.hi - g * (c - 1));
      var jx = c > 1 ? clamp((g - sp) / 2 - 0.5, 0, cfg.jitterX) : cfg.jitterX;
      for (i = 0; i < c; i++) {
        var x = clamp(x0 + i * g + rng.float(-jx, jx), r.lo, r.hi);
        var JY = L.jitterY === undefined ? cfg.jitterY : L.jitterY;
        var y = ry + (k === 0 ? rng.float(-JY, JY / 2) : rng.float(-JY, JY));
        out.push({ x: x, y: Math.min(y, L.groundY - 8), row: k });
      }
    }
    return out;
  }

  // ------------------------------------------------------------------ World
  function World(opts) {
    opts = opts || {};
    this.cfg = merge(CONFIG, opts.config);
    this.seed = opts.seed !== undefined ? opts.seed : 1;
    this.rng = new KD.RNG(this.seed);
    this._crng = new KD.RNG((KD.RNG.hash(this.seed) ^ 0x51ed27) >>> 0);   // cosmetic randomness (sand, blinks, wiggles)
    this.age = KD.Content.ageOf(opts.age !== undefined ? opts.age : 4);
    this.lang = opts.lang === 'vi' ? 'vi' : 'en';
    this._pendingAge = this.age; this._pendingLang = this.lang;
    this.state = 'menu'; this.phase = null;
    this.level = 0; this.levels = []; this.topic = null; this.weather = 0;
    this.round = 0; this.roundsPerLevel = this.cfg.roundsPerLevel;
    this.stars = 0; this.levelStars = 0; this.roundStars = 0; this.misses = 0; this.stepMisses = 0; this.streak = 0;
    this.time = 0; this.stateTime = 0; this.phaseTime = 0; this.alpha = 0; this._acc = 0;
    this.cur = null; this.step = -1; this.talk = null; this.talkAnswered = null;
    this.mounds = []; this.dig = null; this.sand = []; this.flying = []; this.shelfItems = []; this.eggBits = []; this.treasures = [];
    this.aurora = { n: 0, glow: 0, ripple: 0 };
    this.shovel = { x: 0, y: -200, _px: 0, _py: -200, angle: 0, _pangle: 0, spin: 0, _pspin: 0, sand: 0, alpha: 0, state: 'off', size: 0 };   // frozen stub
    this.digger = { x: 0, y: 0, _px: 0, _py: 0, face: 1, tilt: 0, _ptilt: 0, tv: 0, bounce: 0, _pbounce: 0, bv: 0, wheel: 0, _pwheel: 0,
      reachX: 0, reachY: 0, _preachX: 0, _preachY: 0, curl: 1, _pcurl: 1, load: 0, _pload: 0, wheelie: 0, _pwheelie: 0, honk: 0,
      size: 100, state: 'home', vx: 0, vy: 0, _drive: null, _arm: null, _liftId: null, _home: null };
    this.bun = { x: 0, y: 0, h: 200, mood: 'idle', moodT: 0, blinkT: 3, blink: false, look: 0, lookX: 0, hop: 0, _phop: 0, _hopT: -1,
      pounce: 0, slide: 0, slideX: 0, _pslideX: 0, jumpY: 0, _pjumpY: 0, slideDir: 1, _apex: 0 };
    this._party = null; this._cheerLen = this.cfg.cheerTime;
    this._tapDemoDone = false; this._tapDemoAt = -1;
    this.hudKeep = opts.hudKeep || null; this.lastTopics = null; this.surprise = null; this._surpriseOff = 0; this._surpriseRound = 1;
    this.chipmunk = null; this.robin = null; this.hintHand = null;
    this.events = []; this.sessions = 0;
    this._idleN = 0; this._idleT = 0; this._idleGap = this.cfg.idleTime; this._lastHintT = -1e9; this.levelStartTime = 0;
    this._talkAskT = 0; this._talkAsks = 0; this._press = null; this.tapMoveMin = this.cfg.tapMovePx;
    this._prevKey = null; this._prevN = 0; this._claimed = []; this._stepDone = false; this._waitAsk = -1; this._noProg = 0;
    this._view = null; this._vp = null; this._lastLand = -1; this._wiggleT = 2;
    this.setViewport(opts.width || 1280, opts.height || 720, opts.ins || null);
    this._diggerSnapHome();
  }
  World.logicalSize = logicalSize;
  World.computeLayout = function (W, H, ins, cfg, age, hudKeep) { return computeLayout(W, H, ins, merge(CONFIG, cfg), age === undefined ? 4 : age, hudKeep); };
  World.placeMounds = function (L, n, cfg, seed) { return placeMounds(L, n, merge(CONFIG, cfg), seed); };
  World.kickFor = kickFor;
  World.hopPath = hopPath;
  World.diggerArm = function (d, cfg) { return diggerArm(d, merge(CONFIG, cfg)); };
  World.diggerBody = function (d, lx, ly, cfg) { return diggerBody(d, merge(CONFIG, cfg), lx, ly); };
  World.tipForCup = function (d, cx, cy, curl, cfg) { return tipForCup(d, merge(CONFIG, cfg), cx, cy, curl); };

  var P = World.prototype;
  /** true when a tap on a buried mound would start a dig that gets judged (round, dig phase, the step open, no dig running). */
  Object.defineProperty(P, 'interactive', { get: function () { return this.state === 'round' && this.phase === 'dig' && !this._stepDone && !this.dig; } });
  Object.defineProperty(P, 'stepInfo', { get: function () { return this.cur && this.step >= 0 ? this.cur.steps[this.step] || null : null; } });
  P._emit = function (e) { this.events.push(e); };
  P.drainEvents = function () { var e = this.events; this.events = []; return e; };
  P.setAge = function (a) { this._pendingAge = KD.Content.ageOf(a); };
  P.setLang = function (l) { this._pendingLang = l === 'vi' ? 'vi' : 'en'; };
  P._setState = function (s) { this.state = s; this.stateTime = 0; };
  P._setPhase = function (p) { this.phase = p; this.phaseTime = 0; };
  P._mood = function (m, t) { this.bun.mood = m; this.bun.moodT = t || this.cfg.moodTime[m] || 1; };
  P._hop = function () { this.bun._hopT = 0; };
  P.skipTalk = function () { if (this.state === 'talk') this._levelDone(); };
  P.moundById = function (id) { for (var i = 0; i < this.mounds.length; i++) if (this.mounds[i].id === id) return this.mounds[i]; return null; };
  P._tapMove = function () { return Math.max(this.cfg.tapMovePx, +this.tapMoveMin || 0); };
  P._bunMouth = function () { var B = this.layout.bun; return { x: B.x + 0.12 * B.h, y: B.y - 0.72 * B.h }; };

  /** The current question {promptKey, params, mode, step} (enter / dig), else null. */
  P.prompt = function () {
    if (this.state !== 'round' || !this.cur || (this.phase !== 'dig' && this.phase !== 'enter')) return null;
    var i = Math.max(0, this.step), s = this.cur.steps[i];
    if (!s) return null;
    return { promptKey: s.promptKey, params: s.params, mode: s.mode, step: i, nameKind: s.nameKind, nameValue: s.nameValue, need: s.need };
  };

  // ---------------------------------------------------------------- geometry + test hooks (logical px)
  P._hitC = function (m) { return { x: m.x, y: m.y - this.cfg.hitCY * this.layout.item, r: this.layout.hitR }; };
  /** A safe tap point for a mound (logical px): the hit centre — inside the hit area, clear of the HUD / bubble / shelf. */
  P.moundTap = function (id) { var m = this.moundById(id); if (!m) return null; var c = this._hitC(m); return { x: c.x, y: c.y }; };
  P.moundHit = function (id) { var m = this.moundById(id); return m ? this._hitC(m) : null; };
  /** The mound under (x, y): inside its hit circle or the visible box of its thing; the nearest hit centre wins. */
  P._moundAt = function (x, y) {
    var best = null, bd = 1e9, cfg = this.cfg;
    for (var i = 0; i < this.mounds.length; i++) {
      var m = this.mounds[i];
      if (m.pop < 0.3) continue;
      var c = this._hitC(m), d = hyp(x - c.x, y - c.y), hit = d <= c.r;
      if (!hit && m.hasThing) {
        var bw = (cfg.thingW[m.thing.kind] || 0.8) * m.size / 2 + 8, top = m.thingY - m.size - cfg.thingTopPad;
        var S = this.layout && this.layout.shelf; if (S) top = Math.max(top, S.y + S.h + 4);
        hit = x >= m.x - bw && x <= m.x + bw && y >= top && y <= m.y;
      }
      if (hit && d < bd) { bd = d; best = m; }
    }
    return best;
  };
  P._bunBox = function () { var B = this.layout.bun, p = this.cfg.bunPad; return { x: B.x - B.w / 2 - p, y: B.y - B.h - p, w: B.w + 2 * p, h: B.h + 2 * p }; };
  P.bunHit = function () { var b = this._bunBox(); return { x: b.x + b.w / 2, y: b.y + b.h / 2, w: b.w, h: b.h }; };
  P._sealC = function () { var m = this.chipmunk; return m ? { x: m.x, y: m.y - 0.45 * this.cfg.chipmunkH * this.layout.item * Math.max(0.3, m.up), r: this.cfg.chipmunkR } : null; };
  /** The chipmunk's tap circle while it can be tapped (up), else null. */
  P.chipmunkHit = function () { var m = this.chipmunk; return m && m.state === 'up' && m.up > 0.5 ? this._sealC() : null; };
  /** The robin's tap circle while it can be tapped (gliding, on screen, not under a keep-out box or over a mound), else null. */
  P.robinHit = function () {
    var p = this.robin, L = this.layout;
    if (!p || p.state !== 'fly') return null;
    if (p.x < L.ins.left + 30 || p.x > L.W - L.ins.right - 30) return null;
    for (var i = 0; i < L.keep.length; i++) if (inBox(L.keep[i], p.x, p.y, 20)) return null;
    if (this._moundAt(p.x, p.y)) return null;
    return { x: p.x, y: p.y, r: this.cfg.robinR };
  };
  /** What to tap next for the right answer: {mound: id} (while a dig runs: {mound: digging id, digging: true}) | null. */
  P.answer = function () {
    if (this.state !== 'round' || this.phase !== 'dig' || this._stepDone) return null;
    if (this.dig) return this.dig.phase === 'rise' ? null : { mound: this.dig.id, digging: true };
    var m = this._rightMound();
    return m ? { mound: m.id } : null;
  };
  P._rightMound = function () {
    var s = this.stepInfo;
    if (!s) return null;
    for (var i = 0; i < s.targets.length; i++) { var m = this.moundById(s.targets[i]); if (m && m.state === 'buried') return m; }
    return null;
  };

  // ---------------------------------------------------------------- viewport
  P.setViewport = function (W, H, ins) { this._view = { W: W, H: H, ins: insOf(ins) }; this._relayout(false); };
  P._relayout = function (force) {
    var v = this._view;
    var key = v.W + 'x' + v.H + ':' + JSON.stringify(v.ins) + ':' + this.age + ':' + JSON.stringify(this.hudKeep || null);
    if (key === this._vp && !force) return false;
    var had = !!this.layout;
    this._vp = key;
    this.layout = computeLayout(v.W, v.H, v.ins, this.cfg, this.age, this.hudKeep);
    this.layout.hudKeep = keepBoxes(this.hudKeep);
    var B = this.layout.bun;
    this.bun.x = B.x; this.bun.y = B.y; this.bun.h = B.h;
    if (had) this._snapAll();
    return true;
  };
  /** Rotation / resize mid-round: mounds re-placed into the new field keeping their dig state, shelf items snap to their slots,
   *  flying things land at once, the dig in progress continues, the chipmunk ducks, the robin moves to the new sky band. */
  P._snapAll = function () {
    var L = this.layout, i;
    this._press = null;
    if (this.cur && this.mounds.length) {
      var pos = placeMounds(L, this.mounds.length, this.cfg, this.cur.seed);
      for (i = 0; i < this.mounds.length; i++) this._placeMound(this.mounds[i], pos[i]);
    }
    while (this.flying.length) this._land(this.flying[0]);
    var nS = L.shelf.slots.length, on = this.shelfItems.filter(function (q) { return !q.leaving && q.leave <= 0; }).sort(function (a, b) { return a.slot - b.slot; });
    if (on.length > nS) { var drop = on.splice(0, on.length - nS); this.shelfItems = this.shelfItems.filter(function (q) { return drop.indexOf(q) < 0; }); }
    on.forEach(function (q, k) { q.slot = k; });   // a rotation to a phone portrait (8 slots): the oldest go, the rest close up
    for (i = 0; i < this.shelfItems.length; i++) {
      var it = this.shelfItems[i], sl = L.shelf.slots[it.slot];
      if (sl && it.leave <= 0) { it.x = it._px = sl.x; it.y = it._py = sl.y; it.s = L.shelf.size; it.dy = it.dyv = 0; }
      else if (it.leave > 0) { it.leave = 1; }
    }
    this.shelfItems = this.shelfItems.filter(function (q) { return q.leave < 1; });
    this.sand = [];
    this.aurora.n = this._onRibbon();
    this._diggerSnap();
    if (this.chipmunk) this.chipmunk = null;
    if (this.robin) { this.robin.y0 = L.robinY; this.robin.x = clamp(this.robin.x, -200, L.W + 200); this.robin.y = this.robin._py = L.robinY; this.robin._px = this.robin.x; }
    if (this.hintHand) this._hintGeo();
  };
  P._placeMound = function (m, p) {
    var L = this.layout, cfg = this.cfg;
    m.x = p.x; m.y = p.y; m.row = p.row; m.w = L.moundW; m.h0 = L.moundH;
    m.size = L.item * (m.thing.size ? cfg.sizeK[m.thing.size] || 1 : 1);
    m.peek = ((m.thing.kind === 'badge' && cfg.peekShape[m.thing.shape]) || cfg.peek[m.thing.kind] || 0.4) * (this.age >= 5 ? cfg.peekOld : 1);
    this._geo(m); m._pthingX = m.thingX; m._pthingY = m.thingY; m._pclipY = m.clipY;
    if (m.jet > 0 || m.after === 'down') { m.jetY = m._pjetY = this._jetBase(m) - this._jetMax(m) * m.jet; }
  };

  // ---------------------------------------------------------------- session flow
  P.newSession = function (opts) {
    this.age = this._pendingAge; this.lang = this._pendingLang;
    this._relayout(false);
    this.sessions++;
    this._clearRound(); this.cur = null; this.state = 'menu'; this.shelfItems = [];
    var last = (opts && opts.lastTopics) || this.lastTopics || null;
    this.levels = KD.Content.topicsFor(this.age, this.rng, last);
    this._surpriseOff = this.rng.int(0, Math.max(0, this.cfg.surpriseTypes.length - 1));
    this._tapDemoDone = false; this._tapDemoAt = -1; this.aurora.n = 0; this.aurora.glow = 0; this.aurora.ripple = 0;
    this.stars = 0; this.treasures = []; this._prevKey = null; this._prevN = 0; this._prevAns = null; this._prevAnsRun = 0;
    this.weather = 0;
    this._diggerSnapHome();
    this._emit({ type: 'session', levels: this.levels.slice() });
    this.startLevel(0);
  };
  P._clearRound = function () {
    this.mounds = []; this.dig = null; this.sand = []; this.flying = []; this.step = -1; this._press = null;
    this.chipmunk = null; this.robin = null; this.hintHand = null; this._stepDone = false; this._waitAsk = -1; this._claimed = []; this._early = null;
    if (this._party) { this._endParty(); this._party = null; }
    this._sealNext = -1; this._ternNext = -1; this._sealTimes = 0; this._ternPasses = 0; this._tapDemoAt = -1;
    var d = this.digger; d._liftId = null; d.load = 0; d.honk = 0;
    if (d.state === 'dig' || d.state === 'lift' || d.state === 'wait') { d.state = d._drive ? 'drive' : 'home'; this._armToRel(cfgRest(this.cfg), this.cfg.restCurl, this.cfg.armPose); }
  };
  P.startLevel = function (i) {
    if (!this.levels.length) this.levels = KD.Content.topicsFor(this.age);
    this.level = clamp(i | 0, 0, this.levels.length - 1);
    this.topic = this.levels[this.level];
    this.weather = this.level % 4;
    this.round = 0; this.levelStars = 0; this.levelStartTime = this.time;
    this.roundsPerLevel = this.cfg.roundsPerLevel;
    this.cur = null; this.talk = null; this.talkAnswered = null; this.surprise = null; this.shelfItems = [];
    var SR = this.cfg.surpriseRounds || [2];
    this._surpriseRound = SR[this.rng.int(0, SR.length - 1)];
    this._clearRound();
    this._setState('intro'); this.phase = null;
    this._mood('wave', 1.6);
    this._emit({ type: 'level', level: this.level, topic: this.topic, weather: this.weather });
  };

  P._beginRound = function () {
    var cfg = this.cfg, self = this;
    var rr = new KD.RNG((this.rng.next() * 4294967296) >>> 0);
    var ST = cfg.surpriseTypes, sp = ST && ST.length && this.round === this._surpriseRound && this.round > 0 ? ST[(this.level + this._surpriseOff) % ST.length] : null;
    var el = this.time - this.levelStartTime, sb = cfg.shortBudget, short = !!(sb && this.round > 0 && el > sb[Math.min(this.round, sb.length - 1)]);
    var cur = KD.Content.makeRound(this.topic, { age: this.age, lang: this.lang, rng: rr, roundIndex: this.round, surprise: sp, short: short, level: this.level,
      prevKey: this._prevKey, prevN: this._prevN, prevAns: this._prevAns, prevAnsRun: this._prevAnsRun });
    this._prevKey = cur.key; if (cur.steps[0].mode === 'count') this._prevN = cur.steps[0].need;
    this._clearRound();
    this.cur = cur; this.surprise = sp;
    this.misses = 0; this.stepMisses = 0; this.streak = 0;
    var L = this.layout, pos = placeMounds(L, cur.mounds.length, cfg, cur.seed);
    this.mounds = cur.mounds.map(function (q, i) {
      var m = { id: q.id, thing: q.thing, x: 0, y: 0, w: 0, h0: 0, row: 0, size: 0, peek: 0, state: 'buried',
        dig: 0, _pdig: 0, digT: 0, rise: 0, _prise: 0, rv: 0, peekIn: 0, thingX: 0, _pthingX: 0, liftDX: 0, thingY: 0, _pthingY: 0, clipY: 0, _pclipY: 0,
        tsx: 1, tsy: 1, _ptsx: 1, _ptsy: 1, twob: 0, _ptwob: 0, twv: 0, trot: 0, _ptrot: 0, trv: 0,
        glow: 0, _glowT: 0, wob: 0, _pwob: 0, wv: 0, pop: 0, _ppop: 0, dim: 0, sparkle: 0, jumpY: 0, hasThing: true,
        jet: 0, _pjet: 0, jetY: 0, _pjetY: 0, oasis: 0, _poasis: 0, _aT: 0,
        q: 0, qv: 0, _sqd: false, _esT: -1, after: null, foundT: 0, openT: 0, _popAt: cfg.popDelay + i * cfg.popStagger, _popped: false, sink: 0 };
      self._placeMound(m, pos[i]);
      return m;
    });
    this._enterTime = Math.max(cfg.enterMin, cfg.popDelay + (this.mounds.length - 1) * cfg.popStagger + cfg.popTime + cfg.enterTail);
    this._idleT = 0; this._idleGap = cfg.idleTime; this._idleN = 0;
    this._setState('round'); this._setPhase('enter');
    this._mood('happy', 1.2);
    this._diggerToRest();   // the digger leaves Lala's side for a free spot of the new dig site while the mounds pop up
    this._emit({ type: 'round', round: this.round, topic: this.topic, surprise: sp, steps: cur.steps.length, mode: cur.steps[0].mode, mounds: cur.mounds.length,
      short: cur.short, key: cur.key });
  };

  /** Ask the current step (re-targeting a find step whose mound was dug open earlier by a wrong dig). */
  P._ask = function (first) {
    var cfg = this.cfg, cur = this.cur;
    for (;;) {
      var s = this.stepInfo;
      if (!s) { this._startCheer(); return; }
      if (s.mode !== 'find') break;
      var tm = this.moundById(s.targets[0]);
      if (tm && tm.state === 'buried') break;
      var buried = this.mounds.filter(function (q) { return q.state === 'buried'; }).map(function (q) { return q.id; });
      var ns = KD.Content.retarget(cur, this.step, buried);
      if (ns) { cur.steps[this.step] = ns; break; }
      if (this.step >= cur.steps.length - 1) { this._startCheer(); return; }
      this.step++;
    }
    s = this.stepInfo;
    this._stepDone = false; this._waitAsk = -1; this.stepMisses = 0; this._noProg = 0; this._alreadyN = 0; this._claimed = [];
    this._idleT = 0; this._idleGap = cfg.idleTime; this._idleN = 0;
    this._mood('talk', 1.0);
    var M = this._bunMouth();
    this._emit({ type: 'ask', promptKey: s.promptKey, params: s.params, mode: s.mode, step: this.step, steps: cur.steps.length, first: !!first, round: this.round,
      nameKind: s.nameKind, nameValue: s.nameValue, need: s.need, x: M.x, y: M.y });
    // the very first ask of the session: the ghost hand shows a TAP on the right mound once (DESIGN §5.2)
    if (first && cfg.tapDemo && !this._tapDemoDone && this.level === 0 && this.round === 0 && s.mode === 'find') { this._tapDemoDone = true; this._tapDemoAt = cfg.tapDemoDelay; }
    if (first && this.surprise === 'chipmunk') this._sealNext = this._crng.float(cfg.chipmunkAt[0], cfg.chipmunkAt[1]);
    if (first && this.surprise === 'robin') this._ternNext = this._crng.float(cfg.robinAt[0], cfg.robinAt[1]);
  };

  P._startTalk = function () {
    var rr = new KD.RNG((this.rng.next() * 4294967296) >>> 0);
    this.talk = KD.Content.makeTalk(this.topic, { age: this.age, lang: this.lang, rng: rr, level: this.level });
    this.talk.glowAnswer = false;
    this.talkAnswered = null; this._talkAskT = 0; this._talkAsks = 0;
    this.cur = null; this.phase = null;
    this._clearRound(); this.shelfItems = [];
    this._setState('talk');
    this._mood('talk', 1.2);
    this._emit({ type: 'talk', talk: this.talk });
  };
  P.talkAnswer = function (choiceId, auto) {
    if (this.state !== 'talk' || this.talkAnswered || !this.talk) return false;
    var ok = choiceId === this.talk.answer && !auto;
    this.talkAnswered = { choiceId: choiceId, correct: ok, auto: !!auto };
    if (ok) { this.stars += 1; this.levelStars += 1; this._mood('cheer'); this._hop(); } else this._mood(auto ? 'happy' : 'think');
    this.stateTime = 0;
    this._emit({ type: 'talkResult', correct: ok, choiceId: choiceId, answerId: this.talk.answer, auto: !!auto });
    return ok;
  };
  P._levelDone = function () { this._setState('levelDone'); this.phase = null; this._emit({ type: 'levelDone', level: this.level, stars: this.levelStars }); };

  // ---------------------------------------------------------------- input (logical px; ONE active pointer)
  P._touch = function () { this._idleT = 0; this._idleGap = this.cfg.idleTime; };
  /** → 'chipmunk' | 'robin' (they react on the press; a mound under the finger always wins) | 'press' | null.
   *  The press binds to the mound under the finger (DESIGN §5.2: rubbing / circling speeds up THAT mound). */
  P.pointerDown = function (x, y) {
    if (this.state !== 'round' || this._press) return null;
    var m = this._moundAt(x, y);
    if (!m) {
      var mh = this.chipmunkHit();
      if (mh && hyp(x - mh.x, y - mh.y) <= mh.r) { this._tapSeal(); return 'chipmunk'; }
      var ph = this.robinHit();
      if (ph && hyp(x - ph.x, y - ph.y) <= ph.r) { this._tapTern(); return 'robin'; }
    }
    this._press = { x: x, y: y, t: this.time, maxD: 0, lx: x, ly: y, id: m ? m.id : null, path: 0, segX: 0, dirX: 0, rubs: 0, rubbed: false,
      lastRub: -1e9, lastSand: -1e9, said: {} };
    return 'press';
  };
  /** The finger moved: rub strokes over the bound mound (or puffs on empty sand). */
  P.pointerMove = function (x, y) {
    var p = this._press;
    if (!p) return;
    p.maxD = Math.max(p.maxD, hyp(x - p.x, y - p.y));
    var dx = x - p.lx, dy = y - p.ly, d = hyp(dx, dy);
    p.lx = x; p.ly = y;
    if (!(d > 0) || this.state !== 'round') return;
    var cfg = this.cfg, m = p.id ? this.moundById(p.id) : null;
    if (!m) {   // a press on empty sand that slides onto a mound binds to it
      var m2 = this._moundAt(x, y);
      if (m2) { m = m2; p.id = m2.id; p.path = 0; p.segX = 0; p.dirX = 0; }
    }
    var over = !!m && (hyp(x - m.x, y - (m.y - cfg.hitCY * this.layout.item)) <= this.layout.hitR + cfg.rubPad || this._moundAt(x, y) === m);
    if (m && !over) return;   // the finger left the mound: nothing accumulates
    // stroke detection: path length, or a reversal of the x motion after a long enough segment
    var sx = Math.abs(dx) > cfg.rubJitter ? (dx > 0 ? 1 : -1) : 0, stroke = false, dir = sx || p.dirX || 1;
    p.path += d;
    if (sx && p.dirX && sx !== p.dirX && p.segX >= cfg.rubMinSeg && p.path >= cfg.rubMinSeg) { stroke = true; dir = p.dirX; }
    if (sx) { if (sx !== p.dirX) p.segX = 0; p.dirX = sx; p.segX += Math.abs(dx); }
    if (p.path >= cfg.rubStroke) stroke = true;
    if (!stroke) return;
    p.path = 0;
    if (this.time - p.lastRub < cfg.rubGap) return;
    p.lastRub = this.time;
    if (m) { p.rubbed = true; p.rubs++; this._rubStroke(m, x, y, dir, p); }
    else if (this._inField(x, y)) {   // rubbing empty sand: a sand puff now and then, never a mistake
      p.rubbed = true;
      if (this.time - p.lastSand >= cfg.rubSandGap && this.phase === 'dig') { p.lastSand = this.time; this._touch(); this._emit({ type: 'sandTap', x: x, y: y, rub: true }); }
    }
  };
  /** One rub stroke on mound m = one tap on it (sends the digger / queues a fast scoop; DESIGN §5.2). */
  P._rubStroke = function (m, x, y, dir, p) {
    var r = this._tapMound(m, x, y, { rub: true, dir: dir, press: p });
    if (r === 'early' || (r === 'dig' && this.dig && this.dig.id === m.id)) this._emit({ type: 'rub', id: m.id, x: x, y: y, dir: dir, result: r });
    return r;
  };
  /** A tap = press + release within tapTime and < tapMovePx (handled at the RELEASE point); a long press / drag → 'soft';
   *  a press that rubbed → 'rub' (never also a tap, never soft).
   *  → 'dig' | 'busy' | 'already' | 'pokeBun' | 'sand' | 'shelf' | 'rub' | null */
  P.pointerUp = function (x, y) {
    var p = this._press;
    this._press = null;
    if (!p || this.state !== 'round') return null;
    if (x === undefined) { x = p.x; y = p.y; } else if (x !== p.lx || y !== p.ly) { this._press = p; this.pointerMove(x, y); this._press = null; }
    if (p.rubbed) return 'rub';
    var mv = Math.max(p.maxD, hyp(x - p.x, y - p.y));
    if (mv < this._tapMove() && this.time - p.t > this.cfg.tapTime && this._moundAt(p.x, p.y)) return this.tap(p.x, p.y);   // a slow, gentle press on a mound digs (playtest P2-3)
    if (mv >= this._tapMove() || this.time - p.t > this.cfg.tapTime) { this._soft(p.x, p.y, mv >= this._tapMove() ? 'drag' : 'hold'); return null; }
    return this.tap(x, y);
  };
  P._soft = function (x, y, kind) {
    var m = this._moundAt(x, y), cfg = this.cfg, ev = { type: 'soft', kind: kind, id: null, x: x, y: y };
    if (m) { m.wv += kickFor(cfg.softWob, cfg.moundOmega, cfg.moundZeta) * (this._crng.chance(0.5) ? 1 : -1); ev.id = m.id; }
    this._emit(ev);
  };
  P.cancelDrag = function () { this._press = null; };
  /** One tap at (x, y) (logical px), already classified as a tap. */
  P.tap = function (x, y) {
    if (this.state !== 'round') return null;
    var m = this._moundAt(x, y), b = this._bunBox(), onBun = inBox(b, x, y);
    if (!m && onBun) return this._pokeBun();
    if (m) { var tr = this._tapMound(m, x, y, null); return tr === 'early' ? null : tr; }
    if (this._diggerHit(x, y) && this.digger.state !== 'party') return this._tapDigger(x, y);
    if (this.phase === 'enter') { this._emit({ type: 'soft', kind: 'early', id: null, held: false, x: x, y: y }); return null; }
    if (this.phase !== 'dig') return this._waitTap(x, y);
    if (inBox(this.layout.shelf, x, y)) { this._tapShelf(x, y); return 'shelf'; }
    // after many taps without progress even a tap on the sand of the dig site sends the digger to the right mound (a child
    // who never hits a mound still finishes the round)
    if (!this.dig && !this._stepDone && this._noProg >= this._assistAfter() && this._inField(x, y)) return this._assist(x, y);
    this._emit({ type: 'sandTap', x: x, y: y });
    if (!this.dig && !this._stepDone) this._noProgress();
    return 'sand';
  };
  /** The digger's body box (no arm) contains (x, y) (+6 px). */
  P._diggerHit = function (x, y) { var b = this._diggerBodyBox(); return inBox(b, x, y, 6); };
  /** A tap on the toy digger: a honk + a little bounce ("beep!"); never a mistake, no progress. → 'digger' */
  P._tapDigger = function (x, y) {
    var d = this.digger, cfg = this.cfg;
    if (this.time - (this._digTapT == null ? -1e9 : this._digTapT) < cfg.waitTapGap) return 'digger';
    this._digTapT = this.time; this._touch();
    d.honk = 1; d.bv += kickFor(cfg.bounceKick * d.size, cfg.bounceOmega, cfg.bounceZeta);
    var hp = this._honkPoint();
    this._emit({ type: 'honk', x: hp.x, y: hp.y, i: 0, tap: true });
    return 'digger';
  };
  /** A tap (o = null) or a rub stroke (o = {rub, dir, press}) on mound m. → 'dig' | 'early' | 'busy' | 'already' | null */
  P._tapMound = function (m, x, y, o) {
    var rub = !!(o && o.rub), p = o && o.press;
    if (this.phase === 'enter') {   // the mounds are still popping up: keep it for the dig phase (a rub: only its first stroke)
      if (rub && p.said.early) return null;
      if (p) p.said.early = 1;
      this._early = m.id; m.wv += kickFor(this.cfg.softWob, this.cfg.moundOmega, this.cfg.moundZeta);
      this._emit({ type: 'soft', kind: 'early', id: m.id, held: true, x: x, y: y });
      return 'early';
    }
    if (this.phase !== 'dig') return this._waitTap(x, y);
    if (this.dig) {
      if (m.id === this.dig.id) { if (rub && this.dig.phase === 'rise') return null; return this._digMore(m, o); }
      return this._busy(m, x, y, p);
    }
    if (m.state !== 'buried') {
      if (rub && p.said.already) return null;   // rubbing an open hole: one soft "already", not one per stroke
      if (p) p.said.already = 1;
      // playtest P1-1: a child who keeps tapping the same open mound must still get the hint and then the assist — from the
      // alreadyNoProg-th such tap in a step it counts as a tap without progress (never a miss, never costs a star)
      var nA = this._alreadyN || 0;
      if (!this._stepDone && nA >= this.cfg.alreadyNoProg - 1 && this._noProg >= this._assistAfter()) return this._assist(x, y);
      this._touch(); this._emit({ type: 'already', id: m.id, thing: m.thing, x: m.x, y: m.thingY - 0.5 * m.size });
      if (!this._stepDone && ++this._alreadyN >= this.cfg.alreadyNoProg) this._noProgress();
      return 'already';
    }
    if (this._stepDone) return this._busy(m, x, y, p);
    if (this._noProg >= this._assistAfter()) return this._assist(x, y);
    this._startDig(m, false, rub ? o.dir : 0);
    return 'dig';
  };
  /** A tap while the round-end show runs (cheer / clear): a soft pat + puff, no words (playtest P2-2). */
  P._waitTap = function (x, y) {
    if (this.time - (this._waitTapT == null ? -1e9 : this._waitTapT) < this.cfg.waitTapGap) return null;
    this._waitTapT = this.time;
    this._emit({ type: 'soft', kind: 'wait', id: null, held: false, x: x, y: y });
    return null;
  };
  P._busy = function (m, x, y, p) {
    if (p && p.said.busy && this.time - p.said.busy < this.cfg.rubSandGap) return null;
    if (p) p.said.busy = this.time;
    this._emit({ type: 'busy', id: m.id, x: x, y: y });
    return 'busy';
  };
  /** Inside the dig site (the field rows + the band above the back row where the things peek). */
  P._inField = function (x, y) { var L = this.layout, F = L.field; return x >= F.x0 - 20 && x <= F.x1 + 20 && y >= F.y0 - 1.3 * L.item && y <= L.groundY + 14; };
  P._assistAfter = function () { return this.age <= this.cfg.assistMaxAge ? this.cfg.assistAfter : this.cfg.assistAfterOld; };
  /** A tap that made no progress (a wrong dig, empty sand): the 2nd one shows a hint. */
  P._noProgress = function () { this._noProg++; if (this._noProg >= this.cfg.hintAfterMisses) this._autoHint(false); };
  /** After many taps without progress in one step, the next mound tap digs the right one (the digger goes there). */
  P._assist = function (x, y) {
    var m = this._rightMound();
    if (!m) return null;
    this._noProg = 0;
    this._emit({ type: 'assist', id: m.id, x: m.x, y: m.y - 0.5 * m.h0, fromX: x, fromY: y });
    this._startDig(m, true);
    return 'dig';
  };
  P._pokeBun = function () {
    var a = this.prompt(), B = this.layout.bun;
    if (!a) return null;
    this._touch();
    this._mood('talk', 1.0);
    this._emit({ type: 'pokeBun', promptKey: a.promptKey, params: a.params, mode: a.mode, step: a.step, x: B.x, y: B.y - 0.7 * B.h });
    return 'pokeBun';
  };
  P._tapShelf = function (x, y) {
    var best = null, bd = 1e9;
    for (var i = 0; i < this.shelfItems.length; i++) { var it = this.shelfItems[i], d = Math.abs(it.x - x); if (it.leave <= 0 && d < bd) { bd = d; best = it; } }
    if (best && bd < this.layout.shelf.spacing) { best._bT = 0; best.q = Math.max(best.q, 0.12); }
    this._emit({ type: 'shelfTap', x: x, y: y, hit: !!best && bd < this.layout.shelf.spacing });
  };
  P._tapSeal = function () {
    var m = this.chipmunk, c = this._sealC();
    this._touch();
    m.state = 'happy'; m.t = 0; m.q = 0.25;
    this._emit({ type: 'chipmunkTap', x: c.x, y: c.y });
  };
  P._tapTern = function () {
    var p = this.robin, cfg = this.cfg;
    this._touch();
    p.state = 'loop'; p.loop = 0; p.lcx = p.x; p.lcy = p.y - cfg.loopR;
    this._emit({ type: 'robinTap', x: p.x, y: p.y, dir: p.dir });
  };

  // ---------------------------------------------------------------- the wooden toy digger
  function cfgRest(cfg) { return { x: cfg.restX, y: -cfg.restY, c: cfg.restCurl }; }
  function cfgNeutral(cfg) { return { x: cfg.neutralX, y: -cfg.neutralY }; }
  /** Face-local pose (fractions of size, y up negative) → reach relative to the origin. */
  P._poseRel = function (q) { var d = this.digger, f = d.face >= 0 ? 1 : -1; return { x: f * q.x * d.size, y: q.y * d.size }; };
  /** The arm eases (smoothstep, T s) from where it is to a face-local pose that moves with the body; curl eases too. */
  P._armToRel = function (q, curl, T) { var d = this.digger; d._arm = { fx: d.reachX, fy: d.reachY, fc: d.curl, q: q, c: curl, t: 0, T: Math.max(1e-3, T) }; };
  /** The highest a bucket tip may go at x: below the safe top and below every top keep-out box (bubble, HUD) over x. */
  P._tipTop = function (x) {
    var L = this.layout, cfg = this.cfg, s = this.digger.size, pad = cfg.bucketR * s + 8, top = L.ins.top + pad;
    for (var i = 0; i < L.keep.length; i++) {
      var K = L.keep[i];
      if (K.kind === 'shelf') continue;
      if (K.y + K.h < L.H / 2 && x + pad > K.x && x - pad < K.x + K.w) top = Math.max(top, K.y + K.h + pad);
    }
    return top;
  };
  /** The body box (logical px, no arm) of the digger now. */
  P._diggerBodyBox = function (dd) {
    var d = dd || this.digger, cfg = this.cfg, s = d.size, hl = cfg.diggerHalfL * s, wr = cfg.wheelR * s, ax = cfg.axleX * s;   // body ±0.64 (rear counterweight −0.64)
    var x0 = -ax - wr, x1 = ax + wr, y0 = -2 * wr, y1 = 0;   // the wheels stay on the ground (the front pair lifts in a wheelie)
    if (d.wheelie > 0) { var fw = diggerBody(d, cfg, ax, -wr); y0 = Math.min(y0, fw.y - wr); }
    [[-hl, -1.25 * wr], [hl, -1.25 * wr], [-hl, -cfg.diggerTop * s], [hl, -cfg.diggerTop * s]].forEach(function (c) {   // the pitched body above the axles
      var p = diggerBody(d, cfg, c[0], c[1]); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
    });
    return { x: d.x + x0, y: d.y + y0, w: x1 - x0, h: y1 - y0 };
  };
  /** The digger's whole box now (body + arm + bucket), logical px — tests: inside the safe screen, clear of the bubble. */
  P.diggerBox = function (dd) {
    var d = dd || this.digger, b = this._diggerBodyBox(d), A = diggerArm(d, this.cfg), r = this.cfg.bucketR * d.size;
    var x0 = b.x, y0 = b.y, x1 = b.x + b.w, y1 = b.y + b.h;
    [A.elbow, A.wrist, A.tip].forEach(function (p) { x0 = Math.min(x0, d.x + p.x - r); x1 = Math.max(x1, d.x + p.x + r); y0 = Math.min(y0, d.y + p.y - r); y1 = Math.max(y1, d.y + p.y + r); });
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  };
  /** A body box at (x, y) (no pitch) for spot scoring. */
  P._bodyAt = function (x, y) { var s = this.layout.diggerSize, hl = this.cfg.diggerHalfL * s; return { x: x - hl, y: y - this.cfg.diggerTop * s, w: 2 * hl, h: this.cfg.diggerTop * s }; };
  /** A mound's visible box (body + the peeking / risen thing). */
  P._moundBox = function (m) {
    var top = m.y - m.h0;
    if (m.hasThing) top = Math.min(top, m.thingY - m.size, m.state === 'buried' ? m.y - m.h0 - m.peek * m.size : 1e9);
    return { x: m.x - m.w / 2, y: top, w: m.w, h: m.y - top };
  };
  /** The part of a mound a child must SEE: the peeking (or risen) thing + the mound top; a sapling once found. */
  P._clueBox = function (m) {
    var cfg = this.cfg, top = m.y - m.h0 * (1 - m.dig), hw = Math.max(0.5 * (cfg.thingW[m.thing.kind] || 0.8) * m.size, 0.3 * m.w), y0;
    if (m.hasThing) y0 = Math.min(m.thingY - m.size, m.state === 'buried' ? m.y - m.h0 - m.peek * m.size : 1e9);
    else { y0 = m.y - 0.75 * this.layout.item; hw = 0.3 * m.w; }
    var y1 = Math.max(top + 0.1 * m.h0, y0 + 1);
    return { x: m.thingX - hw, y: y0, w: 2 * hw, h: y1 - y0 };
  };
  /** How much a digger body at box b covers the mounds (area-weighted: buried ×3, the one being dug excluded) + Lala (×20). */
  P._coverScore = function (b, skipId) {
    var sc = 0, i;
    for (i = 0; i < this.mounds.length; i++) {
      var m = this.mounds[i];
      var mb = this._moundBox(m), o = boxOverlap(b, mb), cb = this._clueBox(m), oc = boxOverlap(b, cb);
      if (o > 0 && m.id !== skipId) sc += o / (mb.w * mb.h);
      if (oc > 0) sc += oc / (cb.w * cb.h) * (m.state === 'buried' || m.state === 'digging' ? this.cfg.clueW : 1);   // a clue the child must see
    }
    var bb = this._bunBox(), ob = boxOverlap(b, bb);
    if (ob > 0) sc += 20 * ob / (bb.w * bb.h);
    return sc;
  };
  /** Inside the safe screen (x) for a digger centred at x. */
  P._xRange = function () {   // the body and the folded / raised arm with its bucket (reaches ≈ 0.74 size forward) stay inside
    var L = this.layout, cfg = this.cfg, S = L.diggerSize, hl = cfg.diggerHalfL;
    [[cfg.restX, cfg.restY, cfg.restCurl], [cfg.neutralX, cfg.neutralY, 0.3]].forEach(function (q) {   // the folded / raised arm's reach forward
      var A = diggerArm({ size: 100, face: 1, reachX: q[0] * 100, reachY: -q[1] * 100, curl: q[2] }, cfg);
      hl = Math.max(hl, Math.max(A.elbow.x, A.wrist.x, A.tip.x) / 100 + cfg.bucketR + 0.04);
    });
    hl *= S;
    return [L.ins.left + hl + 8, L.W - L.ins.right - hl - 8];
  };
  /** Where the digger rests between digs this round: on Lala's ground line, the spot that covers the fewest mounds (ties →
   *  nearest layout.digHome). No mounds → digHome. */
  P._restSpot = function () {
    var L = this.layout, cfg = this.cfg, H0 = L.digHome, xr = this._xRange(), best = { x: H0.x, y: H0.y, face: 1 }, bs = 1e9, i;
    if (!this.mounds.length) return best;
    var bb = this._bunBox(), lp = 0.2 * L.diggerSize, lala = { x: bb.x - lp, y: bb.y, w: bb.w + 2 * lp, h: bb.h };
    // candidate ground lines: Lala's (preferred) and each used mound row's (a free gap between the mounds of a row)
    var lines = [{ y: H0.y, pen: 0 }], ys = [], S = L.shelf, k;
    for (i = 0; i < this.mounds.length; i++) if (ys.indexOf(this.mounds[i].row) < 0) ys.push(this.mounds[i].row);
    for (k = 0; k < ys.length; k++) { var ry = -1e9; for (i = 0; i < this.mounds.length; i++) if (this.mounds[i].row === ys[k]) ry = Math.max(ry, this.mounds[i].y); if (ys[k] > 0) lines.push({ y: ry + cfg.parkDY, pen: cfg.restRowPen * ys[k] }); }
    for (k = 1; k < L.rows.length; k++) lines.push({ y: L.rows[k].y, pen: cfg.restRowPen * k });   // a row line no mound uses this round
    for (var j = 0; j < lines.length; j++) {
      var y = Math.min(L.groundY, lines[j].y);
      if (y - cfg.diggerTop * L.diggerSize < S.y + S.h - cfg.restShelfPad) continue;   // the resting digger stays (about) below the bunting (and so the bubble)
      for (var x = xr[0]; x <= xr[1] + 0.5; x += 8) {
        var b = this._bodyAt(x, y);
        if (boxOverlap(b, lala) > 0) continue;   // never on Lala
        var sc = this._coverScore(b, null) + lines[j].pen + Math.abs(x - H0.x) / L.W * 0.05;
        if (sc < bs - 1e-9) { bs = sc; best = { x: x, y: y, face: 1 }; }
      }
    }
    return best;
  };
  /** Where the round-end party happens: a spot on Lala's ground line or a mound row line where the digger covers no mound
   *  (QA P2: not on the first front-row mound), its ride pose (Lala on the roof at the full wheelie) under the bubble / HUD;
   *  the nearer to Lala the better. No mounds → layout.digHome. */
  P._partySpot = function () {
    var L = this.layout, cfg = this.cfg, H0 = L.digHome, B = L.bun, xr = this._xRange(), best = { x: H0.x, y: H0.y, face: 1 }, bs = 1e9, i, k;
    if (!this.mounds.length) return best;
    var bb = this._bunBox(), lp = 0.2 * L.diggerSize, lala = { x: bb.x - lp, y: bb.y, w: bb.w + 2 * lp, h: bb.h };
    var lines = [{ y: H0.y, pen: 0 }];
    for (k = 1; k < L.rows.length; k++) lines.push({ y: L.rows[k].y, pen: cfg.restRowPen * k });
    var ys = {}; for (i = 0; i < this.mounds.length; i++) ys[this.mounds[i].row] = Math.max(ys[this.mounds[i].row] || -1e9, this.mounds[i].y);
    for (k in ys) if (+k > 0) lines.push({ y: ys[k] + cfg.parkDY, pen: cfg.restRowPen * +k });
    for (var j = 0; j < lines.length; j++) {
      var y = Math.min(L.groundY, lines[j].y);
      for (var x = xr[0]; x <= xr[1] + 0.5; x += 4) {
        var b = this._bodyAt(x, y);
        if (boxOverlap(b, lala) > 0) continue;
        var rp = this._poseRel(cfgRest(cfg)), Dw = { x: x, y: y, size: L.diggerSize, face: 1, tilt: 0, bounce: 0, wheelie: 1, reachX: rp.x * L.diggerSize / this.digger.size, reachY: rp.y * L.diggerSize / this.digger.size, curl: cfg.restCurl };
        var db = this.diggerBox(Dw), pd = 6;   // the digger doing its wheelie stays on screen, clear of the bubble / HUD
        if (db.x < L.ins.left + pd || db.x + db.w > L.W - L.ins.right - pd || db.y < L.ins.top + pd || db.y + db.h > L.H - L.ins.bottom) continue;
        if (boxOverlap(db, L.bubble) > 0 || boxOverlap(db, L.hud) > 0) continue;
        var S0 = this._seatAt({ x: x, y: y }, 0), S1 = this._seatAt({ x: x, y: y }, 1), hw = cfg.pounceHalfW * B.h;   // the ride pose (the hop apex is lowered on its own)
        if (Math.min(S0.y, S1.y) - B.h - 4 < this._lalaTop(Math.min(S0.x, S1.x) - hw, Math.max(S0.x, S1.x) + hw)) continue;
        var hopOk = true;   // the hop on / off (a straight line at worst: the apex only lifts it where there is room) clears the bubble / HUD
        for (var q = 1; q < 40 && hopOk; q++) {
          var uq = q / 40, hx = B.x + (S0.x - B.x) * uq, ht = B.y - B.h + (S0.y - B.y) * uq - 4;
          if (ht < this._lalaTop(hx - hw, hx + hw)) hopOk = false;
        }
        if (!hopOk) continue;
        var sc = 0;
        for (i = 0; i < this.mounds.length; i++) { var mb = this._moundBox(this.mounds[i]), o = boxOverlap(b, mb); if (o > 0) sc += 10 * o / (mb.w * mb.h); }
        sc += lines[j].pen + cfg.partyHopPen * Math.abs(x - H0.x) / L.W;
        if (sc < bs - 1e-9) { bs = sc; best = { x: x, y: y, face: 1 }; }
      }
    }
    return best;
  };
  /** The highest Lala's head may go over [x0, x1] while she rides: below the safe top, the bubble and the HUD (she may pass
   *  in front of the bunting for a moment). */
  P._lalaTop = function (x0, x1) {
    var L = this.layout, cfg = this.cfg, top = L.ins.top + cfg.pounceTopPad;
    for (var i = 0; i < L.keep.length; i++) { var K = L.keep[i]; if (K.kind !== 'shelf' && K.y + K.h < L.H / 2 && K.x < x1 && K.x + K.w > x0) top = Math.max(top, K.y + K.h + cfg.partyTopPad); }
    return top;
  };
  /** The park spot for digging mound m: beside it (parkDX·size from its centre) on its ground line, on the side that fits the
   *  safe screen and covers the fewest other mounds / Lala (DESIGN: face = +1 when it fits; here the freer side wins). */
  P._parkFor = function (m) {
    var cfg = this.cfg, s = this.layout.diggerSize, xr = this._xRange(), best = null, bs = 1e9, y = Math.min(this.layout.groundY, m.y + cfg.parkDY);
    for (var k = 0; k < 2; k++) {
      var f = k === 0 ? 1 : -1, x = m.x - f * cfg.parkDX * s, out = x < xr[0] ? xr[0] - x : x > xr[1] ? x - xr[1] : 0;
      x = clamp(x, xr[0], xr[1]);
      var bb = this._bodyAt(x, y), lala = this._bunBox();
      var dg = this.digger, cross = (dg.x - m.x) * (x - m.x) < 0 && Math.abs(dg.y - m.y) < 0.6 * this.layout.item && Math.abs(dg.x - m.x) > 0.3 * m.w;   // it would drive through the mound
      var sc = this._coverScore(bb, m.id) + out / s * 4 + (f < 0 ? 0.02 : 0) + (cross ? cfg.crossPen : 0) + (boxOverlap(bb, { x: lala.x - 0.2 * s, y: lala.y, w: lala.w + 0.4 * s, h: lala.h }) > 0 ? 100 : 0);
      if (sc < bs) { bs = sc; best = { x: x, y: y, face: f }; }
    }
    return best;
  };
  /** Drive to (x, y) facing `face` (quintic profile keeping the current velocity). `then` = the state on arrival. → T (s) */
  P._driveTo = function (x, y, face, then) {
    var d = this.digger, cfg = this.cfg, D = hyp(x - d.x, y - d.y);
    if (face !== d.face) {   // the toy turns round (a hop on its springs); the arm comes along folded
      d.face = face; d.bv += kickFor(cfg.bounceKick * d.size, cfg.bounceOmega, cfg.bounceZeta);
      var rp = this._poseRel(cfgRest(cfg)); d.reachX = d._preachX = rp.x; d.reachY = d._preachY = rp.y; d.curl = d._pcurl = cfg.restCurl; d._arm = null;
    }
    if (D < cfg.parkEps && !d._drive) { d.x = x; d.y = y; d.vx = d.vy = 0; d.state = then; return 0; }
    var T = clamp(cfg.driveT0 + D / cfg.driveSpeed, cfg.driveMin, cfg.driveMax);
    d._drive = { x0: d.x, y0: d.y, x1: x, y1: y, a1x: d.vx * T, a1y: d.vy * T, t: 0, T: T, then: then };
    d.state = 'drive';
    d.bv += kickFor(cfg.bounceKick * d.size, cfg.bounceOmega, cfg.bounceZeta);
    if (!d._liftId) this._armToRel(cfgRest(cfg), cfg.restCurl, cfg.armFold);
    this._emit({ type: 'drive', x: d.x, y: d.y, toX: x, toY: y, dist: D, T: T, then: then });
    return T;
  };
  P._diggerSnapHome = function () {
    var d = this.digger, L = this.layout, H0 = L.digHome;
    d.size = L.diggerSize; d.x = d._px = H0.x; d.y = d._py = H0.y; d.face = 1; d._drive = null; d.vx = d.vy = 0; d.state = 'home';
    d.tilt = d._ptilt = d.tv = 0; d.bounce = d._pbounce = d.bv = 0; d.wheelie = d._pwheelie = 0; d._arm = null; d._liftId = null; d.load = d._pload = 0; d.honk = 0;
    var r = this._poseRel(cfgRest(this.cfg)); d.reachX = d._preachX = r.x; d.reachY = d._preachY = r.y; d.curl = d._pcurl = this.cfg.restCurl;
  };
  /** Back to the rest spot of this round (when it is not already there). */
  P._diggerToRest = function () {
    var r = this._restSpot(), d = this.digger;
    d._home = r;
    if (d._liftId) return;
    this._driveTo(r.x, r.y, r.face, 'home');
  };
  /** After a dig: stay parked ('wait') unless the parked digger covers a still-buried mound's clue more than the rest spot
   *  would — then it drives back to the rest spot. */
  P._diggerAfterDig = function () {
    var d = this.digger, cfg = this.cfg;
    d.state = 'wait';
    var here = this._coverScore(this._diggerBodyBox(), null), r = this._restSpot();
    if (here > cfg.coverMax && this._coverScore(this._bodyAt(r.x, r.y), null) < here - 1e-6) { d._home = r; this._driveTo(r.x, r.y, r.face, 'home'); }
  };
  /** Rotation / resize: the digger snaps to where it should be in the new layout. */
  P._diggerSnap = function () {
    var d = this.digger, L = this.layout, D = this.dig, m = D && this.moundById(D.id), tgt;
    if (D && D.phase === 'waitLift') { this._releaseLift(); D.phase = 'drive'; }
    d.size = L.diggerSize; d._drive = null; d.vx = d.vy = 0;
    if (this._party) { tgt = this._partyAt = this._partySpot(); }
    else if (m) { tgt = this._parkFor(m); D.park = tgt; }
    else if (d._liftId && this.moundById(d._liftId)) tgt = this._parkFor(this.moundById(d._liftId));
    else if (d.state === 'wait') tgt = { x: clamp(d.x, this._xRange()[0], this._xRange()[1]), y: Math.min(d.y, L.groundY), face: d.face };
    else { tgt = this._restSpot(); d._home = tgt; if (d.state === 'drive') d.state = 'home'; }
    if (D && D.phase === 'drive') D.phase = 'drive';   // arrives on the next step
    d.x = d._px = tgt.x; d.y = d._py = tgt.y; d.face = tgt.face || 1;
    var r = this._poseRel(d.state === 'home' ? cfgRest(this.cfg) : cfgNeutral(this.cfg));
    d.reachX = d._preachX = r.x; d.reachY = d._preachY = r.y; d._arm = null;
    if (D && D.S) D.S = { x: d.x + d.reachX, y: d.y + d.reachY };   // a scoop in progress restarts its path from the snapped bucket
  };
  /** A new dig while the bucket still lifts a find: the find floats off from where it is now. */
  P._releaseLift = function () {
    var d = this.digger, m = d._liftId && this.moundById(d._liftId);
    d._liftId = null;
    if (m && m.after === 'lift') { this._launch(m); m.after = 'down'; m._aT = 0; m.jumpY = 0; m._jet0 = m.jet; }
  };
  P._honkPoint = function () { var d = this.digger, p = diggerBody(d, this.cfg, 0.5 * d.size, -0.55 * d.size); return { x: d.x + p.x, y: d.y + p.y }; };

  /** dir (±1, a rub stroke's direction; 0 = a tap). */
  P._startDig = function (m, assisted, dir) {
    var cfg = this.cfg, d = this.digger, lm = d._liftId && this.moundById(d._liftId);
    // QA P3 (counting): a find the bucket is lifting finishes its lift (up), then floats off and the digger drives on
    var wait = !!(lm && lm.after === 'lift' && lm.foundT < cfg.liftUnder + cfg.liftUp);
    if (!wait) this._releaseLift();
    m.state = 'digging';
    this._touch();
    var pk = this._parkFor(m);
    this.dig = { id: m.id, scoops: 0, need: this.cur.scoops, queued: 0, t: 0, tt: 0, phase: wait ? 'waitLift' : 'drive', len: cfg.autoScoop, bit: false, dumped: false,
      assisted: !!assisted, rub: !!dir, park: pk, first: true, S: null };
    if (this.hintHand) this.hintHand = null;
    this._mood('dig');
    this._emit({ type: 'dig', id: m.id, again: false, assist: !!assisted, rub: !!dir, x: m.x, y: m.y - m.h0, queued: 0, park: { x: pk.x, y: pk.y, face: pk.face } });
    if (!wait) this._driveTo(pk.x, pk.y, pk.face, 'dig');
  };
  /** Another tap / rub stroke on the digging mound: one more fast scoop queued (taps ≤ maxQueued, rubbing ≤ rubMaxQueued). */
  P._digMore = function (m, o) {
    var D = this.dig, cfg = this.cfg, rub = !!(o && o.rub);
    this._touch();
    var pending = D.scoops + D.queued + (D.phase === 'drive' || D.phase === 'waitLift' || (D.phase === 'scoop' && !D.bit) ? 1 : 0);
    var q = D.phase !== 'rise' && pending < D.need && D.queued < (rub ? cfg.rubMaxQueued : cfg.maxQueued);
    if (q) D.queued++;
    if (rub) D.rub = true;
    this._emit({ type: 'dig', id: m.id, again: true, queued: D.queued, added: q, rub: rub, x: m.x, y: m.y - m.h0 });
    return 'dig';
  };
  /** A scoop: `len` s (firstScoop / autoScoop / scoopFast); bite at biteAt·len, dump at dumpAt·len. */
  P._beginScoop = function (fast, carry) {
    var D = this.dig, cfg = this.cfg, d = this.digger;
    D.phase = 'scoop'; D.t = carry || 0; D.bit = false; D.dumped = false;
    D.len = fast ? cfg.scoopFast : D.first ? cfg.firstScoop : cfg.autoScoop;
    D.first = false;
    D.S = { x: d.x + d.reachX, y: d.y + d.reachY };   // the bucket starts where it is (no teleports)
    d._arm = null; d.state = 'dig';
  };
  /** The key points (absolute) of the current scoop: start → above → bite → curl/drag → dump → settle (or neutral if last). */
  P._scoopKeys = function (m) {
    var D = this.dig, cfg = this.cfg, d = this.digger, s = d.size, f = d.face >= 0 ? 1 : -1;
    var top = m.y - m.h0 * (1 - m.dig), xd = m.x - f * cfg.digInX * m.w, last = D.scoops + (D.bit ? 0 : 1) >= D.need;
    var dump = { x: d.x + f * cfg.dumpX * s, y: d.y - cfg.dumpY * s }, back = last ? { x: d.x + f * cfg.neutralX * s, y: d.y - cfg.neutralY * s } : { x: d.x + f * cfg.dumpBackX * s, y: d.y - cfg.dumpBackY * s };
    var tt = this._tipTop(dump.x); dump.y = Math.max(dump.y, tt); back.y = Math.max(back.y, this._tipTop(back.x));
    var K = [{ x: xd, y: Math.max(top - cfg.digAbove * s, this._tipTop(xd)) }, { x: xd + f * 0.05 * s, y: top + cfg.digBite * s },
      { x: xd - f * cfg.digDrag * s, y: top - 0.05 * s }, dump, back];
    // every key's WRIST within reachK × the arm's reach from the (resting) pivot: a deep hole is scooped as far as the arm goes
    var px = d.x + f * cfg.pivotX * s, py = d.y - cfg.pivotY * s, R = cfg.reachK * (cfg.boomK + cfg.stickK) * s, curls = [0, 0, 1, 1, 0.3];
    for (var i = 0; i < K.length; i++) {
      var wr = wristFor(d, cfg, K[i].x, K[i].y, curls[i]), dx = wr.x - px, dy = wr.y - py, r = hyp(dx, dy);
      if (r > R) { K[i].x -= dx * (1 - R / r); K[i].y -= dy * (1 - R / r); }
    }
    return [D.S].concat(K);
  };
  P._stepDig = function (h) {
    var D = this.dig, cfg = this.cfg, d = this.digger;
    if (!D) return;
    var m = this.moundById(D.id), u;
    D.t += h; D.tt += h;
    if (D.phase === 'waitLift') {   // the previous find is still going up in the bucket
      var lm = d._liftId && this.moundById(d._liftId);
      if (!lm || lm.after !== 'lift' || lm.foundT >= cfg.liftUnder + cfg.liftUp) {
        this._releaseLift(); D.phase = 'drive'; D.park = this._parkFor(m);
        this._driveTo(D.park.x, D.park.y, D.park.face, 'dig');
      }
      return;
    }
    if (D.phase === 'drive') {   // the digger drives over; the scoops start when it is parked
      if (!d._drive) { this._beginScoop(false, d._carry || 0); d._carry = 0; }
      return;
    }
    if (D.phase === 'rise') { if (D.t >= cfg.riseTime) this._judge(m); return; }
    // 'scoop': the bucket follows a smooth Hermite path through the key points; curl / load follow the key times
    var K = cfg.scoopKeys, keys = this._scoopKeys(m);
    u = clamp(D.t / D.len, 0, 1);
    var tip = hermite(keys, K, u);
    d.reachX = tip.x - d.x; d.reachY = tip.y - d.y;
    var bA = cfg.biteAt, cA = K[3], dA = cfg.dumpAt;
    d.curl = u < bA ? lerp(D.scoops ? 0.3 : 1, 0, smooth(u / bA)) : u < cA ? smooth((u - bA) / (cA - bA)) : u < dA - 0.06 ? 1 : u < dA ? 1 - smooth((u - dA + 0.06) / 0.06) : 0.3 * smooth((u - dA) / (1 - dA));
    d.load = u < bA ? 0 : u < bA + 0.08 ? smooth((u - bA) / 0.08) : u < dA ? 1 : 0;
    if (!D.bit && u >= bA) {   // the BITE: the mound drops a step, a few bits fly, the body rocks
      D.bit = true; D.scoops++; m.digT = D.scoops / D.need;
      m.wv += kickFor(cfg.scoopWob, cfg.moundOmega, cfg.moundZeta) * (d.face >= 0 ? 1 : -1);
      d.tv -= kickFor(cfg.biteTilt, cfg.tiltOmega, cfg.tiltZeta);
      var top = m.y - m.h0 * (1 - m.digT);
      this._emit({ type: 'scoop', id: m.id, i: D.scoops, n: D.need, x: tip.x, y: top });
      this._biteBits(m, tip.x, top);
    }
    if (!D.dumped && u >= dA) {   // the DUMP: a big clod + bits leave the bucket with its velocity
      D.dumped = true;
      var e = 0.01, a = hermite(keys, K, u - e), b = hermite(keys, K, Math.min(1, u + e)), dt = (Math.min(1, u + e) - (u - e)) * D.len;
      this._dumpClods(tip.x, tip.y, (b.x - a.x) / dt, (b.y - a.y) / dt, m);
      this._emit({ type: 'dump', id: m.id, i: D.scoops, n: D.need, x: tip.x, y: tip.y });
    }
    if (u >= 1) {
      if (D.scoops >= D.need) { this._reveal(m); return; }
      var carry = D.t - D.len;
      if (D.queued > 0) { D.queued--; this._beginScoop(true, carry); } else this._beginScoop(false, carry);
    }
  };
  /** The digger itself: drive (quintic), wheels, tilt + bounce springs, the arm's pose moves, lift follow, party wheelie, honk. */
  P._stepDrive = function (h) {
    var d = this.digger, cfg = this.cfg, s = d.size, f = d.face >= 0 ? 1 : -1;
    d._ax = 0;
    if (d._drive) {
      var V = d._drive; V.t += h;
      var u = clamp(V.t / V.T, 0, 1), qx = quintic(V.x1 - V.x0, V.a1x, u), qy = quintic(V.y1 - V.y0, V.a1y, u);
      var xr = this._xRange(), nx = clamp(V.x0 + qx[0], Math.min(xr[0], V.x1), Math.max(xr[1], V.x1)), ny = Math.min(V.y0 + qy[0], Math.max(this.layout.groundY, V.y1)), dx = nx - d.x, dy = ny - d.y;   // a redirected drive may overshoot: never off the ground / screen
      d.wheel += (Math.abs(dx) > 1e-9 ? (dx * f >= 0 ? 1 : -1) : 0) * hyp(dx, dy) / (cfg.wheelR * s);
      d.x = nx; d.y = ny; d.vx = qx[1] / V.T; d.vy = qy[1] / V.T; d._ax = qx[2] / (V.T * V.T);
      if (u >= 1) {
        d._drive = null; d.vx = d.vy = 0; d.x = V.x1; d.y = V.y1; d._carry = V.t - V.T;   // the overshoot: the first scoop starts on time
        d.bv -= kickFor(0.6 * cfg.bounceKick * s, cfg.bounceOmega, cfg.bounceZeta);   // the stop: the body dips onto the springs
        d.state = V.then;
        this._emit({ type: 'park', x: d.x, y: d.y, face: d.face, state: V.then });
      }
    }
  };
  /** The digger's body springs, honk and arm (after the mounds moved: the lift follows the riding find). */
  P._stepDigger = function (h) {
    var d = this.digger, cfg = this.cfg, s = d.size, f = d.face >= 0 ? 1 : -1, ax = d._ax || 0;
    // body springs: tilt follows the forward acceleration (nose up accelerating, dips braking); bounce = the suspension
    var tgt = clamp(cfg.tiltK * ax * f / Math.max(1, s), -cfg.tiltMax, cfg.tiltMax);
    spring(d, 'tilt', 'tv', tgt, cfg.tiltOmega, cfg.tiltZeta, h);
    spring(d, 'bounce', 'bv', 0, cfg.bounceOmega, cfg.bounceZeta, h);
    d.honk = Math.max(0, d.honk - h / cfg.honkTime);
    // the arm: a pose move (eased), or the lift following the riding find; the dig job sets the reach itself
    var lm = d._liftId && this.moundById(d._liftId);
    if (lm && lm.after === 'lift') {
      var t = lm.foundT, tp = tipForCup(d, cfg, lm.thingX - d.x, lm.thingY - cfg.liftSink * s - d.y, cfg.liftCurl);   // the find sits IN the bucket (sunk liftSink below the cup)
      if (t < cfg.liftUnder) { var w = smooth(t / cfg.liftUnder); d.reachX = lerp(d._lf.x, tp.x, w); d.reachY = lerp(d._lf.y, tp.y, w); d.curl = lerp(d._lf.c, cfg.liftCurl, w); }
      else { d.reachX = tp.x; d.reachY = tp.y; d.curl = cfg.liftCurl; }
      d.load = 0;
    } else if (d._arm) {
      var A = d._arm; A.t += h;
      var e = smooth(A.t / A.T), to = this._poseRel(A.q);
      d.reachX = lerp(A.fx, to.x, e); d.reachY = lerp(A.fy, to.y, e); d.curl = lerp(A.fc, A.c, e);
      if (A.t >= A.T) { A.fx = to.x; A.fy = to.y; A.fc = A.c; A.t = A.T; }   // holds the pose (it moves with the body)
      if (!this.dig) d.load = Math.max(0, d.load - h * 4);
    }
  };
  /** A few sand bits off the bite, both sides, landing on the mound's flanks. */
  P._biteBits = function (m, x, y) {
    var cfg = this.cfg, r = this._crng;
    for (var i = 0; i < cfg.biteBits; i++) {
      var side = i % 2 ? 1 : -1;
      this._addBit(x + side * r.float(2, 10), y, side * r.float(60, 160), -r.float(150, 300), r.float(cfg.sandR[0], cfg.sandR[1]), false, Math.min(this.layout.groundY + 8, m.y + r.float(-10, 6)));
    }
  };
  /** The dump: ONE big clod + dumpBits small bits with clodVK × the bucket velocity + clodUp up; they land on the digger's
   *  ground line, never outside the safe screen (the throw is shortened). */
  P._dumpClods = function (x, y, vx, vy, m) {
    var cfg = this.cfg, r = this._crng, d = this.digger, n = r.int(cfg.dumpBits[0], cfg.dumpBits[1]), gY = this.layout.groundY;
    var f = d.face >= 0 ? 1 : -1, bvx = f * Math.min(f * vx * cfg.clodVK, -cfg.clodBack), bvy = Math.min(vy * cfg.clodVK, 0) - cfg.clodUp;   // the flick throws it back, up
    this._addBit(x, y, bvx, bvy, cfg.clodBigR * d.size, true, Math.min(gY + 8, d.y + r.float(-4, 6)));
    for (var i = 0; i < n; i++)
      this._addBit(x + r.float(-6, 6), y + r.float(-4, 4), bvx + r.float(-cfg.clodSpread[0], cfg.clodSpread[0]), bvy + r.float(-cfg.clodSpread[1], 0.5 * cfg.clodSpread[1]),
        r.float(cfg.sandR[0], cfg.sandR[1]), false, Math.min(gY + 8, d.y + r.float(-8, 12)));
  };
  P._addBit = function (x, y, vx, vy, rad, big, landY) {
    var cfg = this.cfg, L = this.layout, g = cfg.sandG, x0 = L.ins.left + cfg.clodPad, x1 = L.W - L.ins.right - cfg.clodPad;
    if (landY < y) landY = y;
    var tl = (vy + Math.sqrt(vy * vy + 2 * g * (landY - y))) / g, xl = x + vx * tl;   // where it would land: keep it on screen
    if (xl < x0 && vx < 0) vx = (x0 - x) / Math.max(1e-3, tl); else if (xl > x1 && vx > 0) vx = (x1 - x) / Math.max(1e-3, tl);
    if (this.sand.length >= cfg.sandMax) { for (var k = 0; k < this.sand.length; k++) if (!this.sand[k].big) { this.sand.splice(k, 1); break; } if (this.sand.length >= cfg.sandMax) this.sand.shift(); }
    var c = { x: x, y: y, vx: vx, vy: vy, r: rad, rot: this._crng.float(0, TAU), vr: (vx >= 0 ? 1 : -1) * this._crng.float(3, 12) * (big ? 0.5 : 1), alpha: 1,
      landed: false, big: !!big, bounces: 0, life: 0, landY: landY };
    c._px = c.x; c._py = c.y; c._prot = c.rot;
    this.sand.push(c);
  };
  P._stepSand = function (h) {
    var cfg = this.cfg;
    for (var i = this.sand.length - 1; i >= 0; i--) {
      var c = this.sand[i];
      if (!c.landed) {
        c.vy += cfg.sandG * h; c.x += c.vx * h; c.y += c.vy * h; c.rot += c.vr * h;
        if (c.y >= c.landY && c.vy > 0) {
          c.y = c.landY;
          var first = c.bounces === 0;
          if (c.bounces < 1 && c.vy > 260) { c.vy = -c.vy * cfg.sandBounce; c.vx *= 0.5; c.vr *= 0.5; c.bounces++; }
          else { c.landed = true; c.vx = c.vy = 0; }
          if (first && (c.big || this.time - this._lastLand >= cfg.sandLandGap)) { this._lastLand = this.time; this._emit({ type: 'clodLand', x: c.x, y: c.y, big: c.big }); }
        }
      } else {
        c.life += h;
        c.alpha = clamp(1 - c.life / (c.big ? 1.5 * cfg.sandLife : cfg.sandLife), 0, 1);
        if (c.alpha <= 0) this.sand.splice(i, 1);
      }
    }
  };
  P._reveal = function (m) {
    var D = this.dig;
    D.phase = 'rise'; D.t = 0;
    m.rv = 0;
    this._armToRel(cfgNeutral(this.cfg), 0.3, this.cfg.armPose);   // the bucket lifts back to a raised pose beside the cab
    this.digger.load = 0;
    this._emit({ type: 'reveal', id: m.id, thing: m.thing, x: m.x, y: m.y - m.h0 });
    this._mood('happy', 0.6);
  };
  /** The thing is out: right (found → the bucket lifts it → float to the bunting) or wrong (it waves, stays in its open hole). */
  P._judge = function (m) {
    var s = this.stepInfo, cfg = this.cfg, d = this.digger;
    this.dig = null;
    var right = !!s && s.targets.indexOf(m.id) >= 0;
    if (right) {
      m.state = 'found'; m.foundT = 0; m.sparkle = 1; m.after = 'lift'; m._fountained = false;
      d._liftId = m.id; d.state = 'lift'; d._arm = null; d._lf = { x: d.reachX, y: d.reachY, c: d.curl };
      this._claimed.push(m.id);
      this.streak = 0; this._noProg = 0; this._touch();
      var ev = { type: 'found', id: m.id, thing: m.thing, step: this.step, mode: s.mode, x: m.x, y: m.thingY - 0.5 * m.size };
      if (s.mode !== 'find') ev.count = { i: this._claimed.length, n: s.need };
      if (this._claimed.length >= s.need) { this._stepDone = true; this.hintHand = null; ev.last = true; }
      this._mood('happy'); this._hop();
      this._emit(ev);
    } else {
      m.state = 'open'; m.openT = 0;
      m.twv += kickFor(cfg.wrongWob, cfg.wrongOmega, cfg.wrongZeta) * (this._crng.chance(0.5) ? 1 : -1);
      this.misses++; this.stepMisses++; this.streak++; this._touch();
      this._mood('oops');
      this._diggerAfterDig();
      var t = m.thing;
      this._emit({ type: 'wrong', id: m.id, kind: 'thing', thing: t, got: { nameKind: t.nameKind, nameValue: t.nameValue, kind: t.kind, color: t.color, shape: t.shape, animal: t.animal, text: t.text, size: t.size },
        want: { nameKind: s.nameKind, nameValue: s.nameValue, promptKey: s.promptKey, params: s.params }, streak: this.streak, misses: this.misses, x: m.x, y: m.thingY - 0.5 * m.size });
      this._noProgress();
    }
  };

  // ---------------------------------------------------------------- found things: the lift, the float, the sapling
  /** The find's resting bottom: the hole centre on the ground (where a risen thing stands). */
  P._jetBase = function (m) { return m.y - this.cfg.standY * m.h0; };
  /** The highest lift for m: liftH, lowered so the riding thing's top (+ bob) stays ≥ liftPad below the bunting. */
  P._jetMax = function (m) {
    var cfg = this.cfg, S = this.layout.shelf, lim = (S ? S.y + S.h : this.layout.ins.top) + cfg.liftPad;
    return clamp(Math.max(cfg.liftMinH, this._jetBase(m) - m.size - cfg.liftBob - lim), 0, cfg.liftH);
  };
  P._stepFound = function (m, h) {
    var cfg = this.cfg, t, u, base = this._jetBase(m), H = this._jetMax(m), d = this.digger, f = d.face >= 0 ? 1 : -1;
    m.foundT += h; t = m.foundT;
    var t1 = cfg.liftUnder, t2 = t1 + cfg.liftUp, t3 = t2 + cfg.liftHold;
    if (m.after === 'lift') {   // the bucket slides under the find, lifts it (it rides along), it bobs, then floats off
      if (d._liftId !== m.id) { this._launch(m); m.after = 'down'; m._aT = 0; m.jumpY = 0; m._jet0 = m.jet; return; }
      var bob = 0, sk = 1 - (1 - cfg.liftScale) * smooth(t / t1);   // it shrinks a little into the bucket
      if (t < t1) { m.jet = 0; m.liftDX = 0; m.tsx = m.tsy = sk; }
      else {
        if (!m._fountained) { m._fountained = true; m.sparkle = 1; this._emit({ type: 'fountain', id: m.id, x: m.x, y: base, h: H }); }
        if (t < t2) {
          u = (t - t1) / cfg.liftUp; m.jet = easeOut2(u);
          m.tsy = sk * (1 + cfg.liftStretch * Math.sin(Math.PI * u)); m.tsx = sk / Math.sqrt(m.tsy / sk);
        } else {
          m.jet = 1; m.tsx = m.tsy = sk;
          bob = cfg.liftBob * Math.sin(TAU * clamp((t - t2) / cfg.liftHold, 0, 1));
        }
        m.liftDX = -f * cfg.liftBack * d.size * m.jet;   // the bucket arcs back towards the cab a little as it lifts
      }
      m.jumpY = H * m.jet + bob;
      this._geo(m);
      m.jetY = m.thingY;
      if (t >= t3) {
        this._launch(m); m.after = 'down'; m._aT = 0; m.jumpY = 0; m._jet0 = 1; d._liftId = null;
        this._armToRel(cfgNeutral(cfg), 0.3, cfg.liftDown);
        if (d.state === 'lift') d.state = 'wait';   // QA P3: it stays until the find has floated off (backs off at the sapling)
      }
    } else if (m.after === 'down') {   // the arm lowers (the lift progress falls back)
      m._aT += h;
      m.jet = (m._jet0 || 0) * (1 - smooth(m._aT / cfg.liftDown));
      m.jetY = base - H * m.jet; m.liftDX = 0;
      if (m._aT >= cfg.liftDown) {
        m.jet = 0; m.jetY = base; m.after = 'oasis'; m._aT = 0;
        this._emit({ type: 'oasis', id: m.id, x: m.x, y: base });
        if (this.state === 'round' && !this.dig && d.state === 'wait' && !d._drive) this._diggerAfterDig();
      }
    } else if (m.after === 'oasis') {   // moss → a pine sapling → two mushrooms + grass
      m._aT += h;
      m.oasis = smooth(m._aT / cfg.oasisTime);
      if (m._aT >= cfg.oasisTime) { m.oasis = 1; m.after = 'done'; }
    }
  };
  P._onRibbon = function () { var n = 0; for (var i = 0; i < this.shelfItems.length; i++) if (!this.shelfItems[i].leaving && this.shelfItems[i].leave <= 0) n++; return n; };
  /** The next free bunting slot (when all are used the oldest find rises off the bunting and fades; the rest shift along). */
  P._reserveSlot = function () {
    var n = this.layout.shelf.slots.length, on = this.shelfItems.filter(function (q) { return q.leave <= 0 && !q.leaving; });
    var k = on.length + this.flying.length;
    if (k < n) return k;
    if (on.length) {
      on.sort(function (a, b) { return a.slot - b.slot; });
      this._leave(on[0], 0);
      this.shelfItems.forEach(function (q) { if (!q.leaving && q.slot > 0) q.slot--; });
      this.flying.forEach(function (f) { if (f.slot > 0) f.slot--; });
    }
    return n - 1;
  };
  /** The find floats from the bucket to its bunting slot: ease-in-out (floatTime), a sideways sway ±floatSway, scaling to
   *  the slot size. The mound stays 'found' (its sapling grows); hasThing → false. */
  P._launch = function (m) {
    var L = this.layout, slot = this._reserveSlot(), sl = L.shelf.slots[slot];
    var X = m.thingX;
    var f = { id: m.id, thing: m.thing, slot: slot, x0: X, y0: m.thingY, x1: sl.x, y1: sl.y, t: 0, T: this.cfg.floatTime, x: X, y: m.thingY, _px: X, _py: m.thingY,
      rot: 0, _prot: 0, s: m.size * m.tsy, _ps: m.size * m.tsy, s0: m.size * m.tsy, sx: 1, sy: 1, dir: sl.x >= X ? 1 : -1, trail: [], _trT: 0 };
    this.flying.push(f);
    m.tsx = m.tsy = 1;
    m.hasThing = false; m.glow = 0; m._glowT = 0;
    this._emit({ type: 'hop', id: m.id, float: true, slot: slot, x: X, y: m.thingY, toX: sl.x, toY: sl.y, T: f.T });
  };
  P._stepFlying = function (h) {
    var L = this.layout, cfg = this.cfg;
    for (var i = this.flying.length - 1; i >= 0; i--) {
      var f = this.flying[i]; f.slot = clamp(f.slot, 0, L.shelf.slots.length - 1);
      var sl = L.shelf.slots[f.slot];
      f.x1 += (sl.x - f.x1) * Math.min(1, h * cfg.slideRate); f.y1 = sl.y;   // a slot shift while in the air: ease the end point
      f.t += h;
      var u = clamp(f.t / f.T, 0, 1), e = easeInOut3(u);
      f.x = lerp(f.x0, f.x1, e) + f.dir * cfg.floatSway * Math.sin(TAU * u);
      f.y = lerp(f.y0, f.y1, e);
      f.s = lerp(f.s0, L.shelf.size, e);
      f.rot = 0.12 * Math.sin(TAU * u) * f.dir;
      f.sx = f.sy = 1;
      f._trT += h;
      if (f._trT >= cfg.trailGap) { f._trT = 0; f.trail.push({ x: f.x, y: f.y - f.s / 2 }); if (f.trail.length > cfg.trailN) f.trail.shift(); }
      if (u >= 1) this._land(f);
    }
  };
  P._land = function (f) {
    var L = this.layout, cfg = this.cfg, i = this.flying.indexOf(f);
    f.slot = clamp(f.slot, 0, L.shelf.slots.length - 1);   // a rotation to fewer slots while it floats (QA P1): the last slot
    var sl = L.shelf.slots[f.slot];
    if (i >= 0) this.flying.splice(i, 1);
    var it = { id: f.id, thing: f.thing, slot: f.slot, x: sl.x, y: sl.y, _px: sl.x, _py: sl.y, s: L.shelf.size, sx: 1, sy: 1, q: 0, qv: 0,
      dy: 0, dyv: -kickFor(cfg.settleKick, cfg.settleOmega, cfg.settleZeta), bounce: 0, leave: 0, leaving: false, alpha: 1, _bT: -1 };
    this.shelfItems.push(it);
    this.aurora.n = this._onRibbon(); this.aurora.glow = 1;
    this.treasures.push({ thing: f.thing, level: this.level, round: this.round });
    this._emit({ type: 'shelved', id: f.id, slot: f.slot, thing: f.thing, n: this.aurora.n, x: sl.x, y: sl.y });
  };
  P._leave = function (it, delay) { it.leaving = true; it._lT = -(delay || 0); it._lx = it.x; it._ly = it.y; };
  P._stepShelf = function (h) {
    var L = this.layout, cfg = this.cfg, cheer = this.phase === 'cheer' && this.state === 'roundDone', A = this.aurora;
    A.glow = Math.max(0, A.glow - h * cfg.auroraDecay * Math.max(0.25, A.glow));
    if (cheer) { var pt = this.phaseTime; A.ripple = smooth(pt / cfg.rippleIn) * smooth((this._cheerLen - pt) / cfg.rippleOut); } else A.ripple = 0;
    for (var i = this.shelfItems.length - 1; i >= 0; i--) {
      var it = this.shelfItems[i];
      it._px = it.x; it._py = it.y;
      if (it.leaving) {   // rises off the bunting and fades
        it._lT += h;
        var u = clamp(it._lT / cfg.leaveTime, 0, 1), e = smooth(u);
        it.leave = u;
        it.x = it._lx + 10 * Math.sin(Math.PI * u) * (it.slot % 2 ? 1 : -1); it.y = it._ly - cfg.leaveRise * e;
        it.s = L.shelf.size * (1 - 0.35 * e); it.alpha = 1 - smooth((u - 0.25) / 0.75);
        if (u >= 1) this.shelfItems.splice(i, 1);
        continue;
      }
      var sl = L.shelf.slots[it.slot];
      if (!sl) { this._leave(it, 0); continue; }   // safety: a slot that no longer exists → it rises off and fades
      it.x += (sl.x - it.x) * Math.min(1, h * cfg.slideRate);
      spring(it, 'q', 'qv', 0, cfg.itemOmega, cfg.itemZeta, h);
      spring(it, 'dy', 'dyv', 0, cfg.settleOmega, cfg.settleZeta, h);
      var b = 0;
      if (cheer) { var v = (this.phaseTime - it.slot * cfg.bounceStagger) / cfg.bounceTime; if (v > 0 && v < 1) b = Math.sin(Math.PI * v); }
      if (it._bT >= 0) { it._bT += h; var v2 = it._bT / cfg.bounceTime; if (v2 < 1) b = Math.max(b, 0.6 * Math.sin(Math.PI * v2)); else it._bT = -1; }
      if (it.bounce > 0.05 && b === 0 && it.q < 0.05) it.q = 0.08;   // back from a bounce: a soft little squash
      it.bounce = b;
      it.y = sl.y - b * cfg.bounceH + it.dy;
      it.sy = 1 - it.q + 0.06 * b; it.sx = 1 / Math.sqrt(Math.max(0.3, it.sy));
    }
    A.n = this._onRibbon();
  };

  // ---------------------------------------------------------------- help
  P.resetNudges = function () {
    this._idleT = 0; this._idleGap = this.cfg.idleTime; this._idleN = 0;
    this._talkAskT = 0; this._talkAsks = 0;
    if (this.talk) this.talk.glowAnswer = false;
  };
  P._glowing = function () { for (var i = 0; i < this.mounds.length; i++) if (this.mounds[i]._glowT > 0) return true; return false; };
  P._autoHint = function (fromIdle) {
    if (this._glowing() || this.time - this._lastHintT < this.cfg.hintCooldown) return null;
    return this._doHint(fromIdle);
  };
  P._doHint = function (fromIdle) {
    var m = this._rightMound(), cfg = this.cfg, s = this.stepInfo;
    if (!m || !this.interactive) return null;
    m._glowT = cfg.hintTime;
    this.hintHand = { id: m.id, x: 0, y: 0, x0: 0, y0: 0, t: 0, press: 0, alpha: 0, time: 0, T: cfg.hintTime };
    this._hintGeo();
    this._lastHintT = this.time;
    this._mood('point', cfg.hintTime);
    var ev = { type: 'hint', id: m.id, x: this.hintHand.x0, y: this.hintHand.y0, want: { nameKind: s.nameKind, nameValue: s.nameValue, promptKey: s.promptKey, params: s.params } };
    if (fromIdle) ev.idle = true;
    this._emit(ev);
    return { mound: m.id };
  };
  /** Manual hint (e.g. a tap on the bubble): the right mound glows + the ghost hand. → {mound: id} | null */
  P.hint = function () {
    if (!this.interactive) return null;
    if (this.hintHand) return { mound: this.hintHand.id };
    return this._doHint(false);
  };
  /** The once-per-session demo (DESIGN §5.2): the ghost hand TAPS the right mound (the hint cycle, no glow, no hint cooldown);
   *  event `tapDemo` (main: the tap line "Tap the sand — dig, dig!"). A dig ends it. */
  P._tapDemo = function () {
    var m = this._rightMound();
    if (!m || !this.interactive || this.hintHand) return null;
    this.hintHand = { id: m.id, x: 0, y: 0, x0: 0, y0: 0, t: 0, press: 0, alpha: 0, time: 0, T: this.cfg.tapDemoTime, demo: true, rub: false };
    this._hintGeo();
    this._mood('point', 1.2);
    this._emit({ type: 'tapDemo', id: m.id, x: this.hintHand.x0, y: this.hintHand.y0 });
    return { mound: m.id };
  };
  P._hintGeo = function () {
    var H = this.hintHand;
    if (!H) return;
    var p = this.moundTap(H.id);
    if (!p) { this.hintHand = null; return; }
    H.x0 = p.x; H.y0 = p.y;
  };
  P._stepHint = function (h) {
    var H = this.hintHand, cfg = this.cfg;
    if (!H) return;
    H.time += h;
    if (H.time >= H.T || !this.interactive) { this.hintHand = null; return; }
    this._hintGeo();
    var u = (H.time % cfg.hintCycle) / cfg.hintCycle, press = Math.sin(Math.PI * clamp((u - 0.35) / 0.3, 0, 1));
    H.t = u;
    H.x = H.x0 + 26 * (1 - smooth(u / 0.35)) * (u < 0.35 ? 1 : 0);
    H.y = H.y0 + 30 * (1 - smooth(u / 0.35)) * (u < 0.35 ? 1 : 0) - 10 * (1 - press) * (u >= 0.35 ? 1 : 0) + 3 * press;
    H.press = press;
    H.alpha = clamp(H.time / 0.25, 0, 1) * clamp((H.T - H.time) / 0.35, 0, 1);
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
    var i, d = this.digger, o;
    d._px = d.x; d._py = d.y; d._ptilt = d.tilt; d._pbounce = d.bounce; d._pwheel = d.wheel; d._preachX = d.reachX; d._preachY = d.reachY;
    d._pcurl = d.curl; d._pload = d.load; d._pwheelie = d.wheelie;
    for (i = 0; i < this.mounds.length; i++) {
      o = this.mounds[i];
      o._pdig = o.dig; o._prise = o.rise; o._pthingX = o.thingX; o._pthingY = o.thingY; o._pclipY = o.clipY; o._ptsx = o.tsx; o._ptsy = o.tsy; o._ptwob = o.twob; o._ptrot = o.trot;
      o._pwob = o.wob; o._ppop = o.pop; o._pjet = o.jet; o._pjetY = o.jetY; o._poasis = o.oasis;
    }
    for (i = 0; i < this.sand.length; i++) { o = this.sand[i]; o._px = o.x; o._py = o.y; o._prot = o.rot; }
    for (i = 0; i < this.flying.length; i++) { o = this.flying[i]; o._px = o.x; o._py = o.y; o._prot = o.rot; o._ps = o.s; }
    if (this.chipmunk) { this.chipmunk._pup = this.chipmunk.up; this.chipmunk._pspin = this.chipmunk.spin; }
    if (this.robin) { this.robin._px = this.robin.x; this.robin._py = this.robin.y; this.robin._prot = this.robin.rot; }
    this.bun._phop = this.bun.hop; this.bun._pslideX = this.bun.slideX; this.bun._pjumpY = this.bun.jumpY;
  };
  P._step = function (h) {
    var cfg = this.cfg;
    this._twins();
    this.time += h; this.stateTime += h; this.phaseTime += h;
    switch (this.state) {
      case 'intro': if (this.stateTime >= cfg.introTime) this._beginRound(); break;
      case 'round': this._stepRound(h); break;
      case 'roundDone': this._stepRoundDone(h); break;
      case 'talk':
        if (this.talkAnswered) { if (this.stateTime >= cfg.talkAfterAnswer) this._levelDone(); break; }
        this._talkAskT += h;
        if (this._talkAsks < cfg.talkMaxAsks && this._talkAskT >= cfg.talkAskTime - 1e-9) {
          this._talkAskT = 0; this._talkAsks++;
          if (this._talkAsks >= cfg.talkGlowAfterAsks) this.talk.glowAnswer = true;
          this._emit({ type: 'talkAsk', talk: this.talk, n: this._talkAsks, glowAnswer: this.talk.glowAnswer });
        } else if (this._talkAsks >= cfg.talkMaxAsks && this._talkAskT >= cfg.talkGiveUp - 1e-9) this.talkAnswer(this.talk.answer, true);   // Bun answers herself
        break;
      case 'levelDone':
        if (this.stateTime >= cfg.levelDoneTime) {
          if (this.level < this.levels.length - 1) this.startLevel(this.level + 1);
          else {
            this._setState('sessionDone'); this.phase = null;
            this.lastTopics = this.levels.slice();
            this._emit({ type: 'sessionDone', stars: this.stars, treasures: this.treasures.slice() });
          }
        }
        break;
    }
    if (this.state === 'round' || this.state === 'roundDone') {
      this._stepDrive(h); this._stepDig(h); this._stepMounds(h); this._stepSand(h); this._stepFlying(h);
      this._stepSurprises(h); this._stepHint(h);
    }
    if (this.state !== 'round' && this.state !== 'roundDone') this._stepDrive(h);
    this._stepDigger(h);
    this._stepShelf(h);
    this._stepBun(h);
  };

  P._stepRound = function (h) {
    var cfg = this.cfg;
    switch (this.phase) {
      case 'enter':
        if (this.phaseTime >= this._enterTime) {
          this._setPhase('dig'); this.step = 0; this._ask(true);
          var em = this._early && this.moundById(this._early);
          this._early = null;
          if (em && em.state === 'buried' && this.interactive) { var tp = this.moundTap(em.id); this.tap(tp.x, tp.y); }   // the held early tap digs now
        }
        break;
      case 'dig': {
        if (this._stepDone) {
          if (this._waitAsk < 0 && this._stepComplete()) {
            this._waitAsk = cfg.askGap;
            this._emit({ type: 'stepDone', step: this.step, steps: this.cur.steps.length, last: this.step >= this.cur.steps.length - 1 });
            this._mood('happy');
          }
          if (this._waitAsk >= 0) {
            this._waitAsk -= h;
            if (this._waitAsk <= 0) {
              if (this.step < this.cur.steps.length - 1) { this.step++; this._ask(false); }
              else this._startCheer();
            }
          }
          break;
        }
        if (this._tapDemoAt >= 0) { this._tapDemoAt -= h; if (this._tapDemoAt < 0) this._tapDemo(); }
        if (!this._press && !this.dig) {
          this._idleT += h;
          if (this._idleT >= this._idleGap - 1e-9) {
            this._idleT = 0; this._idleGap = Math.min(cfg.idleMax, this._idleGap * cfg.idleBackoff); this._idleN++;
            this._mood('think');
            var a = this.prompt();
            this._emit({ type: 'idle', n: this._idleN, promptKey: a.promptKey, params: a.params, mode: a.mode, step: a.step });
            if (this._idleN >= cfg.idleHintFrom) this._autoHint(true);
          }
        }
        break;
      }
    }
  };
  /** The step is finished once every claimed thing has landed on the shelf. */
  P._stepComplete = function () {
    for (var i = 0; i < this._claimed.length; i++) { var m = this.moundById(this._claimed[i]); if (m && m.state === 'found' && m.hasThing) return false; }
    for (i = 0; i < this.flying.length; i++) if (this._claimed.indexOf(this.flying[i].id) >= 0) return false;
    return true;
  };
  P._starsFor = function (m) { return m <= 0 ? 3 : m === 1 ? 2 : 1; };
  P._startCheer = function () {
    var st = this._starsFor(this.misses), ls = this.cur && this.cur.steps[this.cur.steps.length - 1];
    if (ls && ls.mode !== 'count') {   // the answer asked last (QA playtest P2-1: the next round asks something else first)
      this._prevAnsRun = ls.nameValue === this._prevAns ? (this._prevAnsRun || 1) + 1 : 1; this._prevAns = ls.nameValue;
    }
    this.roundStars = st; this.stars += st; this.levelStars += st;
    this._press = null; this.hintHand = null; this.dig = null;
    this._releaseLift();
    this._setState('roundDone'); this._setPhase('cheer');
    if (this.chipmunk && this.chipmunk.state !== 'down') { this.chipmunk.state = 'down'; this.chipmunk.t = 0; }
    var B = this.layout.bun;
    this._emit({ type: 'roundDone', round: this.round, stars: st, misses: this.misses, x: B.x, y: B.y - B.h });
    // the party (DESIGN §5.2): the digger drives home beside Lala, she hops onto its roof, a wheelie + 2 honks, she hops back
    var cfg = this.cfg, HM = this._partyAt = this._partySpot(), dT = this._driveTo(HM.x, HM.y, 1, 'home');
    this._party = { t: 0, ph: 'wait', t0: 0, ev: 0, honks: 0 };
    this._cheerLen = Math.max(cfg.cheerTime, Math.max(dT, cfg.partyDelay) + cfg.hopOn + cfg.rideTime + cfg.hopOff + cfg.partyTail);
    this._mood('cheer', this._cheerLen);
    var b = this.bun; b.slideX = b._pslideX = 0; b.jumpY = b._pjumpY = 0; b.slide = 0; b.pounce = 0; b.slideDir = 1;
    b._apex = this._pounceApex();
    // no free spot for the party (a full front row): the mounds it would cover sink now, with a puff (QA P2: never on a mound)
    var pb = this._bodyAt(HM.x, HM.y);
    for (var i = 0; i < this.mounds.length; i++) {
      var m = this.mounds[i], mb = this._moundBox(m);
      if (boxOverlap(pb, mb) > cfg.partyCoverMax * mb.w * mb.h) { m._esT = 0; this._emit({ type: 'puff', id: m.id, sink: true, x: m.x, y: m.y }); }
    }
  };
  /** Will the chapter end after this round (Talk time next)? */
  P._chapterEnds = function () {
    var r = this.round + 1, el = this.time - this.levelStartTime;
    return r >= this.roundsPerLevel || (r >= this.cfg.chapterMinRounds && el > this.cfg.chapterTimeLimit);
  };
  P._stepRoundDone = function (h) {
    var cfg = this.cfg, i;
    if (this.phase === 'cheer') {
      var pd = !this._party || this._party.ph === 'done';
      if ((pd && this.phaseTime >= this._cheerLen) || this.phaseTime >= cfg.cheerMax) {
        if (this._party && this._party.ph !== 'done') this._endParty();
        this._setPhase('clear');
        this._endsChapter = this._chapterEnds();
        this._clearTime = cfg.clearTime;
        for (i = 0; i < this.mounds.length; i++) { var m = this.mounds[i]; this._emit({ type: 'puff', id: m.id, sink: true, x: m.x, y: m.y }); }
        if (this._endsChapter) {
          var on = this.shelfItems.filter(function (q) { return !q.leaving; }).sort(function (a, b) { return a.slot - b.slot; }), self = this;
          on.forEach(function (q, k) { self._leave(q, k * cfg.leaveStagger); });
          if (on.length) this._clearTime = Math.max(this._clearTime, (on.length - 1) * cfg.leaveStagger + cfg.leaveTime + 0.05);
          this._emit({ type: 'shelfLeave', n: on.length });
        }
        this._emit({ type: 'clear', chapterEnd: !!this._endsChapter });
      }
    } else if (this.phase === 'clear') {
      if (this.phaseTime >= this._clearTime) this._nextRound();
    }
  };
  P._nextRound = function () {
    var cfg = this.cfg;
    this._clearRound(); this.cur = null;
    this.round++;
    var el = this.time - this.levelStartTime, long = this.round >= cfg.chapterMinRounds && el > cfg.chapterTimeLimit;
    if (this.round < this.roundsPerLevel && !long) this._beginRound();
    else { if (this.round < this.roundsPerLevel) this.roundsPerLevel = this.round; this._startTalk(); }
  };

  // ---------------------------------------------------------------- mounds
  /** thingY / clipY from dig, rise, peek (DESIGN §5.2): the pile top lowers as it is dug, the thing rises out on a spring. */
  P._geo = function (m) {
    var top = m.y - m.h0 * (1 - m.dig), pk = m.peek * m.peekIn + this.cfg.peekDig * m.dig;
    var buriedY = top + m.size * (1 - pk), standY = m.y - this.cfg.standY * m.h0, r = m.rise;
    m.thingY = buriedY + (standY - buriedY) * r - m.jumpY;
    m.thingX = m.x + (m.liftDX || 0);
    if (this.layout) m.thingY = Math.min(m.thingY, this.layout.H - this.layout.ins.bottom);   // QA P3: never below the screen (rotation)
    m.clipY = lerp(top + 4, m.y + 2, clamp(r, 0, 1));
  };
  P._stepMounds = function (h) {
    var cfg = this.cfg, enter = this.state === 'round' && this.phase === 'enter', clear = this.state === 'roundDone' && this.phase === 'clear';
    // idle wiggle: now and then one buried thing gives a little "I'm here!" wiggle
    this._wiggleT -= h;
    if (this._wiggleT <= 0) {
      this._wiggleT = this._crng.float(cfg.wiggleEvery[0], cfg.wiggleEvery[1]);
      var bur = this.mounds.filter(function (q) { return q.state === 'buried' && q.pop > 0.9; });
      if (bur.length && this.phase === 'dig') { var w = this._crng.pick(bur); w.trv += kickFor(cfg.wiggleKick, cfg.wiggleOmega, cfg.wiggleZeta) * (this._crng.chance(0.5) ? 1 : -1); }
    }
    for (var i = 0; i < this.mounds.length; i++) {
      var m = this.mounds[i];
      if (enter || m.pop < 1 && !clear) {
        var tt = (enter ? this.phaseTime : 99) - m._popAt;
        if (tt >= 0 && !m._popped) { m._popped = true; this._emit({ type: 'puff', id: m.id, x: m.x, y: m.y }); }
        m.pop = tt <= 0 ? 0 : tt >= cfg.popTime ? 1 : easeOutBack(tt / cfg.popTime);
        m.peekIn = smooth((tt - 0.12) / 0.35);
      }
      if (m._esT >= 0 && !clear) {   // the party spot had no room: this mound sinks early (the round is over anyway)
        m._esT += h; var ue = clamp(m._esT / cfg.sinkTime, 0, 1);
        if (m.sink === 0) { m._sinkPop = m.pop; m._sinkRise = m.rise; }
        m.sink = Math.max(1e-6, ue); m.pop = m._sinkPop * (1 - smooth(ue)); m.rise = m._sinkRise * (1 - smooth(ue)); m.peekIn = 1 - smooth(ue); m.rv = 0;
      } else if (clear && m._esT >= 0) { m.pop = 0; m.rise = 0; m.peekIn = 0; }
      else if (clear) {
        var u = clamp(this.phaseTime / cfg.sinkTime, 0, 1);
        if (m.sink === 0) { m._sinkPop = m.pop; m._sinkRise = m.rise; }
        m.sink = u; m.pop = m._sinkPop * (1 - smooth(u)); m.rise = m._sinkRise * (1 - smooth(u)); m.peekIn = 1 - smooth(u); m.rv = 0;
      }
      // dig ease toward its target, the mound jiggle
      m.dig += (m.digT - m.dig) * Math.min(1, h * cfg.digRate);
      spring(m, 'wob', 'wv', 0, cfg.moundOmega, cfg.moundZeta, h);
      // reveal spring + squash & stretch from its velocity
      var rising = m.state === 'open' || m.state === 'found' || m.state === 'empty' ||
        (m.state === 'digging' && !!this.dig && this.dig.id === m.id && this.dig.phase === 'rise');
      if (!clear && rising) {
        var rv0 = m.rv;
        spring(m, 'rise', 'rv', m.state === 'open' && m.openT >= cfg.wrongSinkAfter ? cfg.wrongRise : 1, cfg.riseOmega, cfg.riseZeta, h);   // a wrong thing sinks back partly
        if (rv0 > 0 && m.rv <= 0 && !m._sqd) { m._sqd = true; m.qv += kickFor(cfg.riseSquash, cfg.itemOmega, cfg.itemZeta); }   // it stops at the top: squash
        spring(m, 'q', 'qv', 0, cfg.itemOmega, cfg.itemZeta, h);
        if (m.state !== 'found') {   // stretch while shooting up, squash when it stops and settles (found: the fountain owns it)
          var st = clamp(m.rv * cfg.riseStretch, cfg.riseSquashMin, cfg.riseSquashMax) - m.q;
          m.tsy = 1 + st; m.tsx = 1 / Math.sqrt(Math.max(0.3, m.tsy));
        }
      }
      spring(m, 'twob', 'twv', 0, cfg.wrongOmega, cfg.wrongZeta, h);
      spring(m, 'trot', 'trv', 0, cfg.wiggleOmega, cfg.wiggleZeta, h);
      if (m.state === 'found') this._stepFound(m, h);
      if (m.state === 'open') { m.openT += h; if (m.openT >= cfg.dimAfter) m.dim += (cfg.dimTo - m.dim) * Math.min(1, h * cfg.dimRate); }
      if (m._glowT > 0) m._glowT = Math.max(0, m._glowT - h);
      var gT = m._glowT > 0 ? 1 : 0;
      m.glow += (gT - m.glow) * Math.min(1, h * (gT ? 6 : 3));
      if (m.sparkle > 0) m.sparkle = Math.max(0, m.sparkle - h / 0.9);
      this._geo(m);
    }
  };

  // ---------------------------------------------------------------- surprises
  /** A free sand spot in the field for the chipmunk (bottom anchor), clear of every mound, Bun and the keep-out boxes; null if none. */
  P._sealSpot = function () {
    var L = this.layout, cfg = this.cfg, best = null, bd = -1, B = this._bunBox(), need = cfg.chipmunkClear * L.item;
    for (var k = 0; k < L.rows.length; k++) {
      var r = L.rows[k];
      if (L.portrait && r.y < 0.53 * L.H + 0.5 * L.item) continue;   // visual QA P2.2: below the render's sand line, not in the far oasis
      for (var x = r.x0 + 50; x <= r.x1 - 50; x += 16) {
        var y = Math.min(L.groundY - 10, r.y), c = { x: x, y: y - 0.45 * cfg.chipmunkH * L.item };
        if (x - cfg.chipmunkR < B.x + B.w + 10 && c.y + cfg.chipmunkR > B.y) continue;
        var dmin = 1e9;
        for (var i = 0; i < this.mounds.length; i++) { var hc = this._hitC(this.mounds[i]); dmin = Math.min(dmin, hyp(c.x - hc.x, c.y - hc.y)); }
        if (dmin < need) continue;
        var bad = inBox(this._diggerBodyBox(), c.x, c.y, cfg.chipmunkR);   // not under the parked digger
        for (i = 0; i < L.keep.length; i++) if (inBox(L.keep[i], c.x, c.y, cfg.chipmunkR)) bad = true;
        if (bad) continue;
        var score = Math.min(dmin, 3 * L.item) + this._crng.float(0, 40);
        if (score > bd) { bd = score; best = { x: x, y: y }; }
      }
    }
    return best;
  };
  P._stepSurprises = function (h) {
    var cfg = this.cfg, L = this.layout, M = this.chipmunk, Pt = this.robin, dig = this.state === 'round' && this.phase === 'dig';
    if (this._sealNext >= 0 && dig && !M) {
      this._sealNext -= h;
      if (this._sealNext < 0) {
        var spot = this._sealSpot();
        this._sealTimes++;
        if (spot) {
          M = this.chipmunk = { x: spot.x, y: spot.y, h: cfg.chipmunkH * L.item, up: 0, _pup: 0, uv: 0, state: 'up', t: 0, spin: 0, _pspin: 0, q: 0, qv: 0, sx: 1, sy: 1 };
          this._emit({ type: 'chipmunk', x: spot.x, y: spot.y });
        } else if (this._sealTimes >= cfg.chipmunkTimes && !this.robin && this._ternPasses === 0) this._ternNext = 0.5;   // no room: the robin comes
        else if (this._sealTimes < cfg.chipmunkTimes) this._sealNext = cfg.chipmunkGap;
      }
    }
    if (M) {
      M.t += h;
      var target = M.state === 'down' ? 0 : 1;
      spring(M, 'up', 'uv', target, cfg.chipmunkOmega, cfg.chipmunkZeta, h);
      spring(M, 'q', 'qv', 0, 18, 0.25, h);
      M.sy = 1 + M.q; M.sx = 1 / Math.sqrt(Math.max(0.3, M.sy));
      if (M.state === 'up' && M.t >= cfg.chipmunkStay) { M.state = 'down'; M.t = 0; M.tapped = false; }
      else if (M.state === 'happy') { M.spin = TAU * easeOut2(M.t / 0.6); if (M.t >= cfg.chipmunkHappy) { M.state = 'down'; M.t = 0; M.tapped = true; } }
      else if (M.state === 'down' && M.up < 0.03 && M.t > 0.3) {
        this.chipmunk = null;
        if (!M.tapped && this._sealTimes < cfg.chipmunkTimes && dig) this._sealNext = cfg.chipmunkGap;
      }
    }
    if (this._ternNext >= 0 && dig && !Pt) {
      this._ternNext -= h;
      if (this._ternNext < 0) {
        var dir = this._crng.chance(0.5) ? 1 : -1;
        Pt = this.robin = { x: dir > 0 ? -cfg.robinW : L.W + cfg.robinW, y: L.robinY, y0: L.robinY, _px: 0, _py: 0, dir: dir, flap: 0, loop: 0, state: 'fly', t: 0, rot: 0, _prot: 0, size: cfg.robinW };
        Pt._px = Pt.x; Pt._py = Pt.y;
        this._ternPasses++;
        this._emit({ type: 'robin', x: dir > 0 ? 0 : L.W, y: Pt.y, dir: dir });
      }
    }
    if (Pt) {
      Pt.t += h;
      if (Pt.state === 'loop') {
        Pt.loop = Math.min(1, Pt.loop + h / cfg.loopTime);
        var a = TAU * smooth(Pt.loop);
        Pt.x = Pt.lcx + Pt.dir * cfg.loopR * Math.sin(a); Pt.y = Pt.lcy + cfg.loopR * Math.cos(a);
        Pt.rot = -Pt.dir * a; Pt.flap = (Pt.t * 5) % 1;
        if (Pt.loop >= 1) { Pt.state = 'happy'; Pt.rot = 0; Pt.y0 = Pt.y; Pt.t = 0; }
      } else {
        var sp = Pt.state === 'happy' ? cfg.robinHappySpeed : cfg.robinSpeed;
        Pt.x += Pt.dir * sp * h;
        Pt.y = Pt.y0 + cfg.robinBob * Math.sin(TAU * 0.5 * Pt.t) - (Pt.state === 'happy' ? 50 * Math.min(1, Pt.t) : 0);
        Pt.rot = 0.08 * Math.cos(TAU * 0.5 * Pt.t) * Pt.dir;
        Pt.flap = (Pt.t * (Pt.state === 'happy' ? 4.5 : 2.6)) % 1;
        if ((Pt.dir > 0 && Pt.x > L.W + cfg.robinW) || (Pt.dir < 0 && Pt.x < -cfg.robinW)) {
          var again = Pt.state === 'fly' && this._ternPasses < cfg.robinPasses && dig;
          this.robin = null;
          this._ternNext = again ? cfg.robinGap : -1;
        }
      }
    }
  };

  P._stepBun = function (h) {
    var b = this.bun, cfg = this.cfg, L = this.layout;
    b.x = L.bun.x; b.y = L.bun.y; b.h = L.bun.h;
    if (b.moodT > 0) { b.moodT -= h; if (b.moodT <= 0) { b.moodT = 0; b.mood = 'idle'; } }
    b.blinkT -= h;
    if (b.blink && b.blinkT <= 0) { b.blink = false; b.blinkT = this._crng.float(cfg.blink[0], cfg.blink[1]); }
    else if (!b.blink && b.blinkT <= 0) { b.blink = true; b.blinkT = cfg.blinkTime; }
    if (b._hopT >= 0) { b._hopT += h; var u = b._hopT / cfg.hopTime; b.hop = u < 1 ? Math.sin(Math.PI * u) : 0; if (u >= 1) b._hopT = -1; }
    if (this._party) this._stepParty(b, h);
    var tx = (L.field.x0 + L.field.x1) / 2;
    if (this.hintHand) tx = this.hintHand.x;
    else if (this.flying.length) tx = this.flying[0].x;
    else if (this.dig || this.digger._liftId) tx = this.digger.x + this.digger.reachX;
    else if (this.robin) tx = this.robin.x;
    else if (this.chipmunk) tx = this.chipmunk.x;
    b.lookX += (tx - b.lookX) * Math.min(1, h * cfg.lookRate);
    b.look = clamp((b.lookX - b.x) / 500, -1, 1);
  };

  /** Lala's seat on the digger now (absolute; DigArt.diggerArm(d).seat). */
  P._seatAbs = function () { var d = this.digger, a = diggerArm(d, this.cfg); return { x: d.x + a.seat.x, y: d.y + a.seat.y }; };
  /** The hop's apex (px above the higher end): hopApex·h, lowered so her head stays below the top inset and every top keep-out
   *  box (bubble, HUD, bunting) over the move. */
  P._pounceApex = function () {
    var L = this.layout, cfg = this.cfg, B = L.bun, half = cfg.pounceHalfW * B.h, S = this._seatAt(this._partyAt || this._partySpot(), 1), x0 = Math.min(B.x, S.x) - half, x1 = Math.max(B.x, S.x) + half;
    var top = L.ins.top + cfg.pounceTopPad, hi = Math.min(B.y, S.y);
    for (var i = 0; i < L.keep.length; i++) {
      var K = L.keep[i];
      if (K.y + K.h < L.H / 2 && K.x < x1 && K.x + K.w > x0) top = Math.max(top, K.y + K.h + cfg.pounceTopPad);
    }
    return clamp(hi - B.h - top, 0, cfg.hopApex * B.h);
  };
  /** The seat (absolute) of a digger parked at spot P with wheelie w (no tilt / bounce). */
  P._seatAt = function (Pt, w) { var d = { size: this.layout.diggerSize, face: 1, tilt: 0, bounce: 0, wheelie: w || 0 }, s = diggerBody(d, this.cfg, this.cfg.seatX * d.size, -this.cfg.seatY * d.size); return { x: Pt.x + s.x, y: Pt.y + s.y }; };
  /** The box of the WHOLE party move (logical px): Lala from home to the seat (at the full wheelie too), up to the apex (tests:
   *  inside the screen, clear of the bubble). */
  P.slideBox = function () {
    var L = this.layout, B = L.bun, half = this.cfg.pounceHalfW * B.h, PS = this._partyAt || this._partySpot(), S0 = this._seatAt(PS, 0), S1 = this._seatAt(PS, 1), A = this._pounceApex();
    var x0 = Math.min(B.x, S0.x, S1.x) - half, x1 = Math.max(B.x, S0.x, S1.x) + half, top = Math.min(Math.min(B.y, S0.y) - A, S1.y) - B.h;
    return { x: x0, y: top, w: x1 - x0, h: B.y - top };
  };
  /** Lala's pose box right now (standing / hopping / riding). */
  P.pounceBox = function () {
    var B = this.layout.bun, b = this.bun, half = this.cfg.pounceHalfW * B.h, x = B.x + b.slideX, y = B.y - b.jumpY;
    return { x: x - half, y: y - B.h, w: 2 * half, h: B.h };
  };
  /** The party timeline (DESIGN §5.2): 'wait' (mood cheer) until the digger is parked home → 'on' (mood jump: a ballistic hop
   *  onto the seat; event `slide` at the take-off) → 'ride' (mood dive = sitting, feet anchor on the seat; event `pounce` on
   *  sitting down; the digger does a wheelie and honks twice: `honk`) → 'off' (mood jump: hop back home; event `popOut` at the
   *  take-off) → 'done' (mood happy). */
  P._stepParty = function (b, h) {
    var Pt = this._party, cfg = this.cfg, B = this.layout.bun, d = this.digger, u, S;
    Pt.t += h;
    var tt = Pt.t - Pt.t0, A = b._apex || 0;
    if (Pt.ph === 'wait') {
      b.slideX = 0; b.jumpY = 0; b.slide = 0;
      if (!d._drive && Pt.t >= cfg.partyDelay) {
        Pt.ph = 'on'; Pt.t0 = Pt.t; S = this._seatAbs();
        this._emit({ type: 'slide', dist: S.x - B.x, x: B.x, y: B.y, toX: S.x, toY: S.y });
      } else { b.mood = 'cheer'; b.moodT = Math.max(b.moodT, 2 * h); }
    }
    if (Pt.ph === 'on') {
      S = this._seatAbs(); u = clamp(tt / cfg.hopOn, 0, 1);
      b.slideX = (S.x - B.x) * u; b.jumpY = (B.y - S.y) * u + 4 * A * u * (1 - u); b.slide = 1; b.slideDir = 1;
      b.mood = 'jump'; b.moodT = Math.max(b.moodT, 2 * h);
      if (u >= 1) { Pt.ph = 'ride'; Pt.t0 = Pt.t; d.state = 'party'; this._emit({ type: 'pounce', x: S.x, y: S.y, dist: S.x - B.x }); d.bv -= kickFor(0.5 * cfg.bounceKick * d.size, cfg.bounceOmega, cfg.bounceZeta); }
    } else if (Pt.ph === 'ride') {
      var r = tt, Rt = cfg.rideTime;
      d.wheelie = r < Rt - cfg.wheelieDown ? smooth(r / cfg.wheelieUp) : 1 - smooth((r - (Rt - cfg.wheelieDown)) / cfg.wheelieDown);
      while (Pt.honks < cfg.honkAt.length && r >= cfg.honkAt[Pt.honks]) {
        Pt.honks++; d.honk = 1; var hp = this._honkPoint();
        this._emit({ type: 'honk', x: hp.x, y: hp.y, i: Pt.honks });
      }
      S = this._seatAbs(); b.slideX = S.x - B.x; b.jumpY = B.y - S.y; b.slide = 1;
      b.mood = 'dive'; b.moodT = Math.max(b.moodT, 2 * h);
      if (r >= Rt) {
        d.wheelie = 0; d.bv -= kickFor(cfg.bounceKick * d.size, cfg.bounceOmega, cfg.bounceZeta);   // front wheels land: a bounce
        Pt.ph = 'off'; Pt.t0 = Pt.t; Pt.sx = b.slideX; Pt.sy = b.jumpY;
        this._emit({ type: 'popOut', x: B.x + b.slideX, y: B.y - b.jumpY });
      }
    } else if (Pt.ph === 'off') {
      u = clamp(tt / cfg.hopOff, 0, 1);
      b.slideX = Pt.sx * (1 - u); b.jumpY = Pt.sy * (1 - u) + 4 * A * u * (1 - u); b.slide = 1; b.slideDir = -1;
      b.mood = 'jump'; b.moodT = Math.max(b.moodT, 2 * h);
      if (u >= 1) this._endParty();
    }
    var tot = cfg.hopOn + cfg.rideTime + cfg.hopOff;
    b.pounce = Pt.ph === 'wait' ? 0 : Pt.ph === 'done' ? 1 : clamp(((Pt.ph === 'on' ? 0 : Pt.ph === 'ride' ? cfg.hopOn : cfg.hopOn + cfg.rideTime) + tt) / tot, 0, 1);
  };
  P._endParty = function () {
    var b = this.bun, Pt = this._party, d = this.digger;
    if (!Pt || Pt.ph === 'done') return;
    Pt.ph = 'done'; b.slideX = 0; b.jumpY = 0; b.slide = 0; b.slideDir = 1; b.pounce = 1; d.wheelie = 0;
    if (d.state === 'party') d.state = 'home';
    this._mood('happy', Math.max(0.3, this._cheerLen - this.phaseTime + 0.3));
  };

  // ---------------------------------------------------------------- rub test hook
  /** A rub path over drift `id` (logical px): from its hit centre, 4 back-and-forth swings of ±0.45 hit radius, a point every
   *  ~10 px (feed them to pointerDown(first) / pointerMove(…) / pointerUp(last)). null when there is no such drift. */
  P.rubPath = function (id) {
    var c = this.moundHit(id);
    if (!c) return null;
    var amp = Math.min(50, 0.45 * c.r + 14), xs = [0, amp, -amp, amp, -amp, amp, -amp, 0], out = [{ x: c.x, y: c.y }];
    for (var k = 1; k < xs.length; k++) {
      var a = xs[k - 1], b = xs[k], n = Math.max(2, Math.round(Math.abs(b - a) / 10));
      for (var j = 1; j <= n; j++) { var u = j / n; out.push({ x: c.x + lerp(a, b, u), y: c.y + 6 * Math.sin(Math.PI * u) * (k % 2 ? 1 : -1) }); }
    }
    return out;
  };

  KD.World = World;
})(window.KD = window.KD || {});
