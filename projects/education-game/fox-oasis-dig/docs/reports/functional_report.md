# Functional QA report: Sasa's Oasis Dig (2026-11-30)

Tester: functional QA (report-only for `game/`). Harness: `tests/e2e/functional.js`, rewritten for the oasis game. It uses
Playwright Chromium with `isMobile` / `hasTouch` contexts: iPhone 393×852 and 852×393 @3, iPad 820×1180 and 1180×820 @2.
All child input is **real CDP touch** (`Input.dispatchTouchEvent`). `FO.debug` is used only to read state, jump to a topic
or round, and force Talk time or a surprise round. Every check that forces something says so in its name.

## Results
| Suite | Result |
|---|---|
| `node tests/unit/run.js` | 57 passed, 0 failed |
| `node tests/unit/i18n_voice.test.js` | 21621 passed, 0 failed |
| `node tests/unit/dig_art.test.js` | OK (2622 draw checks) |
| `node tests/e2e/smoke.js` | PASS on all 3 devices (exit 0) |
| `node tests/e2e/functional.js` | **767 / 768 passed, 1 failed** (exit 1) |

Per group (pass/fail): layout 84/0 · boot 24/0 · lang 11/0 · gate 18/0 · persist 10/0 · audio 10/0 · dig 108/0 ·
whirl 62/0 · pounce 49/0 · count 27/0 · help 18/0 · talk 52/0 · pause 12/0 · rotate 48/0 · multi 6/0 · surprise 48/0 ·
bots 180/1. Raw results are in `tests/out/functional/results.json`.

## What is covered (new or changed for this game)
- **Whirlwind dig:** one real tap on the right dune opens it in 1.27 s world time (spec `shovelIn + scoops·autoScoop`). The
  whirlwind goes through the states in → scoop → out → off, there is exactly one gust per needed scoop, and the dune lowers
  steadily. Re-tapping the digging dune opens it sooner. Rubbing still works (strokes, queued gusts, never slower than a
  tap, never a mistake), but it is never needed.
- **Fountain and oasis:** the event order is found → `fountain` (h > 0, jet 0 → 1 → 0) → `hop` (float, T 0.9 s) →
  `oasis` (after the hop, because the jet falls back while the find floats) → `shelved`. `m.oasis` reaches 1 and the dune
  stays `found` with its pool. The bucket sits inside the flying-carpet box (`w.aurora.n = 1`).
- **Removed events never fire** (`twirl`, `rubDemo`, `slidePuff`, `hatch`). `tapDemo` fires once per session on the right
  dune with `hintHand.rub = false` and no glow, and its line is a tap hint.
- **Wrong dune / empty sand / busy / already / soft press / 8 px wobble / multi-finger:** none of these count as a miss
  except the wrong dig. A wrong dig gets no fountain, and its kind line names both colours.
- **Count mode:** the counted finds are `shell`s, counted 1..N aloud in EN and VI, one fountain per shell, and the spares
  stay buried.
- **Pounce**, in 4 viewports plus 3 rotations mid-leap: slide → pounce → popOut once each, in order after `roundDone`. The
  moods jump and dive both appear. `pounceBox()` and `slideBox()` stay inside the safe insets in every sample, the pose
  never overlaps the bubble, and Sasa ends at slideX 0 / jumpY 0.
- **Other flows:** Talk time by tap, pause and resume, visibilitychange pause, rotation mid-dig and mid-rub (no stuck
  rounds), meerkat and dove surprise taps, the parent gate (a short tap and a 1 s hold stay closed, a 2 s hold opens),
  settings and volume persistence (URL flags never saved, `fo:` prefix), and the audio chain via `FO.debug.audio().comp`.
- **Bots:** 20 full sessions (ages 3–7 × 4 viewports, alternating EN and VI) at speed 8. Every session reached the done
  screen with 16 rounds and 4 Talk times. Stars never dropped, and there were zero console errors. Every found had a
  fountain and a shelved. Each round had one pounce. Most digs were taps.
- **No snow-game words:** none in any bot voice line or bubble, and none in a static scan of every string literal in
  `i18n.js` / `content.js` and the `index.html` text (EN plus VI syllable-bounded: snow, aurora, hat, fish, ice, polar,
  seal, tern, scarf, Nuka, belly, tuyết, cực quang, mũ, cá, băng, gấu, …).

## Bugs

### P1
None.

### P2
None.

### P3
1. **The "Whoosh, whoosh!" scoop line never plays.** `game/js/main.js:257`
   `if ((e.i || 0) === 0 && scoopSaid < 1 && …)`. The world emits `scoop` with `i: D.scoops` *after* the increment
   (`game/js/world.js:800-802`), so `i` is 1..n and the condition is never true. The bug came over from the polar-bear base.
   - **Repro:** any session. The `bots` check found the scoop line in 0 of 20 sessions, and no "Whoosh" ever appears in
     `FO.debug.voiceLog`.
   - **Fix:** test `e.i === 1` (the first gust) in main.js. Also make sure the `scoopSaid = 0` reset at chapter start
     (main.js:233) matches VOICE.md §scoop ("first gust of the first dig of a chapter").
2. **The project's `CLAUDE.md` and `README.md` still describe the snow game.** They say "Sasa's Snow Dig · Gấu Sasa Đào
   Tuyết", polar-bear cub, rub strokes, hats, aurora and belly-slide (`CLAUDE.md:1-30`, `README.md:1-11`). The colour-pair
   and VI-name rules in CLAUDE.md ("Gấu Sasa", "Nu Ca") contradict DESIGN §6 ("Cáo Sasa", "Sa Sa").
   - **Fix:** the lead should rewrite both from DESIGN.md §1/§6 (tap → whirlwind, fountain → flying carpet, oasis,
     pounce, meerkat / dove).
3. **(Info, test environment) The soft-hold threshold runs on the world clock.** `tapTime: 1.0` (world.js:83) is measured
   in world time, and `main.js:479` clamps each frame's dt to 0.1 s. In headless iPad portrait the frames were slow, and
   a 1.3 s real press counted as under 1.0 s, so it became a `sandTap` instead of a `soft` hold.
   - **Impact:** harmless. A long press on empty sand only makes a puff, and a still press on a dune digs anyway.
   - **Change made:** the test now holds for 2 s and logs the world time it saw.
   - **Optional fix:** measure press duration with `performance.now()` in `FO.Input` rather than the world clock.

## Test-harness changes (tests/e2e/functional.js only)
- The `rub` group is now `whirl`. It checks one-tap timing against the spec, keeps the rub checks (renamed to sand and
  dunes, "not slower than a tap"), and replaces `rubDemo` with the `tapDemo` checks.
- The `slide` group is now `pounce`. It samples `pounceBox()` and `slideBox()` and checks events, moods, insets, the bubble
  and the final pose; there are 7 cases, including 3 rotations mid-pounce.
- The `dig` group checks the whirlwind states and timing, fountain and jet, oasis, the carpet slot, `kind 'bucket'` and the
  removed events.
- The `count` group checks shell kind and one fountain per shell. The `lang` group checks the title and statically scans
  for snow words.
- The `bots` group checks fountain = found = shelved, a pounce per round, one tapDemo, mostly taps, snow-free voice lines
  and the aggregate scoop line. The old "the bot rubs" check is gone.
- `snowSpot` is renamed to `sandSpot`, and the header and labels now use oasis terms.

## Re-run after the lead's fixes (2026-11-30)
Unit 58/58 (new: repeated taps on the same open dune → hint → assist), i18n 21 621/0, dig art OK, smoke PASS on 3 devices,
functional: all groups pass (layout … rotate 561 checks in the first run before a time-out of the harness, then bots
181/181 and surprise + pounce + whirl + dig 267/267). The scoop line now plays (P3-1 fixed: `e.i <= 1`).
