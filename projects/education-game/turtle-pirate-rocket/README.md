# Coco's Coconut Rocket · Tên Lửa Dừa Của Rùa Coco

A gentle slingshot-and-rocket learning game for children aged 3–7 (default 4). Coco, a baby sea turtle in a little captain's
hat, has a coconut rocket and a slingshot made of two driftwood posts and a stretchy kelp band on her beach. Little sandy
**islands rise out of the pirate lagoon**, water pouring off them, each with something on it: a red kite, a blue beach
umbrella, a sign with 4 starfish, a little crab. "Pull me back and let go! Fly to the RED one!" The child **pulls the rocket
back and lets go** — a dotted arc shows where it will land and snaps gold onto the island it points at — TWANG, "Whee!", the
rocket flies a real ballistic arc over the water and lands beside the thing; the island dips and splashes. (Tapping the island
works too: the band pulls itself back.) Coco plants her little flag, the thing is **stamped onto her treasure map**, the
island shrinks to a flagged sandbar and the rocket zooms home into the slingshot. After the last stop the trail lights up stop
by stop while the stamps are counted, the route runs to the **X**, Coco loops-the-loop and bubbles and shells burst; a big
friendly wave wipes the round. Sunny → breezy → rain → rainbow.

Made on 2026-12-08 with `/build-education-game random 4` (mechanic family *path*, see `REQUIREMENT.md`). A fork of
`../bear-jungle-rocket/` with a new gesture (the slingshot drag), a new world (islands in a lagoon) and a new reward (the map).

**Play:** https://phanlinh86.github.io/claude-learning/projects/education-game/turtle-pirate-rocket/game/

| | | |
|---|---|---|
| ![Title](docs/reports/shots/ip-title.jpg) | ![Pull and aim](docs/reports/shots/ip-m0-pull.jpg) | ![Counting in the rain](docs/reports/shots/ip-m2-pull.jpg) |
| ![Landing](docs/reports/shots/al-m0-landing.jpg) | ![Finale loop](docs/reports/shots/al-m2-loop.jpg) | ![Session done](docs/reports/shots/al-done.jpg) |

## Ages and topics (4 chapters per session, easiest first; one weather each)
| age | chapters |
|---|---|
| 3 | colours · shapes · big & small · animals |
| 4 (default) | colours · shapes · counting 1–5 (fly to 1, then 2, then 3 — or "the sign with 4 starfish") · animal homes |
| 5 | shapes with mixed colours · counting 1–10 · capital letters · animal homes |
| 6 | capital ↔ small letters · first letter of a word · adding within 10 · counting to 12 |
| 7+ | adding within 20 · taking away within 10 · first letter · odd & even |

## How to play
- Listen to Coco (or read the speech bubble). **Put a finger on the rocket, pull it back away from the island you want, and
  let go.** The dotted arc turns gold when it points at an island (the aim help is generous: ±70° at age 3, ±40° at 4).
  Or simply **tap the island** — the band pulls itself back and the rocket flies.
- Right → "Whee!", the rocket lands and Coco names it ("A red kite!"). A round has 2–4 flights; before each later one Coco says
  what comes next ("Next: red!").
- A wrong island: it wobbles (a pulled rocket lands there, the thing shakes "no-no" and the rocket bounces home); Coco kindly
  names what it was and repeats the goal. A release that points at no island just plops back — not a mistake. A tap on the
  rocket without pulling shows a little hand doing the pull.
- After two misses the right island glows and a hand points at it; no losing, no timers. Stars: 3 / 2 / 1 per round.
- After 4 rounds: **Talk time** — one question with 2–3 picture answers (tap, or say the answer if the mic is on).
- Surprises (one round per chapter, never a mistake): a **parrot** perches by the beach, a **dolphin** leaps across the lagoon
  (tap: a flip), and under the rainbow a school of **little fish** jumps into a heart when tapped. At the end Coco dances on the
  beach under her finished treasure map.

## On iPhone / iPad
1. Open the link in Safari and tap once (iOS only allows sound after the first touch).
2. Sound is loud by default and plays through the media volume; adjust it in settings or with − / + in the pause menu.
3. Works in portrait and landscape and respects the notch / safe areas. Turning the device mid-pull lets the rocket spring
   back safely.
4. Optional: **Share → Add to Home Screen** for a full-screen icon with no browser bars.

### Vietnamese voice
Coco speaks English or Vietnamese (toggle on the title, or in the parent settings). On iPhone / iPad the Vietnamese voice is
**Linh**; if you hear no Vietnamese, turn it on in **Settings › Accessibility › Spoken Content › Voices › Vietnamese**. The
"answer by talking" mic needs Siri & Dictation on and a network, and is unavailable in Add-to-Home-Screen mode — tapping the
picture always works.

## Parent settings (hold the ⚙ gear for 2 seconds)
Age 3–7+, language English / Tiếng Việt, the child's name (Coco uses it in praise), volume, sound effects, music, Coco's
voice, answer by talking. Everything is saved on the device (`localStorage`, prefix `cr:`); nothing leaves it, and the game
needs no network after it loads.

## Developer notes
- Pure HTML5 canvas + plain JavaScript on `window.CR`, classic `<script>` files, no build step. Original SVG / canvas art
  and synthesized WebAudio sound only.
- The module contract is `docs/DESIGN.md`; tuned numbers, the slingshot, events and the render contract are in
  `docs/MECHANICS.md`; the voice / language / input contract is `docs/VOICE.md`; art notes in `docs/reports/art_*.md`;
  integration decisions and screenshots in `docs/reports/integration.md` and `docs/reports/screens/`.
- Tests: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/isle_art.test.js && node tests/e2e/smoke.js && node tests/e2e/functional.js`
  (the e2e suites need Chromium + Playwright; every touch is a real CDP touch event, slingshot pulls included).
  Screenshots: `node tests/visual/report_shots.js` (→ `docs/reports/screens/`, git-ignored; 6 small ones in `docs/reports/shots/`), `node tests/e2e/screens.js` (→ `tests/out/screens/`).
  `tests/sim/` holds the headless playtest simulations.
- App icons: `node tools/render_icons.js` renders `game/assets/default/icon.svg` to `game/assets/icons/*.png`.
