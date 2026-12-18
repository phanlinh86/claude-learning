# Fen's Kite Kingdom: game of the day, 2026-12-18

Rolled by `/build-game random` with the seed date 2026-12-18 (America/Los_Angeles).
Ingredients:
- genre: ~~drop-and-stack physics tower~~ → **snake-style trail grower** (drop-and-stack was used on 12-12; salts r1–r10 landed on genres all used in the last 14 days (rhythm 12-17, gravity-flip 12-05, flyer 12-15, slingshot 12-09, whack 12-13, memory 12-16); **r11** gave snake, last used 12-02)
- theme: ~~city rooftops at night~~ → **cloud kingdom** (city rooftops was used on 12-12; r1 desert oasis was used on 12-14; **r2** gave cloud kingdom, last used 11-30)
- hero: **a little fox** → Fen, a little red fox riding a puffy cloud
- item: **gems** → kite gems that the wind scatters over the sky
- twist: **wind gusts that change direction**
- levels: **planets** → the cloud kingdom drifts past four planets

No element was swapped: a fox steering a growing kite tail through a windy cloud kingdom is coherent, and the wind is the twist in every level (the only earlier snake game with wind, 12-02, had it in one level only).

## Pitch
High above the clouds, the Kite Kingdom floats past the planets. Fen, a little red fox, rides her puffy cloud scooter across the sky and gathers sparkly kite gems. Every gem she catches clips onto her kite string and flutters behind her like a long, glittering kite tail that follows her exact path. But Breezy, the cheeky wind cloud, keeps changing his mind: every few seconds he turns, puffs out his cheeks, and **the wind changes direction**, pushing Fen, the gems and her whole kite tail. Don't fly into your own kite tail!

## Core loop
- Top-down view of a calm patch of sky ringed by soft cloud banks with little castle towers. Fen always flies forward and turns smoothly (no grid).
- Several gems float in the sky at a time. Touching one plays the next note of the planet's tune and clips it onto the end of the kite tail.
- The kite tail follows Fen's exact path. Bumping into it (not the first few gems) is a **bonk**: lose a heart, the tail snaps there, the cut-off gems tumble away and can be caught again for a few seconds.
- The cloud banks are soft: Fen bounces off gently, no damage.
- **Hop** (action): Fen bounces her cloud up high for 0.65 s and passes over her own kite tail. It recharges in about 3 s.
- Gather the planet's song (10 / 12 / 14 / 16 gems on Normal) → planet cleared: the kite tail spins in a happy chord, hearts bonus, the kingdom drifts on to the next planet. After planet 4 it loops faster (endless).

## The twist: wind gusts that change direction
- The wind blows in every level. Breezy sits on the top cloud bank; about **1.5 s before** each change he turns to face the new direction, puffs his cheeks and a "Whoosh!" arrow sign appears, so the child can see it coming. Then he blows and the wind eases (never snaps) to the new direction.
- The wind gently drifts Fen, makes idle gems drift slowly, blows tumbling cut-off gems further, and makes the kite tail stream and flutter downwind. A windsock and wind streaks always show it.
- Each planet has its own wind: gentle on the Moon, steady on Mars, gusty on Saturn, strongest on Neptune. A gust changes every 6–9 s.

## Controls
- **Steer:** arrow keys / WASD point Fen in that direction, or move the mouse / hold a finger and Fen flies toward it.
- **Hop:** Space / Enter / right-click / on-screen hop button / a second finger.
- Esc or P pauses, M mutes, F11 toggles full screen.

## Score and lose
- Gem = 10 + 2 × kite-tail length. Re-catching a tumbling gem = 5. Planet complete = hearts × 100.
- 3 hearts (Easy 5). Lose all hearts → game over. Best score saved per difficulty.

## Levels: planets (distinct backgrounds and ambient animation)
1. **Moon Meadow**: lilac-blue evening sky, silver clouds, the big friendly Moon peeking over a cloud bank; star dust twinkling and little cloud wisps drifting. Gentle wind.
2. **Mars Sunset**: warm peach-pink sky, coral clouds, a rusty-red Mars; pink dust motes and dandelion-like fluff blowing in the wind. Steady wind.
3. **Saturn Rings**: golden sky with ring bands, cream clouds, Saturn and its rings; little icy ring bits tumbling by and wind streaks. Gusty.
4. **Neptune Night**: deep teal night sky with a soft aurora, blue clouds, Neptune; ice crystals falling in depth layers and stars twinkling. The strongest wind.

## Customisation
Change Pictures screen: replace Fen (hero), the gem, and each planet's sky picture.

## Audience and platform
- Family-friendly: nothing scary, nothing hurts. Breezy is a smiling friend who only blows; bonks are a soft "boing" and a puff of cloud.
- The four gem colours also have their own shapes/patterns (colour-blind friendly), but every gem can be caught.
- Easy mode: slower, 5 hearts, shorter songs, a longer hop, a more forgiving tail, softer wind.
- Browser (GitHub Pages, iPhone / iPad touch, portrait and landscape) + portable Windows 11 exe. Original art and synthesized sound only.
