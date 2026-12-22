# Suki's Cupcake Reef — Mechanics

Code: `game/js/world.js` (SR.World), `game/js/weather.js` (SR.Weather), `game/js/bot.js` (SR.Bot), `game/js/rng.js` (SR.RNG).
Contract: DESIGN.md §5.1–5.4. Units: 1 u = one lane width, seconds, y up; lanes x = −1, 0, +1; z = s − dist (Suki at z = 0).
Forked from `../fox-dino-run/` (Tansy's Dino Egg Dash): same lanes, collisions, track generator and fairness rules. What changed:
a floaty **swim-hop**, the light is **ambience only** (vis = 36 everywhere), and the twist is the **magnet** power-up.

**Test commands** (run from `projects/daily-game/panda-reef-run`):
- `node tests/unit/run.js` — 32 unit tests, ≈ 10 s (API, determinism, lanes, swim-hop, collisions, pufferfish, cakes, levels, light
  curves, head-lamp, sight/track fairness, magnet cadence/safety/events/pull physics, bot, first level, bounded counts, weather).
- `node tests/sim/playtest.js --quick` — smoke run of the whole playtest pipeline (2 seeds × 120 s, ≈ 3 s).
  Full: `node tests/sim/playtest.js --seeds N --maxT S --out name`, then `node tests/sim/report.js name` — bots and player models
  (kid4, kid, kid5, adult, spammers, idlers); the summary also shows magnets per minute, the share of cakes pulled by the magnet
  and the time of the first magnet.
- `node tests/sim/sim.js [levels] [seeds]` — pacing: seconds and hits per level for bot skill 0.5 / 0.9 / 1.
- `node tests/sim/explore.js [seeds] [names]` — CONFIG A/B patches (e.g. `magnetOften`, `magnetLong`, `hopLow`);
  `NV=7 node tests/sim/windows.js` — hop timing windows; `node tests/sim/oracle.js <results.json>` / `oracle_level.js` — was each hit
  avoidable?; `node tests/sim/kidprobe.js` — why kids get hit. (Results go to `tests/sim/results/`, not committed.)

## 1. The swim-hop (water physics)

`jumpV` 5.25 u/s, `g` 13.125 u/s² (fork: 6.2 / 19). Closed form: apex `v²/2g` = **1.05 u**, airtime `2v/g` = **0.80 s** (fork 0.65 s).
The step `y += vy·dt − ½g·dt²` is exact for constant g, so the measured arc is a true parabola (constant second difference) and lands
exactly on y = 0. Why: in water everything should hang a little; a longer airtime also widens the timing window for kids.
`g` is the world's water "gravity" for everything: pufferfish bounces and knocked-aside objects are equally floaty.

| hop timing window (`windows.js`, take-off times that clear) | Easy | Normal | Hard |
|---|---|---|---|
| barnacle log (h 0.42) | 525 ms | 540–560 ms | 560–575 ms |
| pufferfish (3 drift speeds) | 270–340 ms | 300–360 ms | 320–400 ms |

Pufferfish: `ballV` 2.35 u/s (fork 2.8) so the hop heights stay the fork's under the lower g: wake-up hop `1.2·ballV` → 0.30 u,
restitution 0.6 down to the steady hop `ballV²/2g` = 0.21 u (a slower 0.36 s bounce rhythm). Never high enough to swim under (a hit
needs real vertical overlap, `heroH` 0.7), jumpable in every bounce phase (unit test over 13 phases).
Row gaps use the new airtime automatically: `minGap = vEst·(react + 0.5·air) + 2.5`, two must-hop rows ≥ `vEst·air + 2` apart, arc
cakes follow `jumpProfile(1)` (6 cakes on the hop path, apex over the log; one hop at `arcS` grabs them all).

## 2. The light of the day (ambience)

Each level is one time of day: zone 0 **Rosy Dawn**, 1 **Sunny Noon**, 2 **Golden Sunset**, 3 **Glowing Night**; then a new day
dawns, 10 % faster. `CONFIG.zones[z]` `[start, end]` pairs, smoothstep by level progress:

| zone | light | vis (u) | lantern (head-lamp) | speedK | feel |
|---|---|---|---|---|---|
| 0 dawn | 0.85 → 1.0 | 36 | 0 | 1.0 | soft pink morning water brightening |
| 1 noon | 1.0 | 36 | 0 | 1.0 | bright and clear |
| 2 sunset | 0.95 → 0.72 | 36 | 0 → 1 over p 0.5 → 0.68 | 1.0 | warm, dimming; the pearl head-lamp lights at p 0.5 |
| 3 night | 0.6 | 36 | 1 | 0.95 | cosy glow, never scary-dark |

- `world.light` → darkness overlay alpha `1 − light` (≤ 0.4 now). `world.vis` = 36 everywhere (= the renderer's draw distance; the
  field is kept so the renderer, the bot and the sims need no changes). `world.lantern`, `world.tod` (zone + progress) as the fork.
- Blend: for `lightBlend` 3 s after a level change the values ease from the previous level's end values (max change per 1/120 s step
  ≤ 0.004 light, ≤ 0.012 lantern — tested over two days). `gotoLevel` and `new World({level})` snap.
- Events `lantern {on:true}` at sunset p 0.5, `{on:false}` when a new day dawns.
- **Choices:** the fork's darkness slow-downs (sunset 0.97, night 0.9) existed only so far things stayed visible in the dark. With
  vis 36 the sunset is back to 1.0; the night keeps **0.95** because it has the densest pattern mix (tower2, blocks3 and pufferfish all
  at once) and is the 4th level a small kid reaches. The sight-fairness speed cap `(minVis − visPad)/(react + visReact)` is kept but
  is now ≥ 18.9 u/s, i.e. never binding (`maxSpeed` 13 is). The fairness unit test still measures every obstacle's sight time: shortest
  3.4 s Easy, 2.4 s Normal, 2.0 s Hard (need ≥ react + 0.45).

## 3. The twist — the magnet

### 3.1 Cadence and placement
- `playT` = seconds of play (phase `play`). A magnet should **reach** Suki at `_magNext`: the first at `magnetFirst` U(8, 12) s,
  then `magnetEvery` U(18, 25) s after the previous one's (estimated) arrival. Its own RNG stream (`rng.fork('magnet')`) → the
  generated rows are identical with or without magnets (unit-tested).
- It is spawned once `speed·(time left) ≤ magnetSpawnZ` 30 u, at z ∈ [14, 30] (≈ 4–5 s of warning) in a lane chosen at random
  among the safe ones, trying offsets 0, ±1.5, ±3, ±4.5 u; if no spot is clean it looks again 0.5 s later.
- **Safe spot** (`_magnetSafe`): no tower/log in its lane within ±`magnetSafe` 3 u, **and no tower/log in its lane for
  `speed·magnetAfter` (1.2 s) after it** (stricter than DESIGN's ±3 u: grabbing the magnet must never mean an instant dodge — the bot
  skipped half the magnets before this rule because a tower stood 3–5 u behind them); no log in any lane within ±1.5 u (never in a log
  row); no pufferfish row within ±4 u; no cake in that lane within ±1.2 u; never two magnets at once.
- **Never while active:** the interval (≥ 18 s) is twice the longest `magnetDur` (9 s), and as a guard a spawn is postponed (+1 s)
  if the active magnet would still run when the new one arrives. Measured over 12 min per difficulty: first arrival 7–12 s, gaps
  17–27 s, ≈ 2.7 magnets per minute of play, in every time of day (zone 0 too: the first level has towers, cakes and magnets only).

### 3.2 Pickup, timer, events
- Object `{id, kind:'magnet', lane-x, y = cakeY (+ a 0.06 u bob), s, z, rot (tilted ≈ 0.35 rad, rocking), …}` with a cake's
  collision box (`kinds.magnet` = `kinds.cake`: h 0.3, w 0.22, d 0.2); taken like a cake (`|y − hero.y − 0.35| < 0.6`: hopping over
  it misses it). A magnet never bumps.
- Pickup → `magnetGet {o, x, y, z}` then `magnet {on:true, dur}`; `world.magnet = {t, dur, warn}` with **t = seconds left**,
  `dur` = `difficulty.magnetDur` (Easy 9, Normal 7, Hard 6), `warn = t ≤ magnetWarn` (1.5 s). A second pickup refreshes
  (`t = dur`) and emits `magnet {on:true, dur, refresh:true}`. When t runs out (or on game over): `magnet {on:false}`, `world.magnet
  = null`. `stats.magnets` counts pickups. The taken magnet rises 2.2 u/s and moves with Suki for 0.35 s, then is gone.
- `world.giveMagnet()` (for `SR.debug.giveMagnet`): starts/refreshes a magnet as if picked up; emits only `magnet {on:true, dur,
  debug:true}` (no `magnetGet`, there is no object). `getState().magnet` = `{t, dur, warn}` or null.

### 3.3 The pull (velocity steering)
While a magnet is active every live cake with **−0.5 < z < `magnetReach` 9 u in any lane** gets `pulled = true` (and `swirl` ±1 = its
side of Suki). Once pulled it stays pulled — also after the magnet ends — so nothing freezes mid-water. Each sub-step, in the **world
frame** (x, y, s) with the target T = (hero.x, hero.y + 0.35, dist) moving at V_T = (hero.vx, hero.vy in the air, speed):

```
d = |T − P|,  n = (T − P)/d,  close = min(18, 6 + 3·d)                   (magnetClose [6, 18], magnetCloseK 3)
desired = V_T + n·close + perp·3·min(1, d/3) + ŷ·1.2·clamp((d − 1)/4, 0, 1)   (magnetSwirl, magnetLift)
|desired| ≤ speed + 10                                                     (magnetSpeedAdd)
a = 12·(desired − V), |a| ≤ 60 u/s²                                         (magnetGain, magnetAccel)
V += a·dt;  P += V·dt;  caught when d ≤ 0.35                                (magnetCatch)
```
`perp` = n turned 90° in the x–s plane, pointing to the cake's own side: cakes first swing **outward**, then curve in, and rise in a
small arc — a whirlpool, not straight lines. The closing speed is high from far away and drops near Suki so the last bit can still
turn (turn radius `v²/a` ≈ 0.8 u at 7 u/s). Why these numbers: 60 u/s² is a strong but visible tug (≈ 0.15 s to change 9 u/s); the
speed cap keeps every sub-step ≤ 0.2 u (no teleport); arrival ≤ 0.8 s keeps the swirl readable and the whole row in one "whoosh".
Measured (unit test grid: 3 lanes × 11 depths × 2 heights × 3 difficulties × 3 levels × Suki still / in a side lane / mid lane
change / mid hop): **every cake arrives in ≤ 0.61 s**, accel ≤ 60, step ≤ (speed + 10)·dt, side-lane paths bend > 0.08 u off the chord.
- Pulled cakes ignore obstacles, are never dropped behind Suki (the "missed" rule and `removeBehind` skip them; they also survive a
  level change), and a 2 s fail-safe would collect a stalled one (never triggered). Caught → `cake {o, x, y, z, variant, points,
  combo, pulled:true}`, `stats.pulled++`; **the combo continues** (a pulled cake counts exactly like a normal one). During game over a
  pulled cake that arrives just vanishes (no score).
- Per-object fields the renderer can use: `x, y, z, s` and `prevX, prevY, prevZ, prevS` (saved at the start of every sub-step; lerp
  with `world.alpha`), `vx, vy, vs` (world-frame u/s) and `vz = vs − speed` (relative to Suki), `pulled`, `pullT` (s since pulled),
  `swirl` (±1), `rot` (spins faster while pulled).

## 4. CONFIG (units → why)

| key | value | why |
|---|---|---|
| `step` | 1/120 s | fixed sub-step: lane spring, hop and magnet steering exact & stable; `alpha` for render lerp |
| `stride` | 1.1 u | one 4-frame flipper-kick cycle; `hero.run += speed·dt/stride` |
| `laneOmega`, `laneZeta`, `queueAt` | 26 rad/s, 0.85, 0.35 u | lane in ≈ 0.15 s, no visible overshoot; one queued swipe |
| `tiltMax`, `tiltRate` | 0.3 rad, 18 /s | lean `clamp(vx/8, −1, 1)·0.3`, eased |
| `jumpV`, `g` | 5.25 u/s, 13.125 u/s² | swim-hop apex 1.05 u, airtime 0.80 s (§1) |
| `jumpVexp`, `hang`, `hangV` | 0.35, 0.2, 1 u/s | only for gk ≠ 1 (unused, kept from the fork) |
| `jumpBuffer` | 0.15 s | a press just before landing fires on landing |
| `accel`, `chapterRamp`, `zoneSpeedK`, `loopSpeedK` | 2.6 /s, 0.08, 0.06, 0.1 | speed easing, +8 % per level, +6 % per zone, +10 % per day |
| `zones[z].speedK` | 1, 1, 1, 0.95 | §2 |
| `stumble`, `stumbleSlow`, `invuln` | 0.6 s, 0.55, 1.6 s | soft slow-down and blink after a bump |
| `spawnAhead`, `removeBehind`, `firstRow` | 34 u, −3 u, 16 u | generation window (renderer shows z ≤ 36) |
| `maxSpeed` | 13 u/s | late-loop cap |
| `visReact`, `visPad` | 0.45 s, 2 u | old sight cap, now ≥ 18.9 u/s (never binding) |
| `lightBlend`, `lanternAt`, `lanternRamp` | 3 s, 0.5, [0.5, 0.68] | light easing; head-lamp on at sunset p 0.5, full by 0.68 |
| `heroHalfW`, `heroH`, `hitZPad` | 0.28, 0.7, 0.2 u | Suki's collision box |
| `cakePoints`, `comboEvery`, `levelBonus` | 10, 10, 100 | +10 per cake, chime every 10, bonus 100·(zone+1)·(loop+1) |
| `ballSpeed`, `ballWake` | 1.2–1.8 u/s, 1.5–3 s | pufferfish drift across (+10 % per zone after 2); wakes at `z < speed·wake` |
| `ballV`, `ballKick`, `ballRest` | 2.35 u/s, 1.2, 0.6 | §1 |
| `goal` | 410 / 530 / 640 u | ≈ 64–74 s per level (×1.1 per day) |
| `magnetEvery`, `magnetFirst` | [18, 25] s, [8, 12] s | §3.1 |
| `magnetSpawnZ`, `magnetSafe`, `magnetAfter` | 30 u, 3 u, 1.2 s | §3.1 |
| `magnetWarn` | 1.5 s | `world.magnet.warn`: HUD ring blinks, 3 ticks |
| `magnetReach`, `magnetCatch` | 9 u, 0.35 u | §3.3 |
| `magnetClose`, `magnetCloseK` | [6, 18] u/s, 3 /s | §3.3 |
| `magnetAccel`, `magnetSpeedAdd`, `magnetGain` | 60 u/s², 10 u/s, 12 /s | §3.3 |
| `magnetSwirl`, `magnetLift` | 3 u/s, 1.2 u/s | §3.3 |
| `difficulty.*` | hearts, speed, react, magnetDur | §6 |
| `kinds` | tower h 1.6 w 0.34 d 0.3; blocks h 0.42 w 0.44 d 0.18; ball h 0.62 w 0.28 d 0.28 r 0.31; cake & magnet h 0.3 w 0.22 d 0.2 | collision boxes |
| `cakeY` | 0.35 u | resting cakes and the magnet float at Suki's middle height |

## 5. Motion, collisions, track

| Motion | Model |
|---|---|
| Swimming forward | `speed → min(maxSpeed, D.speed·(1 + 0.06·zone + 0.1·loop)·(1 + 0.08·progress)·speedK)·(stumble ? 0.55 : 1)`, rate 2.6 /s; starts at 45 % |
| Lane change | spring `a = ω²(lane − x) − 2ζω·vx`, semi-implicit Euler |
| Swim-hop | parabola under `g`; `land {hard}` if \|vLand\| > 0.8·jv; squash `clamp(−vLand/jv, 0.3, 1)`; `stats.maxAir`, `stats.maxApex` |
| Pufferfish | bobs at x = ±1.9 until `z < speed·wake`, hops (1.2·ballV), drifts across `x += vx·dt`, `rot += Δx/r`; floor bounce `vy = max(0.6·\|vy\|, ballV)` + squash, `ballBounce {o, wall:false, z}`; one bounce off the far path edge (`ballBounce {wall:true}`) |
| Knocked aside (log, pufferfish) | `vx ±2.2–3.2`, `vy 1.8–2.5` (lower than the fork: same hop height under water g), `vs 1–1.8` decaying, spin, restitution 0.35 (puffer 0.6) |
| Tower (hit) | wobbles `rot = 0.3·e^(−4t)·sin(16t)`, passed through |
| Cake | floats at y 0.35 rocking; pulled → §3.3; taken → rises 2.2 u/s for 0.35 s (pulled ones move along with Suki) |
| Magnet | floats at y 0.35 with a bob, tilted and rocking; taken like a cake |

Collisions as the fork: overlap `|z| < d + 0.2` and `|x − hero.x| < w + 0.28`; obstacle hit if `hero.y < o.y + o.h − 0.05` (puffer:
also `hero.y + 0.7 > o.y + 0.05`): heart −1, stumble, invuln, combo 0. Combo: +1 per cake; a cake of a row you already took from that
gets past resets it (pulled cakes never "get past"). Levels: `levelUp {level, zone, bonus, gk}`, +1 heart.

Track (`rng.fork('track')`, unchanged from the fork; all gaps scale with the new airtime): patterns `tower1`, `tower2` (never 3
lanes, free lane within one step on Easy/Normal), `blocks1`, `blocks3` (not on Easy before zone 2), `ball`, `cakeArc`, `cakeLine`,
`cakeZig`. Weights: dawn `tower1 5, cakeLine 3, cakeZig 2` (gapK 1.35) — towers + cakes + magnets only; noon adds `tower2 2`, logs and
arcs (gapK 1.15); sunset adds pufferfish (gapK 1.2); night everything (gapK 1.25). Easy halves `tower2`.
Fairness rules unit-tested over 20 min per difficulty: obstacle rows ≥ `minGap` apart and ≥ react s after landing; two must-hop rows a
full hop apart; never 3 tall lanes in 2 u; every free lane reachable; arc take-off ≥ 1.5 u past the previous row.

**First level — easy for a 6-year-old:** Easy 5.5 u/s, 6 hearts, single towers + cakes only (nothing to hop), an obstacle row never
closer than 1.5 s (unit test), the first magnet at ≈ 8–12 s in a clean lane with 1.2 s of clear water after it, and a 9 s magnet.

## 6. Difficulty and pacing

| | Easy | Normal | Hard |
|---|---|---|---|
| hearts | 6 | 3 | 3 |
| speed dawn / noon / sunset / night (start of level, +8 % by its end) | 5.5 / 5.8 / 6.2 / 6.2 | 7.0 / 7.4 / 7.8 / 7.8 | 8.4 / 8.9 / 9.4 / 9.4 |
| react (row gap ≥ v·(react + 0.4) + 2.5) | 1.35 s | 0.8 s | 0.62 s |
| magnetDur | 9 s | 7 s | 6 s |
| goal per level (×1.1 per day) | 410 u | 530 u | 640 u |

Seconds per level (`node tests/sim/sim.js 5 4`, bot skill 1): Easy 72.0 / 67.7 / 64.1 / 64.0 / 71.7 (dawn … next dawn), Normal
73.1 / 68.8 / 65.1 / 65.0 / 72.8, Hard 73.5 / 69.2 / 65.5 / 65.4 / 73.3. Hits per level, skill 0.5: 0–0.25 most levels, ≈ 1 at night.
Quick playtest (`--quick`): skill-1 bots 0 hits; bots take ≈ 2.5–3 magnets per minute and get 25–45 % of their cakes from the magnet;
kids 40–55 %.

## 7. Bot (SR.Bot)

As the fork: only sees objects with `z < world.vis` (36 now); lanes scored every 0.1 s over `speed·(1.2 + skill)` (tall +1000 / +25,
low +5 / puffer +14 / +40 too close, crossing +1000 / +30, −3 per cake, +2.5 per lane change); hops at the latest safe moment found
by a tiny look-ahead sim with the swim-hop profile; arc cakes at `arcS`. New:
- the magnet counts **−25** in its lane (worth several cakes) when no magnet is active (or it ends in < 1.5 s) and that lane has no
  danger cost ≥ 25 — "take it when safe"; never treated as an obstacle (not in dangers / hop checks);
- cakes already `pulled` are ignored, other cakes count only ×0.3 while a magnet is active (they will come anyway), and arc take-off
  hops are skipped while a magnet is active.
Measured: skill 1 — 0 bumps in 10 min on every difficulty (2 seeds each) and takes ≈ 15 of 17 magnets in 6 min; skill 0.5 ≈ casual.
10 simulated minutes (Hard, bot 0.9) ≈ 0.3 s. Player models (`tests/sim/players.js`) skip the magnet as a danger and chase it in an
adjacent lane with 1.5× their cake-chase chance.

## 8. Weather (SR.Weather)

API unchanged: `new SR.Weather({width, height, seed})`, `setHorizon(y)`, `setLevel(zone, {instant})` (aliases `setZone`, `setSeason`),
`setTime(tod)` (every frame; drives the sunset glows and switches the zone if `floor(tod)` changed), `resize(w, h)`, `update(dt,
speed)`, `burst(sprite, x, y, n, opts)` (`{speed, life, size, gravity, spread, up, spin, layer, drag, angle, glow}`; for a rising bubble
`puff` use a negative gravity), `particles[]` `{sprite, x, y, size, rot, flipX, alpha, layer:'back'|'front', glow}` in screen px,
`ambient {tint, shimmer}` (shimmer 0.6 / 1 / 0.5 / 0.15: how much the renderer may ripple the light shafts).
Sprites: `dust, sparkle, fish, plankton, bubble, kelp, star, glow, puff, ring` (DESIGN §4.3; the fork's dragonfly / pollen / mist / leaf
/ firefly are gone — unit-tested). `glow: true` only on `glow` particles (draw above the darkness).

| zone | ambient (per 960×540, × area 0.8–1.35) | motion model |
|---|---|---|
| dawn | `bubble` 18, `plankton` 14 | bubbles from 4 columns at the sides: `vy' = −B − c·vy` (B 55–90 px/s², c 1.1–1.6 /s → terminal 40–80 px/s), `x = x0 + A·sin(ωt)` (A 3–8 px, ω 2.2–3.6), size +35 % by the top, fade at the surface; plankton drift + sway |
| noon | `fish` 15 (schools of up to 6), `bubble` 10 | leader cruises 45–70 px/s, heading turns ≤ 1.6 rad/s toward a target at the sides (crossings only above the horizon); followers: critically damped spring ω 3.2 to the leader + formation offset rotated by its heading; sprite faces right, `flipX` + mirrored `rot` (|rot| ≤ 0.7) when swimming left; a follower whose leader left becomes a leader |
| sunset | `kelp` 14, `glow` 0 → 8 | kelp: pendulum swing (A 14–26 px) with tilt, sinking speed eased (drag 1.5–2.5 /s) toward a terminal that halves at the turns; glows fade in over the last 40 % of the level |
| night | `star` 36, `glow` 30 | stars twinkle above the horizon with a slow drift; glows wander (two sines + drift) and blink `0.12 + 0.88·s³` (bright pulse every 1.8–4 s) |

Every ambient particle fades out in the centre lane band near Suki; front-layer ones stay ≤ 0.55 alpha; below the horizon things
stream outward with the speed. Count always < 160 (tested with bursts at 1280×540, 960×540, 560×1600, 720×1000).
