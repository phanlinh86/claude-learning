# Tuck's Egg Parade: high-speed playtest report (2027-01-02)

Headless runs of `game/js/world.js` + `bot.js` (loaded through `tests/unit/load.js`). No game code was changed.
New harness: `tests/sim/qa.js` (suites `bots`, `humans`, `endless`, `variants`). Full tables are in `tests/sim/results/qa-*.md` / `.json`.

**Volume:** 4,760 games, about 19,800 simulated play-minutes, all on the landscape 960×540 arena unless noted (the iPad 4:3 and portrait-phone arenas were run for the kid cells). Each run had a 6 min cap (15–20 min for endless). No non-finite state was seen, and no egg ever left the arena or entered an avoid circle.

## Player models
| Model | What it does |
|---|---|
| `age4` | 4-year-old. Reacts in 0.7–1.2 s, aims within ±45° (re-rolled every 0.6–1.2 s) plus a sine wobble of the finger, never looks at the parade, leaves the finger still for 1.5–3 s about every 5 s, taps hop about once a minute |
| `kid6` | 6-year-old (`players.js` Kid). Reacts in 350–600 ms, aims within ±25°, sees the parade 35 % of the time |
| `casual` | casual adult (`players.js` Casual). Reacts in 200 ms, picks the egg by travel time, looks ahead, hops on danger |
| `spam` | casual adult who presses hop every frame |
| `circler` | turns at the maximum rate forever |
| `nogold` | casual adult who never chases the golden egg |
| `goldonly` | only goes for the golden egg: walks to Lumi's sparkle ring during the warning, then chases it. Between golden eggs it loops slowly around the middle |
| `bot0.3/0.5/0.8/1` | `TE.Bot` at that skill |

Caveat: these models play about 1.5–2× faster than real children (`docs/MECHANICS.md` §10). Real chapter times should be about that much longer than the numbers below.

## 1. Key numbers (current CONFIG)
### Survival, score, pacing (`qa-humans.md`, `qa-bots.md`; 40 games per human cell, 60 per bot cell)
| Model | Diff | Died ≤ 6 min | Score p10/p50/p90 | Clear ch 1 / 4 (book 1) | s per chapter (med) ring/brook/hollow/glade | Ch-1 s p10/p50/p90 | 1st egg (med / p90) | Bonks/min |
|---|---|---|---|---|---|---|---|---|
| age4 | easy | 0/40 | 4150 / 4841 / 5538 | 100 / 100 % | 39 / 43 / 49 / 49 | 20 / 39 / 56 | 2.6 / 6.9 s | 0.11 |
| kid6 | easy | 0/40 | 7836 / 8803 / 9744 | 100 / 100 % | 20 / 19 / 20 / 24 | 14 / 20 / 29 | 1.4 / 3.0 | 0.06 |
| age4 | normal | 5/40 | 2146 / 3051 / 3588 | 100 / 88 % | 42 / 60 / 65 / 73 | 27 / 42 / 63 | 3.0 / 7.4 | 0.20 |
| kid6 | normal | 5/40 | 4471 / 5384 / 5762 | 100 / 93 % | 26 / 32 / 34 / 43 | 16 / 26 / 37 | 1.8 / 4.1 | 0.18 |
| casual | normal | 0/40 | 9698 / 10352 / 11036 | 100 / 100 % | 16 / 18 / 17 / 18 | 12 / 16 / 18 | 0.9 / 1.4 | 0.01 |
| casual | hard | 14/40 | 6621 / 9285 / 10484 | 100 / 93 % | 21 / 30 / 34 / 40 | 17 / 21 / 30 | 0.9 / 1.2 | 0.37 |
| kid6 | hard | 40/40 | 1074 / 1464 / 2246 | 93 / 0 % | 46 / 58 / 56 / – | 32 / 46 / 63 | 1.9 / 4.3 | 1.37 |
| bot0.3 | normal | 0/60 | 8894 / 9344 / 9924 | 100 / 100 % | 14 / 16 / 18 / 22 | 12 / 14 / 16 | 1.1 / 2.1 | 0.00 |
| bot1 | normal | 0/60 | 10648 / 10922 / 11432 | 100 / 100 % | 13 / 14 / 16 / 18 | 11 / 13 / 15 | 1.0 / 1.6 | 0.00 |
| bot0.3 | hard | 1/60 | 9202 / 9778 / 10418 | 100 / 100 % | 23 / 29 / 33 / 37 | 16 / 23 / 33 | 1.1 / 1.8 | 0.09 |
| bot1 | hard | 0/60 | 10819 / 11902 / 12210 | 100 / 100 % | 19 / 25 / 29 / 33 | 15 / 19 / 26 | 0.9 / 1.3 | 0.01 |

On the iPad and portrait arenas the numbers are within a few seconds of landscape: age4 on Easy has a chapter-1 median of 45 s (iPad) and 40 s (portrait), and kid6 on Normal clears chapter 1 100 % of the time on both.

### Golden egg (`qa-humans.md` + `qa-bots.md`)
| Model | Diff | Caught % | Chase s p10/p50/p90 | Spawn distance p10 | Longest corner stay | Longest stall |
|---|---|---|---|---|---|---|
| age4 | easy | 25 % | 3.4 / 7.6 / 10.5 | 159 px | 5.9 s | 0.12 s |
| kid6 | easy | 51 % | 2.3 / 5.9 / 9.5 | 149 | 5.4 | 0.03 |
| age4 | normal | 17 % | 0.5 / 4.7 / 7.7 | 135 | 3.4 | 0.08 |
| kid6 | normal | 31 % | 1.4 / 5.3 / 8.1 | 133 | 3.6 | 0.07 |
| casual | normal | 67 % | 1.6 / 4.6 / 7.8 | 136 | 3.7 | 0.03 |
| casual | hard | 39 % | 0.7 / 3.5 / 6.4 | 125 | 2.5 | 0.07 |
| bot1 | normal / hard | 99 / 85 % | 1.1 / 2.8 / 5.1 · 0.8 / 2.6 / 4.8 | 135 / 122 | 1.8 / 2.3 | 0.03 / 0.05 |
| **goldonly** | **normal** | **99 %** | **0.0 / 0.7 / 2.2** | **26 px** | 1.3 | 0.03 |
| **goldonly** | **hard** | 95 % | **0.0 / 0.6 / 3.0** | **22 px** | 1.5 | 0.07 |

- **Fun-hard for most players.** A casual adult catches two thirds on Normal after a median 4.6 s chase, and 39 % on Hard. Bots catch almost all of them. No egg spawned outside the arena or inside an avoid circle, and every spawn point was at least 60 px (= `goldEdge`) from the bushes. The egg never stalled for more than 0.33 s. With a chaser on it (`goldonly`, bots) it never stayed in a corner longer than 2.3 s. The longest corner stays (up to 5.9 s) all happen while Tuck is far away and the egg is just wandering calmly. It is never pinned there.
- **Problem: "stand on the sparkle".** Lumi marks the spot 1.2 s ahead (`goldLead`), and the spot is only ≥ 160 px (`goldMinDist`) from Tuck. At 150 px/s Tuck covers 180 px in those 1.2 s. A player who walks onto the sparkle ring is standing on the egg when it appears: on Normal p10 spawn distance is 26 px and the median catch takes 0.7 s, with no chase at all. It is not a score exploit (goldonly scores 635/min against 2039/min for casual), but it removes the twist's chase for anyone who notices the trick.
- **Kids rarely catch it.** This is mostly because the kid models go for the nearest egg rather than the golden one (goldonly catches 100 %). On Easy, 4-year-olds catch 25 % and 6-year-olds 51 %.

### Hatch, page turn, exploits
- **Page turn:** always 3.62 s from `songdone` to the next `go` (clearTime 2.4 + readyTime 1.2, plus sub-step rounding) in every game. Chicks per hatch (p50): 9 for age4 on Easy, 12 for kid6 on Normal, 20–22 for casual on Hard, 3–5 for goldonly (golden eggs count 5).
- **Spam-hop:** no gain. Spam and casual get identical scores on Easy and Normal (hopping never matters there). On Hard spam is slightly *worse* (0.43 vs 0.37 bonks/min, 16 vs 14 deaths out of 40).
- **Circler:** scores 0, never bonks, never dies. AFK-safe; nothing to farm.
- **nogold vs casual:** skipping the golden egg costs 8 % of score per minute on Normal (1875 vs 2039) and makes chapters 1–4 s longer. **goldonly** is slower (635/min, 30–52 s chapters). Both strategies are balanced; neither beats normal play.
- **Earlier probes** (`playtest.js exploits`, `deep.js`: wall-hug, edge-dart, corner-camp, orbit): not re-run here. The engine is unchanged since those runs.

### Endless (books 2+, `qa-endless.md`, 24 games per cell, 15–20 min)
| Model | Diff | Died ≤ 15 min | Book 1 → 5 s per chapter (med) | Book 1 → 5 bonks/min |
|---|---|---|---|---|
| kid6 | normal | 10/24 | 34 / 37 / 40 / 43 / 45 | 0.20 / 0.29 / 0.30 / 0.47 / 0.27 |
| casual | normal | 0/24 (31 chapters) | 17 / 19 / 21 / 23 / 25 | 0.00 / 0.00 / 0.03 / 0.00 / 0.10 |
| bot1 | normal | 0/24 (34 chapters) | 15 / 17 / 18 / 21 / 22 | 0 |
| casual | hard | 23/24 (median 7.1 min) | 31 / 34 / 36 / 39 / 46 | 0.27 / 0.40 / 0.55 / 0.45 / 0.33 |
| bot1 | hard | 0/24 | 28 / 31 / 31 / 31 / 34 | ≤ 0.04 |

Endless does get harder, through the longer lullabies and parades (`songPerLap`). For a kid on Normal, bonks/min more than double by book 4. A casual adult on Hard survives a median 7 minutes. Normal is effectively endless for adults, which is fine because Hard is the grown-up mode.

## 2. Pacing against the brief (45–90 s per chapter for a casual player; chapter 1 easy for a 6-year-old on Normal and a 4-year-old on Easy)
- **Chapter 1 is easy.** kid6 on Normal clears it in 100 % of games (median 26 s, about 40–50 s real). age4 on Easy also clears it in 100 % (median 39 s, about 60–80 s real), with no deaths anywhere on Easy. The first egg comes in a median 2.6–3.0 s for the young models.
- **Kids land in the window; adults do not.** The kid models' chapters (20–73 s, times 1.5–2 for real play) fall inside 45–90 s. An adult on Normal takes 15–18 s (about 20–30 s real), and 21–40 s on Hard.
- **CONFIG cannot fix the adult pacing without breaking the REQUIREMENT.** `variants-qa.json` tested `notesOnField 4→3` and `spawnMinDist 160→200` on Normal. The casual adult's chapter 1 stayed at 15–16 s, while age4's got up to 9 s longer and its deaths rose (5 → 7–9 of 40). The adult's chapter is short because the lullaby is short (10 eggs) and a golden egg at 10 s fills half of it. Both are REQUIREMENT values (10/12/14/16, worth 5). **Recommendation: leave pacing as it is.** If adults need longer chapters, that means changing the REQUIREMENT (longer songs on Hard), not CONFIG.

## 3. Recommended CONFIG changes (exact, re-simulated)
Only golden-egg keys change. Everything else stays.

| Preset | Key → value (was) | Why |
|---|---|---|
| `DIFFICULTY.normal` | `goldLead: 0.9` (1.2), `goldMinDist: 240` (160), `goldLife: 10` (9) | stop the egg appearing under Tuck; one more second for the chase |
| `DIFFICULTY.hard` | `goldLead: 0.8` (1.2), `goldMinDist: 240` (160) | same problem, Tuck is faster on Hard |
| `DIFFICULTY.easy` | `goldLife: 13` (11), `goldSpeed: 0.28` (0.32) | more golden eggs for 3–5-year-olds |

Note: `_findSpot` caps the distance at 0.4 × the arena's short side + 40 (216 px on landscape). That means 240 works in full on iPad and portrait, and as 216 on landscape.

**Before → after** (same seeds; book 1; `qa-variants-gold.md` with 60 games per cell, `qa-variants-gold-hard.md` with 40):

| Diff | Model | Caught % | Chase s p10 / p50 | Spawn distance p10 | Died | Ch-1 s (med) |
|---|---|---|---|---|---|---|
| normal | goldonly | 100 → 100 % | **0.0 / 0.8 → 0.4 / 1.5** | **30 → 106 px** | 0 → 0 | 30 → 31 |
| normal | casual | 66 → 68 % | 1.6 / 4.4 → 2.1 / 4.6 | 139 → 197 | 0 → 0 | 15 → 15 |
| normal | kid6 | 30 → 28 % | 2.4 / 5.0 → 2.9 / 5.9 | 139 → 210 | 3 → 1 | 26 → 27 |
| normal | age4 | 16 → 18 % | 0.7 / 4.8 → 3.5 / 6.8 | 145 → 190 | 9 → 13 ¹ | 44 → 44 |
| normal | bot0.5 | 94 → 98 % | 1.5 / 3.4 → 1.8 / 3.3 | 126 → 212 | 0 → 0 | 14 → 14 |
| hard | goldonly | 96 → 91 % | **0.0 / 0.6 → 0.4 / 1.3** | **22 → 110 px** | 0 → 0 | 67 → 56 |
| hard | casual | 41 → 42 % | 1.2 / 4.0 → 1.2 / 4.0 | 147 → 183 | 3 → 1 | 21 → 21 |
| hard | bot1 | 86 → 89 % | 0.7 / 2.9 → 1.0 / 2.9 | 101 → 186 | 0 → 0 | 18 → 19 |
| easy | age4 | **23 → 30 %** | 2.6 / 7.5 → 2.8 / 7.9 | 158 → 158 | 0 → 0 | 39 → 38 |
| easy | kid6 | 52 → 56 % | 1.8 / 6.2 → 2.0 / 6.1 | 138 → 149 | 0 → 0 | 20 → 20 |
| easy | casual | 62 → 65 % | 1.6 / 4.1 → 1.6 / 4.1 | 165 → 160 | 0 → 0 | 15 → 15 |

¹ age4 on Normal: 9 → 13 deaths out of 60 is within seed noise (Fisher p ≈ 0.5). The golden-egg keys do not touch bonks, and kid6 went 3 → 1. Players who go for the egg now get a real chase: the "appears under you" case (chase p10 = 0.0 s) is gone. Catch rates stay the same or go up for every model, and chapter pacing does not change.

### Rejected (tested, not recommended)
- **`notesOnField 3`, `spawnMinDist 200` (Normal):** adults stay at 15–16 s; only age4 gets slower (above).
- **`speedLapMul 1.12` or `1.15` + `speedMax 260` (Normal endless):** a faster endless game is *easier* in this engine. Chapters end sooner, so there is less time to bonk: kid6 deaths went 10 → 10 → 3 of 24 and book-4 bonks/min 0.47 → 0.35 → 0.06. Casual and bot1 were still undefeated. Speed is the wrong lever. Endless difficulty already comes from `songPerLap`, so leave it alone.

## 4. Other findings for the team
1. **Bot skill barely changes the results.** bot0.3 and bot1 differ by only 15 % in score on Normal, and bot0.3 never bonks on Easy or Normal. The `kids:` unit test (bot 0.3 on Easy) is therefore not a kid proxy. The `age4` / `kid6` models here are closer to a real child.
2. **Kids ignore the golden egg.** This is partly how the models are written, but the golden egg only lures a kid if it is clearly the thing to chase (Lumi, the sparkle, the chime). The visual and audio teams should make sure it reads that way.
3. **Stale doc:** `CLAUDE.md` in this folder still describes fox-cloud-kite (Fen, wind, gems, planets, a 2026-12-18 play link). It should be rewritten for Tuck's Egg Parade.

## Reproduce
```
node tests/sim/qa.js humans 40 6        # → results/qa-humans.md
node tests/sim/qa.js bots 60 6          # → results/qa-bots.md
node tests/sim/qa.js endless 24 15      # → results/qa-endless.md
VARIANTS=tests/sim/variants-qa2.json STOP=4 TAG=gold node tests/sim/qa.js variants 60 6
VARIANTS=tests/sim/variants-qa4.json MODELS=kid6,casual,goldonly,bot1 STOP=4 TAG=gold-hard node tests/sim/qa.js variants 40 6
VARIANTS=tests/sim/variants-qa.json STOP=4 node tests/sim/qa.js variants 40 6                                # pacing (rejected)
VARIANTS=tests/sim/variants-qa3.json MODELS=kid6,casual,bot1 TAG=endless node tests/sim/qa.js variants 24 15  # lap speed (rejected)
```
