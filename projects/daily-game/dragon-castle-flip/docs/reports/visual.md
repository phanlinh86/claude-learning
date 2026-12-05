# Visual QA / art direction — Smidge's Castle Flip (2026-12-05)

Script: `tests/visual/castle_qa.js` (adapted from `capture.js`; sections `screens, zones, lantern, turn, motion, read, custom`; views 1280×720, 844×390 and 390×844 touch at DPR 3). Output: `tests/out/visual/castle/` (gitignored). No console errors in any run.
Key sheets kept here: `visual_lantern.jpg` (HUD lantern ×1 empty / ×1 half / ×3 / ×6 / ×4 timer low / ×4 paused, desktop + phone), `visual_page_turn.jpg` (Ch1 → Ch2 door, page turn and banner), `visual_chapters_props.jpg` (the four chapters with pumpkins, book stack, chandelier, a ceiling trapdoor and fireflies).

**Overall:** the art direction is strong. Smidge reads well against all four chapters. The chapters go clearly from a golden evening to a moonlit night. Fireflies glow nicely in Ch3/Ch4, the nose-flame beam lights the way, and the props have clear outlines. Nothing is scary: the sleepy bat, the round sheet ghost and the smiling pumpkins are all cute. The menus are tidy at all three sizes, and the custom hero ring and firefly work. I found **no P1 issues**. The P2 issues are about things that look alike in play and about the polish of the lantern and the page turn, which are the game's two new visuals.

## P1
None.

## P2
1. **Wall lamps look like fireflies (and like stray light bulbs).**
   - Screenshots: `desk_read_ch3.png`, `desk_read_ch4.png`, `desk_ch4.png`, `desk_play_ceil.png`, `sheet_bump_pumpkin.png`.
   - What's wrong: the brass wall globes left over from the lighthouse scaffold (`_lampSpr`) are drawn at parallax 1 inside the corridor.
     - Half of them sit at Smidge's head height (`floorY − 0.72u`) and the other half just below the beam (`ceilY + 0.5u`). Those are the fireflies' own lanes.
     - When lit (Ch3/Ch4), each is a round gold glow, the same as a gold firefly halo. Under deuteranopia and protanopia, lime and gold fireflies and the lamps all become the same yellow dot (`desk_read_ch4_deutan.png`).
     - When unlit (Ch1/Ch2), they are white-grey orbs hanging in front of the windows, which is off-theme. The chapters already have painted candle sconces.
   - Fix in `game/js/render.js`:
     - Redraw `_lampSpr` as a **candle sconce**: an iron bracket `#4a4458`, a cream candle stick `#f3e6cc` (w 0.12·s, h 0.38·s), and a teardrop flame `#ffcf5a` with an `#ff8a3c` core. Show the flame only when `lit`, and draw no globe.
     - In `_lampXY`, use one height for both sides, `y = L.midY − 0.05 * L.unit`, which is the wall band between the two lanes.
     - At line 309, change the lit halo from `warm` (255,206,128) to an orange `this._radial('candle','255,150,70',0.3)` with alpha `0.32 * lampK * dk`. That keeps the halo clearly different from the lime, gold and aqua firefly halos.
2. **Ch2 wall candelabras look like the chandelier hazard.**
   - Screenshot: `desk_read_ch2.png`. The painted three-candle candelabras beside the paintings (x 372/588/±104, y 252) have the same silhouette as `sign_0` (the iron chandelier with three candles), one row lower.
   - Fix in `tools/art-environment/gen.js` lines 412–418 (noon `mid.svg`): replace each `candelabra(x,y)` with a **single** candle on a small bracket, i.e. loop `[0]` instead of `[-18,0,18]` and drop the curved arm path. Keep its glow circle `r 40 → 26`. Then regenerate the art.
3. **The chapter label collides with the time label in the HUD at 844×390.**
   - Screenshots: `phoneL_ch3.png` ("The Spellbook Libra|Dusk") and `phoneL_play.png` ("Courtyard H|Evening").
   - Fix in `drawHud` (render.js ≈ line 1041): before drawing, measure `FLOOR_LABEL(z)` at `14*K`. If its width is more than `cw − 28 − timeW − 12` (where `timeW = measureText(info.time)` at `12*K`), first drop the `info.time` text. If it still doesn't fit, scale the label font by `avail/width`, with a minimum of `11*K`. Don't let the two overlap.
4. **The lantern at ×6 reads as a blank white card.**
   - Screenshot: `visual_lantern.jpg` (x6), also `desk_play.png`. The tier colours fade to `#fff4c0` and the top stop is near-white, so the "full lantern" looks empty. The swirling firefly dots (`#fffbe0`) can't be seen on it.
   - Fix in render.js line 28: `LANTERN_COL = ['#d08a2a','#ffb43a','#ffa62e','#ff9a26','#ffb21a','#ffc414']`, which stays saturated amber-gold. In `drawLantern`, change the top gradient stop to `'rgba(255,236,150,.9)'`. Draw the dots as `#ffffff` with a 1·k `rgba(120,60,0,.6)` stroke and radius `2.2*k`. At ×5+ add a soft pulse (`globalAlpha = 0.85 + 0.15*sin(time*6)`) instead of washing out to white.
5. **"+N" popups land on top of the big callouts.**
   - Screenshots: `desk_play.png` and `desk_ch1.png` ("×6 +60per glow!"), `desk_custom_play.png` ("×5 +50ntern glow!").
   - What's wrong: `pop()` only steps away from other small popups (`!t.big`), so a catch "+60" lands on the "×N Lantern glow!" callout created in the same frame.
   - Fix in `pop()` (render.js ≈ line 432): also test the big texts. Use `Math.abs(t.y − y) < (t.size + size) * 0.7` and `x` within `[t.x − size*2, t.x + t.txt.length * t.size * 0.55]`. When one is hit, set `y = t.y + dy * (t.size + size) * 0.75`.
6. **The page turn doesn't read as a page.** It is a thin cream crescent sliding over a muddy double exposure of both chapters.
   - Screenshots: `visual_page_turn.jpg`, `sheet_desk_turn_23.png`, `sheet_phone_turn_01.png`. For about 1 s the Ch3 bookshelves and the Ch4 round windows are both visible at 50 %.
   - Fix in render.js: drive the scene crossfade with the page edge instead of a time blend. While `this.page` is set, draw the **new** chapter's background layers clipped to `x > edgeX` and the old ones to `x < edgeX`. That is a wipe, so the page reveals the new chapter. Then draw the curl.
   - Make the curl wider and more paper-like:
     - `cw = max(70, VW*0.14)`;
     - the gradient `#fffaf0 → #f1dcae → #c9a978` with a 2 px `rgba(120,90,50,.5)` edge line;
     - a shadow `rgba(20,10,30,.35)` over 0.8·cw;
     - parchment back alpha `0.35*(1−t)`.
   - Lengthen `page.t` to 1.1 s and set `vis.t` to finish at the same time.
7. **Boo is too small to carry Smidge.**
   - Screenshot: `sheet_trapdoor_rescue.png` (zoomed: the ghost's body is about 55 % of Smidge's size). That is physically unconvincing and hard to read on a phone. The ghost body in `drone.svg` only covers x 36–92 / y 6–64 of the 128×96 viewBox.
   - Fix in `tools/art-characters/gen.js` `drone()` (line 456): wrap the arms, body, face and hand nubs in `<g transform="translate(64 36) scale(1.35) translate(-64 -36)">`. Don't scale the ribbon and ring, so the ring stays at (64, 92). Shorten the ribbon path to `M64 70Q60 76 64 80Q67 83 64 84`. Then regenerate `drone.svg`. As an alternative in render.js `drawDrone`, use `dw = 1.3u, dh = 0.975u` with the draw offset `-dh*36/96`, but then also move the world's ring offset to match.

## P3
1. **The timer bar at "low" pulses down to a dull brown.**
   - Screenshot: `visual_lantern.jpg` (desk x4_low). The pulse alpha is `0.6 + 0.4·sin(...)`, which sits at 0.2 in a pulse trough.
   - Fix in `drawLantern`: use `0.75 + 0.25*sin(time*10)` and the colour `rgba(255,140,40,…)`.
   - Note that DESIGN §7 asks for a **circular arc around the lantern**, but the HUD uses a bar under it. Either is fine; update DESIGN §7 to say "bar".
2. **The fill at ×1 with fireflies is a muddy brown-grey.** Screenshot: `visual_lantern.jpg` (x1_half). `#c98a2a` at alpha 0.55+0.15 over the dark glass looks brown. Fix: use `globalAlpha = 0.8` for every tier ≥ 1 (the colour itself shows the tier), with LANTERN_COL[0] `#e0a030`.
3. **Portrait phone: the play band is small** (about 19 % of the screen height, Smidge about 50 CSS px tall). There is a flat, empty lilac band between the HUD and the ceiling beam, and a large dark storey below.
   - Screenshots: `phone_play.png`, `sheet_phone_turn_01.png`.
   - Fix in `world.js computeLayout`, portrait only: `unit = min(w/6.2, h/8)` and `heroX = 0.15·w`. Or keep the unit and draw a second tile row of the vault, with arches and hanging banners, above `ceilY − 1.6u` so the top band isn't empty.
4. **Change Pictures grid at 390×844** (`phone_custom.png`, `phone_custom_bottom.png`): "Courtyard …" is cut off, the cards in row 1 have different heights (the background card has no Whole/Round row), and rows 2–3 hold 2+1 cards. Fix in `game/css/style.css` `.slot-grid` for `max-width: 480px`: `grid-template-columns: repeat(2, 1fr)`, `align-items: stretch`, and `.slot h4 { white-space: normal; font-size: 13px }`.
5. **The "Picture saved on this device!" toast covers the "Change Pictures" title.** Screenshot: `desk_custom_filled.png`. Fix in `style.css` `.toast`: `top: auto; bottom: calc(16px + env(safe-area-inset-bottom))`.
6. **The page edge and the "+1500" door bonus pass over Smidge** (`sheet_desk_turn_23.png` t = 10.9). That goes against "overlays never cover Smidge". It's brief and translucent, but you can avoid it in `drawPageTurn` by skipping the parchment fill and the curl inside a circle of r = 0.6u around the hero (`g.save(); g.beginPath(); g.rect(0,0,VW,VH); g.arc(heroX, hero.y, 0.6*u, 0, TAU, true); g.clip('evenodd')`).
7. **Ch3/Ch4 hazard beacons (white 4-point stars) look like the Ch3 ambient magic sparkles** (`desk_read_ch3.png`). Fix: in `_beaconSpr`, add a 2 px `#ff7a9a` ring around the white star so the warning reads as a signal. Then check that the ring stays distinct from Smidge's coral body.
8. **Under deuteranopia/protanopia, Smidge turns ochre, the same colour as the pumpkins** (`desk_read_ch2_deutan.png`, `desk_read_ch4_protan.png`). The shapes still tell them apart, so this is low risk. If you touch the pumpkins, darken their outline to `#5a2a0a` and add a lighter stem `#7cc06a` so their value differs from Smidge's in greyscale (`desk_read_ch1_grey.png`).
9. **How to Play at 844×390 uses about 10 px CSS body text** (`phoneL_how.png`). Fix in `style.css` under `@media (max-height: 420px)`: `.how-card p { font-size: 12px; line-height: 1.25 }`, and let the panel scroll.
10. **Housekeeping, not visual:** the game's `CLAUDE.md` still describes Ollie / the lighthouse (goal, status, rules), and render.js comments still say Ollie/Pip/hatches. Update both to Smidge/Boo/trapdoors.

## Checked and fine
- Every screen at all 3 sizes. Pause and Game Over (with stats) never hide Smidge.
- The HUD fits within the insets. Safe-area insets could only be emulated (Chromium reports 0), so a real notched iPhone is still unverified.
- Flip arc and turn-over (`sheet_desk_flip_up.png`), landing squash with dust, firefly catch spiral, soft bumps with "Boing!", the game-over hold.
- Fireflies glow in Ch3/Ch4. Trapdoors read as dark openings with beacons in the dark chapters.
- Custom hero and firefly in play and at night (`desk_custom_play.png`, `desk_custom_night.png`).
