# Bao's Comet Nursery (daily game, 2026-12-10)

## Goal
A family-friendly physics drop-and-merge game in outer space. Bao the panda astronaut drops cosmic eggs into a nursery pod on the Moon; two matching eggs merge into the next of 8 kinds (Stardust → … → Golden Sun), two Golden Sun eggs hatch a baby moon-chick. Twist: **gentle gravity changes per level** — Sunny Moonbase 1 g, Meteor Drizzle 0.6 g, Solar Breeze 1.3 g, Comet Snow 0.45 g (eased over 1.5 s, gauge + "Gravity shift!" banner; Easy softens by 25 %). Space-weather levels by score; eggs stay in the pod. Requirement: `REQUIREMENT.md`. Made with `/build-game random`.

## Status
v1.0 on 2026-12-10, forked from `../dragon-fairy-merge/` (physics, UI shell, mobile layer). Wind removed; gravity per level, all art, ambient weather, sounds and music are new.
- QA round (`docs/reports/`): functional 252/254 (game-over said "Fairy rescues"; stale exe); visual 0 P1 + 7 P2 (sky bodies under translucent HUD pills, floating texts in Bao's band, "Hatched!" over the egg, small phone labels, phone-landscape gauge vs Beep pill, Mars vs Golden Sun for deuteranopia, hard-edged middle aurora); playtest: lighter-shift hop could push a near-full pod over the line (rare), Solar Breeze the slowest level.
- Fixes applied: hop skipped within `HOP_CLEAR` 1 u of the line, `GOALS` 150/400/700; opaque HUD pills, texts kept below the line, "Hatched!" after the crack, labels scaled on phones, gauge placed under the score card, Mars darkened (#e2603f / #9e3020), middle aurora removed, Breeze ribbons thinned to the sky layer; gauge needle scale per DESIGN (1.4 g → +120°), labels rounded (Easy 0.6 / 1.2 g); Bao drawn at 2.9 u; Esc leaves the exe's full screen from menus.
- After fixes: unit 32/32, smoke pass, functional `--quick` 232/232, `test_extras.js` pass, exe builds (PE32+ GUI x86-64).
- Open (P3 in `docs/reports/visual.md`): Bao's dark limbs vs night skies (no light rim), level-up shower falls in front of Bao, "Uh-oh" vs "Combo" overlap, How-to-Play gauge icon has no needle, Change Pictures 3+2+1 cards in portrait, needle integrates with a stale dt while paused. Internal names still forest-ish (`nest`, `vine`, `fairy`, `drawSock`, `SEASONS`).
- Not yet verified: real iPhone/iPad, music by ear, the exe on Windows.

## Stack
HTML5 canvas + plain JS on `window.PSM`; `world.js` headless and deterministic (u, y up, pod inner 9 × 11.2 u, floor y 0, danger line 9.8, fixed 1/120 s steps; G = 22·gK u/s²); `render.js` maps u → px (landscape `unit = min(VH/15.2, VW/22)` with side panels; portrait `unit = min(VW/11, room/15.2)` with the HUD row on top; no rotate prompt); Go + WebView2 wrapper → `dist/BaosCometNursery.exe`, port 49613 (fallbacks 49623/49633/49643); original SVG art from `tools/art-*`; WebAudio sound.

## Rules
- Keep all code inside this folder. `docs/DESIGN.md` is the contract; `docs/MECHANICS.md` has the numbers.
- Kid-friendly, original art and sound only. Gold/yellow is reserved for the Golden Sun egg; egg kinds differ by pattern + size, not only hue.
- Egg `rot` uses the world convention (counter-clockwise positive): draw with `rotate(-rot)`.
- Real egg steps and `predictDrop()` share ONE step function (`gravParams` + `integrateEgg`, gravity eased step by step) — keep it that way (the guide must never lie).
- Storage keys use the `psm:` prefix (all games share one GitHub Pages origin).
- After changing `audio.js` / `index.html`, re-run `python3 shared/daily-mobile/apply.py panda-space-merge` and `test_extras.js`.
- `app/web/`, `build/`, `dist/` and `tests/out/` are build outputs and are gitignored.
