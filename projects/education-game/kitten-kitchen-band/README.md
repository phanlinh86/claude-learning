# Miu's Kitchen Band · Ban Nhạc Nhà Bếp Của Mèo Miu

A music learning game for children aged 3–7 (default 4). Miu, a little grey kitten baker in a chef's hat, leads a band in
her bakery kitchen. Enamel pots stand on little wall shelves above the counter. Miu asks "Bong the RED pot!": the child taps
it — **BONG**, the pot squashes, hops off its pot holder and lands again, the lid jumps and clatters, the shelf springs and a
puff of flour spreads, and a music note flies up and **lights a cookie fairy light**. Counting is a rhythm: "Beat the big
pot three times!" — bong, bong, bong, each beat lighting a chocolate chip on the recipe card and counted aloud. Farm friends
peek over their pots and sing: "Who says moo? Tap the cow!" (cow, duck, pig, frog, sheep, hen, mouse). When the round's
notes are in, the child plays the kitchen song: every pot bounces in a wave and Miu bangs the copper frying pan. Outside the
arched windows the weather changes each chapter: sunny → breezy (the tree sways, leaves blow in, the lights swing) → rain on
the window (cosy lamps on) → a rainbow (soap bubbles float up from the sink).

Made on 2026-12-12 with `/build-education-game random 4` (mechanic family *music*; forked from Lumi's Ice Band with the
bakery backdrop of Pudi's Peekaboo Bakery — see `REQUIREMENT.md` for the roll and the one swap: penguin → kitten).

**Play:** https://phanlinh86.github.io/claude-learning/projects/education-game/kitten-kitchen-band/game/

## Ages and topics (4 chapters per session, easiest first; chapter 1–4 = sunny, breezy, rain, rainbow)
| age | chapters |
|---|---|
| 3 | colours (2 pots) · shapes (2) · big & small pot · animals (2 singers) |
| 4 (default) | colours (3) · shapes (3) · counting 1–5 (beat the big pot N times) · animals (3, by their sound) |
| 5 | shapes with mixed colours (4) · counting 1–10 (pots with dots) · capital letters · animals (4) |
| 6 | capital ↔ small letters · first letter of an animal's name · adding within 10 · counting to 12 |
| 7+ | adding within 20 · taking away within 10 · first letter · odd & even |

## How to play
- Listen to Miu (or read the bubble) and **tap** the asked pot. A swipe works too: the first pot the finger reaches is the
  answer, other pots the swipe brushes only tink softly (never a mistake).
- Right → the note flies up and lights a cookie light. Another pot → a soft "tonk" wobble and Miu kindly says what it was and
  what we're looking for. After two tries the right pot glows and a ghost hand taps it. No losing, no timers.
- Counting: beat the big pot as many times as the recipe card shows. Stopping halfway → "Two! One more!".
- Song: tap or swipe the pots (it plays by itself after a few seconds) — the pots bounce in a wave and the frying pan goes BONG.
- After each chapter: **Talk time** — one question with 2–3 picture answers (tap, or say the answer if the mic is on).
- Surprises: a fluffy chick hopping along the counter (tap: it flaps and cheeps), a robin on the light cord (tap: it sings
  your last note), soap bubbles in the rainbow chapter (tap: pop!).

## On iPhone / iPad
1. Open the link in Safari and tap once (iOS only allows sound after the first tap).
2. Sound is loud by default and plays through the media volume; adjust it in settings or with − / + in the pause menu.
3. Optional: **Share → Add to Home Screen** for a full-screen icon.
4. Vietnamese voice: Settings → Accessibility → Spoken Content → Voices → Vietnamese → download "Linh".

## For parents
Hold ⚙ on the title screen for 2 seconds: age (3, 4, 5, 6, 7+), language (English / Tiếng Việt), child's name, volume,
sound effects, music, Miu's voice, answering by talking. Nothing leaves the device; all art is original and all sound is
synthesized. If nobody plays for about 2 minutes the game pauses.

## Develop
```bash
cd projects/education-game/kitten-kitchen-band
python3 -m http.server -d game 8000        # then open http://localhost:8000
node tests/unit/run.js                     # mechanics: layout, content, drum world (bounce, beat mode, judging, song), weather, bot
node tests/unit/i18n_voice.test.js         # language + voice + input layer
node tests/unit/drum_art.test.js           # canvas drum art (pots, shelves, cookie lights, frying pan, recipe card, farm animals, bubbles)
node tests/e2e/smoke.js                    # REAL touch taps (right + wrong) + a real song swipe + fast bot sessions, iPhone
node tests/e2e/functional.js               # full functional QA on 4 devices (≈ 15 min)
node tests/visual/screens.js               # visual QA screenshots (tests/out/visual)
node tools/check_kitchen.js                # shelves/pots between the counter and the light cord, sun in a pane (all viewports)
node tests/sim/hs_playtest.js --n 60       # high-speed headless playtest (child models)
```
URL switches: `?speed=8&bot=1&autostart=1&autorestart=1&seed=3&mute=1&debug=1&age=5&lang=vi&level=2&novoice=1&skill=0.6`
(never saved). `window.KB.debug` exposes the world, state, the event log and controls (`drumScreen(id)`, `stageScreen()`,
`cymbalScreen()`, `cardScreen()`, `bandScreen()`, `miuScreen()`, `lambScreen()` (chick), `birdScreen()` (robin), `fireflyScreen()`,
`answer()`, `toScreen(x, y)` …).

Design contract: `docs/DESIGN.md`; tuned numbers + render contract: `docs/MECHANICS.md`; voice + input: `docs/VOICE.md`;
QA reports: `docs/reports/`; art sheets: `docs/art/`.
