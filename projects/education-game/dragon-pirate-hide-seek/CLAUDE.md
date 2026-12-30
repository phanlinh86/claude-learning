# Kai's Pirate Island Hide & Seek · Rồng Kai Trốn Tìm Trên Đảo Hải Tặc (education game, 2026-12-30)

## Goal
Hide-and-seek learning game for ages 3–7 (default 4) with Kai the tiny dragon on a pirate island, sunny → breezy →
rain → rainbow, EN/VI voice. Requirement: `REQUIREMENT.md`. Mechanic family *seek*.

## Stack
- HTML5 canvas + plain JS on `window.PK` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Forked from `../duckling-candy-hide-seek/` (namespace KH → PK, storage prefix `pk:`). `docs/DESIGN.md` §0 is the
  pirate contract and overrides the camp spec below it. Internal names kept from the fork: `w.pip` = Kai, `w.fire` = the
  treasure chest, `season` = weather (0 sunny … 3 rainbow; `PK.WEATHERS`, alias `PK.TIMES`), world event `pokePip` = tap
  on Kai, `camp_art.js` (clues, `drawSpray` chest shimmer, coins, starfish, glow, butterflies), render layers
  mountains/forest/meadow → env `far_/island_/beach_<weather>`, `weather.setNight()` = the rainbow-party boost.
- Art: original SVG from generators in `tools/` (`art_kai.py` → Kai, crab, icon; `art_spots.py` → 8 island hiding
  places + `spots.json` peekY; `art_animals.py` → 8 friends incl. monkey/parrot/goat; `art_env.js` → island layers × 4
  weathers, chest, bench, ship, lanterns, rainbow, particles); icons via `tools/render_icons.js`; sheets in `docs/art/`.
- Tests: `tests/unit` (node), `tests/e2e` (Playwright smoke + functional with real touch, 404 checks), `tests/sim`
  (headless playtests, child models, `hs_rules.js` rule checks), `tests/visual` (`pk_*` capture/analyze).

## Rules
- Keep all code inside this folder; `docs/MECHANICS.md` holds the tuned numbers (`PK.CONFIG`).
- Kid-friendly and original only; no fail states; every ask has exactly one matching hidden friend; no identical rounds
  (or identical pictures) in a chapter; colour-blind-safe pairs below age 5 for hats AND flags.
- Every text key in both `en` and `vi`; the helper is "Kai" (VI "Rồng Kai"); DESIGN §0.5 ban list is unit-tested.
- URL test flags never saved; storage prefix `pk:`. Loud audio chain + volume setting (skill rule).
- Rain darkens only the backdrop (≤ 0.18); places get a warm lantern pool, the hint glow is drawn after it.
- Friends are drawn behind their place and clipped at `place.peekY`; check `tools/art_spots_sheet.js` (leak test) before
  changing `spots.json`. Island art stays calmer than the answer colours; clues carry a cocoa + cream sticker ring.
