# Ember's Aurora Hop — game of the day, 2026-12-24

Rolled by `/build-game random` (seed: the date in America/Los_Angeles, 2026-12-24).

| Table | Rolled | Note |
|---|---|---|
| genre | tiny platform hopper | re-rolled to `r4`: drop-and-stack (2026-12-12) and one-button flyer (2026-12-15) were used in the last 14 days |
| theme | arctic | re-rolled to `r5`: volcano island (2026-12-19) and city rooftops (2026-12-12) were used in the last 14 days |
| hero | a robot pup → **swapped to a baby dragon** | a robot pup in the arctic was *Sprocket's Aurora Pop* (2026-12-06), and robot pups starred on 12-11, 12-15 and 12-19. A warm little dragon whose belly glows is a better fit for a day-to-night twist in the snow |
| item | musical notes | each note Ember catches plays the next note of the planet's tune, on ice-chime bells |
| twist | a day-to-night cycle that changes visibility | every planet spins at its own speed; at night only Ember's warm glow, the ice lanterns and the glowing notes light the way |
| levels | planets | four frosty planets: Snowball Moon, Glacier Planet, Aurora Planet, Starlight Planet |

To stay different from *Plink's Rain Song* (2026-12-08, the same genre with wind), this one has no wind: the challenge is
light. The fork keeps its proven hop physics and fair gap generator.

## Pitch
Ember the baby dragon is too little to fly far, but she can hop! Hop across ice floes, snowbanks, ice pillars and a bouncy
sleepy seal over the icy water of four frosty planets, and catch the musical notes to ring the planet's song. Each planet
spins at its own speed, so the sun sets and rises while you play. At night it gets dark: Ember's tummy glows warm, the ice
lanterns twinkle, and the notes glow brighter (and count double).

## Core loop
The snowy land scrolls; Ember hops when you tap. Tap → hop; tap again in the air → a smaller wing-flap double hop.
Land on platforms, catch notes, don't fall in the icy water.

## Controls
- **Touch / mouse:** tap or click anywhere to hop (again in the air for a wing-flap double hop).
- **Keyboard:** Space, ↑ or W to hop; Esc/P pause; M sound; F11 full screen.

## Score and lose
- Each note +1 (+2 at night), each new platform landed on +1, a planet with no splashes +5.
- Falling in the water: *splash!* — lose one heart, boing back up, blink safely.
- Hearts: Easy 5, Normal 3, Hard 3; one heart back every few notes. At 0 hearts Ember curls up for a nap on an ice floe → game over.

## Planets (about 60 s each), with the twist
1. **Snowball Moon** — a slow, sunny day that ends in a pink dusk; wide gaps, low platforms. Easy for a 6-year-old.
2. **Glacier Planet** — ringed planet in the sky; spins once while you play: noon → sunset → a short night → dawn.
3. **Aurora Planet** — spins fast; nights with green-pink aurora curtains come twice.
4. **Starlight Planet** — starts at dusk, a long starry night, sunrise at the end.
After planet 4 the trip starts again (round 2), a little faster. A rocket-sled "warp" swirl shows between planets.

## Customisation
The player can swap the pictures of Ember, the note and the background.

## Audience
Family-friendly, kids 4+ (Easy is the default). Nothing scary: the night is cosy, the dark never hides the next step
for less than a second, splashes are giggly.

## Platform
Browser (iPhone, iPad, desktop) on GitHub Pages, plus a portable Windows exe.
