# High-speed playtest: Popo's Star Pods (2026-12-10, report-only)

**Runs:** `playtest.js --n 6 --name full` ran 2,400 sessions (10 drivers × ages 3–7 × EN/VI × 4 viewports) in 650 s. `tune.js` ran 3 configs × 480 sessions. `pt_float.js` (new; input feel, compared with Bao's game on the same seeds) ran 800 sessions. A real browser ran `pt_speed_browser.js --speed 8` at age 4 (EN/VI, iPhone landscape and iPad portrait).

**Health:** all checks PASS. 2,400 of 2,400 sessions finished. There were 0 stuck rounds, 0 NaN values and 0 errors. Popo's keep-out zone and the tether swing were never violated (0 in 879k checks). The smallest pod was 114 px. In the browser, all 4 sessions finished (249–251 s of game time). The only console messages were the expected headless warning that audio could not start without a user tap.

**Age 4 (session / chapter in seconds, mean (p90)):**

| model | session | chapter | round | mismatches/round | rounds with a hint | 3★ |
|---|---|---|---|---|---|---|
| typical | 372 (391) | 93 (107) | 20.8 | 0.7 | 16 % | 89 % |
| careful | 395 (421) | 99 (115) | 25.2 | 1.0 | 29 % | 77 % |
| toddler | 380 (407) | 95 (107) | 21.7 | 1.3 | 36 % | 71 % |
| spammer | 267 (291) | 67 (82) | 14.3 | 3.3 | 73 % | 45 % |
| slow 3-year-old | 471 (508) | 118 (137) | 34.0 | 1.4 | 39 % | 67 % |

The longest typical session at any age was 471 s, so all sessions stay under 8 minutes. When nobody plays, the idle nudges back off as designed: 12 s, 30 s, then every 30 s. Stars only go up, and 1★ rounds are rare (≤ 0.4 %) except for the random tapper and the spammer (17–20 %).

**The float (0.46 s):** typical, careful, toddler and slow children never made a second tap while the first pod was still afloat (0 %). Their gap between the two turns was 1.0–1.7 s. The spammer tapped mid-float 82 % of the time, against 80 % in Bao's game, and the pod still opened and turned correctly. Sessions on the same seeds match Bao's within ±1 % (typical 4: 375 s against 375 s). **The float does not make the game slower or less responsive.**

**Verdict for a 4-year-old:** the pacing is good and help arrives when needed. The weak spot is the long tail: the p90 chapter is 107–115 s, above the 100 s toddler target.

**Optional CONFIG change** (re-simulated; `peekByAge 4: 2.6` was also tested and gave no gain):
- `chapterTimeLimit: 70` (was 75)
  - typical 4: chapter p90 107 → 102 s, session p90 398 → 381 s
  - toddler 4: chapter p90 109 → 101 s
  - careful 4: session p90 428 → 399 s
  - Stars and hints unchanged.
  - Cost: chapters cut to 3 rounds rise from 16 % to 29 %.

Everything else: keep as is.
