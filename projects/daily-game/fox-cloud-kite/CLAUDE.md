# Fen's Kite Kingdom (daily game, 2026-12-18)

## Goal
A family-friendly, snake-style kite-tail grower in a cloud kingdom: Fen the little fox flies her cloud around the sky catching gems that trail behind her on a kite string. The twist: wind gusts that change direction in every level, announced 1.5 s ahead by Breezy the wind cloud. Four planet levels (Moon Meadow, Mars Sunset, Saturn Rings, Neptune Night). Requirement: `REQUIREMENT.md`. Made with `/build-game random`.

## Status
QA done and fixes applied (2026-12-18). Started as a copy of `otter-volcano-lagoon` (same snake engine, mobile layer, Go wrapper and tests); colour matching, boops and the golden star were removed; wind in every level, kite-tail flutter, Breezy and the wind badge were added.
- QA reports in `docs/reports/` (functional, visual, playtest); what was applied is listed in `docs/DESIGN.md` under "QA fixes applied".
- Play: https://phanlinh86.github.io/claude-learning/projects/daily-game/fox-cloud-kite/game/
- Not yet verified: a real iPhone / iPad (touch is emulated in Chromium), the exe on Windows, the music and mix by ear (loudness was only measured).

## Stack
- HTML5 canvas + plain JS on `window.FK` in `game/`.
- Go + WebView2 wrapper in `app/` → `dist/FensKiteKingdom.exe` (port 47652, saves in `%APPDATA%\FensKiteKingdom`).
- Original SVG art from `tools/art-characters/gen.js` (Fen, gems, Breezy, puff, windsock, HUD icons) and `tools/art-environment/gen.js` (`biomes/moon|mars|saturn|neptune`, particles).
- Sound synthesized with WebAudio. Node unit tests + Playwright e2e, visual and sim tests.

## Layout notes
- `docs/DESIGN.md` is the contract. Internal names kept from the scaffold: `w.hero` = Fen, `w.notes` = gems in the sky, `w.trail` = the kite tail, `biome` = planet, `flip` / `action()` = hop.
- Breezy and the windsocks are drawn live from `w.wind` / `w.windNext` / `w._windT`; everything else on the banks (incl. the planet = `decor_0`) is baked into the per-level background.
- `game/js/extras.js` and the iOS audio patch in `audio.js` come from `shared/daily-mobile/apply.py` (idempotent).

## Rules
- Keep all code inside this folder. Kid-friendly content, original art and sound only.
- Storage keys use the `fck:` prefix (all games share one GitHub Pages origin).
- `app/web/`, `build/` and `dist/` are build outputs and are gitignored.
