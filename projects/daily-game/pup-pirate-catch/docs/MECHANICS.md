# Rivet's Treasure Catch — Mechanics

The mechanics code lives in `game/js/world.js`, `weather.js` and `bot.js`, with `rng.js` as the seeded RNG. All of it is headless and deterministic and never touches the DOM. The contract is `docs/DESIGN.md` §5. Every number below is in `RT.CONFIG` with its unit and a one-line reason; `RT.DIFFICULTY` overrides some of them for Easy and Hard.

Internal ids are kept from the sister catcher, so: `snail` = Rivet, `star` = coin, `gold` = golden doubloon, `puff` = coconut, `jet` = Spring Hop, `jar` = treasure chest, `peek` = the cannon's aim telegraph.

## 1. Simulation loop
- `update(dt)` uses a fixed-step accumulator with sub-steps of **1/120 s** (`w._acc` = leftover). The result depends only on the seed and on the sub-step at which each input call happens. A test checks that dt = 1/30, 1/40, 1/60 and 1/120 give the same result.
- At the start of every sub-step, `_px,_py` are saved on Rivet and on every item, and `_px` on the ship, so the renderer can interpolate.
- Order per sub-step: wind → ship → Rivet (horizontal) → Spring Hop (vertical, rim) → state machine → shot scheduler → items (aim, flight, catch, sand) → visuals.
- States: `ready` (1.4 s, no shots, Rivet can move and hop) → `playing` (when the chest fills: 1 s grace, still `playing`) → `cleared` (2.2 s) → next level; `dead` ends the game.

## 2. The pirate ship
| | Value | Why |
|---|---|---|
| Waterline | `ship.y = 318` | DESIGN §2; the waves strip covers the hull bottom |
| Range | `[max(180, xMin+110), min(780, xMax−110)]` | The ship stays inside the play range on phones too |
| Cruise | 24 / 26 / 28 / 22 px/s (sunny / rain / wind / snow) | Slow and readable; a little brisker in the wind |
| Ease | accel 12 px/s², desired speed `min(cruise, √(2·a·dist))` | A braking parabola into each end (≈ 28 px), then it accelerates back over ~2 s: never a snap |
| Turnaround | `dir` flips only once stopped at the end, and never during an aim telegraph | The muzzle (on the facing side) never jumps while the X is shown |
| `turn` (extra) | eases toward `dir` at 3/s | Optional smooth −1..1 facing for a squash-turn in the renderer |
| Bob / roll | 3 px / 0.03 rad at 0.4 Hz, × 1 / 1.3 / 1.6 / 1.15 per zone; roll lags the bob by a quarter period | The hull rides the swell; rain and wind are bouncier |
| Recoil | `recoil = 1` on fire, decays with τ = 0.13 s (gone in ≈ 0.4 s); roll kicks back 0.05·recoil; the ship gets a velocity kick of −0.04 × the shot's vx, damped at 4/s | Momentum-flavoured push of ≈ 3 px |
| Aim glow | `aim` = smoothstep(t / peek) while aiming, then decays with τ = 0.12 s | The cannon glows up to the shot |
| Muzzle | `(x + 46·dir, y − 62)` = y 256 (bob not included) | DESIGN §2 |

## 3. Cannon shots (ballistic flight)
Per item, both on the way up and down:

```
vy += (g − k·vy)·h          rising decelerates fast, falling approaches vT = g/k
vx += (wind.x·windK − kx·vx)·h
```

| Kind | g (px/s²) | k (1/s) | windK | Spin (rad/s) | Muzzle → rim, Sunny Normal | Value |
|---|---|---|---|---|---|---|
| coin (r 15) | 250 | 0.40 | 0.35 | 3–5 | **2.58 s** (lands ≈ 300 px/s) | 1 (10 points × mult) |
| gold doubloon (r 20) | 300 | 0.25 | 0.20 | 6–8 | 2.32 s (heavier, flatter fall) | **5** (50 × mult) |
| coconut (r 19) | 210 | 0.55 | 0.45 | 1.5–2.5 (tumble) | 2.88 s (a floaty lob, easy to read) | heart −1 |

Sideways drag `kx = 0.25/s` for all kinds: a launch vx keeps about half its speed by the time the item lands, so the arc looks like a real lob, and the solver accounts for it.

- **Apex** `apexY` = 120 / 120 / 125 / 130 (sunny / rain / wind / snow): DESIGN asks for 95–150. Wind and snow loft a little higher.
- **Speed factor `f`** = difficulty (`fallMul`: Easy 0.82, Hard 1.12) × zone (`zoneFall`: rain 1.15 wet coins, snow 0.85 cold air) × (1 + 0.12 per loop), capped at 1.7. It scales `g` by f², the drags and windK by f, and leaves the arc's **shape unchanged**: every flight is just f× faster. Coin flight times: Easy 3.2 s, rain 2.25 s, snow 3.0 s, Hard 2.3 s.
- **Launch solve** (deterministic, `_ballistic(kind)`, cached per kind per level): bisection on vy0 using the *same discrete integrator* the world runs, so the apex is exactly `apexY`; one more pass gives the time `T` to the rest rim height (384, descending) and the unit sideways travel `D` (px per 1 px/s of launch vx, with drag, no wind). Because vertical motion does not depend on x, `vx0 = (target − muzzleX) / D`. Measured landing error at rim height with no wind: **0.000 px** over every zone, loop 2 and every difficulty (the test allows ±6).
- **Aim telegraph** (`peek`, 0.6 s; Easy 0.8 s): the item waits invisibly at the muzzle and follows the ship; `markA` fades in over 0.25 s; `mark` = the target x; `ship.aim` rises 0 → 1. Events `aim {id, kind, mark}` and `peek {id, kind, x: mark}` fire together.
- **Fire**: at the end of the telegraph the world solves the launch from the actual muzzle, sets `ship.recoil = 1` and emits `fire {id, kind, x, y}` then `drop {id, kind, x}`.
- **The X in flight**: every 0.1 s the world forward-integrates the item from its current state with the current wind held (the eased gust target if a gust is blowing in) and caches the path (`it._path`, every sub-step until the sand). `mark` glides toward each new prediction at 10/s, so in a gust the X **slides** and never jumps. With no wind it stays exactly on the target. `rising` = vy < 0.
- **Side limits**: items bounce softly (restitution 0.35) off the play-range sides, so a blown coin always stays where Rivet can reach.
- **`predict(it, Y)`** returns the descending crossing `{t, x}` from the cached path (the no-wind plan while aiming; the wind-aware path in flight); `itemAt(it, τ)` samples it. Both are O(path) lookups, so the bot and the fairness check stay cheap. Passing a `windX` traces a scratch path with that wind.

## 4. Catching, landing and scoring
- **Catch test:** only a **falling** item (vy > 0) can be caught. It must enter the basket opening from above in a sub-step, measured against the moving rim (`y − rimY` goes from < 0 to ≥ 0) with the x interpolated at that crossing within `36 + r·0.5` (Easy 44) of the interpolated rimX. A Spring Hop rim sweeping up past a rising coin does not catch it (tested).
- **Coin on the sand:** `miss` (streak and mult reset, no heart lost), one small hop (restitution 0.3, ground g 900 → ≈ 6 px), then it sinks at 14 px/s while fading over 0.6 s. The X fades out over 0.25 s.
- **Coconut on the sand:** `puffland` on the first impact, then up to 3 bounces (restitution 0.45, ≈ 10 px), it keeps 60 % of its vx and **rolls** with friction 160 px/s² (rotation = vx / r, no slip), stops, and fades over 0.8 s. State `ground` (no pop).
- **Coconut caught:** `zap` (dizzy), hearts −1, the streak resets, 1.2 s invulnerability (Easy 1.6, Hard 1.0). A coconut caught while blinking pops harmlessly (`pop`). At 0 hearts: `dead`.
- **Scoring:** points = value × 10 × mult. Streak thresholds `[0, 8, 20]` → ×1/×2/×3 (Easy `[0, 5, 12]`), `multup` on each step up.
- **Chest:** every coin or doubloon +1. Targets **18 / 22 / 26 / 30** (Easy 14/17/20/23, Hard 22/26/30/34). Full → `jarfull`; the cannon stops (aiming items removed) and flying coconuts pop; 1 s grace for flying coins; `cleared` with bonus = hearts × 100 and +1 heart on the first loop (two on Easy, none on Hard).

## 5. Shot scheduler and fairness
- **Gap between shots:** Normal 2.2 / 1.95 / 1.85 / 1.7 s (sunny / rain / wind / snow), Easy 2.8 / 2.5 / 2.35 / 2.2, Hard 1.7 / 1.55 / 1.45 / 1.35, jittered ±15 %, −8 % per loop (min 0.8 s). With ≈ 3.2 s from aim to landing, one or two items are in the air at once.
- **Mix:** gold 8 % of coins (≈ 1 in 12) plus one guaranteed by mid-chest. Coconuts: sunny 8 % (none in the first 20 s of the first loop), rain 16 %, wind 14 %, snow 18 %; +12 % per loop from loop 2, capped at 48 % (Easy ≈ 60 % of these, +6 %/loop, cap 30 %; Hard cap 52 %). Never more than 2 coconuts in a row; 40 % of coconuts aim within ±150 px of Rivet (60 % on Hard).
- **Fair target:** up to 40 random candidates in `[max(80, xMin+10), min(880, xMax−10)]`. A new shot's crossing time is `now + peek + T(kind)`, independent of x, so each candidate costs O(1):
  - coin: `|x − lastCoin.x| − 36 − 230·Δt` (chainable at 230 px/s, Easy 150, Hard 280; with no coin pending, reach from Rivet), plus 3 × (110 − d) when it lands within 110 px and 0.7 s of a coconut;
  - coconut: (110 − d) against every pending coin. From loop 3 the keep-out shrinks 35 px per loop (min 40).
- Measured (10 seeds × 4 levels): unfair coin pairs < 1 % in calm weather, < 6 % in wind (a later gust moves an earlier coin: the Spring Hop is the answer), ≤ 2 coconut/coin conflicts, a doubloon in every level.
- `setPlayRange(xMin, xMax)` (mobile) clamps Rivet, the ship range and targets; aiming items are re-aimed into the new range (mark + plan), flying ones are moved in.

## 6. Rivet and the Spring Hop
Unchanged from the sister catcher (tested): max speed 380 px/s, accel 2400 / brake 3000 px/s², pointer-follow `v = min(vmax, 13·dx, √(2·0.5·4200·dx))` (stops within 3 px, overshoot < 3 px), frosty sand on snow (grip × 0.35, slides ≈ 70 px), wind nudge ≤ 15 % of max speed, tilt ≤ 0.22 rad, basket sway spring (1.6 Hz, ζ 0.22, ≤ 10 px), squash on catch / bonk / landing.
- **Spring Hop** (`action()`): impulse 570 px/s, gravity 1630 px/s² → apex **100 px**, air time **0.70 s**, sideways speed × 1.35 in the air, recharge 2.5 s from landing (Easy 2.0, Hard 3.0). `rimY = y − 46`, so a hop meets a falling coin 0.3–0.5 s earlier, before the wind takes it. `flame` = the spring push (1 at take-off, follows the rise speed).

## 7. Wind (Windy Point)
- Gusts only where `windMax > 0`: 110 px/s² on Normal (Easy 75, Hard 140), +10 % per loop. First telegraph after 4 s; `gustwarn {dir}` 1.2 s before each `gust {dir, strength}`; strength ∈ [0.45, 1] × windMax, one in five a lull (× 0.2); smoothstep ease over 0.6 s; every 5–8 s; the direction flips 70 % of the time; ±8 % deterministic turbulence. `wind.level` = |x| / windMax.
- Effect on shots: wind is an acceleration `wind.x × windK` (coin 0.35, doubloon 0.20, coconut 0.45). A full 110 gust held through a whole coin flight moves its landing by about 100 px; gold about half. The X slides there as the gust blows in.

## 8. Weather particles (`RT.Weather`)
- Fixed 1/60 s sub-steps, deterministic for any dt partition. Hard cap **176** particles (< 180), at most 64 gameplay fx, held during hand-overs and fx spam (tested).
- **Sunny:** 9 sun **glints on the sea** (sparkle sprite, back layer, y 300–380, sin² life), 6 back motes and 1 front mote.
- **Rain:** 32 back drops (470–560 px/s) that end **on the sea** (y 300–400) and leave a flat ring 35 % of the time (`splash` sprite, back layer, `sy = 0.35`), and 16 front drops (760–880 px/s) that **splash on the sand** at y 488–496. Both slant with a base lean plus the wind.
- **Wind:** 13 streaks in 2 layers (speed and alpha follow `wind.level`, preview the new direction during `wind.warn`), 10 palm **leaf** bits on a falling-leaf pendulum whose velocity relaxes to `wind.x`.
- **Snow:** 3 depth layers (28 / 20 / 8) with pendulum drift, tumble and wind parallax.
- **Fx** — `burst(kind, x, y, n, {dir})`:
  - `cannon`: smoke at the muzzle, blown out toward `dir`, then rising (g −28) and **drifting with the wind**, growing × 2.6 over 0.8–1.3 s. Call it on `fire` with `{dir: ship.dir}`.
  - `dizzy` (alias `zap`): n small stars **orbiting** an ellipse (r 18–26 px, 6.5 rad/s) around (x, y), rising slowly, ~0.9 s. Call it above Rivet's head on `zap`.
  - `sand`, `sparkle`, `twinkle`, `puff`, `splash`, `confetti` (ballistic, flutter, lands on the sand).
  - `jet(x, y, s)`: **Spring Hop sand** at Rivet's feet: ballistic `sand` clumps kicked to both sides (g 420, land on the sand) plus a sand-tinted dust `puff` half the time. Always emitted on the sand (y 490), whatever y is passed. `update()` also emits it automatically from `env.snail.flame` while Rivet is still within ≈ 40 px of the sand (take-off), so the renderer must not call `jet()` every frame (`{autoJet:false}` turns this off).
- Sprite names: sparkle, twinkle, puff, rain, splash, snowflake, streak, leaf, dizzy, mote, sand, plus `dot` and `confetti`. Draw with translate → rotate → scale(flipX, `sy` ?? 1).

## 9. Bot (`RT.Bot`)
1. Predicts each item's **descending** crossing of the resting rim with `world.predict()` (the cannon plan while aiming = the X, then the wind-aware cached path). Rising coins just have a later crossing, so the bot waits under the X for the descent. Items are noticed after (1 − skill)·0.45 s of the telegraph.
2. DP chain of reachable coins (value + 2 each), reachability `|Δx| ≤ v·Δt + slack`, v = 380·(0.78 + 0.15·skill), × 0.8 on frosty sand. It heads for the first coin and leans toward the next.
3. Spring Hop: simulates a hop starting now against `itemAt()` for coins arriving within 1.2 s, and hops when that catches a **falling** coin it could not reach otherwise (or a doubloon) with no coconut on the hop path.
4. Coconuts: side-steps toward its plan's side; a lower-skill bot overlooks (1 − skill)·30 % of them.
5. Below skill 1: reaction delay 0.05 + 0.3·(1 − skill) s, aim noise σ 24·(1 − skill) px, slower decisions. Skill 1 clears the first loop on Normal (10/10 seeds, no hearts lost); 0.8 is the title demo.

## 10. Results
`node tests/unit/run.js`: **32 tests, all passing** (determinism, solver accuracy for every zone and difficulty, apex range, ship range and eased turns, X sliding in wind, only falling items caught, scoring, gold × 5, coconut bonk, chest clear, zone change, fairness, bot, weather bounds). Ten minutes of world + bot + weather simulate in about 1.3 s.

### Player models
`node tests/sim/players.js --n 30 --models kid4,kid6,casual,bot0.8,bot1.0,park --diffs easy,normal` (15 min cap; full tables in `tests/sim/results/players_ballistic.md`). The human models watch the X; a less anticipating player is pulled toward the coin itself as it comes down.

| Model | Diff | Clears sunny / rain / wind / snow (loop 1) | Median s per level | Catch rate sunny | Survival median |
|---|---|---|---|---|---|
| kid4 (4-year-old) | **easy** | 100 / 100 / 100 / 100 % | 49 / 56 / 62 / 73 | 0.91 | 11.8 min |
| kid4 | normal | 100 / 93 / 80 / 57 % | 53 / 64 / 74 / 95 | 0.83 | 6.4 min |
| kid6 (6-year-old) | **normal** | 100 / 100 / 97 / 93 % | 47 / 56 / 68 / 83 | 0.97 | 7.5 min |
| kid6 | easy | 100 % for all four | 44 / 51 / 58 / 70 | 0.99 | 14.0 min |
| casual adult | normal | 100 % for all four | 45 / 54 / 61 / 70 | 1.00 | 10.0 min |
| bot 0.8 (title demo) | normal | 100 % for all four | 46 / 54 / 60 / 69 | 1.00 | 13.6 min |
| bot 1.0 | normal | 100 % for all four | 46 / 54 / 60 / 68 | 0.99 | ≥ 15 min (30 % die) |
| park (never moves) | normal | 60 % sunny | 356 | 0.12 | 6.5 min (always dies) |

- Levels take about **45–95 s** for children and adults (target 45–90 s; only kid4 on Normal snow runs a bit longer).
- Sunny Cove on Normal is very winnable for a 6-year-old (100 %, 97 % catch rate); on Easy it is very winnable for a 4-year-old (100 %, 91 % catch rate, the whole first loop 100 %).
- Doubloons earn about a third of all coin points (the twist matters). Kids reach ×2 in every run.
