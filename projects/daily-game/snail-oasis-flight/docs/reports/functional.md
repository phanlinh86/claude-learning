# Functional QA: Nutmeg's Oasis Orbit (combo-meter twist)

Date: 2026-12-31. Tester: functional QA agent. Report-only pass: only `tests/e2e/functional.js` and this file were changed; nothing in `game/`.

Suite: `node tests/e2e/functional.js` (Playwright Chromium, file:// with `--allow-file-access-from-files`, ≈ 5.5 min). It prints one PASS/FAIL line per check and exits 1 on any failure.
Options: `--only=menus,focus,inputs,doubletap,scoring,settings,pictures,layout,combo,autopause,text,assets,weather,leaves,soak` and `--soak=N` (seconds of the speed-16 bot run, default 60).
Screenshots: `tests/out/func-*.png` and `tests/out/weather-*.png` (gitignored).

## Result: 388 passed, 1 failed

| Section | Pass | Fail |
|---|---|---|
| menus (boot, title demo, How/Settings/Pictures, pause, game over) | 38 | 0 |
| focus (keyboard focus, 0.7 s restart lock) | 13 | 0 |
| inputs (Space/↑/W/Enter, click, touch on iPhone 13 + iPad Pro 11; HUD buttons never puff) | 36 | 0 |
| doubletap | 5 | 0 |
| scoring (leaf/pass/bump/sand, hearts, planets, +5 clean, medals) | 31 | 0 |
| settings + best score (`noo:` keys, tainted runs, reset) | 36 | 0 |
| pictures (generated PNG/JPEG via setInputFiles, 5000×4000, text/corrupt files, shapes, reset) | 18 | **1** |
| layout (1280×720@1, 844×390@3 touch, 1024×768@2 touch, 1366×1024@2 touch, iPhone SE, 390×844@3 portrait) | 56 | 0 |
| **combo (new)** | 50 | 0 |
| autopause | 11 | 0 |
| text (leftover fork words) | 2 | 0 |
| assets | 8 | 0 |
| weather (4 planets, particles, warp, crossfade) | 63 | 0 |
| **leaves (new, flutter motion)** | 6 | 0 |
| soak (bot at speed 16) | 15 | 0 |

## What changed in the suite
- **Removed** the `wind` and `leafwind` sections, the gust/streak checks in `weather` and the gust counters in `soak` (the wind twist is gone).
- **New `combo` section** (headless `NOO.World`s plus the live game):
  - Leaves 1–3 fill pips 1–3 at ×1; the 4th gives ×2 with pips 0 and exactly one `multUp {mult:2}`; every catch emits `combo {pips, mult}`.
  - Leaf score = multiplier. `leaf.score`/`leaf.mult` are checked all the way up: multUp order ×2, ×3, ×4, ×5 after 16 leaves. At the ×5 cap the pips fill to 4 and stay there, with no more multUp, +5 per leaf, `stats.maxMult` 5 and `stats.sprouts` 4.
  - A miss on Normal and Hard resets the pips and drops one step (`comboMiss` plus `multDown {why:'miss'}`), with ×1 as the floor. One leaf counts as only one miss, and caught leaves never count. On Easy a miss resets the pips and keeps the step (`missDropsStep:false`).
  - A bump, against a lantern or the sand, drops one step on every difficulty (`multDown {why:'bump'}`). At ×1 it only resets the pips, and there is no second drop during the safe blink.
  - A level change (natural or `gotoLevel`) keeps the combo. The windcatcher spin eases to `fanIdle + fanPerMult·(mult−1)`.
  - Live game:
    - The HUD meter is drawn every frame while playing, top-centre and on screen.
    - A pixel probe shows the meter change from ×1/0 to ×3/2 to ×5 full.
    - Four real catches trigger `multUp`, which shows a sprout on the shell, a "×2!" popup and the `multUp` sound.
    - A miss on Easy makes the meter shake and keeps ×2.
    - A bump makes the sprout fall off (droop) and plays the `multDown` sound.
    - The meter is not drawn on the title.
    - On a phone at DPR 3, 16 catches give ×5 with 4 sprouts.
- **Layout:** the configs are now the ones in the brief, plus iPhone SE. Each one also checks that the combo meter is on screen, clear of the pause and mute buttons, and at least 20 CSS px tall.
- **Weather:** the particle expectations now come from `weather.js` and DESIGN §5:
  - dune: dust and sparkle (room), palm leaves (outside)
  - mesa: dust (outside and room), sparkle
  - ring: seed (room), dust (outside)
  - night: stars (outside), seed (room)

  No streaks show during normal flight. A level change streams warp streaks from right to left, emission stops after ≈1.2 s, and the last streaks fly off.
- **Leaves:** across 6 seeds, the flutter amplitude is 0.35–0.6 rad at 0.7–1.1 Hz with a 6–10 px world-relative sway. The leaves sink gently and always stay inside the flyable band.
- **Soak** (skill 0.3, Normal, 60 s):
  - The combo is always valid (×1..×5, pips 0..4, full pips only at ×5).
  - Every leaf scores exactly its multiplier.
  - Real multUp, multDown and comboMiss events all happen.
  - There are no gust events, and pup.x stays within 25 px of home.

  With the brief's flags (skill 1, Easy), the bot reaches all 4 planets and round 2 and builds a ×5 crown.
- **Text:** the banned-word list now holds the fairy-forest, wind and factory words: Ziggy, gem, fairy, forest, glade, hollow, moonwood, gust, windy and so on. "pup" and "battery" are banned only in the DOM, because the code keeps them as internal ids.
- Night darkness: `gotoLevel(3)` is now checked as "dusk deepening" (> 0.35 after 1.2 s), because darkness ramps to 0.62 by ≈12 s (docs/MECHANICS.md: "night 0.62 from ≈12 s"). The 0.62 plateau is still checked at levelT 40.

Soak run (seed 5): 30 games, 697 leaves, 111 multUp, 76 multDown, 52 comboMiss, max ×5, 0 console errors, max 157 particles.

## Bugs

### B1 (P2): "Oasis background" preview in Change Pictures shows see-through arches
- **Repro:** open the title, then Change Pictures, and look at the third slot. The arch openings are transparent: the panel colour shows through instead of the dunes. Check `pictures: oasis background preview shows the outside view…` gets alpha 0 at (150, 80).
- **Cause:** `game/js/ui.js:164` draws `A.img.outside_sunny`, a zone key left over from the fork. The zones are now `dune/mesa/ring/night`, so the image is `undefined` and nothing is drawn behind the wall.
- **Fix:** `game/js/ui.js:164` → `const im = A.img.outside_dune;`

### Notes (not failures)
- P3: on the smallest phone (iPhone SE landscape, 568×320) the combo meter is 22 CSS px tall, with leaf pips of ≈15 px. It is readable but small for a 4-year-old. On 844×390 it is 30+ px. If wanted, add a `Math.max(1, 0.75 / cssScale)` scale for the meter on small screens in `render.js:_meter` (`render.js:632`).
- `CLAUDE.md` in this folder still describes Ziggy's Windy Wood: the `zww:` prefix, wind gusts and the old pass counts. It needs updating at integration.
- Screenshots I looked at: `func-combo-x3.png` (1280×720 Honey Dune, meter ×3 with 2 pips, banner), `func-combo-x5-phone.png` (844×390@3 Twin-Moon, 4 sprouts on the shell, lamps lit, ×5 badge) and `func-layout-390x844.png` (portrait: HUD and meter sit above the play area, nothing clipped). All three look right.
