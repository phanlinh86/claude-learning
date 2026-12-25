# Tinker's Puddle Fling (daily game, 2026-12-09)

## Goal
A family-friendly slingshot game. Tinker, a ginger rocket kitten in a bubble helmet, is flung from a candy-cane slingshot on a gumdrop hill, grabs shells in mid-air and lands on a hovering jelly pad (white star = bullseye). Four planets: Sprinkle Moon (0.85 g), Gumdrop Planet (0.6 g floaty), Cocoa Planet (1.3 g heavy), Cotton-Candy Nebula (1.0 g). Twist: **gentle gravity changes per planet** — the same pull flies a different arc; the dots and a HUD badge show it. One rocket "zoom" per fling. Requirement: `REQUIREMENT.md`. Made with `/build-game random`.

## Status
v1.0 on 2026-12-09, forked from `../cloud-farm-fling/` (slingshot core, UI, mobile layer; growth removed, gravity per planet added; all art, weather and sounds new).
- QA round (`docs/reports/`): functional 269/269 (only README/CLAUDE leftovers + "0.8 g" rounding); visual 2 P1 (portrait banner over the planet pill, cloudlets behind the HUD) + 6 P2; playtest: Easy too hard for ~4-year-olds (28 % lost on planet 1), Easy hearts economy too slow, Nebula cloudlets, Normal planets a bit short.
- Fixes applied: Sprinkle Moon pad hw 1.8, Easy 6 hearts / heart every 8 shells / one cloudlet fewer, Normal 9 landings per planet; portrait banner below the pill + backing plate; left HUD fades to 35 % when Tinker or a cloudlet is behind it; wider darker HUD pills and exact "0.85 g" text; bigger zoom flame (+ a flame sprite at the nozzle); "+1" above Tinker's head and flyers hidden for 0.12 s; stronger pad wobble anchored at its feet; Gumdrop and Nebula sky planets moved away from the sling; tagline plate; brighter pips; softer bullseye flash; ghost hand off Tinker's belly.
- After fixes: unit 26/26, smoke pass, functional `--quick` 260/260, `test_extras.js` pass, exe builds (PE32+ GUI x86-64).
- Open (P3 in `docs/reports/visual.md`): plop dust faint on cream sand (no contact shadow), custom shell picture not used for the HUD icon/flyer, pad khaki-on-brown on Cocoa for colour-blind players, small moons behind the portrait hearts on Gumdrop/Cocoa. Internal names still farm-ish in places (`crops`, `drawCrows`, `SEASONS`, `rain` frame = landed cheer).
- Not yet verified: real iPhone/iPad, music by ear, the exe on Windows.

## Stack
HTML5 canvas + plain JS on `window.PGF`; `world.js` headless and deterministic (u ≈ 1 m, y up, surface at y 0, field 16 × 9 u, fixed 1/120 s steps; g = 9·gK, launch speed 14·gK^0.2, zoom 3.2·√gK); `render.js` maps u → px (landscape `unit = min(VH/9, VW/16.4)`, portrait `VW/16.4`, ground at 0.58·VH); Go + WebView2 wrapper → `dist/TinkersPuddleFling.exe`, port 49953 (fallbacks 49963/49973/49983); original SVG art from `tools/art-*`; WebAudio sound.

## Rules
- Keep all code inside this folder. `docs/DESIGN.md` is the contract; `docs/MECHANICS.md` has the numbers.
- Kid-friendly (a miss is a soft "poof" in sugar sand, cloudlets are sleepy marshmallows that just bonk), original art and sound only. Gold is reserved for golden shells.
- `world.tinker.rot` uses the world convention (counter-clockwise positive): draw with `rotate(-rot)`.
- Flight, `preview()`, `predictShot()` and the shell arcs share ONE step function — keep it that way.
- Storage keys use the `pgf:` prefix (all games share one GitHub Pages origin).
- After changing `audio.js` / `index.html`, re-run `python3 shared/daily-mobile/apply.py pup-garden-fling` and `test_extras.js`.
- `app/web/`, `build/`, `dist/` and `tests/out/` are build outputs and are gitignored.
