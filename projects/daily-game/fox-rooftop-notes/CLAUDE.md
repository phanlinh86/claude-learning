# Juni's Rooftop Serenade (daily game, 2026-12-30)

## Goal
A family-friendly top-down collector with gentle chasers. Juni the little fox trots over moonlit city rooftops catching the musical notes that Grammo, a sleepy old gramophone, puffs out of his horn (each caught note plays the next note of the season's song). Twist: **Hoot the owl**, a friendly helper who flies in at combo 5 and catches the far-away notes for Juni for 12 s (15 s on Easy). Grumpy-but-cute soot puffs roll out of the chimneys and cost a heart if they bump her. Four seasons at night (Spring · Blossom Rooftops → Summer · Lantern Terrace → Autumn · Windy Chimneys → Winter · Snowy Skyline) with a calendar page flip, then the year loops. Requirement: `REQUIREMENT.md`. Made with `/build-game random`, forked from `../panda-oasis-magnet` (same genre).

## Status
v1.0, 2026-12-30. QA results and applied fixes: filled in by the lead after the test team (`docs/reports/`).

## Stack
- HTML5 canvas + plain JavaScript on `window.FRN` in `game/`.
- `world.js` is headless and deterministic: 960×540 logical px, y down, fixed 1/120 s steps; ground points with z for things in the air. Notes fly light arcs (soft gravity, air drag, a pendulum sway `rot`), land with one soft bounce, hover-bob and fade; soot puffs roll (rotation = distance / radius) and hop; `hoot` = the owl helper (`state off|enter|help|leave`, steering flight, swoop catches that emit `note` with `helper:true`). Contract: `docs/DESIGN.md`; tuning: `docs/MECHANICS.md`.
- `render.js` fits the stage (contain), fills the letterbox with the tileable city roofs, y-sorts props/characters/notes, draws Hoot above everything, interpolates with `world.alpha`, pre-rasterizes layers in idle time, and flips the calendar sheet upwards between seasons. HUD: score, song meter, hearts, and the Hoot meter (5 feather dots / a draining bar while she helps).
- `audio.js` synthesizes everything; caught notes ring the season's song on a music-box/celesta voice (`Audio.songNote(idx, combo, air, helper)`, Hoot's catches an octave up); Hoot's "hoo-hoo", Grammo's crackle + horn toot; a cosy night groove per season (walking bass, brushes, celesta).
- Go + WebView2 wrapper in `app/` builds `dist/JunisRooftopSerenade.exe` on ports 50113/50123/50133/50143. JS bridge: `frnStoreAll/frnStoreSet/frnStoreDel/frnFullscreen/frnQuit`.
- Original SVG art from `tools/art-characters/gen.py` and `tools/art-environment/gen.py`.

## Rules
- Keep all code inside this folder. `docs/DESIGN.md` is the contract between modules.
- Kid-friendly: Grammo is sleepy and happy; soot puffs are grumpy-but-cute and a bump is a "poof-boing", never scary; Hoot is always friendly and never gets hurt. Original art and sound only.
- Storage keys use the `frn:` prefix (all the games share one GitHub Pages origin).
- `app/web/`, `build/`, `dist/`, `tests/out/`, `tests/sim/out/`, `tests/visual/out/` and the art `out/` folders are build outputs and are gitignored.
