# Tobi's Chalk Dots · Nhím Tobi Nối Chấm Phấn

A learning game for children aged 3–7 (default 4). Tobi, a little hedgehog with a striped scarf and a fat stick of
chalk, has set up a big blackboard on a wooden A-frame outside a café on a busy city street. Chalk dots appear on the
board and the child **connects them**: tap the next dot — or put a finger on the glowing pen dot and draw a line to it —
and a chalk line zips across with a scratchy sound and a puff of chalk dust. Dot by dot a shape appears, but nobody knows
what it is until the last line closes it: Tobi gasps "What is it?… It's a bus!" and the outline **blooms into a
full-colour picture**, then jumps off the board and comes alive — the bus beeps and drives off, the balloon floats over
the rooftops, the house lights its windows. Above the café terrace the day goes on: morning, noon, a pink sunset and a
starry night under glowing street lamps and café string lights.

- **Counting / ABC chapters** number the dots 1 → 2 → 3 … (or A → B → C): "Start at one! Where is two?" — Tobi counts
  aloud as the lines grow; a number out of order wobbles kindly ("That's four! First we need two.").
- **Choice chapters** show the next dot with 1–3 look-alike decoys nearby: "Red! Find the red dot!", "Find the BIG
  star!", "Who says meow? Find the cat!", small letters, first letters, little sums, odd & even. The right dot pulls the
  line over and the decoys puff away as chalk dust; a faint future dot just says "Not yet!".

Made on 2026-12-07 with `/build-education-game random 4` (mechanic family *trace*: connect the dots).
Code base: a fork of `../koala-city-paint/` (Kiki Paints the City) with a new world, chalk art, pictures and voice.

**Play:** https://phanlinh86.github.io/claude-learning/projects/education-game/hedgehog-chalk-dots/game/

## On iPhone / iPad
1. Open the link in Safari and tap once (iOS only allows sound after the first tap).
2. Sound is loud by default and plays through the media volume; adjust it in settings or with − / + in the pause menu.
3. Optional: **Share → Add to Home Screen** for a full-screen icon ("Tobi's Dots").
4. Vietnamese voice: Settings → Accessibility → Spoken Content → Voices → Vietnamese → download "Linh".

## For parents
Hold ⚙ on the title screen for 2 seconds: age (3, 4, 5, 6, 7+), language, child's name, volume, sound effects, music,
Tobi's voice, answering by talking. No losing, no timers. A wrong dot only wobbles and Tobi says kind words naming what
was tapped and what to find; a future dot ("Not yet!"), a dot already drawn, or a drawing that ends on nothing are never
mistakes. After two misses the right dot glows and a ghost hand shows the way; a child who keeps tapping around gets
the line guided for them. Stars per picture: 3 / 2 / 1 for 0 / 1 / 2+ misses. Tap Tobi to hear the question again.
Nothing leaves the device. If nobody plays for about 2 minutes the game pauses.

Four chapters per session (one per time of day), four pictures each, then one Talk-time question (tap or say the
answer). Surprises: a plump pigeon flutters over the board, or a ladybug crawls along the top of the frame — tap it and
it opens its wings and flies a loop. The session ends with a parade of every picture the child drew along the street.

## Develop
```bash
cd projects/education-game/hedgehog-chalk-dots
python3 -m http.server -d game 8000        # then open http://localhost:8000
node tests/unit/run.js                     # mechanics unit tests (world, content, weather, bot)
node tests/unit/i18n_voice.test.js         # language + voice + input tests
node tests/unit/pictures.test.js           # picture outlines + chalk art
node tests/e2e/smoke.js                    # a round by real touch taps + a round by real finger drawings + bot sessions, iPhone/iPad
node tests/e2e/functional.js               # real touch: boot, layout, lang, gate, persist, pick, seq, drag, help, talk, pause, rotate, surprise, audio, bots
node tests/visual/screens.js               # integration screenshots → docs/reports/integration/
node tests/sim/hs_playtest.js --n 60       # high-speed headless playtest (child models)
```
URL switches: `?speed=8&bot=1&autostart=1&autorestart=1&seed=3&mute=1&debug=1&age=5&lang=vi&level=2&novoice=1&skill=0.6`
(never saved). `window.TC.debug` exposes the world, state and controls (`answer()`, `dotScreen(id)`, `penScreen()`,
`bugScreen()`, `pigeonScreen()`, `tobiScreen()` — all in CSS px, ready for a real touch).

Design contract: `docs/DESIGN.md`; tuned numbers: `docs/MECHANICS.md`; voice: `docs/VOICE.md`; art sheets: `docs/art/`.
