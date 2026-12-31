# Tibu's Lotus Pond Puzzle · Khỉ Tibu Ghép Tranh Hồ Sen

A jigsaw learning game for children aged 3–7 (default 4). Tibu the little monkey (chestnut fur, a long curly tail and a
woven straw **nón lá**) has found a jungle lotus pond full of puzzle pieces! **Bloop!** Young rolled-up lotus leaves rise out of
the water and unfurl, and the chunky wooden pieces jump out of the pond onto them — each lands with a splash, the leaf dips and
bobs on the water, and the piece wobbles to a stand. Tibu asks "Find the RED piece!": the child lifts a piece off its leaf,
carries it to its **hole** in the carved teak picture frame on two bamboo poles and lets go — it is pulled in, **clacks** into
place and sparkles. Mango pieces are counted aloud ("One, two, three mangoes!"). A complete picture **comes alive**, Tibu
cheers "Ooh-ooh-aah!", the **page turns**, leftover leaves furl up and sink, and a glowing **firefly** lights a new lotus flower
on the bank — one per finished picture. The pond goes through four seasons: spring blossoms, a sunny summer, the rainy season
(raindrop rings on the water) and a misty winter (Tibu wears a knitted scarf) — and at the end the bank flowers sway in a wave
and a **giant lotus** rises out of the pond and opens with a gold star. Surprises: a **tree frog** hops along the bank (tap →
a big somersault hop, "Ribbit!"), a **koi** peeks out and blows bubbles to pop.

Made on 2026-12-31 with `/build-education-game random 4` (rolled: jigsaw · jungle · a little monkey · spring → summer →
autumn → winter; mechanic family *build*). A fork of Lulu's Toy Box Puzzle with the jungle and seasons of Bin's Jungle Blooms,
a new lotus-leaf rise-and-jump entrance, a lotus bank reward and a giant-lotus finale.

**Play:** https://phanlinh86.github.io/claude-learning/projects/education-game/monkey-lotus-puzzle/game/

## Ages and topics (4 chapters per session, easiest first)
| age | chapters |
|---|---|
| 3 | colours (2 pieces) · shapes (2) · big & small · animals (2) |
| 4 (default) | colours (3) · shapes (3) · counting 1–5 (mangoes) · animals (3) |
| 5 | shapes with mixed colours (4) · counting 1–10 (dot tiles) · capital letters · animals (4) |
| 6 | capital ↔ small letters · first letter of an animal's name · adding within 10 · counting to 12 |
| 7+ | adding within 20 · taking away within 10 · first letter · odd & even |

Things: paper lantern, ball, drum, boat, kite, spinning top, bucket, umbrella; animals: parrot, tiger cub, baby elephant,
duck, owl, butterfly, bee, turtle. A typical session is about 6 minutes (about 3 pictures per chapter + Talk time).

## How to play
- Listen to Tibu (or read the bubble), **drag** the asked piece off its lotus leaf into its hole in the picture frame.
- Let go near the hole (the zone is generous, especially above it) → clack! Let go elsewhere on the picture → the piece hops
  back onto its leaf and its hole pulses; the next drop anywhere on the picture fits.
- A different piece on the picture → it wiggles and hops back; Tibu says kindly what it was and what we need.
- A quick tap on a piece → it wobbles and Tibu says its name. Tap Tibu or the bubble to hear the question again.
- After two tries the right piece glows and a ghost hand shows the way; no losing, no timers. Stars: 3 / 2 / 1 per picture.
- After each chapter: **Talk time** — one question with 2–3 picture answers (tap, or say the answer if the mic is on).

## On iPhone / iPad
1. Open the link in Safari and tap once (iOS only allows sound after the first tap).
2. Sound is loud by default and plays through the media volume; adjust it in settings or with − / + in the pause menu.
3. Optional: **Share → Add to Home Screen** for a full-screen icon.
4. Vietnamese voice: Settings → Accessibility → Spoken Content → Voices → Vietnamese → download "Linh".

## For parents
Hold ⚙ on the title screen for 2 seconds: age (3, 4, 5, 6, 7+), language (English / Tiếng Việt), child's name, volume,
sound effects, music, Tibu's voice, answering by talking. Nothing leaves the device; all art is original and all sound is
synthesized. If nobody plays for about 2 minutes the game pauses.

## Develop
```bash
cd projects/education-game/monkey-lotus-puzzle
python3 -m http.server -d game 8000        # then open http://localhost:8000
node tests/unit/run.js                     # mechanics: layout, content, world (lotus leaves rise + pieces jump, buoyancy, drag / snap / near miss / wrong, page turn, firefly, lotus bank, giant lotus, frog, koi), weather, bot
node tests/unit/i18n_voice.test.js         # language + voice + drag input layer
node tests/unit/puzzle_art.test.js         # canvas puzzle art (wooden pieces, mangoes, holes, jungle paintings, teak frame, bamboo poles, leaves, rock + reeds, lotus, koi)
node tests/e2e/smoke.js                    # one REAL touch drag (placed) + one wrong drag + fast bot sessions, iPhone portrait/landscape
node tests/e2e/functional.js               # full functional QA on 4 touch devices (ONLY=<device>, BOT_ONLY=1, BOT_PAR=1 on small machines)
node tests/visual/lotus_screens.js         # visual sweep: every screen × viewport × language × season (tests/out/visual/lotus/)
node tests/sim/hs_playtest.js --n 60       # high-speed headless playtest (child models, report in tests/sim/out/)
node tests/sim/hs_pond.js                  # per-frame leaf / piece geometry and the enter gate on 9 viewports
```
URL switches: `?speed=8&bot=1&autostart=1&autorestart=1&seed=3&mute=1&debug=1&age=5&lang=vi&level=2&novoice=1&skill=0.6`
(never saved). `window.LP.debug` exposes the world, state, the event log and controls.

Design contract: `docs/DESIGN.md` (§E = this game); tuned numbers + render contract: `docs/MECHANICS.md`; voice + input:
`docs/VOICE.md`; art sheets: `docs/art/`; QA reports: `docs/reports/`.
