# Kiko's Star Camp · Cáo Kiko Nối Sao Trên Núi

A learning game for children aged 3–7 (default 4). Kiko, a baby fox in a sage knitted beanie, is camping high in the
mountains. Between two wooden poles beside her tent hangs her **star map** — a deep-indigo felt banner with a stitched
border. Glowing stars appear on it and Glim, Kiko's little firefly friend, sits on the first one. The child **connects
the stars**: tap the next star — or put a finger on Glim and draw to it — and Glim zooms across, leaving a glowing golden
star-thread with a soft twinkle. Star by star a shape appears, but nobody knows what it is until the last thread closes
it: Kiko gasps "What is it?… It's a canoe!" and the outline **blooms into a full-colour picture**, then comes alive — the
canoe sails off, the camper van beeps down the road, the lantern floats up, the campfire glows. Morning mist over the
peaks, a bright noon by the lake, a pink sunset and a starry night with a crackling campfire and glowing lanterns.

- **Counting / ABC chapters** number the stars 1 → 2 → 3 … (or A → B → C): "Start at one! Where is two?" — Kiko counts
  aloud as the threads grow; a number out of order wobbles kindly.
- **Choice chapters** show the next star with 1–3 look-alike decoys nearby: "Red! Find the red star!", "Find the BIG
  star!", "Who says hoo-hoo? Find the owl!", small letters, first letters, little sums, odd & even. The right star
  pulls the thread over and the decoys twinkle away; a faint future star just says "Not yet!".

Made on 2026-12-25 with `/build-education-game random 4` (mechanic family *trace*: connect the dots; theme mountain
camping; helper a baby fox; morning → night). Code base: a fork of `../hedgehog-chalk-dots/` (Tobi's Chalk Dots) with
a new world, art, pictures, motion, sound and voice.

**Play:** https://phanlinh86.github.io/claude-learning/projects/education-game/fox-mountain-stars/game/

## On iPhone / iPad
1. Open the link in Safari and tap once (iOS only allows sound after the first tap).
2. Sound is loud by default and plays through the media volume; adjust it in settings or with − / + in the pause menu.
3. Optional: **Share → Add to Home Screen** for a full-screen icon ("Kiko's Stars").
4. Vietnamese voice: Settings → Accessibility → Spoken Content → Voices → Vietnamese → download "Linh".

## For parents
Hold ⚙ on the title screen for 2 seconds: age (3, 4, 5, 6, 7+), language, child's name, volume, sound effects, music,
Kiko's voice, answering by talking. No losing, no timers. A wrong star only wobbles and Kiko says kind words naming what
was tapped and what to find; a future star ("Not yet!"), a star already joined, or a drawing that ends on nothing are never
mistakes. After two misses the right star glows and a ghost hand shows the way; a child who keeps tapping around gets
the line guided for them. Stars per picture: 3 / 2 / 1 for 0 / 1 / 2+ misses. Tap Kiko to hear the question again.
Nothing leaves the device. If nobody plays for about 2 minutes the game pauses.

Four chapters per session (one per time of day), four pictures each, then one Talk-time question (tap or say the
answer). Surprises: a squirrel scampers along the top of the star map — tap it for a somersault — or a sleepy owl glides in
and perches ("Hoo-hoo!"). The session ends with a parade of every picture the child made.

## Develop
```bash
cd projects/education-game/fox-mountain-stars
python3 -m http.server -d game 8000        # then open http://localhost:8000
node tests/unit/run.js                     # mechanics unit tests (world, content, weather, bot)
node tests/unit/i18n_voice.test.js         # language + voice + input tests
node tests/unit/pictures.test.js           # picture outlines + star art
node tests/e2e/smoke.js                    # a round by real touch taps + a round by real finger drawings + bot sessions, iPhone/iPad
node tests/e2e/functional.js               # real touch: boot, layout, lang, gate, persist, pick, seq, drag, help, talk, pause, rotate, surprise, audio, bots
node tests/visual/screens.js               # integration screenshots → docs/reports/integration/
node tests/sim/hs_playtest.js --n 60       # high-speed headless playtest (child models)
```
URL switches: `?speed=8&bot=1&autostart=1&autorestart=1&seed=3&mute=1&debug=1&age=5&lang=vi&level=2&novoice=1&skill=0.6`
(never saved). `window.KS.debug` exposes the world, state and controls (`answer()`, `dotScreen(id)`, `penScreen()`,
`bugScreen()`, `pigeonScreen()`, `kikoScreen()` — all in CSS px, ready for a real touch).

Design contract: `docs/DESIGN.md`; tuned numbers: `docs/MECHANICS.md`; voice: `docs/VOICE.md`; art sheets: `docs/art/`.
