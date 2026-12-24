# Bin's Jungle Blooms · Rùa Bin Tìm Đôi Hoa Rừng (education game, 2026-12-24)

## Goal
Memory learning game for ages 3–7 (default 4): big flower buds sit on the branches of a giant jungle tree. Every round the buds
SPROUT (stem grows, the bud pops out of its leaf cup with a springy overshoot and sways). A tapped bud BLOOMS (swells, petals
spring open around a cream centre disc, golden pollen puffs, the picture shows on the disc); on a mismatch both droop and shiver,
then fold back into buds ("fwup"). Found pairs glow sun-gold, a fern unfurls beside each and a butterfly flutters out; a finished
tree → a hornbill swings Bin (a baby turtle in an explorer hat) on a liana to the next tree; spring → summer → autumn (rainy) →
winter (misty). EN/VI voice. Requirement: `REQUIREMENT.md`.

## Stack
- HTML5 canvas + plain JS on `window.JB` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Forked from `../hedgehog-reef-clams/` (namespace `SC → JB`, storage prefix `jb:`); internal ids keep old names
  (card/clam/stone/leaf = flower bud, ledge/shelf = branch, tree = jungle tree, fern = fiddlehead fern, butterfly = butterfly,
  bao = Bin, ptero = hornbill, ptero_baby = tree frog, trike = gecko, dragonfly = hummingbird, SEA = JUNGLE). Script order: rng,
  i18n, content, world, weather, bot, storage, assets, audio, voice, input, bin_art, bloom_art, render, ui, main.
- Owners (DESIGN §4): mechanics `rng/content/world/weather/bot` (+ `MECHANICS.md`, `tests/unit/run.js`, `tests/sim/*`);
  voice & input `i18n/voice/input` (+ `VOICE.md`); artist A `bin_art.js` + `characters/*`, `ui/*`, `icon.svg`
  (`tools/art_bin.py`); artist B `bloom_art.js` (`tools/bloom_sheet.js`); environment `env/*`, `particles/*`, `items/*`
  (`tools/art_env.js`, `tools/env_scenes.js`); lead `storage/assets/audio/render/ui/main`, `index.html`, `style.css`,
  `tests/e2e/*`, `tests/visual/*`.

## Rules
- Keep all code inside this folder; `docs/DESIGN.md` is the contract, `docs/MECHANICS.md` (wins where they differ) the
  world's real API / `JB.CONFIG` / events / renderer contract, `docs/VOICE.md` the event → line table.
- Kid-friendly and original only; no fail states; every round solvable (content self-checks). Bin never covers a flower; the
  outside of every bud is identical (no memory cue); pictures only on the open flower's centre disc.
- Every text key in both `en` and `vi` with identical `{params}`; "Bin" is spoken unchanged in both languages; no user-visible
  Suri/hedgehog/clam/reef/coral/manta/pearl/sea/ocean/diving/helmet/card/candy/dino/valley words (unit + functional tests check this).
- Jungle friends (`JB.JUNGLE`, `JB.JUNGLE_HOMES`; `JB.SEA*` are aliases) for the animals / size / homes topics; the land
  `JB.ANIMALS` / `JB.WORDS` only for the letter topics. Moods are `spring, summer, autumn, winter` (env file names too).
- URL test flags never saved; storage prefix `jb:`. Loud audio chain + volume setting; all sound synthesized.
- Session soft limit 360 s (`sessionSoftLimit`): later chapters may go to Talk time after 2 trees so slow children stay ≤ 8 min.
- Speech: the prompt is protected until spoken (`speakPrompt`); deal / peek / hide only on a chapter's first tree; cheer / swing
  lines only when Bin is quiet; the bubble stays hidden during the hornbill swing.
- Tests: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/bloom_art.test.js &&
  node tests/unit/bin_art.test.js && node tests/e2e/smoke.js`; full `node tests/e2e/functional.js`.
