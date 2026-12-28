# Bonbon's Candy Chime Tower: game of the day, 2026-12-28

Rolled by `/build-game random` with the seed date 2026-12-28 (America/Los_Angeles).
Ingredients:
- genre: ~~lane runner (swipe/arrow lanes)~~ (used 2026-12-22; `r1` rolled it again) → **drop-and-stack physics tower** (salt `r2`, last used 2026-12-12)
- theme: ~~cloud kingdom~~ (used 2026-12-18) → ~~friendly robots factory~~ (`r1`, 12-17) → ~~coral reef~~ (`r2`, 12-22) → **candy land** (salt `r3`, last used 2026-12-09)
- hero: **a penguin**
- item: **musical notes**
- twist: **golden rare item worth 5**
- levels: **four seasons**
Nothing was swapped. The notes fit the stacking: every candy block that stays rings a chime, so the tower plays the season's song as it grows.

## Pitch
Bonbon the little penguin rides a gumdrop gondola that slides back and forth along a striped candy-cane rail high above Sugarberry Hill, a candy block dangling from her lollipop hook. Tap to drop the block. Land it in the middle and the tower grows straight, and the block rings the next note of the season's song like a xylophone key; too far over the edge and it tumbles off. Musical notes bob in the air, and a falling block that passes through them catches them. Now and then a **golden note** flutters by on a lazy loop: catch it and it counts as **5 notes**.

## Core loop
- Bonbon's gondola slides left and right along the rail (smooth ease at the ends, like a pendulum), the block hanging under it on a springy hook.
- Tap / click / Space drops the block. It falls with gravity, keeping a little of the gondola's sideways speed.
- Close to the centre = **Perfect!** (snaps to centre, combo, a little golden jingle bell hangs on that block and swings). Partly over = it stays, off-centre. Its centre past the edge = it tips over and tumbles away (lose a heart).
- Real stacking physics: centre-of-mass topples, damped spring sway after each landing.
- Every block that stays plays the next note of the season's melody, so a good run plays the whole song.
- The camera rises with the tower.

## Controls
- One input: tap anywhere / click / Space / Enter / ↓ drops the block.
- Esc or P pauses, M mutes, F11 toggles full screen.

## Score and lose
- Each block that stays: +10. Perfect: +10 × combo (cap ×5).
- Notes: +5 each. A golden note: worth 5 notes (+25, and 5 towards the encore).
- Every 10 notes Bonbon gets an **Encore!**: +1 heart (up to the max).
- 3 hearts (Easy 6). A block that falls off, or a toppled part of the tower, costs a heart. No hearts → game over.
- Best score saved per difficulty.

## Twist: the golden note (rare, worth 5)
- Every 6–8 blocks (Easy more often) one golden note appears in the note band, if none is alive. It is shiny, a bit bigger, and drifts on a slow figure-8 loop around its spot, so catching it takes a little timing.
- A falling block that passes through it catches it: "Golden note ×5!", a harp sweep, a gold sparkle shower, and the note counter jumps by 5.
- If no block catches it within 2 drops, it floats up and away with a twinkle (no penalty).

## Levels: four seasons
1. **Spring · Strawberry Meadow** — cotton-candy blossom trees, lollipop flowers, gumdrop hills; pink petals flutter down. Goal: 10 blocks.
2. **Summer · Lemonade Lagoon** — a sunny lemonade lake, ice-cream cone trees, wafer beach huts; soda bubbles fizz upward. Goal: 12 blocks.
3. **Autumn · Caramel Orchard** — caramel-apple trees, chocolate hills, a toffee windmill; candy leaves swing down like pendulums. Goal: 13 blocks.
4. **Winter · Peppermint Peaks** — peppermint mountains, gingerbread cottages, frosted sugar pines at dusk; snow falls in depth layers. Goal: 15 blocks.
Reaching the goal: Trill the little songbird flies in, perches by the top bell, sings the whole song back, and flies away; then the next season starts with a fresh tower. After winter the year starts again (endless), a bit faster each loop.

## Customisation
Change Pictures screen: Bonbon (hero), the block, the note, and each season's background.

## Audience and platform
- Family-friendly: nothing scary, soft tumbles. The first level must be easy for a 6-year-old.
- Browser (GitHub Pages, iPhone/iPad touch, portrait and landscape) + portable Windows 11 exe. Original art and synthesized sound only.
