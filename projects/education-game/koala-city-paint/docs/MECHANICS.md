# Kiki Paints the City — Mechanics (`KC.CONFIG`, layout, motion, render contract, events, playtest tuning)

Owner: mechanics engineer. Code: `game/js/{rng,content,world,weather,bot}.js`. Contract: `docs/DESIGN.md` §2, §5.1–5.5.
Tests: `node tests/unit/run.js` (37 tests, ≈ 60 s, ≈ 7 000 generated rounds + 1 320 rounds played through the world API + full sessions; `node tests/unit/run.js <name part>`
runs a subset; uses the real `game/js/pictures.js`, or `tests/unit/stub_pictures.js` when it is missing / `SP_STUB_PICTURES=1`).
Sims (report-only, `tests/sim/`): `node tests/sim/hs_playtest.js [--n 100] [--ages 3,4] [--models typical,slow3,…] [--jobs 2]
[--config '{…}'] [--tag x]` (→ `tests/sim/out/hs_<tag>.md`), `node tests/sim/determinism.js`, `node tests/sim/content_stats.js
[chapters]`; `hs_browser*.js` / `hs_voice_browser.js` drive the real page in Playwright (`?bot=1`). JSON reports are git-ignored.

## 1. Conventions
- Logical px (short side 720), seconds, radians, y DOWN, rot > 0 clockwise. **Screen space = world space** (no camera).
- `update(dt)` runs fixed sub-steps of `CONFIG.step = 1/120 s` (dt capped at 1 s per call, so `?speed=N` works). At the start of
  every sub-step each moving value is copied into its `_p` twin; render `v = _v + (v − _v)·w.alpha`.
- Determinism: content, surprises and the surprise round use the world's seeded `KC.RNG`; cosmetic randomness (blinks, wobble
  sign, pigeon direction) a second seeded generator. Same seed + the same inputs on the same sub-steps → the same events whatever
  the frame size (`tests/sim/determinism.js`: 30 age × model sessions, replays at 1/30, 1/60, 1/120 s frames — all identical).
- Picture px (600 × 400 authoring box) → screen: `X = canvas.x + pic.x + px·s`, `Y = canvas.y + pic.y + py·s`.

## 2. Public API (`KC.World`)
`new KC.World({seed, age, lang, width, height, ins, config, hudKeep})`, `setViewport(W, H, ins)` (no-op when nothing changed; set
`world.hudKeep = [{x,y,w,h}…]` then call it again: the canvas top moves below top DOM boxes), `setAge(a)` / `setLang(l)` (apply at
the next `newSession`), `newSession({lastTopics})`, `levels`, `startLevel(i)`, `update(dt)`, `drainEvents()`, `skipTalk()`,
`resetNudges()` (after a pause), `talkAnswer(choiceId)` → bool, `hint()` → `{target:'shell'|'part', id}` | null (manual hint, e.g. a
bubble tap), `prompt()` → `{promptKey, params, mode, step, follow?}` in enter / paint (after the right shell of a colour step:
matchDot: `{promptKey 'p.colors', params {color}}`), else null. Fields: `layout, hudKeep, state, phase, level, topic, round, roundsPerLevel, step, stepInfo (the step
object), stars, levelStars, roundStars, misses, talk, talkAnswered, alpha, stateTime, phaseTime, tapMoveMin (default 64),
interactive (round + paint + the step not finished), weather (= level % 4), picture, parts, st, shells, brush, pic, kiki,
hintHand, pigeon, pot, splats, blobs, canvasGlow, gallery, pictures (count)`.
**Input (one active pointer; extra fingers are dropped upstream):** `pointerDown(x, y)` → `'pigeon'` | `'pot'` (they react on the
press) | `'press'` | null; `pointerMove(x, y)`; `pointerUp(x, y)` → `'pick'` (pickTap only) | `'wrong'` | `'paint'` | `'needPaint'` (pickTap only) | `'notThis'` |
`'already'` | `'pokeKiki'` | null. A **tap** = press + release within `tapTime` 1.0 s and < `tapMovePx` 64 px (max(64, tapMoveMin));
it is handled at the PRESS point. A drag or a long press paints nothing; it emits `soft` (§8) and gives what is under the press
point a tiny wobble (part 3 px, shell 4 px) — not a mistake, not a no-progress tap. While a step is interactive a press on a
shell or an UNPAINTED part goes to the picture even when the swimming pigeon is over it; only a press on the water or a painted
part reaches the pigeon. `cancelDrag()` (touchcancel / pause) drops the press.
`tap(x, y)` = an already-classified tap (tests / keyboard).
**Test hooks (logical px):** `partTap(id)` → `{x, y}` safe point inside the part (authored safe point when a 12 px ring around it
stays on the part, else the deepest sample point; cached per round), `shellHit(color)` → `{x, y, r}` (r = hit radius 76),
`kikiHit()` → `{x, y (centre), w, h}`, `pigeonHit()` → `{x, y, r}` | null (only while it can be tapped: swimming, on screen, not
under HUD / bubble), `potHit()` → `{x, y, r}` | null, `answer()` → `{part: id}` (matchDot / tapPart / count) | `{shell: colour}` (pickTap before the can)
| null (what to tap next), `picToScreen(x, y)`, `screenToPic(X, Y)`. Static: `World.logicalSize(cssW, cssH)`,
`World.computeLayout(W, H, ins, cfg, plan)`, `World.kickFor`, `World.safePoint`, `World.solveBlob(x0, y0, tx, ty, cfg)` → `{vx, vy, g, T}`,
`World.ALIVE_KINDS` (drive hop fly float glow), `World.aliveKind(k)` (maps the sea names swim → drive, scuttle → hop, bob → fly, sail →
glow; unknown → drive).

### States and phases
`menu → intro (2.5 s) → round → roundDone (phase 'clear', 0.4 s) → … → talk → levelDone (1.8 s) → … → sessionDone`.
In `round`: `enter (1.1 s) → paint (steps) → finish (≥ 1.2 s) → alive (2.4 s)`. Talk time after round 4, or after round ≥ 3 once
the chapter passed 75 s. Talk re-asks every 12 s (`talkAsk {n}`), the answer glows from the 2nd re-ask, re-asks stop after 3;
12 s later Kiki answers herself (`talkResult {auto: true}`, no star) so an absent child never hangs a session.

## 3. Render contract (what render.js reads; everything else is internal)
```
w.layout   W, H, ins, portrait, tall, groundY (sidewalk line), frame (16), bubble {x,y,w,h}, hud {x,y,w,h}, keep[] (debug),
           canvas {x, y, w, h, s}  — the INNER picture box (w = 600 s, h = 400 s); drawCanvasFrame(box) draws the easel board
                                     ≤ frame px OUTSIDE it (+ legs down to the sidewalk)
           palette {y, slots[{x, y, r}], hitR, n} (paint cans: age-5+ shapes only), kiki {x, y (FEET), h, w}, brush {x, y}
           (resting tip), pot null | {x, y (bottom anchor), w, h}, fishY (pigeon lane)
w.picture  = round.pic (KC.Pictures.build result) — pass to PaintArt.drawPicture
w.st       partId → { color (hex | null), t 0..1 (fill, eased), _pt, ox, oy (fill origin = where the blob landed, picture px),
           glow 0..1, wob (px), _pwob, sparkle 0..1, painted,
           dot (hex | null — matchDot paint dot; null once the fill is done), dotName (palette name | null),
           dotPop 0..~1.1 (scale-in, easeOutBack), _pdotPop, dotJig (signed scale offset after a wrong tap: draw the dot at
           r·dotPop·(1 + dotJig)), _pdotJig }   ← pass as `st` (lerp t / wob / dotPop / dotJig with alpha). Same objects as w.parts[].
w.pic      { x, y, _px, _py (screen offset of the picture box from canvas x/y), rot, _prot (rad), sx, sy, _psx, _psy, wig, _pwig
           (rad skew), alpha, _palpha, glow 0..1, _pglow (alive 'glow': windows / the whole picture brighten) } about the
           picture's BOTTOM-CENTRE:
             translate(C.x + x + C.w/2, C.y + y + C.h) → rotate(rot) → transform(1, 0, −tan(wig), 1, 0, 0) → scale(sx, sy)
             → translate(−C.w/2, −C.h) → scale(C.s). Identity in paint / finish. Draw UNCLIPPED (it leaves the canvas in alive).
w.shells[] (paint cans, pickTap only) { color (name), hex, x, y, r, pop 0..~1.1, lift 0..~0.8 (× ≈ 18 px up), wob (px), glow 0..1,
           dim 0..1, selected, _ppop, _plift, _pwob } → PaintArt.drawPaintShell(ctx, hex, r·pop, {lift, wob, glow, selected, dim})
w.brush    { color (name | null), hex, x, y (bristle TIP), angle (rad, brush drawn tip at origin + handle UP; + = clockwise;
           rest −0.5), dip 0..1, state 'rest'|'flick'|'fly'|'dip'|'dab', size 120, _px, _py, _pangle, _pdip }
           → PaintArt.drawBrush(ctx, hex, size, angle, {drip: dip}). 'flick' (0.12 s) = the whip that throws a blob: the tip moves
           ≤ 18 px toward the target and the handle swings ≤ 0.7 rad. In 'rest' AND 'flick' render may anchor the tip at Kiki's
           hand point (docs/art/kiki_hand.json) + (B.x − layout.brush.x, B.y − layout.brush.y) — layout.brush is the fallback.
w.blobs[]  { x, y, _px, _py (screen, centre), vx, vy (px/s), color (name), hex, r 17, t, T (s), tx, ty (landing = the tap point),
           g, angle (rad, along the velocity), stretch 1..1.6 } → PaintArt.drawBlob(ctx, hex, r, stretch, angle) at the lerped
           position; ≤ 8 at once. Blobs start at the world's brush tip (B.x, B.y).
w.splats[] { x, y, color, hex, r, t 0..1 }  → PaintArt.drawSplash(ctx, hex, r, t) at (x, y) (created when a blob lands)
w.canvasGlow 0..1 (finish + the first 0.6 s of alive) → drawCanvasFrame opt.glow
w.hintHand null | { x, y (fingertip now), x0, y0 (target), t 0..1 (1.2 s cycle), press 0..1, alpha, target 'shell'|'part', id }
w.kiki     { x, y (feet), h, mood idle|talk|happy|cheer|think|oops|wave|paint|point, moodT, blink (bool), look −1..1 }
w.pigeon   null | { x, y, _px, _py (centre), dir ±1 (+1 = flies / faces right), state 'fly'|'happy', t, flap −1..1 (wing beat,
           +1 = wings up; 3.2 Hz flying, 7 Hz happy), _pflap, rot, _prot (rad: translate → rotate(rot) → scale(dir, 1); a full
           −dir·2π turn during the loop), loop 0..1 | −1, wig, _pwig (rad tail flick), size (120 px wide; pigeon.svg 160×120 →
           height 0.75 size); state 'happy' → pigeon_happy.svg }
w.pot      null | { x, y (bottom-centre on the sidewalk), w 112, h 98, open 0..1.15 (flower spring; > 0.5 → pot_open.svg; the
           bloom scale = open), _popen, glow, taps }
w.talk     { topic, promptKey, params, show: thing | null, choices [{id, thing, value}], answer, answerId, glowAnswer }
```
`KC.Weather` (§9) gives `ambient` + `particles[]` + `stars[]`.

## 4. Layout (`setViewport` → `w.layout`; recomputed per round: palette size n, pot)
| field | landscape | portrait |
|---|---|---|
| groundY | H − ins.bottom − 18 | H − ins.bottom − 30 |
| bubble | (ins.left+24, ins.top+18), w = min(560, W − ins.right − 200 − x), h 122 | (ins.left+24, ins.top+110), full width − 48, h 124 |
| palette row | centre y = groundY − 8 − 58; centred on the canvas, x ≥ Kiki's right + 12; gap 24…40; a pot round keeps the pot room on the right (slides the Kiki + canvas group left when needed) | centre y = groundY − 14 − 58; right of Kiki; same gaps |
| palette column (landscape, `landColumn`) | used when its canvas scale beats the row's by ≥ 2 % (`columnMinGain`): shells stacked at x = middle of (canvas frame right … right safe edge) (≥ frame + 24 + r, ≤ safe right − 24 − r), centred on the canvas centre y inside [HUD bottom + 8, groundY − 8], gap 24…40, planned for max(n, 4) shells; the pot stands on the sand under the column when it fits, else left of Kiki (the canvas gives up 126 px of width); the canvas: top as the row, bottom = groundY − 16 − 16 | – |
| Kiki | h 250, w 0.72 h, feet (group-left + w/2, groundY − 6): the group Kiki + 8 + frame + canvas is centred between the side margins (24) | h ≤ 210 (206 with the 4-shell plan; min 170), at the left edge (14) beside the palette |
| canvas (inner) | s = min((paletteTop − 16 − 16 − top)/400, width/600, 1.25), top = bubble bottom + 16 + 16 | s = min(…, (W − 40 − 32)/600 ≈ 1.08), bottom = min(palette top − 20, Kiki top − 10) − 16 (anchored low: the water band above it is the pigeon's lane) |
| pigeon lane | middle of the water band above the canvas (below the bubble and the HUD) when it is ≥ 120 px, else canvas.y + 0.13 canvas.h (over the top of the picture — the picture wins presses there, §2) | middle of the band when it is ≥ 150 px, else as landscape |
Measured (n = 3 shells + pot; row → now): 1561×720 / 1556×720 (iPhone landscape) **column**, canvas 747×498 at (431, 172)
s 0.935 → **1.245 (+33 %)**, shells x 1378 at y 218 / 374 / 530, pot (1378, 700) under them, Kiki x 317 · 1556×720 notch
108/38 s 0.84 → 1.15 (+37 %) · 1280×720 0.935 → 1.245 · 1036×720 (iPad Air 1180×820, ins 18/14) column 628×419 s 0.855 →
1.047 (+22 %; with 4 shells + pot the row stays, 0.855) · 960×720 row s 0.935 (column would be 0.92; ins 32/27: 0.79) ·
720×960 / 720×1000 / 720×1556 648×432 s 1.08 (720×960 ins 32/27: 0.92).
Tests check every one of 15 viewports × 0–5 shells × pot: 3:2, inside the safe area, nothing under the HUD or bubble, Kiki clear
of canvas + shells, shells ≥ 24 px apart (centre distance) and off the picture (row: below it, column: right of the frame + 24),
pot clear, the fish lane below the bubble, and every part of real rounds has a safe tap point that maps back to it; a second
test checks the column is picked on phone landscape (never a smaller canvas than the row, +25 % on 1561×720) and not on 4:3. Portrait with 4 shells has no room for the pot → that round's surprise becomes
the pigeon. 5 shells (unused) only fit portrait by overlapping Kiki's corner.

## 5. Motion (all integrated per 1/120 s sub-step)
- **Picture enter (1.1 s):** y offset from 0.6 H, damped spring ω 8, ζ 0.6 (≈ 2 px left at 1.1 s → snapped to 0), sway
  0.07 rad · sin(2π·0.9 t)·(1 − u)², alpha in 0.25 s. **Paint dots** pop in left → right from 0.3 s, 0.1 s apart, easeOutBack
  0.35 s (`dotPop` each; ≤ 4 dots → all in by 0.95 s; any left are popped when paint starts). Paint cans (pickTap) pop the same way
  from 0.35 s (`shellPop`).
- **Paint flight (every right tap, DESIGN §5.2):** the brush flicks (state 'flick', 0.12 s: a sin pulse pushes the tip 18 px toward
  the target and swings the handle 0.7 rad) and a blob leaves the brush tip at once. Ballistic: `World.solveBlob` takes T = 0.32 s and
  g = 2600 px/s²; when the apex would be < 60 px above the HIGHER end it first stretches T (≤ 0.45 s), then raises g (×1.04 steps) —
  so a level throw is a real-gravity 0.43 s lob and a 370 px upward throw a 0.45 s flick (g ≈ 8 000) that hangs at its apex and drops
  60 px onto the part. Position is analytic (x = x0 + vx t, y = y0 + vy t + ½ g t²), so it lands EXACTLY on the tap point at t = T
  (tested for 3 000 random geometries + every viewport). Landing: `splat` + `paint` events, a splash (34 px), the part wobble kick
  (2.5 px) and the fill starts from the landing point. Fast taps: one blob per tap (≤ 8, the oldest lands early); a resize, the
  finish or a new round lands every blob in flight at once (their paint still counts).
- **Brush (pickTap cans + the finish sweep):** flies on an arc (smoothstep along the line + apex 34 + 0.06·d px), T = clamp(0.16 +
  d/3500, 0.16, 0.3) s; at a can: `dip` 0.24 s (14 px, colour loaded at mid-dip, event `dip`), then back to Kiki (rest: breathing
  bob 2.5 px, 0.45 Hz). A part tap while the brush is still at the can throws the blob from where the brush is.
- **Fill:** t = easeOutCubic(u), u over `fillTime` 0.7 s (finish sweep 0.5 s) from the landing point; `filled` at t = 1 + sparkle
  1 → 0 in 0.8 s; the part's paint dot is cleared then (paint_art fades it while t < 0.5).
- **Wobbles:** part `wob` — damped spring ω 30, ζ 0.2, a wrong tap kicks a 6 px first peak (sign random); dot `dotJig` ω 24, ζ 0.16,
  a wrong tap on that dot kicks a 0.22 first peak (≈ 0.5 s to settle); can `wob` ω 26, ζ 0.18, 8 px; can `lift` ω 14, ζ 0.45.
- **Finish:** every still-white part (sorted by cx, left → right) starts its fill 0.12 s after the previous (`sweep` each): a dotted
  part that was not asked gets its DOT colour, an undotted part its template `def`; the brush follows the sweep (follow-spring,
  dabbing); duration max(1.2, (n − 1)·0.12 + 0.5 + 0.25) s, until every fill is done.
- **Alive (2.4 s: motion 2.0 s, then the empty easel for a beat):**
  **drive** — squat on the springs 0.3 s (sy 0.93, sx 1.045, a 12 px pull-back), then x = ½·a·t² off the right edge (exits ≈ 1.85 s),
  wheel bounce 3.5 px·|sin(2π·2.6 t)|, a launch lean (rot −0.03, skew −0.05, decaying e^−4t) and the springs settling (±2.5 % at 5 Hz);
  3 `puff` events 0.05 / 0.25 / 0.45 s after the launch at the back bumper;
  **hop** — crouch 0.2 s (sy 0.9), then 3 sideways parabolic hops (period 0.6 s, 78 % air, step dx/2.6) with a stretch in the air
  (sy +6 %), a ±0.06 rad tilt and a landing squash sy 0.88 / sx 1.09; `hop {n: 1..3}` at each take-off; in tight space under the
  bubble / HUD the hop height (60 px), tilt and stretch shrink together (≥ 25 %);
  **fly** — crouch 0.18 s, then x = dx·k, y = −rise·k, k ∝ t^1.8 (up-right), wing beats 3.5 Hz: sy ±5 % and a 6 px lift per beat
  (smaller in tight space), nose up 0.05 rad;
  **float** — x = dx·u^1.6 + a 36 px sway (fading), y = −rise·u^1.6, 0.05 rad sway at 0.55 Hz;
  **glow** — `pic.glow` 0 → 1 in 0.5 s (smoothstep; `sparkles {x,y,w,h,n}` at 0.18 s), a happy squash-stretch bounce 0.45–1.1 s (sy ±9 %,
  1.5 cycles, decaying), then it slides off LEFT like a page (x = −(C.x + C.w + 80)·k², skew 0.12, sx −12 %).
  **Keep-out (visual P2-1 → DESIGN §5.2):** fly / float / hop never go behind the bubble or the HUD: rise = (canvas top − the lowest
  keep box bottom in the top half − 6 px) − the sway / pulse allowance (C.w/2·sin 0.06 + 0.06·C.h), ≤ 0.35·(C.y + C.h + 80); every
  sub-step the transformed picture's highest corner is clamped ≥ 6 px below every keep box it overlaps horizontally (tested on 6
  viewports). On phone landscape (canvas right under the bubble) that leaves ≈ 0 rise: those pictures drift off to the right.
- **Pigeon:** crosses the sky lane at 150 px/s (≈ 8–10 s), flapping 3.2 Hz (each down-stroke lifts the body 3 px), bob 10 px at
  0.7 Hz, a 0.05 rad roll; tapped → 'happy' (coo): a loop-the-loop in 0.8 s (radius 55 px, kept ≥ 20 px below the bubble / HUD, min
  24; drifting forward 90 px/s; θ eased, rot = −dir·θ so the body follows the tangent; wings 7 Hz), then it zooms off at 420 px/s
  rising 60 px; comes back once (5 s later) when nobody tapped it. **Pot:** flower spring ω 9, ζ 0.45 (overshoot ≈ 1.1 = the pop),
  open 2.2 s per tap, idle glow pulse 0.35 ± 0.25.
- **Kiki:** moods with timers (happy 0.9, cheer 1.6, oops 0.8, think 1.4, talk 1.0, wave 1.4, paint 0.7, point 1.2 / hint 3 s);
  blink 0.13 s every 2.2–5 s; `look` follows hint hand > pigeon > the blob's landing point > the flying brush > canvas centre (rate 6/s).

## 6. `KC.CONFIG` (tuned values)
| group | key = value | why |
|---|---|---|
| flow | `roundsPerLevel 4`, `chapterTimeLimit 75`, `chapterMinRounds 3`, `introTime 2.5`, `clearTime 0.4`, `levelDoneTime 1.8`, `talkAfterAnswer 1.6`, `talkAskTime 12`, `talkGlowAfterAsks 2`, `talkMaxAsks 3`, `talkGiveUp 12` | skill rules; give-up = no hung sessions |
| short rounds | `shortBudget [∞, 34, 54, 70]` | a round starting later than this many s into the chapter is "short": 1 step at ages ≤ 4, ≤ 2 from 5 |
| layout | `frame 16`, `canvasGapTop 16`, `canvasGapBottom 20` (landscape 16), `shellR 58`, `shellHitPad 18`, `shellGap 24…40`, `shellDrop 14` (landscape 8), `shellsPlan 4`, `kikiHLand 250`, `kikiHPort 210 (min 170)`, `kikiWFrac 0.72`, `potW 112`, `potH 98`, `potR 66` | DESIGN §2 (unchanged from Nini) |
| touch | `hitPad 14` (picture px), `tapTime 1.0`, `tapMovePx 64`, `kikiPad 10`, `softWob 3`, `softShellWob 4` | loose taps only help; a long press / drag gets a soft answer |
| layout (landscape) | `landColumn true`, `columnMinGain 1.02`, `fishLaneBandLand 120`, `fishLaneBandPort 150` | phone landscape canvas +33 % |
| brush | `brushFlyMin 0.16`, `brushFlyMax 0.3`, `brushFlyPerPx 1/3500`, `brushArc 34`, `brushArcPerPx 0.06`, `dipTime 0.24`, `dipDepth 14`, `dabTime 0.16`, `dabDepth 7`, `brushRestDelay 0.12`, `brushSize 120`, `brushBob 2.5`, **`flickTime 0.12`, `flickWhip 0.7`, `flickReach 18`** | DESIGN §5.2 flick |
| blob | **`blobG 2600`, `blobTime 0.32`, `blobTimeMax 0.45`, `blobApex 60`, `blobR 17`, `blobMax 8`** | lands exactly on the tap point; apex ≥ 60 px above the higher end (T stretched, then g raised); tap → splat 0.32–0.45 s |
| dots | **`dotDelay 0.3`, `dotStagger 0.1`, `dotPopTime 0.35`, `dotJig 0.22`, `dotJigOmega 24`, `dotJigZeta 0.16`** | all dots in before the first ask (enter 1.1 s) |
| paint | `fillTime 0.7`, `sweepFill 0.5`, `sparkleTime 0.8`, `splatTime 0.45`, `partOmega 30`, `partZeta 0.2`, `partWob 6`, `paintWob 2.5` | |
| cans (pickTap) | `shellPopTime 0.35`, `shellStagger 0.1`, `shellDelay 0.35`, `shellLiftOmega 14`, `shellLiftZeta 0.45`, `shellSel 0.35`, `shellWobOmega 26`, `shellWobZeta 0.18`, `shellWob 8`, `shellOutTime 0.28` | |
| phases | `enterTime 1.1`, `enterFrom 0.6`, `enterOmega 8`, `enterZeta 0.6`, `enterSway 0.07`, `askGap 0.5`, `sweepGap 0.12`, `finishMin 1.2`, `finishTail 0.25`, `aliveTime 2.4`, `aliveMove 2.0`, **`aliveKeepGap 6`, `drivePuffs [0.05, 0.25, 0.45]`, `hopCount 3`, `hopH 60`, `glowIn 0.5`** | DESIGN §5.2 |
| help | `hintAfterMisses 2`, `hintTime 3`, `hintCooldown 6`, `hintCycle 1.2`, `idleTime 12`, `idleBackoff 1.5`, `idleMax 30`, `idleHintFrom 2`, `assistAfter 6` (ages ≤ `assistMaxAge 4`), `assistAfterOld 5` | random tappers never get stuck (assist); a wrong dot counts as a no-progress tap, so a child tapping the same wrong dot is guided after 6 |
| surprises | `surpriseRounds [1, 2]`, **`surpriseTypes ['pigeon', 'pot']`** (rotating per chapter from a random start), `pigeonAt 2.5` s into paint, `pigeonSpeed 150`, `pigeonHappySpeed 420`, `pigeonPasses 2`, `pigeonGapTime 5`, `pigeonW 120`, `pigeonR 64`, `pigeonBob 10`, **`pigeonFlapHz 3.2`, `pigeonHappyFlapHz 7`, `pigeonLoopTime 0.8`, `pigeonLoopR 55`, `pigeonLoopDrift 90`**, `potOpenOmega 9`, `potOpenZeta 0.45`, `potOpenTime 2.2` | never the warm-up |

## 7. Content (`KC.Content`, DESIGN §5.1)
- `makeRound(topic, {age, lang, rng, roundIndex, surprise, prevPics, short, level})` → `{topic, age, lang, roundIndex, surprise
  (null | 'pigeon' | 'pot'), templateId, kind, pic, palette, dots, steps[{mode, targets, color, need?, promptKey, params, nameKind,
  nameValue, role, part?}], short, key, seed}`. Template capacities are probed once (`capOf`); consecutive rounds never repeat a
  template; the world passes `prevPics` = every template of the session (unused first, else the least-recently-used half). Up to 60
  attempts, each `validate`d (the last 20 without `prevPics`).
- **colours = `matchDot`** (parts templates): `palette null`; `dots {partId: colour}` — every paintable part gets a dot, as many as
  there are colours (2 at age 3, 3 at age 4, 4 from age 5; the first chapter's rounds 0–1: 2 at ages ≤ 4); extra parts get no dot
  (finish sweep: `def`). Dot colours all different; below age 5 never blue+purple, red+green, yellow+orange, green+orange or pink.
  Steps: warm-up 1, else 2–3 (age 3 ≤ 2, first chapter ≤ 2 up to age 5, short: 1 / 2), each on a different dotted part: `mode
  'matchDot'`, `targets [part]`, `color` = its dot, `promptKey 'p.colors'`, `params {color}`, `nameKind 'color'`, `nameValue` = the
  colour, `role 'part'`, `part` = the part's name (say.paint uses the `paint` event's nameValue). Dotted parts not asked → their dot
  colour in the sweep. Part names need not be unique (the dot names the target).
- **Easiest first** (`level` 0): ≤ 2 steps per round up to age 5; rounds 0–1 show 2 dots at ages ≤ 4 and 3 paint cans in age-5
  shapes (pickTap). `validate` checks both (`paletteSize(topic, age, ri, level)`).
- Other modes: `shapes` 2 / 3 shapes tapPart (ages 3 / 4; brush preloaded), 4 shapes pickTap with 4 paint cans from 5 (all 8);
  `size` the same animal big + small; `animals` 2 / 3 / 4 city animals, `p.animals {animal, color}` (i18n gives the clue: "Who says
  meow?"); `count` N: r0 1–2, r1 2–3, later 3–5 (≤ 4) / 4–10 (5) / 5–12 (6–7) with N + 2 spots (N + 3 when N ≤ 3), `p.count {n, color,
  spot}` (spot = the template's `spotName`: balloon / flower / apple / bun); `letters`, `lower` (no i / l), `add`, `sub`, `oddeven` as Nini's.
  `initial`: `KC.ANIMAL_WORDS` — EN cat C, dog D, duck D, bird B, mouse M, rabbit R, squirrel S, frog F; VI mèo M, chó / chim / chuột C,
  vịt V, thỏ T, sóc S, ếch E (distinct initials per round; the sea words stay as a fallback for an older pictures.js).
- City animals come from `KC.CITY_ANIMALS` (pictures.js; content falls back to cat dog bird duck mouse rabbit squirrel frog). A scene's
  `alive` follows its animals (pictures.js); the world maps any sea name onto the city kinds (`World.aliveKind`).
- `validate(round)` = completable + every rule: targets exist / role / unique (not for matchDot) / painted once; matchDot: no palette,
  dots = min(colours, parts) on role-'part' parts, distinct colours, each step's target dot = its colour; count / oddeven / initials /
  arithmetic / palette sizes / colour-blind rule / distinct names; KC.Pictures.validate (cached per build).
- `makeTalk`, `topicsFor`, `KC.AGE_TOPICS`, `KC.AGE_POOLS`: unchanged from Nini (talk colours: "Which one is {color}?" with blobs).

## 8. Events (with `x, y` where an effect can be placed)
`session {levels}` · `level {level, topic, weather}` · `round {round, topic, surprise, picId, templateId, alive, palette, steps,
mode, short}` · **`pot {x, y}`** (the flower pot stands on the sidewalk this round) · **`dotPop {partId, color, hex, x, y}`** (a paint
dot pops in — "plip") · `shellPop {color, x, y}` (pickTap cans) · `ask {promptKey, params, mode, step, steps, first, round, color,
nameKind, nameValue, need?}` · `pick {color, x, y, again?}` + `whoosh {to:'shell'|'rest', x, y}` + `dip {color, x, y}` (pickTap only) ·
**`flick {color, x, y (brush tip), tx, ty (landing), T}`** (a right tap: brush "fwip" + blob whoosh; the blob lands T s later) ·
**`splat {partId, color, hex, x, y}`** (the blob lands: squash ring + `Weather.addSplash` droplets + wet splat sound) ·
`paint {partId, color, hex, role, nameKind, nameValue, size?, step, count?:{i, n}, x, y}` (right after `splat`, same sub-step) ·
`wrong {kind:'dot', partId, got:{nameKind:'color', nameValue (its dot colour), part (its part name)}, want:{nameKind:'color',
nameValue, partId}, streak, misses, x, y}` (matchDot) | `{kind:'color', color, got, want, …}` (pickTap can) | `{kind:'part', partId,
got:{nameKind, nameValue, size?}, want:{nameKind, nameValue, partId}, …}` · `needPaint {color, partId, x, y}` (pickTap) · `notThis
{kind:'part', partId, nameKind, nameValue, want, x, y}` (matchDot: an undotted part) | `{kind:'shell', color, want}` · `already {partId,
nameKind, nameValue, x, y}` · `filled {partId, color, hex, sweep, x, y}` · `stepDone {step, steps, last}` · `hint {target, id, color, want,
x, y, idle?}` · `assist {target, id, x, y}` · `idle {n, promptKey, params, mode, step, follow}` · `pokeKiki {promptKey, params, mode, step,
follow, x, y}` · `pigeon {x, y, dir}` · `pigeonTap {x, y, dir}` (coo; main adds `Weather.addFeather(x, y)`) · `flowerTap {x, y, taps}` ·
`soft {kind:'hold'|'drag', target:'shell'|'part'|null, color?, partId?, x, y}` · `finish {n}` · `sweep {partId, hex, i, n, x, y}` ·
`alive {kind: drive|hop|fly|float|glow, x, y}` · **`puff {n, x, y}`** (drive: `Weather.addPuffs`) · `hop {n, x, y}` (hop) ·
**`sparkles {x, y, w, h, n}`** (glow: sparkle burst over the picture) · `roundDone {round, stars, misses}` · `talk {talk}` · `talkAsk {talk,
n, glowAnswer}` · `talkResult {correct, choiceId, answerId, auto}` · `levelDone {level, stars}` · `sessionDone {stars, pictures,
gallery[{picId, templateId, alive, fills{partId: hex}, stars}]}`. Removed from Nini: `bubbles`, `flower` (→ `pot`), the follow-up `ask`
(`p.tapPart`). Stars 3 / 2 / 1 per picture for 0 / 1 / ≥ 2 `wrong` (needPaint / notThis / already never count); Talk +1.

## 9. `KC.Weather` (DESIGN §5.3)
`setWeather(i, {instant})` (0 morning, 1 noon, 2 sunset, 3 night; 2.5 s smoothstep crossfade of every ambient value), `resize(W, H,
groundY, keep?)` (keep = boxes the stars avoid, e.g. `[layout.hud, layout.bubble]`), `update(dt)` (1/60 s steps), `addSplash(x, y,
color, n = 7)` (paint droplets, hex or palette name: thrown up and out at 160–380 px/s, gravity 1400 px/s², light air drag, 0.45–0.8 s),
`addPuffs(x, y, n = 3)` (exhaust: pushed back-left 50–110 px/s and up, strong drag, rising, growing ×1.8–2.6, fading, 0.9–1.3 s),
`addFeather(x, y)` (pops up 90–140 px/s, then see-saws down at a ≈ 42 px/s terminal speed, ±0.9 rad, 3.2 s), `burst(x, y, {kind:
confetti|sparkle|stars|dots|puffs|feather, n, color})`, `setParty(on)`.
`ambient` (exact DESIGN §3 skies at the end of a crossfade):

| | skyTop → skyBottom | skyLilac | sun (sunX, sunY as W / H fractions) | moon | stars | lamps | light | clouds | tint |
|---|---|---|---|---|---|---|---|---|---|
| 0 morning | `#BFE3F2 → #FFF0D6` | 0 | 1 (0.16, 0.30) low left | 0 | 0 | 0 | 0.95 | 0.55 | warm 5 % |
| 1 noon | `#79C3EC → #D8F0FA` | 0 | 1 (0.64, 0.10) high | 0 | 0 | 0 | 1 | 1 | 2 % |
| 2 sunset | `#F7A97B → #FFE3B0` | 1 | 1 (0.84, 0.40) low right | 0 | 0.1 | 0.4 | 0.88 | 0.6 | orange 9 % |
| 3 night | `#1F2A52 → #46527E` | 0 | 0 (0.90, 0.62) | 1 (0.82, 0.16) | 1 | 1 | 0.62 | 0.25 | blue 20 % |

Also `sunX, sunY, moonX, moonY` in logical px, `mood`, `moodIndex`, `env`, `envFrom`, `envMix`, `party`.
Particles `{type (= sprite), x, y, size, r, rot, alpha, layer, kind, color, flipX?}` with sprites `mote sparkle petal leaf_a leaf_b
star firefly feather dot splash puff confetti_a confetti_b`: morning warm motes (Brownian, slow rise); noon sparkles high in the sky +
blossom petals falling from the street-tree canopies (180–330 px above the sidewalk) at a 26–44 px/s terminal speed, carried by a
gusty breeze (22 px/s ± 45 %), see-sawing; sunset leaves (42–68 px/s, breeze 46 px/s) + warm motes; night star twinkles on the fixed
star positions + fireflies wandering 40–320 px above the sidewalk near the lamps, blinking. `stars[]` = 42 × area-scale fixed positions
`{x, y, r 1.2–2.8, tw 0.2..1}` in the top 45 %, ≥ 16 px clear of `keep`, ≥ 26 px apart, twinkling 0.8–2.2 Hz (render alpha =
ambient.stars · tw). Ambient ≤ 64, total ≤ 120 (oldest ambient dropped first). Deterministic per seed.

## 10. Playtest — `node tests/sim/hs_playtest.js --n 100 --jobs 2 --tag city` (3 020 sessions, 0 failed, 96 s; city pictures, 2026-11-29)
Child models (`tests/sim/lib.js`, unchanged from Nini except: a wrong answer in matchDot = another DOTTED part; curiosity taps =
any other part, so undotted ones give `notThis`): **typical**, **slow3**, **perfect**, **tapper**, **spammer**, **bot0.8**, **absent**.

| model | age | session min (p90) | chapter s mean [p10–p90] | cut % | round s (p90) | rounds > 120 s (max s) | no progress > 60 s | stars 3/2/1 % | wrong / needPaint / notThis per round |
|---|---|---|---|---|---|---|---|---|---|
| typical | 3 | 5.8 (6.1) | 84.5 [77–93] | 0.5 | 18.6 (24.6) | 0 (41) | 0 | 68/24/8 | 0.41 / 0 / 0.21 |
| typical | 4 | 5.6 (6.0) | 82.5 [72–93] | 1.3 | 18.1 (25.7) | 0 (46) | 0 | 79/16/5 | 0.27 / 0 / 0.20 |
| typical | 5 | 5.7 (6.0) | 83.3 [72–94] | 0.5 | 18.3 (25.2) | 0 (40) | 0 | 77/17/6 | 0.30 / 0.02 / 0.14 |
| typical | 6 | 5.2 (5.4) | 75.7 [69–85] | 0.3 | 16.4 (22.6) | 0 (36) | 0 | 87/11/2 | 0.16 / 0 / 0.13 |
| typical | 7 | 4.7 (4.8) | 68.3 [57–76] | 0 | 14.5 (17.4) | 0 (31) | 0 | 86/13/1 | 0.16 / 0 / 0.06 |
| slow3 | 3 / 4 | 6.6 (7.1) / 6.9 (7.4) | 97 / 101 | 58 / 73 | 25.0 / 27.2 | 0 / 0 (101) | 1 / 1 | 61 / 63 % 3★ | 0.62 / 0.67 |
| slow3 | 5 / 6 / 7 | 8.2 (9.2) / 7.4 / 7.1 | 121 / 109 / 105 | 95 / 84 / 77 | 35.7 / 30.8 / 28.8 | 0 (112) | 1 / 3 / 1 | 48 / 57 / 40 % 3★ | 0.84–1.15 |
| perfect | 3–7 | 4.1–4.6 | 60–66 | 0 | 13.1–14.8 | 0 | 0 | 100/0/0 | 0 |
| tapper | 3 / 4 / 5 / 6 / 7 | 6.2 / 6.5 / 7.5 (8.0) / 6.9 / 6.4 | 91 / 96 / 111 / 101 / 95 | 63–95 | 24.6–33.0 | 0 (103) | 0 | 42–67 % 3★ | 0.45–0.95 |
| spammer | 3–7 | 4.8–5.6 | 71–83 | 0–0.3 | 15.1–18.1 | 0 | 0 | 15–49 % 3★ | 1.0–2.8 |
| bot0.8 | 3–7 | 3.4–3.9 | 50–57 | 0 | 10.6–12.3 | 0 | 0 | 67–80 % 3★ | 0.24–0.46 |

Per topic (typical, mean chapter s): age 3 colours 86 · shapes 85 · size 83 · animals 84; age 4 colours **80** (Nini's pickColor:
95 — matchDot needs one tap per step instead of two) · shapes 88 · count 76 · animals 87; age 5 shapes 88 · count 76 · letters 86 ·
animals 84; age 6 lower 82 · initial 73 · add 74 · count 75; age 7 initial 71 · add 71 · sub 72 · odd/even 59.
- **Targets met:** typical 3–4-year-old chapter **82–85 s** (target 60–100; p90 93), session **5.6–5.8 min, p90 6.1** (≤ 8). Every model
  finishes every session: 0 NaN, **0 stuck states**, 0 rounds > 120 s for typical / perfect / spammer / bot / tapper; slow3 (look-aways)
  max 112 s, 7 of 500 sessions with one > 60 s gap (idle nudges + hints keep it moving).
- `node tests/sim/determinism.js`: all 30 age × model sessions identical at 1/30, 1/60 and 1/120 s frames.
- Absent child: idle nudges at 15.6, 33.6, 60.6, 90.6, 120.6 s after the ask, the 2nd one hints; nothing else happens.
- Tuning this round: `blobTimeMax` 0.42 → 0.45 (fewer throws need a gravity raise; level throws stay at real g); hop / fly amplitudes
  scale with the free space above the picture (phone landscape: the canvas is right under the bubble, the keep-out would otherwise
  flatten the arcs against it).
