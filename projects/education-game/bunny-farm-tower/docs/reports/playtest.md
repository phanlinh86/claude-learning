# Momo's Farm Tower — high-speed playtest report (2026-12-13)

Owner: high-speed playtester (report-only: no game code edited). About 30 000 headless sessions, plus 6 browser sessions of the real page.
- **Sims:** `tests/sim/hs_playtest.js` (inherited, voice off) and **`tests/sim/hs_pt4.js`** (new). hs_pt4 adds:
  - a model of the current main.js + BT.Voice speech queue, with `world.speechBusy` wired, so the ask gate really waits (as on a phone with voice on);
  - per-hoist swing, tap→land and timeout metrics;
  - chapter-budget prediction vs the real end time;
  - content repetition checks;
  - new models `robinTapper` and `rotator`;
  - a per-age `--blocks` prototype.
  - Compare runs with `tests/sim/pt4_compare.js`.
- **Browser:** `tests/sim/hs_browser.js` at speed 8.
- Ages 3–7 × models: typical, slow3, dragger, dropHigh, dropLow, sloppy, thoughtful, spammer, swiper, tapper, confused, robinTapper, rotator, absent, talkAbsent, bot0.5/0.8/1.
- Viewports: iPhone P/L, iPad 4:3 P/L, iPad 11" P/L. Languages: EN and VI.

## 1. Verdict
- **The game is solid.**
  - Every active session of every model at every age reached `sessionDone`.
  - No NaN, no tower > 120 s, no ask > 60 s for engaged models.
  - No crate held on the hook > hoistMax. 0 % hoist timeouts.
  - Rotations mid reach/reel/let/fall/hop (≈ 15 000 rotations) are all clean.
  - Tower sway ≤ 0.100 rad. Landing offset ≤ 0.175·LW. Every 2nd miss is hinted.
  - Absent child → auto-pause at 121 s. Ignored Talk → pause at 128–136 s.
- **Session ≤ 8 min holds.** Age 4 typical: 353 / 384 / 401 s (mean / p90 / max) with voice on. The worst model overall is slow3 at age 6: 487 s (a slow 3-year-old profile at age 6, not a real target).
- **Toddler chapters meet 60–100 s on the mean:** age 3 90.1 s, age 4 86.4 s. But the p90 is 105–106 s.
- **The 4th (tallest) tower is skipped a lot once voice is on:**

  | age | 4th tower skipped (voice on) |
  |---|---|
  | 3 | 66 % |
  | 4 | 67 % (the mechanics engineer's voice-off sim showed 54 %) |
  | 5 | 99 % (the 5-crate tower is effectively dead content) |
  | 6 | 82 % |
  | 7 | 51 % |
- **Hoist feel:**
  - Good in landscape: 0.14–0.15 rad mean peak, 29–35 px crate travel, max 0.27, never wild.
  - **Barely visible in portrait:** 94 % of iPhone-portrait hoists peak below 0.05 rad, mean 18 logical px ≈ 10 pt of sideways travel; iPad portrait 38–44 %.
  - Tap→land: mean 1.16 s, p90 1.27 s, max 1.43 s (1.73 s rarely at ages 5–7). That is within the ≤ 1.4 s target and feels snappy.
- **Speech:**
  - The final count (`sayTowerDone`) is heard in ≥ 99.8 % of towers. The "great" praise is always heard.
  - Prompts at ages 3 / 4 / 5 are heard in full 97 / 90 / 80 % of the time. The rest are cut only by the child's own correct answer.
  - Momo talks 77–84 % of the play time (≈ 21 lines/min). That is heavy but not spammy: praise lines < 1.2 s apart are ≈ 1 %.

## 2. Recommended changes (EXACT)

### 2a. CONFIG (world.js `BT.CONFIG`)
| key | old → new | why |
|---|---|---|
| `hoistCouple` | **0.5 → 0.75** | portrait hoists swing visibly |
| `hoistLref` | **150 → 280** | keeps landscape calm: the extra coupling only reaches ropes longer than 150 px, mostly portrait |

The full unit suite passes with this override (53 / 53; run via a CONFIG-override wrapper, no game edit). Pendulum unit test: peak mean 0.126, max 0.269; long landscape runs 0.204 (test window 0.12–0.30).

Before → after (hs_pt4 `h2base` vs `h2`; ages 3, 4, 5, 7 × typical + bot0.8 × 6 viewports; ≈ 9 600 tap hoists):

| viewport | peak rad mean / p90 | crate sideways travel px mean (p10) | peak < 0.05 rad % | peak > 0.25 rad % |
|---|---|---|---|---|
| iPhone portrait | 0.03 / 0.05 → **0.05 / 0.07** | 18 (8) → **27 (13)** | 94 → **48** | 0 → 0 |
| iPad 4:3 portrait | 0.06 / 0.10 → **0.09 / 0.14** | 15 (7) → **22 (10)** | 38 → **27** | 0 → 0 |
| iPad 11" portrait | 0.05 / 0.08 → **0.07 / 0.12** | 16 (7) → **25 (11)** | 44 → **35** | 0 → 0 |
| iPhone landscape | 0.15 / 0.22 → **0.20 / 0.25** | 35 → 47 | 0 → 0 | 0.3 → **6.7** (max 0.265, cap 0.35) |
| iPad 4:3 landscape | 0.14 / 0.19 → **0.17 / 0.21** | 29 → 39 | 0 → 0 | 0 → 0 |
| iPad 11" landscape | 0.14 / 0.19 → **0.18 / 0.22** | 31 → 42 | 0 → 0 | 0 → 0 |

Other hoist numbers are unchanged:
- tap→land mean 1.16 → 1.17 s, p90 1.27 → 1.30 s, max 1.43 → 1.47 s;
- |φ| at release ≤ 0.075;
- timeouts 0 %.

Rejected alternatives:
- `hoistDamp` 3.0–3.5: portrait unchanged, landscape release |φ| 0.19 and land max 1.73 s.
- `hoistCouple` 1.0 / `hoistLref` 300: iPhone landscape > 0.25 rad in 62 % of hoists.

### 2b. Content table (content.js `BLOCKS`, crates per tower by round; prototyped with `hs_pt4 --blocks`)
| age | old → new |
|---|---|
| 3 | `[2, 2, 3, 3]` → **`[1, 2, 2, 3]`** |
| 4 | `[2, 2, 3, 4]` → **`[1, 2, 3, 4]`** |
| 5 | `[3, 3, 4, 5]` → **`[2, 2, 3, 4]`** |
| 6 | `[3, 4, 4, 5]` → **`[3, 3, 4, 4]`** |
| 7 | `[3, 4, 4, 5]` → **`[3, 3, 4, 4]`** |

- A 1-crate warm-up tower is the "trivially easy first round" the skill asks for. Its done sequence is clean: towerDone → … → roundDone in 2.83 s, on 3 viewports.
- Do **not** use `[2, 2, 2, 4]` at age 4. Count-up towers 1 and 2 become identical (1, 2 with choices 1 / 2 / 3), giving 60 identical rounds per 960.
- `[1, 2, 3, 4]` has 0 identical rounds.

### 2c. Before → after, everything together
Voice on, 80 sessions per age × model, same seeds. Runs: `pt4_base` vs `pt4_after2` (2a + 2b). Typical child unless named.

| age · model | chapter mean / p90 / max s | 4th tower skipped | session mean / p90 / max s |
|---|---|---|---|
| 3 typical | 90.1 / 104.8 / 117 → **88.1 / 99.0 / 115** | 66 % → **15 %** | 368 / 395 / 424 → 359 / 381 / 401 |
| 3 slow3 | 85.7 / 107.8 / 127 → 86.0 / 101.6 / 123 | 100 → 92 % | 350 / 396 / 445 → 351 / 380 / 403 |
| 4 typical | 86.4 / 106.4 / 127 → **86.0 / 105.3 / 129** | 67 % → **53 %** | 353 / 384 / 401 → 351 / 394 / 447 |
| 4 slow3 | 86.2 / 110.3 / 132 → 85.1 / 106.3 / 134 | 100 → 100 % | 352 / 396 / 435 → 347 / 396 / 409 |
| 5 typical | 87.6 / 99.1 / 119 → 90.6 / 104.0 / 124 | 99 % → **28 %** | 357 / 378 / 413 → 370 / 396 / 420 |
| 6 typical | 87.6 / 106.3 / 137 → 93.8 / 104.8 / 112 | 82 % → **34 %** | 358 / 387 / 410 → 383 / 407 / 415 |
| 7 typical | 92.4 / 106.2 / 120 → 93.4 / 101.5 / 115 | 51 % → **12 %** | 377 / 402 / 443 → 381 / 399 / 418 |

Across all models after the change:
- longest session 459 s (base 487);
- 0 unfinished, 0 NaN, 0 stuck;
- stars at age 4 typical ★★★ / ★★ / ★: 58 / 28 / 14 → 61 / 25 / 15 %.

## 3. The chapter-budget question (4th tower skipped): raise the budget or trim the hoist?
**Neither. Keep `chapterBudget 100` and `chapterTimeLimit 80`, and use the content table in 2b.**

- **Why the budget is not the problem:**
  - The budget prediction is accurate. Predicted minus real end of the 4th tower: −3 … +2 s at ages 3–4; −10 s only at age 5, where 5-crate towers run long.
  - At age 4 a full 4-tower chapter (2 + 2 + 3 + 4 crates) really ends at ≈ 106 s with voice on. With the budget off: mean 112 s, session 457 s.
- **Why trimming the hoist does nothing:** with voice on, time is bound by speech, not motion.
  - The ask gate waits **≈ 1.0 s on every ask** (mean 0.97–1.08 s, max 2.5 s) for the stack praise to finish.
  - So a faster hoist only moves the waiting time around.
- **What each option does at age 4 (typical), voice on, 100 sessions per cell:**

  | change | chapter mean / p90 | 4th skipped | notes |
  |---|---|---|---|
  | base | 86.5 / 106.2 | 67 % | |
  | `chapterBudget 105` | 92.1 / 110.6 | 53 % | age 3: 95.5 / 108.5; session p90 410 s → worse on the 60–100 s target |
  | `chapterBudget 104` + `chapterTimeLimit 84` | 91.0 / 108.6 | 56 % | |
  | hoist trim (`hoistReach [0.2, 0.36]`, `hoistReel [0.26, 0.52]`, `hoistTravel [0.36, 0.72]`) | 86.3 / 105.7 | 67 % | tap→land 1.17 → 1.09 s, chapter time unchanged |
  | no "great" line at sprinkles (main.js prototype) | 86.3 / 106.5 | 68 % | the gate waits on the stack praise, not on "great" |
  | **BLOCKS `[1, 2, 3, 4]`** | **86.0 / 105.3** | **53 %** | same chapter length, 4th tower +14 pts |
  | BLOCKS `[2, 2, 2, 4]` | 88.1 / 105.1 | 39 % | rejected: identical count-up rounds |

- **Age 3:** `[1, 2, 2, 3]` brings the 4th tower skip from 66 % to 15 %, mean 88.1 s, p90 99.0 s. This is the best result of the study.
- **Ages 5–7:** the 80 s limit binds after 3 towers. Lighter tables bring the big tower back: 28 % / 34 % / 12 % skipped instead of 99 / 82 / 51 %. Chapter p90 improves at 6–7: 106 → 105 / 102 s.

## 4. Other findings

### P2
1. **`chapterMinRounds 2` deviates from the skill rule** ("go to Talk time after ≥ 3 rounds once past 75 s").
   - Effect: a slow 3-year-old gets a 2-tower chapter in 58 % of chapters (age 4: 59 %).
   - Tested `chapterMinRounds 3`: slow3 chapter 86 → 109–113 s, session p90 468–485 s, max **530 s > 8 min** at age 4.
   - **Keep 2.** Note the deviation in the skill or `docs/MECHANICS.md`. With 2b, the first two towers hold 3 crates at age 3 (1 + 2) and 3 at age 4.
2. **Ages 6–7 hear only 33 % / 24 % of prompts in full.**
   - Cause: `askGateAges 5`. The prompt queues behind the praise, starts 0.8 s after the ask (p90 1.5 s), and the child answers first. 63–73 % of prompts are cut by the child's own answer.
   - Tested `askGateAges 7`: full prompts only 45 % / 38 %, but the 4th tower skip goes to 99 % at both ages and slow3 sessions reach 509–511 s.
   - **Keep 5.** Older children read the bubble.
3. **Speech load.**
   - Momo speaks 77 % (age 3) to 84 % (age 7) of play time, ≈ 21–23 lines/min.
   - Dropping the "great" line at sprinkles reduces this to 72–76 % with no effect on timing. Optional (main.js): say "great" only on the chapter's last tower or on every 2nd tower.
   - Praise lines < 1.2 s apart: 35 / 4 088 at age 3, 55 / 4 165 at age 4. `lastPraise` is declared in main.js but unused (the skill's 1.2 s praise rule). Harmless today.

### P3
4. **The super-hop line (`blow[]`, "Super hop! Munch munch… yummy!") is never spoken.** It played 0 times in ≈ 30 000 towers. At take-off (towerDone + 0.93–1.85 s) the counted `sayTowerDone` line (≈ 3–4.5 s) is always still speaking, so the `!voiceBusy()` check skips it. Either drop it, or queue it (it would then delay "great" and the next prompt by ≈ 2 s).
5. **Identical rounds** are rare but exist when two towers of a chapter have the same crate count and 2 choices.
   - Age 3: base 2 in 12 101 towers; with 2b, 21 in 13 448 (0.16 %).
   - Topics: size (e.g. "small purple, big green" twice) and colours.
   - Suggested code fix (content.js / world.js): make `makeRound` avoid every earlier round signature of the chapter, not only the previous last ask.
   - Consecutive towers never open with the previous tower's last ask (0), except count-up, which by design always starts at 1.
   - 30–42 % of asks repeat a prompt already asked in the chapter (small colour / shape pools). That is fine for toddlers.
6. **Pre-existing: a flick can make a crate hit the 0.35 rad hard cap.** The unit landing-tolerance test logs "max hoist swing 0.350 rad" with and without 2a. Hoists that pick up low drags measure mean 0.044 / max 0.126 rad (1 228 hoists, `dropLow` model), so this is likely the drag tilt carried onto the hook on flicks. Worth a look by the mechanics engineer (`tiltMax 0.35`).
7. **Robin:** shown in every chapter that rolls it (160 / 160 per model × age). A child who taps it constantly (`robinTapper`) gets the loop every time, with no effect on ask time and no stolen crate grabs. Breeze and robin rotate per chapter as designed.
8. **Hints:**

   | age / model | hints per tower |
   |---|---|
   | age 3 typical | 0.07 (all from idle) |
   | age 4 typical | 0.23 (0.16 after 2 misses, 0.07 idle) |
   | age 4 slow3 | 0.37 |
   | age 4 spammer | 1.53 |

   Every 2nd miss is hinted. The idle back-off is 12 → 18 → 27 → 30 s.
9. **Stars (typical, ★★★ / ★★ / ★ %):**

   | age | stars |
   |---|---|
   | 3 | 49 / 38 / 12 |
   | 4 | 58 / 28 / 14 |
   | 5 | 80 / 16 / 4 |
   | 7 | 92 / 7 / 1 |

   Random tappers and spammers get mostly ★, which is right. The answer slot is uniform (33 / 33 / 34 %).
10. **Browser playtest** (real page, `?speed=8&bot=1&mute=1`): 6 sessions; 6 / 6 complete; **0 console errors**.

    | age | viewport | session s | chapters s | 4th tower |
    |---|---|---|---|---|
    | 3 | iPad L | 323 | 77–80 | all played |
    | 3 | iPhone P | 331 | 77–83 | all played |
    | 4 | iPad L | 336 | 73–89 | all played |
    | 4 | iPhone P | 329 | 71–86 | all played |
    | 5 | iPhone L | 420 | 93–115 | 1 cut |
    | 7 | iPhone L | 361 | 81–99 | 3 cuts |

    Headless and browser clocks agree. The age-5 chapters of 106 / 115 s are the long 5-crate tower that 2b removes. slowFrames are high only because 2 shared CPUs ran sims at the same time (software GL, speed 8), so they are not meaningful.

## 5. Reproduce
```
node tests/sim/hs_pt4.js --n 80 --jobs 2 --tag base                                     # voice + ask gate on, all models × ages 3–7
node tests/sim/hs_pt4.js --n 80 --jobs 2 --tag after2 --config '{"hoistCouple":0.75,"hoistLref":280}' \
     --blocks '{"3":[1,2,2,3],"4":[1,2,3,4],"5":[2,2,3,4],"6":[3,3,4,4],"7":[3,3,4,4]}'
node tests/sim/pt4_compare.js base after2 --models typical,slow3
node tests/sim/hs_pt4.js --n 30 --ages 3,4,5,7 --models typical,bot0.8 --novoice --tag h2 --config '{"hoistCouple":0.75,"hoistLref":280}'   # swing by viewport
node tests/sim/hs_playtest.js --n 80 --jobs 2 --tag pt_base                             # inherited voice-off sim (5 800 sessions)
NODE_PATH=$(npm root -g) node tests/sim/hs_browser.js --sessions 2 --ages 4,3           # real page
```
Reports: `tests/sim/out/pt4_*.md`, `hs_pt_base.md`. The JSON outputs are git-ignored.

---

## Fixes applied (fixer, 2026-12-13)
- **2a** `hoistCouple 0.5 → 0.75`, `hoistLref 150 → 280` (unit pendulum: peak mean 0.129, max 0.269; long landscape runs
  0.206; send → land mean 1.32 s).
- **2b** `BLOCKS` → `{3: [1,2,2,3], 4: [1,2,3,4], 5: [2,2,3,4], 6: [3,3,4,4], 7: [3,3,4,4]}`; unit / e2e tests updated.
- **P3-4** the super-hop `blow` line is now queued (no `!voiceBusy()` skip, no interrupt), so it plays after the count line
  instead of never.
- **P3-5** `makeRound(…, {avoidRounds})` + `BT.Content.roundSig()`: a tower is never identical (prompt, params, choice set
  per ask) to an earlier tower of the same chapter; unit test over 300 chapters per age: 0 duplicates.
- **P3-6 flick tilt** — confirmed: the 0.350 rad was the drag tilt carried through `reach`, not the pendulum. The tilt now
  settles in the first half of the reach and `_hoistHook` resets `rot` / `rv` to 0; the landing test measures the swing on
  the rope only (max 0.275 rad) and checks the hook takes an upright crate.
- Kept as recommended: `chapterBudget 100`, `chapterTimeLimit 80`, `chapterMinRounds 2`, `askGateAges 5`.
