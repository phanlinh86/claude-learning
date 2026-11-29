# Functional QA — Bizzy's Frosty Kitchen (2026-11-29)

Tester: functional QA agent. Report-only: nothing in `game/` was edited.

## Results

| Suite | Command | Result |
|---|---|---|
| Unit | `node tests/unit/run.js` | **31 / 31 pass** |
| Smoke | `node tests/e2e/smoke.js` | **16 / 16 pass** (SMOKE PASSED) |
| Shared extras | `node shared/daily-mobile/test_extras.js projects/daily-game/bee-kitchen-frost` (repo root) | **28 / 28 pass** (EXTRAS PASSED) |
| Functional | `node tests/e2e/functional.js` | **398 / 398 pass** (FUNCTIONAL PASSED), 5 min 12 s |

The game works. No console errors and no frame errors in any run. The only issues are stale docs and one small presentation bug.

### What changed in `tests/e2e/functional.js`
- Removed the three Coco checks (Coco at combo 5, `byCoco` in the flake event, Coco in game) and `w.coco` in `__qa.calm`.
- **New rule checks (headless World):** flake event carries `idx/combo/air`. `idx` counts 0..n. `air` is true for a catch at z ≥ `airZ` and false on the ground. No helper or `coco` field is left. Shield:
  - The shield starts down and stays down for 9 flakes. The 10th raises it (`shieldUp`, `bubble.on`, `toShield` back to 0) with no extra points.
  - `getState()` exposes `bubble` and `toShield`.
  - A jelly touching the shield pops it (`shieldPop {x,y}`, no `pinch`). Hearts and combo are kept, there is no `comboEnd`, safe time is `shieldInvuln`, Bizzy is not hurt, and the jelly goes dizzy and is bounced more than 20 px away (`stats.blocks`).
  - After the shield pops, the next touch costs a heart.
  - The 10th flake while the shield is up gives +25 (`shieldBonus`) and the bubble stays.
  - The shield stays up through a zone clear and through `gotoLevel`, and `toShield` keeps counting. `reset()` clears it.
  - 20 flakes with a pop in between give 2 shields.
- **New in-game checks:**
  - The "Bubble shield!" ribbon shows on the 10th flake.
  - A jelly hitting the shield shows "Boing! Safe!" and costs no heart.
  - "Bubble bonus +25" shows when the shield is already up.
  - Clearing every zone in turn, including the loop back to the start:
    - banner "*Countertop / Fridge Shelf / Freezer Drawer / Ice Cellar* done!"
    - the intro ribbon names the next zone ("Countertop · Trip 2" after the Ice Cellar)
    - the renderer, weather and `zone` all switch
    - the background particles match the zone (mote/steam → mist/glint → snow → snow/glint)
    - the shield stays up in every zone
  - Screenshots `rules_shield*.png`, `rules_zone1..4.png`.
- **Storage:** every localStorage key starts with `bkf:`.
- Labels renamed from "meadow" to "floor" for the Change Pictures slot.
- Kept as before: boot, every menu and back/Escape, pause/resume/restart/menu, the 0.7 s game-over lock, mouse/touch/keyboard (2nd finger on Pause, ghost click, blur, visibilitychange), and Enter/Space focus and double-start checks. Also settings and best-score persistence (tainted runs are not saved), Change Pictures (generated PNG/JPEG, 4000×3000, text file, fake PNG, Round/Whole, Reset one/all), layouts for desktop plus 844×390 / 390×844 (DPR 3) and 1024×768 / 1366×1024 (DPR 2) with touch, and the speed-16 bot runs.
- Bot runs: skill-1 Normal reached level 11 in 60 s with no errors. The weak Hard bot played 12 games with autorestart. Particles stayed ≤ 149, caches and heap stayed flat.

## Issues

### P1-1: README.md describes the old game and links to the wrong URL
- **Where:** `README.md:3`, `:5`, `:8`, `:10`, `:13`, `:16`.
- **Repro:** open `README.md`.
  - Line 5 "Play" links to `.../daily-game/panda-maker-melody/game/`, a folder that does not exist (it should be `bee-kitchen-frost`).
  - The text talks about Bizzy the **panda** on an **island**, **musical flakes**, **Coco the parrot** at combo 5, **pebble jellies**, "blossom spring to a snowy winter", "Bizzy **walks**", "island meadow", "After winter the year starts again".
- **Fix:** rewrite README from `REQUIREMENT.md` (Pitch, Controls, Score and lose, Levels):
  - Play URL `https://phanlinh86.github.io/claude-learning/projects/daily-game/bee-kitchen-frost/game/`
  - "Bizzy flies towards your finger. Let go to hover."
  - Replace the Coco line with "every 10th snowflake blows a bubble shield (+25 if one is already up)".
  - Picture slots: "Bizzy, the snowflake and the kitchen floor".
  - Zones: Countertop → Fridge Shelf → Freezer Drawer → Ice Cellar, "after the Ice Cellar the trip loops".
  - Date 2026-11-29.

### P2-1: CLAUDE.md (project) describes the old game
- **Where:** `CLAUDE.md:1` (date 2026-11-14), `:4` (panda, maker island, musical flakes, Coco, pebble jellies, spring/summer/autumn/winter), `:9–14` (old QA numbers 27/27 and 357/357, Coco retune, Coco orbit, meadow, island), `:19` ("ballistic arcs with one bounce", "Coco steers with a damped spring").
- **Repro:** read it. A future agent following it would look for Coco and think flakes bounce.
- **Fix:**
  - Goal: a bee flying in a winter kitchen catching snowflakes that flutter down and melt, with a shield every 10th flake, zones Countertop/Fridge Shelf/Freezer Drawer/Ice Cellar, date 2026-11-29.
  - Status: unit 31/31, smoke, functional 398/398.
  - Stack: flakes flutter down with drag + sway and land softly, and the shield bubble replaces Coco.
  - Remove the inherited "Applied after QA" and "Open" lists, or mark them as inherited from `panda-volcano-melody`.

### P3-1: the "Bubble shield!" ribbon is hidden when the 10th flake also finishes the zone
- **Where:** `game/js/world.js:698-711` sends `flake` → `shieldUp` → `levelClear` in the same step. `game/js/render.js:217` sets the shield ribbon, then `render.js:229` (`levelClear`) sets `this.ribbon = null`.
- **When:** the shield counter runs across the whole run, so this happens on real runs:
  - **Easy:** zone goals 12/14/16/18 add up to 60, so the 60th flake both ends the Ice Cellar and raises the 6th shield.
  - **Normal:** 24 + 26 = 50, so the 50th flake both ends the Fridge Shelf and raises a shield.
- **Effect:** the child hears the shield sound and sees the bubble, but the "Bubble shield! It bounces off one jelly" ribbon never shows. The zone-done banner covers the moment.
- **Fix (render.js):** remember the shield when the zone ends, then show its ribbon after the next zone's intro. For example:
  - in `levelClear`: `if (this.ribbon && this.ribbon.text === 'Bubble shield!') this._pendingRibbon = this.ribbon;`
  - in `case 'go'`: `if (this._pendingRibbon) { this.ribbon = Object.assign(this._pendingRibbon, { t: 0 }); this._pendingRibbon = null; } else …`

  A simpler option: put the line into the clear banner sub-text: `sub += ' · Bubble shield!'`.

### P3-2: old-game words left in code comments (not shown to players)
- `game/js/audio.js:18-23`: "the four island songs", "Spring / Summer / Autumn / Winter" tune comments.
- `game/js/render.js:3`, `:115`, `:277`, `:623`: "island", "meadow", "ocean", "sea".
- `game/js/main.js:1`: "Bizzy walks there".
- `world.js`, `assets.js`, `weather.js`: `SEASONS` / `SEASON_NAMES` aliases. These are intentional, per DESIGN.md.
- **Fix:** rename the comments: "zone songs", Countertop/Fridge/Freezer/Ice Cellar, "floor", "flies". Optionally rename `SEASON_NAMES` to `ZONE_NAMES` in `main.js:10`.

### Checked, nothing to fix
- **Text players see:** `game/index.html` (title, how-to, settings, Change Pictures, rotate prompt), the picture slot names (`assets.js:19-21` Bizzy / The snowflake / Kitchen floor), the toasts in `ui.js`/`extras.js`, the zone names and banners (`render.js:13-14`, `main.js:10`) and `manifest.webmanifest` are all clean. There is no panda, island, Coco, parrot, volcano, music note, season name or "walks".
- **`app/main.go` (Windows wrapper):**
  - The title is "Bizzy's Frosty Kitchen" everywhere.
  - Data is stored in `%APPDATA%\BizzysFrostyKitchen` and the single-instance mutex is `Local\BizzysFrostyKitchen.SingleInstance`.
  - Ports 49013/49023/49033/49043 are not used by any other daily game, and it falls back to a free port.
  - The `bk*` bridge names match CLAUDE.md.
  - `app.manifest` has the right identity.
