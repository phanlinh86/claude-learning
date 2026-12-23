# Functional QA — Pebble's Dino Catch (2026-12-23)

Scope: Chromium through Playwright (file://, `--allow-file-access-from-files`), touch emulated (hasTouch + isMobile).
Report only: no game code (`game/`, `app/`) was changed. Test files updated: `tests/e2e/functional.js`, `mobile.js`,
`mobile_qa.js` (renamed from the scaffold, plus new suites; see below).

## Results

| Suite | Command | Result |
|---|---|---|
| Unit | `node tests/unit/run.js` | **39 / 39 PASS** |
| Smoke | `node tests/e2e/smoke.js` | **PASS** (no console errors) |
| Shared extras | `node shared/daily-mobile/test_extras.js projects/daily-game/frog-dino-catch` | **PASS** |
| Functional | `node tests/e2e/functional.js` | **454 PASS / 5 FAIL** (459 checks) |
| Mobile | `node tests/e2e/mobile.js` | **104 / 104 PASS** |
| Mobile QA | `node tests/e2e/mobile_qa.js` | **63 / 63 PASS** |

All 5 functional FAILs are real game issues (listed below). None is caused by the tests.

### What the functional suite covers (by `--only=` name)
`boot`, `keyboard`, `pointer` (mouse follow, HUD hover never pulls Pebble), `touch` (CDP real touch, second finger = Frog Hop
and never steers), `action` (lily-pad button, recharge), `scoring` (egg, golden ×5, streak ×2 at 8 / ×3 at 20, a miss ends
the streak, a pinecone costs a heart), `pause` (Esc/P, window blur auto-pause, held keys cleared), `over` + `overkeys`
(best score per difficulty, NEW!, restart lock, Score Card button by keyboard), `input`, `settings` + `settings2`
(persistence, volume slider, `?mute=1` never saved), `custom` + `custombg` (generated PNG/JPEG via `setInputFiles`, bad file,
5000×4000 and 6000×6000 images, reset, reset all), `layout` (13 viewports incl. 844×390, 390×844, 1024×768, 1366×1024 at
DPR 2–3, safe areas, no page scroll), `focus`, `loudness`, `long` (bot run), `assets` (every sprite + **DOM and canvas text
scan for old names**), `scene` (Mama, footprints, landings, lily-pad button on 12 viewports), `ballistics`.

New for this game:
- `helper`: Sprout appears at streak 5 (`helper` event, enters from the side away from Pebble), "Sprout is here to help!",
  her egg and golden-egg catches score like Pebble's (streak +1, nest +1, ×mult), a pinecone bounces off her ("Boing!", no heart lost),
  Pebble wins an egg both could catch, she leaves after a miss and after a pinecone bonk ("Bye, Sprout!", cooldown 6 s), streak 5
  during the cooldown does not call her but streak 10 after it does, she leaves when her time runs out, a season change removes her
  without an event, in normal play she claims only far eggs (never pinecones), her sprite is drawn.
- `seasons`: filling the nest goes Spring → Summer → Autumn → Winter → Spring (lap 2), the renderer and weather follow,
  heart bonus per clear, nest targets 18/22/26/30, autumn gusts + windsock (not in spring), Level length Short = 0.7× also after a real clear.
- `flags`: `?speed ?bot ?skill ?autostart ?autorestart ?seed ?diff ?level ?debug ?mute` work for the session and none is saved in the settings;
  a plain reload goes back to the defaults.
- `speed16`: 60 s of bot play at speed 16 (level 5 reached, about 14 Sprout visits), no NaN, items/fx/particles stay limited, then hands off
  until game over → autorestart starts a new game, no console errors.

## Issues

### P2-1 How to Play: the OK button is cut off on 16:9 desktop windows
- Repro: desktop 1280×720 (also 1366×768 and 1920×1080), Title → How to Play. The panel is taller than the window
  (scrollHeight 733 vs 692 px at 1280×720). "OK, let's catch eggs!" is half under the bottom edge and you must scroll to reach it.
  The new Sprout sentence in card 3 made the text longer than in the scaffold. Tests: `layout 1280x720@1/@2`, `layout 1920x1080@1`.
- Where: `game/index.html:84` (card 3 text), `game/css/style.css:26` (`.panel` max-height 94vh, overflow auto) and `:273`
  (the sticky menu applies only when max-height ≤ 430 px).
- Fix: make the button sticky at every size, `#scrHow .menu{position:sticky;bottom:0;background:inherit;padding-top:4px}`
  (move the rule out of the `@media (max-height:430px)` block), **and** make the text shorter so it fits without scrolling. For example,
  card 3: "Catch egg after egg: **×2** at 8, **×3** at 20! At a streak of **5**, baby **Sprout** comes to help. An egg in the grass ends the streak."
  Another option is `@media (max-height:800px) and (min-width:900px){#scrHow .how p{font-size:calc(var(--u)*1.4)}}`.

### P3-1 Two announcements on top of each other at streak 20
- Repro: get a streak of 20 while Sprout is away (no cooldown). "×3 STREAK!" and "Sprout is here to help!" are both drawn at
  (480, 150) and the words overlap. Test: `helper: at streak 20 …`.
- Where: `game/js/render.js:160` (multup text y 150) and `game/js/render.js:175` (helper text y 150).
- Fix: draw the helper text lower, for example `y: 200`, or shift it when a big text is already showing:
  `const busy = this.texts.some(t => t.big && t.life < t.max && Math.abs(t.y - 150) < 30); … y: busy ? 200 : 150`.

### P3-2 A bot game (`?bot=1`) saves a best score
- Repro: open `?bot=1&diff=hard&autorestart=1…`. When the bot's game ends, `pdc:best_hard` is written, and the high score on the
  real player's Title screen can come from the bot. All daily games share one GitHub Pages origin. Test: `flags: a bot run … best score`.
- Where: `game/js/main.js:143-144` (`gameOver` saves the best score whether or not the bot played).
- Fix: `if (newBest && !this.botMode) PD.Storage.set(key, String(w.score));`. Use the same condition for `newBest` in the panel
  (or save only when `!this.bot`).

### P3-3 The HUD has no helper timer
- REQUIREMENT "Screens" lists a "helper timer" in the HUD. `hud()` draws no timer, so a child can't see when Sprout will leave.
  The timer value already exists (`world.helper.timeLeft`).
- Where: `game/js/render.js:735-802` (`hud()`).
- Fix: while `w.helper.on && w.helper.state !== 'leave'`, draw a small pill next to the streak pill: a `sprout_idle` icon 26 px
  plus an arc that runs down by `timeLeft / cfg.helperTime`, in the same style as the Frog Hop meter at `render.js:757-759`.
  Or draw a small arc over Sprout's head.

### P3-4 Outdated project CLAUDE.md
- `CLAUDE.md` still describes Rivet's Treasure Catch (the pirate ship, coins, the X, Sunny Cove…, dated 2026-12-04, with the old test counts). Not visible to the player,
  but it gives wrong information to the next agent.
- Fix: rewrite Goal, Status and Stack for Pebble's Dino Catch (internal id table from `docs/DESIGN.md`), and update the test counts above.

### Old names (review of main.js, ui.js, render.js, app/main.go)
**Visible to the player: none found.** The DOM text scan and the canvas `fillText` scan (every season, banners, HUD, popups, game over) found
no Rivet / coin / coconut / treasure / pirate / ship / beach / sand / X. `app/main.go` is clean: window title, message boxes,
and log say "Pebble's Dino Catch", port `127.0.0.1:47700` (falls back to a free port), data in `%APPDATA%\PebblesDinoCatch\data`,
WebView2 data in `%LOCALAPPDATA%\PebblesDinoCatch\WebView2`.

Old names in comments and internal ids only (P3, cleanup when convenient; the ids `ship`, `snail`, `jet`, `jar`, `cannon` burst, `sand`
particle are kept on purpose, see DESIGN):
- `game/js/main.js:206`: comment "Jet Hop" → "Frog Hop"
- `game/js/main.js:368`: "sand puffs" → "grass bits"
- `game/js/render.js:25`, `:136`: "sand puffs" → "grass bits"
- `game/js/render.js:96`: "on-screen spring (Spring Hop) button" → "lily-pad (Frog Hop) button"
- `game/js/render.js:432`: "Beach + mirrored copies" → "Meadow + mirrored copies"
- `game/js/render.js:518`: "Spring Hop keeps its height cue" → "Frog Hop"
- `game/js/render.js:522`, `:652`: method `drawRivet` → could be renamed `drawPebble` (internal)
- `game/js/render.js:620`, `:623`: "brown sand", "rolling on the sand" → "grass"
- `game/js/render.js:734`: "treasure chest … pennant next to the chest" → "new nest … windsock next to the nest"
- `game/js/ui.js:129-130`: medal comment cites the scaffold's playtest (2026-12-04). The thresholds 700/2500/8000/13000 were not re-tuned for this game (see the playtest report).

## Not verified
Real iPhone/iPad hardware and Safari (touch emulated in Chromium only), how the sound actually sounds, the Windows exe.
