# Hum's Cupcake Moons — game of the day, 2026-12-29

Rolled by `/build-game random` (seed: the date in America/Los_Angeles).

| Table | Rolled | Note |
|---|---|---|
| genre | whack-a-critter reaction game | re-rolled to `r5`: rhythm tap (12-17), slingshot (12-25), catcher (12-23), snake (12-18) and brick-breaker (12-26) were all used in the last 14 days |
| theme | outer space | re-rolled to `r5`: cozy kitchen (12-20), coral reef (12-22), cloud kingdom (12-18), robots factory (12-17) and arctic (12-24) were used in the last 14 days |
| hero | a bee | |
| item | cupcakes | |
| twist | the hero slowly grows bigger | every 5 cupcakes Hum grows one size (5 sizes) |
| levels | biomes | four moon biomes |

No swaps were needed. Forked from `../hedgehog-toy-tower/` (the 2026-12-13 whack-a-critter) for its hole layouts, module split, mobile layer and exe wrapper; new art, flight motion, rules, weather and sound.

## Pitch
Hum the little space bee buzzes from moon to moon. Friendly moon critters (a moon mouse, Blip the little green alien and a space chick) pop out of craters holding cupcakes. Tap a critter and Hum **buzzes over in a swooping curve**, hugs it and munches the cupcake. Every 5 cupcakes Hum **grows a little bigger**: a bigger Hum scores more per cupcake (×1 … ×5), and from size 3 her big wings make a **Big Buzz** that also catches cupcakes from critters in the craters next door. But a bigger bee is a bit heavier and slower. Some critters are napping in their nightcaps. Shh, don't wake them, or Hum gets a fright and shrinks one size! A rare **golden star cupcake** is worth 5.

## Core loop
Spot a critter holding a cupcake → tap before it ducks → Hum swoops over and munches → points × size, the growth meter fills → Hum grows. Leave nappers alone. Plan for the Big Buzz: tap a critter next to other cupcake critters to catch them all at once.

## Controls
- **Touch / mouse:** tap or click a critter (the whole crater counts).
- **Keyboard:** number keys 1–9 (back row first, left → right); Esc/P pause; M sound.

## Score and lose
- Cupcake: +10 × size (size 1–5). Golden star cupcake: +50 × size, and it counts 3 toward growing. Moon finished: +50.
- Booping a napping critter: it wakes up surprised, Hum gets dizzy, loses a heart and shrinks one size.
- A critter with a cupcake ducks un-booped: lose a heart (not on Easy).
- Start with 5 hearts (max 5); +1 heart every 12 cupcakes. 0 hearts = bedtime on the moon (game over).

## Levels: four moon biomes
Each moon opens with a sign ("Moon 2 · Crystal Canyon") after a whoosh up to the next moon.
1. **Moon Meadow** — lilac moon dust, moon flowers, the blue Earth in the sky, floating star dust, shooting stars. 6 craters.
2. **Crystal Canyon** — an asteroid with purple and teal crystals, slowly tumbling pebbles and sparkles. 8 craters.
3. **Comet Ice Fields** — icy blue snowfields under a comet's tail, drifting snowflakes and ice glints. 9 craters, faster.
4. **Jelly Nebula** — a pink and teal nebula night with glowing jelly plants, rising bubbles and spores. 9 craters.
15 cupcakes finish a moon. After moon 4 the trip starts again, a bit faster.

## Twist: Hum slowly grows bigger
Hum's size (1–5) is drawn 1.0× → 1.4×, with a growth meter (5 honeycomb cells) in the HUD. Size is the score multiplier. From size 3 a boop makes a Big Buzz ring that also catches cupcakes from awake critters in nearby craters (the ring grows with size). Bigger Hum flies a little slower and her buzz sounds deeper. Waking a napper shrinks her one size.

## Customisation
The player can swap the pictures of Hum, the critters (one shared picture) and the four moon backgrounds.

## Audience and platform
Family-friendly (ages 4+), nothing scary (no stinger), original art and sound. Browser (iPhone / iPad / desktop, portrait and landscape) and a portable Windows exe.
