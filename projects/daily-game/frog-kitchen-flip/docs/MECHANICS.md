# Mochi's Snowy Kitchen — Mechanics

Code: `game/js/world.js` (`MK.World`, `MK.World.CONFIG`), `game/js/weather.js` (`MK.Weather`), `game/js/bot.js` (`MK.Bot`).
Contract: `docs/DESIGN.md` §2 and §5. Tests: `node tests/unit/run.js` (33 tests, about 8 s, including 10 simulated minutes of bot play + weather in about 0.35 s). Supply check: `node tests/sim/supply-check.js` (0.5 s). Kids on Level 1: `node tests/sim/ch1-kids.js` (300 seeds, 35 s). Jar sims: `node tests/sim/lantern.js`. Pacing sims: `node tests/sim/run.js`.

Forked from Smidge's Castle Flip (`../dragon-castle-flip/`, itself from Ollie's Arctic Flip and Bolt's Rooftop Flip). Flip physics, generator, fairness rules, rescue, the tuned Easy preset, the combo meter with its decay timer and the supply rule are kept unchanged. New here: **snowflakes** that swirl and spin (§2) instead of the firefly figure-eight, the kitchen's **light per time of day** (§6) and **falling snow / flour / steam** weather (§8).

Internal names are kept so the integration layer changes little: `leaves[]` = snowflakes, `vent`/`sign` = countertop / under-shelf props, `drone` = Puffy the steam cloud, `roofs[]`/`rails[]` = countertop / shelf spans, gaps = the sink (floor) / gaps between shelves (ceiling), zones `dawn/noon/sunset/night` = Breakfast, Baking Time, Teatime, Midnight Snack (levels 1–4), `hero.lamp` = the headlamp on Mochi's bobble hat, "lantern" (code: `combo`, `meter`, `comboT`, `_stepLantern`) = the **snow jar**, `lamps[]` = under-shelf lights.

All three modules are classic scripts on `window.MK`. They are headless (no DOM or canvas) and deterministic: the same seed and the same `flip()` calls at the same simulated times give the same game at any frame rate. The world runs fixed sub-steps of 1/120 s. Everything that moves stores `prev*` at the start of each step, and the renderer lerps with `world.alpha`.

Units are px (logical, y down) and s. CONFIG lengths are in **units** (`layout.unit`, which is 100 at 960×540). Speeds and accelerations are given for unit = 100 and multiplied by `u = unit/100`, so the game plays the same on every screen.

## 1. Rules (what the player sees)
- Mochi the tree frog runs at a fixed screen x (`layout.heroX`) while the kitchen scrolls from right to left. **One tap flips gravity**: she springs off, arcs across and lands on the other surface with a soft "plap".
- There are two surfaces: the countertop (`roofs[]`, line `floorY`) and the underside of the long shelf (`rails[]`, `ceilY`). A gap is the space between two spans (the sink below, a gap between shelves above). Countertop props (`vent`: mixing bowls, sleepy teapot) stand on the counter; under-shelf props (`sign`: pot rack, teacup mouse) hang from the shelf.
- Bumping a prop costs one heart. The prop squashes (`hit`), and then Mochi gets 1.5 s of blinking safety.
- Falling into a gap (leaving the kitchen band by 1.3 u) also costs one heart. Puffy the steam cloud (`drone`) swoops in, carries Mochi to the next safe stretch, and then she gets 1.5 s of safety.
- **Snowflakes and the snow jar** (§7): every snowflake counts, +10 × mult. Every 4 snowflakes in a streak add a scoop to the jar: ×2 … ×6. Each catch refills the melt timer (8 / 5 / 4.5 s on Easy / Normal / Hard); when it runs out the top scoop melts (**one tier down**). A bump or a fall **resets** the streak on Normal and Hard and **halves** it on Easy.
- About every 60–80 s there is a pantry door: bonus 500 × (zone + 1) × (loop + 1), +1 heart, and the next time of day starts without a stop. After Midnight Snack the next day starts at Breakfast, 8 % faster.
- No hearts left → `gameOver`, and the scroll eases to a stop over 0.6 s.

## 2. Motion model
| What | Model | Numbers at unit 100 |
|---|---|---|
| Scroll | `speed` eases (rate 0.6/s) toward `speedTarget(x)` = zone speed × difficulty × loop factor × (1 + 0.10·progress) | Easy dawn 2.34 → 2.57 u/s; Normal 3.0 → night 4.29 u/s |
| Gravity | constant pull `g = 2200·u` px/s² toward the current surface (`grav` ±1) | — |
| Flip | `grav = −grav`, `vy = grav·kick` (140·u px/s): Mochi springs off, so there is no dead float | crosses the 2.06 u between the standing lines in **0.374 s** (`flightTime()`), contact speed ≈ 962 px/s |
| Turn-over | `flipT` goes 0 ↔ 1 with a smoothstep over 95 % of the flight | — |
| Landing | crossing the standing line while supported: `vy = 0`, `squash = 0.7·speed/1000` (0.2–0.7), decays at 8/s | full flip squash ≈ 0.67 |
| Support | supported while either foot (x ± 0.18 u) is over a span. Cracks narrower than 0.36 u are run over; a sag of up to 0.12 u still catches on the far edge | — |
| Coyote / buffer | a flip is still allowed 0.12 s after running off an edge; a tap in the air is kept for 0.18 s and fires on landing | — |
| Bump | box (0.5 u) against the prop's hit box (80 % × 88 % of the drawn size × `hitK`). No knock-back, so a bump can never push Mochi into a gap | — |
| **Snowflake swirl** | with `a = ω·t + phase` (t = world time): `x = baseX + ax·(sin a + 0.25·sin(3.1·a)) + wx·sin(dw1·t + dph1)`, `y = baseY + ay·(sin(0.5·ω·t + ph2) + 0.2·cos 2a) + wy·sin(dw2·t + dph2)`; `ax` 0.10–0.13 u, `ay` 0.085–0.105 u, ω 1.1–1.7 rad/s, `wx = wy = 0.015 u`, drift 0.45–0.8 rad/s | drift box ±0.178 × ±0.141 u (`hoverBox()`); peak speed ≈ 0.40 u/s sideways, 0.17 u/s vertically (≤ 0.34 px per step); one sway every 3.7–5.7 s, one sink-and-lift every 7.4–11.4 s |
| **Snowflake spin** | rate `w·(1 + 0.6·cos²a)`, `w` = ±(0.5–1.2) rad/s per flake (direction random), integrated in closed form: `rot = rot0 + w·(t + 0.6·(t/2 + sin 2a/(4ω)))`. **`rot` is continuous and unwrapped** (it grows past 2π) | 0.5–1.9 rad/s, ≤ 0.016 rad per step, never stops or reverses |
| `face`, `blink` | `face = +1` always (a snowflake is symmetric). `blink = 0.45 + 0.55·b²`, b = ½ + ½·sin(2πt/period + bph), period 1.4–2.2 s | blink 0.45..1 |
| **Snowflake caught** | spirals into Mochi's hit centre over **0.35 s**: radius `r0·(1 − e)` and angle `a0 ± 2π·e`, with one shared `e = smoothstep(t/0.35)`. It also whirls at 14 rad/s (continuing from its current `rot`), `blink = 1` (a bright flash), then goes to `gone` | ≤ 10 px per step relative to Mochi, one full turn |
| Puffy rescue | `in` 0.45 s: a smoothstep swoop from the upper left while Mochi's fall is damped (18/s). `carry` ≥ 0.9 s: smootherstep in y to the target surface. Drop: grounded, `invuln` 1.5 s, `rescue` event. `out` 0.6 s: accelerates away ahead | Puffy < 12 px per step, Mochi < 8 px per step |
| Headlamp | `hero.lamp = (x + 0.267u, y − 0.100u·cos(π·flipT))` = the lens point (100, 50) of the 128 px sprite drawn 0.95 u, feet line on the surface; `prevX`/`prevY` for the lerp (§6) | — |
| Game over | `speed = v0·(1 − t/0.6)²` | — |

**Why this swirl.** A real snowflake indoors does not fly loops like a firefly: it rides the warm air, sliding side to side like a falling leaf, sinking a little and being lifted again. So the main term is a sideways **pendulum sway** (`sin a`). The `0.2·cos 2a` term makes it **dip at mid-swing and lift at the swing ends**, exactly the arc a falling leaf or paper traces. A quick **flutter** (`0.25·sin 3.1a`, a non-integer ratio so the wobble never repeats in lock-step) gives it the light, airy jitter of a crystal. The slow `sin(0.5ωt + ph2)` term **sinks and lifts the whole loop** over 7–11 s, so the flake drifts without ever landing; `ph2` is random over the full circle so a line of flakes never bobs together, and the two incommensurate slow drift sines keep every loop a little different. The **spin** is slow and steady (a crystal turning in the air), a little faster while the flake slides fastest; integrating `cos²` in closed form keeps `rot` a pure function of time. All terms are pure functions of world time: continuous (no integration error), deterministic and identical at any frame rate. The motion stays small (≤ 0.18 u, under half the 0.42 u sprite) and slow (≤ 0.4 u/s) so a 3–6-year-old can aim at "where the snowflake is".

## 3. CONFIG (top of world.js; every value carries its unit and reason)
| Key | Value | Unit | Why |
|---|---|---|---|
| step / maxFrame | 1/120 / 0.25 | s | crisp landings; a hidden tab doesn't fast-forward |
| standOff / heroBox / foot / stepUp | 0.42 / 0.50 / 0.18 / 0.12 | unit | body geometry (sprite feet line on the surface) |
| lampDx / lampDy | +0.267 / −0.100 | unit | headlamp lens point (100, 50) in the 128 px sprite drawn at 0.95 u |
| g / kick / maxVy | 2200 / 140 / 1500 | px/s², px/s (×u) | a 0.374 s flight: snappy, but the arc stays visible |
| turnK | 0.95 | × flight | she is upside-down just before she lands |
| coyote / buffer | 0.12 / 0.18 | s | kid-friendly input (DESIGN) |
| fallOut | 1.3 | unit | out of the kitchen band = fall (capped on screen) |
| squash* / knockDecay / stride | 1000, 0.2, 0.7, 8 / 5 / 1.1 | — | a cartoon plap that is gone in 0.3 s; run cycle |
| speedRamp / speedEase / loopSpeed / loopSpeedCap | 0.10 / 0.6 / 0.08 / 1.4 | — | +10 % across a level; each day 8 % faster, at most +40 % |
| invuln / overStop | 1.5 / 0.6 | s | blink after a hit; stop at game over |
| droneIn / carry / droneOut / hang / catchDamp / rescueAhead | 0.45 / 0.9 / 0.6 / 0.72 / 18 / 1.6 | s, unit, 1/s | Puffy's rescue |
| leafPoints / finishBonus / heartReward | 10 / 500 / 1 | pts, pts, hearts | REQUIREMENT |
| combo.every / combo.max | 4 / 6 | snowflakes, × | the jar: +1 scoop per 4 snowflakes, ×6 at 20 in a row |
| combo.window | easy 8 / normal 5 / hard 4.5 | s | melt timer; refilled by every catch, melts one scoop at 0 |
| leaf.r | 0.22 | unit | catch circle (× catchK); the sprite is drawn 0.42 u |
| **leaf.ax / ay / omega** | 0.10–0.13 / 0.085–0.105 / 1.1–1.7 | unit, unit, rad/s | sway width, sink-and-lift height (DESIGN ≈ 0.12 × 0.10 u), sway speed |
| **leaf.flutter / flutterK** | 0.25 / 3.1 | × ax, × ω | the airy flutter on top of the sway |
| **leaf.dip / sinkK** | 0.2 / 0.5 | × ay, × ω | pendulum dip at mid-swing; the slow sink-and-lift at half the sway rate |
| **leaf.wx / wy / driftW** | 0.015 / 0.015 / 0.45–0.8 | unit, unit, rad/s | slow drift wobble (8–14 s periods): no two loops alike |
| **leaf.spinW / spinGain** | 0.5–1.2 (± per flake) / 0.6 | rad/s, × | slow continuous spin, up to +60 % mid-swing |
| **leaf.blink / blinkMin** | 1.4–2.2 / 0.45 | s, — | twinkle period; never dark |
| leaf.caughtT / turns / spin | 0.35 / 1.0 / 14 | s, turns, rad/s | the caught spiral (`spin` = the whirl while caught) |
| leaf.spacing / minGap / obClear | 0.58 / 0.45 / 0.15 | unit | lines; no overlaps; the **whole drift box** (`hoverBox()` = ±(ax_max·1.25 + wx) × ±(ay_max·1.2 + wy) = ±0.178 × ±0.141 u) + r + 0.15 u stays clear of props |
| light.min / **lampsBelow** / viewEase | 0.45 / **0.85** / 1.2 | —, —, 1/s | never below 45 % light; shelf lights below 85 % (§6); `lightView` settles in ≈ 2.5 s |
| light.seeExtra / beamMin | 0.8 / 3.2 | unit | visibility rule (§6) |
| light.lampEvery / lampDoorClear | 3.5–5.0 / 1.0 | unit | under-shelf lights, never right on a pantry door |
| gen.* | ahead 2.5 scr, behind 1 scr, margin 0.8 u, sameGap 1.2 u, finishClear 2.5 u, breather 1.2 s, arcLead 0.45 u, maxGapUnit 2.2 u, patternEvery 7 u, supply 0.5 × window, supplyFrom 0.6 | — | fairness (§4) and the supply rule (§7) |
| obstacles | vent 0.80×0.62 and 0.50×0.78; sign 0.80×0.66 and 0.55×0.70 | unit | DESIGN §4.1 drawn sizes |
| obHitW / obHitH | 0.8 / 0.88 | × | rounded corners and chains never "hit" |

### Difficulty (`CONFIG.difficulty`)
| | speed | hearts | reaction | gaps | gapShare | extra calm | catchK | hitK | comboKeep | safeStart | leafK | away |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| easy | ×0.78 | 5 | 1.8 s | 0.8–1.4 u | 30 % | 0.8–2.0 s | ×1.35 | ×0.6 | 0.5 (halves) | 3 s | 0.5 | 0.5 |
| normal | ×1.0 | 3 | 0.95 s | 0.8–1.9 u | 45 % | 0.2–1.1 s | ×1 | ×1 | 0 (resets) | 2 s | 0.3 | 0.8 |
| hard | ×1.15 | 3 | 0.7 s | 1.0–2.2 u | 50 % | 0.05–0.8 s | ×1 | ×1.05 | 0 (resets) | 2 s | 0.3 | 0.8 |

Gaps widen by +0.1 u per loop, capped at 2.2 u. Easy is Rooftop Flip's playtested 4–6-year-old preset. The game starts on Easy by default (main.js).

### Times of day (`CONFIG.zones`, zone = level % 4)
| zone | level | speed (u/s, ×1.1 by the door) | seconds | alt | gapK | extraK | arc | line | light from → to |
|---|---|---|---|---|---|---|---|---|---|
| dawn | 1 Breakfast | 3.0 | 62 | 0.55 | 1.0 | 1.5 | 0.45 | 0.8 | 1.00 → 0.96 |
| noon | 2 Baking Time | 3.3 | 68 | 0.6 | 1.0 | 1.1 | 0.5 | 0.8 | 1.00 → 1.00 |
| sunset | 3 Teatime | 3.6 | 72 | 0.65 | 1.1 | 1.0 | 0.55 | 0.75 | 0.80 → 0.70 |
| night | 4 Midnight Snack | 3.9 | 76 | 0.65 | 1.15 | 0.95 | 0.6 | 0.75 | 0.62 → 0.52 |

Speeds, geometry and the Easy preset are the scaffold's tuned values (unchanged). Only the light values changed (DESIGN §5.1.2). `levelLen` (units) = seconds × the level's mean speed, so a level takes the same time on every difficulty. `alt` is the chance that the next hazard is on the other surface, which forces a flip.

## 4. Track generator and fairness (`_placeNext`, `_decorate`) — unchanged from the scaffold
The track is built one hazard at a time (gap, countertop prop or under-shelf prop), always 2.5 screens ahead of the camera, and culled 1 screen behind. Each hazard on side A over `[x0, x1]` takes the smallest `x0` that meets every rule below, plus a random calm of `extra × extraK × S`. Here `S` is the upper bound of the real speed, `F = S·flightTime()` and `R = reaction·S`.
1. `x0 ≥ lastEnd[A] + 1.2 u`: solid surface between two hazards on one side.
2. `x0 ≥ lastEnd[B] + F + m`: **the other surface is clear from `x0 − F − m` to `x1 + m`**.
3. `x0 ≥ lastStart[B] + F + R`: **two forced flips are at least a reaction time plus a flight apart**.
4. Start of a run (and after `gotoLevel`): no hazard before `safeStart·S + F`.
5. A pantry door has both surfaces clear ±2.5 u, followed by 1.2 s of calm.

So at every x at least one surface is solid and free of props.

Snowflakes are placed using only the final track (own RNG stream `leafRng`, so snowflake tuning never changes a seed's hazards):
- **Arc**: 4 snowflakes on the exact flight path of the flip this hazard forces.
- **Line**: 3–5 snowflakes, 0.58 u apart, on a surface that is safe across the whole line.
- **Cluster**: a triangle of 3.
- **Supply rule**: a pattern at least every `gen.supply` × window of travel (§7).

Each pattern is one snowflake tint, cycling ice-blue → lilac → mint (`kind` 0..2). A snowflake's **whole drift box** (±0.178 × ±0.141 u around its base) plus r + 0.15 u stays clear of every prop (`_leafOk`, box-to-box distance). The run starts with a line of 3 snowflakes on the counter 2.6 u ahead.

Tests: the fairness test checks every rule plus the drift-box envelope (corners and edges) against every prop on 27 long tracks; a second test follows every flying snowflake during 150 s of bot play × 3 difficulties × 2 seeds with two resizes (≈ 96,000 snowflake/obstacle checks): the closest a snowflake's centre ever came to a prop was 0.451 u (the guarantee is r + obClear = 0.37 u).

## 5. The bot (`MK.Bot`) — unchanged
- Standing on side A, it reads `hazardAhead(A, x − 0.18u, …)` and flips when the hazard is within `flightDist + lead − speed·τ`, where `lead = (0.4 + 0.5·(1 − skill))` u. `τ ~ N(0, (1 − skill)·0.15 s)` is drawn per hazard. With chance 0.3·(1 − skill) it has an attention lapse.
- It never flips into trouble: the landing stretch must be clear, otherwise it waits. It does a coyote save if it ran off an edge.
- At skill ≥ 0.6 it makes optional flips when the other surface holds ≥ 2 more snowflakes than its own side over the next 2.5 u and stays hazard-free. **Jar-aware**: when the jar is filled and `comboT < 0.4·comboWindow`, one more snowflake over there is enough (`stats.eager`).
- It counts snowflakes by `baseX`/`baseY`, so the new swirl needs no change (the bot tests pass unchanged).

Measured in the unit tests: skill 1 takes **0 hits in 2 × 10 min** on every difficulty (also with a resize every 1.7 s). A casual bot (skill 0.5) takes about 0.4 hits/min on Easy, 1.6 on Normal and 2.4 on Hard.

## 6. Mood darkness and visibility (kept from the scaffold, kitchen values)
- `world.light = clamp(lerp(lightFrom, lightTo, progress), 0.45, 1)`: dawn 1.0 → 0.96, noon 1.0 (fully bright), sunset 0.80 → 0.70, night 0.62 → 0.52. It is a pure function of level and progress (`lightAt(level, p)`), monotonic within a level; it jumps at a door, where the scene crossfades anyway. `world.lightView` is the same value eased at 1.2/s; **the renderer draws darkness from `lightView`** so a door never pops.
- `world.lampsOn = light < CONFIG.light.lampsBelow` (under-shelf lights + beacons). **`lampsBelow` is 0.85, not DESIGN's 0.75**: the kitchen's sunset starts at 0.80, so with 0.75 the lights would come on half-way through Teatime instead of at its start. 0.85 sits between the brightest dark level (0.80) and the darkest light level (0.96), so the behaviour stays exactly as designed: **off for the whole of Breakfast and Baking Time, on from the first step of every Teatime and Midnight Snack**. The `{type:'lampsOn', level, zone, light}` event fires once per level, when lampsOn turns from false to true — in play the first step of each sunset level, right after its `levelUp`. A world created on a dark level starts with lights already on and no event. (The test checks lampsOn at 5 progress points of 8 levels.)
- `lamps[] {id, x, side:'ceil'|'floor'}`: one every 3.5–5 u, alternating high and low, never within 1 u of a door. Own RNG stream (`rng.fork('lamps')`), so they never change the track. Draw them always; light them when `lampsOn`.
- Every prop has `beacon: true`. Gap beacons sit on the span ends.
- **Visibility rule.** `seeAheadUnits()` = `(reaction·S + S·flightTime)/unit + 0.8`, S = the level's top speed. `beamUnits()` = `min(max(seeAhead, 3.2), screenReachUnits())`. Landscape Normal/Hard: seeAhead fits on screen. Easy on later levels and every portrait layout need a little more than the screen shows: the beam is **clamped to the screen edge** (the whole visible run ahead is lit), beacons glow beyond it, and the renderer draws the amber "›" edge warning for hazards within seeAhead but not yet on screen (66 of 144 layout × difficulty × level combinations are clamped). The darkest light is now 0.52 (was 0.48), so everything is a little brighter than in the castle.
- Headlamp: `hero.lamp {x, y, prevX, prevY}` is the lens point in world space (`x + 0.267u`, `y − 0.100u·cos(π·flipT)`). Aim the beam along +x from `lamp`.

## 7. The snow jar (the twist, DESIGN §5.1.1; code name "lantern")
State on the world: `combo` (snowflakes in the streak), `mult = min(6, 1 + ⌊combo/4⌋)`, `meter = (combo % 4)/4` (1 at ×6), `comboT` (s left on the melt timer), `comboWindow` (s, per difficulty), `comboPaused`, `maxCombo`, `stats.maxMult`, `stats.drops`.

| Moment | What happens | Event |
|---|---|---|
| catch | `combo++`, `comboT = comboWindow`, points `10·mult` (mult after the increment) | `catch {leaf, x, y, combo, mult, points, meter}`; `combo {combo, mult}` when the tier rises |
| timer runs out at ×2+ | the top scoop melts: `combo = (mult − 2)·4`, `comboT = comboWindow` | `comboDrop {mult, combo}` |
| timer runs out at ×1 | `combo = 0`, the jar empties quietly | `comboDrop {mult: 1, combo: 0}` |
| bump / fall | Normal/Hard `combo = 0`; Easy `combo = ⌊combo/2⌋`; `comboT = comboWindow` if combo > 0, else 0 | `comboBreak {combo, to}` (when it was ≥ 2) |

- **Never a cliff**: a full ×6 jar left alone melts ×6 → ×5 → … → empty, one window per step. A single catch at any point refills the timer.
- **Timer order in a step**: the timer counts down *before* bumps and catches, so a catch always leaves exactly `comboWindow`.
- **Frozen** (`comboPaused`): game over, Puffy's rescue, and the calm stretches `world.calm[] {x0, x1, why:'start'|'door'|'test'}`.
- **Supply rule** (`_supply`, `_supplyAt`): a pattern at least every `gen.supply` (0.5) × window of travel, from `gen.supplyFrom` (0.6) of the gap, on the dodged hazard's surface with chance `difficulty.away`. `node tests/sim/supply-check.js` (40 seeds × 8 levels, track only), after the swirl change:

| diff | window s | snowflakes / min | gap p50 / p99 s | longest gap s | gaps > ½ window % |
|---|---|---|---|---|---|
| easy | 8 | 63 | 0.20 / 3.94 | 4.02 | 0.23 |
| normal | 5 | 81 | 0.16 / 2.48 | 2.59 | 0.31 |
| hard | 4.5 | 91 | 0.14 / 2.24 | 2.26 | 0.40 |

(Same as before the change: 64 / 80 / 91 per minute, longest gaps 4.02 / 2.57 / 2.26 s. The larger drift box hardly changes where patterns fit.)

## 8. Weather (`MK.Weather`)
Particles live in screen space with a hard cap of 139. Counts are given at 960×540 and scaled by √(area ratio), clamped to 0.85–1.35 (at most ≈ 80 ambient particles at 720×1600, noon).

**Back layer = falling snow outside** (drawn behind `mid.svg`, seen only through the windows). Every snow particle (`petal` = a soft flake, `drop` = a snow dot) belongs to one of three **depth layers**:

| layer | parallax (× scroll) | × fall / wind / sway | × alpha | dot / flake size px |
|---|---|---|---|---|
| far | 0.06 | 0.6 | 0.38 | 4 / 7 |
| mid | 0.10 | 0.8 | 0.58 | 6 / 10 |
| near | 0.15 | 1.0 | 0.85 | 8 / 13 |

Motion: `x += (wind·k + swAmp·sw·cos ph − depth·scroll)·dt`, `y += vy·dt`, `ph += sw·dt` — a steady fall (flakes 26–38, dots 34–50 px/s × zone fall × k), a slight leftward wind, a gentle side-to-side sway (6–14 px × zone sway, 0.7–1.8 rad/s), flakes spin slowly (±0.3–0.9 rad/s). Far snow is smaller, fainter, slower and moves less with the kitchen, so the window shows real depth.

| zone | back layer | wind px/s / fall × / flake size × / sway × | front layer (alpha ≤ 0.4) | tint |
|---|---|---|---|---|
| dawn Breakfast | light snow: 10 flakes + 20 dots | −8 / 0.9 / 1.0 / 1.0 | 8 warm flour `mote`s drifting | `rgba(255,170,175,0.05)` warm pink |
| noon Baking Time | steady snow: 14 flakes + 38 dots | −16 / 1.15 / 1.0 / 0.8 | 7 flour `mote`s | `rgba(236,242,255,0.03)` near-neutral |
| sunset Teatime | big lazy flakes: 16 flakes + 8 dots | −5 / 0.55 / 1.5 / 1.4 | 5 rising steam `wisp`s | `rgba(255,140,60,0.07)` orange |
| night Midnight Snack | gentle snow: 6 flakes + 16 dots + 20 twinkling `star`s high in the windows | −4 / 0.7 / 1.0 / 1.0 | 6 tiny icy `sparkle`s | `rgba(40,60,165,0.08)` blue |

- **Steam** (sunset, front): each wisp is a puff with a life of 3.2–4.8 s. It starts low in the kitchen air (just above the counter), **rises** at 18–30 px/s with a small sway, **expands** from 22–30 px to 2.2× (size quantized to 4 px steps so the renderer's sprite cache stays small), and **fades** in and out (`alpha = base·sin(π·age/life)`, base 0.22–0.36). When the puff ends a new one starts at a random x. It never leaves the band between shelf and counter.
- Front particles stay in the kitchen air (between ceilY and floorY), use only `mote`, `wisp` and `sparkle`, are sparse (≤ 14), alpha ≤ 0.4 and never snowflake-tinted. Motes and sparkles are 3–8 px.
- **Sprites the weather emits (ambient): `petal`, `drop`, `star` (back), `mote`, `wisp`, `sparkle` (front).** `wisp` is 64×32: draw it `size × size/2`; every other sprite `size × size`. Draw as `translate(x, y) · rotate(rot) · scale(flipX ? −1 : 1, 1)`.
- Depth: stars drift left by 0.02 × scroll, snow by 0.06 / 0.10 / 0.15, inside particles by 1.0 (they hang in the kitchen air).
- `burst(sprite, x, y, n, opts)` keeps its signature and never takes the room the ambient set needs.
- `setLevel` fades the old set out over 0.9 s. `resize` keeps relative positions and re-bands the particles.
- Measured: over 10 simulated minutes with bursts every 0.25 s, level changes and resizes, the total never exceeded 137 (cap 139); ambient alone peaked at 86 / 97 / 88 / 77 per zone (including the old set fading out after a level change).
- The old ambient kinds `bspark` and the outside `wisp` mist, and the rain mode, are gone.

## 9. Pacing and survival
Seconds per level are **62 / 68 / 72 / 76** on every difficulty. Geometry is unchanged from the scaffold, so survival matches it. Level 1 on Easy for the kid models (`node tests/sim/ch1-kids.js`, 300 seeds per row, after the swirl change; the pre-change build in brackets):

| kid model | clear Level 1 % | hits in Level 1 (mean) | hearts left at door p50 | max × p50 | time-avg × |
|---|---|---|---|---|---|
| struggling 4 y | 76.0 (78.7) | 3.24 (3.03) | 2 | 6 | 3.80 (3.89) |
| kid 4–6 (base) | 92.7 (94.7) | 2.28 (2.21) | 3 | 6 | 4.15 (4.20) |
| **steady 6 y** | **99.3** (99.0) | 1.45 (1.40) | 4 | 6 | 4.47 (4.54) |

Level 1 stays easy for a 6-year-old (99 % clear with 4 of 5 hearts left). The small differences are seed noise from the new snowflake positions (the hazards are identical: snowflakes use their own RNG stream). Normal/Hard are not for 4–6-year-olds (the game starts on Easy). Exploit checks (`node tests/sim/twist-exploits.js`): ping-pong, never tap, spam taps and staying on one surface all score far below a casual player.

## 10. Notes for the renderer and integrator
- **Snowflakes** (`world.leaves[]`): `{id, x, y, prevX, prevY, baseX, baseY, kind 0..2, r, phase, ph2, rot, prevRot, face, blink, state:'fly'|'caught'|'gone', t, sp}` plus the extras `omega, ax, ay, wx, wy, dw1, dw2, dph1, dph2, bw, bph, spinW, rot0, still`. Draw at `lerp(prev, cur, alpha)`.
  - **`rot` is a continuous, unwrapped spin angle** (it keeps growing or shrinking past ±2π). Apply `lerp(prevRot, rot, alpha)` **as is** — never wrap it before the lerp. It already includes the caught whirl.
  - **`face` is always +1**: no mirroring is needed (the eased `_fx` mirror in render.js now stays at 1, harmless).
  - `blink` 0.45..1 is the twinkle (1 while caught): use it for the halo and the light cut. A caught one: fade/shrink with `t / 0.35`.
  - `still: true` (tests) keeps a flake at its base with `rot = 0` (it still twinkles).
- **Light**: zone values above; `lampsOn` uses `CONFIG.light.lampsBelow = 0.85` (render.js only reads `world.lampsOn`, so nothing changes there). Draw darkness from `lightView`.
- **Weather sprites**: `petal, drop, star` (back, behind `mid.svg`) and `mote, wisp, sparkle` (front, after the hero) plus whatever bursts use. `wisp` 64×32 → draw `size × size/2`. Steam wisps change `size` in 4 px steps.
- `hoverBox()` → `{hx, hy}` px = the drift box (±0.178 × ±0.141 u at unit 100).
- Unchanged: the jar fields and events (`flip, land, catch, combo, comboBreak, comboDrop, bump, fall, rescue, heartLost, heartGain, finish, levelUp, gameOver, lampsOn`), `hazards[]`, `plans[]`, `standY/clearRange/safeAt/hazardAhead/flightTime/flightDist/speedTarget/levelBase/levelUnits/lightAt/seeAheadUnits/beamUnits/calmAt`, the `drone` fields, `setLayout(w, h)` (rescales snowflakes, lamps, calm stretches and the spiral) and `gotoLevel(i)` (emits `levelUp {bonus: 0}` and then `lampsOn` if the jump turns the lights on).
- `setTrack(spec)` (tests): `{roofs, rails, obstacles:[{kind, variant, x}], leaves:[{x, side:'floor'|'ceil'|'mid', dy, kind, still}], finish, calm:[[a, b]]}`.
