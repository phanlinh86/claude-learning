# Pebble's Dino Catch — Mechanics

The mechanics code lives in `game/js/world.js`, `weather.js` and `bot.js`, with `rng.js` as the seeded RNG. All of it is headless and deterministic and never touches the DOM. The contract is `docs/DESIGN.md` §5. Every number below is in `PD.CONFIG` with its unit and a one-line reason; `PD.DIFFICULTY` overrides some of them for Easy and Hard.

Internal ids are kept from the scaffold: `snail` = Pebble the frog, `star` = egg, `gold` = golden egg, `puff` = pinecone, `jet` = Frog Hop, `jar` = the new nest, `ship` = Mama Hadro, `peek` = Mama's crouch telegraph, `helper` = Sprout.

## 1. Simulation loop
- `update(dt)` uses a fixed-step accumulator with sub-steps of **1/120 s** (`w._acc` = leftover). The result depends only on the seed and on the sub-step at which each input call happens. Tests check that dt = 1/30, 1/40, 1/60 and 1/120 give the same result, with and without Sprout.
- At the start of every sub-step, `_px,_py` are saved on Pebble and on every item, and `_px` on Mama and on Sprout, so the renderer can interpolate.
- Order per sub-step: wind → Mama → Pebble (horizontal) → Frog Hop (vertical, rim) → Sprout → state machine → egg scheduler → items (telegraph, flight, catch tests, grass) → visuals.
- States: `ready` (1.4 s, no eggs, Pebble can move and hop) → `playing` (when the nest fills: 1 s grace, still `playing`) → `cleared` (2.2 s) → next season; `dead` ends the game.

## 2. Mama Hadro (`ship`)
| | Value | Why |
|---|---|---|
| Feet line | `ship.y = 318` | DESIGN §2; the reeds strip covers her feet |
| Range | `[max(180, xMin+110), min(780, xMax−110)]` | She stays inside the play range on phones too (head and tail ≈ 90 px each side) |
| Walking pace | 24 / 26 / 28 / 22 px/s (spring / summer / autumn / winter) | Slow and readable; brisker in the autumn breeze |
| Ease | accel 12 px/s², desired speed `min(pace, √(2·a·dist))` | She slows down over ≈ 28 px into each end and takes ~2 s to get back to pace: never a snap |
| Turnaround | `dir` flips only once stopped at the end, never during a crouch telegraph | The nest never jumps while a footprint is shown. `turn` eases toward `dir` at 3/s (optional squash-turn) |
| Stride | `stride` 0..1 advances by distance / **28 px** (visual QA: 70 px made the feet slide between the two frames) | Her feet never skate: the step frames follow the ground she covers. Frame = `stride < 0.5 ? mama : mama_step` |
| Bob | `bob = −1.8·gait·|sin(2π·stride)|` px (negative = up), `gait = |vx| / pace` | The body rises between footfalls, **twice per stride**, and the bob fades out as she slows into a turn |
| Sway | `roll = 0.02·gait·sin(2π·stride)` rad, + 0.03·crouch·dir (a little nod while crouched) | The weight shifts from leg to leg once per stride |
| Crouch | `crouch` = smoothstep(t / peekTime) during the telegraph, then decays at 9/s (τ ≈ 0.11 s) | She gets ready gently and pushes off quickly. Render: body 6·crouch px lower, `mama_hup` frame while crouch > 0.5 |
| *Hup* hop | `recoil = 1` at the launch, then `1 − (t / 0.34 s)²` (a gravity-like fall) | A small hop that comes down like a real body |
| Body offset | `bodyDY = bob + 6·crouch − 8·recoil·(1 − crouch)` px (+ = down) | The hop only lifts her as the crouch releases (legs push off), so the body is **continuous** at the launch (≤ 1.15 px per sub-step, tested): crouched +6 → ≈ 3 px above standing after ≈ 0.2 s → back on her feet at 0.34 s |
| Launch point | `(x − 12·dir, y − 112)` = y 206 | The top of the nest on her back (`mama.svg` (104, 23) at scale 0.75). The crouch/bob are not included: the egg pops out of the nest |
| No sea | `zoneSwell = [1, 1, 1, 1]`, `recoilPush = 0` | No swell or recoil kick on land; the fields stay for the API |

## 3. Egg flight (ballistic)
Per item, on the way up and down:

```
vy += (g − k·vy)·h          rising decelerates fast, falling approaches vT = g/k
vx += (wind.x·windK − kx·vx)·h
```

| Kind | g (px/s²) | k (1/s) | windK | Tumble (rad/s, random sign) | Nest → rim, Spring Normal | Value |
|---|---|---|---|---|---|---|
| egg (r 15) | 250 | 0.40 | 0.35 | **2–4** | **2.53 s** (lands ≈ 300 px/s) | 1 (10 points × mult) |
| golden egg (r 20) | 300 | 0.25 | 0.20 | **4–6** | 2.26 s (heavier, flatter fall) | **5** (50 × mult) |
| pinecone (r 19) | 210 | 0.55 | 0.45 | **1.5–2.5** | 2.84 s (a floaty lob, easy to read) | heart −1 |

- Eggs **tumble**: only `rot` changes (rotation), they never flip thin.
- **Apex** `apexY` = 105 / 105 / 110 / 115. The nest (y 206) is 50 px higher than the scaffold's cannon, so a higher apex keeps the egg flight at ≈ 2.5 s, the pace the kid models were tuned on (DESIGN 95–150).
- **Speed factor `f`** = difficulty (`fallMul`: Easy 0.82, Hard 1.12) × season (`zoneFall`: summer 1.15 wet eggs, winter 0.85 cold air) × (1 + 0.12 per loop), capped at 1.7. It scales `g` by f², the drags and windK by f, and leaves the arc's shape unchanged. Egg flight times (s): Easy 3.08 / 2.68 / 3.04 / 3.52, Normal 2.53 / 2.20 / 2.49 / 2.89, Hard 2.26 / 1.96 / 2.22 / 2.58.
- **Launch solve** (`_ballistic(kind)`, cached per kind per level): bisection on vy0 using the same discrete integrator the world runs, so the apex is exactly `apexY`; one more pass gives the time `T` to the rest rim height (391, descending) and the unit sideways travel `D`. `vx0 = (target − muzzleX) / D`. Landing error at rim height with no wind: 0 px for every zone, loop and difficulty (the test allows ±6).
- **Telegraph** (`peek`, 0.6 s; Easy 0.8 s): the egg waits invisibly in the nest and follows Mama; the footprint fades in over 0.25 s at `mark` = the target x; `ship.aim` and `ship.crouch` rise 0 → 1. Events `aim {id, kind, mark}` + `peek {id, kind, x}`, then at the launch `fire {id, kind, x, y}` + `drop {id, kind, x}`.
- **The footprint in flight**: every 0.1 s the world forward-integrates the egg with the current wind and caches the path; `mark` glides to each new prediction at 10/s (it slides in a gust, never jumps). Items bounce softly (0.35) off the play-range sides.
- `predict(it, Y)` returns the descending crossing `{t, x}` of any height from the cached path; `itemAt(it, τ)` samples it. Sprout and the bot both use them.

## 4. Catching, landing and scoring
- **Catch test (Pebble, first):** only a falling item (vy > 0) entering the basket opening from above in a sub-step, against the moving rim, within `36 + r·0.5` px (Easy 44).
- **Missed egg:** `miss` (streak and multiplier reset, no heart lost). It bounces softly on the grass (restitution **0.35**, ≈ 6 px, then a tiny second bounce; the tumble halves at each touch and slows), keeps 45 % of its vx and **rolls a little** (friction 220 px/s², ≈ 5–25 px, rotation = vx / r), eases onto its long side (rot → ±π/2 at 8/s) and fades over 0.7 s. It **never cracks** and never sinks.
- **Pinecone on the grass:** `puffland`, up to 3 bounces (0.45), rolls with friction 160 px/s², stops, fades over 0.8 s.
- **Pinecone caught by Pebble:** `zap` (dizzy), hearts −1, the streak resets, 1.2 s invulnerability (Easy 1.6, Hard 1.0); one caught while blinking pops harmlessly (`pop`). 0 hearts → `dead`.
- **Scoring:** points = value × 10 × mult. Streak thresholds `[0, 8, 20]` → ×1/×2/×3 (Easy `[0, 5, 12]`), `multup` on each step up. Sprout's catches score exactly the same way (shared `_score()`).
- **Nest:** every egg +1 (Pebble's or Sprout's). Targets 18 / 22 / 26 / 30 (Easy 14/17/20/23, Hard 22/26/30/34). Full → `jarfull`, Mama stops, flying pinecones pop, 1 s grace, `cleared` (+hearts × 100, +1 heart on the first two loops, none on Hard).

## 5. Sprout the helper (the twist)
`w.helper = { on, state, x, y, vx, face, frame, t, timeLeft, cooldown, rimX, rimY, catches, stride, _px }`. She uses no random numbers.

```
off ──(combo hits a multiple of 5, cooldown 0, playing)──▶ enter ──(60 px inside, or 1 s)──▶ help
 ▲                                                          │  streak broken → helperleave {reason:'streak'}
 └──── off-screen (cooldown 12 s starts at leave) ◀── leave ◀┤  timeLeft 0     → helperleave {reason:'time'}
                                                            └  level clear    → leave silently
```

- **Enter** (`helper {x, side}`, side +1 = from the right edge, −1 = from the left): from the side farther from Pebble, starting 80 px outside the play range (off-screen) and already walking (115 px/s), facing in.
- **Help** (up to `helperTime` 14 s; Easy 16, Hard 12, counted from her entrance): every sub-step she plans:
  1. Keep her claimed egg while it is still coming down (one claim at a time).
  2. Otherwise claim the **soonest** egg (never a pinecone, `claim === null`, peeking or falling) whose footprint is **> 230 px from Pebble** and whose crossing of her rim height (376) she can reach in time: rest-to-rest travel time at 230 px/s and 900 px/s², a backward shuffle at 80 px/s, plus 0.05 s margin. She sets `item.claim = 'helper'`.
  3. With nothing to do she idles on her side (60 px inside the edge), facing the middle, ≥ 140 px from Pebble. If he comes close she first shuffles outward (up to 30 px past the play range); only if he really crowds her does she cross to the other side, at most once every 2 s.
- **Walking**: eased follow `v = min(vmax, 8·d, √(2·0.8·900·d))` with the acceleration capped at 900 px/s² (no overshoot, no snaps). Of the two poses that put her rim under the egg (keep facing / turn round) she takes the one with the least walking backward, keeping her facing unless turning saves 15 px. She turns round only when nearly stopped (< 60 px/s) or already moving the new way, so she never flips mid-stride, and a backward shuffle is capped at 80 px/s (no moonwalk). `stride` advances 1 per 40 px (walk frame alternation); `frame` = `catch` for 0.45 s after a catch, else `walk` above 25 px/s, else `idle`.
- **Catch test**: a falling item crossing y 376 within `30 + r·0.5` of her interpolated rim (`rimX = x + 46·face`). It runs **after** Pebble's; if Pebble's basket is right under the item she leaves it for him (he is only 15 px lower). An egg → `helpercatch {id, kind, x, y, value, points, combo, mult}`, the streak +1, multiplier, nest +1, `multup`, gold = 5×. The egg sinks into her basket (`claim === 'helper'`, follows her rim). A **pinecone** into her leaf bounces off harmlessly: `helperbounce {id, kind, x, y}`, a small arc away from her (vy −150, gravity 700) fading over 0.6 s, counted as popped. No heart lost, the streak is untouched.
- **Leave**: on a streak break (a missed egg, or a pinecone bonk on Pebble) or at time-out she releases her claim and trots off the nearer side at 300 px/s. `cooldown = 12 s` (`helperCooldown`; 6 s in the first build made her a fixture, see docs/reports/playtest.md) starts then. She comes back the next time the combo reaches a multiple of 5 after the cooldown (e.g. leave at 7, back at 10, not at 9; combo 5 during the cooldown does not count).
- **Clear / startLevel / reset**: on a clear she walks off without an event and the cooldown is cleared; `startLevel` and `reset` remove her instantly (state `off`, no events).
- **Measured** (bot, 10 seeds × 400 s per cell): ≈ 1.3 eggs per visit, **0 claimed eggs dropped**, 0 claimed eggs taken by the bot; most visits (≈ 85 %) end by time-out, the rest by a broken streak. With the human kid models she catches the far eggs they would miss (2–3 % of their eggs) and lifts kid4's Normal Spring catch rate from 0.83 to 0.86.

## 6. Pebble and the Frog Hop
Unchanged from the scaffold (tested): max speed 380 px/s, accel 2400 / brake 3000 px/s², pointer-follow `v = min(vmax, 13·dx, √(2·0.5·4200·dx))` (stops within 3 px, overshoot < 3 px), frosty grass in winter (grip × 0.35, slides ≈ 70 px), wind nudge ≤ 15 % of max speed, tilt ≤ 0.22 rad, basket sway spring (1.6 Hz, ζ 0.22, ≤ 10 px), squash on catch / bonk / landing.
- **Frog Hop** (`action()`): impulse 570 px/s, gravity 1630 px/s² → apex 100 px, air time 0.70 s, sideways × 1.35, recharge 2.5 s from landing (Easy 2.0, Hard 3.0). `rimY = y − 39`.

## 7. Egg scheduler, fairness, wind
- Gap between eggs: Normal 2.2 / 1.95 / 1.85 / 1.9 s, Easy 2.8 / 2.5 / 2.35 / 2.5, Hard 1.7 / 1.55 / 1.45 / 1.35, ±15 %, −8 % per loop (min 0.8 s).
- Mix: golden eggs 8 % (+ one guaranteed by mid-nest); pinecones 8 / 16 / 14 / 18 % (none in the first 20 s of the first Spring), +12 % per loop, cap 48 % (Easy ≈ 60 % of these, cap 30 %; Hard cap 52 %); at most 2 pinecones in a row; 40 % aim within ±150 px of Pebble (Hard 60 %).
- Fair targets: up to 40 candidates; an egg must be chainable from the previous egg at 230 px/s (Easy 150, Hard 280) + 36 px slack, and keep 110 px / 0.7 s clear of pinecones. Measured: < 1 % unfair pairs in calm seasons, < 6 % in autumn gusts.
- Autumn gusts: 110 px/s² (Easy 75, Hard 140), `gustwarn` 1.2 s before each `gust`, eased over 0.6 s, every 5–8 s. A full gust moves an egg's landing ≈ 100 px; the footprint slides there.

## 8. Season particles (`PD.Weather`)
Fixed 1/60 s sub-steps, deterministic for any dt partition. Hard cap **176** (< 180), at most 64 gameplay fx. Particles keep the fields `sprite, x, y, size, rot, flipX, alpha, layer` (+ `sy` on rings, `color` on dots/confetti/dust).
- **Spring Blossom:** sparse **petals** (`petal` sprite): 7 back (8–11 px) + 3 front (13–17 px), falling 16–36 px/s on a pendulum `x = x0 + A·sin φ` (A 12–26 px), dropping fastest through the bottom of each swing, tilting into it, with a 3-D flip (`flipX` = cos of a tumble phase, never thinner than 30 %); 9 pollen **motes** wandering; 4 sun glints on the stream (y 392–432).
- **Summer Showers:** 32 back drops (470–560 px/s) ending **on the stream** at y 400–430 with a flat ring 40 % of the time (`splash`, back layer, `sy = 0.35`), 16 front drops (760–880 px/s) that **splash on the grass** at y 488–496. Both slant with a base lean + the wind.
- **Autumn Breeze:** 11 wind streaks in 2 layers (speed and alpha follow `wind.level`, preview the new direction during `wind.warn`), **19 maple leaves** (12 back, 7 front) on a falling-leaf pendulum whose velocity relaxes to `wind.x`; they **spin faster the harder they are blown** (spin × (0.4 + |vx|/60)) and flutter (flipX).
- **Winter Snow:** 3 depth layers (28 / 20 / 8 flakes, size / speed / alpha by depth) with pendulum drift, tumble and wind parallax.
- **Fx** — `burst(kind, x, y, n, {dir})`: `cannon` = Mama's *hup*: n little dust puffs at the nest (rise, grow, drift with the wind, tinted `#e9d9a8`) + a straw bit (`sand` sprite, `#d9b45a`) flicked up for every second puff (ballistic, tumbling); `dizzy` (alias `zap`) = stars orbiting above Pebble's head; `sparkle`, `twinkle`, `puff`, `splash`, `confetti`, `sand`. `jet(x, y, s)` = Frog Hop grass bits at the feet (also automatic from `env.snail.flame`).

## 9. Bot (`PD.Bot`)
1. Predicts each item's descending crossing of the resting rim with `world.predict()` and notices items after (1 − skill)·0.45 s of the telegraph.
2. **Leaves Sprout's eggs to her**: items with `claim === 'helper'` are ignored while she is helping (not when she is leaving). Tested at every decision over 10 minutes: 0 conflicts.
3. DP chain of reachable eggs (value + 2 each), v = 380·(0.78 + 0.15·skill), × 0.8 on frosty grass; heads for the first and leans toward the next.
4. Frog Hop when a hop now catches a falling egg it could not reach otherwise (or a golden egg) with no pinecone on the path. Side-steps pinecones (a weaker bot overlooks (1 − skill)·30 %).
5. Skill 1 clears the first loop on Normal (10/10 seeds, no hearts lost); 0.8 is the title demo.

## 10. Results
`node tests/unit/run.js`: **39 tests, all passing** — determinism (also with Sprout), solver accuracy, apex range, Mama's walk (pace, eased turns, stride ≈ 70 px, two bobs per stride, roll ≤ 0.02, continuous body at the *hup*, crouch telegraph), egg tumble ranges, soft egg bounce / roll / settle, scoring, pinecone bonk, nest clear, fairness, Sprout (entrance side, claim + catch + score, gold, pinecone bounce, Pebble first, leave on miss / bonk / time-out, cooldown and return at combo 10, silent removal), bot + Sprout for 10 minutes (no NaN, bounded, no moonwalk), first level easy, weather. Ten minutes of world + bot + weather simulate in about 1 s.

### Player models
`node tests/sim/players.js --n 30 --cap 15 --models kid4,kid6,casual,bot0.8,park --diffs easy,normal --tag dino` (table in `tests/sim/results/players_dino.md`):

| Model | Diff | Clears spring / summer / autumn / winter (loop 1) | Median s per level | Catch rate spring | Sprout visits/min |
|---|---|---|---|---|---|
| kid4 (4-year-old) | **easy** | 100 / 100 / 100 / 100 % | 46 / 55 / 61 / 74 | 0.93 | 1.7 |
| kid4 | normal | 100 / 97 / 87 / 63 % | 52 / 62 / 70 / 93 | 0.86 | 1.7 |
| kid6 (6-year-old) | **normal** | 100 / 100 / 100 / 93 % | 46 / 56 / 65 / 85 | 0.99 | 2.1 |
| casual adult | normal | 100 % for all four | 45 / 54 / 61 / 75 | 1.00 | 2.3 |
| bot 0.8 (title demo) | normal | 100 % for all four | 46 / 55 / 62 / 76 | 0.99 | 2.3 |
| park (never moves) | normal | 60 % spring | 356 | 0.12 | 0 |

- Spring on Normal is very winnable for a 6-year-old (100 %, 0.99 catch rate); on Easy for a 4-year-old (100 %, 0.93, the whole first loop 100 %). Kids reach ×2 in every run, and every kid run meets Sprout about twice a minute.
- The human models chase every egg (they do not leave Sprout's to her), so for them she mostly rescues the far eggs they would miss.
