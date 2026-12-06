# Nana's Hay Wagon Puzzle · Hươu Nana Ghép Tranh Nông Trại

A jigsaw learning game for children aged 3–7 (default 4). Nana the little giraffe (round, chubby, in a straw sun hat) has
painted farm pictures — and the pieces are riding in the **hay wagon**! "Toot-toot!" A friendly sage-green tractor pulls the
wagons along the farm track; it brakes with a little rock-back and every piece standing up in the hay wobbles and settles.
Nana asks "Find the RED piece!": the child pulls a piece out of the hay (fwoosh — the straw puffs and the wagon springs up on
its wheels), carries it to its shadow on the picture on the farm sign and lets go — it is pulled in, **clicks** into place and
sparkles. Egg pieces are counted aloud ("One, two, three eggs!"). A complete picture **comes alive**, Nana hums
"Hum-hum-hooray!", the **page turns**, the train toots and drives away, and a pumpkin seed flies into the **pumpkin patch**,
where a pumpkin swells up — one per finished picture. The day goes from sunshine to a breezy day (the windmill spins, hay wisps
fly), a warm rain (Nana holds a big leaf over her head, puddles ring) and a rainbow over the barn — and at the end the pumpkins
wobble-hop in a wave and a **giant prize pumpkin** rises, swells and wins a blue rosette.

Made on 2026-12-06 with `/build-education-game random 4` (mechanic family *build*: a jigsaw — drag each piece into the shadow
it fits; a fork of Toto's Rainy Garden Puzzle with a new theme, hay-wagon-train physics, pumpkin patch and prize-pumpkin finale).

**Play:** https://phanlinh86.github.io/claude-learning/projects/education-game/giraffe-farm-wagon/game/

## Ages and topics (4 chapters per session, easiest first)
| age | chapters |
|---|---|
| 3 | colours (2 pieces) · shapes (2) · big & small (the same thing big and small) · farm animals (2) |
| 4 (default) | colours (3) · shapes (3) · counting 1–5 (eggs) · farm animals (3) |
| 5 | shapes with mixed colours (4) · counting 1–10 (dot tiles) · capital letters · animals (4) |
| 6 | capital ↔ small letters · first letter of an animal's name · adding within 10 · counting to 12 |
| 7+ | adding within 20 · taking away within 10 · first letter · odd & even |

Things: bucket, rain boot, watering can, wheelbarrow, birdhouse, kite, milk churn, lantern; animals: cow, pig, sheep, hen,
horse, goat, duck, rabbit.

## How to play
- Listen to Nana (or read the bubble), **drag** the asked piece out of the hay wagon into its shadow on the picture.
- Let go near the shadow (the zone is generous, especially above it) → click! Let go elsewhere on the picture → the piece
  flies back into the hay and its shadow pulses ("It goes here!"); the next drop anywhere on the picture fits.
- A different piece on the picture → it wiggles and plops back into the hay; Nana says kindly what it was and what we need.
- A quick tap on a piece → it wobbles in the hay and Nana says its name. Tap Nana or the bubble to hear the question again.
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
sound effects, music, Nana's voice, answering by talking. Nothing leaves the device; all art is original and all sound is
synthesized. If nobody plays for about 2 minutes the game pauses.

## Develop
```bash
cd projects/education-game/giraffe-farm-wagon
python3 -m http.server -d game 8000        # then open http://localhost:8000
node tests/unit/run.js                     # mechanics: layout, content, world (hay wagon train, standing wobble, drag / snap / near miss / wrong, page turn, seed, pumpkins, prize pumpkin), weather, bot
node tests/unit/i18n_voice.test.js         # language + voice + drag input layer
node tests/unit/puzzle_art.test.js         # canvas puzzle art (pieces, shadows, farm pictures, train + hay, pumpkins, prize pumpkin, seed, piglet)
node tests/e2e/smoke.js                    # one REAL touch drag (placed) + one wrong drag + fast bot sessions, iPhone portrait/landscape
node tests/e2e/functional.js               # full functional QA on 4 touch devices (~12 min)
node tests/visual/moods.js                 # screenshots: title, the 4 moods, rain + leaf umbrella, surprises, finale (tests/out/visual/moods/)
node tests/visual/pageturn_seq.js          # page turn → seed → pumpkin, frame by frame (tests/out/visual/seq/)
node tests/visual/screens.js               # full visual sweep with geometry checks (~9 min per device)
node tests/sim/hs_playtest.js --n 60       # high-speed headless playtest (child models, report in tests/sim/out/)
```
URL switches: `?speed=8&bot=1&autostart=1&autorestart=1&seed=3&mute=1&debug=1&age=5&lang=vi&level=2&novoice=1&skill=0.6`
(never saved). `window.FW.debug` exposes the world, state, the event log (a rolling window of the last 300) and controls.

Design contract: `docs/DESIGN.md` (§0 = what this game changed from Toto's Rainy Garden Puzzle); tuned numbers + render contract:
`docs/MECHANICS.md`; voice + input: `docs/VOICE.md`; art sheets: `docs/art/`.
