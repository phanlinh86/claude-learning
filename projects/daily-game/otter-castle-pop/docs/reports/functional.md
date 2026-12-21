# Functional QA — Tilly's Firefly Tower (2026-12-21)

Tester: functional QA agent (report-only; changes only in `tests/` and this report).

## Totals
| Suite | Result |
|---|---|
| `node tests/unit/run.js` | **27 passed, 0 failed** |
| `node tests/e2e/functional.js` (full, 62 s bot run) | **353 passed, 4 failed** (the 4 are real game bugs, listed below) |
| `node tests/e2e/mobile.js` | **179 passed, 0 failed** |
| `node tests/e2e/mobile_qa.js` | **78 passed, 0 failed** |
| `node tests/e2e/smoke.js` | pass, no console errors |
| `node shared/daily-mobile/test_extras.js projects/daily-game/otter-castle-pop` (repo root) | **29 PASS, EXTRAS PASSED** |

Long bot run at speed 16 (62 s): 1 game finished and auto-restarted, best level 10 (lap 3), max fx 37, max weather
particles 110 (< 180), max items 4, max texts 6, no runtime errors. 36 magnet bubbles came up and 35 were popped. Two magnet
bubbles were never alive at once, and no magnet bubble came up while the magnet was on.

## What the suites cover now (changes to the tests)
- **functional.js**: all shield checks are gone. The new `magnet` group has 24 checks:
  - Config and state: `magnetDur` is 7 / 9 / 6 for Normal / Easy / Hard; `getState().magnet {t, dur}` and `magnets` are correct.
  - Hook and events: `TFT.debug.giveMagnet()` fires a `magnet {dur,x,y}` event and increments `run.magnets`.
  - HUD: the timer ring is shown only while the magnet is on. It empties over time and disappears after the `magnetend` event. The magnet is drawn over Tilly's head.
  - Pull: bubbles curve in and pop on Tilly, stay under `magnetMaxV`, and are pulled in the air too. Bubbles outside `magnetR` are not pulled, and pumpkins are not pulled.
  - Pumpkins still bonk while the magnet is on (it is not a shield).
  - The magnet ends on a level clear and on `gotoLevel`. Its timer is frozen while paused. Restart resets it.
  - Natural magnet bubbles appear, never two at once.

  Other new checks:
  - Scoring: a magnet bubble pop counts for streak and score but not for the jar. An escaped magnet bubble keeps the streak, and its "Streak lost" popup is checked too.
  - Text: floor names and no old-game text in the DOM. Banner names match DESIGN §9, and the "Up the stairs!" banner is checked.
  - Game over: the "Reached" floor name.
  - Custom pictures: slot names match the floor names.
  - Storage: every saved key has the `ocp:` prefix.
  - Layout: the HUD is measured with the magnet timer on.
  - Long run: magnet bubbles appear, the bot pops them, and `getState().magnet` stays sane.

  Fixed one false alarm: the banquet "original sky" probe now checks for the exact custom colour, because the banquet wall is itself a wine-purple.
- **mobile.js**: fixed stale wording. New checks on every device: giveMagnet shows the HUD timer inside the safe area without overlapping the score, jar or buttons, and the Floor 2–4 banner names are right. Extra checks run Easy (5 hearts) with the magnet at 375×667, 390×844 and 844×390.
- **mobile_qa.js**: new checks:
  - A ×8 bot run on 4 devices: magnet bubbles come up and get popped, and the HUD timer is sampled to confirm it shows only while the magnet is on.
  - The manifest and index.html have no old-game text.
  - `data-prefix="ocp:"` is set, and every key saved on a phone has the `ocp:` prefix.
- **smoke.js**: comment "shields" changed to "magnets".

## Issues

### 1. P2: Game over shows the old arctic floor names ("Reached: Cellar Thaw")
- Repro: play, lose all hearts on floor 1. The game-over stats say `Reached: Cellar Thaw`. Later floors would show "Midnight-Sun Banquet", "Clock Tundra" or "Polar Night".
- `game/js/main.js:8`: `const ZONES = ['Cellar Thaw', 'Midnight-Sun Banquet', 'Clock Tundra', 'Polar Night'];` (half-renamed leftover of the sister game's seasons).
- Fix (use the DESIGN §9 names; better, reuse the renderer's table):
```js
// main.js:8
const ZONES = ['Candle Cellar', 'Banquet Hall', 'Clockwork Attic', 'Moonlit Belfry'];
```
- Test: `functional.js` → `over: "Reached" names the castle floor`.

### 2. P2: An escaped magnet bubble shows "Streak lost" and resets the run streak counter, but the streak was kept
- Repro: build a streak of 3 or more, then let a magnet bubble float away. The world keeps `combo` (correct, DESIGN §5.1), but a "Streak lost" popup appears and `Game.run.combo` drops to 0. So the HUD says one thing and the popup says another.
- `game/js/main.js:341`: `case 'escape': e.lost = run.combo; run.combo = 0; …` runs for every kind. The world emits `combo: 0` for magnet escapes, but `e.lost` overrides it (`render.js:172` takes `Math.max(e.lost, e.combo)`).
- Fix:
```js
case 'escape':
  if (e.kind !== 'magnet') { e.lost = run.combo; run.combo = 0; }
  if (sound) TFT.Audio.play('escape');
  break;
```
- Test: `functional.js` → `score: an escaped magnet bubble shows no "Streak lost" popup`.

### 3. P3: "Up the stairs!" between floors (DESIGN §9) is not implemented
- Repro: fill the lantern jar. You see "Lantern jar full!" then "Floor clear!" and then the new floor banner, but the text "Up the stairs!" never appears (the string is not in `game/`).
- `game/js/render.js:199-204` (`case 'cleared'`).
- Fix (show it during the clear → next-floor crossfade):
```js
case 'cleared':
  …
  this.texts.push({ text: 'Up the stairs!', x: 480, y: 336, life: -1.0, max: 1.4, size: 28, color: '#ffe8b0', big: true });
```
  (`life` starts negative so it comes in after "Floor clear!". If the text drawer does not support a delay, push it from `update()` when `world.state === 'cleared' && world._stateT > 1`.)
- Test: `functional.js` → `level: "Up the stairs!" shown between floors`.

### 4. P3: The Change Pictures cards use different floor names
- The cards say "Clock Attic" and "Moon Belfry", but the banners, How to Play and README say "Clockwork Attic" and "Moonlit Belfry".
- `game/js/assets.js:31-32`.
- Fix:
```js
{ id: 'bg_clock', name: 'Clockwork Attic', kind: 'bg', season: 2 },
{ id: 'bg_belfry', name: 'Moonlit Belfry', kind: 'bg', season: 3 }
```
  Check the 390-px custom card still fits; `ui.js:151` uses the full name as the title.
- Test: `functional.js` → `custom: background card names match the floor names`.

### 5. P3 (code only, not user-visible): leftover comments from the arctic game
- `game/js/render.js:94` "the ice floor Tilly may use", `render.js:423` "far hills / icebergs".
- `game/js/main.js:221` "cellar-leg jump": the search-and-replace "hind" → "cellar" turned it into nonsense.
- Several comments still say "he/his" for Tilly (`render.js:890`, `render.js:151` area).
- Fix: reword the comments ("the floor", "far props", "jump keys", "she/her").

## Leftover text check (shipped files)
I searched index.html, ui.js, render.js texts, assets.js, audio.js, extras.js and manifest.webmanifest for: Sprocket, robot,
arctic, ice, snow, gem, crate, season, shield, aurora, `pap:`.
- User-visible: only issues 1 and 4 above. "snowy Moonlit Belfry" (index.html:94) is intended, because the belfry is snowy.
- Internal names only: `season` / `SEASONS` / `setSeason` / `warmSeason` / `TFT.Audio.season` / `SEASON_MUSIC` and `CRATER_W`. These are code names inherited from the sister game. They are never shown to the player, and renaming them is optional.
- `ocp:` is used everywhere (`storage.js`, `extras.js` data-prefix). Neither a desktop session nor a phone session wrote any `pap:` key.

## Review of `app/main.go` + `tools/build.sh`
- `app/main.go` is the sister game's wrapper with only the names changed (a diff after renaming is empty). gofmt is clean. `go vet` could not run because there is no network to download the module. It checks out:
  - It uses port **47699**. No other daily game uses it: the others use 47695–47698, and robot-oasis-run uses 47671/81/91/47701.
  - Names: the window title is "Tilly's Firefly Tower". The data folder is `%APPDATA%\TillysFireflyTower\data` and WebView2 uses `%LOCALAPPDATA%\TillysFireflyTower\WebView2`.
  - Store keys are checked against `^[a-zA-Z0-9_\-]{1,64}$`, with a 12 MB value cap and atomic tmp+rename writes.
  - Origin check: an `Init` script registered after the `Bind` calls deletes the `ffStore*`, `ffFullscreen` and `ffQuit` bindings and goes back home on any other origin. The origin comes from `ln.Addr()`, so it is also correct when the code falls back to a random port.
- Note (P3, inherited): if 47699 is busy and WebView2 is missing, the browser fallback opens on a random port. localStorage is per-origin, so saves in that fallback do not carry over between runs. This is acceptable and already documented in the code comment.
- `tools/build.sh`:
  - It outputs `dist/TillysFireflyTower.exe`, and the `app.manifest` assemblyIdentity is `TillysFireflyTower`.
  - It runs from the project root through `cd "$(dirname "$0")/.."`.
  - `app/web/`, `app/icon.ico`, `app/*.syso`, `build/` and `dist/` are all in .gitignore.
  - No issues.

## Files changed
- `tests/e2e/functional.js`, `tests/e2e/mobile.js`, `tests/e2e/mobile_qa.js`, `tests/e2e/smoke.js` (comment), this report.
