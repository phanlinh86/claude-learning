# Sprocket's Aurora Pop (daily game, 2026-12-06)

## Goal
A family-friendly bubble popper in the Arctic: Sprocket the orange robot pup slides on a snowboard and does floaty
spring-leg jumps (propeller tail), popping gem bubbles that rise out of ice holes; air pops bounce him again (chains).
Twist: **every 10th gem gives a shield bubble** that absorbs one snowball bonk. Sleepy snowballs (telegraphed by a floor
ring) cost a heart. Levels are four seasons: Spring Thaw → Midnight-Sun Summer → Autumn Tundra → Polar Night (aurora),
then an endless loop. Requirement: `REQUIREMENT.md` (item swapped from acorns to ice gems). Made with `/build-game random`.

## Status
v1.0 on 2026-12-06 (forked from `../hedgehog-moon-pop/`; names renamed hog→pup, cupcake→gem, pebble→snowball,
crater→icehole, dawn/noon/sunset/night→spring/summer/autumn/winter; magnet removed; shield, art, weather, sounds new).
- QA round (`docs/reports/`): functional 339/340 at first (only stale README/CLAUDE + small text issues); visual 1 P1 /
  7 P2 / 9 P3; playtest: the shield made Normal toothless (87 % of hits absorbed).
- Applied: visual P1 (snowball drawn 50 px to match its hit circle, darker outline + halo) and all P2s (winter aurora
  moved up and fainter, summer sun no longer looks like a bubble, width-aware popup stacking + popups fade over Sprocket,
  no blink on a shield save, shield highlight rocks instead of spinning, stronger HUD "shield on" state, snowballs
  redrawn over the HUD score pill); playtest option B (`shieldResetOnUse`, Hard `shieldEvery` 14, steeper snowball ramp on
  Normal/Hard); functional P3s (How to Play fits, hint shows the real shield number, comments).
- Tests after fixes: unit 23/23, smoke clean, functional 340/340 (`--quick`), mobile 146/146, mobile_qa 67/67,
  `test_extras.js` passed, exe builds (PE32+).
- Open (visual P3s): the bounced snowball hangs at head height ~1 s, bonk face reads "startled", Score Card has no
  "working" feedback, snowboard near-vertical mid kick-flip, olive warning ring under deuteranopia, empty portrait sky.
- Not yet verified: nobody has listened to the sound or played on a real iPhone/iPad (touch emulated in Chromium); the exe hasn't been run on Windows.

## Stack
Same as the other games in `projects/daily-game/`: HTML5 canvas + plain JS on `window.AP`; `world.js` headless and
deterministic (fixed 1/120 s steps), static 960×540 scene, flat floor y 492 (Sprocket + board drawn 6 px lower, `VIS_DY`);
mobile extended layout from the sister game; Go + WebView2 wrapper (`dist/SprocketsAuroraPop.exe`, port 47696); original
SVG art from `tools/art-*`; WebAudio sound; Node unit tests + Playwright e2e/visual + player-model sims.

## Rules
- Keep all code inside this folder. `docs/DESIGN.md` is the contract; `docs/MECHANICS.md` documents world/weather/bot numbers.
- Kid-friendly (bonks are soft "poof"s, snowballs sleepy-cute), original art and sound only; Sprocket is an orange robot pup with teal ears — he must not look like any famous robot dog.
- Every snowball must stay avoidable (`tests/sim/deep.js` fairness checker); popups and warnings never cover Sprocket.
- Storage keys use the `pap:` prefix (all games share one GitHub Pages origin).
- After changing `audio.js` / `index.html`, re-run `python3 shared/daily-mobile/apply.py pup-arctic-pop` and `test_extras.js`.
- `app/web/`, `build/`, `dist/` and `tests/out/` are build outputs and are gitignored.
