/* Lulu's Toy Box Puzzle — TB.CONFIG + TB.World (headless, deterministic drag-a-piece jigsaw simulation; DESIGN §D.3, §2, §5.2)
 *
 * ============================== CONVENTIONS ==============================
 *  Units: logical px (short side 720), seconds, radians, y DOWN, rot > 0 clockwise. Screen space = world space (no camera).
 *  update(dt) runs fixed sub-steps of cfg.step (1/120 s). At the START of every sub-step every moving field is copied into
 *  its `_p` twin; render v = _v + (v − _v)·w.alpha.   Full render contract: docs/MECHANICS.md §3.
 *
 *  BOARD  w.board = { x, y, w, h, r (rest rect = layout.board), ox (px slide offset), tilt (rad, about the board centre),
 *    jig (px, vertical jiggle), shine 0..1, alive 0..1, unroll 0..1 (enter: the painting WIPES in top → bottom),
 *    turn 0..1 (PAGE TURN: scale x by cos(turn·π/2) about the left edge), scene, season 0..3, flip, show }
 *    + _pox _ptilt _pjig _pturn _pshine _palive _punroll.  Slots + placed pieces are drawn inside the board transform.
 *  LINES  w.lines[] = one RUG ROW with its TOY CHEST per used tray row (internal names kept: lines / wagons / tractor):
 *    { row, x0, x1 (rug segment ends), y (the rug line where the pieces stand), groundY (the rug's front edge: the chest stands
 *    on it), top, mode 'wait' (lid shut, pieces inside) | 'in' (lid open, pieces popping out) | 'park' (every piece stands; the
 *    lid closes) | 'out' (round end: lid opens + closes) | 'done', lid 0..1+ (lid angle: 0 shut, 1 ≈ 110° open; a springy
 *    overshoot may pass 1), jolt (chest squash: sy = 1 − jolt, sx = 1 + 0.6·jolt), hop (px, the chest's happy hop, ≥ 0 = up),
 *    mouth {x, y} (top centre of the chest: where pieces pop out), wagons [{x0, x1}] (= rug segments under the pieces),
 *    tractor {x (left), y (top), w, h (y + h = groundY), dir +1} (= the TOY CHEST box), a 1,
 *    ox 0, vx 0, bob 0, wheelA 0 (legacy, always 0) } + _plid _pjolt _phop (+ _pox _pbob _pwheelA = 0).
 *  PIECES w.pieces[] = { id, thing, slot, size, state 'drop' (in the chest / popping out / bouncing) | 'rest' (STANDING on the rug)
 *    | 'held' | 'snap' | 'placed' | 'home' | 'wrong' | 'gone', x, y (centre, incl. the wobble), rot (= θ while standing; spins
 *    while flying out of the chest), sx, sy, lift, glow, dim, count, ax, ay, arot, alive, pop (0 = invisible: still in the chest),
 *    air (1 while in the chest / flying / bouncing: no stand foot), homeX, homeY (its rest centre on the rug NOW), homeRot (0),
 *    base {x, y (pivot at the rug line)} + base._px _py, hay 0..1 (rug fuzz puff), th, vth (wobble), L (base → centre =
 *    boxH/2 − sink), sink, line (index into w.lines) }
 *    + _px _py _prot _psx _psy _plift _pax _pay _parot _ppop.  w.pieces is kept in DRAW ORDER every step:
 *    tray pieces (rest / drop / gone) → placed → moving (home / wrong / snap) → the held piece LAST.
 *    Standing: centre = base + (L − q·boxH/2)·(sin θ, −cos θ) (the squash keeps the foot planted), rot = θ (θ > 0 = top RIGHT).
 *  PARADE w.seed (null | {x, y, t 0..1, a} = the gold star token), w.flowers[] (the TOY PARADE) {i, x, y, grow, color, kind, sway,
 *    pulse, spin}, w.bloom (the giant music box).  w.chick = the wind-up mouse, w.fish = the toy hippo bubble machine.
 * ========================================================================
 */
(function (TB) {
  'use strict';

  var CONFIG = {
    // ---- timing / state machine (s)
    step: 1 / 120, maxFrame: 1.0,
    roundsPerLevel: 4, chapterTimeLimit: 65, chapterMinRounds: 2,   // playtest: 3 → 2, 75 → 65 s (a slow 3-year-old stays ≤ 8 min)
    shortBudget: [1e9, 30, 48, 62],   // s into the chapter: a round starting later than this is short (2 slots)
    introTime: 2.5, levelDoneTime: 5.0,   // 5.0 (playtest: 3.6 cut the chapter praise with the child's name 41–69 %)
    talkAfterAnswer: 1.6, talkAskTime: 12, talkGlowAfterAsks: 2, talkMaxAsks: 3, talkGiveUp: 12,

    // ---- layout (DESIGN §2; px)
    shortSide: 720, minLong: 960, maxLong: 1600, tallRatio: 1.6, phoneRatio: 1.9,
    groundLand: 14, groundPort: 26,
    bubbleX: 24, bubbleYLand: 18, bubbleMaxW: 560, bubbleRight: 200, bubbleHLand: 134, bubbleYPort: 110, bubbleHPort: 124,
    hudW: 160, hudH: 96, bubbleMinW: 220,
    // landscape (QA fix round): the speech bubble sits in the LEFT column above Lulu and the board starts near the top, between
    // that column and the HUD (or under the HUD, whichever gives the bigger board)
    bubbleCol: true, bubbleColX: 12, bubbleColGap: 10, bubbleColH: 168, bubbleColMinH: 84, boardTopCol: 18, boardHudGap: 12, phoneItemMin: 112,
    bubbleColWPhone: 240,   // phones in landscape: the bubble column is ≥ 240 logical wide (QA P3-2: 206 shrank long prompts to 12 css px); the board starts right of it
    // boardHudGap: the board's FRAME (not just the painting) stays ≥ 12 px left of the HUD when the board sits beside it (QA P3-1)
    luluXLand: 118, luluXPort: 104, luluHLand: 230, luluHPort: 200, luluFeet: 4, luluWFrac: 0.62, luluPad: 10,
    boardX0Land: 250, boardRight: 30, boardTopLand: 152, boardGapLand: 30, boardGapPort: 34, boardSide: 24, boardAspect: 1.75,
    boardAspectPort: 0.78, boardAspectPhone: 2.5, boardR: 26, frame: 22, boardCentrePort: 0.5,   // portrait: the board sits in the middle of the free band
    trayBelow: 96, trayBelowPhone: 76, trayX0Port: 230, traySideR: 24, trayLeftPort: 24, groundPad: 8, rowPad: 24, luluClear: 6,
    zoneGap: 44, zonePad: 30, zoneUp: 90, boardPad: 30,                  // piece tops ≥ 44 px below every drop zone
    trayMargin: 22, trayInsetB: 8,                                       // tray pieces stay 22 px inside the shelf sides; ledge ≥ 8 px above the ground line
    item: { 3: 112, 4: 112, 5: 112, 6: 104, 7: 104 }, bigItem: 1.2,   // ≥ 100 css touch targets on iPhone (visual P2-6); × 1.2 when tall (H/W > 1.6) or phone, if everything fits
    itemMin: { 3: 104, 4: 104, 5: 104, 6: 96, 7: 96 },                  // last-resort tier when the base item does not fit (iPad 4:3 with insets: ≥ 110 css px there)
    maxSlots: { 3: 2, 4: 3, 5: 4, 6: 4, 7: 4 }, maxPieces: { 3: 3, 4: 4, 5: 5, 6: 5, 7: 5 },
    slotK: 1.25, slotInset: 0.6, slotScale: 1, spotK: 1.3, spotMaxK: 1.6, spotGap: 12,
    hitK: 0.6, hitPad: 26, sizeK: { big: 1.35, small: 0.9 },   // QA: the small piece ≥ 0.9 item (≈ 66 css px on iPhone); big : small = 1.5
    slotEdge: 16,                                 // a slot's piece box stays ≥ 16 px inside the paper (clear of the frame's inner shadow / round corners)
    busyK: 1.2,                                   // slot placement: a slot fully on busy scenery (tree, window, chalkboard) costs 1.2 × item of spacing score

    // ---- touch
    tapTime: 0.35, tapMovePx: 24,

    // ---- enter: the painting is set in the tray (small spring slide + the painting wipes in), then the toy chest pops the pieces out
    boardOmega: 11, boardZeta: 0.68, boardSlide: 60, boardTiltK: 0.0004, boardTiltMax: 0.04,   // ≈ 5 % overshoot, settled in ≈ 0.6 s
    unrollTime: 0.7,                                   // board.unroll 0 → 1 (ease-out): the painting wipes in top → bottom
    enterMin: 1.1, enterTail: 0.12,                    // the first ask: ≥ 1.1 s and every piece standing

    // ---- toy chest + stand-up pieces (DESIGN §D.3; internal names lines / wagons / tractor / hay kept): one rug row per tray row
    //      with a TOY CHEST at its RIGHT end; the pieces pop out of the chest in ballistic arcs and STAND on the rug as damped
    //      inverted spring-pendulums
    trackUp: 2,           // the rug's front edge (groundY of a line: the chest stands on it) 2 px above the layout's ground line
    bedLiftK: 0.16,       // front edge → the rug line where the pieces stand (a little way back on the rug) = 0.16 × item
    wheelRK: 0.14,        // legacy line.wheelR (unused)
    tractorWK: 0.95, tractorHK: 0.75,   // the chest box (× item, bottom on groundY); room for it is reserved at every row's right end
    lidK: 0.8,            // the open lid may rise ≤ 0.8 × item above the chest (layout keeps that below the board drop zone)
    coupleK: 0.06,        // gap last rug segment → chest (× item)
    wagonPadK: 0.12,      // a rug segment reaches 0.12 × item past its outer pieces (where the row has room)
    trainSide: 6,         // the chest stays ≥ 6 px inside the safe area
    perWagon: 3,          // pieces per rug segment (5 → 3 + 2)
    sinkK: 0.10,          // a standing piece's bottom is 0.10 × its height below the rug line (the wooden stand foot hides it)
    sinkCardK: 0.08, cardKinds: ['eggs', 'dots', 'glyph', 'number'],   // counting / letter / number cards sit a little shallower
    umbrellaClear: 44,    // portrait: a row reaching over Lulu keeps its front edge ≥ 44 px above her box (her head + nightcap)
    rowPadLine: 6,        // portrait: a row's highest piece corner stays ≥ 6 px below the front edge of the row above
    hayK: 90, hayDamp: 5, hayMax: 0.3,   // θ'' = −k θ − c θ' + k·windLean·wind + kicks  (ω 9.5 rad/s, ζ 0.26 → 2–3 wobbles)
    windLean: 0.12,       // a steady breeze w leans the pieces θ ≈ 0.12 w (> 0 = top to the right; noon gusts ± 0.35 → ≈ ± 0.04 rad)
    bobMax: 9,            // layout headroom above the rug line (px; the rug never moves: line.bob stays 0)
    landKick: 0.22, tapKick: 0.25, nearKick: 0.05,     // wobble (rad, first peak): back on the rug / a tap / its row neighbours
    hayPuffTime: 0.5,                                  // piece.hay 1 → 0 (rug fuzz puffing at its base)
    tapBackTime: 0.16,                                 // a tapped piece glides back to its spot on the rug
    lidDelay: 0.15,       // s into the round: the lids spring open (`wave {row}` per chest)
    lidOmega: 14, lidZeta: 0.35,                       // lid spring: ≈ 31 % overshoot (a jack-in-the-box "boing"), settled ≈ 0.6 s
    launchAfter: 0.16, launchGap: 0.15,                // first piece pops out 0.16 s after the lid starts opening, then one every 0.15 s (farthest spot first; playtest R6: 0.18 → 0.15)
    popG: 2600,           // px/s²: real gravity for the flight out of the chest (and the landing bounce)
    popApexK: [0.8, 1.1],                              // apex above the chest mouth (× item): near spot → far spot (5 items away) → flight ≈ 0.55–0.66 s (item 112)
    popTurns: 1,          // whole turns of spin in the air (constant spin rate; lands exactly upright)
    popGrow: 0.12, popPop0: 0.55,                      // the piece grows 0.55 → 1 (ease-out-back) in its first 0.12 s out of the mouth
    popSquash: 0.18,      // landing squash (sy 0.82 / sx 1.14 → the squash spring rings into a small stretch)
    popBouncePx: 12,      // … and a ballistic bounce of 12 px (0.2 s) before it stands
    popKick: 0.2, popKickMin: 0.08, popKickVx: 600,    // θ kick at the landing: 0.2 × min(1, |vx| / 600) (≥ 0.08) in the direction it flew
    popBounceSquash: 0.06,                             // a small squash when the bounce lands
    lidCloseTime: 0.4,    // the last piece stands → `parked {row}` → the lid closes softly (smooth, 0.4 s)
    joltOmega: 24, joltZeta: 0.3, joltMax: 0.25,       // the chest's squash spring
    joltLaunch: 0.07, joltClose: 0.05, joltOpen: -0.06, joltHopLand: 0.12,   // first peaks: recoil at each launch, the lid's thunk, the lid flying open (stretch), the hop landing
    outOpenAt: 0.15, outAt: 0.6, outCloseTime: 0.3,    // round end, s into the page turn: the lid opens (spring), then closes (0.3 s) → `trainOut` + a happy hop
    hopPx: 14,            // the chest's happy hop (ballistic, popG; ≈ 0.21 s)
    windEcho: [0.08, 0.1, 0.07, 0], windGusty: [0.02, 0.2, 0.02, 0],   // headless wind per mood (morning, noon, sunset, night) when main never calls setWind (= Weather windBase / gusty)

    // ---- drag (spring follow + pendulum)
    dragOmega: 28, dragZeta: 0.75, liftPx: 8, liftRate: 12, liftScale: 0.12,
    tiltK: 0.0009, tiltMax: 0.35, tiltOmega: 9, tiltZeta: 0.35,
    squashOmega: 22, squashZeta: 0.35,

    // ---- drops
    snapTime: 0.16, snapSquash: 0.15, boardJig: 2, jigOmega: 30, jigZeta: 0.3,
    homeTime: 0.35, homeTimeMax: 0.6, homePerPx: 0.0006, homeApex: 36, homeSquash: 0.08,
    wrongShake: 10, wrongShakeTime: 0.4, wrongShakeHz: 7, wrongApex: 120, wrongTime: 0.55, wrongTimeMax: 0.85, wrongSquash: 0.22,
    nearGlow: 2.2, assistFlyTime: 0.6, assistApex: 80,
    askGap: 1.0, countStep: 0.5, countHold: 0.8,

    // ---- alive / page turn / planting
    shineTime: 0.7, aliveRamp: 0.4, aliveTime: 2.4, oohAt: 1.2, poofAt: 0.3, poofTime: 0.35, waveStagger: 0.12,
    turnTime: 0.9,                                     // the page turns away (board.turn 0 → 1, smooth)
    seedTime: 0.6, seedApex: 110, seedGap: 0.15,       // then the gold star token flies from the board centre into the toy parade (arc, apex 110 px)
    flowerSlots: 16, flowerPad: 40, flowerAboveHay: 4, flowerGrowOmega: 6.5, flowerGrowZeta: 0.35, flowerSway: 0.15, flowerPulseTime: 0.5,
    flowerColors: ['#E3C2C0', '#F1DFA0', '#C6D6BC'],   // toy parade (DESIGN §D.3): kind 0 stacked block tower, 1 pull-along duck (soft butter), 2 spinning top (= i % 3)
    flowerSpin: 2.5,                                   // rad/s: the parade's spinning top (kind 2) keeps spinning slowly (flowers[i].spin)

    // ---- session done: the toy parade hops in a wave, then the giant music box rises behind the shelf and its gold star rosette pops up
    bloomWaveGap: 0.25, bloomAfterWave: 0.3, bloomRise: 0.8, bloomOpenAt: 1.6, bloomOmega: 4, bloomZeta: 0.8, bloomSize: 300,   // the lid opens + the rosette pops up over ≈ 0.8 s

    // ---- help
    hintAfterMisses: 2, assistAfter: 6, assistAfterYoung: 3, assistMaxAge: 4, assistLateRound: 25, hintTime: 3.2, hintCooldown: 6, hintCycle: 1.6,   // ages ≤ 4: assist after 3 (playtest)
    idleTime: 12, idleBackoff: 1.5, idleMax: 30, idleHintFrom: 2,
    wiggleEvery: [2.6, 5], wiggleKick: 0.12, wiggleOmega: 18, wiggleZeta: 0.15,

    // ---- surprises: one round per chapter (round 1 or 2, never the warm-up); the type rotates per chapter
    surpriseRounds: [1, 2], surpriseTypes: ['chick', 'bubbles'],
    // the WIND-UP MOUSE (internal chick): zooms along its floor strip under the board frame in bursts (110 px/s for 0.6 s, a 0.25 s "tick" stop), pauses to wind
    // down, zooms back, ≈ 7 s; tap → it spins round twice in place (1.2 s)
    chickAt: [3, 8], chickStay: 7, chickSpeed: 110, chickGo: 0.6, chickStop: 0.25, chickRamp: 0.08, chickStepHz: 7, chickHopPx: 2, chickW: 96, chickR: 50,
    chickInTime: 0.4, chickOutTime: 0.6, chickEdge: 70, chickFloorGap: 30, chickFloorMin: 8, chickMinRun: 120, chickHolePad: 12,
    chickPause: 1.2, chickWalkMin: 1.5, chickWalkMax: 2.5, chickFlapTime: 1.2, chickSpinTurns: 2, chickTimes: 2, chickGap: 5, chickPeckHz: 3, chickRise: 0,
    bubblesAt: [3, 7], bubbleN: [4, 6], bubbleGap: 0.45, bubbleR: [24, 34], bubbleRise: [45, 70], bubbleWob: 14, bubblePad: 12, bubblePopTime: 0.25,
    bubbleWaves: 2, bubbleWaveGap: 6,

    // ---- Lulu
    moodTime: { happy: 0.9, cheer: 1.6, oops: 0.8, think: 1.4, talk: 1.0, wave: 1.4, point: 1.2, ooh: 1.1 },
    hopTime: 0.42, lookRate: 6, blink: [2.2, 5], blinkTime: 0.13
  };
  TB.CONFIG = CONFIG;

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
  function inBox(b, x, y, pad) { pad = pad || 0; return x >= b.x - pad && x <= b.x + b.w + pad && y >= b.y - pad && y <= b.y + b.h + pad; }
  /** Initial velocity that gives a damped spring (ω, ζ) released from 0 a first peak of `peak`. */
  function kickFor(peak, w, z) { var s = Math.sqrt(1 - z * z); return peak * w * Math.exp(z / s * Math.atan2(s, z)); }
  function spring(o, k, kv, target, w, z, h) { o[kv] += (w * w * (target - o[k]) - 2 * z * w * o[kv]) * h; o[k] += o[kv] * h; }
  /* Constant-acceleration (parabolic) path from (x0, y0) to (x1, y1) in T s whose apex is H px above the higher end (never
   * above minY): √g = (√(2A0) + √(2A1)) / T, vy0 = −√(2 g A0), ay = g; horizontal: vx0 given, ax = 2(x1 − x0 − vx0 T)/T². */
  function arc(x0, y0, x1, y1, T, H, vx0, minY) {
    var lo = Math.min(y0, y1), ya = Math.min(lo, Math.max(lo - H, minY === undefined ? -1e9 : minY)), A0 = y0 - ya, A1 = y1 - ya;
    var sg = (Math.sqrt(2 * A0) + Math.sqrt(2 * A1)) / T, g = sg * sg;
    return { x0: x0, y0: y0, x1: x1, y1: y1, vx0: vx0 || 0, vy0: -Math.sqrt(2 * g * A0), ax: 2 * (x1 - x0 - (vx0 || 0) * T) / (T * T), ay: g, T: T, t: 0, ya: ya };
  }
  function arcAt(f, t) { return { x: f.x0 + f.vx0 * t + 0.5 * f.ax * t * t, y: f.y0 + f.vy0 * t + 0.5 * f.ay * t * t }; }

  /** DESIGN §2 short-side rule: CSS viewport → logical W×H. */
  function logicalSize(cssW, cssH, cfg) {
    cfg = cfg || CONFIG;
    var S = cfg.shortSide, aspect = cssW / Math.max(1, cssH);
    if (cssW >= cssH) return { W: clamp(Math.round(S * aspect), cfg.minLong, cfg.maxLong), H: S };
    return { W: S, H: clamp(Math.round(S / aspect), cfg.minLong, cfg.maxLong) };
  }
  function ageKey(age) { return clamp(Math.round(+age || 4), 3, 7); }
  /** The biggest piece a round can hold at this age (the size topic's big piece at ages ≤ 4). */
  function maxSizeFor(cfg, age, item) { return ageKey(age) <= 4 ? item * cfg.sizeK.big : item; }

  /* ---------------------------------------------------------------- slot placement (DESIGN §2)
   * n slot centres inside the board rect inset by max(0.6 item, biggest size/2 + slotEdge 16), spread with farthest-point sampling from a jittered
   * 9 × 6 grid, ≥ 1.25 × item (× the pair's mean size) apart. Deterministic per seed. → { pts: [{x, y}], score } (score ≥ 0 ⇔
   * every pair is far enough). */
  function slotInset(cfg, item, sizes) { return Math.max(cfg.slotInset * item, Math.max.apply(null, sizes) / 2 + (cfg.slotEdge === undefined ? 6 : cfg.slotEdge)); }
  /** Busy-scenery penalty of a slot at (x, y): Σ overlap(slot box, rect) / slot area × busyK × item. */
  function busyPen(busy, x, y, size, item, cfg) {
    if (!busy || !busy.length) return 0;
    var h = size / 2, pen = 0;
    for (var i = 0; i < busy.length; i++) {
      var r = busy[i], ow = Math.min(x + h, r.x + r.w) - Math.max(x - h, r.x), oh = Math.min(y + h, r.y + r.h) - Math.max(y - h, r.y);
      if (ow > 0 && oh > 0) pen += ow * oh / (size * size);
    }
    return Math.min(1, pen) * (cfg.busyK || 0) * item;
  }
  function placeSlots(B, sizes, item, cfg, seed, busy) {
    var rng = new TB.RNG((TB.RNG.hash(seed || 1) ^ 0x3a1f5c2b) >>> 0), n = sizes.length, m = slotInset(cfg, item, sizes);
    var x0 = B.x + m, x1 = B.x + B.w - m, y0 = B.y + m, y1 = B.y + B.h - m, i, j, k;
    if (x1 < x0) x0 = x1 = B.x + B.w / 2;
    if (y1 < y0) y0 = y1 = B.y + B.h / 2;
    var GX = 9, GY = 6, cand = [];
    for (i = 0; i < GX; i++) for (j = 0; j < GY; j++) {
      var u = (i + 0.5 + rng.float(-0.35, 0.35)) / GX, v = (j + 0.5 + rng.float(-0.35, 0.35)) / GY;
      cand.push({ x: lerp(x0, x1, clamp((u - 0.5 / GX) * GX / (GX - 1), 0, 1)), y: lerp(y0, y1, clamp((v - 0.5 / GY) * GY / (GY - 1), 0, 1)) });
    }
    function need(a, b) { return cfg.slotK * (sizes[a] + sizes[b]) / 2; }
    var best = null, bestScore = -1e9, bestRank = -1e18;
    for (var s = 0; s < 14 || (bestScore < 0 && s < 90); s++) {   // more restarts only when no spaced set was found yet
      var pts = [cand[rng.int(0, cand.length - 1)]];
      for (k = 1; k < n; k++) {
        var bp = null, bs = -1e9;
        for (i = 0; i < cand.length; i++) {
          var c = cand[i], sc = 1e9;
          for (j = 0; j < pts.length; j++) sc = Math.min(sc, hyp(c.x - pts[j].x, c.y - pts[j].y) - need(j, k));
          if (busy) sc = Math.min(sc, 0.6 * item) - busyPen(busy, c.x, c.y, sizes[k], item, cfg);   // far enough → prefer open sky / grass / road
          sc += rng.float(0, 6);   // a little variety between equally good points
          if (sc > bs) { bs = sc; bp = c; }
        }
        pts.push(bp);
      }
      var score = setScore(pts, need), rank = score;
      if (busy) {   // every pair far enough first; then the least busy set
        rank = score >= 0 ? 1e6 + Math.min(score, 0.6 * item) : score;
        for (k = 0; k < n; k++) rank -= busyPen(busy, pts[k].x, pts[k].y, sizes[k], item, cfg);
      }
      if (best === null || rank > bestRank + 1e-9) { bestRank = rank; bestScore = score; best = pts; }
    }
    if (bestScore < 0 && n > 1) {   // a tight board: try the regular arrangements (1 … n rows, corners first) — the fits check's promise
      for (var nr = 1; nr <= n; nr++) {
        var nc = Math.ceil(n / nr), reg = [];
        for (k = 0; k < n; k++) {
          var ri = Math.floor(k / nc), ci = k % nc, cr = ri === nr - 1 ? n - nc * (nr - 1) : nc;
          reg.push({ x: cr > 1 ? lerp(x0, x1, ci / (cr - 1)) : (x0 + x1) / 2, y: nr > 1 ? lerp(y0, y1, ri / (nr - 1)) : (y0 + y1) / 2 });
        }
        var rs = setScore(reg, need);
        if (rs > bestScore + 1e-9) { bestScore = rs; best = reg; }
      }
    }
    return { pts: best.map(function (p) { return { x: p.x, y: p.y }; }), score: bestScore };
  }
  function setScore(pts, need) {
    var sc = 1e9;
    for (var a = 0; a < pts.length; a++) for (var b = 0; b < a; b++) sc = Math.min(sc, hyp(pts[a].x - pts[b].x, pts[a].y - pts[b].y) - need(b, a));
    return pts.length < 2 ? 1e9 : sc;
  }

  /* ---------------------------------------------------------------- tray spots (places on the rug)
   * Rows (top = nearest the board first): row.y = the rug's front edge (the chest stands on it), row.line = the rug line the pieces stand on, row.top =
   * the highest a piece corner can reach (the biggest piece tipped to hayMax on a body bounced up bobMax), row.x0 … x1 = where piece
   * boxes may stand (the chest's room is reserved right of x1). Spot x = the piece's base x. For n pieces: the fewest rows
   * counted from the BOTTOM (nearest the child's thumb; no empty shelf above a full one) that hold n, shares in proportion to
   * capacity, spread evenly (spacing clamp(span / (c − 1), 1.3, 1.6) × item, never below 1.3 × the round's biggest piece) and
   * centred; the row ends move in by up to trayMargin (as far as the spacing allows) so tilted / wide pieces stay inside the
   * row's ends. With the round's real piece `sizes` (in piece order) a row's neighbours are spaced by their own sizes instead:
   * max(1.3 × item, mean size + spotGap) × the same stretch (≤ 1.6 / 1.3), so the size topic's big piece fits beside the chest.
   * → [{x (base x), y (row.y), line (row.line), row}] (row = index into rows) */
  function rowCap(r, sp, size) { var span = r.x1 - r.x0 - size; return span < 0 ? 0 : Math.floor(span / sp + 1e-9) + 1; }
  function traySpots(L, n, maxSize, cfg, sizes) {
    var rows = L.tray.rows, item = L.item, ms = Math.max(item, maxSize || item), sp = cfg.spotK * ms, out = [], k, q;
    var caps = rows.map(function (r) { return rowCap(r, sp, ms); }), sum = 0, idx = [];
    for (k = rows.length - 1; k >= 0; k--) { sum += caps[k]; idx.unshift(k); if (sum >= n) break; }
    var squeeze = sum < n;
    if (squeeze) {   // an odd viewport (never an Apple device): every row takes a share by width, the spacing squeezes
      idx = rows.map(function (r, i) { return i; }); caps = rows.map(function () { return n; });
    }
    var used = idx.length, share = [], left, wsum = 0, wOf = function (j) { return squeeze ? rows[j].x1 - rows[j].x0 : caps[j]; };
    for (q = 0; q < used; q++) wsum += wOf(idx[q]);
    for (q = 0; q < used; q++) share[q] = Math.max(1, Math.min(caps[idx[q]], Math.floor(n * wOf(idx[q]) / wsum)));
    left = n - share.reduce(function (a, b) { return a + b; }, 0);
    for (k = 0; left > 0 && k < used * 8; k++) { q = used - 1 - (k % used); if (share[q] < caps[idx[q]]) { share[q]++; left--; } }   // extra pieces go to the lower rows first
    for (q = 0; left < 0 && q < used; q++) while (left < 0 && share[q] > 1) { share[q]--; left++; }
    var off = 0, useSz = sizes && sizes.length === n;
    for (q = 0; q < used; q++) {
      var r = rows[idx[q]], c = share[q], span = r.x1 - r.x0 - ms;
      if (useSz) {   // spaced by the real sizes
        var sz = sizes.slice(off, off + c), need = [], N = 0, j;
        off += c;
        for (j = 0; j < c - 1; j++) { need.push(Math.max(cfg.spotK * item, (sz[j] + sz[j + 1]) / 2 + cfg.spotGap)); N += need[j]; }
        var lo0 = r.x0 + sz[0] / 2, hi0 = r.x1 - sz[c - 1] / 2, av = hi0 - lo0;
        if (c === 1) { out.push({ x: (r.x0 + r.x1) / 2, y: r.y, line: r.line, row: idx[q] }); continue; }
        var mg2 = clamp((av - N) / 2, 0, cfg.trayMargin || 0), kk = Math.min((av - 2 * mg2) / N, cfg.spotMaxK / cfg.spotK);
        var x = (lo0 + hi0) / 2 - kk * N / 2;
        for (j = 0; j < c; j++) { out.push({ x: x, y: r.y, line: r.line, row: idx[q] }); if (j < c - 1) x += kk * need[j]; }
        continue;
      }
      var mg = clamp(c > 1 ? (span - (c - 1) * sp) / 2 : span / 2, 0, cfg.trayMargin || 0);   // never below the 1.3 × spacing
      var lo = r.x0 + ms / 2 + mg, hi = Math.max(lo, r.x1 - ms / 2 - mg);
      if (hi <= lo) lo = hi = (r.x0 + r.x1) / 2;
      var g = c > 1 ? Math.min(cfg.spotMaxK * ms, (hi - lo) / (c - 1)) : 0;
      var cx = (lo + hi) / 2;
      for (var i = 0; i < c; i++) out.push({ x: cx + (i - (c - 1) / 2) * g, y: r.y, line: r.line, row: idx[q] });
    }
    return out;
  }

  /**
   * DESIGN §2 layout. Tries the big item (× 1.2 on tall / phone screens) first and falls back to the base item when the board
   * would not hold maxSlots[age] at 1.25 × item or the tray would not hold maxPieces[age] at 1.3 × item.
   */
  function computeLayout(W, H, ins, cfg, age, hudKeep, nNeed) {
    var portrait = H > W, phone = (portrait ? H / W : W / H) > cfg.phoneRatio, tall = H / W > cfg.tallRatio;
    var base = cfg.item[ageKey(age)], ks = (tall || phone) ? [cfg.bigItem, 1] : [1], L = null;
    if (!portrait && phone && cfg.phoneItemMin > base) ks = [cfg.bigItem, cfg.phoneItemMin / base];   // phones in landscape: never below 112 (≥ 100 css hit circles at ages 6–7)
    var lo = cfg.itemMin && cfg.itemMin[ageKey(age)];
    if (lo && lo < base) ks.push(lo / base);
    for (var t = 0; t < ks.length; t++) {
      L = layoutTier(W, H, ins, cfg, age, hudKeep, Math.round(base * ks[t]));
      L.phone = phone;
      if (L.fits) return fewer(L, Math.round(base * ks[t]));
    }
    /* portrait: a round with fewer pieces than maxPieces may need fewer train rows → the same item, a bigger board */
    function fewer(L0, item) {
      if (!portrait || !(nNeed > 0) || nNeed >= cfg.maxPieces[ageKey(age)]) return L0;
      var L1 = layoutTier(W, H, ins, cfg, age, hudKeep, item, false, nNeed);
      L1.phone = phone;
      return L1.fits && L1.tray.rows.length < L0.tray.rows.length ? L1 : L0;
    }
    if (!portrait) for (t = 0; t < ks.length; t++) {   // a short landscape board (iPad 4:3 with insets): let it grow wider (2.5 : 1)
      var Lw = layoutTier(W, H, ins, cfg, age, hudKeep, Math.round(base * ks[t]), true);
      Lw.phone = phone; Lw.wide = true;
      if (Lw.fits) return Lw;
    }
    return L;
  }
  /** The HUD's measured box among the hudKeep boxes (the one in the right half; main.js passes [HUD, bubble]). */
  function hudBox(hk, W) { var best = null; for (var i = 0; i < hk.length; i++) { var b = hk[i]; if (b.x + b.w / 2 > W / 2 && (!best || b.y + b.h > best.y + best.h)) best = b; } return best; }
  /** How far above its base (the rug line) a standing piece of box w × h can reach when tipped up to ±hayMax: the top corner
   *  on the other side = (h − sink)·cos θ + w/2·sin θ (largest at θ = min(hayMax, atan(w/2 / (h − sink)))). */
  function standReach(cfg, w, h, sinkK) {
    var a = h * (1 - (sinkK === undefined ? cfg.sinkK : sinkK)), b = w / 2, t = Math.min(cfg.hayMax, Math.atan2(b, a));
    return a * Math.cos(t) + b * Math.sin(t);
  }
  /** The train geometry for an item size (px). */
  function trainGeo(cfg, item) {
    return { bedLift: cfg.bedLiftK * item, wheelR: cfg.wheelRK * item, tractorW: cfg.tractorWK * item, tractorH: cfg.tractorHK * item,
      lidH: cfg.lidK * item, couple: cfg.coupleK * item, wagonPad: cfg.wagonPadK * item, sinkK: cfg.sinkK, bobMax: cfg.bobMax, side: cfg.trainSide };
  }
  /** Track → the highest corner of the biggest standing piece (bodies bounced up by bobMax). */
  function rowHeight(cfg, item, maxSize) { return cfg.bedLiftK * item + cfg.bobMax + Math.max(standReach(cfg, maxSize, maxSize), standReach(cfg, item, item, cfg.sinkCardK)); }   // the biggest piece, or a shallow card
  function layoutTier(W, H, ins, cfg, age, hudKeep, item, wide, nNeed) {
    ins = insOf(ins);
    var portrait = H > W, tall = H / W > cfg.tallRatio, i, a = ageKey(age);
    var groundY = H - ins.bottom - (portrait ? cfg.groundPort : cfg.groundLand);
    var hk = keepBoxes(hudKeep), hb = hudBox(hk, W);
    var bx = ins.left + cfg.bubbleX, bubble;
    if (portrait) bubble = { x: bx, y: ins.top + cfg.bubbleYPort, w: W - bx - ins.right - cfg.bubbleX, h: cfg.bubbleHPort };
    else bubble = { x: bx, y: ins.top + cfg.bubbleYLand, w: Math.min(cfg.bubbleMaxW, W - ins.right - cfg.bubbleRight - bx), h: cfg.bubbleHLand };
    if (hb && bubble.x + bubble.w > hb.x - 10 && bubble.y < hb.y + hb.h) {   // the measured HUD: narrower beside it, else below
      var room = hb.x - 12 - bubble.x;
      if (!portrait && room >= cfg.bubbleMinW) bubble.w = room;
      else bubble.y = Math.max(bubble.y, hb.y + hb.h + 8);
    }
    bubble.w = Math.max(0, bubble.w);
    var hud = { x: W - ins.right - cfg.hudW, y: 0, w: cfg.hudW + ins.right, h: ins.top + cfg.hudH };
    var ph = portrait ? cfg.luluHPort : cfg.luluHLand;
    var lulu = { x: ins.left + (portrait ? cfg.luluXPort : cfg.luluXLand), y: groundY - cfg.luluFeet, h: ph, w: cfg.luluWFrac * ph };
    var luluBox = { x: lulu.x - lulu.w / 2 - cfg.luluPad, y: lulu.y - ph - cfg.luluPad, w: lulu.w + 2 * cfg.luluPad, h: ph + 2 * cfg.luluPad };
    var col = !portrait && cfg.bubbleCol, phoneLand = !portrait && W / H > cfg.phoneRatio;
    // landscape board band left edge: right of the bubble column (phones: a 240-wide column)
    var bx0Land = ins.left + Math.max(cfg.boardX0Land, phoneLand && cfg.bubbleColWPhone ? cfg.bubbleColX + cfg.bubbleColWPhone + cfg.bubbleColGap + cfg.frame : 0);
    if (col) {   // the left column above Lulu: multi-line, clear of his head (the DOM bubble's tail points down at him)
      var cy = ins.top + cfg.bubbleYLand, cx = ins.left + cfg.bubbleColX;
      bubble = { x: cx, y: cy, w: bx0Land - cfg.frame - cfg.bubbleColGap - cx, h: Math.max(cfg.bubbleColMinH, Math.min(cfg.bubbleColH, luluBox.y - 16 - cy)), col: true };
    }
    var maxSize = maxSizeFor(cfg, a, item), sp = cfg.spotK * item, nMax = nNeed > 0 ? Math.min(nNeed, cfg.maxPieces[a]) : cfg.maxPieces[a];
    var keepTop = 0;   // measured top boxes the board must stay below
    hk.forEach(function (b) { if (b.y + b.h < H / 2) keepTop = Math.max(keepTop, b.y + b.h); });
    /** the lowest measured top box that reaches into the x range [a, b] (the column bubble never pushes the board down) */
    function keepIn(a, b) { var k = 0; hk.forEach(function (q) { if (q.y + q.h < H / 2 && q.x < b && q.x + q.w > a) k = Math.max(k, q.y + q.h); }); return k; }
    var tray, board, rows = [], x0, x1, by, bb;
    // the rug rows: front edge at groundY − trackUp; pieces stand on the rug line bedLift above it; the highest piece corner
    // (biggest piece tipped to hayMax on a body bounced up) rowH above the track stays ≥ zoneGap below every drop zone.
    // Piece boxes stand right of Lulu (x0 = her box's right edge) or, above her head, from the left side; the chest's room
    // (tractorW + couple) is reserved right of every row inside the safe area.
    var TG = trainGeo(cfg, item), rowH = rowHeight(cfg, item, maxSize), track = groundY - cfg.trackUp, luluR = luluBox.x + luluBox.w;
    var trX1 = W - ins.right - TG.side - TG.tractorW - TG.couple;
    if (!portrait) {
      var phoneL = W / H > cfg.phoneRatio;
      var ty = Math.min(H - ins.bottom - item - (phoneL ? cfg.trayBelowPhone : cfg.trayBelow), track - rowH - cfg.zoneGap, track - TG.tractorH - TG.lidH);   // … and the chest's open lid below the drop zone
      x0 = bx0Land; x1 = W - ins.right - cfg.boardRight;
      rows.push({ x0: Math.max(luluR, ins.left + 4), x1: trX1, y: track, line: track - TG.bedLift, top: track - rowH });
      tray = { x: rows[0].x0, y: ty, w: W - ins.right - rows[0].x0, h: H - ins.bottom - ty };
      bb = ty - cfg.boardPad;
      var asp = W / H > cfg.phoneRatio || wide ? cfg.boardAspectPhone : cfg.boardAspect;
      var mk = function (top, xr) { var h0 = Math.max(40, bb - top), w0 = Math.min(xr - x0, asp * h0); h0 = Math.min(h0, Math.max(40, w0 / 1.4)); /* never taller than 1.4 : 1 */ return { x: (x0 + xr) / 2 - w0 / 2, y: top, w: w0, h: h0, r: cfg.boardR }; };
      if (col) {
        // A: from the top, beside the HUD; B: full width, under the HUD — the bigger board wins (iPhone landscape → A, iPad → either)
        var hx = hb ? hb.x : hud.x, hbot = Math.max(hb ? hb.y + hb.h : 0, ins.top + cfg.hudH);
        hk.forEach(function (q) { if (q.y + q.h < H / 2 && q.x + q.w / 2 > W / 2) hx = Math.min(hx, q.x); });   // every measured HUD box (star chip, buttons)
        var xA = Math.min(x1, hx - cfg.frame - cfg.boardHudGap), A = mk(Math.max(ins.top + cfg.boardTopCol + cfg.frame + 8, keepIn(x0, xA) + 12 + cfg.frame + 8), xA);
        var Bc = mk(Math.max(ins.top + cfg.boardTopCol + cfg.frame + 8, hbot + 12 + cfg.frame + 8, keepIn(x0, x1) + 12 + cfg.frame + 8), x1);   // the frame + clamp clear the HUD
        board = A.w * A.h >= Bc.w * Bc.h ? A : Bc;
        if (board === A) x1 = xA;
      } else {
        by = Math.max(ins.top + cfg.boardTopLand, bubble.y + bubble.h + cfg.boardGapLand, keepTop + 12);
        // phones in landscape: the board may grow wider (2.5 : 1) so the bigger pieces still fit the short board
        var bh = Math.max(40, bb - by), bw = Math.min(x1 - x0, asp * bh);
        board = { x: (x0 + x1) / 2 - bw / 2, y: by, w: bw, h: bh, r: cfg.boardR };
      }
    } else {
      var rx0 = Math.max(luluR, ins.left + 4), rx1 = trX1, fx0 = ins.left + cfg.trayLeftPort;
      var gap = Math.max(sp, rowH + cfg.rowPadLine);   // a row's pieces stay clear of the row above
      var r0 = { x0: rx0, x1: rx1, y: track }, have = rowCap(r0, sp, item);
      rows.push(r0);
      while (have < nMax && rows.length < 4) {
        var prev = rows[rows.length - 1], ly = prev.y - gap;
        // a row reaching over Lulu (from the left side) keeps its front edge umbrellaClear above her box (her head + nightcap);
        // while a row beside her (from her right edge) is enough, it stays there
        var over = luluBox.y - cfg.umbrellaClear, clear = ly <= over;
        var rA = { x0: rx0, x1: rx1, y: ly }, rB = { x0: fx0, x1: rx1, y: Math.min(ly, over) };
        var r = clear ? { x0: fx0, x1: rx1, y: ly } : have + rowCap(rA, sp, item) >= nMax ? rA : rB;
        rows.push(r); have += rowCap(r, sp, item);
      }
      rows.reverse();   // top (nearest the board) first
      rows.forEach(function (q) { q.line = q.y - TG.bedLift; q.top = q.y - rowH; });
      var ty2 = Math.min(rows[0].top - cfg.zoneGap, rows[0].y - TG.tractorH - TG.lidH);   // the top chest's open lid stays below the drop zone
      var tx0 = Math.min.apply(null, rows.map(function (q) { return q.x0; }));
      tray = { x: tx0, y: ty2, w: W - ins.right - tx0, h: H - ins.bottom - ty2 };
      by = Math.max(bubble.y + bubble.h + cfg.boardGapPort, keepTop + 12);
      bb = Math.min(ty2 - cfg.boardPad, luluBox.y - cfg.frame - 8);   // the full-width board (+ frame) stays above Lulu's head
      var bwP = W - ins.left - ins.right - 2 * cfg.boardSide, space = Math.max(40, bb - by), bhP = Math.min(cfg.boardAspectPort * bwP, space);
      board = { x: ins.left + cfg.boardSide, y: by + (space - bhP) * cfg.boardCentrePort, w: bwP, h: bhP, r: cfg.boardR };
    }
    tray.rows = rows;
    var L = { W: W, H: H, ins: ins, portrait: portrait, tall: tall, phone: false, groundY: groundY, bubble: bubble, hud: hud, lulu: lulu, luluBox: luluBox,
      board: board, frame: cfg.frame, tray: tray, item: item, maxSize: maxSize, slotScale: cfg.slotScale, hitR: cfg.hitK * item + cfg.hitPad,
      safe: { x: ins.left, y: ins.top, w: W - ins.left - ins.right, h: H - ins.bottom - ins.top } };
    L.keep = [{ x: bubble.x, y: bubble.y, w: bubble.w, h: bubble.h, kind: 'bubble' }, { x: hud.x, y: hud.y, w: hud.w, h: hud.h, kind: 'hud' }];
    hk.forEach(function (b) { b.kind = 'hudKeep'; L.keep.push(b); });
    TG.rowH = rowH; L.train = TG;
    tray.spots = traySpots(L, nMax, item, cfg).map(function (s) { return { x: s.x, y: s.line - item * (0.5 - cfg.sinkK), row: s.row }; });   // standing centres (at rest)
    // does everything fit? the board holds maxSlots at 1.25 × item, the tray maxPieces at 1.3 × item
    var cap = rows.reduce(function (s, q) { return s + rowCap(q, sp, item); }, 0);
    var sizes = []; for (i = 0; i < cfg.maxSlots[a]; i++) sizes.push(item);
    var ps = placeSlots(board, sizes, item, cfg, 1);
    for (var sd = 2; sd <= 6 && ps.score >= 0; sd++) { var q2 = placeSlots(board, sizes, item, cfg, sd); if (q2.score < ps.score) ps = q2; }   // any round seed must fit
    var sizeOk = a > 4 || placeSlots(board, [maxSize, item * cfg.sizeK.small], item, cfg, 1).score >= 0;
    L.trayCap = cap; L.slotScore = ps.score;
    L.fits = cap >= nMax && ps.score >= 0 && sizeOk && board.h >= 2 * slotInset(cfg, item, [item]) - 1;
    return L;
  }

  // ------------------------------------------------------------------ World
  function World(opts) {
    opts = opts || {};
    this.cfg = merge(CONFIG, opts.config);
    this.rngSeed = opts.seed !== undefined ? opts.seed : 1;   // (w.seed is the flying flower seed)
    this.rng = new TB.RNG(this.rngSeed);
    this._crng = new TB.RNG((TB.RNG.hash(this.rngSeed) ^ 0x51ed27) >>> 0);   // cosmetic randomness (swings, blinks, wiggles, drips, surprises)
    this.age = TB.Content.ageOf(opts.age !== undefined ? opts.age : 4);
    this.lang = opts.lang === 'vi' ? 'vi' : 'en';
    this._pendingAge = this.age; this._pendingLang = this.lang;
    this.state = 'menu'; this.phase = null;
    this.level = 0; this.levels = []; this.topic = null; this.weather = 0;
    this.round = 0; this.roundsPerLevel = this.cfg.roundsPerLevel;
    this.stars = 0; this.levelStars = 0; this.roundStars = 0; this.misses = 0; this.stepMisses = 0; this.streak = 0;
    this.time = 0; this.stateTime = 0; this.phaseTime = 0; this.alpha = 0; this._acc = 0;
    this.cur = null; this.step = -1; this.talk = null; this.talkAnswered = null;
    this.pieces = []; this.slots = []; this.pictures = []; this.bubbles = []; this.chick = null; this.hintHand = null; this.bloom = null; this.fish = null;
    this.lines = []; this.flowers = []; this.seed = null; this.wind = 0; this._windExt = null; this._train = null; this._parked = false; this._finale = null;
    this.board = { x: 0, y: 0, w: 0, h: 0, r: 26, ox: 0, _pox: 0, vox: 0, tilt: 0, _ptilt: 0, jig: 0, _pjig: 0, vjig: 0, shine: 0, _pshine: 0,
      alive: 0, _palive: 0, turn: 0, _pturn: 0, unroll: 0, _punroll: 0, scene: 'beds', season: 0, show: false, flip: false };
    this.lulu = { x: 0, y: 0, h: 200, mood: 'idle', moodT: 0, blinkT: 3, blink: false, look: 0, lookX: 0, hop: 0, _phop: 0, _hopT: -1 };
    this.finger = { x: 0, y: 0, down: false };
    this.hudKeep = opts.hudKeep || null; this.lastTopics = null; this.surprise = null; this._surpriseOff = 0; this._surpriseRound = 1;
    this.magnet = false;
    this.events = []; this.sessions = 0;
    this._idleN = 0; this._idleT = 0; this._idleGap = this.cfg.idleTime; this._lastHintT = -1e9; this.levelStartTime = 0;
    this._talkAskT = 0; this._talkAsks = 0; this._press = null; this.held = null; this.tapMoveMin = this.cfg.tapMovePx;
    this._usedKeys = []; this._prevAns = null; this._prevAnsRun = 0; this._stepDone = false; this._waitAsk = -1; this._noProg = 0; this._missHint = 0;
    this._view = null; this._vp = null; this._wiggleT = 3;
    this.setViewport(opts.width || 1280, opts.height || 720, opts.ins || null);
  }
  World.logicalSize = logicalSize;
  World.computeLayout = function (W, H, ins, cfg, age, hudKeep, nNeed) { return computeLayout(W, H, ins, merge(CONFIG, cfg), age === undefined ? 4 : age, hudKeep, nNeed); };
  World.placeSlots = function (board, sizes, item, cfg, seed) { return placeSlots(board, sizes, item, merge(CONFIG, cfg), seed); };
  World.traySpots = function (L, n, maxSize, cfg, sizes) { return traySpots(L, n, maxSize, merge(CONFIG, cfg), sizes); };
  World.standReach = function (w, h, cfg, sinkK) { return standReach(merge(CONFIG, cfg), w, h, sinkK); };
  World.kickFor = kickFor;
  World.arc = arc;

  var P = World.prototype;
  /** true while a drop of the asked piece would be judged right now (round, play phase, the step open, nothing snapping). */
  Object.defineProperty(P, 'interactive', { get: function () { return this.state === 'round' && this.phase === 'play' && !this._stepDone && !this._snapping(); } });
  Object.defineProperty(P, 'stepInfo', { get: function () { return this.cur && this.step >= 0 ? this.cur.steps[this.step] || null : null; } });
  P._emit = function (e) { this.events.push(e); };
  P.drainEvents = function () { var e = this.events; this.events = []; return e; };
  P.setAge = function (a) { this._pendingAge = TB.Content.ageOf(a); };
  P.setLang = function (l) { this._pendingLang = l === 'vi' ? 'vi' : 'en'; };
  P._setState = function (s) { this.state = s; this.stateTime = 0; };
  P._setPhase = function (p) { this.phase = p; this.phaseTime = 0; };
  P._mood = function (m, t) { this.lulu.mood = m; this.lulu.moodT = t || this.cfg.moodTime[m] || 1; };
  P._hop = function () { this.lulu._hopT = 0; };
  P.skipTalk = function () { if (this.state === 'talk') this._levelDone(); };
  P.pieceById = function (id) { for (var i = 0; i < this.pieces.length; i++) if (this.pieces[i].id === id) return this.pieces[i]; return null; };
  P.slotById = function (id) { for (var i = 0; i < this.slots.length; i++) if (this.slots[i].id === id) return this.slots[i]; return null; };
  P._tapMove = function () { return Math.max(this.cfg.tapMovePx, +this.tapMoveMin || 0); };
  P._luluMouth = function () { var B = this.layout.lulu; return { x: B.x + 0.18 * B.h, y: B.y - 0.62 * B.h }; };
  // ages ≤ 4: assist after 3 misses, or after 2 once the round has run > assistLateRound s (playtest v7: keeps the slowest
  // tap-only child's session p90 ≤ 8 min with few extra fly-ins for a typical child)
  P._assistAfter = function () {
    if (this.age > this.cfg.assistMaxAge) return this.cfg.assistAfter;
    return this.time - (this._rt0 || 0) > this.cfg.assistLateRound ? 2 : this.cfg.assistAfterYoung;
  };
  P._snapping = function () { for (var i = 0; i < this.pieces.length; i++) if (this.pieces[i].state === 'snap') return true; return false; };
  P._grabbable = function (p) { return p.state === 'rest' || p.state === 'home'; };
  /** main.js: world.setWind(weather.ambient.wind) every frame (−1..1, > 0 blows right). Without it (headless) the world uses the
   *  same wind model as TB.Weather for its mood (deterministic in time). */
  P.setWind = function (v) { this._windExt = v === null || v === undefined || !isFinite(+v) ? null : clamp(+v, -1, 1); };
  P._windNow = function () {
    if (this._windExt !== null) return this._windExt;
    var c = this.cfg, m = ((this.weather | 0) % 4 + 4) % 4, t = this.time, e = t % 5.5;
    var wander = 0.3 * Math.sin(t * 0.37) + 0.15 * Math.sin(t * 0.91 + 1.3);
    var gust = e < 0.6 ? smooth(e / 0.6) : e < 1.4 ? 1 : e < 2.9 ? 1 - smooth((e - 1.4) / 1.5) : 0;
    return clamp(c.windEcho[m] * (1 + wander) + c.windGusty[m] * gust, -1, 1);
  };

  /** The current question {promptKey, params, mode, step, nameKind, nameValue, need} (enter / play), else null. */
  P.prompt = function () {
    if (this.state !== 'round' || !this.cur || (this.phase !== 'play' && this.phase !== 'enter')) return null;
    var i = Math.max(0, this.step), s = this.cur.steps[i];
    if (!s) return null;
    return { promptKey: s.promptKey, params: s.params, mode: s.mode, step: i, nameKind: s.nameKind, nameValue: s.nameValue, need: s.need };
  };

  // ---------------------------------------------------------------- geometry + test hooks (logical px)
  P._hitR = function (p) { return this.cfg.hitK * p.size + this.cfg.hitPad; };
  /** The piece's hit circle {x, y, r} (where it is now). */
  P.pieceHit = function (id) { var p = this.pieceById(id); return p ? { x: p.x, y: p.y, r: this._hitR(p) } : null; };
  /** The grabbable tray piece under (x, y): inside its hit circle, the nearest centre wins. */
  P._pieceAt = function (x, y) {
    var best = null, bd = 1e9;
    for (var i = 0; i < this.pieces.length; i++) {
      var p = this.pieces[i];
      if (!this._grabbable(p)) continue;
      var d = hyp(x - p.x, y - p.y);
      if (d <= this._hitR(p) && d < bd) { bd = d; best = p; }
    }
    return best;
  };
  /** The piece's visible box (PuzzleArt.pieceBox when loaded, else size × size). */
  P._box = function (thing, size) {
    var A = TB.PuzzleArt;
    if (A && typeof A.pieceBox === 'function') { try { var b = A.pieceBox(thing, size); if (b && b.w > 0 && b.h > 0) return { w: Math.min(size, b.w), h: Math.min(size, b.h) }; } catch (e) { /* headless */ } }
    return { w: size, h: size };
  };
  /** Drop zone of a slot: the piece box around the slot centre, +30 px left / right / down and +90 px up. */
  P.slotZone = function (id) {
    var s = this.slotById(id), c = this.cfg;
    if (!s) return null;
    var b = this._box(s.thing, s.size);
    return { x: s.x - b.w / 2 - c.zonePad, y: s.y - b.h / 2 - c.zoneUp, w: b.w + 2 * c.zonePad, h: b.h + c.zoneUp + c.zonePad };
  };
  P.boardZone = function () { var B = this.layout.board, p = this.cfg.boardPad; return { x: B.x - p, y: B.y - p, w: B.w + 2 * p, h: B.h + 2 * p }; };
  /** A logical point inside the slot's drop zone (its centre). */
  P.slotDrop = function (id) { var s = this.slotById(id); return s ? { x: s.x, y: s.y } : null; };
  P._luluBox = function () { return this.layout.luluBox; };
  /** Lulu's tap box: {x, y (CENTRE), w, h}. */
  P.luluHit = function () { var b = this._luluBox(); return { x: b.x + b.w / 2, y: b.y + b.h / 2, w: b.w, h: b.h }; };
  P._chickC = function () { var g = this.chick; return g ? { x: g.x, y: g.y - 0.4 * g.size * 0.875, r: this.cfg.chickR } : null; };
  /** The chick's tap circle while it can be tapped (zooming / pausing on its floor strip under the board frame), else null.
   *  It never stands over the tray, so a tray piece can never hide it. */
  P.chickHit = function () {
    var g = this.chick, L = this.layout;
    if (!g || g.state !== 'walk' || g.a < 0.99 || g.x < L.ins.left + 30 || g.x > L.W - L.ins.right - 30) return null;
    return this._chickC();
  };
  /** The first bubble that can be tapped (rising, fully on screen, clear of the HUD / speech bubble and of tray pieces). */
  P.bubbleHit = function () {
    var L = this.layout;
    for (var i = 0; i < this.bubbles.length; i++) {
      var b = this.bubbles[i];
      if (b.state !== 'rise' || b.y - b.r < L.ins.top + 4 || b.y + b.r > L.H) continue;
      var bad = false;
      for (var k = 0; k < L.keep.length; k++) if (inBox(L.keep[k], b.x, b.y, b.r)) bad = true;
      if (bad || this._pieceAt(b.x, b.y)) continue;
      return { x: b.x, y: b.y, r: b.r + this.cfg.bubblePad, i: i };
    }
    return null;
  };
  /** What to drag next for the right answer: {piece, slot} | null. */
  P.answer = function () {
    if (!this.interactive) return null;
    var p = this._askedPiece();
    return p ? { piece: p.id, slot: p.slot } : null;
  };
  /** The asked piece (find: the target; findAll: the first unplaced target, the held one first). */
  P._askedPiece = function () {
    var s = this.stepInfo;
    if (!s) return null;
    var h = this.held && this.pieceById(this.held);
    if (h && s.targets.indexOf(h.id) >= 0) return h;
    for (var i = 0; i < s.targets.length; i++) { var p = this.pieceById(s.targets[i]); if (p && p.state !== 'placed' && p.state !== 'snap') return p; }
    return null;
  };
  P._isAsked = function (p) { var s = this.stepInfo; return !!s && s.targets.indexOf(p.id) >= 0 && p.state !== 'placed'; };

  // ---------------------------------------------------------------- viewport
  P.setViewport = function (W, H, ins) { this._view = { W: W, H: H, ins: insOf(ins) }; this._relayout(false); };
  P._relayout = function (force) {
    var v = this._view;
    var key = v.W + 'x' + v.H + ':' + JSON.stringify(v.ins) + ':' + this.age + ':' + JSON.stringify(this.hudKeep || null) + ':' + (this._needN || 0);
    if (key === this._vp && !force) return false;
    var had = !!this.layout;
    this._vp = key;
    this.layout = computeLayout(v.W, v.H, v.ins, this.cfg, this.age, this.hudKeep, this._needN || 0);   // portrait: rows for THIS round's pieces
    this.layout.hudKeep = keepBoxes(this.hudKeep);
    var B = this.layout.lulu, Bd = this.layout.board;
    this.lulu.x = B.x; this.lulu.y = B.y; this.lulu.h = B.h;
    this.board.x = Bd.x; this.board.y = Bd.y; this.board.w = Bd.w; this.board.h = Bd.h; this.board.r = Bd.r;
    if (had) this._snapAll();
    this._spreadFlowers();
    return true;
  };
  /** Rotation / resize mid-round (DESIGN §5.2): cancel the drag (the held piece glides home), slots re-placed from (u, v), the
   *  trains rebuilt at the new rows / spots (a train still driving in parks at once; one driving off keeps driving off), pieces
   *  stand still on the rug at their new spots, placed pieces follow their slots, snapping pieces land, the chick re-perches,
   *  bubbles go, the toy parade re-spreads (see _relayout). */
  P._snapAll = function () {
    var i, L = this.layout;
    this._press = null;
    if (this.cur && this.slots.length) {
      this._placeSlotsFromUV();
      this._layoutPieces();
      if (this._train && (this._train.mode === 'in' || this._train.mode === 'wait')) this._parkNow();
      for (i = 0; i < this.pieces.length; i++) {
        var p = this.pieces[i];
        if (p.state === 'snap') this._land(p);
        if (p.state === 'placed') { var s = this.slotById(p.slot); p.x = p._px = s.x; p.y = p._py = s.y; }
        else if (p.state === 'held') { p.x = clamp(p.x, 0, L.W); p.y = clamp(p.y, 0, L.H); }
        else if (p.state !== 'gone') {   // standing still on the rug at its new spot (a piece flying home lands there: its `peg`)
          var flying = p.state === 'home' || p.state === 'wrong', fk = p.state === 'wrong' ? 'wrong' : (p.f && p.f.kind) || 'home';
          this._setRest(p);
          if (flying) this._emit({ type: 'peg', id: p.id, kind: fk, x: p.base.x, y: p.base.y });
        }
      }
      if (this.held) this.cancelDrag();
    }
    this.bubbles = [];
    if (this.chick) {
      var g = this.chick; g.pr = null; this._chickPlan();
      if (!g.pr) this.chick = null;   // no floor strip on the new layout: the mouse is gone
      else { g.x = g._px = clamp(g.x, g.lo, g.hi); g.y = g._py = g.pr.y; }
    }
    if (this.hintHand) this._hintGeo();
    if (this.bloom) this._bloomGeo();
  };
  /** Slot centres from the stored (u, v); if the new board brings two slots too close, re-place them with the round seed. */
  P._placeSlotsFromUV = function () {
    var B = this.layout.board, cfg = this.cfg, item = this.layout.item, sizes = this.slots.map(function (s) { return s.size; }), i;
    for (i = 0; i < this.slots.length; i++) this.slots[i].size = this._sizeOf(this.slots[i].thing);
    sizes = this.slots.map(function (s) { return s.size; });
    var m = slotInset(cfg, item, sizes), pts = this.slots.map(function (s) {
      return { x: clamp(B.x + s.u * B.w, B.x + m, Math.max(B.x + m, B.x + B.w - m)), y: clamp(B.y + s.v * B.h, B.y + m, Math.max(B.y + m, B.y + B.h - m)) };
    });
    var need = function (a, b) { return cfg.slotK * (sizes[a] + sizes[b]) / 2; };
    if (setScore(pts, need) < 0) { pts = placeSlots(B, sizes, item, cfg, this.cur.seed, this._busy()).pts; }
    for (i = 0; i < this.slots.length; i++) {
      var s = this.slots[i];
      s.x = pts[i].x; s.y = pts[i].y; s.u = (s.x - B.x) / B.w; s.v = (s.y - B.y) / B.h;
    }
  };
  /** Busy scenery of this round's picture (trees, windows, the chalkboard) in logical px, or null (headless / no art). */
  P._busy = function () {
    var A = TB.PuzzleArt, Bd = this.layout.board, B = this.board;
    if (!A || typeof A.sceneBusy !== 'function' || !this.cur) return null;
    try {
      return A.sceneBusy(this.cur.scene, Bd.w, Bd.h, { flip: !!B.flip }).map(function (r) { return { x: Bd.x + r.x, y: Bd.y + r.y, w: r.w, h: r.h }; });
    } catch (e) { return null; }
  };
  P._sizeOf = function (thing) { return this.layout.item * this.cfg.slotScale * (thing.size ? this.cfg.sizeK[thing.size] || 1 : 1); };
  /** Spots on the rug for every piece of the round (left → right, rows from the bottom) + one RUG ROW with its TOY CHEST per used
   *  row: the pieces of a row are grouped into rug segments of ≤ perWagon (5 → 3 + 2), each reaching wagonPad past its outer pieces
   *  (inside the row; ≥ couple apart). The chest stands at the row's RIGHT end, in the room the layout reserves for it (its left
   *  edge = row.x1 + couple), so it never moves between rounds on the same row and its mouth is never above a resting spot.
   *  The dynamic chest state (mode, lid, jolt, hop) of a row survives a relayout. */
  var CHEST_KEYS = ['mode', 'lid', 'vlid', 'lidT', 'lidClose', 'lid0', 'lidCloseT', 'onClose', 'jolt', 'vjolt', 'hop', 'vhop', 'parked'];
  P._layoutPieces = function () {
    var self = this, L = this.layout, cfg = this.cfg, maxS = 0, TG = L.train;
    this.pieces.forEach(function (p) { p.size = self._sizeOf(p.thing); maxS = Math.max(maxS, p.size); });
    var sp = traySpots(L, this.pieces.length, maxS, this.cfg, this.pieces.map(function (p) { return p.size; })), used = [];
    this.pieces.forEach(function (p, k) {
      var b = self._box(p.thing, p.size), s = sp[k];
      p.spotX = s.x; p.boxH = b.h; p.boxW = b.w; p.spot = k; p.row = s.row; p.sink = (cfg.cardKinds.indexOf(p.thing.kind) >= 0 ? cfg.sinkCardK : cfg.sinkK) * b.h; p.L = b.h / 2 - p.sink; p.homeRot = 0;
      if (used.indexOf(s.row) < 0) used.push(s.row);
    });
    var old = this.lines || [];
    this.lines = used.slice().sort(function (a, b) { return a - b; }).map(function (r) {
      var row = L.tray.rows[r], ps = self.pieces.filter(function (p) { return p.row === r; }).sort(function (a, b) { return a.spotX - b.spotX; });
      var c = ps.length, nW = Math.ceil(c / cfg.perWagon), per = Math.floor(c / nW), extra = c % nW, k = 0, wag = [];
      var lo = Math.max(row.x0, L.ins.left + 4), hi = row.x1;
      for (var j = 0; j < nW; j++) {   // a rug segment: wagonPad past its outer pieces' boxes, but never past the row (Lulu / the chest's room)
        var m = per + (j < extra ? 1 : 0), a = ps[k], b = ps[k + m - 1], ea = a.spotX - a.size / 2, eb = b.spotX + b.size / 2;
        wag.push({ x0: Math.min(ea, Math.max(lo, ea - TG.wagonPad)), x1: Math.max(eb, Math.min(hi, eb + TG.wagonPad)) });
        k += m;
      }
      for (j = 1; j < wag.length; j++) if (wag[j].x0 - wag[j - 1].x1 < TG.couple) {   // segments ≥ couple apart, split in the middle
        var mid = (wag[j].x0 + wag[j - 1].x1) / 2;
        wag[j - 1].x1 = mid - TG.couple / 2; wag[j].x0 = mid + TG.couple / 2;
      }
      var tx = Math.max(row.x1, wag[wag.length - 1].x1) + TG.couple, prev = null;
      for (j = 0; j < old.length; j++) if (old[j].row === r) prev = old[j];
      var ln = { row: r, x0: wag[0].x0, x1: wag[wag.length - 1].x1, y: row.line, groundY: row.y, top: row.top, wheelR: TG.wheelR,
        ox: 0, vx: 0, acc: 0, bob: 0, vbob: 0, wheelA: 0, _pox: 0, _pbob: 0, _pwheelA: 0, a: 1,
        mode: 'wait', lid: 0, vlid: 0, lidT: 0, lidClose: -1, lid0: 0, lidCloseT: cfg.lidCloseTime, onClose: null, jolt: 0, vjolt: 0, hop: 0, vhop: 0, parked: false,
        _plid: 0, _pjolt: 0, _phop: 0,
        wagons: wag, tractor: { x: tx, y: row.y - TG.tractorH, w: TG.tractorW, h: TG.tractorH, dir: 1 },
        mouth: { x: tx + TG.tractorW / 2, y: row.y - TG.tractorH } };
      var like = prev || (old.length ? old[old.length - 1] : null);   // a row a rotation added joins the others' state
      if (like) CHEST_KEYS.forEach(function (key) { ln[key] = like[key]; });
      if (!prev && like && (ln.mode === 'wait' || ln.mode === 'in')) { ln.mode = 'wait'; ln.parked = false; }   // (mid-enter: it still waves + parks)
      ln._plid = ln.lid; ln._pjolt = ln.jolt; ln._phop = ln.hop;
      return ln;
    });
    this.pieces.forEach(function (p) {
      for (var i = 0; i < self.lines.length; i++) if (self.lines[i].row === p.row) p.line = i;
      if (!p.base) p.base = { x: 0, y: 0, _px: 0, _py: 0 };
      self._baseAt(p);
    });
    // render may still read the tray info: the rows / spots this round uses (standing centres at rest)
    L.tray.used = used; L.tray.roundSpots = sp.map(function (s) { return { x: s.x, y: s.line - L.item * (0.5 - cfg.sinkK), row: s.row }; });
  };
  /** Kick a chest's squash spring (first peak; > 0 = squashed down, < 0 = stretched up). */
  P._jolt = function (ln, peak) { var c = this.cfg; ln.vjolt += (peak < 0 ? -1 : 1) * kickFor(Math.abs(peak), c.joltOmega, c.joltZeta); };
  /** Start closing a chest's lid (smooth, T s); `then` = what happens when it shuts ('park' | 'out'). */
  P._closeLid = function (ln, T, then) { ln.lidT = 0; ln.lidClose = 0; ln.lid0 = Math.max(0, ln.lid); ln.lidCloseT = T; ln.onClose = then || null; ln.vlid = 0; };
  /** Round start: every chest's lid springs open (`wave {row, x, y}` = the chest mouth); its pieces are queued farthest first. */
  P._openChests = function () {
    var c = this.cfg, self = this;
    this._train.mode = 'in'; this._train.t0 = this._train.t;
    this.lines.forEach(function (ln, i) {
      ln.mode = 'in'; ln.lidT = 1; ln.lidClose = -1; ln.parked = false;
      self._jolt(ln, c.joltOpen);
      self._emit({ type: 'wave', row: ln.row, x: ln.mouth.x, y: ln.mouth.y });
      self.pieces.filter(function (p) { return p.line === i && p.state === 'drop'; })
        .sort(function (a, b) { return Math.abs(b.spotX - ln.mouth.x) - Math.abs(a.spotX - ln.mouth.x) || a.spotX - b.spotX; })
        .forEach(function (p, k) { p.ch = { ph: 'wait', at: c.launchAfter + k * c.launchGap, k: k, t: 0 }; });
    });
  };
  /** Chests: the lid (spring to lidT, or a smooth close), the squash spring, the happy hop; a row whose pieces all stand parks
   *  (`parked {row, x, y}` → the lid closes). */
  P._stepTrain = function (h) {
    var c = this.cfg, tr = this._train, i, self = this;
    if (!tr || !this.lines.length) return;
    tr.t += h;
    if (tr.mode === 'wait' && tr.t >= c.lidDelay) this._openChests();
    var allParked = true;
    for (i = 0; i < this.lines.length; i++) {
      var ln = this.lines[i];
      if (ln.lidClose >= 0) {   // closing softly
        ln.lidClose += h;
        var u = ln.lidClose / Math.max(1e-3, ln.lidCloseT);
        ln.lid = ln.lid0 * (1 - smooth(u)); ln.vlid = 0;
        if (u >= 1) {
          ln.lid = 0; ln.lidClose = -1; this._jolt(ln, c.joltClose);   // thunk
          if (ln.onClose === 'out') {   // round end: shut → a happy hop (trainOut once, from the bottom row)
            ln.mode = 'done'; ln.vhop = Math.sqrt(2 * c.popG * c.hopPx); this._jolt(ln, -c.joltLaunch);
            if (i === this.lines.length - 1) this._emit({ type: 'trainOut', row: ln.row, x: ln.tractor.x + ln.tractor.w / 2, y: ln.groundY });
          }
          ln.onClose = null;
        }
      } else {
        spring(ln, 'lid', 'vlid', ln.lidT, c.lidOmega, c.lidZeta, h);
        if (ln.lid < 0) { ln.lid = 0; ln.vlid = 0; }
      }
      spring(ln, 'jolt', 'vjolt', 0, c.joltOmega, c.joltZeta, h);
      if (Math.abs(ln.jolt) > c.joltMax) { ln.jolt = clamp(ln.jolt, -c.joltMax, c.joltMax); ln.vjolt *= -0.3; }
      if (ln.hop > 0 || ln.vhop > 0) {   // ballistic hop (≥ 0 = up)
        ln.vhop -= c.popG * h; ln.hop += ln.vhop * h;
        if (ln.hop <= 0) { ln.hop = 0; ln.vhop = 0; this._jolt(ln, c.joltHopLand); }
      }
      if (ln.mode === 'in') {
        var mine = this.pieces.filter(function (p) { return p.line === i; });
        if (mine.length && mine.every(function (p) { return p.state !== 'drop'; })) this._parkLine(i);
      }
      if (ln.mode === 'wait' || ln.mode === 'in') allParked = false;
    }
    if (tr.mode === 'in' && allParked) { tr.mode = 'park'; this._parked = true; }
    void self;
  };
  /** Row i: every piece stands on the rug → `parked {row, x, y (chest centre / its groundY)}`, the lid closes softly. */
  P._parkLine = function (i) {
    var ln = this.lines[i];
    if (ln.parked) return;
    ln.parked = true; ln.mode = 'park';
    this._closeLid(ln, this.cfg.lidCloseTime, 'park');
    this._emit({ type: 'parked', row: ln.row, x: ln.tractor.x + ln.tractor.w / 2, y: ln.groundY });
  };
  /** Rotation / resize mid-enter: nothing stays in the air or in the chest — every piece still popping out stands at its spot at
   *  once (its `pieceLand` if it had not landed yet), every row parks, the lids shut. Event order kept: wave → pieceLand → parked. */
  P._parkNow = function () {
    var tr = this._train;
    if (tr && tr.mode === 'wait') this._openChests();
    for (var i = 0; i < this.lines.length; i++) {
      var ln = this.lines[i];
      if (ln.mode === 'wait') { ln.mode = 'in'; this._emit({ type: 'wave', row: ln.row, x: ln.mouth.x, y: ln.mouth.y }); }   // a row the rotation added
      for (var k = 0; k < this.pieces.length; k++) {
        var p = this.pieces[k];
        if (p.line !== i || p.state !== 'drop') continue;
        var landed = p.ch && p.ch.ph === 'bounce';
        p.ch = null; p.air = 0; p.hopY = 0; p.pop = 1;
        this._setRest(p);
        if (!landed) this._emit({ type: 'pieceLand', id: p.id, i: k, x: p.base.x, y: p.base.y });
      }
      if (!ln.parked) this._parkLine(i);
      ln.lid = ln._plid = 0; ln.vlid = 0; ln.lidT = 0; ln.lidClose = -1; ln.onClose = null; ln.jolt = ln._pjolt = 0; ln.vjolt = 0;
    }
    if (tr) tr.mode = 'park';
    this._parked = true;
  };
  /** Round end (page turn): every chest's lid springs open again; at outAt it closes (outCloseTime) → `trainOut` + a happy hop. */
  P._trainOut = function () {
    if (!this.lines.length || !this._train || this._train.mode === 'out') return;
    this._train = { mode: 'out', t: 0, closing: false };
    for (var i = 0; i < this.lines.length; i++) { var ln = this.lines[i]; ln.mode = 'out'; ln.lidT = 1; ln.lidClose = -1; this._jolt(ln, this.cfg.joltOpen); }
  };
  P._trainClose = function () {
    if (!this._train || this._train.mode !== 'out' || this._train.closing) return;
    this._train.closing = true;
    for (var i = 0; i < this.lines.length; i++) this._closeLid(this.lines[i], this.cfg.outCloseTime, 'out');
  };
  /** A piece's base (pivot at the rug line) at its spot; homeX/homeY = its upright rest centre. */
  P._baseAt = function (p) {
    var ln = this.lines[p.line], b = p.base;
    if (!ln || !b) return;
    b.x = p.spotX; b.y = ln.y;
    p.homeX = b.x; p.homeY = b.y - p.L;
  };
  /** Place a standing piece from its base + wobble angle (centre = base + (L − q·boxH/2)·(sin θ, −cos θ), rot = θ; the squash
   *  keeps its foot planted on the rug) − the landing bounce (hopY px up). */
  P._hang = function (p, snap) {
    var b = p.base, l = p.L - (p.q || 0) * (p.boxH || p.size) / 2;
    p.x = b.x + l * Math.sin(p.th); p.y = b.y - l * Math.cos(p.th) - (p.hopY || 0); p.rot = p.th;
    if (snap) { p._px = p.x; p._py = p.y; p._prot = p.rot; b._px = b.x; b._py = b.y; }
  };
  /** Where a piece coming home will stand (now): upright at its spot on the rug. */
  P._restPos = function (p) { return { x: p.homeX, y: p.homeY }; };
  P._setRest = function (p) {
    p.state = 'rest'; p.f = null; p.ch = null; p.air = 0; p.hopY = 0; p.th = 0; p.vth = 0; p.pop = p.pop > 0 ? p.pop : 1; p.hay = 0;
    this._baseAt(p);
    p.vx = p.vy = 0; p.lift = 0; p.q = 0; p.qv = 0;
    this._hang(p, true); this._scale(p);
  };
  /** A piece in the chest / popping out (state 'drop'): waits inside (pop 0) → launched from the mouth on a gravity arc (popG),
   *  spinning popTurns whole turns at a constant rate, growing out of the mouth → touches down exactly upright on its spot
   *  (squash popSquash, θ kick by its vx, rug fuzz, `pieceLand`) → a 12 px ballistic bounce while it already wobbles → stands. */
  P._stepPop = function (p, h) {
    var c = this.cfg, ch = p.ch, ln = this.lines[p.line], tr = this._train;
    if (!ln) return;
    if (!ch || ch.ph === 'wait') {   // inside the chest
      p.pop = 0; p.air = 1; p.th = 0; p.vth = 0; p.rot = 0; p.x = ln.mouth.x; p.y = ln.mouth.y; p.hopY = 0;
      if (ch && tr && tr.mode !== 'wait' && tr.t - (tr.t0 || 0) >= ch.at) this._launch(p, ln);
      else return;
      ch = p.ch;
    }
    if (ch.ph === 'fly') {
      ch.t += h;
      var f = ch.f, t = Math.min(ch.t, f.T), a = arcAt(f, t), u = t / f.T;
      p.x = a.x + (p.homeX - f.x1) * smooth(u); p.y = a.y + (p.homeY - f.y1) * smooth(u);   // (the spot never moves; a relayout parks at once)
      p.rot = ch.dir * TAU * c.popTurns * clamp((u - ch.u0) / (1 - ch.u0), 0, 1);   // constant spin once clear of the screen edge
      var g = clamp(ch.t / c.popGrow, 0, 1);
      p.pop = g >= 1 ? 1 : c.popPop0 + (1 - c.popPop0) * easeOutBack(g);
      spring(p, 'q', 'qv', 0, c.squashOmega, c.squashZeta, h);
      if (ch.t >= f.T) this._touchDown(p, ln, ch);
      return;
    }
    if (ch.ph === 'bounce') {
      ch.vy -= c.popG * h; p.hopY = Math.max(0, p.hopY + ch.vy * h);
      this._stand(p, h);
      spring(p, 'q', 'qv', 0, c.squashOmega, c.squashZeta, h);
      if (p.hopY <= 0 && ch.vy < 0) {   // the bounce lands: a small squash, it stands
        p.hopY = 0; p.ch = null; p.air = 0; p.state = 'rest'; p.landed = true;
        p.qv += kickFor(c.popBounceSquash, c.squashOmega, c.squashZeta);
      }
      this._hang(p, false);
    }
  };
  P._launch = function (p, ln) {
    var c = this.cfg, L = this.layout, item = L.item, x0 = ln.mouth.x, y0 = ln.mouth.y, x1 = p.homeX, y1 = p.homeY;
    var kd = clamp(Math.abs(x1 - x0) / (5 * item), 0, 1), apex = lerp(c.popApexK[0], c.popApexK[1], kd) * item;
    var ya = Math.max(Math.min(y0, y1) - apex, L.ins.top + p.size / 2 + 4);   // never above the screen top
    ya = Math.min(ya, Math.min(y0, y1) - 10);
    var A0 = y0 - ya, A1 = y1 - ya, T = (Math.sqrt(2 * A0) + Math.sqrt(2 * A1)) / Math.sqrt(c.popG);
    // the piece never leaves the screen (playtest R1: the big size piece near the right edge): start the arc where the UPRIGHT
    // full-size box fits, and hold the spin until the piece is a half-diagonal clear of the screen edge
    var xr = L.W - L.ins.right - 2, xl = L.ins.left + 2, hw = (p.boxW || p.size) / 2, hd = Math.sqrt(Math.pow(p.boxW || p.size, 2) + Math.pow(p.boxH || p.size, 2)) / 2;
    x0 = clamp(x0, xl + hw, xr - hw);
    var dx = Math.abs(x1 - x0), need = x1 < x0 ? Math.max(0, x0 + hd - xr) : Math.max(0, xl - (x0 - hd));
    var f = arc(x0, y0, x1, y1, T, Math.min(y0, y1) - ya, (x1 - x0) / T, ya - 1);
    p.ch = { ph: 'fly', t: 0, f: f, dir: x1 < x0 ? -1 : 1, vx: (x1 - x0) / T, k: p.ch ? p.ch.k : 0, u0: dx > 1 ? clamp(need / dx, 0, 0.6) : 0 };
    p.x = p._px = x0; p.y = p._py = y0; p.rot = p._prot = 0; p.pop = p._ppop = c.popPop0; p.q = 0; p.qv = 0;
    this._jolt(ln, c.joltLaunch);
    this._emit({ type: 'piecePop', id: p.id, row: ln.row, x: x0, y: y0, toX: x1, toY: y1, T: T });
  };
  P._touchDown = function (p, ln, ch) {
    var c = this.cfg, k = this.pieces.indexOf(p);
    p._prot -= ch.dir * TAU * c.popTurns;   // the spin ended exactly upright: keep the render interpolation continuous
    p.rot = 0; p.th = 0; p.vth = 0; p.pop = 1;
    var peak = Math.max(c.popKickMin, c.popKick * Math.min(1, Math.abs(ch.vx) / c.popKickVx));
    this._kickStand(p, ch.dir * peak);
    p.q = c.popSquash; p.qv = 0; p.hay = 1;
    p.ch = { ph: 'bounce', vy: Math.sqrt(2 * c.popG * c.popBouncePx) };
    p.hopY = 0;
    this._baseAt(p); this._hang(p, false);
    this._emit({ type: 'pieceLand', id: p.id, i: k, row: ln.row, x: p.base.x, y: p.base.y });
  };
  /** The wobble's natural frequency (rad/s) and damping ratio. */
  P._standW = function () { var c = this.cfg, w0 = Math.sqrt(c.hayK); return { w: w0, z: clamp(c.hayDamp / (2 * w0), 0.02, 0.95) }; };
  /** A wobble kick whose first peak is `peak` rad (signed; > 0 = to the right). */
  P._kickStand = function (p, peak) { var s = this._standW(); p.vth += (peak < 0 ? -1 : 1) * kickFor(Math.abs(peak), s.w, s.z); };
  /** The piece's outer edge right (side +1) / left (−1) of its base when tipped by θ (box w × h, pivot sink above its bottom). */
  function standExt(p, t, side) {
    var hw = (p.boxW || p.size) / 2, hh = (p.boxH || p.size) / 2, s = Math.sin(t) * side;
    return hw * Math.cos(t) + Math.max((p.L + hh) * s, (p.L - hh) * s);
  }
  /** Inverted spring-pendulum step about the base: stiffness of the stand foot, damping, the breeze lean; |θ| ≤ hayMax;
   *  the outer pieces never tip off the screen. */
  P._stand = function (p, h) {
    var c = this.cfg;
    p.vth += (-c.hayK * p.th - c.hayDamp * p.vth + c.hayK * c.windLean * this.wind) * h;
    p.th += p.vth * h;
    if (Math.abs(p.th) > c.hayMax) { p.th = clamp(p.th, -c.hayMax, c.hayMax); p.vth *= -0.3; }
    var Lw = this.layout, b = p.base;
    if (b && Lw) {
      var xr = Lw.W - Lw.ins.right - 2, xl = Lw.ins.left + 2, t = p.th;
      if (t > 0 && b.x + standExt(p, t, 1) > xr) { while (t > 0 && b.x + standExt(p, t, 1) > xr) t = Math.max(0, t - 0.005); p.th = t; if (p.vth > 0) p.vth *= -0.3; }
      else if (t < 0 && b.x - standExt(p, t, -1) < xl) { while (t < 0 && b.x - standExt(p, t, -1) < xl) t = Math.min(0, t + 0.005); p.th = t; if (p.vth < 0) p.vth *= -0.3; }
    }
  };
  /** Wobble kick for the other standing pieces on the same rug row (a neighbour was lifted off / dropped back). */
  P._nudgeTrain = function (p, peak) {
    for (var k = 0; k < this.pieces.length; k++) { var q = this.pieces[k]; if (q !== p && q.line === p.line && q.state === 'rest') this._kickStand(q, peak * this._crng.float(-1, 1)); }
  };

  // ---------------------------------------------------------------- session flow
  P.newSession = function (opts) {
    this.age = this._pendingAge; this.lang = this._pendingLang;
    this._relayout(false);
    this.sessions++;
    this._clearRound(); this.cur = null; this.state = 'menu';
    var last = (opts && opts.lastTopics) || this.lastTopics || null;
    this.levels = TB.Content.topicsFor(this.age, this.rng, last);
    this._surpriseOff = this.rng.int(0, Math.max(0, this.cfg.surpriseTypes.length - 1));
    this.stars = 0; this.pictures = []; this._prevAns = null; this._prevAnsRun = 0; this.bloom = null; this.flowers = []; this.seed = null; this._finale = null;
    this.weather = 0;
    this._emit({ type: 'session', levels: this.levels.slice() });
    this.startLevel(0);
  };
  P._clearRound = function () {
    this.pieces = []; this.slots = []; this.step = -1; this._press = null; this.held = null; this.finger.down = false;
    this.chick = null; this.bubbles = []; this.hintHand = null; this._stepDone = false; this._waitAsk = -1; this.magnet = false; this._armed = false;
    this._chickNext = -1; this._chickTimes = 0; this._bubbleNext = -1; this._bubbleWaves = 0; this._bubblesLeft = 0; this._bubblePopped = 0;
    var B = this.board; B.ox = B._pox = 0; B.vox = 0; B.tilt = B._ptilt = 0; B.jig = B._pjig = 0; B.vjig = 0; B.shine = B._pshine = 0;
    B.alive = B._palive = 0; B.turn = B._pturn = 0; B.unroll = B._punroll = 0; B.show = false;
    this.fish = null; this.lines = []; this._seedF = null; this._planted = false;
  };
  P.startLevel = function (i) {
    if (!this.levels.length) this.levels = TB.Content.topicsFor(this.age);
    this.level = clamp(i | 0, 0, this.levels.length - 1);
    this.topic = this.levels[this.level];
    this.weather = this.level % 4;
    this.round = 0; this.levelStars = 0; this.levelStartTime = this.time;
    this.roundsPerLevel = this.cfg.roundsPerLevel;
    this.cur = null; this.talk = null; this.talkAnswered = null; this.surprise = null; this._usedKeys = [];
    var SR = this.cfg.surpriseRounds || [2];
    this._surpriseRound = SR[this.rng.int(0, SR.length - 1)];
    this._clearRound();
    this._setState('intro'); this.phase = null;
    this._mood('wave', 1.6);
    this._emit({ type: 'level', level: this.level, topic: this.topic, weather: this.weather });
  };

  P._beginRound = function () {
    var cfg = this.cfg, self = this, L = this.layout;
    this._rt0 = this.time;
    var rr = new TB.RNG((this.rng.next() * 4294967296) >>> 0);
    var ST = cfg.surpriseTypes, sp = ST && ST.length && this.round === this._surpriseRound && this.round > 0 ? ST[(this.level + this._surpriseOff) % ST.length] : null;
    var el = this.time - this.levelStartTime, sb = cfg.shortBudget, short = !!(sb && this.round > 0 && el > sb[Math.min(this.round, sb.length - 1)]);
    var cur = TB.Content.makeRound(this.topic, { age: this.age, lang: this.lang, rng: rr, roundIndex: this.round, surprise: sp, short: short, level: this.level,
      usedKeys: this._usedKeys, prevAns: this._prevAns, prevAnsRun: this._prevAnsRun });
    this._usedKeys.push(cur.key);
    this._clearRound();
    // portrait: a round with fewer pieces may need one train row less → a bigger board (same item size); slots are placed after
    this._needN = cur.pieces.length; this._relayout(false); L = this.layout;
    this.cur = cur; this.surprise = cur.surprise;
    this.misses = 0; this.stepMisses = 0; this.streak = 0; this._noProg = 0; this._missHint = 0;
    var B = this.board;
    B.scene = cur.scene; B.season = this.weather; B.show = true;
    B.flip = this.round % 2 === 1;   // every other round the picture is mirrored, so the 4 pictures of a chapter differ
    B.ox = B._pox = cfg.boardSlide; B.vox = 0; B.unroll = B._punroll = 0;   // a small slide while the paper wipes in
    // slots (board centre placement, stored as u, v) and pieces (tray order = content order)
    this.slots = cur.slots.map(function (s) {
      var pc = cur.pieces.filter(function (q) { return q.id === s.piece; })[0];
      return { id: s.id, piece: s.piece, thing: pc.thing, u: 0.5, v: 0.5, x: 0, y: 0, size: self._sizeOf(pc.thing), filled: false, glow: 0, _glowT: 0 };
    });
    var pl = placeSlots(L.board, this.slots.map(function (s) { return s.size; }), L.item, cfg, cur.seed, this._busy()).pts;
    this.slots.forEach(function (s, k) { s.x = pl[k].x; s.y = pl[k].y; s.u = (s.x - L.board.x) / L.board.w; s.v = (s.y - L.board.y) / L.board.h; });
    this.pieces = cur.pieces.map(function (q, i) {
      return { id: q.id, thing: q.thing, slot: q.slot, size: 0, state: 'drop', x: 0, y: 0, rot: 0, sx: 1, sy: 1, lift: 0, glow: 0, _glowT: 0, dim: 0,
        count: -1, ax: 0, ay: 0, arot: 0, alive: 0, pop: 0, air: 1, hopY: 0, ch: null, homeX: 0, homeY: 0, homeRot: 0,
        vx: 0, vy: 0, vr: 0, q: 0, qv: 0, t: 0, f: null, landed: false, offX: 0, offY: 0,
        th: 0, vth: 0, L: 40, sink: 0, spotX: 0, hay: 0, line: 0, row: 0, base: { x: 0, y: 0, _px: 0, _py: 0 },
        _px: 0, _py: 0, _prot: 0, _psx: 1, _psy: 1, _plift: 0, _pax: 0, _pay: 0, _parot: 0, _ppop: 0, _countT: 0, _popT: -1 };
    });
    this.lines = [];
    this._layoutPieces();
    // every piece waits inside its row's toy chest (lid shut, pop 0); _stepTrain opens the lids, _stepPop pops them out
    this._train = { mode: 'wait', t: 0 }; this._parked = false;
    this.lines.forEach(function (ln) {
      ln.mode = 'wait'; ln.lid = ln._plid = 0; ln.vlid = 0; ln.lidT = 0; ln.lidClose = -1; ln.onClose = null; ln.parked = false;
      ln.jolt = ln._pjolt = 0; ln.vjolt = 0; ln.hop = ln._phop = 0; ln.vhop = 0;
    });
    this.pieces.forEach(function (p) {
      self._baseAt(p); p.ch = { ph: 'wait', at: 1e9, k: 0, t: 0 }; p.air = 1; p.pop = p._ppop = 0;
      var ln = self.lines[p.line]; p.x = p._px = ln.mouth.x; p.y = p._py = ln.mouth.y; p.base._px = p.base.x; p.base._py = p.base.y;
    });
    this._enterTime = Math.max(cfg.enterMin, cfg.unrollTime + cfg.enterTail);   // + every piece has arrived (see _stepRound)
    this._idleT = 0; this._idleGap = cfg.idleTime; this._idleN = 0;
    this._setState('round'); this._setPhase('enter');
    this._mood('happy', 1.2);
    this._emit({ type: 'round', round: this.round, topic: this.topic, surprise: cur.surprise, scene: cur.scene, season: this.weather, slots: this.slots.length,
      pieces: this.pieces.length, steps: cur.steps.length, mode: cur.steps[0].mode, short: cur.short, key: cur.key });
    this._emit({ type: 'boardIn', x: L.board.x + L.board.w / 2, y: L.board.y + L.board.h / 2 });
  };

  /** Ask the current step. */
  P._ask = function (first) {
    var cfg = this.cfg, cur = this.cur, s = this.stepInfo;
    if (!s) { this._startAlive(); return; }
    this._stepDone = false; this._waitAsk = -1; this.stepMisses = 0; this.magnet = false; this._missHint = 0;
    this._idleT = 0; this._idleGap = cfg.idleTime; this._idleN = 0;
    if (this.hintHand) this.hintHand = null;
    this._mood('talk', 1.0);
    var M = this._luluMouth();
    this._emit({ type: 'ask', promptKey: s.promptKey, params: s.params, mode: s.mode, step: this.step, steps: cur.steps.length, first: !!first, round: this.round,
      nameKind: s.nameKind, nameValue: s.nameValue, need: s.need, x: M.x, y: M.y });
    if (first && this.surprise === 'chick') this._chickNext = this._crng.float(cfg.chickAt[0], cfg.chickAt[1]);
    if (first && this.surprise === 'bubbles') this._bubbleNext = this._crng.float(cfg.bubblesAt[0], cfg.bubblesAt[1]);
  };

  P._startTalk = function () {
    var rr = new TB.RNG((this.rng.next() * 4294967296) >>> 0);
    this.talk = TB.Content.makeTalk(this.topic, { age: this.age, lang: this.lang, rng: rr, level: this.level });
    this.talk.glowAnswer = false;
    this.talkAnswered = null; this._talkAskT = 0; this._talkAsks = 0;
    this.cur = null; this.phase = null;
    this._clearRound();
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
  /** → 'grab' | 'chick' | 'bubble' | 'lulu' | 'soft' | 'early' | null */
  P.pointerDown = function (x, y) {
    if (this.state !== 'round' || this.held || this._press) return null;
    this.finger.x = x; this.finger.y = y; this.finger.down = true;
    var cfg = this.cfg, L = this.layout;
    if (this.phase === 'play') {
      var p = this._pieceAt(x, y);
      if (p) return this._grab(p, x, y);
    }
    var gh = this.chickHit();
    if (gh && hyp(x - gh.x, y - gh.y) <= gh.r) { this._tapChick(); this.finger.down = false; return 'chick'; }
    var bh = this._bubbleUnder(x, y);
    if (bh) { this._popBubble(bh); this.finger.down = false; return 'bubble'; }
    if (inBox(this._luluBox(), x, y)) { this._press = { kind: 'lulu', x: x, y: y, t: this.time, maxD: 0 }; return 'lulu'; }
    this.finger.down = false;
    if (this.phase === 'enter') {   // a piece that already stands but cannot be grabbed until the ask: it wiggles "soon!" (playtest R3)
      var ep = null, ed = 1e9;
      for (var i = 0; i < this.pieces.length; i++) { var q = this.pieces[i], dq = hyp(x - q.x, y - q.y); if (q.state === 'rest' && dq <= this._hitR(q) && dq < ed) { ed = dq; ep = q; } }
      if (ep) this._kickStand(ep, cfg.wiggleKick * (x >= ep.x ? -1 : 1));
      this._emit({ type: 'soft', kind: 'early', id: ep ? ep.id : null, x: x, y: y });
      return 'early';
    }
    if (this.phase !== 'play') return null;
    var onBoard = inBox(this.boardZone(), x, y);
    this._touch();
    if (onBoard) { var B = this.board; B.vjig += kickFor(cfg.boardJig * 0.5, cfg.jigOmega, cfg.jigZeta); }
    this._emit({ type: 'soft', kind: onBoard ? 'board' : 'space', x: x, y: y });
    // a child who never gets a piece to its shadow: after `assistAfter` taps without progress a press on the board flies the
    // asked piece into its slot by itself (no fail state, the round always ends)
    if (onBoard && !this._stepDone && this._noProg >= this._assistAfter() && this._assistFly(x, y)) return 'soft';
    if (!this._stepDone) this._noProgress();
    void L;
    return 'soft';
  };
  P._grab = function (p, x, y) {
    var cfg = this.cfg, ev, swap = false;
    // assist: after many taps / drops without progress, the next grab of ANY piece gives the finger the asked one, and a
    // press on the asked piece itself arms it too — a quick tap then glides it in (a child who taps "this one!" but cannot drag
    // yet still finishes every round; a drag still works as usual)
    if (!this._stepDone && (this._noProg >= this._assistAfter() || this._armed)) {   // once armed it stays armed until the asked piece is placed
      if (!this._isAsked(p)) {
        var a = this._askedPiece();
        if (a && this._grabbable(a)) {
          p.qv += kickFor(0.08, cfg.squashOmega, cfg.squashZeta);
          this._noProg = 0; this._missHint = 0; this._armed = true;
          this._emit({ type: 'assist', id: a.id, from: p.id, x: x, y: y });
          p = a; p._assisted = true; swap = true;
        }
      } else {
        this._noProg = 0; this._missHint = 0; this._armed = true; p._assisted = true;
        this._emit({ type: 'assist', id: p.id, from: p.id, x: x, y: y });
      }
    }
    var wasStanding = p.state === 'rest';
    p.state = 'held'; p.f = null; p.t = 0; p.th = 0; p.vth = 0;
    if (wasStanding) {   // lifted off the rug: a fuzz puff, its row neighbours wobble
      p.hay = 1; this._nudgeTrain(p, cfg.nearKick);
      this._emit({ type: 'hayPuff', id: p.id, kind: 'pickup', x: p.base.x, y: p.base.y });
    }
    p.offX = swap ? 0 : p.x - x; p.offY = swap ? 0 : p.y - y;   // a swapped-in piece jumps to the finger; the asked piece keeps its grip
    p._tapDir = x >= p.x ? -1 : 1;   // a tap on the right half pushes its top left (θ < 0)
    this.held = p.id; this._touch();
    this._press = { kind: 'piece', id: p.id, x: x, y: y, t: this.time, maxD: 0 };
    if (this.hintHand && this.hintHand.id !== p.id) this.hintHand = null;
    ev = { type: 'pickup', id: p.id, thing: p.thing, asked: this._isAsked(p), x: p.x, y: p.y };
    this._emit(ev);
    return 'grab';
  };
  P.pointerMove = function (x, y) {
    if (!this.finger.down) return;
    this.finger.x = x; this.finger.y = y;
    var d = this._press;
    if (d) d.maxD = Math.max(d.maxD, hyp(x - d.x, y - d.y));
  };
  /** → 'snap' | 'nearMiss' | 'wrong' | 'home' | 'tap' | 'pokeLulu' | null */
  P.pointerUp = function (x, y) {
    var pr = this._press;
    this._press = null;
    if (x === undefined && pr) { x = this.finger.x; y = this.finger.y; }
    this.finger.down = false;
    if (!pr) return null;
    this.finger.x = x; this.finger.y = y;
    var mv = Math.max(pr.maxD, hyp(x - pr.x, y - pr.y)), tap = mv < this._tapMove() && this.time - pr.t < this.cfg.tapTime;
    if (pr.kind === 'lulu') return tap && this.state === 'round' ? this._pokeLulu() : null;
    var p = this.held && this.pieceById(this.held);
    this.held = null;
    if (!p || p.state !== 'held') return null;
    if (this.state !== 'round' || this.phase !== 'play') { this._goHome(p, 'home'); return 'home'; }
    // a release during the gap after a fit: the next step starts now (its ask is said), then the drop is judged
    if (this._stepDone && this.step < this.cur.steps.length - 1 && !this._snapping()) { this.step++; this._ask(false); }
    if (tap) {
      if (p._assisted) { p._assisted = false; return this._snap(p, 'fly'); }   // an assisted tap: the asked piece glides in
      this._tapBack(p);
      this._touch();
      this._emit({ type: 'tapPiece', id: p.id, thing: p.thing, x: p.homeX, y: p.homeY });
      if (!this._stepDone) this._noProg++;   // a curious tap counts towards the ASSIST only — never towards the 2-miss hint (_missHint; idle hints still come)
      return 'tap';
    }
    p._assisted = false;
    return this._drop(p, x, y);
  };
  /** The finger left (touchcancel / pause / rotation): a held piece glides home quietly. */
  P.cancelDrag = function () {
    this._press = null; this.finger.down = false;
    if (!this.held) return;
    var p = this.pieceById(this.held);
    this.held = null;
    if (p && p.state === 'held') { p._assisted = false; this._goHome(p, 'home'); }
  };
  /** Judge a drop at the RELEASE point: the piece centre or the finger point inside counts. */
  P._drop = function (p, fx, fy) {
    var cfg = this.cfg, s = this.stepInfo, asked = !this._stepDone && this._isAsked(p), Z = this.boardZone();
    var onBoard = inBox(Z, p.x, p.y) || inBox(Z, fx, fy);
    this._touch();
    if (asked) {
      var sz = this.slotZone(p.slot), inZone = inBox(sz, p.x, p.y) || inBox(sz, fx, fy);
      if (inZone || (this.magnet && onBoard)) return this._snap(p, 'magnet');
      if (onBoard) {
        var sl = this.slotById(p.slot);
        sl._glowT = cfg.nearGlow; this.magnet = true;
        this._goHome(p, 'near');
        this._mood('point', 1.2);
        this._emit({ type: 'nearMiss', id: p.id, slot: p.slot, thing: p.thing, x: sl.x, y: sl.y });
        return 'nearMiss';
      }
    } else if (onBoard && s && !this._stepDone) {
      var t = p.thing;
      this.misses++; this.stepMisses++; this.streak++;
      this._wrong(p);
      this._mood('oops');
      this._emit({ type: 'wrong', id: p.id, thing: t, got: { nameKind: t.nameKind, nameValue: t.nameValue, kind: t.kind, obj: t.obj, color: t.color, shape: t.shape, n: t.n,
        animal: t.animal, text: t.text, size: t.size }, want: { nameKind: s.nameKind, nameValue: s.nameValue, promptKey: s.promptKey, params: s.params },
        streak: this.streak, misses: this.misses, x: p.x, y: p.y });
      this._noProgress();
      return 'wrong';
    }
    this._goHome(p, 'home');
    this._emit({ type: 'home', id: p.id, x: p.x, y: p.y });
    if (s && !this._stepDone) this._noProgress();   // let go off the board: no miss, but it counts towards the hint / assist
    return 'home';
  };
  /** A drop / press without progress: counts towards the assist (_noProg) AND the 2-miss hint (_missHint: wrong drops, drops off the
   *  board, empty / board presses — taps never count here, playtest R4). */
  P._noProgress = function () { this._noProg++; this._missHint++; if (this._missHint >= this.cfg.hintAfterMisses) this._autoHint(false); };
  P._pokeLulu = function () {
    var a = this.prompt(), B = this.layout.lulu;
    if (!a) return null;
    this._touch();
    this._mood('talk', 1.0);
    this._emit({ type: 'pokeLulu', promptKey: a.promptKey, params: a.params, mode: a.mode, step: a.step, x: B.x, y: B.y - 0.7 * B.h });
    return 'pokeLulu';
  };
  /** Assist from a board press: the asked piece flies from the tray into its slot. */
  P._assistFly = function (x, y) {
    var a = this._askedPiece();
    if (!a || !this._grabbable(a)) return false;
    this._noProg = 0; this._missHint = 0;
    this._emit({ type: 'assist', id: a.id, from: null, x: x, y: y });
    this._snap(a, 'fly');
    return true;
  };

  // ---------------------------------------------------------------- piece motion plans
  /** Fly home on an arc to its spot on the rug (see _homeAt). */
  P._goHome = function (p, kind) {
    var cfg = this.cfg, r = this._restPos(p), d = hyp(r.x - p.x, r.y - p.y), T = clamp(cfg.homeTime + d * cfg.homePerPx, cfg.homeTime, cfg.homeTimeMax);
    p.f = arc(p.x, p.y, r.x, r.y, T, cfg.homeApex, clamp(p.vx * 0.15, -300, 300), this.layout.ins.top + 8);
    p.f.rot0 = p.rot; p.f.lift0 = p.lift; p.f.kind = kind; p.f.squash = cfg.homeSquash; p.f.t0 = 0;
    p.state = 'home'; p.t = 0;
  };
  /** A tap: the piece glides straight back to its spot (0.16 s, no hop) and gets a wobble kick there. */
  P._tapBack = function (p) {
    var cfg = this.cfg, r = this._restPos(p);
    p.f = arc(p.x, p.y, r.x, r.y, cfg.tapBackTime, 0, 0, this.layout.ins.top + 8);
    p.f.rot0 = p.rot; p.f.lift0 = p.lift; p.f.kind = 'tap'; p.f.squash = cfg.homeSquash; p.f.t0 = 0;
    p.state = 'home'; p.t = 0;
  };
  /** Position on a homing arc at time t: the arc, shifted smoothly onto the spot's LIVE rest position (the wagon bounces while
   *  the piece flies), so it always lands exactly at its base. */
  P._homeAt = function (p, f, t) {
    var a = arcAt(f, Math.min(t, f.T)), r = this._restPos(p), k = smooth(t / f.T);
    return { x: a.x + (r.x - f.x1) * k, y: a.y + (r.y - f.y1) * k };
  };
  P._wrong = function (p) {
    p.state = 'wrong'; p.t = 0; p.f = null; p.wx0 = p.x; p.wy0 = p.y; p.wrot0 = p.rot;
  };
  /** Snap into the slot: 'magnet' = a quick ease-out-back glide (0.16 s), 'fly' = an arc from the tray (assist). */
  P._snap = function (p, kind) {
    var cfg = this.cfg, s = this.slotById(p.slot);
    p.state = 'snap'; p.t = 0; p.held = false;
    p.sn = { kind: kind, x0: p.x, y0: p.y, rot0: p.rot, lift0: p.lift, T: kind === 'fly' ? cfg.assistFlyTime : cfg.snapTime };
    if (kind === 'fly') p.sn.f = arc(p.x, p.y, s.x, s.y, cfg.assistFlyTime, cfg.assistApex, 0, this.layout.ins.top + 8);
    this.hintHand = null;
    this._stepDone = true;   // no new judgement until the fit is done
    this._snapStep = true;
    return 'snap';
  };
  /** The piece clicks into its slot: squash, the board jiggles, `placed` (+ counting for count pieces), `stepDone`. */
  P._land = function (p) {
    var cfg = this.cfg, s = this.slotById(p.slot), st = this.stepInfo;
    p.state = 'placed'; p.t = 0; p.sn = null; p.f = null;
    p.x = s.x; p.y = s.y; p.rot = 0; p.vr = 0; p.vx = p.vy = 0; p.lift = 0;
    p.q = cfg.snapSquash; p.qv = 0; p.glow = 0; p._glowT = 0;
    s.filled = true; s._glowT = 0;
    var B = this.board; B.vjig += kickFor(cfg.boardJig, cfg.jigOmega, cfg.jigZeta);
    this.streak = 0; this._noProg = 0; this._missHint = 0; this._armed = false; this._touch(); this.magnet = false;
    var cnt = (p.thing.kind === 'eggs' || p.thing.kind === 'dots') ? p.thing.n : 0;
    if (cnt) { p.count = 0; p._countT = 0; }
    var claimed = st ? st.targets.filter(function (id) { var q = this.pieceById(id); return q && q.state === 'placed'; }, this).length : 0;
    var last = !st || claimed >= st.need;
    var ev = { type: 'placed', id: p.id, slot: p.slot, thing: p.thing, step: this.step, x: s.x, y: s.y };
    if (cnt) ev.count = { n: cnt };
    if (st && st.mode === 'findAll') ev.all = { i: claimed, n: st.need };
    this._mood('happy'); this._hop();
    this._emit(ev);
    this._snapStep = false;
    if (last) {
      var lastStep = !this.cur || this.step >= this.cur.steps.length - 1;
      this._stepDone = true;
      this._waitAsk = cfg.askGap + (cnt ? cnt * cfg.countStep + 0.3 : 0);
      this._emit({ type: 'stepDone', step: this.step, steps: this.cur ? this.cur.steps.length : 1, last: lastStep });
    } else {
      this._stepDone = false;   // findAll: more pieces of this step to put in
    }
  };

  // ---------------------------------------------------------------- help
  P.resetNudges = function () {
    this._idleT = 0; this._idleGap = this.cfg.idleTime; this._idleN = 0;
    this._talkAskT = 0; this._talkAsks = 0;
    if (this.talk) this.talk.glowAnswer = false;
  };
  P._glowing = function () { for (var i = 0; i < this.pieces.length; i++) if (this.pieces[i]._glowT > 0) return true; return false; };
  P._autoHint = function (fromIdle) {
    if (this._glowing() || this.hintHand || this.time - this._lastHintT < this.cfg.hintCooldown) return null;
    return this._doHint(fromIdle);
  };
  P._doHint = function (fromIdle) {
    var p = this._askedPiece(), cfg = this.cfg, s = this.stepInfo;
    if (!p || !this.interactive || p.state === 'held') return null;
    p._glowT = cfg.hintTime;
    var sl = this.slotById(p.slot); sl._glowT = Math.max(sl._glowT, cfg.hintTime);
    this.hintHand = { id: p.id, slot: p.slot, x: p.homeX, y: p.homeY, x0: p.homeX, y0: p.homeY, x1: sl.x, y1: sl.y, t: 0, press: 0, alpha: 0, time: 0, T: cfg.hintTime };
    this._hintGeo();
    this._lastHintT = this.time;
    this._mood('point', cfg.hintTime);
    var ev = { type: 'hint', id: p.id, slot: p.slot, x: this.hintHand.x0, y: this.hintHand.y0, toX: sl.x, toY: sl.y,
      want: { nameKind: s.nameKind, nameValue: s.nameValue, promptKey: s.promptKey, params: s.params } };
    if (fromIdle) ev.idle = true;
    this._emit(ev);
    return { piece: p.id, slot: p.slot };
  };
  /** Manual hint (e.g. a tap on the bubble): the asked piece glows + the ghost hand drags it. → {piece, slot} | null */
  P.hint = function () {
    if (!this.interactive) return null;
    if (this.hintHand) return { piece: this.hintHand.id, slot: this.hintHand.slot };
    return this._doHint(false);
  };
  P._hintGeo = function () {
    var H = this.hintHand;
    if (!H) return;
    var p = this.pieceById(H.id), s = p && this.slotById(p.slot);
    if (!p || !s || p.state === 'placed') { this.hintHand = null; return; }
    H.x0 = p.homeX; H.y0 = p.homeY; H.x1 = s.x; H.y1 = s.y;
  };
  /** Ghost hand cycle (1.6 s): press on the piece (0–0.15), carry it on a low arc to the slot (0.15–0.7), let go (0.7–0.82),
   *  float back (0.82–1, fading). Fingertip = (x, y). */
  P._stepHint = function (h) {
    var H = this.hintHand, cfg = this.cfg;
    if (!H) return;
    H.time += h;
    if (H.time >= H.T || !this.interactive || this.held === H.id) { this.hintHand = null; return; }
    this._hintGeo();
    if (!this.hintHand) return;
    var u = (H.time % cfg.hintCycle) / cfg.hintCycle, x, y, press, fade = 1;
    if (u < 0.15) { press = smooth(u / 0.15); x = H.x0; y = H.y0 + 14 * (1 - press); }
    else if (u < 0.7) { var v = smooth((u - 0.15) / 0.55); press = 1; x = lerp(H.x0, H.x1, v); y = lerp(H.y0, H.y1, v) - 50 * Math.sin(Math.PI * v); }
    else if (u < 0.82) { press = 1 - smooth((u - 0.7) / 0.12); x = H.x1; y = H.y1 + 10 * (1 - press); }
    else { var w2 = smooth((u - 0.82) / 0.18); press = 0; x = lerp(H.x1, H.x0, w2); y = lerp(H.y1, H.y0, w2) + 10; fade = 1 - 0.85 * Math.sin(Math.PI * w2); }
    H.x = x; H.y = y; H.t = u; H.press = press;
    H.alpha = clamp(H.time / 0.25, 0, 1) * clamp((H.T - H.time) / 0.35, 0, 1) * fade;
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
    var i, o, B = this.board;
    for (i = 0; i < this.pieces.length; i++) {
      o = this.pieces[i];
      o._px = o.x; o._py = o.y; o._prot = o.rot; o._psx = o.sx; o._psy = o.sy; o._plift = o.lift; o._pax = o.ax; o._pay = o.ay; o._parot = o.arot; o._ppop = o.pop;
      if (o.base) { o.base._px = o.base.x; o.base._py = o.base.y; }
    }
    B._pox = B.ox; B._ptilt = B.tilt; B._pjig = B.jig; B._pturn = B.turn; B._pshine = B.shine; B._palive = B.alive; B._punroll = B.unroll;
    if (this.seed) { this.seed._px = this.seed.x; this.seed._py = this.seed.y; }
    for (i = 0; i < this.lines.length; i++) { o = this.lines[i]; o._pox = o.ox; o._pbob = o.bob; o._pwheelA = o.wheelA; o._plid = o.lid; o._pjolt = o.jolt; o._phop = o.hop; }
    for (i = 0; i < this.flowers.length; i++) { o = this.flowers[i]; o._pgrow = o.grow; o._pspin = o.spin; o._psway = o.sway; o._ppulse = o.pulse; }
    if (this.chick) { var g = this.chick; g._px = g.x; g._py = g.y; g._pspin = g.spin; }
    if (this.bloom) { var c = this.bloom; c._py = c.y; c._popen = c.open; c._psx = c.sx; c._psy = c.sy; }
    if (this.fish) { this.fish._py = this.fish.y; this.fish._pa = this.fish.a; }
    for (i = 0; i < this.bubbles.length; i++) { o = this.bubbles[i]; o._px = o.x; o._py = o.y; }
    this.lulu._phop = this.lulu.hop;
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
        } else if (this._talkAsks >= cfg.talkMaxAsks && this._talkAskT >= cfg.talkGiveUp - 1e-9) this.talkAnswer(this.talk.answer, true);   // Lulu answers
        break;
      case 'levelDone':
        if (this.stateTime >= cfg.levelDoneTime) {
          if (this.level < this.levels.length - 1) this.startLevel(this.level + 1);
          else {
            this._setState('sessionDone'); this.phase = null;
            this.lastTopics = this.levels.slice();
            this._emit({ type: 'sessionDone', stars: this.stars, pictures: this.pictures.slice(), flowers: this.flowers.length });
            this._startFinale();
          }
        }
        break;
      case 'sessionDone': this._stepFinale(h); break;
    }
    this.wind = this._windNow();
    this._stepFlowers(h);
    if (this.state === 'round' || this.state === 'roundDone') {
      this._stepBoard(h); this._stepPieces(h); this._stepSlots(h); this._stepSurprises(h); this._stepHint(h);
      this._sortPieces();
    }
    this._stepLulu(h);
  };

  P._stepRound = function (h) {
    var cfg = this.cfg;
    switch (this.phase) {
      case 'enter':
        if (this.phaseTime >= this._enterTime && this._parked) { this._setPhase('play'); this.step = 0; this._ask(true); }
        break;
      case 'play': {
        if (this._stepDone && !this._snapStep) {
          if (this._waitAsk >= 0) {
            this._waitAsk -= h;
            if (this._waitAsk <= 0) {
              this._waitAsk = -1;
              if (this.step < this.cur.steps.length - 1) { this.step++; this._ask(false); }
              else this._startAlive();
            }
          }
          break;
        }
        if (this._stepDone) break;
        if (!this._press && !this.held) {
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
  P._starsFor = function (m) { return m <= 0 ? 3 : m === 1 ? 2 : 1; };
  /** The picture is complete: stars, shine sweep, every placed piece comes alive, leftover distractors poof, Lulu cheers + oohs. */
  P._startAlive = function () {
    var st = this._starsFor(this.misses), ls = this.cur && this.cur.steps[this.cur.steps.length - 1];
    if (ls) { this._prevAnsRun = String(ls.nameValue) === String(this._prevAns) ? (this._prevAnsRun || 1) + 1 : 1; this._prevAns = ls.nameValue; }
    this.roundStars = st; this.stars += st; this.levelStars += st;
    if (this.held) this.cancelDrag();
    this._press = null; this.hintHand = null;
    this._setState('roundDone'); this._setPhase('alive');
    this._oohed = false; this._aliveSaid = false;
    this._mood('cheer', 1.2); this._hop();
    var B = this.layout.board;
    this.chick = this.chick && this.chick.state !== 'fly' ? this._chickLeave() : this.chick;
    this._emit({ type: 'roundDone', round: this.round, stars: st, misses: this.misses, x: B.x + B.w / 2, y: B.y + B.h / 2 });
  };
  /** Will the chapter end after this round (Talk time next)? */
  P._chapterEnds = function () {
    var r = this.round + 1, el = this.time - this.levelStartTime;
    return r >= this.roundsPerLevel || (r >= this.cfg.chapterMinRounds && el > this.cfg.chapterTimeLimit);
  };
  P._stepRoundDone = function (h) {
    var cfg = this.cfg, B = this.layout.board, self = this;
    if (this.phase === 'alive') {
      var t = this.phaseTime;
      if (t >= cfg.shineTime && !this._aliveSaid) { this._aliveSaid = true; this._emit({ type: 'alive', x: B.x + B.w / 2, y: B.y + B.h / 2 }); }
      if (t >= cfg.oohAt && !this._oohed) { this._oohed = true; this._mood('ooh'); this._hop(); var M = this._luluMouth(); this._emit({ type: 'ooh', x: M.x, y: M.y }); }
      this.pieces.forEach(function (p) {
        if (p.state !== 'placed' && p.state !== 'gone' && p._popT < 0 && t >= cfg.poofAt && p.state !== 'held') {
          p._popT = 0; self._emit({ type: 'poof', id: p.id, x: p.x, y: p.y });
        }
      });
      if (t >= cfg.aliveTime) {
        this._setPhase('turn');
        this._seedF = null; this._planted = false; this.seed = null;
        this._emit({ type: 'boardOut', x: B.x + B.w / 2, y: B.y + B.h });
      }
    } else if (this.phase === 'turn') {
      if (this.phaseTime >= cfg.outOpenAt && this._train && this._train.mode !== 'out') this._trainOut();   // the chest lids open once more …
      if (this.phaseTime >= cfg.outAt) this._trainClose();                                                    // … and shut: thunk + a happy hop (trainOut)
      if (this.phaseTime >= cfg.turnTime && !this._seedF && !this._planted) this._throwSeed();
      if (this.seed) this._stepSeed();
      if (this._planted && this.phaseTime >= this._plantedAt + cfg.seedGap) {
        this.pictures.push({ scene: this.board.scene, season: this.board.season, level: this.level, round: this.round, topic: this.topic,
          flip: !!this.board.flip, pieces: this.slots.map(function (s) { return { thing: s.thing, u: s.u, v: s.v, rs: s.size / Math.min(B.w, B.h) }; }) });
        this._nextRound();
      }
    }
  };
  // ---------------------------------------------------------------- the gold star token flies into the toy parade
  /** The toy parade strip: x spread over flowerSlots slots between Lulu's right edge + 40 and the right edge − 40, just above groundY.
   *  Slot i is filled in a spread (bit-reversed) order so the bed fills evenly; fixed per session, recomputed on resize. */
  var BED_ORDER = [0, 8, 4, 12, 2, 10, 6, 14, 1, 9, 5, 13, 3, 11, 7, 15];
  P._bed = function () {
    var L = this.layout, M = L.lulu, c = this.cfg;
    var x0 = M.x + M.w / 2 + c.flowerPad, x1 = Math.max(x0 + 10, L.W - L.ins.right - c.flowerPad), rows = L.tray && L.tray.rows;
    // the parade stands on the floor strip just behind (above) the bottom rug row's pieces
    return { x0: x0, x1: x1, y: rows && rows.length ? rows[rows.length - 1].line - c.flowerAboveHay : L.groundY - 4 };
  };
  P._flowerSpot = function (i) {
    var bd = this._bed(), n = this.cfg.flowerSlots, k = BED_ORDER.length === n ? BED_ORDER[i % n] : i % n;
    return { x: lerp(bd.x0, bd.x1, (k + 0.5) / n), y: bd.y };
  };
  P._spreadFlowers = function () {
    for (var i = 0; i < this.flowers.length; i++) { var f = this.flowers[i], sp = this._flowerSpot(f.i); f.x = sp.x; f.y = sp.y; }
  };
  P._throwSeed = function () {
    var L = this.layout, B = L.board, cfg = this.cfg, i = this.flowers.length, sp = this._flowerSpot(i);
    var x0 = B.x + B.w / 2, y0 = B.y + B.h / 2;
    this._seedF = arc(x0, y0, sp.x, sp.y, cfg.seedTime, cfg.seedApex, 0, L.ins.top + 30);
    this._seedF.i = i; this._seedT = 0;
    this.seed = { x: x0, y: y0, _px: x0, _py: y0, t: 0, a: 1, i: i };
  };
  /** The seed's arc (0.6 s, apex 110 px; the target follows the flower spot), then `plant {i, x, y}` and a new flower. */
  P._stepSeed = function () {
    var f = this._seedF, S = this.seed, cfg = this.cfg;
    this._seedT = this.phaseTime - cfg.turnTime;
    var t = Math.min(this._seedT, f.T), a = arcAt(f, t), sp = this._flowerSpot(f.i), k = smooth(t / f.T);
    S.x = a.x + (sp.x - f.x1) * k; S.y = a.y + (sp.y - f.y1) * k; S.t = t / f.T; S.a = 1;
    if (this._seedT >= f.T) {
      this.seed = null; this._planted = true; this._plantedAt = this.phaseTime;
      var cols = cfg.flowerColors;
      this.flowers.push({ i: f.i, x: sp.x, y: sp.y, grow: 0, _pgrow: 0, vgrow: 0, color: cols[f.i % cols.length], kind: f.i % 3, sway: 0, _psway: 0,
        pulse: 0, _ppulse: 0, _pulseT: -1, spin: 0, _pspin: 0, ph: this._crng.float(0, TAU) });
      this._mood('happy', 0.9); this._hop();
      this._emit({ type: 'plant', i: f.i, x: sp.x, y: sp.y });
    }
  };
  /** Flowers grow (spring with overshoot, ≈ 1.2 s), sway in the wind, pulse in the finale wave. Every state. */
  P._stepFlowers = function (h) {
    var c = this.cfg;
    for (var i = 0; i < this.flowers.length; i++) {
      var f = this.flowers[i];
      spring(f, 'grow', 'vgrow', 1, c.flowerGrowOmega, c.flowerGrowZeta, h);
      if (f.grow < 0) { f.grow = 0; f.vgrow = 0; }
      f.sway = this.wind * c.flowerSway + 0.05 * Math.sin(1.4 * this.time + f.ph);   // a gentle toy wiggle (+ the window breeze)
      if (f.kind === 2) f.spin += c.flowerSpin * h * Math.min(1, Math.max(0, f.grow));   // the spinning top keeps turning slowly
      if (f._pulseT >= 0) { f._pulseT += h; var u = f._pulseT / c.flowerPulseTime; f.pulse = u < 1 ? Math.sin(Math.PI * u) : 0; if (u >= 1) f._pulseT = -1; }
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

  // ---------------------------------------------------------------- board
  P._stepBoard = function (h) {
    var B = this.board, cfg = this.cfg, L = this.layout;
    B.x = L.board.x; B.y = L.board.y; B.w = L.board.w; B.h = L.board.h;
    spring(B, 'ox', 'vox', 0, cfg.boardOmega, cfg.boardZeta, h);
    B.tilt = clamp(B.vox * cfg.boardTiltK, -cfg.boardTiltMax, cfg.boardTiltMax);
    spring(B, 'jig', 'vjig', 0, cfg.jigOmega, cfg.jigZeta, h);
    if (this.state === 'roundDone') {
      var t = this.phase === 'alive' ? this.phaseTime : 99;
      B.shine = clamp(t / cfg.shineTime, 0, 1);
      B.alive = smooth((t - cfg.shineTime) / cfg.aliveRamp);
      if (this.phase === 'turn') { B.turn = smooth(this.phaseTime / cfg.turnTime); B.shine = 1; B.alive = 1; }   // the page turns away
    } else if (this.state === 'round') {
      B.unroll = this.phase === 'enter' ? 1 - Math.pow(1 - clamp(this.phaseTime / cfg.unrollTime, 0, 1), 3) : 1;   // ease-out wipe
    }
  };
  // ---------------------------------------------------------------- session done: the parade wave, the giant music box
  /** sessionDone: every parade toy hops in a wave left → right (bloomWave {i, x, y}, 0.25 s apart), then the giant music box rises. */
  P._startFinale = function () {
    var fl = this.flowers.slice().sort(function (a, b) { return a.x - b.x; });
    this._finale = { order: fl.map(function (f) { return f.i; }), k: 0, t: 0, done: false };
    if (!fl.length) { this._finale.done = true; this._startBloom(); }
  };
  P._stepFinale = function (h) {
    var F = this._finale, cfg = this.cfg;
    if (F && !F.done) {
      F.t += h;
      while (F.k < F.order.length && F.t >= F.k * cfg.bloomWaveGap) {
        var fi = F.order[F.k], fl = null;
        for (var j = 0; j < this.flowers.length; j++) if (this.flowers[j].i === fi) fl = this.flowers[j];
        if (fl) { fl._pulseT = 0; this._emit({ type: 'bloomWave', i: fi, k: F.k, n: F.order.length, x: fl.x, y: fl.y }); }
        F.k++;
      }
      if (F.t >= (F.order.length - 1) * cfg.bloomWaveGap + cfg.bloomAfterWave) { F.done = true; this._startBloom(); }
    }
    this._stepBloom(h);
  };
  /** The giant music box's spot: the middle of the free space (above the parade), rising from behind the shelf. */
  P._bloomGeo = function () {
    var c = this.bloom, L = this.layout, bd = this._bed();
    if (!c) return;
    c.x = (bd.x0 + bd.x1) / 2; c.gy = L.groundY - 30; c.size = Math.min(this.cfg.bloomSize, 0.45 * L.H, 0.8 * (bd.x1 - bd.x0));
  };
  P._startBloom = function () {
    this.bloom = { x: 0, gy: 0, size: 0, y: 0, _py: 0, open: 0, _popen: 0, vopen: 0, t: 0, sx: 1, sy: 1, _psx: 1, _psy: 1, q: 0, qv: 0, glow: 0,
      sway: 0, opened: false, landed: false };
    this._bloomGeo();
    this._mood('wave', 1.2);
    this._emit({ type: 'bloom', x: this.bloom.x, y: this.bloom.gy });
  };
  /** rise 0 → 1 (ease-out over 0.8 s, a landing squash when it is up); at 1.6 s the lid opens and the gold star rosette pops up (spring ω 4, ζ 0.8, ≤ 1) +
   *  `bloomOpen {x, y (the flower head)}`; it sways in the wind. */
  P._stepBloom = function (h) {
    var c = this.bloom, cfg = this.cfg;
    if (!c) return;
    c.t += h;
    var u = clamp(c.t / cfg.bloomRise, 0, 1);
    c.y = 1 - Math.pow(1 - u, 3);
    if (u >= 1 && !c.landed) { c.landed = true; c.qv += kickFor(0.12, cfg.squashOmega, cfg.squashZeta); }
    spring(c, 'q', 'qv', 0, cfg.squashOmega, cfg.squashZeta, h);
    c.sy = 1 - c.q; c.sx = 1 + 0.8 * c.q;
    c.sway = 0.6 * this.wind * cfg.flowerSway + 0.03 * Math.sin(0.9 * this.time);
    if (c.t >= cfg.bloomOpenAt) {
      if (!c.opened) { c.opened = true; this._mood('cheer', 1.6); this._hop(); this._emit({ type: 'bloomOpen', x: c.x, y: c.gy - 0.78 * c.size }); }
      spring(c, 'open', 'vopen', 1, cfg.bloomOmega, cfg.bloomZeta, h);
      if (c.open > 1) { c.open = 1; c.vopen = 0; }
      c.glow = smooth((c.t - cfg.bloomOpenAt) / 0.6);
    }
  };

  // ---------------------------------------------------------------- pieces
  P._scale = function (p) {
    var k = 1 + this.cfg.liftScale * p.lift;
    p.sy = (1 - p.q) * k; p.sx = (1 + 0.8 * p.q) * k;
  };
  P._stepPieces = function (h) {
    var cfg = this.cfg, i, p;
    // idle wiggle: now and then one standing piece gets a little "pick me!" wobble
    this._wiggleT -= h;
    if (this._wiggleT <= 0) {
      this._wiggleT = this._crng.float(cfg.wiggleEvery[0], cfg.wiggleEvery[1]);
      var rest = this.pieces.filter(function (q) { return q.state === 'rest'; });
      if (rest.length && this.phase === 'play') this._kickStand(this._crng.pick(rest), cfg.wiggleKick * (this._crng.chance(0.5) ? 1 : -1));
    }
    this._stepTrain(h);   // the chests: lids, squash, hop; rows park when their pieces stand
    for (i = 0; i < this.pieces.length; i++) {
      p = this.pieces[i];
      p.t += h;
      if (p._glowT > 0) p._glowT = Math.max(0, p._glowT - h);
      var gT = p._glowT > 0 ? 1 : 0;
      p.glow += (gT - p.glow) * Math.min(1, h * (gT ? 6 : 3));
      if (p.hay > 0) p.hay = Math.max(0, p.hay - h / cfg.hayPuffTime);
      this._baseAt(p);
      switch (p.state) {
        case 'drop': this._stepPop(p, h); break;   // in the chest / popping out / bouncing
        case 'rest': {   // STANDING on the rug: the inverted spring-pendulum about its base (the breeze, kicks)
          this._stand(p, h);
          p.lift = Math.max(0, p.lift - h * cfg.liftRate * Math.max(0.2, p.lift));
          spring(p, 'q', 'qv', 0, cfg.squashOmega, cfg.squashZeta, h);
          this._hang(p, false);
          break;
        }
        case 'held': {
          var tx = clamp(this.finger.x + p.offX, 0, this.layout.W), ty = clamp(this.finger.y + p.offY - cfg.liftPx * p.lift, 0, this.layout.H);
          var w = cfg.dragOmega, z = cfg.dragZeta;
          p.vx += (w * w * (tx - p.x) - 2 * z * w * p.vx) * h;
          p.vy += (w * w * (ty - p.y) - 2 * z * w * p.vy) * h;
          p.x += p.vx * h; p.y += p.vy * h;
          var tg = clamp(-p.vx * cfg.tiltK, -cfg.tiltMax, cfg.tiltMax);
          spring(p, 'rot', 'vr', tg, cfg.tiltOmega, cfg.tiltZeta, h);
          if (Math.abs(p.rot) > cfg.tiltMax) { p.rot = clamp(p.rot, -cfg.tiltMax, cfg.tiltMax); p.vr *= -0.3; }   // the swing never passes ±0.35
          p.lift += (1 - p.lift) * Math.min(1, h * cfg.liftRate);
          spring(p, 'q', 'qv', 0, cfg.squashOmega, cfg.squashZeta, h);
          break;
        }
        case 'snap': {
          var S = p.sn, sl = this.slotById(p.slot), u = clamp(p.t / S.T, 0, 1);
          if (S.kind === 'fly') { S.f.x1 = sl.x; S.f.y1 = sl.y; var a = arcAt(S.f, Math.min(p.t, S.T)); p.x = a.x; p.y = a.y; }
          else { var e = easeOutBack(u); p.x = lerp(S.x0, sl.x, e); p.y = lerp(S.y0, sl.y, e); }
          p.rot = S.rot0 * (1 - smooth(u)); p.lift = S.lift0 * (1 - u) + (S.kind === 'fly' ? 0.6 * Math.sin(Math.PI * u) : 0);
          spring(p, 'q', 'qv', 0, cfg.squashOmega, cfg.squashZeta, h);
          if (u >= 1) this._land(p);
          break;
        }
        case 'placed': this._stepPlaced(p, h); break;
        case 'home': {   // flying / gliding back to its spot on the rug (near miss / off the board / cancel / tap)
          var f = p.f, tt = Math.min(f.T, p.t), pt = this._homeAt(p, f, tt), v2 = tt / f.T;
          p.x = pt.x; p.y = pt.y;
          p.rot = lerp(f.rot0, 0, smooth(v2));
          p.lift = f.lift0 * (1 - v2);
          spring(p, 'q', 'qv', 0, cfg.squashOmega, cfg.squashZeta, h);
          if (p.t >= f.T) this._arrive(p, f.squash, f.kind, f);
          break;
        }
        case 'wrong': {
          if (p.t < cfg.wrongShakeTime) {   // a damped "no-no" shake where it was let go
            var k = Math.exp(-p.t / (cfg.wrongShakeTime * 0.4));
            p.x = p.wx0 + cfg.wrongShake * k * Math.sin(TAU * cfg.wrongShakeHz * p.t); p.y = p.wy0;
            p.rot = p.wrot0 * (1 - p.t / cfg.wrongShakeTime) + 0.08 * k * Math.sin(TAU * cfg.wrongShakeHz * p.t + 1);
            p.lift = Math.max(0.3, p.lift - h * 2);
          } else {
            if (!p.f) {
              var r0 = this._restPos(p), d = hyp(r0.x - p.x, r0.y - p.y), T = clamp(cfg.wrongTime + d * cfg.homePerPx, cfg.wrongTime, cfg.wrongTimeMax);
              p.f = arc(p.x, p.y, r0.x, r0.y, T, cfg.wrongApex, 0, this.layout.ins.top + p.size / 2 + 4);
              p.f.rot0 = p.rot; p.f.lift0 = p.lift; p.f.t0 = p.t; p.f.dir = r0.x >= p.x ? 1 : -1;
            }
            var F = p.f, ft = Math.min(F.T, p.t - F.t0), q2 = this._homeAt(p, F, ft), uu = ft / F.T;
            p.x = q2.x; p.y = q2.y; p.lift = F.lift0 * (1 - uu);
            p.rot = lerp(F.rot0, 0, smooth(uu)) + 0.35 * F.dir * Math.sin(Math.PI * uu);   // a little tumble on the way home
            if (ft >= F.T) this._arrive(p, cfg.wrongSquash, 'wrong', F);
          }
          spring(p, 'q', 'qv', 0, cfg.squashOmega, cfg.squashZeta, h);
          break;
        }
        case 'gone': p.pop = 0; break;
      }
      if (p._popT >= 0 && p.state !== 'gone') {   // a leftover distractor pops away (a small swell, then shrinks to nothing)
        p._popT += h;
        var pu = clamp(p._popT / cfg.poofTime, 0, 1);
        p.pop = pu < 0.3 ? 1 + 0.15 * Math.sin(Math.PI * pu / 0.3 * 0.5) : 1.15 * (1 - smooth((pu - 0.3) / 0.7));
        if (pu >= 1) { p.state = 'gone'; p.pop = 0; }
      }
      this._scale(p);
    }
  };
  /** Back on the rug (standing up): the piece wobbles (first peak landKick 0.22 in the
   *  direction it was moving; a tap: tapKick 0.25 away from the finger), its neighbours wobble a little, a rug fuzz puff →
   *  `peg {id, kind, x, y (its base)}` (EVERY time) + `hayPuff {id, kind: 'land', x, y}`. */
  P._arrive = function (p, squash, kind, f) {
    var cfg = this.cfg, vx = f ? f.vx0 + f.ax * f.T : 0;
    p.state = 'rest'; p.f = null; p.vx = p.vy = 0; p.lift = 0; p.hay = 1;
    this._baseAt(p);
    var dir = kind === 'tap' ? (p._tapDir || 1) : (vx > 20 ? 1 : vx < -20 ? -1 : (this._crng.chance(0.5) ? 1 : -1));
    p.th = 0; p.vth = 0; this._kickStand(p, dir * (kind === 'tap' ? cfg.tapKick : cfg.landKick));
    p.q = 0; p.qv = kickFor(squash * 0.6, cfg.squashOmega, cfg.squashZeta);
    this._hang(p, false);
    this._nudgeTrain(p, cfg.nearKick);
    this._emit({ type: 'peg', id: p.id, kind: kind || 'home', x: p.base.x, y: p.base.y });
    this._emit({ type: 'hayPuff', id: p.id, kind: 'land', x: p.base.x, y: p.base.y });
  };
  /** A placed piece: follows its slot; squash settles; counting lights; in the alive phase its own little motion. */
  P._stepPlaced = function (p, h) {
    var cfg = this.cfg, s = this.slotById(p.slot);
    p.x = s.x; p.y = s.y; p.rot = 0;
    spring(p, 'q', 'qv', 0, cfg.squashOmega, cfg.squashZeta, h);
    if (p.count >= 0) {
      p._countT += h;
      var n = p.thing.n, i = Math.min(n, Math.floor(p._countT / cfg.countStep) + 1);
      if (i > p.count && p._countT < n * cfg.countStep + 1e-9) { p.count = i; this._emit({ type: 'count', id: p.id, i: i, n: n, x: p.x, y: p.y }); }
      if (p._countT >= n * cfg.countStep + cfg.countHold) p.count = -1;
    }
    if (this.state === 'roundDone') this._alivePose(p);
    else { p.ax = p.ay = p.arot = 0; p.alive = 0; }
  };
  /** DESIGN §5.2 alive motions (relative offsets; × the envelope `alive`). */
  P._alivePose = function (p) {
    var cfg = this.cfg, t = this.phase === 'alive' ? this.phaseTime - cfg.shineTime : cfg.aliveTime - cfg.shineTime + this.phaseTime;
    var env = smooth(t / 0.25) * (this.phase === 'turn' ? 1 - smooth(this.phaseTime / 0.3) : 1);
    if (t <= 0) { p.alive = 0; p.ax = p.ay = p.arot = 0; return; }
    p.alive = env;
    var th = p.thing, k = th.kind, o = th.obj, ax = 0, ay = 0, ar = 0, idx = this.slots.indexOf(this.slotById(p.slot));
    if (k === 'obj' && o === 'umbrella') { ar = 0.14 * Math.sin(TAU * 0.9 * t); ay = -6 * smooth(t / 0.5) - 2 * Math.sin(TAU * 1.8 * t); }   // twirls side to side, lifted by the breeze
    else if (k === 'obj' && o === 'kite') { ay = -10 * smooth(t / 0.6) - 2 * Math.sin(TAU * 0.9 * t); ax = 4 * Math.sin(TAU * 0.6 * t); ar = 0.12 * Math.sin(TAU * 0.9 * t); }   // floats up, sways
    else if (k === 'obj' && o === 'can') { ar = -0.22 * smooth(t / 0.5) * (0.6 + 0.4 * Math.sin(TAU * 0.8 * t)); ay = -3 * Math.sin(TAU * 0.8 * t); }   // tips forward and pours
    else if (k === 'obj' && o === 'pinwheel') { ar = 0.06 * Math.sin(TAU * 1.0 * t); ax = 3 * Math.sin(TAU * 0.5 * t); ay = -2 * Math.abs(Math.sin(TAU * 1.0 * t)); }   // sways on its stick (render may spin the vanes with alive)
    else if (k === 'obj' && o === 'lantern') { ar = 0.2 * Math.sin(TAU * 0.8 * t); ax = 5 * Math.sin(TAU * 0.8 * t); ay = 1.5 * (1 - Math.cos(TAU * 1.6 * t)); }   // swings on its handle
    else if (k === 'obj' && o === 'bucket') { ar = 0.1 * Math.sin(TAU * 1.5 * t); ay = -3 * Math.abs(Math.sin(TAU * 1.5 * t)); }   // wobbles on its rim (slosh!)
    else if (k === 'obj' && o === 'birdhouse') { ar = 0.1 * Math.sin(TAU * 0.7 * t); ax = 3 * Math.sin(TAU * 0.7 * t); }   // sways on its post
    else if (k === 'obj' && o === 'boot') { ay = -8 * Math.abs(Math.sin(TAU * 1.2 * t)); ar = 0.05 * Math.sin(TAU * 1.2 * t); }   // hops (splish!)
    else if (k === 'animal' && (th.animal === 'owl' || th.animal === 'turtle')) {   // a slow head bob (the owl nods, the turtle peeks)
      ar = 0.08 * Math.sin(TAU * 1.1 * t); ay = 5 * Math.max(0, Math.sin(TAU * 1.1 * t));
    } else if (k === 'animal' && th.animal === 'bird') {   // pecks: quick forward tips
      var pk = Math.pow(Math.max(0, Math.sin(TAU * 1.4 * t)), 3); ar = 0.22 * pk; ay = 6 * pk; ax = 3 * pk;
    } else if (k === 'animal' && th.animal === 'cat') {   // a happy wiggle
      ar = 0.09 * Math.sin(TAU * 3 * t); ax = 3 * Math.sin(TAU * 3 * t + 0.8);
    } else if (k === 'animal' && (th.animal === 'butterfly' || th.animal === 'bee')) {   // flutters up and hovers in a little figure-8
      ay = -12 * smooth(t / 0.5) + 4 * Math.sin(TAU * 2 * t); ax = 6 * Math.sin(TAU * 1 * t); ar = 0.1 * Math.sin(TAU * 2 * t);
    } else if (k === 'animal') {   // duck, rabbit: two hops (0.38 s each) with a squash on every landing
      var hp = t % 1.0, ht = hp / 0.38;
      if (t < 2 && ht < 1) ay = -22 * 4 * ht * (1 - ht);
      if (t < 2 && ht >= 1 && ht < 1.15 && p.q < 0.02) p.qv += kickFor(0.12, cfg.squashOmega, cfg.squashZeta);
    } else {   // shape tiles, eggs, dots, glyphs: a pulse-bounce wave across the board
      var wt = t - idx * cfg.waveStagger, wp = wt % 0.9, wu = wp / 0.35;
      if (wt > 0 && wu < 1) ay = -14 * 4 * wu * (1 - wu);
      if (wt > 0 && wu >= 1 && wu < 1.1 && p.q < 0.02) p.qv += kickFor(0.1, cfg.squashOmega, cfg.squashZeta);
    }
    p.ax = ax * env; p.ay = ay * env; p.arot = ar * env;
  };
  P._stepSlots = function (h) {
    for (var i = 0; i < this.slots.length; i++) {
      var s = this.slots[i];
      if (s._glowT > 0) s._glowT = Math.max(0, s._glowT - h);
      var target = s._glowT > 0 && !s.filled ? 0.55 + 0.45 * Math.sin(TAU * 1.6 * this.time) : 0;   // a pulsing rim
      s.glow += (target - s.glow) * Math.min(1, h * 10);
    }
  };
  /** Draw order: tray pieces (rest / drop) → placed → moving (home / wrong / snap) → the held piece last. */
  P._sortPieces = function () {
    var held = this.held, rank = function (p) { return p.id === held ? 4 : p.state === 'placed' ? 1 : p.state === 'rest' || p.state === 'drop' || p.state === 'gone' ? 0 : 3; };
    var a = this.pieces, sorted = true;
    for (var i = 1; i < a.length; i++) if (rank(a[i - 1]) > rank(a[i])) { sorted = false; break; }
    if (sorted) return;
    this.pieces = a.map(function (p, i) { return { p: p, i: i, k: rank(p) }; }).sort(function (x, y) { return x.k - y.k || x.i - y.i; }).map(function (o) { return o.p; });
  };
  /** Pieces in draw order (w.pieces is kept sorted already). */
  P.drawOrder = function () { return this.pieces; };

  // ---------------------------------------------------------------- surprises
  /** The wind-up mouse's floor strip {y (feet), lo … hi (walkable x)} (QA P2-4: DESIGN §D.1 "the floor in front of the shelf"):
   *  behind the easel legs, below the board's bottom frame (preferred feet y = board bottom + frame + chickFloorGap 30; heights
   *  from + chickFloorMin 8 down to the top rug row are tried, nearest the preferred first) and above the rug rows, between Lulu's
   *  box + 20 and the top chest − 20. A walk position x is free when the mouse box (x ± 48, feet − 84 … feet) clears Lulu, the
   *  speech bubble, the HUD / measured HUD boxes and every OPEN slot's drop zone (pass 2, only if pass 1 finds nothing: the visible
   *  hole + 12 px — it still never covers a hole), and its tap circle clears every tray piece's hit circle (a tray piece always
   *  wins the tap). The longest free run ≥ chickMinRun (120 px) wins; null when there is none (the mouse skips this visit). */
  P._perch = function () {
    if (this.chick && this.chick.pr) return this.chick.pr;   // one strip per visit (re-chosen on a relayout), so it never jumps
    var L = this.layout, B = L.board, cfg = this.cfg, R = cfg.chickW * 0.5, H = 0.88 * cfg.chickW, self = this, rows = L.tray.rows || [];
    var keep = (L.keep || []).slice(), zones = [], holes = [];
    if (L.luluBox) keep.push(L.luluBox);
    this.slots.forEach(function (s) {
      if (s.filled) return;
      var z = self.slotZone(s.id), bx = self._box(s.thing, s.size);
      if (z) zones.push(z);
      holes.push({ x: s.x - bx.w / 2 - cfg.chickHolePad, y: s.y - bx.h / 2 - cfg.chickHolePad, w: bx.w + 2 * cfg.chickHolePad, h: bx.h + 2 * cfg.chickHolePad });
    });
    var circ = (this.pieces || []).filter(function (p) { return p.state !== 'placed' && p.state !== 'gone'; }).map(function (p) {
      return { x: p.homeX === undefined ? p.x : p.homeX, y: p.homeY === undefined ? p.y : p.homeY, r: self._hitR(p) + cfg.chickR + 4 };
    });
    var chestX = rows.length ? rows[0].x1 + L.train.couple : L.W - L.ins.right - 6 - L.train.tractorW;
    var lo0 = Math.max(L.ins.left + 30 + R, (L.luluBox ? L.luluBox.x + L.luluBox.w : 0) + 20 + R), hi0 = Math.min(L.W - L.ins.right - 30 - R, chestX - 20 - R);
    var yPref = B.y + B.h + L.frame + cfg.chickFloorGap, yMin = B.y + B.h + L.frame + cfg.chickFloorMin, yMax = rows.length ? rows[0].y - 4 : L.groundY - 4;
    var ys = [];
    for (var y = yMin; y <= yMax + 1e-9; y += 4) if (y - H >= L.ins.top + 2) ys.push(y);
    ys.sort(function (a, b) { return Math.abs(a - yPref) - Math.abs(b - yPref); });
    function run(y, boxes) {   // the longest free run of walk positions at feet height y
      var best = null, start = null, cy = y - 0.4 * cfg.chickW * 0.875;
      for (var x = lo0; x <= hi0 + 4; x += 4) {
        var free = x <= hi0;
        for (var i = 0; free && i < boxes.length; i++) { var k = boxes[i]; if (k.x < x + R && k.x + k.w > x - R && k.y < y && k.y + k.h > y - H) free = false; }
        for (var j = 0; free && j < circ.length; j++) if (hyp(x - circ[j].x, cy - circ[j].y) < circ[j].r) free = false;
        if (free) { if (start === null) start = x; }
        else if (start !== null) { var hiX = x - 4; if (!best || hiX - start > best.hi - best.lo) best = { y: y, lo: start, hi: hiX }; start = null; }
      }
      return best;
    }
    for (var pass = 0; pass < 2; pass++) {
      var ks = keep.concat(pass ? holes : zones);
      for (var i = 0; i < ys.length; i++) { var r = run(ys[i], ks); if (r && r.hi - r.lo >= cfg.chickMinRun) return r; }
    }
    return null;
  };
  /** Where the chick pauses: on its strip within chickWalkMax s of creeping from the right end, away from the open shadows. */
  P._chickPlan = function () {
    var g = this.chick, cfg = this.cfg;
    if (!g) return;
    g.pr = null;
    var pr0 = this._perch();
    if (!pr0) return;
    var v = this._chickAvg(), pr = pr0, lo = pr.lo, hi = pr.hi, best = Math.max(lo, hi - v * cfg.chickWalkMin), bd = -1e9, from = Math.max(lo, hi - v * cfg.chickWalkMax);
    g.lo = lo; g.hi = hi; g.pr = pr;
    var near = hi - Math.min(hi - lo, v * cfg.chickWalkMin);   // it zooms ≥ 1.5 s in before pausing (a ≈ 7 s visit on any ledge)
    for (var x = from; x <= near + 1e-9; x += 6) {
      var dmin = 1e9;
      for (var i = 0; i < this.slots.length; i++) { var s = this.slots[i]; if (s.filled) continue; dmin = Math.min(dmin, hyp(x - s.x, pr.y - s.y)); }
      var sc = Math.min(dmin, 260) + this._crng.float(0, 10) + 0.08 * (hi - x);   // a little way in is nicer than staying at the end
      if (sc > bd) { bd = sc; best = x; }
    }
    g.stopX = best;
  };
  /** The mouse's mean speed over its go / stop bursts (px/s). */
  P._chickAvg = function () { var c = this.cfg; return c.chickSpeed * (c.chickGo - c.chickRamp) / (c.chickGo + c.chickStop); };
  /** Burst speed factor 0..1 at burst time τ: go chickGo s (ramping up / down over chickRamp), stop chickStop s ("tick"). */
  P._chickBurst = function (tau) {
    var c = this.cfg, T = c.chickGo + c.chickStop, e = tau % T;
    if (e >= c.chickGo) return 0;
    return smooth(Math.min(e, c.chickGo - e) / c.chickRamp);
  };
  /** The mouse leaves: it zooms off in its direction and fades away (state 'fly'). */
  P._chickLeave = function () {
    var g = this.chick;
    if (g && g.state !== 'fly') { g.state = 'fly'; g.ft = 0; g.creep = 1; g.spin = 0; }
    return g;
  };
  P._tapChick = function () {
    var g = this.chick, c = this._chickC();
    this._touch();
    g.state = 'flap'; g.ft = 0; g.tapped = true; g.creep = 0;
    this._emit({ type: 'chickTap', x: c.x, y: c.y });
  };
  P._bubbleUnder = function (x, y) {
    for (var i = 0; i < this.bubbles.length; i++) { var b = this.bubbles[i]; if (b.state === 'rise' && hyp(x - b.x, y - b.y) <= b.r + this.cfg.bubblePad) return b; }
    return null;
  };
  P._popBubble = function (b) {
    this._touch();
    b.state = 'pop'; b.pt = 0; this._bubblePopped++;
    this._emit({ type: 'bubblePop', x: b.x, y: b.y });
  };
  /** The band the bubbles rise in: right of the board when there is room, else over the board (never over the tray). */
  P._bubbleBand = function () {
    var L = this.layout, B = L.board, cfg = this.cfg, r = cfg.bubbleR[1];
    var bx0 = B.x + B.w + cfg.frame + 8, bx1 = L.W - L.ins.right - 10;
    if (bx1 - bx0 >= 2 * r + 2 * cfg.bubbleWob + 20) return { x0: bx0 + r + cfg.bubbleWob, x1: bx1 - r - cfg.bubbleWob, y: L.tray.y - r - 8, side: true };
    // no room beside the board (portrait): the bubbles rise over the board's right part, blown by the toy hippo bubble machine
    // puddle under the board's bottom-right corner (above the top train's highest piece corner: clear of every standing piece)
    var x1 = B.x + B.w - r - 20, x0 = Math.min(x1, Math.max(B.x + r + 20, B.x + B.w * 0.5));
    var top = L.tray.rows && L.tray.rows.length ? L.tray.rows[0].top : L.tray.y + cfg.zoneGap;
    var fy = Math.min(B.y + B.h + cfg.frame + 90, top - 26);
    return { x0: x0, x1: x1, y: B.y + B.h - r, frog: { x: B.x + B.w - 44, y: fy } };
  };
  P._stepSurprises = function (h) {
    var cfg = this.cfg, L = this.layout, play = this.state === 'round' && this.phase === 'play', g = this.chick, r = this._crng, i;
    // ---- the WIND-UP MOUSE (internal chick; DESIGN §D.1 / §D.3): appears at the right end of its floor strip (fades in, wheels
    //      whirring), ZOOMS left in bursts (110 px/s for 0.6 s, a 0.25 s "tick" stop), pauses to wind down, zooms back, then
    //      zooms off fading (≈ 7 s); tap → it spins round twice in place (1.2 s)
    if (this._chickNext >= 0 && play && !g) {
      this._chickNext -= h;
      if (this._chickNext < 0) {
        this._chickTimes++;
        var pr = this._perch();
        if (!pr) { g = null; this._chickNext = -1; if (this._chickTimes === 1) { this.surprise = 'bubbles'; this._bubbleNext = 0.5; } }   // no free floor strip (ages 6–7 on iPad: pieces + 4 open zones): the bubbles come instead
        else g = this.chick = { x: pr.hi, y: pr.y, _px: pr.hi, _py: pr.y, dir: -1, step: 0, creep: 0, peck: 0, flap: 0, spin: 0, _pspin: 0, a: 0, hop: 0, size: cfg.chickW,
          state: 'land', t: 0, ft: 0, bt: 0, stopX: pr.hi, stopT: 0, back: false, tapped: false, lo: pr.lo, hi: pr.hi, rise: 0 };
        if (g) { this._chickPlan(); this._emit({ type: 'chick', x: Math.min(L.W - 40, g.x), y: pr.y }); }
      }
    }
    if (g) {
      g.t += h;
      var gy = (g.pr || this._perch() || g).y, rattle = 0;
      g.rise = 0; g.hop = 0;
      if (g.state === 'land') {   // fades in at the right end, wheels already whirring (step turns)
        g.ft += h;
        var ul = clamp(g.ft / cfg.chickInTime, 0, 1);
        g.a = smooth(ul); g.step = (g.step + h * cfg.chickStepHz) % 1; g.creep = 0;
        if (ul >= 1) { g.state = 'walk'; g.ft = 0; g.a = 1; g.bt = 0; }
      } else if (g.state === 'walk') {
        var moving = false;
        if (!g.back) {
          if (g.x > g.stopX + 1e-6) { moving = true; g.dir = -1; }
          else { g.x = g.stopX; g.stopT += h; if (g.stopT >= cfg.chickPause) { g.back = true; g.dir = 1; g.bt = 0; } }
        } else if (g.x < g.hi - 1e-6) moving = true;
        if (moving) {   // bursts: go (ramp up, 110 px/s, ramp down), a short "tick" stop, go …
          g.bt += h;
          var f = this._chickBurst(g.bt);
          g.creep = f; g.peck = 0;
          g.x = clamp(g.x + g.dir * cfg.chickSpeed * f * h, g.lo, g.hi);
          if (!g.back && g.x <= g.stopX) g.x = g.stopX;
          g.step = (g.step + h * cfg.chickStepHz * f) % 1;
          rattle = f * Math.abs(Math.sin(TAU * cfg.chickStepHz * g.bt));   // a tiny wheel rattle
        } else {   // winding down: the key turns slowly "tick … tick" (peck = the little shiver)
          g.creep = 0; g.peck = Math.pow(Math.max(0, Math.sin(TAU * cfg.chickPeckHz * g.stopT)), 4);
        }
        if (g.t >= cfg.chickStay - cfg.chickOutTime || (g.back && g.x >= g.hi - 1e-6)) { g.again = !g.tapped; this._chickLeave(); }
      } else if (g.state === 'flap') {   // tapped: spins round chickSpinTurns times in place (spin 0 → 2·2π, eased), "Squeak!"
        g.ft += h;
        var uf = clamp(g.ft / cfg.chickFlapTime, 0, 1);
        g.flap = uf < 0.08 ? smooth(uf / 0.08) : uf > 0.85 ? 1 - smooth((uf - 0.85) / 0.15) : 1;
        g.spin = TAU * cfg.chickSpinTurns * smooth(uf); g.creep = 0;
        rattle = 0.6 * Math.abs(Math.sin(TAU * 4 * g.ft)) * (1 - uf);
        if (uf >= 1) { g.state = 'walk'; g.flap = 0; g.spin = g._pspin = 0; g.bt = 0; g.t = Math.min(g.t, cfg.chickStay - cfg.chickOutTime - 2); }
      } else if (g.state === 'fly') {   // leaving: zooms on in its direction (staying on its strip) and fades out
        g.ft += h;
        var uo = clamp(g.ft / cfg.chickOutTime, 0, 1);
        g.flap = Math.max(0, g.flap - h / 0.15); g.creep = 1;
        g.x = clamp(g.x + g.dir * cfg.chickSpeed * h, g.lo, g.hi); g.step = (g.step + h * cfg.chickStepHz) % 1;
        g.a = 1 - smooth(uo);
        if (uo >= 1) {
          this.chick = null;
          if (g.again && this._chickTimes < cfg.chickTimes && play) this._chickNext = cfg.chickGap;   // untapped: it comes back once
        }
      }
      g.hop = rattle; g.y = gy - cfg.chickHopPx * rattle;
    }
    // ---- bubbles
    if (this._bubbleNext >= 0 && play && !this._bubblesLeft) {
      this._bubbleNext -= h;
      if (this._bubbleNext < 0) {
        this._bubbleWaves++; this._bubblesLeft = r.int(cfg.bubbleN[0], cfg.bubbleN[1]); this._bubbleT = 0; this._bubblePopped = 0;
        var band = this._bubbleBand();
        this._emit({ type: 'bubbles', x: (band.x0 + band.x1) / 2, y: band.y, n: this._bubblesLeft });
        if (band.side) this.fish = { x: (band.x0 + band.x1) / 2, y0: band.y + 22, y: band.y + 22, _py: band.y + 22, a: 0, _pa: 0, t: 0, puff: 0 };
        else if (band.frog) this.fish = { x: band.frog.x, y0: band.frog.y, y: band.frog.y, _py: band.frog.y, a: 0, _pa: 0, t: 0, puff: 0 };   // portrait: the toy hippo under the board corner (w.fish = the hippo)
      }
    }
    if (this._bubblesLeft > 0) {
      this._bubbleT -= h;
      if (this._bubbleT <= 0) {
        var bd = this._bubbleBand(), br = r.float(cfg.bubbleR[0], cfg.bubbleR[1]), bx = r.float(bd.x0, Math.max(bd.x0, bd.x1));
        this.bubbles.push({ x: bx, y: bd.y, _px: bx, _py: bd.y, x0: bx, r: br, wob: r.float(0, TAU), vy: r.float(cfg.bubbleRise[0], cfg.bubbleRise[1]), pop: 0, state: 'rise', pt: 0, t: 0 });
        if (this.fish) this.fish.puff = 1;   // the hippo puffs as it blows one
        this._bubblesLeft--; this._bubbleT = cfg.bubbleGap;
        if (!this._bubblesLeft) this._waveEndCheck = true;
      }
    }
    for (i = this.bubbles.length - 1; i >= 0; i--) {
      var b = this.bubbles[i];
      b.t += h;
      if (b.state === 'rise') {
        b.wob += h * TAU * 0.8;
        b.y -= b.vy * h; b.x = b.x0 + cfg.bubbleWob * Math.sin(b.wob);
        if (b.y + b.r < -10) this.bubbles.splice(i, 1);
      } else {
        b.pt += h; b.pop = clamp(b.pt / cfg.bubblePopTime, 0, 1);
        if (b.pop >= 1) this.bubbles.splice(i, 1);
      }
    }
    var F = this.fish;
    if (F) {   // the toy hippo peeks up from behind its drum base (0.3 s) while bubbles are coming, bobs, puffs, then sinks away
      F.t += h; F.puff = Math.max(0, (F.puff || 0) - h / 0.3);
      var on = this._bubblesLeft > 0 || this.bubbles.length > 0;
      F.a = clamp(F.a + (on ? h : -h) / 0.3, 0, 1);
      F.y = F.y0 + 3 * Math.sin(TAU * 0.9 * F.t) + 18 * (1 - smooth(F.a));
      if (!on && F.a <= 0) this.fish = null;
    }
    if (this._waveEndCheck && !this.bubbles.length && !this._bubblesLeft) {
      this._waveEndCheck = false;
      if (!this._bubblePopped && this._bubbleWaves < cfg.bubbleWaves && play) this._bubbleNext = cfg.bubbleWaveGap;
    }
  };

  P._stepLulu = function (h) {
    var b = this.lulu, cfg = this.cfg, L = this.layout;
    b.x = L.lulu.x; b.y = L.lulu.y; b.h = L.lulu.h;
    if (b.moodT > 0) { b.moodT -= h; if (b.moodT <= 0) { b.moodT = 0; b.mood = 'idle'; } }
    b.blinkT -= h;
    if (b.blink && b.blinkT <= 0) { b.blink = false; b.blinkT = this._crng.float(cfg.blink[0], cfg.blink[1]); }
    else if (!b.blink && b.blinkT <= 0) { b.blink = true; b.blinkT = cfg.blinkTime; }
    if (b._hopT >= 0) { b._hopT += h; var u = b._hopT / cfg.hopTime; b.hop = u < 1 ? Math.sin(Math.PI * u) : 0; if (u >= 1) b._hopT = -1; }
    var tx = L.board.x + L.board.w / 2, hp = this.held && this.pieceById(this.held);
    if (hp) tx = hp.x;
    else if (this.hintHand) tx = this.hintHand.x;
    else if (this.chick) tx = this.chick.x;
    else if (this.bubbles.length) tx = this.bubbles[0].x;
    b.lookX += (tx - b.lookX) * Math.min(1, h * cfg.lookRate);
    b.look = clamp((b.lookX - b.x) / 500, -1, 1);
  };

  TB.World = World;
})(window.TB = window.TB || {});
