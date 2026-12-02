# Kiko's Volcano Lagoon: game of the day, 2026-12-02

Rolled by `/build-game random` with the seed date 2026-12-02 (America/Los_Angeles).
Ingredients:
- genre: ~~top-down collector with gentle chasers~~ → **snake-style trail grower** (collector was used on 11-29; salts r1–r4 landed on brick-breaker 11-26, flyer 11-28, slingshot 11-24, memory-match 11-30; **r5** gave snake, last used 11-17)
- theme: ~~fairy forest~~ → ~~coral reef~~ → **volcano island** (fairy forest was used on 11-25, so the theme re-rolled to coral reef with r1. Coral reef + snake is exactly Dottie's Reef Parade (11-17), so this is the **one swapped element**: the theme moves to the next re-roll outside the 14-day window, r7 volcano island, last used 11-14)
- hero: **an otter** → Kiko, a little sea otter
- item: **stars** → wish stars that the friendly volcano puffs into the lagoon
- twist: **colour matching: only collect your current colour**
- levels: **weather (sunny, rain, wind, snow)**

## Pitch
On a tiny volcano island, Old Puff the friendly volcano sneezes wish stars into the warm lagoon. Kiko, a little sea otter with a flower behind her ear, paddles loops around the water and gathers them. Every star she gathers bobs along behind her in a floating star parade that follows her exact path. But Kiko can only gather stars **the same colour as her flower**! A wrong-colour star just goes *boop* and skids away. After a few stars Old Puff puffs a coloured smoke ring and Kiko's flower changes colour. Don't paddle into your own parade!

## Core loop
- Top-down view of the lagoon that fills the screen, ringed by the island shore. Kiko always swims forward and turns smoothly (no grid).
- Several stars float on the water at a time, in different colours. At least two always match Kiko's current colour.
- Touching a **matching** star plays the next note of the level's tune and adds it to the end of the parade. Touching a **wrong-colour** star: *boop*, it skids away and Kiko wobbles for a moment. No heart is lost (Hard: −10 points).
- Every 4 matching stars (Easy 3, Hard 3), Old Puff puffs a smoke ring in a new colour and Kiko's flower changes. If too few stars of the new colour are out, some stars shimmer and change colour.
- The parade follows Kiko's exact path. Bumping into it (not the first few stars) is a **bonk**: lose a heart, and the parade breaks there; the broken-off stars drift away and can be picked up again for a few seconds, whatever their colour.
- The shore is soft sand and rock: Kiko bounces off gently, no damage.
- **Dive** (action): Kiko does a little dive under the water for 0.65 s and passes under her own parade. It recharges in about 3 s.
- Collect the level's song (10 / 12 / 14 / 16 stars on Normal) → level cleared: the parade spins in a happy chord, hearts bonus, the weather changes. After level 4 the island loops faster (endless).

## Controls
- **Steer:** arrow keys / WASD point Kiko in that direction, or move the mouse / hold a finger and Kiko swims toward it.
- **Dive:** Space / Enter / right-click / on-screen dive button / a second finger.
- Esc or P pauses, M mutes, F11 toggles full screen.

## Score and lose
- Matching star = 10 + 2 × parade length. Regrabbing a drifting star = 5. Level complete = hearts × 100. Hard: wrong-colour boop = −10 (never below 0).
- 3 hearts (Easy 5). Lose all hearts → game over. Best score saved per difficulty.

## Levels: the weather changes (distinct backgrounds and ambient animation)
1. **Sunny Beach**: bright turquoise water, golden sand and palm trees; sun glints twinkling on the water, hibiscus petals floating by.
2. **Rainy Lagoon**: deeper blue-green water, wet dark rocks and ferns; raindrops falling and ripple rings spreading on the water.
3. **Windy Cove**: teal-green choppy water, bent grass and driftwood; **wind gusts** that change direction (a windsock shows them) gently push Kiko and the stars; palm leaves tumble past.
4. **Snowy Hot Spring**: a warm crater lake near the summit with snow on the black rocks; snowflakes in depth layers, steam wisps curling up from the warm water.

## Customisation
Change Pictures screen: replace Kiko (hero), the star, and each level's water picture.

## Audience and platform
- Family-friendly: nothing scary, nothing hurts. The volcano is a smiling friend that only puffs coloured smoke; bonks are a "boing!" and a splash.
- Colour-blind friendly: every star colour also has its own pattern, and the HUD shows the current star.
- Easy mode: slower, 5 hearts, shorter songs, longer dive, a more forgiving parade, a colour change every 3 stars, matching stars glow.
- Browser (GitHub Pages, iPhone / iPad touch, portrait and landscape) + portable Windows 11 exe. Original art and synthesized sound only.
