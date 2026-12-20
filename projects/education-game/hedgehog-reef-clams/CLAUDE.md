# Suri's Clam Pairs · Nhím Suri Tìm Đôi Vỏ Sò (education game, 2026-12-20)

## Goal
Memory learning game for ages 3–7 (default 4): giant scallop clams rest on the coral-rock ledges of a reef wall. Every round
the clams SINK down from the surface (water drag, falling-leaf flutter) and settle with a sand puff. A tapped clam OPENS ON ITS
HINGE (a small "yawn" hop, the lid springs up past upright, bubbles escape, the picture shows on the lid's pearly inside); on a
mismatch both shiver and the lids fall shut with a "clack". Found pairs glow pearl-gold, a sea anemone sprouts beside each and a
pearl bubble rises; a finished reef → a manta ray tows Suri (a hedgehog in a bubble diving helmet) to the next reef; morning →
noon → sunset → starry night. EN/VI voice. Requirement: `REQUIREMENT.md`.

## Stack
- HTML5 canvas + plain JS on `window.SC` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Forked from `../penguin-candy-cards/` (namespace `KC → SC`, storage prefix `sc:`); internal ids keep old names
  (card/stone/leaf = clam, ledge/shelf = reef ledge, tree = reef wall, fern = anemone, butterfly = pearl bubble, bao = Suri,
  ptero = manta ray, ptero_baby = puffer fish, trike = hermit crab, dragonfly = seahorse). Script order: rng, i18n, content,
  world, weather, bot, storage, assets, audio, voice, input, suri_art, clam_art, render, ui, main.
- Owners (DESIGN §4): mechanics `rng/content/world/weather/bot` (+ `MECHANICS.md`, `tests/unit/run.js`, `tests/sim/*`);
  voice & input `i18n/voice/input` (+ `VOICE.md`); artist A `suri_art.js` + `characters/*`, `ui/*`, `icon.svg`
  (`tools/art_suri.py`); artist B `clam_art.js` (`tools/clam_sheet.js`); environment `env/*`, `particles/*`, `items/*`
  (`tools/art_env.js`, `tools/env_scenes.js`); lead `storage/assets/audio/render/ui/main`, `index.html`, `style.css`,
  `tests/e2e/*`, `tests/visual/*`.

## Rules
- Keep all code inside this folder; `docs/DESIGN.md` is the contract, `docs/MECHANICS.md` (wins where they differ) the
  world's real API / `SC.CONFIG` / events / renderer contract, `docs/VOICE.md` the event → line table.
- Kid-friendly and original only; no fail states; every round solvable (content self-checks). Suri never covers a clam; the
  outside of every clam is identical (no memory cue); pictures only on the lid's pearly inner panel.
- Every text key in both `en` and `vi` with identical `{params}`; bubble "Suri" (vi-VN TTS is sent "Su Ri"); no user-visible
  Kiki/card/candy/sweet/lollipop/cookie/shop/balloon/penguin/Popo/pod/planet/space/rocket/station/stone/dino/valley words
  (unit + functional tests check this).
- Sea friends (`SC.SEA`, `SC.SEA_HOMES`) for the animals / size / homes topics; the land `SC.ANIMALS` / `SC.WORDS` only for
  the letter topics. Moods are `morning, noon, sunset, night` (env file names too).
- URL test flags never saved; storage prefix `sc:`. Loud audio chain + volume setting; all sound synthesized.
- Speech: the prompt is protected from when it is queued until it has been spoken (`speakPrompt`); deal / peek / hide /
  cheer / swing lines only when Suri is quiet; the bubble stays hidden during the manta tow.
- Tests: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/clam_art.test.js &&
  node tests/unit/suri_art.test.js && node tests/e2e/smoke.js`; full `node tests/e2e/functional.js`.
