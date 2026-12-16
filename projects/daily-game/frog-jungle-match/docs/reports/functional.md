# Functional QA — Mango's Firefly Match (2026-12-16)

Suite: `tests/e2e/functional.js` (Playwright/Chromium, serves `game/` itself). Rewritten for this game: the fork's shield/Sora/Puffle/egg checks are gone. It now covers the day→night twist, fireflies and glimpses, apples and Lulu.

```
node tests/e2e/functional.js                 # everything, ≈ 15 min
node tests/e2e/functional.js --only=night,fireflies --long=60
```
Suites: `static boot input rules night fireflies pause settings focus custom layout long extras`.

## Result
**744 passed, 0 failed.** Two full runs in a row gave the same result (744/744). Screenshots are in `tests/out/functional/` and the summary is in `tests/out/functional/summary.json`.

| Suite | What it covers | Result |
|---|---|---|
| static | every file referenced by index.html and the manifest exists; extras tag `data-ns="MFM" data-prefix="mfm:"`; viewport meta | pass |
| boot | boot → title; the attract demo bot plays; How to Play / Settings / Change Pictures open, Back and Esc return; no leftover fork wording; a double-click on Play starts one game; Pause → Settings → back; Restart; Game Over → Menu | pass |
| input | mouse, touch (`hasTouch`, 844×390 @3x), keyboard (arrows/WASD/clamping, Space/Enter, auto-repeat, M); raw pointerdown for touch, pen and right button; taps during the deal or peek are ignored; clicks on Lulu, the stump or the stream do nothing; HUD buttons and the pause overlay never flip a card; no ghost clicks | pass |
| rules | +10 per match, 2 apples per match, `appleLand` ×2, +6 s time bonus (capped at the limit), free miss vs costly miss (Easy 1.5 / Normal 2 / Hard 3 s), "oops", Hard costly miss keeps 0.5 s, anti-mash missLock, clear → `levelClear` (not perfect) → Monsoon Rains 4×4 (220 s), morning again by "Go!", Lulu and Mango asleep at game over, panel stats, best saved, Enter / click spam → exactly one restart, Menu locked for 0.7 s | pass |
| night | target 0 during deal/peek; `tod` morning→afternoon→sunset→night; `dark` = 0.62·smoothstep(0.45,0.85,sun01), never above 0.62; the sky moves smoothly; `sunset` then `night` fire once per level; "Fireflies are out!" ribbon; moonlight +15 (`match.night`, `nightMatches`, pop text); `sunrise` event; **sun01 and dark decrease after a match**; no sunrise and no bonus in the morning; `?night=1` hook | pass |
| fireflies | none in daylight (≈12 s game time); at night they come from outside the board, rest on face-down cards, `card.glimpse > 0`, a glimpsed card becomes `seen = true`, `glimpse` events = `stats.glimpses`, at most 3 out; a miss with a glimpsed (never flipped) card is costly; tapping the card under a firefly sends it away; at dawn they all leave and are removed and glimpses fade to 0; ambient scenery fireflies appear at night; a new level sends them away | pass |
| pause | clock and sky frozen; Space and arrows do nothing; no time jump on resume; blur and visibilitychange auto-pause and stay paused; no pause on game over, during the nap or on the title | pass |
| settings | sound button and M; sfx/music/difficulty persist in `mfm:settings`; corrupted or wrong-typed settings fall back to safe defaults; `?mute=1` is never saved; best is saved per difficulty; bot / `?speed` / `?level` / `?night` / `debug.setSpeed` / `debug.setTimeLeft` / `debug.setBot` runs never save a best; every key uses the `mfm:` prefix; Reset best needs two taps and disarms after 3 s | pass |
| focus | Space/Enter on focused buttons do exactly one thing (sound button, Pause, Settings, Play, Resume, Restart, game-over Menu) | pass |
| custom | 3 slots (Mango, An apple pair, Jungle) with default previews; .txt file and corrupt PNG get friendly errors and save nothing; PNG apple becomes a round sticker; JPEG hero → round, transparent PNG hero → whole, Round button; a 4000×3000 (≈ 6 MB) photo is downscaled to ≤ 1600 px and stored under 1.5 MB; the custom apple appears as a pair, is drawn, and can be matched; custom hero and background are drawn; pictures persist after reload (the title demo uses them too); Reset all and single Reset work; a full storage gives "Not enough room…" and leaves the slot unchanged | pass |
| layout | 1920×1080, 1280×720, 667×375@2, 844×390@3 (+notch insets), 390×844@3, 1024×768@2, 768×1024@2, 1366×1024@2, 1024×1366@2: every panel fits or scrolls with all buttons reachable; touch targets ≥ 30 px; no horizontal page scroll; every card is on screen and tappable at Blossom and Misty; the HUD never covers a card or overlaps the score / sun-clock / apple counter; the canvas HUD stays inside simulated safe areas; cards ≥ 40 px on landscape devices (≥ 28 px upright); taps still work at night; the rotate prompt appears only on upright phones while playing, freezes the game, can be dismissed for the session, goes away when the phone is turned, and never appears for the bot or on tablets | pass |
| long | bot at speed 16 for 60 s = **15.6 min of game time**, 81 seasons, no frame errors, particles ≤ 260, fx < 200, fireflies ≤ 3, sun/dark in range, sprite cache < 400, no memory blow-up, no best saved. A weak night bot (`skill=0.2&night=1`) at speed 16 gets glimpses, auto-restarts after 3 game overs, has no errors and saves no best | pass |
| extras | `node shared/daily-mobile/test_extras.js projects/daily-game/frog-jungle-match` run from the repo root: **28 passed, 0 failed, exit 0** | pass |

## Issues

### P2-1 — README.md still describes the old dragon game, and its play link points at the wrong game
- **File:** `README.md:3-12` (the link is on line 5).
- **Repro:** open README.md. It describes Sora, Puffle, eggs and the shield bubble, and links to `…/daily-game/dragon-cloud-match/game/`. Anyone following "Play" gets the old game.
- **Fix:** rewrite it from `REQUIREMENT.md`: Mango, apples, Lulu, day→night, fireflies, moonlight +5, no shield. Set the link to `https://phanlinh86.github.io/claude-learning/projects/daily-game/frog-jungle-match/game/`.

### P3-1 — CLAUDE.md is the fork's text
- **File:** `CLAUDE.md:1-34`.
- **Repro:** the header says "daily game, 2026-11-30". The Goal, Status and Stack sections describe Sora, eggs, the shield and Puffle, and the rules mention "Puffle's coo" and a "bubble bloop".
- **Fix:** update the goal, status (these QA numbers), stack (Mango's ballistic hops, flyers, `sun01`/`dark`, fireflies) and sound rules for this game. Agents read this file first, so stale text misleads them.

### P3-2 — `?night=1` skips the `night` / `sunset` events, so testers never see "Fireflies are out!"
- **File:** `game/js/main.js:266` (`case 'peekEnd': … this.world.setTimeLeft(this.world.timeLimit * 0.3, true)`).
- **Repro:** open `?night=1&autostart=1`. At "Go!" the board is already dark (`dark` ≈ 0.45), but the ribbon stays "Go!". The "Fireflies are out!" ribbon and the `night` sound never play, because `setTimeLeft(…, instant=true)` sets `sun01` outside `_stepSky`, so the threshold-crossing check never sees the crossing. Normal play is not affected: the suite checks that natural dusk fires `sunset` then `night` exactly once.
- **Fix:** in that hook, pass `false` instead of `true` (`setTimeLeft(limit*0.3, false)`). The sky then slides into night in about 1 s and both events fire. Or, in `World.setTimeLeft` with `instant`, set `_sunsetDone` / `_nightDone` and emit the events when the new `sun01` / `dark` is past the thresholds.

### P3-3 (balance note, not a bug) — a perfect player never loses on Easy
- **Where:** `game/js/world.js` DIFFICULTY.easy (`loopMin: 0.75`) together with `matchBonus: 6`.
- **Seen:** the skill-1 bot at speed 16 played 81 seasons (15.6 min of game time) with no game over. A child will never get there, but the run never ends for a strong adult.
- **Suggestion (playtester's call):** keep it as is for kids, or lower `loopMin` on Easy after year 3.

## Go wrapper review (`app/main.go`)
- **Bridge names match:** the Go side binds `mfStoreAll`, `mfStoreSet`, `mfStoreDel`, `mfFullscreen` and `mfQuit`. `game/js/storage.js` uses mfStoreAll/Set/Del. `main.js` uses `mfFullscreen` (setFullscreen) and `mfQuit` (quit); `ui.js` shows the Quit button only when `mfQuit` exists; `isApp` checks `mfStoreSet`. Signatures fit the JS: Set/Del return bool, and the JS treats `false` as a failure and rolls back the cache.
- **Keys:** every key the game and extras write (`settings`, `best_easy|normal|hard`, `img_hero|gem|wall`, `shape_*`, `volume`) matches `^[a-zA-Z0-9_\-]{1,64}$`. The 12 MB value cap is far above the ≤ 1.5 MB pictures. Writes are atomic (`.tmp` + rename).
- **Ports:** 49801/49811/49821/49831, then any free port. No other game in `projects/daily-game/*/app/main.go` uses these (the fork used 4830x), so the browser-fallback origin and its localStorage are not shared.
- **APPDATA folder:** `%APPDATA%\MangosFireflyMatch\data` (falls back to TEMP), and WebView2 data goes to `%LOCALAPPDATA%\MangosFireflyMatch\WebView2`. These match the module name `mangosfireflymatch`, the mutex `Local\MangosFireflyMatch.SingleInstance`, the window title "Mango's Firefly Match" (used by FindWindow for the single instance), `tools/build.sh` (`dist/MangosFireflyMatch.exe`) and the storage.js comment. No leftover "SorasSkyNest".
- **No issues found.** Small note: in the browser fallback (no WebView2) saves go to the browser's localStorage, not the file store. That is expected and is stated in the message box.

## Notes on the suite
- It reads only `MFM.debug` / `MFM.Game` and never edits `game/`. Runs started through `debug.setTimeLeft` / `setSpeed` / `setBot` are correctly tainted, so they never touch the best score.
- `--long=N` sets the real seconds of the speed-16 run (default 60 = about 16 min of game time).
- The only `INFO` lines are card-size readouts on desktop and the `?night=1` ribbon (P3-2).
