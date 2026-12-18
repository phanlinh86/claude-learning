# Tutu's Mushroom Band · Ban Nhạc Nấm Của Cú Tutu

A music learning game for children aged 3–7 (default 4). Tutu, a little owl with two twig drumsticks, leads a band in the
back garden. Big friendly spotted mushrooms grow on little mossy tree stumps across the lawn. Tutu asks "Boing the RED
mushroom!": the child taps it — **BOING**, the cap springs like a little trampoline, the mushroom hops off its stump and
lands, dew drops fly off, and a music note flies up and **opens a bluebell** on the vine between two bean poles. Counting is
a rhythm: "Beat the big mushroom three times!" — boing, boing, boing, each beat lighting a seed dot on the wooden plant label
and counted aloud. Garden friends peek out from behind their mushrooms and sing: "Who says woof? Tap the dog!" (frog, duck,
cat, dog, hen, mouse, bee). When the round's notes are in, the child plays the garden song: every mushroom bounces in a wave
and Tutu clangs the watering can, which swings and sprinkles. The weather changes each chapter: sunny → breezy (leaves and
petals blow across, the vine sways) → a real rain shower over the garden (splashes, puddles, the cottage window lit warm) →
a rainbow (butterflies flutter up from the flower bed).

Made on 2026-12-18 with `/build-education-game random 4` (mechanic family *music*; forked from Miu's Kitchen Band — see
`REQUIREMENT.md` for the roll).

**Play:** https://phanlinh86.github.io/claude-learning/projects/education-game/owl-mushroom-band/game/

## Ages and topics (4 chapters per session, easiest first; chapter 1–4 = sunny, breezy, rain, rainbow)
| age | chapters |
|---|---|
| 3 | colours (2 mushrooms) · shapes (2) · big & small mushroom · animals (2 singers) |
| 4 (default) | colours (3) · shapes (3) · counting 1–5 (beat the big mushroom N times) · animals (3, by their sound) |
| 5 | shapes with mixed colours (4) · counting 1–10 (mushrooms with dots) · capital letters · animals (4) |
| 6 | capital ↔ small letters · first letter of an animal's name · adding within 10 · counting to 12 |
| 7+ | adding within 20 · taking away within 10 · first letter · odd & even |

## How to play
- Listen to Tutu (or read the bubble) and **tap** the asked mushroom. A swipe works too: the first mushroom the finger
  reaches is the answer, others the swipe brushes only tink softly (never a mistake).
- Right → the note flies up and opens a bluebell. Another mushroom → a soft "plok" wobble and Tutu kindly says what it was
  and what we're looking for. After two tries the right mushroom glows and a ghost hand taps it. No losing, no timers.
- Counting: beat the big mushroom as many times as the plant label shows. Stopping halfway → "Two! One more!".
- Song: tap or swipe the mushrooms (it plays by itself after a few seconds) — they bounce in a wave and the watering can clangs.
- After each chapter: **Talk time** — one question with 2–3 picture answers (tap, or say the answer if the mic is on).
- Surprises: a hedgehog trundling across the lawn (tap: it curls into a ball and rolls), a robin on the vine (tap: it sings
  your last note), butterflies in the rainbow chapter (tap: they loop and fly away).

## On iPhone / iPad
1. Open the link in Safari and tap once (iOS only allows sound after the first tap).
2. Sound is loud by default and plays through the media volume; adjust it in settings or with − / + in the pause menu.
3. Optional: **Share → Add to Home Screen** for a full-screen icon.
4. Vietnamese voice: Settings → Accessibility → Spoken Content → Voices → Vietnamese → download "Linh".

## For parents
Hold ⚙ on the title screen for 2 seconds: age (3, 4, 5, 6, 7+), language (English / Tiếng Việt), child's name, volume,
sound effects, music, Tutu's voice, answering by talking. Nothing leaves the device; all art is original and all sound is
synthesized. If nobody plays for about 2 minutes the game pauses.

## Develop
```bash
cd projects/education-game/owl-mushroom-band
python3 -m http.server -d game 8000        # then open http://localhost:8000
node tests/unit/run.js                     # mechanics: layout, content, drum world (bounce, beat mode, judging, song), weather, bot
node tests/unit/i18n_voice.test.js         # language + voice + input layer
node tests/unit/drum_art.test.js           # canvas drum art (mushrooms, stumps, bluebell vine, watering can, plant label, garden animals, butterflies)
node tests/e2e/smoke.js                    # REAL touch taps (right + wrong) + a real song swipe + fast bot sessions, iPhone
node tests/e2e/functional.js               # full functional QA on 4 devices (≈ 15 min)
node tests/visual/screens.js               # visual QA screenshots (tests/out/visual)
node tools/check_garden.js                 # stumps/mushrooms on the lawn and below the vine, sun clear (all viewports)
node tests/sim/hs_playtest.js --n 60       # high-speed headless playtest (child models)
```
URL switches: `?speed=8&bot=1&autostart=1&autorestart=1&seed=3&mute=1&debug=1&age=5&lang=vi&level=2&novoice=1&skill=0.6`
(never saved). `window.TB.debug` exposes the world, state, the event log and controls (`drumScreen(id)`, `stageScreen()`,
`cymbalScreen()`, `cardScreen()`, `bandScreen()`, `tutuScreen()`, `lambScreen()` (hedgehog), `birdScreen()` (robin), `fireflyScreen()` (butterflies),
`answer()`, `toScreen(x, y)` …).

Design contract: `docs/DESIGN.md`; tuned numbers + render contract: `docs/MECHANICS.md`; voice + input: `docs/VOICE.md`;
QA reports: `docs/reports/`; art sheets: `docs/art/`.
