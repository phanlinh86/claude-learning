# Tilly's Firefly Tower (daily game, 2026-12-21)

## Goal
A family-friendly bubble popper in a cosy, haunted-but-cute castle tower: Tilly the otter sleds on a silver serving tray
and does floaty tail-hops (her red cape puffs up), popping soap bubbles with glowing fireflies inside that rise out of
copper cauldrons; air pops bounce her again (chains). Twist: a **magnet bubble** — pop it and for 7 s nearby bubbles curve
in toward Tilly (also in the air). Sleepy pumpkins (telegraphed by a floor ring) cost a heart. Levels are floors of the
tower: Candle Cellar → Banquet Hall → Clockwork Attic → Moonlit Belfry, then an endless loop. Requirement:
`REQUIREMENT.md` (theme swapped from arctic to haunted-but-cute castle so it doesn't repeat Sprocket's Aurora Pop).
Made with `/build-game random`.

## Status
v1.0 on 2026-12-21 (forked from `../pup-arctic-pop/`; names renamed pup→otter, gem→firefly, snowball→pumpkin,
icehole→cauldron, seasons→floors; the shield was replaced by the magnet, ported from `../hedgehog-moon-pop/` with its
"magnet sinks bubbles" flaw fixed; all art, floor ambience, music and texts new).
- Mechanics: magnet pulls toward Tilly's current centre (also in the air) with an "arrive" speed cap; `magnetSink` 0.15;
  pumpkins re-tuned for life without the shield (gaps 20/16/13/12 s, slow tumble, landing squash); heal on every clear
  (Easy/Normal); playtest: `lapGap` 0.06 → 0.04 so endless levels don't shrink to ~34 s.
- QA round (`docs/reports/`): functional 353/357 at first (old arctic floor names on Game Over, "Streak lost" on an
  escaped magnet bubble, missing "Up the stairs!", slot names); visual 2 P1 / 5 P2 / 11 P3; playtest 2,466 games,
  0 unavoidable bonks, no NaN or growing arrays.
- Applied: both visual P1s (floor names; a bigger amber pumpkin ring with a dark under-ring and rotating ticks), all P2s
  (cellar cobwebs moved into the arches, averaged sky stretch on tall screens, warm title/CSS colours, thin streak bar,
  "+N" off the magnet), P3s: "Up the stairs!", lilac cauldron telegraph, tray tilt clamp, blink 0.7, slot names.
- Tests after fixes: unit 27/27, smoke clean, functional 357/357, mobile 179/179, mobile_qa 78/78, `test_extras.js`
  passed, exe builds (PE32+).
- Open: little kids miss 34–48 % of magnet bubbles (idea: on Easy spawn it at the cauldron nearest Tilly); jump-spam is
  a mild beginner strategy on Hard (+32 %); visual P3s (long popup stacks in long chains, pumpkins landing on a cauldron,
  Best-score pill over the demo Tilly on phone landscape, Score Card navy tint from the shared template, empty portrait
  title area); Normal's endless run never ends for a competent adult (playtest idea `healLaps` 3, not applied on purpose).
- Not yet verified: nobody has listened to the sound or played on a real iPhone/iPad (touch emulated in Chromium); the
  exe hasn't been run on Windows.

## Stack
Same as the other games in `projects/daily-game/`: HTML5 canvas + plain JS on `window.TFT`; `world.js` headless and
deterministic (fixed 1/120 s steps), static 960×540 scene, flat floor y 492 (Tilly + tray drawn 6 px lower, `VIS_DY`);
mobile extended layout from the sister game; Go + WebView2 wrapper (`dist/TillysFireflyTower.exe`, port 47699); original
SVG art from `tools/art-*`; WebAudio sound; Node unit tests + Playwright e2e/visual + player-model sims.

## Rules
- Keep all code inside this folder. `docs/DESIGN.md` is the contract; `docs/MECHANICS.md` documents world/weather/bot numbers.
- Kid-friendly and cosy, never scary (no skulls, bones, scary ghosts or fangs; bonks are soft "poof"s, pumpkins sleepy-cute);
  original art and sound only.
- Every pumpkin must stay avoidable (`tests/sim/deep.js` fairness checker); popups and warnings never cover Tilly.
- Storage keys use the `ocp:` prefix (all games share one GitHub Pages origin).
- After changing `audio.js` / `index.html`, re-run `python3 shared/daily-mobile/apply.py otter-castle-pop` and `test_extras.js`.
- `app/web/`, `build/`, `dist/` and `tests/out/` are build outputs and are gitignored.
