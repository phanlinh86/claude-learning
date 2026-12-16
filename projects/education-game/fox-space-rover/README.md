# Rin's Moon Rover · Cáo Rin Lái Xe Vũ Trụ

A gentle "drive it there" learning game for children aged 3–7 (default 4). Rin, a baby fox astronaut in a bubble helmet,
runs the delivery rover on a little planet. *Beep!* — a red moon gem floats out of her rocket base into the rover's tray.
"Drive it to the RED dome!" The child holds the rover and **drives it with a finger along the glowing moon road** — at the
fork, which way? — to the right dome. The rover can never leave the road; it floats up over crater bumps in the low gravity
and lands softly, moon dust hangs in the air and its antenna ball wobbles on a spring. The airlock slides open, a friend
comes out to say thank you, the dome lights up and its antenna puffs little hearts. When every parcel is delivered Rin howls
"Awoo!" and waves her sparkler wand. Four chapters on four little planets: Blossom (spring), Sunny (summer), Leafy (autumn)
and Snowy (winter).

Made on 2026-12-16 with `/build-education-game random 4` (mechanic family *path*, "maze ride"; see `REQUIREMENT.md`).
Code base: `../elephant-bakery-delivery/` (Tupi's Bakery Delivery), fully re-themed.

**Play:** https://phanlinh86.github.io/claude-learning/projects/education-game/fox-space-rover/game/

## Ages and topics (4 chapters per session, easiest first; one planet each)
| age | chapters |
|---|---|
| 3 | colours · shapes · big & little · animals (take the cow to her friend) |
| 4 (default) | colours · shapes · counting 1–5 (the stars are counted aloud as they hop into the rover → the dome with that number) · animal homes (take the penguin home) |
| 5 | shapes with mixed colours · counting 1–8 · capital letters · animal homes |
| 6 | capital ↔ small letters · first letter of a word · adding within 10 · counting to 12 |
| 7+ | first letter · adding within 20 · taking away within 10 · odd & even |

## How to play
- Listen to Rin (or read the speech bubble), **hold the rover and drive it along the road** to the dome she asks for. For
  the youngest, a tap on a dome (or on the road) drives there too; a tap on the rover makes it beep and Rin asks again.
- Right dome → the friend says thank you, the dome lights up; the rover drives back to base for the next parcel.
- A wrong dome just **shakes its head kindly**; Rin names the dome, repeats the goal and the rover backs up to the fork.
- After two misses the right road glows and a ghost hand drives along it; no losing, no timers. Stars: 3 / 2 / 1 per round.
- After 4 rounds: **Talk time** — one question with 2–3 picture answers (tap, or say the answer if the mic is on).
- Surprises (one round per chapter, never a mistake): a tiny **robot** peeks out of a crater, a smiling **shooting star**
  drops by and loops, on Snowy Planet big **snowflakes** float down.

## On iPhone / iPad
1. Open the link in Safari and tap once (iOS only allows sound after the first tap).
2. Sound is loud by default and plays through the media volume; adjust it in settings or with − / + in the pause menu.
3. Works in portrait and landscape, respects the notch / safe areas. In the pause menu, **hold** Home for 1 s to leave.
4. Optional: **Share → Add to Home Screen** for a full-screen icon with no browser bars.

### Vietnamese voice
Rin speaks English or Vietnamese (toggle on the title, or in the parent settings). On iPhone / iPad the Vietnamese voice is
**Linh**; if you hear no Vietnamese, turn it on in **Settings › Accessibility › Spoken Content › Voices › Vietnamese**. The
"answer by talking" mic needs Siri & Dictation on, and is unavailable in Add-to-Home-Screen mode — tapping always works.

## Parent settings (hold the ⚙ gear for 2 seconds)
Age 3–7+, language English / Tiếng Việt, the child's name, volume, sound effects, music, Rin's voice, answer by talking.
Everything is saved on the device (`localStorage`, prefix `mr:`); nothing leaves it, and the game needs no network after it loads.

## Developer notes
- Pure HTML5 canvas + plain JavaScript on `window.MR`, classic `<script>` files, no build step. Original SVG / canvas art
  and synthesized WebAudio sound only. Shell and road world from `../elephant-bakery-delivery/`.
- Contracts: `docs/DESIGN.md` (modules), `docs/MECHANICS.md` (the world's real API, CONFIG, events, render contract,
  playtest numbers), `docs/VOICE.md` (voice / language / input, event → line table). Art notes in `docs/reports/art_*.md`;
  QA and playtest reports in `docs/reports/`.
- Tests: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/house_art.test.js && node tests/e2e/smoke.js`;
  full: `node tests/e2e/functional.js` (4 device shapes, real CDP touch drags, 10 bot sessions). Visual QA screenshots:
  `node tests/visual/shots.js`. Headless playtests: `node tests/sim/hs_moon.js`, `tests/sim/hs_playtest.js`, `tests/sim/hs_feel.js`, real page `tests/sim/hs_touch.js`.
- App icons: `node tools/render_icons.js`.
