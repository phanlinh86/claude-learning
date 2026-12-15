# Functional QA: Ziggy's Windy Wood (fairy-forest re-theme)

Date: 2026-12-15. Tester: functional QA agent. This was a report-only pass: I changed only `tests/e2e/functional.js` and this file, and nothing in `game/`, `app/` or `tools/`.
Suite: `node tests/e2e/functional.js` uses Playwright Chromium over file:// with `--allow-file-access-from-files`. A full run takes about 8 min. It exits with code 1 when any check fails.
To run part of it, use `--only=menus,focus,inputs,doubletap,scoring,settings,pictures,layout,wind,autopause,text,assets,weather,gemwind,soak`. To set the length of the high-speed bot run, use `--soak=N` (seconds, default 60).

## Results

| Run | Result |
|---|---|
| `node tests/e2e/functional.js` (full) | **376 passed, 5 failed** (3 distinct issues) |
| `node tests/unit/run.js` | 35/35 passed |
| `node tests/e2e/smoke.js` | PASS |
| `node shared/daily-mobile/test_extras.js projects/daily-game/pup-fairy-gust` (repo root) | EXTRAS PASSED |

Results by section:

| Section | Pass | Fail |
|---|---|---|
| menus | 38 | 0 |
| focus (keyboard focus, restart lock) | 13 | 0 |
| inputs (keys, mouse, touch on iPhone 13 and iPad Pro 11) | 36 | 0 |
| doubletap (new) | 5 | 0 |
| scoring (weather levels updated) | 31 | 0 |
| settings and best score | 36 | 0 |
| pictures | 18 | **1** |
| layout | 71 | **3** |
| wind | 33 | 0 |
| autopause | 11 | 0 |
| text (leftover fork words) | 1 | **1** |
| assets (new) | 8 | 0 |
| weather (new) | 55 | 0 |
| gemwind (new) | 8 | 0 |
| soak (speed 16 bot) | 12 | 0 |

### Changes to the suite for the re-theme
- **Scoring and levels:** the old checks expected "Chapter N", factory chapter names and a page turn of about 1.5 s. They now check the following:
  - The level names in `render.js` ZONE_INFO match the `title` fields in `levels/palette.json`.
  - The banner reads Rainy Hollow, then Windy Ridge, then Snowy Moonwood, then Sunny Glade with "Round 2". It contains no chapter or factory words.
  - The crossfade runs with `vis.prev` set to the old level and 0 < k < 1. It completes with `vis.k === 1` and `prev === -1` after about 1.2 s (`FADE_T`).
  - A clean level still gives +5.
- **Pictures:** the third slot must be named after the forest. The fork's "Factory wall" fails this check.
- **Text:** the old banned-word list flagged legitimate new words ("pup", "Snowy night", "nose lamp"). The list is now the fox-factory and kitchen vocabulary: factory, conveyor, crate, claw, magnet, bucket, Rusty, fox, acorn, chapter, storybook, page turn, the four old chapter names, wall fan and air vent. Ziggy must still never be called "he" or "his".
- **Wind:** the labels say "level" instead of "chapter". A new check confirms that Windy Ridge is the windiest level: it has the most gusts in the headless rounds and the largest `gustZone.accel`.
- **New `assets` section:**
  - Every one of the 39 entries in `ZWW.Assets.files` exists on disk and decodes, including the late-loaded outside art and `p_seed`.
  - All 10 literal `assets/…` paths in index.html, CSS, JS and the manifest exist.
  - No request failed and there were no "missing image" warnings while booting and opening the menus.
  - All 39 SVGs are well-formed and contain no `<script>`, `<image>`, `<text>` or external refs.
- **New `weather` section:** each level is loaded with `?level=0..3` and checked for the following:
  - The banner on Get Ready shows the palette title.
  - The world, the weather and the renderer are all on the same level, and the crossfade has settled.
  - Particles are present: sunny dust and sparkle in the room layer; rainy raindrops in the outside layer, plus at least 10 in the room layer; windy outside_gem and the room-layer `seed`, with the seed sprite loaded; snowy snowflakes in the outside, room and front layers.
  - Those particle sprites are actually drawn: `Assets.sprite('p_…')` was hooked.
  - `outside_<level>` is tiled.
  - Wind streaks appear during a forced gust.
  - The frame is not blank. Screenshots go to `tests/out/weather-N-*.png`.
  - There are no failed requests and no console errors.

  Then all four crossfades (sunny → rainy → windy → snowy → sunny) are checked in a live run. Mid-fade, both outside layers are drawn and the old one has alpha between 0 and 1. Afterwards only the new one is drawn. The fade completes in under 2 s and the banner names the new weather.
- **New `gemwind` section:**
  - Headless Windy Ridge world: with no wind, gems do not drift. An up gust lifts them by 15 px or more. A down gust pushes them down by 15 px or more. A headwind drifts them left and a tailwind drifts them right, relative to the scroll. Gems stay inside `gemYMin..gemYMax`.
  - Live game: three gems on screen drift down during a forced down gust.
- **New `doubletap` section (iPhone 13 landscape, real touch):**
  - One tap on Play starts once with no puff (no ghost click).
  - A double tap on Play starts exactly once.
  - Taps on Play Again within the 0.7 s lock do nothing.
  - A double tap after the lock restarts exactly once.
- **Unchanged and still passing:** boot and every menu (Back and Esc), pause (Esc, P, HUD, blur, visibilitychange), keyboard focus and restart lock, every input puffing exactly once, HUD buttons never puffing (mouse and touch), scoring rules, batteries, medals, settings persistence, volume, `?mute=1` and other test flags never saved, best score per difficulty, tainted runs, two-tap Reset, Change Pictures (transparent PNG, opaque JPEG turned into a round sticker, 5000×4000 JPEG and PNG downscaled, non-image file, corrupt PNG, shape buttons, drawn in game, reload, Reset, Reset all), and layout.
  - Layout covers 1280×720, 1920×1080@2, 844×390@2 and @3, 1024×768@2, 768×1024@2, 1366×1024@2, iPhone 13 landscape, iPhone SE landscape and 390×844@3 portrait (rotate card, "Play upright anyway"), all with hasTouch and isMobile where it applies. It checks HUD sizes, the safe-area HUD and the backing-store cap.
  - Wind and the high-speed bot run also still pass. The run with skill 0.3 on Normal finished 38 games with at most 113 particles. The run with `?bot=1&speed=16&autorestart=1` reached all 4 weather levels and round 2 with zero console errors.

## Issues

### F1: How to Play is cut off on desktop and on iPhone SE landscape (P2)
- **Repro:** at 1280×720, open How to Play. The panel scrolls by 48 px and the "OK, let's play!" button sits under the bottom edge. It scrolls by 61 px at 1920×1080 and by 32 px on iPhone SE landscape (667×375, touch). Screenshot: the button is half hidden.
- **Cause:** the fourth card (`game/index.html:92`) is 621 characters long against 563 in the fork. It gained "Puffball mushrooms lift you gently." and "On the snowy night Ziggy's nose lamp lights the way." Card 2 (`index.html:90`) also grew with "They drift with the wind!".
- **Fix:** I measured this by editing the DOM in a test page. Removing the nose-lamp sentence fixes 1280×720 and 1920×1080 (0 px). SE still scrolls by 6 px. Also removing the puffball sentence fixes every size. In `index.html:92`, delete `<b>Puffball mushrooms</b> lift you gently. On the snowy night Ziggy's <b>nose lamp</b> lights the way.` If you want to keep the puffball sentence, shorten "it can lift you, push you down, slow you or whoosh you forward (watch the arrow)" to "it can lift you, push you down, slow you or speed you up". Check SE again afterwards.
- **Failing checks:** `layout desktop 1280×720@1`, `layout desktop 1920×1080@2` and `layout iPhone SE landscape`, each "every menu fits".

### F2: The Change Pictures background slot is still called "Factory wall" (P2)
- **Repro:** open Change Pictures. The third card's title reads "Factory wall".
- **Location:** `game/js/assets.js:21` `{ id: 'wall', name: 'Factory wall', kind: 'bg' }`.
- **Fix:** change it to `name: 'Forest'` (or "Forest background"). The id `wall` stays, so the storage key `zww:img_wall` and old saved pictures keep working.
- **Failing checks:** "background slot is named for the forest", plus a hit in the `text` check.

### F3: The page's share and SEO description still promises "four storybook chapters" (P3)
- **Location:** `game/index.html:12`, the `<meta name="description">` tag. This is the text a link preview shows when the GitHub Pages link is shared.
- **Fix:** replace "…catch the forest's gems through four storybook chapters!" with "…catch the forest's gems through four weather levels: sunny, rainy, windy and snowy!"
- **Failing check:** `text` ("no fox-factory / kitchen words…").

### F4: README.md and CLAUDE.md still describe the factory fork, and the README Play link is wrong (P2 docs, not checked by the suite)
- **README.md:5:** the Play link points to `…/projects/daily-game/pup-factory-flight/game/`. It should be `…/projects/daily-game/pup-fairy-gust/game/`. The current link does not open this game.
- **README.md:3, 9, 11, 12, 14 and 33:** these lines still describe robots, factory, claws, magnets, buckets, crates, wall fans, air vents, "Four storybook chapters" with a page turn and the old chapter names, and the "factory wall". **README.md:21:** this line runs `test_extras.js` with `pup-factory-flight`.
- **CLAUDE.md:4, 9, 15 and 17:** the goal is the factory story. The date is 2026-11-28 and the file says it was forked from `../pup-kitchen-flight`, but this game was forked from `../fox-factory-flight`. The exe ports are listed as 48913/48923/48933/48943, but `app/main.go:222` uses **49713/49723/49733/49743**.
- **Fix:** rewrite these lines from REQUIREMENT.md and DESIGN.md: the fairy forest; levels Sunny Glade → Rainy Hollow → Windy Ridge → Snowy Moonwood with a weather crossfade; pinwheel flowers and glow-caps; puffball mushrooms; the "Forest" picture slot. Use ports 49713… and the date 2026-12-15.

### F5: DESIGN.md refers to Ziggy as "he" (P3 docs)
- **docs/DESIGN.md:29:** "Wind may push him". **docs/DESIGN.md:38:** "He must pop against every level". The project rule says Ziggy is "she". This text is not visible to players. Change it to "her" and "She".

### Notes (no action needed)
- **app/main.go review:**
  - The ports 49713/49723/49733/49743 are unique among all 26 `projects/daily-game/*/app/main.go` files.
  - The data folder is `%APPDATA%\ZiggysWindyWood\data`, the WebView2 data is in `%LOCALAPPDATA%\ZiggysWindyWood\WebView2`, and the mutex is `Local\ZiggysWindyWood.SingleInstance`. All three are unique and correct.
  - The `go.mod` module is named `rustysgemworks`, a leftover from the mechanical rename. This is cosmetic only.
- **Soak balance:** the skill-0.3 bot on Normal almost never gets past Sunny Glade (levels reached: mostly 0, once 1). This is a balance matter for the playtest report.
- **Soak drift check:** `pup.drift` does not exist in this world, so the soak's `maxDrift` is always 0. The bound check that matters is `maxDx` (|pup.x − pupX| ≤ 40 + 25), which passed with a maximum of about 10 px.
- **Banner position:** the banner and the Get Ready text are drawn at stage x 600 and 560 (`render.js:627` and `render.js:659`), not at the centre (480). This is the same as the fork and is left for the visual review to judge.
