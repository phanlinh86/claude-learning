# Lulu's Toy Box Puzzle · Gấu Lulu Ghép Tranh Đồ Chơi

A jigsaw learning game for children aged 3–7 (default 4). Lulu the little teddy bear (caramel plush with stitches and a
lilac bow) comes alive when the children's room is quiet — and her wooden puzzles are missing pieces! **Boing!** The springy
**toy chest** on the play rug pops open and the chunky wooden pieces fly out one by one in spinning arcs, land on the rug with a
squash and wobble to a stand. Lulu asks "Find the RED piece!": the child lifts a piece off the rug, carries it to its **hole** in
the wooden puzzle tray on the easel and lets go — it is pulled in, **clacks** into place and sparkles. Button pieces are counted
aloud ("One, two, three buttons!"). A complete picture **comes alive**, Lulu cheers "Hooray!", the **page turns**, the chest lid
closes with a thunk and a gold star token flies to the floor, where a new toy joins the **toy parade** — one per finished
picture. Through the big window the day goes from morning to noon, a pink sunset and a starry night (the star night-light
projects stars on the wall and Lulu puts on her nightcap) — and at the end the parade hops in a wave and a **giant music box**
opens with a gold star rosette. Surprises: a **wind-up mouse** zooms across the floor (tap → it spins round, "Squeak!"), a
**toy hippo bubble machine** puffs bubbles to pop.

Made on 2026-12-27 with `/build-education-game random 4` (mechanic family *build*: a jigsaw — drag each piece into the hole it
fits; a fork of Mumu's Cloud Puzzle with a new theme, the toy chest pop-out, the toy parade and the music-box finale). The roll
said "mountain camping"; it was swapped for a toy room because a mountain campsite was the theme two days before.

**Play:** https://phanlinh86.github.io/claude-learning/projects/education-game/bear-toybox-puzzle/game/

## Ages and topics (4 chapters per session, easiest first)
| age | chapters |
|---|---|
| 3 | colours (2 pieces) · shapes (2) · big & small (the same toy big and small) · animals (2) |
| 4 (default) | colours (3) · shapes (3) · counting 1–5 (buttons) · animals (3) |
| 5 | shapes with mixed colours (4) · counting 1–10 (dot tiles) · capital letters · animals (4) |
| 6 | capital ↔ small letters · first letter of an animal's name · adding within 10 · counting to 12 |
| 7+ | adding within 20 · taking away within 10 · first letter · odd & even |

Toys: car, ball, drum, boat, kite, spinning top, bucket, umbrella; animals: bird, duck, rabbit, owl, cat, butterfly, bee,
turtle. A typical session is about 6 minutes (about 3 pictures per chapter + Talk time).

## How to play
- Listen to Lulu (or read the bubble), **drag** the asked piece off the rug into its hole in the puzzle tray.
- Let go near the hole (the zone is generous, especially above it) → clack! Let go elsewhere on the picture → the piece hops
  back to the rug and its hole pulses ("It goes here — look at the hole!"); the next drop anywhere on the picture fits.
- A different piece on the picture → it wiggles and hops back; Lulu says kindly what it was and what we need.
- A quick tap on a piece → it wobbles and Lulu says its name. Tap Lulu or the bubble to hear the question again.
- After two tries the right piece glows and a ghost paw shows the way; no losing, no timers. Stars: 3 / 2 / 1 per picture.
- After each chapter: **Talk time** — one question with 2–3 picture answers (tap, or say the answer if the mic is on).

## On iPhone / iPad
1. Open the link in Safari and tap once (iOS only allows sound after the first tap).
2. Sound is loud by default and plays through the media volume; adjust it in settings or with − / + in the pause menu.
3. Optional: **Share → Add to Home Screen** for a full-screen icon.
4. Vietnamese voice: Settings → Accessibility → Spoken Content → Voices → Vietnamese → download "Linh".

## For parents
Hold ⚙ on the title screen for 2 seconds: age (3, 4, 5, 6, 7+), language (English / Tiếng Việt), child's name, volume,
sound effects, music, Lulu's voice, answering by talking. Nothing leaves the device; all art is original and all sound is
synthesized. If nobody plays for about 2 minutes the game pauses.

## Develop
```bash
cd projects/education-game/bear-toybox-puzzle
python3 -m http.server -d game 8000        # then open http://localhost:8000
node tests/unit/run.js                     # mechanics: layout, content, world (toy chest pop-out, standing wobble, drag / snap / near miss / wrong, page turn, star token, toy parade, music box, wind-up mouse), weather, bot
node tests/unit/i18n_voice.test.js         # language + voice + drag input layer
node tests/unit/puzzle_art.test.js         # canvas puzzle art (wooden pieces, holes, toy-room pictures, tray, easel, chest, parade toys, music box, hippo)
node tests/e2e/smoke.js                    # one REAL touch drag (placed) + one wrong drag + fast bot sessions, iPhone portrait/landscape
node tests/e2e/functional.js               # full functional QA on 4 touch devices (ONLY=<device>, BOT_ONLY=1, BOT_RUNS=3en,4vi)
node tests/visual/qa_toybox.js             # visual sweep: every screen × viewport × language (tests/out/visual/toybox/)
node tests/visual/qa_nightcap.js           # the nightcap on every Lulu frame
node tests/sim/hs_playtest.js --n 60       # high-speed headless playtest (child models, report in tests/sim/out/)
node tests/sim/hs_chest.js                 # the chest pop-out with an eager "landgrab" child and a "popspam" tapper
```
URL switches: `?speed=8&bot=1&autostart=1&autorestart=1&seed=3&mute=1&debug=1&age=5&lang=vi&level=2&novoice=1&skill=0.6`
(never saved). `window.TB.debug` exposes the world, state, the event log and controls.

Design contract: `docs/DESIGN.md` (§D = what this game changed from Mumu's Cloud Puzzle); tuned numbers + render contract:
`docs/MECHANICS.md`; voice + input: `docs/VOICE.md`; art sheets: `docs/art/`; QA reports: `docs/reports/`.
