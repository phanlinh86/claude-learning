# Visual QA: Rivet's Treasure Catch (2026-12-04)

Art-director pass over every screen, every weather, the level transitions, the motion and readability. I looked at every capture myself.

## How it was tested
- `tests/visual/capture.js` (parts: `screens levels trans bursts lineups custom`) → `tests/out/visual/*.png`
  - Viewports: `d1280` 1280×720 · `iphoneL` 844×390 touch DPR 3 · `iphoneP` 390×844 touch DPR 3 · `ipad` 1024×768 touch DPR 2 · `ipadpro` 1366×1024 touch DPR 2.
  - Screens: title, how to play, settings, change pictures, pause, game over, Score Card (`screen_*_<vp>`). Banner and play (`play_banner_*`, `play_zone0_*`), every weather in play (`zone{0..3}_play_<vp>`).
  - Transitions: crossfade + banner at 250, 700 and 1400 ms (`trans_<a>to<b>_<ms>_<vp>`, for d1280, iphoneP and ipad).
  - Motion contact sheets (`burst_fire, burst_flight, burst_catch, burst_gold, burst_bonk, burst_miss, burst_roll, burst_hop, burst_move, burst_turn, burst_gust`).
  - Readability lineups for every zone: normal, greyscale, deuteranopia and protanopia, with coins, gold, coconuts in the sky, sea and sand bands and X marks / coconut rings on the sand (`lineup_zone<z>_<filter>_<vp>`). Popup texts frozen on every zone (`texts_zone<z>_<vp>`).
  - Custom pictures set through Change Pictures with `setInputFiles`: transparent PNG hero, an opaque photo for the coin, a transparent PNG rock for the coconut, and photo-like day/night JPEGs for Sunny Cove and Snowy Bay (`custom_*`).
- `tests/visual/closeups.js` → 1280×720 at DPR 3 close-ups of Rivet's 4 frames, facing left, a coin in the basket, the ship and the items (`close_*`).
- `GAME_DIR=<patched copy> OUT_SUFFIX=_mock` runs both scripts against a patched copy of `game/`. I used it to check fixes 1–3 below; the results are in `tests/out/visual_mock/`.
- Montages: `tests/out/visual/m_*.png` (`python3 -I tests/visual/montage.py`).
- There were no console errors in any run.

## What's already good
- The X marks are rust-red and readable on every sand, in greyscale and in both colour-blind filters. The coconut ring is dashed brown, so it's easy to tell apart. Gold gets a warm glow. Nothing hides the marks: Rivet's shadow is lighter, and the marks are drawn before items.
- Coins can be told apart by their emblem (anchor, shell, wave) in greyscale and with colour blindness. The gold coin stands out by size, halo and star. The coconut is darker and bigger and has a fibre texture. All of them are readable on all 4 skies and seas (`lineup_zone*`).
- The ship is a clear mid-ground prop at every aspect ratio. On a portrait phone it sails 360–600 (hull 270–690), inside the visible 200–760. On 4:3 iPad the whole 960-px scene shows. The waves cover the hull bottom with no gap.
- Ground mirroring and the wave/cloud tiling have no seams. There are no black bars or stretched blur at any viewport.
- The crossfade between weathers is clean. The level banner reads well and sits in the upper sky on portrait.
- Popup texts (+10, +50, Bonk!, Streak lost, ×2 STREAK!, Treasure chest full!) read well on all 4 zones. No HUD overlap was found. The spring button sits in empty sky (iPad / portrait) or the corner (iPhone landscape).
- The motion works: cannon glow → fire puff + recoil; the coin arc spins; catch squash + happy + ring; bonk → Bonk! + star burst + blink; a missed coin hops, sinks and fades; the coconut bounces, rolls and fades; the Spring Hop arc + shrinking shadow + landing squash.

## Findings

### P1
1. **Sky extension seams on every non-16:9 screen** (`play_zone0_ipad`, `zone*_play_ipadpro`, `play_zone0_iphoneP`, `m_levels_iphoneP`, `play_zone0_iphoneL`).
   - Above the scene (iPad 4:3, portrait) there is a hard horizontal line. The averaged fill is lighter than the sky's top row, and the sun glow is cut flat.
   - On iPhone landscape there is a vertical step at the scene's left edge: (164,204,221) next to (135,193,230). The 96-px column average includes the sun glow.
   - **Fix** (verified in `tests/out/visual_mock/m_seams.png`, seam deltas now ≤ 3):
     - `render.js:322`: `tg.drawImage(spr, sx0, 0, Math.round(96 * this.px), sh, 0, 0, 1, sh)` → `tg.drawImage(spr, sx0, 0, 1, sh, 0, 0, 1, sh)` (use the exact edge column).
     - `render.js:324`: `col(sw - Math.round(96 * this.px))` → `col(sw - 1)`.
     - After `render.js:330`, fade the exact top row up into the flat fill:
       ```js
       { const fadeH = Math.min(dy + 1, Math.round(160 * this.px)), f = document.createElement('canvas'); f.width = c.width; f.height = fadeH;
         const fg = f.getContext('2d'); fg.drawImage(c, 0, dy + 1, c.width, 1, 0, 0, c.width, fadeH);
         fg.globalCompositeOperation = 'destination-in'; const gr = fg.createLinearGradient(0, 0, 0, fadeH);
         gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,1)'); fg.fillStyle = gr; fg.fillRect(0, 0, c.width, fadeH);
         g.drawImage(f, 0, dy + 1 - fadeH); }
       ```
2. **The basket is too big for Rivet** (`close_rivet_idle/zap/jet/left.png`, `m_close_rivet.png`).
   - At 64×48 the basket is as tall as his body and 80 viewBox units wide, while his back is only 36–66. It covers the back of his head, the bandana and the ear.
   - The dizzy stars half-hide behind the rim, and the hop frame's flying ear disappears. He reads as "a basket with legs".
   - **Fix** (verified in `tests/out/visual_mock/m_close_rivet.png`: head, bandana, ear and dizzy stars all visible, basket still sitting on the back, caught coin still shows in the rim):
     - `render.js:29`: `BK_W = 64, BK_H = 48, BK = 0.8` → `BK_W = 52, BK_H = 39, BK = 0.65`.
     - `render.js:635` and `render.js:641`: `5 * face` → `8 * face`.
     - `world.js:59`: `rimOff: 46` → `rimOff: 39`, so the smaller basket's bottom stays on his back (rim 391). The bot reads `c.rimOff`, so it follows.
     - Mechanics owner, optional: `catchHalfW` 36 → 32 (`world.js:63`) and Easy 44 → 40 (`world.js:190`), so the catch zone stays about a coin radius beyond the visible rim.

### P2
3. **A custom background in landscape replaces the sea** (`custom_play_zone0_d1280`, `custom_play_zone3_d1280`). The photo fills the whole screen, so the wave band floats as a strip over grass or city, with photo again below it. Portrait already does this correctly.
   - **Fix** (verified in `tests/out/visual_mock/custom_play_zone0_d1280.png`):
     - `render.js:270`: `if (VH > VW * 1.2) return this.customBgTall(slot, c, alpha);` → `return this.customBgTall(slot, c, alpha);` (the photo goes in the sky band, the zone's own sea below).
     - `render.js:290`: `(this.SY + 330)` → `(this.SY + 300)`.
4. **A custom coconut looks like a custom coin** (`custom_lineup_zone0_d1280/iphoneP`). Both are a white disc with a ring, and the hazard reads as a big coin sticker.
   - **Fix** at `render.js:584-585`: fill `rgba(109,67,37,0.30)` instead of white, and draw the ring dashed like the coconut's sand ring: `g.setLineDash([6, 4]); g.lineWidth = 3.5; … g.stroke(); g.setLineDash([]);`.
5. **One fully black frame when adaptive quality steps down** (`zone0_play_ipad.png` is entirely black). `adapt()` calls `R.resize()` after `draw()`, which clears the canvas, and the cleared canvas gets composited before the next draw. I saw two step-downs per session on the iPad viewport (px 2.13 → 1.6 → 1.2).
   - **Fix** at `main.js:376`: add `this.renderer.draw(this.mode);` right after `R.resize();`. Or swap `main.js:389`/`390` so that `adapt` runs before `draw`.
6. **Popup scores are tiny on phones** (`texts_zone*_iphoneP`). `+10` is 20 logical px, which is about 14 CSS px on a portrait iPhone. Items are already drawn 1.35× on phones, but texts are not.
   - **Fix** at `render.js:685`: `g.scale(pop, pop)` → `const tk = !t.big && this.cssScale < 0.8 ? 1.35 : 1; g.scale(pop * tk, pop * tk);`.

### P3
7. **Ship turn-around**: the ship flips through a sliver 0.12 wide (`burst_turn` #8), so it looks like a paper card. **Fix** at `render.js:379`: `0.12` → `0.35` (both places), so the flip is a quick cartoon pop.
8. **The gold doubloon almost vanishes edge-on** while it spins (`burst_gold` #1–3). It's the rarest item and should never look thin. **Fix** at `render.js:577`: `Math.max(0.18, …)` → `Math.max(it.kind === 'gold' ? 0.4 : 0.22, …)`.
9. **A custom silver coin's ring is invisible**: `#dfe6ec` on a white disc (`custom_lineup_zone0_d1280`). **Fix** at `render.js:33`: `'#dfe6ec'` → `'#8fa3b5'`.
10. **A custom hero has no dizzy cue** (`custom_dizzy_*`): only a tiny wobble. **Fix** at `render.js:625`: when `s.frame === 'zap'`, also draw 3 `p_dizzy` sprites (14 px) circling at radius 18 around `(0, -fh/2 - 8)`, with angle `this.time * 5 + i * 2.1`.
11. **The title tagline pill runs edge to edge**, with its rounded ends cut off, on desktop and iPad (`screen_title_d1280`, `screen_title_ipad`). **Fix** at `css/style.css:164`: add `max-width:min(92vw,calc(var(--u)*78));box-sizing:border-box`.
12. **How to Play (desktop)**: the line wraps after `D`, so the next line starts with an orphan comma, ", or move the mouse" (`screen_how_d1280`). **Fix** at `index.html:89`: wrap `<kbd>D</kbd>,` in `<span style="white-space:nowrap">…</span>`.
13. **Score Card**: the Game Over panel and its red NEW! badge peek out behind the modal (`screen_scorecard_d1280/iphoneL`). **Fix**: in `extras.js` `openCard()` (line 217), set `$('scrOver').style.visibility = 'hidden'`, and reset it to `''` in `close()` (`extras.js:210`).
14. **Change Pictures**: the "Picture saved" toast covers the Reset all / Done buttons on desktop (`custom_screen_filled_d1280`). **Fix** in `ui.js:134` `toast()`: while `#scrCustom` is visible, set `t.style.top = '12px'; t.style.bottom = 'auto'`, and restore it afterwards.
15. **Portrait phones**: the gameplay sits in the bottom 45 %, and the top is the same cloud strip repeated 3 times (`play_zone0_iphoneP`). This is readable but empty. There are two options:
    - Narrow phone portrait to `VW = 520` at `render.js:63` (`ar >= 0.6 ? 720 : 520`). Everything gets 8 % bigger, and the play range becomes about 270–690.
    - Or add one faint far element per zone in the upper sky.
    This is a design call, so I haven't changed it.
16. **A silver coin edge-on over a white cloud** is briefly hard to see (`burst_flight` #7). Face-on, its slate rim works. No change needed unless playtest complains.

## Not changed
- `tests/visual/mobile_capture.js`, `extra_capture.js` and `mock_portrait_fix.js` are left over from the Shelly scaffold and target the old cloud scene. They can be deleted.
- Real-device check is still open: Safari on iPhone and iPad, especially the DPR 3 backing-store cap and safe areas with a real notch.
