# Dango's Lucky Oasis — game of the day, 2026-12-14

Rolled by `/build-game random` (seed: the date in America/Los_Angeles, 2026-12-14).

| Table | Rolled | Note |
|---|---|---|
| genre | top-down collector with gentle chasers | re-rolled to `r2`: snake-style trail grower (12-02) and tiny platform hopper (12-08) were used in the last 14 days. Last used 2026-11-29 (15 days ago), so allowed. |
| theme | desert oasis | **swapped** (see below). The rolls went haunted castle (12-05) → `r1` rainy-day garden (12-08) → `r2` city rooftops (12-12) → `r3` rainy-day garden → `r4` coral reef (12-03) → `r5` **cozy kitchen** (11-29, allowed by the 14-day rule). |
| hero | a panda | Dango the panda, riding a little flying carpet |
| item | coins | splashed out of Burble, the oasis's friendly old fountain |
| twist | a magnet power-up | a horseshoe magnet appears after every 12 coins; grab it and for 8 s every coin nearby slides and hops towards Dango |
| levels | chapters of a storybook | The Palm Spring → The Rug Bazaar → The Windy Dunes → The Starlit Well, with a page turn between chapters |

**Swap:** `r5` cozy kitchen + top-down collector is exactly *Bizzy's Frosty Kitchen* (2026-11-29, same genre and the same theme, 15 days ago). That would be a re-skin, so I took the next theme roll that is outside the 14-day window, `r14` **desert oasis** (last used 2026-11-27). Everything else is as rolled.

## Pitch
Once upon a time, in a sunny oasis, a little panda called Dango floats about on a flying carpet. Burble, the oasis's sleepy old fountain, gurgles and **splashes lucky coins** high into the air; they spin, tumble down and bounce in the sand. Fly Dango around to catch them, and each coin plucks the next note of the chapter's tune. Dodge the grumpy-but-harmless **tumbleweeds** that roll after you. Every 12th coin a shiny **horseshoe magnet** appears: grab it and for a few seconds every coin nearby slides and hops straight to Dango.

## Core loop
Coins pop up out of the sand around the chapter, and Burble rumbles and splashes bunches of them out of its jet: they fly up in real ballistic arcs, flipping over and over, then land with a little bounce and a settling wobble (a shadow shows where each will land). Dango catches them in the air or on the ground; coins on the ground sink back into the sand after a while. Each caught coin fills the tune meter; a full meter finishes the chapter and the page turns.

## Controls
- **Touch / mouse:** press and hold anywhere — Dango's carpet flies towards your finger. Let go to hover.
- **Keyboard:** arrows / WASD (8 directions). Esc/P pause, M sound, F11 full screen.

## Score and lose
- A coin is worth 10, +2 per combo step (up to +20). Combo: catch the next coin within the combo window.
- **Magnet (the twist):** every 12th coin (counted across the run) a horseshoe magnet appears somewhere reachable and bobs there for 10 s. Grab it → 8 s of magnet (10 s on Easy): coins within ≈ 220 px are pulled to Dango, ground coins hop up and slide in, falling coins curve towards her. Magnet coins score normally and keep the combo going. Grabbing a magnet while one is on adds time.
- Chapter clear: +50, +50 more if no heart was lost.
- Hearts: 3 (5 on Easy). A tumbleweed bump costs a heart, then 2.5 s safe blink. A rare watermelon slice restores a heart.
- No hearts left → Dango curls up for a nap on his carpet → game over.

## Levels (chapters of a storybook)
1. **The Palm Spring** — morning: pale golden sand, palm trees and a lily pool edge; golden pollen motes drifting.
2. **The Rug Bazaar** — terracotta tiles and rugs, lantern posts, crates of dates; incense wisps curling up and glints.
3. **The Windy Dunes** — rippled golden dunes in the afternoon, sandstone rocks and cacti; sand streaks blowing past in depth layers.
4. **The Starlit Well** — night: blue-violet sand, glowing brass lanterns; fireflies and twinkling stars.
More tumbleweeds, slightly faster, and a longer tune each chapter. Between chapters the storybook page turns. After the last chapter the story starts again, a little faster.

## Customisation
The player can swap Dango, the coin and the chapter floor for their own pictures.

## Audience and platform
Family-friendly; The Palm Spring on Easy must be comfortable for a 4–6-year-old. Browser (iPhone, iPad, desktop) + portable Windows exe.
