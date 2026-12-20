# Mochi's Snowy Kitchen: game of the day, 2026-12-20

Rolled by `/build-game random` with the seed date 2026-12-20 (America/Los_Angeles).

First roll: drop-and-stack physics tower / haunted-but-cute castle.
- The genre was used in the last 14 days (drop-and-stack 2026-12-12), so it was re-rolled with salts r1…r4. r1–r3 (merge, rhythm tap, memory-match) were also recent, so r4 gave **gravity-flip runner** (last used 2026-12-05).
- The theme, haunted-but-cute castle (last used 2026-12-05), passed the 14-day rule.

Ingredients:
- genre: **gravity-flip runner**
- theme: **cozy kitchen** (swapped, see below)
- hero: **a frog**
- item: **snowflakes**
- twist: **combo meter that grows the score multiplier**
- levels: **times of day (dawn, noon, sunset, night)**

**Swapped: theme.** Gravity-flip runner + haunted-but-cute castle + combo meter is exactly 2026-12-05 (Smidge's Castle Flip), so the theme was swapped for the next re-roll that fits a frog and snowflakes:
- r1 coral reef doesn't fit: a frog catching snowflakes under the sea makes no sense;
- r2 arctic was used 2026-12-06;
- r3 **cozy kitchen** (last used 2026-11-29) fits. A tree frog's sticky toes are why Mochi can run upside-down under the shelves, and snowflakes drift in through the open kitchen window on the first snowy day.

## Pitch
It's the first snowy day of winter! Mochi the little tree frog opened the kitchen window to see the snow, and snowflakes came swirling in. Now she wants to catch them all in her **snow jar** to make the very first snow-cone of the year. Mochi has sticky toes: tap and she swooshes up to run upside-down under the kitchen shelves, tap again to drop back to the countertop. Flip over the sink and around mixing bowls, a sleepy teapot, hanging pots and a snoozing mouse in a teacup. Every snowflake goes in the jar: 4 in a row add a scoop and raise the score multiplier (×2 … ×6), but if Mochi stops catching, the top scoop melts. The day goes from Dawn breakfast to a Midnight snack.

## Core loop
- Each time of day is a long kitchen counter that scrolls right to left. Mochi runs at a fixed spot on screen (auto-run, gently speeding up).
- Two running surfaces: the **countertop** (floor) and the underside of the **long shelf** (ceiling). Both have gaps: the sink in the counter, gaps between the shelves.
- Tap → gravity flips. Mochi arcs to the other surface (real acceleration, eased turn-over) and lands with a soft "plap" squash.
- Snowflakes swirl lazily in the warm kitchen air, spinning slowly, along both surfaces and across the flip path. Catching one scores and fills the jar.
- At sunset and night the kitchen gets darker. Under-shelf lights turn on, hazards get little warning lights, and Mochi's hat headlamp lights the way ahead, so the next hazard is always visible in time.

## The twist: the snow jar (combo meter → multiplier)
- Every snowflake caught adds one to the combo. Every 4 in a row add a scoop of snow: ×1 → ×2 → … → ×6.
- The jar has a melt timer that each catch refills. If Mochi catches nothing for a few seconds (Easy 8 s, Normal 5 s, Hard 4.5 s), the top scoop melts (the multiplier drops by one) and the timer refills, so it melts gently, one step at a time.
- A bump or a fall into the sink breaks the combo: Normal and Hard reset to ×1, Easy halves it.
- The HUD shows the jar filling with snow, its melt timer and a big ×N. Mochi gets a frosty sparkle that grows with the multiplier, and the music adds a layer at each step.

## Controls
- One input: tap anywhere / click / Space / ↑ / ↓ / Enter flips gravity.
- Esc or P pauses, M mutes, F11 toggles full screen.

## Score and lose
- Snowflake: +10 × multiplier. Each time of day finished: bonus 500 × level × round.
- 3 hearts (Easy 5). Bumping a kitchen thing, or falling into the sink, costs one heart and breaks the combo. When she falls, Puffy the little steam cloud floats in and carries Mochi back up. After a bump she blinks safely for a short time. Each new time of day gives one heart back.
- No hearts → game over. Best score saved per difficulty.

## Levels: times of day
1. **Dawn · Breakfast**: dusty-rose tiles, the window shows a pink sunrise over the snowy garden, light snow. Slow, with few gaps, so a 6-year-old can manage it.
2. **Noon · Baking Time**: blue-grey tiles, a bright snowy hillside, steady snowfall, flour dust floating.
3. **Sunset · Teatime**: warm terracotta wall, orange sky over a snowy village with lit windows, under-shelf lights come on, steam wisps.
4. **Night · Midnight Snack**: deep navy, a big friendly moon and stars over the snow, Mochi's headlamp and the fridge's glow light the way.

Each time of day lasts about 60–80 s and ends at the pantry door. A recipe-card page turns to the next one. After the night the next day starts, a bit faster (endless).

## Customisation
The Change Pictures screen lets the player swap Mochi (hero), the snowflake, and each time of day's background.

## Audience and platform
- Family-friendly: cute, cosy, nothing scary. Bumps are soft "boing" bounces.
- Browser (GitHub Pages, iPhone/iPad touch, portrait and landscape) plus a portable Windows 11 exe. Original art and synthesized sound only.
