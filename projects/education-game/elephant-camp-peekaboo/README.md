# Nunu's Camp Peekaboo · Voi Nunu Chơi Ú Òa Ở Trại

A peekaboo learning game for children aged 3–7 (default 4). Nunu, a little grey baby elephant in a khaki bucket hat, is
camping in the mountains. Across the meadow are hiding holes — a grassy burrow, a hollow tree stump, a rocky den — and
**mole buddies in knit beanies and forest friends live inside them and play peekaboo**: they peek over the rim eyes-first,
pop up "boo!", look around, and duck back down a few seconds later. Nunu asks "Peekaboo! Where's the mole in the RED hat?"
— the child taps it while it is up: it **leaps out of its hole with a somersault**, a puff of soil (snow in winter) flies,
and a **glowing paint star** flies up to the camp bunting and paints the next pennant flag in that colour. A wrong friend
giggles "hee-hee", wiggles and ducks. Tapping a hole whose friend is hiding makes it peek up at once ("Knock knock!") —
never a mistake. After each round: the **peekaboo party** (tap any hole: everybody pops up in a wave) and Nunu rings the
camp dinner triangle — "Ting-a-ling!". The chapters are the seasons: spring blossoms → summer fireflies → autumn leaves →
winter snow.

Made on 2026-12-19 with `/build-education-game random 4` (mechanic family *seek+pop*, theme mountain camping, helper a
baby elephant, weather spring → winter; forked from Pudi's Peekaboo Bakery — see `REQUIREMENT.md`).

**Play:** https://phanlinh86.github.io/claude-learning/projects/education-game/elephant-camp-peekaboo/game/

## Ages and topics (4 chapters per session, easiest first; chapter 1–4 = spring, summer, autumn, winter)
| age | chapters |
|---|---|
| 3 | colours (2 beanies) · shapes (2 signs) · big & small mole · forest friends (2) |
| 4 (default) | colours (3) · shapes (3) · counting 1–5 (the mole with N acorns, counted aloud) · forest friends (3, "Who says hoo-hoo?") |
| 5 | shapes with mixed colours (4) · counting 1–10 (acorns) · capital letters (on log slices) · forest friends (4) |
| 6 | capital ↔ small letters · first letter of an animal's name · adding within 10 · counting to 12 |
| 7+ | adding within 20 · taking away within 10 · first letter · odd & even |

Forest friends: owl (hoo-hoo), frog (ribbit), duck (quack), bear cub (grr), mouse (squeak), wolf pup (awoo), bee (buzz),
goat kid (maa).

## How to play
- Listen to Nunu (or read the bubble) and **tap** the asked friend while it is up. No hurry: at ages 3–4 the asked friend
  never hides (only the others play peekaboo); at older ages it comes back within about a second.
- Right → leap, somersault, a painted flag. Another friend → it giggles and ducks; Nunu kindly says what it was. After two
  tries the right one glows (its hole glows while it hides) and a ghost hand points. No losing, no timers.
- Tap a hidden hole to make its friend peek up — never a mistake.
- After each chapter: **Talk time** — one question with 2–3 picture answers (tap, or say the answer if the mic is on).
- Surprises (after the first find at ages 3–4): a chipmunk scurries across the meadow (tap: it sits up and stuffs an acorn
  into its cheeks), a bluebird lands on the bunting (tap: it sings), fireflies drift in during summer.

## On iPhone / iPad
1. Open the link in Safari and tap once (iOS only allows sound after the first tap).
2. Sound is loud by default and plays through the media volume; adjust it in settings or with − / + in the pause menu.
3. Optional: **Share → Add to Home Screen** for a full-screen icon.
4. Vietnamese voice: Settings → Accessibility → Spoken Content → Voices → Vietnamese → download "Linh".

## For parents
Hold ⚙ on the title screen for 2 seconds: age (3, 4, 5, 6, 7+), language (English / Tiếng Việt), child's name, volume,
sound effects, music, Nunu's voice, answering by talking. Nothing leaves the device; all art is original and all sound is
synthesized. If nobody plays for about 2 minutes the game pauses.

## Develop
```bash
cd projects/education-game/elephant-camp-peekaboo
python3 -m http.server -d game 8000        # then open http://localhost:8000
node tests/unit/run.js                     # mechanics: layout, content, peekaboo world (peek/duck rhythm, leap, judging, party), weather, bot
node tests/unit/i18n_voice.test.js         # language + voice + input layer
node tests/unit/drum_art.test.js           # canvas art (mole buddies, holes, bunting, triangle, forest animals, icons)
node tests/e2e/smoke.js                    # REAL touch taps (right + wrong) + fast bot sessions, iPhone
node tests/e2e/functional.js               # full functional QA on 4 devices (≈ 25 min)
node tests/visual/screens.js               # visual QA screenshots (tests/out/visual)
node tests/sim/hs_playtest.js --n 60       # high-speed headless playtest (child models)
node tools/env_scenes.js                   # campsite backdrop scenes (4 seasons × 7 viewports) + seam test
```
URL switches: `?speed=8&bot=1&autostart=1&autorestart=1&seed=3&mute=1&debug=1&age=5&lang=vi&level=2&novoice=1&skill=0.6`
(never saved). `window.CP.debug` exposes the world, state, the event log and controls (`answer()` → `{drum}` | `{wait, drum}`
while the asked friend hides | `{song}`, `toScreen(x, y)` …).

Design contract: `docs/DESIGN.md`; tuned numbers + render contract: `docs/MECHANICS.md`; voice + input: `docs/VOICE.md`;
QA reports: `docs/reports/`; art sheets: `docs/art/`.
