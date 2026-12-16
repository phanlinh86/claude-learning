# Art report: MR.HouseArt (character artist B) for Rin's Moon Rover

Files: `game/js/house_art.js`, `tools/house_sheet.js`, `tests/unit/house_art.test.js`, `docs/art/house_*.png`.
Every public function, signature, `opt` field and return shape is unchanged. Only the art is new (DESIGN §0.2 / §0.3).

## What was drawn (all original canvas vectors)
- **Dome** (`drawHouse`): a light-blue glass dome `#D8ECF7` at 0.85 alpha, with a white rim highlight, outline `#7C8FB0` and soft
  geodesic struts. It sits on a round base ring `#D4D2E0` (shade `#AEABC4`, outline `#6E6B8E`) with portholes and rivets. At the
  bottom centre is an airlock porch with a **sliding** door: the two halves slide apart with `door` 0..1 (neutral `#BDBAD2`).
  The antenna is on the right shoulder with a cream ball; `houseBox(S).chimney` is the centre of that ball, (0.48·S, −0.84·S).
  - Sign mode: a cream board `#F3EEDF` (outline `#8E88A8`) over the door, 0.70·S × 0.56·S, showing the thing.
  - Colour topic: the ring's stripe and the airlock door are in the answer colour, and a round cream plaque (r 0.24·S) on
    the glass shows the paint-planet blob.
  - `lit`: a warm `#FFE7A8` glow inside the glass. It is clipped around the board, plaque and porch, and the dome arc is
    re-stroked so the edge stays crisp. Portholes glow, and warm light spills from the open airlock.
  - `glow`: a warm outline pulse. `snow`: a snow band along the dome, bumpy piles on the board top and ring lip, and caps
    on the ball and accessory. `active` and `squash` work as before.
  - Seed variation (45 unique styles). Antenna: plain mast with beads, a TV-style cross-bar aerial, or a springy coil.
    Portholes: 2 round, 4 small, or 2 pill windows. Accessory: a solar panel on an arm, a beacon, a panel on the ring,
    a vent, or nothing.
  - Only calm neutrals are used. A unit test checks that a non-colour dome never fills with an answer colour, for all 45 seeds.
- **Size**: `houseBox` has the same keys. Height is 0.94·S (the world's hit box uses 1.02·S, so taps still land).
- **Space parcels** (`treat`, colour = main body): gem (faceted crystal), planetball (ball with a cream ring in front and
  behind), rocket (cream window and lilac-grey fins; a cream puff instead of a flame, because flame colours would be answer
  colours), lantern (paper ribs with a glowing cream star), balloon (with a string). The old names
  cupcake/macaron/donut/cakepop/jelly map to gem/planetball/rocket/lantern/balloon and share the same cache key.
  `color: 'lilac'` (the size topic) works through `MR.PALETTE.lilac` or a built-in fallback.
- **Counting stars** (`cookies`): n chunky golden stars `#FFD86B` with a soft glow and tiny smiles (eyes too when big
  enough), on a round night-sky tray. Same layouts as before, stars a bit bigger (1.2·rs), and the counting rings are kept.
- **Shape**: glossy hard-candy tiles. A darker extruded side in the same colour, a bevel, a gloss streak and a twinkle; no biscuit.
- **Blob**: a round paint planet with paint craters, a swirl and a tiny moon.
- **Dots / tile signs**: a cream panel on a lilac-grey post. **Home badges**: kept, with a lilac-grey outer ring.
  **Heart puff**: kept (soft pink-white). **Sprinkle**: kinds 0–2 are four-point twinkles, 3–5 are round sparkles with a tiny
  twinkle. All are pastels at HSL saturation ≤ 0.5 (tested). **Hint hand**: the cuff is now Rin's white space suit with a
  lilac trim.

## Process
- Unit test updated: new hex values, parcels plus the old-name aliases, outline contrast ≥ 3 on all four grounds, the
  no-answer-colour-on-dome check, and the lilac gem. Result: `node tests/unit/house_art.test.js` → **15773 passed, 0 failed**.
- Contact sheets: `node tools/house_sheet.js` (Playwright, chromium, deviceScaleFactor 1) on the four moon-dust grounds
  `#ECE6DA #F1E6CB #EBDCC9 #E1E6EC`, with craters drawn by the tool. Outputs: house_colors / signs / 3x / treats / cookies /
  states / phone. The phone sheet shows iPhone scale ×0.54 and in-game scale.
- Improvement rounds after reading the PNGs:
  1. The lit glow was too flat and yellow and hid the glass edge, so it is softer now and the arc is re-stroked. The door
     light was a blobby oval and is now a clipped radial light. The dish antenna looked like a spoon and became cross bars.
     Snow on the board and ring was flat discs and is now bumpy piles. Stars are 1.2·rs.
  2. The re-stroked outline crossed the ring and the board, so only the arc is stroked, inside the same clip.
  3. The "spoon" look was really the oval antenna foot, so it is now a small round mount. The mast ring became two beads.
- Reference: general knowledge of cartoon moon-base domes (glass dome on a ring, airlock, antenna) and faceted gem
  icons. Bash had no network, so no images were fetched or copied. Everything is drawn from scratch.

## Notes for the team
- Readability: at S ≈ 170 the sign things are ≈ 90 px and unmistakable. In the colour topic, the stripe, door and blob
  give three cues. The board corners stick slightly above the dome's curve on purpose: it reads as a sign mounted on the front.
- The golden stars `#FFD86B` are close to the yellow answer colour. DESIGN already keeps counting and colour in separate rounds.
- `tests/unit/run.js` does not load house_art.js. It ran past 280 s here (world/bot tests are slow) with no failures before
  the cut-off.
