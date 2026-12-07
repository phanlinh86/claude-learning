# Tobi's Chalk Dots — functional QA report (2026-12-07)

Tester: functional QA (report-only, no game code edited). Build under test: working tree of
`projects/education-game/hedgehog-chalk-dots/game/` (uncommitted, 2026-12-07).

## 1. What was run

| suite | result |
|---|---|
| `node tests/unit/run.js` | 27 / 27 pass (33 s) |
| `node tests/unit/i18n_voice.test.js` | 28 956 pass, 0 fail |
| `node tests/unit/pictures.test.js` | all pass |
| `node tests/e2e/smoke.js` | pass (all viewports, ages 3–7, 16 rounds / 4 talks per session) |
| `node tests/e2e/functional.js` | **602 / 602 pass** (≈ 20 min; it runs longer than 10 min, so run it on its own) |
| **new** `node tests/e2e/qa/run_all.js` | 148 checks: **P1 0 failed**, P2 4 failed (2 issues × 2 devices), P3 2 failed |

The new QA scripts live in `tests/e2e/qa/` (`lib.js`, `qa_input.js`, `qa_settings.js`, `qa_sessions.js`, `run_all.js`).
They use REAL touch only (CDP `Input.dispatchTouchEvent`) on isMobile / hasTouch contexts: iPhone 393×852 @3 and
852×393, iPad 820×1180 and 1180×820 @2. `TC.debug` is only read (where the right dot is, the phase) or used to jump to a
chapter topic. `run_all.js` exits 1 when any P1 check fails. It takes ≈ 8 min (`node tests/e2e/qa/run_all.js input`
runs one suite; `node tests/e2e/qa/qa_input.js 3 5` runs only some sections). Results go to `tests/out/qa/results.json`.

**Bottom line: nothing is broken.** No crash, no stuck state, no console error or warning, stars never go down, there is
no way to fail, every age 3–7 finishes a chapter by real touch, and a Vietnamese session runs end to end. What is left is
two P2 touch-forgiveness gaps a 3–4-year-old will hit, plus some pacing polish.

## 2. P1 — broken / stuck / can't progress / crash

**None found.** P1 checks that pass (each is in `run_all.js`):
- Hit radius: a tap at 92 % of the target's radius connects on every device. The target's tap radius is 38.9 CSS px on
  iPhone portrait, 42 on iPhone landscape and 87.6 on iPad landscape.
- A very fast swipe (2 move samples, 8 ms apart) from the pen to the target connects as a drawing.
- A drawing released on the empty board gives `dragCancel` and the live line retracts. It is not a mistake.
- A 2nd finger is ignored in both cases: a resting palm plus a finger tapping the target, and a drawing finger plus a
  finger tapping a decoy (no `wrong`, no star lost).
- Two quick count taps where the 2nd lands during the line animation: both connect.
- 25 random spam taps: still in a sane state, no errors. The assist then guides the chalk.
- Taps on the board and on Tobi during reveal and alive change nothing, and the round still ends.
- Tap Tobi → `pokeTobi` and the same prompt is spoken again. Taps on the HUD stars, HUD dots and bubble never reach the
  board. No live dot sits under the bubble or HUD.
- Pause works during a drawing. The background tab (`visibilitychange`) during a drawing → paused, the live line is gone,
  no miss, and Resume makes the round interactive again.
- Rotation (iPhone P→L, iPad L→P) during the reveal: the board stays inside the screen, there is no page scroll and the
  round ends. Rotation during a drawing: no live line and no miss, and the right dot connects by tap afterwards.
- Parent gate: 6 quick taps don't open it, a 1.5 s hold doesn't, a hold that slides off the gear doesn't, and a 2.3 s
  hold opens it. Done is reachable and returns to the title.
- Persistence across reload: age 3, vi, name "Mầm" and volume 0.4 all come back, and the settings sheet shows them.
  `?lang=en&age=6` applies for that session only and is not saved. Switching the language on the title → the game speaks
  that language.
- Audio chain: exactly one compressor (−18 dB / knee 12 / ratio 4 / 4 ms / 180 ms). User gain = 1.6 × volume. Pause −/+
  works (70 % → gain 1.12, clamps at 0 %). The volume survives a reload and the chain picks it up. A background tab
  suspends the audio, and coming back resumes it while the game stays paused.
- Every age 3–7 plays a full chapter by real touch at real speed (taps plus about every 3rd answer drawn from the pen),
  answers Talk time by tap, and taps the ladybug or pigeon when it shows up (ladybug tapped 4× at ages 4 and 7, pigeon at
  3, 5 and 6). The next chapter starts every time.
- Vietnamese session, iPhone landscape, 4 chapters by touch, Talk time answered right / wrong / right / wrong:
  - reaches the done screen; its title "Bé vẽ bao nhiêu là tranh! 50 ngôi sao!" matches the 50 stars on the HUD;
  - all 171 voice lines are `vi`, with no template junk and no English words;
  - Play again works.
- Talk time ignored: Tobi re-asks at 11.6 / 23.6 / 35.6 s, then auto-answers at 48 s with no star, and the next chapter
  becomes interactive.
- Absent child: idle nudges at 11 / 29 / 56 / 86 / 116 s and 4 hints, then auto-pause at 116.5 s. Resume, Pause → Home
  and Play again all work.
- No stretch longer than 12 s without meaningful input. Zero console errors in all suites.

## 3. P2 — confusing or unfair to a 4-year-old

### P2-1 A slow press on the RIGHT dot does nothing
- **Where:** iPhone 393×852 portrait and iPad 820×1180 portrait (all viewports, it is pure logic).
- **Repro:** start colours at age 4, round 3. Put a finger on the glowing target dot, keep it still for 1.5 s, lift.
  Script: `qa_input.js` section 3d.
- **Observed:** event `soft`, a "pat" sound only. No connect, no voice, no progress toward a hint.
- **Expected:** a connect. Three-year-olds and many four-year-olds press and hold rather than tap, and holding the right
  answer is not wrong.
- **Cause:** `game/js/world.js` `P.pointerUp`, line 555:
  `if (mv < this._tapMove() && this.time - p.t <= this.cfg.tapTime) return this.tap(p.x, p.y);`.
  With `tapTime` 1.0 s, a longer still press falls through to `_soft(…, 'hold')`.
- **Fix:** a still press on a live dot should count as a tap however long it was held. Before the `_soft` call add:
  `if (mv < this._tapMove() && this.phase === 'draw' && this._asked) { var d = this._dotAt(p.x, p.y); if (d && (d.state === 'active' || d.state === 'decoy')) return this.tap(p.x, p.y); }`.
  Alternatively, raise `tapTime` to about 3 s. The parent gate is a separate DOM button, so neither change affects it.
  Add a unit test: press 1.5 s on the target → `connect`.

### P2-2 A drawing that starts away from the pen dot and ends on nothing gets no help at all
- **Where:** iPhone portrait and iPad portrait.
- **Repro:** in a pick round, draw 3 short strokes on the empty board that don't start at the glowing pen dot. Also try
  drawing backwards, from the target dot to the pen dot. Script: `qa_input.js` sections 3c and 3b2.
- **Observed:** 3 × `soft` (a quiet pat), no voice line and no hint. These presses also don't count toward the 2-miss hint
  or the assist, so a child who keeps "drawing" from the wrong place just gets pats until the 12 s idle nudge. Drawing
  backwards (target → pen) is also a silent `soft`.
- **Expected:** a drawing that ends off the dots should be treated like `dragCancel`. That means counting it toward the
  hint and having Tobi say once per round "Start at the glowing chalk dot!" (or a similar line). It should still not be a
  mistake.
- **Cause:** `game/js/world.js` `P.pointerUp`, line 558, `this._soft(p.x, p.y, 'drag')`. `_soft` (line 562) never calls
  `_noProgress()`. In `game/js/main.js` line 365, `case 'soft'` only plays `pat`.
- **Fix:**
  1. In `pointerUp`, when `kind === 'drag'` and `phase === 'draw' && this._asked`, call `this._touch(); this._noProgress();`.
  2. Emit `{type:'soft', kind:'drag'}` as now, and in main.js speak a new key `startAtPen` (EN "Start at the glowing
     dot!" / VI "Bắt đầu từ chấm phấn sáng nhé!") once per round, using the same `dragCancelSaid` flag.
  3. Optional, generous: a sweep that STARTS within `dotHitR` of the target and ENDS within `penGrabR` of the pen is the
     same line drawn backwards. Resolve it as `this.tap(target)`.

(The 1-sample flick that jumps past the target, the stroke from off the pen that ends ON the target, and a curvy
drawing that passes 38+ board px from a decoy all behave well. A drawing straight through a decoy's centre is `wrong`,
which is by design because the decoy's visible disc is 34 px.)

## 4. P3 — polish

### P3-1 Chapters are short with a competent young child (target 60–100 s)
These are world seconds of play before Talk time, all mistake-free, with about 0.9 s of thinking before each answer and
voice muted:

| age | device | topic | play time |
|---|---|---|---|
| 3 | iPhone portrait | colours | **40 s** |
| 4 | iPad landscape | colours | **49–51 s** |
| 5 | iPhone landscape | shapes | 58 s |
| 6 | iPad portrait | lower | 62–63 s |
| 7 | iPhone portrait | initial | 59 s |

The Vietnamese ×3 session gave 51–61 s per chapter. With the real voice, each ask adds about 1–2 s of listening, so
ages 5–7 land near 60–70 s, but ages 3–4 stay well under 60 s. Age 3 colours has only 2–3 connects per picture, and its
4 rounds take 8–10 s each.
- **Fix:** in `TC.CONFIG` (`world.js`), give ages 3–4 a 5th round, or use the top of the dot band (4 / 5 dots) from
  round 1 onward. `chapterTimeLimit` already caps the slow children, so the long tail would not grow. Check again with
  `tests/sim/hs_playtest.js --models perfect,typical --ages 3,4`.

### P3-2 About 6.3 s with no meaningful input after each picture
- **What:** from the last connect, through close → reveal → alive → roundDone → wipe → dots pop in, to the next ask, is
  5.9–6.6 s (world time) on every age. Chapter intros are 3.1 s.
- **Why it matters:** taps in that time only reach Tobi (no line) or the surprise. It is a celebration, so it is fine, but
  over 16 pictures it is about 100 s of watching per session, and an impatient 4-year-old taps the board meanwhile with no
  response.
- **Fix:**
  1. Let a board tap during `alive` give a sparkle or "boop" on the picture. It is pure feedback with no game effect.
     Add it in `P.tap` when `phase === 'alive'`, emitting a `picTap` event.
  2. And/or trim `aliveTime` from 2.4 to 2.0 s and `enterTail` from 0.35 to 0.25 s.

### P3-3 Drawing backwards (target → pen) is silent
See P2-2, fix item 3.

### P3-4 A second finger on Pause during a drawing is ignored
- **What:** the 2nd touch lands on the button while finger 1 owns the canvas, so Pause only works with its own tap.
- **Verdict:** harmless and arguably right. Noted only.

### P3-5 The name sanitiser keeps the letters inside a stripped tag
- **What:** typing `Mầm<b>` saves "Mầmb", and Tobi then says "bé Mầmb".
- **Fix:** in `game/js/ui.js` `bindSettings` (`inpName` input handler), strip whole tags
  (`.replace(/<[^>]*>?/g, '')`), or keep only letters, spaces and `-'`. A parent would hardly type this, so it is low
  priority.

### P3-6 `tests/out/` is not git-ignored
- **What:** `tests/out/functional/results.json` and `tests/out/qa/*.json` would be committed by `git add` of the folder.
- **Fix:** add a `tests/out/` line to a `.gitignore` inside the game folder.

### P3-7 `node tests/e2e/functional.js` takes about 20 min
- **What:** the full test command in CLAUDE.md runs over a 10-minute tool timeout.
- **Fix:** document `node tests/e2e/functional.js <groups>`, or split `layout` and `bots` into a "long" group.

## 5. Not covered / limits
- These are real touch events in Chromium with mobile emulation, not Safari/WebKit. iOS-only behaviours are not exercised:
  - `pointercancel` from system gestures;
  - `audioSession`;
  - speech voices.
- Voice timing was muted in the timing runs (`mute=1`), and chapter times exclude speech length.
- The microphone path for Talk time was not exercised (no SpeechRecognition in headless Chromium). Talk time was answered
  by tap and by ignoring it.
