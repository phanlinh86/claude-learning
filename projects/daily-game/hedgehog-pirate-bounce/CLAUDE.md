# Pip's Windy Treasure (daily game, 2026-12-26)

## Goal
A family-friendly brick-breaker on friendly pirate islands, with **wind gusts that change direction** as the twist. Pip the hedgehog skateboards along a boardwalk holding a springy bounce-sail (he IS the paddle); the beach ball flies real gravity arcs that the wind bends sideways; crates drop coins to catch; the lucky compass pulls coins in and holds the ball on the sail so the child can aim. Four islands: Palm Beach → Jungle Cove → Windy Cliffs (windiest) → Frosty Isle. Requirement: `REQUIREMENT.md`. Made with `/build-game random`, forked from `../pup-farm-bounce/`.

## Status
v1.0, built and tested on 2026-12-26.
- Agents: character art (Pip, ball, coins, compass, flag, Gusty, icon), environment art (4 islands, bricks, particles), mechanics (wind world, bot, weather, tests); test team: functional, visual, high-speed playtest (`docs/reports/`).
- QA found: functional 1 bug (farm text on the game-over medal line); visual P1: Pip floated above the boardwalk on Normal/Hard, a calm Gusty parked over Pip, the aim arc was too faint; P2: flag over Pip, Gusty during the clear, frost tough block ≈ plain in greyscale, portrait sky blown up, copper coins on crates; playtest: the wind was barely felt.
- Fixes applied: Pip's body at a fixed scale (sail stretched to the paddle width); Gusty comes in at the side, higher, behind Pip/ball and fades near the ball and on clear; bigger outlined aim dots, serve hint beside Pip; flag fades while Pip is under it; darker frost tough block with iron bands; portrait sky fit to width; coin glow + rim; medal text; wind tuning (max 0.45/0.7/0.93/0.85, WIND_MIN 0.7, ITEM_WIND_K 4.5, Easy windK 0.55, WIND_GUST 0.85).
- After fixes: unit 57/57, smoke pass, functional 393/393, `test_extras.js` pass, exe builds (PE32+ GUI x86-64).
- Open: visual P3 items in `docs/reports/visual.md`; the aim arc stops at the first crate, so it shows little of the wind; Score Card background shows the HUD (shared layer).
- **Not yet verified:** a real iPhone or iPad, the sound by ear, and the exe on Windows.

## Stack
- HTML5 canvas and plain JavaScript on `window.PWT` in `game/`.
- `world.js` has no pixels and is deterministic: units are u, y up, ground line y 0, Pip's bounce line y 1.35, field x 0…16, ceiling 8.6, fixed 1/120 s steps with ≤ 0.1 u exact constant-acceleration micro-steps. Every launch sets vy = sqrt(2·g·(APEX_Y − y)); g = gBase(difficulty) · tempo²; the wind adds ax = fraction · ZONE_WIND.max · windK · tempo², announced 1.5 s ahead (`windWarn`) and eased in over 1 s (`wind`). `previewArc()` includes the current wind.
- Internal names kept from the fork: the coin is `gem`, the compass is `magnet`, Pip is `paddle` (sprite keys `pup_*`) in world state, events and asset keys. Player-facing text never says gem, magnet or paddle.
- `render.js` turns units into pixels (landscape `unit = min(VH/9.1, VW/16.4)`, art drawn for 60 px per u). Pip's art (240×100) has the sail top at art y 14, x 6…234; the body is drawn at a fixed 1.35 u (sail → wheels) and only the sail stretches to the paddle width. Island layers are pre-rendered per size and blitted 1:1; an island change is a 2.3 s sideways "sail".
- The Go + WebView2 wrapper in `app/` builds `dist/PipsWindyTreasure.exe`. Port 50013, falling back to 50023, 50033, 50043. JS bridge: `pwStoreAll/pwStoreSet/pwStoreDel/pwFullscreen/pwQuit`.
- Original SVG art from `tools/art-*`; sound synthesized with WebAudio; `extras.js` (volume + Score Card) and the loud-audio patch come from `shared/daily-mobile/apply.py`.

## Rules
- Keep all code inside this folder. `docs/DESIGN.md` is the contract between modules.
- Kid-friendly content: sunny friendly pirate islands, no skulls or weapons; nothing scary; original art and sound only.
- Wind sign: ax > 0 blows to the right, everywhere.
- Rotations in the world are counter-clockwise positive, so draw with `rotate(-rot)`.
- Storage keys use the `pwt:` prefix, because all the games share one GitHub Pages origin.
- Test URL flags (`?mute=1`, `?diff=`) are never saved into settings; bot runs never save a best score.
- The browser tests use `chromium.launch()` with no options and serve `game/` over http (`tests/e2e/serve.js`).
- `app/web/`, `build/`, `dist/` and `tests/out/` are build outputs and are gitignored.
