# Zuzu's Treehouse Beat: Mechanics

Code: `game/js/rng.js`, `world.js`, `weather.js`, `bot.js`. Tests: `node tests/unit/run.js` (28 tests, about 3 s).
High-speed playtest: `node tests/sim/run.js` (about 15 s at `--runs 10`; results in `tests/sim/results/summary.md`), `node tests/sim/playtest.js`, quick sweeps with `node tests/sim/tune.js normal '{}' kid,kid6,casual 40`.
The contract is `DESIGN.md §5`. This file has the numbers, the formulas and the small additions.

## 1. Clock and simulation
- `update(dt)` clamps dt to 0..0.5 s and runs fixed sub-steps of `cfg.step = 1/120 s`. Leftover time stays in `w._acc`.
- `songTime` starts at `−readyBeats·beatLen` (count-in, state `'ready'`). **`w.readyBeats = max(cfg.readyBeats 4, flightBeats + 1)`**, so the first coin (landing on beat 0) is always tossed during the count-in (Moon Lookout: 5-beat count-in, one silent beat before "3"). At 0 the first downbeat plays, `count {n:0}` ("Go!") fires and the state becomes `'playing'`.
- **Tap time** = `songTime + _acc + offset`: the real time of the call between two sub-steps plus the timing-offset setting.
- **Render**: coins: `w.notePos(note, w.songTime + w._acc)` every frame (closed-form, no interpolation needed). Zuzu: `pos = zuzu._ppos + (zuzu.pos − zuzu._ppos)·(_acc / step)`.
- **Determinism**: the chart of level *i* depends only on `(seed, i, difficulty config)`. Same seed + same taps at the same sub-steps → same events, score, coin paths (tested, also for different dt partitions). The miss bounce uses a hash of `(seed, note.id)`, not the RNG stream.
- `main.js` compatibility: unchanged API `update / drainEvents / tap(lane, offset) / startLevel / getState / cfg.oneButton / levelsCleared / deadT / _die`. `w.kit` is an alias of `w.zuzu` (main.js reads `w.kit.lane`). `w.approach = w.flight`.

## 2. Physics of the toss (the twist)
Play box P: x 0..1 left→right, y 0..1 top→bottom (y down). `GEOM.launch = (0.13, 0.40)`, pads at y 0.84 (x 0.42 / 0.63 / 0.84), `deckY 0.97`, `top 0.02`.

A coin tossed at `tLaunch = time − T` (T = `w.flight = flightBeats·beatLen`), τ = t − tLaunch:
```
x(τ) = x0 + vx·τ                 vx = (pad.x − x0) / T
y(τ) = y0 + vy·τ + ½·g·τ²        vy = (Δy − ½·g·T²) / T,   Δy = pad.y − y0 = 0.44
```
It is at Bongo's hand at tLaunch and exactly on the pad centre at `time` (tested to 1e-9 for every coin of 16 levels × 2 diffs × 2 seeds).
Height of the rise above the hand: `h = vy²/(2g) = (k − Δy)²/(4k)` with `k = ½·g·T²` — **independent of T and of the drum**. So a floor is defined by its apex: `k = Δy + 2h + 2·√(h·(Δy + h))`, `g = 2k/T²`. All three drums share the apex height; the far drum just gets a faster vx.

### Gravity table (lap 0)
| floor | bpm | gravKind | flightBeats | flight (s) | apex y (P) | grav (P-heights/s²) | feel |
|---|---|---|---|---|---|---|---|
| Root Hollow | 84 | normal | 2 | 1.43 | 0.22 | **1.44** | the reference arc |
| Vine Lounge | 92 | floaty | 3 | 1.96 | 0.08 | **1.08** | high lazy arcs, 37 % longer |
| Rain Deck | 100 | heavy | 2 | 1.20 | 0.29 | **1.60** | low and quick (shortest flight, flattest arc) |
| Moon Lookout | 104 | floaty (very) | 4 | 2.31 | 0.06 | **0.81** | moon arcs, almost to the top, ~2× the rain flight |

Rain Deck uses 2 beats, not 1: 1 beat at 100 BPM is 0.6 s, below the 0.75 s read time. Its "heaviness" therefore shows as the lowest apex (+0.07 below Root Hollow) and the quickest flight, with the highest g of the four (+11 %). Time to apex: rain < roots < vines < moon (tested).

### Lap speed-up
- `bpm = base + min(lapBpm·lap, lapBpmMax)` = +8 per lap, capped at +24 (lap 3+).
- `flightBeats` = the floor's base, increased while `flightBeats·beatLen < minFlight (0.75 s)` (never needed up to the cap; tested by forcing it).
- The **apex stays** (same picture), `g` is re-solved: `g = 2k/T²` → each lap is a little heavier and quicker.

| lap | Root Hollow | Vine Lounge | Rain Deck | Moon Lookout |
|---|---|---|---|---|
| 0 | 84 BPM, 1.43 s, g 1.44 | 92, 1.96 s, 1.08 | 100, 1.20 s, 1.60 | 104, 2.31 s, 0.81 |
| 1 | 92, 1.30 s, 1.73 | 100, 1.80 s, 1.28 | 108, 1.11 s, 1.87 | 112, 2.14 s, 0.94 |
| 2 | 100, 1.20 s, 2.04 | 108, 1.67 s, 1.49 | 116, 1.03 s, 2.15 | 120, 2.00 s, 1.08 |
| 3+ | 108, 1.11 s, 2.38 | 116, 1.55 s, 1.72 | 124, 0.97 s, 2.46 | 128, 1.88 s, 1.22 |

`JB.World.physics(tod, lap, cfg)` returns `{bpm, beatLen, flightBeats, flight, grav, apexY, gravKind}`; `JB.LEVELS[i].grav / .flight` hold the lap-0 values.

### Spin
`rot = spinK·(x − launch.x)` (spinK 9 rad/P) in flight, bounce and roll → spin rate ∝ vx, about one slow turn on the way to the far drum, and a rolling coin turns with its travel.

### Missed coin: bonk, bounce, roll, fade (`notePos` after `time` for any coin not caught)
Starts **at landing** (on the beat), also while the coin is still `'live'` in the late good window; an early-missed coin keeps flying to the drum first. Caught coins: `vis false` from the moment of the hit.
1. Rim bonk: `vy' = −rimRest·vy_land` (0.22), `vx' = ±U(0.12, 0.22)` P/s (seeded per coin, 65 % back toward Bongo; the right drum always kicks back).
2. Ballistic under the floor's g down to `deckY`; each impact `vy ← −deckRest·vy` (0.45), `vx ← 0.8·vx`, at most `deckBounces` (2) more bounces.
3. Roll on the deck: `x = xr + vx·(1 − e^(−3τ))/3`.
4. Alpha 1 until 0.75 s after landing, then linear to 0 at 1.2 s; `vis false` after.
First deck impact: 0.62–0.95 s (rain … moon); two deck impacts inside the 1.2 s on Root Hollow and Rain Deck, one (and a bounce in the air while fading) on the floaty floors. Stays inside x 0.1..1.0, y ≥ top, y ≤ deckY (tested on all floors, laps 0 and 3).
**Deviation**: the brief said rim restitution ~0.45. With 0.45 the coin is still flying when it fades out (first deck hit at 1.0–1.5 s). 0.22 keeps a clear "bonk" pop (0.03–0.05 P) and lands on the deck while visible.

### Hit event velocity
`hit.vx = note.vx`, `hit.vy = note.vy + g·T` (P/s at landing, down > 0) for the renderer's bounce-into-the-jar fx.

## 3. Chart generator (`_genChart`, seeded by `mix(seed, level)`)
1. `bars = round(songSec / barLen) + lapBars·lap`, capped at `floor(songMaxSec / barLen)`. `songLen = (bars−1)·4·beatLen + beatLen`.
2. Bar 0: one coin on beat 1. Floor 1 bar 1: two coins. Other levels: bar 1 ≤ 3 coins. Last bar: one coin on beat 1, pitch 7 ("ta-da").
3. Other bars: density `densStart[floor] + densLap·lap` ramping by `densRamp`, 8-bar phrases (+0.5 on bars 7–8, −0.5 on bar 1), one of 25 one-bar patterns written in two roles: `A` = the bar's main drum, `B` = its partner drum.
4. **Drums (3)**: `B` is a neighbour of `A` while `level < wideFrom` (Normal/Easy floor 1); later any other drum. A new bar keeps `A` (`laneKeep`), swaps A/B (call-and-response `repeatChance`), or moves; on floor 1 only to a drum within one step of the previous coin's drum → **floor 1 never jumps left ↔ right** (tested). No 0.25 s drum change on Normal/Easy (a bar starting right after a beat-3.5 eighth starts on that drum).
5. Pitch: random walk −2..+2 on degrees 0..7, the right drum leans up, downbeats snap to 0/2/4/7.
6. `kind`: `'sun'` with `sunChance` 5 % (not in bars 0–1 or the last bar), else `'coin'`.
7. `minGap` filter between landings at different times (any drums).
8. **Chords** (from level index `chordsFrom`: Normal 2 = floor 3, Hard 1 = floor 2, Easy never): a quarter-note landing with ≥ 1 beat of space on both sides becomes a chord with p = `chordChance` (0.12 / Hard 0.16): a second coin on another drum (Normal: neighbour; Hard: any), pitch +2. Both coins have `chord: true`; never two chords in a row. ≈ 7 chords per Normal floor-3 song.
9. Each note gets its flight (`_launch`): `tLaunch, x0, y0, vx, vy, g`.

| floor (lap 0) | BPM | song | Easy coins | Normal coins | Hard coins | Normal chords |
|---|---|---|---|---|---|---|
| Root Hollow | 84 | 57.9 s | 34 | 43 | 57 | 0 |
| Vine Lounge | 92 | 58.0 s | 44 | 52 | 84 | 0 (Hard 8) |
| Rain Deck | 100 | 58.2 s | 59 | 77 | 100 | 7 |
| Moon Lookout | 104 | 58.3 s | 69 | 94 | 112 | 7.5 |

## 4. CONFIG (`JB.CONFIG`, per-difficulty overrides in `JB.DIFFICULTY`)
| key | Normal | Easy | Hard | unit | why |
|---|---|---|---|---|---|
| `step` / `maxDt` | 1/120 / 0.5 | | | s | fixed sub-step; a hidden tab can't run a whole song in one frame |
| `readyBeats` | 4 | | | beats | minimum count-in (raised to flightBeats + 1) |
| `clearedTime` | 2.6 | | | s | "floor cleared" moment, then the vine lift goes up by itself |
| `lapBpm` / `lapBpmMax` | 8 / 24 | | | BPM | later laps a bit faster, capped so endless play stays playable |
| `minFlight` | 0.75 | | | s | minimum air time (read time of an arc) |
| `spinK` | 9 | | | rad/P | slow spin ∝ horizontal travel |
| `rimRest` | 0.22 | | | × | rim bonk of a missed coin (see §2 deviation) |
| `missKick` | [0.12, 0.22] | | | P/s | seeded sideways speed after the bonk |
| `deckRest` / `deckBounces` / `deckFric` | 0.45 / 2 / 0.8 | | | ×, n, × | bounces on the deck |
| `rollDrag` | 3 | | | 1/s | roll slows exponentially |
| `missFade` | [0.75, 1.2] | | | s | fade window after landing |
| `songSec`, `lapBars`, `songMaxSec` | 60, 4, 75 | | | s, bars | about a minute per floor |
| `minGap` | 0.24 | 0.5 | 0.18 | s | no two landings closer (chords exempt) |
| `eighthsFrom` | 1 | 99 | 0 | level | Normal floor 1 is quarters only |
| `crossEighths` | false | false | true | | drum-jumping eighths only for adults |
| `wideFrom` | 1 | 1 | 0 | level | floor 1: a bar's two drums are neighbours |
| `maxDensity` | 6 | 4 | 6 | coins/bar | |
| `densStart`, `densRamp`, `densLap` | [1.5,1.8,2.3,2.9], 1.2, 0.4 | [1.2,1.6,2.0,2.4], 0.8, 0.3 | [2.2,2.8,3.2,3.6], 1.4, 0.4 | coins/bar | gentle start, ramp within and across floors (fork playtest values) |
| `repeatChance`, `laneKeep` | 0.35, 0.55 | | | p | call-and-response, calm runs |
| `sunChance` | 0.05 | | | p | rare sun coin (×3) |
| `chordsFrom` / `chordChance` | 2 / 0.12 | 99 | 1 / 0.16 | level / p | two-coin chords only from floor 3 (Hard floor 2), never Easy |
| `perfectWin` / `goodWin` / `earlyWin` | 0.075 / 0.17 / 0.34 | 0.10 / 0.22 / 0.34 | 0.055 / 0.09 / 0.28 | s | DESIGN §5.1 |
| `oneButton` | false | **true** | false | | Easy: any tap catches the next coin |
| `wrongLaneMiss` | true | false | true | | a tap on an empty drum while another drum's coin is in the good window misses that coin |
| `grooveStart`, `perfectGain`, `goodGain` | 0.6, 0.035, 0.02 | | | meter | |
| `missCost` | 0.08 | 0.04 | 0.13 | meter | also early and wrong-drum misses |
| `firstLevelCostMul` | 0.5 | 1 | 1 | × | Normal floor 1 very winnable for a 6-year-old |
| `emptyCost` | 0.02 | 0 | 0 | meter | × firstLevelCostMul, level index 0 only (anti-metronome) |
| `grooveFloor`, `grooveFloorLevels` | 0, 0 | 0.05, 1 | | | Easy floor 1 cannot be lost |
| `grooveLow` | 0.25 | | | meter | `groovelow` warning |
| `comboStep`, `multMax`, `comboBreakMin` | 10, 4, 5 | | | catches | ×2/×3/×4 |
| `perfectPts`, `goodPts`, `sunMul`, `clearBonus` | 100, 50, 3, 1000 | | | points | bonus = round(groove·1000)·(1 + lap) |
| `zuzuOmega`, `zuzuZeta` | 44, 0.68 | | | rad/s, — | Zuzu's spring: ≈ 5 % overshoot, 90 % in ≈ 0.06 s, settled (±2 %) ≈ 0.13 s |
| `tapTime`, `tapFirst` | 0.18, 0.08 | | | s | tap frame |
| `happyStreak`, `happyTime` | 3, 0.5 | | | n, s | 3 perfects in a row → happy |
| `oopsTime` | 0.45 | | | s | `zuzu.oops` after a miss |
| `tossTime` | 0.25 | | | s | Bongo's toss frame |

## 5. Judging, buzz meter, combo, score
- **Hit**: the earliest live coin on the tapped drum (any drum for −1) with |err| ≤ goodWin; perfect if ≤ perfectWin.
- **Early miss** (anti-spam): no hit, but a live coin on that drum lands between goodWin and earlyWin after the tap → missed early.
- **Wrong drum**: a drum tap that judges nothing while another drum has a live coin within ±goodWin misses that coin.
- **Empty tap**: `empty`; costs `emptyCost × firstLevelCostMul` on level index 0 (Normal only).
- **Untapped**: `miss` on the first step with `songTime > time + goodWin`.
- **Chords**: two taps (two thumbs) catch both; `stats.chords` counts chords where both coins were caught. One tap → the partner is missed late; a tap on the third drum → wrong-drum miss.
- Buzz meter: start 0.6, perfect +0.035, good +0.02, miss −missCost (×0.5 on Normal floor 1). Clamped 0..1; Easy ≥ 0.05 on floor 1. 0 → `'dead'` once.
- Combo +1 per catch; every 10 → mult +1 (max 4). A miss resets (`combobreak` if ≥ 5). Points = `(100 | 50) × mult × (sun ? 3 : 1)`.

## 6. Zuzu and Bongo
- `zuzu.lane` = the drum of the last tap; with lane −1 (Easy) the drum of the coin it judged. `pos` (0..2, may overshoot by ≈ 0.05) follows an under-damped spring `d'' = −ω²d − 2ζωd'`, integrated exactly per sub-step (frame-rate independent). Fields: `lane, pos, _ppos, vel, frame, tapT (s since tap), happy (s left), sleepy (0/1), oops (s left)`.
- `zuzu.frame`: sleepy (dead) > tap (first 0.08 s after a tap) > happy (0.5 s after the 3rd perfect in a row, or while `'cleared'`) > tap (< 0.18 s) > idle.
- `bongo = {frame: 'idle'|'toss', tossT}`: `toss` for 0.25 s after each `toss` event (chords toss two coins in the same step).

## 7. Weather (`JB.Weather`)
Fixed 1/60 s steps → deterministic for any dt partition. Ambient counts scale with screen area (×0.6–1.5). Ambient budget 108 (incl. splashes ≤ 14), fx 40, hard cap 150 (< 160); tested at 960×540, 1280×540, 560×1600, 720×1600, 960×960, 320×480 with burst spam, resizes and hand-overs.
`resize(w, h, {deckY})` sets the deck line in px (default 0.9·h; it scales with h when only the size changes). `update(dt, {beat, grav, kitX, kitY})`.

| floor | particles (motion) | ambient |
|---|---|---|
| 0 Root Hollow | `mote` pollen in 3 morning light shafts; `leaf` back + front (pendulum tumble); warm `dot`s | warm tint 0.05; `shafts` |
| 1 Vine Lounge | `butterfly` back + front (flapping `sx`); `mote` drift; `dot`s | green tint 0.05 |
| 2 Rain Deck | `drop` in two depth layers (back: small, dim, terminal 430–520 px/s, splash a little above the deck line; front: big, 640–760 px/s, splash on it); `splash` crowns (0.22–0.32 s, grow + fade); `dot`s | cool tint 0.08 |
| 3 Moon Lookout | `star` (back, twinkle in place); `firefly` back + front (blink); `dot`s | navy 0.16, glow 1 |

- **Raindrop**: `v' = g_s − v·g_s/vt` (linear drag → terminal speed vt), `g_s = (grav / 1.44)·1.6·H` px/s², so the floor's gravity drives the rain (heavier → accelerates faster; tested). Wind lean `vx = lean·vy` (0.10 back / 0.13 front), `rot = −atan2(vx, vy)` (sprite points down along its velocity). Spawned already falling (0.55–0.9·vt).
- Leaf, butterfly, firefly, star, mote formulas unchanged from the fork (pendulum `θ = A·sin φ`, `vy = fall·(0.35 + cos²φ)`; wander with eased turn rate and 7–10 Hz flap; Gaussian blink; twinkle sines).
- `pulse()` (or an integer crossing of `env.beat`): size +12 % and a 3 px bob, decaying over ≈ 0.25 s.
- `burst(sprite, x, y, n, opts)`: `sparkle, star, leaf, firefly, mote, note, confetti, dot, drop, splash`; `'feather'`/`'fluff'` → `leaf`; unknown → `sparkle`.

## 8. Bot and player models
- `JB.Bot`: plans each coin 0.6 s ahead and taps with `offset = plannedTime − now`. Skill 1 = always perfect; else σ = 0.10·(1−skill) s, skip 0.3·(1−skill)², wrong drum (a neighbour) 0.12·(1−skill). Chords = two plans = two taps. `bot.stats = {taps, planned, skipped, wrongLane, perfect, good, miss, chords, levels, maxLevel}`.
- `tests/sim/players.js`: human models `toddler3`, `toddler`, `kid` (4–6), `kid6`, `casual`, `veteran`, `camper` (middle drum only) — they only notice a coin after its toss; exploits `spamBoth` (all 3 drums), `spamAlt`, `spamOne`, `spamFast`, `mashSlow(Both)`, `beatBoth` / `beatOne` (metronome), `idle`.
- `tests/sim/run.js` variants: `baseline`, `noChords` (`chordsFrom: 99`).

## 9. High-speed playtest headline (`node tests/sim/run.js --runs 10`, `tune.js … 30`, 8 floors max)
| player | clear floor 1 | clear 2 floors | clear 4 floors | accuracy |
|---|---|---|---|---|
| Easy toddler 3 | 100 % | 3 % | 0 % | 35 % |
| Easy toddler 3–4 | 100 % | 77 % | 7 % | 50 % |
| Easy kid 4–6 | 100 % | 100 % | 100 % | 75 % |
| Normal kid 4–6 | 87 % | 3–50 % | 0 % | 53–61 % |
| **Normal kid 6** | **100 %** | 97 % | 47 % | 73 % |
| Normal casual adult | 100 % | 100 % | 100 % | 92 % |
| Hard casual adult | 90 % | 83 % | 50 % | 82 % |
| Normal / Hard spam all drums, metronome all drums, idle | 0 % | | | |
| Easy idle | 100 % (unlosable) | 0 % | | |

Note: Easy is one-button, so a blind on-beat tapper (`easy · beatOne`) clears everything — by design for 3-year-olds (as in the fork). The models are reaction-based; real kids can also read the arc, so these are pessimistic for Normal floor 2+.

## 10. Additions / deviations to DESIGN §5.1 (for the integrator)
- `w.readyBeats` (count-in can be 5 beats on Moon Lookout; the `count` events are still 3, 2, 1, 0 on beats −3..0).
- `w.apexY`, `w.flightBeats`; `note.g` (gravity used for that coin); `note.chord`; `hit.chord`.
- `zuzu.vel`, `zuzu.oops`; `w.kit` = `w.zuzu`; `w.approach` = `w.flight`.
- `JB.World.physics(tod, lap, cfg)`, `JB.World.solveK(h)`, `JB.LEVELS[i].apexY / .flight`.
- `tap()` returns the event (`hit | miss | empty`) or `null`; `tap(lane)` clamps lane to 0..2.
- `stats.sun` replaces the fork's `stats.gold`; hit `kind` is `'coin' | 'sun'` (main.js still checks `kind === 'gold'` for the sparkle sound).
- Removed with Pip: `helper*` config keys, `w.helper`, `helperin / helpersave / helperout` events, `stats.saved / helpers`, `helperNow()`.
- `rimRest` 0.22 instead of ~0.45 (§2).
- Weather: `resize(w, h, {deckY})`, `update(dt, {beat, grav, kitX, kitY})`, sprites `drop` and `splash` added, `fluff` removed (alias → `leaf`).

## Medals (game over, `JB.UI.medalFor(diff, score, cleared)`)
Bronze = finish floor 1 (every small child who completes a song gets one). Silver / gold / platinum by the run's score and need ≥ 1 floor cleared. (Thresholds from the fork, to be re-tuned by the playtest.)

| difficulty | silver | gold | platinum |
|---|---|---|---|
| Easy | 5,000 | 50,000 | 100,000 |
| Normal | 20,000 | 75,000 | 250,000 |
| Hard | 50,000 | 150,000 | 450,000 |

## Playtest tuning applied (2026-12-01, `docs/reports/playtest.md`)
| key | old | new | why |
|---|---|---|---|
| `DIFFICULTY.normal.chordsFrom` | 2 | **4** | chords on the second climb only; Rain/Moon were spikes for 6-year-olds |
| `DIFFICULTY.normal.densStart` | [1.5, 1.8, 2.3, 2.9] | **[1.5, 1.8, 2.1, 2.4]** | no density jump onto the long Moon arcs |
| `DIFFICULTY.normal.missCost` | 0.08 | **0.07** | break-even accuracy ~73 % → ~70 % |
| `DIFFICULTY.normal.firstLevelCostMul` | 0.5 | **0.57** | keeps the floor-1 miss cost at 0.04 |
| `DIFFICULTY.easy.missCost` | 0.04 | **0.035** | softer floor 1 → 2 step for 3–4-year-olds |
| `DIFFICULTY.easy.densStart` | [1.2, 1.6, 2.0, 2.4] | **[1.2, 1.4, 1.8, 2.2]** | same smoothing on Easy |
| `UI.MEDALS` (ui.js) | easy 5k/50k/100k, normal 20k/75k/250k, hard 50k/150k/450k | **easy 5k/20k/75k, normal 10k/35k/120k, hard 35k/110k/300k** | silver ≈ 2 floors, gold = the whole treehouse, platinum = a good second climb |

Result (Normal 6-year-old model, 100 runs): clears the treehouse 45 → 84 %, floors 100/98/97/88 % (was 100/98/77/60 %). Normal floor 1 and all Normal/Hard exploits unchanged.
