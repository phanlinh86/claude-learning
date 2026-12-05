# Pudi's Peekaboo Bakery · Tiệm Bánh Ú Òa Của Cún Pudi

A peekaboo learning game for children aged 3–7 (default 4). Pudi, a little grey puppy baker in a tall chef's hat, runs a
cosy bakery. On the wall hang little wooden shelves with pots — a mixing bowl, a cookie jar, a flour sack, a stoneware crock —
and **cookie buddies and farm friends live inside them and play peekaboo**: they peek over the rim eyes-first, pop up "boo!",
look around, and duck back down a few seconds later. Pudi asks "Peekaboo! Where's the RED cookie?" — the child taps it while
it is up: it **leaps out of its pot with a somersault**, lands back and ducks away happily, and a **frosting dollop** flies to
the cupcake shelf at the top and frosts the next cupcake in that colour (sprinkles and a cherry). A wrong friend giggles
"hee-hee", wiggles and ducks. Tapping a pot whose friend is hiding makes it peek up at once ("Knock knock!") — never a
mistake. After each round: the **peekaboo party** (tap any pot: everybody pops up in a wave) and Pudi rings the brass
service bell — "Ding!". Through the big arched windows the day goes by: morning → noon → sunset → a starry night.

Made on 2026-12-05 with `/build-education-game random 4` (mechanic family *seek+pop*, theme bakery kitchen, helper a puppy;
forked from Lumi's Ice Band — see `REQUIREMENT.md`).

**Play:** https://phanlinh86.github.io/claude-learning/projects/education-game/puppy-bakery-peekaboo/game/

## Ages and topics (4 chapters per session, easiest first; chapter 1–4 = morning, noon, sunset, night)
| age | chapters |
|---|---|
| 3 | colours (2 cookies) · shapes (2) · big & small cookie · animal friends (2) |
| 4 (default) | colours (3) · shapes (3) · counting 1–5 (the cookie with N chocolate chips, counted aloud) · animals (3, "Who says moo?") |
| 5 | shapes with mixed colours (4) · counting 1–10 (chips) · capital letters (iced on cookies) · animals (4) |
| 6 | capital ↔ small letters · first letter of an animal's name · adding within 10 · counting to 12 |
| 7+ | adding within 20 · taking away within 10 · first letter · odd & even |

## How to play
- Listen to Pudi (or read the bubble) and **tap** the asked friend while it is up. No hurry: at ages 3–4 the asked friend
  never hides (only the others play peekaboo); at older ages it comes back within about a second.
- Right → leap, somersault, a frosted cupcake. Another friend → it giggles and ducks; Pudi kindly says what it was. After two
  tries the right one glows (its pot glows while it hides) and a ghost hand points. No losing, no timers.
- Tap a hidden pot to make its friend peek up — never a mistake.
- After each chapter: **Talk time** — one question with 2–3 picture answers (tap, or say the answer if the mic is on).
- Surprises: a hedgehog trundles along the counter for crumbs (tap: it curls into a spiky ball and rolls), a sparrow hops
  onto the cupcake shelf (tap: it sings), twinkle stars drift in through the window at night.

## On iPhone / iPad
1. Open the link in Safari and tap once (iOS only allows sound after the first tap).
2. Sound is loud by default and plays through the media volume; adjust it in settings or with − / + in the pause menu.
3. Optional: **Share → Add to Home Screen** for a full-screen icon.
4. Vietnamese voice: Settings → Accessibility → Spoken Content → Voices → Vietnamese → download "Linh".

## For parents
Hold ⚙ on the title screen for 2 seconds: age (3, 4, 5, 6, 7+), language (English / Tiếng Việt), child's name, volume,
sound effects, music, Pudi's voice, answering by talking. Nothing leaves the device; all art is original and all sound is
synthesized. If nobody plays for about 2 minutes the game pauses.

## Develop
```bash
cd projects/education-game/puppy-bakery-peekaboo
python3 -m http.server -d game 8000        # then open http://localhost:8000
node tests/unit/run.js                     # mechanics: layout, content, peekaboo world (peek/duck rhythm, leap, judging, party), weather, bot
node tests/unit/i18n_voice.test.js         # language + voice + input layer
node tests/unit/drum_art.test.js           # canvas art (cookie buddies, pots, cupcake shelf, bell, farm animals, icons)
node tests/e2e/smoke.js                    # REAL touch taps (right + wrong) + fast bot sessions, iPhone
node tests/e2e/functional.js               # full functional QA on 4 devices (≈ 25 min)
node tests/visual/screens.js               # visual QA screenshots (tests/out/visual)
node tests/sim/hs_playtest.js --n 60       # high-speed headless playtest (child models)
node tools/env_scenes.js                   # bakery backdrop scenes + the sun/moon-in-a-pane check
```
URL switches: `?speed=8&bot=1&autostart=1&autorestart=1&seed=3&mute=1&debug=1&age=5&lang=vi&level=2&novoice=1&skill=0.6`
(never saved). `window.PB.debug` exposes the world, state, the event log and controls (`answer()` → `{drum}` | `{wait, drum}`
while the asked friend hides | `{song}`, `toScreen(x, y)` …).

Design contract: `docs/DESIGN.md`; tuned numbers + render contract: `docs/MECHANICS.md`; voice + input: `docs/VOICE.md`;
QA reports: `docs/reports/`; art sheets: `docs/art/`.
