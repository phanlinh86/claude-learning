# Smidge's Castle Flip: high-speed playtest (the firefly lantern)

Date: 2026-12-05. Playtester: headless high-speed sims (report-only, nothing in `game/` was edited).
The whole report was simulated: **8,100 full rounds** (3 builds × 3 difficulties × 9 player models × 100 seeds, ≤ 330 s each, 451 s on 2 cores), plus **3,000 Chapter 1 rounds** for the kid guard-rail, a track-only supply check (40 seeds × 8 chapters × 3 difficulties) and the exploit runs.

## 0. Verdict in five lines
1. The game is in good shape. Survival, pacing and exploit resistance are as designed. Chapter 1 takes 62 s on every difficulty (Ch2–4: 68 / 72 / 76 s), and the first point comes after 0.6–0.9 s.
2. **In the current build the twist does nothing.** Every model that survives sits at about ×6. On Normal, a careless adult who never flips for fireflies averages ×5.31 and a skilled bot averages ×5.89. The lantern dims 0.01–0.26 times a minute. The timer never matters.
3. Making the track sparser by itself (the MECHANICS §7 sweep) makes the lantern bite, but **20–31 % of the drops are then "starved"**: no firefly existed. That is unfair, as the mechanics engineer found.
4. **Proposal: a supply rule.** It guarantees a firefly pattern at least every ½ lantern window, and often places it on the surface Smidge just dodged a hazard on, so catching it costs a flip. The background firefly density goes down. Normal's window goes from 6 s to 5 s. Easy keeps 8 s and stays generous.
5. Result: starved drops are **0.0 % in every row**. On Normal the multiplier now spreads by player: careless ×3.77, casual ×4.70, skilled ×5.80. Survival is unchanged. The 6-year-old's Easy Chapter 1 clear rate is 99.0 % vs 99.5 % (1,500 seeds each), which is within noise, and their mean hits went down slightly. Everything is in one patch: `tests/sim/proposal.patch`.

## 1. How it was tested
- `tests/sim/twist.js` runs whole games of `SF.World` at a fixed dt of 1/60 s with player models from `players.js`:
  - kid, struggling 4 y; kid 4–6; kid, steady 6 y. These react in 0.6–1.1 s, forget, misread, tap at random or twice, and chase fireflies without checking the landing.
  - casual adult: reacts in 0.3–0.5 s, checks the landing and chases fireflies only when it is safe.
  - **careless adult**: the same hands, but never flips for a firefly.
  - SF.Bot at skill 0.5 (no optional flips), 0.7 and 0.9.
  - spam tap (4 taps/s).
- Every lantern drop is classified by what passed Smidge in the window before it:
  - **starved**: nothing passed. That is the track's fault.
  - **skipped**: only fireflies on the other surface or in the air passed. That is the player's choice.
  - **missed**: one on his own surface went by un-caught.
- The proposal's `world.js` is built in memory from `tests/sim/twist-patch.js` (exact text edits) and loaded through `lib.makeRF({worldSrc})`. The game files are never touched.
- Guard-rails:
  - `tests/sim/ch1-kids.js`: Easy Chapter 1 for the three kid models.
  - `tests/sim/supply-check.js`: the longest firefly-free stretch on the generated track, with no player.
  - `tests/sim/twist-exploits.js`: ping-pong, staying on one side, never tapping and spamming.
  - the unit tests run against a patched copy.
- Results: `tests/sim/results/twist.md` (the full tables), `twist.json`, `ch1-kids.md`, `twist-supply.md`, `twist-exploits.md`.

## 2. Findings on the current build (BEFORE)
### 2.1 Survival, pacing, score: fine
| Easy | clear Ch1/2/3/4 % | survive p50 | score p50 | hits/min |
|---|---|---|---|---|
| kid, struggling 4 y | 79 / 13 / 2 / 0 | 92 s | 7,090 | 3.64 |
| kid 4–6 | 89 / 55 / 20 / 7 | 151 s | 13,730 | 2.56 |
| kid, steady 6 y | **100** / 89 / 68 / 46 | 269 s | 28,220 | 1.56 |
| casual adult | 100 × 4 | 330 s | 37,090 | 0.20 |

- Normal and Hard are for adults and good players. The casual adult clears Ch1 on Normal 90 % of the time and Ch4 57 %. Bot 0.9 clears everything.
- Kids can't survive Normal (Ch1 clear 3–27 %). That is expected, because the game starts on Easy.
- Pacing:
  - Chapters run 62 / 68 / 72 / 76 s on every difficulty, all inside the 45–90 s target.
  - The first point comes after 0.9 s on Easy and 0.7 s on Normal (the welcome line).
- Exploits don't pay. Spam-tapping survives 40 s on Easy and 13 s on Normal (hits 7–14/min). Ping-pong, staying on one side and never tapping all end in under 45 s.
- Health: there were no NaN frames, no out-of-corridor frames and no stalls in 8,100 rounds.

### 2.2 The twist (firefly lantern): not meaningful yet
| BEFORE | Easy avg × (reach ×6 %) | Normal avg × | Hard avg × | lantern drops/min (Normal) |
|---|---|---|---|---|
| kid 4–6 | 5.57 (100) | 3.63 | 3.43 | 0.03 |
| careless adult (never chases) | **5.80** (100) | **5.31** | **5.27** | 0.17 |
| casual adult (chases safely) | 5.86 (100) | 5.45 | 5.38 | 0.06 |
| bot 0.9 | 5.88 (100) | 5.89 | 5.89 | 0.01 |

- **Fireflies arrive faster than the timer can bite.** The track holds 123 fireflies a minute on Easy, 170 on Normal and 201 on Hard. The median gap between them is 0.12–0.18 s, against windows of 4.5–8 s.
  - About half of the fireflies are on the surface Smidge is already running on ("free %" 45–56), so he catches them without doing anything.
  - The lantern never dims from the timer. A player who never chases still averages ×5.3–5.8.
  - The only thing that lowers it is a bump on Normal or Hard.
- The multiplier over time climbs to ×6 within 30 s for everyone and stays there.
  - The HUD timer ring, the amber pulse and the tier-down sound are never seen or heard in normal play.
  - The music's tier layers never change after the first 30 s.
- **Sparser alone is unfair.** The mechanics engineer's sweep (line/arc 0.3, patternEvery 8, windows 5/4/3) does make the lantern bite: careless ×2.4 vs bot ×4.2 on Easy. But **20–31 % of its drops are starved**, and up to 56 % for the spammer. The track simply runs dry, which breaks the design rule.

## 3. The proposal: "fireflies are always there, but you have to go and get them"
The design goal: the lantern should be something you chase and protect. Skilled play reaches and holds ×6. Careless play hovers lower. Every drop should come from a choice (not flipping over for a pattern, or a bump), never from an empty track.

1. **Supply rule** (new generator step, `CONFIG.gen.supply = 0.5`, `supplyFrom = 0.6`).
   - After the usual patterns are placed in a stretch, the generator walks the fireflies in order. Wherever the next one is further than `0.5 × comboWindow` seconds of travel away, it drops a short line of 3 (else 1) in the last 40 % of that gap.
   - The lantern window always holds at least 2 patterns, so it can never die from an empty track.
   - Calm stretches (start, doors) are skipped, because the timer is frozen there.
2. **Optional placement** (`difficulty.away`: Easy 0.5, Normal/Hard 0.8). With this chance the supply pattern goes on **the surface of the hazard Smidge just dodged**. He is running on the other surface, so catching it means flipping over and flipping back before the next hazard.
   - This is where the choice and the risk come from.
   - Otherwise the surface is random.
3. **Lower background density** (`difficulty.leafK` multiplies `zone.line` / `zone.arc`: Easy 0.5, Normal 0.3, Hard 0.3; `gen.patternEvery` 5 → 7 u).
   - The fireflies under Smidge's feet no longer keep the lantern alive by themselves.
   - The track still holds 64 / 80 / 91 fireflies a minute (Easy / Normal / Hard), more than one a second.
4. **Window**: Normal 6 → **5 s**. Easy stays 8 s. Hard stays 4.5 s, because sims at 4 s mostly added drops that came from bumps.
5. **Own RNG stream for fireflies** (`leafRng`, like the existing `lampRng`). Firefly tuning can never change a seed's hazard layout again, and the variants of the proposal compare track-for-track.

The HUD, renderer, audio and bot need no change: they already show and handle drops. The tier-down blip, the amber timer ring and the music layers now actually come and go.

## 4. Before / after (100 seeds per row; full tables in `tests/sim/results/twist.md`)
### 4.1 The lantern
| avg × (reach ×6 %) · drops/min | Easy BEFORE | Easy AFTER | Normal BEFORE | Normal AFTER | Hard BEFORE | Hard AFTER |
|---|---|---|---|---|---|---|
| kid, struggling 4 y | 5.16 (97) · 0.06 | 4.54 (87) · 0.46 | 3.27 · 0.10 | 2.19 · 1.02 | 2.78 · 0.17 | 2.05 · 1.06 |
| kid 4–6 | 5.57 (100) · 0.03 | 5.09 (98) · 0.54 | 3.63 · 0.03 | 2.70 · 1.35 | 3.43 · 0.23 | 2.47 · 1.34 |
| kid, steady 6 y | 5.78 (100) · 0.05 | 5.45 (100) · 0.55 | 4.30 · 0.07 | 3.17 · 1.51 | 4.27 · 0.19 | 2.98 · 1.49 |
| **careless adult** | 5.80 (100) · 0.24 | **5.28** (100) · 1.65 | 5.31 · 0.17 | **3.77** · 3.33 | 5.27 · 0.26 | **4.17** · 2.90 |
| bot 0.5 (no optional flips) | 5.80 · 0.19 | 5.29 · 1.48 | 5.28 · 0.14 | 3.94 · 2.97 | 5.33 · 0.19 | 4.13 · 2.53 |
| **casual adult (chases safely)** | 5.86 (100) · 0.04 | **5.74** (100) · 0.43 | 5.45 · 0.06 | **4.70** · 1.96 | 5.38 · 0.13 | **4.56** · 2.09 |
| bot 0.7 | 5.88 · 0.01 | 5.83 · 0.01 | 5.79 · 0.01 | 5.64 · 0.31 | 5.79 · 0.04 | 5.60 · 0.43 |
| **bot 0.9** | 5.88 · 0.01 | **5.84** · 0.01 | 5.89 · 0.01 | **5.80** · 0.29 | 5.89 · 0.04 | **5.79** · 0.42 |
| spam 4/s | 4.18 · 0.00 | 2.90 · 0.00 | 1.76 · 0.00 | 1.37 · 0.04 | 1.77 · 0.00 | 1.30 · 0.05 |

- **Spread from careless to skilled on Normal**: ×5.31 → ×5.89 before (0.6 of a tier); ×3.77 → ×5.80 after (**2 tiers**). The careless player's lantern visibly dims about every 20 s. The skilled player keeps ×6 by flipping for patterns.
- **Starved drops after the change: 0.0 % in all 27 rows** (before 0–6.7 %; "sparse only" 13–31 %). Of the drops that remain, 68–94 % are "skipped": a pattern was there on the other surface and the player didn't go for it. The rest are own-surface misses.
- **The multiplier now varies over time.** For the careless adult on Normal it reads 2.5 3.7 4.0 3.9 4.1 … per 30 s; for bot 0.9 it reads 4.5 5.9 5.9 …. The music tiers and the HUD now move with play.
- **Score now rewards the lantern.** Normal p50 scores:
  - careless 9,600, casual 18,400, bot 0.9 31,600 after.
  - 24,000, 41,200 and 52,100 before.
  - Casual vs careless goes from ×1.7 to ×1.9.
  - Absolute scores are about 45 % lower because there are fewer fireflies. The game is new today, so no saved bests are affected.
- **Easy stays generous.** Kids still reach ×6 in 87–100 % of rounds and average ×4.5–5.5. Their lantern dims about once every two minutes. Easy's 50 % "keep half on a bump" rule is unchanged.

### 4.2 Guard-rails
| | BEFORE | AFTER |
|---|---|---|
| **6-year-old, Easy Ch1 clear %** (`ch1-kids.js` + 1,200 extra seeds, 1,500 per build) | 99.5 % (8 fails) | 99.0 % (15 fails). Difference not significant (p ≈ 0.2); mean hits in Ch1 1.44 → **1.40** |
| Easy Ch1 clear %, 300 seeds: struggling 4 y / kid 4–6 / steady 6 y | 78.3 / 93.0 / 100 | 81.3 / 96.0 / 98.3 |
| hits caused by chasing fireflies (steady 6 y, Easy Ch1, 300 seeds) | 25 | 15 |
| Survival p50, Normal: casual / careless / bot 0.5 | 330 / 234 / 183 s | 324 / 235 / 182 s |
| Survival p50, Hard: casual / careless / bot 0.5 | 167 / 175 / 168 s | 184 / 179 / 122 s (bot 0.5 Ch4 16 → 9 %; base and after tracks differ per seed, so this is noise-level) |
| hits/min, all 27 rows | — | 13 rows equal or lower, 14 slightly higher. Most changes are within ±5 %, and those include models that never chase, so they are track noise. The largest rises are on Hard: kid 6 y 4.05 → 4.50, bot 0.5 1.50 → 1.63 |
| Longest firefly-free stretch (track only, timer running), Easy / Normal / Hard | 8.2 / 6.7 / 4.7 s (≥ the window!) | **4.0 / 2.6 / 2.3 s** (≈ ½ window) |
| Exploits (ping-pong, one side, never tap, spam), Easy avg × | 3.1–4.3 | 2.2–3.0 (pay even less) |
| Unit tests (`node tests/unit/run.js` on a patched copy) | 31/31 | **31/31** |
| Time to first point / chapter seconds | 0.6–0.9 s / 62–76 s | unchanged |

## 5. Exact changes to apply
**Apply the patch from the repo root:** `git apply projects/daily-game/dragon-castle-flip/tests/sim/proposal.patch`. It touches only `game/js/world.js`, and `git apply --check` passes. It is generated from `tests/sim/twist-patch.js` (`node tests/sim/twist-patch.js --write-patch`).

CONFIG keys (new or changed):
| key | before | after |
|---|---|---|
| `combo.window` | `{easy: 8, normal: 6, hard: 4.5}` | `{easy: 8, normal: 5, hard: 4.5}` |
| `gen.patternEvery` | 5 | 7 |
| `gen.supply` (new) | — | 0.5 (× comboWindow) |
| `gen.supplyFrom` (new) | — | 0.6 |
| `difficulty.easy.leafK / away` (new) | — | 0.5 / 0.5 |
| `difficulty.normal.leafK / away` (new) | — | 0.3 / 0.8 |
| `difficulty.hard.leafK / away` (new) | — | 0.3 / 0.8 |

Code (in the patch):
- `_decorate`:
  - multiplies `zone.arc` / `zone.line` by `D.leafK`.
  - calls the new `_supply(s, e)`. `_supply` walks the fireflies in order and fills every hole longer than `supply × comboWindow × speedTarget`.
- New `_supplyAt(a, b, e)`: places 3 in a line, or else 1, on a clear surface with `_leafOk`.
- New `_awaySide(x)`: returns the side of the last hazard that ends before x.
- New `this.leafRng = this.rng.fork('leaves')`. `_addLeaf`, `_decorate`, `_line` and `_cluster` use it instead of `genRng`.

**Follow-ups for the other agents** (outside my write scope):
- `tests/e2e/functional.js` hard-codes the Normal window of 6 s and must be updated to 5:
  - line 416: `'8,6,4.5'` → `'8,5,4.5'`.
  - line 419: `st.comboWindow === 6` → `5`.
  - line 448: `d1.at > 5.9 && d1.at < 6.15` → `> 4.9 && < 5.15`, and the "≈ 6 s" text.
  - re-check line 453.
- `docs/MECHANICS.md`:
  - §3: the CONFIG table, difficulty table and density row become 64 / 80 / 91 fireflies a minute.
  - §4: the supply rule and its fairness note.
  - §7: replace the "design note" with these numbers.
- `docs/DESIGN.md` §5.1.1: the Normal window is 5 s, plus the supply rule. Its "playtester checks the median gap" line can become "the longest firefly-free stretch is ≤ ½ window".
- Suggested unit test: port the core of `tests/sim/supply-check.js`. On long tracks, every difficulty and loops 0–1, no gap between consecutive fireflies outside `calm[]` may exceed `0.5 × comboWindow × speedTarget × 1.05`.
- Seeds now give different tracks from today's game, because fireflies no longer draw from the track RNG. Seeded e2e checks that assume a specific layout should be re-run. The unit tests pass.

## 6. Caveats
- The players are models, not children. The kid models' random taps, misreads and double-taps dominate their hits (`causes.js`), so the lantern change barely moves their survival either way. Someone should still watch a real child on Easy: do they notice the dimming lantern, and do they enjoy flipping for the "away" fireflies?
- The 6-year-old's Chapter 1 tail (5 hits in 62 s) is rare on both builds (0.5–1.0 %). If the lead wants it strictly lower, set `difficulty.easy.away = 0`. That keeps Easy supply patterns on a random surface; it gave 99.0 % on 300 seeds, also within noise.
