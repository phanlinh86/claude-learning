# Nunu's Camp Peekaboo · Voi Nunu Chơi Ú Òa Ở Trại (education game, 2026-12-19)

## Goal
Peekaboo learning game for ages 3–7 (default 4) with Nunu the baby elephant camper in a mountain campsite meadow; chapters
spring → summer → autumn → winter; EN/VI voice. Requirement: `REQUIREMENT.md`. Mechanic family *seek+pop*: mole buddies
(knit beanies = colour, painted wooden signs = shape, acorns on a log slice = counting) and forest friends (owl, frog,
duck, bear, mouse, wolf, bee, goat) peek out of holes (burrow mound, hollow stump, rocky den) and duck back down; tap the
asked one while it is up → it leaps out with a somersault and a paint star paints the next pennant flag on the camp
bunting; a hidden-hole tap makes it peek up (neutral); round end = peekaboo party wave + the camp dinner triangle.

## Stack
- HTML5 canvas + plain JS on `window.CP` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Forked from `../puppy-bakery-peekaboo/` (namespace `PB → CP`, storage prefix `cp:`). Internal names kept from the drum
  games: `drum` = a peeker, `cushion` = its hole (pad = opening centre), `lanterns`/`garland` = pennant flags on the
  bunting rope, `note` = paint star, `cymbal` = camp triangle, `lamb` = chipmunk, `bird` = bluebird, `fireflies` = summer
  fireflies; beat mode / `card` are never generated. Hole kind 2 (hollow log) exists in the art but is not used in play.
- `docs/DESIGN.md` §0 is the camp contract and overrides everything below it (§B = the bakery spec it was forked from).
- Art: original SVG from generators in `tools/` (`art_nunu.py` → Nunu frames, chipmunk, bluebird, icon; `art_env.js` →
  campsite layers × 4 seasons + particles; `env_scenes.js` = the env RECIPE mirrored at the top of `render.js` + seam and
  meadow checks); canvas art (moles, holes, bunting, triangle, forest animals) in `drum_art.js`; icons via
  `tools/render_icons.js`.
- Script order: rng, i18n, content, world, weather, bot, storage, assets, audio, voice, input, drum_art, render, ui, main.

## Rules
- Keep all code inside this folder; `docs/MECHANICS.md` holds the tuned numbers (`CP.CONFIG`, incl. `CONFIG.peek`), events
  and render contract (hole back → peeker clipped at `clipY` → hole front; back row first; leaping peekers drawn last),
  `docs/VOICE.md` the event → line table main.js follows.
- Kid-friendly and original only; no fail states; hidden-hole taps, brushes, triangle taps and party presses are never
  mistakes. The asked friend is up at every ask; at ages ≤ 4 it never ducks; never more than floor(n/2) friends hidden.
  Exactly one matching friend per ask (content self-checks). An assisted round gets ≤ 2★.
- At ages ≤ 4 the round's surprise appears only after the first find (playtest: it used to steal the first question).
- Colour pairs below age 5: never blue+purple, red+green, yellow+orange, green+orange, red+orange in one round.
- Every text key in both `en` and `vi` with identical `{params}`; no bakery / old-game wording (the i18n test bans it).
- URL test flags never saved; storage prefix `cp:`. Loud audio chain + volume setting; all sound synthesized.
- Test: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/drum_art.test.js && node tests/e2e/smoke.js`
  (full: `node tests/e2e/functional.js`, visual: `node tests/visual/screens.js`, sims: `tests/sim/`).

## Open (for a later pass)
- Portrait title: small title holes and a large empty meadow bottom-right; no bunting on the portrait title.
- Holes' rock/mound art can touch in portrait 2-row layouts; the landscape speech bubble covers the left rope tie.
- The short "party time" line is often dropped behind the round praise (voice queue).
