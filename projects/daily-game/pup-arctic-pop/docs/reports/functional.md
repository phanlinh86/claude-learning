# Sprocket's Aurora Pop: functional QA report

Date: 2026-12-06 · Tester: Functional QA agent (report-only for game code) · Chromium (Playwright), touch emulated via CDP.

## Results per suite (after updating the tests to the new game)

| Suite | Command | Result |
|---|---|---|
| Unit (mechanics) | `node tests/unit/run.js` | **23 / 23 PASS** |
| Smoke | `node tests/e2e/smoke.js` | **PASS**, zero console errors, `stats.errors` empty |
| Functional, full (62 s bot run) | `node tests/e2e/functional.js` | **339 / 340 PASS**, 1 FAIL (P3-1) |
| Functional, quick | `node tests/e2e/functional.js --quick` | 338 / 339 before the new How-to-Play check. That one FAIL was a flaky layout check, now fixed in the test (see "Test changes") |
| Mobile | `node tests/e2e/mobile.js` | **146 / 146 PASS** (9 devices incl. 844×390, 390×844, 1024×768, 1366×1024, DPR 2–3) |
| Mobile QA | `node tests/e2e/mobile_qa.js` | **67 / 67 PASS** |
| Shared extras | `node shared/daily-mobile/test_extras.js projects/daily-game/pup-arctic-pop` (repo root) | **29 / 29 PASS**, `EXTRAS PASSED` |

Long bot run (`?speed=16&bot=1&autorestart=1`, 62 s): 1 game finished and restarted automatically, score 9320, reached level 7 (lap 2), max 107 weather particles, 34 fx, 6 items, 5 texts. It earned shields, no runtime errors, no console errors, and it saved no best score (it is a test run).

**No P1 or P2 issues in the game itself.** The shield twist behaves as `docs/DESIGN.md` §5.1 says. The two P2 items below are about project docs that players and visitors see on GitHub.

## Shield checks added (`testShield`, 19 checks, all PASS)
- Normal `shieldEvery` = 10 (read from the live config), and `getState().shield` is `{on:false,count:0}` at the start.
- After 9 gems there is no shield yet, count is 9 and there is one `shieldcount` event per gem. The **10th gem** fires a `shield` event, sets `on` = true, resets the count to 0 and makes `run.shields` 1.
- HUD meter: the cyan ring fills with the count (pixel probe, 0/10 vs 9/10). Once the shield is on, a white glow ring shows and the fill resets. A cyan film is drawn around Sprocket.
- Absorb: a snowball hit while shielded gives `shieldpop` and no `bonk`. No heart is lost, the streak is kept, the shield turns off and `shieldsUsed` is 1. Invulnerability is 0 < invuln ≤ `shieldInvuln` and Sprocket does not show the bonk frame. The next snowball without a shield does bonk (−1 heart).
- A bonk does not reset the gem count, and neither does an escaped bubble.
- A 10th gem while already shielded gives `shieldbonus` = 50 × mult, and there is still only one shield.
- The shield and its count **persist across a season change** (box full → cleared → next level) and through `gotoLevel`.
- **New game resets it**: Pause → Restart, and Game Over → Play Again after the 700 ms lock.
- **Easy = 8**: 7 gems give no shield, the 8th raises it, and `shield.every` is 8 for the HUD. Hard = 10.
- Layout: the HUD with a shield on, count 7, ×2 and score 123456 stays inside the safe area and doesn't overlap on all 8 layout viewports (the sister game's magnet HUD check now uses the shield).
- Long run: the bot earns at least one shield.

## Issues

### P2-1: The project README is still the Moon game (players and visitors see it on GitHub)
- **Where:** `README.md:1-48` (title "Bristle's Moon Pop", the hedgehog, cupcakes, magnet, pebbles, Dawn/Noon/Sunset/Night). Its **Play link points to `.../hedgehog-moon-pop/game/`** (`README.md:11`), the exe name is `BristlesMoonPop.exe` (`README.md:13`), the namespace is `window.MP.debug` and the check counts are old (21 unit, 323 functional, 67 mobile).
- **Repro:** open `projects/daily-game/pup-arctic-pop/README.md` on GitHub and click Play. You land in the wrong game.
- **Fix:** rewrite the README for Sprocket's Aurora Pop:
  - Play URL `.../projects/daily-game/pup-arctic-pop/game/`, `dist/SprocketsAuroraPop.exe`, `%APPDATA%\SprocketsAuroraPop\data`, `window.AP.debug`.
  - Controls: "Slide"; Sprocket; gem crate; shield bubble every 10th gem (8 on Easy); snowballs; the four seasons.
  - Test counts: unit 23, functional 340, mobile 146, mobile_qa 67.
  - `test_extras.js projects/daily-game/pup-arctic-pop`.

### P2-2: The project CLAUDE.md is still the Moon game (wrong rules for the next agent)
- **Where:** `CLAUDE.md:1-40`. Title and goal are "Bristle's Moon Pop", and the rules say "Bristle is a chestnut-brown hedgehog", "Storage keys use the `hmp:` prefix" (the game uses `pap:`) and `apply.py hedgehog-moon-pop`.
- **Repro:** read `CLAUDE.md`. An agent following it would use the wrong storage prefix and run `apply.py` on the wrong folder.
- **Fix:** rewrite it for this game: robot pup Sprocket (tangerine-orange, teal ears, no famous-robot look), `pap:` prefix, `apply.py pup-arctic-pop`, the shield twist, port 47696, and Status/Open items from this QA round.

### P3-1: How to Play no longer fits a 16:9 desktop window (it scrolls; the panel "pop" pokes outside the window)
- **Where:** `game/index.html:92`. The snowball + shield paragraph is longer than the sister game's magnet text. The styles involved are `game/css/style.css:25-28` (the `.panel` pop animation with scale 1.03) and `style.css:211-212` (max-height).
- **Repro:** at a 1280×720 window, click How to Play. The panel hits its max-height and scrolls: scrollHeight 700 vs clientHeight 692. At 1920×1080 it is 1049 vs 1046, and while the 0.32 s pop animation runs the panel reaches y −11…1091, outside the window. That is what the flaky `layout 1920x1080` FAIL measured. The sister game fits with about 20 px to spare (685 px panel at 720p). The OK button can still be reached, so this is cosmetic.
- **Fix (any one):**
  - Shorten the 4th tip, e.g. "Dodge the sleepy **snowballs** (watch their shadow): a bonk costs a heart. Every **10th gem** = a **shield bubble** that stops one bonk! Streak ×2 at 8, ×3 at 20."
  - Or trim `.how` padding / `#scrHow .panel` vertical padding by about `var(--u)*0.4`.
- The new check `layout: How to Play fits a 16:9 desktop window without a scrollbar` turns green once fixed.

### P3-2: "Every 10th gem" text is wrong on Easy (Easy gives a shield every 8th gem)
- **Where:** `game/js/render.js:16` (the winter Get Ready hint) and `game/index.html:92` (How to Play).
- **Repro:** Settings → Easy, play to Polar Night. The banner says "Every 10th gem gives you a shield bubble!" but the meter fills in 8 steps and the 8th gem raises the shield (checked by the test).
- **Fix:** build the hint from the live config, for example `hint: n => 'Every ' + n + 'th gem gives you a shield bubble!'` with `n = world.cfg.shieldEvery` where `render.js:963` draws `bi.hint`. In How to Play, set the number in a `<b id="howShieldN">` from `ui.js` when the screen opens, or reword it to "every few gems".

### P3-3: Stale comment naming the Moon game in the storage module
- **Where:** `game/js/storage.js:2` says `%APPDATA%\SprocketsMoonPop\data`. The Go wrapper really uses `SprocketsAuroraPop` (`app/main.go:162`). The player never sees it.
- **Fix:** change it to `%APPDATA%\SprocketsAuroraPop\data`.

### P3-4: Visual QA scripts still drive the removed magnet (they crash or draw nothing)
- **Where:** `tests/visual/quick_bubbles.js:16` (`w.magnet.t = 5` → TypeError), `tests/visual/events_seq.js:1,21-23` (`M('magnet', …)` items and `m_magnet*` sheets), `tests/visual/capture.js:101` (`mk('magnet', …)`).
- **Fix:** whoever owns `tests/visual/` should replace them with shield shots: set `w.shield.on = true` for the film, and push a snowball onto a shielded Sprocket for the `shieldpop` sequence. I left these files alone because they belong to visual QA.

## Leftover wrong-theme text review (game/, app/, Go wrapper)
Searched `game/index.html`, `manifest.webmanifest`, `css/style.css`, all `game/js/*.js`, `app/main.go`, `go.mod`, `app.manifest` and `tools/build.sh` for moon, hedgehog, Bristle, cupcake, pebble, magnet, crater, bakery, dawn, noon, sunset, Earthrise, planet, space, `hmp:` and `MP.`.
- **Nothing wrong is visible to the player in the game or the wrapper.** These all say Sprocket's Aurora Pop: titles, How to Play, banners, popups ("Shield saved you!", "Gem crate full!", "Season clear!"), toasts, game-over stats ("Gems saved", "Shields", "Seasons cleared"), the Change Pictures slots (Sprocket, Gem, Snowball, Spring Thaw / Midnight-Sun Summer / Autumn Tundra / Polar Night), the manifest, apple-mobile title, Score Card title, window title, the WebView2-missing message box, `%APPDATA%\SprocketsAuroraPop`, go module `sprocketsaurorapop`, `SprocketsAuroraPop.exe`, port 47696 (no clash with the sister game's 47629) and storage prefix `pap:`.
- "skate" appears only in sprite file names (`sprocket_skate`) and code comments, which is fine. The visible text says "Slide".
- Code-only leftovers that are harmless: the `CRATER_W/H` constant names (`render.js:30`), `_magPop` (`render.js:180,234,893`, now the shield pop pulse), `_pebClock` (`world.js:298`). Rename them when convenient.
- Wrong-theme text outside the game: README.md and CLAUDE.md (P2-1, P2-2), and `storage.js:2` (P3-3).

## Test changes made (tests/ only)
- `tests/e2e/functional.js`:
  - `isolate()` no longer touches `w.magnet` / `_magnetAt`. It now drops any shield and count, so bonk tests run after 20+ pops stay valid.
  - The 5 magnet checks are replaced by a "no magnet left" check.
  - New `testShield` (19 checks: Normal, Easy and Hard; HUD pixel probes; absorb; bonus; persistence; reset on Restart and Play Again).
  - The layout HUD check uses the shield. The long run checks that a shield is earned, and its text says "the season changes".
  - Layout measurements wait for finite CSS animations to finish (`settle()`), which removes the flaky pop-overshoot FAIL.
  - New P3-1 check (How to Play fits a 16:9 desktop window).
- `tests/e2e/mobile_qa.js`: removed `w._nextMagnet`.
- `tests/e2e/mobile.js`: added the 844×390, 390×844 and 1024×768 devices; renamed the `_night` screenshot to `_winter`.
- `tests/e2e/smoke.js`: magnet comments now say shields.
- Screenshots: `tests/out/functional/16_shield_meter_9.png`, `17_shield_on.png`, plus the existing sets.

## Coverage summary (all PASS)
Boot and every menu (title, How, Settings, Change Pictures, Pause, Game Over; back button and Esc). Keys (arrows, A/D, Space/↑/W/Enter/Shift; held key = one jump; buffered jump; no double jump). Mouse (follow, overshoot < 6 px, HUD hover/click, right-click jump, tap-jump vs long press). Touch (hold-steer, drag, second finger jump, quick tap, swipe ≠ jump, jump button, HUD and pause taps never steer, rotation, pointercancel, three fingers). Layout at 960×540, 1280×720, 1920×1080, 844×390 (DPR 2 and 3 with notch insets), 390×844, 1024×768 and 1366×1024. Pause and auto-pause on blur and visibilitychange, with audio suspend. Settings persist across reload. Best score per difficulty; test runs don't save. Restart lock and double-trigger: Enter/Space spam and double click start exactly one game. Change Pictures with generated PNG/JPEG via the real file chooser: transparent cut-outs, photo shape, a bad file gets a toast, a huge image is downscaled, pictures survive a reload, reset one and Reset all. Zero console errors in every suite.
