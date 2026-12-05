# Functional QA — Smidge's Castle Flip (2026-12-05)

Report-only pass: only `tests/` and `docs/reports/` were changed. Chromium through Playwright, `file://` with `--allow-file-access-from-files` (functional.js) and a local http server (extra_qa.js).

## Summary

| Suite | Result |
|---|---|
| `node tests/unit/run.js` | **31 / 31 pass** |
| `node shared/daily-mobile/test_extras.js projects/daily-game/dragon-castle-flip` | **EXTRAS PASSED** |
| `node tests/e2e/functional.js` (LONG_RUN_S=75) | **412 pass / 4 fail** (all 4 are game bugs listed below) |
| `node tests/e2e/extra_qa.js` | **63 pass / 0 fail** |
| **Total e2e** | **475 pass / 4 fail** |

Before the update the old suite gave 337 pass / 15 fail. All 15 were out-of-date checks, not game bugs: the particle list, the night light (0.58→0.48, min 0.45), ×5/every-5 combo rules, `w.combo` set without `comboT` (the new lantern decay cleared it at once), the stats text, and the slot names.

### What changed in the tests
- **functional.js**
  - **static:** the new particle list (petal, drop, mote, sparkle, star, puff, bit_0..2, wisp, glow, ember) plus `lantern.svg`. It checks `assets.js` PARTICLES exactly. A wording check (comments stripped) looks for Ollie/Pip/Floor/Greenhouse/leaf/lighthouse/Rooftop text. Another check confirms the How to Play text covers flipping, Boo, fireflies, the lantern ×2…×6 and the chapter door.
  - **rules:** a tier every 4 fireflies, a ×6 cap (+60), and comboBreak 6→0. Easy halves the combo 8→4. Fireflies hover with a bank of ≤ 0.35 rad and face both ways.
  - **new `sLantern` section (16 checks):**
    - `lantern.svg` loads at 64×80.
    - CONFIG.combo is right and the timer windows are 8 / 6 / 4.5 s.
    - `getState()` returns meter / comboT / comboWindow / comboPaused.
    - `hudRects.lantern` sits inside the score panel.
    - The multiplier sequence is c1 c1 c1 c2 X2 … c3 X3, and the meter values in catch events are correct.
    - The glass glows when lit, and the music intensity follows the multiplier.
    - On a `setTrack({})` with no fireflies: comboDrop comes at 6.0 s (×3→×2, combo 4, meter 0, timer refilled), the lantern shakes and the music drops a layer. A second drop puts the lantern out (×1, combo 0), and there is no third drop.
    - The timer freezes in a calm stretch and during Boo's rescue.
    - The page turn after a chapter door starts, moves forward, and ends after about 1 s.
    - A stale page turn after Pause → Restart (this check fails, see P3-1).
  - **light:** chapter ranges are 1.0→0.95, 0.92→0.82, 0.74→0.62 and 0.58→0.48, with a minimum of 0.45. Night darkness must be between 0.35 and 0.52. The beam check now reads the darkness layer's alpha instead of screen brightness: the night "behind" sample landed on a moon window and a candle, so screen brightness gave false failures.
  - **over:** catches 5 fireflies to reach ×2, then checks the stats show `Fireflies: 5 · Best lantern: ×2`, Chapters, Distance and `Reached: Chapter 2 · The Portrait Gallery`.
  - **pictures:** the new slot names. A custom firefly is set with `page.setInputFiles('#filePick')`. Two new checks: the custom-firefly halo colour, and Smidge's "Whole picture" vs "Round" shapes.
  - **layout:** adds iPad Pro 1366×1024@2. For every size it checks the lantern is inside the score panel and clear of the chapter panel and pause/mute. It also checks readability: lantern ≥ 28 css px (smallest measured 33.7 at 390×844), ×N ≥ 16 css px (smallest 19.9), and "×6" stays inside the panel.
  - **long run:** ×16, 75 s real = 19.7 game minutes, 10 games, no errors. The lantern and music values stay in range and the page turn lasts ≤ 1 s.
- **extra_qa.js:** labels renamed.
  - speed16: the darkness bound is now ≤ 0.523 (measured 0.493).
  - New lantern checks sampled on every one of 16,886 steps: 1 ≤ mult ≤ 6, mult = 1 + ⌊combo/4⌋, meter and comboT in range, no NaN. The bot reached ×6.
  - Safe-area insets: the lantern stays inside the safe area at 844×390, 390×844 and both iPad Pro orientations.

Already covered and passing: boot, every menu, click / tap / keys, HUD buttons that don't flip, focus and double-trigger, pause and blur, `dcf:` settings that survive a reload, best scores per difficulty (test URLs don't save unless `?savebest=1`), good / bad / huge / SVG / full-storage pictures and reset, rotate mid-flip, and the Score Card.

## Issues

### P2-1 — Game Over "Reached" line overflows the panel on iPhone portrait in round 2+
- **Repro:** at 390×844 (and 375×667, 430×932), reach any chapter in round 2, then die. The stats line `Reached: Chapter 3 · The Spellbook Library (round 2)` sticks out past the stats box. The panel scrolls sideways (scrollWidth 376 > clientWidth 368) and the text touches the panel border. Screenshot: `tests/out/func_over_390x844_round2.png`. This is the layout FAIL "iphone_port_390x844@3x: scrOver fits the screen".
- **Where:** `game/js/ui.js:131` (`item('Reached', info.reached)` is a single span) and `game/css/style.css` `.stats span{white-space:nowrap}`.
- **Fix:** let the Reached line wrap. Change it to `'<br><span class="reached">Reached: <b>' + info.reached + '</b></span>'` and add `.stats .reached{white-space:normal}`. Or split the chapter name onto its own line (`Reached: Chapter 3<br><b>The Spellbook Library</b> · round 2`).

### P3-1 — A page turn (and lantern flash/shake) left over from a paused run plays over the new run
- **Repro:** go through a chapter door, press Esc within 1 s, then Pause → Restart. The new run opens with the rest of the page sweep (`renderer.page.t` was 0.15). The same happens from Pause → Main Menu → Play within the same frame budget. The cause: `update()` doesn't run while paused, so `page.t` stays frozen.
- **Where:** `game/js/render.js:104-106` (`attach()` resets banner/shake/flash/multShow but not `page`, `lanternFlash`, `lanternShake`, `_emberT`).
- **Fix:** in `attach()` add `this.page = null; this.lanternFlash = 0; this.lanternShake = 0; this._emberT = 0;`.

### P3-2 — A custom firefly keeps stale lime/aqua halos (or default fireflies keep gold halos after a reset)
- **Repro:** start the game (the title demo draws the default fireflies). In Change Pictures, set a Firefly picture and play. The halos of kind 0 and 2 stay lime and aqua, measured as `[214,254,79]` / `[111,239,254]` where gold was expected. The reverse happens after a reset: halos stay gold until the next resize. The cause: the halo stamp is cached under the key `'rad|fly' + kind`, but its colour depends on `custom`.
- **Where:** `game/js/render.js:758`.
- **Fix:** put the colour in the key: `this._radial('fly' + (custom ? 'c' : f.kind), LEAF_RGB[custom ? 1 : f.kind].join(','), 0.22)`.

### P3-3 — Smidge's "Whole picture" shape does nothing (it crops exactly like "Round")
- **Repro:** set a wide photo as Smidge and pick "Whole picture". The photo still fills the ring and the sides are cut off. The test draws a 4:1 red picture and gets red at 0.75 R above the centre for both shapes. "Fit" should leave cream there.
- **Where:** `game/js/render.js:891`. The fit branch is `Math.max(2R/w, 2R/h)`, which equals `2R/min(w,h)`, the same as the circle branch.
- **Fix:** `const k = shape === 'circle' ? 2 * R / Math.min(src.width, src.height) : Math.min(2 * R / src.width, 2 * R / src.height);` (the cream fill behind it already letterboxes).

### P3-4 — Custom firefly ignores the shape choice and rasterizes an unused sprite (code review)
- **Where:** `game/js/render.js:723` and `:739`.
  - `this.spr('custom:leaf', s, s)` is built only for its null check. It squashes the picture to a square at every size, which costs time and memory for nothing.
  - `k = Math.max(28/w, 28/h)` always crops, so "Whole picture" cannot work for the firefly either.
- **Fix:** replace the `spr` call with `if (!SF.Assets.custom.leaf) return null;`. Use `Math.min` when `SF.Storage.get('shape_leaf','fit') === 'fit'`. Optional: add the shape to the `cleaf|` cache key.

### P3-5 — The HUD lantern halo ignores the HUD fade (code review)
- When Smidge runs under the score panel, the panel fades to 0.3 (0.15 during a rescue). The additive lantern halo is still drawn at up to 0.7 alpha over him.
- **Where:** `game/js/render.js:1089` (the halo alpha), and `:1091`, which restores `_hudA[0]` only after the halo.
- **Fix:** `g.globalAlpha = Math.min(0.7, 0.12 * m + 0.5 * (this.lanternFlash || 0)) * (this._hudA ? this._hudA[0] : 1);`.

### Notes (no fix needed / design)
- `audio.js`:
  - The new layers and the noise `when` parameter are correct: `start(t, offset)` with the 1 s buffer, and `setIntensity` clamps to 1..6.
  - `main.js` calls `setIntensity` on catch, combo, comboBreak and comboDrop, and also during the title demo. That is harmless because `startGame` resets it to 1 and the demo has no music.
  - Music, now with its extra lantern layers, still plays on Pause and is scheduled while muted. This was an open item already.
- The timer is drawn as a bar under the lantern, while DESIGN §7 says "a circular timer arc around it". It is readable in every layout. Either update DESIGN or ask the visual QA.
- `gotoLevel()` (bonus 0) never starts the page turn. That is fine for a debug hook; real doors always have a bonus.
- `CLAUDE.md` (Goal / Rules) still describes Ollie, the lighthouse and Pip.
