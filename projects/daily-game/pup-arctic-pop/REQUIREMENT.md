# Sprocket's Aurora Pop: game of the day, 2026-12-06

Rolled by `/build-game random` with the seed date 2026-12-06 (America/Los_Angeles).
Ingredients:
- genre: **balloon / bubble popper** (re-rolled `r8`: the base roll and `r1`–`r7` gave top-down collector, brick-breaker,
  gravity-flip runner, memory match, slingshot, catcher, merge and fishing — all played in the last 14 days)
- theme: **arctic** (re-rolled `r1`: the base roll, volcano island, was played on 2026-12-02)
- hero: **a robot pup**
- item: **gems** (swapped, see below)
- twist: **a shield bubble from every 10th item**
- levels: **four seasons**

Swap: the item roll was **acorns**, but there are no oak trees in the Arctic, so acorns make no sense there. I swapped the
item to **gems** — sparkly *ice gems* belong in the Arctic and look lovely inside a soap bubble. (The deterministic re-roll
`r1` gave coins, which fit even less.)

## Pitch
Far up north, the bubbles from the warm springs under the sea ice come popping up through the ice holes — and every bubble
carries a sparkly **ice gem**! Sprocket, a little robot pup on a snowboard, slides across the ice and does big boingy
spring-leg jumps (his propeller tail makes him float down slowly) to **pop** the bubbles and save the gems. Pop one in the air
and you bounce up again: chain pops for big points. **Every 10th gem** blows Sprocket a **shield bubble** that wraps
around him and stops the next sleepy snowball bonk (pop!). The year turns from **Spring Thaw** to **Midnight-Sun Summer**,
**Autumn Tundra** and the **Polar Night** with the northern lights.

## Core loop
- Side view, static scene. Sprocket slides left/right on the flat ice (low friction, a little glide).
- An ice hole **bubbles** (telegraph ~0.8 s), then a bubble with a gem rises and floats upward with a wobble.
- Pop it: touch it with Sprocket. Low = 10, mid-air ×2, high in the sky ×3.
- **Jump:** a big floaty spring jump (≈1.4 s in the air, the propeller tail spins). Each pop in the air gives a little
  bounce, so you can chain pops before landing (+chain bonus).
- Streak of pops (no bubble escaped) → ×2 at 8, ×3 at 20. A bubble that floats away only ends the streak.
- **Shield bubble** (the twist): every 10th gem popped wraps Sprocket in a shield bubble (a HUD meter shows the count to
  the next one). A shield absorbs one snowball bonk (no heart lost) and pops with a sparkle. Only one at a time; a 10th gem
  while shielded gives +50 instead.
- **Sleepy snowballs** drift down from the clouds with a shadow ring on the ice; a bonk costs a heart (soft "poof", dizzy stars).
- Fill the **gem crate** (20 / 24 / 26 / 28 on Normal) → season clear (bonus hearts × 100) → next season. After winter it
  loops, a bit busier (endless).
- Lose: all hearts gone (Normal 3, Easy 5, Hard 3).

## Levels (four seasons; distinct backgrounds + ambient animation)
1. **Spring Thaw:** pale mint-blue sky, melting ice floes, little purple saxifrage flowers on the rocks, dripping icicles,
   drifting cotton-grass fluff. Calm, slow bubbles, no snowballs for the first 20 s.
2. **Midnight-Sun Summer:** a low golden sun that never sets, glittering sea, distant icebergs, little birds gliding by.
3. **Autumn Tundra:** orange-red tundra hills, a pink-peach sky, tumbling autumn leaves, a few early flakes. More snowballs.
4. **Polar Night:** deep blue night, northern lights (aurora ribbons) waving, stars, falling snow in depth layers; bubbles
   glow softly so they stay readable. Busiest.

## Controls
- **Move:** ← → / A D, or move the mouse / hold a finger where Sprocket should slide.
- **Jump:** Space / ↑ / W / Enter / a click / on-screen jump button / second finger / a quick tap.
- Esc or P pauses, M mutes, F11 toggles full screen.

## Screens
Title (bot demo behind), how to play, Get Ready banner per season, HUD (hearts, shield meter, score + streak, gem crate),
pause, game over (score, best, medal, stats, Score Card), settings (sound, music, volume, difficulty, level length, full
screen), customise.

## Customisation
The player can swap the hero (Sprocket), the gem, the snowball, and the background of each season.

## Audience and platform
Family-friendly (default player ~6; Easy works for a 4-year-old), original art and synthesized sound only. Plays in Safari
on iPhone and iPad (portrait and landscape), in any desktop browser, and as a portable Windows exe (Go + WebView2).
