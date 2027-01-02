# Mika's Garden Rocket · Tên Lửa Vườn Nhà Của Gấu Túi Mika

A gentle rocket-flight learning game for children aged 3–7 (default 4). Mika, a little grey koala in an upturned flower-pot
helmet and a teal scarf, keeps a zinc **watering-can rocket** on the tree-stump deck of her cosy back garden. **Giant flowers**
grow up on springy stems from behind the hedge, each with something on its golden middle: a red watering can, a blue rain boot,
a plant label with 4 strawberries, a little duck. "Let's fly! Fly to the RED one!" The child taps the right flower — the rocket
turns towards it and sputters ("Three, two, one, go!") — and Mika flies there herself: the rocket lifts off, swoops along a
smooth curve and settles beside the thing while the flower dips on its stem and springs back. The other flowers fold up and duck
behind the hedge, the thing floats into a little **glass jar lantern** on the garden string by the potting shed, and the visited
flower closes into a glowing bud — a stepping stone. The rocket hops on to the next one, leaving a dotted **sparkle trail**.
After the last flight the trail lights up stop by stop while the jars are counted, Mika **loops-the-loop** home and sparkles
burst over the garden. Spring showers → summer sun → autumn drizzle and leaves → winter snow.

Made on 2027-01-02 with `/build-education-game random 4` (mechanic family *path*; see `REQUIREMENT.md`). Built on the engine of
Bibo's City Rocket (`../bunny-city-rocket/`), re-themed with new art, words, sounds, flowers and rain.

**Play:** https://phanlinh86.github.io/claude-learning/projects/education-game/koala-garden-rocket/game/

## Ages and topics (4 chapters per session, easiest first; one season each)
| age | chapters |
|---|---|
| 3 | colours · shapes · big & small · animals |
| 4 (default) | colours · shapes · counting 1–5 (fly to 1, then 2, then 3 — or "the label with 4 strawberries") · animal homes |
| 5 | shapes with mixed colours · counting 1–10 · capital letters · animal homes |
| 6 | capital ↔ small letters · first letter of a word · adding within 10 · counting to 12 |
| 7+ | adding within 20 · taking away within 10 · first letter · odd & even |

## How to play
- Listen to Mika (or read the speech bubble) and **tap the giant flower** with what she asks for. One right flower per flight;
  a round has 2–4 flights, and before each later flight Mika says what comes next ("Next: red!").
- Right → Mika names it ("A red watering can!"), counts down and flies there. One tap is enough: nothing to hold or repeat.
- A wrong flower just **wobbles** on its stem; Mika kindly names what it was and repeats the goal. A tap on the sky is a little soft tick.
  Tap Mika and she giggles ("Hehe! Hmm-hmm!") and asks again.
- After two misses the right flower glows and a ghost hand taps it; no losing, no timers. Stars: 3 / 2 / 1 per round.
- After 4 rounds: **Talk time** — one question with 2–3 picture answers (tap, or say the answer if the mic is on).
- Surprises (one round per chapter, never a mistake): a **robin** lands on the potting-shed roof and sings, a **possum** swings along
  the washing line, and in winter a swirl of **snowflakes** makes a heart when tapped. At the end Mika dances under a
  string of every jar she lit.

## On iPhone / iPad
1. Open the link in Safari and tap once (iOS only allows sound after the first tap).
2. Sound is loud by default and plays through the media volume; adjust it in settings or with − / + in the pause menu.
3. Works in portrait and landscape, respects the notch / safe areas.
4. Optional: **Share → Add to Home Screen** for a full-screen icon with no browser bars.

### Vietnamese voice
Mika speaks English or Vietnamese (toggle on the title, or in the parent settings). On iPhone / iPad the Vietnamese voice is
**Linh**; if you hear no Vietnamese, turn it on in **Settings › Accessibility › Spoken Content › Voices › Vietnamese**. The
"answer by talking" mic needs Siri & Dictation on and a network, and is unavailable in Add-to-Home-Screen mode — tapping the
picture always works.

## Parent settings (hold the ⚙ gear for 2 seconds)
Age 3–7+, language English / Tiếng Việt, the child's name (Mika uses it in praise), volume, sound effects, music, Mika's
voice, answer by talking. Everything is saved on the device (`localStorage`, prefix `kg:`); nothing leaves it, and the game
needs no network after it loads.

## Developer notes
- Pure HTML5 canvas + plain JavaScript on `window.KG`, classic `<script>` files, no build step. Original SVG / canvas art
  and synthesized WebAudio sound only.
- The module contract is `docs/DESIGN.md`; tuned numbers, events and the render contract are in `docs/MECHANICS.md`; the
  voice / language / input contract is `docs/VOICE.md`; art notes in `docs/reports/art_*.md`; integration decisions in
  `docs/reports/integration.md`.
- Tests: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/isle_art.test.js && node tests/e2e/smoke.js && node tests/e2e/functional.js`
  (the e2e suites need Chromium + Playwright). Screenshots for visual QA: `node tests/e2e/screens.js` (→ `tests/out/screens/`,
  every key moment × 4 seasons × 4 device shapes with notch insets). `tests/sim/` holds the headless playtest simulations.
- App icons: `node tools/render_icons.js` renders `game/assets/default/icon.svg` to `game/assets/icons/*.png`.
