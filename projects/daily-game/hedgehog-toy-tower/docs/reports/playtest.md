# Quill's Toy Tower — high-speed playtest (2026-12-13)

Tester: high-speed playtester (report only; `game/` untouched).
Harness: `tests/sim/speedplay.js` (new). It reuses the vm loader and kid/parent models in `tests/sim/harness.js`.
Command: `node tests/sim/speedplay.js [--quick] [--only=grid,humans,exploits,floors,first30,determinism,proposals] [--round2]`.
Raw tables go to `tests/sim/out/speedplay*.md` (gitignored).
Volume: about 21,000 games, about 15 simulated days, about 15 min of CPU. Frames are 1/60 s and the world steps at 1/120 s.

## Verdict in one paragraph
The game is **robust and fair**: it is deterministic, has no NaN or stuck states, and the mash guard beats every spam strategy. Pacing for kids on Easy is inside the 45–90 s target. **The gravity twist is cosmetic in play, though.** Against a no-gravity control (`World.GRAVITY = [1,1,1,1]`), every player clears each floor in the same time (±2 s) at the same rate (± noise) with the same hearts lost. Kids lose **0.0 s** waiting for Quill to land, because their own tap rhythm (0.6–1.0 s between taps) is slower than his longest ollie (0.78 s at 0.5×). Gravity changes how Quill *looks* (airtime share 26 % → 37 % on the moon floor for a 4-year-old) but no decision. The three proposals below give gravity a real job. Each is reward-only, and none changes clear rates.

## Player models
- **Bots**: `QTT.Bot` at skill 0, 0.25, 0.5, 0.75 and 1.
- **kid4**: the harness 4-year-old. Reaction 0.9–1.6 s, taps a napper near the gaze 55 % of the time, waits for Quill on 60 % of toys, looks away about every 25 s. It also does **late taps** on a coin toy that has just started to duck (35 %).
- **kid4wait**: kid4, but always waits for Quill to land.
- **kid3 / kid5**: the same model, slower or quicker.
- **adult**: casual parent. **adultFly / adultWait**: the parent tapping during flights, or always waiting.
- **Spam and exploit players**:
  - holeSpam: round-robin over all boxes at 12 Hz (holeSpam4 at 4 Hz).
  - keyMash: random keys 1–9 at 12 Hz.
  - riseTap: taps every toy the instant it starts rising and repeats at 15 Hz.
  - perfect: taps every coin toy the frame it becomes tappable.
  - smartSpam: perfect, plus 10 Hz taps on empty boxes.
  - idle: never taps.

## 1. Bot grid (full games from floor 1, 600 s cap, 300 seeds per cell)
| diff | skill | alive @600 s | survival p10/p50/p90 s | score p10/p50/p90 | floors p50 | 1st coin s | s/floor p10/p50/p90 | deaths napper/missed | stars per floor | 0-star floors |
|---|---|---|---|---|---|---|---|---|---|---|
| easy | 0 | 63% | 333/600/600 | 2690/5410/6330 | 11 | 2.8 | 43/48/56 | 110/0 | 1.4 | 24% |
| easy | 0.25 | 97% | 600/600/600 | 6600/7500/8270 | 13 | 2.5 | 38/42/47 | 9/0 | 1.3 | 25% |
| easy | 0.5 | 100% | 600 | 8190/8910/9710 | 15 | 2.3 | 34/38/42 | 0/0 | 1.2 | 28% |
| easy | 1 | 100% | 600 | 10570/11270/12010 | 17 | 1.8 | 30/33/35 | 0/0 | 1.2 | 27% |
| normal | 0 | 0% | 23/41/76 | 60/170/510 | 0 | 2.8 | 41/46/51 | 108/192 | – | – |
| normal | 0.25 | 0% | 61/121/205 | 350/1040/2250 | 2 | 2.5 | 36/40/45 | 119/181 | 1.4 | 22% |
| normal | 0.5 | 23% | 337/514/600 | 4380/7380/8950 | 14 | 2.3 | 30/34/38 | 101/130 | 1.3 | 24% |
| normal | 0.75 | 100% | 600 | 10600/11410/12250 | 18 | 2.0 | 27/31/34 | 0/0 | 1.3 | 26% |
| normal | 1 | 100% | 600 | 12240/12960/13810 | 20 | 1.8 | 25/29/31 | 0/0 | 1.3 | 25% |
| hard | 0.25 | 0% | 23/49/82 | 70/310/740 | 1 | 2.5 | 34/39/43 | 99/201 | 1.5 | 13% |
| hard | 0.5 | 0% | 81/158/237 | 800/1840/3370 | 4 | 2.3 | 30/33/38 | 123/177 | 1.4 | 23% |
| hard | 0.75 | 96% | 600 | 10940/12120/13070 | 21 | 2.0 | 23/27/31 | 6/5 | 1.3 | 25% |
| hard | 1 | 100% | 600 | 13710/14540/15320 | 22 | 1.8 | 22/25/29 | 0/0 | 1.3 | 25% |

The difficulty ladder is clean: Easy is survivable by everyone above skill 0, Normal splits at about skill 0.5 and Hard at about skill 0.75. The per-floor times F1/F2/F3/F4 are within 2–4 s of each other in every row, which means gravity does not change pacing.

## 2. Human-like players (full games, 600 s cap, 300 seeds)
| player | diff | alive @600 | survival p10/p50/p90 s | score p50 | floors p50 | 1st coin p50/p90 s | s/floor p10/p50/p90 | deaths napper/missed | wrong share | stars/floor | 0-star floors |
|---|---|---|---|---|---|---|---|---|---|---|---|
| kid3 | easy | 0% | 59/117/187 | 390 | 1 | 3.3/8.4 | 59/72/91 | 300/0 | 22% | – | 9% |
| kid4 | easy | 0% | 90/160/265 | 930 | 2 | 2.9/6.4 | 48/57/67 | 300/0 | 15% | 1.5 | 22% |
| kid4wait | easy | 0% | 90/160/265 | 930 | 2 | 2.9/6.4 | 48/57/67 | 300/0 | 15% | 1.5 | 22% |
| kid5 | easy | 13% | 190/376/600 | 3330 | 7 | 2.5/3.6 | 40/46/54 | 260/0 | 9% | 1.4 | 24% |
| adult | easy | 100% | 600 | 8620 | 14 | 2.3/2.9 | 35/40/46 | 0/0 | 2% | 1.3 | 25% |
| kid5 | normal | 0% | 26/52/87 | 280 | 1 | 2.5/3.6 | 38/42/46 | 164/136 | 17% | – | 22% |
| adult | normal | 7% | 120/318/566 | 3960 | 8 | 2.3/2.9 | 31/36/41 | 71/208 | 3% | 1.4 | 24% |
| adult | hard | 0% | 57/140/285 | 1740 | 3 | 2.3/2.9 | 29/33/38 | 84/216 | 5% | 1.4 | 24% |

- **Death causes:** on Easy, 100 % of deaths come from tapping a napper, because misses are free. On Normal and Hard, about 55–70 % come from missed coins.
- **kid4 and kid4wait produce bit-identical games.** A 4-year-old's tap gap (0.6–1.0 s) already covers Quill's flight, so waiting for him never binds.
- **Late taps** on ducking toys (about 5,300 empty taps per 300 games) **never trigger the mash nap** (0.0 naps per minute). A kid tapping slightly late is not punished.
- **A 4-year-old's session:** a median of 160 s and 2 floors, then game over from napper taps (+1 heart every 12 coins does not keep pace with a 15 % wrong-tap rate). This is acceptable for a 4–6 year old's attention span, but see note N1.

## 3. Exploits (600 s cap, 120 seeds)
| player | diff | survival p50 | score p50 | pts/min | taps match/wrong/empty/busy/none | naps/min |
|---|---|---|---|---|---|---|
| adult | easy | 600 | 8730 | 871 | 26114/407/0/0/0 | 0 |
| perfect | easy | 600 | 12550 | 1251 | 35355/0/0/0/0 | 0 |
| holeSpam 12 Hz | easy | 55 | 150 | 177 | 1518/654/11797/72448/0 | 32 |
| holeSpam 4 Hz | easy | 99 | 280 | 159 | 2179/712/15757/31364/0 | 24 |
| keyMash 1–9 | easy | 97 | 240 | 143 | 1886/688/18192/79981/39652 | 31 |
| riseTap | easy | 429 | 7390 | 1040 | 24065/1207/17566/365/0 | 0 |
| smartSpam | easy | 600 | 4000 | 402 | 29314/0/117395/1585182/0 | 32 |
| adultFly vs adultWait | normal | 320 vs 341 | 3960 vs 4200 | 779 vs 783 | – | 0 |

- **Spam does not beat the mash guard.** Blind spam scores 1/5 of a casual adult and dies to napper taps in 13–100 s. smartSpam reads perfectly and still spams; the nap guard cuts it to **1/3 of `perfect`** (402 vs 1251 points per minute).
- **Rising toys:** a tap at h < 0.25 answers 'empty' (one per toy, so no nap). riseTap is effectively a fast blind player and dies to nappers.
- **Tapping during Quill's flight works** (taps are never blocked, re-aims are clean parabolas), but it brings **no advantage**: adultFly and adultWait differ by less than 1 % in points per minute and survival. You do not need to wait, and waiting costs nothing.
- Keys above the hole count answer 'none' (39,652 of them) with no side effects.

## 4. Per floor and gravity vs the flat control
Each run starts on that floor (loop 0) and stops at its clear. 300 s cap, 200 seeds.
Cells show clear s p50 / cleared % / hearts lost.

| diff | player | variant | F1 1× | F2 0.7× | F3 1.3× | F4 0.5× | Quill airtime F1/F2/F3/F4 | waiting for Quill s/floor |
|---|---|---|---|---|---|---|---|---|
| easy | kid4 | flat | 58 / 98% / 2.3 | 57 / 93% / 2.8 | 56 / 91% / 3.1 | 55 / 91% / 3.1 | 26/26/26/27 % | 0.0 |
| easy | kid4 | **base** | 58 / 98% / 2.3 | 57 / 96% / 2.8 | 56 / 93% / 3.0 | 53 / 93% / 3.2 | 26/31/23/37 % | 0.0 |
| easy | kid5 | flat | 49 / 100% / 1.1 | 49 / 100% / 1.4 | 47 / 100% / 1.6 | 46 / 100% / 1.7 | 31/31/31/32 % | 0.0 |
| easy | kid5 | **base** | 49 / 100% / 1.1 | 48 / 100% / 1.2 | 47 / 100% / 1.6 | 45 / 99% / 1.8 | 31/37/27/45 % | 0.0 |
| easy | adult | **base** | 42 / 100% / 0.1 | 42 / 100% / 0.1 | 42 / 100% / 0.2 | 41 / 100% / 0.3 | 35/41/30/49 % | 0.0 |
| normal | kid5 | flat | 42 / 56% / 4.2 | 42 / 46% / 4.4 | 41 / 41% / 4.5 | 39 / 33% / 4.6 | 33/32/31/32 % | 0.0 |
| normal | kid5 | **base** | 42 / 56% / 4.2 | 42 / 59% / 4.0 | 40 / 42% / 4.4 | 39 / 46% / 4.4 | 31/38/28/45 % | 0.0 |
| normal | adult | **base** | 38 / 99% / 1.0 | 38 / 98% / 1.2 | 37 / 99% / 1.4 | 36 / 98% / 1.3 | 39/45/34/52 % | 0.0 |

- **Floaty floors (0.7×, 0.5×) are not too slow and not unfair.** Clear times match the control, and `UP_GRAV_K` 0.4 makes them a little kinder: kid5 on Normal F4 clears 46 % vs 33 %, kid4 on Easy 93 % vs 91 %.
- **The heavy floor (1.3×) is not harder**: kid4 Easy 93 % vs 91 % flat, kid5 Normal 42 % vs 41 %. The later floors are harder than F1 in *both* variants (`LEVEL_SPEEDUP` and `maxUp`), not because of gravity.
- **Pacing against the 45–90 s target:**
  - kid3 / kid4 / kid5 on Easy: p50 72 / 57 / 46 s per floor. This is on target for the audience.
  - Adults are below target: Easy 40 s, Normal 36 s, Hard 33 s.
  - I agree with the mechanics engineer's per-difficulty goal idea (Easy 15 / Normal 18 / Hard 20). It is not re-proposed here because it is not about gravity.

## 5. The first 30 s (Easy, floor 1, 1000 seeds)
| player | coins in 30 s p10/p50/p90 | 1st coin p50/p90 s | pops | napper pops | 1st napper p50 s | nappers tapped | hearts lost | star coin seen |
|---|---|---|---|---|---|---|---|---|
| kid3 | 4/6/7 | 3.3/8.5 | 11.5 | 2.9 | 10.1 | 1.3 | 1.3 | 43% |
| kid4 | 6/7/9 | 2.9/6.1 | 11.6 | 2.6 | 10.4 | 1.1 | 1.1 | 46% |
| kid5 | 7/9/10 | 2.5/3.7 | 11.7 | 2.1 | 10.7 | 0.6 | 0.6 | 49% |
| adult | 8/10/11 | 2.3/2.7 | 11.5 | 1.0 | 15.1 | 0 | 0 | 55% |

The first 30 s are good. A coin toy arrives within 1.5 s, and the first coin is caught by about 3 s (6 s for a dawdler). There are about 7 high-fives with an ollie each, and the first napper appears only after about 10 s. A 4-year-old typically taps one napper and loses one heart in this window, which is a gentle way to learn the rule (no heart is lost for missing). Only about half of kids see a star coin in the first 30 s.

## 6. Determinism, NaN, stuck states
- Same seed and same player in two fresh sandboxes: **100/100 identical event logs**. A different seed diverges in 100/100 runs.
- An idle world at 60 fps vs 30 fps frames gives 30/30 identical event logs (fixed sub-steps).
- Soak test: 480 games of up to 1800 s across 8 models × 3 difficulties.
  - **No NaN and no stuck state.** Checked for: one flight > 1.5 s, no pop for 6 s, a toy past its up time + 3 s.
  - The longest gap between pops was 3.8 s.
  - The longest chain of mid-air re-aims (Quill never touching down) was 3.4 s under smartSpam, which is legal.

## 7. As a game (4–6 year olds)
- **Fun:** yes for the core loop. The rule is one readable bit (open eyes + coin vs nightcap + "z"). The response is immediate and physical (an ollie onto the head plus a coin flip). The pace is calm on Easy: 2–3 toys up, a pop every 3 s. The 4–6 band clears floors in 46–57 s. The 3-year-old is slow but makes progress (72 s per floor).
- **The gravity twist is noticeable but not meaningful.** A child sees Quill float on the moon floor (airtime 37–49 % vs 26–35 %), feathers drift and confetti fall fast. But no tap, timing or choice changes, and a parent could play all four floors without noticing a rule difference. With the hit decided at tap time and kids tapping slower than Quill flies, gravity has no lever on play.
- **Star coins are uneven:** 1.2–1.5 per floor, and **22–28 % of floors show no star coin at all**, which is the most exciting moment for a kid.

## 8. Proposals: make gravity matter, reward-only (before/after measured)
Each proposal was prototyped by wrapping `World.prototype` **inside the sim sandbox only** (`loadMod()` in `speedplay.js`), with each run starting on its floor (200 seeds). Cells show cleared % / hearts lost / clear s p50.

### P1 — "Sky trick" bonus: `TRICK_BONUS: 10`
**Rule:** a coin tapped while Quill is still airborne (`_fl` set and `pip.state` is 'hop' or 'return') scores **+10 × mult** extra and emits `trick {hole, points}`. Render shows "Sky trick!" plus a sparkle at Quill. It never costs anything.

**Why gravity:** the window is Quill's airtime, which grows by 1/√γ. The moon floor becomes the trick floor, and the heavy floor's snappy ollies leave a tight window. The choice it creates (for 5–6 year olds and parents) is "tap the next coin *before* he lands", which only pays off where gravity is low.

| player (Normal) | trick share F1 / F2 / F3 / F4 | score/floor base → P1 (F4) | cleared % and hearts |
|---|---|---|---|
| kid5 | 3 / 8 / 3 / 18 % | 214 → 244 | unchanged |
| adult | 2 / 8 / 3 / 22 % | 414 → 472 | unchanged |
| bot 0.5 (A2 run) | 3 / 8 / 3 / 23 % | 410 → 474 | unchanged |
| kid4 (Easy) | 1 / 2 / 1 / 6 % | 300 → 311 | unchanged |

- **Exploit check:** in full games (600 s), points per minute change by +1 to +3 % on Easy and +8 to +11 % on Normal for good players.
- **Spam stays far behind:** holeSpam 153 → 164 points per minute and smartSpam 479 → 502, against 1414 → 1568 for `perfect`. Survival changes by 0 s.
- On Easy, tricks are rare (2–6 %), because Easy rarely has two coin toys up at once. That is fine: it is a discovery for the older child, not pressure on the younger one.
- A variant whose window also covered the 0.18 s high-five on the head (`--round2`, "A2") measured the same within 1 point, so use the simpler flight-only rule.

### P2 — floaty floors drop more star coins: `GOLD_GRAV_K: 1`
**Rule:** the star-coin chance per floor is `GOLD_P · max(1, 1/γ)^GOLD_GRAV_K`, which gives **0.10 / 0.143 / 0.10 / 0.20** for F1–F4. The `max(1, …)` keeps the heavy floor at 0.10.

| player | variant | stars per floor F1/F2/F3/F4 | **0-star floors** F1/F2/F3/F4 | cleared % F1–F4 |
|---|---|---|---|---|
| kid4 easy | base | 1.6/1.5/1.6/1.6 | 16/20/22/21 % | 98/96/93/93 |
| kid4 easy | **P2** | 1.6/2.2/1.6/3.2 | 16/**9**/22/**3** % | 98/97/93/95 |
| kid5 normal | base | 1.5/1.4/1.5/1.3 | 25/23/20/18 % | 56/59/42/46 |
| kid5 normal | **P2** | 1.5/2.0/1.5/3.0 | 25/**10**/20/**2** % | 56/59/42/47 |
| adult normal | base | 1.4/1.4/1.5/1.5 | 26/24/22/20 % | 99/98/99/98 |
| adult normal | **P2** | 1.4/1.9/1.5/2.8 | 26/**12**/22/**4** % | 99/98/99/98 |

- The plain `1/γ` version (no `max`, 0.077 on F3) raised the heavy floor's 0-star share to 29–37 %, so it was rejected.
- **Why it helps:** "star coins float up where gravity is low" is a story a 4-year-old can feel. The attic becomes the star-coin floor, almost no floaty floor lacks a star, and no floor gets fewer stars than today. Clear rates are unchanged (±2 points = noise).

### P3 — toys pop on the floor's gravity: `TOY_GRAV: true`
**Rule:** `RISE_OMEGA · √γ` gives 34 / 28.4 / 38.8 / 24.0 rad/s, and `SINK_T / √γ` gives 0.20 / 0.24 / 0.175 / 0.28 s. The spring's overshoot (ζ) is unchanged, so only its tempo follows gravity.

- **Why it helps:** today only Quill and the weather show gravity, but a child watches the *toys*. Toys bobbing up lazily on the moon floor and snapping up on the heavy floor carry the twist to where the eyes are.
- **Gameplay is neutral within noise.** Easy kid4 cleared % goes from 98/96/93/93 to 98/98/92/90 (±2–3 points at N = 200). kid5 on Normal goes from 56/59/42/46 to 56/60/46/50. Adult and bot rows are identical.
- The hit threshold h 0.25 is reached about 10 ms later at 0.5×, which is negligible.

**P1 + P2 + P3 together** (kid5 Normal): cleared 56/60/46/50 % (base 56/59/42/46). Score per floor 236/288/206/306 (base 231/242/196/214). Hearts lost are unchanged. The floors now differ in *what they offer*: F2 and F4 bring more stars and tricks, F3 is snappy. They do not differ in how hard they are.

## Notes outside the gravity brief
- **N1:** every 4-year-old's Easy game ends in game over from napper taps (median 160 s, 2 floors). If longer sessions are wanted, `LEAF_EVERY` 12 → 8 on Easy only would be the first lever to try. This is untested here.
- **N2:** the project's `CLAUDE.md` **Goal** and **Status** sections still describe the fork ("Pip the frog … desert oasis … fireflies", "2026-11-27"). They should be rewritten for Quill's Toy Tower.
- **N3:** `MECHANICS.md` §8 says the first boop takes about 2–3 s; this run confirms it (2.3–3.3 s p50).
