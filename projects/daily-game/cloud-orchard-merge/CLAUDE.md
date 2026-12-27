# Drizzle's Deep Orchard (daily game, 2026-12-27)

## Goal
A family-friendly "plant three together" merge board (Triple-Town style, 6×5) on a farm that goes deeper underground, with a **combo meter that grows the score multiplier** as the twist (the vine: a leaf per merge, a flower = ×1 more up to ×5, each new flower gives a rainbow wildcard; 3 plantings without a merge wilt a flower). Drizzle the cloud sprite rains each piece onto the tapped square; seed → sprout → sapling → apple tree, which harvests apples into the basket and frees its square. Four depth zones: Sunny Orchard → Rabbit Burrows → Root Cellar → Glow-worm Grotto. Requirement: `REQUIREMENT.md`. Made with `/build-game random`; UI, storage, mobile layer and exe wrapper forked from `../hedgehog-pirate-bounce/`, everything else new.

## Status
v1.0, built and tested on 2026-12-27.
- Agents: character art (Drizzle, Mo, 7 pieces, raindrop, apple, basket, vine, icon), environment art (4 zones, board tiles, palette, particles), mechanics (world, bot, weather, unit tests); test team: functional, visual, high-speed playtest (`docs/reports/`).
- Fixes after QA: playtest CONFIG (zone 1 goal 5, richer Normal/Hard spawns, stronger Normal strays, 2 starter pebbles on Normal); visual P1 near-full warning (red ring + tinted empty squares); P2 popups kept below Drizzle, drip piece bigger and less washed out, no "blink" on landing, pale plate under pieces, apples fade past Drizzle, Next label spacing, portrait volume row; P3 tier scales, portrait frame margin, label sizes; functional P2 double click on Play/Resume no longer plants (board presses within 450 ms of a button press are ignored), iPad-portrait vine kept out of Drizzle's lane, Change Pictures grid for 6 slots.
- **Not yet verified:** a real iPhone or iPad, the sound by ear, and the exe on Windows.

## Stack
- HTML5 canvas and plain JavaScript on `window.DDO` in `game/`.
- `world.js` is headless and deterministic: units u = one cell, x 0…6, y up 0…5, `grid[r][c]`, fixed 1/120 s steps. Drizzle glides on a damped spring at y 6.15; drops fall from 5.75 with gravity 32 u/s² and one small bounce; merges hop on parabolic arcs (`World.hopPos`). `merge` fires when the hops land; `harvest`/`crystal` when the square empties. Extra event beyond the original contract: `stray` (a pebble tumbles onto a free square, Normal/Hard from zone 2).
- `render.js` maps cells to px with cell size C (landscape ≤ 96 px, board centred, panels left/right; portrait: panels in a band above Drizzle). Per zone the sky/far/near layers and the garden bed are pre-rendered into one device-pixel canvas; a zone change is a 1.6 s "dig" (old scene slides up, new comes from below), starting 1 s into the 2.6 s clear.
- The Go + WebView2 wrapper in `app/` builds `dist/DrizzlesDeepOrchard.exe`. Port 50027, falling back to 50037, 50047, 50057. JS bridge: `ddStoreAll/ddStoreSet/ddStoreDel/ddFullscreen/ddQuit`.
- Original SVG art from `tools/art-*`; sound synthesized with WebAudio; `extras.js` (volume + Score Card) and the loud-audio patch come from `shared/daily-mobile/apply.py`.

## Rules
- Keep all code inside this folder. `docs/DESIGN.md` is the contract between modules.
- Kid-friendly content: a cosy farm, burrows, cellar and a glowing (never spooky) grotto; original art and sound only.
- Rotations in the world are counter-clockwise positive; the renderer draws with `rotate(-rot)`.
- Storage keys use the `ddo:` prefix, because all the games share one GitHub Pages origin.
- Test URL flags (`?mute=1`, `?diff=`) are never saved into settings; bot runs never save a best score.
- The browser tests use `chromium.launch()` with no options and serve `game/` over http (`tests/e2e/serve.js`).
- `app/web/`, `build/`, `dist/` and `tests/out/` are build outputs and are gitignored.
