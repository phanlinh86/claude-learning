# Functional QA: Bonbon's Candy Chime Tower (2026-12-28)

Suite: `tests/e2e/functional.js`, rewritten for this game. It used to check the inherited magnet, cupcakes, Tofu, Zib and planets.
Run: `node tests/e2e/functional.js [section]` (Playwright Chromium with `--allow-file-access-from-files`, on `file://`). It exits 1 if any check fails, and saves screenshots to `tests/out/func_*.png`. `LONG_RUN_S` sets the long-run length (default 60 s real time, ≈16 simulated minutes).

## Result

**454 passed, 5 failed** (459 checks, ≈8 min). All 5 failures are real issues in the game or app files, listed below. No test-harness failures. Zero console errors in every section.

| Section | Pass | | Section | Pass |
|---|---|---|---|---|
| static (Go wrapper, iOS meta, assets, leftovers) | 21/24 | | gold (golden note) | 29/29 |
| boot | 9/9 | | zones (4 seasons + loop) | 9/9 |
| menus | 23/23 | | hearts | 9/9 |
| extras (volume, full screen, Score Card) | 16/16 | | pause | 12/12 |
| input (keys, mouse, focus, 0.7 s lock) | 24/24 | | settings | 11/11 |
| pointer | 8/8 | | storage keys / test flags | 9/9 |
| touch | 11/11 | | best per difficulty | 10/10 |
| rules (ledger, goal) | 15/15 | | pictures (7 slots) | 24/24 |
| rules2 (combo cap, notes, Encore cap) | 7/7 | | seasons look | 5/5 |
| melody (land.note) | 11/11 | | layout (7 sizes, DPR 1–3) | 153/155 |
| safe area + rotation | 28/28 | | long run ×16 | 10/10 |

Shared mobile layer: `node shared/daily-mobile/test_extras.js projects/daily-game/penguin-candy-chime` → **EXTRAS PASSED (28/28)**.

### What is covered (highlights)
- **Scoring ledger.** Each block that stays is +10. A perfect adds +10×min(combo,5); checked at combo 1, 2, 5, 6 and 10. A note is +5. A golden note is +25 and +5 notes. Goal bonus = 100×(zone+1)×(loop+1): 100/200/300/400, and 600 on level 7. Over a full level the score matches the event ledger exactly.
- **Encore.** Every 10 notes gives +1 heart. At full hearts, `gained:false` and no heart is added. The leftover notes are kept. A golden note caught at 7 notes gives exactly one Encore, and the `gold` event comes before the `pie` event.
- **Melody.** `land.note` is 0,1,2,3,4 over stays, for both perfect and off-centre landings. Misses carry −1 and do not move the index. `songIdx` and `crate.note` agree. The land sound gets the same note and zone. Each season has a 16-note song (note 16 wraps back to note 0), and the 4 songs differ. The index resets on `gotoLevel` and after a natural goal.
- **Golden note.** `spawnGold()` makes one floating note over the drop path; a second call returns null. The figure-8 amplitude measures 0.450 / 0.180 unit, and it banks at most 0.18 rad. It was caught for real: the game's own `predictLanding().gold` said the block would catch it, and it did (no pin fallback was needed). After 1 new block it still floats with life 1. After the 2nd block it fires `goldGone`, enters `leaving`, and is removed within 0.8 s with no penalty. Reaching the goal sends it away too. Natural spawns on Easy and Normal: never during a level's first 2 blocks, never more than 1 floating, gaps ≥ the cadence, and spawns = caught + gone + alive.
- **Seasons.** Spring → summer → autumn → winter → spring (round 2) with a perfect bot. Goals 10/12/13/15/11. Trill appears ×4. Scene, weather (petal/bubble/leaf/snow) and music zone all switch. Gravity and swing speed ramp up.
- **Input.** Click, tap, pen, Space, Enter, ArrowDown and S each drop exactly one block. Holding a key (key repeat) drops only one. HUD, Pause, toast and title taps never drop. Mouse-clicking Play or Resume does not leave focus on the button (Space drops; it does not re-click). The 0.7 s restart lock works for Enter, Space, Play Again and Menu. Enter on a focused Menu button goes to the menu. Esc or P pause and resume, and are ignored during the game-over delay. M mutes.
- **Storage.** Every key uses the `bcc:` prefix, and settings hold only sfx/music/muted/difficulty. `?mute=1` and `?diff=` are never saved. Corrupt JSON, a NaN best score or an unknown difficulty fall back to defaults. The best score is saved per difficulty, including mid-run difficulty changes and `?diff=hard` runs.
- **Pictures.** All 7 slots tested through the picker, the preview tap and `setInputFiles('#filePick')`. Text file and broken PNG give a friendly toast and store nothing. A 4000×3000 image becomes a 1600×1200 JPEG for backgrounds and ≤ 512 px for sprites. Round shape, per-card reset, Reset all, and survival across a reload all work. Each season draws its own picture.
- **Layout and safe areas.** Tested at 844×390@3, 390×844@3, 1024×768@2, 1366×1024@2, 820×1180@2, 1024×1366@2 (all `hasTouch` + `isMobile`) and 1280×720@1. Canvas, HUD, gondola swing, tower top and the golden note's figure-8 are all on screen. Panels fade under the gondola. Buttons are ≥ 44 px tall. No panel overflows. With simulated notch insets the HUD stays inside the safe area. There is no rotate prompt, which is correct: both orientations are supported. Rotating mid-drop and while paused works.
- **Long run (×16, skill 0.5, autorestart).** 15.7 simulated minutes, 5 games, levels up to 6, 6 golden notes caught. At most 99 weather particles (limit < 140), 10 fx, 15 crates, 1 golden note and 3 notes alive at once. No errors, never stuck.

## Issues

### P3-1: `app/app.manifest` still names another game ("Bao's Arctic Reel")
- **Repro:** `app/app.manifest:3-4` has `name="BaosArcticReel"` and `<description>Bao's Arctic Reel</description>`. `tools/build.sh` embeds this file into `BonbonsCandyChime.exe`, so Windows (file properties, the compatibility assistant) would show the wrong game. The same copy also sits in panda-rooftop-stack and other games.
- **Test:** `static/app: app.manifest identity / description name this game`.
- **Fix:**
```xml
<assemblyIdentity version="1.0.0.0" processorArchitecture="amd64" name="BonbonsCandyChime" type="win32"/>
<description>Bonbon's Candy Chime Tower</description>
```

### P3-2: Lazy loading of season art still uses the planet names, so all 12 season SVGs block start-up
- **Repro:** `game/js/assets.js:117` has `const later = k => /^(mars|saturn|neptune)_/.test(k);`. The keys are now `summer_*`, `autumn_*`, `winter_*`, so nothing is deferred. All art (12 large level SVGs) loads before the title appears. `restLoaded` resolves at once and calls `prewarm(1)` straight away. No visual bug, because everything is already loaded, but iPhone start-up is slower than designed.
- **Tests:** `static: Assets.loadAll defers the later seasons' art` and `static: no leftover … planet names` (same root cause).
- **Fix:**
```js
const later = k => /^(summer|autumn|winter)_/.test(k);
```
After this fix, `prewarm(1)` really does run after the summer art arrives. `renderer.background()` already falls back to a plain sky if art is missing, and it re-renders only when the cache key changes. To be safe, also bump the cache once the deferred art arrives: `this.restLoaded = Promise.all(…).then(() => { this.restDone = true; BCC.Assets._ver = (BCC.Assets._ver || 0) + 1; … prewarm(1); })`.

### P3-3: Title icon is clipped at the top on a 1280×720 desktop window
- **Repro:** Open `game/index.html` in a 1280×720 window. `.title-wrap` starts at y = −18 px (the icon at −24 px, then −1u more from its bob animation). The top of Bonbon's badge is cut off. Cause: `game/css/style.css:162` `.title-wrap{margin-top:calc(var(--u)*-4)}`. Phones and iPads are fine because they have their own overrides (lines 242 and 305).
- **Test:** `layout 1280x720@1x: scrTitle fits the screen`.
- **Fix** (`style.css`, after line 162):
```css
@media (orientation:landscape) and (max-height:760px) and (pointer:fine){
  .title-wrap{margin-top:0}
  .title-icon{width:calc(var(--u)*7.5);height:calc(var(--u)*7.5)}
}
```

### P3-4: How to Play (desktop ≤ ~800 px tall): the sticky OK button covers the keyboard-hint line
- **Repro:** 1280×720 (also 1366×768), Title → How to Play. `#scrHow .menu{position:sticky}` (`style.css:327`) sits over the last line, "Space/↓/Enter drop · Esc/P pause · M sound · F11 full screen". That line is only visible if you scroll the panel. The panel overflows by about 48 px. On phones the kb-only line is hidden, so only the last card's bottom padding is overlapped there; it reads fine (see `tests/out/func_phone_land_844x390_scrHow.png`).
- **Test:** `layout 1280x720@1x: scrHow: the sticky "OK, let's play!" bar does not cover any text`.
- **Fix:** on short pointer screens, make the cards a little smaller so the panel no longer scrolls:
```css
@media (orientation:landscape) and (pointer:fine) and (max-height:820px){
  #scrHow .panel{padding-top:calc(var(--u)*1.6);padding-bottom:calc(var(--u)*1.2)}
  #scrHow h2{margin-bottom:calc(var(--u)*.8);font-size:calc(var(--u)*3.6)}
  #scrHow .how{padding:calc(var(--u)*.8)}
  #scrHow .how p{font-size:calc(var(--u)*1.32);line-height:1.28}
  #scrHow .small{margin:calc(var(--u)*.4) 0}
}
```

### P3-5 (info, no failing test): stale scaffold words and a shared fixed port
- `game/css/style.css:328` and `:331`: comments still mention "the magnet card" and "Tofu's … on the cream moon". Comments only; rename them for clarity.
- `app/main.go` uses fixed port 47701 (correct and unique as a primary port). `robot-oasis-run/app/main.go:215` also tries `47701` as its 4th fallback. If both exes run at once and Robot Oasis grabbed it, Bonbon falls back to a random port. That only matters for the browser fallback, whose localStorage origin would change. Optional: pick a port no other wrapper lists, or leave it as is.
- Score Card share link on `file://` is `file:///…/game/`, because extras.js uses `location.origin + pathname`. This is only relevant when testing locally. On GitHub Pages it is the real URL (test_extras saw `http://…`). No change needed.

## Go wrapper review (`app/main.go`), all OK apart from P3-1 and P3-5
Loopback only, on `127.0.0.1:47701` with a `127.0.0.1:0` fallback. Data goes to `%APPDATA%\BonbonsCandyChime\data` and the WebView2 profile to `%LOCALAPPDATA%\BonbonsCandyChime\WebView2`, with Debug off. Window title, message boxes and the single-instance mutex (`Local\BonbonsCandyChime.SingleInstance`) all use the game's name. The store writes atomically (tmp + rename), checks keys against `^[a-zA-Z0-9_\-]{1,64}$` on Set, Del and All, and caps values at 12 MB; every `bcc:` key the game writes passes the filter. MIME types are explicit. Fullscreen and quit run through `w.Dispatch`. The browser fallback strips `?app=1`. `go.mod` module is `bonbonscandychime`, and `tools/build.sh` produces `dist/BonbonsCandyChime.exe`. One leftover comment: `tools/build.sh:5` still says `# projects/daily-game/panda-rooftop-stack`.
