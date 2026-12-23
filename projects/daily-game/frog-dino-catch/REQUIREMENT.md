# Pebble's Dino Catch: game of the day, 2026-12-23

Rolled by `/build-game random` with the seed date 2026-12-23 (America/Los_Angeles).
Ingredients:
- genre: **catcher with a basket** (re-rolled `r1`: rhythm tap on the beat was used on 2026-12-17, inside the 14-day window)
- theme: **dinosaur valley**
- hero: **a frog**
- item: **eggs**
- twist: **a friendly helper that appears at combo 5**
- levels: ~~times of day~~ → **four seasons** (swapped, see below)

**One swap:** dinosaur valley + eggs + times of day was exactly the mix of *Tansy's Dino Egg Dash* (2026-12-07). To make
today's game feel new, the levels are re-rolled with salt `r1` → **four seasons** (spring, summer, autumn, winter).

## Pitch
Mama Hadro the gentle duck-billed dinosaur is moving house. She carries her big nest of eggs on her back along the far
side of the stream and, with a happy *hup!*, bounces each egg up into the air and over the water. Pebble, a little
green frog with a mossy basket on his back, hops along the meadow to catch them before they plop into the soft grass,
and carries them to the new nest. A dino footprint on the grass shows where the next egg will come down. Rare
**golden eggs** are worth 5. Sometimes a cheeky **pinecone** falls into Mama's nest and gets bounced over too; a
pinecone in the basket goes *bonk!* Catch **5 eggs in a row** and **Sprout**, Mama's baby long-neck, trots in to help:
she catches the eggs that land far from Pebble in the little leaf basket she holds in her mouth.

## Core loop
- Side view, static scene. Mama walks slowly back and forth on the far bank. Pebble moves left/right on the meadow; his
  basket rim is the catch zone.
- Telegraph (~0.6 s): Mama crouches and the egg wobbles in the nest, and a footprint mark appears on the grass under the
  landing spot. Then *hup*: the egg flies up in an arc and tumbles down toward the mark.
- Eggs fly with gravity and a little air drag (they tumble). Golden eggs are heavier and sparkle. Pinecones are floaty.
- Catch eggs → streak +1; streak 8 → ×2, streak 20 → ×3. An egg that lands in the grass bounces softly and rolls back
  to Mama (no heart lost, never cracks); it ends the streak.
- **Helper (the twist):** when the streak reaches 5, Sprout trots in from the side and helps for up to 14 s while the
  streak lasts. She walks toward eggs that land far away from Pebble and catches them (they count for the streak and
  the nest). She leaves when the streak breaks or her time is up, and can come back at the next streak of 5.
- **Pinecone**: catching one → lose a heart, the streak ends, Pebble sees stars (dizzy, never hurt). Pinecones that land
  just roll and stop.
- **Frog Hop** (action): Pebble leaps up ~100 px for ~0.7 s to catch an egg early, a bit faster sideways in the air.
  Recharges in ~2.5 s.
- Fill the **new nest** (18 / 22 / 26 / 30 eggs on Normal) → season clear (bonus = hearts × 100) → next season. After
  winter the seasons loop, a bit busier (endless).
- Lose: all hearts gone (Normal 3, Easy 5).

## Seasons (distinct backgrounds + ambient animation + mechanic)
1. **Spring Blossom:** pale blue sky, pink blossom trees, gentle stream, falling petals. Calm arcs.
2. **Summer Showers:** warm grey-teal sky, giant ferns, rain in two depths, splashes and puddles; wet eggs fall a bit
   faster; a few more pinecones; a rainbow.
3. **Autumn Breeze:** peach-amber sky, orange maple trees, tumbling leaves. **Gusts** (shown by leaf streams and a
   windsock in the HUD) push flying eggs sideways; the footprint slides to the new landing spot.
4. **Winter Snow:** twilight lilac sky, snowy hills and steaming hot spring, snow in depth layers; the meadow is frosty
   and Pebble slides; eggs fall slowly through the cold air.

## Controls
- **Move:** ← → / A D, or move the mouse / hold a finger where Pebble should go.
- **Frog Hop:** Space / ↑ / W / Enter / right-click / on-screen lily-pad button / second finger.
- Esc or P pauses, M mutes, F11 toggles full screen.

## Screens
Title (bot demo plays behind), how to play, Get Ready banner per season, HUD (hearts, score + streak, nest meter, hop
meter, windsock in autumn, helper timer), pause, game over (score, best, medal, stats, Score Card), settings (sound,
music, volume, difficulty Easy/Normal/Hard, season length, full screen), customise.

## Customisation
The player can swap the hero (Pebble), the egg, the pinecone, and the background of each season.

## Audience and platform
Family-friendly, original art and synthesized sound only. Plays in Safari on iPhone and iPad (portrait and landscape),
in any desktop browser, and as a portable Windows exe (Go + WebView2).
