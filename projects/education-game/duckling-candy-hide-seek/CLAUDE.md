# Kem's Candy Hide & Seek · Vịt Kem Trốn Tìm Ở Làng Kẹo (education game, 2026-12-23)

## Goal
Hide-and-seek learning game for ages 3–7 (default 4) with Kem the cream duckling in a candy village, morning → noon →
sunset → starry night, EN/VI voice. Requirement: `REQUIREMENT.md`. Mechanic family *seek*.

## Stack
- HTML5 canvas + plain JS on `window.KH` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Forked from `../fox-camp-hide-seek/` (namespace FC → KH, storage prefix `kh:`). `docs/DESIGN.md` §0 is the candy
  contract and overrides the camp spec below it. Internal names kept from the fork: `w.pip` = Kem, `w.fire` = the
  sprinkle fountain, `season` = time of day (0 morning … 3 night), world event `pokePip` = tap on Kem, `camp_art.js`
  (clues, `drawSpray` fountain, glow, butterflies), render layers mountains/forest/meadow → env `far_/village_/street_<time>`.
- Art: original SVG from generators in `tools/` (`art_kem.py` → Kem, hamster, icon; `art_spots.py` → 8 candy hiding
  places + `spots.json` peekY; `art_animals.py` → 8 friends incl. the mouse; `art_env.js` → village layers × 4 times,
  fountain, bench, shop, lamps, moon, particles); icons via `tools/render_icons.js`; contact sheets in `docs/art/`.
- Tests: `tests/unit` (node), `tests/e2e` (Playwright smoke + functional with real touch, 404 checks), `tests/sim`
  (headless playtests, child models, `hs_rules.js` rule checks), `tests/visual` (`kh_*` capture/analyze).

## Rules
- Keep all code inside this folder; `docs/MECHANICS.md` holds the tuned numbers (`KH.CONFIG`).
- Kid-friendly and original only; no fail states; every ask has exactly one matching hidden friend; no identical rounds
  in a chapter; colour-blind-safe pairs below age 5 for hats AND flags.
- Every text key in both `en` and `vi`; the helper is "Kem" (VI "Vịt Kem").
- URL test flags never saved; storage prefix `kh:`. Loud audio chain + volume setting (skill rule).
- Night darkens only the backdrop; places get a warm lamp pool, the hint glow is drawn after it.
- Friends are drawn behind their place and clipped at `place.peekY`; check `tools/art_spots_sheet.js` (leak test) before
  changing `spots.json`.
