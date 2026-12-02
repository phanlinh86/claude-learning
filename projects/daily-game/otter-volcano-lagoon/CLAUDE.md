# Kiko's Volcano Lagoon (daily game, 2026-12-02)

## Goal
A family-friendly, snake-style parade grower on a volcano island: Kiko the sea otter paddles around a lagoon gathering only the stars that match her flower's colour; they follow her as a bobbing parade. Four weather levels (Sunny Beach, Rainy Lagoon, Windy Cove with gusts, Snowy Hot Spring). Requirement: `REQUIREMENT.md`. Made with `/build-game random`.

## Status
QA done and fixes applied (2026-12-02). Started as a copy of `puffin-reef-parade` (same snake engine, mobile layer, Go wrapper and tests); the golden star is switched off (`goldFirst` 1e9, code kept), colour matching + wind + new weather were added.
- QA reports in `docs/reports/` (functional, visual, playtest); what was applied is listed in `docs/DESIGN.md` under "QA fixes applied".
- Play: https://phanlinh86.github.io/claude-learning/projects/daily-game/otter-volcano-lagoon/game/
- Not yet verified: a real iPhone / iPad (touch is emulated in Chromium), the exe on Windows, the music and mix by ear (loudness was only measured: ≈ −24 dBFS RMS / −5 dBFS peak).

## Stack
- HTML5 canvas + plain JS on `window.VL` in `game/`.
- Go + WebView2 wrapper in `app/` → `dist/KikosVolcanoLagoon.exe` (port 47636, saves in `%APPDATA%\KikosVolcanoLagoon`).
- Original SVG art from `tools/art-characters/gen.js` (Kiko, flower, stars, volcano, smoke, HUD icons) and `tools/art-environment/gen.js` (`biomes/sunny|rain|wind|snow`, particles).
- Sound synthesized with WebAudio. Node unit tests + Playwright e2e, visual and sim tests.

## Layout notes
- `docs/DESIGN.md` is the contract. Internal names kept from the scaffold: `w.hero` = Kiko, `w.notes` = stars on the water, `w.trail` = the parade, `biome` = weather level, `flip` / `action()` = dive.
- The flower and the smoke are white SVGs tinted at runtime (`Renderer.tinted`). The windsock (wind decor 0) is drawn live from `w.wind`; everything else on the shore is baked into the per-level background.
- `game/js/extras.js` and the iOS audio patch in `audio.js` come from `shared/daily-mobile/apply.py` (idempotent).

## Rules
- Keep all code inside this folder. Kid-friendly content, original art and sound only.
- Storage keys use the `kvl:` prefix (all games share one GitHub Pages origin).
- `app/web/`, `build/` and `dist/` are build outputs and are gitignored.
