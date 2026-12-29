# Coco's Star Camp — Mechanics (`OD.CONFIG`, phases, motion, render contract, events, playtest)

Owner: mechanics engineer. Code: `game/js/{rng,content,world,weather,bot}.js`. Contract: `docs/DESIGN.md` §0 (overrides), §2,
§5.1–5.4. Theme mapping (internal ids kept): `w.chalk` = **Glim the firefly** (the pen), `w.bug` = the **squirrel** on the star
map's top dowel (events `ladybug`, `bugTap`, `bugTurn`), `w.pigeon` = the **owl** (events `pigeon`, `pigeonTap`), the board = the
**star-map banner** on two poles, chalk lines = star-threads, `dust` = a gold-cream star-sparkle puff.
Tests: `node tests/unit/run.js` (30 tests, ≈ 13 s: ≈ 5 300 generated rounds re-checked independently, rounds played through
the world API, taps + drawings, full bot sessions; `node tests/unit/run.js <name part>` runs a subset; uses the real
`game/js/pictures.js`, or `tests/unit/stub_pictures.js` when it is missing / `SP_STUB_PICTURES=1`).
Sims (report-only, `tests/sim/`): `node tests/sim/hs_playtest.js [--n 60] [--ages 3,4] [--models typical,drawer,…] [--jobs 4]
[--config '{…}'] [--tag x]` (→ `tests/sim/out/hs_<tag>.md` + `.json`), `node tests/sim/determinism.js`,
`node tests/sim/content_stats.js [chapters]`; `hs_browser*.js` / `hs_voice_*.js` drive the real page in Playwright (`?bot=1`).

## 1. Conventions
- Logical px (short side 720), seconds, radians, y DOWN, rot > 0 clockwise. **Screen space = world space** (no camera).
- `update(dt)` runs fixed sub-steps of `CONFIG.step = 1/120 s` (dt capped at 1 s per call, so `?speed=N` works). At the start
  of every sub-step each moving value is copied into its `_p` twin; render `v = _v + (v − _v)·w.alpha`.
- **Board px**: dots, lines, the ghost outline and the reveal live in the 600 × 400 box of the board's inner writing area:
  `X = canvas.x + x·s`, `Y = canvas.y + y·s` (`w.boardToScreen`). They follow the board through any rotation by themselves.
- Determinism: content and the surprise round use the world's seeded `OD.RNG`; cosmetic randomness (blinks, line seeds, jig
  sign, pigeon / ladybug direction) a second seeded generator. Same seed + the same inputs on the same sub-steps → the same
  events whatever the frame size (`tests/sim/determinism.js`: 35 age × model sessions incl. drawings, replays at 1/30, 1/60,
  1/120 s frames — all identical).

## 2. Public API (`OD.World`)
`new OD.World({seed, age, lang, width, height, ins, config, hudKeep})`, `setViewport(W, H, ins)`, `setAge(a)` / `setLang(l)`
(next `newSession`), `newSession({lastTopics})`, `levels`, `startLevel(i)`, `update(dt)`, `drainEvents()`, `skipTalk()`,
`resetNudges()`, `talkAnswer(choiceId)` → bool, `hint()` → `{target:'dot', id}` | null, `prompt()` → `{promptKey, params, mode,
step, follow, nameKind, nameValue}` in enter / draw, else null.
Fields: `layout, state, phase, level, topic, round, roundsPerLevel, step, stepInfo, cur (the round), stars, levelStars,
roundStars, misses, talk, talkAnswered, alpha, interactive, weather, picture, st, dots, pen, lines, drag, retract, ghost, wipe,
reveal, lineAlpha, chalk (alias brush), pic, coco, hintHand, pigeon, bug, canvasGlow, gallery, pictures`.
`interactive` = state 'round' ∧ phase 'draw' ∧ the step is asked ∧ no line still growing.

**Input (one pointer; `OD.Input` calls these with logical x, y):**
- `pointerDown(x, y)` → `'bug'` | `'pigeon'` (they react on the press, unless an active / decoy dot is under the finger in
  the draw phase — a dot always wins) | `'press'` | null.
- `pointerMove(x, y)`: a press within `penGrabR` 70 px of the pen dot that travels > `dragStartPx` 18 px becomes a **drag**
  (`w.drag`, event `dragStart`). While drawing, entering a live dot resolves like a tap on it: the target within `dotHitR`
  52 board px, any OTHER live dot only within `dragWrongR` 34 (its visible disc — grazing a decoy is not a mistake).
  Connect → the stroke goes on from the new pen dot (seq: at once; pick: after the next ask — the live line waits through
  the ask gap); wrong → the drag ends and the live line retracts (`w.retract`, 0.18 s).
- `pointerUp(x, y)` → `'connect'` | `'wrong'` | `'notYet'` | `'already'` | `'pokeCoco'` | `'assist'` | `'dragCancel'` |
  `'drag'` (a drawing lifted on the pen dot: silent) | null. A drag released anywhere else → `dragCancel` (not a mistake;
  counts toward the hint). Without a drag: a **tap** when moved < `tapMovePx` 40 px (max with `world.tapMoveMin`) and held
  ≤ `tapTime` 1 s, handled at the PRESS point; a still press on an active / decoy dot is a tap however long it is held
  (3-year-olds press and hold); a sweep that STARTS on the asked dot (drawn backwards to the pen, or anywhere) connects it;
  a sweep that ends on a live dot counts as a tap there; else `soft {kind, offPen}` — a non-pen stroke in the draw phase
  (`offPen` true) counts toward the 2-miss hint (`_noProgress`) and every `soft` resets the idle timer (`_touch`);
  main says `startAtPen` once per round.
- **Phone touch bias** (main.js `toLogical`, not the world): on phones (coarse pointer, short side < `touchBiasMaxShort` 500
  CSS px) a canvas touch is shifted DOWN by `touchBiasY` 16 CSS px — children tap a little above the dot they look at
  (playtest P1-1). `OD.debug.touchBias` reports it; `answer()` points are dot centres (16 px is well inside the 38.9 px tap
  radius on iPhone).
- `cancelDrag()` (touchcancel / pause / blur): the finger is gone, no event; the live line retracts.
- `tap(x, y)` = an already-classified tap. Tap resolution: the nearest active / decoy dot within `dotHitR + hitPad` 66 board px,
  else the nearest done / pen / future dot within 52; else Coco (pokeCoco), else the empty board / sidewalk (no progress).
  A tap while a line still grows snaps it to done and is handled at once (fast counting never loses a tap).
- **Debug hooks** (logical px): `answer()` → `{dot, x, y}` | null, `dotScreen(id)` → `{x, y, r}`, `penScreen()` → `{x, y, r}`,
  `bugHit()` / `pigeonHit()` → `{x, y, r}` | null (only while tappable), `cocoHit()` → `{x, y, w, h}`.

### Deviations / additions vs DESIGN §5.2 (also listed at the top of world.js)
`chalk.state` also `'home'` (in Coco's paw) and **`'fly'`** (Glim flying its arc between the paw and the star map — render draws
it at `w.chalk` like any non-home state); **`w.sway` / `w._psway`** + `w.swayPivot()` (the banner swinging on its ropes, §3);
squirrel fields `sit`, `tail`, `sq` / `_psq`, `jh`; owl fields `seg`, `perch`; extra fields `w.ghost`, `w.retract`, `layout.rail`, `w.brush` (= chalk); extra
events `wipe`, `bugTurn`, `sparkles`; `dust.kind` ('line'|'close'|'reveal'|'decoy' — decoys puff away as chalk dust);
pick-mode ask gap (not interactive); seq out-of-order = `wrong`; `notYet` only for pick-mode specks; drag forgiveness
(`dragWrongR`); tap tolerance 40 px; pick-mode dot counts at the low end of the DESIGN bands (§6).

### States and phases
`menu → intro (2.5 s, chapter banner) → round [enter → draw → close → reveal → alive] → roundDone (clear 0.4 s) → … →
talk → levelDone (1.8 s) → … → sessionDone`.
- **enter**: if the board still holds the last outline (`w.ghost`), the sponge wipes it (`w.wipe` 0 → 1 over `wipeTime` 0.6 s,
  event `wipe`); then the outline dots pop in (`popStart` 0.15 s, `popStagger` 0.09 s, spring), `enterTail` 0.35 s → draw.
- **draw**: `ask {first:true}`. Seq mode: every unconnected dot is active; each connect asks the next (`ask {follow:true}`) in
  the same tick. Pick mode: the target speck grows (kick) and its decoys pop in at the ask; a right dot → its decoys puff
  away (`dust kind 'decoy'`), `askGap` 0.45 s → the next ask. Last connect → `closeGap` 0.7 s after the line is done → close (was 0.25: the last count
  word now finishes before the closing line).
- **close**: event `close`; the closing line last → first draws itself over `closeTime` 0.45 s (the chalk rides it).
- **reveal**: event `reveal {name}` + `dust kind 'reveal'`; `w.reveal` 0 → 1 (smoothstep) over `revealTime` 0.9 s, `w.lineAlpha`
  (dots + lines) 1 → 0.25, `pic.alpha` = 1.
- **alive** (2.4 s): Kiki's motions on `w.pic` (drive / hop / fly / float / glow; fly / float / hop never behind the bubble /
  HUD), `puff`, `hop`, `sparkles` events → `roundDone {stars, misses}`. drive / hop / fly / float leave the board to the right
  (away from Coco) and `_aliveClearCoco` nudges any squash / pull-back off his box. **glow** (campfire, cabin, tent, mountain,
  pine, mug) stays on the board: lights on, a squash-and-stretch bounce scaled about the drawn picture's own centre (capped
  at `glowMaxScale` 1.08), then a shrink to 0.9 while it fades out (a 2nd `sparkles` burst); `_glowFit` keeps the transformed
  drawn box (`w.picBox()`, the union of the parts' bboxes under the exact render transform) inside the board − `glowInset` 8 px. The 0.25-alpha outline stays as the ghost.
- A chapter is 4 rounds; when ≥ 3 rounds are done and it ran > `chapterTimeLimit` 78 s it goes to Talk time early. A round
  that starts after `shortBudget` [—, 34, 54, 70] s into the chapter is `short` (content: the low end of the dot band).

## 3. Render contract (what render.js reads)
| field | meaning |
|---|---|
| `layout.canvas {x,y,w,h,s}`, `layout.frame`, `layout.groundY` | board inner box, frame width, legs end |
| `w.dots[i]` `{x, y, label, state, pop, jig, glow, alpha}` + `_ppop _pjig _palpha` | draw when pop > 0.001 at scale pop·(1 + jig); `state` picks the look (future speck, active, decoy, done, pen, gone = popping out) |
| `w.lines[i]` `{a, b, t, _pt, seed, kind}` | chalk line from dot a toward dot b, `t` drawn; alpha `w.lineAlpha` |
| `w.drag {from, x, y}` / `w.retract {from, x, y, t}` | live line from the pen dot to the finger / shrinking back (t 1 → 0) |
| `w.ghost [{x0,y0,x1,y1,seed}]`, `w.wipe` | last outline at 0.25 alpha; the sponge band at `wipe` (0 < wipe < 1), ghost right of the band only |
| `w.chalk {x, y, angle, press, state}` + `_px _py _pangle _ppress` | **Glim**: `SandArt.drawChalk(ctx, x, y, angle, {press})` with the glowing tail-light at (x, y); `angle` = bank into the travel (+ clockwise, ≤ 0.6 rad); `state` 'rest' (hovering over the pen star) / 'line' / 'drag' / 'fly' (arc to / from the paw) / 'home' (paw grip, render's grip table) |
| `w.sway` + `w._psway`, `w.swayPivot()` → `{x, y}` | **optional**: the star map's swing angle (rad, + clockwise, 0 at rest, \|sway\| ≤ `swayMax` 0.02). To use it: `ctx.translate(pv.x, pv.y); ctx.rotate(sway); ctx.translate(−pv.x, −pv.y)` around the banner AND everything drawn in board px (dots, threads, live line, ghost, wipe, reveal, the squirrel / owl on the dowel may stay unrotated). Hit tests ignore it (≤ 6 px at the corners). Ignoring it changes nothing. |
| `w.reveal`, `w.picture`, `w.st`, `w.pic {x,y,rot,sx,sy,wig,alpha,glow}` | `SandArt.drawReveal(ctx, pic, st, reveal)`, then the alive transform |
| `w.bug {x, y, rot, dir, wing, state, size, sit, tail, sq}` + `_px _py _prot _pwing _psq` | the **squirrel**: translate → rotate(rot) → scale(dir, 1) → (optional) scale(1/√sq, sq) about the feet for the squash / stretch; `squirrel_jump` frame when wing > 0.5 (the jump / swing); `sit` + `tail` 0..1 = a tail flick to draw if the art allows (else ignore) |
| `w.pigeon {x, y, dir, state, seg, perch, flap, rot, wig, size}` + `_px _py _prot _pflap _pwig` | the **owl**: as before (translate → rotate → scale(dir) → flap stretch); `owl_happy` when state 'happy'; `perch` true while it sits on the top dowel (flap 0 — a perched frame could be used here); y = body centre, feet ≈ y + 0.34 size on the dowel |
| `w.hintHand {x, y, press, alpha}`, `w.canvasGlow`, `w.coco {mood, look, blink}` | as Kiki |

## 4. Layout (`setViewport` → `w.layout`; plan always `{n: 0, pot: false}`)
Bubble / HUD as Kiki. Landscape: Coco (250 px) left of the board; the board fills the band between the bubble / HUD and
`groundY − legMinLand 48` (A-frame legs), width-limited by Coco + margins, `s ≤ sMax 1.25`, centred. Portrait: Coco
bottom-left on the sidewalk, the board above his head, full width (`sideMPort` 20), placed at `portBias` 0.3 of the free band
(closer to the bubble that asks) but never higher than needed to keep a `fishLaneBandPort` 110-px pigeon lane under the
real bubble when the free band allows (iPhone 393×852: bubble bottom 201 → board top 263 CSS px, was 337). Portrait Coco is as tall as `cocoHPort` 300 while the full-width board still fits above him,
down to `cocoHPortMin` 170 on short portraits (iPhone 393×852: 164 CSS px tall, board 62 px under the bubble; iPad 820×1180:
270 CSS px). Landscape `cocoGap` 18 (was 8: his nose touched the board leg).
`layout.brush` = the chalk's home in Coco's paw (`coco.x + 0.3h, coco.y − 0.5h`; render may refine with
`docs/art/coco_hand.json`). `layout.rail {y = canvas.y − frame/2, x0, x1 (railInset 26 inside the corners)}`. `fishY` = the
pigeon lane (free band above the board — under the real DOM bubble too — when ≥ 120 / 110 px, else across the top of the
board; `layout.fishFree` is false then — kept for compatibility; the owl no longer depends on it, see Owl below). Scale on the 15 tested
viewports ≥ 0.85; the dot hit radius ≥ 40 screen px everywhere.

## 5. Motion (per 1/120 s sub-step)
- **Dot pop**: damped spring to `popT` (0 or 1), ω 22, ζ 0.55 → overshoot ≈ 1.12, settles ≈ 0.3 s; pop-out clamps at 0.
  Activation (speck → target) adds a kick of 0.35. **Jig**: spring ω 24, ζ 0.16 (a long wobble), kicked by a wrong tap
  (0.22, random sign), connect (0.14), notYet (0.1), soft (0.06); scale = pop·(1 + jig). **Glow**: 1 for `hintTime` 3 s,
  eased in ×6/s, out ×3/s.
- **Lines**: `t = t0 + (1 − t0)·easeOut2(u)`, `u += h / T`; T = `lineTime` 0.28 s (tap: t0 0, drawing: t0 `dragLineT0` 0.7 —
  the finger already drew most of it), close: 0.45 s. Done → `lineDone` + `dust`.
- **Glim the firefly** (`w.chalk`) FLIES: a 2-D damped spring to its target — thread tip (ω 80, ζ 0.9: rides the tip, lag
  ≤ ≈ 20 px at the fastest), finger (ω 30, ζ 0.95: near-critically damped, no overshoot past a finger that stops), pen star
  (ω 14, ζ 0.8), paw (ω 9, ζ 0.85).
  - **Hover** on the pen star: the target traces a figure-8 (Lissajous 1 : 2) — x = ±`glimHoverX` 6 px · sin φ, y = −4 +
    `glimHoverY` 3 px · sin 2φ, φ = 2π t / `glimHoverPeriod` 1.6 s — plus a tiny cosmetic buzz jitter (±`glimBuzz` 0.6 px,
    two incommensurate sines ≈ 23 / 29 Hz, added after the physics so it never feeds the spring).
  - **Arrival**: when a thread lands, Glim gets a kick of `glimArriveKick` 150 px/s along the thread → it overshoots the star
    by ≈ 2–6 px and settles back into the hover (ω 14 spring) in ≈ 0.4 s.
  - **Lean**: `angle` is a spring (ω 14, ζ 0.55) toward `+clamp(vx·0.0011, ±0.6)` — it banks INTO the direction of travel
    and rocks back a little past level when it stops (the old chalk stick trailed, −vx).
  - **Arcs**: whenever the target switches between Coco's paw and the star map (round start → pen star; reveal → paw) and is
    > 30 px away, Glim flies a quadratic Bézier from where it is to the LIVE target, control point above both ends: apex =
    min(y0, y1) − clamp(0.35·distance, 40, 150) px (never above y = 20), progress smoothstep over 0.45 + d/1400 s (≤ 0.85 s),
    `state 'fly'`; velocity comes from the path so the lean follows it. A line / drag that starts during an out-flight hands
    over to the spring at once.
  - `press` → 1 while drawing (×14/s).
- **Star map sway** (`w.sway`, rad): a rope pendulum (ω 4.2 ≈ 0.67 Hz, ζ 0.12, a few soft swings over ≈ 3 s), kicked when a
  thread lands toward the side it went: `swayLine` 0.004 rad peak per thread, `swayClose` 0.012 at the closing thread; clamped
  to ±`swayMax` 0.02 (≤ 6 px at the banner corners). 0 at rest.
- **Wipe** linear 0.6 s; **reveal** smoothstep 0.9 s; **lineAlpha** follows the reveal to 0.25.
- **Squirrel** (`w.bug`, rail parameter u so it follows rotations; `state 'crawl'` = on the dowel, tappable):
  - scampers in **bouts** of 1.2–2.2 s at `bugRunSpeed` 62 px/s with a **hopping gait** — y = −`bugHopH` 5 px·|sin(π·3 t)|
    (`bugHopHz` 3 bounces/s), nose up on the way up and down on the way down (±0.1 rad), a touch of stretch in the air /
    squash at each paw-fall (`sq` ±3 %) — then **sits** 0.7–1.3 s (`sit` true; settles, `tail` flicks ≈ 1.8 /s as sin⁶
    pulses). Average ≈ `bugSpeed` 40 px/s (measured 28–52 over 12 s in the test). Bout lengths from the cosmetic rng.
  - turns at the ends (`bugTurn`).
  - Tap → `fly` 1.0 s: a 0.1 s **crouch** (sq → 0.8), then a **ballistic arc** (x = drift·u linear in time, y = −4·jh·u(1 − u),
    a real parabola; drift 40 px along the dowel) with **one forward somersault** rot = dir·2π·smoothstep(u) (fastest at the
    apex), stretched at take-off; `jh` = the room under the bubble / HUD, 40–100 px (iPhone portrait 100). **No room above**
    (landscape: the bubble sits right over the banner, `vs` −1) → a **giant swing round the dowel** instead: the centre circles
    the grip point (rail + r, r = 0.6·size) once, φ = 2π·smoothstep(u) (fastest at the bottom, like a pendulum), rot = dir·φ.
    `wing` = 1 (jump frame) in the air.
  - `land` 0.3 s: a soft **squash** sq = 1 − 0.24 (1 − u)² cos 3πu (0.76 → 1.1 → 1), then it sits a moment.
- **Owl** (`w.pigeon`, `state 'fly'` = tappable). `_owlPerch(dir)` → `{u, W}`: rail u 0.08–0.92 (step 0.02, nearest
  0.72 / 0.28 on its far side first) and owl width W = `pigeonW` × 1 / 0.85 / 0.72 (smaller only where the room above the
  board is tight, iPad landscape). A spot counts only when `_owlPathOk` **simulates the whole visit with the real motion
  code** — glide in from off-screen, brake, perch, leave, and a tap mid-glide / on the perch (hop, loop, zoom off) — and no
  frame's body box (±0.46 W, −0.46 W / +0.38 W: sprite + flap stretch) covers a keep box (bubble / HUD / DOM hudKeep, + `owlKeepGap`
  8 px below), Coco's box or any dot of the round (its disc + 6 px). The round's surprise switches to the squirrel only when
  neither side has a spot (`_beginRound`, checked with the round's dots); at spawn the owl takes the side that has one. No
  spot at all (squirrel not allowed) → a straight `pass` on `_owlLane()` — a lane clear of the whole board, Coco and the keep
  boxes — or no owl. Measured: iPhone portrait / landscape, iPad landscape 4:3 / Air: owl in every pigeon round; the real
  pad-l (DOM HUD 330 px wide) ≈ half the rounds (W 86, perched in the 122 px gap between bubble and HUD); iPad portrait: the
  bubble spans the whole width right over the banner → always the squirrel. `seg`:
  - `glide` (1.4–4.5 s at ≈ 150 px/s): from off-screen at y0 = perch − 70, but never above the ceiling of its entry corridor
    (`_owlCeil`: owlKeepGap under the keep boxes it passes) — y eases out (steep first, flattening), x slows 1.2 → 0.8 × — nose
    down along the path (rot = dir·0.6·atan slope), wings held out (flap ±0.12);
  - `brake` 0.55 s: **two strong flaps** (flap = sin 4πu), body pitched up (−dir·0.3 sin πu), the last 34 px to the perch,
    a small rise and drop onto the dowel; when the corridor forced it in low (a HUD beside the perch) it **swoops up** instead
    (level for 30 %, then up onto the dowel);
  - `perch` 4.5 s (`perch` true, flap 0): a damped landing bob (5 px · e^−6t · sin 2π·2.2 t) then a 1.2 px breathing bob and a slow
    head tilt;
  - `leave`: `_owlExit` picks forward, or back the way it came when the corridor ahead hangs lower; flaps off at 3.2 Hz,
    accelerating to 180 px/s, rising ≤ 70 px but never above that corridor's ceiling (if it must go lower it drops off the
    dowel first, 0.4 s, then flies away); off-screen → a second pass after 5 s (2 passes).
  - Tap → `happy` (`_owlHappyStart` / `_stepOwlHappy`): when perched / braking first a **hop** (0.28 s, ≤ 22 px, quick wing
    flutter) — the "hoo" — then Kiki's loop-the-loop (0.8 s; radius ≤ 55 px so its top stays owlKeepGap under the keep boxes
    over the loop's span; no room → a somersault on the spot) and it zooms off along the exit corridor (rising ≤ 60 px, or
    down to the corridor first). Rotation mid-visit: the perch is re-planned; none fits → a `pass` on a clear lane, or the
    owl is gone.
- **Alive** motions: unchanged from Kiki (`../koala-city-paint/docs/MECHANICS.md`).

## 6. `OD.CONFIG` highlights (tuned)
| key | value | why |
|---|---|---|
| `dotHitR` / `hitPad` / `dragWrongR` | 52 / 14 / 34 board px | taps generous; drawings only "enter" a wrong dot on its disc (accidental wrongs 14–39 % of strokes → 0 %) |
| `penGrabR` / `dragStartPx` / `tapMovePx` | 70 / 18 / 40 screen px | start a drawing near the pen; a wobbly tap is still a tap |
| `lineTime` / `dragLineT0` / `closeTime` / `askGap` / `closeGap` | 0.28 / 0.7 / 0.45 / 0.45 / 0.7 s | snappy chalk, readable; closeGap 0.25 → 0.7 (voice pacing, playtest P2-4) |
| `touchBiasY` / `touchBiasMaxShort` | 16 / 500 CSS px | phones only, main.js; high taps: hint rounds 45 → 19 % at age 4 (playtest sim) |
| `cocoHPort` / `portBias` / `cocoGap` | 300 (≥ 170) / 0.3 / 18 | was 210 / 0.6 / 8 (visual QA P2-5, P3-1) |
| `wipeTime` / `popStagger` / `revealTime` / `aliveTime` | 0.6 / 0.09 / 0.9 / 2.4 s | |
| `chapterTimeLimit` / `shortBudget` | 78 s / [—, 34, 54, 70] | was 85 / [—, 36, 58, 76]: typical chapters in 60–100 s rose from 31–88 % to 73–97 % |
| `hintAfterMisses` / `hintCooldown` / `assistAfter` (old) | 2 / 6 s / 4 (4 from age 5) | no-progress taps: wrong, notYet, empty board, sidewalk, dragCancel, off-pen stroke; was 6 / 5 (random tapper age 4: 8.5 → 7.2 min) |
| `bugSize` / `bugMinCss` / `bugMaxK` / `bugR` | 56 px / 48 CSS px / ×2.0 / 56 px | the squirrel is ≥ 48 CSS px wide on phones (iPhone ≈ 88 logical px; main sets `world.cssScale`), its whole body kept on screen; hit radius scales with it; at night render draws a cream rim-light (rgba(255,240,210,.6) × moon) behind it (was 34 CSS / ×1.5: ≈ 28 × 20 CSS px on iPhone) |
| `owlKeepGap` / `glowMaxScale` / `glowInset` | 8 px / 1.08 / 8 px | owl body ≥ 8 px under the bubble / HUD everywhere; glow picture stays on the board |
| `idleTime` ×`idleBackoff` → `idleMax` | 12 s ×1.5 → 30 s, hint from the 2nd | |
| `surpriseTypes` / rounds | pigeon, ladybug / round 1 or 2 | one per chapter, rotating |
| `bugSpeed` (average) / `bugRunSpeed` / `bugRun` / `bugSit` | 40 / 62 px/s / 1.2–2.2 s / 0.7–1.3 s | a squirrel scampers in bouts |
| `bugHopHz` / `bugHopH` / `bugFlyTime` / `bugCrouch` / `bugJumpH` / `bugJumpMin` / `bugSwingR` / `bugLandTime` | 3 Hz / 5 px / 1.0 s / 0.1 s / 100 / 40 px / 0.6 × size / 0.3 s | jump airtime 0.9 s for ≤ 100 px ≈ cartoon g 1000 px/s² |
| `glimHoverX/Y` / `glimHoverPeriod` / `glimHoverLift` / `glimBuzz` | 6 / 3 px / 1.6 s / 4 px / 0.6 px | DESIGN brief: "≈ 6 px, 1.6 s" |
| `chalkLineOmega` / `chalkDragOmega` / `chalkDragZeta` / `chalkSwingZeta` | 80 / 30 / 0.95 / 0.55 | was 60 / 34 / 0.75 / 0.3 (stick pendulum) |
| `glimArriveKick` / `glimFlyMin–Max` / `glimArcK` (40–150 px) | 150 px/s / 0.45–0.85 s / 0.35 | |
| `swayOmega` / `swayZeta` / `swayLine` / `swayClose` / `swayMax` | 4.2 / 0.12 / 0.004 / 0.012 / 0.02 rad | very slight |
| `pigeonGlideSpeed` / `pigeonGlideDrop` / `pigeonBrakeTime` / `pigeonPerchTime` / `pigeonHopTime` / `pigeonHopH` | 150 px/s / 70 px / 0.55 s / 4.5 s / 0.28 s / 22 px | |

## 7. Content (`OD.Content`, DESIGN §5.1)
- Pictures: `parts` templates only, picked purely through `OD.Pictures` (`list('parts')`, `TEMPLATES[id].warmUp` /
  `minDots` / `outline`) — **no template id is hard-coded** in content.js, so the camp set (tent, mountain, pennant [warm-ups],
  camper, cabin, canoe, sailboat, balloon, kite, lantern, backpack, fish, pine, campfire, mug — 15 today) just works; no repeat
  inside a chapter. **Warm-up** (3 dots): a template whose 3-dot outline reads as the thing (`minDots` ≤ 3), unused first,
  never back-to-back; the warm-up-only shapes (`warmUp: true`) are kept out of the other rounds while ≥ 4 others exist.
  **`maxDots(id)`** = the largest n (≤ 12, ≤ the outline's vertices) for which every n from 3 up keeps the simplified dots
  ≥ 96 px apart in a simple polygon (cached per outline) — an outline with two close vertices just caps that template
  (camp set: 10–12 each). Other rounds: across
  the session the unused ones first, **readable first** (templates with `minDots ≤ N`, then
  `≤ N + 1`). Outline dots = `OD.Pictures.simplify(outline, N)` rotated so dot 0 is the top-most-left (min x + y). Fallback
  when a template has no outline: convex hull of the parts' bbox corners resampled to 10 vertices ≥ 96 px apart; local
  Visvalingam copy when `simplify` is missing.
- **Dots N** (warm-up round 0 = 3): seq count 3: 3–4 · 4: 4–5 · 5: 6, 8, 10 by round (1–10) · 6: 6–10 (may start higher, ≤ 12) ·
  7: 5–7 (≤ 20); seq letters ≤ 5: 5–7 from A · 6: 6–8 · 7: 5–7 (any run without capital I; VI alphabet without diacritic letters).
  Pick: 3: 3–4 · 4: 4–5 · 5: 5–6 · 6: 5–6 (was 6–7: half the age-6 chapters were cut) · 7: 5–6, rounds 1–2 at the low end,
  round 3 anywhere (a ramp). `short` → the low end.
- **Odd / even**: the same parity is asked twice in a row at most once per round (never three in a row).
- **Animals** = `OD.OASIS_ANIMALS` (bear, owl, deer, squirrel, rabbit, frog, duck, bird); `OD.ANIMAL_WORDS` (initial topic) EN
  bear / owl / deer …, VI gấu / cú / nai / sóc / thỏ / ếch / vịt / chim (initials B O D S R F D B / G C N S T E V C); missing camp
  animals are appended to i18n's `OD.WORDS` (never replacing an entry). Talk "How many…?" keeps the `balloon` spot (balloons
  are a camp picture too).
- **Pick steps**: decoys age 3: 1, 4: 2, 5+: 2–3 (size: always 1 of the other size); exactly one right dot per step (checked by
  `answers()` — and independently in the tests); no value twice in a step; no value asked twice in a row; colour-blind rule
  below 5 per step (no blue+purple, red+green, yellow+orange, green+orange, no pink); age-5+ shapes are coloured ("the RED
  STAR") with one same-shape and one same-colour decoy when possible; animals ≤ 4 never bird + duck together; lower never
  i / l; no capital I shown anywhere.
- **Decoy geometry**: inside [48, 552] × [48, 352], ≥ 100 px from every outline dot and each other, ≥ 40 px from every outline
  segment, **≥ 72 px from its own step's line** (a straight stroke never grazes it), preferably 110–220 px from the target
  (relaxed band: 1–2 % of steps at age 4, 10–15 % at 5+ with 3 decoys; the segment rule was never relaxed in 22 000 rounds).
- `validate(round)` re-checks all of it; `makeRound` retries (≤ 40) — 0 invalid in `content_stats.js` (22 000 rounds) and in
  the unit test (5 280 rounds × independent checks). ≈ 0.5 ms per pick round, 0.1 ms per seq round.

## 8. Events (with screen `x, y` where an effect goes)
`session {levels}`, `level {level, topic, weather}`, `round {round, topic, surprise, templateId, name, alive, mode, dots, steps,
short}`, `wipe {x, y, T}`, `dotPop {dot, role, order?, x, y}`, `ask {promptKey, params, mode, step, steps, first, follow, round,
nameKind, nameValue, target, x, y}`, `connect {dot, label, nameKind, nameValue, n, total, step, mode, byDrag, last, x, y}`,
`stepDone {step, steps, last}`, `lineDone {a, b, close, x, y}`, `dust {x, y, n, kind}`, `wrong {kind 'dot', dot, label, got
{nameKind, nameValue, …}, want {nameKind, nameValue, dot}, streak, misses, byDrag, x, y}`, `notYet {dot, want, x, y}`,
`already {dot, pen, x, y}`, `dragStart {from, x, y}`, `dragCancel {x, y}`, `soft {kind, dot, offPen, x, y}`, `close {from, x, y, tx,
ty, T}`, `reveal {name, templateId, x, y, T}`, `alive {kind, name, x, y}`, `puff`, `hop`, `sparkles`, `roundDone {round,
stars, misses}`, `hint {target 'dot', dot, x, y, want, idle?}`, `assist {dot, x, y, tx, ty}`, `idle {n, promptKey, params,
…}`, `pokeCoco {…prompt, x, y}`, `pigeon`, `pigeonTap`, `ladybug {x, y, dir}`, `bugTap {x, y, taps}`, `bugTurn`, `talk`,
`talkAsk`, `talkResult`, `levelDone`, `sessionDone {stars, pictures, gallery [{picId, templateId, name, alive, stars}]}`.
Stars per round 3 / 2 / 1 for 0 / 1 / ≥ 2 misses (`wrong` only); a right Talk answer +1.

## 9. `OD.Weather` (DESIGN §0 camp moods, §5.3)
Skies (`ambient.skyTop / skyBottom`) per DESIGN §0: morning `#CFE8EE → #FFF1D9`, noon `#86C9EC → #DDF2FA`, sunset
`#F3A27E → #FFE0AE` (+ lilac), night `#1D2550 → #3E4A7C`. Only the existing `particles/*.svg` sprites (`Weather.SPRITES`
unchanged; `petal` is no longer emitted). Ambient (back layer, area-scaled, ≤ 64 ambient / 120 total):
- **morning** — mist motes (`mote`, 14): Brownian drift + a 6–14 px/s valley breeze to the right, barely rising, fade in/out.
- **noon** — sun glints (`sparkle`, 8) + **seed fluff** (`kind 'fluff'`, sprite `mote`, 7, 11–17 px): carried by the gusty
  breeze (lags it, ×0.8/s), ±8–16 px slow thermal bob (0.12–0.25 Hz), a tiny net sink, slow spin, 9–15 s lives.
- **sunset** — leaves (9, falling at terminal speed, see-sawing in the wind) + **embers** (`kind 'ember'`, sprite `dot`, tinted
  `#FFB14E / #FFCF6A / #FF8F3C` — render tints `dot`): 6, 3.5–6.5 px, rising from the campfire at 46–80 px/s, slowing as they
  cool (drag 0.45^t), wobbling in the warm air, shrinking, flickering 5–9 Hz, 1.4–2.6 s — low (< 200 px above the fire).
- **night** — star twinkles (8) + fireflies (10, low over the meadow, glowing on and off) + 3 embers.
- **`setCampfire(x, y)`** (screen px; null → default 0.82 W, groundY − 40): the lead can pass the env art's fire point; it is
  scaled on `resize`.
- `addDust(x, y, n)` → `burst kind 'dust'` = a **gold-cream star-sparkle puff**: every 3rd particle sprite `sparkle`, the rest
  `dust` (the soft cream sparkle), `p.color` a gold-cream hint (`#FFE8A8 / #FFF4D6 / #FFD978`, render may ignore it), front
  layer, 9–16 px, a soft pop out (50–120 px/s, air drag 0.04^t), then floating UP ≈ 14 px/s while twinkling (size ×0.8–1.0 at
  7–11 Hz) and spinning, alpha ≤ 0.9, gone in 0.7–0.9 s. Counts toward the 120-particle cap.

## 10. Playtest — `node tests/sim/hs_playtest.js --n 40 --jobs 4 --tag camp` (1 820 sessions, 0 failed, 57 s; camp pictures + new motion)
Models: typical (age-tuned listen / think / tap times, 18–42 % drawings), drawer (≈ 95 % drawings, chains seq dots, wobbly
strokes, lifts early 10–20 %), slow3 (a slow 3-year-old's tempo at any age), perfect, tapper (random taps anywhere), spammer
(3–4 taps/s on dots), bot1 / 0.8 / 0.5 (OD.Bot, 30 % drawings), absent. Chapter time excludes Talk time. The sim also checks
every new field (`sway` ≤ swayMax, squirrel `sq`, owl `flap`) for NaN.

| model | age | session min (p90) | chapter s mean (in 60–100 s %) | round s (p90) | stars 3/2/1 % | drawn % · dragCancel/round · accidental % | hint rounds % |
|---|---|---|---|---|---|---|---|
| typical | 3 | 6.3 (6.5) | 86.2 (96) | 20.6 (27.0) | 50/30/21 | 17 · 0.07 · 0 | 22 |
| typical | 4 | 6.5 (6.7) | 89.0 (90) | 21.7 (29.1) | 60/27/13 | 35 · 0.09 · 0 | 13 |
| typical | 5 | 6.5 (6.8) | 89.8 (77) | 22.1 (30.0) | 63/26/11 | 40 · 0.08 · 0 | 8 |
| typical | 6 | 6.8 (7.1) | 94.3 (81) | 23.1 (30.7) | 65/25/10 | 36 · 0.10 · 0 | 8 |
| typical | 7 | 7.0 (7.3) | 96.5 (76) | 23.3 (30.1) | 67/26/7 | 35 · 0.08 · 0 | 5 |
| drawer | 3–7 | 6.0–7.0 (≤ 7.3) | 83–97 (64–86) | 21–24 (≤ 31) | 50–70 / 24–34 / 6–16 | 94–96 · 0.24–0.67 · 0 | 9–36 |
| slow3 | 3 | 7.3 (7.9) | 99 (57; 89 % cut to 3 rounds) | 30.7 (44.3) | 41/27/32 | 11 · 0.12 · 0 | 36 |
| slow3 | 4–7 | 8.5–10.3 (≤ 11.2) | 117–145 | 37–47 (≤ 70) | 24–30 % 3★ | 10–16 | 46–53 |
| perfect | 3–7 | 4.4–6.0 | 61–86 | 14.1–20.3 | 100/0/0 | — | 0 |
| spammer | 3–7 | 5.9–6.8 (≤ 7.4) | 80–94 | 19–26 | 3–26 % 3★ | — | 70–95 (assist 0.35–1.3 / round) |
| tapper | 3–7 | 6.4–8.8 (≤ 9.2) | 89–124 | 28–40 | — | — | 99–100 (assist 1.6–2.9 / round) |
| bot1 / 0.8 / 0.5 | 3–7 | 3.1–3.7 / 3.3–4.1 / 3.9–5.0 | 41–69 | 9–16 | 100 / 46–61 / 12–23 % 3★ | 29–38 % drawn | 0 / 8–16 / 47–59 |

- **Every round completable**: 100 % of sessions finish for every engaged model × age 3–7; **0 NaN, 0 stuck states, 0 Glim
  off-screen, 0 second-miss-without-hint**; no round > 120 s in any model (max 110 s: slow3 at age 5–7).
- **Age 4 session ≤ 8 min**: typical 6.5 (p90 6.7), drawer 6.3 (6.7), spammer 6.6 (6.8), tapper 7.3 (7.6) min. Only slow3 —
  a 3-year-old's tempo on age-4+ content — goes past 8 min (8.5, p90 9.2 at age 4), as it did in Tobi's game.
- absent: idle nudges at 15.2 · 33.2 · 60.2 · 90.2 · 120.2 · 150.2 s (12 → 18 → 27 → 30 s after the first ask), nothing breaks.
- `node tests/sim/determinism.js`: all 35 age × model sessions identical across 1/30, 1/60, 1/120 s frames (the squirrel's
  bout lengths come from the seeded cosmetic rng, so they replay too). `node tests/sim/content_stats.js`: all rounds valid
  (0 invalid across ages × topics; decoy band relaxed ≈ 9–11 % at 5+ with 3 decoys, the segment rule never).
- Earlier changes kept from Tobi's playtest: `dragWrongR` 34 + decoys ≥ 72 px from their own line (accidental drag wrongs
  14–39 % → 0 %); pick dot ramp + age-7 pick band 5–6 + `chapterTimeLimit` 78 s; readable-first template choice (`minDots`).
