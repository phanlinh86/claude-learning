# Juni's Rooftop Serenade (daily game, 2026-12-30)

## Goal
A family-friendly top-down collector with gentle chasers. Juni the little fox trots over moonlit city rooftops catching the musical notes that Grammo, a sleepy old gramophone, puffs out of his horn (each caught note plays the next note of the season's song). Twist: **Hoot the owl**, a friendly helper who flies in at combo 5 and catches the far-away notes for Juni for 12 s (15 s on Easy). Grumpy-but-cute soot puffs roll out of the chimneys and cost a heart if they bump her. Four seasons at night (Spring · Blossom Rooftops → Summer · Lantern Terrace → Autumn · Windy Chimneys → Winter · Snowy Skyline) with a calendar page flip, then the year loops. Requirement: `REQUIREMENT.md`. Made with `/build-game random`, forked from `../panda-oasis-magnet` (same genre).

## Status
v1.0, built and tested on 2026-12-30.
- **QA results:** unit 42/42; smoke passes; functional 535/535 (`docs/reports/functional.md`); `test_extras` passes; visual review `docs/reports/visual.md` (P1 and all P2s fixed); playtest `docs/reports/playtest.md` (~11,000 simulated rounds, no stuck states).
- **Applied after QA:**
  - Playtest: Easy keeps one soot puff in Winter (`soots` [1,1,1,2] → [1,1,1,1]; slow 4-year-old full-year clear 52 % → 75–80 %).
  - Functional: Hoot only catches when she is within 26 px above the note (`hootCatchDZ`; swoop starts earlier, `hootSwoopR` 140, `hootZW` 12); the upright-phone HUD scale no longer leaks into banners and the nap drawing.
  - Visual: Hoot no longer hidden under the HUD (HUD fades for her, faster entry, lower near the top); "Boing!" off Grammo; Hoot popup beside her; props fade for soots behind them; calendar flip keeps the old props until the sheet passes; custom-hero tail anchoring; low oval pad under Grammo; compact song-meter label on upright phones; stronger note halos; popup outlines.
- **Open (not done):** `?diff=` test flag doesn't change the Settings highlight; flat band in the letterbox; calendar binding rings peek above the HUD; nap not drawn above a wide game-over panel.
- **Not yet verified:** a real iPhone/iPad, Safari/WebKit performance, the music by ear, and the exe on Windows (built on Linux). No dedicated performance pass (the renderer is panda-oasis-magnet's tuned renderer).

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
