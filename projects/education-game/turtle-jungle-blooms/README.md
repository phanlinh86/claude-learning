# Bin's Jungle Blooms · Rùa Bin Tìm Đôi Hoa Rừng

A gentle memory learning game for kids 3–7 (default 4) on iPhone, iPad and any browser. English and Vietnamese, with voice.

**Play:** https://phanlinh86.github.io/claude-learning/projects/education-game/turtle-jungle-blooms/game/

Bin the little turtle explores the jungle! Flower buds sprout on the branches of a giant jungle tree and every flower hides a
picture. Tap a bud and it **blooms** — the petals spring open, golden pollen sparkles out and Bin names the picture. Find the
other flower with the same picture: both glow, a little fern unfurls beside each and a butterfly flutters out. A mismatch droops,
shivers "no-no" and folds back into a bud. Find every pair and a friendly hornbill swings Bin on a liana to the next tree.

- Seasons, one tree per chapter: **spring** blossoms → **summer** sunbeams → **autumn** rainy season → **winter** misty season.
- Topics by age: 3 colours · shapes · big & small · jungle friends; **4** colours · shapes · counting 1–5 (numeral ↔ dots) ·
  jungle friends' homes (monkey ↔ tree, frog ↔ pond, parrot ↔ nest, bee ↔ beehive, fish ↔ river, tiger ↔ cave); 5 adds capital
  letters and counting to 10; 6–7 letters, adding and taking away, odd & even.
- No losing, no timer pressure: stars only go up (3 / 2 / 1 per tree), the right pair glows after a few misses.
- Surprises (one tree per chapter): a **tree frog** puffs its throat ("ribbit!"), a **gecko** scampers and hops, a
  **hummingbird** loops — tap them!
- After the trees of a chapter: **Talk time** — one question with 2–3 picture answers (tap, or say it if the mic is on).
- Parent settings: hold the gear 2 s (age, language, child's name, sound, music, voice, microphone, volume).

## On iPhone / iPad
1. Open the link in Safari and tap once anywhere (iOS only allows sound after the first tap).
2. Sound is loud by default and plays through the media volume; adjust it in settings or with − / + in the pause menu.
3. Optional: **Share → Add to Home Screen** for a full-screen icon.
4. Vietnamese voice: Settings → Accessibility → Spoken Content → Voices → Vietnamese → download "Linh".

## Development
Plain HTML5 canvas + JS (no build step), forked from `../hedgehog-reef-clams/` (namespace `JB`, storage prefix `jb:`).
Contract: `docs/DESIGN.md`; world API: `docs/MECHANICS.md`; voice: `docs/VOICE.md`. Tests:
`node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/bloom_art.test.js &&
node tests/unit/bin_art.test.js && node tests/e2e/smoke.js`; full: `node tests/e2e/functional.js`, visual QA
`QA_DPR=1 node tests/visual/capture.js`, playtests `tests/sim/` (`playtest.js`, `pt_hs.js`, `pt_blooms_feel.js`). Art is generated
by the scripts in `tools/` (`art_bin.py`, `bloom_sheet.js`, `art_env.js`).
