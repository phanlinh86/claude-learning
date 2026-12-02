# Kiko's Volcano Lagoon — Mechanics

Files: `game/js/rng.js` (`VL.RNG`), `game/js/world.js` (`VL.CONFIG`, `VL.DIFFICULTY`, `VL.BIOMES`, `VL.World`),
`game/js/weather.js` (`VL.Weather`), `game/js/bot.js` (`VL.Bot`). Contract: `docs/DESIGN.md` §5.1–5.4.
Tests: `node tests/unit/run.js` (33 tests, about 10 s). Balance: `node tests/sim/players.js quick [N] [maxMin]` (kid / casual / spam player models), `node tests/sim/run.js [N] [maxMin]` (bots), `SWEEP=file.json node tests/sim/sweep.js [N] [model]` (config variants). Results go to `tests/sim/results/`.

The engine is the QA'd snake engine of Dottie's Reef Parade. Internal names kept: `w.hero` = Kiko, `w.notes` / `note` events = stars on the water, `w.trail` = the star parade, `biome` = weather level, `flip` / `action()` = Kiko's **dive**. The reef's golden sea star is **switched off** (`goldFirst` = 1e9 in CONFIG and every preset); its code stays (`w.goldNow()` still spawns one for tests).

## 1. Model and units
- Logical px (world coordinates = logical canvas coordinates), seconds, radians. y points down, so a **positive** heading change turns Kiko **clockwise** on screen.
- `update(dt)` takes any dt (for example 0.1 × 64 at high game speed) and runs fixed sub-steps of `cfg.step = 1/120 s` with an accumulator `w._acc`. Same seed + same inputs at the same sub-step → identical state, whatever the dt partition (tested, also in the windy level with gusts and colour changes).
- Each sub-step first saves `_px,_py` on Kiko, every parade star and every note (booping and drifting stars included). Renderer: `draw = _p + (now − _p) · (w._acc / w.cfg.step)`.
- Hot loop: the path history is a `Float64Array` ring buffer; the parade layout is one pass along it. 10 simulated minutes (world + bot at 60 fps) run in about 1 s.

## 2. Kiko
- **Speed**: target `v = min(speedMax, (speed0 + speedPerBiome·level)·speedLapMul^lap + speedPerNote·parade)`, ×0.4 in ready/cleared, ×0.85 while dizzy, eased at `speedAccel` (160 px/s²). A boop dips it once (× `oopsDip`).
- **Steering**: the wished heading comes from `setDir`, or from the pointer target (ignored within `targetDead` 48 px). Desired turn rate = `clamp(err·turnGain, ±turnRate·auth)`; the angular velocity eases to it with `turnEase` 12/s. Min radius ≈ 36 px. Dizzy: auth = 0.35.
- **Wall slide**, **edge bounce** (`bounceHeading`, never straight back along the parade, inward ≥ 15°, speed × 0.78, 0.15 s lock, `bounceGrace` 0.8 s without self-bonks): unchanged from the scaffold.
- **Dive** (`action()`): when `flip ≥ 1`. z = 4·H·u(1−u), H = 28 px, u = jump/jumpTime (0.65 s; Easy 0.8). The renderer draws z > 0 as *under* the water. While z > `airZ` (6 px) she passes under her parade **and under wrong-colour stars**; matching stars are still picked up. Recharge `flipRecharge` 3 s. Events `flip` → `land` → `flipready`.
- **Wind drift** (Windy Cove): after the swim step and the bounce, `x += wind.x·h, y += wind.y·h`, clamped to the swim bounds **without** a bounce (so a gust can never pin her in a bounce loop). Her heading is not touched: she drifts, she doesn't get steered.
- `hero.oops` (s): the boop wobble; frame = `jump` > `ouch` (dizzy or oops) > `happy` > `idle`.

## 3. Parade
- A path point every `pathStep` 3 px; parade star *i* sits at arc length `(i+1)·trailSpacing` behind Kiko on her exact path (tested to 1e-6). Bob wave down the parade; a picked star hops onto the end over 0.25 s.
- **Self-bonk**: parade index ≥ `safeNeck`, distance < `bonkR`; ignored while diving, invulnerable, in `bounceGrace`, or in the soft edge strip. −1 heart, dizzy 0.6 s, the parade is cut and the rest goes **loose** (scatter in ballistic arcs, slide to a stop, can be regrabbed after 0.35 s for `looseLife`, **whatever their colour**).
- `w.song` = sum of `worth` over the parade (the song *is* the parade): a bonk lowers it, regrabs restore it.
- Since there is no golden star (worth 5) any more, every song point is a real parade star, so parades are ≈ 1.6× longer than in the reef game at the same song. That is why Normal uses `trailSpacing` 20 and `safeNeck` 8 (§10).

## 4. Stars and colour matching (the twist)
- Kinds 0..3 (`colors` 4: coral, yellow, lavender, lime). `w.color` = Kiko's flower colour = the only kind she may gather. `w.colorLeft` = matching pickups before the next colour; `w.colorEvery` = `cfg.colorEvery` (HUD dots).
- **Field**: `notesOnField` stars (spawn / idle / boop; loose stars don't count). Each spawn picks `w.color` while fewer than `matchOnField` match, otherwise a random **other** kind (uniform). Spawn spot: ≥ `spawnMinDist` from Kiko (capped at 0.4 × the short arena side + 40), ≥ 40 px inside, ≥ 30 px from the parade, ≥ 70 px from other stars, outside the avoid circles; 0.3 s `spawn`, then `idle`.
- **Invariant** (tested every step for all difficulties over 4 min of bot play): while `playing`, at least `matchOnField` field stars have `w.color`. If the field is full and too few match, the oldest others are recolored.
- **Matching pickup** (distance < heroR + `pickPad`): joins the parade, `10 + 2 × parade` points, song +1, `note` event, `colorLeft−−`. When it hits 0 and the song is not done: new colour = rng pick among the 3 other kinds, `colorLeft = colorEvery`, `colorChanges++`, event `color {kind, prev}`; then, if fewer than `matchOnField` field stars have the new colour, the oldest non-matching ones (idle / spawn first, then booping) switch kind: `fromKind` = old kind, `recolor` = 1 → 0 over `recolorTime` 0.5 s, event `recolor {id, x, y, kind, from}`. The song-finishing star never changes the colour. Regrabs and golden stars don't count toward `colorLeft`.
- **Wrong colour** (idle / spawn star of another kind, distance < heroR + `boopPad` — smaller than the pick radius, so grazing is forgiven; not while diving): `state 'boop'` for `boopTime` 0.9 s (playtest 2026-12-02; was 0.6):
  - impulse away from Kiko: `boopSpeed` 150 px/s + her velocity component along the push (150–300 px/s), a hop `vz` = `boopVz` 120 with g = `boopG` 700 (apex ≈ 10 px, 0.34 s in the air);
  - water drag `boopFric` 4.5/s (skids ≈ 35–65 px), the full wind, bounces off the shore (restitution `boopBounce` 0.6), pushed out of the avoid circles;
  - it cannot be touched while booping; after `boopTime` (and once it is back on the water) it settles to `idle`;
  - Kiko: `oops` = `oopsTime` 0.35 s ('ouch' frame), speed × `oopsDip` 0.8. `w.wrongs++`, score −= `wrongPoints` (Easy/Normal 0, Hard 10, never below 0). Event `wrong {x, y, kind, id, points (0 or negative), color}`. **No heart is lost.**
- **New level**: `w.color` = rng pick, `colorLeft = colorEvery`, event `color {kind, prev: −1}` (emitted at `startLevel`, after `biome`).

## 5. Wind (Windy Cove, biome 2 only)
- `w.wind {x, y, strength}` px/s eases toward a gust target with a first-order lag (`windEase` 0.8/s: |Δwind| per step ≤ |target − wind|·(1 − e^(−0.8·h)), never a snap). A new target every `gustEvery` 5–8 s (rng; the first `gustFirst` 0.8–1.6 s after `startLevel`): any direction, strength `windMin`–1 × `windPush` (Easy 14, Normal 24, Hard 34 px/s; Kiko swims 105 / 150 / 185). Event `gust {x, y, strength}` with x, y = the new **target** vector (for the windsock / weather).
- Kiko drifts (§2). Idle / spawning stars drift at `windStarMul` 0.25 × wind; they never leave the `spawnEdge` margin (a star already closer is just not pushed further out) and never enter the avoid circles. Loose and booping stars get the full wind.
- Other levels: wind = (0, 0) every step and no `gust` events (tested). In `dead` the target eases back to 0.
- Tested: bounded by windPush, smooth, gusts 5–8 s apart, directions vary; 10 min of random steering with Hard gusts: Kiko never leaves the arena, never pinned on the shore; 60 s of strong wind into a corner with an avoid circle: stars stay inside the margin and out of the circle.

## 6. Levels
- `startLevel(i)`: level = i % 4 (`VL.BIOMES` = Sunny Beach, Rainy Lagoon, Windy Cove, Snowy Hot Spring), lap = ⌊i/4⌋, song = `songTargets[level] + songPerLap·lap` (cap 40). New colour, calm wind. `ready` 1.2 s → `go` → `playing`.
- Song done → `songdone` + `cleared {bonus = hearts·100, level}` → hearts + `healOnClear`; all stars removed; after 2.4 s → next level. Last heart → `dead {score}`.

## 7. Weather (`VL.Weather`)
Fixed 1/60 s steps, deterministic for any dt partition (with the same env), catch-up capped at 5 s per call. Counts scale with the canvas area (×0.6…×1.6; `fixed` emitters with √area ×0.75…×1.3). Hard cap 158 (fx ≤ 40); tested for 6 sizes incl. 720×1600 × 4 weathers with all bursts every 1.3 s, a dive every 1.7 s and weather switches back and forth: worst 136. Hand-over between weathers: new particles fade in over 2 s, old ones fade out.

**Size / aspect convention**: `size` = drawn **width**. Square sprites: size × size, `w = h = 0`. Non-square sprites also carry `w`, `h` (px to draw, aspect included): `drop` (16×48) `w = size, h = 3·size`; `streak` (96×16) `w ≈ size, h = size/6` (w breathes 0.75–1.1 × size over its life). `Weather.ASPECT = {drop: 3, streak: 1/6}`. `additive: true` (glint, twinkle sparkle) = draw with `'lighter'`.

| Weather | Emitters at 960×540 | Motion |
|---|---|---|
| Sunny Beach | 12 `glint` (back, additive), 6 `petal`, 3 `sparkle` twinkles | glints: fixed spots drifting 0–3 px/s, scale 0.45–1.1 and alpha pulse² at 1.6–3.2 rad/s; at the bottom of a pulse (invisible) 35 % jump to a new spot. Petals float **on** the water: eased random drift (≤ 10 px/s, water drag 0.6/s) + 0.3 × wind, slow spin ±0.3 rad/s + rocking 0.18 rad, bob (y ±1.6 px/s sway, size ±6 %), wrap. Twinkles: wait 1–3.5 s, pop 0.6–0.85 s (grow, spin, fade), elsewhere |
| Rainy Lagoon | 30 back + 9 front `drop`s (each one becomes its own `ripple`) | a drop falls at 600–750 (back) / 780–900 (front) px/s with a slant of 6–10° (+ breeze), `rot = atan2(−vx, vy)` so the streak points along its fall, to a random landing point on the screen; there it turns into a `ripple` ring (back layer) growing 6 → 34 px (ease-out) while alpha fades (1 − u)^1.5 over 0.7 s, then a new drop starts above the screen. Drops + rings are one bounded pool |
| Windy Cove | 8 back + 3 front `leaf`, 7 `streak` | wind = `env.wind` (the world's), smoothed (1.5/s); when calm (< 10 px/s) an internal 10–16 px/s breeze is blended in. Leaves: velocity eases (air drag 1.2/s) to (28 + 3.2·strength)·(0.6 + 0.4·depth) px/s along the wind (24 px/s wind → ≈ 100 px/s), a pendulum swing across the wind, spin + tumble (flipX) faster in a strong wind; they re-enter from the upwind edges. Streaks slide along the wind at (50 + 5·strength) px/s, `rot` = wind direction, alpha fades in/out over 1.2–2.2 s and scales with strength |
| Snowy Hot Spring | snow 24 far / 15 mid / 6 front, steam 6 back + 2 front | snow: 3 depth layers, fall 14–22 / 26–36 / 44–58 px/s, size ∝ depth, pendulum sway, 0.3 × depth × wind drift. Steam: a wisp at a random spot on the water, first puff 18–28 px/s slows by drag (0.6/s) to a steady buoyant rise of 10–14 px/s, grows ×2.2, curls (sideways sine with growing amplitude + spin), fades in (15 % of life) and out, life 3–5 s, then rises again elsewhere |

`ambient`: sunny warm gold 0.04 / fog 0; rain grey-blue 0.08 / 0.05; wind teal 0.04 / 0.02; snow cool blue 0.07 / 0.06; blended during the hand-over.

**Kiko and bursts** (`update(dt, {hero, wind})`, fx particles have `biome −1`):
- a trail `ripple` every 0.25 s while she swims on the surface (speed > 25), 12 px behind her, 10 → ~31 px over 0.8 s;
- `bubble`s 12/s while she is under (z > 6): pop up around her, drift with drag, swell, pop;
- **dive and surfacing are detected from `hero.jump`**: a `splash` crown (6 / 5 droplets) + 2 staggered ripple rings. The renderer does **not** need to call `burst` for `flip` / `land`.
- `burst(sprite, x, y, n ≤ 12)`: `'splash'` (droplets outward + up 110–170 px/s, gravity 520, fade 0.45–0.6 s), `'ripple'` (rings 8 → 38–52 px, 0.14 s apart), `'bubble'`, `'sparkle'`, `'smoke'` (soft puffs rising 45–75 px/s with drag, growing ×2.4, fade in then out over 1.3–1.9 s; untinted — the renderer tints it). The reef name `'sand'` maps to `'splash'`; anything else to `'sparkle'`.

## 8. Bot (`VL.Bot`)
Uses only `setDir` / `action`; thinks every 0.05 s + (1 − skill)·0.25 s.
1. **Target**: only stars of `w.color`, loose stars (any colour) or a golden star; lowest `d/v + |Δθ|/turnRate` (+ a loop penalty inside the turning circle), loose ×0.6, 25 % hysteresis.
2. **Rollouts**: 7 turn rates over 0.35 + 0.45·skill s with the world's eased turn, bounce model **and the wind drift**. Danger = a parade star within bonkR + margin (cost 1e5); **other-colour idle stars are obstacles** within heroR + boopPad + 6 + 6·skill (cost 2e4). Cost = closest approach to the target + a small turn penalty.
3. **Dive** if the best line still bonks within 0.32 s and a dive clears it. Aim noise 0.3·(1 − skill) rad.
`bot.stats`: thinks, flips, trailFlips, notes, bonks, **wrongs**, golds, goldMissed, goldChases, levels, maxLevel. Skill 1 boops ≈ 0.07 / min on Normal (1–2 per 40 min in the unit test).

## 9. CONFIG (normal) and difficulty overrides
| Key | Normal | Easy | Hard | Why |
|---|---|---|---|---|
| speed0 / speedPerBiome / speedMax / speedLapMul | 150 / 6 / 230 px/s / 1.08 | 105 / 4 | 185 / 7 / 330 / 1.15 | ≈ 6 s to cross on Normal |
| turnRate / turnGain / turnEase | 4.2 rad/s / 9 / 12 | | 3.6 | radius ≈ 36 px |
| trailSpacing / safeNeck / bonkR / edgeSafe | **20 / 8** / 14 / 36 px | **20 / 8** / 12 / 40 | 26 / 3 / 18 / 0 | sim 2026-12-02: 22 → 20 halves a kid's bonks now that every song point is a parade star |
| heartsMax / invulnTime / healOnClear | 3 / 1.5 s / 1 | 5 / 1.8 | – / 1.2 / 0 | |
| jumpTime / jumpHeight / flipRecharge | 0.65 s / 28 px / 3 s | 0.8 / – / 2.4 | | |
| **notesOnField / matchOnField** | **5 / 3** | **4 / 3** | **5 / 2** | DESIGN said 4/2, 3/2, 4/1; sim: those made levels 30–40 % too slow (kid Normal level 4 63 s, casual Hard 71 s). Still 2 / 1 / 3 wrong-colour stars on the water |
| **colorEvery** | **4** | **3** | **3** | DESIGN |
| **boopPad** (boop radius) | **6** (20 px) | **2** (16) | **8** (22) | pick radius 30 / 36 / 30: grazing is forgiven |
| **wrongPoints** | **0** | **0** | **10** | floor 0 |
| boopTime / boopSpeed / boopVz / boopG / boopFric / boopBounce | 0.9 s / 150 (+60 sideways) px/s / 120 / 700 / 4.5 /s / 0.6 | | | playtest 2026-12-02: pushed sideways out of her path; no repeat boop of the same star until she is clear (`_lastBoop`) |
| oopsTime / oopsDip / recolorTime | 0.35 s / 0.8 / 0.5 s | | | DESIGN |
| **windPush** / windMin / windEase / gustEvery / gustFirst / windStarMul / windBiome | **24** px/s / 0.6 / 0.8 /s / 5–8 s / 0.8–1.6 s / 0.25 / 2 | **14** | **34** | DESIGN |
| spawnMinDist / pickPad | 160 / 16 px | 110 / 22 | 180 / – | sweeps: spawn distance barely changes the pace once 3 stars match |
| songTargets / songPerLap / songMax | 10, 12, 14, 16 / 2 / 40 | 8, 10, 12, 14 / 1 | 16, 20, 24, 28 / 3 | REQUIREMENT |
| notePoints / notePerTrail / regrabPoints / clearBonusPerHeart | 10 / 2 / 5 / 100 | | | REQUIREMENT |
| looseLife | 4 s | 5 | 3.5 | |
| goldFirst | **1e9 (off)** | 1e9 | 1e9 | the golden star is not in this game |
| readyTime / clearTime / step | 1.2 / 2.4 / 1/120 s | | | |

## 10. Tuning results (2026-12-02)
Player models (`node tests/sim/players.js quick 30 8`, landscape 960×540, 8 min cap): **kid** = 5–6-year-old: finger on the nearest star of the flower colour (or a loose one), but each time it picks a new star it is **confused 20 % of the time and goes for the nearest star of any colour** (so boops happen); keeps that star until it is gone, the colour changes or 3 s pass; never steers around other-colour stars; 350–600 ms reaction, ±25° aim, finger holds / drags every ~8 s, notices the parade 35 % of the time. **casual** = adult: matching stars by travel time, plans around the parade *and* other-colour stars. **spam** = casual + dive every frame. Models play about 1.5–2× faster than real children, so model times × 1.5–2 ≈ real.

| Diff | Model | Died ≤ 8 min | Clear level 1 / 2 / 3 / 4 | s per level (median) sunny / rain / wind / snow | Level-1 s p10/p50/p90 | Bonks/min | Boops/min (per 100 stars) |
|---|---|---|---|---|---|---|---|
| easy | kid | 0/30 | 100 / 100 / 100 / 100 % | 28 / 33 / 40 / 47 | 19 / 28 / 38 | 0.42 | 1.38 (7.4) |
| easy | casual | 0/30 | 100 % all | 16 / 21 / 25 / 26 | 13 / 16 / 20 | 0.02 | 0.09 (0.3) |
| normal | kid | 12/30 (10 of them in level 8, lap 2) | 100 / 97 / 97 / 93 % | 34 / 40 / 45 / 51 | 25 / 34 / 43 | 0.38 | 3.04 (16.4) |
| normal | casual | 0/30 | 100 % all | 17 / 20 / 24 / 28 | 15 / 17 / 20 | 0.06 | 0.58 (1.6) |
| hard | kid | 30/30 | 47 / 0 / 0 / 0 % | 69 / – | 60 / 69 / 108 | 1.65 | 5.00 (33) |
| hard | casual | 20/30 (mostly lap 2) | 100 / 100 / 93 / 83 % | 32 / 39 / 49 / 55 | 28 / 32 / 37 | 0.40 | 1.49 (4.8) |
| any | spam | ≈ casual | | | | | diving every frame gives no advantage |

Bots (`node tests/sim/run.js 12 10`): easy and normal 0/12 deaths for skill 0.4–1, level 1 in 18–22 s, ≤ 0.43 boops/min; hard skill 0.4: 5/12 died, 36 / 47 / 62 / 79 s per level; hard skill 0.7 / 1: 0/12, 34–59 s per level.

- **Normal level 1** is cleared 30/30 by the kid model (median 34 s → ≈ 50–70 s for a real 6-year-old), levels 1–4 in 34–51 s model time (≈ 50–100 s real).
- **Easy** is very forgiving: 0/30 deaths in 8 min, every level of lap 1 cleared, 1.4 boops/min (each one only a wobble).
- **Boops**: with the 20 % confusion the kid boops ≈ 3 times a minute on Normal; a kid that never mixes colours still boops ≈ 1.7/min (it doesn't steer around stars). The skill-1 bot almost never boops.
- **Bonks** were the surprise: the reef game's kid bonked 0.05/min only because the golden star (worth 5) kept parades short. With every song point a real star, a reef-like config bonks 0.6/min. Neck / bonk radius changes did nothing; `trailSpacing` 22 → 20 halved it (Normal 0.64 → 0.30 in the sweep).
- Sweeps: `tests/sim/results/sweep-kid-land-sw*.md` (Normal / Easy), `sweep-casual-land-sw4.md` (Hard); a sweep takes a JSON file `{diff: {variant: {overrides}}}` via `SWEEP=file.json node tests/sim/sweep.js N model`.

## 11. Contract additions (beyond DESIGN §5.1–5.4)
- World: `w.colorChanges`, `w.colorEvery`, `w._windT` (gust target), `w._gustT` (s to the next gust), `w.arena`, `w.avoid`, `w.levelsCleared`, `w.regrabs`, `w.levelInfo(i)`, `w.pathPoint(d, out)`, `w.bounceHeading(...)`, `w.inEdgeZone(x, y)`, `w.goldStar()`, `w.goldNow()`; `getState()` adds `color, colorLeft, colorEvery, colorChanges, wrongs, wind {x,y,strength}`, `hero.oops`.
- Notes: `recolor` (1 → 0) **and `fromKind`** (the kind before a recolor, for the shimmer cross-fade); `state 'boop'` uses `life` (s left), `vx, vy, z, vz`.
- Events: `color {kind, prev}`, `recolor {id, x, y, kind, from}`, `wrong {x, y, kind, id, points, color}` (`points` is 0 or negative: the amount actually taken), `gust {x, y, strength}` (x, y = target vector, px/s). `biome` → `color` order at a level start.
- Weather: `update(dt, {hero, wind})` (pass `w.wind`), `wind {x,y,strength}` (alias `current`), `burst(sprite, x, y, n)`, particle `w`, `h` (drop / streak), `additive`, `Weather.ASPECT`, `Weather.FX_MAX`, `fullCount(b)`, `stats()` (+ `fx`), `Weather.SPRITES`, `Weather.BIOMES`, `Weather.MAX`. Particle kinds: `glint, float, twinkle, rain, tumble, streak, sink, steam, ripplefx, bubblefx, splash, sparkle, smoke`. Dive / surface splashes are automatic (from `hero.jump`).

## 12. Playtest changes (2026-12-02, see docs/reports/playtest.md)
- Boop: impulse = 0.45 × away + 0.89 × sideways (the side of her path the star is on), speed `boopSpeed + 60 + her forward speed`, `boopTime` 0.9; `w._lastBoop` = the star just booped, ignored until Kiko is more than 2 × the boop radius away. Repeat boops 15–27 % → 0 %.
- Pointer steering: if the target is inside Kiko's turning circle on its side (radius = speed / turnRate), she keeps her heading until it is not, instead of orbiting the finger. `targetDead` 56 on Normal / Hard (48 on Easy).
- Easy: `songTargets` [8, 9, 10, 11], `pickPad` 28.
