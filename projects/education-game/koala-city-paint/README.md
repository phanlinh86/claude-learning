# Kiki Paints the City · Koala Kiki Tô Màu Thành Phố

A learning game for children aged 3–7 (default 4). Kiki, a little grey koala in a cream painter's cap, sets up her
easel on a busy city sidewalk. The city has lost its colours: grey line drawings of a bus, a car, a fire truck, an
ice-cream cart, a shop, a house, a hot-air balloon, a kite, a tram… arrive one after another, and the child **taps to
paint** — a paint blob flies off Kiki's brush in an arc, splats where the finger tapped and the colour spreads inside
the lines. Colours are learnt by **paint-by-dot**: every part shows a big paint dot, Kiki says "Red paint! Find the red
dot!" and the child finds the matching part. Shapes ("Paint the TRIANGLE window!"), counting ("Paint 3 balloons!",
counted aloud), big & small, and city animals found by their sound ("Who says meow? Paint the cat!"); letters, adding,
taking away and odd/even for older children. A finished picture **comes alive**: the bus beeps and drives off, the
balloon floats up, the cat hops away, the shop's windows light up. Above the rooftops the day goes on: morning, noon,
a pink sunset and a starry night with glowing street lamps.

Made on 2026-11-29 with `/build-education-game random 4` (mechanic family *trace*: tap-to-paint a line drawing).
Code base: a fork of `../turtle-sea-paint/` (Nini's Sea Painting) with a new world, art and voice.

**Play:** https://phanlinh86.github.io/claude-learning/projects/education-game/koala-city-paint/game/

## On iPhone / iPad
1. Open the link in Safari and tap once (iOS only allows sound after the first tap).
2. Sound is loud by default and plays through the media volume; adjust it in settings or with − / + in the pause menu.
3. Optional: **Share → Add to Home Screen** for a full-screen icon.
4. Vietnamese voice: Settings → Accessibility → Spoken Content → Voices → Vietnamese → download "Linh".

## For parents
Hold ⚙ on the title screen for 2 seconds: age (3, 4, 5, 6, 7+), language, child's name, volume, sound effects, music,
Kiki's voice, answering by talking. No losing, no timers. A wrong dot or a wrong part only wobbles and Kiki says kind
words; tapping a part without a dot or one already painted is never a mistake. After two misses the right part glows
and a ghost hand shows the way; a child who keeps tapping around gets the brush guided for them. Every ask keeps at
least one spare choice, so stars reflect what the child knows. Tap Kiki to hear the question again. Nothing leaves the
device. If nobody plays for about 2 minutes the game pauses.

Four chapters per session (one per time of day), four pictures each, then one Talk-time question (tap or say the
answer). Surprises: a plump pigeon flutters past, or a flower pot on the sidewalk pops a flower (tap them!). The
session ends with a gallery of every picture the child painted.

## Develop
```bash
cd projects/education-game/koala-city-paint
python3 -m http.server -d game 8000        # then open http://localhost:8000
node tests/unit/run.js                     # mechanics unit tests (world, content, weather, bot)
node tests/unit/i18n_voice.test.js         # language + voice + input tests
node tests/unit/pictures.test.js           # line drawings + paint art
node tests/e2e/smoke.js                    # one real touch tap (paint-by-dot) + bot sessions per age, iPhone/iPad
node tests/e2e/functional.js               # real touch: boot, gate, persist, paint, mistakes, blob, count, talk, pause, rotate, audio, surprises, bots
node tests/visual/screens.js               # screenshots of every screen × 4 viewports × EN/VI
node tests/sim/hs_kiki.js                  # high-speed headless playtest (child models, choice metrics)
```
URL switches: `?speed=8&bot=1&autostart=1&autorestart=1&seed=3&mute=1&debug=1&age=5&lang=vi&level=2&novoice=1&skill=0.6`
(never saved). `window.KC.debug` exposes the world, state and controls (`partScreen(id)`, `shellScreen(color)`, `answer()` …).

Design contract: `docs/DESIGN.md`; tuned numbers: `docs/MECHANICS.md`; voice: `docs/VOICE.md`; art sheets: `docs/art/`.
