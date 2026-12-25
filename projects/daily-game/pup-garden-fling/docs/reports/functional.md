# Functional QA — Tinker's Puddle Fling (2026-12-25)

Tester: functional QA agent (report-only; no game code changed).
Suite: `tests/e2e/functional.js`, updated for the new design. The gravity-per-planet checks are gone. New checks cover the four floors, the magnet power-up, static checks of the docs and the Windows wrapper, a canvas-HUD overlap check and three soaks at ×16. The suite exits 1 when any check fails and 2 if it crashes.

## Totals

| Run | Result |
|---|---|
| `node tests/e2e/functional.js` (full: 7 layouts, three soaks of 30 s + 30 s + 15 s at ×16) | **362 PASS / 9 FAIL** (371 checks, 246 s), exit 1 |
| `node tests/e2e/functional.js --quick` | 350 / 359 (same 9 failures minus the 1920×1080 layout), exit 1 |
| `node tests/unit/run.js` | **35 / 35 PASS** |
| `node shared/daily-mobile/test_extras.js projects/daily-game/pup-garden-fling` (from the repo root) | **EXTRAS PASSED**, zero console errors |
| Console / page / frame errors (every section, every soak) | **0** |

**No P1 issues.** The game works end to end with mouse, touch and keyboard. Scoring rules, all 4 floors, the magnet power-up, saved data and picture swapping all pass. The 9 failures are one docs problem (README/CLAUDE leftovers), one hint text that is wrong on Easy, a small overlap of the floor banner, and a Go module name.

## What was covered (all PASS unless listed under Issues)

- **Boot:** reaches the title with a bot demo on the Potting Shed. The HUD is hidden, the page title is right, all images load and Play has focus. No old namespace is left. Screen text, aria labels, alt text, the meta description and the manifest have no leftover words from the forked game. How to Play explains the magnet, umbrella, moss pot and daisy.
- **Menus:** title, How to Play, Settings, Change Pictures (6 cards named Tinker, Shell and the 4 floors), Pause, Pause → Settings → back to Pause, Restart, Main Menu, Game Over, Play Again and Menu. Esc and P work everywhere. The Game Over stats show Shells, Landings, Daisy landings, Umbrellas, Magnets and "Reached: Potting Shed". The no-medal line names the Potting Shed.
- **Mouse:** drag back pulls the band and shows the dotted preview with the "pull" pose. Release flings. Three taps in flight give exactly one umbrella. A tap while Tinker is still rising does not use up the umbrella. A tiny drag, a short drag, dragging out and back, and a right-button drag all do nothing.
- **Touch** (hasTouch / isMobile at 844×390 @3x): drag + release flings. Taps in flight give exactly one umbrella, also on a magnet fling. A tiny wiggle does nothing. Mute and Pause work by touch. A second-finger tap on Pause during a drag cancels the aim. The page never scrolls or zooms.
- **Keyboard:** arrows aim (angle and power). Space and Enter fling, and Space in the air pops the umbrella once. Held Space with auto-repeat does not fling and puff in one press. Keyboard aim followed by a mouse tap does not fling. A focused Mute or Resume button plus Space or Enter does not trigger twice, and focus leaves the button. Esc during a drag pauses and cancels the pull. M toggles sound. On the title, focused How + Enter opens How only, and Space on Play starts exactly one run.
- **Scoring:** shell 1, golden 3, pot landing 2, daisy +3, streak +1 per landing up to +4 (4,5,6,6,6). A puddle costs 1 heart, gives no points and resets the streak. A flop on the crates is a free retry. Easy gives a heart back every 8 shells, never above the maximum. The solution arc lands and collects the on-arc shells.
- **Floors:** g = 1·G (9) on all 4 floors. Preview, predictShot and the real flight end at the same point, and the same pull gives the same apex on every floor. Landing N times moves up one floor with exactly 1 levelUp each time: shed → fern → pond → roof → shed round 2. Each move switches the scene and the weather. The banner shows "Up to floor N!" (+ " · round 2") with the floor name and hint, and the HUD pill shows the name (+ " ★2"). At run start the banner shows "Floor 1 / Potting Shed". The pot gets narrower and the preview shorter on each floor. Easy cloudlets per floor are 0,0,0,1. `?level=1 / 2 / 7 / -3` work and are never saved.
- **Magnet:**
  - Schedule is exactly as designed: first bubble on shot 2, then every 3 / 4 / 5 shots (Easy / Normal / Hard) when not taken. magR is 2.9 / 2.5 / 2.2. The bubble sits at arc fraction 0.23–0.36.
  - While the bubble is out the magnet is off. predictShot(solution) reports `magnet: true`, and the preview dots are plain before the bubble and marked magnet after it.
  - The perfect live shot flies through the bubble: `magnet {shots: 3}` fires, the bubble disappears and stats.magnets goes up. In that test 9 pulled shells were collected.
  - The pickup fling is fling 1 of 3. The next shot is still magnetised while aiming, and magnet flings get extra off-arc shells.
  - A shell inside magR curves in (path bends 0.26 u away from a straight line) and is collected with `pulled: true` and magnetShells +1. A shell outside magR is not pulled. Without the magnet nothing is pulled.
  - giveMagnet() gives launches magnet = T,T,T,F with flings left 2,1,0,0, and `magnetEnd` fires exactly once.
  - HUD badge: "Magnet soon", then "Grab it!" while a bubble is out, then "Magnet" with 3 → 2 blue pips. Preview dots are white/pink normally and blue while magnetised.
- **Hearts / game over / restart lock:** losing the last heart shows Game Over after the delay. Enter, Space, a click or Play Again within 0.7 s are ignored, and the first Enter after that starts exactly one run.
- **Saved data:** first-run defaults are Easy with sound and music on. Settings survive a reload, and every key uses the `pgf:` prefix. `?mute=1`, `?diff`, `?level` and `?speed` are never saved, and M with `?mute=1` un-mutes without saving. Best score is kept per difficulty (`pgf:best_*`) with NEW! shown. A mid-run difficulty change saves to the run's own difficulty. Reset best needs two taps. Bot runs never save a best score.
- **Pictures** (generated with setInputFiles): a photo becomes a round sticker and a transparent PNG is kept whole, with a working shape toggle. A .txt file or a corrupt PNG shows a friendly toast and leaves the slot unchanged. A huge 6000×4000 background is accepted and shrunk to ≤ 1600 px and < 1.5 MB, and character pictures to ≤ 512 px. The game runs with custom pictures on 2 floors. Pictures survive a reload. Reset one and Reset all work.
- **Layout** (1280×720, 844×390 @3, 667×375 @2, 390×844 @3, 1024×768 @2, 1366×1024 @2, 1920×1080):
  - Title, How, Settings, Custom, Pause and Game Over (long stats) all fit, and no panel needed scrolling. There is no horizontal page scroll.
  - The upright phone shows the "turn sideways" card, the game waits, and "Play upright anyway" does not fling.
  - HUD buttons are ≥ 44 px and stay inside the faked notch / home-bar safe areas.
  - The new canvas-HUD check passes: the score pill, hearts, shell pill, magnet badge and floor pill are inside the canvas and safe area and do not overlap each other or the Pause / Sound buttons.
  - A touch drag flings on every touch layout.
- **Performance:** frame work p95 5.6 ms on the Rooftop floor (2 cloudlets, slanted rain).
- **Soaks at ×16** (`?bot=1&speed=16&autorestart=1`):
  - Expert bot (default skill): climbs to level 13 through all four zones, 21 magnets and 477 magnet shells in one run, 122 / 123 landings.
  - skill 0.55: 5 games finished and auto-restarted.
  - Easy, skill 0.7: reaches level 8.
  - In all 3 soaks: particles ≤ 129, fx ≤ 19, shells per shot ≤ 10, g always 1, weather always in sync, magnet state always consistent, never stalls, no best score saved, no leftover wording in any canvas text, 0 errors.
- **Static checks:** app/main.go uses ports 49953 / 49963 / 49973 / 49983 and then a free port; no other daily game uses them. Data goes to `%APPDATA%\TinkersPuddleFling\data` and the WebView2 profile to `%LOCALAPPDATA%\TinkersPuddleFling\WebView2`. The window title, single-instance mutex and message boxes use the new name. The key regex `^[a-zA-Z0-9_\-]{1,64}$` matches the prefix-less keys that storage.js sends to the app. index.html, the manifest and ui.js are clean, and every test script named in the README exists.

## Issues

### P2-1 — README.md is entirely the forked kitten / candy-planet game
- **Repro:** open `README.md`. The suite reports this as `static — README.md has no … leftovers`.
- **Where:** `README.md:3` (the pitch: "ginger rocket kitten in a bubble helmet … candy-cane slingshot … four candy planets … jelly landing pad … Every planet pulls differently"), `:8` ("this planet's gravity"), `:9` (rocket "Zoom"), `:10–11` (the gravity twist and the per-planet g values), `:14` ("jelly pad"), `:15` ("white star"), `:18` (planet list, marshmallow cloudlet), `:19` ("= zoom"), `:20` ("four planets"), `:38–39` ("gravity per planet", "planet particles"). The date on line 3 is also wrong (2026-12-09; the game is 2026-12-25).
- **Why it matters:** the README is the page people see next to the play link. It describes a different game and leaves out the magnet.
- **Fix:** rewrite it from `REQUIREMENT.md` and DESIGN §1–5:
  - pitch: robot pup, apple-branch slingshot with a garden-hose band, moss pot with the white daisy;
  - controls: "tap once in the air to pop the red umbrella";
  - twist: the magnet bubble every 3rd / 4th / 5th shot, 3 magnet flings, shells within ~2.5 u zip in, shown by the HUD badge and blue dots;
  - points: daisy instead of star, pot instead of jelly pad;
  - floors: Potting Shed → Fern Glasshouse (the pot slides) → Lily Pond Balcony (a sleepy rain cloud) → Rooftop Rain Garden (two clouds, smallest pot), Easy has one cloud fewer;
  - keyboard: "Space again in the air = umbrella"; Change Pictures: "any of the four floors";
  - Layout section: "one step function … magnet pull"; weather.js does "rain, mist, motes and bursts per floor".

### P2-2 — CLAUDE.md is entirely the forked game
- **Repro:** open `CLAUDE.md`. The suite reports this as `static — CLAUDE.md has no … leftovers`.
- **Where:**
  - `CLAUDE.md:1` gives the date 2026-12-09.
  - `:4` describes the kitten, candy planets, jelly pad and "gentle gravity changes per planet".
  - `:7–11` are the kitten game's Status, QA results and fixes (functional 269/269, Sprinkle Moon pad, Cocoa colours …).
  - `:15` gives "g = 9·gK, launch speed 14·gK^0.2, zoom 3.2·√gK".
  - `:19` says "a miss is a soft poof in sugar sand, cloudlets are sleepy marshmallows".
- **Why it matters:** CLAUDE.md is the rule file the next agent reads first. Right now it describes the wrong twist (gravity) and the wrong art rules.
- **Fix:** rewrite it for the 2026-12-25 game:
  - Goal: Tinker the robot pup, 4 floors of Puddle Tower, the magnet twist.
  - Status: v1.0 2026-12-25, forked from `../kitten-candy-planets/`. Replace the QA lines with this round's results (functional 362/371, unit 35/35, extras pass).
  - Stack: g = 9 on every floor, VMAX 14, umbrella PUFF_VY 3.2, plus the MAG_* numbers.
  - Rules: "a miss is a puddle splash, cloudlets are sleepy rain clouds; gold is for golden shells, electric blue #3fa9ff only for the magnet". Keep the one-step-function rule and add "the magnet pull lives in stepFlight".

### P3-1 — Floor hints mention clouds that are not there on Easy (the default difficulty)
- **Repro:** `?diff=easy` (the first-run default) and `debug.gotoLevel(2)`: the banner says "Mind the sleepy rain cloud!" but there are 0 cloudlets. `gotoLevel(3)`: "Small pot, two sleepy clouds — grab the magnet!" but there is 1 cloudlet (and 3 on Hard). The suite reports this as `rules — floor banner hints match the cloudlets really there (Easy)`.
- **Where:** `game/js/render.js:17-18` (`ZONE_INFO` hints). The counts come from `game/js/world.js:373` (Easy `cloudletK -1`, Hard `+1`).
- **Fix:** choose the hint at draw time from the real count. In `drawBanner` (`render.js:540`) compute `const n = this.world.cloudlets.length` and use, for the pond, `n ? 'Mind the sleepy rain cloud!' : 'Watch the moss pot slide by the pond!'`. For the roof use `'Small pot' + (n ? ', ' + (n === 1 ? 'a sleepy cloud' : n + ' sleepy clouds') : '') + ' — grab the magnet!'`. A simpler option is wording that does not count: "Sleepy rain clouds may bonk you!".

### P3-2 — The floor banner plate overlaps the left HUD column on 4:3 / 16:9 screens
- **Repro:** at 1024×768 (also 1280×720, 667×375, 1366×1024, 1920×1080) go up a floor, or start with `?level=1&autostart=1`. The rounded left end of the translucent banner plate covers the right end of the shell pill, the magnet badge and the 6th heart for 2.6 s. This is about 6–12 logical px, and the banner text itself stays clear. Screenshot: `tests/out/` (any `func_*_play.png` taken during a banner), or run the repro.
- **Where:** `game/js/render.js:533`. The plate is `VW/2 − min(300, VW/2 − 10)` wide, which on a 960-wide view starts at x 180 while the left HUD column ends at `x0 + 172` = 186 and the hearts at x0 + 206. 844×390 and portrait are fine.
- **Fix:** keep the plate clear of the HUD column: `const half = Math.min(300, this.VW / 2 - (14 + this.ins.left + 212));` then `this._pill(g, this.VW / 2 - half, y - 56, half * 2, 132)`. Alternatively, in landscape move the banner below the column (`y ≥ 12 + this.ins.top + 200 + 56`). The 46 px floor name still fits (≈ 470 px for "Rooftop Rain Garden" in 2·half = 516 px on a 960 view).

### P3-3 — Go module still named after the forked game
- **Where:** `app/go.mod:1` says `module tinkerscandyplanets`. This is not visible to players (exe name, window title and paths are all correct), but it shows up in `go build` errors and stack traces.
- **Fix:** `module tinkerspuddlefling` (nothing imports the module path, so no other change is needed).

### P3-4 (not tested by the suite) — leftover candy / planet words in code comments
- **Where:** `game/js/render.js:26` ("jelly pad"), `:163` ("planet's ground colour"), `:167` ("gumdrop hill"), `:214` ("star bullseye … first planet"), `:514`, `:522` ("planet name", "landings on this planet"), `:547` ("the planet banner"). None of these are shown to players.
- **Fix:** rename them to pot / crate stack / daisy / floor when you next touch render.js.

## Observations for the playtest / lead (not bugs)
- The expert bot almost never misses (122 / 123 landings, never lost a game in 30 s at ×16) and its magnet collects about 3.9 extra shells per shot (477 magnet shells in 123 shots). The magnet may push scores and heart refills up a lot, which is worth checking against the playtest's difficulty goals.
- The weak bot (skill 0.55, Normal) never got past the Fern Glasshouse in 5 games (scores 153–195).
- `tests/sim/extra.js` and `tests/sim/tune.js` exist now but are untracked, and `pup-garden-fling` is not yet listed in `DAILY_GAMES.md`. That is the lead's job and outside this report's scope.
- Not verified here: a real iPhone or iPad, sound by ear, and the exe on Windows.

## How to re-run
```
cd projects/daily-game/pup-garden-fling
node tests/e2e/functional.js            # full (≈ 4 min), writes tests/out/functional.json + screenshots
node tests/e2e/functional.js --quick    # shorter soaks, no 1920×1080
node tests/unit/run.js
cd ../../.. && node shared/daily-mobile/test_extras.js projects/daily-game/pup-garden-fling
```
