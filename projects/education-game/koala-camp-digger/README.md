# Lala's Little Digger · Máy Xúc Nhỏ Của Koala Lala

A learning game for children aged 3–7 (default 4). Lala, a baby koala in a teal camp bandana, is camping by a mountain
lake with her **little wooden toy digger**. Treasures peek out of the sand piles on the beach — the rim of a camping mug,
the corner of a scout badge, the tip of a pinecone, the ears of a plush deer. Lala asks "Find the RED mug!": the child
**taps that pile** and the digger **drives over** (its wheels roll, it bounces on its springs), parks beside it and
**digs with its arm** — scoop, curl, swing, and a clod of sand flies off in an arc. Tap again to dig faster. A right find
is **lifted high in the bucket — "Ta-da!"** — and floats up to hang on the **camp bunting** between two pines, and a
**little pine sapling with mushrooms** grows in the hole, so the beach turns into a tiny forest. After every round Lala
**hops onto the digger's roof**, it does a **wheelie and honks "beep beep!"**, and she hops back. Shapes ("Dig up the
TRIANGLE badge!"), counting ("Dig up 3 pinecones!", counted aloud), big & small, forest animals ("Where is the DEER?");
letters, adding, taking away and odd/even for older children. The day turns from a misty morning to a bright noon, an
orange sunset by the campfire and a starry night with fireflies.

Made on 2026-12-09 with `/build-education-game random 4` (mechanic family *seek*: treasure dig; theme mountain camping;
helper a koala; no swap). It starts from the code of Sasa's Oasis Dig (2026-11-30) but plays differently: a toy digger
that drives and digs instead of a whirlwind, a bucket lift and bunting instead of a water spring and flying carpet, pine
saplings instead of oasis pools, a wheelie ride instead of a pounce, and new art, sound and words throughout.

**Play:** https://phanlinh86.github.io/claude-learning/projects/education-game/koala-camp-digger/game/

## On iPhone / iPad
1. Open the link in Safari and tap once (iOS only allows sound after the first tap).
2. Sound is loud by default and plays through the media volume; adjust it in settings or with − / + in the pause menu.
3. Optional: **Share → Add to Home Screen** for a full-screen icon.
4. Vietnamese voice: Settings → Accessibility → Spoken Content → Voices → Vietnamese → download "Linh".

## For parents
Hold ⚙ on the title screen for 2 seconds: age (3, 4, 5, 6, 7+), language, child's name, volume, sound effects, music,
Lala's voice, answering by talking. No losing, no timers. Digging the wrong pile is fine: the thing waves hello, Lala says
kindly what it is and what we are looking for. On the first question a ghost hand shows the tap. After two tries without
progress the right pile glows. Tapping the digger just makes it honk. Tap Lala or the speech bubble to hear the question
again. Nothing leaves the device.

Four chapters per session (morning, noon, sunset, night), four rounds each, then one Talk-time question (tap or say the
answer). Surprises: a chipmunk pops out of its burrow, or a little robin flies by (tap them!). The session ends with
every find dancing, confetti.

## Develop
```bash
cd projects/education-game/koala-camp-digger
python3 -m http.server -d game 8000        # then open http://localhost:8000
node tests/unit/run.js                     # mechanics unit tests (layout, content, world: digger drive/dig/lift, ride party, weather, bot)
node tests/unit/i18n_voice.test.js         # language + voice + input tests
node tests/unit/dig_art.test.js            # canvas dig art (things, mounds, sapling, digger, bunting, icons)
node tests/e2e/smoke.js                    # one real touch dig + bot sessions per age, iPhone/iPad
node tests/e2e/functional.js [group…]      # real touch: boot, gate, settings, digger, lift, count, party, talk, pause, rotate
node tests/visual/screens.js               # screenshots → tests/out/visual/ (curated set in docs/reports/visual/)
node tests/sim/hs_parent.js --n 40         # high-speed headless playtest with child models (also hs_kids.js, hs_digger.js)
```
URL switches: `?speed=8&bot=1&autostart=1&autorestart=1&seed=3&mute=1&debug=1&age=5&lang=vi&level=2&novoice=1&skill=0.6`
(never saved). `window.KD.debug` exposes the world, state and controls (`moundScreen(id)`, `bunScreen()`, `diggerScreen()`, `answer()` …).

Design contract: `docs/DESIGN.md`; tuned numbers: `docs/MECHANICS.md`; voice: `docs/VOICE.md`; art sheets: `docs/art/`;
QA reports: `docs/reports/`.
