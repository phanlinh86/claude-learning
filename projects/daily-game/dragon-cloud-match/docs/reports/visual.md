# Visual QA — Sora's Sky Nest (2026-11-30)

**How it was checked:** `node tests/visual/capture.js [outDir|-] [sections]` (sections: `screens,seasons,xfade,cb,motion,shield,sleep,custom`, default all; output `tests/visual/out/`, gitignored). Playwright + Chromium, time frozen (`setSpeed(0)`) and stepped exactly with `Game.step(1/120)`.
Sizes: desktop 1280×720, iPhone landscape 844×390 @3x touch, iPhone portrait 390×844 @3x touch, iPad landscape 1024×768 @2x touch. iPhone notch insets are simulated (47 px L/R + 21 bottom landscape; 47 top + 34 bottom portrait) by padding `#safeProbe`/`.screen`, shown as red bands.
156 PNGs reviewed: every screen at 4 sizes, all 4 seasons (peek / play / one open / wiggle / match / flyers / clear), the level crossfade, card flip, wrong-pair wiggle, Sora hover wing flaps, Sora flight, match → eggs to nest, Puffle squash, shield grow, shield pop, game-over sleep, custom pictures (hero round, egg pair, wall), colour-blind filters on the 6×4 winter board.
An extra numeric probe (scratch script) measured how much of a face-up egg Sora's sprite covers, every 50 ms after each tap, on all four boards.

Key sheets copied here: `visual_sora_over_egg.png`, `visual_shield_pop.png`, `visual_colourblind_winter.png`.

**Overall:** the art is strong and consistent. Pastel sky palette, clear periwinkle card backs against each season's bench, and all 12 eggs can be told apart in colour. The HUD reads well at every size, Puffle/nest/eggs land in the right place, and the shield grow and pop are lively. No P1 crash-level visual bugs. Two issues hurt the memory game itself (P1 below). The rest is polish.

---

## P1 — fix before release

### P1-1 Sora flies across the egg the child has just turned over
- **Where:** all boards and sizes. Most visible on desktop/iPad, with cards in column 0–1 and on wrong pairs. See `visual_sora_over_egg.png`, frames 2–6: Sora crosses the lightning egg while the card wiggles. The same happens in `s0_desk_4oneopen.png` (drop egg half covered) and `s3_iphone_4oneopen.png` (check egg covered).
- **Why it matters:** in a memory game, the wrong pair is the information the child has to remember. Sora passes in front of it for up to **0.2 s** and covers up to **88 %** of the egg. This happens on about 1 tap in 8 on the 5×4 and 6×4 boards (measured). At rest she is clear (≤ 0.2 % average).
- **Cause:** `world.js:569` targets the gutter on a fixed side (`card.cx < 540 ? right : left`), whatever side Sora is coming from. To get there she flies over the card. `render.js:538-548` draws her above the cards at full opacity.
- **Fix (both parts):**
  1. `world.js:569`: approach from the near side, so the path never crosses the card. Latch the side once per tap, or it flips while she moves. In `tap()`, set `this._side = this.sora.x < card.cx ? -1 : 1;`. Then:
     `tx = this._side < 0 ? card.x - 6 : card.x + card.w + 6; ty = card.cy - card.h * 0.18;` (mid-height of the gutter, not the 4-card corner. See P2-1.) Keep the existing `soraMinX/MaxX` clamp. If the near side is outside the board, which only happens at the outer columns, use the other side.
  2. `render.js` `_sora()` before `g.save()` (line 539): fade her over any face-up egg:
     ```js
     let over = 0; for (const c of w.cards) if (c.state === 'up' || (c.state === 'matched' && (c.popT||0) < 0.3)) { const r = Math.min(c.w, c.h) * 0.37; if (Math.abs(x - c.cx) < r + 26 && Math.abs(y - c.cy) < r + 24) over = 1; }
     this._soraA += ((over ? 0.4 : 1) - (this._soraA ?? 1)) * Math.min(1, (this._dtLast || 1/60) * 18);
     g.globalAlpha = this._soraA;   // … reset to 1 after g.restore()
     ```
     Apply the same alpha to `_shield()` (line 559: `g.globalAlpha = 0.92 * this._soraA`).

### P1-2 Game-over panel says "End of the shift!" (left over from the factory fork)
- **Where:** game-over screen at every size (`scr_*_over.png`). `game/index.html:63`.
- **Fix:** `<h2 class="over-title">Puffle is sleepy!</h2>`. Or, to match the canvas banner "Time's up!" / "Puffle needs a nap…": `Nap time, little dragon!`. Check that `extras.js` score-card text does not reuse the old word.

---

## P2 — should fix

### P2-1 Sora's resting spot covers the corner of the card above or beside the tapped one
- **Where:** iPhone landscape 4×4 and 5×4, e.g. `s2_iphone_6match.png`. Sora sits on the lower 40 % of the face-down card (row 0, col 2). Also in the shield shots, where the 104 px bubble × 0.8 = 83 px covers corners of up to 4 cards.
- **Cause:** the hover target is the card's top corner (`world.js:569`, `soraHoverDY: -6` at `world.js:93`), which is where 4 cards meet. Sora is 67 px wide at 0.8 scale and the gutter is 12 px.
- **Fix:** with P1-1.1 (`ty = card.cy - card.h*0.18`) she overlaps only two cards' side margins. Also reduce her size over the board: `render.js:538` `const small = y < FLOOR_Y && x > BOARD.x ? 0.66 : 1;` (55 px wide: margin per side ≈ 21 px, which equals the empty margin beside a 0.74-sized egg on an 89 px card, so no egg is covered). The bubble follows automatically (`d = 104*sc*small`).

### P2-2 "+6s" time pop overlaps the "+15" match pop and the top row of cards
- **Where:** `s1_iphone_8clear.png` ("+6s+15" run together), `s2_iphone_6match.png`, `s3_iphone_7flyers.png`, `custom_match.png`. `render.js:624` puts HUD texts at `y = gy + gh + 22` ≈ y 68–90. That is below the HUD band (0–64) and on top of the board (starts y 76), at the same x as the right-hand top cards.
- **Fix:** keep the pop inside the sun-clock bar, at the tip of the fill:
  `render.js:624` → `t.x = gx + Math.max(40, (gw - 4) * k) - 4; t.y = gy + gh / 2 + 1 - 16 * (t.slot || 0); this._oneText(t, 10);` with `size: 20` at lines 176/178. Draw it after the bar and before `g.restore()` at line 615, so it pulses with the gauge.

### P2-3 "Pop! Saved!" is hidden under the HUD when Sora is over the top row
- **Where:** `visual_shield_pop.png`. The text sits behind the "186s" pill on desktop and iPhone. `render.js:175` puts it at `y - 50`. With Sora at y ≈ 95 it lands at y 45, inside the HUD, which is drawn later.
- **Fix:** `render.js:175` → `const ty = (e.y ?? 200) - 50 < 96 ? (e.y ?? 200) + 58 : (e.y ?? 200) - 50;` and use `y: ty`. Also clamp x: `x: clamp(e.x ?? 120, 90, 870)`.

### P2-4 A costly miss gives no visual signal (time silently drops)
- **Where:** `render.js:171`. `miss` with `broke:true` does nothing, so the sun-clock jumps down by `missTime` seconds with no cue. Sora's `oops` face (`world.js:423`) is the only sign, and it is small.
- **Fix:** `case 'miss': if (e.broke && e.lost > 0.05) { const n = this.texts.filter(q => q.hud).length; this.texts.push({ x: 0, y: 0, text: '−' + Math.round(e.lost) + 's', t: 0, life: 0.9, col: '#e5483c', size: 20, hud: true, slot: n }); this.hurryT = 0; } break;` (`hurryT = 0` makes the bar pulse once). Use the P2-2 placement.

### P2-5 Honeycomb (hexagon) egg reads as "dots", like the polka-dot (round) and speckled (octagon) eggs, in greyscale and deuteranopia
- **Where:** `visual_colourblind_winter.png`. In greyscale, hexagon (row 0 col 5) and round (row 1 col 4) are both mid-grey with light circles. In deuteranopia, hexagon and octagon are both olive with light dots. Every other egg is clearly distinct under all 4 filters: heart, drop, check, star, diamond band, zigzag, moon, clover and bolt are all fine.
- **Cause:** `tools/art-characters/gen.py:550-555`. 63 small light hexes (r 5.9) blur into dots at 50–60 px.
- **Fix:** make it a dark-on-light pattern with **fewer, larger** cells, so it differs in both luminance and shape: in `EGGS["hexagon"]` (gen.py:508) set motif `#8a3f08`, motif outline `None`. In `egg_motif`: `r = 10.5` and draw `PG(hex_pts(cx, cy, r*0.78), fill="none", stroke=mc, stroke_width=3.2)` (outline hexes, not filled), so it reads as a honeycomb net. Then re-run `python3 tools/art-characters/gen.py`.

### P2-6 iPhone held upright ("Play upright anyway"): cards are 36 CSS px and half the screen is empty
- **Where:** `scr_phoneP_playing.png`, `s*_phoneP_3play.png`. The 960×540 stage is fitted to 390 px of width (scale 0.406). Card widths are 43 px (4×3) and 36 px (4×4, 5×4, 6×4), below the 44 pt touch-target guideline. A 350 px plain lilac band sits above the HUD. The rotate prompt (`scr_phoneP_rotate.png`) is good and appears first, so this only affects children who dismiss it.
- **Fix (cheap):** `render.js:51` in portrait, crop the stage to the playfield (x 20…920, the band left of Puffle's nest and right of the board are empty): `this.cssScale = H > W ? Math.min(W / 900, H / LH) : Math.min(W / LW, H / LH);` and `render.js:58` `this.ox = H > W ? -30 + (this.VW - 900) / 2 : (this.VW - LW) / 2;`. Cards become 39 / 46 px (+7 %). Moving the HUD down is already handled.
  **Fix (proper):** a portrait layout in `world.js` (`BOARD = {x:40,y:200,w:460,h:640}` on a 540×960 stage, `LEVELS` transposed). That is bigger work and belongs in the build team's backlog.

---

## P3 — polish

| # | Issue | Where | Fix |
|---|---|---|---|
| P3-1 | HUD pills are see-through (0.88). The wall's lilac rail pills show through the score and shield pills as a "double pill". | all sizes, `render.js:586` | `fill || 'rgba(255,248,234,.97)'` |
| P3-2 | Empty shield slots and the dashed empty-bubble badge are faint (0.16 / 0.35 alpha on cream), so a 4-year-old barely sees "5 slots to fill". | `render.js:631, 644-645` | empty slot `'rgba(46,52,120,.26)'` + 1.5 px stroke `'rgba(46,52,120,.35)'`; badge dash alpha `.55`, ghost bubble `globalAlpha = 0.7` |
| P3-3 | Puffle's squash on egg landing is hard to see (peak ≈ 0.07, `motion_puffle_squash.png`). | `world.js:129` | `puffleSquashKick: 2.0` (peak ≈ 0.11, still under the `0.12` clamp) |
| P3-4 | At game over Sora falls with the curled `dragon_sleep` sprite (`motion_sleep.png`, frames 0–3), so she looks like a dropped object. | `render.js:545` | while `st==='sleep' && cm.y < FLOOR_Y - 30` use `dragon_1` (wings folded), and switch to `dragon_sleep` on landing |
| P3-5 | Puffle sleeps with both the SVG "z" puffs and the renderer's text `z`, so the z's double up. | `render.js:512` | drop the text `z` for Puffle (keep Sora's at line 550) |
| P3-6 | "brave +5!" sits 24 px below the matched card's "+15" and spills onto the card below. | `render.js:168` | `y: y - 30` (above the main pop, `delay: 0.08`) |
| P3-7 | Wing flap uses 2 frames at ≈3.3 Hz (`motion_wings_hover.png`). It reads well; the wings-down frame barely shows the wings. | `dragon_1.svg` | make the lower wing 15 % larger, or add a mid frame later |
| P3-8 | Custom egg flyers leave the card as full-size round photos (≈ 70 px), larger than the egg flyers. | `render.js:522` | for `f.kind==='custom'` use `sz = 0.8 * (f.size||56)/56` |
| P3-9 | Title screen (portrait): the logo sits on a 350 px plain band above the board. | `scr_phoneP_title.png` | after P2-6 this shrinks; or set `.title-wrap{justify-content:center}` for `(orientation:portrait)` |

## Checked and fine
- **Safe areas:** with simulated notch insets, the canvas HUD (score x ≥ 87 css, shield pill ≤ 640 css) stays clear of both notches. The HTML pause/mute buttons use `env(safe-area-inset-*)` (`style.css:376, 425`), so on a real device they move inside the inset. Panels (settings, how-to, custom, over) stay within the insets.
- **Ribbons** ("Remember the eggs!", "Go!", "Bubble shield!", "Hurry, hurry!") ride on the cloud floor at y 507. They never cover cards or Sora at any size. **Banners** ("Summer done!", "Time's up!") only show during clear/over, when nothing can be tapped.
- **Seasons:** each bench colour contrasts the periwinkle backs and cream faces (spring mint, summer sand, autumn apricot, winter ice). The crossfade (`motion_xfade.png`) is smooth with no hitch frames.
- **Card flip** (`motion_flip.png`): clean squash through edge-on, lift and shadow. **Wiggle:** clear red tint and shake.
- **Match → nest** (`motion_match_flyers.png`): a soft arc below the HUD. Eggs land in the bowl with a ring and sparks.
- **Shield:** the grow overshoots once and settles (`motion_shield_up_*`). The pop gives a bubble burst and ring. The HUD badge switches to "Sora in a bubble" and the meter empties correctly.
- **Custom pictures:** the round hero, the egg-pair photo (circle-masked on cards) and the mirrored wall tile all render. The bench stays opaque over a busy wall.
- **iPad 1024×768:** the stage letterboxes vertically and the extra floor band looks intentional. Cards are 89 × 1.07 ≈ 95 css px, which is generous.
