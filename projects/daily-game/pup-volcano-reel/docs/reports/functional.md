# Functional QA report: Gizmo's Apple Splash

Date: 2026-12-19. Tester: functional QA agent (report only, no `game/` edits).

## Results

| Suite | Command (from the project folder) | Result |
|---|---|---|
| Functional e2e (rewritten for this game) | `node tests/e2e/functional.js` | **368 passed, 0 failed** (288 s, exit 0) |
| Unit | `node tests/unit/run.js` | **43/43 passed** (5 s) |
| Smoke | `node tests/e2e/smoke.js` | **pass**, no console errors (stats: 1 game, score 330, max combo 16) |
| Mobile extras | `node ../../../shared/daily-mobile/test_extras.js .` | **EXTRAS PASSED** (27 checks: volume slider, Score Card, 4 device layouts, zero console errors) |
| Windows wrapper | `gofmt -l app/`, `bash -n tools/build.sh`, reading the code | clean. Could not cross-compile here: no network for the `go-webview2` module (an environment limit, not a game bug) |

The first full run had 4 failures. All 4 were mistakes in the test, not in the game: desktop windows with a mouse were held to the 32 px finger-size rule, and the gauge box counted the transparent top of `gauge.svg`. I fixed the test. The real findings behind them are P3-3 and P3-4 below.

The suite exits non-zero when any check fails (the first run exited 1). You can run one section by passing part of its name, for example `node tests/e2e/functional.js gravity`.

### What `tests/e2e/functional.js` now covers
- **Boot**: title and document title "Gizmo's Apple Splash", the title demo bot, HUD hidden, best score. It also checks that no old-game words (Bloop, shell, Inky, puffer, Reef, submarine, Kelp, …) appear in the page text, titles, aria labels, alt text or picture-slot names, and that no old asset names are used.
- **Menus**:
  - Title, How to Play, Settings and Change Pictures with the mouse, with the keyboard (Enter / Space / Esc) and with touch, including the ghost-click guard.
  - Pause: Esc, P, the HUD button, Resume, Restart, Settings from Pause, Main Menu.
  - Game over: the stats line ("Apples, Best streak, Crab snips, Reached: Lagoon Dock"), Play Again, Menu, and the 0.7 s restart lock for mouse, Enter, Space and touch.
  - Score Card (extras.js): opens, shows a picture, closes with Close and with Esc, and starts no new game.
- **Input**:
  - Hold to sink with Space, ↓, S, the mouse and one finger. A second key or finger keeps the hold. The right mouse button does nothing.
  - One reel tap per click, Space, Enter, ↓ or touch. Key auto-repeat and HUD taps during the reel count as no tap.
  - A real hook-and-reel using timed Space presses.
  - Window blur and a hidden page auto-pause.
- **Rules**:
  - Good taps move the apple 1 step. A Perfect tap moves it 2 steps and adds +5. A slip drops it half a step. Three slips and the apple escapes. The green zone jumps after each tap.
  - Points: red 10, green 20, yellow 30, gold 50 (catch event `bonus` 0). Only-Perfect reels score 10 + 5 per tap.
  - Catch counters work, and the caught apple is gone from both `items` and `tosses`. `spawnGold` works.
  - A floor clear moves to the next floor, gives back +1 line (never more than 3), and sends `levelUp` then `gravityShift {1 → 0.7}` with the "Gravity shift!" banner. The floors loop.
  - A crab bump snaps the line. The new line is safe for a moment. Crabs ignore the claw while reeling.
  - Game over at 0 lines. Esc or blur during the death moment does nothing. Best score is kept per difficulty (`gas:best_normal`, `gas:best_easy`), and Reset best asks "Sure?" first.
- **Streak (combo)**: counting, breaks on a slip, escape or snap, and carries over after a catch. A streak of 5 changes no rule. The Inky API is fully gone.
- **Gravity (the twist)**:
  - `gravityZone [1, 0.7, 1.3, 0.5]`, blend time 2.5 s.
  - For levels 2–6 (including the loop): the right target, a smooth one-way blend (step < 0.0045), the target reached within 3 s, `levelUp` followed by `gravityShift {from, to}`, and `getState().gravity` agreeing.
  - `gravityAt()` predicts correctly.
  - Measured claw sink speeds are in the right order (1.3 > 1 > 0.7 > 0.5). The heavy/moon ratio is about √(1.3/0.5), and each speed is close to `clawTerms(g)`.
- **Toss**:
  - One toss per catch, with T = 0.62 s at 1×, 0.877 s at 0.5× and 0.544 s at 1.3×, and G = 900·g.
  - The arc rises above both ends and lands exactly on `basketX/basketY` (`tossLand`).
  - Gizmo hops about 20.6 / 41 / 16 px at 1× / 0.5× / 1.3×.
  - In real time, "+30" pops above the basket and the HUD shows the new score.
- **Gauge**: it pops on a shift, the label reads "… × gravity", and the needle settles at 0.5. The banner shows "Starry Lookout" with the tag "Gravity shift! 0.5× · moon-floaty".
- **Current**: unchanged scaffold checks.
- **Levels**: real catches on all floors plus the loop. Each floor change updates visuals, weather, audio and banner, shows the shift tag, and sets the right gravity target.
- **Settings**:
  - Sound, music and difficulty survive a reload.
  - `?mute=1` and `?diff=easy` are never saved.
  - Volume slider and ± buttons (`gas:volume`), plus full screen and F11.
  - Every localStorage key starts with `gas:`.
- **Change Pictures**: generated PNG/JPEG images loaded with `setInputFiles`, a non-image file, a broken PNG, an opaque PNG, and a 6000×4000 photo (shrunk to 1600 px for backgrounds and ≤512 px for characters). Also the shape toggle, per-card reset, reset all, survival across a reload, and the custom background actually being drawn.
- **Layout**:
  - Sizes: 960×540 and 1280×720 (desktop), 844×390 and 390×844 (DPR 3, touch, simulated notch), 1024×768 and 1366×1024 (DPR 2).
  - Checks: canvas, HUD, score plate, level pill, gravity gauge (no overlaps), basket, reel meter, the claw's reachable area, and every panel fitting the screen with tappable buttons.
  - Live rotation from landscape to portrait.
- **Other**: 30 fps low-power mode. A 50 s run at ×16 with the bot: 13.5 simulated minutes, level 17, all 4 gravities seen, gravity always within 0.5..1.3, ≤ 1 toss in the air, ≤ 90 particles, no errors. Every requested `file://` asset exists.

### Grep of the shipped `game/` for old-game words and 404s
- **Words players can see**: none. Every hit is an internal id or a comment (`taffy`, `SHELL` map name in `assets.js:13`, the `reef.svg` layer name, the `windsock` comment in `render.js:743`). DESIGN.md says these internal ids are kept on purpose.
- **Missing files**: none. All assets, all particles, the 4×5 level layers and `assets/icons/*.png` load. The icons are new; they differ from the sub-reef-reel ones.
- **Manifest and index.html**: name, short name, description, theme and apple title are all for Apple Splash. Extras uses `data-prefix="gas:"` and `storage.js` uses `PREFIX = 'gas:'`.

### Windows wrapper review (`app/main.go`, `tools/build.sh`)
- `main.go` listens on `127.0.0.1:47697` and keeps data in `%APPDATA%\GizmosAppleSplash\data`. WebView2 data goes in `%LOCALAPPDATA%\GizmosAppleSplash\WebView2`. The single-instance mutex is `Local\GizmosAppleSplash.SingleInstance`, the window title is "Gizmo's Apple Splash", and the browser fallback message names the game. The store key regex (`^[a-zA-Z0-9_\-]{1,64}$`) fits `storage.js`, which sends keys without the prefix to the native store.
- `app.manifest` uses name `GizmosAppleSplash`. `go.mod` module is `gizmosapplesplash`.
- `build.sh` builds `dist/GizmosAppleSplash.exe` and its syntax is OK. The `.gitignore` files cover `app/web/`, `build/`, `dist/`, `tests/out/` and `tests/visual/out/`.

## Issues

No P1 issues. Everything a player can do on the web build works and passes.

### P2-1: README.md still describes the old game (Bloop's Reef Reel)
- **Repro:** open `README.md`.
  - Line 1 is the title "Bloop's Reef Reel".
  - Line 3 tells the story of the submarine, seashells, Inky and the Reef Tower.
  - Line 8 says the build makes `dist/BloopsReefReel.exe` and saves to `%APPDATA%\BloopsReefReel\data`.
  - Lines 17–23 give shell scores, the Inky combo rules, pufferfish, and floors Sandy Cellar / Kelp Lobby / …
  - Lines 28–30 say the tests cover Inky.
- **Why it matters:** this is the page people see on GitHub. The exe name, data folder and rules are all wrong for this game.
- **Fix:** rewrite README.md for Gizmo's Apple Splash:
  - Pitch and controls from REQUIREMENT.md.
  - Scores red 10 / green 20 / yellow 30 / gold 50, +5 per Perfect.
  - Gravity per floor: Lagoon Dock 1×, Banana Loft 0.7×, Hot-Spring Terrace 1.3×, Starry Lookout 0.5×. Explain the gauge and the toss.
  - Crabs; `GizmosAppleSplash.exe`, port 47697, `%APPDATA%\GizmosAppleSplash\data`.
  - Test list: unit 43, smoke, functional (~5 min, covers gravity, toss and gauge).

### P2-2: project `CLAUDE.md` still describes Bloop's Reef Reel, and its prefix and port are wrong
- **Repro:** `CLAUDE.md` lines 1–4, 13–14 and 19–20 say:
  - "Bloop's Reef Reel", "Inky", "pufferfish".
  - storage prefix `brr:` and `extras.js` loaded with `data-prefix="brr:"`.
  - exe `BloopsReefReel.exe`, port 47637.
- **What the code really uses:** `gas:` (`game/js/storage.js:7`, `game/index.html` extras tag), port 47697 (`app/main.go:212`), `GizmosAppleSplash`.
- **Why it matters:** every agent reads this file first, and it is the project's rule book. An agent following it could switch the prefix back to `brr:`. That would share save data with sub-reef-reel on the same GitHub Pages site, and the tests would then fail.
- **Fix:** rewrite it from DESIGN.md:
  - Name and goal: the gravity twist.
  - Internal ids: `taffy` = Gizmo, `flake` = apple (berry/lime/grape/gold = red/green/yellow/gold), `gummy` = crab.
  - Prefix `gas:`, exe `GizmosAppleSplash.exe`, port 47697, data `%APPDATA%\GizmosAppleSplash\data`.
  - Scaffolded from `../sub-reef-reel`.

### P3-1: DESIGN.md and MECHANICS.md give a different basket position from the code
- **Repro:** the docs say the basket's bottom centre is at `holeX − 118` and the rim is 30 px above `surfaceY`. See `docs/DESIGN.md:72`, `docs/MECHANICS.md:20`, `:94` and `:135`. The code uses `CONFIG.basketDX = -150` and `basketRimUp = 26` (`game/js/world.js:87-88`).
- **Impact:** in the game, the toss and the drawing agree, because both read `layout.basketX/basketY`, and the tests read the layout too. But the docs mislead anyone who tunes the arc. MECHANICS.md:94 says "the basket at holeX − 118 is behind Gizmo", which is no longer true.
- **Fix:** change the docs to −150 / 26 and recheck the note on line 94. Or, if −118 / 30 was the intended design, change the CONFIG values instead.

### P3-2: some sounds and an audio hook are wired up but never used
- **Repro:**
  - `game/js/audio.js:137-138` defines the `combo` and `comboBreak` sounds. `game/js/main.js:268-288` (`handleEvents`) has no case for `combo` or `comboBreak`, so they never play.
  - `main.js:285` calls `A.setGravity && A.setGravity(e.to)`, but `PR.Audio` has no `setGravity`, so it does nothing.
- **What DESIGN says:** §5.1 says the combo stays as "a streak stat + click pitch". §7 says "tempo follows gravity a little" (today the tempo only changes per zone through `ZONE_MUSIC`).
- **Fix:** either add `case 'combo': if (sound) A.play('combo', { combo: e.combo }); break;` and the same for `comboBreak`, or delete the two sounds. Then either add `setGravity(g)` to audio.js (scale the music step time by `1/√g`, clamped) or remove the call.

### P3-3: on desktop with a mouse, some Change Pictures and Settings buttons are small
- **Repro:** open the game at 960×540 with no touch and look at Change Pictures:
  - The "Whole picture / Round" shape buttons are **19 px** tall.
  - Choose… and Reset (`.btn-tiny`) are **25 px**.
  - In Settings, the difficulty buttons are 31 px and Reset is 25 px.
- At 1280×720 the shape buttons are 27 px. On touch devices the `body.touch` rules make them ≥ 40 px, which passes.
- **Why it matters:** touch detection uses `(pointer:coarse)` (`main.js:8`). A Windows touch-screen laptop with a mouse attached, or the exe, gets the small sizes.
- **Fix:** in `game/css/style.css`, give `.slot .shape button` and `.btn-tiny` `min-height: 30px` outside the touch block (lines 51 and 140). The touch rules at lines 233 and 257 stay as they are.

### P3-4: in portrait (390×844) the gravity gauge's rim touches the level pill
- **Repro:** at 390×844 the gauge's visible top (the rim arc, svg y 10) sits about 0–1 px under the compact level pill. See `tests/out/func_iphone_portrait_390x844_play.png`.
- **Cause:** `pillRect()` in `game/js/render.js:796` still sizes the pill from the old combo-widget plate, `sockTop = comboPos(w)[1] − 21·SC − 2`. The gauge is drawn from `cy − 30·SC` (`render.js:474`), with its rim from about `cy − 22.5·SC`.
- **Fix:** `sockTop = this.comboPos(w)[1] - 24 * SC - 4` (the rim plus a 4 px gap). The pill height shrinks by a few px; `PK` already scales the text.

### P3-5: tests and sim reports still use old-game words
- **Where:** `tests/unit/run.js:577, 582, 636, 675` ("shell", "puffers") and `tests/sim/playtest.js:210, 307`. The latter prints "puffer" and "golden shell" in the generated `tests/sim/results/*.md` tables.
- **Impact:** players never see these, but the reports the user reads do.
- **Fix:** rename to apple and crab. I fixed the header comment in `tests/e2e/smoke.js`. I left `tests/sim/` alone because other agents have files in progress there.

### Notes (not bugs)
- The "Gravity shift! 0.5× · moon-floaty" tag sits across the banner's top edge, and at 960 wide its text is shrunk to fit (`tests/out/func_gravity_banner.png`). It is readable. Visual QA should judge it.
- Balance (for the playtest agent): at ×16 the skill-0.9 bot on Easy, the first-run default, never lost a game in 13.5 simulated minutes and reached level 17.
- I could not compile the exe here (no access to proxy.golang.org). `build.sh` step 1 must run before `go build`, because of `//go:embed all:web`.
