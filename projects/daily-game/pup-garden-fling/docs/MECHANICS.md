# Tinker's Puddle Fling — Mechanics

Code: `game/js/world.js` (PGF.World), `game/js/bot.js` (PGF.Bot), `game/js/weather.js` (PGF.Weather).
Tests: `node tests/unit/run.js` (26 tests, ≈ 5 s, no deps); `node tests/unit/run.js --stats` adds the long bot / kid
report (§7). Playtest sims (report-only): `node tests/sim/playtest.js [bots humans first gravity reach preview exploits pacing]`
(≈ 3 min for all), `node tests/sim/tune.js [current vexp0 vexp35 gentler stronger]`.
All world values are in units **u** (≈ 1 m) and seconds, y UP, planet surface top y = 0 (DESIGN §2).
The forked growth twist is gone: no size / goal / buoyancy / drag, no `grow` / `big` events, no `POINTS.big`, no
`stats.bigShowers` / `stats.maxSize`. `tinker.size = psize = 1` always; `setSize()` is a no-op; `World.padAt()`,
`world.sizeAfter()` and `CONFIG.SIZE_MAX = 1`, `CONFIG.R_NUBI` stay only as legacy shims for old renderer code.

## 1. One step function

| User | What it runs |
|---|---|
| live flight | `stepMovers` + `stepFlight` each 1/120 s sub-step |
| `preview(n, dt)` | a copy of pad / cloudlets / shells + the same `stepMovers` + `stepFlight` (pickups and bumps included) |
| `predictShot(pull, wait, puffAt)` (bot, tests) | same, after `wait` s of aiming (the pad keeps drifting) |
| `solveSpeed` / `bodyLand` (shell-arc generator, bot, kid model) | `stepBody` only (gravity, no pickups) |
| `_arcHitsCloudlet` (shell-arc generator) | `stepBody` + the cloudlets' pure position function |

`stepBody(f, h, g)`: `x += vx·h; y += vy·h − ½·g·h²; vy −= g·h` — **exact** for constant gravity, so the flight is a
pure parabola (unit test: error < 1e-9 u on every planet and loop). `g` always comes from the context (`ctx.g =
world.g`), so the preview, the bot and the shell arcs all use the CURRENT planet's gravity. Preview == real flight to
1e-9 u on all four planets, also with shells and a cloudlet bump on the way (unit test).

## 2. Gravity twist

`gK` = `LEVELS[zone].g`, pushed a little further from 1 on every loop: `gK = clamp(1 + (g − 1)·(1 + LOOP_G·loop), G_MIN, G_MAX)`
(loop ≤ `LOOP_CAP`). `g = CONFIG.G · gK`. `world.gravity()` → g (u/s²), `world.gravityK()` → gK.
`levelUp` carries `{zone, level, loop, g: gK, gravity: g u/s², gravName}`; `getState()` has `g`, `gravity`, `gravName`.

| Planet (zone) | gK | g u/s² | gravName | VMAX_eff u/s | pull to a mid pad (x 10.5, 45°) | flight to it | bot flight (median) | full-pull reach* |
|---|---|---|---|---|---|---|---|---|
| Sprinkle Moon (0) | 0.85 | 7.65 | normal | 13.55 | 1.03 u | 1.62 s | 1.77 s | 25.7 u |
| Gumdrop Planet (1) | 0.60 | 5.40 | floaty | 12.64 | 0.92 u | 1.93 s | 2.25 s | 31.2 u |
| Cocoa Planet (2) | 1.30 | 11.70 | heavy | 14.75 | 1.19 u | 1.31 s | 1.47 s | 20.2 u |
| Cotton-Candy Nebula (3) | 1.00 | 9.00 | normal | 14.00 | 1.09 u | 1.50 s | 1.60 s | 23.4 u |
| loop 1 (levels 4–7) | 0.83 / 0.55 / 1.34 / 1.0 | | | | | | | |
| loop 3+ (levels 12+) | 0.80 / 0.50 / 1.41 / 1.0 | | | | | | | |

\* farthest landing at pad height with a full pull (best angle ≈ 44°); the farthest pad edge is ≤ 16.3 u.

Gentle but clearly felt: the floaty planet hangs **47 % longer** than the heavy one for the same pad, and needs a
**23 % shorter** pull than Cocoa for the same spot (0.92 vs 1.19 u). A "blind" adult who reuses the previous
planet's pull without looking at the dots lands 97 % on Sprinkle Moon but 36 % on Gumdrop and 0 % on Cocoa
(`tune.js`), while the same adult reading the dots lands 97 / 94 / 86 / 77 %: the dots carry the twist.

**Launch speed: `VMAX_eff = VMAX · gK^VEXP`, VEXP = 0.2.** For a fixed target and angle the needed speed is ∝ √g,
so the pull for the same pad is ∝ gK^(0.5 − VEXP):

| VEXP | pull to x 10.5: gumdrop / sprinkle / nebula / cocoa | spread | pull to the nearest pad edge, gumdrop (hard, 45°) | pull to the farthest pad edge, cocoa (hard, 45°) |
|---|---|---|---|---|
| 0 (fixed speed) | 0.83 / 1.00 / 1.09 / 1.26 | 52 % | 0.53 u | 1.62 u (of 1.8) |
| **0.2 (chosen)** | **0.92 / 1.03 / 1.09 / 1.19** | **29 %** | **0.59 u** | **1.53 u** |
| 0.35 | 1.00 / 1.06 / 1.09 / 1.14 | 14 % | 0.64 u | 1.46 u |
| 0.5 (same pull everywhere) | 1.09 / 1.09 / 1.09 / 1.09 | 0 % | — | — |

0.35 made the planets feel almost alike in the hand (blind adult still 69 % on Gumdrop); 0 made floaty pulls short
and twitchy and heavy pulls near the limit. With 0.2 every pad x range is reachable with a full pull on every planet,
difficulty and loop (≥ 2 u spare, unit test over 16 levels × 3 difficulties), the softest pull (`PULL_MIN` 0.3 u)
never gets past x ≈ 4 (the nearest pad edge is ≥ 5.0), and the nearest pad centre still needs ≥ 0.68 u of pull (≥ 2.2 × PULL_MIN).

**Zoom:** `vy = PUFF_VY · √gK`. Lift height `vy²/2g = PUFF_VY²/2G = 0.57 u` is the same on every planet, but the
hang time (`vy/g` ∝ 1/√gK) is 1.47 × longer on Gumdrop than on Cocoa (unit test) — floaty feels floaty.

**Flight time and preview:** dots are `PREVIEW_DT` = 0.06 s apart, count = `LEVELS.PREVIEW × DIFF.previewK × (1 − 0.08·loop)`.
Floaty flights take longer, so Gumdrop keeps more dots (28) than Cocoa (18) and the Nebula (13).

## 3. Motion and feel

| Key | Value | Why |
|---|---|---|
| `TILT`, `ROT_RATE` | 0.7, 7 /s | rot eases toward 0.7 × the velocity angle (superman pose, nose follows the arc, ≈ ±55° max); the eased step is < 0.05 rad per sub-step (unit test) |
| `SQUASH_W`, `SQUASH_Z` | 17 rad/s, 0.32 | `tinker.squash`: a damped spring (≈ 2.7 Hz, 2 visible wobbles). Release sets −0.35 (stretched long by the twang); touchdown sets `clamp(|vy|/SQUASH_V, 0.25, 1)` → heavy planets land with a bigger squash (unit test) |
| `SQUASH_V` | 12 u/s | impact speed for a full squash |
| `WOBBLE_W`, `WOBBLE_Z` | 11 rad/s, 0.18 | `dock.wobble`: the jelly pad's own spring, kicked to 0.6 × impact on a landing |
| `BUMP_E`, `CLOUDLET_R` | 0.7, 0.42 u | cloudlet = circle bounce off a moving circle: the normal component of the relative velocity is reversed × 0.7, Tinker is pushed out to `R_TINKER + r + 0.01`, then a `BONK_T` 0.5 s tumble (`BONK_SPIN` 11 rad/s, decaying `BONK_DRAG` 4 /s) |
| `LAND_KEEP`, `FRICTION` | 0.3, 5 u/s² | touchdown keeps 30 % of vx relative to the pad, then slides to a stop; Tinker rides the drifting pad |
| `PLOP_SQUASH`, `PLOP_RATE` | 0.75, 6 /s | after a plop the centre eases down to `FOOT·0.75` (sitting in the sugar sand) |

Suggested renderer use: `scaleY = 1 − 0.22·squash`, `scaleX = 1 + 0.15·squash` (negative = stretched), and the pad's
`scaleY = 1 − 0.12·wobble`. Both are 0 when nothing happens; both are optional extra fields.

## 4. CONFIG (everything else)

| Key | Value | Why |
|---|---|---|
| `STEP` | 1/120 s | fixed sub-step with accumulator; `alpha` = leftover fraction for render lerp |
| `G` | 9 u/s² | base gravity (Nebula); a bit lighter than Earth: 1.3–2.3 s flights read as "wheee… boing" |
| `VMAX`, `VEXP` | 14 u/s, 0.2 | full-pull speed at gK 1; scaling with gravity (§2) |
| `PULL_MAX` / `PULL_MIN` | 1.8 / 0.3 u | big visible band; a smaller pull cancels |
| `PULL_DOWN` / `PULL_FWD` | 1.4 / 0 u | Tinker stays ≥ sling.y − 1.4; can't be pulled in front of the fork |
| `PUFF_VY`, `PUFF_T` | 3.2 u/s (× √gK), 0.45 s | zoom only when vy ≤ PUFF_VY·√gK, then vy = that; a tap while still shooting up is ignored and not used up |
| `G_MIN`, `G_MAX`, `LOOP_G` | 0.5, 1.45, 0.12 | loops push gK away from 1 by 12 % per loop, never beyond a gentle 0.5–1.45 |
| `R_TINKER` + `R_GEM` | 0.45 + 0.35 u | generous pickup radius 0.8 u |
| `FOOT`, `LAND_PAD` | 0.45, 0.15 u | body centre → bottom; the edge of Tinker on the pad still counts |
| `HILL_X`, `HILL_TOP` | 4.6, 1.2 u | a weak fling that comes down on the gumdrop hill is a harmless flop (retry of the same shot) |
| `OUT_L` / `OUT_R`, `MAX_FLIGHT` | −1 / 17.5 u, 8 s | leaving the field sideways is a plop |
| `DOCK_TOP`, `DOCK_GLIDE` | 0.55 u, 0.9 s | pad top; the pad glides (smoothstep) to its next spot — no teleports |
| `LAND_T` / `PLOP_T` / `FLOP_T` | 1.2 / 1.2 / 0.8 s | outcome display times (treats pop up during the landing) |
| `SHELL_BOB` / `SHELL_BOB_T`, `GOLD_P` | 0.06 u / 2.2 s, 0.125 | shells hover gently; 1 in 8 is gold (worth 3) |
| `CLOUDLET_SPEED`, `CLOUDLET_Y` | 0.5–0.9 u/s, 2.5–5.5 u | slow drift with wrap; cloudlets climb to y ≥ 5.2 over the slingshot (x < 5.4) |
| `MIN_DOCK_DX` | 5 u | the pad never comes closer than 5 u to the sling |
| `SHELL_Y`, `SHELL_MIN_X`, `SHELL_GAP` | 1.0–6.8 u, 4.4 u, 0.9 u | shells in the calm band, off the hill/sling, spaced out |
| `ARC_ANG`, `ARC_APEX`, `ARC_WAIT` | 34°–64°, 6.5 u, 1 s | solution-arc angles, max apex, expected aim time |
| `LANDINGS_PER_LEVEL` | 6 | fallback; `DIFF.<d>.landings` is used |
| `HEART_EVERY` | 20 | fallback; `DIFF.<d>.heartEvery` is used |
| `POINTS` | fly 1, gold 3, land 2, bull +3, streak +1/step (max +4) | |
| `LOOP_CAP`, `LOOP_HW`, `LOOP_AMP`, `LOOP_PREVIEW`, `LOOP_PERIOD` | 3, 6 %, 15 %, 8 %, 6 % per loop | after planet 4: smaller, faster-drifting pads, fewer dots, Sprinkle Moon's pad drifts too, +1 cloudlet on cloudlet-free planets from loop 2 |

`DIFF`:

| | landings / planet | hearts | heart back every | pad width | bullseye | drift | preview | cloudlets |
|---|---|---|---|---|---|---|---|---|
| easy | 6 | 6 | 8 shells | ×1.4 | ×1.2 | ×0.5 | ×1.6 | one fewer (Cocoa 0, Nebula 1), slower (×0.8) |
| normal | 9 | 3 | 20 shells | ×1 | ×1 | ×1 | ×1 | ×1 |
| hard | 9 | 3 | 25 shells | ×0.85 | ×0.85 | ×1.25 | ×0.75 | +1 where cloudlets exist, ×1.2 speed |

`LEVELS` (`x` range of the pad centre incl. drift, `hw` half width, `amp`/`period` drift, cloudlets, preview dots):

| zone | name | g | x | hw | bull | drift | cloudlets | PREVIEW |
|---|---|---|---|---|---|---|---|---|
| sprinkle | Sprinkle Moon | 0.85 normal | 7.3–13.8 | 1.8 | 0.45 | parked | 0 | 34 |
| gumdrop | Gumdrop Planet | 0.6 floaty | 7.4–14.0 | 1.45 | 0.4 | 0.6 u / 7.5 s (slow: the flight is long) | 0 | 28 |
| cocoa | Cocoa Planet | 1.3 heavy | 7.8–14.3 | 1.3 | 0.35 | 0.85 / 5.5 s | 1 | 18 |
| nebula | Cotton-Candy Nebula | 1.0 normal | 8.3–14.5 | 1.2 | 0.32 | 0.95 / 5.2 s | 2 | 13 |

## 5. Shells on the current planet's arc

`_makeShells` picks an angle in `ARC_ANG` and a target ±0.35·hw around the pad's spot, solves the speed with
`solveSpeed(…, gK)` (current gravity), rejects arcs with apex > 6.5 u or > 97 % of full speed, traces the perfect shot
(released `ARC_WAIT` = 1 s from now, parked pad) and places 3–5 shells on it (jitter ≤ 0.12 u across the arc), then
verifies that the perfect shot takes them all and lands; then 1–2 bonus shells off the arc (a zoom or another angle).
Cloudlets: the first 32 tries reject arcs that pass within `R_TINKER + r + 0.15` of a cloudlet for a release 0.5 / 1 / 1.5 s
from now; tries 32–51 only check the expected 1 s release and also try flatter arcs (25°+) and the pad's ends (a
cloudlet parked right above the pad leaves no steep arc free). Result (`playtest.js reach`, 320 shots): 0 % fallback,
3.8–3.9 arc shells per shot, 100 % perfect, the solution bumps a cloudlet in 1 % (easy) / 7 % (hard) of cloudlet shots.
`world.solution = {pull, angle, T, landX, wait, size: 1}`.

## 6. Weather (screen px)

`setLevel(zone, {instant, g})` — `g` = gravity factor (defaults to the planet's table value; pass `levelUp.g` to follow
loops). Ambient fall/rise speeds × √gK, burst gravity × gK. Counts at 960×540 (× area factor):

| planet | ambient | motion |
|---|---|---|
| sprinkle | 14 twinkle `star` (sky) + 12 `sprinkle` + 3 `shell` | sprinkles fall 14–24 px/s·√gK with sway and a steady tumble spin |
| gumdrop | 18 `dust` + 10 `sparkle` + 3 `shell` | dust and sparkles RISE 7–16 px/s·√gK with a lazy sway (floaty) |
| cocoa | 16 `crumb` + 10 `star` + 3 `shell` | crumbs fall 38–58 px/s·√gK (≈ 2.8 × the sprinkles), spinning |
| nebula | `fluff` far 10 (16–24 px, 5–9 px/s, `sky`) / mid 7 (26–36 px, 11–17 px/s, `back`) / near 3 (40–52 px, 22–30 px/s, `front`, bottom 18 % of the sky only) + 8 `star` + 2 `shell` + a `comet` every 3–7 s | wisps drift right with a slow bob; comets streak 260–380 px/s at 12–28° below horizontal, `rot` along the velocity, ≈ 1.3 s |

Bursts (`burst(kind, x, y, n, opts)`):
- `plop` — n `dust` grains thrown up on gravity arcs (die where they come back to `y + 4`) + n/2 soft `puff`s along the ground.
- `fly` — n `sparkle`s with drag + one swelling `glow`.
- `land` — n `sprinkle`s popped up across `opts.width` px, tumbling, falling back with gravity; vanish at `y + opts.fall` (default 0.6 u). Floaty confetti hangs ≥ 15 % longer (unit test).
- `bump` — n `star`s spinning outward.
- `puff` — rocket zoom: 3 `flame` blobs (0.18–0.28 s, shrinking) + n smoke `puff`s, both blown **opposite to travel**. Pass Tinker's screen velocity as `opts.vx`, `opts.vy` (screen y down: `vy = −tinker.vy`); without it the exhaust goes down-left.
- unknown kinds (e.g. the old `grow`) are ignored.

Sprites: `p_sparkle p_star p_sprinkle p_crumb p_fluff p_puff p_flame p_dust p_glow p_gem p_comet` (= `particles/<name>.svg`).
`flame` and `puff` from the zoom are layer `back` (behind Tinker); bursts otherwise `front`. Cap 160 particles, ambient ≤ 120.

## 7. Bot and results

Gravity-aware: for angles 30°–70° (5° steps) it solves the speed with `solveSpeed(…, world.gravityK())` for the pad
position predicted at landing (3 iterations when the pad drifts; the first guess of the flight time is 1.6 s/√gK),
replays the shot with `predictShot` and re-aims once by the landing error. Score: land +100, bull +8, shell points ×6,
cloudlet bump −40, small angle/centre preferences. Error σ: angle (1 − skill)·28°, power (1 − skill)·46 %. Zoom when the
prediction says "short" and a zoom now would land (skill ≥ 0.3). Think 0.4–0.9 s, pull animated over 0.5 s.

`node tests/unit/run.js --stats` (6 seeds × 300 s, immortal; per-planet land rates sprinkle/gumdrop/cocoa/nebula):

| Bot | easy | normal | hard | shells/shot | s per planet (e / n / h) |
|---|---|---|---|---|---|
| skill 1 | 99.5 % | 98.6 % | 97.5 % | 4.6 | 25 / 33 / 38 |
| skill 0.85 | 91.1 % (95/94/92/85) | 85.3 % (94/91/83/74) | 78.6 % (86/86/68/71) | 3.5 | 28 / 39 / 49 |
| skill 0.6 | 66 % | 63 % | 55 % | 2.5 | 38 / 53 / 67 |

Casual kid model of the unit test (5–6 years, aims the visible preview at the pad, hand error 0.9 u): Sprinkle Moon on
Easy shot 1 75 %, shot 2 76 %, shot 3+ 84 %; kid time per planet on Easy: 51 / 52 / 56 / 75 s (land 77 / 78 / 65 / 51 %).
Harsher sim kid (`playtest.js first`, 12 % weak releases): finishes Sprinkle Moon on Easy in 95 % of games (median 59 s).
Adult model (`playtest.js humans`): 93 % (easy) / 87 % / 85 % landing, 30 / 42 / 47 s per planet.
Zoom is worth it: smart-zoom adult 94 / 86 / 77 % vs never zooming 90 / 79 / 67 %; spamming the zoom gains nothing.
Performance: 10 simulated minutes (bot 0.85 + world + weather + preview every other frame) ≈ 0.7 s in node.

## Changes after the playtest (2026-12-09)
From `docs/reports/playtest.md` (re-simulated before applying): `LEVELS[0].hw` 1.6 → 1.8, `DIFF.easy.hearts` 5 → 6,
`DIFF.easy.heartEvery` 12 → 8, `DIFF.easy.cloudletK` 0 → −1 (cloudlet count clamped at 0), `DIFF.normal.landings` 8 → 9.
Effect: a ~4-year-old on Easy loses on planet 1 in 3 % of games instead of 28 %; a 5–6-year-old on Easy reaches the Nebula
in 92 % of games instead of 48 %; an adult on Normal spends 44–61 s per planet instead of 40–53 s.
