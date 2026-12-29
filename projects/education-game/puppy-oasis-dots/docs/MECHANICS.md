# Coco's Oasis Dots — Mechanics (`OD.CONFIG`, phases, motion, render contract, events, playtest)

Owner: mechanics engineer. Code: `game/js/{rng,content,world,weather,bot}.js`. Contract: `docs/DESIGN.md` §00 (overrides
everything), §0, §2, §5.1–5.4. Theme mapping (internal ids kept): `w.chalk` = **Zip the dragonfly** (the pen), `w.bug` = the
**jerboa** on the tile wall's top rail (events `ladybug`, `bugTap`, `bugTurn`), `w.pigeon` = the **hoopoe** (events `pigeon`,
`pigeonTap`), the board = the **tile wall** in its sandstone frame (it does not swing), chalk lines = water streams, `dust` =
droplet sparkles, the wipe = the **ripple rinse**. (Below, "Glim", "star", "thread", "squirrel", "owl", "dowel" are the fork's
words for Zip, pebble, stream, jerboa, hoopoe, rail.)
Tests: `node tests/unit/run.js` (32 tests, ≈ 30 s: ≈ 5 300 generated rounds re-checked independently, rounds played through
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
`chalk.state` also `'home'` (in Coco's paw) and **`'fly'`** (Zip darting between the paw and the tile wall — render draws
it at `w.chalk` like any non-home state); chalk fields `hop` (side hop 0..1) and `dart` (speed 0..1); **`w.sway` / `w._psway`** +
`w.swayPivot()` (kept, amplitude ≤ 0.002 rad: the tile wall does not swing);
jerboa fields `sit`, `tail`, `look`, `heading`, `hh`, `sq` / `_psq`, `jh`; hoopoe fields `seg`, `perch`, `flare`; extra fields `w.ghost`, `w.retract`, `layout.rail`, `w.brush` (= chalk); extra
events `wipe`, `bugTurn`, `sparkles`; `dust.kind` ('line'|'close'|'reveal'|'decoy' — decoys puff away as chalk dust);
pick-mode ask gap (not interactive); seq out-of-order = `wrong`; `notYet` only for pick-mode specks; drag forgiveness
(`dragWrongR`); tap tolerance 40 px; pick-mode dot counts at the low end of the DESIGN bands (§6).

### States and phases
`menu → intro (2.5 s, chapter banner) → round [enter → draw → close → reveal → alive] → roundDone (clear 0.4 s) → … →
talk → levelDone (1.8 s) → … → sessionDone`.
- **enter**: if the board still holds the last outline (`w.ghost`), the ripple rinse washes it (`w.wipe` 0 → 1 over `wipeTime` 0.6 s,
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
- A chapter is 4 rounds; when ≥ 3 rounds are done and it ran > `chapterTimeLimit` 75 s it goes to Talk time early. A round
  that starts after `shortBudget` [—, 34, 54, 70] s into the chapter is `short` (content: the low end of the dot band).

## 3. Render contract (what render.js reads)
| field | meaning |
|---|---|
| `layout.canvas {x,y,w,h,s}`, `layout.frame`, `layout.groundY` | board inner box, frame width, legs end |
| `w.dots[i]` `{x, y, label, state, pop, jig, glow, alpha}` + `_ppop _pjig _palpha` | draw when pop > 0.001 at scale pop·(1 + jig); `state` picks the look (future speck, active, decoy, done, pen, gone = popping out) |
| `w.lines[i]` `{a, b, t, _pt, seed, kind}` | chalk line from dot a toward dot b, `t` drawn; alpha `w.lineAlpha` |
| `w.drag {from, x, y}` / `w.retract {from, x, y, t}` | live line from the pen dot to the finger / shrinking back (t 1 → 0) |
| `w.ghost [{x0,y0,x1,y1,seed}]`, `w.wipe` | last outline at 0.25 alpha; the sponge band at `wipe` (0 < wipe < 1), ghost right of the band only |
| `w.chalk {x, y, angle, press, state, hop, dart}` + `_px _py _pangle _ppress` | **Zip**: `SandArt.drawChalk(ctx, x, y, angle, {press, time})` with its HEAD at (x, y) — the hover figure-8, the side hop and the dart lift are already in x, y and the hover rock / hop lean in `angle` (render adds nothing); `angle` = bank into the travel (+ clockwise, ≤ 0.45 rad); optional: `hop` 0..1 (mid side hop: a quick wing flick), `dart` 0..1 (speed / 1500 px/s: wing blur / a touch of body stretch along `angle`); `state` 'rest' / 'line' (darting with the stream; the stream tip is under / just behind the head, ≤ 9 px) / 'drag' / 'fly' (dart to / from the paw) / 'home' (paw grip, render's grip table) |
| `w.sway` + `w._psway`, `w.swayPivot()` → `{x, y}` | **optional, ≈ 0**: \|sway\| ≤ `swayMax` 0.002 rad (≤ 0.6 px at the wall's corners) — a tile wall does not swing; render may ignore it. |
| `w.reveal`, `w.picture`, `w.st`, `w.pic {x,y,rot,sx,sy,wig,alpha,glow}` | `SandArt.drawReveal(ctx, pic, st, reveal)`, then the alive transform |
| `w.bug {x, y, rot, dir, wing, state, size, sit, tail, look, sq}` + `_px _py _prot _pwing _psq` | the **jerboa**: translate → rotate(rot) → scale(dir, 1) → **scale(1/√sq, sq) about the feet (y + ≈ 0.4 size) — please draw it now: the hops' landing squash (sq ≈ 0.82) and take-off stretch (≈ 1.08) are the gait**; `jerboa_jump` frame when wing > 0.5 (the boing hop / swing); `dir` flips during a long pause (a glance back) — draw it as is; `look` −1..1 = an optional head turn while `sit`; `tail` 0..1 = a tail flick if the art allows |
| `w.pigeon {x, y, dir, state, seg, perch, flap, flare, rot, wig, size}` + `_px _py _prot _pflap _pwig` | the **hoopoe**: as before (translate → rotate → scale(dir) → flap stretch); `hoopoe_happy` when state 'happy'; `perch` true while it sits on the top rail (flap 0); `flare` 0..1 in the brake = wings spread wide + nose-up (flap held at +0.9: a spread-wing pose or a stronger flap stretch reads best); y = body centre, feet ≈ y + 0.34 size on the rail |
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
- **Zip the dragonfly** (`w.chalk`) DARTS (DESIGN §00): quick, nearly straight dashes with a fast start and a brake, then a
  hover.
  - **Stream dart** (state 'line'): the stream grows `t = t0 + (1 − t0)·(1 − (1 − u)^zipLineEase 3)`, u over `lineTime` 0.28 s (tap,
    t0 0; drawing, t0 0.7 — same totals as before: 66 % of the stream in the first 30 % of the time) and Zip's **head is the
    stream tip** (kinematic, no lag), lifted screen-up by `min(zipLineLiftMax 8 px, zipLineLift 0.05 × length)·sin(π·e)` (a
    slight lift arc, e = the dart's progress 0..1); where Zip was when it started (a hover, the finger) fades out as (1 − u)².
    The stream therefore always grows **behind** Zip.
  - **Brake + overshoot**: when the stream lands Zip gets the velocity that makes the hover spring (ω 14, ζ 0.8) overshoot
    the pebble by `zipOvershoot` 5 px along the stream (`kickFor`), then it settles into the hover in ≈ 0.4 s (measured 1.5–14 px).
  - **Paw ↔ wall dart** (state 'fly', round start → pen pebble, reveal → paw): a straight line from where Zip is to the LIVE
    target with a lift `clamp(zipDartLiftK 0.08 × distance, 24, 48) px · sin(π s)` (never above y = 20), s = 1 − (1 − u)³,
    time 0.45 + d/1400 s (≤ 0.85 s — as the old arc), then the same 5-px overshoot on the paw / pebble spring. A line / drag
    that starts mid-dart hands over at once.
  - **Hover** on the pen pebble: a figure-8 (Lissajous 1 : 2) — x = ±`glimHoverX` 3.5 px · sin φ, y = −`glimHoverLift` 4 +
    `glimHoverY` 2.5 px · sin 2φ, φ = 2π t / 1.6 s, via the rest spring (ω 14, ζ 0.8) — plus a slight **rock** of the body
    (`zipHoverTilt` 0.06 rad · cos φ on the angle target) and a tiny buzz jitter (±`glimBuzz` 0.4 px, ≈ 23 / 29 Hz, cosmetic).
  - **Side hop** while waiting: every `zipHopEvery` 2.5–4 s (the wait comes from a hash of the hop count — no rng draw, so the
    content / event stream is unchanged and replays at any frame rate) Zip darts to the other side of its hover (offset ±
    `zipHopX` 4 px, s = 1 − (1 − v)³ over `zipHopTime` 0.22 s, a `zipHopLift` 3 px bump, leaning `zipHopTilt` 0.14 rad into it);
    cosmetic (added after the physics, like the buzz); it eases back to 0 (×12/s) when a stream / drag starts; `chalk.hop` 0..1.
  - Drag: a 2-D spring to the finger (ω 30, ζ 0.95); paw: (ω 9, ζ 0.85). **Lean**: `angle` spring (ω 14, ζ 0.55) toward
    `clamp(vx·0.0011, ±chalkTiltMax 0.45)` (+ the hover rock / hop lean) — banks into the dart, rocks back a little when it stops.
    `press` → 1 while drawing (×14/s); `dart` = speed / 1500 px/s (0..1).
- **Tile wall sway** (`w.sway`, rad): kept as a field, but a tile wall does not swing — the same pendulum (ω 4.2, ζ 0.12) with
  `swayLine` 0.0004 / `swayClose` 0.0012 rad kicks, clamped to ±`swayMax` 0.002 (≤ 0.6 px at the corners). 0 at rest.
- **Ripple rinse** (`w.wipe`) linear 0.6 s (same timing field as the old sponge wipe); **reveal** smoothstep 0.9 s; **lineAlpha** follows the reveal to 0.25.
- **Jerboa** (`w.bug`, rail parameter u so it follows rotations; `state 'crawl'` = on the rail, tappable):
  - **hops** in bouts of `bugBout` 2–5 small **ballistic hops**: each `bugHopTime` 0.34 s in the air, x linear in time
    (`bugHopDx` 26 px per hop), y = −4·hh·τ(1 − τ) (a real parabola, hh = `bugHopH` 14 px — lower, ≥ 4 px, only where the
    bubble / HUD hangs right over the rail; g = 8·hh/T² ≈ 970 px/s²), nose up on the way up and down on the way down
    (±0.22 rad), stretched at take-off / before touch-down (sq ≤ 1.08); then `bugHopContact` 0.08 s on the paws with a
    **landing squash** sq = 1 − `bugHopSq` 0.18·sin(πc) that springs back into the next hop (≈ `bugHopHz` 2.4 hops/s).
  - **pauses** `bugSit` 0.7–1.4 s (`sit` true) to **look around**: `look` = sin(2π·0.9 t) head turn, the tail flicks (≈ 1.8 /s,
    sin⁶ pulses) and in a pause ≥ `bugLookBack` 0.9 s it **glances back** (faces the other way, `dir` = −`heading`, for the
    middle third of the pause). Average ≈ `bugSpeed` 37 px/s (measured 26–52 over 12 s in the test). Bout / pause lengths
    from the cosmetic rng.
  - turns at the ends (`bugTurn`).
  - Tap → `fly` 1.0 s, the **boing hop**: a 0.12 s deep **crouch** (sq → 0.75), then a **ballistic arc** (x = drift·u linear in time, y = −4·jh·u(1 − u),
    a real parabola; drift 40 px along the rail) with **one forward somersault** rot = dir·2π·smoothstep(u) (fastest at the
    apex), sprung at take-off (sq 1.2); `jh` = the room under the bubble / HUD, 40–100 px (iPhone portrait 100). **No room above**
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
  - `brake` 0.55 s, the **flare**: for the first `pigeonFlare` 55 % the wings sweep up and stay spread (flap → +0.9, `flare` → 1)
    with the body pitched nose-up (−dir·0.45) — air-braking — then one strong settling down-stroke (flap = 0.9 cos 2πv·(1 − v))
    as the pitch eases out, the last 34 px to the perch, a small rise and drop onto the rail; when the corridor forced it in low (a HUD beside the perch) it **swoops up** instead
    (level for 30 %, then up onto the dowel);
  - `perch` 4.5 s (`perch` true, flap 0): the small landing bounce (5 px · e^−6t · sin 2π·2.2 t: legs give, a little rebound) then a 1.2 px breathing bob and a slow
    head tilt;
  - `leave`: `_owlExit` picks forward, or back the way it came when the corridor ahead hangs lower; flaps off at 3.2 Hz,
    accelerating to 180 px/s, rising ≤ 70 px but never above that corridor's ceiling (if it must go lower it drops off the
    dowel first, 0.4 s, then flies away); off-screen → a second pass after 5 s (2 passes).
  - Tap → `happy` (`_owlHappyStart` / `_stepOwlHappy`): when perched / braking first a **hop** (0.28 s, ≤ 22 px, quick wing
    flutter) — the "hoo" — then Kiki's loop-the-loop (0.8 s; radius ≤ 55 px so its top stays owlKeepGap under the keep boxes
    over the loop's span; no room → a somersault on the spot) and it zooms off along the exit corridor (rising ≤ 60 px, or
    down to the corridor first). **Safe after-tap plan** (`_owlHappyStart` → `_owlHappyPlan` + `_owlHappyClear`): a tap can come at
    any moment of the glide, so the chosen plan's whole flight (hop, loop, zoom) is simulated with the real step code and
    must not cover a dot / Coco / a keep box on screen; else the next variant is tried — a somersault on the spot, no loop,
    away the other way without / with the loop — and with none clear, no loop forward (fixes iPhone SE landscape, seed 3:
    the zoom dropped onto the 4-dot carpet's first pebble). Rotation mid-visit: the perch is re-planned; none fits → a `pass` on a clear lane, or the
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
| `chapterTimeLimit` / `shortBudget` | 75 s (was 78; playtest 2026-12-29: typical age-6 chapters in band 73 → 84 %) / [—, 34, 54, 70] | was 85 / [—, 36, 58, 76]: typical chapters in 60–100 s rose from 31–88 % to 73–97 % |
| `hintAfterMisses` / `hintCooldown` / `assistAfter` (old) | 2 / 6 s / 4 (4 from age 5) | no-progress taps: wrong, notYet, empty board, sidewalk, dragCancel, off-pen stroke; was 6 / 5 (random tapper age 4: 8.5 → 7.2 min) |
| `bugSize` / `bugMinCss` / `bugMaxK` / `bugR` | 60 px / 60 CSS px / ×2.0 / 56 px (was 56 / 48: visual QA 2026-12-29 — the sandy jerboa blended into the rail) | the jerboa is ≥ 60 CSS px wide on phones (iPhone ≈ 88 logical px; main sets `world.cssScale`), its whole body kept on screen; hit radius scales with it; at night render draws a cream rim-light (rgba(255,240,210,.6) × moon) behind it (was 34 CSS / ×1.5: ≈ 28 × 20 CSS px on iPhone) |
| `owlKeepGap` / `glowMaxScale` / `glowInset` | 8 px / 1.08 / 8 px | owl body ≥ 8 px under the bubble / HUD everywhere; glow picture stays on the board |
| `idleTime` ×`idleBackoff` → `idleMax` | 12 s ×1.5 → 30 s, hint from the 2nd | |
| `surpriseTypes` / rounds | pigeon, ladybug / round 1 or 2 | one per chapter, rotating |
| `bugSpeed` (average) / `bugHopTime` / `bugHopContact` / `bugHopDx` / `bugHopH` / `bugBout` / `bugSit` | 37 px/s / 0.34 s / 0.08 s / 26 px / 14 px / 2–5 hops / 0.7–1.4 s | a jerboa hops in bouts (was a squirrel scampering at 62 px/s) |
| `bugHopHz` (derived) / `bugHopSq` / `bugLookBack` | 2.38 hops/s / 0.18 / 0.9 s | landing squash; pauses this long glance back |
| `bugFlyTime` / `bugCrouch` / `bugJumpH` / `bugJumpMin` / `bugSwingR` / `bugLandTime` | 1.0 s / 0.12 s / 100 / 40 px / 0.6 × size / 0.3 s | boing airtime 0.88 s for ≤ 100 px ≈ cartoon g 1000 px/s² |
| `glimHoverX/Y` / `glimHoverPeriod` / `glimHoverLift` / `glimBuzz` / `zipHoverTilt` | 3.5 / 2.5 px / 1.6 s / 4 px / 0.4 px / 0.06 rad | DESIGN §00: ± 3–4 px figure-8, slight tilt (was 6 / 3 / 0.6, no tilt) |
| `zipHopX` / `zipHopEvery` / `zipHopTime` / `zipHopLift` / `zipHopTilt` | 4 px / 2.5–4 s / 0.22 s / 3 px / 0.14 rad | the waiting side hop |
| `zipLineEase` / `zipLineLift` / `zipLineLiftMax` / `zipOvershoot` | 3 / 0.05 × length / 8 px / 5 px | the stream dart (was easeOut² + a ω 80 spring lagging the tip ≤ 20 px, kick 150 px/s) |
| `glimFlyMin–Max` / `glimFlyPerPx` / `zipDartLiftK` (24–48 px) | 0.45–0.85 s / 1/1400 / 0.08 | the paw ↔ wall dart: same times as the old Bézier arc (apex 40–150 px) |
| `chalkDragOmega` / `chalkDragZeta` / `chalkSwingZeta` / `chalkTiltMax` | 30 / 0.95 / 0.55 / 0.45 rad | was tilt ≤ 0.6 (`chalkLineOmega` 80 kept, unused) |
| `swayOmega` / `swayZeta` / `swayLine` / `swayClose` / `swayMax` | 4.2 / 0.12 / 0.0004 / 0.0012 / 0.002 rad | ≈ 0: a tile wall does not swing (was 0.004 / 0.012 / 0.02) |
| `pigeonGlideSpeed` / `pigeonGlideDrop` / `pigeonBrakeTime` / `pigeonFlare` / `pigeonPerchTime` / `pigeonHopTime` / `pigeonHopH` | 150 px/s / 70 px / 0.55 s / 0.55 / 4.5 s / 0.28 s / 22 px | the hoopoe flares to perch |

## 7. Content (`OD.Content`, DESIGN §5.1)
- Pictures: `parts` templates only, picked purely through `OD.Pictures` (`list('parts')`, `TEMPLATES[id].warmUp` /
  `minDots` / `outline`) — **no template id is hard-coded** in content.js, so the oasis set (tent, pyramid, pennant, watermelon
  [warm-ups], jeep, well, canoe, sailboat, balloon, kite, lantern, cactus, fish, palm, campfire, jug — 16 today) just works; no repeat
  inside a chapter. **Warm-up** (3 dots): a template whose 3-dot outline reads as the thing (`minDots` ≤ 3), unused first,
  never back-to-back; the warm-up-only shapes (`warmUp: true`) are kept out of the other rounds while ≥ 4 others exist.
  **`maxDots(id)`** = the largest n (≤ 12, ≤ the outline's vertices) for which every n from 3 up keeps the simplified dots
  ≥ 96 px apart in a simple polygon (cached per outline) — an outline with two close vertices just caps that template
  (oasis set: 8–12 each). Other rounds: across
  the session the unused ones first, **readable first** (templates with `minDots ≤ N`, then
  `≤ N + 1`). Outline dots = `OD.Pictures.simplify(outline, N)` rotated so dot 0 is the top-most-left (min x + y). Fallback
  when a template has no outline: convex hull of the parts' bbox corners resampled to 10 vertices ≥ 96 px apart; local
  Visvalingam copy when `simplify` is missing.
- **Dots N** (warm-up round 0 = 3): seq count 3: 3–4 · 4: 4–5 · 5: 6, 8, 10 by round (1–10) · 6: 6–10 (may start higher, ≤ 12) ·
  7: 5–7 (≤ 20); seq letters ≤ 5: 5–7 from A · 6: 6–8 · 7: 5–7 (any run without capital I; VI alphabet without diacritic letters).
  Pick: 3: 3–4 · 4: 4–5 · 5: 5–6 · 6: 5–6 (was 6–7: half the age-6 chapters were cut) · 7: 5–6, rounds 1–2 at the low end,
  round 3 anywhere (a ramp). `short` → the low end.
- **Odd / even**: the same parity is asked twice in a row at most once per round (never three in a row).
- **Animals** = `OD.OASIS_ANIMALS` (camel, fennec, lizard, tortoise, meerkat, frog, duck, bird — set by content.js, DESIGN §00);
  `OD.ANIMAL_WORDS` (initial topic) EN camel / fennec fox / lizard / tortoise / meerkat / frog / duck / bird, VI lạc đà / cáo sa
  mạc / thằn lằn / rùa / cầy meerkat / ếch / vịt / chim (= i18n `WORD_LIST`). Initials EN C F L T M F D B, VI L C T R C **Ê** V C —
  `firstLetter` keeps the Vietnamese letter marks (ê ô ơ ư ă â) and drops the tones, so ếch → Ê as i18n says (it was E). Shared
  initials (fennec / frog F; cáo / cầy / chim C) are fine: a step asks ONE animal and its decoy letters exclude that initial.
  Missing animals are appended to i18n's `OD.WORDS` (never replacing an entry). Talk "How many…?" keeps the `balloon` spot.
- **Readable small rounds (ages 3–4, 3–4 dots)**: with the oasis `minDots` (cactus / palm / jug 6) only `kite` is a
  non-warm-up template that reads at ≤ 4 dots, so round 1 at ages 3–4 is the kite in ≈ every chapter (content_stats "kite 25 %"),
  then any unused template. Readability would improve if pictures.js gave one or two more non-warm-up templates `minDots` 4.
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

## 10a. Oasis re-tune check (2026-12-29) — `node tests/sim/hs_playtest.js --n 8 --jobs 4 --tag oasis`
380 sessions, 0 failed, 0 NaN / stuck / off-screen / 2nd-miss-without-hint (Zip dart, jerboa hops, hoopoe flare, oasis
pictures + animals); typical age 4 chapters 78–95 s; `determinism.js` all 35 identical; `content_stats.js` all rounds valid.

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

## Tuning pass 2026-12-29 (oasis QA)
- `chapterTimeLimit` 78 → 75 (skill rule; typical chapters in 60–100 s: age 4 88 → 89 %, 6: 73 → 84 %).
- `assistAfterOld` 4 → 3 (random tapper at ages 5–7: 8.5–8.9 → 7.6–7.9 min sessions).
- `bugSize` / `bugMinCss` 56 / 48 → 60 / 60 (72 would reach the bubble on iPhone landscape) (jerboa readable on the sandstone rail).
- Pictures readable at 4 dots (non-warm-up): kite, canoe, sailboat, hat, carpet — the kite no longer dominates round 2 at ages 3–4.
