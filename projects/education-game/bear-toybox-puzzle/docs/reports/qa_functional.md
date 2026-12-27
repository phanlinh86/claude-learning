# Functional QA — Lulu's Toy Box Puzzle (2026-12-27)

Report only: nothing under `game/` was edited. Updated test files: `tests/e2e/functional.js`, `tests/e2e/smoke.js` (header
comment only), `tests/e2e/qa_touch.js` (old theme names).

## Verdict
**No P1 or P2 game bugs found.** Every functional check passes on all 4 devices, and all 10 full bot sessions (ages 3–7 × EN/VI)
reach the done screen. No cloud-theme words turn up anywhere I scanned: DOM text, `document.title`, meta tags, the manifest, speech
bubbles, or the voice log of a full session in both languages. The only game findings are 3 small P3s. The first runs had 3
failures, all caused by the tests themselves, not the game (fixed, see the end of this report).

## Pass / fail per device (final runs)
| device | tests | pass | fail |
|---|---|---|---|
| iPhone portrait 393×852 @3 (core + extra) | 32 | 32 | 0 |
| iPhone landscape 852×393 @3 (core) | 15 | 15 | 0 |
| iPad portrait 820×1180 @2 (core + extra) | 32 | 32 | 0 |
| iPad landscape 1180×820 @2 (core) | 15 | 15 | 0 |
| bot sessions (ages 3–7 × EN + VI, spread over the 4 devices) | 10 | 10 | 0 |
| **total** | **104** | **104** | **0** |

Bot sessions (speed 8, the machine was shared with the visual-QA and playtest runs):
| run | device | topics | rounds | placed | wrong | near | hints | assists | talks |
|---|---|---|---|---|---|---|---|---|---|
| age 3 en | iPhone P | colors/shapes/size/animals | 16 | 32 | 9 | 0 | 3 | 0 | 4 |
| age 3 vi | iPad P | colors/shapes/size/animals | 16 | 32 | 8 | 0 | 4 | 1 | 4 |
| age 4 en | iPad L | colors/shapes/count/animals | 16 | 40 | 8 | 2 | 2 | 0 | 4 |
| age 4 vi | iPhone L | colors/shapes/count/animals | 16 | 40 | 9 | 1 | 3 | 0 | 4 |
| age 5 en | iPad P | shapes/count/letters/animals | 15 | 45 | 14 | 2 | 3 | 0 | 4 |
| age 5 vi | iPhone P | shapes/count/letters/animals | 15 | 45 | 15 | 1 | 5 | 0 | 4 |
| age 6 en | iPhone L | lower/initial/add/count | 14 | 44 | 13 | 3 | 5 | 0 | 4 |
| age 6 vi | iPad L | lower/initial/add/count | 14 | 46 | 16 | 6 | 4 | 0 | 4 |
| age 7 en | iPhone P | initial/add/sub/oddeven | 16 | 52 | 13 | 1 | 3 | 0 | 4 |
| age 7 vi | iPad P | initial/add/sub/oddeven | 16 | 52 | 11 | 5 | 4 | 0 | 4 |

## What is covered (all REAL CDP touch input in isMobile/hasTouch contexts)
- Boot with zero console errors, page errors or 404s, and the title (`boot_title`; every test also fails on any console/page error).
- Switching EN↔VI: the logo becomes "Gấu Lulu / Ghép Tranh Đồ Chơi" with no "Trúc", the prompt bubble and voice are Vietnamese, and
  English comes back afterwards (`language_switch`). New test `vi_no_english`: in VI, no visible English text is left on the title,
  settings, the round HUD and bubble, pause, or Talk time.
- Parent gate: a short tap and `touchscreen.tap` do not open settings, a 1.2 s hold does not open them, a 2.3 s hold does.
- Settings persistence: age, language, name and volume survive a reload. URL flags (`age`, `lang`) apply but are never saved, even
  when a setting is changed while they are active. Storage key `tb:settings`.
- Drags: correct → `placed`; wrong → `wrong`, then it flies home and lands standing (`peg:wrong` + `hayPuff:land`); near miss →
  magnet, and the 2nd drop snaps; off the board → `home`; a high drop 85 px above the slot still snaps; letting go over the HUD
  goes home and does not pause the game; a second finger is ignored.
- A quick tap is never a mistake: `tapPiece`, a wobble of 0.21–0.25 rad, no hop, the name is spoken, misses stay 0. A long press
  is neither a tap nor a miss.
- **New `chest_enter_and_stand`** (DESIGN §D.3):
  - exactly one `wave` per chest, one `piecePop` per piece, one `pieceLand` per piece, then `parked`, then `ask`;
  - pieces leave the chest farthest first;
  - the lid opens with a springy overshoot (max lid 1.23–1.30) and is fully shut after `parked`;
  - the chest never moves (`ox` stays 0);
  - pieces fly above the chest mouth and spin (|rot| > 1 rad);
  - at the first ask no piece is still in the chest or in the air;
  - standing geometry checks out (centre = base + L·(sin θ, −cos θ), base on the rug line);
  - a pickup puffs rug fuzz.
- **New `press_while_popping`**: pressing a piece in flight gives `soft:early` and no pickup. Grabbing the asked piece while it
  still wobbles right at the ask works and places it.
- Rotation:
  - `rotate_mid_drag`: the drag cancels cleanly, everything stays on screen, and a drag in the new orientation works.
  - **New `rotate_mid_enter`** (age 4, 2 pieces) and **`rotate_mid_enter_age7`** (age 7 round 3, 5 pieces, 1↔2 chests): rotated
    with 1–4 pieces in flight and 1–4 still inside the chest, while a finger was down. Right after the rotation nothing is in the
    air or in the chest, and the lids are shut. Each piece lands exactly once. The rows sit on the new layout's tray rows. The ask
    follows `parked`. A drag in the new orientation places, and the geometry is OK after rotating back. Passes on all 4 devices,
    including landscape → portrait, where the rotation ADDS a second chest row.
- Count chapter (`count_topic`): a round that asks for ≥ 3 buttons; `count` events 1..n in order; the voice and `TB.debug.voiceLog`
  hold "One, two, three buttons!".
- Talk time answered by tap (counted, marked right, the game resumes). Pause/resume (the world clock stops, the prompt is repeated).
  `visibilitychange` pauses and drops a held piece, and fingers work after resume.
- Hints:
  - **new `hint_after_two_misses`**: no hint after 1 wrong drop; after 2, a hint on the asked piece (glow + hand) and a spoken hint;
  - `soft_taps_hint_assist`: soft taps lead to a hint, then an assist flies the piece in.
- Tapping Lulu or the speech bubble repeats the prompt and has no side effects.
- Surprises: tapping the wind-up mouse gives `chickTap`, and a hippo bubble tap gives `bubblePop`. The hippo is peeking and on
  screen, and neither tap counts as a miss.
- Audio chain: `TB.debug.audio()` has compressor (threshold ≤ −12, ratio ≥ 2), user gain 1.6, master 1. Volume − in the pause menu
  → 70 %, the user gain follows (×1.6), the setting is saved and restored after a reload.
- Round end (`round_done_board_out`, rewritten for the chest):
  - `placed` → `roundDone` → `alive` → `ooh` → `boardOut`;
  - the chest lid opens (lid > 0.6), closes (`trainOut`) and the chest hops (`hop` > 1 px), with no sideways move;
  - `plant` adds a new parade toy, then the next round runs `round` → `wave` → `parked`.
- `url_age_shown`: `?age=2/4.5/9` → plays and shows 3/5/7.
- Old-theme scans (`old_words_dom`, `old_words_meta`, every bot session):
  - EN words: cloud(s)/cloudy, bamboo, panda, whale, lamb, raindrop, balloon, rain/rainy, rainbow, Mumu, plus the older
    farm/garden words.
  - VI words: mây, tre, măng, gấu trúc, cá voi, cừu, giọt mưa, mưa, khinh khí cầu, cầu vồng, mầm, bóng bay.
  - VI matching uses Unicode-aware word boundaries, so "tree" and "trẻ" do not count as hits.
  - Scanned: DOM text and aria labels on title, round, pause and settings in both languages; `document.title`; `<title>`;
    apple-mobile-web-app-title; meta description; the manifest; every speech bubble; the whole `TB.debug.voiceLog` and every
    `Voice.say` of 10 full sessions (5 EN + 5 VI). No hits.

## Bugs (game) — ranked
### P1 — none
### P2 — none
### P3
1. **Accessibility labels stay English in Vietnamese mode** (screen readers only; nothing a child sees).
   - Device: any.
   - Repro: `?lang=vi` → title screen → inspect the aria labels.
   - Expected: Vietnamese labels.
   - Actual:
     - canvas `#game` aria-label "Lulu's Toy Box Puzzle";
     - `.lang-switch` group "Language";
     - `#btnParents` "Parents: hold to open settings";
     - `#btnPause` "Pause";
     - `.vol-row` "Volume", `#btnVolDown` "Quieter", `#btnVolUp` "Louder";
     - `#btnMic` "Answer by talking".
   - Where: hard-coded in `game/index.html` lines 21, 31, 39, 43, 93–96, 110. `game/js/ui.js:29` updates only `#btnPlay`. The
     i18n keys already exist (`ui.title`, `ui.quieter`, `ui.louder`, `ui.volume`, `ui.mic`, `ui.holdForParents`, `ui.language`).
   - Fix: set these in `TB.UI.applyLang`.
2. **Wording "shadow" vs the toy-tray "hole"** (DESIGN §D.2: the empty slot is "the cut-out HOLE in the wooden tray").
   - Where: `game/js/i18n.js`, `ui.tagline` / `ui.subtitle` "Catch a piece from the toy box, fit it in its shadow…" (l. 238–239),
     `ui.tapHint` (l. 271) and the VI "cái bóng" (l. 408–409, 441 and a few prompt lines).
   - Not wrong, but "Catch a piece" reads like the old balloon theme. Suggestion: "Take a piece from the toy box and fit it into its
     hole…" / "…đặt vào đúng chỗ trống / lỗ của nó".
   - Your call (a design choice, not a defect).
3. **Old project notes**: the project `CLAUDE.md` (outside `game/`) still describes "Lulu's Cloud Puzzle · Gấu Trúc Lulu Ghép
   Tranh Mây": the panda, cloud land, moods sunny → rain → rainbow, bamboo, the balloon tug and the `old_words` notes. Not shipped
   with the game; worth rewriting for §D so future agents are not misled.

## Test-side notes (no game bug)
- First run, iPhone portrait: 3 failures, all caused by the tests on a loaded 2-CPU machine (load average up to 17), now fixed:
  - `quick_tap` saw a wobble of 0.114 rad. The sampler was reset after a `waitForFunction` that resolved late, after the wobble
    peak. It now records only while the piece stands, and measures 0.21–0.25 rad.
  - `count_topic` mixed count events of an earlier round with the same piece id (`p0`) and waited a fixed time. It is now scoped
    to the drag and polls; it also plays on until an ask wants ≥ 3 buttons, so the run is a real count.
  - `rotate_mid_enter_age7` read the geometry 400 ms after `setViewportSize`, before the debounced resize had run
    (`W` was still 1561). Added `waitRelayout()` and `waitOutcome()`. A probe confirmed the game re-lays correctly within 400 ms
    on an idle machine.
- `tests/e2e/smoke.js` timed out (500 s) during a heavy-load period, inside its speed-8 bot session. That is runner time, not a
  game hang: the same bot sessions finish in `functional.js` (338–646 s each).
- Untranslated aria labels are reported by `vi_no_english` as a NOTE (P3 #1), not a failure.

## Changes to the tests
- `functional.js`:
  - OLD_EN / OLD_VI scans extended with the cloud-theme words (Unicode-aware boundaries; "horse"/"ngựa" dropped, because the
    rocking horse is part of the new toy room).
  - The drive-in tests are replaced: `train_in_and_stand` / `press_while_driving` / `rotate_mid_drive` →
    `chest_enter_and_stand` / `press_while_popping` / `rotate_mid_enter` + `rotate_mid_enter_age7`.
  - `round_done_board_out` now checks the lid opening and closing and the hop instead of a train driving off.
  - New tests: `hint_after_two_misses`, `vi_no_english`.
  - The count check looks for "buttons", in order, in the voice log.
  - The logo checks expect "Toy Box Puzzle" / "Gấu Lulu · Ghép Tranh Đồ Chơi".
  - Bot checks: one `wave` per chest (`wave ≥ round`) and `piecePop == pieceLand`.
  - `BOT_RUNS=3en,4vi` env to run a subset of the bot sessions.
  - `waitRelayout` / `waitOutcome` helpers make the suite tolerate a loaded machine.
- `qa_touch.js`: `wobble_grab_breezy` → `wobble_grab_noon`; raindrop → button; "Tranh Mây"/"Cloud Puzzle" → the new logo.
- `smoke.js`: header comment only.

## Command lines run
```
cd projects/education-game/bear-toybox-puzzle
timeout 500 node tests/e2e/smoke.js                                   # timed out under load (see notes)
ONLY=iphone-portrait TESTS=<groups> timeout 1500 node tests/e2e/functional.js   # iPhone portrait in 4 groups, then:
ONLY=iphone-portrait  timeout 1500 node tests/e2e/functional.js       # final full run: 32/32
ONLY=iphone-landscape timeout 1500 node tests/e2e/functional.js       # 14/14 (+ rotate_mid_enter_age7 separately: 1/1)
ONLY=ipad-portrait    timeout 1500 node tests/e2e/functional.js       # 31/31 (+ rotate_mid_enter_age7: 1/1)
ONLY=ipad-landscape   timeout 1500 node tests/e2e/functional.js       # 14/14 (+ rotate_mid_enter_age7: 1/1)
BOT_ONLY=1 BOT_RUNS=3en,4vi,5en          timeout 2400 node tests/e2e/functional.js   # 3/3
BOT_ONLY=1 BOT_RUNS=6vi,7en,3vi          timeout 2400 node tests/e2e/functional.js   # 3/3
BOT_ONLY=1 BOT_RUNS=4en,5vi,6en,7vi BOT_PAR=4 timeout 2400 node tests/e2e/functional.js   # 4/4
```
Screenshots and results: `tests/out/functional/`.
