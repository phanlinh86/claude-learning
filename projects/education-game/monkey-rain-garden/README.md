# Toto's Rainy Garden Puzzle · Khỉ Toto Ghép Tranh Vườn Mưa

A jigsaw learning game for children aged 3–7 (default 4). It's a rainy-ish day in the back garden, and Toto the little
monkey (round, chubby, in a cream rain hat) has painted pictures — but the wind blew the pieces onto the **washing line**!
The pieces slide in along the rope one by one, each clipped by a wooden peg, and swing like real pendulums. Toto asks
"Find the RED piece!": the child pulls a piece off its peg (pop! the rope springs up, Toto says its name: "The red watering
can!"), carries it to its shadow on the watercolour painting on the easel and lets go — it is pulled in, **clicks** into place
and sparkles. Banana pieces are counted aloud ("One, two, three bananas!"). A complete picture **comes alive**, Toto calls
"Ooh-ooh-aah!", the **page turns** and a glowing seed flies into the flower bed, where **a flower grows** — one flower per
finished picture. The weather goes from sunshine to a breezy day (the trees bend, the pieces swing in the gusts), a warm rain
(Toto holds a big leaf over his head, drops drip off the hanging pieces, puddles ring) and a rainbow — and at the end the
whole flower bed blooms in a wave and a **giant sunflower** rises and opens.

Made on 2026-12-02 with `/build-education-game random 4` (mechanic family *build*: a jigsaw — drag each piece into the shadow
it fits; a fork of Mit's Treasure Map with a new theme, washing-line physics, page turn, seed + flower bed and sunflower finale).

**Play:** https://phanlinh86.github.io/claude-learning/projects/education-game/monkey-rain-garden/game/

## Ages and topics (4 chapters per session, easiest first)
| age | chapters |
|---|---|
| 3 | colours (2 pieces) · shapes (2) · big & small (the same thing big and small) · garden animals (2) |
| 4 (default) | colours (3) · shapes (3) · counting 1–5 (bananas) · garden animals (3) |
| 5 | shapes with mixed colours (4) · counting 1–10 (dot tiles) · capital letters · animals (4) |
| 6 | capital ↔ small letters · first letter of an animal's name · adding within 10 · counting to 12 |
| 7+ | adding within 20 · taking away within 10 · first letter · odd & even |

Things: watering can, rain boot, umbrella, flower pot, wheelbarrow, spade, birdhouse, kite; animals: ladybird, butterfly,
bee, robin, rabbit, hedgehog, duck, squirrel.

## How to play
- Listen to Toto (or read the bubble), **drag** the asked piece off the washing line into its shadow on the painting.
- Let go near the shadow (the zone is generous, especially above it) → click! Let go elsewhere on the painting → the piece
  flies back onto its peg and its shadow pulses ("It goes here!"); the next drop anywhere on the painting fits.
- A different piece on the painting → it wiggles and flies back onto its peg; Toto says kindly what it was and what we need.
- A quick tap on a piece → it swings on its peg and Toto says its name. Tap Toto or the bubble to hear the question again.
- After two tries the right piece glows and a ghost hand shows the way; no losing, no timers. Stars: 3 / 2 / 1 per picture.
- After each chapter: **Talk time** — one question with 2–3 picture answers (tap, or say the answer if the mic is on).
- Surprises: a snail creeps along the top of the easel (tap it — it hides in its shell and peeks out again), or a little frog
  in a puddle blows bubbles (pop them!).

## On iPhone / iPad
1. Open the link in Safari and tap once (iOS only allows sound after the first tap).
2. Sound is loud by default and plays through the media volume; adjust it in settings or with − / + in the pause menu.
3. Optional: **Share → Add to Home Screen** for a full-screen icon.
4. Vietnamese voice: Settings → Accessibility → Spoken Content → Voices → Vietnamese → download "Linh".

## For parents
Hold ⚙ on the title screen for 2 seconds: age (3, 4, 5, 6, 7+), language (English / Tiếng Việt), child's name, volume,
sound effects, music, Toto's voice, answering by talking. Nothing leaves the device; all art is original and all sound is
synthesized. If nobody plays for about 2 minutes the game pauses.

## Develop
```bash
cd projects/education-game/monkey-rain-garden
python3 -m http.server -d game 8000        # then open http://localhost:8000
node tests/unit/run.js                     # mechanics: layout, content, world (washing line, pendulum, drag / snap / near miss / wrong, page turn, seed, flowers, sunflower), weather, bot
node tests/unit/i18n_voice.test.js         # language + voice + drag input layer
node tests/unit/puzzle_art.test.js         # canvas puzzle art (pieces, shadows, easel paintings, rope / posts / pegs, flowers, sunflower, seed, frog)
node tests/e2e/smoke.js                    # one REAL touch drag (placed) + one wrong drag + fast bot sessions, iPhone portrait/landscape
node tests/e2e/functional.js               # full functional QA on 4 touch devices (~12 min)
node tests/visual/moods.js                 # screenshots: title, the 4 moods, rain + umbrella, surprises, finale (tests/out/visual/moods/)
node tests/visual/pageturn_seq.js          # page turn → seed → flower, frame by frame (tests/out/visual/seq/)
node tests/visual/screens.js               # full visual sweep with geometry checks (~9 min per device)
node tests/sim/hs_playtest.js --n 60       # high-speed headless playtest (child models, report in tests/sim/out/)
```
URL switches: `?speed=8&bot=1&autostart=1&autorestart=1&seed=3&mute=1&debug=1&age=5&lang=vi&level=2&novoice=1&skill=0.6`
(never saved). `window.RG.debug` exposes the world, state, the event log (a rolling window of the last 300) and controls.

Design contract: `docs/DESIGN.md` (§0 = what this game changed from Mit's Treasure Map); tuned numbers + render contract:
`docs/MECHANICS.md`; voice + input: `docs/VOICE.md`; art sheets: `docs/art/`.
