# Bon's Treasure Trails — Mechanics (events, render contract, `DT.CONFIG`, layout, trace, motion, playtest tuning)

Owner: mechanics engineer. Code: `game/js/{rng,trace,content,world,bot}.js`. Contract: `docs/DESIGN.md` §2, §5.1–5.6. Baseline: Mochi's
Icing Bakery (`../panda-bakery-icing/docs/MECHANICS.md`) — fixed 1/120 s sub-steps, `_p*` twins, determinism, the forward-only
anchored tracker, hints / idle / assist / magic, Talk time, the 75 s chapter limit, one surprise round per chapter, stars 3/2/1.
**New: there is no pick step — the child chooses by tracing** (1–4 paths on the bed at once).
**Treasure Trails (DESIGN §0): Bon rides the finger (§14) and every round ends with his loop-the-loop.** Internal names are kept
(bed = treasure map, water = sparkle trail, drop = the gold spark, planted = lanterns, butterfly = seagull, mole = crab, `splash` = the
loop's firework).

Tests: `node tests/unit/run.js` (32 tests, ≈ 45 s; `node tests/unit/run.js <name part>` runs a subset): every trace spec at every age
tolerance, ≥ 5 000 generated rounds re-checked independently, every distinct path spec of every topic / age (> 500) followed at all
4 tolerances (+ wobble), 15 viewports × mole × keep box, 20 full bot sessions, choose-by-tracing, taps, help, stars, rewards, plant,
loop-the-loop, Bon's flight (ride / hover / home, poke only perched, rotation snap, on screen in 720×1556 + 1556×720 bot sessions,
flight determinism), motion, rotation, idle, surprises, chapter limit, determinism (replays at 1/30, 1/60, 1/120 s), hooks, bot.
Sims (report-only, `tests/sim/`): `node tests/sim/hs_playtest.js [--n 14] [--ages 3,4] [--models typical,wobbly,…] [--jobs 2]
[--config '{…}'] [--tag x]` (→ `tests/sim/out/hs_<tag>.md`), `node tests/sim/determinism.js` (35 age × model sessions replayed),
`node tests/sim/content_stats.js [chapters]`. `hs_browser*.js` / `hs_voice_*.js` / `voice_*.js` drive the real page in Playwright
(`?bot=1`) once render / main are integrated (event names updated; not run by me).

## 1. Events (`world.drainEvents()` every frame; `x, y` = logical SCREEN px where an effect / sound can go)

Never a mistake: `nameTap`, `offTap`, `offPath`, `soft`. Stars count `wrong` only (3 / 2 / 1 for 0 / 1 / ≥ 2 per round); a right
Talk answer is +1.

| event | when | payload | voice / audio hint |
|---|---|---|---|
| `session` | `newSession()` | `{levels: [4 topics]}` | |
| `level` | a chapter starts (intro 2.5 s) | `{level, topic, weather}` (weather = level % 4: morning, noon, sunset, night) | `topic.*`, `weather.<i>`; `Weather.setWeather` |
| `round` | a bed starts | `{round, topic, surprise: null\|'butterfly'\|'mole', steps (2), n: [paths per step]}` | |
| `molehill` | mole round: the molehill is there | `{x, y}` | |
| `pathPop` | each path pops onto the bed (0.12 s apart) | `{id, x, y (its start)}` | soft "plip" |
| `ask` | the paths are in; tracing may start | `{promptKey ('p.<topic>' \| 'p1.<topic>' with ONE path), params, step, steps, first, round, n (paths), what ('stroke'\|'shape'\|'number'\|'letter'\|'road'), nameKind, nameValue, x, y (the RIGHT path's start)}` | speak the prompt; main falls back from `p1.*` to `p.*` |
| `nameTap` | a tap (< 24 px, < 0.45 s) — or a still hold — on any path's start | `{id, right, nameKind, nameValue, what, color, x, y}` | `name.tap` ("That's the blue path!"); `right: true` → `trace.go[]` ("Yes! Now slide…") |
| `wrong` | a slide of ≥ 36 screen px along a WRONG path (a mistake) | `{id, got: {nameKind, nameValue}, want: {nameKind, nameValue}, what, color, streak, misses, x, y (that path's start)}` | `wrong.*` ("That's the circle. Let's trace the triangle!"); "boing" |
| `traceStart` | once per press, when the finger first touches the right path's head (its start or the water end) — or any press with magic rain on | `{id, resume, magic, x, y}` | plip + start the water loop |
| `traceProgress` | 25 / 50 / 75 % of the right path | `{total, x, y (water head)}` | `trace.progress[]`, pitch up |
| `strokeDone` | a stroke of a multi-stroke glyph is done (not the last) | `{i, n, x, y (stroke end)}` | `trace.stroke[]` |
| `tracePause` | lift after progress (kept) | `{total}` | stop the water loop |
| `sprout` | a sprout pops beside the water (every 70 px) | `{x, y}` | "pip" |
| `offPath` | pressing > 0.6 s off the dots after being on them (≥ 3 s apart), or (`slide: true`) a slide ≥ 24 px that made no progress | `{n, slide?, x, y (finger), hx, hy (right head)}` | `offPath[]` "Follow the raindrops!" |
| `offTap` | a tap on the bed away from every start | `{x, y, hx, hy (right head)}` | `offTap[]` "Start at the big raindrop!" (pulse ALL starts — `hx, hy` is the right one) |
| `soft` | a press off the bed / on Bon that was not a tap | `{kind: 'tap'\|'drag', x, y}` | soft sound only |
| `traceDone` | the right path is complete | `{id, what, value, color, magic, x, y}` | `trace.done.<what>[]` |
| `bloom` | reward: the bud opens (`what: 'bud'`), or letters / numbers sums: the sprouts blossom (`what: 'sprouts'`) | `{what, color, x, y}` | `bloom[]`, glissando |
| `pond` | reward (shapes / size): the outline fills with rainwater | `{shape, x, y (centre)}` | `pond[]`, "bloop" |
| `count` | reward (counting): count flower i pops ON the numeral (count aloud HERE) | `{i, n, x, y}` | `count.<i>` + rising "tock" |
| `countDone` | 0.3 s after the last count flower | `{n}` | `countDone` ("Three flowers!") |
| `critter` | reward (animals): the water reached the animal, it starts hopping | `{animal, x, y}` | `critter.<animal>` + its sound |
| `fly` | a flower takes off for the flower box | `{hex, slot, x, y, tx, ty}` | `plant[]` "Into the flower box!" (whoosh) |
| `plant` | it lands in its slot | `{slot, n (flowers in the box), hex, x, y}` | "pat" |
| `stepDone` | after the plant | `{step, steps, last}` | |
| `splash` | last step: Bon is at the TOP of his loop-the-loop | `{x, y (the firework point above the loop)}` | `splash[]`; `Weather.addFirework` |
| `bonFly` | Bon's flight state changes (§14) | `{state: 'perch'\|'takeoff'\|'ride'\|'hover'\|'home'\|'loop', x, y (his body centre)}` | wing whoosh on `takeoff` / `home` / `loop` |
| `roundDone` | the bed ends (then 0.4 s clear) | `{round, stars, misses}` | stars, `praise[]` |
| `hint` | 2 misses / 2 no-progress actions / 8 s without progress / the 2nd idle / `hint()` (cooldown 6 s) | `{id (right path), x, y (its head), idle?}` | `hint[]`; ghost hand (`w.hintHand`) |
| `assist` | magic rain turns on | `{magic: true, x, y (right head)}` | `assist[]` "Magic rain! Slide anywhere!" |
| `idle` | no press for 12 → 18 → 27 → 30 s… | `{n, promptKey, params, step}` | `idle[]` + the prompt |
| `pokeBon` | tap on Bon | `{promptKey, params, step, x, y}` | repeat the prompt |
| `butterfly` / `butterflyTap` | it flutters in (butterfly round, 2.5 s after the first ask; once more 5 s later if untapped) / tapped | `{x, y, dir}` / `{x, y}` | `surprise.butterfly` / `butterfly.tap`, flutter + sparkle |
| `mole` / `moleTap` | the mole peeks (every 3.5–6 s) / tapped | `{x, y}` / `{x, y, taps}` | `surprise.mole` (first) / `mole.tap`, squeak + `Weather.addSoil` |
| `talk` / `talkAsk` / `talkResult` | Talk time (as the bakery) | `{talk}` / `{talk, n, glowAnswer}` / `{correct, choiceId, answerId, auto}` | `talk.*` |
| `levelDone` | after Talk time | `{level, stars}` | |
| `sessionDone` | after chapter 4 | `{stars, flowers, gallery: [hex…]}` | `session.done` |

`pointerDown` → `'butterfly' | 'mole' | 'trace'` (on the right path's head, or any press in magic rain) `| 'wrongPath'` (on a wrong
start) `| 'press' | null`. `pointerUp` → `'nameTap' | 'wrong' | 'offTap' | 'offPath' | 'tracePause' | 'traceDone' | 'pokeBon' |
'soft' | null`.

## 2. Conventions
- Logical px (short side 720), seconds, radians, y DOWN. **Screen space = world space.** `update(dt)` runs fixed sub-steps of 1/120 s
  (dt capped at 1 s per call, so `?speed=N` works); every moving value has a `_p` twin copied at the start of each sub-step; render
  `v = _v + (v − _v)·w.alpha`.
- **Bed picture px**: the 600 × 400 box of `layout.bed {x, y, w = 600 s, h = 400 s, s}`; `X = bed.x + px·s`, `Y = bed.y + py·s`.
  Picture px: `w.paths`, `w.water`, `w.sprouts`, `w.goals`, `w.ponds`, `w.counts`, `w.drop`, `w.picture`. Screen px: everything else.
- Determinism: content, surprises and the surprise round use the seeded `DT.RNG`; cosmetics (blinks, wiggle signs, sprout tilt,
  butterfly side, mole peeks) a second seeded generator. Same seed + the same inputs on the same sub-steps → the same events at any
  frame size (`tests/sim/determinism.js`: 35/35).

## 3. Render contract (what render.js reads)
```
w.layout   W, H, ins, portrait, tall, groundY, frame (18), bubble, hud, keep[], safe, moleFit
           bed {x, y, w, h, s}            INNER bed; GardenArt.drawBed draws the edging ≤ frame px outside
           bon {x, y (FEET), h, w}       border {x, y, w, h, size (46–64), cols, rows, slots[8] {x, y}}
           molehill null | {x, y (bottom), w 120, h 70}   (only in a mole round that fits)     flyY (butterfly lane)
w.paths[]  {id, spec, path (DT.Trace, picture px), what, color (key | null), hex (guide colour: palette hex on colour routes, else null → MapArt's map-brown dashes / gold trail), label,
            goal, right, nameKind, nameValue, state 'in'|'idle'|'tracing'|'done'|'out', st (DT.Trace state), pop 0..~1.1
            (easeOutBack), wob (picture px, horizontal), flash 0..1 (wrong), glow 0..1 (hint), dim 0..1 (others during the
            reward), alpha, _ppop _pwob}
            → GardenArt.drawGuide(ctx, p.path, p.st, {hex, pulse, glow, alpha, dim, start: p.state !== 'done'}) in bed space,
              translated by wob, scaled by pop around the path centre. Only the RIGHT path's st ever advances.
w.water[]  {id, stroke, pts [[x,y]…] (= DT.Trace.drawn of the right path, one per stroke), hex (path colour) | null (water blue),
            wet 0..1 (1 while flowing; decays to 0.35 over 2 s; 1 in the reward), alpha}
w.sprouts[] {x, y, rot, grow 0..~1.2 (spring), hex null | flower hex (blossom), alpha, _pgrow}      (≤ 60 per bed)
w.goals[]  {pathId, kind 'bud'|'animal', color, hex, animal, x, y (BOTTOM-CENTRE anchor; body centred on the row), size,
            open 0..~1.2 (bud), hop (picture px up), happy, sx, sy (landing squash), pop, alpha, _popen _phop _ppop}
w.ponds[]  {pathId, shape, pts (closed outline, picture px), fill 0..1, alpha, _pfill}
w.counts[] {i, x, y (ON the numeral), size (24–46 picture px), hex, s 0..~1.16, popped, alpha, _ps}
w.picture  null | {kind 'animal', animal, x, y (bottom-centre), size, pop, _ppop}   initial topic: the word's picture on the bed
w.flyer    null | {x, y (SCREEN), hex, size (screen px), rot, slot, t, T, _px _py}
w.planted[] {slot, hex, s 0..~1.15, sx, sy (landing squash), sway (rad), bounce (px up, splash wave), _ps _pbounce}
w.drop     {x, y (picture px), state 'hidden'|'head'|'trace', s 0..~1.2 (pop spring), squash 0..0.35 (stretch along `ang`), ang,
            _px _py}   trace = riding the finger, head = waiting at the water end after a lift
w.hintHand null | {id, x, y (SCREEN fingertip), press 0..1, alpha, t, pts}  → GardenArt.drawGhostHand
w.bon     {x, y (feet), h, w, mood idle|talk|happy|cheer|think|oops|wave|point|splash, moodT, blink, look −1..1, jump (always 0 now),
            squash (0..0.16: + = crouch before the loop / landing squash; = fly.s while perched), _pjump,
            fly {state, x, y, vx, vy, tilt, flap, h, s, dir, t, _px _py _ptilt}, breath {x0, y0, x1, y1, on}}   (§14)
w.butterfly null | {x, y, dir ±1, state 'fly'|'loop', happy (after the loop: flying off), flap 0..1 (> 0.5 → butterfly_flap.svg), t,
            size 90, _px _py}
w.mole     null | {x, y (molehill bottom), w, h, peek −0.05..~1.2, happy, taps, glow, _ppeek}
w.bedGlow 0..1 (reward + splash), w.flowing (bool: water running — audio loop; pitch by w.rightPath.st.total), w.magic (bool)
w.talk     {topic, promptKey, params, show: thing | null, choices [{id, thing, value}], answer, answerId, glowAnswer}
```

## 4. Public API (`DT.World`)
`new DT.World({seed, age, lang, width, height, ins, config, hudKeep})`, `setViewport(W, H, ins)` (no-op when unchanged; set
`world.hudKeep = [{x,y,w,h}…]` and call it again), `setAge(a)` / `setLang(l)` (next `newSession`), `newSession({lastTopics})`, `levels`,
`startLevel(i)`, `update(dt)`, `drainEvents()`, `skipTalk()`, `resetNudges()`, `talkAnswer(id)` → bool, `hint()` → `{id}` | null,
`prompt()` → `{promptKey, params, step, steps, n}` | null, `pointerDown / pointerMove / pointerUp (x, y)`, `cancelDrag()`, `tap(x, y)`.
Getters: `interactive`, `stepInfo`, `magic`, `tol` (picture px), `startR` (picture px), `rightPath`. Fields: `layout, state, phase,
level, topic, round, roundsPerLevel, step, stars, levelStars, roundStars, misses, stepMisses, flowers, gallery, talk, alpha` + §3.
**Test hooks (logical px):** `answer()` → `{id, pts (current stroke of the right path), strokes, x, y (head), trace: true}` | null,
`pathScreen(id?)`, `pathScreenAll(id?)`, `headScreen(id?)`, `bonScreen()` (= `bonHit`), `butterflyScreen()` (= `butterflyHit`),
`moleScreen()` (= `moleHit`) → `{x, y, r}` | null, `picToScreen`, `screenToPic`, `pathById`. Static: `World.logicalSize`,
`World.computeLayout(W, H, ins, cfg, {mole}, hudKeep)`, `World.ballistic`, `World.kickFor`, `World.tolOf`.

### States and phases
`menu → intro (2.5 s) → round → roundDone (0.4 s clear) → … → talk → levelDone (1.8 s) → … → sessionDone`. Round phases per step:
**`in`** (paths pop 0.2 s + 0.12 s apart, goals 0.1 s after their path, ask at the end) → **`trace`** (interactive) → **`reward`**
(bud 1.4 s · hop 1.7 s · pond 1.6 s · count 0.35 + N·0.55 + 0.55 s · blossom ≥ 1.3 s; the other paths dim + fade 0.4 s) →
**`plant`** (flyer 0.6–0.95 s + 0.3 s) → `stepDone` → **`clear`** (0.4 s fade) → next step's `in` … last step: **`splash`** (0.14 +
0.62 + 0.75 s) → `roundDone`. Talk time after round 4, after round ≥ 3 once the chapter passed 75 s, or after round ≥ 2 once it passed 80 s (`chapterHardLimit`, playtest R4).

## 5. Choosing by tracing (DESIGN §5.3)
- **Press** (`pointerDown`): Bon → poke (on release); the butterfly / mole react on the press unless the press is near a path's head
  (the bed wins). Else the press is a bed press: the **candidate** = the nearest path head within `startR = max(tol·1.3, 60 screen px)`.
  The right path's tracker is always fed (`DT.Trace.track`, anchored at its head within `startR`, forward only, look 90). Every WRONG
  path gets a scratch tracker for this press (its own path copy); when one has advanced ≥ `wrongSlide` (36 screen px) while the right
  path gained < half of that in this press → **`wrong`**: a mistake, `wob` kick (9 px first peak, random side), `flash = 1`, the press
  is consumed until lift (no more tracking), progress of this press on the right path is rolled back.
- A finger that lands elsewhere and slides onto a start adopts that path (the right one anchors when it reaches its head; a wrong one
  counts once it is followed 36 px).
- **Release**: a tap (< 24 px, < 0.45 s) on a start → `nameTap` (a right-start tap is rolled back: a tap is never water); a still hold
  on a start → `nameTap`; a tap elsewhere on the bed → `offTap`; off the bed → `soft`. A slide with progress → `tracePause`; without
  progress → `offPath {slide}`.
- Tolerance `tol` (picture px) by age 3: 46 · 4: 42 · 5: 38 · 6+: 34, never below 34 screen px (`tol = max(age tol, 34 / bed.s)`).
- **Help** (per step): no-progress actions = `offTap`, `offPath`, taps on the right start (NOT taps on wrong starts — a hint shows the
  answer, so exploring names never triggers it). Hint: 2 misses, 2 no-progress actions, 8 s without progress, the 2nd idle (cooldown
  6 s; the ghost hand presses at the head and slides along the next 30 % ≥ 120 px, 1.8 s cycle, 3.6 s; the path glows).
  **Magic rain**: 3 misses on the step · 4 (ages ≤ 4) / 6 no-progress actions · 20 s without progress after 2 hints · 30 s into the
  step (the last two only once the child touched the bed this step). In magic rain any slide anywhere advances the right path by
  distance × 1.25, any tap is a dollop of max(100 px, 25 %) (a tap on a WRONG start still names it), the drop rides the water head,
  wrong slides are off. Never a mistake.
- Sprouts: every 70 px of water (first at 40 px), 18 px beside it, alternating sides. Stars: misses (= `wrong`) per round.

## 6. Layout (`setViewport` → `w.layout`; recomputed per round for the molehill)
| field | landscape | portrait |
|---|---|---|
| groundY | H − ins.bottom − 18 | H − ins.bottom − 30 |
| bubble | (ins.left+24, ins.top+18), w = min(560, W − ins.right − 200 − x), h 122 | (ins.left+24, ins.top+110), full width − 48, h 124 |
| hud | top right 160 × (ins.top + 96) | same |
| bed (inner) | right of Bon: s = min((groundY − 20 − 18 − top)/400, width/600, 1.6), top = below bubble + HUD + keep boxes (+16 + frame); bottom-aligned on groundY − 38; group centred | full width − 2·24 − 2·frame (s ≤ 1.6), centred in the band between the bubble and Bon's row |
| Bon | h 250, w 0.72 h, feet (≥ ins.left + 130, groundY − 6) | bottom-left; h 210, shrinks to ≥ 170 when the bed is height-limited; tall phones 240 |
| flower box | left column above Bon's head under the bubble; best of 8×1 / 4×2 / 2×4 / 1×8, flowers ≤ 64 | right of Bon, between the bed and the ground (bottom-aligned) |
| molehill | right of the bed on the ground (the group shrinks to make room) | bottom right, the flower box ends before it |
| flyY | middle of the band above the bed when ≥ 120 px, else bed.y + 0.12 h | band ≥ 150 px, else bed.y + 0.13 h |

A mole round keeps the molehill only if the bed loses ≤ 20 % of its scale and the flowers stay ≥ 46 px; else `molehill = null` and the
round's surprise becomes the butterfly. Measured (bed s · bed px · Bon h · flower box · mole round · flyY):

| device (CSS) | s | bed | Bon | box | mole round | flyY |
|---|---|---|---|---|---|---|
| iPhone 852×393 landscape (notch) | 1.130 | 678×452 | 250 | 4×2 @ 64 | s 1.130 | 228 |
| iPhone 393×852 portrait | 1.060 | 636×424 | 240 | 4×2 @ 64 | s 1.060 | 451 |
| iPad Air 1180×820 landscape | 1.145 | 687×458 | 250 | 2×4 @ 56 | s 1.050 | 247 |
| iPad Air 820×1180 portrait | 1.060 | 636×424 | 210 | 4×2 @ 64 | s 1.060 | 363 |
| iPad 1024×768 landscape (insets) | 1.077 | 646×431 | 250 | 2×4 @ 50 | s 0.923 | 258 |
| iPad 768×1024 portrait (insets) | 1.010 | 606×404 | 170 | 4×2 @ 64 | s 1.010 | 353 |
| iPad Pro 1366×1024 landscape | 1.147 | 688×459 | 250 | 2×4 @ 64 | s 0.923 | 260 |
| 16:9 desktop | 1.225 | 735×490 | 250 | 4×2 @ 64 | s 1.225 | 233 |

Tests check 15 viewports × mole / no mole × a keep box: bed + edging, Bon, flower box and molehill inside the safe area, never under
the bubble / HUD / keep boxes, clear of each other, 8 slots ≥ 46 px, the butterfly lane below the bubble.

## 7. Motion (all integrated per 1/120 s sub-step)
- **Pop-in**: paths and goals `pop = easeOutBack(t / 0.4 s)` (peak ≈ 1.10), 0.12 s stagger; the picture too.
- **Raindrop head** (`w.drop`, picture px): a stiff damped spring to the finger (ω 30, ζ 0.75 → a few px lag at a child's speed);
  scale `s` pops with a spring (ω 18, ζ 0.45) + a kick on each press; `squash = min(0.35, speed · 0.0003)`, stretched along `ang`.
- **Wrong wiggle**: `wob` damped spring ω 26, ζ 0.18, first peak 9 px (random side) → ≈ 4 visible swings in 0.6 s; `flash` 1 → 0 in 0.6 s.
- **Sprouts**: `grow` spring to 1 (ω 16, ζ 0.45 → 1.2 overshoot); a blossom kick when they bloom.
- **Bud**: `open` spring 0 → 1 (ω 10, ζ 0.45) → peaks ≈ 1.2 at ≈ 0.35 s, settles by 1.4 s.
- **Animal hop**: two constant-gravity hops (`4H·u(1−u)`, H 40 picture px, 0.42 s, 0.12 s apart) + a landing squash kick (0.22,
  spring ω 20 ζ 0.32 → `sx = 1 + 0.6 sq`, `sy = 1 − sq`).
- **Pond**: `fill` spring (ω 6, ζ 0.8), clamped to 1 (the water level never overshoots).
- **Count flowers**: pop 0.55 s apart (from 0.35 s), scale spring ω 18 ζ 0.5 (peak ≈ 1.16).
- **Flyer** (`World.ballistic(y0, y1, A)`): x linear in time, y a true constant-gravity parabola whose apex is A = 70 + 0.08·d px above
  the HIGHER end; T = 0.6–0.95 s; spin ±0.5 rad·sin(πu); size eases to the slot size; landing: scale 0.75 → spring (peak ≈ 1.1) +
  squash kick 0.22.
- **Loop-the-loop** (replaces the splash; §14): crouch 0.1 s → climb → one vertical circle r = max(70, 0.9·fly.h) in 0.9 s → `splash` (firework) at the
  top + the lanterns bounce in a wave (each a 12 px hop of 0.3 s, 0.07 s apart) → dive home, landing squash 0.16.
- **Butterfly**: 150 px/s across the lane, wings 8 Hz, 14 px bob; tapped → one vertical loop (r 46, 1 s, eased) then flies off at
  380 px/s climbing. **Mole**: peek spring ω 10 ζ 0.4 (overshoot ≈ 1.25) for 2.2 s every 3.5–6 s; tapped → pops up happy 1.6 s.
- **Bon**: moods with timers; blink 0.13 s every 2.2–5 s; `look` follows hint hand > butterfly > the drop > the flyer > bed centre.

## 8. `DT.CONFIG` (tuned values)
| group | key = value |
|---|---|
| flow | `roundsPerLevel 4`, `chapterTimeLimit 75`, `chapterMinRounds 3`, `chapterHardLimit 80` (round ≥ 2), `introTime 2.5`, `roundClearTime 0.4`, `stepClearTime 0.4`, `levelDoneTime 1.8`, `talk* 1.6 / 12 / 2 / 3 / 12` |
| layout | `frame 18`, `bedGapTop 16`, `bedGround 20`, `sideM 24`, `sMax 1.6`, `bonHLand 250`, `bonHPort 210 (min 170, tall 240)`, `bonWFrac 0.72`, `bonXLand 130`, `moleW 120`, `moleH 70`, `moleGap 14`, `moleR 70`, `moleMaxLoss 0.2`, `flyBandLand 120`, `flyBandPort 150`, `borderFlower 64 (min 46)`, `borderPad 6`, `borderGap 6`, `borderSlots 8`, `bubbleTail 14`, `bubbleClear 16`, `cssPx 1` (landscape: the lantern rope starts ≥ (14 + 16)·cssPx below the bubble — given back 2 px at a time only if the lanterns would drop under 46; a 4×2 rope is preferred to a 2×4 rack when its lanterns are ≥ 46 — iPad landscape 4×2 @ 48; main.js may set `cfg.cssPx = 1 / view.s` before `setViewport`) |
| touch | `nameTapMove 24`, `nameTapTime 0.45`, `tapTime 1.0`, `bedPad 30`, `bonPad 10` |
| trace | `tol {3: 46, 4: 42, 5: 38, 6: 34, 7: 34}`, `tolMinScreen 34`, `look 90`, `startTolK 1.3`, `startRMin 60`, `wrongSlide 36`, `offPathTime 0.6`, `offPathGap 3`, `magicGain 1.25`, `magicDollop 100`, `magicDollopFrac 0.25`, `progressMarks [.25, .5, .75]`, `flowHold 0.12`, `sproutEvery 70`, `sproutFirst 40`, `sproutOff 18`, `sproutMax 60`, `wetDecay 2`, `wetRest 0.35` |
| help | `hintAfterMisses 2`, `hintAfterNoProg 2`, `assistAfterMisses 3`, `assistAfterNoProg 4` / `Old 6` (age ≥ 5), `traceHintIdle 8`, `assistIdleHints 2`, `assistIdle 20`, `assistStepTime 30`, `pathHintTime 3.6`, `pathHintCycle 1.8`, `pathHintFrac 0.3`, `hintCooldown 6`, `idleTime 12`, `idleBackoff 1.5`, `idleMax 30`, `idleHintFrom 2` |
| paths | `popDelay 0.2`, `popStagger 0.12`, `popTime 0.4`, `goalPopDelay 0.1`, `wobOmega 26`, `wobZeta 0.18`, `wobPeak 9`, `flashTime 0.6`, `outTime 0.4` |
| drop | `dropOmega 30`, `dropZeta 0.75`, `dropPopOmega 18`, `dropPopZeta 0.45`, `dropKick 0.3`, `dropSquashPerV 0.0003`, `dropSquashMax 0.35` |
| rewards | `budTime 1.4`, `budOmega 10`, `budZeta 0.45`, `pondTime 1.6`, `pondOmega 6`, `pondZeta 0.8`, `critterTime 1.7`, `hopAt 0.12`, `hopTime 0.42`, `hopH 40`, `hops 2`, `hopGap 0.12`, `countDelay 0.35`, `countGap 0.55`, `countTail 0.55`, `countOmega 18`, `countZeta 0.5`, `blossomTime 1.3`, `blossomStagger 0.05`, `squashOmega 20`, `squashZeta 0.32`, `landSquash 0.22` |
| plant | `plantFlyMin 0.6`, `plantFlyMax 0.95`, `plantFlyPerPx 1/2500`, `plantArc 70`, `plantArcPerPx 0.08`, `plantSpin 0.5`, `plantHold 0.3`, `plantStart 56` |
| loop (round end) | `loopWait 1.0`, `loopCrouch 0.1`, `loopClimb 0.25`, `bonLoopTime 0.9`, `loopDescend 0.28`, `loopTail 0.1` (1.63 s, playtest R5; the puddle splash was 1.51 s), `bonLoopR 70`, `bonLoopHK 0.9`, `bonLoopUp 160`, `bonLoopUpHK 1.2`, `loopEase 0.35`, `loopClimbV 300`, `loopLandV 120`, `loopFireUp 0.8`, `fireMargin 24`, `fireGap 30`, `waveDelay 0.07`, `waveTime 0.3`, `waveH 12` (`splashCrouch/Air/H/Tail` are gone) |
| Bon's flight | `flyHK 0.55`, `flyHMin 96`, `flyHMax 150`, `flyBedK 0.2`, `perchK 0.5`, `flyK 160`, `flyZeta 0.8`, `flyUp 0.9`, `flyBehind 0.3`, `flySide 0.5`, `flyDirRate 6`, `flyTiltV 900`, `flyTiltMax 0.45`, `flyTiltRate 10`, `flyFaceV 60`, `flapBase 7`, `flapPerV 1/120`, `flapMax 14`, `flapHover 6`, `takeoffTime 0.25`, `takeoffVx 260`, `takeoffVy 480`, `takeoffG 1400`, `takeoffOnSlide true`, `flyVMax 1000`, `flyBoxPush 25`, `flyBesideK 0.9`, `hoverBob 6`, `hoverBobHz 0.9`, `hoverNoProg 1.0`, `hoverMax 6`, `homeDelay 0.5`, `homeTime 0.55` (min trip), `homeV 700`, `homeTimeMax 1.1`, `homeArc 60`, `flyLandSquash 0.16`, `breathRate 8`, `flyEdge 0.5`, `flyFloor 0.3`; `moodTime.splash 1.6` |
| surprises | `surpriseRounds [1, 2]`, `surpriseTypes ['butterfly', 'mole']` (rotating per chapter), `butterflyAt 2.5`, `butterflySpeed 150`, `butterflyHappySpeed 380`, `butterflyPasses 2`, `butterflyGap 5`, `butterflySize 90`, `butterflyR 64`, `butterflyBob 14`, `butterflyFlapHz 8`, `loopTime 1.0`, `loopR 46`, `molePeek [3.5, 6]`, `molePeekTime 2.2`, `moleOmega 10`, `moleZeta 0.4`, `moleHappyTime 1.6` |

## 9. Content (`DT.Content`, DESIGN §5.2) — pure data, no art module
`makeRound(topic, {age, lang, rng, roundIndex, level, surprise, prev})` → `{topic, age, lang, roundIndex, level, surprise, key, seed,
answers, steps[2]}`; step / path fields: header of `content.js`. Up to 40 attempts, each `validate`d.
- **Paths per step**: warm-up round 0 = 1 then 2; colours / shapes 2 / 3 / 4 (ages 3 / 4 / 5+), size 2, count 2 / 2 / 3, animals 2 / 3 / 3,
  letters & the rest 3.
- **rows** (colours, animals): rows at y 200 · 120 / 280 · 75 / 200 / 325 · 55 / 152 / 248 / 345; the path runs x 50 → 470; the goal
  (bud / animal, size = clamp(0.9 × row gap, 60, 110)) at x 530, bottom anchor row + size/2. Colour strokes line / wave / zigzag / arc
  (+ loop from age 5 when the rows are ≥ 120 apart), peak-to-peak ≤ 0.42 × row gap (one row: 120), a different stroke per row. Animal
  roads: 1 bump (warm-up) or 1–2, ≤ 0.42 × gap (≤ 60) high, centred on the row, up or down. Row slots: between the row midpoints, x 0–510.
- **cols** (everything else): centres 300 · 160 / 440 · 100 / 300 / 500 · 75 / 225 / 375 / 525 at y 200; glyph height 280 / 250 / 210 /
  150 (two digits × 0.86), max width 300 / 232 / 160 / 110 (shape size = min of the two); size topic: the same shape (circle, square,
  heart, star, triangle) big 240 + small 140. Initial: glyphs at y 240 / h 180 under the word's picture (300, 122, size 100). Column
  slots: equal widths of the bed.
- **Rules** (validate): every path in its slot with ≥ 16 px margin and in the bed; strokes ≥ 40 px; a follower completes it at tol 34;
  paths ≥ 40 px apart (`Trace.minDist`); starts ≥ 60 px apart (rows ≥ 72: the arc / zigzag rows start h/2 low); exactly one right path
  that is the asked thing; distinct answers; oddeven exactly one of the parity; below age 5 no clashing colours / pink; the two asks of a
  round differ; nothing asked back to back across rounds (`prev`; VI `initial` only has mèo / ong, so ≈ 10 % repeat there).
- Count N: round 0 1–2, round 1 2–3, then ages 3–4 3–5, age 5 4–10, 6+ 5–12; numeral choices prefer N ± 1, ± 2. Count flowers:
  `Content.countSpots(spec, N)` = N points evenly along the numeral (size = clamp(0.8 × spacing, 24, 46)).
- Animals (island): parrot, monkey, seal, dolphin (`clue: 'sound'`), turtle, octopus, whale, pelican (`clue: 'trait'`; `DT.ANIMAL_CLUE`).
  `DT.ANIMAL_WORDS` EN parrot … pelican, VI vẹt, khỉ, hải cẩu, cá heo, rùa, bạch tuộc, cá voi, bồ nông; `initial` in VI leaves out
  khỉ (digraph kh) → initials V, H, C, R, B, C, B; EN P, M, S, D, T, O, W, P.
- Each step has a `flower` colour (colours: the path colour; else a palette colour, no pink below 5) — the planted flower, count flowers
  and the letter blossom use it.
- `makeTalk` things (`GardenArt.drawIcon`): `color, shape, size, animal, number, letter, flowers {n}, sum {a, b, op}`; animals asks
  "Who says …?" with animal choices; counting shows `{kind: 'flowers', n}`.

## 10. `DT.Bot` (DESIGN §5.5)
Only `pointerDown / pointerMove / pointerUp` + `talkAnswer`. After 0.9–2.2 s × (1.3 − 0.5 skill): with p = skill (always while the hint
glows, in magic rain, once the water runs and never two wrong tries in a row) it presses on the right path's head and slides along the
current stroke at 260–420 px/s with a smooth wobble ≤ 0.5 tol (ages 3–4 lift halfway 18 %); else it slides 70 px along a wrong path
(→ `wrong`). Taps the butterfly / mole once with p = 0.6. `bot.finger {x, y, down}`, `bot.stats`.

## 11. Playtest — `node tests/sim/hs_playtest.js --n 14 --jobs 2 --tag final` (510 sessions, ≈ 30 s)
Child models (`tests/sim/lib.js`): **typical** (prompt 2.6 s + think 0.9–3.2 s by age; right path p = 0.72–0.9, after a `wrong` 0.9;
traces at 140–400 px/s with a smooth wobble 0.3–0.42 tol, starts within 0.35–0.5 tol, lifts 10–20 %, wanders off 6–12 %, presses
elsewhere 4–8 %, taps a start 4–8 %, looks away 4–7 %), **wobbly** (wobble 1.0 tol, 35 % excursions of 1.6 tol, 30 % lifts), **slow3**
(skill 0.6, 100–180 px/s, wobble 0.55 tol, 35 % lifts, 25 % excursions, looks away 15 % for 4–12 s), **wrongstart** (skill 0.5),
**tapper** (random taps, never slides), **perfect**, **bot0.8**, **absent**.

| model | age | session min (p90) | chapter s mean [p10–p90] | step s mean (p90, max) | steps > 40 s | stars 3/2/1 % | wrong per round | magic-rain steps % |
|---|---|---|---|---|---|---|---|---|
| typical | 3 | 6.9 (7.3) | 102 [91–117] | 10.8 (15.2, 25.5) | 0 | 61/27/13 | 0.53 | 0.3 |
| typical | 4 | **6.4 (6.8)** | **94 [83–105]** | 8.9 (13.1, 26.3) | 0 | 76/19/5 | 0.29 | 0.3 |
| typical | 5 / 6 / 7 | 6.4 / 6.6 / 6.5 | 94 / 97 / 95 | 7.1–7.5 (max 28.8) | 0 | 79 / 85 / 79 % 3★ | 0.19–0.26 | ≤ 0.5 |
| wobbly | 3 / 4 / 5–7 | 7.1 / 6.4 / 6.3–6.4 | 104 / 95 / 93–94 | 7.6–11.3 (**max 27.7**) | **0** | 54 / 77 / 70–88 % 3★ | 0.14–0.60 | ≤ 0.3 |
| wrongstart | 3–7 | 6.1–7.3 (p90 ≤ 7.9) | 90–108 | 8.6–11.8 (max 30.2) | 0 | 28–36 % 3★ | 0.98–1.35 | 1.8–4.5 |
| slow3 | 3–7 | 9.9–10.6 (p90 ≤ 11.6) | 147–157 | 17.9–20.0 (max 66.9) | 9 of ≈ 1 700 | 45–49 % 3★ | 0.73–0.84 | 9–13 |
| tapper | 3 / 4 / 5–7 | 9.4 / 9.4 / 10.2–11.0 | 140 / 140 / 151–163 | 16.9–20.6 (max 37.0) | 0 | 86–95 % 3★ | ≤ 0.17 | 100 (by design) |
| perfect | 3–7 | 5.7–6.0 | 84–89 | 5.1–5.3 | 0 | 100 % 3★ | 0 | 0 |
| bot0.8 | 3–7 | 4.7–5.0 | 68–74 | 3.2–3.4 | 0 | 59–74 % 3★ | 0.29–0.46 | 0 |

Per topic (typical age 4, chapter s): colours 89 · animals 91 · shapes 98 · count 99 (age 3: colours 95 · animals 97 · size 104 ·
shapes 110). Every model finishes every session: **0 NaN, 0 stuck states**. Absent child: idle nudges at 15.2, 33.2, 60.2, 90.2, 120.2,
150.2 s (12 → 18 → 27 → 30 s), the 2nd hints; nothing else.
- **Targets met:** typical age-4 session **6.4 min (p90 6.8)**; **no step > 40 s for typical / wobbly / wrongstart / tapper**; the wobbly
  finger (≈ 1 tol, many excursions) costs ≈ +0.3 s per step and almost never needs magic rain.
- slow3's 9 steps > 40 s (of ≈ 1 700) are all the child model looking away for 8–12 s several times in a row (no press at all); every one
  had magic rain on by 30 s and finished within ≈ 5 s of the next touch (mean 5.6 s from magic to done).
- The tapper only reaches magic rain via 4 (≤ 4) / 6 off-bed-start taps — taps on wrong starts only name them, so exploring never
  reveals the answer (by design: ≈ 10 s to magic, ≈ 6 s of dollops).
- Tuning history: dollop 80 px / 12 % → 100 px / 25 % (tapper 10.1 → 9.4 min); added `assistStepTime 30`; 2-column shapes 240 → 232
  (gap 40 → 48 px); rows' start gap rule 90 → 72 px (4 rows of strokes that start h/2 low).

## 12. Deviations from / additions to DESIGN.md
- Events beyond DESIGN: `molehill`, `fly` (flower takeoff, before `plant`). Extra payload fields: `round.n`, `wrong.color`,
  `offPath.slide`, `bloom.what` (`'bud'` | `'sprouts'` — letters / lower / initial / add / sub / oddeven reward = the sprouts blossom in the
  flower colour, DESIGN names no reward for them), `hint.id`, `idle.step`, `butterfly.dir`. `pointerUp` may return `'offPath'`.
- Render fields beyond DESIGN: `w.picture` (initial topic: the word's animal on the bed), `water[].stroke`, `goals[].sx/sy/_ppop`,
  `ponds[].shape`, `counts[].size/alpha/popped`, `planted[].sx/sy/_pbounce`, `drop.ang`, `bon.squash`, `butterfly.happy`,
  `mole.w/h`, `layout.moleFit`.
- Goal anchor: `goal.x, y` = bottom-centre (base of the stem / the animal's feet); the body is centred on the row.
- Rows of 4: y 55 / 152 / 248 / 345 (DESIGN 60 / 160 / 260 / 340 had an 80 px gap); row starts ≥ 72 px (not 90) apart; 2 columns at
  160 / 440 (not 170 / 430) and 3 at 100 / 300 / 500 so shapes keep the 16 px slot margin + 40 px gap — shapes are width-limited:
  232 / 156 / 110 px for 2 / 3 / 4 columns; size topic big 240 / small 140 (DESIGN 260 / 150).
- Help: also no-progress counting (offTap / offPath / right-start taps) and `assistStepTime 30` on top of DESIGN's misses / 20 s rule;
  the time rules need a touch this step (an absent child is only nudged).
- A mole round that cannot fit the molehill (bed would lose > 20 %) becomes a butterfly round.
- `content.js` keeps the bakery's helpers (`topicsFor`, `makeTalk`, `pathCheck`); `DT.HOMES` / `HOME_OF` are gone; `DT.ANIMAL_WORDS`
  has the 8 garden animals; new `DT.WATER`, `DT.ANIMAL_CLUE`, `Content.countSpots`, `Content.pathCount`, `Content.hexOf`.
- `DT.Trace` additions: road `amp`, `state.anchorK`, `along`, `distTo`, `minDist`. Deleted sims: `hs_child2.js`, `loose_check.js`,
  `voice_icing.js` (bakery pick / chips specific). `tests/unit/load.js` no longer loads `weather.js` (the environment artist's).

## 13. Changes after QA + playtest (lead, 2026-12-11)
- `wrongSlide` is measured from where THIS finger first touched the wrong path (functional QA P2) and also needs
  `press.moved ≥ wrongSlide`; main.js sets `cfg.nameTapMove = max(24, 26 / view.s)` and `cfg.wrongSlide = max(36, 34 / view.s)`
  after every resize, so a tap / a wrong slide is the same size in real millimetres on a phone and an iPad (playtest P1).
- `traceHintFirst: 10` — the first auto-hint of a step waits 10 s while nothing has been touched (8 s after a touch); a wrong
  slide restarts the hint timer (playtest P2: the ghost hand gave the answer away before the prompt had ended).
- `countGap: 0.65` (was 0.55); count flowers are never green (they vanished among the sprouts).
- `pathCount('count', 4, ri ≥ 2)` = 3 numerals (no 50/50 at age 4).
- Two-digit glyphs: the gap between the digits of one number is 0.05 (was 0.16) and render draws a soft plate behind every
  column choice, so "16 6 17" reads as three numbers (visual QA P1).

## 14. Bon's flight (DESIGN §0.2, mechanics engineer, 2026-12-15) — `world.js` `_stepFly`, all screen px, 1/120 s sub-steps
`w.bon.fly = {state, x, y (body CENTRE), vx, vy, tilt (rad, + = clockwise / nose down when facing right), flap (wing phase 0..1:
< 0.5 → bon_fly.svg wings up, ≥ 0.5 → bon_fly2.svg), h (= min(clamp(0.55·layout.bon.h, 96, 150), 0.2·layout.bed.w): the flying sprite height — capped on narrow maps, visual P1-2), s (landing /
crouch squash, spring ω 20 ζ 0.32; also mirrored into bon.squash while perched), dir (±1 facing; render: translate(x, y) · rotate(tilt) ·
scale(dir, 1)), t (s in this state), _px _py _ptilt}`. `w.bon.breath = {x0, y0 (mouth), x1, y1 (the gold spark = w.drop on screen), on
0..1}` — `on` eases to 1 (rate 8/s) only while riding with the spark under the finger. `w.bonMouth()` → `{x, y}` = body centre + (dir·0.30·h,
0.12·h) rotated by tilt (the fallback mouth; render may use `docs/art/bon_hand.json`).

| state | when | motion |
|---|---|---|
| `perch` | at rest on his rock | at `perch` = (layout.bon.x, layout.bon.y − 0.5·layout.bon.h); tilt eases to 0; the normal mood frames |
| `takeoff` | perched, the press anchored on the right path (`traceStart`) AND has slid ≥ `nameTapMove` (`takeoffOnSlide`, playtest R3: a tap on a star never launches him; ≈ 0.12 s after the touch at 200 px/s); a magic-rain press launches at once | kick (±260, −480) px/s towards the spark, gravity 1400 fading out while the ride spring fades in (k·u²) over 0.25 s → `ride` (or `hover` if the finger already lifted) |
| `ride` | the right path is being traced | spring (k 160, ζ 0.8 → c = 2ζ√k ≈ 20.2) to the spark + (−0.3·h·d̂x − 0.5·h·max(0, −d̂y)·dir, −0.9·h − 0.15·h·max(0, d̂y)), d̂ = the spark's travel direction smoothed (rate 6/s): above and a little behind; climbing he steps back-and-aside instead of sinking onto the route ahead (playtest R1). Under the DOM bubble / HUD there is no room above: the target is held below the box and slides 0.9·h behind the spark (visual P2-3). Speed capped at 1 000 px/s (ride / hover / takeoff, R2); tilt += (clamp(vx/900, ±0.45) − tilt)(1 − e^(−10 dt)); flap 7 + |v|/120 Hz (≤ 14); dir flips at |vx| > 60 |
| `hover` | the finger lifted / a wrong slide / traceDone | the same spring to 0.9·h above the trail end (the right path's head) ± 6 px bob at 0.9 Hz, flap 6 Hz; a ride resumes on the next traceStart |
| `home` | 0.5 s after the step stops being interactive (traceDone), 1 s hovering over an untraced start (a tap on the right start), 6 s hovering mid-route, `cancelDrag()` (pause / blur), `setViewport` (same rock), Talk / a new round (`_clearRound`), `bonHome(false)` | a true ballistic arc (x linear, apex 60 px above the higher end) in T = clamp(distance / 700, 0.55, 1.1) s (R2: a swoop, never a zip) → lands: `perch` + squash kick 0.16 |
| `loop` | the round's last plant (phase `splash`) | see below; Bon must be perched first (waits ≤ `loopWait` 1 s, then snaps) |

- **Loop-the-loop**: r = max(70, 0.9·h) (visual P2-2: bigger than Bon); centre cx = clamp(perch.x + 0.3r, ins.left + r + 0.6h, W −
  ins.right − r − 0.6h), cy = max(perch.y − max(160, r + 1.2h), boxTop + r + 0.6h) where boxTop = the bottom of the DOM bubble / HUD /
  keep boxes over the loop's x range (else the safe top); crouch 0.1 s (s → 0.12) → Hermite climb 0.25 s (leaves the rock upwards at 300
  px/s, enters the circle's bottom moving right) → θ = 2πu + 0.35·sin 2πu over 0.9 s (pos = c + r(sin θ, cos θ); slowest over the top),
  `tilt = −θ` (he rolls through a full turn; upside down at the top; +2π re-wrap on exit, `_ptilt` too) → **`splash` at u = 0.5 (0.8 s
  in)** + the lantern wave → Hermite dive 0.28 s back onto the rock (arrives at 120 px/s downward) → `perch`, squash kick, mood `cheer` →
  `roundDone` 0.1 s later. Phase total **1.63 s** (playtest R5; the puddle splash was 1.51 s).
- **Firework point** (`splash` x, y; `_firePoint`): (cx, cy − r − 0.8h), pushed below any DOM box over it (+ 30 px). If that is on the map
  (its box + frame + 24 px) it moves to the nearest free spot: the middle of the sky band between the boxes and the map's top (needs ≥ 60
  px), or the middle of a free side band left / right of the map; with neither (iPad portrait: the bubble sits just above the map) it sits
  30 px above the map's frame, below the bubble. Always clamped 30 px inside the safe area. Measured: iPhone portrait (191, 439) in the sky
  band above the map (the loop is at the bottom-left), iPhone / iPad landscape just above the loop top under the bubble, iPad portrait on
  the map's top edge.
- **Never blocks input**: flight is visual only. The trace starts in the same press that makes him take off (tests: progress during the
  takeoff). `_onBon` is false unless perched, so a press on a flying Bon (or on the empty rock) is an ordinary map / off-map press; `pokeBon`
  only on the perched Bon. The bot / child models are unchanged.
- **Rotation / resize**: if the rock moved, Bon snaps to it (`perch`, `_p*` = current, so no interpolation streak) — also mid-loop (the
  `splash` event still fires on time from the new layout); otherwise he flies home. **On screen**: the centre is clamped (velocity zeroed
  on that axis) to [ins.left + 0.5h, W − ins.right − 0.5h] × [ins.top + 0.5h, groundY − 0.3h]; targets are clamped the same way. The top
  limit is also below the DOM bubble / HUD / keep boxes whenever Bon's x range (± 0.5h) overlaps them (visual P2-3): targets hard, the
  body eased down at rate 25/s (no jump when he slides in sideways; home arcs are clamped hard). Bot sessions: < 2 % of flying frames
  under a box, never deeper than 0.35h.
- **Determinism**: no randomness (the bob uses fly.t); `bonFly` events take part in the replay hashes (35/35 in `tests/sim/determinism.js`).
- Tests (`tests/unit/run.js`): *loop-the-loop* (5 viewports: r = max(70, 0.9h), loop below the bubble / HUD, states `loop → perch`, top
  of the circle ± 2 px, full-width circle, full roll, `splash` at the top ± 0.02 s, the firework off the map, in the safe area and not under
  a DOM box, lantern wave 12 px, phase = 1.63 s, back on the rock), *Bon rides the finger* (a tap on the right star → no takeoff; takeoff
  after ≈ nameTapMove of slide, event at the perch, progress during the takeoff, `ride` 0.25 s later, above (or beside, under the bubble)
  the spark, lag < 2.2 h, tilt ≤ 0.45, breath, lift → `hover` with a 6–20 px bob, no poke on a flying Bon, `home` 0.5 s after traceDone ±
  0.03, trip = clamp(d / 700, 0.55, 1.1) ± 0.03, landing squash, poke again when perched), *flight* (rotation snap, cancelDrag → home →
  perch, bot sessions at 720×1556 and 1556×720: all 6 states, finite + on screen every frame, speed ≤ 1 000 px/s, < 2 % of flying frames
  under the bubble / HUD, Talk → home, same seed → same flight); *layout*: landscape rope ≥ 30 px under the bubble (or lanterns at the
  46 minimum), iPad landscape 4×2; *choose by tracing*: neutral routes `hex` null; *chapter*: Talk after round 3 at 77 s, after round 2
  at > 80 s.
- Playtest after the loop (`node tests/sim/hs_playtest.js --n 14 --jobs 4 --tag flight`, 510 sessions, 0 NaN / 0 stuck): typical age 4
  **chapter 96.1 s [86.7–105.9]** (was 94), session 6.5 min (p90 6.9); age 3 101.8 s; perfect 85.6–89.5 s; bot0.8 70–76 s; no step > 40 s
  for typical / wobbly / wrongstart / tapper.
- **QA + playtest fixes (2026-12-15)**: visual P1-1 (neutral routes `hex: null` → brown dashes), P1-2 (`fly.h ≤ 0.2·bed.w`), P2-2 (loop
  radius, firework off the map), P2-3 (flight + loop below the DOM bubble / HUD), P2-6 (lantern rope clearance, 4×2 on iPad landscape);
  playtest R1 (`flyUp 0.9`, `flySide 0.5`), R2 (`flyVMax 1000`, `homeV 700`, `homeTime 0.55`, `homeTimeMax 1.1`), R3 (`takeoffOnSlide`),
  R4 (`chapterHardLimit 80`), R5 (loop 1.63 s). Short playtest after them (`--n 10 --ages 3,4,5 --models typical,wobbly,slow3,tapper,perfect
  --tag fix`, 0 NaN / 0 stuck): typical age 4 chapter **94.8 s [84.4–104.7]**, session 6.4 min (p90 6.9); age 3 100.8 s; slow3 3–5
  7.3–7.5 min (was 10.4–10.7); tapper 3–5 6.4–7.2 min (was 9.4–11.0); perfect 85.9–89.6 s.
