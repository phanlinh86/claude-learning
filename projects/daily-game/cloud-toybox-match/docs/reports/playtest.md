# Nimbi's Toybox Tunes — high-speed playtest report (2027-01-01)

Report only: nothing in `game/` was changed. All numbers come from headless runs of `game/js/rng.js + world.js + bot.js`
in a node `vm` with a fake `window` (the same loading as `tests/unit/run.js`).

- `tests/sim/balance.js` (new) plays the games, splits each score into **match / chord / clear-time / perfect** points (it checks
  that the parts add up to `w.score`, and that its copy of the shipped clear formula gives exactly the game's `levelClear.timeBonus`),
  and **re-scores the same games** with other clear-bonus formulas. The points never change how the game plays (only the clock
  does), so this re-scoring is exact. Clock changes (`DIFFICULTY`) are simulated again with `--try`.
- New player models: **slow 4-year-old** (2.3–2.8 s per tap, weak memory), **spam at the fastest allowed rate** (a random face-down card
  every 1/120 s sub-step), and **chord farmers**: *hoard* (perfect memory; flips two never-seen cards, which is a free miss, until it
  knows every card, then fires all pairs at 0.15 s per tap so every match after the first is a chord), *burst* (holds two known pairs,
  then fires them), and *honest* (same memory and pace, cashes each pair at once), which is the control.
- It also reuses the `run.js` models: Bot 0.2/0.5/0.8/1.0, 4-year-old (2–2.5 s/tap), struggling 4-year-old, 6-year-old, casual adult,
  and the 30 taps/s spam-tapper.
- Scale: **200 games per model × difficulty**, 14 models × 3 difficulties, first chest (4 zones). That is 8 400 games for the baseline
  and 8 400 for the proposal, plus 60-game runs over 8 zones (2 chest loops) and an earlier 20-game pass. High-speed mode uses a
  1/60 s sub-step; `run.js` already showed it matches 1/120 s. The max-rate spam runs at the exact 1/120 s step.

Reproduce:
```
node tests/sim/balance.js --runs 200 --json tests/sim/out/bal-baseline.json
node tests/sim/balance.js --runs 200 --try '{"diff":{"easy":{"missTime":0.5}}}' --json tests/sim/out/bal-after.json
node tests/sim/run.js --levels 8 --runs 60 --models 4yo,4yoWeak,6yo,adult [--try '{"diff":{"easy":{"missTime":0.5}}}']
node tests/sim/whatif-boards.js      # what-if: smaller Easy boards (this one needs a code change)
```

## 1. Baseline (as shipped)

### Clear rates and time per zone (chest 1: Shelf / Blocks / Plush / Treasure; clear rate = P(clear | reached the zone))

| difficulty · player | clear % | s per zone (cleared) | 1st match on Shelf | clock left on clear |
|---|---|---|---|---|
| **Easy · 4-year-old** | 100 / 99 / 99 / 99 | **85** / 137 / 192 / 262 | 21.1 s | 78 / 68 / 62 / 53 % |
| Easy · slow 4-year-old | **91** / 74 / 58 / 41 | 129 / 208 / 301 / 379 | 41.5 s | 56 / 41 / 28 / 24 % |
| Easy · struggling 4-year-old | **80** / 62 / 44 / 7 | 141 / 220 / 295 / 396 | 42.2 s | 48 / 35 / 29 / 17 % |
| Easy · 6-year-old | 100 / 100 / 100 / 100 | 41 / 63 / 89 / 112 | 9.1 s | 98 / 95 / 93 / 91 % |
| Easy · casual adult | 100 ×4 | 21 / 31 / 41 / 53 | 4.0 s | 100 % |
| Easy · spam 30/s · max rate | 100/99/98/88 · 100/100/97/93 | 36/74/112/153 · 40/69/106/154 | 12–14 s | 87→53 % |
| **Normal · 6-year-old** | 93 / 89 / 81 / 86 | **39 / 59 / 84 / 104** | 9.2 s | 43 / 33 / 28 / 26 % |
| Normal · casual adult | 100 ×4 | 20 / 29 / 40 / 50 | 3.7 s | 80 / 77 / 76 / 75 % |
| Normal · 4-year-old | 19 / 11 / 0 / – | 54 / 72 | 18.3 s | 21 % |
| Normal · spam 30/s | 49 / 23 / 18 / 25 | 17 / 26 / 39 / 37 | 6.6 s | – |
| **Hard · casual adult** | 90 / 79 / 73 / 64 | **19 / 28 / 38 / 46** | 3.6 s | 42 / 32 / 24 / 22 % |
| Hard · 6-year-old / spam | 11 / 5 / 0 · 7 / 7 / 0 | – | – | – |
| any · Bot 1.0 | 100 ×4 | 4 / 5 / 6 / 7 | 0.8 s | 100 % (Easy/Normal) |

Chest loop 2 (60 games, 8 zones): Easy 4-year-old 100/100/100/98 %; Normal 6-year-old 82/78/81/59 %; Hard adult 88/53/50/50 %.
The faster loop works as designed. There were no exceptions, stuck phases or broken invariants in any run.

**Time per zone against the 45–90 s aim:**
- Easy Top Shelf for the 4-year-old (85 s) is on target.
- The bigger Easy boards are too long for a 4-year-old: 137 / 192 / **262 s** (p90 336 s). That comes from board size × tap speed, and
  no clock value changes it (see §4 for a what-if).
- Normal for the 6-year-old (39–104 s) and Hard for the adult (19–46 s, fast mode) are fine.

### Where the score comes from (share of all points: match / chord / clear time / perfect)

| | match | chord | **clear time** | perfect | Shelf clear: time bonus vs match points |
|---|---|---|---|---|---|
| Easy · 4-year-old | 22 % | 0 % | **78 %** | 0 % | **350 vs 60** |
| Easy · 6-year-old | 11 % | 0 % | **89 %** | 0 % | 607 vs 60 |
| Easy · casual adult | 8 % | 0 % | **92 %** | 1 % | **850 vs 60** (the integrator's "+725") |
| Easy · Bot 1.0 | 5 % | 2 % | **91 %** | 3 % | 1200 vs 85 |
| Normal · 6-year-old | 54 % | 0 % | 45 % | 1 % | 82 vs 60 |
| Normal · casual adult | 25 % | 0 % | 72 % | 3 % | 189 vs 60 |
| Hard · casual adult | 64 % | 0 % | 26 % | 10 % | 44 vs 60 |
| Hard · Bot 1.0 | 24 % | 11 % | 52 % | 13 % | 130 vs 85 |

Score p50: Easy is 4-year-old 1614, 6-year-old 3150, adult 4774, Bot 1.0 **7920**. Normal Bot 1.0 is 2895 and Hard Bot 1.0 is 1510.
**Easy pays 5× more than Hard for the same perfect play.** The cause: `clearPerSecond` 5 is applied to a 240 s Easy clock, which
is 3.7× Normal's 65 s, and `matchBonus` 8 s keeps a good player's clock full. The bonus is the same for any player fast enough to
keep the clock full, so on Easy it measures "did the clock stay full", not skill.

### Exploits
1. **Chord farming: no exploit.** Human models never chord (0 % of matches; a chord needs about 0.6 s per tap). Bot 1.0 chords on 83–92 %
   of matches, which is already the ceiling of (n−1)/n. Chord points are 2 % (Easy), 6 % (Normal) and 11 % (Hard) of a perfect score.
   - The hoarding farmer *loses* to the honest player with the same memory: Easy 4418 vs 5204, Normal 1812 vs 1861.
   - On Hard it wins, 1058 vs 917 (+15 %). That needs perfect recall of all 24 cards plus 0.15 s taps, and hoarding is a legitimate
     memory strategy. Acceptable.
2. **Spam-tapping: the missLock gate holds.** Tapping 120 times a second is no better than 30 (Easy p50 1061 vs 1070): `missLock` plus
   the 0.22 s judge window cap it at about one attempt per 1.2 s.
   - But **on Easy, mashing clears 100/99/98/88 % of zones**, and it outscores the slow (531) and struggling (342) 4-year-olds with
     1070. It stays below the typical 4-year-old (1614) and everyone better.
   - On Normal spam clears only 45–49 % of Shelf, and on Hard 4–7 %.
   - The cause is the deliberately generous Easy clock, and §2 keeps that ordering. A real fix needs code (idea, not simulated: a short
     "dizzy Nimbi" pause after about 4 misses within 3 s; children at 2 s or more per tap would never trigger it).
3. No other exploit. `chordTime` and `matchBonus` cannot push the clock past `timeLimit`, and a miss alone never ends the game.

## 2. Recommended changes (exact)

`game/js/world.js`, `DIFFICULTY`, adding one key per row and changing Easy `missTime`:
```js
easy:   { time: [240, 320, 400, 480], matchBonus: 8,   missDelay: 1.0, missTime: 0.5, peek: 2.5, peekPerPair: 0.25, missLock: 1.0,  loopMul: 0.9,  loopMin: 0.75, clearPerSecond: 1 },
normal: { time: [65, 90, 125, 155],   matchBonus: 1.5, missDelay: 0.8, missTime: 2,   peek: 1.8, peekPerPair: 0.15, missLock: 0.6,  loopMul: 0.85, loopMin: 0.7,  clearPerSecond: 3 },
hard:   { time: [26, 34, 44, 54],     matchBonus: 1,   missDelay: 0.6, missTime: 3,   peek: 1.2, peekPerPair: 0.10, missLock: 0.45, loopMul: 0.85, loopMin: 0.6,  clearPerSecond: 5 }
```
`World.prototype._clear` (line 457), so that the difficulty's value is used and `CONFIG.clearPerSecond` 5 stays as the fallback:
```js
var cps = this.diff.clearPerSecond != null ? this.diff.clearPerSecond : c.clearPerSecond;
var tb = Math.round(cps * Math.ceil(Math.max(0, this.timeLeft)) * acc);
```
Follow-ups:
- `tests/unit/run.js:369` expects `5 * Math.ceil(w.timeLeft) + 50` on Easy. Change it to `D.easy.clearPerSecond * …`.
- Update `REQUIREMENT.md` / `MECHANICS.md §3 and §7`: clear points per second left are Easy 1 / Normal 3 / Hard 5; a costly miss on
  Easy costs 0.5 s. This changes the requirement's "5 points per second" and "Easy 1.5 s".
- Players' best scores are stored per difficulty (`best_<diff>`), so old Easy/Normal bests will be hard to beat. Say so in the
  changelog, or reset `best_easy` and `best_normal` once.

### Why clearPerSecond per difficulty
- It keeps the ordering the current formula already gets right (memory × speed, with accuracy weighting). It only rescales the bonus
  to each clock: Easy 1/s on a 3.7× longer clock ≈ Normal's per-clock weight.
- Caps on the counted seconds (20 s, 30 s, 2–3 s per pair) and acc² were tried on the same games and rejected:
  - They squash the children and the spammer together: with a 3 s/pair cap on Easy, 4-year-old 502 vs spam 469; with a 3 s/pair cap
    and acc², spam **411 beats** the 4-year-old's 400.
  - They let the hoarding farmer beat the honest player on Easy (989 vs 918).
- A single global `clearPerSecond` 1 cuts Hard's bonus to 6 % of the score, so speed would stop mattering on Hard.

### Why Easy missTime 0.5
Failed Shelf runs by weak 4-year-olds average about 35 costly misses (about 52 s lost at 1.5 s each) against only 2.6 matches. Almost
every miss after the first few flips counts as "costly", because some card in it has been seen.

| Easy, 150 games each | Shelf clear: slow 4yo / struggling 4yo |
|---|---|
| shipped (missTime 1.5) | 91 / 79 % |
| missTime 0.75 | 95 / 89 % |
| **missTime 0.5** | **97 / 93 %** |
| missTime 0 | 99 / 97 % (the miss no longer matters) |
| missTime 0.5 + clocks 200/280/360/440 | 91 / 77 % (so the clocks should not be cut) |
| missTime 0.5 + clocks 180/260/340/420 | 86 / 73 % |

A costly miss still breaks "perfect" (−50) and makes Nimbi say "oops", so it still means something.

## 3. Before → after (200 games per cell; after = both changes)

### Clear rates (Easy; Normal and Hard clocks are unchanged, so their clear rates are identical)

| Easy | Shelf | Blocks | Plush | Treasure | s per zone | loop-2 Shelf |
|---|---|---|---|---|---|---|
| slow 4-year-old | 91 → **97 %** | 74 → **87 %** | 58 → **75 %** | 41 → **62 %** | 129/208/301/379 → 135/224/323/413 | – |
| struggling 4-year-old | 80 → **92 %** | 62 → **80 %** | 44 → **62 %** | 7 → **19 %** | 141/220/295/396 → 153/242/333/431 | – (too few reach loop 2) |
| 4-year-old | 100 → 100 % | 99 → 100 % | 99 → 100 % | 99 → 99 % | 85/137/192/262 (same) | 100 % |
| 6-year-old, adult | 100 % | 100 % | 100 % | 100 % | same | 100 % |
| spam 30/s | 100 → 100 % | 99 → 100 % | 98 → 100 % | 88 → 100 % | 36/74/112/153 → 36/75/114/170 | – |

### Score p50 (time-bonus share of the score) [Shelf clear: time bonus vs 60 match points]

| | Easy before | **Easy after** | Normal before | **Normal after** | Hard (unchanged) |
|---|---|---|---|---|---|
| struggling 4-year-old | 342 (59 %) [156] | **273** (22 %) [31] | 10 | 10 | 0 |
| slow 4-year-old | 531 (63 %) [201] | **404** (26 %) [41] | 10 | 10 | 0 |
| **4-year-old** | 1614 (78 %) [**350**] | **634** (44 %) [**73**] | 20 | 20 | 10 |
| spam 30/s · max | 1070 · 1061 (64 %) | **565 · 567** (29 %) | 45 · 35 | 45 · 35 | 10 · 10 |
| **6-year-old** | 3150 (89 %) [607] | **936** (61 %) [123] | 584 (45 %) [82] | **489** (33 %) [49] | 20 |
| casual adult | 4774 (92 %) [850] | **1276** (68 %) [170] | 1423 (72 %) [189] | **1016** (61 %) [113] | 436 (26 %) [44] |
| chord farmer hoard / honest | 4418 / 5204 | **1452 / 1497** | 1812 / 1861 | **1372 / 1345** | 1058 / 917 |
| Bot 1.0 (perfect) | 7920 (91 %) [1200] | **2160** (67 %) [240] | 2895 (75 %) | **2025** (64 %) | 1510 (52 %) |

What changes:
- The 4-year-old's Shelf bonus goes from 350 to **73**, about equal to the 60 match points. The adult's goes from 850 to 170.
- A perfect run scores Easy 2160, Normal 2025, Hard 1510 instead of 7920 / 2895 / 1510, so the difficulties are roughly on the same scale.
- The order is kept everywhere: struggling < slow 4-year-old < spam < 4-year-old < 6-year-old < adult < bots.
- Chord points stay below 14 % of any score, and the hoarding farmer stays within ±3 % of the honest player on Easy and Normal.

## 4. Not fixable with values: Easy zones 2–4 are long for a 4-year-old
A 4-year-old needs 137 / 192 / 262 s on the 8 / 10 / 12-pair boards. The clocks cannot shorten that.

What-if (code change: per-difficulty boards, `tests/sim/whatif-boards.js`): Easy boards 4×3 / 4×3 / 4×4 / 5×4, clocks 240/240/320/400,
missTime 0.5, 100 games each:

| player | clear % | s per zone |
|---|---|---|
| 4-year-old | 100 / 100 / 100 / 100 | 83 / 79 / 132 / 192 |
| slow 4-year-old | 98 / 97 / 86 / 80 | 137 / 145 / 224 / 300 |
| struggling 4-year-old | 92 / 85 / 72 / 71 | 148 / 158 / 235 / 327 |
| 6-year-old | 100 / 100 / 100 / 100 | 41 / 42 / 65 / 87 |

This is worth doing if a later version adds a `DIFFICULTY.easy.levels` override. It is not included in the recommendation above.
