# Tinker's Puddle Fling (daily game, 2026-12-25)

## Goal
A family-friendly slingshot game. Tinker, a little silver-white robot pup (orange ears, red boots), is flung from a forked-branch garden slingshot with a green hose band, grabs seashells in mid-air and lands on a moss pot (white daisy = bullseye). Four floors of Puddle Tower: Potting Shed → Fern Glasshouse → Lily Pond Balcony → Rooftop Rain Garden. Twist: **magnet power-up** — a magnet bubble on the arc gives 3 magnet flings in which nearby shells curve in to Tinker. One umbrella pop per fling (only once he is falling). Requirement: `REQUIREMENT.md`. Made with `/build-game random`.

## Status
v1.0 on 2026-12-25, forked from `../kitten-candy-planets/` (slingshot core, UI, mobile layer; old twist removed, magnet added; all art, weather, sounds and texts new).
- QA round (`docs/reports/`): functional 362/371 (docs leftovers, hint wording, banner overlap, go.mod name); visual 1 P1 (Tinker under the iPhone notch in landscape) + 10 P2; playtest: Easy roof too slow for kids, umbrella spam a trap.
- Fixes applied: field kept inside the safe-area insets; portrait field bigger (`big` 1.5, ground at 0.64·VH); pop-ups keep off the HUD column and de-overlap; stronger magnet streaks on pulled shells; clearer umbrella art; resting hose band; hints at the top; puddle under a splash; pot base never cut off; banner clear of the HUD; no counting in floor hints; clouds drawn under shells and the bubble; no ambient pink shells; low near-layer props; Easy `hwK` 1.5 and no clouds (`cloudletK` −2); the umbrella opens only once Tinker falls (preview too); pot kept clear of the crates.
- Open (P3): see `docs/reports/visual.md`.
- Not yet verified: real iPhone/iPad, sound by ear, the exe on Windows.

## Stack
HTML5 canvas + plain JS on `window.PGF`; `world.js` headless and deterministic (u ≈ 1 m, y up, floor at y 0, field 16 × 9 u, fixed 1/120 s steps; 9 u/s² on every floor, launch speed 14 at full pull); `render.js` maps u → px (landscape `unit = min(VH/9, (VW − insets)/16.4)`, portrait `VW/16.4`); Go + WebView2 wrapper → `dist/TinkersPuddleFling.exe`, port 49953 (fallbacks 49963/49973/49983); original SVG art from `tools/art-*`; WebAudio sound.

## Rules
- Keep all code inside this folder. `docs/DESIGN.md` is the contract; `docs/MECHANICS.md` has the numbers.
- Kid-friendly (a miss is a giggly puddle splash, cloudlets are sleepy rain clouds that just bonk), original art and sound only. Gold is reserved for golden shells; electric blue (#3fa9ff) for the magnet.
- `world.tinker.rot` uses the world convention (counter-clockwise positive): draw with `rotate(-rot)`.
- Flight, `preview()`, `predictShot()`, the shell arcs and the magnet pull share ONE step function — keep it that way.
- Storage keys use the `pgf:` prefix (all games share one GitHub Pages origin).
- After changing `audio.js` / `index.html`, re-run `python3 shared/daily-mobile/apply.py pup-garden-fling` and `test_extras.js`.
- `app/web/`, `build/`, `dist/` and `tests/out/` are build outputs and are gitignored.
