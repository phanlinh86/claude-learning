# Functional QA — Nimbi's Toybox Tunes (2027-01-01)

Suite: `tests/e2e/functional.js` (Playwright + Chromium, serves `game/` on a free local port).
Run: `node tests/e2e/functional.js [--only=suite,suite] [--long=60]` (about 20 min for the full run). Log: `tests/out/functional/run.log`; screenshots and `summary.json` are in `tests/out/functional/`.

## Summary

| | |
|---|---|
| Checks | **653** |
| Passed | **652** |
| Failed | **1** (P3, a HUD text overflow) |
| Console errors / 404s | 0, in every suite |
| `node ../../../shared/daily-mobile/test_extras.js .` | 28 / 28 passed |
| Long bot run (`?speed=16&bot=1&autorestart=1`, 60 s of real time) | 15.5 min of game time, level 79 reached, all 4 zones looped many times, 629 chords, 0 frame errors, particles ≤ 260, no best score saved |

No P1 or P2 issues found. What the suites cover:

| Suite | What it checks |
|---|---|
| static | every file referenced by index.html and the manifest exists; all DESIGN §4 assets exist; no `<text>`, `<script>` or external refs in the SVGs; iOS and PWA meta tags |
| boot | zero errors on boot; the title attract demo; every menu (How to Play, Settings, Change Pictures, Pause, Pause → Settings, Game Over) with its back button and Esc; P and Esc pause/resume; M on the title; double-click on Play; Restart; the game-over wording; no leftover fork wording (Mango/Lulu/apple/jungle/firefly…) in the DOM |
| input | mouse, touch (`hasTouch`, 844×390 at DPR 3), keyboard (arrows + WASD, edge clamping, Space/Enter, held Space flips once, M); raw `pointerdown` from touch, pen and the right button; a pointerdown on a HUD button over a card flips nothing; taps during the deal or peek flip nothing; no ghost clicks after a touch tap |
| rules | +10 per match, +8 s on Easy, the time cap; a free miss vs a costly miss (Easy 1.5 s, Normal 2 s, Hard 3 s; the clock really drops; a miss alone never ends the game); the missLock anti-mash; level clear (exact time-bonus formula, perfect flag, banner); next zone; game over (Tinka and Nimbi asleep, the stats panel, `ntt:best_easy`); restart lock (Enter spam and click spam start exactly one game; the Menu button is locked for 0.7 s); `?diff=` never saves a best or a setting |
| chord | a natural quick second match is a chord (+15, +8.5 s, `chord {n:1}`, the "Chord! +5" text); a chord forced through `w._pendingFly` gives streak n=2; once every note has landed, the next match is not a chord; for the same throw the chord window is floaty > normal > heavy |
| zones | 5 boards cleared through the player's tap path: shelf → blocks → plush → treasure → shelf (round 2, clock 240 × 0.9). For each zone: `w.zone`, `w.grav` (1, 0.7, 1.3, 0.5) and `gravLabel`; `getState()` fields; board size 12/16/20/24; a `gravity {g,label,zone}` event right after `deal`; `levelUp`; renderer scene, weather zone, `weather.grav`, HUD gauge label and audio gravity all follow; ribbon "Down to the …" and "Round 2"; a perfect zone gives +50; `debug.gotoLevel` also emits `gravity` |
| physics | a headless `World` per zone: measured deal acceleration = dealG × grav; one `cardLand` per card; every card settles exactly on its slot after ≤ 2 bounces; Nimbi's hop g = hopG × grav; the notes' g = flyG × grav; apexes never enter the HUD band (y ≥ 96); hop T ≤ 0.85 s. For a fixed hop and throw: moon > floaty > normal > heavy. In the live game, the real Nimbi uses hopG × grav in zones 1–3 |
| pause | clock, world, Nimbi mid-hop, particles and the falling deal all freeze; Space and arrows do nothing while paused; no time jump on resume; blur and visibilitychange auto-pause; no pause on the title, the game over or the game-over nap |
| settings | sfx, music, difficulty and mute persist across a reload; corrupted or wrong-typed `ntt:settings` falls back to safe defaults; `?mute=1`, `?diff`, `?speed`, `?bot` and `?level` are never written; every key starts with `ntt:`; best score per difficulty; bot, `?speed`, `?level`, `setSpeed`, `setTimeLeft` and `setBot` runs never save a best; a new real best shows NEW!; Reset best needs two taps and disarms after 3 s |
| focus | Space or Enter after clicking the sound button does not toggle it twice; Space/Enter on focused Play, Settings, How to Play, Resume, Restart, Play Again and Menu each trigger exactly one action; after a Restart through a focused button, Space plays the game |
| custom | Nimbi, note and toy-chest slots set with generated images through `setInputFiles`: a text file and a corrupt PNG get a friendly error; a PNG note becomes a round sticker; a JPEG hero becomes round and a transparent PNG stays whole; a 4000×3000 photo is scaled down to ≤ 1600 px and stored in < 1.5 MB; the custom pair is drawn, matchable, flies into Tinka and appears in every zone; pictures persist across a reload; single-slot Reset and Reset all work; a full storage shows "Not enough room" |
| layout | 1280×720, 844×390 @3, 390×844 @3, 1024×768 @2, 1366×1024 @2 (`isMobile`/`hasTouch`): every panel fits or scrolls; every button is visible and hittable; touch targets ≥ 30 px; cards are fully on screen and tappable (centre and corners); the HTML HUD buttons and the canvas HUD never cover a card; the canvas HUD pills don't overlap each other; the canvas HUD stays inside a simulated safe area; an upright phone shows the rotate prompt and the game waits behind it; rotating hides the prompt |
| long | a 60 s run at speed 16 (perfect bot) plus a weak-bot run on Hard that ends in game overs and restarts automatically; forced game overs restart automatically |
| extras | the shared volume-slider and Score Card checker |

## Issues

### P3-1: the timer's seconds label spills out of its pill on Easy
- **What:** the seconds label (`"240s"` … `"480s"`, 20 px) is drawn at logical x 514. With three digits it ends at x ≈ 568–569, but the timer pill ends at x 560. The text sticks out about 9 px and almost touches the note-counter pill, which starts at x 576. Easy clocks are 240/320/400/480 s, so this shows **every time a child plays on the default difficulty**. You can see it in `tests/out/functional/layout_844x390_insets.png` and `layout_390x844_treasure.png`.
- **Repro:** play on Easy → look at the HUD: "480s" (Treasure Bottom) or "240s" crosses the right edge of the timer pill. Check: `[rules] timer seconds label … stays inside the timer pill`.
- **Where:** `game/js/render.js:690` (`gx = 270, gw = 236`) and `:709` (`this._textL(Math.ceil(tl) + 's', gx + gw + 8, …, 20, …)`). The pill is drawn at `:694` (`pill(gx - 46, gy - 8, gw + 100, gh + 16)` → right edge 560).
- **Fix (pick one):**
  - shorten the bar so three digits fit: `const gx = 270, gw = 224` (label at x 502, ends ≈ 557); or
  - right-align the label to the pill's inside edge: `g.textAlign = 'right'` and draw at `x = gx + gw + 54 - 6`, with 18 px text when `tl >= 100`; or
  - show minutes for long clocks: `tl >= 100 ? Math.floor(tl / 60) + ':' + String(Math.floor(tl % 60)).padStart(2, '0') : Math.ceil(tl) + 's'`. This also reads better for the 4–6-year-olds the Easy mode is for.

### P3-2: the moon zone hop is no higher than the normal one (design note, not a failing check)
- **What:** DESIGN §5 says floaty gravity means "slower, higher". For the same hop (HOME → (700, 440)), the apex y is shelf 174, blocks 165.5, plush 179.7, **treasure 173.6**. The `hopTMax` cap (0.85 s) cuts in at moon gravity, so the "moon-floaty" hop ends up the same height as a normal one and lower than the Block Bin hop. The hop time order is correct (moon 0.85 s > floaty 0.74 s > normal 0.60 s > heavy 0.51 s), and the notes' flight does arc higher on the moon (apex 201 vs 230).
- **Where:** `game/js/world.js:96` (`hopTMax: 0.85`) and `:185` (`T0 = Math.min(c.hopTMax, …)`).
- **Fix (optional):** keep the 0.85 s cap but add a gravity-scaled minimum rise, e.g. after `:189`: `Ya = Math.min(Ya, hi - c.hopRiseMin / Math.min(1, grav))` (moon → 36 px minimum rise). Or raise `hopTMax` to ≈ 0.95 s for grav < 0.6 only.

### INFO: the perfect bot never loses
The skill-1 bot reached level 79 in 15.5 game-minutes on Easy with no game over, because every match adds 8 s. This doesn't affect a child, but it means the long run alone never exercises `autorestart`. The suite adds a weak-bot run on Hard and forced game overs to cover that. This is for the playtest and mechanics team to judge, not a bug.

## `app/main.go` review (Go + WebView2 wrapper)
No functional bugs found. The store keys the game uses (`settings`, `best_*`, `img_*`, `shape_*`, `volume`) all match `keyRe`. Writes are atomic (tmp file + rename, which replaces the old file on Windows). Reads skip `.tmp` leftovers. The port loop is correct: `ln, err =` assigns the outer variables, and it falls back to `:0`. The single-instance mutex and window raise, the full-screen placement save/restore, and the browser fallback when WebView2 is missing all look right. Minor notes, no action needed:
- `main.go:281–284`: `ntFullscreen` returns `on` before the dispatched change has run, so JS can't detect a failure. That is harmless here.
- `main.go:233–235`: if all four fixed ports are busy, the random port gives a new origin. That only matters for the browser fallback, whose data lives in localStorage; the app itself stores to files.
- `main.go:246`: the error from `http.Serve` is ignored. If the listener dies, the window shows a blank page with no message. An option is `go func(){ if err := http.Serve(ln, mux); err != nil { messageBox(...) } }()`.

## Notes on the suite
- The safe-area insets are simulated by overriding `#safeProbe` padding, which is what `Game.readInsets()` reads. Chromium reports `env(safe-area-inset-*)` as 0, so the HTML HUD buttons' own `env()` offsets can only be checked on a real iPhone.
- Fast-forwards use `NTT.Game.speed` directly, so runs are not tainted. Level jumps use `NTT.debug.gotoLevel` / `NTT.debug.tap`. The chord streak is forced through `world._pendingFly`.

## Re-run after fixes (2027-01-01)
After the integrator applied the QA fixes (m:ss timer label + wider pill, Easy missTime 0.5 s, per-difficulty clear bonus) the expectations were updated and the auto-restart check now samples while a restarted game is running (it raced a fresh game over at speed 16). Full suite: 653/653 pass.
