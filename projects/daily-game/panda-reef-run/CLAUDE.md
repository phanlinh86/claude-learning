# Suki's Cupcake Reef (daily game, 2026-12-22)

## Goal
A family-friendly pseudo-3D 3-lane runner on a coral reef: Suki the little panda (snorkel mask, teal flippers) swims into the screen
through 4 times of day, changes lanes, swim-hops barnacle logs and bouncing pufferfish, swims around coral towers / sponge stacks, and
collects party cupcakes. Twist: **the magnet power-up** — every 18–25 s a magnet appears in a safe lane; for 7 s (Easy 9, Hard 6) cupcakes
within 9 u in any lane are steered in on curving paths. Requirement: `REQUIREMENT.md`. Made with `/build-game random`.

## Status
v1.0 on 2026-12-22, forked from `../fox-dino-run/` (same projection, lane spring, input, light layer and mobile layer; the visibility
twist is gone: vis = 36 everywhere, no haze; light/lantern stay as ambience — the lantern is Suki's pearl head-lamp).
- QA round (`docs/reports/`): functional 489 PASS / 1 FAIL (dawn hint), visual 1 P1 / 5 P2 / 11 P3, playtest 6,840 rounds: no
  unavoidable hits, no exploits, no stability issues.
- Fixes applied: the dawn hint (it introduces the magnet) now shows on a fresh run (desktop wording on desktop); big texts stack instead
  of piling up; magnet catches make one running "+N" and small sparks on the ring, every 3rd one flies to the HUD; no combo text during a
  magnet; the taken magnet flies to its HUD pill; the pickup ring goes around Suki; pulled cupcakes wobble instead of flipping over; a
  magnet ring with a custom hero too; the ring has a stroke, 14 sparks and a warning pulse; landscape hint / level-bonus positions;
  path-edge shells; pearls instead of tiny cupcakes on the party-table prop; lighter chocolate frosting; a bold white rim on the magnet
  bubble (colour-blind); no "fwip" after game over; `giveMagnet()` only while playing; playtest CONFIG (`hitZPad` 0.15, log
  `kinds.blocks.h` 0.36, `magnetSwirl` 1.5, `magnetLift` 2.2) and the first magnet planned with the target speed.
- Open (P3): pufferfish not covered by the "clean water after the magnet" rule (hard-coded ±4 u); the skill-1 title bot skips some
  magnets; storage rollback edge cases, a second finger replaces a swipe, Change Pictures Done below the fold on iPhone SE portrait
  (all from the fork); little kids still lose most hearts on logs.
- Not yet verified: real iPhone/iPad, the music by ear, the exe on Windows.

## Stack
Same as the other games in `projects/daily-game/`: HTML5 canvas + plain JS on `window.SR`; `world.js` headless and deterministic
(1 u = one lane width; fixed 1/120 s steps; magnet: `world.magnet {t, dur, warn}`, cake fields `pulled, pullT, swirl, vx/vy/vs`);
`render.js` projects (x, y, z) with `CAM {h 1.9, d 3.2}`; `drawMagnetRing`, the HUD magnet pill and the light layer (`drawLight` /
`drawGlows`); Go + WebView2 wrapper (`dist/SukisCupcakeReef.exe`, port 47711, then 47721/47731/47741); original SVG art from
`tools/art-*`; WebAudio sound; Node unit tests + Playwright e2e/visual tests + player-model sims.

## Rules
- Keep all code inside this folder. `docs/DESIGN.md` is the contract; `docs/MECHANICS.md` documents world/weather/bot numbers.
- Kid-friendly: friendly sea creatures, a cosy night, soft bumps ("bwomp / thunk / boing"); original art and sound only; no clownfish.
- Cupcakes differ by shape AND colour (short mint/pink with a cherry, tall lilac/white, wide gold/chocolate) and stay the brightest small
  things; the magnet is the only red-and-silver thing. Never put cupcake-like shapes in the scenery.
- Magnet fairness (unit-tested): it spawns only in a lane free of obstacles ±3 u and for speed·1.2 s after; pulled cakes always arrive.
- Storage keys use the `scr:` prefix (all games share one GitHub Pages origin).
- After changing `audio.js` / `index.html`, re-run `python3 shared/daily-mobile/apply.py panda-reef-run` and
  `node shared/daily-mobile/test_extras.js projects/daily-game/panda-reef-run` (from the repo root).
- `app/web/`, `build/`, `dist/` and `tests/out/` are build outputs and are gitignored.
