# Hum's Cupcake Moons — mechanics

Owner: mechanics engineer. Code: `game/js/{rng,world,weather,bot}.js`. Tests: `node tests/unit/run.js` (48 tests, ≈ 3 s; `--stats` adds a bot sweep).
Sims (report-only, never edit `game/js`): `node tests/sim/moons.js` (growth timing + pacing per player), `tests/sim/run.js`,
`tests/sim/playtest.js`, `tests/sim/speedplay.js` (`--quick` = ¼ seeds).
All numbers live in `HCM.World.CONFIG`; this page explains them. Units: logical px (960×540 stage, y down), seconds, radians.

Internal names are kept from the fork (DESIGN §1): `pip` = **Hum** the bee, critter = moon mouse / Blip the alien / space chick,
burrow/hole = **crater**, `firefly` = **cupcake**, `gold` = **golden star cupcake**, `leaf` = **heart**, lily pad = Hum's **hive pod**,
`zone` = **moon biome**.

## 1. Simulation model
- `World.update(dt)` accumulates time and runs fixed sub-steps of **1/120 s** (`CONFIG.STEP`); `dt` above 0.5 s is clipped.
  `world.alpha` = leftover / STEP, for render interpolation between `hPrev → h` and `(px,py) → (x,y)`.
- No DOM, no `Date`, no `Math.random`: everything random comes from `HCM.RNG(seed)` (mulberry32). Same seed + same taps at the
  same times = the same game (tests compare whole event logs, with uneven frame times too). The weather is deterministic as well.
- **The hit is decided at tap time.** Hum's flight is only the visible consequence; taps are never blocked by it.
- The one rule for the child: a critter **holding a cupcake** (`'firefly'` or `'gold'`) → boop it; a critter **napping**
  (`'sleepy'`, closed eyes + nightcap + "z") → leave it alone (a tap answers `'wrong'`).
- The fork's gravity twist is gone: no `World.GRAVITY`, `gravityOf`, `upGravFactor`, `ballistic`, `world.gravity/g`,
  `TRICK_BONUS`/`trick`, `TOY_GRAV`, `UP_GRAV_K`, `GOLD_GRAV_K`, and the combo no longer multiplies (`MULT_AT` removed).

## 2. The twist: Hum slowly grows bigger
| size | `SIZES` (draw scale) | `mult` | Big Buzz `BUZZ_R` | twin chance `TWIN_P` | flight / cupcake up time × | wingbeat hover / fly |
|---|---|---|---|---|---|---|
| 1 | 1.0 | ×1 | — | — | 1.00 | 9.0 / 12.0 Hz |
| 2 | 1.1 | ×2 | — | — | 1.07 | 8.4 / 11.4 Hz |
| 3 | 1.2 | ×3 | 165 px | 0.35 | 1.14 | 7.8 / 10.8 Hz |
| 4 | 1.3 | ×4 | 205 px | 0.45 | 1.21 | 7.2 / 10.2 Hz |
| 5 | 1.4 | ×5 | 245 px | 0.55 | 1.28 | 6.6 / 9.6 Hz |

- `pip.size` starts at 1 each new game and is **kept across moons**. `pip.grow` counts toward the next size: a cupcake = 1, a golden
  one = `GOLD_GROW` 3, every Big Buzz catch = 1 (`BUZZ_GROWS`). At `world.growEvery` she grows one size (the rest carries over; a
  gold can finish a step); event `grow {size}`. At size 5 `grow = growEvery` (the meter stays full).
- **`world.growEvery` = 6 on Easy, 9 on Normal/Hard** (`DIFFICULTY.easy.growEvery`, `CONFIG.GROW_EVERY`). DESIGN §4b wrote 5; the sim
  (§7) showed 5 puts size 5 at 1.2 moons for every adult. `getState().growEvery` carries the live value — draw the meter from it.
- `pip.scale` follows `SIZES[size−1]` on a spring (ω 15 rad/s): ζ 0.6 when growing (settles in ≈ 0.4 s, overshoot ≈ 9 % of the
  0.1 step ≈ +0.01: a tiny "pop"), ζ 1 when shrinking (no bounce on a sad moment). `debugSetSize(n)` snaps it and emits nothing.
- **Multiplier = size**: a cupcake is 10 × size, a gold 50 × size. `world.mult`, `getState().mult` and each `boop.mult` = the size at the tap.
- **Big Buzz** (size ≥ 3): when a boop resolves, every *other* crater whose critter is awake with a cupcake (`rise`/`up`, h ≥ 0.25)
  and whose rim centre is within `BUZZ_R[size−1]` of the tapped rim centre is booped too. Order of events at the tap:
  `boop` (target, `buzz: false`) → `buzz {hole, x, y, r, n}` (x, y = the tapped **rim centre**; emitted at size ≥ 3 even when n = 0)
  → one `boop` per catch (`buzz: true`, same `mult`) → `grow` → `levelClear`. Each catch scores, counts toward the moon goal, the
  combo and the +1-heart count; caught critters do a happy bounce 0.08 s later and duck 0.32 s after that. **Nappers are never
  touched by a Big Buzz.** `world.buzzTargets(i)` lists what a buzz from crater i would catch now (the bot uses it).
- **Twins** (my addition, needed to make the Big Buzz real): from size 3, a cupcake pop brings a second cupcake holder (`pop.twin:
  true`, never gold) in a free crater within the current `BUZZ_R` with chance `TWIN_P[size−1]` — only while live < max up + 1 and
  while the "≤ maxStreak cupcake pops in a row" rule allows it (the twin counts in the streak). Without twins a 10-minute game saw
  0.2–2.5 Big Buzz catches; with them 40–90 for adults, 25 for a 5-year-old (§7).
- **Heavier:** flight time × `1 + SIZE_SLOW·(size−1)` (`SIZE_SLOW` 0.07 → ×1.28 at size 5); cupcake holders placed while she is
  bigger stay up × the same factor (nappers keep theirs), so a heavier, slower Hum is never unfair.
- **Shrink:** booping a napper → −1 heart, combo 0, size −1 (min 1), `grow = 0` — on **Easy** the meter is kept
  (`DIFFICULTY.easy.shrinkKeepsGrow`, playtest §7b: a lost size, not lost progress); event `shrink {size}` (only when the size
  changed). Misses never shrink her.

## 3. Hum's flight (physically believable bee flight)
A flight (`World.flight(x0, y0, vx0, vy0, x1, y1, T, {bulge})`, read with `World.flightAt(f, t)` → `{x, y, vx, vy}`) is

  P(t) = Hermite(P0, P1, M0, M1)(σ) − (0, B·b(σ)),  σ = σ(u), u = t/T

- **Cubic Hermite** from her current anchor P0 to the target P1. **End tangent** M1 = (`END_FWD`·Δx, `END_DOWN`·L) = (0.35·Δx, 0.55·L),
  L = chord length: she settles down-and-forward onto the head.
- **Swoop**: b(σ) = σ²(1−σ)³ / 0.03456 (peak 1 at σ = 0.4, zero value *and* slope at both ends, so it never changes the start or end
  velocity). B = clamp(0.22·dist, 18, 70) px for a hop, clamp(0.35·dist, 26, 90) for the lazy return: up first, then drop in.
- **Time warp** σ(u) = the quintic with σ(0)=0, σ(1)=1, σ'(0)=a0, σ'(1)=σ''(0)=σ''(1)=0:
  σ = 10u³−15u⁴+6u⁵ + a0·(u−6u³+8u⁴−3u⁵), σ' = (1−u)²·(a0 + 2a0·u + (30−15a0)·u²) ≥ 0 for a0 ≤ 2 (monotonic up to 2.5).
  a0 = 0 is exactly **smootherstep** (a start from rest).
- **C1 on retarget**: the start tangent is M0 = v0·T/a0 with a0 = clamp(|v0|·T / (1.6·L), 0.25, 2) (0 when v0 = 0). Then the start
  velocity M0·a0/T = **v0 exactly** — a tap mid-flight bends the path with no snap. `START_TAN_K` 1.6 keeps re-aim turns round (start
  acceleration ∝ v0²/(K·L): a 1 000 px/s reversal needs ≈ 22 000 px/s² for a few frames instead of 68 000 with K = 1).
- She arrives at **zero speed exactly on the head point** (bx, by − 112s) at t = T; velocity is the analytic derivative.
- **Stays on stage:** planned paths keep the anchor below `SKY_Y` 112: first the end dip is softened (M1y halved), then the swoop B is
  lowered to fit, then an upward re-aim brakes harder (a0 up to `START_A_HARD` 2.4; v0 untouched). Measured over long bot games:
  y ∈ [≥ 108, ≤ 400] (a full-speed re-aim may carry her a little past the target before she comes back).
- **Times** (size 1; × `slowOf(size)`): hop T = clamp(0.32 + 0.0006·dist, 0.32, 0.60) → 0.35–0.54 s from the pod; return
  T = clamp(0.48 + 0.0007·dist, 0.50, 0.80) → 0.52–0.74 s (slower, higher swoop). Peak speed 630–2 160 px/s (smootherstep ≈ 1.9× mean).
- **Bank** `tilt` (clockwise +) eases (rate 9/s) toward clamp(vx·0.00055, ±0.35); the dizzy wobble adds 0.3·sin(2π·3t) inside the
  same ±0.35 clamp. `face` = sign of Δx at take-off.
- **Settle**: `squash` = 1 on every landing (`pipLand` on a head, `pipHome` at the pod), decays e^(−9t).
- **Munch** `BOOP_T` 0.22 s on the head (riding its happy bounce), then the lazy return. A booped critter waits ≥ flight T + 0.15 s.
- **Hover** (home / boop / dizzy, i.e. not flying): anchor = base point + e·(drift, bob), bob 3·sin(2π·1.9t) px, drift
  2.2·(sin(2π·0.37t) + 0.35·sin(2π·0.85t + 1.1))/1.35 px, t = world time (deterministic). The envelope e rises 1 − e^(−5t) after
  each landing (so landings are exact, nothing snaps) and is 0 during flights. Hovering at home she is within ≈ 5 px of (480, 146).
- **Wings** `flap` = phase in [0, 2π), advanced by 2π·f·dt, f = 9 Hz hovering / 12 Hz flying − 0.6 Hz per size step.
- Dizzy (napper boop: 0.6 s, taps `'busy'` for 0.35 s; mash nap: 1.5 s) works as in the fork: from a head she flies home dazed.

## 4. CONFIG (rules)
| key | value | why |
|---|---|---|
| `POINTS`, `GOLD_X` | 10, ×5 | then × size |
| `LEVEL_GOAL`, `LEVEL_GOAL_STEP`, `LEVEL_GOAL_MAX` | 15, 3, 30 | moon goal = min(30, 15 + 3·level) → 15, 18, 21, 24, 27, 30… (gold 1, each Big Buzz catch 1); playtest §7a: later moons flew by |
| `CLEAR_BONUS` | 50 | |
| `START_LEAVES`/`MAX_LEAVES`/`LEAF_EVERY` | 5 / 5 / 12 | +1 heart every 12 cupcakes (a multi-catch crossing 12 pays once) |
| `GOLD_P`, `GOLD_AFTER`, `GOLD_UP_K` | 0.10, 3, 0.90 | gold from the 4th pop of a moon, a little shorter up |
| `FAIR_T`, `FAIR_HURRY` | 1.7 s, 0.35 s | a cupcake holder is visible at least every ≈ 2 s |
| `MAX_FIREFLY_STREAK` | 2 (Easy 4, playtest §7c) | nappers stay in the mix |
| `MASH_N/WINDOW/NAP` | 3 / 1 s / 1.5 s | three empty taps in a second → a short nap, no heart |
| `HIT_MIN_H` | 0.25 | tappable once a quarter up |
| growth | `GROW_EVERY` 9 (Easy 6), `GOLD_GROW` 3, `BUZZ_GROWS` true | §2, §7 |
| Big Buzz | `BUZZ_R` [0,0,165,205,245], `TWIN_P` [0,0,.35,.45,.55] | §2 |
| `SIZE_SLOW` | 0.07 | ×1.28 at size 5: visibly heavier, not sluggish |
| `HOME` | (480, 146) | anchor = bottom of Hum's body over the hive pod |

Difficulty presets (`CONFIG.DIFFICULTY`, as in the fork + `growEvery`; Easy also `maxStreak` 4, `shrinkKeepsGrow`): Easy up 2.8 s, spawn 3.0 s, max up [2,3,3,3], misses free,
P(cupcake) 0.75; Normal 1.9 s / 1.8 s / [3,3,4,4] / misses cost / 0.6; Hard 1.35 s / 1.3 s / [3,4,4,5] / misses cost / 0.5.
Pace: × (1 + 0.08·zone)·(1 + 0.15·min(loop, 4)); up ≥ 0.8 s, spawn ≥ 0.4 s.

## 5. Spawning rules
Unchanged from the fork: never into an occupied crater or the one just vacated (if another is free), ≤ max up (+1 for a fairness
pop or a twin), first pop of every moon holds a plain cupcake, fairness pop after 1.7 s without a holder, ≥ 0.22 s after a crater
empties. Plus twins (§2). Critter motion: rise spring ζ 0.63 / ω 34 rad/s (peak ≈ 1.08 at ≈ 0.11 s, normal speed on every moon),
sink 0.2 s cosine, booped happy bounce +0.07·sin(πu) over 0.25 s, wow hold 0.4 s.

## 6. Bot (`HCM.Bot`)
Reaction lerp(1.1, 0.25, skill) × U(0.8, 1.3) s (gold × 0.8), focus 0.75 + 0.25·skill, napper mistake 0.18·(1−skill)^1.5 + 0.004,
one finger (gap 0.5 − 0.38·skill s). Among the critters it is ready to tap: **gold first**, then (size ≥ 3) the one with the most
`buzzTargets`, then the one noticed first.

## 7. Playtest numbers (2026-12-29, `node tests/sim/moons.js`, N = 160 games per row, 600 s cap, full games from moon 1)
"size 3 @" = moon progress when she reaches it (1.5 = halfway through moon 2), p50.

| diff | player | moon 1 cleared | moons p50 | size 3 @ / reached | size 5 @ / reached | Big Buzz catches/game |
|---|---|---|---|---|---|---|
| easy | kid3 | 81 % | 1 | 1.2 / 31 % | 2.8 / 4 % | 0.6 |
| easy | kid4 | 97 % | 2 | 1.2 / 67 % | 2.4 / 26 % | 2.9 |
| easy | kid5 | 100 % | 9 | 0.8 / 97 % | 2.1 / 90 % | 25 |
| easy | parent | 100 % | 18 | 0.7 / 100 % | 1.5 / 100 % | 63 |
| normal | kid5 | 63 % | 1 | 1.3 / 13 % | – | 0.1 |
| normal | parent | 99 % | 12 | 1.1 / 97 % | 2.4 / 93 % | 39 |
| normal | bot 0.5 | 100 % | 20 | 1.1 / 100 % | 2.7 / 99 % | 62 |
| normal | bot 0.8 | 100 % | 23 | 1.1 / 100 % | 2.2 / 100 % | 86 |
| hard | parent | 94 % | 4 | 1.2 / 87 % | 2.4 / 70 % | 19 |

Moon 1 on Easy only (`run.js`, stop at the clear, N = 1000/4): kid3 81 % (p50 73 s), **kid4 98–99 % (p50 59 s)**, kid5 100 % (49 s) —
the same as the fork: the new flights do not slow the kids down (they are visual; a faster-flight variant changed nothing).

Growth tuning (same sweep, decent player = parent / bot 0.5 on Normal): `GROW_EVERY` 5 → size 3 @ 0.7, size 5 @ 1.2 (too fast);
7 → 0.9 / 1.7; 9 → **1.1 / 2.4–2.7**; 10 → 1.2 / 2.5–3.3 but kid5 reaches size 5 in < 50 %. Easy uses 6 so a 4-year-old sees her
grow to size 3 in two thirds of games (kid4 with 9: 30 %). Twins raised Hard's difficulty a little (parent on Hard: survival p50
218 → 152 s); Easy/Normal survival unchanged. Determinism, NaN and stuck checks (`speedplay.js --only=determinism`): all clean.

### 7b. After the playtest changes (goal ramp, Easy keeps the meter, Easy streak 4) — `moons.js --quick`, N = 40
| diff | player | moon 1 cleared | moons p50 | survival p50 s | size 3 @ / reached | size 5 @ / reached | Big Buzz catches/game |
|---|---|---|---|---|---|---|---|
| easy | kid3 | 85 % | 1 | 143 | 0.9 / 68 % | 2.2 / 18 % | 3.6 |
| easy | kid4 | 100 % | 3 | 192 | 0.9 / 85 % | 2.1 / 60 % | 12 |
| easy | kid5 | 100 % | 9 | 600 | 0.8 / 100 % | 1.8 / 100 % | 53 |
| easy | parent | 100 % | 11 | 600 | 0.7 / 100 % | 1.4 / 100 % | 71 |
| normal | parent | 100 % | 8 | 421 | 1.1 / 95 % | 2.2 / 90 % | 47 |
| normal | bot 0.5 | 100 % | 11 | 600 | 1.1 / 100 % | 2.6 / 98 % | 64 |
| hard | parent | 95 % | 5 | 231 | 1.2 / 88 % | 2.2 / 73 % | 27 |

Young kids now keep growing (kid4 reaches size 3 in 85 % of games, size 5 in 60 %), moons last longer later on, Normal/Hard growth
timing is unchanged (size 3 ≈ end of moon 1, size 5 ≈ moon 3 for a casual adult).

## 8. Weather (`HCM.Weather`) — low-gravity space
`new Weather({width, height, seed})`, `setLevel(zone, {instant})` (crossfade: old fade out 1.0 s, new fade in 0.9 s), `update(dt)`,
`burst(kind, x, y)`; ≤ 60 particles (`CAP`), ≤ 12 rings. `Weather.SPRITES[zone]`: meadow `stardust, star_tw, shooting`; crystal
`pebble, crystal_bit, sparkle`; comet `snowflake, ice_glint`; jelly `bubble, spore, glow`; bursts add `sparkle, star_tw, crumb`.
- **meadow**: 18 stardust on Ornstein–Uhlenbeck velocities (τ 2 s, σ 6 px/s; soft walls), twinkling 0.25 + 0.65·|sin|³; 6 `star_tw`
  in y < 200; every 3–7 s one `shooting` star at 380–560 px/s on a straight shallow line in y < 260, `rot = atan2(vy, vx)` (head right),
  fades in 0.12 of its life and out over the last 45 %.
- **crystal**: 6 pebbles + 4 crystal bits: vy relaxes to a 4–9 px/s terminal fall (τ 2 s), OU sideways drift, constant spin
  0.4–1.2 rad/s; 6 `sparkle` glints on the crystals (x < 120, x > 840, or the spire band y 150–290): 0.12 s rise, 0.25 s fade, re-placed.
- **comet**: 22 snowflakes in 3 depth layers (size 9/13/18 px, fall 10/16/24 px/s, alpha .55/.75/.95, far two layers `back`),
  pendulum flutter θ = A·sin(ωt + φ) (A 0.4–0.8, ω 1.2–2.0 rad/s): x = cx + R·sinθ, y = cy − R·(1 − cosθ) (lifts at the swing ends);
  6 `ice_glint` (alpha 0.15 + 0.85·s⁴).
- **jelly**: 7 bubbles rise 22–38 px/s with a sideways wobble and a 5 % breathing size, pop at y 70–230 (swell + fade 0.12 s, 4
  tiny sparkles) and restart below; 8 spores rise 10–18 px/s on sine paths; 6 `glow` dots on Lissajous loops with blinks.
- **bursts**: `'sparkle'` 8 / `'gold'` 12 radial sparks (drag e^(−4t), pull 120 px/s²); **`'crumbs'`** 6–8 `crumb`s thrown up-and-out at
  150–260 px/s, g 600 px/s² with light drag (0.6/s), spin 5–11 rad/s, solid then fading over the last 0.25 s of a 0.6–0.8 s life;
  `'ripple'` two easing rings (r = R·(1 − e^(−3t)), R 36 and 22). A full cap evicts the oldest burst particle, then a dying one, then
  an ambient one.

## 9. Contract notes for the renderer (vs DESIGN §5)
- `getState()`: top-level `size`, `grow`, `growEvery` (**6 on Easy, 9 otherwise**, not 5), `mult`, `levelGoal` (15 + 3·level, max 30); `pip.size/grow/scale/flap`; no `gravity`/`g`.
- `stats`: `buzzes` (= number of Big Buzz catches), `maxSize`, plus `levelTimes` and `sizeTimes` (time each size was first reached).
- Events: `boop {…, buzz}`; `buzz {hole, x, y, r, n}` with (x, y) = rim centre of the tapped crater, emitted for every boop at size ≥ 3
  (n may be 0); `grow {size}`; `shrink {size}` (only when the size changed); `pop {…, twin}`; `levelUp {level, zone, loop, name}`
  (no gravity fields); `pipLaunch {x, y, tx, ty, kind: 'hop'|'return'}`; no `trick`.
- `pop` carries the critter's type as `critterType` (the event's own `type` is `'pop'`).
- New helpers: `World.flight`, `World.flightAt`, `World.warp`, `World.hopT/returnT(x0, y0, x1, y1, size)`, `World.slowOf(size)`,
  `World.scaleOf(size)`, `world.buzzTargets(i)`, `world.headPoint(i, h)`, `world.growEvery`.
- Weather: no `gravity` option; ring burst at the pod (480, 150).
