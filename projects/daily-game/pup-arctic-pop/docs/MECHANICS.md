# Sprocket's Aurora Pop: mechanics (numbers and the reasons for them)

Forked from Bristle's Moon Pop (`../hedgehog-moon-pop`). The feel numbers carry over unchanged; what is new is the
**shield bubble** (§5, replacing the magnet) and the **seasonal weather** (§7).

Code: `game/js/world.js` (AP.CONFIG / AP.DIFFICULTY / AP.World), `weather.js`, `bot.js`, `rng.js`.
Tests: `node tests/unit/run.js` (23 tests, ~4 s). Sims: `node tests/sim/run.js [N] [min]` (bot grid) and
`node tests/sim/playtest.js [--n 30] [--cap 15]` (all player models plus a pass/fail verdict). Results are in `tests/sim/results/`.

Units are logical px (960 × 540), seconds and radians, with y pointing down. The simulation uses fixed sub-steps of 1/120 s, so the
same seed and the same inputs always give the same game. Every tunable lives in `AP.CONFIG`, and its comment gives the unit and reason.

## 1. Sliding ("a snowboard on sea ice")
| Key | Value | Why |
|---|---|---|
| `maxSpeed` | 380 px/s | Crosses the 840 px floor in 2.2 s, so any vent can be reached during its puff and early rise |
| `accel` / `turnAccel` | 1900 / 2800 px/s² | Reaches full speed in 0.2 s, like a push rather than a teleport. Reversing is snappier (a kick-turn) |
| `coastDecel` | 1500 px/s² | Released at full speed, he rolls about 48 px in 0.25 s: low friction you can feel, still precise for a 6-year-old |
| `followOmega` / `followAccel` / `followBrake` | 9 /s, 2600 px/s², 0.5 | Pointer follow: an exponential approach near the target plus a √(2·a·d) braking curve. Stops within 4 px with < 6 px overshoot (tested) |
| `airControl` / `airDrag` | ×0.6, 0.35 /s | You steer a jump but don't fly it. No air brakes: momentum carries |
| `tiltMax` / `tiltRate` | 0.2 rad, 7 /s | Leans into the motion, eased (0.1 s half-life) |
| `pushPeriod` | 0.36 s | The 'push' frame alternates with 'skate' while accelerating along the motion (> 300 px/s²) |
| `wheelR` | 5 px | `wheel` angle = distance / 5 |

## 2. Jump: spring legs and a floaty fall (the propeller tail)
Apex H = v²/2g and air time T = 2v/g, which give v = 4H/T and g = 8H/T². For H = 200 px and T = 1.4 s that is **`jumpV` 572 px/s and `gravity` 818 px/s²**.
The position uses the average velocity of each step, so the arc is exact: apex 200.0 px and air time 1.40 s (tested).
- `curlDelay` 0.1 s, then `curl` eases to 1 (12 /s). Frame 'ball' shows once curl > 0.5, with `spin` at 2.2 turns/s in the facing direction.
- `popBounce` 400 px/s: an air pop sets vy = min(vy, −400), which gives about 98 px and 0.5 s more hang time, so chains are possible.
- Soft ceiling: above y 150 an extra pull eases him down, and y never goes above 110 (tested with endless bounces).
- `jumpBuffer` 0.12 s and `coyote` 0.08 s are kept from the design.
- **`landLag` 0.1 s** (new): the board settles for 0.1 s after a landing before the next jump. A buffered press fires right after.
  It makes mashing Jump slightly less free (see §8) and gives the landing squash time to show.
- Board: on the floor it is snapped under him (deck at y 484, rot = tilt). In the air it trails him on a critically damped spring
  (ω 20 /s) and does one smoothstep kick-flip in 0.9 s, flat again before the landing.
- Landing: `squash` = 0.75 × (vy / jumpV), decaying at 7 /s, plus the `land {x, vy}` event.

## 3. Bubbles
- **Puff → emerge.** A vent puffs for `puffTime` (0.8 s; Easy 1.1 s; `vents[i].puff` ramps 0 → 1). The bubble then appears at (vent.x, 470) with
  vy −45 px/s and a sideways kick of ±22 px/s, rolled at puff time so the bot can predict it exactly. `r` grows from 0.55 to 1 over 0.25 s.
- **Buoyancy + drag.** vy += (−buoy − k·vy)·h with k = 1.5 /s, giving a terminal rise `rise[zone]` = 65 / 75 / 85 / 95 px/s
  (spring → winter), +6 % per loop capped at +25 % (Easy ×0.85, Hard ×1.1). On spring a bubble takes about 6.4 s from the vent to the escape line.
- **Sway.** x += (vx + 18·sin(sw))·h with sw at 2.4 rad/s, a gentle ±7.5 px wander. The kick decays with `dragX` 0.7 /s (≈ 30 px drift).
  `wob` (film wobble phase, 1.6 Hz) is for the renderer only. The film wobble rate and the path sway are separate:
  a 1.6 Hz path sway would only move ±2 px.
- **Soft mutual repulsion**: from 1.08 × (r1 + r2), 900 px/s² per unit overlap. A positional limit keeps overlap ≤ 30 %. Touching films `squish`.
- **Walls**: a spring at [xMin − 10, xMax + 10], so bubbles stay poppable from the edge of the play range.
- **Escape** when y < 60: the bubble keeps rising and fades over 0.5 s. A gem escape resets the streak (it does not reset the shield count).
- **Closed form** `world.bubbleAt(it, τ)` (no repulsion or walls) matches the integrator within 1.5 px over 2 s. The bot uses it.

## 4. Popping and scoring
- A bubble pops if dist(pup, bubble) < r + pupR, with pupR 28 standing and 30 as a ball (interpolated by curl). Standing on a vent pops
  its bubble as it emerges: **ground pops**, the skate-only way to play.
- Tiers by the bubble's y at the pop: **y > 360 → ×1, 240 < y ≤ 360 → ×2, y ≤ 240 → ×3** (220 → 240 after the playtest, docs/reports/playtest.md). *Deviation from DESIGN (200):* with
  apex y 246 plus 58 px reach, a single jump could only touch y ≥ 188, and the sims showed sky pops almost never happened.
  At 220 a perfectly timed apex pop or any chain reaches the sky tier. It is still rare: skill-1 bot ≈ 0.15 sky pops/min.
- Points = 10 × tier × mult + 10 × (chain − 1) (the second air pop of a jump onward). The streak counts +1 per pop,
  mult ×1/×2/×3 at 0/8/20 (Easy 0/5/12). Escapes and bonks reset it.
- Box (gem crate): each popped gem counts +1. **Targets 20/24/26/28** (winter 32 → 28 and autumn 28 → 26 after the sister game's playtest) (Easy 14/17/20/23, Hard 26/30/34/38), × `lengthK`, minimum 6.
  *Deviation from DESIGN (15/18/21/24):* level time is set by the spawn rate (a good player pops almost everything),
  and 15 gems at 1.9 s each would make a level last about 30 s. The 45–90 s target needs these larger boxes (see §8).
- Box full → `boxfull`. Puffing vents are cancelled, falling snowballs turn harmless and fade, and there is a 1 s grace in which pops
  still score. Then `cleared`: bonus = hearts × 100, plus 1 heart back on the first loop (Easy: the first two loops; Hard: none),
  which emits a `heal` event. Bubbles still up float away quietly. The next level starts after 2.2 s.

## 5. Shield bubble (the twist)
Every **10th popped gem** (`shieldEvery` 10; Easy 8, Hard **14**) wraps Sprocket in a shield bubble that absorbs **one** snowball.

**Playtest round (docs/reports/playtest.md, option B, applied 2026-12-06):** with the count running on while shielded, the shield
absorbed 87 % of casual players' hits and hearts hardly mattered for 7 minutes (a never-dodging `tank` did almost as well as a
dodger). Fixes: **`shieldResetOnUse` true** on Normal/Hard (the meter empties when the shield saves you, so the next one is a
full 10 gems away — readable on the HUD too), Hard `shieldEvery` 10 → 14, and Normal/Hard snowball ramp `lapSnowball`
0.10 → 0.15 with `snowballCap` 1.4 → 1.75 so the endless loop keeps growing. Easy is unchanged (8, no reset, old ramp).
Result on Normal (40 rounds, 20 min cap): kid6 still clears spring and loop 1 in 100 %; casual dead by 10 / 20 min
5 % / 50 % → 18 % / 88 %; hits absorbed 87 % → 77 %; dodging pays again (tank 12.4 vs casual 14.2 min median survival).
Why a shield instead of the magnet: the magnet sank bubbles to the floor, so experts scored *less* while it was on
(sister game's open issue), and it was random. The shield rewards steady play with safety — the thing kids care about —
and never changes the bubbles' paths, so the bot's closed-form prediction is exact again.
- State: `w.shield = { on, t, count, every, hit }` — `t` s since it was raised (pop-in animation), `count` gems toward the next
  one (0..every−1), `every` = cfg.shieldEvery, `hit` s since the last absorb (0 = none; runs to 1 s, then 0). Run stats
  `w.shieldsEarned`, `w.shieldsUsed`. `snapshot().shield = { on, count, every, t, hit }` (+ `shieldsEarned`, `shieldsUsed`).
- Every gem pop: `count + 1` and event `shieldcount {count}`. At `every`: count = 0, then if unshielded → `on = true`,
  event `shield {x, y}`; if already shielded → **+`shieldBonus` 50 × mult** points, event `shieldbonus {x, y, points}`.
  Escapes and bonks don't reset the count (a struggling kid still gets there).
- A snowball hit while shielded: no heart lost, the streak and multiplier stay, no 'bonk' frame. The shield pops
  (`on = false`, event `shieldpop {x, y}`), `shieldInvuln` **1.0 s** invulnerability (shorter than a bonk's 1.5 s: nothing was lost),
  knock-back **60 %** (`shieldKnock` 0.6 × 170 = 102 px/s), and the snowball bounces off and is harmless.
- It persists across levels and through 'cleared'; only `reset()` clears it (and the count).
- `shieldR` 48 px is the drawn radius only; the pop radius is unchanged.
- Measured (bots, 10 min, 6 seeds): Normal bot 0.8 earns 0.47 shields/min and is shielded ~89 % of the time
  (the rest of the gems go into the 50-point bonus, ~2.2/min); bot 0.4 absorbs 42 hits and takes only 6 bonks.
  So Normal is now much more forgiving than the sister game (kid6 survives 10 min in 100 % of runs vs. 53 % finishing
  loop 1 before). That is on purpose for 3–6-year-olds; if Hard needs more bite, raise Hard `shieldEvery` (e.g. 14).

## 6. Snowballs (the only thing that costs a heart)
- Fall: g = 266, k = 1.4 → terminal **190 px/s**, starting from y −30 at 30 px/s, with a ±10 px sway (1.3 rad/s) and a spin of 0.4–1.6 rad/s.
  That is about 2.7 s to the hero band, so a 0.5 s reaction leaves over 2 s to step aside.
- Schedule (s per snowball, lap 0): spring 14 (none in the first 20 s of loop 1), summer 9, autumn 6, winter 5.5. ±30 % jitter,
  +15 % rate per loop capped at +75 % (Easy: +10 %, capped at +40 %). Easy has half the rate (and 30 s of grace in spring). Hard has ×1.35.
- **Fair aiming**: 35 % of snowballs aim near him (± 60–160 px from x + 0.4 s·vx), the rest anywhere. A snowball never lands within 60 px
  of that spot unless it gives ≥ 1.3 s to the hero band (Easy: never). Two snowballs in the hero band at about the same time (± 0.9 s)
  land ≥ 130 px apart, so a gap to stand in always exists. Each warning event carries the exact predicted landing x (`it.lx`, shadow ring)
  and `it.shadow` 0..1. The tests check ≥ 1.3 s fall time, zero trap pairs over 18 runs × 150 s, and that Easy never aims near him.
- Hit: dist < 18 + pupR × 0.8 (forgiving). Unshielded, a bonk costs −1 heart, resets the streak, gives 1.5 s of invulnerability (Easy 1.8, Hard 1.2),
  shows the 'bonk' frame for 0.6 s and knocks him back at 170 px/s. The snowball bounces off and is then harmless (shielded hits: §5).
  Landed snowballs roll a little and fade within 0.8 s, and are harmless.

## 7. Weather (`AP.Weather`)
Fixed 1/60 s steps (deterministic) and a hard cap of 176 particles (< 180, tested under burst spam in every zone).
Seasonal ambience (steady counts in brackets):
- **Spring** (glow 0.1): cotton-grass `fluff` drifting sideways at 12–36 px/s with a slow ±6–14 px bob and a slight rock
  (12 far + 3 near), melt `drip`s (3: wait 1.5–6 s, hang and grow 0.4 s, then fall at 700 px/s², fade at the ice), 8 `mote`s.
- **Summer** (glow 0): sea glitter (`sparkle` glints, 14, only in y 380–470), 15 `mote`s, and a `bird` gliding left → right
  every 7–9 s (55–85 px/s, y 70–200, a slow sine bob; `flap` −1..1 for an optional scale-y wing wobble).
- **Autumn** (glow 0.3): tumbling `leaf`s (9 far + 4 near) with **pendulum flutter**: x = base + A·sin φ (A 18–44 px,
  φ̇ 1.2–2.2 rad/s), the fall speed is vT·(0.3 + 1.1·cos²φ) (fastest through the bottom of the swing, hanging at the ends,
  like a real leaf), and the rotation follows the sway velocity (rot = base + 0.75·cos φ); 30 % also tumble over (2.5–4.5 rad/s).
  Near leaves land on the ice (y 486–492), rest 1–1.8 s and fade; far ones fade out lower in the sky. Plus 5 early `flake`s and 6 motes.
- **Winter** (glow 1): `flake` snow in **two depth layers** — far (40: 4–7 px, 22–36 px/s, alpha 0.35–0.6, layer 'back',
  depth 0.5) and near (9: 10–15 px, 70–95 px/s, alpha 0.75–0.95, layer 'front', depth 1) — 22 twinkling stars high up,
  a shooting star every 4–6 s, 12 glowing motes.
- Zone hand-over: old particles fade out over ~1 s, new ones fade in (2 s ramp); birds fade, shooting stars just end.

Bursts:
- 'pop': droplets flung outward at 110–210 px/s, inheriting 80 % of the bubble's velocity (from `opts` or looked up in the last world), under 400 px/s² gravity, fading over 0.45–0.7 s.
- 'dust': snow-powder puffs (landing, snowball landing). Board snow spray (`wheels()`) also uses 'dust', automatically when sliding faster than 170 px/s on the floor.
- 'spark': **shield sparks** — an even outward ring (cyan-white sprite) starting at radius `opts.r` (default 36; pass cfg.shieldR), 130–210 px/s, 0.3–0.5 s.
- 'star': dizzy stars. 'confetti'. 'crumb': ice chips (pale blue/white) that bounce on the floor. 'sparkle', 'twinkle'.

## 8. Sim results (`tests/sim/results/playtest_shield.md`: 12 rounds per cell, 10 min cap, after the shield)
| Check | Result |
|---|---|
| kid6 (skate only, no jumps, 0.5 s reaction) clears spring on Normal | **100 %**, median 53 s |
| kid4 (0.6 s reaction, lapses) clears spring on Easy | **100 %**, median 49 s |
| Bot 0.8 on Normal, s per level spring / summer / autumn / winter | **47 / 52 / 54 / 53** (target 45–90) |
| Bot 1.0 clears the first loop on Normal | 100 % |
| First pop after 'go' | 1.3–2.2 s (skaters, kids), 3.3–4.6 s (patient bots waiting for ×2 pops) |
| Spam-jump exploit (median score vs casual) | easy 16640 vs 17500, normal 10560 vs 10200, hard 8820 vs 9460: not dominant |

Levels are ~5 s shorter than in the sister game (bot 0.8 spring 52 → 47 s) because the magnet bubbles used to take
vent slots without filling the box; still inside the target, so `boxTargets` / `spawnGap` were left alone.
Survival (median, 10 min cap): Normal: every model survives the cap (kid6 0 % died, was 5.9 min median before the shield);
Hard: kid4 5.1 min, kid6 7.9 min, casual 10. Easy: nobody dies.
Speed: 10 simulated minutes (world + bot + weather) take ~1 s.

## 9. Tuning notes
- **Level length is set by the spawn rate**: about boxTarget × spawnGap. Catch rate only matters for weak players.
  Change `boxTargets` or `spawnGap` to change pacing; `lengthK` 0.7 / 1.4 gives about 35 s / 75 s in spring.
- **Kid-friendliness lives in four numbers**: `puffTime` (the telegraph), `rise` (the length of the low "ground pop" window,
  about 1.3 s at 65 px/s), the snowball rate and delay, and `shieldEvery`. Escapes never cost hearts, so a slow kid always fills the box eventually.
- **Danger is snowballs only**: Normal deaths come from about 0.8 bonks/min for kids and casual players. If Normal feels too hard for 6-year-olds,
  first raise `snowballGap` for summer to winter (e.g. 11 / 7.5 / 7), or set `healOnClear` 1 for every loop.
- **Jumping is the skill expression**: ground pops are worth ×1, air pops ×2/×3 plus chain bonus. The bot's patience parameter
  (wait for high pops when nothing is urgent) shows that good play is 60–75 % air pops.
- Spam-jumping earns up to 9 % more per minute than the casual model but dies a little sooner. `landLag` (0.1 s) is the knob if it ever needs a nerf.

## 10. Bot (`AP.Bot`)
For every bubble the bot builds a *ground* plan (be under it while y > ≈ 400) and *jump* plans (sample hit times; the arc meets the
bubble's height on the way up or at the apex; jump time ≥ reaction delay; reachable at 0.8–0.9 × maxSpeed).
Utility = points / (t + patience), where patience = 0.6 + 1.8·skill, plus chain potential and streak rescue. It does not plan for the shield (`stats.shields` counts shields earned).
A committed jump keeps its hit time; re-planning used to postpone the jump forever.
For a jump plan it waits *beside* the bubble's path while the bubble is still low (otherwise it pops it from the floor) and steps under it just in time.
Every path, including the whole arc, is checked against the predicted snowball paths, and unsafe plans are dropped.
In the air it steers to the bubble the remaining arc can touch, which is how it chains.
Skill < 1 adds a reaction delay of 0.06 + 0.35·(1 − s) s, a notice delay, aim noise (σ 22·(1 − s) px), jump-timing error (±0.08·(1 − s) s)
and overlooked snowballs (35 %·(1 − s)).
