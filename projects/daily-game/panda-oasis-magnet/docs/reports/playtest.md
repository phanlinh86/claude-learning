# Dango's Lucky Oasis: high-speed playtest

Date: 2026-12-14. This is a report only, and nothing in `game/` was changed. Every number comes from the real `game/js/{rng,world,bot}.js`, run headless in a `vm` with a fake `window`.

## How it was run
| run | what | rounds | sim-hours |
|---|---|---|---|
| `tests/sim/playtest.js --n 60 --nx 30` | 9 player models × 3 difficulties, the kids' first chapter, a magnet counterfactual and 13 exploits | 3 690 | 124 |
| `tests/sim/audit.js --n 60 --nx 30` (new) | 11 player models × 3 difficulties, a magnet counterfactual and 10 exploits. Every frame it checks the invariants and the magnet | 3 600 | 122 |
| candidates `tests/sim/candidates/*.json` (same seeds) | c1, c1b, c2, c3, c3b, then `recommended` over the whole suite | 6 000+ | 250+ |

- **Player models.** Bots use skill 0 / 0.3 / 0.6 / 0.8 / 1. The human models are:
  - `kid4`: a 4-year-old. Reacts every 0.8 s with 40 px of aim error, ignores tumbles on half its looks, lets go of the screen, wanders off and mostly taps the coin sprite rather than its shadow.
  - `kid4lazy`: a younger, less focused child.
  - `kid4blind`: `kid4`, but it does not treat the magnet as special.
  - `kid6`: a 6-year-old.
  - `adult`: a casual adult.
  - `adultNoMag`: the adult, but it never detours for the magnet.
- **Exploits.** idle, corner, spout, `fountainCamp` (parks on the fountain's front step), hugRock, circleTight, circleWide, spam (3 random taps a second), zigzag, held arrow keys, and `magnetFarm` (an adult who parks by the fountain while the magnet is on).
- **Reproduce.**
  - `node tests/sim/audit.js --n 60 --nx 30 && node tests/sim/audit-report.js shipped tests/sim/results/audit-shipped.json`
  - Before/after: `COMPARE=tests/sim/results/audit-shipped.json,tests/sim/results/audit-<cand>.json node tests/sim/audit-report.js`
  - Full tables: `tests/sim/results/audit-shipped.md`, `pt-shipped.md` and `audit-recommended.md`.

## Headline numbers (shipped tuning)
| player | diff | first chapter cleared | full loop (4 chapters) | game over | s/chapter median (pa/ba/du/st) | 1st coin med (p90) | bumps/min | coins sunk unreached | score median |
|---|---|---|---|---|---|---|---|---|---|
| kid4lazy | easy | 99 % | 10 % | **90 %** | 85 / 79 / 85 / 64 | 6.1 (17.6) s | 1.32 | **46 %** | 926 |
| kid4 | easy | 100 % | 89 % | 11 % | **51 / 44 / 49 / 53** | 3.1 (9.1) s | 1.33 | 17 % | 1 650 |
| kid4blind | easy | 100 % | 78 % | 22 % | 55 / 55 / 61 / 62 | 3.1 (9.1) s | 1.40 | 23 % | 1 582 |
| kid6 | easy | 100 % | 100 % | 0 % | 33 / 34 / 38 / 39 | 2.3 (5.6) s | 1.08 | 1 % | 1 954 |
| adult | easy | 100 % | 100 % | 0 % | 29 / 31 / 35 / 36 | 1.8 (2.1) s | 0.44 | 0 % | 2 200 |
| adult | normal | 98 % | **77 %** | 23 % | **46 / 45 / 52 / 54** | 1.8 s | 1.47 | 0 % | 2 132 |
| adult | hard | 88 % | 5 % | 95 % | 44 / 49 / 45 / 47 | 1.8 s | **3.22** | 0 % | 886 |
| bot0.8 (title) | normal | 100 % | 100 % | 0 % | 48 / 48 / 52 / 55 | 1.6 s | 0.26 | 0 % | 2 246 |
| bot1 | hard | 100 % | 83 % | 17 % | 45 / 48 / 47 / 50 | 1.5 s | 1.10 | 1 % | 2 274 |

- **Chapter length.** The target players are on target (45–90 s):
  - `kid4` on Easy: 42–53 s (Palm Spring p10–p90 is 39–70 s).
  - The adult on Normal: 45–54 s.
  - `kid4lazy` on Easy: 64–85 s.
  - Easy is short for fast players (adult and `kid6` 29–39 s). That is fine, because Easy is the small-kid mode.
- **Time to the first coin:** about 1.6–1.8 s for adults and bots, 3.1 s median for a 4-year-old (p90 9 s), and 6 s for the lazy kid. No dead start.
- **Bump pressure.** Easy runs at about 1.3 bumps/min for kids with 5 hearts. Normal is 1.5/min for the adult. Hard is 3.2/min for the adult, who usually loses all 3 hearts in chapter 2.
- **Coins sinking unreached.** This happens only to small kids:
  - `kid4`: 17 %.
  - `kid4lazy`: 46 %.
  - Adults and bots: 0–1 %.

## The magnet
| player | diff | spawns/min | grabbed | missed | time to grab med (p90) | magnet on, % of play | catch rate on / off | coins pulled per magnet | magnets that pulled 0 coins |
|---|---|---|---|---|---|---|---|---|---|
| kid4lazy | easy | 0.96 | 47 % | 46 % | 5.8 (10.9) s | 7 % | 44 / 10 per min | 7 | 0 % |
| kid4 | easy | 1.74 | 76 % | 19 % | 3.4 (10.0) s | 20 % | **46 / 16 per min** | 8 | 0 % |
| kid6 | easy | 2.54 | 95 % | 2 % | 1.7 (6.8) s | 35 % | 45 / 24 per min | 7 | 0 % |
| adult | normal | 2.72 | 100 % | 0 % | 1.2 (1.9) s | 36 % | 42 / 31 per min | 6 | 0 % |
| bot1 | hard | 3.14 | 96 % | 3 % | 1.0 (3.7) s | 38 % | 49 / 32 per min | 7 | 0 % |

**Counterfactual: the same seeds with the magnet switched off.**

| player | diff | loop with / without | game over with / without | s/chapter with | without | sunk with / without |
|---|---|---|---|---|---|---|
| kid4 | easy | 90 % / 78 % | 10 % / 22 % | 52/44/51/53 | 58/61/73/66 | 18 % / 28 % |
| kid6 | easy | 100 % / 100 % | 0 / 0 | 32/34/38/38 | 35/38/43/43 | 1 % / 3 % |
| adult | normal | 77 % / 72 % | 23 % / 28 % | 46/45/52/54 | 47/48/52/54 | 0 / 0 |
| bot0.6 | normal | 95 % / 78 % | 5 % / 22 % | 46/49/51/53 | 46/48/51/54 | 0 / 0 |

**Verdict.**
- **Noticeable: yes.** Every magnet that was grabbed pulled coins: 5–8 per magnet, and 0 % pulled none. While it is on, a 4-year-old catches coins about 3× as fast (46 vs 16 per min) and an adult about 1.35× as fast.
- **Trivialising: no.**
  - Adults: a chapter is limited by how many coins Burble supplies, so the magnet barely changes an adult's chapter time (±1–3 s) or score.
  - Small kids: it matters where it should. Chapters are 6–22 s shorter for a 4-year-old, 10 % fewer coins sink, and game overs fall from 22 % to 10 %.
  - Mid-skill players gain a real survival tactic: hover in open space while the coins come in. `bot0.6` on Normal clears the loop 95 % of the time with the magnet and 78 % without.
- **Magnet farming is not an exploit.** Parking by the fountain while the magnet is on is slower than just playing: Palm Spring takes 33 s vs 29 s on Easy, and the first chapter is cleared 77 % vs 98 % on Normal.
- **Decisions: shallow on Normal and Hard.**
  - Problem: the item always appears 170–300 px away (about 1 s of flight), never near a tumble, and stays for 10 s. Adults grab 100 % of magnets in 1.2 s, so it is a free pickup, not a choice.
  - Weaker fix: candidate c2 spawned it 240–420 px away and kept it 7 s. Adults still grabbed 98 % of magnets, while weaker players and kids just missed more (`kid4` on Normal 19 % → 39 % missed, `bot0.3` 1 % → 17 %). No new decision appeared, so c2 is **not recommended**.
  - Real fix: risk/reward needs a code change, not tuning. Two ideas, both untested and needing a `world.js` change:
    - On Normal and Hard, Burble splashes sooner while the magnet is on (for example the blow timer × 0.5). The magnet then means more coins, and *when* and *where* you grab it matters.
    - On Normal and Hard, let the item spawn on the far side of a wandering tumble.
  - On Easy the shallow decision is right. Small kids should simply go for the shiny thing.

## Invariants and stuck states
Clean. These counts cover 3 600 audited rounds (115 h of play), with every frame checked.

| check | count |
|---|---|
| magnet item spawned inside a prop / inside its 34 px clearance / under the HUD band / under the magnet meter / at a fallback spot | 0 / 0 / 0 / 0 / 0 |
| coins resting inside a prop / under the HUD / outside the play rect (unreachable) | 0 / 0 / 0 |
| tumble frames inside a prop / outside ARENA / stuck for > 2 s (longest standstill 0.7 s) | 0 / 0 / 0 |
| tumble–tumble overlap frames (> 2 px) | 9 frames in 115 h (harmless) |
| Dango inside a prop, NaN | 0, 0 |
| orbiting coins (swept > 360° around Dango) / still pulled after 3 s | 0 / 0 |
| pull time median / max; angle swept p99 / max | 0.60 s / 2.4 s; 199° / 352° |
| coins let go at magnet-off | 3 246; they come to rest 90 px from Dango (median), then 97 % are caught and 0.9 % sink |
| longest stretch with no coin on the field | 3.3 s (never starved) |

The max sweep of 352° happens while Dango herself circles. It is not an orbit, because the sideways damping kills the angular momentum.

**Visual note (not a bug):** 467 pulled coins (0.13 per round) were drawn over the HUD band while Dango was flying along the top edge. The coin glides at z ≈ 20, so it rises above the coin y-limit. Worth a glance from the visual reviewer: check that the HUD fade covers pulled coins.

## Exploits
- **Normal and Hard.** No passive or spam strategy clears Palm Spring. Wide circles and zigzag clear it on Normal in 1 of 20–30 runs; everything else on Normal and Hard clears it in none.
- **Easy.** Only active sweeping (zigzag, wide circles, random taps) progresses. That is how a toddler plays, so it is fine. Idle, corner, hugging a prop and fountain camping score about 0.
- **Held arrow keys.** They never clear a chapter.

## Recommended changes (re-simulated on the same seeds)

### 1. Easy, the small-kid mode: recommended
`DIFFICULTY.easy`:
- `magnetItemLife`: 14 → **20**
- `chaseFrac`: 0.2 → **0.12**
- `coinLife`: 20 → **26**

Results with 150 seeds per model, before → after:

| player (Easy) | loop | game over | bumps/min | Palm Spring p10/med/p90 s | magnet grabbed / missed | coins sunk |
|---|---|---|---|---|---|---|
| kid4lazy | 10 % → **48 %** | 90 % → **52 %** | 1.32 → 0.97 | 65/85/114 → 59/84/109 | 47/46 % → **57/34 %** | 46 % → **34 %** |
| kid4 | 89 % → **99 %** | 11 % → **1 %** | 1.33 → 0.81 | 39/51/70 → 38/50/65 | 76/19 % → 79/11 % | 17 % → **9 %** |
| kid4blind | 78 % → **96 %** | 22 % → 4 % | 1.40 → 0.90 | 41/55/74 → 40/52/67 | 27/56 % → 36/40 % | 23 % → 14 % |
| kid6 | 100 % → 100 % | 0 → 0 | 1.08 → 0.69 | 29/33/39 → 29/33/40 | 94/2 % → 96/1 % | 1 % → 0 % |

Why:
- A 4-year-old reaches the magnet in 3.4 s on median but 10 s at p90, and the lazy child in 11 s. With 14 s, about 1 in 5 of the twist's appearances is missed by the target player. 20 s lets them get there.
- Fewer chase spells cut bumps by about 35 % but keep tumbles present (still 0.8–1 bump a minute). With 5 hearts, a 4-year-old now almost never gets a game over.
- Longer coin life halves the coins that sink before a slow child reaches them.
- Chapter length stays in the 45–90 s window (`kid4` 42–51 s, lazy 69–84 s).
- Easy exploits stay harmless. Idle scores 12, corner and prop-hugging score 0, and only sweeping progresses.

`c1` without the `coinLife` change gives most of the gain. The `coinLife` part is what lowers the sunk share, from 15 % to 9 % for `kid4`.

### 2. Hard: optional, a small gain
`DIFFICULTY.hard`:
- `tumbleSpeed`: [64, 72, 80, 88] → **[62, 68, 74, 80]**
- `chaseFrac`: 0.55 → **0.5**

| player (Hard) | reach ch2 / ch3 / ch4 / loop | bumps/min | survival med |
|---|---|---|---|
| adult | 88/42/15/5 % → 87/52/18/2 % | 3.22 → 3.00 | 83 → 98 s |
| bot0.6 | 93/47/27/0 % → 87/47/30/7 % | 2.94 → 2.81 | 88 → 92 s |
| bot1 | 100/95/95/83 % → 100/100/98/93 % | 1.10 → 0.88 | 190 → 191 s |

Hard is meant to be hard, and the gain is small: the 2 tumbles from chapter 1 dominate. Taking the Starlit Well down to 2 tumbles as well (c3b) adds a little more for bots (`bot0.6` loop 17 %, `bot1` 97 %) but makes no difference for the adult. Apply c3 only if the team wants casual adults to see the Rug Bazaar more often. It is not needed.

### 3. Normal: no change
The adult clears the loop 77 % of the time at 45–54 s per chapter, the title bot is at 100 %, and `kid6` gets through the Palm Spring 85 % of the time. On target.

### Not recommended
- c2 (magnet farther away, shorter wait on Normal and Hard): see the magnet verdict above.
- Changing `magnetEvery`, `magnetR` or `magnetTime` for adults: chapters are supply-limited, so these change the feel but not the outcome.

### Combined check
`tests/sim/candidates/recommended.json` is c1b plus c3, run over the whole suite: 1 950 rounds and 64 h of play. All invariants are still 0. Tumble–tumble overlap was 2 frames. There were no orbits, no coins stuck in props and no magnet spawns in props or the HUD.

## Files
- `tests/sim/audit.js` (new): the per-frame invariant and magnet audit. It adds the `kid4blind`, `adultNoMag`, `fountainCamp` and `magnetFarm` models.
- `tests/sim/audit-report.js` (new): tables, plus the `COMPARE=` before/after mode.
- `tests/sim/candidates/*.json`: c1, c1b, c2, c3, c3b and `recommended`, in the `{ config, configByDiff, diff }` format.
- `tests/sim/results/*.md`: the tables. The `*.json` round dumps are gitignored.
