# Tutu's Mushroom Band — Mechanics (`TB.CONFIG`, layout, motion, render contract, events, playtest numbers)

### QA / playtest tuning (2026-12-18)
`firefliesYoungAt` 1.0 → 4.2 (butterflies no longer arrive during the first question at ages ≤ 4), `butterflyR` [22, 30] →
[26, 34] (easier to see and tap on phones); weather rain `drop` count 40 → 80, size 18–28 → 26–40, alpha 0.45–0.8 → 0.6–0.9
(rain was nearly invisible). Renderer: the vine is drawn before Tutu (poles end at the lawn line + 40), the plant label hangs
from the vine in `above` mode. main/voice: praise queues behind a fresh surprise line; the song start drops only the song ask.

## Mushroom band changes (DESIGN §T — overrides the kitchen / ice-band text below where they differ)
Internal names / APIs / events are unchanged (`drum` = mushroom, `cushion` = mossy stump, `lamb` = hedgehog, `bird` = robin,
`fireflies` = butterflies, `setSink` = the flower bed, `setSconces([])` still accepted); only meanings, numbers and a few new fields moved.
- **Content**: `TB.ANIMALS = ['frog','duck','cat','dog','hen','mouse','bee']` (Tutu is the owl). `TB.TOY_WORDS` EN frog, duck, cat, dog,
  hen, mouse, bee → initials F D C D H M B (**6 distinct: duck / dog share D**); VI ếch, vịt, mèo, chó, gà, chuột, ong → — V M C G C O
  (ếch starts with Ê, not in the VI letter pool, so the frog sits out VI `initial` rounds; **5 distinct: chó / chuột share C**).
  `initialPool` EN 6 / VI 5 (both ≥ the 5-drum cap). An `initial` round never holds two animals with one initial (generator picks one
  animal per initial; `validate` rejects duplicates; unit test over 8 000 rounds per language). Colour-pair rules / self-checks unchanged.
- **Mossy stumps** (`dent` = the moss squishing like a sponge): **`dentOmega` 11, `dentZeta` 0.45** (was 11 / 0.35): a tap dips it to
  ≈ 0.8, ONE small rebound (≈ 20 % of the dip, ≈ −0.15), calm (|dent| < 0.03) in < 0.8 s. `bobAmp` 1 px, `floeTiltAmp` 0.01 unchanged.
  **`rip`** = age of the dew spray from the stump top: 1 on a landing / a strike on the stump, linear → 0 in **`ripT` 0.9 s**.
- **Cap bounce** (trampoline; art: lift = 0.10·size·`skin`·|sin `skinPh`|, cap scaleY 1 − 0.18·skin·sin skinPh): `skin` 1 on a right /
  song / beat strike, `skinWrong` 0.55, `skinBrush` 0.5; decays linearly in **`skinTime` 0.7 s**; `skinPh` rate **`skinRate` 16 /
  √max(0.2, skin)** rad/s (16 → ≈ 36): the first bounce ≈ 0.2 s (slower and bouncier than the lid's 0.12 s), 3–6 visible bounces,
  quicker as they shrink.
- **`splash` event** unchanged (right after every `land`) = the **landing patter**: main plays a "plip-plop" and calls
  `weather.burst(x, y, {kind: 'splash'})` = a small ring + water droplets.
- **Hedgehog** (`w.lamb`): trundles in along groundY − 8 at **`lambSpeed` 50** px/s (was 70) with a waddle: new fields **`bob`** (px lift,
  0…`lambBob` 3, one bump per foot, `lambStepHz` 2.2; twin `_pbob`) and **`waddle`** (rad, ±`lambWaddle` 0.06 body sway). Tap → `lambTap`:
  curls (`ball` 0 → 1 in 0.25 s), rolls **`lambRoll` 120 px** in **1.1 s** without slipping (`roll` += distance / `lambBodyR` 26 → ≈ 4.6 rad;
  new alias **`rot`** = roll) with an ease-out (a push, then rolling friction), toward the side with room (keeps its way unless the end
  would pass Tutu's box + 40 or the right edge − 60), then unrolls (0.4 s) and resumes walking / sniffing. Hit r 58 (phones 92) while
  walking / sniffing only.
- **Butterflies** (`w.fireflies`, rainbow chapter): 5, 0.35 s apart, start at the flower bed (`setSink(x, y)`: x ± 40, y − 0.6 r − 0…20;
  without it the lower-right lawn), climb to their anchors in **`fireflyInTime` 2.6 s** on a wavy path: ±`flutterAmp` 22 px side-to-side
  at 1.3 Hz + ±`flutterBob` 8 px bobs at 2.6 Hz (calming on arrival); hover ±`hoverX` 18 / ±`hoverY` 12 px (+ a little flutter).
  Fields: `r` = half wingspan **22–30** (`butterflyR`), **`flap`** = wing-beat phase rad (7–10 Hz, × 0.7 while hovering; wings open ∝
  |sin flap|), **`dir`** −1|1 (faces where it flies), **`tilt`** rad ±0.35 (banks into its flight), **`alpha`** 0..1 (fades while leaving),
  `glow`, `wobble` (kept: 0.06 sin flap), `state` **'in'|'drift'|'loop'|'zip'**, `tapped`. Tap (state drift) → `fireflyTap`, state
  **'loop'**: one loop-the-loop on a circle **`loopR` 36** px above the tap point in **`loopTime` 0.8 s** (glow 1.6 → 1), then **'zip'**:
  flies up and away (rise → `awayRiseTapped` 300 px/s, side flutter, drifting off to one side), gone off screen or after `awayTime`
  3.2 s (alpha fades over the last 0.8 s). Untapped: after **`fireflyStay` 14 s** of hovering or at the next round → 'zip' at `awayRise`
  220 px/s. Anchors need a gap ≥ 2·(30 + 18) + 8 = 104 px between mushrooms. Hit r 40.
- **Weather OUTDOORS** (§T.4; `Weather.SPRITES` = glint, mote, leaf, **petal**, drop, **splash**, sparkle, star, confetti_a, confetti_b,
  dot, dust, note; **no `pane` flag, no glass beads**): sunny `mote` 12 (pollen `#FFF1C2`, rise 4–10 px/s) + `glint` 4 (upper air);
  breezy `leaf` 8 + **`petal` 4** (kind 'leaf', sprite 'petal', pink `#F7B8CF`, size 10–16, flutters more, sinks slower) + `mote` 6;
  rain **`drop` 40** over the WHOLE screen (900–1200 px/s, vx = 320 wind + 30, rot = −atan2(vx, vy)), each landing at `ly` on the
  **lawn band** → an ambient **splash ring** (kind 'ring', sprite 'splash', 8 px growing × 2.6, 0.25–0.38 s; **`SPLASH_MAX` 14**);
  rainbow `sparkle` 8 + `mote` 8. **`setShore(y)`** = the lawn line: drops land on [y … min(H − 2, groundY + 40)]; `setShore(y0, y1)` =
  exactly that band; default [groundY − 120 … groundY + 40] (clamped on screen). `setPanes` = no-op. Bursts: **`dust`** = pale
  green-cream moss / pollen puff (`#F4F7E2`/`#E6F0C8`/`#FBF6E0`), **`splash`** = a front ring (22 px, 0.5 s) + n − 1 **water droplets**
  (kind 'drip', sprite 'drop', pale blue-white, thrown up 140–300 px/s, gravity 1300, pointing along their flight, gone when they fall back).
  Ambient cap 56, hard cap 120.
- Tests: `node tests/unit/run.js` **58 tests** pass (new / changed: garden animals + initials, distinct initials per `initial` round,
  trampoline cap bounces, moss sponge (one rebound, calm < 0.8 s), hedgehog waddle + 120 px roll without slipping, butterfly flight /
  flap / hover / loop / fly-away / 14 s stay, outdoor rain landing on the lawn with splash rings, no pane particles, droplet splash bursts).
  Playtest `node tests/sim/hs_playtest.js --n 4 --jobs 4 --tag garden`: 304 sessions, 0 failed, exit 0, 0 land/splash mismatches,
  **0 weather faults** (outdoor rules: a `pane` particle, a back-layer drip (glass bead), an ambient ring off the lawn band / without
  rain, > 14 rings or a drop falling through the lawn is a fault); rain: ≈ 50 particles mean, ≤ 48 drops, ≈ 10 / 14 rings mean / max.



### QA / playtest tuning (2026-12-12)
`beatListen` 0.9 → 1.3 and `cardOut` 0.6 → 1.3 (the beat number is heard), `world.beatPromptStarted()` restarts the listen
window when the beat prompt really starts speaking (main `onVoiceStart`); `surpriseYoungAt` 1.0 → 4.2 and `surpriseRounds`
[1, 2] → [1] (no surprise mid-question; every chapter gets one); `introTime` 2.5 → 3.5 (the weather line is heard);
`chapterCap` 95 s (new: a chapter ends after `chapterMinRounds` when time + the chapter's mean round length would pass it)
with `chapterTimeLimit` 70 → 110 as the backstop; ages ≤ 4 get no "Next one!" opener (main `askText`). Landscape pot band
centred like portrait (`layoutTier`), small pots ≥ 116 logical px visible on phones, cookie lights r 34 on phones / 26
elsewhere and kept off the wall sconces (`world.setSconces(E.sconces)`), soap bubbles rise from the right-most sink
(`world.setSink(x, y)`, both called by the renderer).

## Kitchen band changes (DESIGN §K — overrides the ice-band text below where they differ)
Internal names / APIs / events are unchanged; only their meaning and a few numbers moved.
- **Content**: `TB.ANIMALS = ['cow','duck','pig','frog','sheep','hen','mouse']` (Tutu is the cat, so no cat). `TB.TOY_WORDS` EN cow,
  duck, pig, frog, sheep, hen, mouse → initials C D P F S H M (7 distinct); VI bò, vịt, heo, ếch, cừu, gà, chuột → B V H — C G C
  (ếch starts with Ê, not in the VI letter pool, so the frog sits out VI `initial` rounds; 5 distinct). `initialPool` EN 7 / VI 5 (both
  ≥ the 5-pot cap, so `initial` rounds are no longer shortened). All generator self-checks and colour-pair rules unchanged.
- **Shelves, not floes** (`cushion*` = the wall shelf + pot holder): `bobAmp` **1** px (was 3), `floeTiltAmp` **0.01** rad (was 0.03)
  — the pot rests still. `dent` = the sprung wooden plank: **`dentOmega` 11, `dentZeta` 0.35** (was 7 / 0.22): a tap dips it to ≈ 0.8,
  it springs back up past rest to ≈ −0.25, then one small dip, calm in ≈ 0.6–0.9 s (1–2 small bounces). `dentPx` 0.2 × cushionH,
  `dentUpK` 0.5 unchanged. **`rip`** = age of the flour puff from the pot holder: 1 on a landing / a strike on the shelf, linear → 0
  in **`ripT` 1.0 s** (was 1.2).
- **Lid jump** (art lift = 0.20·size·`skin`·|sin `skinPh`|): `skin` = **1** on a right tap, a beat-mode tap and every song / out strike,
  **`skinWrong` 0.55** on a wrong pot, `skinBrush` 0.5 on a brush, 0.4 per dots-count tick; decays linearly in `skinTime` 0.6 s.
  `skinPh` restarts at 0 on a fresh jump and runs at **`skinRate` 26 / √max(`skinRateMin` 0.2, skin)** rad/s (≈ 26 right after the
  hit → ≈ 58 at the end): the first hop lasts ≈ 0.12 s and the later hops get shorter, like a real lid clattering to rest.
- **`splash` event** unchanged (same id / x / y / v, right after every `land`) but it now means the **landing clatter**: main plays a
  soft lid clatter and calls `weather.burst(x, y, {kind: 'splash'})` = a small flour puff.
- **Fireflies = soap bubbles** (rainbow chapter): 5 bubbles, 0.35 s apart, `r` **20–35** (`bubbleR`, 40–70 px diameter), start at
  the **sink side** (x = stage right − 0…70, clamped inside the screen; y = groundY − r − 10…40) and rise to their anchors in
  `fireflyInTime` **2.2 s** (ease-out: buoyant, decelerating; ±`bubbleWobble` 12 px side wobble that calms on arrival); anchors need a
  gap ≥ 2·(35 + 14) + 8 = 106 px between pots (else the air above them); hover ±14 / ±10 px; new field `wobble` (±0.06, 1.7 Hz soap-film
  breathing — render may squash the disc by 1 ± wobble). Tap → `fireflyTap`: **pop** — stays put, glow 1.6 → 0, removed after
  `fireflyZip` × 0.5 = 0.4 s. Untapped after 14 s / at the next round → float up and away (vy → −`bubbleRise` 140 px/s, ±20 px/s sway,
  fade over 1.6 s). Hit r 40.
- **Weather particles** (§K.4; `Weather.SPRITES` = glint, mote, leaf, drop, sparkle, star, confetti_a, confetti_b, dot, dust, note —
  no drift / flake / splash): sunny `mote` 12 (flour motes, cream `#FFF4DC`, rise 4–10 px/s, sway 6–14 px) + `glint` 4 (upper half
  of the room, by the windows); breezy **`leaf`** 10 (size 14–24, enters at the left edge, vx = (60 + 320 wind) px/s ≈ 350 on a breezy day,
  flutter ±10–22 px, sinks 12–30 px/s, a gust lifts it, spins 2.5–6 rad/s × (0.6 + 0.6 wind) and flips (`flipX`) as it tumbles) + `mote`
  6; rain **`drop`** 40 with **`pane: true`** (streaks over the WHOLE screen width / height, 900–1200 px/s, vx = 320 wind + 30, rot =
  −atan2(vx, vy); no landing, no splash rings — the renderer clips them to the window panes) + **beads** kind **`drip`** 12 (sprite
  `drop`, upright, size 8–13, `pane: true`, slide down the glass in stick-slip jerks: vy = v0 (14–32) × (0.15 + 0.85 sin²), life 2–3 s,
  fade in / out); rainbow `sparkle` 8 + `mote` 8. Bursts: **`dust`** = cream-white flour puff (`#FFFFFF` / `#FFF8EC` / `#F6EBD8`, size
  16–30), **`splash`** = a small flour puff (default n 5, size 10–18, squeezed out sideways), the others as before. `setShore` / `setSea`
  kept for API compatibility but unused. `SPLASH_MAX` = 0.
- Tests: `node tests/unit/run.js` 57 tests (new / changed: farm-animal tables + initials, lid-jump strengths and phase rate, plank
  spring 1–2 bounces + calm < 1.2 s, ±1 px settle, bubbles from the sink side, leaves, pane rain + beads, flour bursts). Playtest
  `node tests/sim/hs_playtest.js --n 4 --jobs 4 --tag kitchen`: 304 sessions, 0 failed, 0 land/splash mismatches, 0 weather faults
  (a splash ring indoors now counts as one; the "rings" column = beads on the glass).

---

> **Ice band (DESIGN §0.4 / §0.5).** Forked from the cloud drums: the "cushions" are now round **ice floes floating on the sea**
> (field / API names unchanged: `cushion*`, `drawCushion`). New for the ice band: per drum `rip` (+ `_prip`) and `floeTilt`
> (+ `_pfloeTilt`); the floe dent spring tuned to float (ω 7, ζ 0.22 — it bobs 2–3 times); event **`splash {id, x, y, v}`** next to
> every `land`; `world.setWind(w)` + `w.wind` (lanterns lean and sway with the wind); weather **sunny → breezy → rain → rainbow**
> (§9); arctic animals (§8). Everything else (judging, beat mode, song, surprises, layout) is the cloud-drums contract below.


Owner: mechanics engineer. Code: `game/js/{rng,content,world,weather,bot}.js`. Contract: `docs/DESIGN.md` §2, §5.1–5.4.
Tests: `node tests/unit/run.js` (57 tests, ≈ 25 s: DESIGN §2 boxes on 16 named viewports × 5 ages × every drum count + the beat
layout, a real round of every pool topic per viewport × age incl. short rounds (≈ 1 100 layouts), 400 fuzzed viewports with insets /
measured HUD boxes, iPhone ≥ 100 css px hit circles, ≈ 97 000 generated rounds checked with an independent matcher, the bounce
physics (anticipation, peak, landing squash, dent, skin, tilt, settle), strike strengths, idle bob, judging core vs rim, swipes,
soft / hint / assist, the cymbal, dots count run, **beat mode** (count / beatGap / completion / card / nudge / assist / song),
song wave + cymbal, out, surprises, rotation mid-round on 8 orientation pairs, time limit, determinism, every topic × age
completable, 60 full bot sessions, floe float (rip / splash / dent bobs / floe tilt), wind on the lanterns, weather (moods, wind, rain
drops + splash rings, grey clouds, rainbow); `node tests/unit/run.js <name part>` runs a subset).
Sims (report-only, `tests/sim/`): `node tests/sim/hs_playtest.js [--n 60] [--ages 3,4] [--models typical,slow3,…] [--jobs 2]
[--config '{…}'] [--tag x]` (→ `tests/sim/out/hs_<tag>.md`; runs `TB.Weather` beside the world like main.js — setWeather per chapter,
`world.setWind(ambient.wind)` every frame, a `splash` burst per splash event; exit 1 on a stuck round / stuck state / NaN / a standing
drum off screen / a `land` without its `splash` / a weather fault (wind outside 0..1, > 120 particles, NaN particle)), `node tests/sim/content_stats.js [chapters]`; `hs_browser.js` / `hs_browser_vp.js` / `hs_voicelog.js` drive the real
page in Playwright (`?bot=1`).

## 1. Conventions
- Logical px (short side 720), seconds, radians, y DOWN, `tilt > 0` clockwise (the drum top leans RIGHT). **Screen space = world
  space** (no camera).
- `update(dt)` runs fixed sub-steps of `CONFIG.step = 1/120 s` (dt capped at 1 s per call, so `?speed=N` works). At the start of
  every sub-step each moving value is copied into its `_p` twin; render `v = _v + (v − _v)·w.alpha`.
- Determinism: content, the surprise round and its type use the world's seeded `TB.RNG`; cosmetic randomness (idle wiggles,
  surprise details, blinks) a second seeded generator; pad heights and cushion bob phases generators seeded by the round. Same
  seed + the same inputs on the same sub-steps → the same events whatever the frame size.
- Motion = exact ballistic hops (`hop += v·h + ½a·h²`), damped springs (`spring(o, k, kv, target, ω, ζ, h)`), parabolic arcs
  (`World.arc`). `World.kickFor(peak, ω, ζ)` gives the initial velocity whose first spring peak is `peak`.
- The world never needs `drum_art.js`; when `TB.DrumArt.bodyBox(thing, size)` is loaded **and returns `cy < 0`** (the new
  bottom-anchor contract) it uses the real `{w, h, cy}`, else an estimate: drum / shape / dots / glyph w 1.0 h 0.86, animal w 0.9
  h 1.0, big w 1.0 h 0.95 (× size), cy = −h/2.

## 2. Public API (`TB.World`)
`new TB.World({seed, age, lang, width, height, ins, config, hudKeep})`, `setViewport(W, H, ins)` (no-op when nothing changed; set
`world.hudKeep = [{x,y,w,h}…]` then call it again), `setAge` / `setLang` (apply at the next `newSession`), `newSession({lastTopics})`,
`levels`, `startLevel(i)`, `update(dt)`, `drainEvents()`, `skipTalk()`, `resetNudges()`, `talkAnswer(choiceId)` → bool,
`hint()` → `{drum}` | `{song:true}` | null, `prompt()` → `{promptKey, params, mode, step, nameKind, nameValue, need}` in enter / play,
`cancelDrag()`, `drumById(id)`.
Fields: `layout, hudKeep, state, phase, level, topic, round, cur, step, stepInfo, roundsPerLevel, stars, levelStars, roundStars,
misses, talk, talkAnswered, alpha, stateTime, phaseTime, interactive, weather (= level % 4), drums, lanterns, card, cymbal, tutu,
lamb, bird, fireflies, notes, hintHand, songs, assistId, finger`.

**States / phases.** `menu → intro (2.5 s) → round [enter → play] → roundDone [song → out] → … → talk → levelDone (3.6 s) → … →
sessionDone`. During song and out the state is `roundDone`. `interactive` = state `round`, phase `play`, the step still open.

**Input (one active pointer; a gesture = down … up)** — logical px:
- `pointerDown(x, y)` → `'drum'` (first contact: struck + judged; beat mode: a beat) | `'song'` (started the wave) | `'brush'`
  (a drum struck outside the judged moment: enter, out, the wave, a drum already rung right) | `'lamb'` | `'bird'` | `'firefly'` |
  `'tutu'` (poke on release) | `'cymbal'` (a soft crash) | `'soft'` (nothing / the stage / the sky) | `'early'` (enter, nothing
  under the finger) | null. Priority: **drum > surprises > Tutu > cymbal > soft**.
- Hit test: circle at the body centre (current, hopped + tilted) r = 0.6 × size + hitPad (14; phones / tall screens hitPad grows
  so the diameter is ≥ 200 logical — **per drum, the small one too** (`layout.hitMin` 100) ≥ 100 css px even on a 360 px tall phone) **plus the cushion box** (`padX ± cushionW/2`, `padY … padY +
  cushionH`, + 6 px); nearest body centre wins. The **core** r = 0.42 × size + 8 is judged at once.
- Strike direction: finger left of the body centre → the drum leans right (`dir = +1`), i.e. away from the finger. A slide uses
  the finger's horizontal direction. Strength: tap 1; swipe `clamp(speed / swipeRef 900, 0.6, 1.6)`; rate-limited 0.18 s per drum.
- **Judging ("judge the core, brush the rim", `fairSwipe: true`)**: a press on a drum's core is judged at once (asked → right;
  another → wrong). A press on the RIM (gap, cushion) booms softly (brush) and defers: a tap (release / touchcancel before moving
  24 px) judges that drum; a slide judges the first CORE it enters. After the judged contact every further contact is a brush.
  Drums already rung right are brushes. In **beat mode fair judging is off**: every touch on the big drum is a beat.
- **No progress** (counts toward hint / assist, never a miss): a wrong judged contact; a soft press that never touched a drum; a
  slide that only brushed rims / drums already rung (released without a judged contact).
- A judged contact during the gap after a right note (no dots count running, not the last step) starts the next step (its `ask`).
  In beat mode the big drum is `done` during the gap, so extra beats only boom until the next ask.
- **Assist** (after 3 presses without progress at ages ≤ 4, else 6): `w.assistId` = the asked drum (glow 1); the next press in
  `layout.band` — or the next first contact of a slide — strikes the asked drum (`assist {id, from}` then `right` / a beat). An
  assisted note caps the round at 2★.

**Test hooks (logical px):** `drumHit(id)` → `{x, y, r}`, `tutuHit()` / `cymbalHit()` → `{x, y, w, h (top-left box), cx, cy}`,
`stageHit()` → `{x0, x1, y (mean cushion top), band}`, `lambHit()` / `birdHit()` / `fireflyHit()` → `{x, y, r}` | null (only while
tappable and not under a drum), `answer()` → `{drum}` (beat mode: the big drum until the count is done) | `{song:true}` | null,
`_drumMidY()`. Statics: `World.logicalSize(cssW, cssH)`, `World.computeLayout(W, H, ins, cfg, age, hudKeep, n, kMax, beat)`,
`World.padsFor(L, n, cfg, seed, sizes)`, `World.lanternsFor(L, n)`, `World.bodyBox(thing, size)`, `World.kickFor`, `World.arc`,
`World.segHit`.

## 3. Render contract (what render.js reads; everything else is internal)
Draw order: **sky → sun / moon / stars → clouds → far → mid → ground → back particles → cymbal → Tutu → garland + lanterns →
cushions → drums → card → notes → surprises → hint hand → front particles → fx**. Interpolate every field that has a `_p` twin.
```
w.layout   W, H, ins, portrait, tall (H/W > 1.6), phone (long/short > 1.9), groundY, bubble {x,y,w,h}, hud {x,y,w,h},
           tutu {x, y (FEET), h, w}, tutuBox, cymbal {x, y (stand foot on the ground), s, w 120·s, h 140·s} (the art must fit that
           box), cymbalBox, stage {x0, x1, y (mean cushion top)}, pads [{x, y (rest cushion top)}], cushion {w 1.25·item, h 0.32·item},
           garland {x0, x1, y, sag 22}, lanterns [{x, y}], item, n, zig, hitPad, beat null | {size, cardH, cardW, mode 'above'|'side'},
           band {x,y,w,h} (the drum band: soft-vs-stage, assist presses, the song press), lanternBottom, keep [bubble, hud, hudKeep…]
weather    TB.Weather (§9). main calls world.setWind(weather.ambient.wind) EVERY frame (before world.update). fireAt is kept but
           unused (ambient.fire is a constant 0.2).
w.wind     0..1 (what setWind got) → DrumArt.drawGarland(..., {t, wind}) and drawCushion(..., {wind}).
w.cymbal   {tilt rad (+_ptilt), ring 0..1} → DrumArt.drawCymbal(ctx, layout.cymbal, {tilt, ring, night, t})
w.tutu     x, y (feet), h, w, mood idle|talk|happy|cheer|think|oops|wave|point|dance|beat, moodT, blink, look −1..1, hop 0..1 (+_phop)
           → characters/tutu_<mood>.svg, feet anchor (150, 292), lifted by hop × 18 px; 'beat' alternates with 'idle' while drumming.
w.lanterns [{x, y, lit 0..1 (+_plit), color (answer key | null), swing rad (+_pswing; |swing| ≤ lanternSwingMax 0.45; includes the
           wind lean + sway), flash 0..1}] → DrumArt.drawGarland(ctx, layout.garland, w.lanterns, {t, wind: w.wind}); (x, y) = the
           lantern centre on the string; it rotates by swing about its top.
w.drums    (pad order) for each with state ≠ 'gone':
             DrumArt.drawCushion(ctx, padX, padY, cushionW, {dent: max(0, dent), rip, tilt: floeTilt, wind: w.wind, t, pop:
               cushionPop, alpha})                                                                        when cushionPop > 0
               (padY already contains the bob AND the dent sink / lift: the floe TOP must be drawn at padY; `dent` only moves the
               waterline up the floe's side + droplets; `rip` draws the ripple rings on the water around the floe)
             translate(x, y) rotate(tilt + floeTilt) globalAlpha × alpha → DrumArt.drawDrum(ctx, thing, size, {glow, ring, dull,
               sq, skin, skinPh, dim, pop, count, sing})                                                  when pop > 0
           fields: x, y (drum ANCHOR = bottom centre: padY − hop, + out sway), padX, padY (cushion top incl. bob + dent sink), size,
           cushionW, cushionH, sq (1 rest, ≈ 0.86 anticipation, ≈ 0.8 landing, ≈ 1.07 stretch), skin 0..1, skinPh rad, tilt rad,
           dent ≈ −0.5..1 (negative = the floe bobs up past rest: padY rises by dentUpK × …; pass max(0, dent) to the art),
           rip 0..1 (1 = a fresh splash: landing or a strike on the floe; linear → 0 in ripT 1.2 s), floeTilt rad (±0.03 idle
           rock; the drum's body centre cx/cy already turns with tilt + floeTilt), cushionPop 0..1
           (overshoots to ≈ 1.12 on enter), pop 0|1, alpha 0..1 (out fade), ring 0..1 (decays 0.8 s), dull 0|1, glow 0..1,
           count −1 | 0..n (dots drum: lit dots), dim; twins _px _py _ppadY _psq _ptilt _pdent _pskin _ppop _pcushionPop _palpha
           _prip _pfloeTilt.
           sing = 1 while ring > 0.5 for animal drums is a render choice (not a world field).
w.card     null | {x, y (CENTRE), w, h, n, lit (dots lit so far), pop 0..1.12 (+_ppop), flash 0..1, mode 'above'|'side'} →
           DrumArt.drawCard(ctx, x, y, n, {lit, pop, flash, size: h})
w.notes    [{x, y (+_px _py), alpha, rot, color, lantern, note}] → DrumArt.drawNote(ctx, x, y, 34, {color, alpha, rot})
w.lamb     {x, y (feet on the ground line), dir −1|1 (flip the RIGHT-facing art when −1), step 0..1, ball 0..1 (+_pball;
           cross-fade lamb.svg → lamb_ball.svg + squash), roll rad (+_proll), sniff 0..1, state 'walk'|'sniff'|'ball'|'leave'} —
           bottom anchor (80, 116), drawn ≈ 120 px wide.
w.bird     {x, y (feet; on the lantern string while perched), dir −1|1 (art faces LEFT: flip when 1), hop 0..1, sing 0..1
           (bird_sing.svg while > 0.2), flap 0..1, state 'fly'|'perch'|'leave'} — feet anchor (60, 96), ≈ 84 px wide.
w.fireflies [{x, y (+_px _py), r 20–35 (soap bubble radius), glow 0..1.6, wobble ±0.06, state 'in'|'drift'|'zip', tapped?}] → DrumArt.drawFirefly(ctx, x, y, r, glow)
w.hintHand {x, y (fingertip, +_px _py), press 0..1, alpha, mode 'tap'|'swipe', id} → DrumArt.drawGhostHand(ctx, 96, press)
```

## 4. Layout (DESIGN §2) — `computeLayout(W, H, ins, cfg, age, hudKeep, n, kMax, beat)`
- Bubble / HUD as before (landscape 24, 18, ≤ 560 × 134; portrait full width at ins.top + 110, h 124; a measured HUD narrows /
  pushes the bubble). Tutu: landscape x = ins.left + 118, h 230; portrait x = ins.left + 104, h 200 (230 tall); feet y = groundY − 4.
- **Cymbal**: landscape x = tutu.x + 180 (clear of Tutu's stick), s 1; portrait x = W − ins.right − 120, s 1.1; y = groundY − 6; box 120 × 140 × s.
- **Stage**: landscape x0 = ins.left + 250, x1 = W − ins.right − 40; portrait x0 = ins.left + 36, x1 = W − ins.right − 36.
- **Garland** (no posts): x0 = ins.left + 60, x1 = W − ins.right − 60, y = max(bubble bottom, top keep boxes) + 46 (landscape) / + 84
  (portrait: the perched bird stays clear of the bubble; a very short portrait falls back to + 46), sag 22. `lanternBottom` = y + 22
  + 34; **topLimit** = max(lanternBottom + 14, bubble bottom + 8): every drum's hit circle top stays below it.
- **Floor** (the lowest cushion bottom): landscape groundY − 110 (the lamb walks below the drums); portrait min(Tutu's head, cymbal
  top, ground) − 40. Landscape: a pad whose cushion is over the cymbal keeps its cushion bottom ≥ 20 px above the cymbal top (on a
  screen too short for that the stage starts right of the cymbal: `layout.cymShift`).
- **Sized per round** for its real drum count n and its biggest size factor kMax (the size topic's big drum 1.25; between rounds
  maxDrums[age], 1). u = kMax × item, foot = 1.25 u. Tiers (first that fits): zig-zag (portrait, n ≥ 3, item = min(cap, usable /
  (kMax (0.95 (n − 1) + 1.25))) when ≥ 8 px bigger than the row) → row item = min(cap, usable / (kMax (1.3 (n − 1) + 1.25))) →
  itemMin at 1.3 → itemMin at 1.18 → (odd viewports only) squeezed. cap = itemCapTall 170 then itemCap 150 on tall portrait, 150 on phones, else the age's item
  (112 / 112 / 112 / 104 / 104). A tier fits when the span ≤ usable and the vertical band [highest pad whose hit circle stays below
  topLimit … lowest pad whose cushion stays above the floor] holds the stagger (±28; else one height, `layout.tight`) or the zig-zag.
- **Drum cap**: ages ≥ 5 on phones / tall portrait screens get ≤ 4 drums (`phoneMaxDrums`, passed to `makeRound({maxDrums})`; dots and
  letters stay big). A rotation mid-round keeps the round's drums (5 still fit in a zig-zag).
- **Portrait centring**: the band (row / zig-zag / beat drum + card) is centred between `lanternBottom` and the floor, clamped to the
  allowed pad range (QA visual P2-7). Size rounds (kMax > 1) never zig-zag and stand on **one line** (`pads[i].flat`).
- **Pads** (`padsFor`): centred on the stage, spacing clamp((usable − foot) / (n − 1), spK·u, 1.7 u) (zig ≤ 1.3 u); heights from the
  round seed: row = base ± 28 with neighbours ≥ 24 apart; zig-zag = alternate high / low rows 1.35 u + 56 apart (± 8 jitter) so a
  hopping low drum never touches the high neighbour's cushion; then clipped per drum to its own [lo, hi] (`pads[i].clipped`).
- **Beat mode** (n = 1, `beat`): the big drum `size = round(item × 1.45)`. The card (h 140; **170 on phones / tall**) goes **above**
  the drum (card bottom = drum top − hopMax 30 − the sound rings 0.3 × size − cardGap 24, card top ≥ lanternBottom + 8) if that fits with
  a drum ≥ 1.3 × item (the card may shrink to 110); otherwise the card goes **beside** it (right, gap 30 + 0.15 × size, card centre at the body centre; the pair is centred on the stage; the drum shrinks
  only as needed, never below item).
- Results: iPad 1180×820 112 for ≤ 5 drums (hit Ø 185 css), beat 162 + card beside; iPad 820×1180 112 (≤ 4), 104 / 100 for 5,
  beat 146 + card above (110); iPhone 393×852 150 (82 css, hit Ø 114 css) for 2–3 in a row and 4 in a zig-zag, 128 (hit Ø 100 css)
  for 5 in a zig-zag, beat 218 (119 css) + card above; iPhone 852×393 150 for every n, beat 192 + card beside.

## 5. Motion (all numbers are `TB.CONFIG`)
- **Strike** (`_strike(c, dir, strength, kind)`): on the cushion → **anticipation**: the squash spring is kicked to ≈ 0.86 and the
  cushion dents 0.25 for `windup` 0.06 s, then the hop launches with v = √(2 g peak); in the air → no windup, a boost up to the same
  apex (repeated strikes never stack higher than the peak). gravity 2600 px/s². Peaks: tap `hopTap 22 × strength` (clamp 8–30),
  strong swipe 30, brush 14, wrong 10, song 26, out 18. Skin = 1 (brush 0.5), decays linearly in 0.6 s, skinPh += 40 rad/s. Tilt
  spring ω 9, ζ 0.3 kicked to a first peak of 0.12 × min(1.3, strength) rad (brush × 0.6, wrong × 1.5), |tilt| ≤ 0.35. ring = 1
  (wrong 0.5 + dull 1; brush 0.6) decaying over 0.8 s.
- While airborne the squash target stretches: 1 + 0.07 × clamp(vy / v₂₂, −1, 1) (≈ 1.07 rising, ≈ 0.93 falling).
- **Landing**: impact k = v / v₂₂ → squash kick to a first dip of clamp(0.17 k, 0.04, 0.26) (a tap lands at ≈ 0.78–0.8), floe
  dent kick clamp(0.9 k, 0.15, 1) (**ice band: spring `dentOmega` 7, `dentZeta` 0.22** — a floating floe: it sinks, bobs back up
  past rest to ≈ −0.44, down again ≈ 0.2, … 2–3 visible bobs, calm after ≈ 3 s; `dentMin` −0.5); the floe top (padY) and the drum
  on it sink by dent × `dentPx` 0.2 × cushionH, or rise by `dentUpK` 0.5 × as much while dent < 0; **rip = 1**; events `land` and
  **`splash`** (same id / x / y / v). The windup on the floe (a strike while standing) kicks the dent 0.25 and also sets rip = 1
  (no event). rip decays linearly over `ripT` 1.2 s. Squash spring ω 18, ζ 0.3, sq ∈ [0.66, 1.3].
- **Idle**: each floe bobs ±3 px (sin, period 2.6–3.4 s, own phase; × cushionPop) and rocks **floeTilt = ±`floeTiltAmp` 0.03 rad**
  (period = bob period × `floeTiltK` 1.37, own phase; × cushionPop); the drum rides both (its anchor moves with padY, its body turns
  by tilt + floeTilt). **Wind**: every lantern's swing spring (ω 5, ζ 0.12) follows the target `windLean` 0.05 × wind + `windSway`
  0.035 × (1 + `windSwayK` 2 × wind) × sin(2π t / T + φ) (T 2.2–3 s, own phase φ), so the garland leans downwind (right) and sways
  2.8× more on a breezy day (wind 0.9); kicks (notes, song, soft presses) add on top; |swing| ≤ `lanternSwingMax` 0.45. Every 1.2–3 s one
  standing drum gets a tiny tilt wiggle (≤ 0.025 rad). A soft press jiggles every cushion (dent 0.15), wobbles every drum (tilt 0.03)
  and sways the lanterns.
- **Enter**: cushion i puffs in at 0.05 + 0.1 i s (back-out ease 0.32 s, overshoot ≈ 1.12); drum i is released at
  0.05 + 0.1 (n − 1) + 0.12 + 0.14 i s with its bottom 40 px above the top edge, falling at 600 px/s + gravity → lands (squash 0.74,
  dent 1) → `drumIn` + `land`, state `stand`. The ask comes at max(1.2 s, last landing + 0.25 s).
- **Right note**: glow flash 1 s; a note flies on a parabola (apex 90 px above the higher end) to the next lantern in 0.7 s; the
  lantern lights (rate 3 /s), flashes 0.6 s and swings (spring ω 5, ζ 0.12, kick 0.22 rad). A right **dots** drum then lights its
  dots 1..n, 0.5 s apart (`count`, a little skin ripple + tilt each); the next ask waits for that run.
- **Beat mode** (`step.mode 'beat'`, count at ages ≤ 4): at the ask `w.card` pops up (back-out 0.25 s). A touch on the big drum ≥
  `beatListen` 0.9 s after the ask (the child hears the number first: QA playtest P1-1; earlier touches boom as `ring {brush, beat}`)
  and ≥ `beatGap` 0.2 s after the last counted beat → `ring {judged, beat}` + `count {i, n, beat}`, card.lit = i, card.flash = 1 (decays
  0.4 s), Tutu `beat`; faster touches → `ring {brush, beat}` (boom, no count). Beat i = n → `right {count: {n}, beat}` → note → lantern
  → `stepDone`; the card pops away after 0.6 s (0.2 s), the next ask after askGap 1 s + 0.8 s. A partial count with no finger down
  → `beatNudge` after 4 s, then × 1.5 backoff (6, 9 …; it is an idle nudge: the 2nd one also hints). Touches beside the drum are soft.
- **Song**: `songAsk` 0.5 s after `roundDone`; the swipe hand loops (2 s); a touch on any drum, a press in the drum band or songWait
  6 s (the VI song ask is 4.7 s long) → the wave: every drum left → right, 0.18 s apart (`song` strike, hop 26; beat mode: the big drum × 3, 0.3 s apart, the steps'
  climbing notes), each lantern flashes in turn, Tutu `beat` / `idle`; **`cymbal`** 0.25 s after the last note (w.cymbal tilt spring
  ω 7, ζ 0.15 kicked to 0.32 rad, ring 1 decaying 1.2 s; Tutu `cheer`); `songDone` 0.6 s later. A cymbal tap: kick 0.14, ring 0.5.
- **Out**: distractors first, 0.08 s apart: a last hop (peak 18, with anticipation), after its apex the drum floats away upward
  (+1500 px/s²) with a ±10 px sway, fading (alpha 1 → 0 between 0.25 and 0.7 s); its cushion puffs away (0.12 → 0.4 s). The next
  round after max(0.9 s, the last one gone).
- **Surprises stay** through the song and out and leave when the next round starts (`_nextRound`); at ages ≤ 4 they spawn 1 s
  after the first ask and the lamb starts just inside the right edge (30 px), so 3–4-year-olds see them (QA functional P2-1). On phones
  / tall screens the lamb and bird hit circles are r 92 (≥ 100 css).
- **Lamb**: 70 px/s along groundY − 8 from the right, sniffs 7 s at the spot nearest the middle ≥ 90 px right of Tutu's box and ≥
  cymbal w/2 + 80 from the cymbal, leaves right at 1.6 × speed. Tap: puffs into a ball (0.25 s), rolls 40 px without slipping
  (r 30), un-puffs (0.35 s). Hit circle r 58 at y − 34.
- **Bird**: flies in on an arc (1.1 s) to the middle of the widest gap between lanterns on the garland string whose 84 × 72 bird box
  is clear of the bubble / HUD; feet follow the string's sag; hops every 0.9–2 s (0.3 s, 14 px) within the gap, stays 7 s, leaves
  up-left. Tap: sings 1 s (the last note struck). Hit r 48 at y − 30.
- **Fireflies** (twinkle stars): 5, 0.35 s apart, drift down (1.6 s) to anchors in the free horizontal gaps between drums / the card
  at body height (≥ 76 px wide) and in the sky between the lanterns and the drum tops, wander ±18 / ±12 px; after 14 s or a tap
  they flare and zip off (0.8 s). Hit r 40.
- **Ghost hand**: tap mode (1.6 s cycle, 3.2 s long) glides in from (+70, +110), taps the moving drum twice, drifts back fading.

## 6. Rounds, help, stars
- Rounds per chapter 4; after ≥ 2 rounds once the chapter passed 70 s (playtest R1; was 75) → Talk time. A round starting later than [–, 30, 48, 62] s
  into the chapter is short (2 targets; beat: 2 steps).
- Stars 3 / 2 / 1 for 0 / 1 / ≥ 2 misses, at most 2 when a note was assisted; +1 for a right Talk answer. Only wrong judged
  contacts are misses (never in beat mode).
- No progress: 2 → hint (cooldown 6 s), 3 (ages ≤ 4) / 6 → assist. Idle (no finger down) 12 → 18 → 27 → 30 → 30 s (`idle {n}`;
  beat partial count: `beatNudge` 4 → 6 → 9 …), the 2nd also hints. Talk re-asks every 12 s, glows after the 2nd, Tutu answers 12 s
  after the 3rd.
- The next round never opens with the answer asked last (beat: the first n ≠ the previous round's last n); never the same set twice
  in a chapter (a beat round's key includes its n sequence).
- Surprises: one round per chapter (round 1 or 2); chapters 0–2 alternate lamb / bird, chapter 3 (night) = fireflies; spawn 3–5 s
  after the first ask, never later than max(2, notes × 1.8 − 1) s (notes = lanterns: one per beat step); they leave at the song.

## 7. Events (every positional event carries x, y in logical px)
| event | payload | when |
|---|---|---|
| `session` | levels | newSession |
| `level` | level, topic, weather | a chapter starts (intro) |
| `round` | round, topic, surprise, drums, lanterns, steps, mode ('find'\|'findAll'\|'beat'), short, key, x, y | the cushions start to pop |
| `drumIn` | id, i, x, y (body centre) | a falling drum lands on its cushion (enter) |
| **`land`** (new) | id, x, y (cushion top centre), v (impact ≈ 1 for a tap, ≈ 5–7 on enter) | every landing (dust / cushion "poof") |
| **`splash`** (= landing clatter) | id, x, y (pot-holder top centre = land's), v | right after every `land`: main plays a lid clatter, weather.burst(x, y, {kind:'splash'}) (small flour puff) |
| `ask` | promptKey, params, mode, step, steps, first, round, nameKind, nameValue, need, x, y (Tutu's mouth) | a step opens |
| `ring` | id, thing, note, x, y, strength (1 tap, 0.6–1.6 swipe, 0.6 brush), judged, swipe, dull?, brush?, **beat?** | every strike (beat mode: the step's note) |
| `right` | id, thing, note, step, lantern, x, y, count? {n}, all? {i, n}, **beat?** | right after its `ring` (beat: after the n-th `count`) |
| `wrong` | id, thing, got {nameKind, nameValue, kind, color, shape, n, animal, text, size}, want {nameKind, nameValue, promptKey, params}, streak, misses, x, y | after its dull `ring` (never in beat mode) |
| `count` | id, i (1-based), n, x, y, **beat?** | beat mode: every counted beat (BEFORE `right`); dots drum: dot i lights (0.5 s apart, AFTER `right`) |
| **`beatNudge`** (new) | i, n, id, idleN, promptKey, params, mode, step, x, y | beat mode: a partial count, 4 s idle (then backoff), instead of `idle` |
| `lantern` | i, color, note, x, y | the note arrives, the lantern lights |
| `stepDone` | step, steps, last, x, y | the step's targets are all rung / the count is complete |
| `soft` | kind 'sky'\|**'stage'**\|'early', x, y | press on nothing ('beam' → 'stage') |
| **`cymbalTap`** (new) | x, y (cymbal top) | the cymbal box tapped (never soft, never progress) |
| `hint` | id, mode 'tap', x, y, want, idle? | 2 no-progress / 2nd idle / hint() |
| `assistArmed` | id, x, y | the asked drum glows big |
| `assist` | id, from (drum id under the finger \| null), x, y | the assisted strike (before `right` / `count`) |
| `idle` | n, promptKey, params, mode, step | nudges |
| `pokeTutu` | promptKey, params, mode, step, x, y | Tutu tapped in a round |
| `roundDone` | round, stars, misses, x, y | all notes in → state roundDone, phase song |
| `songAsk` | x, y | 0.5 s later |
| `songNote` | id, i, n, note, x, y | each wave strike (always left → right; beat mode 3 strikes of the big drum) |
| **`cymbal`** (new) | x, y (cymbal top) | 0.25 s after the last song note: the crash |
| `songDone` | auto, x, y | 0.6 s after the cymbal |
| `drumsOut` | x, y | the out phase (the tune is in `w.songs`) |
| `lamb` / `lambTap` | x, y | appears / tapped |
| `bird` / `birdTap` | x, y (perch) / note, x, y | appears / tapped |
| `fireflies` / `fireflyTap` | n, x, y / x, y | appear / tapped |
| `talk`, `talkAsk`, `talkResult`, `levelDone`, `sessionDone` | talk / talk, n, glowAnswer / correct, choiceId, answerId, auto / level, stars / stars, songs | as before |
`w.songs[] = {level, round, topic, notes: [note index…] (climbing; beat mode: one per step), colors: [answer key | null…]}`.

## 8. Content (`TB.Content`, DESIGN §5.1)
- Kinds `drum` (colours, size), `shape` (shapes, shapes5), `big` (beat mode), `dots`, `animal`, `glyph`. **`TB.ANIMALS` = seal,
  walrus, owl, wolf, bear, fox** (arctic; no penguin — Tutu is one). `TB.TOY_WORDS` EN seal, walrus, owl, wolf, bear, fox → initials
  S W O W B F (5 distinct); VI hải cẩu, hải mã, cú tuyết, sói, gấu trắng, cáo tuyết → H H C S G C (4 distinct). An `initial` round holds
  animals with distinct initials, so `Content.initialPool(lang)` caps it: EN 4 + 1, **VI 3 targets + 1 distractor** (validate allows it).
- **size**: a big (1.25) and a small (0.75) drum of one colour; from round 2 the distractor is a **mid-size (1.0) drum of another
  clash-free colour** (`size 'mid'`, named by its colour) — not an animal drum (QA visual P2-3).
- Drums per round: warm-up 2 + 0; age 3: 2 (+1 from round 2, not in chapter 1); age 4: 3 + 1 (chapter 1: 3 + 0); age 5: 3–4 + 1;
  6+: 4 + 1; short 2; oddeven 2–3 + 1–2; colours below 5: ≤ 3 colours. Order = pad order (shuffled). Every find step: exactly one
  drum not rung yet matches (validated with an independent matcher).
- **count**: age 3 never (not in its pool); **age 4 = beat mode**: `drums = [{id, thing {kind 'big', big, nameKind 'number',
  nameValue = the first n}, target}]`, steps `{mode 'beat', targets [id], need n, promptKey 'p.beat', params {n}, nameKind 'number',
  nameValue n, note}`; warm-up n = 1, 2; later 3 steps (2 when short) of distinct n in **2–5** with one ≥ 3; the step notes climb; the
  drum's note = the first step's; `song` = the big drum once per step. Age 5+ = dots drums (`p.count {n, kind 'dots'}`, 1–10 / 12,
  no neighbours at 5).
- Talk: pictures only for ages ≤ 5; count shows a **dots drum** and offers `{kind:'number', n}` icons (≤ 5 at age 4);
  `talk.colors` shows a colour drum; 2 choices at age 3 (except glyph topics).

## 9. Weather (`TB.Weather`, DESIGN §0.4) — the cloud-drums API, ported from ../monkey-rain-garden
`setWeather(0..3)` = **sunny, breezy, rain, rainbow** (`Weather.NAMES`; 2.5 s crossfade of every ambient number + colour),
`setShore(y0, y1)` (alias setLawn / setWater; default groundY − min(70, 0.1 H) … groundY − 2), `setSea(y0, y1)` (default
0.62 groundY … the shore band), `fireAt(x, y)` (kept, unused), `burst(x, y, {kind: stars|sparkle|notes|confetti|dust|dots|splash, n,
color})`, `addDust` (snow puff), `setParty`, `resize`. Ambient cap 56, hard cap 120, ambient splash rings ≤ 14.
- Skies (top → bottom): sunny `#8FD3F5 → #E6F7FF`, breezy `#A9C9E6 → #EAF2FA`, rain `#8C9DB4 → #C9D4E2` (tint rgba(70,82,104,.1)),
  rainbow `#9FD8F2 → #F1FAFF`. `ambient`: light 1 / 0.95 / 0.78 / 1, darkness (rain 0.12), sunA 1 / 0.9 / 0.12 / 0.95, **moonA = starsA =
  0**, **fire 0.2** (constant), **wind 0..1** (mood level 0.15 / 0.9 / 0.4 / 0.15 × (1 ± 0.15 wander) + gusts every 4–7 s; always blowing
  RIGHT), gust 0..1, **rain** 0..1 (follows the crossfade into / out of the rain chapter), **rainbowA** 0..0.75 (fades in over 3 s in the
  rainbow chapter; `rainbow` alias), **cloudGrey** 0 / 0.12 / 1 / 0.15, mood / env / envFrom / envMix / moodIndex / party. `stars` = [].
- Clouds: 6 (`cloud_a` / `cloud_b`); shown 3 / 5 / 6 / 3; drift right (v × cloudSpeed 1 / 3.2 / 0.8 / 1 + 30 × wind); per-cloud
  **`grey` 0..1** follows cloudGrey (lag ≈ 1 s) and swells the cloud (s = s0 × (1 + 0.25 grey)) — render tints by grey.
- Particles (sprite = `particles/<name>.svg`; `Weather.SPRITES` = glint, mote, drift, flake, drop, splash, sparkle, star, confetti_a,
  confetti_b, dot, dust, note): sunny `glint` (twinkles on the snowy shore band) + `mote`; breezy `drift` (snow puffs blown right at
  (80 + 300 wind) px/s, bob, spin) + `flake` (falls 28–46 px/s, drifts 120 × wind); rain `drop` (40 streaks, size 18–28, 900–1200
  px/s, vx = (320 wind + 30), `rot = −atan2(vx, vy)` so the streak leans with its fall; each lands at a random y — 60 % on the shore
  band, 40 % on the sea — leaving a `splash` ring, kind 'ring', that grows × 2.6 and fades in 0.25–0.38 s); rainbow `sparkle` (twinkle in
  the air) + slow `flake`. Bursts: `splash` = a front ring (22 px, 0.5 s) + n − 1 droplets (`drop` sprite, kind 'drip', thrown up,
  gravity 1300, pointing along their flight); `dust` = white / ice-blue snow puffs drifting with the wind; the others as before.

## 10. Bot (`TB.Bot`, DESIGN §5.4)
Waits 0.8–2.2 s × (1.3 − 0.5 skill) after an ask, touches the asked drum with p = skill (always with a hint / the assist), else
another standing drum: a tap (± 0.3 r); surprises are tapped (p 0.6 per round) ≈ 0.2 s after they become tappable, also during the song; or (p 0.25) a swipe that starts just outside the drum. **Beat mode**: taps the big drum with
0.35–0.7 s gaps; per beat p = 0.5 (1 − skill) a pause of 1.5–5 s (→ `beatNudge`), else p = 0.5 (1 − skill) a too-fast double tap
0.08–0.15 s (only booms). Stats add `beats, counts, beatPauses, beatDoubles`. Song: a band swipe after 0.6–2 s (p 0.8) or waits for
the auto wave. Talk right with p = skill. Taps surprises with p 0.6 per round.

## 11. Playtest (`hs_playtest.js --n 20`, 1 060 sessions, 12 models, 1/30 s frames, 5 viewports, EN / VI)
Ice band fork (`--n 20 --jobs 4 --tag ice`, 1 140 sessions, weather + wind running): exit 0, 0 failed / NaN / stuck / off screen,
0 land-without-splash, 0 weather faults, max wind 1.00, max lantern swing 0.449 rad (the 0.45 cap: kicks on a gusty breezy day);
typical 3 / 4 6.1 / 6.4 min, typical 5–7 5.7–6.3, slow3 7.0 / 7.0 — unchanged from the cloud drums.
After the QA round (beatListen, songWait 6, beat n 2–5, phones ≤ 4 drums, hit Ø 200, surprises stay): exit 0, typical 3 / 4 6.1 /
6.4 min (chapter 88 / 92 s, 3★ 63 / 73 %), typical 5–7 5.7–6.4 min, slow3 7.0 (7.6) / 7.1 (7.8), slow3 auto songs 31 / 33 % (was 38–46).
Before it:
All models: **0 failed / stuck states / NaN / standing drums off screen, 0 rounds > 120 s**; max hop 30 px.
| model | age | session min (p90) | chapter s | 3★ % | assist rounds % | beats counted / too fast / nudges |
|---|---|---|---|---|---|---|
| typical | 3 / 4 | 6.0 (6.3) / 6.3 (6.5) | 86 / 90 | 67 / 76 | 1 / 1 | – / 412 / 3 / 11 |
| typical | 5–7 | 5.8–6.4 (≤ 6.6) | 84–92 | 72–80 | 0 | – |
| slow3 | 3 / 4 | 7.0 (7.6) / 7.1 (7.8) | 101 / 102 | 57 / 58 | 5 / 6 | – / 292 / 0 / 32 |
| swiper (strums, never aims) | 3–7 | 6.2–6.7 (≤ 7.4) | 90–98 | 20–45 | 35–44 | (age 4) 373 / 0 / 7 |
| beam (taps the stage) / tapper | 3–7 | 6.4–6.6 (≤ 7.1) | 92–96 | 14–26 | 54–84 | |
| absent | all | idles at 12 → 18 → 27 → 30 → 30 s after the ask, the round waits | | | | |
Gesture fairness: taps judged on the aimed drum 99.5–100 %, clean swipes 98–100 %, sloppy swipes 83–98 %, beats 99.3–99.8 %.

## 12. Deviations from DESIGN (to note)
- **States**: song / out run in state `roundDone` (phase `song` / `out`), enter / play in state `round`.
- **Card**: centre = drum top − 30 (hop) − 12 − h/2 (DESIGN said drum top − 70, which overlaps a 150 px card with the drum); when that
  does not leave a drum ≥ 1.3 × item, the card stands **beside** the big drum (`card.mode 'side'`, iPad landscape and phone
  landscape). Card h 140 (110–140), w 0.8 h.
- **Zig-zag** rows are 1.35 × u + 56 px apart (DESIGN ≈ 1.05 × item) so a hopping low drum never touches its high neighbour's cushion.
- **Garland in portrait** sits at bubble bottom + 84 (not + 46) so the perched bird never covers the bubble.
- **Landscape floor** groundY − 110 so the lamb walks under the drums; a pad over the cymbal rises above it.
- **Song wave** is always left → right (no "from the touched drum outwards").
- **Per-drum cushions** are 1.25 × that drum's size (the size topic's big / small drums get big / small cushions); `layout.cushion`
  is the item-size cushion.
- **No progress** also counts a slide that only brushed rims (unsticks strumming children; never a miss).
- **Ice band**: the ask still comes 0.25 s after the last landing although the floes keep bobbing (|dent| up to ≈ 0.8) — floating
  is the look, the drums are tappable; the floe dent sinks / lifts padY (the art must not sink the floe top again).
- **Extra fields / events**: `splash`, `rip`, `floeTilt`, `wind`, `setWind`, `land`, `cymbalTap`, `beatNudge`, `soft.kind 'stage'`, `ring.beat`, `count.beat`, `right.beat`,
  `layout.beat / topLimit / lanternBottom / floor / tight / cymShift`, `pads[i].clipped`, `card.mode`.
