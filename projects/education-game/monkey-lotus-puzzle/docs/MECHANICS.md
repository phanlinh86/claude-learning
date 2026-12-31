# Tibu's Lotus Pond Puzzle — Mechanics (`LP.CONFIG`, layout, motion, render contract, events, playtest numbers)

## 0. Lotus pond (DESIGN §E.3 / §E.8 — read this first; §0a below is the toy-room history, the rest of the file is inherited)
Internal names are API and stay: `w.lines` = one **POND ROW** (water band) per used tray row, `line.tractor` = the **mossy rock +
reeds** at the row's right end (where the little stream comes in), `line.wagons` = water segments under the leaves, `line.mouth` =
the rock's top centre, `line.lid` = **always 0** (no lid), `line.jolt` = the reeds' kick spring, `hay` / `hayPuff` = ripple rings +
droplets, `peg` = back on its leaf, `flowers` = the **lotus bank**, `seed` = the firefly, `bloom` = the giant lotus, `fish` = the
**koi**, `chick` = the **tree frog**, kind `eggs` = **mangoes**. Read every "rug / chest / hay / wagon / tractor / mouse" below with
that mapping.
- **Content** (`content.js`): `LP.OBJECTS = lantern, ball, drum, boat, kite, top, bucket, umbrella`; `LP.ANIMALS = parrot, duck,
  elephant, owl, tiger, butterfly, bee, turtle`; `LP.SCENES` colors → riverbank, shapes → temple, count → mangotree, animals /
  initial → waterfall, size → treehouse, letters / lower / add / sub / oddeven → vinewall. Counting ≤ 4: kind `eggs` (nameKind
  `eggs`) = mangoes. `LP.TOY_WORDS` (initial topic): EN parrot P, duck D, elephant E, owl O, tiger T, butterfly B, bee B, turtle T
  (6 distinct initials); VI vẹt V, vịt V, voi V, cú C, hổ H, bướm B, ong O, rùa R (6 distinct). An initial round (≤ 4 + 1) picks one
  animal per initial, so it always finds 5 distinct initials (shared letters handled as before: one animal per initial). Colour
  pairs and the per-round self-check unchanged (≈ 35 000 generated rounds re-checked).
- **Leaves** (`w.leaves[]`, one per resting spot, DESIGN §E.8): `{id 'f'+pieceId, row, x, y, w, unfurl, sink, rock, hay, fy,
  pieceId|null, empty, state 'wait'|'rise'|'float'|'furl'} + _px _py`; removed from the array when sunk. `x, y` = the leaf centre on
  the water INCLUDING the bob: `y = line.y + clamp(fy + min(0, rise), ±bobMax)`, `x = spotX + sa·sin(2π t / sper + φ)·unfurl`.
  - **Width** `w = leafK 1.15 × piece size`, shrunk where needed so that two neighbours (each swaying ± sa) keep ≥ `leafGapPx 4` of
    water between them and no leaf reaches into Tibu's box (`row.x0`) or the rock (`tractor.x − 2`). `sa` (sway amplitude, ≤ 3 px)
    is limited so a swaying piece box never leaves its row. (Measured: neighbours at the 1.3 × item spacing keep ≈ 6 px; the size
    topic's big leaf shrinks a little.)
  - **Buoyancy:** `fy = swell + d`; `d` = damped spring **ω 5.5, ζ 0.22** (period 1.17 s, ≈ 3 visible bobs, < 0.3 px in 4 s),
    kicked by first peaks (px, + down): a jump landing `dipLand0 3 + dipLandK 0.003·vy` (≤ `dipMax 8`; measured 5.3 px), lifted off
    `dipPick −4` (the leaf bobs UP), back on it `dipBack 5`, a tap `dipTap 2`. Idle `swell = swellPx 2.5 · sin(2π t / per + ph)`, per
    2.6–3.4 s per leaf. `|fy| ≤ bobMax 9` (the layout's headroom). `rock = clamp(−0.004 · (bob velocity) + 0.02 sin(…), ± 0.12)·unfurl`.
  - **The standing piece rides it:** `piece.base = (leaf.x, leaf.y)` every sub-step (also while it is away: homeX / homeY follow
    the leaf, so every flight home lands exactly on the live leaf).
- **Enter** (`_startWave` / `_riseLeaf` / `_stepJump`): at `waveAt 0.15 s` each row's leaves are queued farthest from the rock first,
  `leafGap 0.2 s` apart. A leaf **rises** (`leafRise {id, piece, row, x, y}`; the first one of a row = **`wave {row, x, y}`**): the
  furled cone pops up from `riseDepthK 0.3 × item` under water on a spring (ω 18, ζ 0.42 → ≈ 23 % overshoot above the surface,
  render: `sink` = rise / depth while under), **unfurls** `unfurlAt 0.12 s` after (0 → 1 over `unfurlTime 0.35 s`, ease-out cubic).
  `jumpAt 0.22 s` after its leaf started rising the piece **jumps out of the water** (`piecePop {id, row, x, y, toX, toY, T}`, the
  reeds kick `joltLaunch 0.06`) from `jumpSideK 0.5 × item` beside its spot (on the rock's side when there is room, else the other)
  at the surface: a constant-gravity arc (`jumpG 3600`, apex `jumpApexK 0.7 → 0.9 × item` above the landing centre, flight
  `jumpT 0.42–0.55 s`; measured 0.50–0.52 s), constant vx, it grows 0.55 → 1 in 0.12 s and spins **½ turn (out of the water upside
  down) or 1 turn**, alternating per spot, ending exactly upright (`rot = r0·(1 − v)`, no interpolation jump). It aims at the leaf's
  calm position (spot + sway, surface + fy, without the cone's rise transient). **Touch-down** on the leaf: squash `landSquash 0.16`
  (sy 0.84 / sx 1.13), θ kick `0.2·min(1, |vx| / 600)` (≥ 0.08) in its flight direction, `piece.hay = leaf.hay = 1`, the leaf dips
  (above), **`pieceLand {id, i, row, x, y = base}`**, state `rest` at once (no bounce: the leaf's dip is the bounce) → 2–3 wobbles.
  Row all standing → **`parked {row, x (rock centre), y (groundY)}`**. The ask comes when every row is parked and phaseTime ≥
  enterMin 1.1 (sim: round → first ask 1.22–1.37 s mean, max 1.73 s with 5 pieces in one row; the last landing ≤ 1.7 s per row).
- **Pickup:** lifted off its leaf: `hayPuff {kind 'pickup'}`, ripples, the leaf bobs up and stays at its spot (`empty`, bobbing), row
  neighbours wobble ± 0.05. **Back on the leaf** (home / near / wrong / tap): `peg` + `hayPuff {kind 'land'}`, the leaf dips 5 px
  (tap 2). **Placed:** its empty leaf **furls** (`furlTime 0.25 s`) **and sinks** (`sinkTime 0.35 s`) → **`leafSink {id, piece,
  kind 'placed', row, x, y}`** at the furl start (bubbles / "bloop" there), removed when under.
- **Round end:** leftover distractors now STAND during the alive phase (no `poof` at 0.3 s any more). At `outAt 0.15 s` into the
  page turn they hop off one by one (`outGap 0.08 s`, left → right): `hayPuff {kind 'pickup'}` + the leaf bobs up, a small arc
  (`outHopT 0.36 s`, apex `outHopApexK 0.3 × item`) to `outHopSideK 0.6 × item` beside the leaf and 0.15 item under the surface
  (piece state `drop`, `ch.ph 'out'`, `air 1`, it shrinks away over the last 30 %) → **`poof {id, kind 'splash', x, y = surface}`**,
  gone; its leaf furls + sinks (`leafSink {kind 'out'}`). When the last leaf is under: **`trainOut {row, x, y}` once** (rows →
  `mode 'done'`). One leftover: trainOut at 1.11 s into the turn (inside the 1.65 s turn + seed); none: at outAt. The next round
  starts 1.65 s into the turn as before, with new furled leaves (`state 'wait'`, sink 1) and its pieces under water (pop 0).
- **Rotation / resize:** the drag is cancelled, the leaves are re-packed onto the new spots (widths recomputed, twins snapped, a leaf
  already sinking is dropped at once); **mid-enter** every leaf is up and flat at once, every piece still waiting / jumping stands on
  its leaf (its `pieceLand`), a row the rotation added gets its `wave`, every row `parked` (order wave → pieceLand → parked → ask);
  **during the round end** every leftover is in the water at once (its `poof splash`), every leaf gone, `trainOut` once.
- **Tree frog** (`chick`): the same bank strip under the board frame as the mouse had (§0a; its box is `chickHopClear 12` px taller
  for the hop). Fades in 0.4 s at the strip's right end, then **hops**: arcs of `chickHopT 0.5 s`, `chickHopLen 56 px`, `chickHopH
  22 px` high, `chickHopPause 0.3 s` sits between hops (mean 70 px/s); a started hop always finishes its arc. At its stop it sits
  `chickPause 1.2 s` puffing its throat (`peck`), hops back, then hops on fading (0.6 s) — ≈ 7 s; untapped it comes back once 5 s
  later. Tap → `chickTap`: `flap` → 1 and **one somersault hop in place** (`chickFlapTime 1.2 s`, `spin` 0 → 2π eased, `chickFlipH
  70 px` high). Fields: `hop` 0..1 (= 4u(1 − u) of the current arc), `lift` px (feet already lifted: `y = strip y − lift`), `step` =
  arc phase, `creep` 1 while in a hop, `hu` (hop progress, −1 when sitting).
- **Koi** (`fish`): `_koiSpot()` on the bottom pond row's water, right of the row's centre and left of the rock, at the x farthest
  from every leaf edge; `y0 = surface + 6`; it rises 18 px while `a` fades in (0.3 s), bobs ± 3 px, `puff` on each bubble. The
  bubbles themselves still rise in the safe band (right of the board, or over its right half in portrait) so they never cover a
  piece (tap safety); render may draw a thin bubble trail from the koi.
- **Lotus bank** (`flowers`): kinds 0 pink-blush lotus / 1 white water lily / 2 reed + cattail, `flowerColors ['#EBC3C8', '#F6F1E4',
  '#B9C98E']`, spot = bottom row's surface − 4 (behind the leaves); grow spring + sway as before; `spin` stays 0 (`flowerSpin 0`).
- Tests: `node tests/unit/run.js` 58 tests (new / rewritten: leaves enter sequence (event order, leafGap spacing farthest from the
  rock, rise overshoot, unfurl time, jumpAt, gravity = the arc's g ± 3 %, apex 0.6–0.95 item, flight 0.42–0.55 s, ½ / 1 turn, upright
  landing + squash + leaf dip + ripples + θ kick, no rotation jump, ask ≤ 2.0 s, ≤ 1.7 s per row, leaves settle flat), leaf buoyancy
  (first peak, period, bobs, settle, swell 2.5 px, sway ≤ 3 px, rock, the piece rides it), pond geometry on 17 viewports × 5 ages
  (rock, reed room, leaves never overlap / over Tibu / under the rock), pond rows, pickup (leaf bobs up, stays, dips back), round end
  (placed leaf sinks 0.6 s, leftovers hop off → poof splash → leaves sink → trainOut once, timing), tree frog (strip, hop arcs 0.5 s /
  22 px / 56 px, sits, somersault 70 px), koi spot, rotation mid-enter / during the round end; bot sessions per age 3–7 × 5 viewports
  × 2 skills: resting pieces ≥ 44 px below the board zones and on their leaves, leaves checked every 0.5 s, no NaN).
- High-speed sim 2026-12-31 (`hs_playtest --n 20 --ages 3,4 --models typical,slow3,perfect,taponly`, 160 sessions; `--n 3` all 14
  models × ages 5–7, 108 sessions; `hs_chest --n 4` 6 models × ages 3–7, 120 sessions): 0 failed, 0 stuck rounds / states, 0 NaN, 0
  off screen, 0 missed 2-wrong hints, 0 pieces grabbed during the enter. Typical 4-year-old: chapter 84.6 s [p10 75.6 – p90 94.7],
  round 22.0 s (p90 29.9), session 6.0 min (p90 6.2); typical age 3 84.1 s [74–97], 5.9 min (p90 6.4); slow 3-year-old 100–101 s
  per chapter, session 7.0–7.1 min (p90 7.9–8.0); perfect 69–79 s; tap-only 86–90 s. Round → first ask 1.2 s (toy chest: 1.4–1.5).

## 0a. Toy room (history — superseded by §0)
Internal names are API and stay: `w.lines` = one **rug row with its TOY CHEST**, `line.tractor` = the chest box, `line.wagons` =
rug segments under the pieces, `hay` / `hayPuff` = rug fuzz / a fuzz puff, `peg` = back on the rug (standing), `flowers` = the
**toy parade**, `seed` = the gold star token, `bloom` = the giant **music box**, `fish` = the toy hippo bubble machine, `chick` =
the **wind-up mouse**, kind `eggs` = **buttons**. Read every "hay / wagon / tractor / train / pumpkin / chick" below with that mapping.
- **Content** (`content.js`): `LP.OBJECTS = car, ball, drum, boat, kite, top, bucket, umbrella`; `LP.ANIMALS = bird, duck, rabbit,
  owl, cat, butterfly, bee, turtle` (unchanged); `LP.SCENES` colors → playroom, shapes → blockcastle, count → teaparty, animals /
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
    down to the top rug row's front edge are tried, nearest the preferred first), x between Tibu's box + 20 and the top chest − 20.
    A walk position is free when the mouse box (x ± 48, feet − 84 … feet) clears Tibu, the speech bubble, the HUD / every measured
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
- **Content** (`content.js`): `LP.OBJECTS = kite, umbrella, boot, bucket, can, pinwheel, lantern, birdhouse`; `LP.ANIMALS = bird,
  duck, rabbit, owl, cat, butterfly, bee, turtle`; `LP.SCENES` colors → castle, shapes → village, count → raingarden, animals /
  initial → meadow, size → hill, letters / lower / add / sub / oddeven → bridge. `LP.TOY_WORDS` (initial topic): EN bird B, duck D,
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


Owner: mechanics engineer. Code: `game/js/{rng,content,world,bot}.js` (weather.js: environment artist). Contract: `docs/DESIGN.md` §E (overrides), §2, §5.1–5.5.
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
- Determinism: content, the surprise round and its type use the world's seeded `LP.RNG`; cosmetic randomness (wiggles, track
  bumps, blinks, chick / bubble details, the landing wobble direction when the piece came straight down) a second seeded generator. Same seed +
  the same inputs (and the same `setWind` values) on the same sub-steps → the same events whatever the frame size.
- Every moving thing is a damped spring (`spring(o, k, kv, target, ω, ζ, h)`, semi-implicit Euler), the standing spring-pendulum
  (§5), a closed-form drive profile (the train), or a closed-form constant-acceleration arc (`World.arc`); `World.kickFor(peak, ω,
  ζ)` gives the initial velocity whose first peak is `peak` (every squash / jiggle / wobble kick / suspension bob).
- **Wind:** main calls `world.setWind(weather.ambient.wind)` every frame (−1..1, > 0 blows right). Without it (headless, tests)
  the world uses the same wind model as `LP.Weather` for its mood (`windEcho` / `windGusty`, deterministic in time). `w.wind` = the
  wind used this step.
- The world never needs `puzzle_art.js`; when `LP.PuzzleArt.pieceBox` is loaded it uses the real visible box (standing lever
  L, sink, drop zones), else a size × size box.
- `world.rngSeed` = the RNG seed (was `world.seed`; **`w.seed` is now the flying flower seed**).

## 2. Public API (`LP.World`)
`new LP.World({seed, age, lang, width, height, ins, config, hudKeep})`, `setViewport(W, H, ins)` (no-op when nothing changed; set
`world.hudKeep = [{x,y,w,h}…]` then call it again), `setAge(a)` / `setLang(l)` (apply at the next `newSession`), **`setWind(v)`**
(`null` = back to the built-in model), `newSession({lastTopics})`, `levels`, `startLevel(i)`, `update(dt)`, `drainEvents()`,
`skipTalk()`, `resetNudges()`, `talkAnswer(choiceId)` → bool, `hint()` → `{piece, slot}` | null, `prompt()`, `cancelDrag()`,
`drawOrder()` (= `w.pieces`, already sorted).
Fields: `layout, hudKeep, state, phase, level, topic, round, cur, step, stepInfo, roundsPerLevel, stars, levelStars, roundStars, misses,
talk, talkAnswered, alpha, stateTime, phaseTime, interactive, weather (= level % 4 = the mood), pieces, slots, board, lines (= the
rug rows + chests), tibu, chick (= the wind-up mouse), bubbles, fish (= the toy hippo), hintHand, seed (= the star token), flowers (= the toy parade), bloom (= the music box), pictures, magnet,
held, finger, wind`.
States `menu → intro (2.5 s) → round [enter (the chest lids open, the pieces pop out) → play] → roundDone [alive 2.4 s → turn (page turn 0.9 s + seed 0.6 s +
0.15 s; the chest lids open at 0.15 s and shut at 0.9 s → trainOut + hop)] → … → talk → levelDone (5.0 s) → … → sessionDone (parade wave → music box)`.

**Input (one active pointer; extra fingers are dropped upstream)** — logical px:
- `pointerDown(x, y)` → `'grab'` (a standing piece under the finger, or one flying home: hit circle r = 0.6 × size + 26 around its
  CURRENT (tipped, train-carried) centre, the nearest centre wins — a piece always wins over a surprise; a press on its base in the
  hay grabs it too; pieces riding in are not grabbable) | `'chick'` |
  `'bubble'` | `'tibu'` (tap fires on release) | `'soft'` | `'early'` (during enter) | null.
- `pointerMove(x, y)`; `pointerUp(x, y)` → `'snap'` | `'nearMiss'` | `'wrong'` | `'home'` | `'tap'` | `'pokeTibu'` | null.
- **Tap** = moved < 24 px and released within 0.35 s → the piece glides back to its spot in the hay (0.16 s, **no hop**), `tapPiece`,
  then `peg {kind:'tap'}` + a wobble kick (first peak 0.25 rad, its top away from the finger) + a small wagon dip (3 px); never a
  drop, never a mistake.
- A release judges the **release point: the piece centre or the finger point** (either inside counts): asked piece in its slot zone
  (or, with `magnet`, anywhere in the board zone) → snap; asked piece elsewhere on the board → near miss; another piece on the board
  → wrong (a miss); off the board → home (quiet). findAll: any unplaced target is "asked".
- `cancelDrag()` (touchcancel / pause / rotation): the held piece glides home (→ `peg {kind:'home'}`), no other event.
**Test hooks (logical px):** `pieceHit(id)` → `{x, y, r}` (CURRENT centre), `slotDrop(id)`, `slotZone(id)`, `boardZone()`,
`tibuHit()`, `chickHit()` / `bubbleHit()` → `{x, y, r}` | null, `answer()` → `{piece, slot}` | null, `pieceById`, `slotById`.
Static: `World.logicalSize`, `World.computeLayout(W, H, ins, cfg, age, hudKeep)`, `World.placeSlots`, `World.traySpots(L, n, maxSize,
cfg, sizes?)` (with the real piece sizes: neighbours ≥ max(1.3 item, mean size + 12 px) apart), `World.standReach(w, h)`,
`World.kickFor`, `World.arc`.

## 3. Render contract (what render.js reads; everything else is internal)
```
w.layout   W, H, ins, portrait, tall, phone, wide (landscape fallback: the board may be 2.5 : 1), groundY, bubble, hud, tibu {x, y (FEET), h, w},
           tibuBox, board {x, y, w, h, r 26}, frame 22, item, maxSize, slotScale 1, hitR,
           train { bedLift (0.16 item: front edge → water surface), wheelR (legacy), tractorW (0.95 item), tractorH (0.75 item) = the rock, lidH (0.8 item: reed room above the rock), couple (0.06 item), wagonPad (0.12 item),
                   sinkK 0.10, bobMax 9 (layout headroom), side 6, rowH (front edge → the highest corner of the biggest standing piece or a shallow card + 9 px headroom) },
           tray {x, y (the zone line: every piece corner stays ≥ 44 px below every drop zone), w, h,
                 rows [{x0, x1 (where piece boxes may stand; the rock's room is right of x1), y (the row's FRONT EDGE = groundY − 2
                        for the bottom row), line (the WATER SURFACE = y − bedLift), top (the highest a piece corner can reach)}] (top row first),
                 spots [{x (base x), y (standing centre of a normal piece at rest), row}], used [row idx], roundSpots}, keep [boxes], safe, fits
           (pegLen / pegAbove / swingRise are GONE; the sign posts' feet (drawEaselLegs) should stay ≥ 20 px above rows[0].top in portrait)
w.board    unchanged (see below)
w.lines[]  ONE POND ROW (water band) per used tray row (bottom row last):
           { row, mode 'wait' (no leaf up yet) | 'in' (leaves rising, pieces jumping on) | 'park' (every piece stands) | 'out' (round
             end: leftovers hop off, leaves sink) | 'done' (all gone; still drawn),
             x0, x1 (the outer water segment ends), y (the WATER SURFACE the leaves float on = groundY − 0.16 item),
             groundY (the row's front edge: the rock stands on it), top (the row's highest piece corner),
             tractor {x (LEFT edge), y (TOP), w (0.95 item), h (0.75 item; y + h = groundY), dir +1} = the MOSSY ROCK + REEDS box
             (the reeds may rise ≤ layout.train.lidH = 0.8 item above tractor.y), mouth {x, y} (the rock's top centre),
             lid 0 (ALWAYS — no lid any more), jolt (the reeds' kick: > 0 at every jump, spring ω 24 ζ 0.3, |jolt| ≤ 0.25 — sway the
             reeds by it), hop 0 (always), wagons [{x0, x1}] (water segments under ≤ 3 leaves each: the shimmer band),
             a 1, ox 0, vx 0, bob 0, wheelA 0, wheelR (legacy, always 0 / unused) }
           + _plid _pjolt _phop (+ _pox _pbob _pwheelA, always 0).
           → PuzzleArt.drawTrain(ctx, line, season, t): the rock + reeds + the trickle, drawn BEHIND the leaves. Empty between
           chapters (talk, levelDone, sessionDone: w.lines = [] and w.leaves = []).
w.leaves[] ONE FLOATING LOTUS LEAF per resting spot of the round (DESIGN §E.8), removed from the array when sunk:
           { id ('f' + piece id), row, x, y (leaf centre ON the water surface incl. the bob fy and the sway), w (≈ 1.15 × piece size,
             never overlapping a neighbour / Tibu / the rock), unfurl 0..1 (0 furled cone rising, 1 flat), sink 0..1 (1 = under: rising
             from under water / sinking at the end), rock (rad ≤ 0.12, the tilt from the bob), hay 0..1 (ripple rings, 1 → 0 in 0.5 s),
             fy (px, + down, ≤ ± 9), pieceId | null (null once its piece is placed / hopped off), empty (its piece is away: held /
             flying home / placed), state 'wait' (under water, sink 1) | 'rise' | 'float' | 'furl' (furling + sinking) }
           + _px _py. Interpolate x, y like pieces. → PuzzleArt.drawLeaf(ctx, x, y, w, unfurl, sink, rock, season, t) AFTER the water
           band and BEFORE the pieces; then (rest pieces) drawHayFront(ctx, base.x, base.y, ≈ boxW, hay, season, t) = the ripples.
w.board    { x, y, w, h, r (rest rect), ox (px slide), tilt (rad about the centre), jig (px, down), shine 0..1, alive 0..1,
           unroll 0..1 (ENTER: the cream paper sheet WIPES in top → bottom: ease-out 1 − (1 − u)³ over 0.7 s — draw/clip the top
             `unroll` fraction of the painting (slots + placed pieces clipped the same way)),
           turn 0..1 (PAGE TURN, smooth over 0.9 s: scale x by cos(turn·π/2) about the board's LEFT edge, darken a little; 1 = gone),
           scene ('castle'|'village'|'hill'|'raingarden'|'meadow'|'bridge'), season 0..3 (= mood), flip (mirrored picture), show }
           + _pox _ptilt _pjig _pturn _pshine _palive _punroll
           → translate(ox, jig) · rotate(tilt) about the centre · turn scale → PuzzleArt.drawBoard(…); slots + placed pieces inside.
w.slots[]  { id, piece, thing, u, v, x, y (centre), size, filled, glow 0..1 } → unfilled: PuzzleArt.drawShadow(ctx, thing, size, {glow})
w.pieces[] { id, thing, slot, size, state 'drop' (under water waiting for its leaf (pop 0) / jumping out of the water onto it / at round end
           hopping off into the water (ch.ph 'out', shrinking)) | 'rest' (STANDING on its leaf) | 'held' | 'snap' | 'placed' | 'home'
           (flying / gliding back onto its leaf) | 'wrong' (shake + arc back) | 'gone',
           x, y (centre, INCLUDING the wobble and the squash offset), rot (= θ while standing; while jumping it spins ½ or 1 turn and
           ends exactly upright — no 2π shift, lerp(_prot, rot) never jumps), sx, sy (squash × lift scale), lift, air (1 while under
           water / jumping / hopping off → draw NO ripple front; 0 standing), hopY 0 (always),
           glow, dim, count, ax, ay, arot, alive, pop (0 = invisible), homeX, homeY (its upright rest centre in the hay NOW), homeRot 0,
           boxW, boxH,
           base {x, y} (the pivot = ITS LEAF's x, y: it rides the bob; also while the piece is away) + base._px _py,
           hay 0..1 (ripples at its base: 1 at a pickup / a landing on its leaf → 0 in 0.5 s), leafId,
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
w.seed     null | the FIREFLY { x, y, t 0..1 (flight progress), a (alpha), i (bank index) } + _px _py → PuzzleArt.drawSeed(ctx, r ≈ 10, t)
           (only during the turn phase, after the page turn: 0.6 s arc, apex 110 px, from the board centre to bank spot i)
w.flowers[] = the LOTUS BANK { i, x, y (bottom centre = the bottom row's surface − 4: on the pond edge just behind the leaves; draw it
           BEFORE the rocks / leaves / pieces), grow 0..1 (spring, ≈ 30 % overshoot: may exceed 1 for a moment = the pop-up),
           color ('#EBC3C8' | '#F6F1E4' | '#B9C98E'), kind 0 pink-blush lotus | 1 white water lily | 2 reed + cattail clump (= i % 3),
           sway (rad: wind × 0.15 + 0.05 sin), pulse 0..1 (finale wave bump), spin 0 (always) } + _pgrow _psway _ppulse _pspin
           → translate(x, y) rotate(sway) scale(1 + 0.15·pulse) → PuzzleArt.drawFlower(ctx, size ≈ 0.5 item, kind, color, grow, t)
w.tibu     { x, y (feet), h, mood idle|talk|happy|cheer|think|oops|wave|point|ooh, moodT, blink, look −1..1, hop 0..1 (+ _phop) }
w.hintHand null | { id, slot, x, y (fingertip), x0, y0 (the piece's rest centre on its leaf), x1, y1 (slot), t, press, alpha }
w.chick    null | the TREE FROG { x, y (FEET: its bank strip under the board frame − lift), dir ±1 (TRAVEL direction: −1 = hopping LEFT —
           flip the art by dir), hop 0..1 (4u(1 − u) of the current arc), lift (px the feet are up: hops ≤ 22, the tap somersault ≤ 70),
           step 0..1 (arc phase), creep 1 while in a hop else 0, peck 0..1 (sitting at its stop: the throat puffs), flap 0..1 (≥ 0.5 →
           chick_flap.svg = mid-hop / happy), spin (rad 0 → 2π over the 1.2 s tap somersault, eased: rotate about its body centre; 0
           otherwise), a 0..1 (alpha), rise 0 (always), size 96, state 'land' (fading in 0.4 s, sitting) | 'walk' (hops / sits) |
           'flap' (tapped: the somersault, 1.2 s) | 'fly' (leaving: hops on, fading 0.6 s), t, lo, hi } + _px _py _pspin
w.bubbles[] { x, y, r, wob, pop 0..1, state 'rise'|'pop' } + _px _py → PuzzleArt.drawBubble(ctx, r, {pop}) (render may tint them pastel rainbow)
w.fish     null | the KOI { x, y (head centre peeking out of the bottom pond row's water, right of centre, at the most open water
           between / beside the leaves: y0 = surface + 6, rises 18 px while a fades in, bobs ± 3 px), a 0..1 (peek), puff 0..1 (1 when a
           bubble is blown, → 0 in 0.3 s) } + _px _py _pa → PuzzleArt.drawFish(ctx, size ≈ 70, a). The bubbles rise in their safe band
           (right of the board, or over its right half in portrait), never over a piece.
w.bloom    null | the GIANT LOTUS { x, gy (bottom centre: groundY − 30 = rising out of the pond), size (≤ 300, ≤ 0.45 H), y 0..1 (RISE:
           ease-out over 0.8 s — draw translated down by (1 − y)·size, clipped at gy), open 0..1 (the three wobbly swell pulses + the blue
           gold star: the petals open and the star rises at open ≥ 0.6; spring ω 4, ζ 0.8 from 1.6 s), sx, sy (landing squash), glow 0..1, sway (rad),
           t } + _py _popen _psx _psy — sessionDone only, AFTER the bank wave (open = its petals + the gold star on a spring) → translate(x, gy) rotate(sway) scale(sx, sy) →
           PuzzleArt.drawBloom(ctx, size, open, t)
w.talk / w.pictures  as before (pictures: [{scene, season, flip, level, round, topic, pieces [{thing, u, v, rs}]}])
```

## 4. Layout (DESIGN §2 + §0.3) — `computeLayout(W, H, ins, cfg, age, hudKeep)`
- groundY, bubble, HUD, Tibu as before. **item** = 112 (ages ≤ 5) / 104 (6+), × 1.2 when tall or phone if the board holds
  `maxSlots[age]` at 1.25 × item and the trains hold `maxPieces[age]` at 1.3 × item; else the base item; else `itemMin` (104 at ages
  3–5, 96 at 6–7 — only iPad 4:3 needs it); landscape: if still nothing fits, the board may grow to 2.5 : 1 (`layout.wide`).
  `maxSize` = 1.35 × item at ages ≤ 4 (the size topic's big piece), else item.
- **The train band.** Wheels on the track `groundY − 2`; the hay top `bedLift = 0.42 × item` above it; a piece stands with its bottom
  `0.18 × boxH` in the hay, so its upright top is `0.82 × boxH` above the hay; tipped to ±0.3 rad its highest corner reaches
  `standReach = (1 − k) h·cos θ* + w/2·sin θ*` (θ* = min(0.3, atan(w/2 / (1 − k) h)); 0.931 × size for a square piece at k = 0.18,
  1.026 × size for a card at k = 0.08); `rowH = bedLift + bobMax 9 + max(standReach(maxSize, 0.18), standReach(item, 0.08))` (198 px
  at item 112, ages ≤ 4; ages 5+ 0.42 + 9 + 1.026 item).
  **Landscape:** tray.y (zone line) = min(H − ins.bottom − item − (phones 76 : 96), track − rowH − 44); ONE row.
  **Portrait:** row 0 on the track (right of Tibu); rows above are `max(1.3 item, rowH + 6)` apart (beside Tibu, else lifted above her
  head and extended left to ins.left + 24); tray.y = rows[0].top − 44. → every piece corner, tipped to 0.3 rad on a body bounced
  up 9 px, stays **≥ 44 px below the board drop zone**; a row's highest corner stays ≥ 6 px below the wheels of the row above.
- **Per round (portrait):** `computeLayout(…, nNeed)` — the world re-lays out at every round start with the round's piece count:
  the item tier is chosen for maxPieces (pieces never change size between rounds), but a round that needs fewer train rows gets
  them (and the board grows into the freed band). iPad 820×1180 age 4: 3-piece rounds 672×431 on one train, 4-piece rounds 672×228
  on two. Landscape never changes per round (one row anyway). The board / slots / trains of a round are fixed once it starts.
- **Umbrella:** a portrait row that reaches over Tibu (x0 < her box's right edge) keeps its wheels ≥ 44 px above her box (her rain
  leaf umbrella); while a row starting at her right edge holds enough pieces it stays beside her instead.
- **Row x:** pieces stand from Tibu's padded box's right edge (x0 = tibuBox right; above her head: ins.left + 24) to
  `x1 = W − ins.right − 6 − tractorW (0.95 item) − couple (0.06 item)`: the tractor's room is reserved at every row's right end.
- **Trains** (`_layoutPieces`): one per used row. Spots as before (the fewest rows from the bottom, spacing clamp(span / (c − 1), 1.3,
  1.6) × the round's biggest piece) — but with the round's real piece sizes neighbours are spaced by max(1.3 × item, mean size + 12)
  (× the same stretch), so the size topic's big piece fits beside the tractor (iPad portrait, age 3). Pieces of a row are grouped
  into wagons of ≤ 3 (5 → 3 + 2, 4 → 2 + 2); a wagon's bed reaches 0.12 × item past its outer piece boxes (never past the row ends);
  couplings ≥ 0.06 × item; the tractor stands one coupling right of the last wagon (its nose ≤ safe right − 6).
- Board sizes (age 4; was → now): iPhone 393×852 672×524 → 672×524; 852×393 786×314 → 776×310; iPad 820×1180 672×234 → 672×228;
  1180×820 606×355 → 606×353; 960×720 530×379 → 530×379 (age 5: 614×351 → 599×342 at item 104).
- Slots, drop zones (+30 px sides / down, **+90 px up**), board zone (+30) unchanged. Checked on 17 viewports × 5 ages + 400 fuzzed.

## 5. Motion (all numbers are `LP.CONFIG`)
| what | how | numbers |
|---|---|---|
| paper wipe-in | `unroll` = 1 − (1 − u)³ over 0.7 s; `ox` springs 60 → 0, `tilt` = vox × 4e-4 (≤ 0.04); `boardIn` | ω 11, ζ 0.68 |
| **leaves + jump-on enter** | at 0.15 s per row (farthest from the rock first, 0.2 s apart) a furled leaf rises from 0.3 item under water (spring ω 18, ζ 0.42: ≈ 23 % overshoot; `leafRise`, the first = `wave {row}`), unfurls 0.12 s later over 0.35 s (ease-out); 0.22 s after it started rising the piece jumps out of the water 0.5 item beside its spot (gravity arc g ≈ 3600 px/s², apex 0.7–0.9 item above the landing centre, T 0.42–0.55 s, constant vx, ½ or 1 spin turn ending upright, grow 0.55 → 1 in 0.12 s; `piecePop`, reed kick 0.06) → upright touch-down on its leaf (q 0.16, θ kick ≤ 0.2 by vx, hay 1 on piece + leaf, the leaf dips 3 + 0.003·vy px; `pieceLand`) → rest; row all standing → `parked`; ask at all parked (≥ 1.1 s; sim 1.2–1.4 s, max 1.73) | ω 18, ζ 0.42; g 3600 |
| leaf buoyancy | fy = swell (2.5 px, 2.6–3.4 s per leaf) + d (spring ω 5.5, ζ 0.22: 1.17 s period, ≈ 3 bobs); kicks (first peak): jump landing 3–8 px down, pickup 4 up, back on it 5 down, tap 2 down; \|fy\| ≤ 9; sway ± 3 px (4.2–5.6 s); rock ≤ 0.12 rad from the bob velocity | ω 5.5, ζ 0.22 |
| reeds | `jolt` spring (ω 24, ζ 0.3, clamp ± 0.25); a 0.06 kick at every jump | ω 24, ζ 0.3 |
| **standing pieces** | inverted spring-pendulum about the base: θ'' = −k θ − c θ' + k·0.12·wind + kicks; L = boxH/2 − sink; \|θ\| ≤ 0.3 (reflect × −0.3); outer pieces never tip off the screen (box corners about the base inside the safe area + 2 px). ω₀ = 9.5 rad/s (period 0.68 s), ζ = 0.26 → 2–3 visible wobbles, a 0.25 rad kick < 0.01 rad in ≈ 1.3 s | k 90, c 5 |
| wind lean | steady wind w → θ = 0.12 w: breezy gusts ± 0.8 → ≈ ± 0.1 rad (measured p95 5°, max 17° incl. kicks), calm moods ≤ 0.02 | |
| idle wiggle | every 2.6–5 s one standing piece gets a wobble kick ("pick me!") | 0.12 rad |
| drag | as before: spring follow, lift 0 → 1, scale 1.12, pendulum tilt from the velocity (± 0.35) | ω 28, ζ 0.75; tilt ω 9, ζ 0.35 |
| **pickup** | lifted off its leaf: `hay` 1 → 0 in 0.5 s + `hayPuff {kind:'pickup'}`, the leaf bobs UP 4 px and stays (empty, bobbing), the other pieces on that row wobble (± 0.05 rad) | |
| snap / near / wrong | as before (snap 0.16 s ease-out-back; near-miss arc apex 36 px; wrong shake ± 10 px 0.4 s then an arc, apex 120 px) — every arc home ends EXACTLY at the spot's live position (the arc is shifted smoothly onto the moving / bouncing base) | |
| **back on its leaf** | stands up at its base (the leaf dips 5 px, a tap 2 px): wobble kick 0.22 rad (in the direction it was flying; straight down: random), squash 0.6 × the landing squash (foot planted), neighbours wobble ± 0.05, `hay` = 1; `peg {id, kind, x, y}` + `hayPuff {kind:'land'}` EVERY time | |
| tap | glides back to its spot (0.16 s, straight), wobble kick 0.25 rad (top away from the finger), `tapPiece` (on release) + `peg {kind:'tap'}` | |
| counting / alive | as before; alive motions: umbrella twirls + lifts (± 0.14 rad, −6 px), lantern swings on its cap (± 0.2 rad), bucket wobbles on its rim, kite floats up + sways; ball / drum / boat / top and shapes / mangoes (eggs) / dots / glyphs a bounce wave; owl / turtle / baby elephant nod (head bob), parrot pecks, tiger cub wiggles, butterfly / bee flutter up + hover, duck hops twice | alive 2.4 s |
| **page turn** | `boardOut`; board.turn = smooth(t / 0.9) | 0.9 s |
| **round end** | a placed piece's leaf furls (0.25 s) + sinks (0.35 s) (`leafSink {kind 'placed'}`); page turn 0.15 s: leftovers hop off (0.08 s apart, 0.36 s arc, apex 0.3 item, 0.6 item aside, into the water → `poof {kind 'splash'}`), their leaves furl + sink (`leafSink {kind 'out'}`); the last leaf under → `trainOut` (once; 1.11 s with one leftover) — inside the 1.65 s turn | |
| **firefly → plant** | then `w.seed` (the firefly) flies on an arc from the board centre to bank spot i (0.6 s, apex 110 px, never above ins.top + 30; the target follows a resize) → `plant {i, x, y}`, Tibu happy hop, `w.flowers[i]` grows (spring ω 6.5, ζ 0.35: ≈ 30 % overshoot = the swell, at 0.95 by ≈ 0.45 s, settled ≈ 1.2 s); the next round 0.15 s later. Turn phase total 1.65 s (unchanged) | |
| lotus bank | 16 slots between Tibu's right edge + 40 and the right edge − 40 at the bottom row's surface − 4 (on the pond edge behind the leaves), filled in a spread (bit-reversed) order 0, 8, 4, 12, 2, …; recomputed on resize; sway = wind × 0.15 + 0.05 sin(1.4 t + φ) | |
| **finale** | sessionDone: every bank flower pulses (`pulse` sin over 0.5 s) in a wave left → right, `bloomWave {i, k, n, x, y}` 0.25 s apart; 0.3 s after the last: `bloom {x, y}` — the giant lotus rises out of the pond (ease-out 0.8 s, landing squash 0.12), at 1.6 s `bloomOpen {x, y (its top)}` + Tibu cheers, `open` 0 → 1 (ω 4, ζ 0.8, ≈ 0.8 s: three wobbly swells, the petals open + the gold star rises at ≥ 0.6), glow over 0.6 s; it sways 0.6 × the bank | |
| hint hand | as before (1.6 s cycle from the piece's rest centre — riding its leaf — to the slot) | |
| **tree frog** | 3–8 s after the first ask (surprise round), on the bank strip under the board frame (§0 — never over Tibu, the HUD, the bubble, an open hole or a tray piece's hit circle; no strip → the bubbles instead): fades in 0.4 s at the right end, hops left (0.5 s arcs, 56 px, 22 px high, 0.3 s sits; mean 70 px/s) 1.5–2.5 s to the spot farthest from the open holes, sits 1.2 s puffing its throat, hops back, then hops on fading 0.6 s (≤ 7 s). Tap → `chickTap`: one big somersault hop in place (1.2 s, 70 px high, spin 2π eased). Untapped → once more 5 s later. Leaves at once when the picture is done | width 96 |
| bubbles + koi | as before (4–6, r 24–34, rise 45–70 px/s, wobble ± 14 px; right of the board when there is room, else over the board; never over a piece); the koi (`w.fish`) peeks out of a pond row's water (bottom row first) right of centre, at the most open water between / beside the leaves, only where the gap is ≥ 2·koiR + 10 and ≥ koiR + 10 left of the rock; else in the open water above the rows below the board frame; else it stays hidden (QA P2-3); `puff` on each bubble | |
| Tibu | as before; happy hop on `plant`, wave at `bloom`, cheer at `bloomOpen` | |

### CONFIG — lotus pond rows + floating leaves block (`game/js/world.js`)
```js
trackUp: 2, bedLiftK: 0.16, wheelRK: 0.14 /* legacy */, tractorWK: 0.95, tractorHK: 0.75, lidK: 0.8 /* reed room (layout) */, coupleK: 0.06, wagonPadK: 0.12, trainSide: 6,
perWagon: 3, sinkK: 0.10, sinkCardK: 0.08, cardKinds: ['eggs', 'dots', 'glyph', 'number'], umbrellaClear: 44, rowPadLine: 6,
hayK: 90, hayDamp: 5, hayMax: 0.3, windLean: 0.12, bobMax: 9 /* |fy| ≤ 9 = the layout headroom */,
landKick: 0.22, tapKick: 0.25, nearKick: 0.05, hayPuffTime: 0.5, tapBackTime: 0.16,
// leaves
leafK: 1.15, leafGapPx: 4, leafHK: 0.3, bobOmega: 5.5, bobZeta: 0.22, swellPx: 2.5, swellT: [2.6, 3.4], leafSwayPx: 3, leafSwayT: [4.2, 5.6],
leafRockK: 0.004, leafRockMax: 0.12, leafRockIdle: 0.02, dipLand0: 3, dipLandK: 0.003, dipMax: 8, dipPick: -4, dipBack: 5, dipTap: 2,
// enter
waveAt: 0.15, leafGap: 0.2, riseDepthK: 0.3, riseOmega: 18, riseZeta: 0.42, unfurlAt: 0.12, unfurlTime: 0.35,
jumpAt: 0.22, jumpG: 3600, jumpApexK: [0.7, 0.9], jumpT: [0.42, 0.55], jumpSideK: 0.5, jumpTurns: [0.5, 1], jumpPop0: 0.55, jumpGrow: 0.12,
landSquash: 0.16, popKick: 0.2, popKickMin: 0.08, popKickVx: 600, furlTime: 0.25, sinkTime: 0.35,
// round end
outAt: 0.15, outGap: 0.08, outHopT: 0.36, outHopApexK: 0.3, outHopSideK: 0.6,
joltOmega: 24, joltZeta: 0.3, joltMax: 0.25, joltLaunch: 0.06,
windEcho: [0.08, 0.1, 0.07, 0], windGusty: [0.02, 0.2, 0.02, 0],   // headless wind per mood (−1..1)
spotGap: 12,   // (layout) real-size spacing: neighbours ≥ max(1.3 item, mean size + 12)
// tree frog: chickHopT 0.5, chickHopLen 56, chickHopH 22, chickHopPause 0.3, chickHopClear 12, chickInTime 0.4, chickOutTime 0.6,
//   chickPause 1.2, chickWalkMin 1.5, chickWalkMax 2.5 (s at the mean hop speed), chickFlapTime 1.2, chickSpinTurns 1, chickFlipH 70, chickPeckHz 3,
//   chickFloorGap 30, chickFloorMin 8, chickMinRun 120, chickHolePad 12 (the bank strip, see §0); koiR 40
// layout: boardHudGap 12 (the FRAME stays ≥ 12 px left of the HUD), bubbleColWPhone 240
// lotus bank: flowerColors ['#EBC3C8', '#F6F1E4', '#B9C98E'], flowerSpin 0, flowerAboveHay 4
// REMOVED (lotus pond): lidDelay, lidOmega, lidZeta, launchAfter, launchGap, popG, popApexK, popTurns, popGrow, popPop0, popSquash,
//          popBouncePx, popBounceSquash, lidCloseTime, joltClose, joltOpen, joltHopLand, outOpenAt, outCloseTime, hopPx, poofAt, poofTime,
//          chickSpeed, chickGo, chickStop, chickRamp, chickStepHz, chickHopPx (and the older balloon / drive / bump / rope / swing / peg sets)
```

## 6. Rounds, help, stars — unchanged from the Treasure Map (see DESIGN §5.2 + the QA notes below): askGap 1.0 s, assist after 3
no-progress actions at ages ≤ 4 (6 from 5), taps never light the 2-miss hint, idle 12 s × 1.5 up to 30 s, chapter limit 65 s /
min 2 rounds, short-round budget 30 / 48 / 62 s, one surprise round per chapter (round 1 or 2), stars 3 / 2 / 1 by misses.

## 7. Events (every positional event carries x, y in logical px) — NEW / CHANGED in bold
| event | fields | when |
|---|---|---|
| `session` / `level` / `round` | as before | |
| `boardIn` | x, y (board centre) | the paper starts to wipe in |
| **`wave`** | row, x, y (= its first leaf, on the surface) | once per pond row per round, when its first leaf rises (0.15 s): "bloop" (several rows: same moment — play the sound once) |
| **`leafRise`** (new) | id (leaf), piece, row, x, y | every leaf, when its furled cone starts rising (0.2 s apart): a soft water "plop" / lap |
| **`piecePop`** | id, row, x, y (the jump start: in the water beside its spot), toX, toY (its landing centre), T (flight s) | each piece jumping out of the water: a splash "bloop" + droplets (`burst kind 'hay'` here looks good) |
| **`pieceLand`** | id, i, row, x, y (= its BASE on its leaf) | every piece, at its touch-down on the leaf ("plap" + ripples) — order per row: wave → pieceLand × n → parked → ask |
| **`parked`** | row, x (rock centre), y (its groundY) | once per row, when every piece of it stands |
| **`hayPuff`** | id, kind 'pickup'\|'land', x, y (= its base) | a piece lifted off its leaf (with `pickup`; also when a leftover hops off) / back on it (with `peg`) — ripples + droplets (`burst kind 'hay'`) |
| **`peg`** | id, kind 'home'\|'near'\|'tap'\|'wrong', x, y (= its base) | EVERY time a piece lands back on its leaf standing up (splash "plap") |
| **`leafSink`** (new) | id (leaf), piece, kind 'placed'\|'out', row, x, y | an empty leaf starts to furl + sink (0.6 s): a few bubbles / "bloop" (placed: right after `placed`; out: right after the leftover's splash) |
| **`poof`** | id, kind 'splash', x, y (= the water surface) | round end (page turn): a leftover piece hops off its leaf and splashes into the water (no longer during `alive`) |
| **`trainOut`** | row, x (rock centre), y (groundY) | once per round end, when the last leaf is under (≈ 1.1 s into the page turn) |
| `ask`, `pickup`, `tapPiece`, `placed`, `count`, `stepDone`, `nearMiss`, `wrong`, `home`, `soft`, `pokeTibu`, `hint`, `assist`, `idle` | as before | |
| `roundDone`, `alive`, `ooh` | as before | |
| `boardOut` | x, y (board bottom centre) | the page turn starts ("fwip") |
| `plant` | i (bank index), x, y (its spot on the bank) | the firefly lands; bank flower i pops up |
| **`chick`** / **`chickTap`** | x, y | the tree frog appears / is tapped (a big somersault hop: "Ribbit!") |
| `bubbles` / `bubblePop` | x, y, n · x, y | |
| `bloomWave` | i, k (order), n, x, y | sessionDone: each bank flower sways, 0.25 s apart, left → right |
| `bloom` | x, y (gy) | the giant lotus starts rising out of the pond (after the wave) |
| `bloomOpen` | x, y (its top) | 1.6 s later: its petals open, the gold star rises (finale, sparkle + confetti) |
| `talk` / `talkAsk` / `talkResult` / `levelDone` | as before | |
| `sessionDone` | stars, pictures, flowers (count) | |
Removed: `drip`, `splash`, `scrollCatch`. No lid sounds any more (`parked` = all standing; there is no lid to close).

## 8. Content (`LP.Content`, DESIGN §E.2 / §5.1)
- OBJECTS lantern, ball, drum, boat, kite, top, bucket, umbrella; ANIMALS parrot, duck, elephant, owl, tiger, butterfly, bee, turtle; SCENES
  colors riverbank · shapes temple · count mangotree · animals / initial waterfall · size treehouse · letters / lower / add / sub / oddeven
  vinewall. Counting at ages ≤ 4: `kind 'eggs'` = mangoes (nameKind `eggs`, n 1–5). The size topic picks 2 of the 8 objects; Talk time
  picks any object.
- `initial`: EN parrot P, duck D, elephant E, owl O, tiger T, butterfly B, bee B, turtle T → 6 distinct initials; VI vẹt V, vịt V, voi V,
  cú C, hổ H, bướm B, ong O, rùa R → 6. Rounds hold ≤ 5 pieces (4 + 1): every initial round has distinct initials (one animal per initial;
  self-checked).
- Everything else (counts, distractors, colour clashes, prevAns, usedKeys) unchanged.

## 9. Weather (`LP.Weather`, DESIGN §D.4)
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

## 10. Bot (`LP.Bot`)
Unchanged: it acts only while `world.interactive` (so it waits for every piece to stand, `parked`, and the ask); every press aims at
`pieceHit(id)` = the CURRENT centre (standing, wobbling); drags along a Bézier to the slot ± 30 px.

## 11. Playtest
**Lotus pond (2026-12-31):** see §0 (typical 4-year-old chapter 84.6 s [76–95], session 6.0 min; 0 stuck / NaN / off screen in 388 sessions).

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
  Tibu's 10 px box padding, never her body.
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
  full of train on every layout (Tibu on the left, the tractor's room on the right), so there is no clear x range for it there.
- Help: once the assist has armed (assistAfter presses without progress), it STAYS armed — every grab gives the asked piece and a
  tap glides it in — until the asked piece is placed (a touchcancel / near miss / wrong drop of the assisted piece no longer
  resets it; QA P2).
- Rotation: a piece still flying home when the viewport changes is put back at once — with its `peg` (kind of its flight).
- `leaf_b` stays a sprite (the `leaves` burst); the ambient breezy emitter uses `leaf_a` + `hay`.

## 13. QA fix round (2026-12-02, after the first visual / functional / playtest QA)
(History — Toto's Rainy Garden; the washing-line items below are superseded by the hay wagon train, §3–§5.)
- **Landscape layout (all landscape shapes):** the speech bubble moved into the LEFT column above Tibu (`bubbleCol`: x =
  ins.left + 12, y = ins.top + 18, w = up to the board frame − 10, h ≤ 168 and ≥ 16 px above Tibu's box; the DOM bubble hugs
  its text there: min 55 % of the box, balanced lines, font ≤ 0.125 × width). The board starts at ins.top + 18 + frame + 8 and
  is the bigger of (A) beside the measured HUD (right edge ≤ HUD x − 20) or (B) full width under the HUD; height ≤ tray − 30,
  aspect 1.4 … 1.75 (2.5 on phones / wide). iPhone landscape age 4: board 537×215 → 744×314; iPad 1180×820: 381×218 →
  ≈ 606×355. Phones in landscape never use an item below 112 (`phoneItemMin`), so ages 6–7 keep ≥ 100 css hit circles.
  Measured top boxes push the board down only where they overlap its x range.
- **Chick ledge:** a ledge whose head band would leave the screen is skipped (landscape: the board is at the top) → the chick
  creeps along the easel's bottom ledge there; it always creeps ≥ 2.5 s in before pausing (a ≈ 8–9 s visit on any ledge).
- **Washing line:** several rows share ONE pair of tall posts (the right post always; the left one unless a rope at Tibu's
  height would then cross him). Outer pieces never swing off the screen: |θ| is limited so the swung box edge
  (peg ± (L·|sin θ| + w/2·cos θ + h/2·|sin θ|)) stays inside the safe area + 2 px (not while sliding in).
- **Frog in portrait:** with no room beside the board the frog peeks out of a lawn puddle under the board's bottom-right corner
  (≤ the top rope − 26); the bubbles rise over the board's right half.
- **Eggs:** every eggs piece is ONE cream garden tag (136 × 132 design units, a string hole on top) with the eggs on
  it (same egg size for every n); the shadow = the tag with light egg marks (like the dot cards).
- `windSwing` 0.15 → **0.25** (breezy lean now visible: ≈ ± 0.2 rad); `levelDoneTime` 3.6 → **5.0** s (the chapter praise with
  the child's name is heard in full).
