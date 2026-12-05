# Smidge's Castle Flip — Mechanics

Code: `game/js/world.js` (`SF.World`, `SF.World.CONFIG`), `game/js/weather.js` (`SF.Weather`), `game/js/bot.js` (`SF.Bot`).
Contract: `docs/DESIGN.md` §2 and §5. Tests: `node tests/unit/run.js` (31 tests, about 10 s, including 10 simulated minutes in about 0.6 s). Lantern sims: `node tests/sim/lantern.js` (about 45 s on 2 cores, writes `tests/sim/results/lantern.md`). Pacing sims: `node tests/sim/run.js`.

Scaffolded from Ollie's Arctic Flip (`../otter-arctic-flip/`, itself from Bolt's Rooftop Flip), whose flip physics, generator, fairness rules, rescue and tuned Easy preset are kept unchanged. New here: the **firefly lantern** (the twist, §7: a combo meter with a decay timer that steps the multiplier ×1…×6 up and down), **fireflies** that hover in a lazy figure-eight instead of the leaf pendulum, a softer **mood darkness** (never below 45 % light), and new chapter weather. Internal names are kept: `leaves[]` = fireflies, `vent`/`sign` = floor/ceiling props, `drone` = Boo the ghost, zones `dawn/noon/sunset/night` = chapters 1–4, `hero.lamp` = Smidge's nose flame.

All three modules are classic scripts on `window.SF`. They are headless (no DOM or canvas) and deterministic: the same seed and the same `flip()` calls at the same simulated times give the same game at any frame rate. The world runs fixed sub-steps of 1/120 s. Everything that moves stores `prev*` at the start of each step, and the renderer lerps with `world.alpha`.

Units are px (logical, y down) and s. CONFIG lengths are in **units** (`layout.unit`, which is 100 at 960×540). Speeds and accelerations are given for unit = 100 and multiplied by `u = unit/100`, so the game plays the same on every screen.

## 1. Rules (what the player sees)
- Smidge runs at a fixed screen x (`layout.heroX`) while the castle corridor scrolls from right to left. **One tap flips gravity**: he springs off, arcs across the corridor and lands on the other surface with a soft "fwump".
- There are two surfaces: the floor (`roofs[]`, line `floorY`) and the ceiling beam (`rails[]`, underside `ceilY`). An open trapdoor is the space between two spans. Floor props (`vent`: pumpkin pile, book stack) stand on the floor, and ceiling props (`sign`: candle chandelier, sleepy bat) hang from the beam.
- Bumping a prop costs one heart. The prop squashes (`hit`), and then Smidge gets 1.5 s of blinking safety.
- Falling through a trapdoor (leaving the corridor by 1.3 u) also costs one heart. Boo the ghost (`drone`) swoops in, carries Smidge to the next safe stretch, and then he gets 1.5 s of safety.
- **Fireflies and the lantern** (§7): every firefly counts, +10 × mult. Every 4 fireflies in a streak light the lantern one tier more: ×2 … ×6. Each catch refills the lantern timer (8 / 6 / 4.5 s on Easy / Normal / Hard); when it runs out the multiplier steps **one tier down**. A bump or a fall **resets** the streak on Normal and Hard and **halves** it on Easy.
- About every 60–80 s there is a chapter door: bonus 500 × (zone + 1) × (loop + 1), +1 heart, and the next chapter starts without a stop. After the Moonlit Tower the next round starts at the Courtyard Hall, 8 % faster.
- No hearts left → `gameOver`, and the scroll eases to a stop over 0.6 s.

## 2. Motion model
| What | Model | Numbers at unit 100 |
|---|---|---|
| Scroll | `speed` eases (rate 0.6/s) toward `speedTarget(x)` = zone speed × difficulty × loop factor × (1 + 0.10·progress) | Easy dawn 2.34 → 2.57 u/s; Normal 3.0 → night 4.29 u/s |
| Gravity | constant pull `g = 2200·u` px/s² toward the current surface (`grav` ±1) | — |
| Flip | `grav = −grav`, `vy = grav·kick` (140·u px/s): Smidge springs off, so there is no dead float | crosses the 2.06 u between the standing lines in **0.374 s** (`flightTime()`), contact speed ≈ 962 px/s |
| Turn-over | `flipT` goes 0 ↔ 1 with a smoothstep over 95 % of the flight: slow start, fastest mid-air, settled just before landing | — |
| Landing | crossing the standing line while supported: `vy = 0`, `squash = 0.7·speed/1000` (0.2–0.7), decays at 8/s | full flip squash ≈ 0.67 |
| Support | supported while either paw (x ± 0.18 u) is over a span. Cracks narrower than 0.36 u are run over. A sag of up to 0.12 u still catches on the far edge (a stumble). | — |
| Coyote / buffer | a flip is still allowed 0.12 s after running off an edge; a tap in the air is kept for 0.18 s and fires on landing | — |
| Bump | box (0.5 u) against the prop's hit box (80 % × 88 % of the drawn size × `hitK`). Sets `bumpT = 0` and `knock = 1` (decays at 5/s). There is no knock-back, so a bump can never push Smidge into a trapdoor. | — |
| **Firefly hover** | a 1:2 Lissajous figure-eight around the base plus a slow drift: `x = baseX + ax·sin(ωt + phase) + wx·sin(dw1·t + dph1)`, `y = baseY + ay·sin(2ωt + 2·phase + ph2) + wy·sin(dw2·t + dph2)` with `ax` 0.12–0.16 u, `ay` 0.065–0.095 u, ω 1.6–2.4 rad/s, `wx = wy = 0.03 u`, drift 0.45–0.8 rad/s (t = world time: deterministic, frame-rate independent). `face = sign(dx/dt)` (analytic). `rot = 0.35·(vy/vyMax)·s`, s = `clamp(vx / (0.5·vxMax), −1, 1)`: nose up when climbing, level while turning round, so `rot` never jumps when `face` flips. `blink = 0.35 + 0.65·b²`, b = ½ + ½·sin(2πt/period + bph), period 1.2–2 s | box ±0.19 × ±0.125 u; peak speed ≈ 0.4 u/s (≤ 0.35 px per step at unit 100); one loop every 2.6–3.9 s, `face` flips twice per loop; rot ≤ 0.35 rad, ≤ 0.02 rad per step |
| **Firefly caught** | spirals into Smidge's hit centre over **0.35 s**: radius `r0·(1 − e)` and angle `a0 ± 2π·e`, with one shared `e = smoothstep(t/0.35)`. It also spins at 14 rad/s, `blink = 1` (a bright flash), then goes to `gone`. | ≤ 10 px per step relative to Smidge, one full turn |
| Boo rescue | `in` 0.45 s: a smoothstep swoop from the upper left while Smidge's fall is damped (18/s) and kept on screen. `carry` ≥ 0.9 s: smootherstep in y to the target surface while `flipT` eases toward it. Drop: grounded, `invuln` 1.5 s, `rescue` event. `out` 0.6 s: accelerates away ahead. | Boo < 12 px per step, Smidge < 8 px per step |
| Nose flame | `hero.lamp = (x + 0.267u, y − 0.100u·cos(π·flipT))` = the nose point (100, 50) of the 128 px sprite drawn 0.95 u, feet line on the surface; `prevX`/`prevY` for the lerp (§6) | — |
| Game over | `speed = v0·(1 − t/0.6)²` | — |

**Why a figure-eight.** Real fireflies hover in slow, looping, slightly irregular paths. A 1:2 Lissajous curve is the simplest smooth closed loop that crosses itself (it dips and climbs twice per sideways sweep, like a lazy "∞"), and the two incommensurate slow drift sines keep every loop a little different, so a group never moves in lock-step. All terms are pure functions of world time: the motion is continuous (no integration error), deterministic and identical at any frame rate. The amplitude is small (≤ 0.19 u, under half the drawn size) so a child can still aim at "where the firefly is".

## 3. CONFIG (top of world.js; every value carries its unit and reason)
| Key | Value | Unit | Why |
|---|---|---|---|
| step / maxFrame | 1/120 / 0.25 | s | crisp landings; a hidden tab doesn't fast-forward |
| standOff / heroBox / foot / stepUp | 0.42 / 0.50 / 0.18 / 0.12 | unit | body geometry (sprite feet line on the surface) |
| lampDx / lampDy | +0.267 / −0.100 | unit | nose-flame point (100, 50) in the 128 px sprite drawn at 0.95 u, anchored by its feet as render.js does |
| g / kick / maxVy | 2200 / 140 / 1500 | px/s², px/s (×u) | a 0.374 s flight: snappy, but the arc stays visible |
| turnK | 0.95 | × flight | he is upside-down just before he lands |
| coyote / buffer | 0.12 / 0.18 | s | kid-friendly input (DESIGN) |
| fallOut | 1.3 | unit | out of the corridor = fall (capped on screen) |
| squash* / knockDecay / stride | 1000, 0.2, 0.7, 8 / 5 / 1.1 | — | a cartoon fwump that is gone in 0.3 s; run cycle |
| speedRamp / speedEase / loopSpeed / loopSpeedCap | 0.10 / 0.6 / 0.08 / 1.4 | — | +10 % across a floor; each day 8 % faster, at most +40 % |
| invuln / overStop | 1.5 / 0.6 | s | blink after a hit; stop at game over |
| droneIn / carry / droneOut / hang / catchDamp / rescueAhead | 0.45 / 0.9 / 0.6 / 0.72 / 18 / 1.6 | s, unit, 1/s | Boo's rescue |
| leafPoints / finishBonus / heartReward | 10 / 500 / 1 | pts, pts, hearts | REQUIREMENT (`multEvery`/`multMax` are gone: see `combo`) |
| **combo.every / combo.max** | 4 / 6 | fireflies, × | the lantern: +1 tier per 4 fireflies, ×6 at 20 in a row (DESIGN §5.1.1). 4 is about one pattern, so each line/arc the player clears visibly fills the lantern |
| **combo.window** | easy 8 / normal 6 / hard 4.5 | s | lantern timer; refilled by every catch, steps down one tier at 0. Easy: a child can miss a whole stretch and keep the light |
| leaf.r | 0.22 | unit | catch circle (× catchK); the sprite is drawn 0.42 u |
| **leaf.ax / ay / omega** | 0.12–0.16 / 0.065–0.095 / 1.6–2.4 | unit, unit, rad/s | figure-eight per firefly (DESIGN ≈ 0.14 u × 0.08 u): wider than tall, one loop every 2.6–3.9 s, slow enough to read |
| **leaf.wx / wy / driftW** | 0.03 / 0.03 / 0.45–0.8 | unit, unit, rad/s | slow drift wobble (8–14 s periods): no two loops alike |
| **leaf.bank** | 0.35 | rad | max bank angle (DESIGN) |
| **leaf.blink / blinkMin** | 1.2–2.0 / 0.35 | s, — | glow pulse period; never fully dark |
| leaf.caughtT / turns / spin | 0.35 / 1.0 / 14 | s, turns, rad/s | the caught spiral |
| leaf.spacing / minGap / **obClear** | 0.58 / 0.45 / **0.15** | unit | lines; no overlaps; the **whole hover box** (`hoverBox()` = ±(ax_max + wx) × ±(ay_max + wy)) + r + 0.15 u stays clear of props (was: pivot + 0.32 u for the pendulum swing) |
| **light.min** / lampsBelow / viewEase | **0.45** / 0.75 / 1.2 | —, —, 1/s | DESIGN §5.1.2: cosy mood darkness, never below 45 %; candles below 75 %; `lightView` settles in ≈ 2.5 s |
| light.seeExtra / beamMin | 0.8 / 3.2 | unit | visibility rule (§6) |
| light.lampEvery / lampDoorClear | 3.5–5.0 / 1.0 | unit | wall lamps, never right on a stairway door |
| gen.* | ahead 2.5 scr, behind 1 scr, margin 0.8 u, sameGap 1.2 u, finishClear 2.5 u, breather 1.2 s, arcLead 0.45 u, maxGapUnit 2.2 u, **patternEvery 5 u** | — | fairness (§4); patternEvery = one line/cluster roll per 5 u of calm track (was hard-coded; now a tuning knob) |
| obstacles | vent 0.80×0.62 and 0.50×0.78; sign 0.80×0.66 and 0.55×0.70 | unit | DESIGN §4.1 drawn sizes |
| obHitW / obHitH | 0.8 / 0.88 | × | rounded corners and cords never "hit" |

### Difficulty (`CONFIG.difficulty`)
| | speed | hearts | reaction | hatches | gapShare | extra calm | catchK | hitK | comboKeep | safeStart |
|---|---|---|---|---|---|---|---|---|---|---|
| easy | ×0.78 | 5 | 1.8 s | 0.8–1.4 u | 30 % | 0.8–2.0 s | ×1.35 | ×0.6 | 0.5 (halves) | 3 s |
| normal | ×1.0 | 3 | 0.95 s | 0.8–1.9 u | 45 % | 0.2–1.1 s | ×1 | ×1 | 0 (resets) | 2 s |
| hard | ×1.15 | 3 | 0.7 s | 1.0–2.2 u | 50 % | 0.05–0.8 s | ×1 | ×1.05 | 0 (resets) | 2 s |

Hatches widen by +0.1 u per loop, capped at 2.2 u. Easy is Rooftop Flip's playtested 4–6-year-old preset. The game starts on Easy by default (main.js).

### Chapters (`CONFIG.zones`, zone = level % 4)
| zone | chapter | speed (u/s, ×1.1 by the door) | seconds | alt | gapK | extraK | arc | line | light from → to |
|---|---|---|---|---|---|---|---|---|---|
| dawn | 1 Courtyard Hall | 3.0 | 62 | 0.55 | 1.0 | 1.5 | 0.45 | 0.8 | 1.00 → 0.95 |
| noon | 2 Portrait Gallery | 3.3 | 68 | 0.6 | 1.0 | 1.1 | 0.5 | 0.8 | 0.92 → 0.82 |
| sunset | 3 Spellbook Library | 3.6 | 72 | 0.65 | 1.1 | 1.0 | 0.55 | 0.75 | 0.74 → 0.62 |
| night | 4 Moonlit Tower | 3.9 | 76 | 0.65 | 1.15 | 0.95 | 0.6 | 0.75 | 0.58 → 0.48 |

Speeds, geometry and the Easy preset are the scaffold's tuned values (unchanged: the sims below show Chapter 1 on Easy is cleared by 100 % of "steady 6-year-old" rounds). Only the light values changed (DESIGN §5.1.2).

`levelLen` (units) = seconds × the floor's mean speed, so a floor takes the same time on every difficulty. `alt` is the chance that the next hazard is on the other surface, which forces a flip.

Measured density per minute of play (`node tests/sim/run.js --only density`; the dawn column was re-measured after the QA change to zone 0 `gapK` 1.0 / `extraK` 1.5):
| | dawn | noon | sunset | night |
|---|---|---|---|---|
| Easy: hazards / forced flips / trapdoor % / fireflies | 15 / 8 / 31 / 131 | 18 / 10 / 23 / 139 | 18 / 11 / 27 / 151 | 18 / 12 / 23 / 174 |
| Normal | 26 / 15 / 63 / 188 | 33 / 18 / 43 / 228 | 31 / 23 / 51 / 206 | 34 / 21 / 49 / 225 |
| Hard | 36 / 22 / 51 / 214 | 41 / 25 / 39 / 258 | 43 / 27 / 49 / 250 | 45 / 28 / 56 / 289 |

There are 38–84 candle sconces per chapter, one every 4.25 u on average.

## 4. Track generator and fairness (`_placeNext`, `_decorate`) — unchanged from the scaffold
The track is built one hazard at a time (hatch, floor prop or ceiling prop), always 2.5 screens ahead of the camera, and culled 1 screen behind. Each hazard on side A over `[x0, x1]` takes the smallest `x0` that meets every rule below, plus a random calm of `extra × extraK × S`. Here `S` is the upper bound of the real speed (the floor's end speed, or the previous floor's end speed in the first 35 % of a floor), `F = S·flightTime()` and `R = reaction·S`.
1. `x0 ≥ lastEnd[A] + 1.2 u`: solid surface between two hazards on one side.
2. `x0 ≥ lastEnd[B] + F + m`: **the other surface is clear from `x0 − F − m` to `x1 + m`**.
3. `x0 ≥ lastStart[B] + F + R`: **two forced flips are at least a reaction time plus a flight apart**.
4. Start of a run (and after `gotoLevel`): no hazard before `safeStart·S + F`.
5. A stairway door has both surfaces clear ±2.5 u, followed by 1.2 s of calm.

So at every x at least one surface is solid and free of props.

Fireflies are placed using only the final track:
- **Arc**: 4 fireflies on the exact flight path of the flip this hazard forces.
- **Line**: 3–5 fireflies, 0.58 u apart, on a surface that is safe across the whole line.
- **Cluster**: a triangle of 3.

Each pattern is one firefly colour, cycling lime → gold → aqua (`kind` 0..2). A firefly's **whole hover box** (±0.19 × ±0.125 u around its base) plus r + 0.15 u stays clear of every prop (`_leafOk`, box-to-box distance). The run starts with a line of 3 fireflies on the floor 2.6 u ahead. The number of line/cluster rolls per calm stretch is `1 + ⌊length / gen.patternEvery⌋` (5 u).

The tests check all of this on 27 long tracks (every difficulty, loops 0..2, about 5,200 hazards). That covers every rule, a 0.05 u scan for "one surface safe", door clearance and the hover-box envelope (corners and edges) against every prop.

## 5. The bot (`SF.Bot`)
- Standing on side A, it reads `hazardAhead(A, x − 0.18u, …)` and flips when the hazard is within `flightDist + lead − speed·τ`, where `lead = (0.4 + 0.5·(1 − skill))` u. `τ ~ N(0, (1 − skill)·0.15 s)` is drawn per hazard. With chance 0.3·(1 − skill) it has an attention lapse of +0.1–0.4 s + 0.5·(1 − skill) s.
- It never flips into trouble: the landing stretch (x + F/2 to x + F + 0.8 u) must be clear, otherwise it waits. It does a coyote save if it ran off an edge.
- At skill ≥ 0.6 it makes optional flips when the other surface holds ≥ 2 more fireflies than its own side over the next 2.5 u, and stays hazard-free for F + 3.5 u. **Lantern-aware** (DESIGN §5.3): when the lantern is lit and `comboT < 0.4·comboWindow`, one more firefly over there is enough and it looks 3.5 u ahead (`stats.eager` counts these flips).

Measured in the unit tests: skill 1 takes **0 hits in 2 × 10 min** on every difficulty (also with a resize every 1.7 s). A casual bot (skill 0.5) takes about 0.6 hits/min on Easy, 1.3 on Normal and 2.5 on Hard.

## 6. Mood darkness and visibility (kept from the scaffold, softer)
- `world.light = clamp(lerp(lightFrom, lightTo, progress), 0.45, 1)`. It is a pure function of chapter and progress (`lightAt(level, p)`), so it is monotonic within a floor. It jumps at a door, where the scene crossfades anyway. `world.lightView` is the same value eased at 1.2/s; **the renderer should draw darkness from `lightView`** so a door never pops.
- `world.lampsOn = light < 0.75` (candle sconces). It is false in chapters 1–2 and true from the very start of every chapter 3 (0.74) and 4. The `{type:'lampsOn', level, zone, light}` event fires **once per floor, when lampsOn turns from false to true**. In play that is the first step of each sunset floor, right after its `levelUp`. A world created on a dark floor (or Night following Sunset) starts with lamps already on and no event.
- `lamps[] {id, x, side:'ceil'|'floor'}`: one every 3.5–5 u, alternating high and low, never within 1 u of a door. They come from their own RNG stream (`rng.fork('lamps')`), so they never change the track and are identical for a seed. They are generated as far ahead as the track and culled 1 screen behind. Draw them always; light them when `lampsOn`.
- Every prop has `beacon: true`. Hatch beacons sit on the span ends (`roofs[i].x1` / `x0`, `rails[i]…`).
- **Visibility rule.** `seeAheadUnits()` = `(reaction·S + S·flightTime)/unit + 0.8`, where S is the floor's top speed (and never below the current speed, which a test checks over a whole floor). `beamUnits()` = `min(max(seeAhead, 3.2), screenReachUnits())`, where `screenReachUnits()` = `(width − heroX)/unit`.
  - Landscape (960×540, 1280×540, 960×720), Normal and Hard: seeAhead is 6.1–6.5 u and fits on screen (reach 7.1 u, or 9.5 u at 1280 wide).
  - **Easy** (reaction 1.8 s) on sunset/night and on later days needs 7.5–11 u. **Every portrait layout** (reach 5.9 u since the QA fix: unit = min(w/7, h/8), heroX = 0.16·w; it was 4.7 u) still needs a little more than the screen shows. In those cases the beam is **clamped to the screen edge**: the whole visible run ahead is lit, so the darkness never hides anything that daylight would show, and beacons glow beyond the beam on both surfaces. On top of that the renderer draws a pulsing amber "›" **edge warning** at the right edge, on the floor or ceiling side, for every hazard that is within seeAhead but not yet on screen (all layouts). The test lists the clamped cases (66 of 144 layout × difficulty × floor combinations).
- Nose flame: `hero.lamp {x, y, prevX, prevY}` is the nose point in world space: `x + 0.267u` and `y − 0.100u·cos(π·flipT)`. That puts it ahead and above on the floor, ahead and below on the ceiling, and moves it smoothly during the turn-over. It matches render.js's sprite anchor (feet line on the surface). If the renderer adds the tilt or the squash, rotate the offset the same way. Aim the beam along +x from `lamp`.

## 7. The firefly lantern (the twist, DESIGN §5.1.1)
> **Update after the playtest (2026-12-05, `docs/reports/playtest.md`, applied from `tests/sim/proposal.patch`):** `combo.window` is now `{easy: 8, normal: 5, hard: 4.5}`; `gen.patternEvery` 5 → 7; new `gen.supply` 0.5 / `gen.supplyFrom` 0.6 (a firefly pattern at least every 0.5 × window of travel: `_supply`, `_supplyAt`); new `difficulty.leafK` (Easy 0.5, Normal/Hard 0.3 × line/arc chances) and `difficulty.away` (Easy 0.5, Normal/Hard 0.8: chance the guaranteed pattern sits on the surface of the hazard just dodged, `_awaySide`); fireflies use their own RNG stream `leafRng`. Values quoted further down that predate this (window 6 s on Normal, density, "the timer almost never bites") describe the build before the patch.

State on the world: `combo` (fireflies in the streak), `mult = min(6, 1 + ⌊combo/4⌋)`, `meter = (combo % 4)/4` (1 at ×6), `comboT` (s left), `comboWindow` (s, per difficulty), `comboPaused`, `maxCombo`, `stats.maxMult`, `stats.drops`.

| Moment | What happens | Event |
|---|---|---|
| catch | `combo++`, `comboT = comboWindow`, points `10·mult` (mult after the increment) | `catch {leaf, x, y, combo, mult, points, meter}`; `combo {combo, mult}` when the tier rises |
| timer runs out at ×2+ | one tier down with an empty meter: `combo = (mult − 2)·4`, `comboT = comboWindow` (×2 steps down to an empty ×1, i.e. the lantern goes out) | `comboDrop {mult, combo}` |
| timer runs out at ×1 (meter partly filled) | `combo = 0`, the lantern goes out quietly | `comboDrop {mult: 1, combo: 0}` |
| bump / fall | Normal/Hard `combo = 0`; Easy `combo = ⌊combo/2⌋` (`comboKeep`); `comboT = comboWindow` if combo > 0, else 0 | `comboBreak {combo, to}` (when it was ≥ 2) |

- **Never a cliff**: a full ×6 lantern left alone dims ×6 → ×5 → ×4 → ×3 → ×2 → out, one window per step (30 s on Normal). A single catch at any point refills the timer.
- **Timer order in a step**: the timer counts down *before* bumps and catches, so a catch always leaves exactly `comboWindow`.
- **Frozen** (`comboPaused = true`, the renderer freezes the ring): game over, Boo's rescue, and the calm stretches in `world.calm[] {x0, x1, why}` — `'start'`: the safe start of a run / `gotoLevel` (until the first hazard can appear, so the welcome fireflies don't start a countdown with nothing ahead) and `'door'`: from `finishClear` before each chapter door to the end of the breather after it (no hazards there, few fireflies, and the page-turn transition plays). `calmAt(x)` tells whether x is in one. `setTrack({calm: [[a, b]]})` adds test stretches; a finite `finish` gets its door stretch too.
- Deterministic: the timer is advanced in the fixed sub-steps like everything else (unit test: the same seed and taps give the same rise/drop history).

### Firefly supply vs the window (`node tests/sim/lantern.js`, `tests/sim/results/lantern.md`, 30 rounds × ≤ 330 s)
Gaps between fireflies passing Smidge while the timer runs: median 0.15–0.23 s, p90 0.8–1.3 s, longest seen 8.1 s (Easy, Ch1), 4.4 s (Normal), 4.5 s (Hard). The share of gaps longer than the window is 0.0 % in every chapter and difficulty, and "starved" drops (no firefly passed at all in the window before a drop) are ≈ 0 (one in 30 casual-adult Easy rounds). **So a good player never loses the lantern for lack of fireflies; no density change was needed.**

| (Normal) | max × p50 Ch1–4 | time-avg × | lit % | drops/min | reach ×6 |
|---|---|---|---|---|---|
| kid 4–6 | 6 (Ch1) | 3.6 | 89 | 0.00 | 80 % |
| steady 6 y | 6/6/6 | 4.4 | 94 | 0.10 | 90 % |
| casual adult | 6/6/6/6 | 5.4 | 98 | 0.08 | 100 % |
| bot 0.9 | 6/6/6/6 | 5.9 | 100 | 0.01 | 100 % |

**Design note for the lead (not changed):** with the scaffold's firefly density (≈ 130–290 per minute) the lantern almost never dims from the timer — players lose tiers through **bumps** (Normal/Hard) instead, and even a struggling 4-year-old on Easy reaches ×6 in 93 % of rounds (time-average ×5.2). The timer is a safety net rather than a pressure. Sweeps (Easy + Normal, kid / steady 6 y / adult / bot 0.9):
- line/arc chances −45 %: still ×5.1–5.8 average, but 3–7 % of drops become "starved".
- windows halved (4 / 3 / 2.5 s): ×5.2–5.9 average, drops ≈ 1–2/min, starved ≈ 0.
- fewer patterns (line 0.3, arc 0.3, `patternEvery` 8) + windows 5 / 4 / 3 s: real tension (Normal averages ×1.8 kid … ×4.6 bot, drops ≈ 5/min) but **20–30 % of drops are starved** — that would break the "never lose it for lack of fireflies" rule. Making the timer bite would need a generator rule that caps the gap between patterns (e.g. a forced pattern at least every ~0.6·window) together with lower density. Kept as is: for 3–6-year-olds a lantern that stays bright is the reward, and `combo.window` / `zones[].line/arc` / `gen.patternEvery` are the knobs.

## 8. Weather (`SF.Weather`)
Particles live in screen space with a hard cap of 139. Counts are given at 960×540 and scaled by √(area ratio), clamped to 0.85–1.35 (at most ≈ 72 ambient particles at 720×1600).

| zone | back layer (outside, behind the wall: shows through the windows) | front layer (inside, alpha ≤ 0.45) | tint |
|---|---|---|---|
| Ch1 dawn | 22 `petal`: blossom gliding down like a pendulum — x sways `swAmp·sin(ph)` (1.4–2.2 rad/s), it sinks fastest mid-swing (`vy·(0.3 + 0.7·cos² ph)`) and slows at the ends, tilts ±0.5–0.8 rad with the swing around a slow tumble, and flips (`flipX`) at each end | 8 `mote` | `rgba(255,186,150,0.05)` |
| Ch2 noon | 46 `drop`: rain at 430–560 px/s (×u), slanted by wind (−60…−85 px/s) **and** the scroll share: `rot = atan2(−(vx − depth·scroll), vy)` so the streak lies along its on-screen motion (≈ 0.15–0.4 rad); 3 depth layers — far (depth 0.08, 8 px, alpha ≈ 0.28, ×0.7 speed), mid (0.15, 11 px, 0.42, ×0.85), near (0.22, 14 px, 0.58) | 7 `mote` | `rgba(120,110,190,0.06)` |
| Ch3 sunset | 6 `wisp` (lower window band, mist) drifting 3–8 px/s and bobbing ±6–12 px around a base kept inside the band, breathing alpha 0.22–0.4; 10 `sparkle` twinkling across the windows | 8 `sparkle`: lilac-white magic, rising 4–9 px/s, swaying, twinkling | `rgba(110,70,170,0.07)` |
| Ch4 night | 22 `star` (upper window band, twinkling) + 3 slow `wisp`s (upper band) | 6 tiny `sparkle` (3–5 px) | `rgba(40,50,150,0.08)` |

- **Sprites the weather emits (ambient): `petal`, `drop`, `wisp`, `sparkle`, `star`, `mote`.** `wisp` is 64×32: draw it `size × size/2`; every other sprite `size × size`. Draw as `translate(x, y) · rotate(rot) · scale(flipX ? −1 : 1, 1)`.
- Front particles stay in the corridor's air (between ceilY and floorY), use only `mote` and `sparkle`, are small (3–8 px) and never firefly-coloured.
- Depth: each particle also drifts left by `depth × scrollSpeed` (stars 0.02, wisps 0.05, outside sparkles 0.1, petals 0.15, rain 0.08/0.15/0.22, inside motes and sparkles 1.0).
- `burst(sprite, x, y, n, opts)` keeps its signature (`bit_0..2`, `puff`, `sparkle`, `star`, `glow`, `ember`, …) and never takes the room the ambient set needs.
- `setLevel` fades the old set out over 0.9 s. `resize` keeps relative positions and re-bands the particles (a wisp's bob base too).
- The old sprites `snow`, `flake` and `aurora` are no longer used.

## 9. Pacing and survival (`node tests/sim/lantern.js`, 30 rounds × ≤ 330 s per row, 960×540)
Seconds per chapter are **62 / 68 / 72 / 76** on every difficulty (by construction: levelLen = seconds × mean speed). Unchanged geometry, so survival matches the scaffold:

| clear Ch1 / Ch2 / Ch3 / Ch4 % (hits/min) | Easy | Normal | Hard |
|---|---|---|---|
| kid, struggling 4 y | 73 / 13 / 3 / 0 (3.7) | 0 (6.0) | 0 (8.0) |
| kid 4–6 (base) | **90** / 47 / 13 / 3 (2.7) | 0 (5.0) | 0 (7.2) |
| kid, steady 6 y | **100** / 90 / 73 / 53 (1.6) | 33 / 3 / 0 / 0 (3.1) | 23 / 0 (4.2) |
| casual adult | 100 / 100 / 100 / 100 (0.15) | 80 / 70 / 60 / 53 (1.05) | 83 / 60 / 37 / 33 (1.2) |
| bot 0.5 | 100 / 100 / 100 / 100 (0.56) | 87 / 60 / 27 / 20 (1.3) | 83 / 57 / 23 / 7 (1.6) |
| bot 0.9 | 100 × 4 (0.02) | 100 × 4 (0.05) | 100 × 4 (0.04) |

Chapter 1 on Easy stays easy for a 6-year-old (100 % clear, 3 of 5 hearts left at the door), so the scaffold's difficulty presets are kept. Normal/Hard are not for 4–6-year-olds (as before; the game starts on Easy).

Earlier pacing tables and exploit checks (spam taps, ping-pong, never tap): `node tests/sim/run.js` / `tests/sim/playtest.js` (unchanged world geometry, so the scaffold's results still hold: spamming never pays).

## 10. Notes for the renderer and integrator (API vs Ollie's Arctic Flip)
- **New CONFIG**: `combo {every: 4, max: 6, window: {easy: 8, normal: 6, hard: 4.5}}`, `leaf.ax/ay/omega/wx/wy/driftW/bank/blink/blinkMin`, `gen.patternEvery`. **Removed**: `multEvery`, `multMax`, `leaf.len/swing/bob/bobW/tilt`. Changed: `light.min` 0.45, zone light values, `leaf.obClear` 0.15, `lampDx/lampDy` (nose point (100, 50)). `CONFIG.leaf.r` is kept.
- **New world fields**: `meter` (0..1), `comboT` (s), `comboWindow` (s), `comboPaused` (bool), `calm[] {x0, x1, why:'start'|'door'|'test'}`, `stats.maxMult`, `stats.drops`; helpers `calmAt(x)`, `hoverBox()` → `{hx, hy}` px.
- **Events**: new `comboDrop {mult, combo}` (the lantern stepped down a tier; `combo === 0` = it went out); `catch` adds `meter`; `combo {combo, mult}` now fires at 4/8/12/16/20; `comboBreak {combo, to}` unchanged. All others unchanged: `flip, land, catch, combo, comboBreak, comboDrop, bump, fall, rescue, heartLost, heartGain, finish, levelUp, gameOver, lampsOn`.
- **getState()** adds `meter, comboT, comboWindow, comboPaused` (keeps `combo, mult, maxCombo`), `stats.maxMult`, `stats.drops`, `counts.calm`.
- **Fireflies** (`world.leaves[]`): `{id, x, y, prevX, prevY, baseX, baseY, kind 0..2, r, phase, ph2, rot, prevRot, face, blink, state:'fly'|'caught'|'gone', t, sp}` plus the extras `omega, ax, ay, wx, wy, dw1, dw2, dph1, dph2, bw, bph, still`. `swing` and `len` are gone. Draw at `lerp(prev, cur, alpha)`; `rot` is a **screen-space** bank (apply `rotate(rot)` then `scale(face, 1)`, as render.js does now); `face` flips twice per loop, and `rot` passes through 0 there, so the existing eased mirror reads as the firefly turning round. `blink` 0.35..1 is the glow pulse (1 while caught). A caught one: fade/shrink with `t / 0.35`.
- **HUD lantern**: fill = `meter`, ring = `comboT / comboWindow` (frozen while `comboPaused`), "×N" = `mult`. `comboT` is 0 whenever `combo` is 0 (lantern out).
- **Weather sprites**: `petal, drop, wisp, sparkle, star, mote` (ambient; `wisp` 64×32 → draw size × size/2) plus whatever bursts use. Draw `back` particles **before** `mid.svg` (behind the wall) and `front` particles after the hero.
- Unchanged: `hazards[]`, `plans[]`, `standY/clearRange/safeAt/hazardAhead/flightTime/flightDist/speedTarget/levelBase/levelUnits`, the `drone` fields (`flipY`, `side`), `setLayout(w, h)` (also rescales fireflies, lamps, calm stretches and the spiral) and `gotoLevel(i)`, which emits `levelUp {bonus: 0}` and then `lampsOn` if the jump turns the candles on.
- `setTrack(spec)` (tests): `{roofs, rails, obstacles:[{kind, variant, x}], leaves:[{x, side:'floor'|'ceil'|'mid', dy, kind, still}], finish, calm:[[a, b]]}`. `still: true` keeps a firefly fixed at its base (it still blinks).
