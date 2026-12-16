# Functional QA — Rin's Moon Rover (2026-12-16)

Suite: `node tests/e2e/functional.js` (Playwright, `isMobile` + `hasTouch`, REAL CDP touch sequences on the canvas).
Devices: iPhone 393×852 @3 (portrait + 852×393 landscape), iPad 820×1180 @2 (portrait + 1180×820 landscape).
Exits 1 on any failure, any console / page error or any HTTP ≥ 400.

## Result: 94 / 94 passed, 0 failed

| Part | Pass | Fail | Time (2 CPUs) |
|---|---|---|---|
| Per-device tests (21 × 4 devices) | 84 | 0 | 899 s |
| Bot sessions (ages 3–7 × EN / VI, speed 8, to the Done screen) | 10 | 0 | 541 s |

Per-device tests: `boot_title`, `language` (EN ↔ VI), `parent_gate` (tap ✗, 1 s hold ✗, 2.3 s hold ✓), `settings_persist`
(age / lang / name / volume restored after reload; `?lang&age` URL flags never saved, even after a pause-menu volume save),
`volume_chain` (master → compressor −18 dB 4:1 → user gain; volume 0.8 restored), `drag_right`, `wrong_house` (wrong event +
kind line + reverse + back in play), `drag_offroad` (rover never leaves the road, 0.00 px), `tap_cart_honk` (honk, no drive, rover
moved < 4 px), `tap_house_autodrive` (tap on the dome → autoDrive → right), `count_chapter` (numbers + "Three stars!" said,
cargoCount = n, delivered by drag), `talk_time` (real tap on the right choice → +1 star → next chapter), `pause_resume` (world
frozen, touches through the pause screen ignored, drag after resume delivers), `visibility_pause` (hidden page → paused, drag
cancelled, audio suspended, waits on the pause menu), `rotate_mid_drag` (drag cancelled, rover on road + on screen, all domes on
screen, stale finger cannot re-grab, a new drag delivers), `second_finger`, `hud_bubble_taps`, plus the NEW re-theme tests:

- `space_words` — no bakery-era word (elephant, cupcake, cookie, bakery/baker, gingerbread, oven, voi, bánh, tiệm; whole-word,
  Unicode-aware) in EN or VI: all DOM text nodes (hidden screens included) + title / aria-label / alt / placeholder on the title,
  settings, play (colours + counting), pause screens; every I18N string table entry of both languages; the voice log; the manifest.
- `parcels` — `MR.TREATS`, `MR.HouseArt.TREATS`, `MR.I18N.TREATS` all equal `gem, planetball, rocket, lantern, balloon`; each draws
  (6–8 k opaque px), names "moon gem / viên đá mặt trăng", "planet ball / quả bóng hành tinh", "toy rocket / tên lửa đồ chơi",
  "star lantern / đèn lồng ngôi sao", "balloon / quả bóng bay"; colours round 0 is a moon gem.
- `antenna` — `cart.antennaRot` / `_pantennaRot` exist, rest ≈ 0, wobbles during a jerky real drag (max 0.29–0.47 rad, 10–21
  sign changes), never beyond the ±0.6 clamp, always finite.
- `surprises` — shooting star: a REAL tap → `birdTap`, no rover grab; loop-the-loop `bird.ly` min −52 (2 × 26 px), `|bird.lx|`
  max 26, `bird.spin` reaches 2π, all settle to 0, the loop stays on screen. Crater robot: a real tap → `mouseTap`.
- Bot sessions now also fail on any bakery word in the voice log or the Done-screen DOM.

Bot sessions (all reached Done, 0 console errors, 0 `undefined/NaN/{}` leaks, all lines in the right language, no settings saved
from URL flags): 15–16 rounds, 24–31 right, 2–7 wrong, 4 Talk times each, 4 surprises each. VI lines without diacritics are only
"Hai!" (correct Vietnamese for "two").

## Findings (none block release)

### P2 — README.md and the project CLAUDE.md are still the bakery game
- Repro: open `projects/education-game/fox-space-rover/README.md` — title "Rin's Bakery Delivery · Cáo Rin Giao Bánh Ngọt",
  "baby elephant baker … cupcake … oven … gingerbread house", and the **Play link points to
  `.../education-game/elephant-bakery-delivery/game/`** (line 14), i.e. the old game. `CLAUDE.md` lines 1–4 also describe the bakery.
- Not in the game DOM (so `space_words` passes) but it is what a parent / the EDUCATION_GAMES.md index sees.
- Fix: rewrite README (title, description, Play URL `.../education-game/fox-space-rover/game/`) and the CLAUDE.md Goal section
  from DESIGN §0.

### P3 — the crater robot tap still throws "biscuit crumbs"
- Repro: in play, spawn the robot (`w.surprise='mouse'; w._spawnSurprise()`) and tap it → `main.js:468`
  `weather.burst(e.x, e.y, { kind: 'crumbs', n: 5 })`; `weather.js:305` draws "biscuit crumbs" (CRUMBS palette).
- Fix: use `kind: 'stardust'` (exists, DESIGN §0.5) or tint the crumbs moon-pebble grey `#C9C2B6` and rename the comment.

### P3 — a tap on the rover / star while a line is still being spoken gives sound but no words
- Repro (probe, iPhone portrait): reach the first interactive moment, tap the rover within ≈ 0.3 s → honk sound, `stats.honks`+1,
  but no voice line; tapping after the prompt has finished says "Beep beep! Awoo!" + the question again (works). The star tap is
  the same (`main.js:469` needs `canInterrupt() && !speaking()`).
- This is by design (never cut the order), noting only so the playtester knows the silence is expected. Optional: queue the honk
  line after the current one instead of dropping it.

### P3 — DESIGN.md §6 still says VI title "Voi Rin … little elephant baker"
- §0.6 wins ("Cáo Rin", fox astronaut) and the game is right; only the doc. Fix: add "(superseded by §0.6)" to §6.

## Changes to the tests
- `tests/e2e/functional.js`: header / details renamed to the moon rover; new tests `space_words`, `parcels`, `antenna`,
  `surprises`; `BAKERY` word check + `domText()` helper; bot sessions also check bakery words in voice + DOM. No game code edited.
- Run a subset: `ONLY=iphone-portrait TESTS=space_words,antenna node tests/e2e/functional.js`; bots only: `BOT_ONLY=1 …`.
  Note: on this 2-CPU box the full suite takes ≈ 25 min sequentially (split into `SKIP_BOT=1` and `BOT_ONLY=1` runs in parallel).
