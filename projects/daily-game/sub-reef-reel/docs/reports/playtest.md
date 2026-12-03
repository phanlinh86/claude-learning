# Bloop's Reef Reel: high-speed playtest (2026-12-03)

Report only: nothing in `game/js` was changed. CONFIG variants were run inside the sim vm (`--set`) and, for the one
optional change, on a scratch copy of `game/js` (`--js <copy>`).

**Verdict: no CONFIG changes recommended.** Level 1 on Easy is easy for a 6-year-old. Inky is generous but not permanent:
decent players have Inky for about half the game and still face puffers. No exploit beats normal play. The only
tunable that clearly shrinks Inky (`helperTime`) breaks the written spec (20 s) and gives little.

## How it was run

* Script: `tests/sim/inky.js` (new). World + player models in node `vm` workers, 1/60 s frames, landscape 960×540, 10-minute cap per round.
  Reuses `tests/sim/players.js`.
* Baseline: `node tests/sim/inky.js --n 100 --tag base`. 16 player models × 3 difficulties × 100 seeds = **4 800 rounds**
  (≈ 480 simulated hours). Variants on Easy and Normal: 9 core models, 60 to 100 seeds each, ≈ 6 000 more rounds.
* Results: `tests/sim/results/inky-base.{md,json}`, `inky-var-*.{md,json}` (vm overrides), `inky-scratch-helperTime15.{md,json}` (scratch copy).
* Player models:
  * bots at skill 0.3, 0.5, 0.75 and 1.0;
  * **kid 4**: reaction 0.5 to 0.9 s, tap σ 170 ms, misses 70% of puffers, double-taps 22%, looks away often, waits one needle pass 35% of the time, panic-taps 10% of the time;
  * **kid hesitant**: a slow 5 to 6-year-old;
  * **kid 5-6**: `players.js` kid;
  * **casual adult**;
  * **greedy adult**: stops dodging puffers while Inky helps;
  * exploits: mash 8 to 10 Hz all game, mash on the reel only (adult and kid), steady 2.5 Hz rhythm, hold forever, hatch camper (never press, so the claw stays just under the hatch), camper at 10% depth.

New metrics:
* **Inky on screen**: the share of game time in `arrive` or `help`.
* **Leaves by timeout**: the share of visits that end because the 20 s ran out (the rest end on a combo break).
* **Gap**: the time from Inky leaving to Inky coming back.
* **Longest run**: back-to-back visits less than 1.5 s apart count as one run.
* **Puffer-exposed roam**: the share of roaming time with a live puffer on screen and no Inky.
* **Saves**: puffer touches that would have snapped the line without Inky.

## 1. Survival, score, first shell, pacing (baseline, p10 / p50 / p90)

| player | diff | game over in 10 min | score | floors cleared | floor s | floors in 45–90 s | first shell s | snaps / floor |
|---|---|---|---|---|---|---|---|---|
| kid 4 | easy | 9% | 1115 / 1375 / 1550 | 6.7 | 57 / 77 / 106 | 74% | 7 / 10 / 20 | 0.31 |
| kid hesitant | easy | 4% | 1285 / 1480 / 1750 | 7.3 | 54 / 72 / 100 | 79% | 7 / 10 / 17 | 0.30 |
| kid 5-6 | easy | 3% | 2335 / 2570 / 2850 | 11.5 | 37 / 48 / 62 | 63% | 7 / 8 / 11 | 0.18 |
| casual adult | easy | 0% | 3020 / 3300 / 3485 | 11.9 | 37 / 48 / 62 | 62% | 6 / 8 / 12 | 0.04 |
| bot 0.50 | easy | 0% | 2600 / 2815 / 3035 | 11.0 | 39 / 51 / 67 | 72% | 6 / 8 / 10 | 0 |
| kid 5-6 | normal | 92% | 500 / 945 / 1565 | 4.6 | 45 / 60 / 87 | 82% | 6 / 8 / 13 | 0.95 |
| kid 4 | normal | 96% | 185 / 410 / 670 | 2.0 | 72 / 111 / 163 | 24% | 6 / 12 / 28 | 1.44 |
| casual adult | normal | 1% | 2795 / 3035 / 3260 | 11.4 | 38 / 49 / 62 | 68% | 5 / 7 / 10 | 0.19 |
| bot 0.75 | normal | 0% | 3250 / 3480 / 3715 | 12.7 | 35 / 45 / 57 | 51% | 5 / 6 / 8 | 0 |
| bot 1.00 | normal | 0% | 3850 / 4100 / 4275 | 13.5 | 32 / 42 / 55 | 36% | 5 / 6 / 7 | 0 |
| casual adult | hard | 69% | 1085 / 1985 / 2345 | 5.7 | 54 / 71 / 99 | 81% | 5 / 6 / 10 | 0.72 |
| kid 5-6 | hard | 100% | 95 / 270 / 450 | 0.8 | 76 / 100 / 129 | 37% | 5 / 10 / 22 | 2.0 |

Full table for all 16 models: `tests/sim/results/inky-base.md`.

* **First shell**: about 6 to 10 s (median) for everyone except the mashers. The first 10 s have no puffers, so a kid always lands one early.
* **Floor pacing**: the intended players (kids on Easy, adults on Easy or Normal) take a median of 48 to 77 s per floor.
  Strong players are slightly fast: bot 1.0 and bot 0.75 on Easy and Normal take 42 to 46 s, and 36 to 53% of their floors fall in the 45–90 s band.
  Setting `flakesNeeded` to 9 on Easy and Normal (vm variant `inky-var-f9`) moves adults into the band (62 → 84%), but has two problems:
  * it pushes the 4-year-old and hesitant models out of the band (Easy 74 → 57% and 79 → 70%);
  * it breaks the requirement "8 shells per floor".

  So no change.
* **Normal and Hard are not for small kids**: kid 5-6 lasts a median of 5.6 min on Normal and 92% lose all lines within 10 min.
  The default is Easy (`main.js` settings), which is correct. Keep it.

## 2. Level 1 for a 6-year-old: yes, it's easy

| player | diff | clears L1 | L1 s p10 / p50 / p90 | sees Inky in L1 | Inky share of L1 |
|---|---|---|---|---|---|
| kid 5-6 | easy | 100% | 40 / 48 / 59 | 100% | 37% |
| kid hesitant | easy | 100% | 53 / 63 / 85 | 91% | 20% |
| kid 4 | easy | 100% | 55 / 72 / 87 | 85% | 15% |
| kid 5-6 | normal | 100% | 45 / 55 / 69 | 90% | 25% |
| kid 4 | normal | 94% | 68 / 105 / 135 | 43% | 4% |

## 3. Inky (the twist)

| player | diff | games with Inky | visits / 10 min | first Inky s p50 | **Inky on screen** | leaves by timeout | gap s p10 / p50 / p90 | longest run s | puffer-exposed roam | puffer time covered by Inky | saves / game | Inky bonus % of score |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| kid 4 | easy | 100% | 6.5 | 46 | 13% | 39% | 20 / 54 / 133 | 20 | 53% | 16% | 0.3 | 9% |
| kid hesitant | easy | 100% | 7.8 | 38 | 17% | 40% | 18 / 43 / 118 | 20 | 50% | 20% | 0.4 | 11% |
| kid 5-6 | easy | 100% | 13.8 | 22 | 37% | 67% | 11 / 21 / 48 | 20 | 37% | 41% | 0.8 | 17% |
| casual adult | easy | 100% | 16.0 | 24 | 52% | 97% | 11 / 16 / 26 | 20 | 29% | 54% | 0.1 | 18% |
| casual adult | normal | 100% | 16.4 | 19 | 51% | 87% | 8 / 15 / 30 | 20 | 39% | 52% | 0.5 | 19% |
| greedy adult | normal | 100% | 16.5 | 19 | 50% | 85% | 9 / 15 / 30 | 20 | 40% | 51% | 3.7 | 19% |
| bot 0.75 | normal | 100% | 17.3 | 18 | 56% | 98% | 8 / 14 / 23 | 20 | 36% | 56% | 2.5 | 20% |
| bot 1.00 | hard | 100% | 17.6 | 16 | 57% | 100% | 8 / 13 / 23 | 20 | 39% | 55% | 4.9 | 19% |
| kid 5-6 | normal | 100% | 9.4 | 25 | 18% | 27% | 12 / 32 / 88 | 20 | 65% | 20% | 0.6 | 12% |
| kid 4 | normal | 74% | 2.7 | 122 | 4% | 10% | 27 / 68 / 198 | 7 | 80% | 5% | 0.1 | 4% |

Is Inky too strong? **No, but it is generous for skilled players.**

* **Not permanent.** A decent player (casual adult, bot ≥ 0.75) has Inky about 50 to 57% of the time, never more. Visits never chain:
  * the longest protected run is exactly one visit (20 s);
  * the gap before the next visit is at least about 7 to 8 s (p10), with a median of 13 to 16 s. Inky's leaving resets the combo, so 5 new good taps are needed.
* **Puffers still matter.** Even for a strong player, 29 to 39% of roaming time has a live puffer and no Inky.
* **Without Inky** (vm variant `helperCombo: 1e6`, `inky-var-off`):
  * casual adult on Normal: snaps/floor 0.45 → 0.19 with Inky, game over in 10 min 17% → 1%;
  * kid 5-6 on Easy: 0.25 → 0.18 snaps/floor.

  So Inky roughly halves an adult's snaps on Normal and is a real but not decisive safety net for kids. Floor time changes by only 1 to 5 s; Inky is a score and safety reward, not a pacing skip.
* **The combo-break exit almost never fires for adults.** 85 to 100% of adult visits run the full 20 s: with the ×1.5 green zone, a careful player doesn't slip.
  For kids it does its job: 33 to 60% of visits end on a slip.
* **Reachable for a kid.**
  * kid 5-6 on Easy: Inky in every game, first visit at 22 s, 37% of the time;
  * kid 4 and kid hesitant on Easy: 100% of games, first visit at 38 to 46 s, 13 to 17% of the time;
  * on Normal, a 4-year-old sees Inky in 74% of games.
* **Inky's bonus** (+10 per shell) is 17 to 20% of a good player's score and 9 to 17% of a kid's on Easy. Fine.
* **Greedy adult** (stops dodging while Inky helps): 3.7 saves per game on Normal, but the same snaps and score as the careful adult. No advantage.

Alternatives tried for trimming Inky (Easy and Normal, vm variants):

| variant | casual adult normal: Inky / exposed / game over | kid 5-6 easy: Inky | kid 4 easy: Inky / game over | verdict |
|---|---|---|---|---|
| baseline | 51% / 39% / 1% | 37% | 13% / 9% | |
| `helperZoneMax: 0.5` (only narrows Easy 0.57 → 0.5) | 51% / 39% / 2% | 38% | 13% / 7% | no effect |
| `helperShooR: 80` | 50% / 40% / 7% | 38% | 13% / 5% | no clear effect |
| `helperTime: 15` (**scratch copy**, n = 100, all 3 diffs) | 44% / 45% / 6% | 33% | 11% / 11% | see below |

`helperTime` 20 → 15 cuts strong players' Inky time by about 6 to 7 points, from 50 to 57% down to 44 to 50%. The cost:
* it also cuts kids' Inky time (37 → 33%, 13 → 11%);
* kid 4 on Easy has slightly more snaps (0.31 → 0.37 per floor);
* it breaks the REQUIREMENT ("stays for 20 s").

**Not recommended.** If the team ever wants Inky rarer for adults only, do it on Hard (e.g. a per-difficulty helper time), which is a code change, not a CONFIG value.

## 4. Golden shell

About 1.0 to 1.4 golden shells spawn per minute (≈ 1 per floor).

| player | Easy caught | Normal caught |
|---|---|---|
| good players | 75 to 84% | 61 to 76% |
| kid 5-6 | 42% | 22% |
| kid 4, kid hesitant | 27 to 28% | 14% |

On Easy a 4-year-old still lands about 2.6 golden shells in 10 min. It feels rare and special without being out of reach. No change.

## 5. Exploits: none found

| model | diff | game over | score p50 | floors | notes |
|---|---|---|---|---|---|
| mash 8–10 Hz all game | easy / normal | 14% / 73% | 0 / 0 | 0 | every off-zone tap slips, so the combo never builds; Inky never comes (0% of games) |
| mash reel only (adult hook play) | easy / normal | 19% / 87% | 0 / 15 | 0 | 3 slips → escape; no Inky |
| kid mash reel | easy | 97% | 0 | 0 | see UX note below |
| steady 2.5 Hz rhythm | easy / normal | 8% / 72% | 505 / 315 | 2.2 / 1.2 | no Inky; 15% of an adult's score |
| hold forever | easy / normal | 12% / 57% | 230 / 190 | 0.3 / 0.2 | deep shells are slow to land; puffers still come |
| hatch camper (claw parked under the hatch) | easy / normal | 2% / 18% | 365 / 340 | 2.1 | safe-ish but only 2 floors in 10 min (an adult clears 11 to 12). Puffers spawn from `minHookY+16` and still reach the hatch (0.6 snaps/game on Easy, 2.0 on Normal). Not worth it. |
| camper at 10% depth | easy | 24% | 910 | 4.9 | a quarter of an adult's score |

Spam taps cannot keep the combo going: mash models reach a max combo of 2 at most and the 2.5 Hz rhythm 3 (p90); none ever gets an Inky visit. Staying in the hatch area is not a safe farm.

## 6. Notes for the team (not CONFIG)

* **UX for the youngest kids**: a child who mashes the reel catches nothing (kid-mash on Easy scores 0 and loses all 3 lines in 97% of games). That's the intended rule, but the meter should *show* why:
  * the "wait for green" hint / voice prompt after 2 slips in a row is the right lever;
  * check that the slip feedback (wobble + sound) reads clearly.
* Normal is not a kid mode (kid 5-6: 92% game over within 10 min). Keep Easy as the default, as `main.js` already does.
* Strong adults clear floors in about 42 to 46 s, a bit under the 45 s target. That's fine for a family game and it's fixed by the "8 shells" requirement.

## Reproduce

```
cd projects/daily-game/sub-reef-reel
node tests/sim/inky.js --n 100 --tag base                                   # ≈ 4 min on 2 cores
node tests/sim/inky.js --n 60 --models core --only easy,normal --tag var-off --set '{"helperCombo":1000000}'
node tests/sim/inky.js --n 100 --models core --js <scratch copy of game/js with helperTime: 15> --tag scratch-helperTime15
```
