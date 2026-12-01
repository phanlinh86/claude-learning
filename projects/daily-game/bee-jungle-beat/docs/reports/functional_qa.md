# Functional QA: Zuzu's Treehouse Beat (2026-12-01)

Report-only pass: no file in `game/` or `app/` was changed. Tests rewritten for this game: `tests/e2e/functional.js`, `tests/e2e/mobile.js` (the fork's versions referred to Pip, upper/lower lanes, gems and `laneAt(y)`).

## How to run
```
cd projects/daily-game/bee-jungle-beat
node tests/unit/run.js
node tests/e2e/smoke.js
node tests/e2e/functional.js            # ~8 min; --only=menus,input,judging,easy,progression,settings,pause,custom,storage,layout,soak,focus,wrapper
node tests/e2e/mobile.js                # ~3 min
cd ../../.. && node shared/daily-mobile/test_extras.js projects/daily-game/bee-jungle-beat
```
Screenshots: `tests/out/qa_*.png`, `tests/out/mobile/*.png` (gitignored).

## Totals
| suite | result |
|---|---|
| unit (`tests/unit/run.js`) | 28 / 28 pass |
| smoke (`tests/e2e/smoke.js`) | OK, zero console errors |
| shared extras (`test_extras.js`) | 28 / 28 pass |
| functional (`tests/e2e/functional.js`) | **342 pass, 8 fail** (all 8 are real issues below) |
| mobile (`tests/e2e/mobile.js`) | **323 pass, 6 fail** (all 6 are real issues below) |

Every remaining failure is a real game/repo bug and is left failing on purpose. Test bugs found while writing the suites (advancing the frozen clock over untapped coins emptied the buzz meter; Easy chip counted over two frames) were fixed in the tests.

### What the functional suite covers
Boot + zero console errors, all default art loaded, attract demo; every menu (title, How to Play, Settings, Change Pictures, Pause, Pause → Settings, Game Over, back buttons and Esc); drum input with ← ↓ → / A S D / J K L (+ ArrowUp alias), held-key repeat, mouse click by drum column incl. boundaries (`renderer.laneAtX`), right click, Space/Enter on Normal (Zuzu's drum); HUD/menu pointerdown never plays; judging timed from `JB.debug.world` notes (perfect at landing on the right drum for 12 coins with all 3 key sets, a real-time ¼-speed tap inside the perfect window, good, outside window, wrong-drum miss, untapped miss + bounce/fade, early miss, empty-tap cost, ±100 ms offset, mouse catch, sun ×3, ×2/×3/×4 cap, two-key chord on floor 3); Easy one-button (any letter/digit, P/M keep their jobs, Ctrl+key ignored, any column, floor 1 unlosable); floor change by bot clear and `gotoLevel` 0–4, 7 with gravity kind / BPM / re-solved gravity / visuals / music / HUD badge, round 2; best per difficulty, medals, reset best; settings persistence under `bjb:`, `?mute=1` never saved (M key, HUD button, other saves), corrupted settings; pause/resume, blur and visibility auto-pause, no pause on the nap; custom pictures via file chooser and `setInputFiles` for hero, coin, helper (Bongo), bg_roots…bg_moon, bad file, text file, 4000×3000 image, 7 × 12 MP photos, shapes, reset one / reset all, gameplay draws them; storage contract + fake native bridge (`?app=1`: ffStoreAll/Set, ffFullscreen, ffQuit); layout at 667×375, 844×390, 390×844, 1024×768, 1366×1024 (DPR 2–3), 1920×1080, 1280×720@1.5 incl. rotation mid-game; soak at speed 16 (6 floors, all 3 gravity kinds, round 2, ≤ 105 coins/song, ≤ 5 in the air, particles ≤ 93, fx ≤ 40, p95 frame 5 ms, no errors, autorestart); focus / double trigger; static review of `app/main.go`.

### What the mobile suite covers
isMobile + hasTouch at 844×390@3, 390×844@3, 1024×768@2, 1366×1024@2, 768×1024@2, 667×375@2 with real CDP touch: buttons answer on finger up (not down), slide-off cancels, ghost click swallowed; a finger in each drum column at the landing catches that coin perfect; high-in-column and on-deck taps; two-finger taps and a two-finger chord on floor 3; swipe = one tap, no scroll/zoom; HUD taps never drum; tap chips on floors 1–2 only (3 under the drums, 1 on Easy); drums, Zuzu (all 3 positions), Bongo, HUD on screen and clear of the score plate; highest coin arc below the score plate; rotation (no rotate prompt, keeps playing, drums still hit); game over; simulated notch/home indicator (HUD, plate, drums, Zuzu, Bongo inside the safe area).

## Issues

### 1. P2: Enter / Space on a focused "Menu" or "Score Card" button on Game Over restarts the game
**Repro:** play until Game Over, wait 1 s, press Tab to focus **Menu** (or **Score Card**), press Enter or Space. Expected: go to the menu / open the card. Actual: a new run starts (`functional.js` focus: 3 FAILs). On iPad with a keyboard, or a parent using Tab, the Menu button can never be reached by keyboard.
**Where:** `game/js/main.js:217` — the game-over shortcut ignores which button has focus (the title branch at :218–221 already checks it).
**Fix:**
```js
if (this.mode === 'over' && (e.code === 'Enter' || e.code === 'Space')) {
  const f = document.activeElement;
  if (f && f.tagName === 'BUTTON' && f.id !== 'btnAgain') return;   // Menu / Score Card answer their own key
  e.preventDefault(); if (this.canRestart()) this.startGame(); return;
}
```

### 2. P2: iPad portrait: the play box starts under the HUD; Moon Lookout coins fly behind the score plate and a big empty band is left under the drums
**Repro:** iPad portrait (768×1024 or 1024×1366), `?level=3`. Coin apex is at logical y 52 while the score plate reaches y 76 (`functional.js` layout "rotated" ×2, `mobile.js` ipad-portrait + 2 rotated FAILs). Screenshot: `tests/out/qa_portrait_moon_768x1024.png`. Phones in portrait are fine (the box is width-limited there).
**Where:** `game/js/render.js:99` — in portrait `bh` is computed with a 120 px bottom margin but `deck` uses `max(120, 0.2·VH)` (192 px on a 960-tall iPad), so `box.y = deck − 0.97·bh` lands 72 px above `top`.
**Fix:** derive the box height from the deck that is actually used:
```js
else {
  deck = Math.round(VH - I.bottom - Math.max(120, VH * 0.2));
  bh = Math.min(bw * 1.15, (deck - top) / G.deckY);
}
```
(iPad portrait: box.y becomes 76 = `top`; iPhone portrait unchanged because `bw·1.15` is the smaller term.)

### 3. P2: README.md is still Momo's Dino Drums (wrong play link)
**Where:** `README.md:3–30` — the story, controls, Pip rules and the **play link `…/panda-dino-drums/game/`** are the fork's. Anyone using the README link plays the old game.
**Fix:** rewrite the README from `REQUIREMENT.md`; the link should be `https://phanlinh86.github.io/claude-learning/projects/daily-game/bee-jungle-beat/game/`; controls ← ↓ → / A S D / J K L, Space/Enter = Zuzu's drum; remove Pip/gem/rail text.

### 4. P3: Game Over stats: "Reached: Floor 1 · Root Hollow" sticks out of its card on iPhone portrait
**Repro:** 390×844, die on floor 1. The `.st` span is `nowrap`; the Reached line is 192 px wide and ends 2 px outside the panel's content box, past the beige card edge (`tests/out/qa_over_390.png`; functional layout 390×844/over and mobile iphone-portrait FAIL).
**Where:** `game/css/style.css:326` (`.stats .st{white-space:nowrap}`), text built in `game/js/ui.js:145`.
**Fix:** let only the Reached line wrap (it is the last `.st`):
```css
.stats .st:last-child{white-space:normal}
```

### 5. P3: "NEW!" best badge is clipped by the Game Over panel on landscape phones
**Repro:** 844×390 or 667×375, finish a run with a new best: the rotated NEW! badge pokes 5–6 px past the panel and is cut off (`tests/out/mobile/iphone-se-landscape_over.png`; mobile iphone-landscape / iphone-se-landscape FAIL, panel scrollWidth 439 > 434).
**Where:** `game/css/style.css:193` (`.new-best{right:calc(var(--u)*-5.6)…}`).
**Fix:** keep it inside the card:
```css
.new-best{right:calc(var(--u)*-1.2);top:calc(var(--u)*-1.6)}
```

### 6. P3: Fork names left in the build files and docs
- `app/go.mod:1` `module momosdinodrums` → `module zuzustreehousebeat`.
- `tools/build.sh:5` comment `# projects/daily-game/panda-dino-drums` → `# projects/daily-game/bee-jungle-beat`.
- `CLAUDE.md` (project) still describes Momo / Pip / Dino Lookout, dated 2026-11-16, with the fork's test counts → rewrite Goal/Status/Stack for Zuzu (3 drums, gravity arcs, no helper).
- Comments: `game/css/style.css:318,321,333` ("Momo"), `game/js/weather.js:386` ("Momo's drumsticks"), `game/js/main.js:176` ("0 upper, 1 lower").
(functional wrapper section: 2 FAILs for go.mod and build.sh.)

### Not bugs (checked)
- `app/main.go` (static review; `go vet` could not fetch the WebView2 module offline, `gofmt -l` clean): port 47634 with free-port fallback, `ffStoreAll/Set/Del` bound before `Navigate`, key whitelist `^[a-zA-Z0-9_\-]{1,64}$` matches every key the game writes, atomic tmp+rename writes with a 12 MB cap, full screen via `Dispatch` on the UI thread with WINDOWPLACEMENT restore, `ffQuit` → `Terminate`, single-instance mutex, browser fallback has no `?app=1` (no Quit button). Names are all ZuzusTreehouseBeat. One pre-existing nit: if 47634 is taken in the no-WebView2 fallback the origin (and therefore localStorage) changes between runs; harmless in the normal WebView2 path, which uses the native store.
- A corrupted saved offset (`"abc"`) does not break judging (`World.tap` treats NaN offset as 0).
- Bongo's sprite box starts 6 logical px left of the screen on phone portrait (`bongo.x = −6`); only transparent padding is cut, he is fully visible.
- No rotate prompt exists; the game plays in both orientations and re-lays out mid-run (tested on all devices).
