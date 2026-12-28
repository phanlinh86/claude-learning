# Yuki's Snow Globes · Mèo Yuki Tìm Đôi Quả Cầu Tuyết

A gentle memory learning game for kids 3–7 (default 4) on iPhone, iPad and any browser. English and Vietnamese, with voice.

**Play:** https://phanlinh86.github.io/claude-learning/projects/education-game/kitten-arctic-globes/game/

Yuki the little kitten is visiting the snowy north! Snow globes stand on the snowy ledges of a big carved ice wall, and every
globe hides a picture in its swirling snow. Tap a globe: it hops, **the snow settles**, the frost clears from the top down and
Yuki names the picture. Find the other globe with the same picture: both glow gold, an ice crystal grows beside each and a
glittering snowflake twirls up into the sky. A mismatch shivers, frost creeps back, and the globes **give a shake** so the snow
whirls up again. Find every pair and a friendly snow goose swings Yuki on a knitted scarf rope to the next ice wall.

- Weather, one ice wall per chapter: **sunny** sparkles → **breezy** powder snow streaming → **rain** soft summer shower →
  **rainbow** over the icebergs.
- Topics by age: 3 colours · shapes · big & small · arctic friends; **4** colours (mitten, woolly hat, sled, ball, boot, kite) ·
  shapes · counting 1–5 (numeral ↔ dots) · arctic friends' homes (polar bear ↔ ice cave, penguin ↔ iceberg, whale ↔ sea,
  snowy owl ↔ pine tree, fish ↔ frozen lake, bird ↔ nest); 5 adds capital letters and counting to 10; 6–7 letters, adding and
  taking away, odd & even.
- No losing, no timer pressure: stars only go up (3 / 2 / 1 per wall), the right pair glows after two misses in a row.
- Surprises (one wall per chapter): a **baby seal** pops out of an ice hole and claps ("arf arf!"), an **arctic hare** hops by,
  a **puffin** loops — tap them!
- After the walls of a chapter: **Talk time** — one question with 2–3 picture answers (tap, or say it if the mic is on).
- Parent settings: hold the gear 2 s (age, language, child's name, sound, music, voice, microphone, volume).

## On iPhone / iPad
1. Open the link in Safari and tap once anywhere (iOS only allows sound after the first tap).
2. Sound is loud by default and plays through the media volume; adjust it in settings or with − / + in the pause menu.
3. Optional: **Share → Add to Home Screen** for a full-screen icon.
4. Vietnamese voice: Settings → Accessibility → Spoken Content → Voices → Vietnamese → download "Linh".

## Development
Plain HTML5 canvas + JS (no build step), forked from `../turtle-jungle-blooms/` (namespace `YG`, storage prefix `yg:`).
Contract: `docs/DESIGN.md`; world API: `docs/MECHANICS.md`; voice: `docs/VOICE.md`. Tests:
`node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/globe_art.test.js &&
node tests/unit/yuki_art.test.js && node tests/e2e/smoke.js`; full: `node tests/e2e/functional.js`, visual QA
`QA_DPR=1 node tests/visual/capture.js`, playtests `tests/sim/` (`playtest.js`, `pt_hs.js`, `pt_blooms_feel.js`). Art is generated
by the scripts in `tools/` (`art_yuki.py`, `globe_sheet.js`, `art_env.js`).
