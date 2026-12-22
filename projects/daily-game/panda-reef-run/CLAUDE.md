# Suki's Dino Cake Dash (daily game, 2026-12-07)

## Goal
A family-friendly pseudo-3D 3-lane runner in Dino Valley: Suki the little fox runs into the screen through 4 times of day, changes
lanes, jumps fallen logs and bouncing puffballs, goes around rock stacks / fern trees, and collects dinosaur cakes. Twist: **day → night
visibility** — `world.vis` (dawn mist 20 → 34 u, noon 36, sunset 34 → 24, night 18) hides far things, `world.light` drives a darkness
overlay, and `world.lantern` lights Suki's lantern pool from mid-sunset. Requirement: `REQUIREMENT.md`. Made with `/build-game random`.

## Status
v1.0 on 2026-12-07, forked from `../otter-toyroom-run/` (same projection, lane spring, input and mobile layer; gravity twist removed, gk = 1).
- QA round (`docs/reports/`): functional 396/396 (2 P2 doc/wrapper names), visual 2 P1 / 3 P2 / 9 P3, playtest: no unavoidable hits,
  no exploits, kids struggled from noon on Easy (heart budget).
- Fixes applied: playtest CONFIG (Easy 6 hearts, Easy react 1.35, `hitZPad` 0.2, sunset `ball` 2, night `gapK` 1.25); cake glows no longer
  wash over Suki (smaller, fainter, skipped near her); mist haze feathered + crossfaded + drifting wisps (pre-rendered tile); night haze
  `#34437a`; darker dawn/noon trail so cakes pop; softer lantern glow and flashes; no "+10" in the title demo or on the banner; wrapper
  title; "day N" wording; light layer rewritten as one gradient fill + cached glow sprites (was ≈ 30 ms/frame in software rendering).
- Tests after fixes: unit 27/27, smoke clean, functional `--quick` 371/371, mobile 208/208 (2 WARN retries), mobile_qa 148/148,
  `test_extras.js` passed, exe builds (PE32+ GUI x86-64).
- Open (P3): stair-step tail tip, the run cycle flips the tail side every 2 frames, night trail reads a bit like a headlight cone, silver
  medal looks like a pearl, small How to Play text on landscape phones, Change Pictures Done below the fold on iPhone SE portrait, a
  second finger cancels a swipe, exe storage rollback edge cases; logs are still what kids miss most (ideas: longer jump buffer on Easy,
  a cue for a log under an cake arc).
- Not yet verified: real iPhone/iPad (frame rate at dawn/night on phones: headless software rendering at DPR 3 is ≈ 25–45 fps vs 60 on
  desktop; adaptive quality steps down), the music by ear, the exe on Windows.

## Stack
Same as the other games in `projects/daily-game/`: HTML5 canvas + plain JS on `window.SR`; `world.js` headless and deterministic
(1 u = one lane width; fixed 1/120 s steps; `SR.World.lightCurve(zone, p)`); `render.js` projects (x, y, z) with `CAM {h 1.9, d 3.2}`;
`drawHaze` / `drawLight` / `drawGlows` are the twist's look; Go + WebView2 wrapper (`dist/SukisCupcakeReef.exe`, port 47711, then
47721/47731/47741); original SVG art from `tools/art-*`; WebAudio sound; Node unit tests + Playwright e2e/visual tests + player-model sims.

## Rules
- Keep all code inside this folder. `docs/DESIGN.md` is the contract; `docs/MECHANICS.md` documents world/weather/bot numbers.
- Kid-friendly: friendly dinosaurs only in the background, the night is cosy, bumps are soft ("bonk / thud / bwop"); original art and sound only.
- Cakes differ by shape AND colour (round cream speckled, tall mint spotted, plump pink zigzag) and stay the brightest small things.
- Visibility fairness (unit-tested): every obstacle is visible (z < vis) for ≥ react + 0.45 s before it reaches Suki; the bot sees only z < vis.
- Storage keys use the `scr:` prefix (all games share one GitHub Pages origin).
- After changing `audio.js` / `index.html`, re-run `python3 shared/daily-mobile/apply.py fox-dino-run` and
  `node shared/daily-mobile/test_extras.js projects/daily-game/fox-dino-run` (from the repo root).
- `app/web/`, `build/`, `dist/` and `tests/out/` are build outputs and are gitignored.
