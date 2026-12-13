# Quill's Toy Tower (daily game, 2026-12-13)

## Goal
A family-friendly whack-a-critter in a toy shop. Quill the hedgehog skateboards from his wall shelf and ollies in gravity arcs onto wind-up toys (teddy, tin robot, plush bunny) popping out of toy boxes with coins; the coins flip into his piggy bank. Napping toys (nightcap, closed eyes, "z"s) must not be tapped; a rare pink star coin is worth 5. The twist: every floor of the Toy Tower has its own gravity (Block Workshop 1×, Plushie Loft 0.7×, Marble Run Room 1.3×, Starry Attic 0.5×). Requirement: `REQUIREMENT.md`. Made with `/build-game random`, forked from `../frog-oasis-glow/`.

## Status
v1.0, built and tested on 2026-12-13.
- Agents: character artist, environment artist, mechanics engineer (gravity: flight time ÷ √γ with the same paths, up-time compensation `UP_GRAV_K` 0.4 for floaty floors only), then functional QA, visual QA and a high-speed playtester (reports in `docs/reports/`).
- QA fixes applied: Score Card could let Space/Enter start a run underneath it; Play Again rode the elevator "up" to floor 1; particle sprite cache bounded (4 px size steps); nightcaps cut at the top of the frame (flatter cap); coin flip into the piggy bank went off-screen (apex 14 px over the slot, aimed at the bank's real position, drawn over the HUD); "+N" texts covered Quill (moved above him, drawn under him); gravity gauge moved to x 650 (was over Quill's head); floor sign gone by 1.35 s; old floor keeps its box fronts during the elevator ride; leftover oasis words.
- Playtest: gravity changed nothing in play, so three bonus-only rules were added (each simulated, clear rates unchanged): **Sky trick** (+10 × mult for a coin tapped while Quill is airborne, most common on floaty floors), **more star coins on floaty floors** (`GOLD_GRAV_K` 1: 0.10/0.14/0.10/0.20), **toys pop at the floor's gravity** (`TOY_GRAV`).
- Open: visual P3s (two Quills on the title, the woken face loses its cap, plush bins look like trampolines, floor pattern repeats on tall iPad portrait, weather of the new floor shows over the old one during the ride, custom napper has no cap); playtest ideas (coin goal per difficulty 15/18/20 for adults; a heart every 8 coins on Easy); Esc doesn't leave full screen in the Windows app.
- **Not yet verified:** a real iPhone or iPad, the music by ear, and the exe on Windows.

## Stack
- HTML5 canvas and plain JavaScript on `window.QTT` in `game/`. Internal names are kept from the fork: `pip` = Quill, `firefly` = coin, `gold` = star coin, `leaf` = heart, `jar` = piggy bank, `lilypad` = the shelf, `zone`/`chapter` = floor.
- `world.js` has no pixels and is deterministic: logical stage 960×540 px, y down, fixed 1/120 s steps; `World.GRAVITY`, `world.gravity`, `world.g`; Quill's flights are exact parabolas under `world.g`.
- `render.js` fits the stage (contain) and covers the letterbox; per floor the wall+floor+box backs and the frame are pre-rendered once per size; a floor change is a 1.1 s elevator ride (old floor slides down, new one comes from above).
- The Go + WebView2 wrapper in `app/` builds `dist/QuillsToyTower.exe` on ports 48917/48927/48937/48947. JS bridge: `qtStoreAll/qtStoreSet/qtStoreDel/qtFullscreen/qtQuit`.
- Original SVG art from `tools/art-*`; sound synthesized with WebAudio; `extras.js` (volume + Score Card) and the loud-audio patch come from `shared/daily-mobile/apply.py`.

## Rules
- Keep all code inside this folder. `docs/DESIGN.md` is the contract between modules (note: the `pop` event carries `critterType`, not `type`).
- Kid-friendly content: coins, high-fives and naps; nothing scary; original art and sound only.
- Storage keys use the `qtt:` prefix, because all the games share one GitHub Pages origin.
- Test URL flags are never saved into settings; bot and test runs never save a best score.
- `app/web/`, `build/`, `dist/`, `tests/out/`, `tests/sim/out/` and the art `out/` folders are build outputs and are gitignored.
