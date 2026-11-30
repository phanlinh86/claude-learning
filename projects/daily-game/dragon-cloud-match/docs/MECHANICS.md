# Sora's Sky Nest — mechanics and motion model

Code: `game/js/world.js` (SSN.CONFIG, SSN.DIFFICULTY, SSN.World), `weather.js`, `bot.js`, `rng.js`.
Tests: `node tests/unit/run.js` (40 tests). Playtest sim: `node tests/sim/run.js` (`--runs N`, `--try '{json}'`). Contract: `DESIGN.md` §5. Units: px on the 960×540 stage, seconds, radians, y down.

## 1. Simulation loop
- `update(dt)` adds `dt` to an accumulator and runs fixed sub-steps of **1/120 s** (at most 240 per call, so a tab-out never freezes the page). `alpha = leftover / step` ∈ [0,1).
- Sora and flyers save `prevX/prevY/prevRot` at the **start** of each sub-step → the renderer draws `prev + (cur − prev)·alpha`.
- Everything random comes from `SSN.RNG(seed)` (mulberry32): decks from the main stream, flyer wobble from a forked stream (`rng.fork('fx')`), so visual randomness never changes the boards. Same seed + same taps on the same sub-steps → identical event stream (tested).

## 2. Board layout
Cards fit `cols×rows` into `BOARD {180,76,720,392}` with a 12 px gap, centred:
`h = min(124, (392 − 12·(rows−1))/rows)`, `w = min(availW, h·a)` with `a = 0.86` for big cards and `a = 1.0` (square) when h < 100 px — small cards get the biggest finger target. Results:

| Season | Grid | Card w×h | Grid size |
|---|---|---|---|
| Spring | 4×3 | 105×122 | 456×390 |
| Summer | 4×4 | 89×89 | 392×392 |
| Autumn | 5×4 | 89×89 | 481×392 |
| Winter | 6×4 | 89×89 | 594×392 |

`card.x, card.y` = **top-left** (like BOARD); `cx, cy` = centre. Hit test grows each card by 6 px (half the gap), so a tap between two cards still lands on one.

## 3. Card motion
- **Deal** (from the right along the conveyor): each card starts with its left edge at x = 1000 (off-screen). Column `c`, row `r` waits `0.07·c + 0.03·r` s (left column first: it has the longest way), then slides for 0.55 s. Offset for progress p:
  - `p < 0.75`: ease-out cubic `−O + (D+O)(1 − p/0.75)³` → arrives at the overshoot `−O = −9 px` with zero speed;
  - `p ≥ 0.75`: half-cosine back `−O·(½ + ½cos πq)` → zero speed at both ends. Position and velocity are continuous (no pop). Whole deal: 0.82 s (4×3) … 0.99 s (6×4).
- **Flip**: a linear parameter runs 0→1 in `flipTime = 0.22 s`; `flip = easeInOutCubic(param)`; the renderer squashes by `|cos(π·flip)|`. `lift = 6·sin(π·param)` px — the card rises at mid-flip and lands softly.
- **Wiggle** (wrong pair): a damped sine, `wiggleX = 6·e^(−τ/0.16)·(wiggleT/0.45)·sin(2π·7·τ)` px, plus `wiggleRot` = 0.05 rad with the same shape. ~3 visible shakes, |x| ≤ 6 px, exactly 0 at the end (the linear factor removes any final snap).
- The wrong pair stays visible for `missDelay` (≥ wiggleTime) and then flips back. A **3rd tap** closes it immediately (`flipBack` event) and still counts.
- **Match**: cards go `matched` (glow; `pop = popT/0.5`), then `gone` after 0.5 s.

## 4. Sora (baby dragon) — damped spring steering + wingbeat
`a = k·(target − x) − 2ζ√k·v` with **k = 34 s⁻²** (ω ≈ 5.8 rad/s ≈ 0.93 Hz) and **ζ = 0.78** (one small overshoot, then rest). The wing power is limited to **2400 px/s²** and the speed to **680 px/s**, so a long trip accelerates, cruises, and brakes — never a teleport (max 5.7 px per sub-step, tested). HOME → far right card ≈ 1.1 s.
- **Target**: the gutter corner beside the last tapped card (never over its egg) for 2 s after the tap; otherwise HOME (120,200). Clamped to y 96…446 (below the HUD).
- **Hover bob**: the *target* moves ±4 px at 0.8 Hz; the spring follows it, so at rest there is only a smooth bob, no jitter (2nd difference tested).
- **Banking**: `rot → clamp(0.55·vx/680, ±0.35)`, exponential smoothing (8 s⁻¹). Always |rot| ≤ 0.35 (tested over 5 min of play).
- **flap** (0..1, effort — replaces the rocket flame): target `0.15 + 0.6·|a|/2400 + 0.35·speed/680` (accelerating/braking is hard work; cruising still needs beats), smoothed at 6 s⁻¹ (≈ 0.2 s), 0 when asleep. Hover ≈ 0.15–0.3, long trip > 0.6 (tested).
- **wingPh** (rad): `wingPh += 2π·(wingHzIdle 3 + wingHzBoost 4 · flap)·dt` → ≈ 3.6 Hz hovering, up to 7 Hz on a long trip (tested: trip rate > hover + 1.5 Hz). It is smooth (it integrates a smoothed rate), so frames never stutter. Renderer: `dragon_0` when `sin(wingPh) > 0` else `dragon_1`, body offset `−cos(wingPh)·wingBob` (**wingBob = 3 px**: the downstroke lifts the body). Asleep the beat slows to 0 over 1.2 s (wings folded). The lift sag is purely visual (renderer), so the physics stays jitter-free.
- **happy** (on a match, 0.9 s; on level clear, the whole celebration): a loop-the-loop offset `(R sin θ, ∓R(1−cos θ))`, R = 20 px, with the spring 5× stiffer so it really traces the circle; it loops downwards when there is no room above.
- **oops** (on a costly miss without a shield, 0.8 s): a startled hop kick (0, −220) px/s; the spring brings it back. Not on a blocked miss — the bubble took it.
- **sleep** (game over): flies down to (196,440) → body bottom ≈ y 476 on the cloud floor (FLOOR_Y 478), next to Puffle.

### Shield bubble (twist)
- **Earn**: `eggs += 2` per match; each time `eggs` crosses a multiple of **shieldEvery = 10** (every 5th pair): no shield → `shield = true`, `shieldUp {x,y}`, `stats.shields++`; already shielded → `timeLeft += shieldSpare (3 s)` (capped at timeLimit), `shieldSpare {s}`. `shield01 = (eggs % 10)/10` is the HUD meter (shows 0, .2 … .8; empties on the 10th egg).
- **Brave bonus**: while the shield is up a match scores `10 + braveBonus 5 = 15` (`match.brave = true`). The match that creates the shield is not brave.
- **Block**: a costly miss (one card was turned up before) with a shield → `shield = false`, `stats.blocks++`, events `miss {ids, broke:false, lost:0, blocked:true}` then `shieldBlock {x,y}`; no time lost, the season stays perfect.
- **Lifetime**: carries over between levels; `reset()` clears it (and `eggs`).
- **shieldScale** (0..1.2): when it appears, a spring `s'' = −170·(s − 1) − 2·0.5·√170·s'` from 0 → overshoot to **1.15** at ≈ 0.2 s, within 2 % of 1 at ≈ 0.43 s (a soap bubble "blooping" into shape). On a pop it shrinks linearly to 0 in **0.12 s** (a burst is abrupt; the weather `bubble` burst covers it). `shieldT` = seconds since it appeared or popped.
- **shieldWob** (px, |·| ≤ 8): rim spring `w'' = −220·w − 2·0.16·√220·w' + 220·0.006·(|a| − |a|_slow)`, where `|a|_slow` is |Sora's acceleration| low-passed at 6 s⁻¹ — i.e. it is driven by the *change* of acceleration (starts, stops, turns), not a steady push. Lightly damped (≈ 4 wobbles, ≈ 2.4 Hz). Kicks: +140 px/s on `shieldBlock`, +70 px/s on `shieldUp`. Renderer: e.g. `scaleX 1 + wob/52, scaleY 1 − wob/52`.

## 5. Flyers (matched eggs → Puffle's nest)
Exact ballistic solution, no integration drift. Soft "floaty" gravity **g = 1100 px/s²** (was 1500 for the gems). The apex is chosen first: 70 px above the higher of start / NEST but never above y = 96 (HUD), and always ≥ 12 px above the start; then `vy₀ = −√(2g·(y₀ − apex))`, `T = (−vy₀ + √(vy₀² + 2g·Δy))/g`, `vx = Δx/T`. `x(t) = x₀ + vx·t`, `y(t) = y₀ + vy₀·t + ½gt²`. Flight time **0.71–0.92 s** over all card positions; it lands exactly at NEST (92,322) at t = T (tested ≤ 1 px).
- **Wobble, not spin**: `rot(t) = A·(1 − 0.45·t/T)·sin(ωt)`, A = ±0.2…0.3 rad (random sign), ω = 2π·2.2…3 Hz. Starts at 0 (upright like on the card), |rot| ≤ 0.3, crosses zero both ways (tested), slightly calmer as it settles into the nest.
- The twin egg leaves 0.12 s later. On landing: `eggLand {kind}`, Puffle `eat` for 0.45 s (`eaten++`), then back to idle / happy (after a clear) — never while asleep.

### Puffle squash (cloud jiggle)
`squash'' = −260·squash − 2·0.22·√260·squash'` (ω ≈ 16 rad/s ≈ 2.6 Hz, lightly damped → ≈ 3 jiggles), semi-implicit Euler at 1/120 s. Each landing egg adds `squash' += 1.2 s⁻¹` → peak ≈ 0.07 for one egg; the twin 0.12 s later can stack, so it is clamped to **±0.12** (the velocity into the clamp is dropped, so it never sticks). Settles < 0.003 within 2 s (tested). Renderer: `scaleX 1 + squash, scaleY 1 − squash` about the bottom-centre (positive = squashed down by the egg).

## 6. Difficulty and timer
Rules recap: a match = **10 points** (+5 brave bonus while shielded), `+matchBonus` s (capped at timeLimit), 2 eggs. `streak` counts consecutive matches (stats only) and resets on **any** miss. A miss where neither card had been turned up before is free (`miss {broke:false, lost:0}`). A **costly** miss (one card had been seen) → pops the shield if there is one, otherwise costs **missTime** s (never below 0.5 s left from a miss alone, so a miss never ends the game by itself) and the season is no longer perfect (`miss {broke:true, lost}`). Clear: `round(5 × ceil(timeLeft) × accuracy) + 50 if perfect`, accuracy = min(1, pairs / pair-attempts) (tidy bonus, kept from the fork). `hurry` once at 10 s left, `tick {s}` at 5…1 (at most one per step, so a −2 s miss never double-ticks). `timeLimit = time[season] × max(loopMin, loopMul^loop)`.

| | time [spring, summer, autumn, winter] s | matchBonus | missTime | missDelay | missLock | peek (6 pairs) + per extra pair | next year |
|---|---|---|---|---|---|---|---|
| **easy** | 145, 220, 295, 370 | 6 s | 1.5 s | 1.0 s | 1.0 s | 2.5 s + 0.25 s | ×0.9 (min 0.75) |
| **normal** | 70, 95, 120, 145 | 1.5 s | 2 s | 0.8 s | 0.6 s | 1.8 s + 0.15 s | ×0.75 (min 0.6) |
| **hard** | 22, 28, 35, 42 | 1 s | 3 s | 0.6 s | 0.45 s | 1.2 s + 0.10 s | ×0.85 (min 0.6) |

Why Easy got more time: in the fork a costly miss only cut the combo; now it costs a second. The 4-year-old model makes ≈ 110 costly misses in a 6-season run (≈ 9 are blocked by bubbles), so with the old 105/160/215/275 s it cleared Spring only 93 % (Winter 38 %). Raising Easy to 125/190/255/320 s brings it back above the target. Normal and Hard keep their clocks: the missTime makes them sharper for sloppy play while a careful adult is barely touched (≈ 6 costly misses per year).

**Playtest retune (applied, `docs/reports/playtest.md`):** Easy missTime 1 → 1.5 s and time 125/190/255/320 → 145/220/295/370 (4-year-old 98/94/91/81 %, year-2 Spring/Winter 78/58 %; fast spammers lose ground, so memory matters more and a bubble block is worth 1.5 s). Normal time 60/80/100/120 → 70/95/120/145 and the next-year squeeze 0.6/0.5 → 0.75/0.6 (6-year-old 94/84/73/49 %, year 2 no longer a cliff). The tables below are the pre-retune runs.

**Sim results** (`node tests/sim/run.js`, 100 runs per cell, high-speed 1/30 s sub-step; clear % of year-1 seasons Sp/Su/Au/Wi, then Y2 Winter):

| model | easy | normal | hard |
|---|---|---|---|
| 4-year-old | **97** / 89 / 83 / 71 %, Y2 Wi 42 % | 12 / 0 / 0 / 0 % | 0 % |
| 4-year-old (low memory) | 65 / 31 / 13 / 2 % | 6 % Sp | 0 % |
| 6-year-old | 100 % all, 8 seasons | 86 / 66 / 38 / 12 % | 3 % Sp |
| casual adult | 100 % | **100 / 100 / 100 / 100 %** (time left in Winter ≈ 79 %) | 94 / 91 / 86 / 72 %, Y2 Wi 33 % |
| kid mashing (random, 0.4–0.7 s) | 89 / 62 / 34 / 14 % | 12 % Sp | 1 % Sp |
| spam (random, 0.15 s) | 94 / 81 / 67 / 47 % | 42 / 8 / 0 / 0 % | 3 % Sp |
| Bot skill 0.2 / 0.5 | 100 % / 100 % | 99 / 96 / 82 / 76 % / 100 % | 28 % Sp / 99–98 % |

Shields: the 4-year-old earns ≈ 9.6 bubbles per game and nearly all of them (9.4) block a costly miss; the casual adult earns ≈ 8 (7.5 blocks, 5.7 spares on Easy); a perfect-memory bot earns 1 and then only collects +3 s spares. Memory always out-scores mashing (Easy score p50: 4-year-old 1555, adult 6478, spam 701, mashing 381) thanks to the tidy bonus, the brave bonus and the perfect bonus; on Easy a fast random spammer can still clear Spring (94 %), which is fine for a toddler-friendly mode.

## 7. Weather (`SSN.Weather`)
Cap 260 particles; ambience never exceeds ~80, bursts evict the oldest ambient particle when full.
- Petals / leaves: terminal fall speed (petals 18–36 px/s, leaves 24–44 px/s), a wind drift to the left, and a **pendulum sway** `x = x₀ + A·sin(ωt)`; the tilt follows the swing (`rot ∝ cos ωt`) and `flipX = cos(tumble·t)` gives the 3-D tumble (|flipX| clamped ≥ 0.2).
- Snow: 3 depth layers (4–6 px at 12–20 px/s, 8–11 px at 24–34, 13–17 px at 40–54) → parallax.
- Summer: sun motes (slow drift up, twinkle, 5–10 s life) + 2 butterflies on a Lissajous path, `flipX` = facing × wing flap.
- Cloudlets (`steam(x, y)`): every 2.6–4.6 s per vent (`setVents`), 2–3 soft puffs (22–34 px, sprite `steam`) that rise slowly (15–28 px/s, light drag 0.35 s⁻¹), drift right with the breeze (10–18 px/s + a ±4 px/s sway), grow ×1.5–1.9 and fade in (20 % of life) / out (last 40 %) over 3–4.5 s; layer `room`.
- Bubble burst (`burst('bubble', x, y, n)`, n clamped to 8–12, default random 8–12): tiny bubbles (7–14 px, sprite `bubble`, layer `front`) puff out at 50–110 px/s (biased 40 px/s upward), then buoyancy −300 px/s² against drag 2.6 s⁻¹ → they rise at a terminal ≈ 115 px/s, sway ±3–6 px at 1.2–2 Hz, pop in over the first 10 % of life and fade over the last 45 % of 1.0–1.4 s. Used on `shieldBlock`.
- Bursts: `sparkle` (radial, drag 4.5 s⁻¹, grow-then-shrink), `spark` (drag + gravity 600 px/s²), `confetti` (launched up 260–560 px/s, gravity 520 + quadratic drag → flutters down at ~60 px/s with a sideways sway and tumble).
- Season change: the old season fades out over 1.5 s while the new one trickles in from the top (`{instant: true}` refills at once).

## 8. Bot
Sees a card when `flip ≥ 0.5` (own flips, wrong pairs, the peek). Each sighting is kept for good with probability `skill`, else forgotten after 1–4 s; good memories also slip at (1 − skill)·3 %/s. Strategy: known pair first; else an unknown card, then its known twin or another unknown. Delay 0.25 s (skill 1) … 1.4 s (skill 0) ± 20 %. Skill 1 clears the whole year on Normal in ≈ 43 s; skill 0.3 clears Easy Spring 30/30; skill 0.8 clears level 1 on every difficulty (tested). The bot does not need to know about the shield.
