# Mango's Firefly Match (daily game, 2026-12-16)

## Goal
A family-friendly memory-match game in the jungle. Mango the lime-green tree frog hops (true ballistic arcs) across leaf cards to find twin painted apples; each pair tumbles into the basket of Lulu, a sleepy baby elephant. Twist: **day to night** — the sun-clock is the time of day; as it runs down the scene goes sunset → night and darkens, lit only around Glim (Mango's firefly friend), face-up cards and fireflies; at night fireflies land on face-down cards and give a glimpse of the apple (counts as seen). Moonlight bonus +5 per night match; every match brings the sun back up. Four jungle seasons (Blossom Season 4×3, Monsoon Rains 4×4, Falling Leaves 5×4, Misty Season 6×4), then the year loops faster. Requirement: `REQUIREMENT.md`. Made with `/build-game random`; forked from `../dragon-cloud-match` (memory-match engine), with new art, hero, twist, HUD, sound and scenery.

## Status
v1.0, built and tested on 2026-12-16.
- **QA results:** unit 41/41; smoke passes; test_extras passes; functional suite `tests/e2e/functional.js` (≈744 checks, `docs/reports/functional.md`); visual review `docs/reports/visual.md`; playtest `docs/reports/playtest.md` (~26k simulated games).
- **Applied after QA:**
  - Visual P1: the firefly glimpse draws a cream window + warm rim and the apple at 0.92 alpha (was an unreadable blur over the leaf emblem).
  - Visual P2: golden sunset wash, dusk violet → night navy, a smiling moon and twinkling stars at night, the season-done banner sizes to its text, time pops clamped clear of the seconds label, a real crescent icon, portrait stage higher with a vine band on top, Mango scales to the card size and fades to 0.32 over a face-up card.
  - Playtest: Normal time 65/90/125/155, loop 0.85 (min 0.7); Hard time 26/34/44/54. Easy unchanged (4-year-old model clears Blossom Season 100 %).
  - Functional: `?night=1` now slides into night so the sunset/night events still fire.
- **Open (P3):** see `docs/reports/visual.md` (banner timing, flyer size, counter counts before apples land, butterflies at night, portrait game-over panel) and the iPad-portrait HUD buttons sitting far from the score bar.
- **Not yet verified:** a real iPhone/iPad, Safari, the music by ear, and the exe on Windows (built on Linux).

## Stack
- HTML5 canvas + plain JavaScript on `window.MFM` in `game/`.
- `world.js` is headless and deterministic: 960×540 px, y down, fixed 1/120 s steps; Mango hops (velocity-Verlet ballistic arcs, squash spring), apples fly a ballistic arc with spin, sun01/dark follow the clock, fireflies steer to cards; Lulu `squash` spring.
- `render.js` fits the stage (contain) and fills the letterbox with the tileable layers; the night is a ¼-resolution mask with soft light holes, blitted once per frame only when it is dark.
- The Go + WebView2 wrapper in `app/` builds `dist/MangosFireflyMatch.exe` on ports 49801/49811/49821/49831. JS bridge: `mfStoreAll/mfStoreSet/mfStoreDel/mfFullscreen/mfQuit`.
- Original SVG art from `tools/art-characters/gen.py` and `tools/art-environment/gen.py`; sound synthesized with WebAudio (marimba match, frog boing, Lulu's toot, crickets at night).

## Rules
- Keep all code inside this folder. `docs/DESIGN.md` is the contract between modules.
- Kid-friendly: the night is warm and pleasant (smiling moon, fireflies), never scary; original art and sound only.
- Storage keys use the `mfm:` prefix (all the games share one GitHub Pages origin).
- `app/web/`, `build/`, `dist/`, `tests/out/`, `tests/sim/out/`, `tests/visual/out/` and the art `out/` folders are build outputs and are gitignored.
