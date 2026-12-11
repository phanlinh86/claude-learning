# Cogsy's Firefly Farm (daily game, 2026-12-11)

## Goal
A family-friendly brick-breaker on a farm, with **gravity per biome** as the twist. Cogsy the robot pup carries a springy bounce-mat (he IS the paddle); the glow-ball flies in real ballistic arcs; blocks free fireflies to catch; the lantern power-up pulls fireflies in and holds the ball on the mat so the child can aim. Four biomes: Apple Orchard 1 g → Dandelion Meadow 0.75 g → Pumpkin Patch 1.15 g → Moonlit Duck Pond 0.45 g. Requirement: `REQUIREMENT.md`. Made with `/build-game random`, forked from `../cloud-rooftop-bounce/`.

## Status
v1.0, built and tested on 2026-12-11.
- Agents: character art (Cogsy, ball, fireflies, lantern, icon), environment art (4 biomes, bricks, particles), mechanics (gravity world, bot, weather, tests); test team: functional, visual, high-speed playtest (`docs/reports/`).
- QA found: functional 1 fail (HUD under Pause on upright phones) + a serve during the 1 s gravity ease missing the apex/preview; visual P1 banner covering the ball + 6 P2; playtest: Pumpkin Patch heart-loss spike, meadow ≈ pond.
- Fixes applied: HUD scales to fit before the buttons; launches finish the ease and use the target g; banner reads top-down above the ball, shorter, arc waits for it, portrait banner in the empty sky; trot seam clipped; smaller dimmer pond moon; brighter jar/lantern blocks; calmer custom photo; gauge colours (moon lilac), bigger icon, pulse; gold net beads; lantern ring tucked in; short slot names; Easy net 12 → 16, patch 1.3 → 1.15 g, meadow 0.6 → 0.75 g.
- After fixes: unit 49/49, smoke pass, functional 364/364, `test_extras.js` pass, exe builds (PE32+ GUI x86-64).
- Open: visual P2-5 (Score Card background shows the HUD behind its title) lives in the shared `shared/daily-mobile/` layer, so it was left for a change across all games; P3 toast position.
- **Not yet verified:** a real iPhone or iPad, the music by ear, and the exe on Windows.

## Stack
- HTML5 canvas and plain JavaScript on `window.CFF` in `game/`.
- `world.js` has no pixels and is deterministic: units are u, y up, ground line y 0, Cogsy's bounce line y 1.35, field x 0…16, ceiling 8.6, fixed 1/120 s steps with ≤ 0.1 u exact ballistic micro-steps. Every launch sets vy = sqrt(2·g·(APEX_Y − y)) so every arc peaks at the same height; g = gBase(difficulty) · ZONE_G[biome] · tempo². `previewArc()` is the pure preview the renderer draws as the dotted arc.
- Internal names kept from the fork: the firefly is `gem` and the lantern is `magnet` in world state and events. Player-facing text never says gem or magnet.
- `render.js` turns units into pixels (landscape `unit = min(VH/9.1, VW/16.4)`, art drawn for 60 px per u). Cogsy's art (240×100) has the mat top at art y 14, x 6…234 = the paddle width. Each biome's sky, far and near layers are pre-rendered once per size into device-pixel canvases and blitted 1:1; a biome change is a 2.3 s sideways "trot".
- The Go + WebView2 wrapper in `app/` builds `dist/CogsysFireflyFarm.exe`. Port 49413, falling back to 49423, 49433, 49443. JS bridge: `cfStoreAll/cfStoreSet/cfStoreDel/cfFullscreen/cfQuit`.
- Original SVG art from `tools/art-*`; sound synthesized with WebAudio; `extras.js` (volume + Score Card) and the loud-audio patch come from `shared/daily-mobile/apply.py`.

## Rules
- Keep all code inside this folder. `docs/DESIGN.md` is the contract between modules.
- Kid-friendly content: a cosy farm from golden afternoon to moonlit night; nothing scary; original art and sound only.
- Rotations in the world are counter-clockwise positive, so draw with `rotate(-rot)`.
- Storage keys use the `cff:` prefix, because all the games share one GitHub Pages origin.
- Test URL flags (`?mute=1`, `?diff=`) are never saved into settings; bot runs never save a best score.
- The browser tests use `chromium.launch()` with no options and serve `game/` over http (`tests/e2e/serve.js`).
- `app/web/`, `build/`, `dist/` and `tests/out/` are build outputs and are gitignored.
