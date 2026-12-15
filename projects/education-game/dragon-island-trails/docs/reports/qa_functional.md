# Functional QA — Bon's Treasure Trails (2026-12-15)

Report only. No game code was changed. The only file edited is `tests/e2e/functional.js`: it was brought up to date for the dragon game and new checks were added (see the end of this report).
Environment: headless Chromium (Playwright), mobile contexts with `isMobile` and `hasTouch`: iPhone 393×852 @3 and 852×393 @3, iPad 820×1180 @2 and 1180×820 @2. Input is real CDP `Input.dispatchTouchEvent`.

## Result
| Suite | Result |
|---|---|
| `node tests/unit/run.js` | **PASS** 32/32 (94 s) |
| `node tests/unit/i18n_voice.test.js` | **PASS** 31005/31005 |
| `node tests/unit/map_art.test.js` | **PASS** 34/34 |
| `node tests/unit/weather.test.js` | **PASS** 24317 checks |
| `node tests/e2e/functional.js`, original (not yet updated) | 365/373: 8 FAIL. 6 were stale text expectations and 2 were a test-sampling artefact. None was a game bug (see below). |
| `node tests/e2e/functional.js`, updated | **PASS 506/506** (683 s) |

### Per group (updated suite)
| Group | Checks | Result | Covers |
|---|---|---|---|
| boot | 41 | PASS | 4 viewports: Play ≥ 88 px, title and logo "Bon's Treasure Trails", assets, a real tap on Play, the first question, HUD, no external request |
| assets (new) | 6 | PASS | 78 referenced files (DT.Assets, scripts, CSS, manifest and its icons, link icons) all return 200 with a body. DT.Assets 57/57 loaded. 0 responses ≥ 400 during play. No old-game file name is requested. |
| lang | 13 | PASS | VI logo "Rồng Bon / Vẽ Đường Kho Báu", `<html lang>`, VI prompt, VI wrong line, back to EN, `?lang=vi` |
| text (new) | 15 | PASS | Visible DOM text on title, settings, the 4 chapters, pause and Talk, in EN and VI. No garden-game words there, none in the voice log, and none in any of the 426 i18n strings. VI diacritics render with no tofu (canvas glyph compare against .notdef) in settings, logo and bubble. |
| gate | 18 | PASS | A short tap and a 1 s hold do NOT open settings. Hold progress shows. A 2 s hold opens. A hold that slides off is cancelled. |
| persist | 15 | PASS | age, lang, name and volume saved under `dt:settings` and restored after reload. `?lang` and `?age` are never saved. Editing the name under `?age=3` keeps the saved age. |
| volume | 12 | PASS | Pause −/+ clamps 0–100 %, user gain = 1.6 × vol. **New:** the debug `gains()` has all nodes, compressor −18 dB / ratio 4, makeup 1.6. **New:** 80 % survives a reload (settings, DT.Audio, voice) and the chain plays at user gain 1.28. |
| trace | 56 | PASS | 4 viewports: real drag, sparkle trail, twinkles, 25/50/75 %, flag (bloom), comet + lantern (fly/planted), a finger 0.4 tol off the line, loop + roundDone 3★ |
| fly (new) | 55 | PASS | 4 viewports: perch → takeoff → ride on a real touch trace. `breath.on` > 0 while riding (max 1.0). fly.h 96–150 and Bon on screen. Lift → hover. After traceDone → home → perch. A bonFly event for each state. Never off screen. Round end: `splash` emitted with fly.state `loop`, the firework point on screen, then he lands. A tap on a flying Bon is not pokeBon. |
| wrong | 26 | PASS | Slide ≥ wrongSlide = 1 mistake, wobble ≥ 5 px + flash, oops, kind line. A 20 px slide and a sloppy tap are not mistakes. Stars follow misses. |
| nametap / offtap / lift / multistroke | 12 / 12 / 9 / 14 | PASS | |
| count | 13 | PASS | EN + VI: N count events, N coins, N count lines in order, VI diacritics |
| animals / talk / pause / visibility | 6 / 18 / 11 / 8 | PASS | |
| rotate | 24 | PASS | iPhone P→L and iPad L→P mid-trace: press cancelled, progress kept, paths inside the map. **New:** Bon rides before the rotation, flies or snaps home to the NEW perch, and is never off screen. Tracing resumes. |
| weather (new) | 36 | PASS | EN + VI: chapters 1–4 → `ambient.mood/env` sunny, breezy, rain, rainbow (also in `getState().weather`). Stars and moon are 0. The weather line is said. breezy wind > 0.3, rain > 0.3, rainbow > 0 with the rain easing off. |
| surprise / bon / hud | 13 / 10 / 14 | PASS | seagull loop tap, crab tap, poke on the perched Bon, bubble/HUD taps never reach the map |
| bots | 49 | PASS | Ages 3–7 on 4 viewports (ages 4 and 6 now in **vi**): done screen, rounds ≥ 12, lanterns = 2 × rounds, 4 talks, stars only go up, saved. **New:** the weather cycles sunny → breezy → rain → rainbow across the session, and no garden words in any spoken line or on the done screen. Play again / Home. |

Zero console errors, zero failed requests, and no request leaving the origin in any group.

## Failures in the ORIGINAL suite (all fixed in the test, none in the game)
1. `boot` ×4, `lang` ×2: the suite still expected the logo "Rain Trails" and "Rồng Bon / Dẫn Nước Tưới Vườn". The game correctly shows "Treasure Trails" and "Vẽ Đường Kho Báu". The test expectation was updated.
2. `wrong` iphoneL and ipadP, "the wrong path wobbles (≥ 5 px)": the measured peaks were 3.46 and 4.56 px, but the fault was in the test, not the game. The old sampler was a `setInterval(5 ms)`. Headless frames take 50–150 ms in both this game and the duckling fork (I measured both), so the sampler missed the first peak (flash was already 0.83 at its first sample). The test now samples at every fixed world step by wrapping `world._step` (`window.__smp`). Peak ≥ 9 × bed.s, PASS. Repro of the old failure: `node tests/e2e/functional.js wrong` with the old file, iPhone 852×393, `?mute=1&novoice=1&seed=7&age=4`.

## Issues found (game and docs)
No P1 or P2 functional bugs. Everything a child touches works on all 4 viewports.

**P1:** none.

**P2:** none in game behaviour. One docs issue is close to P2 because it breaks the documented test command:
- **P2-docs: `CLAUDE.md` and `README.md` are still the duckling game's.** Title "Bon's Rain Trails · Rồng Bon Dẫn Nước Tưới Vườn", "little duckling in a rainy back garden", morning…night moods, script order with `garden_art`, and the Play link pointing to `duckling-rain-trails/game/` (CLAUDE.md:1–10, README.md:1–16, 40, 44, 62). The documented test command runs `node tests/unit/garden_art.test.js`, which no longer exists, so `&&` stops the chain. *Fix:* rewrite both from DESIGN §0: the dragon / treasure map / weather sunny–rainbow, `map_art`, `tests/unit/map_art.test.js`, and the `dragon-island-trails` play URL.

**P3:**
- `tests/e2e/smoke.js:1` header still says "Bon's Rain Trails", and its log text says "flowers" (cosmetic; it passes). *Fix:* rename in the header and the log text.
- `firefly` particle is still loaded and listed in `Weather.SPRITES` (`game/js/assets.js:15`, `game/js/weather.js:103`). DESIGN §0.5 says no fireflies. It is never shown (stars and moon are 0 in every weather), so the only cost is an extra request. *Fix:* drop it from both lists, or leave it if weather.js still references it.
- A tap on the empty sand hole while the crab is hidden still fires `moleTap` (observation carried over from the fork: "hidden-crab tap → moleTap"). It is harmless and arguably nice: the crab pops up. *Fix:* only if the design wants the hole inert while hidden.
- The no-tofu check runs against the headless Linux font fallback. It shows the Vietnamese characters render with the page font stack, but it cannot prove SF Pro Rounded behaviour on iOS. *Fix:* a quick manual glance on a real iPhone (visual QA).

## How to repro any group
`cd projects/education-game/dragon-island-trails && node tests/e2e/functional.js <group …>`. The group list is in the file header. Per-check JSON: `tests/out/functional/results.json` (git-ignored).

## Changes to `tests/e2e/functional.js`
- Header, labels and comments now name the dragon game: seagull, crab, flag, comet/lantern, coins, loop-the-loop. The internal event and field names are unchanged.
- Expectations updated for the logo and title, EN "Treasure Trails" and VI "Vẽ Đường Kho Báu".
- Instrumentation added in `goto()`:
  - `window.__smp`: per fixed world step, it records the fly state sequence, max breath.on while riding, off-screen steps, and the max wob and flash per path.
  - `window.__emitFly`: the fly.state at each `_emit`.
  - Helpers `resetSmp` and `smp`.
- New groups: `assets`, `text`, `fly`, `weather`.
- New checks inside existing groups: `volume` (gains + reload persistence), `rotate` (Bon home/snap and on screen), `bots` (vi sessions, weather cycle, no garden words).
- `wrong` now reads wobble and flash from the per-step sampler.
