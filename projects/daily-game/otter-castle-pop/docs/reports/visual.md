# Visual QA — Tilly's Firefly Tower (art director pass, 2026-12-21)

Captured with `tests/visual/capture.js` (all screens × 1280×720 / 960×540 / 844×390 touch / 390×844 touch / 1024×768 iPad,
every floor, crossfade, motion sheets, seams, custom pictures) and the new `tests/visual/tft_qa.js` (Get Ready banner,
magnet start/end, pumpkin fall + bonk + landing on every floor, pop → firefly to the jar, escape, HUD on every floor,
deuteranopia/protanopia sheets, custom hero/firefly/pumpkin/background). Raw output: `tests/out/visual/`, `tests/out/qa/`.
**No page errors** in any run.

Overall: the art is strong and on-brief (the otter frames, sleepy pumpkins, smiling bell and moon, cosy cellar and hall
all read clearly and nothing is scary). Tilly, bubbles and pumpkins win against every floor at 960×540. The crossfade,
the magnet (MAGNET! text, dashed field ring, pull lines, magnet over her head, HUD ring, end blink) and the
bonk (Poof!, stars, dizzy frame, pumpkin bounce, landing squash + dust) all work. The issues are one user-facing
leftover from the arctic game, the hazard telegraph, and tall/wide-screen background extension.

## P1 — must fix

**P1-1 Game Over says "Reached: Cellar Thaw" (arctic leftover).**
`img/01_gameover_cellar_thaw.jpg` (also every `tests/out/visual/scr_over_*.png`).
`game/js/main.js:8` still has `const ZONES = ['Cellar Thaw', 'Midnight-Sun Banquet', 'Clock Tundra', 'Polar Night'];`
(used at main.js:166 for `zoneName` → `ui.js:125` and the Score Card copy text).
Fix: `const ZONES = ['Candle Cellar', 'Banquet Hall', 'Clockwork Attic', 'Moonlit Belfry'];`
(or read `TFT.Renderer.ZONE_INFO[z].name.replace(/^Floor \d · /, '')` so the names live in one place).

**P1-2 Pumpkin warning ring (the only hazard telegraph) is weak, and nearly vanishes for colour-blind players.**
`img/04_pumpkin_ring_floors.jpg` (mid-fall, 2× zoom), `img/05_colourblind_deut.jpg` (right side of each panel),
`tests/out/qa/cb_prot.png`, `tests/out/visual/m_bonk.png`. The ring is a thin salmon ellipse (rgba 255,140,120) that
sits in the same hue/lightness as the warm cellar stone, the red banquet runner and the lilac cauldron brew; under
deuteranopia/protanopia it becomes a faint grey oval. The chevron over Tilly's head has the same problem.
Fix in `game/js/render.js` `drawPumpkinWarn()`:
- line 666: `const rx = 20 + 24 * k, ry = 6 + 5 * k;`
- line 667: `g.strokeStyle = 'rgba(40,18,60,0.8)'; g.lineWidth = 6 + 2 * k;` (dark under-ring → luminance contrast survives any CVD)
- line 669: `g.strokeStyle = \`rgba(255,196,60,${(0.65 + 0.35 * k * pulse).toFixed(3)})\`; g.lineWidth = 3 + 1.5 * k;` (warm amber, high luminance, not pink)
- after line 670 add a shape cue that does not rely on colour: 4 short tick marks on the ring that rotate inward as k grows,
  e.g. `for (let q = 0; q < 4; q++) { const a = q * Math.PI / 2 + this.time * 2; g.beginPath(); g.moveTo(lx + Math.cos(a) * (rx + 7), FLOOR - 1 + Math.sin(a) * (ry + 4)); g.lineTo(lx + Math.cos(a) * (rx - 2), FLOOR - 1 + Math.sin(a) * (ry - 1)); g.stroke(); }`
- lines 674/676 (chevron): same dark under-stroke `rgba(40,18,60,${(a*0.8).toFixed(3)})` and amber `rgba(255,196,60,…)`.

## P2 — should fix

**P2-1 iPad / tall screens: cellar cobwebs are cut by a hard horizontal line at the top of the scene.**
`img/02_ipad_cellar_cobweb_cut.jpg` (y ≈ 192 CSS px), also `tests/out/visual/scr_pause_ipad.png`. The corner webs in the
far layer start at scene (0,0)/(960,0); above y = 0 there is only the stretched sky, so the web is sliced flat.
The same corner web is mirrored on wide screens (`mirrored()` in render.js:435) into one big dense double web right
behind the hearts and the pause/sound buttons — `img/07_title_iphL_mirrored_web_bestscore.jpg`, `tests/out/visual/seam_d1280w_z0.png`.
Fix: `tools/art-environment/gen.js:326` — drop the two screen-corner webs and hang small ones in the outer arch corners
instead (like the existing 352/608 ones on line 327):
`o += cobweb(96, 172, 46, -Math.PI / 2 + 0.2, -0.05, 4, 3, 0.26) + cobweb(864, 172, 46, Math.PI + 0.05, Math.PI * 1.5 - 0.2, 4, 3, 0.26);`
then `node tools/art-environment/gen.js`.

**P2-2 Portrait / iPad: the sky extension stretches single pixel columns into long vertical stripes.**
`img/03_portrait_sky_stretch_attic_belfry.jpg` (left: attic rafters become two tall brown pillars; right: a thin white
line from the top of the belfry sky down to the beam), `tests/out/visual/zone2_ipad.png`, `zone3_ipad.png`
(three vertical lines above the belfry beam). Cause: `render.js:380` stretches ONE row (`row` = 2 px) up to the top.
Fix (render.js:379-380): average a band and blur it horizontally before stretching, e.g.
```js
const band = document.createElement('canvas'); band.width = Math.max(8, Math.round(c.width / 48)); band.height = 1;
const bg2 = band.getContext('2d'); bg2.imageSmoothingQuality = 'high';
bg2.drawImage(c, 0, dy + row, c.width, Math.round(24 * this.px), 0, 0, band.width, 1);   // 24 px band → ~20 px wide cells
g.imageSmoothingQuality = 'high'; g.drawImage(band, 0, 0, band.width, 1, 0, 0, c.width, dy + row);
```
Also raise the skyTop blend (line 384) from `0.35` to `0.55` so the stretched area is mostly the palette colour.

**P2-3 Title + logo still wear the arctic palette.**
`img/06_title_icy_logo_tagline.jpg`. "Firefly Tower" is icy blue `#bfe6ff` (`game/css/style.css:179`), the tagline pill is
slate blue `rgba(40,70,120,.42)` with `#3a5a7a` shadows (`style.css:164`), the best-score line shadow is `#3a5a7a`
(`style.css:67-68`), page background `#1d2a3a` and canvas pre-paint `#87ceeb` sky blue (`style.css:13`, `:16`; visible as a
flash on load / in letterbox). Fix: `style.css:179` `.logo .l2{color:#ffd84a}` (firefly gold; keep `.l1` pink);
`:164` `background:rgba(60,30,20,.5)` and shadows `#4a2a18`; `:67-68` shadow `#4a2a18`; `:13` `background:#2a1838`
(matches theme-color); `:16` `background:#2a1838`.

**P2-4 Streak bar fill is drawn under the "streak N" text and lowers its contrast.**
`img/08_hud_streak_bar.jpg`. The pale blue fill (`#bfe6ff` at 60 %, render.js:948-949) sits right behind white text.
Fix: move the bar under the label: render.js:946 `this.roundRect(-90, 61, 180, 28, 12)`, render.js:949
`this.roundRect(-78, 82, Math.max(8, 156 * frac), 5, 2.5)` with alpha 0.9, and change the ×1 colour at 948 from
`'#bfe6ff'` to `'#ffd84a'` (warm, matches the theme); text stays at y 73.

**P2-5 The "+10" from popping the magnet bubble lands exactly on the magnet bobbing over Tilly's head.**
`tests/out/qa/magnet_start_z0.png` (frames 120–960 ms). render.js:154 puts the popup at `min(e.y, s.y) - 58`; the magnet is
drawn at `s.y + 6 - 66` (render.js:764). Fix: render.js:154 add `if (mag) py -= 46;` (or skip the "+N" for the magnet —
MAGNET! already celebrates it).

## P3 — nice to have

- **P3-1 Missing "Up the stairs!" banner** during the floor crossfade (DESIGN §9). `img/12_crossfade_banner.jpg` shows only
  "Floor 2 · Banquet Hall!". Fix: render.js:991 — when `lv > 1 && this.vis.t < 1` draw `'Up the stairs!'` (size 26) at y 92
  above the floor name, or put it as the hint for the first 0.6 s.
- **P3-2 Cauldron "about to puff" glow is still the arctic ice-blue** (`rgba(120,200,255,0.9)` render.js:612, ring
  `rgba(70,90,170,…)` render.js:632). Use the brew lilac: `rgba(190,150,255,0.9)` and `rgba(90,50,140,…)`.
- **P3-3 In the air the silver tray flips almost vertical and hangs 60–90 px below Tilly** — reads like a stick.
  `img/11_jump_chain_tray.jpg`. Visual-only clamp at render.js:804: `g.rotate(s.air ? clamp(b.rot || 0, -0.7, 0.7) : 0)`.
- **P3-4 Pop popups stack into a 5–6 line column** during a long air chain (`img/11_jump_chain_tray.jpg`,
  `tests/out/visual/m_jump_chain.png` 600–1200 ms; "+30" overlaps "Chain ×3!" in `tests/out/visual/zone3_iphP.png`). Drop the
  "High pop ×2 / Sky pop ×3" sub-label while a chain ≥ 2 is running (render.js:159 `&& !(w.chain >= 2)`).
- **P3-5 Invulnerability blink (alpha 0.5) makes Tilly almost vanish on the dark belfry** (`tests/out/qa/bonk_z3.png`).
  render.js:800 `g.globalAlpha = 0.7` (or blink by brightening instead).
- **P3-6 Pumpkins can land right on a cauldron** (ring and squash hidden in the copper rim; `img/10_bonk_and_landing.jpg` right).
  Mechanics: in `_spawnPumpkin` add a small violation when `|lx − vent.x| < 34`.
- **P3-7 Title, phone landscape: "Best score" pill sits on top of the demo Tilly** (`img/07_…`). Hide the demo when
  `innerHeight < 430` or move `.best-line` above the buttons.
- **P3-8 Low-contrast small UI text:** "Reset best scores" (white on `--grey`), "Whole picture"/"Round" chips (white on pale
  blue) on Change Pictures, "NEW!" (white on #ff5a5a at 1.3u). Use `--ink` text on light chips; `.new-best{background:#d8435a}`.
- **P3-9 Score Card image** is tinted navy (`rgba(12,30,48,…)`, `extras.js:126,134`; shared template) — try plum
  `rgba(42,24,56,…)` to match the castle night (re-run `shared/daily-mobile/apply.py` if it is regenerated).
- **P3-10 Portrait title/play:** the upper 45 % of the screen is plain stretched brown haze in the cellar
  (`tests/out/visual/scr_title_iphP.png`). After P2-2, consider a few faint stone arch outlines or hanging lanterns in the
  extension for the indoor floors.
- **P3-11 Custom background in portrait** fades into the cellar wall for the whole play band (`tests/out/qa/custom_play_iphP.png`),
  so the photo is only seen in the sky. Acceptable; if wanted, move the fade end from `SY + 330` to `SY + 470` (render.js:324).

## Checked and OK
- No snow-white dust, ice wording or "Season" anywhere the player sees (code identifiers only; "snowy Moonlit Belfry" is by design).
  Nothing scary: sleepy pumpkins, smiling bell and moon, pale cobwebs, tiny round bat.
- HUD (hearts, magnet timer ring, score, jar, floor name) readable on all four floors on desktop and phone (`tests/out/qa/hud_*.png`).
- Magnet bubble vs firefly bubbles stays distinct under deuteranopia/protanopia (horseshoe shape + red ring + glow).
- Popups never sit on Tilly (overlapping ones are drawn faint); the falling pumpkin is redrawn over the score pill as intended.
- Custom hero/firefly/pumpkin/background all draw correctly in play; screens fit at every viewport without overflow.

## Screenshots (`docs/reports/img/`)
01_gameover_cellar_thaw · 02_ipad_cellar_cobweb_cut · 03_portrait_sky_stretch_attic_belfry · 04_pumpkin_ring_floors ·
05_colourblind_deut · 06_title_icy_logo_tagline · 07_title_iphL_mirrored_web_bestscore · 08_hud_streak_bar ·
09_magnet_on_cellar · 10_bonk_and_landing · 11_jump_chain_tray · 12_crossfade_banner
