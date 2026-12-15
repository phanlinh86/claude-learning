# Bon's Treasure Trails · Rồng Bon Vẽ Đường Kho Báu

A learning game for children aged 3–7 (default 4). Bon, a round little sea-foam dragon in a polka-dot pirate bandana,
lives in a cave on Dragon Rock cove. A big treasure map lies on the beach with glowing dashed routes drawn on it.
"Red! Trace the red route to the red flag!" — the child puts a finger on the big gold star and slides along the route:
**Bon takes off from his rock, flies right above the finger and breathes a trail of golden sparkles onto the map**,
twinkles pop up beside it, and when the trail reaches the end a little red pirate flag shoots up and waves. **The trace is
the choice**: two to four routes are on the map at once. Shapes fill with lagoon water into little islands (a tiny palm
pops up), traced numerals grow that many gold coins (counted aloud), and island animals jump for joy ("Who has eight
arms?"). Letters, first letters, adding, taking away and odd / even for older children. Every finished route lights a
lantern on the pier rope, and every map ends with Bon's loop-the-loop and a sparkle firework over the sea. Sunny, breezy,
a warm rain shower, and a rainbow.

Made on 2026-12-15 with `/build-education-game random 4` (mechanic family *trace*, pirate island, a tiny dragon; see
`REQUIREMENT.md`). Code base: a fork of `../duckling-rain-trails/` (trace engine) with new art, a new flying helper,
new environment, voice and sound.

**Play:** https://phanlinh86.github.io/claude-learning/projects/education-game/dragon-island-trails/game/

## On iPhone / iPad
1. Open the link in Safari and tap once (iOS only allows sound after the first tap).
2. Sound is loud by default and plays through the media volume; adjust it in settings or with − / + in the pause menu.
3. Optional: **Share → Add to Home Screen** for a full-screen icon.
4. Vietnamese voice: Settings → Accessibility → Spoken Content → Voices → Vietnamese → download "Linh".

## For parents
Hold ⚙ on the title screen for 2 seconds: age (3, 4, 5, 6, 7+), language, child's name, volume, sound effects, music,
Bon's voice, answering by talking. No losing, no timers. Going off the route only pauses the trail ("Follow the
dashes!"); lifting the finger keeps the progress (Bon hovers and waits). Tapping a route's gold star only names it.
Sliding along a wrong route makes it wiggle and Bon kindly says what it was; after two misses the right route glows and a
ghost hand shows the way, and a child who keeps struggling gets "magic breath" (the route fills wherever the finger moves).
Stars per map: 3 / 2 / 1 for 0 / 1 / 2+ wrong routes. Tap Bon or the speech bubble to hear the question again. Nothing
leaves the device. If nobody plays for about 2 minutes the game pauses.

Four chapters per session (one per weather), up to four maps of two asks each (a slow chapter wraps up after about 80 s),
then one Talk-time question (tap a picture or say the answer). Surprises: a seagull glides over the cove (tap: a loop and
a squawk) or a crab peeks out of a sand hole (tap: it waves its claws and clicks). The session ends with every lantern the
child lit.

## Develop
```bash
cd projects/education-game/dragon-island-trails
python3 -m http.server -d game 8000        # then open http://localhost:8000
node tests/unit/run.js                     # mechanics: trace paths, content, layout, world + Bon's flight, bot
node tests/unit/i18n_voice.test.js         # language + voice + input tests
node tests/unit/map_art.test.js            # treasure-map art module
node tests/unit/weather.test.js            # cove weather
node tests/e2e/smoke.js                    # real wrong slide + real finger drag, bot sessions on 3 devices
node tests/e2e/functional.js [group …]     # real touch on iPhone / iPad (≈ 11 min)
node tests/visual/screens.js               # screenshots → docs/reports/visual/ (ignored)
node tests/sim/hs_playtest.js --n 20       # high-speed headless playtest (docs/reports/playtest.md)
node tools/render_icons.js                 # icon.svg → game/assets/icons/*.png
```
URL switches: `?speed=8&bot=1&autostart=1&autorestart=1&seed=3&mute=1&debug=1&age=5&lang=vi&level=2&novoice=1&skill=0.6`
(never saved). `window.DT.debug` exposes the world, state and controls.

## Files
| path | what |
|---|---|
| `game/index.html`, `game/css/style.css`, `game/manifest.webmanifest` | the page, screens (title, settings, HUD, bubble, pause, Talk, done), PWA manifest |
| `game/js/rng.js trace.js content.js world.js weather.js bot.js` | mechanics: paths + tracking, maps per topic, the headless world with Bon's flight, cove weather, autoplay |
| `game/js/i18n.js voice.js input.js` | EN / VI lines, speech + mic, the one-finger tap + trace input layer |
| `game/js/map_art.js` | treasure map, dashed routes, sparkle trail, twinkles, coins, flags, shape islands, island animals, lantern rope, Talk icons, ghost hand |
| `game/js/assets.js render.js ui.js audio.js storage.js main.js` | integration: SVG loading, the canvas renderer, DOM UI, synthesized sound, settings, the loop + event → voice |
| `game/assets/default/` | SVG art: Bon frames (standing + flying), seagull, crab + sand hole, cove env per weather, particles, icon |
| `tools/` | art generators (`art_bon.py`, `art_env.js`), preview sheets (`env_scenes.js`, `map_sheet.js`), `render_icons.js` |
| `tests/unit`, `tests/e2e`, `tests/sim`, `tests/visual` | unit, Playwright touch tests, headless playtests, screenshots |

Design contract: `docs/DESIGN.md`; tuned numbers + events: `docs/MECHANICS.md`; voice table: `docs/VOICE.md`; art: `docs/art/`;
QA + playtest reports: `docs/reports/`.
