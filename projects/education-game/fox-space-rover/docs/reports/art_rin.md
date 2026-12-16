# Character artist A — Rin's Moon Rover art (2026-12-16)

All art from `tools/art_rin.py` was redrawn as new, original space art. The generator is deterministic: two runs give byte-identical files. Contact sheets come from `tools/rin_sheet.js`.

Run: `python3 tools/art_rin.py && node tools/rin_sheet.js` (run it from the game folder).

## Files
- `game/assets/default/characters/rin_{idle,blink,talk,happy,cheer,think,oops,honk,spray,wave,giggle,hand}.svg` (0 0 300 300). Rin is a baby fox astronaut, seated and facing right, with the seat anchor at (150, 250).
  - Her fur is fawn `#D8B48C` (saturation 0.35). Her muzzle, cheek ruff, chest fluff and tail tip are cream. Her ear tips and paws are dark brown, and her cheeks are rosy.
  - She wears a white suit with lilac-grey trims and a moon chest badge, plus a lilac collar ring.
  - Her clear bubble helmet has a thin `#B9D6EA` outline at 0.8 alpha. A faint inner ring helps it read on light ground. It also has a big white highlight arc, and both ears sit inside the helmet.
  - Tail, torso, helmet and collar are identical in every frame. The torso-region pixel diff against idle is 0 for all 12 frames.
  - **honk**: the head is tilted up 14°, the eyes are shut happily, the mouth is open in an "awoo" and the ears are tipped back. There are sound arcs above the helmet.
  - **spray**: the near paw is raised and holds a star sparkler wand.
  - **hand**: both paws reach forward with no parcel drawn, so the renderer draws it at `trunkHold`.
  - **giggle**: a paw is at the mouth.
  - **think**: a paw is at the chin, the head tilts and the eyes look up.
  - **oops**: the head tilts, the brows are raised and one paw is up. She is never sad.
- `characters/rin_title.svg` (0 0 300 360): Rin stands and waves with her far paw while holding a lilac moon gem `#B9B0E0`. Feet are at (150, 350).
- `characters/cart_back.svg` and `cart_front.svg` (0 0 340 240): the white moon buggy. Ground anchor is (170, 232) and the wheels are not drawn.
  - **back half**: a tilted solar-panel seat back `#3E4F7A` with a grid, the antenna mount on top, and the inside of the rear cargo tray.
  - **front half**: the tub that hides Rin's lower body, a lilac stripe, a moon decal, a steering column with the knob her near paw rests on, a headlight, a tail light, a bumper and dark wheel wells.
- `characters/wheel.svg` (0 0 80 80, centre (40, 40), r 38): a chunky `#6C6A80` tyre with 12 tread knobs and a cream hub with 5 lilac bolts. All of it stays inside r 38.
- `characters/mouse.svg` and `mouse_wave.svg` (0 0 140 120, feet (70, 114)): a round robot `#D6D9E4` peeking out of a crater (crater included).
  - It has one eye-screen showing two happy cream dots and a smile, a cream-ball antenna and claws on the rim.
  - **wave**: one claw arm is up and there is a heart on the screen.
- `characters/bird.svg` and `bird_sing.svg` (0 0 120 100, anchor (60, 94)): a chubby soft-cream star `#FFF1C4` with a face and rosy cheeks, and a short tail of three pastel streamers.
  - **sing**: the eyes are ^^, the mouth is open, there are tiny twinkles and the star is turned 8°.
- `game/assets/default/icon.svg` (512, full bleed, no text): a starry sky with a ringed planet, the moon ground, a glass dome with an antenna, and the lamp-lined moon road. Rin is in her rover (happy frame) with a gem in the tray and her antenna up.
- `game/js/rin_points.js`: generated.
- Contact sheets:
  - `docs/art/rin_frames.png`: all frames at in-game size on `#ECE6DA`, `#F1E6CB` and `#1F2550`, then at 3× with the anchor marks.
  - `docs/art/rin_cart.png`: Rin composed in the rover (cart_back → Rin → gem → cart_front → wheels + antenna), facing right and mirrored, at about 170 px and at 3×, plus every mood.
  - `docs/art/rin_extras.png`: the other drawings.

## Final RIN_POINTS
```js
MR.RIN_POINTS = { seat: [150, 250], trunkTip: [274, 60], trunkHold: [265, 166],
  mouth: [205, 136], box: [40, 20, 299, 255],
  cart: { ground: [170, 232], seat: [212, 160],
    wheels: [[84, 194, 38], [262, 194, 38]], tray: [56, 130],
    antenna: [90, 26], box: [1, -70, 335, 232] } };
```
The composition rule hasn't changed: draw the Rin frame at cart offset `cart.seat − seat` = **(+62, −90)**. The boxes are measured, opaque-pixel unions.

## Notes for the integrator
- **Antenna**: `cart.antenna` (90, 26) is the top of the antenna mount on the solar panel (at the back of the rover). Draw the springy line about 70 units straight up from there, with a cream ball and glow at the tip.
  - The sheet draws it as a line `#8A86A6` 3.4 wide plus a ball r 7 with a glow r 12, centred 70 units up.
  - `cart.box` does **not** include the antenna. The antenna tip reaches y ≈ −52, which is still inside the helmet's top at y −70.
  - `MR.World.rinPoints()` already passes `antenna` through.
- **Cargo and solar panel**: the cargo is centred on the tray (x 56), so wide cargo overlaps the lower-left edge of the solar panel. That is fine because the cargo is drawn on top.
- **Wand**: `trunkTip` is the centre of the wand's star. The wand points up and forward at about −60°.
- **Composed size**: the composed rover is 334 units wide (it was 338), so the world's `cartK` scaling stays almost the same: 178 px rover at age 4 in landscape.
- **Unit tests**: `tests/unit/run.js` currently hangs before printing anything, with both the old and the new `rin_points.js`. The cause is outside my files (other modules are being edited). I loaded the new points with `tests/unit/load.js` and they read correctly.
