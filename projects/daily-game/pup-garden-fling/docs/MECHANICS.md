# Tinker's Puddle Fling — Mechanics

Code: `game/js/world.js` (PGF.World), `game/js/bot.js` (PGF.Bot), `game/js/weather.js` (PGF.Weather).
Tests: `node tests/unit/run.js` (35 tests, ≈ 13–19 s, no deps; `node tests/unit/run.js magnet` runs only tests whose
name contains "magnet"; `--stats` adds a long bot / kid report). Playtest sim (report-only):
`node tests/sim/playtest.js [bots humans first magnet floors reach preview exploits]` (≈ 15 CPU-min for all; run
sections in parallel; `--n=2` doubles the seeds).
All world values are in units **u** (≈ 1 m) and seconds, y UP, the floor/ground top line is y = 0 (DESIGN §2).

The fork's gravity-per-planet twist is gone: **g = 9 u/s² on every floor**. `LEVELS[i].g = 1`, `CONFIG.LOOP_G = 0`,
`G_MIN = G_MAX = 1`; `world.gravity()` → 9 and `world.gravityK()` → 1, `levelParams().gravName` → `'normal'` are kept
only for old callers. `levelUp` is now `{zone, level, loop, name}` (no `g` / `gravity` / `gravName`).
The twist is the **magnet power-up** (§4).

## 1. One step function

| User | What it runs |
|---|---|
| live flight | `stepMovers` + `stepFlight` each 1/120 s sub-step |
| `preview(n, dt)` | a copy of pot / cloudlets / shells / bubble + magnet state, the same `stepMovers` + `stepFlight` |
| `predictShot(pull, wait, puffAt)` (bot, tests, sim) | same, after `wait` s of aiming (the pot keeps drifting); `puffAt` pops the umbrella exactly like `puff()` |
| `solveSpeed` / `bodyLand` (shell-arc generator, bot, kid model) | `stepBody` only (gravity, no pickups) |
| shell + bubble + magnet-extra placement | `_simulate` (= `stepFlight`) on a parked-pot copy |
| after the outcome (land / plop / flop phases) | `stepPulled` — the same steering law as in flight |

`stepBody(f, h, g)` is exact: without the umbrella `x += vx·h; y += vy·h − ½g·h²; vy −= g·h` (unit test: error
< 1e-9 u vs the analytic parabola). While the umbrella is open (`puffT > 0`) it adds a linear air drag k = `PUFF_DRAG`
and uses the exact solution of `v' = −g·ŷ − k·v`:
`e = e^{−kh}, q = (1 − e)/k, v_t = g/k: x += vx·q; y += (vy + v_t)·q − v_t·h; vx·= e; vy = (vy + v_t)·e − v_t`.
Preview == real flight to 1e-9 u on all four floors, with shells and a cloudlet bump, with the bubble pickup step,
with pulled shells (their positions compared step by step) and with an umbrella pop at a given flight time (unit tests).
The magnet never moves Tinker, so it can't change where he lands — only which shells he gets.

## 2. Slingshot, umbrella, motion

| Key | Value | Why |
|---|---|---|
| `STEP` | 1/120 s | fixed sub-step with accumulator; `alpha` = leftover fraction for render lerp |
| `G` | 9 u/s² | a bit lighter than Earth: 1.25–1.75 s flights to the pot read as "wheee… squish" |
| `VMAX` | 14 u/s | full-pull speed: full-pull reach 23.4 u (best angle ≈ 44°); the farthest pot edge is ≤ 15.6 u |
| `PULL_MAX` / `PULL_MIN` | 1.8 / 0.3 u | big visible band; a smaller pull cancels. The nearest pot needs ≈ 0.87 u (2.9 × PULL_MIN), the farthest ≈ 1.35 u at 45° |
| `PULL_DOWN` / `PULL_FWD` | 1.4 / 0 u | Tinker stays ≥ sling.y − 1.4; can't be pulled in front of the fork |
| `PUFF_VY`, `PUFF_T` | 3.2 u/s, 0.45 s | umbrella: only when vy ≤ 3.2 (a tap while still shooting up is ignored and not used up), then vy = 3.2 |
| `PUFF_DRAG` | 0.8 /s | soft float while the umbrella is open: vx keeps e^{−0.36} = 70 %; the lift is 0.48 u instead of 0.57 u, the fall after it starts slower. Still extends the flight (+0.3 u or more, unit test); the smart-umbrella adult lands 89 % vs 81 % never popping (Normal) |
| `TILT`, `ROT_RATE` | 0.7, 7 /s | rot eases toward 0.7 × the velocity angle (nose follows the arc); < 0.05 rad per sub-step |
| `SQUASH_W`, `SQUASH_Z`, `SQUASH_V` | 17 rad/s, 0.32, 12 u/s | `tinker.squash`: damped spring; release −0.35 (stretched by the twang), touchdown `clamp(|vy|/12, 0.25, 1)` — a high lob squashes more than a flat shot |
| `WOBBLE_W`, `WOBBLE_Z` | 11 rad/s, 0.18 | `dock.wobble`: the moss pot's spring, kicked to 0.6 × impact |
| `BUMP_E`, `CLOUDLET_R` | 0.7, 0.42 u | cloudlet = circle bounce off a moving circle (normal part of the relative velocity × −0.7), then a 0.5 s tumble |
| `LAND_KEEP`, `FRICTION` | 0.3, 5 u/s² | touchdown keeps 30 % of vx relative to the pot, then slides to a stop; Tinker rides the drifting pot |
| `PLOP_SQUASH`, `PLOP_RATE` | 0.75, 6 /s | after a puddle splash he sits down to `FOOT·0.75` |
| `R_TINKER` + `R_GEM` | 0.45 + 0.35 u | generous shell pickup radius 0.8 u |
| `FOOT`, `LAND_PAD` | 0.45, 0.15 u | body centre → bottom; landing counts within `hw + DIFF.landPad` (Easy 0.45 = his paw on the rim; Tinker's body radius is 0.45, so it still looks like he's on the pot) |
| `HILL_X`, `HILL_TOP` | 4.6, 1.2 u | a weak fling that comes down on the crate stack is a harmless flop = retry of the same shot (bubble kept) |
| `OUT_L` / `OUT_R`, `MAX_FLIGHT` | −1 / 17.5 u, 8 s | leaving the field sideways is a splash |
| `DOCK_TOP`, `DOCK_GLIDE`, `MIN_DOCK_DX` | 0.55 u, 0.9 s, 5 u | moss top; the pot glides (smoothstep) to its next spot; never closer than 5 u to the sling. Every pot (incl. drift) keeps its left edge > `HILL_X + 0.4` (unit test) |
| `LAND_T` / `PLOP_T` / `FLOP_T` | 1.2 / 1.2 / 0.8 s | outcome display times; still-pulled shells finish flying in during these |
| `SHELL_BOB`, `SHELL_BOB_T`, `GOLD_P` | 0.06 u, 2.2 s, 0.125 | shells hover gently (pulled ones stop bobbing); 1 in 8 is gold (3 points) |
| `CLOUDLET_SPEED`, `CLOUDLET_Y`, `CLOUDLET_CLEAR_*` | 0.5–0.9 u/s, 2.5–5.5 u, x 5.4 / y 5.2 | slow drift with wrap; cloudlets climb over the sling |
| `SHELL_Y`, `SHELL_MIN_X`, `SHELL_GAP` | 1.0–6.8 u, 4.4 u, 0.9 u | shells in the calm play band, off the crates, spaced out |
| `ARC_ANG`, `ARC_APEX`, `ARC_WAIT` | 34°–62°, 6.5 u, 1 s | solution-arc angles, max apex, expected aim time |
| `POINTS` | shell 1, gold 3, land 2, daisy +3, streak +1/step (max +4) | |
| `LOOP_CAP`, `LOOP_HW`, `LOOP_AMP`, `LOOP_PREVIEW`, `LOOP_PERIOD` | 3, 6 %, 15 %, 8 %, 6 % per loop | after floor 4: smaller, faster-drifting pots, fewer dots; the shed pot drifts (0.3 u × loop) over a range 2 u wider; +1 cloudlet on cloud-free floors from loop 2 |

Suggested renderer use: `scaleY = 1 − 0.22·squash`, `scaleX = 1 + 0.15·squash`; pot `scaleY = 1 − 0.12·wobble`.

## 3. Floors and difficulty

`LEVELS` (pot centre `x` range incl. drift, `hw` half width, drift `amp` / `period`, cloudlets, preview dots):

| zone | name | x | hw | bull | drift | cloudlets | PREVIEW | idea |
|---|---|---|---|---|---|---|---|---|
| shed | Potting Shed | 8.4–9.8 | 2.25 | 0.5 | still | 0 | 40 | a big still pot close by, the whole flight visible |
| fern | Fern Glasshouse | 7.4–13.4 | 1.5 | 0.42 | 0.55 u / 8 s (slow) | 0 | 28 | the pot starts to drift |
| pond | Lily Pond Balcony | 7.8–14.0 | 1.35 | 0.36 | 0.8 u / 6 s | 1 | 19 | one sleepy cloudlet |
| roof | Rooftop Rain Garden | 8.2–14.4 | 1.15 | 0.32 | 0.95 u / 5.4 s | 2 | 14 | two cloudlets, smaller pot |

`DIFF`:

| | landings / floor | hearts | heart back every | pot width | daisy | drift | preview | cloudlets | landPad | magnetEvery | magR |
|---|---|---|---|---|---|---|---|---|---|---|---|
| easy | 6 | 6 | 8 shells | ×1.4 | ×1.2 | ×0.5 | ×1.6 | one fewer (pond 0, roof 1), ×0.8 speed | 0.45 u | 3 | 2.9 u |
| normal | 9 | 3 | 20 shells | ×1 | ×1 | ×1 | ×1 | as table | 0.15 u | 4 | 2.5 u |
| hard | 9 | 3 | 25 shells | ×0.85 | ×0.85 | ×1.25 | ×0.75 | +1 where cloudlets exist, ×1.2 | 0.15 u | 5 | 2.2 u |

Effective Easy floor 1: pot hw 3.15 u (6.6 u wide, centre 8.4–9.8 → left edge ≥ 5.25), 64 dots (3.8 s: the dots
always reach the pot), landing window ±3.6 u. Flight time to the pot 1.28–1.52 s (floor 1), up to 1.76 s (roof).
Tuning history (this fork): floor 1 started at x 7.0–10.5 / hw 1.9 / Easy pad 0.15 → the sim kid landed 85 % on Easy
floor 1; x 8.4–9.8, hw 2.25 and Easy `landPad` 0.45 → **95 %** (tried in between: pad 0.4 → 90 %; + hw 2.1 → 92 %).

## 4. Magnet power-up (the twist)

State: `magnetBubble` (null or `{id, x, y, px, py, t}`), `magnetOn` (this flight / the next one is magnetised),
`magnetShots` (flings left incl. the current one), `magR` (= `DIFF.magR`), `shotsSinceMagnet`.
Events: `magnet {x, y, shots, id}` (bubble picked up; also emitted by `giveMagnet()`), `magnetPull {id, x, y}`,
`magnetEnd`, `launch {power, magnet}`, `fly {…, pulled}`. Stats: `magnets`, `magnetShells`.

**Schedule.** `shotsSinceMagnet` starts at `magnetEvery − 1`; each new shot (not a flop retry) while no magnet is
active adds 1; a bubble is placed when `magnetShots === 0` and `shotsSinceMagnet ≥ magnetEvery`, then the counter is
reset to 0 (also at `magnetEnd`). So the first bubble is on shot 2; a missed bubble comes back `magnetEvery` shots
later; after a magnet ends the next bubble is `magnetEvery` shots after the last magnet fling. A missed bubble
disappears when the shot ends (kept for a flop retry). Bubble placement never failed in the tests (0/72 due shots).

**Placement.** While generating the shells, the perfect arc (release after `ARC_WAIT`, parked pot) is traced; the
bubble goes on a random path point with arc fraction in `BUBBLE_F` = 0.15–0.4 (by flight time), x ≥ `BUBBLE_MIN_X`
3.6 and y in the shell band; the arc shells are then placed ≥ `SHELL_GAP` from it. The perfect shot picks it up in
100 % of the cases (unit test, 40 floors × diffs; sim: 100 %).

**Pickup.** Tinker within `R_TINKER + BUBBLE_R` = 0.85 u → `magnetOn = true`, `magnetShots = MAG_SHOTS` = 3 (this
flight included). At each flight outcome (land, splash or flop) a magnetised flight ticks `magnetShots` down; at 0
`magnetOn = false` and `magnetEnd` is emitted right after the outcome event.

**Pull.** Every step of a magnetised flight, each shell within `magR` of Tinker becomes `pulled` (`magnetPull`) and
gets a sideways kick `MAG_KICK` = 4 u/s perpendicular to the way it is about to travel (`v_T + dir·MAG_SPEED`), on the
side away from Tinker. Then it steers home **in Tinker's frame** (so it can catch a fast-moving pup):

    u = v − v_T
    u += (dir · MAG_SPEED − u) · (1 − e^(−MAG_STEER·h))      MAG_SPEED 6 u/s, MAG_STEER 6 /s (time constant 0.17 s)
    v = v_T + u;   x += v·h

(DESIGN wrote the law in world coordinates `v += (dir·S − v)·…`; in the world frame a shell behind Tinker would never
catch him at 10 u/s, so the frame-relative form is used.) It is collected at the normal radius 0.8 u. Measured: pull →
collect 0.33 / 0.38 / 0.47 s (p10 / median / p90, bot game) and 0.36–0.54 s in the unit test; every path bulges
0.19–0.41 u away from its straight chord (a visible curve). Pulled shells carry `vx, vy` for the renderer's trail.

**After the outcome.** Shells still pulled when Tinker touches down keep homing on him with the same law (his velocity
from his p* positions) during the land / splash / flop phase and count (`fly {pulled: true}`) when they arrive; the
few left at the end of the phase are collected before the next shot (`_collectPulled`), so nothing ever hangs in the
air (unit test over whole bot games). `predictShot` counts them at the outcome (`res.shells`, `res.ids`,
`res.pulled`), and the ids match what the real game collects.

**Payoff.** Magnet flights (one carrying `magnetShots > 0`, or the one with a bubble out) get `MAG_EXTRA` 2–3 extra
off-arc shells at `MAG_EXTRA_D` 1.3–min(2.3, magR − 0.3) u from the perfect arc — out of reach of a plain flight
(≥ 1.25 u from the whole path), kept only if the perfect magnetised shot really pulls them in (2.53 per magnet flight,
100 % taken by the perfect shot). Shells per flight: plain ≈ 2.4 (kid) / 3.4 (adult) / 4.6 (bot 1) → magnet ≈ 7.2 / 7.4 / 7.7.

`preview()` points carry `magnet` (true from the step the flight is magnetised) so the renderer can colour the dots.
`giveMagnet()` (debug): `magnetShots = 3`, `magnetOn = true` while aiming (returns false otherwise).

## 5. Shells

`_makeShells` picks an angle in `ARC_ANG` and a target ±0.35·hw around the pot spot, solves the speed with
`solveSpeed`, rejects arcs with apex > 6.5 u or > 97 % of full speed or near a cloudlet, traces the perfect shot, puts
the bubble on it if due, places 3–5 shells on it (jitter ≤ 0.12 u), verifies the perfect shot takes them all and
lands, adds 1–2 bonus shells 0.95–1.5 u off the arc (umbrella / other angle) and the magnet extras.
Result (`playtest.js reach`): 0 % fallback, 3.6–3.7 arc shells per shot, the solution collects all and lands 100 %,
bumps a cloudlet in 0 % (easy) / 8 % (hard) of cloudlet shots. `world.solution = {pull, angle, T, landX, wait, size: 1}`.

## 6. Weather (screen px)

`setLevel(zone, {instant})` (old floors fade out over 0.7 s), `setHorizon(groundPx)`, **`setUnit(pxPerU)`** — bursts
fall at the world's 9 u/s² (default unit = h/9; the renderer should pass its `unit`). Sprites: `p_drop p_streak
p_ripple p_splash p_petal p_leaf p_mote p_mist p_sparkle p_star p_puff p_spark p_glow p_shell`. Cap 180 particles,
ambient ≤ 130 (`RESERVE` 50 for bursts). Counts at 960×540 × area factor (0.7–1.4):

| floor | ambient | motion |
|---|---|---|
| shed | 22 `mote` + 3 drips (`drop`) + 2 `shell` | motes: a soft random-walk velocity (accel ±14 px/s², damping 0.8 /s, a slight settle), stay in the lamp beam x 42–93 %, twinkle; drips swell at a leak for 1.2–3.5 s, let go, fall with g and leave a `ripple` on the floor |
| fern | `mist` far 7 (sky, 5–9 px/s, α ≤ 0.34) / mid 5 (back) / near 2 (front, bottom 14 %, α ≤ 0.3) + 9 creeping `drop`s (sky) + 2 `shell` | wisps drift right with a slow bob; condensation drops stick 0.3–1.6 s, then slide 18–40 px/s for 0.4–1.2 s |
| pond | `streak` rain: back 38 (α 0.3–0.5, stops at the ground line) + front 10 (α 0.18–0.32) at 520–680 px/s, slant 0.08; 6 `ripple`; 4 `petal`; 2 `shell` | rain at terminal speed (constant velocity, `rot` along the travel); ripples grow 4 → 24–38 px and fade over 0.8–1.3 s on/below the ground line; petals fall 22–36 px/s with sway, spin and flip |
| roof | back 52 + front 14 streaks at 640–820 px/s, slant 0.3 × gust; 7 `ripple`; 5 `leaf`; 2 `shell` | gust factor `1.05 + 0.3·sin(0.7t) + 0.15·sin(1.9t + 1.3)` tilts the rain and pushes the leaves (60–110 px/s sideways) |

Front-layer rain alpha ≤ 0.32 (`FRONT_RAIN_A`, test ≤ 0.35) so it never hides Tinker or shells.

Bursts (`burst(kind, x, y, n, opts)`):
- `plop` — a `splash` crown (pops up, grows, fades in 0.45 s) + n `drop`s thrown up (apex 0.25–0.8 u) on 9 u/s² arcs,
  dying where they come back to the ground + 2 `ripple`s expanding along the ground.
- `fly` — n `sparkle`s with drag + one swelling `glow`.
- `land` — n `petal`s popped up across `opts.width`, 0.8 g + air drag 1.8 /s, tumbling and flipping; vanish at `y + opts.fall`.
- `bump` — n `star`s spinning outward + n/2 `drop`s shaken off (gravity).
- `puff` — umbrella pop: n `drop`s flicked from the umbrella rim (0.55 u above Tinker) outward over the upper half
  circle, falling under g, tilted a little backwards by `opts.vx/vy` + one `puff` (back layer).
- `magnet` — max(6, n) electric-blue `spark`s in an even ring, drag 4.5 /s + a `glow`.
- `zip` — n (default 3) small quick `spark`s (0.2–0.32 s) at a pulled shell.
- unknown kinds are ignored.

## 7. Bot

1 g everywhere: for angles 30°–70° (5° steps) **plus the shell-arc angle** (`world.solution.angle` — the line the shells
and the bubble sit on, which a person can see) it solves the speed with `solveSpeed` for the pot position predicted at
landing (3 iterations when the pot drifts; first guess 1.6 s), replays with `predictShot` (bubble pickup and magnet pull
included) and re-aims once. Score: land +100, daisy +8, shell points ×6, **bubble +30**, cloudlet bump −40, small
angle/centre preferences. Error σ: angle (1 − skill)·28°, power (1 − skill)·46 %. Umbrella when the prediction says
"short" and an umbrella now would land (skill ≥ 0.3). Think 0.4–0.9 s, pull animated over 0.5 s. `stats.magnetPlans`.

## 8. Playtest numbers (2026-12-25)

Unit test (`run.js`): bot land rate skill 1 / 0.85 — easy 98.5 / 97.5 %, normal 98.5 / 96 %, hard 99.5 / 85 %; skill-1
bot takes 36/36 bubbles; casual kid (σ 0.9 u) on Easy floor 1: shot 1 97 %, shot 2 93 %, shot 3+ 98 %; 10 simulated
minutes ≈ 2.5 s (2-core box).

`playtest.js` (sim kid ≈ 5–6 y: thinks 2–4.5 s, σ 1.0 u, 12 % weak releases, aims through the bubble half the time;
kid4 ≈ 4 y: σ 1.35, 20 % weak):

| Easy floor 1 (Potting Shed) | land | finishes floor 1 | game over there | time to finish |
|---|---|---|---|---|
| kid | **95 %** | 100 % | 0 % | 45 s (p90 54) |
| kid4 | 90 % | 100 % | 0 % | 61 s (p90 73) |
| kid, Normal | 81 % | 82 % | 18 % | 78 s |

Seconds per floor, immortal (median) and landing rate shed / fern / pond / roof:

| player | diff | s per floor | land |
|---|---|---|---|
| kid | easy | 48 / 60 / 61 / 86 | 90 / 75 / 67 / 59 % |
| kid4 | easy | 58 / 83 / 98 / 126 | 80 / 64 / 59 / 41 % |
| adult | easy | 28 / 28 / 28 / 29 | 100 / 100 / 99 / 94 % |
| adult | normal | 43 / 43 / 48 / 60 | 97 / 94 / 86 / 73 % |
| adult | hard | 46 / 46 / 60 / 72 | 92 / 91 / 75 / 61 % |
| bot 0.85 | normal | 36 / 40 / 41 / 50 | 95 / 90 / 86 / 76 % |

Mortal games: kid on Easy survives the 15-min cap in 11/12 games (median level 14); adult Normal median 801 s, level 15.
Magnet per 10 min (immortal): kid easy 14 pickups of 17 bubbles (82 %), 53 % of flights magnetised; adult normal 21 of
21 (98 %), 49 %; bot 1 hard 22 / 22, 43 %. Shells per flight plain → magnet: kid 2.4 → 7.2, adult 3.4 → 7.4, bot 1 4.6 → 7.7.
Umbrella (immortal, Normal): smart 89 %, never 81 %, spamming it 38 % — spam is not an exploit (it pops too early).
No NaN / stuck flights in any sim run.
