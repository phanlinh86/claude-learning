# Kai's Pirate Island Hide & Seek · Rồng Kai Trốn Tìm Trên Đảo Hải Tặc

A learning game for children aged 3–7 (default 4). Kai, a tiny seafoam-green dragon in a little cocoa pirate hat, plays
hide-and-seek with the island friends on a pirate beach. Kai covers his eyes with his claws and counts "One… two…
three!" while the friends scamper behind barrels, palm-fern clumps, giant conch shells, mossy rocks, an upside-down
rowboat, cargo crates, a bamboo hut and a sandcastle. A clue always peeks out: a pirate hat, a pennant on a driftwood
stick, a plank sign with starfish, a pair of ears. Kai asks "Where is the friend in the RED pirate hat?" and the child
taps a hiding place: the barrel tips, the shell rolls back, the boat lifts like a lid, the hut door swings — and boo! a
friend pops up. The right friend hops to the driftwood bench and the treasure chest bursts with gold coins and gems; a
wrong one giggles, says what it has, and ducks back down. The weather changes every chapter — sunny, breezy with racing
clouds, a warm rain shower with lit lanterns, and a rainbow over the sea — and the session ends with a rainbow beach party.

Made on 2026-12-30 with `/build-education-game random 4` (forked from `../duckling-candy-hide-seek/`). Mechanic family
*seek*: tap a hiding place to peek and read a partial clue — a different gesture and reward from yesterday's
connect-the-dots game.

**Play:** https://phanlinh86.github.io/claude-learning/projects/education-game/dragon-pirate-hide-seek/game/

## On iPhone / iPad
1. Open the link in Safari and tap once (iOS only allows sound after the first tap).
2. Sound is loud by default and plays through the media volume; adjust it in settings or with − / + in the pause menu.
3. Optional: **Share → Add to Home Screen** for a full-screen icon.
4. Vietnamese voice: Settings → Accessibility → Spoken Content → Voices → Vietnamese → download "Linh".

## For parents
Hold ⚙ on the title screen for 2 seconds: age (3, 4, 5, 6, 7+), language, child's name, volume, sound effects, music,
Kai's voice, answering by talking. No losing, no timers. After two misses the right hiding place glows. Nothing leaves
the device. If nobody taps for about two minutes the game pauses itself.

Topics (four per session, one per weather, rotating): colours (pirate hats), shapes (pennants), counting (plank signs
with starfish; a count-up round finds 1, 2, 3…), animals by their ears and sounds ("Who says ooh-ooh aah-aah?"), big &
small (age 3); capital letters on gold coins (5); small letters, first letters, adding (6); taking away, odd & even (7+).
Friends: cat, dog, pig, mouse, frog, monkey, parrot, goat. Surprises: two friends swap places, or a little crab pops
out of the sand ("Snip snap!").

## Develop
```bash
cd projects/education-game/dragon-pirate-hide-seek
python3 -m http.server -d game 8000        # then open http://localhost:8000
node tests/unit/run.js                     # mechanics unit tests
node tests/unit/i18n_voice.test.js         # language + voice tests (incl. the ban-list scan)
node tests/e2e/smoke.js                    # one real touch tap + bot sessions on iPhone/iPad viewports
node tests/e2e/functional.js [groups]      # real touch, gate, settings, volume, peeks, rotation, rain, rainbow, treasure (~10 min)
node tests/visual/pk_capture.js            # screenshots into tests/visual/out
node tests/sim/hs_rules.js --n 40          # headless playtests + rule checks (child models); see tests/sim/
```
Art generators: `tools/art_kai.py` (Kai, crab, icon), `tools/art_spots.py` (8 hiding places + `spots.json`),
`tools/art_animals.py` (8 friends), `tools/art_env.js` (island layers × 4 weathers, chest, ship, lanterns, rainbow,
particles); `node tools/render_icons.js` renders the home-screen PNGs.

URL switches: `?speed=8&bot=1&autostart=1&autorestart=1&seed=3&mute=1&debug=1&age=5&lang=vi&level=2&novoice=1&skill=0.6`
(never saved). `window.PK.debug` exposes the world, state and controls.
