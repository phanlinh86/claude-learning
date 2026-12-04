# Rivet's Treasure Catch: functional QA (2026-12-04)

Tester: functional QA agent. Chromium + Playwright, file:// URLs, emulated touch through real CDP touch events.
I only edited `tests/` and this report. The game (`game/`, `app/`) is unchanged; the fixes are listed below.

## Results

| Suite | Command | Result |
|---|---|---|
| Unit | `node tests/unit/run.js` | **32 / 32** (the 10-minute performance check takes about 2.1 s alone; it failed once at 5.3 s while three browsers ran in parallel, so it depends on machine load) |
| Smoke | `node tests/e2e/smoke.js` | PASS, no console errors |
| Functional | `node tests/e2e/functional.js` (full, 60 s long run) | **405 / 406**: the 1 FAIL is a real P3 (F1 below) |
| Mobile | `node tests/e2e/mobile.js` | **104 / 104** |
| Mobile QA | `node tests/e2e/mobile_qa.js` (full, 30 s bot runs) | **63 / 63** |
| Shared extras | `node shared/daily-mobile/test_extras.js projects/daily-game/pup-pirate-catch` (from the repo root) | **EXTRAS PASSED** |

Measured along the way:
- Long bot run at ×16 for 60 s: 11 games, best 5390, at most 81 particles, 21 fx, 3 items in the air and 4 texts at once, no errors.
- Loudness: RMS −24.2 dBFS, peak −3.1 dBFS.
- Ballistics on Sunny Cove, Normal:
  - the aim telegraph lasts 0.58 s
  - the coin leaves exactly at the muzzle
  - its apex is at y 120
  - with no wind it crosses the basket line exactly on its X
  - the flight takes 2.59 s

## What changed in the tests (old-game assumptions, not game bugs)

- **Labels and wording** in all 3 e2e suites now name this game's things instead of the old game's:
  - Shelly → Rivet
  - star / star jar → coin / treasure chest
  - thunder puff → coconut
  - Jet Hop / 🚀 → Spring Hop / spring button
  - Rainy Clouds → Rainy Harbour
  - cloud floor → sand

  I fixed one breakage that the renaming caused (`st.jet` → `st.hop` in mobile.js).
- **mobile_qa.js**:
  - The manifest check expected the name "Shelly". It now expects "Rivet's Treasure Catch". This was the only FAIL before my changes.
  - The bot run now also covers **Windy Point**, where gusts push the coins.
  - It checks that every landing on the sand (`miss` / `puffland`) is reachable (no more than the 36 px catch half-width outside the play range) and on screen.
- **mobile.js**:
  - The spring button minimum is now **66 CSS px** (DESIGN §8; the old check used 56).
  - It checks that the button shows a loaded `spring.svg` image.
  - The "never covers Rivet" band now includes the hop (scene y 270–500).
- **functional.js**, flaky timing: Enter on the focused Score Card button waited a fixed 600 ms for the card. The card is drawn asynchronously, so under load the check sometimes failed. It now waits up to 4 s for the card. This was a test issue, not a game bug.
- **functional.js**, 3 new test groups:
  - `assets`:
    - every sprite of this game loads: `rivet_*`, `coin_*`, `coconut*`, `ship*`, `xmark`, `chest`, `spring`, `pennant`, basket, hearts, and the 4 × 5 zone layers (sky / islands / clouds / waves / ground)
    - no file from the old game is referenced
    - the action button holds `<img spring.svg>`, is labelled "Spring Hop" and has no emoji
    - all `<img>` in the menus load
    - no old-game wording appears on any screen
    - the page title is right
    - the Change Pictures slot names are right
  - `pirate`: 12 screen sizes. These are 1280×720, 1920×1080, 844×390 @2 and @3, 390×844 @2 and @3, 1024×768, 1366×1024, 1024×1366, 667×375, 375×667 and 1280×800, with touch on the mobile ones. On each size I ran about 100 s of game time:
    - Sunny Cove with Rivet idle, so many coins land in the sand
    - Windy Point with the bot playing
    - Snowy Bay with Rivet idle
    - finally Rivet parked at each end of his range, hopping

    On every 1/120 s sub-step I checked these 5 things:
    - the **ship sprite** (±96 px, recoil included) is fully inside the visible scene, in play and in the title demo
    - **every X** is on screen
    - every **item in the air** is on screen
    - every **sand landing** is reachable and on screen
    - the **spring button never overlaps Rivet and his basket** (walking, at both ends, hopping)
  - `ballistics`: launch from the muzzle, rise, apex, crossing the basket line at the X, readable flight time, and the `aim` / `fire` events.

Everything the brief asked for is still covered:
- boot and every menu
- keys, mouse follow, touch steering plus a second finger to hop, the action button
- scoring (coin 10 × multiplier, gold 50 × multiplier, a caught coconut costs a heart, a missed coin resets the streak)
- level change when the chest is full
- pause, and auto-pause on blur or when the tab is hidden
- settings persistence with the `rtc:` prefix
- best score per difficulty
- custom pictures: good, bad, empty, huge 5000×4000 / 6000×6000 images, reset
- layout on 13 screen sizes
- the long run at ×16
- focus and double-trigger cases, and the restart lock
- `?mute=1` is never saved

I also checked these URL hooks: `?diff=easy&level=2&autostart=1` gives Easy with 5 hearts, Windy Point and a chest target of 20, and saves nothing.

## Bugs found in the game

### F1 (P3): How to Play needs scrolling on iPhone SE landscape (667×375)
- **Repro:** open the page at 667×375 (DPR 2, touch) and tap How to Play. The panel is 353 px tall but its content is 381 px. The only button ("OK, let's catch treasure!") sits at y 338–382, below the 375 px window, so a child has to scroll the panel to find it. At 568×320 (iPhone SE 1st gen) the content is 402 px in a 300 px panel. At 844×390 it just fits.
- **Where:** `game/index.html:84-97` (the How to Play content is longer than the old game's) and `game/css/style.css:195-202` / `235-240` (the `@media (max-height:430px)` rules).
- **Fix (either one):**
  - In `@media (max-height:430px)`, tighten `#scrHow` by adding `#scrHow .how-ico{width:calc(var(--u)*6);height:calc(var(--u)*6)} #scrHow .how p{margin:0;line-height:1.2} #scrHow .weather-line{display:none}`. The weather line is the least important text.
  - Or make the button stick to the bottom of the panel: `#scrHow .menu{position:sticky;bottom:0;background:var(--panel)}`.

### F2 (P2): the Windows exe still says "Shelly's Sky Catch"
- **Where:** `app/main.go`:
  - line 3: header comment
  - lines 169 and 180: MessageBox titles
  - line 192: log text
  - line 207: the **window title** players see
  - line 217: the browser-fallback dialog title and text ("Shelly's Sky Catch opened in your web browser")
- **Fix:** replace every "Shelly's Sky Catch" in `app/main.go` with "Rivet's Treasure Catch".

What is correct in `app/main.go`:
- the data dir `%APPDATA%\RivetsTreasureCatch\data`
- the WebView2 data path
- port 47638, which no other game in the repo uses
- the origin-guard init script

### F3 (P3): other rename leftovers outside the game code
- `app/app.manifest:4`: `<description>Shelly's Sky Catch</description>` → `Rivet's Treasure Catch`. The `assemblyIdentity` on line 3 is already correct.
- `app/go.mod:1`: `module shellysskycatch` → `module rivetstreasurecatch`. This is cosmetic; it does not affect the build.
- `README.md`: the whole file still describes Shelly's Sky Catch (cloud kingdom, stars, thunder puffs, Jet Hop 🚀). Rewrite it from REQUIREMENT.md. CLAUDE.md is also stale; the team already knows.
- Code comments in `game/js/main.js:42-43,236,242,248,255` say "Shelly", and `render.js:481,611` has a method named `drawShelly`. These are internal only. Rename them when convenient (for example to `drawRivet`).

`tools/build.sh` is clean: it uses the right folder, outputs `dist/RivetsTreasureCatch.exe`, and the Go module path does not affect the output name.

### Checked and found fine (no bug)
- The ship stays fully on screen on all 12 sizes. For example, portrait 390×844 shows scene x 200–760 and the ship uses 262–702. iPad portrait shows 120–840 and the ship uses 178–779.
- X marks and items in the air stay on screen.
- All sand landings are reachable. The worst case is 20 px beyond the range, where the coin softly bounces off the side limit.
- The spring button never covers Rivet. In landscape the corner button shortens his range to 786 on 16:9 / 16:10 screens. In portrait and 4:3 the button sits in the sky above the scene.
- Storage uses the `rtc:` prefix, and no other game uses it.
- `?mute=1` is never written, even after M or other setting changes.
- No console errors in any run.
