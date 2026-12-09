# Lala's Oasis Dig · Cáo Lala Đào Cát Ốc Đảo

A learning game for children aged 3–7 (default 4). Lala, a little fennec fox with huge ears and a straw sun hat, lives by
a palm oasis in the golden desert. Little treasures peek out of the sand dunes — the rim of a sand bucket, the corner of a
mosaic tile, the tip of a seashell, the ears of a plush camel. Lala asks "Find the RED bucket!": the child **taps that
dune once** and a friendly little **whirlwind** spins on it and blows the sand away (circling a finger on the dune makes it
spin faster). A right find rides up on a sparkling **water spring**, then floats onto Lala's **flying carpet** — and the
hole stays as a tiny **oasis pool with a palm sprout and flowers**, so the desert turns green round by round. After every
round the carpet waves and Lala does a real **fennec pounce**: a big leap and a head-first dive into the sand, tail
wiggling. Shapes ("Dig up the TRIANGLE tile!"), counting ("Dig up 3 shells!", counted aloud), big & small, desert animals
("Where is the CAMEL?"); letters, adding, taking away and odd/even for older children. The year turns from a blooming
spring desert to a hot summer (heat shimmer), a breezy autumn with ripe dates, and a starry winter night.

Made on 2026-11-30 with `/build-education-game random 4` (mechanic family *seek*: treasure dig; helper swapped from a
little bear to a fennec fox — bears don't live in the desert, and Nuka's Snow Dig was a bear digging a week ago). It
starts from the code of Nuka's Snow Dig (2026-11-23) but plays differently: one tap + a whirlwind instead of rubbing,
water springs and a flying carpet instead of the aurora, oasis pools that stay, a pounce instead of a belly slide, and
new art, sound and words throughout.

**Play:** https://phanlinh86.github.io/claude-learning/projects/education-game/fox-oasis-dig/game/

## On iPhone / iPad
1. Open the link in Safari and tap once (iOS only allows sound after the first tap).
2. Sound is loud by default and plays through the media volume; adjust it in settings or with − / + in the pause menu.
3. Optional: **Share → Add to Home Screen** for a full-screen icon.
4. Vietnamese voice: Settings → Accessibility → Spoken Content → Voices → Vietnamese → download "Linh".

## For parents
Hold ⚙ on the title screen for 2 seconds: age (3, 4, 5, 6, 7+), language, child's name, volume, sound effects, music,
Lala's voice, answering by talking. No losing, no timers. Digging the wrong dune is fine: the thing waves hello, Lala says
kindly what it is and what we are looking for. On the first question a ghost hand shows the tap. After two tries without
progress the right dune glows; a child who keeps tapping around gets the whirlwind guided for them. Tap Lala or the
speech bubble to hear the question again. Nothing leaves the device.

Four chapters per session (spring, summer, autumn, winter), four rounds each, then one Talk-time question (tap or say the
answer). Surprises: a chipmunk pops out of its burrow, or a little robin flies by (tap them!). The session ends with every
find dancing on the carpet.

## Develop
```bash
cd projects/education-game/fox-oasis-dig
python3 -m http.server -d game 8000        # then open http://localhost:8000
node tests/unit/run.js                     # mechanics unit tests (layout, content, world: whirlwind, fountain, pounce, weather, bot)
node tests/unit/i18n_voice.test.js         # language + voice + input tests
node tests/unit/dig_art.test.js            # canvas dig art (things, dunes, oasis, whirlwind, fountain, carpet, icons)
node tests/e2e/smoke.js                    # one real touch dig + bot sessions per age, iPhone/iPad
node tests/e2e/functional.js [group…]      # real touch: boot, gate, settings, digs, fountain, count, talk, pause, rotate, pounce
node tests/visual/screens.js               # screenshots → tests/out/visual/ (curated set in docs/reports/visual/)
node tests/sim/hs_parent.js --n 40         # high-speed headless playtest with child models (also hs_kids.js, hs_digger.js)
```
URL switches: `?speed=8&bot=1&autostart=1&autorestart=1&seed=3&mute=1&debug=1&age=5&lang=vi&level=2&novoice=1&skill=0.6`
(never saved). `window.KD.debug` exposes the world, state and controls (`moundScreen(id)`, `bunScreen()`, `answer()` …).

Design contract: `docs/DESIGN.md`; tuned numbers: `docs/MECHANICS.md`; voice: `docs/VOICE.md`; art sheets: `docs/art/`;
QA reports: `docs/reports/`.
