# Mumu's Cloud Puzzle — Mechanics (`PC.CONFIG`, layout, motion, render contract, events, playtest numbers)

## 0. Cloud Land changes (DESIGN §C — read this first; the rest of this file is the inherited hay-wagon text)
Internal names are API and stay: the "train" / `w.lines` = a **balloon tug + cloud puff convoy**, `line.wagons` = the cloud
puffs, `line.tractor` = the balloon tug's basket box, `hay` / `hayPuff` = cloud fluff / a fluff poof, "track" = the sky lane,
`flowers` = the bamboo patch, `bloom` = the giant bamboo shoot, `fish` = the baby sky whale, `chick` = the cloud lamb, kind
`eggs` = raindrops. Read every "hay / wagon / tractor / wheels / pumpkin / piglet" below with that mapping.
- **Content** (`content.js`): `PC.OBJECTS = kite, umbrella, boot, bucket, can, pinwheel, lantern, birdhouse`; `PC.ANIMALS = bird,
  duck, rabbit, owl, cat, butterfly, bee, turtle`; `PC.SCENES` colors → castle, shapes → village, count → raingarden, animals /
  initial → meadow, size → hill, letters / lower / add / sub / oddeven → bridge. `PC.TOY_WORDS` (initial topic): EN bird B, duck D,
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
- Tests: `node tests/unit/run.js` 53 tests (new: "cloud convoy floats" — no kicks while drifting, bob ± 3 px at rest following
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
- Determinism: content, the surprise round and its type use the world's seeded `PC.RNG`; cosmetic randomness (wiggles, track
  bumps, blinks, chick / bubble details, the landing wobble direction when the piece came straight down) a second seeded generator. Same seed +
  the same inputs (and the same `setWind` values) on the same sub-steps → the same events whatever the frame size.
- Every moving thing is a damped spring (`spring(o, k, kv, target, ω, ζ, h)`, semi-implicit Euler), the standing spring-pendulum
  (§5), a closed-form drive profile (the train), or a closed-form constant-acceleration arc (`World.arc`); `World.kickFor(peak, ω,
  ζ)` gives the initial velocity whose first peak is `peak` (every squash / jiggle / wobble kick / suspension bob).
- **Wind:** main calls `world.setWind(weather.ambient.wind)` every frame (−1..1, > 0 blows right). Without it (headless, tests)
  the world uses the same wind model as `PC.Weather` for its mood (`windEcho` / `windGusty`, deterministic in time). `w.wind` = the
  wind used this step.
- The world never needs `puzzle_art.js`; when `PC.PuzzleArt.pieceBox` is loaded it uses the real visible box (standing lever
  L, sink, drop zones), else a size × size box.
- `world.rngSeed` = the RNG seed (was `world.seed`; **`w.seed` is now the flying flower seed**).

## 2. Public API (`PC.World`)
`new PC.World({seed, age, lang, width, height, ins, config, hudKeep})`, `setViewport(W, H, ins)` (no-op when nothing changed; set
`world.hudKeep = [{x,y,w,h}…]` then call it again), `setAge(a)` / `setLang(l)` (apply at the next `newSession`), **`setWind(v)`**
(`null` = back to the built-in model), `newSession({lastTopics})`, `levels`, `startLevel(i)`, `update(dt)`, `drainEvents()`,
`skipTalk()`, `resetNudges()`, `talkAnswer(choiceId)` → bool, `hint()` → `{piece, slot}` | null, `prompt()`, `cancelDrag()`,
`drawOrder()` (= `w.pieces`, already sorted).
Fields: `layout, hudKeep, state, phase, level, topic, round, cur, step, stepInfo, roundsPerLevel, stars, levelStars, roundStars, misses,
talk, talkAnswered, alpha, stateTime, phaseTime, interactive, weather (= level % 4 = the mood), pieces, slots, board, lines (= the
trains), mumu, chick, bubbles, fish (= the piglet), hintHand, seed, flowers (= pumpkins), bloom (= the prize pumpkin), pictures, magnet,
held, finger, wind`.
States `menu → intro (2.5 s) → round [enter (train drives in) → play] → roundDone [alive 2.4 s → turn (page turn 0.9 s + seed 0.6 s +
0.15 s; the empty train drives off from 0.6 s)] → … → talk → levelDone (5.0 s) → … → sessionDone (pumpkin wave → prize pumpkin)`.

**Input (one active pointer; extra fingers are dropped upstream)** — logical px:
- `pointerDown(x, y)` → `'grab'` (a standing piece under the finger, or one flying home: hit circle r = 0.6 × size + 26 around its
  CURRENT (tipped, train-carried) centre, the nearest centre wins — a piece always wins over a surprise; a press on its base in the
  hay grabs it too; pieces riding in are not grabbable) | `'chick'` |
  `'bubble'` | `'mumu'` (tap fires on release) | `'soft'` | `'early'` (during enter) | null.
- `pointerMove(x, y)`; `pointerUp(x, y)` → `'snap'` | `'nearMiss'` | `'wrong'` | `'home'` | `'tap'` | `'pokeMumu'` | null.
- **Tap** = moved < 24 px and released within 0.35 s → the piece glides back to its spot in the hay (0.16 s, **no hop**), `tapPiece`,
  then `peg {kind:'tap'}` + a wobble kick (first peak 0.25 rad, its top away from the finger) + a small wagon dip (3 px); never a
  drop, never a mistake.
- A release judges the **release point: the piece centre or the finger point** (either inside counts): asked piece in its slot zone
  (or, with `magnet`, anywhere in the board zone) → snap; asked piece elsewhere on the board → near miss; another piece on the board
  → wrong (a miss); off the board → home (quiet). findAll: any unplaced target is "asked".
- `cancelDrag()` (touchcancel / pause / rotation): the held piece glides home (→ `peg {kind:'home'}`), no other event.
**Test hooks (logical px):** `pieceHit(id)` → `{x, y, r}` (CURRENT centre), `slotDrop(id)`, `slotZone(id)`, `boardZone()`,
`mumuHit()`, `chickHit()` / `bubbleHit()` → `{x, y, r}` | null, `answer()` → `{piece, slot}` | null, `pieceById`, `slotById`.
Static: `World.logicalSize`, `World.computeLayout(W, H, ins, cfg, age, hudKeep)`, `World.placeSlots`, `World.traySpots(L, n, maxSize,
cfg, sizes?)` (with the real piece sizes: neighbours ≥ max(1.3 item, mean size + 12 px) apart), `World.standReach(w, h)`,
`World.kickFor`, `World.arc`.

## 3. Render contract (what render.js reads; everything else is internal)
```
w.layout   W, H, ins, portrait, tall, phone, wide (landscape fallback: the board may be 2.5 : 1), groundY, bubble, hud, mumu {x, y (FEET), h, w},
           mumuBox, board {x, y, w, h, r 26}, frame 22, item, maxSize, slotScale 1, hitR,
           train { bedLift (0.42 item), wheelR (0.14 item), tractorW (0.95 item), tractorH (0.82 item), balloonH (0.9 item: envelope room above the tug box), couple (0.06 item), wagonPad (0.12 item),
                   sinkK 0.18, bobMax 9, side 6, rowH (track → the highest corner of the biggest standing piece or a shallow card, bounced up) },
           tray {x, y (the zone line: every piece corner stays ≥ 44 px below every drop zone), w, h,
                 rows [{x0, x1 (where piece boxes may stand; the tractor's room is right of x1), y (TRACK = wheel bottoms = groundY − 2
                        for the bottom row), line (HAY TOP = y − bedLift), top (the highest a piece corner can reach)}] (top row first),
                 spots [{x (base x), y (standing centre of a normal piece at rest), row}], used [row idx], roundSpots}, keep [boxes], safe, fits
           (pegLen / pegAbove / swingRise are GONE; the sign posts' feet (drawEaselLegs) should stay ≥ 20 px above rows[0].top in portrait)
w.board    unchanged (see below)
w.lines[]  ONE HAY WAGON TRAIN per used tray row (bottom row last):
           { row, mode 'wait'|'in'|'park'|'out'|'gone',
             x0, x1 (the outer wagon bed ends, CURRENT incl. ox),  y (HAY TOP at rest: where the pieces stand; draw the bodies at y + bob),
             groundY (track = wheel bottoms; wheels never bob), top (the row's highest piece corner),
             ox (drive offset px; 0 = parked; −inD … at the start, + while driving off), vx (px/s),
             bob (suspension: y offset of the wagon BODIES + hay + tractor body, px, > 0 = down, |bob| ≤ 9), vbob,
             wheelA (CLOUD: drift phase = distance / driftPx 40; was wheel angle = distance / wheelR), wheelR (px, unused by the sim),
             wagons [{x0, x1}] (CURRENT bed ends incl. ox, left → right; ≤ 3 pieces each, coupled ≥ couple apart),
             tractor {x (LEFT edge, CURRENT incl. ox), y (TOP, static: add bob), w, h (y + h = groundY), dir +1 (faces right / the way
                      it drives)},
             a 0..1 (1 while on screen; 0 once it has driven off) }
           + _pox _pbob _pwheelA (previous sub-step). Interpolate: dx = lerp(_pox, ox, alpha) − ox → draw every x (wagons, tractor, x0,
           x1) + dx; bob = lerp(_pbob, bob, alpha); wheelA = lerp(_pwheelA, wheelA, alpha).
           → PuzzleArt.drawTrain(ctx, line (with the interpolated values), season, t): wheels + coupling bars at groundY, bodies at
           (…, y + bob); drawn BEHIND the pieces. Empty between rounds (talk, levelDone, sessionDone).
w.board    { x, y, w, h, r (rest rect), ox (px slide), tilt (rad about the centre), jig (px, down), shine 0..1, alive 0..1,
           unroll 0..1 (ENTER: the cream paper sheet WIPES in top → bottom: ease-out 1 − (1 − u)³ over 0.7 s — draw/clip the top
             `unroll` fraction of the painting (slots + placed pieces clipped the same way)),
           turn 0..1 (PAGE TURN, smooth over 0.9 s: scale x by cos(turn·π/2) about the board's LEFT edge, darken a little; 1 = gone),
           scene ('castle'|'village'|'hill'|'raingarden'|'meadow'|'bridge'), season 0..3 (= mood), flip (mirrored picture), show }
           + _pox _ptilt _pjig _pturn _pshine _palive _punroll
           → translate(ox, jig) · rotate(tilt) about the centre · turn scale → PuzzleArt.drawBoard(…); slots + placed pieces inside.
w.slots[]  { id, piece, thing, u, v, x, y (centre), size, filled, glow 0..1 } → unfilled: PuzzleArt.drawShadow(ctx, thing, size, {glow})
w.pieces[] { id, thing, slot, size, state 'drop' (riding in on the train, standing in the hay) | 'rest' (STANDING in the hay) | 'held'
           | 'snap' | 'placed' | 'home' (flying / gliding back to its spot) | 'wrong' (shake + arc back) | 'gone',
           x, y (centre, INCLUDING the wobble and the train's ox + bob), rot (= θ while standing), sx, sy (squash × lift scale), lift,
           glow, dim, count, ax, ay, arot, alive, pop (0 = invisible), homeX, homeY (its upright rest centre in the hay NOW), homeRot 0,
           boxW, boxH,
           base {x, y} (the pivot at the HAY SURFACE, CURRENT incl. ox + bob; also while the piece is away = its empty spot) + base._px _py,
           hay 0..1 (straw puff: 1 at a pickup / a landing back in the hay → 0 in 0.5 s),
           th, vth (wobble angle / rate), L (base → centre = boxH/2 − sink), sink (how deep its bottom is in the hay: 0.18 boxH; counting /
           letter / number cards — kinds eggs, dots, glyph, number — only 0.08 boxH so their marks stay visible),
           line (index into w.lines), spotX }
           + _px _py _prot _psx _psy _plift _pax _pay _parot _ppop       (piece.peg is GONE)
           STANDING: centre = base + L·(sin θ, −cos θ), rot = θ (θ > 0 = top leaning RIGHT, the way the train drives).
           Already in DRAW ORDER: train pieces (rest / drop / gone) → placed → moving (home / wrong / snap) → the held piece LAST.
           → skip pop ≤ 0; translate(x + ax, y + ay) rotate(rot + arot) scale(sx·pop, sy·pop) → PuzzleArt.drawPiece(…);
           then for rest / drop pieces PuzzleArt.drawHayFront(ctx, base.x, base.y (already incl. bob), ≈ boxW, hay, season, t) in
           FRONT of the piece's bottom (its bottom `sink` px are "in the hay"; interpolate base with base._px/_py); an empty spot
           (piece away) may draw a small hay dent there.
w.seed     null | { x, y, t 0..1 (flight progress), a (alpha), i (pumpkin index) } + _px _py → PuzzleArt.drawSeed(ctx, r ≈ 10, t)
           (only during the turn phase, after the page turn: 0.6 s arc, apex 110 px, from the board centre into the pumpkin patch)
w.flowers[] = the PUMPKIN PATCH { i, x, y (bottom centre = the BOTTOM train's hay top − 4 = layout.tray.rows[last].line − 4: on the
           grass just behind / above the bottom train — never on the track under a wagon; draw it BEFORE the trains), grow 0..1 (spring with ≈ 30 % overshoot: may
           exceed 1 for a moment = the squash-and-stretch swell), color (hex, matches kind: '#F2A65A' | '#F4EAD2' | '#C9C46A'),
           kind 0 round orange pumpkin | 1 little cream-white pumpkin | 2 striped green-gold gourd (= i % 3), sway (rad, rotate about
           the base: wind × 0.15 + idle), pulse 0..1 (finale wobble-hop bump) } + _pgrow
           → translate(x, y) rotate(sway) scale(1 + 0.15·pulse) → PuzzleArt.drawFlower(ctx, size ≈ 0.5 item, kind, color, grow, t)
           (grow: < 0.35 a curly vine sprout, → 0.7 a big leaf, → 1 the pumpkin swells). One per finished picture, kept for the session.
w.mumu     { x, y (feet), h, mood idle|talk|happy|cheer|think|oops|wave|point|ooh, moodT, blink, look −1..1, hop 0..1 (+ _phop) }
w.hintHand null | { id, slot, x, y (fingertip), x0, y0 (the piece's rest centre — rides the train), x1, y1 (slot), t, press, alpha }
w.chick    null | { x, y (FEET: its ledge − hop arc − rise), dir ±1 (TRAVEL direction: −1 = hopping LEFT — flip the art by dir),
           step 0..1 (phase of the current hop, 2.5 hops/s), hop 0..1 (the hop arc = sin(π·step); feet already lifted by 12·hop px in y;
           also little hops while flapping), creep 0..1 (1 while hopping), peck 0..1 (pausing: 1 = beak down at the ground — tip the
           body forward ≈ 0.35 rad × peck), flap 0..1 (≥ 0.5 → chick_flap.svg = wings up), a 0..1 (alpha), rise px (fluttering down at
           the start / up at the end; already in y), size 96, state 'land' (flutters down, wings up, fading in 0.6 s) | 'walk' |
           'flap' (tapped: wings flapping 1.2 s) | 'fly' (leaving: wings up, rises 20 px, fades 0.6 s, in place), t, lo, hi } + _px _py
w.bubbles[] { x, y, r, wob, pop 0..1, state 'rise'|'pop' } + _px _py → PuzzleArt.drawBubble(ctx, r, {pop}) (render may tint them mud-brown)
w.fish     null | the PIGLET in a mud puddle: { x, y (centre of the head at the puddle line, bobs ± 3 px, sinks 18 px as a fades), a 0..1
           (peek), puff 0..1 (1 when a bubble is blown, → 0 in 0.3 s) } + _py _pa → PuzzleArt.drawFish(ctx, size ≈ 70, a). Right of
           the board at the bottom of the bubble band, or (portrait) under the board's bottom-right corner (≤ rows[0].top − 26).
w.bloom    null | the GIANT PRIZE PUMPKIN { x, gy (bottom centre: groundY − 30 = "behind the fence"), size (≤ 300, ≤ 0.45 H), y 0..1 (RISE:
           ease-out over 0.8 s — draw translated down by (1 − y)·size, clipped at gy), open 0..1 (the three wobbly swell pulses + the blue
           prize rosette: rosette pops on at open ≥ 0.6; spring ω 4, ζ 0.8 from 1.6 s), sx, sy (landing squash), glow 0..1, sway (rad),
           t } + _py _popen _psx _psy — sessionDone only, AFTER the pumpkin wave → translate(x, gy) rotate(sway) scale(sx, sy) →
           PuzzleArt.drawBloom(ctx, size, open, t)
w.talk / w.pictures  as before (pictures: [{scene, season, flip, level, round, topic, pieces [{thing, u, v, rs}]}])
```

## 4. Layout (DESIGN §2 + §0.3) — `computeLayout(W, H, ins, cfg, age, hudKeep)`
- groundY, bubble, HUD, Mumu as before. **item** = 112 (ages ≤ 5) / 104 (6+), × 1.2 when tall or phone if the board holds
  `maxSlots[age]` at 1.25 × item and the trains hold `maxPieces[age]` at 1.3 × item; else the base item; else `itemMin` (104 at ages
  3–5, 96 at 6–7 — only iPad 4:3 needs it); landscape: if still nothing fits, the board may grow to 2.5 : 1 (`layout.wide`).
  `maxSize` = 1.35 × item at ages ≤ 4 (the size topic's big piece), else item.
- **The train band.** Wheels on the track `groundY − 2`; the hay top `bedLift = 0.42 × item` above it; a piece stands with its bottom
  `0.18 × boxH` in the hay, so its upright top is `0.82 × boxH` above the hay; tipped to ±0.3 rad its highest corner reaches
  `standReach = (1 − k) h·cos θ* + w/2·sin θ*` (θ* = min(0.3, atan(w/2 / (1 − k) h)); 0.931 × size for a square piece at k = 0.18,
  1.026 × size for a card at k = 0.08); `rowH = bedLift + bobMax 9 + max(standReach(maxSize, 0.18), standReach(item, 0.08))` (198 px
  at item 112, ages ≤ 4; ages 5+ 0.42 + 9 + 1.026 item).
  **Landscape:** tray.y (zone line) = min(H − ins.bottom − item − (phones 76 : 96), track − rowH − 44); ONE row.
  **Portrait:** row 0 on the track (right of Mumu); rows above are `max(1.3 item, rowH + 6)` apart (beside Mumu, else lifted above her
  head and extended left to ins.left + 24); tray.y = rows[0].top − 44. → every piece corner, tipped to 0.3 rad on a body bounced
  up 9 px, stays **≥ 44 px below the board drop zone**; a row's highest corner stays ≥ 6 px below the wheels of the row above.
- **Per round (portrait):** `computeLayout(…, nNeed)` — the world re-lays out at every round start with the round's piece count:
  the item tier is chosen for maxPieces (pieces never change size between rounds), but a round that needs fewer train rows gets
  them (and the board grows into the freed band). iPad 820×1180 age 4: 3-piece rounds 672×431 on one train, 4-piece rounds 672×228
  on two. Landscape never changes per round (one row anyway). The board / slots / trains of a round are fixed once it starts.
- **Umbrella:** a portrait row that reaches over Mumu (x0 < her box's right edge) keeps its wheels ≥ 44 px above her box (her rain
  leaf umbrella); while a row starting at her right edge holds enough pieces it stays beside her instead.
- **Row x:** pieces stand from Mumu's padded box's right edge (x0 = mumuBox right; above her head: ins.left + 24) to
  `x1 = W − ins.right − 6 − tractorW (0.95 item) − couple (0.06 item)`: the tractor's room is reserved at every row's right end.
- **Trains** (`_layoutPieces`): one per used row. Spots as before (the fewest rows from the bottom, spacing clamp(span / (c − 1), 1.3,
  1.6) × the round's biggest piece) — but with the round's real piece sizes neighbours are spaced by max(1.3 × item, mean size + 12)
  (× the same stretch), so the size topic's big piece fits beside the tractor (iPad portrait, age 3). Pieces of a row are grouped
  into wagons of ≤ 3 (5 → 3 + 2, 4 → 2 + 2); a wagon's bed reaches 0.12 × item past its outer piece boxes (never past the row ends);
  couplings ≥ 0.06 × item; the tractor stands one coupling right of the last wagon (its nose ≤ safe right − 6).
- Board sizes (age 4; was → now): iPhone 393×852 672×524 → 672×524; 852×393 786×314 → 776×310; iPad 820×1180 672×234 → 672×228;
  1180×820 606×355 → 606×353; 960×720 530×379 → 530×379 (age 5: 614×351 → 599×342 at item 104).
- Slots, drop zones (+30 px sides / down, **+90 px up**), board zone (+30) unchanged. Checked on 17 viewports × 5 ages + 400 fuzzed.

## 5. Motion (all numbers are `PC.CONFIG`)
| what | how | numbers |
|---|---|---|
| paper wipe-in | `unroll` = 1 − (1 − u)³ over 0.7 s; `ox` springs 60 → 0, `tilt` = vox × 4e-4 (≤ 0.04); `boardIn` | ω 11, ζ 0.68 |
| **train drive-in** | from 0.15 s (`wave`): from ox = −inD (the tractor's nose 20 px off the LEFT edge) a trapezoid speed profile — accelerate 36 % of T, cruise, brake 30 % — reaching the spot at T = clamp(0.9 + 0.0004·D, 1.15, 1.45) s (QA: 0.7–1.05 s was too fast to follow) (the longest train's distance; all trains of a round share T) with v_end = kickFor(12 px, ω 7, ζ 0.55) ≈ 160 px/s; then the parking spring takes over: ≈ 12 px overshoot (less when the tractor's nose would leave the safe area), a ≈ 1.4 px roll-back, settled ≈ 1 s later. `parked {row, x, y}` + `pieceLand` per piece + a 3 px suspension dip at the hand-over (= the stop). Peak speed ≈ 870–1500 px/s, accelerations ≈ 1800–3500 px/s². The ask follows at the stop: 1.33–1.62 s after the round starts (sim mean 1.40, p90 1.50; washing line 1.22–1.25) | ω 7, ζ 0.55 |
| drift phase | `wheelA += Δox / driftPx` every sub-step (exact, also for the float-back and the drive-off) | driftPx 40 |
| float | `bob` damped spring towards `floatPx · sin(floatW · t + row)` (the puffs + the pieces on them); NO bumps; kicks: setting off −3, stop +3, pickup −6, landing +8, tap +3; clamp ± 9 | ω 15, ζ 0.28; 3 px, 1.6 rad/s |
| **standing pieces** | inverted spring-pendulum about the base: θ'' = −k θ − c θ' + k·0.12·wind − 0.16·clamp(a_train, ± 7000)/L + kicks; L = boxH/2 − sink; \|θ\| ≤ 0.3 (reflect × −0.3); outer pieces never tip off the screen (box corners about the base inside the safe area + 2 px). ω₀ = 9.5 rad/s (period 0.68 s), ζ = 0.26 → 2–3 visible wobbles, a 0.25 rad kick < 0.01 rad in ≈ 1.3 s | k 90, c 5 |
| lean in the drive | accelerating: tops lean back (θ ≈ −0.11 … −0.20 rad); braking: forward (≈ +0.08 … +0.23); then they wobble 2–3 times through the overshoot and roll-back and settle < 0.01 rad within 2.5 s of the stop | |
| wind lean | steady wind w → θ = 0.12 w: breezy gusts ± 0.8 → ≈ ± 0.1 rad (measured p95 5°, max 17° incl. kicks), calm moods ≤ 0.02 | |
| idle wiggle | every 2.6–5 s one standing piece gets a wobble kick ("pick me!") | 0.12 rad |
| drag | as before: spring follow, lift 0 → 1, scale 1.12, pendulum tilt from the velocity (± 0.35) | ω 28, ζ 0.75; tilt ω 9, ζ 0.35 |
| **pickup** | pulled out of the hay: `hay` 1 → 0 in 0.5 s + `hayPuff {kind:'pickup'}`, the wagon springs UP (bob first peak −6 px), the other pieces on that train wobble (± 0.05 rad) | |
| snap / near / wrong | as before (snap 0.16 s ease-out-back; near-miss arc apex 36 px; wrong shake ± 10 px 0.4 s then an arc, apex 120 px) — every arc home ends EXACTLY at the spot's live position (the arc is shifted smoothly onto the moving / bouncing base) | |
| **back in the hay** | stands up at its base: wobble kick 0.22 rad (in the direction it was flying; straight down: random), the wagon dips (+8 px), neighbours wobble ± 0.05, `hay` = 1, squash 0.6 × the landing squash; `peg {id, kind, x, y}` + `hayPuff {kind:'land'}` EVERY time | |
| tap | glides back to its spot (0.16 s, straight), wobble kick 0.25 rad (top away from the finger), wagon dip 3 px, `tapPiece` (on release) + `peg {kind:'tap'}` | |
| counting / alive | as before; alive motions: umbrella twirls + lifts (± 0.14 rad, −6 px), pinwheel sways on its stick, lantern swings on its handle (± 0.2 rad), bucket wobbles on its rim, kite floats up + sways, can tips and pours, birdhouse sways, boot hops; owl / turtle nod (head bob), bird pecks, cat wiggles, butterfly / bee flutter up + hover, duck / rabbit hop twice; shapes / raindrops (eggs) / dots / glyphs a bounce wave | alive 2.4 s |
| **page turn** | `boardOut`; board.turn = smooth(t / 0.9) | 0.9 s |
| **train drive-off** | 0.6 s into the turn: `trainOut`, the empty train accelerates away to the right from rest (ox = outD·(t/0.95)², constant acceleration ≈ 3000 px/s², wheels rolling) until its last wagon is past the right edge (`mode 'gone'`, a = 0) at 1.55 s — inside the old 1.65 s turn, so the next round starts exactly as before | 0.95 s |
| **seed → plant** | then `w.seed` flies on an arc from the board centre to pumpkin spot i (0.6 s, apex 110 px, never above ins.top + 30; the target follows a resize) → `plant {i, x, y}`, Mumu happy hop, `w.flowers[i]` grows (spring ω 6.5, ζ 0.35: ≈ 30 % overshoot = the swell, at 0.95 by ≈ 0.45 s, settled ≈ 1.2 s); the next round 0.15 s later. Turn phase total 1.65 s (unchanged) | |
| pumpkin patch | 16 slots between Mumu's right edge + 40 and the right edge − 40 at the bottom train's hay top − 4 (on the grass behind the train: the pumpkins peek up between the standing pieces; never on the track), filled in a spread (bit-reversed) order 0, 8, 4, 12, 2, …; recomputed on resize; sway = wind × 0.15 + 0.05 sin(1.4 t + φ) | |
| **finale** | sessionDone: every pumpkin pulses (`pulse` sin over 0.5 s = a wobble-hop) in a wave left → right, `bloomWave {i, k, n, x, y}` 0.25 s apart; 0.3 s after the last: `bloom {x, y}` — the prize pumpkin rises (ease-out 0.8 s, landing squash 0.12), at 1.6 s `bloomOpen {x, y (its top)}` + Mumu cheers, `open` 0 → 1 (ω 4, ζ 0.8, ≈ 0.8 s: three wobbly swells, the rosette at ≥ 0.6), glow over 0.6 s; it sways 0.6 × the pumpkins | |
| hint hand | as before (1.6 s cycle from the piece's rest centre — riding the train — to the slot) | |
| **chick** | 3–8 s after the first ask (surprise round): it flutters down (wings up, 20 px, fading in 0.6 s) at the RIGHT end of its ledge (the top of the board frame, else the speech bubble, else the bottom frame — never over Mumu, the HUD, the bubble or any piece's hit circle + 20 px); HOPS LEFT at **70 px/s** (2.5 hops/s, 12 px arcs) 1.5–2.5 s to the spot farthest from the open shadows, pauses 2 s pecking at the ground (1.4 pecks/s), hops back right; ≈ 7 s after it appeared it flaps up 20 px and fades in place (0.6 s). Tap → `chickTap`: flaps its wings 1.2 s with little hops, then hops on (≥ 2 s more). Untapped → once more 5 s later. Leaves at once when the picture is done | width 96 |
| bubbles + piglet | as before (4–6, r 24–34, rise 45–70 px/s, wobble ± 14 px; right of the board when there is room, else over the board; never over a piece); the piglet (`w.fish`) peeks out of its mud puddle under them, `puff` on each bubble | |
| Mumu | as before; happy hop on `plant`, wave at `bloom`, cheer at `bloomOpen` | |

### CONFIG — balloon tug + cloud puffs block (`game/js/world.js`)
```js
trackUp: 2, bedLiftK: 0.42, wheelRK: 0.14, driftPx: 40, tractorWK: 0.95, tractorHK: 0.82, balloonK: 0.9, coupleK: 0.06, wagonPadK: 0.12, trainSide: 6,
perWagon: 3, sinkK: 0.18, sinkCardK: 0.08, cardKinds: ['eggs', 'dots', 'glyph', 'number'], umbrellaClear: 44, rowPadLine: 6,
hayK: 90, hayDamp: 5, hayMax: 0.3, windLean: 0.12, accK: 0.16, accMax: 7000,
bobOmega: 15, bobZeta: 0.28, bobMax: 9, floatPx: 3, floatW: 1.6, bobPick: -6, bobLand: 8, bobTap: 3, bobPark: 3, bobDrive: -3,
landKick: 0.22, tapKick: 0.25, nearKick: 0.05, hayPuffTime: 0.5, tapBackTime: 0.16,
driveDelay: 0.15, driveT0: 0.9, drivePerPx: 0.0004, driveTMin: 1.15, driveTMax: 1.45, driveAcc: 0.36, driveBrake: 0.3,
parkOmega: 7, parkZeta: 0.55, parkOver: 12, outAt: 0.6, outTime: 0.95,
spotGap: 12,   // (layout) real-size spacing: neighbours ≥ max(1.3 item, mean size + 12)
// chick: chickStay 7, chickSpeed 70, chickStepHz 2.5, chickHopPx 12, chickPause 2.0, chickWalkMin 1.5, chickWalkMax 2.5, chickPeckHz 1.4, chickRise 20
// flowerColors (bamboo patch): ['#9CC98A', '#F6C9D4', '#D7E7B0'], flowerAboveHay: 4
// REMOVED (cloud): bumpEvery, bumpPx, bumpKick.  REMOVED (hay wagon): dropDelay, dropStagger, restRot, slide*, pegLen, pegAbove, hangPadB, lineOver, rope*, swing*, windSwing, pegKick,
//          peg*Time, dripEvery
```

## 6. Rounds, help, stars — unchanged from the Treasure Map (see DESIGN §5.2 + the QA notes below): askGap 1.0 s, assist after 3
no-progress actions at ages ≤ 4 (6 from 5), taps never light the 2-miss hint, idle 12 s × 1.5 up to 30 s, chapter limit 65 s /
min 2 rounds, short-round budget 30 / 48 / 62 s, one surprise round per chapter (round 1 or 2), stars 3 / 2 / 1 by misses.

## 7. Events (every positional event carries x, y in logical px) — NEW / CHANGED in bold
| event | fields | when |
|---|---|---|
| `session` / `level` / `round` | as before | |
| `boardIn` | x, y (board centre) | the paper starts to wipe in |
| **`wave`** | x (ins.left), y (the bottom train's groundY) | once per round, when the train(s) start driving in (0.15 s): tractor putt-putt + "toot-toot" |
| **`parked`** | row, x (tractor centre), y (its groundY) | once per train, when it stops at its spot (brakes → parking spring) |
| **`pieceLand`** | id, i, x, y (= its BASE in the hay) | every piece, at its train's stop (kept for the old sound hooks) |
| **`hayPuff`** | id, kind 'pickup'\|'land', x, y (= its base) | a piece pulled out of the hay (with `pickup`) / back into it (with `peg`) — straw puff (`burst kind 'hay'`) |
| **`peg`** | id, kind 'home'\|'near'\|'tap'\|'wrong', x, y (= its base) | EVERY time a piece lands back in the hay standing up ("fluff") |
| **`trainOut`** | x (tractor centre), y (groundY) | once per round end, 0.6 s into the page turn: the empty train drives off (toot-toot) |
| `ask`, `pickup`, `tapPiece`, `placed`, `count`, `stepDone`, `nearMiss`, `wrong`, `home`, `soft`, `pokeMumu`, `hint`, `assist`, `idle` | as before | |
| `roundDone`, `alive`, `ooh`, `poof` | as before | |
| `boardOut` | x, y (board bottom centre) | the page turn starts ("fwip") |
| `plant` | i (pumpkin index), x, y (its spot in the patch) | the seed lands; pumpkin i starts growing |
| **`chick`** / **`chickTap`** | x, y | the chick flutters down / is tapped (flaps its wings) |
| `bubbles` / `bubblePop` | x, y, n · x, y | |
| `bloomWave` | i, k (order), n, x, y | sessionDone: each pumpkin wobble-hops, 0.25 s apart, left → right |
| `bloom` | x, y (gy) | the prize pumpkin starts rising (after the wave) |
| `bloomOpen` | x, y (its top) | 1.6 s later: the rosette (fanfare, sparkle + confetti) |
| `talk` / `talkAsk` / `talkResult` / `levelDone` | as before | |
| `sessionDone` | stars, pictures, flowers (count) | |
Removed: **`drip`** (no rain drips off the pieces; rain may splash on the wagons — weather only), `splash`, `scrollCatch`.

## 8. Content (`PC.Content`, DESIGN §0.2 / §5.1)
- OBJECTS bucket, boot, can, barrow, birdhouse, kite, churn (milk churn), lantern; ANIMALS cow, pig, sheep, hen, horse, goat, duck, rabbit; SCENES
  colors yard · shapes barn · count henhouse · animals / initial meadow · size field · letters / lower / add / sub / oddeven fence.
  Counting at ages ≤ 4: `kind 'eggs'` (nameKind `eggs`, n 1–5).
- `initial`: EN cow C, pig P, sheep S, hen H, horse H, goat G, duck D, rabbit R → 7 distinct initials; VI (noun after "con") bò B,
  heo H, cừu C, gà mái G, ngựa N, dê D, vịt V, thỏ T → 8. Rounds hold ≤ 5 pieces (4 + 1), so every initial round has distinct
  initials in both languages (self-checked).
- Everything else (counts, distractors, colour clashes, prevAns, usedKeys) unchanged.

## 9. Weather (`PC.Weather`, DESIGN §0.4)
`setWeather(i, {instant})` (0 sunny, 1 breezy, 2 rain, 3 rainbow; 2.5 s crossfade), `resize(W, H, groundY)`, `setLawn(y0, y1)`
(`setWater` = alias; default groundY − min(70, 0.1 H) … groundY − 2: dew glints, rain splash rings), `update(dt)`, `setParty(on)`,
`addDust`, `burst(x, y, {kind: 'stars'|'sparkle'|'petals'|'splash'|'confetti'|'dust'|'dots'|'leaves'|'hay', n, color})` — **hay**:
golden straw bits (sprite `hay`, 10–17 px) thrown up and out (90–230 px/s), strong air drag, a tumbling fall ≤ 90 px/s that the
wind carries, gone in 0.6–1.0 s (pickup / back in the hay: n ≈ 6–10); petals as before. `ambient` unchanged. Particles: sunny 7
dew glints + 8 motes; **breezy 10 `leaf_a` / `hay` wisps** (leaf physics: terminal fall + flutter + wind drift, tumbling) + 10
`fluff`; rain 40 streaks + splash rings; rainbow 8 sparkles + 5 droplets. Sprites: sparkle, mote, leaf_a, leaf_b (the `leaves`
burst), **hay**, fluff, rain, splash, droplet, star, confetti_a, confetti_b, dot, dust, petal (`particles/hay.svg` — the env artist's;
`assets.js` must list `hay`). Wind model, gusts, clouds, cap 120 unchanged.

## 10. Bot (`PC.Bot`)
Unchanged: every press aims at `pieceHit(id)` = the CURRENT centre (standing, wobbling, carried by the train); drags along a Bézier to
the slot ± 30 px.

## 11. Playtest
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
  Mumu's 10 px box padding, never her body.
- Pieces of the size topic are spaced by their real sizes (≥ 1.3 item, ≥ mean size + 12 px) instead of 1.3 × the biggest piece.
- The chick keeps the board-frame ledge (DESIGN §0.1 "along the farm track" would put it under the train); it hops (70 px/s) and
  pecks; it flutters down / up in place instead of walking in.
- `w.fish` = the piglet; it sits at the bottom of the bubble band right of the board (portrait: under the board's corner, above
  rows[0].top − 26).
- The pumpkin patch is filled in a spread order (not left → right) so a 4-round chapter already decorates the whole strip; it sits
  on the grass just above the bottom train's hay (rows[last].line − 4), behind the train and the standing pieces — the track is
  full of train on every layout (Mumu on the left, the tractor's room on the right), so there is no clear x range for it there.
- Help: once the assist has armed (assistAfter presses without progress), it STAYS armed — every grab gives the asked piece and a
  tap glides it in — until the asked piece is placed (a touchcancel / near miss / wrong drop of the assisted piece no longer
  resets it; QA P2).
- Rotation: a piece still flying home when the viewport changes is put back at once — with its `peg` (kind of its flight).
- `leaf_b` stays a sprite (the `leaves` burst); the ambient breezy emitter uses `leaf_a` + `hay`.

## 13. QA fix round (2026-12-02, after the first visual / functional / playtest QA)
(History — Toto's Rainy Garden; the washing-line items below are superseded by the hay wagon train, §3–§5.)
- **Landscape layout (all landscape shapes):** the speech bubble moved into the LEFT column above Mumu (`bubbleCol`: x =
  ins.left + 12, y = ins.top + 18, w = up to the board frame − 10, h ≤ 168 and ≥ 16 px above Mumu's box; the DOM bubble hugs
  its text there: min 55 % of the box, balanced lines, font ≤ 0.125 × width). The board starts at ins.top + 18 + frame + 8 and
  is the bigger of (A) beside the measured HUD (right edge ≤ HUD x − 20) or (B) full width under the HUD; height ≤ tray − 30,
  aspect 1.4 … 1.75 (2.5 on phones / wide). iPhone landscape age 4: board 537×215 → 744×314; iPad 1180×820: 381×218 →
  ≈ 606×355. Phones in landscape never use an item below 112 (`phoneItemMin`), so ages 6–7 keep ≥ 100 css hit circles.
  Measured top boxes push the board down only where they overlap its x range.
- **Chick ledge:** a ledge whose head band would leave the screen is skipped (landscape: the board is at the top) → the chick
  creeps along the easel's bottom ledge there; it always creeps ≥ 2.5 s in before pausing (a ≈ 8–9 s visit on any ledge).
- **Washing line:** several rows share ONE pair of tall posts (the right post always; the left one unless a rope at Mumu's
  height would then cross him). Outer pieces never swing off the screen: |θ| is limited so the swung box edge
  (peg ± (L·|sin θ| + w/2·cos θ + h/2·|sin θ|)) stays inside the safe area + 2 px (not while sliding in).
- **Frog in portrait:** with no room beside the board the frog peeks out of a lawn puddle under the board's bottom-right corner
  (≤ the top rope − 26); the bubbles rise over the board's right half.
- **Eggs:** every eggs piece is ONE cream garden tag (136 × 132 design units, a string hole on top) with the eggs on
  it (same egg size for every n); the shadow = the tag with light egg marks (like the dot cards).
- `windSwing` 0.15 → **0.25** (breezy lean now visible: ≈ ± 0.2 rad); `levelDoneTime` 3.6 → **5.0** s (the chapter praise with
  the child's name is heard in full).
