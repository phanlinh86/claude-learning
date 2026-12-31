# Visual QA — Nutmeg's Oasis Orbit (2026-12-31)

Reviewer: visual QA / art director. Build: `dd8083c6 wip: integration` (working tree).
Tools: `tests/visual/capture.js` (screens, planets, warp, crown, droop, bump, night, custom, metrics) and
`tests/visual/extra.js` (icons, score card, notch, banner boxes). Output in `tests/out/visual/` (≈115 PNGs + `metrics.json`, `x_report.json`).
Sizes: 1280×720 desk, 844×390 iPhone landscape (DPR 3, touch), 1024×1366 iPad portrait (DPR 2), plus 390×844 upright phone.
No page errors in any run. Every image below was looked at.

**Summary:** the game looks warm, consistent and clearly "desert oasis on tiny planets". Nutmeg is readable on all four planets, the HUD never covers her in play, the combo meter reads well in deuteranopia/protanopia/tritanopia, and custom pictures work. One P1: the home-screen icons are still the old robot pup. The main P2s are the planet banner sitting in the flight band (it touches Nutmeg and covers leaves), a nearly invisible warp, a crowded crown at ×4/×5, the night lamp that has no visible source, the green hedge filling 37 % of an iPad in portrait, and the README/CLAUDE.md that still describe Ziggy's Windy Wood.

---

## P1 — must fix before release

### P1-1 Home-screen / PWA icons still show Ziggy the robot pup
- `game/assets/icons/apple-touch-icon.png`, `icon-192.png` and `icon-512.png` show the old red robot-dog with the maple-seed propeller on a green wreath. `game/assets/default/icon.svg` (the favicon) is the correct snail-on-a-gold-badge icon. See `tests/out/visual/x_icons.png` (left = svg, three right = PNGs).
- On an iPhone or iPad, "Add to Home Screen" uses `index.html:14` `apple-touch-icon.png` and `manifest.webmanifest` uses `icon-192/512`, so a child would see the wrong character on the home screen.
- **Fix:** run `node tools/render_mobile_icons.js` (it renders the PNGs from `icon.svg`), then check `x_icons.png` again. Also re-run `tools/make_ico.py` for the exe icon if it reads the same source.

---

## P2 — should fix

### P2-1 The planet banner sits in the flight band, touches Nutmeg and covers leaves for 2.4 s
- `render.js:652` draws the banner at logical y = 236 (title, 44 px) with the subtitle at y = 196 (`:655`) and the planet icon at x = 600 − textW/2 − 40 (`:657`). The box is y 182–260, x ≈ 320–813, right in the middle of the play band (y 110–440) where leaves arrive. It is drawn on top of everything (`:272`) with alpha 1 for 1.8 s.
- Measured (`x_report.json`, desk fonts): the gap between Nutmeg's right edge (x 310) and the icon is **10 px** on Ringed Sand, 14 px on Honey Dune, 21 px on Twin-Moon, 34 px on Rosy Rock. With iOS system fonts the text is wider: on the upright phone (`scr_phoneUp_upright_ready.png`) and phone landscape (`scr_phone_ready.png`) the sun's rays touch her eye stalks. In the warp sheets (`warp_desk_0to1.png` at 900–2000 ms, `warp_phone_2to3.png` at 150 ms and 2000 ms) the moon/ring icon sits on Nutmeg's face and "Twin-Moon Planet" covers fluttering leaves.
- **Fix (pick one):** (a) move the banner onto the sand strip, which is not part of the flight band: title at y = 505, size 34, with the subtitle on the same line ("Rosy Rock Planet · Two little moons"), dark outline `#5a3a1a`, the icon left of the text; or (b) keep it at the top but at y = 160/134 and draw it at alpha 0.85 *under* the leaves and Nutmeg (move `_banner()` before step 5 in `draw()`). Either way, set a minimum icon x of `pup.x + 90` (= 350) so it can never touch her.

### P2-2 The "starry warp" between planets is almost invisible
- `weather.js:226` spawns `wind` streaks on the **room** layer, 100–170 px wide, white (`particles/wind.svg` is white with a 50 % gold edge), alpha 0.4–0.75. On the pale dune/mesa/ring skies and the sandstone wall they disappear: in `warp_desk_0to1_mid.png` and `warp_phone_1to2_mid.png` you can only find two faint curls near the top right. The REQUIREMENT promises "Nutmeg zooms through a starry warp".
- **Fix:** draw the streaks on the `front` layer; size 220–380 px; give them a warm gold core (`#ffd35a` centre, `#ffffff` tip) or a 2 px dark outline `rgba(60,40,90,.35)`; and during the 1.2 s warp add a soft navy vignette at the screen edges in `render.js` (radial gradient, `rgba(26,34,80,0→0.35)`, eased in 0.25 s / out 0.6 s) with ~30 twinkle stars (`p_snowflake`) streaking left. Keep the centre (Nutmeg's band) clear.

### P2-3 The leafy crown is crowded: ×4 and ×5 look the same
- `render.js:21` `SPROUT_AT = [[44,30],[54,24],[66,24],[76,30]]` spans only 32 px across the middle third of the shell (shell radius ≈ 38 px around (60,64)); the tilt at `:491` is only ±0.24 rad. In `crown_x1_x5.png` the sprouts at ×3–×5 merge into one clump, and at ×5 the fourth sprout touches the eye stalk. At phone scale (`crown_phone_x5.png`, ≈ 0.72 css px per logical px) the crown is a green blob; a child can't count it.
- **Fix:** spread the anchors around the shell rim, e.g. `[[29,42],[42,30],[59,26],[76,30]]` (angles −145°, −118°, −91°, −64° at r 38), tilt `= (ax − 60) / 60 * 1.4` (±0.6 rad), and draw the 4th (×5) sprout a little bigger (42 px) or with a tiny gold flower bud so the maximum crown is special. Check that the ×5 bud stays left of the eye stalks (x < 80).

### P2-4 Twin-Moon night: no visible antenna lamp, glow is weak, hut windows go grey
- Nutmeg's sprite has no lamp at all (no light on an eye stalk or antenna). The only light is the soft hole in the dark at `w.lamp` (`render.js:524`) plus a warm glow with alpha **0.16** (`:535`). In `night_desk_x1_y280.png` and `night_desk_lamp_close.png` the light reads as "the dark is a bit lighter here", not as Nutmeg's lamp. With a custom wall (`custom_play_pl3.png`) the same light is clearly visible, which shows it is the busy sandstone wall that hides it.
- The darkness overlay `rgba(12,16,46,0.62)` (`:517`) also dims the hut windows that the art drew warm (`#ffcf6a` glow in `levels/night/outside.svg`) to a grey `#6b604f`-ish, so "little domed huts with warm glowing windows" look like grey stones.
- **Fix:** at night draw a small lamp on the tip of Nutmeg's right eye stalk: a 5 px `#fff2a6` dot with an 18 px `rgba(255,214,120,.7)` glow, plus a soft cone toward `w.lamp` (`lighter`, alpha 0.22). Raise the lamp glow alpha at `:535` from 0.16 to 0.28. Punch small holes (r 14, k 0.8) in the darkness at the hut windows, or draw the window glows after `_night()`.

### P2-5 iPad portrait: 37 % of the screen is a flat green hedge
- `render.js:367–382` `_bandTop()` fills everything above the stage with a 60 px green leaf pattern (`#5f7a38` / `#6f8c42`). On the 1024×1366 iPad (`scr_ipadP_play.png`, `scr_ipadP_title.png`) that is ~500 css px of hedge above the arches; at night it turns into dark slate (`pl3_ipadP_t40.png`). It reads as a wall of bushes, not a desert planet, and on the title it puts the logo's top line and the demo Nutmeg on the hedge. The comment still says "leafy canopy … soil and roots".
- **Fix:** fill the top band with the planet's sky instead: a vertical gradient from `palette.json[zone].sky` at the top to the stage's top colour, a few stars/moons/the ring planet reused from `outside.svg` (scaled 0.6, parallax 0.04), and keep only a 40 px frond fringe at the bottom of the band. Crossfade it with `vis.k` like the outside layer. The bottom band (`_bandBottom`, flat `#d9ae6c` with sparse pebbles) is acceptable but could reuse `room_counter` at 60 % scale for texture.

### P2-6 README.md and CLAUDE.md still describe the old game
- `README.md` (title "Ziggy's Windy Wood", gems, wind gusts, batteries, `pup-fairy-gust` play link, `ZiggysWindyWood.exe`, `window.ZWW`) and `CLAUDE.md` (Ziggy, fairy forest, `zww:` storage prefix — the game actually uses `noo:` in `storage.js:7`) are 100 % fork text, 15 lines mention Ziggy/zww. The README is what people see on GitHub next to the play link.
- **Fix:** rewrite both for Nutmeg's Oasis Orbit (play link `…/snail-oasis-flight/game/`, leaves, hearts, combo crown, 4 planets, `noo:` prefix, exe name). Not a code change; the integrator owns these files.

---

## P3 — nice to have

1. **Game over still shows "+♥ in N leaves"** next to the empty hearts (`scr_desk_over.png`, `scr_phone_over.png`): `render.js:271` draws the HUD for every mode except title; `:627–630` adds the hint. Skip the hint when `w.phase === 'down' || w.phase === 'over'`. (Carried over from the fork's report.)
2. **How-to text says "the score bar shows how many"** (`index.html:91`), but the count is the small "+♥ in N leaves" under the hearts. Say "the hearts bar shows how many leaves to go".
3. **Meter empty pips are faint:** `render.js:641` `rgba(120,140,90,.25)` fill / `.5` stroke on the `.78` cream pill ≈ 1.3:1. Full pips are fine (the leaf sprite). Use `rgba(110,125,80,.35)` fill + `rgba(80,95,55,.75)` stroke. The meter pill is translucent (`.78`), so a palm trunk shows through it (`meter_states.png`); use `.9`.
4. **×5 has no "max" look:** the badge (`:645`) is the same green `#5cc23a` for ×2–×5. Make ×5 gold (`#f2b33d` / outline `#a8701a`) with a gentle pulse, so "full crown" is visible without reading.
5. **Planet bar relies on hue only:** segments `#d9961c`, `#c4675a`, `#4a86c8`, `#3a62b0` (`render.js:619`). In deutan/protan sims (`meter_cb.png`, `cb_deutan_pl1_t25.png`) gold and rose become the same olive, and the two blues are close in every view. The white marker carries the meaning, so this is minor; tiny planet icons (from `_weatherIcon`, r 6) in each segment would fix it.
6. **Falling sprout is small:** the droop (`render.js:501`) is 28×28 px and falls through the lantern it just hit (`droop_bump.png`, 300–600 ms); it is easy to miss. Draw it at 34 px, start it with a small upward pop (vy −200), and add a 0.3 s red flash on the ×N badge. (The miss-case droop was not captured: my test leaf at y 120 was outside the counted band; functional tests cover the event.)
7. **Oasis pond in the flight band:** `levels/dune/outside.svg` ellipse `cx 300 cy 357 rx 120` (`#3d78c2`) is at y 344–370, right under Nutmeg's home x 260 (parallax 0.08 keeps it there). The spec says blue only below y 440. Contrast with her body `#5fd3c0` is ≈ 3.2:1 and the hues differ, so she still reads (`crown_x1_x5.png`), but it looks like she is standing on it in the ready pose. Move the pond to cy ≈ 455 or into the far right.
8. **"×N!" popup in the dark** (`pl3_ipadP_t40.png`): `#3f9a2a` text fades to a dull green on navy. At night use a white outline with `#7be05a` fill.
9. **Title screen on iPad portrait:** the menu buttons cover the demo Nutmeg (`scr_ipadP_title.png`) and the logo's first line sits on the hedge. Fixed together with P2-5, or move the demo bot's hover y up by 60 px on tall screens.
10. **Leftover fork words in code comments only** (not seen by players): `render.js:3, 17, 57, 215–216 ("storybook page", "chapters"), 277, 289 ("Little forest fairies"), 319 ("pennants", "wind")`, `main.js:56` ("the forest is tiny"), `audio.js:134` ("forest"), `weather.js:9, 104` ("gust"), `world.js:180` ("chapter"). No fairy/forest/wind/gem wording is left in `index.html`, How to Play, the title, the banners, the game-over card, the score card or the manifest.
11. **Score card:** the "My score card" subtitle sits on the screenshot's planet bar (`x_desk_scorecard.png`). Cosmetic.

---

## What was checked and is fine

- **Nutmeg's contrast on every planet** (`metrics.json → contrast`, empty backdrop sampled on a 20 px grid in y 120–440): luminance contrast of her body `#5fd3c0` against the backdrop averages 1.6 (dune), 1.7 (mesa), 1.8 (ring), 6.7 (night). So she stands out by **hue and outline** (`#237a70` outline averages 2.3–2.8:1; the lavender shell `#9a7ce0` / `#7b5cc4` is the only purple on screen). The teal/purple share of the band is 0.1 % (dune), 0 % (mesa, ring) and 3.4 % (night: the blue sky). By eye she pops on all four planets and in all three colour-blind sims (in deutan/protan she becomes blue-on-olive, `cb_deutan_pl1_t25.png`).
- **Leaves:** fresh green `#6fd24a` / golden-green `#a9d63c` with the cream halo `#fff6d8` read on sand, rose rock, the ring sky and the dark night (they glow there: `night_desk_x4_*`). The halo makes them visible even where the luminance contrast is low (avg 1.6–1.9 on day planets).
- **HUD layout** (logical px, desk): hearts 6–230 × 6–48, score centre (480, 38), planet bar y 63–85, combo meter y 93–131 (x 388–572). Nutmeg's home x is 260, so the meter never covers her in normal play; she can only reach it by hugging the ceiling right under it, which is rare. Pause/mute stay inside the right side; with simulated notch insets (47 px) everything stays inside the safe area (`x_phone_notch_play.png`).
- **Combo meter colour-blind check** (`meter_cb.png`): full vs empty pips differ by shape and fill, the badge shows the number; all three sims read correctly.
- **Screens:** title, ready, play, pause, game over, how to play, settings and change pictures at all three sizes. No panel overflows (`*_overflow` in `metrics.json`; How-to on the phone is 245 px in a 390 px screen). The game-over panel never covers the napping Nutmeg (`x_report.json → *_overlap_over: covered false`). The upright-phone "turn sideways" card shows.
- **Bumps:** "Bonk!" (red `#e5483c`, white outline) and the hurt blink read well (`bump_hang.png`, `bump_stack.png`, `bump_sand.png`), and the nap → game over sequence is gentle (`bump_nap.png`).
- **multUp:** the sprout pops in with a squash, ring and sparkles; "×2!" and "+1" sit side by side above her without overlapping (`crown_pop.png`).
- **Custom pictures** (generated noisy "photo" of a kitten, a red star-shaped leaf PNG, a busy beach photo): the round photo sticker flies with the procedural jetpack flame and grows the crown; the red leaves keep a halo and glow at night; the HUD, banner and night lamp all work over the photo (`custom_*`). The meter pips still show the default leaf (fine).
- **Planets:** each has its own sky, moons/ring and tint; the crossfade between planets is smooth (`warp_*`).

## How to re-run
```
cd projects/daily-game/snail-oasis-flight
NODE_PATH=/opt/npm-tools/node_modules node tests/visual/capture.js     # ~6.5 min; ONLY=screens,planets,warp,crown,droop,bump,night,custom,metrics
NODE_PATH=/opt/npm-tools/node_modules node tests/visual/extra.js       # ~1.5 min
```
