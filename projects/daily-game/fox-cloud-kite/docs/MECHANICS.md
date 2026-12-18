# Fen's Kite Kingdom — Mechanics

Files: `game/js/rng.js` (`FK.RNG`), `game/js/world.js` (`FK.CONFIG`, `FK.DIFFICULTY`, `FK.BIOMES`, `FK.World`),
`game/js/weather.js` (`FK.Weather`), `game/js/bot.js` (`FK.Bot`). Contract: `docs/DESIGN.md` §5.1–5.4.
Tests: `node tests/unit/run.js [name filter]` (27 tests, about 13 s). Balance: `node tests/sim/players.js quick [N] [maxMin]`
(kid / casual / spam player models), `node tests/sim/playtest.js pacing|bots|exploits|stability|arenas [N] [maxMin]`,
`node tests/sim/run.js [N] [maxMin]` (bots), `node tests/sim/orbit.js [N]` (finger on the gem),
`SWEEP=file.json node tests/sim/sweep.js [N] [model]` (config variants), `node tests/sim/browser.js` (real browser, needs Playwright).
Results go to `tests/sim/results/`.

The engine is the QA'd snake engine of the sister games (smooth turning, soft bounces, path-following tail, bonk / snap /
re-catch, hop, songs, levels, laps). Internal names kept: `w.hero` = Fen on her cloud, `w.notes` / `note` events = kite gems
in the sky, `w.trail` = the kite tail, `biome` = planet level, `flip` / `action()` = **hop**. The scaffold's colour matching,
booping and golden star are **removed** (code, config, events and tests).

## 1. Model and units
- Logical px (world coordinates = logical canvas coordinates), seconds, radians. y points down, so a **positive** heading
  change turns Fen **clockwise** on screen.
- `update(dt)` takes any dt (for example 0.1 × 64 at high game speed) and runs fixed sub-steps of `cfg.step = 1/120 s` with
  an accumulator `w._acc`. Same seed + same inputs at the same sub-step → identical state, whatever the dt partition (tested,
  with gusts, and with the bot on Neptune).
- Each sub-step first saves `_px,_py` on Fen, every tail gem and every gem in the sky. Renderer:
  `draw = _p + (now − _p) · (w._acc / w.cfg.step)`. The flutter offset `sx, sy` is small and smooth (< 0.5 px per step) and
  is added on top without interpolation.
- Hot loop: the path history is a `Float64Array` ring buffer; the tail layout is one pass along it. 10 simulated minutes
  (world + bot at 60 fps) run in about 1.1 s.

## 2. Fen
- **Speed**: target `v = min(speedMax, (speed0 + speedPerBiome·level)·speedLapMul^lap + speedPerNote·tail)`, ×0.4 in
  ready/cleared, ×0.85 while dizzy, eased at `speedAccel` (160 px/s²).
- **Steering**: the wished heading comes from `setDir`, or from the pointer target (ignored within `targetDead`; a target
  inside her turning circle on its side → keep flying straight until it can be reached, no orbiting the finger). Desired turn
  rate = `clamp(err·turnGain, ±turnRate·auth)`; the angular velocity eases to it at `turnEase` 12/s (no snap). Min radius
  ≈ 36 px. Dizzy: auth = 0.35. `lean` follows ω·v.
- **Wall slide**: a wish pointing into a cloud bank she is within `wallSlide` (36 px) of becomes "along the bank".
- **Soft bounce** (`bounceHeading`): mirror, never straight back along the tail (≥ `bounceSep` 60° from the reverse), inward
  ≥ 15°, speed × 0.78, 0.15 s steering lock, `bounceGrace` 0.8 s without self-bonks; one `bounce` event per 0.08 s.
- **Hop** (`action()`): when `flip ≥ 1`. z = 4·H·u(1−u), H = 28 px, u = jump/jumpTime (0.65 s; Easy 0.8). z is **up**: the
  renderer draws her up to ×1.35 bigger with a shrinking shadow. While z > `airZ` (6 px) she passes over her tail. Recharge
  `flipRecharge` 3 s (Easy 2.4). Events `flip` → `land` → `flipready`. Gems are still caught while hopping.
- **Wind drift**: after the fly step and the bounce, `x += wind.x·h, y += wind.y·h`, clamped to the fly bounds **without** a
  bounce. Her heading is not touched: she drifts, she doesn't get steered. Why it can never pin her: the strongest wind in the
  game (Hard Neptune 44 px/s) is < 25 % of her slowest speed on Hard (185 px/s), so flying away from any bank always wins
  (tested: escapes 120 px from each bank in < 1.6 s even against 2× that wind), and the clamp has no bounce to loop in.
- `frame` = `jump` > `ouch` (dizzy) > `happy` (pickup / cleared) > `idle`; `facing` ±1 with hysteresis.

## 3. Kite tail
- A path point every `pathStep` 3 px; tail gem *i* sits at arc length `(i+1)·trailSpacing` behind Fen on her exact path
  (tested to 1e-6, also in a crosswind — the path records where she really flew, drift included). Bob wave down the tail; a
  caught gem flies onto the end over 0.25 s (`join` 0 → 1, `pop` 1 → 0).
- **Self-bonk**: tail index ≥ `safeNeck`, distance < `bonkR` between **path positions (x, y)**; ignored while hopping,
  invulnerable, in `bounceGrace`, or in the soft `edgeSafe` strip. −1 heart, dizzy 0.6 s, the tail is cut and the rest goes
  **loose**: ballistic tumble (70–140 px/s out, 150–230 px/s up, g 700, one small bounce), then air drag 5/s; the **full
  wind** carries it; re-catchable after 0.35 s for `looseLife` (4 s) for `regrabPoints`.
- `w.song` = sum of `worth` over the tail (the song *is* the tail): a bonk lowers it, re-catches restore it.
- **Flutter (cosmetic)**: every tail gem has `sx, sy` — a damped spring (semi-implicit Euler: `v += (k(target − s) − d·v)·h`,
  `s += v·h`, k = `flutterK` 60/s², d = `flutterDamp` 7/s → ω ≈ 7.7 rad/s, ζ ≈ 0.45: one soft overshoot then rest) pulled to
  `wind × flutterGain (0.25 s) × (0.3 + 0.7·i/(n−1))` + a sideways wave `flutterWave (2.2 px) × min(1, |wind|/25) × f ×
  sin(2π·flutterHz·t − 0.9·i)` across the wind. |s| ≤ `flutterMax` 9 px (clamped, velocity scaled with it). The renderer
  draws at `(x + sx, y + sy − z)`. Collisions never use it (tested: same bonk step with a 9 px flutter as with none).
  A gem cut loose starts at its drawn spot `(x + sx, y + sy)`.

## 4. Gems
- `notesOnField` gems in the sky (Easy 3, Normal 4, Hard 4); loose gems don't count. Each spawn is a random `kind` 0..3
  (looks only; **every gem can be caught**). Spawn spot: ≥ `spawnMinDist` from Fen (capped at 0.4 × the short arena side + 40),
  ≥ `spawnEdge` 40 px inside, ≥ 30 px from the tail, ≥ 70 px from other gems, outside the avoid circles; 0.3 s `spawn`, then `idle`.
- **Catch** (distance < heroR + `pickPad`): joins the tail, `10 + 2 × tail` points, song +1, `note` event. Re-catch of a
  loose gem: 5 points, `regrab` + `note {regrab: true}`.
- **Wind**: idle / spawning gems drift at `windStarMul` 0.25 × wind (Normal Neptune ≤ 8 px/s: they wander but are easy to
  catch); they never leave the `spawnEdge` margin (a gem already closer is just not pushed further out) and never enter the
  avoid circles. Loose gems get the full wind.

## 5. Wind — the twist (every planet)
| Quantity | Value | Why |
|---|---|---|
| base `windPush × windBiomeMul[planet]` | Normal 24 × [0.6, 1, 1.15, 1.3] = 14.4 / 24 / 27.6 / 31.2 px/s; Easy 13 → 7.8 … 16.9; Hard 34 → 20.4 … 44.2 | gentle Moon, steady Mars, gusty Saturn, strongest Neptune; ≤ 25 % of Fen's speed |
| level start | a light breeze `windBreeze` 0.35 × base, random direction; `w.wind` eases into it (a new game starts in it) | the first seconds are calm |
| gust strength | `windMin`..1 (0.6–1) × base, rng | |
| gust direction | previous target ± U(`gustTurnMin` 60°, 180°) | a change is always visible on the windsock |
| gust timing | first `gustFirst` 2–3 s after `go`, then every `gustEvery` 6–9 s; the clock runs **only while `playing`** | |
| warning | `gustLead` 1.5 s before: `w.windNext` = the gust, `w.gustWarn` counts 1.5 → 0, event `gustwarn {x, y, strength, lead}` | Breezy turns and puffs his cheeks; a child sees it coming |
| gust | event `gust {x, y, strength}` (= windNext), `w.gusts++`, the target becomes windNext | |
| easing | `w.wind += (target − wind)·(1 − e^(−windEase·h))`, `windEase` 1.2/s (63 % in 0.83 s, 95 % in 2.5 s) | never snaps: tested |Δwind| per step = gap·(1 − e^(−1.2/120)) exactly, also across level changes |
| outside play | no gusts or warnings in `ready` / `cleared` / `dead`; a warning pending when a level is cleared (or lost) is cancelled at once (`gustWarn` 0); in `dead` the wind eases to 0 | |

`w.windNext` is only meaningful while `w.gustWarn > 0`; otherwise it holds the last gust (or the breeze at a level start).
`w.gustNow(angle?)` (debug / `FK.debug.gustNow`) starts a warning now (gust in 1.5 s), optionally in a given direction (rad).

## 6. Levels
- `startLevel(i)`: planet = i % 4 (`FK.BIOMES` = Moon Meadow, Mars Sunset, Saturn Rings, Neptune Night), lap = ⌊i/4⌋,
  song = `songTargets[planet] + songPerLap·lap` (cap 40), new breeze and gust clock. `ready` 1.2 s → `go` → `playing`.
- Song done → `songdone` + `cleared {bonus = hearts·100, level}` → hearts + `healOnClear`; all gems removed; after 2.4 s →
  next planet (event `biome`). Last heart → `dead {score}`.
- Events, in full: `start`, `biome {biome, level, lap}`, `go {level}`, `note {x, y, kind, worth, points, song, index, regrab}`,
  `regrab {x, y, worth}`, `bonk {x, y, hearts, lost}`, `bounce {x, y}`, `flip {x, y}` (hop take-off), `land {x, y}`,
  `flipready`, `loosegone {x, y}`, `songdone {level}`, `cleared {bonus, level}`, `dead {score}`,
  `gustwarn {x, y, strength, lead}`, `gust {x, y, strength}`. A reset emits `start`, `biome`.

## 7. Weather (`FK.Weather`)
Fixed 1/60 s steps, deterministic for any dt partition (same env), catch-up capped at 5 s per call. Counts scale with the
canvas area (×0.6…×1.6; `fixed` emitters with √area ×0.75…×1.3). Hard cap 158 (fx ≤ 40); tested for 6 sizes incl.
720×1600 × 4 planets with all bursts every 1.3 s, a hop every 1.7 s, 44 px/s gusts and planet switches: worst
100 / 96 / 138 / 127 (Moon / Mars / Saturn / Neptune). Hand-over between planets: new particles fade in over 2 s, old ones out.

**Wind**: `env.wind` (pass `w.wind`) smoothed at 1.5/s (air has inertia); below 10 px/s an internal 10–16 px/s breeze is
blended in. **Everything follows it.** **Size convention**: `size` = drawn width; only `streak` (96×16) carries `w ≈ size`,
`h = size/6`, `rot` = wind direction. `additive: true` (glints, twinkles) = draw with `'lighter'`.

| Planet | Emitters at 960×540 | Motion |
|---|---|---|
| Moon Meadow | 12 `glint` (back, additive), 6 + 2 `wisp` (back / front), 3 `sparkle` twinkles, ≤ 4 `streak` | glints: fixed spots + 0.08 × wind, scale 0.45–1.1 and alpha pulse² at 1.6–3.2 rad/s, at the bottom of a pulse 35 % hop to a new spot. Wisps: velocity eases (air drag 0.8/s) to (0.6 + 0.4·depth) × wind + a slow ±6 px/s wander, breathing size ±7 %, wrap. Twinkles: wait 1–3.5 s, pop 0.6–0.85 s |
| Mars Sunset | 14 back + 4 front `dust`, 7 `seed`, ≤ 5 `streak` | dust ("tumble"): velocity eases (1.2/s) to (16 + 2.6·|wind|)·(0.6 + 0.4·depth) along the wind, a swing across it, slow spin; enter upwind. Seeds ("sway"): carried at (10 + 1.6·|wind|), a buoyant bob, a pendulum swing ±0.35–0.6 rad (`rot`) leaning downwind |
| Saturn Rings | 8 back + 3 front `ringbit`, ≤ 8 `streak`, 5 `glint` | ring bits: like dust but (28 + 3.2·|wind|), spin and a flipX tumble that speed up with the wind |
| Neptune Night | `snow` 20 far / 12 mid / 5 front, 10 `glint` (additive), ≤ 7 `streak` | ice: 3 depth layers, fall 14–22 / 26–36 / 44–58 px/s, size ∝ depth, pendulum sway, drift (0.3 + 0.6·depth) × wind.x and 0.4·depth × wind.y; in a strong side wind new flakes enter from the upwind side |
| every planet | `streak`s | count = full × clamp(|wind| / 30, 0.2, 1) (extra ones fade out over 1 s), slide along the wind at (50 + 5·|wind|) px/s, alpha × clamp(0.2 + |wind|/30, 0.2, 1) |

`ambient`: moon lilac (190,170,255) 0.05 / fog 0.02; mars warm pink (255,160,150) 0.05 / 0.03; saturn gold (255,210,120)
0.04 / 0.02; neptune deep blue (20,50,110) 0.10 / 0.05; blended during the hand-over.

**Fen and bursts** (`update(dt, {hero, wind})`, fx particles have `biome −1`):
- a `wisp` puff ("wispfx", back) every 0.3 s while she flies at cruise height (speed > 25, z ≤ 6), 16 px behind her cloud;
  it drifts back, grows ×1.7 and fades in 0.8 s, carried by half the wind;
- **hop take-off and landing are detected from `hero.jump`**: a `puff` burst (6 / 5) + an air `ripple` ring (1 / 2). The
  renderer does **not** burst for `flip` / `land`.
- `burst(sprite, x, y, n ≤ 12)`: `'puff'` (soft clouds pushed out 40–90 px/s in a flattened ring, drag 3/s, grow ×1.8,
  fade in 0.1 then out over 0.6–0.9 s, + half the wind), `'ripple'` (rings 8 → 40–52 px, 0.14 s apart), `'sparkle'`,
  `'wisp'`; anything else → `'sparkle'`.

## 8. Bot (`FK.Bot`)
Uses only `setDir` / `action`; thinks every 0.05 s + (1 − skill)·0.25 s.
1. **Target**: the gem with the lowest `d/v + |Δθ|/turnRate` (+ a loop penalty inside the turning circle), loose ×0.6
   (skipped if it would vanish first), 25 % hysteresis. The target carries its wind drift velocity (0.25× / 1× wind).
2. **Rollouts**: 7 turn rates over 0.35 + 0.45·skill s with the world's eased turn, bounce model **and the wind drift** (the
   wind is eased toward its target inside the rollout, switching to `windNext` when the announced gust lands within the
   look-ahead). Danger = a tail gem within bonkR + margin (cost 1e5). Cost = closest approach to the target + a turn penalty.
3. **Hop** if the best line still bonks within 0.32 s and a hop clears it. Aim noise 0.3·(1 − skill) rad.
`bot.stats`: thinks, flips, trailFlips, notes, bonks, regrabs, gusts, levels, maxLevel.

## 9. CONFIG (normal) and difficulty overrides
| Key | Normal | Easy | Hard | Why |
|---|---|---|---|---|
| speed0 / speedPerBiome / speedMax / speedLapMul | 150 / 6 / 230 px/s / 1.08 | 105 / 4 | 185 / 7 / 330 / 1.15 | ≈ 6 s to cross on Normal |
| turnRate / turnGain / turnEase | 4.2 rad/s / 9 / 12 | | 3.6 | radius ≈ 36 px |
| trailSpacing / safeNeck / bonkR / edgeSafe | 20 / 8 / 14 / 36 px | 20 / 8 / 12 / 40 | 26 / 3 / 18 / 0 | a long tail without many bonks for a 6-year-old |
| heartsMax / invulnTime / healOnClear | 3 / 1.5 s / 1 | 5 / 1.8 | – / 1.2 / 0 | REQUIREMENT |
| jumpTime / jumpHeight / flipRecharge | 0.65 s / 28 px / 3 s | 0.8 / – / 2.4 | | REQUIREMENT (longer hop on Easy) |
| notesOnField / spawnMinDist / pickPad | 4 / 160 px / 16 px | 3 / 110 / 28 | 4 / 180 / – | every gem catchable: 4 keeps the pace of the old "3 matching of 5" |
| songTargets / songPerLap / songMax | 10, 12, 14, 16 / 2 / 40 | 8, 9, 10, 11 / 1 | 16, 20, 24, 28 / 3 | REQUIREMENT (Easy shorter) |
| notePoints / notePerTrail / regrabPoints / clearBonusPerHeart | 10 / 2 / 5 / 100 | | | REQUIREMENT |
| looseLife | 4 s | 5 | 3.5 | |
| **windPush** / windBiomeMul | **24** px/s / 0.6, 1, 1.15, 1.3 | **13** | **34** | DESIGN §5.1 |
| windMin / windBreeze / windEase | 0.6 / 0.35 / 1.2 /s | | | DESIGN |
| gustEvery / gustFirst / gustLead / gustTurnMin | 6–9 s / 2–3 s / 1.5 s / 60° | | | DESIGN |
| windStarMul | 0.25 | | | idle gems wander, never run away |
| flutterMax / flutterGain / flutterK / flutterDamp / flutterWave / flutterHz | 9 px / 0.25 s / 60 /s² / 7 /s / 2.2 px / 1.6 Hz | | | tail streams ≈ 3.6 (Moon) … 7.8 px (Neptune) at the tip on Normal |
| readyTime / clearTime / step | 1.2 / 2.4 / 1/120 s | | | |

## 10. Tuning results (2026-12-18)
`node tests/sim/players.js quick 30 8` (landscape 960×540, 8 min cap; `tests/sim/results/players-quick.md`). **kid** =
5–6-year-old: finger on the nearest gem, keeps it ≤ 3 s, 350–600 ms reaction, ±25° aim, holds / drags the finger every ~8 s,
notices the tail 35 % of the time, does not allow for the wind. **casual** = adult planner. **spam** = casual + hop every frame.
Models play about 1.5–2× faster than real children.

| Diff | Model | Died ≤ 8 min | Clear planet 1 / 2 / 3 / 4 | s per planet (median) moon / mars / saturn / neptune | Planet-1 s p10/p50/p90 | Bonks/min |
|---|---|---|---|---|---|---|
| easy | kid | 0/30 | 100 % all | 24 / 28 / 28 / 33 | 17 / 24 / 27 | 0.08 |
| easy | casual | 0/30 | 100 % all | 16 / 18 / 20 / 24 | 12 / 16 / 21 | 0.00 |
| normal | kid | 4/30 (lap 1–2) | 100 / 100 / 100 / 97 % | 31 / 36 / 43 / 48 | 24 / 31 / 37 | 0.38 |
| normal | casual | 0/30 | 100 % all | 15 / 19 / 22 / 24 | 14 / 15 / 18 | 0.06 |
| hard | kid | 30/30 | 73 / 3 / 0 / 0 % | 54 / 55 / – / – | 42 / 54 / 78 | 1.81 |
| hard | casual | 27/30 (mostly lap 2–3) | 100 / 100 / 83 / 67 % | 25 / 32 / 38 / 45 | 21 / 25 / 28 | 0.63 |
| any | spam | ≈ casual | | | | hopping every frame gives no advantage |

- **Normal, Moon Meadow** is cleared 30/30 by the kid model (median 31 s → ≈ 45–60 s for a real 6-year-old). **Easy**:
  0 deaths, 0.08 bonks/min; a **toddler** model (3–4 y: 0.6–1 s reaction, ±40°, never looks at the tail) clears all four
  Easy planets in 20/20 games, 40 / 47 / 48 / 48 s each, 0.21 bonks/min, no deaths (`playtest.js pacing 20 8`,
  `tests/sim/results/playtest-pacing.md`).
- **The wind is fair**: 31 of 81 kid bonks on Normal came ≤ 2.5 s after a gust ≈ the 33 % expected by chance (gusts every
  7.5 s), so gusts don't cause bonks; the longest "pinned" stretch (on a bank, wind into it, < 40 px moved) in 270 games was
  0.4 s. Sweep (`sweep.js`, kid Normal): windPush 18 / 24 / 30 changes level times by only a few seconds.
- **Hard** is clearly harder than in the sister game (casual 27/30 died within 8 min, mostly lap 2–3): the wind blows in every
  level. Left as is (Hard is for grown-ups); `windPush` 30 on Hard would be the first knob if the playtest wants it easier.
- Bots (`run.js`): skill 1 clears the Moon on Normal 50/50 (median 18 s), survives 10 min on every difficulty.

## 11. Contract notes for the integrator
- Removed: `w.color`, `w.colorLeft`, `w.colorEvery`, `w.colorChanges`, `w.wrongs`, `w.golds`, `w.goldMissed`, `w.goldStar()`,
  `w.goldNow()`, `hero.oops`, note `gold` / `recolor` / `fromKind`, state `'boop'`, events `color`, `recolor`, `wrong`,
  `gold`, `goldspawn`, `goldhide`; CONFIG `colors`, `colorEvery`, `matchOnField`, `boop*`, `oops*`, `wrongPoints`,
  `recolorTime`, `windBiome`, `gold*`.
- New: `w.windNext`, `w.gustWarn`, `w.gusts`, `w.gustNow(angle?)`, trail `sx`, `sy`, events `gustwarn`, `gust`;
  `levelInfo(i).wind`; `getState()` = `{state, level, biome, biomeName, lap, time, levelTime, score, hearts, heartsMax, song,
  songTarget, trail, notes, notesTotal, bonks, flips, regrabs, levelsCleared, wind, windNext, gustWarn, gusts, gustIn,
  hero {x, y, heading, speed, z, flip, dizzy, invuln, frame}}`.
- Weather: `burst()` takes `'puff' | 'ripple' | 'sparkle' | 'wisp'` (old `'splash'`, `'smoke'`, `'sand'`, `'bubble'` now give a
  sparkle); `Weather.SPRITES` = `glint wisp dust seed ringbit snow streak ripple sparkle puff`; `Weather.ASPECT = {streak: 1/6}`
  (no more `drop`); `Weather.NAMES` = `moon mars saturn neptune`. Particle kinds: `glint, drift, twinkle, tumble, sway, streak,
  sink, ripplefx, wispfx, puff, sparkle`.
- Other: `w.arena`, `w.avoid`, `w.levelsCleared`, `w.regrabs`, `w.levelInfo(i)`, `w.pathPoint(d, out)`,
  `w.bounceHeading(...)`, `w.inEdgeZone(x, y)`, `w._windT` (current gust target).
