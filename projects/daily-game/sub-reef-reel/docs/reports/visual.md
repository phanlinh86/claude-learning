# Bloop's Reef Reel: visual QA (art director), 2026-12-03

Capture: `NODE_PATH=$(npm root -g) node tests/visual/capture.js` (rewritten for this game: file:// + `--allow-file-access-from-files`, 4 viewports, frozen-time motion sheets). Raw PNGs in `tests/out/vqa/`, boards in `docs/reports/visual/` (2.1 MB). No console errors; the Score Card opened at every viewport.

Viewports: `d960` 960×540 · `l844` 844×390 touch DPR 3 · `p390` 390×844 touch DPR 3 · `ipad` 1024×1366 touch DPR 2 (+ simulated notch/home-bar safe areas for p390 and l844).

## Overall
The game looks good and finished. The four floors are clearly different, warm and kid-friendly: sandy cellar, green kelp lobby, violet library, bright rooftop. Bloop reads well at every size. The play band (hatch ± 160) stays calm on every floor. The shell garden water never clashes with the shells. The crossfade between floors is smooth (`sheet_levelup.jpg`). Sink and rise have weight and the line sways softly (`sheet_sink_rise.jpg`). Reel taps give clear Good / Perfect / Oops feedback, and the plate flashes red on a slip (`sheet_reeltaps.jpg`). The pufferfish snap is funny and not scary (`sheet_snap.jpg`). Shells stay apart under deuteranopia and protanopia thanks to their shape, value rings and pips (`cb_level0..3.jpg`). The HUD stays inside the simulated safe areas. Nothing blocks a child from playing, so this pass has **no P1**.

## P1 (blocks play / clearly broken)
None.

## P2 (should fix before release)

1. **"Hold = sink" hint chip sits on the shell the child is aiming at.** On floor 1, before the first grab, the chip is drawn 56 px under the claw. That is right in the sink path, so it covers the first shell (`zoom_hint_over_shell.jpg`, `sheet_grab.jpg` frames 0 to 400 ms). This happens in the exact moment the hint is meant to teach.
   *Fix* `render.js:738`: put the chip beside the claw instead of under it, on the side away from the nearest shell. For example, replace the `ty` line with `const side = hx > this.VW / 2 ? -1 : 1, tx = clamp(hx + side * (tw / 2 + 40), tw / 2 + 16, this.VW - tw / 2 - 16), ty = clamp(hy, w.layout.waterTop + 30, this.VH - 40);`. Then draw the plate and text at `tx` (lines 741–742), and keep the ▼ arrow at `hx`. Also fade the chip to `globalAlpha 0.35` while a shell is within 70 px of the claw.

2. **"Inky is here!" is written over the level pill** (landscape). It covers "Sandy Cellar" and the progress dots (`zoom_inky_text_over_pill.jpg`, `sheet_inky_arrive.jpg`). The text sits at `cy − 52·SC` ≈ y 54, and the pill fills y 6–56.
   *Fix* `render.js:267`: use the portrait placement in every orientation, `this.say('Inky is here!', tall ? this.VW / 2 : cx, L.waterTop + 40, '#e7d6ff', 26)`. That puts it just under the balcony, under the combo widget. Or, for landscape, use `y = L.surfaceY + 62` (in the water under the hatch).

3. **"Good!" / "Perfect!" / "Oops!" and "Bye, Inky!" are drawn on Inky's face.** Inky parks about 70 px from the claw, on the side away from the reel meter. The tap words use the same spot (`sx = hk.x ∓ 70`) (`zoom_good_bye_over_inky.jpg`, `sheet_inky_help.jpg`). "Bye, Inky!" uses `helper.y − 50` clamped to `waterTop + 40`, so it lands on Inky while Inky swims up through the top band (`sheet_inky_leave.jpg`). When the reel ends near the surface, "Good!" also lands on Bloop's hull.
   *Fix* `render.js:221–224, 228`: when `w.helper && w.helper.state !== 'off'`, draw the word under the claw instead: `x = hk.x, y = hk.y + 58` (or `hk.y − 70` when `hk.y > this.VH − 120`). Also clamp `y ≥ L.waterTop + 30` so it never goes onto the balcony or Bloop. At `render.js:273`, use `Math.max(L.waterTop + 40, w.helper.y + 56)` (under Inky, not above it), clamped to `≤ this.VH − 40`.

4. **The level pill and combo plate are too see-through on busy walls.** On the Bubble Library, book spines show through both plates. The empty progress dots and empty combo bubbles get lost against them (`zoom_hud_library_rooftop.jpg`). On the cellar, the sleepy crab's claws stick out behind the combo plate (`sheet_combo.jpg`, `l844_play`).
   *Fix* `render.js:774` pill fill `rgba(16,34,70,.55)` → `rgba(16,34,70,.78)`. `render.js:475` combo plate `rgba(16,34,70,.45)` → `rgba(16,34,70,.72)`. `render.js:777` empty dot fill `rgba(255,255,255,.55)` → `.8`. `render.js:498` (empty combo bubble) fill `rgba(255,255,255,.14)` → `.24`. Also apply the same `.5` → `.72` to the score plate in `drawHud` (`render.js:761`) so all three HUD plates match.

5. **How to Play is clipped on a landscape phone (844×390).** The panel is 368 px tall but its content is 385 px, so the "OK, let's play!" button is cut off at the bottom and the panel has to scroll (`l844_how_clipped.jpg`). The four cards wrap to 5–6 lines each.
   *Fix* `css/style.css`: add a short-landscape block like the one Settings already has (after line 300):
   ```css
   @media (max-height:430px){
     #scrHow .panel{padding:8px 16px}
     #scrHow .panel h2{font-size:calc(var(--u)*3.4);margin-bottom:4px}
     #scrHow .how{padding:6px 10px;gap:8px}
     #scrHow .how p{font-size:13px;line-height:1.25}
     #scrHow .how-ico img{width:calc(var(--u)*3.4)}
     #scrHow .menu{margin-top:6px}
     #scrHow .menu .btn{min-height:40px;padding-top:0;padding-bottom:0}
   }
   ```

6. **The value pips under the shells are tiny on phones.** The pips are the second cue beside colour (1, 2 or 3 dots). They are drawn with a 2.5 px radius, which is about 3.5 CSS px on a 390-wide phone. Under deutan/protan filters, pink and mint both turn grey, so the pips plus the shell shape are the only cue left (`cb_level*.jpg`).
   *Fix* `render.js:615–617`: `d = 9 * scale`, radius `3.4 * scale`, stroke `1.4 * scale`. Also move them down to `y + FLAKE * scale * 0.72` (render.js:603) so they sit on the bubble rim, not inside it.

## P3 (polish)

7. **The catch flight passes over Bloop's face.** The shell flies through the porthole area on its way to the basket (`sheet_catch.jpg`, frames 160–320 ms). *Fix* `world.js:106` `catchArc: 110` → `140` (peak about y 25, over the conning tower). Or draw `caught` items before `drawTaffy` so the shell passes behind Bloop.
8. **The custom-hero crane arm is drawn as a red-and-white candy cane** (left over from the candy scaffold) (`d960_custom_play.jpg`). *Fix* `render.js:436–438`: stroke `#9aa7b8`, lineWidth 7, then an inner stroke `#5d6b7e` lineWidth 2 with no dash (`setLineDash([])`), so it matches Bloop's grey crane.
9. **Floor props sit on top of the gameplay elements.** On Sunlit Rooftop the far-layer kelp flagpole stands right at the hatch, behind the line (`d960_level3_play`). On the cellar, the anchor sits between the basket and Bloop. *Fix* (art, `levels/rooftop/far.svg` and `levels/cellar/far.svg`): keep x 400–560 of each tile free of tall props, or move the flag to x ≥ 600.
10. **The level pill changes to the new floor name on the first frame of the crossfade**, while the old floor is still showing (`sheet_levelup.jpg` t=0). *Fix*: in `drawHud`, use `this.vis.t < 0.5 ? previous zone : w.zone` for the name.
11. **The Score Card background crops the in-game HUD.** Half of the level pill ("Sandy C…") shows at the card's top right (`screens_d960.jpg`, scorecard). *Fix* `extras.js` (makeCard): draw the canvas snapshot from `y = surfaceY − 40` down, or blur it (`ctx.filter = 'blur(6px)'`), so the HUD fragments don't read as text.
12. **The title tagline crosses the balcony seam on a landscape phone** (`l844_title`). It is still legible thanks to the stroke. *Fix* `.tagline` in the max-height:430px block: `margin-top:calc(var(--u)*.4); background:rgba(20,50,90,.45); border-radius:12px; padding:2px 12px` (the same pill as `.best-line`).
13. **The portrait level pill name is about 12 CSS px** on a 390 phone (`p390_play`), which is fine for an adult but small for a child. *Fix* `render.js:780`: compact pill font `14 * PK` → `16 * PK`, and drop the dot size cap `17 * PK` → `15 * PK` to make room.

## Key screenshots (docs/reports/visual/)
`screens_{d960,l844,p390,ipad}.jpg` (every screen) · `play_{…}.jpg` (four floors, line-up, reel + Inky, custom, safe area) · `cb_level0..3.jpg` (normal / deutan / protan) · `sheet_hover, sheet_sink_rise, sheet_grab, sheet_reeltaps, sheet_catch, sheet_snap, sheet_combo, sheet_inky_arrive, sheet_inky_help, sheet_inky_leave, sheet_levelup` · zooms: `zoom_hint_over_shell, zoom_inky_text_over_pill, zoom_good_bye_over_inky, zoom_hud_library_rooftop, l844_how_clipped, d960_custom_play`.
