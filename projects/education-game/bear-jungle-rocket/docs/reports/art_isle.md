# Art report: isles, things, lanterns (character artist B)

Module `game/js/isle_art.js` → `BJ.IsleArt` (replaces `mat_art.js` / `BJ.MatArt`, now deleted along with its test and sheet tool).
Contact sheets come from `tools/isle_sheet.js` and land in `docs/art/isle_*.png`. The unit test is `tests/unit/isle_art.test.js`
(`node tests/unit/isle_art.test.js`, 16 676 checks, exit 0).

References: web search for "cute floating island game art" and "round paper lantern flat illustration". I used them only for
general shape ideas (an inverted earth cone with hanging roots; an oval paper body with ribs, a top cap and a tassel). All
drawing is original canvas code.

## What was drawn
- **Sky-isle** (`drawIsle`). The top is a flat oval S × 0.34·S with a cream stone landing pad (#EFE2C6, ring #CDB68E, outline
  #9C8763; half-axes 0.37·S × 0.124·S, so `landPt` ±0.28·S lands on it). A muted moss rim (#8FAE78) carries a scalloped moss
  lip that hangs over the edge, a few cream/peach flowers, back-rim fern tufts and side sprigs. Under that is an earthy
  underside (#9C7A5A, cel shade #7E5E44, strata, a few soft pebbles) that tapers to ≈ 0.4·S. 2–4 tapered roots / leafy
  vines dangle from it (4 seeded variants).
  - **sway**: root swing phase. **dip**: the roots lag upwards plus a tiny squash. **rise < 1**: the roots trail longer.
    **wob**: tilts the whole isle 0.14 rad per unit and swings the roots harder.
  - **gold**: a golden pad wash, a gold rim and sparkles. **glow**: warm #F4D27A rings plus a halo. **active**: a dashed
    white ring around the pad.
  - **night**: a cool rim light (#B9CBF2) on the upper-left of the top and the left edge of the underside, and a slight cool
    darkening of the moss and earth only. The pad and things are never tinted.
  - **stone**: golden moss (the pad stays cream), a warm halo and 2 orbiting fireflies.
  - **alpha < 1**: drawn through one offscreen layer so the roots never show through the body.
- **Things** (`drawThing`). Flower, mushroom, ball, shapes, signs, tiles and animals are kept from MatArt. Two things are new:
  - **kite**: a big diamond with two light panels, cross spars and a bow tail that curls onto the pad.
  - **drum**: a hand drum in the colour, with a cream head, cream zig-zag lacing and two crossed wooden sticks.
  - **Coconuts** replace pinecones: a round brown nut with fibre strokes, 3 "eyes", a shade and a highlight. Signs with 7 or
    more coconuts are drawn bigger (×1.28; with a numeral ×1.16).
- **Lantern** (`drawLantern`, 48 × 60 at w 48). It hangs from a string, has three sage leaves cupping the top and a knot, a
  round ribbed paper body, a bottom cap and a swinging tassel.
  - Colour things: the paper is the colour, glowing from a lighter centre, and shows a light silhouette icon of the thing.
    The drum icon shows its rims and sticks and the kite icon its spars, so neither reads as a square or diamond shape.
  - Other things: warm cream paper with a numeral + coconut, the tile text, or a mini animal.
  - A soft outer glow is always there; it gets stronger with `night` and with `glow` (the finale count pulse).
- **Vine**: a twisted liana with alternating leaves, a top tie and a bottom curl. It sways at most 1.6 px so hung lanterns stay
  attached. **Platform**: planks with seams, nails and two beams, plus a ring of 14 leaves at `padX` (dashed warm ring + halo
  when `glow`).
- **Trail**: a dot every 22 px with amber cores, so it reads on pale day skies too. `lit` makes the dots brighter plus a
  rotating spark head. Every dot is one cached 64 px glow sprite (no per-dot gradients), and the resampling is memoised per
  points array with a WeakMap.
- **Aim**: white dashes with a soft shadow, fading towards the end, with a target ring. **Puff**: a cream cel cloud ball;
  **spark**: a warm 4-point star. **Firefly**: a cached glow sprite, wings and a bright core.
- **Icons / badges / hint hand**: kept from MatArt. `{kind:'number'}` now shows coconuts up to 12 (rows 5 / 5+n / 6+6). The
  hint-hand cuff now matches Bobo's cream cap.

## Improvement rounds (sheets looked at each time)
1. **Underside and roots.** The isle looked like a cake: the underside was too shallow, the moss lip too heavy and the roots
   looked like table legs. I made the underside 1.2× deeper, used smaller lip drips, and made the roots tapered with rootlets.
2. **Readability fixes.**
   - The drum and kite lantern icons were confusable with the square and diamond shapes. I added detail lines; a zig-zag
     version then read like the letter "W", so it became rims + sticks.
   - Day trail dots were too faint, so they got amber cores.
   - The kite was small at phone size, so its diamond is now 74 × 73 units.
   - The night rim light ran across the body as a band; it now follows the left edge.
   - The `number 12` icon had no coconuts, and the 5-in-a-row coconuts touched. Both are fixed.

## API notes / deviations from DESIGN §4.3
- `drawIsle` never moves its origin. The world's `isle.y` already includes bob and dip; `opt.dip` only drives root lag and a
  ±4 % squash.
- `drawIsle` accepts an extra `opt.t` (dash and firefly animation).
- `stone` is a look, not a size: the caller passes the scaled S (S × 0.5).
- **Footprint**: the root tips reach about **0.5·S** below the top (`isleBox(S).y1 = 0.5·S`), a little more than the 0.45·S in
  DESIGN §2. The world can use `IsleArt.isleBox(S)` for exact placement margins.
- `drawPlatform` takes `opt.padX` (where the leaf launch ring sits; the default is the middle). `y` = the plank top, where the
  nozzle stands.
- Extra helpers: `lanternH(w)` (1.25·w), `isleBox(S)`, `padRx(S)`, `padRy(S)`, `variant(seed)`, `trailLength(pts)`, `dotLayout`,
  `thingTop`, `thingKey`, `pal`, `lineOf`, `contrast`, `clearCache`, `stats`. Exported constants: `PAD`, `ISLE`, `COCO`, `SIGN`,
  `GOLD`, `OBJS`, `SHAPES`, `ANIMALS`, `HOMES`, `KINDS`, `SMALL`.
- `drawThing` keeps MatArt's extra options: `count` (rings the counted coconuts), `halo`, `rot`, `shadow`, `numeral`, `direct`.
- `drawIcon` also keeps `{kind:'letter', text}`.
- Lantern slot pitch is 56 and a lantern is 60 tall, so a tassel tip just touches the next lantern's leaf cap. This matches
  DESIGN §2 and looks like a garland.
- Unknown objs (e.g. `mug` / `lantern` while `content.js` still lists them) fall back to a ball.

## For the other owners
- **Integrator**: `render.js` (`MA = () => BJ.MatArt`, `drawIcon`) and `ui.js` still name `BJ.MatArt` and must switch to
  `BJ.IsleArt`. The script order already lists `isle_art.js`.
- **Mechanics engineer**: `content.js` still has `BJ.OBJS = [... 'mug', 'lantern']` and `INITIAL_OBJS`. They should become
  `kite` / `drum` (DESIGN §5.1).

## Performance
- Isle bodies are cached as bitmaps per (variant 0–3, night bucket 0/.25/.5/.75/1, device-px bucket ×1.1).
- Things are cached per thing + px bucket.
- Each frame, an isle costs one `drawImage`, 2–4 roots (about 6 short strokes each) and cheap overlays. The only gradients are
  the halos (gold, glow, stone).
- The trail and fireflies use 3 cached glow sprites.
- One full sheet run: `isleBuilt 59 / isleHit 256`.
