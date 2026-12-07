# Tansy's Dino Egg Dash — Mechanics

Code: `game/js/world.js` (TD.World), `game/js/weather.js` (TD.Weather), `game/js/bot.js` (TD.Bot).
Contract: DESIGN.md §5.1–5.4. Units: 1 u = one lane width, seconds, y up; lanes x = −1, 0, +1; z = s − dist (Tansy at z = 0).

**Test commands** (run from `projects/daily-game/fox-dino-run`):
- `node tests/unit/run.js` — 27 unit tests, ≈ 6 s (determinism, jump, lanes, collisions, scoring, levels, light curves, lantern,
  visibility fairness, track fairness, bot, weather).
- `node tests/sim/sim.js [levels] [seeds]` — pacing: seconds and hits per level for bot skill 0.5 / 0.9 / 1.
- `node tests/sim/playtest.js --seeds N --maxT S --out name` then `node tests/sim/report.js name` — high-speed playtest with bots and
  player models (kid, kid5, adult, spammers, idlers).
- `node tests/sim/explore.js [seeds] [names]` — CONFIG A/B patches; `node tests/sim/windows.js` — jump timing windows;
  `node tests/sim/oracle.js --sample <model> <diff> <seeds>` — was each hit avoidable?; `node tests/sim/kidprobe.js` — why kids get hit.
  (Results go to `tests/sim/results/`, not committed.)

## 1. The twist — a day in Dino Valley (day → night visibility)

Each level is one time of day: zone 0 **Misty Dawn**, 1 **Sunny Noon**, 2 **Golden Sunset**, 3 **Starry Night**; after the night a new
day (loop) dawns, a bit faster. `CONFIG.zones[z]` holds `[start, end]` pairs that are interpolated by level progress `p` with smoothstep
`s = p²(3 − 2p)`:

| zone | light (0..1) | vis (u) | lantern (0..1) | speedK | what it feels like |
|---|---|---|---|---|---|
| 0 dawn | 0.78 → 1.0 | 20 → 34 | 0 | 1.0 | the mist lifts; far trail hidden at first |
| 1 noon | 1.0 | 36 | 0 | 1.0 | everything clear (the renderer shows z ≤ 36) |
| 2 sunset | 0.95 → 0.55 | 34 → 24 | 0 → 1 over p 0.5 → 0.68 | 0.97 | dimming; the lantern is lit at p = 0.5 |
| 3 night | 0.32 | 18 | 1 | 0.9 | lantern light only; a little slower |

World state (read every frame by the renderer):
- `world.light` — ambient brightness (darkness overlay alpha = 1 − light).
- `world.vis` — sight distance in u: objects with z ≥ vis are not drawn and the bot / player models ignore them.
- `world.lantern` — Tansy's lantern brightness.
- `world.tod` — continuous time of day `zone + progress` (0..4, wraps to 0 when a new day dawns). Pass it to `Weather.setTime`.
- `TD.World.lightCurve(zone, p)` → `{light, vis, lantern}` without the blend (tests / renderer previews).

**No jumps in the light:** at a level change the world remembers the current values and, for `lightBlend` = 3 s, eases (smoothstep of
time since the level started) from them to the new zone's curve. Tested: over two full days the largest change per 1/120 s step is
≤ 0.004 light, ≤ 0.12 u vis, ≤ 0.012 lantern. `gotoLevel(i)` and `new World({level})` snap all values (no blend).

**Events:** `lantern {on:true}` once, when the sunset reaches `lanternAt` = 0.5 (the lantern then eases 0 → 1 by p 0.68);
`lantern {on:false}` when a new day dawns (the lantern eases off over the 3 s blend). `gotoLevel` emits `lantern` if the on/off state
changed; the constructor sets it silently. The fork's `gravity` event is gone.

**Gravity:** every zone has `gk = 1` (g 19 u/s², jumpV 6.2 u/s → apex 1.01 u, airtime 0.66 s). The jump machinery stays
(`TD.World.jumpProfile(gk)`, `TD.World.pathY`, take-off gravity stored per jump, apex hang below gk 1) so a future zone could change it.

## 2. CONFIG (units → why)

| key | value | why |
|---|---|---|
| `step` | 1/120 s | fixed sub-step: lane spring (ω·dt = 0.22) and jumps exact & stable; `alpha` for render lerp |
| `stride` | 1.1 u | one 4-frame leg cycle; `hero.run += speed·dt/stride` → paws don't skate |
| `laneOmega`, `laneZeta` | 26 rad/s, 0.85 | lane spring: 1 lane in ≈ 0.15 s, overshoot < 0.001 u |
| `queueAt` | 0.35 u | a move while still > 0.35 u from the lane is queued (one slot); a move back reverses at once |
| `tiltMax`, `tiltRate` | 0.3 rad, 18 /s | lean `clamp(vx/8, −1, 1)·0.3`, eased |
| `jumpV`, `g` | 6.2 u/s, 19 u/s² | the "boing": apex 1.01 u (clears a log 0.42 u by 0.6), airtime 0.66 s |
| `jumpVexp`, `hang`, `hangV` | 0.35, 0.2, 1 u/s | only matter for gk ≠ 1 (unused now, kept from the fork) |
| `jumpBuffer` | 0.15 s | a press just before landing fires on landing (kids press early) |
| `squashDecay`, `stretchDecay` | 7 /s, 8 /s | renderer envelopes 0..1 |
| `accel` | 2.6 /s | speed eases to its target; a stumble reads in ≈ 0.3 s |
| `chapterRamp`, `zoneSpeedK`, `loopSpeedK` | 0.08, 0.06, 0.1 | +8 % over a level, +6 % per zone, +10 % per day |
| `zones[z].speedK` | 1, 1, 0.97, 0.9 | slower when it gets dark (fair sight without shrinking vis) |
| `stumble`, `stumbleSlow` | 0.6 s, 0.55 | soft slow-down after a bump |
| `invuln` | 1.6 s | blink time: long enough to pass the row you hit |
| `ouchT`, `happyT` | 0.8 s, 1.2 s | mood durations |
| `spawnAhead`, `removeBehind`, `firstRow` | 34 u, −3 u, 16 u | generation window (renderer shows z ≤ 36) |
| `maxSpeed` | 13 u/s | late-loop cap |
| `visReact`, `visPad` | 0.45 s, 2 u | fairness: `vis ≥ speed·(react + 0.45) + 2` → speed cap per difficulty (§4) |
| `lightBlend` | 3 s | light / vis / lantern ease from the previous level's end values |
| `lanternAt`, `lanternRamp` | 0.5, [0.5, 0.68] | sunset progress where the lantern is lit, and where it reaches full |
| `heroHalfW`, `heroH`, `hitZPad` | 0.28, 0.7, 0.2 u (playtest: 0.25 → 0.2) | Tansy's collision box (heroH: a puffball whose bottom is above it passes over) |
| `eggPoints`, `comboEvery`, `levelBonus` | 10, 10, 100 | scoring: +10 per egg, combo chime every 10, level bonus 100·(zone+1)·(loop+1) |
| `ballSpeed`, `ballWake` | 1.2–1.8 u/s, 1.5–3 s | puffball sideways roll (+10 % per zone after 2); wakes when z < speed·wake |
| `ballV`, `ballKick`, `ballRest` | 2.8 u/s, 1.2, 0.6 | first hop 0.30 u, restitution 0.6, steady hop 0.21 u — jumpable in every phase (≥ 220 ms window) |
| `goal` | easy 410, normal 530, hard 640 u | ≈ 66–74 s per level (×1.1 per day) |
| `difficulty` | see §6 | hearts, speed, react |
| `zones[z]` | gk, speedK, light, vis, lantern, patterns, gapK | see §1, §5 |
| `kinds` | see §3 | collision sizes (`tower` = rock stack / fern tree, `blocks` = fallen log, `ball` = puffball, `egg`) |
| `eggY` | 0.35 u | resting eggs float at Tansy's mid height |

## 3. Motion and collisions

| Motion | Model |
|---|---|
| Running | `speed → min(maxSpeed, visCap, D.speed·(1 + 0.06·zone + 0.1·loop)·(1 + 0.08·progress)·speedK)·(stumble ? 0.55 : 1)`, rate 2.6 /s; starts at 45 % (run-up) |
| Lane change | spring `a = ω²(lane − x) − 2ζω·vx`, semi-implicit Euler |
| Jump | `y += vy·dt − ½g·dt²; vy −= g·dt`; lands exactly on y = 0; `land {hard}` if \|vLand\| > 0.8·jv; squash `clamp(−vLand/jv, 0.3, 1)`; `stats.maxAir`, `stats.maxApex` |
| Puffball | waits rocking at x = ±1.9 until `z < speed·wake`, then a hop of 1.2·ballV; rolls across `x += vx·dt`, `rot += Δx/r` (r 0.31); `y` under g; on the floor `vy = max(0.6·\|vy\|, ballV)` + squash; `ballBounce {o, wall:false, z}` per floor bounce (z < 24); bounces off the far trail edge (\|x\| > 1.45) once (`vx = −0.9·vx`, `ballBounce {wall:true}`) |
| Knocked aside (log, puffball) | `vx ±2.2–3.2`, `vy 2.2–3.0`, `vs 1–1.8` (decays), spin 4–7 rad/s, restitution 0.35 (puffball 0.6), friction |
| Tower (hit) | stays, wobbles `rot = 0.3·e^(−4t)·sin(16t)`, passed through |
| Egg | floats at y = 0.35 rocking; `taken` → rises 2.2 u/s for 0.35 s, then gone |

Collisions (each sub-step): overlap = `|z| < d + 0.25` and `|x − hero.x| < w + 0.28`. Sizes: tower h 1.6 w 0.34 d 0.3 (never
jumpable), log h 0.42 w 0.44 d 0.18, puffball h 0.62 (= 2r, from ball.y) w 0.28 d 0.28, egg w 0.22 d 0.2.
- Egg taken if `|y − hero.y − 0.35| < 0.6` (jumping over a ground egg misses it; arc eggs need the jump).
- Obstacle hit if `hero.y < o.y + o.h − 0.05` — for puffballs also `hero.y + heroH > o.y + 0.05`. Hit: heart −1, stumble, invuln,
  mood `ouch`, combo 0, object `hit`. Hearts 0 → `gameOver`, speed eases to 0 over ≈ 1 s.
- Combo: +1 per egg; an egg of a row you already took one from that gets past resets it; skipping a whole row does not.
- Levels: `levelUp {level, zone, bonus, gk}`, +1 heart (up to max) with `heartGain`, mood `happy`.

## 4. Fairness

**Visibility** (unit test, 20 simulated minutes per difficulty, loops 0–3, every zone and progress): every obstacle is seen
(z < vis) for at least `react + 0.45 s` before it reaches Tansy (z ≤ d + hitZPad). Guaranteed two ways:
1. the vis table + `speedK` keep `vis ≥ v·(react + 0.45) + 2` for the top speed of every zone in loops 0–3 (also checked statically);
2. a hard cap `visCap = (min vis − visPad)/(react + visReact)` = (18 − 2)/(react + 0.45): Easy 10.3, Normal 12.8, Hard 15.0 u/s
   (Hard is bound by maxSpeed 13) — so even endless late loops stay fair.

| | shortest sight measured | needed |
|---|---|---|
| Easy | 2.22 s (night, day 4) | 1.55 s |
| Normal | 1.73 s (night, day 4) | 1.25 s |
| Hard | 1.45 s (night, day 4) | 1.07 s |

**Track rules** (unit test over 20 min per difficulty), with gk = 1 everywhere the fork's gravity "easing rows" are gone:
- obstacle rows ≥ `minGap = vEst·(react + 0.5·air) + 2.5 u` apart (actual gap `minGap·gapK·U(1, 1.3)`); `vEst` = speed at the end of
  that level, or the previous level's end speed for rows in the first 4 s of a level (the speed is still easing down after sunset →
  night). After landing from a jump over a row, Tansy always has ≥ `react` s before the next one.
- two rows that need a jump in the same place (an all-lane `blocks3` before/after a low row) ≥ `vEst·air + 2 u` apart.
- never 3 lanes of towers within any 2 u; always a free lane; a two-lane switch never needs < 0.5 s (Easy/Normal); every free lane
  reachable (`time ≥ 0.12·k + 0.25 s`).
- an arc's take-off point ≥ 1.5 u past the previous obstacle row; an obstacle row keeps `0.6·minGap` after an egg run.

## 5. Track generation

`rng.fork('track')`; rows while `nextS < dist + 34`. `_rowInfo(s)` predicts which level Tansy will be in at `s`.

| Pattern | Contents | Zones |
|---|---|---|
| `tower1` | rock stack / fern tree in 1 lane; 40 %: 3 lure eggs in a free lane | all |
| `tower2` | towers in 2 lanes, never 3; free lane within one lane of the previous free lane (Easy/Normal); 60 % lure | 1+ |
| `blocks1` | a log in 1 lane | 1+ |
| `blocks3` | logs in all 3 lanes (must jump; not on Easy before zone 2); 50 %: 4 eggs on the jump arc over one lane | 1+ |
| `ball` | a puffball waiting at one side | 2+ |
| `eggArc` | a log + 6 eggs exactly on the jump path, apex over the log, at the predicted speed (`arc: true`, `arcS` = take-off point) | 1+ |
| `eggLine` | 5–8 eggs in one lane, 1.2 u apart | all |
| `eggZig` | 6–8 eggs 1.5 u apart, changing lane every 2 | all |

Weights: dawn `tower1 5, eggLine 3, eggZig 2` (gapK 1.35) — towers + eggs only; noon adds `tower2 2`, logs and arcs (gapK 1.15);
sunset adds puffballs (gapK 1.2); night everything (gapK 1.25 after the playtest, roomier in the dark); sunset `ball` weight 2 (playtest: 3 → 2). Easy: `tower2` weight halved.

**First level — easy for a 6-year-old:** Easy 5.5 u/s, 6 hearts, only single towers and eggs (nothing to jump), gapK 1.35 → an obstacle
row on average every ≈ 3.2 s, never closer than 1.5 s (unit test); mist hides only z ≥ 20 u = 3.6 s ahead. Lure eggs point to the free
lane. A heart comes back at every new level.

## 6. Difficulty and pacing

| | Easy | Normal | Hard |
|---|---|---|---|
| hearts | 6 | 3 | 3 |
| speed dawn / noon / sunset / night (start of level, +8 % by its end) | 5.5 / 5.8 / 6.0 / 5.8 | 7.0 / 7.4 / 7.6 / 7.4 | 8.4 / 8.9 / 9.1 / 8.9 |
| react (row gap ≥ v·(react + 0.5·air) + 2.5) | 1.35 s (playtest: 1.1 → 1.35) | 0.8 s | 0.62 s |
| visibility speed cap | 10.3 u/s | 12.8 u/s | 13 (maxSpeed) |
| goal per level (×1.1 per day) | 410 u | 530 u | 640 u |

Measured seconds per level (`node tests/sim/sim.js 5 4`, bot skill 1):

| | dawn | noon | sunset | night | dawn, day 2 |
|---|---|---|---|---|---|
| Easy | 72.0 | 67.7 | 66.0 | 67.5 | 71.7 |
| Normal | 73.1 | 68.8 | 67.1 | 68.6 | 72.9 |
| Hard | 73.5 | 69.2 | 67.5 | 69.0 | 73.3 |

## 7. Bot (TD.Bot)

**Eyes:** only objects with `z < world.vis` exist for the bot (dangers, eggs, arc take-offs, jump checks), like a player.
Lanes (every 0.1 s, look-ahead `speed·(1.2 + skill)`): tall obstacle met within 0.75 s +1000 (further +25); low obstacle +5 (puffball +14
at its predicted x; +40 if too close); −3 per reachable egg; +2.5 per lane change; +1000/+30 for a tall/low thing in a lane it crosses.
Jumps: for low obstacles within `speed·(air + 0.4 + delay)` it runs a tiny look-ahead sim of "no jump" / "jump after my delay" / "a bit
later" and jumps at the latest moment that still clears. Arc eggs: jumps at `arcS`.
Skill: delay `(1 − skill)·0.4 s ±30 %`, jump timing error σ `(1 − skill)·0.18 s`, attention lapses `(1 − skill)·0.22·(2 − light)` per
object (more in the dark), shorter look-ahead.

Measured: skill 1 — 0 bumps in 10 min on every difficulty (unit test, 2 seeds each; 8 levels). Skill 0.5 ≈ casual — 0.2–1.2 hits per
level (most at sunset / night), Normal game over in ≈ half the runs within 5 levels. Player models (6 seeds, 300 s): kid on Easy
0.67 hits at dawn, reaches the sunset in 83 %; adult on Normal ≤ 0.5 hits per level. 10 simulated minutes (Hard, bot 0.9) ≈ 0.2 s.

## 8. Weather (TD.Weather)

API: `new TD.Weather({width, height, seed})`, `setHorizon(y)`, `setLevel(zone, {instant})` (aliases `setZone`, `setSeason`),
**`setTime(tod)`** (call every frame with `world.tod`: drives the sunset fireflies and switches the zone itself if `floor(tod)` changed),
`resize(w, h)`, `update(dt, speed)`, `burst(sprite, x, y, n, opts)` (opts `{speed, life, size, gravity, spread, up, spin, layer, drag,
angle, glow}`), `particles[]`, `ambient {tint, shimmer}`. `setGravity` was removed.

Particles: `{sprite, x, y, size, rot, flipX, alpha, layer:'back'|'front', glow}` in screen px; `glow: true` on fireflies → draw them
above the darkness overlay; dragonflies also carry `flap2` (0.5..1 wing buzz).

| zone | ambient (per 960×540, scaled by area 0.8–1.35) | motion |
|---|---|---|
| dawn | `mist` 7, `pollen` 14 | wide wisps (90–170 px) drifting sideways 5–12 px/s low over the far floor (horizon → 22 % down), wrap; pollen sways and floats |
| noon | `dragonfly` 5, `pollen` 10 | dragonflies hover (jitter) 0.6–2.2 s, then dart (critically damped spring, ω 7) to a new spot at the sides; crossing only through the sky; `rot` = heading |
| sunset | `leaf` 14, `firefly` 0 → 8 | leaflets fall as pendulums (slower at the turns) with a tilt; fireflies fade in over the last 40 % of the level |
| night | `star` 44, `firefly` 26 | stars twinkle above the horizon with a slow sky drift; fireflies wander (two sines) and blink (mostly dim, bright pulse every 1.8–4 s) |

Every ambient particle fades out in the centre lane band near Tansy; front-layer ones also stay ≤ 0.55 alpha. Below the horizon things
stream outward with the run speed. Count always < 160 (tested with bursts at 1280×540, 960×540, 560×1600, 720×1000).
Sprites: `dust, sparkle, dragonfly, pollen, mist, leaf, star, firefly, puff, ring` (DESIGN §4.3).

## Playtest changes (2026-12-07, `docs/reports/playtest.md`)
`difficulty.easy.hearts` 5 → 6, `difficulty.easy.react` 1.1 → 1.35, `hitZPad` 0.25 → 0.2, `zones[2].patterns.ball` 3 → 2,
`zones[3].gapK` 1.1 → 1.25. Easy kid model (5–6 y) finishing a full day: 23 % → 72 %; Normal/Hard unchanged; skill-1 bots still ≈ 0 hits;
the oracle found 0 unavoidable hits. (Patch: `tests/sim/patches/proposal.json`.)
