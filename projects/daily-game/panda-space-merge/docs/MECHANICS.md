# Bao's Comet Nursery — Mechanics

Code: `game/js/world.js` (PSM.World), `game/js/bot.js` (PSM.Bot), `game/js/weather.js` (PSM.Weather).
Tests: `node tests/unit/run.js` (31 tests, ~5 s). Sims: `node tests/sim/playtest.js [--n=8] [--pace=2] [--kid]` (~30 s),
`node tests/sim/deep_playtest.js --suite=all|bots|humans|spam|gravity|physics|patch [--patch=none,flat,strong,…]`,
`node tests/sim/diag_physics.js`.
World values are in units **u**, seconds, y UP; pod floor y = 0, inner walls x = 0 and x = 9 (DESIGN §2).
Egg `rot` / `w` use the world convention (counter-clockwise positive): draw with `rotate(-rot)`.

## 1. The twist: gravity per level

| # | zone key | Name | gK (Normal / Hard) | gK on Easy (`gEase` 0.25) | 10 u drop takes | fall cap u/s | bounce (restitution) | danger ignores a fresh egg for |
|---|---|---|---|---|---|---|---|---|
| 0 | `sunny` | Sunny Moonbase | 1.0 | 1.0 | 1.03 s | 16.0 | 0.15 | 1.00 s |
| 1 | `meteor` | Meteor Drizzle | 0.6 (floaty) | 0.70 | 1.34 s | 12.4 | 0.25 | 1.29 s |
| 2 | `breeze` | Solar Breeze | 1.3 (heavy) | 1.225 | 0.91 s | 18.2 | 0.15 | 0.88 s |
| 3 | `comet` | Comet Snow | 0.45 (very floaty) | 0.5875 | 1.55 s | 10.7 | 0.29 | 1.49 s |

Levels after Comet Snow loop in that zone (same g, no new `gravity` event).

**State.** `world.grav = { g, target, from, t, dur }` (mirrored in `getState().grav`, plus `getState().g` = current gK).
On `levelUp` (by score) and `gotoLevel(i)` the target becomes the zone's g (Easy: `1 + (g − 1)·(1 − gEase)`); if it
changes, `g` eases `from → target` with smoothstep over `GRAV_T` 1.5 s and **one** `gravity {from, to, level, instant}`
event is emitted (right after `levelUp`). A world created with `{ level: i }` starts at that g with no event.
Test hook `setGravity(gK[, instant])` (clamped 0.2–2; returns false and emits nothing if unchanged).

**Every gravity effect goes through `gravParams(gK)` + `integrateEgg(e, h, gp)`** — the one shared step function:

| Effect | Formula | Why |
|---|---|---|
| acceleration | `G·gK` (G = 22 u/s²) | the pull itself |
| fall-speed cap | `VMAX·max(0.55, √gK)` | floaty eggs drift down, heavy ones thump; never tunnels (≤ 0.19 u per step even at 2 g) |
| restitution | `REST + REST_LOW·max(0, 1 − gK)` = 0.15 + 0.25·(1 − gK) | floaty = a bit bouncier (balloon-like), heavy keeps the soft plonk |
| no-bounce threshold | `REST_MIN·√gK` | resting contacts never bounce at any g |
| rest dead-band / roll threshold | `REST_V·√gK`, `ROLL_MIN·√gK` | speeds scale with √g at low g; keeps a low-g pile settling as fast and dead still |
| danger: fresh egg ignored | `OVER_AGE / √gK` | a slow floaty drop that briefly sits high is not punished |
| Bao's jet/arm flap | `FLAP_HZ·(0.8 + 0.4·gK)` | heavy = working harder (0.98 → 1.32 × 2.4 Hz) |
| the pod "lifts" | shift lighter by > `HOP_DG` 0.2 → every resting egg `vy += HOP_VY` 2.5 u/s (once, at the shift start), skipped when the pile top is within `HOP_CLEAR` 1 u of the danger line | gives the shift a visible physical beat (hop ≈ 0.11–0.15 u, 4–6 px); the guard stops a near-full pod from being hopped over the line (playtest: 2 → 0 shift-caused rescues in 909 shifts) |

`predictDrop(x[, vx])` copies `grav` and eases it step by step with the same `stepGrav` + `gravParams`, so the drop
guide matches the live egg **bit for bit in free fall, also in the middle of a shift** (unit test: 1e-9 u along the
path) and the landing within 0.25 u on a real pile at each of the four gravities and mid-shift (unit test, 50 drops).
`stats.floatyDrops` counts drops made while gK < 0.8, `stats.heavyDrops` while gK > 1.1.

## 2. CONFIG (units → rationale)

| Key | Value | Unit | Why |
|---|---|---|---|
| STEP | 1/120 | s | fixed sub-step; a 16 u/s egg moves 0.13 u (< ¼ of the smallest r) |
| MAX_DT | 0.25 | s | longest `update()` slice (a background tab must not spiral) |
| NEST_W / WALL_TOP / DANGER_Y | 9 / 11.2 / 9.8 | u | DESIGN §2 |
| BAO_Y / HOLD_Y | 12.6 / 11.3 | u | Bao's body / held-egg centre |
| G | 22 | u/s² | weighty but soft eggs at 1 g (× gK per level) |
| VMAX | 16 | u/s | fall cap at 1 g (× max(0.55, √gK)) |
| PUSH_VMAX | 6 | u/s | landed eggs in contact never get flung faster (no squeeze launches) |
| AIR | 0.08 | 1/s | tiny linear drag |
| ITERS / FIX_ITERS | 8 / 4 | passes | PBD normal + friction passes, then normal-only clean-up |
| REST / REST_LOW / REST_MIN | 0.15 / 0.25 / 1.2 | – / – / u/s | plonk bounce; + floaty extra; no bounce below REST_MIN·√gK |
| MU / MU_S / ANCHOR_MAX | 0.4 / 0.6 / 0.02 | – / – / u | Coulomb friction; static between resting eggs; sticking-contact memory |
| ROLL_MIN / ROLL_RES / REST_SPIN / SPIN_DAMP | 0.6 / 1.6 / 8 / 0.3 | u/s, 1/s | rest vs roll (× √gK); spin damping rolling / resting / in the air |
| CONTACT_DAMP / REST_DAMP / REST_V | 0.6 / 3 / 0.08 | 1/s, 1/s, u/s | rolling / resting linear damping; rest dead-band (× √gK) |
| MARGIN / MERGE_GAP | 0.05 / 0.02 | u | broad-phase margin; equal eggs closer than r1 + r2 + gap merge |
| POP_VY / GROW_FROM / GROW_T | 2 / 0.75 / 0.3 | u/s, ×R, s | merged egg pops up gently and grows its radius (no explosions) |
| HATCH_POINTS / COMBO_T | 100 / 0.8 | pts / s | two Golden Sun eggs hatch a moon-chick; chain window |
| DROP_COOLDOWN / DROP_VX | 0.8 / 0.3 | s / × | calm pace (0.55 allowed spamming); Bao's vx carried by a drop |
| BAO_OMEGA / BAO_VMAX / NUDGE_SPEED | 11 / 14 / 8 | 1/s, u/s, u/s | critically damped follow (≈ 0.35 s across the pod) |
| FLAP_HZ | 2.4 | Hz | jet/arm cycle at 1 g (× 0.8 + 0.4·gK) |
| OVER_T / OVER_AGE / OVER_DECAY | 2.5 / 1 / 2 | s, s, × | danger timer; fresh egg ignored (÷ √gK); decay faster than growth |
| WARN_ON / WARN_OFF / RESCUE_N | 0.35 / 0.25 / 4 | – | warning hysteresis; eggs Beep takes away |
| BUMP_MIN / BUMP_GAP | 2 / 0.12 | u/s, s | egg–egg knock sound threshold / rate limit |
| **GRAV_T** | 1.5 | s | smoothstep gravity shift (gauge needle + banner time) |
| **HOP_DG / HOP_VY / HOP_CLEAR** | 0.2 / 2.5 / 1 | gK, u/s, u | lighter shift → resting eggs hop, unless the pile top is within 1 u of the line |
| **G_MIN / G_MAX** | 0.2 / 2 | gK | `setGravity` clamp |
| PREDICT_T / PATH_DT | 3 / 0.05 | s | longest predicted fall; guide path spacing |

`DIFF`: Easy pool 45/35/20, `gEase` 0.25, 2 rescues, goals × 0.75; Normal 35/30/22/13, `gEase` 0, 1 rescue, × 1;
Hard 30/28/20/14/8, `gEase` 0, 0 rescues, × 1.2.
`GOALS` = **150 / 400 / 700** (playtest: 750 made Solar Breeze the longest level), then **+500** per Comet Snow loop (`GOAL_LOOP`), rounded to 5: Easy 115 / 300 / 525 / 900,
Hard 180 / 480 / 840. The playtest (`docs/reports/playtest.md`) puts a casual Normal player at 68 / 70 / 73 s for the first three levels.

## 3. Contact solver (unchanged from the fork; why it is stable)

Position-based dynamics per 1/120 s sub-step: integrate (above) → 8 Gauss–Seidel passes that push overlapping pairs
apart (split by inverse mass, m ∝ r²), clamp to the floor/walls and apply position-level Coulomb friction (spin
included, solid disc) → contact anchors (sticking contacts remember ≤ 0.02 u leftover slip, so a deep pile does not
creep) → 4 normal-only passes → `v = Δx/h` (landed eggs capped at `PUSH_VMAX`) → restitution above the no-bounce
threshold → damping + rest dead-band (a resting egg slower than `restV` carries no velocity: a full pod is perfectly
still; it is not sleeping — every egg is solved every step). An egg with < 2 supports always rolls (no balancing on
one round egg). Broad phase: sort-and-sweep on x. Walls are infinite planes; eggs can never leave the pod.

## 4. Merges, hatch, combo, drop, danger, rescue (unchanged rules)

Equal kinds closer than r1 + r2 + 0.02 merge (one per egg per step, deterministic order) into the next kind at the
mass-weighted midpoint with `POP_VY` up and a radius that grows 0.75·R → R over 0.3 s. Two Golden Sun eggs → `hatch`
(+100 + combo bonus). Merges within `COMBO_T` chain (`combo` event, +combo − 1). `drop()` needs `canDrop`; if the spawn
point overlaps a landed egg it emits `blocked {x}` and keeps the egg. Danger: an egg above the line (age > OVER_AGE/√gK)
fills its timer; 2.5 s → Beep's rescue (4 highest eggs) or game over. Pool: kinds ≤ max(2, maxKind − 1) from the
world's `pool` RNG fork. The wind system (state, events, RNG fork, `setWind`, `windDrops`, `DIFF.wind`) is gone.

## 5. Bot

Think 0.35–0.8 s, sample 12 + 12·skill x positions, `predictDrop` each (gravity-aware, incl. a shift in progress),
score: on a twin +9 + k, a twin ≤ 1.5 u away and not above up to +6 + k, kind ± 1 +1.5, landing height −0.7·y,
burying a much smaller egg −1.5 per kind step, top near the line −25 −. Error: σ = 2.2·(1 − skill) u aim noise + a random
spot with probability 0.6·(1 − skill). Never picks a blocked spot. Skill 1 ≈ careful adult, 0.5 ≈ casual kid.

## 6. Sim results (2026-12-10)

`node tests/sim/playtest.js --n=8 --kid` (pace 2 s/drop ≈ a human):

| diff | skill | drops | score | level reached (Su/Me/Br/Co) | s per level: sunny / meteor / breeze | game length s | 1st warn @drop |
|---|---|---|---|---|---|---|---|
| easy | 1 | 225 | 1905 | 8/8/8/8 | 49 / 43 / 58 | 457 | 163 |
| easy | 0.8 | 186 | 1491 | 8/8/8/8 | 50 / 49 / 53 | 380 | 150 |
| easy | 0.5 | 168 | 1281 | 8/8/8/8 | 51 / 47 / 63 | 344 | 130 |
| normal | 1 | 136 | 1232 | 8/8/8/8 | 52 / 65 / 64 | 277 | 110 |
| normal | 0.8 | 114 | 930 | 8/8/8/5 | 57 / 59 / 73 | 233 | 95 |
| normal | 0.5 | 106 | 833 | 8/8/8/5 | 52 / 63 / 83 | 217 | 92 |
| hard | 1 | 94 | 891 | 8/8/8/3 | 61 / 65 / 58 | 193 | 91 |
| hard | 0.8 | 91 | 854 | 8/8/8/3 | 62 / 60 / 65 | 186 | 96 |
| hard | 0.5 | 79 | 644 | 8/8/7/0 | 63 / 60 / — | 162 | 77 |

**First-level safety** (Easy, skill 0.15 ≈ random drops, 16 games): the pile first touches the line after min **79**
drops (median 106); first danger warning after min 91 (median 117) — target ≥ 40 ✔. No egg left the pod or went NaN in
any sim game.

**How much the twist matters** (`deep_playtest.js --suite=gravity --n=12`, patch `flat` = 1 g everywhere, `strong` =
1 / 0.5 / 1.5 / 0.35): level times and survival stay within noise of `flat` (e.g. Normal bot 0.5: 53 / 57 / 76 s vs
53 / 57 / 68 s; kid-tap Easy reaches Comet Snow 12/12 vs 11/12). The pull changes the *feel* (fall time 1.55 s vs
0.91 s, bigger bounces when floaty) but not the difficulty, and the guide never lies (landing vs intent
|Δx| 0.02–0.04 u for the skill-1 bot at every g) — as intended for "gentle" gravity changes for kids.

**Physics at every g** (unit tests): low-g piles (0.45 g / 0.6 g, 8 piles each) settle a median 0.46 s / 0.95 s after
the last landing or merge (1 g ≈ 1 s); the slow tail (up to 4 s) is an egg rolling across the bumpy top of the pile,
slower in low gravity just like real life. Once calm, a pile is dead still at 16× (max < 0.05 u/s, moved < 0.05 u
over 5 s). Heavy 1.3 g and 2 g drops of kinds 8/7/6/5 onto a row of small eggs with 16 × `update(1/60)` per frame: no
tunnelling, worst transient overlap < 0.25 u, settled overlap < 0.03 u. 10 simulated minutes ≈ 1 s.

## 7. Weather (screen px, `PSM.Weather`, decor only)

≤ 160 particles, ambient ≤ 120 (× screen area 0.6–1.6), bursts dropped when full; on a zone change the old ambient
fades over 1.2 s while the new fades in. Sizes × k = min(W, H)/540. Front-layer ambient is sparse (≤ 12) and small (≤ 14 px·k).

| zone | ambient (at 960×540) | motion |
|---|---|---|
| sunny | 16 `twinkle` (sky) + 14 `sparkle` motes (back) + 3 tiny motes (front) | twinkles pulse in place; motes drift down-right 6–14 px/s with a wobble |
| meteor | 9 far + 7 near `meteor` (sky / back) + 8 `twinkle` | diagonal down-right at 150–340 px/s, staggered, fade in/out; 60 % leave a tiny sparkle; `rot` = heading − 45° (sprite points down-right) |
| breeze | 12 `ribbon` (sky / back) + 7 `streak` (back) + 6 `twinkle` | ribbons wave (sin) and drift right with breathing alpha; streaks sweep left → right at 300–480 px/s, fading in/out |
| comet | `stardust` 28 far (sky, 5–7 px) / 18 mid (back) / 6 near (front, 10–13 px) | pendulum sway, falling faster through the middle of each swing |

Bursts: `merge`, `hatch`, `land` (puff / stardust by zone), `rescue`, `level` (a shower of the new zone's sprites),
`gravity` (12 `twinkle`s ringing outward + `stardust`/`puff` drifting **up** when the pull got lighter — pass
`{ from, to }` — or **down** when heavier, + a glow). Particle `name` = file in `assets/default/particles/`,
`sprite` = `'p_' + name`.
