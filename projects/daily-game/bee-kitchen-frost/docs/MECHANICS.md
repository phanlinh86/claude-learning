# Bizzy's Frosty Kitchen — mechanics and tuning

Code: `game/js/world.js` (simulation), `game/js/weather.js` (particles), `game/js/bot.js` (autoplayer).
Contract: `docs/DESIGN.md` §5. Tests: `node tests/unit/run.js` (31 tests, ~10 s). Playtest: `node tests/sim/run.js --n 60`
(tables in `tests/sim/results/shipped.md`); tuning candidates: `node tests/sim/sweep.js 40 cand.json …`.

## 1. Simulation frame
- Fixed sub-step **1/120 s** with an accumulator. `update(dt)` takes any dt (capped at 0.25 s), and `alpha` = leftover / step.
  Every moving thing saves `prevX/prevY/prevZ` at the start of each step, so the renderer can interpolate.
- Deterministic: the seeded `BKF.RNG` is split with `fork()` into a world stream (spawns, landing spots, flake kinds,
  flutter) and a jelly stream (moods, wander spots). That way the jelly AI never shifts where flakes come down.
- Ground plane + height: `x, y` = ground point (shadow), `z` = height above it. All collisions are circles on the ground.

## 2. Tuning table

### CONFIG (shared)
| Key | Value | Unit | Why |
|---|---|---|---|
| step | 1/120 | s | smooth, deterministic, cheap (10 sim-minutes with bot + weather ≈ 1.4 s) |
| introTime / clearTime | 1.2 / 2.6 | s | zone banner / celebration |
| bizzyR | 18 | px | half of her ~36 px body at 72 px drawn size |
| accel | 1800 | px/s² | 0 → 230 px/s in 0.13 s: quick, not instant |
| brake | 1100 | px/s² | 230 → 0 in 0.21 s with a **≈ 23 px glide** (the panda had 1900 / 14 px). Flying, not walking |
| arriveR / arriveSafety | 6 / 0.85 | px / × | arrive profile `v ≤ √(2·brake·0.85·d)`: no overshoot (measured ≤ 1 px) despite the glide |
| hoverZ / hoverBob / hoverHz | 26 / 4 / 1.6 | px, px, Hz | body floats above the shadow with a slow, breathing bob |
| hoverEase / sleepEase | 9 / 2.2 | 1/s | base height follows its target (dips, take-off) / settles for a nap in ≈ 1 s |
| catchDip / dipRate | 7 / 6 | px, 1/s | a little "grab" dip on every catch, back up in ≈ 0.5 s |
| flapHz / flapHzMove | 5 / 4 | cycles/s | `walk` = flap phase: 5 cycles/s hovering, 9 flat out |
| beatTick | 0.25 | s | a `step` event (wing-beat tick) this often while moving, for little air puffs |
| bankAcc / bankEase | 2200 / 10 | px/s², 1/s | bank = eased lean from horizontal acceleration (full accel ≈ 0.8) |
| faceDeadZone / walkMin | 25 / 20 | px/s | no facing flicker; below walkMin she is `idle` (hovering) |
| hurtTime / knockBack / hurtBrake | 0.8 / 260 / 800 | s, px/s, px/s² | ≈ 42 px knock-back that slides out |
| invulnTime / hitForgive | 2.5 / 10 | s / px | safe blink; jellies must overlap 10 px before a pinch (kind hitbox) |
| shieldEvery / shieldBonus | 10 / 25 | flakes / pts | the twist |
| shieldInvuln | 1.0 | s | after a block: just enough to fly clear |
| shieldKnock / shieldJellyKnock | 150 / 320 | px/s | small push for Bizzy (no hurt), big bounce for the jelly (≈ 64 px slide) |
| pickR | 40 | px | generous catch radius for small fingers (playtest: was 34; kids stopped just beside flakes) |
| catchZ / airZ | 70 / 8 | px | catchable below 70 px (most of the fall, ≥ 1.1 s per flake); `air` catch when z ≥ 8 |
| fallV / dragZ | 62 / 3.0 | px/s, 1/s | snowflake terminal speed and how fast it is reached (95 % in 1 s) |
| dragXY | 0.9 | 1/s | the outward puff slows: most of the travel is in the first second |
| swayAmp / swayHz / swayRise | 12–20 / 0.7–0.9 / 0.6 | px, Hz, s | pendulum sway, building up once drag wins |
| spinRate / spinTilt | ±0.9 / 0.35 | rad/s, rad | slow spin + a tilt that follows the swing |
| spoutZ | 134 | px | spout height above the maker's ground point (330 − 196) |
| blowVz | 110–170 | px/s | upward puff: rises 15–35 px, then flutters down; flight 3.1–3.4 s |
| landMin / landMax | 120 / 300 | px | landing ring around MAKER |
| popZ | 70 | px | pop-up flakes appear this high and flutter straight down (≈ 1.4 s) |
| popDelay | 3.6 | s | the floor refills gently |
| flakeSpacing / flakeEdge / flakeTop | 56 / 26 / 116 | px | flakes never stack, stay ≥ 26 px inside ARENA (> max sway), never under the HUD |
| flakeFromBizzy / Jelly / Obstacle | 150 / 60 / 60 | px | pop-up spot rules (relaxed ×0.6 after 30 failed tries) |
| flakeObsPad | 26 | px | maker-flake landing clearance from collider edges (always reachable) |
| extraFlakes | 4 | flakes | field ≤ flakes still needed + 4 |
| blinkTime | 2 | s | renderer shrinks a melting flake in its last 2 s |
| g | 900 | px/s² | only the honey pot's hop now (heavy, no drag) |
| rumbleTime / blowCount / blowJitter / firstBlow | 0.9 / 2–4 / ±20 % / ×0.55 | s, n | readable hum before a blow |
| jellyR / jellyAccel / jellyCapFrac | 16 / 700 / 0.5 | px, px/s², × | jellies can always be outrun |
| jellySepDist | 46 | px | soft repulsion; plus a hard 2-pass relaxation so they never overlap |
| jellyEnterTime / FirstDelay / Gap / SpawnMin | 0.9 / 0.6 / 2.5 / 300 | s, px | harmless wobble-in from the rim, far from Bizzy |
| chaseTime / wanderTime / wanderMul | 3–6 / 2–4 / 0.7 | s, × | mood spells |
| wobble / wobbleHz | 0.2 / 1.2 | ×, Hz | small sideways weave |
| squashHz / squashDamp / squashGain | 2.4 / 0.3 / 0.5 | Hz, ζ, × | squash spring (jiggles 3–4 times after a kick) |
| squashHop / squashBump / jellyStride | 6 / 9 / 40 | 1/s, 1/s, px | kick per hop (one hop per 40 px) / per knock-back |
| dizzyTime / jellyKnock / jellyFriction / afterPinchAway | 1.5 / 140 / 5 / 300 | s, px/s, 1/s, px | after a bump it wanders off first: no pinch chains |
| flakeBase / flakeStep / flakeMaxCombo | 10 / 2 / 10 | pts | flake = 10 + 2·min(10, combo) |
| clearBonus / perfectBonus / honeyLife | 50 / 50 / 14 | pts, s | |

### DIFFICULTY (per zone counter / fridge / freezer / icebox)
| | Easy | Normal | Hard |
|---|---|---|---|
| hearts | 5 | 3 | 3 |
| Bizzy speed (px/s) | 230 | 230 | 235 |
| jellySpeed (px/s) | 34 / 38 / 42 / 46 | 50 / 58 / 66 / 74 | 70 / 80 / 90 / 100 |
| jellies | 1 / 1 / 1 / 2 | 1 / 1 / 2 / 3 | 2 / 2 / 3 / 4 |
| goal (flakes) | 12 / 14 / 16 / 18 | 24 / 26 / 28 / 30 | 24 / 26 / 28 / 30 |
| blow (s) | 9 / 8 / 8 / 7 | 9 / 8 / 8 / 7 | 8 / 7 / 7 / 6 |
| flakesOnField / flakeLife (s) | 3 / 20 | 2 / 11 | 2 / 9 |
| comboWindow (s) | 6 | 2.6 | 2.2 |
| chaseFrac | 0.2 | 0.5 | 0.6 |
| honeyEvery (s) | 8–12 | 18–26 | 22–32 |
| wanderPinch / loopJellies | false / 0 | true / 1 | true / 1 |

Loops (after the Ice Cellar): jelly speed × min(1.35, 1.1^loop) (still ≤ 0.5 × Bizzy), goal + 2·loop, and from loop 3 one
more jelly per loop (max +2) on Normal/Hard.

Why this retune (vs. the panda fork): the shield gives ≈ 1–2 free bumps per Normal zone, so Normal got one more
jelly from the Fridge on (1/2/2/3) and a longer song (24–30); jellies are a touch slower to compensate for the
glide. Flakes now take ≈ 3 s to come down (and are catchable for > 1 s of it), so blows come a little more often
(9/8/8/7 s). Easy keeps the 5 hearts and harmless wandering jellies, with slightly slower jellies (34–46 px/s ≈ 1/6 of Bizzy).

### Measured (`tests/sim/run.js --n 60`, shipped tuning)
| player | diff | counter clear | loop cleared | s/zone median (co/fr/fz/ib) |
|---|---|---|---|---|
| 4-year-old model | easy | **100 %** | 95 % | 54 / 56 / 67 / 72 |
| casual adult | normal | 100 % | **78 %** (fails at freezer 7 %, icebox 13 %) | 44 / 46 / 51 / 50 |
| casual adult | hard | 93 % | 8 % | 43 / 44 / 48 / 48 |
| title bot (0.8) | normal | 100 % | 98 % | 44 / 46 / 49 / 49 |
| perfect bot (1) | normal | 100 % | 100 % | 43 / 45 / 48 / 50 |

Shields: ≈ 1.6 per zone for an adult on Normal (≈ 2 blocks/min), ≈ 1.1 per zone for the kid on Easy. About a third of
the catches happen in the air for adults (≈ 10 % for the kid, who mostly taps where the flake lies). Exploits:
standing still, hiding in a corner, under the spout or behind a prop never clears a zone on Normal; on Easy only
active sweeping strategies (zigzag, wide circles) win, which is fine for a 4-year-old.

## 3. Bizzy: flight
`wanted` = axis × speed (keyboard wins while held), or the direction to the finger × the arrive speed. Velocity moves
towards `wanted` by at most `accel·dt` per step (a constant-acceleration "approach"); with no input it slows at the
lower `brake`, which is the **glide**. The arrive speed `min(max, √(2·brake·0.85·(d − arriveR)))` is the speed she can
still stop from with that same soft brake, so she settles on the finger without overshooting (tests: ≤ 1 px).
Collision is unchanged: push out of every circle, remove the inward velocity, keep the tangential part (she slides
along Frostie and the props), same for the ARENA edges. Finger auto-steer aims at the tangent point of a blocking
circle (side remembered, so no flip-flop): finger behind Frostie → she flies round it in 1.8 s.

Hover: `z = zb + hoverBob·sin(2π·hoverHz·t)·(zb/hoverZ)`, where the base `zb` eases (rate 9/s) towards
`hoverZ − dip`, and towards 0 when she sleeps (rate 2.2/s; the bob fades with the base, so she lands softly). A catch sets
`dip = 7 px`, which decays e^(−6t). **Bank** = eased (10/s) `clamp(ax / 2200)`, with `ax` the horizontal acceleration this
step: she leans into a start or turn and flares back when braking, and flies level at cruising speed. `walk` (flap
phase) grows at 5 + 4·(speed/max) cycles/s while awake. `step` = a wing-beat tick every 0.25 s while moving.

## 4. Flakes: the flutter model
A snowflake is light: drag balances gravity at a low terminal speed. Linear drag gives a closed form, and the
simulation **evaluates the closed form at the flake's age** each step (exact, deterministic, no drift):
- vertical: `dvz/dt = −k(vz + V)` → `vz(t) = −V + (vz0 + V)e^(−kt)`, `z(t) = z0 − Vt + (vz0 + V)(1 − e^(−kt))/k`
  with V = `fallV` 62 px/s, k = `dragZ` 3/s. The fall time T is the root of z(T) = 0 (bisection after the apex).
  The fall speed never exceeds V (tests check it every step and that it reaches V).
- horizontal: drag `dragXY` 0.9/s on the outward puff: `p(t) = p0 + D·(1 − e^(−kh·t))/(1 − e^(−kh·T))`. The
  launch speed is chosen so the drift is **exactly D at t = T**: the flake lands on its planned spot (tests: 1e-6 px).
- sway: `x += A·sin(ω(t − T))·(1 − e^(−t/0.6))`, A = 12–20 px, ω = 2π·0.7–0.9 Hz. It is 0 at launch (it builds up as drag
  takes over) and 0 at touchdown, so it never moves the landing spot. `sway` = the phase ω(t − T); `spin` = slow
  rotation + `0.35·cos(phase)`, a tilt that is largest mid-swing, like a falling leaf.
- Maker flakes start at MAKER's ground point with z = `spoutZ` (drawn at SPOUT) and vz0 = 110–170 px/s (the puff).
  The landing spot is 120–300 px from MAKER, inside ARENA by 26 px (more than the sway), off every collider by 26 px
  and away from other flakes. Flight 3.1–3.4 s, of which ≥ 1.1 s is below `catchZ`.
- Pop flakes appear at z = 70 over their spot (vz0 = 0) and flutter straight down (sway in x only) in ≈ 1.4 s.
- Touchdown: z = 0, velocity 0, `state = 'ground'`, a `land` event. No bounce. `life = flakeLife + T`, so the melt
  clock starts at touchdown. When `age ≥ life` it melts: removed with `fade {id, x, y}` (the renderer shrinks it in the
  last 2 s, and weather `melt(x, y)` makes the droplets).
- Catch: `z < 70` and ground-point distance < 34 px. `flake.air` = caught at z ≥ 8.

## 5. Shield bubble (the twist)
Every caught flake does `toShield++` (counted over the whole run, not per zone). At 10: `toShield = 0`, and if no
bubble is up → `bubble.on = true` (`shieldUp {x,y}`, `stats.shields++`), else **+25** (`shieldBonus {x,y,score}`,
`stats.shieldBonus++` counts these bonuses). A harmful jelly touch (the same rule and hitbox as a pinch, outside
the safe time) while the bubble is up is a **block**: the bubble pops (`shieldPop {x,y}`, `bubble.popT = 0`,
`stats.blocks++`), the jelly goes dizzy and is bounced back at 320 px/s (it slides ≈ 64 px, then always wanders off
≥ 300 px first), Bizzy gets a 150 px/s push but **no** hurt state and keeps control, `invulnT = 1.0 s`, **no heart
is lost and the combo is kept**. The bubble survives zone changes and `gotoLevel`; `reset()` clears it and the count.
`bubble.t` counts up while it is on; `popT` counts up since the last pop (for the renderer's pop ring).

## 6. Jellies: seek + wander, sliding, wobble
Mood spells as before: a **chase** (3–6 s) seeks Bizzy, a **wander** (2–4 s, 0.7× speed) heads to a free spot; the next
spell is a chase with probability `chaseFrac`. Both use the same tangent-point steering and push-out slide as Bizzy,
so circling Frostie is a real escape. There is no `scared` state any more (Coco is gone). Separation: a soft repulsion
inside 46 px, plus a hard relaxation (2 passes per step, 4 at game over, and one after any nudge out of Bizzy) so
they never overlap.

**Squash** is a damped spring `s'' = ω²(s_rest − s) − 2ζω·s'`, ω = 2π·2.4 Hz, ζ = 0.3 (semi-implicit Euler, stable at 1/120 s):
- `s_rest = 0.5 · clamp(Δspeed/Δt / jellyAccel)`: speeding up stretches it tall (+), braking squashes it wide (−);
- every hop (each 40 px travelled) kicks `s' −= 6`: it lands squashed and rebounds tall, a jiggle that keeps going
  while it moves; a knock-back kicks `−9` (a big slump);
- clamped to [−1, 1]. Measured in play: −0.9…+0.7; once the jelly stops it rings down below 0.15 within 1.5 s.
Renderer: jelly_1 for squash < 0, jelly_2 for > 0, scaled by |squash|.

## 7. Weather (particles)
- Layers: `ground` (dust, ripples, mist, melt drops), `air` (motes, steam, snow, glints, frosty puffs), `front` (bursts).
  Cap 260; ambience never evicts, a burst may evict the oldest ambient particle. Ambient counts: counter 17,
  fridge 11, freezer 26, icebox 43 (sparse over the play area).
- **Counter:** 14 warm motes (slow drift, twinkle, 5–10 s life) + 3 steam wisps rising from the bottom edge. Steam
  rises with buoyancy that decays as it mixes, `y = y0 − v0(1 − e^(−kt))/k` (≈ 120–170 px), sways a little, spreads
  ×2.2–2.8 and fades in quickly, then thins out.
- **Fridge:** 7 mist puffs: cold air is heavy, so they stay in the bottom third and drift sideways at 8–16 px/s, big
  (90–150 px) and faint (α ≤ 0.26), slowly breathing in size, with 2.5 s fades. Plus 4 glints.
- **Freezer / Icebox:** snow in 3 depth layers (13/8/5 and 18/12/7 flakes): farther = smaller (5–7 vs 14–18 px), slower
  (12–20 vs 38–56 px/s), dimmer (α 0.35–0.5 vs 0.8–0.95), a pendulum sway that grows with nearness, wind drift and
  slow spin. Icebox adds 6 glints: still, with a sharp `sin⁴` twinkle and a slow spin, moving every 3–6 s.
- **Frosty puff** (`smoke`, every 1.4–2.4 s from SPOUT): leaves upwards, drag e^(−1.1t) slows it, then the cold air
  sinks a touch (+6–10 px/s²); it grows ×2.3–2.9 and fades over 2.2–3 s.
- **melt(x, y):** 2–3 droplets hop up 50–90 px/s and fall back under gravity onto their ground line (they soak in
  there), plus a small ripple. **drops:** a splash fountain. **bubble:** 14 droplets starting on a 30 px rim, flung
  outward with gravity, plus 5 sparkles. Droplet `rot = atan2(−vx, vy)`: the tail points back along the motion.
- Sparkle/spark/stars/confetti as before (radial drag bursts, a falling star fountain, confetti with quadratic drag
  fluttering at ~60 px/s).

## 8. Bot
It re-plans every 0.05 s (skill 1) to 0.6 s (skill 0) and acts on a stale jelly snapshot between plans (its reaction
delay). Its goal is the cheapest flake: distance + a penalty for jellies near the flake + a big penalty if it will melt
first. Fluttering flakes count at their landing spot (it reads the shadow and catches them on the way down). A honey
wins when a heart is missing. Harmful jellies inside the danger radius (60 → 130 px) push the steering away
(weight 0.15 → 2.4). With a bubble up that push is × 0.55 (it knows the next bump is free). It ignores jellies
while blinking safe. Aim noise up to 24 px at skill 0. Skill 1 clears the first loop on Normal in 10/10 seeds; the
skill-0.8 title bot survives 70 s on Normal in 8/8.

## Playtest retune (applied 2026-11-29)
From `docs/reports/playtest.md`: `pickR` 34 → 40, Easy `flakeLife` 14 → 20 (4-year-old model melt rate 48 % → 27 %), Normal `jellies` [1,2,2,3] → [1,1,2,3] (the second jelly at the Fridge was a cliff). From visual QA: with the bubble on, a jelly pops it at `bizzyR + jellyR + shieldReach` (14 px outside the colliders, no `hitForgive`), so a jelly never sits inside the drawn bubble.
