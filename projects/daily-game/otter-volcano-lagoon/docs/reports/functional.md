# Kiko's Volcano Lagoon — functional QA report (2026-12-02)

Scope: the web game in `game/` (fork of `../puffin-reef-parade`), the e2e suites, a perf check, and a short review of the Go wrapper.
Tester rule: only `tests/` and `docs/reports/` were changed. No game code was edited; fixes are proposed below.

## 1. Results

| Suite | Result | Time |
|---|---|---|
| `node tests/unit/run.js` | **33 / 33 pass** | 11.6 s |
| `node tests/e2e/smoke.js` | **PASS** (bot run, game over, no console errors) | ~20 s |
| `node ../../../shared/daily-mobile/test_extras.js .` | **EXTRAS PASSED** (Volume slider, Score Card, no console errors) | ~1 min |
| `node tests/e2e/functional.js` (full, 60 s long run) | **384 / 385 pass**, 1 fail = issue P2-1 | ~9 min |
| `node tests/e2e/mobile.js` (full, 180 s long run, 40 s loudness) | **111 / 112 pass**, 1 fail = issue P2-1 | ~8 min |

Both failing checks are the same real bug (the HUD score runs into the Pause button on portrait phones). I left them failing on purpose.

### What the updated suites now cover
`tests/e2e/functional.js` and `tests/e2e/mobile.js` were rewritten for this game. The puffin, the golden-star flow, the season names and the `bg_spring…bg_winter` slots are gone. "Flip" became "Dive".
- **Boot / menus:** every DESIGN §5.4 hook plus `setColor`, and `VL.BIOMES`. The golden star is off (`goldFirst ≥ 1e9`) in CONFIG and in every difficulty. The UI says "Dive" and has no "Flip", puffin, sea-star or season wording. Tested on Title, How, Settings, Custom, Pause and Game Over, with back and Esc navigation.
- **Input:**
  - Arrows and WASD, with eased turning and diagonals.
  - Mouse follow, plus a check that hovering the HUD does not steer Kiko.
  - Touch steering and dragging.
  - Dive by Space, Enter, right-click, a second finger and the Dive button. Auto-repeat is ignored, and nothing happens while recharging.
  - Ghost clicks, and the HUD while a finger is down.
  - Fingers held or lifted across pause, and the finger is released on rotation.
- **Scoring and colour (new):**
  - A matching star scores 10 + 2 × parade.
  - A wrong-colour star gives a `wrong` event and a boop. It is not picked up, costs no heart, and costs 0 points on Normal. Kiko wobbles (`oops`, ouch frame) and "Boop!" is shown. The star skids away, settles back to `idle` and stays inside the lagoon.
  - No boop while diving.
  - Hard costs −10 per boop (25 → 15), never below 0 (4 → 0). The event `points` value is the amount actually taken.
  - After `colorEvery` matching stars there is a `color` event with a new kind ≠ the previous one, and `colorLeft` resets. The "New colour" call-out, the flower pop and Old Puff's smoke appear.
  - The HUD badge star follows `w.color`. Its dots fill per star and empty after a change.
  - Recolour keeps at least `matchOnField` stars matching.
  - A loose star of another colour can be regrabbed.
  - Regrab = 5. Bonk = −1 heart and cuts the parade.
  - Song complete → bonus = hearts × 100 → next weather.
  - A new level emits `biome` → `color{prev:-1}`.
- **Golden star:** 30 s of bot play inside the scoring test, the 60 s @16× and the 180 s @16× runs give 0 gold events, 0 golden stars and 0 `stats.golds`.
- **Weather and wind (new `weather` test):**
  - All 4 levels: weather and background switch, and the ambient sprites match the level (glint/petal, drop, leaf/streak, snow/steam).
  - Wind is exactly 0 with no `gust` events outside Windy Cove, and no windsock is drawn there.
  - Windy Cove:
    - 2–6 gusts in 24 s.
    - |wind| ≤ windPush, and it changes by less than 1 px/s per 1/60 s step (no snap).
    - The windsock is drawn.
    - Kiko never leaves the lagoon.
  - Wind pushes Kiko by wind × dt without changing her heading.
  - Old Puff and the snowy volcano sprite are loaded.
- **Pause:** Esc/P, blur and tab-hidden pause automatically. Returning to the tab stays paused. Nothing happens during the death animation. Restart and Main Menu work.
- **Settings:** values persist after a reload. `?mute=1` is never saved, including after other settings change. Every key uses the `kvl:` prefix. Reset best works.
- **Best score:** saved per difficulty. A mid-run difficulty switch credits the difficulty the run started with.
- **Change Pictures (setInputFiles):**
  - 6 slots, `hero, note, bg_sunny, bg_rain, bg_wind, bg_snow` (titles Kiko / Star / 4 weathers).
  - A photo becomes a round sticker; a transparent PNG is kept whole.
  - `.txt` and corrupt PNG files get friendly errors.
  - 4000×3000 and 6000×4000 images are scaled down to ≤ 1280×720 in under 6 s.
  - Each weather level draws **its own** custom picture.
  - Reset one, Reset all, and survival across a reload.
- **Layout:**
  - Desktop sizes: 1280×720, 1920×1080, 1366×768 and 800×600.
  - Touch layouts at DPR 2–3: 390×844, 844×390, 820×1180, 1180×820, and in `mobile.js` 844×390, 390×844, 1024×768 and 1366×1024 with simulated safe areas.
  - The colour badge stays inside the safe area and clear of Pause, Sound and Dive.
  - Rotation in the middle of a game.
  - In bot runs everything stays inside the arena and no star sits under the Dive button.
- **Focus and double triggers:** a focused button + Space or Enter, the 0.7 s restart lock (measured in page time), and a double-clicked Play Again each start exactly one game.
- **Long runs:**
  - 60 s @16× (desktop) and 180 s @16× (iPhone landscape): 0 runtime errors, particles < 160 (max 75), fx ≤ 400 (max 68).
  - In the 180 s run the bot reached level 61 (all 4 weathers, many laps).
  - The skill-1 bot booped once in 571 stars.
- **Loudness:** RMS −24.3 dBFS, peak −5.1 dBFS, no clipping.
- **Console:** zero console errors in every page of both suites.

### Test notes
- `T.isolate()` now also sets `matchOnField = 0`. Otherwise `_fillNotes()` would recolour a lone wrong-colour test star to Kiko's colour, and she would pick it up. That is correct game behaviour, but it would hide the boop.
- The layout checks wait 700 ms after showing a panel. The `.panel` pop-in animation overshoots to scale 1.03, and a measurement at 350 ms caught it mid-animation as a false "panel outside the window".

## 2. Performance (bot play, headless Chromium, software GPU)
`work` = JS time inside `Game.frame` (sim + render), in ms. `interval` = time between rAF calls, in ms. In headless software compositing the interval is mostly compositor cost, so judge the game by `work`.

| Setup | Level | work p50 / p95 / max | interval p50 / p95 | backing store |
|---|---|---|---|---|
| 1920×1080 DPR1, adaptive on | Sunny | 0.9 / 3.8 / 7 | 16.7 / 33 | 1440×810 (adaptive dropped from 1920×1080) |
| | Rain | 0.8 / 3.5 / 8.8 | 16.7 / 33 | 1440×810 |
| | Wind | 1.3 / 3.2 / 9 | 16.7 / 33 | 1440×810 |
| | Snow | 1.3 / 9.8 / 101 | 16.7 / 50 | 1080×608 (second adaptive step: the spike is the re-pre-render) |
| | level change 1→2 | 1.2 / 9.6 / 76 | – / 67 (max 150) | |
| 1920×1080, `?adaptive=0` | Sunny / Rain / Wind / Snow | 1.2–2.6 / 3.2–6.5 / ≤ 23 | 33–50 / 50–67 | 1920×1080 |
| | level change | 1.3 / 3.2 / 16 | – / 50 | |
| 1366×1024 DPR2 touch, adaptive on | Sunny / Rain / Wind / Snow | 1.3–2.4 / 5.6–9 / 12–80 | 16.7 / 33–50 | 1162×871 → 960×720 |
| | level change | 1.8 / 10.7 / 65 | – / 50 (max 167) | |
| 1366×1024, `?adaptive=0` | Sunny / Rain / Wind / Snow | 1.6–6.9 / 8.5–15.3 / ≤ 20.5 | 50–67 / 67–100 | 2066×1549 (3.2 MP cap) |
| | level change | 4.4 / 10.8 / 15 | – / 83 | |

Conclusion:
- The game's own work is cheap: p95 is under 11 ms everywhere, and under 16 ms even at 3.2 MP.
- A level change costs no more than normal play when adaptive quality is off (max 16 ms).
- The only hitches (65–100 ms) are the adaptive-quality step-downs, which rebuild the cached background. This headless box triggers them because it has no GPU. On a real iPad they should rarely fire. See P3-4.
- Windy Cove is the busiest level (leaves + streaks + windsock), but only by about 1 ms.

## 3. Go wrapper review (`app/main.go`, `app/app.manifest`, `tools/build.sh`)
- Port `47636` is unique among the daily games (the reef game uses 47625). The data dirs `%APPDATA%\KikosVolcanoLagoon` and `%LOCALAPPDATA%\KikosVolcanoLagoon\WebView2` and the exe name are correct.
- Leftovers from the reef game: the window title and the message boxes still say **"Dottie's Reef Parade"**, and so do the header comment and the manifest `<description>` (P2-2). The `tools/build.sh` comment still names `puffin-reef-parade` (P3-3).
- I did not run `go vet` / `go build`: building needs `app/web`, which is outside this QA's write scope.

## 4. Issues

### P2-1 — HUD score overlaps the Pause button on portrait phones (fails 1 functional + 1 mobile check)
**Repro:**
1. On an iPhone, or an emulator at 390×844 / 375×667 / 320×568, start a game in portrait.
2. Score some points.
3. Even a 3-digit score (999) touches the Pause button. 4 digits (2480, 9999) clearly run under it (see the screenshot in the probe: "9999" is half hidden by ⏸).

Landscape and iPad are fine.

Measured (logical px, VW = 560):
- The gap between the colour badge and the Pause button is only ≈ 45–60 px.
- "9999" at 36 px is ≈ 90 px wide.
- At 390×844: score box 339–430 vs Pause left edge 415. At 320×568: 357–454 vs 387.

**Cause:** `game/js/render.js:804-808`. The new colour badge (`bs + 8` px) is placed between the hearts plate and the score. The score is centred in what is left of the gap, at a fixed size, so nothing keeps it out of the buttons. The 130 px song bar makes the plate wide even on phones.

**Fix:** make the song bar shorter on narrow screens, and shrink the score to fit the gap that remains:
```js
// render.js drawHud(): line 771
const hs = Math.round(26 * K), bw = Math.round((this.VW < 700 ? 92 : 130) * K), bh = Math.round(13 * K);
...
// render.js lines 804-808: replace the score block
const right = (this._hudBtn ? this._hudBtn.l : this.VW - 120) - 6, leftEdge = x0 + plateW + (w.color != null ? bs + 8 : 0);
let ss = Math.round(Math.min(36, 26 * K * 1.15));
const str = String(w.score);
g.font = '900 ' + ss + 'px ' + FONT;
let tw = g.measureText(str).width + Math.max(3, ss * 0.16);          // + stroke
const gap = right - leftEdge;
if (tw > gap - 8) { const k = Math.max(0.55, (gap - 8) / tw); ss = Math.round(ss * k); tw *= k; }
const cx = gap > 260 ? clamp(this.VW / 2, leftEdge + tw / 2 + 4, right - tw / 2 - 4)
                     : clamp((leftEdge + right) / 2, leftEdge + tw / 2 + 4, right - tw / 2 - 4);
this.text(g, str, cx, y0 + ss * 0.55, ss, '#ffffff');
```
If the score still does not fit at the 0.55 floor (5 digits on a 320 px phone), draw it on a second line under the hearts plate (`y0 + plateH + ss * 0.4`, left-aligned at `x0`). The arena already starts below the HUD band. The functional "HUD score/song never overlaps" check (score 88888) and the mobile check (score 2480) verify the fix.

### P2-2 — The Windows exe still says "Dottie's Reef Parade"
**Repro:** build with `tools/build.sh` and launch `KikosVolcanoLagoon.exe`. The title bar reads "Dottie's Reef Parade". Without WebView2, the fallback message box says "Dottie's Reef Parade opened in your web browser."

**Where:**
- `app/main.go`: lines 3, 167, 177, 200 and 210.
- `app/app.manifest`: line 4 (`<description>`).

**Fix:**
```go
const appTitle = "Kiko's Volcano Lagoon"
// line 3:   // Kiko's Volcano Lagoon — native Windows wrapper.
messageBox(appTitle, "Game files are missing: "+err.Error())        // 167
messageBox(appTitle, "Could not start: "+err.Error())               // 177
Title:  appTitle,                                                   // 200
messageBox(appTitle, appTitle+" opened in your web browser.\n\n...") // 210
```
```xml
<description>Kiko's Volcano Lagoon</description>   <!-- app.manifest:4 -->
```

### P2-3 — `README.md` and `CLAUDE.md` describe the reef game and link to it
**Repro:** open `README.md`. It says "Dottie's Reef Parade", "2026-11-17", the golden sea star, the four seasons and Flip. The play link points to `.../puffin-reef-parade/game/`. `CLAUDE.md` likewise says "Dottie's Reef Parade (daily game, 2026-11-17)", talks about season folders `biomes/spring|summer|…`, and has the reef play link.

**Where:**
- `README.md`: line 1, line 3 (pitch), line 6 (link), lines 12–21 (rules), lines 32/35/39 (the test and hook text mention the golden star, `projects/daily-game/puffin-reef-parade` and `goldNow()`), lines 49–50.
- `CLAUDE.md`: lines 1, 4, 7, 21, 30, 36 and 38.

**Fix:** rewrite both from `REQUIREMENT.md` and `docs/DESIGN.md`:
- Title "Kiko's Volcano Lagoon (daily game, 2026-12-02)".
- Play link `https://phanlinh86.github.io/claude-learning/projects/daily-game/otter-volcano-lagoon/game/`.
- Weather folders `biomes/sunny|rain|wind|snow`, colour matching instead of the golden star, and Dive instead of Flip.
- `test_extras.js projects/daily-game/otter-volcano-lagoon`.
- Hook text `VL.debug.setColor(k)` instead of `goldNow()`.

Set the test counts to unit 33/33, functional 384/385 and mobile 111/112 until P2-1 is fixed. After that they should be 385/385 and 112/112.

### P3-1 — "How to Play" needs a little scrolling on 16:9 desktops
**Repro:** at 1280×720, 1366×768 or 1920×1080, open How to Play. The panel hits its `max-height` (`calc(100dvh − 16px)`) and the content is 29–34 px taller than the panel (`scrollHeight 770` vs `clientHeight 740` at 1366×768). The bottom padding below "OK, let's swim!" scrolls, and a scrollbar shows. The fifth card (Old Puff) made the grid one row taller than in the reef game.

**Where:** `game/css/style.css:103-106` and `game/index.html:93`.

**Fix (pick one):**
```css
/* compact the how cards a bit on wide-but-short screens */
@media (min-aspect-ratio: 16/10) {
  #scrHow .how { padding: calc(var(--u) * .8); }
  #scrHow .panel h2 { margin-bottom: calc(var(--u) * .8); }
  #scrHow .how p { line-height: 1.28; }
}
```
or put the Old Puff card in the grid as a 2-column row with a smaller icon (`.how-gold .how-ico img{width:calc(var(--u)*4)}`).

### P3-2 — Leftover reef wording in code comments
- `game/js/render.js:56` ("sea star path"), `:124` ("touch Flip button"), `:521` ("summer light shafts"), `:542` ("one sea star"), `:598` ("autumn amber"), `:809` ("Flip charge").
- `game/js/render.js:10` ("winter darker/bluer").
- `game/js/world.js:86` ("flip (somersault toward the surface)").
- `game/js/bot.js:14,20`.

None of these is user-visible, so they are documentation only. Fix: rename to star / Dive / weather wording when the file is next touched.

### P3-3 — `tools/build.sh:5` comment names `puffin-reef-parade`
Fix: `cd "$(dirname "$0")/.."            # projects/daily-game/otter-volcano-lagoon`.

### P3-4 — Adaptive quality steps cause one-off 65–100 ms hitches (also at a level change)
**Repro:** run `?bot=1&autostart=1` in a slow (GPU-less) browser and record `Game.frame` time. Each `R.maxPx` step-down calls `R.resize()`, which rebuilds the cached background at the new size. That is one 65–100 ms frame. With `?adaptive=0` the maximum is 16–23 ms, including the level change.

**Where:** `game/js/main.js:329-335` (`adapt`).

**Fix (optional):** wait for a level change or the `cleared` celebration before stepping down. The background is redrawn then anyway:
```js
if (this._slowT > 1.5 && R.px > 1.01 && (!this.world || this.world.state !== 'playing' || this._slowT > 4)) { ... }
```
This is low priority: on a real iPhone or iPad the adaptive step should rarely trigger.

## 5. Files changed by this QA
- `tests/e2e/functional.js`:
  - New `weather` test.
  - Colour, boop, Hard, colour-change, HUD-badge, recolour and no-gold checks.
  - Slots for the 4 weathers, with a per-level custom-picture check.
  - Kiko and Dive wording; animation-safe layout waits.
- `tests/e2e/mobile.js`:
  - Uploads to all 6 slots, and a check of the weather card titles.
  - A HUD badge check, and a HUD text check with a 4-digit score.
  - A no-gold check in the long run, and weather wording.
  - `chromium.launch({args:['--allow-file-access-from-files']})`.
- `docs/reports/functional.md` (this file).
