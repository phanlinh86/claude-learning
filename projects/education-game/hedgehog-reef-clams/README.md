# Suri's Clam Pairs · Nhím Suri Tìm Đôi Vỏ Sò

A memory learning game for children aged 3–7 (default 4). Suri, a little hedgehog in a round glass **bubble diving helmet**,
dives to a coral reef. Every round giant scallop **clams sink down** from the surface — swaying side to side like falling
leaves in the water — and settle on the reef ledges with a puff of sand. They open for a quick look and close again; then the
child taps a clam and **it opens on its hinge**: a little hop, the lid springs up, bubbles escape and the picture shows on its
pearly inside, and Suri points and says what it is. Find the other clam with the same picture and both glow pearl-gold, a
**sea anemone sprouts** beside each and a pearl bubble floats up. Different pictures shiver and **clack shut**. Find every pair
and the clams clap in a wave, Suri somersaults, and a friendly **manta ray** tows her to the next reef. One time of day per
chapter: morning → noon (dancing light on the sand) → sunset (a pink sea) → starry night (glowing plankton).

Made on 2026-12-20 with `/build-education-game random 4` (see `REQUIREMENT.md` for the roll and the one swap: the theme).

**Play:** https://phanlinh86.github.io/claude-learning/projects/education-game/hedgehog-reef-clams/game/

## Ages and topics (4 chapters per session, one time of day each; topics rotate between sessions)
| age | chapters (find the pairs) |
|---|---|
| 3 | colours · shapes · big & small sea friends · sea friends |
| 4 (default) | colours · shapes · counting 1–5 (numeral ↔ dots) · sea friends' homes (octopus ↔ rock cave, crab ↔ shell, fish ↔ coral, seahorse ↔ seagrass, starfish ↔ rock pool, turtle ↔ sandy beach) |
| 5 | shapes in mixed colours · counting 1–10 · capital letter ↔ picture · sea friends' homes |
| 6 | capital ↔ small letters · first letter of a word · adding within 10 · counting to 12 |
| 7+ | first letter · adding within 20 · taking away within 10 · odd & even |

## How to play
- Tap a clam to open it, then another. Same picture → a pair (pearl glow + anemones + a pearl bubble). Different → Suri says
  kindly what they were and the clams close. In a hurry? Tapping a third clam closes the two.
- No losing, no timer. After a couple of misses in a row one pair glows. Tap Suri or the bubble to hear the question again.
  Stars: 3 / 2 / 1 per reef, +1 for Talk time.
- Surprises (one reef per chapter): a **puffer fish** (tap → it puffs up), a **hermit crab** scuttles by, a **seahorse**
  bobs past — tap them!
- After 4 reefs: **Talk time** — one question with 2–3 picture answers (tap, or say it if the mic is on).

## On iPhone / iPad
1. Open the link in Safari and tap once anywhere (iOS only allows sound after the first tap).
2. Sound is loud by default and plays through the media volume; adjust it in settings (hold the gear 2 s) or with − / + in
   the pause menu.
3. Optional: **Share → Add to Home Screen** for a full-screen icon.
4. Vietnamese voice: Settings → Accessibility → Spoken Content → Voices → Vietnamese → download "Linh".

## Development
Plain HTML5 canvas + JS (no build step), forked from `../penguin-candy-cards/`. Tests:
`node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/clam_art.test.js &&
node tests/unit/suri_art.test.js && node tests/e2e/smoke.js`; full: `node tests/e2e/functional.js`, visual QA
`node tests/visual/capture.js`, playtests `tests/sim/` (`playtest.js`, `pt_clams.js`, `pt_clams_feel.js`). Art is generated
by the scripts in `tools/` (`art_suri.py`, `clam_sheet.js`, `art_env.js`).
