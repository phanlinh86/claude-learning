# Visual QA / art direction — Nimbi's Toybox Tunes (2027-01-01)

Captured with `node tests/visual/capture.js` (rewritten for this game: sections
`screens, zones, transition, motion, custom, cb, faces`; about 95 images in `tests/visual/out/`, which is gitignored; 0 page errors).
Sizes: desk 1280×720; iPhone landscape 844×390 @3x touch; iPad landscape 1024×768 @2x touch; iPad portrait 768×1024 @2x touch.
The game is frozen (`setSpeed(0)`) and stepped exactly with `Game.step(1/120)`, seed 1. I looked at every image.
Line numbers are for `game/js/render.js` unless another file is named.

## Summary
The game looks lovely: warm toy-chest frame, clear sky-blue card backs on a honey bench, a cute Nimbi and Tinka,
four zones you can tell apart at a glance (sunny shelf, pastel blocks, plush pile, starry indigo), a readable HUD on
every size, and no black bars anywhere (the letterbox is filled with the lid planks, the floor and extra wall tiles).
The "Floaty gravity!" sign and the gravity gauge read well. Level-clear confetti, the wiggle on a miss, the chord popup and the
sleeping game over all work, and nothing is scary.
Most important problems: the **"Down we go" zone slide never plays** (bug), **two note pairs that look almost the same for
colour-blind players**, and **Nimbi is hard to find on the board** (small, white on the white card-back emblem, and
faded to a ghost on face-up cards).

## P1 — must fix

### P1-1 The zone transition ("Down we go") never plays; the new zone just pops in
`transition_desk.png`, `transition_iphone.png` (frame 0 already shows the Block Bin, no slide in any frame).
When a level loads, the world sends `deal` and then `levelUp`. `main.js:256` (`deal`) calls `_setLevelVisuals(s, false)`, which starts the slide
(`vis = {cur: s, prev: old, k: 0}`). Then `main.js:270` (`levelUp`) calls it again with the same zone, and `render.js:91`
treats "same zone" as instant (`vis = {cur, prev: -1, k: 1}`), so the slide is cancelled in the same frame. Weather and audio are also reset twice.
**Fix** (either one, best both):
- `render.js:91`: do not cancel a slide that is already running:
  ```js
  if (!instant && season === this.vis.cur) { this.prewarm(season); return; }   // already there / sliding there
  if (instant) this.vis = { cur: season, prev: -1, k: 1 };
  else this.vis = { cur: season, prev: this.vis.cur, k: 0 };
  ```
- `main.js:270`: only switch when it is still needed:
  `case 'levelUp': { const s = e.season != null ? e.season : e.level % 4; if (s !== this.renderer.vis.cur) this._setLevelVisuals(s, false); } break;`

### P1-2 Two note pairs look almost the same for colour-blind players (and in greyscale)
`cb_iphone.png`, `cb_desk.png` (panel 2 = deuteranopia, 1 = greyscale), `faces_iphone_6x4.png`.
- **drop vs diamond**: both are **quavers** (`Q`), and with deuteranopia both turn the same mid blue. Only the small motif
  (drop or diamond, about 10 px on the phone) tells them apart.
- **hexagon vs clover**: both are **crotchets** (`C`), and with deuteranopia both turn olive-yellow. In greyscale both are light grey
  (the clover `#9fdc3a` and the orange `#ff8f2e` are almost equally bright).
Glyph spread today: C×4 (heart, hexagon, triangle, clover), Q×3, B×3, S×2, so the crotchets share too much.
**Fix** (`tools/art-characters/gen.py:458-471`, then run the generator again):
```python
"diamond":  ("#9b5ad9", "#7a3fb5", "#4f2380", "#ffffff", "B"),   # was Q → beamed pair (no other blue beamed note)
"clover":   ("#4fae2e", "#3a8a1c", "#22580c", "#f4ffe0", "Q"),   # was bright lime C: darker green + cream motif, quaver
```
That gives C×3, Q×3, B×4, S×2. Drop and diamond now differ in glyph. Hexagon and clover differ in glyph and brightness
(the clover is clearly darker in greyscale and in deuteranopia). Moon stays a pale quaver, so it is still very different from the dark clover quaver.
Then run `cb` again and check that all 12 are different in panels 1–3.

## P2 — should fix

### P2-1 Nimbi gets lost on the board: small, white on the white emblem, then a 0.32-alpha ghost
`motion_hop_floaty.png` (frames 4–9), `scr_iphone_playing.png`, `zone_iphone_3treasure_play.png`, `motion_miss.png`.
On the board Nimbi shrinks to `minW/170` (0.45 on the 6×4 board, about 25 CSS px tall on the iPhone). His white body passes over
the white note of the card-back emblem, so he almost disappears. On a face-up card he fades to 0.32 alpha and sits over the
note head (the bolt note in `zone_iphone_3treasure_play.png` is washed out white).
**Fix**:
- `render.js:628`: `clamp(minW / 170, 0.45, 0.62)` → `clamp(minW / 150, 0.55, 0.66)`.
- `render.js:633`: `over ? 0.32 : 1` → `over ? 0.6 : 1`. Also move him clear of the note: when `over`, draw him offset to the card's
  top-right corner, e.g. `x += c.w * 0.32; y -= c.h * 0.30` (keep `c` from the loop at line 632).
- `render.js:637`: make his contact shadow darker so he separates from the card: `0.18` → `0.32`, and add a soft
  navy rim: before `_draw(key…)` at line 650, `g.shadowColor = 'rgba(31,68,136,.55)'; g.shadowBlur = 6 * this.px;`, then reset
  `g.shadowBlur = 0` after it (one sprite per frame, so it costs little).

### P2-2 Floaty and heavy hops look the same (same apex height)
`motion_hop_floaty.png` vs `motion_hop_heavy.png`, `motion_hop_floaty_arc.json` / `motion_hop_heavy_arc.json`.
Measured, home → top-right card: floaty T = 0.58 s, heavy T = 0.43 s, but **both arcs peak at y = 96** (`hopApexMinY`), with the same shape.
Only the speed changes, so the gravity twist does not show in Nimbi's hop for the hops kids make most (to the top rows).
**Fix** (`game/js/world.js:98`): `hopApexMinY: 96` → `78` (Nimbi is drawn ≤ 48 px tall on the board, so his top stays below the HUD band at y 64).
In heavy zones, cap the rise so the arc looks flatter: in the hop solver (`world.js:180-197`), when `grav > 1` use
`Ya = max(Ya, min(fy, ty) − 40 / grav)`. Floaty then arcs high (to 78), heavy makes a low, quick hop.

### P2-3 iPad portrait: almost half the screen is plain planks; the board is small
`scr_ipadP_playing.png`, `zone_ipadP_3treasure_deal_a.png`, `scr_ipadP_title.png`.
There are no black bars (good), but the stage is fitted to the width (scale 0.8) and pushed up (`oy` factor 0.4), so the top 22 % is
the lid and the bottom 38 % is an empty plank floor. The HUD sits in the lid, far from the board.
**Fix**: `render.js:61` `(H > W ? 0.4 : 0.5)` → `(H > W ? 0.5 : 0.5)` so the chest is centred. Also, in portrait, let the HUD hug the
chest: `render.js:678` `Math.min(0, -86)` → `Math.min(0, -64)`. Nice extra: in `_bandBottomDraw` put a few toy silhouettes (a ball, a block, a
train car) on the floor every ~320 px so the band is not empty.

### P2-4 The moon note is faint on the cream card
`faces_iphone_6x4.png` (moon, both rows), `cb_iphone.png` panel 1.
`#fff08a` on the card face `#fffaf0` is very low contrast. In greyscale the note nearly vanishes, and only its thin outline shows.
**Fix** (`gen.py:467`): keep it pale (so it differs from the star) but make the edge and motif stronger:
`("#fff08a", "#e6cf45", "#6e5f0a", "#4a3f02", "Q")` and draw its outline at `SW_NT * 1.25` for this kind only.

## P3 — nice to have

- **P3-1 Falling cards show through the HUD pills** (`zone_iphone_1blocks_deal_a.png`, `zone_ipadP_3treasure_deal_a.png`): the pills are 88 % opaque,
  so card backs falling behind them make the score, note counter and gauge look messy. `render.js:680` and `:748`:
  `'rgba(255,247,230,.88)'` → `'#fff7e6'`.
- **P3-2 Pinwheels peek out from behind the HUD pills** (`scr_desk_playing.png` at x≈290 and x≈770, y≈45): the gears sit at y 40–44, inside
  the HUD band. `game/assets/default/levels/palette.json` gears: change `y` 42/40/44/44 to `86` and `r` to `12`, so they spin on the rim just below the pills.
- **P3-3 "+2s" time pop is green on the green timer bar** (`custom_iphone_match.png`): `render.js:205` `col: '#2e9e5a'` → `'#1f5fb0'`
  (the same navy as the seconds label).
- **P3-4 Two Nimbis on the title** (`scr_desk_title.png`, `scr_ipadP_title.png`): the HTML `#titleIcon` cloud plus the canvas Nimbi on the drum.
  On iPad portrait the icon also covers the board's top row. Swap the icon for Tinka (`index.html:29` `src="assets/default/tinka_happy.svg"`), or hide
  the canvas Nimbi in title mode.
- **P3-5 Gravity gauge text is small on the phone** (`scr_iphone_playing.png`): "Normal"/"Floaty" are 14 px logical, which is about 10 CSS px at 844×390.
  `render.js:748` pill `102×40` → `112×44`; `:759` size `14/15` → `17`, and the dial `R = 16` → `18` at `:749`.
- **P3-6 The game-over banner covers the middle row at 0.9 alpha** (`scr_iphone_timesup.png`, `motion_sleep.png`): play is over, so it is acceptable,
  but the sleeping Nimbi and Tinka are the nicer picture. `render.js:810` `y = 250` → `y = 200`, and `:814` alpha `0.9` → `0.96` so the card emblems don't show through the text.
- **P3-7 The "Floaty gravity!" sign's strings cross the top row while the cards land** (`zone_iphone_1blocks_deal_b.png`): only during the deal, so it is fine,
  but it looks neater at the top of the board: `render.js:766` `y = 150` → `y = 128`.
- **P3-8 At level clear, Nimbi is a tiny ghost on the empty bench** (`clear_iphone.png` frames 3–7), just when he should celebrate. Make him
  hop home (or grow to scale 1) when `w.phase === 'clear'` (`render.js:625`: add `&& w.phase !== 'clear'` to `onBoard`).

## What works (keep)
- Letterbox: filled with scenery on every size (wide iPhone: more wall tiles; iPad: lid planks above and floor below). No black bars.
- HUD: score, wind-up timer, note counter and gauge are readable at 844×390. The pause/mute buttons stay clear of the pills.
- Overlays during play: ribbons ("Remember the notes!", "Down to the Block Bin") sit on the track under the board and never cover a card. The
  gravity sign shows only during the deal.
- All 12 note faces are clear at the smallest card (64 CSS px, iPhone 6×4), with normal colour vision.
- Custom pictures (photo-like cat / red ball / landscape): the cat replaces Nimbi in a round frame, the ball pair reads as a card pair, and the landscape
  background fills every size. The Change Pictures screen shows "Your picture" on each slot.
- Screens (title, how to play, settings, change pictures, pause, game over) fit all four sizes with no clipping. On the iPhone, the game-over panel is
  pushed to the right so the sleeping Nimbi and Tinka stay visible.
