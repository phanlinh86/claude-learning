# Sora's Sky Nest — game of the day, 2026-11-30

Rolled by `/build-game random` (seed: the date in America/Los_Angeles). Forked from `kitten-gem-factory` (the last memory-match game, 2026-11-13): the board/deal/flip engine is reused; the hero, art, twist, HUD, sound and scenery are new.

| Table | Rolled | Note |
|---|---|---|
| genre | memory-match cards with a timer | re-rolled to `r30`: tiny platform hopper was used on 2026-11-23, and every genre in r1–r29 was used in the last 14 days (memory-match was last used on 2026-11-13, 17 days ago) |
| theme | cloud kingdom | re-rolled to `r11`: city rooftops at night was used on 2026-11-26 (cloud kingdom was last used on 2026-11-15, 15 days ago) |
| hero | a baby dragon | |
| item | eggs | |
| twist | a shield bubble from every 10th item | |
| levels | four seasons | spring, summer, autumn and winter in the Cloud Kingdom |

No element was swapped: eggs are perfect card faces (each one has its own pattern **and** colour), and a baby dragon gathering lost eggs back into a cloud nest fits the Cloud Kingdom.

## Pitch
A gust of wind has scattered the Cloud Kingdom's painted eggs! Sora, a little lavender baby dragon, flutters over the cloud cards to find the twin eggs, and every pair floats on a gentle arc into Puffle's nest (Puffle is a big, sleepy, friendly cloud). Every 10th egg blows Sora a shimmering **shield bubble**: it forgives one wrong guess. Beat the sun-clock through spring blossoms, summer rainbows, autumn kites and winter snow.

## Core loop
The cards drift in on the cloud breeze and show their eggs for a quick peek ("Remember!"), then turn face down. Tap a card, then another. Same egg: a match — the eggs float into Puffle's nest and time is added. Different eggs: they wiggle and turn back. Clear the board to finish the season.

## Controls
- **Touch / mouse:** tap or click a card.
- **Keyboard:** arrow keys / WASD move the highlight, Space or Enter flips; Esc/P pause; M sound; F11 full screen.

## Score and lose
- A match is worth 10 points (+5 more while the shield bubble is up: "brave bonus").
- A wrong pair costs nothing if neither card had been seen before (an unlucky first look is free). If one of them had been seen, it costs a few seconds (Easy 1 s, Normal 2 s, Hard 3 s) and the season is no longer "perfect".
- **Shield bubble:** every 10th egg (every 5th pair) gives Sora a bubble. The next costly miss just pops it — no time lost, still perfect. If Sora already has a bubble, the 10th egg gives +3 s instead.
- Clearing the board gives 5 points per second left, and +50 for a perfect season.
- The sun-clock runs out: Puffle and Sora fall asleep → game over.

## Levels
Spring 4×3 (6 pairs), Summer 4×4 (8), Autumn 5×4 (10), Winter 6×4 (12). Each season has its own sky and ambient animation (blossom petals, sun motes and butterflies, tumbling leaves, snow in depth layers), plus Cloud Kingdom life: spinning pinwheels, a drifting cloud floor and little cloud puffs. After winter the year starts again a bit faster.

## Customisation
The player can swap Sora, one egg (their picture becomes a pair on every board) and the background wall for their own pictures.

## Audience and platform
Family-friendly, first level easy for a 4–6-year-old. Browser (iPhone, iPad, desktop) + portable Windows exe.
