# Tuck's Egg Parade (daily game, 2027-01-02)

## Goal
A family-friendly, snake-style trail grower in a fairy forest: Tuck the little penguin waddles around a mossy clearing gathering lost eggs that follow her in a rocking egg parade. The twist: a golden egg worth 5, dropped by Lumi the fairy after a short warning, that rolls away on a lopsided wobble. Four storybook chapters (The Mushroom Ring, The Bluebell Brook, The Honey Hollow, The Moonlit Glade) with a hatch finale and a page turn between them. Requirement: `REQUIREMENT.md`. Made with `/build-game random`.

## Status
QA done and fixes applied (2027-01-02). Started as a copy of `fox-cloud-kite` (same snake engine, mobile layer, Go wrapper and tests); the wind, Breezy and the wind badge were removed; the golden item was ported from `puffin-reef-parade` as a rolling egg; Lumi, the nest, hatching chicks, egg rocking/rolling and the page turn are new.
- QA reports in `docs/reports/` (functional, visual, playtest); what was applied is listed in `docs/DESIGN.md` under "QA fixes applied".
- Play: https://phanlinh86.github.io/claude-learning/projects/daily-game/penguin-fairy-parade/game/
- Not yet verified: a real iPhone / iPad (touch is emulated in Chromium), the exe on Windows, the music and mix by ear (loudness was only measured).

## Stack
- HTML5 canvas + plain JS on `window.TE` in `game/`.
- Go + WebView2 wrapper in `app/` → `dist/TucksEggParade.exe` (port 47702, saves in `%APPDATA%\TucksEggParade`).
- Original SVG art from `tools/art-characters/gen.js` (Tuck, eggs, golden egg, chicks, Lumi, nest, HUD icons) and `tools/art-environment/gen.js` (`biomes/ring|brook|hollow|glade`, particles).
- Sound synthesized with WebAudio. Node unit tests + Playwright e2e, visual and sim tests.

## Layout notes
- `docs/DESIGN.md` is the contract. Internal names kept from the scaffold: `w.hero` = Tuck, `w.notes` = eggs in the moss, `w.trail` = the egg parade, `biome` = chapter, `flip` / `action()` = hop.
- The nest and Lumi are drawn live (Lumi flies on `goldwarn` / `goldspawn` / `goldhide`); everything else on the banks (incl. the chapter landmark = `decor_0`) is baked into the per-chapter background. Chicks come from the world's `hatch` event (the parade is emptied on clear).
- `game/js/extras.js` and the iOS audio patch in `audio.js` come from `shared/daily-mobile/apply.py` (idempotent).

## Rules
- Keep all code inside this folder. Kid-friendly content, original art and sound only.
- Storage keys use the `tep:` prefix (all games share one GitHub Pages origin).
- `app/web/`, `build/` and `dist/` are build outputs and are gitignored.
