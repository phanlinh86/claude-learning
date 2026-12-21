# Mumu's Cloud Puzzle · Gấu Trúc Mumu Ghép Tranh Mây

A jigsaw learning game for children aged 3–7 (default 4). Mumu the baby panda explorer (round, chubby, in a little aviator
cap with goggles) has painted pictures of **Cloud Land** — and the pieces are missing! "Whoosh!" A little smiling **hot-air
balloon** floats in towing **fluffy cloud puffs** with the pieces standing in the fluff; it floats to a stop with a soft
overshoot and every piece wobbles and settles. Mumu asks "Find the RED piece!": the child pulls a piece out of the cloud
(poof — the puff springs up), carries it to its shadow on the picture in the cloud frame and lets go — it is pulled in,
**clicks** into place and sparkles. Raindrop pieces are counted aloud ("One, two, three raindrops!"). A complete picture
**comes alive**, Mumu cheers "Wheee! Yippee!", the **page turns**, the balloon dings and floats away, and a bamboo seed flies
to the cloud meadow where a **bamboo shoot** grows — one per finished picture. The day goes from sunshine to a breezy day (the
clouds race, the castle pinwheel spins), a soft cloud shower (Mumu holds a bamboo-leaf umbrella) and a rainbow over the cloud
castle — and at the end the bamboo sways in a wave and a **giant bamboo shoot** rises and wins a gold star ribbon.
Surprises: a **cloud lamb** hops along the sky lane (tap → it shakes its fluffy wool, "Baa!"), a **baby sky whale** peeks out of
a cloud pool and blows bubbles.

Made on 2026-12-21 with `/build-education-game random 4` (mechanic family *build*: a jigsaw — drag each piece into the shadow
it fits; a fork of Nana's Hay Wagon Puzzle with a new theme, floating balloon-tug convoy, bamboo patch and giant-bamboo finale).

**Play:** https://phanlinh86.github.io/claude-learning/projects/education-game/panda-cloud-puzzle/game/

## Ages and topics (4 chapters per session, easiest first)
| age | chapters |
|---|---|
| 3 | colours (2 pieces) · shapes (2) · big & small (the same thing big and small) · animals (2) |
| 4 (default) | colours (3) · shapes (3) · counting 1–5 (raindrops) · animals (3) |
| 5 | shapes with mixed colours (4) · counting 1–10 (dot tiles) · capital letters · animals (4) |
| 6 | capital ↔ small letters · first letter of an animal's name · adding within 10 · counting to 12 |
| 7+ | adding within 20 · taking away within 10 · first letter · odd & even |

Things: kite, umbrella, rain boot, bucket, watering can, pinwheel, lantern, birdhouse; animals: bird, duck, rabbit, owl, cat,
butterfly, bee, turtle.

## How to play
- Listen to Mumu (or read the bubble), **drag** the asked piece out of its cloud puff into its shadow on the picture.
- Let go near the shadow (the zone is generous, especially above it) → click! Let go elsewhere on the picture → the piece
  floats back into the cloud and its shadow pulses ("It goes here!"); the next drop anywhere on the picture fits.
- A different piece on the picture → it wiggles and floats back into the cloud; Mumu says kindly what it was and what we need.
- A quick tap on a piece → it wobbles in the cloud and Mumu says its name. Tap Mumu or the bubble to hear the question again.
- After two tries the right piece glows and a ghost hand shows the way; no losing, no timers. Stars: 3 / 2 / 1 per picture.
- After each chapter: **Talk time** — one question with 2–3 picture answers (tap, or say the answer if the mic is on).
- Surprises: a fluffy chick hops along (tap it — it flaps its little wings, "peep peep!"), or a piglet in a mud puddle blows
  mud bubbles (pop them!).

## On iPhone / iPad
1. Open the link in Safari and tap once (iOS only allows sound after the first tap).
2. Sound is loud by default and plays through the media volume; adjust it in settings or with − / + in the pause menu.
3. Optional: **Share → Add to Home Screen** for a full-screen icon.
4. Vietnamese voice: Settings → Accessibility → Spoken Content → Voices → Vietnamese → download "Linh".

## For parents
Hold ⚙ on the title screen for 2 seconds: age (3, 4, 5, 6, 7+), language (English / Tiếng Việt), child's name, volume,
sound effects, music, Mumu's voice, answering by talking. Nothing leaves the device; all art is original and all sound is
synthesized. If nobody plays for about 2 minutes the game pauses.

## Develop
```bash
cd projects/education-game/panda-cloud-puzzle
python3 -m http.server -d game 8000        # then open http://localhost:8000
node tests/unit/run.js                     # mechanics: layout, content, world (balloon-tug cloud convoy, standing wobble, drag / snap / near miss / wrong, page turn, seed, pumpkins, prize pumpkin), weather, bot
node tests/unit/i18n_voice.test.js         # language + voice + drag input layer
node tests/unit/puzzle_art.test.js         # canvas puzzle art (pieces, shadows, cloud-land pictures, balloon tug + cloud puffs, bamboo, giant bamboo, seed, sky whale)
node tests/e2e/smoke.js                    # one REAL touch drag (placed) + one wrong drag + fast bot sessions, iPhone portrait/landscape
node tests/e2e/functional.js               # full functional QA on 4 touch devices (~12 min)
node tests/visual/moods.js                 # screenshots: title, the 4 moods, rain + leaf umbrella, surprises, finale (tests/out/visual/moods/)
node tests/visual/pageturn_seq.js          # page turn → seed → bamboo, frame by frame (tests/out/visual/seq/)
node tests/visual/screens.js               # full visual sweep with geometry checks (~9 min per device)
node tests/sim/hs_playtest.js --n 60       # high-speed headless playtest (child models, report in tests/sim/out/)
```
URL switches: `?speed=8&bot=1&autostart=1&autorestart=1&seed=3&mute=1&debug=1&age=5&lang=vi&level=2&novoice=1&skill=0.6`
(never saved). `window.PC.debug` exposes the world, state, the event log (a rolling window of the last 300) and controls.

Design contract: `docs/DESIGN.md` (§0 = what this game changed from Toto's Rainy Garden Puzzle); tuned numbers + render contract:
`docs/MECHANICS.md`; voice + input: `docs/VOICE.md`; art sheets: `docs/art/`.
