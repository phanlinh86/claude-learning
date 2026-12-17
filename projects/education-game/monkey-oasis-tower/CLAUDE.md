# Mimo's Oasis Tower · Khỉ Mimo Xếp Tháp Ốc Đảo (education game, 2026-12-17)

## Goal
Sandstone-tower building learning game for ages 3–7 (default 4) with Mimo the little monkey at a desert oasis; the time
of day changes per chapter (morning → noon → sunset → starry night); EN/VI voice; iPhone + iPad Safari, portrait +
landscape. Requirement: `REQUIREMENT.md`. Mechanic family *build*. Play:
https://phanlinh86.github.io/claude-learning/projects/education-game/monkey-oasis-tower/game/

## Stack
- HTML5 canvas + plain JS on `window.OT` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Fork of `../bunny-farm-tower/` (Momo's Farm Tower); `docs/DESIGN_FARM.md` is the parent contract that `docs/DESIGN.md`
  builds on (keep it; it still uses the old names momo/carrot/BT). Namespace `OT`, storage prefix `ot:`.
- New here: the **palm seesaw** (`world.js`: the tapped block hops onto the seesaw pad, a coconut falls from the palm
  onto the other end, the plank snaps over and the block flies a solved ballistic arc with one somersault onto the
  tower; the coconut bounces, rolls away and regrows), sandstone blocks + seesaw/coconut art in `block_art.js`, oasis
  layers + palm (`tools/art_env.js`), Mimo the monkey (`tools/art_mimo.py`), oasis animals asked by sound or name, the
  baby camel at the finale, a warm tray glow at night.
- Files: `rng content world weather bot` (headless logic, node-safe), `render block_art assets` (canvas), `audio voice
  i18n input ui storage main` (browser).
- Tests: `tests/unit` (node: `run.js`, `i18n_voice.test.js`), `tests/e2e` (Playwright with real CDP touch: `smoke.js`,
  `functional.js` ≈ 12 min — run it in the background, `qa_probe.js`), `tests/sim` (headless playtests with child
  models: `hs_playtest.js`, `hs_pt5.js`), `tests/visual` (`oasis_capture.js`, `oasis_hop.js`, `oasis_hoppath.js`).
  QA + playtest reports in `docs/reports/`.

## Rules
- Keep all code inside this folder; `docs/DESIGN.md` is the contract, `docs/MECHANICS.md` the tuned numbers (`OT.CONFIG`).
- Kid-friendly and original only; no fail states; every ask has exactly one matching block; the tower never falls.
- A still press on a block (any length) is a tap = an answer sent with the seesaw; a block lifted ≥ 0.6·LH above its slot (or a
  row-2 block brought a block width closer to the tower) and let go beside the tower is sent too; only a release low on the sand is a quiet `miss`.
- A hop whose path crosses the tower column goes over the tower top (`hopTimeOver`); the seesaw and palm never cover a
  slot, Mimo, the bubble, the HUD or the goal box (unit-tested layout matrix).
- Every text key in both `en` and `vi`; the helper is "Mimo" in both languages; no farm words (crate, hoist, carrot…).
- URL test flags never saved; loud audio chain + volume setting (skill rule).
- Prompts are protected: the guard in `speakPrompt` (main.js) lasts until the prompt has actually been spoken; other
  lines queue instead of interrupting (seesaw line, super-hop line, breeze line).
- Run `node tests/unit/run.js`, `node tests/unit/i18n_voice.test.js`, `node tests/e2e/smoke.js` and
  `node tests/e2e/functional.js` before committing.
