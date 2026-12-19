# Gizmo's Apple Splash: game of the day, 2026-12-19

Rolled by `/build-game random` with the seed date 2026-12-19 (America/Los_Angeles).
Ingredients:
- genre: ~~rhythm tap on the beat~~ → **fishing with a timing reel** (salt `r4`; rhythm tap was used on 2026-12-17, and r1 rhythm tap, r2 slingshot (12-09) and r3 gravity-flip (12-05) were all used in the last 14 days; fishing was last used on 2026-12-03)
- theme: ~~jungle~~ → **volcano island** (salt `r2`; jungle was used on 2026-12-16 and r1 arctic on 2026-12-06; volcano island was last used on 2026-12-02)
- hero: **a robot pup**
- item: **apples**
- twist: **gentle gravity changes per level**
- levels: **floors of a building** (the four floors of the Ember Lighthouse, a tiki lighthouse on the slope of Old Ember, a sleepy friendly volcano)

Nothing swapped. Apples float, so "fishing for apples" is apple bobbing: warm bubbles from Old Ember's springs carry apples through each floor's pool.

## Pitch
Gizmo the little robot pup lives in the **Ember Lighthouse** on a tropical volcano island. Every floor has a warm, bubbly pool, and Old Ember the sleepy volcano's springs send **apples** drifting through it inside shiny bubbles. Gizmo stands on the balcony and lowers his **apple-grabber claw**: hold to let it sink, let go to let it float up, touch an apple to grab it, then reel it up with well-timed taps. Gizmo tosses each apple into his basket. **Snippy crabs** ride bubbles too: bump one and *snip!*, the line is cut. And on every floor **gravity is different** (Old Ember's warm breath!): the claw sinks and floats, apples bob, bubbles rise and Gizmo's toss flies differently. A rare **golden apple** is worth 5 red ones.

## Core loop
- Side view. Gizmo stands on a balcony in the middle of the screen; the line runs from his fishing rod down through a hatch in the balcony into the pool.
- Apples in bubbles, decorative little fish and Snippy crabs float across at different depths. A gentle water current sways the line.
- **Roam:** hold to sink the claw, let go and it floats up. Touch an apple to grab it.
- **Reel:** a reel meter with a swinging needle and a green zone. Tap in the green: the apple comes up a step (Perfect gold centre: two steps). Tap outside: it slips down; three slips and it floats free. At the top Gizmo tosses it into the basket in a real gravity arc.
- **Gravity per floor (the twist):** each floor has its own gravity, shown by a gravity gauge on the balcony (feather ← → rock) and a "Gravity shift!" sign when you arrive. It changes smoothly over 2.5 s. Gravity changes: how fast the claw sinks and floats (weight vs buoyancy, with drag), how high and slow apples and crabs bob, how fast bubbles rise, how leaves and droplets fall, Gizmo's happy hop and the apple toss arc. The reel scoring rules stay the same everywhere (fair for kids).

## Controls (one input)
- Keyboard: hold **Space** / **↓** / **S** to sink; press to tap the reel. Mouse/touch: hold anywhere to sink; tap anywhere to reel.
- Esc or P pauses, M mutes, F11 toggles full screen.

## Score and lose
- Red apple (shallow) 10, green apple (middle) 20, yellow apple (deep) 30, **golden apple 50 (= 5 red)**. +5 for each Perfect tap.
- Three lines (spools). A crab bump snaps one; no lines left → game over. Clearing a floor gives a line back (max 3).
- Best score saved per difficulty.

## Levels: floors of the Ember Lighthouse (distinct backgrounds, ambient animation and gravity)
Each floor needs 8 apples (Hard 10). Gizmo rides the lighthouse lift up between floors.
1. **Lagoon Dock** (1× gravity, normal): sunny turquoise lagoon pool, palm trees, a wooden dock, sea-spray sparkles, Old Ember smoking a tiny friendly puff in the distance.
2. **Banana Loft** (0.7×, floaty): a leafy balcony pool among banana plants, butterflies, palm leaflets fluttering slowly down.
3. **Hot-Spring Terrace** (1.3×, heavy): warm rock terrace, milky-aqua spring, steam puffs rising, tiki lanterns; things drop fast, bubbles zip up.
4. **Starry Lookout** (0.5×, moon-floaty): the top of the lighthouse at night, the lamp turning, stars, fireflies, Old Ember glowing softly orange.
After the lookout the lighthouse keeps going (endless, a bit faster; the gravity cycle repeats).

## Customisation
Change Pictures: replace Gizmo (hero), the apple, the crab, and each floor's background.

## Audience and platform
- Family-friendly: nothing scary, nothing gets hurt. The volcano is sleepy and friendly (no eruptions, no lava danger). Crabs are grumpy-cute; a cut line goes "snip-boing" with a bubble pop.
- Level 1 must be easy for a 6-year-old: normal gravity, wide green zone, slow needle, few crabs, none in the first 10 s.
- Browser (GitHub Pages, iPhone / iPad touch, portrait and landscape) + portable Windows 11 exe. Original art and synthesized sound only.
