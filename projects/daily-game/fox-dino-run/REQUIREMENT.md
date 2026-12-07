# Tansy's Dino Egg Dash: game of the day, 2026-12-07

Rolled by `/build-game random` with the seed date 2026-12-07 (America/Los_Angeles).
Ingredients:
- genre: **lane runner (swipe/arrow lanes)** (last used 2026-11-22, outside the 14-day window)
- theme: ~~pirate islands~~ (used 2026-12-04) → **dinosaur valley** (salt `r1`; last used 2026-11-16)
- hero: **a little fox** (a new fox, Tansy: a tangerine fox kit with a teal explorer satchel and a little lantern)
- item: **eggs** (dinosaur eggs: three kinds, different in shape AND colour)
- twist: **a day-to-night cycle that changes visibility**
- levels: **times of day (dawn, noon, sunset, night)**

Nothing swapped. The twist and the levels fit together on purpose: the day runs continuously through the four levels, and the light
is what changes the game — morning mist hides the far road, noon shows everything, the long sunset dims it, and at night Tansy's
lantern and the glowing eggs are what you see by.

## Pitch
A dino stampede (a happy one: they were chasing butterflies) knocked the eggs out of the nests in Dino Valley. Tansy the little fox
dashes down the valley trail with her lantern to collect them all before the babies hatch. Swipe left and right to change lanes,
swipe up to jump over fallen logs and bouncing puffball mushrooms, and run around tall rocks and fern trees. The day goes by while you
run: misty dawn, bright noon, golden sunset, and a starry night where you see only as far as your lantern glows.

## Core loop
- A pseudo-3D trail with **3 lanes** runs into the distance; Tansy runs automatically and the trail gently speeds up.
- Change lane and jump to collect rows and arcs of eggs and avoid obstacles: tall **rock stacks** and **fern trees** (go around),
  low **fallen logs** (jump or change lanes), bouncy **puffball mushrooms** that bounce across the lanes (later levels).
- **Twist — day to night:** the light changes continuously. How far ahead you can see (`vis`) follows it: dawn mist lifts from
  ≈ 20 u to 34 u, noon is clear (36 u), sunset dims (34 → 24 u), night is lantern-only (≈ 18 u) — far things fade into mist or dark.
  At sunset Tansy lights her lantern; at night eggs glow softly and fireflies settle on obstacles so their outlines glimmer.
  The game stays fair: rows are always visible for longer than your reaction time.

## Controls
- Touch: swipe left/right = change lane, swipe up = jump. Tap the left / right third = change lane, tap the middle = jump.
- Keyboard: ← → / A D change lane, ↑ / W / Space jump. Esc or P pauses, M mutes, F11 full screen.

## Score and lose
- Egg +10; every 10 in a row = a combo chime. Each level finished: bonus 100 × level × round.
- 3 hearts (Easy 5). Bumping an obstacle costs one heart (a soft "boing", Tansy tumbles, short blink). Each new level gives one heart back.
- No hearts → game over ("The eggs are cosy… for now!"). Best score saved per difficulty.

## Levels: times of day
1. **Misty Dawn** — pink-peach sky, mist on the valley, a sleepy volcano far away with a soft steam puff, long-neck silhouettes.
   Only tall obstacles and eggs, wide gaps (easy for a 6-year-old). Mist lifts as you run.
2. **Sunny Noon** — bright blue sky, ferns and cycads, dragonflies, clear view to the horizon. Logs appear.
3. **Golden Sunset** — warm pink/violet sky, flying pterosaur silhouettes, long shadows; it grows darker; Tansy lights her lantern.
   Puffballs bounce across.
4. **Starry Night** — deep blue, moon, stars, glow-worms, fireflies; lantern light pool, glowing eggs.
Each level is about 60–80 s and ends at a nest gate (two stone posts with a fern arch and a nest of eggs); then a crossfade and a
banner. After night, a new day dawns and the valley loops a bit faster (endless).

## Customisation
Change Pictures screen: Tansy (hero), the egg, and each time of day's background.

## Audience and platform
- Family-friendly: friendly dinosaurs only in the background, smiling and peaceful; nothing scary; the night is cosy, not spooky.
- Browser (GitHub Pages, iPhone/iPad touch, portrait and landscape) + portable Windows 11 exe. Original art and synthesized sound only.
