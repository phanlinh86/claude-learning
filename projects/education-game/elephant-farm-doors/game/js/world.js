/* Toto's Barn Doors — FD.CONFIG + FD.World (headless, deterministic memory game on little barn hatches standing on the
 * window sills of a big red barn wall; DESIGN §1, §1.1, §2; docs/MECHANICS.md is the exact API / renderer contract). Internal
 * names are still the old ones (card / stone / leaf / clam / globe = barn hatch, ledge / branch = window sill, building / tree =
 * the barn wall, Bao = Toto, pterosaur = the stork, vine = the rope swing, ptero_baby = piglet, trike = lamb, dragonfly =
 * ladybird, fern / bloom = the sunflower) — see DESIGN §1.
 *
 * ============================== CONVENTIONS ==============================
 *  Units: logical px (short side = 720), seconds, radians, y DOWN. rot > 0 = clockwise (canvas).
 *  update(dt) runs fixed sub-steps of cfg.step (1/120 s) with an accumulator. At the START of every sub-step every moving
 *  value stores its previous value in its `_p…` partner; the renderer draws v = _v + (v − _v)·w.alpha.
 *  The result depends only on the seed and the sub-step at which inputs arrive.
 *
 *  Hatch c (w.cards[], state down | up | matched; matched hatches STAY open, lit):
 *    box centre (x, y) at rest on its sill, size w × h (aspect 1); pivot (c.px, c.py) = (c.x, c.y + c.h/2) = the sill top.
 *    c.open 0 = both doors shut (picture hidden) … 1 = both doors folded flat open (≤ cfg.openMax 1.10: they bounce off the wall).
 *    c.flip = clamp(open, 0, 1). c.axis is always 'y', c.fdir always −1 (kept for old renderers).
 *    Open ("settle"): the hatch swells (squash +0.06 → −0.06 in 0.1 s), hops 0.03·h, and the door spring (ω 17, ζ 0.45)
 *    swings open → 1, hits the stop at 1.10 and bounces (≈ 0.97 → 1.005 → 1); event bubbles {id, x, y, kind:'straw',
 *    pollen:true} when open first passes 0.5. Shut: a stiff spring (ω 24, ζ 0.85) swings the doors shut; at open < 0.02 →
 *    clack {id, v} + squash + the WOBBLE: event shake {id, x, y, amp, dir} and the hatch rocks ±0.07 rad on its sill (driven
 *    ω 18 spring for 0.35 s, then rings down).
 *    Mismatch: c.droop → 1 (doors sag half-shut) + the shiver (c.wiggle) for the last 0.45 s, then they swing shut (droop → 0).
 *    c.hop ≥ 0 px the whole hatch hops UP (exact parabola), c.squash −0.12..1 (< 0 = stretched tall), c.swing rad = rock on
 *    the base about the pivot (|swing| ≤ 0.08), c.stem = 0, c.bob = 0. c.light 0..1 warm gold glow (after a match); c.bloom
 *    0..≈1.2 the sunflower growing on the sill; c.bounce ≥ 0 px the picture hops in the nook; c.wiggle rad = the
 *    mismatch shiver; c.glow 0..1 hint halo; c.droop 0..1. The pop-up (phase 'deal'): c.grow 0 (not drawn) → spring with
 *    overshoot (≤ 1.12) → 1; c.deal = min(1, grow) (1 once grown ≥ 0.98); c.dealX = c.dealY = 0; c.dealRot rad = the decaying
 *    sway on the base. During phase 'scroll' the NEW barn wall is drawn offset by w.buildingDx.
 *  The barn wall: w.building = { rock, rockDark, sand, ledge, ledgeDark, flag, fern, kind, seed (+ old names) }, layout.grid.building
 *    = rect + top band (roofH, the barn roof edge) + one sill per row (rows[i].y = the sill top = the row's hatch bottoms).
 *  Toto: w.bao { mood, moodT, hop, lean, armA, armExt, armLen, lookX/Y, blink, tail, squash, flipRot, hang, vine, dx, … };
 *    w.bao.vine = the stork's rope swing during the scroll (anchor = the vine top; v.fly / flyX / flyY after the release).
 *    w.dealFrom {x, y} = Toto's front-foot tip (kept for the API; the hatches pop up in place).
 *  Critter: w.critter (surprise round) { type ptero_baby (piglet) | trike (lamb) | dragonfly (ladybird), … }.
 *  w.traffic is always [].
 * ========================================================================
 */
(function (FD) {
  'use strict';

  var CONFIG = {
    // ---- timing / state machine (s)
    step: 1 / 120,             // fixed simulation sub-step
    maxFrame: 1.0,             // largest dt accepted per update() (speed mode passes big dt)
    roundsPerLevel: 4,         // rounds (trees) per chapter (warm-up + 3)
    chapterTimeLimit: 75,      // s since the chapter began: after ≥ chapterMinRounds rounds go to Talk time once exceeded (skill rule)
    chapterMinRounds: 3,
    sessionSoftLimit: 330,     // s since newSession: after it, a chapter may go to Talk time after sessionMinRounds (keeps slow children ≤ 8 min; playtest P2-1)
    sessionMinRounds: 1,       // playtest 2027-01-01: 2 → 1 (slow 3-year-old p90 458 → 416 s, typical kids unchanged)
    introTime: 2.5,            // chapter banner + weather line + the 2.5 s weather crossfade
    matchCelebrate: 0.7,       // s after the LAST pair's check → the tree cheers
    cheerTime: 1.2,            // 'cheer' phase — the stones hop in a wave, sparkles, Bao somersaults
    cheerWave: 0.06,           // s between the stones' cheer hops (slot order)
    roundDoneTime: 0.8,        // stars + Bao's short praise, then the rope swing (pterosaur) / scroll
    scrollTime: 1.6,           // the camera pans one screen width, smooth-step (a layout may need up to scrollTimeMax)
    scrollTimeMax: 1.9,
    scrollSettle: 0.08,        // s after the new dig site is in place → peek
    talkAfterAnswer: 2.0,
    levelDoneTime: 2.0,
    talkAskTime: 12,
    talkGlowAfterAsks: 2,

    // ---- content tuning (playtest-tuned)
    easyFirstMaxAge: 4,        // chapter 1 holds 2 pairs per round up to this age
    pairsByAge: { 3: [2, 2, 2, 3], 4: [2, 2, 3, 3], 5: [2, 3, 4, 4], 6: [3, 3, 4, 5], 7: [3, 4, 4, 5] },
    peekByAge: { 3: 2.4, 4: 2.0, 5: 2.0, 6: 1.5, 7: 1.5 },   // playtest: the deal already shows the cards arriving
    peekPerCard: true,         // × (0.6 + 0.1·stones)

    // ---- surprise round
    surpriseRound: 2,
    surpriseTypes: ['ptero_baby', 'trike', 'dragonfly'],
    surpriseDelay: [3, 5],     // s after play starts (QA: later, so the child has settled into the round)
    adaptHold: true, adaptSlowPlay: 40,

    // ---- layout (DESIGN §2; px)
    shortSide: 720, minLong: 960, maxLong: 1600,
    groundOffset: 90,          // groundY = H − ins.bottom − 90 (top of the valley floor)
    baoDxLand: 110, baoDyLand: 10, baoHLand: 150,   // Bao's feet / seat anchor + body height, landscape
    baoDxPort: 100, baoDyPort: 12, baoHPort: 140,   // portrait (iPad: ≈ 150 CSS px already)
    baoDxTall: 120, baoHTall: 170,   // tall portrait phones (H/W > 1.6): QA — 140 was only ≈ 76 CSS px on an iPhone
    baoBoxW: 1.25, baoBoxH: 1.15,   // keep-out / hit box = 1.25·h × 1.15·h above the feet, centred on x
    baoKeep: 16,              // no stone within 16 px of baoRect
    bodyFeet: [128, 244], bodySocket: [128, 118], bodyShoulder: [152, 136], bodyTail: [84, 220], bodyBox: 256,
    hangHand: [128, 18], hangTail: [84, 200],
    headJoint: [96, 172], headBoxSvg: 192, headK: 0.6,   // head svg: 0.6·h square, joint at (96, 172)/192 on the socket
    bubbleX: 24, bubbleY: 20, bubbleMaxW: 640, bubbleRightGap: 160, bubbleH: 122,
    bubbleHPort: 124, bubbleGapPort: 24,
    hudW: 160, hudH: 96,
    boardTopGap: 24,           // board (dig site incl. its top pad) starts 24 px below the bubble
    boardTopGapPort: 78,       // portrait (visual QA 2027-01-01 P2): the barn roof band (0.30·cw) + vane stay below the bubble
    boardGroundGap: 14,        // stones end ≥ 14 px above groundY
    boardBaoGapLand: 130,     // landscape: board x ≥ bao.x + 130 (stones ≥ pad further right of baoRect)
    boardSide: 24,
    boardBaoTopGap: 46,       // portrait board A (above Bao): bottom ≤ baoRect top − 46 (16 keep-out + 30 hop room)
    boardBaoSideGap: 40,      // portrait board B (right of Bao): x ≥ baoRect right + 40

    // ---- stones / grid / dig site (DESIGN §2)
    cardAspect: 1.0,           // stone w : h (a round-ish stone)
    gapFrac: 0.16, gapMin: 18, // gap x = max(18, 0.16·cw)
    gapYFrac: 0.26, gapYMin: 30,   // gap y = max(30, 0.26·cw): the shelf band + hop room (a hop-flip lifts only ≈ 0.16·h)
    padFrac: 0.22, padMin: 26, // dig site around the grid: pad = max(26, 0.22·cw) sides + top — the rock pillars live in it
    roofFrac: 0.30,            // top band (flags / rope fence) above the dig rect = 0.30·cw (purely visual)
    ledgeK: 0.16,              // ledge thickness = 0.16·cw (its top = the row's stone bottoms)
    ledgeOver: 0.3,            // a ledge runs 0.3·cw past the outer stones (at most the pad: it stays on the site)
    cardMin: { 3: 120, 4: 120, 5: 104, 6: 104, 7: 104 },
    maxEmpty: 2, gridSizeTol: 0.08, gridFillW: 0.5, gridBalanceW: 0.5, gridEmptyW: 0.02,
    cardMax: 200,
    cardMaxTall: 264,          // tall portrait phones (H/W > 1.6): bigger clams fill the wall (QA: 200 left ≈ 200 CSS px empty on a
                               // 393×852 iPhone); the open lid (+0.07·h above the box) and the 0.05·h hop fit in the pad / gaps
    hitPad: 10,
    sameTapHint: 3,
    thirdTapAfter: 1.45,       // playtest 2027-01-01: 1.25 → 1.45 (toddler mistakes with < 1.5 s of both pictures 4–9 % → ≈ 1 %); playtest P2: even the fastest third tap leaves both pictures readable ≥ 1.4 s (≈ 0.2 s to open + 1.25)
    yellowBaoGap: 40,

    // ---- the settle (DESIGN §1.1). open 0 closed globe … 1 fully open globe (≤ cfg.openMax 1.12 while it overshoots)
    lidAngle: 0.62 * Math.PI,  // (kept for old renderers: the hinge angle of Suri's clams; DoorArt ignores it)
    // settle (turn over): the globe SWELLS (squash +A → stretch −A, one sine cycle over swellTime), a tiny hop at the stretch,
    // and openDelay s after the tap the settle spring drives open → 1
    swellTime: 0.10, swellAmp: 0.06,   // squash = +0.06 (the globe crouches) at 0.025 s, −0.06 (stretches tall) at 0.075 s, then relaxes
    openDelay: 0.06,           // the snow start to part during the stretch
    hopOver: 0.03, airOver: 0.16,   // the hop: apex 0.03·h, launched at swellTime/2, lands 0.16 s later → land {kind:'over', hard:false}
    // barn doors (DESIGN §1.1): a lively hinged spring that swings the doors out past flat — they hit the soft stop at
    // openMax (the barn wall), bounce back (× openStopBounce) and settle with 1–2 small bounces (≈ 0.97, ≈ 1.005)
    openOmega: 17,             // settle spring ω (rad/s) — open, hint peek, cheer (Yuki: 14)
    openZeta: 0.45,            // ζ: open ≥ 0.95 ≈ 0.19 s after the tap (Yuki 0.25 s), peak = the stop 1.10 (unclamped it would be ≈ 1.2)
    openMax: 1.10, openStopBounce: 0.3,   // open never passes 1.10 (velocity reversed × 0.3: the doors bounce off the wall)
    bubblesAt: 0.5,            // event bubbles {id, x, y, kind:'straw', pollen:true} when open first passes 0.5 on the way up …
    bubblesDy: 0.40,           // … from the nook centre at (c.px, c.py − 0.40·h)
    squashOver: 0.03,          // squash peak at the hop's soft touchdown
    // fold (turn back): a soft, well-damped spring closes the snow (no bounce below 0)
    foldOmega: 24, foldZeta: 0.85,   // the doors swing shut a touch faster than they open (peak speed ≈ 10.2 vs 9.9 open-units/s):
                               // ≤ 0.05 after ≈ 0.16 s, clack ≈ 0.19 s from fully open; no bounce below 0 (Yuki ω 14: 0.31 s)
    foldAt: 0.02,              // open < 0.02 while folding → clack {id, v} (the wooden "clack"), squash + the wobble (shake) or a rock kick
    squashBack: 0.05,          // squash peak at the fold
    clackMinV: 0,              // (kept) every fold from an open globe sends its clack; a hint peek folds silently
    // cheer wave = the doors CLAP (DESIGN §1.1): each matched hatch's doors swing in to ≈ cheerDip (stiff spring for
    // cheerDipTime) and fly open again, cheerClaps times cheerClapGap s apart (1 → 0.6 → 1 → 0.6 → 1) + one hop at the 1st clap;
    // a straw spray (bubbles {kind:'straw'}) when the first clap re-opens
    hopSmall: 0.04, airSmall: 0.2, // the cheer hop (land {kind:'cheer', hard:false})
    cheerDip: 0.6, cheerDipTime: 0.12, cheerOmega: 22, cheerClaps: 2, cheerClapGap: 0.26,
    // mismatch: both globes droop (c.droop → 1, spring) and shiver in the last shiverTime s before they fold
    shiverAmp: 0.05, shiverHz: 12, shiverTime: 0.45,
    droopOmega: 20, droopZeta: 0.75,   // droop rises to ≈ 1 in ≈ 0.15 s (clamped 0..1); back to 0 while folding
    hopTopGap: 24,             // a hop never lifts a globe above board top − 24 px (the bubble is higher; hudKeep + 8)
    peekStagger: 0.05,         // s between the globes of the peek (settle) / hide (fold) waves, slot order
    playAtHide: 0.5,           // play starts once every globe is below 0.5 and folding
    // ---- landing squash (c.squash −0.12..1: spring, kicked at a landing / fold; < 0 = stretched tall)
    stoneSquashOmega: 18, stoneSquashZeta: 0.35, squashMin: -0.12,
    // ---- sway on the base (c.swing about the pivot): damped spring ω 9, ζ 0.25, |swing| ≤ swingMax
    swingOmega: 9, swingZeta: 0.25, swingMax: 0.08,
    swingKick: 0.2,            // the settle hop's touchdown (rad/s, sign by slot parity)
    swingKickBack: 0.72,       // the fold WITHOUT a shake (shakeAmp 0): a ≈ 0.06 rad rock, the other way (kept)
    swingKickWave: 0.15,       // the peek / hide waves
    swingCheer: 0.15,          // the cheer hops (same sign for all: a wave)
    // ---- the wobble (DESIGN §1.1; internal name 'shake'): when the doors of an open hatch slam shut (the clack) the hatch
    //      rocks on its sill: for shakeTime s a stiffer rock spring (ω shakeOmega, ζ shakeZeta) is driven in step with its own
    //      motion so it keeps rocking ±shakeAmp (2 wobbles), then it rings down freely (a 3rd smaller wobble) and after
    //      shakeTail s hands back to the normal rock spring. Started with swing velocity = dir·shakeAmp·ω (dir = the other way
    //      than the settle). Clamped to swingMax. shakeAtClack false = Yuki's timing (at the start of the fold).
    shakeAmp: 0.07,            // rad: the play fold (mismatch, third-tap reset)
    shakeAmpWave: 0.04,        // rad: the hide wave (every globe at once: gentler)
    shakeTime: 0.35, shakeOmega: 18, shakeZeta: 0.3, shakeTail: 0.45, shakeAtClack: true,
    // ---- the pop-up (DESIGN §1.2): each globe grows out of its ledge (c.grow spring with overshoot) in a seeded order
    dealStagger: 0.09,         // s between pop-ups (seeded order, never plain left-to-right)
    growOmega: 11, growZeta: 0.59,   // grow spring: peak ≈ 1.10, ≥ 0.98 after ≈ 0.24 s, settled (±1 %) by ≈ 0.6 s (ζ 0.40 → 1.25)
    growLand: 0.98,            // grow first ≥ 0.98 → land {kind:'deal', hard:false}
    growMax: 1.12,
    dealRot0: 0.18,            // rad: the sway on the base starts at ±0.18 (seeded sign) …
    dealRotOmega: 8, dealRotZeta: 0.3,   // … and decays (damped spring)
    dealPeekDelay: 0.25,       // peek starts 0.25 s after the last globe has grown (≥ growLand)
    dealSquash: 0.03,          // a tiny squash at the pop-up's "pop"
    dealHand: [0.22, 0.06],    // w.dealFrom = Toto's front-foot tip: shoulder + (0.22·h, 0.06·h) (kept for the API)
    // ---- match / mismatch
    matchAt: 0.95, matchHold: 0.25, matchResolveTime: 0.4, lightTime: 0.4,
    bloomOmega: 14, bloomZeta: 0.45, bloomDelay: [0.05, 0.2], bloomDx: 0.42,   // the ice crystal unfurls on the ledge at x + 0.42·w
    bounceG: 2000, bouncePx: 12, matchHops: 2,
    mismatchShow: 1.6, mismatchShowByAge: { 3: 1.8, 4: 1.8 },   // s both globes stay open (droop + shiver = its last 0.45 s)
    fastReset: true,

    // ---- help
    hintAfterStreak: 2, hintCooldown: 6, hintGlowTime: 6,
    hintPeekDelay: 0.2, hintPeekHold: 0.45, hintPeekOpen: 0.20,   // the hinted globe swells and peeks open to ≈ 0.20, then folds back
    idleTime: 12, idleBackoff: 1.5, idleMax: 30, idleHintFrom: 2,

    // ---- Bao
    moodTime: { happy: 0.9, cheer: 1.6, oops: 0.8, think: 1.4 },
    hopPx: { happy: 14, cheer: 26 }, hopTime: 0.4, lookRate: 6, lookHold: 3,
    leanOmega: 8, leanZeta: 0.5, leanMax: 0.16, leanDx: 120,
    armOmega: 10, armZeta: 0.5, armRest: 1.0, armRestK: 0.3, armMaxK: 0.55, armLeafKeep: 4,
    tailRate: 1.6, tailRateHappy: 3.6,
    blinkEvery: [2.5, 5], blinkTime: 0.12,
    squashOmega: 16, squashZeta: 0.35, squashLand: 0.15,
    flipG: 1143, flipJump: 70, flipDelay: 0.1,     // somersault: 70 px ballistic jump (airtime 0.7 s), −2π
    // ---- the manta tow during the scroll (DESIGN §1: manta + kelp rope). Everything is planned in SCREEN space: Toto leaps up
    //      to the rope (ballistic, g 980), the manta (screen-fixed, never carried off by the old reef) lifts her to the tow
    //      height and glides right toward where her new rock arrives, dives, lets go at towRelK·T and she drops onto the rock
    swingG: 980, leapDelay: 0.05, leapTime: 0.2, handToFeetK: (244 - 18) / 256,
    pteroFeetY: 150,           // (old) manta feet height before the grab when it cannot fly lower
    towRelK: 0.8,              // release at 0.8·T (T = the scroll time)
    towRopeK: 0.45,            // kelp rope length = 0.45·h (h = Toto's height)
    towAngle: 0.8,             // rad: the rope slants forward (manta ahead / up-right of Toto's paws) while towing
    towMantaAbove: 140,        // px the snow goose sprite reaches above its feet (220 px wide drawing: 158/256·220 ≈ 136) …
    towMantaOff: 0,            // … none of it may leave the screen top while towing (visual QA P2-2)
    towHudGap: 8,              // the paws stay ≥ hudH + 8 below the safe top
    towCrestGap: 20,           // … and ≥ 20 px above the reef crest (building.y) of both reefs while high
    towClimbMax: 650,          // climb higher than this (tall portrait screens) → "low" tow just above her rock
    towLowLift: 0.35,          // low tow: paws 0.35·h + 30 px above the seat height
    towLiftTime: 0.3,          // s from the grab to the tow height (quick: the old reef slides in under her)
    towDiveSpeed: 1500,        // px/s average dive speed before the release (sets when the dive starts, ≥ 0.12·T)
    towGlideK: 0.6,            // the paws glide right 60 % of the way to the release x before the dive
    towDrop: 0.35, towDropV: 300,   // released 0.35·h above the seat height, moving down at 300 px/s
    pteroFlyX: 220, pteroFlyY: 260, pteroFlyT: 1.0,   // after the release it flies off: (220, −260)·(fly / 1 s)² (ease-in)
    hangBottomK: (256 - 18) / 256, hangHalfWK: 0.36,

    // ---- critters (surprise round). Sprites: ptero_baby.svg 128 box (feet (64, 120)), trike.svg 192×128 (feet (96, 122)),
    //      dragonfly.svg 128 box (centred) — drawn at the in-game widths below
    babySize: 96, babyFly: 1.4, babyAway: 1.2, babyMove: [8, 14], babyBob: [1.2, 2.8], babyFlapHz: 7,
    // cotton-candy lamb (trike): normal gravity — Bao's trot (ballistic steps 40–52 px, apex 9 px, g 980) and a 90 px tap hop
    trikeW: 144, trikeH: 96, trikeDy: 52, trikeStep: [40, 52], trikeApex: 9, trikeG: 980, trikeStop: 2.5,
    trikeNodEvery: 0.8, trikeBigApex: 90,
    critterCore: 0.6,          // a turnable stone under the finger wins unless the finger is in the middle 60 % of the ptero_baby / dragonfly box
    trikeStopGap: 40,          // the trike stops ≥ 40 px right of baoRect (never on the boulder / at his feet)
    dflySize: 88, dflyRise: 45, dflySwayPx: 26, dflySwayHz: 0.5, dflyFlapHz: 24, dflyAway: 380, dflyLoopR: 46, dflyLoopT: 0.9,
    // QA P2: critters never overlap a clam's tap box — the seahorse rises in a free vertical LANE beside the clams (sway shrunk to
    // fit, ≥ critterGap from every clam column) or, with no lane, swims along the sand below the clams at dflySwim px/s;
    // the puffer fish perches on the reef crest or hovers in open water, its box ≥ critterGap from every clam
    critterGap: 12, dflySwim: 60, dflySwimDy: 44   // critterGap > hitPad (10): a tap never hits both
  };
  FD.CONFIG = CONFIG;

  // dig-site palettes (DESIGN §3: sandy ochre rock, calmer than the answer colours). The stones themselves are identical on
  // every site (DoorArt colours) — no memory cue.
  var ROCKS = [['#CDAE84', '#9E7F5A'], ['#C2A88C', '#907862'], ['#D4B690', '#A5865F'], ['#C7A27A', '#94744F']];   // [base, dark]
  var LEDGES = [['#A88B6A', '#7A6248'], ['#9C8770', '#6E5D4C'], ['#B09276', '#82674F']];
  var FLAGS = ['#E8735F', '#3FA7A3', '#F2B33D', '#7C9BE0'];
  var FERNS = ['#6FAE5B', '#7FB86A', '#5E9E57'];
  var KINDS = ['quarry', 'mesa', 'cliff'];
  var SAND = '#E6CFA3', ROPE = '#B48A5A', ROPE_DARK = '#7E5E3A';
  // old names (Lolo's tree) for shared code
  var LEAVES = ROCKS, BARKS = LEDGES, FLOWERS = FERNS;

  var TAU = Math.PI * 2;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hyp(x, y) { return Math.sqrt(x * x + y * y); }
  function smooth(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }
  function merge(a, b) { var o = {}, k; for (k in a) o[k] = a[k]; if (b) for (k in b) o[k] = b[k]; return o; }
  function inflate(R, m) { return { x: R.x - m, y: R.y - m, w: R.w + 2 * m, h: R.h + 2 * m }; }
  function overlapArea(a, b) {
    var w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    return w > 0 && h > 0 ? w * h : 0;
  }
  function rectGap(a, b) {
    var dx = Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w)), dy = Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h));
    return hyp(dx, dy);
  }
  function inRect(x, y, R) { return !!R && x >= R.x && x <= R.x + R.w && y >= R.y && y <= R.y + R.h; }
  /** Damped spring step (semi-implicit Euler) on o[k] with velocity o[kv] towards target. */
  function spring(o, k, kv, target, w, z, h) { o[kv] += (w * w * (target - o[k]) - 2 * z * w * o[kv]) * h; o[k] += o[kv] * h; }

  /** DESIGN §2 short-side rule: CSS viewport → logical W×H. */
  function logicalSize(cssW, cssH, cfg) {
    cfg = cfg || CONFIG;
    var S = cfg.shortSide, aspect = cssW / Math.max(1, cssH);
    if (cssW >= cssH) return { W: clamp(Math.round(S * aspect), cfg.minLong, cfg.maxLong), H: S };
    return { W: S, H: clamp(Math.round(S / aspect), cfg.minLong, cfg.maxLong) };
  }

  /** The row's ledge top at x (flat: sag 0 — kept as a quadratic for old callers: ye + 4·sag·u·(1 − u)). */
  function vineY(row, x) {
    var u = clamp((x - row.x0) / Math.max(1e-9, row.x1 - row.x0), 0, 1);
    return row.ye + 4 * (row.sag || 0) * u * (1 - u);
  }

  // ------------------------------------------------------------------ Bao geometry
  function baoGeometry(L, cfg) {
    var g = L.bao, h = g.h, B = cfg.bodyBox;
    L.baoRect = { x: g.x - cfg.baoBoxW * h / 2, y: g.y - cfg.baoBoxH * h, w: cfg.baoBoxW * h, h: cfg.baoBoxH * h };
    L.baoSocket = { x: g.x + (cfg.bodySocket[0] - cfg.bodyFeet[0]) / B * h, y: g.y + (cfg.bodySocket[1] - cfg.bodyFeet[1]) / B * h };
    L.baoShoulder = { x: g.x + (cfg.bodyShoulder[0] - cfg.bodyFeet[0]) / B * h, y: g.y + (cfg.bodyShoulder[1] - cfg.bodyFeet[1]) / B * h };
    L.baoTail = { x: g.x + (cfg.bodyTail[0] - cfg.bodyFeet[0]) / B * h, y: g.y + (cfg.bodyTail[1] - cfg.bodyFeet[1]) / B * h };
    L.baoRoom = 200;           // free px above baoRect (set per grid)
  }
  /** Head box from the body pose (socket rotated by lean about the feet, lifted by hop): 0.6·h square, joint on the socket. */
  function headBox(L, cfg, lean, hop) {
    var g = L.bao, h = g.h, sx = L.baoSocket.x - g.x, sy = L.baoSocket.y - g.y, c = Math.cos(lean), s = Math.sin(lean);
    var jx = g.x + c * sx - s * sy, jy = g.y - hop + s * sx + c * sy, S = cfg.headK * h;
    return { x: jx - cfg.headJoint[0] / cfg.headBoxSvg * S, y: jy - cfg.headJoint[1] / cfg.headBoxSvg * S, w: S, h: S, jx: jx, jy: jy };
  }

  function computeLayout(W, H, ins, cfg) {
    ins = { top: +(ins && ins.top) || 0, right: +(ins && ins.right) || 0, bottom: +(ins && ins.bottom) || 0, left: +(ins && ins.left) || 0 };
    var portrait = H > W, tall = H / W > 1.6;
    var groundY = H - ins.bottom - cfg.groundOffset;
    var bao = portrait ? (tall ? { x: ins.left + cfg.baoDxTall, y: groundY + cfg.baoDyPort, h: cfg.baoHTall }
      : { x: ins.left + cfg.baoDxPort, y: groundY + cfg.baoDyPort, h: cfg.baoHPort })
      : { x: ins.left + cfg.baoDxLand, y: groundY + cfg.baoDyLand, h: cfg.baoHLand };
    var L = { W: W, H: H, ins: ins, portrait: portrait, tall: tall, groundY: groundY, bao: bao };
    baoGeometry(L, cfg);
    var GR = L.baoRect;
    var bx = ins.left + cfg.bubbleX;
    var bubble = portrait
      ? { x: bx, y: ins.top + cfg.hudH + cfg.bubbleGapPort, w: Math.min(cfg.bubbleMaxW, W - bx - ins.right - cfg.bubbleX), h: cfg.bubbleHPort }
      : { x: bx, y: ins.top + cfg.bubbleY, w: Math.min(cfg.bubbleMaxW, W - bx - ins.right - cfg.bubbleRightGap), h: cfg.bubbleH };
    var hud = { x: W - ins.right - cfg.hudW, y: 0, w: cfg.hudW + ins.right, h: ins.top + cfg.hudH };
    var top = bubble.y + bubble.h + (portrait && cfg.boardTopGapPort != null ? cfg.boardTopGapPort : cfg.boardTopGap), bottom = groundY - cfg.boardGroundGap, boards;
    if (!portrait) {
      var lx = bao.x + cfg.boardBaoGapLand;
      boards = [{ x: lx, y: top, w: W - ins.right - cfg.boardSide - lx, h: bottom - top }];
    } else {
      var ax = ins.left + cfg.boardSide, bxx = GR.x + GR.w + cfg.boardBaoSideGap;
      boards = [
        { x: ax, y: top, w: W - ins.right - cfg.boardSide - ax, h: GR.y - cfg.boardBaoTopGap - top },   // A: above Bao
        { x: bxx, y: top, w: W - ins.right - cfg.boardSide - bxx, h: bottom - top },                      // B: right of Bao
        { x: ax, y: top, w: W - ins.right - cfg.boardSide - ax, h: bottom - top, bao: true }             // C: full; the last row's
      ];                                                                                                     // empty slots over Bao
    }
    boards.forEach(function (b) { b.w = Math.max(0, b.w); b.h = Math.max(0, b.h); });
    L.bubble = bubble; L.hud = hud; L.boards = boards; L.board = boards[0];
    L.safe = { x: ins.left, y: ins.top, w: W - ins.left - ins.right, h: H - ins.top - ins.bottom };
    L.floor = { y0: groundY, y1: H, trikeY: groundY + cfg.trikeDy, frogY: groundY + cfg.trikeDy };
    L.road = { y0: groundY + 40, y1: H };      // old name
    L.grid = null;
    L.dee = bao; L.deeRect = GR;               // old names
    return L;
  }

  /* ------------------------------------------------------------------ grid + dig site
   * Every cols × rows with ≤ maxEmpty (2) empty slots in the last row (centred, ≥ 2 stones), on every board. The dig site (grid +
   * pad on the sides and the top) must fit the board. Among the layouts whose leaf is within gridSizeTol (8 %) of the largest,
   * the best score = size/largest + gridFillW·fill − gridBalanceW·offset − gridEmptyW·empty wins (fill = the tree's share of
   * the play area, offset = |board centre − screen centre| / W); ties → squarer, board A, more columns / rows. */
  /** The clam size cap: cardMaxTall on tall portrait phones, cardMax elsewhere. */
  function cardMaxOf(L, cfg) { return L.tall && cfg.cardMaxTall ? cfg.cardMaxTall : cfg.cardMax; }
  function gapOf(cw, cfg) { return Math.max(cfg.gapMin, cfg.gapFrac * cw); }
  function gapYOf(cw, cfg) { return Math.max(cfg.gapYMin, cfg.gapYFrac * cw); }
  function padOf(cw, cfg) { return Math.max(cfg.padMin, cfg.padFrac * cw); }
  /** Board C (portrait, full height): rows above Bao end ≥ boardBaoTopGap above baoRect, the last row is right-aligned and
   * its leftmost leaf keeps baoKeep + 0.15·ch (swing) right of baoRect. Returns the largest cw (0 when none fits). */
  function fitCardC(L, b, cols, rows, lastN, cfg) {
    if (rows < 2 || lastN >= cols) return 0;
    var a = cfg.cardAspect, R = L.baoRect, lo = 0, hi = Math.max(1, b.w / cols);
    function okY(cw) {
      var ch = cw / a, g = gapOf(cw, cfg), gy = gapYOf(cw, cfg), p = padOf(cw, cfg);
      return cols * cw + (cols - 1) * g + 2 * p <= b.w + 1e-9 && rows * ch + (rows - 1) * gy + p <= b.h + 1e-9 &&
        b.y + p + (rows - 1) * ch + (rows - 2) * gy <= R.y - cfg.boardBaoTopGap + 1e-9;
    }
    function okX(cw) {
      var ch = cw / a, g = gapOf(cw, cfg), p = padOf(cw, cfg), gw = cols * cw + (cols - 1) * g;
      var x0 = b.x + (b.w - gw - 2 * p) / 2 + p;
      return x0 + (cols - lastN) * (cw + g) >= R.x + R.w + cfg.baoKeep + 0.15 * ch - 1e-9;
    }
    if (!okY(1e-6)) return 0;
    for (var i = 0; i < 44; i++) { var m = (lo + hi) / 2; if (okY(m)) lo = m; else hi = m; }
    var cw = Math.min(lo, cardMaxOf(L, cfg));
    while (cw >= 40 && !okX(cw)) cw -= 1;
    return cw >= 40 ? cw : 0;
  }
  function fitCard(b, cols, rows, cfg) {
    var a = cfg.cardAspect, lo = 0, hi = Math.max(1, b.w / cols);
    function ok(cw) {
      var g = gapOf(cw, cfg), gy = gapYOf(cw, cfg), p = padOf(cw, cfg);
      return cols * cw + (cols - 1) * g + 2 * p <= b.w + 1e-9 && rows * cw / a + (rows - 1) * gy + p <= b.h + 1e-9;
    }
    if (!ok(lo + 1e-6)) return 0;
    for (var i = 0; i < 44; i++) { var m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; }
    return lo;
  }
  function chooseGrid(L, n, age, cfg) {
    // candidates: every board × cols × rows with ≤ maxEmpty empty slots, the last row holding ≥ 2 leaves (or full)
    var cands = [], top = 0, bi, cols;
    for (bi = 0; bi < L.boards.length; bi++) {
      var b = L.boards[bi];
      for (cols = 1; cols <= n; cols++) {
        var rows = Math.ceil(n / cols), empty = cols * rows - n, lastN = n - (rows - 1) * cols;
        if (empty > cfg.maxEmpty || (empty > 0 && lastN < 2 && !b.bao)) continue;   // board C: one stone in the corner is fine
        if (cols === 1 && n > 2) continue;                                        // never a single column of stones
        var raw = b.bao ? fitCardC(L, b, cols, rows, lastN, cfg) : fitCard(b, cols, rows, cfg), sc = Math.min(raw, cardMaxOf(L, cfg));
        if (!(sc > 0)) continue;
        cands.push({ sc: sc, raw: raw, cols: cols, rows: rows, bi: bi, empty: empty });
        top = Math.max(top, sc);
      }
    }
    // the largest leaf wins — but among layouts within gridSizeTol of it, prefer the one that fills the play area best and
    // sits horizontally balanced on the screen (QA: a 2×5 column right of Bao left 36 % of an iPhone empty)
    var minW = cfg.cardMin[age] || cfg.cardMin[5], S = L.safe, areaTop = L.boards[0].y, areaH = Math.max(1, L.groundY - areaTop);
    var best = null;
    for (var k = 0; k < cands.length; k++) {
      var q = cands[k];
      if (q.sc < top * (1 - cfg.gridSizeTol) - 1e-9 || (top >= minW && q.sc < minW - 1e-9)) continue;
      var gw = q.cols * q.sc + (q.cols - 1) * gapOf(q.sc, cfg) + 2 * padOf(q.sc, cfg);
      var gh = q.rows * q.sc / cfg.cardAspect + (q.rows - 1) * gapYOf(q.sc, cfg) + padOf(q.sc, cfg);
      var bb = L.boards[q.bi], cx = bb.x + bb.w / 2;
      var fill = Math.min(1, gw / S.w) * Math.min(1, gh / areaH), off = Math.abs(cx - (S.x + S.w / 2)) / S.w;
      q.score = q.sc / top + cfg.gridFillW * fill - cfg.gridBalanceW * off - cfg.gridEmptyW * q.empty;
      var better = !best || q.score > best.score + 1e-6;
      if (!better && Math.abs(q.score - best.score) <= 1e-6) {
        var sq = Math.abs(q.cols - q.rows) - Math.abs(best.cols - best.rows);
        if (sq !== 0) better = sq < 0; else if (q.bi !== best.bi) better = q.bi < best.bi;
        else better = (L.portrait ? q.rows - best.rows : q.cols - best.cols) > 0;
      }
      if (better) best = q;
    }
    var B = L.boards[best.bi], cw = best.sc, ch = cw / cfg.cardAspect, gap = gapOf(cw, cfg), gapY = gapYOf(cw, cfg), pad = padOf(cw, cfg);
    var gw = best.cols * cw + (best.cols - 1) * gap, gh = best.rows * ch + (best.rows - 1) * gapY;
    var x0 = B.x + (B.w - gw - 2 * pad) / 2 + pad, y0 = B.y + (B.h - gh - pad) / 2 + pad, slots = [];
    // board C: as low as Bao's keep-out lets it (the last row stands on the floor beside him — square stones leave height spare)
    if (B.bao) y0 = Math.min(B.y + B.h - gh, L.baoRect.y - cfg.boardBaoTopGap - (best.rows - 1) * ch - (best.rows - 2) * gapY);
    for (var k = 0; k < n; k++) {
      var r = Math.floor(k / best.cols), c = k % best.cols, inRow = Math.min(best.cols, n - r * best.cols);
      var off = (best.cols - inRow) * (cw + gap) * (B.bao ? 1 : 0.5);      // board C: the last row right-aligned
      slots.push({ x: x0 + off + c * (cw + gap) + cw / 2, y: y0 + r * (ch + gapY) + ch / 2, row: r });
    }
    var g = { cols: best.cols, rows: best.rows, cw: cw, ch: ch, gap: gap, gapX: gap, gapY: gapY, pad: pad, x0: x0, y0: y0, n: n, slots: slots,
      boardIndex: best.bi, board: B, rect: { x: x0, y: y0, w: gw, h: gh }, minOk: cw >= (cfg.cardMin[age] || cfg.cardMin[5]) - 1e-9 };
    g.building = treeRect(L, g, cfg);
    // every stone rests on its row's ledge: pivot = the bottom contact point, no stem
    for (k = 0; k < n; k++) {
      var s = slots[k];
      s.px = s.x; s.py = s.y + ch / 2; s.stem = 0;
    }
    return g;
  }
  /** Dig-site rect around the grid down to the floor + top band + one ledge per row; no door. */
  function treeRect(L, g, cfg) {
    var R = g.rect, p = g.pad, ground = L.groundY + 4, rows = [], over = Math.min(cfg.ledgeOver * g.cw, p);   // stays on the site
    for (var r = 0; r < g.rows; r++) {
      var top = g.y0 + r * (g.ch + g.gapY), y = top + g.ch;           // ledge top = the row's stone bottoms
      var x0 = R.x - over, x1 = R.x + R.w + over;
      if (g.board.bao && r === g.rows - 1) {   // board C: the short last row's ledge starts at its first stone (not over Bao)
        var first = g.slots[(g.rows - 1) * g.cols]; x0 = first.x - g.cw / 2 - over;
      }
      rows.push({ y: y, ye: y, x0: x0, x1: x1, sag: 0, top: top, thick: cfg.ledgeK * g.cw });
    }
    return { x: R.x - p, y: R.y - p, w: R.w + 2 * p, h: ground - (R.y - p), roofH: cfg.roofFrac * g.cw, pad: p, rows: rows,
      door: null, doorX: null, doorW: null };
  }
  /** How high a stone at slot s may hop: never above board top − hopTopGap (nor into hudKeep + 8 when it is above the stone). */
  function hopRoom(L, g, s, cfg) {
    var top = s.y - g.ch / 2, lim = g.board.y - cfg.hopTopGap, K = L.hudKeep;
    if (K && s.x + g.cw / 2 > K.x && s.x - g.cw / 2 < K.x + K.w && K.y + K.h <= top) lim = Math.max(lim, K.y + K.h + 8);
    return Math.max(0, top - lim);
  }
  /** Free px above baoRect before the keep-out of a leaf that overlaps her horizontally (for hops / the backflip). */
  function baoRoom(L, g, cfg) {
    var R = L.baoRect, room = 200;
    if (g) for (var i = 0; i < g.slots.length; i++) {
      var s = g.slots[i], lx = s.x - g.cw / 2 - cfg.baoKeep, rx = s.x + g.cw / 2 + cfg.baoKeep;
      if (rx <= R.x || lx >= R.x + R.w) continue;
      var bot = s.y + g.ch / 2 + cfg.baoKeep;
      if (bot <= R.y + 1e-6) room = Math.min(room, R.y - bot);
    }
    return Math.max(0, room);
  }

  // ------------------------------------------------------------------ the manta tow plan
  /* Toto's trip from the old rock to the new one while the camera pans W in T s (camera = W·smooth(t / T)). Everything is in
   * SCREEN coordinates, so the manta never rides off with the old reef. Per sub-step n (from leapDelay):
   *   leap   : ballistic (g = swingG) from her paws at the seat straight up, apex at the rope end G after leapTime;
   *   grab   : the manta lifts her (cubic Hermite, towLiftTime) to the tow point at height yT, glides right (towGlideK of the way
   *            to the release x), dives so that at tR = towRelK·T her paws are at R = (new seat x at tR, seat y − towDrop·h)
   *            moving (vx, towDropV) with vx = the rock's mean screen speed over the drop;
   *   fly    : ballistic drop (g = swingG, vx constant) — her paws meet the new seat (it moves left with the camera) exactly at
   *            the landing (seat height).
   * yT = "high": ≥ hudH + towHudGap under the safe top, the manta at most towMantaOff above the screen, and ≤ min crest − towCrestGap
   * of both reefs (crests: building.y; pass `crestY`); or "low" (just above her rock) when the climb would exceed towClimbMax.
   * The manta's feet = paws + rope (towRopeK·h) slanted forward by towAngle (eased in at the grab, out at the dive).
   * Returns S {x, y (paws), a (body tilt), ph (0 leap, 1 towed, 2 drop), mx, my (manta feet)} and nGrab, nRel, nLand. */
  function planSwing(L, cfg, T0, crestY) {
    var h = cfg.step, g = cfg.swingG, lo = L.bao, H = lo.h, W = L.W, ins = L.ins, T = T0;
    var ax = lo.x, ay = lo.y - cfg.handToFeetK * H, n0 = Math.round(cfg.leapDelay / h), nl = Math.round(cfg.leapTime / h);
    var Lr = cfg.towRopeK * H, phiT = cfg.towAngle, cs = Math.cos(phiT);
    function cam(t) { return W * smooth(t / T); }
    function seatX(t) { return ax + W - cam(t); }              // the NEW seat (paws x) on screen
    var yHigh = Math.max(ins.top + cfg.hudH + cfg.towHudGap, ins.top + cfg.towMantaAbove - cfg.towMantaOff + Lr * cs);
    if (crestY !== undefined && crestY !== null) yHigh = Math.max(ins.top + cfg.hudH + cfg.towHudGap, ins.top + cfg.towMantaAbove - cfg.towMantaOff + Lr * cs, Math.min(yHigh, crestY - cfg.towCrestGap));
    var low = ay - yHigh > cfg.towClimbMax, yT = low ? ay - cfg.towLowLift * H - 30 : yHigh;
    // the leap: straight up from the seat (screen), apex at G after nl steps of the integrator
    var t0 = n0 * h, x0 = ax - cam(t0), vy = -g * nl * h, x = x0, y = ay, S = { x: [], y: [], a: [], ph: [], mx: [], my: [] };
    var phi = 0;
    function push(px, py, a, ph, fx, fy) { S.x.push(px); S.y.push(py); S.a.push(a); S.ph.push(ph); S.mx.push(fx); S.my.push(fy); }
    for (var i = 0; i < nl; i++) { vy += g * h; y += vy * h; push(x, y, 0, 0, x + Lr * Math.sin(phi), y - Lr); }
    var nGrab = S.x.length, G = { x: x, y: y }, tG = t0 + nl * h;
    // the release point / velocity: R right above where the new seat is at tR, drifting with it during the drop
    var tR = cfg.towRelK * T, drop = cfg.towDrop * H, vyR = cfg.towDropV, tf = (-vyR + Math.sqrt(vyR * vyR + 2 * g * drop)) / g;
    var R = { x: seatX(tR), y: ay - drop }, vxR = (seatX(tR + tf) - seatX(tR)) / tf;
    var tL1 = tG + cfg.towLiftTime;                                        // at the tow height
    var tD = Math.max(tL1 + 0.05, tR - Math.max(0.12 * T, Math.abs(R.y - yT) / cfg.towDiveSpeed));   // the dive starts
    var Pt = { x: G.x + 0.25 * cfg.towGlideK * (R.x - G.x), y: yT }, Pd = { x: G.x + cfg.towGlideK * (R.x - G.x), y: yT };
    function herm(p0, v0, p1, v1, u, D) { var u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * D * v0 + (-2 * u3 + 3 * u2) * p1 + (u3 - u2) * D * v1; }
    function towAt(t) {
      if (t <= tL1) { var D1 = tL1 - tG, u1 = (t - tG) / D1; return { x: herm(G.x, 0, Pt.x, 0, u1, D1), y: herm(G.y, 0, Pt.y, 0, u1, D1), k: smooth(u1) }; }
      if (t <= tD) { var D2 = tD - tL1, u2 = (t - tL1) / D2; return { x: herm(Pt.x, 0, Pd.x, 0, u2, D2), y: yT, k: 1 }; }
      var D3 = tR - tD, u3 = (t - tD) / D3; return { x: herm(Pd.x, 0, R.x, vxR, u3, D3), y: herm(yT, 0, R.y, vyR, u3, D3), k: 1 - smooth(u3) };
    }
    var nR = Math.round(tR / h) - n0, px = x, ok = true;
    for (var n = nGrab; n < nR; n++) {
      var t = (n0 + n + 1) * h, q = towAt(t), vx = (q.x - px) / h;
      phi = phiT * q.k; px = q.x;
      push(q.x, q.y, clamp(-vx / 3000, -0.3, 0.3), 1, q.x + Lr * Math.sin(phi), q.y - Lr * Math.cos(phi));
    }
    var nRel = S.x.length;
    // the drop: ballistic, vx constant; she rights herself (spring to upright)
    var lastX = S.x[nRel - 1], lastY = S.y[nRel - 1], fvx = vxR, fvy = vyR, ang = S.a[nRel - 1], av = 0, fx = S.mx[nRel - 1], fy = S.my[nRel - 1];
    x = lastX; y = lastY;
    for (i = 0; i < 2000; i++) {
      var py0 = y, px0 = x;
      fvy += g * h; x += fvx * h; y += fvy * h;
      av += (-64 * ang - 2 * 0.8 * 8 * av) * h; ang += av * h;
      if (fvy > 0 && y >= ay) {
        var u = (ay - py0) / (y - py0), lx = px0 + (x - px0) * u;
        push(lx, ay, 0, 2, fx, fy);
        break;
      }
      push(x, y, ang, 2, fx, fy);
    }
    var nLand = S.x.length, tLand = (n0 + nLand) * h;
    var xMin = ins.left + cfg.hangHalfWK * H, xMax = W - ins.right - cfg.hangHalfWK * H;
    for (i = 0; i < nLand; i++) if (S.x[i] < xMin - 1e-6 || S.x[i] > xMax + 1e-6 || S.y[i] < ins.top + cfg.hudH - 1e-6 || S.y[i] + cfg.hangBottomK * H > L.groundY + 24 + 1e-6) ok = false;
    if (tLand > T - 0.02) ok = false;
    return { S: S, T: T, n0: n0, nGrab: nGrab, nRel: nRel, nLand: nLand, tLand: tLand, ax: ax, ay: ay, Lv: Lr, yT: yT, low: low, ok: ok,
      Gx: S.mx[0], Py: S.my[0], R: R, vxR: vxR, tR: tR, landX: S.x[nLand - 1], landSeatX: seatX(tLand) };
  }

  // ------------------------------------------------------------------ World
  function World(opts) {
    opts = opts || {};
    this.cfg = merge(CONFIG, opts.config);
    this.seed = opts.seed !== undefined ? opts.seed : 1;
    this.rng = new FD.RNG(this.seed);                                  // content / hints (the game's own stream)
    this.arng = new FD.RNG(((this.seed >>> 0) ^ 0xA5A5F00D) >>> 0);    // ambient: trees, critters, blinks
    this.age = FD.Content.ageOf(opts.age !== undefined ? opts.age : 4);
    this.lang = opts.lang === 'vi' ? 'vi' : 'en';
    this._pendingAge = this.age; this._pendingLang = this.lang;
    this.state = 'menu'; this.phase = null;
    this.level = 0; this.levels = []; this.topic = null; this.weather = 0;
    this.round = 0; this.roundsPerLevel = this.cfg.roundsPerLevel;
    this.stars = 0; this.levelStars = 0; this.roundStars = 0;
    this.mismatches = 0; this.streak = 0; this.found = 0; this.pairs = 0;
    this.time = 0; this.stateTime = 0; this.phaseTime = 0; this.alpha = 0; this._acc = 0;
    this.cur = null; this.cards = []; this.rewards = []; this.collected = []; this.open = [];
    this.talk = null; this.talkAnswered = null;
    this.held = null; this.pairsHeld = false; this.wind = 0; this.hudKeep = opts.hudKeep || null; this.lastTopics = null; this.lastTopics2 = null;
    this.surprise = null; this._surpriseOff = 0; this._sameN = 0; this._hard = false; this._lastPairs = 0; this._playStart = 0;
    this.building = null; this.prevBuilding = null; this.lastBuilding = null;
    this.scroll = 0; this.scrollT = 1; this._pscroll = 0; this._pscrollT = 1; this._scroll0 = 0; this.buildingDx = 0; this.prevDx = 0;
    this.scrollTime = this.cfg.scrollTime; this._plan = null; this._planKey = '';
    this.critter = null; this._critterAt = -1; this.traffic = [];
    this.cheer = 0;
    this.finger = { x: 0, y: 0, down: false };
    this.bao = { mood: 'idle', moodT: 0, lookX: 0, lookY: 0, hop: 0, _phop: 0, _hopT: -1, _hopPx: 0, _hopN: 0,
      lean: 0, _plean: 0, _vlean: 0, armA: this.cfg.armRest, _parmA: this.cfg.armRest, _varmA: 0, armExt: 0, _parmExt: 0, _varmExt: 0,
      armLen: 0, _parmLen: 0, shX: 0, shY: 0, blink: 0, _blinkT: 3, _blinkOn: 0, tail: 0, _ptail: 0,
      squash: 0, _psquash: 0, _vsquash: 0, flipRot: 0, _pflipRot: 0, _flipT: -1, _flipJ: 0, _flipV: 0, _flipDelay: -1,
      hang: false, vine: null, dx: 0, _pdx: 0, _landed: true, tx: 0, ty: 0, walking: false, walk: 0 };
    this.events = []; this.sessions = 0; this.interactive = false; this.solved = false;
    this._mis = null; this._anims = []; this._idleN = 0; this._idleT = 0; this._idleGap = this.cfg.idleTime; this._doneT = -1;
    this._lastHintT = -1e9; this.levelStartTime = 0; this._talkAskT = 0; this._talkAsks = 0; this._hist = [];
    this._lookId = null; this._lookT = -1e9; this._holdT = -1; this._lastTapId = null; this._gridVer = 0;
    this.setViewport(opts.width || 1280, opts.height || 720, opts.ins || null);
    var Lb = this.layout.board;
    this.bao.lookX = Lb.x + Lb.w / 2; this.bao.lookY = Lb.y + Lb.h / 2;
    this._stepArm(0);
    this.bao._parmLen = this.bao.armLen;
  }
  World.logicalSize = logicalSize;
  World.computeLayout = function (W, H, ins, cfg) { return computeLayout(W, H, ins, merge(CONFIG, cfg)); };
  World.chooseGrid = function (L, n, age, cfg) { return chooseGrid(L, n, FD.Content.ageOf(age || 4), merge(CONFIG, cfg)); };
  World.planSwing = function (L, cfg, T, crestY) { var c = merge(CONFIG, cfg); return planSwing(L, c, T || c.scrollTime, crestY); };
  World.vineY = vineY;
  World.rectGap = rectGap; World.overlapArea = overlapArea;
  World.ROCKS = ROCKS; World.LEDGES = LEDGES; World.FLAGS = FLAGS; World.FERNS = FERNS; World.KINDS = KINDS;
  World.LEAVES = LEAVES; World.BARKS = BARKS; World.FLOWERS = FLOWERS;   // old names
  World.hopRoom = hopRoom; World.cardMaxOf = function (L, cfg) { return cardMaxOf(L, merge(CONFIG, cfg)); };
  /** Bao's head box (from the body pose; alpha given → interpolated): { x, y, w, h, jx, jy } (jx, jy = the neck socket). */
  World.baoHead = function (w, alpha) {
    var g = w.bao, a = alpha === undefined ? 1 : alpha;
    return headBox(w.layout, w.cfg, g._plean + (g.lean - g._plean) * a, g._phop + (g.hop - g._phop) * a);
  };
  /** Axis-aligned bounds of stone c rocked by `swing` about its bottom contact point (c.px, c.py) and lifted by `hop`
   * (defaults: its current values; logical px, at its slot). */
  World.stoneBounds = World.leafBounds = function (c, swing, hop) {
    var a = swing === undefined ? c.swing : swing, up = hop === undefined ? (c.hop || 0) : hop;
    var cs = Math.cos(a), sn = Math.sin(a), xs = [], ys = [];
    [[-c.w / 2, -c.h / 2], [c.w / 2, -c.h / 2], [-c.w / 2, c.h / 2], [c.w / 2, c.h / 2]].forEach(function (p) {
      var dx = c.x + p[0] - c.px, dy = c.y + p[1] - c.py;
      xs.push(c.px + cs * dx - sn * dy); ys.push(c.py - up + sn * dx + cs * dy);
    });
    var x0 = Math.min.apply(null, xs), y0 = Math.min.apply(null, ys);
    return { x: x0, y: y0, w: Math.max.apply(null, xs) - x0, h: Math.max.apply(null, ys) - y0 };
  };

  var P = World.prototype;
  Object.defineProperty(P, 'items', { get: function () { return this.cards; } });
  Object.defineProperty(P, 'dee', { get: function () { return this.bao; } });
  Object.defineProperty(P, 'miu', { get: function () { return this.bao; } });
  P._emit = function (e) { this.events.push(e); };
  P.drainEvents = function () { var e = this.events; this.events = []; return e; };
  P.setAge = function (a) { this._pendingAge = FD.Content.ageOf(a); };
  P.setLang = function (l) { this._pendingLang = l === 'vi' ? 'vi' : 'en'; };
  P.cardById = function (id) { for (var i = 0; i < this.cards.length; i++) if (this.cards[i].id === id) return this.cards[i]; return null; };
  P.itemById = P.cardById;
  P._setState = function (s) { this.state = s; this.stateTime = 0; };
  P._setPhase = function (p) { this.phase = p; this.phaseTime = 0; };
  P._mood = function (m, noHop) {
    var d = this.bao; d.mood = m; d.moodT = this.cfg.moodTime[m] || 1;
    if (this.cfg.hopPx[m] && !noHop && !d.hang) {
      d._hopT = 0; d._hopPx = Math.min(this.cfg.hopPx[m], this.layout.baoRoom); d._hopN = m === 'cheer' ? 3 : 1;
    }
  };
  P.cancelDrag = function () { this.finger.down = false; };
  P.skipTalk = function () { if (this.state === 'talk') this._levelDone(); };
  P.prompt = function () { return this.cur ? { promptKey: this.cur.promptKey, params: this.cur.params } : null; };
  P._mismatchShow = function () { var b = this.cfg.mismatchShowByAge; return (b && b[this.age] !== undefined) ? b[this.age] : this.cfg.mismatchShow; };
  /** Stone rect (logical px, unrotated, at rest on its ledge; add w.buildingDx while scrolling). Hit tests use it. */
  P.cardRect = function (c) { return { x: c.x - c.w / 2, y: c.y - c.h / 2, w: c.w, h: c.h }; };
  /** Tight hit box of the critter (logical px) or null. */
  P.critterRect = function () {
    var k = this.critter, cfg = this.cfg, s;
    if (!k || k.state === 'gone') return null;
    if (k.type === 'ptero_baby') { s = cfg.babySize; return { x: k.x - 0.42 * s, y: k.y - 0.85 * s, w: 0.84 * s, h: 0.85 * s }; }
    if (k.type === 'trike') { return { x: k.x - 0.45 * cfg.trikeW, y: k.y - k.hy - 0.9 * cfg.trikeH, w: 0.9 * cfg.trikeW, h: 0.9 * cfg.trikeH }; }
    s = cfg.dflySize; return { x: k.x - 0.5 * s, y: k.y - 0.4 * s, w: s, h: 0.8 * s };
  };
  /** Bao's hit box: baoRect, or the hanging body while she swings. */
  P.baoBox = function () {
    var g = this.bao, L = this.layout, cfg = this.cfg, H = L.bao.h;
    if (g.hang && g.vine) return { x: g.vine.hx - cfg.hangHalfWK * H, y: g.vine.hy, w: 2 * cfg.hangHalfWK * H, h: cfg.hangBottomK * H };
    var R = L.baoRect; return { x: R.x + g.dx, y: R.y, w: R.w, h: R.h };
  };

  // ---------------------------------------------------------------- viewport
  P.setViewport = function (W, H, ins) {
    var old = this.layout;
    this.layout = computeLayout(W, H, ins, this.cfg);
    var hk = this.hudKeep;
    this.layout.hudKeep = hk && hk.w > 0 && hk.h > 0 ? { x: +hk.x, y: +hk.y, w: +hk.w, h: +hk.h } : null;
    this.dealFrom = this._dealFrom();
    this.prevBuilding = null; this.lastBuilding = null;     // frozen snapshots of another layout: dropped
    if (this.cur && this.cards.length) {
      this._relayoutRound();
      if (this.state === 'round' && this.phase === 'deal') this._dealSnap();   // a resize mid-deal: every card is on its shelf now
    }
    else this.layout.grid = null;
    this._gridVer++;
    var L = this.layout, d = this.bao;
    // a resize / rotation mid-scroll: Bao is put on the NEW log at once (she rides in with it; one 'land' per scroll)
    if (this.phase === 'scroll' && this.state === 'round') {
      this.buildingDx = (1 - this.scrollT) * W; this.prevDx = -this.scrollT * W;
      this._landNow();
    }
    else if (d.hang || d.vine) this._endSwing(false);
    this._planKey = '';
    if (old) {
      var k = this.critter;
      if (k) {
        if (k.type === 'trike') { k.y = k._py = L.floor.trikeY; k.x = k._px = k.x * W / old.W; k.xStop = this._trikeStopX(); if (k._hop) k._hop.x0 = k.x; }
        else if (k.type === 'ptero_baby' && L.grid && k.state === 'sit') { if (this._perch(k, k.perchI)) { k.x = k._px = k.sx0; k.y = k._py = k.sy0; } else this._babyAway(k); }
        else { k.x = k._px = k.x * W / old.W; k.y = k._py = k.y * H / old.H; if (k.x0 !== undefined) k.x0 = k.x0 * W / old.W; }
      }
    }
  };

  P._relayoutRound = function () {
    var L = this.layout, g = chooseGrid(L, this.cards.length, this.age, this.cfg), i;
    L.grid = g; L.board = g.board; L.baoRoom = baoRoom(L, g, this.cfg);
    for (i = 0; i < this.cards.length; i++) this._placeCard(this.cards[i], g);
    if (this.cur.topic === 'colors') this._yellowRule();
  };
  P._placeCard = function (c, g) {
    var s = g.slots[c.slot];
    c.hx = c.x = c._px = s.x; c.hy = c.y = c._py = s.y; c.w = g.cw; c.h = g.ch;
    c.px = s.px; c.py = s.py; c.stem = s.stem; c.row = s.row;
    c.hopMax = hopRoom(this.layout, g, s, this.cfg);   // a hop never passes the room above the clam
    // the pop-up grows in place: no offsets ever (dealX = dealY = 0); dealRot is the base sway (kept across a relayout)
    c.dealX = c._pdealX = c.dealY = c._pdealY = 0;
  };
  /** Toto's deck (DESIGN §1.2): her flipper tip = shoulder + dealHand·h (logical px, at rest on her marshmallow). */
  P._dealFrom = function () {
    var L = this.layout, H = L.bao.h, k = this.cfg.dealHand;
    return { x: L.baoShoulder.x + k[0] * H, y: L.baoShoulder.y + k[1] * H };
  };
  /** Seeded pop-up parameter of globe c (deterministic from c.seed): the sign of its first sway on the base. */
  P._dealParams = function (c) {
    var r = new FD.RNG(((c.seed || 0) * 2654435761 + 0x51A7) >>> 0);
    return { sg: r.chance(0.5) ? 1 : -1 };
  };
  /** Where globe c pop-ups: at rest (box centre), sway ±dealRot0. */
  P._dealStart = function (c) { return { x: c.x, y: c.y, rot: this._dealParams(c).sg * this.cfg.dealRot0 }; };

  /** Colour rounds: swap yellow stones away from Bao (≥ yellowBaoGap from her box). */
  P._yellowRule = function () {
    var L = this.layout, cfg = this.cfg, cards = this.cards, D = L.baoRect, self = this;
    function gap(c) { return rectGap(self.cardRect(c), D); }
    for (var guard = 0; guard < cards.length; guard++) {
      var bad = null, i;
      for (i = 0; i < cards.length; i++) if (cards[i].face.color === 'yellow' && gap(cards[i]) < cfg.yellowBaoGap - 1e-6) { bad = cards[i]; break; }
      if (!bad) return;
      var best = null, bd = -1;
      for (i = 0; i < cards.length; i++) {
        var o = cards[i]; if (o.face.color === 'yellow' || o.state === 'matched') continue;
        var dd = gap(o);
        if (dd >= cfg.yellowBaoGap && dd > bd) { bd = dd; best = o; }
      }
      if (!best) return;
      var s = bad.slot; bad.slot = best.slot; best.slot = s;
      this._placeCard(bad, L.grid); this._placeCard(best, L.grid);
    }
  };

  // ---------------------------------------------------------------- session flow
  P.newSession = function (opts) {
    this._sessionT0 = this.time;   // the session soft limit restarts on Play again
    this.age = this._pendingAge; this.lang = this._pendingLang;
    this.sessions++;
    var last = (opts && opts.lastTopics) || this.lastTopics || null, last2 = (opts && opts.lastTopics2) || this.lastTopics2 || null;
    this.levels = FD.Content.topicsFor(this.age, this.rng, last, last2);
    this.lastTopics2 = last ? last.slice() : null; this.lastTopics = this.levels.slice();   // "Play again" in the same world rotates too
    this._surpriseOff = this.rng.int(0, this.cfg.surpriseTypes.length - 1);
    this.stars = 0; this.collected = [];
    this._emit({ type: 'session', levels: this.levels.slice() });
    this.startLevel(0);
  };

  P.startLevel = function (i) {
    if (!this.levels.length) this.levels = FD.Content.topicsFor(this.age);
    this.level = clamp(i | 0, 0, this.levels.length - 1);
    this.topic = this.levels[this.level];
    this.weather = this.level;
    this.round = 0; this.levelStars = 0; this.levelStartTime = this.time; this._hist = []; this._hard = false; this._lastPairs = 0;
    this.roundsPerLevel = this.cfg.roundsPerLevel;
    this.cards = []; this.open = []; this.cur = null; this.talk = null; this.talkAnswered = null;
    this.interactive = false; this.solved = false; this._mis = null; this._anims = []; this.layout.grid = null; this._gridVer++;
    this.surprise = null; this.critter = null; this.cheer = 0;
    if (this.bao.hang) this._endSwing(false);
    this._setState('intro'); this.phase = null;
    this._emit({ type: 'level', level: this.level, topic: this.topic });
  };

  /** A new dig site, never the previous site's rock or flag colour. */
  P._newBuilding = function () {
    var r = this.arng, prev = this.building, rk, lg, fl;
    do { rk = r.pick(ROCKS); } while (prev && rk[0] === prev.rock);
    lg = r.pick(LEDGES);
    do { fl = r.pick(FLAGS); } while (prev && fl === prev.flag);
    var fern = r.pick(FERNS);
    return { rock: rk[0], rockDark: rk[1], sand: SAND, ledge: lg[0], ledgeDark: lg[1], flag: fl, fern: fern, rope: ROPE, ropeDark: ROPE_DARK,
      kind: r.pick(KINDS), seed: (r.next() * 4294967296) >>> 0,
      // old names (Lolo's tree) so shared code keeps drawing something sensible
      bark: rk[0], barkDark: rk[1], moss: fern, leaf: lg[0], leafDark: lg[1], vine: ROPE, vineDark: ROPE_DARK, flower: fl };
  };
  function freezeCards(cards) {
    return cards.map(function (c) {
      return { id: c.id, face: c.face, state: c.state, slot: c.slot, x: c.x, y: c.y, w: c.w, h: c.h, px: c.px, py: c.py, stem: c.stem, row: c.row,
        open: Math.min(1, Math.max(0, c.open)), flip: c.flip, light: c.light, bloom: Math.min(1, c.bloom), bounce: 0, wiggle: 0, glow: 0,
        swing: c.swing, _pswing: c.swing, vswing: c.vswing, hop: 0, _phop: 0, squash: 0, _psquash: 0, bob: 0, _pbob: 0, seed: c.seed,
        axis: 'y', fdir: -1, deal: 1, _pdeal: 1, dealX: 0, dealY: 0, dealRot: 0, _pdealX: 0, _pdealY: 0, _pdealRot: 0,
        grow: 1, _pgrow: 1, droop: 0, _pdroop: 0 };
    });
  }
  P._snapshotBuilding = function () {
    if (!this.building || !this.layout.grid) return null;
    return { building: this.building, rect: this.layout.grid.building, grid: this.layout.grid, cards: freezeCards(this.cards) };
  };

  P._beginRound = function () {
    var cfg = this.cfg, L = this.layout;
    var rr = new FD.RNG((this.rng.next() * 4294967296) >>> 0);
    var want = FD.Content.pairsFor(this.topic, this.age, this.lang, this.round, cfg.pairsByAge), held = false;
    // skill rule: the first chapter at the youngest ages is trivially easy — 2 pairs every round
    if (this.level === 0 && this.age <= cfg.easyFirstMaxAge) want = Math.min(want, 2);
    if (cfg.adaptHold && this._hard && this._lastPairs && want > this._lastPairs) { want = this._lastPairs; held = true; }
    var cur = FD.Content.makeRound(this.topic, { age: this.age, lang: this.lang, rng: rr, roundIndex: this.round, history: this._hist,
      pairs: want, peekByAge: cfg.peekByAge });
    this.pairsHeld = held;
    if (cfg.peekPerCard) cur.peek = cur.peek * (0.6 + 0.1 * cur.cards.length);
    var ST = cfg.surpriseTypes, sp = ST && ST.length && this.round === cfg.surpriseRound ? ST[(this.level + this._surpriseOff) % ST.length] : null;
    this.surprise = sp; cur.surprise = sp; this._critterAt = -1;
    this._sameN = 0;
    // the valley: the old dig site (or the last one of the previous chapter) leaves, a new one slides in
    this.prevBuilding = (this.cards.length ? this._snapshotBuilding() : null) || this.lastBuilding || null;
    this.lastBuilding = null;
    var first = !this.prevBuilding;
    this.building = this._newBuilding();
    this.cur = cur; this._hist.push(cur.sum);
    this.mismatches = 0; this.streak = 0; this.found = 0; this.pairs = cur.pairs; this.open = []; this._mis = null; this._anims = [];
    this._idleN = 0; this._idleT = 0; this._idleGap = cfg.idleTime; this._doneT = -1; this._holdT = -1;
    this.interactive = false; this.solved = false; this.cheer = 0;
    var g = chooseGrid(L, cur.cards.length, this.age, cfg);
    L.grid = g; L.board = g.board; L.baoRoom = baoRoom(L, g, cfg); this._gridVer++;
    var ar = this.arng, self = this;
    this.cards = cur.cards.map(function (s, k) {
      var c = { id: s.id, key: s.key, face: s.face, nameKind: s.nameKind, nameValue: s.nameValue, size: s.size || null, word: s.word || null,
        obj: s.obj || null, slot: k, state: 'down', rot: 0, _prot: 0, sx: 1, sy: 1, alpha: 1, lift: 0,
        open: 0, _popen: 0, _ov: 0, openT: 0, flip: 0, _pflip: 0, flipT: 0,
        swing: 0, _pswing: 0, vswing: 0, hop: 0, _phop: 0, squash: 0, _psquash: 0, _vsq: 0, _air: null, hopMax: 200, bob: 0, _pbob: 0,
        axis: 'y', fdir: -1, _lid: 'spring', _bub: false, _dip: 0, _dealK: k, deal: 0, _pdeal: 0, dealX: 0, dealY: 0, dealRot: 0, _pdealX: 0, _pdealY: 0, _pdealRot: 0, _dl: null,
        grow: 0, _pgrow: 0, _vgrow: 0, _grown: false, _vdr: 0, dealRot0: 0, droop: 0, _pdroop: 0, _vdroop: 0, _droopT: 0, _sw: -1, _hopAt: -1, _openAt: -1, _fold: false,
        light: 0, bloom: 0, _pbloom: 0, _blv: 0, bounce: 0, _pbounce: 0, _bvy: 0, _bt: 0, _bq: 0, _bT: -1, _bPx: 0, wiggle: 0,
        glow: 0, glowT: 0, peekT: -1, waveT: -1, shakeT: -1, _shk: -1, _shkAmp: 0, _cheerT: -1, _clapT: -1, _clapN: 0, _mt: -1, _popA: 0, _popped: false, _ph: ar.float(0, TAU), seed: (ar.next() * 65536) | 0 };
      self._placeCard(c, g);
      return c;
    });
    if (cur.topic === 'colors') this._yellowRule();
    this._setState('round'); this._setPhase('scroll');
    this._scroll0 = this.scroll; this.scrollT = this._pscrollT = 0;
    this.buildingDx = L.W; this.prevDx = 0;
    this._startSwing();
    this._emit({ type: 'scroll', first: first, building: this.building, time: this.scrollTime });
    this._emit({ type: 'round', round: this.round, topic: this.topic, promptKey: cur.promptKey, params: cur.params, pairs: cur.pairs, held: held,
      surprise: sp, building: this.building });
  };

  // ---------------------------------------------------------------- Bao's rope swing under the pterosaur (phase 'scroll')
  P._startSwing = function () {
    var L = this.layout, cfg = this.cfg, crest = this._towCrest();
    var key = L.W + 'x' + L.H + '|' + JSON.stringify(L.ins) + '|' + cfg.scrollTime + '|' + crest;
    if (key !== this._planKey) { this._plan = planSwing(L, cfg, cfg.scrollTime, crest); this._planKey = key; }
    var P0 = this._plan;
    this.scrollTime = P0.T;
    var d = this.bao;
    d._hopT = -1; d.hop = d._phop = 0; d._flipT = -1; d._flipDelay = -1; d.flipRot = d._pflipRot = 0;
    d._landed = false;
    if (P0.none) { d.vine = null; d.hang = false; this._landNow(); return; }
    // the manta waits (screen-fixed) with the rope end where Toto grabs it; (px, py) = its feet = the rope's top
    var mx = P0.S.mx[P0.nGrab - 1], my = P0.S.my[P0.nGrab - 1], gx = P0.S.x[P0.nGrab - 1], gy = P0.S.y[P0.nGrab - 1];
    d.vine = { px: mx, _ppx: mx, py: my, _ppy: my, len: P0.Lv, held: false, ang: 0, _pang: 0, hx: P0.ax, hy: P0.ay, _phx: P0.ax, _phy: P0.ay,
      ex: gx, ey: gy, _pex: gx, _pey: gy, vth: 0, _vth: 0, _vom: 0, alpha: 0, _palpha: 0, phase: 'wait', n: -1,
      fly: 0, _pfly: 0, flyX: 0, flyY: 0, _pflyX: 0, _pflyY: 0, low: !!P0.low };
  };
  /** The lowest reef crest the tow must clear (building.y of the old and the new reef), or null. */
  P._towCrest = function () {
    var g = this.layout.grid, ys = [];
    if (g && g.building) ys.push(g.building.y);
    if (this.prevBuilding && this.prevBuilding.rect) ys.push(this.prevBuilding.rect.y);
    return ys.length ? Math.round(Math.min.apply(null, ys)) : null;
  };
  /** Ends the swing (landed, or a resize / chapter change): Bao sits on her log. */
  P._endSwing = function (landed) {
    var d = this.bao;
    d.hang = false; d.vine = null;
    if (landed) { d.squash = this.cfg.squashLand; d._vsquash = 0; } else { d.dx = d._pdx = 0; }
  };
  /** Skips the rest of the swing (resize / rotation, or no plan): she is on the new log now — exactly one 'land' per scroll. */
  P._landNow = function () {
    var d = this.bao, L = this.layout;
    if (d._landed) { if (d.hang) { d.hang = false; d.vine = null; } return; }
    d._landed = true;
    this._endSwing(true);
    d.dx = d._pdx = (1 - this.scrollT) * L.W;
    this._emit({ type: 'swing', phase: 'land', x: L.bao.x + d.dx, y: L.bao.y, skipped: true });
  };
  P._stepSwing = function (h) {
    var d = this.bao, v = d.vine, P0 = this._plan, L = this.layout, cfg = this.cfg;
    if (!v || !P0 || P0.none) { if (d._landed) d.dx = (1 - this.scrollT) * L.W; return; }
    v._ppx = v.px; v._ppy = v.py; v._phx = v.hx; v._phy = v.hy; v._pang = v.ang; v._pex = v.ex; v._pey = v.ey; v._palpha = v.alpha;
    v._pfly = v.fly; v._pflyX = v.flyX; v._pflyY = v.flyY;
    var n = Math.round(this.phaseTime / h) - P0.n0, S = P0.S;
    // the manta (screen coords): waits over the grab point, tows (plan), and after the release flies off up-right (ease-in)
    var ax = 0, ay = 0, mi = clamp(n, P0.nGrab - 1, P0.nRel - 1);
    if (v.phase === 'fly' || v.phase === 'done') {
      v.fly += h;
      var q = v.fly / cfg.pteroFlyT;
      v.flyX = cfg.pteroFlyX * q * q; v.flyY = -cfg.pteroFlyY * q * q;
      ax = 2 * cfg.pteroFlyX / (cfg.pteroFlyT * cfg.pteroFlyT); ay = -2 * cfg.pteroFlyY / (cfg.pteroFlyT * cfg.pteroFlyT);
      mi = P0.nRel - 1;
    }
    v.px = S.mx[mi] + v.flyX; v.py = S.my[mi] + v.flyY;
    v.alpha = clamp(v.phase === 'done' ? v.alpha - h / 0.3 : this.phaseTime / Math.max(h, cfg.leapDelay), 0, 1);
    var ex, ey;
    if (n >= 0 && n < P0.nLand && v.phase !== 'done') {
      if (n === 0 || v.phase === 'wait') { v.phase = 'leap'; d.hang = true; this._emit({ type: 'swing', phase: 'leap', x: S.x[0], y: S.y[0] }); }
      var i = Math.min(n, S.x.length - 1);
      v.hx = S.x[i]; v.hy = S.y[i]; v.ang = S.a[i];
      if (n >= P0.nGrab && v.phase === 'leap') { v.phase = 'grab'; v.held = true; this._emit({ type: 'swing', phase: 'grab', x: v.hx, y: v.hy }); }
      if (n >= P0.nRel && v.phase === 'grab') {
        v.phase = 'fly'; v.held = false;
        v._vth = Math.atan2(S.x[P0.nRel - 1] - S.mx[P0.nRel - 1], S.y[P0.nRel - 1] - S.my[P0.nRel - 1]); v._vom = 0;
        this._emit({ type: 'swing', phase: 'release', x: v.hx, y: v.hy });
      }
    } else if (n >= P0.nLand && v.phase !== 'done') {
      v.phase = 'done'; v.held = false; d._landed = true;
      this._endSwing(true);
      d.vine = v;                    // the free rope stays (fading) until the scroll ends
      this._emit({ type: 'swing', phase: 'land', x: L.bao.x + (1 - this.scrollT) * L.W, y: L.bao.y });
    }
    // the rope: hanging (before the grab: its end where she will grab it) / held (to her paws) / swinging free from the departing
    // manta (a damped pendulum whose pivot accelerates: L·θ'' = −g·sinθ − a_x·cosθ + a_y·sinθ)
    if (v.held) { ex = v.hx; ey = v.hy; v.vth = Math.atan2(v.hx - v.px, v.hy - v.py); }
    else if (v.phase === 'fly' || v.phase === 'done') {
      v._vom += ((-cfg.swingG * Math.sin(v._vth) - ax * Math.cos(v._vth) + ay * Math.sin(v._vth)) / v.len - 1.2 * v._vom) * h;
      v._vth += v._vom * h; v.vth = v._vth;
      ex = v.px + v.len * Math.sin(v.vth); ey = v.py + v.len * Math.cos(v.vth);
    } else { ex = S.x[P0.nGrab - 1]; ey = S.y[P0.nGrab - 1]; v.vth = Math.atan2(ex - v.px, ey - v.py); }
    v.ex = ex; v.ey = ey;
    if (!d.hang) d.dx = v.phase === 'done' ? (1 - this.scrollT) * L.W : -this.scrollT * L.W;   // she rides on her rock
  };

  // ---------------------------------------------------------------- the pop-up (phase 'deal', DESIGN §1.2)
  /** The grow spring of one globe from grow 0 (rest, no speed) stepped at cfg.step: grow'' = ω²(1 − grow) − 2ζω·grow'.
   * Returns { t (s to first reach growLand), peak, settle (s after which |grow − 1| < 1 %), at(t) → grow }. Cached per cfg. */
  function growCurve(cfg) {
    var key = [cfg.growOmega, cfg.growZeta, cfg.growLand, cfg.step, cfg.growMax].join(',');
    if (growCurve._k === key) return growCurve._v;
    var o = { g: 0, v: 0 }, h = cfg.step, t = 0, tl = -1, peak = 0, settle = 0, tab = [0];
    for (var i = 0; i < Math.round(2 / h); i++) {
      stepGrow(o, cfg, h); t += h; tab.push(o.g);
      if (tl < 0 && o.g >= cfg.growLand) tl = t;
      if (o.g > peak) peak = o.g;
      if (Math.abs(o.g - 1) >= 0.01) settle = t;
    }
    var v = { t: tl, peak: peak, settle: settle, at: function (tt) { var k = Math.round(tt / h); return k <= 0 ? 0 : tab[Math.min(tab.length - 1, k)]; } };
    growCurve._k = key; growCurve._v = v;
    return v;
  }
  function stepGrow(o, cfg, h) {
    var w = cfg.growOmega, z = cfg.growZeta;
    o.v += (w * w * (1 - o.g) - 2 * z * w * o.v) * h; o.g += o.v * h;
    if (o.g > cfg.growMax) { o.g = cfg.growMax; if (o.v > 0) o.v = 0; }
    if (o.g < 0) { o.g = 0; if (o.v < 0) o.v = 0; }
  }
  World.growCurve = function (cfg) { return growCurve(merge(CONFIG, cfg)); };

  /** The globes pop-up: a seeded order (never plain slot order), one every dealStagger s. */
  P._startDeal = function () {
    this._setPhase('deal');
    this.dealFrom = this._dealFrom();
    var n = this.cards.length, r = new FD.RNG(((this.cur ? this.cur.seed : 1) ^ 0x5EEDC1A3) >>> 0), ord = [], i;
    for (i = 0; i < n; i++) ord.push(i);
    r.shuffle(ord);
    var plain = true; for (i = 1; i < n; i++) if (ord[i] < ord[i - 1]) { plain = false; break; }
    if (plain && n > 1) { var t0 = ord[0]; ord[0] = ord[1]; ord[1] = t0; }   // never plain left-to-right
    // ord[k] = the slot that pop-ups k-th
    var rank = {}; for (i = 0; i < n; i++) rank[ord[i]] = i;
    for (i = 0; i < n; i++) {
      var c = this.cards[i];
      c.deal = c._pdeal = 0; c.grow = c._pgrow = 0; c._vgrow = 0; c._grown = false; c._dl = null; c._dealK = rank[c.slot];
      c.dealRot = c._pdealRot = 0; c._vdr = 0;
      this._placeCard(c, this.layout.grid);
    }
    this.dealOrder = ord.slice();
    this._dealLeft = n; this._dealHold = -1;
    this._emit({ type: 'dealStart', n: n, x: this.dealFrom.x, y: this.dealFrom.y, level: this.level, round: this.round, order: ord.slice() });
  };
  /** Sprout globe c: its grow spring starts from 0, the base sway from ±dealRot0. Event deal {i, id, x0, y0, x1, y1, T, vt:0}
   * (x0 = x1, y0 = y1 = the box centre at rest; T = the time to grow ≥ growLand). */
  P._launchDeal = function (c) {
    var cfg = this.cfg, S0 = this._dealStart(c), T = growCurve(cfg).t;
    c._dl = { t: 0, T: T };
    c.grow = 0; c._vgrow = 0; c.deal = 0.001; c.dealRot = c.dealRot0 = S0.rot; c._vdr = 0;   // dealRot0: the start sway (for tests / QA)
    this._lookId = c.id; this._lookT = this.time;        // Toto looks at the globe that pops up
    this._emit({ type: 'deal', i: this.cards.indexOf(c), id: c.id, x0: c.x, y0: c.y, x1: c.x, y1: c.y, T: T, vt: 0 });
  };
  /** One globe's grow + base sway (any phase: the spring settles on into the peek). At grow ≥ growLand the first time:
   * land {kind:'deal', hard:false}, deal = 1. */
  P._stepGrow = function (c, h) {
    var cfg = this.cfg;
    if (!c._dl && c.deal <= 0) return;                // still waiting underground
    if (c._dl) c._dl.t += h;
    if (c.grow !== 1 || c._vgrow !== 0) {
      var o = { g: c.grow, v: c._vgrow };
      stepGrow(o, cfg, h); c.grow = o.g; c._vgrow = o.v;
      if (c._grown && Math.abs(c.grow - 1) < 2e-4 && Math.abs(c._vgrow) < 2e-3) { c.grow = 1; c._vgrow = 0; }
    }
    if (c.dealRot !== 0 || c._vdr !== 0) {
      var w = cfg.dealRotOmega, z = cfg.dealRotZeta;
      c._vdr += (-w * w * c.dealRot - 2 * z * w * c._vdr) * h; c.dealRot += c._vdr * h;
      if (Math.abs(c.dealRot) < 2e-4 && Math.abs(c._vdr) < 2e-3) { c.dealRot = 0; c._vdr = 0; }
    }
    if (!c._grown) {
      c.deal = Math.max(c.deal, Math.min(1, c.grow), 0.001);
      if (c.grow >= cfg.growLand - 1e-9) {
        c._grown = true; c.deal = 1; c._dl = null;
        this._squashKick(c, cfg.dealSquash);
        if (this.phase === 'deal') this._dealLeft--;
        this._emit({ type: 'land', i: this.cards.indexOf(c), id: c.id, x: c.px, y: c.py, hard: false, kind: 'deal', axis: c.axis, fdir: c.fdir });
      }
    }
  };
  /** Phase 'deal': pop-ups the globes in order; the peek follows dealPeekDelay s after the last globe has grown. */
  P._stepDeal = function (h) {
    var cfg = this.cfg, cards = this.cards;
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i];
      if (!c._dl && c.deal <= 0 && this.phaseTime >= c._dealK * cfg.dealStagger - 1e-9) this._launchDeal(c);
    }
    if (this._dealLeft <= 0) {
      if (this._dealHold < 0) this._dealHold = 0;
      this._dealHold += h;
      if (this._dealHold >= cfg.dealPeekDelay - 1e-9) { this._dealHold = -1; this._startPeek(); }
    }
  };
  /** A resize mid-deal: every globe is at rest at once (grow = deal = 1, no sway, no land events); the peek follows
   * dealPeekDelay s later. */
  P._dealSnap = function () {
    for (var i = 0; i < this.cards.length; i++) {
      var c = this.cards[i];
      c._dl = null; c.deal = c._pdeal = 1; c.grow = c._pgrow = 1; c._vgrow = 0; c._grown = true; c._vdr = 0;
      c.dealX = c.dealY = c.dealRot = c._pdealX = c._pdealY = c._pdealRot = 0;
    }
    this._dealLeft = 0; this._dealHold = 0;
  };

  P._startPeek = function () {
    this._setPhase('peek');
    for (var i = 0; i < this.cards.length; i++) this.cards[i].waveT = this.cards[i].slot * this.cfg.peekStagger;
    this._emit({ type: 'peek' });
  };

  P._startPlay = function () {
    this._setPhase('play'); this.interactive = true; this._idleT = 0; this._playStart = this.time;
    if (this.surprise && !this.critter && this._critterAt < 0) this._critterAt = this.time + this.arng.float(this.cfg.surpriseDelay[0], this.cfg.surpriseDelay[1]);
    this._emit({ type: 'play' });
  };

  P._startCheer = function () {
    var B = this.layout.grid.building, cfg = this.cfg, self = this;
    this._setPhase('cheer');
    this._mood('cheer', true);
    this.cards.forEach(function (c) { c._cheerT = c.slot * cfg.cheerWave; });   // the clams clap + hop in a wave (slot order)
    this.bao._flipDelay = cfg.flipDelay;
    var k = this.critter;
    if (k && k.type === 'ptero_baby' && k.state !== 'away' && k.state !== 'gone') { this._babyAway(k); this._emit({ type: 'critter', critter: 'ptero_baby', action: 'leave', x: k.x, y: k.y }); }
    this._emit({ type: 'cheer', x: B.x + B.w / 2, y: B.y - B.roofH / 2 });
  };

  P._endRound = function () {
    var m = this.mismatches, N = this.pairs, st = m <= Math.max(1, N - 1) ? 3 : m <= 2 * N ? 2 : 1;
    this.roundStars = st; this.stars += st; this.levelStars += st;
    this._hard = st === 1 || this.time - this._playStart > this.cfg.adaptSlowPlay; this._lastPairs = N;
    this.interactive = false;
    this._setState('roundDone'); this.phase = 'done';
    this._emit({ type: 'roundDone', round: this.round, stars: st, mismatches: m });
  };

  P._startTalk = function () {
    var rr = new FD.RNG((this.rng.next() * 4294967296) >>> 0);
    this.talk = FD.Content.makeTalk(this.topic, { age: this.age, lang: this.lang, rng: rr });
    this.talk.glowAnswer = false;
    this.talkAnswered = null; this._talkAskT = 0; this._talkAsks = 0;
    this.lastBuilding = this._snapshotBuilding();      // the lit tree stays behind the Talk panel
    this.cards = []; this.open = []; this.cur = null; this.layout.grid = null; this.layout.baoRoom = 200; this.phase = null; this._gridVer++;
    this.critter = null; this.cheer = 0;
    this._setState('talk');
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

  P._levelDone = function () {
    this._setState('levelDone');
    this._emit({ type: 'levelDone', level: this.level, stars: this.levelStars });
  };

  // ---------------------------------------------------------------- input
  /** The leaf under (x, y): unrotated rect grown by hitPad; inside several → nearest centre. */
  P._hit = function (x, y) {
    var best = null, bd = 1e9, pad = this.cfg.hitPad;
    for (var i = 0; i < this.cards.length; i++) {
      var c = this.cards[i];
      if (Math.abs(x - c.x) > c.w / 2 + pad || Math.abs(y - c.y) > c.h / 2 + pad) continue;
      var d = hyp(x - c.x, y - c.y);
      if (d < bd - 1e-9) { bd = d; best = c; }
    }
    return best;
  };
  P._hitBao = function (x, y) { return inRect(x, y, this.baoBox()) || (!this.bao.hang && inRect(x, y, World.baoHead(this))); };

  /** Touch-down. Returns a card id, 'critter', 'bao' or null. Order: the ptero_baby / dragonfly (drawn in front of the
   * cards, tight box) → cards → Toto → the trike. Cards answer only in play / resolve (never during scroll / deal / peek / hide);
   * a card that turns over takes its axis / fdir from (x, y) (DESIGN §1.1). */
  P.pointerDown = function (x, y) {
    this.finger.x = x; this.finger.y = y; this.finger.down = true;
    var inRound = this.state === 'round', cfg = this.cfg;
    var kr = this.critterRect(), k = this.critter;
    var scrolling = inRound && this.phase === 'scroll';
    var c = inRound && !scrolling ? this._hit(x, y) : null;
    if (kr && k.type !== 'trike' && k.state !== 'away' && k.state !== 'loop' && inRect(x, y, kr)) {
      // a stone that would turn wins, unless the finger is right on the critter (the middle critterCore of its box)
      var turnable = c && c.state === 'down' && !this.solved && (this.phase === 'play' || (this.phase === 'resolve' && this._mis));
      var m = (1 - cfg.critterCore) / 2, core = { x: kr.x + m * kr.w, y: kr.y + m * kr.h, w: kr.w * cfg.critterCore, h: kr.h * cfg.critterCore };
      if (!turnable || inRect(x, y, core)) { this._tapCritter(); return 'critter'; }
    }
    if (c) {
      if (this.solved) return null;
      var ph = this.phase;
      if (ph !== 'play' && ph !== 'resolve') return null;
      var same = c.state === 'up' && this.open.length === 1 && this.open[0] === c.id && !this._mis;
      if (!same) { this._idleT = 0; this._idleGap = cfg.idleTime; }
      this._lookId = c.id; this._lookT = this.time; this._lastTapId = c.id;
      if (same) { if (++this._sameN >= cfg.sameTapHint) { this._sameN = 0; this._autoHint(); } }
      else this._sameN = 0;
      if (c.state === 'matched' || c.state === 'up') { this._emitTap(c); return c.id; }
      if (ph === 'resolve' && !this._mis) return null;
      if (this.open.length < 2) { this._touchAxis(c, x, y); this._openUp(c); return c.id; }
      var a = this.cardById(this.open[0]), b = this.cardById(this.open[1]);
      if (a.key === b.key || !cfg.fastReset) return null;
      if (!this._mis || this._mis.t < cfg.thirdTapAfter) return null;
      this._close(a); this._close(b);
      this.open = []; this._mis = null; this._setPhase('play');
      this._touchAxis(c, x, y); this._openUp(c);
      return c.id;
    }
    if (this.state !== 'menu' && this._hitBao(x, y)) { this._idleT = 0; this._idleGap = cfg.idleTime; return 'bao'; }
    if (kr && k.type === 'trike' && inRect(x, y, kr)) { this._tapCritter(); return 'critter'; }
    if (inRound && (this.phase === 'play' || this.phase === 'resolve')) { this._idleT = 0; this._idleGap = cfg.idleTime; }
    return null;
  };
  P.pointerMove = function (x, y) { this.finger.x = x; this.finger.y = y; };
  P.pointerUp = function (x, y) { if (x !== undefined) { this.finger.x = x; this.finger.y = y; } this.finger.down = false; };

  P._emitTap = function (c) { this._emit({ type: 'tap', id: c.id, nameKind: c.nameKind, nameValue: c.nameValue, face: c.face, size: c.size, obj: c.obj }); };
  /** Kept for the API: the touch point no longer matters — every clam opens on its hinge (axis 'y', fdir −1). */
  P._touchAxis = function (c) { c.axis = 'y'; c.fdir = -1; };
  /** Rock-kick sign of clam c (heavy clams: tiny kicks; alternating by slot so a row does not rock in lock-step). */
  function rockDir(c) { return c.slot % 2 ? 1 : -1; }
  /** Sets a globe's snow target (DESIGN §1.1):
   *  → 1 "bloom": a closed globe first SWELLS (squash +swellAmp → stretch −swellAmp over swellTime), hops hopOver·h at the
   *        stretch (land {kind:'over', hard:false} at the touchdown) and openDelay s after the tap the settle spring
   *        (ω openOmega, ζ openZeta) drives open → 1; bubbles {id, x, y, kind:'glitter'} when open first passes bubblesAt.
   *        A globe that is still partly open (re-tapped while folding) springs open at once (keeping its speed) + the hop.
   *  → 0 "fold": a soft spring (ω foldOmega, ζ foldZeta) closes the snow; from an open globe, open < foldAt → clack {id, v}
   *        + a sway on the base (swingKickBack) + squash ≈ squashBack. Droop springs back to 0.
   *  partial (the hint peek 0 ↔ hintPeekOpen): a half swell + the settle spring; folds back silently.
   * `kick` (rad/s) overrides the sway kick of the settle touchdown / the fold. */
  P._target = function (c, v, kick) {
    if (v === c.openT) return;
    var cfg = this.cfg, from = c.openT;
    c.axis = 'y'; c.fdir = -1;
    if (v === 1) {
      c._lid = 'spring'; c._fold = false; c._droopT = 0; c._bub = c.open >= cfg.bubblesAt; c._omax = c.open; c._shkAmp = 0;   // past half-open: no new straw
      if (c._shk >= 0 && c._shk < cfg.shakeTime) c._shk = cfg.shakeTime;   // caught mid-shake: the drive stops, it rings down
      var k = kick !== undefined ? kick : cfg.swingKick;
      if (c.open < 0.05 && !c._air) {
        c._sw = 0; c._swAmp = cfg.swellAmp; c._hopAt = cfg.swellTime / 2; c._hopKick = k; c._openAt = cfg.openDelay;
      } else {
        c._sw = -1; c._hopAt = -1; c._openAt = -1;
        this._launch(c, cfg.hopOver, cfg.airOver, k, rockDir(c), 'over', cfg.squashOver, false);
      }
    } else if (v === 0) {
      c._lid = 'fold'; c._fold = from === 1; c._openAt = -1; c._hopAt = -1; c._droopT = 0;
      c._clackKick = kick !== undefined ? kick : cfg.swingKickBack;
      // the wobble: a hatch whose doors slam shut rocks on its sill (the hide wave passes a kick → the gentler wave wobble);
      // by default it starts at the clack (shakeAtClack), Yuki's globes shook at the start of the fold
      var amp = kick !== undefined ? cfg.shakeAmpWave : cfg.shakeAmp;
      c._shkAmp = c._fold && amp > 0 && Math.max(c.open, c._omax || 0) >= 0.1 ? amp : 0;
      if (c._shkAmp && !cfg.shakeAtClack) { this._shake(c, c._shkAmp); c._shkAmp = 0; }
    } else {
      c._lid = 'spring'; c._fold = false; c._hopAt = -1; c._openAt = -1;
      if (c.open < 0.05 && c._sw < 0) { c._sw = 0; c._swAmp = 0.5 * cfg.swellAmp; }   // the hinted globe swells a little
    }
    c.openT = c.flipT = v;
  };
  /** Real-gravity hop of the whole shell: g = 8·Af/T² with Af = min(apexK·h, c.hopMax) (a hop from the ledge peaks at Af after
   * T/2 and lands after exactly T: v0 = 4·Af/T). Re-launched mid-air from h0 > 0 it rises to max(h0, Af) with the same g and
   * lands later. No room (Af < 0.5 px): it just drops (g 2000) / stays. At the touchdown: squash kick (peak ≈ sq), rock kick
   * (kick·dir) and — unless silent — land {kind, hard:false}. */
  P._launch = function (c, apexK, T, kick, dir, kind, sq, silent) {
    var h0 = Math.max(0, c.hop || 0), Af = Math.max(0, Math.min(apexK * c.h, c.hopMax === undefined ? 1e9 : c.hopMax));
    var g = 8 * Af / (T * T), top = Math.max(h0, Af), A = top - h0, v0 = Math.sqrt(2 * g * A), Tl = T;
    if (Af < 0.5) { v0 = 0; g = 2000; A = 0; top = h0; Tl = Math.sqrt(2 * h0 / g); }        // no room: just drop / stay
    else if (h0 > 0) Tl = (v0 + Math.sqrt(v0 * v0 + 2 * g * h0)) / g;
    c._air = { t: 0, T: Math.max(Tl, this.cfg.step), Tn: T, v0: v0, g: g, h0: h0, A: A, top: top, kick: kick, dir: dir,
      kind: kind, sq: sq || 0, silent: !!silent, hard: false };
  };
  /** The hop height at time t of air a (an exact parabola, ≥ 0). */
  function hopH(a, t) { return Math.max(0, a.h0 + a.v0 * t - 0.5 * a.g * t * t); }
  World.hopH = hopH; World.floatH = hopH;   // old name
  /** Squash kick whose first peak is ≈ peak (≈ 0.58·v/ω for ζ 0.35 at the 1/120 s step). */
  P._squashKick = function (c, peak) { if (peak > 0) c._vsq += peak * this.cfg.stoneSquashOmega / 0.58; };
  /** Hop touchdown: squash, rock kick, event land {i, id, x, y, hard, kind, axis, fdir} (renderer: sand puff) unless silent. */
  P._land = function (c) {
    var a = c._air;
    c._air = null; c.hop = 0;
    this._squashKick(c, a.sq);
    if (a.kick) c.vswing += a.dir * a.kick;
    if (!a.silent) this._emit({ type: 'land', i: this.cards.indexOf(c), id: c.id, x: c.px, y: c.py, hard: a.hard, kind: a.kind, axis: c.axis, fdir: c.fdir });
  };
  /** The snow have folded shut (open < foldAt while folding from an open globe): clack {id, v} (v = closing speed in
   * open-units/s; the soft "shhk"), squash ≈ squashBack and a sway on the base (the other way than the settle). No land. */
  P._clack = function (c, v) {
    var cfg = this.cfg;
    c._fold = false; c._omax = 0;
    this._emit({ type: 'clack', id: c.id, v: v });
    this._squashKick(c, cfg.squashBack);
    if (c._shkAmp > 0) { var a = c._shkAmp; c._shkAmp = 0; this._shake(c, a); return; }   // the doors slam: the hatch wobbles
    c.vswing += -rockDir(c) * (c._clackKick !== undefined ? c._clackKick : cfg.swingKickBack);
  };
  /** Starts the shake of globe c (DESIGN §1.1): rock velocity dir·amp·ω (dir = −rockDir: the other way than the settle), the
   * driven stiff rock spring for shakeTime s, then a free ring-down until shakeTail; event shake {id, x, y, amp, dir}. The
   * clack at the end of the fold then gives no extra rock kick. */
  P._shake = function (c, amp) {
    var cfg = this.cfg, dir = -rockDir(c);
    c._shk = 0; c._shkA = amp; c._shkDir = dir; c._clackKick = 0;
    c.vswing = dir * amp * cfg.shakeOmega;
    this._emit({ type: 'shake', id: c.id, x: c.px, y: c.py, amp: amp, dir: dir });
  };
  P._openUp = function (c) {
    c.state = 'up'; this._target(c, 1); c.peekT = -1;
    this.open.push(c.id);
    this._emit({ type: 'flip', id: c.id, nameKind: c.nameKind, nameValue: c.nameValue, face: c.face, size: c.size, obj: c.obj, open: this.open.length });
  };
  P._close = function (c) { c.state = 'down'; this._target(c, 0); c.shakeT = -1; c._droopT = 0; };

  P._names = function (ev, a, b) {
    ev.nameKindA = a.nameKind; ev.nameValueA = a.nameValue; ev.faceA = a.face; ev.sizeA = a.size; ev.objA = a.obj;
    ev.nameKindB = b.nameKind; ev.nameValueB = b.nameValue; ev.faceB = b.face; ev.sizeB = b.size; ev.objB = b.obj;
    return ev;
  };
  P._check = function () {
    var a = this.cardById(this.open[0]), b = this.cardById(this.open[1]);
    if (a.key === b.key) this._match(a, b); else this._mismatch(a, b);
  };
  P._kickBounce = function (c, delay, hops, px) { c._bT = delay; c._bq = hops; c._bPx = px; };

  P._match = function (a, b) {
    var cfg = this.cfg, info = this.cur.pairInfo[a.key];
    a.state = b.state = 'matched'; this._target(a, 1); this._target(b, 1);
    this.open = []; this.found++; this.streak = 0;
    var last = this.found >= this.pairs;
    this._anims.push({ a: a.id, b: b.id, t: 0, last: last });
    a._mt = b._mt = 0; a.glowT = b.glowT = 0; a.peekT = b.peekT = -1;
    a._popA = cfg.matchHold + cfg.bloomDelay[0]; b._popA = cfg.matchHold + cfg.bloomDelay[1]; a._popped = b._popped = false;
    this._kickBounce(a, cfg.matchHold, cfg.matchHops, cfg.bouncePx); this._kickBounce(b, cfg.matchHold, cfg.matchHops, cfg.bouncePx);
    this._setPhase('resolve');
    this._mood(last ? 'cheer' : 'happy');
    var ev = { type: 'match', a: a.id, b: b.id, key: a.key, nameKind: info.nameKind, nameValue: info.nameValue, found: this.found, pairs: this.pairs };
    ['parity', 'animal', 'home', 'word', 'text', 'lower', 'obj'].forEach(function (k) { if (info[k] !== undefined) ev[k] = info[k]; });
    this._emit(this._names(ev, a, b));
    this.collected.push({ topic: this.topic, key: a.key, faceA: a.face, faceB: b.face });
    if (last) { this.solved = true; this.interactive = false; this._doneT = 0; }
  };

  P._mismatch = function (a, b) {
    var cfg = this.cfg;
    this.mismatches++; this.streak++;
    this._mood('oops');
    this._mis = { a: a.id, b: b.id, t: 0 };
    this._setPhase('resolve');
    var ev = { type: 'mismatch', a: a.id, b: b.id, streak: this.streak, mismatches: this.mismatches };
    this._emit(this._names(ev, a, b));
    if (this.streak >= cfg.hintAfterStreak) { if (this._autoHint() !== null) this.streak = 0; }
  };

  P._hintPair = function () {
    var cards = this.cards, i, key = null;
    var free = function (c) { return c.state === 'down' || c.state === 'up'; };
    if (this.open.length === 1) key = this.cardById(this.open[0]).key;
    else if (this._lastTapId) { var lt = this.cardById(this._lastTapId); if (lt && free(lt)) key = lt.key; }
    if (!key) {
      var keys = [];
      for (i = 0; i < cards.length; i++) if (free(cards[i]) && keys.indexOf(cards[i].key) < 0) keys.push(cards[i].key);
      if (!keys.length) return null;
      key = keys[Math.floor(this.rng.next() * keys.length)];
    }
    var pr = cards.filter(function (c) { return c.key === key && free(c); });
    return pr.length === 2 ? pr : null;
  };
  P._autoHint = function () {
    if (this.time - this._lastHintT < this.cfg.hintCooldown) return null;
    return this._doHint(false);
  };
  P._doHint = function (fromIdle) {
    var pr = this._hintPair();
    if (!pr || pr[0].glowT > 0 || pr[1].glowT > 0) return null;
    var cfg = this.cfg;
    for (var i = 0; i < 2; i++) { pr[i].glowT = cfg.hintGlowTime; if (pr[i].state === 'down' && pr[i].open < 0.05) pr[i].peekT = 0; }   // never hitch a fold in progress (playtest P3-1)
    this._lastHintT = this.time;
    var lk = pr[0].state === 'down' ? pr[0] : pr[1];
    this._lookId = lk.id; this._lookT = this.time;
    this._mood('think');
    var ev = { type: 'hint', a: pr[0].id, b: pr[1].id, nameKind: pr[0].nameKind, nameValue: pr[0].nameValue };
    if (fromIdle) ev.idle = true;
    this._emit(ev);
    return pr[0].id;
  };
  P.hint = function () {
    if (this.state !== 'round' || this.solved || (this.phase !== 'play' && this.phase !== 'resolve')) return null;
    var pr = this._hintPair();
    if (!pr) return null;
    if (pr[0].glowT > 0) return pr[0].id;
    return this._doHint(false);
  };

  // ---------------------------------------------------------------- critters (surprise round)
  /** Puffer-fish perches (QA P2: never ambiguous with a clam): on the reef crest (y = building top) wherever its box (0.9 × 0.92
   * of babySize above the perch point) stays clear of the bubble, the HUD (and hudKeep), the screen top, Toto and every clam
   * (+ critterGap); with no room there, hover spots in open water (row −2) with the same clearances, nearest the crest first. */
  P._perches = function () {
    var g = this.layout.grid, L = this.layout, out = [], cfg = this.cfg, sz = cfg.babySize, self = this;
    if (!g) return out;
    var B = g.building, keep = [L.bubble, L.hud, L.hudKeep].filter(Boolean).map(function (K) { return inflate(K, 6); });
    keep.push(inflate(L.baoRect, 8));
    this.cards.forEach(function (c) { keep.push(inflate(self.cardRect(c), cfg.critterGap)); });
    function clear(x, y, ground) {
      var box = { x: x - 0.45 * sz, y: y - 0.92 * sz, w: 0.9 * sz, h: 0.92 * sz };
      if (box.y < L.ins.top + 4 || box.x < L.ins.left || box.x + box.w > L.W - L.ins.right || (!ground && y > L.groundY) || y > L.H - L.ins.bottom) return false;
      for (var q = 0; q < keep.length; q++) if (overlapArea(keep[q], box) > 0) return false;
      return true;
    }
    var n = Math.max(1, Math.floor((B.w - sz) / (0.75 * sz)));
    for (var i = 0; i <= n; i++) { var x = B.x + sz / 2 + (B.w - sz) * (n ? i / n : 0.5); if (clear(x, B.y)) out.push({ row: -1, x: x, y: B.y }); }
    if (out.length) return out;
    var step = 0.5 * sz;
    // (farm, visual QA P1: no hovering spots in the air any more — a piglet must stand on something) the grass line in front
    // of the barn at groundY (row −2), then just below it (row −3)
    var grass = [];
    for (var xx = L.ins.left + sz / 2; xx <= L.W - L.ins.right - sz / 2 + 1e-9; xx += step) if (clear(xx, L.groundY)) grass.push({ row: -2, x: xx, y: L.groundY });
    if (grass.length) return grass;
    // no room above / beside the globes (e.g. iPad portrait, 10 globes, a tall HUD + bubble keep-out): the little frog sits on
    // the mossy ground in front of the tree, below every globe (row −3)
    var gy = Math.min(L.H - L.ins.bottom - 2, L.groundY + 0.92 * sz), ground = [];
    for (var gx = L.ins.left + sz / 2; gx <= L.W - L.ins.right - sz / 2 + 1e-9; gx += step) if (clear(gx, gy, true)) ground.push({ row: -3, x: gx, y: gy });
    return ground;
  };
  /** The seahorse's free vertical lane: the widest x-interval (≥ dflySize + 2·critterGap) clear of every clam column and of Toto;
   * returns { x, sway } (sway ≤ dflySwayPx so the wavy path stays in the lane) or null. */
  P._dflyLane = function () {
    var L = this.layout, cfg = this.cfg, gap = cfg.critterGap, obs = [], self = this;
    this.cards.forEach(function (c) { var r = self.cardRect(c); obs.push([r.x - gap, r.x + r.w + gap]); });
    var R = L.baoRect; obs.push([R.x - gap, R.x + R.w + gap]);
    obs.sort(function (a, b) { return a[0] - b[0]; });
    var x = L.ins.left, best = null, need = cfg.dflySize;
    function cand(a, b) { if (b - a >= need && (!best || b - a > best[1] - best[0])) best = [a, b]; }
    for (var i = 0; i < obs.length; i++) { cand(x, obs[i][0]); x = Math.max(x, obs[i][1]); }
    cand(x, L.W - L.ins.right);
    if (!best) return null;
    return { x: (best[0] + best[1]) / 2, sway: Math.min(cfg.dflySwayPx, (best[1] - best[0] - need) / 2) };
  };
  /** Puts the frog's target perch i into k.sx0 / sy0; false (k unchanged) when there is no perch at all. */
  P._perch = function (k, i) {
    var ps = this._perches(); if (!ps.length) return false;
    k.perchI = clamp(i | 0, 0, ps.length - 1);
    var p = ps[k.perchI];
    k.sx0 = p.x; k.sy0 = p.y; k.perchRow = p.row;
    return true;
  };
  P._spawnCritter = function () {
    var cfg = this.cfg, L = this.layout, r = this.arng, g = L.grid, type = this.surprise, k;
    k = { type: type, x: 0, y: 0, _px: 0, _py: 0, rot: 0, _prot: 0, state: 'in', t: 0, flap: 0, _pflap: 0, face: 1, color: null,
      sx: 1, sy: 1, _q: 0, _qv: 0, bob: 0, peck: 0, croak: 0, nod: 0, air: false, hy: 0, _phy: 0, size: 0, tapped: false, loop: 0 };
    if (type === 'ptero_baby') {
      k.size = cfg.babySize;
      var ps = this._perches();
      var okP = this._perch(k, r.int(0, Math.max(0, ps.length - 1)));
      var fromRight = r.chance(0.6);
      if (!okP) return;   // nowhere to sit clear of the globes / HUD: no frog this round (never a NaN critter)
      this._fly(k, fromRight ? L.W + 70 : -70, L.ins.top + r.float(30, 90), k.sx0, k.sy0, cfg.babyFly);
      k.state = 'fly';
    } else if (type === 'trike') {
      k.size = cfg.trikeW; k.x = -0.6 * cfg.trikeW; k.y = L.floor.trikeY; k.xStop = this._trikeStopX(); k.state = 'in';
      k._next = 0.2; k._hop = null; k.stopT = cfg.trikeStop; k._croakT = 0.3; k._step = 0;
    } else {
      k.size = cfg.dflySize;
      var cols = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
      var used = {}; this.cards.forEach(function (q) { if (q.face.color) used[q.face.color] = 1; });
      var free = cols.filter(function (q) { return !used[q]; });
      k.color = r.pick(free.length ? free : cols);
      var lane = this._dflyLane(); k._ph = r.float(0, TAU);
      if (lane) { k.x0 = k.x = lane.x; k.sway = lane.sway; k.y = L.groundY + 6; k.vx = 0; k.vy = -cfg.dflyRise; k.state = 'rise'; }
      else { k.x0 = k.x = L.baoRect.x + L.baoRect.w + cfg.dflySize; k.y0 = k.y = L.groundY + cfg.dflySwimDy; k.sway = 0; k.state = 'swim'; }
    }
    k._px = k.x; k._py = k.y;
    this.critter = k;
    this._emit({ type: 'critter', critter: type, action: 'enter', x: k.x, y: k.y });
  };
  /** Where the trike stops: the first landing at x ≥ max(W/2 − 40, baoRect right + trikeStopGap + its half width). */
  P._trikeStopX = function () {
    var L = this.layout, R = L.baoRect;
    return Math.max(L.W / 2 - 40, R.x + R.w + this.cfg.trikeStopGap + 0.45 * this.cfg.trikeW);
  };
  P._frogStopX = P._trikeStopX;   // old name
  P._fly = function (k, x0, y0, x1, y1, T) {
    var d = hyp(x1 - x0, y1 - y0);
    k._bz = { x0: x0, y0: y0, cx: (x0 + x1) / 2, cy: Math.min(y0, y1) - 0.25 * d - 30, x1: x1, y1: y1, T: T };
    k.x = x0; k.y = y0; k.t = 0; k.face = x1 >= x0 ? 1 : -1;
  };
  P._babyAway = function (k) {
    var L = this.layout, right = k.x > L.W / 2 ? 1 : -1;
    if (k.state === 'fly' && k._bz) right = k.face;
    this._fly(k, k.x, k.y, right > 0 ? L.W + 100 : -100, L.ins.top - 90, this.cfg.babyAway);
    k.state = 'away';
  };
  /** Trike: one ballistic hop (len px forward, apex px) starting now: a trot step (small) or the big happy hop. */
  P._trikeHop = function (k, len, apex) {
    var g = this.cfg.trikeG, v0 = Math.sqrt(2 * g * apex), T = 2 * v0 / g;
    k._hop = { x0: k.x, len: len, v0: v0, T: T, t: 0, big: apex > this.cfg.trikeApex + 1 };
    k.air = true;
    if (k._hop.big) this._emit({ type: 'critter', critter: 'trike', action: 'hop', x: k.x, y: k.y, big: true });
  };
  P._tapCritter = function () {
    var k = this.critter;
    k.tapped = true;
    if (k.type === 'ptero_baby') this._babyAway(k);
    else if (k.type === 'trike') k._big = true;          // the big hop starts at once from the floor (or on the next landing)
    else if (k.state === 'rise' || k.state === 'swim') { k.state = 'loop'; k.t = 0; k._ax = k.x; k._ay = k.y; }
    var R = this.critterRect();
    this._emit({ type: 'critter', critter: k.type, action: 'tap', x: k.x, y: R ? R.y + R.h / 2 : k.y });
  };
  P._stepCritter = function (h) {
    var k = this.critter, cfg = this.cfg, L = this.layout, u, B;
    k._px = k.x; k._py = k.y; k._prot = k.rot; k._phy = k.hy; k._pflap = k.flap;
    k.t += h;
    if (k.type === 'ptero_baby') {
      if (k.state === 'fly' || k.state === 'away' || k.state === 'hop') {
        B = k._bz; u = clamp(k.t / B.T, 0, 1);
        var s = k.state === 'away' ? u * u : smooth(u), q = 1 - s;
        k.x = q * q * B.x0 + 2 * q * s * B.cx + s * s * B.x1; k.y = q * q * B.y0 + 2 * q * s * B.cy + s * s * B.y1;
        k.flap = 0.5 + 0.5 * Math.sin(TAU * cfg.babyFlapHz * k.t * (k.state === 'away' ? 1.4 : 1));
        k.rot = 0.18 * k.face * Math.sin(Math.PI * u);
        if (u >= 1) {
          if (k.state === 'away') { k.state = 'gone'; return; }
          if (k.state === 'fly') this._emit({ type: 'critter', critter: 'ptero_baby', action: 'land', x: k.x, y: k.y });
          k.state = 'sit'; k.t = 0; k.rot = 0; k.flap = 0; k._q = 0.15; k._qv = 0;
          k._bobT = this.arng.float(cfg.babyBob[0], cfg.babyBob[1]); k._moveT = this.arng.float(cfg.babyMove[0], cfg.babyMove[1]);
        }
      } else if (k.state === 'sit') {
        k.x = k.sx0; k.y = k.sy0;
        k._bobT -= h;
        if (k._bobT <= 0) { k._bobT = this.arng.float(cfg.babyBob[0], cfg.babyBob[1]); k._bob0 = k.t; }
        k.bob = k.peck = k._bob0 !== undefined && k.t - k._bob0 < 0.35 ? Math.sin(Math.PI * (k.t - k._bob0) / 0.35) : 0;
        k._moveT -= h;
        var ps = k._moveT <= 0 ? this._perches() : null;   // (only when it may move: the perch search is costly)
        if (ps && ps.length > 1) {   // flutters along the rim to another perch now and then
          var x0 = k.x, y0 = k.y, ni = this.arng.int(0, ps.length - 2); if (ni >= k.perchI) ni++;
          this._perch(k, ni);
          this._fly(k, x0, y0, k.sx0, k.sy0, 0.8); k.state = 'hop';
        }
      }
      spring(k, '_q', '_qv', 0, 18, 0.3, h); k.sx = 1 + k._q; k.sy = 1 - k._q;
    } else if (k.type === 'trike') {
      var hp = k._hop;
      if (hp) {
        hp.t += h;
        var tt = Math.min(hp.t, hp.T);
        k.x = hp.x0 + hp.len * tt / hp.T;
        k.hy = Math.max(0, hp.v0 * tt - 0.5 * cfg.trikeG * tt * tt);
        // trot: a little rock per step (alternating); the big hop leans back then forward
        k.rot = hp.big ? -0.12 * k.face * (1 - 2 * tt / hp.T) : 0.06 * (k._step % 2 ? 1 : -1) * Math.sin(Math.PI * tt / hp.T);
        if (hp.t >= hp.T) {
          k._hop = null; k.air = false; k.hy = 0; k.rot = 0; k._q = hp.big ? 0.2 : 0.05; k._qv = 0; k._step++;
          k._next = hp.big ? 0.25 : 0;
          if (k.state === 'in' && k.x >= k.xStop) { k.state = 'stop'; k.stopT = cfg.trikeStop; k._croakT = 0.3; this._emit({ type: 'critter', critter: 'trike', action: 'stop', x: k.x, y: k.y }); }
        }
      } else {
        k._next -= h;
        if (k._big) { k._big = false; this._trikeHop(k, 0, cfg.trikeBigApex); }
        else if (k.state === 'stop') {
          k.stopT -= h; k._croakT -= h;
          if (k._croakT <= 0) { k._croakT = cfg.trikeNodEvery; k._croak0 = k.t; }
          if (k.stopT <= 0) { k.state = 'out'; k._next = 0; }
        } else if (k._next <= 0) this._trikeHop(k, this.arng.float(cfg.trikeStep[0], cfg.trikeStep[1]), cfg.trikeApex);
      }
      k.croak = k.nod = k._croak0 !== undefined && k.t - k._croak0 < 0.4 ? Math.sin(Math.PI * (k.t - k._croak0) / 0.4) : 0;
      spring(k, '_q', '_qv', 0, 16, 0.3, h); k.sx = 1 + k._q; k.sy = 1 - k._q;
      if (k.state === 'out' && k.x > L.W + 0.6 * cfg.trikeW) { k.state = 'gone'; this._emit({ type: 'critter', critter: 'trike', action: 'leave', x: k.x, y: k.y }); }
    } else {   // dragonfly
      var ax = k.x, ay = k.y;
      if (k.state === 'rise') {
        // up its free lane beside the clams (sway shrunk to the lane)
        k.x = k.x0 + k.sway * Math.sin(TAU * cfg.dflySwayHz * k.t + k._ph);
        k.y += -cfg.dflyRise * h;
      } else if (k.state === 'swim') {
        // no lane: along the sand under the clams, bobbing, off to the right
        k.x += cfg.dflySwim * h; k.y = k.y0 + 6 * Math.sin(TAU * cfg.dflySwayHz * k.t + k._ph);
        if (k.x > L.W + cfg.dflySize) { k.state = 'gone'; if (!k.tapped) this._emit({ type: 'critter', critter: 'dragonfly', action: 'leave', x: k.x, y: k.y }); return; }
      } else if (k.state === 'loop') {
        // a loop-the-loop (circle of radius dflyLoopR above the tap point), then off and away
        u = clamp(k.t / cfg.dflyLoopT, 0, 1); var ph = TAU * smooth(u);
        k.loop = u;
        k.x = k._ax + cfg.dflyLoopR * Math.sin(ph); k.y = k._ay - cfg.dflyLoopR * (1 - Math.cos(ph));
        if (u >= 1) { k.state = 'away'; k.t = 0; k.vy = -60; k._spin = 0; }
      } else if (k.state === 'away') {
        k.vy = Math.max(-cfg.dflyAway, k.vy - 900 * h); k.y += k.vy * h;
        k._spin += 2 * TAU * h;
        k.x = k._ax + 20 * Math.sin(k._spin) * Math.min(1, k.t / 0.3);
        k._ax += 0.3 * this.wind * h;
      }
      k.vx = (k.x - ax) / h; k.vy2 = (k.y - ay) / h;
      k.flap = (k.flap + TAU * cfg.dflyFlapHz * h) % TAU;
      k.rot = k.state === 'loop' ? Math.atan2(k.vy2, k.vx) : clamp(k.vx / 200, -0.3, 0.3);
      if (k.y < -cfg.dflySize - 60) { k.state = 'gone'; if (!k.tapped) this._emit({ type: 'critter', critter: 'dragonfly', action: 'leave', x: k.x, y: 0 }); }
    }
  };

  // ---------------------------------------------------------------- Bao
  /** The arm: angle from the shoulder (rotated by lean, lifted by hop) and the drawable length (never into a leaf). */
  P._stepArm = function (h) {
    var d = this.bao, cfg = this.cfg, L = this.layout, H = L.bao.h, lo = L.bao;
    var sx = L.baoShoulder.x - lo.x, sy = L.baoShoulder.y - lo.y, c = Math.cos(d.lean), s = Math.sin(d.lean);
    d.shX = lo.x + c * sx - s * sy + d.dx; d.shY = lo.y - d.hop + s * sx + c * sy;
    var look = this._lookId && this.time - this._lookT < cfg.lookHold && this.state === 'round' ? this.cardById(this._lookId) : null;
    var tA = cfg.armRest, tE = 0, tLean = 0;
    if (look && !d.hang) {
      tA = Math.atan2(look.y - d.shY, look.x - d.shX); tE = 1;
      tLean = cfg.leanMax * clamp((look.x - lo.x) / cfg.leanDx, -1, 1);
    }
    if (h > 0) {
      spring(d, 'lean', '_vlean', tLean, cfg.leanOmega, cfg.leanZeta, h);
      spring(d, 'armA', '_varmA', tA, cfg.armOmega, cfg.armZeta, h);
      spring(d, 'armExt', '_varmExt', tE, cfg.armOmega, cfg.armZeta, h);
      d.armExt = clamp(d.armExt, 0, 1);
    }
    // length: rest 0.3·h → up to 0.55·h when pointing, cut where the ray enters a leaf rect (+4 px)
    var want = cfg.armRestK * H + (cfg.armMaxK - cfg.armRestK) * H * d.armExt, ux = Math.cos(d.armA), uy = Math.sin(d.armA), lim = want;
    for (var i = 0; i < this.cards.length && L.grid; i++) {
      var R = inflate(this.cardRect(this.cards[i]), cfg.armLeafKeep), t0 = 0, t1 = lim, ok = true;
      [[ux, d.shX, R.x, R.x + R.w], [uy, d.shY, R.y, R.y + R.h]].forEach(function (a) {
        if (!ok) return;
        if (Math.abs(a[0]) < 1e-9) { if (a[1] < a[2] || a[1] > a[3]) ok = false; return; }
        var ta = (a[2] - a[1]) / a[0], tb = (a[3] - a[1]) / a[0];
        if (ta > tb) { var tmp = ta; ta = tb; tb = tmp; }
        t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) ok = false;
      });
      if (ok) lim = Math.min(lim, Math.max(0, t0));
    }
    d.armLen = Math.max(0.12 * H, lim);
    if (lim < 0.12 * H) d.armLen = lim;          // a leaf right at the shoulder (never in a valid layout)
  };
  P._stepBao = function (h) {
    var d = this.bao, cfg = this.cfg, L = this.layout;
    d._phop = d.hop; d._plean = d.lean; d._parmA = d.armA; d._parmExt = d.armExt; d._parmLen = d.armLen; d._ptail = d.tail;
    d._psquash = d.squash; d._pflipRot = d.flipRot; d._pdx = d.dx;
    if (d.moodT > 0) { d.moodT -= h; if (d.moodT <= 0) { d.moodT = 0; d.mood = 'idle'; } }
    // eyes
    var B = L.grid ? L.grid.rect : L.board, lx = B.x + B.w / 2, ly = B.y + B.h / 2;
    if (this._lookId && this.time - this._lookT < cfg.lookHold) { var c = this.cardById(this._lookId); if (c) { lx = c.x; ly = c.y; } }
    if (this.phase === 'cheer' && L.grid) { lx = L.grid.building.x + L.grid.building.w / 2; ly = L.grid.building.y - L.grid.building.roofH / 2; }
    if (d.hang && d.vine) { lx = d.vine.hx + 300; ly = d.vine.hy + 40; }
    var k = Math.min(1, h * cfg.lookRate);
    d.lookX += (lx - d.lookX) * k; d.lookY += (ly - d.lookY) * k;
    // hops (mood)
    var hop = 0;
    if (d._hopT >= 0) {
      d._hopT += h;
      var n = d._hopT / cfg.hopTime;
      if (n >= d._hopN) d._hopT = -1;
      else { var ph = n - Math.floor(n); hop = d._hopPx * Math.pow(0.7, Math.floor(n)) * 4 * ph * (1 - ph); }
    }
    // backflip: a ballistic jump (apex ≤ 70 px, the room above her) with a constant spin of −2π over the airtime
    if (d._flipDelay >= 0) {
      d._flipDelay -= h;
      if (d._flipDelay < 0) {
        d._flipJ = Math.min(cfg.flipJump, L.baoRoom); d._flipV = Math.sqrt(2 * cfg.flipG * d._flipJ); d._flipT = 0;
        d._hopT = -1; hop = 0;
        this._emit({ type: 'backflip', jump: d._flipJ, time: 2 * d._flipV / cfg.flipG });
      }
    }
    if (d._flipT >= 0) {
      d._flipT += h;
      var T = 2 * d._flipV / cfg.flipG;
      if (d._flipT >= T || T <= 0) { d._flipT = -1; d.flipRot = 0; hop = 0; d.squash = cfg.squashLand; d._vsquash = 0; }
      else { hop = d._flipV * d._flipT - 0.5 * cfg.flipG * d._flipT * d._flipT; d.flipRot = -TAU * d._flipT / T; }
    }
    d.hop = d.hang ? 0 : hop;
    spring(d, 'squash', '_vsquash', 0, cfg.squashOmega, cfg.squashZeta, h);
    d.squash = clamp(d.squash, -0.15, 0.15);
    d.tail = (d.tail + (d.mood === 'happy' || d.mood === 'cheer' ? cfg.tailRateHappy : cfg.tailRate) * h) % TAU;
    // blink
    d._blinkT -= h;
    if (d._blinkT <= 0) { d._blinkOn = cfg.blinkTime; d._blinkT = this.arng.float(cfg.blinkEvery[0], cfg.blinkEvery[1]); }
    if (d._blinkOn > 0) d._blinkOn -= h;
    d.blink = d._blinkOn > 0 ? 1 : 0;
    if (this.state === 'round' && this.phase === 'scroll') this._stepSwing(h);
    else if (d.vine || d.hang) this._endSwing(false);
    if (this.state === 'round' && this.phase === 'scroll' && d._landed && !d.vine) d.dx = (1 - this.scrollT) * L.W;
    if (!(this.state === 'round' && this.phase === 'scroll')) d.dx = 0;
    this._stepArm(h);
    d.tx = d.lookX; d.ty = d.lookY;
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
    var cfg = this.cfg, i;
    for (i = 0; i < this.cards.length; i++) {
      var o = this.cards[i]; o._px = o.x; o._py = o.y; o._prot = o.rot; o._popen = o.open; o._pflip = o.flip; o._pbloom = o.bloom;
      o._pbounce = o.bounce; o._pswing = o.swing; o._phop = o.hop; o._psquash = o.squash; o._pbob = o.bob;
      o._pdeal = o.deal; o._pdealX = o.dealX; o._pdealY = o.dealY; o._pdealRot = o.dealRot; o._pgrow = o.grow; o._pdroop = o.droop;
    }
    this._pscroll = this.scroll; this._pscrollT = this.scrollT;
    this.time += h; this.stateTime += h; this.phaseTime += h;

    switch (this.state) {
      case 'intro': if (this.stateTime >= cfg.introTime) this._beginRound(); break;
      case 'round': this._stepRound(h); break;
      case 'roundDone':
        if (this.stateTime >= cfg.roundDoneTime) {
          this.round++;
          var soft = cfg.sessionSoftLimit > 0 && this.time - (this._sessionT0 || 0) > cfg.sessionSoftLimit && this.round >= cfg.sessionMinRounds;
          var long = soft || (this.round >= cfg.chapterMinRounds && this.time - this.levelStartTime > cfg.chapterTimeLimit);
          if (this.round < this.roundsPerLevel && !long) this._beginRound(); else this._startTalk();
        }
        break;
      case 'talk':
        if (this.talkAnswered) { if (this.stateTime >= cfg.talkAfterAnswer) this._levelDone(); break; }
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
          else { this._setState('sessionDone'); this.cards = []; this._emit({ type: 'sessionDone', stars: this.stars, rewards: this.collected.length, found: this.collected.length }); }
        }
        break;
    }
    for (i = 0; i < this.cards.length; i++) this._stepLeaf(this.cards[i], h);
    var frozen = (this.prevBuilding && this.prevBuilding.cards) || (this.lastBuilding && this.lastBuilding.cards) || null;
    if (frozen) for (i = 0; i < frozen.length; i++) { frozen[i]._pswing = frozen[i].swing; this._stepSwingOf(frozen[i], h); }
    if (this.critter) {
      this._stepCritter(h);
      var kc = this.critter;   // safety net: a critter whose position ever stops being a number is gone (never drawn / hit-tested)
      if (kc && (kc.state === 'gone' || !Number.isFinite(kc.x + kc.y + (kc.rot || 0) + (kc.hy || 0)))) this.critter = null;
    }
    this._stepBao(h);
  };

  P._stepRound = function (h) {
    var cfg = this.cfg, cards = this.cards, i, c, all;
    switch (this.phase) {
      case 'scroll': {
        var L = this.layout, u = this.phaseTime / this.scrollTime, s = smooth(u), dPx = (s - this.scrollT) * L.W;
        this.scrollT = s; this.scroll = this._scroll0 + s * L.W;
        this.buildingDx = (1 - s) * L.W; this.prevDx = -s * L.W;
        if (this.critter) { var k = this.critter; k.x -= dPx; if (k.x0 !== undefined) k.x0 -= dPx; if (k._ax !== undefined) k._ax -= dPx;
          if (k._hop) k._hop.x0 -= dPx; if (k._bz) { k._bz.x0 -= dPx; k._bz.cx -= dPx; k._bz.x1 -= dPx; }
          if (k.x < -400) this.critter = null; }
        if (u >= 1) {
          if (this._holdT < 0) {
            this.scrollT = 1; this.buildingDx = 0; this.prevDx = -L.W; this.prevBuilding = null;
            this._holdT = 0;
          }
          this._holdT += h;
          if (this._holdT >= cfg.scrollSettle) { this._holdT = -1; this._startDeal(); }
        }
        break;
      }
      case 'deal': this._stepDeal(h); break;
      case 'peek':
        // the peek wave: every globe settles in slot order
        for (i = 0; i < cards.length; i++) { c = cards[i]; if (c.waveT >= 0) { c.waveT -= h; if (c.waveT <= 0) { c.waveT = -1;
          this._target(c, 1, cfg.swingKickWave); } } }
        all = true;
        for (i = 0; i < cards.length; i++) if (cards[i].open < 0.95 || cards[i].openT < 1) { all = false; break; }
        if (all && this._holdT < 0) this._holdT = 0;
        if (this._holdT >= 0) {
          this._holdT += h;
          if (this._holdT >= this.cur.peek) {
            this._holdT = -1; this._setPhase('hide');
            var n = cards.length;
            for (i = 0; i < n; i++) cards[i].waveT = (n - 1 - cards[i].slot) * cfg.peekStagger;
            this._emit({ type: 'hide' });
          }
        }
        break;
      case 'hide':
        for (i = 0; i < cards.length; i++) { c = cards[i]; if (c.waveT >= 0) { c.waveT -= h; if (c.waveT <= 0) { c.waveT = -1; this._target(c, 0, cfg.swingKickWave); } } }
        all = true;
        for (i = 0; i < cards.length; i++) if (cards[i].open >= cfg.playAtHide || cards[i].openT > 0) { all = false; break; }
        if (all) this._startPlay();
        break;
      case 'play':
      case 'resolve': {
        if (!this._mis && this.open.length === 2) {
          var a = this.cardById(this.open[0]), b = this.cardById(this.open[1]);
          if (a.open >= cfg.matchAt && b.open >= cfg.matchAt) this._check();
        }
        var young = false;
        for (i = this._anims.length - 1; i >= 0; i--) {
          var M = this._anims[i]; M.t += h;
          if (M.t < cfg.matchResolveTime) young = true; else this._anims.splice(i, 1);
        }
        if (this._mis) {
          this._mis.t += h;
          // both globes droop and shiver "no-no" in the last shiverTime s, then fold
          if (!this._mis.shiver && this._mis.t >= this._mismatchShow() - cfg.shiverTime - 1e-9) {
            this._mis.shiver = true;
            var ma = this.cardById(this._mis.a), mb = this.cardById(this._mis.b);
            ma.shakeT = mb.shakeT = 0; ma._droopT = mb._droopT = 1;
          }
          if (this._mis.t >= this._mismatchShow()) {
            this._close(this.cardById(this._mis.a)); this._close(this.cardById(this._mis.b));
            this.open = []; this._mis = null;
          }
        }
        if (this.surprise && !this.critter && this._critterAt >= 0 && this.time >= this._critterAt && !this.solved) {
          this._critterAt = -2; this._spawnCritter();
        }
        if (this._doneT >= 0) {
          this._doneT += h;
          if (this._doneT >= cfg.matchCelebrate) { this._doneT = -1; this._startCheer(); }
          break;
        }
        if (this.solved) { if (this.phase !== 'resolve') this._setPhase('resolve'); break; }
        var want = this._mis || young ? 'resolve' : 'play';
        if (this.phase !== want) this._setPhase(want);
        this._idleT += h;
        if (this._idleT >= this._idleGap - 1e-9) {
          this._idleT = 0;
          this._idleGap = Math.min(cfg.idleMax, this._idleGap * cfg.idleBackoff);
          this._idleN++;
          this._mood('think');
          this._emit({ type: 'idle', n: this._idleN, promptKey: this.cur.promptKey, params: this.cur.params });
          if (this._idleN >= cfg.idleHintFrom) this._doHint(true);
        }
        break;
      }
      case 'cheer':
        this.cheer = Math.sin(Math.PI * clamp(this.phaseTime / cfg.cheerTime, 0, 1));
        if (this.phaseTime >= cfg.cheerTime) { this.cheer = 0; this._endRound(); }
        break;
    }
  };

  /** A globe's rock about its bottom point on the ledge: damped spring ω swingOmega, ζ swingZeta, clamp ±swingMax (no breeze).
   * During a shake (c._shk ≥ 0) the stiffer shake spring (ω shakeOmega, ζ shakeZeta) runs instead; for the first shakeTime s
   * its rest angle is driven as 2ζ·A·cos(ωt)·dir — exactly what keeps θ = A·sin(ωt)·dir going against the damping. */
  P._stepSwingOf = function (c, h) {
    var cfg = this.cfg, w = cfg.swingOmega, z = cfg.swingZeta, rest = 0;
    if (c._shk >= 0) {
      w = cfg.shakeOmega; z = cfg.shakeZeta;
      if (c._shk < cfg.shakeTime) rest = c._shkDir * 2 * z * c._shkA * Math.cos(w * c._shk);
      c._shk += h;
      if (c._shk >= cfg.shakeTime + cfg.shakeTail) c._shk = -1;
    }
    c.vswing += (w * w * (rest - c.swing) - 2 * z * w * c.vswing) * h;
    c.swing += c.vswing * h;
    if (c.swing > cfg.swingMax) { c.swing = cfg.swingMax; if (c.vswing > 0) c.vswing = 0; }
    else if (c.swing < -cfg.swingMax) { c.swing = -cfg.swingMax; if (c.vswing < 0) c.vswing = 0; }
  };

  /** One globe: the pop-up (grow + base sway), the swell, the snow (settle / fold / hint peek / cheer dip springs, glitter),
   * the hops (settle, cheer) with landing squash and sway, droop, warm gold light, ice crystal, face hops, mismatch shiver (no bob). */
  P._stepLeaf = function (c, h) {
    var cfg = this.cfg, w, z, u;
    this._stepGrow(c, h);
    if (c.glowT > 0) c.glowT = Math.max(0, c.glowT - h);
    c.glow = c.glowT > 0 ? clamp(Math.min(c.glowT / 0.4, (cfg.hintGlowTime - c.glowT) / 0.2), 0, 1) : 0;
    if (c.state === 'down') {
      if (c.peekT >= 0) {
        c.peekT += h;
        var pk = c.peekT >= cfg.hintPeekDelay && c.peekT < cfg.hintPeekDelay + cfg.hintPeekHold ? cfg.hintPeekOpen : 0;
        if (c.peekT >= cfg.hintPeekDelay + cfg.hintPeekHold) c.peekT = -1;
        this._target(c, pk);
      } else if (c.waveT < 0 && (this.phase === 'play' || this.phase === 'resolve' || this.phase === 'cheer')) this._target(c, 0);
    }
    // cheer wave: a quick half-fold (the snow dips to cheerDip and spring open again, more glitter) + a small hop, slot order
    if (c._cheerT >= 0) {
      c._cheerT -= h;
      if (c._cheerT < 0) {
        c._cheerT = -1; c._dip = cfg.cheerDipTime; c._bub = false; c._clapN = 1; c._clapT = cfg.cheerClapGap;
        this._launch(c, cfg.hopSmall, cfg.airSmall, cfg.swingCheer, 1, 'cheer', 0.5 * cfg.squashOver, false);
      }
    }
    // the next clap of the cheer wave
    if (c._clapT >= 0 && c._clapN > 0) {
      c._clapT -= h;
      if (c._clapT < 0) {
        if (c._clapN < cfg.cheerClaps) { c._clapN++; c._dip = cfg.cheerDipTime; c._clapT = cfg.cheerClapGap; }
        else { c._clapN = 0; c._clapT = -1; }
      }
    }
    // the bloom's hop starts at the stretch of the swell
    if (c._hopAt >= 0) {
      c._hopAt -= h;
      if (c._hopAt <= 1e-9) { c._hopAt = -1; this._launch(c, cfg.hopOver, cfg.airOver, c._hopKick, rockDir(c), 'over', cfg.squashOver, false); }
    }
    // the hop: exact parabola
    var a = c._air;
    if (a) {
      a.t += h;
      if (a.t >= a.T - 1e-9) this._land(c);
      else c.hop = hopH(a, a.t);
    }
    // squash: the swell drives it directly (one sine cycle: crouch +A, stretch −A); otherwise a spring to 0 (−0.12..1)
    if (c._sw >= 0) {
      c._sw += h; u = c._sw / cfg.swellTime;
      // driven up to the full stretch (u = 0.75, speed 0), then the squash spring lets it relax with a little wobble
      if (u >= 0.75) { c._sw = -1; c.squash = -c._swAmp; c._vsq = 0; }
      else { c.squash = c._swAmp * Math.sin(TAU * u); c._vsq = c._swAmp * TAU / cfg.swellTime * Math.cos(TAU * u); }
    } else {
      w = cfg.stoneSquashOmega; z = cfg.stoneSquashZeta;
      c._vsq += (-w * w * c.squash - 2 * z * w * c._vsq) * h; c.squash += c._vsq * h;
      if (c.squash < cfg.squashMin) { c.squash = cfg.squashMin; if (c._vsq < 0) c._vsq = 0; } else if (c.squash > 1) { c.squash = 1; c._vsq = 0; }
    }
    // the snow
    if (c._openAt >= 0) {                      // a globe waiting for its swell: closed, still
      c._openAt -= h;
      if (c._openAt <= 1e-9) c._openAt = -1;
    } else if (c._lid === 'fold') {
      w = cfg.foldOmega; z = cfg.foldZeta;
      c._ov += (w * w * (0 - c.open) - 2 * z * w * c._ov) * h;
      c.open += c._ov * h;
      if (c.open < 0) { c.open = 0; if (c._ov < 0) c._ov = 0; }
      if (c._fold && c.open < cfg.foldAt && (c._omax || 0) >= 0.1) this._clack(c, Math.max(0, -c._ov));
    } else {
      var dip = c._dip > 0, tgt = dip ? cfg.cheerDip : c.openT;
      w = dip ? cfg.cheerOmega : cfg.openOmega; z = cfg.openZeta;
      if (dip) {
        c._dip = Math.max(0, c._dip - h);
        // the first clap flies open again: a straw spray (the dip may stay above bubblesAt, so it is sent here)
        if (c._dip === 0 && !c._bub && c._clapN === 1 && c.openT === 1) {
          c._bub = true;
          this._emit({ type: 'bubbles', id: c.id, x: c.px, y: c.py - cfg.bubblesDy * c.h, kind: 'straw', pollen: true });
        }
      }
      c._ov += (w * w * (tgt - c.open) - 2 * z * w * c._ov) * h;
      c.open += c._ov * h;
      if (c.open > cfg.openMax) { c.open = cfg.openMax; if (c._ov > 0) c._ov = -c._ov * cfg.openStopBounce; }
      if (c.open < 0) { c.open = 0; if (c._ov < 0) c._ov = 0; }
      if (c.open > (c._omax || 0)) c._omax = c.open;
      // straw bits + sparkles spray out of the nook when the doors first pass half-open on the way up
      if (!c._bub && c.openT === 1 && c._popen < cfg.bubblesAt && c.open >= cfg.bubblesAt) {
        c._bub = true;
        this._emit({ type: 'bubbles', id: c.id, x: c.px, y: c.py - cfg.bubblesDy * c.h, kind: 'straw', pollen: true });
      }
    }
    // droop (mismatch): snow sag (spring to _droopT, 0..1)
    if (c.droop !== c._droopT || c._vdroop !== 0) {
      w = cfg.droopOmega; z = cfg.droopZeta;
      c._vdroop += (w * w * (c._droopT - c.droop) - 2 * z * w * c._vdroop) * h; c.droop += c._vdroop * h;
      if (c.droop > 1) { c.droop = 1; if (c._vdroop > 0) c._vdroop = 0; }
      if (c.droop < 0) { c.droop = 0; if (c._vdroop < 0) c._vdroop = 0; }
      if (Math.abs(c.droop - c._droopT) < 1e-4 && Math.abs(c._vdroop) < 1e-3) { c.droop = c._droopT; c._vdroop = 0; }
    }
    c.flip = clamp(c.open, 0, 1);
    this._stepSwingOf(c, h);
    c.bob = 0;                     // no idle bob (real gravity: the card stands on its shelf)
    // match: warm gold glow, ice crystal, face hops
    if (c.state === 'matched') {
      c._mt += h;
      c.light = smooth((c._mt - cfg.matchHold) / cfg.lightTime);
      if (c._mt >= c._popA) {
        if (!c._popped) {
          c._popped = true;
          // the ice crystal grows on the ledge at the globe's lower right (ledge-fixed: it does not sway)
          this._emit({ type: 'bloom', id: c.id, x: c.px + cfg.bloomDx * c.w, y: c.py });
        }
        w = cfg.bloomOmega; z = cfg.bloomZeta;
        c._blv += (w * w * (1 - c.bloom) - 2 * z * w * c._blv) * h; c.bloom += c._blv * h;
      }
    }
    if (c._bT >= 0) { c._bT -= h; if (c._bT < 0 && c._bq > 0) { c._bq--; c._bvy = Math.sqrt(2 * cfg.bounceG * c._bPx); c._bt = 0; } }
    if (c._bvy > 0) {
      c._bt += h;
      var tH = 2 * c._bvy / cfg.bounceG;
      if (c._bt >= tH) {
        if (c._bq > 0) { c._bq--; c._bt -= tH; } else { c._bvy = 0; c._bt = 0; }
      }
      c.bounce = c._bvy > 0 ? Math.max(0, c._bvy * c._bt - 0.5 * cfg.bounceG * c._bt * c._bt) : 0;
    }
    // mismatch shiver: ±shiverAmp at shiverHz for shiverTime (soft 0.06 s edges), together with the droop
    c.wiggle = 0;
    if (c.shakeT >= 0) {
      c.shakeT += h; u = c.shakeT / cfg.shiverTime;
      if (u >= 1) c.shakeT = -1;
      else c.wiggle = cfg.shiverAmp * Math.sin(TAU * cfg.shiverHz * c.shakeT) * Math.min(1, c.shakeT / 0.06, (cfg.shiverTime - c.shakeT) / 0.06);
    }
  };

  FD.World = World;
})(window.FD = window.FD || {});
