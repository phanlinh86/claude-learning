# Bonbon's Candy Chime Tower: high-speed playtest report

Date 2026-12-28. Independent playtester. Headless, report-only: no file under `game/` was edited.
Harness: `tests/sim/playtester.js`, which loads `game/js/{rng,world,bot}.js` in a vm sandbox with a fake `window`. Its player models are written from scratch, not taken from `players.js`. `--set path=json` patches `BCC.World.CONFIG` in memory.
Raw tables are generated into `tests/sim/results/playtester-*.md`, which is not committed.

```
node tests/sim/playtester.js --part games   --seeds 40              # 1300 games × 600 s cap, 960×540, ≈ 40 s wall
node tests/sim/playtester.js --part windows                         # model-free timing windows
node tests/sim/playtester.js --part layouts --seeds 20              # iPhone / iPad portrait + landscape
node tests/sim/playtester.js --part rhythm  --seeds 20              # fixed-rhythm exploit sweep (d = 0–8 s)
node tests/sim/playtester.js --part endless --seeds 24              # 40-minute endless runs
# the recommended patch:
node tests/sim/playtester.js --part games --seeds 40 --set difficulty.easy.goldEvery=1.0 --set gold.onPath=0.5 --set difficulty.easy.crate=1.6
```

Total simulated: about 3,900 games, counting the stock and patched grids, the layout, rhythm and endless runs, and the tuning sweeps.

## Player models

| model | how it plays |
|---|---|
| `bot0.2 … bot0.9` | stock `BCC.Bot` |
| `kid4` (4 y) | look 0.8–2 s, finger 0.5–1.0 s, anticipates 55 % of its own lag (sd 0.2), 120 ms jitter, aim sd 0.25 block, ignores the sideways carry (20 %), impatient (taps anyway after 2–5 s), 15 % "tap as soon as it appears", 8 % attention lapses |
| `kid6` (6 y) | look 0.6–1.5 s, finger 0.35–0.65 s, anticipates 75 %, 80 ms jitter, aim sd 0.15, carry 50 %, patience 3–7 s, 7 % early taps |
| `adult` (casual) | finger 0.2–0.35 s, anticipates 92 %, 35 ms jitter, aim sd 0.06, carry 90 %, patient |
| `…Gold` | the same person, but they try for a floating golden note 60–75 % of the time. They wait until the drop guide lines up with the note and tap with their own lag (adult 80 % anticipated, ±60 ms; kid6 55 %, ±110 ms). They never risk a miss on purpose |
| `spam` / `spamFrame` | tap every 50–150 ms / every frame, never looking |
| `guideWait` | a child on Easy who waits for the guide to turn yellow ("Perfect"), then taps 0.25–0.5 s later |
| `perfect` | superhuman: drops on the first frame `predictLanding().perfect` is true |
| `rhythm d` | taps exactly d s after each new block appears; d is swept 0–8 s, then replayed with ±60 ms human jitter |

## 1. Timing windows (model-free, 4-block tower, 960×540)

| diff | swing period s (spring → winter) | share of time a drop stays | one stay window s | one Perfect window s |
|---|---|---|---|---|
| easy | 8.0 → 5.9 | 18 % | 0.72 → 0.53 | 0.32 → 0.23 |
| normal | 3.6 → 2.7 | 12 % | 0.22 → 0.17 | 0.07 → 0.05 |
| hard | 2.9 → 2.2 | 11 % | 0.17 → 0.12 | 0.03 (2 frames) |

Endless (spring, loop 4): Easy 0.48 s stay / 0.17 s Perfect. Normal 0.15 / 0.03.
**Every drop needs timing.** A blind tap stays at most 11–18 % of the time, and the held block never "just works".

## 2. Survival, score, pacing (stock CONFIG, 40 seeds × 600 s cap, 960×540)

| diff player | game over % | survival p50 s | score p10/p50/p90 | first point p50 s | spring clear % · time p50 | summer | autumn | winter |
|---|---|---|---|---|---|---|---|---|
| easy kid4 | 100 | 46 | 25/80/135 | 4.8 | 3 % · 77 s | 0 % | 0 % | 0 % |
| easy kid6 | 100 | 224 | 880/1645/3750 | 4.7 | **100 % · 53 s** | 98 % · 61 | 58 % · 64 | 35 % · 81 |
| easy adult | 0 | 600 | 14475/15175/15565 | 4.5 | 100 % · 45 s | 100 % · 47 | 100 % · 45 | 100 % · 48 |
| easy guideWait | 100 | 145 | 705/835/1275 | 0.8 | 100 % · 41 s | 90 % | 33 % | 0 % |
| easy bot0.2–0.9 | 0 | 600 | 9180–14570 (p50) | 4.5 | 100 % · 45–53 s | 100 % | 100 % | 100 % |
| normal kid6 | 100 | 17 | 10/20/45 | 4.1 | 0 % | — | — | — |
| normal adult | 100 | 138 | 215/905/1895 | 2.3 | 83 % · 43 s | 53 % · 68 | 15 % · 57 | 10 % · 54 |
| normal bot0.5 | 100 | 205 | 1050/2360/7390 | 2.2 | 98 % · 28 s | 93 % · 34 | 80 % · 46 | 50 % · 50 |
| normal bot0.7 | 10 | 600 | 13765/14980/16325 | 2.2 | 100 % · 25 s | 100 % · 26 | 100 % · 31 | 100 % · 42 |
| normal bot0.9 | 0 | 600 | 22285/23115/23790 | 2.2 | 100 % · 23 s | 100 % | 100 % | 100 % |
| hard adult | 100 | 36 | 60/165/525 | 1.9 | 20 % · 39 s | 3 % | 0 % | 0 % |
| hard bot0.9 | 0 | 600 | 17440/18715/19395 | 1.9 | 100 % · 20 s | 100 % · 28 | 100 % · 35 | 100 % · 38 |
| any spam / spamFrame | 100 | 6 (12 on Easy) | 10–80 | 0.5 | 0 % | | | |
| any perfect | 0 | 600 | 18.5k / 46.7k / 41.5k | 0.5–2.2 | 100 % · 20–41 s | | | |

**Hearts running out, per season reached (stock):**
- Easy kid6: 0 / 3 / 41 / 39 %.
- Easy kid4: 98 % in spring.
- Normal adult: 18 / 36 / 71 / 33 %.
- Normal bot0.5: 3 / 5 / 14 / 38 %.
- Hard adult: 80 / 88 %.

**Reading it:**
- **Pacing is on target.** People on Easy take 45–81 s per season (the 6-year-old: 53 / 61 / 64 / 81 s). Normal adults take 43–68 s. Fast bots take 20–50 s. The first point comes at about 4.5 s on Easy (the 8 s swing has to come round once) and 2.2 s on Normal.
- **The first season on Easy is easy for a 6-year-old:** 100 % clear, p50 53 s, 0 % run out of hearts. After that the year gets much harder for them: only 58 % clear autumn and 35 % clear winter.
- **The 4-year-old cannot play this game on any setting.** They clear spring 3 % of the time and lose all 6 hearts in about 46 s. Their misses come from a built-in lag of about 0.34 s, which is about the size of the whole half-window (0.36 s). None of the CONFIG knobs I tried (wider block, slower swing, 8 hearts, less sideways carry) lifted their spring clear rate above about 12 %. Reaching a 4-year-old needs a design change, such as a "drop on the next yellow" assist or a hold-to-aim control, not a number tweak. Easy is a 6-year-old mode, which matches REQUIREMENT.
- **Normal is not too generous; it is tight.** Every human model loses on Normal. The casual adult survives p50 138 s and clears winter 10 % of the time. Only bot skill ≥ 0.7 survives 10 minutes. The adult result depends on the jitter I assumed: at 15 ms jitter the adult still loses 98 % of games but clears spring 93 % and winter 23 %. Kids are not meant to play Normal (kid6 clears spring 0 %), so I am not proposing a Normal change. The parent's mode is demanding, and that is a design choice.
- **The stock `BCC.Bot` is much better than a person on Easy.** Even `bot0.2` never loses. It reads `predictLanding()` with almost no lag. Bot-based tests (the unit "first level easy" test, the mechanics engineer's §7 table) therefore overstate how easy the game is for children. Use human models for kid balance.

## 3. Golden note, notes, Encores (stock)

| diff player | golden spawned / level | caught % | notes / level | Encores / level | Encore wasted at max hearts |
|---|---|---|---|---|---|
| easy kid6 / kid6Gold | 1.67 / 1.64 | 72 / 84 | 8.1 | 1.26 / 1.37 | 10–15 % |
| easy adult / adultGold | 1.89 / 1.98 | 71 / 84 | 7.4 | 1.37 / 1.54 | 99–100 % |
| easy bots | 1.82–1.93 | 77–85 | 7.2–7.6 | 1.38–1.54 | 94–100 % |
| normal adult / adultGold | 1.52 / 1.39 | 79 / 86 | 8.6 / 8.3 | 1.27 / 1.26 | 29–30 % |
| normal bot0.5–0.9 | 1.13–1.36 | 79–87 | 7.6 | 1.12–1.32 | 48–100 % |
| hard bots | 0.73–1.12 | 80–89 | 5.7–8.2 | 0.64–1.23 | |

**Findings:**
- **Easy spawns too many golden notes:** about 1.9 per season, against a target of about 1. `difficulty.easy.goldEvery 0.7` means a golden note every 4–6 blocks.
- **Golden notes are caught too easily.** A player who ignores them still catches 71–79 %. A player who tries catches 84–86 %, above the 50–80 % target. The cause is that 65 % spawn right on the drop path.
- **Encores are mostly empty on Easy for anyone competent.** 94–100 % of them land at full hearts (6/6), so the +1 heart only matters for the child, who needs about 1.1 hearts per season from them. That is fine.

## 4. Exploits and degenerate strategies

| strategy | result | verdict |
|---|---|---|
| Spam tapping (every 50–150 ms, or every frame) | dead in 6 s (Normal/Hard), 12 s (Easy); 0 seasons; never catches a golden note. A buffered press only drops the next block at its spawn phase, which is not locked to the centre | **no exploit** |
| Fixed rhythm "tap d s after each block appears" (sweep 0–8 s) | best d clears at most 1 season in 240 s. With ±60 ms jitter: 100 % game over (Easy p50 174 s, Normal 59 s). The spawn phase drifts, so a rhythm never locks | **no exploit** |
| Wait for the yellow guide (Easy), human lag | Perfect only 6 % (the window is 0.23–0.32 s, shorter than the lag), spring 100 %, winter 0 % | fair: the guide helps but does not play for you |
| Frame-perfect "wait for the perfect moment" | 100 % Perfect, never loses, ×5 combo forever (Normal 46.7k points in 10 min, 81 seasons in 40 min) | superhuman only. Normal's Perfect window is 4 frames and Hard's is 2, so no person can do this. Acceptable |
| Hold the block and wait forever | no penalty or timeout for waiting | harmless (it only slows the game). Kids' models get impatient on their own |
| Tower never toppling | COM topples: Easy 0–0.3 per 100 drops (assist 0.6 slides blocks back); Normal adult 4.8 per 100; Hard adult 7.3 per 100 | Easy is nearly topple-free, which is right for kids. Topples are real on Normal/Hard |
| Golden-note hunting | trying costs the 6-year-old a little (more misses while waiting for the note: winter clear 35 → 28 %); adults gain about 0.15 Encores per season | balanced risk/reward |

Every one of the simulated games ran to game over or the time cap without an exception.

## 5. Endless loop after winter (40-minute cap)

| diff player | game over by 40 min | seasons cleared p50 (max) | ran out % per level, loop 0/1/2/3/4/5 |
|---|---|---|---|
| easy adult | 0 % | 42 (43) | 0 / 0 / 0 / 0 / 0 / 0 |
| easy bot0.9 | 0 % | 46 (47) | 0 everywhere |
| normal adult | 100 % (p50 75 s) | 1 (4) | 38 / 100 |
| normal bot0.7 | 100 % (p50 949 s) | 23 (31) | 0 / 0 / 0 / 4 / 11 / 8 |
| normal / hard bot0.9 | 0 % | 56 / 62 | 0 everywhere |

The loop ramp stops growing early. The swing reaches its cap (×1.6) at loop 5, the Perfect zone hits its floor (×0.8) at loop 4, and after that only the goal grows (+1 block per loop). So on Easy a competent adult never loses: 0 % across 377 endless levels. That suits a calm kids' mode and needs no change. On Normal the plateau sits right at the edge of bot0.7's skill.

## 6. Devices (Easy kid6 / Normal adult, 20 seeds, 400 s)

| layout | spring: stay % / Perfect % of time | Easy kid6 game over | Normal adult game over |
|---|---|---|---|
| desktop 960×540, iPhone landscape 844×390, iPad landscape 1024×768 | 17–18 / 8 (Easy), 12 / 3 (Normal) | 70–80 % | 100 % |
| **iPhone portrait 390×844** | **26 / 11**, 16 / 5 | **40 %** | **30 %** |
| **iPad portrait 768×1024** | **26 / 11**, 17 / 5 | **10 %** | **20 %** |

**Portrait is noticeably easier.** The `computeLayout` swing amplitude is `0.34·w`, which is about 2.0 units in portrait against 2.9 units in landscape. The gondola therefore moves about 30 % slower in block units and the stay window is about 45 % wider. MECHANICS says "an iPhone plays exactly like a desktop". That holds for landscape but not for portrait. This is a layout-code issue, not a CONFIG key, so I only report it. If you want to equalise, options are a portrait `swingA ≈ min(0.34·w, …)` scaled so that `swingA/unit ≈ 2.9`, or a matching `swingW` factor. Kids playing on an iPad in portrait will find it friendlier, which is not necessarily bad.

## 7. Recommended CONFIG changes (proven by re-simulation, same seeds and models)

```
difficulty.easy.goldEvery: 0.7 → 1.0     // Easy golden note every 6–8 blocks (was 4–6)
gold.onPath:               0.65 → 0.5    // half on the drop path, half beside it (needs timing)
difficulty.easy.crate:     1.45 → 1.6    // a slightly wider Easy block, for the 6-year-old's autumn/winter
```

| metric | stock | patched |
|---|---|---|
| golden / level: Easy kid6 · adult · bots | 1.67 · 1.89 · 1.82–1.93 | **1.08 · 1.18 · 1.17–1.22** |
| golden / level: Normal adult · bots; Hard bots | 1.52 · 1.13–1.36; 0.73–1.12 | 1.50 · 1.08–1.36; 0.72–1.10 (unchanged) |
| caught % when not trying: Easy adult · kid6 · Normal adult | 71 · 72 · 79 | **59 · 65 · 64** |
| caught % when trying: Easy adultGold · kid6Gold · Normal adultGold | 84 · 84 · 86 | **79 · 84 · 75** |
| Easy kid6: spring / summer / autumn / winter clear | 100 / 98 / 58 / 35 % | **100 / 98 / 90 / 60 %** |
| Easy kid6: ran out in autumn / winter | 41 / 39 % | **8 / 33 %** |
| Easy kid6: survival p50 · seasons cleared p50 | 224 s · 3 | **319 s · 5** |
| Easy kid6: season times p50 | 53 / 61 / 64 / 81 s | 53 / 58 / 61 / 75 s |
| Easy adult: season times p50 | 45 / 47 / 45 / 48 s | 45 / 47 / 45 / 48 s (unchanged) |
| Easy Encores / level (kid6) | 1.26 | 1.12 |
| Normal adult: survival p50 · spring clear · Encores / level | 138 s · 83 % · 1.27 | 116 s · 83 % · 1.15 (within seed noise on spring; slightly fewer Encores) |
| Normal bot0.5 / bot0.7 game over | 100 / 10 % | 95 / 15 % |
| Easy spring stay window (model-free) | 0.72 s | 0.78 s |

Why each change:
- **`goldEvery 1.0`** gives "about 1 per level" on Easy and keeps the golden note special.
- **`onPath 0.5`** brings "caught when you try" into 75–84 % and "caught by luck" down to about 60 %. The note stays reachable, and the kid6 trying model still gets 84 %.
- **`crate 1.6`** gets back the hearts the child loses from fewer golden notes, and then more. Autumn clear goes from 58 to 90 %, winter from 35 to 60 %. Spring and adult pacing do not change, and Easy stays near topple-free.

Optional, not included: `difficulty.easy.swing 0.45 → 0.40` on top of the above. It gives Easy kid6 winter clear 75 % and survival p50 428 s, but makes Easy adult seasons about 5 s longer (50–54 s). Take it only if a slower Easy is wanted.

**Tests to update if these are adopted** (`tests/unit/run.js`):
- golden cadence range for Easy: `['easy', 4, 6]` → `['easy', 6, 8]`, line ≈ 594;
- on-path share bounds `onPath / N > 0.5 && < 0.8` → about `> 0.35 && < 0.65`, line ≈ 648;
- MECHANICS §2/§4 numbers (Easy 4–6 → 6–8, 65 % → 50 %, Easy block ×1.45 → ×1.6).

Also check visually that the 1.6× Easy block (1.76 unit wide) still reads well on the 2.4-unit plinth in iPhone portrait.
