# Bibi's Rain Trails · Vịt Bibi Dẫn Nước Tưới Vườn

A learning game for children aged 3–7 (default 4). Bibi, a fluffy little duckling in a teal rain hat and rain boots, looks
after a garden on a rainy day. Glowing paths of raindrops shine on the garden's sandy bed. "Red! Trace the red path to the
red flower!" — the child puts a finger on the big raindrop and slides along the path: **rainwater runs along right under the
finger**, sprouts pop up beside it, and when the water reaches the end the bud opens into a big flower. **The trace is the
choice**: two to four paths are on the bed at once, and the child picks one by tracing it. Shapes become little ponds,
traced numerals grow that many flowers (counted aloud), and garden animals hop for joy when the water reaches them ("Who
says ribbit?"). Letters, first letters, adding, taking away and odd / even for older children. Every finished trail plants
a flower in Bibi's flower box, and every bed ends with a puddle SPLASH. Morning drizzle, a noon rain shower, a sunset
rainbow and a starry night with fireflies.

Made on 2026-12-11 with `/build-education-game random 4` (mechanic family *trace*; the roll's panda helper was swapped for
a duckling, see `REQUIREMENT.md`).

**Play:** https://phanlinh86.github.io/claude-learning/projects/education-game/duckling-rain-trails/game/

## On iPhone / iPad
1. Open the link in Safari and tap once (iOS only allows sound after the first tap).
2. Sound is loud by default and plays through the media volume; adjust it in settings or with − / + in the pause menu.
3. Optional: **Share → Add to Home Screen** for a full-screen icon.
4. Vietnamese voice: Settings → Accessibility → Spoken Content → Voices → Vietnamese → download "Linh".

## For parents
Hold ⚙ on the title screen for 2 seconds: age (3, 4, 5, 6, 7+), language, child's name, volume, sound effects, music,
Bibi's voice, answering by talking. No losing, no timers. Going off the path only stops the water ("Follow the
raindrops!"), lifting the finger keeps the progress. Tapping a path's big raindrop only names it ("That's the blue
path!"). Sliding along a wrong path makes it wiggle and Bibi kindly says what it was; after two misses the right path
glows and a ghost hand shows the way, and a child who keeps struggling gets "magic rain" (the path fills wherever the
finger moves). Stars per bed: 3 / 2 / 1 for 0 / 1 / 2+ wrong paths. Tap Bibi or the speech bubble to hear the question
again. Nothing leaves the device. If nobody plays for about 2 minutes the game pauses.

Four chapters per session (one per time of day, topics rotating between sessions), up to four beds of two asks each (a
3–4-year-old usually plays three — the chapter wraps up after about 75 s), then one Talk-time question (tap a picture or say
the answer). Surprises: a butterfly flutters over the garden (tap: a sparkly loop) or a mole peeks out of a molehill (tap:
it pops up and giggles). The session ends with a meadow of every flower the child planted.

## Develop
```bash
cd projects/education-game/duckling-rain-trails
python3 -m http.server -d game 8000        # then open http://localhost:8000
node tests/unit/run.js                     # mechanics: trace paths, content, layout, world, bot (30 tests)
node tests/unit/i18n_voice.test.js         # language + voice + input tests
node tests/unit/garden_art.test.js         # garden art module
node tests/unit/weather.test.js            # rainy weather
node tests/e2e/smoke.js                    # real wrong slide + real finger drag, bot sessions on 3 devices
node tests/e2e/functional.js [group …]     # real touch on iPhone / iPad (≈ 7 min, 21 groups)
node tests/visual/screens.js               # screenshots (4 devices × en / vi, dpr 1 JPEG) → docs/reports/visual/ (ignored)
node tests/sim/hs_playtest.js --n 20       # high-speed headless playtest (docs/reports/playtest.md)
node tools/render_icons.js                 # icon.svg → game/assets/icons/*.png
```
URL switches: `?speed=8&bot=1&autostart=1&autorestart=1&seed=3&mute=1&debug=1&age=5&lang=vi&level=2&novoice=1&skill=0.6`
(never saved). `window.RT.debug` exposes the world, state and controls (`tracePoints(id)`, `headScreen(id)`, `answer()`,
`bibiScreen()`, `butterflyScreen()`, `moleScreen()`, `setSpeed`, `setBot`, `gotoLevel`, `audio().gains()` …).

## Files
| path | what |
|---|---|
| `game/index.html`, `game/css/style.css`, `game/manifest.webmanifest` | the page, screens (title, settings, HUD, bubble, pause, Talk, done), PWA manifest |
| `game/js/rng.js trace.js content.js world.js weather.js bot.js` | mechanics: paths + tracking, beds per topic, the headless world, rainy times of day, autoplay |
| `game/js/i18n.js voice.js input.js` | EN / VI lines, speech + mic, the one-finger tap + trace input layer |
| `game/js/garden_art.js` | garden bed, raindrop guides, water, sprouts, flowers / buds, ponds, garden animals, flower box, Talk icons, ghost hand |
| `game/js/assets.js render.js ui.js audio.js storage.js main.js` | integration: SVG loading, the canvas renderer, DOM UI, synthesized sound, settings, the loop + event → voice |
| `game/assets/default/` | SVG art: Bibi frames, butterfly, mole + molehill, garden env per time of day, particles, icon |
| `tools/` | art generators (`art_bibi.py`, `art_env.js`), preview sheets (`bibi_sheet.js`, `env_scenes.js`, `garden_sheet.js`), `render_icons.js` |
| `tests/unit`, `tests/e2e`, `tests/sim`, `tests/visual` | unit, Playwright touch tests, headless playtests, screenshots |

Design contract: `docs/DESIGN.md`; tuned numbers + events: `docs/MECHANICS.md`; voice table: `docs/VOICE.md`; art: `docs/art/`;
QA + playtest reports: `docs/reports/`.
