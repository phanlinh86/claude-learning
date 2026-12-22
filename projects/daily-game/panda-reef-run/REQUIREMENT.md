# Suki's Cupcake Reef: game of the day, 2026-12-22

Rolled by `/build-game random` with the seed date 2026-12-22 (America/Los_Angeles).
Ingredients:
- genre: ~~merge-the-same-items board~~ (used 2026-12-10) → **lane runner (swipe/arrow lanes)** (salt `r11`; r1–r10 were all used in
  the last 14 days; last lane runner 2026-12-07)
- theme: ~~cloud kingdom~~ (used 2026-12-18) → ~~dinosaur valley~~ (salt `r1`) → **coral reef** (salt `r5`; last used 2026-12-03)
- hero: **a panda** (a new panda, Suki: snorkel mask, teal flippers)
- item: **cupcakes** (three kinds, different in shape AND colour)
- twist: **a magnet power-up**
- levels: **times of day (dawn, noon, sunset, night)**

**Swapped:** the theme. Re-rolling gave dinosaur valley, but a lane runner in dinosaur valley through the times of day is exactly
2026-12-07 (Tansy's Dino Egg Dash). The next eligible re-roll (r2 candy land, r3 outer space and r4 fairy forest were used in the last
14 days) is coral reef, which has never had a lane runner.

## Pitch
It's Grandpa Ollo the octopus's birthday, and the sea-turtle bakery cart tipped over on the reef road: the party cupcakes are floating
away down the sandy path! Suki the little panda puts on her snorkel mask and flippers and swims after them. Swipe left and right to
change lanes, swipe up to do a big floaty swim-hop over barnacle logs and bouncy pufferfish, and swim around tall coral towers and
sponge stacks. Grab a **magnet** and for 7 seconds nearby cupcakes swirl in toward Suki on curving paths, from the other lanes too.
The day goes by while you swim: rosy dawn, sunny noon, golden sunset and a glowing night reef.

## Core loop
- A pseudo-3D sandy reef path with **3 lanes** runs into the distance; Suki swims forward automatically and gently speeds up.
- Change lanes and swim-hop to collect rows and arcs of cupcakes and avoid obstacles: tall **coral towers** and **sponge stacks** (go
  around), low **barnacle logs** (hop or change lanes), round friendly **pufferfish** that bounce across the lanes (later levels).
- **Twist — magnet:** a red-and-silver horseshoe magnet in a bubble appears every ~18–25 s (always in a free, safe lane). Swim into it
  and for 7 s (Easy 9 s) every cupcake within reach — ahead in any lane, and up in the arcs — lifts off and curves in toward Suki with
  real steering (it speeds up, swings round and swirls in, never teleports). A ring on Suki and a shrinking HUD timer show the time
  left; the last 1.5 s blink. Magnet cupcakes keep the combo going, so a magnet run makes a long chain.

## Controls
- Touch: swipe left/right = change lane, swipe up = swim-hop. Tap the left / right third = change lane, tap the middle = hop.
- Keyboard: ← → / A D change lane, ↑ / W / Space hop. Esc or P pauses, M mutes, F11 full screen.

## Score and lose
- Cupcake +10; every 10 in a row = a combo chime. Each level finished: bonus 100 × level × round.
- 3 hearts (Easy 6). Bumping an obstacle costs one heart (a soft "bwomp", Suki tumbles in a cloud of bubbles, short blink). Each new
  level gives one heart back.
- No hearts → game over ("The party can wait a little!"). Best score saved per difficulty.

## Levels: times of day
1. **Rosy Dawn** — pink-peach water, soft early light shafts, rising bubbles, sleepy reef. Only tall obstacles, cupcakes and a magnet,
   wide gaps (easy for a 6-year-old).
2. **Sunny Noon** — bright turquoise, dancing sun rays, schools of little fish. Barnacle logs appear.
3. **Golden Sunset** — warm orange-violet water; it grows dimmer; Suki's pearl head-lamp switches on. Pufferfish bounce across.
4. **Glowing Night** — deep blue, moonlight shimmer from the surface, glowing plankton and coral; a soft light pool around Suki.
Each level is about 60–80 s and ends at a party arch (two coral pillars with shell bunting); then a crossfade and a banner. After the
night a new day dawns and the reef loops a bit faster (endless).

## Customisation
Change Pictures screen: Suki (hero), the cupcake, and each time of day's background.

## Audience and platform
- Family-friendly: friendly sea creatures, nothing scary, the night is cosy; bumps are soft.
- Browser (GitHub Pages, iPhone/iPad touch, portrait and landscape) + portable Windows 11 exe. Original art and synthesized sound only.
