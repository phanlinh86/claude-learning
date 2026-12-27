# Drizzle's Deep Orchard — game of the day, 2026-12-27

Made with `/build-game random` (seed: 2026-12-27, America/Los_Angeles).

## Rolled ingredients
| table | roll | note |
|---|---|---|
| genre | merge-the-same-items board | re-rolled `r29`: rhythm tap (first roll) and every re-roll up to `r28` landed on a genre used 12-13…12-26 |
| theme | farmyard | **swapped**: re-roll `r7` gave outer space, but a merge board in outer space was 2026-12-10 (Bao's Comet Nursery); farmyard is the next re-roll (`r9`) not used in the last 14 days |
| hero | a cloud sprite | Drizzle |
| item | apples | |
| twist | combo meter that grows the score multiplier | a growing vine with four flowers: ×2 … ×5 |
| levels | depth zones | the orchard goes deeper underground |

## Pitch
Drizzle the little cloud sprite and Mo the mole are planting a magic orchard that grows deeper and deeper under the farm. Tap a soil square and Drizzle rains a seed onto it. Put **three of the same** side by side and they hop together and grow: 3 seeds → a sprout, 3 sprouts → a sapling, 3 saplings → an **apple tree** that shakes its apples into the basket and makes room. Fill the basket to dig down to the next zone.

## Core loop
Look at the piece Drizzle is holding (and the next one) → tap an empty square → the raindrop falls with gravity and plants it → touching groups of 3+ of the same piece merge into the next one at the square you just planted, and can chain → apple trees harvest apples → fill the basket to go deeper.

Different from the earlier merge games (column drop 11-03, physics drop-and-merge 11-25 and 12-10): this is a **grid "plant three together" board** — you choose any empty square, groups merge into the square you planted.

## Controls
- Touch / mouse: tap or click a square. Moving the mouse (or sliding a finger) glides Drizzle over that column and lights up the group that would join.
- Keyboard: arrows move a cursor, Space / Enter plants. Esc / P pause, M sound, F11 full screen.

## Scoring and losing
- Merges score `base × pieces × multiplier`; apple trees add apples (5, +2 for every extra sapling) and points.
- **Combo vine (the twist):** every merge grows the vine one leaf; every 3 leaves open a flower and raise the multiplier ×2 → ×5. Three plantings in a row without a merge wilt one flower. Every new flower gives Drizzle a **rainbow drop** that joins any group.
- Pebbles (from zone 2): 3 pebbles together become a shiny crystal that pops for a bonus.
- You lose when the board is full. Mo the mole rescues you by digging up a few small pieces: once per zone on Easy, once per game on Normal, never on Hard.

## Levels (depth zones), each with its own scenery and ambient motion
1. **Sunny Orchard** — the farm surface: blue sky, barn, fence, blossom petals drifting.
2. **Rabbit Burrows** — a cut-away of the topsoil: roots, carrots, burrows, soil crumbs trickling.
3. **Root Cellar** — stone walls, shelves of jars, warm lanterns, dust motes in the light.
4. **Glow-worm Grotto** — a deep cave with glowing mushrooms, a little pool and rising glow spores.
After zone 4 the loop continues with bigger goals. A "Dig down!" transition between zones.

## Customisation
Swap the pictures of Drizzle, the apple, and each zone's background.

## Audience and platform
Family-friendly (kids 5+ and parents), nothing scary, original art and synthesized sound. Browser (desktop, iPhone and iPad, portrait and landscape) plus a portable Windows exe.
