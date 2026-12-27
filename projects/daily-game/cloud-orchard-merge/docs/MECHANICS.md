# Drizzle's Deep Orchard — mechanics

Files: `game/js/rng.js` (unchanged), `world.js`, `bot.js`, `weather.js`. Tests: `node tests/unit/run.js` (46 tests, ≈ 0.3 s);
`node tests/unit/run.js --stats` adds the tuning report (≈ 2 s).
Contract: `docs/DESIGN.md` §2, §4.2–4.4. Units: **u** (one cell) and seconds, **y up**, cell (c, r) centre (c+0.5, r+0.5), r 0 = bottom row, `grid[r][c]`.

## 1. Rules (in order, after a drop lands at (c, r))

| # | Rule |
|---|---|
| 1 | A **rainbow** becomes the highest plant tier that makes a group of 3+ there (sapling > sprout > seed), a pebble group only if no plant group, else a seed. Event `rainbow {c, r, as: {kind, tier}}` |
| 2 | Flood-fill orthogonal neighbours with the same code (plants by tier; pebbles together; trees/crystals never group). Size ≥ 3 → all others **hop** to (c, r) (`hop` ×n), and when they land (c, r) becomes tier + 1 (pebble → crystal). `merge {c, r, kind, tier, count, mult, points, chain, result}`, points = `BASE[newTier] × size × mult` (pebbles: `BASE_CRYSTAL`). The merge scores at the mult *before* its own leaf. `combo += 1` (cap 12) → `combo {combo, mult}`. After `GROW_T` it checks (c, r) again → **cascades** (`chain` 1, 2, 3) |
| 3 | A new **apple tree** gets `leaving` (shake) for `HARVEST_T`, then `harvest {c, r, apples, points}`: apples `5 + 2 × (size − 3)`, points `apples × 20 × mult`, square empties. A **crystal** sparkles for `CRYSTAL_T`, then `crystal {c, r, points: 150 × mult}` and empties. Neither cascades further |
| 4 | No merge on this drop → `dry += 1` (`dry {dry}`); at 3: `dry = 0` and, if combo > 0, `combo = max(0, combo − 3)` → `wilt {mult, combo}`. A merge sets `dry = 0` |
| 5 | `mult = min(5, 1 + floor(combo / 3))`. When it rises: `multUp {mult}`; when it reaches a **new peak for this zone**: `next` = rainbow + `gift` (re-opening a wilted flower gives `multUp` but no second rainbow — otherwise wilt/re-grow farms rainbows; measured: 32 rainbows per 300 plantings, the board never filled) |
| 6 | `apples ≥ goal` → `levelClear {zone}`, phase `clear` for `CLEAR_T`, then `level += 1`, a fresh board with starter pairs, `levelUp {zone, level}`. Combo/mult carry over; dry resets; Easy refills Mo |
| 6b | **Stray pebble** (addition): Normal/Hard, zone ≥ 2: with chance `STRAY[zone] + STRAY_LOOP × loop` a pebble tumbles onto a random free square (only if ≥ 3 are free; prefers squares touching no pebble; never completes a group). `stray {c, r}` |
| 7 | Board full → Mo (`rescues > 0`): `rescue {cells}`, up to 5 pieces ranked pebble < seed < sprout < sapling, lowest rows first; they get `leaving`; `mole {c, r, t, dur}` for `MOLE_T`, then they vanish. Easy once per zone, Normal once per game, Hard never. Else phase `over` + `gameOver {score}` |
| 8 | Else phase `aim`, `current = next`, `next = spawn()`; `nearFull {empty}` if ≤ 4 squares are left |

**Spawn:** weighted `[seed, sprout, sapling, pebble]` per difficulty × zone; with chance `SMART` the draw is limited to plant kinds that can merge somewhere right now (Easy 0.5). A game starts with seed, seed in hand; a fresh board has starter pairs (never touching another piece of the same kind, so no group exists and a merge is always one tap away).

## 2. Motion

| Thing | Model |
|---|---|
| Fixed step | 1/120 s, accumulator with ε (n × STEP always makes n steps), `alpha` for interpolation, `px` / `py` stored per step; `update(dt)` accepts ≤ 1 s per call |
| Drizzle | damped spring `a = ω²(target − x) − 2ζω·vx`, ω 16, ζ 1.05 (no overshoot; measured < 0.08 u over the full board width). Follows `setHover` / `setCursor` in `aim`; `place()` sets the target to the column |
| Drop | `place()` → phase `drop`, `drop.held = true`: the drip hangs at `DROP_Y0` under Drizzle (x follows her). It lets go after ≥ `DROP_HOLD` when she is within 0.1 u of the column, or at `GLIDE_MAX` (`dropStart`). Falls with exact constant-acceleration steps (`DROP_G` 32, `DROP_V0` 1 down): monotonic until the impact; `land {…, bounce, impact}`; one bounce (`vy = min(0.22 × impact, 2.4)` → apex ≤ 0.09 u); the second contact settles exactly at the cell centre and the piece is planted |
| Hops | `World.hopPos(hop, t)`: x linear in s = t/dur, y = straight line + `4·HOP_H·s(1−s)` → a true ballistic parabola, apex 0.5 u, ends exactly at the target. `dur = HOP_T + HOP_T_PER_U × (dist − 1)` |
| Timings | `GROW_T` 0.18, `HARVEST_T` 1.1, `CRYSTAL_T` 0.7, `CLEAR_T` 2.6, `MOLE_T` 1.4 s |

## 3. CONFIG

| key | value | unit | why |
|---|---|---|---|
| STEP | 1/120 | s | stable spring/gravity, same on every device |
| MAX_FRAME | 1.0 | s | speed 16 at 60 fps is 0.27 s per frame; a stalled tab can't explode |
| DRIZZLE_Y / DROP_Y0 | 6.15 / 5.75 | u | contract |
| GLIDE_W / GLIDE_Z | 16 / 1.05 | rad/s, – | crosses the board in ≈ 0.4 s, no wobble past the column |
| GLIDE_NEAR / GLIDE_MAX / DROP_HOLD | 0.1 / 0.6 / 0.08 | u, s, s | release when over the column; a tap is never ignored; the 'drop' face always shows |
| DROP_G / DROP_V0 | 32 / 1 | u/s², u/s | top row in 0.25 s, bottom in 0.54 s: snappy but a visible fall |
| DROP_REST / DROP_BOUNCE_MAX | 0.22 / 2.4 | –, u/s | one small "plip" on soft soil |
| HOP_T / HOP_T_PER_U / HOP_H | 0.26 / 0.05 / 0.5 | s, s/u, u | a happy skip, half a cell high |
| GROW_T / HARVEST_T / CRYSTAL_T / CLEAR_T / MOLE_T / FACE_T | 0.18 / 1.1 / 0.7 / 2.6 / 1.4 / 1.0 | s | let each pop / shake / celebration read |
| MERGE_MIN, COMBO_PER_FLOWER, COMBO_MAX, MULT_MAX | 3, 3, 12, 5 | – | contract; 12 = the vine's leaf slots |
| DRY_LIMIT / WILT | 3 / 3 | plantings, leaves | contract |
| BASE | 0, 10, 30, 80 | pts | per piece in a merge making sprout / sapling / tree |
| BASE_CRYSTAL / CRYSTAL_POP | 15 / 150 | pts | pebbles are worth clearing |
| APPLES_BASE / APPLES_EXTRA / APPLE_POINTS | 5 / 2 / 20 | apples, apples, pts | contract |
| RESCUE_MAX / NEAR_FULL | 5 / 4 | cells | contract |
| RESCUES | easy 1, normal 1, hard 0 (+ RESCUE_PER_ZONE easy) | – | contract |
| SPAWN easy | [46,36,18,0] [48,34,14,4] [48,32,14,6] [46,32,14,8] | weights | sprout/sapling-rich so random-ish taps grow trees |
| SPAWN normal | [58,30,12,0] [56,28,9,7] [55,27,8,10] [53,27,8,12] | weights | pebbles from zone 2, rising |
| SPAWN hard | [58,30,12,0] [54,27,9,10] [52,26,8,14] [50,26,8,16] | weights | the most pebbles |
| SMART | easy 0.5, normal 0.12, hard 0 | chance | Easy keeps a 5-year-old winning |
| GOAL | easy 10/10/10/10, normal 10/10/10/10, hard 12/12/12/12 | apples | flat: the deeper zones get harder through pebbles and strays instead; each zone ≈ 25–40 plantings |
| GOAL_LOOP | 2 each | apples/lap | the loop raises the goals |
| STARTER | easy seed, seed, sprout pairs; normal seed, sprout; hard seed | pairs | first merge one tap away |
| STARTER_PEBBLES | easy 0, normal 1, hard 2 | from zone 2 | |
| STRAY | easy 0; normal 0/0.55/0.8/1; hard 0/0.7/0.9/1 | chance per planting | the only pressure a careful player can't plan away (without it the bot never lost, even at 25 % pebbles) |
| STRAY_LOOP / STRAY_MIN_EMPTY | 0.15 / 3 | chance/lap, cells | later laps are harder; never steals the last squares |
| FIRST | seed, seed | – | fits the starter pairs |

## 4. Bot (`DDO.Bot`)

`step(dt)` in `aim`: choose → think `0.25–0.6 s × (1.2 − 0.3·skill)` while the cursor glides cell by cell → `place`. Choice: every empty cell scored by `World.simulate` (the same rules instantly on a code array: rainbow, cascades, harvests, crystals, combo) — apples × 40 + merges × 25 + crystals × 30 + points × 0.02 + board shape (equal pairs touching, by tier; open squares; trapped pieces; a quadratic penalty under 7 free squares; −12 for a no-merge planting that would wilt) — then the top 5 add 0.6 × the best merge the **next** piece could make (skill ≥ 0.5). Skill: random taps with chance (1 − skill)/2, softmax with temperature 1 + 40·(1 − skill), argmax at ≥ 0.98. `{kid: true}`: a 5-year-old model — 40 % a square next to a matching piece, 45 % next to any piece, 15 % anywhere. Never throws (`bot.error`). 10 simulated minutes take ≈ 20 ms.

## 5. Weather (`DDO.Weather`)

≤ 70 particles (ambient ≤ 50 per zone; a burst evicts the oldest ambient particle when full). Orchard: 18 petals, 4 leaves, 3 butterflies, 6 motes. Burrow: 20 crumbs trickling from the roof at the sides, 14 motes, 2 glows. Cellar: 28 motes gathered in the lantern shafts at the sides, 4 lantern glows, 2 drips. Grotto: 24 rising spores, 16 stars, 4 mushroom glows.
Motion: petals/leaves — falling-leaf pendulum (x = x0 + A sin φ, sinking fastest at the bottom of the swing, tilt and `flap` follow the swing), burst velocity bled by air drag e^(−2.2 t). Crumbs — gravity 420 px/s² × k, one bounce (restitution 0.3), rest, fade. Motes — Ornstein–Uhlenbeck drift + shimmer. Spores — buoyant rise, sine wobble, alpha pulse. Butterflies — two-frequency sine path, `flap` for wing beats, face their heading. Drips — a bead grows, falls with gravity. Stars sin⁴ twinkle; glows breathe. `burst(kind, x, y, n)`: petal, leaf, sparkle, crumb, puff, star, drop, spore, glow (anything else → sparkle), n ≤ 24.

## 6. Tuning results (`--stats`, 60 games each, cap 600 plantings; "zone" = 1-based zone reached; pl/zone = mean plantings per cleared zone, × 2.5 s for a child's pace)

| player | diff | first merge ≤ 3 taps | clears zone 1 | median zone | mean | alive at 600 | pl/zone z1 z2 z3 z4 |
|---|---|---|---|---|---|---|---|
| kid model | easy | **98 %** | **100 %** | 16 | 15.5 | 100 % | **31 34 34 31** (≈ 78–85 s) |
| kid model | normal | 100 % | 100 % | 2 | 2.3 | 0 % | 40 36 30 – |
| bot 0.5 | easy | 93 % | 100 % | 17 | 17.3 | 100 % | 27 28 27 26 |
| bot 0.5 | normal | 78 % | 100 % | 3 | 2.8 | 0 % | 30 38 35 – |
| **bot 0.8** | **normal** | 98 % | 100 % | **4** | **4.3** | 0 % | 27 30 33 32 (≈ 68–83 s) |
| bot 1.0 | normal | 100 % | 100 % | 7 | 7.3 | 0 % | 23 28 30 33 |
| bot 0.8 | hard | 98 % | 100 % | 2 | 2.3 | 0 % | 40 51 34 40 |
| bot 1.0 | hard | 100 % | 100 % | 3 | 3.5 | 0 % | 34 41 46 49 |

- A 5-year-old on Easy sees a merge within 3 taps 98 % of the time and clears zone 1 every time; Easy has no strays, so a child can keep playing (Mo saves a full board once per zone).
- A good player (bot 0.8) on Normal reaches zone 4 (median); the perfect bot reaches loop 2. Hard: bigger goals, more pebbles, stronger strays, no Mo → the 0.8 bot stops in zone 2.
- Each zone ≈ 27–40 plantings ≈ 70–100 s at 2.5 s per tap (Hard is the slow end).
- Knobs if the playtest disagrees: Normal too hard → lower `STRAY.normal`; zones too long → `GOAL`; Easy too slow → `SPAWN.easy` sapling weight or `SMART.easy`.
