# Bobo's Jungle Rocket · Tên Lửa Rừng Xanh Của Gấu Bobo

A gentle rocket-flight learning game for children aged 3–7 (default 4). Bobo, a little sun bear in a cream aviator cap with
goggles and a teal scarf, has built a bamboo rocket in his jungle treehouse. Little **sky-isles** float up out of the
treetops, each with something on it: a red kite, a blue drum, a sign with 4 coconuts, a little monkey. "Let's fly! Fly to the
RED one!" The child taps the right isle — the rocket turns towards it and sputters ("Three, two, one, go!") — and Bobo flies
there himself: the rocket lifts off, banks along a smooth curve and settles onto the isle. The other isles sink back into the
leaves, the thing floats into a **leaf lantern** on the garland vine of the treehouse, and the visited isle shrinks to a
glowing stepping stone. The rocket stays where it landed and hops on to the next isle, leaving a dotted **firefly trail**
across the sky. After the last flight the trail lights up stop by stop while the lanterns are counted, Bobo **loops-the-loop**
home and the fireflies burst. Morning → noon → sunset → starry night.

Made on 2026-12-01 with `/build-education-game random 4` (mechanic family *path*; see `REQUIREMENT.md`).

**Play:** https://phanlinh86.github.io/claude-learning/projects/education-game/bear-jungle-rocket/game/

## Ages and topics (4 chapters per session, easiest first; one time of day each)
| age | chapters |
|---|---|
| 3 | colours · shapes · big & small · animals |
| 4 (default) | colours · shapes · counting 1–5 (fly to 1, then 2, then 3 — or "the sign with 4 coconuts") · animal homes |
| 5 | shapes with mixed colours · counting 1–10 · capital letters · animal homes |
| 6 | capital ↔ small letters · first letter of a word · adding within 10 · counting to 12 |
| 7+ | adding within 20 · taking away within 10 · first letter · odd & even |

## How to play
- Listen to Bobo (or read the speech bubble) and **tap the floating isle** with what he asks for. One right isle per flight;
  a round has 2–4 flights, and before each later flight Bobo says what comes next ("Next: red!").
- Right → Bobo names it ("A red kite!"), counts down and flies there. One tap is enough: nothing to hold or repeat.
- A wrong isle just **wobbles**; Bobo kindly names what it was and repeats the goal. A tap on the sky is a little leaf tick.
  Tap Bobo and he giggles ("Hehe! Rawr!") and asks again.
- After two misses the right isle glows and a ghost hand taps it; no losing, no timers. Stars: 3 / 2 / 1 per round.
- After 4 rounds: **Talk time** — one question with 2–3 picture answers (tap, or say the answer if the mic is on).
- Surprises (one round per chapter, never a mistake): a **toucan** lands on the treehouse, a **gibbon** swings across on a
  liana, and at night a swarm of **fireflies** makes a heart when tapped. At the end Bobo dances under a garland of every
  lantern he lit.

## On iPhone / iPad
1. Open the link in Safari and tap once (iOS only allows sound after the first tap).
2. Sound is loud by default and plays through the media volume; adjust it in settings or with − / + in the pause menu.
3. Works in portrait and landscape, respects the notch / safe areas.
4. Optional: **Share → Add to Home Screen** for a full-screen icon with no browser bars.

### Vietnamese voice
Bobo speaks English or Vietnamese (toggle on the title, or in the parent settings). On iPhone / iPad the Vietnamese voice is
**Linh**; if you hear no Vietnamese, turn it on in **Settings › Accessibility › Spoken Content › Voices › Vietnamese**. The
"answer by talking" mic needs Siri & Dictation on and a network, and is unavailable in Add-to-Home-Screen mode — tapping the
picture always works.

## Parent settings (hold the ⚙ gear for 2 seconds)
Age 3–7+, language English / Tiếng Việt, the child's name (Bobo uses it in praise), volume, sound effects, music, Bobo's
voice, answer by talking. Everything is saved on the device (`localStorage`, prefix `bj:`); nothing leaves it, and the game
needs no network after it loads.

## Developer notes
- Pure HTML5 canvas + plain JavaScript on `window.BJ`, classic `<script>` files, no build step. Original SVG / canvas art
  and synthesized WebAudio sound only.
- The module contract is `docs/DESIGN.md`; tuned numbers, events and the render contract are in `docs/MECHANICS.md`; the
  voice / language / input contract is `docs/VOICE.md`; art notes in `docs/reports/art_*.md`; integration decisions in
  `docs/reports/integration.md`.
- Tests: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/isle_art.test.js && node tests/e2e/smoke.js && node tests/e2e/functional.js`
  (the e2e suites need Chromium + Playwright). Screenshots for visual QA: `node tests/e2e/screens.js` (→ `tests/out/screens/`,
  every key moment × 4 moods × 4 device shapes with notch insets). `tests/sim/` holds the headless playtest simulations.
- App icons: `node tools/render_icons.js` renders `game/assets/default/icon.svg` to `game/assets/icons/*.png`.
