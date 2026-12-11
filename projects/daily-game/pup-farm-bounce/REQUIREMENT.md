# Cogsy's Firefly Farm — game of the day, 2026-12-11

Rolled by `/build-game random` (seed: the date in America/Los_Angeles, 2026-12-11).

| Table | Rolled | Note |
|---|---|---|
| genre | brick-breaker with a twist | re-rolled to `r6`: memory-match (11-30), fishing (12-03), rhythm (12-01), whack-a-critter (11-27), slingshot (12-09) and flyer (11-28) were all used in the last 14 days. Brick-breaker was last used 11-26 |
| theme | farmyard | **swapped** (step 4): the valid roll `r3` was *fairy forest*, but brick-breaker + fairy forest is exactly Mochi's Fairy Bounce (11-10). Took the next valid roll, `r5` farmyard (last used 11-24) |
| hero | a robot pup | |
| item | fireflies | |
| twist | gentle gravity changes per level | |
| levels | biomes | four farm biomes, each with its own gravity |

## Pitch
Cogsy is a little robot pup who helps out on Granny Clover's farm. At dusk the fireflies got shut inside the hay bales, crates and pumpkins! Cogsy carries a springy bounce-mat on his back: slide him left and right, bounce the glow-ball up in big curving arcs, break the blocks and catch the fireflies as they flutter free. Every part of the farm has its own gravity: in the Dandelion Meadow the ball floats like a seed, in the Pumpkin Patch it drops like a pumpkin.

## Core loop
Move Cogsy left and right → the glow-ball bounces off his bounce-mat in a gravity arc → it breaks blocks → fireflies flutter down → catch them. Clear every block to trot on to the next biome.

## Controls
- **Touch / mouse:** slide anywhere and Cogsy follows your finger. Tap to serve (and to let go of a held ball during the lantern).
- **Keyboard:** ← → (or A D) to move, Space or Enter to serve or release, Esc or P to pause, M for sound.
- Where the ball lands on the mat sets the arc: the middle sends it straight up, the edges send it in a wide curve. Before a serve a dotted arc shows where the ball will fly under this biome's gravity.

## Score and lose
- Block +10 (a tough block takes 2 hits: +10 each). Firefly caught +25. Clearing a biome gives +100 plus +20 per heart left.
- Combo: every block after the 2nd before the ball comes back to Cogsy gives +5 extra.
- If the ball falls past Cogsy you lose a heart and serve again. Start with 3 hearts (max 5); +1 heart for every 10 fireflies and +1 per biome cleared. 0 hearts = game over.
- On Easy a soft hay-net saves the ball up to 16 times per biome (once on Normal, never on Hard).

## Levels: four farm biomes, each with its own gravity
1. **Apple Orchard** (golden afternoon) — normal gravity, 1 g. Apple-crate blocks, blossom petals fluttering down.
2. **Dandelion Meadow** (pink sunset) — floaty, 0.75 g: long, slow, high arcs. Flower blocks, dandelion seeds drifting.
3. **Pumpkin Patch** (purple dusk) — heavy, 1.15 g: quick, punchy arcs. Pumpkin blocks, autumn leaves tumbling.
4. **Moonlit Duck Pond** (night) — very floaty, 0.45 g: moon-bounce arcs. Lily-pad blocks, fireflies and mist.

Gravity eases in over about a second at the start of each biome, with a "Floaty gravity!" banner, a gravity gauge in the HUD, and the dotted arc guide. Every arc reaches about the same height whatever the gravity, so lighter gravity means a slower, floatier ball (easier), heavier means quicker. After the pond, round 2 starts again in the orchard, a bit faster.

## The twist: gentle gravity per biome
The ball flies in real ballistic arcs (gravity + elastic bounces), not straight lines. Ambient particles (petals, seeds, leaves) follow the same feel.

## Extra power-up: the lantern
Lantern blocks drop a little lantern. Catch it and for 10 s (12 s Easy, 8 s Hard) Cogsy's lantern glows: fireflies nearby curve toward him, and the ball is held on his mat when it lands so you can aim the arc, then tap to let go (1.5 s auto-release).

## Customisation
The player can swap the pictures of Cogsy, the ball, the firefly and the four biome backgrounds for their own.

## Audience
Family-friendly, kids 5+ (Easy is the default). Cosy farm at dusk, nothing scary.

## Platform
Browser (iPhone, iPad, desktop) on GitHub Pages, plus a portable Windows exe.
