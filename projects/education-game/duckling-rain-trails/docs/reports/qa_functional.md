# Bibi's Rain Trails: functional QA report (2026-12-11)

QA engineer: functional. This report covers the game code as committed in `4e5b0e9b` (WIP before QA). I did not change anything under `game/`.
The suite is `tests/e2e/functional.js`, rewritten for this game. The bakery version from the fork is gone.

```
node tests/e2e/functional.js                 # all 21 groups, ≈ 7 min
node tests/e2e/functional.js trace wrong     # some groups
```
Group names: `boot lang gate persist volume trace wrong nametap offtap lift multistroke count animals talk pause visibility
rotate surprise bibi hud bots`.

How the suite works:
- It uses Playwright Chromium with `isMobile` and `hasTouch` contexts on four screens: iPhone 393×852 @3, iPhone landscape 852×393 @3, iPad 820×1180 @2 and iPad landscape 1180×820 @2.
- Every child gesture is a real CDP touch (`Input.dispatchTouchEvent`): taps, holds and finger slides along `RT.debug.tracePoints()`. The bot only plays in the `bots` group.
- An event recorder wraps `world.drainEvents`. This is test instrumentation only.
- `RT.debug` is used only to jump to a chapter or round, and in `talk` to skip to Talk time (`w._nextRound()`).
- Every page is checked for console errors, failed requests and requests that leave the origin. Every voice line is checked for raw i18n keys, braces and `undefined`/`NaN`.
- Results go to `tests/out/functional/results.json`, plus screenshots (rotation, done screens). The script exits with 1 if any check fails.

## Result: 369 / 373 checks pass, 4 fail (4 bugs below), runtime 407 s

### What passed
- **boot** (4 devices):
  - no console errors, no 4xx, every asset loads, no request leaves the origin;
  - the title and logo read "Bibi's Rain Trails"; Play is ≥ 88 px;
  - a real tap on Play starts the game; the first bed asks; the HUD and bubble show.
- **lang**:
  - the EN→VI chip changes the logo ("Vịt Bibi / Dẫn Nước Tưới Vườn"), `document.title`, `<html lang>`, the tagline and the age label, all with diacritics;
  - the welcome line, the bed prompt and the wrong-path line are Vietnamese (`lang: 'vi'`);
  - switching back to EN gives an English prompt with no diacritics; `?lang=vi` works.
- **gate**:
  - a short tap on ⚙ does not open settings, and neither does a 1 s hold;
  - a 2 s hold does open it, and the ring shows progress while held;
  - a hold that slides off the gear is cancelled; Done closes settings.
- **persist**:
  - age, language, name and volume (a real tap on the slider moved it) are saved under `rt:settings` and restored on reload, both in state and in the settings panel;
  - `?lang=en&age=3` applies for the visit only and is never saved, even when the parent edits the name during that visit;
  - the settings chip shows the age being played, and reloading without flags goes back to the saved values.
- **volume**:
  - the audio chain exists after the first tap, and 100 % gives a user gain of 1.6;
  - pause −×3 gives 70 %, user gain 1.12 and voice volume 0.7; + gives 80 %;
  - the level clamps at 0 % and 100 %; it is saved, and the settings slider mirrors it.
- **trace** (all 4 devices):
  - a real drag gives `traceStart`, water along the path (≥ 5 pts), sprouts, the 25/50/75 % marks and `traceDone`, with no magic rain;
  - then the bud blooms, a flower flies and is planted (`flowers` +1, `planted` +1);
  - a finger 0.4 × tol off the line still completes;
  - the last step gives Bibi's splash and `roundDone` with 3★.
- **wrong**:
  - an 80 px slide along a wrong path is exactly one mistake; the path wobbles (≥ 5 px), flashes, Bibi says "oops", and there is no water;
  - sliding on to the end of the same path is not a second mistake;
  - the wrong event names what was traced and what to find, and the line is kind;
  - stars never go down, and a 20 px slide from a wrong start is not a mistake;
  - the round's stars match its misses (3/2/1).
- **nametap**:
  - a tap on a wrong start gives `nameTap(right: false)`: no mistake, and Bibi names it;
  - a tap on the right start gives `nameTap(right: true)`: no progress and no water;
  - a still 0.9 s hold on a start names it.
- **offtap**: a tap on an empty spot of the bed gives `offTap` (no mistake, no progress). A slide on empty bed gives `offPath`, never `wrong`. A tap above the bed is soft.
- **lift**:
  - lifting half-way keeps the progress (`tracePause`); 1.5 s later the water is still there and the drop waits at the head;
  - a new slide from the original start loses nothing and is not a mistake;
  - the remaining points start at the head, and resuming from the water end continues (`traceStart.resume`) and completes.
- **multistroke**:
  - age 5 letters: a 3-stroke letter took 3 real drags, with 2 `strokeDone`, 3 `traceStart` and 3 water strokes;
  - age 5 count: a 2-stroke numeral, same checks.
- **count** (EN on iPhone, VI on iPad):
  - N `count` events in the order 1..N, and N count flowers popped on the numeral;
  - the N `RT.I18N.sayCount` lines are in `voiceLog` in order (VI with diacritics), then `countDone(N)`.
- **animals**: the right road ends at an animal; `critter` fires for that animal, which hops ≥ 20 picture px; the other animals do not hop.
- **talk**:
  - a real tap on the right picture: correct, marked `right`, stars +1;
  - a real tap on a wrong picture: not correct, marked `wrongpick` with the answer shown, stars unchanged;
  - a second tap is ignored, and the next chapter starts.
- **pause**:
  - a real tap on ⏸ pauses and the world freezes; touches on the pause screen never reach the bed;
  - Resume plays on and repeats the question;
  - pausing mid-trace (via the button) keeps the progress and cancels the press, and the trace then completes from the water end;
  - Home goes to the title.
- **visibility**: putting the app in the background mid-trace pauses it, cancels the press, keeps the progress and suspends audio. A stale finger adds nothing. Coming back to the foreground stays paused until Resume, and the trace then completes.
- **rotate** (iPhone portrait→landscape, iPad landscape→portrait, rotated mid-trace with the finger down):
  - the press is cancelled and the progress kept;
  - every path point is inside the bed, and the bed fits the screen;
  - the stale finger adds nothing, and tracing at the new size completes.
- **surprise**:
  - butterfly round (iPhone landscape): it flutters in, and a real tap gives `butterflyTap` and the loop (no mistake, no offTap);
  - mole round (iPad landscape): the molehill fits; the mole peeks, and a real tap gives `moleTap` and the mole pops up happy (no mistake).
- **bibi** (iPhone portrait, iPad landscape): a tap on Bibi gives `pokeBibi`, and Bibi repeats the bubble prompt word for word (no mistake, no offTap).
- **hud** (iPhone landscape and portrait):
  - taps on the bubble, the HUD stars and the dots never reach the bed and leave no press behind; a tap on the bubble repeats the prompt;
  - a drag that starts on the bubble and slides over the right path never traces;
  - a trace released over ⏸ ends cleanly with `tracePause` and does not pause.
- **bots** (ages 3–7, `?bot=1&speed=8&autostart=1`, five devices in parallel):
  - every session reaches the done screen in 59–70 s, with ≥ 12 rounds, flowers = 2 × rounds and 4 Talk times;
  - the done screen shows the stars; stars only go up, in the world and in the HUD (≈ 250–280 samples per session); the total stars are saved;
  - Play again starts a fresh session (0★, chapter 1), and Home shows the saved total.

## Bugs

### P2-1: A sloppy tap on a wrong path's start can count as a mistake (costs a star)
**Repro** (test `wrong`, check "a sloppy tap 40 px along a wrong path…"; fails on iPhone landscape and iPad portrait):
1. Start a `shapes` (or `colors`) bed at round ≥ 1, so there are ≥ 2 paths.
2. Put a finger down on a WRONG path about 40 logical px along it from its start dot. This is still inside the start circle (`startR` ≈ 60 px).
3. Roll the finger 4 px forward along the path and lift within 0.45 s. This is a normal "tap" with finger roll.

**Expected:** `nameTap` (DESIGN: a tap on a start only names it). **Got:** `wrong`, with `misses` +1, the wobble and "That's the …".

From the drop's size (radius ≈ 20 picture px) and normal finger roll on lift (5–15 px), landing ≈ 20 px in and rolling ≈ 12 px forward is already enough on iPhone.

**Cause** (`game/js/world.js:637-638`, `_trackPress`): the scratch tracker of a wrong path anchors on the first sample anywhere inside the start circle. `RT.Trace.trackOne` then sets `done` to the absolute arc length of the projection, not to the distance slid in this press. So `gone = max(ss.done, ss.sF, ss.sR)` already includes the 40 px where the finger landed, and the 36 px "slide" is measured from the path's start, not from the finger.

**Fix:** measure the slide from where this press anchored. When a scratch tracker first anchors, store `sc.base = ss.lastS` (or the projected `s`) and test `(gone - sc.base) * s >= cfg.wrongSlide`. A simpler alternative is to also require that the finger itself moved: `&& p.moved >= cfg.wrongSlide`. Either keeps "a slide ≥ 36 px along a wrong path = mistake" and makes a tap a tap. Add a unit test for the "land 40 px in, roll 4 px" case.

### P3-1: The small-phone tap tolerance `world.tapMoveMin` is computed but never used
**Repro** (test `nametap`, check "iPhone landscape: a tap rolling 14 pt…"):
1. Use iPhone landscape (852×393; view scale 0.55, so 14 pt ≈ 26 logical px).
2. Tap a wrong path's start, with the finger rolling 14 pt across the path (not along it) before lifting.

**Expected:** `nameTap`. **Got:** `offPath` ("Follow the raindrops!"), which also counts as a no-progress action toward the hint / magic rain.

**Cause:**
- `game/js/main.js:90` sets `world.tapMoveMin = Math.max(24, 18 / view.s)` (≈ 33 logical px on this phone) "so ≈ 18 pt of finger wobble is still a tap on small phones".
- `game/js/world.js` never reads `tapMoveMin`. `pointerUp` uses the fixed `cfg.nameTapMove` (24 logical px ≈ 13 pt here) for `isTap` (`world.js:569`) and for the still-hold rule (`world.js:595`).

**Fix:** in `pointerUp`, use `var tapMove = Math.max(cfg.nameTapMove, this.tapMoveMin || 0)` for `isTap` and the hold check. Keep `wrongSlide` (36 logical) above it, or make it ≥ `tapMove + 8`, so the two rules never overlap. Note that 36 logical px is only ≈ 20 pt on iPhone landscape, so the wrong-slide threshold is fairly short there. Consider scaling it the same way (e.g. `max(36, 26 / view.s)`) after a playtest.

### P3-2: A second finger cannot press ⏸ (or a Talk picture) while the child's first finger is on the bed
**Repro** (test `pause`, check "a 2nd finger on ⏸ during a trace pauses"):
1. On iPhone portrait, hold finger 1 on the bed mid-trace.
2. Tap ⏸ with finger 2.

**Expected:** paused. **Got:** still `play`. The button receives `pointerdown/pointerup/touchstart/touchend` but no `click` while another touch is down (Chromium's gesture rules; Safari is similar for multi-touch). I checked this with a probe: a lone tap on ⏸ produces `click`, and the same tap with a finger down on the bed does not.

This matters on an iPad when a parent tries to pause while the child keeps a palm or finger on the screen. `input.js` already keeps the extra finger's touch un-prevented on UI targets (OBS-1), but the handlers listen for `click` only.

**Cause:** `game/js/main.js:543` (`btnPause` `click`), the other HUD / pause buttons in `bindUI`, and `game/js/ui.js:127` (Talk choices, `click`).

**Fix:** a small `onTap(el, fn)` helper. It fires `fn` on `pointerup` when the matching `pointerdown` was on the same element and the pointer moved < 12 px. It ignores the `click` that follows on a single-finger tap (dedupe by a timestamp). Use it for ⏸, Resume, Home, the volume ± buttons and the Talk choices.

### P3-3: The `RT.debug.bibiScreen()` hook returns `r = 0`
`world.bibiHit()` (`game/js/world.js:300`) returns `{x, y, w, h}`. `main.js:602` (`circ`) reads `c.r`, so `RT.debug.bibiScreen()` gives `{x, y, r: 0}`, but MECHANICS §4 promises `{x, y, r}`. This is a test-only hook, so play is not affected. Any test that taps "inside r" of Bibi gets a zero-size target.

**Fix:** have `bibiHit` also return `r: Math.min(b.w, b.h) / 2`, or make `circ` scale `w`/`h` too.

## Observations (not bugs, for the team to decide)
- **Hidden mole is tappable.** `moleHit` is always live while the mole round runs (`world.js:309`), so a tap on the empty molehill counts as `moleTap` and the mole pops up. This is charming and arguably right, but DESIGN says "tap: it pops up" only when it peeks. Keep it or gate on `peek > 0.3`.
- **`tests/e2e/qa_functional.js` is still the bakery probe.** It references `w.traceState`, `layout.tray` and `RT.debug.choiceScreen`, which do not exist here, and its header says "Bibi's Icing Bakery". It will fail if run. Delete it or port it. This new `functional.js` already covers its ground.
- **The project `CLAUDE.md` still describes Mochi's Icing Bakery** (namespace `IB`, prefix `ib:`, `cookie_art.js`, the play link). It should be rewritten for Bibi's Rain Trails (`RT`, `rt:`, `garden_art.js`) before the commit.
- **What this suite could not cover:**
  - Mic answers in Talk time: headless has no `SpeechRecognition`, and the mic button is hidden under the bot.
  - Real TTS timing: the suite runs with `novoice=1`. `voiceLog` is checked instead; it logs even when voice is off.
  - iOS-only behaviour: `audioSession`, `touchcancel` from system gestures, and Safari click rules. Check these on a real iPhone/iPad before release.

## Lead follow-up (2026-12-11)
Fixed: P2 sloppy tap on a wrong start (slide measured from the landing point + `moved ≥ wrongSlide`), P3 tap tolerance
(main sets `cfg.nameTapMove` / `wrongSlide` in CSS px), P3 second finger on ⏸ (pause on the touch's pointerdown),
P3 `bibiScreen().r`. The wrong-path test now slides 120 px (the threshold is ≈ 34 CSS px). Re-run: 373/373 passed.
Open: mole tap on an empty molehill (kept: harmless), Talk-picture buttons with a 2nd finger, real-device mic / voice.
