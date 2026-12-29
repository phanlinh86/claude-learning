/* Coco's Oasis Dots — OD.CONFIG + OD.World (headless, deterministic connect-the-pebbles simulation; DESIGN §00, §0, §2, §5.2)
 *  Theme names: w.chalk = Zip the dragonfly (the pen), w.bug = the jerboa on the tile wall's top rail, w.pigeon = the hoopoe;
 *  the board = the tile wall in its sandstone frame; lines = water streams. Internal ids / events are kept from Tobi's Chalk Dots.
 *
 * ============================== CONVENTIONS ==============================
 *  Units: logical px (short side 720), seconds, radians, y DOWN, rot > 0 clockwise. Screen space = world space (no camera).
 *  update(dt) runs fixed sub-steps of cfg.step (1/120 s). At the START of every sub-step every moving field is copied into
 *  its `_p` twin; render v = _v + (v − _v)·w.alpha.
 *
 *  BOARD: layout.canvas {x, y, w = 600 s, h = 400 s, s} is the chalkboard's inner writing area; dots, lines and the reveal
 *    live in BOARD px (the 600 × 400 picture box): screen X = canvas.x + x·s, Y = canvas.y + y·s (w.pic does NOT move them).
 *  DOTS: w.dots[] = { id, x, y (board px), role 'outline'|'decoy', order, step, label {kind, value, color?, size?, pips?},
 *    state 'future'|'active'|'decoy'|'done'|'pen'|'gone', pop 0..~1.12 (scale, spring), _ppop, jig (signed scale offset,
 *    damped spring: draw at pop·(1 + jig)), _pjig, glow 0..1 (hint halo), alpha 0..1 (fades with lineAlpha at reveal), _palpha }.
 *    Draw every dot with pop > 0.001 (a 'gone' dot is popping OUT while pop > 0; a decoy of a later step has pop 0).
 *  PEN / LINES: w.pen = dot id the pen sits on (−1 after the shape closed); w.lines[] = { a, b (dot ids), t 0..1 (drawn from
 *    a toward b), _pt, seed, kind 'tap'|'drag'|'close', done }. w.lineAlpha 1 → 0.25 during the reveal (dots + lines).
 *  DRAG: w.drag null | { from (= the pen dot id), x, y (screen px of the finger) } — the live line while drawing;
 *    w.retract null | { from, x, y, t 1 → 0 } — a cancelled live line shrinking back into its dot (render: drawLiveLine from
 *    the dot to lerp(dot, (x, y), t)).   [extra field, not in DESIGN §5.2]
 *  CHALK = ZIP THE DRAGONFLY: w.chalk { x, y (screen: Zip's HEAD), angle (rad, + clockwise; banks INTO the travel, a slight
 *    rock while hovering), press 0..1, state 'rest'|'line'|'drag'|'fly'|'home', hop 0..1 (a side hop now: sin bump), dart
 *    0..1 (speed / 1500 px/s: render may blur / stretch the wings), _px, _py, _pangle, _ppress } — rest: hovers over the
 *    pen pebble in a figure-8 (± 3.5 × ± 2.5 px, 1.6 s) with a tiny buzz, and every 2.5–4 s a tiny side hop (± 4 px, 0.22 s);
 *    line: DARTS along the stream — its head is the growing tip (t = 1 − (1 − u)^3: fast start, braking) plus a slight
 *    lift arc (≤ 8 px), then a ≈ 5 px overshoot past the pebble and a spring settle; drag: a near-critically-damped spring
 *    to the finger; 'fly': a nearly straight dart with a slight lift (24–48 px) between Coco's paw and the wall, braking
 *    with the same small overshoot; home: in Coco's paw.
 *  SWAY: w.sway (rad, + clockwise, default 0, |sway| ≤ cfg.swayMax 0.002) + _psway — kept for compatibility: a tile wall does
 *    not swing (a barely-there settle after a stream lands); render may rotate the wall AND everything in board px about
 *    w.swayPivot() {x, y} (screen: the top rail's centre) or ignore it (≤ 0.6 px at the corners).
 *  BOARD WIPE: w.wipe 0..1 (the ripple rinse band sweeping left → right during enter; 1 = idle), w.ghost [{x0, y0, x1, y1, seed}]
 *    (board px) = the previous picture's chalk outline at lineAlpha 0.25 that the wipe cleans (render: draw the part right of
 *    the band only, then nothing once w.ghost is empty).   [w.ghost is an extra field]
 *  REVEAL / PICTURE: w.reveal 0..1 (SandArt.drawReveal u), w.picture (= round.pic), w.st {partId: {t:1, color: def …}}
 *    (PaintArt.drawPicture full colour), w.pic = { x, y, rot, sx, sy, wig, alpha, glow } about the picture's BOTTOM-CENTRE —
 *    identity until 'alive' (ctx.translate(C.x + pic.x + C.w/2, C.y + pic.y + C.h); rotate(rot); skewX(−wig); scale(sx, sy);
 *    translate(−C.w/2, −C.h); scale(s, s)). pic.alpha = 0 before the reveal.
 *  SURPRISES: w.pigeon = the OWL { x, y, dir, state 'fly'|'happy', seg 'glide'|'brake'|'perch'|'leave'|'pass' (while
 *    'fly'), perch bool (sitting on the top dowel), flap −1..1 (wing beat; 0 while gliding / perched), rot, wig, size, + _p
 *    twins } — glides in on a descending curve, two braking flaps, perches on the top dowel with a little bob, flies off;
 *    tap → a hop + a loop ("hoop-hoop") and away; flare 0..1 = wings spread in the braking flare (render may use a spread
 *    pose). w.bug = the JERBOA null | { x, y (centre), _px, _py, rot, _prot, dir ±1 (faces right when +1: draw translate →
 *    rotate(rot) → scale(dir, 1) → scale(1/√sq, sq) about the feet), state 'crawl'|'fly'|'land' (crawl = hopping / pausing
 *    on the rail, fly = the boing somersault hop, land = the squash), sit bool (pausing), look −1..1 (head turn while
 *    pausing, optional), heading ±1 (dir may face back for a glance in a long pause), tail 0..1 (tail twitch while
 *    pausing), sq (vertical squash/stretch, 1 = none; < 1 at each landing) + _psq, hh (this hop's height), wing 0..1
 *    (> 0.5 → the jump frame jerboa_jump), _pwing, t, size (px wide), taps }.
 *  HINT: w.hintHand null | { target 'dot', id, x, y (fingertip now), x0, y0 (target dot), px, py (pen dot: the hand slides
 *    pen → target then presses), t 0..1 cycle, press 0..1, alpha }.
 * ========================================================================
 *  DEVIATIONS / ADDITIONS vs DESIGN §5.2 (all backward-compatible; see docs/MECHANICS.md §2):
 *   - w.chalk.state also takes 'home' (resting in Coco's paw: intro, reveal, alive, between rounds).
 *   - extra fields: w.ghost (previous outline the sponge wipes), w.retract (cancelled live line shrinking back),
 *     w.layout.rail {y, x0, x1} (the ladybug's path), w.brush = alias of w.chalk (Kiki-era code).
 *   - extra events: 'wipe' {x, y, T} (sponge swish start), 'bugTurn' {x, y}, 'sparkles' (alive glow, as Kiki),
 *     'dust' has `kind` 'line'|'close'|'reveal'|'decoy' (decoys puff away as chalk dust, not as 'puff').
 *   - interactive is also false in pick mode between a right dot and the next ask (askGap 0.45 s: decoys puff out, new
 *     ones pop in; taps there do nothing). A tap while a line still grows snaps the line and is handled at once.
 *   - seq mode: a number / letter out of order is 'wrong' (a mistake: ordering is the skill); 'notYet' is only for the
 *     faint future specks of pick mode (not a mistake, but it counts toward the 2-tap hint like an empty-board tap).
 *   - drawing: the target is entered within dotHitR, any OTHER live dot only within dragWrongR (its visible disc), so a
 *     stroke that grazes a decoy is not a mistake; lifting on the pen dot right after a connect is silent (no dragCancel);
 *     a sweep that did not start on the pen but ends on a live dot counts as a tap there.
 *   - a press that is not a drag is a tap when it moved < tapMovePx 40 px (DESIGN said 24; children wobble) and ≤ 1 s.
 */
(function (OD) {
  'use strict';

  var CONFIG = {
    // ---- timing / state machine (s)
    step: 1 / 120, maxFrame: 1.0,
    roundsPerLevel: 4, chapterTimeLimit: 75, chapterMinRounds: 3,
    shortBudget: [1e9, 34, 54, 70],   // s into the chapter: a round starting later than this is short (content: fewer dots)
    introTime: 2.5, clearTime: 0.4, levelDoneTime: 1.8,
    talkAfterAnswer: 1.6, talkAskTime: 12, talkGlowAfterAsks: 2, talkMaxAsks: 3, talkGiveUp: 12,

    // ---- layout (DESIGN §2; px)
    shortSide: 720, minLong: 960, maxLong: 1600, tallRatio: 1.6,
    groundLand: 18, groundPort: 30,
    bubbleX: 24, bubbleYLand: 18, bubbleMaxW: 560, bubbleRight: 200, bubbleHLand: 122, bubbleYPort: 110, bubbleHPort: 124,
    hudW: 160, hudH: 96,
    frame: 16,                 // wood frame drawn OUTSIDE the board's inner box
    canvasGapTop: 16, legMinLand: 48, sideM: 24, sideMPort: 20, sideMCoco: 14, sMax: 1.25, portBias: 0.3,
    cocoHLand: 250, cocoHPort: 300, cocoHPortMin: 170, cocoWFrac: 0.72, cocoXLand: 130, cocoGap: 18, cocoFeet: 6, cocoCanvasGap: 10,
    fishLaneBandLand: 120, fishLaneBandPort: 110,   // free band above the board this tall → the pigeon flies there
    railInset: 26,             // the ladybug's rail ends this far inside the frame corners

    // ---- dots / touch (board px unless noted)
    dotR: 34, dotHitR: 52, hitPad: 14,
    dragWrongR: 34,            // a drawing finger ENTERS a non-target live dot only inside its visible disc (a stroke that
                               // grazes a decoy / another number on its way is not a mistake — playtest: 14–39 % of strokes)
    penGrabR: 70,              // SCREEN px: a press this close to the pen dot may start a drag
    dragStartPx: 18,           // SCREEN px moved before a press on the pen becomes a drag
    tapTime: 1.0, tapMovePx: 40, cocoPad: 10,   // a press that is not a drag: a tap when < tapMovePx moved and ≤ tapTime held
    softJig: 0.06,             // a too-long press: a tiny jig of the dot under it (event 'soft')
    touchBiasY: 16, touchBiasMaxShort: 500,   // CSS px: on phones (coarse pointer, short side < 500) main.js shifts touches
                               // down by this much (children tap a little above the dot — playtest P1-1)

    // ---- pops / jig (springs)
    popOmega: 22, popZeta: 0.55,        // overshoot ≈ 1.12, settles in ≈ 0.3 s
    popStart: 0.15, popStagger: 0.09, enterTail: 0.35, wipeTime: 0.6,
    wrongJig: 0.22, connectJig: 0.14, notYetJig: 0.1, jigOmega: 24, jigZeta: 0.16, activateKick: 0.35,

    // ---- lines
    lineTime: 0.28, dragLineT0: 0.7, closeTime: 0.45, closeGap: 0.7, askGap: 0.45,
    revealTime: 0.9, lineAlphaEnd: 0.25, dustLine: 6, dustClose: 10, dustReveal: 16, dustDecoy: 5,

    // ---- Zip the dragonfly (w.chalk): darts (fast start, brake, small overshoot + settle), figure-8 hover with side hops
    chalkRestOmega: 14, chalkRestZeta: 0.8, chalkLineOmega: 80, chalkLineZeta: 0.9, chalkDragOmega: 30, chalkDragZeta: 0.95,
    chalkHomeOmega: 9, chalkHomeZeta: 0.85, chalkTilt: 0.0011, chalkTiltMax: 0.45, chalkSwingOmega: 14, chalkSwingZeta: 0.55,
    chalkRestAngle: 0, chalkPressRate: 14,
    glimHoverX: 3.5, glimHoverY: 2.5, glimHoverPeriod: 1.6, glimHoverLift: 4, glimBuzz: 0.4,   // px, px, s, px (above the pebble), px
    zipHoverTilt: 0.06,        // rad: a slight rock with the figure-8's sideways drift
    zipHopX: 4, zipHopEvery: [2.5, 4], zipHopTime: 0.22, zipHopLift: 3, zipHopTilt: 0.14,   // a tiny side hop (± 4 px) while waiting
    zipLineEase: 3,            // the stream grows (and Zip darts) with t = 1 − (1 − u)^3: a fast start, braking into the pebble
    zipLineLift: 0.05, zipLineLiftMax: 8,   // a slight lift arc over the stream (× length, ≤ px), screen-up
    zipOvershoot: 5,           // px past the pebble / paw on arrival (the brake), then a spring settle (≈ 0.4 s)
    glimFlyMin: 0.45, glimFlyMax: 0.85, glimFlyPerPx: 1 / 1400,   // paw ↔ wall dart time (s): same as the old arc
    zipDartLiftK: 0.08, zipDartLiftMin: 24, zipDartLiftMax: 48,      // the paw ↔ wall dart's lift arc (× distance, px)
    // ---- the tile wall does not swing: w.sway is kept (≈ 0) for compatibility — a barely-there settle after a stream lands
    swayOmega: 4.2, swayZeta: 0.12, swayLine: 0.0004, swayClose: 0.0012, swayMax: 0.002,

    // ---- round phases
    aliveTime: 2.4, aliveMove: 2.0,
    aliveKeepGap: 6,           // fly / float / hop: the picture's top stays this far below the bubble / HUD while it leaves
    drivePuffs: [0.05, 0.25, 0.45], hopCount: 3, hopH: 60, glowIn: 0.5, glowMaxScale: 1.08, glowInset: 8,

    // ---- help
    hintAfterMisses: 2,        // taps without progress in a step (wrong / notYet / empty board / sidewalk / dragCancel) → hint
    assistAfter: 4, assistAfterOld: 3, assistMaxAge: 4,   // … this many → the next board / sidewalk tap connects the right dot
    hintTime: 3, hintCooldown: 6, hintCycle: 1.4,
    idleTime: 12, idleBackoff: 1.5, idleMax: 30, idleHintFrom: 2,

    // ---- surprises: one round per chapter (round 1 or 2, never the warm-up); the type rotates per chapter
    surpriseRounds: [1, 2], surpriseTypes: ['pigeon', 'ladybug'],
    pigeonAt: 2.5, pigeonSpeed: 150, pigeonHappySpeed: 420, pigeonPasses: 2, pigeonGapTime: 5, pigeonW: 120, pigeonR: 64, pigeonBob: 10,
    pigeonFlapHz: 3.2, pigeonHappyFlapHz: 7, pigeonLoopTime: 0.8, pigeonLoopR: 55, pigeonLoopDrift: 90,
    // the owl: glide in (descending, ease-out), two braking flaps, perch on the top dowel, fly off rising
    pigeonGlideSpeed: 150, pigeonGlideDrop: 70, pigeonBrakeTime: 0.55, pigeonBrakeDx: 34, pigeonPerchTime: 4.5,
    pigeonPerchDy: 0.34, pigeonLeaveRise: 70, pigeonHopTime: 0.28, pigeonHopH: 22,
    owlKeepGap: 8,             // the owl's body (perch, glide, hop, loop, leave) stays ≥ this far below the bubble / HUD
    pigeonFlare: 0.55,         // the hoopoe's brake: the first 55 % a wings-spread flare (pitched up), then one settling flap
    // the jerboa: bouts of small ballistic hops along the top rail (squash at each landing), pauses to look around; a big
    // boing-hop with a somersault on tap
    bugAt: 1.5, bugSpeed: 37, bugHopTime: 0.34, bugHopContact: 0.08, bugHopDx: 26, bugHopH: 14, bugBout: [2, 5], bugSit: [0.7, 1.4],
    bugHopHz: 1 / (0.34 + 0.08), bugHopSq: 0.18, bugLookBack: 0.9,   // derived rate (hops/s while hopping); landing squash; pauses ≥ this glance back
    bugSize: 60, bugMinCss: 60, bugMaxK: 2.0, bugR: 56, bugFlyTime: 1.0, bugCrouch: 0.12, bugJumpH: 100, bugJumpMin: 40, bugSwingR: 0.6, bugLoopR: 60,
    bugLoopDrift: 40, bugLandTime: 0.3, bugWingTime: 0.15, bugBuzzHz: 18,

    // ---- Coco
    moodTime: { happy: 0.9, cheer: 1.6, oops: 0.8, think: 1.4, talk: 1.0, wave: 1.4, paint: 0.7, point: 1.2 },
    lookRate: 6, blink: [2.2, 5], blinkTime: 0.13
  };
  OD.CONFIG = CONFIG;

  var TAU = Math.PI * 2;
  var OWL_TOP = 0.46;               // the owl's body top above its centre, in owl widths (sprite 0.375 + the flap stretch / lift)
  var OWL_SIZES = [1, 0.85, 0.72];  // the owl shrinks a little where the room above the board is tight (iPad landscape)
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hyp(x, y) { return Math.sqrt(x * x + y * y); }
  function lerp(a, b, u) { return a + (b - a) * u; }
  function smooth(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }
  function easeOut2(u) { u = clamp(u, 0, 1); return 1 - (1 - u) * (1 - u); }
  function merge(a, b) { var o = {}, k; for (k in a) o[k] = a[k]; if (b) for (k in b) o[k] = b[k]; return o; }
  function insOf(ins) { return { top: +(ins && ins.top) || 0, right: +(ins && ins.right) || 0, bottom: +(ins && ins.bottom) || 0, left: +(ins && ins.left) || 0 }; }
  function keepBoxes(hk) {
    var a = Array.isArray(hk) ? hk : hk ? [hk] : [], out = [];
    for (var i = 0; i < a.length; i++) { var b = a[i]; if (b && b.w > 0 && b.h > 0) out.push({ x: +b.x, y: +b.y, w: +b.w, h: +b.h }); }
    return out;
  }
  /** Initial velocity that gives a damped spring (ω, ζ) released from 0 a first peak of `peak`. */
  function kickFor(peak, w, z) { var s = Math.sqrt(1 - z * z); return peak * w * Math.exp(z / s * Math.atan2(s, z)); }
  /** One semi-implicit Euler step of a damped spring o[k] → target (velocity o[kv]). */
  function spring(o, k, kv, target, w, z, h) { o[kv] += (w * w * (target - o[k]) - 2 * z * w * o[kv]) * h; o[k] += o[kv] * h; }

  /** DESIGN §2 short-side rule: CSS viewport → logical W×H. */
  function logicalSize(cssW, cssH, cfg) {
    cfg = cfg || CONFIG;
    var S = cfg.shortSide, aspect = cssW / Math.max(1, cssH);
    if (cssW >= cssH) return { W: clamp(Math.round(S * aspect), cfg.minLong, cfg.maxLong), H: S };
    return { W: S, H: clamp(Math.round(S / aspect), cfg.minLong, cfg.maxLong) };
  }

  /** The pigeon's lane: the open band above the board when it is tall enough, else across the top of the board (there a dot
   *  under the finger wins every press while the round is interactive — World.pointerDown). */
  function fishLane(portrait, canvas, F, bubble, hud, cfg, hk, H) {
    var above = portrait ? bubble.y + bubble.h : Math.max(bubble.y + bubble.h, hud.y + hud.h);
    for (var i = 0; hk && i < hk.length; i++) if (hk[i].y + hk[i].h < H / 2) above = Math.max(above, hk[i].y + hk[i].h);   // the real DOM bubble
    var band = canvas.y - F - above, need = portrait ? cfg.fishLaneBandPort : cfg.fishLaneBandLand;
    return band >= need ? above + band / 2 : canvas.y + 0.13 * canvas.h;
  }

  /**
   * DESIGN §2 layout (plan is always {n: 0, pot: false}: no paint cans, no pot — the board gets all the room).
   *   canvas {x, y, w, h, s} = the board's INNER box (frame `frame` px drawn outside), coco {x, y (feet), h, w},
   *   brush {x, y} = the chalk's rest point in Coco's paw, rail {y, x0, x1} = the ladybug's path on the top frame rail,
   *   fishY (pigeon lane), bubble, hud, groundY, keep[], palette {slots: []} and pot null (compatibility).
   *   Landscape: Coco left of the board, the board centred in the band between the bubble / HUD and the A-frame legs
   *   (≥ legMinLand px of legs above the ground). Portrait: Coco bottom-left on the sidewalk, the board above his head.
   */
  function computeLayout(W, H, ins, cfg, plan, hudKeep) {
    ins = insOf(ins);
    var portrait = H > W, tall = H / W > cfg.tallRatio, F = cfg.frame, i;
    var groundY = H - ins.bottom - (portrait ? cfg.groundPort : cfg.groundLand);
    var bx = ins.left + cfg.bubbleX, bubble;
    if (portrait) bubble = { x: bx, y: ins.top + cfg.bubbleYPort, w: W - bx - ins.right - cfg.bubbleX, h: cfg.bubbleHPort };
    else bubble = { x: bx, y: ins.top + cfg.bubbleYLand, w: Math.min(cfg.bubbleMaxW, W - ins.right - cfg.bubbleRight - bx), h: cfg.bubbleHLand };
    bubble.w = Math.max(0, bubble.w);
    var hud = { x: W - ins.right - cfg.hudW, y: 0, w: cfg.hudW + ins.right, h: ins.top + cfg.hudH };
    var hk = keepBoxes(hudKeep);
    var top = bubble.y + bubble.h + cfg.canvasGapTop + F;
    for (i = 0; i < hk.length; i++) if (hk[i].y + hk[i].h < H / 2) top = Math.max(top, hk[i].y + hk[i].h + 8 + F);
    var canvas, coco, s, cw, ch, cocoH, nW;
    if (!portrait) {
      top = Math.max(top, hud.y + hud.h + 8 + F);
      cocoH = cfg.cocoHLand; nW = cfg.cocoWFrac * cocoH;
      var bottom = groundY - cfg.legMinLand - F;
      var xL = ins.left + cfg.sideM, xR = W - ins.right - cfg.sideM;
      s = Math.min((bottom - top) / 400, (xR - xL - nW - cfg.cocoGap - 2 * F) / 600, cfg.sMax);
      cw = 600 * s; ch = 400 * s;
      var groupW = nW + cfg.cocoGap + 2 * F + cw, gx = xL + Math.max(0, (xR - xL - groupW) / 2);
      canvas = { x: gx + nW + cfg.cocoGap + F, y: top + Math.max(0, (bottom - top - ch) / 2), w: cw, h: ch, s: s };
      coco = { x: Math.max(ins.left + cfg.cocoXLand - 0.0001, gx + nW / 2), y: groundY - cfg.cocoFeet, h: cocoH, w: nW };
      coco.x = Math.min(coco.x, canvas.x - F - cfg.cocoGap - nW / 2);
    } else {
      var sm = cfg.sideMCoco;
      var wMax = W - ins.left - ins.right - 2 * cfg.sideMPort - 2 * F, sW = Math.min(wMax / 600, cfg.sMax);
      var feet = groundY - cfg.cocoFeet;
      // Coco as big as cocoHPort while the full-width board still fits above him (short portraits: down to cocoHPortMin)
      cocoH = clamp(feet - cfg.cocoCanvasGap - F - top - 400 * sW, cfg.cocoHPortMin, cfg.cocoHPort); nW = cfg.cocoWFrac * cocoH;
      coco = { x: ins.left + sm + nW / 2, y: feet, h: cocoH, w: nW };
      var bottomP = coco.y - cocoH - cfg.cocoCanvasGap - F;
      s = Math.min((bottomP - top) / 400, wMax / 600, cfg.sMax);
      cw = 600 * s; ch = 400 * s;
      // the board sits at portBias of the free band (near the bubble), but low enough to leave the pigeon its lane above
      // it when the free band allows (fishLaneBandPort, measured under the real DOM bubble too)
      var freeP = Math.max(0, bottomP - top - ch), aboveP = bubble.y + bubble.h;
      for (i = 0; i < hk.length; i++) if (hk[i].y + hk[i].h < H / 2) aboveP = Math.max(aboveP, hk[i].y + hk[i].h);
      var laneOff = cfg.fishLaneBandPort + 2 - (top - F - aboveP);
      canvas = { x: ins.left + (W - ins.left - ins.right - cw) / 2, y: top + Math.min(freeP, Math.max(freeP * cfg.portBias, laneOff)), w: cw, h: ch, s: s };
    }
    var brush = { x: coco.x + 0.44 * coco.h, y: coco.y - 0.24 * coco.h };   // Zip flies home to the front of Coco's chest (render ZIP_HOME), never across her face
    var keep = [{ x: bubble.x, y: bubble.y, w: bubble.w, h: bubble.h, kind: 'bubble' }, { x: hud.x, y: hud.y, w: hud.w, h: hud.h, kind: 'hud' }];
    hk.forEach(function (b) { b.kind = 'hudKeep'; keep.push(b); });
    return {
      W: W, H: H, ins: ins, portrait: portrait, tall: tall, groundY: groundY, bubble: bubble, hud: hud, canvas: canvas, frame: F,
      palette: { y: groundY, slots: [], hitR: 0, n: 0, column: false }, coco: coco, brush: brush, pot: null,
      rail: { y: canvas.y - F / 2, x0: canvas.x - F + cfg.railInset, x1: canvas.x + canvas.w + F - cfg.railInset },
      fishY: fishLane(portrait, canvas, F, bubble, hud, cfg, hk, H), keep: keep,
      fishFree: fishLane(portrait, canvas, F, bubble, hud, cfg, hk, H) < canvas.y - F,   // false: the lane would cross the dots
      safe: { x: ins.left, y: ins.top, w: W - ins.left - ins.right, h: H - ins.top - ins.bottom }
    };
  }

  // ------------------------------------------------------------------ World
  function World(opts) {
    opts = opts || {};
    this.cfg = merge(CONFIG, opts.config);
    this.seed = opts.seed !== undefined ? opts.seed : 1;
    this.rng = new OD.RNG(this.seed);
    this._crng = new OD.RNG((OD.RNG.hash(this.seed) ^ 0x51ed27) >>> 0);   // cosmetic randomness (blinks, seeds, directions)
    this.age = OD.Content.ageOf(opts.age !== undefined ? opts.age : 4);
    this.lang = opts.lang === 'vi' ? 'vi' : 'en';
    this._pendingAge = this.age; this._pendingLang = this.lang;
    this.state = 'menu'; this.phase = null;
    this.level = 0; this.levels = []; this.topic = null; this.weather = 0;
    this.round = 0; this.roundsPerLevel = this.cfg.roundsPerLevel;
    this.stars = 0; this.levelStars = 0; this.roundStars = 0; this.misses = 0; this.stepMisses = 0; this.streak = 0; this.pictures = 0;
    this.time = 0; this.stateTime = 0; this.phaseTime = 0; this.alpha = 0; this._acc = 0;
    this.cur = null; this.picture = null; this.st = {}; this.dots = []; this.lines = []; this.pen = -1; this.step = -1;
    this.drag = null; this.retract = null; this.ghost = []; this.wipe = 1; this._pwipe = 1; this.reveal = 0; this._preveal = 0;
    this.lineAlpha = 1; this._plineAlpha = 1; this.talk = null; this.talkAnswered = null;
    this.pic = { x: 0, y: 0, _px: 0, _py: 0, vy: 0, rot: 0, _prot: 0, sx: 1, sy: 1, _psx: 1, _psy: 1, wig: 0, _pwig: 0, alpha: 0, _palpha: 0, glow: 0, _pglow: 0 };
    this.chalk = { x: 0, y: 0, _px: 0, _py: 0, vx: 0, vy: 0, angle: 0, _pangle: 0, av: 0, press: 0, _ppress: 0, state: 'home', fl: null, _jx: 0, _jy: 0 };
    this.sway = 0; this._psway = 0; this.swayV = 0;
    this.coco = { x: 0, y: 0, h: 200, mood: 'idle', moodT: 0, blinkT: 3, blink: false, look: 0, lookX: 0 };
    this.hudKeep = opts.hudKeep || null; this.lastTopics = null; this.surprise = null; this._surpriseOff = 0; this._surpriseRound = 1;
    this.pigeon = null; this.bug = null; this.hintHand = null; this.canvasGlow = 0; this.gallery = [];
    this.events = []; this.sessions = 0;
    this._idleN = 0; this._idleT = 0; this._idleGap = this.cfg.idleTime; this._lastHintT = -1e9; this.levelStartTime = 0;
    this._talkAskT = 0; this._talkAsks = 0; this._press = null; this.tapMoveMin = this.cfg.tapMovePx; this._prevPics = [];
    this._asked = false; this._waitAsk = -1; this._closeWait = -1; this._noProg = 0;
    this._view = null; this._vp = null;
    this.setViewport(opts.width || 1280, opts.height || 720, opts.ins || null);
    this._chalkSnap();
  }
  World.logicalSize = logicalSize;
  World.computeLayout = function (W, H, ins, cfg, plan, hudKeep) { return computeLayout(W, H, ins, merge(CONFIG, cfg), plan, hudKeep); };
  World.kickFor = kickFor;

  var P = World.prototype;
  Object.defineProperty(P, 'interactive', { get: function () { return this.state === 'round' && this.phase === 'draw' && this._asked && !this._growing(); } });
  Object.defineProperty(P, 'stepInfo', { get: function () { return this.cur && this.step >= 0 && this.step < this.cur.steps.length ? this.cur.steps[this.step] : null; } });
  /** Compatibility alias: the Kiki code base called the chalk the brush. */
  Object.defineProperty(P, 'brush', { get: function () { return this.chalk; } });
  P._emit = function (e) { this.events.push(e); };
  P.drainEvents = function () { var e = this.events; this.events = []; return e; };
  P.setAge = function (a) { this._pendingAge = OD.Content.ageOf(a); };
  P.setLang = function (l) { this._pendingLang = l === 'vi' ? 'vi' : 'en'; };
  P._setState = function (s) { this.state = s; this.stateTime = 0; };
  P._setPhase = function (p) { this.phase = p; this.phaseTime = 0; };
  P._mood = function (m, t) { this.coco.mood = m; this.coco.moodT = t || this.cfg.moodTime[m] || 1; };
  P.skipTalk = function () { if (this.state === 'talk') this._levelDone(); };
  P._tapMove = function () { return Math.max(this.cfg.tapMovePx, +this.tapMoveMin || 0); };
  P._growing = function () { for (var i = 0; i < this.lines.length; i++) if (!this.lines[i].done) return true; return false; };
  P.dotById = function (id) { return this.dots[id] || null; };

  /** The current question {promptKey, params, mode, step, follow} (enter / draw), else null. */
  P.prompt = function () {
    if (this.state !== 'round' || !this.cur || (this.phase !== 'draw' && this.phase !== 'enter')) return null;
    var i = clamp(this.step, 0, this.cur.steps.length - 1), s = this.cur.steps[i];
    if (!s) return null;
    return { promptKey: s.promptKey, params: s.params, mode: this.cur.mode, step: i, follow: this.cur.mode === 'seq' && i > 0, nameKind: s.nameKind, nameValue: s.nameValue };
  };

  // ---------------------------------------------------------------- coordinates + test hooks (logical px)
  /** The star map's sway pivot (screen px): the top dowel's centre (render rotates the banner + board px by w.sway here). */
  P.swayPivot = function () { var C = this.layout.canvas; return { x: C.x + C.w / 2, y: this.layout.rail.y }; };
  P._kickSway = function (peak, sign) {
    var cfg = this.cfg;
    this.swayV += (sign < 0 ? -1 : 1) * kickFor(peak, cfg.swayOmega, cfg.swayZeta);
  };
  P._stepSway = function (h) {
    var cfg = this.cfg;
    if (!this.sway && !this.swayV) return;
    spring(this, 'sway', 'swayV', 0, cfg.swayOmega, cfg.swayZeta, h);
    if (this.sway > cfg.swayMax) { this.sway = cfg.swayMax; this.swayV = Math.min(0, this.swayV); }
    else if (this.sway < -cfg.swayMax) { this.sway = -cfg.swayMax; this.swayV = Math.max(0, this.swayV); }
    if (Math.abs(this.sway) < 1e-5 && Math.abs(this.swayV) < 1e-4) { this.sway = 0; this.swayV = 0; }
  };
  P.boardToScreen = function (x, y) { var C = this.layout.canvas; return { x: C.x + x * C.s, y: C.y + y * C.s }; };
  P.screenToBoard = function (X, Y) { var C = this.layout.canvas; return { x: (X - C.x) / C.s, y: (Y - C.y) / C.s }; };
  P.picToScreen = P.boardToScreen; P.screenToPic = P.screenToBoard;   // compatibility names
  /** Screen centre + tap radius of a dot: {x, y, r} | null. */
  P.dotScreen = function (id) {
    var d = this.dots[id]; if (!d) return null;
    var p = this.boardToScreen(d.x, d.y); p.r = this.cfg.dotHitR * this.layout.canvas.s; return p;
  };
  /** The pen dot's screen point {x, y, r (grab radius)} | null. */
  P.penScreen = function () { if (this.pen < 0 || !this.dots[this.pen]) return null; var p = this.dotScreen(this.pen); p.r = this.cfg.penGrabR; return p; };
  P._cocoBox = function () {
    var N = this.layout.coco, p = this.cfg.cocoPad;
    return { x: N.x - N.w / 2 - p, y: N.y - N.h - p, w: N.w + 2 * p, h: N.h + 2 * p };
  };
  P.cocoHit = function () { var b = this._cocoBox(); return { x: b.x + b.w / 2, y: b.y + b.h / 2, w: b.w, h: b.h }; };
  P._underKeep = function (x, y, pad) {
    var L = this.layout;
    for (var i = 0; i < L.keep.length; i++) { var K = L.keep[i]; if (x > K.x - pad && x < K.x + K.w + pad && y > K.y - pad && y < K.y + K.h + pad) return true; }
    return false;
  };
  /** The pigeon's tap point when it can be tapped now (on screen, not under the HUD / bubble), else null. */
  P.pigeonHit = function () {
    var f = this.pigeon, L = this.layout;
    if (!f || f.state !== 'fly') return null;
    if (f.x < L.ins.left + 30 || f.x > L.W - L.ins.right - 30 || this._underKeep(f.x, f.y, 20)) return null;
    return { x: f.x, y: f.y, r: this.cfg.pigeonR };
  };
  /** Ladybug width (logical px): at least bugMinCss CSS px on screen (main sets world.cssScale = CSS px per logical px). */
  P._bugSize = function () { var k = +this.cssScale || 1; return Math.min(this.cfg.bugSize * this.cfg.bugMaxK, Math.max(this.cfg.bugSize, this.cfg.bugMinCss / k)); };
  /** The ladybug's tap point while it crawls (not under the HUD / bubble), else null. */
  P.bugHit = function () {
    var b = this.bug;
    if (!b || b.state !== 'crawl' || this._underKeep(b.x, b.y, 4)) return null;
    return { x: b.x, y: b.y, r: this.cfg.bugR * (b.size || this.cfg.bugSize) / this.cfg.bugSize };
  };
  /** What to tap next for the right answer: {dot, x, y} (screen) | null. */
  P.answer = function () {
    if (!this.interactive) return null;
    var s = this.stepInfo; if (!s) return null;
    var p = this.dotScreen(s.target);
    return { dot: s.target, x: p.x, y: p.y };
  };

  // ---------------------------------------------------------------- viewport
  P.setViewport = function (W, H, ins) { this._view = { W: W, H: H, ins: insOf(ins) }; this._relayout(false); };
  P._plan = function () { return { n: 0, pot: false }; };
  P._relayout = function (force) {
    var v = this._view;
    var key = v.W + 'x' + v.H + ':' + JSON.stringify(v.ins) + ':' + JSON.stringify(this.hudKeep || null);
    if (key === this._vp && !force) return false;
    var had = !!this.layout;
    this._vp = key;
    this.layout = computeLayout(v.W, v.H, v.ins, this.cfg, this._plan(), this.hudKeep);
    this.layout.hudKeep = keepBoxes(this.hudKeep);
    var N = this.layout.coco;
    this.coco.x = N.x; this.coco.y = N.y; this.coco.h = N.h;
    if (had) this._snapAll();
    return true;
  };
  /** Rotation / resize: the drag is cancelled (silently), the chalk snaps to its target, the pigeon to its lane; dots,
   *  lines, the ghost and the ladybug are in board / rail coordinates and follow the board by themselves. */
  P._snapAll = function () {
    this._press = null;
    this.drag = null; this.retract = null;
    this._chalkSnap();
    if (this.pigeon) {
      var pg = this.pigeon, L = this.layout, cfg0 = this.cfg;
      if (pg.loop >= 0) { pg.loop = -1; pg.loopT = this.cfg.pigeonLoopTime; pg.rot = pg._prot = 0; }
      pg.x = clamp(pg.x, -200, L.W + 200); pg._px = pg.x;
      var plan = pg.state === 'fly' && pg.seg !== 'pass' ? this._owlPerch(pg.dir) : null;
      if (plan) {   // glide / perch geometry is live (rail)
        pg.pu = plan.u; pg.size = plan.W;
        if (pg.seg === 'leave') { pg.lx = pg.x; pg.ly = this._owlGlide(pg).yp; pg.ey = this._owlExit(pg.x, pg.ly, pg.dir, pg.size).cy; }
        else if (pg.seg === 'glide') pg.x0 = clamp(pg.x0, -200, L.W + 200);
      } else {   // a straight pass on a lane clear of the board / Coco / bubble, or it is gone (never across the dots)
        var lane = this._owlLane();
        if (lane == null) { this.pigeon = null; this._pigeonNext = -1; }
        else {
          pg.y = pg._py = pg.y0 = pg.ly = lane; pg.hopT = -1; pg.perch = false;
          pg.size = cfg0.pigeonW;
          if (pg.state === 'fly') pg.seg = 'pass';
          else { pg.top = Math.min(lane, this._owlTopY(pg.size)); pg.loopTop = pg.top; pg.R = clamp((lane - pg.top) / 2, 0, cfg0.pigeonLoopR); }
        }
      }
    }
    if (this.bug) { this._bugPos(); this.bug._px = this.bug.x; this.bug._py = this.bug.y; }
    if (this.hintHand) this._hintGeo();
  };

  // ---------------------------------------------------------------- session flow
  P.newSession = function (opts) {
    this.age = this._pendingAge; this.lang = this._pendingLang;
    this.sessions++;
    this._clearRound(); this.cur = null; this.state = 'menu'; this.ghost = [];
    var last = (opts && opts.lastTopics) || this.lastTopics || null;
    this.levels = OD.Content.topicsFor(this.age, this.rng, last);
    this._surpriseOff = this.rng.int(0, Math.max(0, this.cfg.surpriseTypes.length - 1));
    this.stars = 0; this.pictures = 0; this.gallery = []; this._prevPics = [];
    this.weather = 0;
    this._emit({ type: 'session', levels: this.levels.slice() });
    this.startLevel(0);
  };
  P._clearRound = function () {
    if (this.lines.length && this.dots.length) {   // the outline left on the board: the next round's sponge wipes it
      var D = this.dots;
      this.ghost = this.lines.filter(function (l) { return l.t > 0.05; }).map(function (l) {
        return { x0: D[l.a].x, y0: D[l.a].y, x1: lerp(D[l.a].x, D[l.b].x, l.t), y1: lerp(D[l.a].y, D[l.b].y, l.t), seed: l.seed };
      });
    }
    this.picture = null; this.st = {}; this.dots = []; this.lines = []; this.pen = -1; this.step = -1;
    this.drag = null; this.retract = null; this._press = null; this.pigeon = null; this.bug = null; this.hintHand = null;
    this._asked = false; this._waitAsk = -1; this._closeWait = -1; this._noProg = 0;
    this.reveal = this._preveal = 0; this.lineAlpha = this._plineAlpha = 1; this.wipe = this._pwipe = 1;
    var p = this.pic; p.x = p._px = 0; p.y = p._py = 0; p.vy = 0; p.rot = p._prot = 0; p.sx = p.sy = p._psx = p._psy = 1; p.wig = p._pwig = 0; p.alpha = p._palpha = 0; p.glow = p._pglow = 0;
  };
  P.startLevel = function (i) {
    if (!this.levels.length) this.levels = OD.Content.topicsFor(this.age);
    this.level = clamp(i | 0, 0, this.levels.length - 1);
    this.topic = this.levels[this.level];
    this.weather = this.level % 4;
    this.round = 0; this.levelStars = 0; this.levelStartTime = this.time;
    this.roundsPerLevel = this.cfg.roundsPerLevel;
    this.cur = null; this.talk = null; this.talkAnswered = null; this.surprise = null;
    var SR = this.cfg.surpriseRounds || [2];
    this._surpriseRound = SR[this.rng.int(0, SR.length - 1)];
    this._clearRound();
    this._relayout(false);
    this._setState('intro'); this.phase = null;
    this._mood('wave', 1.6);
    this._emit({ type: 'level', level: this.level, topic: this.topic, weather: this.weather });
  };

  P._beginRound = function () {
    var cfg = this.cfg, self = this;
    var rr = new OD.RNG((this.rng.next() * 4294967296) >>> 0);
    var ST = cfg.surpriseTypes, sp = ST && ST.length && this.round === this._surpriseRound && this.round > 0 ? ST[(this.level + this._surpriseOff) % ST.length] : null;
    var el = this.time - this.levelStartTime, sb = cfg.shortBudget, short = !!(sb && this.round > 0 && el > sb[Math.min(this.round, sb.length - 1)]);
    var cur = OD.Content.makeRound(this.topic, { age: this.age, lang: this.lang, rng: rr, roundIndex: this.round, surprise: sp, prevPics: this._prevPics.slice(), short: short });
    this._prevPics.push(cur.templateId);
    this._clearRound();
    this.cur = cur; this.surprise = sp;
    this.misses = 0; this.stepMisses = 0; this.streak = 0;
    this.picture = cur.pic;
    cur.pic.parts.forEach(function (q) {
      self.st[q.id] = { id: q.id, color: q.vivid || q.def, colorName: null, t: 1, _pt: 1, ox: q.cx, oy: q.cy, glow: 0, wob: 0, _pwob: 0, sparkle: 0,
        painted: true, done: true, dot: null, dotPop: 0, _pdotPop: 0, dotJig: 0, _pdotJig: 0 };
    });
    var wiping = this.ghost.length > 0, t0 = (wiping ? cfg.wipeTime : 0) + cfg.popStart;
    this.wipe = this._pwipe = wiping ? 0 : 1;
    this.dots = cur.dots.map(function (d) {
      var outline = d.role === 'outline';
      return { id: d.id, x: d.x, y: d.y, role: d.role, order: d.order, step: d.step, label: d.label,
        name: OD.Content.nameOfLabel(d.label),
        state: !outline ? 'gone' : d.id === 0 ? 'pen' : cur.mode === 'seq' ? 'active' : 'future',
        pop: 0, _ppop: 0, pv: 0, popT: 0, popAt: outline ? t0 + d.order * cfg.popStagger : -1, popped: false,
        jig: 0, _pjig: 0, jv: 0, glow: 0, _glowT: 0, alpha: 1, _palpha: 1 };
    });
    this.pen = 0; this.step = 0;
    // no perch the owl can reach from either side without crossing a dot / Coco / the bubble / HUD → the squirrel instead
    if (sp === 'pigeon' && this._owlPerchU(1) == null && this._owlPerchU(-1) == null && ST.indexOf('ladybug') >= 0) { sp = 'ladybug'; this.surprise = cur.surprise = sp; }
    this._enterEnd = t0 + (cur.N - 1) * cfg.popStagger + cfg.enterTail;
    this._pigeonNext = sp === 'pigeon' ? cfg.pigeonAt : -1; this._pigeonPasses = 0;
    this._bugNext = sp === 'ladybug' ? cfg.bugAt : -1;
    this._idleT = 0; this._idleGap = cfg.idleTime; this._idleN = 0;
    this._setState('round'); this._setPhase('enter');
    this._mood('happy', 1.2);
    this._emit({ type: 'round', round: this.round, topic: this.topic, surprise: sp, picId: cur.pic.id, templateId: cur.templateId, name: cur.name,
      alive: cur.pic.alive, mode: cur.mode, dots: cur.N, steps: cur.steps.length, short: cur.short });
    if (wiping) { var C = this.layout.canvas; this._emit({ type: 'wipe', x: C.x, y: C.y + C.h / 2, T: cfg.wipeTime }); }
  };

  /** Step `this.step` is asked: its target becomes active (pick: the speck grows, its decoys pop in). */
  P._ask = function (first) {
    var cfg = this.cfg, s = this.stepInfo, D = this.dots, i;
    this._asked = true; this._waitAsk = -1; this.stepMisses = 0; this._noProg = 0;
    var t = D[s.target];
    if (t.state === 'future') { t.state = 'active'; t.pv += kickFor(cfg.activateKick, cfg.popOmega, cfg.popZeta); }
    for (i = 0; i < s.decoys.length; i++) {
      var d = D[s.decoys[i]];
      d.state = 'decoy'; d.popT = 1;
      var p = this.boardToScreen(d.x, d.y);
      this._emit({ type: 'dotPop', dot: d.id, role: 'decoy', x: p.x, y: p.y });
    }
    this._idleT = 0; this._idleGap = cfg.idleTime; this._idleN = 0;
    this._mood('talk', 1.0);
    var tp = this.boardToScreen(t.x, t.y);
    this._emit({ type: 'ask', promptKey: s.promptKey, params: s.params, mode: this.cur.mode, step: this.step, steps: this.cur.steps.length, first: !!first,
      follow: this.cur.mode === 'seq' && !first, round: this.round, nameKind: s.nameKind, nameValue: s.nameValue, target: s.target, x: tp.x, y: tp.y });
  };

  P._startTalk = function () {
    var rr = new OD.RNG((this.rng.next() * 4294967296) >>> 0);
    this.talk = OD.Content.makeTalk(this.topic, { age: this.age, lang: this.lang, rng: rr });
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
    if (ok) { this.stars += 1; this.levelStars += 1; this._mood('cheer'); } else this._mood(auto ? 'happy' : 'think');
    this.stateTime = 0;
    this._emit({ type: 'talkResult', correct: ok, choiceId: choiceId, answerId: this.talk.answer, auto: !!auto });
    return ok;
  };
  P._levelDone = function () { this._setState('levelDone'); this.phase = null; this._emit({ type: 'levelDone', level: this.level, stars: this.levelStars }); };

  // ---------------------------------------------------------------- input (logical px; ONE active pointer)
  P._touch = function () { this._idleT = 0; this._idleGap = this.cfg.idleTime; };
  /** The dot under (x, y) (screen): first the nearest ACTIVE / DECOY dot within dotHitR + hitPad, else the nearest done /
   *  pen / future dot within dotHitR (board px); `onlyLive` = a drawing finger entering: the target within dotHitR, any
   *  other active / decoy dot only within dragWrongR (its visible disc). */
  P._dotAt = function (x, y, onlyLive) {
    if (!this.dots.length) return null;
    var q = this.screenToBoard(x, y), cfg = this.cfg, best = null, bd = 1e9, i, d, r, s = this.stepInfo, tgt = s ? s.target : -1;
    for (i = 0; i < this.dots.length; i++) {
      d = this.dots[i];
      if (d.state !== 'active' && d.state !== 'decoy') continue;
      var R1 = !onlyLive ? cfg.dotHitR + cfg.hitPad : d.id === tgt ? cfg.dotHitR : cfg.dragWrongR;
      r = hyp(q.x - d.x, q.y - d.y);
      if (r <= R1 && r < bd) { bd = r; best = d; }
    }
    if (best || onlyLive) return best;
    for (i = 0; i < this.dots.length; i++) {
      d = this.dots[i];
      if (d.state !== 'done' && d.state !== 'pen' && d.state !== 'future') continue;
      if (d.pop < 0.3) continue;
      r = hyp(q.x - d.x, q.y - d.y);
      if (r <= cfg.dotHitR && r < bd) { bd = r; best = d; }
    }
    return best;
  };
  P._onBoard = function (x, y) {
    var C = this.layout.canvas, F = this.layout.frame;
    return x >= C.x - F && x <= C.x + C.w + F && y >= C.y - F && y <= C.y + C.h + F;
  };
  /** → 'pigeon' | 'bug' | 'press' | null.  The pigeon and the ladybug react on the press (moving targets), unless an active /
   *  decoy dot is under the finger while the round waits for an answer (a counting child never loses a right tap). */
  P.pointerDown = function (x, y) {
    if (this.state !== 'round' || this._press) return null;
    var live = this.phase === 'draw' ? this._dotAt(x, y) : null;
    var liveDot = !!live && (live.state === 'active' || live.state === 'decoy');
    var bh = this.bugHit();
    if (bh && hyp(x - bh.x, y - bh.y) <= bh.r && !liveDot) { this._tapBug(); return 'bug'; }
    var fh = this.pigeonHit();
    if (fh && hyp(x - fh.x, y - fh.y) <= fh.r && !liveDot) { this._tapPigeon(); return 'pigeon'; }
    var pen = this.phase === 'draw' ? this.penScreen() : null;
    this._press = { x: x, y: y, lx: x, ly: y, t: this.time, maxD: 0, onPen: !!pen && hyp(x - pen.x, y - pen.y) <= pen.r, dead: false };
    return 'press';
  };
  /** Finger moves: a press on the pen dot that travels > dragStartPx becomes a drag (the live line). While drawing, entering
   *  an active / decoy dot resolves like a tap on it (connect → the drag goes on from the new pen dot; wrong → it ends). */
  P.pointerMove = function (x, y) {
    var p = this._press;
    if (!p) return;
    p.maxD = Math.max(p.maxD, hyp(x - p.x, y - p.y)); p.lx = x; p.ly = y;
    if (p.dead) return;
    if (!this.drag) {
      if (!(p.onPen && p.maxD > this.cfg.dragStartPx && this.state === 'round' && this.phase === 'draw' && this.pen >= 0)) return;
      this._snapLines();
      this.drag = { from: this.pen, x: x, y: y };
      this.retract = null;
      this._touch();
      this._emit({ type: 'dragStart', from: this.pen, x: x, y: y });
    }
    var D = this.drag;
    D.x = x; D.y = y; D.from = this.pen;
    if (this.state !== 'round' || this.phase !== 'draw' || this.pen < 0) { this.drag = null; p.dead = true; return; }
    if (!this._asked) return;   // pick mode between asks: the live line waits for the next question
    var d = this._dotAt(x, y, true);
    if (!d || d.id === this.pen) return;
    this._snapLines();
    var res = this._tapDot(d, x, y, true);
    if (res === 'connect') {
      D.from = this.pen;
      if (this._closeWait >= 0) { this.drag = null; p.dead = true; }   // the shape is complete
    } else if (res === 'wrong') {
      this.retract = { from: this.pen, x: x, y: y, t: 1, _pt: 1 };
      this.drag = null; p.dead = true;
    }
  };
  /** → 'connect' | 'wrong' | 'notYet' | 'already' | 'pokeCoco' | 'assist' | 'dragCancel' | 'drag' | null */
  P.pointerUp = function (x, y) {
    var p = this._press;
    if (!p) return null;
    if (x === undefined) { x = p.lx; y = p.ly; }
    if (this.drag && !p.dead) this.pointerMove(x, y);
    this._press = null;
    if (this.state !== 'round') { this.drag = null; return null; }
    if (this.drag) {
      var D = this.drag, pen = this.penScreen();
      this.drag = null;
      if (pen && hyp(x - pen.x, y - pen.y) <= this.cfg.dotHitR * this.layout.canvas.s) return 'drag';   // lifted on the pen dot
      this.retract = { from: D.from, x: D.x, y: D.y, t: 1, _pt: 1 };
      this._touch();
      this._emit({ type: 'dragCancel', x: x, y: y });
      this._noProgress();
      return 'dragCancel';
    }
    if (p.dead) return null;
    var mv = Math.max(p.maxD, hyp(x - p.x, y - p.y)), live = this.phase === 'draw' && this._asked && this._closeWait < 0;
    if (mv < this._tapMove()) {
      if (this.time - p.t <= this.cfg.tapTime) return this.tap(p.x, p.y);
      // a still press on a live (active / decoy) dot is a tap however long it was held (3-year-olds press and hold)
      if (live) { var d0 = this._dotAt(p.x, p.y); if (d0 && (d0.state === 'active' || d0.state === 'decoy')) return this.tap(p.x, p.y); }
      this._soft(p.x, p.y, 'hold');
      return null;
    }
    if (live) {
      // a sweep that STARTS on the asked dot (drawn backwards to the pen, or anywhere): the child touched the right dot
      var s = this.stepInfo, t = s ? this.dots[s.target] : null, q = this.screenToBoard(p.x, p.y);
      if (t && t.state === 'active' && hyp(q.x - t.x, q.y - t.y) <= this.cfg.dotHitR) {
        this._snapLines(); this._touch();
        var tp = this.boardToScreen(t.x, t.y);
        return this._tapDot(t, tp.x, tp.y, false);
      }
      // a sweep that did not start on the pen but ends on an active / decoy dot counts as a tap there (generous)
      if (this._dotAt(x, y, true)) return this.tap(x, y);
    }
    // a stroke that did not start on the pen and ended off the dots: not a mistake, but it counts toward the 2-miss hint
    // (and it is activity: no idle nudge); main says "Start at the glowing dot!" once per round
    this._soft(p.x, p.y, 'drag', live);
    if (live) this._noProgress();
    return null;
  };
  /** A press that was not a tap (held > tapTime or swept off the dots): a tiny jig of the dot under it, event 'soft'. */
  P._soft = function (x, y, kind, offPen) {
    this._touch();   // any finger activity resets the idle timer
    var d = this.phase === 'draw' ? this._dotAt(x, y) : null, ev = { type: 'soft', kind: kind, dot: null, x: x, y: y, offPen: !!offPen };
    if (d) { d.jv += kickFor(this.cfg.softJig, this.cfg.jigOmega, this.cfg.jigZeta); ev.dot = d.id; }
    this._emit(ev);
  };
  /** touchcancel / pause / rotation: the finger is gone — no event, the live line shrinks back. */
  P.cancelDrag = function () {
    if (this.drag) this.retract = { from: this.drag.from, x: this.drag.x, y: this.drag.y, t: 1, _pt: 1 };
    this.drag = null; this._press = null;
  };
  /** Lines still growing finish now (a new connect must not wait for the chalk). */
  P._snapLines = function () { for (var i = 0; i < this.lines.length; i++) if (!this.lines[i].done) { this.lines[i].u = 1; this._stepLine(this.lines[i], 0); } };
  /** One tap at (x, y) (logical px), already classified as a tap. */
  P.tap = function (x, y) {
    if (this.state !== 'round') return null;
    var nb = this._cocoBox();
    var onCoco = x >= nb.x && x <= nb.x + nb.w && y >= nb.y && y <= nb.y + nb.h;
    var open = this.phase === 'draw' && this._asked && this._closeWait < 0;
    if (!open) return onCoco ? this._pokeCoco() : null;
    this._snapLines();
    var d = this._dotAt(x, y);
    var onBoard = this._onBoard(x, y);
    if (!d && onCoco) return this._pokeCoco();
    if (this._noProg >= this._assistAfter() && (!d || d.id !== this.stepInfo.target) && (d || onBoard || !onCoco)) return this._assist(x, y);
    if (d) return this._tapDot(d, x, y, false);
    // the empty board / the sidewalk (the HUD and bubble never reach the world): no mistake, no star lost, but it counts
    // as a tap without progress toward the hint and the assist (a child who never touches a dot still finishes)
    this._touch();
    this._noProgress();
    return null;
  };
  P._assistAfter = function () { return this.age <= this.cfg.assistMaxAge ? this.cfg.assistAfter : this.cfg.assistAfterOld; };
  /** A tap that made no progress (wrong / notYet / empty board / sidewalk / dragCancel): the 2nd one shows a hint. */
  P._noProgress = function () { this._noProg++; if (this._noProg >= this.cfg.hintAfterMisses) this._autoHint(false); };
  /** After many taps without progress in one step, the next tap connects the right dot — Coco guides the chalk (event
   *  'assist'). Misses already made still count for the stars. */
  P._assist = function (x, y) {
    var s = this.stepInfo;
    if (!s) return null;
    this._noProg = 0;
    var t = this.dots[s.target], p = this.boardToScreen(t.x, t.y);
    this._emit({ type: 'assist', dot: t.id, x: x, y: y, tx: p.x, ty: p.y });
    this._tapDot(t, p.x, p.y, false);
    return 'assist';
  };
  P._pokeCoco = function () {
    var a = this.prompt(), N = this.layout.coco;
    if (!a) return null;
    this._touch();
    this._mood('talk', 1.0);
    this._emit({ type: 'pokeCoco', promptKey: a.promptKey, params: a.params, mode: a.mode, step: a.step, follow: !!a.follow, x: N.x, y: N.y - 0.7 * N.h });
    return 'pokeCoco';
  };
  /** A tap (or a drag entering) on dot d. */
  P._tapDot = function (d, X, Y, byDrag) {
    var s = this.stepInfo, cfg = this.cfg;
    if (!s) return null;
    var want = { nameKind: s.nameKind, nameValue: s.nameValue, dot: s.target };
    if (d.id === s.target) return this._connect(d, byDrag);
    if (d.state === 'decoy' || d.state === 'active') {   // pick: a decoy of this step; seq: a number / letter out of order
      this.misses++; this.stepMisses++; this.streak++; this._touch();
      d.jv += kickFor(cfg.wrongJig, cfg.jigOmega, cfg.jigZeta) * (this._crng.chance(0.5) ? 1 : -1);
      this._mood('oops');
      var got = OD.Content.nameOfLabel(d.label);
      this._emit({ type: 'wrong', kind: 'dot', dot: d.id, label: d.label, got: got, want: want, streak: this.streak, misses: this.misses, byDrag: !!byDrag, x: X, y: Y });
      this._noProgress();
      return 'wrong';
    }
    if (d.state === 'future') {
      d.jv += kickFor(cfg.notYetJig, cfg.jigOmega, cfg.jigZeta);
      this._touch();
      this._emit({ type: 'notYet', dot: d.id, want: want, x: X, y: Y });
      this._noProgress();
      return 'notYet';
    }
    this._touch();   // done / pen
    this._emit({ type: 'already', dot: d.id, pen: d.state === 'pen', x: X, y: Y });
    return 'already';
  };
  /** The right dot: the pen moves there at once (logically); the chalk line grows from the old pen dot. */
  P._connect = function (d, byDrag) {
    var cfg = this.cfg, s = this.stepInfo, D = this.dots, i, from = this.pen;
    var nStep = this.step, last = nStep >= this.cur.steps.length - 1;
    D[from].state = 'done';
    d.state = 'pen'; d._glowT = 0;
    d.jv += kickFor(cfg.connectJig, cfg.jigOmega, cfg.jigZeta);
    this.pen = d.id;
    this.lines.push({ a: from, b: d.id, t: byDrag ? cfg.dragLineT0 : 0, _pt: byDrag ? cfg.dragLineT0 : 0, u: 0, t0: byDrag ? cfg.dragLineT0 : 0,
      T: cfg.lineTime, seed: this._crng.int(1, 1e9), kind: byDrag ? 'drag' : 'tap', done: false });
    this.streak = 0; this._noProg = 0; this._touch();
    if (this.hintHand) this.hintHand = null;
    for (i = 0; i < s.decoys.length; i++) {   // the decoys puff away
      var q = D[s.decoys[i]];
      if (q.state === 'gone') continue;
      q.state = 'gone'; q.popT = 0; q._glowT = 0;
      var qp = this.boardToScreen(q.x, q.y);
      this._emit({ type: 'dust', x: qp.x, y: qp.y, n: cfg.dustDecoy, kind: 'decoy', dot: q.id });
    }
    var p = this.boardToScreen(d.x, d.y), n = this.lines.filter(function (l) { return l.kind !== 'close'; }).length;
    this._mood('paint');
    this._emit({ type: 'connect', dot: d.id, label: d.label, nameKind: s.nameKind, nameValue: s.nameValue, n: n, total: this.cur.N, step: nStep,
      mode: this.cur.mode, x: p.x, y: p.y, byDrag: !!byDrag, last: last });
    this._emit({ type: 'stepDone', step: nStep, steps: this.cur.steps.length, last: last });
    this.step++;
    if (last) { this._asked = false; this._closeWait = cfg.closeGap; }
    else if (this.cur.mode === 'seq') this._ask(false);
    else { this._asked = false; this._waitAsk = cfg.askGap; }
    return 'connect';
  };

  /** Tap on the pigeon: a happy coo, a loop-the-loop (radius kept below the bubble / HUD), then it zooms off rising. */
  P._tapPigeon = function () {
    var f = this.pigeon;
    f.flare = 0;
    this._touch();
    this._owlHappyStart(f);
    this._emit({ type: 'pigeonTap', x: f.x, y: f.y, dir: f.dir });
  };
  /** Tap on the squirrel: a crouch, then a jump arc with one forward somersault (as high as the room under the bubble / HUD
   *  allows, bugJumpMin–bugJumpH px), landing a little further along the dowel with a soft squash. With no room above (the
   *  bubble sits right over the banner in landscape) it grips the dowel and swings one full circle round it instead (a
   *  gymnast's giant swing: down in front of the banner, fastest at the bottom, back up on top). */
  P._tapBug = function () {
    var b = this.bug, cfg = this.cfg, R = cfg.bugLoopDrift;
    this._touch();
    b.taps++;
    var keepTop = this._keepTop(b.x - R - 40, b.x + R + 40), room = b.y - 0.5 * b.size - 12 - keepTop;
    b.vs = room >= cfg.bugJumpMin ? 1 : -1;   // −1: no room under the bubble / HUD (landscape) → a giant swing round the dowel
    b.jh = b.vs > 0 ? clamp(room, cfg.bugJumpMin, cfg.bugJumpH) : 2 * cfg.bugSwingR * b.size;
    var L = this.layout.rail, len = Math.max(1, L.x1 - L.x0);
    b.drift = clamp(b.dir * cfg.bugLoopDrift, -b.u * len, (1 - b.u) * len);
    b.state = 'fly'; b.lt = 0; b.sit = false; b.tail = 0; b.look = 0; b.heading = b.dir;
    this._emit({ type: 'bugTap', x: b.x, y: b.y, taps: b.taps, dir: b.dir });
  };

  // ---------------------------------------------------------------- help
  P.resetNudges = function () {
    this._idleT = 0; this._idleGap = this.cfg.idleTime; this._idleN = 0;
    this._talkAskT = 0; this._talkAsks = 0;
    if (this.talk) this.talk.glowAnswer = false;
  };
  P._glowing = function () { for (var i = 0; i < this.dots.length; i++) if (this.dots[i]._glowT > 0) return true; return false; };
  P._autoHint = function (fromIdle) {
    if (this._glowing() || this.time - this._lastHintT < this.cfg.hintCooldown) return null;
    return this._doHint(fromIdle);
  };
  P._doHint = function (fromIdle) {
    var s = this.stepInfo, cfg = this.cfg;
    if (!s || !this._asked) return null;
    var t = this.dots[s.target];
    t._glowT = cfg.hintTime;
    this.hintHand = { target: 'dot', id: t.id, x: 0, y: 0, x0: 0, y0: 0, px: 0, py: 0, t: 0, press: 0, alpha: 0, time: 0, T: cfg.hintTime };
    this._hintGeo();
    this.hintHand.x = this.hintHand.px; this.hintHand.y = this.hintHand.py;
    this._lastHintT = this.time;
    this._mood('point', cfg.hintTime);
    var ev = { type: 'hint', target: 'dot', id: t.id, dot: t.id, x: this.hintHand.x0, y: this.hintHand.y0, want: { nameKind: s.nameKind, nameValue: s.nameValue } };
    if (fromIdle) ev.idle = true;
    this._emit(ev);
    return { target: 'dot', id: t.id };
  };
  /** Manual hint (e.g. a tap on the bubble): the right dot glows + the ghost hand. → {target 'dot', id} | null */
  P.hint = function () {
    if (!this.interactive) return null;
    if (this.hintHand) return { target: 'dot', id: this.hintHand.id };
    return this._doHint(false);
  };
  P._hintGeo = function () {
    var H = this.hintHand;
    if (!H) return;
    var t = this.dotScreen(H.id), p = this.penScreen() || t;
    if (!t) { this.hintHand = null; return; }
    H.x0 = t.x; H.y0 = t.y; H.px = p.x; H.py = p.y;
  };
  /** The ghost hand slides from the pen dot to the target (like drawing), presses there, lifts; repeats every hintCycle. */
  P._stepHint = function (h) {
    var H = this.hintHand, cfg = this.cfg;
    if (!H) return;
    H.time += h;
    if (H.time >= H.T || this.phase !== 'draw') { this.hintHand = null; return; }
    this._hintGeo();
    var u = (H.time % cfg.hintCycle) / cfg.hintCycle, m = smooth(u / 0.5), press = Math.sin(Math.PI * clamp((u - 0.5) / 0.3, 0, 1));
    H.t = u;
    H.x = lerp(H.px, H.x0, m); H.y = lerp(H.py, H.y0, m) + 4 * press - 8 * (1 - press) * (u >= 0.5 ? 1 : 0);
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
    var i, pc = this.pic, C = this.chalk;
    pc._px = pc.x; pc._py = pc.y; pc._prot = pc.rot; pc._psx = pc.sx; pc._psy = pc.sy; pc._pwig = pc.wig; pc._palpha = pc.alpha; pc._pglow = pc.glow;
    C._px = C.x; C._py = C.y; C._pangle = C.angle; C._ppress = C.press;
    this._psway = this.sway;
    this._pwipe = this.wipe; this._preveal = this.reveal; this._plineAlpha = this.lineAlpha;
    for (i = 0; i < this.dots.length; i++) { var d = this.dots[i]; d._ppop = d.pop; d._pjig = d.jig; d._palpha = d.alpha; }
    for (i = 0; i < this.lines.length; i++) this.lines[i]._pt = this.lines[i].t;
    if (this.retract) this.retract._pt = this.retract.t;
    if (this.pigeon) { var f = this.pigeon; f._px = f.x; f._py = f.y; f._pwig = f.wig; f._pflap = f.flap; f._prot = f.rot; }
    if (this.bug) { var b = this.bug; b._px = b.x; b._py = b.y; b._prot = b.rot; b._pwing = b.wing; b._psq = b.sq; }
  };
  P._step = function (h) {
    var cfg = this.cfg;
    this._twins();
    this.time += h; this.stateTime += h; this.phaseTime += h;
    switch (this.state) {
      case 'intro': if (this.stateTime >= cfg.introTime) this._beginRound(); break;
      case 'round': this._stepRound(h); break;
      case 'roundDone': if (this.stateTime >= cfg.clearTime) this._nextRound(); break;
      case 'talk':
        if (this.talkAnswered) { if (this.stateTime >= cfg.talkAfterAnswer) this._levelDone(); break; }
        this._talkAskT += h;
        if (this._talkAsks < cfg.talkMaxAsks && this._talkAskT >= cfg.talkAskTime - 1e-9) {
          this._talkAskT = 0; this._talkAsks++;
          if (this._talkAsks >= cfg.talkGlowAfterAsks) this.talk.glowAnswer = true;
          this._emit({ type: 'talkAsk', talk: this.talk, n: this._talkAsks, glowAnswer: this.talk.glowAnswer });
        } else if (this._talkAsks >= cfg.talkMaxAsks && this._talkAskT >= cfg.talkGiveUp - 1e-9) this.talkAnswer(this.talk.answer, true);   // Coco answers himself
        break;
      case 'levelDone':
        if (this.stateTime >= cfg.levelDoneTime) {
          if (this.level < this.levels.length - 1) this.startLevel(this.level + 1);
          else {
            this._setState('sessionDone'); this.phase = null;
            this.lastTopics = this.levels.slice();
            this._emit({ type: 'sessionDone', stars: this.stars, pictures: this.pictures, gallery: this.gallery.slice() });
          }
        }
        break;
    }
    if (this.state === 'round' || this.state === 'roundDone') {
      this._stepDots(h); this._stepLines(h); this._stepSurprises(h); this._stepHint(h);
      if (this.retract) { this.retract.t -= h / 0.18; if (this.retract.t <= 0) this.retract = null; }
    }
    if (this.state === 'intro' && this.ghost.length) this.lineAlpha = cfg.lineAlphaEnd;
    var gT = this.state === 'round' && (this.phase === 'close' || this.phase === 'reveal' || (this.phase === 'alive' && this.phaseTime < 0.6)) ? 1 : 0;
    this.canvasGlow += (gT - this.canvasGlow) * Math.min(1, h * 5);
    this._stepChalk(h);
    this._stepSway(h);
    this._stepCoco(h);
  };

  P._stepRound = function (h) {
    var cfg = this.cfg, pc = this.pic;
    switch (this.phase) {
      case 'enter': {
        if (this.wipe < 1) {
          this.wipe = clamp(this.phaseTime / cfg.wipeTime, 0, 1);
          if (this.wipe >= 1) this.ghost = [];
        }
        this.lineAlpha = this.ghost.length ? cfg.lineAlphaEnd : 1;
        for (var i = 0; i < this.dots.length; i++) {
          var d = this.dots[i];
          if (d.popAt >= 0 && !d.popped && this.phaseTime >= d.popAt) {
            d.popped = true; d.popT = 1;
            var p = this.boardToScreen(d.x, d.y);
            this._emit({ type: 'dotPop', dot: d.id, role: d.role, order: d.order, x: p.x, y: p.y });
          }
        }
        if (this.phaseTime >= this._enterEnd) {
          this.wipe = 1; this.ghost = []; this.lineAlpha = 1;
          for (i = 0; i < this.dots.length; i++) if (this.dots[i].popAt >= 0) this.dots[i].popT = 1;
          this._setPhase('draw'); this.step = 0;
          this._ask(true);
        }
        break;
      }
      case 'draw': {
        if (!this._asked && this._waitAsk >= 0) {
          this._waitAsk -= h;
          if (this._waitAsk <= 0 && !this._growing()) this._ask(false);
        }
        if (this._closeWait >= 0 && !this._growing()) {
          this._closeWait -= h;
          if (this._closeWait <= 0) this._startClose();
          break;
        }
        if (this.interactive && !this._press) {
          this._idleT += h;
          if (this._idleT >= this._idleGap - 1e-9) {
            this._idleT = 0; this._idleGap = Math.min(cfg.idleMax, this._idleGap * cfg.idleBackoff); this._idleN++;
            this._mood('think');
            var a = this.prompt();
            this._emit({ type: 'idle', n: this._idleN, promptKey: a.promptKey, params: a.params, mode: a.mode, step: a.step, follow: !!a.follow });
            if (this._idleN >= cfg.idleHintFrom) this._autoHint(true);
          }
        }
        break;
      }
      case 'close':
        if (!this._growing()) this._startReveal();
        break;
      case 'reveal': {
        var u = smooth(this.phaseTime / cfg.revealTime);
        this.reveal = u;
        this.lineAlpha = lerp(1, cfg.lineAlphaEnd, u);
        pc.alpha = 1;
        if (this.phaseTime >= cfg.revealTime) { this.reveal = 1; this.lineAlpha = cfg.lineAlphaEnd; this._startAlive(); }
        break;
      }
      case 'alive':
        this._stepAlive(h);
        if (this.phaseTime >= cfg.aliveTime) {
          var st = this._starsFor(this.misses);
          this.roundStars = st; this.stars += st; this.levelStars += st; this.pictures++;
          this.gallery.push({ picId: this.picture.id, templateId: this.cur.templateId, name: this.cur.name, alive: this.picture.alive, stars: st });
          this._emit({ type: 'roundDone', round: this.round, stars: st, misses: this.misses });
          this._setState('roundDone'); this.phase = 'clear'; this.phaseTime = 0;
          this._press = null; this.hintHand = null; this.drag = null;
        }
        break;
    }
    if (this.phase !== 'alive' && this.phase !== 'clear' && this.state === 'round') {
      pc.x = 0; pc.y = 0; pc.rot = 0; pc.sx = pc.sy = 1; pc.wig = 0; pc.glow = 0;
      pc.alpha = this.phase === 'reveal' ? 1 : 0;
    }
  };
  P._startClose = function () {
    this._closeWait = -1;
    this.drag = null; this.hintHand = null;
    if (this._press) this._press.dead = true;
    this.lines.push({ a: this.pen, b: 0, t: 0, _pt: 0, u: 0, t0: 0, T: this.cfg.closeTime, seed: this._crng.int(1, 1e9), kind: 'close', done: false });
    this._setPhase('close');
    this._mood('think', this.cfg.closeTime + 0.4);
    var a = this.dotScreen(this.pen), b = this.dotScreen(0);
    this._emit({ type: 'close', from: this.pen, x: a.x, y: a.y, tx: b.x, ty: b.y, T: this.cfg.closeTime });
  };
  P._startReveal = function () {
    var D = this.dots, C = this.layout.canvas;
    if (this.pen >= 0) D[this.pen].state = 'done';
    D[0].state = 'done';
    this.pen = -1;
    this._setPhase('reveal');
    this._mood('cheer', this.cfg.revealTime + 0.4);
    this._emit({ type: 'reveal', name: this.cur.name, templateId: this.cur.templateId, picId: this.picture.id, x: C.x + C.w / 2, y: C.y + C.h / 2, T: this.cfg.revealTime });
    this._emit({ type: 'dust', x: C.x + C.w / 2, y: C.y + C.h / 2, n: this.cfg.dustReveal, kind: 'reveal', w: C.w, h: C.h });
  };
  P._starsFor = function (m) { return m <= 0 ? 3 : m === 1 ? 2 : 1; };
  P._nextRound = function () {
    var cfg = this.cfg;
    this._clearRound(); this.cur = null;
    this.round++;
    var el = this.time - this.levelStartTime, long = this.round >= cfg.chapterMinRounds && el > cfg.chapterTimeLimit;
    if (this.round < this.roundsPerLevel && !long) this._beginRound();
    else { if (this.round < this.roundsPerLevel) this.roundsPerLevel = this.round; this._startTalk(); }
  };

  // ---------------------------------------------------------------- dots + lines
  P._stepDots = function (h) {
    var cfg = this.cfg, reveal = this.phase === 'reveal' || this.phase === 'alive' || this.phase === 'clear';
    for (var i = 0; i < this.dots.length; i++) {
      var d = this.dots[i];
      if (d.pop !== d.popT || d.pv) {
        spring(d, 'pop', 'pv', d.popT, cfg.popOmega, cfg.popZeta, h);
        if (d.popT === 0 && d.pop <= 0) { d.pop = 0; d.pv = 0; }
        if (Math.abs(d.pop - d.popT) < 1e-4 && Math.abs(d.pv) < 1e-3) { d.pop = d.popT; d.pv = 0; }
      }
      if (d.jig || d.jv) {
        spring(d, 'jig', 'jv', 0, cfg.jigOmega, cfg.jigZeta, h);
        if (Math.abs(d.jig) < 1e-4 && Math.abs(d.jv) < 1e-3) { d.jig = 0; d.jv = 0; }
      }
      if (d._glowT > 0) d._glowT = Math.max(0, d._glowT - h);
      var gT = d._glowT > 0 ? 1 : 0;
      d.glow += (gT - d.glow) * Math.min(1, h * (gT > d.glow ? 6 : 3));
      d.alpha = reveal ? this.lineAlpha : 1;
    }
  };
  P._stepLine = function (l, h) {
    if (l.done) return;
    l.u = Math.min(1, l.u + h / l.T);
    l.t = l.t0 + (1 - l.t0) * dartEase(l.u, this.cfg.zipLineEase);   // Zip's dart: fast start, braking into the pebble
    if (l.u >= 1) {
      l.t = 1; l.done = true;
      var p = this.dotScreen(l.b), cfg = this.cfg, close = l.kind === 'close';
      var A = this.dots[l.a], B = this.dots[l.b];
      if (A && B) {
        var dx = B.x - A.x, dy = B.y - A.y, dl = hyp(dx, dy) || 1, K = this.chalk;
        this._kickSway(close ? cfg.swayClose : cfg.swayLine, dx || 1);   // the thread tugs the banner the way it went
        if (K.state === 'line' && h > 0) this._zipKick(K, dx / dl, dy / dl, cfg.chalkRestOmega, cfg.chalkRestZeta);   // the brake: a small overshoot
      }
      this._emit({ type: 'lineDone', a: l.a, b: l.b, close: close, x: p.x, y: p.y });
      this._emit({ type: 'dust', x: p.x, y: p.y, n: close ? cfg.dustClose : cfg.dustLine, kind: close ? 'close' : 'line' });
    }
  };
  P._stepLines = function (h) { for (var i = 0; i < this.lines.length; i++) this._stepLine(this.lines[i], h); };

  // ---------------------------------------------------------------- Zip the dragonfly (w.chalk)
  /** Zip's target now → {x, y, state, w, z} (+ line: {l, ax, ay, bx, by}). Rest = a figure-8 hover over the pen pebble. */
  P._chalkTarget = function () {
    var cfg = this.cfg, L = this.layout, i;
    if (this.state === 'round' && (this.phase === 'draw' || this.phase === 'close' || this.phase === 'enter')) {
      for (i = this.lines.length - 1; i >= 0; i--) {
        var l = this.lines[i];
        if (!l.done) {
          var a = this.dots[l.a], b = this.dots[l.b], p = this.boardToScreen(lerp(a.x, b.x, l.t), lerp(a.y, b.y, l.t));
          var pa = this.boardToScreen(a.x, a.y), pb = this.boardToScreen(b.x, b.y);
          return { x: p.x, y: p.y, state: 'line', w: cfg.chalkLineOmega, z: cfg.chalkLineZeta, l: l, ax: pa.x, ay: pa.y, bx: pb.x, by: pb.y };
        }
      }
      if (this.drag) return { x: this.drag.x, y: this.drag.y, state: 'drag', w: cfg.chalkDragOmega, z: cfg.chalkDragZeta };
      var pen = this.dots[this.pen];
      if (pen && pen.pop > 0.2) {
        var q = this.boardToScreen(pen.x, pen.y), ph = TAU * this.time / cfg.glimHoverPeriod;
        return { x: q.x + cfg.glimHoverX * Math.sin(ph), y: q.y - cfg.glimHoverLift + cfg.glimHoverY * Math.sin(2 * ph), state: 'rest',
          w: cfg.chalkRestOmega, z: cfg.chalkRestZeta };
      }
    }
    return { x: L.brush.x, y: L.brush.y - 2.5 * Math.sin(TAU * 0.45 * this.time), state: 'home', w: cfg.chalkHomeOmega, z: cfg.chalkHomeZeta };
  };
  P._chalkSnap = function () {
    var T = this._chalkTarget(), C = this.chalk;
    C.x = C._px = T.x; C.y = C._py = T.y; C.vx = C.vy = 0; C.state = T.state; C.angle = C._pangle = this.cfg.chalkRestAngle; C.av = 0;
    C.fl = null; C._side = T.state === 'home'; C._jx = C._jy = 0;
    C._line = null; C._ox = C._oy = 0; C._hx = C._hy = 0; C._hopT = -1; C._hopN = C._hopN || 0; C._hopWait = this._zipHopGap(); C.hop = 0; C.dart = 0;
  };
  /** The wait before Zip's next side hop: zipHopEvery[0..1] s, from a hash of the hop count (deterministic, no rng draw). */
  P._zipHopGap = function () {
    var r = this.cfg.zipHopEvery, n = (this.chalk._hopN || 0) + 1, f = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
    return lerp(r[0], r[1], f - Math.floor(f));
  };
  /** The dart's easing: fast start, braking to a stop (1 − (1 − u)^k). */
  function dartEase(u, k) { u = clamp(u, 0, 1); return 1 - Math.pow(1 - u, k || 3); }
  /** A dart between Coco's paw and the tile wall: a nearly straight dash from where Zip is to the LIVE target with a slight
   *  lift arc (zipDartLiftK × distance, 24–48 px, never above y = 20); progress s = dartEase(u). */
  P._glimArc = function (fl, T, s) {
    var x0 = fl.x0, y0 = fl.y0, x1 = T.x, y1 = T.y, cfg = this.cfg, D = hyp(x1 - x0, y1 - y0);
    var lift = clamp(cfg.zipDartLiftK * D, cfg.zipDartLiftMin, cfg.zipDartLiftMax) * Math.sin(Math.PI * clamp(s, 0, 1));
    return { x: lerp(x0, x1, s), y: Math.max(Math.min(20, lerp(y0, y1, s)), lerp(y0, y1, s) - lift) };
  };
  /** Velocity that makes the (ω, ζ) spring overshoot its target by zipOvershoot px along (dx, dy): the dart's brake. */
  P._zipKick = function (C, dx, dy, w, z) {
    var d = hyp(dx, dy); if (d < 1e-6) return;
    var k = kickFor(this.cfg.zipOvershoot, w, z) / d;
    C.vx += dx * k; C.vy += dy * k;
  };
  P._stepChalk = function (h) {
    var C = this.chalk, cfg = this.cfg, T = this._chalkTarget(), side = T.state === 'home', ox = C.x - C._jx, oy = C.y - C._jy;
    C.x -= C._jx; C.y -= C._jy;   // the buzz jitter + side hop are cosmetic: take them off before the physics
    if (C._side === undefined) C._side = side;
    if (side !== C._side) {   // paw ↔ tile wall: dart there (a short hop just springs)
      C._side = side;
      var D = hyp(T.x - C.x, T.y - C.y);
      C.fl = D > 30 ? { x0: C.x, y0: C.y, t: 0, T: clamp(cfg.glimFlyMin + D * cfg.glimFlyPerPx, cfg.glimFlyMin, cfg.glimFlyMax) } : null;
    }
    if (C.fl && !side && T.state !== 'rest') C.fl = null;   // a line / a drag started: the stream dart takes over at once
    if (T.state !== 'line') C._line = null;
    if (C.fl) {
      var fl = C.fl;
      fl.t += h;
      var u = clamp(fl.t / fl.T, 0, 1), q = this._glimArc(fl, T, dartEase(u, 3));
      C.x = q.x; C.y = q.y; C.vx = (C.x - ox) / h; C.vy = (C.y - oy) / h;
      C.state = 'fly';
      if (u >= 1) {   // braked to a stop on the target: a small overshoot past it, then the spring settles
        C.fl = null; C.vx = C.vy = 0; C.state = T.state;
        this._zipKick(C, T.x - fl.x0, T.y - fl.y0, T.w, T.z);
      }
    } else if (T.state === 'line') {   // the stream dart: Zip's head IS the growing tip (+ a slight lift arc), the stream behind
      var l = T.l, lx = T.bx - T.ax, ly = T.by - T.ay, len = hyp(lx, ly);
      var e = l.t0 < 1 ? clamp((l.t - l.t0) / (1 - l.t0), 0, 1) : 1;
      var lift = Math.min(cfg.zipLineLiftMax, cfg.zipLineLift * len) * Math.sin(Math.PI * e);
      var bx = T.x, by = T.y - lift;
      if (C._line !== l) {   // from wherever Zip was (a hover, the finger): the offset from the stream's START fades out
        C._line = l; C._ox = C.x - lerp(T.ax, T.bx, l.t0); C._oy = C.y - lerp(T.ay, T.by, l.t0);
      }
      var fade = Math.pow(1 - clamp(l.u, 0, 1), 2);
      C.x = bx + C._ox * fade; C.y = by + C._oy * fade;
      C.vx = (C.x - ox) / h; C.vy = (C.y - oy) / h;
      C.state = 'line';
    } else {
      C.state = T.state;
      spring(C, 'x', 'vx', T.x, T.w, T.z, h);
      spring(C, 'y', 'vy', T.y, T.w, T.z, h);
    }
    // the side hop (rest only): every zipHopEvery s a tiny quick dart to the other side of the hover (± zipHopX)
    var rest = C.state === 'rest';
    if (rest) {
      if (C._hopT < 0) {
        C._hopWait -= h;
        if (C._hopWait <= 0) { C._hopT = 0; C._hopFrom = C._hx; C._hopTo = (C._hx > 0 ? -1 : 1) * cfg.zipHopX; }
      }
      if (C._hopT >= 0) {
        C._hopT += h;
        var v = clamp(C._hopT / cfg.zipHopTime, 0, 1);
        C._hx = lerp(C._hopFrom, C._hopTo, dartEase(v, 3)); C._hy = -cfg.zipHopLift * Math.sin(Math.PI * v);
        C.hop = Math.sin(Math.PI * v);
        if (v >= 1) { C._hopT = -1; C._hy = 0; C.hop = 0; C._hopN = (C._hopN || 0) + 1; C._hopWait = this._zipHopGap(); }
      }
    } else {
      var k2 = Math.min(1, h * 12);
      C._hx -= C._hx * k2; C._hy -= C._hy * k2; C._hopT = -1; C.hop = 0;
      C._hopWait = this._zipHopGap();   // a fresh 2.5–4 s wait once it hovers again
    }
    // bank INTO the travel (a flyer leans forward), springy so it rocks back a little when it stops; a slight rock while
    // hovering (with the figure-8's sideways drift) and a lean into each side hop
    var tilt = clamp(C.vx * cfg.chalkTilt, -cfg.chalkTiltMax, cfg.chalkTiltMax);
    if (rest) {
      tilt += cfg.zipHoverTilt * Math.cos(TAU * this.time / cfg.glimHoverPeriod);
      if (C._hopT >= 0) tilt += (C._hopTo > C._hopFrom ? 1 : -1) * cfg.zipHopTilt * C.hop;
    }
    spring(C, 'angle', 'av', cfg.chalkRestAngle + tilt, cfg.chalkSwingOmega, cfg.chalkSwingZeta, h);
    var pT = C.state === 'line' || C.state === 'drag' ? 1 : 0;
    C.press += (pT - C.press) * Math.min(1, h * cfg.chalkPressRate);
    C.dart = clamp(hyp(C.vx, C.vy) / 1500, 0, 1);   // 0..1 how fast Zip darts now (render may blur / stretch the wings)
    // a tiny wing-buzz jitter while hovering (two incommensurate sines: deterministic, never a pattern) + the side hop
    var j = rest ? cfg.glimBuzz : 0, t = this.time;
    C._jx = j * Math.sin(TAU * 23.3 * t) * Math.sin(TAU * 1.7 * t + 0.4) + C._hx;
    C._jy = j * Math.sin(TAU * 29.1 * t + 1.1) * Math.cos(TAU * 1.3 * t) + C._hy;
    C.x += C._jx; C.y += C._jy;
  };

  // ---------------------------------------------------------------- alive: the picture comes off the board
  var ALIVE = { drive: 'drive', hop: 'hop', fly: 'fly', float: 'float', glow: 'glow', swim: 'drive', scuttle: 'hop', bob: 'fly', sail: 'glow' };
  World.ALIVE_KINDS = ['drive', 'hop', 'fly', 'float', 'glow'];
  World.aliveKind = function (k) { return ALIVE[k] || 'drive'; };
  /** The lowest bottom edge of the keep-out boxes in the top half (bubble, HUD, hudKeep) that overlap [x0, x1]. */
  P._keepTop = function (x0, x1) {
    var L = this.layout, top = -1e9;
    for (var i = 0; i < L.keep.length; i++) { var K = L.keep[i]; if (K.y + K.h < L.H / 2 && x1 > K.x && x0 < K.x + K.w) top = Math.max(top, K.y + K.h); }
    return top;
  };
  /** Screen y of the transformed picture box's highest corner (pivot = bottom-centre; rot + scale). */
  P._picTop = function () {
    var C = this.layout.canvas, pc = this.pic;
    return C.y + C.h + pc.y - (C.w / 2) * pc.sx * Math.abs(Math.sin(pc.rot)) - C.h * pc.sy * Math.cos(pc.rot);
  };
  P._startAlive = function () {
    var L = this.layout, C = L.canvas, cfg = this.cfg;
    var free = C.y - this._keepTop(-1e9, 1e9) - cfg.aliveKeepGap;
    var rise = clamp(free - (C.w / 2) * Math.sin(0.06) - 0.06 * C.h, 0, 0.35 * (C.y + C.h + 80));
    this._alive = { kind: World.aliveKind(this.picture.alive), dx: L.W - C.x + 80, dxL: C.x + C.w + 80, rise: rise, free: Math.max(0, free),
      hopN: -1, puffs: 0, sparkled: false };
    this._setPhase('alive');
    this._mood('cheer', cfg.aliveTime);
    this._emit({ type: 'alive', kind: this._alive.kind, name: this.cur.name, templateId: this.cur.templateId, x: C.x + C.w / 2, y: C.y + C.h / 2 });
  };
  /** The picture's drawn box (union of its parts' bboxes, picture coords 600 × 400), cached per picture. */
  P._picBB = function () {
    var pic = this.picture; if (!pic) return [0, 0, 600, 400];
    if (this._bbFor === pic) return this._bb;
    var b = [1e9, 1e9, -1e9, -1e9];
    (pic.parts || []).forEach(function (q) { var a = q.bbox; if (a) { b[0] = Math.min(b[0], a[0]); b[1] = Math.min(b[1], a[1]); b[2] = Math.max(b[2], a[2]); b[3] = Math.max(b[3], a[3]); } });
    if (!(b[2] > b[0])) b = [0, 0, 600, 400];
    this._bbFor = pic; this._bb = b; return b;
  };
  /** Screen AABB {x, y, w, h} of the picture's drawn box under the w.pic transform, exactly as render._picture applies it
   *  (pivot = the board's bottom-centre; rotate, shear by wig, scale). */
  P.picBox = function () {
    var C = this.layout.canvas, pc = this.pic, b = this._picBB(), s = C.s, c = Math.cos(pc.rot), n = Math.sin(pc.rot), tw = Math.tan(pc.wig);
    var bx = C.x + pc.x + C.w / 2, by = C.y + pc.y + C.h, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (var i = 0; i < 4; i++) {
      var lx = (i & 1 ? b[2] : b[0]) * s - C.w / 2, ly = (i & 2 ? b[3] : b[1]) * s - C.h;
      var u = pc.sx * lx - tw * pc.sy * ly, v = pc.sy * ly;
      var X = bx + c * u - n * v, Y = by + n * u + c * v;
      if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y;
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  };
  /** 'glow': scale about the drawn picture's own centre (not the board's foot), capped at glowMaxScale, and keep the box
   *  inside the board minus glowInset px (shrinking it if it would not fit). Expects rot = wig = 0. */
  P._glowFit = function () {
    var C = this.layout.canvas, pc = this.pic, b = this._picBB(), cfg = this.cfg, s = C.s, m = cfg.glowInset;
    pc.sx = Math.min(pc.sx, cfg.glowMaxScale); pc.sy = Math.min(pc.sy, cfg.glowMaxScale);
    var bw = (b[2] - b[0]) * s, bh = (b[3] - b[1]) * s;
    pc.sx = Math.min(pc.sx, Math.max(0.5, (C.w - 2 * m) / Math.max(1, bw)));
    pc.sy = Math.min(pc.sy, Math.max(0.5, (C.h - 2 * m) / Math.max(1, bh)));
    var qx = ((b[0] + b[2]) / 2) * s - C.w / 2, qy = ((b[1] + b[3]) / 2) * s - C.h;   // the drawn centre, from the pivot
    pc.x += (1 - pc.sx) * qx; pc.y += (1 - pc.sy) * qy;
    var B = this.picBox();
    if (B.x < C.x + m) pc.x += C.x + m - B.x; else if (B.x + B.w > C.x + C.w - m) pc.x -= B.x + B.w - (C.x + C.w - m);
    if (B.y < C.y + m) pc.y += C.y + m - B.y; else if (B.y + B.h > C.y + C.h - m) pc.y -= B.y + B.h - (C.y + C.h - m);
  };
  /** The other kinds leave the board away from Coco; a squash or pull-back must never push the picture over him. */
  P._aliveClearCoco = function () {
    var K = this._cocoBox(), B = this.picBox(), pc = this.pic;
    if (B.x < K.x + K.w && B.x + B.w > K.x && B.y < K.y + K.h && B.y + B.h > K.y) {
      var L = this.layout;
      if (L.portrait) pc.y -= B.y + B.h - K.y;   // Coco under the board: lift it
      else pc.x += K.x + K.w - B.x;              // Coco left of the board: nudge it right
    }
  };
  /** Kinematics per alive kind (t in s since the start of alive, T = aliveMove). Offsets about the picture's bottom-centre. */
  P._stepAlive = function (h) {
    var A = this._alive, pc = this.pic, cfg = this.cfg, t = this.phaseTime, T = cfg.aliveMove, C = this.layout.canvas, u, k, tt;
    if (t >= T) { pc.alpha = 0; return; }
    pc.alpha = 1; pc.rot = 0; pc.sx = pc.sy = 1; pc.wig = 0; pc.x = 0; pc.y = 0;
    switch (A.kind) {
      case 'drive': {   // squat on the springs (+ a little pull-back), then it rolls off right, accelerating, bouncing on its wheels
        var t0 = 0.3;
        if (t < t0) { k = Math.sin(Math.PI * t / t0); pc.sy = 1 - 0.07 * k; pc.sx = 1 + 0.045 * k; pc.x = -12 * k; break; }
        tt = t - t0;
        var acc = 2 * A.dx / Math.pow(T - 0.15 - t0, 2);
        pc.x = 0.5 * acc * tt * tt;
        pc.y = -3.5 * Math.abs(Math.sin(TAU * 2.6 * tt)) * Math.min(1, tt / 0.2);
        var lean = Math.exp(-tt * 4);
        pc.rot = -0.03 * lean; pc.wig = -0.05 * lean * Math.min(1, tt / 0.08);
        pc.sy = 1 + 0.025 * lean * Math.sin(TAU * 5 * tt); pc.sx = 1 / pc.sy;
        while (A.puffs < cfg.drivePuffs.length && tt >= cfg.drivePuffs[A.puffs]) {
          A.puffs++;
          this._emit({ type: 'puff', n: A.puffs, x: C.x + pc.x + 0.06 * C.w, y: C.y + 0.86 * C.h });
        }
        break;
      }
      case 'hop': {   // crouch, then 3 sideways parabolic hops with a squash on every landing
        var crouch = 0.2, nH = cfg.hopCount, period = (T - crouch) / nH, step = A.dx / (nH - 0.4), air = 0.78;
        var room = (A.free - 4) / (cfg.hopH + (C.w / 2) * Math.sin(0.06) + 0.06 * C.h), kh = clamp(room, 0.25, 1), hh = cfg.hopH * kh;
        if (t < crouch) { k = Math.sin(Math.PI * t / crouch); pc.sy = 1 - 0.1 * k; pc.sx = 1 + 0.07 * k; break; }
        tt = t - crouch;
        var n = Math.min(nH - 1, Math.floor(tt / period)), v = (tt - n * period) / period;
        if (v < air) {
          var w = v / air;
          pc.x = (n + smooth(w)) * step; pc.y = -hh * 4 * w * (1 - w);
          pc.rot = 0.06 * kh * Math.sin(Math.PI * w) * (n % 2 ? -1 : 1);
          pc.sy = 1 + 0.06 * kh * Math.sin(Math.PI * w); pc.sx = 1 / pc.sy;
        } else { k = Math.sin(Math.PI * (v - air) / (1 - air)); pc.x = (n + 1) * step; pc.sy = 1 - 0.12 * k; pc.sx = 1 + 0.09 * k; }
        if (n !== A.hopN) { A.hopN = n; this._emit({ type: 'hop', n: n + 1, x: C.x + pc.x + C.w / 2, y: C.y + C.h }); }
        break;
      }
      case 'fly': {   // a crouch, then it takes off up-right, flapping (sy beats), nose up
        var tc = 0.18, flap = Math.sin(TAU * 3.5 * t);
        if (t < tc) { k = Math.sin(Math.PI * t / tc); pc.sy = 1 - 0.08 * k; pc.sx = 1 + 0.05 * k; break; }
        k = Math.pow((t - tc) / (T - tc - 0.1), 1.8);
        var kf = clamp(A.free / 60, 0.3, 1);
        pc.x = A.dx * k; pc.y = -A.rise * k - 3 * kf * (1 + flap) * Math.min(1, (t - tc) / 0.3);
        pc.sy = 1 + 0.05 * kf * flap; pc.sx = 1 - 0.03 * kf * flap;
        pc.rot = -0.05 * Math.min(1, (t - tc) / 0.5);
        break;
      }
      case 'glow': {   // the lights come on (pic.glow), a happy squash-and-stretch bounce, then it twinkles out in place (it
        // stays on the board: scaled about its own centre, ≤ glowMaxScale, its box clamped inside the board − glowInset)
        var gi = cfg.glowIn;
        pc.glow = smooth(t / gi);
        if (!A.sparkled && t >= 0.35 * gi) { A.sparkled = true; this._emit({ type: 'sparkles', x: C.x + C.w / 2, y: C.y + C.h / 2, w: C.w, h: C.h, n: 14 }); }
        var tb = 0.45, te = 1.1;
        if (t > tb && t < te) { k = (t - tb) / (te - tb); pc.sy = 1 + 0.09 * Math.sin(TAU * 1.5 * k) * (1 - k); pc.sx = 1 - 0.06 * Math.sin(TAU * 1.5 * k) * (1 - k); }
        if (t >= te) {   // a soft shrink to 0.9 while it fades, a last sparkle burst as it goes
          k = smooth((t - te) / (T - te - 0.05));
          pc.sx = pc.sy = 1 - 0.1 * k;
          pc.alpha = 1 - k;
          if (!A.faded) { A.faded = true; this._emit({ type: 'sparkles', x: C.x + C.w / 2, y: C.y + C.h / 2, w: C.w, h: C.h, n: 10 }); }
        }
        this._glowFit();
        break;
      }
      default: {   // 'float': rises and drifts off to the right with a gentle sway
        u = Math.max(0, t / (T - 0.1));
        k = Math.pow(u, 1.6);
        pc.x = A.dx * k + 36 * Math.sin(TAU * 0.55 * t) * (1 - 0.5 * u);
        pc.y = -A.rise * k;
        pc.rot = 0.05 * Math.sin(TAU * 0.55 * t + 0.6);
        break;
      }
    }
    if (A.kind !== 'glow') this._aliveClearCoco();
    if (A.kind === 'fly' || A.kind === 'float' || A.kind === 'hop') {   // never behind the bubble / HUD
      var lim = this._keepTop(C.x + pc.x, C.x + pc.x + C.w) + cfg.aliveKeepGap, top = this._picTop();
      if (top < lim) pc.y += lim - top;
    }
  };

  // ---------------------------------------------------------------- surprises
  P._bugPos = function () {
    var b = this.bug, L = this.layout, R = L.rail, hw = 0.5 * (b.size || this.cfg.bugSize) + 2;
    var x0 = Math.max(R.x0, L.ins.left + hw), x1 = Math.min(R.x1, L.W - L.ins.right - hw);   // the whole squirrel on screen
    if (x1 < x0) x0 = x1 = (R.x0 + R.x1) / 2;
    b.x = clamp(lerp(x0, x1, b.u) + b.fx, L.ins.left + hw, L.W - L.ins.right - hw);
    b.y = R.y + b.fy;
  };
  /** A new small hop of the jerboa: as high as bugHopH, lower where the bubble / HUD hangs right over the rail. */
  P._bugHopStart = function () {
    var b = this.bug, cfg = this.cfg, R = this.layout.rail, hw = 0.5 * (b.size || cfg.bugSize);
    var room = R.y - hw - 4 - this._keepTop(b.x - hw - cfg.bugHopDx, b.x + hw + cfg.bugHopDx);
    b.ht = 0; b.hh = clamp(room, 4, cfg.bugHopH);
  };
  P._stepBug = function (h) {
    var b = this.bug, cfg = this.cfg, R = this.layout.rail, len = Math.max(1, R.x1 - R.x0), u, v;
    b.t += h;
    if (b.state === 'crawl') {   // bouts of small ballistic hops along the top rail; between bouts it sits and looks around
      if (b.sit) {
        b.gt -= h; b.ht += h;
        b.fy += (0 - b.fy) * Math.min(1, h * 20);
        b.rot += (0 - b.rot) * Math.min(1, h * 12);
        b.sq += (1 - b.sq) * Math.min(1, h * 12);
        var tw = Math.sin(TAU * 1.8 * b.ht);   // tail twitches in short flicks (≈ 1.8 per s)
        b.tail = tw > 0 ? Math.pow(tw, 6) : 0;
        // looks around: a head turn (b.look, −1..1, render may use it) and, in a long pause, a glance back over its
        // shoulder (it faces the other way for the middle third of the pause, then turns back to its heading)
        var P0 = b.sitT || 1, f0 = b.ht / P0;
        b.look = Math.sin(TAU * 0.9 * b.ht) * Math.min(1, b.ht / 0.2);
        b.dir = P0 >= cfg.bugLookBack && f0 > 0.35 && f0 < 0.68 ? -b.heading : b.heading;
        if (b.gt <= 0) { b.sit = false; b.dir = b.heading; b.look = 0; b.hn = this._crng.int(cfg.bugBout[0], cfg.bugBout[1]); this._bugHopStart(); }
      } else {
        b.ht += h; b.tail = 0; b.look = 0; b.dir = b.heading;
        var Ta = cfg.bugHopTime, Tc = cfg.bugHopContact;
        if (b.ht < Ta) {   // in the air: a real parabola (y ∝ τ(1 − τ)), x linear in time; nose up, then down; stretched
          var tau = b.ht / Ta, du = b.dir * cfg.bugHopDx * h / Ta / len;
          b.u += du;
          if (b.u > 1) { b.u = 1; b.dir = b.heading = -1; this._emit({ type: 'bugTurn', x: b.x, y: b.y }); }
          else if (b.u < 0) { b.u = 0; b.dir = b.heading = 1; this._emit({ type: 'bugTurn', x: b.x, y: b.y }); }
          b.fy = -4 * b.hh * tau * (1 - tau);
          b.rot = -b.dir * 0.22 * (1 - 2 * tau);
          b.sq = 1 + 0.08 * Math.abs(1 - 2 * tau);
        } else {           // paws down: a squash that springs back, ready for the next hop
          var c = clamp((b.ht - Ta) / Tc, 0, 1);
          b.fy = 0; b.rot = 0;
          b.sq = 1 - cfg.bugHopSq * Math.sin(Math.PI * c);
          if (c >= 1) {
            b.hn--; b.sq = 1;
            if (b.hn > 0) this._bugHopStart();
            else { b.sit = true; b.ht = 0; b.sitT = b.gt = this._crng.float(cfg.bugSit[0], cfg.bugSit[1]); }
          }
        }
      }
      b.fx = 0;
      b.wing += (0 - b.wing) * Math.min(1, h * 10);
    } else if (b.state === 'fly') {   // crouch, then a ballistic arc (y ∝ u(1 − u), x linear in time) with one somersault
      b.lt += h;
      b.tail = 0;
      if (b.lt < cfg.bugCrouch) {
        u = b.lt / cfg.bugCrouch;
        b.sq = 1 - 0.25 * Math.sin(Math.PI * 0.5 * u); b.fy = 0;   // the boing: a deep crouch b.fx = 0; b.rot = 0; b.wing = 0;
      } else {
        u = clamp((b.lt - cfg.bugCrouch) / (cfg.bugFlyTime - cfg.bugCrouch), 0, 1);
        if (b.vs > 0) {
          b.fx = b.drift * u;
          b.fy = -4 * b.jh * u * (1 - u);
          b.rot = b.dir * TAU * smooth(u);                   // forward flip: fastest at the apex
        } else {   // giant swing: the centre circles the grip point (rail + r) — a pendulum, fastest at the bottom
          var r0 = b.jh / 2, phi = TAU * smooth(u);
          b.fx = b.drift * u + b.dir * r0 * Math.sin(phi);
          b.fy = r0 - r0 * Math.cos(phi);
          b.rot = b.dir * phi;
        }
        b.sq = 1 + 0.2 * Math.max(0, 1 - u / 0.25);          // sprung: stretched at take-off
        b.wing = 1;                                          // the jump frame
        if (u >= 1) { b.u = clamp(b.u + b.drift / len, 0, 1); b.fx = 0; b.fy = 0; b.rot = 0; b.state = 'land'; b.lt = 0; }
      }
    } else {   // 'land': a soft squash that springs back with one small overshoot
      b.lt += h;
      u = clamp(b.lt / cfg.bugLandTime, 0, 1);
      v = 1 - u;
      b.wing = 0;
      b.sq = 1 - 0.24 * v * v * Math.cos(3 * Math.PI * u);
      b.fy = 0; b.rot = 0;
      if (u >= 1) { b.state = 'crawl'; b.fy = 0; b.sq = 1; b.sit = true; b.ht = 0; b.sitT = b.gt = cfg.bugSit[0]; b.heading = b.dir; }   // sits a moment after
    }
    this._bugPos();
  };
  P._stepSurprises = function (h) {
    var cfg = this.cfg, L = this.layout, f = this.pigeon, u;
    if (this._bugNext >= 0 && this.state === 'round' && this.phase === 'draw') {
      this._bugNext -= h;
      if (this._bugNext < 0 && !this.bug) {
        var dir = this._crng.chance(0.5) ? 1 : -1;
        this.bug = { u: dir > 0 ? 0 : 1, dir: dir, state: 'crawl', x: 0, y: 0, _px: 0, _py: 0, fx: 0, fy: 0, rot: 0, _prot: 0, wing: 0, _pwing: 0,
          t: 0, lt: 0, vs: 1, drift: 0, jh: cfg.bugJumpH, size: this._bugSize(), taps: 0,
          sit: false, gt: 0, sitT: 0, ht: 0, hn: this._crng.int(cfg.bugBout[0], cfg.bugBout[1]), hh: cfg.bugHopH, heading: dir, look: 0,
          tail: 0, sq: 1, _psq: 1 };
        this._bugPos(); this.bug._px = this.bug.x; this.bug._py = this.bug.y; this._bugHopStart();
        this._emit({ type: 'ladybug', x: this.bug.x, y: this.bug.y, dir: dir });
      }
    }
    if (this.bug) this._stepBug(h);
    if (this._pigeonNext >= 0 && this.state === 'round' && this.phase === 'draw') {
      this._pigeonNext -= h;
      if (this._pigeonNext < 0 && !f) {
        var pd = this._crng.chance(0.5) ? 1 : -1;
        f = this.pigeon = { x: pd > 0 ? -cfg.pigeonW : L.W + cfg.pigeonW, y: L.fishY, y0: L.fishY, _px: 0, _py: 0, dir: pd, state: 'fly', t: 0,
          wig: 0, _pwig: 0, flap: 0, _pflap: 0, rot: 0, _prot: 0, loop: -1, loopT: -1, lx: 0, ly: 0, R: cfg.pigeonLoopR, size: cfg.pigeonW,
          seg: 'pass', st: 0, x0: 0, pu: 0.5, perch: false, hopT: -1, flare: 0 };
        var plan = this._owlPerch(pd);
        if (!plan && this._owlPerch(-pd)) { pd = -pd; plan = this._owlPerch(pd); }   // the side it can perch from
        var pu = plan ? plan.u : null;
        if (plan) f.size = plan.W;
        f.dir = pd; f.x = pd > 0 ? -f.size : L.W + f.size; f.x0 = f.x;
        var lane = pu == null ? this._owlLane() : null;
        if (pu != null) { f.seg = 'glide'; f.pu = pu; var g0 = this._owlGlide(f); f.y = f.y0 = g0.y0; }
        else if (lane != null) { f.y = f.y0 = lane; }
        if (pu == null && lane == null) { this.pigeon = f = null; this._pigeonNext = -1; }   // no clear way across: skip it
        else {
          f._px = f.x; f._py = f.y;
          this._pigeonPasses++;
          this._emit({ type: 'pigeon', x: pd > 0 ? 0 : L.W, y: f.y, dir: pd });
        }
      }
    }
    if (f) {
      f.t += h;
      if (f.state === 'happy') this._stepOwlHappy(f, h);
      else if (f.seg !== 'pass') this._stepOwl(f, h);
      else {   // no perch fits: a straight pass along a lane clear of the board, Coco and the bubble / HUD
        f.x += f.dir * cfg.pigeonSpeed * h;
        f.flap = Math.sin(TAU * cfg.pigeonFlapHz * f.t);
        f.y = f.y0 + cfg.pigeonBob * Math.sin(TAU * 0.7 * f.t) - 3 * f.flap;   // each down-stroke lifts the body a little
        f.rot = 0.05 * Math.sin(TAU * 0.7 * f.t + 1);
      }
      f.wig = f.perch ? 0.05 * Math.sin(TAU * 0.5 * f.t) : 0.2 * Math.sin(TAU * (f.state === 'happy' ? 5 : 2.4) * f.t);
      if ((f.dir > 0 && f.x > L.W + f.size) || (f.dir < 0 && f.x < -f.size)) {
        var again = f.state === 'fly' && this._pigeonPasses < cfg.pigeonPasses;
        this.pigeon = null;
        this._pigeonNext = again ? cfg.pigeonGapTime : -1;
      }
    }
  };
  /** After a tap: a hop off the dowel ("hoo!"), a loop-the-loop, then a zoom off (f.t is advanced by the caller). */
  P._stepOwlHappy = function (f, h) {
    var cfg = this.cfg, u;
    if (f.hopT >= 0) {   // a little hop off the dowel first, as high as the room under the bubble / HUD allows
      f.hopT += h;
      u = clamp(f.hopT / cfg.pigeonHopTime, 0, 1);
      f.y = f.ly - f.hopH * Math.sin(Math.PI * u);
      f.rot = 0; f.perch = false;
      if (u >= 1) { f.hopT = -1; f.y = f.ly; f.lx = f.x; f.loopT = f.noLoop ? cfg.pigeonLoopTime : 0; f.t = 0; f.R = clamp((f.y - f.loopTop) / 2, 0, cfg.pigeonLoopR); }
    } else if (f.loopT >= 0 && f.loopT < cfg.pigeonLoopTime) {   // loop-the-loop: up, over and back (radius kept under the keep boxes)
      f.loopT += h;
      u = clamp(f.loopT / cfg.pigeonLoopTime, 0, 1);
      var th = TAU * (0.5 * u + 0.5 * smooth(u));
      f.loop = u;
      f.x = f.lx + f.dir * ((f.loopDrift != null ? f.loopDrift : cfg.pigeonLoopDrift) * f.loopT + f.R * Math.sin(th));
      f.y = f.ly - f.R + f.R * Math.cos(th);
      f.rot = -f.dir * th;
      if (u >= 1) { f.loop = -1; f.rot = 0; f.lx = f.x; f.ly = f.y; f.t = 0; }
    } else {   // zoom off along the exit corridor: up to 60 px higher, never above its ceiling (or down to it, if it must)
      var ty = Math.max(f.top + 4, f.ly - 60), drop = ty > f.ly + 0.5;   // drop: the corridor out is lower — down first, then away
      f.x += f.dir * cfg.pigeonHappySpeed * h * (drop ? 0.15 + 0.85 * smooth((f.t - 0.15) / 0.4) : 1);
      f.y = f.ly + (ty - f.ly) * smooth(f.t / (drop ? 0.4 : 0.8)) + 4 * Math.sin(TAU * 1.4 * f.t);
      f.rot = -0.18 * f.dir * Math.sin(Math.PI * Math.min(1, f.t / 0.8));
    }
    f.flap = f.hopT >= 0 ? 0.6 * Math.sin(TAU * 4 * f.hopT) : Math.sin(TAU * cfg.pigeonHappyFlapHz * (f.t + (f.loopT || 0)));
  };
  /** Tap geometry: the way off (forward, or back the way it came when the corridor ahead is lower), the loop radius and the hop
   *  height kept owlKeepGap px under the bubble / HUD over the loop's span. */
  P._owlHappyStart = function (f) {
    var cfg = this.cfg, W = f.size, hop = f.perch || f.seg === 'brake', s0 = {}, k;
    for (k in f) s0[k] = f[k];
    // the plan as before, then — if its simulated path (hop, loop, zoom) would cover a dot / Coco / the bubble / HUD —
    // the safer variants in order: a somersault on the spot, no loop, away the other way (no loop / with the loop);
    // none clear → no loop forward (the quickest way off)
    var variants = [{}, { spot: true }, { noLoop: true }, { rev: true, noLoop: true }, { rev: true }], pick = null;
    for (var i = 0; i < variants.length && !pick; i++) {
      this._owlHappyPlan(f, s0, hop, W, variants[i]);
      if (this._owlHappyClear(f)) pick = variants[i];
    }
    if (!pick) this._owlHappyPlan(f, s0, hop, W, { noLoop: true });
  };
  /** One after-tap plan for the owl from its state s0 (copied back into f). v: {spot (loop on the spot), noLoop, rev (exit the
   *  other way)}. */
  P._owlHappyPlan = function (f, s0, hop, W, v) {
    var cfg = this.cfg, k;
    for (k in s0) f[k] = s0[k];
    f.state = 'happy'; f.t = 0; f.loopT = hop ? -1 : v.noLoop ? cfg.pigeonLoopTime : 0; f.hopT = hop ? 0 : -1; f.loop = v.noLoop ? -1 : 0;
    f.lx = f.x; f.ly = f.y; f.perch = false; f.noLoop = !!v.noLoop;
    var ex = this._owlExit(f.x, f.y, v.rev ? -f.dir : f.dir, W);
    if (v.rev) ex = { dir: -f.dir, cy: this._owlCeil(f.x, f.dir > 0 ? -W : this.layout.W + W, W) };
    f.dir = ex.dir; f.top = ex.cy;
    var span = cfg.pigeonLoopDrift * cfg.pigeonLoopTime + cfg.pigeonLoopR;
    f.loopTop = this._owlCeil(f.x - f.dir * cfg.pigeonLoopR, f.x + f.dir * span, W);
    f.loopDrift = cfg.pigeonLoopDrift;
    if (v.spot || f.y - f.loopTop < 16) {   // no room to loop forward under the bubble / HUD: a somersault on the spot
      f.loopDrift = 0; f.loopTop = this._owlCeil(f.x - cfg.pigeonLoopR, f.x + cfg.pigeonLoopR, W);
    }
    f.hopH = clamp(f.y - f.loopTop, 0, cfg.pigeonHopH);
    f.R = clamp((f.y - f.loopTop) / 2, 0, cfg.pigeonLoopR);
  };
  /** Simulates the owl's after-tap flight (a copy, the real step code) until it is off-screen: true when no frame on screen
   *  covers a keep box, Coco or a dot. */
  P._owlHappyClear = function (f) {
    var L = this.layout, W = f.size, h = 1 / 60, o = {}, k, n;
    for (k in f) o[k] = f[k];
    for (n = 0; n < 400; n++) {
      o.t += h; this._stepOwlHappy(o, h);
      if ((o.dir > 0 && o.x > L.W + W / 2) || (o.dir < 0 && o.x < -W / 2)) return true;
      if (o.x > -W / 2 && o.x < L.W + W / 2 && this._owlHits(o.x, o.y, W) != null) return false;
    }
    return false;
  };

  // ---------------------------------------------------------------- the owl's glide → brake → perch → leave
  /** The highest centre y the owl (width W) may take over [x0, x1]: its body owlKeepGap px under the keep boxes there (and on
   *  screen). */
  P._owlCeil = function (x0, x1, W) {
    W = W || this.cfg.pigeonW;
    var kt = this._keepTop(Math.min(x0, x1) - 0.46 * W, Math.max(x0, x1) + 0.46 * W) + this.cfg.owlKeepGap;
    return Math.max(kt, this.layout.ins.top + 2) + OWL_TOP * W;   // never above the screen's top either
  };
  P._owlTopY = function (W) { return this._owlCeil(-1e9, 1e9, W); };
  /** The way off the screen from x: forward when the corridor's ceiling lets it stay at / above y, else whichever way needs
   *  the smaller drop. {dir, cy = that corridor's ceiling} */
  P._owlExit = function (x, y, dir, W) {
    var L = this.layout, a = this._owlCeil(x, dir > 0 ? L.W + W : -W, W);
    if (a <= y + 0.5) return { dir: dir, cy: a };
    var b = this._owlCeil(x, dir > 0 ? -W : L.W + W, W);
    return b < a ? { dir: -dir, cy: b } : { dir: dir, cy: a };
  };
  /** What the owl's body (width W, centre x, y; the flap stretch included) would cover: 'keep' (bubble / HUD / hudKeep +
   *  owlKeepGap below), 'coco', 'dot' (any dot of the round, its disc + 6 px) — or 'board' (the inner box) when `board` — or null. */
  P._owlHits = function (x, y, W, board) {
    var L = this.layout, gap = this.cfg.owlKeepGap, C = L.canvas, K, i;
    var x0 = x - 0.46 * W, x1 = x + 0.46 * W, y0 = y - OWL_TOP * W, y1 = y + 0.38 * W;
    for (i = 0; i < L.keep.length; i++) { K = L.keep[i]; if (x1 > K.x && x0 < K.x + K.w && y0 < K.y + K.h + gap - 0.5 && y1 > K.y) return 'keep'; }
    K = this._cocoBox(); if (x1 > K.x && x0 < K.x + K.w && y1 > K.y && y0 < K.y + K.h) return 'coco';
    if (board) return x1 > C.x && x0 < C.x + C.w && y1 > C.y && y0 < C.y + C.h ? 'board' : null;
    var r = (this.cfg.dotR + 6) * C.s, D = this.dots;
    for (i = 0; i < D.length; i++) {
      var px = C.x + D[i].x * C.s, py = C.y + D[i].y * C.s;
      if (px + r > x0 && px - r < x1 && py + r > y0 && py - r < y1) return 'dot';
    }
    return null;
  };
  /** Simulates a whole visit with the real motion code (glide in from off-screen → brake → perch → leave; and a tap while
   *  perched / mid-glide → hop, loop, zoom off): true when no frame covers a keep box, Coco or a dot. */
  P._owlPathOk = function (dir, pu, W) {
    var L = this.layout, cfg = this.cfg, h = 1 / 20, self = this, n, f, k;
    var mk = function () {
      var x0 = dir > 0 ? -W : L.W + W, o = { x: x0, y: 0, x0: x0, dir: dir, pu: pu, size: W, seg: 'glide', st: 0, t: 0, state: 'fly', flap: 0, rot: 0,
        perch: false, hopT: -1, loopT: -1, loop: -1, lx: 0, ly: 0, R: 0 };
      o.y = self._owlGlide(o).y0; return o;
    };
    var off = function (o) { return (o.dir > 0 && o.x > L.W + W / 2) || (o.dir < 0 && o.x < -W / 2); };
    var bad = function (o) { return o.x > -W / 2 && o.x < L.W + W / 2 && self._owlHits(o.x, o.y, W) != null; };
    var happy = function (o) {
      self._owlHappyStart(o);
      for (var m = 0; m < 300; m++) { o.t += h; self._stepOwlHappy(o, h); if (bad(o)) return false; if (off(o)) return true; }
      return false;
    };
    f = mk();
    for (n = 0; n < 500; n++) {   // the visit, untouched
      if (f.seg === 'perch' && f.st > 0.8) f.st = cfg.pigeonPerchTime;   // the bob has settled: skip to the take-off
      this._stepOwl(f, h);
      if (bad(f)) return false;
      if (f.seg === 'leave' && off(f)) break;
    }
    if (n >= 500) return false;
    for (k = 0; k < 2; k++) {   // tapped mid-glide, tapped on the perch
      f = mk();
      for (n = 0; n < 300 && !(k === 0 ? f.st > 0.6 : f.seg === 'perch' && f.st > 0.3); n++) this._stepOwl(f, h);
      if (!happy(f)) return false;
    }
    return true;
  };
  /** Where the owl perches: {u (rail parameter), W (owl width)} — the far side of its flight first, the biggest owl that makes
   *  the whole visit clear of the bubble / HUD / Coco / dots (_owlPathOk); null when none fits. */
  P._owlPerch = function (dir) {
    var L = this.layout, R = L.rail, cfg = this.cfg, s, i, u, x, W;
    if (!R) return null;
    var key = this._vp + ':' + dir + ':' + (this.cur ? this.cur.templateId + '/' + this.dots.length + '/' + this.round + '/' + this.level : '-');
    if (this._owlMemo && this._owlMemo.key === key) return this._owlMemo.v;
    var pref = dir > 0 ? 0.72 : 0.28, cand = [];
    for (u = 0.08; u < 0.93; u += 0.02) cand.push(+u.toFixed(2));
    cand.sort(function (a, b) { return Math.abs(a - pref) - Math.abs(b - pref); });
    var v = null;
    for (s = 0; s < OWL_SIZES.length && !v; s++) {
      W = cfg.pigeonW * OWL_SIZES[s];
      for (i = 0; i < cand.length; i++) {
        x = lerp(R.x0, R.x1, cand[i]);
        if (x < L.ins.left + 0.6 * W || x > L.W - L.ins.right - 0.6 * W) continue;
        if (this._owlHits(x, R.y - cfg.pigeonPerchDy * W, W)) continue;   // quick reject: the perch spot itself
        if (this._owlPathOk(dir, cand[i], W)) { v = { u: cand[i], W: W }; break; }
      }
    }
    this._owlMemo = { key: key, v: v };
    return v;
  };
  P._owlPerchU = function (dir) { var p = this._owlPerch(dir); return p ? p.u : null; };
  /** A straight pass (no perch fits): a lane y clear of the keep boxes, Coco and the whole board across the screen, or null. */
  P._owlLane = function () {
    var L = this.layout, cfg = this.cfg, W = cfg.pigeonW, top = this._owlTopY(W), m = cfg.pigeonBob + 3, cands = [L.fishY, top + m], i, x, ok;
    for (i = 0; i < cands.length; i++) {
      var y = cands[i]; if (y - m < top - 0.5) continue;
      ok = true;
      for (x = -W / 2; x <= L.W + W / 2 && ok; x += 12) if (this._owlHits(x, y - m, W, true) || this._owlHits(x, y + m, W, true)) ok = false;
      if (ok) return y;
    }
    return null;
  };
  /** Live glide geometry (follows rotations): perch point (xp, yp), brake start (xb, yb), glide start height y0. The owl comes
   *  in under the keep boxes of its entry corridor; where they hang low (a HUD beside the perch) it flies in low and swoops
   *  up onto the dowel. */
  P._owlGlide = function (f) {
    var L = this.layout, R = L.rail, cfg = this.cfg, W = f.size;
    var xp = lerp(R.x0, R.x1, f.pu), yp = R.y - cfg.pigeonPerchDy * W;
    var xb = xp - f.dir * cfg.pigeonBrakeDx;
    var x0 = f.x0 != null ? f.x0 : (f.dir > 0 ? -W : L.W + W), cg = this._owlCeil(x0, xb, W);
    var yb = Math.max(yp - 10, cg);
    return { xp: xp, yp: yp, xb: xb, yb: yb, topY: this._owlTopY(W), y0: Math.max(cg, Math.min(yb, yp - cfg.pigeonGlideDrop)) };
  };
  P._stepOwl = function (f, h) {
    var cfg = this.cfg, G = this._owlGlide(f), u;
    f.st += h;
    if (f.seg === 'glide') {   // a gentle descending curve: steeper first, flattening into the flare; slowing down
      var Tg = clamp(Math.abs(G.xb - f.x0) / cfg.pigeonGlideSpeed, 1.4, 4.5);
      u = clamp(f.st / Tg, 0, 1);
      var ux = u * (1.2 - 0.2 * u), uy = 1 - (1 - u) * (1 - u);
      f.x = lerp(f.x0, G.xb, ux); f.y = lerp(G.y0, G.yb, uy);
      var slope = (G.yb - G.y0) * 2 * (1 - u) / Math.max(1, Math.abs(G.xb - f.x0) * (1.2 - 0.4 * u));
      f.rot = f.dir * 0.6 * Math.atan(slope);                       // nose down along the glide path
      f.flap = 0.12 * Math.sin(TAU * 1.2 * f.st);                   // wings held out, a little wobble
      f.perch = false; f.flare = 0;
      if (u >= 1) { f.seg = 'brake'; f.st = 0; }
    } else if (f.seg === 'brake') {   // the flare: wings spread wide, body pitched up; then one settling flap onto the rail
      u = clamp(f.st / cfg.pigeonBrakeTime, 0, 1);
      f.x = lerp(G.xb, G.xp, easeOut2(u));
      if (G.yb > G.yp + 0.5) f.y = lerp(G.yb, G.yp, smooth((u - 0.3) / 0.7));   // the swoop up: level first, then up onto the dowel
      else f.y = lerp(G.yb, G.yp, smooth(u)) - 8 * Math.sin(Math.PI * u);
      var fa = cfg.pigeonFlare, v2 = clamp((u - fa) / (1 - fa), 0, 1);
      if (u < fa) {   // flare: wings swept up + spread and held (flap → +0.9), pitched nose-up to brake
        var e2 = smooth(u / (0.35 * fa));
        f.flap = 0.9 * e2; f.flare = e2;
        f.rot = -f.dir * 0.45 * e2;
      } else {        // touchdown: one strong down-stroke and back to folded, the pitch eases out
        f.flap = 0.9 * Math.cos(TAU * v2) * (1 - v2);
        f.flare = 1 - smooth(v2);
        f.rot = -f.dir * 0.45 * (1 - smooth(v2));
      }
      if (u >= 1) { f.seg = 'perch'; f.st = 0; f.perch = true; f.flap = 0; f.flare = 0; f.rot = 0; }
    } else if (f.seg === 'perch') {   // landing bob (a damped dip), then breathing; a slow head tilt
      f.x = G.xp;
      f.y = G.yp + 5 * Math.exp(-6 * f.st) * Math.sin(TAU * 2.2 * f.st) + 1.2 * Math.sin(TAU * 0.5 * f.st);
      f.rot = 0.04 * Math.sin(TAU * 0.35 * f.st);
      f.flap = 0; f.perch = true;
      if (f.st >= cfg.pigeonPerchTime) {
        f.seg = 'leave'; f.st = 0; f.perch = false; f.lx = f.x; f.ly = f.y;
        var ex = this._owlExit(f.x, f.y, f.dir, f.size); f.dir = ex.dir; f.ey = ex.cy;   // forward, or back the way it came
      }
    } else {   // 'leave': flaps off, accelerating, rising (never above the exit corridor's ceiling; down to it if it must)
      var sp = Math.min(cfg.pigeonSpeed * 1.2, 40 + 260 * f.st), ey = f.ey != null ? f.ey : G.topY;
      if (ey > f.ly) sp *= 0.25 + 0.75 * smooth((f.st - 0.15) / 0.4);   // it drops off the dowel first, then flies away
      f.x += f.dir * sp * h;
      f.flap = Math.sin(TAU * cfg.pigeonFlapHz * f.st);
      if (ey > f.ly) f.y = f.ly + (ey - f.ly) * smooth(f.st / 0.4);
      else f.y = Math.max(f.ly - cfg.pigeonLeaveRise * smooth(f.st / 1.2), ey);
      f.y = Math.max(ey, f.y - 3 * Math.max(0, f.flap) * smooth(f.st / 0.3));   // each down-stroke lifts it a little
      f.rot = -f.dir * 0.12 * Math.min(1, f.st / 0.3);
    }
  };

  P._stepCoco = function (h) {
    var m = this.coco, cfg = this.cfg, L = this.layout;
    m.x = L.coco.x; m.y = L.coco.y; m.h = L.coco.h;
    if (m.moodT > 0) { m.moodT -= h; if (m.moodT <= 0) { m.moodT = 0; m.mood = 'idle'; } }
    m.blinkT -= h;
    if (m.blink && m.blinkT <= 0) { m.blink = false; m.blinkT = this._crng.float(cfg.blink[0], cfg.blink[1]); }
    else if (!m.blink && m.blinkT <= 0) { m.blink = true; m.blinkT = cfg.blinkTime; }
    var tx = L.canvas.x + L.canvas.w / 2;
    if (this.hintHand) tx = this.hintHand.x;
    else if (this.pigeon) tx = this.pigeon.x;
    else if (this.bug && this.bug.state !== 'crawl') tx = this.bug.x;
    else if (this.chalk.state !== 'home') tx = this.chalk.x;
    m.lookX += (tx - m.lookX) * Math.min(1, h * cfg.lookRate);
    m.look = clamp((m.lookX - m.x) / 500, -1, 1);
  };

  OD.World = World;
})(window.OD = window.OD || {});
