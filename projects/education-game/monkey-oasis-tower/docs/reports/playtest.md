# Mimo's Oasis Tower — high-speed playtest (2026-12-17)

Report-only. No game code was changed. Sims live in `tests/sim/`. Raw tables are in `tests/sim/out/*.md` (the JSON files there are git-ignored).

| run | what | sessions |
|---|---|---|
| `hs_playtest.js --n 40 --tag pt5base` | all 16 child models × ages 3–7 (bots 0.5/0.8/1, typical, dragger, thoughtful, slow3, dropHigh, dropLow, sloppy, spammer, swiper, tapper, confused, talkAbsent, absent), 6 viewports, EN/VI | 2 900 |
| **new `hs_pt5.js --n 30 --tag base`** | the seesaw loop: every send split into its phases, off-tower and off-screen checks, dead presses, wrong answers per topic, repeats, Talk | 1 200 |
| `hs_pt4.js --n 16 --tag vbase` | voice model (`OT.Voice` queue + the ask gate), ages 3–6 | 192 |
| `hs_browser.js --sessions 2 --speed 8` | the real page in Chromium (iPad landscape + iPhone portrait), ages 3–7 | 10 |
| config re-sims `cfgA … cfgD` (hs_playtest, hs_pt5, hs_pt4 with `--config`) | the proposed changes, on the same seeds | 4 × 1 200 + 400 + 2 × 192 |

New tools: `tests/sim/hs_pt5.js` (seesaw-loop sim) and `tests/sim/pt5_compare.js` (puts `hs_<tag>.json` reports side by side).

## Verdict
The game meets every hard target. The chapter mean is 60–100 s at every age (typical child at age 3: 87.9 s; age 4: 87.4 s). Every engaged session ends within 8 min (the slowest model's longest session is 468 s). No ask is stuck, there is no NaN, and every seesaw send is ≤ 1.7 s (max 1.68 s over 39 000 sends; 0 of the 22 451 right tap-sends are over 1.7 s). No send lands off the tower, and no block on the seesaw ever leaves the screen. The real page logs no console errors.

The loop is fun and readable. It is limited by the show, not by the child. A spammer spends 75 % of its time watching, and 85–87 % of its presses do nothing. Its sessions are no shorter than a typical child's. The one real weak spot is the **chapter budget**. With voice, the 4th tower (the tallest and the climax) is cut in **70 % of typical age-4 chapters**. The small CONFIG change below cuts that to 58 % without making any session longer than 8 min.

## Findings

**R1. Seesaw send timing is on target and very consistent.**
- tap → land: mean 1.49–1.53 s, p50 1.50, p90 1.53–1.65, max 1.68 s. 0.0 % of sends are over 1.7 s (every age and model, 22 451 right tap-sends out of 39 036 sends).
- Phases: hop 0.35 s, coconut fall 0.35 s (`cocoFall` → `thunk`), launch → land 0.71–0.75 s.
- The wait before the block flies (tap → `launch`) is 0.78 s every time (max 0.80).
- The seesaw is busy for 13–16 % of a typical child's session (30–35 % for a spammer).
- Land → next ask inside a tower is 1.20–1.32 s. This is `nextDealDelay` 0.15 + `dealFallTime` 0.45 + the stagger, the bounce and the settle.

**R2. No send lands off the tower, and seesaw flights stay on screen.**
- 0 right blocks land more than `landWithin`·LW off (max landing offset 0.175·LW). 0 wrong bonks land more than 1 LW from the top.
- 0 blocks leave the screen while on the seesaw.
- Off-screen blocks happen only on the child's own high drags. The dropHigh model makes 100–285 per 30 sessions, the dragger 7–30, the typical child 1–6. The finger holds the block partly above y = 0 near the top inset. This is the child's input, not a game fault.
- The flying coconut leaves the screen in about half of all sends, and all of them are in portrait. This is the documented roll-off at the right edge (MECHANICS §12), so it is fine.

**R3. The coconut rolls over the tray blocks.**
- A coconut still visible (α > 0.3) passes over a dealt or resting block in about 10 % of sends at ages 3–5 and about 28 % at ages 6–7. Ages 6–7 have 4 choices in two tray rows, and row 2 sits over the pad end.
- The coconut is drawn behind the resting blocks and cannot be tapped, so this is cosmetic only (P3).
- It is not a CONFIG issue. The render/mechanics owner could fade it faster once it leaves the plank.

**R4. The spammer: the seesaw loop rate-limits it, which is good. It still gets something back.**
- 6 taps/s → 85–87 % dead presses (`locked` or nothing). main.js plays a `boop` for `locked` at most every 0.4 s.
- Ask open 10–13 % of the time; watching 73–75 %.
- Wrong answers 0.82 (age 3) to 1.40 per ask; ★ in 46–77 % of towers; hints 0.37–0.63 per ask; every 2nd miss gets a hint.
- Sessions take 272 s (age 3) to 376 s, which is as long as a typical child's. Spamming does not speed through the content, and every press that counts gives the full hop → coconut → launch show.
- Is the loop too slow for a spammer? No. Making it faster would only let random taps send more wrong blocks. Do not shorten `wrongLock`.

**R5. Waiting for the coconut does not bore the child.**
- The child waits 0.78 s from tap to launch, then watches 0.74 s of flight.
- With the prompt, the deal and the done sequence, a typical child watches 44–52 % of the round and has the ask open 33–41 %. That is fine at 3–5.
- At 6–7 (3–4 blocks per tower, fast answers) the share of watching is the highest. A small trim of the dead time is worthwhile (proposal P1): the hop, the coconut delay and the deal. Keep the coconut fall and the flight, because they are the show.

**R6. The 4th tower is often cut. This is the main tuning issue.**
- Headless: the typical child loses the 4th tower in 8 % (age 3), 39 % (age 4), 15 % (5), 51 % (6) and 28 % (7) of chapters. slow3 loses it in 85–100 %, and the tapper and the age-6–7 spammer in 79–100 %.
- **With voice and the ask gate** (hs_pt4): typical age 4 loses it in **70 %**, age 5 in 38 %, age 6 in 45 %.
- Chapter p90 is 101–112 s, because the 100 s `chapterBudget` covers only the building part. Talk adds about 6.5 s, and the budget's pace does not count the done sequences.
- The real page (bot, muted) agrees: age 6–7 chapters run 85–120 s, and 1 of 4 chapters is cut.

**R7. Variety is good.**
- No tower repeats inside a session (0 of 16 492 towers).
- The same answer block twice in a row: ≤ 4.9 % (age 4, colours and shapes with 2–3 choices). The same prompt with the same params twice in a row: ≤ 4.8 %.
- The answer slot is uniform: L/M/R between 28 and 38 % in every row.
- Wrong answers per topic are flat. For the typical child, age 4 is 0.32–0.38 per ask across colours / shapes / count / animals, and age 7 is 0.09–0.14 across initial / add / sub / odd-even. No topic is confusing in a way the game causes. These per-topic rates come from the child models, so a real-child test is needed to rank topic difficulty.
- Choices per ask: 2.0 at age 3, 2.8–2.9 at 4–5, 3.3 at 6–7. Fewer after misses: 2.5 for slow3, which is the errorless fade working.

**R8. Help, stars, Talk and idle all behave as intended.**
- Hints per ask: typical 0.02–0.11, slow3 0.10–0.20, tapper about 1.0 (soft-tap hints), spammer about 0.55.
- Typical ★★★ share: 46–51 % (age 3), 57–64 % (4), 70 % (5), 88 % (6), 93 % (7).
- Talk: 6.5 s for the typical child (p90 8 s), 0 % re-asked, right 61–97 %.
- talkAbsent auto-pauses at about 133 s; absent at about 121 s (the 5th idle).
- Tower sway ≤ 0.100 rad (cap 0.12).

**R9. Real page at ×8 speed.**
- 10/10 sessions reach done with **0 console or page errors**.
- Sessions take 289 s (age 3) to 442 s (age 7, iPhone portrait). The session ≤ 8 min rule holds.
- `slowFrames` are high (604–1265 of 917–2387 frames). That is headless software rendering at ×8 and says nothing about iPhone performance.

**R10 (doc, not code).** This folder's `CLAUDE.md` still describes "Mimo's Farm Tower … little bunny … barn hoist" and the bunny-farm play URL. The lead should update it to the oasis / seesaw.

## Proposed CONFIG changes (`OT.CONFIG` in `game/js/world.js`)
| key | now | proposed | why |
|---|---|---|---|
| `cocoDelay` | 0.04 | **0** | the coconut lets go as the block touches the pad; no dead beat (R5) |
| `hopTime` | [0.28, 0.36] | **[0.26, 0.32]** | the hop onto the pad almost always hit the 0.36 cap; 0.32 still reads as a hop (apex ≥ 60 px unchanged) |
| `nextDealDelay` | 0.15 | **0.05** | the next blocks start dropping as soon as the block lands |
| `dealFallTime` | 0.45 | **0.40** | slightly snappier drop-in (one bounce kept) |
| `chapterBudget` | 100 | **102** | gives the 4th tower back to more chapters (R6), using the time saved above |

Unit tests read `CFG.hopTime`, so the hop-T check follows the new range. The coconut-fall check (0.28–0.45 s) and `palmFall` are untouched. The layout does not change.

### Before → after (same seeds)
Seesaw (hs_pt5, 20 sessions per age × model, all ages):
| metric | before | after (cfgB = first 4 keys) |
|---|---|---|
| tap → land mean / p90 / max | 1.51–1.53 / 1.53–1.65 / 1.68 s | **1.42–1.46 / 1.47–1.58 / 1.62 s** |
| wait tap → launch | 0.78 s | **0.71 s** |
| land → next ask (inside a tower) | 1.21–1.32 s | **1.06–1.17 s** |
| sends > 1.7 s, off tower, seesaw off screen | 0 / 0 / 0 | 0 / 0 / 0 |
| coconut over tray blocks (typical, age 4 / 7) | 88 / 183 | 63 / 148 |

Chapters and sessions, headless (hs_playtest, 40 sessions per age × model). cfgD is all 5 keys.
| age · model | before: chapter mean / p90 · 4th cut % · session p90 / max | cfgB | **cfgD (proposed)** |
|---|---|---|---|
| 3 typical | 87.9 / 97.6 · 8 · 378 / 387 | 86.7 / 96.3 · 7 · 372 / 382 | **86.7 / 96.1 · 6 · 372 / 382** |
| 4 typical | 87.4 / 105.1 · 39 · 397 / 414 | 87.0 / 104.5 · 36 · 390 / 406 | **89.8 / 105.7 · 29 · 398 / 414** |
| 5 typical | 90.0 / 101.7 · 15 · 388 / 398 | 88.3 / 99.5 · 14 · 381 / 390 | **90.1 / 100.6 · 9 · 394 / 402** |
| 6 typical | 93.0 / 104.6 · 51 · 416 / 422 | 93.2 / 104.6 · 42 · 408 / 413 | **95.2 / 106.2 · 36 · 415 / 425** |
| 7 typical | 94.2 / 104.7 · 28 · 413 / 420 | 94.5 / 104.5 · 19 · 405 / 411 | **95.5 / 106.1 · 16 · 409 / 420** |
| 3 slow3 | 88.4 / 109.0 · 85 · 397 / 410 | 89.3 / 109.2 · 80 · 396 / 406 | **91.8 / 111.4 · 75 · 404 / 438** |
| 5 slow3 (longest sessions) | 90.1 / 111.1 · 100 · 401 / 468 | 90.5 / 111.1 · 100 · 408 / 463 | **92.3 / 111.8 · 100 · 418 / 463** |
| 4 spammer | 84.3 / 100.4 · 30 · 385 / 395 | 84.7 / 100.5 · 23 · 382 / 396 | **86.0 / 102.0 · 21 · 382 / 396** |
| 4 bot0.5 | 84.5 / 104.3 · 50 · 381 / 416 | 83.3 / 102.0 · 49 · 373 / 408 | **86.3 / 104.3 · 39 · 395 / 418** |

With voice and the ask gate (hs_pt4, 16 sessions per age × model): 4th tower cut %, before → cfgB → **cfgD**.
| age | typical | slow3 | spammer |
|---|---|---|---|
| 3 | 30 → 23 → **19** | 95 → 92 → **86** | 2 → 3 → **2** |
| 4 | 70 → 63 → **58** | 100 → 100 → **100** | 53 → 56 → **47** |
| 5 | 38 → 36 → **28** | 100 → 100 → **100** | 63 → 53 → **47** |
| 6 | 45 → 41 → **36** | 100 → 100 → **100** | 83 → 89 → **89** |

With voice, cfgD keeps the session max at ≤ 450 s (slow3 age 5; it was 452), and the typical chapter mean is 87.7–94.9 s.

### Rejected options (measured)
- **`chapterBudget` 104** (cfgC): typical age 4 cut falls to 24 %, but slow3 age 5 reaches a **491 s** session (> 8 min). Rejected.
- **Shorter flight** (`launchT` [0.50, 0.70], `launchApex` 30): launch → land only 0.74 → 0.72 s. The flight is set by the apex and the 1.5·LH drop point, not by the T range. It is not worth the less readable arc.
- **Shorter `wrongLock` or a faster loop for spammers**: it would only let random taps send more wrong blocks (R4).
- **`palmFall`** was not touched. It sets the palm's size and the layout matrix.

### Not CONFIG (for the owners)
- The slow3 model never sees the 4th tower at ages 4–7, and the tapper and the spammer barely do at 6–7. If that matters, `content.js BLOCKS` (ages 6–7 `[3, 3, 4, 4]`) is the lever, not CONFIG.
- R3: fade the coconut faster once it is off the plank in landscape (render/world).
- R10: refresh this game's `CLAUDE.md`.

## Applied (lead, 2026-12-17)
All five proposed changes are in `OT.CONFIG`: `cocoDelay 0`, `hopTime [0.26, 0.32]`, `nextDealDelay 0.05`,
`dealFallTime 0.40`, `chapterBudget 102`. Plus from visual QA: `hopTimeOver 0.38` (a hop over the tower) and
`cocoMinR 0.17` (a bigger coconut).
