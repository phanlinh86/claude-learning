# Plink's Rain Song (daily game, 2026-12-08)

## Goal
A family-friendly sideways auto-run **tiny platform hopper** in a rainy cottage garden. Plink the frog (yellow raincoat, red boots)
hops (tap) and double-hops (tap in the air) across lily pads, stepping stones, garden beds, buckets, flowerpots and bouncy mushrooms
over puddles, catching musical notes: each note plays the next step of the chapter's tune (the "rain song"). Twist: **wind gusts that
change direction** (tailwind, headwind, updraft, downdraft), announced 1.5 s ahead by the HUD sign, windsocks and an arrow. Four
storybook chapters with a page turn: The Garden Gate, The Lily Pond, The Pumpkin Patch, The Firefly Night. Requirement:
`REQUIREMENT.md`. Made with `/build-game random`, forked from `../fox-factory-flight` (shell, wind state machine, page turn, mobile layer).

## Status
v1.0 on 2026-12-08.
- QA round (`docs/reports/`): unit 28/28; functional 114/115 (one debug-hook edge case, fixed); visual 1 P1 / 6 P2 / 11 P3; playtest
  (1,500+ rounds per pass): Normal hearts came back too fast and chapters barely got harder.
- Fixes applied: playtest CONFIG (Normal `notesPerHeart` 25 → 60, Hard 40 → 80, scroll 220 → 235, +5 %/chapter (Easy +3 %),
  `gustLift` 0.2 → 0.15 (Hard keeps 0.2)); lily pads and Plink-on-a-pad drawn in front of the water with a light rim; a wet blue edge
  over the bank so puddles read as water; nap pad never spawns inside a bed (else he naps on the nearest platform ahead); tall-screen
  band uses the sky tile's own top colour; shorter windsock poles that fade near Plink; no double "Chapter N" during the page turn;
  HUD hidden on game over; heart hint only while playing; softer hurt blink; extras `data-prefix="prs:"`; a debug speed change taints
  the next run; small-button min height on short desktop windows.
- Open: tailwind splash rate stays 2–3× calm even for wind readers (try `gustScroll` 0.1 → 0.07 with a generator re-check); idling
  loses in 7–22 s; Easy spam-tapping survives long (acceptable for little kids); custom garden photo looks foggy at night; no special
  double-hop pose; duckling decor close to the play band; real iOS safe areas.
- Not yet verified: a real iPhone/iPad, the music by ear, the exe on Windows.

## Stack
- HTML5 canvas + plain JS on `window.PRS` in `game/`. Stage 960×540, y down, `WATER_Y` 488, Plink's home x 280, frog.y = FEET.
- `world.js` headless and deterministic (fixed 1/120 s steps, `alpha` interpolation). Platform table `PRS.PLATS` (topY/halfW/top per
  kind) is shared with the renderer. Generator solves every gap analytically for each wind that can blow (single-hop reachable with a
  minimum tap window). Extra helpers: `windAt`, `simulate` (bot/tests), `platById`, `spawn`, `addNote`.
- `render.js`: sky 0.05, far 0.3, mid 0.6, water 1.0 (water drawn in front of platforms except lily pads); windsock posts every 1500 px.
- Go + WebView2 wrapper → `dist/PlinksRainSong.exe`, ports 49213/49223/49233/49243, bindings `prsStoreAll/prsStoreSet/prsStoreDel/prsFullscreen/prsQuit`.
- Original SVG art from `tools/art-characters/gen.py` and `tools/art-environment/gen.py`; WebAudio sound (`MELODY` in `audio.js`).

## Rules
- Keep all code inside this folder. `docs/DESIGN.md` is the contract; `docs/MECHANICS.md` documents the numbers.
- Kid-friendly: splashes are giggly boings, the night is cosy; original art and sound only. Plink is "he".
- Keep red-orange and big yellow shapes out of the backgrounds near the play band (that is Plink's colour).
- Storage keys use the `prs:` prefix (all games share one GitHub Pages origin).
- After changing `audio.js` / `index.html`, re-run `python3 shared/daily-mobile/apply.py frog-rain-song` and
  `node shared/daily-mobile/test_extras.js projects/daily-game/frog-rain-song` (from the repo root).
- `app/web/`, `build/`, `dist/`, `tests/out/`, `tests/sim/out/` and the art `out/` folders are build outputs and are gitignored.
