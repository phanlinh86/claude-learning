# Tilly's Firefly Tower: game of the day, 2026-12-21

Rolled by `/build-game random` with the seed date 2026-12-21 (America/Los_Angeles).
Ingredients:
- genre: **balloon / bubble popper** (re-rolled `r7`: the base roll and `r1`–`r6` gave lane runner, top-down collector,
  merge, slingshot and fishing — all played in the last 14 days)
- theme: **haunted-but-cute castle** (swapped, see below)
- hero: **an otter**
- item: **fireflies**
- twist: **a magnet power-up**
- levels: **floors of a building** (the floors of a castle tower)

Swap: the theme roll was **friendly robots factory** (played 2026-12-17); its first fresh re-roll, `r7`, was **arctic**, but a
bubble popper in the arctic would repeat 2026-12-06 (Sprocket's Aurora Pop) almost exactly. I took the next fresh re-roll,
`r14`: **haunted-but-cute castle**. A bubble popper has never been set in the castle, and fireflies glowing in a dark,
friendly old tower suit it well.

## Pitch
On the night of the castle's winter party, a spill in the old potion pots sent the tower's fireflies floating off inside
soap bubbles! **Tilly**, a little otter who rides a silver serving tray like a sled across the polished floors, slides and
does big floaty tail-hops (her little cape puffs up) to **pop** the bubbles and bring every firefly home to her lantern jar.
Pop one in the air and you bounce up again: chain pops for big points. Sometimes a **magnet bubble** floats up: pop it and
for a few seconds every bubble nearby **curves toward Tilly** on a smooth path. Climb the tower floor by floor:
**Candle Cellar**, **Banquet Hall**, **Clockwork Attic** and the snowy **Moonlit Belfry**. Watch out for sleepy little
pumpkins rolling off the rafters.

## Core loop
- Side view, static scene per floor. Tilly slides left/right on the floor on her tray (low friction, a little glide).
- A copper cauldron **bubbles** (telegraph ~0.8 s), then a bubble with a glowing firefly rises with a wobble.
- Pop it: touch it with Tilly. Low = 10, mid-air ×2, high in the sky ×3.
- **Jump:** a big floaty tail-hop (≈1.4 s in the air, her cape puffs). Each pop in the air gives a little bounce, so you can
  chain pops before landing (+chain bonus).
- Streak of pops (no bubble escaped) → ×2 at 8, ×3 at 20. A bubble that floats away only ends the streak.
- **Magnet power-up** (the twist): a magnet bubble (a red horseshoe magnet inside) floats up every ~25 s. Pop it and for
  7 s a magnet over Tilly's head pulls every bubble within reach toward her on curving paths (they slow down as they arrive,
  never slingshot). A ring on the HUD shows the time left.
- **Sleepy pumpkins** tumble down from the rafters with a warning ring on the floor; a bonk costs a heart (soft "poof",
  dizzy stars). Every pumpkin is always avoidable.
- Fill the **lantern jar** (20 / 24 / 26 / 28 fireflies on Normal) → floor cleared (bonus hearts × 100) → climb to the next
  floor. After the belfry it loops, a bit busier (endless).
- Lose: all hearts gone (Normal 3, Easy 5, Hard 3).

## Levels (floors of the castle tower; distinct backgrounds + ambient animation)
1. **Candle Cellar:** warm amber stone arches, barrels and jars, flickering candles, friendly cobwebs, drifting dust fluff,
   a water drip. Calm, slow bubbles, no pumpkins for the first 20 s.
2. **Banquet Hall:** a long party table, red-and-gold banners, a big candle chandelier, glints of light, a tiny friendly bat
   gliding by now and then.
3. **Clockwork Attic:** teal-and-plum attic with big brass gears and a swinging pendulum clock, light shafts with dust,
   feathers drifting from a pigeon nest. More pumpkins.
4. **Moonlit Belfry:** the open top of the tower at night: a big friendly bell, a full moon, stars, snow falling in two depth
   layers through the arches, a shooting star now and then; bubbles glow so they stay readable. Busiest.

## Controls
- **Move:** ← → / A D, or move the mouse / hold a finger where Tilly should slide.
- **Jump:** Space / ↑ / W / Enter / a click / on-screen jump button / second finger / a quick tap.
- Esc or P pauses, M mutes, F11 toggles full screen.

## Screens
Title (bot demo behind), how to play, Get Ready banner per floor, HUD (hearts, magnet timer, score + streak, lantern jar),
pause, game over (score, best, medal, stats, Score Card), settings (sound, music, volume, difficulty, level length, full
screen), customise.

## Customisation
The player can swap the hero (Tilly), the firefly, the pumpkin, and the background of each floor.

## Audience and platform
Family-friendly (default player ~6; Easy works for a 4-year-old), nothing scary (the castle is cosy, not spooky), original
art and synthesized sound only. Plays in Safari on iPhone and iPad (portrait and landscape), in any desktop browser, and as a
portable Windows exe (Go + WebView2).
