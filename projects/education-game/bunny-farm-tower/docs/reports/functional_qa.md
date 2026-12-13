# Functional QA: Momo's Farm Tower (2026-12-13)

Report only. I did not change any game code. My probe scripts are `tests/e2e/qa_probe.js` (groups: `slowtap wobble beside
multi pausehoist rotate tts gate talk talk3 tapspam still bot robin`) and `tests/e2e/qa_tts_trace.js` (a fake-TTS timeline).
All probes use Playwright `isMobile/hasTouch` contexts (iPhone 393×852@3, 852×393, iPad 820×1180 and 1180×820 @2) with real
CDP touch (`Input.dispatchTouchEvent` / `page.touchscreen`). Raw output is in `tests/out/qa/qa_probe.json`.

## Existing suites
| suite | result |
|---|---|
| `node tests/unit/run.js` | **53 passed, 0 failed** (82 s) |
| `node tests/unit/i18n_voice.test.js` | **51 576 passed, 0 failed** |
| `node tests/e2e/smoke.js` | **PASS** on all 4 viewports (14 rounds, 4 talks each) |
| `node tests/e2e/functional.js` | **639 pass, 0 fail**, exit 0 (608 s). It needs about 10 minutes, so run it with `nohup` or in the background. A run inside a 10-minute tool timeout gets killed and shows 5 false "browser closed" failures. |

## What I checked on my own, and the result
- **Boot, title, language, parent gate.** A tap of 100 ms, a hold of 600 / 1500 / 1900 ms, and a double tap do NOT open
  settings. A 2.2 s hold opens them. Settings (age 6, VI, name "Mầm", sfx off, volume 40 %) persist after a reload.
  With `?lang=en&age=3`, editing the name saved `{age:6, lang:"vi"}`, so URL flags are never saved. The settings chips
  show the session values (age 3, EN), which is the intended behaviour.
- **Loud audio chain.** `BT.debug.audio()` exposes `master → DynamicsCompressor(−18/12/4/4 ms/180 ms) → user (vol × 1.6)`.
  The volume setting persists (also covered by `functional.js` volume).
- **Tap the right crate → hoist.** tapPiece › hook › hookOpen › land › stack on every viewport.
- **Tap a wrong crate.** It is hoisted, bonks, and goes home. The words are kind ("Boing! That's blue. Find red!"). After
  2 misses the right crate glows and Momo says "Psst! Look at the glowing crate!".
- **Drag up and release above the tower.** It stacks on all 3 viewports I tried.
- **Two fingers.** A second finger during a moving drag is ignored, and the drag still stacks. If a thumb rests on a crate
  for 1.8 s, a tap by another finger takes over and sends the crate. A thumb resting 7 s triggers `stillDrag` with a gentle
  line.
- **Pause / resume mid-hoist** (iPhone P, iPad L): the crate finishes its fall and stacks after resume.
  **`visibilitychange` mid-drag:** the game pauses and the crate goes home. Lifting the finger later drops nothing.
- **Rotation mid-hoist** (reach, reel, let) and **mid-bounce** (right and wrong, iPhone P→L and iPad L→P, 10 cases):
  everything finishes (stack / wrong), all pieces stay on screen, the trolley stays on screen, and play resumes. Nothing
  gets stuck.
- **Tap spam.** 96 taps in 45 s on crates during hoists and bounces: 21 `locked` boops, no stuck state, and play recovers.
- **Robin.** A tap 25 px off the robin's centre still triggers `birdTap`. Tapping Momo in the middle of the super hop is
  ignored, and the done sequence finishes.
- **Bot sessions.** Every session reached the done screen with 0 console errors:

  | age | lang | device | towers | stars | game time | longest gap between asks |
  |---|---|---|---|---|---|---|
  | 3 | en | iPhone P | 16 | 38 | 352 s | 13.8 s |
  | 4 | vi | iPhone L | 12 | 25 | 293 s | 17.6 s |
  | 5 | en | iPad P | 12 | 27 | 371 s | 13.9 s |
  | 7 | vi | iPad L | 12 | 24 | 422 s | 17.2 s |

  "Play again" starts a new session. No sea, reef or cake words appear in any voice line.
- **Talk time.** A perfect bot answers 4/4 right at ages 3 and 4, with 2 seeds each. (One age-3 run at skill 0.6 scored
  0/4. That was bad luck, not a bug.) With no answer, the game re-asks every 12 s, glows the answer after the 2nd re-ask,
  and pauses after the 4th.
- **Is every prompt spoken?** I replaced speechSynthesis with a fake whose lines last 350 ms + 65 ms per character, and
  played at speed 1 with the bot:
  - EN age 4: 22/22 asks were spoken.
  - VI age 3: 20/20 asks were spoken.
  - A few prompts were cut off, but only by the praise after the bot answered while Momo was still talking. A child doing
    that is expected.
  - No sea words, and 0 console errors.

---

## P1: broken / stuck
### P1-1. A slow tap (finger still, held ≥ 0.35 s) on the RIGHT crate does not hoist it. It counts as a "miss".
The tap is the main gesture of this game. Many 3–4-year-olds press and hold for 0.4–1 s instead of tapping.
- **Repro** (`node tests/e2e/qa_probe.js slowtap`, seed 13, age 4): touch the right crate, don't move, and lift after:

  | hold | iPhone P | iPad L |
  |---|---|---|
  | 150 ms | `tapPiece>drop>stack` | `tapPiece>drop>stack` |
  | 300 ms | `tapPiece>drop>stack` | `grab>miss` |
  | 420 / 600 / 900 ms | `grab>miss` | `grab>miss` (900 ms: stack only through the grace assist after the hint) |

  On a miss, the crate hops back home and Momo says the crate's name and then a `miss` line, for example "Tap the crate to
  hoist it up!" or "Let go above the tower!". The child DID tap the crate, so the message is confusing.
  Nothing happens until the soft-tap counter (`softTapHint 3`) shows the hint and `graceAssist` finally sends the crate.
- **Where:** `game/js/world.js` ~l. 766 in `pointerUp`:
  `tap = !d.moved && m < this._tapMove() && this.time - d.t0 < this.cfg.tapTime`.
  A press that lasts ≥ `tapTime` falls through to the drop test at the crate's home position, which is a miss.
- **Fix:** keep the 0.35 s limit only for deciding *grab vs tap* (the name is spoken and the crate lifts while held).
  On release, treat any press that **never moved ≥ tapMove** (`!d.moved && m < tapMove`, any duration up to the 6 s
  `stillTime`) as TAP TO SEND. In code, split the test into `still = !d.moved && m < this._tapMove()` and send the crate
  when `still`. Keep the "quick tap" timing only for grass and Momo taps. Then update the unit test "tap vs drag
  (< 24 px, < 0.35 s)" and the skill note. In this game a still press is a tap, not a drop, so the education rule
  "a tap is not a drop" still holds.

## P2: wrong / confusing
### P2-1. Releasing a lifted crate beside the tower is a miss, but DESIGN §1 says "the hoist takes it from there"
- **Repro** (`qa_probe.js beside`, seed 21): drag the right crate up beside the tower top and let go 60 CSS px right of the
  drop zone (iPhone P at 359,600 with drop x 157..299; iPad L at 679,526 with drop x 325..619; iPhone L at 471,231).
  You get `grab>miss` every time. The crate hops home and Momo says "Let go above the tower!". Releasing a little lower,
  on the column, works on iPad L (`drop>hook>land>stack`).
- **Where:** `world.js` ~l. 804–816. Only `drop.x0/x1 ± dropCatch (40)` counts as a drop. `graceAssist` only helps after a
  hint.
- **Fix (as DESIGN):** if the drag lifted the crate clearly off the tray (for example `homeY − y ≥ 0.6·LH`) and it is
  released above `groundY`, call `_send(p, false)`. The hoist carries it, and a wrong crate is counted as a normal wrong
  answer. A drop back onto the grass band stays a quiet hop home.

### P2-2. The `miss` lines give two different instructions
`i18n.js` l. 326 / 485 mixes "Tap the crate to hoist it up!" with "Let go above the tower!" and "Up, up, over the tower,
then let go!". A child who has just tapped hears "let go above the tower". A child who dragged hears "just tap".
- **Fix:** after P1-1 the slow tap no longer reaches `miss`. For a real drag-miss, use only the hoist / tap wording
  ("Just tap the crate — the hoist lifts it!"). Do the same for the `stillDrag` line.

### P2-3. `README.md` and the project `CLAUDE.md` still describe Pip's / Momo's **Reef** Tower
Both describe an octopus, the seabed, and the old weather. `README.md` l. 17 has the play link
`.../octopus-reef-tower/game/`, which is wrong for the Pages deploy and the `EDUCATION_GAMES.md` entry.
- **Fix:** rewrite both for the farm (bunny, crates, barn hoist, morning → night) with the link
  `.../education-game/bunny-farm-tower/game/`.

## P3: polish
1. **Palm touch.** Two fingers landing at the same moment on two crates send the first-listed crate. If it is the wrong
   one, it counts as a miss (`qa_probe.js multi`: `tapPiece:W>wrong:W`). Optional fix: ignore a press when a second touch
   starts within 80 ms on another crate, or don't count `wrong` for that ask.
2. **The `gust` line interrupts the stack praise.** Seen at 138.4 s in the trace: "Yes, circle! Two crates tall!" was cut
   off by "Whoa, a breeze! I've got it!". In `main.js` ~l. 370 the gust line uses `interrupt: canInterrupt()`, which only
   protects prompts. Queue the gust line instead (no interrupt), or skip it while the voice is busy.
3. **Talk time takes only one answer.** After a wrong tap Momo says "It is yellow! Good try!", and the right button, which
   is glowing, can no longer be tapped. Consider letting the child tap the glowing right answer once for a "Yes!" (no star)
   so the turn ends on a success.
4. **The `deal` line ("Let's stack crates up to the golden carrot!") is only said in the first round after the page loads.**
   `main.js` l. 230 uses `stats.rounds === 1`, which never resets, so "Play again" and Home → Play skip it. Use a
   per-session counter (reset in `startGame`).
5. **"Home" in the pause menu ends the session with one tap and no confirmation** (`index.html` `#btnHome`). It is next to
   the volume buttons, so a child can easily hit it. Consider a hold-to-confirm (same as the gear) or moving it further away.
6. **The fake-TTS log shows one blank `" "` utterance at boot.** This is the iOS `Voice.unlock` primer, so it is intended.
   I mention it so nobody counts it as a lost prompt.
7. **Test hygiene.** `functional.js` needs about 10 minutes. Document `JOBS=3` or run it in the background in the README /
   skill check, because a 10-minute tool timeout kills the browser and shows 5 false failures.

## Things that look fine
- 0 console errors in every probe and every bot session.
- URL flags are never saved.
- The parent gate cannot be opened by a tap.
- Volume persists.
- No sea/reef words in voice lines (EN and VI).
- Every prompt is spoken.
- Rotation, pause, and app switch never leave anything stuck.
- The robin and the super hop are robust to taps.

---

## Fixes applied (fixer, 2026-12-13)
- **P1-1 slow tap** — `world.js pointerUp`: `still = !moved && m < tapMove`; any still press (up to `stillTime`, where
  `stillDrag` cancels it) on a crate is TAP TO SEND (`tapPiece {slow: true}` when held ≥ 0.35 s; the `grab` / name still
  comes first). `tapTime` now only splits grab vs tap while held and the grass / Momo taps. Tests: unit "slow tap" (0.15 /
  0.42 / 0.9 / 3 s × 3 viewports), the updated "tap vs drag" unit test, e2e group `slowtap` (450 / 900 ms, iPhone P + iPad L),
  and `qa_probe.js slowtap` (re-run: see below).
- **P2-1 release beside the tower** — a drag lifted ≥ `liftSend 0.6`·LH above its slot and let go above `groundY` outside
  the drop zone is sent with the hoist (`drop {via: 'beside'}`; a wrong crate = a normal wrong answer). A release low on the
  grass stays a quiet `miss`. Unit `dropCatch` test extended (75 px beside → hoist, low → miss, wrong lifted → wrong).
- **P2-2 one instruction** — `miss` and `stillDrag` lines (EN + VI, same counts) now only say "tap, the hoist lifts it"
  ("Just tap the crate, the hoist lifts it!" / "Bé chỉ cần chạm vào thùng, ròng rọc sẽ kéo lên!"); i18n test checks the
  wording and that no "over the tower" line is left.
- **P2-3 README / CLAUDE.md** — rewritten for Momo's Farm Tower with the `bunny-farm-tower` play link, Add to Home Screen,
  the Vietnamese iOS voice, how to run tests (incl. running `functional.js` in the background).
- **P3-2 breeze line** — the `gust` line is queued (no interrupt), so it never cuts the stack praise.
- **P3-3 Talk time** — after a wrong answer the right button glows; one tap on it → `world.talkRetry` → event `talkRetry`,
  a "Yes!" line (`talk.yes`, EN + VI), no star. A wrong answer waits 1.6 s longer (`talkRetryWait`). Unit + e2e `talkretry`.
- **P3-4 deal line** — per-session counter (`sessionRounds`, reset in `startGame`), so "Play again" / Home → Play say it.
- **P3-7** — documented in the README.
- Not changed: P3-1 palm touch, P3-5 Home confirmation, P3-6 (intended).
- Hoist e2e group: the first tower is now a 1-crate warm-up, so `gHoist` sets `cfg.blocksByRound = [3, 3, 4, 4]`.
- Re-run after the fixes: unit **58 / 58**, i18n **46 995 / 0**, smoke **PASS × 4**, functional **654 pass, 0 fail**
  (new groups `slowtap`, `hens`, `talkretry`), `qa_probe.js slowtap`: every hold 150–1300 ms → `grab > tapPiece > drop > stack`
  on iPhone P and iPad L. `qa_probe.js beside`: beside releases now hoist; still `miss` when let go at tray height
  (iPad L "far beside" over the tray, iPhone L "on the column" at the base) — intended (a drop back onto the grass band).
