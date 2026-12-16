# Mango's Firefly Match — game of the day, 2026-12-16

Rolled by `/build-game random` (seed: the date in America/Los_Angeles, 2026-12-16). Forked from `dragon-cloud-match` (the last memory-match game, 2026-11-30): the board/deal/flip engine is reused; the hero, art, twist, HUD, sound and scenery are new.

| Table | Rolled | Note |
|---|---|---|
| genre | memory-match cards with a timer | re-rolled to `r8`: catcher (12-04), whack-a-critter (12-13), bubble popper (12-06), top-down collector (12-14), snake (12-02) and the other r5–r7 rolls were all used in the last 14 days; memory-match was last used on 2026-11-30 (16 days ago) |
| theme | jungle | re-rolled to `r14`: coral reef (12-03), fairy forest (12-15), arctic (12-06), volcano island (12-02), toy room (12-13), haunted castle (12-05), outer space (12-10) and candy land (12-09) were all used in the last 14 days; jungle was last used on 2026-12-01 (15 days ago) |
| hero | a frog | **swapped**: the roll was *a bee*, but a bee in the jungle was Zuzu's Treehouse Beat on 2026-12-01; took `r2` (a frog: a tree frog that hops is perfect for the jungle) |
| item | apples | |
| twist | a day-to-night cycle that changes visibility | |
| levels | four seasons | the jungle's seasons: Blossom Season → Monsoon Rains → Falling Leaves → Misty Season |

## Pitch
The jungle's magic apples got all mixed up! Mango, a little lime-green tree frog, hops across leaf cards to find the twin painted apples, and every pair tumbles in a real arc into the basket of Lulu, a sleepy baby elephant. Each board is one jungle day: the sun-clock carries the sky from dawn to sunset to night. As it gets dark the board dims, and only Mango's firefly friend Glim lights the cards around him; but at night the **fireflies come out** and land on face-down cards, giving a glowing peek at the apple underneath. Every match brings the sun back up a little.

## Core loop
The cards float in on the jungle stream and show their apples for a quick peek ("Remember the apples!"), then turn face down. Tap a card, then another. Same apple: a match — Mango hops there, the apples tumble into Lulu's basket and time is added. Different apples: they wiggle and turn back. Clear the board to finish the season.

## Controls
- **Touch / mouse:** tap or click a card.
- **Keyboard:** arrow keys / WASD move the highlight, Space or Enter flips; Esc/P pause; M sound; F11 full screen.

## Score and lose
- A match is worth 10 points; at night (dark board) +5 "moonlight bonus".
- A wrong pair costs nothing if neither card had been seen before. If one had been seen (including a firefly peek), it costs a few seconds (Easy 1.5 s, Normal 2 s, Hard 3 s) and the season is no longer perfect.
- Clearing the board gives 5 points per second left, and +50 for a perfect season.
- The sun-clock runs out (deep night): Mango and Lulu fall asleep → game over.

## The twist: day to night
- The time of day follows the sun-clock: full time = bright morning, half = golden afternoon, then sunset, dusk, night. A match adds time, so the sun visibly climbs back up.
- Visibility: from sunset the whole scene darkens (up to ~60 %), lit only around Mango (Glim's glow), around face-up cards and around fireflies. Card outlines always stay visible enough to tap.
- At dusk "Fireflies are out!": fireflies fly to face-down cards and rest on them; the apple glows faintly through the card (a glimpse), which counts as seen.

## Levels
Blossom Season 4×3 (6 pairs), Monsoon Rains 4×4 (8), Falling Leaves 5×4 (10), Misty Season 6×4 (12). Each season has its own sky and ambient animation (orchid petals and butterflies, rain with splashes, tumbling leaves, drifting mist), plus jungle life: turning hibiscus flowers and the stream flowing along the bottom. After the Misty Season the year starts again a bit faster.

## Customisation
The player can swap Mango, one apple (their picture becomes a pair on every board) and the background for their own pictures.

## Audience and platform
Family-friendly, first level easy for a 4–6-year-old, nothing scary at night (warm glows, smiling moon). Browser (iPhone, iPad, desktop) + portable Windows exe.
