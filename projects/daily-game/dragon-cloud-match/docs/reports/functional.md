# Functional QA — Sora's Sky Nest (2026-11-30)

Report-only: no game code was changed. Suite: `tests/e2e/functional.js` (updated for the shield-bubble twist).

## Results
| Suite | Command | Result |
|---|---|---|
| Unit | `node tests/unit/run.js` | **40 / 40 pass** |
| Smoke | `node tests/e2e/smoke.js` | **pass** (bot at ×8 reached level 30, 0 console errors) |
| Shared extras | `node ../../../shared/daily-mobile/test_extras.js .` | **pass** (volume, score card, 4 device sizes) |
| Functional | `node tests/e2e/functional.js` | **558 pass / 3 fail** (exit 1). All 3 failures are game bugs (below), not test bugs. |

Log: `tests/out/functional/run.log`, screenshots: `tests/out/functional/*.png`.

### What the functional suite covers now
- **boot / menus:** title, How to Play, Settings, Change Pictures (button, Back, Esc), Pause (button, Esc, P, Resume, Settings from Pause, Main Menu, Restart), Game Over (Menu, Play Again).
- **input:** mouse click, touch tap (hasTouch/isMobile 844×390 @3x), raw `pointerdown` (touch / pen; right button ignored; ignored during the deal), keyboard arrows + WASD (first press only shows the ring, clamps at the edges), Space/Enter flip, held Space flips once, Esc/P, M. HUD buttons and the pause overlay flip no cards; no ghost clicks after touch.
- **rules:** match +10 with no combo (`mult`/`combo01` are gone), +6 s on Easy, 2 eggs per match, meter 0.2 per pair; a free miss (two unseen cards) costs nothing; a costly miss costs 1 / 2 / 3 s (Easy / Normal / Hard) and breaks "perfect"; anti-mash missLock; level clear → Summer 4×4; game over panel (score, best, NEW!, pairs, bubbles, saves, seasons).
- **shield (new suite, via `window.SSN.debug`):** 10th egg → `shieldUp`, meter empties, the earning match is a plain +10; brave +15 while shielded; a costly miss with a bubble → `shieldBlock`, `miss{blocked:true, lost:0}`, `stats.timeLost` 0, still perfect, no "oops", bubble shrinks to 0; a second bubble after a pop; earning while shielded → `shieldSpare{s:3}` (+6 +3 s); the bubble carries over to the next season and through `gotoLevel`; Restart and Play Again clear it.
- **settings / storage:** sfx, music, difficulty, mute persist under `ssn:`; every key uses `ssn:`; `?mute=1` writes nothing and is never saved; best per difficulty; bot / `?speed` / `?level` / `?diff` / `debug.setSpeed` runs never save a best; two-tap Reset best.
- **customisation:** generated PNG/JPEG via the file chooser for hero, the egg pair (`gem` slot) and the wall; a text file and a corrupt PNG give friendly errors; a 4000×3000 JPEG wall is shrunk to ≤1600 px and stored < 1.5 MB; Round / Whole shapes; the custom pair appears and can be matched; pictures persist; single-slot and Reset all.
- **double start:** Enter spam / click spam on game over → exactly one new game; Pause→Restart starts exactly one.
- **layout** (hasTouch + isMobile, DPR 2–3): 667×375, 844×390, 390×844, 1024×768, 768×1024, 1366×1024, 1024×1366, plus desktop 1920×1080 / 1280×720. Every panel inside the viewport, scrolls or fits, every button can be hit, touch targets ≥ 30 px, cards ≥ 28 px and tappable at centre and corners, HUD buttons don't cover cards or the score / sun-clock / shield meter, canvas HUD on screen, **simulated safe-area insets** (notch 47 px left and right, or 47 px top) keep the canvas HUD and cards inside, no page overflow.
- **long run:** `?bot=1&speed=16&autorestart=1` for 60 s (reached level ~80+): 0 frame or console errors, ≤ 260 particles, bubble scale/wobble stay in range, sprite cache < 400, no memory growth, no best saved; a weak bot with 4 forced game overs → 4 auto-restarts.

## Game bugs

### P2-1 Settings overflows sideways on short landscape phones (iPhone SE / 8, 667×375 and smaller)
- **Repro:** iPhone SE landscape (667×375, touch) → Settings. The panel is 645 px wide but its content is 737 px: the right column (Music toggle, Difficulty "Normal"/"Hard", Reset best) is cut off and you have to scroll sideways to reach it. 568×320 shows the same. 844×390 and larger are fine.
- **Cause:** `game/css/style.css:296`, `grid-template-columns:1fr 1fr`. A `1fr` column can't shrink below its min-content width, and the Volume row added by `extras.js` (− slider 100 % +) is wide, so the first column grows and pushes the second one out. Inherited from the fork (kitten-gem-factory has the same rule).
- **Fix:** in `@media (max-height:430px)` use `#scrSettings .settings{grid-template-columns:repeat(2,minmax(0,1fr))}` and let the volume row span the full width: `#scrSettings .set-volume{grid-column:1/-1}` (or narrow it: `.set-volume input[type=range]{width:min(18vw,120px)}`).
- Same block, `style.css:298`: the selector `#scrSettings   #scrSettings .menu{margin-top:6px}` repeats `#scrSettings`, so it never matches and the rule does nothing. Change it to `#scrSettings .menu{margin-top:6px}` (P3).

### P3-1 The clear banner counts the perfect bonus twice
- **Repro:** clear a season with no costly miss, for example timeBonus 75 + perfect 50. The banner says **"Time bonus +125 · Perfect +50"**. It should say "Time bonus +75 · Perfect +50". When the time bonus is 0 it says "Time bonus +50 · Perfect +50".
- **Where:** `game/js/render.js:183` uses `e.bonus` (time + perfect). `world.js:443` already sends `timeBonus` and `perfectBonus`. Inherited from the fork.
- **Fix:** `sub: (e.timeBonus ? 'Time bonus +' + e.timeBonus : '') + (e.perfect ? (e.timeBonus ? '  ·  ' : '') + 'Perfect +' + (e.perfectBonus || 50) : '')`.

### P3-2 Game-over heading still says "End of the shift!" (left over from the factory game)
- **Where:** `game/index.html:63`.
- **Fix:** use sky-nest wording, for example `<h2 class="over-title">Nap time, Puffle!</h2>` (it matches the "Puffle needs a nap…" banner).

### P3-3 "+6s" / "+3s" pop even when the clock is already full
- **Repro:** on Easy, match a pair in the first seconds of a season (timeLeft ≈ timeLimit). "+6s" floats up, but `timeLeft` is capped at `timeLimit`, so nothing is added. The same happens with the shield spare "+3s". `stats.timeBonus` also counts the seconds that were never added.
- **Where:** `game/js/world.js:384-387` and `:394-396`.
- **Fix:** add the time that was really gained: `const before = this.timeLeft; this.timeLeft = Math.min(this.timeLimit, before + bonus); const got = this.timeLeft - before;`. Then count `got` in stats and emit `timeBonus`/`shieldSpare` with `s: got` only when `got >= 0.5`. Or allow a little overfill, e.g. `timeLimit * 1.1`.

## Not bugs / notes for the team
- **Balance (for the playtester):** the skill-1 bot never loses on Easy (the long run got past level 80 in one game). Once it has a bubble and never misses, each later 10 eggs just gives a spare +3 s. That is consistent with the rules, but the bot run says nothing about difficulty.
- **Docs:** `CLAUDE.md` in this project is still the kitten game's (rocket kitten, combo meter, gems, ports 48113…). `app/main.go` uses 48301/48311/48321/48331, and these ports are unique across the repo. `tools/build.sh:5` comment and `app/go.mod` (`module sorasgemfactory`) also keep fork names. Only cosmetic, but the CLAUDE.md should be rewritten.
- **HTML HUD safe area:** Chromium can't emulate `env(safe-area-inset-*)`. The canvas HUD was checked with simulated insets (it reads `#safeProbe`). The HTML pause/sound buttons use `max(…, env(safe-area-inset-top/right) + 6px)` (`style.css:376`), which looks right but needs a real-device check.

## `app/main.go` review (Go + WebView2)
No real bugs found. It sets MIME types explicitly, writes with temp file + rename, checks keys with `^[a-zA-Z0-9_-]{1,64}$` and caps values at 12 MB, uses a single-instance mutex, saves and restores the window placement for full screen, and falls back to the browser when WebView2 is missing. Its ports don't clash with any other game. Small points: `ssFullscreen` returns before the change is applied (harmless), and the `http.Serve` error is ignored (harmless on loopback).

## Test-suite changes (tests/e2e/functional.js)
- Removed the combo checks (`mult`, ×2/×3 scoring, streak penalties). Normal/Hard now check the 2 s / 3 s costly-miss cost. The normal best is 20 (it was 30 with the combo).
- New `shield` suite, an event recorder (a wrapper on `world.drainEvents`), and a `costlyMiss` helper.
- New checks: raw pointerdown (touch / pen / right button / during the deal), storage prefix, `?mute=1` writes nothing, game-over bubble stats, slot names, iPad Pro 1366×1024 / 1024×1366 and iPhone 390×844 @3x layouts, simulated safe-area insets, canvas HUD on screen, bubble ranges in the long run.
- Removed the old always-true check `wig.some(...) || true`.
