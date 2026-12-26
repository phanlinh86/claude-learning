# Pip's Windy Treasure — game of the day, 2026-12-26

Rolled by `/build-game random` (seed: the date in America/Los_Angeles, 2026-12-26).

| Table | Rolled | Note |
|---|---|---|
| genre | brick-breaker with a twist | first roll; last used 2026-12-11, just outside the 14-day window |
| theme | pirate islands | re-rolled to `r7`: the first roll *toy room* was used 12-13, and `r1`–`r6` (dinosaur valley, jungle, desert oasis, desert oasis, arctic, jungle) were all used in the last 14 days. Pirate islands was last used 12-04 |
| hero | a hedgehog on a skateboard | |
| item | coins | |
| twist | wind gusts that change direction | |
| levels | biomes | four island biomes, each with its own wind |

No element swapped.

## Pitch
Pip is a little hedgehog who skateboards along the boardwalks of the Breezy Isles. The island crabs have locked Captain Gull's lost coins inside crates, barrels and treasure chests! Pip holds a springy, striped bounce-sail over his spikes: skate left and right, bounce the beach ball up in big curving arcs, break the crates and catch the coins as they tumble free. But the sea wind keeps turning: watch the flag on the ship's mast, because a gust pushes the ball and the coins sideways.

## Core loop
Skate Pip left and right → the beach ball bounces off his bounce-sail in a gravity arc → the wind bends the arc → it breaks crates → coins tumble down (and drift with the wind) → catch them. Clear every crate to sail on to the next island.

## Controls
- **Touch / mouse:** slide anywhere and Pip skates to your finger. Tap to serve (and to let go of a held ball during the compass).
- **Keyboard:** ← → (or A D) to move, Space or Enter to serve or release, Esc or P to pause, M for sound.
- Where the ball lands on the sail sets the arc: the middle sends it straight up, the edges send it in a wide curve. Before a serve a dotted arc shows where the ball will fly **with the wind blowing right now**.

## Score and lose
- Crate +10 (a tough barrel takes 2 hits: +10 each). Coin caught +25. Clearing an island gives +100 plus +20 per heart left.
- Combo: every crate after the 2nd before the ball comes back to Pip gives +5 extra.
- If the ball falls past Pip you lose a heart and serve again. Start with 3 hearts (max 5); +1 heart for every 10 coins and +1 per island cleared. 0 hearts = game over.
- On Easy a soft rope-net saves the ball up to 16 times per island (once on Normal, never on Hard).

## Levels: four island biomes, each with its own wind
1. **Palm Beach** (sunny morning) — gentle breezes. Palm trees, sand, a little pirate ship in the bay. Wooden crates.
2. **Jungle Cove** (green afternoon) — breezier, a waterfall and vines. Banana-crate and vine blocks.
3. **Windy Cliffs** (orange sunset) — the windiest island, a friendly lighthouse. Barrels and rope blocks.
4. **Frosty Isle** (moonlit night) — steady cold gusts with snowflakes, a ship with lantern windows. Ice-block crates.

After Frosty Isle, round 2 starts again at Palm Beach, a bit faster.

## The twist: wind gusts that change direction
Every island has a wind that changes direction every few seconds (calm → left → right …). The wind pushes the ball sideways while it flies (a real constant sideways acceleration, so the arc leans downwind), and the coins and ambient particles drift with it. A change is **always announced 1.5 s ahead**: the ship's flag flaps the new way, a wind arrow in the HUD turns, Gusty the little cloud puffs his cheeks, and a whoosh plays. The new wind then eases in over about a second. The dotted aim arc always includes the current wind, so a child can see what it does. On Easy the wind is gentler.

## Extra power-up: the lucky compass
Compass blocks drop a golden compass in a bubble. Catch it and for 10 s (12 s Easy, 8 s Hard) coins nearby curve toward Pip, and the ball is held on his sail when it lands so you can aim, then tap to let go (1.5 s auto-release).

## Customisation
The player can swap the pictures of Pip, the ball, the coin and the four island backgrounds for their own.

## Audience
Family-friendly, kids 5+ (Easy is the default). Friendly pirate islands, nothing scary: no weapons, the crabs are cheeky, not mean.

## Platform
Browser (desktop, iPhone and iPad Safari, portrait and landscape) + portable Windows exe.
