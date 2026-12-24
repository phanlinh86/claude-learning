# Ember's Aurora Hop (daily game, 2026-12-24)

## Goal
A family-friendly sideways auto-run **tiny platform hopper** on four frosty planets. Ember the baby dragon (coral-orange, cream belly,
lilac wings, yellow scarf) hops (tap) and wing-flap double-hops (tap in the air) across ice floes, ice blocks, snowbanks, fish crates,
ice pillars and a bouncy sleepy seal over icy water, catching musical notes: each note rings the next step of the planet's tune.
Twist: **a day-to-night cycle that changes visibility** — each planet spins at its own speed; at night the land darkens beyond Ember's
warm glow, lanterns and glowing notes light the way, and night notes are worth 2. Planets: Snowball Moon, Glacier Planet, Aurora
Planet, Starlight Planet, with a warp between them. Requirement: `REQUIREMENT.md`. Made with `/build-game random`, forked from
`../frog-rain-song` (hop physics, fair generator, shell, mobile layer); the wind twist was removed.

## Status
v1.0 on 2026-12-24.
- QA round (`docs/reports/`): unit 34/34; smoke clean; functional 152/152; shared extras passed; visual 2 P1 / 5 P2 (all fixed);
  playtest ≈3,900 headless rounds.
- Fixes applied: Easy tuned for a 4-year-old (scroll 150 → 135, hurtTime 2.6 → 3.5, notesPerHeart 12 → 10, Easy-only platform mix
  with more snowbanks and fewer floes; Normal/Hard Glacier floes 5 → 4); night felt on the land (far/mid darken to the planet's night
  colour, weaker light holes) while the ≥ 1 s reveal holds; day/night texts wait for the planet banner and never stack; popups stay
  below the day dial; HUD fades when Ember is under it; banner white at night; note shadow for colour-blind players by day; nap floe
  ≤ 80 px ahead so the game-over card never covers Ember; pause on blur in 'ready'; images with no MIME type accepted.
- Open (P3): portrait letterbox seam, short dusk on Glacier/Aurora, 11 px how-to-play text on phones, Easy blind tapping every 0.3 s
  survives long (fine for kids).
- Not yet verified: a real iPhone/iPad, the sound by ear, the exe (not built: the sandbox had no network for Go modules).

## Stack
- HTML5 canvas + plain JS on `window.EAH` in `game/`. Stage 960×540, y down, `WATER_Y` 488, Ember's home x 280, frog.y = FEET.
- Legacy names from the fork, kept on purpose: the hero's state is `world.frog`, sprite keys `frog_*` load `dragon_*.svg`, `duck_*`
  load `beluga_*.svg`, platform kinds keep `pad stone bed bucket mush pot potTall` (ice floe … tall ice stack, `mush` = the seal), the
  background picture slot id is `garden`.
- `world.js` headless and deterministic (fixed 1/120 s steps, `alpha` interpolation). `world.day = {light, phase, cyc, sunX, sunY,
  moonX, moonY, vis, dark}`, `world.dayAt(levelT, zone)`. Fair reveal: `vis / max scroll ≥ 1 s`.
- `render.js`: sky 0.05, far 0.3, mid 0.6, water 1.0; night = sky darkened to the planet's `night` colour + procedural stars, aurora
  ribbons, sun and moon discs; a half-resolution darkness canvas with light holes (Ember's glow ≈ `vis`, lantern posts every 1500 px,
  glowing notes); warp transition (old planet outside a growing ring around Ember); HUD day dial.
- Go + WebView2 wrapper → `dist/EmbersAuroraHop.exe`, ports 49913/49923/49933/49943, bindings `eahStoreAll/eahStoreSet/eahStoreDel/eahFullscreen/eahQuit`.
- Original SVG art from `tools/art-characters/gen.py` and `tools/art-environment/gen.py`; WebAudio sound (`MELODY` in `audio.js`, ice-chime `bell()`).

## Rules
- Keep all code inside this folder. `docs/DESIGN.md` is the contract; `docs/MECHANICS.md` documents the numbers.
- Kid-friendly: the night is cosy and never hides the next step for less than a second; splashes are giggly; original art and sound only. Ember is "she".
- Keep big orange / yellow / red shapes out of the backgrounds near the play band (that is Ember's colour).
- Storage keys use the `eah:` prefix (all games share one GitHub Pages origin).
- After changing `audio.js` / `index.html`, re-run `python3 shared/daily-mobile/apply.py dragon-arctic-hop` and
  `node shared/daily-mobile/test_extras.js projects/daily-game/dragon-arctic-hop` (from the repo root).
- `app/web/`, `build/`, `dist/`, `tests/out/`, `tests/sim/out/` and the art `out/` folders are build outputs and are gitignored.
