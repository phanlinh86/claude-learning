# Visual QA — Mika's Garden Rocket (2027-01-02, garden re-theme)

Report-only pass. Nothing under `game/` was changed.

**Screenshots used**
- `node tests/e2e/screens.js` (EN): `tests/out/screens_en/`
- `GAME_LANG=vi node tests/e2e/screens.js` (VI): `tests/out/screens_vi/` (the latest run is also in `tests/out/screens/`)
- `tests/visual/{capture,topics,bubble_fit,wipes,extras}.js`: `docs/reports/visual/`
- New report-only probes:
  - `tests/visual/petals.js` measures the real flower size while the bot plays (ages 3–7 × 4 devices × 2 seeds) and writes `docs/reports/visual/petals.json`.
  - `tests/visual/rainprobe.js` counts rain streaks and their alpha per season.
- Contact sheets: `tests/out/vq/*.jpg`. The crops used as evidence are in `docs/reports/visual/garden/`.
- No console or page errors in any run. `capture.js` times out on chapter m3 for ip: at speed 2 the bot ends the session (mode `done`) before the finale it waits for. This is a fault in the script, not the game, and the m3 finale and loop are covered by `screens.js`.

**What passes**
- The flowers read as giant garden flowers (pale petals, honey disc, sage stem with leaves), and things stand clearly on the disc.
- In play, stems come up from behind the hedge on all 4 device shapes (no stem drawn over the hedge or fence).
- The rocket docks beside the thing, and the thing hops (`garden/dock.jpg`).
- The half-closed golden stone buds read well.
- Jars show their icons, and colour things glow in that colour.
- Robin on the shed-roof ridge, possum on the washing line, winter snowflakes, and the 4 season wipes (petals, sun sparkles, leaves, snowflakes) are all correct. Chapter banners hang from the line.
- Winter snow caps show on the hedge, fence, pots, shed and the flowers' back petals.
- The title and the icon (svg, 192, 512, apple-touch) show the koala and the watering-can rocket. No city or bunny art or words appear in any UI string (EN or VI).
- `bubble_fit`: 0 overflows in 1222 lines.
- Notch insets are respected: the HUD and bubble stay inside the safe area, and `petals.json` shows no overlap with the HUD or bubble.

## P1

### P1-1 Floating stems on the title screen and the done screen
- **Screenshot:** `docs/reports/visual/garden/title-stems.jpg`
  - From `tests/out/screens_en/ipad-portrait-title.png`: the star flower's stem ends in mid-air around y≈640 of 1180 logical px, far above the hedge.
  - From `iphone-landscape-title.png`: the duck flower's stem stops in the sky.
- **Screenshot:** `garden/done-al.jpg` (`ipad-landscape-done.png`): the golden buds' stems end about 15 px above the hedge line.
- **Cause:** `render.js` `_titleScene` and `_doneScene` call `P.drawIsle` without `stem`, so the stem falls back to `0.55·S`. Only the in-play path (render.js:443) passes a stem.
- **Fix:**
  - In `_titleScene`, pass `stem: Math.max(0, L.canopyY + 40 - (m.y + bob))` to `drawIsle`, plus `snow: this._amb && this._amb.snow`.
  - In `_doneScene`, pass `stem: Math.max(0, (L.canopyY + 40 - m.y) / 0.62)`, because the head is drawn at `scale(0.62)`.

### P1-2 Flowers overlap each other, run off the screen edges and cover the robin perch and jar string
- **Cause:** the world places flowers using an S-wide footprint (`world.js` `isleFoot`: `x − 0.5·S … x + 0.5·S`). The art is much wider: `IsleArt.isleBox(S)` gives petals at ±0.82·S, so 1.64·S across. This affects all 4 device shapes.
- **Measured** (`docs/reports/visual/petals.json`, worst overlap in px):

  | Overlap | iPhone portrait | iPhone landscape | iPad portrait | iPad landscape |
  |---|---|---|---|---|
  | flower × flower | 46 | 81 | 38 | 51 |
  | stone bud × flower | 50 | 50 | 24 | 36 |
  | petals off the screen edge | 19 | 16 | 4 | 7 |
  | flower × robin perch | 50 | — | 18 | — |
  | flower × jar string (vineBox) | 27 | — | 4 | — |
  | flower × Mika's home | 4 | 16 | 10 | 13 |

- **Screenshots:**
  - `garden/z-topics-ov.jpg`: 10−3 / 9−3 / 6−2 petals overlap; the sheep and duck flowers overlap; the 8-strawberry flower is cut by the left edge; the purple flower sits over the pergola post.
  - `garden/z-ip-left.jpg` (`screens_en/iphone-portrait-m3-lantern.png`, `iphone-portrait-m2-lantern.png`, `iphone-portrait-m3-play.png`): petals pass over the washing-line post and off-screen.
- **Fix (world plus art, together):**
  1. `world.js` `isleFoot`: use the art's width. Add `CONFIG.isleFootK = 0.75` and return `{ x: x − K·S, w: 2·K·S, … }`.
  2. `isle_art.js`: change `PLEN` from 34 to 30 so the open petals reach about ±0.74·S. Update `isleBox` to `x0/x1 = ∓75·k` to match, and update `isle_art.test.js`.
  3. `render.js` `_propIsles`: use the same K for the title and done props. Today it uses `x − 0.5·S`, which is why the title flower's petals sit on the shed in iPhone landscape.
  4. Re-run `tests/unit/run.js`. The fit test must still pass: S already steps down to 140 when 3 flowers don't fit, and the phone-portrait ×1.15 may need to drop to ×1.05.
  5. Re-run `node tests/visual/petals.js`. The target is 0 for every overlap key.

## P2

### P2-1 Rain is almost invisible on a "rainy-day" garden
- **Screenshots:** `garden/rain2.png` (iPad portrait, autumn drizzle) and `garden/rain.jpg`.
- **Measured** (`rainprobe.js`): autumn has 43 streaks at a mean alpha of 0.18. Spring showers reach 24 streaks at alpha 0.18. They are drawn near-white `rgba(236,246,252)` on pale peach and blue skies, so you barely see them.
- **Fix:**
  - `render.js` `_rainP`: use a blue-grey stroke `#9DB4C8` for back streaks (keep `#E6F1F8` only for front streaks), and set `lineWidth` to 2.6.
  - `weather.js`: set `RAIN_ALPHA = [0.24, 0.35]` and `RAIN_PER` from 100 to 130. The `RAIN_CAP` of 60 and the alpha ceiling of 0.35 stay, so things are never hidden.

### P2-2 README.md and the project CLAUDE.md are still "Mika's City Rocket"
- Both still say cream bunny, rooftops, paper lanterns and prefix `bc:`.
- README.md is what GitHub shows, so it must be rewritten to the garden, koala and watering-can theme.
- Code comments also still say city: `main.js:2`, `main.js:332` ("Hello spring in the city!"), `render.js:47`, and `audio.js` (`tram()` is now unused).

## P3

### P3-1 The parked rocket doesn't show the spout
- **Screenshot:** `garden/zooms.jpg` (left two images): in the parked `'cone'` frame the handle shows but no spout, so it reads as "zinc rocket with a handle".
- **Fix:** in `render.js` `_noseCone`, or in `rocket_front.svg`, draw the curved spout on the right side with a brass rose tip, the same as in flight (zooms 3–4).

### P3-2 Yellow things have low contrast against the honey disc
- Yellow `#FFD23F` against the disc `#F2E3B8` is 1.13:1, and its dark outline `#C99A12` is 2.0:1. DESIGN wants ≥ 3:1. Every other colour's dark outline is ≥ 3.1:1.
- It still reads, because the thing stands up against the sky (`garden/z-yellow.png`).
- **Fix:** in `isle_art.js`, draw a soft contact ring `#D2BC84` at alpha 0.55 (rx 0.3·S) under the thing on the disc, or darken the yellow outline for things to `#9E7A0C`.

### P3-3 The winter snowflake swirl is low contrast
- **Screenshot:** `garden/surpr-zoom.jpg`, right: white flakes with a pale-blue glow on a snowy pale sky.
- **Fix:** in the snowflakes draw, raise the glow to `#A9C8E6` at 0.5 and add a thin `#8FB0CF` outline.

### P3-4 Long Vietnamese lines shrink to about 10 CSS px on iPhone portrait
- **Screenshot:** `garden/z-vi-small.png` (the a6 "initial" prompt). They fit, and the voice reads them.
- **Fix:** add a shorter VI variant for `goal.initial` in `i18n.js`, for example "Chữ C! Bé tìm bạn bắt đầu bằng chữ C nhé!".

### P3-5 The "flower" thing on a giant flower is a little confusing
- A flower standing on a flower (colour rounds) can confuse a 3-year-old.
- **Fix (optional):** keep the obj, but make the thing visually distinct: a potted flower, drawn in `drawThing` in `isle_art.js`.
