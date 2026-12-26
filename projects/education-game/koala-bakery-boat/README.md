# Bubu's Teacup Boat · Thuyền Tách Trà Của Koala Bubu

A gentle "sail it there" learning game for children aged 3–7 (default 4). Bubu, a baby koala baker in a tiny baker's hat,
delivers treats by boat across the bakery counter. *Toot toot!* — a red cupcake hops onto the saucer of her teacup boat.
"Sail it to the RED cupcake house!" The child holds the boat and **steers it with a finger along the milk river** — at the
fork, which way? — to the right cupcake house. The boat can never leave the canal; it floats and bobs, leans into the
curves, leaves a wake of ripple rings, rides up little wave crests with a splash, its biscuit paddle wheels spin and its
straw-mast flag flutters. Knock knock: the door opens, a friend says thank you, the windows light up and the cherry on top
puffs little hearts. When every treat is delivered Bubu toots and shakes a sprinkle fountain. Four chapters, one day of
weather in the big bakery window: sunny morning, breezy day, rainy afternoon, rainbow evening.

Made on 2026-12-26 with `/build-education-game random 4` (mechanic family *path*, "maze ride"; see `REQUIREMENT.md`).
Code base: `../fox-space-rover/` (Rin's Moon Rover), fully re-themed.

**Play:** https://phanlinh86.github.io/claude-learning/projects/education-game/koala-bakery-boat/game/

## Ages and topics (4 chapters per session, easiest first)
| age | chapters |
|---|---|
| 3 | colours · shapes · big & little · animals (take the cow to her friend) |
| 4 (default) | colours · shapes · counting 1–5 (strawberries counted aloud as they hop onto the saucer → the house with that number) · animal homes |
| 5 | shapes with mixed colours · counting 1–8 · capital letters · animal homes |
| 6 | capital ↔ small letters · first letter of a word · adding within 10 · counting to 12 |
| 7+ | first letter · adding within 20 · taking away within 10 · odd & even |

## How to play
- Listen to Bubu (or read the speech bubble), **hold the teacup boat and steer it along the milk river** to the house she
  asks for. For the youngest, a tap on a house (or on the canal) sails there too; a tap on the boat makes it toot and Bubu asks again.
- Right house → the friend says thank you, the windows light up; the boat sails back to the jug for the next treat.
- A wrong house just **shakes its head kindly**; Bubu names it, repeats the goal and the boat backs up to the fork.
- After two misses the right canal shimmers and a ghost hand steers along it; no losing, no timers. Stars: 3 / 2 / 1 per round.
- After 4 rounds: **Talk time** — one question with 2–3 picture answers (tap, or say the answer if the mic is on).
- Surprises (never a mistake): a tiny **hamster** peeks out of a tea tin, a **sparrow** sings on the window sill, and in the
  rainbow evening big **milk bubbles** float up to pop.

## On iPhone / iPad
1. Open the link in Safari and tap once (iOS only allows sound after the first tap).
2. Sound is loud by default and plays through the media volume; adjust it in settings or with − / + in the pause menu.
3. Works in portrait and landscape, respects the notch / safe areas. In the pause menu, **hold** Home for 1 s to leave.
4. Optional: **Share → Add to Home Screen** for a full-screen icon with no browser bars.
5. Vietnamese voice: Settings → Accessibility → Spoken Content → Voices → Vietnamese (download "Linh").
6. Parents: hold the ⚙ gear for 2 s for settings (age, language, child's name, sound, music, voice, microphone, volume).

## Develop / test
```
node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/house_art.test.js && node tests/e2e/smoke.js
node tests/e2e/functional.js        # Playwright, touch contexts (iPhone / iPad, portrait + landscape)
```
Docs: `docs/DESIGN.md` (contract), `docs/MECHANICS.md`, `docs/VOICE.md`, reports in `docs/reports/`.
