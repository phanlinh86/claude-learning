# Momo's Farm Tower · Thỏ Momo Xếp Tháp Nông Trại (education game, 2026-12-13)

## Goal
Crate-tower building learning game for ages 3–7 (default 4) with Momo the little bunny on a sunny farm; the time of day
changes per chapter (morning → noon → sunset → starry night); EN/VI voice; iPhone + iPad Safari, portrait + landscape.
Requirement: `REQUIREMENT.md`. Mechanic family *build*. Play:
https://phanlinh86.github.io/claude-learning/projects/education-game/bunny-farm-tower/game/

## Stack
- HTML5 canvas + plain JS on `window.BT` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Fork of `../octopus-reef-tower/` (Pip's / Momo's Reef Tower, itself a fork of `../koala-candy-cake/`); `docs/DESIGN_REEF.md`
  is the parent contract that `docs/DESIGN.md` builds on (keep it). Namespace `BT`, storage prefix `bt:`.
- New here: the **barn hoist** (`world.js`: trolley on a beam, hook on a rope, the crate swings as a damped pendulum,
  then falls with real gravity g 2600), wooden *clonk* landing + Koko's tower sway, the **super hop** (Momo leaps and
  grabs the golden carrot at the apex), sunflowers → butterflies, finale hens, the robin and farm-breeze surprises,
  farm animals asked by sound, time-of-day weather (`weather.js`), crate art in `block_art.js`.
- Files: `rng content world weather bot` (headless logic, node-safe), `render block_art assets` (canvas), `audio voice
  i18n input ui storage main` (browser).
- Tests: `tests/unit` (node: `run.js`, `i18n_voice.test.js`), `tests/e2e` (Playwright with real CDP touch: `smoke.js`,
  `functional.js` ≈ 10 min — run it in the background, `qa_probe.js`), `tests/sim` (headless playtests with child
  models + voice queue), `tests/visual` (`ft_capture.js` / `ft_analyze.js`, `bt_*`).

## Rules
- Keep all code inside this folder; `docs/DESIGN.md` is the contract, `docs/MECHANICS.md` the tuned numbers (`BT.CONFIG`).
- Kid-friendly and original only; no fail states; every ask has exactly one matching crate; the tower never falls.
- A still press on a crate (any length) is a tap = an answer sent with the hoist; a lifted crate let go beside the
  tower is hoisted too; only a release low on the grass is a quiet `miss`.
- The parked hoist never covers the golden carrot; the rope is drawn behind the cloud / carrot.
- Every text key in both `en` and `vi`; the helper is "Momo" in both languages; no sea / reef words.
- URL test flags never saved; loud audio chain + volume setting (skill rule).
- Prompts are protected: the guard in `speakPrompt` (main.js) lasts until the prompt has actually been spoken; other
  lines queue instead of interrupting (super-hop line, breeze line).
- Run `node tests/unit/run.js`, `node tests/unit/i18n_voice.test.js`, `node tests/e2e/smoke.js` and
  `node tests/e2e/functional.js` before committing.
