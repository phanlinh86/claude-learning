# Fizz's Candy Planets — game of the day, 2026-12-09

Made with `/build-game random` (seed: 2026-12-09, America/Los_Angeles).

## Rolled ingredients
| Table | Roll | Note |
|---|---|---|
| genre | slingshot launcher | 1st roll whack-a-critter (11-27) and r1–r11 all hit genres used in the last 14 days → r12 = slingshot launcher (last used 11-24, 15 days ago) |
| theme | candy land | 1st roll haunted-but-cute castle (12-05) and r1 city rooftops (11-26) were recent → r2 = candy land (last used 11-18) |
| hero | a rocket kitten | Fizz, a little ginger kitten with a mint rocket backpack and a bubble helmet |
| item | gems | sparkly candy-coloured gems floating in space |
| twist | ~~the hero slowly grows bigger~~ → **gentle gravity changes per level** | **swapped**: "slingshot + hero grows bigger" is exactly Nubi's Farm Fling (2026-11-24). The r2 twist roll, gravity per level, fits the planets perfectly |
| levels | planets | four candy planets, each with its own gravity |

Forked from `../cloud-farm-fling/` (same slingshot core, UI and mobile layer); the growth twist is replaced by planet gravity.

## Name and pitch
**Fizz's Candy Planets** — Fizz the rocket kitten is flung from a candy-cane slingshot across four candy planets, grabbing gems in mid-air and landing on a wobbly jelly landing pad. Every planet pulls differently: floaty on Gumdrop Planet, heavy on Cocoa Planet. Watch the dotted arc and fling!

## Core loop
1. Fizz sits in the candy-cane slingshot on a gumdrop hill. Drag back (anywhere on the screen) to stretch the band; the dotted arc shows where Fizz will fly on THIS planet.
2. Let go: Fizz flies a real ballistic arc under the planet's gravity. Gems he touches are collected. One tap in the air = a little rocket "zoom" (a small lift, once per flight).
3. Land on the jelly landing pad: +points, the star in the middle is the bullseye, and candy treats pop up. Miss and Fizz lands softly in the sugar sand (lose a heart). New pad spot and new gems every shot.

## Controls
- Touch / mouse: drag back and release; tap during flight to zoom.
- Keyboard: ←/→ power, ↑/↓ angle, Space fire (Space again in flight = zoom). Esc/P pause, M sound, F11 full screen.

## Scoring and losing
- Gem +1 (rare golden gem +3). Landing +2, star bullseye +3 more, streak bonus +1 per step (max +4).
- A miss costs a heart (Easy 5, Normal 3, Hard 3). 0 hearts → game over. Every few gems gives a heart back.

## Twist: gentle gravity changes per planet
Each planet has its own gravity, shown by a badge (feather = floaty, anchor = heavy) and announced on arrival. Low gravity: slow, floaty, long arcs (pull less!). High gravity: quick, steep arcs (pull harder!). The launch speed scales a little with gravity so every pad stays reachable, but the same pull flies a different arc on each planet. Gems hang along arcs that fit the planet's gravity.

## Levels (planets)
1. Sprinkle Moon — normal-ish gravity, big parked pad, long aiming arc, sprinkles drifting.
2. Gumdrop Planet — floaty gravity, the pad drifts slowly.
3. Cocoa Planet — heavy gravity, smaller drifting pad, one sleepy marshmallow meteor (Fizz bonks off it).
4. Cotton-Candy Nebula — medium gravity, smallest pad, two marshmallow meteors, shorter arc preview.
After the 4th planet, loop slightly harder.

## Customisation
Change Pictures: hero, gem and the four planet backgrounds (photo or drawing; stored on the device).

## Audience and platform
Family-friendly (ages 4+), nothing scary: a miss is a soft "poof" in sugar sand, meteors are sleepy marshmallows that just bonk. Browser (iPhone / iPad / desktop, GitHub Pages) + portable Windows exe.
