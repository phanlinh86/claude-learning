# Bibo's City Rocket · Tên Lửa Thành Phố Của Thỏ Bibo

A gentle rocket-flight learning game for children aged 3–7 (default 4). Bibo, a little cream bunny in a pilot helmet (her
long ears poke through two holes) and a caramel scarf, keeps a tin toy rocket on the roof of her apartment building on a busy
city street. Little **floating rooftops** rise up behind the shops and hover over the street, each with something on it: a red
kite, a blue umbrella, a shop sign with 4 carrots, a little duck. "Let's fly! Fly to the RED one!" The child taps the right
rooftop — the rocket turns towards it and sputters ("Three, two, one, go!") — and Bibo flies there herself: the rocket lifts off,
swoops along a smooth curve and settles onto it. The other rooftops sink back behind the shops, the thing floats into a round
**paper lantern** on the string hanging from Bibo's balcony, and the visited rooftop shrinks to a glowing stepping stone. The
rocket stays where it landed and hops on to the next one, leaving a dotted **sparkle trail** across the sky. After the last
flight the trail lights up stop by stop while the lanterns are counted, Bibo **loops-the-loop** home and sparkles burst over
the city. Spring blossoms → summer sun → autumn leaves → winter snow.

Made on 2026-12-22 with `/build-education-game random 4` (mechanic family *path*; see `REQUIREMENT.md`). Built on the engine of
Bobo's Jungle Rocket (`../bear-jungle-rocket/`), re-themed with new art, words, sounds and seasons.

**Play:** https://phanlinh86.github.io/claude-learning/projects/education-game/bunny-city-rocket/game/

## Ages and topics (4 chapters per session, easiest first; one season each)
| age | chapters |
|---|---|
| 3 | colours · shapes · big & small · animals |
| 4 (default) | colours · shapes · counting 1–5 (fly to 1, then 2, then 3 — or "the sign with 4 carrots") · animal homes |
| 5 | shapes with mixed colours · counting 1–10 · capital letters · animal homes |
| 6 | capital ↔ small letters · first letter of a word · adding within 10 · counting to 12 |
| 7+ | adding within 20 · taking away within 10 · first letter · odd & even |

## How to play
- Listen to Bibo (or read the speech bubble) and **tap the floating rooftop** with what she asks for. One right isle per flight;
  a round has 2–4 flights, and before each later flight Bibo says what comes next ("Next: red!").
- Right → Bibo names it ("A red kite!"), counts down and flies there. One tap is enough: nothing to hold or repeat.
- A wrong rooftop just **wobbles**; Bibo kindly names what it was and repeats the goal. A tap on the sky is a little soft tick.
  Tap Bibo and she giggles ("Hop, hop!") and asks again.
- After two misses the right rooftop glows and a ghost hand taps it; no losing, no timers. Stars: 3 / 2 / 1 per round.
- After 4 rounds: **Talk time** — one question with 2–3 picture answers (tap, or say the answer if the mic is on).
- Surprises (one round per chapter, never a mistake): a **pigeon** lands on Bibo's roof and coos, a **squirrel** swings across
  the overhead street wire, and in winter a swirl of **snowflakes** makes a heart when tapped. At the end Bibo dances under a
  string of every lantern she lit.

## On iPhone / iPad
1. Open the link in Safari and tap once (iOS only allows sound after the first tap).
2. Sound is loud by default and plays through the media volume; adjust it in settings or with − / + in the pause menu.
3. Works in portrait and landscape, respects the notch / safe areas.
4. Optional: **Share → Add to Home Screen** for a full-screen icon with no browser bars.

### Vietnamese voice
Bibo speaks English or Vietnamese (toggle on the title, or in the parent settings). On iPhone / iPad the Vietnamese voice is
**Linh**; if you hear no Vietnamese, turn it on in **Settings › Accessibility › Spoken Content › Voices › Vietnamese**. The
"answer by talking" mic needs Siri & Dictation on and a network, and is unavailable in Add-to-Home-Screen mode — tapping the
picture always works.

## Parent settings (hold the ⚙ gear for 2 seconds)
Age 3–7+, language English / Tiếng Việt, the child's name (Bibo uses it in praise), volume, sound effects, music, Bibo's
voice, answer by talking. Everything is saved on the device (`localStorage`, prefix `bc:`); nothing leaves it, and the game
needs no network after it loads.

## Developer notes
- Pure HTML5 canvas + plain JavaScript on `window.BC`, classic `<script>` files, no build step. Original SVG / canvas art
  and synthesized WebAudio sound only.
- The module contract is `docs/DESIGN.md`; tuned numbers, events and the render contract are in `docs/MECHANICS.md`; the
  voice / language / input contract is `docs/VOICE.md`; art notes in `docs/reports/art_*.md`; integration decisions in
  `docs/reports/integration.md`.
- Tests: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/isle_art.test.js && node tests/e2e/smoke.js && node tests/e2e/functional.js`
  (the e2e suites need Chromium + Playwright). Screenshots for visual QA: `node tests/e2e/screens.js` (→ `tests/out/screens/`,
  every key moment × 4 seasons × 4 device shapes with notch insets). `tests/sim/` holds the headless playtest simulations.
- App icons: `node tools/render_icons.js` renders `game/assets/default/icon.svg` to `game/assets/icons/*.png`.
