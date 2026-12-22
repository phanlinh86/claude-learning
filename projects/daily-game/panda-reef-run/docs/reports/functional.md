# Functional QA: Suki's Cupcake Reef (2026-12-22)

Scope: the browser game (`game/`), the magnet twist, menus, input, storage, layout on 6 sizes, a long ×16 bot run, and a
static review of the Go/WebView2 wrapper (`app/main.go`). This is a report only: nothing in `game/`, `app/`, `tools/` or
`docs/DESIGN.md` was changed. Only the test suites in `tests/e2e/` were updated.

## 1. Results

| Suite | Command | Result |
|---|---|---|
| functional (full) | `node tests/e2e/functional.js` | **489 PASS, 1 FAIL, 4 WARN** (15 groups). The FAIL is game bug P2-1. |
| functional (quick) | `node tests/e2e/functional.js --quick` | 475 PASS, 1 FAIL (the same one), 4 WARN |
| mobile | `node tests/e2e/mobile.js` | **223 PASS, 0 FAIL, 1 WARN** (7 devices) |
| mobile_qa | `node tests/e2e/mobile_qa.js` | **148 PASS, 0 FAIL, 4 WARN** |
| smoke | `node tests/e2e/smoke.js` | clean (exit 0, no console errors; 1 bot game reached level 4) |
| unit | `node tests/unit/run.js` | **32/32** |
| extras | `node shared/daily-mobile/test_extras.js projects/daily-game/panda-reef-run` (repo root) | **EXTRAS PASSED** (29 checks) |

Before the suites were updated, the fork's assertions failed as expected: functional had 31 FAILs (visibility/mist values,
"Misty Dawn", "Sleepy time", the 0.65 s jump airtime, the HUD labels, plus 3 timing flakes in the restart lock), mobile had
14 and mobile_qa had 12 (the old light/vis table).

Per functional group (full run): boot 16, menus 36, input 56, scoring 35, light 69 (+1 FAIL), **magnet 49**, best 12,
lifecycle 14, focus 16, settings 21, storage 10, pictures 29, layout 101, soak 15, wrapper 10.

Key measurements:
- First magnet (Normal, seed 7, bot): spawned at play time 5.9 s, 28 u ahead in lane +1, with a clean lane (no tower or log
  within ±3 u, not in a log row). It **arrives at 9.87 s** and is taken at 9.82 s. Without the bot (seed 11) it also arrives
  inside 7–13.5 s.
- Magnet length measured as exactly 7.00 s of game time (Normal). Easy is 9 s and Hard is 6 s. In the last 1.5 s `warn` is
  set, 3 `magnetTick` sounds play, then `magnetOff`.
- Pull: 6 cupcakes in all 3 lanes (including 2 in the air) are all collected within 1 s. Each scores +10, the combo goes up
  by 6, `stats.pulled` goes up by 6. Paths never go faster than speed + 10 u/s. Side-lane paths curve away from a straight
  line. A cupcake 20 u ahead is not pulled until it comes within reach, and then it is collected too.
- ×16 bot full day (Easy, skill 1): 0 bumps, 11 magnets, 152 cupcakes pulled.
- ×16 soak (Normal, skill 0.8, 75 s real, 17 levels): 55 pickups, 55 on/55 off events, never more than 1 magnet object on
  the track, nothing stuck. Up to 26 objects, 86 particles and 7 texts; caches at 419. No errors.

## 2. Game issues (for the integrator)

### P2-1: The dawn hint "Swipe to change lanes! Grab the magnet!" never appears at the start of a run
The magnet is the twist, and this hint is the only place in the game that introduces it. Outside the How to Play screen,
a child is never told about the magnet. `render.js` only draws `ZONE_INFO[z].hint` while `gravMsg > 0`. `gravMsg` is set
only by a `levelUp` event (`render.js:515`), and `attach()` resets it to 0 (`render.js:119`). A fresh run starts with
`showBanner(z)` and no event (`main.js:88`), so level 1 shows the banner and then only the input hint pills. The dawn hint
does show at the *next* day's dawn.
- Repro: open the game, press Play, watch for 6 s. Every canvas text is logged and "Grab the magnet!" is never drawn
  (desktop and phone). Test: `functional.js` → `[light] L1: the dawn hint … is shown at the start of a run` (FAIL).
- Fix (`game/js/main.js:88`). I checked this by patching it in the page: the hint shows under the banner, clear of the HUD
  and the tap pills, on 1280×720, 390×844 and 844×390.
```js
      this.renderer.showBanner(z);
      this.renderer.gravMsg = 2.6;          // show this time of day's hint (dawn: "…Grab the magnet!") after the banner
```

### P2-2: `README.md` and `CLAUDE.md` are still the fork's (Suki's Dino Cake Dash, a fox, visibility twist)
- `README.md:1-28`: the title, the pitch (fox, Dino Valley, mist/lantern), "Misty Dawn … Starry Night", the
  **play link points at `…/fox-dino-run/game/`**, and the test notes mention "visibility fairness".
- `CLAUDE.md:1-39`: the goal and status describe the fork. `CLAUDE.md:38-39` tells agents to run
  `python3 shared/daily-mobile/apply.py fox-dino-run` and `test_extras.js projects/daily-game/fox-dino-run`. **An agent
  that follows these steps would edit the other game.**
- Fix: rewrite both for panda-reef-run. Use the play link `…/projects/daily-game/panda-reef-run/game/`, the command
  `apply.py panda-reef-run`, the twist = magnet (MECHANICS §3), vis is constant at 36, and update the rules list (cupcakes
  differ by shape and colour; the magnet is always in a safe lane, unit-tested; `scr:` prefix). Rule `CLAUDE.md:36`
  ("Visibility fairness") should become the sight/track fairness plus magnet safety rules from MECHANICS.

### P3-1: The magnet "fwip" sound plays on the death frame, after the game-over lullaby
`world._updateMagnet` ends the magnet when `phase !== 'play'`, which is right. `handleEvents` still plays `magnetOff`,
because `mode` is still `'playing'` while Suki is dying. Recorded order: `bump, heartLost, over, magnetOff`.
- Fix (`game/js/main.js:263`):
```js
          case 'magnet': if (sound && (e.on || this.world.phase === 'play')) A.play(e.on ? 'magnetOn' : 'magnetOff'); if (A.setMagnet) A.setMagnet(!!e.on); break;
```

### P3-2: On desktop the dawn hint says "Swipe" (once P2-1 is fixed)
`ZONE_INFO[0].hint` (`render.js:19`) is "Swipe to change lanes! Grab the magnet!" on every device. A keyboard player would
read "Swipe".
- Fix (`render.js:749`): `const s = z === 0 && !(SR.Game && SR.Game.isTouch) ? 'Use ← → to change lanes! Grab the magnet!' : ZONE_INFO[z].hint;`

### P3-3: `SR.debug.giveMagnet()` also works on the title demo world
It returns `true` and the demo bot gets a magnet (`main.js:349`). This is test-hook only, but DESIGN §5.4 implies a run.
- Fix: `giveMagnet() { return Game.mode === 'playing' ? Game.world.giveMagnet() : false; }`

### P3-4: Leftovers from the fork (cosmetic)
- The comment at `render.js:327` says "far things fade into the mist / dusk … fairness rule uses vis". It is now just the
  5 u draw-distance fade.
- `render.js` still uses fork names `gravMsg`, `gravPulse` and `_biomePill` (the tests read `_biomePill`, so if it is
  renamed, rename it in `tests/e2e/*.js` too).
- `app/main.go:212-214` has two comments for the port loop that say the same thing.

### Pre-existing (inherited from the fork, still WARN, not caused by today's changes)
- **P3 storage, native `del()` failure** (`storage.js` `del`): the value is removed from memory even when `ffStoreDel`
  fails, so the game shows "reset" but the file is still on disk after a restart. Fix:
```js
    del(k) {
      const prev = this.cache[k]; delete this.cache[k];
      const seq = (this._seq[k] = (this._seq[k] || 0) + 1);
      const fail = () => { if (this._seq[k] === seq && prev !== undefined) this.cache[k] = prev; return false; };
      if (this.native) return Promise.resolve(window.ffStoreDel(k)).then(ok => ok === false ? fail() : true).catch(fail);
      try { localStorage.removeItem(PREFIX + k); return Promise.resolve(true); } catch (e) { return Promise.resolve(fail()); }
    }
```
- **P3 storage, two failed native writes that finish out of order** end with the never-saved first value (`'1'`) in
  memory. Fix: keep `this._saved[k]` (the last value the host confirmed), set it when a write succeeds, and in `fail()`
  roll back to `this._saved[k]` instead of `prev`.
- **P3 two fingers**: a second finger replaces `Game._swipe` (mobile_qa WARN on 4 devices). Fix: track the swipe by
  `pointerId` and ignore other pointers until it ends.
- **P3 iPhone SE portrait (375×667)**: the Change Pictures "Done" button is below the fold. The panel scrolls, but Done is
  not tappable without scrolling (mobile WARN). Fix: make `#scrCustom .menu` sticky at the bottom of the panel
  (`position: sticky; bottom: 0; background: inherit`).
- `?diff=` test flag: the clicked difficulty is saved but not highlighted (test-flag only, WARN).

### Wrapper (`app/main.go`) review: no bugs found
Ports are tried in order 47711 → 47721 → 47731 → 47741 → any free port. The loop assigns the outer `ln, err` (no `:=`
shadowing), on 127.0.0.1 only, with `Cache-Control: no-store` and `?app=1`. Every title, message box, the mutex
`Local\SukisCupcakeReef.SingleInstance`, `%APPDATA%\SukisCupcakeReef\data` and the WebView2 profile use this game's names.
The manifest and `go.mod` match. The bindings `ffStoreAll`/`ffStoreSet`/`ffStoreDel`/`ffFullscreen`/`ffQuit` match what
`storage.js` and `main.js` call. Every key the game writes passes `^[a-zA-Z0-9_\-]{1,64}$`. The 12 MB cap is above the
largest picture (< 2.5 MB). Writes are atomic (tmp + rename) under a mutex. Port 47711 is not used by any other daily game.
(The exe was not run: no Windows here.)

## 3. Test-assumption updates (not game bugs)
`tests/e2e/functional.js`:
- Times of day: Rosy Dawn / Sunny Noon / Golden Sunset / Glowing Night. HUD labels Dawn/Noon/Sunset/Night. Light
  0.85→1, 1, 0.95→0.72, 0.6. **vis = 36 everywhere** (the fork's mist/vis table and its vis-fairness check are gone). New
  checks: no fade before 31 u, `ZONE_INFO` hints, "Head-lamp on!".
- Swim-hop apex 1.05 u / airtime 0.80 s (was 1.01 / 0.66). The buffered-jump press moved to `airT > 0.69`.
- Text and name updates: "The party can wait a little!", stats Cupcakes / Magnets / Swim-hops / Longest hop, slots
  `Suki|Cupcake|Rosy Dawn|…|Glowing Night`, How to Play (cupcake / swim-hop / magnet), `giveMagnet` in the debug hooks,
  `magnet.svg` in the asset table, and a scan for fork words in every screen.
- New `magnet` group (49 checks, §1), magnet HUD pill layout checks per size, magnet checks in the soak (on/off balance,
  ≤ 1 object, nothing stuck, `stats.magnets`/`pulled`), and a new `wrapper` group (static `main.go` checks).
- Layout sizes now include **1920×1080** (and `--quick` covers 1280×720, 1920×1080, 844×390, 390×844, 1024×768,
  1366×1024).
- Restart-lock flake: the lock is now re-armed before every Enter press. Under CPU load, 5 CDP key presses took more than
  0.7 s, so the game restarted correctly and 3 checks failed by accident.

`tests/e2e/mobile.js`: light / vis 36 / head-lamp start values. A new check that the magnet timer pill stays clear of the
buttons, the level pill and the safe area in both orientations, on every device.
`tests/e2e/mobile_qa.js`: new snap values. The ×8 bot run must pick up at least 1 magnet and never have 2 on the track.

Output: screenshots and `results.json` are in `tests/out/functional/`, `tests/out/mobile/` and `tests/out/mobile_qa/`.
