# Visual QA — Fizz's Candy Planets (2026-12-09)

Capture: `node tests/visual/capture.js` (sections `ONLY=screens|seasons|events|motion|deut|prot|custom|motion2`), screenshots in `tests/out/visual/` (gitignored); contact sheets `cs_*.png`, zoomed motion crops `crop_*.png`.
Viewports: 1280×720, 844×390 (DPR 3, touch), 390×844 (portrait), 1024×768 (iPad). No console errors in any run.

**Overall:** the art reads well. Fizz (ginger + mint backpack + bubble helmet) stands out on all four skies, the pink gems and the raspberry jelly pad are clear, the crossfade is smooth, landing (cheer frame, ring, treats popping, sprinkles) and bonk read well, the menus fit every viewport, and custom pictures work. Most problems are things overlapping the HUD and some motion that is too faint to see.

## P1 — fix before release

1. **Portrait: the planet banner collides with the planet pill.** On a planet change, "Planet 1" is drawn over "Sprinkle Moon ●●●" and the big title touches the pill, so neither can be read.
   - Screenshots: `screen_phoneP_play_banner.png`, `screen_phoneP_pause.png`
   - Where: `game/js/render.js:489` (`const y = this.VH * 0.24 …`); the pill is at `render.js:476` (`py = y0 + (this.portrait ? 214 : 0)`).
   - Fix: `const y = (this.portrait ? 12 + this.ins.top + 214 + 40 + 64 : this.VH * 0.24) - (1 - Math.min(1, t / 0.3)) * 20;` This puts the sub-line 34 px below the pill bottom.

2. **Marshmallow meteors fly behind the HUD column (Cotton-Candy Nebula, also Cocoa on Hard).** Meteors climb to `METEOR_CLEAR_Y` 5.2 u near the slingshot, which is exactly the gem and gravity pills (x < 2.6 u). The obstacle is half-hidden and the badge text is unreadable.
   - Screenshots: `season_desk_3nebula_aim.png`, `season_phoneL_3nebula_fly.png`
   - Where: `render.js:444-485` (`drawHud`), drawn after the meteors (`render.js:410`).
   - Fix: at the top of `drawHud`, compute
     `const busy = [w.fizz, ...w.meteors].some(o => this.sx(o.x) < x0 + 180 && this.sy(o.y) < y0 + 200);`
     then wrap the hearts, gem pill and gravity pill block (`render.js:452-472`) in `g.globalAlpha = busy ? 0.35 : 1;` and reset it before the planet pill. This also covers Fizz flying high on floaty Gumdrop.

## P2 — clearly visible, should fix

3. **The Gumdrop and Nebula sky planets sit right behind the slingshot, the aim dots and the HUD.** The Gumdrop lime ring runs through the "0.6 g floaty" badge and behind Fizz on aim and launch. The pale Nebula planet eats the white/blue preview dots. Under deuteranopia the lime ring turns yellow like Fizz (`deut_desk_1gumdrop_fly.png`). This breaks DESIGN §3 ("play band calm").
   - Screenshots: `cs_planets_desk.png` rows 2 and 4, `season_desk_3nebula_aim.png`
   - Where: `tools/art-environment/gen.js:166` and `:195`.
   - Fix: Gumdrop `planet: [215, 280, 84]` → `[690, 300, 80]`; Nebula `planet: [180, 318, 78]` → `[600, 318, 72]`. Then regenerate (`node tools/art-environment/gen.js`).

4. **The gravity badge text overflows its pill, and the HUD pills are too see-through.** "0.8 g normal" and "1.0 g normal" run about 8 px past the right end of the 150 px pill. On a bright custom background the clipped part disappears ("0.8 g norma"), and the white score on 0.4-alpha navy has low contrast.
   - Screenshots: `screen_desk_play_hint.png` (overflow), `cs_custom.png` (bright background)
   - Where: `render.js:448`, `:460` and `:467` (pill widths 150); fill alphas 0.45 / 0.4 at `:448`, `:460`, `:467` and `:477`.
   - Fix: widen all three left pills to `172` (and the meter at `:462-463` stays as is). Raise the pill fill to `rgba(20,35,60,0.6)` for all four pills.

5. **The rocket-zoom flame is almost invisible.** It is 3 blobs of 12–17 px that live 0.18–0.28 s; at 60 ms per frame you mostly see white sparkles and one smoke puff, not a rocket burn from the backpack nozzle.
   - Screenshots: `crop_puff_zoom.png`, `crop_puff2.png`
   - Where: `game/js/weather.js:216-219`.
   - Fix: loop `i < 5`; size `r.range(22, 30) * k`; life `r.range(0.32, 0.45)`; speed `r.range(90, 150) * k`; drag `4`. Also, in `render.js:311` (default-art branch), while `key === 'puff' && f.puffT < 0.35`, draw `this.drawSpr(g, 'p_flame', nozzleX, nozzleY, 0.55*this.unit, 0.8*this.unit, 0.5, 0, rot + Math.PI/2 + 0.6, 1, 1, 1 - f.puffT/0.35)`. Use the same nozzle offset (−0.32 u, −0.43 u) as `render.js:330-331`.

6. **"+1" pop-ups and collected gems cover Fizz's face.** The "+1" is spawned ahead of the gem (`X + 0.8u`), Fizz flies right into it, and it sits on his helmet for about 6 frames. The gem that zips to the counter starts at Fizz's position and is drawn over his face (frames 4–11).
   - Screenshot: `crop_puff2.png`
   - Where: `render.js:327` (text) and `render.js:428-431` (flyers, drawn after the hero in `drawJuice`).
   - Fix: spawn the text at `X - 0.2 * u, Y - 1.5 * u`. In the flyer loop add `if (f.t < 0.12) continue;` and start the size at 0.6 (`s = FLY*this.unit*(0.6 - 0.25*e)`).

7. **The jelly pad barely wobbles on landing.** The pad outline is the same in frames 11–19; the "squash + pad wobble" beat is missing.
   - Screenshot: `crop_land_zoom.png`
   - Where: `render.js:205`.
   - Fix: `1 + 0.16 * wob, 1 - 0.24 * wob`, and anchor at the bottom so the top dips under Fizz: anchorY `40/128` → `1`, with `cy + hover + (128-40)/128*h`.

8. **Portrait title: the tagline sits on top of the demo and the gems, and the menu hides the demo landing** (this also happens in landscape: the pad is behind "Best score").
   - Screenshots: `screen_phoneP_title.png`, `screen_phoneL_title.png`
   - Where: `game/css/style.css:66` / `:303`.
   - Fix: give the tagline a backing plate: `.tagline{background:rgba(40,28,90,.45);border-radius:14px;padding:4px 14px;display:inline-block}`. For the hidden demo, see item 13.

## P3 — polish

9. **The planet banner reads poorly over the new gems** (the hint line crosses a gem). Draw a plate before the text in `render.js:490`: `g.fillStyle='rgba(20,35,60,0.35)'; this._pill(g, this.VW/2-260, y-52, 520, 124); g.fill();` (`xfade_desk_0.5s.png`).

10. **The landing-pip dots in the planet pill are faint.** At `render.js:481` use `rgba(255,255,255,0.55)` for empty pips and radius `4.5` (`screen_desk_play_hint.png`).

11. **The star-landing flash washes the whole screen white for about 3 frames** (`crop_land.png` frames 11–13). At `render.js:347` use `this.flash = 0.12`.

12. **The drag-hint ghost hand (white disc) starts on Fizz's belly**, which looks like a hole in him (`xfade_desk_1.5s.png`, `screen_phoneL_play_hint.png`). At `render.js:509` use `hx = fx - (0.5 + k*1.4)*this.unit, hy = fy + (0.35 + k*1.0)*this.unit`.

13. **The plop dust is white on cream sugar sand**, so the miss "poof" is hard to see (`crop_plop_zoom.png`). In `drawHero` for `key==='plop'`, draw a contact shadow first: `g.fillStyle='rgba(70,50,110,0.22)'; g.beginPath(); g.ellipse(x, this.sy(0)+2, 0.6*this.unit, 0.12*this.unit, 0, 0, TAU); g.fill();`

14. **With a custom gem picture, the HUD gem icon and the zipping flyer still use the default pink gem** (`cs_custom.png`). At `render.js:461` and `:430`, use `'custom:fly'` with `KCP.Assets.fit('fly', …)` when `KCP.Assets.hasCustom('fly')`.

15. **Colour-blind check.** Gems turn blue-grey and the gold gem keeps its dashed white ring, so both read fine by shape. On Cocoa under deuteranopia/protanopia the pad goes khaki or grey on brown ground (`cs_deut.png`, `cs_prot.png`). Add a dark luminance outline to the slab in `dock.svg`: in the environment/character generator, stroke the slab path with `#6b1236`, width 4. Also move the small moons off the portrait HUD (they sit behind the hearts on `cs_planets_phoneP.png`): `gen.js:163` `[318,58,13]` → `[520,130,13]`, `gen.js:191` `[300,64,12]` → `[470,140,12]`.

Not covered: real iOS Safari rendering (safe-area notch), the title bot demo over several minutes, and the loop-2 "★2" pill width.
