# Coco's Coconut Rocket · Tên Lửa Dừa Của Rùa Coco (education game, 2026-12-08)

## Goal
Slingshot + rocket learning game for ages 3–7 (default 4) with Coco the baby sea turtle (captain's tricorne hat) on her beach
in a pirate lagoon, sunny → breezy → rain → rainbow, EN/VI voice. Requirement: `REQUIREMENT.md`. Mechanic family *path*:
2–3 sandy islands rise out of the sea; the child PULLS the coconut rocket back in the slingshot and lets go (the dotted aim arc
snaps gold onto the island it points at) — or taps the island (the band pulls itself back, `aim` 1.0 s); a ballistic flight
lands exactly beside the thing (`landSideK` 0.42·S); Coco's flag goes up, the thing is stamped onto the treasure map (collected
in order), the island becomes a flagged sandbar, the other islands sink and the rocket flies home into the pouch. A wrong
release lands, wobbles and bounces home; a release aimed at nothing plops (not a mistake); a tap on the rocket shows a demo
hand pulling. Finale: the trail lights up while the stamps are counted, the route runs to the X, Coco loops-the-loop, bubbles
and shells burst; a big foamy wave wipes the round.

## Stack
- HTML5 canvas + plain JS on `window.CR` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Started as a copy of `../bear-jungle-rocket/` (state machine, voice, input, storage, loud audio with volume, ui, main,
  tests), namespace `BJ → CR`, storage prefix `cr:`. The jungle sky was replaced by the lagoon, the tap by the slingshot.
- Modules by owner (DESIGN §5): mechanics engineer `rng.js` / `content.js` / `world.js` / `weather.js` / `bot.js`
  (+ `MECHANICS.md`, `tests/unit/run.js`, `tests/sim/*`); voice & input engineer `i18n.js` / `voice.js` / `input.js`
  (+ `VOICE.md`, `tests/unit/i18n_voice.test.js`); character artist A `characters/*` / `icon.svg` / `coco_points.js`
  (`tools/art_coco.py`); character artist B `isle_art.js` (`CR.IsleArt`: islands, things, stamps, map, slingshot, aim arc,
  ripples, splashes, wave; + `tests/unit/isle_art.test.js`); environment artist `env/*` / `particles/*` / `canopy_art.js`
  (`CR.CanopyArt`: sea surface, beach, corner fronds; `tools/art_env.js`, `tools/env_scenes.js` = the env RECIPE copied
  verbatim into `render.js`); **integrator** `storage.js` / `assets.js` / `audio.js` / `render.js` / `ui.js` / `main.js` /
  `index.html` / `style.css` / `manifest.webmanifest` / `tests/e2e/*` / `tests/visual/*`.
- Render order (`render.js`): sky → sun → rainbow → clouds → far (horizon strip) → mid (sea texture) (mood crossfade) →
  corner fronds → `drawSea` → ripples (world + rain rings) → back particles → trail (+ finale spark) → sandbars + islands
  back-to-front by y (each emerges through the FIXED waterline via `island.sub`; its thing clipped at the waterline) → splashes
  → beach (`drawCanopy`) → map on its post + stamps → home badges → slingshot back (posts, back strands, pouch; front strands too
  once the rocket has left) → parrot / dolphin / fish → flying thing → aim arc → puffs → rocket (flame → rocket_back → Coco
  ride frame → rocket_front) → slingshot front strands (rocket in the pouch) → hint hand → front particles → fx → wave wipe →
  banner.
- Script order: rng, i18n, content, coco_points, world, weather, bot, storage, assets, audio, voice, input, isle_art,
  canopy_art, render, ui, main.

## Rules
- Keep all code inside this folder; `docs/DESIGN.md` is the contract, `docs/MECHANICS.md` (wins where they differ, §0) the
  world's real API, `CR.CONFIG`, events and render contract, `docs/VOICE.md` the event → line table main.js follows;
  integration decisions in `docs/reports/integration.md`.
- Kid-friendly and original only; no fail states; plops, soft taps, surprise taps and rocket taps are never mistakes; a wrong
  island wobbles, kind words name what was hit, then the goal. Exactly one target per flight; internal surprise ids stay
  `toucan` (parrot) / `gibbon` (dolphin) / `fireflies` (fish); `garland` = the map stamps, `stones` = sandbars.
- Colour pairs below age 5: never blue+purple, red+green, yellow+orange, green+orange, red+orange in one round; no pink.
  Coco (sea-foam + honey shell), the lagoon, the rocket, the slingshot and the islands never use an answer colour.
- Every text key in both `en` and `vi` with identical `{params}`; the helper is "Coco" (VI titles "Rùa Coco"; TTS reads "Cô Cô").
- URL test flags never saved; storage prefix `cr:`. Loud audio chain + volume setting (skill rule); all sound synthesized; the
  band-stretch creak is continuous (`Audio.setStretch(sling.stretch)` every frame while pulling / self-pulling).
- Speech policy (VOICE §3): prompts and `next` reminders protected; while the child pulls: silence (`grab`, `aimChange` only
  sounds); ONE flight line per flight through `Voice.sayTwang` ("Whee!") — at `launch` on the slingshot path, at `aim` on the
  tap path (`flightLineSaid`); the answered question loses its guard at `right` / `launch`; the name line at `dock`; a rocket
  tap → `slingHint` → "Pull me back… and let go!" (the same frame's `pokeBobo` is ignored); `plop` → `sling.plop` (≤ 1 per 3 s,
  the 3rd plop of a round → the hint); counts ONE line each (`sayCountUp(n, 'starfish')` / finale `'stamps'`); `treasure`
  after the finale count; decorative lines (`rise`, `flag`, `home`, `bounce`, `loop`, `wipe`, surprises) rare and droppable.
- Touches reach the world only through `CR.Input` (`down/move/up(x, y, ev)` → `world.pointerDown/Move/Up`, `cancel()` →
  `world.pointerCancel()`; rotation, pause, blur and a hidden page cancel a pull: the rocket springs back, no judgement).
  HUD, speech bubble and menus never reach the canvas; one active finger. The DOM bubble sits exactly at `world.layout.bubble`.
- Test hooks: `CR.debug.rocketScreen()` (grab point, CSS px), `CR.debug.pullFor(id)` (the finger point that aims at island
  `id`, CSS px), `isleScreen`, `answer`, `targets`, `toucanScreen` / `gibbonScreen` / `firefliesScreen`, `setBot`, `setSpeed`.
- Test: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/isle_art.test.js && node tests/e2e/smoke.js`
  (full: `node tests/e2e/functional.js` — 4 device shapes + 10 bot sessions, ages 3–7 × EN/VI, every touch a real CDP touch,
  slingshot drags included; screenshots: `node tests/visual/report_shots.js`; playtest sims: `tests/sim/`).
