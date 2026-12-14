# Visual QA — Dango's Lucky Oasis (2026-12-14)

Capture: `node tests/visual/capture.js` (Playwright + preinstalled Chromium, report-only) → `tests/visual/out/` (gitignored).
Jobs: `screens` (title / how / settings / customise / intro / playing / pause / magnet meter / magnet on / nap / game over / Score Card, at 1280×720, 844×390 @3x, 390×844 @3x, 1024×768 @2x),
`zones` (all four chapters in play on desk / iPhone / iPad + `burst_page_turn` sheet + `page_turn_mid`), `lineups` (4 coins + magnet + Dango + tumbles + melon per chapter, with `_deutan` / `_protan` / `_gray` Machado-2009 simulations),
`bursts` (carpet bank, Burble splash, coin flip/bounce/settle close-up, sink, tumble roll + head-on hop, magnet drop → grab → pull → splash while on → off → missed, pinch mid-field and near the top, catch, melon, Burble rumble, nap),
`overlap` (Dango under the HUD / ribbon / behind Burble), `deviceEdges` (notch insets, phone portrait, iPad portrait), `customPictures` (generated JPEG + PNG through the customise screen; play in palms and stars; game over).
Run time ≈ 6 min, **no console errors**. Every image was looked at.

## Overall
The art direction holds together well: warm storybook palette, outlines consistent, Burble is charming, Dango reads at every size.
**Coins pop on all four floors** (cream halo works, including the night chapter), the four coins are clearly different in shape **and** colour, the flip (|cos spin| squash) reads as a real spinning coin, the bounce + settle wobble is visible and decays nicely, tumbleweed bodies genuinely roll while the face stays upright, the magnet drop/bounce/hover/pull/aura sequence is legible, and the page turn (curled paper edge, props popping in behind it) is a lovely touch. The Score Card renders correctly on all four viewports. No P1s that block shipping; the items below are polish and readability.

## P1 — fix before release
None found.

## P2 — should fix

1. **Magnet catch popups pile up into an unreadable stack over Burble's face** — `burst_magnet.png` (frames 18–29), `burst_magnet_splash.png`.
   While the magnet pulls 4–6 coins in < 0.5 s, every `+N` is pushed at the same spot (`above(e.y, 118)`), so "+14 / +16 / +18 / +20 / Combo ×5!" overprint each other and the fountain.
   Fix `game/js/render.js:243`: stagger magnet catches and merge late ones:
   ```js
   const live = this.texts.filter(t => t.t < 0.35 && /^\+\d/.test(t.text)).length;
   this.texts.push({ x: e.x + (e.magnet ? ((live % 3) - 1) * 26 : 0), y: above(e.y, 118) - (e.magnet ? (live % 3) * 20 : 0), text: '+' + e.score, t: 0, life: e.magnet ? 0.6 : 0.8, col, size: e.magnet ? 22 : 28 });
   ```
   (and in the `Combo ×N!` push on line 244 use `delay: 0.06` only when `!e.magnet`, size 22 when `e.magnet`).

2. **Grey-blue seam band at the top/bottom of the stage on tall screens** — `edge_ipad_portrait_play.png` (y ≈ 520–580 and ≈ 1410–1450 px), `edge_portrait_play.png` (y ≈ 700–760 / 1260–1290).
   `_seaBlend` fades the island edge colour to `rgba(127,135,148,0)` (cool grey from the bee game), so the mid-gradient is a bluish band over the brown sand surround.
   Fix `game/js/render.js:817`: fade to the same colour at alpha 0, e.g. `q.addColorStop(1, col.replace(/^#(..)(..)(..)$/, (m, r, g2, b) => 'rgba(' + parseInt(r, 16) + ',' + parseInt(g2, 16) + ',' + parseInt(b, 16) + ',0)'));` (or store `palette.json` `sea` as an `[r,g,b]` and build both stops from it).

3. **Chapter ribbon hides Dango when he flies up behind Burble / under the ribbon during the intro** — `overlap.png` frame "behind Burble" (only his ear tips show between the "Chapter 1 · Catch 16 coins!" pill and the basin).
   `side()` (`game/js/render.js:807–808`) locks `b.y` when the ribbon starts. Fix: re-check while it is shown and fade instead of hide:
   ```js
   const side = b => { const T = this.world && this.world.dango; const ty = T ? T.y - (T.z || 0) : 999;
     if (b.y == null) b.y = ty < 250 ? 420 : 127;
     b.ghost = Math.abs(ty - 40 - b.y) < 70;   // Dango's head is under the ribbon
     return b.y; };
   ```
   and in `draw` (line ~788) use `g.globalAlpha = al * (b.ghost ? 0.35 : 1)`. Same behaviour the HUD groups already have (`_hudFade`).

4. **Portrait phones: the game is a 390 px-wide strip with ~60 % empty surround; HUD dots are ~3 px** — `edge_portrait_play.png`, `scr_portrait_hud_meter.png`, `scr_portrait_hud_magnet.png`.
   The rotate card (`scr_portrait_rotate.png`) does the job for real players, but once dismissed the magnet-meter dots (radius 3.6/4.6 logical px, `game/js/render.js:774–778`) become ≈ 1.5 px at this scale.
   Fix: in portrait scale the HUD by `k = this.portrait ? 1.5 : 1` (wrap `_hud` in `g.save(); g.translate(left, top); g.scale(k, k); g.translate(-left, -top)`), and raise the dot radii to `on ? 5.2 : 4.2` with `step = Math.min(12, 126 / (every - 1))` on every layout (they are also on the small side on iPhone landscape, `scr_iphone_hud_meter.png`).

5. **Copper (coin 2) and jade (coin 3) collapse to the same olive under deuteranopia/protanopia and to the same mid-grey in greyscale** — `lineup_0_deutan.png`, `lineup_3_protan.png`, `lineup_*_gray.png`.
   Shapes (scalloped flower vs. hexagon) and stamps (heart vs. ring) still separate them, so this is not blocking, but a colour-blind child sees "two brown coins". Fix in `tools/art-characters/gen.py` (coin_3 palette): lift jade to a lighter, bluer green, e.g. fill `#2fbf8f` → `#44d1b0`, shadow `#1d8f6a` → `#2a9e88`, so its luminance sits clearly above copper (`#e0562a`); regenerate `game/assets/default/coin_3.svg`. Gold and silver-blue are distinct in every simulation.

## P3 — polish

6. **Sinking coin keeps a full-size shadow while the coin shrinks to 30 %** — `burst_sink.png` (left 0.8 → 0.0). Fix `game/js/render.js:412`: compute the same `s` as `_coin` (`left < blink ? 0.3 + 0.7 * left / blink : 1`) and multiply `13 * k * s, 5 * k * s`.
7. **Tumbleweed hop after a head-on bump is only 3–9 px** — `burst_tumble_roll.png` (rows 4–5): the squash is visible but the hop barely leaves the ground at stage scale. Bump `tumbleHop` vz in `world.js` CONFIG (`_tumbleHop` strength) by ≈ 1.5× so the bounce reads as a "boing".
8. **"Boing!" popup lands on Burble's face during the nap** — `burst_nap.png` frames 1–3 (Dango at y 470, text at `above(y,118)` ≈ 350 sits on the basin). Use `above(e.y, 96)` for the pinch text or offset it sideways (`x: e.x + 40`).
9. **"A magnet!" label can start under the HUD when the item spawns near the top** — `overlap.png` last frame, `burst_magnet_gone.png` frame 1–2 (label grows past the crop top). `game/js/render.js:252`: clamp `y: Math.max(110, above(e.y, 90))`.
10. **Custom hero sticker sits a bit high and the carpet is very thin under it** — `custom_play.png`, `custom_play_stars.png`: fine for a photo, but a 4–6 px darker teal under-edge on the stand-in carpet would ground it.
11. **Night chapter: the magnet item's red glow is the only warm accent near lanterns** — reads well (`lineup_3.png`); no change needed, noted as verified.

## Verified OK (no action)
- Every screen at all four viewports: no text overflow, buttons ≥ 44 px on touch, Score Card modal and the card image (`scorecard_image.png`) correct.
- HUD magnet meter: 7/12 dots and the draining red bar are clear on desk/iPad; the bar blinks in the last 1.5 s; HUD groups fade when Dango flies under them (`overlap.png`).
- Night chapter readability: Dango, tumbles (tan on violet), coins (halo) all clear (`zone_*_3_play.png`, `lineup_3.png`).
- Coin motion: ballistic arc, flip squash, 1–2 bounces, decaying settle wobble (`burst_coin_flip.png`), sink + sand puff (`burst_sink.png`).
- Tumble roll: body rotation tracks distance, face stays upright (`burst_tumble_roll.png`).
- Page turn: old page slides left with a curled, shaded edge; new props pop in behind it; ribbon readable (`burst_page_turn.png`, `page_turn_mid.png`).
- Melon grab: "+1 ♥" well above Dango (`burst_melon.png`); nap → game-over panel with Dango napping in the free strip (`burst_nap.png`).
- Notch insets: HUD buttons clear a 47 px inset (`edge_iphone_inset47*.png`).
- Custom pictures: hero (round), coin sticker and floor photo load from the customise screen and survive chapter changes (`custom_*.png`).
