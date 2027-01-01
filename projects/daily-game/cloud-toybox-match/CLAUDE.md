# Nimbi's Toybox Tunes (daily game, 2027-01-01)

## Goal
A family-friendly memory-match game in a giant toy chest. Nimbi the puffy cloud sprite bounces (true ballistic arcs) across toy cards to find twin musical notes; each pair flies into Tinka, a wind-up music box, who plays the next note of the zone's song. Twist: **gentle gravity changes per depth zone** — Top Shelf 1× → Block Bin 0.7× (floaty) → Plushie Pile 1.3× (heavy) → Treasure Bottom 0.5× (moon); the cards' fall and bounce when dealt, Nimbi's hops, the notes' flight and the falling ambient bits all follow it, with a HUD gravity gauge and a "Floaty gravity!" sign. **Chord bonus** +5 for a match while the last notes are still flying. Zones 4×3, 4×4, 5×4, 6×4, then the chest loops faster. Requirement: `REQUIREMENT.md`. Made with `/build-game random`; forked from `../frog-jungle-match` (memory-match engine), with new art, hero, twist, HUD, sound and scenery.

## Status
v1.0, built and tested on 2027-01-01.
- **QA results:** unit 37/37; smoke passes; test_extras passes; functional suite `tests/e2e/functional.js` (653 checks, `docs/reports/functional.md`); visual review `docs/reports/visual.md`; playtest `docs/reports/playtest.md` (~8k simulated games per value set).
- **Applied after QA:**
  - Visual P1: the "Down we go" zone slide was cancelled by a second same-zone `setLevel` (now ignored); colour-blind collisions fixed (diamond → beamed pair, clover → darker green quaver with a cream motif), darker moon note.
  - Visual P2/P3: Nimbi bigger on the board (scale 0.55–0.66), ghost alpha 0.6 over face-up cards, a stronger shadow; opaque HUD pills; blue "+Ns" pop; floaty hops visibly higher (min rise `hopRiseMin/√grav`).
  - Functional P3: the timer shows m:ss from 60 s so the Easy label fits its pill.
  - Playtest: Easy missTime 0.5 s; clear bonus per second per difficulty (Easy 1, Normal 3, Hard 5).
- **Open (P3):** iPad-portrait empty plank band, pinwheels peeking behind HUD pills, the title's two Nimbis, the gravity gauge text size on phones, game-over banner alpha, the sign strings crossing the top row during the deal, Nimbi not celebrating at level clear; Easy zones 2–4 are long for a 4-year-old (smaller Easy boards would need code); an Easy "mash" player beats a struggling 4-year-old.
- **Not yet verified:** a real iPhone/iPad, Safari, the music by ear, and the exe on Windows (built on Linux).

## Stack
- HTML5 canvas + plain JavaScript on `window.NTT` in `game/`.
- `world.js` is headless and deterministic: 960×540 px, y down, fixed 1/120 s steps. Internal names are kept from the fork: `w.mango` = Nimbi, `w.lulu` = Tinka, `apples`/`flyers` = notes, `season` = zone index, `EGGS` = note kinds.
- `render.js` fits the stage (contain) and fills the letterbox with the tileable layers (wooden lid above, plank floor below on tall screens); zone changes slide the backdrop up ("Down we go").
- The Go + WebView2 wrapper in `app/` builds `dist/NimbisToyboxTunes.exe` on ports 51013/51023/51033/51043. JS bridge: `ntStoreAll/ntStoreSet/ntStoreDel/ntFullscreen/ntQuit`.
- Original SVG art from `tools/art-characters/gen.py` and `tools/art-environment/gen.py`; sound synthesized with WebAudio (music-box song notes, wooden card "tok", gravity-pitched cloud hops, chord arpeggios, wind-up ratchet).

## Rules
- Keep all code inside this folder. `docs/DESIGN.md` is the contract between modules.
- Kid-friendly: nothing scary; original art and sound only.
- Storage keys use the `ntt:` prefix (all the games share one GitHub Pages origin).
- `app/web/`, `build/`, `dist/`, `tests/out/`, `tests/sim/out/`, `tests/visual/out/` and the art `out/` folders are build outputs and are gitignored.
