# Plink's Rain Song — game of the day, 2026-12-08

Rolled by `/build-game random` (seed: the date in America/Los_Angeles).

| Table | Rolled | Note |
|---|---|---|
| genre | tiny platform hopper | last used 2026-11-23 (outside the 14-day window) |
| theme | rainy-day garden | re-rolled to `r3`: city rooftops at night (2026-11-26, rolled again at `r1`) and cloud kingdom (2026-11-30) were used in the last 14 days |
| hero | a frog | Plink, in a yellow raincoat and red rain boots |
| item | musical notes | every raindrop *plinks* a note; each note Plink catches plays the next note of the chapter's tune |
| twist | wind gusts that change direction | tailwind, headwind, updraft, downdraft; announced 1.5 s ahead |
| levels | chapters of a storybook | four chapters with a page turn between them |

Nothing was swapped: a frog in a rainy garden collecting the notes the rain plays is coherent. To stay different from
*Puddle's Greenhouse Hop* (2026-11-23, a vertical auto-bounce hopper), this one is a **sideways auto-run hopper** over puddles.

## Pitch
Plink the little frog loves the rain, because every raindrop plays a note! Hop from lily pads to stepping stones, flowerpots
and bouncy mushrooms across the puddles of a rainy garden, and catch the musical notes to play the rain's song. But watch the
windsock: the wind keeps changing its mind. A tailwind sends you far, a headwind holds you back, an updraft makes you floaty.

## Core loop
The garden scrolls; Plink hops along it by himself only when you tap. Tap → hop; tap again in the air → a smaller double hop.
Land on platforms, catch notes, don't fall in the puddles.

## Controls
- **Touch / mouse:** tap or click anywhere to hop (again in the air for a double hop).
- **Keyboard:** Space, ↑ or W to hop; Esc/P pause; M sound; F11 full screen.

## Score and lose
- Each note +1, each new platform landed on +1, a chapter with no splashes +5.
- Falling in a puddle: *splash!* — lose one heart, boing back up, blink safely.
- Hearts: Easy 5, Normal 3, Hard 3; one heart back every 12 / 25 / 40 notes. At 0 hearts Plink curls up for a nap on a lily pad → game over.

## Chapters (about 60 s each), with the twist
1. **The Garden Gate** (morning drizzle): wide gaps, low platforms; only gentle tailwind/headwind gusts. Easy for a 6-year-old.
2. **The Lily Pond** (rainy noon): lily pads that dip and bob, reeds, ducklings; updrafts join.
3. **The Pumpkin Patch** (sunset after the rain): taller pots and mushrooms, blown leaves; downdrafts join, stronger gusts.
4. **The Firefly Night** (moonlit): darker, fireflies and Plink's firefly lantern light the way; all four winds.
After chapter 4 the book starts again (round 2), a little faster. A storybook page turn shows between chapters.

## Customisation
The player can swap the pictures of Plink, the note and the garden background.

## Audience
Family-friendly, kids 4+ (Easy is the default). Nothing scary: splashes are giggly, the night is cosy.

## Platform
Browser (iPhone, iPad, desktop) on GitHub Pages, plus a portable Windows exe.
