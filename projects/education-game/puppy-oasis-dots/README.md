# Coco's Oasis Dots · Cún Coco Nối Chấm Ốc Đảo

A learning game for children aged 3–7 (default 4). Coco, a little cocoa-and-cream puppy in a wide straw sun hat, lives at
a palm-shaded oasis in the golden desert. By the pool stands her **tile wall** — deep-teal glazed tiles in a carved
sandstone arch. Shiny pebble dots appear on it and Zip, Coco's little turquoise dragonfly friend, hovers on the first one.
The child **connects the pebbles**: tap the next pebble — or put a finger on Zip and draw to it — and Zip darts across,
leaving a shimmering **stream of oasis water** with a soft "plip". Pebble by pebble a shape appears; when the last stream
closes it Coco gasps "What is it?… It's a palm tree!" and the outline **blooms into a full-colour picture**, then comes
alive — the jeep beeps across the dunes, the kite and the flying carpet fly off, the boat sails, the lantern floats up,
the well splashes. Spring flowers, a bright summer, a breezy autumn date harvest and a cool, starry desert winter.

- **Counting / ABC chapters** number the pebbles 1 → 2 → 3 … (or A → B → C): "Start at one! Where is two?" — Coco counts
  aloud as the streams flow; a number out of order wobbles kindly.
- **Choice chapters** show the next pebble with 1–3 look-alike decoys: "Red! Find the red pebble!", "Find the BIG
  pebble!", "Who has a hump? Find the camel!", small letters, first letters, little sums, odd & even.

Made on 2026-12-29 with `/build-education-game random 4` (mechanic family *trace*: connect the dots; theme desert oasis;
helper a puppy; spring → winter). Code base: a fork of `../fox-mountain-stars/` (Kiko's Star Camp) with a new world,
art, pictures, animals, motion (a darting dragonfly, a hopping jerboa), sound and voice.

**Play:** https://phanlinh86.github.io/claude-learning/projects/education-game/puppy-oasis-dots/game/

## On iPhone / iPad
1. Open the link in Safari and tap once (iOS only allows sound after the first tap).
2. Sound is loud by default and plays through the media volume; adjust it in settings or with − / + in the pause menu.
3. Optional: **Share → Add to Home Screen** for a full-screen icon ("Coco's Dots").
4. Vietnamese voice: Settings → Accessibility → Spoken Content → Voices → Vietnamese → download "Linh".

## For parents
Hold ⚙ on the title screen for 2 seconds: age (3, 4, 5, 6, 7+), language, child's name, volume, sound effects, music,
Coco's voice, answering by talking. No losing, no timers. A wrong pebble only wobbles and Coco says kind words naming what
was tapped and what to find; a future pebble ("Not yet!"), a pebble already joined, or a drawing that ends on nothing are never
mistakes. After two misses the right pebble glows and a ghost hand shows the way; a child who keeps tapping around gets
the line guided for them. Stars per picture: 3 / 2 / 1 for 0 / 1 / 2+ misses. Tap Coco to hear the question again.
Nothing leaves the device. If nobody plays for about 2 minutes the game pauses.

Four chapters per session (one per season), four pictures each, then one Talk-time question (tap or say the
answer). Surprises: a jerboa hops along the top of the tile wall — tap it for a boing somersault — or a hoopoe glides in
and perches ("Hoop-hoop!"). The session ends with a parade of every picture the child made.

## Develop
```bash
cd projects/education-game/puppy-oasis-dots
python3 -m http.server -d game 8000        # then open http://localhost:8000
node tests/unit/run.js                     # mechanics unit tests (world, content, weather, bot)
node tests/unit/i18n_voice.test.js         # language + voice + input tests
node tests/unit/pictures.test.js           # picture outlines + pebble / stream art
node tests/e2e/smoke.js                    # a round by real touch taps + a round by real finger drawings + bot sessions, iPhone/iPad
node tests/e2e/functional.js               # real touch: boot, layout, lang, gate, persist, pick, seq, drag, help, talk, pause, rotate, surprise, audio, bots
node tests/visual/screens.js               # integration screenshots → docs/reports/integration/
node tests/sim/hs_playtest.js --n 60       # high-speed headless playtest (child models)
```
URL switches: `?speed=8&bot=1&autostart=1&autorestart=1&seed=3&mute=1&debug=1&age=5&lang=vi&level=2&novoice=1&skill=0.6`
(never saved). `window.OD.debug` exposes the world, state and controls (`answer()`, `dotScreen(id)`, `penScreen()`,
`bugScreen()`, `pigeonScreen()`, `cocoScreen()` — all in CSS px, ready for a real touch).

Design contract: `docs/DESIGN.md`; tuned numbers: `docs/MECHANICS.md`; voice: `docs/VOICE.md`; art sheets: `docs/art/`.
