# Tuck's Egg Parade: game of the day, 2027-01-02

Rolled by `/build-game random` with the seed date 2027-01-02 (America/Los_Angeles).
Ingredients:
- genre: ~~memory-match cards with a timer~~ → **snake-style trail grower** (memory-match was used on 01-01; r1 merge 12-27, r2 slingshot 12-25, r3 catcher 12-23 were all in the last 14 days; **r4** gave snake, last used 12-18)
- theme: ~~outer space~~ → **fairy forest** (outer space was used on 12-29; r1 rooftops 12-30, r2 dinosaur valley 12-23, r3/r4 pirate islands 12-26, r5/r6 toy room 01-01, r7 farmyard 12-27 were in the last 14 days; **r8** gave fairy forest, last used 12-15)
- hero: **a penguin** → Tuck, a chubby little penguin in a red knitted scarf, visiting the fairy forest
- item: **eggs** → lost fairy-bird eggs, sleeping in the moss
- twist: **golden rare item worth 5** → the golden egg that Lumi the fairy drops; it rolls away on a wobbly egg roll
- levels: **chapters of a storybook** → four chapters of "Tuck's Egg Parade", with a page turn between them

No element was swapped: a penguin leading a waddling line of eggs is the classic "ducklings in a row" picture, a storybook fairy forest fits it, and a rolling golden egg is a natural rare item. The last snake game with a golden worth-5 item was 2026-11-17 (a sea star on a reef), so this is different enough.

## Pitch
Once upon a time, a storm blew the fairy birds' eggs out of their nests. Tuck, a chubby little penguin in a red scarf, waddles through the fairy forest and gathers them. Every egg she finds wobbles along behind her in a long, rocking **egg parade** that follows her exact path. Sometimes Lumi, a tiny forest fairy, flutters down and drops a **golden egg**: it rolls away on a lopsided wobble, and if Tuck catches it, it counts as 5! At the end of each chapter, the whole parade hatches into fluffy chicks who fly home to their nest.

## Core loop
- Top-down view of a mossy clearing ringed by soft bushes, ferns and toadstools. Tuck always waddles forward and turns smoothly (no grid).
- Several eggs sleep in the moss at a time. Touching one plays the next note of the chapter's lullaby and the egg joins the end of the parade.
- The parade follows Tuck's exact path, each egg rocking as it goes. Bumping into it (not the first few eggs) is a **bonk**: lose a heart, the parade breaks there, the cut-off eggs roll and tumble away and can be caught again for a few seconds.
- The bushes are soft: Tuck bounces off gently, no damage.
- **Hop**: Tuck flaps her flippers and hops high for 0.65 s, passing over her own parade. It recharges in about 3 s.
- Gather the chapter's lullaby (10 / 12 / 14 / 16 eggs on Normal) → chapter done: every egg in the parade hatches, the chicks fly to the nest, hearts bonus, the page turns. After chapter 4 the book starts again, a little faster (endless).

## The twist: the golden egg, worth 5
- About 10 s into each chapter, then ~18 s after the last one, Lumi the fairy flies out from the nest, waves her star wand over a spot in the clearing (1.2 s warning, with a sparkle ring on the moss) and a **golden egg** appears.
- The golden egg rolls away from Tuck with a lopsided egg wobble (it rocks, curves and slows like a real egg), bounces off the bushes and never gets stuck in a corner. It glitters, and blinks for its last 2 s before Lumi twinkles it back.
- Catching it: it counts as 5 eggs for the lullaby, scores 5× points, a golden chime plays, and the golden egg joins the parade. If it is cut off by a bonk it stays golden.

## Controls
- **Steer:** arrow keys / WASD point Tuck in that direction, or move the mouse / hold a finger and Tuck waddles toward it.
- **Hop:** Space / Enter / right-click / on-screen hop button / a second finger.
- Esc or P pauses, M mutes, F11 toggles full screen.

## Score and lose
- Egg = 10 + 2 × parade length. Golden egg = 5 × that. Re-catching a rolling egg = 5. Chapter done = hearts × 100.
- 3 hearts (Easy 5). Lose all hearts → game over. Best score saved per difficulty.

## Levels: chapters of a storybook (distinct backgrounds and ambient animation)
1. **The Mushroom Ring**: fresh spring moss, pink toadstools and a toadstool cottage; blossom petals and pollen drifting.
2. **The Bluebell Brook**: cool mint-sage moss beside a little brook, bluebells and a stone bridge; dew glints and blue petals floating.
3. **The Honey Hollow**: warm amber afternoon, a hollow tree stump with a honey pot; autumn leaves tumbling with a pendulum sway.
4. **The Moonlit Glade**: deep blue moonlit moss, glowing mushrooms and a lantern tree; fireflies blinking in depth layers.

## Customisation
Change Pictures screen: replace Tuck (hero), the egg, and each chapter's moss picture.

## Audience and platform
- Family-friendly: nothing scary, nothing breaks. Bonks are a soft "boing" and a puff; cut-off eggs just roll, never crack. Hatching only happens at the happy chapter end.
- The four egg colours also have their own patterns (colour-blind friendly), but every egg can be caught.
- Browser (desktop, iPhone and iPad Safari, portrait and landscape) + portable Windows exe.
