# High-speed playtest report — Bobo's Jungle Rocket (2026-12-01)

Report-only for game code (no file in `game/`, `tests/unit`, `tests/e2e` was changed). New / changed sims in `tests/sim/`:
`hs_pacing.js` (pacing + speech), `voice_sim.js` (the real `i18n.js` + `voice.js` on a fake clock and a fake synthesizer,
driven by a line-by-line port of main.js's speech policy), `hs_voice_browser.js` (the real page under Playwright's fake clock,
for parity), `voice_patch_namefirst.json` (an experiment), `lib.js` (+ child models `boboFan`, `idle40`).

## 1. Recommended changes (exact)

| # | where | change | why (numbers below) |
|---|---|---|---|
| **R1** | `world.js` CONFIG | **`aimTime: 0.45 → 1.3`** | "Three, two, one, go!" lasts ≈ 1.2 s and starts 0.24 s after the tap, but the rocket leaves after 0.45 s: today "go!" is heard **1.0 s after lift-off** (half way through the flight; 12–30 % of the time after the rocket has already **docked** for quick tappers). With 1.3 s the launch lands on "go!" (p50 +0.17 s EN / +0.21 s VI) for every model. |
| **R2** | `main.js`, `case 'right'` (before `speakRight(txt)`) | `if (BJ.Voice && BJ.Voice.currentTag && BJ.Voice.currentTag() === 'prompt') { promptSpeaking = null; pendingPrompt = null; promptUntil = 0; }` — the question the child just answered may be cut by the name line | A right tap **during** the question / `next` reminder (VI prompts are long; quick children, Bobo-pokers who re-trigger the question) leaves the prompt protected → the countdown queues behind it and goes stale. Countdown dropped: quick bot 0.8 age 4 **27.8 % → 6.6 %**, age 6 41 % → 11 %; boboFan 11–16 % → 4–6 %. |
| **R3** | `voice.js` | **`LIFTOFF_STALE_MS 1600 → 1000`** | With R1 a countdown that starts ≤ 1.0 s late still ends ≤ 0.9 s after lift-off; at 1.6 s it could end after the dock (0.6–1.6 % of flights for quick tappers with R1+R2). R3 makes "go!" after the dock **0.0 %** for every model at a cost of +2–3 points of dropped countdowns for quick tappers only (typical child: 0.0 %). |
| **R4** | `docs/VOICE.md` §2.1 / §3, `tests/e2e/functional.js`, bubble in `main.js` | Document the REAL order: **countdown first, then the name line** (spoken while the rocket flies to the named thing). Make the bubble follow the voice: on `Voice.onStart(display)` with `display === lastRightTxt` call `BJ.UI.say(display)` (today the bubble shows "Three, two, one, go!" while Bobo says "A red kite!"). | `sayLiftoff` inserts the countdown at the FRONT of the queue; the name line is never "current" yet at `aim` (same frame as `right`, kicked 50 / 90 ms later), so the countdown always goes first. Confirmed on the real page (§3). The functional check "the right line was spoken before the countdown" passes only because it finds the colour word in the **question** — it is vacuous. |
| R5 | tests to update if R1 / R3 land | `tests/unit/run.js` test name "right → aim (0.45 s; …)" (text only); `tests/unit/i18n_voice.test.js` `eq(VP.LIFTOFF_STALE_MS, 1600)` and the "stale: could not start within 1.6 s" case (use 1.0 s); MECHANICS §4 `aim 0.45 s`, §8 pacing table | — |
| R6 | content (mechanics engineer, P2) | Age-3 **animals** rounds: flight 2 shows the SAME two pictures swapped (horse + goat → goat + horse) in **100 %** of rounds; give each flight a new distractor | `content_repeat.js`: same target picture as the last flight: age 3 animals 100 %, letters (ages 5–6) 100 %, colours 33–47 %, count 27–33 %. For letters / colours the repeated target is the rule (fine); for age-3 animals the whole flight repeats. |

**Not recommended** (tested, no gain): `chapterTimeLimit 75 → 70` (typical chapters already end after 3 rounds; p90 unchanged ±1 s);
"name first, then countdown" (voice.js queues the countdown behind a waiting name line + `aimTime 2.2`, stale 2.5 s): countdown
dropped 16–23 % (long VI name lines, animal-home lines), right → next tap 5.9–6.0 s, "go!" at launch only 6–17 %. No change needed
to hints, assist, shortBudget, roundsPerLevel, idle timing, finale.

## 2. Key numbers — before (BASE) → after (R1 + R2 + R3), 150 sessions per model × age (6 300 per run)
Typical child = `typical` model; "quick bot" = `BJ.Bot` quick pace (the `?bot=1` bot). All runs: 5 viewports, EN / VI alternating,
fake synthesizer EN 0.07 s/char, VI 0.08 s/char at rate 0.9 (× 0.9 / rate; the countdown runs at 1.05), onstart latency 0.15 s.

| model | age | session min (p90) | chapter s mean (p90) | right → next tap s | last right → next question s | countdown dropped % | "go!" − launch s p50 | "go!" after dock % | name line spoken % | right taps during a prompt % |
|---|---|---|---|---|---|---|---|---|---|---|
| typical | 3 | 6.3 (6.6) → 6.4 (6.8) | 90.7 (101.3) → 92.8 (103.7) | 3.95 → 4.80 | 9.8 → 10.6 | 0.0 → 0.0 | 1.01 → 0.17 | 0.4 → 0.0 | 100 → 100 | 1.4 → 0.0 |
| **typical** | **4** | **6.2 (6.6) → 6.3 (6.7)** | **89.7 (101.1) → 90.8 (101.2)** | **4.16 → 5.00** | **10.1 → 10.9** | **0.1 → 0.0** | **1.01 → 0.17** | **0.8 → 0.0** | **99.9 → 100** | **3.0 → 0.0** |
| typical | 6 | 6.2 (6.5) → 6.3 (6.7) | 89.5 (98.0) → 91.3 (99.9) | 4.24 → 5.11 | 10.4 → 11.3 | 1.9 → 0.0 | 1.01 → 0.17 | 8.8 → 0.0 | 99.3 → 100 | 23.6 → 0.1 |
| quick bot 0.8 | 4 | 5.8 (6.0) → 6.1 (6.3) | 83.6 (90.0) → 87.6 (95.2) | 4.26 → 5.12 | 10.2 → 11.0 | 27.8 → 6.6 | 1.39 → 0.20 | 25.6 → 0.0 | 90.1 → 93.9 | 67.9 → 11.4 |
| quick bot 0.8 | 6 | 6.0 (6.1) → 6.1 (6.4) | 85.8 (92.9) → 87.9 (97.0) | 4.32 → 5.13 | 10.4 → 11.2 | 41.2 → 10.8 | 1.61 → 0.17 | 25.2 → 0.0 | 83.5 → 90.3 | 73.2 → 13.9 |
| bot 0.5 | 4 | 6.0 (6.2) → 6.1 (6.4) | 86.4 (93.6) → 88.4 (96.5) | 4.28 → 5.10 | 10.2 → 11.0 | 21.5 → 9.6 | 1.04 → 0.17 | 19.1 → 0.0 | 80.6 → 86.4 | 50.0 → 16.7 |
| bot 0.95 | 4 | 5.7 (5.9) → 6.0 (6.1) | 82.0 (87.6) → 86.7 (93.7) | 4.25 → 5.13 | 10.2 → 11.0 | 30.4 → 2.9 | 1.51 → 0.21 | 28.2 → 0.0 | 95.1 → 98.7 | 77.2 → 6.7 |
| boboFan | 4 | 6.4 (6.8) → 6.6 (7.1) | 93.1 (105.6) → 95.5 (108.7) | 4.17 → 5.01 | 10.1 → 10.9 | 13.6 → 4.6 | 1.04 → 0.17 | 11.5 → 0.0 | 98.1 → 99.2 | 32.7 → 3.5 |
| slow3 | 3 | 7.0 (7.6) → 7.0 (7.7) | 102.0 (121.5) → 102.0 (122.8) | 3.95 → 4.81 | 9.8 → 10.6 | 0 → 0 | 1.01 → 0.17 | 0 → 0 | 100 → 100 | 0.2 → 0.0 |
| spammer | 4 | 6.3 (6.7) → 5.9 (6.3) | 91.6 (101.5) → 85.5 (100.3) | 4.19 → 4.99 | 10.0 → 10.9 | 1.1 → 1.0 | 1.01 → 0.17 | 1.5 → 0.0 | 98.0 → 98.6 | 4.0 → 1.1 |
| tapper | 4 | 6.7 (7.0) → 6.8 (7.1) | 97.0 (106.2) → 98.5 (109.2) | 4.16 → 5.01 | 10.1 → 10.9 | 0.6 → 0.3 | 1.01 → 0.17 | 0.7 → 0.0 | 99.7 → 99.6 | 1.8 → 0.5 |
| idle40 | 4 | 6.5 (6.9) → 6.7 (7.1) | 94.4 (105.0) → 97.5 (109.1) | 4.17 → 5.02 | 10.1 → 10.9 | 0.2 → 0.0 | 1.01 → 0.17 | 0.8 → 0.0 | 100 → 100 | 3.1 → 0.1 |

Full tables (all ages 3–7, all models, EN / VI split): `node tests/sim/hs_pacing.js --n 150 --tag BASE` and
`node tests/sim/hs_pacing.js --n 150 --config '{"aimTime":1.3}' --exp cutPromptOnRight --stale 1000 --tag FINAL`
(→ `tests/sim/out/pace_*.md|json`, ≈ 12 min each on 2 cores).

**Safety re-check with R1** (`hs_playtest.js --n 60 --config '{"aimTime":1.3}'`, 1 600 sessions, typical / slow3 / tapper / spammer /
botT0.8 / bot0.5 / bot0.95, ages 3–7): 0 failed, 0 NaN, 0 stuck, 0 off screen, 0 docks > 2 px, 0 flights outside 1.2–2.4 s,
0 "2 misses without a hint", 0 rounds > 120 s (slow3 max 115.6 s).

## 3. Method
- **Sessions**: BASE 6 300 + FINAL 6 300 (+ 3 000 + 1 750 earlier baseline runs, + 5 × 720 experiment runs + 1 600 safety) —
  ages 3–7 × models `typical`, `slow3` (ages 3–7 when asked; 3–4 by default), `tapper` (random tapper), `spammer` (6 presses/s),
  `boboFan` (taps Bobo's rocket ≈ every 2.5 s in any phase + pokes instead of answering 30 %), `idle40` (once per chapter stops
  for 40 s right after the question), `bot0.5 / bot0.8 / bot0.95` (the real `BJ.Bot`, quick pace = `?bot=1`); viewports iPhone
  portrait / landscape, iPad landscape / portrait, wide 1600×720; EN / VI alternating; 1/30 s frames through `pointerDown/Up`.
- **Speech**: the REAL `i18n.js` + `voice.js` per session in a vm context with a fake clock (setTimeout / Date / performance on
  the world's clock) and a fake `speechSynthesis` (iPad UA → the 90 ms post-cancel kick). main.js's speech code (speakPrompt,
  speakGuarded, speakRight, canInterrupt, askAgain, every `case` of `onEvent` that speaks) is ported line by line
  (`voice_sim.js`). Lines are matched to `onstart` / promise results: dropped reason, wait, queue length.
- **Parity, real page**:
  - `hs_voice_browser.js` (real main.js + voice.js, speed 1 under Playwright's fake clock, drawing stubbed, quick bot 0.8,
    age 4): EN — countdown starts 0.27 s after aim (headless 0.42 / typical 0.24), "go!" 1.04 s after launch (headless 1.19),
    **name line after the countdown 20 / 20** at 1.62 s (headless 1.85), dropped 4.8 % (headless 11 %, n = 21); VI — dropped
    50 % (headless 45 %), countdown start 0.77 s (0.90), "go!" +1.57 s (1.69), name after the countdown 10 / 10 at 2.15 s (2.36).
    An earlier EN session: 14 / 14 name after countdown, start 0.24 s, go +1.01 s — identical to the headless typical numbers.
  - `hs_browser.js --speed 4` (real page, rendering on, quick bot 0.8): ages 4 / 6 × iPad landscape / iPhone portrait: sessions
    5.9–6.3 min, chapters 81–98 s, 16 rounds (4 per chapter), 28–30 lines / game min, 0 errors — headless quick bot 0.8: 5.8 / 6.0
    min, chapters 83.6 / 85.8 s, 4-round chapters 100 / 98 %, 30.4 / 30.0 lines/min.

## 4. Findings (BASE)
**Pacing — targets met.** Typical age 4: chapter 89.7 s mean (p50 87.8, p90 101.1; target 60–100), session 6.2 min (p90 6.6;
≤ 8), 0 stuck states, 0 rounds > 120 s for any model (max: slow3 85 s, idle40 57 s). Every model's session p90 ≤ 7.7 min at
ages 3–4 (slow3 at ages 5–7: 7.9–8.2 — a 3-year-old's pace on 7-year-old content, not a real case).
- **Flights per round** 2.00 (ages 3–4), 2.23–2.39 (5–7); isles 2.0 / 2.37 / 2.68 / 2.92.
- **From the question to the first possible tap: 0 s** — the isles are tappable the moment the question starts (24 / 24 checked);
  the round's isles rise 1.37–1.55 s before it.
- **Right tap → next possible tap**: 4.2 s mean (p10 3.3, p90 5.3) = aim 0.45 + flight 1.74 + collect ≈ 1.0 + rise ≈ 1.1 s —
  all motion; nothing to wait through. With R1 5.0 s (p10 4.1, p90 6.1): still well inside a 4-year-old's "show" span, and the
  countdown now makes the wait part of the game.
- **Last right → next round's question**: 10.1 s (p90 11.4) = aim + flight + collect + **finale 3.8 s** + cheer 0.4 + wipe + rise.
  The longest stretch without a tap, but it is the reward; ≈ 11 s with R1. (Untested lever if it ever feels long: `loopT`.)
- **Chapters are effectively 3 rounds**: only 8–26 % of a typical child's chapters reach round 4 (the 75 s limit); quick bots
  play 4. With R1: 1–8 %. The 4th dot on the HUD is rarely filled; the hardest (4th) round is rarely seen. Lowering the limit
  gains nothing; raising it breaks the 100 s target. Accept (or show 3 dots when the cut is certain — UI choice).
- **Hints** (typical): 0.22 / 0.09 / 0.07 / 0.05 / 0.03 per round at ages 3–7 (rounds with a hint 19 / 8 / 6 / 5 / 3 %); tapper
  1.1–1.6 per round (78–88 % of rounds, assist 62–84 %), spammer 0.55–1.1; 0 "2 misses without a hint". Sensible.
- **Stars** typical 3/2/1 %: age 3 53/29/19, age 4 67/25/8, age 5 71/23/6, age 6 74/21/5, age 7 77/19/3; bot0.95 88–92 % 3★;
  bot0.5 20–24 % 3★; tapper 9–19 % 3★ (never 0★, assist keeps rounds moving).
- **First chapter, default age 4** (colours, 2–3 isles, warm-up round 1 thing): 90 s, 3★ in 69 % of its rounds, hint in 8.5 %
  of its rounds (bot0.95: 90 % 3★). The child models have a constant skill, so they cannot show that colours are easier than
  later topics; content-wise the warm-up is the easiest round of the session.

**Speech.**
- **P1 — order and sync of the countdown.** The countdown always comes first (0.24 s after the tap) and the name line ("A red
  kite!") after it (1.59 s EN / 1.62 s VI after the tap), the opposite of VOICE §2.1's intent; the bubble shows the countdown
  text while the name is spoken; and "go!" is heard ≈ 1.0 s after the rocket left (typical), 1.4–1.7 s for quick tappers, after
  the dock in 25–30 % of quick-tapper flights. → R1, R3, R4.
- **P1 — countdown dropped for quick children.** 64–83 % of quick-bot right taps happen while a question / `next` line is still
  spoken (VI prompts are ≈ 1.5× longer); the protected prompt holds the countdown until it is stale: dropped 20–44 %; boboFan
  11–16 %; typical ages 6–7 2 % (VI 3.8–4.1 %). → R2.
- Name line spoken 100 % for typical children, 71–97 % for quick bots (a new prompt drops a waiting one). Prompts start
  ≤ 0.24 s after `ask` / `next` (p90 0.24 EN, 0.58–0.77 VI). Count lines: 99.4–100 % spoken.
- **Queue**: at most 3 lines waiting (typical), 4–5 (quick bots); a line enqueued behind ≥ 2 others: prompts ≤ 0.1 % (typical),
  ≤ 16 % (bot0.5). Bobo is talking **55–68 % (EN) / 69–84 % (VI)** of round time, 21–23 lines per minute (typical; quick bots
  30) — voice-first as intended, but VI is near saturation: keep new lines out of VI.
- 1st-tap-during-prompt numbers for typical VI ages 5–7 (15–45 %) partly reflect the model (it listens a fixed 2.6 s, VI prompts
  are longer); quick bots are the real stress case.

**Repetition.** Answer position uniform (m = 2: 48–54 / 46–52 %; m = 3: 31–36 % each); a round's isle homes reuse a home of the
previous round (< 48 px) for 10–13 % of isles; the first target equals the previous round's first target 0–0.8 %. Within a round,
see R6 (age-3 animals: the identical flight twice).

**Child models.** idle40: rounds wait (max 57 s), idle nudges at 12 / 30 s, no stuck state; chapters +5 s. boboFan: Bobo taps never
cost stars; repeated questions re-trigger the prompt (the main source of its dropped countdowns before R2). spammer: squish /
soft absorb the presses (≈ 22 squish + 44 soft per round), 0 stray rights. tapper: assist in 62–84 % of rounds, no stuck round.

## 5. Experiments (720 sessions each: typical / quick bot 0.8 / boboFan / spammer × ages 3, 4, 6)
| exp | change | typical 4: right→next s · chapter s (p90) | bot0.8 4: countdown dropped % · "go!"−launch p50 · after dock % | bot0.8 6: dropped % |
|---|---|---|---|---|
| x0 | — | 4.16 · 89.8 (101.4) | 27.8 · 1.40 · 26.6 | 40.6 |
| x1 | aimTime 1.3 | 5.00 · 89.9 (101.1) | 25.7 · 0.53 · 5.1 | 42.0 |
| x2 | x1 + R2 (cut the answered prompt) | 5.00 · 89.9 (101.1) | 2.9 · 0.21 · 0.9 | 7.1 |
| x3 | x2 + stale 1000 + chapterTimeLimit 70 | 5.01 · 89.2 (100.5) | 5.1 · 0.21 · 0.0 | 9.8 |
| x4 | name first (voice patch) + aimTime 2.2 + R2 + stale 2500 | 5.91 · 93.3 (103.1) | 20.3 · 0.82 · 8.8 | 17.6 |

`--exp cutPromptOnRight` = R2 in the port; `--stale N` patches `LIFTOFF_STALE_MS` in memory; `VOICE_PATCH=<json>` any voice.js
experiment; `--config` any CONFIG key; `--latency` the onstart latency (0.15 s default; iOS 0.1–0.3).

## 6. Caveats
- Speech durations are modelled (chars × s/char); real iOS voices vary ± 20 % and onstart latency 0.1–0.3 s. R1's 1.3 s is
  centred on the EN and VI countdown lengths (1.20 / 1.23 s + 0.24 s start); verify by ear on a device that the whoosh lands on
  "go!" / "bay!" — if Linh is slower, 1.4 s.
- The main.js speech port must be kept in step with main.js (it is a copy; comment at the top of `voice_sim.js`).
- Child models do not get harder content harder: star / hint numbers per topic are not difficulty measurements.
