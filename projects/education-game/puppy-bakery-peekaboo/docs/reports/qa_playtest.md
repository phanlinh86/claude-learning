# QA — high-speed playtest: Pudi's Peekaboo Bakery (2026-12-05)

Owner: the high-speed playtester. Report only: nothing in `game/` was changed. Every number below comes from the sims in `tests/sim/`.

## What ran
| sim | what | size | result |
|---|---|---|---|
| `hs_playtest.js --n 100 --ages 3,4,5,6,7 --models typical,slow3,impatient,hidden,tapper,spammer,bot0.8,perfect,absent --tag base` | headless worlds, 5 viewports, EN/VI, weather running alongside | **3 720 sessions** (+ 1 620 in the experiments below) | exit 0: 0 failed, 0 NaN, 0 stuck states, 0 rounds > 120 s, 0 pots off screen, 0 hidden-cap faults, 0 weather faults |
| `hs_voicelog.js --speed 6 --skill 0.5` | the real page, bot, ages 3–7 × EN/VI × iPhone portrait 393×852 / iPad landscape 1180×820 | 20 full sessions | **0 console errors**, 16/16 rounds complete in every run (round = roundDone = drumsOut, sessionDone 1), 0 broken / mixed-language lines, 0 policy faults |
| `hs_voiceflow.js --ages 4 --minutes 3–4` (speed 1, fake TTS, in-page 4-year-old) | real speech timing, desktop and `--ios 1` (iPhone UA) | 6 runs × EN/VI | the asked prompt is cut **only** by the child's own right answer, never by a peekTap, leap or surprise line |
| `hs_browser_vp.js --ages 4 --vp iphone-landscape,ipad-portrait --speed 8` | the real page, autostart | 2 sessions | done, 16 rounds, 0 errors (only the expected AudioContext autostart warning) |

**Sim changes** (`tests/sim/`): `lib.js` now has a **reach latency** (the child decides on a friend it sees up; the finger lands U(reach) s later: typical 0.25–0.8 s; `slow3` **1.5–3 s**). New models: **`impatient`** (taps the first friend that pops, does not wait for the prompt) and **`hidden`** (knocks on hidden pots half the time). New probes: reach-gone (the friend ducked before the finger landed), rhythm ducks/min, % of play time with a friend down, warm-up liveliness. Prototypes (sim only): `--proto '{"targetStayAge":4}'`, `'{"warmGentle":1}'`, `'{"warmRhythm":1}'`. `hs_voicelog.js` was rewritten for the bakery: it finds the event that caused each line (from a `drainEvents` proxy), checks count runs, praise spacing and wording repeats, and offers `--variant norepeat`. `hs_voiceflow.js`: a peekaboo child (reach, knocks), `--ios 1`, cut attribution, `--variant leapfix`. Beat mode was removed from the browser sims, and the Ice Band headers and word lists were replaced.

## 1. Durations, stars, help (base, n = 100 per row)
| model | age | chapter s mean [p10–p90] | session min (p90) | chapters cut to < 4 rounds % | 3★ / 2★ / 1★ % | wrong / round | assist rounds % | hint rounds % | knocks / round |
|---|---|---|---|---|---|---|---|---|---|
| typical | 3 | 89 [79–99] | 6.2 (6.6) | 34 | 67 / 23 / 11 | 0.47 | 1.1 | 11 | 0 |
| typical | **4** | **86 [77–97]** | **6.0 (6.3)** | 65 | 74 / 21 / 5 | 0.32 | 0.2 | 5 | 0.05 |
| typical | 5 / 6 / 7 | 87 / 87 / 82 | 6.0 / 6.1 / 5.7 (≤ 6.3) | 34–66 | 75–85 / 13–20 / 2–6 | 0.17–0.32 | 0 | 2–5 | 0.04–0.07 |
| slow3 (taps 1.5–3 s late) | 3 / 4 | 99 / 99 [81–119] | 6.8 (**7.5** / 7.4) | 100 | 60 / 55 | 0.63 / 0.67 | 5.5 / 6.2 | 22 / 23 | 0 / 0.36 |
| impatient | 3–7 | 69–77 | 4.9–5.4 (≤ 5.7) | 0–14 | 45–55 | 0.71–1.09 | 0.1–7.2 | 16–22 | ≤ 0.05 |
| hidden-pot tapper | 3–7 | 83–89 | 5.8–6.1 (≤ 6.5) | 40–83 | 64–83 | 0.19–0.52 | ≤ 1.2 | 2–13 | 0 (age 3) / 1.1–2.1 |
| tapper (random) | 3–7 | 87–91 | 6.0–6.3 (≤ 6.8) | 62–99 | **12–21** / 33–70 / 15–46 | 0.66–1.83 | 61–84 | 90–92 | 0.24–0.57 |
| spammer (6 presses/s) | 3–7 | 64–81 | 4.5–5.6 (≤ 6.0) | 0–12 | 15–**37** / 11–29 / 34–74 | 1.2–4.3 | 37–59 | 53–80 | 0.55–1.41 |
| bot0.8 / perfect | 3–7 | 49–70 / 65–81 | 3.5–5.6 | 0–28 | 58–74 / 100 | ≤ 0.58 / 0 | 0 | ≤ 9 / 0 | ≤ 0.06 |
| absent | 3–7 | rounds wait; idle nudges at 12 → 18 → 27 → 30 s; nothing breaks | | | | | | | |

All targets are met. A typical child at age 4 plays 60–100 s per chapter. Session p90 is ≤ 7.5 min for every model (max 7.5, slow3). There is no stuck round, and every model finishes, including the random tapper and the spammer. The random tapper earns mostly 2★, because the assist caps a round at 2★: 3★ in only 12–21 % of rounds, so it is not over-rewarded.

## 2. Peekaboo rhythm and the reach (base)
| model | age | rhythm ducks / min | play time with a friend down % | rounds 2–4 with no duck % | warm-up ducks / min | steps where the asked friend was down % (mean s, max s) | ducked before the finger landed % (asked friend %) |
|---|---|---|---|---|---|---|---|
| typical | 3 | **0** | **0** | **100** | 0 | 0 | 0 |
| typical | 4 | 9.5 | 31 | 4 | **0** | 7.5 (0.11, 4.6) | 1.0 (0.4) |
| typical | 5 / 6 / 7 | 14.7 / ≈ 16 / ≈ 18 | 44–50 | 0 | 0 | 7–12 (≤ 0.16, ≤ 6.8) | ≤ 1 |
| **slow3** | **4** | 13.5 | 41 | 0 | 0 | **42.7 (0.98, 10.8)** | **9.9 (8.1)** |
| hidden | 4 / 5 | 11.2 / 17.8 | 27 / 39 | 3 / 0 | 0 | 13 / 18 (≤ 0.2, 6.1) | 1.2 / 1.9 |
| impatient | 4 | 7.0 | 30 | 22 | 0 | 1.7 | 0.6 (0) |

## Findings
**P1-1: at age 4 (the default) a slow child keeps waiting for the asked friend, and it ducks just as the finger arrives.** Over a long step (slow3 rounds take ≈ 40 s), the asked friend's up time (`upTime 5 + askHold 2`) runs out again and again. Results: 43 % of steps with a wait (max 10.8 s per step), and in 8 % of the taps on the asked friend it was already gone when the finger landed (the tap turns into a knock). `askHold 4` barely helps (wait steps 43 → 34 %, asked reach-gone 8 → 7.6 %). What works is to let the asked friend never duck while its step is open at ages ≤ 4; the distractors keep playing peekaboo.

**P2-1: age 3 is completely static.** There are 0 ducks per minute. Peekaboo is seen only at the enter, the leap and the party, and even the wrong friend does not duck. A gentle rhythm in which only distractors duck makes the age-3 game *easier*, not harder: a hidden distractor cannot be tapped wrong, so its touch becomes a neutral knock.

**P2-2: the warm-up round (1 of 4 per chapter, ≈ 25 % of play) is static at every age** (0 ducks/min). It is fine to keep the asked friend up there, but letting the distractor peek makes the round readable as "peekaboo" from the first moment.

**P2-3: the leap line queues behind the right line on iOS.** `main.js` says `t('leap')` "only when nothing is speaking". But a `right` line that interrupts leaves `PB.Voice` idle for the 90 ms iOS kick (50 ms on desktop), and the leap comes 0.08 s after the right answer. With `--ios 1`, 13 of 15 leaps requested a line: 5–6 were spoken after the praise ("Peekaboo! The red cookie!" … "Whee!"), 6 were dropped from the full queue and 2 were cut. The prompt is never cut by it, but Pudi talks even more. With the `leapfix` emulation (skip the leap line when a right line was requested in the last 2.5 s or the synth has a pending line), 0 leap lines are spoken, the prompt cuts stay right-only, and talk time is unchanged.

**P2-4: the wording-repeat rule is broken.** The rule is "no line repeats one of its last 3 wordings". Lines built by I18N functions (prompts `p.*`, `right*`, `wrong*`, `p.next`) have no history: 40–70 % of them reuse a recent wording (e.g. `right` 14–17/22, `p.shapes` 5–7/10). In `T()`, keys with ≤ 3 wordings (or a small `{child}`-filtered pool) can never pass the 3-deep history, so after 6 tries `T()` picks at random: `songShort` repeats in 3–5 of 15 lines, `leap` in 2–8 of ≈ 45, and the VI `great` line "Bé thông minh quá!" was said back-to-back once. With the `--variant norepeat` emulation (history inside `I18N.t`, window min(3, n − 1)), the `wrong`, `leap`, `songShort` and `great` repeats go to 0 and `right` EN drops from 16/22 to 9/22. The remaining repeats come from 2–3-wording pools.

**P3-1: Pudi is talking 68–72 % of play time** (voiceflow, age 4). The next prompt starts 1.0–1.25 s (p90 2.0–2.6 s) after the ask, because it queues behind the right line. Suggestion: when another step follows, use a short right line (the name only: "The red cookie!") and keep the full one for the last step.

**P3-2: the spammer gets 3★ in 37–42 % of rounds at age 3** (3 friends, nobody hides, the first judged press is often right). This is harmless (no fail state) and is noted only.

**P3-3: keep `chapterTimeLimit 70`.** At 70 s, 65 % of age-4 chapters end after 3 rounds. At 80 s the age-4 chapter is 97 s [90–106] and slow3's session p90 is **8.2–8.6 min** (over 8).

**P3-4: docs.** MECHANICS §5 says `peekUp 0.36`, but CONFIG has `peekUp: 0.5`. The game's `CLAUDE.md` still describes "Pudi's Ice Band".

**Voice checks that passed**: 0 broken / EN-in-VI / undiacritized VI lines in 20 runs (≈ 3 700 lines). The prompt is never cut by peekTap / leap / surprise lines. 0 lines on peekUp / peekDown / land / ring. The count run "One, two, three … chips!" / "Một, hai, ba …" was present for **81/81** right answers on chip cookies with n ≥ 2. Praise came once per round (min gap 8.7 s of game time; 0 rounds with 2 praises at speed 1). The peekTap line was said at most 1 in 4: 0/44 at speed 6, where the wall-clock guard keeps Pudi busy, and 1/3 at speed 1. Note: at speed > 1 `speaking()` is always false, so leap / peekTap counts there are not device-realistic; use `hs_voiceflow.js` for those.

## Recommended changes (exact) and evidence
Combined run `--config` (#2) `--proto '{"targetStayAge":4,"warmGentle":1}'` (#1 + #3), n = 60, tag `gentle`. "Base" is the same seeds, n = 100.

| # | file | key / logic | old → new |
|---|---|---|---|
| 1 (P1) | `game/js/world.js` | `CONFIG.peek.targetStayAge` (new) + in `_canDuck`: `if (this._isTarget(c) && this.age <= Pk.targetStayAge) return false;` | none → **4** |
| 2 (P2) | `game/js/world.js` | `CONFIG.peek.upTime[3]` (needs #1, so the asked friend never ducks at 3) | `Infinity` → **6.0** |
| 3 (P2) | `game/js/world.js` | `CONFIG.peek.warmGentle` (new): `_rhythmOn` drops `this.round > 0`; `_canDuck` returns false for the target when `this.round === 0` | none → **true** |
| 4 (P2) | `game/js/main.js` `case 'leap'` | say `t('leap')` only if `!speaking()`, no right line in the last 2.5 s, and nothing pending (in practice: drop it) | — |
| 5 (P2) | `game/js/i18n.js` `I18N.t` (+ `main.js` `T()`) | per-key history of wording indexes, window `min(3, poolSize − 1)`; pick from the wordings not in it (no blind 6-try loop) | — |
| keep | `CONFIG.askHold` 2, `chapterTimeLimit` 70, `peek.upTime` 4–7 | evidence: hold4, cap80 above | unchanged |

| model | age | metric | base | with #1–#3 |
|---|---|---|---|---|
| slow3 | 4 | steps with a wait % (max s) | 42.7 (10.8) | **0.1 (0.1)** |
| slow3 | 4 | asked friend gone as the finger landed % | 8.1 | **0** |
| slow3 | 4 | 3★ % / wrong per round / hint rounds % / assist % | 55 / 0.67 / 23 / 6.2 | **65 / 0.49 / 14 / 4.1** |
| slow3 | 4 | session p90 min | 7.4 | 7.1 |
| slow3 | 3 | 3★ % / wrong / hint rounds % | 60 / 0.63 / 22 | **77 / 0.32 / 11** |
| typical | 3 | ducks / min · down % · 3★ % · wrong | 0 · 0 · 67 · 0.47 | **4.4 · 17 · 73 · 0.32** |
| typical | 4 | ducks / min · down % · wait steps % | 9.5 · 31 · 7.5 | 8.8 · 29 · **0.3** |
| typical | 3 / 4 / 5 | warm-up ducks / min | 0 / 0 / 0 | **1.8 / 2.5 / 3.7** |
| typical | 4 | chapter s · session p90 | 86 [77–97] · 6.3 | 86 [77–96] · 6.3 |
| tapper | 3 / 4 | 3★ % | 15 / 12 | 15 / 12 (not easier) |
| hidden | 4 | wait steps % (max s) | 13.0 (6.1) | 0.3 (0.1) |
| typical / hidden | 5 | (unchanged above 4) wait steps % | 7.3 / 18.1 | 7.7 / 16.9 |

## Playing it as a 4-year-old
The pop → "boo!" → duck rhythm reads well at age 4. About 9 ducks a minute with one friend down at a time is lively but calm (only 4 % of rounds 2–4 have no duck at all). The 2 s `askHold` covers Pudi's prompt. For a typical child it almost never ducks the asked friend at the wrong moment (0.4 % of taps). The weak spots are the edges of the audience:
- the slow or young child at the default age 4 (P1-1, fix #1);
- the 3-year-old, who never sees peekaboo during play (fix #2);
- the warm-up round, a still picture at every age (fix #3).

With #1–#3 every round has peekaboo. Only distractors hide at ages ≤ 4 (which also makes wrong taps rarer), and nothing gets slower. Voice: fix the iOS leap line (#4) and the wording repeats (#5), and consider shorter right lines (P3-1), because Pudi talks about 70 % of the time.
