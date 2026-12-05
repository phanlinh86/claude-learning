/* Pudi's Peekaboo Bakery — PB.CONFIG + PB.World (headless, deterministic peekaboo simulation; DESIGN §0.8, §0.9, §2, §5.2)
 *  Internal names are inherited: a `drum` is a PEEKER (cookie buddy / farm animal) sitting inside a POT (`cushion`) on its own
 *  wall shelf; `lanterns` are the cupcakes on the display shelf (`garland`); `note` = a frosting dollop; `cymbal` = the bell.
 *
 * ============================== CONVENTIONS ==============================
 *  Units: logical px (short side 720), seconds, radians, y DOWN, tilt / spin > 0 clockwise.
 *  Screen space = world space (no camera). update(dt) runs fixed sub-steps of cfg.step (1/120 s). At the START of every
 *  sub-step every moving field is copied into its `_p` twin; render v = _v + (v − _v)·w.alpha.
 *
 *  PEEKERS w.drums[] (pad order, left → right) = { id, i, thing, note, target, size, bw, bh, bcy (visible box; bcy < 0),
 *    cushionW (pot rim width = 1.3 size), cushionH (0.62 cushionW + 30: rim centre → shelf brackets), shelfW, padX, padY (pot RIM
 *    CENTRE; fixed), clipY (= padY + 0.11 cushionW: the peeker is drawn only ABOVE this line), hideDepth,
 *    up 0..≈1.13 (0 hidden in the pot, 1 fully up), pk 'hidden'|'peek'|'rise'|'up'|'duck'|'leap', face 'idle'|'peek'|'boo'|
 *    'giggle'|'yay', look −1..1, blink 0..1, spin rad (somersault), hop px (leap / party hop), x, y (ANCHOR = bottom centre:
 *    padX, padY + (1 − up)·hideDepth + 0.16·bh − hop − bob), cx, cy (body centre, follows tilt), hx, hy (hit circle centre:
 *    padX, padY − 0.32 size), state 'enter'|'stand'|'out'|'gone', done, ring, dull, glow, potGlow, sparkle, sq, skin, skinPh,
 *    tilt, dent (pot squash-wobble), cushionPop (pot appear scale), potKind 0..3, count, dim, pop, alpha, front (draw over every pot) }
 *    + twins _px _py _pcx _pcy _psq _ptilt _pdent _pskin _ppop _pcushionPop _palpha _pup _pspin _phop.
 * ========================================================================
 */
(function (PB) {
  'use strict';

  var CONFIG = {
    // ---- timing / state machine (s)
    step: 1 / 120, maxFrame: 1.0,
    roundsPerLevel: 4, chapterTimeLimit: 70, chapterMinRounds: 2,
    shortBudget: [1e9, 30, 48, 62],   // s into the chapter: a round starting later than this is short (2 targets)
    introTime: 2.5, levelDoneTime: 3.6,
    talkAfterAnswer: 1.6, talkAskTime: 12, talkGlowAfterAsks: 2, talkMaxAsks: 3, talkGiveUp: 12,

    // ---- layout (DESIGN §0.8 / §2; px)
    shortSide: 720, minLong: 960, maxLong: 1600, tallRatio: 1.6, phoneRatio: 1.9,
    groundLand: 14, groundPort: 26,
    bubbleX: 24, bubbleYLand: 18, bubbleMaxW: 560, bubbleRight: 200, bubbleHLand: 134, bubbleYPort: 110, bubbleHPort: 124,
    hudW: 160, hudH: 96, bubbleMinW: 220,
    pudiXLand: 118, pudiXPort: 104, pudiHLand: 230, pudiHPort: 200, pudiTallK: 1.15, pudiFeet: 4, pudiWFrac: 0.62, pudiPad: 10,
    cymOffLand: 180, cymRightPort: 120, cymSLand: 1, cymSPort: 1.1, cymW: 120, cymH: 140, cymUp: 6, cymClear: 20,
    stageX0Land: 250, stageRightLand: 40, stageSide: 36,
    floorLand: 110,          // landscape: shelf brackets ≥ 110 px above the counter (the hedgehog trundles below them)
    floorClear: 40,          // portrait: shelf brackets ≥ 40 px above Pudi's head, the bell top and the counter
    garlandBelowLand: 46, garlandBelowPort: 84, garlandSag: 0, garlandSide: 60, garlandBoard: 26, garlandBottom: 44, noteRoom: 14,
    garlandKK: 1.25, garlandKMax: 1.6, garlandGap: 10,   // cupcake shelf scale k = clamp(item / 112 × 1.25, 1, 1.6); cupcake tops ≥ 10 px below the bubble
    item: { 3: 112, 4: 112, 5: 112, 6: 104, 7: 104 }, itemCap: 150, itemCapTall: 170, itemMin: { 3: 96, 4: 96, 5: 92, 6: 88, 7: 88 },
    maxDrums: { 3: 3, 4: 4, 5: 5, 6: 5, 7: 5 }, phoneMaxDrums: 4,   // ages ≥ 5 on phones / tall portrait: ≤ 4 pots
    spMin: 1.45, spMax: 1.9, spTight: 1.38, spZig: 0.95, zigGap: 14, zigGain: 8, zigJit: 6,
    sizeK: { big: 1.25, small: 0.8, mid: 1 }, cushionK: 1.3, potHK: 0.62, potBase: 30, rimK: 0.11, shelfK: 1.2, shelfGap: 10,
    stagger: 24, staggerMin: 20,
    hitCK: 0.32, hitK: 0.62, hitPad: 14, hitDiaPhone: 200, cushionHitPad: 6,   // hit circle at (padX, padY − 0.32 s), r 0.62 s + pad
    fairSwipe: true, coreK: 0.42, corePad: 8,                   // judge the core, brush the rim

    // ---- peekaboo motion (DESIGN §0.9)
    upTopK: 0.84, upBottomK: 0.16, hideGap: 6,                  // an up peeker shows its top 84 %; hideDepth = 0.84 bh + rim ry + 6
    peekUp: 0.5, peekIn: 0.18, peekHold: 0.35, peekLook: 0.8,  // eyes over the rim, look left / right
    upOmega: 16, upZeta: 0.5, upOver: 0.17, riseTime: 0.4, popStretch: 0.12, popSquash: 0.1,   // the pop spring (first peak ≈ 1.10 from the peek, ≈ 1.16 quick)
    booTime: 0.6, popDent: 0.5,
    duckWind: 0.07, duckLift: 0.04, duckSq: 1.08, duckTime: 0.2, duckDent: 0.35,
    bobAmp: 2, bobPeriod: [2.4, 3.4], lookEvery: [1, 2.5], lookRate: 5, blinkEvery: [2, 4], blinkTime: 0.13,
    dentOmega: 14, dentZeta: 0.3, dentMax: 1, dentMin: -0.6,
    sqOmega: 18, sqZeta: 0.3, sqMin: 0.66, sqMax: 1.3,
    tiltOmega: 9, tiltZeta: 0.3, tiltMax: 0.35, skinTime: 0.6, skinRate: 9,   // skin = the jelly wobble (skinPh rad, ≈ 1.4 Hz)
    // rhythm (per age): time up (± 20 %), time hidden; never more than floor(n / 2) of the open peekers hidden
    peek: { upTime: { 3: 6.0, 4: 5.0, 5: 4.0, 6: 3.4, 7: 3.0 }, upJit: 0.2, targetStayAge: 4, warmGentle: true, downTime: [0.9, 1.7], targetDownMax: 1.2,
      judgedHold: 1.2, missHold: 2, blockedRetry: [0.3, 0.9], firstUp: [0.6, 1.2], firstStagger: 0.45 },
    askHold: 2.0,              // the asked friend stays up ≥ upTime + askHold after the ask (Pudi needs ≈ 2.5 s to say the prompt)
    tapUpMin: 0.4, answerUpMin: 0.6, potGlowMin: 0.35,
    // right: the leap + somersault (peak clamp(0.9 size + 30, …, below the cupcake shelf)), land, stay 0.45 s, duck
    gravity: 2600, leapK: 0.9, leapAdd: 30, leapMinK: 0.3, leapSpinK: 0.55, leapClear: 12, leapWind: 0.08, leapSq: 0.85,
    landSq: 0.2, landDent: 1, leapStay: 0.45, spinFrom: 0.1, spinTo: 0.9, sparkleTime: 0.3,
    // wrong: giggle wiggle (tilt spring ω 14, ζ 0.18 kicked ± 0.2), then a duck after 0.7 s; hidden ≥ 1.5 s
    giggleTime: 1.0, giggleKick: 0.2, giggleOmega: 14, giggleZeta: 0.18, wrongDuckAfter: 0.7, wrongHide: 1.5,
    ringTime: 0.8, wrongRing: 0.5, brushRing: 0.6, brushTilt: 0.04, softTilt: 0.03, softDent: 0.12,
    swipeRef: 900, swipeMin: 0.6, swipeMax: 1.6, rateLimit: 0.18,

    // ---- enter: the pots pop in, then the peekers peek up one by one
    cushionDelay: 0.05, cushionStagger: 0.08, cushionPopTime: 0.32, peekAfterPots: 0.2, peekStagger: 0.15, enterMin: 1.2, enterTail: 0.25,

    // ---- frosting dollops → cupcakes
    noteTime: 0.7, noteApex: 90, litRate: 3, flashTime: 0.6, lanternOmega: 6, lanternZeta: 0.2, lanternKick: 0.12, lanternSongKick: 0.08, lanternSwingMax: 0.3,

    // ---- play
    askGap: 1.0, countStep: 0.5, tapMovePx: 24, glowFlash: 1.0, askBeat: 0.6,

    // ---- party (song) + bell + out
    songAskDelay: 0.5, songWait: 6, waveGap: 0.16, hopSong: 26, cymbalDelay: 0.25, songTail: 0.6,
    cymOmega: 7, cymZeta: 0.15, cymKick: 0.32, cymTapKick: 0.14, cymRingTime: 1.2,
    outStagger: 0.07, potOutDelay: 0.3, potOutTime: 0.28, outTime: 0.9,

    // ---- help
    hintAfterMisses: 2, assistAfter: 6, assistAfterYoung: 3, assistMaxAge: 4, hintTime: 3.2, hintCooldown: 6, hintCycle: 1.6, swipeCycle: 2.0,
    idleTime: 12, idleBackoff: 1.5, idleMax: 30, idleHintFrom: 2,

    // ---- surprises: one round per chapter (round 1 or 2); chapters 0–2 hedgehog / sparrow, the night: twinkle stars
    surpriseRounds: [1, 2], surpriseTypes: ['lamb', 'bird'], nightSurprise: 'fireflies', nightLevel: 3,
    surpriseStepS: 1.8, surpriseYoungAge: 4, surpriseYoungAt: 1.0, lambInYoung: 30,
    lambRPhone: 92, birdRPhone: 92,
    lambAt: [3, 5], lambSpeed: 70, lambSniff: 7, lambR: 58, lambLift: 34, lambBallTime: 0.25, lambRoll: 40,
    lambRollTime: 0.6, lambUncurl: 0.35, lambBodyR: 30,
    birdAt: [3, 5], birdStay: 7, birdR: 48, birdLift: 30, birdW: 84, birdH: 72, birdFlyTime: 1.1, birdHopEvery: [0.9, 2], birdHopTime: 0.3, birdHopH: 14, birdSingTime: 1.0,
    firefliesAt: [3, 5], fireflyN: 5, fireflyR: 40, fireflyInTime: 1.6, fireflyStay: 14, fireflyZip: 0.8, fireflyStagger: 0.35,

    // ---- Pudi
    moodTime: { happy: 0.9, cheer: 1.6, oops: 0.8, think: 1.4, talk: 1.0, wave: 1.4, point: 1.2, dance: 0.5, beat: 0.6 },
    hopTime: 0.42, lookRate: 6, blink: [2.2, 5], blinkTime: 0.13
  };
  PB.CONFIG = CONFIG;

  var TAU = Math.PI * 2;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hyp(x, y) { return Math.sqrt(x * x + y * y); }
  function lerp(a, b, u) { return a + (b - a) * u; }
  function smooth(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }
  function backOut(u) { u = clamp(u, 0, 1); var s = 1.9; u -= 1; return 1 + u * u * ((s + 1) * u + s); }   // overshoot ≈ 1.12
  function merge(a, b) { var o = {}, k; for (k in a) o[k] = a[k]; if (b) for (k in b) o[k] = b[k]; return o; }
  function insOf(ins) { return { top: +(ins && ins.top) || 0, right: +(ins && ins.right) || 0, bottom: +(ins && ins.bottom) || 0, left: +(ins && ins.left) || 0 }; }
  function keepBoxes(hk) {
    var a = Array.isArray(hk) ? hk : hk ? [hk] : [], out = [];
    for (var i = 0; i < a.length; i++) { var b = a[i]; if (b && b.w > 0 && b.h > 0) out.push({ x: +b.x, y: +b.y, w: +b.w, h: +b.h }); }
    return out;
  }
  function inBox(b, x, y, pad) { pad = pad || 0; return x >= b.x - pad && x <= b.x + b.w + pad && y >= b.y - pad && y <= b.y + b.h + pad; }
  function boxHit(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
  /** Initial velocity that gives a damped spring (ω, ζ) released from 0 a first peak of `peak`. */
  function kickFor(peak, w, z) { var s = Math.sqrt(1 - z * z); return peak * w * Math.exp(z / s * Math.atan2(s, z)); }
  function spring(o, k, kv, target, w, z, h) { o[kv] += (w * w * (target - o[k]) - 2 * z * w * o[kv]) * h; o[k] += o[kv] * h; }
  /* Constant-acceleration (parabolic) path from (x0, y0) to (x1, y1) in T s whose apex is H px above the higher end (never above minY). */
  function arc(x0, y0, x1, y1, T, H, vx0, minY) {
    var lo = Math.min(y0, y1), ya = Math.min(lo, Math.max(lo - H, minY === undefined ? -1e9 : minY)), A0 = y0 - ya, A1 = y1 - ya;
    var sg = (Math.sqrt(2 * A0) + Math.sqrt(2 * A1)) / T, g = sg * sg;
    return { x0: x0, y0: y0, x1: x1, y1: y1, vx0: vx0 || 0, vy0: -Math.sqrt(2 * g * A0), ax: 2 * (x1 - x0 - (vx0 || 0) * T) / (T * T), ay: g, T: T, t: 0, ya: ya };
  }
  function arcAt(f, t) { return { x: f.x0 + f.vx0 * t + 0.5 * f.ax * t * t, y: f.y0 + f.vy0 * t + 0.5 * f.ay * t * t }; }
  /** Segment (ax, ay) → (bx, by) vs circle (cx, cy, r): the first parameter s ∈ [0, 1] inside the circle, or −1. */
  function segHit(ax, ay, bx, by, cx, cy, r) {
    var dx = bx - ax, dy = by - ay, fx = ax - cx, fy = ay - cy, a = dx * dx + dy * dy, c = fx * fx + fy * fy - r * r;
    if (c <= 0) return 0;
    if (a < 1e-9) return -1;
    var b = 2 * (fx * dx + fy * dy), disc = b * b - 4 * a * c;
    if (disc < 0) return -1;
    var s = (-b - Math.sqrt(disc)) / (2 * a);
    return s >= 0 && s <= 1 ? s : -1;
  }

  /** DESIGN §2 short-side rule: CSS viewport → logical W×H. */
  function logicalSize(cssW, cssH, cfg) {
    cfg = cfg || CONFIG;
    var S = cfg.shortSide, aspect = cssW / Math.max(1, cssH);
    if (cssW >= cssH) return { W: clamp(Math.round(S * aspect), cfg.minLong, cfg.maxLong), H: S };
    return { W: S, H: clamp(Math.round(S / aspect), cfg.minLong, cfg.maxLong) };
  }
  function ageKey(age) { return clamp(Math.round(+age || 4), 3, 7); }

  /** The visible body box {w, h, cy} of a peeker on its bottom anchor; cy < 0. DrumArt.bodyBox when it follows that contract,
   *  else an estimate: cookies (drum / shape / dots / glyph / big) w 1.0 h 1.0, animal w 0.9 h 1.0 (× size), cy = −h/2. */
  function bodyBox(thing, size) {
    var A = PB.DrumArt;
    if (A && typeof A.bodyBox === 'function') {
      try {
        var b = A.bodyBox(thing, size);
        if (b && b.w > 0 && b.h > 0 && b.cy < 0) { var h = Math.min(size, b.h); return { w: Math.min(size, b.w), h: h, cy: clamp(+b.cy, -h, -0.2 * h) }; }
      } catch (e) { /* headless */ }
    }
    var w = thing && thing.kind === 'animal' ? 0.9 : 1;
    return { w: w * size, h: size, cy: -0.5 * size };
  }
  /** Size factor of a thing (size topic big / small). */
  function kOf(thing, cfg) { return thing.size ? cfg.sizeK[thing.size] || 1 : 1; }
  /** Pot geometry of a pot for a peeker of size s: rim width, rim → bracket depth, shelf board width. */
  function potW(cfg, s) { return cfg.cushionK * s; }
  function potH(cfg, s) { return cfg.potHK * cfg.cushionK * s + cfg.potBase; }
  /** Highest point of a peeker above its pad while up (overshoot 1.13 + bob), body height bh. */
  function peekTop(cfg, s, bh) { return cfg.upTopK * bh + cfg.upOver * (cfg.upTopK * bh + cfg.rimK * cfg.cushionK * s + cfg.hideGap) + cfg.bobAmp; }

  /* ---------------------------------------------------------------- layout (DESIGN §0.8)
   * Sized for n pots (the round's real count; maxDrums[age] between rounds) whose biggest is kMax × item. Candidates, the first
   * that fits wins (u = kMax × item): zig (portrait, n ≥ 3) → row at the cap → itemMin at spMin → itemMin at spTight → squeezed. */
  function computeLayout(W, H, ins, cfg, age, hudKeep, n, kMax) {
    var a = ageKey(age), portrait = H > W, phone = (portrait ? H / W : W / H) > cfg.phoneRatio, tall = H / W > cfg.tallRatio;
    n = Math.max(1, Math.round(n || cfg.maxDrums[a])); kMax = kMax || 1;
    var base = cfg.item[a], lo = cfg.itemMin[a] || base;
    var caps = tall ? [Math.max(base, cfg.itemCapTall), Math.max(base, cfg.itemCap)] : phone ? [Math.max(base, cfg.itemCap)] : [base];
    var probe = layoutTier(W, H, ins, cfg, a, hudKeep, base, cfg.spMin, n, false, kMax), usable = probe.usable, L;
    var per = function (sp) { return kMax * (sp * (n - 1) + cfg.cushionK); };
    var zigs = [], rows = [];
    caps.forEach(function (cap) {
      var row = Math.min(cap, Math.floor(usable / per(cfg.spMin)));
      if (portrait && n >= 3 && kMax === 1 && row < cap) {   // zig-zag candidates at shrinking sizes, while clearly bigger than the row
        var zi = Math.min(cap, Math.floor(usable / per(cfg.spZig)));
        for (var sz = zi; sz >= Math.max(lo, row + cfg.zigGain); sz -= 8) zigs.push([sz, cfg.spZig, true]);
      }
      if (row >= lo) { rows.push([row, cfg.spMin, false]); for (var s2 = row - 8; s2 >= lo; s2 -= 8) rows.push([s2, cfg.spMin, false]); }
    });
    rows.push([lo, cfg.spMin, false]); rows.push([lo, cfg.spTight, false]);
    // a tall bubble (2–3 lines in hudKeep) pushes the cupcake shelf down: the portrait zig-zag may then use the closer shelf gap
    var low = portrait && cfg.garlandBelowPort > cfg.garlandBelowLand ? merge(cfg, { garlandBelowPort: cfg.garlandBelowLand }) : null;
    var plan = [[cfg, zigs]];
    if (low) plan.push([low, zigs]);
    plan.push([cfg, rows]);
    if (low) plan.push([low, rows]);
    var tn = 0;
    for (var pi = 0; pi < plan.length; pi++) for (var t = 0; t < plan[pi][1].length; t++) {
      var T0 = plan[pi][1][t];
      L = layoutTier(W, H, ins, plan[pi][0], a, hudKeep, T0[0], T0[1], n, T0[2], kMax);
      L.tier = tn++;
      if (L.fits) return L;
    }
    var tiers = rows;
    var sq = Math.max(64, Math.floor(usable / per(cfg.spTight)));   // an odd viewport (never an Apple device)
    for (var s3 = Math.min(lo, sq); s3 >= 64; s3 -= 4) {
      L = layoutTier(W, H, ins, cfg, a, hudKeep, s3, cfg.spTight, n, false, kMax); L.tier = tiers.length; L.squeezed = true;
      if (L.fits) return L;
    }
    return L;
  }
  /** The HUD's measured box among the hudKeep boxes (the one in the right half; main.js passes [HUD, bubble]). */
  function hudBox(hk, W) { var best = null; for (var i = 0; i < hk.length; i++) { var b = hk[i]; if (b.x + b.w / 2 > W / 2 && (!best || b.y + b.h > best.y + best.h)) best = b; } return best; }
  function layoutTier(W, H, ins, cfg, a, hudKeep, item, spK, n, zig, kMax) {
    ins = insOf(ins);
    var portrait = H > W, tall = H / W > cfg.tallRatio, phone = (portrait ? H / W : W / H) > cfg.phoneRatio;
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
    var kh = portrait ? Math.round(cfg.pudiHPort * (tall ? cfg.pudiTallK : 1)) : cfg.pudiHLand;
    var pudi = { x: ins.left + (portrait ? cfg.pudiXPort : cfg.pudiXLand), y: groundY - cfg.pudiFeet, h: kh, w: cfg.pudiWFrac * kh };
    var pudiBox = { x: pudi.x - pudi.w / 2 - cfg.pudiPad, y: pudi.y - kh - cfg.pudiPad, w: pudi.w + 2 * cfg.pudiPad, h: kh + 2 * cfg.pudiPad };
    // the service bell on its crate (decoration): landscape right of Pudi, portrait bottom-right
    var cs = portrait ? cfg.cymSPort : cfg.cymSLand, cw = cfg.cymW * cs, ch = cfg.cymH * cs;
    var cymbal = { x: portrait ? W - ins.right - cfg.cymRightPort : pudi.x + cfg.cymOffLand, y: groundY - cfg.cymUp, s: cs, w: cw, h: ch };
    var cymbalBox = { x: cymbal.x - cw / 2, y: cymbal.y - ch, w: cw, h: ch };
    var x0 = ins.left + (portrait ? cfg.stageSide : cfg.stageX0Land), x1 = W - ins.right - (portrait ? cfg.stageSide : cfg.stageRightLand);
    var keepTop = 0;
    hk.forEach(function (b) { if (b.y + b.h < H / 2) keepTop = Math.max(keepTop, b.y + b.h); });
    var bb = bubble.y + bubble.h;
    // the cupcake shelf scales with the cookies (k = clamp(item / 112 × 1.25, 1, 1.6)); the cupcake tops (26 k above the
    // centres) stay garlandGap below the bubble and every hudKeep box
    var gk = clamp(item / 112 * cfg.garlandKK, 1, cfg.garlandKMax);
    var gy = Math.max(bb, keepTop) + Math.max(portrait ? cfg.garlandBelowPort : cfg.garlandBelowLand, cfg.garlandBoard * gk + cfg.garlandGap);
    var garland = { x0: ins.left + cfg.garlandSide, x1: W - ins.right - cfg.garlandSide, y: gy, sag: cfg.garlandSag, k: gk, board: gy + cfg.garlandBoard * gk, bottom: gy + cfg.garlandBottom * gk };
    var lanternBottom = garland.bottom;
    var topLimit = Math.max(lanternBottom + cfg.noteRoom, bb + 8, keepTop + 8);   // hit circle tops stay below this
    // floor: the lowest shelf bracket (landscape: the hedgehog trundles below; portrait: above Pudi's head and the bell)
    var floor = portrait ? Math.min(pudiBox.y + cfg.pudiPad, cymbalBox.y, groundY) - cfg.floorClear : groundY - cfg.floorLand;
    var hitPad = (tall || phone) ? Math.max(cfg.hitPad, cfg.hitDiaPhone / 2 - cfg.hitK * item) : cfg.hitPad, hitMin = (tall || phone) ? cfg.hitDiaPhone / 2 : 0;
    var hr = function (s) { return Math.max(cfg.hitK * s + hitPad, hitMin); };
    var u = kMax * item, cushion = { w: potW(cfg, item), h: potH(cfg, item) };
    var usable = x1 - x0;
    var L = { W: W, H: H, ins: ins, portrait: portrait, tall: tall, phone: phone, groundY: groundY, bubble: bubble, hud: hud,
      pudi: pudi, pudiBox: pudiBox, cymbal: cymbal, cymbalBox: cymbalBox, stage: { x0: x0, x1: x1, y: 0 }, pads: [],
      garland: garland, lanterns: [], item: item, spK: spK, kMax: kMax, cushion: cushion, maxSize: u, usable: usable,
      hitPad: hitPad, hitMin: hitMin, hitR: hr(item), n: n, zig: !!zig, beat: null, topLimit: topLimit, lanternBottom: lanternBottom,
      floor: floor, cymFloor: cymbalBox.y - cfg.cymClear, keepTop: keepTop, band: null,
      safe: { x: ins.left, y: ins.top, w: W - ins.left - ins.right, h: H - ins.bottom - ins.top } };
    L.keep = [{ x: bubble.x, y: bubble.y, w: bubble.w, h: bubble.h, kind: 'bubble' }, { x: hud.x, y: hud.y, w: hud.w, h: hud.h, kind: 'hud' }];
    hk.forEach(function (b) { b.kind = 'hudKeep'; L.keep.push(b); });
    // the leap ceiling: a leaping friend is drawn over everything, so it may pass in front of the cupcake shelf, but never under
    // the bubble / HUD / any top keep box (or off the top)
    var ceil = ins.top;
    L.keep.forEach(function (b) { if (b.y + b.h < H / 2) ceil = Math.max(ceil, b.y + b.h); });
    L.leapCeil = ceil + cfg.leapClear;
    var vmid = (lanternBottom + floor) / 2, fits;
    var padTop = function (s) { return padTopOf(L, cfg, s, s); };
    var padLow = function (s, fl) { return fl - potH(cfg, s); };
    var span = kMax * item * (spK * (n - 1) + cfg.cushionK);
    var lowest = padLow(u, floor), highest = padTop(u);
    if (zig) {   // two rows: the upper row's shelf brackets stay above the lower row's peekers (+ zigGap)
      L.zigDy = potH(cfg, u) + Math.max(peekTop(cfg, u, u), cfg.hitCK * u + hr(u)) + cfg.zigGap;
      L.base = lowest - cfg.zigJit; fits = L.base - L.zigDy - cfg.zigJit >= highest;
      if (fits && portrait) L.base = clamp(vmid + L.zigDy / 2 + 0.2 * u, highest + L.zigDy + cfg.zigJit, lowest - cfg.zigJit);
    } else if (lowest - 2 * cfg.stagger >= highest) {
      L.base = lowest - cfg.stagger; fits = true;
      if (portrait) L.base = clamp(vmid + 0.2 * u, highest + cfg.stagger, lowest - cfg.stagger);   // centred band
    } else if (lowest >= highest) { L.base = (lowest + highest) / 2; L.tight = true; fits = true; }   // no room to stagger: one height
    else { L.base = lowest; fits = false; }
    // landscape: a pot over the bell keeps its brackets above the bell top
    var sp0 = n <= 1 ? 0 : clamp((usable - cfg.cushionK * u) / (n - 1), spK * u, (zig ? cfg.spMin : cfg.spMax) * u), xFirst = (x0 + x1) / 2 - (n - 1) / 2 * sp0;
    if (!portrait && Math.abs(xFirst - cymbal.x) < cymbal.w / 2 + shelfOf(cfg, u, sp0, zig) / 2 + 10 && padLow(u, L.cymFloor) < highest) {
      L.stage.x0 = x0 = Math.max(x0, cymbalBox.x + cymbalBox.w + 10 + (cfg.shelfK - 1) / 2 * potW(cfg, u)); L.usable = usable = x1 - x0; L.cymShift = true;
    }
    fits = fits && span <= usable + 1e-6;
    L.fits = fits;
    L.stage.y = L.base;
    L.band = { x: x0 - 20, y: topLimit - 10, w: x1 - x0 + 40, h: Math.max(60, floor + 20 - (topLimit - 10)) };
    return L;
  }
  /** Highest allowed pad (smallest y) for a peeker of size s (body height bh): its hit circle top below topLimit, and room for a
   *  somersault leap of at least leapMinK × s below the cupcake shelf. */
  function padTopOf(L, cfg, s, bh) {
    var hitTop = L.topLimit + cfg.hitCK * s + hitROf(L, cfg, s);
    var leapTop = L.leapCeil + cfg.leapSpinK * s + (0.5 - cfg.upBottomK) * bh + cfg.leapMinK * s;
    return Math.max(hitTop, leapTop, L.topLimit + peekTop(cfg, s, bh));
  }
  /** The shelf board width under a pot of size s when neighbours are sp apart (never wider than 1.2 × the rim; a gap of
   *  shelfGap to the neighbour's board; zig-zag rows: same-row neighbours are 2 sp apart). */
  function shelfOf(cfg, s, sp, zig) {
    var full = cfg.shelfK * potW(cfg, s);
    if (!(sp > 0)) return full;
    return Math.max(potW(cfg, s) * 1.02, Math.min(full, (zig ? 2 * sp : sp) - cfg.shelfGap));
  }
  /** The hit radius of a peeker of size s: 0.62 s + hitPad, at least hitDiaPhone / 2 on phones / tall screens. */
  function hitROf(L, cfg, s) { return Math.max(cfg.hitK * s + L.hitPad, L.hitMin || 0); }
  /**
   * Pads (pot RIM centres) for n pots: centred on the stage, spacing clamp((usable − rim) / (n − 1), spK × u, spMax × u)
   * (zig-zag ≤ spMin × u); heights staggered per round seed (± stagger, neighbours ≥ staggerMin apart; zig-zag: alternate rows
   * zigDy apart), then clipped per pot to [hit circle / leap room below the cupcake shelf, shelf brackets above the floor / the
   * bell]. sizes = [{size, box}] (optional, else the biggest peeker).
   */
  function padsFor(L, n, cfg, seed, sizes, flat) {
    cfg = cfg || CONFIG;
    var u = L.kMax * L.item, foot = cfg.cushionK * u, mid = (L.stage.x0 + L.stage.x1) / 2, out = [], i;
    var sp = n <= 1 ? 0 : L.zig ? clamp((L.usable - foot) / (n - 1), L.spK * u, cfg.spMin * u) : clamp((L.usable - foot) / (n - 1), L.spK * u, cfg.spMax * u);
    var rr = new PB.RNG(((seed === undefined ? 1 : seed) ^ 0x2c1b3a77) >>> 0), prev = null, A = cfg.stagger, first = rr.chance(0.5) ? 0 : 1;
    for (i = 0; i < n; i++) {
      var x = mid + (i - (n - 1) / 2) * sp, sz = sizes && sizes[i] ? sizes[i] : { size: u, box: { h: u, cy: -0.5 * u, w: u } };
      var s = sz.size, bx = sz.box, shelf = shelfOf(cfg, s, sp, L.zig);
      var lo = padTopOf(L, cfg, s, bx.h);   // highest allowed pad (smallest y)
      var fl = L.floor;
      if (!L.portrait && Math.abs(x - L.cymbal.x) < L.cymbal.w / 2 + shelf / 2 + 10) fl = Math.min(fl, L.cymFloor);
      var hi = fl - potH(cfg, s);                                                   // lowest allowed pad
      var y;
      if (n === 1 || flat) y = L.base;
      else if (L.zig) y = L.base - ((i + first) % 2 ? L.zigDy : 0) + rr.float(-cfg.zigJit, cfg.zigJit);
      else if (L.tight) y = L.base;
      else {
        var v = -1e9;
        for (var t = 0; t < 24 && v < -1e8; t++) { var q = rr.float(-A, A); if (prev === null || Math.abs(q - prev) >= cfg.staggerMin - 1e-6) v = q; }
        if (v < -1e8) v = prev >= 0 ? -A : A;
        prev = v; y = L.base + v;
      }
      out.push({ x: x, y: clamp(y, lo, Math.max(lo, hi)), lo: lo, hi: hi, clipped: y < lo || y > hi, shelfW: shelf, sp: sp });
    }
    if (flat && n > 1) {   // size rounds: every pot on ONE line so big and small compare at a glance
      var mlo = -1e9, mhi = 1e9;
      out.forEach(function (p) { mlo = Math.max(mlo, p.lo); mhi = Math.min(mhi, p.hi); });
      if (mlo <= mhi) out.forEach(function (p) { p.y = clamp(L.base, mlo, mhi); p.clipped = false; p.flat = true; });
    }
    return out;
  }
  /** n cupcake centres, evenly spaced along the (flat) display shelf. */
  function lanternsFor(L, n) {
    var G = L.garland, out = [];
    for (var i = 0; i < n; i++) out.push({ x: lerp(G.x0, G.x1, (i + 1) / (n + 1)), y: G.y });
    return out;
  }
  /** The y the sparrow's feet stand on (the display board top). */
  function boardY(G) { return G.board !== undefined ? G.board : G.y + CONFIG.garlandBoard; }

  // ------------------------------------------------------------------ World
  function World(opts) {
    opts = opts || {};
    this.cfg = merge(CONFIG, opts.config);
    this.seed = opts.seed !== undefined ? opts.seed : 1;
    this.rng = new PB.RNG(this.seed);
    this._crng = new PB.RNG((PB.RNG.hash(this.seed) ^ 0x51ed27) >>> 0);   // cosmetic randomness (looks, blinks, surprises)
    this._prng = new PB.RNG((PB.RNG.hash(this.seed) ^ 0x7ea5b0) >>> 0);   // the peekaboo rhythm
    this.age = PB.Content.ageOf(opts.age !== undefined ? opts.age : 4);
    this.lang = opts.lang === 'vi' ? 'vi' : 'en';
    this._pendingAge = this.age; this._pendingLang = this.lang;
    this.state = 'menu'; this.phase = null;
    this.level = 0; this.levels = []; this.topic = null; this.weather = 0;
    this.round = 0; this.roundsPerLevel = this.cfg.roundsPerLevel;
    this.stars = 0; this.levelStars = 0; this.roundStars = 0; this.misses = 0; this.stepMisses = 0; this.streak = 0;
    this.time = 0; this.stateTime = 0; this.phaseTime = 0; this.alpha = 0; this._acc = 0;
    this.cur = null; this.step = -1; this.talk = null; this.talkAnswered = null;
    this.drums = []; this.lanterns = []; this.notes = []; this.songs = []; this.fireflies = [];
    this.lamb = null; this.bird = null; this.hintHand = null; this.assistId = null; this.card = null;
    this.cymbal = { tilt: 0, vtilt: 0, ring: 0, _ptilt: 0 };
    this.wind = 0;   // kept for API compatibility (indoors: unused)
    this.pudi = { x: 0, y: 0, h: 200, w: 124, mood: 'idle', moodT: 0, blinkT: 3, blink: false, look: 0, lookX: 0, hop: 0, _phop: 0, _hopT: -1 };
    this.finger = { x: 0, y: 0, down: false };
    this.hudKeep = opts.hudKeep || null; this.lastTopics = null; this.surprise = null; this._surpriseOff = 0; this._surpriseRound = 1;
    this.events = []; this.sessions = 0;
    this._idleN = 0; this._idleT = 0; this._idleGap = this.cfg.idleTime; this._lastHintT = -1e9; this.levelStartTime = 0;
    this._talkAskT = 0; this._talkAsks = 0; this._g = null;
    this._usedKeys = []; this._prevAns = null; this._prevAnsRun = 0; this._stepDone = false; this._waitAsk = -1; this._noProg = 0;
    this._view = null; this._vp = null; this._lastNote = -1; this._lit = 0; this._song = null; this._lookT = 0; this._lookX = 0;
    this.setViewport(opts.width || 1280, opts.height || 720, opts.ins || null);
  }
  World.logicalSize = logicalSize;
  World.computeLayout = function (W, H, ins, cfg, age, hudKeep, n, kMax) { return computeLayout(W, H, ins, merge(CONFIG, cfg), age === undefined ? 4 : age, hudKeep, n, kMax); };
  World.padsFor = function (L, n, cfg, seed, sizes, flat) { return padsFor(L, n, merge(CONFIG, cfg), seed, sizes, flat); };
  World.lanternsFor = lanternsFor;
  World.bodyBox = bodyBox;
  World.kickFor = kickFor;
  World.arc = arc;
  World.segHit = segHit;
  World.potH = function (s, cfg) { return potH(merge(CONFIG, cfg), s); };

  var P = World.prototype;
  /** true while a first contact on the asked peeker would be judged right now (round, play phase, the step open). */
  Object.defineProperty(P, 'interactive', { get: function () { return this.state === 'round' && this.phase === 'play' && !this._stepDone; } });
  Object.defineProperty(P, 'stepInfo', { get: function () { return this.cur && this.step >= 0 ? this.cur.steps[this.step] || null : null; } });
  P._emit = function (e) { this.events.push(e); };
  P.drainEvents = function () { var e = this.events; this.events = []; return e; };
  P.setAge = function (a) { this._pendingAge = PB.Content.ageOf(a); };
  P.setLang = function (l) { this._pendingLang = l === 'vi' ? 'vi' : 'en'; };
  P._setState = function (s) { this.state = s; this.stateTime = 0; };
  P._setPhase = function (p) { this.phase = p; this.phaseTime = 0; };
  P._mood = function (m, t) { this.pudi.mood = m; this.pudi.moodT = t || this.cfg.moodTime[m] || 1; };
  P._hop = function () { this.pudi._hopT = 0; };
  P.skipTalk = function () { if (this.state === 'talk') this._levelDone(); };
  /** Kept for API compatibility (main calls it with weather.ambient.wind); indoors nothing sways with it. */
  P.setWind = function (wv) { this.wind = isFinite(wv) ? clamp(Math.abs(+wv), 0, 1) : 0; };
  P.drumById = function (id) { for (var i = 0; i < this.drums.length; i++) if (this.drums[i].id === id) return this.drums[i]; return null; };
  P._pudiMouth = function () { var B = this.layout.pudi; return { x: B.x + 0.18 * B.h, y: B.y - 0.62 * B.h }; };
  P._assistAfter = function () { return this.age <= this.cfg.assistMaxAge ? this.cfg.assistAfterYoung : this.cfg.assistAfter; };
  P._bandCentre = function () {
    var b = this.layout.band, n = 0, sy = 0;
    for (var i = 0; i < this.drums.length; i++) { var c = this.drums[i]; if (c.state !== 'gone') { sy += c.hy; n++; } }
    return { x: b.x + b.w / 2, y: n ? sy / n : b.y + b.h / 2 };
  };

  /** The current question {promptKey, params, mode, step, nameKind, nameValue, need} (enter / play), else null. */
  P.prompt = function () {
    if (this.state !== 'round' || !this.cur || (this.phase !== 'play' && this.phase !== 'enter')) return null;
    var i = Math.max(0, this.step), s = this.cur.steps[i];
    if (!s) return null;
    return { promptKey: s.promptKey, params: s.params, mode: s.mode, step: i, nameKind: s.nameKind, nameValue: s.nameValue, need: s.need };
  };

  // ---------------------------------------------------------------- geometry + test hooks (logical px)
  P._hitR = function (c) { return hitROf(this.layout, this.cfg, c.size); };
  /** The core (judged at once): r = 0.42 × size + 8 about the hit centre. */
  P._coreR = function (c) { return this.cfg.coreK * c.size + this.cfg.corePad; };
  P._coreSet = function (x, y) {
    var o = {};
    for (var i = 0; i < this.drums.length; i++) { var q = this.drums[i]; if (this._judgeable(q) && hyp(x - q.hx, y - q.hy) <= this._coreR(q)) o[q.id] = true; }
    return o;
  };
  /** The pot's tap box {x, y, w, h} (rim top … shelf brackets). */
  P._cushionBox = function (c) {
    var p = this.cfg.cushionHitPad, top = c.padY - this.cfg.rimK * c.cushionW;
    return { x: c.padX - c.cushionW / 2 - p, y: top - p, w: c.cushionW + 2 * p, h: c.padY + c.cushionH - top + 2 * p };
  };
  /** The peeker's hit circle {x, y, r}: at (padX, padY − 0.32 size), r = 0.62 size + hitPad — covers the pot and the peeker,
   *  up or down. */
  P.drumHit = function (id) { var c = this.drumById(id); return c && c.state !== 'gone' ? { x: c.hx, y: c.hy, r: this._hitR(c) } : null; };
  /** A pot can be pressed (its peeker up, hidden or done). */
  P._touchable = function (c) { return c.state === 'stand'; };
  /** Its peeker is up enough to be judged (up ≥ tapUpMin) and not leaping. */
  P._judgeable = function (c) { return c.state === 'stand' && c.up >= this.cfg.tapUpMin && c.pk !== 'leap'; };
  /** Up enough to aim at NOW (answer(), the bot): up ≥ 0.6 and not ducking / leaping. */
  P._aimable = function (c) { return c.state === 'stand' && c.up >= this.cfg.answerUpMin && (c.pk === 'up' || c.pk === 'rise'); };
  /** The pot under (x, y): inside its hit circle or its pot box; the nearest hit centre wins. */
  P._drumAt = function (x, y) {
    var best = null, bd = 1e9;
    for (var i = 0; i < this.drums.length; i++) {
      var c = this.drums[i];
      if (!this._touchable(c)) continue;
      var d = hyp(x - c.hx, y - c.hy), ok = d <= this._hitR(c) || inBox(this._cushionBox(c), x, y);
      if (ok && d < bd) { bd = d; best = c; }
    }
    return best;
  };
  P.pudiHit = function () { var b = this.layout.pudiBox; return { x: b.x, y: b.y, w: b.w, h: b.h, cx: b.x + b.w / 2, cy: b.y + b.h / 2 }; };
  /** The bell's tap box {x, y (top-left), w, h, cx, cy}. */
  P.cymbalHit = function () { var b = this.layout.cymbalBox; return { x: b.x, y: b.y, w: b.w, h: b.h, cx: b.x + b.w / 2, cy: b.y + b.h / 2 }; };
  /** The pot stage {x0, x1, y (mean pad), band}. */
  P.stageHit = function () { var L = this.layout; return { x0: L.stage.x0, x1: L.stage.x1, y: L.stage.y, band: L.band }; };
  P._clearOfKeep = function (x, y, r) { var K = this.layout.keep; for (var k = 0; k < K.length; k++) if (inBox(K[k], x, y, r * 0.5)) return false; return true; };
  P.lambHit = function () {
    var g = this.lamb, L = this.layout, cfg = this.cfg;
    if (!g || (g.state !== 'walk' && g.state !== 'sniff') || g.x < L.ins.left + 30 || g.x > L.W - L.ins.right - 30) return null;
    var c = { x: g.x, y: g.y - cfg.lambLift, r: L.phone || L.tall ? cfg.lambRPhone : cfg.lambR };
    return this._drumAt(c.x, c.y) ? null : c;
  };
  P.birdHit = function () {
    var b = this.bird, cfg = this.cfg, L = this.layout;
    if (!b || b.state !== 'perch') return null;
    var c = { x: b.x, y: b.y - cfg.birdLift, r: L.phone || L.tall ? cfg.birdRPhone : cfg.birdR };
    return this._drumAt(c.x, c.y) ? null : c;
  };
  P.fireflyHit = function () {
    var L = this.layout, r = this.cfg.fireflyR;
    for (var i = 0; i < this.fireflies.length; i++) {
      var f = this.fireflies[i];
      if (f.state !== 'drift' || f.y < L.ins.top + 10 || f.x < L.ins.left + 10 || f.x > L.W - L.ins.right - 10) continue;
      if (this._drumAt(f.x, f.y) || !this._clearOfKeep(f.x, f.y, r)) continue;
      return { x: f.x, y: f.y, r: r, i: i };
    }
    return null;
  };
  P._fireflyAt = function (x, y) {
    var r = this.cfg.fireflyR, best = null, bd = 1e9;
    for (var i = 0; i < this.fireflies.length; i++) { var f = this.fireflies[i], d = hyp(x - f.x, y - f.y); if (f.state === 'drift' && d <= r && d < bd) { bd = d; best = f; } }
    return best;
  };
  /**
   * What to touch next:
   *   {drum: id}             in play, the asked peeker is up (up ≥ 0.6, rising / up) — tap drumHit(id) NOW;
   *   {wait: true, drum: id} in play, the asked peeker is hidden / peeking / ducking — wait (tests: run the world until
   *                          answer().wait is gone; it is never hidden longer than targetDownMax 1.2 s). Tapping its pot now
   *                          is a neutral 'peek' (it pops up at once);
   *   {song: true}           while the party waits for its first touch;  null otherwise.
   */
  P.answer = function () {
    if (this.state === 'roundDone' && this.phase === 'song' && this._song && !this._song.started) return { song: true };
    if (!this.interactive) return null;
    var s = this.stepInfo, first = null;
    if (!s) return null;
    for (var i = 0; i < s.targets.length; i++) {
      var c = this.drumById(s.targets[i]);
      if (!c || c.done) continue;
      if (!first) first = c;
      if (this._aimable(c)) return { drum: c.id };
    }
    return first ? { wait: true, drum: first.id } : null;
  };
  /** The asked peeker (find: the target; findAll: the first target not found yet). */
  P._askedDrum = function () {
    var s = this.stepInfo;
    if (!s) return null;
    for (var i = 0; i < s.targets.length; i++) { var c = this.drumById(s.targets[i]); if (c && !c.done) return c; }
    return null;
  };
  P._isTarget = function (c) { var s = this.stepInfo; return !!(s && s.targets.indexOf(c.id) >= 0 && !c.done); };

  // ---------------------------------------------------------------- viewport
  P.setViewport = function (W, H, ins) { this._view = { W: W, H: H, ins: insOf(ins) }; this._relayout(false); };
  P._shape = function () {
    var cfg = this.cfg, n = this.drums.length || Math.min(cfg.maxDrums[this.age], this._drumCap()), k = 1;
    for (var i = 0; i < this.drums.length; i++) k = Math.max(k, kOf(this.drums[i].thing, cfg));
    return { n: n, k: k };
  };
  /** The most pots a round may have on this screen: ages ≥ 5 on phones / tall portrait screens get ≤ 4. */
  P._drumCap = function () {
    var v = this._view, cfg = this.cfg, portrait = v.H > v.W, phone = (portrait ? v.H / v.W : v.W / v.H) > cfg.phoneRatio, tall = v.H / v.W > cfg.tallRatio;
    return this.age >= 5 && (phone || tall) ? cfg.phoneMaxDrums : 5;
  };
  P._relayout = function (force) {
    var v = this._view, sh = this._shape();
    var key = v.W + 'x' + v.H + ':' + JSON.stringify(v.ins) + ':' + this.age + ':' + sh.n + ':' + sh.k + ':' + JSON.stringify(this.hudKeep || null);
    if (key === this._vp && !force) return false;
    var had = !!this.layout;
    this._vp = key;
    this.layout = computeLayout(v.W, v.H, v.ins, this.cfg, this.age, this.hudKeep, sh.n, sh.k);
    this.layout.hudKeep = keepBoxes(this.hudKeep);
    var K = this.layout.pudi;
    this.pudi.x = K.x; this.pudi.y = K.y; this.pudi.h = K.h; this.pudi.w = K.w;
    this.layout.pads = padsFor(this.layout, sh.n, this.cfg, this.cur ? this.cur.seed : 1, null, !!(this.cur && this.cur.topic === 'size'));
    this.layout.lanterns = lanternsFor(this.layout, this.lanterns.length);
    if (had) this._snapAll();
    return true;
  };
  /** Rotation / resize mid-round: cancel the gesture, pots re-placed (deterministic per round), peekers keep their state
   *  (up, hop, spin, springs), cupcakes move, dollops in flight retarget, surprises re-placed. */
  P._snapAll = function () {
    var i, L = this.layout, self = this;
    this.cancelDrag();
    if (this.drums.length) {
      this._placeDrums();
      this.drums.forEach(function (c) { self._pose(c); self._twinDrum(c); });
    }
    for (i = 0; i < this.lanterns.length; i++) { var ln = this.lanterns[i], p = L.lanterns[i]; ln.x = p.x; ln.y = p.y; }
    for (i = 0; i < this.notes.length; i++) {
      var n = this.notes[i], to = L.lanterns[n.lantern] || { x: n.x1, y: n.y1 }, T = Math.max(0.3, n.T - n.t);
      n.x = clamp(n.x, 0, L.W); n.y = clamp(n.y, 0, L.H);
      n.f = arc(n.x, n.y, to.x, to.y, T, this.cfg.noteApex * 0.5, 0, L.ins.top + 8);
      n.x0 = n.x; n.y0 = n.y; n.x1 = to.x; n.y1 = to.y; n.T = n.t + T; n.t0 = n.t; n._px = n.x; n._py = n.y;
    }
    if (this.lamb) { var hg = this.lamb; hg.y = hg._py = this._lambY(); hg.stopX = this._lambStop(); if (hg.state !== 'walk' && hg.state !== 'leave') hg.x = hg._px = hg.stopX; }
    if (this.bird) { var b = this.bird; this._birdPlan(); if (b.state === 'perch') { b.x = b._px = b.perchX + b.hopX; b.y = b._py = boardY(L.garland); } else if (b.f && b.state === 'fly') { b.f = arc(b.x, b.y, b.perchX, b.perchY, Math.max(0.3, b.f.T - b.ft), 40, 0); b.ft = 0; } }
    if (this.fireflies.length) this._fireflyAnchors();
    this.hintHand && this._stepHint(0);
  };
  /** Pads, sizes, boxes, pots of the round's peekers (heights staggered per round seed); leap heights below the cupcake shelf. */
  P._placeDrums = function () {
    var L = this.layout, cfg = this.cfg, n = this.drums.length;
    var sizes = this.drums.map(function (c) { var s = Math.floor(L.item * kOf(c.thing, cfg)); return { size: s, box: bodyBox(c.thing, s) }; });
    L.pads = padsFor(L, n, cfg, this.cur ? this.cur.seed : 1, sizes, !!(this.cur && this.cur.topic === 'size'));
    var top = 1e9, bot = -1e9, sy = 0, self = this;
    this.drums.forEach(function (c, i) {
      var z = sizes[i], p = L.pads[i];
      c.i = i; c.size = z.size; c.bw = z.box.w; c.bh = z.box.h; c.bcy = z.box.cy;
      c.cushionW = potW(cfg, c.size); c.cushionH = potH(cfg, c.size); c.shelfW = p.shelfW;
      c.padX = p.x; c.padY = c.padBase = p.y;
      c.clipY = p.y + cfg.rimK * c.cushionW;
      c.hideDepth = cfg.upTopK * c.bh + cfg.rimK * c.cushionW + cfg.hideGap;
      c.hx = p.x; c.hy = p.y - cfg.hitCK * c.size;
      // the leap: the spinning body's top stays below the bubble / HUD (+ leapClear); it may pass in front of the cupcakes
      var restCy = p.y + cfg.upBottomK * c.bh - c.bh / 2, lim = restCy - cfg.leapSpinK * c.size - L.leapCeil;
      c.leapPeak = Math.max(0, Math.min(cfg.leapK * c.size + cfg.leapAdd, lim));
      top = Math.min(top, c.hy - hitROf(L, cfg, c.size)); bot = Math.max(bot, p.y + c.cushionH); sy += p.y;
      void self;
    });
    if (n) {
      L.stage.y = sy / n;
      var y0 = Math.min(top, L.topLimit) - 10;
      L.band = { x: L.stage.x0 - 20, y: y0, w: L.stage.x1 - L.stage.x0 + 40, h: bot + 20 - y0 };
    }
  };

  // ---------------------------------------------------------------- session flow
  P.newSession = function (opts) {
    this.age = this._pendingAge; this.lang = this._pendingLang;
    this._relayout(false);
    this.sessions++;
    this._clearRound(); this.cur = null; this.state = 'menu';
    var last = (opts && opts.lastTopics) || this.lastTopics || null;
    this.levels = PB.Content.topicsFor(this.age, this.rng, last);
    this._surpriseOff = this.rng.int(0, Math.max(0, this.cfg.surpriseTypes.length - 1));
    this.stars = 0; this.songs = []; this._prevAns = null; this._prevAnsRun = 0;
    this.weather = 0;
    this._emit({ type: 'session', levels: this.levels.slice() });
    this.startLevel(0);
  };
  P._clearRound = function (keep) {
    this.drums = []; this.lanterns = []; this.notes = []; this.step = -1; this._g = null; this.finger.down = false;
    if (!keep || !this.lamb || this.lamb.state !== 'leave') this.lamb = null;
    if (!keep || !this.bird || this.bird.state !== 'leave') this.bird = null;
    this.fireflies = keep ? this.fireflies.filter(function (f) { return f.state === 'zip'; }) : [];
    this.hintHand = null; this.assistId = null; this.card = null;
    this._stepDone = false; this._waitAsk = -1; this._song = null; this._lit = 0;
    this._lambNext = -1; this._birdNext = -1; this._firefliesNext = -1;
    this.layout.lanterns = [];
  };
  P.startLevel = function (i) {
    if (!this.levels.length) this.levels = PB.Content.topicsFor(this.age);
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
  P._surpriseType = function () {
    var ST = this.cfg.surpriseTypes;
    if (!ST || !ST.length) return null;
    if (this.level === this.cfg.nightLevel && this.cfg.nightSurprise) return this.cfg.nightSurprise;
    return ST[(this.level + this._surpriseOff) % ST.length];
  };
  /** Cupcakes of a round: one per target. */
  function notesOf(cur) { return cur.steps.reduce(function (s, st) { return s + st.need; }, 0); }

  P._beginRound = function () {
    var cfg = this.cfg, self = this, L;
    var rr = new PB.RNG((this.rng.next() * 4294967296) >>> 0);
    var sp = this.round === this._surpriseRound && this.round > 0 ? this._surpriseType() : null;
    var el = this.time - this.levelStartTime, sb = cfg.shortBudget, short = !!(sb && this.round > 0 && el > sb[Math.min(this.round, sb.length - 1)]);
    var cur = PB.Content.makeRound(this.topic, { age: this.age, lang: this.lang, rng: rr, roundIndex: this.round, surprise: sp, short: short, level: this.level, maxDrums: this._drumCap(),
      usedKeys: this._usedKeys, prevAns: this._prevAns, prevAnsRun: this._prevAnsRun });
    this._usedKeys.push(cur.key);
    this._clearRound(true);
    this.cur = cur; this.surprise = cur.surprise;
    this.misses = 0; this.stepMisses = 0; this.streak = 0; this._noProg = 0;
    var br = new PB.RNG(((cur.seed || 1) ^ 0x7f4a7c15) >>> 0), pot0 = br.int(0, 3);   // per-round cosmetic phases; pot kinds
    this.drums = cur.drums.map(function (q, i) {
      return { id: q.id, i: i, thing: q.thing, note: q.note, target: q.target, potKind: (pot0 + i) % 4, size: 0, bw: 0, bh: 0, bcy: 0, cushionW: 0, cushionH: 0, shelfW: 0,
        padX: 0, padBase: 0, padY: 0, clipY: 0, hideDepth: 0, hx: 0, hy: 0, leapPeak: 0, x: 0, y: 0, cx: 0, cy: 0,
        state: 'enter', done: false, up: 0, vup: 0, pk: 'hidden', face: 'idle', look: 0, blink: 0, spin: 0, hop: 0, vy: 0, air: false, bob: 0, front: false,
        ring: 0, dull: 0, glow: 0, potGlow: 0, sparkle: 0, sq: 1, vsq: 0, skin: 0, skinPh: 0, tilt: 0, vtilt: 0, tiltW: cfg.tiltOmega, tiltZ: cfg.tiltZeta,
        dent: 0, vdent: 0, cushionPop: 0, count: -1, dim: 0, pop: 0, alpha: 1,
        _bobPh: br.float(0, TAU), _bobT: br.float(cfg.bobPeriod[0], cfg.bobPeriod[1]), _pkT: 0, _pkFrom: 0, _pkU: 0, _quick: false, _faceT: 0,
        _lookTgt: 0, _lookT: br.float(0.5, 1.5), _blinkT: br.float(1, 3), _blinkU: -1, _upLeft: 0, _downLeft: 0, _judgedT: -1e9, _hitT: -1e9,
        _glowT: 0, _flashT: 0, _countT: 0, _leap: null, _wrongT: -1, _hideMin: 0, _stayT: -1, _peekAt: 0, _cushAt: cfg.cushionDelay + i * cfg.cushionStagger,
        _outAt: 0, _outT: -1, _peeked: false, _hiddenT: 0, _giggleT: 0, _turned: false, _downEv: false, _sparkleT: 0, _spinDir: 1, _noteLi: -1,
        _px: 0, _py: 0, _pcx: 0, _pcy: 0, _psq: 1, _ptilt: 0, _pdent: 0, _pskin: 0, _ppop: 0, _pcushionPop: 0, _palpha: 1, _pup: 0, _pspin: 0, _phop: 0 };
    });
    var n = this.drums.length, potsDone = cfg.cushionDelay + (n - 1) * cfg.cushionStagger + cfg.peekAfterPots;
    this.drums.forEach(function (c, i) { c._peekAt = potsDone + i * cfg.peekStagger; });
    this._roundAssisted = false;
    this._relayout(false); L = this.layout;
    this._placeDrums();
    this.drums.forEach(function (c) { c._spinDir = c.padX <= L.W / 2 ? 1 : -1; self._pose(c); self._twinDrum(c); });
    var nL = notesOf(cur);
    L.lanterns = lanternsFor(L, nL);
    this.lanterns = L.lanterns.map(function (p) { return { x: p.x, y: p.y, lit: 0, color: null, swing: 0, vswing: 0, flash: 0, _plit: 0, _pswing: 0, _litT: 0 }; });
    var lastPop = this.drums.length ? this.drums[n - 1]._peekAt + cfg.peekIn + cfg.peekHold : 0;
    this._enterTime = Math.max(cfg.enterMin, lastPop + cfg.enterTail);
    this._idleT = 0; this._idleGap = cfg.idleTime; this._idleN = 0;
    this._setState('round'); this._setPhase('enter');
    this._mood('happy', 1.2);
    var bc = this._bandCentre();
    this._emit({ type: 'round', round: this.round, topic: this.topic, surprise: cur.surprise, drums: this.drums.length, lanterns: nL,
      steps: cur.steps.length, mode: cur.steps[0].mode, short: cur.short, key: cur.key, x: bc.x, y: bc.y });
  };

  /** Ask the current step: the asked peeker is up (a quick peek-up if needed) and stays up ≥ its up time. */
  P._ask = function (first) {
    var cfg = this.cfg, cur = this.cur, s = this.stepInfo, self = this;
    if (!s) { this._startSong(); return; }
    this._stepDone = false; this._waitAsk = -1; this.stepMisses = 0; this._noProg = 0; this._disarm();
    this._idleT = 0; this._idleGap = cfg.idleTime; this._idleN = 0;
    if (this.hintHand) this.hintHand = null;
    s.targets.forEach(function (id) {
      var c = self.drumById(id);
      if (!c || c.done) return;
      if (c.pk !== 'rise' && c.pk !== 'up') self._peekUp(c, true);
      c._upLeft = self._upTime() + cfg.askHold;
    });
    this._mood('beat', cfg.askBeat);   // peekaboo! (paws over the eyes) while Pudi asks
    var M = this._pudiMouth();
    this._emit({ type: 'ask', promptKey: s.promptKey, params: s.params, mode: s.mode, step: this.step, steps: cur.steps.length, first: !!first, round: this.round,
      nameKind: s.nameKind, nameValue: s.nameValue, need: s.need, x: M.x, y: M.y });
    var notes = notesOf(cur), late = Math.max(2, notes * cfg.surpriseStepS - 1);
    var young = this.age <= cfg.surpriseYoungAge;
    var at = function (r) { var v = self._crng.float(r[0], r[1]); return young ? cfg.surpriseYoungAt : Math.min(v, late); };
    if (first && this.surprise === 'lamb') this._lambNext = at(cfg.lambAt);
    if (first && this.surprise === 'bird') this._birdNext = at(cfg.birdAt);
    if (first && this.surprise === 'fireflies') this._firefliesNext = at(cfg.firefliesAt);
  };

  P._startTalk = function () {
    var rr = new PB.RNG((this.rng.next() * 4294967296) >>> 0);
    this.talk = PB.Content.makeTalk(this.topic, { age: this.age, lang: this.lang, rng: rr, level: this.level });
    this.talk.glowAnswer = false;
    this.talkAnswered = null; this._talkAskT = 0; this._talkAsks = 0;
    this.cur = null; this.phase = null;
    this._clearRound();
    this._relayout(false);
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

  // ---------------------------------------------------------------- input (logical px; ONE active pointer; a gesture = down … up)
  P._touch = function () { this._idleT = 0; this._idleGap = this.cfg.idleTime; };
  /**
   * pointerDown(x, y) → 'drum' (the first contact: judged in play) | 'peek' (a pot whose peeker is hidden: it peeks up at once —
   * neutral, never judged) | 'song' (starts the party wave) | 'brush' (outside the judged moment; a done pot: a soft "tok") |
   * 'lamb' | 'bird' | 'firefly' | 'pudi' (poke fires on release) | 'cymbal' (the bell: a soft ding, never progress) | 'soft' |
   * 'early' (during enter, nothing judgeable under the finger) | null. A pot under the finger always wins over a surprise.
   */
  P.pointerDown = function (x, y) {
    if (this._g || (this.state !== 'round' && this.state !== 'roundDone')) return null;
    this.finger.x = x; this.finger.y = y; this.finger.down = true;
    var cfg = this.cfg, L = this.layout, ph = this.phase, c = this._drumAt(x, y);
    var g = this._g = { x0: x, y0: y, x: x, y: y, t: this.time, judged: false, kind: 'gesture', maxD: 0, inside: {}, vx: 0, result: null,
      core: this._coreSet(x, y), deferred: null, on: c ? c.id : null };
    for (var i = 0; i < this.drums.length; i++) { var q = this.drums[i]; if (this._judgeable(q) && hyp(x - q.hx, y - q.hy) <= this._hitR(q)) g.inside[q.id] = true; }
    this._touch();
    var play = this.state === 'round' && ph === 'play';
    if (play && this.assistId && inBox(L.band, x, y)) {   // assist: the next press anywhere in the band finds the asked peeker
      var a = this.drumById(this.assistId);
      if (a && !a.done) { if (!this._judgeable(a)) this._peekUp(a, true, true); this._contact(a, x, y, x < a.hx ? 1 : -1, 1, g, c ? c.id : null); return (g.result = 'drum'); }
    }
    if (c) {
      g.inside[c.id] = true;
      var dir = x < c.hx ? 1 : -1;
      if (play && !c.done && c.up < cfg.tapUpMin) {   // knock knock: a hidden friend peeks up at once (never judged, never a miss)
        this._peekUp(c, true);
        c._upLeft = Math.max(c._upLeft, this._upTime());
        g.contacted = true; g.peek = true;
        this._emit({ type: 'peekTap', id: c.id, x: c.padX, y: c.padY });
        return (g.result = 'peek');
      }
      if (c.done && c.up < cfg.tapUpMin && !(this.state === 'roundDone' && ph === 'song' && this._song && !this._song.started)) {
        this._brush(c, dir, false); g.contacted = true; return (g.result = 'brush');
      }
      if (this._fair() && !c.done && this._judgeable(c) && hyp(x - c.hx, y - c.hy) > this._coreR(c)) {
        // a press on the RIM (the pot, the gap): a soft "tok" now; a tap (release before moving 24 px) judges this peeker, a
        // slide judges the first core it enters
        this._brush(c, dir, false);
        g.contacted = true; g.deferred = c.id;
        return (g.result = 'drum');
      }
      if (ph === 'enter' && !this._judgeable(c)) { this._emit({ type: 'soft', kind: 'early', x: x, y: y }); return (g.result = 'early'); }
      return (g.result = this._contact(c, x, y, dir, 1, g, undefined));
    }
    var hh = this.lambHit();
    if (hh && hyp(x - hh.x, y - hh.y) <= hh.r) { this._tapLamb(); g.kind = 'surprise'; return (g.result = 'lamb'); }
    var bh = this.birdHit();
    if (bh && hyp(x - bh.x, y - bh.y) <= bh.r) { this._tapBird(); g.kind = 'surprise'; return (g.result = 'bird'); }
    var ff = this._fireflyAt(x, y);
    if (ff && this._clearOfKeep(ff.x, ff.y, 0)) { this._tapFirefly(ff); g.kind = 'surprise'; return (g.result = 'firefly'); }
    if (inBox(L.pudiBox, x, y)) { g.kind = 'pudi'; return (g.result = 'pudi'); }
    if (inBox(L.cymbalBox, x, y)) { this._tapCymbal(); g.kind = 'cymbal'; return (g.result = 'cymbal'); }
    if (ph === 'enter') { this._emit({ type: 'soft', kind: 'early', x: x, y: y }); return (g.result = 'early'); }
    if (this.state === 'roundDone' && ph === 'song' && this._song && !this._song.started && inBox(L.band, x, y) && this.drums.length) {
      this._beginWave(false); g.contacted = true;   // a press on the pot band starts the party too
      return (g.result = 'song');
    }
    if (ph !== 'play' && ph !== 'song') return (g.result = null);
    var onStage = inBox(L.band, x, y);
    this._softNudge();
    this._emit({ type: 'soft', kind: onStage ? 'stage' : 'sky', x: x, y: y });
    g.soft = play;   // counts as a press without progress on release, unless the slide goes on to touch a peeker
    return (g.result = 'soft');
  };
  /** A finger slide: the path crossing an UP peeker's hit circle touches it; the gesture's first contact is judged, every later
   *  one is a brush. Hidden pots are not touched by a slide. Rate-limited per peeker (0.18 s). */
  P.pointerMove = function (x, y) {
    var g = this._g;
    if (!g) return;
    var cfg = this.cfg, dtm = Math.max(this.time - g.t, 1 / 120), vx = clamp((x - g.x) / dtm, -4000, 4000), vy = clamp((y - g.y) / dtm, -4000, 4000), hits = [], i;
    g.vx = vx;
    g.maxD = Math.max(g.maxD, hyp(x - g.x0, y - g.y0));
    this.finger.x = x; this.finger.y = y;
    if (g.deferred && g.maxD >= cfg.tapMovePx) g.deferred = null;
    if ((this.state === 'round' || this.state === 'roundDone') && this.phase !== null) {
      var fair = this._fair();
      for (i = 0; i < this.drums.length; i++) {
        var c = this.drums[i];
        if (!this._judgeable(c)) { g.inside[c.id] = false; continue; }
        var r = this._hitR(c), s = segHit(g.x, g.y, x, y, c.hx, c.hy, r), was = !!g.inside[c.id];
        g.inside[c.id] = hyp(x - c.hx, y - c.hy) <= r;
        if (fair && !g.judged && !c.done && !g.core[c.id]) {
          var sc = segHit(g.x, g.y, x, y, c.hx, c.hy, this._coreR(c));
          if (sc >= 0) { hits.push({ c: c, s: sc, core: true }); continue; }
        }
        if (s >= 0 && !was && this.time - c._hitT >= cfg.rateLimit - 1e-9) hits.push({ c: c, s: s, core: false });
      }
      hits.sort(function (a, b) { return a.s - b.s; });
      var spd = hyp(vx, vy), str = clamp(spd / cfg.swipeRef, cfg.swipeMin, cfg.swipeMax);
      for (i = 0; i < hits.length; i++) {
        var q = hits[i].c, dir = Math.abs(vx) > 20 ? (vx > 0 ? 1 : -1) : (g.x < q.hx ? 1 : -1);
        if (this.state === 'round' && this.phase === 'play' && this.assistId && !g.judged) {
          var a = this.drumById(this.assistId);
          if (a && !a.done) { if (!this._judgeable(a)) this._peekUp(a, true, true); this._contact(a, x, y, dir, str, g, q.id, true); continue; }
        }
        if (fair && !hits[i].core && !g.judged && !q.done && this._fair()) { this._brush(q, dir, true, str); g.contacted = true; continue; }
        this._contact(q, x, y, dir, str, g, undefined, true);
      }
      g.core = this._coreSet(x, y);
    }
    g.x = x; g.y = y; g.t = this.time;
  };
  /** → 'pokePudi' | 'up' | null */
  P.pointerUp = function (x, y) {
    var g = this._g;
    this._g = null; this.finger.down = false;
    if (!g) return null;
    if (x === undefined) { x = g.x; y = g.y; }
    var mv = Math.max(g.maxD, hyp(x - g.x0, y - g.y0));
    this._resolveDeferred(g);
    // no progress: a soft press that never touched a peeker, or a slide that only brushed (never a miss). A peek tap is neutral.
    if (!g.peek && ((g.soft && !g.contacted) || (g.contacted && !g.judged && g.kind === 'gesture')) && this.state === 'round' && this.phase === 'play' && !this._stepDone) this._noProgress();
    if (g.kind === 'pudi' && mv < this.cfg.tapMovePx && this.state === 'round') return this._pokePudi() || 'up';
    return 'up';
  };
  /** The finger left (touchcancel / pause / rotation): the gesture ends; a rim tap still waiting is judged. */
  P.cancelDrag = function () { var g = this._g; this._g = null; this.finger.down = false; if (g) this._resolveDeferred(g); };
  P._fair = function () { return !!this.cfg.fairSwipe && this.state === 'round' && this.phase === 'play' && !this.assistId; };
  P._resolveDeferred = function (g) {
    if (!g.deferred || g.judged || !this._fair()) return;
    var c = this.drumById(g.deferred);
    g.deferred = null;
    if (c && !c.done && this._judgeable(c)) this._contact(c, g.x, g.y, g.x < c.hx ? 1 : -1, 1, g);
  };
  /** A soft "tok" (sound only): never a mistake, never progress. */
  P._brush = function (c, dir, swipe, str) {
    this._poke(c, dir, Math.min(1, str || 1), 'brush');
    this._emit({ type: 'ring', id: c.id, thing: c.thing, note: c.note, x: c.cx, y: c.cy, strength: 0.6, judged: false, brush: true, swipe: !!swipe });
  };
  P._counting = function () { for (var i = 0; i < this.drums.length; i++) { var c = this.drums[i]; if (c.count >= 0 && c.count < c.thing.n) return true; } return false; };

  /**
   * A contact of the gesture with peeker c. In play the gesture's FIRST contact on a peeker not found yet is judged (right /
   * wrong); a found one just "toks". `from` = the pot under the finger when the assist redirects the touch to the asked one.
   */
  P._contact = function (c, x, y, dir, str, g, from, swipe) {
    g.contacted = true;
    var play = this.state === 'round' && this.phase === 'play';
    if (play && !g.judged && !c.done && this._stepDone && this.step < this.cur.steps.length - 1 && !this._counting() && this._waitAsk >= 0) {
      this.step++; this._ask(false);   // a contact during the gap after a right answer: the next step starts now and judges it
    }
    if (play && !g.judged && !c.done && !this._stepDone && (this._judgeable(c) || from !== undefined)) {
      g.judged = true;
      var s = this.stepInfo, right = s.targets.indexOf(c.id) >= 0;
      var st = this._poke(c, dir, str, right ? 'tap' : 'wrong');
      c._judgedT = this.time;
      this._emit({ type: 'ring', id: c.id, thing: c.thing, note: c.note, x: c.cx, y: c.cy, strength: st, judged: true, swipe: !!swipe, dull: !right });
      if (from !== undefined) { this._roundAssisted = true; this._emit({ type: 'assist', id: c.id, from: from, x: x, y: y }); }
      if (right) this._right(c); else this._wrong(c, s);
      return 'drum';
    }
    if (this.state === 'roundDone' && this.phase === 'song' && this._song && !this._song.started) {
      this._poke(c, dir, str, 'brush');
      this._beginWave(false);
      return 'song';
    }
    var st2 = this._poke(c, dir, str * (this.phase === 'song' ? 0.8 : 1), 'brush');
    this._emit({ type: 'ring', id: c.id, thing: c.thing, note: c.note, x: c.cx, y: c.cy, strength: st2, judged: false, brush: true, swipe: !!swipe });
    return 'brush';
  };
  /** The touch itself: ring flash (+ dull for wrong), jelly wobble, a small tilt away from the finger. → strength. */
  P._poke = function (c, dir, str, kind) {
    var cfg = this.cfg;
    str = str || 1;
    if (kind === 'wrong') { c.ring = Math.max(c.ring, cfg.wrongRing); c.dull = 1; }
    else if (kind === 'tap' || kind === 'song') { c.ring = 1; c.dull = 0; }
    else c.ring = Math.max(c.ring, cfg.brushRing);
    if (kind !== 'wrong') c.vtilt += (dir >= 0 ? 1 : -1) * kickFor(cfg.brushTilt * Math.min(1.3, str), c.tiltW, c.tiltZ);
    c.skin = Math.max(c.skin, kind === 'brush' ? 0.5 : 1); c.skinPh = 0;
    c._hitT = this.time;
    this._lastNote = c.note; this._lookX = c.cx; this._lookT = 1.2;
    return kind === 'brush' ? 0.6 : str;
  };
  P._right = function (c) {
    var cfg = this.cfg, s = this.stepInfo;
    c.done = true; c._flashT = cfg.glowFlash; c._glowT = 0; c.face = 'yay'; c._faceT = 99;
    this.streak = 0; this._noProg = 0; this._touch(); this._disarm(); this.hintHand = null;
    var li = Math.min(this._lit, this.lanterns.length - 1);
    this._lit++;
    c._noteLi = li;
    var cnt = c.thing.kind === 'dots' ? c.thing.n : 0;   // a dots cookie lights its chips 1..n first (the count run)
    var countT = cnt ? cnt * cfg.countStep + 0.3 : 0;
    if (cnt) { c.count = 0; c._countT = 0; }
    if (c.pk !== 'up' && c.pk !== 'rise') this._peekUp(c, true);
    c._leap = { wait: countT, phase: 'wait', t: 0 };
    var claimed = s.targets.filter(function (id) { var q = this.drumById(id); return q && q.done; }, this).length;
    var last = claimed >= s.need;
    var ev = { type: 'right', id: c.id, thing: c.thing, note: c.note, step: this.step, lantern: li, x: c.cx, y: c.cy };
    if (cnt) ev.count = { n: cnt };
    if (s.mode === 'findAll') ev.all = { i: claimed, n: s.need };
    this._mood('happy'); this._hop();
    this._emit(ev);
    if (last) {
      var lastStep = this.step >= this.cur.steps.length - 1, fl = this._leapTimes(c);
      this._stepDone = true;
      this._waitAsk = countT + Math.max(cfg.askGap, fl.land + 0.15);
      if (lastStep) this._waitAsk = Math.max(this._waitAsk, countT + fl.apex + cfg.noteTime + 0.2);
      this._emit({ type: 'stepDone', step: this.step, steps: this.cur.steps.length, last: lastStep, x: c.cx, y: c.cy });
    }
  };
  /** Leap timing from its start: {apex, land} s (windup + ballistic flight to the peak and back). */
  P._leapTimes = function (c) {
    var cfg = this.cfg, v0 = Math.sqrt(2 * cfg.gravity * c.leapPeak), T = 2 * v0 / cfg.gravity;
    return { apex: cfg.leapWind + T / 2, land: cfg.leapWind + T, v0: v0, T: T };
  };
  P._wrong = function (c, s) {
    var t = c.thing, cfg = this.cfg;
    this.misses++; this.stepMisses++; this.streak++;
    this._mood('oops');
    c.face = 'giggle'; c._faceT = cfg.giggleTime;
    c.tiltW = cfg.giggleOmega; c.tiltZ = cfg.giggleZeta; c._giggleT = 1.2;
    c.vtilt += (c.hx < this.layout.W / 2 ? 1 : -1) * kickFor(cfg.giggleKick, cfg.giggleOmega, cfg.giggleZeta);
    c.skin = 1; c.skinPh = 0;
    c._wrongT = cfg.wrongDuckAfter;
    this._emit({ type: 'wrong', id: c.id, thing: t, got: { nameKind: t.nameKind, nameValue: t.nameValue, kind: t.kind, color: t.color, shape: t.shape, n: t.n,
      animal: t.animal, text: t.text, size: t.size }, want: { nameKind: s.nameKind, nameValue: s.nameValue, promptKey: s.promptKey, params: s.params },
      streak: this.streak, misses: this.misses, x: c.cx, y: c.cy });
    this._noProgress();
  };
  /** A press on nothing: every pot wobbles a little, the up friends jiggle, the cupcakes wobble. */
  P._softNudge = function () {
    var cfg = this.cfg, self = this;
    this.drums.forEach(function (c) {
      if (!self._touchable(c)) return;
      c.vdent += kickFor(cfg.softDent, cfg.dentOmega, cfg.dentZeta);
      c.vtilt += (self._crng.chance(0.5) ? 1 : -1) * kickFor(cfg.softTilt, c.tiltW, c.tiltZ);
    });
    this.lanterns.forEach(function (l) { l.vswing += (self._crng.chance(0.5) ? 1 : -1) * 0.25; });
  };
  P._tapCymbal = function () {
    var cfg = this.cfg, Y = this.layout.cymbal;
    this.cymbal.vtilt += kickFor(cfg.cymTapKick, cfg.cymOmega, cfg.cymZeta); this.cymbal.ring = Math.max(this.cymbal.ring, 0.5);
    this._touch();
    this._emit({ type: 'cymbalTap', x: Y.x, y: Y.y - 0.85 * Y.h });
  };
  P._noProgress = function () {
    this._noProg++;
    if (this._noProg >= this.cfg.hintAfterMisses) this._autoHint(false);
    if (this._noProg >= this._assistAfter() && !this.assistId) {
      var a = this._askedDrum();
      if (a) {
        this.assistId = a.id;
        if (a.pk !== 'up' && a.pk !== 'rise') this._peekUp(a, true);
        this._emit({ type: 'assistArmed', id: a.id, x: a.cx, y: a.cy });
      }
    }
  };
  P._disarm = function () { this.assistId = null; };
  P._pokePudi = function () {
    var a = this.prompt(), B = this.layout.pudi;
    if (!a) return null;
    this._touch();
    this._mood('talk', 1.0);
    this._emit({ type: 'pokePudi', promptKey: a.promptKey, params: a.params, mode: a.mode, step: a.step, x: B.x, y: B.y - 0.7 * B.h });
    return 'pokePudi';
  };

  // ---------------------------------------------------------------- help
  P.resetNudges = function () {
    this._idleT = 0; this._idleGap = this.cfg.idleTime; this._idleN = 0;
    this._talkAskT = 0; this._talkAsks = 0;
    if (this.talk) this.talk.glowAnswer = false;
  };
  P._glowing = function () { for (var i = 0; i < this.drums.length; i++) if (this.drums[i]._glowT > 0) return true; return false; };
  P._autoHint = function (fromIdle) {
    if (this._glowing() || this.hintHand || this.time - this._lastHintT < this.cfg.hintCooldown) return null;
    return this._doHint(fromIdle);
  };
  P._hintSpot = function (c) { return c.up >= 0.5 ? { x: c.cx, y: c.cy } : { x: c.padX, y: c.padY }; };
  P._doHint = function (fromIdle) {
    var c = this._askedDrum(), cfg = this.cfg, s = this.stepInfo;
    if (!c || !this.interactive) return null;
    c._glowT = cfg.hintTime;
    var p = this._hintSpot(c);
    this.hintHand = { id: c.id, mode: 'tap', x: p.x, y: p.y, _px: p.x, _py: p.y, t: 0, press: 0, alpha: 0, time: 0, T: cfg.hintTime };
    this._stepHint(0);
    this._lastHintT = this.time;
    this._mood('point', cfg.hintTime);
    var ev = { type: 'hint', id: c.id, mode: 'tap', x: p.x, y: p.y, want: { nameKind: s.nameKind, nameValue: s.nameValue, promptKey: s.promptKey, params: s.params } };
    if (fromIdle) ev.idle = true;
    this._emit(ev);
    return { drum: c.id };
  };
  /** Manual hint: the asked peeker glows + the ghost hand taps it (or its pot rim while hidden); in the party: the swipe hand. */
  P.hint = function () {
    if (this.state === 'roundDone' && this.phase === 'song' && this._song && !this._song.started) { this._swipeHand(); return { song: true }; }
    if (!this.interactive) return null;
    if (this.hintHand) return { drum: this.hintHand.id };
    return this._doHint(false);
  };
  P._swipeHand = function () {
    if (this.hintHand && this.hintHand.mode === 'swipe') return;
    var b = this._bandCentre();
    this.hintHand = { id: null, mode: 'swipe', x: b.x, y: b.y, _px: b.x, _py: b.y, t: 0, press: 0, alpha: 0, time: 0, T: 1e9 };
    this._stepHint(0);
  };
  /** Ghost hand. tap (1.6 s cycle): glides in from below-right, taps the peeker (body centre when up, else its pot rim) twice,
   *  drifts back fading. swipe (2.0 s): across the pots. Fingertip = (x, y). */
  P._stepHint = function (h) {
    var H = this.hintHand, cfg = this.cfg;
    if (!H) return;
    H.time += h;
    var x, y, press, fade = 1, u;
    if (H.mode === 'tap') {
      var c = this.drumById(H.id);
      if (!c || c.done || H.time >= H.T || !this.interactive) { this.hintHand = null; return; }
      u = (H.time % cfg.hintCycle) / cfg.hintCycle;
      var p = this._hintSpot(c), ox = p.x + 70, oy = p.y + 110, tx = p.x + 6, ty = p.y + 10;
      if (u < 0.25) { var v = smooth(u / 0.25); x = lerp(ox, tx, v); y = lerp(oy, ty, v); press = 0; }
      else if (u < 0.65) { var k = (u - 0.25) / 0.2, tap = Math.sin(Math.PI * (k % 1)); press = tap; x = tx; y = ty + 8 * (1 - tap); }
      else { var w2 = smooth((u - 0.65) / 0.35); x = lerp(tx, ox, w2); y = lerp(ty, oy, w2); press = 0; fade = 1 - 0.9 * w2; }
      H.alpha = clamp(H.time / 0.25, 0, 1) * clamp((H.T - H.time) / 0.35, 0, 1) * fade;
    } else {
      if (!(this.state === 'roundDone' && this.phase === 'song' && this._song && !this._song.started)) { this.hintHand = null; return; }
      var B = this.layout.band, yS = this._drumMidY(), x0 = B.x + 40, x1 = B.x + B.w - 40;
      u = (H.time % cfg.swipeCycle) / cfg.swipeCycle;
      if (u < 0.15) { press = smooth(u / 0.15); x = x0; y = yS + 12 * (1 - press); }
      else if (u < 0.75) { var m = smooth((u - 0.15) / 0.6); press = 1; x = lerp(x0, x1, m); y = yS - 10 * Math.sin(Math.PI * m); }
      else { var e = smooth((u - 0.75) / 0.25); press = 1 - e; x = x1; y = yS + 12 * e; fade = 1 - e; }
      H.alpha = clamp(H.time / 0.3, 0, 1) * fade;
    }
    H.x = x; H.y = y; H.t = u; H.press = press;
  };
  /** Mean hit-centre y of the pots (where to swipe). */
  P._drumMidY = function () {
    var s = 0, n = 0;
    for (var i = 0; i < this.drums.length; i++) { var c = this.drums[i]; if (c.state !== 'gone') { s += c.hy; n++; } }
    return n ? s / n : this._bandCentre().y;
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
  P._twinDrum = function (c) {
    c._px = c.x; c._py = c.y; c._pcx = c.cx; c._pcy = c.cy; c._psq = c.sq; c._ptilt = c.tilt; c._pdent = c.dent; c._pskin = c.skin;
    c._ppop = c.pop; c._pcushionPop = c.cushionPop; c._palpha = c.alpha; c._pup = c.up; c._pspin = c.spin; c._phop = c.hop;
  };
  P._twins = function () {
    var i, o;
    for (i = 0; i < this.drums.length; i++) this._twinDrum(this.drums[i]);
    for (i = 0; i < this.lanterns.length; i++) { o = this.lanterns[i]; o._pswing = o.swing; o._plit = o.lit; }
    for (i = 0; i < this.notes.length; i++) { o = this.notes[i]; o._px = o.x; o._py = o.y; }
    for (i = 0; i < this.fireflies.length; i++) { o = this.fireflies[i]; o._px = o.x; o._py = o.y; }
    if (this.lamb) { o = this.lamb; o._px = o.x; o._py = o.y; o._proll = o.roll; o._pball = o.ball; }
    if (this.bird) { o = this.bird; o._px = o.x; o._py = o.y; }
    if (this.hintHand) { this.hintHand._px = this.hintHand.x; this.hintHand._py = this.hintHand.y; }
    this.cymbal._ptilt = this.cymbal.tilt;
    this.pudi._phop = this.pudi.hop;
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
        } else if (this._talkAsks >= cfg.talkMaxAsks && this._talkAskT >= cfg.talkGiveUp - 1e-9) this.talkAnswer(this.talk.answer, true);
        break;
      case 'levelDone':
        if (this.stateTime >= cfg.levelDoneTime) {
          if (this.level < this.levels.length - 1) this.startLevel(this.level + 1);
          else {
            this._setState('sessionDone'); this.phase = null;
            this.lastTopics = this.levels.slice();
            this._emit({ type: 'sessionDone', stars: this.stars, songs: this.songs.slice() });
          }
        }
        break;
    }
    if (this.state === 'round' || this.state === 'roundDone') {
      this._stepRhythm(h); this._stepDrums(h); this._stepLanterns(h); this._stepNotes(h); this._stepSurprises(h); this._stepHint(h);
    }
    spring(this.cymbal, 'tilt', 'vtilt', 0, cfg.cymOmega, cfg.cymZeta, h);
    this.cymbal.ring = Math.max(0, this.cymbal.ring - h / cfg.cymRingTime);
    this._stepPudi(h);
  };

  P._stepRound = function (h) {
    var cfg = this.cfg;
    switch (this.phase) {
      case 'enter':
        if (this.phaseTime >= this._enterTime && this.drums.every(function (c) { return c.state === 'stand'; })) {
          this._setPhase('play'); this.step = 0;
          var self = this, k = 0;
          this.drums.forEach(function (c) { c._upLeft = self._upTime() * self._prng.float(cfg.peek.firstUp[0], cfg.peek.firstUp[1]) + (k++) * cfg.peek.firstStagger; });
          this._ask(true);
        }
        break;
      case 'play': {
        if (this._stepDone) {
          if (this._waitAsk >= 0) {
            this._waitAsk -= h;
            if (this._waitAsk <= 0) {
              this._waitAsk = -1;
              if (this.step < this.cur.steps.length - 1) { this.step++; this._ask(false); }
              else this._startSong();
            }
          }
          break;
        }
        if (!this._g) {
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
  /** Every friend found: stars, then the peekaboo party — the ghost hand shows a swipe; a touch on any pot (or songWait) starts it. */
  P._startSong = function () {
    var st = this._starsFor(this.misses), ls = this.cur && this.cur.steps[this.cur.steps.length - 1];
    if (ls) { this._prevAnsRun = String(ls.nameValue) === String(this._prevAns) ? (this._prevAnsRun || 1) + 1 : 1; this._prevAns = ls.nameValue; }
    if (this._roundAssisted) st = Math.min(st, 2);
    this.roundStars = st; this.stars += st; this.levelStars += st;
    this.cancelDrag(); this.hintHand = null; this._disarm();
    this._setState('roundDone'); this._setPhase('song');
    this._song = { asked: false, started: false, auto: false, t: 0, order: [], notes: [], gap: this.cfg.waveGap, i: 0, done: false, crashed: false };
    this._mood('cheer', 1.2); this._hop();
    var bc = this._bandCentre();
    this._emit({ type: 'roundDone', round: this.round, stars: st, misses: this.misses, x: bc.x, y: bc.y });
  };
  /** The party wave: every friend (found ones too) left → right, 0.16 s apart. */
  P._beginWave = function (auto) {
    var S = this._song;
    if (!S || S.started) return;
    S.started = true; S.auto = !!auto; S.t = 0; S.i = 0;
    S.order = this.drums.filter(function (c) { return c.state !== 'gone'; });
    S.notes = S.order.map(function (c) { return c.note; }); S.gap = this.cfg.waveGap;
    this.hintHand = null;
  };
  P._stepSong = function (h) {
    var cfg = this.cfg, S = this._song;
    if (!S) return;
    if (!S.asked && this.phaseTime >= cfg.songAskDelay) {
      S.asked = true; S.askT = this.time;
      var bc = this._bandCentre();
      this._emit({ type: 'songAsk', x: bc.x, y: bc.y });
      this._swipeHand();
    }
    if (S.asked && !S.started && this.time - S.askT >= cfg.songWait - 1e-9) this._beginWave(true);
    if (!S.started) return;
    S.t += h;
    var nL = this.lanterns.length, N = S.order.length;
    while (S.i < N && S.t >= S.i * S.gap - 1e-9) {
      var c = S.order[S.i], dir = S.i % 2 ? -1 : 1;
      if (c.state !== 'gone') this._partyPop(c, dir);
      this._lastNote = S.notes[S.i];
      if (nL) { var ln = this.lanterns[Math.min(nL - 1, Math.floor(S.i * nL / N))]; ln.flash = 1; ln.vswing += kickFor(cfg.lanternSongKick, cfg.lanternOmega, cfg.lanternZeta) * dir; }
      this._mood('beat', S.gap * (N - S.i) + 0.1);   // peekaboo paws while the wave plays
      this._emit({ type: 'songNote', id: c.id, i: S.i, n: N, note: S.notes[S.i], x: c.cx, y: c.cy });
      S.i++;
    }
    var tCrash = (N - 1) * S.gap + cfg.cymbalDelay;
    if (!S.crashed && S.i >= N && S.t >= tCrash - 1e-9) {
      S.crashed = true;
      var Y = this.layout.cymbal;
      this.cymbal.vtilt += kickFor(cfg.cymKick, cfg.cymOmega, cfg.cymZeta); this.cymbal.ring = 1;
      this._mood('cheer', 1.2);
      this._emit({ type: 'cymbal', x: Y.x, y: Y.y - 0.85 * Y.h });
    }
    if (!S.done && S.crashed && S.t >= tCrash + cfg.songTail - 1e-9) {
      S.done = true;
      var bc2 = this._bandCentre();
      this._emit({ type: 'songDone', auto: S.auto, x: bc2.x, y: bc2.y });
      this._startOut();
    }
  };
  /** Party: the friend quick-peeks up (if needed) with a hop and a "boo!" face. */
  P._partyPop = function (c, dir) {
    var cfg = this.cfg;
    if (c.pk !== 'rise' && c.pk !== 'up') this._peekUp(c, true, true);
    c.face = 'boo'; c._faceT = 0.8; c.sparkle = 0;
    this._poke(c, dir, 1, 'song');
    if (!c.air) { c.air = true; c.vy = Math.sqrt(2 * cfg.gravity * cfg.hopSong); c.hop = Math.max(0, c.hop); }
  };
  /** out: every friend ducks (distractors first, 0.07 s apart), then the pots shrink away; the round's tune goes to w.songs. */
  P._startOut = function () {
    var cfg = this.cfg, self = this, cur = this.cur;
    this._setPhase('out');
    var order = this.drums.filter(function (c) { return !c.target; }).concat(this.drums.filter(function (c) { return c.target; }));
    order.forEach(function (c, k) { c._outAt = k * cfg.outStagger; });
    var duckT = cfg.duckWind + cfg.duckTime;
    this._outEnd = Math.max(cfg.outTime, (order.length - 1) * cfg.outStagger + Math.max(duckT, cfg.potOutDelay) + cfg.potOutTime + 0.02);
    if (cur) {
      var notes = [], colors = [];
      cur.steps.forEach(function (s) { s.targets.forEach(function (id) { var d = self.drumById(id); notes.push(d.note); colors.push(d.thing.color || null); }); });
      this.songs.push({ level: this.level, round: this.round, topic: this.topic, notes: notes, colors: colors });
    }
    var bc = this._bandCentre();
    this._emit({ type: 'drumsOut', x: bc.x, y: bc.y });
  };
  P._chapterEnds = function () {
    var r = this.round + 1, el = this.time - this.levelStartTime;
    return r >= this.roundsPerLevel || (r >= this.cfg.chapterMinRounds && el > this.cfg.chapterTimeLimit);
  };
  P._stepRoundDone = function (h) {
    if (this.phase === 'song') this._stepSong(h);
    else if (this.phase === 'out' && this.phaseTime >= this._outEnd) this._nextRound();
  };
  P._nextRound = function () {
    var cfg = this.cfg;
    this._surprisesLeave(); this._clearRound(true); this.cur = null;
    this.round++;
    var el = this.time - this.levelStartTime, long = this.round >= cfg.chapterMinRounds && el > cfg.chapterTimeLimit;
    if (this.round < this.roundsPerLevel && !long) this._beginRound();
    else { if (this.round < this.roundsPerLevel) this.roundsPerLevel = this.round; this._startTalk(); }
  };

  // ---------------------------------------------------------------- peekaboo
  /** Seconds a friend stays up this time (per age ± 20 %; Infinity at age 3). */
  P._upTime = function () {
    var P0 = this.cfg.peek, t = P0.upTime[ageKey(this.age)];
    if (!isFinite(t)) return Infinity;
    return t * (1 + this._prng.float(-P0.upJit, P0.upJit));
  };
  /** Rhythm on: play phase of a non-warm-up round at an age with a finite up time. */
  P._rhythmOn = function () {
    var Pk = this.cfg.peek;
    return this.state === 'round' && this.phase === 'play' && (this.round > 0 || !!Pk.warmGentle) && isFinite(Pk.upTime[ageKey(this.age)]);
  };
  /** Open (not found) peekers that are down / going down (hidden, peek, duck). */
  P._hiddenCount = function (except) {
    var n = 0;
    for (var i = 0; i < this.drums.length; i++) { var c = this.drums[i]; if (c !== except && c.state === 'stand' && !c.done && (c.pk === 'hidden' || c.pk === 'peek' || c.pk === 'duck')) n++; }
    return n;
  };
  P._openCount = function () { var n = 0; for (var i = 0; i < this.drums.length; i++) { var c = this.drums[i]; if (c.state === 'stand' && !c.done) n++; } return n; };
  /** May c duck now? (DESIGN §0.9 "nobody ducks when …") — judged = false skips the judged-hold rule (the wrong duck). */
  P._canDuck = function (c, judged) {
    var cfg = this.cfg, Pk = cfg.peek, g = this._g;
    if (!this._rhythmOn() || c.done || c.state !== 'stand' || (c.pk !== 'up' && c.pk !== 'rise')) return false;
    if (g && (g.on === c.id || g.inside[c.id] || g.deferred === c.id)) return false;                     // a finger is down on it
    if (judged !== false && this.time - c._judgedT < Pk.judgedHold) return false;                       // just judged
    if (this.hintHand || this.assistId) return false;                                                   // the step's hint / assist
    for (var i = 0; i < this.drums.length; i++) if (this.drums[i]._glowT > 0) return false;
    if (this._isTarget(c) && this.stepMisses >= Pk.missHold) return false;                              // the target after 2 misses
    if (this._isTarget(c) && (this.age <= (Pk.targetStayAge || 0) || (this.round === 0 && Pk.warmGentle))) return false;   // young / warm-up: only the others hide
    if (c._leap) return false;
    return this._hiddenCount(c) + 1 <= Math.floor(this._openCount() / 2);
  };
  /** Peek up: with the peek phase (eyes over the rim, look left / right, then pop) or quick (pop at once). force: even while
   *  it is ducking from a leap (the party / assist). */
  P._peekUp = function (c, quick, force) {
    var cfg = this.cfg;
    if (c.pk === 'rise' || c.pk === 'up' || (c.pk === 'leap' && !force)) return;
    if (c.pk === 'leap') c._leap = null;
    if (quick) { this._pop(c, true); return; }
    c.pk = 'peek'; c._pkT = 0; c._pkFrom = c.up; c.vup = 0; c.face = 'peek'; c._faceT = 99;
    void cfg;
  };
  /** The pop: spring to 1 (ω 16, ζ 0.55), pot dent 0.5, face 'boo' 0.6 s, `peekUp`. */
  P._pop = function (c, quick) {
    var cfg = this.cfg;
    c.pk = 'rise'; c._pkT = 0; c._turned = false;
    c.face = 'boo'; c._faceT = cfg.booTime;
    c.vdent += kickFor(cfg.popDent, cfg.dentOmega, cfg.dentZeta);
    c._hideMin = 0;
    if (c.state === 'enter') { c.state = 'stand'; this._pose(c); this._emit({ type: 'drumIn', id: c.id, i: c.i, x: c.cx, y: c.cy }); }
    this._emit({ type: 'peekUp', id: c.id, x: c.padX, y: c.padY, quick: !!quick });
  };
  /** Duck: anticipation (stretch, up + 0.04, 0.07 s), then up → 0 in 0.2 s (ease-in); `peekDown`; then hidden. */
  P._duck = function (c, hideMin) {
    c.pk = 'duck'; c._pkT = 0; c._pkFrom = c.up; c._downEv = false;
    c._hideMin = hideMin || 0;
    if (c.face !== 'giggle' && c.face !== 'yay') { c.face = 'idle'; c._faceT = 0; }
  };
  /** The rhythm (DESIGN §0.9): up friends duck after their up time when allowed; hidden ones peek up again after downTime
   *  (the asked one after ≤ targetDownMax); a wrong friend ducks 0.7 s after its giggle. */
  P._stepRhythm = function (h) {
    var cfg = this.cfg, Pk = cfg.peek, on = this._rhythmOn(), i, c;
    if (on) {   // a friend was found (fewer open friends): too many down → the ones hidden longest peek up again now
      var down = this.drums.filter(function (q) { return q.state === 'stand' && !q.done && (q.pk === 'hidden' || q.pk === 'duck'); });
      var excess = down.length - Math.floor(this._openCount() / 2);
      if (excess > 0) {
        down.sort(function (a, b) { return (a.pk === 'hidden' ? 0 : 1) - (b.pk === 'hidden' ? 0 : 1) || b._hiddenT - a._hiddenT; }).slice(0, excess)
          .forEach(function (q) { this._peekUp(q, false); q._upLeft = this._upTime(); }, this);
      }
    }
    for (i = 0; i < this.drums.length; i++) {
      c = this.drums[i];
      if (c.state !== 'stand') continue;
      if (c._wrongT >= 0) {   // the wrong friend: giggle, then duck (when the rhythm allows it) and stay hidden ≥ 1.5 s
        c._wrongT -= h;
        if (c._wrongT < 0) { c._wrongT = -1; if (this._canDuck(c, false)) { this._duck(c, cfg.wrongHide); c._downLeft = Math.max(cfg.wrongHide, this._prng.float(Pk.downTime[0], Pk.downTime[1])); } }
      }
      if (!on || c.done) continue;
      if (c.pk === 'up') {
        c._upLeft -= h;
        if (c._upLeft <= 0) {
          if (this._canDuck(c)) { this._duck(c); c._downLeft = this._prng.float(Pk.downTime[0], Pk.downTime[1]); }
          else c._upLeft = this._prng.float(Pk.blockedRetry[0], Pk.blockedRetry[1]);
        }
      } else if (c.pk === 'hidden') {
        if (this._isTarget(c)) c._downLeft = Math.min(c._downLeft, Pk.targetDownMax - cfg.peekIn - cfg.peekHold - c._hiddenT);
        c._downLeft -= h;
        if (c._downLeft <= 0 && c._hiddenT >= (this._isTarget(c) ? 0 : c._hideMin)) { this._peekUp(c, false); c._upLeft = this._upTime(); }
      }
    }
  };

  // ---------------------------------------------------------------- peekers
  /** Positions: anchor = (padX, padY + (1 − up)·hideDepth + 0.16·bh − hop − bob); body centre follows the tilt; hit centre fixed. */
  P._pose = function (c) {
    var cfg = this.cfg;
    c.x = c.padX;
    c.y = c.padY + (1 - c.up) * c.hideDepth + cfg.upBottomK * c.bh - c.hop - c.bob;
    c.cx = c.x - Math.sin(c.tilt) * c.bcy; c.cy = c.y + Math.cos(c.tilt) * c.bcy;
    c.hx = c.padX; c.hy = c.padY - cfg.hitCK * c.size;
    c.front = c.pk === 'leap' && c.hop > 0 && c.cy + cfg.leapSpinK * c.size < c.clipY - 2;
  };
  P._land = function (c) {
    var cfg = this.cfg, v = -c.vy, vRef = Math.sqrt(2 * cfg.gravity * 22), k = v / vRef, leap = c.pk === 'leap';
    c.hop = 0; c.vy = 0; c.air = false;
    c.vsq -= kickFor(leap ? cfg.landSq : clamp(0.06 * k, 0.03, 0.1), cfg.sqOmega, cfg.sqZeta);
    c.vdent += kickFor(leap ? cfg.landDent : clamp(0.3 * k, 0.1, 0.5), cfg.dentOmega, cfg.dentZeta);
    if (leap) { c.spin = 0; c._pspin = c._pspin - c._spinDir * TAU; c.pk = 'up'; c._stayT = cfg.leapStay; c._leap = null; }   // the twin follows the 2π wrap
    this._pose(c);
    this._emit({ type: 'land', id: c.id, x: c.padX, y: c.padY, v: +k.toFixed(3) });
  };
  P._launchNote = function (c) {
    var cfg = this.cfg, li = c._noteLi, ln = this.lanterns[li];
    c._noteLi = -1;
    if (!ln) return;
    var f = arc(c.cx, c.cy, ln.x, ln.y, cfg.noteTime, cfg.noteApex, 0, this.layout.ins.top + 8);
    this.notes.push({ x: c.cx, y: c.cy, _px: c.cx, _py: c.cy, x0: c.cx, y0: c.cy, x1: ln.x, y1: ln.y, t: 0, t0: 0, T: cfg.noteTime, f: f, color: c.thing.color || null,
      lantern: li, note: c.note, alpha: 0, rot: 0, id: c.id });
  };
  P._stepDrums = function (h) {
    var cfg = this.cfg, i, t = this.time;
    for (i = 0; i < this.drums.length; i++) {
      var c = this.drums[i];
      if (c.state === 'gone') { c.pop = 0; c.alpha = 0; continue; }
      // --- enter: the pot pops in (back-out), then the friend peeks up
      if (this.phase === 'enter') {
        var tc = this.phaseTime - c._cushAt;
        c.cushionPop = tc <= 0 ? 0 : backOut(tc / cfg.cushionPopTime);
        if (c.state === 'enter' && !c._peeked && this.phaseTime >= c._peekAt) { c._peeked = true; c.pop = 1; this._peekUp(c, false); }
      } else if (c.state !== 'out') c.cushionPop = 1;
      if (c.state === 'stand' && this.phase === 'out' && this.phaseTime >= c._outAt) {
        c.state = 'out'; c._outT = 0;
        if (c.pk !== 'hidden') this._duck(c); c._leap = null; c.air = false; c.hop = 0; c.vy = 0; c.spin = 0;
      }
      // --- the up value: peek phase / pop spring / duck / hidden
      c._pkT += h;
      if (c.pk === 'peek') {
        var tp = c._pkT;
        if (tp < cfg.peekIn) c.up = lerp(c._pkFrom, cfg.peekUp, 1 - Math.pow(1 - tp / cfg.peekIn, 2));
        else { c.up = cfg.peekUp; c.look = cfg.peekLook * Math.sin(TAU * (tp - cfg.peekIn) / cfg.peekHold); }
        c.vup = 0;
        if (tp >= cfg.peekIn + cfg.peekHold) { c.look = 0; this._pop(c, false); }
      } else if (c.pk === 'rise' || c.pk === 'up' || c.pk === 'leap') {
        var pv = c.vup;
        spring(c, 'up', 'vup', 1, cfg.upOmega, cfg.upZeta, h);
        if (c.pk === 'rise') {
          if (!c._turned && pv > 0 && c.vup <= 0) { c._turned = true; c.vsq -= kickFor(cfg.popSquash, cfg.sqOmega, cfg.sqZeta); }
          if (c._pkT >= cfg.riseTime) c.pk = 'up';
        }
      } else if (c.pk === 'duck') {
        var td = c._pkT;
        if (td < cfg.duckWind) c.up = lerp(c._pkFrom, c._pkFrom + cfg.duckLift, td / cfg.duckWind);
        else {
          if (!c._downEv) { c._downEv = true; c._pkFrom = c.up; this._emit({ type: 'peekDown', id: c.id, x: c.padX, y: c.padY }); }
          var ud = (td - cfg.duckWind) / cfg.duckTime;
          c.up = c._pkFrom * (1 - ud * ud);
          if (ud >= 1) { c.up = 0; c.vup = 0; c.pk = 'hidden'; c._pkT = 0; c._hiddenT = 0; c.vdent += kickFor(cfg.duckDent, cfg.dentOmega, cfg.dentZeta); if (c.done) c._sparkleT = 0; }
        }
        c.vup = 0;
      } else { c.up = 0; c.vup = 0; c._hiddenT = (c._hiddenT || 0) + h; }
      if (c.up < 0) { c.up = 0; c.vup = Math.max(0, c.vup); }
      // --- right: the count run (dots), then the leap: windup squash → ballistic hop + somersault → land → stay → duck
      var Lp = c._leap;
      if (Lp && c.state === 'stand') {
        Lp.t += h;
        if (Lp.phase === 'wait' && Lp.t >= Lp.wait && (c.count < 0 || c.count >= c.thing.n)) { Lp.phase = 'wind'; Lp.t = 0; c.pk = 'leap'; c._pkT = 0; }
        else if (Lp.phase === 'wind' && Lp.t >= cfg.leapWind) {
          Lp.phase = 'air'; Lp.t = 0;
          var lt = this._leapTimes(c);
          Lp.T = lt.T; c.air = true; c.vy = lt.v0; c.hop = 0;
          this._emit({ type: 'leap', id: c.id, x: c.padX, y: c.padY });
          if (c.leapPeak <= 0) this._launchNote(c);
        }
      }
      if (c._stayT >= 0 && c.state === 'stand') { c._stayT -= h; if (c._stayT < 0) { c._stayT = -1; this._duck(c); } }
      // --- airborne (leap / party hop): exact ballistic steps
      if (c.air) {
        var ov = c.vy;
        c.hop += c.vy * h - 0.5 * cfg.gravity * h * h; c.vy -= cfg.gravity * h;
        if (ov > 0 && c.vy <= 0 && c._noteLi >= 0) { this._pose(c); this._launchNote(c); }   // the frosting dollop leaves at the apex
        if (c.pk === 'leap' && Lp && Lp.T) { var fu = clamp((Lp.t / Lp.T - cfg.spinFrom) / (cfg.spinTo - cfg.spinFrom), 0, 1); c.spin = c._spinDir * TAU * smooth(fu); }
        if (c.hop <= 0 && c.vy < 0) this._land(c);
      }
      // --- out: the pot shrinks away after its friend ducked
      if (c.state === 'out') {
        c._outT += h;
        var tco = c._outT - cfg.potOutDelay;
        c.cushionPop = tco <= 0 ? 1 : 1 - smooth(tco / cfg.potOutTime);
        if (c.cushionPop <= 0 && c.pk === 'hidden') { c.state = 'gone'; c.pop = 0; c.alpha = 0; c.cushionPop = 0; continue; }
      }
      // --- springs: squash (stretch while popping up fast / the duck windup / the leap windup), pot dent, tilt; jelly
      var sqT = 1;
      if (c.pk === 'rise' && c.vup > 0) sqT = 1 + cfg.popStretch * clamp(c.vup / 6, 0, 1);
      else if (c.pk === 'duck' && c._pkT < cfg.duckWind) sqT = cfg.duckSq;
      else if (Lp && Lp.phase === 'wind') sqT = cfg.leapSq;
      else if (c.air) sqT = 1 + 0.06 * clamp(c.vy / 700, -1, 1);
      spring(c, 'sq', 'vsq', sqT, cfg.sqOmega, cfg.sqZeta, h);
      if (c.sq < cfg.sqMin) { c.sq = cfg.sqMin; c.vsq = Math.max(0, c.vsq); } else if (c.sq > cfg.sqMax) { c.sq = cfg.sqMax; c.vsq = Math.min(0, c.vsq); }
      spring(c, 'dent', 'vdent', 0, cfg.dentOmega, cfg.dentZeta, h);
      if (c.dent > cfg.dentMax) { c.dent = cfg.dentMax; c.vdent = Math.min(0, c.vdent); } else if (c.dent < cfg.dentMin) { c.dent = cfg.dentMin; c.vdent = Math.max(0, c.vdent); }
      if (c._giggleT > 0) { c._giggleT -= h; if (c._giggleT <= 0) { c.tiltW = cfg.tiltOmega; c.tiltZ = cfg.tiltZeta; } }
      spring(c, 'tilt', 'vtilt', 0, c.tiltW, c.tiltZ, h);
      if (Math.abs(c.tilt) > cfg.tiltMax) { c.tilt = clamp(c.tilt, -cfg.tiltMax, cfg.tiltMax); c.vtilt *= -0.3; }
      c.skin = Math.max(0, c.skin - h / cfg.skinTime);
      c.skinPh = (c.skinPh + cfg.skinRate * h) % 1e4;
      // --- face, look, blink, bob
      if (c._faceT > 0 && c._faceT < 90) { c._faceT -= h; if (c._faceT <= 0) { c._faceT = 0; c.face = c.done && c.pk !== 'hidden' ? 'yay' : 'idle'; } }
      if (c.pk === 'up' || c.pk === 'rise') {
        c._lookT -= h;
        if (c._lookT <= 0) { c._lookT = this._crng.float(cfg.lookEvery[0], cfg.lookEvery[1]); c._lookTgt = this._crng.float(-1, 1); }
        c.look += (c._lookTgt - c.look) * Math.min(1, h * cfg.lookRate);
        c._blinkT -= h;
        if (c._blinkT <= 0 && c._blinkU < 0) { c._blinkU = 0; c._blinkT = this._crng.float(cfg.blinkEvery[0], cfg.blinkEvery[1]); }
      } else if (c.pk !== 'peek') c.look += (0 - c.look) * Math.min(1, h * cfg.lookRate);
      if (c._blinkU >= 0) { c._blinkU += h / cfg.blinkTime; c.blink = c._blinkU < 0.5 ? c._blinkU * 2 : Math.max(0, 2 - 2 * c._blinkU); if (c._blinkU >= 1) { c._blinkU = -1; c.blink = 0; } }
      c.bob = cfg.bobAmp * Math.sin(TAU * t / c._bobT + c._bobPh) * clamp(c.up, 0, 1);
      // --- flashes, glow (pot glow while the peeker is down), sparkle on a found friend's pot, counting
      c.ring = Math.max(0, c.ring - h / cfg.ringTime);
      if (c.ring <= 0) c.dull = 0;
      if (c._glowT > 0) c._glowT = Math.max(0, c._glowT - h);
      if (c._flashT > 0) c._flashT = Math.max(0, c._flashT - h);
      var gT = this.assistId === c.id ? 1 : c._glowT > 0 ? 0.55 + 0.45 * Math.sin(TAU * 1.6 * this.time) : 0;
      gT = Math.max(gT, c._flashT / cfg.glowFlash);
      c.glow += (gT - c.glow) * Math.min(1, h * (gT > c.glow ? 10 : 4));
      var gOn = this.assistId === c.id || c._glowT > 0;   // hint / assist on: the pot glow never pulses below potGlowMin
      c.potGlow = c.done ? 0 : Math.max(c.glow, gOn ? cfg.potGlowMin : 0) * (1 - smooth(c.up / cfg.answerUpMin));
      if (c.done && c.pk === 'hidden' && this.state === 'round') c.sparkle = Math.min(1, c.sparkle + h / cfg.sparkleTime);
      else if (!c.done || this.state !== 'round') c.sparkle = Math.max(0, c.sparkle - h / cfg.sparkleTime);
      if (c.count >= 0 && c.count < c.thing.n) {
        c._countT += h;
        var k = Math.min(c.thing.n, Math.floor(c._countT / cfg.countStep + 1e-9) + 1);
        if (k > c.count) {
          c.count = k;
          c.vtilt += (k % 2 ? 1 : -1) * kickFor(0.03, c.tiltW, c.tiltZ); c.skin = Math.max(c.skin, 0.4); c.skinPh = 0;
          this._pose(c);
          this._emit({ type: 'count', id: c.id, i: k, n: c.thing.n, x: c.cx, y: c.cy });
        }
      }
      this._pose(c);
    }
  };
  P._stepLanterns = function (h) {
    var cfg = this.cfg;
    for (var i = 0; i < this.lanterns.length; i++) {
      var l = this.lanterns[i];
      l.lit += ((l._litT ? 1 : 0) - l.lit) * Math.min(1, h * cfg.litRate);
      l.flash = Math.max(0, l.flash - h / cfg.flashTime);
      spring(l, 'swing', 'vswing', 0, cfg.lanternOmega, cfg.lanternZeta, h);
      if (Math.abs(l.swing) > cfg.lanternSwingMax) { l.swing = clamp(l.swing, -cfg.lanternSwingMax, cfg.lanternSwingMax); l.vswing *= -0.3; }
    }
  };
  P._stepNotes = function (h) {
    var cfg = this.cfg;
    for (var i = this.notes.length - 1; i >= 0; i--) {
      var n = this.notes[i];
      n.t += h;
      var ft = Math.min(n.T, n.t) - (n.t0 || 0), p = arcAt(n.f, Math.max(0, ft));
      n.x = p.x; n.y = p.y; n.alpha = clamp(n.t / 0.1, 0, 1); n.rot = 0.25 * Math.sin(TAU * 1.5 * n.t);
      if (n.t >= n.T) {
        this.notes.splice(i, 1);
        var l = this.lanterns[n.lantern];
        if (l) {
          l._litT = 1; l.color = n.color; l.flash = 1; l.vswing += kickFor(cfg.lanternKick, cfg.lanternOmega, cfg.lanternZeta) * (n.x1 >= n.x0 ? 1 : -1);
          this._emit({ type: 'lantern', i: n.lantern, color: n.color, note: n.note, x: l.x, y: l.y });
        }
      }
    }
  };

  // ---------------------------------------------------------------- surprises (hedgehog = lamb, sparrow = bird, twinkle stars = fireflies)
  P._surprisesLeave = function () {
    var hg = this.lamb, b = this.bird;
    this._lambNext = -1; this._birdNext = -1; this._firefliesNext = -1;
    if (hg && hg.state !== 'leave') { hg.state = 'leave'; hg.dir = 1; hg.ball = 0; }
    if (b && b.state !== 'leave') this._birdLeave();
    this.fireflies.forEach(function (f) { if (f.state !== 'zip') { f.state = 'zip'; f.zt = 0; } });
  };
  P._lambY = function () { return this.layout.groundY - 8; };
  P._lambStop = function () {
    var L = this.layout, lo = L.pudiBox.x + L.pudiBox.w + 90, hi = L.W - L.ins.right - 90, F = L.cymbal, best = (lo + hi) / 2, bd = 1e9;
    for (var x = lo; x <= hi; x += 10) {
      if (Math.abs(x - F.x) < F.w / 2 + 80) continue;
      var d = Math.abs(x - L.W / 2);
      if (d < bd) { bd = d; best = x; }
    }
    return clamp(best, lo, Math.max(lo, hi));
  };
  P._tapLamb = function () {
    var g = this.lamb, c = this.lambHit() || { x: g.x, y: g.y };
    g._back = g.state; g.state = 'ball'; g.bt = 0; g.rollFrom = g.x; g.tapped = true;
    this._emit({ type: 'lambTap', x: c.x, y: c.y });
  };
  /** The sparrow's perch: the middle of the widest gap between cupcakes on the display board whose bird box is clear of the
   *  bubble / HUD (feet on the board top). */
  P._birdPlan = function () {
    var b = this.bird, L = this.layout, G = L.garland, cfg = this.cfg;
    if (!b) return;
    var xs = [G.x0 + 30].concat(this.lanterns.map(function (l) { return l.x; })).concat([G.x1 - 30]), best = -1, bw = -1, any = 0, aw = -1, by = boardY(G);
    for (var i = 1; i < xs.length; i++) {
      var w = xs[i] - xs[i - 1], mx = (xs[i] + xs[i - 1]) / 2;
      var box = { x: mx - cfg.birdW / 2, y: by - cfg.birdH - cfg.birdHopH, w: cfg.birdW, h: cfg.birdH + cfg.birdHopH };
      var clear = L.keep.every(function (k) { return !boxHit(box, k); });
      if (w > aw + 1e-6) { aw = w; any = i; }
      if (clear && w > bw + 1e-6) { bw = w; best = i; }
    }
    if (best < 0) { best = any; bw = aw; }
    b.perchX = (xs[best] + xs[best - 1]) / 2; b.perchY = by; b.gap = bw;
    // hops stay inside the gap and keep the (lifted) bird box clear of the bubble / HUD
    var clearAt = function (x) { var bx = { x: x - cfg.birdW / 2, y: by - cfg.birdH - cfg.birdHopH, w: cfg.birdW, h: cfg.birdH + cfg.birdHopH }; return L.keep.every(function (k) { return !boxHit(bx, k); }); };
    var hm = Math.max(0, bw / 2 - 34);
    while (hm > 0 && !(clearAt(b.perchX - hm) && clearAt(b.perchX + hm))) hm -= 4;
    b.hopMax = clearAt(b.perchX) ? Math.max(0, hm) : 0;
  };
  P._birdLeave = function () {
    var b = this.bird;
    b.state = 'leave'; b.ft = 0; b.f = arc(b.x, b.y, b.x - 260, -80, 1.0, 20, 0); b.dir = -1;
  };
  P._tapBird = function () {
    var b = this.bird, c = this.birdHit() || { x: b.x, y: b.y };
    var note = this._lastNote >= 0 ? this._lastNote : this.cur && this.cur.song.length ? this.drumById(this.cur.song[0]).note : 0;
    b.sing = 1; b.singT = this.cfg.birdSingTime; b.hopT = 0; b.hopFrom = b.hopTo = b.hopX;
    this._emit({ type: 'birdTap', note: note, x: c.x, y: c.y });
  };
  /** Twinkle-star anchors: free spots (with room for their ± 18 / 12 px wander) in the pot band and the air below the cupcake
   *  shelf — never over a pot, a hit circle, Pudi, the bell or the bubble / HUD; spread out (farthest-point picks). */
  P._fireflyAnchors = function () {
    var L = this.layout, self = this, n = this.fireflies.length, cand = [], i, k;
    var y0 = L.lanternBottom + 30, y1 = Math.max(y0, L.floor - 10), x0 = L.stage.x0 + 30, x1 = L.stage.x1 - 30, my = 0;
    this.drums.forEach(function (c) { my += c.hy; });
    my = this.drums.length ? my / this.drums.length : (y0 + y1) / 2;
    var clear = function (x, y) {
      for (var j = 0; j < self.drums.length; j++) {
        var c = self.drums[j], r = self._hitR(c) + 34, sw = Math.max(c.cushionW, c.shelfW || 0) / 2 + 30;
        if (hyp(x - c.hx, y - c.hy) < r) return false;
        if (Math.abs(x - c.padX) < sw && y > c.padY - 0.2 * c.cushionW - 30 && y < c.padY + c.cushionH + 30) return false;
      }
      if (inBox(L.pudiBox, x, y, 30) || inBox(L.cymbalBox, x, y, 30)) return false;
      return self._clearOfKeep(x, y, 60);
    };
    for (var y = y0; y <= y1; y += 16) for (var x = x0; x <= x1; x += 16) if (clear(x, y)) cand.push({ x: x, y: y });
    if (!cand.length) cand.push({ x: (L.stage.x0 + L.stage.x1) / 2, y: y0 });
    var picks = [];
    var first = cand.reduce(function (b, p) { return Math.abs(p.y - my) + 0.2 * Math.abs(p.x - (x0 + x1) / 2) < Math.abs(b.y - my) + 0.2 * Math.abs(b.x - (x0 + x1) / 2) ? p : b; }, cand[0]);
    picks.push(first);
    while (picks.length < n) {
      var best = cand[0], bd = -1;
      for (i = 0; i < cand.length; i++) { var d = 1e9; for (k = 0; k < picks.length; k++) d = Math.min(d, hyp(cand[i].x - picks[k].x, cand[i].y - picks[k].y)); if (d > bd) { bd = d; best = cand[i]; } }
      picks.push(best);
    }
    this.fireflies.forEach(function (f, j) { f.ax = picks[j].x; f.ay = picks[j].y; });
  };
  P._tapFirefly = function (f) {
    f.state = 'zip'; f.zt = 0; f.glow = 1.6; f.tapped = true;
    this._emit({ type: 'fireflyTap', x: f.x, y: f.y });
  };
  P._stepSurprises = function (h) {
    var cfg = this.cfg, L = this.layout, play = this.state === 'round' && this.phase === 'play', r = this._crng, i;
    // ---- hedgehog: trundles in from the right along the counter, sniffs for crumbs near the middle, leaves
    if (this._lambNext >= 0 && play && !this.lamb) {
      this._lambNext -= h;
      if (this._lambNext < 0) {
        this._lambNext = -1;
        var x0 = this.age <= cfg.surpriseYoungAge ? L.W - L.ins.right - cfg.lambInYoung : L.W - L.ins.right + 90;
        this.lamb = { x: x0, y: this._lambY(), _px: x0, _py: this._lambY(), dir: -1, step: 0, ball: 0, _pball: 0, roll: 0, _proll: 0,
          state: 'walk', t: 0, stopX: this._lambStop(), sniffT: 0, bt: 0, sniff: 0, tapped: false };
        this._emit({ type: 'lamb', x: L.W - L.ins.right - 40, y: this._lambY() });
      }
    }
    var g = this.lamb;
    if (g) {
      g.t += h; g.y = this._lambY();
      if (g.state === 'walk' || g.state === 'leave') {
        g.x += g.dir * cfg.lambSpeed * (g.state === 'leave' ? 1.6 : 1) * h; g.step = (g.step + h * 2.6) % 1; g.sniff = 0;
        if (g.state === 'walk' && g.x <= g.stopX) { g.x = g.stopX; g.state = 'sniff'; g.sniffT = 0; }
        if (g.state === 'leave' && g.x > L.W + 120) this.lamb = null;
      } else if (g.state === 'sniff') {
        g.sniffT += h; g.step = 0; g.sniff = 0.5 + 0.5 * Math.sin(TAU * 2.2 * g.sniffT);
        if (g.sniffT >= cfg.lambSniff) { g.state = 'leave'; g.dir = 1; }
      } else if (g.state === 'ball') {   // curls up (0.25 s), rolls 40 px (0.6 s), uncurls (0.35 s)
        g.bt += h;
        var tb = cfg.lambBallTime, tr = cfg.lambRollTime, tu = cfg.lambUncurl;
        if (g.bt < tb) g.ball = smooth(g.bt / tb);
        else if (g.bt < tb + tr) {
          g.ball = 1; var ur = smooth((g.bt - tb) / tr), nx = g.rollFrom + g.dir * cfg.lambRoll * ur;
          g.roll += (nx - g.x) / cfg.lambBodyR; g.x = nx;
        } else if (g.bt < tb + tr + tu) g.ball = 1 - smooth((g.bt - tb - tr) / tu);
        else { g.ball = 0; g.state = g._back === 'walk' ? 'walk' : 'sniff'; if (g.state === 'walk' && g.x < g.stopX) g.stopX = g.x; }
      }
    }
    // ---- sparrow: flies in, perches on the cupcake shelf between cupcakes, hops along it, sings when tapped, leaves
    if (this._birdNext >= 0 && play && !this.bird) {
      this._birdNext -= h;
      if (this._birdNext < 0) {
        this._birdNext = -1;
        var bx = L.W + 60, by = L.ins.top + 40;
        this.bird = { x: bx, y: by, _px: bx, _py: by, dir: -1, hop: 0, hopX: 0, hopT: -1, hopFrom: 0, hopTo: 0, nextHop: 1.2, sing: 0, singT: 0, flap: 1, state: 'fly', t: 0, ft: 0, f: null };
        this._birdPlan();
        var B = this.bird;
        B.f = arc(bx, by, B.perchX, B.perchY, cfg.birdFlyTime, 40, 0);
        this._emit({ type: 'bird', x: B.perchX, y: B.perchY });
      }
    }
    var b = this.bird;
    if (b) {
      b.t += h;
      if (b.sing > 0) { b.singT -= h; b.sing = clamp(b.singT / cfg.birdSingTime, 0, 1); }
      if (b.state === 'fly' || b.state === 'leave') {
        b.ft += h; var fp = arcAt(b.f, Math.min(b.ft, b.f.T)); b.x = fp.x; b.y = fp.y; b.flap = 0.5 + 0.5 * Math.sin(TAU * 7 * b.ft);
        if (b.state === 'fly' && b.ft >= b.f.T) { b.state = 'perch'; b.x = b.perchX; b.y = b.perchY; b.flap = 0; b.stay = 0; b.f = null; }
        else if (b.state === 'leave' && b.ft >= b.f.T) this.bird = null;
      } else if (b.state === 'perch') {
        b.stay += h; b.flap = 0;
        b.nextHop -= h;
        if (b.hopT < 0 && b.nextHop <= 0 && b.hopMax > 0) { b.hopT = 0; b.hopFrom = b.hopX; b.hopTo = r.float(-b.hopMax, b.hopMax); b.dir = b.hopTo >= b.hopX ? 1 : -1; b.nextHop = r.float(cfg.birdHopEvery[0], cfg.birdHopEvery[1]); }
        if (b.hopT >= 0) {
          b.hopT += h; var uh = clamp(b.hopT / cfg.birdHopTime, 0, 1);
          b.hopX = lerp(b.hopFrom, b.hopTo, uh); b.hop = 4 * uh * (1 - uh);
          if (uh >= 1) { b.hopT = -1; b.hop = 0; }
        }
        b.x = b.perchX + b.hopX; b.y = boardY(L.garland) - b.hop * cfg.birdHopH;
        if (b.stay >= cfg.birdStay) this._birdLeave();
      }
    }
    // ---- twinkle stars: drift in from the window, glow, zip off when tapped (or after a while)
    if (this._firefliesNext >= 0 && play && !this.fireflies.some(function (q) { return q.state !== 'zip'; })) {
      this._firefliesNext -= h;
      if (this._firefliesNext < 0) {
        this._firefliesNext = -1;
        for (i = 0; i < cfg.fireflyN; i++) {
          var sx = r.float(L.stage.x0, L.stage.x1);
          this.fireflies.push({ x: sx, y: -30, _px: sx, _py: -30, r: 10, glow: 0, phase: r.float(0, TAU), state: 'in', t: -i * cfg.fireflyStagger, sx: sx, sy: -30, ax: 0, ay: 0, zt: 0, vx: 0, vy: 0 });
        }
        this._fireflyAnchors();
        var c0 = this._bandCentre();
        this._emit({ type: 'fireflies', n: cfg.fireflyN, x: c0.x, y: L.lanternBottom + 30 });
      }
    }
    for (i = this.fireflies.length - 1; i >= 0; i--) {
      var f = this.fireflies[i];
      f.t += h;
      var tw = 0.5 + 0.5 * Math.sin(TAU * 0.9 * f.t + f.phase);
      if (f.state === 'in') {
        if (f.t < 0) { f.glow = 0; f.x = f.sx; f.y = -30; continue; }
        var ui = smooth(f.t / cfg.fireflyInTime);
        f.x = lerp(f.sx, f.ax, ui) + 14 * Math.sin(TAU * 0.6 * f.t + f.phase) * (1 - ui); f.y = lerp(f.sy, f.ay, ui); f.glow = 0.4 + 0.6 * tw * ui;
        if (f.t >= cfg.fireflyInTime) f.state = 'drift';
      } else if (f.state === 'drift') {
        f.x = f.ax + 18 * Math.sin(TAU * 0.23 * f.t + f.phase); f.y = f.ay + 12 * Math.sin(TAU * 0.31 * f.t + 2 * f.phase); f.glow = 0.35 + 0.65 * tw;
        if (f.t >= cfg.fireflyInTime + cfg.fireflyStay) { f.state = 'zip'; f.zt = 0; }
      } else if (f.state === 'zip') {
        f.zt += h;
        if (!f.vx && !f.vy) { var ang = r.float(-2.6, -0.5); f.vx = Math.cos(ang) * 60; f.vy = Math.sin(ang) * 60; }
        f.vx *= 1 + 3 * h; f.vy *= 1 + 3 * h; f.x += f.vx * h; f.y += f.vy * h;
        f.glow = f.tapped ? Math.max(0, 1.6 - 1.2 * f.zt / cfg.fireflyZip) : Math.max(0, 1 - f.zt / cfg.fireflyZip);
        if (f.zt >= cfg.fireflyZip * 1.5 || f.y < -40 || f.x < -40 || f.x > L.W + 40) this.fireflies.splice(i, 1);
      }
    }
  };

  P._stepPudi = function (h) {
    var b = this.pudi, cfg = this.cfg, L = this.layout;
    b.x = L.pudi.x; b.y = L.pudi.y; b.h = L.pudi.h; b.w = L.pudi.w;
    if (b.moodT > 0) { b.moodT -= h; if (b.moodT <= 0) { b.moodT = 0; b.mood = 'idle'; } }
    b.blinkT -= h;
    if (b.blink && b.blinkT <= 0) { b.blink = false; b.blinkT = this._crng.float(cfg.blink[0], cfg.blink[1]); }
    else if (!b.blink && b.blinkT <= 0) { b.blink = true; b.blinkT = cfg.blinkTime; }
    if (b._hopT >= 0) { b._hopT += h; var u = b._hopT / cfg.hopTime; b.hop = u < 1 ? Math.sin(Math.PI * u) : 0; if (u >= 1) b._hopT = -1; }
    this._lookT -= h;
    var tx = (L.stage.x0 + L.stage.x1) / 2;
    if (this._g) tx = this.finger.x;
    else if (this.hintHand) tx = this.hintHand.x;
    else if (this._lookT > 0) tx = this._lookX;
    else if (this.bird) tx = this.bird.x;
    else if (this.lamb) tx = this.lamb.x;
    else if (this.fireflies.length) tx = this.fireflies[0].x;
    b.lookX += (tx - b.lookX) * Math.min(1, h * cfg.lookRate);
    b.look = clamp((b.lookX - b.x) / 500, -1, 1);
  };

  PB.World = World;
})(window.PB = window.PB || {});
