# Kem's Candy Hide & Seek · Vịt Kem Trốn Tìm Ở Làng Kẹo

A learning game for children aged 3–7 (default 4). Kem, a little cream-white duckling in a teal knitted scarf, plays
hide-and-seek with the animal friends in a candy village. Kem covers her eyes with her wings and counts "One… two…
three!" while the friends scamper behind giant gumdrops, cupcakes, cake slices, marshmallow stacks, chocolate walls,
cookie fences, gingerbread huts and cotton-candy trees. A clue always peeks out: a party hat, a flag on a candy-cane
stick, a cookie sign with stars, a pair of ears. Kem asks "Where is the friend in the RED party hat?" and the child taps
a hiding place: the gumdrop squishes, the cupcake top lifts like a lid, the hut door swings — and boo! a friend pops up.
The right friend hops to the gingerbread bench and the fountain bursts rainbow sprinkles; a wrong one giggles, says what
it has, and ducks back down. The village goes from a misty pink morning to noon, a cotton-candy sunset and a starry
night with glowing lollipop lamps, and the session ends with a starry-night candy party.

Made on 2026-12-23 with `/build-education-game random 4` (forked from `../duckling-candy-hide-seek/`). Mechanic family
*seek*: tap a hiding place to peek and read a partial clue — a different gesture and reward from yesterday's rocket flights.

**Play:** https://phanlinh86.github.io/claude-learning/projects/education-game/duckling-candy-hide-seek/game/

## On iPhone / iPad
1. Open the link in Safari and tap once (iOS only allows sound after the first tap).
2. Sound is loud by default and plays through the media volume; adjust it in settings or with − / + in the pause menu.
3. Optional: **Share → Add to Home Screen** for a full-screen icon.
4. Vietnamese voice: Settings → Accessibility → Spoken Content → Voices → Vietnamese → download "Linh".

## For parents
Hold ⚙ on the title screen for 2 seconds: age (3, 4, 5, 6, 7+), language, child's name, volume, sound effects, music,
Kem's voice, answering by talking. No losing, no timers. After two misses the right hiding place glows. Nothing leaves
the device. If nobody taps for about two minutes the game pauses itself.

Topics (four per session, one per time of day, rotating): colours (party hats), shapes (flags), counting (cookie signs with stars; a
count-up round finds 1, 2, 3…), animals by their ears and sounds ("Who says moo?"), big & small (age 3); capital letters
(5); small letters, first letters, adding (6); taking away, odd & even (7+).

## Develop
```bash
cd projects/education-game/duckling-candy-hide-seek
python3 -m http.server -d game 8000        # then open http://localhost:8000
node tests/unit/run.js                     # mechanics unit tests
node tests/unit/i18n_voice.test.js         # language + voice tests
node tests/e2e/smoke.js                    # one real touch tap + bot sessions on iPhone/iPad viewports
node tests/e2e/functional.js [groups]      # real touch, gate, settings, volume, peeks, rotation, talk time (~9 min)
node tests/visual/kh_capture.js            # screenshots into tests/out/visual
node tests/sim/playtest.js                 # headless playtests; tests/sim/hs_playtest.js for child models
```
URL switches: `?speed=8&bot=1&autostart=1&autorestart=1&seed=3&mute=1&debug=1&age=5&lang=vi&level=2&novoice=1&skill=0.6`
(never saved). `window.KH.debug` exposes the world, state and controls.

Reports from the test team are in `docs/reports/`.
