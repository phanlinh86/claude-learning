# Functional QA — Tofu's Cupcake Skyline (2026-12-12)

Suite: `node tests/e2e/functional.js [section]` (Playwright, Chromium, serves `game/` with `python3 -m http.server`; `LONG_RUN_S=60` by default ≈ 16 simulated minutes at ×16). Screenshots in `tests/out/func_*.png`.

## Summary
| Run | Result |
|---|---|
| `tests/e2e/functional.js` (21 sections) | **467 PASS / 3 FAIL** (all 3 are the same bug, P2-1) |
| `shared/daily-mobile/test_extras.js` | **28 PASS / 0 FAIL — EXTRAS PASSED** |
| Console errors / `TCS.debug.stats.errors` | **0** in every section, including the long run |
| Long bot run (`?speed=16&bot=1&skill=0.5&autorestart=1`, Normal) | 15.8 sim-min, 5 games (levels 5/5/3/1/3, scores 530–2830), never stuck, particles ≤ 108, fx ≤ 5, boxes ≤ 15 |

Coverage: static (Go wrapper, iOS meta, every DESIGN §5 asset, no leftover Ziggy/Granny Boo/dawn…night art or names, no darkness layer) · boot · every menu (title, How to Play, Settings, Change Pictures, Pause, Game over, Score Card) · click / tap (hasTouch) / pointer mouse+touch+pen / Space / Enter / ↓ / key repeat / Esc / P / M · focus & double-trigger (focused Play + Space/Enter start once, focused Menu on game over, 0.7 s restart lock, Score Card open) · scoring (place +10, Perfect +10×combo capped ×5, plain cupcake +5, magnet cupcake +10, cake every 5 → +1 heart, cake at full hearts, goal bonus 100×(zone+1)×(loop+1)) · all 4 planets + loop (keys, goals 10/12/13/15/11, gravity ramp, Easy magnetEvery 2/3/3/3, scene/weather switch, fireflies/sky lanterns/sprinkles/snow, light ≡ 1) · **magnet end to end** (giveMagnet → 3 charges + event + stats, beam and HUD dots drawn, 3 drops consume 3 charges with magnetDrop 2/1/0, 4th box plain, active flag, off-centre release curves in smoothly ≤ 1 box and turns a near miss into a stay, natural spawn + catch + magnetic drops with the bot on Easy, ≤ 1 floating magnet, spawns = caught + gone) · hearts / game over · pause (Esc, P, blur, visibilitychange) · settings persistence (`tcs:` prefix, `?mute=1`/`?diff=` never saved, corrupt JSON) · best per difficulty (mid-run change, Reset arm) · customisation via setInputFiles (Tofu, box, cupcake, 4 planet backgrounds; txt; broken PNG; 4000×3000 → 1600×1200 JPEG / ≤ 512 px; round shape; reload; reset one / all) · night (no darkness, never black) · layout at 10 sizes incl. 844×390@3, 390×844@3, 1024×768@2, 1366×1024@2 with hasTouch/isMobile · safe-area insets · rotation mid-drop and while paused.

## Issues

### P2-1 — How to Play overflows on landscape screens; the 5th card is hidden behind the sticky "OK, let's play!" button (REAL GAME BUG)
- Fails: `layout 1280x720@1x`, `layout 1920x1080@1x`, `layout phone_land_844x390@3x: scrHow fits the screen`.
- Repro: open the game at 1280×720 (or an iPhone in landscape) → How to Play. The panel scrolls (scrollHeight 843 vs 692 px at 1280×720; +213 px at 1920×1080; +60 px at 844×390). The sticky OK button (`style.css:327`) sits on top of the 5th card ("Stack enough boxes and Zib…"), so its text and the keyboard hint line are cut off unless the player scrolls — and nothing tells them to. See `tests/out/func_1280x720_scrHow.png`.
- Cause: the fork added a 5th card (the magnet) to the 2-column `.how-grid` (`game/index.html:88-94`, `game/css/style.css:103`), so a third row now holds a single, very tall card in half the width.
- Fix (verified by injecting it in Chromium: 0 px overflow at 1280×720, 1920×1080, 1024×768; 390×844 unchanged): let the last card span both columns in landscape, and shave the desktop font a little; on phone landscape drop the text 0.5 px:
```css
/* style.css, end of file */
@media (orientation:landscape){ #scrHow .how:last-child{grid-column:1/-1} }
@media (orientation:landscape) and (pointer:fine){ #scrHow .how p{font-size:calc(var(--u)*1.42)} }
/* style.css:320, inside @media (pointer:coarse) and (max-height:430px) */
  #scrHow .how p{font-size:12px;line-height:1.22}
```
(With only the span rule, 844×390 is still 6 px over; the 12 px rule clears it.)

### P3-1 — Stale project `CLAUDE.md` (docs)
`projects/daily-game/panda-rooftop-stack/CLAUDE.md:1-30` still describes Ziggy's Apple Castle: `window.AC`, a "½-resolution darkness layer", `ZiggysAppleCastle.exe` port 47627, and **"Storage keys use the `kac:` prefix"**. The game correctly uses `tcs:` (all checks pass), but a future agent following CLAUDE.md could "fix" the prefix back to `kac:` and collide with the other game on the shared GitHub Pages origin. Fix: rewrite it for Tofu (namespace `TCS`, `tcs:`, no darkness, magnet twist, `TofusCupcakeSkyline.exe` port 47647, tests 467/467 once P2-1 is fixed).

### P3-2 — Go module and file headers carry old names
- `app/go.mod:1` `module junosmoonstack` → `module tofuscupcakeskyline` (cosmetic; the build output name comes from `tools/build.sh`, which is correct).
- `game/js/rng.js:1` header says "Ember's Glow Castle" → "Tofu's Cupcake Skyline".

### app/main.go review (no blocking issues)
Loopback-only server on 127.0.0.1:47647 with free-port fallback, key filter `^[a-zA-Z0-9_\-]{1,64}$` on Set/Del/All (game keys without the `tcs:` prefix pass), 12 MB cap, atomic tmp+rename, single-instance mutex, explicit MIME types, UI-thread `Dispatch` for full screen/quit, browser fallback without `?app=1`, Debug off. `gofmt` clean. Notes: `go vet` could not run here (module download blocked, `app/web/` is a build output); `http.Serve`'s error is ignored (harmless — the window would just show a load error); volume is stored by `extras.js` in WebView2's localStorage rather than the native store, which persists anyway in the WebView2 profile folder. The exe has not been run on Windows.

## Test assumptions I corrected (not game bugs)
- The old kitten-apple-castle suite (dawn/noon/sunset/night, light ramp, darkness alpha, glow apples at night, Ziggy/Granny Boo, `ziggy_idle` sprite, `bg_dawn…bg_night` slots) was rewritten for moon/mars/saturn/neptune, light ≡ 1, magnet cupcakes, Tofu/Zib, `tofu_idle`, `bg_moon…bg_neptune`. Sections `sLight` → `sNight` (asserts the darkness is gone), new `sMagnet`; `sRules2` glow apples → plain +5 vs magnetic +10.
- World events emitted while paused (e.g. `debug.giveMagnet()` during Pause) reach `Game.handleEvents` on the next step after Resume — by design (the world doesn't step while paused). The test now reads the `magnet` event after resuming.
- The "+5 cupcake" rule check now only counts a catch when no magnet charge was active (a randomly caught magnet could make the next box magnetic and legitimately score +10).

## Re-run after fixes (integrator, 2026-12-12)
All fixes applied (P2-1 How to Play CSS, P3-1 CLAUDE.md, P3-2 go.mod / rng.js headers) plus the visual and playtest fixes. Full suite: 469 passed, 1 failed — the Easy `magnetEvery` check, which changed on purpose (playtest P1: ×0.4 → 2/2/2/2). The check was updated and the `zones` section re-run: 12/12. Unit 32/32, smoke pass, EXTRAS PASSED.
