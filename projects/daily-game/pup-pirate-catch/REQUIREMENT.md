# Rivet's Treasure Catch: game of the day, 2026-12-04

Rolled by `/build-game random` with the seed date 2026-12-04 (America/Los_Angeles).
Ingredients:
- genre: **catcher with a basket** (re-rolled `r4`: gravity-flip runner, snake trail grower, tiny platform hopper and rhythm tap were all used in the last 14 days)
- theme: **pirate islands** (re-rolled `r4`: outer space 2026-11-21 and friendly robots factory 2026-11-28 were inside the 14-day window)
- hero: **a robot pup**
- item: ~~snowflakes~~ → **coins** (swapped, see below)
- twist: **golden rare item worth 5**
- levels: **weather (sunny, rain, wind, snow)**

**One swap:** snowflakes falling on sunny tropical pirate islands don't make sense, and the snow level would make the item invisible against the snow. Pirate islands want treasure, so the item is **coins**, and the twist's golden rare item becomes the big **golden doubloon**. Snowflakes still appear as weather in the snow level.

Catcher + weather + golden item was also the mix of *Shelly's Sky Catch* (2026-11-15, outside the window). To make today's game feel new, items don't drop from the top: a friendly pirate ship on the sea **fires them out of its cannon in real ballistic arcs**, and a little treasure-map **X marks the spot** on the sand where each one will land.

## Pitch
Captain Patch and her jolly crew are sharing out their treasure the pirate way: *BOOM!* the ship's cannon pops coins high over the beach. Rivet, a little robot pup with spring legs and a woven basket on his back, scoots along the sand to catch them before they plop into it. Watch for the **X** on the sand: that's where the next coin is coming down. Rare **golden doubloons** are worth 5. But the ship's cheeky monkey sometimes loads a **coconut** instead, and a coconut in the basket goes *bonk!* Each level brings new weather: sunny, rain, wind and snow, and each weather changes how the treasure flies.

## Core loop
- Side view. The ship sails slowly back and forth on the sea behind the beach. Rivet rolls left/right on the sand; his basket rim is the catch zone.
- Telegraph (~0.6 s): the cannon swings and glows, and a dotted **X** appears on the sand under the landing spot. Then *boom*: the coin flies up in an arc and falls toward the X.
- Coins fly with gravity and a little air drag (they spin and glint). Gold doubloons are heavier and spin faster. Coconuts tumble.
- Catch coins → streak +1; streak 8 → ×2, streak 20 → ×3. A coin that lands in the sand resets the streak (no heart lost).
- **Golden doubloon** (rare, ~1 in 12): bigger, sparkle trail, worth 5 × 10 points.
- **Coconut**: catching one → lose a heart, the streak ends, Rivet sees stars (dizzy, never hurt). Coconuts that land on the sand just roll and stop.
- **Spring Hop** (action): Rivet's spring legs pop him up ~100 px for ~0.7 s to catch a coin early (before the wind steals it), moving a bit faster sideways in the air. Recharges in ~2.5 s.
- Fill the **treasure chest** (18 / 22 / 26 / 30 coins on Normal) → level clear (bonus = hearts × 100) → next weather. After snow the weather loops, a bit busier (endless).
- Lose: all hearts gone (Normal 3, Easy 5).

## Weather levels (distinct backgrounds + ambient animation + mechanic)
1. **Sunny Cove:** turquoise sea, palm islands, a tiny lighthouse, sun glints on the water and gulls far away. Calm arcs. Coconuts rare at first.
2. **Rainy Harbour:** grey-lavender sky, raindrops in two depths, splashes and puddles on the sand; wet coins fall a little faster; a few more coconuts; a rainbow near the end.
3. **Windy Point:** peach-teal sky, flags and wind streaks, palm leaves blown. **Gusts** (telegraphed by streaks and a pennant in the HUD) push flying coins sideways; the X slides to the new landing spot. The direction changes.
4. **Snowy Bay:** twilight violet sky, snow on the palm islands, the lighthouse lit. Snowflakes in depth layers; the sand is frosty and Rivet slides (less grip); coins fall slowly through the cold air.

## Controls
- **Move:** ← → / A D, or move the mouse / hold a finger where Rivet should go.
- **Spring Hop:** Space / ↑ / W / Enter / right-click / on-screen spring button / second finger.
- Esc or P pauses, M mutes, F11 toggles full screen.

## Screens
Title (bot demo plays behind), how to play, Get Ready banner per level, HUD (hearts, score + streak, treasure chest, spring meter, pennant in wind), pause, game over (score, best, medal, stats, Score Card), settings (sound, music, volume, difficulty Easy/Normal/Hard, level length, full screen), customise.

## Customisation
The player can swap: the hero (Rivet), the coin, the coconut, and the background of each weather.

## Audience and platform
Family-friendly, original art and synthesized sound only (no copied characters or brands). Plays in Safari on iPhone and iPad (portrait and landscape), in any desktop browser, and as a portable Windows exe (Go + WebView2).
