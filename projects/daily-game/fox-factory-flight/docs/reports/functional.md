# Functional QA: Rusty's Acorn Works

Date: 2026-11-28. Tester: functional QA agent (report only: nothing changed in `game/`, `app/` or `tools/`).
Suite: `node tests/e2e/functional.js` (Playwright Chromium, file://, `--allow-file-access-from-files`), about 7 min.
Run part of it with `--only=menus,focus,inputs,scoring,settings,pictures,layout,wind,autopause,text,soak` and set the soak length with `--soak=N`.

## Results summary

| Run | Result |
|---|---|
| `node tests/e2e/functional.js` (full) | **296 passed, 6 failed** (4 distinct issues; two of them each fail two checks) |
| `node tests/unit/run.js` | 33/33 passed |
| `node shared/daily-mobile/test_extras.js projects/daily-game/fox-factory-flight` | 28 checks passed, `EXTRAS PASSED` |
| `node tests/e2e/smoke.js` | PASS |

The full run was 294 passed and 6 failed. The run with only `soak` added 2 more checks, for the exact `?bot=1&speed=16&autorestart=1` flags. Both passed, so the total is 296.

### What the suite covers now (changes from the forked kitchen suite)
- **Menus and boot:** title, bot demo, How to Play, Settings and Change Pictures (Back and Esc for each), Play → ready, pause and resume (Esc, P, the HUD button and Resume), Settings from the pause menu, Restart, Main Menu, the game over screen, Play Again and Menu. A new check looks at the game-over title text.
- **Inputs:** Space, ↑, W, Enter, mouse click (upper and lower screen), held keys puff once, right click does not puff. Touch taps use real `hasTouch` devices (iPhone 13 and iPad Pro 11 landscape). Taps on the HUD mute and pause buttons never puff, and no ghost click lands after a tap.
- **Scoring:** acorn +1, pass +1 once per obstacle, a bump costs one battery and then blinks, the conveyor floor bounce, batteries back after N acorns, medals.
- **Chapters (rewritten):** a clean chapter gives +5 and shows "No bumps! +5". The banner reads `Chapter 2` / `The Paint Shop`, `Chapter 3` / `The Gear Garden`, `Chapter 4` / `The Moonlit Dock`, then `Chapter 1 · Round 2` / `The Sorting Hall`. The storybook page turn checks: `vis.prev` = old chapter and 0 < k < 1 right after `levelUp`, then k = 1 and `prev` = −1 after about 1.5 s. The banner clears after about 2.4 s.
- **Wind (new section, 31 checks):**
  - **Headless worlds:** 3 difficulties × 3 seeds, each playing a full round of 4 × 60 s. Every chapter has at least one gust, including chapter 1. Chapter 1 uses only up and down; later chapters add back and fwd. No gust repeats the direction before it. No push comes before 6 s into a chapter. Every push has a `gustWarn` exactly 1.5 s before it. No gust is still blowing at chapter end. |fox.x − foxX| never goes past `windDriftMax`. The fans spin up.
  - **Live game:** a real gust blows in chapter 1 (bot, speed 8).
  - **Pixel probes:** the frame is frozen (paused, menu hidden, `renderer.t` fixed), with a control check that a frozen frame does not change. The HUD wind sign appears during warn and during the gust, and looks different for each of the four directions. Every visible fan warning lamp lights during warn and glows during the gust, with a different colour for each.
  - **Forced back and fwd gusts on Easy and Hard:** Rusty drifts left or right and stays within `windDriftMax`. The scroll gets slower or faster. She springs back to within 2 px of home afterwards.
- **Pause:** auto-pause on window blur and on `visibilitychange`; no pause in Get Ready, while powering down, in the frames before game over, or on the title.
- **Settings:** sound, music, difficulty and mute persist under `raw:settings`. Volume is new: the − and + buttons and the slider write `raw:volume`, which survives a reload and reaches `RAW.Audio.volume`. The flags `?mute=1`, `?diff=hard`, `?speed=4`, `?mute=1&diff=normal` and `?level=2&bot=1` are never saved into settings.
- **Best score:** best per difficulty, NEW!, runs that use test flags (bot, speed, level, diff, `setSpeed`) never save a best, and Reset needs two taps.
- **Change Pictures:** pictures are made in the page and picked through the file chooser (`setFiles`). Tested: a transparent PNG for Rusty (kept whole), a JPEG photo for the acorns (round sticker), a 5000×4000 JPEG for the factory wall (scaled down to 1600×1280), a 5000×4000 PNG (Rusty ≤ 512 px), a .txt file, a broken PNG, the shape buttons, the game drawing the custom art, keeping it after a reload, Reset for one slot, and Reset all. New: the slot names are Rusty / Acorns / Factory wall, and the default wall preview is checked.
- **Layout:**
  - **Sizes and screens:** 1280×720@1, 1920×1080@2, 844×390 at DPR 3 and DPR 2 (`hasTouch` + `isMobile`), 1024×768@2, 768×1024@2, 1366×1024@2, iPhone 13 landscape (750×342) and iPhone SE landscape. Every menu must fit with no scrolling and no cut-off controls. The HUD buttons must be inside the screen and at least 44 px on touch. The canvas backing store is capped.
  - **Safe area:** a simulated notch inset of 47/47/21/47 px, fed through `#safeProbe`, moves the canvas battery HUD inside the safe area. The DOM HUD keeps its `env(safe-area-inset-*)` rule.
  - **Upright phone (390×844@3):** the "turn sideways" card appears and the game is frozen behind it. "Play upright anyway" hides it without a puff, and the game then plays upright.
- **Focus and double triggers:** Space and Enter on a focused Play, How to Play, Settings, Play Again or Menu button each do one thing. The restart lock means Enter, Space or click within 0.7 s of game over do nothing. A HUD button focused by a click does not take or double a later Space.
- **Leftover kitchen words (new `text` section):** a static scan of `index.html` (visible text plus `alt`/`title`/`aria-label`), the manifest and the user-visible string literals in `game/js/*.js`, plus the live DOM of every screen. It looks for kitchen-game words and for "he/his/him" used for Rusty.
- **Soak:**
  - `?bot=1&speed=16&autorestart=1&skill=0.3&diff=normal` for 60 s: 25 games, zero console errors, particles ≤ 260, effects ≤ 120, sane state. 59 gusts (up 28, down 26, back 3, fwd 2), all announced. Drift reached at most 40 = `windDriftMax`.
  - The exact `?bot=1&speed=16&autorestart=1` (skill 1, Easy) passes all 4 chapters into round 2 with zero errors.

## Issues

### P2-1: The game-over title still says "Soup's on!" (kitchen game)
- **Repro:** play until the last battery is gone. The game over panel heading reads "Soup's on!". Checks: `menus: game over title fits the factory story` and both `text` checks.
- **Where:** `game/index.html:67` (`<h2 class="over-title">Soup's on!</h2>`).
- **Fix:** change it to a factory or bedtime line that fits Rusty taking a nap, e.g. `<h2 class="over-title">Nap time, Rusty!</h2>` or `Shift's over!`. No other player-visible kitchen words or "he/his" were found in `index.html`, `manifest.webmanifest` or the user-visible strings in `game/js/*.js`.

### P2-2: On iPhone landscape the Settings panel scrolls sideways and cuts off Difficulty and Reset
- **Repro:** iPhone SE landscape (568×320) → Settings. The panel is 162 px too wide, and the Easy/Normal/Hard buttons and the best-score Reset are off the panel. On iPhone 13 landscape (750×342) it is 5 px too wide, so it scrolls sideways. The same happens for Settings opened from the pause menu. The 844×390 phone, the iPads and desktop are fine, which is why `test_extras.js` (which tests 844×390) passes.
- **Cause:** for short screens the settings rows become a 2-column grid (`game/css/style.css:296`). The Volume row that `extras.js` adds (slider up to 180 px plus − and +) lands in column 1 and makes that column 399 px wide.
- **Fix:** in `game/css/style.css` inside the `@media (max-height:430px)` block at lines 293–300, add `#scrSettings .set-volume{grid-column:1/-1}`. Tried in the browser: the sideways scroll goes to 0 px on both phones. iPhone 13 then fits exactly, and the SE still needs 4 px of vertical scroll. For the SE also trim `#scrSettings .set{min-height:38px}` or set the grid `gap` to 4px.

### P3-1: The default "Factory wall" preview in Change Pictures has empty windows
- **Repro:** title → Change Pictures. The third card's preview shows the wall with see-through windows: the pixel at (150, 80) of the preview canvas has alpha 0. Check: `Factory wall preview shows the outside view in the windows`.
- **Where:** `game/js/ui.js:164` reads `A.img.outside_sunny`. That key is from the kitchen game; the assets are now `outside_hall/paint/garden/dock` (`game/js/assets.js:15`).
- **Fix:** `const im = A.img.outside_hall;`

### P3-2: README.md and CLAUDE.md still describe Biscuit's Kitchen Flight (and the play link points at pup-kitchen-flight)
- **Repro:** open `README.md`. The title, the story ("Grandma is making soup…"), the **Play** URL (`…/pup-kitchen-flight/game/`), the zone names, `window.BKF`, `BiscuitsKitchenFlight.exe` and `%APPDATA%\BiscuitsKitchenFlight` are all wrong. `CLAUDE.md` likewise still says `window.BKF`, the `bkf:` prefix, ports 48011…, and `bkStore*` bindings.
- **Where:** `README.md:1-35`, `CLAUDE.md` (whole file).
- **Fix:** rewrite both for Rusty's Acorn Works:
  - Play URL `…/projects/daily-game/fox-factory-flight/game/`.
  - Chapters: The Sorting Hall, The Paint Shop, The Gear Garden, The Moonlit Dock.
  - Wind in every chapter.
  - `window.RAW`, `raw:` prefix, `RustysAcornWorks.exe`, ports 48913/48923/48933/48943, and `rawStoreAll/rawStoreSet/rawStoreDel/rawFullscreen/rawQuit`.

### P3-3: A CSS selector typo means one Settings rule never applies
- **Where:** `game/css/style.css:298`: `#scrSettings   #scrSettings .menu{margin-top:6px}`. This matches nothing, because `#scrSettings` is not inside itself.
- **Fix:** `#scrSettings .menu{margin-top:6px}`. This also helps P2-2 a little on short screens.

### P3-4 (comments only, not player-visible): kitchen words left in code comments
- Examples: `game/js/render.js:57` ("kitchen nearer the thumb"), `render.js:454` ("the higher he flies"), `world.js:9` ("he faces right"), `world.js:48,97,135`, `ui.js:126` ("Sunny Morning"), `weather.js:5`, and `main.js:76` ("the jungle is tiny").
- **Fix:** rename them when you next touch those files (Rusty is "she"). This is harmless to players.

## app/main.go review (Windows wrapper)
- **Bindings match:** `rawStoreAll`, `rawStoreSet`, `rawStoreDel`, `rawFullscreen` and `rawQuit` (`app/main.go:276-284`) match exactly what `game/js/storage.js:9-56` (`rawStoreAll/Set/Del`) and `game/js/main.js` (`rawFullscreen` at the `setFullscreen` function, `rawQuit` at `quit()`, `rawStoreSet` for `isApp`) and `ui.js:72` (`rawQuit` shows Quit) use.
- **Ports:** 48913, 48923, 48933 and 48943, then any free port. Different from the kitchen game's ports, so the two exes do not share a browser-fallback origin.
- **Names:** `%APPDATA%\RustysAcornWorks\data`, the mutex `Local\RustysAcornWorks.SingleInstance`, the window title and the WebView2 data path are all renamed. `go.mod` is `module rustysacornworks`. `tools/build.sh` writes `dist/RustysAcornWorks.exe`.
- **Store keys:** `keyRe ^[a-zA-Z0-9_\-]{1,64}$` accepts every key the game writes (`settings`, `volume`, `best_easy|normal|hard`, `img_fox|acorn|wall`, `shape_fox|acorn`). The 12 MB value cap is well above the stored picture sizes (the 1600×1280 wall JPEG is under 1.5 MB).
- **Minor (P3, optional):**
  - When WebView2 is missing, the fallback opens the browser on the `127.0.0.1` port, which serves only while the message box is open. That is acceptable, and the message says so.
  - `singleInstance` finds the window by its title, so it would not find it if the title ever changed. Keep the title constant.
- Not run: the exe itself (no Windows here).

## Notes
- The forked `tests/visual` and `tests/sim` were not part of this task and were not checked.
- `docs/reports/functional.md` replaces the forked kitchen report.
