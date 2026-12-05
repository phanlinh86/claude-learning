# Visual QA: Pudi's Peekaboo Bakery (2026-12-05)

**What I ran:** `node tests/visual/screens.js`, rewritten for the bakery. It covers:
- 4 devices (iPhone 393×852 and 852×393 at @3, iPad 820×1180 and 1180×820 at @2), each with notch / home-bar insets emulated through `--sa-*`.
- English and Vietnamese.
- Every screen: title, settings, chapter banner, morning round, peek, hidden, wrong giggle, leap mid-air, frosted cupcake, hint, hedgehog, sparrow, pause, party ask, party wave, bell, noon shapes, sunset chips, chip count, night animals with stars, Talk time, Talk right, chapter-done banner, session done.
- Every pool topic for ages 3–7 on all 4 devices in both languages.
- 5 colour-critical rounds on each of the 4 moods.

**Output:** 472 screenshots in `tests/out/visual/`, plus measurements in `geometry-*.json` and `issues-*.txt`. All numbers below are logical px (short side = 720) unless marked css.

**Passed:**
- **Hidden peekers:** every hidden peeker's top sits 6 px below the rim clip line on every device. The hidden shot shows nothing above the rim, and the peek shot is clipped cleanly at the rim.
- **No overlaps in play:** across 472 shots, pots never overlap each other, Pudi, the bell, the HUD, the bubble or the cupcake shelf.
- **Leaps stay inside:** no leap reaches the cupcake shelf or leaves the screen.
- **Touch targets:** every iPhone hit circle is ≥ 109 css px, every button is ≥ 48 px, and Talk time choices are 106×108 css.
- **Text fits:** no DOM text overflows in either language, and nothing sits outside the safe area.
- **No errors:** no console errors.
- **Old theme:** no ice / penguin / drum wording is visible in the game.
- **Night:** the night chapter is not too dark. Mean frame luminance is 154–163 at night versus 194–209 by day, the kitchen stays lamp-lit, and the peekers are not darkened.
- **Answer colours:** red, blue, yellow, green, orange and purple have an RGB distance ≥ 98 from the background on all moods.

## P1
1. **iPhone portrait: rounds with 4 pots use one small row; the zig-zag layout is never chosen in play.**
   - **Measured:** `L.zig` is false in all 64 measured iPhone-portrait rounds. Item size is 114, so cookies are 61 css px (57 for animals), against 82 css with 3 pots. MECHANICS §4 promises "156 zig-zag for 4".
   - **Where:** this affects every age 5–7 round and age 4 shapes / animals.
   - **Cause:** `computeLayout` gets `hudKeep` with the real bubble in it. In node, with the 720×1560 screen and the notch inset:

     | bubble height | result |
     |---|---|
     | none, or ≤ 100 | 156, zig true |
     | 124 (2 lines) | 114, zig false, `garland.y` 453 |
     | 176 | 114, zig false, `garland.y` 505 |

   - **Effect:** the cookies sit in a thin row, with about 170 css px of empty kitchen above Pudi.
   - **Screenshots:** `ip-p-en-age5-3-letters.png`, `ip-p-en-16-noon-shapes.png`, `ip-p-en-18-night-animals-stars.png`
   - **Fix (`world.js` `computeLayout`):**
     - Try zig-zag candidates at shrinking sizes (cap, cap−8, … while ≥ row + zigGain) before the row tiers.
     - Try the `garlandBelowLand` (46) fallback for zig-zag before falling back to a row, or cut `garlandBelowPort` from 84.

## P2
2. **The leap is barely a hop on iPhone landscape and both iPads.**
   - **Measured `leapPeak` versus the design target (0.9·size + 30):**

     | device | leapPeak | design target |
     |---|---|---|
     | iPhone landscape | 42 (≈ 23 css) | 143 |
     | iPad landscape | 53 | 131 |
     | iPad portrait | 57 | 131 |
     | iPhone portrait | 169 (fine) | |

   - **Effect:** the spinning cookie never fully leaves its pot. Its body top reaches 247–250 versus the shelf bottom at 242 on iPhone landscape, and 266–271 versus 263 on iPad landscape.
   - **Screenshots:** `ip-l-en-07-leap-midair.png`, `pad-l-en-07-leap-midair.png`, `pad-p-en-07-leap-midair.png`
   - **Fix:** the leaper is already drawn on top of everything (`front`), so let it pass in front of the cupcake shelf. Clamp to the bubble bottom or the screen top instead of `lanternBottom` (`world.js` `leapPeak` / `leapTop`). Alternatively, lower the pads on iPads (the floor has room).
3. **The cupcake reward is tiny on phones.** Cupcakes are ≈ 52 logical px, which is about 28 css px on iPhone. That is smaller than the sparrow, so frosting is hard to see. Screenshots: `ip-p-en-08-frosted.png`, `ip-l-vi-08-frosted.png`. Fix: in `drum_art.js` `drawGarland`, scale the cupcakes with `layout.item` (≈ 0.5·item, ≥ 44 css). Make `garlandBottom` follow.
4. **Vietnamese logo breaks inside "Ú Òa".** On iPhone portrait and iPad portrait the logo wraps to "Tiệm Bánh Ú / Òa / Của Cún Pudi". The orphan "Òa" also has its accent touching the line above (line-height .95). Screenshots: `ip-p-vi-01-title.png`, `pad-p-vi-01-title.png`. Fix: in `i18n.js` `ui.logo1` (vi), use `Tiệm Bánh Ú Òa` (non-breaking space), and use `.logo:lang(vi){line-height:1.08}` in `style.css`.
5. **Title scene overlaps on iPhone portrait.** The left pot's shelf brackets sit on Pudi's chef hat, by ≈ 7 css px (`ip-p-en-01-title.png`). On iPad portrait, the "⭐ 0 · Tuổi 4" pill covers the head of the friend peeking from the middle jar (`pad-p-vi-01-title.png`). Fix: in `render.js` `_titleScene`, place the title pots from the measured DOM boxes (play button, stars pill) and keep them ≥ 12 px above Pudi's hat.
6. **A 3-line bubble touches the cupcakes.** On iPhone portrait, "Next one! Peekaboo! Where's the cookie with five chocolate chips?" makes the bubble 176 tall. Its bottom is at 421, while the cupcake tops are at ≈ 423 (shelf top 419), so the overlap is 1 100 px² (`ip-p-mood3-age4-count.png`). The layout does not re-flow for the taller bubble. Fix: in `main.js`, measure `hudKeep` with the largest bubble, or cap the bubble at 2 lines on phones (shorter EN / VI ask variants for count).
7. **Pink is weak against pink windows.** The pink icing's RGB distance to the background is 59–84 on morning (pink dawn panes) and sunset, versus ≥ 98 for every other colour. It is still readable thanks to the biscuit rim. Screenshots: `ip-p-mood2-age5-colors.png`, `ip-p-mood0-age5-shapes.png`. Fix: in `drum_art.js`, give pink icing a 3 px `#C9558A` edge, or desaturate the morning / sunset pane sky (`render.js` RECIPE).
8. **The small cookie in the size topic is tiny on iPhone landscape.** It is 43 css px visible (iPhone portrait 52), and the big one is only 68 css (`ip-l-en-age3-2-size.png`). Hit circles are still ≥ 109 css. Fix: this follows #1 / #2. On landscape phones, raise `itemCap` or reduce `sizeK.small` toward 0.85.
9. **Project docs still describe the ice band.** `CLAUDE.md` and `README.md` say "Pudi's Ice Band… penguin… floes" (title, goal, rules such as `check_sea.js`). They need rewriting for the bakery.

## P3
10. **Done screen on iPhone landscape.** The panel's top edge overlaps the right end of the finished-cupcake shelf by a few px (`ip-l-vi-22-done.png`). Fix: in `style.css` `#scrDone`, add `padding-top`.
11. **UI colours repeat answer colours.** The selected language and age chips use the answer blue `#3c8de8` (`--blue`), and Play uses the answer green. This is harmless, but a warm brown / honey accent would fit the bakery and avoid echoing answer colours.
12. **Animals are hard to identify while peeking.** When an animal is only partly up (for example the mouse at up 0.5), just its ears show. This is fine for peekaboo, but at night the mouse and sheep are small (57–62 css on iPhone portrait). See #1.
13. **Unused ice-theme assets still ship.** `env/rainbow.svg` and `particles/{flake,splash,drop,leaf,butterfly}.svg` are still in `game/assets/default/`. They are not visible in play, so drop them if `weather.js` does not use them.

**Script notes:**
- `tests/visual/screens.js` is fully rewritten for the bakery. It measures: pots and peekers against each other, Pudi, the bell, the HUD, the bubble and the shelf; the hidden-clip gap; leap tracking; icing-versus-background distance; frame luminance; and old-theme words in visible text.
- Usage:
  - Everything: `node tests/visual/screens.js`
  - Subsets: `DEV=ip-p,pad-l`, `PART=screens|topics|moods`, `LANGS=en`, `AGES=3,5`
  - Pixel ratio: `DPR=1|native` (native is the default for screens).
  - Run devices in parallel by giving each one its own `DEV=`.
