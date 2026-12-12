# Functional QA report — Miu's Kitchen Band (2026-12-12)

Report-only run. Game code, assets and docs were not changed. Only `tests/e2e/functional.js` was edited, to fix stale
expectations left over from the ice band and to add coverage for the kitchen.

## Results

| suite | result |
|---|---|
| `node tests/e2e/functional.js` (4 devices: iPhone 393×852@3 and 852×393, iPad 820×1180 and 1180×820 @2, isMobile + hasTouch, real CDP touch) | **106 / 106 device tests pass** (portrait devices 37 tests each, landscape devices 17 each) |
| same, full bot sessions (ages 3–7 × EN/VI, 10 sessions) | **10 / 10 pass**, 0 console errors, 0 page errors, 0 HTTP ≥ 400 |
| `node tests/unit/run.js` | 57 / 57 pass (81 s) |
| `node tests/unit/i18n_voice.test.js` | 46 141 checks; **flaky**: fails 1 check in about 1 of 4 runs (see P3-1) |
| `node tests/unit/drum_art.test.js` | 6 725 / 6 725 pass |
| `node tools/check_kitchen.js` | 55 440 checks, kitchen invariant OK |
| `node tests/e2e/smoke.js` | 2 / 2 pass |

Covered by the functional suite:
- Boot and title screen.
- Language switch, EN → VI → EN.
- Parent gate: a short tap does not open it, a 2 s hold does.
- Settings persist across a reload. URL flags are never saved.
- The volume slider value persists.
- The audio chain exists (`KB.debug` gains).
- Real touch input:
  - a tap on the right pot, a tap on a wrong pot, and a miss
  - rim and brush taps, swipes, and a second finger (ignored)
- Beat mode at age 4:
  - tapping the big pot N times
  - the 0.2 s double-tap guard
  - the beatListen window
  - the nudge, and rotating the screen mid-count
- Animals chapter: "Who says quack? Tap the duck!".
- Talk time answered by tap.
- Pause and resume, and pausing when the page is hidden.
- Rotating mid-round, including while pots are bouncing: pots stay inside the screen and the gesture is cancelled cleanly.
- Surprises: the chick, the robin, and soap bubbles in chapter 4. Each can be tapped. A tapped bubble pops and is gone within 0.8 s.
- Rain drawn only inside the window panes (new test `rain_panes`).
- Weather across the chapters: sunny → breezy (leaves) → rain → rainbow.
- Every asset request succeeds.

## Bugs

No P1 bugs. Gameplay, input, voice, persistence and asset loading are all correct on every device tested.

### P2-1 — README is still the ice-band README, and its play link opens the wrong game
- `README.md:1-15`: the title is "Miu's Ice Band · Ban Nhạc Băng Của Cánh Cụt Miu" and the text describes a penguin, ice floes and arctic animals.
- `README.md:15`: **Play:** points to `.../penguin-ice-band/game/`.
- Further down, `README.md:51` says `cd .../penguin-ice-band` and `README.md:59` says `node tools/check_sea.js`. That file no longer exists.
- Repro: open README.md and follow the Play link. The penguin game opens.
- Fix: rewrite the README for the kitchen band:
  - the play link must be `.../education-game/kitten-kitchen-band/game/`
  - the test list must use `tools/check_kitchen.js`
  - describe the pots, shelves, farm animals and Miu the kitten.

### P2-2 — The project CLAUDE.md describes the ice band
- `CLAUDE.md:1-40`: the title, goal and stack all describe the penguin, floes and arctic animals.
- `CLAUDE.md:31`: tells you to run `node tools/check_sea.js`, which is missing. It should be `tools/check_kitchen.js`.
- `CLAUDE.md:27`: says the surprises are a seal pup, a puffin and snowflakes. They should be a chick, a robin and soap bubbles.
- This misleads any later agent working in the folder.
- Fix: update it to DESIGN §K: kitten baker, pots on wall shelves, the bakery kitchen, farm animals, and `check_kitchen.js`.

### P3-1 — Flaky unit check in `tests/unit/i18n_voice.test.js:1267`
- The check `sayKey('p.animals', {animal:'duck'}, {lang:'vi'})` requires `/gõ nồi/i`.
- The third VI variant (`game/js/i18n.js:461`) is "Bé nghe nè: {sound}! Nồi của {animal} đâu rồi? Bé gõ nào!". It has "Nồi … gõ", not "gõ nồi".
- The variant is picked at random, so this check fails in about 1 of 4 runs (seen 2 times in 6 runs).
- Repro: `for i in 1 2 3 4; do node tests/unit/i18n_voice.test.js | tail -1; done`
- Fix (test side): change the regex to `/nồi/i`. Or make the variant say "… Bé gõ nồi nào!".

### P3-2 — The page meta description is still the ice band
- `game/index.html:12`: "boom the ice drum Miu the little penguin asks for — it bounces on its floating ice floe … arctic coast".
- Users see this in search results and share previews. The manifest description is already correct.
- Fix: reuse the manifest text, e.g. "Music learning game with Miu the kitten baker: bong the kitchen pot Miu asks for …".

### P3-3 — Leftover sea plumbing in main.js (harmless)
- `game/js/main.js:102-107` still calls `weather.setShore` and `weather.setSea` with `E.sea` (render.js:124 keeps a fake `sea` "for old readers").
- The comment says "rain splashes … on the shore band and the sea". The kitchen has no splashes, so these calls do nothing.
- Fix (optional cleanup): remove those calls and the comment, keeping only `setPanes`.

## Test-side notes (not game bugs)
- During the first run, `beat_count` on iPhone portrait failed once with "could not tap inside beatListen (0.90 s after the ask)". The machine was also running the unit suite at the time, which slowed it down. It passed on every quiet run, so this is a timing flake in the test, not a game bug. Run the e2e suite alone on the machine.

## Changes to `tests/e2e/functional.js` (test side only)
- **Stale ice-band expectations updated:**
  - `REQ_ASSETS` is now the chick, robin and particles (glint, mote, leaf, drop, drip, dust, sparkle), plus sun, rainbow, clouds and the env tiles.
  - The `BANNED` spoken words now match the kitchen:
    - cow, moo and cừu are allowed, because they are farm animals here.
    - These are now banned: penguin, seal, puffin, walrus, polar, floe, ice, snowflake, arctic and drum; in Vietnamese cánh cụt, hải cẩu, trống, băng and tuyết.
  - `animal_prompt` looks for a duck ("quack") instead of a seal ("arf").
  - Surprise line tables are checked against chick / gà con, robin / chim cổ đỏ and bubble / bong bóng.
  - Logo and page titles are checked against "Mèo Miu", "Ban Nhạc Nhà Bếp" and "Kitchen Band".
  - The VI bubble is checked for `nồi|bé`.
  - The breezy chapter is checked for `leaf` particles.
- **New checks:**
  - `rain_panes`, run on every device: in the rain chapter every `drop` and `drip` particle has `pane: true` and is drawn only while the window-pane clip is active. None is drawn in the room, the beads sit inside a pane, and there are no splash particles indoors.
  - In `surprise_fireflies`, a tapped soap bubble must pop: the bubble count drops by one and no tapped bubble is left after 0.8 s.
