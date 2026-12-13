# Quill's Toy Tower — game of the day, 2026-12-13

Rolled by `/build-game random` (seed: the date in America/Los_Angeles).

| Table | Rolled | Note |
|---|---|---|
| genre | whack-a-critter reaction game | re-rolled to `r12`: snake (12-02), rhythm (12-01), slingshot (12-09), top-down collector (11-29), catcher (12-04) and gravity-flip (12-05) were all used in the last 14 days |
| theme | toy room | re-rolled to `r2`: candy land (12-09) and volcano island (12-02) were used in the last 14 days |
| hero | a hedgehog on a skateboard | |
| item | coins | |
| twist | gentle gravity changes per level | every floor has its own gravity |
| levels | floors of a building | the four floors of a toy-shop tower |

No swaps were needed. Forked from `../frog-oasis-glow/` (the 2026-11-27 whack-a-critter), with new art, rules, motion and sound.

## Pitch
Quill the little hedgehog skateboards around the Toy Tower, a toy shop four floors tall. Wind-up toys (a teddy bear, a tin robot and a plush bunny) pop out of toy boxes holding shiny coins for Quill's piggy bank. Tap a toy and Quill **ollies** over in a real gravity arc for a high-five boop, and the coin flips into his piggy bank. Some toys are napping. Shh, don't wake them! Each floor has its **own gentle gravity**: on the Plushie Loft and in the Starry Attic Quill floats in slow, dreamy ollies; in the Marble Run Room everything is quick and snappy. A rare **star coin** is worth 5.

## Core loop
Spot a toy holding a coin → tap before it ducks → Quill ollies in an arc and lands on its head → the coin flips into the piggy bank → points, combo grows. Leave napping toys alone. Watch the gravity gauge: on floaty floors Quill takes longer to get there.

## Controls
- **Touch / mouse:** tap or click a toy (the whole toy box counts).
- **Keyboard:** number keys 1–9 (back row first, left → right); Esc/P pause; M sound.

## Score and lose
- Coin: +10 × multiplier (×2 from combo 5, ×3 from combo 10). Star coin: +50 × multiplier. Floor finished: +50.
- Booping a napping toy: it wakes up surprised, Quill gets dizzy, the combo resets, lose a heart.
- A toy with a coin ducks un-booped: lose a heart (not on Easy).
- Start with 5 hearts (max 5); +1 heart every 12 coins. 0 hearts = closing time (game over).

## Levels: four floors of the Toy Tower, each with its own gravity
Each floor opens with a sign ("Floor 2 · Plushie Loft") and a "Gravity 0.7×" gauge, after an elevator ride up.
1. **Block Workshop** — normal gravity 1×. Wooden crates, building-block towers, paper planes, 6 toy boxes.
2. **Plushie Loft** — floaty 0.7×. Fabric toy bins, pillows, drifting feathers and bubbles, 8 boxes.
3. **Marble Run Room** — heavy 1.3×. Toy train wagons, marble runs, confetti and steam puffs, 9 boxes, faster.
4. **Starry Attic** — moon gravity 0.5×. Star-painted chests under a skylight, glow stars and a balloon, 9 boxes.
15 coins finish a floor. After floor 4 the tower starts again, a bit faster.

## Twist: gentle gravity per floor
Quill's ollies, the coins flipping into the piggy bank and the floating particles all follow the floor's gravity. Floaty floors are slower, so toys stay up a little longer there to stay fair. A gauge in the HUD shows the gravity and a "Gravity shift!" sign appears on every new floor.

## Customisation
The player can swap the pictures of Quill, the toys (one shared picture) and the four floor backgrounds.

## Audience and platform
Family-friendly (ages 4+), nothing scary, original art and sound. Browser (iPhone / iPad / desktop, portrait and landscape) and a portable Windows exe.
