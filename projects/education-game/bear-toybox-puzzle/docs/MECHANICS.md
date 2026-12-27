# Lulu's Toy Box Puzzle — Mechanics (`TB.CONFIG`, layout, motion, render contract, events, playtest numbers)

## 0. Toy room changes (DESIGN §D — read this first; §0b below is the cloud-land history, the rest of the file is inherited)
Internal names are API and stay: `w.lines` = one **rug row with its TOY CHEST**, `line.tractor` = the chest box, `line.wagons` =
rug segments under the pieces, `hay` / `hayPuff` = rug fuzz / a fuzz puff, `peg` = back on the rug (standing), `flowers` = the
**toy parade**, `seed` = the gold star token, `bloom` = the giant **music box**, `fish` = the toy hippo bubble machine, `chick` =
the **wind-up mouse**, kind `eggs` = **buttons**. Read every "hay / wagon / tractor / train / pumpkin / chick" below with that mapping.
- **Content** (`content.js`): `TB.OBJECTS = car, ball, drum, boat, kite, top, bucket, umbrella`; `TB.ANIMALS = bird, duck, rabbit,
  owl, cat, butterfly, bee, turtle` (unchanged); `TB.SCENES` colors → playroom, shapes → blockcastle, count → teaparty, animals /
  initial → playmat, size → dollhouse, letters / lower / add / sub / oddeven → abcwall. Counting ≤ 4: kind `eggs` (nameKind `eggs`)
  = buttons. Initials, colour-pair rules and the per-round self-check unchanged (≈ 35 000 generated rounds re-checked).
- **The rug never moves:** `line.ox`, `line.bob`, `line.vx`, `line.wheelA` are always 0 (kept so old render code is safe). The
  pieces stand on the rug line `line.y = groundY − bedLiftK 0.16 × item` (front edge `line.groundY = layout ground − 2`), sink
  `0.10 × boxH` (cards 0.08) — the stand foot hides it. No train acceleration term in the wobble any more (θ'' = −k θ − c θ' +
  k·windLean·wind + kicks). Pickup / landing back / tap: **no chest jolt** (the rug row neighbours still wobble ± 0.05 rad).
- **The squash keeps the foot planted:** a standing piece's centre = base + (L − q·boxH/2)·(sin θ, −cos θ) (render scales about
  the centre; this offset keeps the bottom on the rug while it squashes / stretches).
- **Chest geometry:** box `tractorWK 0.95 × tractorHK 0.75` item standing on `line.groundY` at the row's RIGHT end, in the room
  the layout always reserved there (`tractor.x = row.x1 + couple`, right edge = safe right − 6) — the same x every round on the
  same row, and the mouth (`line.mouth` = top centre) is never above a resting spot. The open lid may rise `lidK 0.8 × item`:
  `layout.train.lidH`; the layout keeps the top row's `y − tractorH − lidH` ≥ the drop-zone bottom on every viewport
  (`layout.train.balloonH` is GONE).
- **Enter = the toy chest pops the pieces out** (`_openChests` / `_stepPop`): at `lidDelay 0.15 s` every chest's lid springs open
  (`lid` → 1, ω 14, ζ 0.35 → ≈ 1.31 peak) + a small stretch of the box, event **`wave {row, x, y = the mouth}` per chest**. Its
  pieces are queued farthest spot first; each is launched `launchAfter 0.16 s + k × launchGap 0.15 s` after the wave (playtest R6: was 0.18) (`piecePop`
  event, the box recoils `jolt` 0.07): from the mouth on a **constant-gravity arc, g = popG 2600 px/s²**, apex `popApexK 0.8 →
  1.1 × item` above the mouth (near → ≥ 5 items away; never above the screen top), constant horizontal speed, flight time T =
  (√2A₀ + √2A₁)/√g ≈ 0.55–0.7 s; it spins `popTurns 1` whole turn at a constant rate (sign = flight direction), grows 0.55 → 1
  (ease-out-back, 0.12 s). Touch-down **exactly upright** on its spot: squash `q = popSquash 0.18` (→ the squash spring rings into a
  small stretch), θ kick 0.2·min(1, |vx|/600) (≥ 0.08) in its flight direction, `hay = 1`, event **`pieceLand {id, i, row, x, y =
  base}`**, then a ballistic **bounce of popBouncePx 12 px** (0.19 s) while it already wobbles, a small squash 0.06 → `state 'rest'`.
  When every piece of a row stands: **`parked {row, x, y}`** and the lid closes smoothly (0.4 s) + a "thunk" jolt 0.05. The ask
  comes when every row is parked and phaseTime ≥ enterMin 1.1 (sim: first ask 1.4–1.5 s after the round starts; ≤ 2.0 s with 5
  pieces in one row).
- **Round end:** `poof` for leftover distractors as before (alive 0.3 s). Page turn: at `outOpenAt 0.15 s` the lids spring open
  again, at `outAt 0.6 s` they close (0.3 s) → at the shut: **`trainOut {row, x, y}` once** (bottom row) + a ballistic happy hop
  of `hopPx 14` (0.21 s, landing jolt 0.12). The chest stays (`mode 'done'`, a = 1). The next round still starts 1.65 s into the
  turn; its lids are shut and its pieces inside.
- **Rotation / resize mid-enter:** nothing stays in the air or in the chest — every piece still in the chest / flying / bouncing
  stands at its new spot at once (its `pieceLand` if it had not touched down), a row the rotation added gets its `wave`, every row
  `parked`, every lid shuts (`lid = _plid = 0`). Event order stays wave → pieceLand → parked → ask. During the round-end lid the
  chest state carries over (trainOut once).
- **Toy parade** (`flowers`): kind 0 block tower / 1 pull-along duck / 2 spinning top, `flowerColors ['#E3C2C0', '#F1DFA0',
  '#C6D6BC']`, spot = bottom row's rug line − 4 (behind the pieces); grow spring with overshoot, sway (wiggle) as before; **new
  `spin`** (rad, kind 2 only: + `flowerSpin 2.5` rad/s × grow). **Music box** (`bloom`): unchanged fields / timing / events.
- **QA / playtest fix round (2026-12-27):**
  - **Mouse floor strip (QA P2-4):** the mouse no longer uses the chick's ledges (board frame / bubble). `_perch()` puts its feet on
    the floor strip behind the easel legs: preferred y = board bottom + frame + `chickFloorGap 30` (heights from + `chickFloorMin 8`
    down to the top rug row's front edge are tried, nearest the preferred first), x between Lulu's box + 20 and the top chest − 20.
    A walk position is free when the mouse box (x ± 48, feet − 84 … feet) clears Lulu, the speech bubble, the HUD / every measured
    HUD box and every OPEN slot's drop zone (pass 2, only if pass 1 finds nothing — short landscape boards: the visible hole +
    `chickHolePad 12`, so it still never covers a hole), and its tap circle (r 50) clears every tray piece's hit circle (a piece always
    wins the tap). The longest free run ≥ `chickMinRun 120` px wins. No run → no mouse this round and **the bubbles come instead**
    (`surprise` becomes 'bubbles'; happens mainly at ages 6–7 on iPad / iPhone SE, where 5 pieces + 4 open zones fill the strip;
    tested: ≥ 70 % of all viewport × age rounds get the mouse).
  - **Launch never off screen (playtest R1):** the arc starts where the UPRIGHT full-size box fits (`x0 = clamp(mouth.x, left + boxW/2,
    right − boxW/2)` with 2 px margins), and the spin is held at 0 until the piece is a half-diagonal clear of the edge (fraction
    `ch.u0` of the flight; the spin then runs at a constant rate and still ends exactly upright). Max extent now 11–15 px inside the
    edge for the age-3 big piece (was 41 px outside).
  - **Early press (playtest R3):** a press during enter inside a STANDING piece's hit circle gives it the idle wiggle (`wiggleKick`,
    top away from the finger); `soft {kind: 'early', id}` (id null when nothing stands there). Still not grabbable before the ask.
  - **Hint counter (playtest R4):** `_missHint` (wrong drops, drops off the board, empty / board presses) lights the 2-miss hint; taps
    count only towards the assist (`_noProg`). Reset on every ask, fit and assist.
  - **Layout (QA P3-1 / P3-2):** landscape board beside the HUD: its FRAME stays ≥ `boardHudGap 12` px left of the HUD and of every
    measured HUD box in the top-right (star chip + buttons). Phones in landscape: the bubble column is `bubbleColWPhone 240` logical
    wide (was 206); the board band starts right of it (bubble right + 10 + frame).
- **Wind-up mouse** (`chick`, see the floor strip above): fades in 0.4 s at the right end of its strip, then **zooms in bursts**
  (110 px/s for `chickGo 0.6` s with 0.08 s ramps, `chickStop 0.25` s "tick" stops; mean ≈ 67 px/s) towards its stop point, winds
  down there `chickPause 1.2 s` (`peck` = the little key-turn shiver), zooms back, then zooms on fading (0.6 s) — ≈ 6–7 s; untapped
  it comes back once 5 s later. Tap → `chickTap`: `flap` → 1 (the spinning frame) and **`spin` 0 → 2 turns** (eased, 1.2 s) in place.
  `rise` is always 0, `hop` = a tiny wheel rattle (feet ≤ chickHopPx 2 px up).
- **Weather** (`weather.js`): moods `morning | noon | sunset | night` (index 0..3), see §9.
- Tests: `node tests/unit/run.js` 56 tests (fix round: + mouse floor strip on every viewport × age, launch never off screen, tap + board press gives no hint; early-press wiggle, HUD frame gap and the 240 bubble added to existing tests) — the original 53 (new / rewritten: chest enter sequence (event order, launch spacing farthest first,
  measured gravity = popG ± 2 %, apex, flight time, upright landing + squash + 12 px bounce + θ kick, no rotation jump between
  sub-steps, lid overshoot + close, ask ≤ 2.0 s), chest geometry on 17 viewports × 5 ages, rug rows, pickup (no chest jolt, foot
  planted while squashing), round-end lid + trainOut + hop, wind-up mouse, rotation mid-enter at 0.1 / 0.6 / 0.95 s on 3 rotations +
  during the round-end lid, toy parade spin, weather moods; bot sessions per age 3–7 × 5 viewports × 2 skills: stars only go up,
  no piece ever rests in the chest).
- High-speed sim 2026-12-27 (`hs_playtest --n 30 --ages 3,4 --models typical,slow3,perfect,taponly`, 240 sessions; and `--n 8` all
  14 models × ages 3–7, 492 sessions): 0 failed, 0 stuck rounds / states, 0 NaN, 0 off screen, 0 missed 2-wrong hints. Typical
  4-year-old: chapter 84.7 s mean [p10 75.0 – p90 93.9], round 21.8 s (p90 30.1), session 6.0 min (p90 6.4); typical age 3
  84.6 s [74–97]; slow 3-year-old 98–99 s per chapter, session 6.9 min (p90 7.5–7.7); perfect 70–78 s; tap-only 87 s. Round →
  first ask 1.4–1.5 s (was 1.40 with the convoy).

## 0b. Cloud Land (history — superseded by §0)
Internal names are API and stay: the "train" / `w.lines` = a **balloon tug + cloud puff convoy**, `line.wagons` = the cloud
puffs, `line.tractor` = the balloon tug's basket box, `hay` / `hayPuff` = cloud fluff / a fluff poof, "track" = the sky lane,
`flowers` = the bamboo patch, `bloom` = the giant bamboo shoot, `fish` = the baby sky whale, `chick` = the cloud lamb, kind
`eggs` = raindrops. Read every "hay / wagon / tractor / wheels / pumpkin / piglet" below with that mapping.
- **Content** (`content.js`): `TB.OBJECTS = kite, umbrella, boot, bucket, can, pinwheel, lantern, birdhouse`; `TB.ANIMALS = bird,
  duck, rabbit, owl, cat, butterfly, bee, turtle`; `TB.SCENES` colors → castle, shapes → village, count → raingarden, animals /
  initial → meadow, size → hill, letters / lower / add / sub / oddeven → bridge. `TB.TOY_WORDS` (initial topic): EN bird B, duck D,
  rabbit R, owl O, cat C, butterfly B, bee B, turtle T (6 distinct initials); VI chim C, vịt V, thỏ T, cú C, mèo M, bướm B, ong O,
  rùa R (7 distinct). An initial round (4 + 1) picks one animal per initial, so it always finds 5 distinct initials. Colour-pair
  rules and the per-round self-check unchanged.
- **The puffs FLOAT** (`world.js` `_stepTrain`): no wheels, no bumps (`bumpEvery / bumpPx / bumpKick` removed — no random kicks
  on the pieces while drifting). `bob` is the same damped spring (ω 15, ζ 0.28, clamp ± 9) but its rest point bobs
  `floatPx 3 · sin(floatW 1.6 · t + row)`; the kicks ride on top: setting off (`bobDrive` −3 px, at `wave`), the stop (`bobPark`
  3), pickup (−6), landing back (+8), tap (3). The pieces' bases ride `y + bob`, so they float with the puffs (still upright).
  `wheelA` = **drift phase** = distance / `driftPx 40` (render wobbles the puff scallops with it); `line.wheelR` is still filled
  (0.14 item) but unused by the sim. Drive-in profile, park spring (overshoot = a soft float back), drive-off, events unchanged.
- **Balloon headroom:** `balloonK 0.9` → `layout.train.balloonH = 0.9 × item`: the envelope may rise that far above the tug box
  (`tractor.y`). The layout keeps `rows[0].y − tractorH − balloonH ≥` the drop-zone bottom (tray.y) on every viewport (already
  true before: margin ≥ 17 px; now also enforced in `layoutTier`, a no-op on all 17 test viewports). Portrait 2-row layouts: the
  lower tug's envelope may overlap the upper tug's basket by ≤ 16 px (iPad portrait age 5) — render draws the bottom row last.
- **Alive motions:** umbrella twirls side to side and lifts (± 0.14 rad, −6 px); pinwheel sways on its stick (render may spin the
  vanes with `alive`); kite / can / lantern / bucket / birdhouse / boot as before; owl / turtle a slow head bob; bird pecks; cat a
  happy wiggle; butterfly / bee flutter up 12 px and hover in a little figure-8; duck / rabbit two hops.
- **Weather:** particle names unchanged; `burst kind 'hay'` is now a cloud poof (bigger 12–20 px bits, strong drag, sinks ≤ 25 px/s
  instead of falling at ≤ 90 px/s). `flowerColors` = bamboo `['#9CC98A', '#F6C9D4', '#D7E7B0']`.
- Tests: `node tests/unit/run.js` 56 tests (fix round: + mouse floor strip on every viewport × age, launch never off screen, tap + board press gives no hint; early-press wiggle, HUD frame gap and the 240 bubble added to existing tests) — the original 53 (new: "cloud convoy floats" — no kicks while drifting, bob ± 3 px at rest following
  the floaty rest point, balloon top below the drop zone on 17 viewports × 5 ages). High-speed sim 2026-12-21 (`--n 40 --ages
  3,4,5`, 7 models, 732 sessions): 0 stuck rounds, 0 stuck states, 0 NaN, 0 off screen; typical child round 22 s (p90 31–33),
  chapter 83–85 s, session 6.0 min; slow 3-year-old round 41–43 s, session 7.1–7.4 min; perfect 12–18 s per round.


Owner: mechanics engineer. Code: `game/js/{rng,content,world,weather,bot}.js`. Contract: `docs/DESIGN.md` §0 (overrides), §2, §5.1–5.5.
Tests: `node tests/unit/run.js` (52 tests, ≈ 31 s: layouts on 17 named viewports × 5 ages + 400 fuzzed ones with notch insets and
measured HUD boxes (incl. the tractor's room and the size topic's big piece first / last), ≈ 35 000 generated rounds checked with an
independent matcher, the HAY WAGON TRAIN (drive-in profile, overshoot + roll-back, wheelA = distance / wheelR, bumps, lean back /
forward, settle < 0.01 rad within 2.5 s, inside the safe area on iPhone / iPad portrait + landscape, wagons of ≤ 3, couplings,
pickup / landing bob + hay puffs, drive-off at round end), the standing spring-pendulum (first peak, period, 2–3 wobbles, wind lean,
clamp), correct / near-miss / wrong / outside / tap drops + their `peg` events, help, alive + page turn + seed → plant → pumpkins,
the finale wave + prize pumpkin, surprises (hopping chick, bubbles + piglet), rotation mid-drag and mid-drive, determinism, every
topic × age completable, 50 full bot sessions; `node tests/unit/run.js <name part>` runs a subset).
Sims (report-only, `tests/sim/`): `node tests/sim/hs_playtest.js [--n 60] [--ages 3,4] [--models typical,slow3,…] [--jobs 4]
[--config '{…}'] [--tag x]` (→ `tests/sim/out/hs_<tag>.md`; exit 1 on a stuck round / stuck state / NaN / piece off screen),
`node tests/sim/extra_stats.js [--n 40] [--ages 3,4]`, `node tests/sim/swing_stats.js` (wobble + lagged presses + overlaps),
`node tests/sim/content_stats.js [chapters]`; `hs_browser.js` / `hs_browser_vp.js` / `hs_voicelog.js` drive the real page in
Playwright (`?bot=1`).

## 1. Conventions
- Logical px (short side 720), seconds, radians, y DOWN, rot > 0 clockwise. **Screen space = world space** (no camera).
- `update(dt)` runs fixed sub-steps of `CONFIG.step = 1/120 s` (dt capped at 1 s per call, so `?speed=N` works). At the start of
  every sub-step each moving value is copied into its `_p` twin; render `v = _v + (v − _v)·w.alpha`.
- Determinism: content, the surprise round and its type use the world's seeded `TB.RNG`; cosmetic randomness (wiggles, track
  bumps, blinks, chick / bubble details, the landing wobble direction when the piece came straight down) a second seeded generator. Same seed +
  the same inputs (and the same `setWind` values) on the same sub-steps → the same events whatever the frame size.
- Every moving thing is a damped spring (`spring(o, k, kv, target, ω, ζ, h)`, semi-implicit Euler), the standing spring-pendulum
  (§5), a closed-form drive profile (the train), or a closed-form constant-acceleration arc (`World.arc`); `World.kickFor(peak, ω,
  ζ)` gives the initial velocity whose first peak is `peak` (every squash / jiggle / wobble kick / suspension bob).
- **Wind:** main calls `world.setWind(weather.ambient.wind)` every frame (−1..1, > 0 blows right). Without it (headless, tests)
  the world uses the same wind model as `TB.Weather` for its mood (`windEcho` / `windGusty`, deterministic in time). `w.wind` = the
  wind used this step.
- The world never needs `puzzle_art.js`; when `TB.PuzzleArt.pieceBox` is loaded it uses the real visible box (standing lever
  L, sink, drop zones), else a size × size box.
- `world.rngSeed` = the RNG seed (was `world.seed`; **`w.seed` is now the flying flower seed**).

## 2. Public API (`TB.World`)
`new TB.World({seed, age, lang, width, height, ins, config, hudKeep})`, `setViewport(W, H, ins)` (no-op when nothing changed; set
`world.hudKeep = [{x,y,w,h}…]` then call it again), `setAge(a)` / `setLang(l)` (apply at the next `newSession`), **`setWind(v)`**
(`null` = back to the built-in model), `newSession({lastTopics})`, `levels`, `startLevel(i)`, `update(dt)`, `drainEvents()`,
`skipTalk()`, `resetNudges()`, `talkAnswer(choiceId)` → bool, `hint()` → `{piece, slot}` | null, `prompt()`, `cancelDrag()`,
`drawOrder()` (= `w.pieces`, already sorted).
Fields: `layout, hudKeep, state, phase, level, topic, round, cur, step, stepInfo, roundsPerLevel, stars, levelStars, roundStars, misses,
talk, talkAnswered, alpha, stateTime, phaseTime, interactive, weather (= level % 4 = the mood), pieces, slots, board, lines (= the
rug rows + chests), lulu, chick (= the wind-up mouse), bubbles, fish (= the toy hippo), hintHand, seed (= the star token), flowers (= the toy parade), bloom (= the music box), pictures, magnet,
held, finger, wind`.
States `menu → intro (2.5 s) → round [enter (the chest lids open, the pieces pop out) → play] → roundDone [alive 2.4 s → turn (page turn 0.9 s + seed 0.6 s +
0.15 s; the chest lids open at 0.15 s and shut at 0.9 s → trainOut + hop)] → … → talk → levelDone (5.0 s) → … → sessionDone (parade wave → music box)`.

**Input (one active pointer; extra fingers are dropped upstream)** — logical px:
- `pointerDown(x, y)` → `'grab'` (a standing piece under the finger, or one flying home: hit circle r = 0.6 × size + 26 around its
  CURRENT (tipped, train-carried) centre, the nearest centre wins — a piece always wins over a surprise; a press on its base in the
  hay grabs it too; pieces riding in are not grabbable) | `'chick'` |
  `'bubble'` | `'lulu'` (tap fires on release) | `'soft'` | `'early'` (during enter) | null.
- `pointerMove(x, y)`; `pointerUp(x, y)` → `'snap'` | `'nearMiss'` | `'wrong'` | `'home'` | `'tap'` | `'pokeLulu'` | null.
- **Tap** = moved < 24 px and released within 0.35 s → the piece glides back to its spot in the hay (0.16 s, **no hop**), `tapPiece`,
  then `peg {kind:'tap'}` + a wobble kick (first peak 0.25 rad, its top away from the finger) + a small wagon dip (3 px); never a
  drop, never a mistake.
- A release judges the **release point: the piece centre or the finger point** (either inside counts): asked piece in its slot zone
  (or, with `magnet`, anywhere in the board zone) → snap; asked piece elsewhere on the board → near miss; another piece on the board
  → wrong (a miss); off the board → home (quiet). findAll: any unplaced target is "asked".
- `cancelDrag()` (touchcancel / pause / rotation): the held piece glides home (→ `peg {kind:'home'}`), no other event.
**Test hooks (logical px):** `pieceHit(id)` → `{x, y, r}` (CURRENT centre), `slotDrop(id)`, `slotZone(id)`, `boardZone()`,
`luluHit()`, `chickHit()` / `bubbleHit()` → `{x, y, r}` | null, `answer()` → `{piece, slot}` | null, `pieceById`, `slotById`.
Static: `World.logicalSize`, `World.computeLayout(W, H, ins, cfg, age, hudKeep)`, `World.placeSlots`, `World.traySpots(L, n, maxSize,
cfg, sizes?)` (with the real piece sizes: neighbours ≥ max(1.3 item, mean size + 12 px) apart), `World.standReach(w, h)`,
`World.kickFor`, `World.arc`.

## 3. Render contract (what render.js reads; everything else is internal)
```
w.layout   W, H, ins, portrait, tall, phone, wide (landscape fallback: the board may be 2.5 : 1), groundY, bubble, hud, lulu {x, y (FEET), h, w},
           luluBox, board {x, y, w, h, r 26}, frame 22, item, maxSize, slotScale 1, hitR,
           train { bedLift (0.16 item: front edge → rug line), wheelR (legacy), tractorW (0.95 item), tractorH (0.75 item) = the chest, lidH (0.8 item: open-lid room above the chest), couple (0.06 item), wagonPad (0.12 item),
                   sinkK 0.10, bobMax 9 (layout headroom), side 6, rowH (front edge → the highest corner of the biggest standing piece or a shallow card + 9 px headroom) },
           tray {x, y (the zone line: every piece corner stays ≥ 44 px below every drop zone), w, h,
                 rows [{x0, x1 (where piece boxes may stand; the chest's room is right of x1), y (the rug's FRONT EDGE = groundY − 2
                        for the bottom row), line (the RUG LINE = y − bedLift), top (the highest a piece corner can reach)}] (top row first),
                 spots [{x (base x), y (standing centre of a normal piece at rest), row}], used [row idx], roundSpots}, keep [boxes], safe, fits
           (pegLen / pegAbove / swingRise are GONE; the sign posts' feet (drawEaselLegs) should stay ≥ 20 px above rows[0].top in portrait)
w.board    unchanged (see below)
w.lines[]  ONE RUG ROW + its TOY CHEST per used tray row (bottom row last):
           { row, mode 'wait' (lid shut, pieces inside) | 'in' (lid open, pieces popping out) | 'park' (every piece stands; the lid
             closes / is shut) | 'out' (round end: the lid opens + shuts) | 'done' (shut after the round end; still drawn),
             x0, x1 (the outer rug segment ends), y (the RUG LINE: where the pieces stand = groundY − 0.16 item),
             groundY (the rug's front edge: the chest stands on it), top (the row's highest piece corner),
             tractor {x (LEFT edge), y (TOP), w (0.95 item), h (0.75 item; y + h = groundY), dir +1} = the TOY CHEST box,
             mouth {x, y} (top centre of the chest: where the pieces pop out),
             lid (0 shut … 1 ≈ 110° open; the springy open overshoots to ≈ 1.31 — render clamps the angle if it must; the lid may
                  rise ≤ layout.train.lidH = 0.8 item above tractor.y),
             jolt (chest squash: draw the box scaled sy = 1 − jolt, sx = 1 + 0.6·jolt about its bottom centre; |jolt| ≤ 0.25:
                  > 0 = squashed (a launch recoil, the lid thunk, the hop landing), < 0 = stretched (the lid flying open, take-off)),
             hop (px ≥ 0: the chest's happy hop at round end — draw the box (and its shadow smaller) hop px higher),
             wagons [{x0, x1}] (rug segments under ≤ 3 pieces each: draw a soft rug band / shadow under them),
             a 1, ox 0, vx 0, bob 0, wheelA 0, wheelR (legacy, always 0 / unused) }
           + _plid _pjolt _phop (+ _pox _pbob _pwheelA, always 0). Interpolate: lid = lerp(_plid, lid, alpha), jolt, hop likewise.
           → PuzzleArt.drawTrain(ctx, line (with the interpolated lid / jolt / hop), season, t): the chest + the rug band, drawn
           BEHIND the pieces. Empty between chapters (talk, levelDone, sessionDone: w.lines = []) — render may draw a shut chest at
           layout.tray.rows[last] right end there (x = row.x1 + 0.06 item, w/h from layout.train) if it wants one.
w.board    { x, y, w, h, r (rest rect), ox (px slide), tilt (rad about the centre), jig (px, down), shine 0..1, alive 0..1,
           unroll 0..1 (ENTER: the cream paper sheet WIPES in top → bottom: ease-out 1 − (1 − u)³ over 0.7 s — draw/clip the top
             `unroll` fraction of the painting (slots + placed pieces clipped the same way)),
           turn 0..1 (PAGE TURN, smooth over 0.9 s: scale x by cos(turn·π/2) about the board's LEFT edge, darken a little; 1 = gone),
           scene ('castle'|'village'|'hill'|'raingarden'|'meadow'|'bridge'), season 0..3 (= mood), flip (mirrored picture), show }
           + _pox _ptilt _pjig _pturn _pshine _palive _punroll
           → translate(ox, jig) · rotate(tilt) about the centre · turn scale → PuzzleArt.drawBoard(…); slots + placed pieces inside.
w.slots[]  { id, piece, thing, u, v, x, y (centre), size, filled, glow 0..1 } → unfilled: PuzzleArt.drawShadow(ctx, thing, size, {glow})
w.pieces[] { id, thing, slot, size, state 'drop' (in the chest (pop 0) / flying out of it / its landing bounce) | 'rest' (STANDING on the rug) | 'held'
           | 'snap' | 'placed' | 'home' (flying / gliding back to its spot) | 'wrong' (shake + arc back) | 'gone',
           x, y (centre, INCLUDING the wobble, the squash offset and the landing bounce), rot (= θ while standing; spins one whole turn
           while flying out of the chest — `_prot` is shifted by 2π at the touch-down so lerp(_prot, rot) never jumps), sx, sy (squash ×
           lift scale), lift, air (1 while in the chest / flying / bouncing → draw NO stand foot / fuzz; 0 standing), hopY (px, the
           landing bounce, already in y),
           glow, dim, count, ax, ay, arot, alive, pop (0 = invisible), homeX, homeY (its upright rest centre in the hay NOW), homeRot 0,
           boxW, boxH,
           base {x, y} (the pivot on the RUG LINE at its spot; also while the piece is away = its empty spot) + base._px _py,
           hay 0..1 (straw puff: 1 at a pickup / a landing back in the hay → 0 in 0.5 s),
           th, vth (wobble angle / rate), L (base → centre = boxH/2 − sink), sink (how deep its bottom is in the hay: 0.18 boxH; counting /
           letter / number cards — kinds eggs, dots, glyph, number — only 0.08 boxH so their marks stay visible),
           line (index into w.lines), spotX }
           + _px _py _prot _psx _psy _plift _pax _pay _parot _ppop       (piece.peg is GONE)
           STANDING: centre = base + (L − q·boxH/2)·(sin θ, −cos θ) − (0, hopY), rot = θ (θ > 0 = top leaning RIGHT).
           Already in DRAW ORDER: train pieces (rest / drop / gone) → placed → moving (home / wrong / snap) → the held piece LAST.
           → skip pop ≤ 0; translate(x + ax, y + ay) rotate(rot + arot) scale(sx·pop, sy·pop) → PuzzleArt.drawPiece(…);
           then for rest pieces (and drop pieces with air 0 — none today) PuzzleArt.drawHayFront(ctx, base.x, base.y, ≈ boxW, hay, season, t) in
           FRONT of the piece's bottom (its bottom `sink` px are "in the hay"; interpolate base with base._px/_py); an empty spot
           (piece away) may draw a small hay dent there.
w.seed     null | the GOLD STAR TOKEN { x, y, t 0..1 (flight progress), a (alpha), i (parade index) } + _px _py → PuzzleArt.drawSeed(ctx, r ≈ 10, t)
           (only during the turn phase, after the page turn: 0.6 s arc, apex 110 px, from the board centre to parade spot i)
w.flowers[] = the TOY PARADE { i, x, y (bottom centre = the bottom row's rug line − 4: on the floor strip just behind the standing
           pieces; draw it BEFORE the chests / pieces), grow 0..1 (spring with ≈ 30 % overshoot: may exceed 1 for a moment = the
           pop-up squash-and-stretch), color ('#E3C2C0' | '#F1DFA0' | '#C6D6BC', may be ignored), kind 0 stacked block tower | 1 pull-
           along duck | 2 spinning top (= i % 3), sway (rad, a gentle wiggle about the base: wind × 0.15 + 0.05 sin), pulse 0..1 (finale
           hop bump), spin (rad, kind 2 only: the top keeps spinning slowly, 2.5 rad/s × grow) } + _pgrow _psway _ppulse _pspin
           → translate(x, y) rotate(sway) scale(1 + 0.15·pulse) → PuzzleArt.drawFlower(ctx, size ≈ 0.5 item, kind, color, grow, t)
           (pass spin for the top if the art wants it). One per finished picture, kept for the session.
w.lulu     { x, y (feet), h, mood idle|talk|happy|cheer|think|oops|wave|point|ooh, moodT, blink, look −1..1, hop 0..1 (+ _phop) }
w.hintHand null | { id, slot, x, y (fingertip), x0, y0 (the piece's rest centre on the rug), x1, y1 (slot), t, press, alpha }
w.chick    null | the WIND-UP MOUSE { x, y (FEET on its floor strip below the board frame − the tiny wheel rattle), dir ±1 (TRAVEL direction: −1 = zooming LEFT —
           flip the art by dir), step 0..1 (wheel phase, turns while it moves: 7 Hz at full speed), creep 0..1 (current speed / 110 px/s:
           1 while zooming, 0 in a stop — speed lines / motion blur by creep), hop 0..1 (wheel rattle; feet already lifted by 2·hop px),
           peck 0..1 (winding down at its stop: the key's little shiver — e.g. rotate the key / body 0.04·peck), flap 0..1 (≥ 0.5 →
           chick_flap.svg = the happy spinning frame), spin (rad 0 → 4π over the 1.2 s tap spin, eased: draw it scaled x by cos(spin)
           (a turn in place) or rotate the key; 0 otherwise), a 0..1 (alpha), rise 0 (always), size 96, state 'land' (fading in 0.4 s,
           wheels whirring) | 'walk' (bursts / stop) | 'flap' (tapped: spinning 1.2 s) | 'fly' (leaving: zooms on, fading 0.6 s),
           t, lo, hi } + _px _py _pspin
w.bubbles[] { x, y, r, wob, pop 0..1, state 'rise'|'pop' } + _px _py → PuzzleArt.drawBubble(ctx, r, {pop}) (render may tint them pastel rainbow)
w.fish     null | the TOY HIPPO bubble machine: { x, y (centre of the head at its drum base's top, bobs ± 3 px, sinks 18 px as a fades), a 0..1
           (peek), puff 0..1 (1 when a bubble is blown, → 0 in 0.3 s) } + _py _pa → PuzzleArt.drawFish(ctx, size ≈ 70, a). Right of
           the board at the bottom of the bubble band, or (portrait) under the board's bottom-right corner (≤ rows[0].top − 26).
w.bloom    null | the GIANT MUSIC BOX { x, gy (bottom centre: groundY − 30 = "behind the shelf"), size (≤ 300, ≤ 0.45 H), y 0..1 (RISE:
           ease-out over 0.8 s — draw translated down by (1 − y)·size, clipped at gy), open 0..1 (the three wobbly swell pulses + the blue
           prize rosette: rosette pops on at open ≥ 0.6; spring ω 4, ζ 0.8 from 1.6 s), sx, sy (landing squash), glow 0..1, sway (rad),
           t } + _py _popen _psx _psy — sessionDone only, AFTER the parade wave (open = its lid + the gold star rosette on a spring) → translate(x, gy) rotate(sway) scale(sx, sy) →
           PuzzleArt.drawBloom(ctx, size, open, t)
w.talk / w.pictures  as before (pictures: [{scene, season, flip, level, round, topic, pieces [{thing, u, v, rs}]}])
```

## 4. Layout (DESIGN §2 + §0.3) — `computeLayout(W, H, ins, cfg, age, hudKeep)`
- groundY, bubble, HUD, Lulu as before. **item** = 112 (ages ≤ 5) / 104 (6+), × 1.2 when tall or phone if the board holds
  `maxSlots[age]` at 1.25 × item and the trains hold `maxPieces[age]` at 1.3 × item; else the base item; else `itemMin` (104 at ages
  3–5, 96 at 6–7 — only iPad 4:3 needs it); landscape: if still nothing fits, the board may grow to 2.5 : 1 (`layout.wide`).
  `maxSize` = 1.35 × item at ages ≤ 4 (the size topic's big piece), else item.
- **The train band.** Wheels on the track `groundY − 2`; the hay top `bedLift = 0.42 × item` above it; a piece stands with its bottom
  `0.18 × boxH` in the hay, so its upright top is `0.82 × boxH` above the hay; tipped to ±0.3 rad its highest corner reaches
  `standReach = (1 − k) h·cos θ* + w/2·sin θ*` (θ* = min(0.3, atan(w/2 / (1 − k) h)); 0.931 × size for a square piece at k = 0.18,
  1.026 × size for a card at k = 0.08); `rowH = bedLift + bobMax 9 + max(standReach(maxSize, 0.18), standReach(item, 0.08))` (198 px
  at item 112, ages ≤ 4; ages 5+ 0.42 + 9 + 1.026 item).
  **Landscape:** tray.y (zone line) = min(H − ins.bottom − item − (phones 76 : 96), track − rowH − 44); ONE row.
  **Portrait:** row 0 on the track (right of Lulu); rows above are `max(1.3 item, rowH + 6)` apart (beside Lulu, else lifted above her
  head and extended left to ins.left + 24); tray.y = rows[0].top − 44. → every piece corner, tipped to 0.3 rad on a body bounced
  up 9 px, stays **≥ 44 px below the board drop zone**; a row's highest corner stays ≥ 6 px below the wheels of the row above.
- **Per round (portrait):** `computeLayout(…, nNeed)` — the world re-lays out at every round start with the round's piece count:
  the item tier is chosen for maxPieces (pieces never change size between rounds), but a round that needs fewer train rows gets
  them (and the board grows into the freed band). iPad 820×1180 age 4: 3-piece rounds 672×431 on one train, 4-piece rounds 672×228
  on two. Landscape never changes per round (one row anyway). The board / slots / trains of a round are fixed once it starts.
- **Umbrella:** a portrait row that reaches over Lulu (x0 < her box's right edge) keeps its wheels ≥ 44 px above her box (her rain
  leaf umbrella); while a row starting at her right edge holds enough pieces it stays beside her instead.
- **Row x:** pieces stand from Lulu's padded box's right edge (x0 = luluBox right; above her head: ins.left + 24) to
  `x1 = W − ins.right − 6 − tractorW (0.95 item) − couple (0.06 item)`: the tractor's room is reserved at every row's right end.
- **Trains** (`_layoutPieces`): one per used row. Spots as before (the fewest rows from the bottom, spacing clamp(span / (c − 1), 1.3,
  1.6) × the round's biggest piece) — but with the round's real piece sizes neighbours are spaced by max(1.3 × item, mean size + 12)
  (× the same stretch), so the size topic's big piece fits beside the tractor (iPad portrait, age 3). Pieces of a row are grouped
  into wagons of ≤ 3 (5 → 3 + 2, 4 → 2 + 2); a wagon's bed reaches 0.12 × item past its outer piece boxes (never past the row ends);
  couplings ≥ 0.06 × item; the tractor stands one coupling right of the last wagon (its nose ≤ safe right − 6).
- Board sizes (age 4; was → now): iPhone 393×852 672×524 → 672×524; 852×393 786×314 → 776×310; iPad 820×1180 672×234 → 672×228;
  1180×820 606×355 → 606×353; 960×720 530×379 → 530×379 (age 5: 614×351 → 599×342 at item 104).
- Slots, drop zones (+30 px sides / down, **+90 px up**), board zone (+30) unchanged. Checked on 17 viewports × 5 ages + 400 fuzzed.

## 5. Motion (all numbers are `TB.CONFIG`)
| what | how | numbers |
|---|---|---|
| paper wipe-in | `unroll` = 1 − (1 − u)³ over 0.7 s; `ox` springs 60 → 0, `tilt` = vox × 4e-4 (≤ 0.04); `boardIn` | ω 11, ζ 0.68 |
| **chest enter** | lid spring to 1 (ω 14, ζ 0.35, peak ≈ 1.31) at 0.15 s (`wave {row}` per chest, stretch jolt −0.06); pieces farthest first, 0.16 s + k·0.15 s after it: gravity arc from the mouth (g 2600 px/s², apex 0.8–1.1 item, T ≈ 0.55–0.7 s, constant vx, one constant-rate spin turn, grow 0.55 → 1 in 0.12 s; `piecePop`, recoil jolt 0.07) → upright touch-down (q 0.18, θ kick ≤ 0.2 by vx, hay 1, `pieceLand`) → 12 px bounce (0.19 s, small squash 0.06) → rest; row all standing → `parked`, lid closes smoothly 0.4 s (+ thunk jolt 0.05); ask at all parked (≥ 1.1 s; sim 1.4–1.5 s) | ω 14, ζ 0.35; g 2600 |
| chest squash | `jolt` spring (ω 24, ζ 0.3, clamp ± 0.25); kicks (first peak): launch 0.07, lid thunk 0.05, lid open −0.06, hop landing 0.12 | ω 24, ζ 0.3 |
| rug | never moves (ox, bob, wheelA 0) | |
| **standing pieces** | inverted spring-pendulum about the base: θ'' = −k θ − c θ' + k·0.12·wind + kicks; L = boxH/2 − sink; \|θ\| ≤ 0.3 (reflect × −0.3); outer pieces never tip off the screen (box corners about the base inside the safe area + 2 px). ω₀ = 9.5 rad/s (period 0.68 s), ζ = 0.26 → 2–3 visible wobbles, a 0.25 rad kick < 0.01 rad in ≈ 1.3 s | k 90, c 5 |
| wind lean | steady wind w → θ = 0.12 w: breezy gusts ± 0.8 → ≈ ± 0.1 rad (measured p95 5°, max 17° incl. kicks), calm moods ≤ 0.02 | |
| idle wiggle | every 2.6–5 s one standing piece gets a wobble kick ("pick me!") | 0.12 rad |
| drag | as before: spring follow, lift 0 → 1, scale 1.12, pendulum tilt from the velocity (± 0.35) | ω 28, ζ 0.75; tilt ω 9, ζ 0.35 |
| **pickup** | lifted off the rug: `hay` 1 → 0 in 0.5 s + `hayPuff {kind:'pickup'}`, the other pieces on that row wobble (± 0.05 rad); the chest does not move | |
| snap / near / wrong | as before (snap 0.16 s ease-out-back; near-miss arc apex 36 px; wrong shake ± 10 px 0.4 s then an arc, apex 120 px) — every arc home ends EXACTLY at the spot's live position (the arc is shifted smoothly onto the moving / bouncing base) | |
| **back on the rug** | stands up at its base: wobble kick 0.22 rad (in the direction it was flying; straight down: random), squash 0.6 × the landing squash (foot planted), neighbours wobble ± 0.05, `hay` = 1; `peg {id, kind, x, y}` + `hayPuff {kind:'land'}` EVERY time | |
| tap | glides back to its spot (0.16 s, straight), wobble kick 0.25 rad (top away from the finger), `tapPiece` (on release) + `peg {kind:'tap'}` | |
| counting / alive | as before; alive motions: umbrella twirls + lifts (± 0.14 rad, −6 px), pinwheel sways on its stick, lantern swings on its handle (± 0.2 rad), bucket wobbles on its rim, kite floats up + sways, can tips and pours, birdhouse sways, boot hops; owl / turtle nod (head bob), bird pecks, cat wiggles, butterfly / bee flutter up + hover, duck / rabbit hop twice; shapes / raindrops (eggs) / dots / glyphs a bounce wave | alive 2.4 s |
| **page turn** | `boardOut`; board.turn = smooth(t / 0.9) | 0.9 s |
| **chest at round end** | page turn 0.15 s: lids spring open again; 0.6 s: they close (0.3 s); at the shut `trainOut` (once) + a 14 px ballistic hop (g 2600, 0.21 s, landing jolt 0.12); done by 1.12 s — inside the 1.65 s turn | 0.3 s |
| **star token → plant** | then `w.seed` (the gold star token) flies on an arc from the board centre to parade spot i (0.6 s, apex 110 px, never above ins.top + 30; the target follows a resize) → `plant {i, x, y}`, Lulu happy hop, `w.flowers[i]` grows (spring ω 6.5, ζ 0.35: ≈ 30 % overshoot = the swell, at 0.95 by ≈ 0.45 s, settled ≈ 1.2 s); the next round 0.15 s later. Turn phase total 1.65 s (unchanged) | |
| toy parade | 16 slots between Lulu's right edge + 40 and the right edge − 40 at the bottom row's rug line − 4 (on the floor strip behind the standing pieces), filled in a spread (bit-reversed) order 0, 8, 4, 12, 2, …; recomputed on resize; sway = wind × 0.15 + 0.05 sin(1.4 t + φ) | |
| **finale** | sessionDone: every parade toy pulses (`pulse` sin over 0.5 s = a wobble-hop) in a wave left → right, `bloomWave {i, k, n, x, y}` 0.25 s apart; 0.3 s after the last: `bloom {x, y}` — the giant music box rises (ease-out 0.8 s, landing squash 0.12), at 1.6 s `bloomOpen {x, y (its top)}` + Lulu cheers, `open` 0 → 1 (ω 4, ζ 0.8, ≈ 0.8 s: three wobbly swells, its lid + the gold star rosette at ≥ 0.6), glow over 0.6 s; it sways 0.6 × the parade | |
| hint hand | as before (1.6 s cycle from the piece's rest centre — riding the train — to the slot) | |
| **wind-up mouse** | 3–8 s after the first ask (surprise round), on the floor strip under the board frame (§0 — never over Lulu, the HUD, the bubble, an open hole or a tray piece's hit circle; no strip → the bubbles instead): fades in 0.4 s at the right end, zooms left in bursts (110 px/s for 0.6 s with 0.08 s ramps, 0.25 s stops) 1.5–2.5 s (mean speed) to the spot farthest from the open shadows, winds down 1.2 s, zooms back, then zooms on fading 0.6 s (≤ 7 s). Tap → `chickTap`: spins round twice in place (1.2 s, eased). Untapped → once more 5 s later. Leaves at once when the picture is done | width 96 |
| bubbles + toy hippo | as before (4–6, r 24–34, rise 45–70 px/s, wobble ± 14 px; right of the board when there is room, else over the board; never over a piece); the toy hippo (`w.fish`) peeks up from its drum base under them, `puff` on each bubble | |
| Lulu | as before; happy hop on `plant`, wave at `bloom`, cheer at `bloomOpen` | |

### CONFIG — toy chest + stand-up pieces block (`game/js/world.js`)
```js
trackUp: 2, bedLiftK: 0.16, wheelRK: 0.14 /* legacy */, tractorWK: 0.95, tractorHK: 0.75, lidK: 0.8, coupleK: 0.06, wagonPadK: 0.12, trainSide: 6,
perWagon: 3, sinkK: 0.10, sinkCardK: 0.08, cardKinds: ['eggs', 'dots', 'glyph', 'number'], umbrellaClear: 44, rowPadLine: 6,
hayK: 90, hayDamp: 5, hayMax: 0.3, windLean: 0.12, bobMax: 9 /* layout headroom only */,
landKick: 0.22, tapKick: 0.25, nearKick: 0.05, hayPuffTime: 0.5, tapBackTime: 0.16,
lidDelay: 0.15, lidOmega: 14, lidZeta: 0.35, launchAfter: 0.16, launchGap: 0.15,
popG: 2600, popApexK: [0.8, 1.1], popTurns: 1, popGrow: 0.12, popPop0: 0.55, popSquash: 0.18, popBouncePx: 12,
popKick: 0.2, popKickMin: 0.08, popKickVx: 600, popBounceSquash: 0.06, lidCloseTime: 0.4,
joltOmega: 24, joltZeta: 0.3, joltMax: 0.25, joltLaunch: 0.07, joltClose: 0.05, joltOpen: -0.06, joltHopLand: 0.12,
outOpenAt: 0.15, outAt: 0.6, outCloseTime: 0.3, hopPx: 14,
windEcho: [0.08, 0.1, 0.07, 0], windGusty: [0.02, 0.2, 0.02, 0],   // headless wind per mood = Weather windBase / gusty
spotGap: 12,   // (layout) real-size spacing: neighbours ≥ max(1.3 item, mean size + 12)
// wind-up mouse: chickSpeed 110, chickGo 0.6, chickStop 0.25, chickRamp 0.08, chickStepHz 7, chickHopPx 2, chickInTime 0.4, chickOutTime 0.6,
//   chickPause 1.2, chickWalkMin 1.5, chickWalkMax 2.5 (s at the mean burst speed), chickFlapTime 1.2, chickSpinTurns 2, chickPeckHz 3, chickRise 0,
//   chickFloorGap 30, chickFloorMin 8, chickMinRun 120, chickHolePad 12 (the floor strip, see §0)
// layout: boardHudGap 12 (the FRAME stays ≥ 12 px left of the HUD), bubbleColWPhone 240
// toy parade: flowerColors ['#E3C2C0', '#F1DFA0', '#C6D6BC'], flowerSpin 2.5, flowerAboveHay 4
// REMOVED (toy room): balloonK, driftPx, floatPx, floatW, bobOmega, bobZeta, bobPick, bobLand, bobTap, bobPark, bobDrive, accK, accMax,
//          driveDelay, driveT0, drivePerPx, driveTMin, driveTMax, driveAcc, driveBrake, parkOmega, parkZeta, parkOver, outTime
//          (and the older bump*, rope*, swing*, peg* sets)
```

## 6. Rounds, help, stars — unchanged from the Treasure Map (see DESIGN §5.2 + the QA notes below): askGap 1.0 s, assist after 3
no-progress actions at ages ≤ 4 (6 from 5), taps never light the 2-miss hint, idle 12 s × 1.5 up to 30 s, chapter limit 65 s /
min 2 rounds, short-round budget 30 / 48 / 62 s, one surprise round per chapter (round 1 or 2), stars 3 / 2 / 1 by misses.

## 7. Events (every positional event carries x, y in logical px) — NEW / CHANGED in bold
| event | fields | when |
|---|---|---|
| `session` / `level` / `round` | as before | |
| `boardIn` | x, y (board centre) | the paper starts to wipe in |
| **`wave`** | row, x, y (= that chest's mouth) | once per chest per round, when its lid springs open (0.15 s): jack-in-the-box "boing" + music-box "ting" (several rows: same moment — play the sound once) |
| **`piecePop`** (new) | id, row, x, y (the launch point: the mouth, moved left when a big piece would not fit), toX, toY (its spot centre), T (flight s) | each piece leaving the chest (0.15 s apart): "pop" |
| **`parked`** | row, x (chest centre), y (its groundY) | once per chest, when every piece of its row stands; the lid starts closing (soft lid sound optional) |
| **`pieceLand`** | id, i, row, x, y (= its BASE on the rug) | every piece, at its touch-down out of the chest (wooden "tok"; a fuzz burst here looks good) — order per row: wave → pieceLand × n → parked → ask |
| **`hayPuff`** | id, kind 'pickup'\|'land', x, y (= its base) | a piece lifted off the rug (with `pickup`) / back on it (with `peg`) — rug fuzz (`burst kind 'hay'`) |
| **`peg`** | id, kind 'home'\|'near'\|'tap'\|'wrong', x, y (= its base) | EVERY time a piece lands back on the rug standing up ("tok") |
| **`trainOut`** | row, x (chest centre), y (groundY) | once per round end, when the chest lid shuts (0.9 s into the page turn): lid "thunk" + the happy hop |
| `ask`, `pickup`, `tapPiece`, `placed`, `count`, `stepDone`, `nearMiss`, `wrong`, `home`, `soft`, `pokeLulu`, `hint`, `assist`, `idle` | as before | |
| `roundDone`, `alive`, `ooh`, `poof` | as before | |
| `boardOut` | x, y (board bottom centre) | the page turn starts ("fwip") |
| `plant` | i (parade index), x, y (its spot in the parade) | the star token lands; parade toy i pops up |
| **`chick`** / **`chickTap`** | x, y | the wind-up mouse appears / is tapped (spins round twice: "Squeak!") |
| `bubbles` / `bubblePop` | x, y, n · x, y | |
| `bloomWave` | i, k (order), n, x, y | sessionDone: each parade toy hops, 0.25 s apart, left → right |
| `bloom` | x, y (gy) | the giant music box starts rising (after the wave) |
| `bloomOpen` | x, y (its top) | 1.6 s later: its lid opens, the gold star rosette pops up (music-box finale, sparkle + confetti) |
| `talk` / `talkAsk` / `talkResult` / `levelDone` | as before | |
| `sessionDone` | stars, pictures, flowers (count) | |
Removed: **`drip`** (no rain drips off the pieces; rain may splash on the wagons — weather only), `splash`, `scrollCatch`.

## 8. Content (`TB.Content`, DESIGN §D.2 / §5.1)
- OBJECTS car, ball, drum, boat, kite, top, bucket, umbrella; ANIMALS bird, duck, rabbit, owl, cat, butterfly, bee, turtle; SCENES colors
  playroom · shapes blockcastle · count teaparty · animals / initial playmat · size dollhouse · letters / lower / add / sub / oddeven abcwall.
  Counting at ages ≤ 4: `kind 'eggs'` = buttons (nameKind `eggs`, n 1–5). The size topic picks 2 of the 8 toys; Talk time picks any toy.
- `initial`: EN bird B, duck D, rabbit R, owl O, cat C, butterfly B, bee B, turtle T → 6 distinct initials; VI chim C, vịt V, thỏ T, cú C,
  mèo M, bướm B, ong O, rùa R → 7. Rounds hold ≤ 5 pieces (4 + 1): every initial round has distinct initials (self-checked).
- Everything else (counts, distractors, colour clashes, prevAns, usedKeys) unchanged.

## 9. Weather (`TB.Weather`, DESIGN §D.4)
`setWeather(i, {instant})` (0 morning, 1 noon, 2 sunset, 3 night; 2.5 s crossfade of the colours AND every numeric field), `resize(W, H,
groundY)`, `update(dt)`, `setParty(on)`, **`setNightLight(x, y)`** (screen px of the star night-light; default 0.86 W, 0.55 groundY — main
should pass the env RECIPE's position), `addDust`, `setLawn` / `setWater` (kept, unused), `burst(x, y, {kind, n, color})`.
- `ambient`: `skyTop, skyMid, skyBottom` (the WINDOW sky = tools/art_env.js SKYC; 2-stop moods get the exact midpoint as skyMid),
  `tint` (room overlay = art_env TINT: morning `rgba(255,226,170,0.050)`, noon null, sunset `rgba(240,150,80,0.130)`, night
  `rgba(40,44,96,0.350)`), `light` (1 / 1 / 0.88 / 0.6), `darkness` (= 1 − light), **`sunX, sunY` NORMALISED 0..1 inside the window
  pane(s)** (morning 0.22, 0.68 low left; noon 0.62, 0.14 high; sunset 0.7, 0.78 low; night below the pane), `sunA` (1 / 1 / 1 / 0),
  **`moonX, moonY`** (normalised; night 0.72, 0.26), **`moonA`** (night 1), **`starsA`** (night 1), **`lampA`** (0 / 0 / 0.6 / 1 = art_env
  LAMP_ON), **`beamA`** (morning 1, noon 0.2, else 0), `wind` (window breeze: morning 0.08·(1 ± 0.45) + 0.02 gust ≈ 0.1, noon 0.1·… +
  0.2 gusts ≤ ± 0.35 (85 % blowing right), sunset ≤ 0.12, night exactly 0), `gust`, `tree` (plant lean = wind × 0.05 + 0.01 sin),
  `rain 0, rainbow 0, puddles 0` (always), `window` = `lantern` = lampA, `party`, `mood` / `env` ('morning'…'night'), `moodIndex`,
  `envFrom`, `envMix`.
- Particles (≤ 120, ambient ≤ 56): morning 14 `mote` (cream, inside the beam area: x 8–62 % of W, drifting up 5–12 px/s, swaying);
  noon 6 `sparkle` glints in the air + 5 white `mote`; sunset 12 `mote` tinted `#FFD9A8`; night 6 slow `star` twinkles (2–3.5 s) + 6
  `dot`s with `glow: true` orbiting the night-light slowly (30–120 px). Party: gold stars + sparkles (front).
- Bursts: `hay` = **rug fuzz** (8–14 px cream bits kicked up low and sideways, strong drag, settle back down ≤ 40 px/s onto the rug
  line, gone in ≤ 0.9 s), `petals` = tiny confetti stars (sprite `petal`, muted pastels), `leaves` = alias of `petals`, `confetti`,
  `stars`, `sparkle`, `dust`, `dots`, `splash` (harmless ring + droplets). Sprites: sparkle, mote, hay, splash, droplet, star,
  confetti_a, confetti_b, dot, dust, petal (`leaf_a`, `leaf_b`, `fluff`, `rain` are no longer used). Clouds: 6 `cloud_a`/`cloud_b`, how
  many show by mood (2 / 4 / 3 / 1 faint), drifting slowly + the breeze — render shows them only through the window.

## 10. Bot (`TB.Bot`)
Unchanged: it acts only while `world.interactive` (so it waits for every piece to stand, `parked`, and the ask); every press aims at
`pieceHit(id)` = the CURRENT centre (standing, wobbling); drags along a Bézier to the slot ± 30 px.

## 11. Playtest
**Toy room (2026-12-27):** see §0 (typical 4-year-old chapter 84.7 s [75–94], session 6.0 min; 0 stuck / NaN / off screen in 732 sessions).

**Hay Wagon (2026-12-06, after the train; HEAD's washing-line world.js run through the SAME sims as the baseline).**
`hs_playtest.js --n 120 --ages 3,4 --models slow3,typical --jobs 4` (0 failed, 0 NaN / stuck / off screen / rounds > 120 s):
| model | age | session min (p90) train | baseline (washing line) | chapter s mean | round s (p90) |
|---|---|---|---|---|---|
| typical | 3 / 4 | 6.0 (6.4) / 6.0 (6.3) | 6.0 (6.2) / 6.0 (6.3) | 84.4 / 84.3 (was 84.4 / 84.8) | 22.0 (29.2) / 21.7 (30.2) — was 21.9 / 21.6 |
| slow 3-year-old | 3 / 4 | 7.2 (8.1) / 7.4 (8.3) | 7.2 (8.0) / 7.3 (8.0) | 102.8 / 105.6 (was 102.5 / 103.8) | 40.7 / 42.0 — was 40.9 / 41.7 |
`--n 30` all models: perfect 4.9 / 5.6 (= baseline), tap-only 6.1–6.2, slow tap-only 7.6–7.7, tapper 6.0–6.4 (= baseline within
noise). `extra_stats --n 40 --ages 3,4`: **round → first ask 1.10 s (p90 1.10; was 1.21–1.24, p90 1.33)**, page turn + seed →
next round 1.67 s (unchanged), 1.04–1.36 back-in-the-hay per round, 2.9–3.1 pieceLand / round, 1.00 trainOut / round.
`swing_stats --n 12 --ages 3,4,5`: |θ| p50 0.5° (breezy 3°), p95 2.5–5.4°, max 14–17°; a press where the piece was 0.2 s ago hits it
100 %; 0 frames with two pieces overlapping on one train.

Older numbers (Rainy Garden 2026-12-02, washing line): typical 5.8 (6.2), slow3 6.9–7.0 (7.8) at n 30 — the same model as the
baseline above (that run had levelDoneTime 3.6 s; it is 5.0 s now).
Earlier history (Pom's Puzzle Town / Treasure Map QA rounds 2 and 5) is why assistAfterYoung = 3, askGap = 1.0, chapterTimeLimit = 65,
chapterMinRounds = 2, a distractor in every round but the first warm-up, sizeK 1.35 / 0.9.

**QA fix round (2026-12-06, slower drive-in, per-round portrait rows, card sink, pumpkins above the hay):** `hs_playtest --n 40
--ages 3,4 --models typical,slow3,taponly` (0 failed): typical 6.0 (6.5) / 5.9 (6.3), slow3 7.1 (7.9) / 7.4 (8.3), tap-only 6.2 / 6.0 —
unchanged; `extra_stats --n 30`: round → first ask 1.40 s (p90 1.50), turn → next round 1.67 s.

## 12. Deviations from DESIGN (agreed / to note)
- State during alive / turn is `roundDone` (phase `alive` / `turn`); `sx`, `sy` include the lift scale; `w.pieces` is in draw order;
  slots and placed pieces are in board rest coordinates.
- **Standing geometry:** DESIGN writes base.y = bed top + sink and L = size/2 − sink; to keep the visible bottom only `sink` deep in
  the hay, the base (pivot) is at the hay surface (`line.y + bob`) and the piece's bottom is sink = 0.18 × boxH below it
  (centre = base + L·(sin θ, −cos θ), L = boxH/2 − sink). `line.y` = that hay top.
- The hit radius stays 0.6 × size + **26** (DESIGN §0.3 writes + 14; the tested rule since Pom's Puzzle Town is + 26).
- `parked` fires at the brake → spring hand-over (the train is at its spot, still rolling ≈ 12 px over and back); the ask may come
  during that settle — the hit circles follow the pieces.
- The overshoot is capped (2–12 px) per train so the tractor's nose never leaves the safe area; the roll-back (≤ 1.5 px) may enter
  Lulu's 10 px box padding, never her body.
- Pieces of the size topic are spaced by their real sizes (≥ 1.3 item, ≥ mean size + 12 px) instead of 1.3 × the biggest piece.
- (history, superseded by the mouse floor strip) The chick kept the board-frame ledge (DESIGN §0.1 "along the farm track" would put it under the train); it hops (70 px/s) and
  pecks; it flutters down / up in place instead of walking in.
- `w.fish` = the toy hippo bubble machine; it sits at the bottom of the bubble band right of the board (portrait: under the board's
  corner, above rows[0].top − 26).
- The wind-up mouse runs on the floor strip just under the board frame (behind the easel legs), not on the rug in front of the
  shelf (DESIGN §D.1): the rug is full of standing pieces and the chest. When no strip is free the bubbles replace it that round.
- Leftover distractors at round end keep the `poof` (DESIGN §D.3 allows it) instead of hopping back into the chest.
- Flight times out of the chest are 0.55–0.7 s (DESIGN says 0.45–0.65) so that the arcs keep real gravity (2600 px/s²) with the
  0.8–1.1 item apex.
- The pumpkin patch is filled in a spread order (not left → right) so a 4-round chapter already decorates the whole strip; it sits
  on the grass just above the bottom train's hay (rows[last].line − 4), behind the train and the standing pieces — the track is
  full of train on every layout (Lulu on the left, the tractor's room on the right), so there is no clear x range for it there.
- Help: once the assist has armed (assistAfter presses without progress), it STAYS armed — every grab gives the asked piece and a
  tap glides it in — until the asked piece is placed (a touchcancel / near miss / wrong drop of the assisted piece no longer
  resets it; QA P2).
- Rotation: a piece still flying home when the viewport changes is put back at once — with its `peg` (kind of its flight).
- `leaf_b` stays a sprite (the `leaves` burst); the ambient breezy emitter uses `leaf_a` + `hay`.

## 13. QA fix round (2026-12-02, after the first visual / functional / playtest QA)
(History — Toto's Rainy Garden; the washing-line items below are superseded by the hay wagon train, §3–§5.)
- **Landscape layout (all landscape shapes):** the speech bubble moved into the LEFT column above Lulu (`bubbleCol`: x =
  ins.left + 12, y = ins.top + 18, w = up to the board frame − 10, h ≤ 168 and ≥ 16 px above Lulu's box; the DOM bubble hugs
  its text there: min 55 % of the box, balanced lines, font ≤ 0.125 × width). The board starts at ins.top + 18 + frame + 8 and
  is the bigger of (A) beside the measured HUD (right edge ≤ HUD x − 20) or (B) full width under the HUD; height ≤ tray − 30,
  aspect 1.4 … 1.75 (2.5 on phones / wide). iPhone landscape age 4: board 537×215 → 744×314; iPad 1180×820: 381×218 →
  ≈ 606×355. Phones in landscape never use an item below 112 (`phoneItemMin`), so ages 6–7 keep ≥ 100 css hit circles.
  Measured top boxes push the board down only where they overlap its x range.
- **Chick ledge:** a ledge whose head band would leave the screen is skipped (landscape: the board is at the top) → the chick
  creeps along the easel's bottom ledge there; it always creeps ≥ 2.5 s in before pausing (a ≈ 8–9 s visit on any ledge).
- **Washing line:** several rows share ONE pair of tall posts (the right post always; the left one unless a rope at Lulu's
  height would then cross him). Outer pieces never swing off the screen: |θ| is limited so the swung box edge
  (peg ± (L·|sin θ| + w/2·cos θ + h/2·|sin θ|)) stays inside the safe area + 2 px (not while sliding in).
- **Frog in portrait:** with no room beside the board the frog peeks out of a lawn puddle under the board's bottom-right corner
  (≤ the top rope − 26); the bubbles rise over the board's right half.
- **Eggs:** every eggs piece is ONE cream garden tag (136 × 132 design units, a string hole on top) with the eggs on
  it (same egg size for every n); the shadow = the tag with light egg marks (like the dot cards).
- `windSwing` 0.15 → **0.25** (breezy lean now visible: ≈ ± 0.2 rad); `levelDoneTime` 3.6 → **5.0** s (the chapter praise with
  the child's name is heard in full).
